#!/usr/bin/env python3
"""tts.py - ElevenLabs narration with character timestamps (the proven narrator settings).

One mp3 plus one alignment JSON per line id. The audio build tightens the silences, and the
captions are timed from the alignment.

USAGE
  tts.py --lines audio/narr_lines.json                 # every line
  tts.py --lines audio/narr_lines.json n2 o4           # only these ids (re-take one line)
  tts.py --lines audio/lyrics.py --var N               # a dict inside a .py file
  tts.py --lines audio/narr_lines.json --dry-run       # print the exact requests, call nothing
  tts.py --check-credits                               # remaining ElevenLabs credits (read-only GET)

ARGS
  --lines FILE      .json {"n1": "text", ...} or [{"id": "n1", "text": "..."}], or a .py file
                    that defines a dict (name via --var, default: N, then NARR, then LINES)
  ids               optional subset of line ids
  --out DIR         default PROJ/audio/narr  ->  <id>.mp3 + <id>.json (the alignment:
                    characters, character_start_times_seconds, character_end_times_seconds)
  --voice ID        default project.json "voice_id", else $ELEVENLABS_VOICE_ID (a voice from your own
                    ElevenLabs voice library: pick a calm documentary narrator)
  --speed X         default 1.12 (the proven setting)
  --skip-existing   keep ids whose mp3 + json already exist
  --workers N       default 2 (more trips ElevenLabs' concurrency limit)
  --force           generate even if the credit check says there is not enough
  --proj DIR        project root (default $FILM_PROJ or cwd)
  --verify          after generating, whisper every line (project.json "whisper_prompt" if set)
                    and print accuracy vs the text with numbers canonicalised and spelled
                    acronyms joined ("E R P" == "ERP"); < 0.95 is flagged. Writes OUT/verify.json.
  --verify-only     the same check on existing mp3s, no ElevenLabs call (costs a whisper call per line)

REQUEST (fixed, proven)
  POST https://api.elevenlabs.io/v1/text-to-speech/{voice}/with-timestamps?output_format=mp3_44100_128
  {"text": ..., "model_id": "eleven_multilingual_v2",
   "voice_settings": {"stability": 0.5, "similarity_boost": 0.8, "style": 0.15,
                      "use_speaker_boost": true, "speed": 1.12}}
  Up to 8 attempts per line, 8 s apart, on HTTP errors.

WRITING LINES FOR THIS VOICE
  - Spell acronyms with spaces ("E R P", "P and L"), and write numbers as words ("twenty
    thousand dollars"). The captions show numerals separately (display text).
  - Commas are breaths. Split a long line into two ids rather than write one run-on.
  - Cost is about 1 credit per character. The credit check runs before any generation.
  - Prefer a professional narrator voice over a cloned founder voice: a cloned voice was rejected
    as amateur next to the film's polish.
Key: ELEVENLABS_API_KEY from the environment, else from the file named by $STOPFRAME_ENV
(default ~/.config/stopframe/.env). Never printed.
"""
import argparse, base64, json, os, ssl, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

MODEL = 'eleven_multilingual_v2'
SETTINGS = {'stability': 0.5, 'similarity_boost': 0.8, 'style': 0.15, 'use_speaker_boost': True, 'speed': 1.12}
FORMAT = 'mp3_44100_128'
API = 'https://api.elevenlabs.io'
ENV_FILE = os.path.expanduser(os.environ.get('STOPFRAME_ENV') or '~/.config/stopframe/.env')


def proj_dir(arg):
    return os.path.abspath(os.path.expanduser(arg or os.environ.get('FILM_PROJ') or os.getcwd()))


def load_project(proj):
    cfg = {}
    f = os.path.join(proj, 'project.json')
    if os.path.exists(f):
        cfg.update(json.load(open(f)))
    return cfg


def env_value(name):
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
    k = env_value('ELEVENLABS_API_KEY')
    if not k:
        sys.exit(f'ELEVENLABS_API_KEY missing: export it, or put it in {ENV_FILE} (or the file $STOPFRAME_ENV names)')
    return k


def ssl_ctx():
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


def load_lines(path, var):
    if path.endswith('.py'):
        # read the dict literal WITHOUT executing the file (old narr.py files call the API at import)
        import ast
        found = {}
        for node in ast.parse(open(path).read()).body:
            if isinstance(node, ast.Assign):
                for t in node.targets:
                    if isinstance(t, ast.Name):
                        try:
                            found[t.id] = ast.literal_eval(node.value)
                        except ValueError:
                            pass
        for name in ([var] if var else ['N', 'NARR', 'LINES']):
            if isinstance(found.get(name), dict):
                return {str(k): str(v) for k, v in found[name].items()}
        sys.exit(f'no literal dict {var or "N/NARR/LINES"} in {path}')
    d = json.load(open(path))
    if isinstance(d, list):
        return {str(x['id']): str(x['text']) for x in d}
    return {str(k): str(v) for k, v in d.items()}


def credits(key):
    r = urllib.request.Request(API + '/v1/user/subscription', headers={'xi-api-key': key})
    d = json.loads(urllib.request.urlopen(r, timeout=60, context=ssl_ctx()).read())
    used, lim = int(d.get('character_count', 0)), int(d.get('character_limit', 0))
    return lim - used, used, lim, d.get('tier'), d.get('next_character_count_reset_unix')


def request_for(voice, text, speed):
    vs = dict(SETTINGS); vs['speed'] = speed
    url = f'{API}/v1/text-to-speech/{voice}/with-timestamps?output_format={FORMAT}'
    return url, {'text': text, 'model_id': MODEL, 'voice_settings': vs}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('ids', nargs='*'); ap.add_argument('--lines'); ap.add_argument('--var')
    ap.add_argument('--out'); ap.add_argument('--voice'); ap.add_argument('--speed', type=float, default=SETTINGS['speed'])
    ap.add_argument('--skip-existing', action='store_true'); ap.add_argument('--workers', type=int, default=2)
    ap.add_argument('--dry-run', action='store_true'); ap.add_argument('--check-credits', action='store_true')
    ap.add_argument('--force', action='store_true'); ap.add_argument('--proj')
    ap.add_argument('--verify', action='store_true', help='after generating, whisper every line and score it')
    ap.add_argument('--verify-only', action='store_true', help='only whisper + score existing mp3s (no ElevenLabs call)')
    a = ap.parse_args()
    proj = proj_dir(a.proj); cfg = load_project(proj)
    if a.check_credits:
        rem, used, lim, tier, reset = credits(load_key(cfg))
        print(f'ElevenLabs credits: {rem:,} left ({used:,} of {lim:,} used), tier {tier}'
              + (f', resets {time.strftime("%Y-%m-%d", time.localtime(reset))}' if reset else ''))
        return
    if not a.lines:
        sys.exit('--lines FILE is required (or --check-credits)')
    N = load_lines(a.lines, a.var)
    ids = a.ids or list(N)
    unknown = [k for k in ids if k not in N]
    if unknown:
        sys.exit(f'unknown ids: {unknown}. Have: {list(N)}')
    out = a.out or os.path.join(proj, 'audio', 'narr')
    voice = a.voice or cfg.get('voice_id') or env_value('ELEVENLABS_VOICE_ID')
    if not voice and not a.dry_run and not a.verify_only:
        sys.exit('no narrator voice: pass --voice ID, set "voice_id" in project.json, or set ELEVENLABS_VOICE_ID')
    voice = voice or '<VOICE_ID>'
    if a.verify_only:
        sys.exit(verify(cfg, N, ids, out))
    all_ids = list(ids)
    if a.skip_existing:
        ids = [k for k in ids if not (os.path.exists(f'{out}/{k}.mp3') and os.path.exists(f'{out}/{k}.json'))]
    chars = sum(len(N[k]) for k in ids)
    if a.dry_run:
        for k in ids:
            url, body = request_for(voice, N[k], a.speed)
            print(f'POST {url}\n  headers: xi-api-key: <ELEVENLABS_API_KEY>, Content-Type: application/json\n'
                  f'  body: {json.dumps(body)}\n  -> {out}/{k}.mp3 + {out}/{k}.json')
        print(f'{len(ids)} requests, {chars} characters (~{chars} credits), workers {a.workers}. Nothing sent.')
        return
    if not ids:
        print('nothing to generate')
        if a.verify:
            sys.exit(verify(cfg, N, all_ids, out))
        return
    key = load_key(cfg)
    rem = credits(key)[0]
    print(f'{len(ids)} lines, {chars} characters (~{chars} credits); {rem:,} credits left', flush=True)
    if rem < chars and not a.force:
        sys.exit('not enough ElevenLabs credits (use --force to try anyway)')
    os.makedirs(out, exist_ok=True)
    ctx = ssl_ctx()

    def go(k):
        url, body = request_for(voice, N[k], a.speed)
        for attempt in range(8):
            try:
                r = urllib.request.Request(url, data=json.dumps(body).encode(),
                                           headers={'xi-api-key': key, 'Content-Type': 'application/json'})
                d = json.loads(urllib.request.urlopen(r, timeout=120, context=ctx).read())
                open(f'{out}/{k}.mp3', 'wb').write(base64.b64decode(d['audio_base64']))
                json.dump(d['alignment'], open(f'{out}/{k}.json', 'w'))
                al = d['alignment']; dur = al['character_end_times_seconds'][-1] if al.get('character_end_times_seconds') else 0
                return k, f'ok {dur:.2f} s'
            except urllib.error.HTTPError as e:
                print(k, e.code, e.read()[:160], flush=True)
                if e.code in (400, 401, 403, 422):
                    return k, f'FAIL http {e.code}'
                time.sleep(8)
            except (urllib.error.URLError, TimeoutError, KeyError) as e:
                print(k, 'err', str(e)[:120], flush=True); time.sleep(8)
        return k, 'FAIL'

    bad = 0
    with ThreadPoolExecutor(a.workers) as ex:
        for k, st in ex.map(go, ids):
            print(k, st, flush=True); bad += st.startswith('FAIL')
    if a.verify:
        bad += verify(cfg, N, all_ids, out)
    sys.exit(1 if bad else 0)


def verify(cfg, N, ids, out):
    """whisper every generated line and score it against the text (numbers canonicalised, spelled
    acronyms "E R P" joined). Returns the number of lines below 0.95 or missing."""
    import re
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sources'))
    import transcribe as TX
    key = TX.load_key(cfg); prompt = cfg.get('whisper_prompt'); res = {}; bad = 0
    join = lambda t: re.sub(r'\b[A-Z](?:\s[A-Z]\b)+', lambda m: m.group(0).replace(' ', ''), t)  # noqa: E731
    for k in ids:
        mp3 = f'{out}/{k}.mp3'
        if not os.path.exists(mp3):
            print(f'{k:6} MISSING {mp3}'); bad += 1; continue
        heard = TX.transcribe(mp3, key, 'whisper-1', prompt, 'en', log=False)['text'].strip()
        acc, miss = TX.accuracy(join(N[k]), join(heard))
        res[k] = {'text': N[k], 'heard': heard, 'accuracy': round(acc, 3), 'miss': miss}
        flag = '' if acc >= 0.95 else '  !! re-take this line (or respell it for the voice)'
        bad += acc < 0.95
        print(f'{k:6} acc {acc:.2f}  heard: {heard}' + (f'  miss: {" ".join(miss)}' if miss else '') + flag, flush=True)
    json.dump(res, open(f'{out}/verify.json', 'w'), indent=1)
    print(f'verify -> {out}/verify.json  ({bad} line(s) to check)')
    return bad


if __name__ == '__main__':
    main()
