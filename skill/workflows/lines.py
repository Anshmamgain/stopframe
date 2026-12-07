#!/usr/bin/env python3
"""lines.py - write PROJ/web/LINES.txt, the human-readable timeline every workflow agent reads.

LINES.txt is derived from PROJ/web/timeline.json (written by audio/build.py). It lists, in order:
  1. every line:      id | start-end | [speaker] display text, then "words: word@time ..." (sung/spoken spelling)
  2. # Sections       the music arrangement (intro, drop, V1, clip:<id>, H1, outro ...)
  3. # Clip scenes    each real meeting clip: audio window and the window its clip scene is on screen
  4. # Punchlines     TL.emph: line | word span | slam time | picture hits | caption tokens that get the accent
The format is the one the shots, audit and fix workflows were tuned on (only the header changes per film).

Usage:
  python3 lines.py --proj ~/films/<film>            # reads web/timeline.json, writes web/LINES.txt
  python3 lines.py --proj P --label v3                # header "# Timeline v3 (M:SS) ..."
  python3 lines.py --timeline T.json --out L.txt      # explicit paths
  python3 lines.py --proj P --check                   # exit 1 if LINES.txt is missing or older than timeline.json

Args:
  --proj DIR           project root (default: $FILM_PROJ or cwd)
  --timeline FILE      default PROJ/web/timeline.json
  --out FILE           default PROJ/web/LINES.txt
  --label TEXT         version label for the header, e.g. v10
  --clip-lead-sec S    clip scene starts S before its 'clip:<id>' section (default 0.12, film_clips.js default)
  --clip-lead-audio S  ...or S before the clip audio when the clip has no own section (default 0.40)
  --clip-tail S        clip scene ends S after the clip audio (default 0.22)
  --check              only report whether LINES.txt is up to date
The write is atomic (temp file + rename), so parallel agents can call it safely.
"""
import argparse, json, os, sys, tempfile


def fmt_dur(d):
    s = int(round(d))
    return f'{s // 60}:{s % 60:02d}'


def build(tl, label='', lead_sec=.12, lead_audio=.4, tail=.22):
    out = []
    lab = (label + ' ') if label else ''
    out.append(f'# Timeline {lab}({fmt_dur(tl["duration"])}). id | start-end | caption text | word times')
    out.append('')
    for l in tl['lines']:
        out.append(f'{l["id"]:<15}{l["start"]:7.2f}-{l["end"]:7.2f}  [{l["speaker"]}] {l["text"]}')
        out.append(' ' * 15 + 'words: ' + ' '.join(f'{w["w"]}@{w["t"]:.2f}' for w in l['words']))
    out.append('')
    out.append('# Sections')
    for s in tl['sections']:
        out.append(f'{s["id"]:<15}{s["start"]:7.2f}-{s["end"]:7.2f}')
    out.append('')
    out.append('# Clip scenes (film_clips.js)')
    for c in tl.get('clips', []):
        sec = [s for s in tl['sections'] if s['id'] == 'clip:' + c['id']]
        v0 = sec[0]['start'] - lead_sec if sec else c['start'] - lead_audio
        v1 = c['end'] + tail
        out.append(f'clip {c["id"]:<10}audio {c["start"]:7.2f}-{c["end"]:7.2f} visible {v0:7.2f}-{v1:7.2f}')
    out.append('')
    out.append('# Punchlines (TL.emph): line | words | slam time | picture hits (engine applies punch/flash/shake globally at slam)')
    for e in tl.get('emph', []):
        caps = [c['d'] for c in e.get('cap', [])]
        out.append(f'{e["line"]:<9}{e["t0"]:7.2f}-{e["t1"]:7.2f} slam {e["slam"]:7.2f} vis {e.get("vis", [])!r} caption {caps!r}')
    return '\n'.join(out)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--proj', default=os.environ.get('FILM_PROJ', os.getcwd()))
    ap.add_argument('--timeline', default='')
    ap.add_argument('--out', default='')
    ap.add_argument('--label', default='')
    ap.add_argument('--clip-lead-sec', type=float, default=.12)
    ap.add_argument('--clip-lead-audio', type=float, default=.4)
    ap.add_argument('--clip-tail', type=float, default=.22)
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    proj = os.path.abspath(os.path.expanduser(a.proj))
    tlp = os.path.expanduser(a.timeline) if a.timeline else os.path.join(proj, 'web', 'timeline.json')
    outp = os.path.expanduser(a.out) if a.out else os.path.join(proj, 'web', 'LINES.txt')
    if not os.path.exists(tlp):
        sys.exit(f'lines.py: no timeline at {tlp} (run audio/build.py first)')
    if a.check:
        ok = os.path.exists(outp) and os.path.getmtime(outp) >= os.path.getmtime(tlp)
        print('up to date' if ok else 'STALE or missing: ' + outp)
        sys.exit(0 if ok else 1)
    tl = json.load(open(tlp))
    txt = build(tl, a.label, a.clip_lead_sec, a.clip_lead_audio, a.clip_tail)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(outp), prefix='.LINES.', suffix='.tmp')
    with os.fdopen(fd, 'w') as f:
        f.write(txt)
    os.replace(tmp, outp)
    print(f'wrote {outp}: {len(tl["lines"])} lines, {len(tl["sections"])} sections, '
          f'{len(tl.get("clips", []))} clips, {len(tl.get("emph", []))} punchlines, {fmt_dur(tl["duration"])}')


if __name__ == '__main__':
    main()
