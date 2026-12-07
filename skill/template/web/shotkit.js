// shotkit.js · proven shot helpers lifted verbatim from the scene files of approved films.
// Global functions. index.html loads this file right after kit.js (core), so every scene file can use them.
// Scene files may shadow any of these with their own local versions INSIDE their IIFE
//   if (!FILM || FILM === 'x') { (() => { const scrim = ...; function uiShot() {...} })(); }
// Never at the top level of a scene file, and never as a `function` declaration directly inside the if-block:
//   · a top-level const/let with one of these names is a SyntaxError that drops the whole file (render.py prints it);
//   · a block-level `function uiShot` overwrites the global one for every file loaded after it (sloppy-mode
//     Annex B), so a later scene would run another builder's variant.
//
//   uiShot(t0, t1, 'UI_Name', opts, W, H, cfg)   the generic software-UI shot (mount + scrim + tm + camUI + bump)
//        cfg = { inK, outK, di = .45, dout = .35,           transition kinds/durations for trans()
//                map: [[tFilm, lt], ...],                   film time -> component local time (tm)
//                cam: [[t, cx, cy, zoom, rotX, rotY], ...], camera keys in the UI's own px (camUI)
//                ease = E.io,
//                build(m, ly) -> (t, lt) => {}            optional overlay (rings, stamps) drawn on top }
//   inUI(m, html, css)        an element placed in a mounted UI's own pixel space (moves with the camera)
//   scrim(ly, top = 880)      paper gradient under the caption band so dense UI rows never sit under the pill
//   pulseRing(el, t, at, col) a ring that expands + fades once at time `at` (point at the thing being sung)
//   typeOn(el, text, p)       type text on, p 0..1 (only rewrites the DOM when the visible slice changes)
//   patchText(root, [[a, b]]) replace text inside a mounted component (make its data say what the lyric says)
//   noDemo(m)                 hide any '.demo' chips inside a mounted UI
//   mountCustom(root, W, H)   a hand-built "software window" with the same camera model as mountUI/camUI
//   camWrap(root, css)        full-screen wrapper for a screen-space camera
//   camS(el, t, keys, ease)   screen-space camera: keys [[t, cx, cy, zoom, rotX, rotY]] (cx, cy = screen point centred)
//   slam(el, t, tw, {from = 1.7, d = .22, blur = 18, pre = .08})   big scale + blur settle landing on word time tw
//   wordsIn(root, words, x, y, size, css) -> {el, ws}  per-word masked spans on one line; drive each with setW
//   setW(span, pIn, pOut)     slide one masked word in/out
//   bez(c, u) / bezD(c)       cubic bezier point / SVG path for c = [[x,y] x4] (travelling dots, connectors)

function uiShot(t0, t1, fn, opts, W, H, cfg) {
  S(t0, t1, (root) => {
    const ly = layer(root);
    const m = mountUI(ly, fn, opts, W, H);
    scrim(ly);
    const ex = cfg.build ? cfg.build(m, ly) : null;
    return t => {
      trans(ly, t, t0, t1, cfg.inK, cfg.outK, cfg.di ?? .45, cfg.dout ?? .35);
      if (ly.style.visibility === 'hidden') return;
      const lt = tm(t, cfg.map);
      m.comp.update(lt);
      camUI(m, t, cfg.cam, cfg.ease || E.io);
      m.stage.style.transform = `scale(${bump(t, .008)})`;
      if (ex) ex(t, lt);
    };
  });
}
function inUI(m, html, css) { return $('div', 'abs', m.wrap, html, 'z-index:60;' + css); }
function scrim(ly, top = 880) { return $('div', 'abs', ly, null, `left:0;top:${top}px;width:1920px;height:${1080 - top}px;pointer-events:none;z-index:4;background:linear-gradient(180deg,rgba(238,234,227,0) 0%,rgba(238,234,227,.94) 42%,rgba(236,231,223,.98) 100%)`); }
function pulseRing(el, t, at, col = ACC) { const k = P(t, at, at + .7); el.style.opacity = k > 0 && k < 1 ? (1 - k) : 0; el.style.transform = `scale(${1 + E.out(k) * .5})`; el.style.borderColor = col; }
function typeOn(el, txt, p) { const n = Math.round(txt.length * clamp(p)); const s = txt.slice(0, n); if (el._t !== s) { el._t = s; el.textContent = s; } }
function patchText(root, map) {
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const ns = [];
  while (tw.nextNode()) ns.push(tw.currentNode);
  ns.forEach(n => { let s = n.nodeValue; for (const [a, b] of map) if (s.includes(a)) s = s.split(a).join(b); if (s !== n.nodeValue) n.nodeValue = s; });
}
function noDemo(m) { m.wrap.querySelectorAll('.demo').forEach(e => { e.style.display = 'none'; }); }
function mountCustom(root, W, H) {
  const stage = $('div', 'abs', root, null, 'left:0;top:0;width:1920px;height:1080px;perspective:2600px;perspective-origin:50% 45%');
  const wrap = $('div', 'abs', stage, null, `left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0`);
  return { stage, wrap, W, H, fit: Math.min(1840 / W, 1000 / H) };
}
function camWrap(root, css = '') { return $('div', 'abs', root, null, 'left:0;top:0;width:1920px;height:1080px;transform-origin:0 0;' + css); }
function camS(el, t, keys, ease = E.io) {
  const k = keys.map(r => [r[0], r[1], r[2], r[3], r[4] || 0, r[5] || 0]);
  const [cx, cy, z, rx, ry] = kf(t, k, ease);
  el.style.transform = `translate(960px,540px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${z}) translate(${-cx}px,${-cy}px)`;
}
function slam(el, t, tw, { from = 1.7, d = .22, blur = 18, pre = .08 } = {}) {
  const p = P(t, tw - pre, tw - pre + d), e = E.out4(p);
  el.style.opacity = clamp(p * 3);
  el.style.transform = `scale(${lerp(from, 1, e)})`;
  el.style.filter = p < 1 ? `blur(${(1 - e) * blur}px)` : 'none';
}
function bez(c, u) { const v = 1 - u; return [0, 1].map(k => v * v * v * c[0][k] + 3 * v * v * u * c[1][k] + 3 * v * u * u * c[2][k] + u * u * u * c[3][k]); }
function bezD(c) { return `M${c[0][0]} ${c[0][1]} C${c[1][0]} ${c[1][1]},${c[2][0]} ${c[2][1]},${c[3][0]} ${c[3][1]}`; }
function wordsIn(root, words, x, y, size, css = '') {
  const el = $('div', 'abs t', root, '', `left:${x}px;top:${y}px;font-size:${size}px;white-space:nowrap;${css}`);
  const ws = words.map(w => { const m = $('span', '', el, '', 'display:inline-block;overflow:hidden;vertical-align:top;padding-bottom:.14em;margin-right:.22em'); return $('span', '', m, w, 'display:inline-block'); });
  return { el, ws };
}
function setW(s, pi, po = 0) { s.style.transform = `translateY(${((1 - E.io5(clamp(pi))) + E.io5(clamp(po))) * 118}%)`; }
