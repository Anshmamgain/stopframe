#!/usr/bin/env python3
"""harness.py · render ONE software-UI component in isolation at chosen local times (build/check a component
before any scene uses it). Uses WEB/harness.html: the component centred on the paper at its native size.

Usage (system python3 with playwright):
  python3 harness.py --comp UI_ChatDesk --file chat --size 1500x860 --times 0.3,1.7,2.4,5.2 [options]

  --comp NAME     component function, e.g. UI_ChatDesk
  --file F[,G]    component file(s) in WEB/components/ (with or without .js)
  --size WxH      host size = the component's native size (components/README.md), default 1600x900
  --times LIST    local times lt (seconds) to render
  --opts JSON     component opts, e.g. '{"mode":"agent"}'
  --proj/--web    project (default $FILM_PROJ or cwd) / web dir
  --out DIR       output dir (default PROJ/out/harness) -> <UI_Name>_<lt>.png
  --cloud         not in this repo: prints where cloud rendering lives and exits 2
Prints JS errors. Look at every PNG: cues must land at the times the header comment of the component states.
"""
import argparse
import asyncio
import json
import os
import sys
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
CLOUD_MSG = 'cloud rendering lives in the separate renderer repo; see reference/08-render-qa-delivery.md'


def find_web(a):
    if a.web:
        return os.path.abspath(os.path.expanduser(a.web))
    if not a.proj and os.path.exists('harness.html') and os.path.exists('engine.js'):
        return os.path.abspath('.')
    proj = os.path.abspath(os.path.expanduser(a.proj or os.environ.get('FILM_PROJ') or '.'))
    return os.path.join(proj, 'web')


def items_for(a):
    """[(png name, lt)] in the order given (harness.py names: <Comp>_<lt:06.2f>.png)."""
    return [(f'{a.comp}_{float(t):06.2f}.png', float(t)) for t in a.times.split(',') if t.strip()]


async def render_local(a, url, out, items):
    from playwright.async_api import async_playwright
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=['--allow-file-access-from-files', '--disable-web-security', '--force-color-profile=srgb'])
        pg = await b.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1)
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto(url)
        await pg.wait_for_function('window.READY===true', timeout=60000)
        for name, t in items:
            await pg.evaluate(f'renderAt({t})')
            p = os.path.join(out, name)
            await pg.screenshot(path=p)
            print(p)
        await b.close()
    return errs


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--comp', required=True)
    ap.add_argument('--file', required=True)
    ap.add_argument('--size', default='1600x900')
    ap.add_argument('--times', required=True)
    ap.add_argument('--opts', default='{}')
    ap.add_argument('--proj', default='')
    ap.add_argument('--web', default='')
    ap.add_argument('--out', default='')
    ap.add_argument('--cloud', action='store_true', help=argparse.SUPPRESS)
    ap.add_argument('--local', action='store_true', help=argparse.SUPPRESS)   # accepted for old command lines: local is the only backend
    a = ap.parse_args(argv)
    if a.cloud:
        print(CLOUD_MSG, file=sys.stderr)
        sys.exit(2)
    return a


def main(argv=None):
    a = parse_args(argv)
    web = find_web(a)
    w, h = a.size.lower().split('x')
    json.loads(a.opts)
    out = os.path.abspath(os.path.expanduser(a.out)) if a.out else os.path.join(os.path.dirname(web), 'out', 'harness')
    os.makedirs(out, exist_ok=True)
    query = {'f': a.file, 'c': a.comp, 'w': w, 'h': h, 'o': a.opts}
    url = 'file://' + os.path.join(web, 'harness.html') + '?' + urllib.parse.urlencode(query)
    items = items_for(a)
    errs = asyncio.run(render_local(a, url, out, items))
    print('JS errors:', errs[:8] if errs else 'none')
    return 0


if __name__ == '__main__':
    sys.exit(main())
