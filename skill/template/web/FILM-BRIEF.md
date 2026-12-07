# Film brief · <film name>

This is the shot builders' brief, distilled from approved productions. The lead fills the **FILL** blocks before handing out work. Everything else is standing law: each rule is there because a draft was rejected without it. Shot builders read the whole brief, plus `kit.js`, `shotkit.js`, `film_example.js` and `components/README.md`.

## 1. What this is
> **FILL:**
> - who the film is for (name, role, company, one line on the company);
> - what it asks for (the offer, the price);
> - what it must make them do;
> - runtime and structure, e.g. "narrated intro → beat drop → rap with N real meeting clips → terms read over the agreement → call to action → end card".
>
> Source of truth for facts: <path to the brief / client note>.

The soundtrack is **finished and locked**: `final_mix.wav`. Every sung or spoken word has a timestamp in `data.js` (`TL`), and the full listing, with the clip windows at the bottom, is in `LINES.txt`. The lead regenerates it after every audio build with `python3 ~/.claude/skills/stopframe/workflows/lines.py --proj <PROJ>`, because a stale LINES.txt sends builders to the wrong times. Do not ask for audio changes. Build the picture to the words.

Earlier cuts were rejected for the reasons below. Do not repeat any of them:
- **Slow, with pauses.** Every second needs purposeful motion. No static hold longer than about 0.6 s.
- **Slop animation.** No simple bar charts, generic icons or clip-art.
  - Build **complex systems and real software UIs**: orchestration graphs, DevOps panels, calling agents, CRMs, chats and dashboards.
  - They are animated, fill the screen, and the camera flies through them.
  - Think Instagram reels: every shot is unique and flows into the next (match cuts, camera continuity, element hand-offs).
- **Vague on-screen fragments.** Every label is a complete, specific phrase: "250 past customers who stopped ordering", never "the 250". Nothing written "to sound smart".
- **Fake logos.** Use the **real, official logos** wherever a product is named (add each SVG to `assets/logos/` yourself; the skill ships none), plus the client's real logo and real photos.
- **Conveying nothing.** Each shot shows what the line *means* (the mechanism, the before and after), not a decoration next to it.

> **FILL:** any new notes from the client or director on this film.

## 2. Your assignment
> **FILL, per builder:**
> - Your file is `film_<x>.js`. Wrap everything in `if (!FILM || FILM === '<x>') { (() => { ... })(); }`.
> - Your range runs from `<anchor>` to `<anchor>`. Write both edges as data, e.g. `sec('V2').start - .1` to `CLIPBY.budget.start - .4`.
> - Neighbours: the previous file ends with an `<out>` transition at `<anchor>`, and the next begins with `<in>` at `<anchor>`.
> - Lines you own: `<ids>`. Clip windows inside your range, which must be left empty: `<ids>`.
> - Photos and UIs to use: `<list>`. Anything the lyric promises that must be seen: `<list>`.

## 3. The law (each rule cost a rejected draft)

1. **Anchor every edge and every hit to the data. Never hard-code seconds.**
   - The anchors are `LID('V2.3').start/.end`, `WT('V2.3', 'eight')` (a word's time; it matches the sung lyric spelling, or takes a word index), `sec('drop').start`, `CLIPBY.budget.start` and `clipWin('budget').start/.end` (a clip scene's window).
   - Offsets of ±0.05–0.4 s are fine.
   - The audio is re-timed between drafts (pauses tightened, lines rewritten), and every hard-coded scene broke each time.
2. **Hits land on the word that names them.**
   - A number counts up to land on its word, a UI cue fires on its word (`tm()`), and the camera arrives on the word (`camUI` keys).
   - A mismatch of more than about 0.4 s is a bug.
3. **No dead picture.**
   - Something meaningful moves in every frame: a camera drift, `bump(t)` on the beat, a counter, a cursor, live UI details.
   - `qa.py` flags anything still for 0.75 s or more. The only allowed holds are deliberate beats of 0.6 s or less.
4. **No gaps.**
   - Adjacent shots overlap by their transition: the next `t0` must be at or before the previous `t1`.
   - The first and last frames of your range are never blank paper.
   - A scene that throws in `build()` renders as nothing. Fix every JS error `render.py` prints.
5. **Caption band.** The global caption pill sits at the bottom, y ≳ 935.
   - Keep everything being read above y ≈ 915.
   - Under a dense UI, add `scrim(ly)` (shotkit.js) so rows never sit behind the pill.
   - Call `capHide(t0, t1)` only when the exact same words are already huge on screen.
   - Captions are hidden automatically over clips and over the sections named `drop` or `drop2`.
6. **Leave the clip windows empty.** `film_clips.js` owns each window: `clipWin('<id>').start` to `clipWin('<id>').end` (kit.js). That is `sec('clip:<id>').start - .12` when the clip has its own bed section (rap build), else `CLIPBY.<id>.start - .4` (intro clips, and every clip of a narrated film: `sec('clip:<id>')` throws there and the scene silently fails to build), to `clip.end + .22`. Always anchor on `clipWin()`. Hand in and out of it with a transition that meets its punch-in and zoom-through.
7. **Real software, one data set.**
   - Mount the components (`mountUI` / `uiShot`) or build a custom window (`mountCustom`) in the same style.
   - The same order ID, quantities, prices, customer and people appear on every screen, and each real person has one role only.
   - Patch a component's text with `patchText` when the lyric says a different number. `patchText` at build time only reaches **static** text: rows a component types or counts inside `update()` (chat messages, counters, typed prices) are rewritten every frame from the component's own data. For those, copy the component and change its data (`components/README.md`).
   - **The components are dressed with demo data** (the fictional Acme Robotics, Example Foods Ltd, Dana K., GRP-G2, Q-1042, SO-2001, $164.80, "Acme" in titles). In every real film, each mounted component must be re-dressed, then prove it with `python3 ~/.claude/skills/stopframe/scripts/render/textscan.py --proj <PROJ>` (lists the demo strings on screen; exit 1 if any).
8. **Complete, specific labels.** A label is a phrase a stranger understands: "chat replies sent after 6 p.m.", not "replies". Every number on screen carries its unit and what it counts.
9. **Facts only.**
   - Show only what the lyric or narration states, or what is obviously illustrative data inside a product mock. Nothing may contradict the lyric or what the client said on the calls.
   - Never name the client's vendor brands.
   - Problems are **missing systems**, never people failing: staff appear by role, never as the cause of a mess.
   - No emojis, no AI-generated faces, no "demo" slop.
10. **Deterministic only.**
    - No `Date` and no `Math.random`: use `rng(seed)`.
    - No CSS transitions or animations, no `requestAnimationFrame`, no timers.
    - `update(t)` is a pure function of `t`, and frames render in any order across 4 workers.
11. **Vary the transitions.** Use punch, whip-l/-r, rise, drop, swing, iris, zoom-thru, and hard cuts on the beat (`snap(t)`). Match the out of one shot to the in of the next, e.g. whip-l into whip-l, or a camera push that continues through the cut.

## 4. Files
`index.html` loads, in order: `film.config.js`, then `data.js`, the extra data in `FILM_CONFIG.data`, then `engine.js`, `common.js`, `kit.js`, `shotkit.js`, then `components/*.js`, and finally `FILM_CONFIG.films`: `clips.config.js`, `film_clips.js`, then the scene files. **Never edit `index.html`, `engine.js`, `kit.js`, `common.js`, `shotkit.js`, `ui.css` or `film_clips.js` per project.** They are the proven engine. Change behaviour in your own `film_<x>.js`, and change clip framing in `clips.config.js`.

`film.config.js` also holds `client` (name + real logo, shown by `UI_FlowGraph`). `clips.config.js` holds each clip's crop, meeting title and key words; a clip missing from it still renders, full frame, with a console warning.

> **FILL:** extra data files (e.g. `posts.js` with `POSTS`) and what they hold.

## 5. Toolkit
- **Scenes:** `S(t0, t1, (root, s) => { /* build DOM once */ return t => { /* every frame */ }; })`. A scene is displayed from t0 − 0.2 to t1 + 0.22.
- **Shot transitions:** `ly = layer(root)`, then `trans(ly, t, t0, t1, inKind, outKind, di, dout)`.
  - In: `cut fade zoom punch whip-l whip-r rise drop swing iris`.
  - Out: `cut fade zoom-thru shrink whip-l whip-r up down swing`.
- **Software UIs:**
  - Mount: `m = mountUI(ly, 'UI_Name', opts, W, H)`.
  - Drive: `m.comp.update(tm(t, [[tFilm, lt], ...]))`.
  - Fly: `camUI(m, t, [[t, cx, cy, zoom, rotX, rotY], ...])`. `cx` and `cy` are in the UI's own px, zoom 1 fits the whole UI, and you push to 1.6–2.6 on the part being sung about.
  - Or use `uiShot(t0, t1, 'UI_Name', opts, W, H, {inK, outK, map, cam, build})` from `shotkit.js`.
  - Sizes, opts and cue times are in `components/README.md`.
- **Type:**
  - `maskText(root, text, x, y, size, css, align).set(pIn, pOut)` · `big(root, html, x, y, size)`
  - `block(root, big, serif, mono)` · `chapterScene(t0, t1, label, title, serif)`
  - `wordsIn` + `setW` · `slam(el, t, tWord)` · `strike(el, p)` · `typeOn(el, text, p)`
- **Motion:** `rise(el, p, {y, blur, x, s})` · `leave(el, p)` · `E.io/io5/out/out4/expo/in/soft` · `P(t, a, b)` · `kf(t, keys, ease)` · `camS`/`camWrap` for a screen-space camera.
- **Beat:** `snap(t)` gives the nearest beat, `beatPulse(t)` a 0..1 kick, `bump(t, amt)` a scale bump; also `rmsAt(t)` and `bandsAt(t)` (24 bands).
- **Punchlines:** entries in `TL.emph` automatically drive the caption accent (e1–e3) and a picture hit (`punch`, `flash`, `shake`) at `slam`. Build your own visual landing on the same word.
- **Assets:**
  - `LG('<name>', h)` gives an official logo you added to `assets/logos/<name>.svg`; `CLIENTLOGO(h)` gives the client's logo from `film.config.js`.
  - `photo(root, file, x, y, w, h)` places a real photo from `assets/img/`.
  - `seqImg` + `setSeq(img, clipId, frame, n)` show real meeting footage (30 fps JPEGs).
  - `ringSvg`, `checkRow`, `toggle`, `pill`, `dayCells`, `isoCube` are small proven widgets (common.js).
  - `countTo(el, t, t0, t1, a, b, fmt)` counts a number.
  - `inUI` and `pulseRing` point at things inside a mounted UI.

## 6. Look
- **Background:** light warm paper (already drawn), with a slow camera drift and grain on the whole frame.
- **Colour:** ink #141417 and accent #FF5B2E. The status colours are in `ui.css`: ok #22A06B, warn #F5A524, err #E5484D, info #3B82F6, vio #7C5CFF, chat #4F5BD5.
- **Type:**
  - Display: `IT` (Inter Tight) 700, letter-spacing −.045em, class `t`.
  - Emphasis: italic serif `IS` (Instrument Serif), class `sf`.
  - Labels: mono `JBM` uppercase, class `mono`.
- **Fill the frame (1920×1080).** Kinetic type can be huge, 160–320 px.
- **Cards:** class `card`, white with a soft shadow.
- **Photos:** `.ph` (22 px radius, soft shadow).
- **Logos:** `assets/logos/` starts empty. Add each product's official SVG (from the brand's press kit), never a redraw. A wide wordmark is cropped to its glyph or kept wide.

> **FILL:** the photos in `assets/img/` and what each one shows, plus any files that must never be used (e.g. screenshots showing vendor logos).

## 7. Tempo (from an approved 5:40 cut)
- **Pace:** 68 scenes in 5:40, about **12 shots a minute**. The median shot is 5.0 s (p10 2.8 s, p90 8.5 s); the longest, 20 s, is a UI tour with a moving camera.
- **Inside a shot, the camera moves on every line.** It lands on the word the line is about, then drifts until the next word pulls it on.
- **Every line gets a new visual idea**, or a new camera target in the same UI. A shot that outlives its line becomes wallpaper.
- **Beat drops:** type slams, `snap()` hard cuts, with no caption.
- **Clips:** punch in and zoom out through, with the beat low underneath.
- **Punchlines:** the audio drop-out, the caption accent and the picture hit all land on one frame.

## 8. Test (must do before reporting)
Render only your file, plus captions. This prints every JS error; fix them all:

```
python3 ~/.claude/skills/stopframe/scripts/render/render.py --proj <PROJ> --film <x> --times 12.0,12.5,...
```

Build contact sheets across your **whole range** at 3–6 fps. Every tile is labelled with its time and the line and word being sung at that frame. **Look at every sheet** with the Read tool:

```
python3 ~/.claude/skills/stopframe/scripts/render/sheets.py --proj <PROJ> --film <x> --start <t0> --end <t1> --fps 4
```

For anything suspicious, re-run at `--fps 30` over a 1 s window.

Check for:
- overlaps and clipped text;
- empty or dull frames, and holds of 0.6 s or more;
- vague labels;
- content colliding with the caption band;
- hits that are early or late against the word shown under the tile;
- transitions that pop instead of move.

Iterate until each frame looks like a premium product film.

After the full render, the lead runs `qa.py`, which scans the whole film for EMPTY and STILL. Every STILL gets fixed.

In one approved 5:40 cut, `qa.py` flagged 13 EMPTY samples, and every one was deliberate:
- the opening title building up from paper (0–0.9 s);
- light, outline-only or small elements in the middle of a build (2.3, 31.3 and 46.4 s);
- a solid accent-colour field on the beat drop (34.3 s): a flat colour has no "ink";
- the end card fading out (337.6–340.2 s).

Any other EMPTY is a gap or a scene that failed to build.

To reproduce one frame of the full render exactly, use `render.py --frames 3000,3001`, which renders at t = i/30. A rounded `--times` value can show the neighbouring clip frame.

## 9. Report
Give your shot list as one row per scene:
- the time range, written as the anchor expressions **and** the resolved seconds;
- what is on screen;
- which lyric it illustrates;
- its in and out transitions.

Then list anything you could not do and why.
