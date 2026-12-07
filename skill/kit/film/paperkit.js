/* paperkit.js: the Vox paper look for a film that is drawn frame by frame. Defines window.PK.
   One file, no library, no build step. Works from file:// and from any static server. How to use it: references/film.md.

   The one rule of this file: a frame is a pure function of its time.
   Every function that draws takes the film time t (seconds) or takes no time at all. Nothing reads a clock, nothing
   calls Math.random. Ask for the frame at 3.2 s twice, in any order, and you get the same pixels. That is what lets a
   renderer take frames one by one, on one machine or on fifty.
   (The only clock is inside PK.film: when you open the page it picks which t to show. A renderer never uses it.)

   BRAND
     PK.brand                                   colours and fonts. Change them before you build anything.
   STAGE AND PLAYER
     PK.film({ dur, build, draw })              makes the stage, loads the fonts, runs build(stage) once, then
                                                defines window.seek(t). Plays in real time when the page is opened.
     PK.stage()                                 -> { frame, world, lens, w, h }   the 1920 x 1080 frame on the grid desk
     PK.cue(t, kind)                            note a sound for the audio build (window.CUES)
   PAPER
     PK.sheet(parent, { x, y, w, h, color, rot, seed, rough, torn, border, shadow, grain, dots, z })
                                                -> { el, face, body }   a cut piece of paper. Put content in .body
     PK.cutout(el, border, shadow)              a paper edge and a hard shadow around the outline of any element
     PK.tape(parent, { x, y, w, h, rot })       a strip of tape with pinked ends
     PK.poly(w, h, seed, rough, torn)           the clip-path of a cut or torn rectangle
   STOP-MOTION (12 poses a second)
     PK.slap(el, t, at, { rot, seed, live })    a piece lands in 4 poses and is down at `at`, then it floats
     PK.boil(seed, t)  PK.float(seed, t)        -> { x, y, r }   the small life of a piece that is down
     PK.on(el, t, a, b)                         there or not there: no fade
     PK.step(t)  PK.q12(t)  PK.Ps(t, a, b)      the 12 fps grid: hold, snap, stepped progress
   PEN AND MARKER (always after the paper is down)
     PK.ring / PK.underline / PK.tick / PK.arrow / PK.note      blue pen marks that draw on in steps
     PK.svg  PK.path  PK.pen(path, t, at, dur)                  your own stroke
     PK.marker(parent, { x, y, w, h })  PK.markWord(span)       the highlighter: .at(t, at) grows it in steps
   TYPE (smooth: type is not paper)
     PK.label(parent, [[word, time, colour]], x, y, size)       1 to 4 words that rise on their times
     PK.source(parent, text)                                    the line that says where the material comes from
   CUTS AND CAMERA
     PK.layer(parent)                           a full-frame layer to build one shot in
     PK.shot(layer, t, t0, t1)                  a layer is on screen from t0 to t1. A hard cut, never a fade
     PK.wipe(parent)                            the torn sheet that crosses the frame at a change of topic
     PK.stops(table)  PK.cam(world, t, pose)    a camera that holds, pushes 1.2 % and cuts
   HELPERS
     PK.rng  PK.hash  PK.clamp  PK.lerp  PK.P  PK.E  PK.el  PK.tint  PK.tile  PK.backOut  PK.land  PK.outline */
const PK = (() => {
  'use strict';

  const HERE = (document.currentScript && document.currentScript.src) || location.href;
  const FONTS = new URL('../fonts/', HERE).href;   // kit/fonts, as seen from kit/film/paperkit.js

  /* ------------------------------------------------------------------ brand
     The same tokens as kit/vox.css. To re-skin a film, set these before PK.film() runs:
       PK.brand.blue = '#0A7F5A';
     Colours are 6-digit hex (PK.tint needs that to make a see-through version).
     fonts: [family, url, weight range]. Files only. A font that arrives from the network half way through a
     render changes every frame after it, so the film page never loads one from a link. */
  const brand = {
    bone: '#F5F3EF', fog: '#E9E7E2', stone: '#C9C6BF', ink: '#141416', paper: '#FDFDFC', blue: '#007AFF', muted: '#6B6862', red: '#E3262D',
    display: 'Manrope, Arial, Helvetica, system-ui, sans-serif',
    text: '"General Sans", Manrope, system-ui, sans-serif',
    hand: 'Caveat, "Segoe Script", cursive',
    fonts: [['Manrope', FONTS + 'manrope-var.woff2', '600 800'], ['Caveat', FONTS + 'caveat-var.woff2', '400 700']]
  };
  // a colour with an alpha: tint('#007AFF', .26) -> 'rgba(0,122,255,0.26)'
  const tint = (hex, a) => { const n = parseInt(String(hex).replace('#', ''), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };

  /* ------------------------------------------------------------------ maths (all pure) */
  const FPS = 12;                                   // paper, pen and marker move at 12 poses a second
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, p) => a + (b - a) * p;
  const P = (t, a, b) => clamp((t - a) / (b - a));  // progress 0..1 of t between a and b
  const E = {                                       // eases for smooth things (type, the camera, the wipe)
    io: x => (x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
    io5: x => (x < .5 ? 16 * x ** 5 : 1 - Math.pow(-2 * x + 2, 5) / 2),
    out: x => 1 - Math.pow(1 - x, 3),
    out4: x => 1 - Math.pow(1 - x, 4),
    in: x => x * x * x,
    inq: x => x * x
  };
  // seeded random numbers: the same seed gives the same list, on every machine
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // one number 0..1 from one whole number (for a value that depends on the frame count, not on a running list)
  function hash(n) { let x = Math.imul((n | 0) ^ 0x9E3779B9, 0x85EBCA6B); x ^= x >>> 13; x = Math.imul(x, 0xC2B2AE35); x ^= x >>> 16; return (x >>> 0) / 4294967296; }
  // make an element: el('div', 'abs', parent, '<b>html</b>', 'left:10px;top:20px')
  function el(tag, cls, parent, html, css) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (css) e.style.cssText = css; if (parent) parent.appendChild(e); return e; }

  /* ------------------------------------------------------------------ the 12 fps grid */
  const step = (t, fps = FPS) => Math.floor(t * fps + 1e-6) / fps;      // hold each pose for 1 / fps s
  const q12 = t => Math.round(t * FPS) / FPS;                           // the paper frame nearest to t
  // stepped progress 0..1 between a and b: one jump per paper frame, and the first jump is on a itself
  const Ps = (t, a, b, ease = E.out) => { if (t < a - 1e-6) return 0; const n = Math.max(1, Math.round((b - a) * FPS)); return ease(Math.min(1, (Math.floor((t - a) * FPS + 1e-6) + 1) / n)); };
  const backOut = (s = 1.15) => x => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
  // the landing curve. Read at 0, 1/3, 2/3 and 1 it gives 0, .58, 1.14 and 1: in the air, most of the way down,
  // a hair past its place, at rest. Those are the 4 poses of Vox.slap on a page.
  const land = x => x * (1.09 + x * (2.97 - 3.06 * x));

  /* ------------------------------------------------------------------ paper */
  const TILES = {};
  // a small paper-grain picture that repeats: fine speckle and a few fibres. Laid over a flat colour with "multiply"
  function tile(seed = 11, size = 240) {
    const key = seed + ':' + size; if (TILES[key]) return TILES[key];
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); const r = rng(seed);
    const id = g.createImageData(size, size);
    for (let i = 0; i < id.data.length; i += 4) { const v = r(); const d = v < .5 ? 255 - Math.floor((.5 - v) * 46) : 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = d; id.data[i + 3] = 255; }
    g.putImageData(id, 0, 0);
    for (let k = 0; k < 90; k++) { const x = r() * size, y = r() * size, a = r() * Math.PI, l = 6 + r() * 20; g.strokeStyle = `rgba(60,56,50,${.03 + r() * .05})`; g.lineWidth = .6 + r() * .6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * .5 + (r() - .5) * 6, y + Math.sin(a) * l * .5 + (r() - .5) * 6, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    return (TILES[key] = c.toDataURL('image/png'));
  }
  // mid-grey noise for the lens grain (laid over the whole frame with "overlay", so grey changes nothing)
  function lensTile(seed = 29, size = 256) {
    const key = 'L' + seed + ':' + size; if (TILES[key]) return TILES[key];
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); const r = rng(seed);
    const id = g.createImageData(size, size);
    for (let i = 0; i < id.data.length; i += 4) { const d = 128 + Math.round((r() + r() + r() - 1.5) * 56); id.data[i] = id.data[i + 1] = id.data[i + 2] = d; id.data[i + 3] = 255; }
    g.putImageData(id, 0, 0);
    return (TILES[key] = c.toDataURL('image/png'));
  }
  // the outline of a w x h piece. rough = how far the scissors wander, in px (a corner every 34 px).
  // torn = { t, r, b, l }: a side with a number is torn by that many px (a tooth every 9 px).
  function poly(w, h, seed = 1, rough = 1.6, torn = {}) {
    const r = rng(seed * 7919 + 13), pts = [];
    const side = (x0, y0, x1, y1, nx, ny, amp, stepLen) => {
      const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(len / stepLen));
      for (let i = 0; i < n; i++) { const u = i / n, o = (i === 0 ? 0 : r() * amp); pts.push([(x0 + (x1 - x0) * u + nx * o), (y0 + (y1 - y0) * u + ny * o)]); }
    };
    side(0, 0, w, 0, 0, 1, torn.t || rough, torn.t ? 9 : 34);
    side(w, 0, w, h, -1, 0, torn.r || rough, torn.r ? 9 : 34);
    side(w, h, 0, h, 0, -1, torn.b || rough, torn.b ? 9 : 34);
    side(0, h, 0, 0, 1, 0, torn.l || rough, torn.l ? 9 : 34);
    return 'polygon(' + pts.map(p => `${p[0].toFixed(1)}px ${p[1].toFixed(1)}px`).join(',') + ')';
  }
  // 8 hard copies of the shape, pushed out by b px: a paper edge that follows any outline
  const outline = (b, col = brand.paper) => (b ? [[b, 0], [-b, 0], [0, b], [0, -b], [b * .7, b * .7], [-b * .7, b * .7], [b * .7, -b * .7], [-b * .7, -b * .7]].map(([x, y]) => `drop-shadow(${x.toFixed(1)}px ${y.toFixed(1)}px 0 ${col})`).join(' ') + ' ' : '');
  // a paper edge and a hard shadow around the outline of ANY element (a drawn shape, a real photo with a clear background)
  function cutout(e, border = 6, shadow = [8, 10, .28], col = brand.paper) { e.style.filter = outline(border, col) + `drop-shadow(${shadow[0]}px ${shadow[1]}px 0 ${tint(brand.ink, shadow[2])})`; return e; }
  // a cut piece of paper. x, y, w, h in px. The shadow is [dx, dy, alpha] and its blur is always 0.
  // border = a paper edge of that many px around a coloured piece. dots = print dots on a coloured piece.
  // el is the piece (move it, land it). face is the paper. body is where your content goes.
  function sheet(parent, o) {
    const { x = 0, y = 0, w, h, color = brand.paper, rot = 0, seed = 1, rough = 1.6, torn = {}, border = 0, shadow = [10, 12, .16], grain = .5, dots = false, z } = o;
    const e = el('div', 'abs', parent, null, `left:${x}px;top:${y}px;width:${w}px;height:${h}px;transform-origin:50% 50%;transform:rotate(${rot}deg)` + (z != null ? `;z-index:${z}` : ''));
    if (shadow) e.style.filter = `drop-shadow(${shadow[0]}px ${shadow[1]}px 0 ${tint(brand.ink, shadow[2])})`;
    if (border) el('div', 'abs', e, null, `left:${-border}px;top:${-border}px;width:${w + 2 * border}px;height:${h + 2 * border}px;background:${brand.paper};clip-path:${poly(w + 2 * border, h + 2 * border, seed + 40, 2.4)}`);
    const face = el('div', 'abs', e, null, `left:0;top:0;width:${w}px;height:${h}px;background:${color};clip-path:${poly(w, h, seed, rough, torn)}`);
    if (dots) el('div', 'abs', face, null, `left:0;top:0;width:${w}px;height:${h}px;background:radial-gradient(${tint(brand.ink, .5)} 1.4px,transparent 1.9px) 0 0/8px 8px;opacity:.26;-webkit-mask-image:linear-gradient(115deg,transparent 30%,#000 100%);mask-image:linear-gradient(115deg,transparent 30%,#000 100%);pointer-events:none`);
    const body = el('div', 'abs', face, null, `left:0;top:0;width:${w}px;height:${h}px`);
    // each piece starts its grain at its own place, so no 2 pieces (and not the desk) share one pattern
    if (grain) el('div', 'abs', face, null, `left:0;top:0;width:${w}px;height:${h}px;background-image:url(${tile(11)});background-position:${Math.floor(hash(seed * 3 + 1) * 240)}px ${Math.floor(hash(seed * 3 + 2) * 240)}px;mix-blend-mode:multiply;opacity:${grain};pointer-events:none`);
    return { el: e, face, body, rot, w, h };
  }
  // a strip of tape with pinked ends. Put it in a sheet's el (not its body) and it lands with the sheet.
  function tape(parent, o) {
    const { x, y, w = 110, h = 30, rot = -6, color = 'rgba(226,223,216,.9)', z = 6 } = o;
    const zig = n => Array.from({ length: n + 1 }, (_, i) => i / n);
    const L = zig(5).map((u, i) => `${i % 2 ? 5 : 0}px ${(u * h).toFixed(1)}px`), R = zig(5).reverse().map((u, i) => `${w - (i % 2 ? 5 : 0)}px ${(u * h).toFixed(1)}px`);
    return el('div', 'abs', parent, null, `left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:${color};transform:rotate(${rot}deg);clip-path:polygon(${L.concat(R).join(',')});box-shadow:inset 0 0 0 1px ${tint(brand.ink, .05)};z-index:${z}`);
  }

  /* ------------------------------------------------------------------ stop-motion */
  // the small life of a piece that is down: a new pose `fps` times a second, never more than amp px and deg degrees.
  // fps 2, 3, 4 or 6: they divide 12, so the boil changes on a paper frame.
  function boil(seed, t, fps = 2, amp = 1.2, deg = .3) { const k = Math.floor(t * fps + 1e-6) + seed * 131; return { x: (hash(k) - .5) * 2 * amp, y: (hash(k + 57) - .5) * 2 * amp, r: (hash(k + 113) - .5) * 2 * deg }; }
  // the slow float of a held piece: 2 px and .3 degrees, its own period (3 to 5 s) from its seed, moved on the 12 fps grid
  function float(seed, t, amp = 2, deg = .3) { const tt = step(t), per = 3 + hash(seed * 17 + 3) * 2, ph = hash(seed * 31 + 9) * 6.283; return { x: 0, y: Math.sin(tt / per * 6.283 + ph) * amp, r: Math.sin(tt / per * 6.283 * .7 + ph * 2) * deg }; }
  // A piece lands. It is hidden, then shown in `poses` poses, one per paper frame, and the last pose is its place.
  // `at` is the moment it is DOWN (the word it lands on, snapped to the grid). With 4 poses it starts 3 frames before.
  //   rot    its resting angle in degrees (slap owns the element's transform, so the angle goes here)
  //   r0, from, x0, y0   the first pose: angle, size and offset in the air
  //   live   after it is down: true = float, 'boil' = boil, false = stay still
  //   poses  4. Or give dur in seconds (the Starter Pack film used dur .42 with ease PK.backOut(1.15))
  // Returns true once the piece is down.
  function slap(e, t, at, o = {}) {
    const { rot = 0, r0 = rot + 4, from = 1.15, x0 = 0, y0 = -26, seed = 1, live = true, dur, ease = land, extra = '' } = o;
    const n = Math.max(1, dur != null ? Math.round(dur * FPS) : (o.poses || 4) - 1), a = q12(at) - n / FPS;
    const hidden = t < a - 1e-6, k = hidden ? 0 : Math.floor((t - a) * FPS + 1e-6), down = k >= n, p = down ? 1 : ease(k / n), k2 = k - n;
    let j = { x: 0, y: 0, r: 0 };
    if (down && live && k2 > 0) j = k2 < 3 ? { x: (hash(k2 * 7 + seed) - .5) * 2.4, y: (hash(k2 * 7 + seed + 1) - .5) * 2.4, r: (hash(k2 * 7 + seed + 2) - .5) * .6 } : (live === 'boil' ? boil(seed, t) : float(seed, t));
    e.style.opacity = hidden ? 0 : 1;   // the transform is set even while hidden, so a frame never keeps anything from the frame before
    e.style.transform = `translate(${(x0 * (1 - p) + j.x).toFixed(1)}px,${(y0 * (1 - p) + j.y).toFixed(1)}px) rotate(${(r0 + (rot - r0) * p + j.r).toFixed(2)}deg) scale(${(from + (1 - from) * p).toFixed(4)}) ${extra}`;
    return down;
  }
  // there or not there. Visible from a (snapped to the grid) until b. Paper and ink never fade.
  function on(e, t, a, b = 1e9) { const v = t >= q12(a) - 1e-6 && t < b - 1e-6; e.style.visibility = v ? 'visible' : 'hidden'; return v; }

  /* ------------------------------------------------------------------ pen */
  // an svg box at a place: svg(parent, 200, 120, PK.path('M10 60 L190 60'), 'left:300px;top:400px')
  const svg = (parent, w, h, inner, css = '') => el('div', 'abs', parent, `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="display:block;overflow:visible">${inner}</svg>`, `width:${w}px;height:${h}px;pointer-events:none;${css}`);
  // one pen stroke, ready to be drawn on (pathLength 1, so PK.pen can draw any stroke the same way)
  const path = (d, w = 8, col = brand.blue, extra = '') => `<path d="${d}" pathLength="1" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1" stroke-dashoffset="1" style="opacity:0" ${extra}/>`;
  // draw a stroke on in steps: it starts at `at` (snapped to the grid) and takes dur seconds (.33 s = 4 steps)
  const pen = (p, t, at, dur = .33) => { const a = q12(at), v = Ps(t, a, a + dur, x => x); p.style.strokeDashoffset = (1 - v).toFixed(4); p.style.opacity = v > 0 ? 1 : 0; return v; };
  // the shapes a hand makes. Each returns the "d" of a path inside a w x h box.
  // a ring that runs past its own start, as a pen does when it circles a thing
  const ringD = (w, h) => { const p = (a, b) => `${(w * a).toFixed(1)} ${(h * b).toFixed(1)}`; return `M${p(.5, .064)} C ${p(.77, .045)}, ${p(.945, .26)}, ${p(.93, .51)} C ${p(.91, .77)}, ${p(.68, .945)}, ${p(.47, .93)} C ${p(.23, .91)}, ${p(.055, .72)}, ${p(.07, .47)} C ${p(.09, .24)}, ${p(.28, .08)}, ${p(.555, .07)} C ${p(.68, .07)}, ${p(.8, .136)}, ${p(.86, .23)}`; };
  // a wavy underline: one wave every 88 px
  const squigD = (w, wave = 88, amp = 20) => { const n = Math.max(1, Math.round((w - 16) / wave)), s = (w - 16) / n; return `M8 24 q ${(s / 2).toFixed(1)} ${-amp} ${s.toFixed(1)} 0` + ` t ${s.toFixed(1)} 0`.repeat(n - 1); };
  const tickD = (w = 110, h = 86) => `M${(w * .09).toFixed(1)} ${(h * .53).toFixed(1)} L ${(w * .35).toFixed(1)} ${(h * .86).toFixed(1)} L ${(w * .89).toFixed(1)} ${(h * .12).toFixed(1)}`;
  // ready-made marks. Each returns the path element: draw it with PK.pen(mark, t, at, dur)
  const ring = (parent, cx, cy, w, h, sw = 8, z = 9) => svg(parent, w, h, path(ringD(w, h), sw), `left:${cx - w / 2}px;top:${cy - h / 2}px;z-index:${z}`).querySelector('path');
  const underline = (parent, x, y, w, sw = 9, z = 9) => svg(parent, w, 44, path(squigD(w), sw), `left:${x}px;top:${y}px;z-index:${z}`).querySelector('path');
  const tick = (parent, x, y, size = 110, sw = 10, z = 9) => svg(parent, size, size * .78, path(tickD(size, size * .78), sw), `left:${x}px;top:${y}px;z-index:${z}`).querySelector('path');
  // a curved arrow from (x0, y0) to (x1, y1), bent toward (qx, qy). The line draws, then the head. All in parent px.
  function arrow(parent, x0, y0, qx, qy, x1, y1, sw = 8, z = 9) {
    const a = Math.atan2(y1 - qy, x1 - qx), L = 32, hd = d => `${(x1 - L * Math.cos(a + d)).toFixed(1)} ${(y1 - L * Math.sin(a + d)).toFixed(1)}`;
    const box = svg(parent, 10, 10, path(`M${x0} ${y0} Q ${qx} ${qy} ${x1} ${y1}`, sw) + path(`M${hd(.52)} L${x1} ${y1} L${hd(-.52)}`, sw), `left:0;top:0;z-index:${z}`), ps = [...box.querySelectorAll('path')];
    return { el: box, set(t, at, d = .25) { pen(ps[0], t, at, d); pen(ps[1], t, q12(at) + Math.round(d * FPS) / FPS, 2 / FPS); } };
  }
  // a note in handwriting. It is there or not there: show it with PK.on(note, t, at)
  const note = (parent, text, x, y, size = 84, rot = -3) => el('div', 'abs hand', parent, text, `left:${x}px;top:${y}px;font-size:${size}px;white-space:nowrap;transform:rotate(${rot}deg);transform-origin:0 50%;visibility:hidden;z-index:9`);

  /* ------------------------------------------------------------------ marker */
  // one swipe of the highlighter with rough edges. It grows left to right in steps: m.at(t, at, dur). m.set(p) sets 0..1.
  function marker(parent, o) {
    const { x, y, w, h, color = tint(brand.blue, .26), seed = 3, rot = -1, z } = o;
    const e = el('div', 'abs', parent, null, `left:${x}px;top:${y}px;width:${w}px;height:${h}px;transform:rotate(${rot}deg);transform-origin:0 50%;clip-path:${poly(w, h, seed, 5, { l: 4, r: 7 })};pointer-events:none` + (z != null ? `;z-index:${z}` : ''));
    const bar = el('div', 'abs', e, null, `left:0;top:0;width:${w}px;height:${h}px;background:${color}`);
    return {
      el: e,
      at(t, a, dur = .33) { a = q12(a); this.set(Ps(t, a, a + dur, v => v)); },
      set(p) { const q = clamp(p); bar.style.clipPath = q >= 1 ? 'none' : `polygon(0 0, ${(w * q).toFixed(1)}px 0, ${(w * q + h * .12).toFixed(1)}px ${(h * .5).toFixed(1)}px, ${(w * q).toFixed(1)}px ${h}px, 0 ${h}px)`; e.style.opacity = q > 0 ? 1 : 0; }
    };
  }
  // put a marker behind a word. span = the element that holds the 1 or 2 words (it must be on the page and the fonts
  // must be in: call this inside build). The marker goes in the span's positioned parent, under the type.
  function markWord(span, o = {}) {
    const par = span.offsetParent, hh = span.offsetHeight;
    par.style.isolation = 'isolate';
    const m = marker(par, Object.assign({ x: span.offsetLeft - hh * .14, y: span.offsetTop + hh * .22, w: span.offsetWidth + hh * .28, h: hh * .74, z: -1 }, o));
    m.set(0); return m;
  }

  /* ------------------------------------------------------------------ type */
  // a label: 1 to 4 words of display type. words = [[text, time, colour]]: each word rises out of its mask on its time
  // (smooth: type is not paper). A time below 0 means "already there in frame 1". l.words[i] is the element of word i.
  function label(parent, words, x, y, size = 96, css = '') {
    const box = el('div', 'abs t', parent, '', `left:${x}px;top:${y}px;font-size:${size}px;white-space:nowrap;${css}`);
    const ws = words.map(([w, tw = -1, col]) => { const m = el('span', '', box, '', 'display:inline-block;overflow:hidden;vertical-align:top;padding:.04em .02em .14em 0;margin-right:.2em'); return { s: el('span', '', m, w, 'display:inline-block' + (col ? ';color:' + col : '')), tw }; });
    return { el: box, words: ws.map(k => k.s), set(t, out = 1e9) { ws.forEach(k => { const pi = P(t, k.tw - .07, k.tw + .2), po = P(t, out, out + .2); k.s.style.transform = `translateY(${(((1 - E.io5(pi)) + E.io5(po)) * 118).toFixed(2)}%)`; }); } };
  }
  // the source line: plain words at the bottom left that say where the material comes from ("Sample data")
  const source = (parent, text, col = brand.muted) => el('div', 'abs gs', parent, text, `left:96px;top:${(STAGE ? STAGE.h : 1080) - 80}px;font-size:22px;font-weight:500;letter-spacing:.01em;color:${col};white-space:nowrap;z-index:6`);

  /* ------------------------------------------------------------------ cuts, the wipe, the camera */
  // a full-frame layer to build one shot in: const ly = PK.layer(stage.world)
  const layer = (parent, css = '') => el('div', 'abs', parent, null, `left:0;top:0;width:${STAGE ? STAGE.w : 1920}px;height:${STAGE ? STAGE.h : 1080}px;${css}`);
  // a layer is on screen from t0 until t1 and hidden outside. kind 'cut' = a hard cut. kind 'land' = a hard cut with
  // a short push-in of the whole layer (for a cut on a hit). There is no fade and no dissolve on purpose.
  function shot(ly, t, t0, t1, kind = 'cut') {
    if (t < t0 - 1e-6 || t >= t1 - 1e-6) { ly.style.display = 'none'; return false; }
    ly.style.display = 'block';
    ly.style.transform = kind === 'land' ? `scale(${lerp(1.06, 1, E.out4(P(t, t0, t0 + .3))).toFixed(4)})` : '';
    return true;
  }
  // the torn sheet that crosses the frame. It covers the whole frame at tc: change the shot at tc.
  // w.set(t, tc) on every frame. dir -1 = right to left. Smooth (it is a camera move, not a paper piece).
  function wipe(parent, o = {}) {
    const { color = brand.fog, seed = 5, dir = -1, z = 40 } = o;
    const W = STAGE ? STAGE.w : 1920, H = STAGE ? STAGE.h : 1080, w = Math.round(W * 1.2);   // wider than the frame, so it covers all of it at tc
    const sh = sheet(parent, { x: 0, y: -80, w, h: H + 160, color, seed, rough: 2, torn: { l: 16, r: 16 }, shadow: [dir * -14, 0, .22], grain: .9, z });
    sh.el.style.visibility = 'hidden';
    return { el: sh.el, set(t, tc, d = .26) { const p = E.io(P(t, tc - d, tc + d)), x = dir < 0 ? lerp(W + 70, -w - 70, p) : lerp(-w - 70, W + 70, p); sh.el.style.transform = `translateX(${x.toFixed(1)}px)`; sh.el.style.visibility = p > 0 && p < 1 ? 'visible' : 'hidden'; } };
  }
  // the camera. table = [[arrive, depart, cx, cy, zoom], ...]: from arrive to depart the camera looks at world point
  // (cx, cy) at that zoom and pushes in 1.2 %. When a row's arrive equals the row before's depart it is a hard cut.
  // When there is time between them the camera flies there (smooth). Returns pose(t) -> [cx, cy, zoom].
  function stops(ST, PUSH = .012) {
    return t => {
      for (let i = 0; i < ST.length; i++) {
        const s = ST[i];
        if (i > 0 && t < s[0] - 1e-6) {
          const a = ST[i - 1], za = a[4] * (1 + (a[5] ?? PUSH)), zb = s[4];
          if (s[0] - a[1] < .02) return [a[2], a[3], za];
          const e = E.io(P(t, a[1], s[0]));
          return [lerp(a[2], s[2], e), lerp(a[3], s[3], e), Math.exp(lerp(Math.log(za), Math.log(zb), e))];
        }
        if (t <= s[1] || i === ST.length - 1) return [s[2], s[3], s[4] * (1 + (s[5] ?? PUSH) * E.io(P(t, s[0], Math.max(s[0] + .01, s[1]))))];
      }
      return [ST[0][2], ST[0][3], ST[0][4]];
    };
  }
  // point the world at a pose: PK.cam(stage.world, t, pose)
  function cam(world, t, pose) {
    const [cx, cy, z] = pose(t), W = STAGE ? STAGE.w : 1920, H = STAGE ? STAGE.h : 1080;
    world.style.transform = `translate(${W / 2}px,${H / 2}px) scale(${z.toFixed(5)}) translate(${(-cx).toFixed(2)}px,${(-cy).toFixed(2)}px)`;
    return [cx, cy, z];
  }

  /* ------------------------------------------------------------------ the stage */
  let STAGE = null;
  // The frame: 1920 x 1080, bone grid paper with a pool of light, as on a page (#desk in vox.css).
  //   frame   the whole picture       world   put shots here (the camera moves it)
  //   lens    things the camera does not move: the source line, the wipe, the grain
  function stage(o = {}) {
    if (STAGE) return STAGE;
    const { parent = document.body, w = 1920, h = 1080, grid = 40, fibre = .34, grain = .07 } = o;
    el('style', '', document.head, `
html,body{margin:0;height:100%;overflow:hidden;background:${brand.ink}}
#frame{position:absolute;left:0;top:0;width:${w}px;height:${h}px;overflow:hidden;background:${brand.bone};transform-origin:0 0;color:${brand.ink};font-family:${brand.text};-webkit-font-smoothing:antialiased}
#frame *{box-sizing:border-box}
#frame .abs{position:absolute}
#frame i{font-style:normal}
#frame .t{font-family:${brand.display};font-weight:800;letter-spacing:-.05em;word-spacing:.06em;line-height:1;color:${brand.ink}}
#frame .gs{font-family:${brand.text}}
#frame .hand{font-family:${brand.hand};font-weight:700;color:${brand.blue};line-height:1}`);
    const frame = el('div', '', parent); frame.id = 'frame';
    const line = tint(brand.stone, .44), mask = 'radial-gradient(92% 92% at 50% 44%,#000 0%,rgba(0,0,0,.62) 55%,rgba(0,0,0,.24) 100%)';
    el('div', 'abs', frame, null, `inset:0;background-image:linear-gradient(${line} 1px,transparent 1px),linear-gradient(90deg,${line} 1px,transparent 1px);background-size:${grid}px ${grid}px;-webkit-mask-image:${mask};mask-image:${mask}`);
    el('div', 'abs', frame, null, `left:50%;top:40%;width:1500px;height:1100px;margin:-550px 0 0 -750px;background:radial-gradient(closest-side,rgba(255,255,255,.7),rgba(255,255,255,0))`);
    if (fibre) el('div', 'abs', frame, null, `inset:0;background-image:url(${tile(11)});mix-blend-mode:multiply;opacity:${fibre}`);
    const world = el('div', 'abs', frame, null, `left:0;top:0;width:${w}px;height:${h}px;transform-origin:0 0`); world.id = 'world';
    const lens = el('div', 'abs', frame, null, `left:0;top:0;width:${w}px;height:${h}px;pointer-events:none;z-index:50`); lens.id = 'lens';
    // the grain is a child of the frame, not of the lens: a blend only reaches what is in its own stacking group
    const gr = grain ? el('div', 'abs', frame, null, `left:-256px;top:-256px;width:${w + 512}px;height:${h + 512}px;background-image:url(${lensTile()});mix-blend-mode:overlay;opacity:${grain};pointer-events:none;z-index:90`) : null;
    const fit = () => { const s = Math.min(innerWidth / w, innerHeight / h); frame.style.transform = Math.abs(s - 1) < 1e-4 ? 'none' : `translate(${((innerWidth - w * s) / 2).toFixed(1)}px,${((innerHeight - h * s) / 2).toFixed(1)}px) scale(${s.toFixed(5)})`; };
    fit(); addEventListener('resize', fit);
    return (STAGE = { frame, world, lens, w, h, gr });
  }
  // the lens grain jumps to a new place 12 times a second (never a slow crawl: paper does not crawl)
  function grainAt(t) { if (!STAGE || !STAGE.gr) return; const k = Math.floor(t * FPS + 1e-6); STAGE.gr.style.transform = `translate(${Math.floor(hash(k) * 256)}px,${Math.floor(hash(k + 77) * 256)}px)`; }

  /* ------------------------------------------------------------------ sound cues */
  // The picture says where its sounds go. PK.cue(t, kind) adds one line to window.CUES; the audio build reads the list.
  // kind: 'drop' (a piece lands), 'tape', 'pen', 'marker', 'wipe'. Paper and pen cues are snapped to the grid.
  const CUES = [];
  function cue(t, kind = 'drop') { CUES.push({ t: +(kind === 'wipe' ? t : q12(t)).toFixed(4), kind }); CUES.sort((a, b) => a.t - b.t); return t; }

  /* ------------------------------------------------------------------ the film: seek(t), and a player for the browser */
  function loadFonts(list) {
    el('style', '', document.head, list.map(([n, url, w]) => `@font-face{font-family:"${n}";src:url("${url}");font-weight:${w};font-display:block}`).join('\n'));
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const each = list.map(([n, , w]) => document.fonts.load(`${String(w).split(' ').pop()} 40px "${n}"`).then(f => { if (!f.length) console.warn('PK: font not loaded: ' + n); }).catch(() => console.warn('PK: font not loaded: ' + n)));
    return Promise.race([Promise.all(each), wait(4000)]);
  }
  // PK.film({ dur, build(stage), draw(t), fonts, stage, hold })
  //   build runs once, after the fonts are in (so text can be measured). It makes every element of the film.
  //   draw(t) sets every element to its state at time t. It must not remember anything between calls.
  // After that (and after every <img> is decoded): window.seek(t) draws the frame for t seconds.
  // window.DUR is the length in seconds. window.READY is true. PK.ready is a promise for the same moment.
  //   page.html          plays in real time and loops (space = pause, left / right = 1 paper frame, click = sound on / off)
  //   page.html?t=2.5    shows that one frame and stays there
  function film(o) {
    const dur = o.dur, hold = o.hold == null ? 1.2 : o.hold, q = new URLSearchParams(location.search);
    // a visitor who has turned motion off gets the last frame, with every piece in its place (space still plays it)
    const calm = !q.has('t') && window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let built = false, T = q.has('t') ? parseFloat(q.get('t')) || 0 : calm ? dur : 0;
    const render = t => { T = clamp(+t || 0, 0, dur); if (built) { o.draw(T); grainAt(T); } return T; };
    window.DUR = dur; window.CUES = CUES; window.READY = false; window.seek = render;
    PK.ready = loadFonts(o.fonts || brand.fonts).then(() => {
      o.build(stage(o.stage));
      // every picture is decoded before the first frame: a photo that pops in half way through a render is a broken frame
      return Promise.all(Array.from(document.images).map(im => (im.decode ? im.decode().catch(() => console.warn('PK: picture not loaded: ' + im.src)) : 0)));
    }).then(() => {
      built = true; render(T); window.READY = true;
      if (!q.has('t')) play(dur, hold, render, () => T, calm);
      return STAGE;
    });
    return PK.ready;
  }
  // the browser player. This is the only place that reads a clock. It only chooses which t to draw.
  function play(dur, hold, render, now, startPaused) {
    let t0 = null, paused = !!startPaused, last = -1, ac = null, noise = null;
    const title = document.title;
    const sound = kind => {
      if (!ac) return;
      const n = ac.currentTime, g = ac.createGain(); g.connect(ac.destination);
      const hiss = (f, q, len, vol) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(); s.buffer = noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(g); g.gain.setValueAtTime(.0001, n); g.gain.exponentialRampToValueAtTime(vol, n + len * .25); g.gain.exponentialRampToValueAtTime(.0001, n + len); s.start(n, hash(Math.round(n * 100)) * .5, len + .05); };
      if (kind === 'drop' || kind === 'tape') { const osc = ac.createOscillator(), low = kind === 'drop'; osc.frequency.setValueAtTime(low ? 150 : 420, n); osc.frequency.exponentialRampToValueAtTime(low ? 46 : 180, n + .09); osc.connect(g); g.gain.setValueAtTime(low ? .22 : .07, n); g.gain.exponentialRampToValueAtTime(.0001, n + (low ? .14 : .05)); osc.start(n); osc.stop(n + .16); }
      else hiss(kind === 'pen' ? 2600 : kind === 'marker' ? 950 : 600, kind === 'wipe' ? .6 : 1.2, kind === 'pen' ? .2 : kind === 'marker' ? .32 : .5, kind === 'wipe' ? .1 : .06);
    };
    const tick = ms => {
      if (!paused) {
        if (t0 === null) t0 = ms - now() * 1000;
        let t = (ms - t0) / 1000;
        if (t > dur + hold) { t0 = ms; t = 0; last = -1; }
        const tt = Math.min(t, dur);
        CUES.forEach(c => { if (c.t > last && c.t <= tt) { try { sound(c.kind); } catch (e) { /* no sound, the picture goes on */ } } });
        last = tt; render(tt);
      }
      requestAnimationFrame(tick);
    };
    addEventListener('keydown', e => {
      if (e.key === ' ') { paused = !paused; t0 = null; if (!paused && now() >= dur) render(0); e.preventDefault(); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { paused = true; t0 = null; last = render(q12(now()) + (e.key === 'ArrowRight' ? 1 : -1) / FPS); e.preventDefault(); }
      else return;
      document.title = paused ? `${title} | ${now().toFixed(3)} s` : title;
    });
    // stand-in sounds, made here (no sound files): a thud for a landing, a scratch for the pen. They show where the
    // sounds fall, not how the real ones should sound. The browser allows sound only after a click.
    addEventListener('click', () => {
      try {
        if (ac) { ac.close(); ac = null; return; }
        ac = new (window.AudioContext || window.webkitAudioContext)();
        noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0), r = rng(7); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
      } catch (e) { ac = null; }
    });
    requestAnimationFrame(tick);
  }

  const PK = { brand, tint, FPS, clamp, lerp, P, E, rng, hash, el, step, q12, Ps, backOut, land, tile, poly, outline, cutout, sheet, tape, boil, float, slap, on, svg, path, pen, ringD, squigD, tickD, ring, underline, tick, arrow, note, marker, markWord, label, source, layer, shot, wipe, stops, cam, stage, cue, film, ready: null };
  return PK;
})();
window.PK = PK;
