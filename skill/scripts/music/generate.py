#!/usr/bin/env python3
"""generate.py - generate music takes from a composition plan (ElevenLabs /v1/music), after a credit check.

USAGE
  generate.py --plan audio/plan_p1.json --part p1 --takes 1           # -> PROJ/audio/p1_t1.mp3
  generate.py --plan audio/plan_p1.json --part p1 --takes 2,3         # two takes in parallel
  generate.py --plan audio/plan_p2.json --part p2 --takes 1 --dry-run # print the exact request, call nothing
  generate.py --credits                                               # credits left (read-only GET)

ARGS
  --plan FILE      composition plan from plan.py
  --part NAME      output prefix (p1, p2, intro, ...); files are PROJ/audio/<part>_t<take>.mp3
  --takes LIST     take numbers, comma separated (default 1). Two run at a time (the proven
                   ceiling); existing files are never overwritten (pick new numbers)
  --out DIR        default PROJ/audio
  --force          skip the credit sufficiency check and the plan rule check
                   (the plan.py rules are re-checked on the file sent: no vocal negatives on the
                   globals, 3-120 s sections, <= 5 min, <= 6 bars of instrumental before the rap)
  --proj DIR       project root (default $FILM_PROJ or cwd)

REQUEST (fixed, proven)
  POST https://api.elevenlabs.io/v1/music?output_format=mp3_44100_192
  {"composition_plan": <plan>, "model_id": "music_v1", "respect_sections_durations": true}
  respect_sections_durations keeps every section at its planned whole-bar length. The grid
  (takes.py) and the beat-level build depend on it.
  Retries: up to 20 attempts. It stops at once on 400/401/403/422 (a bad plan or no credits),
  sleeps 45 s on 429 (the "system_busy" rate limit is common), and 20 s on anything else.
  Timeout 900 s per request (a 3.5 min take takes 1-3 min to return).

CREDITS
  Before anything is sent, GET /v1/user/subscription is compared with the estimate:
  about 11 credits per second of music per take (a 3.5 min part is about 2,300). If it
  does not fit, the script stops. Tell the user, and do not burn the last credits on a
  speculative take.

AFTER GENERATING: run takes.py on every take (stems, lyric accuracy per section, grid, vocal
map). Keep the take with the best accuracy and no dropped sections. Regenerate only the part
that failed.
Key: ELEVENLABS_API_KEY from the environment, else from the file named by $STOPFRAME_ENV
(default ~/.config/stopframe/.env). Never printed.
"""
import argparse, json, os, re, ssl, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from plan import BANNED_GLOBAL_NEG, MAX_PLAN_MS, MAX_SECTION_MS, MIN_SECTION_MS  # noqa: E402

API = 'https://api.elevenlabs.io'
URL = API + '/v1/music?output_format=mp3_44100_192'
CREDITS_PER_SEC = 11
ENV_FILE = os.path.expanduser(os.environ.get('STOPFRAME_ENV') or '~/.config/stopframe/.env')


def proj_dir(arg):
    return os.path.abspath(os.path.expanduser(arg or os.environ.get('FILM_PROJ') or os.getcwd()))


def load_project(proj):
    cfg = {}
    f = os.path.join(proj, 'project.json')
    if os.path.exists(f):
        cfg.update(json.load(open(f)))
    return cfg


def load_key(cfg):
    if os.environ.get('ELEVENLABS_API_KEY'):
        return os.environ['ELEVENLABS_API_KEY']
    if os.path.exists(ENV_FILE):
        for line in open(ENV_FILE):
            line = line.strip()
            if line.startswith('ELEVENLABS_API_KEY='):
                v = line.split('=', 1)[1].strip().strip('"\'')
                if v:
                    return v
    sys.exit(f'ELEVENLABS_API_KEY missing: export it, or put it in {ENV_FILE} (or the file $STOPFRAME_ENV names)')


def ssl_ctx():
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


def credits(key):
    r = urllib.request.Request(API + '/v1/user/subscription', headers={'xi-api-key': key})
    d = json.loads(urllib.request.urlopen(r, timeout=60, context=ssl_ctx()).read())
    used, lim = int(d.get('character_count', 0)), int(d.get('character_limit', 0))
    return lim - used, used, lim, d.get('tier')


def plan_errors(plan):
    """the plan.py rules, re-checked on the file actually sent (plans get hand-edited)."""
    errs = []
    for s in plan.get('negative_global_styles', []):
        if s.strip().lower() in BANNED_GLOBAL_NEG or s.strip().lower().startswith('no vocal'):
            errs.append(f'global negative "{s}" strips the rap from every section')
    secs = plan.get('sections', [])
    for s in secs:
        if not MIN_SECTION_MS <= s['duration_ms'] <= MAX_SECTION_MS:
            errs.append(f'{s["section_name"]}: {s["duration_ms"]} ms outside {MIN_SECTION_MS}-{MAX_SECTION_MS} ms')
    tot = sum(s['duration_ms'] for s in secs)
    if tot > MAX_PLAN_MS:
        errs.append(f'plan is {tot / 1000:.1f} s > {MAX_PLAN_MS / 1000:.0f} s')
    m = [re.match(r'\s*(\d+(?:\.\d+)?)\s*BPM', x, re.I) for x in plan.get('positive_global_styles', [])]
    bpm = next((float(x.group(1)) for x in m if x), None)
    if bpm and any(s['lines'] for s in secs):
        lead = 0
        for s in secs:
            if s['lines']:
                break
            lead += s['duration_ms']
        if lead > 6 * 4 * 60 / bpm * 1000 + 5:   # intro (<= 4 bars) + drop (2 bars)
            errs.append(f'{lead / 1000:.1f} s of instrumental before the first rap section (> 6 bars): a long '
                        f'intro inside a rap generation killed the vocals once; generate <= 4+2 bars and loop in the build')
    return errs


def body_for(plan):
    return {'composition_plan': plan, 'model_id': 'music_v1', 'respect_sections_durations': True}


def gen_one(key, plan, out_path, tag):
    data = json.dumps(body_for(plan)).encode(); ctx = ssl_ctx()
    for attempt in range(20):
        try:
            r = urllib.request.Request(URL, data=data, headers={'xi-api-key': key, 'Content-Type': 'application/json'})
            audio = urllib.request.urlopen(r, timeout=900, context=ctx).read()
            open(out_path, 'wb').write(audio)
            print(tag, 'ok', len(audio), 'bytes ->', out_path, time.strftime('%H:%M:%S'), flush=True)
            return True
        except urllib.error.HTTPError as e:
            msg = e.read()[:300]
            print(tag, 'attempt', attempt, e.code, msg, flush=True)
            if e.code in (400, 401, 403, 422):
                return False
            time.sleep(45 if e.code == 429 else 20)
        except Exception as e:  # noqa: BLE001  (timeouts, resets)
            print(tag, 'err', str(e)[:100], flush=True); time.sleep(20)
    return False


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--plan'); ap.add_argument('--part'); ap.add_argument('--takes', default='1')
    ap.add_argument('--out'); ap.add_argument('--dry-run', action='store_true'); ap.add_argument('--force', action='store_true')
    ap.add_argument('--credits', action='store_true'); ap.add_argument('--proj')
    a = ap.parse_args()
    proj = proj_dir(a.proj); cfg = load_project(proj)
    if a.credits:
        rem, used, lim, tier = credits(load_key(cfg))
        print(f'ElevenLabs credits: {rem:,} left ({used:,} of {lim:,} used), tier {tier}; '
              f'~{rem / CREDITS_PER_SEC / 60:.1f} min of music'); return
    if not (a.plan and a.part):
        sys.exit('--plan and --part are required (or --credits)')
    plan = json.load(open(a.plan))
    secs = sum(s['duration_ms'] for s in plan['sections']) / 1000
    takes = [t.strip() for t in a.takes.split(',') if t.strip()]
    out = a.out or os.path.join(proj, 'audio')
    paths = {t: os.path.join(out, f'{a.part}_t{t}.mp3') for t in takes}
    exist = [p for p in paths.values() if os.path.exists(p)]
    if exist and not a.dry_run:
        sys.exit(f'refusing to overwrite existing takes: {exist} (use new take numbers)')
    errs = plan_errors(plan)
    for e in errs:
        print('PLAN ERROR', e)
    if errs and not a.force and not a.dry_run:
        sys.exit('refusing to spend credits on this plan (fix it with plan.py, or --force)')
    need = int(secs * CREDITS_PER_SEC * len(takes))
    if a.dry_run:
        print(f'POST {URL}\n  headers: xi-api-key: <ELEVENLABS_API_KEY>, Content-Type: application/json')
        print('  body: ' + json.dumps(body_for(plan), indent=1).replace('\n', '\n  '))
        print(f'-> {", ".join(paths.values())}\n{len(takes)} take(s) x {secs:.1f} s, ~{need:,} credits. Nothing sent.'
              + (f'\nNOTE these takes already exist and a real run would refuse: {exist}' if exist else ''))
        return
    key = load_key(cfg)
    rem = credits(key)[0]
    print(f'{len(takes)} take(s) x {secs:.1f} s = ~{need:,} credits; {rem:,} left', flush=True)
    if rem < need and not a.force:
        sys.exit('not enough ElevenLabs credits for this request (tell the user; --force to try anyway)')
    os.makedirs(out, exist_ok=True)
    with ThreadPoolExecutor(min(2, len(takes))) as ex:   # 2 concurrent requests is the proven ceiling
        res = list(ex.map(lambda t: gen_one(key, plan, paths[t], f'{a.part} t{t}'), takes))
    if not all(res):
        sys.exit(1)
    print('next: takes.py', ' '.join(paths.values()), '--plan', a.plan)


if __name__ == '__main__':
    main()
