"""
build_narration.py - PROJECT audio build for a NARRATED film (no rap): narrated intro over the ramping music ->
beat drop -> narrated body sections over the instrumental, with real clips inside them -> terms -> CTA -> final hit.

Same engine, bus chains, voice-driven music dynamics, punchline ops and master as the rap film (build.py); only the
arrangement differs. Use it when the brief asks for narration instead of a rap. Delete whichever of build.py /
build_narration.py the film does not use.

USAGE
    $STOPFRAME_PY PROJ/audio/build_narration.py [--proj PROJ] [--out DIR] [--work DIR] [--emph FILE] [--map] [--no-qa]
      (flags as in build.py; --map prints the music take's beat map so you can pick the body bars)

PROJECT FILES READ
    PROJ/audio/display.py (ND = narration display text, one key per TTS file), PROJ/audio/emph.py (EMPH, narration
    lines only: the rap-vocal ops vgain/double/throw do nothing here), grid.json, stems4/htdemucs/<take>/, narr/<key>.mp3 + .json,
    PROJ/sources/clips.json + clips/, PROJ/sfx/.  The music take should be an INSTRUMENTAL generation (vocals stem
    silent); the build uses vocals gain 0 everywhere anyway.

RULES THAT STILL APPLY (reference/10-lessons.md): narration gaps .25 s (.3 around clips); one duck plateau per
narration run (duck_seq); clips duck to .7; each body section's bed is sized to its narration (no dead air); money
terms read plainly in the outro over the low-passed bed; punchlines on narration use duckbed / duckbed_deep /
dropout_all / tick / shimmer / subhit (on the word). vgain, double and throw work on the RAP VOCAL bus only: on a
narration line they do nothing (no error), so do not count them as a treatment.

THE MUSIC BED (the build needs stems + a grid.json entry for TAKE; plan.py only writes rap plans):
    A. zero credits: a rap take you already generated, with its vocals off (the build plays vocals at gain 0).
       Point TAKE at its stems and copy its grid.json entry. Same key and tempo as that take. If the audience could
       ever hear the original film, ask the owner first: it is the same music.
    B. a new bed: an ElevenLabs music generation with the rap preset's globals minus the rapper styles, every section
       "instrumental section" + mood, >= 4-bar intro loopable, 8-bar full-beat bodies. Listen to it before building
       on it. Then scripts/music/takes.py <take> --plan <plan> for stems + grid.json (ignore its NO VOCALS flag for
       an instrumental; it still sends one whisper call per take).
    --map prints the take's beats; PLAN (block 1) adds the plan's section names so you pick full-beat bars.

TIMING YOU CANNOT CHANGE HERE: intro_ramp() is never shorter than 16 bars = 34.3 s at 112 BPM (4 pre-bars + 3 x 4
build bars). The intro narration is right-aligned to the drop, so a short intro script leaves the start as music alone:
write the intro to fill it (about 90-110 words + a 4-6 s clip, reference/03-story-and-script.md). The QA printout
flags it as LEAD-IN. End the intro on a narration line, not a clip: the riser is held down under the last intro item,
then swells.

CLIPS: here a clip sits inside a narration section, so the timeline has no 'clip:<id>' section and sec('clip:<id>')
throws in the scenes. Anchor clip hand-offs on clipWin('<id>') (kit.js) or CLIPBY.<id>.

As shipped, blocks 1-3 are a DEMO on the template's display.py keys (a fictional Acme Robotics film: intro n1 + the
'budget' clip + n2, one body section with n3 and the 'onboarding' clip, outro o1-o2). Replace them with your film's
keys. The demo needs a narration-only emph file: the template emph.py also names rap lines (V1.0 ...), and an emph
line that is not in the timeline stops the build. For the demo keep only its n*/o* entries (--emph emph_narr.py).
"""
import os, sys, json, argparse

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

ap = argparse.ArgumentParser(description='narrated film audio build (see the docstring)')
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
T = fa.load_text(A + 'display.py', A + args.emph)
ND, EMPH = T['ND'], T['EMPH']

# ============================ EDIT HERE (1/3): SOURCES + SCRIPT ORDER ============================
TAKE = 'm1_t1'                                   # instrumental music take (stems4/htdemucs/<take>/)
PLAN = 'plan_m1.json'                            # its composition plan in audio/ (only for --map section names; optional)
CLIP_IDS = ['budget', 'onboarding']
SFX = ['dot', 'tick', 'whoosh', 'riser', 'hit', 'shimmer']
INTRO_SEQ = [('n1', .25), ('clip:budget', .3), ('n2', 0)]
BODY = [                                         # (section tag, placement sequence, source bars the bed loops)
    ('B1', [('n3', .25), ('clip:onboarding', 0)], (6, 7, 8, 9, 10, 11, 12, 13)),
]
OUTRO_SEQ = [('o1', .45), ('o2', 0)]
OUTRO_BARS = (14, 15, 16, 17)                    # outro bed bars (low-passed .45)
FINAL_BEATS = [80, 81, 82, 83]                   # the last hit
LEAD, TAIL = .3, .2                              # narration starts LEAD s into each section; bed runs >= TAIL s past it
# section changes then land .5-1.6 s apart (bed rounded to 2 beats), like a rap film's verse changes; anything longer
# is dead air
# ================================================================================================

F = fa.Film(work=WORK, out=OUT, fps=CFG.get('fps', 30))
G = json.load(open(A + 'grid.json'))
F.load_part('m1', f'{A}stems4/htdemucs/{TAKE}', G[TAKE]['T'], G[TAKE]['phase'])
if args.map: F.beat_map('m1', json.load(open(A + PLAN)) if PLAN and os.path.exists(A + PLAN) else None); sys.exit(0)
F.load_narration([k for k in ND if os.path.exists(A + 'narr/' + k + '.mp3')], A + 'narr/')
F.load_clips(CLIP_IDS, CL)
F.load_sfx(SFX, FX)

# ============================ EDIT HERE (2/3): ARRANGEMENT ============================
F.intro_ramp('m1', F.seq_dur(INTRO_SEQ) + .9 + .3)          # pads -> full instrumental, sized to the intro narration
F.addb('m1', range(16, 20), INST, 0, 1, 'drop')              # the drop (title slam)
for tag, seq, bars in BODY: F.loop_bed('m1', bars, LEAD + F.seq_dur(seq) + TAIL, INST, .1, 1., tag, even=2)
F.loop_bed('m1', OUTRO_BARS, LEAD + F.seq_dur(OUTRO_SEQ) + .55, INST, .45, 1., 'outro')
F.addb('m1', FINAL_BEATS, INST, 0, 1, 'final')
# ======================================================================================

F.layout()

# ============================ EDIT HERE (3/3): PLACEMENT + SFX ============================
intro_end = F.tag_dur('intro')
t = F.place_seq(INTRO_SEQ, max(.9, intro_end - .3 - F.seq_dur(INTRO_SEQ)), 'intro'); F.duck_seq(INTRO_SEQ, .8)
for tag, seq, bars in BODY: F.place_seq(seq, F.tag_start(tag) + LEAD, tag); F.duck_seq(seq, .8)
F.place_seq(OUTRO_SEQ, F.tag_start('outro') + LEAD, 'outro'); F.duck_seq(OUTRO_SEQ, .6)
F.sfx('hit', intro_end - .03, .6)
for k in [k for k, _ in INTRO_SEQ + [x for _, s, _ in BODY for x in s] if k.startswith('clip:')]:
    F.sfx('whoosh', F.place[k] - .35, .3); F.sfx('dot', F.place[k] - .05, .4)
for tag, _, _ in BODY: F.sfx('whoosh', F.tag_start(tag) - .3, .16)
F.sfx('whoosh', F.tag_start('outro') - .3, .16)
last_intro = INTRO_SEQ[-1][0]                    # held under whatever ends the intro (a line or a clip), then swells (C9)
F.riser(intro_end - F.dur(F.fx['riser']) + .1, F.place[last_intro] + F.cdur[last_intro[5:]] if last_intro.startswith('clip:') else F.narr_end(last_intro))
print('intro narration ends', round(t, 2), 'drop at', round(intro_end, 2), 'film', round(F.p / F.sr, 2), 's')
# ==========================================================================================

F.narr_lines(ND)
F.clip_lines(json.load(open(os.path.join(PROJ, 'sources', 'clips.json'))))
F.sort_lines()
F.render_stems()
F.resolve_emph(EMPH)
F.render_buses()
F.clarity()
F.auto_level(.5, 0)          # no rap vocal: narration/clips level to the reference rap vocal (-19.2 dB active RMS)
F.punchlines()
F.music_mix(('drop',))
F.master()
F.write_timeline()
if not args.no_qa: F.qa_report()
