# Motion for pages

How things move in the Vox paper look, on a normal page. (A scroll story has its own engine: see `scenes.md`.)

The whole idea in 4 lines:

- **Paper moves in steps.** A piece is put down by a hand, 12 poses a second, like a stop-motion film. It never glides.
- **Type and the camera move smoothly.** Words that fade up, a rail that drifts, a sheet that lifts away: these are the camera or the page, not paper.
- **The pen comes last.** A mark is drawn after the piece it is on has landed.
- **Without motion the page is complete.** Every piece has a final place and shows there when motion is off.

## Contents

1. [The 3 clocks](#1-the-3-clocks)
2. [The moves](#2-the-moves)
   - [Land in 4 steps](#land-in-4-steps)
   - [Slap](#slap)
   - [Flick](#flick)
   - [Marker swipe](#marker-swipe)
   - [Pen strokes](#pen-strokes)
   - [Print one line after another](#print-one-line-after-another)
   - [Scroll-in](#scroll-in)
   - [Words rise](#words-rise)
   - [The torn loader](#the-torn-loader)
   - [The word that changes](#the-word-that-changes)
   - [Floating rails](#floating-rails)
   - [The dropped note](#the-dropped-note)
   - [Small moves](#small-moves): boil, the tag, tape, count-up, an answer opening
3. [The hero clock](#3-the-hero-clock)
4. [The rules](#4-the-rules)
5. [How to check motion](#5-how-to-check-motion)
6. [All the numbers on one page](#6-all-the-numbers-on-one-page)

---

## 1. The 3 clocks

Every move on a page is started by 1 of 3 things. Know which one, and you know where to look when a move does not run.

| Clock | Starts when | Drives | Where |
|---|---|---|---|
| **The page is in** | The fonts are loaded and the loader (if any) has started to leave. `vox.js` adds `is-in` to `<html>`. | The hero: words rise, the swipe, the slips, the tag, the proof line. | CSS rules that start with `html.anim.is-in` or `html.anim:not(.is-in)` |
| **Seen** | A piece with class `rv` comes on screen. `vox.js` adds `is-seen` to it. | Everything below the hero: landings, fades, print lines, pen marks. | CSS rules with `.rv:not(.is-seen)` and `.rv.is-seen` |
| **Poses** | `vox.js` calls `Vox.slap`, `Vox.flick` or `Vox.poses`. | The slips, `[data-slap]` pieces, anything you slap yourself. | JavaScript, 1 pose every 83 ms |

The first 2 are pure CSS once the class is set. The third is JavaScript writing `transform` 12 times a second.

"Seen" waits for "the page is in". A piece in the first screen with `rv` does not come in behind the loader.

## 2. The moves

### Land in 4 steps

**Looks like:** a piece of paper starts a little up and to the left, turned 2.4 degrees too far and 5% too big, and comes down to its place in 4 jumps. A hand put it there.

**Use it for:** every paper piece below the hero. It is the default move of the kit.

**How:** add `rv` to the piece. Nothing else.

```html
<div class="pc rv" data-cut="7,1.6,12,6" style="--rot:-1.5deg">
  <i class="pc__sh"></i>
  <div class="pc__face" style="padding:18px 20px">Lands when it is seen.</div>
</div>
```

It works on `.pc`, `.pic`, `.receipt`, `.form`, `.tag`, and on anything with the class `land`.

The CSS behind it:

```css
html.anim .pc.rv:not(.is-seen){translate:-6px -14px;rotate:calc(var(--rot,0deg) + 2.4deg);scale:1.05;opacity:0}
html.anim .pc.rv.is-seen{transition:opacity .01s linear,translate .3s steps(4),rotate .3s steps(4),scale .3s steps(4)}
```

**Numbers:** .3 s, `steps(4)`: 1 jump every 75 ms. Start: `translate:-6px -14px`, `+2.4deg`, `scale:1.05`. The piece becomes visible at once (`opacity .01s`), it does not fade.

**Change the start** with `--from-x`, `--from-y`, `--from-r`, `--from-s`:

```html
<figure class="pic rv" style="--from-x:10px;--from-y:-20px;--from-r:-4deg">...</figure>
```

**What breaks:**

- `ease` or `linear` in place of `steps(4)`: the piece glides in like a web card. The look is gone in one line.
- More than 6 steps: the eye joins them up and it reads as smooth again. Fewer than 3: it reads as a glitch.
- Longer than .4 s: slow motion. A hand is quick.
- A fade (`opacity .3s`): paper is there or it is not. It never fades.
- The resting angle written in `transform`: the landing cannot count from it. Use `--rot`.

### Slap

**Looks like:** the piece appears too big and turned 7 degrees, drops, overshoots a hair (it gets 1.5% too small and turns 1.3 degrees past its angle), then sits. Louder than a landing. The paper hits the desk.

**Use it for:** a piece that arrives at a moment you choose, most of all in the hero: the slips, the tag.

**How (in the markup):**

```html
<p class="tag" data-slap data-wait="820"> ... </p>
```

`data-slap` hides the piece until it is on screen and the page is in, waits `data-wait` ms, then slaps it on. When it has settled it gets the class `is-set`.

**How (from your own code):**

```js
Vox.slap(card);                                    // show it and land it
Vox.slap(card, () => card.classList.add('boil'));  // do something when it has settled
```

**Numbers:** 4 poses, 1 every 83 ms (12 a second), 250 ms in all.

| Pose | `transform` |
|---|---|
| 1 | `translate(-6px,-8px) rotate(7deg) scale(1.16)` |
| 2 | `translate(-3px,-4px) rotate(3deg) scale(1.06)` |
| 3 | `translate(2px,2px) rotate(-1.3deg) scale(.985)` |
| 4 | none: the piece rests at `--rot` |

**What breaks:**

- `rv` and `data-slap` on the same piece: 2 moves fight over it. Pick one.
- A piece hidden by `data-slap` that `vox.js` never reaches (a script error before it): it stays hidden. Check the console first when a slapped piece is missing.
- Pose 3 taken out: the piece stops dead and looks dropped by a machine. The small overshoot is what makes it paper.
- A CSS `transition` on the piece's `transform`: it smooths the poses into a glide.

### Flick

**Looks like:** the piece slides down and to the right, turns, goes half see-through, and is gone. 3 poses.

**Use it for:** taking a piece off the desk when the next one lands on it. The slips do it for themselves.

```js
Vox.flick(oldCard);
Vox.slap(newCard);
```

**Numbers:** `translate(5px,12px) rotate(5deg)`, then `translate(14px,36px) rotate(12deg)` at half opacity, then hidden. 83 ms each.

**What breaks:** a flick with nothing landing in its place leaves a hole. Always pair it with a slap.

### Marker swipe

**Looks like:** a blue highlighter goes over 1 or 2 words from left to right, in 4 strokes.

**Use it for:** the one phrase of a headline that carries the point (`.hl`), and the number in a sentence (`.num`).

```html
<h2 class="h2 rv">A sample receipt: <span class="hl">every line</span> has a price.</h2>
```

**How it is triggered:** the swipe follows the piece it is in. Below the hero that is the nearest parent with `rv` (or the headline itself). In the hero it is the page-in clock.

**Numbers:** `scaleX` from 0 to 1 from the left edge, .34 s, `steps(4)`. It waits .5 s after its piece is seen (1.15 s in the hero, so the words have risen first). `.num--big` waits .3 s more than `.num`.

**Change the wait:** `<span class="hl" style="--mk-at:.9s">`.

**What breaks:**

- A swipe with no wait (`--mk-at:0s`): it is drawn while the headline is still fading up, and nobody sees it happen.
- A smooth swipe: it reads as a CSS background growing. 4 strokes read as a hand.
- A swipe over a long phrase: it does not wrap. On a phone the phrase runs off the screen. 1 or 2 words.

### Pen strokes

**Looks like:** a blue pen draws a cross (2 strokes), a tick, an underline, a ring or an arrow, in a few quick steps.

**Use it for:** pointing at a fact that is already on the paper.

```html
<li class="listsheet__li"><svg class="pen-x" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path pathLength="1" d="M4.8 4.6c4.4 4.2 9.2 9 14.6 14.8"/><path pathLength="1" d="M19.4 5C14.8 9.2 9.8 14 4.6 19.6"/></svg><span>A line of the list.</span></li>
```

**How it works:** every path has `pathLength="1"`. Under `html.anim` the stroke is dashed with one dash as long as the path, and `stroke-dashoffset` runs from 1.1 (nothing drawn) to 0 (all drawn). The switch is `--mk`: a piece that is not seen yet sets `--mk:0` for everything inside it.

**Numbers:**

| Mark | Draws in | Waits (after its piece is seen) |
|---|---|---|
| cross, stroke 1 | .18 s, `steps(3)` | .34 s |
| cross, stroke 2 | .18 s, `steps(3)` | .45 s |
| tick | .28 s, `steps(4)` | .16 s |
| underline | .3 s, `steps(4)` | .55 s |
| ring | .4 s, `steps(5)` | .55 s |
| arrow, line | .4 s, `steps(5)` | .5 s |
| arrow, head | .25 s, `steps(3)` | .9 s |

In a list each mark waits .1 s more for each line above it (`--n`). 6 crosses take about 1 s from first to last.

**What breaks:**

- `pathLength="1"` left off a path: the dash is the wrong length and the stroke shows half drawn, or never draws in.
- All the crosses at once: it reads as a state change. One after the other reads as someone going down the list.
- A wait shorter than the landing (.3 s): the pen writes on paper that is still in the air.

### Print one line after another

**Looks like:** a till prints a receipt. Each line appears just under its place and steps down into it, 70 ms after the line before.

**Use it for:** the receipt, and any short list where order matters.

```html
<div class="rv" data-number>
  <p class="ln txt">Line 1 prints.</p>
  <p class="ln txt">Then line 2.</p>
  <p class="ln txt">Then line 3.</p>
</div>
```

On a `.receipt` you write nothing: its rows, subtotals, extra lines and total print by themselves.

**How it works:** each line has a place in the queue, `--n`. `vox.js` sets it (0, 1, 2 ...) for receipt lines and for the children of `[data-number]`. The CSS turns it into a delay:

```css
html.anim .rv.is-seen .ln{transition:opacity .2s linear calc(.3s + var(--n,0) * .07s),translate .24s steps(3) calc(.3s + var(--n,0) * .07s)}
```

**Numbers:** the first line starts .3 s after the parent is seen (the paper has landed by then). 70 ms between lines. Each line: `translate` from `0 -8px` in .24 s `steps(3)`, opacity in .2 s.

**What breaks:**

- More than about 20 lines: the last one prints 1.7 s after the first, and a fast reader is already there. Split the list, or set a smaller gap with your own rule.
- `--n` set by hand on some lines and not on others: the numbered ones keep their place and the rest are counted from 0, so 2 lines print together. Number all of them or none.
- A parent without `rv`: there is nothing to wait for, so the lines are simply there.

### Scroll-in

**Looks like:** text fades in while it moves up 18 px. Smooth.

**Use it for:** headlines, paragraphs, a block with a pill in it. Not for paper (paper lands).

```html
<h2 class="h2 rv">A headline.</h2>
<p class="sub rv" style="--n:1">A line under it, 1 beat later.</p>
```

**How it works:** `vox.js` watches every `.rv`. When a tenth of it is on screen, it gets `is-seen`, once and for good. The bottom 6% of the screen does not count, so a piece is a little way in before it moves.

**Numbers:** opacity .5 s, `translate` from `0 18px` in .8 s, both with `--ease-out`. `--n` adds 60 ms per place.

**What breaks:**

- `rv` on a piece and on its parent: the child waits for its own turn inside a parent that is still invisible, and the timing is luck. Put `rv` on the smallest things that should move.
- `rv` on a `.pill`: the pill loses its hover move, because `rv` writes its own `transition`. Wrap the pill in `<p class="go rv">`.
- A very tall piece: a tenth of it may never fit on a phone screen. The kit covers this (a quarter of the screen showing is also enough), but a piece taller than about 40 screens should not be one `rv`.
- More than 18 px of travel, or longer than 1 s: the page feels like it is loading, not arriving.

### Words rise

**Looks like:** each word of the headline rises out of a slot, 50 ms after the one before.

**Use it for:** the hero headline, on load. Once per page.

```html
<span class="h1__l" aria-hidden="true" data-split>Baked on your street <span class="nb"><span class="hl">this morning</span>:</span></span>
```

**How it works:** `vox.js` wraps each word in a mask (`.w`) and an inner span (`.wi`). The inner span starts 120% down, hidden by the mask, and rises when the page is in.

**Numbers:** .95 s per word with `--ease-out`, 50 ms between words. 6 words are up after about 1.2 s.

**What breaks:**

- Without `aria-label` on the `<h1>`: a screen reader meets a pile of spans. Put the whole sentence in `aria-label` and `aria-hidden="true"` on the lines.
- On a second line the stagger starts again from 0. To carry on, give the second line `data-i0="4"` (the number of words on the first line).
- On a headline far down the page: the words rose long before anyone scrolled there. Use `rv`.

### The torn loader

**Looks like:** a blue sheet covers the screen with the name on it. After 1 second it is pulled up and off the top. Its bottom edge is torn.

**Use it for:** a page with a heavy first screen. Optional (see `components.md`, part 9).

```html
<div id="loader" aria-hidden="true"><i class="ldr-vig"></i><b class="ldr-mark">Sample Co.</b></div>
```

**Numbers:**

| What | When |
|---|---|
| The name rises on the sheet | .7 s, `--ease-out`, from 34 px down |
| The sheet stays | at least 1050 ms, and until the fonts are in (it stops waiting for fonts after 1.8 s) |
| The sheet leaves | `translateY(-100% - 44px)` in .95 s with `--ease-portal` (slow start, fast middle) |
| The page is in | 430 ms after the sheet starts to leave. The headline rises while the sheet is still on its way. |
| The sheet is removed | 1300 ms after it starts to leave |
| Safety | hidden after 8 s whatever happens |

**What breaks:**

- The loader without the inline `<script>` in the head: it pops in after the first paint. See `components.md`, part 2.
- A shorter stay than about 800 ms: the sheet reads as a flash of blue, a fault.
- Waiting for the sheet to be gone before the page starts: 1 full second of nothing. The overlap (430 ms) is what makes it feel like one move.

### The word that changes

**Looks like:** under the headline, slips of paper with one word each are slapped on the desk, one on top of the other. Each is flicked away as the next lands. The last one is blue and stays, and it never sits quite still.

**Use it for:** a headline that ends in a list ("baked this morning: A, B, C, still warm").

```html
<span class="swap" aria-hidden="true" data-hold="1150,1050,1400">
  <span class="slip pc" data-cut="11,1.5,9,4" style="--rot:-2.4deg"><i class="pc__sh"></i><span class="pc__face">sourdough.</span></span>
  <span class="slip pc" data-cut="23,1.5,7,4" style="--rot:1.9deg"><i class="pc__sh"></i><span class="pc__face">seeded buns.</span></span>
  <span class="slip pc" data-cut="37,1.5,14,4" style="--rot:-1.3deg"><i class="pc__sh"></i><span class="pc__face">plum cake.</span></span>
  <span class="slip slip--last pc" data-cut="41,1.6,10,4" style="--rot:-1.6deg"><i class="pc__sh"></i><span class="pc__face">still warm.</span></span>
</span>
```

**Numbers:** the first slip lands 570 ms after the page is in (`data-wait`). Each stays for its `data-hold` (1150, 1050, 1400 ms on the first page; 1100 when not given). A slap is 250 ms, a flick 170 ms, and they overlap: the old slip is leaving under the new one.

**What breaks:**

- Holds under about 900 ms: nobody can read the word.
- More than 4 slips: the reader waits 5 seconds for the point. 3 and the answer is the right length.
- `data-loop` when the last word is the answer: the answer is flicked away. Loop only when all the words are equal.
- All slips at the same angle: it looks like one slip whose text changes. Alternate `--rot`.

### Floating rails

**Looks like:** 2 rows of result cards drift past, one to the left, one to the right. Each card also bobs up and down a few px on its own.

**Use it for:** many small proofs in or under the hero.

```html
<div class="rails" role="group" aria-label="Sample results">
  <div class="rail rail--l"><ul class="rail__track"> ... cards ... </ul></div>
  <div class="rail rail--r"><ul class="rail__track"> ... cards ... </ul></div>
</div>
```

**How it works:** `vox.js` copies the cards of a track once and adds `is-live`. The track is then twice as long and moves by exactly half its length, so the loop has no seam.

**Numbers:** one round in 64 s (`--loop`), `linear`, forever. In `.hero--side` the rails are columns and a round takes 78 s. Each card bobs from -4 px to +5 px in 5.6 s, `ease-in-out`, there and back, and each card is 1.3 s out of step with the one before. A hover pauses the rail.

These moves are smooth on purpose. The cards are not being put down. They float, like a slow camera move over the desk.

**What breaks:**

- A faster round (under about 40 s for 5 cards): the cards cannot be read and the hero feels nervous.
- Cards all bobbing together: the row moves like one plank. The 1.3 s offset is what makes them float.
- Fewer than 4 cards on a wide screen: the copy of a card is on screen with its original.
- An odd number of copies or a gap after the last card that differs from the gaps between cards: the loop jumps. Every card has the same right margin for this reason, the last one too.

### The dropped note

**Looks like:** a paper note drops onto the page. In the middle of the screen it arrives turned and a little big, in 4 steps, over a dimmed page. At the top it falls in from above the edge in 5 steps.

**Use it for:** one interruption per visit.

```js
Vox.drop('#note');     // show it
Vox.lift('#note');     // hide it
```
```html
<button class="pill pill--s" type="button" data-drop="#note">Open the note</button>
```

**Numbers:**

| Note | Move |
|---|---|
| `.drop` (dialog) | .34 s, `steps(4)`, from `translateY(-40px) rotate(-4deg) scale(1.08)` and invisible |
| `.drop--top` | .42 s, `steps(5)`, from 140% of its own height above its place, turned -3 degrees |

It leaves at once, with no move. Why: when someone says no, the fastest exit is the polite one.

**What breaks:**

- A smooth drop: it becomes a modal from a UI kit.
- A note that drops in the first seconds, or twice: see `components.md`, part 21.
- A dialog without `aria-modal="true"`: `vox.js` then treats it as a quiet note and does not hold the keyboard inside it.

### Small moves

**Boil.** A piece that was just put down shifts by half a px and a quarter of a degree, 2 times in 1.5 s, forever. It is the wobble of a stop-motion film where the animator touched the paper between frames. The last slip does it by itself. For any other piece:

```html
<div class="sheet sheet--plain boil" style="padding:18px 20px">It boils.</div>
```

Numbers: `animation:boil 1.5s steps(1) infinite`, 3 poses. Use it on 1 piece per screen. 5 boiling pieces look like a fault.

**The tag.** It swings 3.6 degrees around its hole (3.6 s, `ease-in-out`, there and back). A band of light crosses it every 3.4 s. 3 gold sparks twinkle in turn (2.6 s each, `steps(1)`, offsets 0, .9 s and 1.7 s). The swing starts when the tag has landed.

```html
<p class="tag" data-slap data-wait="820"> ... </p>
```

**Tape after the print.** On a `.frame` with `rv` the print lands first, then the left tape appears (.42 s after it is seen), then the right tape (.59 s). Appears, not fades: tape is stuck on.

```html
<div class="frame pc rv" data-cut="5,2.2,18,10"> ... <i class="tape tape--l"></i><i class="tape tape--r"></i></div>
```

**Count-up.** A number counts from a start value to its real value in 1.5 s, fast at first and slowing down. Smooth: it is a counter, not paper.

```html
<b class="num num--big" data-count="40" data-wait="2000">640</b>
```

**An answer opening.** When a question strip opens, the answer steps in from 6 px up (.22 s, `steps(4)`), and the plus turns into a cross (.35 s, smooth: it is a button).

```html
<details class="pc__face"><summary class="faq__q">A question?<i class="faq__pm" aria-hidden="true"></i></summary><p class="faq__a">The answer.</p></details>
```

**Hovers.** The pill lifts 2 px and its shadow grows (.35 s, `--ease-out`). Buttons are the one place where things under the pointer move smoothly. They are UI, not paper.

```html
<a class="pill" href="#next">Next <i aria-hidden="true"> ... </i></a>
```

## 3. The hero clock

Everything in the hero is timed from one moment: the page is in (time 0 below). With a loader that is 430 ms after the blue sheet starts to leave.

| Time | What happens | Set by |
|---|---|---|
| 0 | Words of the headline start to rise, 50 ms apart | `data-split` |
| .57 s | The first slip is slapped on | `data-wait` on `.swap` (default 570) |
| .82 s | The tag is slapped on, the note beside it appears | `data-wait="820"` on the tag |
| 1.15 s | The marker swipes the headline | `.hero .hl` |
| 1.5 s | The proof line appears | `.hero .proof` |
| 1.6 s | The pill fades up | `.hero__go` |
| 1.7 s | The first number is swiped | `.hero .num` |
| 2.0 s | The big number is swiped, and starts to count | `.num--big`, `data-wait="2000"` |
| 1.7 s, 2.8 s, 4.2 s | Slips 2, 3 and 4 land | `data-hold` |

The order is the reading order: the claim, the offer, the proof, the action. If you move one thing, check that it still arrives after the thing above it.

Nothing in the hero has `rv`. If you add a piece of your own to the hero, give it `rv` (it will come in at time 0) or `data-slap` with a `data-wait`.

## 4. The rules

### `rotate` rests, `translate` and `scale` arrive, `transform` performs

| Property | Job | Who writes it |
|---|---|---|
| `rotate` | The angle a piece rests at | you, through `--rot` |
| `translate`, `scale` | The entrance (and the extra turn, which is added to `--rot` with `calc`) | the kit's `.rv` rules |
| `transform` | Poses (`Vox.slap`), wobbles (boil, the tag's swing), hovers | `vox.js` and keyframes |

A browser adds the 3 together. So a piece can rest at -2 degrees, land, and boil, and no move ever resets another.

What went wrong before this rule: the first page kept the angle in `transform:rotate(var(--rot))`. The scroll-in also wrote `transform`. Every piece went flat for the length of its entrance, then snapped back to its angle.

So: **never write a resting angle with `transform`**, and never animate `rotate` in a keyframe of your own (animate `transform:rotate()` in the keyframe, and it adds to the resting angle).

### Every start state sits under `html.anim`

```css
html.anim .mything:not(.is-seen){opacity:0}     /* right */
.mything{opacity:0}                              /* wrong: with no script the piece is gone for good */
```

`vox.js` adds `anim` only when motion is allowed. No script, a script error at start, `prefers-reduced-motion`, `?still`: in all 4 cases the class is not there and the page is complete.

### Write the transition on the state a piece arrives in

```css
html.anim .rv:not(.is-seen){opacity:0;translate:0 18px}                       /* the waiting state: no transition */
html.anim .rv.is-seen{transition:opacity .5s var(--ease-out),translate .8s var(--ease-out)}   /* the arriving state: the move */
```

Why: `anim` can be added a moment after the first paint. If the waiting state had the transition, every piece would fade **out** first. With the transition only on the arriving state, a piece hides at once and only its way in is a move.

### 1 move per piece

A piece gets `rv`, or `data-slap`, or it is a slip. Never 2 of them. Wobbles (boil, swing) are the exception: they start after the piece has landed and use `transform`, so they add on.

And 1 kind of move per kind of thing: paper lands, type fades up, pen draws. A headline that lands in steps or a card that fades looks wrong at once, even to people who cannot say why.

### Stagger with `--n`

Do not write a new delay for each piece. Give each its place in the queue:

```html
<div class="wall__grid" data-number> ... 4 cards ... </div>          <!-- vox.js numbers them: 0, 1, 2, 3 -->
<p class="sub rv" style="--n:1">By hand: 1 beat after the headline.</p>
```

1 place is 60 ms for a landing or a fade, 70 ms for a print line, 100 ms for a pen mark.

Keep a stagger under about half a second in all. 8 cards at 60 ms is fine. 30 is a wait.

`--n` is inherited. A card with `--n:3` passes it to the marks inside it, which then wait .3 s more. That is usually what you want. If not, set `--n:0` on the inner piece.

### `steps()` for paper, a smooth ease for the camera

| Moves in steps | Moves smoothly |
|---|---|
| a piece landing, a slap, a flick | text fading up |
| the marker, every pen stroke | words rising in the headline |
| a line printing | the loader sheet lifting away |
| the note dropping in | rails drifting, cards bobbing |
| an answer opening | a number counting up |
| boil, the sparks | hovers on buttons, the tag's slow swing |

The test: is a hand putting a thing down, or is the viewer's eye (the camera, the page) moving? Hands step. Eyes glide.

Step counts in the kit are 3, 4 or 5, at 60 to 85 ms a step. That is the 12 poses a second of the film this look comes from. Stay in that range.

### Motion turned off

`vox.js` reads `prefers-reduced-motion: reduce`. If it is set, `anim` is never added. The page then shows: every piece in place, every mark drawn, the last slip only, the rails standing still and scrollable sideways, no loader. The CSS also cuts every remaining animation and transition to nothing.

So you never write a reduced-motion rule for a new piece. You get it for free if the piece follows the `html.anim` rule.

Design the still page too. Open the page with `?still` and read it: it must make sense with no move at all.

### Leave the first screen alone for 2 seconds

The hero clock runs for about 2 s (4 s with 4 slips). Do not add a note, a second loader or an autoplaying thing on top of it. One thing arrives at a time.

## 5. How to check motion

### See the final state

Add `?still` to the address. No `anim`, no motion. This is what a visitor with motion turned off sees, and what the page looks like if the script fails. Check it at 1440 px and at 390 px.

```
template.html?still
```

Or in the console: `document.documentElement.classList.remove('anim')`.

### Slow a move down to look at it

In the browser's developer tools: Chrome, "Animations" panel, set the speed to 10%. Steps then show as clear jumps. If you see a glide where there should be jumps, a `transition` is missing `steps()`.

### Read a move as numbers

Paste this in the console before the piece comes in. It prints the value of the 3 properties each time they change:

```js
const el = document.querySelector('.listsheet');
let last = '';
(function rec() {
  const s = getComputedStyle(el), now = [s.translate, s.rotate, s.scale, s.opacity].join(' | ');
  if (now !== last) { console.log(Math.round(performance.now()), now); last = now; }
  requestAnimationFrame(rec);
})();
```

A landing should print 5 lines about 75 ms apart: the start, 3 steps, the rest.

### A window that is not painting

A hidden tab, a window behind other windows and some preview panes do not paint. The browser then stops `requestAnimationFrame` and stops telling scripts what is on screen. `vox.js` counts frames on purpose (an intro must not play to an empty room), so in such a window **nothing starts**: the loader stays, no piece is seen. That is not a bug in the page.

To check a page in such a window, add `?raf=timer`:

```
http://localhost:8000/template.html?raf=timer
file:///.../template.html?raf=timer
```

It works only on `localhost`, `127.0.0.1` and `file://`. Frames then come from a 16 ms timer, and scroll-in is checked 5 times a second by position. Now the moves run and you can read state with the console (`document.documentElement.className`, `getComputedStyle(...)`). Screenshots from a window that does not paint may still be stale. Trust the numbers, not the picture.

### Timed screenshots

A headless browser does paint. This takes pictures at chosen moments (Python, Playwright):

```python
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1440, 'height': 900})
    errors = []
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto('file:///ABSOLUTE/PATH/template.html', wait_until='commit')
    t = 0
    for at in (300, 900, 1500, 2400, 5000):          # ms after the page starts to load
        pg.wait_for_timeout(at - t); t = at
        pg.screenshot(path=f'hero-{at:04d}.png')
    print(pg.evaluate('[document.documentElement.scrollWidth, innerWidth]'), errors)
    b.close()
```

To catch a landing, scroll so the piece is just on screen, wait 120 ms, and take the picture: the piece should be caught turned and off its place.

### The 6 checks before a page is done

1. No errors in the console.
2. `document.documentElement.scrollWidth === innerWidth` at 1440 px and at 390 px. The page never scrolls sideways.
3. With `?still` every piece is visible and in place.
4. Scroll from top to bottom: every `rv` piece came in (`document.querySelectorAll('.rv:not(.is-seen)').length` is 0, apart from pieces that are hidden at this width).
5. Paper steps, type glides, the pen comes after the paper. Watch it once at 10% speed.
6. Tab through the page. Open the note with the keyboard, close it with Escape, and check the focus is back where it was.

## 6. All the numbers on one page

| Move | Length | Timing | Start state | Waits |
|---|---|---|---|---|
| Paper lands | .3 s | `steps(4)` | `-6px -14px`, `+2.4deg`, `1.05` | `--n` × 60 ms |
| Question strip lands | .28 s | `steps(4)` | `-5px -10px`, `+1.5deg`, `1.03` | 0, 60, 120 ms by position |
| Picture lands | .3 s | `steps(4)` | `8px -16px`, `+0deg`, `1.06` | `--n` × 60 ms |
| Receipt lands | .3 s | `steps(4)` | `-6px -14px`, `+1.95deg`, `1.03` | |
| Slap | 250 ms | 4 poses, 83 ms | `+7deg`, `1.16` | `data-wait` |
| Flick | 170 ms | 3 poses, 83 ms | | |
| Text fades up | .5 s and .8 s | `--ease-out` | `0 18px`, invisible | `--n` × 60 ms |
| Word rises | .95 s | `--ease-out` | 120% down | word × 50 ms |
| Marker swipe | .34 s | `steps(4)` | `scaleX(0)` | .5 s (hero 1.15 s) |
| Cross | 2 × .18 s | `steps(3)` | not drawn | .34 s and .45 s, + `--n` × .1 s |
| Tick | .28 s | `steps(4)` | not drawn | .16 s, + `--n` × .1 s |
| Underline | .3 s | `steps(4)` | not drawn | .55 s |
| Ring | .4 s | `steps(5)` | not drawn | .55 s |
| Arrow | .4 s then .25 s | `steps(5)`, `steps(3)` | not drawn | .5 s, head at .9 s |
| Print line | .24 s | `steps(3)` | `0 -8px`, invisible | .3 s + `--n` × 70 ms |
| Tape on a print | at once | | hidden | .42 s left, .59 s right |
| Loader stays | 1050 ms at least | | | fonts, 1.8 s at most |
| Loader leaves | .95 s | `--ease-portal` | | page is in at +430 ms |
| Slip holds | 1100 ms | | | first slip at 570 ms |
| Rail round | 64 s (78 s as columns) | `linear` | | |
| Card bob | 5.6 s | `ease-in-out`, alternate | -4 px to +5 px | card × 1.3 s |
| Dialog drops | .34 s | `steps(4)` | `-40px`, `-4deg`, `1.08` | |
| Top note drops | .42 s | `steps(5)` | 140% up, `-3deg` | |
| Answer opens | .22 s | `steps(4)` | `-6px`, invisible | |
| Boil | 1.5 s loop | `steps(1)`, 3 poses | | |
| Tag swing | 3.6 s | `ease-in-out`, alternate | -2deg to 1.6deg | after it lands |
| Tag shine | 3.4 s loop | | | 1.2 s |
| Count-up | 1.5 s | ease-out cubic | `data-count` | `data-wait` |
| Pill hover | .35 s | `--ease-out` | | |
