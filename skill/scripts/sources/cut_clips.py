#!/usr/bin/env python3
"""cut_clips.py - cut real meeting clips on the exact words; process audio; export 30 fps frames, words and a speaker check.

INPUT  PROJ/sources/clips.json, one entry per clip id:
  "budget": {
    "src":  "raw/budget.mp4",           # relative to PROJ/sources/ (or recordings/<alias>.mp4, or an absolute path)
    "segs": [[13.703, 18.123]],         # seconds in src; several segs are joined in order (drop the umms)
    "who":  "Pat Example", "role": "COO, Acme Robotics", "date": "3 Mar 2027",
    "text": "The price is fine. What I need to know is what the team gets back for it.",
    "denoise": false,                    # optional: true adds afftdn (proven on noisy laptop mics)
    "prompt": "...",                     # optional whisper prompt for this clip
    "snap_ms": 0,                        # optional per-clip snap radius (0 = keep hand-tuned segs exactly)
    "crop": [968, 70, 302, 530]          # optional speaker tile for the lag check (else web/clips.config.js)
  }
  How to find segs: find_quote.py gives the transcript line; `tldv.py cut` makes a ~45 s
  window; transcribe.py on that window gives word times. Take segs from the first word's
  start to the last word's end. Several segs cut out the fillers ("uh", false starts).

WHAT IT DOES (the proven chain from approved films; do not change the numbers casually)
  1. Snap every seg edge to the quietest point within +-80 ms (10 ms RMS window, 1 ms hop), so
     no cut lands inside a syllable. --snap-ms 0 keeps the segs exactly as written.
  2. Per seg, video: libx264 crf 16, preset fast, -r 30, no audio -> sources/clips/<id>_<i>.mov.
     Per seg, audio: 44.1 kHz stereo float with 12 ms linear fade-in/out.
  3. Concatenate: video (concat demuxer, stream copy) -> <id>_v.mov; audio -> <id>_raw.wav.
  4. Frames: fps=30, JPEG q:v 3 -> PROJ/web/assets/clips/<id>/f0001.jpg ... (old frames removed).
  5. Audio chain -> <id>_norm.wav (44.1 kHz stereo; this is what the audio build uses):
       highpass 100 Hz, EQ -5 dB @300 Hz (q, w=1), EQ +3 dB @3 kHz (q, w=1),
       [afftdn nr=12 nf=-40 when "denoise"], acompressor thr -28 dB ratio 2.5 attack 8 release 120 makeup 2,
       loudnorm I=-16 TP=-9 LRA=7
  6. 16 kHz mono <id>.wav -> whisper-1 word timestamps -> <id>.json (clip-relative seconds).
     It prints the word accuracy against "text", with numbers canonicalised. Below 0.9 means
     the cut misses words or the text is wrong. Fix it before building anything on it.
  7. Speaker check: first/mid/last frame of every clip -> sources/clips/speaker_check.jpg, plus
     sources/clips/first_frames.json {id: {"dark_lead_frames", "layout_change", "frames",
     ["crop", "first_good_frame", "lead_corr"]}}.
     LOOK at the sheet: the named speaker must be on screen (tl;dv outlines the active
     speaker tile in blue) from frame 1. A dark lead-in or a layout change (> 15) means a
     tile switch or screen share inside the clip. Move the cut, or plan a crop.
     Lag check: when the clip has a crop (clips.json "crop": [x, y, w, h] in recording px, or
     the crop entry for that id in PROJ/web/clips.config.js), the speaker's tile in the first 40
     frames is correlated with the mid-clip tile. The first frame at >= .8 is "first_good_frame";
     anything but 1 means the meeting view switched late: hold that frame or move the cut.
     Workflow: cut, look at the sheet, measure the crop on f0030.jpg, put it in clips.config.js,
     then `cut_clips.py --check` (no cutting, no API) to run the lag check.
  8. sources/clips/manifest.json: per clip who/role/date/text/dur/frames/fps/segs/words, for
     the web film's clip scenes and the caption timeline.

USAGE
  cut_clips.py [--proj DIR] [--only budget,onboarding] [--snap-ms 80] [--no-tx] [--workers 3]
  cut_clips.py --check [--only budget]   speaker check only, on existing frames
  --only        comma list of clip ids (default: all in clips.json)
  --snap-ms     quiet-point search radius in ms (default 80; 0 = no snapping)
  --no-tx       skip whisper (keeps an existing <id>.json)
  --clips FILE  use another clips.json (default PROJ/sources/clips.json)
Needs ffmpeg, numpy and Pillow (system python3, or $STOPFRAME_PY). The whisper key (OPENAI_API_KEY) comes
from the environment, else from the file named by $STOPFRAME_ENV (default ~/.config/stopframe/.env).
"""
import argparse, json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

try:
    import numpy as np
    from PIL import Image, ImageDraw, ImageFont
except ImportError:  # re-run under the audio python
    fe = os.path.expanduser(os.environ.get('STOPFRAME_PY') or '')
    if fe and os.path.exists(fe) and os.environ.get('STOPFRAME_REEXEC') != '1':  # the audio python may symlink the same
        os.environ['STOPFRAME_REEXEC'] = '1'                                       # binary, so guard with a flag, not a path compare
        os.execv(fe, [fe] + sys.argv)
    raise

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import transcribe as TX  # noqa: E402

SR = 44100
FPS = 30
CHAIN = ('highpass=f=100,equalizer=f=300:t=q:w=1:g=-5,equalizer=f=3000:t=q:w=1:g=3{nr},'
         'acompressor=threshold=-28dB:ratio=2.5:attack=8:release=120:makeup=2,loudnorm=I=-16:TP=-9:LRA=7')
DENOISE = ',afftdn=nr=12:nf=-40'


def proj_dir(arg):
    return os.path.abspath(os.path.expanduser(arg or os.environ.get('FILM_PROJ') or os.getcwd()))


def run(a):
    r = subprocess.run(a, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(f'{" ".join(a[:6])} ... failed: {r.stderr[-400:]}')
    return r


def resolve_src(proj, src):
    for p in (os.path.expanduser(src), os.path.join(proj, 'sources', src),
              os.path.join(proj, 'sources', 'recordings', src), os.path.join(proj, 'sources', 'recordings', src + '.mp4')):
        if os.path.isfile(p):
            return os.path.abspath(p)
    raise FileNotFoundError(f'clip source not found: {src} (looked in PROJ/sources and PROJ/sources/recordings)')


def read_audio(src, start, dur, ch=2):
    """float32 samples [n, ch] at 44.1 kHz, decoded by ffmpeg (input seek, sample accurate)."""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{max(0.0, start):.4f}', '-i', src, '-t', f'{dur:.4f}',
                          '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, ch).copy()


def write_wav(path, y, sr=SR):
    ch = y.shape[1] if y.ndim == 2 else 1
    p = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', str(ch), '-i', '-',
                        '-c:a', 'pcm_s16le', path], input=np.ascontiguousarray(y, dtype=np.float32).tobytes(),
                       capture_output=True)
    if p.returncode:
        raise RuntimeError(p.stderr.decode()[-300:])


def snap(src, t, radius):
    """time of minimum 10 ms RMS energy within t +- radius (1 ms hop)."""
    if radius <= 0:
        return t
    pad = radius + 0.01
    t0 = max(0.0, t - pad)
    y = read_audio(src, t0, 2 * pad, ch=1)[:, 0].astype(np.float64)
    win, hop = int(0.010 * SR), int(0.001 * SR)
    if len(y) < win + hop:
        return t
    c = np.concatenate([[0.0], np.cumsum(y ** 2)])
    starts = np.arange(0, len(y) - win, hop)
    e = (c[starts + win] - c[starts]) / win
    centers = t0 + (starts + win / 2) / SR
    ok = np.abs(centers - t) <= radius
    if not ok.any():
        return t
    k = np.argmin(np.where(ok, e, np.inf))
    return round(float(centers[k]), 3)


def speaker_stats(frame_dir, n, crop=None):
    def g(i):
        return np.asarray(Image.open(os.path.join(frame_dir, f'f{i:04d}.jpg')).convert('L').resize((64, 36)),
                          dtype=np.float32)
    first = g(1); dark = 0
    for i in range(1, n + 1):
        if g(i).mean() < 16:
            dark += 1
        else:
            break
    change = max((float(np.abs(g(i) - first).mean()) for i in range(1, n + 1, 10)), default=0.0)
    st = {'dark_lead_frames': dark, 'layout_change': round(change, 1), 'frames': n}
    if crop:
        # speaker-view lag: tl;dv/Meet switch the big tile to the active speaker a few frames late. Correlate
        # the speaker's tile (crop, recording px) in the first 40 frames with the mid-clip tile; the first
        # frame above .8 is the first good frame. Before it, hold that frame or move the cut.
        x, y, w, h = [int(v) for v in crop]

        def tile(i):
            im = Image.open(os.path.join(frame_dir, f'f{i:04d}.jpg')).convert('L')
            return np.asarray(im.crop((x, y, x + w, y + h)).resize((32, max(8, int(32 * h / max(1, w))))), dtype=np.float64)
        ref = tile(max(1, n // 2)).ravel(); ref = ref - ref.mean()
        corr = []
        for i in range(1, min(40, n) + 1):
            t = tile(i).ravel(); t = t - t.mean()
            den = np.sqrt((t * t).sum() * (ref * ref).sum())
            corr.append(float((t * ref).sum() / den) if den > 0 else 0.0)
        good = next((i + 1 for i, c_ in enumerate(corr) if c_ >= 0.8), None)
        st.update(crop=[x, y, w, h], first_good_frame=good, lead_corr=[round(c_, 2) for c_ in corr[:12]])
    return st


def js_crops(proj):
    """crop rectangles from PROJ/web/clips.config.js (`crop: { id: [x, y, w, h], ... }`, comments ignored)."""
    import re
    f = os.path.join(proj, 'web', 'clips.config.js')
    if not os.path.exists(f):
        return {}
    src = re.sub(r'/\*.*?\*/', '', open(f).read(), flags=re.S)
    src = '\n'.join(l.split('//')[0] for l in src.splitlines())
    m = re.search(r'\bcrop\s*:\s*\{(.*?)\}', src, re.S)
    if not m:
        return {}
    return {k: [int(float(v)) for v in (a_, b_, c_, d_)] for k, a_, b_, c_, d_ in
            re.findall(r'[\'"]?(\w+)[\'"]?\s*:\s*\[\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\]', m.group(1))}


def contact_sheet(proj, rows, out):
    W, H = 480, 270; pad = 8; lab = 30
    sheet = Image.new('RGB', (pad + 3 * (W + pad), pad + len(rows) * (H + lab + pad)), (18, 18, 18))
    d = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.load_default(size=20)
    except TypeError:
        font = ImageFont.load_default()
    for r, (cid, meta, n) in enumerate(rows):
        fd = os.path.join(proj, 'web', 'assets', 'clips', cid)
        y = pad + r * (H + lab + pad)
        d.text((pad, y + 4), f"{cid}  |  {meta.get('who', '?')}, {meta.get('role', '')}  |  {n} frames "
                             f"({n / FPS:.2f} s)  |  first / mid / last", fill=(235, 235, 235), font=font)
        for c, i in enumerate((1, max(1, n // 2), n)):
            im = Image.open(os.path.join(fd, f'f{i:04d}.jpg')).convert('RGB').resize((W, H))
            sheet.paste(im, (pad + c * (W + pad), y + lab))
    sheet.save(out, quality=88)


def process(proj, cid, c, a, cfg, key):
    cd = os.path.join(proj, 'sources', 'clips'); os.makedirs(cd, exist_ok=True)
    src = resolve_src(proj, c['src'])
    segs = [[float(x), float(y)] for x, y in c['segs']]
    sms = float(c.get('snap_ms', a.snap_ms))     # per-clip override; 0 keeps hand-tuned segs exactly
    snapped = [[snap(src, x, sms / 1000), snap(src, y, sms / 1000)] for x, y in segs]
    for (x, y), (x0, y0) in zip(snapped, segs):
        if y - x < 0.2:
            raise ValueError(f'{cid}: seg {x0}-{y0} collapses after snapping')
    parts, auds = [], []
    f = int(.012 * SR)
    for i, (x, y) in enumerate(snapped):
        o = os.path.join(cd, f'{cid}_{i}.mov')
        run(['ffmpeg', '-v', 'error', '-y', '-ss', str(x), '-i', src, '-t', str(round(y - x, 4)), '-c:v', 'libx264',
             '-crf', '16', '-preset', 'fast', '-r', str(FPS), '-an', o])
        parts.append(o)
        au = read_audio(src, x, round(y - x, 4))
        au[:f] *= np.linspace(0, 1, f)[:, None]; au[-f:] *= np.linspace(1, 0, f)[:, None]
        auds.append(au)
    lst = os.path.join(cd, f'{cid}.txt')
    open(lst, 'w').write(''.join(f"file '{os.path.basename(p)}'\n" for p in parts))
    vmov = os.path.join(cd, f'{cid}_v.mov')
    run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', vmov])
    raw = os.path.join(cd, f'{cid}_raw.wav'); write_wav(raw, np.concatenate(auds))
    fd = os.path.join(proj, 'web', 'assets', 'clips', cid)
    if os.path.isdir(fd):
        for x in os.listdir(fd):
            if x.endswith('.jpg'):
                os.remove(os.path.join(fd, x))
    os.makedirs(fd, exist_ok=True)
    run(['ffmpeg', '-v', 'error', '-y', '-i', vmov, '-vf', f'fps={FPS}', '-q:v', '3', os.path.join(fd, 'f%04d.jpg')])
    w16 = os.path.join(cd, f'{cid}.wav')
    run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-ac', '1', '-ar', '16000', w16])
    chain = CHAIN.format(nr=DENOISE if c.get('denoise') else '')
    norm = os.path.join(cd, f'{cid}_norm.wav')
    run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-af', chain, '-ar', str(SR), '-ac', '2', norm])
    wj = os.path.join(cd, f'{cid}.json')
    if not a.no_tx:
        prompt = c.get('prompt') or cfg.get('whisper_prompt') or \
            f"{c.get('who', 'A speaker')} ({c.get('role', '')}) speaking in a business meeting."
        w = TX.transcribe(w16, key, 'whisper-1', prompt, 'en', log=False)
        json.dump(w, open(wj, 'w'), indent=1)
    w = json.load(open(wj)) if os.path.exists(wj) else {'text': '', 'words': []}
    n = len([x for x in os.listdir(fd) if x.endswith('.jpg')])
    acc = None
    if c.get('text') and w.get('text'):
        acc, miss = TX.accuracy(c['text'].replace('...', ' '), w['text'])
    dur = sum(y - x for x, y in snapped)
    json.dump({'segs': segs, 'snapped': snapped, 'snap_ms': sms}, open(os.path.join(cd, f'{cid}.cuts.json'), 'w'))
    stats = speaker_stats(fd, n, c.get('crop') or js_crops(proj).get(cid))
    return cid, dict(who=c.get('who'), role=c.get('role'), date=c.get('date'), text=c.get('text'), src=c['src'],
                     segs=segs, snapped=snapped, dur=round(dur, 3), frames=n, fps=FPS, denoise=bool(c.get('denoise')),
                     heard=w.get('text', '').strip(), accuracy=None if acc is None else round(acc, 3),
                     words=[{'word': x['word'], 'start': round(x['start'], 3), 'end': round(x['end'], 3)}
                            for x in w.get('words', [])]), stats


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--proj'); ap.add_argument('--clips'); ap.add_argument('--only')
    ap.add_argument('--snap-ms', type=float, default=80.0); ap.add_argument('--no-tx', action='store_true')
    ap.add_argument('--workers', type=int, default=3)
    ap.add_argument('--check', action='store_true', help='only redo the speaker check on existing frames')
    a = ap.parse_args()
    proj = proj_dir(a.proj)
    cfg = TX.load_project(proj)
    C = json.load(open(a.clips or os.path.join(proj, 'sources', 'clips.json')))
    ids = a.only.split(',') if a.only else list(C)
    missing = [i for i in ids if i not in C]
    if missing:
        sys.exit(f'not in clips.json: {missing}')
    cd = os.path.join(proj, 'sources', 'clips'); os.makedirs(cd, exist_ok=True)
    mp = os.path.join(cd, 'manifest.json'); ff = os.path.join(cd, 'first_frames.json')
    manifest = json.load(open(mp)) if os.path.exists(mp) else {}
    firsts = json.load(open(ff)) if os.path.exists(ff) else {}
    if a.check:   # speaker check only (after setting crops in web/clips.config.js): no cutting, no API
        crops = js_crops(proj); done = []
        for i in ids:
            fd = os.path.join(proj, 'web', 'assets', 'clips', i)
            n = len([x for x in os.listdir(fd) if x.endswith('.jpg')]) if os.path.isdir(fd) else 0
            if not n:
                print(f'FAIL {i}: no frames in {fd} (run without --check first)'); continue
            st = speaker_stats(fd, n, C[i].get('crop') or crops.get(i)); firsts[i] = st; done.append(i)
            print(f"{i:10} {n:4d} frames  dark lead {st['dark_lead_frames']}  layout change {st['layout_change']}"
                  + (f"  crop {st['crop']}  first good frame {st['first_good_frame']}  lead corr {st['lead_corr'][:6]}"
                     if st.get('crop') else '  (no crop: set one in web/clips.config.js for the lag check)'))
        json.dump(firsts, open(ff, 'w'), indent=1)
        if done:
            sheet = os.path.join(cd, 'speaker_check.jpg')
            contact_sheet(proj, [(i, C[i], firsts[i]['frames']) for i in done], sheet); print(f'speaker check sheet: {sheet}')
        return
    key = None if a.no_tx else TX.load_key(cfg)
    bad = 0
    with ThreadPoolExecutor(a.workers) as ex:
        futs = {i: ex.submit(process, proj, i, C[i], a, cfg, key) for i in ids}
        for i, fu in futs.items():
            try:
                cid, m, st = fu.result()
            except Exception as e:  # noqa: BLE001
                print(f'FAIL {i}: {e}'); bad += 1; continue
            manifest[cid] = m; firsts[cid] = st
            flag = []
            if m['accuracy'] is not None and m['accuracy'] < 0.9:
                flag.append(f"LOW WORD ACCURACY {m['accuracy']:.2f} (heard: {m['heard']!r})")
            if st['dark_lead_frames']:
                flag.append(f"{st['dark_lead_frames']} dark lead frames")
            if st['layout_change'] > 15:
                flag.append(f"layout change {st['layout_change']} (tile switch / screen share?)")
            if st.get('crop') and st.get('first_good_frame') != 1:
                flag.append(f"speaker view lags: first good frame {st.get('first_good_frame') or '> 40'} "
                            f"(hold it or move the cut)")
            moved = [f'{x0:.3f}->{x:.3f}/{y0:.3f}->{y:.3f}' for (x0, y0), (x, y) in zip(m['segs'], m['snapped'])]
            print(f"ok  {cid:10} {m['dur']:6.2f} s  {m['frames']:4d} frames  {len(m['words']):3d} words  "
                  f"acc {m['accuracy'] if m['accuracy'] is not None else '-'}  cuts {' '.join(moved)}"
                  + (('   !! ' + '; '.join(flag)) if flag else ''), flush=True)
    json.dump(manifest, open(mp, 'w'), indent=1)
    json.dump(firsts, open(ff, 'w'), indent=1)
    done = [i for i in ids if i in manifest and os.path.isdir(os.path.join(proj, 'web', 'assets', 'clips', i))]
    if done:
        sheet = os.path.join(cd, 'speaker_check.jpg')
        contact_sheet(proj, [(i, C[i], manifest[i]['frames']) for i in done], sheet)
        print(f'speaker check sheet: {sheet}  (open it and confirm the named speaker is on screen from frame 1)')
    print(f'manifest: {mp}')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
