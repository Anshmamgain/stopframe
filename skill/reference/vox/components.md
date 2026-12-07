# Components

Every piece in `kit/vox.css` and every function in `kit/vox.js`. Each entry says what the piece is for, gives the HTML to copy, lists its options, and says when not to use it.

All sample words below are made up (a bakery called "Sample Co."). Replace them.

## Contents

1. [How the kit is put together](#1-how-the-kit-is-put-together)
2. [The page skeleton](#2-the-page-skeleton)
3. [Tokens](#3-tokens)
4. [Paper pieces](#4-paper-pieces): `.pc`, colours, `.pc--stack`, `.tape`, `.sheet`, `.boil`, `.torn`, `.ph`, `.ini`
5. [Type](#5-type): `.h1`, `.h2`, `.h3`, `.sub`, `.lead`, `.txt`, `.src`, `.blue`, `.nb`, `.hand`
6. [Pen and marker marks](#6-pen-and-marker-marks): `.hl`, `.num`, `.pen-x`, `.pen-tick`, `.pen-u`, `.pen-ring`, `.pen-arrow`, `.ink`
7. [Buttons](#7-buttons): `.pill`, `.again`, `.go`
8. [The tag](#8-the-tag): `.tag`, `.tagrow`, `.minitag`
9. [The loader](#9-the-loader)
10. [The hero](#10-the-hero): headline, the word that changes, proof line
11. [Rails of result cards](#11-rails-of-result-cards)
12. [Sections and the split layout](#12-sections-and-the-split-layout)
13. [The taped sheet with a crossed list](#13-the-taped-sheet-with-a-crossed-list)
14. [The big-number card](#14-the-big-number-card)
15. [The receipt](#15-the-receipt)
16. [Pictures](#16-pictures): `.pic`, `.pics`, `.frame`
17. [Questions](#17-questions)
18. [The proof wall](#18-the-proof-wall)
19. [For and not-for lists](#19-for-and-not-for-lists)
20. [A form on paper](#20-a-form-on-paper)
21. [The note that drops in](#21-the-note-that-drops-in)
22. [Footer](#22-footer)
23. [`window.Vox`: every function](#23-windowvox-every-function)
24. [Every data attribute](#24-every-data-attribute)
25. [Every custom property](#25-every-custom-property)
26. [State classes](#26-state-classes)
27. [Names that changed from the first page](#27-names-that-changed-from-the-first-page)

---

## 1. How the kit is put together

4 rules explain almost every line of the CSS. Break one and a piece will misbehave in a way that is hard to trace.

1. **Hidden states live under `html.anim`.** `vox.js` adds the class `anim` to `<html>` when motion is allowed. Every "start hidden" rule begins with `html.anim`. Why: if the script fails, or the visitor has turned motion off, the class is not there and every piece simply shows in its final place. Nobody gets a blank page.
2. **3 CSS properties, 3 jobs.** A piece rests at its angle with `rotate` (through `--rot`). An entrance uses `translate` and `scale`. A wobble or a pose played by `vox.js` uses `transform`. Why: the first page put the resting angle in `transform`, and every entrance flattened the piece for a moment. With 3 properties they add up and never overwrite each other.
3. **Pen marks follow `--mk`.** `--mk:0` means "not drawn yet", `--mk:1` (or not set) means "drawn". A piece that waits to come in sets `--mk:0` for everything inside it. Why: the pen must write after the paper has landed, and this way no mark needs its own trigger.
4. **`--n` is a place in a queue.** Lines that print, crosses in a list and cards in a row use `--n` (0, 1, 2 ...) to wait their turn. `vox.js` fills it in for lists and receipts.

Class names follow one pattern: `.block`, `.block__part`, `.block--variant`. State classes start with `is-`.

## 2. The page skeleton

**For:** the start of every page. Copy `kit/template.html` and keep the head as it is.

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Sample page</title>
<style>html{background:#F5F3EF}</style>
<script>(function(){var d=document.documentElement;d.classList.add("js");if(!/[?&]still(=|&|$)/.test(location.search)&&!matchMedia("(prefers-reduced-motion: reduce)").matches)d.classList.add("anim")})()</script>
<link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=general-sans@400,500,600,700&display=swap">
<link rel="stylesheet" href="vox.css">
<script src="vox.js" defer onerror="document.documentElement.classList.remove('anim')"></script>
</head>
<body>
<a class="skip" href="#main">Skip to the page</a>
<div id="desk" aria-hidden="true"><i class="desk-grid"></i><i class="desk-light"></i><i class="desk-grain"></i></div>
<header class="top"><a class="top__name" href="#top">Sample Co.</a></header>
<main id="main">
  ...
</main>
</body>
</html>
```

What each line is for:

| Line | Why it is there |
|---|---|
| `<style>html{background:#F5F3EF}</style>` | The desk colour is painted before any file loads. No white flash. |
| the inline `<script>` | Adds `anim` before the first paint. Without it the first screen shows, hides, then comes in. |
| the Fontshare `<link>` | Loads General Sans, the body font. It is not in the kit (its licence does not allow passing the file on). If the link fails, body text falls back to Manrope. |
| `onerror` on `vox.js` | If the script cannot load, `anim` comes off and every piece shows in place. |
| `#desk` | The bone grid paper. Fixed behind the page. Use it once. |
| `.top` | The name in the top left corner. For a logo file use `<img class="top__logo" src="logo.svg" alt="Sample Co.">`. |
| `.skip` | A link for keyboard users. It shows only when it has the focus. |

A page with a scroll story also loads `vox-scenes.css` after `vox.css` and `vox-scenes.js` after `vox.js` (see `scenes.md`).

**Do not** use `<link rel="preload" as="font" crossorigin>` for the fonts in `./fonts`. It throws an error when the page is opened from a folder (`file://`). The fonts load fine without it.

**Not for:** a page that already has its own background. The desk is the look. A white page with paper pieces on it reads as a website with stickers.

## 3. Tokens

All in `:root` in `vox.css`. Use them. Do not write a new colour.

| Token | Value | Use |
|---|---|---|
| `--bone` | `#F5F3EF` | the desk |
| `--paper` | `#FDFDFC` | paper |
| `--fog` | `#E9E7E2` | a sheet under a sheet, a placeholder |
| `--stone` | `#C9C6BF` | grid lines, disabled edges |
| `--ink` | `#141416` | text, the pill |
| `--blue` | `#007AFF` | the pen, the marker, one blue piece per screen |
| `--blue-deep` | `#0060CC` | hover, small blue headings on paper |
| `--muted` | `#6B6862` | small grey text |
| `--red` | `#E3262D` | the tag, and nothing else |
| `--gold` | `#FFD23F` | the 3 sparks on the tag |
| `--hard` | `rgba(20,20,22,.16)` | every hard shadow |
| `--display` | Manrope | headlines, numbers |
| `--body` | General Sans, then Manrope | body text |
| `--hand` | Caveat | handwriting |
| `--ls-xl` `--ls-l` `--ls-m` `--ls-s` | `-.05em` to `-.015em` | letter spacing: the bigger the type, the tighter |
| `--ease-out` | `cubic-bezier(.16,1,.3,1)` | smooth moves (type, the camera) |
| `--ease-portal` | `cubic-bezier(.96,-.02,.38,1.01)` | the loader sheet |
| `--gut` | `clamp(16px,3.4vw,48px)` | the side gutter of every section |
| `--h1` | `clamp(2rem,min(4.3vw,7.2svh),4.5rem)` | the hero headline |
| `--top` | `40px` (66px on phones) | space above the hero for the top bar |

**Not for:** shadows with blur. The look has no soft shadow anywhere. If you write `box-shadow` with a blur radius, the piece stops looking like paper.

## 4. Paper pieces

### `.pc`: a piece cut with scissors

**For:** anything that should look like a piece of paper lying on the desk: a card, a note, a strip.

```html
<div class="pc rv" data-cut="7,1.6,12,6" style="--rot:-1.5deg;width:230px">
  <i class="pc__sh"></i>
  <div class="pc__face" style="padding:18px 20px">
    <p class="h3">A plain piece.</p>
    <p class="txt">Cut by data-cut.</p>
  </div>
</div>
```

The 3 parts are fixed: `.pc` (the piece), `.pc__sh` (its hard shadow, always first) and `.pc__face` (the paper, with your content). `vox.js` reads `data-cut` and cuts both the shadow and the face with the same edge.

| Option | What it does |
|---|---|
| `data-cut="seed,rough,nx,ny"` | `seed`: any whole number. The same seed always gives the same cut. `rough`: how far the scissors wander, in px (1.5 is neat, 2.4 is rough). `nx`, `ny`: corners along the long and the short edge. Defaults: `1,1.6,12,6`. |
| `--rot` | The resting angle, for example `--rot:-1.5deg`. Keep it between -3deg and 3deg. |
| `--sx`, `--sy` | How far the shadow is moved. Default `7px` and `8px`. A bigger piece gets a bigger shadow (`10px`, `12px`). |
| `rv` | The piece lands in 4 steps when it comes on screen (see `motion.md`). |
| `--from-x`, `--from-y`, `--from-r`, `--from-s` | Where the landing starts. Defaults: `-6px`, `-14px`, `2.4deg`, `1.05`. |

Rules that keep it looking cut by hand:

- **Every piece gets its own seed.** 2 pieces with the same seed and the same size have the same edge, and the eye sees a stamp.
- **More corners on a longer edge.** About 1 corner for each 60 to 80 px. With too few corners a long edge looks straight. With too many it looks torn.
- **No 2 neighbours at the same angle.** Alternate the sign of `--rot`.
- **`--rot` does not leak.** The face resets `--rot`, so a piece inside a piece does not turn twice.
- **A focus ring goes inside the piece** (`outline-offset:-5px`). The cut edge would clip a ring drawn outside it.

**Not for:** a long page section. A piece wider than about 900 px stops reading as paper and starts reading as a panel. For a full-width band use `.torn`.

### Paper colours

```html
<div class="pc pc--blue" data-cut="9,1.6,10,6" style="--rot:-2deg;width:230px">
  <i class="pc__sh"></i>
  <div class="pc__face" style="padding:18px 20px"><p>Blue paper, with halftone dots.</p></div>
</div>
```

| Class | Paper |
|---|---|
| (none) | `--paper` |
| `.pc--bone` | `--bone`. Use on a `--paper` band, where white paper would vanish. |
| `.pc--fog` | `--fog` |
| `.pc--ink` | `--ink`, text in `--paper` |
| `.pc--blue` | `--blue`, text in `--paper`, halftone dots that fade in from the bottom right |

**Not for:** more than 1 blue piece on a screen. Blue is the accent. 2 blue pieces fight.

### `.pc--stack`: a second sheet under the first

```html
<div class="pc pc--stack rv" data-cut="12,1.6,12,8" style="--rot:.6deg;width:230px">
  <i class="pc__sh"></i>
  <div class="pc__face" style="padding:26px 20px 18px"><p class="h3">2 sheets.</p></div>
</div>
```

A fog sheet shows 5 to 9 px to the left and under the piece, at a slightly different angle. **Not for:** small pieces (under about 200 px). The second sheet turns into a smudge.

### `.tape`: a strip of tape

```html
<i class="tape tape--c" aria-hidden="true"></i>                     <!-- top centre -->
<i class="tape tape--l" aria-hidden="true"></i><i class="tape tape--r" aria-hidden="true"></i>   <!-- both top corners -->
```

Put the tape inside the piece, **after** the face, so it lies on top. The piece must be `position:relative` (`.pc`, `.pic`, `.receipt` and `.frame` are).

| Option | What it does |
|---|---|
| `.tape--c` | Top centre. `--tw` width (default `108px`), `--th` height (`28px`), `--tr` angle (`-3deg`). |
| `.tape--l`, `.tape--r` | The top corners, at -38deg and 36deg. Size with `style="width:64px;height:18px"`. |
| bare `.tape` | Place it yourself with `left`, `top` and `transform:rotate()`. |

**Not for:** every piece. Tape says "this was put here by hand and it matters". 1 or 2 taped pieces per screen.

### `.sheet`: graph paper with a hard shadow

```html
<div class="sheet land rv" style="--rot:-1deg;width:230px;padding:18px 20px">
  <p class="h3">The sheet.</p>
</div>
```

Straight edges, blue graph lines, a `box-shadow` hard shadow. `.sheet--plain` removes the graph lines. Add `land` when you want it to land in 4 steps like a cut piece.

For a **cut** piece of graph paper, put `sheet` on the face: `<div class="pc__face sheet">`. The face then drops its own box shadow, because the piece already has `.pc__sh`.

**Not for:** body text in long lines. The graph lines sit behind the words. Keep text on a sheet short and at least `1.05rem`.

### `.boil`: a piece that never sits quite still

```html
<div class="sheet sheet--plain boil" style="width:200px;padding:18px 20px;rotate:1deg"><p class="h3">It boils.</p></div>
```

The piece shifts by half a px and a quarter of a degree, 2 times in 1.5 s, forever. It is the wobble of a stop-motion film. The last slip of the hero does it by itself. **Not for:** more than 1 piece per screen, and never for a piece with text people must read closely. 5 boiling pieces look like a fault.

### `.torn`: a band of paper across the page, torn along its edge

**For:** the last part of a page (the call to action), or a band that must stand apart from the desk.

```html
<section class="torn torn--b" id="book" aria-labelledby="book-h">
  <i class="torn__back" aria-hidden="true"></i>
  <div class="torn__sheet">
    <h2 class="h2 rv" id="book-h">Order a sample box.</h2>
    <p class="sub rv">Sample copy. Tell us on Thursday. Pick it up on Saturday.</p>
  </div>
</section>
```

| Option | What it does |
|---|---|
| `.torn__back` | A fog sheet that peeks out above the tear. Optional. |
| `.torn--b` | Also tears the bottom edge. Leave it off when the band runs into the footer. |
| `--sheet` | The paper colour, on `.torn__sheet`. Example: `style="--sheet:var(--bone)"`. |
| `data-tear="8"` | The seed of the tear, on `.torn__sheet` or `.torn__back`. |

`vox.js` cuts the tear. A screen under 700 px gets 64 points across, a wider one 170. Why: 170 points across a phone makes teeth of 2 px, and the edge looks fuzzy, not torn.

The band has `overflow-x:clip`. Why: the back sheet is 6% wider than the page, and without the clip the whole page scrolled sideways on phones.

**Not for:** 2 bands in a row. The tear only reads against the desk.

### `.ph` and `.ini`: stand-ins for pictures

The kit ships no images and no faces. Use these until the real ones arrive.

```html
<div class="ph">use a real picture here</div>          <!-- a flat block, 16:10. Change the shape with style="aspect-ratio:3/4" -->
<i class="ini" aria-hidden="true">CB</i>                <!-- a round block with initials, where a photo of a person goes -->
```

**Use a real photo here** on a real page: `<img src="person.jpg" alt="" width="320" height="320">` in place of `.ini`, and `<img>` in place of `.ph`. Never an invented face.

## 5. Type

```html
<h1 class="h1">The hero headline</h1>
<h2 class="h2">A section headline</h2>
<p class="h3">A closing line in display type.</p>
<p class="sub">One or two lines under a centred headline.</p>
<p class="lead">The first paragraph of a card.</p>
<p class="txt">A normal paragraph in grey.</p>
<p class="src">Where the numbers come from. Small, grey, centred.</p>
<span class="blue">blue words</span>
```

| Class | Font | Size |
|---|---|---|
| `.h1` | Manrope 800 | `--h1` (32 to 72 px) |
| `.h2` | Manrope 800 | 32 to 59 px |
| `.h3` | Manrope 700 | 21 to 28 px |
| `.sub` | General Sans 400 | 17 to 20 px, max 34em wide, centred. `.sub--wide`: 40em. |
| `.lead` | General Sans 500 | 18 to 23 px |
| `.txt` | General Sans 400 | 17 to 19 px |
| `.src` | General Sans 400 | 16 to 17 px |

Nothing in the kit is set smaller than about 14 px (the role line on a card and the initials). Why: the first page was read on phones in bright light. Small grey captions were the first thing people could not read. Do not add a smaller size.

### `.nb`: keep a word and its punctuation together

```html
So we bake it <span class="nb"><span class="hl">twice a day</span>.</span>
```

Why: `.hl` is an inline block, and a browser may break the line right after an inline block. Without `.nb` the full stop dropped to the next line on its own.

### `.hand`: handwriting

```html
<p class="hand">Sample price.</p>                                  <!-- a short note, 21 to 37 px -->
<p class="hand hand--big">and 20 more sample shops</p>             <!-- a line on the desk, 30 to 44 px, turned -3deg -->
<span class="hand hand--in">&ldquo;peeking&rdquo;</span>   <!-- a few words inside a sentence -->
```

Always blue, always Caveat 700. `.hand--big` reads `--rot` for its angle. Put `.hand--big` on a block element (`<p>`), not on a `<span>`: an inline element cannot be turned.

**Not for:** anything a reader must not miss, and anything longer than about 8 words. Handwriting is a side remark. Also never for a number someone will check.

## 6. Pen and marker marks

All marks are blue. All of them are drawn when their piece comes in (rule 3 in part 1). With motion off they are simply there.

### `.hl`: the highlighter

```html
<h2 class="h2">A sample receipt: <span class="hl">every line</span> has a price.</h2>
```

One swipe behind 1 or 2 words. It does not wrap: the words in it stay on one line. **Not for:** a whole line, and not for 2 places in the same headline. One swipe says "this is the point". 2 swipes say nothing.

### `.num` and `.num--big`: a number in a sentence

```html
<p class="proof">1 oven, <b class="num">2</b> bakers and <b class="num num--big">640</b> loaves a week.</p>
```

The number is set in Manrope 800 on a lighter swipe. `.num--big` is the stronger swipe, for the number that matters, and it is drawn .3 s after the first. **Not for:** more than 2 numbers in one sentence.

### `.pen-x`: a cross, 2 strokes

```html
<svg class="pen-x" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path pathLength="1" d="M4.8 4.6c4.4 4.2 9.2 9 14.6 14.8"/><path pathLength="1" d="M19.4 5C14.8 9.2 9.8 14 4.6 19.6"/></svg>
```

3 hand-drawn crosses. Rotate through them in a list, so no 2 neighbours are the same:

```html
<!-- cross B -->
<svg class="pen-x" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path pathLength="1" d="M4.4 5.6c5.2 3.6 10 8.2 15 13.6"/><path pathLength="1" d="M19.8 4.2c-4.2 5.2-9.2 10-15.2 15"/></svg>
<!-- cross C -->
<svg class="pen-x" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path pathLength="1" d="M5.6 4c3.4 5.2 8.4 10 13.6 15.8"/><path pathLength="1" d="M18.6 5.8C13.4 9.6 9.2 14.4 5 19.4"/></svg>
```

### `.pen-tick`: a tick, 1 stroke

```html
<svg class="pen-tick" viewBox="0 0 28 26" aria-hidden="true" focusable="false"><path pathLength="1" d="M3.5 13.5c2.4 2.1 4.6 4.9 6.3 8.2C13.4 14.2 18.6 7.6 25 3"/></svg>
```

2 more, for lists:

```html
<svg class="pen-tick" viewBox="0 0 28 26" aria-hidden="true" focusable="false"><path pathLength="1" d="M4 12.8c2.2 2.6 4 5.3 5.4 8.6C13 13.6 18 7.4 24.6 3.6"/></svg>
<svg class="pen-tick" viewBox="0 0 28 26" aria-hidden="true" focusable="false"><path pathLength="1" d="M3 14.2c2.7 1.8 5 4.4 6.9 7.5C13.6 14.8 19 8.2 25.4 2.6"/></svg>
```

The crosses and ticks are sized in `em` (1.3em). They grow with the text beside them.

### `.pen-u`: an underline

```html
<span class="pen-u">four in five<svg viewBox="0 0 120 10" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path pathLength="1" d="M2 6.4C30 3.2 66 2.4 118 4.8"/></svg></span>
```

The words go in the span. The SVG stretches to their width.

### `.pen-ring`: a ring around a word

```html
<span class="pen-ring">every morning<svg viewBox="0 0 120 50" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path pathLength="1" d="M24 9C52 1 112 4 115 24c3 21-54 26-88 20C3 40 1 17 25 9c14-5 34-6 50-3"/></svg></span>
```

The ring is new in the kit (the first page did not draw one). It is drawn with the same pen.

### `.pen-arrow`: a curved arrow

```html
<p class="hand hand--big ink">the oven, at 6 am<svg class="pen-arrow" viewBox="0 0 70 60" aria-hidden="true" style="margin:2px 0 0 auto"><path pathLength="1" d="M10 6C8 26 22 42 46 46"/><path pathLength="1" d="M34 34l13 12-17 5"/></svg></p>
```

The first path is the line, the second is the head. It points down and to the right. To point it elsewhere add `style="rotate:90deg"` or `style="scale:-1 1"`.

### `.ink`: handwriting that appears with the pen

```html
<p class="hand hand--big ink rv" style="--mk-at:.8s">try this one</p>
```

Without `.ink` a hand-written note is there as soon as its piece is. With `.ink` it appears at once (no fade) when the pen reaches it.

### Options for every mark

| Option | What it does |
|---|---|
| `pathLength="1"` | **Required on every `<path>`.** It lets the CSS draw the stroke from 0 to 1 whatever its real length. Leave it out and the stroke is never drawn in, or stays half drawn. |
| `--mk-at` | How long the mark waits after its piece is in. Example: `style="--mk-at:.9s"`. Defaults: swipe .5 s, cross .34 s, tick .16 s, underline and ring .55 s, arrow .5 s. |
| `--n` | In a list, each mark waits another .1 s for each place (`vox.js` sets it on `.listsheet__li`). |
| `aria-hidden="true"` | On every mark SVG. The words already say it. |

**Not for:** decoration. Each mark must point at a fact: a cross on a problem, a tick on a thing you get, an underline under the number. A page with marks everywhere looks like a child got the pen.

## 7. Buttons

### `.pill`

```html
<a class="pill" href="#next">See how it works <i aria-hidden="true"><svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M9 3.5v10M4.5 9.5 9 14l4.5-4.5" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></i></a>
```

Works on `<a>` and on `<button type="button">`. The arrow shows where the click goes:

| Arrow | `d` of the path |
|---|---|
| down (further down this page) | `M9 3.5v10M4.5 9.5 9 14l4.5-4.5` |
| right (another page) | `M3.5 9h10M9.5 4.5 14 9l-4.5 4.5` |
| up (back up this page) | `M9 14.5v-10M4.5 8.5 9 4l4.5 4.5` |

| Variant | What it is |
|---|---|
| `.pill--s` | Small (52 px high). For a second button, a form, a note. Use a 16 px arrow: `width="16" height="16"`. |
| `.pill--plain` | No arrow round. `<button class="pill pill--s pill--plain" type="button">Yes</button>` |

**Do not put `rv` on the pill itself.** Why: `rv` replaces the pill's own transition, and the hover then snaps. Wrap it: `<p class="go rv"><a class="pill" ...>`.

**Not for:** 2 pills side by side. 1 pill per screen is the main action. The second choice is `.again`.

### `.again`: the quiet second choice

```html
<button class="again" type="button">Not now</button>
<a class="again" href="#top">Back to the top</a>
```

Underlined words. No shadow, no fill.

### `.go`: a line and a pill, centred

```html
<div class="go rv">
  <p class="h3">A sample closing line, above the pill.</p>
  <a class="pill" href="#faq">Read the questions <i aria-hidden="true"><svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M9 3.5v10M4.5 9.5 9 14l4.5-4.5" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></i></a>
</div>
```

## 8. The tag

**For:** one price, or one short offer. It is the only red thing in the look.

```html
<div class="tagrow">
  <p class="tag" data-slap data-wait="820">
    <svg class="tag__string" viewBox="0 0 70 60" fill="none" aria-hidden="true"><path d="M66 46C40 52 16 40 12 22 9 8 26 2 33 12c6 9-6 20-20 16"/></svg>
    <i class="tag__sh" aria-hidden="true"></i>
    <span class="tag__face"><i class="tag__hole" aria-hidden="true"></i><b>$12</b><span>a box.</span><i class="tag__shine" aria-hidden="true"></i></span>
    <i class="spark spark--1" aria-hidden="true"></i><i class="spark spark--2" aria-hidden="true"></i><i class="spark spark--3" aria-hidden="true"></i>
  </p>
  <p class="hand">Sample price.</p>
</div>
```

| Part | What it is |
|---|---|
| `.tagrow` | A centred row: the tag and a hand-written note beside it. It also sets the size of the tag. |
| `.tag__string` | The loop of string through the hole. |
| `.tag__face` | `<b>` is the big part, `<span>` the small part. Keep it under about 14 characters. |
| `.tag__shine` | The light that runs across it. |
| `.spark` | 3 gold sparks that twinkle. Leave them out for a calmer tag. |

| Option | What it does |
|---|---|
| `data-slap` | The tag is hidden, then slapped on by `vox.js` when it is on screen. The note after it waits for it. |
| `data-wait="820"` | ms to wait first. 820 is right for a hero (the headline has risen by then). |
| `rv` (in place of `data-slap`) | The tag lands in 4 CSS steps when it scrolls into view. Use one or the other, never both. |
| `--rot` | The resting angle. Default `-3deg`. The tag turns around its hole. |
| `font-size` | A tag outside `.tagrow` takes the size of the text around it. Set it: `style="font-size:1.4rem"`. |

### `.minitag`: the tag as one flat element

```html
<p class="h3">Box price: <span class="minitag">$12</span></p>
```

For a price inside a line of text (the total of a receipt). No string, no shine, no motion.

**Not for:** more than 1 `.tag` on a page (1 `.minitag` further down, on the receipt, is fine). And never red anywhere else: the tag works because it is the only red on the desk.

## 9. The loader

**For:** a page whose first screen has a lot to load or a strong intro. Optional.

```html
<div id="loader" aria-hidden="true"><i class="ldr-vig"></i><b class="ldr-mark">Sample Co.</b></div>
```

Put it right after `#desk`. A blue sheet covers the page for at least 1.05 s, then lifts off the top of the screen with a torn bottom edge. For a logo file use `<img src="logo-light.svg" alt="" width="1600" height="280">` in place of `.ldr-mark`.

It needs the inline `<script>` from the skeleton. Why: the loader is shown only under `html.anim`, and `vox.js` adds that class too late for the first paint.

Safety nets: the loader hides itself after 8 s even if the script stalls, and it is never shown without JavaScript or with motion off.

**Not for:** a short page, or a page people come back to often. 1 second of blue is a cost. The template has no loader for that reason.

## 10. The hero

**For:** the first screen. A headline, 1 paper piece, 1 proof line, 1 pill.

```html
<section class="hero hero--full" id="top" aria-label="Sample hero">
  <div class="hero__head">
    <h1 class="h1" aria-label="Baked on your street this morning: sourdough, seeded buns, plum cake. Still warm.">
      <span class="h1__l" aria-hidden="true" data-split>Baked on your street <span class="nb"><span class="hl">this morning</span>:</span></span>
      <span class="swap" aria-hidden="true" data-hold="1150,1050,1400">
        <span class="slip pc" data-cut="11,1.5,9,4" style="--rot:-2.4deg"><i class="pc__sh"></i><span class="pc__face">sourdough.</span></span>
        <span class="slip pc" data-cut="23,1.5,7,4" style="--rot:1.9deg"><i class="pc__sh"></i><span class="pc__face">seeded buns.</span></span>
        <span class="slip pc" data-cut="37,1.5,14,4" style="--rot:-1.3deg"><i class="pc__sh"></i><span class="pc__face">plum cake.</span></span>
        <span class="slip slip--last pc" data-cut="41,1.6,10,4" style="--rot:-1.6deg"><i class="pc__sh"></i><span class="pc__face">still warm.</span></span>
      </span>
    </h1>

    <p class="proof">Sample line: 1 oven, <b class="num">2</b> bakers and <b class="num num--big" data-count="40" data-wait="2000">640</b> loaves a week.</p>

    <p class="hero__go"><a class="pill" href="#needs">See how it works <i aria-hidden="true"><svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M9 3.5v10M4.5 9.5 9 14l4.5-4.5" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></i></a></p>
  </div>
</section>
```

### The headline

- `aria-label` on the `<h1>` holds the whole sentence. The spans inside are `aria-hidden`. Why: a screen reader would otherwise read 4 slips as 4 unrelated words.
- `.h1__l` is one line of the headline. Use 1 or 2.
- `data-split` makes each word rise on its own when the page is in. It works once, on load. For a headline further down use `rv`. (`vox.js` wraps each word in 2 spans, `.w` and `.wi`. You never write them.)
- `.hl` inside the line is the marker swipe. In the hero it is drawn 1.15 s after the page is in.

### `.swap` and `.slip`: the word that changes

Each `.slip` is a `.pc`. `vox.js` slaps the first one on, holds it, then flicks it off as the next one lands. The last one (`.slip--last`) is blue, stays, and never sits quite still.

| Option | What it does |
|---|---|
| `data-hold="1150,1050,1400"` | ms each slip stays, in order. Default 1100. |
| `data-wait="570"` | ms before the first slip, counted from the moment the page is in. Default 570. |
| `data-loop` | After the last slip, start again. Leave it off when the last word is the answer (it usually is). |
| `--rot` on each slip | Its resting angle. Alternate the sign. |
| `data-cut` on each slip | Use 4 as the last number (`ny`): a slip is short, so it needs few corners on its short edge. |

For 1 fixed word on blue paper keep only the `slip--last` line.

Phones: `.swap` scales its type down to `7.2vw` when that is smaller. Why: the longest slip must fit a 320 px screen on one line. Keep a slip under about 22 characters.

With motion off only the last slip shows. So the headline must make sense with the last word alone.

### `.proof`: the proof line

One sentence with 1 or 2 `.num`. In the hero it appears 1.5 s after the page is in, and its numbers are swiped at 1.7 s and 2 s.

`data-count="40"` on a `.num` makes the number count up from 40 to its value in 1.5 s. `data-wait="2000"` starts it when the swipe behind it is drawn. It keeps commas (`1,280`) and decimals (`1.4x`).

### Hero options

| Class | What it does |
|---|---|
| `.hero--full` | The hero fills the screen and its content sits a little above the middle. |
| `.hero--side` | On a screen of 1180 px or more, the rails stand as 2 columns: cards float up the left side and down the right side. See part 11. |
| `.hero__go` | The pill under the proof line. It fades up 1.6 s after the page is in. |

Nothing in the hero needs `rv`. The hero runs on its own clock (see `motion.md`, "The hero clock").

**Not for:** long copy. The hero is 1 sentence, 1 number, 1 action. Everything else goes in a section below.

## 11. Rails of result cards

**For:** many small proofs that do not each need to be read: numbers, short quotes, pictures. They float past.

```html
<div class="rails" role="group" aria-label="Sample results">
  <div class="rail rail--l">
    <ul class="rail__track">
      <li class="tcard tcard--blue pc" data-cut="81,1.6,8,10" style="--rot:-1.2deg"><i class="pc__sh"></i><div class="pc__face">
        <p class="tfrom">40 <i class="tarrow" aria-hidden="true"></i><span class="sr-only">to</span> 640</p>
        <p class="tline">loaves a week. Sample numbers.</p>
        <p class="twho"><i class="ini" aria-hidden="true">CB</i><span><b>Sample owner</b>Corner bakery</span></p>
      </div></li>
      <li class="tcard pc" data-cut="71,1.6,8,10" style="--rot:1.1deg"><i class="pc__sh"></i><div class="pc__face">
        <p class="tq">&ldquo;The queue starts before we open. This is a sample quote.&rdquo;</p>
        <p class="twho"><i class="ini" aria-hidden="true">SC</i><span><b>Sample customer</b>Lives 2 streets away</span></p>
      </div></li>
      <li class="tcard tcard--post pc" data-cut="73,1.6,8,12" style="--rot:-1deg"><i class="pc__sh"></i><div class="pc__face">
        <div class="tpost"><div class="ph">use a real picture here</div></div>
        <p class="tline"><b>212</b> loaves left through this window. Sample.</p>
      </div></li>
      <li class="tcard pc" data-cut="76,1.6,8,10" style="--rot:1.2deg"><i class="pc__sh"></i><div class="pc__face">
        <p class="tbig">7 in 10</p>
        <p class="tline">sample customers pay by card.</p>
      </div></li>
    </ul>
  </div>
  <div class="rail rail--r">
    <ul class="rail__track"> ... 4 or 5 more cards ... </ul>
  </div>
</div>
```

`vox.js` copies the cards of each track once, so the loop has no seam, and starts it. You write each card once.

| Part | What it is |
|---|---|
| `.rail--l`, `.rail--r` | A row that moves left, a row that moves right. Use 1 or 2. |
| `.tcard` | A card, 264 px wide (72vw on a phone). |
| `.tcard--blue` | A blue card. 1 per rail at most. |
| `.tcard--post` | A picture with 1 line under it. The picture ends in a saw-tooth cut. |
| `.tfrom` | A "from, to" line. `.tarrow` draws the arrow. Add `<span class="sr-only">to</span>` for screen readers. |
| `.tbig` | One big number. |
| `.tq` | A short quote. |
| `.tline` | The line that explains the number. `<b>` inside it is set in display type. |
| `.twho` | Who it is: a photo (or `.ini`), a name in `<b>`, a role. **Use a real photo here.** |

| Option | What it does |
|---|---|
| `--loop` | Time for one full round, on `.rail`. Default `64s` (rows) and `78s` (columns). More cards need more time: about 13 s per card. |
| `.hero--side` on the hero | Columns at the sides on a wide screen (1180 px and up). The cards start under the headline. |

Lessons built in:

- **Cards size their big line to themselves.** `.tfrom` and `.tbig` use container units (`cqw`). Why: a long number ran out of its card on the first page.
- **With motion off the rails do not move. They scroll sideways.** Why: a rail that stands still with its overflow hidden cuts cards off, and nobody can reach them.
- **Hover pauses a rail,** so a card can be read.
- **4 to 6 cards per rail.** Fewer and the copy shows up while the original is still on screen.

Outside a hero, `.rails` still runs edge to edge. Put it in any section.

**Not for:** proof people must read. A moving card is glanced at, not read. Put the 3 or 4 that matter in a proof wall (part 18) where they stand still.

## 12. Sections and the split layout

```html
<section class="sec" id="value" aria-labelledby="value-h">
  <div class="sec__in">
    <header class="sec__head">
      <h2 class="h2 rv" id="value-h">A sample receipt: <span class="hl">every line</span> has a price.</h2>
      <p class="sub sub--wide rv">Sample copy under the headline.</p>
    </header>
    ...
  </div>
</section>
```

| Class | What it does |
|---|---|
| `.sec` | A section: top and bottom space, side gutters. |
| `.sec__in` | Centres the content, 1240 px wide at most. `.sec__in--narrow`: 46rem, for questions and text. |
| `.sec__head` | A centred headline block, 56rem wide at most. |

### `.split`: headline left, piece right

```html
<div class="split">
  <h2 class="h2 split__h rv">Bread goes stale. So we bake it <span class="nb"><span class="hl">twice a day</span>.</span></h2>
  <div class="split__side">
    ... a piece, then a closing line ...
    <p class="h3 rv" style="--n:2">Every line above is made up. A real list uses words <span class="blue">people really said</span>.</p>
  </div>
</div>
```

From 900 px wide the headline stands on the left and stays in view (`position:sticky`) while the piece on the right scrolls past. On a narrower screen it is one column. The headline only sticks when the screen is at least 560 px high. Why: on a short, wide screen a sticky headline covered the piece.

**Not for:** a right side shorter than the headline. Sticky then does nothing, and a centred `.sec__head` looks better.

## 13. The taped sheet with a crossed list

**For:** "do you know this?" lists: symptoms, mistakes, things that go wrong. 4 to 6 lines.

```html
<div class="listsheet pc pc--stack rv" data-cut="401,1.6,16,22">
  <i class="pc__sh" aria-hidden="true"></i>
  <div class="pc__face">
    <h3 class="listsheet__t">A sample list of bakes gone wrong:</h3>
    <ul class="listsheet__list" role="list">
      <li class="listsheet__li"><svg class="pen-x" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path pathLength="1" d="M4.8 4.6c4.4 4.2 9.2 9 14.6 14.8"/><path pathLength="1" d="M19.4 5C14.8 9.2 9.8 14 4.6 19.6"/></svg><span>The dough is cold and the bake starts late.</span></li>
      <li class="listsheet__li"><svg class="pen-x" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path pathLength="1" d="M4.4 5.6c5.2 3.6 10 8.2 15 13.6"/><path pathLength="1" d="M19.8 4.2c-4.2 5.2-9.2 10-15.2 15"/></svg><span>The oven door is opened too soon. One baker calls it <span class="hand hand--in">&ldquo;peeking&rdquo;</span>.</span></li>
      <li class="listsheet__li"><svg class="pen-x" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path pathLength="1" d="M5.6 4c3.4 5.2 8.4 10 13.6 15.8"/><path pathLength="1" d="M18.6 5.8C13.4 9.6 9.2 14.4 5 19.4"/></svg><span>Nobody wrote down what worked last week.</span></li>
    </ul>
  </div>
  <i class="tape tape--c" aria-hidden="true"></i>
</div>
```

The sheet lands in 4 steps. Then the crosses are drawn one after the other, top to bottom. `vox.js` numbers the lines.

| Option | What it does |
|---|---|
| `.pen-tick` in place of `.pen-x` | A list of good things. Do not mix ticks and crosses on one sheet. |
| `.hand .hand--in` | Words someone really said, in handwriting, inside the line. |
| `data-cut="401,1.6,16,22"` | A tall sheet: 16 corners across, 22 down. For a short list use fewer down (about 1 per 30 px of height). |
| leave out `pc--stack` | One sheet, not two. |

Each line is a grid: the mark, then a `<span>` with the words. Keep the `<span>`, or the words wrap under the mark.

**Not for:** more than 6 lines (use 2 sheets), or lines of 3 words (the sheet looks empty and a row of pills would say it faster).

## 14. The big-number card

**For:** one number from a study or a count, with the 2 or 3 sentences that explain it.

```html
<div class="bignum">
  <div class="bignum__n pc pc--blue rv" data-cut="402,1.6,10,6" aria-hidden="true">
    <i class="pc__sh"></i>
    <p class="pc__face"><span>4 in 5</span></p>
    <i class="tape tape--c"></i>
  </div>
  <div class="bignum__card pc rv" data-cut="403,1.8,20,10">
    <i class="pc__sh" aria-hidden="true"></i>
    <div class="pc__face sheet">
      <p class="lead">Sample study: we asked 60 made-up neighbours when they buy bread. <span class="pen-u">Four in five<svg viewBox="0 0 120 10" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path pathLength="1" d="M2 6.4C30 3.2 66 2.4 118 4.8"/></svg></span> buy it on the way to work.</p>
      <p class="txt">One more sentence with the detail.</p>
      <p class="h3">The closing line.</p>
    </div>
  </div>
</div>
```

- The number is `aria-hidden` because the sentence beside it says the same thing. Keep it that way, and keep the number in the sentence.
- The number sits in a `<span>` inside the face. Why: the span lifts it above the halftone dots.
- Keep the number to about 7 characters (`4 in 5`, `1,280`, `1.4x`). It is set at up to 134 px and must fit a phone.
- From 900 px wide the number sits on the left edge of the sheet. Below that it sits on its top left corner.

**Not for:** a number without a source. The card says "we measured this". Say where and when in the text.

## 15. The receipt

**For:** a list of things with a price or a value on each line, and a total. A value stack, a plan, an order.

```html
<div class="board">
  <div class="receipt rv">
    <i class="tape tape--c" aria-hidden="true"></i>
    <div class="receipt__paper">
      <h3 class="receipt__g">In the first box</h3>
      <ul class="receipt__rows" role="list">
        <li class="receipt__row"><span class="receipt__what">A sourdough loaf, baked that morning.</span><span class="receipt__cost">About <b>$9</b> at a city bakery.</span></li>
        <li class="receipt__row"><span class="receipt__what">6 seeded buns.</span><span class="receipt__cost">About <b>$7</b>.</span></li>
      </ul>
      <p class="receipt__sub"><span>The first box, bought piece by piece:</span><b>$16</b></p>

      <h3 class="receipt__g">With no price on it</h3>
      <ul class="receipt__extra" role="list">
        <li>A note that says what is in the box.</li>
        <li>A paper bag you can compost.</li>
      </ul>

      <div class="receipt__total">
        <p class="receipt__tv">Sample total: <b>$16</b>.</p>
        <p class="receipt__yours"><span>Box price:</span> <span class="minitag">$12</span></p>
        <p class="receipt__also">One honest line about anything else to pay.</p>
      </div>
    </div>
  </div>
</div>
```

The receipt lands in 4 steps. Then the till prints it: every row, subtotal, extra line and the total appear one after the other, 70 ms apart. `vox.js` numbers them in the order they stand in the HTML.

| Part | What it is |
|---|---|
| `.board` | The wrapper. On a screen of 1100 px or more it puts `.pics` (part 16) to the right of the receipt. |
| `.receipt__g` | A group heading, in blue. |
| `.receipt__row` | One line: `.receipt__what` and `.receipt__cost`. From 640 px wide the cost stands on the right. |
| `.receipt__sub` | The subtotal under a group. |
| `.receipt__extra` | Lines with no price. Each gets a blue tick. |
| `.receipt__total` | Under a thick ink line: the total, your price (`.minitag`), 1 line more. |

| Option | What it does |
|---|---|
| `--rot` | The resting angle. Default `-.35deg`. |
| `style="--n:3"` on a line | Sets its place in the print queue by hand. Lines without it are numbered for you. |
| `.ln` | Put this class on any other element inside the receipt (or inside any `rv` piece) to make it print with the rest. |

The saw-tooth edge is drawn in px (22 px teeth). It keeps its size on every screen.

**Not for:** a list without numbers. The receipt says "these are the prices". With no prices use the taped sheet. And every price needs a source line under the receipt (`.src`), or the receipt reads as invented.

### `.ln`: print any lines one after the other

```html
<div class="rv" data-number>
  <p class="ln txt">Line 1 prints.</p>
  <p class="ln txt">Then line 2.</p>
  <p class="ln txt">Then line 3.</p>
</div>
```

The parent needs `rv` (the lines print when it is seen) and `data-number` (so `vox.js` numbers its children).

## 16. Pictures

### `.pic`: a picture taped to the desk

```html
<figure class="pic rv" style="--rot:-2deg;width:230px">
  <img src="window.jpg" alt="The shop window at 7 am" width="900" height="570" loading="lazy" decoding="async">
  <i class="tape tape--c"></i>
  <figcaption class="pic__cap">a note about it</figcaption>
</figure>
```

A white paper border, a hard shadow, tape at the top. `.pic__cap` is optional: a hand-written line under the picture. Until the real picture arrives put `<div class="ph">use a real picture here</div>` in place of the `<img>`.

### `.pics`: a column of pictures, laid by hand

```html
<div class="board">
  <div class="receipt rv"> ... </div>
  <div class="pics" aria-hidden="true">
    <figure class="pic rv"><img src="a.jpg" alt="" width="900" height="570" loading="lazy"><i class="tape tape--c"></i></figure>
    <figure class="pic rv"><img src="b.jpg" alt="" width="1100" height="687" loading="lazy"><i class="tape tape--c"></i></figure>
    <figure class="pic rv"><img src="c.jpg" alt="" width="480" height="816" loading="lazy"><i class="tape tape--c"></i></figure>
  </div>
</div>
```

The column gives each picture its own angle and its own edge (the third is narrower, for a tall picture). Inside `.board` the column only shows from 1100 px wide. Why: beside a receipt the pictures are decoration, and a phone has no room for decoration. If the pictures carry information, put `.pics` outside `.board` (then it always shows) and give each `<img>` a real `alt`.

### `.frame`: the big print

**For:** the one wide thing on the page: a film, a demo, a wide picture. 16:9.

```html
<div class="frame pc rv" data-cut="5,2.2,18,10">
  <i class="frame__shadow" aria-hidden="true"></i>
  <i class="frame__paper" aria-hidden="true"></i>
  <div class="frame__win">
    <video src="film.mp4" poster="poster.jpg" playsinline controls preload="metadata"></video>
  </div>
  <i class="tape tape--l" aria-hidden="true"></i>
  <i class="tape tape--r" aria-hidden="true"></i>
</div>
```

`.frame__win` takes an `<img>`, a `<video>` or an `<iframe>`. The paper border around it is `--b` wide (6 to 11 px). The print lands in 4 steps, then the left tape goes on, then the right tape.

On a phone the 2 corner tapes poke past the edge of the screen and are cut there. That is on purpose: it looks like tape that runs off the page. The page does not scroll sideways (see the note on `overflow-x:clip` in `vox.css`).

The kit has no film player. `controls` on the `<video>` gives the browser's own.

**Not for:** small pictures (use `.pic`), or 2 on one page. The frame is the centre of a page.

## 17. Questions

**For:** the questions people ask before they act. 5 to 10.

```html
<section class="sec" id="faq" aria-labelledby="faq-h">
  <div class="sec__in sec__in--narrow">
    <h2 class="h2 rv" id="faq-h" style="text-align:center">Sample questions.</h2>
    <div class="faq">
      <div class="faq__item pc rv" data-cut="441,1.5,18,5"><i class="pc__sh" aria-hidden="true"></i>
        <details class="pc__face" open>
          <summary class="faq__q">Is the bread baked the same day?<i class="faq__pm" aria-hidden="true"></i></summary>
          <p class="faq__a">Sample answer. Yes. The first bake is out at 6 and the second at 2.</p>
        </details>
      </div>
      <div class="faq__item pc rv" data-cut="442,1.5,18,5"><i class="pc__sh" aria-hidden="true"></i>
        <details class="pc__face">
          <summary class="faq__q">Can I change what is in the box?<i class="faq__pm" aria-hidden="true"></i></summary>
          <p class="faq__a">Sample answer. Until Thursday noon, by text message.</p>
        </details>
      </div>
    </div>
  </div>
</section>
```

Each strip is a native `<details>`. It opens with no script, with the keyboard, and in every browser. The `<details>` is the face of the piece, so the whole strip is the click target. The plus turns into a cross when the strip is open.

| Option | What it does |
|---|---|
| `open` on the first `<details>` | The first answer is open. It shows people that the strips open. |
| `data-cut="441,1.5,18,5"` | A long, low strip: 18 corners across, 5 down. A new seed for each strip. |
| angles and edges | Set by the kit: odd strips turn one way, even ones the other, and from 700 px wide no 2 strips share a left edge. |

**Not for:** content people need in order to decide. A closed answer is an unread answer. Put the things that matter in the page, and keep the strips for doubts.

## 18. The proof wall

**For:** 2 to 4 results that must be seen at once, without a click.

```html
<section class="wall" id="wall" aria-labelledby="wall-h">
  <h2 class="wall__h rv" id="wall-h">4 sample shops, 4 sample numbers.</h2>
  <p class="wall__sub rv">Use real names, real numbers and real photos here.</p>
  <div class="wall__grid" data-number>
    <article class="wcard pc rv" data-cut="300,1.8,14,10" style="--rot:-.5deg"><i class="pc__sh"></i><div class="pc__face"><div>
      <p class="wcard__who"><i class="ini" aria-hidden="true">CB</i><span><b>Sample owner</b>Corner bakery, Old Town</span></p>
      <p class="wcard__big">16x</p>
      <p class="wcard__line">40 loaves a week in the first sample month. 640 in the sixth.</p>
      <p class="wcard__x">One more fact, in grey.</p>
      <blockquote class="wcard__q">&ldquo;A sample quote.&rdquo;<span>Sample date</span></blockquote>
      <a class="wcard__more" href="#story">Read the full story <i aria-hidden="true">+</i></a>
    </div><figure class="wcard__post"><img src="post.jpg" alt="What the picture shows" width="480" height="816" loading="lazy"></figure></div></article>

    <article class="wcard wcard--solo pc rv" data-cut="301,1.8,14,10" style="--rot:.5deg"><i class="pc__sh"></i><div class="pc__face"><div>
      <p class="wcard__who"><i class="ini" aria-hidden="true">EB</i><span><b>Sample baker</b>Station kiosk</span></p>
      <p class="wcard__big">96 dozen</p>
      <p class="wcard__line">buns in one sample December.</p>
    </div></div></article>
  </div>
  <p class="hand hand--big rv">and 20 more sample shops</p>
  <p class="wall__go rv"><a class="pill" href="#value">See what you get <i aria-hidden="true"><svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M9 3.5v10M4.5 9.5 9 14l4.5-4.5" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></i></a></p>
</section>
```

| Part | What it is |
|---|---|
| `.wall` | The section itself (it has its own width and padding, so it does not go inside `.sec`). |
| `.wall__grid` | 2 columns, 1 column under 860 px. `data-number` makes the cards land one after the other. |
| `.wcard` | A card: words on the left, a small picture on the right (`.wcard__post`). |
| `.wcard--solo` | A card with no picture. |
| `.wcard__who` | A photo or `.ini`, a name in `<b>`, a role. **Use a real photo here.** |
| `.wcard__big` | The number. |
| `.wcard__line`, `.wcard__x` | The sentence that explains the number, and one more fact. |
| `.wcard__q` | A quote with a blue line on its left. The `<span>` is its date. |
| `.wcard__more` | "See more": underlined words and a small round plus. Add `.is-open` to turn the plus into a cross. The kit gives it no behaviour: make it a link, or wire it yourself. |
| `.wcard__post` | The picture. Under 460 px it is hidden, because the card is too narrow for it. |

Every card in a row is as high as the highest one. Alternate `--rot` between `-.5deg` and `.5deg`.

**Not for:** made-up proof. This is the part of the page people check. Every number needs a real source, every quote a real person and a date.

## 19. For and not-for lists

**For:** saying honestly who the thing is for, before the form.

```html
<div class="fit">
  <p class="fit__lead rv">A sample pair of lists. Say plainly who the thing is for, and who it is not for.</p>
  <div class="fit__cols" data-number>
    <div class="fit__col pc rv" data-cut="62,1.8,12,8" style="--rot:-.6deg"><i class="pc__sh"></i><div class="pc__face">
      <h3>Good for you if</h3>
      <ul>
        <li>You eat bread most days.</li>
        <li>You live near the corner.</li>
      </ul>
    </div></div>
    <div class="fit__col fit__col--no pc rv" data-cut="63,1.8,12,8" style="--rot:.7deg"><i class="pc__sh"></i><div class="pc__face">
      <h3>Not for you if</h3>
      <ul>
        <li>You want sliced white.</li>
        <li>You need it delivered.</li>
      </ul>
    </div></div>
  </div>
</div>
```

The first list gets blue ticks, `.fit__col--no` gets ink dashes. The cards are bone paper, because the block is made to sit on a `.torn` band (paper on paper would vanish). Under 760 px the lists stack.

**Not for:** a "not for" list that is a joke or a humble brag. If it does not turn real people away, leave the block out.

## 20. A form on paper

**For:** 1 to 4 fields. A sign-up, 2 questions before a booking.

```html
<form class="form rv" novalidate>
  <p class="form__h">2 sample questions.</p>
  <label class="form__f"><span>Your first name</span><input type="text" name="name" autocomplete="given-name" placeholder="Sam"></label>
  <label class="form__f"><span>Your street</span><input type="text" name="street" placeholder="Mill Lane"></label>
  <label class="form__check"><input type="checkbox" name="collect"> <span>I will collect on Saturdays</span></label>
  <p class="form__err" role="alert"></p>
  <button class="pill pill--s" type="submit">Save my box <i aria-hidden="true"><svg width="16" height="16" viewBox="0 0 18 18" fill="none"><path d="M9 3.5v10M4.5 9.5 9 14l4.5-4.5" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></i></button>
</form>
<p class="form__done" hidden>Thank you. <button class="again" type="button">Change</button></p>
```

A bone block with a hard shadow, ink borders on the fields, square corners. `.form__f` also styles `<select>` and `<textarea>`.

The kit only draws the form. Sending it, checking it and showing `.form__done` are yours to write. Put the error text in `.form__err` (it has `role="alert"`, so a screen reader reads it out), and say what to do: "Add your street.", not "Invalid input.".

| Option | What it does |
|---|---|
| `--rot` | A resting angle, for example `--rot:.4deg`. Keep it under 1deg: a turned form is hard to type in. |
| `hidden` | On `.form` or `.form__done`, to swap one for the other. |

**Not for:** long forms. More than 4 fields on paper looks like a tax return.

## 21. The note that drops in

**For:** one message that interrupts: a reminder, a last offer, a confirmation. 2 kinds.

**The dialog** stands in the middle of the screen over a dimmed page and takes the keyboard:

```html
<div class="drop" id="note" role="dialog" aria-modal="true" aria-labelledby="note-h" hidden>
  <div class="drop__card pc" data-cut="66,2,14,10" tabindex="-1"><i class="pc__sh"></i><div class="pc__face">
    <button class="drop__x" type="button" data-lift aria-label="Close">&times;</button>
    <h2 id="note-h">One more thing.</h2>
    <p class="drop__p">Sample note. A dialog dims the page and keeps the keyboard until it is closed.</p>
    <p class="drop__b"><a class="pill pill--s" href="#book" data-lift>Order a box <i aria-hidden="true"><svg width="16" height="16" viewBox="0 0 18 18" fill="none"><path d="M9 3.5v10M4.5 9.5 9 14l4.5-4.5" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></i></a><button class="again" type="button" data-lift>Keep reading</button></p>
  </div></div>
</div>
```

**The top note** drops from the top edge, dims nothing and leaves the keyboard alone:

```html
<aside class="drop drop--top" id="nudge" role="status" aria-live="polite" hidden>
  <div class="drop__card pc" data-cut="64,1.6,12,6"><i class="pc__sh"></i><div class="pc__face">
    <p class="drop__t">The second bake is out at 2.</p>
    <p class="drop__s">Sample note. It drops from the top and dims nothing.</p>
    <p class="drop__b"><a class="pill pill--s" href="#book" data-lift>Order a box <i aria-hidden="true"><svg width="16" height="16" viewBox="0 0 18 18" fill="none"><path d="M9 3.5v10M4.5 9.5 9 14l4.5-4.5" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></i></a><button class="again" type="button" data-lift>Not now</button></p>
  </div></div>
</aside>
```

Put both after `</main>`. They start with the `hidden` attribute.

How to show and hide them:

```html
<button class="pill pill--s" type="button" data-drop="#note">Open the note</button>   <!-- a click drops it -->
```
```js
Vox.drop('#note');     // drop it from your own code
Vox.lift('#note');     // lift it
document.querySelector('#note').addEventListener('vox:lift', () => { /* it was closed */ });
```

What `vox.js` does for you:

| Behaviour | Dialog (`aria-modal="true"`) | Top note |
|---|---|---|
| Drops in | 4 steps | 5 steps, from above the screen |
| `data-lift` on anything inside | closes it (a link still goes where it points) | the same |
| Escape | closes it | closes it |
| A click on the dimmed page | closes it | (nothing is dimmed) |
| Keyboard focus | moves to the card, Tab stays inside, and focus returns to where it was when the note closes | does not move |

Why the focus rules: without them a keyboard user tabs behind the dialog and cannot see where they are.

The kit does not decide **when** a note drops. That is the page's business. 2 small recipes:

```js
// once per visit, when the pointer leaves through the top of the window
let shown = false;
document.addEventListener('mouseout', e => { if (!shown && !e.relatedTarget && e.clientY <= 0) { shown = true; Vox.drop('#note'); } });

// when a section comes on screen
new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { io.disconnect(); Vox.drop('#nudge'); } }, { threshold: .25 }).observe(document.querySelector('#book'));
```

**Not for:** anything shown more than once per visit, or in the first 8 seconds. A note that drops twice is an advert. A note must always offer a way to say no (`.again` with `data-lift`), and it must never lock the page.

## 22. Footer

```html
<footer class="foot">
  <b>Sample Co.</b>
  <p>A made-up bakery. <a href="#top">Back to the top</a></p>
</footer>
```

One line on paper: the name on the left, 1 sentence on the right. For a logo file use `<img src="logo.svg" alt="Sample Co." width="1600" height="280">` in place of `<b>`. On a phone the 2 parts stack and centre.

**Not for:** link lists. If the page needs a site map it is not a one-page story.

---

## 23. `window.Vox`: every function

`vox.js` runs `Vox.init()` by itself when the page has loaded. You only call these when you build markup later, or want a move at a moment of your own.

| Function | What it does | Example |
|---|---|---|
| `Vox.init()` | Starts everything. Runs once by itself. Calling it again does nothing. | `Vox.init()` |
| `Vox.paper(root)` | Cuts every `[data-cut]` piece and every tear under `root` that is not cut yet. `root` can be the piece itself. Call it after you add pieces with script. | `box.innerHTML = html; Vox.paper(box);` |
| `Vox.reveal(root)` | Watches every `.rv` under `root` and adds `.is-seen` when it is on screen. Call it after you add `.rv` pieces with script. | `Vox.reveal(box);` |
| `Vox.number(root)` | Gives `--n` to receipt lines, to `.listsheet__li` and to the children of `[data-number]`. | `Vox.number(box);` |
| `Vox.split(root)` | Wraps the words of every `[data-split]` so they can rise. | `Vox.split(headline);` |
| `Vox.slap(el, done)` | Shows `el` (adds `.is-on`) and lands it in 4 poses. `done` runs when it has settled. | `Vox.slap(card, () => card.classList.add('boil'));` |
| `Vox.flick(el, done)` | Drops `el` off the desk in 3 poses and hides it (removes `.is-on`). | `Vox.flick(card);` |
| `Vox.poses(el, list, done)` | Plays your own list of poses, 1 per paper frame (83 ms). A pose is `{ t: 'a transform', o: opacity }`. End with `{ t: '' }`. | `Vox.poses(el, [{ t: 'translate(0,-10px) rotate(4deg)' }, { t: 'translate(0,-4px) rotate(1deg)' }, { t: '' }]);` |
| `Vox.later(ms, fn)` | A timer that counts drawn frames. Use it in place of `setTimeout` for anything that must stay in step with the paper, or that must wait while the tab is hidden. | `Vox.later(400, () => Vox.slap(card));` |
| `Vox.ready(fn)` | Runs `fn` once the page is in (loader gone, fonts there). At once if that already happened. | `Vox.ready(() => console.log('in'));` |
| `Vox.seen(el, fn)` | Runs `fn` once, when the page is in and `el` is on screen. | `Vox.seen(card, () => Vox.slap(card));` |
| `Vox.slips(root)` | Starts every `.swap` under `root`. | `Vox.slips(hero);` |
| `Vox.slaps(root)` | Arms every `[data-slap]` under `root`. | `Vox.slaps(box);` |
| `Vox.count(el, ms)` | Counts the first number in `el` up to its value. `ms` defaults to 1500. | `Vox.count(document.querySelector('#total'));` |
| `Vox.counts(root)` | Arms every `[data-count]` under `root`. | `Vox.counts(box);` |
| `Vox.rails(root)` | Copies the cards of every `.rail__track` and starts it. | `Vox.rails(section);` |
| `Vox.drop(el)` | Shows a `.drop` note. `el` is an element or a selector. | `Vox.drop('#note');` |
| `Vox.lift(el)` | Hides it and gives the focus back. | `Vox.lift('#note');` |
| `Vox.cutPoly(seed, rough, nx, ny)` | Returns the `polygon(...)` of a scissor cut, as text. | `el.style.clipPath = Vox.cutPoly(7, 1.6, 12, 6);` |
| `Vox.tearPoly(seed, side, n)` | Returns the `polygon(...)` of a torn strip. `side` is `'t'` or `'b'`. | `strip.style.clipPath = Vox.tearPoly(8, 't', 64);` |
| `Vox.tearLine(seed, n)` | The raw tear: `n + 1` numbers from 0 to 1. | `Vox.tearLine(8, 64)` |
| `Vox.tearTop(seed, n, amp)` | Points of a torn top edge in px, for a tall sheet. | ``el.style.clipPath = `polygon(${Vox.tearTop(17, 64, 12)},100% 100%,0% 100%)`;`` |
| `Vox.rng(seed)` | Returns a random-number function that gives the same numbers for the same seed. Use it for anything that must look random and be the same on every visit. | `const r = Vox.rng(5); const angle = (r() - .5) * 4;` |
| `Vox.anim` | `true` when motion is on. | `if (Vox.anim) { ... }` |
| `Vox.frame` | The length of one paper frame in ms (83.3, which is 12 a second). | `Vox.later(4 * Vox.frame, next);` |
| `Vox.cfg` | The 2 settings: `frame` (ms per pose) and `loaderMin` (ms the loader stays, 1050). Change them in a `<script defer>` placed after `vox.js`. | `Vox.cfg.loaderMin = 800;` |

`Vox.slap` and `Vox.flick` also take an angle as their second argument: `Vox.slap(el, -3, done)`. Use it only for a piece whose resting angle is written in its CSS `transform`. A piece that rests with `--rot` needs no angle.

Events: `vox:drop` and `vox:lift` fire on the note and bubble.

`vox-scenes.js` adds more to `Vox` (see `scenes.md`).

## 24. Every data attribute

| Attribute | On | What it does |
|---|---|---|
| `data-cut="seed,rough,nx,ny"` | any `.pc` | The scissor cut. See part 4. |
| `data-tear="seed"` | `.torn__sheet`, `.torn__back`, `#loader`, or any element | The seed of the tear. Any element with it gets `--tear-t`, `--tear-b` and `--tear-t2` to use as a `clip-path`. |
| `data-split` | a line of a headline | Words rise on load. |
| `data-i0="4"` | with `data-split` | The number of the first word, so a second line carries on the stagger of the first. |
| `data-hold="1150,1050"` | `.swap` | ms each slip stays. |
| `data-wait="570"` | `.swap`, `[data-slap]`, `[data-count]` | ms to wait once the piece is on screen and the page is in. |
| `data-loop` | `.swap` | Start again after the last slip. |
| `data-slap` | any piece | Hidden, then slapped on when seen. Gets `.is-set` when it has settled. |
| `data-count="40"` | an element with a number in it | Count up from this value (0 when empty). |
| `data-number` | a wrapper | Its children get `--n` 0, 1, 2 ... (cards that land one after the other, lines that print). |
| `data-drop="#id"` | a button or a link | A click drops that note. |
| `data-lift` | anything inside a `.drop` | A click lifts the note. |

`vox.js` also writes its own markers (`data-cut-done`, `data-tear-done` and others ending in `-done`). Leave them alone. To cut a piece again, remove `data-cut-done` and call `Vox.paper(piece)`.

## 25. Every custom property

| Property | On | Default | What it does |
|---|---|---|---|
| `--rot` | `.pc`, `.pic`, `.receipt`, `.form`, `.tag`, `.hand--big` | none | Resting angle. |
| `--sx`, `--sy` | `.pc`, `.frame` | `7px`, `8px` | Shadow offset. |
| `--cut` | `.pc` | set by `vox.js` | The cut polygon. Do not write it by hand. |
| `--from-x`, `--from-y` | a piece with `rv` | `-6px`, `-14px` | Where the landing starts. |
| `--from-r` | a piece with `rv` | `2.4deg` | Extra turn at the start of the landing. |
| `--from-s` | a piece with `rv` | `1.05` | Size at the start of the landing. |
| `--n` | anything with `rv`, a print line, a mark in a list | `0` | Place in the queue. 60 ms per place for a landing, 70 ms for a print line, 100 ms for a pen mark. |
| `--mk` | set by the kit | `1` | 0 = pen marks inside are not drawn yet. Do not set it by hand, except to test. |
| `--mk-at` | a mark, or any parent of marks | see part 6 | Wait before the mark is drawn. A time, like `.9s`. |
| `--tw`, `--th`, `--tr` | `.tape--c` | `108px`, `28px`, `-3deg` | Width, height, angle of the tape. |
| `--b` | `.frame` | `clamp(6px,.85vw,11px)` | Paper border around the window. |
| `--sheet` | `.torn__sheet` | `var(--paper)` | Colour of the band. |
| `--loop` | `.rail` | `64s` | Time for one round of the rail. |
| `--rail-top` | `.hero--side` | measured by `vox.js` | Where the side cards begin. |
| `--i` | `.wi` | set by `vox.js` | The number of a word in a split headline. |
| `--tear-t`, `--tear-b`, `--tear-t2` | torn pieces | set by `vox.js` | The tear polygons. |

`--at`, `--d` and `--p` belong to the scroll story (`vox-scenes.css`). The page components do not use them.

## 26. State classes

`vox.js` sets these. Style on them, do not set them by hand (except to test).

| Class | On | Means |
|---|---|---|
| `js` | `<html>` | Scripts run. |
| `anim` | `<html>` | Motion is on. Every start state hangs on it. |
| `loader-out` | `<html>` | The loader has started to leave (also set when there is no loader). |
| `is-in` | `<html>` | The page is in: fonts there, loader on its way out. The hero clock starts here. |
| `loader-gone` | `<html>` | The loader is removed. |
| `is-seen` | `.rv` | It has come on screen. Never removed. |
| `is-on` | `.slip`, `[data-slap]` | Visible. |
| `is-set` | the last `.slip`, `[data-slap]` | It has landed and settled. |
| `is-live` | `.rail` | The rail is moving. |
| `is-in` | `.drop` | The note is open. |
| `is-open` | `.wcard__more` | Yours to set: turns the plus into a cross. |

## 27. Names that changed from the first page

The kit was taken from one real landing page. A piece that was kept has its old name (`.pc`, `.tape`, `.pill`, `.rv`, `.hl`, `.slip`, `.tcard`, `.wcard`, `.fit`, `.sheet` and the rest). A piece whose old name only made sense on that page got a general one. If you ever read the first page's code, this table maps it.

| First page | Kit | Note |
|---|---|---|
| `.ptag`, `.ptag__*` | `.tag`, `.tag__*` | |
| `.price`, `.price__h` | `.tagrow`, `.hand` inside it | |
| `.vs__tag` | `.minitag` | |
| `.film`, `.film__*` | `.frame`, `.frame__*` | The film player itself is not in the kit. |
| `.nd` , `.vs`, `.fq` (sections) | `.sec` | |
| `.nd__top`, `.nd__h`, `.nd__side` | `.split`, `.h2.split__h`, `.split__side` | |
| `.nd__sheet`, `.nd__t`, `.nd__list`, `.nd__li` | `.listsheet.pc.pc--stack`, `.listsheet__t`, `.listsheet__list`, `.listsheet__li` | |
| `.nd__x`, `.nd__u` | `.pen-x`, `.pen-u` | |
| `.nd__mk`, `.vs__mk` | `.hl` | |
| `.nd__nb`, `.nd__b`, `.nd__q` | `.nb`, `.blue`, `.hand.hand--in` | |
| `.nd__close`, `.vs__next`, `.nd__end` | `.h3` | |
| `.nd__study`, `.nd__num`, `.nd__card` | `.bignum`, `.bignum__n.pc--blue`, `.bignum__card` | |
| `.nd__lead`, `.nd__two` | `.lead`, `.txt` | |
| `.vs__body`, `.vs__rc`, `.vs__paper` | `.board`, `.receipt`, `.receipt__paper` | |
| `.vs__g`, `.vs__rows`, `.vs__row`, `.vs__what`, `.vs__cost`, `.vs__sub`, `.vs__extra`, `.vs__total`, `.vs__tv`, `.vs__yours`, `.vs__also` | the same words after `.receipt__` | |
| `.vs__pics`, `.vs__pic` | `.pics`, `.pic` | |
| `.vs__src`, `.vs__go`, `.vs__why` | `.src`, `.go`, `.sub.sub--wide` | |
| `.fq__list`, `.fq__item`, `.fq__q`, `.fq__pm`, `.fq__a` | `.faq`, `.faq__item`, `.faq__q`, `.faq__pm`, `.faq__a` | |
| `.book`, `.book__back`, `.book__sheet` | `.torn`, `.torn__back`, `.torn__sheet` | |
| `.pre`, `.pre__*`, `.pre__no` | `.form`, `.form__*`, `.form__check` | |
| `.exit`, `.exit__*` | `.drop`, `.drop__*` | |
| `.nudge`, `.nudge__t`, `.nudge__s` | `.drop.drop--top`, `.drop__t`, `.drop__s` | |
| `.mplus`, `.watch-note` | `.hand.hand--big`, with `.pen-arrow` | |
| `window.SBPaper` | `window.Vox` | |
| `data-rot` on a slip | gone | The slip reads `--rot`. |
| `transform:rotate(var(--rot))` on cards | `rotate:var(--rot)` on `.pc` | So entrances and poses never overwrite the angle. |
| `style="--n:0"` on every receipt line | optional | `vox.js` numbers the lines. |
| `html.hero-on`, `--he` (the pinned hero) | gone | It was built around the film. `.hero--side` keeps the side columns. |

Left out on purpose, because they were that page's business and not the look: the film player and its controls, the calendar, the cookie question and the tags behind it, event tracking, the `?for=` audience switch, the mascot, and every image.
