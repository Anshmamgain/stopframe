#!/usr/bin/env python3
"""textscan.py · list the text that is actually ON SCREEN over the film and flag strings that must not be there.

Why: the components and film_example.js ship dressed with the template's DEMO data (Acme Robotics, its customer Example
Foods Ltd, Dana K., GRP-G2, Q-1042, SO-2001, $164.80, $149.00). A component mounted in a real film shows that demo data
unless it was re-dressed, and patchText() at build time does not reach rows a component re-types every frame. Frame QA
and contact sheets do not catch this at thumbnail size.
Rule: one data set across all screens, facts only, private numbers only to the decision-maker.

It loads PROJ/web/index.html like render.py, calls renderAt(t) every --step s, and collects every text node whose
element is really visible (display, visibility and opacity checked up the tree, captions included). Then it prints
every denylisted string with the times it is on screen and one line of context. Exit 1 when anything is flagged.

Usage (system python3 with playwright):
  python3 textscan.py [--proj PROJ | --web DIR] [options]

  --start S / --end E  time range (default the whole film, TL.duration)
  --step X             sample spacing in seconds (default 0.5)
  --film X             only film_X.js (+ captions), like render.py --film
  --deny "a,b,c"       extra strings to flag (e.g. a private number, a competitor's name, a vendor brand)
  --allow "a,b"        drop these from the default demo list (e.g. a film that really is about a company called Acme)
  --no-default         do not use the default demo list at all (only --deny)
  --dump FILE          write every sample's visible text as JSON [{t, text}] (grep it for anything else)

Default denylist (the template's demo data set): Acme, Example Foods, Dana K, GRP-G2, Q-1042, SO-2001, D-301,
$164.80, $149.00, $152.00, Warehouse A. Names match as whole words.
"""
import argparse
import asyncio
import json
import os
import re
import sys

from playwright.async_api import async_playwright

DEFAULT_DENY = ['Acme', 'Example Foods', 'Dana K', 'GRP-G2', 'Q-1042', 'SO-2001', 'D-301', '$164.80', '$149.00', '$152.00',
                'Warehouse A']

# visible text: every text node under #frame whose element (and ancestors) are displayed, visible and not transparent
JS_TEXT = r"""() => {
  const out = [];
  const tw = document.createTreeWalker(document.getElementById('frame'), NodeFilter.SHOW_TEXT);
  const seen = new Map();
  const vis = el => {
    if (seen.has(el)) return seen.get(el);
    let v = true;
    if (el.checkVisibility) v = el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    else { const cs = getComputedStyle(el); v = cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > .02; }
    if (v) { const cs = getComputedStyle(el); if (+cs.opacity <= .02) v = false; }
    if (v && el.parentElement && el.parentElement.id !== 'frame') v = vis(el.parentElement);
    seen.set(el, v); return v;
  };
  while (tw.nextNode()) {
    const n = tw.currentNode, s = n.nodeValue.replace(/\s+/g, ' ').trim();
    if (!s || !n.parentElement) continue;
    if (n.parentElement.closest('script,style')) continue;
    if (vis(n.parentElement)) out.push(s);
  }
  return out.join(' | ');
}"""


def find_web(a):
    if a.web:
        return os.path.abspath(os.path.expanduser(a.web))
    proj = os.path.abspath(os.path.expanduser(a.proj or os.environ.get('FILM_PROJ') or '.'))
    return os.path.join(proj, 'web')


def pattern(s):
    e = re.escape(s)
    return re.compile((r'(?<![A-Za-z0-9])' if s[:1].isalnum() else '') + e + (r'(?![A-Za-z0-9])' if s[-1:].isalnum() else ''))


async def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--proj', default=''); ap.add_argument('--web', default='')
    ap.add_argument('--start', type=float, default=0); ap.add_argument('--end', type=float, default=-1)
    ap.add_argument('--step', type=float, default=.5); ap.add_argument('--film', default='')
    ap.add_argument('--deny', default=''); ap.add_argument('--allow', default='')
    ap.add_argument('--no-default', action='store_true'); ap.add_argument('--dump', default='')
    a = ap.parse_args()
    web = find_web(a)
    if not os.path.exists(os.path.join(web, 'index.html')):
        sys.exit(f'no index.html in {web} (pass --proj or --web)')
    allow = {x.strip() for x in a.allow.split(',') if x.strip()}
    deny = ([] if a.no_default else [d for d in DEFAULT_DENY if d not in allow]) + [x.strip() for x in a.deny.split(',') if x.strip()]
    pats = [(d, pattern(d)) for d in deny]
    url = 'file://' + os.path.join(web, 'index.html') + (('?film=' + a.film) if a.film else '')
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=['--allow-file-access-from-files', '--disable-web-security', '--force-color-profile=srgb'])
        pg = await b.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1)
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(url)
        await pg.wait_for_function('window.READY===true', timeout=120000)
        dur = await pg.evaluate('TL.duration')
        end = dur if a.end < 0 else min(a.end, dur)
        n = int(max(0, end - a.start) / a.step) + 1
        times = [round(a.start + i * a.step, 3) for i in range(n)]
        samples, hits = [], {}
        for t in times:
            await pg.evaluate('t=>renderAt(t)', t)
            txt = await pg.evaluate(JS_TEXT)
            samples.append({'t': t, 'text': txt})
            for d, p in pats:
                m = p.search(txt)
                if m:
                    h = hits.setdefault(d, {'times': [], 'ctx': ''})
                    h['times'].append(t)
                    if not h['ctx']:
                        h['ctx'] = txt[max(0, m.start() - 60):m.end() + 60]
        await b.close()
    if a.dump:
        json.dump(samples, open(a.dump, 'w'), indent=1)
        print('visible text ->', a.dump)
    if errs:
        print('JS ERRORS:', sorted(set(errs))[:5])
    print(f'scanned {len(times)} samples, {a.start:.1f}-{end:.1f} s every {a.step} s, {len(deny)} strings')
    if not hits:
        print('clean: none of the denylisted strings is on screen')
        return 0
    for d, h in sorted(hits.items(), key=lambda kv: kv[1]['times'][0]):
        ts = h['times']
        spans, s0, prev = [], ts[0], ts[0]
        for t in ts[1:] + [None]:
            if t is None or t - prev > a.step * 1.5:
                spans.append(f'{s0:.1f}-{prev:.1f}' if prev > s0 else f'{s0:.1f}'); s0 = t
            prev = t if t is not None else prev
        print(f'ON SCREEN  {d!r:16} at {", ".join(spans)} s   ...{h["ctx"]}...')
    print(f'{len(hits)} flagged string(s): re-dress the component / scene that shows them (FILM-BRIEF.md section 3.7)')
    return 1


if __name__ == '__main__':
    sys.exit(asyncio.run(main()))
