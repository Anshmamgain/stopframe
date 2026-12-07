#!/usr/bin/env python3
"""find_quote.py - fuzzy-find a spoken phrase in meeting transcripts; print meeting, [n], mm:ss, speaker, context.

Clip placement starts here. A film clip must be the client's exact words, so first find
where they said it. Then cut a wide window with `tldv.py cut`, and cut the exact words with
cut_clips.py.

USAGE
  find_quote.py "what the team gets back"                     # searches PROJ/sources/transcripts
  find_quote.py "top ten customers ninety percent" --dir ~/films/acme-explainer/sources/transcripts
  find_quote.py "scorecard" --speaker Pat --top 10 --context 2

ARGS
  phrase            words to find (typos, contractions and small wording drift are tolerated)
  --dir DIR         transcript folder(s) or file(s), repeatable. Default: PROJ/sources/transcripts
                    plus project.json "transcripts" (a path or a list of paths, e.g.
                    "~/meetings/<customer>/transcripts")
  --proj DIR        project root (default $FILM_PROJ or cwd)
  --top N           hits to print (default 5)
  --min S           minimum score 0..1 (default 0.55)
  --context N       lines of context before/after (default 1)
  --speaker TEXT    only lines whose speaker contains TEXT (case-insensitive)

FILES READ
  *.txt   lines '[n] mm:ss Speaker: text' (mm may exceed 59, h:mm:ss also accepted), the format
          `tldv.py transcript` writes, or '[mm:ss] Speaker: text' (hand-made notes, e.g.
          2027-03-03_ops-review.txt). '#' header lines are ignored. Both formats can sit in
          one folder.
  *.json  raw tl;dv transcript {"data":[{"startTime","endTime","speaker","text"}]}, or a
          transcribe.py / whisper verbose_json {"segments":[{start,text}]} (speaker "(whisper)").
          Skipped when a .txt with the same stem exists, unless that .txt parses to nothing.
          A file with no parseable lines is reported on stderr, never silently skipped.
  <stem>.meta.json (optional sidecar from tldv.py): adds the meeting id and a ready cut command.

SCORING
  Both sides are canonicalised first (textnorm.py: "ninety percent" == "90%", "I'm" == "im").
  Then the best of word-level and character-level difflib ratios between the phrase and every window
  of about the same length, within a line or across two adjacent lines. Output: score, file,
  [n], line timestamp, speaker, an estimate of when the phrase itself starts (line start plus the
  word offset, spread over the line's duration), and the context lines.
"""
import argparse, difflib, glob, json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from textnorm import canon_tokens  # noqa: E402  (spelled numbers == digits: "top ten" matches "Top 10")

LINE = re.compile(r'^\[(\d+)\]\s+(\d+):(\d{2})(?::(\d{2}))?\s+(.+?):\s?(.*)$')       # [158] 67:28 Speaker: text
LINE_TS = re.compile(r'^\[(\d+):(\d{2})(?::(\d{2}))?\]\s+(.+?):\s?(.*)$')             # [22:10] Speaker: text


def proj_dir(arg):
    return os.path.abspath(os.path.expanduser(arg or os.environ.get('FILM_PROJ') or os.getcwd()))


def norm_words(s):
    return canon_tokens(s)


def mmss(sec):
    sec = int(round(sec))
    return f'{sec // 60:02d}:{sec % 60:02d}'


def load_file(path):
    rows = []
    if path.endswith('.json'):
        try:
            d = json.load(open(path))
        except ValueError:
            return rows
        if isinstance(d, dict) and isinstance(d.get('segments'), list) and 'data' not in d:
            # transcribe.py / whisper verbose_json output (meetings tl;dv has no transcript for)
            for i, s in enumerate(d['segments'], 1):
                rows.append(dict(n=i, t=float(s.get('start', 0)), speaker='(whisper)', text=(s.get('text') or '').strip()))
            return rows
        data = d.get('data') if isinstance(d, dict) else d
        if not isinstance(data, list):
            return rows
        for i, s in enumerate(data, 1):
            if isinstance(s, dict) and 'text' in s:
                rows.append(dict(n=i, t=float(s.get('startTime', 0)), speaker=s.get('speaker') or '?',
                                 text=(s.get('text') or '').strip()))
        return rows
    for line in open(path, errors='replace'):
        ls = line.strip()
        m = LINE.match(ls)
        if m:
            n, a, b, c, spk, text = m.groups()
        else:
            m2 = LINE_TS.match(ls)
            if not m2:
                if rows and ls and not ls.startswith('#'):  # wrapped continuation line
                    rows[-1]['text'] += ' ' + ls
                continue
            a, b, c, spk, text = m2.groups(); n = len(rows) + 1
        t = int(a) * 3600 + int(b) * 60 + int(c) if c else int(a) * 60 + int(b)
        rows.append(dict(n=int(n), t=float(t), speaker=spk.strip(), text=text.strip()))
    return rows


def best_window(q, words, floor=0.0):
    """best (score, start_index, length) of q against windows of words (difflib, with cheap bounds first)."""
    if not words:
        return 0.0, 0, 0
    qs = ' '.join(q); nq = len(q); best = (0.0, 0, 0)
    smw = difflib.SequenceMatcher(None, autojunk=False); smw.set_seq2(q)    # seq2 is the cached side
    smc = difflib.SequenceMatcher(None, autojunk=False); smc.set_seq2(qs)
    qset = set(q)
    sizes = sorted({min(len(words), max(1, nq + d)) for d in (-2, -1, 0, 1, 2)})
    for L in sizes:
        for i in range(0, len(words) - L + 1):
            w = words[i:i + L]
            if nq > 1 and qset.isdisjoint(w):
                continue
            bar = max(best[0], floor)
            # a window sharing too few words cannot win at word level; char level still gets a (bounded) try
            smw.set_seq1(w)
            wr = smw.ratio() if (2 * len(qset.intersection(w)) / (L + nq) >= bar * 0.6
                                 and smw.quick_ratio() > bar) else 0.0
            smc.set_seq1(' '.join(w))
            cr = smc.ratio() if smc.quick_ratio() > bar else 0.0
            s = max(wr, cr)
            if s > best[0]:
                best = (s, i, L)
    return best


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('phrase')
    ap.add_argument('--dir', action='append')
    ap.add_argument('--proj')
    ap.add_argument('--top', type=int, default=5)
    ap.add_argument('--min', type=float, default=0.55)
    ap.add_argument('--context', type=int, default=1)
    ap.add_argument('--speaker')
    a = ap.parse_args()
    proj = proj_dir(a.proj)
    if a.dir:
        dirs = [os.path.expanduser(d) for d in a.dir]
    else:   # PROJ/sources/transcripts plus project.json "transcripts" (a folder or a list, e.g. a shared meetings folder)
        cfg = {}
        if os.path.exists(os.path.join(proj, 'project.json')):
            cfg = json.load(open(os.path.join(proj, 'project.json')))
        extra = cfg.get('transcripts') or []
        extra = [extra] if isinstance(extra, str) else extra
        dirs = [d for d in [os.path.join(proj, 'sources', 'transcripts')] + [os.path.expanduser(x) for x in extra]
                if os.path.exists(d)] or [os.path.join(proj, 'sources', 'transcripts')]
    files = []
    for d in dirs:
        if os.path.isfile(d):
            files.append(d); continue
        if not os.path.isdir(d):
            sys.exit(f'no transcript folder: {d} (pass --dir, or run tldv.py transcript first)')
        txt = sorted(glob.glob(os.path.join(d, '*.txt')))
        stems = {f[:-4] for f in txt}
        js = [f for f in sorted(glob.glob(os.path.join(d, '*.json')))
              if not f.endswith('.meta.json') and f[:-5] not in stems]
        files += txt + js
    q = norm_words(a.phrase)
    if not q:
        sys.exit('empty phrase')
    hits = []
    for f in files:
        rows = load_file(f)
        if not rows and f.endswith('.txt') and os.path.exists(f[:-4] + '.json'):
            f = f[:-4] + '.json'; rows = load_file(f)   # unparseable .txt: use the raw tl;dv JSON beside it
        if not rows:
            print(f'warning: no transcript lines parsed in {f} (expected "[n] mm:ss Speaker: text", '
                  f'"[mm:ss] Speaker: text", tl;dv JSON or whisper JSON)', file=sys.stderr)
            continue
        for k, r in enumerate(rows):
            if a.speaker and a.speaker.lower() not in r['speaker'].lower():
                continue
            w1 = norm_words(r['text'])
            s, i, L = best_window(q, w1, a.min)
            span_two = False
            if k + 1 < len(rows) and rows[k + 1]['speaker'] == r['speaker']:
                w2 = w1 + norm_words(rows[k + 1]['text'])
                s2, i2, L2 = best_window(q, w2[max(0, len(w1) - len(q) - 2):], max(a.min, s))
                if s2 > s + 0.02:
                    s, i, L, span_two = s2, i2 + max(0, len(w1) - len(q) - 2), L2, True
            if s >= a.min:
                nxt = rows[k + 1]['t'] if k + 1 < len(rows) else r['t'] + max(2.0, len(w1) / 2.6)
                dur = max(0.5, nxt - r['t'])
                est = r['t'] + dur * (min(i, len(w1)) / max(1, len(w1)))
                hits.append(dict(score=s, file=f, rows=rows, k=k, i=i, L=L, est=est, two=span_two))
    def has_meta(f):
        return os.path.exists((f[:-4] if f.endswith('.txt') else f[:-5]) + '.meta.json')
    # best first; among equal hits prefer the copy with a .meta.json (it knows the meeting id)
    hits.sort(key=lambda h: (-h['score'], not has_meta(h['file'])))
    seen = set(); same = set(); shown = 0
    for h in hits:
        key = (h['file'], h['k'])
        r0 = h['rows'][h['k']]
        dup = (r0['t'], r0['speaker'], r0['text'][:80])   # the same meeting line in two folders
        if key in seen or dup in same or (h['file'], h['k'] - 1) in seen and h['two'] is False and h['score'] < 0.9:
            continue
        seen.add(key); same.add(dup)
        r = h['rows'][h['k']]; f = h['file']
        meta_p = (f[:-4] if f.endswith('.txt') else f[:-5]) + '.meta.json'
        meta = json.load(open(meta_p)) if os.path.exists(meta_p) else {}
        print(f"\n{h['score']:.2f}  {os.path.basename(f)}  [{r['n']}] {mmss(r['t'])}  {r['speaker']}"
              f"  (phrase starts ~{mmss(h['est'])} = {h['est']:.0f} s)")
        if meta.get('meeting_id'):
            print(f"      meeting {meta['meeting_id']}  {meta.get('name', '')}  {meta.get('date', '')}")
        rows = h['rows']
        for j in range(max(0, h['k'] - a.context), min(len(rows), h['k'] + a.context + 1 + (1 if h['two'] else 0))):
            x = rows[j]; mark = '>>' if j == h['k'] or (h['two'] and j == h['k'] + 1) else '  '
            print(f"   {mark} [{x['n']}] {mmss(x['t'])} {x['speaker']}: {x['text']}")
        start = max(0, int(h['est']) - 15)
        src = meta.get('meeting_id') or '<meeting-id|recording-alias>'
        print(f"      cut window: tldv.py cut {src} --start {mmss(start)} --dur 45 --name <clip-id>")
        shown += 1
        if shown >= a.top:
            break
    if not shown:
        print(f'no match >= {a.min} for "{a.phrase}" in {len(files)} files'); sys.exit(1)


if __name__ == '__main__':
    main()
