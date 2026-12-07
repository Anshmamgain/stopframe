#!/usr/bin/env python3
"""capture.py · screenshot the web pages a film shows (desktop + mobile, viewport + full page, optional scroll strips)
into PROJ/sources/shots/, on this machine, behind an SSRF guard.

  python3 $SKILL/scripts/sources/capture.py --proj PROJ --url new_home=https://... [--url key=URL ...] [--pages pages.json]
      [--devices desk,mob] [--no-full] [--no-fold] [--strips] [--strip-step 1.0] [--max-strips 30] [--no-text]
      [--mobile-emulation] [--dsf N] [--wait 2.5] [--timeout 45] [--budget 120] [--out DIR] [--allow-private] [--dry-run]

  --url key=URL      a page to capture; key = ^[a-z0-9_]{1,40}$ (file prefix). Repeat it, or --pages FILE with
                     {"key": "url", ...} or [{"key": .., "url": .., "devices": ["desk"]}, ...]
  --devices LIST     device tags (default desk,mob: 1920x1080 and 390x844, dsf 1, desktop UA);
                     a custom one as tag=WxH[@dsf], e.g. tab=820x1180@2. The FIRST device also saves the page text + meta.
  --strips           real scroll screenshots every --strip-step viewports (default 1.0, max --max-strips 30, cap 40):
                     sticky headers and scroll-triggered states as a viewer sees them
  --mobile-emulation narrow devices (< 768 px) get iPhone emulation (UA + touch + isMobile) instead of a desktop UA
  --wait S           settle after load (default 2.5)   --timeout S  navigation timeout (45, cap 60)   --budget S  per capture (120, cap 240)
  --allow-private    allow LAN / localhost / private addresses (a dev site on this machine)
  --dry-run          print the plan; captures nothing
  --cloud            not in this repo: prints where cloud rendering lives and exits 2

Captures run one at a time (one headless Chromium), so a small machine stays responsive.
Writes into --out (default PROJ/sources/shots/), a fixed set of names + strips + a manifest:
  <key>_<tag>_fold.png  <key>_<tag>_full.png  <key>_<tag>_strip<NN>.png  <key>_text.txt (first device)
  <key>_meta.json   page fields (bg, color, font, title, colors, images, fonts, height, url) + requested_url, key,
                    captured_at, backend, devices: {<tag>: {viewport, dsf, mobile, final_url, status, height, files:
                    {name: {bytes, sha256, w, h}}, truncated, blocked, bytes_in, nav_warn, t}}, text_file
  shots.json        manifest merged across runs: {"version": 1, "pages": {key: {url, captured_at, backend, files, meta}},
                    "runs": [{at, backend, pages}]}
An existing file is moved aside to <name>.prev-<ts>.<ext> (never deleted). Prints one line per (page, device).

Security (netguard.py): only http/https on ports 80/443; localhost, private, link-local, metadata (169.254.169.254)
and CGNAT addresses are refused here AND inside the capture (which pins every connection to a vetted public IP, so DNS
rebinding cannot swap one in).
"""
import argparse
import json
import os
import re
import shutil
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import capture_cfg as config  # noqa: E402  (stdlib only)
import netguard  # noqa: E402  (stdlib only)

KEY_RE = r'^[a-z0-9_]{1,40}$'
TAG_RE = r'^[a-z0-9]{1,12}$'
META_FIELDS = ('bg', 'color', 'font', 'title', 'colors', 'images', 'fonts', 'height', 'url')
CLOUD_MSG = 'cloud rendering lives in the separate renderer repo; see reference/08-render-qa-delivery.md'
CAPTURE_OPTS = ('wait_s', 'lazy_scroll', 'nav_timeout_s', 'budget_s', 'max_bytes', 'max_full_px')


def log(*a):
    print(*a, flush=True)


def capture_names(key, tag, shots, first):
    """the files one (page, device) capture writes: fold, full, strips, and the page text on the first device only."""
    out = []
    if shots.get('fold'):
        out.append(f'{key}_{tag}_fold.png')
    if shots.get('full'):
        out.append(f'{key}_{tag}_full.png')
    st = shots.get('strips')
    if st:
        out += [f'{key}_{tag}_strip{k:02d}.png' for k in range(int(st.get('max', 30)))]
    if first and shots.get('text'):
        out.append(f'{key}_text.txt')
    return out


def capture_events(pages, opts):
    """pages = [(key, url, [device dicts])]. -> [(event, names)] in page order, devices in order (first = text/meta)."""
    shots = {'fold': bool(opts.get('fold', True)), 'full': bool(opts.get('full', True)),
             'strips': opts.get('strips') or None, 'text': bool(opts.get('text', True))}
    out = []
    for key, url, devs in pages:
        for di, dev in enumerate(devs):
            first = di == 0
            sh = dict(shots, text=shots['text'] and first, meta=first)
            names = capture_names(key, dev['tag'], sh, first)
            ev = {'op': 'capture', 'job': 'local', 'key': key, 'url': url, 'device': dict(dev), 'shots': sh}
            ev.update({k: opts[k] for k in CAPTURE_OPTS if opts.get(k) is not None})
            out.append((ev, names))
    return out


# ---------------------------------------------------------------------------------------------------------------- inputs
def parse_pages(urls, pages_file=None):
    """--url key=URL ... + --pages FILE -> [(key, url, [tags] | None)] in order; keys validated and unique."""
    out = []
    for spec in urls or []:
        if '=' not in spec:
            raise SystemExit(f'--url {spec!r}: use key=URL (key = ^[a-z0-9_]{{1,40}}$)')
        k, u = spec.split('=', 1)
        out.append((k.strip(), u.strip(), None))
    if pages_file:
        d = json.load(open(os.path.expanduser(pages_file)))
        if isinstance(d, dict):
            out += [(k, u, None) for k, u in d.items()]
        else:
            out += [(e['key'], e['url'], e.get('devices')) for e in d]
    seen = set()
    for k, u, _ in out:
        if not re.match(KEY_RE, k):
            raise SystemExit(f'page key {k!r} must match {KEY_RE} (it becomes the file prefix), e.g. '
                             f'{re.sub(r"[^a-z0-9_]+", "_", k.lower()).strip("_")[:40] or "page"}')
        if k in seen:
            raise SystemExit(f'page key {k!r} given twice')
        seen.add(k)
    if not out:
        raise SystemExit('nothing to capture: pass --url key=URL or --pages FILE')
    return out


def parse_devices(spec, dsf=0, mobile_emulation=False):
    """'desk,mob,tab=820x1180@2' -> [{'tag','width','height','dsf','mobile'}] (capture_cfg.DEVICES for known tags)."""
    out = []
    for part in [p.strip() for p in spec.split(',') if p.strip()]:
        if '=' in part:
            tag, size = part.split('=', 1)
            m = re.fullmatch(r'(\d+)x(\d+)(?:@(\d))?', size.strip().lower())
            if not m:
                raise SystemExit(f'--devices {part!r}: use tag=WxH or tag=WxH@dsf')
            d = {'width': int(m.group(1)), 'height': int(m.group(2)), 'dsf': int(m.group(3) or 1), 'mobile': False}
        else:
            tag = part
            if tag not in config.DEVICES:
                raise SystemExit(f'unknown device {tag!r}; known: {", ".join(config.DEVICES)} (or tag=WxH[@dsf])')
            d = dict(config.DEVICES[tag])
        tag = tag.strip()
        if not re.match(TAG_RE, tag):
            raise SystemExit(f'device tag {tag!r} must match {TAG_RE}')
        if dsf:
            d['dsf'] = int(dsf)
        if mobile_emulation and d['width'] < 768:
            d['mobile'] = True
        out.append(dict(d, tag=tag))
    if not out:
        raise SystemExit('--devices: at least one device')
    return out


def page_jobs(pages, devices):
    """[(key, url, [device dicts])]: a page's own "devices" list (pages.json) picks from --devices, in --devices order."""
    by_tag = {d['tag']: d for d in devices}
    out = []
    for k, u, tags in pages:
        if tags:
            miss = [t for t in tags if t not in by_tag]
            if miss:
                raise SystemExit(f'page {k}: devices {miss} not in --devices ({", ".join(by_tag)})')
            devs = [d for d in devices if d['tag'] in tags]
        else:
            devs = list(devices)
        out.append((k, u, devs))
    return out


def opts_from(a):
    lim = config.CAPTURE_LIMITS
    strips = {'step': float(a.strip_step), 'max': max(1, min(int(a.max_strips), lim['strips']))} if a.strips else None
    return {'fold': not a.no_fold, 'full': not a.no_full, 'strips': strips, 'text': not a.no_text, 'wait_s': a.wait,
            'lazy_scroll': True, 'nav_timeout_s': min(a.timeout, lim['nav_timeout_s']),
            'budget_s': min(a.budget, lim['budget_s'])}


def precheck(pages, allow_private=False):
    """check_url before any launch (webshot re-checks every request): -> (ok_pages, [(key, url, why)])."""
    ok, refused = [], []
    for k, u, devs in pages:
        good, why = netguard.check_url(u, allow_private=allow_private)
        (ok.append((k, u, devs)) if good else refused.append((k, u, why)))
    return ok, refused


# ---------------------------------------------------------------------------------------------------------------- outputs
def aside(path, ts):
    """x.png -> x.prev-<ts>.png (never delete)."""
    if not os.path.exists(path):
        return None
    root, ext = os.path.splitext(path)
    dest = f'{root}.prev-{ts}{ext}'
    os.rename(path, dest)
    return dest


def install(staged, out_dir, ts):
    """{name: staged path} -> out_dir/name, moving any existing file aside first. -> [installed names]"""
    got = []
    for name, src in sorted(staged.items()):
        if not src or not os.path.exists(src):
            continue
        dest = os.path.join(out_dir, name)
        aside(dest, ts)
        os.replace(src, dest)
        got.append(name)
    return got


def device_entry(dev, res, installed):
    return {'viewport': res.get('viewport') or {'width': dev['width'], 'height': dev['height']},
            'dsf': res.get('dsf', dev['dsf']), 'mobile': res.get('mobile', dev['mobile']), 'ok': bool(res.get('ok')),
            'error': None if res.get('ok') else res.get('error'), 'final_url': res.get('final_url'), 'status': res.get('status'),
            'height': res.get('height'), 'files': {n: v for n, v in (res.get('files') or {}).items() if n in installed},
            'truncated': res.get('truncated'), 'blocked': res.get('blocked') or [], 'bytes_in': res.get('bytes_in'),
            'nav_warn': res.get('nav_warn'), 't': res.get('t')}


def build_meta(key, url, rows, devices, backend, captured_at, installed):
    """<key>_meta.json: the page fields (first device's page meta) + where/when/how it was captured, per device."""
    meta = {f: None for f in META_FIELDS}
    first = next((r for r in rows if r.get('result', {}).get('meta')), None)
    if first:
        meta.update({f: first['result']['meta'].get(f) for f in META_FIELDS})
    text = f'{key}_text.txt'
    meta.update({'requested_url': url, 'key': key, 'captured_at': captured_at, 'backend': backend,
                 'devices': {r['tag']: device_entry(devices[r['tag']], r.get('result') or {}, installed) for r in rows},
                 'text_file': text if text in installed else None})
    return meta


def write_json(path, obj, ts=None):
    if ts:
        aside(path, ts)
    tmp = f'{path}.part'
    with open(tmp, 'w') as f:
        json.dump(obj, f, indent=1, default=str)
    os.replace(tmp, path)


def merge_manifest(out_dir, entries, run):
    """shots.json: pages merged by key (older keys kept), one run appended."""
    p = os.path.join(out_dir, 'shots.json')
    try:
        man = json.load(open(p))
    except Exception:  # noqa: BLE001
        man = {}
    man.setdefault('version', 1)
    man.setdefault('pages', {}).update(entries)
    man.setdefault('runs', []).append(run)
    write_json(p, man)
    return man


# ---------------------------------------------------------------------------------------------------------------- runs
def run_local(jobs, stage, opts, a):
    """sequential (one Chromium at a time keeps a small machine responsive), every capture behind the guard."""
    import webshot
    rows = []
    t0 = time.time()
    for ev, names in capture_events(jobs, opts):
        res = webshot.run_local(ev, stage, allow_private=a.allow_private)
        files = {n: os.path.join(stage, n) for n in res.get('files') or {} if os.path.exists(os.path.join(stage, n))}
        row = {'key': ev['key'], 'tag': ev['device']['tag'], 'ok': bool(res.get('ok')), 'result': res, 'files': files}
        if not res.get('ok'):
            row['error'] = res.get('error')
        rows.append(row)
    return rows, time.time() - t0


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--proj', default=os.environ.get('FILM_PROJ', ''))
    ap.add_argument('--url', action='append', default=[])
    ap.add_argument('--pages', default='')
    ap.add_argument('--devices', default='desk,mob')
    ap.add_argument('--no-full', action='store_true')
    ap.add_argument('--no-fold', action='store_true')
    ap.add_argument('--strips', action='store_true')
    ap.add_argument('--strip-step', type=float, default=1.0)
    ap.add_argument('--max-strips', type=int, default=30)
    ap.add_argument('--no-text', action='store_true')
    ap.add_argument('--mobile-emulation', action='store_true')
    ap.add_argument('--dsf', type=int, default=0, choices=(0, 1, 2, 3))
    ap.add_argument('--wait', type=float, default=config.CAPTURE_DEFAULTS['wait_s'])
    ap.add_argument('--timeout', type=float, default=config.CAPTURE_DEFAULTS['nav_timeout_s'])
    ap.add_argument('--budget', type=float, default=config.CAPTURE_DEFAULTS['budget_s'])
    ap.add_argument('--out', default='')
    ap.add_argument('--cloud', action='store_true', help=argparse.SUPPRESS)
    ap.add_argument('--local', action='store_true', help=argparse.SUPPRESS)   # accepted for old command lines: local is the only backend
    ap.add_argument('--allow-private', action='store_true')
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args(argv)
    if a.cloud:
        print(CLOUD_MSG, file=sys.stderr)
        sys.exit(2)
    if not a.proj and not a.out:
        ap.error('pass --proj PROJ (-> PROJ/sources/shots) or --out DIR')
    return a


def main(argv=None):
    a = parse_args(argv)
    proj = os.path.abspath(os.path.expanduser(a.proj)) if a.proj else ''
    out = os.path.abspath(os.path.expanduser(a.out)) if a.out else os.path.join(proj, 'sources', 'shots')
    devices = parse_devices(a.devices, a.dsf, a.mobile_emulation)
    jobs = page_jobs(parse_pages(a.url, a.pages), devices)
    opts = opts_from(a)
    if a.allow_private:
        log('WARN --allow-private: LAN / localhost / private addresses are reachable from this capture')
    jobs, refused = precheck(jobs, a.allow_private)
    for k, u, why in refused:
        log(f'REFUSED  {k:<16} {u}  ({why})')
    if not jobs:
        return 1
    if a.dry_run:
        for k, u, devs in jobs:
            for di, d in enumerate(devs):
                names = capture_names(k, d['tag'], dict(opts, text=opts['text'] and di == 0), di == 0)
                log(f'plan     {k:<16} {d["tag"]:<5} {d["width"]}x{d["height"]}@{d["dsf"]}{" mobile" if d["mobile"] else ""}  '
                    f'{u}  -> {len(names)} files')
        log('DRY RUN: nothing captured')
        return 0
    backend = 'local'
    os.makedirs(out, exist_ok=True)
    ts = time.strftime('%Y%m%d-%H%M%S')
    stage = os.path.join(out, f'.capture-{ts}-{os.getpid()}')          # same filesystem: install is a rename
    os.makedirs(stage)
    try:
        rows, local_s = run_local(jobs, stage, opts, a)
        captured_at = time.strftime('%Y-%m-%dT%H:%M:%S%z')
        installed = set()
        for r in rows:
            installed |= set(install(r['files'], out, ts))
        entries, failed = {}, 0
        devs_by_tag = {d['tag']: d for d in devices}
        for k, u, devs in jobs:
            krows = [r for r in rows if r['key'] == k]
            for r in krows:
                res = r.get('result') or {}
                if r['ok']:
                    log(f'  {k:<16} {r["tag"]:<5} ok   {res.get("status")}  {res.get("height")} px  {len(r["files"])} files  '
                        f'blocked {res.get("n_blocked", len(res.get("blocked") or []))}  {(res.get("t") or {}).get("total_s")} s  '
                        f'{res.get("final_url") or u}' + ('  (nav warn)' if res.get('nav_warn') else '')
                        + ('  (full page clipped)' if (res.get('truncated') or {}).get('full') else ''))
                else:
                    failed += 1
                    log(f'  {k:<16} {r["tag"]:<5} FAIL {str(r.get("error"))[:200]}' + (f'  ({len(r["files"])} files kept)' if r['files'] else ''))
            mine = sorted(n for n in installed if n.startswith(f'{k}_'))
            if not mine:
                continue
            meta = build_meta(k, u, krows, devs_by_tag, backend, captured_at, installed)
            write_json(os.path.join(out, f'{k}_meta.json'), meta, ts)
            entries[k] = {'url': u, 'captured_at': captured_at, 'backend': backend,
                          'files': mine + [f'{k}_meta.json'], 'meta': f'{k}_meta.json'}
        merge_manifest(out, entries, {'at': captured_at, 'backend': backend, 'pages': sorted(entries)})
        log(f'time     {len(rows)} capture{"s" if len(rows) != 1 else ""} on this machine, {local_s:.0f} s wall')
        log(f'done     {len(installed)} files -> {out}' + (f'  ({failed} failed)' if failed else '')
            + (f'  ({len(refused)} refused)' if refused else ''))
    finally:
        shutil.rmtree(stage, ignore_errors=True)                       # our own staging dir (everything good was moved out)
    return 1 if (failed or refused) else 0


if __name__ == '__main__':
    sys.exit(main())
