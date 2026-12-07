#!/usr/bin/env python3
"""transcribe.py - OpenAI transcription with word + segment timestamps (whisper-1), or a gpt-4o-transcribe second opinion.

Word timestamps drive everything downstream: clip cut points, caption timing, lyric scoring
and punchline placement. The prompt matters. Put the names, brands and jargon in it (e.g.
"Business meeting between Acme Robotics and Example Foods. Dana, Pat, Lee. Gripper kit G2,
ERP, CRM, scorecard."), or whisper will misspell them.

USAGE
  transcribe.py INPUT OUT.json [--prompt "..."] [--language en]
        whisper-1, response_format=verbose_json, timestamp_granularities word+segment.
        INPUT is any audio/video; it is converted to 16 kHz mono wav with ffmpeg. Past the
        25 MB upload limit (~13 min at 16 kHz) the audio is split into ~600 s chunks at pauses. Each
        chunk gets the same prompt, and the timestamps are offset back into one JSON:
        {"text","duration","segments":[{start,end,text}],"words":[{word,start,end}]}.
        Prints the segments as '  start-  end text'.
  transcribe.py INPUT OUT.json --model gpt-4o-transcribe [--prompt "..."]
        Text-only second opinion (that model has no timestamps): writes {"model","text"}.
        Use it when whisper's words look wrong, e.g. a mumbled number in a clip or a
        rapped line in a music take.
  --ref "expected text"   also print word accuracy against the text you expected, with
                          numbers canonicalised ("ninety" == "90")
  --prompt-file FILE      read the prompt from a file (e.g. the project's glossary)
  --chunk SEC             send SEC-second pieces (timestamps are offset back). Whisper can skip a
                          quiet or phone-quality speaker entirely on a long file: use
                          --loudnorm --chunk 15 and a NEUTRAL prompt (e.g. "A sales rep explains
                          when customers send inquiries."). Edges move to the nearest pause
                          (quietest 300 ms within +-SEC/4) so no phrase is split: a phrase cut by a
                          fixed edge is dropped by whisper.
  --loudnorm              ffmpeg loudnorm (I=-16, TP=-1.5) before the 16 kHz conversion
  PROMPT LEAKS: if the output repeats the prompt (a run of the prompt's own names and brands)
  whisper heard nothing it could use; the text is hallucinated. Shorten or neutralise the prompt.
  --proj DIR              project root (for the project.json "whisper_prompt" default)
  --dry-run               print the exact request fields (no audio bytes) and exit

Key: OPENAI_API_KEY from the environment, else from the file named by $STOPFRAME_ENV
(default ~/.config/stopframe/.env). Never printed.
Proven use: clip words (cut_clips.py calls this), rap-take words (takes.py), final-mix
verification.
"""
import argparse, difflib, json, os, shutil, ssl, subprocess, sys, tempfile, time, urllib.error, urllib.request, uuid

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from textnorm import canon_tokens  # noqa: E402

LIMIT = 24_000_000      # bytes; OpenAI's upload limit is 25 MB
CHUNK = 600.0           # seconds per chunk when over the limit
LOUDNORM = 'loudnorm=I=-16:TP=-1.5:LRA=11'   # --loudnorm: lift quiet / phone-quality speakers before whisper
ENV_FILE = os.path.expanduser(os.environ.get('STOPFRAME_ENV') or '~/.config/stopframe/.env')


def proj_dir(arg):
    return os.path.abspath(os.path.expanduser(arg or os.environ.get('FILM_PROJ') or os.getcwd()))


def load_project(proj):
    cfg = {}
    f = os.path.join(proj, 'project.json')
    if os.path.exists(f):
        cfg.update(json.load(open(f)))
    return cfg


def env_key(name):
    """name from the environment, else from ENV_FILE ($STOPFRAME_ENV, default ~/.config/stopframe/.env); '' if missing."""
    if os.environ.get(name):
        return os.environ[name]
    if os.path.exists(ENV_FILE):
        for line in open(ENV_FILE):
            line = line.strip()
            if line.startswith(name + '='):
                v = line.split('=', 1)[1].strip().strip('"\'')
                if v:
                    return v
    return ''


def load_key(cfg=None):
    k = env_key('OPENAI_API_KEY')
    if not k:
        sys.exit(f'OPENAI_API_KEY missing: export it, or put it in {ENV_FILE} (or the file $STOPFRAME_ENV names)')
    return k


def ssl_ctx():
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


def fields_for(model, prompt, language):
    if model == 'whisper-1':
        f = [('model', 'whisper-1'), ('response_format', 'verbose_json'), ('timestamp_granularities[]', 'word'),
             ('timestamp_granularities[]', 'segment')]
    else:
        f = [('model', model), ('response_format', 'json')]
    if prompt:
        f.append(('prompt', prompt))
    if language:
        f.append(('language', language))
    return f


def post(key, fields, wav_bytes, tries=5):
    bd = uuid.uuid4().hex; body = b''
    for k, v in fields:
        body += f'--{bd}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
    body += (f'--{bd}\r\nContent-Disposition: form-data; name="file"; filename="a.wav"\r\n'
             f'Content-Type: audio/wav\r\n\r\n').encode() + wav_bytes + f'\r\n--{bd}--\r\n'.encode()
    for a in range(tries):
        try:
            r = urllib.request.Request('https://api.openai.com/v1/audio/transcriptions', data=body,
                                       headers={'Authorization': 'Bearer ' + key,
                                                'Content-Type': 'multipart/form-data; boundary=' + bd})
            # a stalled connection must not hang for 10 min on a 15 s chunk: ~60 s + 0.5 s per s of audio, max 600
            tmo = min(600, 60 + len(wav_bytes) / 32000 * 0.5)
            return json.loads(urllib.request.urlopen(r, timeout=tmo, context=ssl_ctx()).read())
        except urllib.error.HTTPError as e:
            msg = e.read()[:300]
            if e.code in (429, 500, 502, 503, 504) and a < tries - 1:
                print(f'  http {e.code}, retry in {10 * (a + 1)} s', file=sys.stderr); time.sleep(10 * (a + 1)); continue
            sys.exit(f'transcription failed: HTTP {e.code} {msg}')
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            if a < tries - 1:
                print(f'  {type(e).__name__}: {str(e)[:80]}, retry in {10 * (a + 1)} s', file=sys.stderr)
                time.sleep(10 * (a + 1)); continue
            sys.exit(f'transcription failed: {e}')


def to_wav16(src, dst, start=None, dur=None, loudnorm=False):
    cmd = ['ffmpeg', '-v', 'error', '-y']
    if start is not None:
        cmd += ['-ss', f'{start:.3f}']
    cmd += ['-i', src]
    if dur is not None:
        cmd += ['-t', f'{dur:.3f}']
    if loudnorm:
        cmd += ['-af', LOUDNORM]
    cmd += ['-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', dst]
    subprocess.run(cmd, check=True)


def duration(path):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path],
                       capture_output=True, text=True)
    return float(r.stdout.strip())


def split_points(wav, total, step):
    """chunk edges [0, e1, ..., total]: each nominal edge (every `step` s) moves to the quietest 300 ms
    within +-min(step/4, 10) s, so no word is cut in half (a split word, or a phrase straddling a
    fixed 15 s edge, is dropped by whisper). Needs numpy; without it the edges stay fixed."""
    edges = [0.0]; t = step
    try:
        import numpy as np, wave
        with wave.open(wav) as w:
            sr = w.getframerate(); y = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64)
        fr = int(0.02 * sr); n = len(y) // fr
        e = (y[:n * fr].reshape(n, fr) ** 2).mean(1)
        e = np.convolve(e, np.ones(15) / 15, mode='same')            # 300 ms smoothing = centre of a pause
    except Exception:  # noqa: BLE001  (no numpy: fixed edges)
        e = None
    while t < total - 1.0:
        c = t
        if e is not None:
            r = min(step / 4, 10.0)
            lo = max(int((t - r) / 0.02), int((edges[-1] + step / 2) / 0.02)); hi = min(len(e), int((t + r) / 0.02))
            if hi > lo:
                c = (lo + int(np.argmin(e[lo:hi]))) * 0.02 + 0.01
        edges.append(round(c, 3)); t = c + step
    edges.append(total)
    return edges


def transcribe(inp, key, model='whisper-1', prompt=None, language='en', log=True, chunk=None, loudnorm=False):
    """returns the merged response dict (whisper: text/duration/segments/words; other: text).
    chunk: seconds per request (None = one request, or 600 s chunks past the upload limit).
    loudnorm: normalise loudness first (quiet or phone-quality speakers)."""
    tmp = tempfile.mkdtemp(prefix='tx_')
    try:
        wav = os.path.join(tmp, 'a.wav'); to_wav16(inp, wav, loudnorm=loudnorm)
        if not chunk and os.path.getsize(wav) <= LIMIT:
            chunks = [(0.0, wav)]
        else:
            step = float(chunk or CHUNK)
            total = duration(wav); edges = split_points(wav, total, step); chunks = []
            for k, (t0, t1) in enumerate(zip(edges[:-1], edges[1:])):
                p = os.path.join(tmp, f'c{k}.wav'); to_wav16(wav, p, t0, t1 - t0); chunks.append((t0, p))
            if log:
                why = f'--chunk {step:g}' if chunk else f'{total:.0f} s > upload limit'
                print(f'  {why}: {len(chunks)} chunks, split at pauses: '
                      + ' '.join(f'{e:.2f}' for e in edges[1:-1]), file=sys.stderr)
        out = {'text': '', 'segments': [], 'words': []}
        for off, p in chunks:
            w = post(key, fields_for(model, prompt, language), open(p, 'rb').read())
            out['text'] = (out['text'] + ' ' + w.get('text', '')).strip()
            for s in w.get('segments', []) or []:
                s = dict(s); s['start'] += off; s['end'] += off; out['segments'].append(s)
            for x in w.get('words', []) or []:
                x = dict(x); x['start'] += off; x['end'] += off; out['words'].append(x)
            for k in ('task', 'language'):
                if k in w:
                    out[k] = w[k]
            if 'duration' in w:
                out['duration'] = off + float(w['duration'])
        if model != 'whisper-1':
            out = {'model': model, 'text': out['text']}
        return out
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def accuracy(ref, hyp):
    r, h = canon_tokens(ref), canon_tokens(hyp)
    sm = difflib.SequenceMatcher(None, r, h, autojunk=False)
    blocks = sm.get_matching_blocks(); m = sum(b.size for b in blocks)
    miss = [r[i] for i in range(len(r)) if not any(b.a <= i < b.a + b.size for b in blocks)]
    return (m / len(r) if r else 1.0), miss


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('input'); ap.add_argument('out')
    ap.add_argument('--model', default='whisper-1', help='whisper-1 (timestamps) or gpt-4o-transcribe (text)')
    ap.add_argument('--prompt'); ap.add_argument('--prompt-file'); ap.add_argument('--language', default='en')
    ap.add_argument('--ref', help='expected text; prints word accuracy'); ap.add_argument('--proj')
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--chunk', type=float, help='seconds per request, e.g. 15 for quiet speakers')
    ap.add_argument('--loudnorm', action='store_true', help='loudness-normalise before whisper')
    a = ap.parse_args()
    cfg = load_project(proj_dir(a.proj))
    prompt = open(a.prompt_file).read().strip() if a.prompt_file else (a.prompt or cfg.get('whisper_prompt'))
    if a.dry_run:
        print('POST https://api.openai.com/v1/audio/transcriptions  (multipart/form-data)')
        for k, v in fields_for(a.model, prompt, a.language):
            print(f'  {k} = {v}')
        print(f'  file = <{a.input} -> {"loudnorm, " if a.loudnorm else ""}16 kHz mono wav'
              f'{f", {a.chunk:g} s chunks" if a.chunk else ""}>'); return
    key = load_key(cfg)
    w = transcribe(a.input, key, a.model, prompt, a.language, chunk=a.chunk, loudnorm=a.loudnorm)
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    json.dump(w, open(a.out, 'w'), indent=1)
    if a.model == 'whisper-1':
        for s in w['segments']:
            print(f"{s['start']:6.1f}-{s['end']:6.1f} {s['text'].strip()}")
        print('words', len(w.get('words', [])))
    else:
        print(w['text'])
    if a.ref:
        acc, miss = accuracy(a.ref, w['text'])
        print(f'accuracy vs ref {acc:.2f}' + (f'  miss: {" ".join(miss[:20])}' if miss else ''))


if __name__ == '__main__':
    main()
