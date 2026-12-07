# Scenes: the scroll story

A scroll story is a long, pinned part of a page. The reader scrolls, and paper pieces land, bars grow and numbers count. This file explains the engine in `kit/vox-scenes.js` and the styles in `kit/vox-scenes.css`.

Everything here is tested with made-up data. The sample shop, "The Corner Bakery", does not exist. "The source page" means the landing page this kit was taken from.

## Contents

1. [When to use a story](#1-when-to-use-a-story)
2. [The model in 10 lines](#2-the-model-in-10-lines)
3. [Set up the page](#3-set-up-the-page)
4. [Build a story from data](#4-build-a-story-from-data)
5. [Write a scene by hand](#5-write-a-scene-by-hand)
6. [The pieces you can put in a drawing](#6-the-pieces-you-can-put-in-a-drawing)
7. [The builders](#7-the-builders)
8. [Add your own builder](#8-add-your-own-builder)
9. [The API](#9-the-api)
10. [Pinned, phone, motion off](#10-pinned-phone-motion-off)
11. [How long a story should be](#11-how-long-a-story-should-be)
12. [Timing inside a scene](#12-timing-inside-a-scene)
13. [Mistakes the source avoided](#13-mistakes-the-source-avoided)
14. [Test a scene at 0, .5 and 1](#14-test-a-scene-at-0-5-and-1)
15. [Before you ship](#15-before-you-ship)

## 1. When to use a story

Use a story when you have a sequence to show: before, what changed, after. A story costs the reader 5 to 9 screens of scroll, so it must earn them.

Do not put your only proof inside a story. On the source page, the first draft made the reader open a scroll story for each case. A review of that draft said this was too much. The fix was a wall of cards with every result visible at once, and the full story one click away. Keep that order: the facts first, the story for those who want it.

## 2. The model in 10 lines

1. A **story** (`.story`) is a list of **scenes** (`.scene`).
2. Each scene has a **weight**, `data-w`. A scene with weight 1.3 gets 30% more scroll than a scene with weight 1.
3. The engine gives each scene 1 number: `--p`. It runs from 0 (the scene starts) to 1 (the scene ends).
4. Every moving piece has class **`.fx`**.
5. Each piece has its own start, **`--at`**, and its own length, **`--d`**. Both are parts of the scene, from 0 to 1.
6. From those 3 numbers the CSS works out the piece's own progress: `--t = clamp(0, (--p - --at) / --d, 1)`.
7. At `--t: 0` the piece is away, turned and clear. At `--t: 1` it is in its place. The script never touches a piece.
8. Wide window: the story is pinned and the scroll drives `--p`.
9. Phone: no pin. Each scene plays once, by itself, when it is seen.
10. Motion off: `--t` is 1 everywhere. Every scene shows its final state.

Why this shape: the timing of a piece sits on the piece, in the HTML, next to its position. You can read 1 line and know where the piece is, when it comes and how. There is no timeline file to keep in step.

## 3. Set up the page

Load order matters. `vox.js` makes `window.Vox`, and `vox-scenes.js` adds to it.

```html
<link rel="stylesheet" href="kit/vox.css">
<link rel="stylesheet" href="kit/vox-scenes.css">
...
<script defer src="kit/vox.js"></script>
<script defer src="kit/vox-scenes.js"></script>
```

3 rules for the page around a story:

- No box around the story may have `overflow: hidden`, `auto` or `scroll`. Such a box breaks `position: sticky`, so the story cannot pin. Use `overflow-x: clip` if you must cut something. The engine checks this. If it finds such a box it prints a warning and plays the story scene by scene.
- Do not give the story a fixed height. The engine sets the height.
- Put normal page content before and after the story. The reader scrolls into it and out of it like any other section.

## 4. Build a story from data

Give `Vox.story` an empty element and a list of scenes. Each scene is `[builder name, data]`.

```html
<div id="slot"></div>

<script defer src="kit/vox.js"></script>
<script defer src="kit/vox-scenes.js"></script>
<script>
  // deferred scripts run before DOMContentLoaded, so Vox is ready here
  document.addEventListener('DOMContentLoaded', () => {
    Vox.story(document.getElementById('slot'), {
      key: 'bakery',
      title: 'Sample: Corner Bakery',
      mark: 'CB',
      scenes: [
        ['intro',  { k: 'Sample story', h: 'The Corner Bakery.', sub: 'A made-up shop with 2 ovens and 1 van.', labs: ['2 ovens', 'Since 2019', '1 delivery van'], note: 'sample data' }],
        ['week',   { h: 'The week was already full.', sub: 'Baking. Orders. Deliveries.', src: 'The calendar is a drawing, not a real diary.', slips: ['Bake', 'Orders', 'Delivery', 'Stock'], sticky: 'new website?', note: 'no room left' }],
        ['tabs',   { k: 'Sample: April', h: 'Then 5 jobs got an owner.', sub: '1 person for each part of the shop.', hub: 'The bakery', tabs: ['Baking', 'Counter', 'Delivery', 'Stock', 'Books'] }],
        ['series', { h: 'The numbers moved.', from: 180, to: 1620, unit: 'loaves in July, the best sample month', stamp: '9x', line: 'Sample data.', series: [['Dec', 180], ['Jan', 260], ['Feb', 410], ['Mar', 520], ['Apr', 760], ['May', 1150, '1.2K'], ['Jun', 940], ['Jul', 1620, '1.6K']] }],
        ['quote',  { k: 'a sample quote', h: 'And the mornings came back.', quote: 'I stopped doing the books at midnight.', who: 'Sample Baker, owner' }],
        ['end',    { big: '9x', sub: 'From 180 to 1,620 sample loaves a month.', cta: { label: 'Book a call', href: '#book' } }]
      ]
    });
  });
</script>
```

A scene can also be an object: `{ type: 'intro', h: '...' }` is the same as `['intro', { h: '...' }]`.

### No script of your own

Put the data in the page as JSON. The engine finds every `[data-vox-story]` when it loads.

```html
<div data-vox-story>
  <script type="application/json">
  { "title": "Sample: Corner Bakery", "mark": "CB",
    "scenes": [
      ["number", { "k": "Sample number", "to": 520, "unit": "loaves in a made-up month." }],
      ["end", { "big": "520", "sub": "Sample data." }]
    ] }
  </script>
</div>
```

## 5. Write a scene by hand

You do not need a builder. A scene is plain HTML. This is a full, tested example: a paper note lands, a label lands on it, a pen line draws itself, a number counts.

```html
<article class="story" data-vox-story data-title="Sample: written by hand" data-mark="HW">

  <section class="scene" data-w="1">
    <div class="scene__in">

      <div class="sc-txt">
        <p class="sc-k fx" style="--at:.02;--fy:20px">Sample</p>
        <h3 class="sc-h fx" style="--at:.05">1 note lands on the desk.</h3>
        <p class="sc-sub fx" style="--at:.16">Then a label, then a pen line, then a number.</p>
      </div>

      <div class="sc-art">
        <!-- 1. the note: cut paper, comes from above, turned 10 degrees more than its resting angle -->
        <div class="abs fx pc" data-cut="41,2,14,10"
             style="left:8%;top:16%;width:72%;--at:.2;--d:.12;--fy:-30cqw;--fr:-2deg;--fr0:10deg;--fs:.1">
          <i class="pc__sh"></i>
          <p class="pc__face" style="padding:5cqw 6cqw 6cqw;font:800 6cqw/1.1 var(--display)">Bake 40 loaves by 6</p>
        </div>

        <!-- 2. a label, slapped on after the note is down -->
        <span class="abs fx lab lab--blue"
              style="left:60%;top:9%;--at:.38;--d:.07;--fy:-14cqw;--fr:3deg;--fr0:14deg;--fs:.3">Monday</span>

        <!-- 3. a pen line. The viewBox has the same shape as the drawing (5 by 4) -->
        <svg class="pen" viewBox="0 0 100 80" preserveAspectRatio="none"
             style="left:0;top:0;width:100%;height:100%" aria-hidden="true">
          <path pathLength="1" style="--at:.5;--d:.14" d="M14 37C30 35 50 39 70 36"/>
        </svg>

        <!-- 4. a number that counts from 0 to 40 while the scene runs from .66 to .86 -->
        <span class="abs fx lab lab--ink" style="left:20%;top:62%;--at:.66;--d:.07;--fy:12cqw;--fr:-2deg">
          <span class="cnt" data-from="0" data-to="40" data-at=".66" data-d=".2">40</span> loaves
        </span>
      </div>

    </div>
  </section>

  <section class="scene" data-w=".8"> ... </section>

</article>
```

What each part does:

| Part | Meaning |
|---|---|
| `class="story" data-vox-story` | `story` styles it, also with no script. `data-vox-story` asks the engine to mount it. |
| `data-title`, `data-mark` | The name and the 1 to 3 letters in the top bar. The engine adds the bar. |
| `class="scene" data-w="1"` | 1 scene and its weight. |
| `.scene__in` | The grid: words left, drawing right. 1 column on a phone. |
| `.sc-txt` | The words. `.sc-k` is the hand-written line, `.sc-h` the headline, `.sc-sub` the sub line, `.sc-src` a small source line. |
| `.sc-art` | The drawing. A box with a fixed shape: 5 by 4 on a wide screen, 1 by 1 on a phone. |
| `.abs` | `position: absolute`. Place the piece with `left` and `top` in %. |
| `.fx` | The piece moves. See the table below. |
| `data-cut="41,2,14,10"` | `Vox.paper` cuts the piece with scissors. The numbers are seed, roughness in px, corners along the long edge, corners along the short edge. |

Write the final state. The HTML above, with no script and no motion, is the finished picture. The `--f*` values only say where each piece comes from.

### The numbers on an `.fx` piece

| Property | Meaning | Default |
|---|---|---|
| `--at` | Where in the scene the piece starts, 0 to 1 | `0` |
| `--d` | How long it takes, as a part of the scene | `.1` |
| `--fx` | How far to the side it starts. Negative is left | `0px` |
| `--fy` | How far below it starts. Negative is above | `40px` |
| `--fr` | Its resting angle | the piece's `--rot`, or `0deg` |
| `--fr0` | Extra angle at the start. It unwinds as the piece lands | `0deg` |
| `--fs` | Extra size at the start. `.3` starts 30% bigger. `-1` grows from nothing | `0` |

The piece is clear at the start and solid after the first third of its move.

### Units

- Place pieces in `%` of the drawing.
- Size things in `cqw`. 1cqw is 1% of the drawing's width. The drawing is a different size on every screen, and `cqw` makes the pieces follow it. A piece sized in `px` is right on 1 screen only.
- `cqw` works inside `.sc-art` only. In `.sc-txt` use `px`: `--fy:20px`.

### Scene shapes

| Class on the `<section>` | Shape |
|---|---|
| none | Words left, drawing right (5 by 4) |
| `scene--wide` | Words centred on top, a wide drawing (16 by 8) under them |
| `scene--solo` | Words only, centred |
| `scene--end` | Words only, centred, with a very large `.sc-big` |

```html
<section class="scene scene--wide" data-w="1.2"> ... </section>
```

## 6. The pieces you can put in a drawing

These classes work inside a `.story` only. So your page can have its own `.col` or `.post` with no clash.

**A label.** A strip of paper with a hard shadow. Also `lab--ink`, `lab--blue`, `lab--red`.

```html
<span class="abs fx lab lab--ink" style="left:10%;top:70%;--at:.4;--d:.07;--fy:-18cqw;--fr:-3deg;--fr0:-14deg;--fs:.3">Since 2019</span>
```

**A hand note.** Blue pen.

```html
<span class="abs fx hand" style="right:3%;bottom:0;--at:.8;--d:.06;--fy:12px;--fr:-4deg">no room left</span>
```

**A print.** A picture with a white paper border and a hard shadow. Use a real photo or a real screenshot here.

```html
<div class="abs fx print" style="left:4%;top:9%;width:86%;--at:.1;--d:.16;--fy:46cqw;--fr:-2deg;--fr0:7deg">
  <img src="img/shop.jpg" alt="The shop front" width="900" height="558">
</div>
```

**An empty picture slot.** For a draft, when the picture is not there yet. It is a flat drawing, not a photo.

```html
<div class="abs fx print" style="left:4%;top:9%;width:86%;--at:.1;--d:.16;--fy:46cqw">
  <span class="slot" role="img" aria-label="An empty picture slot"><b aria-hidden="true">Your picture here</b></span>
</div>
```

**Tape.** `.tape` comes from `vox.css`. In a story it is 13cqw wide. Put it inside the piece it holds, and let it start after the piece has landed. Paper first, tape second: that is how a hand does it.

```html
<div class="abs fx print" style="left:12%;top:14%;width:70%;--at:.12;--d:.14;--fy:40cqw;--fr:2deg;--fr0:-8deg">
  <img src="img/menu.jpg" alt="The menu" width="900" height="558">
  <i class="tape fx" style="left:50%;top:-1.8cqw;margin-left:-6.5cqw;--at:.3;--d:.03;--fy:0px;--fs:.5;--fr:-3deg"></i>
</div>
```

**A sticker.** A round photo with a paper ring. Use a real photo of the person. With no photo, use the flat disc with initials. Never use an invented face.

```html
<img class="abs fx sticker" style="left:58%;top:50%;width:33%;--at:.28;--d:.1;--fy:-30cqw;--fr:4deg;--fr0:-14deg;--fs:.3" src="img/owner.jpg" alt="The owner" width="320" height="320">

<span class="abs fx sticker sticker--mark" style="left:58%;top:50%;width:33%;--at:.28;--d:.1;--fy:-30cqw;--fr:4deg;--fr0:-14deg;--fs:.3" aria-hidden="true"><b>CB</b></span>
```

**A sheet.** Blue graph paper with a hard shadow. The base for a chart or a table.

```html
<div class="abs fx sheet" style="inset:6% 3% 8% 3%;--at:.03;--d:.1;--fy:30cqw;--fr0:3deg"> ... </div>
```

**Cut paper.** A `.pc` piece from `vox.css`. Class `q-slip` gives it the look of a quote slip.

```html
<blockquote class="abs fx pc q-slip" data-cut="52,2,16,10" style="--at:.16;--d:.1;--fy:-24cqw;--fr0:9deg">
  <i class="pc__sh"></i>
  <p class="pc__face">“A sample quote.”</p>
</blockquote>
```

**A pen line.** It draws itself from its first point to its last. 3 rules: `pathLength="1"` on each path, `fill` stays empty, and the `viewBox` has the same shape as the box the svg fills. For a normal drawing that is `0 0 100 80`. For a wide one, `0 0 100 50`. `--pen` sets the thickness in viewBox units (default `.56`).

```html
<svg class="pen" viewBox="0 0 100 80" preserveAspectRatio="none" style="left:0;top:0;width:100%;height:100%" aria-hidden="true">
  <path pathLength="1" style="--at:.5;--d:.14" d="M14 37C30 35 50 39 70 36"/>
</svg>
```

**A counting number.** The engine counts it. Write the final number as the text, so it is right with no script.

```html
<span class="cnt" data-from="0" data-to="1620" data-at=".1" data-d=".5" data-ease="1">1,620</span>
```

`data-at` and `data-d` work like `--at` and `--d`. `data-ease="1"` slows the count at the end. `data-dp="1"` shows 1 decimal. A screen reader gets the final number, not the count.

**The big number and the stamp.**

```html
<p class="sc-big fx" style="--at:.08;--d:.08">
  <span class="cnt" data-from="180" data-to="1620" data-at=".1" data-d=".5" data-ease="1">1,620</span>
  <b class="stamp fx" style="--at:.64;--d:.05;--fy:0px;--fr:-8deg;--fr0:-16deg;--fs:.8">9x</b>
</p>
```

**A fact card.** 1 fact. Also `fcard--blue` and `fcard--ink`. Add `class="sm"` to the `<b>` when the fact is words, not a number.

```html
<div class="abs fx fcard fcard--blue" style="left:52%;top:13%;--at:.44;--d:.08;--fr:2deg;--fr0:14deg"><b>640</b><span>new customers</span></div>
```

## 7. The builders

A builder turns a small data object into a finished scene. All text is escaped, so data can never inject HTML.

Fields every builder takes:

| Field | Meaning |
|---|---|
| `w` | The weight. Each builder has a sensible default, shown below |
| `k` | The hand-written line above the headline (optional) |
| `h` | The headline |
| `sub` | The line under the headline |

Limits that keep a pinned scene inside its screen: a headline of 6 words or fewer, a `sub` of 110 characters or fewer, a label of 18 characters or fewer.

| Builder | Default `w` | Use it for |
|---|---|---|
| [`intro`](#intro) | .9 | Who or what the story is about |
| [`week`](#week) | 1.15 | A full calendar: "no time" |
| [`number`](#number) | .8 | 1 number, often the start line |
| [`tabs`](#tabs) (also `team`) | .95 | Parts or people that came in |
| [`cards`](#cards) | 1.1 | Up to 4 facts that do not share a scale |
| [`stack`](#stack) (also `posts`) | 1.3 | A row of things that went out |
| [`series`](#series) | 1.25 | A number over time |
| [`compare`](#compare) | 1.05 | Before and after on 1 scale |
| [`prints`](#prints) | 1 | 2 pictures |
| [`inbox`](#inbox) | 1.05 | A count that grew, shown as envelopes |
| [`quote`](#quote) | .95 | Somebody's own words |
| [`end`](#end) | .7 | The 1 thing to remember |

### intro

**Picture:** a print rises from below and lands a little turned. 2 strips of tape go on its top corners. A round sticker drops on its lower right corner. 3 labels land around it, one by one. A blue pen note appears under the sticker.

```js
['intro', {
  k: 'Sample story',
  h: 'The Corner Bakery.',            // left out: the story title
  sub: 'A made-up shop with 2 ovens and 1 van.',
  pic: { src: 'img/shop.jpg', alt: 'The shop front', w: 900, h: 558 },
  photo: 'img/owner.jpg', photoAlt: 'The owner',     // the round sticker. Use a real photo
  labs: ['2 ovens', 'Since 2019', '1 delivery van'], // up to 3
  note: 'sample data'                                // up to 16 characters
}]
```

- `pic` left out, or `pic: { label: 'Shop front' }`: an empty picture slot with that label. For drafts.
- `pic: false`: no picture. A large sticker in the middle with the labels around it.
- No `photo`: a flat disc with `mark` (or the story's `mark`). `sticker: false` hides it.

### week

**Picture:** a sheet of graph paper with 7 day columns rises. About 26 paper slips fly in from all sides, in no order, and land in the columns. A yellow sticky note sits half behind the top edge. 7 red dots pop up on the sheet. A pen note appears at the bottom right.

```js
['week', {
  h: 'The week was already full.',
  sub: 'Baking. Orders. Deliveries. No hour left for the website.',
  src: 'The calendar is a drawing, not a real diary.',
  slips: ['Bake', 'Orders', 'Delivery', 'Stock', 'Market', 'Invoices'],  // names, used in turn. Up to 10 characters each
  per: [5, 4, 5, 4, 5, 2, 1],        // slips for each day, 5 at most
  days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  pings: 7,                           // red dots, 0 to 12
  sticky: 'new website?',             // the yellow note. Up to 14 characters
  note: 'no room left',
  seed: 7                             // another number gives another layout
}]
```

Say that it is a drawing (`src`) unless it is somebody's real diary. The source page did.

### number

**Picture:** the hand-written line, then 1 big number that counts up. Beside it, 1 of 4 things: a sheet with 1 grey bar (the start line), a quote slip, fact cards, or nothing. With nothing, the words sit in the centre.

```js
['number', {
  k: 'Sample: the month before',
  to: 520,                            // from: 0 by default
  unit: 'loaves sold in a made-up March.',
  bar: { ratio: .32, label: 'March' } // the bar is 32% of the chart height
}]

['number', { k: 'Sample', to: 99.5, dp: 1, suffix: '%', unit: 'A number with words only.' }]

['number', { k: 'Sample', to: 312, unit: 'orders, from 1 flyer.', quote: 'Show me that it works first.', qd: 'sample date' }]
```

Other fields: `prefix`, `suffix`, `dp` (decimals), `line` (a small source line), `cards` (see [cards](#cards)).

Use `bar` only when a later `compare` scene draws the "after" on the same scale. Set `ratio` to `from / to` of that scene, so the 2 scenes show the same bar.

### tabs

**Picture:** a square of blue cut paper with initials rolls in from the left. An ink label, the hub, lands beside it. Blue pen lines run from the hub to the right, one by one. At the end of each line a paper tab slides in.

```js
['tabs', {
  k: 'Sample: April',
  h: 'Then 5 jobs got an owner.',
  sub: '1 person for each part of the shop.',
  hub: 'The bakery',                  // up to 12 characters
  tabs: ['Baking', 'Counter', 'Delivery', 'Stock', 'Books'],   // 2 to 7, up to 12 characters each
  mark: 'CB'                          // or photo: 'img/logo.png' for the square
}]
```

### cards

**Picture:** a headline, 1 big number that counts, and 4 fact cards that drop in 2 by 2: paper, blue, ink, paper.

```js
['cards', {
  h: 'What the month looked like.',
  to: 1620,                           // optional
  unit: 'sample loaves in 31 days',
  line: 'All 4 facts are made up.',
  cards: [
    ['84%', 'sold before noon'],
    ['640', 'new customers'],
    ['2 in 5', 'came back within a week'],
    ['Rye, sourdough, seed loaf', 'were the 3 top sellers', 'sm']   // 'sm': the fact is words, set it smaller
  ]
}]
```

A card can also be `{ big, cap, small: true }`. Keep `big` to 9 characters, or use `'sm'`.

Use `cards` when the facts were measured in different ways or over different times. A chart would join them and that would be a lie.

### stack

**Picture:** paper cards fly up from below and land in a row, one high, one low, each turned a little. Each has a small label on top and an ink label below with a number that counts. 3 dots pop under each card. The words sit centred above.

```js
['stack', {
  h: 'The orders went out.',
  sub: '7 sample order cards. The counts are made up.',
  items: [                            // 1 to 8
    { src: 'img/post-1.jpg', alt: 'A post about sourdough', top: '3 Mar', extra: 'shop', n: 420, unit: 'loaves' },
    { title: 'Rye', top: '5 Mar', n: 310, unit: 'loaves' }    // no src: a drawn card with this title
  ],
  dots: 3                             // 0 to 5 dots under each card
}]
```

- `top` is the label on top, up to 8 characters. `extra` is added after it on wide screens only.
- `n` counts up. `unit` shows on wide screens only.
- A picture is cut to a tall card (about 10 by 17). The top of the picture shows.
- On a phone the cards stand in rows of 3.

### series

**Picture:** a sheet of graph paper rises. Bars grow on it from left to right, each with its value on top. The first bar is ink, the highest is blue with dots. On the left the big number counts up while the bars grow. When it stops, a stamp lands beside it, turned 8 degrees.

```js
['series', {
  h: 'The numbers moved.',
  from: 180, to: 1620,                // the big number counts from, to
  unit: 'loaves in July, the best sample month',
  stamp: '9x',
  line: 'Sample data. Each bar is a made-up month.',
  series: [['Dec', 180], ['Jan', 260], ['Feb', 410], ['Mar', 520], ['Apr', 760], ['May', 1150, '1.2K'], ['Jun', 940], ['Jul', 1620, '1.6K']],
  peak: 7                             // which bar is blue. Left out: the highest
}]
```

- Each bar is `[label, value, text on top]`. With no text the value is shown.
- 12 bars at most for a phone. Labels of 3 characters.
- `first: false` stops the first bar from being ink. `facts: ['...', '...']` adds up to 3 labels under the words.
- The stamp is a claim. Put the 2 numbers it compares in `line`.

### compare

**Picture:** a sheet with 2 columns. The left one is grey and already there. The right one is blue and grows while the big number counts. A stamp lands at the end.

```js
['compare', {
  h: 'Then it grew.',
  from: 520, to: 1620,
  unit: 'loaves in a made-up July',
  aL: 'March', bL: 'July',            // the labels under the columns
  stamp: '3.1x',
  line: 'Sample data on 1 scale.'
}]
```

- The left column is `from / to` high. The right one starts at that height and grows to full.
- `aV: '1x'` replaces the number on the left column. `aRatio: .38` sets its height by hand, and then the right column grows from 0.
- Use `compare` only for 2 numbers measured the same way over the same length of time.

### prints

**Picture:** 2 prints slide in, the first from the left, the second from the right, and overlap. A blue label lands on the first, an ink label on the second. Under the headline a small quote slip lands.

```js
['prints', {
  h: 'A new menu. And a new shop front.',
  a: { src: 'img/menu.jpg', alt: 'The new menu', tag: 'The menu, redone' },
  b: { src: 'img/front.jpg', alt: 'The shop front', tag: 'The front, repainted' },
  quote: 'It looks like a real shop now.',   // optional
  qd: 'sample quote'                         // the blue line above the quote: who or when
}]
```

With no `src`, a print is an empty slot. `label` is the text in the slot.

### inbox

**Picture:** a sheet rises in the middle. Its header has a label on the left and a blue number on the right. Under it, rows of small envelopes: the grey ones are there at the start, the blue ones fly in one by one while the number counts.

```js
['inbox', {
  h: 'Then the orders moved.',
  sub: 'Orders went from about 20 a week to about 70 a week.',
  label: 'Orders a week',
  pre: 'about',                       // a word before the number
  from: 20, to: 70,
  note: 'sample numbers'
}]
```

1 envelope stands for 1. Above 120 the builder lets 1 envelope stand for more and prints a line that says so ("1 envelope = 9"). `each: 10` sets it yourself. `key: '1 letter = 10 orders'` replaces that line.

### quote

**Picture:** a wide slip of cut paper drops from above with the quote on it. A round sticker lands on its top right corner. An ink label with the name slides up below. With `plane: true` a blue paper plane flies across.

```js
['quote', {
  k: 'in her words',
  h: 'And the mornings came back.',
  quote: 'I stopped doing the books at midnight. Now I bake, and the rest runs.',
  qd: '4 Nov, on a call',             // optional: the date or the place, in blue pen
  who: 'Sample Baker, owner',
  photo: 'img/owner.jpg', photoAlt: 'The owner',
  plane: true
}]
```

- Use the person's exact words. 150 characters or fewer. Longer quotes are set smaller, and 240 is the limit.
- No `photo`: a disc with `mark`. `sticker: false` hides it.

### end

**Picture:** the story's name in blue pen, then 1 thing, very large, that shrinks into place. A line under it. Then 1 button and 1 link, if you give them.

```js
['end', {
  big: '9x',                          // text, not a count
  sub: 'From 180 to 1,620 sample loaves a month.',
  cta: { label: 'Book a call', href: '#book' },
  again: { label: 'Back to the top', href: '#top' }
}]
```

`k` replaces the story's name. `k: ''` hides it. The last scene of a pinned story never fades out, so the end card stays while the story scrolls away.

## 8. Add your own builder

`Vox.scene.register(name, fn)`. The function gets `(d, c)` and returns the HTML of 1 scene. `d` is the scene's data. `c` is `{ story, title, mark, photo, tag, i, n }`: the story options, the heading tag to use, the scene's index and the number of scenes.

```js
Vox.scene.register('note', (d, c) => {
  const { wrap, text, esc, cut } = Vox.scene;
  const txt = text.k(d.k) + text.h(d.h, .03, c.tag) + text.sub(d.sub);
  const art = `<div class="abs fx pc" ${cut()} style="left:10%;top:20%;width:76%;--at:.2;--d:.12;--fy:-30cqw;--fr:-2deg;--fr0:10deg">
      <i class="pc__sh"></i>
      <p class="pc__face" style="padding:5cqw 6cqw;background:var(--gold);font:700 7cqw/1 var(--hand)">${esc(d.note)}</p>
    </div>`;
  return wrap('note', d, txt, art);
});

// then:  ['note', { h: 'Registered in 8 lines.', note: 'made with register()' }]
```

Register before you call `Vox.story`.

The tools on `Vox.scene`:

| Tool | What it gives |
|---|---|
| `wrap(type, d, txt, art, cls, artStyle)` | The `<section class="scene scene--type">` around your words and drawing. `cls` can be `'scene--wide'`. `art` empty and `cls` `'scene--solo'`: words only |
| `text.k(s, at)`, `text.h(s, at, tag)`, `text.sub(s, at)`, `text.src(s, at)` | The 4 lines of words, escaped, each an `.fx` that starts at `at` |
| `cnt(from, to, at, d, ease, dp)` | A counting number |
| `cut(rough, nx, ny)` | A `data-cut="..."` attribute with a new seed, for a `.pc` piece |
| `cards(list, t0)` | Up to 4 fact cards that start to land at `t0` |
| `pic(p, label, w, h)` | An `<img>`, or an empty slot when `p` has no `src` |
| `sticker(cls, style, who)` | A round sticker from `who.photo`, or a disc with `who.mark` |
| `slip(quote, qd, who, name, t0)` | A quote slip with its sticker and name label |
| `esc(s)` | Escaped text. Use it on every piece of data you print |
| `num(n, dp)` | `1620` to `1,620` |
| `rng(seed)` | A random number function that gives the same numbers on every visit |
| `list()` | The names of all builders |

## 9. The API

### `Vox.story(container, options)`

Mounts a story and returns a handle. Returns `null` when there is nothing to mount.

| Option | Meaning | Default |
|---|---|---|
| `scenes` | The list of scenes. Left out: the container is the story, and its hand-written scenes are used | |
| `title` | The name in the top bar. A screen reader hears it as the story's label | `data-title` |
| `mark` | 1 to 3 letters for the round mark | the title's initials |
| `photo` | A real photo in place of the mark | |
| `key` | The story gets `id="story-<key>"` | |
| `close` | `true` or a label: a Close button that removes the story. For stories built from data only | no button |
| `onClose(handle)` | Runs after Close | |
| `length` | Screens of scroll for each 1.0 of weight when pinned | `.92` |
| `pin` | `false`: never pin. On a hand-written story: `data-pin="off"` | `true` |
| `level` | The heading level of scene headlines: 2, 3 or 4 | `3` |

The handle:

```js
const story = Vox.story(slot, { title: 'Sample', scenes: [...] });

story.el          // the <article class="story">
story.scenes      // the <section class="scene"> elements
story.mode        // 'pin', 'flow' (scene by scene) or 'static' (motion off)
story.show()      // scroll the page to the start of the story
story.pose(2, .5) // hold scene 2 at --p .5, for checking. story.pose() lets go
story.update()    // work the layout out again, after you changed the page around it
story.unmount()   // remove the story
```

### A story that opens from a button

This is how the source page showed 4 stories without making anybody scroll through 4 stories.

```html
<button id="open-bakery" aria-expanded="false" aria-controls="slot-bakery">See the full story</button>
<div id="slot-bakery"></div>
```

```js
let open = null;
const btn = document.getElementById('open-bakery');
btn.addEventListener('click', () => {
  if (open) { open.unmount(); open = null; btn.setAttribute('aria-expanded', 'false'); return; }
  open = Vox.story(document.getElementById('slot-bakery'), {
    key: 'bakery', title: 'Sample: Corner Bakery', mark: 'CB', close: true, scenes: BAKERY_SCENES,
    onClose: () => { open = null; btn.setAttribute('aria-expanded', 'false'); }
  });
  btn.setAttribute('aria-expanded', 'true');
  open.show();
});
```

Close scrolls the page back to what stood just above the story. Without that, the reader would land in the middle of whatever came after 8 screens of story.

### Other calls

```js
Vox.story.auto(root)    // mount every [data-vox-story] under root (the engine runs this once for the page)
Vox.story.live()        // the handles of all mounted stories
Vox.story.check(root)   // find timing mistakes. Returns a list, prints each to the console
Vox.scene.register(name, fn)
```

## 10. Pinned, phone, motion off

| | Pinned | Scene by scene | Motion off |
|---|---|---|---|
| When | Window 900px wide or more and 600px tall or more | Narrower or shorter. Or `pin: false`. Or the story sits in a box that breaks sticky | No `anim` class on `<html>`: the visitor asked for less motion, or `vox.js` did not run |
| `story.mode` | `'pin'` | `'flow'` | `'static'` |
| Layout | 1 scene at a time fills the window | All scenes one under the other | All scenes one under the other |
| What drives `--p` | The scroll | A clock, once, when 18% of the scene is on screen | Nothing. It stays 1 |
| Progress line | Fills with the scroll | Full | Full |

The engine changes mode when the window is resized or turned.

**Pinned, in numbers.** The story becomes `total weight x .92 + 1` screens tall. The stage sticks to the window for that stretch. The page scrolls on as it always does. Nothing takes the wheel, a key or a swipe away from the reader, so the scroll bar, the space bar and "find in page" all still work.

- The first scene starts at 30% as the story arrives from below. So the story never opens on an empty desk.
- Every other scene starts at 3.5%, with its headline on the way in.
- A scene leaves in the last 6% of its stretch (`--p` .94 to 1). It fades and lifts a little. The last scene does not leave.
- A window less than 600px tall does not pin. A scene would not fit, and its lower half could never be reached.

**Scene by scene, in numbers.** A scene plays for `1500 + w x 1700` ms: 2.7 seconds for the end card (w .7), 3.7 seconds for a full stack (w 1.3). It plays once. After that it stays, so it can be read in peace.

**Motion off.** Every rule that hides or moves a piece starts with `html.anim`. Without that class each `--t` is 1. If `anim` is taken away while the page is open, the engine sees it and shows every final state at once.

**No script at all.** A hand-written story shows all its scenes in their final state. A story built from data needs the script, so keep the facts on the page outside the story as well.

**A window that is not painting.** A hidden tab or a background preview draws no frames.

- Pinned: the state depends only on where the scroll is. When the window paints again, 1 frame puts everything right.
- Scene by scene: the clock counts drawn frames, not seconds. A scene that started in a hidden tab waits. It does not play unseen and it does not jump to its end.
- To check a page in a window that never paints, add `?raf=timer` to the address. This is an aid of `vox.js` and it works on localhost and `file://` only. Frames then come from a timer, and the engine looks for scenes on screen by itself.

## 11. How long a story should be

**5 to 9 scenes. A total weight of 4.5 to 9.**

Why: pinned, a story is `total weight x .92` screens of scroll. The longest story on the source page had 9 scenes and a total weight of 9.05, about 8.3 screens. The shortest had 5 scenes and 4.45. Below 4 scenes there is no story, only a slide. Above 9 the reader is still pinned in your story when they wanted the next section.

How to set the weights:

| Weight | For |
|---|---|
| .7 | The end card. 1 thing to read |
| .8 to .95 | A headline and a few pieces: intro, number, quote, tabs |
| 1.05 to 1.3 | Many pieces that land one by one: a week, a stack, a chart |

Give a scene weight for what there is to watch, not for how important it is. A scene with 26 slips needs the scroll to place them. A scene with 1 number does not.

More rules:

- 1 story open on a page by default. Further stories open from a button, with `close: true`.
- 1 idea for each scene. If a scene needs 2 headlines it is 2 scenes.
- Start with who or what (`intro`). End with the 1 thing to remember (`end`).
- Every number needs its unit and its time span in the words next to it.

## 12. Timing inside a scene

The source page used these slots. They work.

| Part of the scene | What happens | Typical values |
|---|---|---|
| 0 to .2 | The words arrive and then stay still | kicker `--at:.02`, headline `.03` to `.07`, sub `.1` to `.2` |
| .03 to .3 | The base of the drawing lands: a sheet, a print | `--at:.03` to `.14`, `--d:.1` to `.16` |
| .3 to .8 | The details, one after the other | `--d:.03` to `.1` each, `.05` to `.1` apart |
| .64 to .86 | The last marks: a stamp, a pen note, the source line | stamp `.64`, note `.66` to `.8`, source line `.7` |
| .9 | Everything is done | |
| .94 to 1 | The scene leaves (pinned only) | |

- Paper is quick. A piece that takes more than .16 of a scene floats, and paper does not float.
- 1 piece at a time. Give pieces different `--at` values. 5 labels that land together read as 1 blur.
- Order tells the story: paper, then tape. Sheet, then bars. Number, then stamp. Fact, then source.
- Big pieces travel far (`--fy:30cqw` to `60cqw`). Words travel 20 to 40px.
- Turn pieces as they land: `--fr0` of 7 to 20 degrees, left for one piece, right for the next.

## 13. Mistakes the source avoided

**A piece that fights its own angle.** Paper never lies straight, so most pieces rest at an angle. The landing also needs to turn and move the piece. If both are written as `transform`, one wipes out the other: the piece lands flat, or snaps at the end. The first version of the source had this fault in 2 places. The hand-written line lost its tilt, and the inbox sheet lost its rise, because each had a `transform` of its own under the moving rule.

The fix in this kit: `.fx` owns `translate`, `rotate` and `scale` (3 separate CSS properties) and `opacity`. The resting angle goes in `--fr`, the extra angle of the landing in `--fr0`. `transform` stays free for the piece's own layout.

```html
<!-- right: the angle is in --fr. transform centres the piece and nothing fights -->
<div class="abs fx sheet" style="left:50%;top:6%;width:70%;transform:translateX(-50%);--at:.03;--fy:30cqw;--fr:-1deg;--fr0:4deg"></div>

<!-- wrong: rotate on an .fx piece. The inline rotate wins, so the landing turn (--fr0) is lost -->
<div class="abs fx sheet" style="rotate:-1deg;--fr0:4deg"></div>
```

On a piece that does not move (no `.fx`), write the angle with `rotate`. A `.pc` piece from `vox.css` rests at its `--rot`. Give it `.fx` and that angle is used as `--fr`.

**A piece that never finishes.** If `--at + --d` is over 1, the piece's progress never reaches 1. It stops short of its place, part clear, on every screen and for good. If the piece ends after .94, a pinned scene is already fading when it lands, so nobody sees it land.

The rule: `--at + --d` is .9 or less. `Vox.story.check()` finds every piece that breaks it.

```js
Vox.story.check();   // [] when all is well. Each problem is also printed to the console
```

**Text that moves while it is read.** In a scroll story the reader's own hand moves the page. If words keep moving for the whole scene, they cannot be read. The source puts every line of words in the first fifth of the scene, moves it 20 to 40px, and then leaves it alone. The drawing moves beside words that stand still.

- Words: `--at` of .2 or less, `--d` of .1, `--fy` of 20 to 40px, no turn.
- A counting number stops by .6. Its digits have a fixed width (`.sc-big` sets this), so the number does not shake.
- The source line comes last, at .7. It is read last.
- On a phone a scene plays once and then holds.

**A story that locks the page.** An early draft of the source page held the reader with a timer. It was removed, and the page now says "nothing is locked". This engine has no lock to switch on:

- It never stops a wheel, a key or a touch. The page scrolls on. The pin is `position: sticky` and nothing more.
- The length follows the content (`total weight x .92` screens).
- A story opened from a button has a Close button.
- Small windows do not pin.
- Nothing waits on a timer. A reader who scrolls fast gets through fast.

**Pen lines that turn into dashes.** The source drew its pen lines with `vector-effect: non-scaling-stroke`. In Chromium that broke the draw-on, and the lines showed as dashes. The kit drops that property. The price is 1 rule: the `viewBox` of a `.pen` svg must have the same shape as its box.

**A scene that opens on an empty desk.** If every scene started at `--p: 0`, the reader would see a blank screen between scenes. So a scene opens with its headline on the way in (see section 10). Do not "fix" a blank frame at exactly 0. The scroll never rests there.

**Numbers joined that do not belong together.** A chart is a claim that its numbers were measured the same way. Before and after go in `compare` or `series` only if they share a unit and a time span. If not, show them as separate facts in `cards`, with no ratio and no arrow.

**A story in a box that hides overflow.** `position: sticky` stops working, the stage scrolls away and the pieces move where nobody looks. The engine checks for this when it mounts and falls back to scene by scene. Fix the box (`overflow-x: clip`).

## 14. Test a scene at 0, .5 and 1

A scene has 3 states to check. Do not judge a scene from its final state alone: half of the faults are on the way there.

**By eye.** Add `?vox-pose=2,.5` to the address. Every story holds scene 2 (the third, counting from 0) at `--p` .5, and the page scrolls to the first story.

```
page.html?vox-pose=0,0
page.html?vox-pose=0,.5
page.html?vox-pose=0,.94
```

**In the console.**

```js
const s = Vox.story.live()[0];
s.pose(2, .5);    // hold scene 2 at .5
s.pose();         // let go
```

**In a test script** (headless Chromium through Playwright, Python):

```python
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in ((1440, 900), (390, 844)):
        pg = b.new_page(viewport={'width': w, 'height': h})
        pg.goto('file:///path/to/page.html'); pg.wait_for_timeout(800)
        n, mode = pg.evaluate("[Vox.story.live()[0].scenes.length, Vox.story.live()[0].mode]")
        for i in range(n):
            for pv in (0, .5, .94 if mode == 'pin' else 1):
                pg.evaluate("(a) => Vox.story.live()[0].pose(a[0], a[1])", [i, pv])
                pg.wait_for_timeout(150)
                pg.screenshot(path='scene%d-%dw-p%s.png' % (i, w, pv))
        assert pg.evaluate("Vox.story.check().length") == 0
        assert pg.evaluate("document.documentElement.scrollWidth === innerWidth")
        pg.close()
    b.close()
```

Pinned, check **.94**, not 1. At 1 the scene has left, so the screenshot is empty. That is right, not a fault. The last scene is the exception: it is whole at 1. On a phone, check 1.

What to look for:

| At | You should see |
|---|---|
| 0 | An empty desk and the top bar. No piece part-shown, no dot where a pen line will start |
| .5 | All the words in and still. The base of the drawing down. About half of the details. Pieces in flight look like paper in the air, not like a fault |
| .94 or 1 | Every piece in its place and solid. Counters at their final numbers. No label on top of another. Nothing cut off by the edge of the window |

Then check the 3 modes:

- Wide (1440 by 900): pinned.
- Phone (390 by 844): scroll through it. Each scene must play and end whole.
- Motion off: run the page with "reduce motion" on, or take the class away in the console with `document.documentElement.classList.remove('anim')`. Every scene must be there, one under the other, complete.

And 2 numbers:

- `Vox.story.check().length` is 0.
- `document.documentElement.scrollWidth === innerWidth` at both sizes. Pieces fly in from the sides. The story clips them (`overflow-x: clip`), so the page must never get wider than the screen.

## 15. Before you ship

- [ ] 5 to 9 scenes, total weight 4.5 to 9.
- [ ] Every scene checked at 0, .5 and .94 (wide) and at 1 (phone).
- [ ] `Vox.story.check()` returns `[]`.
- [ ] Motion off shows every scene whole.
- [ ] The page is not wider than the screen at 390px.
- [ ] No box around the story hides overflow.
- [ ] Every photo is a real photo. No invented faces. Empty slots and initials are for drafts.
- [ ] Every number has its unit and its time span beside it. Every drawing that is not real data says so.
- [ ] The facts of the story are also on the page outside the story.
- [ ] Headlines are 6 words or fewer.
