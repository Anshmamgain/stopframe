#!/usr/bin/env python3
"""takes.py - judge music takes: stems, vocal presence, whisper on the vocal stem, lyric accuracy per section, beat grid, vocal map.

Run it on every generated take, then pick the take to build on. The audio build
(template/audio/build.py) reads exactly what this writes:
  PROJ/audio/stems4/htdemucs/<take>/{vocals,drums,bass,other}.wav
  PROJ/audio/<take>_words.json      whisper words of the take (vocal stem by default)
  PROJ/audio/grid.json              {take: {T, bpm, phase, downbeat_phase, score, key, keyr}}

USAGE
  takes.py audio/p1_t1.mp3 audio/p1_t2.mp3 --plan audio/plan_p1.json
  takes.py audio/p2_t1.mp3 --plan audio/plan_p2.json --stems ~/old/stems4/htdemucs --words ~/old/p2_t1_words.json
  (run with the audio python: $STOPFRAME_PY, else python3; it re-executes itself under $STOPFRAME_PY if librosa is missing)

STEPS PER TAKE (name = file stem, e.g. p2_t1)
  1. Stems. demucs htdemucs 4-stem -> PROJ/audio/stems4/htdemucs/<name>/{vocals,drums,bass,other}.wav
     (about 50 s per 3.5 min take; the weights download on first run). With --sep 2|both, also
     2-stem (--two-stems vocals) -> PROJ/audio/stems/htdemucs/<name>/{vocals,no_vocals}.wav.
     Existing stems are reused. --stems DIR points at existing stems (DIR/<name>/drums.wav or
     DIR/drums.wav); when they live outside PROJ, a symlink PROJ/audio/stems4/htdemucs/<name>
     is made so the audio build finds them.
  2. Vocal presence. RMS of the vocal stem per 2 s window; share of windows above -40 dB versus
     the share of the plan that is lyric sections. A take whose rap came back instrumental (one
     failed take scored 0.10 against ~0.7 expected) is flagged "NO VOCALS": regenerate it, do not score it.
     Good takes score close to the plan's lyric share (e.g. 0.76 and 0.71 against a plan of 0.73).
  3. Words. whisper-1 on the vocal stem (2-stem if present, else 4-stem; never the full mix unless
     --tx-source mix) -> PROJ/audio/<name>_words.json, with "tx_source" recorded. An existing
     <name>_words.json is reused (no API call) unless --retx. --words FILE reuses a words JSON
     and copies it to PROJ/audio/<name>_words.json when that is missing. The prompt is --prompt,
     or project.json "whisper_prompt_rap", or "Rap lyrics." plus the capitalised names found in
     the plan's lines. (A prompt echoed back as text, e.g. a list of the
     prompt's own names, means whisper heard no vocals: the take failed.)
  4. Accuracy per plan section with lines. Heard words = whisper words starting inside
     [section start - 1.5 s, section end + 1.5 s]; difflib matching against the section's lines.
       acc  = with numbers canonicalised (textnorm.py: "four hundred" == "400"). Judge by this one.
       raw  = the old score.py normalisation, kept so old numbers stay comparable.
     Flags: acc < 0.90 -> "weak"; heard < 50 % of the lyric words -> "DROPPED" (the model skipped or
     half-sang the section). Kept takes usually sit at 0.95-0.99 per section. Pick the take with no
     NO VOCALS / DROPPED and the best weak count; regenerate only the failed part.
  5. Grid. The beat grid is fit on the drum stem: onset strength (hop 64 @ 22.05 kHz),
     401 periods across BPM+-2 x 60 phases, then a fine refine (+-0.5 ms period, +-10 ms phase).
     The downbeat is the strongest of 4 phases by kick (<150 Hz) onset energy. The key is a
     Krumhansl profile on the chroma of the "other" stem. The result is merged into
     PROJ/audio/grid.json as {name: {T, bpm, phase, downbeat_phase, score, key, keyr}},
     the schema the audio build reads. (e.g. T 0.5357, phase 0.044, C# min for a 112 BPM take.)
  6. Vocal map. Each beat's vocal-stem RMS in dB is shown per plan section, one character per beat,
     one "|" per bar: '#' rap (> -40 dB, the same threshold the build uses to cut silent
     beats), '+' faint (-50..-40), '.' silent. It shows where the rapper actually raps against
     the plan, and where a bar can be looped or cut. Written to PROJ/audio/<name>_beats.json.

ARGS
  takes              one or more take files (mp3/wav)
  --plan FILE        the composition plan used for these takes (required)
  --proj DIR         project root (default $FILM_PROJ or cwd)
  --sep 4|2|both|none  demucs separations to run when stems are missing (default 4)
  --stems DIR        existing 4-stem folder (skips demucs for the 4 stems)
  --words FILE       existing whisper words JSON (single take only)
  --tx-source vocals|mix  (default vocals)
  --retx             re-transcribe even if PROJ/audio/<name>_words.json exists
  --prompt TEXT      whisper prompt
  --bpm N            grid centre BPM (default: the "<N> BPM" global style of the plan, else 112)
  --grid-out FILE    default PROJ/audio/grid.json
  --no-grid, --no-map  skip steps 5 / 6
"""
import argparse, difflib, json, os, re, subprocess, sys, warnings

warnings.filterwarnings('ignore', category=UserWarning)   # librosa's empty-mel-filter notice on stems

try:
    import numpy as np
    import librosa
    import soundfile as sf
except ImportError:
    fe = os.path.expanduser(os.environ.get('STOPFRAME_PY') or '')
    if fe and os.path.exists(fe) and os.environ.get('STOPFRAME_REEXEC') != '1':  # the audio python may symlink the same
        os.environ['STOPFRAME_REEXEC'] = '1'                                       # binary, so guard with a flag, not a path compare
        os.execv(fe, [fe] + sys.argv)
    raise

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'sources'))
from textnorm import canon_tokens, raw_tokens  # noqa: E402
import transcribe as TX  # noqa: E402

ACTIVE_DB = -40.0   # same per-beat threshold as the audio build (ACT = dB > -40)
FAINT_DB = -50.0


def proj_dir(arg):
    return os.path.abspath(os.path.expanduser(arg or os.environ.get('FILM_PROJ') or os.getcwd()))


def load_project(proj):
    cfg = {}
    f = os.path.join(proj, 'project.json')
    if os.path.exists(f):
        cfg.update(json.load(open(f)))
    return cfg


# ---------------------------------------------------------------- 1. stems
def find_stems(base, name, files):
    for d in (os.path.join(base, name), base):
        if all(os.path.exists(os.path.join(d, f + '.wav')) for f in files):
            return d
    return None


def demucs(py, take, outdir, two=False):
    cmd = [py, '-m', 'demucs', '-n', 'htdemucs', '-o', outdir] + (['--two-stems', 'vocals'] if two else []) + [take]
    print('  demucs', '2-stem' if two else '4-stem', '->', outdir, flush=True)
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        sys.exit(f'demucs failed: {r.stderr[-800:]}')


# ---------------------------------------------------------------- 3. words
def auto_prompt(plan):
    names = []
    for s in plan['sections']:
        for l in s['lines']:
            ws = l.split()
            for i, w in enumerate(ws):
                w2 = re.sub(r"'s$", '', re.sub(r"[^A-Za-z&'-]", '', w))
                sentence_start = i == 0 or ws[i - 1][-1:] in '.?!:'
                if not sentence_start and len(w2) > 1 and w2[:1].isupper() and w2 not in ('I', "I'm", "I'll", "I've"):
                    names.append(w2)
    names = list(dict.fromkeys(names))[:40]
    return 'Rap lyrics. ' + ', '.join(names) + '.' if names else 'Rap lyrics.'


# ---------------------------------------------------------------- 4. accuracy
def section_accuracy(plan, W):
    rows = []; t = 0.0
    for s in plan['sections']:
        d = s['duration_ms'] / 1000
        if s['lines']:
            text = ' '.join(s['lines'])
            hw = [w for w in W if t - 1.5 <= w['start'] < t + d + 1.5]
            ref_r = raw_tokens(text); hyp_r = [re.sub(r'[^a-z0-9]', '', w['word'].lower()) for w in hw]
            sm = difflib.SequenceMatcher(None, ref_r, hyp_r, autojunk=False)
            m_r = sum(b.size for b in sm.get_matching_blocks())
            ref_c = canon_tokens(text); hyp_c = canon_tokens(' '.join(w['word'] for w in hw))
            sm = difflib.SequenceMatcher(None, ref_c, hyp_c, autojunk=False); bl = sm.get_matching_blocks()
            m_c = sum(b.size for b in bl)
            miss = [ref_c[i] for i in range(len(ref_c)) if not any(b.a <= i < b.a + b.size for b in bl)]
            rows.append(dict(name=s['section_name'], t0=t, t1=t + d, acc=m_c / len(ref_c), raw=m_r / len(ref_r),
                             heard=len(hyp_r), ref=len(ref_r), miss=miss))
        t += d
    return rows


# ---------------------------------------------------------------- 5. grid (the proven grid maths)
def fit_grid(stem_dir, bpm):
    y, sr = librosa.load(os.path.join(stem_dir, 'drums.wav'), sr=22050, mono=True)
    hop = 64; env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop); fps = sr / hop
    t = np.arange(len(env)) / fps
    best = None
    for T in np.linspace(60 / (bpm + 2), 60 / (bpm - 2), 401):
        for ph in np.linspace(0, T, 60, endpoint=False):
            bt = np.arange(ph, t[-1], T); idx = np.clip((bt * fps).round().astype(int), 0, len(env) - 1)
            s = env[idx].mean()
            if best is None or s > best[0]:
                best = (s, T, ph)
    s, T, ph = best
    for T2 in np.linspace(T - 0.0005, T + 0.0005, 41):
        for ph2 in np.linspace(ph - 0.01, ph + 0.01, 21):
            bt = np.arange(ph2, t[-1], T2); idx = np.clip((bt * fps).round().astype(int), 0, len(env) - 1)
            s2 = env[idx].mean()
            if s2 > best[0]:
                best = (s2, T2, ph2)
    s, T, ph = best
    kick = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop, fmax=150)
    sc = []
    for k in range(4):
        bt = np.arange(ph + k * T, t[-1], 4 * T); idx = np.clip((bt * fps).round().astype(int), 0, len(kick) - 1)
        sc.append(kick[idx].mean())
    db = int(np.argmax(sc))
    chroma = librosa.feature.chroma_cqt(y=librosa.load(os.path.join(stem_dir, 'other.wav'), sr=22050, mono=True)[0],
                                        sr=sr).mean(1)
    maj = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
    mn = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])
    names = 'C C# D D# E F F# G G# A A# B'.split()
    ks = [(np.corrcoef(np.roll(maj, i), chroma)[0, 1], names[i] + ' maj') for i in range(12)] + \
         [(np.corrcoef(np.roll(mn, i), chroma)[0, 1], names[i] + ' min') for i in range(12)]
    key = max(ks)
    return {'T': float(T), 'bpm': float(60 / T), 'phase': float(ph), 'downbeat_phase': float(ph + db * T),
            'score': float(s), 'key': key[1], 'keyr': float(key[0])}


# ---------------------------------------------------------------- 2. vocal presence
def vocal_presence(stem_dir, plan):
    """(share of 2 s windows of the vocal stem above -40 dB, share of the plan that is lyric sections).
    Calibrated on real takes: a failed instrumental take scored 0.10; kept takes 0.76 and 0.71 (plan 0.73)."""
    v, sr = sf.read(os.path.join(stem_dir, 'vocals.wav'), always_2d=True)
    v = v.mean(1); h = 2 * sr; n = len(v) // h
    if n == 0:
        return 0.0, 0.0
    db = 20 * np.log10(np.sqrt((v[:n * h].reshape(n, h) ** 2).mean(1)) + 1e-9)
    tot = sum(s['duration_ms'] for s in plan['sections']); lyr = sum(s['duration_ms'] for s in plan['sections'] if s['lines'])
    return float((db > ACTIVE_DB).mean()), (lyr / tot if tot else 0.0)


# ---------------------------------------------------------------- 6. vocal map
def vocal_map(stem_dir, g, plan):
    v, sr = sf.read(os.path.join(stem_dir, 'vocals.wav'), always_2d=True)
    if sr != 44100:
        v = librosa.resample(v.T, orig_sr=sr, target_sr=44100).T; sr = 44100
    v = v.mean(1); T, ph = g['T'], g['phase']
    nbt = int((len(v) / sr - ph) / T)
    dbs = [float(20 * np.log10(np.sqrt(np.mean(v[int((ph + i * T) * sr):int((ph + (i + 1) * T) * sr)] ** 2)) + 1e-9))
           for i in range(nbt)]
    ch = ['#' if d > ACTIVE_DB else '+' if d > FAINT_DB else '.' for d in dbs]
    lines = []; t = 0.0
    for s in plan['sections']:
        d = s['duration_ms'] / 1000
        b0 = max(0, int(round((t - ph) / T))); b1 = min(nbt, int(round((t + d - ph) / T)))
        seg = ''.join(ch[b0:b1]); bars = '|'.join(seg[i:i + 4] for i in range(0, len(seg), 4))
        kind = 'rap' if s['lines'] else 'inst'
        on = seg.count('#')
        lines.append(f"  {s['section_name']:11} {t:6.1f}s {kind:4} beats {b0:3d}-{b1 - 1:3d}  {on:3d}/{len(seg):3d} active  {bars}")
        t += d
    if nbt > int(round((t - ph) / T)):  # tail past the plan
        seg = ''.join(ch[int(round((t - ph) / T)):])
        lines.append(f"  {'(tail)':11} {t:6.1f}s      {'|'.join(seg[i:i + 4] for i in range(0, len(seg), 4))}")
    return dbs, ch, lines


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('takes', nargs='+'); ap.add_argument('--plan', required=True); ap.add_argument('--proj')
    ap.add_argument('--sep', default='4', choices=['4', '2', 'both', 'none']); ap.add_argument('--stems')
    ap.add_argument('--words'); ap.add_argument('--tx-source', default='vocals', choices=['vocals', 'mix'])
    ap.add_argument('--prompt'); ap.add_argument('--bpm', type=float); ap.add_argument('--grid-out')
    ap.add_argument('--no-grid', action='store_true'); ap.add_argument('--no-map', action='store_true')
    ap.add_argument('--retx', action='store_true', help='re-transcribe even if <name>_words.json exists')
    a = ap.parse_args()
    if a.words and len(a.takes) > 1:
        sys.exit('--words works with a single take')
    proj = proj_dir(a.proj); cfg = load_project(proj)
    py = os.path.expanduser(os.environ.get('STOPFRAME_PY') or '') or sys.executable   # the audio python (demucs)
    if not os.path.exists(py):
        py = sys.executable
    plan = json.load(open(a.plan))
    bpm = a.bpm
    if bpm is None:
        m = [re.match(r'\s*(\d+(?:\.\d+)?)\s*BPM', s, re.I) for s in plan.get('positive_global_styles', [])]
        bpm = next((float(x.group(1)) for x in m if x), 112.0)
    AD = os.path.join(proj, 'audio'); os.makedirs(AD, exist_ok=True)
    grid_path = a.grid_out or os.path.join(AD, 'grid.json')
    grid = json.load(open(grid_path)) if os.path.exists(grid_path) else {}
    key = None
    summary = []
    plan_sec = sum(s['duration_ms'] for s in plan['sections']) / 1000
    for take in a.takes:
        take = os.path.abspath(os.path.expanduser(take)); name = os.path.splitext(os.path.basename(take))[0]
        dur = TX.duration(take)
        print(f'\n=== {name}  ({dur:.1f} s; plan {plan_sec:.1f} s{"; LENGTH MISMATCH" if abs(dur - plan_sec) > 2 else ""})')
        # 1. stems
        four = None
        STEMS4 = ['vocals', 'drums', 'bass', 'other']
        base4 = os.path.join(AD, 'stems4', 'htdemucs')
        if a.stems:
            four = find_stems(os.path.expanduser(a.stems), name, STEMS4)
            if not four:
                sys.exit(f'no vocals/drums/bass/other.wav under {a.stems} for {name}')
            link = os.path.join(base4, name)   # the audio build reads PROJ/audio/stems4/htdemucs/<name>/
            if os.path.realpath(four) != os.path.realpath(link) and not os.path.exists(link):
                os.makedirs(base4, exist_ok=True); os.symlink(os.path.abspath(four), link)
                print(f'  linked {link} -> {four}')
        else:
            four = find_stems(base4, name, STEMS4)
            if not four and a.sep in ('4', 'both'):
                demucs(py, take, os.path.join(AD, 'stems4')); four = find_stems(base4, name, STEMS4)
        base2 = os.path.join(AD, 'stems', 'htdemucs')
        two = find_stems(base2, name, ['vocals', 'no_vocals'])
        if not two and a.sep in ('2', 'both'):
            demucs(py, take, os.path.join(AD, 'stems'), two=True); two = find_stems(base2, name, ['vocals', 'no_vocals'])
        print(f'  stems: 4-stem {four or "-"}; 2-stem {two or "-"}')
        # 2. vocal presence (a take whose rap came back instrumental is not worth scoring)
        novox = False
        if four or two:
            pres, expect = vocal_presence(two or four, plan)
            novox = expect > 0 and pres < 0.5 * expect
            print(f'  vocal presence {pres:.2f} of the take above -40 dB (plan is {expect:.2f} lyric sections)'
                  + ('   !! NO VOCALS: the rap came back instrumental. Regenerate this part.' if novox else ''))
        # 3. words -> PROJ/audio/<name>_words.json (the file the audio build reads)
        wdest = os.path.join(AD, f'{name}_words.json')
        if a.words:
            wpath = os.path.abspath(os.path.expanduser(a.words))
            if wpath != os.path.abspath(wdest):
                if not os.path.exists(wdest):
                    import shutil
                    shutil.copyfile(wpath, wdest); print(f'  copied {wpath} -> {wdest}')
                elif json.load(open(wdest)).get('words') != json.load(open(wpath)).get('words'):
                    print(f'  NOTE {wdest} exists and differs from --words; the audio build will read {wdest}')
        else:
            wpath = wdest
            if a.tx_source == 'vocals':
                if not (two or four):
                    sys.exit('no vocal stem: run with --sep 4|2|both or pass --stems / --words')
                src = os.path.join(two or four, 'vocals.wav')
            else:
                src = take
            if a.retx or not os.path.exists(wpath):
                key = key or TX.load_key(cfg)
                prompt = a.prompt or cfg.get('whisper_prompt_rap') or auto_prompt(plan)
                print(f'  whisper-1 on {a.tx_source} ({os.path.basename(src)}), prompt: {prompt[:90]}', flush=True)
                w = TX.transcribe(src, key, 'whisper-1', prompt, 'en', log=False)
                w['tx_source'] = a.tx_source; w['tx_file'] = src
                json.dump(w, open(wpath, 'w'), indent=1)
        WJ = json.load(open(wpath)); W = WJ['words']
        print(f'  words: {wpath} ({len(W)}; source {WJ.get("tx_source", "unrecorded")})')
        # 4. accuracy
        rows = section_accuracy(plan, W)
        for r in rows:
            flag = 'DROPPED' if r['heard'] < 0.5 * r['ref'] else ('weak' if r['acc'] < 0.9 else '')
            print(f"  {r['name']:5} {r['t0']:6.1f}-{r['t1']:6.1f} acc {r['acc']:.2f} (raw {r['raw']:.2f})  "
                  f"heard {r['heard']}/{r['ref']}  {flag:7} miss: {' '.join(r['miss'][:14])}")
        tot = sum(r['ref'] for r in rows)
        wacc = sum(r['acc'] * r['ref'] for r in rows) / tot if tot else 0
        wraw = sum(r['raw'] * r['ref'] for r in rows) / tot if tot else 0
        dropped = [r['name'] for r in rows if r['heard'] < 0.5 * r['ref']]
        weak = [r['name'] for r in rows if r['acc'] < 0.9]
        print(f'  overall acc {wacc:.3f} (raw {wraw:.3f}); dropped {dropped or "none"}; weak {weak or "none"}')
        # 5. grid
        g = grid.get(name)
        if not a.no_grid and four:
            g = fit_grid(four, bpm); grid[name] = g
            print(f"  grid: bpm {g['bpm']:.4f}  T {g['T']:.6f}  phase {g['phase']:.4f}  downbeat {g['downbeat_phase']:.4f}"
                  f"  score {g['score']:.3f}  key {g['key']} ({g['keyr']:.2f})")
        # 6. vocal map
        if not a.no_map and four and g:
            dbs, ch, lines = vocal_map(four, g, plan)
            print("  vocal map ('#' rap > -40 dB, '+' faint, '.' silent; one char per beat, '|' per bar):")
            print('\n'.join(lines))
            json.dump({'T': g['T'], 'phase': g['phase'], 'db': [round(d, 1) for d in dbs], 'active': [c == '#' for c in ch]},
                      open(os.path.join(AD, f'{name}_beats.json'), 'w'))
        summary.append((name, wacc, dropped, weak, novox))
    if not a.no_grid:
        json.dump(grid, open(grid_path, 'w'), indent=1)
        print(f'\ngrid -> {grid_path}')
    if len(summary) > 1:
        print('\nRANKING (vocals present first, then no dropped sections, then accuracy):')
        for n, acc, dr, wk, nv in sorted(summary, key=lambda x: (x[4], len(x[2]), -x[1])):
            print(f'  {n:10} acc {acc:.3f}  dropped {len(dr)}  weak {len(wk)}' + ('  NO VOCALS' if nv else ''))


if __name__ == '__main__':
    main()
