// ---------- math ----------
const DUR = TL.duration;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, p) => a + (b - a) * p;
const P = (t, a, b) => clamp((t - a) / (b - a));
// cubic-bezier(.65,0,.35,1) style curves
const E = {
  io: x => (x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  io5: x => (x < .5 ? 16 * x ** 5 : 1 - Math.pow(-2 * x + 2, 5) / 2),
  out: x => 1 - Math.pow(1 - x, 3),
  out4: x => 1 - Math.pow(1 - x, 4),
  expo: x => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x)),
  in: x => x * x * x,
  inq: x => x * x,
  soft: x => { const c1 = 1.1, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
};
function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function $(tag, cls, parent, html, css) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (css) e.style.cssText = css; if (parent) parent.appendChild(e); return e; }
const fmt = n => Math.round(n).toLocaleString('en-US');
// clean entrance: opacity + small rise + blur settle (no overshoot)
function maskSet(el) { const r = el._r ?? 1, l = el._l ?? 0; el.style.opacity = 1; el.style.filter = 'none'; el.style.transform = ''; el.querySelectorAll('.mk>span').forEach((c, i) => { c.style.transform = `translateY(${((1 - r) - l) * 108}%)`; }); }
function rise(el, p, opts = {}) { if (el.dataset && el.dataset.mask) { el._r = E.io5(clamp(p)); el._l = 0; maskSet(el); return; } return rise0(el, p, opts); }
function rise0(el, p, { y = 26, blur = 10, x = 0, s = 1 } = {}) {
  const e = E.out4(clamp(p));
  el.style.opacity = clamp(p * 1.4);
  el.style.transform = `translate(${(1 - e) * x}px,${(1 - e) * y}px) scale(${lerp(s, 1, e)})`;
  el.style.filter = p < 1 ? `blur(${(1 - e) * blur}px)` : 'none';
}
// clean exit: fade + drift + blur
function leave(el, p, opts = {}) { if (el.dataset && el.dataset.mask) { if (p > 0) { el._l = E.io5(clamp(p)); maskSet(el); } return; } return leave0(el, p, opts); }
function leave0(el, p, { y = -26, blur = 10, x = 0 } = {}) {
  if (p <= 0) return;
  const e = E.in(clamp(p));
  el.style.opacity = parseFloat(el.style.opacity || 1) * (1 - e);
  el.style.transform = (el.style.transform || '') + ` translate(${e * x}px,${e * y}px)`;
  el.style.filter = `blur(${e * blur}px)`;
}

// ---------- timeline ----------
const LINES = TL.lines;
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
function L(prefix, sec, nth = 0) { const m = LINES.filter(l => norm(l.text).startsWith(norm(prefix)) && (!sec || l.section === sec)); if (!m[nth]) throw new Error('line? ' + prefix); return m[nth]; }
function W(line, word, nth = 0) {
  for (const exact of [true, false]) { let k = 0; for (const w of line.words) { const a = norm(w.w), b = norm(word); if (exact ? a === b : a.startsWith(b)) { if (k === nth) return w.t; k++; } } }
  throw new Error('word? ' + word + ' / ' + line.text);
}

// ---------- audio ----------
const BEATS = AU.beats;
function lastBeat(t) { let lo = 0, hi = BEATS.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (BEATS[m] <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; }
function beatPulse(t, k = 7) { const i = lastBeat(t); return i < 0 ? 0 : Math.exp(-(t - BEATS[i]) * k); }
function snap(t, w = .22) { let b = null, d = 1e9; const i = lastBeat(t + w); for (let k = i - 2; k <= i + 1; k++) { if (k < 0 || k >= BEATS.length) continue; const dd = Math.abs(BEATS[k] - t); if (dd < d) { d = dd; b = BEATS[k]; } } return d <= w ? b : t; }
function rmsAt(t) { return AU.rms[clamp(Math.floor(t * 30), 0, AU.rms.length - 1)] || 0; }
function bandsAt(t) { return AU.bands[clamp(Math.floor(t * 30), 0, AU.bands.length - 1)] || []; }

// ---------- scenes ----------
const WORLD = document.getElementById('world');
const SC = [];
function S(t0, t1, build) { SC.push({ t0, t1, build }); }
function initScenes() { SC.forEach(s => { s.root = $('div', 'scene', WORLD); try { s.update = s.build(s.root, s) || (() => {}); } catch (e) { console.error('scene build ' + s.t0 + ': ' + e.message); s.update = () => {}; } }); }
function renderScenes(t) {
  for (const s of SC) {
    if (t < s.t0 - .2 || t >= s.t1 + .22) { s.root.style.display = 'none'; continue; }
    s.root.style.display = 'block'; try { s.update(t, s); } catch (e) { if (!s._err) { s._err = 1; console.error('scene ' + s.t0 + ': ' + e.message); } }
  }
}
// slow camera drift on the whole world
function renderCamera(t) { const f = emphFx(t); WORLD.style.transform = `scale(${1 + Math.sin(t * .23) * .004 + .004 + f.sc}) translate(${Math.sin(t * .17) * 3 + f.sx}px,${Math.cos(t * .13) * 2 + f.sy}px)`; if (FLASH) FLASH.style.opacity = f.fl; }

// ---------- captions ----------
const CAP = document.getElementById('cap');
const CAPS = [];
// spoken number phrases -> caption display tokens, for lines without a `cap` list (longest sequences first). Add your
// film's own numbers here, or better, give every line a `cap` list (display.py) so this table is never needed.
const PHR = [
  [['three', 'and', 'a', 'half', 'thousand'], '3,500'], [['fifty', 'thousand'], '50,000'], [['three', 'thousand'], '3,000'],
  [['ninety', 'days'], '90 days'], [['two', 'weeks'], '2 weeks'], [['three', 'minutes'], '3 minutes'], [['two', 'hours'], '2 hours'],
  [['nine', 'am'], '9 a.m'], [['six', 'am'], '6 a.m'], [['p', 'and', 'l'], 'P&L'], [['nda'], 'NDA'],
  [['ninety'], '90'], [['thirty'], '30'], [['ten'], '10'], [['eight'], '8'], [['six'], '6'],
];
function capTokens(words) {
  const out = []; let i = 0;
  while (i < words.length) {
    let hit = null;
    for (const [seq, d] of PHR) { if (i + seq.length > words.length) continue; if (seq.every((s, k) => norm(words[i + k].w) === s)) { hit = [seq.length, d]; break; } }
    if (hit) { const last = words[i + hit[0] - 1].w; out.push({ d: hit[1] + ((last.match(/[.,!?:;]+$/) || [''])[0]), t: words[i].t, n: true }); i += hit[0]; }
    else { out.push({ d: words[i].w, t: words[i].t, n: false }); i++; }
  }
  return out;
}
const EMPHL = (TL.emph || []);
function initCaptions(filter) {
  const lines = LINES.filter(filter);
  lines.forEach(l => {
    const base = l.cap ? l.cap.map(k => ({ d: k.d, t: k.t, n: /\d|\$|%/.test(k.d) })) : capTokens(l.words);
    // long narration lines become two pills, split at a sentence/comma break
    // (caption audit, captions-split-orphan-pills: only lines over 75 chars split, and never into a lone first word or phrase:
    //  each pill keeps at least 25% of the line (r2 captions-e3-dangling-split: 30% split e3 after a bare '5'); with no such punctuation, the word gap nearest the middle, preferring
    //  a break before for/and/which/while/with)
    let chunks = [base];
    const len = base.reduce((a, k) => a + k.d.length + 1, 0);
    if (l.speaker === 'narr' && len > 75) {
      let best = -1, bd = 1e9, acc = 0;
      base.forEach((k, i) => { acc += k.d.length + 1; if (i < base.length - 2 && /[.,:;]$/.test(k.d) && acc >= .25 * len && len - acc >= .25 * len) { const d = Math.abs(acc - len / 2); if (d < bd) { bd = d; best = i; } } });
      if (best < 0) { acc = 0; base.forEach((k, i) => { acc += k.d.length + 1; if (i < base.length - 2) { const d = Math.abs(acc - len / 2) - (/^(for|and|which|while|with)$/i.test(base[i + 1].d) ? 8 : 0); if (d < bd) { bd = d; best = i; } } }); }
      if (best >= 0) chunks = [base.slice(0, best + 1), base.slice(best + 1)];
    }
    chunks.forEach((ch, ci) => {
      const el = $('div', 'l', CAP); const bx = $('span', 'bx', el);
      if (l.speaker === 'rap') el.classList.add('rap');
      const toks = ch.map(k => { k.el = $('span', 'w' + (k.n ? ' n' : ''), bx, k.d); k.lvl = 0; return k; });
      EMPHL.forEach(e => e.cap.forEach(c => {
        if (c.line !== l.id) return; let best = null, bd = 9; toks.forEach(k => { if (k.d === c.d && Math.abs(k.t - c.t) < bd) { bd = Math.abs(k.t - c.t); best = k; } });
        if (!(best && bd < 1.5)) return;
        best.lvl = Math.max(best.lvl, c.lvl); best.el.classList.add('e' + c.lvl);
        // (caption audit, captions-number-pop-early / emphasis-caption-pop-not-on-slam) the pop lands on the slam (odometer
        // lock, hit, flash) when the slam falls inside the word (or, for a number, within 2.2 s after its first word),
        // never inside a drop, where the pill is hidden. The word itself still lights when it is spoken.
        const inDrop = SECS_E.some(s => (s.id === 'drop' || s.id === 'drop2') && e.slam >= s.start - .1 && e.slam < s.end);
        if (!inDrop && e.slam >= best.t - .05 && (e.slam <= e.t1 + .05 || (best.n && e.slam < best.t + 2.2))) best.pt = e.slam;
      }));
      const l3 = toks.filter(k => k.lvl >= 3);
      const start = ci === 0 ? l.start : toks[0].t, end = ci === chunks.length - 1 ? l.end : toks[toks.length - 1].t + .35;
      CAPS.push({ l, el, bx, toks, start, end, hold: l3.length ? Math.max(...l3.map(k => k.pt || k.t)) + .55 : 0 });
    });
  });
  CAPS.sort((a, b) => a.start - b.start);
  CAPS.forEach((c, i) => {
    c.show = c.start - .12;
    if (i > 0) { const p = CAPS[i - 1], lastT = p.toks[p.toks.length - 1].t; c.show = Math.max(c.show, Math.min(lastT + .35, c.start + .22), p.hold ? Math.min(p.hold, c.start + .45) : 0); }
  });
  // no pill over the meeting clips or the beat drops
  TL.clips.forEach(cl => { const sm = SECS_E.find(s => s.id === 'clip:' + cl.id); const a0 = sm ? sm.start - .12 : cl.start - .4; CAPHIDE_E.push([a0 + .12, cl.end + .1]); });
  // r2 captions-e6-ghost-then-seethrough: a hard cut at the drops (a fading pill turned see-through over the blue flood)
  SECS_E.filter(s => s.id === 'drop' || s.id === 'drop2').forEach(s => CAPCUT.push([s.start - .08, s.end]));
}
const SECS_E = TL.sections, CAPHIDE_E = [];
// hard caption cut, no fade: for a white pill over a full-colour flood, where a fading pill turns see-through
const CAPCUT = [];
function capCut(a, b) { CAPCUT.push([a, b]); }
// accent pop peaks (caption audit: 1.24/1.15 overlapped the neighbours). r2 captions-accent-static-gaps: no static margins (they
// double-spaced every punchline pill and off-centred pills ending on an accent); each token's width is measured once, after
// the fonts are in (renderAt first runs after document.fonts.ready), and the pop pushes its neighbours apart with transforms
const CAP_PK3 = .12, CAP_PK2 = .08;
let CAPM = false;
function capMargins() {
  CAPM = true;
  CAPS.forEach(c => c.toks.forEach(k => { k.w = k.el.offsetWidth; }));
}
function renderCaptions(t) {
  if (!CAPM) capMargins();
  let cur = -1; CAPS.forEach((c, i) => { if (c.show <= t) cur = i; });
  let hide = 0; (typeof CAPHIDE !== 'undefined' ? CAPHIDE : []).concat(CAPHIDE_E).forEach(([a, b]) => { hide = Math.max(hide, Math.min(P(t, a - .15, a), 1 - P(t, b, b + .15))); });
  CAPCUT.forEach(([a, b]) => { if (t >= a && t < b) hide = 1; });
  CAPS.forEach((c, i) => {
    if (i !== cur) { c.el.style.opacity = 0; return; }
    const endT = Math.max(c.end, c.hold);
    let o = 1 - E.in(P(t, endT + .9, endT + 1.2));
    o *= 1 - hide;
    c.el.style.opacity = o;
    let pulse = 0;
    c.toks.forEach((k, j) => {
      const nxt = c.toks[j + 1], nx = nxt ? nxt.t : k.t + .4;
      const p = P(t, k.t - .08, k.t + .06);
      if (k.lvl >= 2) {
        // (caption audit) an accent word waits in the pill like its neighbours (ghost .36, ink colour) instead of leaving a
        // blank hole, lights in the accent colour on its word, and pops at tp (the slam for a number). The pop ramps in over
        // 2 frames and settles in ~.15 s; the transform pass below moves its neighbours out of its way, so it never touches them.
        const pre = t < k.t - .05; k.el.style.opacity = pre ? .36 + .64 * E.out(p) : 1; k.el.style.color = pre ? 'rgba(20,20,23,.94)' : '';
        const d = t - (k.pt || k.t), A = k.lvl >= 3 ? CAP_PK3 : CAP_PK2;
        const sc = d >= 0 ? 1 + A * (d < .06 ? d / .06 : Math.exp(-6 * (d - .06))) : 1; k.sc = sc;
        if (k.lvl >= 3 && d >= 0) pulse = Math.max(pulse, Math.exp(-8 * d));
      } else k.el.style.opacity = .36 + .64 * E.out(p);
      // underline hand-over on the next word's onset: never two words underlined at once; a level-3 word's line is 8 px for .25 s after its pop
      const until = nx, on = t >= k.t && t < until;
      const thick = k.lvl >= 3 && t >= (k.pt || k.t) && t < (k.pt || k.t) + .25 ? 8 : 4;
      k.el.style.boxShadow = on ? `inset 0 -${thick}px 0 var(--acc)` : 'none';
    });
    // the pop pushes its neighbours apart by exactly its own growth (transform only: no reflow, the pill never re-centres;
    // every pill is one line: if one ever wraps, push only the tokens with the same offsetTop)
    const g = c.toks.map(k => (k.lvl >= 2 ? ((k.sc || 1) - 1) * k.w / 2 : 0)); let left = 0; const tot = g.reduce((a, b) => a + b, 0);
    c.toks.forEach((k, j) => { const dx = left - (tot - left - g[j]); left += g[j]; const sc = k.lvl >= 2 ? (k.sc || 1) : 1; k.el.style.transform = dx || sc !== 1 ? `translateX(${dx.toFixed(2)}px) scale(${sc})` : ''; });
    c.bx.style.transform = `translateY(${(1 - E.out4(P(t, c.show, c.show + .22))) * 14}px) scale(${1 + .035 * pulse})`;
  });
}
// ---------- punchline hits on the whole picture ----------
const FLASH = document.getElementById('flash');
function emphFx(t) {
  let sc = 0, fl = 0, sx = 0, sy = 0;
  EMPHL.forEach(e => {
    const d = t - e.slam; if (d < -.05 || d > 1.2) return;
    const k = Math.exp(-7 * Math.max(0, d));
    if (e.vis.includes('punch')) sc = Math.max(sc, (e.big ? .045 : .03) * k);
    // 'flashsoft' (.18): a payoff that is a colour lock (the .42 flash bleached the accent colour for ~.15 s)
    if (e.vis.includes('flash') || e.vis.includes('flashsoft')) fl = Math.max(fl, (e.vis.includes('flashsoft') ? .18 : .42) * Math.exp(-9 * Math.max(0, d)) * (d >= 0 ? 1 : 0));
    if (e.vis.includes('shake') && d >= 0) { const a = 7 * Math.exp(-6 * d); sx += a * Math.sin(d * 70); sy += a * .6 * Math.cos(d * 55); }
  });
  return { sc, fl, sx, sy };
}
// ---------- grain ----------
const grain = document.getElementById('grain'), gx = grain.getContext('2d'); const GR = [];
(function () { const r = rng(9); for (let k = 0; k < 6; k++) { const id = gx.createImageData(960, 540); for (let i = 0; i < id.data.length; i += 4) { const v = r() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } GR.push(id); } })();

function renderAt(t) {
  renderCamera(t);
  renderScenes(t);
  renderCaptions(t);
  gx.putImageData(GR[Math.floor(t * 30) % GR.length], 0, 0);
}
window.renderAt = renderAt;
