# The look

The laws of the Vox paper look, each with its reason. Read this before you build. `components.md` gives you the pieces. This file tells you when a piece is right and when it is wrong.

**The look in 1 sentence:** a desk seen from above, where every thing is a piece of cut paper that a hand put down, and a blue pen wrote on it.

Every law below follows from that sentence. A sheet of paper can lie on a desk. So can a strip of tape, a printed photo and a pen line. A glow cannot. A blur cannot. A card that floats above the page on a soft shadow cannot. When you are not sure about a thing, ask 3 questions:

1. Could I make this with paper, scissors, tape and 1 blue pen?
2. Is there 1 lamp? Every shadow falls the same way: right and down.
3. Did a hand put it there? It is a little crooked. It landed in steps. It did not glide.

A "no" to any of them means the thing does not belong.

Numbers in this file are given 2 times where they differ: for a **page** (`kit/vox.css`, sizes in CSS px) and for a **film** (`kit/film/paperkit.js`, a 1920 x 1080 frame).

## Contents

1. [The ground: a bone grid desk](#1-the-ground-a-bone-grid-desk)
2. [Paper](#2-paper)
3. [The hard shadow](#3-the-hard-shadow)
4. [Tape](#4-tape)
5. [The blue pen](#5-the-blue-pen)
6. [The highlighter](#6-the-highlighter)
7. [Type](#7-type)
8. [Colour: one job per colour](#8-colour-one-job-per-colour)
9. [Real material](#9-real-material)
10. [Labels](#10-labels)
11. [The banned list](#11-the-banned-list)
12. [10 checks before a page or a frame is done](#12-10-checks-before-a-page-or-a-frame-is-done)
13. [How to re-skin for another brand](#13-how-to-re-skin-for-another-brand)

---

## 1. The ground: a bone grid desk

**The law.** The ground is a desk covered with grid paper. It is the same desk from the top of the page to the bottom, and it does not move.

| Part | Value |
|---|---|
| Colour | Bone `#F5F3EF` |
| Grid | a line every 40 px, 1 px wide, Stone `#C9C6BF` at 44% |
| Fade | the grid is full in the middle and falls to 24% at the edges |
| Light | 1 pale pool, 1500 x 1100 px, a little above the middle |
| Grain | fine noise over all of it, at 15% |

**Why.**

- **A white page reads as a website. Bone reads as paper.** The ground has to be a material before anything on it can be one.
- **The grid is a ruler.** A sheet turned 1.5 degrees only looks turned when there is something straight beside it. On a plain ground a small tilt looks like a layout bug. On a grid it looks like a hand.
- **The grid shows where the paper is.** Paper `#FDFDFC` on Bone `#F5F3EF` is almost the same colour. What you see is the grid stopping at the paper's edge, and the shadow.
- **The fade and the light stop it from looking like wallpaper.** An even grid from edge to edge is a spreadsheet. A real desk is brighter under the lamp.

**How, on a page.** Once, right after `<body>`:

```html
<div id="desk" aria-hidden="true"><i class="desk-grid"></i><i class="desk-light"></i><i class="desk-grain"></i></div>
```

**How, in a film.** `PK.film` builds the same desk. To change the grid:

```js
PK.film({ dur: 8, stage: { grid: 40 }, build(stage) { /* ... */ }, draw(t) { /* ... */ } });
```

**What goes wrong.**

- A section with its own background colour. The desk is cut into stripes and the page turns back into a website. For a band across the page use the `.torn` piece (see `components.md`): it is paper lying on the desk, with a torn edge and the desk on both sides.
- A dark ground. The paper stops reading as paper, and a hard shadow cannot be seen on black. A dark thing is a piece **on** the desk (`.pc--ink`), never the desk.
- A grid that scrolls, drifts or pulses. Paper does not crawl.

---

## 2. Paper

**The law.** Every block of content is a piece of paper: a flat colour, an edge cut with scissors or torn by hand, a small angle, a hard shadow. Nothing else may hold content.

### The edge

| Edge | Use it for | How |
|---|---|---|
| **Cut** (scissors) | cards, notes, slips, sheets | `data-cut="seed,rough,nx,ny"` on a `.pc` |
| **Torn** | a band across the whole page, the bottom of a note, the sheet that wipes a film to a new topic | `.torn`, or `torn: { b: 12 }` in `PK.sheet` |
| **Straight** | graph paper, a printed photo, a real screen | `.sheet`, `.pic`, `.frame` |

```html
<div class="pc rv" data-cut="7,1.6,12,6" style="--rot:-1.5deg;width:230px">
  <i class="pc__sh"></i>
  <div class="pc__face" style="padding:18px 20px"><p class="h3">Sample card.</p></div>
</div>
```

```js
const card = PK.sheet(layer, { x: 200, y: 300, w: 480, h: 330, rot: -1.5, seed: 7 });
PK.el('div', 'abs t', card.body, 'Sample', 'left:40px;top:90px;font-size:120px');
```

**Why a cut edge.** A CSS rectangle has 4 perfect sides. The eye knows that shape: it is a web card. A side that wanders by 1.6 px is still straight to read, but it is no longer perfect, and that is enough for the eye to file it under "paper".

**Rules of the edge.**

- **Every piece has its own seed.** 2 pieces with the same seed and size have the same edge, and the eye sees a rubber stamp.
- **The scissors wander 1.2 to 2.4 px on a page.** Under 1 px you cannot see it. Over 3 px it looks chewed.
- **Torn is for paper only.** A photo or a real screen keeps a clean edge. A torn screenshot looks damaged, not hand-made.
- **1 edge treatment per piece.** Cut, or torn, or a paper border. Not 2.
- **No rounded corners on paper.** See the banned list.

### The paper border

A picture, a real screen or a coloured piece gets a border of plain paper around it, like a photo print. On a page that is `.pic` and `.frame` (border `--b`, 6 to 11 px). In a film it is `border: 9` in `PK.sheet`, or `PK.cutout` for a shape that is not a rectangle:

```js
PK.cutout(shapeEl, 8, [9, 11, .2]);   // an 8 px paper edge that follows the outline, and a hard shadow
```

**Why.** The border is what turns a picture into an object. Without it a photo is a hole in the page. With it the photo is a print that somebody laid down.

### Flat colour

Paper is 1 flat colour: Paper, Fog, Bone, Ink or Blue (`.pc--fog`, `.pc--bone`, `.pc--ink`, `.pc--blue`). No fill that changes from one side to the other.

Blue paper carries small print dots that fade in from one corner (`.pc--blue` on a page, `dots: true` in `PK.sheet`). **Why:** a big flat blue rectangle looks like a button. The dots make it look printed.

**1 blue piece per screen, 1 per shot.** Why: blue is where the eye goes first. 2 blue pieces and the eye does not know where to go.

### The angle

- A piece people read for more than a second: **0.3 to 1 degree**.
- A slip, a tag, a small card: **1.5 to 2.5 degrees**.
- A picture: **up to 3 degrees**.
- **Neighbours turn opposite ways.** `-1.5deg`, then `1deg`, then `-2deg`.
- Never 0 on every piece (a grid of cards). Never the same angle on every piece (a fan). Never more than 3 degrees on text (hard to read).

On a page the angle goes in `--rot`, never in `transform`. Why: the landing counts from `--rot`. An angle written in `transform` is wiped out by the landing, and the piece snaps straight for a moment.

### A second sheet

`.pc--stack` puts a Fog sheet under the first one, a few px out and at another angle. Use it on 1 big sheet per screen. Why: 1 sheet is a card, 2 sheets are a pile on a desk.

---

## 3. The hard shadow

**The law.** Every piece casts 1 shadow. It is a copy of the piece's own shape, moved right and down, in grey ink at 16%. **Its blur is 0. Always.**

| | Page | Film (1920 x 1080) |
|---|---|---|
| A normal piece | `7px 8px` | `10px 12px` |
| A small piece (slip, label, pill) | `5px 6px` to `6px 7px` | `5px 6px` to `7px 9px` |
| A big sheet, the big print | `9px 11px` | `10px 12px` |
| Colour | `--hard`: `rgba(20,20,22,.16)` | the same |
| On small dark pieces (the pill, the tag) | up to `.22` | up to `.28` on a cut-out |
| Blur | `0` | `0` |

```html
<i class="pc__sh"></i>                      <!-- inside a .pc: the shadow takes the same cut as the face -->
```
```css
.my-straight-piece{box-shadow:9px 11px 0 var(--hard)}   /* a piece with straight edges */
```
```js
PK.sheet(layer, { x: 100, y: 100, w: 400, h: 260, shadow: [10, 12, .16] });   // [right, down, alpha]
```

**Why hard.** A soft shadow means "this floats above the page under a big soft light". That is how every app card looks. A hard shadow means "this lies flat on a desk under 1 lamp". The shadow is the single strongest signal in the look. A page with every other law right and soft shadows still looks like a website.

**Why 16%.** The shadow must be a visible grey shape, with the grid showing through it. At 40% it becomes a black slab and the piece looks stuck on. At 8% it is gone and the piece sinks into the desk.

**Why a copy of the shape.** The shadow of a cut piece has the same wandering edge as the piece. That is why `.pc__sh` exists: a `box-shadow` would be a perfect rectangle behind a crooked piece.

**What goes wrong.**

- Any blur radius. `box-shadow:0 10px 30px rgba(0,0,0,.1)` is the most common way this look is lost. Search your CSS for `box-shadow` and check that the third number of each one is `0`.
- Shadows that fall different ways. There is 1 lamp. Up or left is never right.
- 2 shadows on 1 piece, or a coloured shadow.
- A shadow on ink. Pen strokes, the marker and handwriting have no shadow: they are in the paper, not on it.
- The same big shadow on a tiny piece. A 10 px shadow under a 40 px label lifts it off the desk. Small piece, small shadow.

---

## 4. Tape

**The law.** Tape holds down the few pieces that matter most. It is grey, a little see-through, with pinked (zig-zag) ends. It goes on after the piece has landed.

```html
<div class="pc rv" data-cut="401,1.6,16,22">
  <i class="pc__sh"></i>
  <div class="pc__face" style="padding:28px 24px"><p class="h3">Sample list</p></div>
  <i class="tape tape--c" aria-hidden="true"></i>          <!-- top centre. After the face, so it lies on top -->
</div>
```
```html
<i class="tape tape--l" aria-hidden="true"></i><i class="tape tape--r" aria-hidden="true"></i>   <!-- the 2 top corners of a picture -->
```
```js
const tape = PK.tape(card.el, { x: 176, y: -18, w: 128, h: 36, rot: -4 });   // in card.el, so it lands with the card
PK.on(tape, t, landTime + 2 / 12);                                           // in draw: it goes on 2 frames after the landing
```

| | Value |
|---|---|
| Colour | `rgba(226,223,216,.9)`: Fog, a shade darker, 90% |
| Size on a page | 64 to 116 px long, 18 to 30 px high. Top centre: 108 x 28 px |
| Angle | top centre: -3 degrees. Corners: -38 and 36 degrees |
| Each strip | its own small angle. Never 2 strips exactly parallel |

**Why.**

- **Tape is a second kind of "a hand was here".** The cut edge says a hand made the piece. The tape says a hand fixed it there.
- **Grey, so it is not a colour.** Yellow or cream tape would be a second accent. Blue has that job.
- **Tape is rare, so it means something.** It says "this one stays". Tape 1 or 2 pieces per screen: the sheet with the list, the big print, the receipt. Tape on every card says nothing.
- **It goes on after the landing.** A hand puts the paper down, then tapes it. Tape that flies in with the paper is a sticker.

**What goes wrong.** Tape in the middle of a side. Tape under the piece. Tape with a soft shadow. Tape as a divider or a bullet.

---

## 5. The blue pen

**The law.** Somebody went over the desk with 1 blue pen. Every mark is that pen: ticks, crosses, underlines, rings, arrows, short notes in handwriting. The pen writes after the paper is down, and it draws its stroke from start to end. It never fades in.

| | Page | Film |
|---|---|---|
| Colour | `--blue` `#007AFF` | `PK.brand.blue` |
| Stroke | 3 to 3.4 px, round ends | 7 to 10 px, round ends |
| Handwriting | Caveat 700, 21 to 44 px | Caveat 700, 70 px or more |
| Draw time | 0.18 to 0.4 s, in 3 to 5 steps | 0.25 to 0.42 s, in 3 to 5 steps |

```html
<span class="pen-u">four in five<svg viewBox="0 0 120 10" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path pathLength="1" d="M2 6.4C30 3.2 66 2.4 118 4.8"/></svg></span>
```
```html
<p class="hand hand--big ink rv">a sample note</p>
```
```js
const ring = PK.ring(card.body, 240, 160, 420, 220);   // in build: centre x, centre y, width, height
PK.pen(ring, t, 3.0, 5 / 12);                          // in draw: starts at 3.0 s, takes 5 frames
```

The marks on a page (`.pen-x`, `.pen-tick`, `.pen-u`, `.pen-ring`, `.pen-arrow`, `.hand`, `.ink`) are in `components.md` part 6. The marks in a film (`PK.ring`, `PK.underline`, `PK.tick`, `PK.arrow`, `PK.note`) are in `film.md`.

**Why.**

- **The pen is the voice.** Paper shows the facts. The pen says what to think about them: "this one", "not this", "look here". That is why it is the accent colour and nothing else is.
- **A mark must point at something real.** A ring goes around a number. An underline goes under the words that carry the claim. A pen mark that points at nothing is decoration, and decoration in the accent colour steals the eye from the point.
- **It draws on, in steps.** A hand moves a pen from one end of a line to the other. A mark that fades in was printed, not written.
- **After the paper.** Nobody writes on a sheet that is still in the air.

**Rules.**

- 1 pen. All marks are the same blue and close to the same width.
- No shadow under ink.
- Not on blue paper: blue on blue cannot be seen.
- Handwriting is a side remark of 1 to 8 words. Never a headline, never a number someone will check, never the only place a fact appears.
- At most 1 handwritten note per screen or shot, next to the mark it explains.
- Vary the shape. The kit has 3 ticks and 3 crosses so no 2 neighbours in a list are the same stroke.

---

## 6. The highlighter

**The law.** 1 swipe of a see-through blue marker behind the 1 or 2 words that carry the point. It lies under the type, has rough ends, sits a little crooked, and grows from left to right in 4 steps.

| | Value |
|---|---|
| Colour | blue at 26% (`rgba(0,122,255,.26)`). Behind a number in a sentence: 17% |
| Angle | -0.8 degrees (a number: -1.2) |
| Box | from 0.2em under the top of the line to 0.05em above its bottom, 0.14em wider than the words on each side |
| Grows in | 0.34 s, 4 steps |

```html
<h2 class="h2">Sample bread, <span class="nb"><span class="hl">baked twice</span>.</span></h2>
```
```html
<p class="proof">Sample line: <b class="num">2</b> bakers, <b class="num num--big">640</b> loaves a week.</p>
```
```js
const label = PK.label(layer, [['by', 1.58], ['9 am', 1.66]], 1090, 540, 150);   // in build
const mark = PK.markWord(label.words[1]);                                         // behind the second word
mark.at(t, 23 / 12);                                                              // in draw
```

**Why.**

- **Emphasis without a second weight or a second font.** The words stay the same size, weight and colour. The marker does the shouting, the type stays calm.
- **1 or 2 words.** A marker over a whole line is a coloured bar with text on it, and nothing is picked out any more.
- **1 swipe per headline, 1 per shot.** 1 swipe says "this is the point". 2 swipes say nothing.
- **Under the type.** A real marker is see-through and the print shows through it. A swipe over the type greys the letters.

**Do not** change the colour of the marked words as well. Marker or blue words (see part 7), not both on the same words.

---

## 7. Type

**The law.** 3 voices, each with 1 job. No others.

| Voice | Font | Job |
|---|---|---|
| **Display** | Manrope 800, tight | headlines, labels, numbers |
| **Text** | General Sans 400 to 600 (falls back to Manrope) | anything of 1 line or more that is read, not looked at |
| **Hand** | Caveat 700, blue | the pen's side remarks |

```html
<h2 class="h2">A sample headline with <span class="blue">2 words</span> in blue.</h2>
<p class="txt">A sample paragraph in the text voice.</p>
<p class="hand">a sample note</p>
```
```js
PK.el('div', 'abs t', card.body, 'Sample', 'left:40px;top:60px;font-size:120px');           // display: class t
PK.el('div', 'abs gs', card.body, 'Sample text', 'left:40px;top:200px;font-size:28px');     // text: class gs
PK.note(layer, 'a sample note', 1200, 780, 110, -4);                                        // hand
```

### Sizes

| | Page | Film (1920 x 1080) |
|---|---|---|
| Biggest display | `.h1`: 32 to 72 px | 150 to 212 px |
| Headline | `.h2`: 32 to 59 px | 108 px |
| Small display | `.h3`: 21 to 28 px | 44 px and up |
| Text | 16 to 23 px | **24 px is the floor** |
| The source line | `.src`: 16 to 17 px | 22 px |
| Smallest type anywhere | 14 px (a name under a card) | 22 px |

**Why a floor.** A page is read on a phone in daylight. A film is watched in a feed, at a third of its real size. Small grey captions are the first thing nobody can read. If a thing is not worth 16 px on a page or 24 px in a film, it is not worth showing.

### Setting display type

- Letter spacing gets tighter as the type gets bigger: `--ls-s` -0.015em, `--ls-m` -0.03em, `--ls-l` -0.04em, `--ls-xl` -0.05em.
- Word spacing `.06em` on headlines. Why: tight letters close the gaps between words, and the words start to run together.
- Line height 1.04 to 1.06 on headlines, 1 on a label.
- Sentence case. Not all capitals. Why: capitals in Manrope 800 shout, and the look is calm.

### Emphasis

**1 or 2 words in the accent, at the same weight.** Use `.blue` (blue words) or `.hl` (the marker). Nothing else.

- Not bold inside a headline: it is already 800.
- Not a bigger size for 1 word.
- Not a CSS underline: the pen underlines (`.pen-u`).
- Not italics. See the banned list.
- Small blue text on paper uses `--blue-deep` `#0060CC`. Why: `#007AFF` on paper is too pale to read under about 20 px.

**Why only 1 or 2 words.** Emphasis is a pointer. A pointer at half the sentence points at nothing.

### Numbers

Numbers are display type with `font-variant-numeric:tabular-nums` (`.num` does it). Why: a number is looked at, not read, and tabular digits do not jump sideways when a number changes.

---

## 8. Colour: one job per colour

**The law.** Each colour has 1 job. A colour that turns up in a second job has stopped meaning anything.

| Token | Value | Its 1 job |
|---|---|---|
| `--bone` | `#F5F3EF` | the desk |
| `--paper` | `#FDFDFC` | paper |
| `--fog` | `#E9E7E2` | the sheet under a sheet, a stand-in for a picture, the wipe sheet |
| `--stone` | `#C9C6BF` | grid lines, grey drawn objects |
| `--ink` | `#141416` | type, the pill, a dark piece. As `--hard` (16%): every shadow |
| `--muted` | `#6B6862` | small grey type |
| `--blue` | `#007AFF` | **the accent**: the pen, the marker, 1 or 2 words, 1 blue piece per screen |
| `--blue-deep` | `#0060CC` | blue type under 20 px, hover |
| `--red` | `#E3262D` | **a price.** The tag (`.tag`, `.minitag`) and a price label in a story (`.lab--red`). Nothing else |
| `--gold` | `#FFD23F` | the 3 sparks on the tag |

```css
.my-note{background:var(--paper);color:var(--ink)}    /* use the tokens. Never write a new colour */
```

**The accent.** Blue is the only colour that asks for attention. So it marks only what deserves it: what the pen wrote, the 1 word that carries the point, the 1 piece that is the answer. Not a background. Not a border. Not an icon set. The pill button is Ink with a small blue round, on purpose: the button is found by its shape, and the blue stays rare.

**Red is for a price and nothing else.** Why: a price is the one thing on a page that must be found in half a second, and it must not be mixed up with "the point" (blue). The first page had red on exactly 1 object. Red text, a red badge or a red warning uses that up. Inside a story drawing the kit also uses red for 2 small things that are red in real life: a notification dot and a heart. That is the next rule, not a second accent.

**Everything else is grey paper.** Drawn objects are Ink, Stone, Fog and Paper. That is what makes the 1 blue thing work.

**Third-party colours stay inside their screens.** A screenshot of another product keeps that product's colours and fonts. Our palette is the frame around it. See part 9.

---

## 9. Real material

**The law.** What sits on the desk is real: real photos, real screenshots, real numbers. The paper look is the frame around real things. It is not a way to dress up invented ones.

- **Real photos of real people.** Never an AI portrait, never an invented face, never a stock face in place of a named person. Until the real photo arrives use a stand-in and say so:

```html
<i class="ini" aria-hidden="true">CB</i>               <!-- a round block with initials. Use a real photo here -->
<div class="ph">use a real picture here</div>          <!-- a flat block, 16:10 -->
```

- **Real screens look like themselves.** A screenshot of a mail inbox keeps the inbox's own colours, fonts and round corners. Do not recolour it to match. Give it a paper border, a hard shadow, tape and a small angle (`.pic`, `.frame`). Why: the screen is the evidence. The moment it is restyled, it stops being evidence and becomes an illustration.
- **Sample material says "Sample".** Any made-up name, number or profile carries a plain line that says so (`.src` on a page, `PK.source(stage.lens, 'Sample data')` in a film). Why: in this look everything reads as a document on a desk, so an invented one reads as proof.
- **Every number is true and has a source.** A number on paper looks like a receipt.
- **The pen lands on real material.** At least 1 pen mark per screen or shot touches a real thing: a ring on a real number, a line under a real sentence in a real screenshot. Why: that is the look doing its work, a person showing you the evidence.

```html
<figure class="pic rv" style="--rot:-2deg;width:230px">
  <div class="ph">use a real picture here</div>
  <i class="tape tape--c"></i>
</figure>
```

**A drawn object is fine when it is plainly a drawing:** flat shapes in Ink, Stone, Fog and Paper, a paper edge, a hard shadow. A person can be a flat paper shape seen from above or a block with initials. Never a drawn face.

---

## 10. Labels

**The law.** Words on the desk are labels: **1 to 4 words, on an object or right beside it.** A sentence is text (it goes on a piece of paper, in the text voice) or it is spoken (in a film).

```html
<span class="hand hand--big">sample note</span>
```
```js
PK.label(layer, [['3', -1, PK.brand.blue], ['things']], 150, 110, 200);   // 2 words of display type
```

Good: `312 loaves`. `sold out`. `by 9 am`. `every day`.
Bad: `Our bakery sells 312 loaves every day before 9 am`.

**Why.**

- **Big type is a picture of a word.** The eye takes in 3 words at a glance. It has to read 12. A sentence in display type turns the picture into a slide.
- **A label needs its object.** "0 posts" beside an empty profile is a finding. "0 posts" alone in the middle of the frame is a title card.
- **In a film the voice already says the sentence.** Type that repeats the whole spoken line makes people read and listen at once, and they do neither.

On a page a headline is the exception: it may be a sentence, in `.h1` or `.h2`, with 1 or 2 words marked. Everything else on the desk is a label or a piece of paper with text on it.

---

## 11. The banned list

Each of these breaks the "desk" sentence at the top. For each one: why, and what to do in its place.

| Banned | Why | Do this |
|---|---|---|
| **Gradients as decoration** (a fill, a button, a headline, a background that changes colour) | Paper is 1 flat colour. A gradient is a screen effect and reads as "app" at once. | A flat token. For depth use a second sheet (`.pc--stack`) or a paper border. |
| **Blur** (`filter:blur`, `backdrop-filter`, frosted panels, a blur as something comes in) | Nothing on a desk is out of focus. Blur says "glass", and glass is the opposite of paper. | A hard cut or a stepped landing. To push a thing back, make it Fog or put it under another piece. |
| **Glow** (coloured `box-shadow`, `text-shadow`, a halo behind the hero) | Paper is lit by a lamp. It does not give off light. | A blue piece, a marker swipe, or a paper shape behind the thing. |
| **Soft shadows** (any blur radius) | See part 3. It is the fastest way to lose the look. | `7px 8px 0 var(--hard)`. |
| **Rounded SaaS cards** (`border-radius:12px`, a 1 px border, a soft shadow) | Scissors do not cut round corners. The round card is the most common shape on the web. | `.pc` with `data-cut`. Radius 0. |
| **Chips, pills as tags, eyebrows** (the small capitals line over a headline, badges, category tags) | They are interface furniture. A desk has no interface. They also put tiny type at the top of every block. | Say it in the headline, or cut it. For a real label use a paper strip (`.lab` in a story) or the pen. |
| **Italics** | The 3 voices are upright. A slanted Manrope is a fourth voice with no job. `vox.css` turns italics off on `<i>`. | The marker, or blue words. |
| **Emoji and icon sets** | An emoji is somebody else's drawing in somebody else's colours. | A pen mark (tick, cross, arrow) or a flat drawn shape. |
| **Crossfades and dissolves** (opacity from one thing to the next) | 2 sheets of paper cannot be half there. A dissolve is a software effect. | A hard cut. For a change of topic in a film, the torn paper wipe (`PK.wipe`). On a page, pieces land, they do not fade. |
| **Em dashes** | House rule for all copy. They also read as machine writing. | A full stop, a comma, or a new piece of paper. |
| **Glides** (a paper piece that eases smoothly into place) | A hand puts paper down. It does not slide it in on rails. | 4 steps (`rv`, `Vox.slap`, `PK.slap`). See `motion.md`. |
| **An AI or invented face** | See part 9. | A real photo, or `.ini` with initials. |

**The honest exceptions.** A few things in the kit look like banned things and are not. Know them so you do not "fix" them, and do not use them as a licence.

- **4 gradients that draw a real thing:** the grid lines of the desk, the pool of lamp light, the gloss on the tape, and the shine on the red price tag. Each one is light on a material. None is a fill.
- **Round things that are round in real life:** the pill button, the hole in the tag, a round photo of a person. The pill is the 1 control on the page and it looks like nothing else on the desk on purpose. Paper pieces stay square.
- **Smooth motion for type and the camera.** Words rise smoothly, a page fades its text up, a film camera pushes in. Only paper, pen and marker move in steps. See `motion.md` and `film.md`.
- **1 soft thing:** text on a page fades up 18 px as it scrolls in. It is text, not paper.

---

## 12. 10 checks before a page or a frame is done

Take a screenshot. Look at it, not at the code.

1. **Squint.** Do you see a desk with things on it? Or a website with paper stickers?
2. **Shadows.** All hard, all to the right and down, all grey. Search the CSS for `box-shadow`: every blur is `0`.
3. **Blue.** Count the blue things. 1 blue piece at most, plus pen marks. Cover the blue with your hand: is the point of the screen gone? It should be.
4. **Red.** It is on a price, or it is not there.
5. **Angles.** No 2 neighbours at the same angle. No text turned more than 3 degrees.
6. **Edges.** No rounded card. No 2 pieces with the same seed.
7. **Marks.** Every pen mark points at something. 1 marker swipe per headline.
8. **Type.** 3 voices. Nothing under 14 px on a page or 22 px in a film. No italics, no capitals line, no eyebrow.
9. **Material.** Every face is a real photo or a block with initials. Every sample says "Sample". Every screen has its own colours.
10. **Words.** Every label is 1 to 4 words. No em dash anywhere.

Then the motion checks in `motion.md` (page) or `film.md` (film).

---

## 13. How to re-skin for another brand

The look is the laws, not the colours. Another brand changes 5 tokens and keeps everything else.

### Change these 5

| # | Token | What to put there | Keep in mind |
|---|---|---|---|
| 1 | `--blue` and `--blue-deep` | the brand's 1 accent, and a darker shade of it for small type | It must be a colour a pen could be: strong and clear on white paper. A pale or a very dark accent cannot be seen as ink. |
| 2 | `--bone` | the brand's lightest warm or cool off-white | Light, and not pure white. If the brand has only white, use `#F6F5F2`. |
| 3 | `--ink` and `--hard` | the brand's darkest neutral. `--hard` is the same colour at 16% | Not pure black. |
| 4 | `--display` | the brand's headline font | Heavy and upright. Check the letter spacing: `-.04em` suits Manrope and may be too tight for another font. |
| 5 | `--body` | the brand's text font | Any plain sans. |

Optional: `--paper`, `--fog` and `--stone` when the brand's greys are warmer or cooler (keep the 3 steps: paper lightest, fog, stone), and `--red` when the brand has its own price colour.

```css
/* after vox.css, or edit :root in vox.css */
:root{
  --blue:#0A7F5A; --blue-deep:#086247;
  --bone:#F3F1EA;
  --ink:#1B1A17; --hard:rgba(27,26,23,.16);
  --display:"Your Display Font",Arial,sans-serif;
  --body:"Your Text Font",system-ui,sans-serif;
}
```

**The tokens are not the whole job.** `vox.css` and `vox-scenes.css` also write 4 colours as plain numbers, because CSS cannot add an alpha to a token. Replace them too. Run this in the folder that holds the 2 files (the numbers after each slash are your colours as red, green, blue):

```bash
perl -pi -e 's/0,122,255/10,127,90/g'   vox.css vox-scenes.css   # the accent, see-through: the marker, the graph lines
perl -pi -e 's/0,40,120/4,60,42/g'      vox.css vox-scenes.css   # a dark shade of the accent: print dots on blue paper
perl -pi -e 's/20,20,22/27,26,23/g'     vox.css vox-scenes.css   # the ink, see-through: shadows
perl -pi -e 's/201,198,191/200,196,186/g' vox.css                # the grid lines of the desk (Stone)
grep -c "0,122,255" vox.css vox-scenes.css                       # must print 0 for both files
```

Also by hand, only if you changed them: `#F5454B` and `#C4181F` in `vox.css` are the light and dark edge of the red tag, and `rgba(0,34,120,.2)` is the shade on the loader sheet.

**In a film** it is 1 object. Set it before `PK.film` runs:

```js
PK.brand.blue = '#0A7F5A'; PK.brand.bone = '#F3F1EA'; PK.brand.ink = '#1B1A17';
PK.brand.display = '"Your Display Font", Arial, sans-serif';
PK.brand.fonts = [['Your Display Font', 'fonts/your-display.woff2', '600 800'], ['Caveat', '../fonts/caveat-var.woff2', '400 700']];
```

Shadows, the marker and the print dots are worked out from `PK.brand`, so nothing else needs replacing. Colours must be 6-digit hex.

### These stay, whatever the brand

- **1 accent.** A brand with 3 brand colours still gets 1 pen. Pick the one that looks most like ink. The others may appear only inside the brand's own real material (its logo, its screenshots).
- **A light desk with a grid.** A brand with a dark identity puts its dark colour on pieces (`.pc--ink`), not on the desk.
- **The hard shadow:** the ink colour, 16%, blur 0, right and down.
- **Cut edges, small angles, seeded.**
- **Grey tape.**
- **The pen is the accent colour, and the pen is the only thing in the accent colour** besides 1 piece and 1 or 2 words.
- **A hand font for the pen.** Caveat is free to keep. If the brand has its own, it must look written with a pen, not a brush and not a script for weddings.
- **A price colour that is not the accent,** used for a price only.
- **The motion:** paper in steps, type and camera smooth, the pen last.
- **The banned list.**

### Check the re-skin

Open the page and run the 10 checks in part 12 again. Then 3 more:

1. **Is the accent readable as handwriting?** Look at a `.hand` note at phone size. If it is hard to read, the accent is too pale: darken it, or use `--blue-deep` for `.hand`.
2. **Can you see the marker and still read the words on it?** 26% of a dark accent may be too heavy. Lower the alpha of `.hl::before` until the letters are crisp.
3. **Can you still see the paper on the desk?** If `--bone` and `--paper` came out the same, the pieces vanish. Paper must be the lighter one.
