#!/usr/bin/env python3
"""tldv.py - tl;dv meeting recordings: list, transcript, notes, signed URL, full download, window cut.

Real meeting footage is the strongest proof a film can show (the client's own words, cut on
the exact line). This is the tool that gets it out of tl;dv.

USAGE (PROJ = --proj DIR, or $FILM_PROJ, or the current directory)
  tldv.py list [--search acme] [--limit 50] [--all]
        One row per meeting: id, date, minutes, name. --search is tl;dv's own query
        (matches names/participants). --all pages through everything.
  tldv.py info MEETING_ID
        Raw meeting JSON (name, happenedAt, duration seconds, invitees).
  tldv.py transcript MEETING_ID [--out FILE.txt] [--name slug]
        Writes the transcript as '[n] mm:ss Speaker: text' lines (minutes run past 59, e.g.
        '[158] 67:28 Pat Example: ...', the format find_quote.py searches), plus the raw
        tl;dv JSON next to it (.json) and a sidecar (.meta.json: meeting id, name, date) so
        find_quote.py can print the exact cut command. Default path:
        PROJ/sources/transcripts/<YYYY-MM-DD>_<slug>.txt. Exit code 2 when tl;dv has no
        transcript for that meeting (then: download + transcribe.py).
  tldv.py notes MEETING_ID
        tl;dv's AI structured notes with mm:ss timestamps (fast way to find story beats).
  tldv.py url MEETING_ID
        Resolve the signed mp4 URL (GET /meetings/{id}/download answers 302; we read the
        Location header without following it). URLs expire; resolve right before use.
  tldv.py download MEETING_ID [--name alias]
        Full recording -> PROJ/sources/recordings/<alias or id>.mp4 via curl. Some recordings
        are streamed WITHOUT range support: ffmpeg -ss on the URL then stalls or fails, so we
        always download the whole file first (no resume, retries restart from zero), then
        verify the duration with ffprobe against tl;dv's duration.
  tldv.py cut SOURCE --start 67:15 --dur 45 --name budget
        Cut a window -> PROJ/sources/raw/<name>.mp4 (libx264 crf 17 preset fast, aac 192k:
        the proven settings). SOURCE = a local file, an alias/id already in
        PROJ/sources/recordings/, or a meeting id (then the signed URL is used; only works
        for range-capable recordings; a streamed one is detected up front, ffprobe sees ~2 s,
        and you are told to download it). The output length is checked against the window.
        --start accepts mm:ss, h:mm:ss or seconds.
  tldv.py cut --batch windows.json [--workers 5]
        windows.json = [{"name":"budget","source":"<id|alias|path>","start":"67:15","dur":45}, ...]
        Cut windows are wide on purpose (start ~15 s before the transcript timestamp,
        45 s long); cut_clips.py later cuts the exact words out of them.

AUTH
  Keys come from the environment, then from the file named by $STOPFRAME_ENV (default ~/.config/stopframe/.env):
  TLDV_API_KEY, and optionally TLDV_BASE_URL (default https://pasta.tldv.io/v1alpha1, the public API). Every request sends a browser
  User-Agent: without it Cloudflare answers error 1010.

Only list/info/transcript/notes/url touch the API, all read-only GETs.
"""
import argparse, json, os, re, shutil, ssl, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

ENV_FILE = os.path.expanduser(os.environ.get('STOPFRAME_ENV') or '~/.config/stopframe/.env')
TLDV_BASE_DEFAULT = 'https://pasta.tldv.io/v1alpha1'
UA = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) '
      'Chrome/128.0 Safari/537.36')


# ---------------------------------------------------------------- project + env
def proj_dir(arg):
    return os.path.abspath(os.path.expanduser(arg or os.environ.get('FILM_PROJ') or os.getcwd()))


def load_project(proj):
    cfg = {'fps': 30, 'width': 1920, 'height': 1080}
    f = os.path.join(proj, 'project.json')
    if os.path.exists(f):
        cfg.update(json.load(open(f)))
    return cfg


def load_env(cfg=None):
    env = {}
    p = ENV_FILE
    if os.path.exists(p):
        for line in open(p):
            line = line.strip()
            if '=' in line and not line.startswith('#'):
                k, v = line.split('=', 1)
                env[k.strip()] = v.strip().strip('"\'')
    for k in ('TLDV_API_KEY', 'TLDV_BASE_URL'):
        if os.environ.get(k):
            env[k] = os.environ[k]
    if not env.get('TLDV_BASE_URL'):
        env['TLDV_BASE_URL'] = TLDV_BASE_DEFAULT
    return env


def ssl_ctx():
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


class Api:
    def __init__(self, env):
        if not env.get('TLDV_API_KEY') or not env.get('TLDV_BASE_URL'):
            sys.exit(f'TLDV_API_KEY missing: export it, or put it in {ENV_FILE} (or the file $STOPFRAME_ENV names)')
        self.base = env['TLDV_BASE_URL'].rstrip('/')
        self.key = env['TLDV_API_KEY']
        self.ctx = ssl_ctx()

    def _req(self, path):
        return urllib.request.Request(self.base + path, headers={'x-api-key': self.key, 'User-Agent': UA,
                                                                 'Accept': 'application/json'})

    def get(self, path, tries=4):
        for a in range(tries):
            try:
                return json.loads(urllib.request.urlopen(self._req(path), timeout=60, context=self.ctx).read())
            except urllib.error.HTTPError as e:
                if e.code in (429, 500, 502, 503, 504) and a < tries - 1:
                    time.sleep(5 * (a + 1)); continue
                raise
            except urllib.error.URLError:
                if a < tries - 1:
                    time.sleep(5 * (a + 1)); continue
                raise

    def download_url(self, mid):
        class NoRedir(urllib.request.HTTPRedirectHandler):
            def redirect_request(self, *a, **k):
                return None
        op = urllib.request.build_opener(NoRedir, urllib.request.HTTPSHandler(context=self.ctx))
        try:
            r = op.open(self._req(f'/meetings/{mid}/download'), timeout=60)
            body = r.read()
            try:  # some API versions answer 200 with {"url": ...}
                d = json.loads(body)
                for k in ('url', 'downloadUrl', 'location'):
                    if isinstance(d, dict) and d.get(k):
                        return d[k]
            except ValueError:
                pass
            raise RuntimeError(f'no redirect and no url in the download response for {mid}')
        except urllib.error.HTTPError as e:
            if e.code in (301, 302, 303, 307, 308):
                return e.headers['Location']
            raise


# ---------------------------------------------------------------- helpers
def hms_to_sec(s):
    s = str(s).strip()
    if ':' not in s:
        return float(s)
    parts = [float(x) for x in s.split(':')]
    v = 0.0
    for p in parts:
        v = v * 60 + p
    return v


def mmss(sec):
    sec = int(sec)
    return f'{sec // 60:02d}:{sec % 60:02d}'


def slug(s):
    s = re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')
    return s[:60] or 'meeting'


def meeting_date(m):
    ha = m.get('happenedAt') or ''
    for fmt in ('%Y-%m-%dT%H:%M:%S.%fZ', '%Y-%m-%dT%H:%M:%SZ'):
        try:
            return time.strftime('%Y-%m-%d', time.strptime(ha, fmt))
        except ValueError:
            pass
    mt = re.match(r'\w{3} (\w{3}) (\d{2}) (\d{4})', ha)  # 'Fri Sep 18 2026 09:29:37 GMT+0000 ...'
    if mt:
        return time.strftime('%Y-%m-%d', time.strptime(' '.join(mt.groups()), '%b %d %Y'))
    return ha[:10] or 'unknown-date'


def resolve_source(proj, src):
    """local path, recordings/<alias>.mp4, or None (=> treat as meeting id)."""
    p = os.path.expanduser(src)
    if os.path.exists(p):
        return os.path.abspath(p)
    for cand in (os.path.join(proj, 'sources', 'recordings', src + '.mp4'),
                 os.path.join(proj, 'sources', 'recordings', src),
                 os.path.join(proj, 'sources', src)):
        if os.path.exists(cand):
            return cand
    return None


def ffprobe_duration(path):
    ua = ['-user_agent', UA] if str(path).startswith('http') else []
    r = subprocess.run(['ffprobe', '-v', 'error'] + ua + ['-show_entries', 'format=duration', '-of', 'csv=p=0', path],
                       capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        return None


# ---------------------------------------------------------------- commands
def cmd_list(a, api):
    page, rows, total = 1, [], None
    q = {'limit': str(a.limit)}
    if a.search:
        q['query'] = a.search
    while True:
        q['page'] = str(page)
        d = api.get('/meetings?' + urllib.parse.urlencode(q))
        total = d.get('total')
        rows += d.get('results', [])
        if not a.all or page >= d.get('pages', 1):
            break
        page += 1
    if a.json:
        print(json.dumps(rows, indent=1)); return
    print(f'{len(rows)} of {total} meetings' + (f' matching "{a.search}"' if a.search else ''))
    for m in rows:
        print(f"{m['id']}  {meeting_date(m)}  {int(m.get('duration') or 0) // 60:4d} min  {m.get('name', '')}")


def cmd_info(a, api):
    print(json.dumps(api.get(f'/meetings/{a.meeting}'), indent=1))


def cmd_transcript(a, api, proj):
    m = api.get(f'/meetings/{a.meeting}')
    try:
        t = api.get(f'/meetings/{a.meeting}/transcript')
    except urllib.error.HTTPError as e:
        if e.code == 404:
            print(f'no tl;dv transcript for {a.meeting} ({m.get("name")}). Download the recording and run '
                  f'transcribe.py on it instead.', file=sys.stderr)
            sys.exit(2)
        raise
    data = t.get('data') or []
    if not data:
        print(f'transcript for {a.meeting} is empty', file=sys.stderr); sys.exit(2)
    out = a.out or os.path.join(proj, 'sources', 'transcripts',
                                f"{meeting_date(m)}_{a.name or slug(m.get('name', a.meeting))}.txt")
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    lines = [f"[{i}] {mmss(s.get('startTime', 0))} {s.get('speaker') or 'Unknown'}: {(s.get('text') or '').strip()}"
             for i, s in enumerate(data, 1)]
    open(out, 'w').write('\n'.join(lines) + '\n')
    base = out[:-4] if out.endswith('.txt') else out
    json.dump(t, open(base + '.json', 'w'), indent=1)
    json.dump({'meeting_id': a.meeting, 'name': m.get('name'), 'date': meeting_date(m),
               'duration': m.get('duration'), 'url': m.get('url')}, open(base + '.meta.json', 'w'), indent=1)
    speakers = sorted({s.get('speaker') for s in data})
    print(f'{out}\n{len(lines)} lines, {mmss(data[-1].get("endTime", 0))} long, speakers: {", ".join(map(str, speakers))}')


def cmd_notes(a, api):
    d = api.get(f'/meetings/{a.meeting}/notes')
    notes = d.get('structuredNotes') or []
    if not notes:
        print(json.dumps(d, indent=1)[:4000]); return
    for n in sorted(notes, key=lambda x: x.get('timestamp', 0)):
        print(f"{mmss(n.get('timestamp', 0))}  {n.get('text', '').strip()}")


def cmd_url(a, api):
    print(api.download_url(a.meeting))


def cmd_download(a, api, proj):
    m = api.get(f'/meetings/{a.meeting}')
    name = a.name or a.meeting
    d = os.path.join(proj, 'sources', 'recordings'); os.makedirs(d, exist_ok=True)
    out = os.path.join(d, name + '.mp4')
    if os.path.exists(out) and not a.force:
        dur = ffprobe_duration(out)
        print(f'exists: {out} ({dur and round(dur)} s). --force to re-download'); return
    tmp = out + '.part'
    for attempt in range(1, a.tries + 1):
        url = api.download_url(a.meeting)  # signed URLs expire: resolve per attempt
        print(f'[{name}] attempt {attempt}: downloading {m.get("name")} ({int(m.get("duration") or 0) // 60} min)',
              flush=True)
        if os.path.exists(tmp):
            os.remove(tmp)
        r = subprocess.run(['curl', '-L', '--fail', '-sS', '-A', UA, '--connect-timeout', '30',
                            '--speed-limit', '20000', '--speed-time', '90', '-o', tmp, url])
        if r.returncode == 0 and os.path.getsize(tmp) > 100_000:
            dur = ffprobe_duration(tmp)
            want = float(m.get('duration') or 0)
            if dur and (not want or dur >= want - 30):
                shutil.move(tmp, out)
                json.dump({'meeting_id': a.meeting, 'name': m.get('name'), 'date': meeting_date(m),
                           'duration': m.get('duration')}, open(out[:-4] + '.meta.json', 'w'), indent=1)
                print(f'done {out} {os.path.getsize(out)} bytes, {dur:.0f} s (tl;dv says {want:.0f} s)')
                return
            print(f'[{name}] incomplete: ffprobe {dur} s vs tl;dv {want} s, retrying', flush=True)
        else:
            print(f'[{name}] curl exit {r.returncode}, retrying', flush=True)
        time.sleep(10)
    sys.exit(f'download failed after {a.tries} attempts: {a.meeting}')


def cut_one(proj, api, w, overwrite=True):
    name, src, start, dur = w['name'], w['source'], hms_to_sec(w['start']), float(w['dur'])
    path = resolve_source(proj, src)
    if path is None:
        if api is None:
            return name, 1, f'source {src} not found locally and no API'
        path = api.download_url(src)
        probed = ffprobe_duration(path)
        if probed is not None and probed < start + 1:
            # streamed without range support: ffprobe sees ~2 s, and seeking on the URL cannot work
            return name, 1, (f'meeting {src} is streamed without range support (ffprobe sees {probed:.1f} s): '
                             f'run `tldv.py download {src} --name <alias>` and cut from the alias')
    d = os.path.join(proj, 'sources', 'raw'); os.makedirs(d, exist_ok=True)
    out = os.path.join(d, name + '.mp4')
    cmd = ['ffmpeg', '-v', 'error', '-y' if overwrite else '-n', '-ss', f'{start:.3f}', '-i', path, '-t', f'{dur:.3f}',
           '-c:v', 'libx264', '-crf', '17', '-preset', 'fast', '-c:a', 'aac', '-b:a', '192k', out]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        return name, r.returncode, r.stderr[-300:]
    got = ffprobe_duration(out) or 0.0
    if path.startswith('http'):
        want = dur
    else:
        sd = ffprobe_duration(path) or 0.0
        want = max(0.0, min(dur, sd - start)) if sd else dur
    if got < want - 1.0:
        hint = (f'the recording does not support range requests: run `tldv.py download {src}` and cut from the '
                f'local file' if path.startswith('http') else 'the source is shorter than the window')
        return name, 1, f'{out} is {got:.1f} s of {want:.1f} s: {hint}'
    return name, 0, f'{out} ({got:.1f} s, from {mmss(start)})'


def cmd_cut(a, env, proj):
    if a.batch:
        W = json.load(open(a.batch))
        W = [w if isinstance(w, dict) else dict(zip(('name', 'source', 'start', 'dur'), w)) for w in W]
    else:
        if not (a.source and a.start is not None and a.dur and a.name):
            sys.exit('cut needs SOURCE --start --dur --name (or --batch file)')
        W = [{'name': a.name, 'source': a.source, 'start': a.start, 'dur': a.dur}]
    need_api = any(resolve_source(proj, w['source']) is None for w in W)
    api = Api(env) if need_api else None
    bad = 0
    with ThreadPoolExecutor(a.workers) as ex:
        for name, rc, msg in ex.map(lambda w: cut_one(proj, api, w), W):
            print(('ok  ' if rc == 0 else 'FAIL') + f' {name}: {msg}', flush=True)
            bad += rc != 0
    sys.exit(1 if bad else 0)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--proj', help='project root (default $FILM_PROJ or cwd)')
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument('--proj', default=argparse.SUPPRESS, help='project root (default $FILM_PROJ or cwd)')
    sp = ap.add_subparsers(dest='cmd', required=True)
    p = sp.add_parser('list', parents=[common], help='list meetings'); p.add_argument('--search'); p.add_argument('--limit', type=int, default=50)
    p.add_argument('--all', action='store_true', help='page through all results'); p.add_argument('--json', action='store_true')
    p = sp.add_parser('info', parents=[common], help='meeting JSON'); p.add_argument('meeting')
    p = sp.add_parser('transcript', parents=[common], help='save transcript as [n] mm:ss Speaker: text'); p.add_argument('meeting')
    p.add_argument('--out'); p.add_argument('--name', help='slug used in the default filename')
    p = sp.add_parser('notes', parents=[common], help='AI structured notes with timestamps'); p.add_argument('meeting')
    p = sp.add_parser('url', parents=[common], help='resolve the signed mp4 URL'); p.add_argument('meeting')
    p = sp.add_parser('download', parents=[common], help='download the full recording with curl'); p.add_argument('meeting')
    p.add_argument('--name', help='alias for the file name'); p.add_argument('--force', action='store_true')
    p.add_argument('--tries', type=int, default=4)
    p = sp.add_parser('cut', parents=[common], help='cut a time window to sources/raw/<name>.mp4'); p.add_argument('source', nargs='?')
    p.add_argument('--start'); p.add_argument('--dur', type=float); p.add_argument('--name')
    p.add_argument('--batch', help='JSON list of windows'); p.add_argument('--workers', type=int, default=5)
    a = ap.parse_args()
    proj = proj_dir(a.proj); cfg = load_project(proj); env = load_env(cfg)
    if a.cmd == 'cut':
        return cmd_cut(a, env, proj)
    api = Api(env)
    {'list': lambda: cmd_list(a, api), 'info': lambda: cmd_info(a, api),
     'transcript': lambda: cmd_transcript(a, api, proj), 'notes': lambda: cmd_notes(a, api),
     'url': lambda: cmd_url(a, api), 'download': lambda: cmd_download(a, api, proj)}[a.cmd]()


if __name__ == '__main__':
    main()
