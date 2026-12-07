#!/usr/bin/env python3
"""sheets.py · labelled contact sheets for frame-by-frame review (the audit's eyes).

Samples a time range at N fps, tiles the frames (default 12 per sheet, 4 columns, 480x270 tiles) and labels
every tile under the picture with: film time, frame index, section, and the line + word being sung/spoken
at that instant (from timeline.json), so picture/word sync can be judged from the sheet alone.
Open the sheets with the Read tool and LOOK at every one.

Frames come from the full render (WEB/frames/fNNNNN.jpg, NNNNN = round(t*fps)). Frames that are missing
(or every frame, with --film / --fresh) are rendered on demand through render.py --frames (exact t = i/fps)
into a cache dir (OUT/_frames[_X]/fNNNNN.jpg) on this machine.
Tiles are decoded on 4 threads (same PIL calls, same pixels); the sheets themselves are always tiled here.

Usage (system python3: PIL; rendering on demand needs playwright):
  python3 sheets.py [--proj PROJ | --web DIR] --start S --end E [options]

  --start S / --end E  time range in film seconds (end inclusive)
  --fps N              samples per second (default 6; use 30 to inspect every frame of a suspicious moment)
  --per N              tiles per sheet (default 12)      --cols N   columns (default 4)
  --tile WxH           tile size (default 480x270)
  --frames DIR         where full-render frames live (default WEB/frames)
  --film X             render only film_X.js (+ captions) for the sheet (always renders fresh)
  --fresh              ignore existing frames, render the sampled times now (after editing a scene)
  --workers N          render workers for missing frames (default 4; one headless Chromium each)
  --cloud              not in this repo: prints where cloud rendering lives and exits 2
  --out DIR            where sheets go (default PROJ/out/sheets)
  --no-render          only use existing frames; missing ones become grey tiles

Prints one line per sheet: its path and time range.
"""
import argparse
import concurrent.futures as cf
import json
import os
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
SKILL = os.path.dirname(os.path.dirname(HERE))
CLOUD_MSG = 'cloud rendering lives in the separate renderer repo; see reference/08-render-qa-delivery.md'


def find_web(a):
    if a.web:
        return os.path.abspath(os.path.expanduser(a.web))
    if not a.proj and os.path.exists('index.html') and os.path.exists('engine.js'):
        return os.path.abspath('.')
    proj = os.path.abspath(os.path.expanduser(a.proj or os.environ.get('FILM_PROJ') or '.'))
    return os.path.join(proj, 'web')


def font(web, size):
    for p in [os.path.join(web, 'assets/fonts/JetBrainsMono-var.ttf'), os.path.join(SKILL, 'assets/fonts/JetBrainsMono-var.ttf')]:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def label_at(TL, t):
    sec = next((s['id'] for s in TL.get('sections', []) if s['start'] <= t < s['end']), '')
    ln = None
    for l in TL.get('lines', []):
        if l['start'] - .05 <= t <= l['end'] + .05:
            ln = l
    if not ln:
        return sec, ''
    ws = ln['words']
    k = max([i for i, w in enumerate(ws) if w['t'] <= t] or [-1])
    parts = [('[' + w['w'] + ']' if i == k else w['w']) for i, w in enumerate(ws)]
    # keep the current word visible: a window of words around it
    lo = max(0, k - 4)
    txt = ' '.join(parts[lo:lo + 9])
    return sec, f"{ln['id']}: {'… ' if lo else ''}{txt}{' …' if lo + 9 < len(parts) else ''}"


def render_cmd(a, web, need, cache):
    """the render.py call for missing frames."""
    cmd = [sys.executable, os.path.join(HERE, 'render.py'), '--web', web, '--frames', ','.join(str(i) for i in need), '--out', cache,
           '--workers', str(a.workers)]
    if a.film:
        cmd += ['--film', a.film]
    return cmd


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--proj', default='')
    ap.add_argument('--web', default='')
    ap.add_argument('--start', type=float, required=True)
    ap.add_argument('--end', type=float, required=True)
    ap.add_argument('--fps', type=float, default=6)
    ap.add_argument('--per', type=int, default=12)
    ap.add_argument('--cols', type=int, default=4)
    ap.add_argument('--tile', default='480x270')
    ap.add_argument('--frames', default='')
    ap.add_argument('--film', default='')
    ap.add_argument('--fresh', action='store_true')
    ap.add_argument('--workers', type=int, default=4)
    ap.add_argument('--out', default='')
    ap.add_argument('--no-render', action='store_true')
    ap.add_argument('--cloud', action='store_true', help=argparse.SUPPRESS)
    ap.add_argument('--local', action='store_true', help=argparse.SUPPRESS)   # accepted for old command lines: local is the only backend
    a = ap.parse_args(argv)
    if a.cloud:
        print(CLOUD_MSG, file=sys.stderr)
        sys.exit(2)

    web = find_web(a)
    proj = os.path.dirname(web)
    pj = json.load(open(os.path.join(proj, 'project.json'))) if os.path.exists(os.path.join(proj, 'project.json')) else {}
    pfps = int(pj.get('fps', 30))
    tw, th = [int(x) for x in a.tile.lower().split('x')]
    frames_dir = os.path.abspath(os.path.expanduser(a.frames)) if a.frames else os.path.join(web, 'frames')
    out = os.path.abspath(os.path.expanduser(a.out)) if a.out else os.path.join(proj, 'out', 'sheets')
    os.makedirs(out, exist_ok=True)
    tlp = os.path.join(web, 'timeline.json')
    TL = json.load(open(tlp)) if os.path.exists(tlp) else {}

    # sample times, snapped to real frame times so sheets and full renders agree pixel for pixel
    idxs, t = [], a.start
    step = 1.0 / a.fps
    last = int(TL['duration'] * pfps) - 1 if TL.get('duration') else 10 ** 9   # the last frame render.py makes
    while t <= a.end + 1e-6:
        i = min(int(round(t * pfps)), last)
        if not idxs or idxs[-1] != i:
            idxs.append(i)
        t += step
    cache = os.path.join(out, '_frames' + (('_' + a.film) if a.film else ''))
    src = {}
    need = []
    for i in idxs:
        f = os.path.join(frames_dir, f'f{i:05d}.jpg')
        if not a.film and not a.fresh and os.path.exists(f):
            src[i] = f
        else:
            need.append(i)
    if need and not a.no_render:
        r = subprocess.run(render_cmd(a, web, need, cache), capture_output=True, text=True)
        errs = [l for l in r.stdout.splitlines() if 'ERR' in l or l.startswith(('  ', 'WARN', 'note'))]
        if errs:
            print('\n'.join(errs))
        if r.returncode:
            print(r.stdout[-2000:], r.stderr[-2000:])
    for i in need:
        f = os.path.join(cache, f'f{i:05d}.jpg')
        if os.path.exists(f):
            src[i] = f

    f1, f2, f3 = font(web, 17), font(web, 15), font(web, 22)
    LB = 50
    groups = [idxs[k:k + a.per] for k in range(0, len(idxs), a.per)]
    if len(groups) > 1 and len(groups[-1]) < a.cols:      # a short tail joins the previous sheet as one more row
        tail = groups.pop()
        groups[-1] = groups[-1] + tail

    def tile(i):                             # decode + resize one tile (the 4-thread pool keeps PIL's exact calls)
        if i in src:
            return Image.open(src[i]).convert('RGB').resize((tw, th), Image.LANCZOS)
        return Image.new('RGB', (tw, th), (90, 90, 90))
    pool = cf.ThreadPoolExecutor(4)
    for grp in groups:
        tiles = list(pool.map(tile, grp))
        rows = (len(grp) + a.cols - 1) // a.cols
        HD = 40
        sheet = Image.new('RGB', (a.cols * tw + (a.cols + 1) * 6, HD + rows * (th + LB + 6) + 6), (24, 24, 27))
        d = ImageDraw.Draw(sheet)
        t0, t1 = grp[0] / pfps, grp[-1] / pfps
        d.text((10, 9), f'{os.path.basename(proj)}  {t0:.2f}s → {t1:.2f}s  ·  {a.fps:g} fps  ·  {len(grp)} frames' + (f'  ·  film {a.film}' if a.film else ''), fill=(240, 240, 240), font=f3)
        for j, i in enumerate(grp):
            x = 6 + (j % a.cols) * (tw + 6)
            y = HD + (j // a.cols) * (th + LB + 6)
            sheet.paste(tiles[j], (x, y))
            tt = i / pfps
            sec, ln = label_at(TL, tt) if TL else ('', '')
            d.rectangle([x, y + th, x + tw - 1, y + th + LB - 1], fill=(250, 248, 244))
            d.text((x + 8, y + th + 4), f'{tt:7.2f}s  f{i:05d}  {sec}', fill=(20, 20, 23), font=f1)
            while ln and d.textlength(ln, font=f2) > tw - 14:          # fit the label to the tile
                ln = ln[:-2] + '…'
            d.text((x + 8, y + th + 27), ln, fill=(255, 91, 46) if ln else (120, 120, 120), font=f2)
        p = os.path.join(out, f'sheet_{t0:07.2f}-{t1:07.2f}' + (f'_{a.film}' if a.film else '') + '.jpg')
        sheet.save(p, quality=88)
        print(p, f'{t0:.2f}-{t1:.2f}')
    pool.shutdown()


if __name__ == '__main__':
    main()
