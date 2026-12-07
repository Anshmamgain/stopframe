# Visual system: engine, kit, camera, transitions, components, captions, clips

This doc covers the template engine (`template/web/`). The paper look (the Vox desk) has its own docs in `reference/vox/` and its own kit in `kit/`. The motion, density and caption principles behind these rules are in `01-principles.md`.

## Contents

1. [Architecture](#1-architecture-deterministic-html-renderer)
2. [Timing: always from the data](#2-timing-always-from-the-data)
3. [Camera and keyframes](#3-camera-and-keyframes)
4. [Transitions](#4-transitions-vary-them-cut-on-beats)
5. [Design language](#5-design-language-the-templates-light-theme)
6. [Component library](#6-component-library-templatewebcomponents)
7. [Captions](#7-captions-enginejs)
8. [Meeting clip scenes, audio-only scenes, the director card](#8-meeting-clip-scenes-film_clipsjs--clipsconfigjs)
9. [Punchline picture hits](#9-punchline-picture-hits-engine)
10. [The helper kit](#10-the-helper-kit-what-to-reach-for-all-global)

## 1. Architecture (deterministic HTML renderer)

- `web/index.html` loads, in order (never edit it; everything per project goes in `film.config.js`):
  1. `film.config.js`: `window.FILM_CONFIG = {title, client, data, components, films, captionFilter?}`
  2. `data.js` (window.TL timeline, window.AU audio envelopes, written by the audio build)
  3. `FILM_CONFIG.data`: optional extra data files (a per-day stats series, a map grid)
  4. `engine.js` (math, easing, scenes, captions, punchline hits, grain), `common.js` (small widgets), `kit.js` (timeline lookups, camera, transitions, type, clips), `shotkit.js` (the proven shot helpers, §10)
  5. `components/<name>.js` for every name in `FILM_CONFIG.components`
  6. `FILM_CONFIG.films` in order: `clips.config.js`, `film_clips.js`, then your `film_a.js … film_e.js` (and `film_example.js`, which only runs on the demo timeline or with `?film=example`)
- `FILM_CONFIG.client = {name, logo: 'assets/img/<client>.svg', aspect}` is the client's real logo, used by `UI_FlowGraph` and `UI_Memory` ("your CRM"). `captionFilter` (default: every line except clips) picks which lines get the caption pill.
- Each film file is wrapped in `if (!FILM || FILM === 'x') { (() => { … })(); }`, so `render.py --film x` builds only that part (plus captions). Keep helpers inside the IIFE: a top-level `const` that clashes with a global is a SyntaxError that drops the whole file.
- Open `web/index.html?t=52.3` (or `?film=b&t=52.3`) in a browser to look at one frame by hand.
- `new_project.py PROJ --update-core` refreshes the engine files (index.html, engine/kit/common/shotkit/film_clips, ui.css, harness.html, components, fonts, logos) of an existing project from the skill. It never touches `film.config.js`, `clips.config.js`, your `film_*.js` or `data.js`.
- **Scenes:** `S(t0, t1, (root, s) => { build DOM once; return t => update(t) })`. A scene is visible from t0 − .2 to t1 + .22. Build errors are caught per scene: one broken scene logs `scene build <t0>: <msg>` and the rest render.
- `window.renderAt(t)` runs, in order:
  1. camera drift + punchline punch/shake/flash;
  2. all visible scenes;
  3. captions;
  4. grain.

  `render.py` calls it per frame, then awaits `window.WAIT()`, so image-sequence frames (meeting clips) are decoded before the screenshot.
- **Deterministic only:** no `Date`, no `Math.random` (use `rng(seed)`), no CSS transitions or animations, no requestAnimationFrame. Every visual is a pure function of t.

## 2. Timing: always from the data

| Helper | Returns |
|---|---|
| `LID('V2.7')` | the line object `{start, end, words[], cap[]}` |
| `WT('V2.7', 'eight')` | the time of that sung word (prefix match on the lyric spelling; or an index) |
| `sec('clip:ops')` | `{start, end}` of a section |
| `CLIPBY.ops` | `{start, end, dur, frames, who, role, date, text}` |
| `clipWin('ops')` | `{start, end}` of the clip **scene** exactly as `film_clips.js` draws it (clip section start − .12, else clip start − .4; to clip end + .22). Anchor every hand-off into or out of a clip on it: in a narrated build there is no `clip:<id>` section and `sec('clip:<id>')` throws |
| `snap(t)` | the nearest beat |
| `beatPulse(t)` | a 0..1 decaying kick |
| `bump(t, amt)` | a scale bump |
| `rmsAt(t)` / `bandsAt(t)` | audio-reactive values |
| `tm(t, [[tFilm, lt], …])` | film time → component local time (piecewise linear, slope 1 outside) |
| `kf(t, [[t, a, b, …]], ease)` | eased keyframes for camera and anything else |

**Never write an absolute second** except small offsets (±0.05 to 0.5). Scene edges hard-coded in seconds once let old shots cover moved clips after a re-time. Before every render, run `grep -nE "\b[0-9]{2,3}\.[0-9]+" film_*.js` and justify every hit.

## 3. Camera and keyframes

- `mountUI(root, 'UI_Name', opts, W, H)` mounts a component at native size into a 3D stage. `fit = min(1840/W, 1000/H)`.
- `camUI(m, t, [[t, cx, cy, zoom, rotX, rotY], …])` flies to (cx, cy) in the UI's own pixels:
  - zoom 1 fits the whole UI;
  - 1.6 to 2.6 pushes into the detail being spoken;
  - rotX/rotY give 3D tilt entrances (6 to 12°).
- Keyframes are eased with `E.io` by default. `CAM_CY = 505` keeps focus above the caption band.
- **Pattern for a UI shot:**
  1. Fly in with a tilt.
  2. Settle on the element named by the first key word.
  3. Glide to the next element on its word.
  4. Pull back for the reveal.
  5. Exit with a transition that matches the next shot's entrance.
- Each shot has one continuous camera move plus a word-synced hit. A shot that holds still reads as a slide.
- **Drive the component's own clock** with `m.comp.update(tm(t, keys))`, so its internal cues land on words, for example `[[WT('V7.1','sends'), .3], [WT('V7.2','replies'), 1.7]]`.
- The camera rules for every shot (settle, ≤ 2% push, zoom caps) are in `07-storyboard-and-shots.md` §2.

## 4. Transitions (vary them; cut on beats)

- `trans(layerEl, t, t0, t1, in, out, di=.45, dout=.35)` on a `layer(root)`
  - in: `cut fade zoom punch whip-l whip-r rise drop swing iris`
  - out: `cut fade zoom-thru shrink whip-l whip-r up down swing`
- Adjacent shots overlap by their transition: the next t0 is ≤ the previous t1.
- Whips pair (out whip-l → in whip-l).
- **Match cuts are the premium move:** the element carries over. In one film, a portrait flew onto the clip panel and dissolved into the call footage.
- **Never cross-fade two full shots.** A `fade` out over a `fade` in is the double exposure directors reject as "animation overlaps". Between full shots, use a pan-strip, a push-through, an opaque paper sheet or a hard cut on the beat (`tr()`/`edge()`, §10). Keep `fade` for elements inside one shot.

## 5. Design language (the template's light theme)

This is the template's default look, proven over many films. Treat it as a default, not a rule: a client can have its own palette and type. What carries over is the craft in `07-storyboard-and-shots.md`. For the paper look, see `reference/vox/look.md`.

- 16:9 at 1920×1080, light warm paper, reel-style motion: every shot unique and flowing into the next, filling the frame. A dark theme that looked like "an animated website" was rejected.
- **Background:** warm paper `#F2EEE7` (radial vignette), subtle grain at 3%.
- A report film used a brighter paper (`#F8F5EF`), a full-colour flood per chapter, three layers in every frame and type up to 400 px, with text at least 28 px after zoom.
- **Colours:** ink `#141417`, accent `#FF5B2E`; status colours: ok `#22A06B`, warn `#F5A524`, err `#E5484D`, info `#3B82F6`, violet `#7C5CFF`, WhatsApp `#1FA855` (all in `ui.css`). The accent (also as `rgba(255,91,46,…)`) is hard-coded across index.html, ui.css, common.js, kit.js, film_clips.js and the components. A different brand accent is a find/replace over the whole `web/` folder, never `--acc` alone.
- **Type:**
  - IT (Inter Tight), 700 for display, letter-spacing −.045em, 120 to 400 px for kinetic type;
  - IS (Instrument Serif italic) for emphasis words ("people problem", "wrong", "answer.");
  - JBM (JetBrains Mono), uppercase, .14em letter-spacing, for labels.
- **Cards:** white, radius 22, shadow `0 30px 80px rgba(20,20,23,.14)`.
- **Windows** (`.win`) have a title bar with traffic-light dots. Hide the `.demo` badge (`noDemo(m)`). Use neutral window titles (`acme / price-desk`); never show your own company's domains in a client's UI.
- **Kinetic type:** `maskText` (letters rise out of a mask), `wordsIn` + `setW` (word by word), `slam` (scale + blur settle on a word), `rise`/`leave` (opacity, rise, blur), and counters via `countTo` landing on the word (never for money, see `07-storyboard-and-shots.md` §2).
- **Photos:** `photo(root, file, x, y, w, h)`, full-bleed with gradient scrims for type. Only real photos.
- **Fill the frame.** Key content sits within x 60–1860 and y 60–915, inside the 96 px title-safe margin for text. Nothing important goes under the caption pill.

## 6. Component library (`template/web/components/`)

These are real-software-looking UIs. Simple bar charts and illustrations were rejected as "slop"; real UIs with the camera flying to the detail being spoken were approved. Each component is `UI_Name(host, opts) → {update(lt)}`, deterministic, with its native size and cue times in its header. `components/README.md` is the catalogue: native size, opts and every cue.

The template ships 13:
- WhatsAppDesk (as-is / agent modes)
- StockBroadcast
- CallAgent
- FlowGraph (an orchestration run)
- DevOps
- Memory (knowledge graph + role-based access)
- LeadPipe
- PricingDesk
- TenderScout
- Results (KPIs + a P&L table with kill switches)
- AsIsLeads (spreadsheet, mail and CRM, disconnected)
- HR (as-is / to-be)
- Contract (live agreement typing)

**`UI_WhatsAppDesk` agent mode is banned in client films:** it shows AI replying to buyers on its own. Use drafted / "ready to send" states.

**Building a new component** (one builder agent per group of UIs; 13 were built in about 25 min by four builders):

1. Start from the closest existing file: copy it to `web/components/<name>.js`, rename the function (`UI_AcmeCRM`) and its CSS id/class prefix (`<style id="acrm-css">`, `.acrm-`).
2. Keep the contract: `function UI_Name(host, opts) { build DOM once; return { update(lt) {...} }; }`. `opts` always carries `w`, `h`. Use only `$ clamp lerp P E rng fmt` from the engine; no `TL`, `AU`, `LID`, `WT`; nothing non-deterministic. `lt < 0` shows the opening state; after the last cue, hold the final state with live details still moving.
3. Write the header comment first: native size, duration, opts, and every **cue time** in local seconds. Scenes map film words onto those cues with `tm()`, so an unlisted cue is unusable.
4. Dress it with the client's single data set, real logos (`<img src="assets/logos/<name>.svg">`, wordmarks cropped with an `overflow:hidden` span), the client's logo from `FILM_CONFIG.client`, complete labels, and staff by role only.
5. Add the name to `components` in `film.config.js`.
6. Render it alone at its cue times and look at every PNG:

   ```bash
   python3 $SKILL/scripts/render/harness.py --proj PROJ --comp UI_AcmeCRM --file crm_acme --size 1760x960 --times 0.3,1.5,3,5.2,8 --opts '{"mode":"agent"}'
   ```

   (`→ PROJ/out/harness/<UI_Name>_<lt>.png`, JS errors printed; `harness.html?f=crm_acme.js&c=UI_AcmeCRM&w=1760&h=960&o={}&t=2.4` opens the same page by hand.) Then mount it in a scene with `mountUI`/`uiShot` at the native size.

### Component ideas that worked (not in the template; build them from these notes)

All at 1760×960 unless noted. Write the cue list in each file's header.

| Component | What it shows |
|---|---|
| `UI_AgentConsole` | An agent session view |
| `UI_BuildBoard` | A Linear-style issue board of systems by build quarter |
| `UI_ControlRoom` | An admin console: who sees what, Canary → Live, a cost cap |
| `UI_GitHubRepo` | The client's private repo and a PR. Owners are the client's people; never list your own staff by name |
| `UI_BuildRoadmap` | A 2-year Gantt, the film's table of contents |
| `UI_SalesDesk` | A rep's unified inbox plus an agent sidebar |
| `UI_SoftwareCard` | A product page per software, with live mini-UIs |
| `UI_SystemCard` | An issue page with a vignette, fed by a data file of systems |
| `UI_Terminal` | A Claude Code session, 1500×860 (always mount at that size) |
| `UI_WinBack` | Reactivating quiet accounts |

## 7. Captions (engine.js)

- **The pill:** a white opaque pill at the bottom (IT 600, 39 px, 1.5 px edge), with `text-wrap: balance`.
- **Tokens:**
  - Each display token is timed to its word (`caps_w`, `05-audio-build-and-mix.md` §5).
  - An all-caps token is timed to its first spoken letter.
  - Unrevealed tokens show at .36 opacity, and the active word gets a 4 px accent underline.
  - The underline hands over on the next word's onset, so two words are never underlined at once. A level-3 word gets an 8 px line for .25 s.
- **Emphasis levels** (TL.emph):
  - 1 is accent colour.
  - 2 is accent and bold.
  - 3 is the same with a bigger pop and a pill pulse, and it holds the line.
  - Accent words wait in the pill like their neighbours (no blank holes), turn accent on their word, and pop with peaks of **1.12 (level 3) / 1.08 (level 2)**. These were 1.24/1.15, and the pops collided with neighbours.
  - A popping word pushes its neighbours apart by exactly its own growth, using transforms only.
  - **The pop lands on the slam.** If the line's payoff (an odometer lock, a hit, a flash) falls inside the word, or within 2.2 s of it for a number, the pop moves onto it.
- **Timing:**
  - A line takes over at `max(start − .12, min(prevLastToken + .35, start + .22), min(prevHold, start + .45))`.
  - The hold runs to the last pop + .55.
- **Long narration lines** (over 75 chars) split into two pills.
  - Each pill keeps at least 25% of the line, so there is never a lone first word.
  - The split falls at punctuation, else at the word gap nearest the middle, preferring a break before "for", "and", "which", "while" or "with".
- **Hiding:**
  - Captions auto-hide during every clip scene and during drops.
  - `capHide(t0, t1)` fades the pill wherever the same words are huge on screen. End a `capHide` exactly where the next pill starts, so nothing flashes.
  - `capCut(t0, t1)` hard-cuts the pill with no fade. Use it over full-colour floods and drops: a fading white pill turns see-through over colour.
- **Not everything gets karaoke.** Karaoke on every line was one of the "looks AI-made" findings of a craft review. The director card has its own pill (§8).

## 8. Meeting clip scenes (`film_clips.js` + `clips.config.js`)

The template draws camera-on and voice-only clips. The audio-only portrait scene and the director card below were built inside later films and are not in the template yet. The specs here are complete enough to build them. Which treatment each clip gets is decided in `02-brief-and-sources.md` §4.

- **Camera-on speakers** (template):
  - The panel sits at left, its width set by the crop's aspect (minimum 700), with a blurred, darkened copy of the frame behind a narrow tile.
  - It carries a REC chip, a Meet chip with the real meeting title, and a progress bar.
  - It opens already framed on `crop[id]` with an 8% settle, then drifts 3%, and punches 5% on the first key word. Never open on the full meeting grid, and never pan across it: one film showed the sender's own face under the client's name that way.
  - The right column holds "From our call · date", the name at 66 px, the role in accent mono, and the quote karaoke at 50 px. Key words turn accent; the others dim to .45.
  - Measure the crop on the clip's own `f0030.jpg`: Meet layouts shift between calls. Crops on one client's calls ranged from `[900,104,370,496]` to `[968,68,304,536]`.
- **Voice-only** (template): a 400×400 avatar card with an audio ring, and the quote at 76 px as the hero, the key clause in accent italic serif. Use it when no face may be shown. A flat avatar held for 6 to 9 s on camera-off speakers was rejected; this layout replaced it.
- **Audio-only, real portrait** (build it):
  - The label states the truth: "<date> call · audio only".
  - The person's real current photo is shown in one of two layouts, alternating in film order:
    - **left:** a photo card, `saturate(.72)`;
    - **full:** the photo dimmed with `saturate(.62) brightness(.5)` under a gradient.
  - A waveform from the clip's real RMS (write it to a `window.CLIP_RMS` data file from the clip's `_norm.wav`).
  - A slow 2% push.
  - Put the rule in a code comment: never show another day's picture under this audio.
  - Suggested config keys: `audio`, `audioLayout`, `audioLabel`, `portrait`, `portraitFace`.
- **Report film variant:** the real photo in a 340 px circle on a colour panel, labelled "OUR CALL · <DATE> · YOUR REAL VOICE", with karaoke at 62 px and key words at 96 px in the accent serif.
  - When a film draws its own audio-only scene, splice the default `film_clips` scenes out of `SC`. Otherwise a black 640×360 frame shows underneath.
- **The director on camera, never full-frame** (build it):
  - Their video sits in a rounded 16:9 card about 1100 px wide (57% of the frame) at 110,150, radius 26, on warm paper, with a slow 3% push.
  - A name label ("<Name> · <Company>") and a thin accent progress bar.
  - A right column that ends at x 1824 (the 96 px margin), with overlays that land on their words. Examples: a number chip on its spoken number; a bar that steps to a new value on its word; a "Day one" stamp.
  - Their own karaoke pill at y 880, with key words in accent and a marker under the phrase that matters (`capBreak`, plus a marker and an accent helper of your own).
  - Everything except the stamp clears at end − .4 s, and the stamp hands into the closing lockup.
  - A full-frame variant (lower third at 96/868) was rejected by its director as looking very bad. Keep it only for reference.
  - Suggested config keys: `presenter`, `presenterCard`, `lower`, `presenterLabel`.
- **Clip grade:** `GRADE[id]` brightness multiplier (×1.52 for a night clip).

## 9. Punchline picture hits (engine)

At each TL.emph slam, applied to the whole world:

- **punch:** scale +3% (+4.5% for big), decaying e^−7t.
- **flash:** a white overlay at .42, decaying e^−9t. **flashsoft** at .18 is for colour-lock payoffs; the full flash bleached the orange.
  - Put the flash under the type, never over a title slam (a flash once hid the drop's title).
  - Use it sparingly: one film removed the orange flash from its ending.
- **shake:** `7·e^−6t` px, `sin(70t)` horizontally and `.6·cos(55t)` vertically.
  - Use "natural damped shakes" only on BIG punchlines: about 6 px or less, settling within .35 s. One director's note: "The shakes are extremely good, but the shakes are also unnatural at some point."
  - The engine's 7 px peak is the one exception in use. Never add your own scene-level shakes on ordinary beats.

Scene payoffs land on the same words: a number locks on its word, "Switched off." lands on "switch". Hide counters until their word. No gauges or dials: a report film's audit removed every one.

## 10. The helper kit (what to reach for; all global)

| File | Helpers |
|---|---|
| `engine.js` | `S(t0, t1, build)`, `clamp`, `lerp`, `P(t, a, b)`, `E.io/io5/out/out4/expo/in/inq/soft`, `rng(seed)`, `$(tag, cls, parent, html, css)`, `fmt`, `rise`/`leave`, `snap`, `beatPulse`, `rmsAt`, `bandsAt`, captions, punchline hits, grain |
| `kit.js` | `LID`, `WT`, `sec`, `CLIPBY`, `clipWin`, `tm`, `kf`, `mountUI`, `camUI`, `CAM_CY`, `trans`, `layer`, `LG(name, h)`, `photo`, `big`, `maskText`, `countTo`, `bump`, `capHide`, `seqImg`/`setSeq` (clip frames). For the client logo use `FILM_CONFIG.client.logo` |
| `common.js` | `block` (big word + serif + mono), `chapterScene`, `ringSvg`, `toggle`, `pill`, `checkRow`, `dayCells`, `isoCube`, `strike`, `mw` (measure text), `cv` (canvas) |
| `shotkit.js` | `uiShot(t0, t1, 'UI_Name', opts, W, H, {inK, outK, map, cam, build})` (the generic software-UI shot), `inUI`, `scrim` (paper under the caption band), `pulseRing`, `typeOn`, `patchText` (make a component say the script's number), `noDemo`, `mountCustom` (hand-built window, same camera), `camWrap` + `camS` (screen-space camera), `slam`, `wordsIn`/`setW`, `bez`/`bezD` |
| `film_example.js` | the scene pattern in five shots (title, kinetic statement on the words, the drop, a camera flight over a real UI, a number landing on its word + end card): copy its shapes, not its content |

The file headers list every signature. Shadow a helper only inside your file's IIFE.

### Proven helpers built inside later films (not in the template yet; write them from these specs)

| Helper | Spec | What it fixes |
|---|---|---|
| `tr()` clean shot change | `pan-l/r/u` (the outgoing and incoming shots travel as one strip with blur `sin(πp)·9`), `push` (scale `1+.55·E.in`, blur 14, then a hard cut), `land` (1.2→1, blur 12); hidden outside its window | **Double exposure.** Two shots never stack in a crossfade |
| `edge()` | panL/panU/push on top of `trans()`, hidden outside [t0, t1) | A layer still visible in the .2 s margin at a `cut` edge |
| `hitS(t, a, k=7)` | `min(1, (1-e^{-38(t-a)})·e^{-k(t-a)}/.6)` | One-frame jumps on hits |
| `camBlur` | motion blur from camera speed, `min(kmax, max(0, (v-900)/520))` | Stuttery flights and soft settles |
| `cell()` | the old value slides out while the new one rises in over .16 s | Values blinking when they change |
| Chip swap | status chips swap in sequence (old out, then new in), never overprinted | Ghosted, double-printed chips |
| `odo(parent, sample, size, color)` | rolling-digit odometer; leading columns collapse until reached; blur on the clipping column | Ghost leading zeros, and a Chromium pale-box artefact |
| `stamp(el, t, tw, tOut, rot)` | scale 1.9→1, rotate, blur settle | Stamps that pop in flat |
| `SIL` | a silhouette avatar | Invented faces for anonymous staff |
| Paper sheet wipe | an opaque paper sheet in the frame's own gradient for every wipe, iris or push-over ("a push, not a double exposure") | Double exposure |
