# Storyboard, section A, the rest, and the scene rules

## Contents

0. [The order](#0-the-order)
1. [The storyboard](#1-the-storyboard-one-row-per-spoken-or-sung-line)
2. [The scene rules](#2-the-scene-rules-every-shot-checked-by-builders-checkers-and-the-craft-lens)
3. [Building the scenes in parallel](#3-building-the-scenes-in-parallel)
4. [LINES.txt](#4-linestxt-after-every-audio-build)

## 0. The order

The full workflow is in `00-workflow.md`. For the picture it runs:

1. **Make the storyboard.** Show it to the director **as text**, section by section, and get their yes. Never build before the director has seen the story: a film built first was sent back.
2. **Make section A:** the first part of the film (`00-workflow.md` §2), fully voiced, scored and animated.
3. **Perfect section A with the director.**
   - Show it and fix only what they point at. Repeat until they say it is right.
   - Section A becomes the **bar** for the rest of the film, together with your benchmark film.
4. **Make the rest of the film** in parallel parts, each matching section A.
5. **Run the critic** on the whole film (`09-critique-loop.md`).
6. **Fix the rest of the film,** render at 60 fps, and show the director.

Section A is never rebuilt after approval. In one 15-minute roadmap, parts 2 to 4 reused part 1's rendered 60 fps frames untouched; only its voice was redone when the narrator changed.

## 1. The storyboard (one row per spoken or sung line)

`PROJ/STORYBOARD.md`:

```
| line | words that trigger | on screen (specific) | UI / asset | camera | transition in/out | payoff word |
|------|--------------------|----------------------|------------|--------|-------------------|-------------|
| B2.3 | "eight" "gone home" | Acme support desk as-is: 20:04 customer message; night clock races; 09:12 reply | UI_WhatsAppDesk asis | push on timestamps 1.8x | whip-l / zoom-thru | "next morning" → reply lands |
```

- **One visual idea per line, and never the same visual twice.**
  - Vary layouts: one quote layout used 14 times and 25 typewriter reveals read as AI-made.
  - One 5:40 pitch had about 70 distinct shots.
  - The same scene sent into the same component twice was flagged; every shot must be unique.
- **Every system named appears as its real UI.** Every concept gets a diagram that **builds** as the words explain it.
- **Callbacks** make it feel written: a grid returns as a ranked list, a portrait becomes the clip.
- **Where a line states a fact, the screen shows it concretely,** with the client's own data.
- **Enumerations:** each item lands on its word.
- **Readability:**
  - at most 4 swimlanes in a diagram;
  - section dividers hold for 1 s on their own beat;
  - give footnotes at least 3.5 s;
  - end on a face (the director's close), then the lockup for about 2 s.

## 2. The scene rules (every shot, checked by builders, checkers and the craft lens)

These are directors' notes, turned into rules. Each one cost a rejected cut. The principles behind them are in `01-principles.md`.

1. **The bar is the benchmark film and the approved section A, and better.** One director's note asked for fewer placeholders, fewer skeletons, more things filled in on the screen, and a more sophisticated UI that feels like a software product demo.
   - Builders study the benchmark's scene code and its 1 fps contact sheets before writing a line.
2. **Real everything:**
   - real software UIs (`components/`), real logos (Wikimedia, or the client's site), real photos of the client's people and places;
   - complex motion graphics with continuity and flow.
   - "Simple illustrations", a list followed by a simple slide bar, and anonymous brand tiles were all rejected: "Use real images. Use real logos."
3. **No placeholders.** No skeleton rows, grey bars, empty tiles, "TBD" chips, dashed "New builder" cards, letter avatars or `[first name]`.
   - If a value is unknown, design the shot without it.
   - Sample values carry a "SAMPLE" or "est." tag.
4. **The camera moves with purpose and settles.**
   - Fly to the thing named, ease in, then **settle**: a micro push of 1 to 2% at most (`PUSH=.012`).
   - No unmotivated drift or rotation (a director's note: "the camera angles are moving"). 3D tilt only on entrances. No orbit, and no beat bump on holds.
   - Zoom 1.6 to 2.6 into the row being named.
   - **Cap the zoom** so the widest element plus its labels stays inside the frame (one film capped it at 1.19).
5. **Natural shakes only:** damped, about 6 px or less, gone within .35 s, and only on BIG punchlines. "The shakes are extremely good, but the shakes are also unnatural at some point." Never shake ordinary beats.
6. **No double exposure.**
   - No crossfade that stacks two shots, no title drawn twice, no ghosted word, no ghosted brand line.
   - Use clean changes instead: pan-strips, push-throughs, an opaque paper sheet for every wipe, and hard cuts on beats (`06-visual-system.md` §10 `tr()`, `edge()`).
   - Side panels dock beside a UI; they never float over it.
   - The outgoing shot runs until the incoming one has landed underneath.
7. **Smooth at 60 fps:** every move eased, and no one-frame pops (`hitS()`). Judge motion only on a 60 fps render.
8. **96 px title-safe margin** on every edge, and nothing important under the caption band (y > 915).
   - One final cut still clipped a company name, a dollar figure and a heading at the edge, until an edge scan caught them.
   - Elements leave the frame completely or stay fully inside it. A card stuck half off-screen was a rejected frame.
9. **No money count-ups.** Money hard-cuts to its final value on its word.
   - Viewers pause on money slides, and a paused count-up shows a wrong in-between value like "12.3%" or "$4.79".
   - Non-money counters may roll only when synced to speech: an odometer that locks on the spoken digits ("4,000 on 'thousand', 4,600 on 'hundred', lock on 'forty-two'").
   - Never show a bare 0 as a result, and never show "$0" before its count.
   - A director card once stepped a revenue bar between two values mid-word. Step it on the word.
10. **No gauges, dials or bar-chart "slop".** Show real cards, real tables and the real product.
11. **Screen state = real state.**
    - Drafted is not sent: give drafts a light fill, a dashed border and "draft, not sent". Never show "✓ connected", "SENT" or "APPROVED" before it happened.
    - AI never replies to buyers on its own: "drafted, waiting for the rep" or "ready to send". A person presses send.
12. **One data set across every screen.**
    - The same customer, item, prices and IDs everywhere. Example for Acme: one customer (Northwind Foods), one item (the AR-7 picking arm), $48,200 list, $45,900 floor, quote AQ-2026-0412. One pitch showed 200, 220 and 240 units, three quote IDs, and prices above and below the floor in one "end to end" order.
    - Staff by role only. Each real person gets one role. Never name 2 vendor brands together. Labels are complete phrases.
13. **Never invent results.** Pilot metrics are targets or definitions. Ballparks are "est.". Example answers are tagged "Example answer · sample data". Use product categories, not real vendor logos with made-up numbers. Show review gates, never a rising budget line that implies a fee rise.
14. **Digest holds keep moving.** A deliberate pause after a big idea is held with a slow push and music rising, never a frozen frame (QA flags STILL ≥ .75 s).
15. **Music and picture move together.** One director's note: "The background music is not syncing with the visuals." Cut on beats (`snap()`), and land payoffs on downbeats.
16. **Anchor every edge to the timeline:** `LID`, `WT`, `sec`, `clipWin`. Never bare seconds.
    - The engine shows every scene .2 s early, so a `cut` entrance must stay hidden until its own start, or blank paper shows at the seam.
    - After any script change, a `WT()` on a reworded word renders nothing: re-anchor, and render with `--strict`.

## 3. Building the scenes in parallel

- **Split** the film into parts at clip or section boundaries. One builder per part owns its own `film_<x>.js`.
  - One 5:40 pitch used 4 to 5 builders. One 15-minute roadmap used 7 for parts 2 to 4.
  - **On an 8 GB machine, run at most 2 agents at a time,** unless the director opts into a Workflow and nothing else heavy is running. Agent and Workflow settings: `12-claude-settings.md`.
- **Each builder gets:**
  - `FILM-BRIEF.md`, updated for **this** version. One film reused an older version's brief byte for byte, and it still said "6-minute";
  - `LINES.txt`, with the punchline list;
  - its storyboard rows;
  - its range as anchors ("from `clipWin('hours').end` to `clipWin('ops').start`"), never absolute times;
  - the component list;
  - **the scene rules above, verbatim**;
  - the benchmark and section A as the bar;
  - a deadline.
- **Each builder renders its whole range at .33 s steps and looks at every frame before reporting.** Then a checker renders without `--film` (clips and captions included) at .25 s and fixes what it can. Then you run the **seam pass**: every boundary at .1 s, full render, `qa.py`, sheets (`08-render-qa-delivery.md` §4).
- **Insert new sections into a locked film as opaque layers.** Re-anchor the neighbouring old shots to hand off underneath (`sec('I3').start/end`), and leave the old files otherwise untouched. One pitch added narrated interludes this way. Or make a separate receipt short instead of re-cutting an approved film.
- **Optional beats are data toggles,** read by both the audio build and the scenes, so dropping a beat rebuilds cleanly (for example a `gate_line` flag).
- **Workflow launch** (opt-in only): `workflows/shots.js`, args in `workflows/README.md`. Check it offline with `dryrun.mjs` first. Without opt-in, use the Agent tool with the same brief.

**Before you launch the builders:**
1. The audio is built and locked, and `LINES.txt` is fresh (`lines.py --check`).
2. `STORYBOARD.md` is written and the director said yes.
3. `FILM-BRIEF.md` is filled for this film and version.
4. New components are built first (`06-visual-system.md` §6) or listed as a part's files.
5. `film.config.js` has the client logo, and `clips.config.js` has every clip's crop, title, key words and treatment (camera-on / audio-only / director card).

## 4. LINES.txt (after every audio build)

```bash
python3 $SKILL/workflows/lines.py --proj PROJ            # web/timeline.json -> web/LINES.txt
python3 $SKILL/workflows/lines.py --proj PROJ --check    # exit 1 if missing or stale
```

It lists every line (id, start–end, speaker, display text, each word with its time), the sections, the clip scene windows, and the punchline list. Builders, checkers and critique lenses all plan from it.
