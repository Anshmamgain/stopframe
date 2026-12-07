---
name: stopframe
description: Make a premium narrated film from a brief: a pitch, a sales film (VSL), an explainer, a roadmap, a monthly report or a short "receipt". It writes the script, voices it (Gemini Iapetus by default), makes the music and sound effects, mixes them, builds every scene as HTML in a cut-paper look or with real software screens, critiques the cut with a panel of agents, and renders it frame-exact at 1920x1080, 60 fps. Use it whenever someone wants a video, film, VSL, explainer, pitch film, product film, report video or "a film like the paper ones", even if they never say "vox". It holds the principles (pace, density, motion, beats and SFX, captions, the quality bar), the 7-step workflow (script, first 30 seconds, feedback, whole film, critique, Claude settings, ultracode with Opus 5.5) and the lessons from every rejected cut.
---

# stopframe: a film from a brief, at studio quality

**The bar:** a viewer cannot tell agents made it. A narrator, music made for the cut, a sound on every landing, a real story, and a new picture on a spoken word every 1 to 2 seconds, at 60 fps.

**This skill is learnings, not a template.** Never copy an example's sections, timings or shots. Copy the reasoning. Read `reference/01-principles.md` and `reference/10-lessons.md` before your first film: every rule there exists because a cut was rejected without it.

## The order (fixed)

```
script (the director's yes) ─► first 30 s ─► feedback until yes ─► whole film ─► critique ─► fix ─► 60 fps render ─► yes ─► delivery
```

Full detail: `reference/00-workflow.md`. Settings, ultracode and Opus 5.5: `reference/12-claude-settings.md`.

**The director** is the person who owns the film and approves each step (usually the user). **The client** or **the viewer** is who the film is for.

## Before you start

- [ ] Keys are set (`.env.example` lists them): environment variables or `~/.config/stopframe/.env`. Never print a key; never copy one into the project.
- [ ] `python3 $SKILL/scripts/new_project.py <film folder> --name "<Film>" --fps 60`, then `$PY $SKILL/scripts/audio/selftest.py`.
- [ ] Free disk: 1 GB per film minute at 60 fps, plus 3 GB. Check `df -h`.
- [ ] On an 8 GB machine: at most 2 background agents and 6 render workers during heavy work.
- [ ] Build in the film folder, never in a temp or scratch folder. Copy `claude/CLAUDE.md` from the repo into it.

`SKILL=~/.claude/skills/stopframe`, `PROJ=` the film folder, `PY=${STOPFRAME_PY:-python3}`.

## The per-phase checklist

Tick every box before moving on. Load the reference named in each heading.

### 1. Brief and sources (ref 02)
- [ ] Name the film type with the director (pitch, roadmap, report, receipt, explainer, VSL) and what "yes" means. Write `FILM-BRIEF.md`.
- [ ] Load every source: calls, transcripts, documents, the product, the numbers.
- [ ] The director's asks, numbered and verbatim.
- [ ] `QUOTES.md`: exact words, machine-checked as substrings (`scripts/sources/find_quote.py`). Not found means not said.
- [ ] A call table: camera on or audio only, per call.
- [ ] A truth table with gates and pre-written alternates. Audit the data source itself.
- [ ] A do-not-use list: private remarks, asides, two vendor brands in one breath, anyone who did not agree to appear.

### 2. Story and storyboard (ref 03 §1 to 4, ref 07)
- [ ] Teach first; the offer is the end of the lesson.
- [ ] Answer the director's asks in their order. For each system or idea: the problem today, the thing, how it works, what it is worth.
- [ ] Do not retell what the viewer knows. Do not repeat a beat.
- [ ] One canonical table (order, dates, prices, names) written before the script.
- [ ] Money last. The call to action is spoken and lands on the final hit.
- [ ] Length follows the content.
- [ ] **The storyboard goes to the director as text, section by section. The director says yes before anything is built.**

### 3. Script and humanize (ref 03 §5 to 9)
- [ ] Long joined sentences: thoughts joined by "because", "but", "so", "and". The music and the cut turn on the joining word.
- [ ] De-slop, humanize with the film's context, then a hand pass: metaphors, reveal pauses, "not X but Y", verbless lines, a narrator speaking for a real person.
- [ ] Every line true today; numbers that survive division; no em dashes.
- [ ] Captions (`ND`) use numerals; spoken text (`NS`) spells numbers and spaces acronyms.
- [ ] **The director reads the full script before anything is voiced.**

### 4. Voice, music, SFX (ref 04)
- [ ] Narrator: Gemini Iapetus, batched, tempo 1.2. Check your quota before a long voice job. Change tempo from saved batches, with no new calls.
- [ ] The style instruction is never spoken. Listen to whole files.
- [ ] Names: 2 or 3 pronunciations of the first line; the director picks.
- [ ] ElevenLabs narration only with confirmed credits. Diff the spoken text before each call.
- [ ] One narrator. Never the director's or the client's clone.
- [ ] Music takes generated, scored on the vocal stem, the winner arranged to the picture.
- [ ] Transcription-check every line.

### 5. Clips and people on camera (ref 02, ref 06)
- [ ] Said on camera: use the video. Audio only: the real photo, labelled "<date> call · audio only", a real-RMS waveform.
- [ ] Never one call's audio under another call's picture.
- [ ] Cut on exact words, jump-cut fillers, clips of 10 s or less, the right speaker from frame 1 (`cut_clips.py --check`).
- [ ] A person on camera only where the director decides: 50 to 60 words in total, a framed card, never full frame.

### 6. Audio build (ref 05)
- [ ] `build_narration.py` (narrated) or `build.py` (rap). 32-bit float, a linear-or-fail master, sidechain, digest tails.
- [ ] No dead air except planned holds. The music moves with the voice and the picture.
- [ ] The closing line lands on the final music hit. Master -14 LUFS, -1.5 dBTP.
- [ ] `workflows/lines.py` after **every** build.

### 7. Section A, the first 30 seconds (ref 06, ref 07, `reference/vox/`)
- [ ] Study the bar first: the director's reference film, its sheets, its scene code.
- [ ] The scene rules, every shot (`01-principles.md` §3 and §4): three layers; one purposeful camera move that settles; a word-synced hit; no placeholders; no double exposure; no crossfade; damped shakes on BIG punchlines only; 96 px margin; no money count-ups; no gauges or plain bar charts; screen state is real state; one data set; every edge anchored to words.
- [ ] Paper look: cut-outs with hard shadows, tape, pen marks; paper lands in 12 fps steps; camera and type stay smooth at 60 fps.
- [ ] Render section A at 60 fps. QA: holds, edges, text, contact sheets (ref 08).
- [ ] **Show it. Fix only what the director points at. Repeat until yes.** It is now the bar and is never rebuilt.

### 8. The whole film (ref 07)
- [ ] Parts at section boundaries; one builder per part with the updated brief, its storyboard rows, anchors, the scene rules verbatim and section A as the bar.
- [ ] Ultracode on: `workflows/shots.js`. Off: one Agent per part, at most 2 at a time on a small machine.
- [ ] Each builder checks its range at 1 s, 0.5 s, then 0.1 s at cuts. A checker renders with clips and captions. You do the seam pass at 0.1 s.

### 9. Critique (ref 09)
- [ ] Once per full cut, on the director's go: 1 fps sheets, 2 s stills, `LINES.txt`, the director's notes verbatim.
- [ ] Seven lenses (viewer, script, concepts, order, craft, clips, client), about 20 minutes in total. Ultracode on: `workflows/audit.js`, then `collect.py`.
- [ ] A judge writes `CHANGES.md`: a score, at most 25 ranked items, the canonical table, and **what must not change**.
- [ ] The director gets the verdict and the must-fix list in under 100 words, and decides.

### 10. Fix and render (ref 09 §5, ref 08)
- [ ] Voice and clips first, then the audio build, then one fixer per part (`workflows/fix.js`), checkers, the seam pass.
- [ ] Grep anchors on changed lines. Render at 60 fps with `--strict` in the background; resume with `--skip-existing`. Patch only the fixed shots.
- [ ] To cut a segment, reuse frames (links, a blend, the audio cut), with no re-render.
- [ ] QA again, plus a transcription check on the final mix. Frame 0 shows a title.

### 11. Encode and deliver (ref 08, ref 11 §9)
- [ ] Master CRF 17, a share copy, and for short films a 720p chat copy under 16 MB.
- [ ] Long films: a static HLS page on your own site, tested in a browser.
- [ ] Keep the master, or its frames.
- [ ] Private numbers only to the decision-maker.
- [ ] **Nothing goes to the client until the director says yes to the exact message.**
- [ ] Tell the director in under 100 words: length, what changed, what is left for their call, the link.

## Quick commands

```bash
SKILL=~/.claude/skills/stopframe; PROJ=~/films/acme-explainer; PY=${STOPFRAME_PY:-python3}; export FILM_PROJ=$PROJ
python3 $SKILL/scripts/new_project.py $PROJ --name "Acme explainer" --fps 60 && cd $PROJ && $PY $SKILL/scripts/audio/selftest.py
python3 $SKILL/scripts/sources/find_quote.py "<words they said>"                       # ref 02
python3 $SKILL/scripts/sources/cut_clips.py && python3 $SKILL/scripts/sources/cut_clips.py --check
$PY $SKILL/scripts/voice/gemini_tts.py --lines audio/display.py --var NS --batch 1500 --tempo 1.2 --dry-run   # ref 04
$PY audio/build_narration.py && python3 $SKILL/workflows/lines.py --proj $PROJ           # ref 05
python3 $SKILL/scripts/render/render.py --proj $PROJ --fps 60 --times 4,4.5,5             # stills
python3 $SKILL/scripts/render/sheets.py --proj $PROJ --start 0 --end 30 --fps 1            # contact sheets
python3 $SKILL/scripts/render/render.py --proj $PROJ --qa-sample && python3 $SKILL/scripts/render/qa.py $PROJ/work/qa4 4
python3 $SKILL/scripts/render/textscan.py --proj $PROJ
python3 $SKILL/scripts/render/render.py --proj $PROJ --fps 60 --workers 6 --strict        # full render (background)
python3 $SKILL/scripts/render/encode.py --proj $PROJ --fps 60 --name acme-explainer-v1 --whatsapp
```

Each script's `--help` has the full options.

## Reference map

| File | Holds |
|---|---|
| `reference/00-workflow.md` | The 7 steps in detail: script, first 30 s, feedback, whole film, critique, Claude settings, ultracode with Opus 5.5 |
| `reference/01-principles.md` | **The quality bar, pace, density, motion, beats and SFX, music, captions, story, truth, the 12 checks** |
| `reference/02-brief-and-sources.md` | Sources, quote file, call table, truth table, clip rules, people on camera |
| `reference/03-story-and-script.md` | The brief, story shapes, concept writing, humanize, ND/NS, pacing, punchlines |
| `reference/04-music-and-voice.md` | Choosing the narrator, the Gemini recipe, ElevenLabs, music takes, SFX |
| `reference/05-audio-build-and-mix.md` | The audio engine, arrangement, mix, punchline ops, master, QA |
| `reference/06-visual-system.md` | Engine, timing helpers, camera, transitions, components, captions, clip scenes |
| `reference/07-storyboard-and-shots.md` | The storyboard, the scene rules, parallel builds, `LINES.txt` |
| `reference/08-render-qa-delivery.md` | Machine rules, 60 fps render, hung frames, frame-reuse cuts, QA, encode, HLS, the cloud renderer |
| `reference/09-critique-loop.md` | The lens critique: inputs, 7 lenses, the judge, `CHANGES.md` |
| `reference/10-lessons.md` | Every failure and its rule |
| `reference/11-platforms.md` | Gemini, ElevenLabs, OpenAI, tl;dv, Chromium, ffmpeg, delivery, quotas |
| `reference/12-claude-settings.md` | Settings file, model and effort per phase, ultracode, agents, prompts, budget |
| `reference/vox/look.md` | **The paper look:** its laws, the banned list, 10 checks, re-skinning for a brand |
| `reference/vox/film.md` | The paper look as video: `kit/film/paperkit.js`, the `seek(t)` pattern |
| `reference/vox/motion.md`, `components.md`, `scenes.md` | Moves and numbers, pieces with HTML, the scroll-story engine |
| `workflows/README.md` | shots, audit and fix workflows (ultracode), collect, lines, dryrun |

## Working rules

- **Show first.** Open the newest cut before launching anything new. Never run long agent loops without the director's go.
- **Updates under 100 words:** what is built, what is not, one ask. Clock-time ETAs split by phase.
- **Ask only what changes the film:** film type, whether a promise is literally true, private numbers, where a person appears on camera. Batch the questions.
- **Parallel by default,** within the machine limits.
- **Never send** anything to the client without the director's yes on the exact message.
- **Log decisions** in the film folder: `NOTES-<date>.md` for the director's notes, `BUILDERS.md` for the rules they became.
