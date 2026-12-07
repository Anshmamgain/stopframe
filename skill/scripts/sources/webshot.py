"""webshot.py · screenshot ONE web page on ONE device for a film's sources (sources/shots/), behind the SSRF guard.

Procedure:
  goto(url, networkidle, nav_timeout_s; warn and continue on timeout) -> wait wait_s (2.5) -> lazy-scroll in 700 px steps,
  120 ms each (<= 100 steps) -> back to top, 800 ms -> full-page PNG (clipped to max_full_px device px) -> viewport PNG
  -> optional strips: real scroll screenshots at y = k * step * viewport_h (300 ms settle each) until the page end or
  `max`, so sticky headers and scroll-triggered states show as a viewer sees them -> innerText + the page meta JS (first
  device only). Files: <key>_<tag>_full.png, <key>_<tag>_fold.png, <key>_<tag>_strip<NN>.png, <key>_text.txt; meta comes
  back in the result (capture.py writes <key>_meta.json).
Guard (netguard.py): URL pre-check + resolve pre-check (clean 'blocked: <why>' before any launch) -> Chromium whose ONLY
way out is a GuardProxy pinning every connection to a vetted public IP -> context.route / route_web_socket re-check every
request, service workers blocked, downloads off, WebRTC removed, popups closed, dialogs dismissed, top-level navigation
must stay http(s). Host-resolver rules make any direct (non-proxied) lookup fail. Caps: nav <= 60 s, budget <= 240 s,
bytes <= 200 MB, full page <= 32,000 px, strips <= 40, text <= 2 MB.

  run_local(event, out_dir, allow_private=False)   capture.py: the guard (allow_private only from the CLI flag), files
                                                   written into out_dir
"""
import asyncio
import hashlib
import os
import re
import struct
import time
import urllib.parse

import capture_cfg as config
import netguard

# the page meta JS (bg, color, font, title, top colours, first 80 images, first 6 font stacks)
META_JS = """() => { const cs=getComputedStyle(document.body); const out={bg:cs.backgroundColor,color:cs.color,font:cs.fontFamily,title:document.title};
          const cols={}; document.querySelectorAll('a,button,h1,h2,section,header,div').forEach((e,i)=>{ if(i>4000) return; const s=getComputedStyle(e); [s.backgroundColor,s.color].forEach(c=>{cols[c]=(cols[c]||0)+1})});
          out.colors=Object.entries(cols).sort((a,b)=>b[1]-a[1]).slice(0,14); const imgs=[...document.images].map(i=>({src:i.currentSrc||i.src,alt:i.alt,w:i.naturalWidth,h:i.naturalHeight})); out.images=imgs.slice(0,80);
          out.fonts=[...new Set([...document.querySelectorAll('h1,h2,p,a')].slice(0,200).map(e=>getComputedStyle(e).fontFamily))].slice(0,6); return out; }"""
HEIGHT_JS = '() => Math.max(document.body ? document.body.scrollHeight : 0, document.documentElement.scrollHeight)'
SCROLL_JS = 'y => window.scrollTo({top: y, behavior: "instant"})'
TEXT_JS = 'n => (document.body ? document.body.innerText : "").slice(0, n)'
NO_RTC_JS = """(() => { for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel', 'RTCSessionDescription',
  'RTCIceCandidate', 'WebTransport']) {
  try { Object.defineProperty(window, k, {value: undefined, writable: false, configurable: false}); } catch (e) {} } })();"""
# defence in depth: every hostname lookup Chromium would do ITSELF fails; proxied requests never resolve locally
HOST_RULES = '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'
# memory guards (sized for a ~3 GB budget): a viewport shot <= 36 Mpx (3840x2160 at dsf 2), a full page <= 64 Mpx (a long
# desktop landing page of 1920 x 23,701 = 45 Mpx is a 12 MB PNG). dsf drops until a viewport fits; the full page is clipped
# like max_full_px.
MAX_SHOT_PX = 36_000_000
MAX_FULL_AREA_PX = 64_000_000
KEY_RE = r'[a-z0-9_]{1,40}'
TAG_RE = r'[a-z0-9]{1,12}'
LOCAL_RESOURCE = 'Not allowed to load local resource:'


class Deadline(RuntimeError):
    pass


def png_size(data):
    """(w, h) from the PNG IHDR chunk, (None, None) for anything else. Stdlib only."""
    if len(data) < 24 or data[:8] != b'\x89PNG\r\n\x1a\n' or data[12:16] != b'IHDR':
        return None, None
    return struct.unpack('>II', data[16:24])


# ---------------------------------------------------------------------------------------------------------------- writers
class DirWriter:
    """local output: <out_dir>/<name> written atomically (.part + os.replace)."""

    def __init__(self, out_dir):
        self.out = os.path.abspath(os.path.expanduser(out_dir))
        os.makedirs(self.out, exist_ok=True)

    def wants(self, name):
        return True

    def write(self, name, data, content_type=None):
        if not re.fullmatch(config.NAME_RE, name):
            raise ValueError(f'bad output name {name!r}')
        p = os.path.join(self.out, name)
        with open(p + '.part', 'wb') as f:
            f.write(data)
        os.replace(p + '.part', p)


# ---------------------------------------------------------------------------------------------------------------- event
def _num(v, lo, hi, default, cast=float):
    try:
        v = cast(v)
    except (TypeError, ValueError):
        v = cast(default)
    if v != v:                                                          # NaN
        v = cast(default)
    return max(lo, min(hi, v))


def normalize(event, deadline=None):
    """clamp every knob to config.CAPTURE_LIMITS (never trusted from the event). Raises ValueError for bad key/tag/url."""
    L, D = config.CAPTURE_LIMITS, config.CAPTURE_DEFAULTS
    key = event.get('key')
    if not isinstance(key, str) or not re.fullmatch(KEY_RE, key):
        raise ValueError(f'key must match ^{KEY_RE}$, got {key!r}')
    dev = event.get('device') or dict(config.DEVICES['desk'], tag='desk')
    tag = dev.get('tag', 'desk')
    if not isinstance(tag, str) or not re.fullmatch(TAG_RE, tag):
        raise ValueError(f'device tag must match ^{TAG_RE}$, got {tag!r}')
    url = event.get('url')
    if not isinstance(url, str) or not url:
        raise ValueError('no url')
    shots = event.get('shots') or {'fold': True, 'full': True}
    st = shots.get('strips')
    strips = None
    if st:
        st = st if isinstance(st, dict) else {}
        strips = {'step': _num(st.get('step', 1.0), 0.25, 4.0, 1.0), 'max': int(_num(st.get('max', 30), 1, L['strips'], 30, int))}
    budget = _num(event.get('budget_s', D['budget_s']), 5, L['budget_s'], D['budget_s'])
    w, h = int(_num(dev.get('width', 1920), 240, 3840, 1920, int)), int(_num(dev.get('height', 1080), 240, 2160, 1080, int))
    dsf = int(round(_num(dev.get('dsf', 1), 1, 3, 1)))
    while dsf > 1 and w * h * dsf * dsf > MAX_SHOT_PX:
        dsf -= 1
    if deadline is not None:
        budget = min(budget, deadline - time.time() - 20)
    return {'key': key, 'tag': tag, 'url': url.strip(),
            'w': w, 'h': h, 'dsf': dsf, 'mobile': dev.get('mobile') is True,
            'fold': bool(shots.get('fold', True)), 'full': bool(shots.get('full', True)), 'strips': strips,
            'text': bool(shots.get('text')), 'meta': bool(shots.get('meta')),
            'wait_s': _num(event.get('wait_s', D['wait_s']), 0, L['wait_s'], D['wait_s']),
            'lazy_scroll': event.get('lazy_scroll', D['lazy_scroll']) is not False,
            'nav_timeout_s': _num(event.get('nav_timeout_s', D['nav_timeout_s']), 1, L['nav_timeout_s'], D['nav_timeout_s']),
            'budget_s': budget,
            'max_bytes': int(_num(event.get('max_bytes', D['max_bytes']), 1_000_000, L['max_bytes'], D['max_bytes'], int)),
            'max_full_px': int(_num(event.get('max_full_px', D['max_full_px']), 1000, L['max_full_px'], D['max_full_px'], int))}


def _fail(p_or_event, error, **kw):
    r = {'ok': False, 'error': error, 'key': p_or_event.get('key'), 'requested_url': p_or_event.get('url'), 'files': {},
         'blocked': [], 'bytes_in': 0, 'requests': 0}
    r.update(kw)
    return r


# ---------------------------------------------------------------------------------------------------------------- capture
async def capture(event, writer, guard=None, deadline=None, sandbox_flags=None):
    """the procedure in the module docstring. -> result dict; never raises for page/guard problems."""
    t0 = time.time()
    try:
        p = normalize(event, deadline)
    except (ValueError, TypeError) as e:
        return _fail(event, f'bad event: {e}')
    if p['budget_s'] < 5:
        return _fail(p, 'deadline', tag=p['tag'])
    guard = guard or netguard.Guard(max_bytes=p['max_bytes'])
    ok, why = guard.check_url(p['url'])
    if not ok:
        return _fail(p, f'blocked: {why}', tag=p['tag'])
    u = urllib.parse.urlsplit(p['url'])
    loop = asyncio.get_running_loop()
    try:                                                                # resolve pre-check: clean refusal before any launch
        await loop.run_in_executor(None, guard.resolve, u.hostname, u.port or (443 if u.scheme.lower() == 'https' else 80))
    except netguard.Blocked as e:
        return _fail(p, f'dns: {e.detail}' if e.why == 'dns' else f'blocked: {e.why}', tag=p['tag'])
    proxy = netguard.GuardProxy(guard)
    await proxy.start()
    st = {'files': {}, 'warnings': [], 'uploads': [], 'up_s': 0.0, 't': {}, 'truncated_full': False}
    try:
        res = await asyncio.wait_for(_shoot(p, writer, guard, proxy, sandbox_flags, st, t0), p['budget_s'] + 30)
    except (Deadline, asyncio.TimeoutError) as e:
        res = {'ok': False, 'error': f'deadline: {e}' if str(e) else 'deadline'}
    except Exception as e:
        res = {'ok': False, 'error': f'{type(e).__name__}: {e}'[:1500]}
    finally:
        await proxy.stop()
    for name, f in st['uploads']:                                       # files already shot still land on a deadline
        try:
            await f
        except Exception as e:
            st['files'].pop(name, None)                                 # 'files' = what really landed
            st['warnings'].append(f'write {name} failed: {type(e).__name__}: {e}'[:300])
            res['ok'] = False
            res.setdefault('error', f'write {name} failed: {e}'[:500])
    st['t']['total_s'] = round(time.time() - t0, 2)
    st['t']['upload_s'] = round(st['up_s'], 2)
    out = {'ok': False, 'key': p['key'], 'tag': p['tag'], 'requested_url': p['url'], 'final_url': None, 'status': None,
           'title': None, 'height': None, 'files': st['files'], 'meta': None,
           'truncated': {'full': st['truncated_full'], 'bytes': proxy.over}, 'blocked': proxy.blocked, 'n_blocked': proxy.n_blocked,
           'bytes_in': proxy.bytes_in, 'requests': proxy.requests, 'nav_warn': None, 't': st['t'],
           'viewport': {'width': p['w'], 'height': p['h']}, 'dsf': p['dsf'], 'mobile': p['mobile']}
    out.update(res)
    if st['warnings']:
        out['warnings'] = st['warnings'][:20]
    return out


async def _shoot(p, writer, guard, proxy, sandbox_flags, st, t0):
    from playwright.async_api import TimeoutError as PWTimeout
    from playwright.async_api import async_playwright
    loop = asyncio.get_running_loop()
    end = t0 + p['budget_s']
    T = st['t']

    def left():
        return end - time.time()

    async def step(coro, what, need=1.0):
        if left() < need:
            coro.close()
            raise Deadline(f'budget {p["budget_s"]:.0f}s exhausted before {what}')
        try:
            return await asyncio.wait_for(coro, left())
        except asyncio.TimeoutError:
            raise Deadline(f'budget {p["budget_s"]:.0f}s exhausted during {what}')

    def emit(name, data):
        if not writer.wants(name):
            st['warnings'].append(f'{name}: not wanted by the writer, skipped')
            return
        ct = config.content_type(name)
        w, h = png_size(data) if name.endswith('.png') else (None, None)
        st['files'][name] = {'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest(), 'w': w, 'h': h}

        def save():
            a = time.time()
            try:
                writer.write(name, data, ct)
            finally:
                st['up_s'] += time.time() - a
        st['uploads'].append((name, loop.run_in_executor(None, save)))

    async def on_route(route, request):
        try:
            u = request.url
            if u.split(':', 1)[0].lower() in ('data', 'blob', 'about'):
                return await route.continue_()
            ok, why = guard.check_url(u)
            if not ok:
                proxy.note(u, why)
                return await route.abort('blockedbyclient')
            await route.continue_()
        except Exception:
            pass

    async def on_ws(ws):
        try:
            ok, why = guard.check_url(ws.url)
            if not ok:
                proxy.note(ws.url, why)
                await ws.close(code=1008, reason='blocked')
            else:
                ws.connect_to_server()
        except Exception:
            pass

    def on_console(m):
        txt = m.text or ''
        if txt.startswith(LOCAL_RESOURCE):                          # Chromium refuses file: from an http origin itself
            proxy.note(txt[len(LOCAL_RESOURCE):].strip(), 'scheme file')

    os.environ.pop('PLAYWRIGHT_DISABLE_FORCED_CHROMIUM_PROXIED_LOOPBACK', None)   # keep <-loopback>: loopback via the proxy
    args = list(config.CAPTURE_CHROME_ARGS) + list(sandbox_flags or []) + [HOST_RULES]
    async with async_playwright() as pw:
        a = time.time()
        b = await step(pw.chromium.launch(args=args, proxy={'server': f'http://127.0.0.1:{proxy.port}'}), 'launch')
        try:
            kw = {'viewport': {'width': p['w'], 'height': p['h']}, 'device_scale_factor': p['dsf'], 'service_workers': 'block',
                  'accept_downloads': False}
            if p['mobile']:                                         # iPhone 13 UA + touch + isMobile, OUR viewport/dsf
                em = {k: v for k, v in pw.devices['iPhone 13'].items() if k in ('user_agent', 'is_mobile', 'has_touch')}
                kw.update(em)
            ctx = await step(b.new_context(**kw), 'new_context')
            await ctx.add_init_script(NO_RTC_JS)
            await ctx.route('**/*', on_route)
            await ctx.route_web_socket('**/*', on_ws)
            pg = await step(ctx.new_page(), 'new_page')
            pg.on('popup', lambda pop: asyncio.ensure_future(pop.close()))
            pg.on('dialog', lambda d: asyncio.ensure_future(d.dismiss()))
            pg.on('console', on_console)
            T['launch_s'] = round(time.time() - a, 2)

            a = time.time()
            nav_warn, resp = None, None
            try:
                nav_ms = min(p['nav_timeout_s'], max(1, left() - 5)) * 1000
                resp = await step(pg.goto(p['url'], wait_until='networkidle', timeout=nav_ms), 'navigation')
            except PWTimeout as e:
                nav_warn = f'networkidle not reached in {p["nav_timeout_s"]:.0f}s (continuing): {str(e)[:120]}'
            except Deadline:
                raise
            except Exception as e:
                nav_warn = str(e).splitlines()[0][:300]
            T['nav_s'] = round(time.time() - a, 2)
            gb = resp.headers.get('x-film-guard') if resp is not None else None
            if gb:
                return {'ok': False, 'error': f'blocked: {gb} (navigation)', 'nav_warn': nav_warn, 'final_url': pg.url,
                        'status': resp.status}
            if not pg.url.lower().startswith(('http://', 'https://')):
                last = proxy.blocked[-1]['why'] if proxy.blocked else None
                return {'ok': False, 'error': f'blocked: {last} (navigation)' if last else f'navigation failed: {nav_warn}',
                        'nav_warn': nav_warn, 'final_url': pg.url}

            a = time.time()
            await step(pg.wait_for_timeout(p['wait_s'] * 1000), 'settle wait')
            if p['lazy_scroll']:                                    # trigger lazy content (700 px / 120 ms)
                hh = int(await step(pg.evaluate(HEIGHT_JS), 'height'))
                for i, y in enumerate(range(0, max(hh, 1), 700)):
                    if i >= 100:
                        break
                    await step(pg.evaluate(SCROLL_JS, y), 'lazy scroll')
                    await step(pg.wait_for_timeout(120), 'lazy scroll')
            await step(pg.evaluate(SCROLL_JS, 0), 'scroll to top')
            await step(pg.wait_for_timeout(800), 'settle wait')
            height = int(await step(pg.evaluate(HEIGHT_JS), 'height'))
            T['settle_s'] = round(time.time() - a, 2)

            a = time.time()
            stem = f'{p["key"]}_{p["tag"]}'
            sms = lambda: max(1000, min(90000, (left() - 1) * 1000))   # noqa: E731
            if p['full']:
                kw = {'full_page': True, 'type': 'png'}
                cap_px = min(p['max_full_px'], MAX_FULL_AREA_PX // (p['w'] * p['dsf']))       # device px
                if height * p['dsf'] > cap_px:
                    kw['clip'] = {'x': 0, 'y': 0, 'width': p['w'], 'height': cap_px // p['dsf']}
                    st['truncated_full'] = True
                emit(f'{stem}_full.png', await step(pg.screenshot(timeout=sms(), **kw), 'full-page screenshot', 3))
            if p['fold']:
                await step(pg.evaluate(SCROLL_JS, 0), 'scroll to top')
                emit(f'{stem}_fold.png', await step(pg.screenshot(type='png', timeout=sms()), 'fold screenshot', 2))
            if p['strips']:
                k = 0
                while k < p['strips']['max']:
                    y = int(round(k * p['strips']['step'] * p['h']))
                    await step(pg.evaluate(SCROLL_JS, y), 'strip scroll')
                    await step(pg.wait_for_timeout(300), 'strip settle')
                    emit(f'{stem}_strip{k:02d}.png', await step(pg.screenshot(type='png', timeout=sms()), f'strip {k}', 2))
                    if y >= height - p['h']:
                        break
                    k += 1
            meta = None
            if p['text']:
                txt = await step(pg.evaluate(TEXT_JS, config.CAPTURE_LIMITS['text_bytes']), 'innerText')
                cap = config.CAPTURE_LIMITS['text_bytes']
                emit(f'{p["key"]}_text.txt', (txt or '').encode('utf-8')[:cap].decode('utf-8', 'ignore').encode('utf-8'))
            if p['meta']:
                meta = await step(pg.evaluate(META_JS), 'meta')
                for im in (meta or {}).get('images') or []:             # data: URIs can be MBs: keep the reply small
                    if isinstance(im.get('src'), str) and len(im['src']) > 2048:
                        im['src'] = im['src'][:2048] + '…'
                if isinstance(meta, dict):
                    meta['height'], meta['url'] = height, pg.url
            T['shots_s'] = round(time.time() - a, 2)
            final_url = pg.url
            if not final_url.lower().startswith(('http://', 'https://')):     # the page navigated itself away
                return {'ok': False, 'error': f'blocked: top-level navigation left http(s) ({final_url[:100]})'}
            title = await step(pg.title(), 'title')
            return {'ok': True, 'final_url': final_url, 'status': resp.status if resp is not None else None, 'title': title,
                    'height': height, 'meta': meta, 'nav_warn': nav_warn}
        finally:
            try:
                await asyncio.wait_for(b.close(), 15)
            except Exception:
                pass


# ---------------------------------------------------------------------------------------------------------------- entries
def run_local(event, out_dir, allow_private=False):
    """capture.py: the guard (allow_private only from the CLI flag), files into out_dir, no sandbox flags."""
    try:
        mb = normalize(event)['max_bytes']
    except (ValueError, TypeError):
        mb = config.CAPTURE_DEFAULTS['max_bytes']
    guard = netguard.Guard(max_bytes=mb, allow_private=allow_private)
    return asyncio.run(capture(event, DirWriter(out_dir), guard, None, None))
