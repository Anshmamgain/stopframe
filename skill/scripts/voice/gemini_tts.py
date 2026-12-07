#!/usr/bin/env python3
"""gemini_tts.py - drop-in replacement for stopframe's voice/tts.py (ElevenLabs) using FREE Gemini TTS.

Same outputs as tts.py, so filmaudio.load_narration / tighten_narr take them unchanged:
  <out>/<id>.mp3   mono, 44.1 kHz, 128 kbps, edges trimmed, ~-20 LUFS (peak <= -1 dBFS)
  <out>/<id>.json  {"characters", "character_start_times_seconds", "character_end_times_seconds"}
                   for the SPOKEN text, character for character (made locally by torchaudio's
                   MMS_FA forced aligner, no paid API)

USAGE (run with the audio python, $STOPFRAME_PY else python3: torch, torchaudio, soundfile, librosa)
  gemini_tts.py --lines audio/display.py --var NS                 # every line
  gemini_tts.py --lines audio/display.py --var NS n1 k1c          # only these ids
  gemini_tts.py --lines audio/display.py --var NS --skip-existing # resume a run
  gemini_tts.py --say "n1=Meet Acme Robotics." --out work/x       # inline line(s), repeatable
  gemini_tts.py --lines audio/display.py --var NS --dry-run       # print the requests, call nothing
  gemini_tts.py --align-only --lines ... ids                      # re-align existing mp3s, no TTS call

ARGS
  --lines FILE      .json {"n1": "text"} / [{"id","text"}], or a .py with a literal dict (--var, default N/NARR/LINES)
  --say ID=TEXT     add or override a line (repeatable)
  ids               optional subset of line ids
  --out DIR         default PROJ/audio/narr
  --voice NAME      default Iapetus
  --model NAME      first model to try (default gemini-3.8-flash-tts); fallbacks follow it
  --skip-existing   keep ids whose mp3 + json already exist
  --workers N       parallel requests, capped at 2
  --rpm N           requests per minute per model (default 3, the free-tier limit)
  --tempo X         pitch-preserving speed-up (ffmpeg atempo) before alignment; default 1.0. Iapetus runs at
                    ~10-11 letters/s vs ~16.7 for an ElevenLabs narrator at speed 1.12, so 1.3-1.5 brings it near that
  --verify          after generating, whisper-score every line (tts.py's verify; costs a whisper call per line)
  --proj DIR        project root (default $FILM_PROJ or cwd)
  --env FILE        an env file holding a GEMINI_API_KEY (repeat to rotate keys); default: $GEMINI_API_KEY, else the
                    file named by $STOPFRAME_ENV (default ~/.config/stopframe/.env)
  --pronounce WORD=NOTE   a pronunciation note for a name the voice gets wrong (repeatable; also project.json
                    "pronounce": {"WORD": "NOTE"}), e.g. --pronounce "Siobhan=pronounce it shiv-AWN, stress on AWN"
  --name-note auto|always|never   auto (default) adds a note only to lines that contain its word

REQUEST  (key GEMINI_API_KEY, sent as x-goog-api-key, never printed)
  gemini-3.8-*: POST https://generativelanguage.googleapis.com/v1beta/interactions
    {"model": M, "input": [{"type": "user_input", "content": [{"type": "text", "text": TEXT,
       "annotations": [{"type": "speech_metadata", "style": STYLE}]}]}],
     "response_format": {"type": "audio"}, "generation_config": {"speech_config": [{"voice": "Iapetus"}]}}
    -> steps[].content[] {type: audio, mime_type: audio/wav (RIFF, 24 kHz mono s16)}
    (3.1 / 2.5 refuse speech_metadata with http 400, so they go straight to generateContent below)
    (3.8 reads a "STYLE: text" prefix on :generateContent ALOUD and drops the line - tested 2 Oct 2026 -
     so the style goes in the speech_metadata annotation, which is never spoken)
  older models: POST .../v1beta/models/M:generateContent
    {"contents": [{"parts": [{"text": STYLE + ": " + TEXT}]}], "generationConfig": {"responseModalities": ["AUDIO"],
     "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": "Iapetus"}}}}}
  STYLE = the documentary-narrator instruction; a line containing a --pronounce word also gets that word's note.
  Pacing: at most --rpm requests per minute per model. FREE TIER (measured 2 Oct 2026): 3 requests per minute
  AND 10 requests per DAY per model (3.8 says so in its 429). A full film (~95 lines) does not fit one day.
  429 / 5xx / network: backoff 10, 20, 40, 60, 60 s (or the server's retryDelay if longer).
  4 consecutive 429s on a model (70 s of waiting, past any per-minute window), a per-day quota 429,
  404/400, or 6 failed tries -> next model: gemini-3.8-flash-tts -> gemini-3.1-flash-tts-preview ->
  gemini-2.5-flash-preview-tts, same voice. Every request is logged to <out>/gemini_tts_log.jsonl.

ALIGNMENT
  The spoken text is split into aligner words (lowercase a-z plus in-word apostrophes; hyphens split;
  spaced capitals like "T L M" stay separate words, respelled as letter names for the aligner only).
  MMS_FA gives each word a start/end; each word's characters share its span evenly, spaces and
  punctuation share the gap to the next word, a trailing full stop runs to the end of the file
  (as ElevenLabs does). Checks: times monotonic and contiguous, last word ends within 0.3 s of the
  audio end, first word starts within 1.0 s, and a greedy decode of the aligner's own emissions
  matches the line (similarity >= 0.6 and at most 1.4x its letters: catches an instruction read aloud,
  extra speech or a dropped line).
  A line failing the edge or content checks is re-taken once.
"""
import argparse, base64, difflib, io, json, os, re, ssl, subprocess, sys, tempfile, threading, time, unicodedata
import urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np, soundfile as sf

API = 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent'
API_IX = 'https://generativelanguage.googleapis.com/v1beta/interactions'
MODELS = ['gemini-3.8-flash-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts']
VOICE = 'Iapetus'
STYLE = ('Read as a calm, confident documentary narrator, warm and unhurried, clear diction, '
         'natural pauses at commas and full stops')
# pronunciation notes {word: note}, from --pronounce WORD=NOTE and project.json "pronounce"; appended to the style
# (never spoken) for the lines that contain the word. Write a note as "pronounce it ..., stress on ...".
NAME_NOTES = {}
WAITS = [10, 20, 40, 60, 60]          # backoff between tries on one model (6 tries max)
MAX_429 = 4                           # consecutive 429s on one model before falling back
SR_OUT = 44100
LUFS = -20.0                          # filmaudio re-normalises every line to -20 LUFS anyway
PEAK_DB = -1.0
SIL_DB, PAD_IN, PAD_OUT = -50.0, 0.10, 0.12   # edge trim (filmaudio's tighten_narr cuts to 40/60 ms later)
TAIL_MAX, LEAD_MAX, SIM_MIN = 0.30, 1.00, 0.60
INSTR_FRAGS = ['documentar', 'unhur', 'diction', 'pronounc', 'stresson']   # the style prefix, if spoken
SEP = '\n\n'                         # between lines inside one batched request (a paragraph = a full pause)

SKILL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # this skill's root
ENV_FILE = os.path.expanduser(os.environ.get('STOPFRAME_ENV') or '~/.config/stopframe/.env')
LETTER = dict(a='ay', b='bee', c='see', d='dee', e='ee', f='ef', g='gee', h='aitch', i='eye', j='jay', k='kay',
              l='el', m='em', n='en', o='oh', p='pee', q='cue', r='ar', s='es', t='tee', u='you', v='vee',
              w='doubleyou', x='ex', y='why', z='zee')


# ------------------------------------------------------------------ project / key / lines
def skill_mod(sub, name, cfg):
    p = os.path.join(os.path.expanduser(cfg.get('skill', SKILL)), 'scripts', sub)
    if p not in sys.path: sys.path.insert(0, p)
    return __import__(name)


def proj_dir(arg):
    return os.path.abspath(os.path.expanduser(arg or os.environ.get('FILM_PROJ') or os.getcwd()))


def load_project(proj):
    cfg = {}
    f = os.path.join(proj, 'project.json')
    if os.path.exists(f): cfg.update(json.load(open(f)))
    return cfg


def key_from(path):
    p = os.path.expanduser(path)
    if os.path.exists(p):
        for line in open(p):
            line = line.strip()
            if line.startswith('GEMINI_API_KEY='): return line.split('=', 1)[1].strip().strip('"\'')
    return None


def load_keys(cfg, envs):
    """-> [(label, key)] from each --env file (default: $GEMINI_API_KEY, else ENV_FILE); duplicates dropped"""
    out = []
    if envs:
        for i, e in enumerate(envs):
            k = key_from(e)
            if not k: sys.exit(f'GEMINI_API_KEY missing in {e}')
            if k not in [x for _, x in out]: out.append((f'key{len(out) + 1}', k))
    else:
        k = os.environ.get('GEMINI_API_KEY') or key_from(ENV_FILE)
        if not k: sys.exit(f'GEMINI_API_KEY missing: export it, or put it in {ENV_FILE} (or the file $STOPFRAME_ENV names)')
        out.append(('key1', k))
    return out


def ssl_ctx():
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


NAME_MODE = {'mode': 'auto'}     # auto = only lines that contain a noted word; always = every note on every request


def style_for(text):
    m = NAME_MODE['mode']
    notes = [n for w, n in NAME_NOTES.items() if m == 'always' or (m == 'auto' and re.search(r'\b' + re.escape(w) + r'\b', text, re.I))]
    return STYLE + ''.join('. ' + n for n in notes) if m != 'never' else STYLE


def request_for(model, text, voice, fmt='ix'):
    """-> (url, body). fmt 'ix' = Interactions API, the style as a speech_metadata annotation (never spoken; the
    documented way for gemini-3.8-flash-tts). fmt 'gc' = generateContent with the style as a text prefix (3.1 / 2.5:
    they answer 'Speech metadata is not supported for this model'; 3.8 reads that prefix ALOUD and drops the line,
    both tested 2 Oct 2026)"""
    if fmt == 'ix':
        return API_IX, {'model': model,
                        'input': [{'type': 'user_input', 'content': [{'type': 'text', 'text': text, 'annotations': [
                            {'type': 'speech_metadata', 'style': style_for(text) + '.'}]}]}],
                        'response_format': {'type': 'audio'},
                        'generation_config': {'speech_config': [{'voice': voice}]}}
    return API.format(model=model), {
        'contents': [{'parts': [{'text': f'{style_for(text)}: {text}'}]}],
        'generationConfig': {'responseModalities': ['AUDIO'],
                             'speechConfig': {'voiceConfig': {'prebuiltVoiceConfig': {'voiceName': voice}}}}}


# ------------------------------------------------------------------ TTS with backoff + model fallback
class Gemini:
    """Free-tier Gemini TTS: rotates keys, paces each (key, model) to --rpm, backs off on 429/5xx and falls back
    key -> key (same model) -> next model. A per-day 429 retires that (key, model) for the run."""
    def __init__(self, keys, voice, models, log_path, rpm=3):
        self.keys, self.voice, self.models = keys, voice, models
        self.ctx = ssl_ctx(); self.dead = set(); self.lock = threading.Lock(); self.log_path = log_path
        self.fmt = {m: 'gc' for m in models if not m.startswith('gemini-3.8')}
        self.reqs = []; self.gap = 60.0 / rpm + 0.5 if rpm > 0 else 0; self.next_ok = {}; self.pace = threading.Lock()

    def wait_turn(self, slot):
        """client-side pacing: one request per (key, model) every 60/rpm s (free tier: 3 per minute per model)"""
        with self.pace:
            now = time.time(); t = max(now, self.next_ok.get(slot, 0)); self.next_ok[slot] = t + self.gap
        if t > now: time.sleep(t - now)

    def log(self, **kw):
        kw['t'] = round(time.time(), 3)
        with self.lock:
            self.reqs.append(kw)
            with open(self.log_path, 'a') as f: f.write(json.dumps(kw) + '\n')

    def call(self, key, model, text, fmt):
        url, body = request_for(model, text, self.voice, fmt)
        r = urllib.request.Request(url, data=json.dumps(body).encode(),
                                   headers={'x-goog-api-key': key, 'Content-Type': 'application/json'})
        return json.loads(urllib.request.urlopen(r, timeout=300, context=self.ctx).read())

    def speak(self, k, text, prefer=0):
        """-> (float32 mono samples, sample rate, model, key label); RuntimeError when every key and model failed"""
        order = [(prefer + j) % len(self.keys) for j in range(len(self.keys))]
        for model in self.models:
            for ki in order:
                r = self._try(ki, model, k, text)
                if r: return r
        raise RuntimeError('every key and model failed (see gemini_tts_log.jsonl; free tier = 10 requests per day per model per key)')

    def _try(self, ki, model, k, text):
        lab, key = self.keys[ki]; n429 = 0; attempt = 0
        while attempt <= len(WAITS) and (ki, model) not in self.dead and (ki, '*') not in self.dead:
            wait = WAITS[min(attempt, len(WAITS) - 1)]; stop = False; again = False
            fmt = self.fmt.get(model, 'ix')
            self.wait_turn((ki, model)); t0 = time.time()
            try:
                d = self.call(key, model, text, fmt)
                audio = parse_audio(d)
                self.log(id=k, key=lab, model=model, fmt=fmt, status=200, ms=int((time.time() - t0) * 1000), audio=audio is not None)
                if audio is not None: return audio + (model, lab)
                why = d.get('status') or (d.get('candidates') or [{}])[0].get('finishReason', 'no candidates')
                print(f'{k} {lab} {model}: no audio in response ({why}), retrying', flush=True)
            except urllib.error.HTTPError as e:
                raw = e.read().decode('utf-8', 'replace')
                q = quota_info(raw, e.headers)
                self.log(id=k, key=lab, model=model, fmt=fmt, status=e.code, ms=int((time.time() - t0) * 1000), **q)
                if e.code == 429:
                    n429 += 1
                    print(f'{k} {lab} {model}: 429 ({n429}) {q.get("msg", "")[:150]}', flush=True)
                    if q.get('per_day'):
                        with self.lock: self.dead.add((ki, model))
                        stop = True
                    elif n429 >= MAX_429: stop = True
                    wait = max(wait, min(q.get('retry_s', 0), 90))
                elif e.code in (401, 403):
                    print(f'{k} {lab}: http {e.code}, key rejected ({raw[:120]}); not using this key again', flush=True)
                    with self.lock: self.dead.add((ki, '*'))
                    stop = True
                elif e.code in (400, 404) and fmt == 'ix':
                    print(f'{k} {lab} {model}: Interactions API refused (http {e.code}: {raw[:140]}); using generateContent', flush=True)
                    with self.lock: self.fmt[model] = 'gc'
                    again = True
                elif e.code in (400, 404):
                    print(f'{k} {lab} {model}: http {e.code} {raw[:200]}', flush=True)
                    stop = True
                else:
                    n429 = 0; print(f'{k} {lab} {model}: http {e.code} {raw[:120]}', flush=True)
            except (urllib.error.URLError, TimeoutError, ConnectionError, KeyError, ValueError) as e:
                self.log(id=k, key=lab, model=model, fmt=fmt, status='err', ms=int((time.time() - t0) * 1000), err=str(e)[:120])
                print(f'{k} {lab} {model}: {type(e).__name__} {str(e)[:120]}', flush=True)
            if again: continue
            attempt += 1
            if stop or attempt > len(WAITS): break
            time.sleep(wait)
        print(f'{k}: giving up on {lab} / {model}', flush=True)
        return None


def quota_info(raw, headers=None):
    """429 body (+ Retry-After) -> {'msg', 'per_day', 'limit', 'quota_ids', 'quota_values', 'retry_s'} (no secrets).
    Two shapes seen: generateContent (details[] QuotaFailure / RetryInfo) and Interactions
    ({"error": {"message": "Rate limit exceeded ... (limit: 10 requests per day on Free Tier). Please retry in 10h24m1s"}})"""
    out = {}
    try:
        err = json.loads(raw).get('error', {})
    except ValueError:
        err = {}
    msg = err.get('message', '') or raw[:300]; out['msg'] = msg
    for x in err.get('details', []) or []:
        if x.get('@type', '').endswith('QuotaFailure'):
            out['quota_ids'] = [v.get('quotaId') for v in x.get('violations', [])]
            out['quota_values'] = [v.get('quotaValue') for v in x.get('violations', [])]
        if x.get('@type', '').endswith('RetryInfo'):
            m = re.match(r'([\d.]+)s', x.get('retryDelay', ''))
            if m: out['retry_s'] = float(m.group(1))
    m = re.search(r'limit: (\d+) requests? per (\w+)', msg)
    if m: out['limit'] = f'{m.group(1)}/{m.group(2)}'
    out['per_day'] = bool(re.search(r'per ?day', msg, re.I)) or any('perday' in (v or '').lower() for v in out.get('quota_ids', []))
    m = re.search(r'retry in (?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?', msg)
    if m and any(m.groups()): out['retry_s'] = int(m.group(1) or 0) * 3600 + int(m.group(2) or 0) * 60 + float(m.group(3) or 0)
    ra = headers.get('Retry-After') if headers else None
    if ra and ra.isdigit(): out['retry_s'] = max(out.get('retry_s', 0), float(ra))
    return out


def parse_audio(d):
    """Interactions (steps[].content[] type audio) or generateContent (candidates[].content.parts[].inlineData)
    response -> (float32 mono, sr) or None. Audio is a RIFF WAV (24 kHz); raw s16le PCM ('audio/L16;rate=24000') too."""
    found = [c for st in d.get('steps', []) for c in (st.get('content') or []) if c.get('type') == 'audio' and c.get('data')]
    found += [p.get('inlineData') or p.get('inline_data') for c in d.get('candidates', [])
              for p in (c.get('content') or {}).get('parts', []) if p.get('inlineData') or p.get('inline_data')]
    if not found: return None
    inl = found[-1]; raw = base64.b64decode(inl['data'])
    if raw[:4] == b'RIFF':
        y, sr = sf.read(io.BytesIO(raw), dtype='float32', always_2d=True)
        return y.mean(1), sr
    m = re.search(r'rate=(\d+)', inl.get('mimeType') or inl.get('mime_type') or '')
    return np.frombuffer(raw, '<i2').astype(np.float32) / 32768, int(m.group(1)) if m else 24000


# ------------------------------------------------------------------ audio: trim, resample, loudness, mp3
def trim_edges(y, sr):
    h = int(.01 * sr); n = len(y) // h
    if n == 0: return y
    db = 20 * np.log10(np.sqrt((y[:n * h].reshape(n, h) ** 2).mean(1)) + 1e-9)
    on = np.where(db > SIL_DB)[0]
    if len(on) == 0: return y
    a = max(0, on[0] * h - int(PAD_IN * sr)); b = min(len(y), (on[-1] + 1) * h + int(PAD_OUT * sr))
    return y[a:b]


def write_mp3(y, sr, path, lu, tempo=1.0):
    import librosa
    y = trim_edges(y.astype(np.float64), sr)
    if sr != SR_OUT: y = librosa.resample(y, orig_sr=sr, target_sr=SR_OUT)   # soxr_hq, as filmaudio.ld
    l = lu.lufs_int(y[None, :])
    g = 10 ** ((LUFS - l) / 20) if np.isfinite(l) else 1.0
    pk = np.abs(y).max() * g
    if pk > 10 ** (PEAK_DB / 20): g *= 10 ** (PEAK_DB / 20) / pk
    y = y * g
    fd, wav = tempfile.mkstemp(suffix='.wav'); os.close(fd)
    tmp = path + '.part.mp3'
    try:
        sf.write(wav, y.astype(np.float32), SR_OUT, subtype='FLOAT')
        af = ['-af', f'atempo={tempo:g}'] if abs(tempo - 1) > 1e-6 else []   # pitch-preserving; alignment runs after
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav] + af + ['-ac', '1', '-ar', str(SR_OUT), '-c:a', 'libmp3lame',
                        '-b:a', '128k', tmp], check=True)
        os.replace(tmp, path)
    finally:
        os.remove(wav)
        if os.path.exists(tmp): os.remove(tmp)
    return 20 * np.log10(np.abs(y).max() + 1e-12), lu.lufs_int(y[None, :])


# ------------------------------------------------------------------ alignment (torchaudio MMS_FA)
_AL = {}; _AL_LOCK = threading.RLock()


def _fold(ch):
    if ch in '’‘ʼ': return "'"
    return ''.join(c for c in unicodedata.normalize('NFKD', ch) if not unicodedata.combining(c)).lower()


def words_of(text):
    """spoken text -> [(i0, i1, aligner_word)]: character ranges in `text` and the a-z/' word the aligner sees"""
    if re.search(r'\d', text):
        raise ValueError(f'digits in spoken text (spell numbers out): {text!r}')
    f = [_fold(c) for c in text]
    isl = [len(x) == 1 and 'a' <= x <= 'z' for x in f]
    spans = []; i = 0; n = len(text)
    while i < n:
        if not isl[i]: i += 1; continue
        j = i
        while j < n and (isl[j] or (f[j] == "'" and j + 1 < n and isl[j + 1] and j > i)): j += 1
        spans.append([i, j]); i = j
    toks = [text[a:b] for a, b in spans]
    single = [len(t) == 1 and t.isupper() for t in toks]
    out = []
    for q, (a, b) in enumerate(spans):
        t = toks[q]; w = ''.join(f[a:b])
        near = (q > 0 and single[q - 1] and text[spans[q - 1][1]:a] == ' ') or \
               (q + 1 < len(toks) and single[q + 1] and text[b:spans[q + 1][0]] == ' ')
        if single[q] and near:                               # "T L M": letter names
            w = LETTER[w]
        elif re.fullmatch(r"[A-Z]'?s", t) and q > 0 and single[q - 1] and text[spans[q - 1][1]:a] == ' ':   # "M's", "Qs"
            w = LETTER[w[0]] + 's'
        out.append((a, b, w))
    return out


def aligner():
    with _AL_LOCK:
        if not _AL:
            import torch, torchaudio
            if not os.environ.get('SSL_CERT_FILE'):
                try:
                    import certifi; os.environ['SSL_CERT_FILE'] = certifi.where()   # first run downloads weights
                except ImportError:
                    pass
            b = torchaudio.pipelines.MMS_FA
            _AL.update(torch=torch, F=torchaudio.functional, model=b.get_model(with_star=False).eval(),
                       tok=b.get_tokenizer(), al=b.get_aligner(), sr=b.sample_rate, labels=b.get_labels(star=None))
        return _AL


def align(mp3, text):
    """mp3 (as filmaudio will load it) + spoken text -> (alignment dict, stats)"""
    A = aligner(); torch = A['torch']
    y, sr = sf.read(mp3, dtype='float32', always_2d=True); y = y.mean(1); dur = len(y) / sr
    ws = words_of(text)
    if not ws: raise ValueError(f'no words to align in {text!r}')
    with _AL_LOCK, torch.inference_mode():
        wav = A['F'].resample(torch.from_numpy(y)[None], sr, A['sr'])
        em, _ = A['model'](wav)
        spans = A['al'](em[0], A['tok']([w for _, _, w in ws]))
    fr = wav.shape[1] / em.shape[1] / A['sr']                # seconds per emission frame
    ids = em[0].argmax(-1).tolist(); heard = ''.join(A['labels'][i] for q, i in enumerate(ids) if i != 0 and (q == 0 or i != ids[q - 1]))
    want = ''.join(w for _, _, w in ws)
    sim = difflib.SequenceMatcher(None, want, heard, autojunk=False).ratio()   # greedy CTC decode vs the line
    wt = [(s[0].start * fr, s[-1].end * fr) for s in spans]
    score = float(np.mean([t.score for s in spans for t in s]))
    n = len(text); st = [0.] * n; en = [0.] * n

    def spread(i0, i1, t0, t1):
        if i1 <= i0: return
        d = (t1 - t0) / (i1 - i0)
        for q in range(i0, i1): st[q] = t0 + (q - i0) * d; en[q] = t0 + (q - i0 + 1) * d

    spread(0, ws[0][0], 0., wt[0][0])                         # leading punctuation (rare)
    for q, (a, b, _) in enumerate(ws):
        spread(a, b, *wt[q])
        g1 = ws[q + 1][0] if q + 1 < len(ws) else n
        spread(b, g1, wt[q][1], wt[q + 1][0] if q + 1 < len(ws) else max(dur, wt[q][1]))
    al = {'characters': list(text),
          'character_start_times_seconds': [round(x, 3) for x in st],
          'character_end_times_seconds': [round(x, 3) for x in en]}
    return al, {'heard': heard, 'want': want, 'sim': sim, 'dur': dur, 'lead': wt[0][0], 'last_word_end': wt[-1][1], 'tail': dur - wt[-1][1], 'score': score,
                'words': [(text[a:b], round(t0, 3), round(t1, 3)) for (a, b, _), (t0, t1) in zip(ws, wt)]}


def check(al, stats, text):
    """-> list of problems ([] = pass)"""
    c, s, e = al['characters'], al['character_start_times_seconds'], al['character_end_times_seconds']
    bad = []
    if ''.join(c) != text or not (len(c) == len(s) == len(e)): bad.append('characters != spoken text')
    if any(s[i] > e[i] + 1e-9 for i in range(len(s))): bad.append('a character ends before it starts')
    if any(s[i + 1] < s[i] - 1e-9 or e[i + 1] < e[i] - 1e-9 or s[i + 1] < e[i] - 2e-3 for i in range(len(s) - 1)):
        bad.append('times not monotonic')
    if e[-1] > stats['dur'] + 2e-3: bad.append(f'last end {e[-1]:.3f} past audio {stats["dur"]:.3f}')
    if stats['tail'] > TAIL_MAX: bad.append(f'last word ends {stats["tail"]:.2f} s before the audio end (> {TAIL_MAX})')
    if stats['sim'] < (SIM_MIN if len(stats['want']) >= 20 else SIM_MIN - .1): bad.append(f'spoken content does not match the line (similarity {stats["sim"]:.2f}, heard "{stats["heard"][:80]}")')
    elif len(stats['heard']) > 1.4 * len(stats['want']) + 8:
        bad.append(f'spoken content has extra speech ({len(stats["heard"])} letters heard for {len(stats["want"])}, heard "{stats["heard"][:80]}")')
    frag = [f for f in INSTR_FRAGS if f in stats['heard'] and f not in stats['want']]
    if frag: bad.append(f'instruction read aloud? heard {frag}')
    if stats['lead'] > LEAD_MAX: bad.append(f'first word starts at {stats["lead"]:.2f} s (> {LEAD_MAX}): extra speech before the line?')
    return bad



# ------------------------------------------------------------------ batch mode (several lines per request)
def apply_tempo(y, sr, tempo):
    """pitch-preserving speed change (ffmpeg atempo) of a mono float array"""
    if abs(tempo - 1) < 1e-6: return y
    fd, a = tempfile.mkstemp(suffix='.wav'); os.close(fd); b = a[:-4] + '_t.wav'
    try:
        sf.write(a, y.astype(np.float32), sr, subtype='FLOAT')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', a, '-af', f'atempo={tempo:g}', '-c:a', 'pcm_f32le', b], check=True)
        z, _ = sf.read(b, dtype='float64', always_2d=True)
        return z.mean(1)
    finally:
        for f in (a, b):
            if os.path.exists(f): os.remove(f)


def section(k):
    return re.match(r'[a-z]+', k).group(0)


def subsection(k):
    return re.match(r'[a-z]+\d*', k).group(0)


def pack(ids, N, limit, sep=SEP):
    """consecutive lines -> batches of <= `limit` characters (joined). Whole sections stay together when they fit;
    a longer section is split evenly, preferring a subsection change (k1 -> k2) near each ideal cut."""
    L = lambda ks: sum(len(N[k]) for k in ks) + len(sep) * (len(ks) - 1)   # noqa: E731
    secs = []
    for k in ids:
        if secs and section(secs[-1][-1]) == section(k): secs[-1].append(k)
        else: secs.append([k])
    out = []; cur = []
    for ks in secs:
        if L(ks) > limit:
            if cur: out.append(cur); cur = []
            n = -(-L(ks) // limit)
            while True:
                cum = np.cumsum([len(N[k]) + len(sep) for k in ks]); tgt = cum[-1] / n; cuts = [0]
                for i in range(1, n):
                    cand = [j for j in range(cuts[-1] + 1, len(ks)) if abs(cum[j - 1] - i * tgt) <= .25 * tgt]
                    sub = [j for j in cand if subsection(ks[j]) != subsection(ks[j - 1])]
                    pool = sub or cand or [min(range(cuts[-1] + 1, len(ks)), key=lambda j: abs(cum[j - 1] - i * tgt))]
                    cuts.append(min(pool, key=lambda j: abs(cum[j - 1] - i * tgt)))
                parts = [ks[a:b] for a, b in zip(cuts, cuts[1:] + [len(ks)])]
                if all(L(x) <= limit for x in parts) or n >= len(ks): break
                n += 1
            out += parts
        elif L(cur + ks) <= limit: cur = cur + ks
        else:
            if cur: out.append(cur)
            cur = list(ks)
    if cur: out.append(cur)
    return out


def emissions_long(wav16, chunk_s=30, ctx_s=3):
    """MMS_FA emissions for long audio: 30 s windows with 3 s of context each side (attention cost), frames concatenated"""
    A = aligner(); m = A['model']; torch = A['torch']; sr = A['sr']; L = wav16.shape[1]; hop = 320
    if L <= (chunk_s + 2 * ctx_s) * sr: return m(wav16)[0]
    outs = []
    for a in range(0, L, chunk_s * sr):
        b = min(L, a + chunk_s * sr); a0 = max(0, a - ctx_s * sr); b0 = min(L, b + ctx_s * sr)
        em = m(wav16[:, a0:b0])[0]
        fa = int(round((a - a0) / hop)); fb = min(em.shape[1], fa + int(round((b - a) / hop)))
        outs.append(em[:, fa:fb])
    return torch.cat(outs, 1)


def split_take(y, sr, ids, N, sep=SEP):
    """one batched take -> [(id, samples)] cut at the quietest 10 ms (30 ms smoothed) point between the last word
    of a line and the first word of the next (forced alignment of the whole take against the joined text)"""
    A = aligner(); torch = A['torch']
    text = sep.join(N[k] for k in ids); ws = words_of(text)
    offs = []; pos = 0
    for k in ids: offs.append((pos, pos + len(N[k]))); pos += len(N[k]) + len(sep)
    with _AL_LOCK, torch.inference_mode():
        wav = A['F'].resample(torch.from_numpy(y.astype(np.float32))[None], sr, A['sr'])
        em = emissions_long(wav)
        spans = A['al'](em[0], A['tok']([w for _, _, w in ws]))
    fr = wav.shape[1] / em.shape[1] / A['sr']
    wt = [(sp[0].start * fr, sp[-1].end * fr) for sp in spans]
    first, last = [], []
    for a0, a1 in offs:
        q = [i for i, (a, _, _) in enumerate(ws) if a0 <= a < a1]
        first.append(wt[q[0]][0]); last.append(wt[q[-1]][1])
    h = int(.01 * sr); n = len(y) // h
    e = np.convolve((y[:n * h].reshape(n, h) ** 2).mean(1), np.ones(3) / 3, mode='same')
    cuts, gaps = [], []
    for i in range(len(ids) - 1):
        g0, g1 = last[i] + .02, first[i + 1] - .02; gaps.append(round(first[i + 1] - last[i], 2))
        f0, f1 = int(g0 / .01), int(g1 / .01)
        cuts.append((f0 + int(np.argmin(e[f0:f1]))) * .01 + .005 if f1 > f0 else (last[i] + first[i + 1]) / 2)
    edges = [0.] + cuts + [len(y) / sr]
    return [(k, y[int(edges[i] * sr):int(edges[i + 1] * sr)]) for i, k in enumerate(ids)], gaps


def take_batch(G, bid, ids, N, out, prefer):
    """one request for the joined lines; the raw take + its manifest are saved in <out>/_batches"""
    text = SEP.join(N[k] for k in ids)
    y, sr, model, lab = G.speak(bid, text, prefer)
    bd = os.path.join(out, '_batches'); os.makedirs(bd, exist_ok=True)
    sf.write(f'{bd}/{bid}.wav', y, sr, subtype='PCM_16')
    json.dump({'bid': bid, 'ids': ids, 'text': text, 'sep': SEP, 'model': model, 'key': lab, 'voice': G.voice,
               'prefix': style_for(text), 'created': time.strftime('%Y-%m-%d %H:%M:%S')}, open(f'{bd}/{bid}.json', 'w'), indent=1)
    return bid


def build_batch(bid, out, N, lu, tempo):
    """saved raw take -> per-line <id>.mp3 + <id>.json (each aligned to its own text, from 0) + QA. No API call."""
    import librosa
    bd = os.path.join(out, '_batches'); man = json.load(open(f'{bd}/{bid}.json'))
    ids = man['ids']
    for k in ids:
        if N.get(k) is None: raise KeyError(f'{bid}: line {k} is not in the lines file any more')
    y, sr = sf.read(f'{bd}/{bid}.wav', dtype='float64', always_2d=True); y = trim_edges(y.mean(1), sr)
    y = apply_tempo(librosa.resample(y, orig_sr=sr, target_sr=SR_OUT), SR_OUT, tempo)
    segs, gaps = split_take(y, SR_OUT, ids, N)
    res = {}
    for k, seg in segs:
        mp3 = f'{out}/{k}.mp3'
        write_mp3(seg, SR_OUT, mp3, lu, 1.0)
        al, stx = align(mp3, N[k]); bad = check(al, stx, N[k])
        if any('audio end' in b for b in bad):
            # tail tidy: a breath / click after the last word (not speech: < -40 dB) is cut 0.18 s after it, 15 ms fade
            z, zr = sf.read(mp3, dtype='float64', always_2d=True); z = z.mean(1); t = stx['last_word_end'] + .18
            rest = z[int(t * zr):]; h = int(.02 * zr); nn = len(rest) // h
            if nn and (20 * np.log10(np.sqrt((rest[:nn * h].reshape(nn, h) ** 2).mean(1)) + 1e-9)).max() < -40:
                s2 = trim_edges(seg, SR_OUT)[:int(t * SR_OUT)].copy(); f = int(.015 * SR_OUT); s2[-f:] *= np.linspace(1, 0, f)
                write_mp3(s2, SR_OUT, mp3, lu, 1.0)
                al, stx = align(mp3, N[k]); bad = check(al, stx, N[k]); stx['tail_tidied'] = True
        json.dump(al, open(f'{out}/{k}.json', 'w'))
        stx.update(bad=bad, bid=bid, model=man['model'], key=man['key']); res[k] = stx
    return res, gaps


# ------------------------------------------------------------------ main
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('ids', nargs='*'); ap.add_argument('--lines'); ap.add_argument('--var')
    ap.add_argument('--say', action='append', default=[], metavar='ID=TEXT')
    ap.add_argument('--out'); ap.add_argument('--voice', default=VOICE); ap.add_argument('--model', default=MODELS[0])
    ap.add_argument('--skip-existing', action='store_true'); ap.add_argument('--workers', type=int, default=2)
    ap.add_argument('--rpm', type=float, default=3)
    ap.add_argument('--tempo', type=float, default=1.0)
    ap.add_argument('--env', action='append', default=[], help='.env file holding a GEMINI_API_KEY (repeat to rotate keys)')
    ap.add_argument('--name-note', choices=['auto', 'always', 'never'], default='auto')
    ap.add_argument('--pronounce', action='append', default=[], metavar='WORD=NOTE')
    ap.add_argument('--batch', type=int, default=0, help='pack consecutive lines into requests of up to N characters')
    ap.add_argument('--retakes', type=int, default=2, help='batch mode: re-take rounds for lines that fail QA')
    ap.add_argument('--from-batches', action='store_true', help='batch mode: rebuild every line from the saved raw takes (no API)')
    ap.add_argument('--dry-run', action='store_true'); ap.add_argument('--align-only', action='store_true')
    ap.add_argument('--verify', action='store_true'); ap.add_argument('--proj')
    a = ap.parse_args()
    proj = proj_dir(a.proj); cfg = load_project(proj); NAME_MODE['mode'] = a.name_note
    NAME_NOTES.update(cfg.get('pronounce') or {})
    for s_ in a.pronounce:
        w_, _, n_ = s_.partition('=')
        if not n_: sys.exit(f'--pronounce needs WORD=NOTE, got {s_!r}')
        NAME_NOTES[w_.strip()] = n_.strip()
    EL = skill_mod('voice', 'tts', cfg)                     # line loading + whisper verify shared with tts.py
    lu = skill_mod('audio', 'lu', cfg)                      # filmaudio's own LUFS meter
    N = EL.load_lines(a.lines, a.var) if a.lines else {}
    for s in a.say:
        k, _, t = s.partition('=')
        if not t: sys.exit(f'--say needs ID=TEXT, got {s!r}')
        N[k.strip()] = t
    if not N: sys.exit('--lines FILE or --say ID=TEXT is required')
    ids = a.ids or ([s.partition('=')[0].strip() for s in a.say] if a.say and not a.lines else list(N))
    unknown = [k for k in ids if k not in N]
    if unknown: sys.exit(f'unknown ids: {unknown}. Have: {list(N)}')
    for k in ids: words_of(N[k])                            # fail early on digits
    out = os.path.abspath(a.out or os.path.join(proj, 'audio', 'narr'))
    all_ids = list(ids)
    if a.skip_existing and not a.align_only:
        ids = [k for k in ids if not (os.path.exists(f'{out}/{k}.mp3') and os.path.exists(f'{out}/{k}.json'))]
    models = [a.model] + [m for m in MODELS if m != a.model]
    if a.batch and (a.dry_run or not a.align_only):
        sys.exit(run_batches(a, cfg, N, ids, out, models, lu))
    if a.dry_run:
        for k in ids:
            url, body = request_for(models[0], N[k], a.voice)
            print(f'POST {url}\n  headers: x-goog-api-key: <GEMINI_API_KEY>, Content-Type: application/json\n'
                  f'  body: {json.dumps(body)}\n  -> {out}/{k}.mp3 + {out}/{k}.json')
        print(f'{len(ids)} requests, models {" -> ".join(models)}, workers {min(a.workers, 2)}, {a.rpm:g} rpm. Nothing sent.')
        return
    if not ids:
        print('nothing to generate')
        if a.verify: sys.exit(EL.verify(cfg, N, all_ids, out))
        return
    os.makedirs(out, exist_ok=True)
    G = None if a.align_only else Gemini(load_keys(cfg, a.env), a.voice, models, os.path.join(out, 'gemini_tts_log.jsonl'), a.rpm)
    print(f'{len(ids)} line(s) -> {out}  voice {a.voice}  models {" -> ".join(models)}', flush=True)
    aligner()                                                # load the model once, before the threads

    def go(k):
        mp3 = f'{out}/{k}.mp3'; model = 'existing mp3'
        try:
            for take in range(2):
                if G:
                    y, sr, model = G.speak(k, N[k])
                    write_mp3(y, sr, mp3, lu, a.tempo)
                al, stx = align(mp3, N[k])
                bad = check(al, stx, N[k])
                edge = [b for b in bad if 'audio end' in b or 'first word' in b or 'spoken content' in b]
                if not (G and edge and take == 0): break
                print(f'{k}: {"; ".join(edge)} -> re-take', flush=True)
            json.dump(al, open(f'{out}/{k}.json', 'w'))
            st = (f'{"ok" if not bad else "CHECK"} {stx["dur"]:.2f} s  model {model}  lead {stx["lead"]:.2f}  '
                  f'last word end {stx["last_word_end"]:.2f} (tail {stx["tail"]:.2f})  score {stx["score"]:.2f}  match {stx["sim"]:.2f}')
            return k, st + (f'  !! {"; ".join(bad)}' if bad else ''), stx
        except Exception as e:                               # noqa: BLE001 (report and continue with other lines)
            return k, f'FAIL {type(e).__name__}: {str(e)[:200]}', None

    res = {}; bad = 0
    with ThreadPoolExecutor(max(1, min(a.workers, 2))) as ex:
        for k, st, stx in ex.map(go, ids):
            print(k, st, flush=True); res[k] = stx; bad += not st.startswith('ok')
    if G: rate_summary(G.reqs)
    if a.verify: bad += EL.verify(cfg, N, all_ids, out)
    sys.exit(1 if bad else 0)


def run_batches(a, cfg, N, ids, out, models, lu):
    """batch mode: pack -> one request per batch (keys alternate) -> split + QA -> re-take failed lines in new batches"""
    batches = pack(ids, N, a.batch)
    if a.dry_run or not a.from_batches:
        print(f'{len(ids)} lines, {sum(len(N[k]) for k in ids)} chars -> {len(batches)} requests (<= {a.batch} chars each), '
              f'models {" -> ".join(models)}, tempo {a.tempo:g}, prefix "{style_for(N[ids[0]])}: "', flush=True)
        for i, b in enumerate(batches):
            print(f'  b{i + 1:02d}  {len(SEP.join(N[k] for k in b)):5d} chars  {b[0]} .. {b[-1]}  ({len(b)} lines)')
    if a.dry_run: return 0
    os.makedirs(out, exist_ok=True); bd = os.path.join(out, '_batches'); res = {}; gaps_all = {}
    aligner()

    def build(bid):
        r, g = build_batch(bid, out, N, lu, a.tempo); gaps_all[bid] = g
        for k, x in r.items():
            res[k] = x
            print(f'  {k:6s} {"ok   " if not x["bad"] else "CHECK"} {x["dur"]:6.2f} s  match {x["sim"]:.2f}  lead {x["lead"]:.2f} tail {x["tail"]:.2f}'
                  + (f'  !! {"; ".join(x["bad"])}' if x['bad'] else ''), flush=True)
        print(f'{bid}: built {len(r)} lines, gaps between lines {min(g, default=0):.2f}-{max(g, default=0):.2f} s', flush=True)

    if a.from_batches:
        mans = sorted((json.load(open(os.path.join(bd, f))) for f in os.listdir(bd) if f.endswith('.json')), key=lambda m: m['created'] + m['bid'])
        for m in mans:
            if any(k in ids for k in m['ids']): build(m['bid'])
    else:
        G = Gemini(load_keys(cfg, a.env), a.voice, models, os.path.join(out, 'gemini_tts_log.jsonl'), a.rpm)
        print('keys: ' + ', '.join(f'{lab} <- {e}' for (lab, _), e in zip(G.keys, a.env or ['$GEMINI_API_KEY' if os.environ.get('GEMINI_API_KEY') else ENV_FILE])), flush=True)
        rnd = 0; todo = batches; tag = 'b'
        while todo:
            jobs = [(f'{tag}{i + 1:02d}_{b[0]}-{b[-1]}', b, i % len(G.keys)) for i, b in enumerate(todo)]

            def go(job):
                bid, b, pref = job
                try:
                    take_batch(G, bid, b, N, out, pref); return bid, None
                except Exception as e:                       # noqa: BLE001
                    return bid, f'{type(e).__name__}: {str(e)[:200]}'
            with ThreadPoolExecutor(max(1, min(a.workers, 2))) as ex:
                futs = [ex.submit(go, j) for j in jobs]
                for f in futs:
                    bid, err = f.result()
                    if err: print(f'{bid}: REQUEST FAILED {err}', flush=True)
                    else: build(bid)
            failed = [k for k in ids if k not in res or res[k]['bad']]
            rnd += 1
            if not failed or rnd > a.retakes: break
            print(f'retake round {rnd}: {failed}', flush=True)
            todo = pack(failed, N, a.batch); tag = f'r{rnd}'
        rate_summary(G.reqs)
        use = {}
        for r in G.reqs:
            if r['status'] == 200: use[(r['key'], r['model'])] = use.get((r['key'], r['model']), 0) + 1
        print('successful requests per key: ' + ', '.join(f'{k} {m}: {n}' for (k, m), n in sorted(use.items())), flush=True)
    failed = [k for k in ids if k not in res or res[k]['bad']]
    tot = sum(x['dur'] for x in res.values()); ch = sum(len(N[k]) for k in res)
    print(f'lines ok {len(ids) - len(failed)}/{len(ids)}; total {tot:.1f} s ({tot / 60:.1f} min) of files, {ch / max(tot, 1e-9):.1f} chars/s'
          + (f'; FAILED: {failed}' if failed else ''), flush=True)
    qf = os.path.join(out, 'qa.json'); qa = json.load(open(qf)) if os.path.exists(qf) else {}
    qa.update({k: {kk: vv for kk, vv in x.items() if kk != 'words'} for k, x in res.items()})
    json.dump(qa, open(qf, 'w'), indent=1)
    return 1 if failed else 0


def rate_summary(reqs):
    if not reqs: return
    t = [r['t'] for r in reqs]; first429 = next((r['t'] for r in reqs if r['status'] == 429), None)
    pre = [x for x in t if first429 is None or x < first429]
    peak = max(sum(1 for y in pre if x - 60 <= y <= x) for x in pre) if pre else 0
    span = (max(t) - min(t)) / 60 if len(t) > 1 else 0
    n429 = sum(r['status'] == 429 for r in reqs)
    print(f'requests: {len(reqs)} in {span:.1f} min, 429s: {n429}; '
          + (f'{len(pre)} request(s) before the first 429, peak {peak} in any 60 s window before it'
             if first429 else f'no 429 (peak {peak} requests in any 60 s window)'), flush=True)
    seen = set()
    for r in reqs:
        if r['status'] == 429 and r['model'] not in seen:
            seen.add(r['model'])
            print(f"  429 {r['model']}: limit {r.get('limit') or list(zip(r.get('quota_ids', []), r.get('quota_values', [])))}"
                  + (' (per day: model skipped for this run)' if r.get('per_day') else ''), flush=True)

if __name__ == '__main__':
    main()
