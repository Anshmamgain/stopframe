# The look in a film

The same desk, as a video. Read `look.md` first: every law there holds here. This file adds what a film needs: how things move when a voice sets the time, and how to use `kit/film/paperkit.js`.

**What is in `kit/film/`:**

| File | What |
|---|---|
| `paperkit.js` | The paper kit for a film. Defines `window.PK`. 1 file, no library. |
| `demo.html` | An 8 second film that uses all of it. Sample content (a made-up bakery). Open it, then read it. |

**What is not in this folder.** The rest of the stopframe pipeline lives in the other reference docs: the script, the narration, word timing, captions, music, real call clips, the 60 fps renderer and the sound mix (`reference/00-workflow.md`, then docs 02 to 09). `kit/film/` gives you the look and a page that can be turned into frames. With it you can make a short silent or lightly scored film on your own. For a narrated film of a minute or more, run the full pipeline with this look.

## Contents

1. [Page and film: what changes](#1-page-and-film-what-changes)
2. [The 8 laws of a film](#2-the-8-laws-of-a-film)
3. [Sizes in a 1920 x 1080 frame](#3-sizes-in-a-1920-x-1080-frame)
4. [How a film page is put together](#4-how-a-film-page-is-put-together)
5. [paperkit.js: every function](#5-paperkitjs-every-function)
6. [The seek(t) pattern](#6-the-seekt-pattern)
7. [From a page to a video](#7-from-a-page-to-a-video)
8. [Sound](#8-sound)
9. [Check a film before you render it](#9-check-a-film-before-you-render-it)
10. [What the source film had that this kit does not](#10-what-the-source-film-had-that-this-kit-does-not)

---

## 1. Page and film: what changes

| | Page (`vox.css`, `vox.js`) | Film (`paperkit.js`) |
|---|---|---|
| Who sets the time | the visitor, by scrolling | the voice. Every move sits on a spoken word |
| Size | any screen, sizes in `clamp()` | 1 frame, 1920 x 1080, sizes in px |
| Layout | flows down the page | every piece is placed by hand with `x` and `y` |
| A piece of paper | `.pc` with `data-cut` | `PK.sheet(...)` |
| Motion is made by | CSS transitions and a few timers | `draw(t)`: a function that sets everything for time `t` |
| Words | headlines and paragraphs to read | labels of 1 to 4 words. The voice says the sentences |
| When motion is off | every piece in its final place | the last frame |

The look itself does not change: Bone grid desk, cut paper, hard shadow, tape, blue pen.

---

## 2. The 8 laws of a film

### 1. Paper, pen and marker move in steps at 12 a second. Then they float.

There are 2 kinds of motion in a film, and each thing belongs to 1 of them.

| Moves in steps (12 poses a second) | Moves smoothly (every frame) |
|---|---|
| paper pieces: landing, leaving, floating | the camera |
| pen strokes | display type (a label that rises) |
| the marker | a real screen and anything inside it |
| tape going on | the torn wipe |
| the grain | |

A film is 60 frames a second. A stepped thing holds each pose for 5 frames, then jumps.

**Why steps.** A hand moves paper and a camera shoots it 1 picture at a time: that is stop-motion, and 12 pictures a second is its rhythm. The first cut of the source film (the film this kit was taken from) landed its pieces smoothly, with a soft settle. They did not read as paper. Stepping the paper was the change that made the film look hand-made.

**Why not step everything.** A stepped camera looks like a broken export. Stepped type is hard to read while it moves. So the camera and the type stay smooth, and the contrast makes the paper's steps read as a choice.

**Then they float.** A piece that is down does not freeze. It floats 2 px and 0.3 degrees, slowly, with its own period of 3 to 5 seconds, still on the 12 fps grid. Or it boils: a tiny new pose 2 times a second. **Why:** a frame where nothing moves at all reads as a paused video. The float is small enough that you cannot name it while you watch. If you can see it, it is too big.

`PK.slap`, `PK.pen` and `marker.at` do the stepping for you. If you move a paper piece yourself, never ease it with `PK.P` and `PK.E` alone. Use the stepped progress:

```js
const p = PK.Ps(t, 2.0, 2.5);                         // 0..1 in 6 jumps between 2.0 s and 2.5 s
piece.el.style.transform = `translateX(${(1 - p) * 300}px) rotate(-2deg)`;
```

### 2. A landing takes 4 poses.

A piece is not there. Then it is there in 4 poses, 1 per paper frame, 0.25 s in all. The fourth pose is its place.

| Pose | How far to its place | With the default start. Angles are counted from the resting angle |
|---|---|---|
| 1 | 0 | in the air: scale 1.15, 26 px up, 4 degrees too far |
| 2 | 0.58 | most of the way: scale 1.063, 11 px up, 1.7 degrees too far |
| 3 | 1.14 | a hair past: scale 0.979, 3.6 px too low, 0.6 degrees the other way |
| 4 | 1 | at rest |

After pose 4 the piece is nudged 2 times by about 1 px (a hand setting it straight), then it floats.

```js
PK.slap(card.el, t, 5.0, { rot: -2, seed: 21 });      // down at 5.0 s. It starts 3 frames before
```

**The time you give is the moment the piece is DOWN.** That is the spoken word. The landing starts 3 paper frames (0.25 s) before it, so the thud and the word arrive together.

**Why 4.** With 2 poses it is a glitch. With 7 or more the eye joins them up and it is a glide again. Pose 3 matters most: the small overshoot is the paper hitting the desk. Take it out and the piece stops dead, as if a machine placed it.

**1 landing at a time.** Start the next piece when the one before is down. The 3 cards in the demo land 5 frames apart. 3 pieces that land in the same frame read as 1 event, and 2 of the 3 sounds are lost.

### 3. Cuts, never crossfades.

A shot ends on 1 frame and the next begins on the next frame. No dissolve, no fade through black, no fade through white.

```js
if (PK.shot(layerA, t, 0, 4.5)) { /* draw shot A */ }
if (PK.shot(layerB, t, 4.5, 99)) { /* draw shot B */ }
```

**Why.** 2 sheets of paper cannot be half there. A dissolve is the most recognisable "made in software" move there is. It also costs time: half a second where neither picture can be read.

Put a cut on a spoken word or on a beat of the music. A cut in the gap between 2 words feels late.

### 4. A change of topic gets the torn paper wipe.

1 sheet of Fog paper with torn edges crosses the frame in about half a second. At its middle moment it covers the whole frame. Change the shot on that frame.

```js
const wipe = PK.wipe(stage.lens);      // in build
wipe.set(t, 4.5);                      // in draw, on every frame. It covers the frame at 4.5 s
```

**Why.** It is the one transition that can happen on a desk: somebody pulls a sheet across. It is opaque, so the 2 shots never show through each other.

**Keep it rare.** A wipe says "new chapter". Inside a topic, cut. The demo has 2 cuts and 1 wipe in 8 seconds. Use the same wipe every time (same colour, same direction): a second kind of transition is a second idea the viewer has to learn.

### 5. A new layout on a spoken word every 1 to 2 seconds.

Something the eye can call new, a different framing or a new piece in a new place, every 1 to 2 seconds, and always on a word. Section 1 of the source film had 15 layouts in 16.5 seconds.

**The cheap way to do it: build 1 world, then shoot it several times.** Lay out a desk bigger and fuller than 1 frame needs. Then move the camera over it with hard cuts: wide, close on the number, back out to the middle.

```js
// in build. Each row: [arrive, depart, centre x, centre y, zoom]
const pose = PK.stops([
  [0,    2.75, 960, 540, 1],       // wide
  [2.75, 3.5,  500, 548, 1.7],     // arrive = the depart before it: a hard cut, close on the number
  [3.5,  4.5,  930, 664, 1.2]      // a hard cut, back out
]);
// in draw
PK.cam(stage.world, t, pose);
```

While it holds, the camera pushes in 1.2% (smooth). That tiny push keeps a held shot alive.

**Why.** A viewer in a feed decides every 2 seconds whether to stay. A new layout is a new reason. And because every change sits on a word, the picture seems to be caused by the voice.

**Look at the first frame after every cut.** If it is an empty desk, something is late. Put the shot's label or its main piece in that first frame (give the label a time below 0), and let the rest land after.

### 6. At least 1 pen mark per shot, on real material.

In every shot the blue pen touches something real: a ring around a number, a line under a sentence in a real screenshot, a tick on a card, an arrow from a note to a thing.

```js
const ring = PK.ring(card.body, 336, 228, 690, 322, 9);    // in build: in the sheet's body, so it stays on the paper
PK.pen(ring, t, 3.0, 5 / 12);                              // in draw: 5 steps
```

**Why.** The pen is how the film points. Without it a shot is a still life and the viewer has to find the point alone. And when the mark is on real material, the film is showing evidence, not decorating a claim.

Draw the mark after the thing it marks is down, and after the cut that shows it. A ring that is already there when the shot starts is print, not pen.

### 7. A sound on every landing.

Every paper landing has a soft thud on the frame the piece is down. Every pen stroke has a scratch. The marker has a felt swipe. The wipe has a paper slide.

```js
PK.cue(5.0, 'drop');       // in build. The audio build reads window.CUES
```

**Why.** The steps are only half of stop-motion. The other half is the sound of paper on a desk. A landing with no sound looks like a rendering fault. A landing with its thud looks like a hand. It is also what makes the picture feel locked to the voice.

See [part 8](#8-sound).

### 8. Labels, not sentences.

Words on screen are labels of 1 to 4 words, on an object or right beside it (`look.md` part 10). Never a sentence as display type.

```js
const label = PK.label(layer, [['by', 1.58], ['9 am', 1.66]], 1090, 540, 150);   // each word rises on its own spoken time
```

**Why.** The voice is already saying the sentence. Type that repeats it makes people read and listen at once. A label names the thing the eye is on, and each word arrives when the voice says it.

If your film has captions, hide them while a label repeats the same words.

---

## 3. Sizes in a 1920 x 1080 frame

A film is watched small: in a feed it is often a third of its real size. Sizes that look huge on your monitor are right.

| Thing | Size |
|---|---|
| Biggest display type | 150 to 212 px |
| A headline label | 108 px |
| A word on a card | 100 to 140 px |
| Text that must be read | **24 px or more. This is the floor** |
| The source line | 22 px |
| Handwriting | 70 px or more |
| Pen stroke | 7 to 10 px |
| Hard shadow | `[10, 12, .16]` for a sheet, `[5, 6, .16]` to `[7, 9, .2]` for a small piece |
| Paper border on a coloured piece or a cut-out | 6 to 9 px |
| Tape | 110 to 150 px long, 30 to 40 px high |
| Angle | 0.4 to 2 degrees for paper with words, up to 3 for a picture, up to 12 for a small drawn object |
| A hero piece | about half the frame's height |

The desk grid is 40 px. It is on the frame, not in the world, so the camera does not zoom it.

---

## 4. How a film page is put together

A film page is 1 HTML file with 2 functions: `build` makes every element once, `draw(t)` sets every element for time `t`. Copy this and change it:

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Sample film</title>
<style>html{background:#141416}</style>
<script src="paperkit.js"></script>
</head>
<body>
<script>
// every time in the film, in seconds. In a real film these are the start times of spoken words
const T = { card: 0.75, tape: 1.0, ring: 1.5 };
const el = {};

PK.film({
  dur: 3,

  build(stage) {                                   // runs once, after the fonts are in
    el.world = stage.world;
    const a = el.a = PK.layer(stage.world);
    el.title = PK.label(a, [['Sample'], ['film']], 150, 84, 104);
    el.card = PK.sheet(a, { x: 560, y: 320, w: 800, h: 460, rot: -1.5, seed: 3 });
    PK.el('div', 'abs t', el.card.body, '312', 'left:240px;top:110px;font-size:230px');
    el.ring = PK.ring(el.card.body, 430, 222, 620, 300, 9);
    el.tape = PK.tape(el.card.el, { x: 330, y: -20, w: 140, h: 38, rot: -3 });
    el.pose = PK.stops([[0, 3, 960, 540, 1]]);
    PK.source(stage.lens, 'Sample data');
    PK.cue(T.card, 'drop'); PK.cue(T.tape, 'tape'); PK.cue(T.ring, 'pen');
  },

  draw(t) {                                        // runs for every frame. It remembers nothing
    PK.cam(el.world, t, el.pose);
    if (PK.shot(el.a, t, 0, 99)) {
      el.title.set(t);
      PK.slap(el.card.el, t, T.card, { rot: -1.5, seed: 3 });
      PK.on(el.tape, t, T.tape);
      PK.pen(el.ring, t, T.ring, 5 / 12);
    }
  }
});
</script>
</body>
</html>
```

Save it next to `paperkit.js` (in `kit/film/`) and open it. It plays.

**The 3 places things live.**

| Place | What goes there | Why |
|---|---|---|
| `stage.world` | your shots: 1 layer per shot (`PK.layer(stage.world)`) | the camera moves the world |
| `stage.lens` | the source line, the wipe, captions | the camera does not move the lens |
| `stage.frame` | nothing of yours. It holds the desk | the desk does not move at all |

**Where a thing goes inside a sheet.** `PK.sheet` returns `{ el, face, body }`.

- **Content goes in `body`:** type, a pen mark, a marker. It is cut off at the paper's edge and moves with the paper.
- **Tape goes in `el`:** it sticks out past the edge, and it must land with the sheet.
- **You move `el`.** `PK.slap` owns `el`'s transform. So the resting angle is given 2 times, with the same number: `rot` in `PK.sheet` and `rot` in `PK.slap`.

**While you work:**

| | |
|---|---|
| Open `page.html` | plays in real time and loops |
| Space | pause and play |
| Left, right | 1 paper frame back or on (the tab title shows the time) |
| Click | stand-in sounds on or off |
| `page.html?t=2.5` | shows the frame at 2.5 s and stays there |

Fonts: Manrope and Caveat load from `kit/fonts`. If you copy `paperkit.js` to another folder, tell it where the fonts are (`PK.brand.fonts`, part 5). Firefox blocks fonts from a parent folder on `file://`: serve the kit folder (`python3 -m http.server`) or use Chrome.

---

## 5. paperkit.js: every function

Coordinates are px in the 1920 x 1080 frame. Times are seconds. `t` is always the time of the frame being drawn. "In build" and "in draw" say where each call belongs.

### Brand

| | What | Example |
|---|---|---|
| `PK.brand` | Colours (`bone`, `fog`, `stone`, `ink`, `paper`, `blue`, `muted`, `red`), font stacks (`display`, `text`, `hand`) and font files (`fonts`). Change it before `PK.film`. Colours are 6-digit hex. | `PK.brand.blue = '#0A7F5A';` |
| `PK.brand.fonts` | `[family, url, weight range]` for each font file. Files only, never a web link (part 6). | `PK.brand.fonts.push(['General Sans', 'fonts/general-sans.woff2', '400 700']);` |
| `PK.tint(hex, alpha)` | A see-through version of a colour. | `PK.tint(PK.brand.blue, .26)` |

General Sans is not in the kit (its licence does not allow passing the file on). Text falls back to Manrope. If you have your own licensed copy, add it with the line above.

### Stage and player

| | What | Example |
|---|---|---|
| `PK.film({ dur, build, draw })` | Starts everything: loads the fonts, makes the stage, runs `build(stage)` once, waits for pictures, then defines `window.seek(t)`, `window.DUR` and sets `window.READY`. Options: `fonts`, `stage: { grid, fibre, grain, w, h }`, `hold` (seconds of rest before the loop, 1.2). | see part 4 |
| `PK.stage()` | The stage: `{ frame, world, lens, w, h }`. `PK.film` makes it for you and passes it to `build`. | `build(stage) { PK.layer(stage.world); }` |
| `PK.layer(parent)` | A full-frame layer. 1 per shot. In build. | `const a = PK.layer(stage.world);` |
| `PK.cue(t, kind)` | Notes a sound in `window.CUES`. Kinds: `'drop'`, `'tape'`, `'pen'`, `'marker'`, `'wipe'`. In build. | `PK.cue(5.0, 'drop');` |
| `PK.ready` | A promise that resolves when the first frame is drawn. | `PK.ready.then(() => console.log(window.DUR));` |

### Paper

| | What | Example |
|---|---|---|
| `PK.sheet(parent, opts)` | A cut piece of paper. Returns `{ el, face, body }`. In build. | `const s = PK.sheet(a, { x: 150, y: 250, w: 820, h: 590, rot: -1.6, seed: 3 });` |
| `PK.cutout(el, border, shadow)` | A paper edge and a hard shadow around the outline of any element: a drawn shape, a photo with a clear background, a logo. In build. | `PK.cutout(loaf, 8, [9, 11, .2]);` |
| `PK.tape(parent, { x, y, w, h, rot })` | A strip of tape. Put it in a sheet's `el`. In build. | `const tp = PK.tape(s.el, { x: 335, y: -20, w: 150, h: 40, rot: -3 });` |
| `PK.poly(w, h, seed, rough, torn)` | The `clip-path` text of a cut or torn rectangle, for a shape of your own. | `div.style.clipPath = PK.poly(300, 620, 4, 1.4);` |
| `PK.tile()` | The paper-grain picture, as a data URL. | ``div.style.backgroundImage = `url(${PK.tile()})`;`` |

`PK.sheet` options:

| Option | Default | What |
|---|---|---|
| `x`, `y`, `w`, `h` | | place and size |
| `color` | `PK.brand.paper` | flat paper colour |
| `rot` | `0` | resting angle in degrees |
| `seed` | `1` | picks the cut. A different whole number for every piece |
| `rough` | `1.6` | how far the scissors wander, px |
| `torn` | `{}` | torn sides: `{ b: 12 }` tears the bottom by up to 12 px. Sides `t`, `r`, `b`, `l` |
| `border` | `0` | a paper edge of this many px around a coloured piece |
| `dots` | `false` | print dots, for a coloured piece |
| `shadow` | `[10, 12, .16]` | `[right, down, alpha]`. Blur is always 0. `null` for none |
| `grain` | `.5` | strength of the paper grain |
| `z` | | `z-index` |

```js
// the 1 blue piece of a shot: blue paper, paper edge, print dots, a smaller shadow
const slip = PK.sheet(a, { x: 1090, y: 300, w: 500, h: 150, color: PK.brand.blue, rot: 3, seed: 8, border: 9, dots: true, shadow: [9, 11, .18] });
```

### Stop-motion

| | What | Example |
|---|---|---|
| `PK.slap(el, t, at, opts)` | The landing: hidden, then 4 poses, down at `at`, then it floats. Returns `true` once it is down. In draw. | `PK.slap(s.el, t, 0.667, { rot: -1.6, seed: 3 });` |
| `PK.on(el, t, a, b)` | There or not there. Visible from `a` (snapped to the grid) until `b`. No fade. In draw. | `PK.on(tp, t, 0.917);` |
| `PK.float(seed, t)` | `{ x, y, r }`: the slow float of a held piece. For a piece you move yourself. | ``const f = PK.float(3, t); el.style.transform = `translateY(${f.y}px) rotate(${-2 + f.r}deg)`;`` |
| `PK.boil(seed, t)` | `{ x, y, r }`: a new tiny pose 2 times a second. | ``const b = PK.boil(8, t); el.style.transform = `translate(${b.x}px,${b.y}px) rotate(${3 + b.r}deg)`;`` |
| `PK.Ps(t, a, b)` | Stepped progress 0 to 1 between `a` and `b`: 1 jump per paper frame. | `const p = PK.Ps(t, 2.0, 2.5);` |
| `PK.step(t)` | `t` held to the 12 fps grid. | `const tt = PK.step(t);` |
| `PK.q12(t)` | The paper frame nearest to `t`. | `const at = PK.q12(1.93);   // 1.9167` |

`PK.slap` options:

| Option | Default | What |
|---|---|---|
| `rot` | `0` | the resting angle. The same number you gave `PK.sheet` |
| `seed` | `1` | makes each piece's nudges and float its own |
| `live` | `true` | after it is down: `true` floats, `'boil'` boils, `false` stays still |
| `from` | `1.15` | size in pose 1 |
| `y0`, `x0` | `-26`, `0` | offset in pose 1, px |
| `r0` | `rot + 4` | angle in pose 1 |
| `poses` | `4` | how many poses, counting the first and the rest pose |
| `dur`, `ease` | | a landing by length in seconds in place of `poses`. `{ dur: .42, ease: PK.backOut(1.15) }` is the longer landing the source film used |

```js
PK.slap(slip.el, t, 1.5, { rot: 3, r0: -2, seed: 8, live: 'boil' });   // comes in turned the other way, then boils
```

`PK.slap` writes `opacity` and `transform` on the element. Do not set them yourself on the same element.

### Pen

| | What | Example |
|---|---|---|
| `PK.ring(parent, cx, cy, w, h, sw)` | A ring that runs past its own start. `cx`, `cy` is the centre. Returns the stroke. In build. | `const ring = PK.ring(s.body, 336, 228, 690, 322, 9);` |
| `PK.underline(parent, x, y, w, sw)` | A wavy underline, `w` px long. In build. | `const line = PK.underline(b, 150, 318, 740, 10);` |
| `PK.tick(parent, x, y, size, sw)` | A tick. In build. | `const tk = PK.tick(c.body, 362, 24, 92, 9);` |
| `PK.arrow(parent, x0, y0, qx, qy, x1, y1, sw)` | A curved arrow from `(x0, y0)` to `(x1, y1)`, bent toward `(qx, qy)`. Returns `{ el, set(t, at, dur) }`: the line draws, then the head. | `const ar = PK.arrow(a, 1176, 846, 1096, 852, 1104, 728, 8);` then in draw `ar.set(t, 3.667);` |
| `PK.note(parent, text, x, y, size, rot)` | Handwriting. Hidden until you show it. | `const n = PK.note(a, 'every day', 1196, 786, 124, -4);` then in draw `PK.on(n, t, 3.583);` |
| `PK.pen(stroke, t, at, dur)` | Draws a stroke on in steps. Starts at `at`, takes `dur` (0.33 s is 4 steps). In draw. | `PK.pen(ring, t, 3.0, 5 / 12);` |
| `PK.svg(parent, w, h, inner, css)` and `PK.path(d, sw)` | Your own stroke. `PK.path` makes a path that `PK.pen` can draw. | `const cross = PK.svg(a, 80, 80, PK.path('M10 10 L70 70') + PK.path('M70 10 L10 70'), 'left:400px;top:300px');` |
| `PK.ringD(w, h)`, `PK.squigD(w)`, `PK.tickD(w, h)` | The path text of a ring, an underline and a tick, to use inside `PK.path`. | `PK.path(PK.ringD(300, 160), 7)` |

A ring must be big enough: its width about 1.6 times the width of the thing inside it, its height about 1.5 times the height. A ring that cuts through the number it marks looks like a strike-through.

Draw a mark with 2 strokes one after the other:

```js
const ps = cross.querySelectorAll('path');     // in build
PK.pen(ps[0], t, 2.0, 2 / 12);                 // in draw
PK.pen(ps[1], t, 2.0 + 2 / 12, 2 / 12);
```

### Marker

| | What | Example |
|---|---|---|
| `PK.markWord(span)` | A marker behind 1 or 2 words. `span` is the element that holds them (`label.words[i]` from `PK.label`). In build. Returns the marker. | `const mk = PK.markWord(label.words[1]);` |
| `PK.marker(parent, { x, y, w, h })` | A marker at a place you give. Options: `color` (blue at 26%), `seed`, `rot` (-1), `z`. In build. | `const mk = PK.marker(a, { x: 560, y: 700, w: 520, h: 120 });` |
| `mk.at(t, at, dur)` | Grows it left to right in steps. Default 0.33 s, 4 steps. In draw. | `mk.at(t, 1.917);` |
| `mk.set(p)` | Sets it to a share from 0 to 1. | `mk.set(1);` |

A marker made with `PK.marker` must be added before the type it sits behind, or it will lie on top of the letters. `PK.markWord` takes care of that.

### Type

| | What | Example |
|---|---|---|
| `PK.label(parent, words, x, y, size)` | 1 to 4 words of display type. `words` is `[[text, time, colour]]`. Each word rises out of a mask on its time (smooth). Leave the time out and the word is there from frame 1. Returns `{ el, words, set(t, out) }`. | `const l = PK.label(a, [['3', -1, PK.brand.blue], ['things']], 150, 110, 200);` then in draw `l.set(t);` |
| `PK.source(parent, text)` | The source line, bottom left, 22 px. Put it in `stage.lens`. | `PK.source(stage.lens, 'Sample data. Not a real bakery.');` |
| class `t` | display type, for text you place yourself | `PK.el('div', 'abs t', s.body, '312', 'left:118px;top:96px;font-size:260px');` |
| class `gs` | the text voice | `PK.el('div', 'abs gs', s.body, 'Sample text', 'left:40px;top:300px;font-size:28px');` |
| class `hand` | handwriting, blue | `PK.el('div', 'abs hand', s.body, 'sample', 'left:40px;top:380px;font-size:80px');` |

`l.set(t, out)`: give `out` and the words sink back into their masks at that time.

### Cuts and camera

| | What | Example |
|---|---|---|
| `PK.shot(layer, t, t0, t1, kind)` | The layer is on screen from `t0` until `t1`. Returns `true` while it is. `kind` `'cut'` (default) or `'land'`: a cut with a short push-in, for a cut on a hit. In draw. | `if (PK.shot(a, t, 0, 4.5)) { /* draw shot A */ }` |
| `PK.wipe(parent, { color, seed, dir })` | The torn sheet. `dir` -1 goes right to left, 1 left to right. In build. Returns `{ el, set(t, tc) }`. | `const w = PK.wipe(stage.lens);` then in draw `w.set(t, 4.5);` |
| `PK.stops(table)` | The camera table. Returns `pose(t)`. In build. | `const pose = PK.stops([[0, 2.75, 960, 540, 1], [2.75, 4.5, 500, 548, 1.7]]);` |
| `PK.cam(world, t, pose)` | Points the world at the pose. In draw, first line. | `PK.cam(stage.world, t, pose);` |

A camera row is `[arrive, depart, cx, cy, zoom]`. `(cx, cy)` is the point of the world at the middle of the frame. `(960, 540)` at zoom `1` is the whole desk.

- A row's `arrive` equal to the `depart` before it: a hard cut.
- Time between them: the camera flies there, smoothly. Use a flight for a slow reveal inside 1 topic. Use a cut for everything else.
- A sixth number sets the push for that row (default `.012`, which is 1.2%). `0` holds it still.

### Small helpers

| | What | Example |
|---|---|---|
| `PK.el(tag, class, parent, html, css)` | Makes an element. | `PK.el('div', 'abs', a, 'hi', 'left:10px;top:20px');` |
| `PK.rng(seed)` | A random-number function that gives the same list for the same seed. Use it in build, in place of `Math.random`. | `const r = PK.rng(5); const x = r() * 100;` |
| `PK.hash(n)` | 1 number from 0 to 1 for 1 whole number. Use it in draw for a value that changes with the frame. | `const k = Math.floor(t * 12); const jx = PK.hash(k) * 4;` |
| `PK.P(t, a, b)` | Smooth progress 0 to 1 between `a` and `b`. For the camera and type only. | `const p = PK.P(t, 1, 2);` |
| `PK.E` | Eases for smooth things: `io`, `io5`, `out`, `out4`, `in`, `inq`. | `PK.E.out(p)` |
| `PK.clamp(x, a, b)`, `PK.lerp(a, b, p)` | Limit a number, mix 2 numbers. | `PK.lerp(100, 300, .5)   // 200` |
| `PK.backOut(s)`, `PK.land` | Landing curves for `PK.slap`'s `ease`. | `{ dur: .42, ease: PK.backOut(1.15) }` |
| `PK.outline(px)` | The filter text of a paper edge, used by `PK.cutout`. | `el.style.filter = PK.outline(6);` |

---

## 6. The seek(t) pattern

`window.seek(t)` draws the exact frame for `t` seconds. Call it with the same `t` twice, in any order, and the picture is the same. Everything about turning a page into a video rests on that.

```js
window.seek(2.5);      // the frame at 2.5 s
window.DUR;            // 8: the length in seconds
window.READY;          // true once fonts and pictures are in and the first frame is drawn
window.CUES;           // [{ t: 0.6667, kind: 'drop' }, ...]
```

**Why it matters.** A renderer does not play your film. It asks for frame 0, takes a picture, asks for frame 1, takes a picture. Each picture may take half a second to make. If your film reads a real clock, every frame is drawn at the wrong time. If it remembers something from the frame before, a renderer that splits the film over 10 machines gets 10 different films.

**The rule for `draw(t)`: everything on screen is worked out from `t` and nothing else.**

| Do not | Why | Do |
|---|---|---|
| `Date.now()`, `performance.now()` | a real clock | use `t` |
| `Math.random()` | a new number every call | `PK.rng(seed)` in build, `PK.hash(n)` in draw |
| CSS `transition` or `animation` | they run on the browser's clock, and the picture catches them half way | set the style for time `t` in draw |
| `setTimeout`, `requestAnimationFrame` | the same | nothing. `PK.film` owns the only one |
| a counter, or a flag like `started = true` | frames may come in any order | work it out: `const started = t >= T.card;` |
| `x += 2` in draw | the value depends on how many frames were drawn before | `x = 100 + (t - t0) * 120` |
| making an element in draw | the 10th call makes a 10th copy | make it in build, show it with `PK.on` |
| a font from a web link | it may arrive after frame 200, and every frame after looks different | font files in `PK.brand.fonts` |
| measuring text in draw | slow, and wrong while a layer is hidden | measure in build (the fonts are in by then) |
| a `<video>` | it plays on its own clock | a film with clips uses the pipeline's clip scenes: frames cut to JPEGs and shown by time (`reference/06-visual-system.md` §8) |

To test it, take 2 pictures of the same time with other times between them, and compare the files:

```python
# inside the Playwright script of part 7, after READY
page.evaluate('window.seek(3.2)'); a = page.screenshot()
page.evaluate('window.seek(7)'); page.evaluate('window.seek(0.1)')
page.evaluate('window.seek(3.2)'); b = page.screenshot()
print(a == b)      # True. The demo passes it
```

Compare pictures, not the page's HTML. A layer that is off screen keeps the styles of the last time it was drawn, so the HTML can differ while the picture is the same.

**Frame numbers, not rounded times.** Ask for frame `i` as `seek(i / 60)`. Do not add `0.0167` again and again: the error grows, and after a minute a pose is held for 4 frames or 6.

---

## 7. From a page to a video

Any tool that can open a page, run a line of JavaScript and take a picture can do it: Playwright, Puppeteer, a headless browser of your choice. The loop is always the same 4 steps.

1. Open the page at 1920 x 1080 with `?t=0`.
2. Wait until `window.READY` is `true`.
3. For every frame `i`: call `window.seek(i / 60)`, take a picture.
4. Join the pictures into a video, with the sound.

With Python and Playwright (`pip install playwright`, then `playwright install chromium`):

```python
# frames.py: one PNG for every frame of a film page.
#   python3 frames.py demo.html out            every frame, 60 a second
#   python3 frames.py demo.html out 60 2 4.5   only the frames from 2 s to 4.5 s
import sys, pathlib
from playwright.sync_api import sync_playwright

page_file, out = pathlib.Path(sys.argv[1]).resolve(), pathlib.Path(sys.argv[2])
fps = int(sys.argv[3]) if len(sys.argv) > 3 else 60
out.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={'width': 1920, 'height': 1080})
    page.goto(page_file.as_uri() + '?t=0')                 # ?t=0: the page shows 1 frame and does not play
    page.wait_for_function('window.READY === true')        # fonts in, pictures decoded, film built
    dur = page.evaluate('window.DUR')
    first = round(float(sys.argv[4]) * fps) if len(sys.argv) > 4 else 0
    last = round(float(sys.argv[5]) * fps) if len(sys.argv) > 5 else round(dur * fps)
    for i in range(first, last + 1):
        page.evaluate('t => window.seek(t)', i / fps)      # frame i is time i / fps, never a rounded time
        page.screenshot(path=str(out / f'{i:05d}.png'))
    browser.close()
print(f'{last - first + 1} frames in {out}')
```

Then join the frames (ffmpeg):

```bash
ffmpeg -framerate 60 -i out/%05d.png -c:v libx264 -pix_fmt yuv420p -crf 16 film.mp4
ffmpeg -framerate 60 -i out/%05d.png -i sound.wav -c:v libx264 -pix_fmt yuv420p -crf 16 -c:a aac -shortest film.mp4   # with sound
```

**Good to know.**

- **60 frames a second.** A paper pose lasts 1/12 s. That is exactly 5 frames at 60, and exactly 2 at 24. At 30 or 25 a pose holds 2 frames, then 3, then 2, and the steps go uneven. The look was made at 60: the camera and the type are smooth there, and the paper's steps stand out against them.
- **Do not screen-record the page.** A recording drops frames. A pose that should hold 5 frames holds 4, then 6, and the steps go uneven. That is exactly the fault the steps are meant not to look like.
- **It is heavy.** 8 seconds is 481 pictures of about 2 MB each, close to 1 GB. A minute is 3,601 pictures. Render on a machine with room, or split the frame range over several machines (that is what `first` and `last` are for: frames can be made in any order).
- **Check 5 frames before you render 5,000.** `page.html?t=...` in a browser, or the frame range above.
- This is the plain way. The pipeline has its own renderer and sound build for films built on the template engine (`reference/05-audio-build-and-mix.md`, `reference/08-render-qa-delivery.md`).

---

## 8. Sound

The picture says where its sounds go. In `build`, note 1 cue for every landing and every mark:

```js
[T.sheet, T.loaf, T.slip].forEach(t => PK.cue(t, 'drop'));
PK.cue(T.ring, 'pen');
PK.cue(T.mark, 'marker');
PK.cue(T.wipe - .2, 'wipe');
```

`window.CUES` is then a list sorted by time. Save it for whoever builds the sound:

```js
copy(JSON.stringify(window.CUES));      // in the browser console: the list is on the clipboard
```

| Kind | The moment | The sound |
|---|---|---|
| `drop` | the frame the piece is down (the same time you gave `PK.slap`) | a soft thud: paper or card on a wooden desk |
| `tape` | the frame the tape appears | a small tick |
| `pen` | the frame the stroke starts | a short pen scratch, about as long as the stroke |
| `marker` | the frame the swipe starts | a felt-tip swipe |
| `wipe` | 0.2 s before the cover moment | a sheet of paper sliding |

- Each sound sits on the same word as its picture. A thud 2 frames late makes the landing look like a mistake.
- Sounds stay under the voice. They are felt more than heard.
- Paper and pen cues are snapped to the 12 fps grid for you, because that is where the picture changes.

**The kit ships no sound files.** When you click the playing page, `paperkit.js` makes stand-in sounds (a low thump, a hiss) so you can hear where each cue falls. They are placeholders for timing. A real film uses recorded paper, pen and desk sounds that you have the right to use.

---

## 9. Check a film before you render it

Open `page.html?t=...` for each of these, or step with the arrow keys. Look at the picture.

1. **The first frame, and the first frame after every cut and wipe.** None is an empty desk.
2. **Every landing, pose by pose** (right arrow, 4 times). 4 poses, the third a hair past, the fourth at rest. No piece slides.
3. **Every cut.** The frame before is all shot A, the frame after is all shot B. Nothing of A is left over, and nothing of B is missing.
4. **The wipe's middle frame.** The sheet covers everything. No edge of either shot shows.
5. **Every pen mark.** It starts after its piece is down and after the cut that shows it. It touches the thing it marks and does not cut through it.
6. **Count the blue.** 1 blue piece per shot at most, plus the pen.
7. **Smallest type.** Nothing under 24 px that must be read. Then look at the frame at a third of its size: can you still read every label?
8. **Words.** Every label is 1 to 4 words.
9. **Sample material** has its source line. Every face is a real photo or there is no face.
10. **Sound.** Every `PK.slap` has a `drop` cue with the same time. Every mark has its cue.
11. **Twice.** `seek` to the same time 2 times, with other times between. The frame is the same.
12. The 10 checks in `look.md` part 12, on 3 frames of your choice.

---

## 10. What the source film had that this kit does not

So you know what you are and are not getting.

| In the film | In this kit |
|---|---|
| Landings of 0.42 s with a back-out ease (5 jumps) | 4 poses in 0.25 s, the same 4 as a page. Pass `{ dur: .42, ease: PK.backOut(1.15) }` for the film's |
| A boil 8 times a second (in the code, not used in the final cut) | 2 times a second, as on the page. `PK.boil(seed, t, 4)` for faster. Use 2, 3, 4 or 6: they divide 12 |
| A paper photo texture on the desk and 8 grain pictures | paper grain and lens grain drawn by `paperkit.js` itself. The kit ships no pictures |
| A short blur inside a push-in or a pan between shots | no blur anywhere. `PK.shot` has `'cut'` and `'land'` only |
| A mono font for the source line | the text voice at 22 px (the kit has no mono font) |
| Captions, word by word | not here. See `reference/06-visual-system.md` §7 |
| Narration, word times, music, the sound mix | not here. See `reference/04-music-and-voice.md` and `reference/05-audio-build-and-mix.md`. `PK.cue` gives the list of moments |
| Real call clips and real screens, played inside paper frames | not here. Put a real screenshot in with an `<img>` and `PK.cutout`. For clips, see `reference/02-brief-and-sources.md` §4 and `reference/06-visual-system.md` §8 |
| A mascot | not in the kit, and not part of the look |
| Props drawn for that film (people seen from above, a table, a phone, doors) | not in the kit. Draw your own as flat shapes and give them `PK.cutout` |
