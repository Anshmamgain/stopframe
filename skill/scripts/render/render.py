#!/usr/bin/env python3
"""render.py · the proven deterministic frame renderer (Playwright + headless Chromium), on this machine.

Loads PROJ/web/index.html from file://, waits for window.READY, then for every frame calls
renderAt(t) + await WAIT() (decodes pending clip image sequences) and screenshots a 1920x1080 JPEG.
Every frame is a pure function of film time t, so frames can be rendered in any number of workers
and re-rendered one at a time with identical pixels.

Usage (system python3 with `playwright` and its chromium installed):
  python3 render.py [--proj PROJ | --web WEBDIR] [options]

  --proj PROJ        project root (default: $FILM_PROJ, else cwd). Web dir = PROJ/web
                     (if cwd itself holds index.html + engine.js, cwd is used as the web dir)
  --web DIR          render this web dir directly (overrides --proj)
  --times a,b,c      render only these film times (seconds) -> <out>/t<ttt.tt>.jpg  (e.g. t0052.00.jpg)
                     NOTE: a time between two frame times shows the clip-sequence frame floor(lt*30); to reproduce a
                     frame of the full render exactly use --frames (t = i/fps), not a rounded --times value.
  --frames LIST      render these frame indices at exact t = i/fps -> <out>/f<NNNNN>.jpg, e.g. 682,1642,3000-3060
                     (default out: WEB/frames, i.e. patches a full render in place after a scene fix)
  --qa-sample        a 4 fps sample for qa.py: file k = film time k/4 s -> PROJ/work/qa4/f<kkkkk>.jpg (+ README.txt),
                     k from ceil(start/fps*4) to floor((end-1)/fps*4); then `qa.py PROJ/work/qa4 4` (same thresholds;
                     at 60 fps file k is exactly frame 15k, so qa.py reports what it would on a full render)
  --start N          first frame index for a full render (default 0)
  --end N            end frame index, exclusive (default: all frames = int(dur*fps))
  --dur SEC          film duration (default: TL.duration from WEB/timeline.json, else read from the page)
  --fps N            frames per second (default: project.json fps, else 30)
  --workers N        parallel browsers (default 1; 4 renders a 5:40 film in ~5 min on an M-series Mac; each worker
                     is one headless Chromium, so size it to the machine's free RAM)
  --film X           build only film_X.js (+ captions); 'clips' = only the meeting clips
  --out DIR          output dir (default: WEB/frames for full renders and --frames, WEB/frames_check for --times,
                     WEB/frames_<X> when --film X is set, PROJ/work/qa4 for --qa-sample)
  --q N              JPEG quality (default 92, the proven setting)
  --skip-existing    do not re-render frames that already exist in --out (resume a killed render)
  --strict           exit 1 if the page reported any JS error (scene build errors, missing files)

  --cloud            not in this repo: prints where cloud rendering lives and exits 2. Frames from another machine
                     or OS do not mix with local ones in one WEB/frames: Linux and macOS rasterise fonts differently
                     (~27 dB PSNR, visible in a dissolve), so re-render a whole film on one machine.

Frame files are f<NNNNN>.jpg with NNNNN = frame index = round(t*fps). Encode with encode.py.
JS errors (pageerror + console.error) are printed with 'ERR' at load and again at the end; fix every one:
a scene that throws in build() renders as nothing ('scene build <t0>: ...').
"""
import argparse
import asyncio
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
CLOUD_MSG = 'cloud rendering lives in the separate renderer repo; see reference/08-render-qa-delivery.md'
CHROME_ARGS = ['--allow-file-access-from-files', '--disable-web-security', '--force-color-profile=srgb']


def find_web(a):
    if a.web:
        return os.path.abspath(os.path.expanduser(a.web))
    if not a.proj and os.path.exists('index.html') and os.path.exists('engine.js'):
        return os.path.abspath('.')
    proj = os.path.abspath(os.path.expanduser(a.proj or os.environ.get('FILM_PROJ') or '.'))
    return os.path.join(proj, 'web')


def project_json(web):
    p = os.path.join(os.path.dirname(web), 'project.json')
    if os.path.exists(p):
        try:
            return json.load(open(p))
        except Exception:
            return {}
    return {}


async def page_duration(pw, url, vw, vh):
    b = await pw.chromium.launch(args=CHROME_ARGS)
    pg = await b.new_page(viewport={'width': vw, 'height': vh}, device_scale_factor=1)
    await pg.goto(url)
    await pg.wait_for_function('window.READY===true', timeout=120000)
    d = await pg.evaluate('TL.duration')
    await b.close()
    return float(d)


async def worker(pw, frames, out, wid, url, a, vw, vh, errors):
    b = await pw.chromium.launch(args=CHROME_ARGS)
    pg = await b.new_page(viewport={'width': vw, 'height': vh}, device_scale_factor=1)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(url)
    await pg.wait_for_function('window.READY===true', timeout=120000)
    if errs:
        print('ERR', wid, errs[:5], flush=True)
    for i, (name, t) in enumerate(frames):
        for attempt in range(4):                       # a hung frame (memory pressure) used to kill the whole run
            try:
                await pg.evaluate('t=>renderAt(t)', t)
                await pg.evaluate('window.WAIT()')
                await pg.screenshot(path=os.path.join(out, name), type='jpeg', quality=a.q, timeout=90000)
                break
            except Exception as e:
                print(f'w{wid} retry {name} ({attempt + 1}): {str(e)[:80]}', flush=True)
                try:
                    await b.close()
                except Exception:
                    pass
                b = await pw.chromium.launch(args=CHROME_ARGS)
                pg = await b.new_page(viewport={'width': vw, 'height': vh}, device_scale_factor=1)
                pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.goto(url)
                await pg.wait_for_function('window.READY===true', timeout=120000)
        else:
            raise RuntimeError(f'frame {name} failed 4 times')
        if i % 200 == 0:
            print(f'w{wid} {i}/{len(frames)}', flush=True)
    if errs:
        print('ERR', wid, errs[:5], flush=True)
    errors.extend(errs)
    await b.close()


async def local_duration(url, vw, vh):
    from playwright.async_api import async_playwright
    async with async_playwright() as pw:
        return await page_duration(pw, url, vw, vh)


async def render_local(fr, out, url, a, vw, vh):
    """the proven local path: N Chromium workers on this machine. -> JS errors."""
    from playwright.async_api import async_playwright
    w = max(1, min(a.workers, len(fr)))
    chunks = [fr[k::w] for k in range(w)]
    errors = []
    async with async_playwright() as pw:
        await asyncio.gather(*[worker(pw, c, out, k, url, a, vw, vh, errors) for k, c in enumerate(chunks)])
    return errors


def parse_frames(spec):
    idx = []
    for part in spec.split(','):
        part = part.strip()
        if '-' in part:
            lo, hi = part.split('-')
            idx += list(range(int(lo), int(hi) + 1))
        elif part:
            idx.append(int(part))
    return sorted(set(idx))


def qa_sample_items(start, end, fps):
    """file k = film time k/4 s for k in [ceil(start/fps*4), floor((end-1)/fps*4)] (exact integer arithmetic)."""
    lo = -((-4 * start) // fps)
    hi = (4 * (end - 1)) // fps
    return [(f'f{k:05d}.jpg', k / 4) for k in range(lo, hi + 1)]


def timeline_duration(web, a):
    if a.dur:
        return a.dur
    tj = os.path.join(web, 'timeline.json')
    if os.path.exists(tj):
        return float(json.load(open(tj))['duration'])
    return 0.0


def default_out(a, web):
    if a.out:
        return os.path.abspath(os.path.expanduser(a.out))
    if a.qa_sample:
        return os.path.join(os.path.dirname(web), 'work', 'qa4' + (f'_{a.film}' if a.film else ''))
    # a --film render never lands in WEB/frames by default (it would mix partial frames into the full render)
    return os.path.join(web, 'frames_check' if a.times else ('frames_' + a.film if a.film else 'frames'))


def aside_stale_qa(out, names):
    """--qa-sample: f*.jpg from an older, longer sample would be read by qa.py as film time; move them aside (never delete)."""
    stale = [f for f in os.listdir(out) if f.startswith('f') and f.endswith('.jpg') and f not in names] if os.path.isdir(out) else []
    if not stale:
        return None
    dest = f'{out}.stale-{time.strftime("%Y%m%d-%H%M%S")}'
    os.makedirs(dest, exist_ok=True)
    for f in stale:
        os.rename(os.path.join(out, f), os.path.join(dest, f))
    print(f'moved {len(stale)} stale qa frames -> {dest}', flush=True)
    return dest


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--proj', default='')
    ap.add_argument('--web', default='')
    ap.add_argument('--times', default='')
    ap.add_argument('--frames', default='')
    ap.add_argument('--qa-sample', action='store_true')
    ap.add_argument('--out', default='')
    ap.add_argument('--start', type=int, default=0)
    ap.add_argument('--end', type=int, default=-1)
    ap.add_argument('--workers', type=int, default=1)
    ap.add_argument('--fps', type=int, default=0)
    ap.add_argument('--q', type=int, default=92)
    ap.add_argument('--dur', type=float, default=0)
    ap.add_argument('--film', default='')
    ap.add_argument('--skip-existing', action='store_true')
    ap.add_argument('--strict', action='store_true')
    ap.add_argument('--cloud', action='store_true', help=argparse.SUPPRESS)
    ap.add_argument('--local', action='store_true', help=argparse.SUPPRESS)   # accepted for old command lines: local is the only backend
    a = ap.parse_args(argv)
    if a.cloud:
        print(CLOUD_MSG, file=sys.stderr)
        sys.exit(2)
    if sum(bool(x) for x in (a.times, a.frames, a.qa_sample)) > 1:
        ap.error('use one of --times, --frames, --qa-sample')
    return a


def main(argv=None):
    a = parse_args(argv)
    web = find_web(a)
    if not os.path.exists(os.path.join(web, 'index.html')):
        sys.exit(f'no index.html in {web} (pass --proj or --web)')
    pj = project_json(web)
    fps = a.fps or int(pj.get('fps', 30))
    vw, vh = int(pj.get('width', 1920)), int(pj.get('height', 1080))
    url = 'file://' + os.path.join(web, 'index.html') + (('?film=' + a.film) if a.film else '')
    out = default_out(a, web)
    need_dur = not a.times and not a.frames
    dur = timeline_duration(web, a) if need_dur else 0.0
    if need_dur and not dur:
        dur = asyncio.run(local_duration(url, vw, vh))

    # ---- what to render ----
    if a.times:
        fr = [(f't{float(x):07.2f}.jpg', float(x)) for x in a.times.split(',') if x.strip()]
    elif a.frames:
        fr = [(f'f{i:05d}.jpg', i / fps) for i in parse_frames(a.frames)]
    else:
        n = int(dur * fps)
        end = n if a.end < 0 else min(a.end, n)
        fr = qa_sample_items(a.start, end, fps) if a.qa_sample else [(f'f{i:05d}.jpg', i / fps) for i in range(a.start, end)]
    os.makedirs(out, exist_ok=True)
    if a.qa_sample:
        aside_stale_qa(out, {f[0] for f in fr})
    if a.skip_existing:
        fr = [f for f in fr if not os.path.exists(os.path.join(out, f[0]))]
    head = f'web={web} out={out} frames={len(fr)} fps={fps}'
    film = f' film={a.film}' if a.film else ''
    print(head + f' workers={a.workers}' + film, flush=True)
    if not fr:
        return 0

    errors = asyncio.run(render_local(fr, out, url, a, vw, vh))
    uniq = sorted(set(errors))
    rc = 0
    if uniq:
        print(f'JS ERRORS ({len(uniq)} unique):', flush=True)
        for e in uniq:
            print('  ' + e, flush=True)
        if a.strict:
            rc = 1
    else:
        print('no JS errors', flush=True)
    print('done', len(fr), 'frames ->', out, flush=True)
    if a.qa_sample:
        with open(os.path.join(out, 'README.txt'), 'w') as f:
            f.write(f'file k = film time k/4 s (f00004.jpg = 1.00 s); run qa.py {out} 4\n'
                    f'web={web} fps={fps} written {time.strftime("%Y-%m-%d %H:%M:%S")}\n')
        print(f'qa: python3 {os.path.join(HERE, "qa.py")} {out} 4', flush=True)
    return rc


if __name__ == '__main__':
    sys.exit(main())
