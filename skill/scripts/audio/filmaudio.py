"""
filmaudio.py - the audio engine of the stopframe skill.

Everything generic from the reference build (an approved 5:40 rap + narration film) lives here. The per-film
decisions (which music takes, arrangement, narration order, sfx cues) live in the project's audio/build.py (copied
from template/audio/build.py). Every number below is the tuned one: pointed at the reference film's data, the same
build reproduced its final_mix.wav and timeline.json byte for byte.
Do not "tidy" the maths: the order of float operations is part of the proven result.

USAGE (from a project build script; see template/audio/build.py for the full, commented call order)
    import sys, os; sys.path.insert(0, os.path.expanduser('~/.claude/skills/stopframe/scripts/audio'))
    import filmaudio as fa
    F = fa.Film(work='PROJ/audio/_work', out='PROJ/web')
    F.load_part('p1', 'PROJ/audio/stems4/htdemucs/p1_t3', T, phase)   # grid.json gives T + phase per take
    F.load_narration(ND, 'PROJ/audio/narr/'); F.load_clips(ids, 'PROJ/sources/clips/'); F.load_sfx(names, 'PROJ/sfx/')
    ... arrangement (addb / tight / tagged / lead_of / clip_bed / intro_ramp / loop_bed / cut_vocal_after) ...  F.beat_map() helps
    F.layout()
    ... placement (place_seq / duck_run / duck_seq / place_clip_events / sfx / sfx_clip_events / riser) ...
    F.narr_lines(ND); F.rap_lines(part, keys, V, D, plan, words) per part; F.clip_lines(clips_meta); F.sort_lines()
    F.render_stems(); F.retime_rap(); F.resolve_emph(EMPH)
    F.render_buses(); F.clarity(); F.match_rap_sections(); F.auto_level()
    F.punchlines(); F.music_mix(); F.master(); F.write_timeline(); F.qa_report()
    Narrated film (no rap): template/audio/build_narration.py (skips rap_lines / retime_rap / match_rap_sections).
    Proof that the engine still makes a known film bit for bit: selftest.py (next to this file).
    Run with $STOPFRAME_PY, else python3 (needs librosa, soundfile, scipy). ffmpeg must be on PATH.

INPUT CONTRACTS
    stems      <stem_dir>/{vocals,drums,bass,other}.wav  (demucs htdemucs 4-stem split of one music take)
    grid       T (seconds per beat) and phase (time of beat 0) from grid.json (scripts/music/takes.py)
    narration  <narr_dir>/<key>.mp3 + <key>.json (ElevenLabs /with-timestamps 'alignment': characters,
               character_start_times_seconds, character_end_times_seconds)
    clips      <clip_dir>/<id>_norm.wav (loudness-normalised clip audio, starts at the first kept word)
               <clip_dir>/<id>.json      (whisper verbose_json of that wav: {'words': [{'word','start','end'}]})
    clip meta  sources/clips.json {id: {'who','role','date','text', ...}}  ('text' = verbatim caption)
    sfx        <sfx_dir>/<name>.mp3; punchline ops need hit, tick, shimmer; the standard cues use whoosh, dot, riser
    plan       ElevenLabs music composition plan (plan_<part>.json): sections[].section_name / duration_ms
    words      whisper words of the take's VOCAL STEM (<take>_words.json): {'words': [{'word','start','end'}]}
    lyrics     V[section] = sung lines (numbers as words), D[section] = caption lines (numerals), same shape
    emphasis   EMPH = [dict(line, frm, to, ops, cap, vis, big[, hit_at])] (ops in PUNCH_OPS; see template/audio/emph.py)

OUTPUTS (in `out`)
    final_mix.wav (44.1 kHz 16-bit, -14 LUFS integrated, -1.5 dBTP), final_mix.m4a (AAC 256k),
    timeline.json (lines/words/caption tokens/clips/sections/emph) and data.js (window.TL + window.AU envelopes)
    Intermediates in `work`: _{vox,narr,carve}_{in,out}.wav, mix_raw.wav, mix_master.wav (~350 MB).

THE PROVEN SETTINGS (each fixed a rejected draft; see reference/10-lessons.md)
    tightening   TTS silence < -50 dB: lead trimmed to 40 ms, tail to 60 ms, internal pauses > .25 s cut to .18 s
                 rap: silent beats (< -40 dB) cut in 2-beat pairs, 2-beat runs only if < -55 dB and interior
    narration    every line normalised to -20 LUFS before the bus; bus auto-levelled to the rap's active RMS +.5 dB
    clips        start .12 s into their bed; bed = max(4 beats, offset+last word+gap-lead, offset+last word+.12)
    ducks        plateaus per narration run (.8 intro, .6 outro), .7 under clips, 120 ms before / 150 ms after
    vocal chain  VOX_CHAIN; narration NARR_CHAIN; every rap section matched to -16 LUFS (50 ms ramps)
    music        voice envelope (80 ms look-ahead, 200 ms hold, 60 ms attack, 350 ms release):
                 -1 dB with no voice, -6 dB under voice, drops at least +2 dB; CARVE_CHAIN blended in under voice
    master       peak .7 -> BUS_CHAIN (1.5:1 comp + .84 limiter) -> two-pass LINEAR loudnorm -14 LUFS / -1.5 dBTP
"""
import json, re, os, subprocess, difflib, math, sys
import numpy as np, soundfile as sf, librosa
from scipy.signal import butter, sosfiltfilt

_HERE = os.path.dirname(os.path.abspath(__file__))
if _HERE not in sys.path: sys.path.insert(0, _HERE)
import lu  # noqa: E402  (K-weighted LUFS, same folder)

SR = 44100
STEMS = ['vocals', 'drums', 'bass', 'other']
FULL = dict(vocals=1, drums=1, bass=1, other=1)          # full take (rap sections, drops)
INST = dict(vocals=0, drums=1, bass=1, other=1)          # instrumental (outro bed, intro top)
BED = dict(vocals=0, drums=.9, bass=.8, other=.7)        # default clip bed (then low-passed lp=1, mg=.5)
# intro ramp stages (gains, low-pass amount, music gain): pads -> +bass -> drums low-passed -> drums -> full instrumental
INTRO_STAGES = [(dict(vocals=0, drums=0, bass=0, other=1), .75, .9), (dict(vocals=0, drums=0, bass=.5, other=1), .45, .9)]
INTRO_BUILD = [(dict(vocals=0, drums=.3, bass=.8, other=1), .2, .9), (dict(vocals=0, drums=.55, bass=1, other=1), .05, .9), (INST, 0, 1)]

# ffmpeg chains (exact strings from the reference build)
VOX_CHAIN = ("highpass=f=90,equalizer=f=170:t=q:w=1.2:g=-3,equalizer=f=400:t=q:w=1.4:g=-2,equalizer=f=3600:t=q:w=0.9:g=4,"
             "highshelf=f=10000:g=2,deesser=i=0.35:m=0.5:f=0.5,acompressor=threshold=-24dB:ratio=3:attack=5:release=80:knee=6:makeup=2")
NARR_CHAIN = "highpass=f=80,equalizer=f=220:t=q:w=1:g=-4,equalizer=f=3000:t=q:w=1:g=2.5,acompressor=threshold=-30dB:ratio=2.5:attack=8:release=120:makeup=2"
CARVE_CHAIN = "equalizer=f=3500:t=q:w=0.8:g=-3.5,equalizer=f=1200:t=q:w=1:g=-1.5"
BUS_CHAIN = 'acompressor=threshold=-16dB:ratio=1.5:attack=30:release=200:knee=8:makeup=1,alimiter=limit=0.84:attack=5:release=60:level=false'
LOUDNORM = 'loudnorm=I=-14:TP=-1.5:LRA=11'

PUNCH_OPS = ('vgain', 'dropout', 'dropout_all', 'dropout_word', 'tapestop', 'double', 'throw', 'subhit', 'tick', 'shimmer',
             'duckbed', 'duckbed_deep')


# ------------------------------------------------------------------ helpers
def ld(p, sr=SR):
    """read any audio file as float64 (channels, samples) at `sr` (soxr resample when needed)"""
    y, r = sf.read(p, always_2d=True)
    if r != sr: y = librosa.resample(y.T, orig_sr=r, target_sr=sr).T
    return y.T.astype(np.float64)


def load_text(*paths):
    """exec the project's text files (lyrics.py, display.py, emph.py) into one namespace dict"""
    ns = {}
    for p in paths: exec(open(p).read(), ns)
    return ns


def smooth(x, sec, sr=SR):
    w = max(1, int(sec * sr)); return np.convolve(x, np.ones(w) / w, mode='same')


def gate(N, a, b, depth, fa=.012, fb=.012, sr=SR):
    """gain curve of length N: 1, ramp (fa s) to `depth` at a, hold to b, ramp back (fb s)"""
    g = np.ones(N); a_, b_ = int(a * sr), int(b * sr); f1, f2 = int(fa * sr), int(fb * sr)
    g[a_:b_] = depth; g[max(0, a_ - f1):a_] = np.linspace(1, depth, a_ - max(0, a_ - f1)); g[b_:b_ + f2] = np.linspace(depth, 1, len(g[b_:b_ + f2])); return g


def tighten_narr(x, al, thr=-50, keep_in=.18, lead=.04, tail=.06, sr=SR):
    """TTS audio + ElevenLabs alignment -> (tightened audio, re-mapped alignment).
    Silence = 10 ms frames under `thr` dB. Leading silence trimmed to `lead`, trailing to `tail`,
    internal pauses longer than .25 s cut down to `keep_in`; 5 ms fades on every kept piece."""
    m = x.mean(0); h = int(.01 * sr); n = len(m) // h
    db = 20 * np.log10(np.sqrt((m[:n * h].reshape(n, h) ** 2).mean(1)) + 1e-9); sil = db < thr
    runs = []; i = 0
    while i < n:
        if sil[i]:
            j = i
            while j < n and sil[j]: j += 1
            runs.append((i * .01, j * .01)); i = j
        else: i += 1
    cuts = []   # (start, end) of audio removed, in seconds
    for a, b in runs:
        if a <= 0.001: cuts.append((0, max(0, b - lead)))
        elif b >= n * .01 - .001: cuts.append((a + tail, len(m) / sr))
        elif b - a > .25: cuts.append((a + keep_in / 2, b - keep_in / 2))
    keep = []; last = 0.
    for a, b in cuts:
        if a > last: keep.append((last, a))
        last = max(last, b)
    if last < len(m) / sr: keep.append((last, len(m) / sr))
    f = int(.005 * sr); parts = []
    for a, b in keep:
        seg = x[:, int(a * sr):int(b * sr)].copy()
        if seg.shape[1] > 2 * f: seg[:, :f] *= np.linspace(0, 1, f); seg[:, -f:] *= np.linspace(1, 0, f)
        parts.append(seg)
    y = np.concatenate(parts, axis=1)

    def remap(t):
        out = 0.
        for a, b in keep:
            if t <= a: return out
            if t <= b: return out + (t - a)
            out += b - a
        return out
    al2 = dict(al); al2['character_start_times_seconds'] = [remap(t) for t in al['character_start_times_seconds']]
    al2['character_end_times_seconds'] = [remap(t) for t in al['character_end_times_seconds']]
    return y, al2


# ---- number canonicalisation (whisper writes "97"/"850,000", lyrics say "ninety-seven") ----
UN = {w: i for i, w in enumerate('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split())}
TE = {w: 10 * (i + 2) for i, w in enumerate('twenty thirty forty fifty sixty seventy eighty ninety'.split())}
isnum = lambda w: all(x in UN or x in TE or x in ('hundred', 'thousand', 'million') for x in w.split('-')) and w != ''
cl = lambda s: re.sub(r"[^a-z0-9\-]", '', s.lower().replace(',', ''))


def canon(tokens):
    """tokens -> [(canonical token, [source indexes])]; spelled numbers collapse to one digit token"""
    out = []; i = 0; toks = [cl(t) for t in tokens]
    while i < len(toks):
        if isnum(toks[i]):
            j = i; run = []
            while j < len(toks) and (isnum(toks[j]) or (toks[j] == 'and' and j + 1 < len(toks) and isnum(toks[j + 1]) and run)):
                if toks[j] != 'and': run += toks[j].split('-')
                j += 1
            cur = tot = 0
            for w in run:
                if w in UN: cur += UN[w]
                elif w in TE: cur += TE[w]
                elif w == 'hundred': cur = max(cur, 1) * 100
                else: tot += max(cur, 1) * (1000 if w == 'thousand' else 10 ** 6); cur = 0
            out.append((str(tot + cur), list(range(i, j)))); i = j
        else:
            out.append((re.sub('[^a-z0-9]', '', toks[i]), [i])); i += 1
    return out


def caps_w(disp, ws):
    """display tokens -> word times: exact word matches anchor; the tokens between anchors (numbers, '$200', '13.5%', '6x', 'P&L')
    take the unmatched words in the same gap in order, so each lights on the first word it stands for"""
    toks = disp.split(); nt = lambda x: re.sub('[^a-z0-9]', '', x.lower())
    A = [nt(x) for x in toks]; B = [nt(w['w']) for w in ws]
    sm = difflib.SequenceMatcher(None, A, B, autojunk=False)
    blocks = [bl for bl in sm.get_matching_blocks() if bl.size]
    tt = [None] * len(toks)
    for bl in blocks:
        for q in range(bl.size): tt[bl.a + q] = ws[bl.b + q]['t']
    pa, pb = 0, 0
    for bl in blocks + [type('E', (), {'a': len(toks), 'b': len(ws), 'size': 0})()]:
        ga = list(range(pa, bl.a)); gb = list(range(pb, bl.b))
        for i, ti in enumerate(ga):
            if gb: tt[ti] = ws[gb[min(len(gb) - 1, int(i * len(gb) / len(ga)))]]['t']
        pa, pb = bl.a + bl.size, bl.b + bl.size
    for i in range(len(tt)):
        if tt[i] is None: tt[i] = tt[i - 1] + .15 if i else ws[0]['t']
    return [{'d': d, 't': round(t, 3)} for d, t in zip(toks, tt)]


def caps_uniform(disp, t0, t1):
    """fallback caption timing by character position (only when no word times exist; caps_w is the standard)"""
    toks = disp.split(); tot = len(disp); pos_ = 0; out = []
    for tok in toks: out.append({'d': tok, 't': round(t0 + pos_ / tot * (t1 - t0), 3)}); pos_ += len(tok) + 1
    return out


def cont_tag(tag):
    """'V2b' (the tail of verse 2 sung after a clip) belongs to section 'V2'; every other tag (clip beds included,
    e.g. 'clip:q2b') is its own section"""
    return tag[:-1] if not tag.startswith('clip:') and re.fullmatch(r'.*\d+b', tag) else tag


# ------------------------------------------------------------------ the film
class Film:
    """One film's audio build. Attributes keep the reference build's names (ST, ACT, ACTDB, VENV, nar, nal, CLIPS,
    items ...) so build.py reads like the original. Times are seconds on the OUTPUT timeline unless named src/beat."""

    def __init__(self, work, out, sr=SR, clip_off=.12, xfade=.008, tail=3, fps=30):
        if sr != lu.SR: raise ValueError(f'sr must be {lu.SR}: lu.py (section loudness matching) measures {lu.SR} Hz only')
        os.makedirs(work, exist_ok=True); os.makedirs(out, exist_ok=True)
        self.work = os.path.join(work, ''); self.out = out.rstrip('/')
        self.sr = sr; self.CLIP_OFF = clip_off; self.xfade = xfade; self.tail = tail; self.fps = fps
        self.ST, self.ACTDB, self.ACT, self.VENV = {}, {}, {}, {}
        self.BT = None; self.BAR = None
        self.nar, self.nal, self.CLIPS, self.cdur, self.cvend, self.cwords, self.fx = {}, {}, {}, {}, {}, {}, {}
        self.items = []; self.events = []
        self.PLACE_Q = []; self.place = {}; self.narr_section = {}; self.risers = []
        self.lines = []; self.clips = []; self.align = {}

    def dur(self, x): return x.shape[1] / self.sr

    # ============================== sources ==============================
    def load_part(self, part, stem_dir, T, phase, act_db=-40):
        """load one music take's 4 demucs stems + its beat grid; per-beat vocal level ACTDB (dB), ACT (beat voiced
        if > act_db), VENV (10 ms vocal envelope, dB). The first part loaded sets BT (beat length) and BAR."""
        SR = self.sr
        S = {s: ld(os.path.join(stem_dir, s + '.wav'), SR) for s in STEMS}
        S['T'] = T; S['ph'] = phase; self.ST[part] = S
        if self.BT is None: self.BT = T; self.BAR = 4 * T
        elif abs(T - self.BT) > 1e-3:
            print(f'WARNING {part}: beat {T:.5f}s differs from the first part ({self.BT:.5f}s). Clip beds, lead_of and the '
                  'punchline grid use the first part\'s beat: generate every part at the same BPM.')
        v = S['vocals'].mean(0); nbt = int((v.shape[0] / SR - S['ph']) / T)
        self.ACTDB[part] = [20 * np.log10(np.sqrt(np.mean(v[int((S['ph'] + i * T) * SR):int((S['ph'] + (i + 1) * T) * SR)] ** 2)) + 1e-9) for i in range(nbt)]
        self.ACT[part] = [d > act_db for d in self.ACTDB[part]]
        h = int(.01 * SR); n = len(v) // h; self.VENV[part] = 20 * np.log10(np.sqrt((v[:n * h].reshape(n, h) ** 2).mean(1)) + 1e-9)

    def beat_map(self, part, plan=None):
        """print the take's beats as a vocal-activity strip ('#' voiced, '.' silent, ':' quiet < -55 dB) with the
        composition-plan sections that start in each row as name@beat. Use it to choose the beat ranges for tight()/clip_bed()."""
        S = self.ST[part]; A = self.ACT[part]; Dd = self.ACTDB[part]; secs = []
        if plan:
            t = S['ph']
            for s in plan['sections']:
                secs.append((int(round((t - S['ph']) / S['T'])), s['section_name'])); t += s['duration_ms'] / 1000
        print(f"{part}: {len(A)} beats, T={S['T']:.5f}s phase={S['ph']:.4f}s")
        for b0 in range(0, len(A), 16):
            strip = ''.join('#' if A[b] else (':' if Dd[b] < -55 else '.') for b in range(b0, min(len(A), b0 + 16)))
            names = [f'{n}@{bb}' for bb, n in secs if b0 <= bb < b0 + 16]
            print(f"  beat {b0:4d} bar {b0 // 4:3d} src {S['ph'] + b0 * S['T']:7.2f}s  {strip:16s}  {' '.join(names)}")

    def src_onset(self, part, s0, lim=.6):
        """first voiced 10 ms frame (> -36 dB) of the vocal stem at/after s0 - .06 (within lim s)"""
        e = self.VENV[part]; i0 = max(0, int((s0 - .06) / .01)); i1 = min(len(e), int((s0 + lim) / .01))
        for i in range(i0, i1):
            if e[i] > -36: return max(s0 - .06, i * .01)
        return s0

    def load_narration(self, keys, narr_dir, lufs=-20):
        """ElevenLabs lines -> tightened (tighten_narr) and every line normalised to `lufs` LUFS"""
        for k in keys:
            self.nar[k], self.nal[k] = tighten_narr(ld(os.path.join(narr_dir, k + '.mp3'), self.sr), json.load(open(os.path.join(narr_dir, k + '.json'))), sr=self.sr)
            _l = lu.lufs_int(self.nar[k])
            if np.isfinite(_l): self.nar[k] = self.nar[k] * 10 ** ((lufs - _l) / 20)   # every narration line at the same loudness

    def load_clips(self, ids, clip_dir):
        """meeting clips: <id>_norm.wav + <id>.json (whisper words). cvend = end of the last spoken word"""
        for n in ids:
            self.CLIPS[n] = ld(os.path.join(clip_dir, n + '_norm.wav'), self.sr)
            self.cdur[n] = self.CLIPS[n].shape[1] / self.sr
            self.cwords[n] = json.load(open(os.path.join(clip_dir, n + '.json')))['words']
            if not self.cwords[n]: raise ValueError(f'{clip_dir}{n}.json has no words: re-run cut_clips.py without --no-tx for {n}')
            self.cvend[n] = self.cwords[n][-1]['end']   # last spoken word inside each clip

    def load_sfx(self, names, sfx_dir, ext='.mp3'):
        for n in names: self.fx[n] = ld(os.path.join(sfx_dir, n + ext), self.sr)

    # ============================== arrangement (beat items) ==============================
    def addb(self, part, beats, g=FULL, lp=0., mg=1., tag=''):
        """append source beats of `part` to the film. g = stem gains, lp = low-pass amount (0..1, 650 Hz),
        mg = music gain, tag = section id (V*/H* = rap sections, 'clip:<id>' = clip bed, others free)"""
        for b in beats: self.items.append(dict(part=part, beat=b, g=g, lp=lp, mg=mg, tag=tag))

    def tight(self, part, b0, b1, keep_lead=False):
        """silent runs: 3+ beats -> cut the largest even number (keep >=1); a 2-beat run that is truly silent (< -55 dB) -> cut both"""
        out = []; i = b0; A = self.ACT[part]; Dd = self.ACTDB[part]
        while i < b1:
            if not A[i]:
                j = i
                while j < b1 and not A[j]: j += 1
                run = j - i
                if keep_lead and i == b0: cut = 0
                elif run >= 3: cut = ((run - 1) // 2) * 2
                elif run == 2 and max(Dd[i], Dd[i + 1]) < -55 and 0 < i - b0 and j < b1: cut = 2
                else: cut = 0
                keep_head = run - cut
                out += list(range(i, i + keep_head)) + list(range(i + keep_head + cut, j)); i = j
            else: out.append(i); i += 1
        return out

    def tagged(self, part, beats, ranges):
        """add FULL beats whose tag comes from source-beat ranges {tag: (b0, b1)} (one tightened run, several sections)"""
        for b in beats:
            tg = next(t for t, (a, z) in ranges.items() if a <= b < z); self.items.append(dict(part=part, beat=b, g=FULL, lp=0., mg=1., tag=tg))

    def lead_of(self, part, beats):
        """seconds of silent beats at the head of a beat list (the clip bed can be that much shorter)"""
        k = 0
        while k < len(beats) and not self.ACT[part][beats[k]]: k += 1
        return k * self.BT

    def clip_bed(self, part, bars, n, lead_after, g=BED, lp=1., gap=.38):
        """bed for clip n: loops the source bars (bar = 4 beats), low-passed, music gain .5; the clip starts CLIP_OFF in.
        Length = max(4 beats, offset + last word + gap - lead of the next verse, offset + last word + .12): the bed always
        outlasts the speaker."""
        need = self.CLIP_OFF + self.cvend[n] + gap - lead_after
        L = max(4, math.ceil(need / self.BT), math.ceil((self.CLIP_OFF + self.cvend[n] + .12) / self.BT))   # the bed always outlasts the speaker
        src = [b * 4 + q for b in bars for q in range(4)]
        i0 = len(self.items); self.addb(part, [src[i % len(src)] for i in range(L)], g, lp, .5, 'clip:' + n)
        self.events.append((i0, 'clip', n, self.CLIP_OFF, L))

    def intro_ramp(self, part, need, b0=0, tag='intro'):
        """long narrated intro built in post from the take's first 4 bars (beats b0..b0+15), looped so it lasts >= need s:
        pads only (lp .75) -> pads + bass (lp .45) ... then drums low-passed -> drums -> full instrumental (3 x 4 bars).
        Keeps the music gen's own intro <= 4 bars (lesson B4)."""
        bars_needed = math.ceil(need / self.BAR); pre = max(4, bars_needed - 12); pre = int(math.ceil(pre / 4) * 4)
        if pre == 4: self.addb(part, range(b0, b0 + 8), *INTRO_STAGES[0], tag); self.addb(part, range(b0 + 8, b0 + 16), *INTRO_STAGES[1], tag)
        else:
            for q in range(pre // 4): self.addb(part, range(b0, b0 + 16), *INTRO_STAGES[min(q, 1)], tag)
        for gains, lp_, mg_ in INTRO_BUILD:
            self.addb(part, range(b0, b0 + 16), gains, lp_, mg_, tag)

    def loop_bed(self, part, bars, need, g=INST, lp=0., mg=1., tag='', even=4):
        """bed for narration (narrated films, outros): loops source bars (4 beats each) for at least `need` s,
        rounded up to a multiple of `even` beats so the backbeat survives the next join. Returns the beat count."""
        L = math.ceil(need / self.BT); L += (-L) % even
        src = [b * 4 + q for b in bars for q in range(4)]
        self.addb(part, [src[i % len(src)] for i in range(L)], g, lp, mg, tag)
        return L

    def cut_vocal_after(self, src_t):
        """on the LAST added item: silence the vocal after source time src_t (12 ms fade), e.g. drop a pickup word"""
        self.items[-1]['vcut'] = src_t

    # ============================== layout ==============================
    def layout(self):
        """give every item its output offset o and length L (samples); N = film length + 8 ms + tail"""
        SR = self.sr; self.X = X = int(self.xfade * SR); p = 0
        for it in self.items:
            L = int(round(self.ST[it['part']]['T'] * SR)); it['L'] = L; it['o'] = p; p += L
        self.p = p; self.N = N = p + X + SR * self.tail
        self.BEATS = [it['o'] / SR for it in self.items]
        self.tags_start = {}
        for it in self.items: self.tags_start.setdefault(it['tag'], it['o'] / SR)
        self.duck = np.ones(N)
        return N

    def beat_le(self, t): return max([b for b in self.BEATS if b <= t + 1e-6], default=0.)

    def beat_ge(self, t): return min([b for b in self.BEATS if b >= t - 1e-6], default=self.BEATS[-1])

    def tag_start(self, tag): return self.tags_start[tag]

    def tag_dur(self, tag): return sum(it['L'] for it in self.items if it['tag'] == tag) / self.sr

    # ============================== placement (rendered later, in queue order) ==============================
    def put(self, x, t, g=1., bus='sfx'): self.PLACE_Q.append((bus, x, t, g))

    def duckr(self, t0, t1, lvl):
        """music gain plateau `lvl` from t0 - .12 to t1 + .15 (smoothed 100 ms later)"""
        N = self.N; SR = self.sr
        s0 = max(0, int((t0 - .12) * SR)); e0 = min(N, int((t1 + .15) * SR)); self.duck[s0:e0] = np.minimum(self.duck[s0:e0], lvl)

    def seq_dur(self, seq):
        """length of a placement sequence [(key, gap_after)], key = narration key or 'clip:<id>'"""
        return sum((self.cdur[k[5:]] if k.startswith('clip:') else self.dur(self.nar[k])) + g for k, g in seq)

    def place_seq(self, seq, t, section, clip_duck=.7):
        """place narration lines / clips back to back from t; returns the end time. Narration lines get `section`
        in the timeline. A clip inside a sequence ducks the music to clip_duck for its full length."""
        for k, gap in seq:
            if k.startswith('clip:'):
                n = k[5:]; self.place[k] = t; self.put(self.CLIPS[n], t, 1., 'clip'); self.duckr(t, t + self.cdur[n], clip_duck); t += self.cdur[n] + gap; continue
            self.place[k] = t; self.narr_section[k] = section; self.put(self.nar[k], t, 1., 'narr'); t += self.dur(self.nar[k]) + gap
        return t

    def narr_end(self, k): return self.place[k] + self.dur(self.nar[k])

    def duck_run(self, k0, k1, lvl):
        """one duck plateau across a narration run k0..k1 (never per line: per-line ducks pump, lesson C8)"""
        self.duckr(self.place[k0], self.narr_end(k1), lvl)

    def duck_seq(self, seq, lvl):
        """duck_run over every run of consecutive narration keys in a placement sequence (clips keep their own duck)"""
        run = []
        for k, _ in list(seq) + [('clip:', 0)]:
            if k.startswith('clip:'):
                if run: self.duck_run(run[0], run[-1], lvl)
                run = []
            else: run.append(k)

    def place_clip_events(self, duck=.7, tail=.1):
        """put every clip_bed() clip at bed start + CLIP_OFF, music ducked until its last word + tail"""
        for i0, kind, n, off, k_ in self.events:
            t0 = self.items[i0]['o'] / self.sr + off; self.place['clip:' + n] = t0; self.put(self.CLIPS[n], t0, 1., 'clip'); self.duckr(t0, t0 + self.cvend[n] + tail, duck)

    def sfx(self, n, t, g):
        if t >= 0: self.put(self.fx[n], t, g)

    def sfx_clip_events(self, pre=('whoosh', -.35, .3), on=('dot', -.05, .4), end=('whoosh', -.25, .18)):
        """standard clip transition cues: whoosh into the bed, dot on the clip start, soft whoosh out of the bed
        (never a hit at the clip end: it lands on the speaker's punchline, lesson C7)"""
        for i0, kind, n, off, k_ in self.events:
            tb = self.items[i0]['o'] / self.sr; self.sfx(pre[0], tb + pre[1], pre[2]); self.sfx(on[0], tb + off + on[1], on[2])
            tb_end = tb + k_ * self.BT; self.sfx(end[0], tb_end + end[1], end[2])

    def riser(self, t, hold_until, g=.5, floor=.2, swell=.25, name='riser'):
        """riser from t: held at `floor` (-14 dB) until hold_until (end of the last intro line), then swells to full over
        `swell` s into the drop (lesson C9). Mixed into the sfx bus after the placement queue."""
        self.risers.append((name, t, hold_until, g, floor, swell))

    # ============================== words / lines ==============================
    def src2out(self, part, ts):
        """source time of `part` -> output time (None when that beat was cut or has no vocal)"""
        S = self.ST[part]; bt = int((ts - S['ph']) // S['T'])
        for it in self.items:
            if it['part'] == part and it['beat'] == bt and it['g']['vocals'] > 0:
                return it['o'] / self.sr + (ts - (S['ph'] + bt * S['T']))
        return None

    def words_for(self, k, off):
        a = self.nal[k]; out = []; cur = ''; cs = None
        for c, s_, e_ in zip(a['characters'], a['character_start_times_seconds'], a['character_end_times_seconds']):
            if c.isspace():
                if cur: out.append({'w': cur, 't': round(cs + off, 3), 'e': round(pe + off, 3)}); cur = ''
                continue
            if not cur: cs = s_
            cur += c; pe = e_
        if cur: out.append({'w': cur, 't': round(cs + off, 3), 'e': round(pe + off, 3)})
        return out

    def narr_lines(self, ND):
        """timeline lines for every placed narration key (ND = display text dict, in ND order)"""
        for k in ND:
            if k not in self.place: print('narration', k, 'was never placed: no line'); continue
            ws = self.words_for(k, self.place[k])
            self.lines.append({'id': k, 'section': self.narr_section[k], 'speaker': 'narr', 'text': ND[k], 'start': ws[0]['t'], 'end': ws[-1]['e'], 'words': ws, 'cap': caps_w(ND[k], ws)})

    def rap_lines(self, part, keys, V, D, plan, words):
        """align sung lyrics V[k] to whisper words of the vocal stem inside each plan section, map to output time.
        Prints per section: alignment coverage and LOST words (whisper words sitting in removed beats: fix the cut)."""
        SR = self.sr; S = self.ST[part]; ACT = self.ACT; t = S['ph']; secs = {}
        for s in plan['sections']: secs[s['section_name']] = (t, t + s['duration_ms'] / 1000); t += s['duration_ms'] / 1000
        for k in keys:
            if k not in secs: raise KeyError(f'lyric section {k} is not a section of the {part} plan: {list(secs)}')
            a, b = secs[k]; lw = [w for l in V[k] for w in l.split()]
            hw = [w for w in words if a - 1.0 <= w['start'] <= b + 1.0]
            A = canon(lw); B = canon([w['word'] for w in hw])
            sm = difflib.SequenceMatcher(None, [x[0] for x in A], [x[0] for x in B], autojunk=False)
            tt = [None] * len(lw)
            for bi in sm.get_matching_blocks():
                for q in range(bi.size):
                    ia, ib = A[bi.a + q][1], B[bi.b + q][1]
                    s0, e0 = hw[ib[0]]['start'], hw[ib[-1]]['end']
                    for r, li in enumerate(ia): tt[li] = (s0 + (e0 - s0) * r / len(ia), s0 + (e0 - s0) * (r + 1) / len(ia))
            known = [i for i, x in enumerate(tt) if x]
            if not known:
                raise ValueError(f'{k}: none of the lyric words were heard in {part} between {a:.1f}s and {b:.1f}s '
                                 f'({len(hw)} whisper words there). The take dropped this section (regenerate it) or the '
                                 'plan / words file belongs to another take.')
            cov = len(known) / len(lw)
            for i in range(len(tt)):
                if tt[i] is None:
                    pv = max([q for q in known if q < i], default=None); nx = min([q for q in known if q > i], default=None)
                    if pv is not None and nx is not None: f = (i - pv) / (nx - pv); s0 = tt[pv][1] + (tt[nx][0] - tt[pv][1]) * f; tt[i] = (s0, s0 + .18)
                    elif pv is not None: tt[i] = (tt[pv][1] + .22 * (i - pv), tt[pv][1] + .22 * (i - pv) + .18)
                    else: tt[i] = (tt[nx][0] - .22 * (nx - i), tt[nx][0] - .22 * (nx - i) + .18)
            lost = [w['word'] for w in hw if a <= w['start'] <= b and self.src2out(part, w['start']) is None and self.src2out(part, w['end'] - .05) is None]
            print(k, 'align', round(cov, 2), 'LOST' if lost else '', lost); self.align[k] = (cov, lost)
            bt_ = lambda x: int((x - S['ph']) // S['T'])
            for i in range(1, len(tt)):   # a word that whisper parked in a silent beat belongs right after the previous word
                if tt[i - 1][1] - tt[i - 1][0] > 1.0: tt[i - 1] = (tt[i - 1][0], tt[i - 1][0] + .45)
                s0, e0 = tt[i]
                if 0 <= bt_(s0) < len(ACT[part]) and not ACT[part][bt_(s0)] and not ACT[part][max(0, bt_(s0) - 1)]:
                    d0 = min(.45, max(.15, e0 - s0)); tt[i] = (tt[i - 1][1] + .03, tt[i - 1][1] + .03 + d0)
            wi = 0
            for li, (l, dl) in enumerate(zip(V[k], D[k])):
                n = len(l.split()); ws = []
                for j_, (tok, (s0, e0)) in enumerate(zip(l.split(), tt[wi:wi + n])):
                    if j_ == 0: s0 = self.src_onset(part, s0)
                    o0 = self.src2out(part, s0); o1 = self.src2out(part, e0)
                    if o0 is None: o0 = self.src2out(part, s0 + .05) or 0
                    if o1 is None: o1 = o0 + .2
                    ws.append({'w': tok, 't': round(o0, 3), 'e': round(min(max(o1, o0 + .05), o0 + .9), 3)})
                wi += n
                self.lines.append({'id': f'{k}.{li}', 'section': k, 'speaker': 'rap', 'text': dl, 'start': ws[0]['t'], 'end': ws[-1]['e'], 'words': ws, 'cap': caps_w(dl, ws)})

    def clip_lines(self, meta):
        """timeline clips + clip lines (whisper word times shifted to the placement; caption = verbatim meta text)"""
        for n in self.CLIPS:
            if 'clip:' + n not in self.place: print('clip', n, 'was loaded but never placed: left out of the timeline'); continue
            t0 = self.place['clip:' + n]; wj = self.cwords[n]; cd = self.cdur[n]
            ws = [{'w': w['word'], 't': round(t0 + w['start'], 3), 'e': round(t0 + w['end'], 3)} for w in wj]
            self.clips.append({'id': n, 'start': round(t0, 3), 'end': round(t0 + cd, 3), 'dur': round(cd, 3), 'frames': int(round(cd * self.fps)), **{k: meta[n][k] for k in ['who', 'role', 'date', 'text']}})
            self.lines.append({'id': 'clip:' + n, 'section': 'clip', 'speaker': 'clip', 'text': meta[n]['text'], 'start': round(t0, 3), 'end': round(t0 + cd, 3), 'words': ws, 'cap': caps_w(meta[n]['text'], ws)})

    def sort_lines(self): self.lines.sort(key=lambda l: l['start'])

    # ============================== render ==============================
    def render_stems(self):
        """render every beat item into drum/bass/other/vocal buses (8 ms crossfades) + low-pass and music-gain curves"""
        SR = self.sr; N = self.N; X = self.X
        self.Dr = np.zeros((2, N)); self.Bs = np.zeros((2, N)); self.Ot = np.zeros((2, N)); self.VX = np.zeros((2, N))
        self.lpa = np.zeros(N); self.mge = np.zeros(N)
        fin = np.linspace(0, 1, X); fout = np.linspace(1, 0, X); BUSS = {'vocals': self.VX, 'drums': self.Dr, 'bass': self.Bs, 'other': self.Ot}
        for it in self.items:
            S = self.ST[it['part']]; a = int(round((S['ph'] + it['beat'] * S['T']) * SR)); L = it['L']; o = it['o']
            for s in STEMS:
                g = it['g'][s]
                if g == 0: continue
                ch = S[s][:, a:a + L + X].copy()
                if ch.shape[1] < L + X: ch = np.pad(ch, ((0, 0), (0, L + X - ch.shape[1])))
                ch[:, :X] *= fin; ch[:, L:] *= fout
                if s == 'vocals' and it.get('vcut'):
                    k0 = int((it['vcut'] - (S['ph'] + it['beat'] * S['T'])) * SR); f_ = int(.012 * SR)
                    if 0 < k0 < ch.shape[1]: ch[:, k0:] = 0; ch[:, max(0, k0 - f_):k0] *= np.linspace(1, 0, k0 - max(0, k0 - f_))
                BUSS[s][:, o:o + L + X] += g * ch
            self.lpa[o:o + L] = it['lp']; self.mge[o:o + L] = it['mg']
        self.mge[self.p:] = self.mge[self.p - 1]

    def retime_rap(self):
        """re-time rap words against the RENDERED vocal: a word sitting in silence moves to the next voiced frame,
        then snaps to the nearest onset (.2 s for a line's first word, .1 s otherwise); words stay >= 60 ms apart (lesson C12)"""
        SR = self.sr
        _vm = self.VX.mean(0); _h = int(.01 * SR); _n = len(_vm) // _h
        vdb = 20 * np.log10(np.sqrt((_vm[:_n * _h].reshape(_n, _h) ** 2).mean(1)) + 1e-9)
        _y22 = librosa.resample(_vm.astype(np.float32), orig_sr=SR, target_sr=22050)
        ONS = librosa.onset.onset_detect(y=_y22, sr=22050, backtrack=True, units='time', hop_length=256)
        moved = 0
        for l in self.lines:
            if l['speaker'] != 'rap': continue
            prev = -1.
            for i, w in enumerate(l['words']):
                t0_ = w['t']; t = t0_; fi = int(t / .01)
                if fi < _n and vdb[fi:fi + 20].max() < -30:
                    nxt = next((k for k in range(fi, min(_n, fi + 90)) if vdb[k] > -28), None)
                    if nxt is not None: t = nxt * .01
                lim = .2 if i == 0 else .1
                near = ONS[np.abs(ONS - t) <= lim]
                if len(near): t = float(near[np.argmin(np.abs(near - t))])
                t = max(t, prev + .06); w['t'] = round(t, 3); w['e'] = round(max(w['e'], t + .08), 3); prev = t
                moved += abs(t - t0_) > .05
            l['start'] = l['words'][0]['t']; l['end'] = l['words'][-1]['e']; l['cap'] = caps_w(l['text'], l['words'])
        print('rap words re-timed:', moved)

    def resolve_emph(self, EMPH):
        """word-anchored punchlines -> times. t0 = first word onset, t1 = last word end; ga/gb = the beat-grid window
        (ga = beat at/before t0, or t0 itself for dropout_word; gb = beat at/after t1, at least one beat after ga)"""
        self.LB = LB = {l['id']: l for l in self.lines}
        _nw = lambda s: re.sub('[^a-z0-9]', '', s.lower())

        def wfind(lid, w, last=False):
            if lid not in LB: raise KeyError(f'emph line {lid!r} is not a timeline line (rap ids are <section>.<i>, narration '
                                             f'ids are the ND keys, clips are clip:<id>); lines: {sorted(LB)[:12]}...')
            ws = LB[lid]['words']; c = [q for q in ws if _nw(q['w']).startswith(_nw(w))]
            if not c: raise KeyError(f'{w!r} not in {lid} (use the sung/spoken word): {[q["w"] for q in ws]}')
            return c[-1] if last else c[0]
        EM = []
        for e in EMPH:
            bad = [o for o in e['ops'] if o not in PUNCH_OPS]
            if bad: raise ValueError(f"unknown punchline op(s) {bad} on {e['line']}; known: {PUNCH_OPS}")
            a = wfind(e['line'], e['frm']); b = wfind(e['line'], e['to'], last=True) if e['to'] != e['frm'] else a
            if b['t'] < a['t']: b = a
            EM.append(dict(e, t0=a['t'], t1=b['e'], tlast=b['t']))
        for e in EM:
            e['ga'] = e['t0'] if 'dropout_word' in e['ops'] else self.beat_le(e['t0'] - .04)
            e['gb'] = self.beat_ge(e['t1'] - .05)
            if e['gb'] - e['ga'] < self.BT * .9: e['gb'] = self.beat_ge(e['ga'] + self.BT)
        self.EM = EM
        return EM

    def render_buses(self):
        """flush the placement queue into narr / clip / sfx buses, then the risers"""
        SR = self.sr; N = self.N
        self.BUS = BUS = {k: np.zeros((2, N)) for k in ('narr', 'clip', 'sfx')}
        for bus, x, t, g in self.PLACE_Q:
            if t < 0: continue
            s0 = int(t * SR); e0 = min(N, s0 + x.shape[1]); BUS[bus][:, s0:e0] += g * x[:, :e0 - s0]
        # riser: held down under the last intro line, swells into the drop
        for name, RISER_T, n6e, g, floor, swell in self.risers:
            R = self.fx[name].copy(); rs = int(RISER_T * SR)
            rg = np.ones(R.shape[1]); tt_ = RISER_T + np.arange(R.shape[1]) / SR
            rg = np.where(tt_ < n6e, floor, np.minimum(1, floor + (tt_ - n6e) / swell * (1 - floor))); R *= rg
            e0 = min(N, rs + R.shape[1]); BUS['sfx'][:, rs:e0] += g * R[:, :e0 - rs]

    def ff(self, x, chain, tag):
        """run a bus through an ffmpeg filter chain (16-bit wav round trip, as the reference build did), padded/cut to N"""
        N = self.N; SR = self.sr
        a = self.work + f'_{tag}_in.wav'; b = self.work + f'_{tag}_out.wav'
        sf.write(a, x.T.astype(np.float32), SR)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', a, '-af', chain, '-ar', str(SR), '-ac', '2', b], check=True)
        y, _ = sf.read(b, always_2d=True); y = y.T.astype(np.float64)
        if y.shape[1] < N: y = np.pad(y, ((0, 0), (0, N - y.shape[1])))
        return y[:, :N]

    def clarity(self, vox_chain=VOX_CHAIN, narr_chain=NARR_CHAIN):
        """clarity chains: rap vocal (fills the 3-5 kHz hole, cuts 160 Hz boom, de-ess, 3:1) and narration bus"""
        self.vox_p = self.ff(self.VX, vox_chain, 'vox'); self.narr_p = self.ff(self.BUS['narr'], narr_chain, 'narr'); self.clip_p = self.BUS['clip'].copy()

    def match_rap_sections(self, target=-16., prefixes='VH', ramp=.05):
        """every rap section (tag starting with one of `prefixes`, vocals on; 'V2b' joins 'V2') to `target` LUFS"""
        SR = self.sr; N = self.N
        secs_rap = {}
        for it in self.items:
            if it['tag'][:1] in prefixes and it['g']['vocals'] > 0:
                a, b = secs_rap.get(cont_tag(it['tag']), (1e9, 0)); secs_rap[cont_tag(it['tag'])] = (min(a, it['o'] / SR), max(b, (it['o'] + it['L']) / SR))
        vgain_env = np.ones(N)
        tgt = target
        for k, (a, b) in secs_rap.items():
            lv = lu.seg_lufs(self.vox_p, a, b)
            if np.isfinite(lv): vgain_env[int(a * SR):int(b * SR)] = 10 ** ((tgt - lv) / 20)
        vgain_env = smooth(vgain_env, ramp, SR); self.vox_p *= vgain_env
        self.secs_rap = secs_rap

    # 10 ms frame analysis used by levelling and the voice envelope
    def rmsf(self, x):
        H = int(.01 * self.sr); NF = self.N // H
        m = x.mean(0)[:NF * H].reshape(NF, H); return np.sqrt((m ** 2).mean(1))

    @staticmethod
    def active(r):
        nz = r[r > 1e-5]
        return r > (np.percentile(nz, 70) * .12 if len(nz) else 1)

    def act_rms(self, x):
        r = self.rmsf(x); a = self.active(r)
        return np.sqrt((r[a] ** 2).mean()) if a.any() else 1.

    def auto_level(self, narr_db=.5, clip_db=0, ref_db=-19.2):
        """narration and clip buses to the rap vocal's ACTIVE rms (+narr_db / +clip_db). A film with no rap vocal
        (narration only) levels to ref_db instead: the reference film's rap vocal active RMS after its chain (-19.2 dB)."""
        _rv, _rn, _rc = self.act_rms(self.vox_p), self.act_rms(self.narr_p), self.act_rms(self.clip_p)
        if not self.active(self.rmsf(self.vox_p)).any(): _rv = 10 ** (ref_db / 20); print('no rap vocal: levelling narration/clips to', ref_db, 'dB')
        self.narr_p *= _rv / _rn * 10 ** (narr_db / 20); self.clip_p *= _rv / _rc * 10 ** (clip_db / 20)
        print('levels dB: vox', round(20 * np.log10(_rv), 1), 'narr', round(20 * np.log10(_rn), 1), 'clip', round(20 * np.log10(_rc), 1))

    def punchlines(self):
        """apply every resolved punchline op (see template/audio/emph.py for what each op does)"""
        SR = self.sr; N = self.N; BT = self.BT; fx = self.fx; Dr, Bs, Ot, vox_p = self.Dr, self.Bs, self.Ot, self.vox_p
        self.fxb = fxb = np.zeros((2, N)); venv = np.zeros(N); self.bedg = bedg = np.ones(N); self.lp_extra = lp_extra = np.zeros(N)

        def add_fx(y, t, g=1.):
            o = int(t * SR); e_ = min(N, o + y.shape[-1])
            if o < 0 or e_ <= o: return
            if y.ndim == 1: fxb[:, o:e_] += g * y[:e_ - o]
            else: fxb[:, o:e_] += g * y[:, :e_ - o]
        bp = butter(2, [450, 4500], 'band', fs=SR, output='sos')
        for e in self.EM:
            ops = e['ops']; big = e.get('big', 0)
            if 'vgain' in ops: a_, b_ = int((e['t0'] - .03) * SR), int((e['t1'] + .06) * SR); venv[a_:b_] = max(venv[a_:b_].max() if b_ > a_ else 0, 2. if big else 1.5)
            if 'dropout' in ops: g = gate(N, e['ga'], e['gb'], 0., sr=SR); Dr *= g; Bs *= g; Ot *= gate(N, e['ga'], e['gb'], .55, sr=SR)
            if 'dropout_all' in ops or 'dropout_word' in ops:
                g = gate(N, e['ga'], e['gb'], 0., .02, .012, SR); Dr *= g; Bs *= g; Ot *= g
            if 'tapestop' in ops:
                a_, b_ = int((e['ga'] - BT) * SR), int(e['ga'] * SR); n_ = b_ - a_
                rate = np.linspace(1, 0, n_) ** 1.5; idx = a_ + np.cumsum(rate)
                for arr in (Dr, Bs, Ot):
                    for c in range(2): arr[c, a_:b_] = np.interp(idx, np.arange(N), arr[c]) * np.linspace(1, .25, n_)
            if 'double' in ops:
                a_, b_ = int((e['t0'] - .03) * SR), int((e['t1'] + .08) * SR); seg = vox_p[:, a_:b_].mean(0)
                if len(seg) > 2048:
                    w = np.hanning(len(seg)) ** .08
                    for c, (d, cents) in enumerate(((.016, 9), (.024, -9))):
                        y = librosa.effects.pitch_shift(seg, sr=SR, n_steps=cents / 100) * w; o = a_ + int(d * SR); e_ = min(N, o + len(y)); fxb[c, o:e_] += .5 * y[:e_ - o]
            if 'throw' in ops:
                a_, b_ = int((e['tlast'] - .02) * SR), int((e['t1'] + .05) * SR); seg = sosfiltfilt(bp, vox_p[:, a_:b_].mean(0))
                if len(seg) > 400:
                    f = min(len(seg) // 4, int(.015 * SR)); seg[:f] *= np.linspace(0, 1, f); seg[-f:] *= np.linspace(1, 0, f)
                    for k in range(1, 5):
                        o = a_ + int(k * BT * .75 * SR); e_ = min(N, o + len(seg)); amp = .5 * .42 ** (k - 1); c = k % 2
                        fxb[c, o:e_] += amp * seg[:e_ - o]; fxb[1 - c, o:e_] += amp * .45 * seg[:e_ - o]
            if 'subhit' in ops:
                # on the slam beat (gb) for rap; on the word itself for narration (no beat slam there). hit_at overrides.
                at = e.get('hit_at') or ('t0' if self.LB[e['line']]['speaker'] == 'narr' else 'gb')
                add_fx(fx['hit'], e[at] - .02, .32 if big else .25)
            if 'tick' in ops: add_fx(fx['tick'], e['t0'] - .01, .55)
            if 'shimmer' in ops: add_fx(fx['shimmer'], e['t0'] - .05, .3)
            if 'duckbed' in ops: bedg *= gate(N, e['t0'] - .15, e['t1'] + .15, .35, .15, .25, SR); lp_extra[int((e['t0'] - .15) * SR):int((e['t1'] + .15) * SR)] = .6
            if 'duckbed_deep' in ops: bedg *= gate(N, e['t0'] - .15, e['t1'] + .15, .15, .15, .25, SR)
        self.venv = 10 ** (smooth(venv, .03, SR) / 20)

    def music_mix(self, drops=('drop', 'drop2'), quiet_db=-1., voice_db=-6., drop_db=2., lp_hz=650, carve=CARVE_CHAIN,
                  look=.08, hold=.2, att=.06, rel=.35):
        """music: low-pass stages, voice-driven level, EQ carve under the voice; then the full mix sum"""
        SR = self.sr; N = self.N
        music = self.Dr + self.Bs + self.Ot
        lpa = np.maximum(smooth(self.lpa, .12, SR), smooth(self.lp_extra, .1, SR)); mge = smooth(self.mge, .1, SR); duck = smooth(self.duck, .1, SR)
        sos = butter(4, lp_hz, 'low', fs=SR, output='sos'); mlp = sosfiltfilt(sos, music, axis=1)
        music = music * (1 - lpa) + mlp * lpa
        music_c = self.ff(music, carve, 'carve')
        FR = .01; H = int(FR * SR); NF = N // H
        act = self.active(self.rmsf(self.vox_p)) | self.active(self.rmsf(self.narr_p)) | self.active(self.rmsf(self.clip_p))
        a2 = act.copy()
        for k in range(1, int(round(look / FR)) + 1): a2[:-k] |= act[k:]            # 80 ms look-ahead
        for k in range(1, int(round(hold / FR)) + 1): a2[k:] |= act[:-k]           # 200 ms hold
        ca, cr = 1 - np.exp(-FR / att), 1 - np.exp(-FR / rel); env = np.zeros(NF); y_ = 0.
        for i in range(NF):
            x_ = 1. if a2[i] else 0.; y_ += (x_ - y_) * (ca if x_ > y_ else cr); env[i] = y_
        V = np.repeat(env, H); V = np.pad(V, (0, N - len(V)), constant_values=V[-1])
        gdb = quiet_db + (voice_db - quiet_db) * V
        for tg in drops:
            if tg not in self.tags_start: continue
            a_ = int(self.tags_start[tg] * SR); b_ = a_ + int(sum(it['L'] for it in self.items if it['tag'] == tg)); gdb[a_:b_] = np.maximum(gdb[a_:b_], drop_db)
        musicdyn = (music * (1 - V) + music_c * V) * (10 ** (smooth(gdb, .02, SR) / 20)) * mge * duck * smooth(self.bedg, .02, SR)
        self.VOICE = V
        self.mix = musicdyn + self.vox_p * self.venv + self.narr_p + self.clip_p + self.BUS['sfx'] + self.fxb

    def master(self, peak=.7, tail=.6, fade=1.0, m4a=True):
        """trim to last item + tail, 1 s fade, peak -> BUS_CHAIN -> two-pass linear loudnorm -> final_mix.wav (+ .m4a)"""
        SR = self.sr; RD = self.work; OUT = self.out
        mix = self.mix
        end = self.items[-1]['o'] / SR + self.items[-1]['L'] / SR + tail
        mix = mix[:, :int(end * SR)]; fo = int(fade * SR); mix[:, -fo:] *= np.linspace(1, 0, fo)
        mix = mix / np.abs(mix).max() * peak
        sf.write(RD + 'mix_raw.wav', mix.T.astype(np.float32), SR)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', RD + 'mix_raw.wav', '-af', BUS_CHAIN, RD + 'mix_master.wav'], check=True)
        m1 = subprocess.run(['ffmpeg', '-hide_banner', '-i', RD + 'mix_master.wav', '-af', LOUDNORM + ':print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
        ms = json.loads(m1[m1.rindex('{'):m1.rindex('}') + 1])
        ln = f"{LOUDNORM}:measured_I={ms['input_i']}:measured_TP={ms['input_tp']}:measured_LRA={ms['input_lra']}:measured_thresh={ms['input_thresh']}:offset={ms['target_offset']}:linear=true"
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', RD + 'mix_master.wav', '-af', ln, '-ar', str(SR), OUT + '/final_mix.wav'], check=True)
        if m4a: subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', OUT + '/final_mix.wav', '-c:a', 'aac', '-b:a', '256k', OUT + '/final_mix.m4a'], check=True)
        self.FD = FD = mix.shape[1] / SR
        self.mix = mix
        print('mix done', round(FD, 2), 'pre-norm I', ms['input_i'], 'punchlines', len(self.EM))
        return FD

    # ============================== timeline + envelopes ==============================
    def write_timeline(self):
        """timeline.json (TL) + data.js (window.TL, window.AU) for the web film.
        TL: duration, lines[id,section,speaker,text,start,end,words[w,t,e],cap[d,t]], clips, sections[id,start,end],
            emph[line,t0,t1,slam,cap[d,t,lvl,line],vis,big].  AU (per video frame): rms, low (<150 Hz), 24 bands 40-8000 Hz;
            beats and bars (output seconds)."""
        SR = self.sr; OUT = self.out; FD = self.FD; LB = self.LB; items = self.items; fps = self.fps
        EMPH_TL = []
        for e in self.EM:
            capt = []
            for tok, lvl in e.get('cap', []):
                l = LB[e['line']]; hit = [c for c in l['cap'] if c['d'] == tok and e['t0'] - .6 <= c['t'] <= e['t1'] + .6] or [c for c in l['cap'] if c['d'] == tok]
                if hit: capt.append({'d': tok, 't': hit[0]['t'], 'lvl': lvl, 'line': e['line']})
                else: print('emph caption token not found:', repr(tok), 'in', e['line'])
            slam = e['gb'] if any(o in e['ops'] for o in ('dropout', 'dropout_all', 'dropout_word')) else e['t0']
            EMPH_TL.append({'line': e['line'], 't0': round(e['t0'], 3), 't1': round(e['t1'], 3), 'slam': round(slam, 3), 'cap': capt, 'vis': e.get('vis', []), 'big': e.get('big', 0)})
        sections = []
        for it in items:
            tg = cont_tag(it['tag'])
            if sections and sections[-1]['id'] == tg: sections[-1]['end'] = round((it['o'] + it['L']) / SR, 3)
            else: sections.append({'id': tg, 'start': round(it['o'] / SR, 3), 'end': round((it['o'] + it['L']) / SR, 3)})
        bars = [round(it['o'] / SR, 3) for it in items if it['beat'] % 4 == 0]
        y, sr = librosa.load(OUT + '/final_mix.wav', sr=22050, mono=True)
        hop = int(sr / fps); rms = librosa.feature.rms(y=y, frame_length=hop * 2, hop_length=hop)[0]
        Sx = np.abs(librosa.stft(y, n_fft=2048, hop_length=hop)); fr = librosa.fft_frequencies(sr=sr, n_fft=2048)
        low = Sx[fr < 150].mean(0); edges = np.geomspace(40, 8000, 25)
        bands = np.array([Sx[(fr >= a) & (fr < b)].mean(0) for a, b in zip(edges[:-1], edges[1:])]); bands = bands / (np.percentile(bands, 98, axis=1, keepdims=True) + 1e-9)
        nfr = int(FD * fps) + 2; nz = lambda x: np.clip(x / (np.percentile(x, 99) + 1e-9), 0, 1.2)
        beats = [round(it['o'] / SR, 3) for it in items]
        au = {'dur': FD, 'beats': beats, 'bars': bars, 'rms': [round(float(v), 3) for v in nz(rms)[:nfr]], 'low': [round(float(v), 3) for v in nz(low)[:nfr]], 'bands': [[round(float(v), 2) for v in np.clip(bands[:, i], 0, 1.2)] for i in range(min(nfr, bands.shape[1]))]}
        TL = {'duration': FD, 'lines': self.lines, 'clips': self.clips, 'sections': sections, 'emph': EMPH_TL}
        json.dump(TL, open(OUT + '/timeline.json', 'w'), indent=1)
        open(OUT + '/data.js', 'w').write('window.TL=' + json.dumps(TL) + ';\nwindow.AU=' + json.dumps(au) + ';\n')
        self.TL, self.AU, self.sections = TL, au, sections
        print('final', round(FD, 2))
        for s in sections: print(f"{s['start']:7.2f}-{s['end']:7.2f} {s['id']}")
        return TL

    # ============================== QA ==============================
    def qa_report(self, gap=.8, overlap=.12):
        """print the audio QA every build (reference/04-audio-build-and-mix.md section 9): alignment coverage + LOST words,
        voice gaps > gap s (each must be a deliberate drop, lesson C2), line overlaps > overlap s, loudness per section
        of the final mix (rap sections should sit within about +-.7 LU of each other). Returns a dict of the findings."""
        print('--- audio QA')
        print('alignment:', ', '.join(f'{k} {c:.2f}' for k, (c, l) in self.align.items()))
        for k, (c, l) in self.align.items():
            if c < .95 or l: print(f'  CHECK {k}: coverage {c:.2f}' + (f'  LOST {l} (sung words in removed beats: fine only if cut on purpose)' if l else ''))
        spans = sorted((w['t'], w['e']) for l in self.lines for w in l['words'])
        gaps = []; cur = None
        for a, b in spans:
            if cur is not None and a - cur > gap: gaps.append((round(cur, 2), round(a, 2), round(a - cur, 2)))
            cur = b if cur is None else max(cur, b)
        secs = getattr(self, 'sections', [])
        where = lambda t: max([s for s in secs if s['start'] <= t], key=lambda s: s['start'], default={'id': '?'})['id']
        print(f'voice gaps > {gap}s: {len(gaps)}')
        for a, b, d in gaps: print(f'  {a:7.2f}-{b:7.2f}  {d:.2f}s  in {where(a)}')
        # the gap list starts at the first word, so music alone before it is invisible there. The reference film's first word: .98 s.
        # intro_ramp() is never shorter than 16 bars (34.3 s at 112 BPM): a short intro script leaves the start empty.
        lead = spans[0][0] if spans else 0.
        if lead > 1.5: print(f'LEAD-IN {lead:.2f}s of music before the first word (reference film: 0.98 s): dead air. The intro ramp is at '
                             f'least 16 bars ({16 * (self.BAR or 0):.1f} s); write about {(lead - 1) * 3.6:.0f} more words of intro '
                             f'narration (TTS pace ~3.6 words/s) or move lines/clips into the intro (reference/05-audio-build-and-mix.md, narrated film)')
        L = sorted(self.lines, key=lambda l: l['start']); ovl = []
        for a, b in zip(L, L[1:]):
            if b['start'] < a['end'] - overlap: ovl.append((a['id'], b['id'], round(a['end'] - b['start'], 2)))
        print(f'line overlaps > {overlap}s: {len(ovl)}')
        for a, b, d in ovl: print(f'  {a} -> {b}  {d:.2f}s')
        loud = {}
        if os.path.exists(self.out + '/final_mix.wav') and secs:
            y, r = sf.read(self.out + '/final_mix.wav', always_2d=True); y = y.T
            print(f'loudness: film {lu.lufs_int(y):.2f} LUFS')
            for s in secs:
                if s['end'] - s['start'] < .5: continue
                loud[f"{s['id']}@{s['start']:.0f}"] = lv = lu.seg_lufs(y, s['start'], s['end'])
                print(f"  {s['start']:7.2f}-{s['end']:7.2f} {s['id']:14s} {lv:6.2f}")
            rap = [loud[f"{s['id']}@{s['start']:.0f}"] for s in secs if s['id'][:1] in 'VH' and s['end'] - s['start'] >= 3]
            rap = [v for v in rap if np.isfinite(v)]
            if rap: print(f'  rap sections (>= 3 s) span {min(rap):.2f} .. {max(rap):.2f} ({max(rap) - min(rap):.2f} LU, aim <= 1.4)')
        return {'gaps': gaps, 'overlaps': ovl, 'loudness': loud, 'align': self.align, 'lead': lead}
