"""
build.py - the PROJECT audio build: arrangement + narration/clip/sfx placement + mix + master + timeline.

The generic engine is ~/.claude/skills/stopframe/scripts/audio/filmaudio.py. This file holds only the decisions that
belong to one film, in five EDIT HERE blocks. As shipped it is a short DEMO (a fictional Acme Robotics film: 3 intro
narration lines + 1 clip, a 2-bar drop, verse V1, a clip on a break bed, hook H1, 2 outro lines, the final hit) so
the shape of every block is visible. Replace the demo values with your film's; keep every call outside the blocks.

USAGE
    $STOPFRAME_PY PROJ/audio/build.py [--proj PROJ] [--out DIR] [--work DIR] [--emph FILE] [--map] [--no-qa]
      --proj   project root (default: $FILM_PROJ, else the cwd, else this script's parent folder)
      --out    where final_mix.wav/.m4a, timeline.json and data.js go (default PROJ/web)
      --work   scratch wavs, ~350 MB for a 5 min film (default PROJ/audio/_work; never inside web/)
      --emph   punchline file inside PROJ/audio (default emph.py)
      --map    print each take's beat map (vocal activity per beat + plan sections) and exit: use it to write block 2
      --no-qa  skip the audio QA printout (alignment, LOST words, voice gaps > .8 s, overlaps, loudness per section)

PROJECT FILES READ (PROJ = project root)
    PROJ/project.json                      fps (default 30)
    PROJ/audio/lyrics.py display.py emph.py V/PART1, D/ND, EMPH (see the templates next to this file)
    PROJ/audio/grid.json                   {take: {T, phase, ...}}  (beat grid per music take)
    PROJ/audio/stems4/htdemucs/<take>/     vocals/drums/bass/other.wav (demucs)
    PROJ/audio/plan_<part>.json            ElevenLabs composition plan of that part (section names = lyric keys)
    PROJ/audio/<take>_words.json           whisper words of the take's vocal stem
    PROJ/audio/narr/<key>.mp3 + .json      TTS + alignment (scripts/voice/gemini_tts.py or tts.py)
    PROJ/sources/clips.json + clips/       clip meta + <id>_norm.wav + <id>.json (scripts/sources/cut_clips.py)
    PROJ/sfx/<name>.mp3                    skill assets/sfx (dot tick whoosh riser hit shimmer keys)

THE DEMO'S MUSIC PLAN (so the beat numbers in block 2 line up)
    plan.py --lyrics audio/lyrics.py --part PART1 --outro 6 --out audio/plan_p1.json
    -> bars 0-3 intro, 4-5 drop, 6-8 V1, 9-10 break, 11-13 H1, 14-19 outro, 20-21 end (bar = 4 beats). Your plan has
    its own numbers: read them from --map, never from this file.

HOW TO MAKE A NEW FILM (keep every call that is not in an EDIT HERE block exactly as it is)
    1. Block 1: pick the takes, list the clips, write the intro/outro narration order (INTRO_SEQ / OUTRO_SEQ).
       Run with --map and read where each verse's vocal starts/ends in source beats.
    2. Block 2: lay the film out as source-beat items. Rap verses go through F.tight() (cuts silent beats in pairs).
       A clip sits between verses on F.clip_bed() (loops 2 break bars of the same take). Section tags: V*/H* = rap
       sections (loudness-matched), 'V2b' = the tail of V2 sung after a clip, 'drop'/'drop2' = +2 dB lifts.
       Every part must share the tempo (same BPM in every plan): clip beds and lead_of() use the first part's beat.
       A second music part (PART2) is loaded the same way: add it to TAKES and RAP, and hide its key change under a
       clip on a non-tonal bed (drums + some bass, vocals 0; lesson B9).
    3. Block 3: placement of the sequences, duck plateaus per narration run, clip events.
    4. Block 4: sfx cues. Block 5: which lyric sections each part sings.
    5. Build, then read the QA printout: 'align' >= .95 per section, no LOST words, every gap deliberate.
    6. Before the first build of the day (or after any librosa/numpy/scipy/ffmpeg upgrade), run
       scripts/audio/selftest.py on a reference project of your own: PASS means the engine still makes it bit for bit.
"""
import os, sys, json, math, argparse

try:
    import librosa  # noqa: F401  (the audio engine needs the audio python; re-run there when started with another one)
except ImportError:
    _fe = os.path.expanduser(os.environ.get('STOPFRAME_PY') or '')
    if _fe and os.path.exists(_fe) and os.environ.get('STOPFRAME_REEXEC') != '1':
        os.environ['STOPFRAME_REEXEC'] = '1'; os.execv(_fe, [_fe] + sys.argv)
    raise
_pj = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'project.json')
SKILL = os.path.expanduser(os.environ.get('STOPFRAME_SKILL') or (json.load(open(_pj)).get('skill') if os.path.exists(_pj) else '')
                           or '~/.claude/skills/stopframe')
sys.path.insert(0, os.path.join(SKILL, 'scripts', 'audio'))
import filmaudio as fa  # noqa: E402
from filmaudio import FULL, INST, BED  # noqa: E402,F401

ap = argparse.ArgumentParser(description='film audio build (see the docstring)')
ap.add_argument('--proj'); ap.add_argument('--out'); ap.add_argument('--work'); ap.add_argument('--emph', default='emph.py')
ap.add_argument('--map', action='store_true'); ap.add_argument('--no-qa', action='store_true')
args = ap.parse_args()
_here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJ = os.path.abspath(os.path.expanduser(args.proj or os.environ.get('FILM_PROJ') or
                                          (os.getcwd() if os.path.isdir('audio') else _here)))
A = os.path.join(PROJ, 'audio', ''); CL = os.path.join(PROJ, 'sources', 'clips', ''); FX = os.path.join(PROJ, 'sfx', '')
OUT = os.path.abspath(os.path.expanduser(args.out or os.path.join(PROJ, 'web')))
WORK = os.path.abspath(os.path.expanduser(args.work or os.path.join(PROJ, 'audio', '_work')))
CFG = json.load(open(os.path.join(PROJ, 'project.json'))) if os.path.exists(os.path.join(PROJ, 'project.json')) else {}

T = fa.load_text(A + 'lyrics.py', A + 'display.py', A + args.emph)
V, D, ND, EMPH = T['V'], T['D'], T['ND'], T['EMPH']

# ============================ EDIT HERE (1/5): SOURCES + NARRATION ORDER ============================
TAKES = {'p1': 'p1_t1'}                                          # music part -> chosen take (best lyric accuracy)
CLIP_IDS = ['budget', 'onboarding']                              # every clip used (intro + between verses)
SFX = ['dot', 'tick', 'whoosh', 'riser', 'hit', 'shimmer', 'keys']
# narration placement sequences: (ND key or 'clip:<id>', gap after in s). Gaps .25 s, .3 s after a clip, .45 s before
# the CTA line. The intro and outro beds in block 2 are sized from these, so edit the order here only.
INTRO_SEQ = [('n1', .25), ('n2', .25), ('clip:budget', .3), ('n3', 0)]
OUTRO_SEQ = [('o1', .45), ('o2', 0)]
# ====================================================================================================

F = fa.Film(work=WORK, out=OUT, fps=CFG.get('fps', 30))
G = json.load(open(A + 'grid.json'))
for part, tk in TAKES.items():
    if tk not in G: sys.exit(f'{tk} is not in {A}grid.json: run scripts/music/takes.py on it first')
    F.load_part(part, f'{A}stems4/htdemucs/{tk}', G[tk]['T'], G[tk]['phase'])
if args.map:
    for part, tk in TAKES.items():
        pp = A + f'plan_{part}.json'; F.beat_map(part, json.load(open(pp)) if os.path.exists(pp) else None)
    sys.exit(0)
F.load_narration(ND, A + 'narr/')
F.load_clips(CLIP_IDS, CL)
F.load_sfx(SFX, FX)
BT, BAR, ACT, nar, dur = F.BT, F.BAR, F.ACT, F.nar, F.dur

# ============================ EDIT HERE (2/5): ARRANGEMENT ============================
# Items are SOURCE beats of a take, laid end to end. Beat numbers come from --map (beat = (src_t - phase) / T).
# intro: pad loops sized to the narration (starts >= .9 s, ends .3 s before the drop) so it ends right on the riser.
intro_need = F.seq_dur(INTRO_SEQ) + .9 + .3
F.intro_ramp('p1', intro_need)                                   # first 4 bars of p1, looped: pads -> full instrumental
F.addb('p1', range(16, 20), FULL, 0, 1, 'drop')                  # the drop (title slam)
F.addb('p1', F.tight('p1', 24, 36), FULL, 0, 1, 'V1')
# F.cut_vocal_after(t) drops a sung pickup word at the end of the last item (source seconds), if the take adds one
h1 = F.tight('p1', 44, 56)
while h1 and not ACT['p1'][h1[-1]]: h1.pop()                     # no silent tail before the clip
F.clip_bed('p1', (9, 10), 'onboarding', F.lead_of('p1', h1))     # the clip on the 2 break bars between V1 and H1
F.addb('p1', h1, FULL, 0, 1, 'H1')
outro_need = F.seq_dur(OUTRO_SEQ) + .3 + .55                     # starts .3 s into the bed, >= .55 s of bed after o2
nb = math.ceil(outro_need / BT); nb += nb % 2                    # even beat count keeps the backbeat
F.addb('p1', range(56, 56 + nb), INST, .45, 1, 'outro')          # terms over the instrumental, low-passed .45; nb must
                                                                 # fit inside the plan's outro bars (plan.py --outro N)
F.addb('p1', [80, 81, 82, 83], FULL, 0, 1, 'final')               # the final hit: the first beat of the plan's end bars
# =====================================================================================

F.layout()

# ============================ EDIT HERE (3/5): NARRATION + CLIP PLACEMENT ============================
intro_end = F.tag_dur('intro')
t = max(.9, intro_end - .3 - F.seq_dur(INTRO_SEQ))               # intro narration ends .3 s before the drop
t = F.place_seq(INTRO_SEQ, t, 'intro')
F.duck_seq(INTRO_SEQ, .8)                                        # one plateau per narration run, never per line
print('intro narration', round(F.place[INTRO_SEQ[0][0]], 2), '->', round(t, 2), 'drop at', round(intro_end, 2))
F.place_clip_events()                                            # every clip_bed clip, .12 s into its bed, duck .7
t = F.place_seq(OUTRO_SEQ, F.tag_start('outro') + .3, 'outro')
F.duck_seq(OUTRO_SEQ, .6)                                        # the terms: bed down to .6
print('outro narration ends', round(t, 2), 'final at', round(F.tag_start('final'), 2))
# ====================================================================================================

# ============================ EDIT HERE (4/5): SFX ============================
F.sfx('hit', intro_end - .03, .6)                                # the drop
F.sfx_clip_events()                                              # whoosh in, dot on the clip, soft whoosh out
for k in ['outro']: F.sfx('whoosh', F.tag_start(k) - .3, .16)   # a soft whoosh into each new section
last_intro = [k for k, _ in INTRO_SEQ if not k.startswith('clip:')][-1]
F.riser(intro_end - dur(F.fx['riser']) + .1, F.narr_end(last_intro))   # held low under the last intro line, swells .25 s into the drop
# ==============================================================================

# ============================ EDIT HERE (5/5): WORDS ============================
RAP = [('p1', T['PART1'])]                                       # part -> lyric sections it sings (plan section names)
# ================================================================================
F.narr_lines(ND)
for part, keys in RAP:
    F.rap_lines(part, keys, V, D, json.load(open(A + f'plan_{part}.json')), json.load(open(A + f'{TAKES[part]}_words.json'))['words'])
F.clip_lines(json.load(open(os.path.join(PROJ, 'sources', 'clips.json'))))
F.sort_lines()

# ---------------- generic from here: keep the order (it is part of the proven result) ----------------
F.render_stems()             # beat items -> drum/bass/other/vocal buses
F.retime_rap()               # rap word times from the rendered vocal
F.resolve_emph(EMPH)         # punchlines -> times
F.render_buses()             # narration / clips / sfx / riser
F.clarity()                  # VOX_CHAIN + NARR_CHAIN
F.match_rap_sections(-16.)   # every rap section to -16 LUFS
F.auto_level(.5, 0)          # narration +.5 dB and clips +0 dB over the rap vocal's active RMS
F.punchlines()               # dropouts, doubles, throws, sub-hits, ticks, shimmers, bed ducks
F.music_mix(('drop', 'drop2'))   # voice envelope: -1 dB free / -6 dB under voice, drops +2 dB, carve
F.master()                   # bus comp + limiter, two-pass linear loudnorm -14 LUFS / -1.5 dBTP
F.write_timeline()           # timeline.json + data.js
if not args.no_qa: F.qa_report()   # read it every build: LOST words, gaps, overlaps, section loudness
