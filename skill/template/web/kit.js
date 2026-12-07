// ===================== film kit =====================
// Everything here is deterministic: a pure function of film time t.

// ---------- timeline lookups ----------
const LBYID = Object.fromEntries(TL.lines.map(l => [l.id, l]));
const LID = id => { const l = LBYID[id]; if (!l) throw new Error('no line ' + id); return l; };
// time of a sung/spoken word inside line `id`. word = string (prefix match on the lyric spelling, e.g. 'eight', 'quote') or index
function WT(id, word, nth = 0) {
  const l = LID(id);
  if (typeof word === 'number') return l.words[Math.min(word, l.words.length - 1)].t;
  for (const exact of [true, false]) { let k = 0; for (const w of l.words) { const a = norm(w.w), b = norm(word); if (exact ? a === b : a.startsWith(b)) { if (k === nth) return w.t; k++; } } }
  throw new Error('word? ' + word + ' in ' + id);
}
const SECS = TL.sections;
const sec = id => { const m = SECS.filter(s => s.id === id); if (!m.length) throw new Error('no section ' + id); return { start: m[0].start, end: m[m.length - 1].end }; };
const CLIPBY = Object.fromEntries(TL.clips.map(c => [c.id, c]));
// a clip scene's window exactly as film_clips.js draws it: {start, end}. Rap build: from the clip bed section
// 'clip:<id>' - .12. Narrated build (build_narration.py): clips sit inside narration sections and there is NO
// 'clip:<id>' section, so sec('clip:<id>') throws there; this falls back to clip.start - .4. Use it for every hand-off.
const clipWin = id => { const c = CLIPBY[id]; if (!c) throw new Error('no clip ' + id); const s = SECS.find(x => x.id === 'clip:' + id); return { start: s ? s.start - .12 : c.start - .4, end: c.end + .22 }; };

// film time -> component local time. keys [[tFilm, lt], ...], linear between keys, slope 1 outside
function tm(t, k) {
  if (t <= k[0][0]) return k[0][1] + (t - k[0][0]);
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) { const a = k[i - 1], b = k[i]; return a[1] + (b[1] - a[1]) * (t - a[0]) / Math.max(1e-6, b[0] - a[0]); }
  const z = k[k.length - 1]; return z[1] + (t - z[0]);
}
// eased keyframe interpolation of arrays: keys [[t, v0, v1, ...]]
function kf(t, keys, ease = E.io) {
  if (t <= keys[0][0]) return keys[0].slice(1);
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const a = keys[i - 1], b = keys[i]; const p = ease(P(t, a[0], b[0])); return a.slice(1).map((v, j) => lerp(v, b[j + 1], p)); }
  return keys[keys.length - 1].slice(1);
}

// ---------- mounting a software UI and flying a camera over it ----------
const CAM_CY = 505; // screen y the camera centres on (captions live below ~935)
function mountUI(root, fn, opts, W, H) {
  const stage = $('div', 'abs', root, null, 'left:0;top:0;width:1920px;height:1080px;perspective:2600px;perspective-origin:50% 45%');
  const wrap = $('div', 'abs', stage, null, `left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0`);
  const comp = window[fn](wrap, Object.assign({ w: W, h: H }, opts || {}));
  return { stage, wrap, comp, W, H, fit: Math.min(1840 / W, 1000 / H) };
}
// keys: [[t, cx, cy, zoom, rotX=0, rotY=0]]  (cx,cy in the UI's own px; zoom 1 = whole UI fits the screen)
function camUI(m, t, keys, ease = E.io) {
  const k = keys.map(r => [r[0], r[1], r[2], r[3], r[4] || 0, r[5] || 0]);
  const [cx, cy, z, rx, ry] = kf(t, k, ease);
  m.wrap.style.transform = `translate(960px,${CAM_CY}px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${m.fit * z}) translate(${-cx}px,${-cy}px)`;
}
const centre = m => [m.W / 2, m.H / 2];

// ---------- shot transitions (apply to a wrapper element each frame) ----------
// kinds in:  'cut' 'fade' 'zoom' 'punch' 'whip-l' 'whip-r' 'rise' 'drop' 'swing' 'iris'
// kinds out: 'cut' 'fade' 'zoom-thru' 'shrink' 'whip-l' 'whip-r' 'up' 'down' 'swing'
function trans(el, t, t0, t1, ik = 'zoom', ok = 'zoom-thru', di = .45, dout = .35) {
  const pi = E.out4(P(t, t0, t0 + di)), po = E.in(P(t, t1 - dout, t1));
  let tf = '', op = 1, bl = 0, clip = '';
  switch (ik) {
    case 'fade': op *= pi; break;
    case 'zoom': tf += ` scale(${lerp(.8, 1, pi)})`; op *= clamp(pi * 1.6); bl += (1 - pi) * 14; break;
    case 'punch': tf += ` scale(${lerp(1.4, 1, pi)})`; op *= clamp(pi * 1.6); bl += (1 - pi) * 18; break;
    case 'whip-l': tf += ` translateX(${(1 - pi) * 2200}px)`; bl += (1 - pi) * 26; break;
    case 'whip-r': tf += ` translateX(${-(1 - pi) * 2200}px)`; bl += (1 - pi) * 26; break;
    case 'rise': tf += ` translateY(${(1 - pi) * 1150}px) rotateX(${-(1 - pi) * 24}deg)`; break;
    case 'drop': tf += ` translateY(${-(1 - pi) * 1150}px)`; break;
    case 'swing': tf += ` rotateY(${(1 - pi) * -70}deg) translateZ(${-(1 - pi) * 600}px)`; op *= clamp(pi * 2); break;
    case 'iris': clip = `circle(${pi * 120}% at 50% 50%)`; break;
  }
  switch (ok) {
    case 'fade': op *= 1 - po; break;
    case 'zoom-thru': tf += ` scale(${1 + po * .9})`; op *= 1 - E.in(po); bl += po * 16; break;
    case 'shrink': tf += ` scale(${1 - po * .35})`; op *= 1 - po; bl += po * 8; break;
    case 'whip-l': tf += ` translateX(${-po * 2200}px)`; bl += po * 26; break;
    case 'whip-r': tf += ` translateX(${po * 2200}px)`; bl += po * 26; break;
    case 'up': tf += ` translateY(${-po * 1150}px)`; break;
    case 'down': tf += ` translateY(${po * 1150}px)`; break;
    case 'swing': tf += ` rotateY(${po * 70}deg) translateZ(${-po * 600}px)`; op *= 1 - clamp(po * 1.5); break;
  }
  el.style.transform = tf; el.style.opacity = op; el.style.filter = bl > .3 ? `blur(${bl}px)` : 'none'; el.style.clipPath = clip;
  el.style.visibility = op <= .001 ? 'hidden' : 'visible';
}
// a full-screen layer with 3D perspective, used as the thing `trans` animates
function layer(root, css = '') { const s = $('div', 'abs', root, null, 'left:0;top:0;width:1920px;height:1080px;perspective:2600px'); return $('div', 'abs', s, null, 'left:0;top:0;width:1920px;height:1080px;transform-origin:50% 50%;' + css); }

// ---------- building blocks ----------
// an official product logo you put in web/assets/logos/<name>.svg (the skill ships none: add the real SVG, never a redraw)
const LG = (name, h = 40, css = '') => name ? `<img src="assets/logos/${name}.svg" style="height:${h}px;width:auto;vertical-align:middle;${css}">` : '';
// the client's own logo from FILM_CONFIG.client ({ name, logo, aspect }); with no logo set, the name as text
const CLIENTLOGO = (h = 60, css = '') => { const c = (window.FILM_CONFIG || {}).client || {}; return c.logo ? `<img src="${c.logo}" style="height:${h}px;width:auto;vertical-align:middle;${css}">` : `<span style="font:700 ${Math.round(h * .8)}px/${h}px IT,sans-serif;vertical-align:middle;${css}">${c.name || ''}</span>`; };
function photo(root, src, x, y, w, h, css = '') { const d = $('div', 'ph', root, `<img src="assets/img/${src}">`, `left:${x}px;top:${y}px;width:${w}px;height:${h}px;${css}`); return d; }
// big display text; returns el. Pair with rise()/leave() or maskText()
function big(root, html, x, y, size, css = '') { return $('div', 'abs t', root, html, `left:${x}px;top:${y}px;font-size:${size}px;white-space:nowrap;${css}`); }
// letters that slide up out of a mask; returns {el, set(pIn, pOut)}
function maskText(root, text, x, y, size, css = '', align = 'left') {
  const el = $('div', 'abs t', root, '', `left:${x}px;top:${y}px;font-size:${size}px;white-space:nowrap;text-align:${align};${css}`);
  const ls = [...text].map(c => { const w = $('span', '', el, '', 'display:inline-block;overflow:hidden;vertical-align:top;padding-bottom:.12em'); return $('span', '', w, c === ' ' ? '&nbsp;' : c, 'display:inline-block'); });
  return { el, set(pi, po = 0) { ls.forEach((s, i) => { const a = E.io5(clamp(pi * (1 + ls.length * .04) - i * .04)); const b = E.io5(clamp(po * (1 + ls.length * .02) - i * .02)); s.style.transform = `translateY(${((1 - a) + b) * 118}%)`; }); } };
}
// count a number: el.textContent = f(value)
function countTo(el, t, t0, t1, a, b, f = fmt) { el.textContent = f(lerp(a, b, E.out4(P(t, t0, t1)))); }
// beat-synced bump 1..1+amt
const bump = (t, amt = .03, k = 9) => 1 + beatPulse(t, k) * amt;
// hide the global caption between t0 and t1 (use when the same words are huge on screen)
const CAPHIDE = []; function capHide(t0, t1) { CAPHIDE.push([t0, t1]); }

// ---------- image sequences (real meeting footage) ----------
window.PENDING = [];
window.WAIT = async () => { const p = window.PENDING.splice(0); await Promise.all(p.map(i => i.decode().catch(() => { }))); };
function seqImg(parent, css) { const i = $('img', '', parent, null, css); i._src = ''; return i; }
function setSeq(img, dir, frame, n) { const f = clamp(Math.floor(frame), 0, n - 1) + 1; const s = `assets/clips/${dir}/f${String(f).padStart(4, '0')}.jpg`; if (img._src !== s) { img._src = s; img.src = s; window.PENDING.push(img); } }
