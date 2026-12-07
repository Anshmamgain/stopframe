#!/usr/bin/env python3
"""collect.py - turn a film-audit Workflow run into files on disk, and split the findings into fix jobs.

Why: the audit returns ~150-200 findings. They must live on disk (a crash mid-session loses the tool result;
lesson E4), and fix.js needs one findings file per scene part. This script rebuilds the audit result from the
run's journal.jsonl (works on partial runs too: a finder whose verifier never finished is kept as UNVERIFIED,
lesson E6) or from the saved return value, then routes every finding to the part/owner that must fix it.

Usage:
  python3 collect.py --proj ~/films/<film> --run wf_1a2b3c4d-5e6 --parts "a:0-65.4,b:65-158.5,c:158-240.1,d:239.9-307.5,e:307-400"
  python3 collect.py --proj P --journal /path/to/journal.jsonl --parts ...
  python3 collect.py --proj P --result P/work/audit/audit.json --parts ...     # re-split a saved result
  python3 collect.py --proj P --run wf_... --args P/work/audit/args.json      # parts = the audit's film_files ranges
  python3 collect.py --proj P --run wf_...                                      # only write audit.json (works mid-run too)

Args:
  --proj DIR       project root (default $FILM_PROJ or cwd). Output dir defaults to PROJ/work/audit
  --run ID         Workflow run id (wf_xxxxxxxx-xxx); its journal is found under ~/.claude/projects/*/*/subagents/workflows/
  --journal FILE   explicit journal.jsonl path
  --result FILE    a saved audit.js return value (JSON array of {key, summary, kept, missed, dropped})
  --parts SPEC     comma list letter:t0-t1 in seconds (the scene files film_<letter>.js and the time range each owns;
                   ranges may overlap at the hand-offs). Omit to only write audit.json.
  --args FILE      the args JSON the audit ran with: parts are taken from its film_files (numeric [t0, t1] ranges)
  --out DIR        output directory (default PROJ/work/audit)
  --min-severity   drop findings below this severity from the fix files: minor|major|critical (default minor = keep all)

Writes (in --out):
  audit.json       [{key, summary, kept[], missed[], dropped[], unverified[]}]  (same shape audit.js returns + unverified)
  fix_<letter>.json {"part","range","findings":[...]} for fix.js, sorted critical>major>minor then time
  audio.json       pause / mix / emphasis findings -> apply in audio/build.py, emph.py, lyrics.py (main session)
  shared.json      findings on shared files (engine.js, kit.js, shotkit.js, index.html, film.config.js, film_clips.js,
                   clips.config.js, display.py captions,
                   story/lyric text) -> the main session applies these; they are never given to parallel fixers
Routing per finding (a finding can go to several owners; each fixer skips what is not in its files):
  a. `where` names film_<x>.js for a part x                          -> that part (every part named)
  b. `where` names engine.js/kit.js/shotkit.js/index.html/film.config.js/film_clips.js/clips.config.js/common.js/ui.css/
     data.js/timeline.json/display.py                                -> shared
  c. `where` names build*.py/emph*.py/lyrics.py/filmaudio.py/stems/narr/final_mix/loudnorm/clips.json,
     or category pause|mix|emphasis|audio|sfx with no scene file named -> audio
  d. none of the above: components/<name>.js named or category animation|sync -> every part whose range
     overlaps [t0, t1]; category fact|story|caption -> overlapping parts + shared
  e. anything else                                                   -> shared
Every finding carries `status`: verified | added-by-verifier | UNVERIFIED (verifier did not finish: check it first).
"""
import argparse, glob, json, os, re, sys

SEV = {'critical': 0, 'major': 1, 'minor': 2}
SHARED_FILES = re.compile(r'\b(engine\.js|kit\.js|shotkit\.js|index\.html|film\.config\.js|film_clips\.js|clips\.config\.js|common\.js|ui\.css|data\.js|timeline\.json|display\.py)\b')
AUDIO_FILES = re.compile(r'(?<![\w.])(build\w*\.py|emph\w*\.py|lyrics\.py|filmaudio\.py|stems\d*/|demucs|narr/|final_mix|mix_master|loudnorm|clips\.json)')
AUDIO_CATS = {'pause', 'mix', 'emphasis', 'audio', 'sfx'}  # 'audio'/'sfx' only come from verifier-added findings (free-form category)


def find_journal(run):
    run = run if run.startswith('wf_') else 'wf_' + run
    hits = glob.glob(os.path.expanduser(f'~/.claude/projects/*/*/subagents/workflows/{run}/journal.jsonl'))
    if not hits:
        sys.exit(f'collect.py: no journal for {run} under ~/.claude/projects/*/*/subagents/workflows/')
    return max(hits, key=os.path.getmtime)


def from_journal(path):
    """Rebuild the audit result: last result per label wins (resumed/retried agents appear twice)."""
    rows = [json.loads(l) for l in open(path) if l.strip()]
    label = {r['agentId']: r.get('label', '') for r in rows if r.get('type') == 'started'}
    res = {}
    for r in rows:
        if r.get('type') == 'result' and r.get('agentId') in label and isinstance(r.get('result'), dict):
            res[label[r['agentId']]] = r['result']
    keys = []
    for r in rows:
        if r.get('type') == 'started' and r.get('label', '').startswith('find:'):
            k = r['label'][5:]
            if k not in keys:
                keys.append(k)
    out = []
    for k in keys:
        found, ver = res.get('find:' + k), res.get('verify:' + k)
        if not found:
            print(f'  {k}: finder has no result yet (skipped)')
            continue
        out.append(merge(k, found, ver))
    return out


def merge(k, found, ver):
    fs = found.get('findings') or []
    by = {f.get('id'): f for f in fs}
    if not ver:
        return dict(key=k, summary=found.get('summary', ''), kept=[], missed=[], dropped=[],
                    unverified=[dict(f, status='UNVERIFIED') for f in fs])
    conf = ver.get('confirmed') or []
    kept = [dict(by[c['id']], severity=c['severity'], fix=c['fix'], verify_note=c.get('reason', ''), status='verified')
            for c in conf if c.get('keep') and c.get('id') in by]
    dropped = [dict(id=c['id'], reason=c.get('reason', '')) for c in conf if not c.get('keep')]
    seen = {c.get('id') for c in conf}
    unverified = [dict(f, status='UNVERIFIED') for f in fs if f.get('id') not in seen]  # verifier skipped them
    missed = [dict(m, status='added-by-verifier') for m in (ver.get('missed') or [])]
    return dict(key=k, summary=found.get('summary', ''), kept=kept, missed=missed, dropped=dropped, unverified=unverified)


def parse_parts(spec):
    parts = []
    for tok in [t.strip() for t in spec.split(',') if t.strip()]:
        m = re.fullmatch(r'([A-Za-z0-9_]+):(-?[\d.]+)-(-?[\d.]+)', tok)
        if not m:
            sys.exit(f'collect.py: bad --parts item {tok!r} (want letter:t0-t1)')
        parts.append((m.group(1), float(m.group(2)), float(m.group(3))))
    return parts


def route(f, parts):
    """Destinations of one finding. A finding can go to several owners (e.g. a scene part AND the audio build)."""
    where = str(f.get('where', ''))
    cat = str(f.get('category', '')).lower()
    comp = bool(re.search(r'components/', where))
    dests = [('part', p[0]) for p in parts if re.search(rf'\bfilm_{re.escape(p[0])}\.js\b', where)]
    if SHARED_FILES.search(where):
        dests.append(('shared', None))
    if AUDIO_FILES.search(where) or (cat in AUDIO_CATS and not dests and not comp):
        dests.append(('audio', None))
    if dests:
        return dests
    try:
        t0, t1 = float(f.get('t0')), float(f.get('t1'))
    except (TypeError, ValueError):
        return [('shared', None)]
    hit = [p for p in parts if t0 < p[2] and t1 > p[1]] or [p for p in parts if p[1] <= t0 <= p[2]]
    if hit and (comp or cat in {'animation', 'sync'}):
        return [('part', p[0]) for p in hit]
    if hit and cat in {'fact', 'story', 'caption'}:
        return [('part', p[0]) for p in hit] + [('shared', None)]
    return [('shared', None)]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--proj', default=os.environ.get('FILM_PROJ', os.getcwd()))
    ap.add_argument('--run', default='')
    ap.add_argument('--journal', default='')
    ap.add_argument('--result', default='')
    ap.add_argument('--parts', default='')
    ap.add_argument('--args', default='')
    ap.add_argument('--out', default='')
    ap.add_argument('--min-severity', default='minor', choices=list(SEV))
    a = ap.parse_args()
    proj = os.path.abspath(os.path.expanduser(a.proj))
    out = os.path.expanduser(a.out) if a.out else os.path.join(proj, 'work', 'audit')
    os.makedirs(out, exist_ok=True)
    if a.result:
        data = json.load(open(os.path.expanduser(a.result)))
        if isinstance(data, dict) and 'results' in data:
            data = data['results']
        for d in data:
            d.setdefault('unverified', [])
    else:
        j = os.path.expanduser(a.journal) if a.journal else find_journal(a.run) if a.run else None
        if not j:
            sys.exit('collect.py: give --run, --journal or --result')
        print('journal:', j)
        data = from_journal(j)
    if not a.result or os.path.abspath(os.path.expanduser(a.result)) != os.path.join(out, 'audit.json'):
        json.dump(data, open(os.path.join(out, 'audit.json'), 'w'), indent=1)
    tot = {'kept': 0, 'missed': 0, 'dropped': 0, 'unverified': 0}
    for d in data:
        for k in tot:
            tot[k] += len(d.get(k) or [])
        print(f'  {d["key"]:<12} kept {len(d["kept"]):>3}  added {len(d["missed"]):>3}  dropped {len(d["dropped"]):>3}  unverified {len(d.get("unverified") or []):>3}')
    print('  total        kept {kept:>3}  added {missed:>3}  dropped {dropped:>3}  unverified {unverified:>3}'.format(**tot))
    print('wrote', os.path.join(out, 'audit.json'))
    if a.args and not a.parts:
        spec = []
        for f in json.load(open(os.path.expanduser(a.args))).get('film_files', []):
            m = re.search(r'film_([A-Za-z0-9]+)\.js', str(f.get('file', '')))
            r = f.get('range')
            if m and isinstance(r, list) and len(r) == 2:
                spec.append(f'{m.group(1)}:{float(r[0])}-{float(r[1])}')
            else:
                print(f'  --args: skipped {f} (needs film_<x>.js and a numeric [t0, t1] range)')
        a.parts = ','.join(spec)
    if not a.parts:
        return
    parts = parse_parts(a.parts)
    lim = SEV[a.min_severity]
    buckets = {('part', p[0]): [] for p in parts}
    buckets[('audio', None)] = []
    buckets[('shared', None)] = []
    for d in data:
        for f in (d['kept'] + d['missed'] + (d.get('unverified') or [])):
            if SEV.get(str(f.get('severity', 'minor')).lower(), 2) > lim:
                continue
            f = dict(f, dim=d['key'])
            for dest in route(f, parts):
                buckets[dest].append(f)
    order = lambda f: (SEV.get(str(f.get('severity', 'minor')).lower(), 2), float(f.get('t0') or 0))
    for (kind, letter), fs in buckets.items():
        fs.sort(key=order)
        if kind == 'part':
            rng = next([p[1], p[2]] for p in parts if p[0] == letter)
            path = os.path.join(out, f'fix_{letter}.json')
            json.dump(dict(part=letter, range=rng, findings=fs), open(path, 'w'), indent=1)
        else:
            path = os.path.join(out, f'{kind}.json')
            json.dump(dict(owner=kind, findings=fs), open(path, 'w'), indent=1)
        n = {s: sum(1 for f in fs if str(f.get('severity')).lower() == s) for s in SEV}
        print(f'  {os.path.basename(path):<14} {len(fs):>3} findings  (critical {n["critical"]}, major {n["major"]}, minor {n["minor"]})')


if __name__ == '__main__':
    main()
