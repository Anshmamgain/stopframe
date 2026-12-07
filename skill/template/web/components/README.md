# Software-UI components

Four animated, real-looking software screens. A film that talks about a system should show that system working, with the camera flying over it: simple bar charts and icons read as filler next to narration about real software.

They ship **dressed with demo data**: the fictional company Acme Robotics, its customer Example Foods Ltd (contact Dana K.), the product Gripper kit G2 (SKU `GRP-G2`), quote `Q-1042`, order `SO-2001`, deal `D-301`, recommended price $164.80, floor $152.00, the customer's ask $149.00, stock in "Warehouse A". For a real film:

- Copy the component closest to what you need into a new file, e.g. `components/crm_northwind.js`.
- Rename the function, e.g. `UI_NorthwindCRM`, and change its CSS id and class prefix.
- Rewrite its data from the client's own facts. **Every** demo string goes: names, companies, IDs, prices and the "Acme" in titles, rows and chips. `patchText()` at build time is not enough: rows a component types or counts in `update()` are rewritten from its data every frame, so a patch made at build time is overwritten on the next frame.
- Prove it: `python3 ~/.claude/skills/stopframe/scripts/render/textscan.py --proj PROJ` lists every demo string still on screen with its times (exit 1 if any).
- Keep **one data set across every screen**: the same order ID, quantities, prices and names everywhere, and each real person in one role only. The four demos already share one data set; keep that property when you re-dress them.
- Put the file name in `components` in `film.config.js`.
- Set `client` in `film.config.js` (name, official SVG logo in `assets/img/`, aspect = width / height). `UI_FlowGraph` shows it on its "your CRM" nodes.

## The contract (every component follows it)

```js
function UI_Name(host, opts) {        // host: a div at the native size; opts: { w, h, ...own options }
  // build the DOM once, inject CSS once: <style id="xx-css"> with a unique class prefix (.xx-)
  return { update(lt) { ... } };      // lt = local seconds; a pure function of lt
}
```

- **Deterministic.**
  - No `Date`, no `Math.random` (use `rng(seed)`), no CSS transitions or animations, and no `requestAnimationFrame`, timers or `fetch`.
  - `update(lt)` must give the same pixels for the same `lt`, whatever order the frames are rendered in.
- **The header comment is the spec.** It gives the native size, the duration, the `opts`, and every **cue time** in local seconds. Scenes map film time onto these cues with `tm()`, so a cue is only useful if the header states it.
- **Logos.** The demos draw neutral inline marks (a chat bubble, a database, a sheet) and never a third-party logo. When a real film names a product, use that product's **official** SVG from `assets/logos/<name>.svg`, never a redraw. Crop a wide wordmark to its glyph with an `overflow:hidden` span.
- **Staff appear by role only** ("Account manager", "Product manager"). A mess on screen is a missing system, never a named person.
- `lt < 0` shows the opening state, and after the last cue the screen holds its final state with live details still moving: counters, dots, cursors and sparklines.
- **Globals a component may use:**
  - From engine.js: `$`, `clamp`, `lerp`, `P`, `E`, `rng`, `fmt`. `harness.html` provides the same set.
  - `window.FILM_CONFIG` (for `client`).
  - Nothing from the timeline: no `TL`, `AU`, `LID` or `WT`.

## Using one in a scene

```js
const m = mountUI(ly, 'UI_FlowGraph', {}, 1700, 940);          // always mount at the native size
m.comp.update(tm(t, [[tFilm0, lt0], [WT('d3', 'product'), 4.55], [t1, 7.4]]));   // film time -> cue time
camUI(m, t, [[t0, 850, 470, 1], [WT('d3', 'product'), 764, 410, 2.1]]);          // cx, cy in the UI's px; zoom 1 = fit
```

Or use `uiShot()` from `shotkit.js`, which mounts the UI, lays a scrim under the caption band, and applies `tm` + `camUI` + a beat bump. See `film_example.js` shot 4 and `shotkit.js`.

- **Zoom.** Push in (zoom 1.6-2.6) on the exact part the line is about, at the word that names it. Zoom 1 (the whole screen) reads as wallpaper.
- **Caption band.** A UI point at `cy` sits at screen y = `505 + (y - cy) * fit * zoom`, where `fit = min(1840/W, 1000/H)`. Keep the rows being read above screen y ≈ 915.
- **Overlays.** `inUI(m, html, css)` adds rings, stamps and labels in the UI's own pixels, so they move with the camera.
- **Checking a component on its own:**

```
python3 ~/.claude/skills/stopframe/scripts/render/harness.py --proj PROJ --comp UI_FlowGraph --file flowgraph --size 1700x940 --times 0.5,2.2,4.75,7
```

## Catalogue

| File | Function | Native size | Duration | opts |
|---|---|---|---|---|
| `chat.js` | `UI_ChatDesk` | 1500×860 | asis ~7 s · agent ~8 s | `mode: 'asis' \| 'agent'` |
| `flowgraph.js` | `UI_FlowGraph` | 1700×940 | ~9 s | `speed` (default 1; cues scale by 1/speed), `client` |
| `pricing.js` | `UI_PricingDesk` | 1600×900 | ~8 s | none |
| `results.js` | `UI_Results` | 1760×960 | ~9 s | `offAt` (lt when the "Flyer maker" row switches itself off); returns `rowRect(i)` too |

All of them also take `w` and `h`: `mountUI` passes the native size. They lay out for the size they are given, so always mount them at their native size.

### `UI_ChatDesk` · a business chat inbox
**Marks:** the desk's own chat glyph, a neutral ERP mark. **CSS:** `cd-`.

`asis` shows the problem: a customer asks in the evening, and the rep replies the next morning.
- 0.30: the customer's 19:48 message asks for 120 units of the Gripper kit G2.
- 0.3-7.8: unread badges in the chat list climb (~280 in total).
- 1.50-4.50: the header clock chip races from 19:48 to 09:05 the next day, over a night tint. The chip reads "Sales rep is offline tonight".
- 2.60: the customer writes "Hello?" (22:30).
- 2.79: the clock passes midnight, so TODAY becomes YESTERDAY.
- 4.15-4.75: the rep types in the composer.
- 4.50: the chip changes to "Next morning, the rep is back".
- 4.80: the rep replies at 09:05.
- 5.60: a grey system line: "Customer asked at 19:48. Reply went out at 09:05 the next morning." End the scene here and hold for about 1 s.
- 5.70: the ticks turn to read.

`agent` shows the fix: an assistant answers within a minute.
- 0.30: the customer's message arrives.
- 0.90: "Acme Assistant is typing…"
- 1.70: the reply streams in.
- 2.40: the PDF quote card Q-1042.
- 2.80 / 3.20 / 3.60: three stacked chips: stock checked in the ERP, price above the approved floor, quote saved to the account.
- 3.70: the customer counters "Can you do $149?"
- 3.85: "Approved: $149.00 per unit for 120."
- 4.40: "Great, reserve them."
- 4.70: the assistant is typing.
- 5.20: "Reserved. Sales order SO-2001 created. Delivery Thursday."
- 5.90: a chip: "The account manager was notified about SO-2001".
- 0.9-7.6: the other chats in the list receive a message and are answered.

### `UI_FlowGraph` · an agent orchestration run (a node-graph workflow tool)
**Marks:** neutral chat and ERP marks, and **the client's logo** on the "Customer profile" and "Log to CRM" nodes, from `FILM_CONFIG.client` in `film.config.js` (or `opts.client`): `{ name, logo: 'assets/img/<client>.svg', aspect }`. With no logo set, the client's name (or "CRM") is written as text instead of a broken image. **CSS:** `fg-`.
- 0.00: idle, "listening".
- 0.50: the chat webhook fires.
- 1.00-2.00: the intent classifier runs (confidence 0.97).
- 2.20: fan-out to Stock lookup, Customer profile and Market price. Profile ok at 2.55, stock ok at 2.75.
- 4.35: Market price ok (12 sources).
- 4.55: floor check, then 4.75 "within floor". The branch "below floor -> Human approval" stays dim, NOT TAKEN.
- 4.95-6.35: the quote generator streams the reply.
- 6.55-7.00: sent and delivered.
- 7.20-7.80: logged to the CRM, follow-up scheduled, "run completed · 28.4 s".
- Holds after that.

Panel centres in its own px, for `camUI`: webhook node (104, 410) · floor check node (764, 410) · quote node (984, 204) · output chat (1504, 795) · logs (654, 824).

### `UI_PricingDesk` · Price Desk, the rep's view
**Marks:** neutral ERP, sheet and chat marks. **CSS:** `pd-`.
- 0.15-1.1: SKU search for "Gripper kit G2".
- 1.15: the SKU card resolves.
- 1.6-2.6: floor $152.00 (locked) and recommended $164.80; the margin gauge fills.
- 1.9-3.2: the live market scan: North $158 · South $169 · East $161 · West $174.
- 3.3: a quote goes out on chat at $164.80.
- 3.9: the customer asks for $149, which is below the floor.
- 4.2-4.5: the red "below floor" state.
- 4.75: "Request exception" goes to the product manager.
- 4.9-6.6: the approval timer runs.
- 6.6: one-tap Approve: "approved in 2m 48s" next to a struck-through "before: up to 1 day".
- 7.0: sent to the customer.

### `UI_Results` · results dashboard, "TARGETS · first 90 days"
**Marks:** neutral chat, sheet, ERP, CRM and mail marks. **CSS:** `rs-`.
- 0.3-3.2: six KPI tiles flip from before to target, 0.45 s apart.
- 0.5-6.0: "Hours returned to the team per week" draws weeks 1-13, with go-live flags.
- 2.4-4.5: the "switch off if no lift" toggles arm row by row.
- 6.6-7.5: lift checks tick in.
- `offAt`: the Flyer maker row switches itself off.
- `rowRect(i)` returns `{x, y, w, h}` for table row i, for anchoring overlays.

## How the demo film uses them (for tempo reference)

| Component | Scene | Line it illustrates |
|---|---|---|
| `UI_ChatDesk` asis | the problem | an order arrives in the evening, and the reply comes the next morning |
| `UI_ChatDesk` agent | the fix | the reply goes out within a minute, with a quote |
| `UI_FlowGraph` | the fix | the orchestration behind that reply (stock, floor check, quote) |
| `UI_PricingDesk` | the fix | a price below the floor goes to a one-tap exception |
| `UI_Results` | the close | the 90-day targets and the switch-off promise |
| all four | the close | a fast montage recap, 5-9 s of each UI's lt |
