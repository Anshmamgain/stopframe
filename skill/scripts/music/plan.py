#!/usr/bin/env python3
"""plan.py - build an ElevenLabs Music composition plan from lyric sections (the proven rap recipe).

USAGE
  # part 1 of a two-part rap: 4-bar intro + 2-bar drop, verses with 2-bar breaks, 2-bar end hit
  plan.py --lyrics audio/lyrics.py --part PART1 --out audio/plan_p1.json
  # part 2: no intro (the beat comes straight in), a 10-bar outro under the narrator, then the final hit
  plan.py --lyrics audio/lyrics.py --part PART2 --intro 0 --outro 10 --out audio/plan_p2.json
  # explicit order, other tempo, check against an existing plan
  plan.py --lyrics audio/lyrics.json --sections V1,V2,H1 --bpm 96 --out audio/plan_x.json
  plan.py --lyrics audio/lyrics.py --part PART1 --compare audio/plan_p1.json

LYRICS INPUT
  .py file: a dict V = {"V1": ["line", ...], "H1": [...]} and optionally lists PART1/PART2 of
  section names. It is read with ast (never executed). Or a .json file: {"V": {...},
  "PART1": [...]} or just {"V1": [...], ...}. Lyrics are what the rapper SINGS: numbers
  spelled out ("twenty-two percent"), acronyms written the way they are said
  ("P and L"). The on-screen captions use a separate display text.

TIMING RULES (proven)
  bar = 4 * 60 / BPM                              (112 BPM -> 2.142857 s)
  lyric section: seconds = words / 4.0 (--wps)    -> bars = ceil(seconds / bar)
                 never shorter than 3000 ms (the API minimum) -> duration_ms = round(bars * bar * 1000)
  instrumental:  Intro --intro bars (default 4, MAX 4), Drop/"Beat In" --drop bars (default 2),
                 a 2-bar break between consecutive lyric sections (--break), optional
                 Outro --outro bars, then End/"Final" --end bars (default 2).
  Everything is whole bars at the plan BPM, so takes.py's grid fit lands on the plan and
  the audio build can cut, loop and re-order by beat.

STYLE RULES (each one cost a failed generation)
  - Global styles = the proven preset (cinematic orchestral hip-hop at 112 BPM, deep baritone
    American rapper, dry upfront lead vocal). Use --style-file to override the preset.
  - NEVER put vocal negatives ("vocals", "rap", "rapper", "voice", "lyrics", "spoken word"...)
    on the GLOBAL negatives. The model applies them to every section, and the rap comes back
    instrumental. Instrumental sections say "instrumental section" in their LOCAL positive
    styles instead. plan.py refuses such a plan unless you pass --force.
  - A long drumless intro inside a rap generation killed the vocals for the whole take (a
    16-bar drumless intro once left the vocal stem near -80 dB for most of the take;
    takes.py now flags that as NO VOCALS). Keep intros <= 4 bars with the beat
    pulsing. If the film needs a longer intro, loop those bars in the audio build. plan.py
    refuses --intro > 4 and warns on any "no drums"/"drums" negative unless --force.
  - Generate a long rap in parts of 2.5-3.5 min (part 1 / part 2) and regenerate only the
    part that failed. The API caps a plan at 5 min.

OUTPUT: the plan JSON (positive_global_styles, negative_global_styles, sections[]). It prints
a table: section, bars, seconds, words, words-per-second. It also prints the total length and
an estimated cost at about 11 credits per second of music.
"""
import argparse, ast, json, math, os, sys

PRESETS = {
    # proven on an approved two-part rap film (plan_p1.json / plan_p2.json). "{bpm} BPM" is filled in.
    'orchestral-rap': {
        'positive_global_styles': [
            'cinematic orchestral hip-hop', '{bpm} BPM', 'hard-hitting punchy boom-bap drums', 'deep 808 bass',
            'dramatic string section and a memorable piano motif', 'brass stabs on the downbeats',
            'premium, triumphant, confident, modern', 'deep baritone male rapper, American accent',
            'fast, tight, rhythmic flow locked to the beat', 'crisp clear diction, every single word easy to understand',
            'lead vocal loud, dry and upfront in the mix', 'polished expensive mix'],
        'negative_global_styles': [
            'aggressive', 'shouting', 'ad-libs', 'hype man', 'autotune', 'vocal reverb', 'echo', 'female vocal',
            'mumbling', 'lo-fi', 'Indian accent', 'British accent', 'gritty raspy vocal', 'punk', 'trap hi-hat rolls',
            'singing'],
        'rap_local': ['the rapper raps here', 'clear deep baritone rap vocal, every word easy to understand',
                      'full beat', 'warm, respectful, confident tone'],
        'rap_negative': ['aggressive', 'shouting'],
        'hook_extra': ['catchy hook, doubled vocal, anthemic'],
        'intro': 'cinematic intro, piano and strings, soft kick pulse, rising tension',
        'drop': 'the full beat drops in hard: drums, 808, strings, brass',
        'break': 'full beat keeps driving, short instrumental break',
        'outro': 'beat continues, slightly softer, room for a narrator, strings swell',
        'end': 'full beat, ends on a big hit',
        'final': 'big final hit and ring out',
    },
}
BANNED_GLOBAL_NEG = {'vocal', 'vocals', 'rap', 'rapper', 'rapping', 'voice', 'voices', 'lyrics', 'words', 'spoken word',
                     'speech', 'male vocal', 'male rapper', 'lead vocal', 'singer', 'vocalist', 'no vocals'}
CREDITS_PER_SEC = 11
MAX_PLAN_MS = 300_000
MAX_SECTION_MS = 120_000
MIN_SECTION_MS = 3_000


def read_lyrics(path):
    if path.endswith('.py'):
        found = {}
        for node in ast.parse(open(path).read()).body:
            if isinstance(node, ast.Assign):
                for t in node.targets:
                    if isinstance(t, ast.Name):
                        try:
                            found[t.id] = ast.literal_eval(node.value)
                        except ValueError:
                            pass
        return found
    d = json.load(open(path))
    if 'V' in d:
        return d
    return {'V': {k: v for k, v in d.items() if isinstance(v, list) and all(isinstance(x, str) for x in v)}, **{
        k: v for k, v in d.items() if k.upper().startswith('PART')}}


def build(V, order, a, preset):
    bpm = a.bpm; bar = 4 * 60 / bpm
    ms = lambda bars: int(round(bars * bar * 1000))  # noqa: E731
    min_bars = math.ceil(MIN_SECTION_MS / 1000 / bar - 1e-9)

    def inst(name, bars, desc):
        return {'section_name': name, 'duration_ms': ms(bars), 'positive_local_styles': ['instrumental section', desc],
                'negative_local_styles': [], 'lines': []}

    hooks = set(a.hooks.split(',')) if a.hooks else {s for s in order if s.upper().startswith('H')}
    S = []
    if a.intro:
        S.append(inst('Intro', a.intro, preset['intro']))
    if a.drop:
        S.append(inst('Drop' if a.intro else 'Beat In', a.drop, preset['drop']))
    for i, name in enumerate(order):
        lines = V[name]
        words = sum(len(l.split()) for l in lines)
        bars = max(math.ceil(words / a.wps / bar - 1e-9), min_bars)
        loc = list(preset['rap_local']) + (list(preset['hook_extra']) if name in hooks else [])
        S.append({'section_name': name, 'duration_ms': ms(bars), 'positive_local_styles': loc,
                  'negative_local_styles': list(preset['rap_negative']), 'lines': list(lines)})
        if a.brk and i < len(order) - 1:
            S.append(inst(f'Break {name}', a.brk, preset['break']))
    if a.outro:
        S.append(inst('Outro', a.outro, preset['outro']))
    if a.end:
        S.append(inst('Final' if a.outro else 'End', a.end, preset['final'] if a.outro else preset['end']))
    return {'positive_global_styles': [s.replace('{bpm}', f'{bpm:g}') for s in preset['positive_global_styles']],
            'negative_global_styles': list(preset['negative_global_styles']),
            'sections': S}


def check(plan, a):
    errs, warns = [], []
    for s in plan['negative_global_styles']:
        if s.strip().lower() in BANNED_GLOBAL_NEG or s.strip().lower().startswith('no vocal'):
            errs.append(f'global negative "{s}" would strip the rap from every section (put "instrumental section" '
                        f'in the local positives of instrumental sections instead)')
    for s in plan['sections']:
        d = s['duration_ms']
        if d < MIN_SECTION_MS:
            errs.append(f'{s["section_name"]}: {d} ms < {MIN_SECTION_MS} ms API minimum')
        if d > MAX_SECTION_MS:
            errs.append(f'{s["section_name"]}: {d} ms > {MAX_SECTION_MS} ms API maximum; split the verse')
        neg = ' '.join(s['negative_local_styles'] + s['positive_local_styles']).lower()
        if 'no drums' in neg or 'drums' in [x.lower() for x in s['negative_local_styles']]:
            warns.append(f'{s["section_name"]}: drumless section. A drumless intro killed the vocals once; '
                         f'keep the beat pulsing and loop in the build')
        for l in s['lines']:
            if len(l) > 200:
                warns.append(f'{s["section_name"]}: line over 200 chars, split it: "{l[:50]}..."')
    tot = sum(s['duration_ms'] for s in plan['sections'])
    if tot > MAX_PLAN_MS:
        errs.append(f'plan is {tot / 1000:.1f} s > {MAX_PLAN_MS / 1000:.0f} s: split into parts (p1/p2)')
    if a.intro > 4:
        errs.append(f'--intro {a.intro} bars > 4: long intros inside a rap generation kill the vocals; '
                    f'generate <= 4 bars and loop them in the audio build')
    return errs, warns


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--lyrics', required=True)
    ap.add_argument('--part', help='name of a list of section names in the lyrics file (PART1, PART2, ...)')
    ap.add_argument('--sections', help='comma list of section names (overrides --part)')
    ap.add_argument('--out'); ap.add_argument('--compare', help='existing plan JSON to diff against')
    ap.add_argument('--bpm', type=float, default=112); ap.add_argument('--wps', type=float, default=4.0,
                                                                        help='sung words per second (default 4.0)')
    ap.add_argument('--intro', type=int, default=4); ap.add_argument('--drop', type=int, default=2)
    ap.add_argument('--break', dest='brk', type=int, default=2); ap.add_argument('--outro', type=int, default=0)
    ap.add_argument('--end', type=int, default=2)
    ap.add_argument('--hooks', help='comma list of hook sections (default: names starting with H)')
    ap.add_argument('--preset', default='orchestral-rap', choices=sorted(PRESETS))
    ap.add_argument('--style-file', help='JSON overriding preset keys (positive_global_styles, intro, ...)')
    ap.add_argument('--force', action='store_true', help='write even if a rule check fails')
    a = ap.parse_args()
    L = read_lyrics(a.lyrics)
    V = L.get('V')
    if not isinstance(V, dict):
        sys.exit(f'no dict V of sections in {a.lyrics}')
    order = a.sections.split(',') if a.sections else (L.get(a.part) if a.part else list(V))
    if not order:
        sys.exit(f'no section order: --part {a.part} not found in {a.lyrics}')
    miss = [s for s in order if s not in V]
    if miss:
        sys.exit(f'sections not in V: {miss}')
    preset = json.loads(json.dumps(PRESETS[a.preset]))
    if a.style_file:
        preset.update(json.load(open(a.style_file)))
    plan = build(V, order, a, preset)
    errs, warns = check(plan, a)
    bar = 4 * 60 / a.bpm; t = 0.0
    print(f'{"section":12} {"start":>7} {"bars":>4} {"sec":>6} {"words":>5} {"w/s":>5}')
    for s in plan['sections']:
        d = s['duration_ms'] / 1000; w = sum(len(l.split()) for l in s['lines'])
        print(f'{s["section_name"]:12} {t:7.2f} {d / bar:4.0f} {d:6.2f} {w:5d} {(w / d if w else 0):5.2f}')
        t += d
    print(f'total {t:.1f} s ({t / 60:.2f} min), {len(plan["sections"])} sections, bar {bar:.6f} s at {a.bpm:g} BPM; '
          f'~{t * CREDITS_PER_SEC:,.0f} credits per take')
    for w in warns:
        print('WARN', w)
    for e in errs:
        print('ERROR', e)
    if a.compare:
        ref = json.load(open(a.compare))
        same = json.dumps(ref, sort_keys=True) == json.dumps(plan, sort_keys=True)
        print('compare:', 'IDENTICAL to' if same else 'DIFFERS from', a.compare)
        if not same:
            for k in ('positive_global_styles', 'negative_global_styles'):
                if ref.get(k) != plan.get(k):
                    print(f'  {k} differs')
            for i, (x, y) in enumerate(zip(ref.get('sections', []), plan['sections'])):
                for k in ('section_name', 'duration_ms', 'positive_local_styles', 'negative_local_styles', 'lines'):
                    if x.get(k) != y.get(k):
                        print(f'  section {i} {k}: ref {str(x.get(k))[:80]} | new {str(y.get(k))[:80]}')
            if len(ref.get('sections', [])) != len(plan['sections']):
                print(f'  section count ref {len(ref["sections"])} vs new {len(plan["sections"])}')
    if errs and not a.force:
        sys.exit('refusing to write the plan (fix the errors or pass --force)')
    if a.out:
        os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
        json.dump(plan, open(a.out, 'w'), indent=1)
        print('wrote', a.out)


if __name__ == '__main__':
    main()
