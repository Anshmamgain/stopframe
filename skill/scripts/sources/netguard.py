"""netguard.py · SSRF guard for capture.py (local captures of third-party pages). Stdlib only.

capture.py loads pages from URLs a human typed or a pages file lists. What such a page must never reach from this machine:
any loopback service (incl. our own proxy), link-local/metadata addresses (169.254.169.254, 169.254.170.2,
fd00:ec2::254), RFC1918/ULA/CGNAT ranges (the home or office LAN) and file:// URLs. Layers (all on):

  1. check_url(url)        cheap, no DNS: http/https only, no userinfo, sane IDNA hostname, port 80/443, no localhost /
                           *.local / *.internal / *.lan / *.home.arpa names, IP literals in EVERY spelling (2130706433,
                           0x7f000001, 0177.0.0.1, 127.1, [::ffff:a.b.c.d] ...) parsed like Chromium (WHATWG) and checked.
  2. blocked_ip(ip)        unwraps IPv4-mapped / 6to4 / Teredo / NAT64 to the embedded IPv4, explicit deny list, then
                           anything not is_global. Returns a short reason ('loopback', 'metadata', ...) or None.
  3. GuardProxy(guard)     the browser's ONLY way out (Playwright proxy=127.0.0.1:<port>; Playwright adds <-loopback> so
                           loopback goes through it too). CONNECT host:port and absolute-form GET http://...: port check ->
                           getaddrinfo ONCE -> every answer must pass blocked_ip -> connect to that exact IP (no second
                           lookup: DNS rebinding cannot swap a private IP in; TLS stays end to end, Chromium verifies the
                           cert for the hostname). Anything else -> 403. Counts bytes; past max_bytes it closes every tunnel.

Guard.allow (CIDRs) and Guard(allow_private=True) are Python-only hooks (tests; capture.py --allow-private for a dev
site on this machine): no pages file or URL can ever reach them.

  python3 netguard.py URL [URL ...]        print check_url + resolve_public for each (debugging)
"""
import asyncio
import ipaddress
import re
import socket
import sys
import time
import urllib.parse

import capture_cfg as config

BLOCKED_NAMES = ('localhost',)
BLOCKED_SUFFIXES = ('.localhost', '.local', '.internal', '.lan', '.home.arpa')
_HOST_OK = re.compile(r'^[a-z0-9_.-]+$')
# order matters: the first match names the reason ('metadata' before 'link-local', 'loopback' before 'private')
_DENY = [(ipaddress.ip_network(n), why) for n, why in (
    ('169.254.169.254/32', 'metadata'), ('169.254.170.2/32', 'metadata'), ('169.254.169.253/32', 'metadata'),
    ('169.254.169.123/32', 'metadata'), ('fd00:ec2::254/128', 'metadata'), ('fd00:ec2::253/128', 'metadata'),
    ('fd00:ec2::123/128', 'metadata'),
    ('127.0.0.0/8', 'loopback'), ('::1/128', 'loopback'),
    ('0.0.0.0/8', 'this-network'), ('::/128', 'unspecified'),       # Linux/Chromium connect 0.0.0.0 to localhost
    ('169.254.0.0/16', 'link-local'), ('fe80::/10', 'link-local'),
    ('10.0.0.0/8', 'private'), ('172.16.0.0/12', 'private'), ('192.168.0.0/16', 'private'), ('fc00::/7', 'private'),
    ('100.64.0.0/10', 'cgnat'), ('192.0.0.0/24', 'ietf-protocol'), ('198.18.0.0/15', 'benchmark'),
    ('224.0.0.0/4', 'multicast'), ('ff00::/8', 'multicast'), ('255.255.255.255/32', 'broadcast'), ('240.0.0.0/4', 'reserved'),
)]
_NAT64 = ipaddress.ip_network('64:ff9b::/96')
_NAT64_LOCAL = ipaddress.ip_network('64:ff9b:1::/48')                # RFC 8215 local-use: never global


class Blocked(ValueError):
    """a policy refusal. .why = short reason ('loopback', 'port', ...), .detail = what was refused."""

    def __init__(self, why, detail=''):
        super().__init__(f'{why}' + (f' ({detail})' if detail else ''))
        self.why, self.detail = why, detail


# ---------------------------------------------------------------------------------------------------------------- IPs
def _v4_part(s):
    """one dotted part, WHATWG/inet_aton style: 0x.. hex, leading 0 octal, else decimal. None if not a number."""
    if s == '':
        return None
    if s[:2] in ('0x', '0X'):
        s, digits, base = s[2:], '0123456789abcdefABCDEF', 16
    elif len(s) > 1 and s[0] == '0':
        s, digits, base = s[1:], '01234567', 8
    else:
        digits, base = '0123456789', 10
    if s == '':
        return 0
    if any(c not in digits for c in s):
        return None
    return int(s, base)


def ipv4_literal(host):
    """-> IPv4Address if Chromium would read `host` as an IPv4 literal (any spelling), None for a hostname.
    Raises Blocked('bad-ip') for a host that LOOKS numeric but is invalid (Chromium refuses those URLs too)."""
    parts = host.split('.')
    if len(parts) > 1 and parts[-1] == '':
        parts = parts[:-1]                                              # trailing dot
    last = parts[-1]
    if not last or not (all(c in '0123456789' for c in last) or (last[:2] in ('0x', '0X') and _v4_part(last) is not None)):
        return None                                                     # WHATWG "ends in a number" is false -> a name
    nums = [_v4_part(p) for p in parts]
    if len(parts) > 4 or any(n is None for n in nums) or any(n > 255 for n in nums[:-1]) or nums[-1] >= 256 ** (5 - len(nums)):
        raise Blocked('bad-ip', host)
    v = nums[-1]
    for i, n in enumerate(nums[:-1]):
        v += n * 256 ** (3 - i)
    return ipaddress.IPv4Address(v)


def ip_literal(host):
    """-> ip_address for an IPv4 (any spelling) or IPv6 literal host (no brackets), else None."""
    if ':' in host:
        if '%' in host:
            raise Blocked('bad-ip', 'IPv6 zone id')
        try:
            return ipaddress.IPv6Address(host)
        except ValueError:
            raise Blocked('bad-ip', host)
    return ipv4_literal(host)


def _embedded_v4(ip):
    """IPv6 forms that carry an IPv4 the packet really goes to (or that a stack may translate to)."""
    if ip.version != 6:
        return None
    if ip.ipv4_mapped:
        return ip.ipv4_mapped
    if ip.sixtofour:
        return ip.sixtofour
    if ip.teredo:
        return ip.teredo[1]                                             # (server, client): the client is the target
    if ip in _NAT64 or ip in _NAT64_LOCAL:
        return ipaddress.IPv4Address(int(ip) & 0xFFFFFFFF)
    return None


def blocked_ip(ip, allow=()):
    """-> reason string if a connection to ip must be refused, None if it is a public address. allow = test-only CIDRs."""
    if not isinstance(ip, (ipaddress.IPv4Address, ipaddress.IPv6Address)):
        ip = ipaddress.ip_address(str(ip).split('%')[0])
    if any(ip in net for net in allow):
        return None
    inner = _embedded_v4(ip)
    if inner is not None:
        why = blocked_ip(inner, allow)
        if why:
            return why
        if ip in _NAT64_LOCAL:
            return 'nat64-local'
        if ip in _NAT64 or ip.ipv4_mapped:
            return None                                                 # a public IPv4 behind the well-known prefix
    for net, why in _DENY:
        if ip.version == net.version and ip in net:
            return why
    if ip.is_multicast:
        return 'multicast'
    if ip.is_reserved or ip.is_unspecified:
        return 'reserved'
    if not ip.is_global:
        return 'not-global'
    return None


# ---------------------------------------------------------------------------------------------------------------- URLs
def _host_why(host, allow_private=False):
    """name-level checks on a lowercased hostname (no brackets). -> reason or None."""
    if not host:
        return 'no-host'
    h = host.rstrip('.')
    if len(h) > 253:
        return 'host-too-long'
    if ':' in h:                                                        # IPv6 literal: checked as an IP by the caller
        return None
    try:
        h.encode('idna')
    except Exception:
        return 'bad-host'
    if not _HOST_OK.match(h.encode('idna').decode().lower()):
        return 'bad-host'
    if allow_private:
        return None
    if h in BLOCKED_NAMES or any(h.endswith(s) for s in BLOCKED_SUFFIXES):
        return 'localhost' if h == 'localhost' or h.endswith('.localhost') else 'internal-name'
    return None


def check_url(url, ports=config.CAPTURE_PORTS, allow=(), allow_private=False):
    """-> (ok, why). Cheap (no DNS): run by capture.py before any launch, by webshot before launch and on every browser request.
    Host/IP problems are reported before the port, so 'http://127.0.0.1:9001/' says 'loopback', not 'port'.
    ws/wss are checked as http/https (WebSocket handshakes are plain HTTP(S) requests through the proxy)."""
    if not isinstance(url, str) or not url:
        return False, 'empty'
    if len(url) > 2048:
        return False, 'url-too-long'
    try:
        u = urllib.parse.urlsplit(url.strip())
    except ValueError as e:
        return False, f'bad-url: {e}'
    scheme = u.scheme.lower()
    scheme = {'ws': 'http', 'wss': 'https'}.get(scheme, scheme)
    if scheme not in ('http', 'https'):
        return False, f'scheme {u.scheme or "(none)"}'
    if '@' in u.netloc or u.username is not None or u.password is not None:
        return False, 'userinfo'
    host = (u.hostname or '').lower()
    why = _host_why(host, allow_private)
    if why:
        return False, why
    try:
        ip = ip_literal(host.rstrip('.'))
    except Blocked as e:
        return False, e.why
    if ip is not None and not allow_private:
        why = blocked_ip(ip, allow)
        if why:
            return False, why
    try:
        port = u.port or (443 if scheme == 'https' else 80)
    except ValueError:
        return False, 'bad-port'
    if not allow_private and port not in tuple(ports):
        return False, 'port'
    return True, ''


def resolve_public(host, port, resolver=socket.getaddrinfo, allow=(), allow_private=False):
    """resolve ONCE and return the IP to connect to (IPv4 first). Raises Blocked if ANY answer is non-public: one private
    answer refuses the host (a split answer is the classic rebinding setup). IP literals never touch DNS."""
    host = host.strip('[]').rstrip('.').lower()
    lit = ip_literal(host)
    if lit is not None:
        addrs = [lit]
    else:
        try:
            infos = resolver(host, port, 0, socket.SOCK_STREAM)
        except (socket.gaierror, UnicodeError, OSError) as e:
            raise Blocked('dns', f'{host}: {e}')
        addrs = []
        for info in infos:
            a = ipaddress.ip_address(str(info[4][0]).split('%')[0])
            if a not in addrs:
                addrs.append(a)
    if not addrs:
        raise Blocked('dns', f'{host}: no address')
    if not allow_private:
        for a in addrs:
            why = blocked_ip(a, allow)
            if why:
                raise Blocked(why, f'{host} -> {a}')
    v4 = [a for a in addrs if a.version == 4]
    return str((v4 or addrs)[0])


# ---------------------------------------------------------------------------------------------------------------- Guard
class Guard:
    """the policy one capture runs under. ports/max_bytes from config (clamped by the caller); allow = test-only CIDRs;
    allow_private = capture.py --allow-private only (LAN/localhost dev sites on this machine; never from a pages file)."""

    def __init__(self, ports=config.CAPTURE_PORTS, max_bytes=config.CAPTURE_DEFAULTS['max_bytes'], resolver=socket.getaddrinfo,
                 allow=(), allow_private=False):
        self.ports = tuple(ports)
        self.max_bytes = int(max_bytes)
        self.resolver = resolver
        self.allow = [ipaddress.ip_network(a) for a in allow]
        self.allow_private = bool(allow_private)

    def check_url(self, url):
        return check_url(url, self.ports, self.allow, self.allow_private)

    def resolve(self, host, port):
        if not self.allow_private and int(port) not in self.ports:
            raise Blocked('port', f'{host}:{port}')
        why = _host_why(host.strip('[]').lower(), self.allow_private)
        if why:
            raise Blocked(why, host)
        return resolve_public(host, int(port), self.resolver, self.allow, self.allow_private)


# ---------------------------------------------------------------------------------------------------------------- proxy
def _forbidden(why):
    """the proxy's refusal; X-Film-Guard lets webshot tell a refused top-level navigation from a real 403 page."""
    why = re.sub(r'[^A-Za-z0-9 ._:-]', '', str(why))[:80]
    body = f'blocked by guard: {why}\r\n'.encode()
    return (f'HTTP/1.1 403 Forbidden\r\nContent-Type: text/plain\r\nX-Film-Guard: {why}\r\nContent-Length: {len(body)}\r\n'
            f'Connection: close\r\n\r\n').encode() + body


_502 = b'HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\nConnection: close\r\n\r\n'
_HOP = {'proxy-connection', 'proxy-authorization', 'connection', 'keep-alive', 'te', 'trailer'}     # hop-by-hop: never forwarded


def _split_hostport(target, default):
    if target.startswith('['):
        h, _, rest = target[1:].partition(']')
        return h, int(rest[1:]) if rest.startswith(':') else default
    if target.count(':') == 1:
        h, p = target.rsplit(':', 1)
        return h, int(p)
    return target, default


class GuardProxy:
    """asyncio HTTP proxy on 127.0.0.1:<ephemeral> that pins every connection to a vetted IP. One per capture.
    .blocked = [{'url', 'why'}] (<= CAPTURE_LIMITS['blocked_report']), .bytes_in = upstream -> browser bytes, .requests =
    connections opened upstream, .over = byte cap hit (every tunnel closed, new ones refused)."""

    def __init__(self, guard):
        self.guard = guard
        self.blocked = []
        self.n_blocked = 0
        self.bytes_in = 0
        self.requests = 0
        self.errors = 0
        self.over = False
        self.port = None
        self._server = None
        self._writers = set()

    def note(self, url, why):
        self.n_blocked += 1
        if len(self.blocked) < config.CAPTURE_LIMITS['blocked_report'] and not any(b['url'] == url for b in self.blocked):
            self.blocked.append({'url': url[:300], 'why': why})

    async def start(self):
        self._server = await asyncio.start_server(self._client, '127.0.0.1', 0, limit=65536)
        self.port = self._server.sockets[0].getsockname()[1]
        return self.port

    async def stop(self):
        if self._server:
            self._server.close()
        self._close_all()
        if self._server:
            try:
                await asyncio.wait_for(self._server.wait_closed(), 5)
            except Exception:
                pass

    def _close_all(self):
        for w in list(self._writers):
            try:
                w.close()
            except Exception:
                pass

    async def _deny(self, writer, url, why):
        self.note(url, why)
        try:
            writer.write(_forbidden(why))
            await writer.drain()
        except Exception:
            pass

    async def _pin(self, writer, host, port, url):
        """-> vetted IP, or None after answering 403 (policy, recorded in .blocked) / 502 (DNS or resolver failure)."""
        loop = asyncio.get_running_loop()
        try:
            return await loop.run_in_executor(None, self.guard.resolve, host, port)
        except Blocked as e:
            if e.why != 'dns':
                await self._deny(writer, url, e.why)
                return None
        except Exception:
            pass
        self.errors += 1
        writer.write(_502)
        return None

    async def _client(self, reader, writer):
        self._writers.add(writer)
        up_w = None
        try:
            try:
                head = await asyncio.wait_for(reader.readuntil(b'\r\n\r\n'), 30)
            except Exception:
                return
            line, _, rest = head.partition(b'\r\n')
            parts = line.decode('latin-1').split(' ')
            if len(parts) != 3:
                return await self._deny(writer, line.decode('latin-1')[:200], 'bad-request')
            method, target, ver = parts
            if self.over:
                writer.write(_forbidden('byte cap'))
                return
            if method == 'CONNECT':
                try:
                    host, port = _split_hostport(target, 443)
                except ValueError:
                    return await self._deny(writer, target, 'bad-port')
                url = f'https://{target}/' if port != 80 else f'http://{target}/'
                ok, why = self.guard.check_url(f'https://{"[" + host + "]" if ":" in host else host}:{port}/')
                if not ok:
                    return await self._deny(writer, url, why)
                ip = await self._pin(writer, host, port, url)
                if not ip:
                    return
                up_r, up_w = await asyncio.wait_for(asyncio.open_connection(ip, port), 15)
                writer.write(b'HTTP/1.1 200 Connection Established\r\n\r\n')
                await writer.drain()
            else:
                u = urllib.parse.urlsplit(target)
                if u.scheme != 'http' or not u.hostname:
                    return await self._deny(writer, target, 'not-absolute-http')
                ok, why = self.guard.check_url(target)
                if not ok:
                    return await self._deny(writer, target, why)
                port = u.port or 80
                ip = await self._pin(writer, u.hostname, port, target)
                if not ip:
                    return
                path = (u.path or '/') + (('?' + u.query) if u.query else '')
                hdrs = [h for h in rest.split(b'\r\n') if h and h.split(b':', 1)[0].strip().lower().decode('latin-1') not in _HOP]
                req = f'{method} {path} {ver}\r\n'.encode('latin-1') + b'\r\n'.join(hdrs + [b'Connection: close']) + b'\r\n\r\n'
                up_r, up_w = await asyncio.wait_for(asyncio.open_connection(ip, port), 15)
                up_w.write(req)
            self.requests += 1
            self._writers.add(up_w)
            await self._splice(reader, writer, up_r, up_w)
        except Exception:
            self.errors += 1
        finally:
            for w in (writer, up_w):
                if w is not None:
                    self._writers.discard(w)
                    try:
                        w.close()
                    except Exception:
                        pass

    async def _splice(self, reader, writer, up_r, up_w):
        """pump both ways until either side ends; count upstream bytes against the cap."""
        async def pump(src, dst, count):
            while True:
                data = await src.read(65536)
                if not data:
                    return
                if count:
                    self.bytes_in += len(data)
                    if self.bytes_in > self.guard.max_bytes:
                        self.over = True
                        self._close_all()
                        return
                dst.write(data)
                await dst.drain()
        tasks = [asyncio.ensure_future(pump(reader, up_w, False)), asyncio.ensure_future(pump(up_r, writer, True))]
        done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        if tasks[1] in done:                     # upstream finished: make sure everything reached the browser
            try:
                await writer.drain()
            except Exception:
                pass
        for t in pending:
            t.cancel()
        for t in tasks:
            try:
                await t
            except BaseException:
                pass


if __name__ == '__main__':
    for u in sys.argv[1:]:
        ok, why = check_url(u)
        res = ''
        if ok:
            p = urllib.parse.urlsplit(u)
            t0 = time.time()
            try:
                res = 'resolves to ' + resolve_public(p.hostname, p.port or (443 if p.scheme == 'https' else 80))
            except Blocked as e:
                res = f'REFUSED at resolve: {e}'
            res += f' ({(time.time() - t0) * 1000:.0f} ms)'
        print(f'{"OK " if ok else "NO "} {u}  {why} {res}')
