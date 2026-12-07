"""capture_cfg.py · limits and defaults for capture.py, webshot.py and netguard.py. Stdlib only.

One table so the CLI, the page shooter and the network guard can never disagree.
"""
import os

CAPTURE_PORTS = (80, 443)
# hard caps: a flag can lower these, never raise them
CAPTURE_LIMITS = {'wait_s': 10, 'nav_timeout_s': 60, 'budget_s': 240, 'max_bytes': 200_000_000, 'max_full_px': 32000,
                  'strips': 40, 'text_bytes': 2_000_000, 'images': 80, 'blocked_report': 50}
CAPTURE_DEFAULTS = {'wait_s': 2.5, 'lazy_scroll': True, 'nav_timeout_s': 45, 'budget_s': 120, 'max_bytes': 60_000_000,
                    'max_full_px': 30000}
# desk = a 1080p desktop; mob = a phone-sized viewport with a desktop UA (pass --mobile-emulation for a phone UA + touch)
DEVICES = {'desk': {'width': 1920, 'height': 1080, 'dsf': 1, 'mobile': False},
           'mob': {'width': 390, 'height': 844, 'dsf': 1, 'mobile': False}}
CAPTURE_CHROME_ARGS = ['--force-color-profile=srgb', '--disable-quic', '--disable-background-networking',
                       '--disable-component-update', '--disable-domain-reliability', '--no-pings', '--disable-sync',
                       '--webrtc-ip-handling-policy=disable_non_proxied_udp',
                       '--force-webrtc-ip-handling-policy=disable_non_proxied_udp']
# NEVER add the renderer's --disable-web-security / --allow-file-access-from-files to capture: it loads third-party pages.

NAME_RE = r'^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$'       # output file names (no '/', no '..')
CONTENT_TYPES = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.txt': 'text/plain; charset=utf-8',
                 '.json': 'application/json'}


def content_type(name):
    return CONTENT_TYPES.get(os.path.splitext(name)[1].lower(), 'application/octet-stream')
