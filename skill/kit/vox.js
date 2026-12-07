/* Vox paper kit: the paper cutter and the motion. Defines window.Vox.
   Load it with <script defer> after vox.css and before vox-scenes.js. No library, no build step. Works from file://.

   The moment this file runs it adds class "anim" to <html> when motion is allowed. Every hidden or start state in the CSS
   sits under html.anim, so without this script, or with motion turned off, every piece shows in its final place.

   Then, when the page has loaded, Vox.init() runs by itself:
     1. lays out the rails: copies the cards of each .rail__track so the loop has no seam.
     2. cuts the paper: every [data-cut] piece gets its scissor edge (--cut), torn pieces get their tear.
     3. numbers the lines that print one after the other (--n).
     4. lifts the loader (if the page has one), then adds "is-in" to <html>: the page is in.
     5. adds .is-seen to every .rv piece when it comes on screen.
     6. starts what the page asks for through its markup: .swap (the word that changes), .rail__track (moving rails),
        [data-slap], [data-count], [data-drop] and [data-lift].

   Checking aids, for the builder:
     ?still       show the final state, no motion (any host)
     ?raf=timer   localhost and file:// only. Frames come from a timer, and scroll-in is checked by a timer too,
                  so the page can be checked in a window that is not painting (a hidden tab, a background preview). */
(() => {
  'use strict';

  const D = document, H = D.documentElement;
  const $ = (s, r = D) => r.querySelector(s);
  const $$ = (s, r = D) => Array.from(r.querySelectorAll(s));
  const LOCAL = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const TIMER = LOCAL && /[?&]raf=timer/.test(location.search);
  if (TIMER) window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 16);

  const STILL = /[?&]still(=|&|$)/.test(location.search);
  const ANIM = !STILL && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  H.classList.add('js');
  H.classList.toggle('anim', ANIM);

  const CFG = {
    frame: 1000 / 12,   // paper moves at 12 poses a second, as in a stop-motion film
    loaderMin: 1050     // ms the blue sheet stays up
  };

  /* ------------------------------------------------------------------ paper */
  // seeded, so every visit cuts the same paper
  const rng = seed => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const f2 = v => v.toFixed(2);

  // a scissor-cut rectangle. Offsets are in px from each edge, positions in %, so it never needs a resize pass.
  function cutPoly(seed, rough = 1.6, nx = 12, ny = 6) {
    const r = rng(seed * 7919 + 13), p = [];
    for (let i = 0; i < nx; i++) p.push(`${f2(i / nx * 100)}% ${f2(i ? r() * rough : 0)}px`);
    for (let i = 0; i < ny; i++) p.push(`calc(100% - ${f2(i ? r() * rough : 0)}px) ${f2(i / ny * 100)}%`);
    for (let i = 0; i < nx; i++) p.push(`${f2(100 - i / nx * 100)}% calc(100% - ${f2(i ? r() * rough : 0)}px)`);
    for (let i = 0; i < ny; i++) p.push(`${f2(i ? r() * rough : 0)}px ${f2(100 - i / ny * 100)}%`);
    return `polygon(${p.join(',')})`;
  }
  // torn-paper profile, 0..1 per point: two slow waves and a little tooth, so it reads as a tear and not as a saw
  function tearLine(seed, n) {
    const r = rng(seed * 104729 + 7);
    const wave = step => { const k = Array.from({ length: Math.ceil(n / step) + 2 }, r); return i => { const a = Math.floor(i / step), u = i / step - a, s = u * u * (3 - 2 * u); return k[a] + (k[a + 1] - k[a]) * s; }; };
    const w1 = wave(11), w2 = wave(4);
    return Array.from({ length: n + 1 }, (_, i) => .5 * w1(i) + .32 * w2(i) + .18 * r());
  }
  // a torn edge along the top (side 't') or the bottom (side 'b') of a strip
  function tearPoly(seed, side, n = 150) {
    const p = tearLine(seed, n).map((y, i) => `${f2(i / n * 100)}% ${f2(side === 't' ? (1 - y) * 88 : 12 + y * 88)}%`);
    return side === 't' ? `polygon(0% 100%,${p.join(',')},100% 100%)` : `polygon(0% 0%,${p.join(',')},100% 0%)`;
  }
  // torn top edge measured in px (for a tall sheet where % would stretch the tear)
  function tearTop(seed, n, amp) {
    return tearLine(seed, n).map((y, i) => `${f2(i / n * 100)}% ${f2((1 - y) * amp)}px`).join(',');
  }
  // root itself and everything under it that matches
  const within = (sel, root) => (root !== D && root.matches && root.matches(sel) ? [root] : []).concat($$(sel, root));

  // cut every paper piece under root that has not been cut yet (vox-scenes.js calls this for the pieces it builds).
  // data-cut="seed,rough,nx,ny": the seed picks the cut, rough is how far the scissors wander (px),
  // nx and ny are the number of corners along the long and the short edge.
  function paper(root = D) {
    within('[data-cut]', root).forEach(el => {
      if (el.dataset.cutDone) return;
      const [seed, rough, nx, ny] = el.dataset.cut.split(',').map(Number);
      el.style.setProperty('--cut', cutPoly(seed || 1, rough || 1.6, nx || 12, ny || 6));
      el.dataset.cutDone = '1';
    });
    // torn edges. A narrow screen gets fewer, bigger teeth: 170 points across a phone is a fuzzy line, not a tear
    const n = innerWidth < 700 ? 64 : 170;
    within('#loader,.torn__sheet,.torn__back,[data-tear]', root).forEach(el => {
      if (el.dataset.tearDone) return;
      const base = el.id === 'loader' ? 3 : el.classList.contains('torn__back') ? 17 : 8;
      const seed = Number(el.dataset.tear) || base;
      el.style.setProperty('--tear-t', tearPoly(seed, 't', n));
      el.style.setProperty('--tear-b', tearPoly(el.id === 'loader' ? seed : seed + 1, 'b', n));
      el.style.setProperty('--tear-t2', `polygon(${tearTop(seed, n, 12)},100% 100%,0% 100%)`);
      el.dataset.tearDone = '1';
    });
  }

  // give every line that prints one after the other its place in the queue (--n).
  // A line that already has --n in its style attribute keeps it.
  function number(root = D) {
    const set = (el, n) => { if (!el.style.getPropertyValue('--n')) el.style.setProperty('--n', n); };
    within('.receipt', root).forEach(rc => $$('.receipt__row,.receipt__sub,.receipt__extra li,.receipt__total,.ln', rc).forEach(set));
    within('.listsheet__list,[data-number]', root).forEach(box => Array.from(box.children).forEach(set));
  }

  /* ------------------------------------------------------------- the clock */
  // a timer that counts drawn frames, not wall time: paper steps and CSS transitions then share one clock,
  // and an intro that starts in a hidden tab waits until somebody can see it
  function later(ms, fn) {
    let t0 = null;
    const tick = now => { if (t0 === null) t0 = now; if (now - t0 >= ms) fn(); else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  // run a list of poses, one per paper frame. A pose is { t: a transform, o: an opacity }
  function poses(el, list, done) {
    let i = 0;
    const step = () => {
      const p = list[i];
      if (p.t != null) el.style.transform = p.t;
      if (p.o != null) el.style.opacity = p.o;
      if (++i < list.length) later(CFG.frame, step); else if (done) done();
    };
    step();
  }
  // a paper piece lands in 4 poses and settles. The piece keeps its resting angle with the CSS "rotate" property (--rot),
  // so the poses only add to it. Pass rot only for a piece whose resting angle is written in its CSS "transform".
  function slap(el, rot = 0, done) {
    if (typeof rot === 'function') { done = rot; rot = 0; }
    el.classList.add('is-on');
    if (!ANIM) { if (done) done(); return; }
    poses(el, [
      { t: `translate(-6px,-8px) rotate(${rot + 7}deg) scale(1.16)` },
      { t: `translate(-3px,-4px) rotate(${rot + 3}deg) scale(1.06)` },
      { t: `translate(2px,2px) rotate(${rot - 1.3}deg) scale(.985)` },
      { t: '' }
    ], done);
  }
  // the piece drops off the desk in 3 poses and is hidden
  function flick(el, rot = 0, done) {
    if (typeof rot === 'function') { done = rot; rot = 0; }
    const end = () => { el.classList.remove('is-on', 'is-set'); if (done) done(); };
    if (!ANIM) { end(); return; }
    poses(el, [
      { t: `translate(5px,12px) rotate(${rot + 5}deg)` },
      { t: `translate(14px,36px) rotate(${rot + 12}deg)`, o: .5 },
      { t: '', o: '' }
    ], end);
  }

  /* ------------------------------------------------------------ the page is in */
  // ready(fn): run fn once the loader is gone and the fonts are there (at once if that already happened)
  let isIn = false;
  const inQ = [];
  function ready(fn) { if (isIn) fn(); else inQ.push(fn); }
  function pageIn() { if (isIn) return; isIn = true; H.classList.add('is-in'); inQ.splice(0).forEach(fn => fn()); }
  // seen(el, fn): run fn once, when the page is in and el is on screen
  function seen(el, fn) {
    ready(() => {
      if (!ANIM || TIMER || !('IntersectionObserver' in window)) { fn(); return; }
      const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); fn(); } }, { threshold: .2 });
      io.observe(el);
    });
  }
  function intro() {
    const ld = $('#loader');
    if (!ANIM) { H.classList.add('loader-out', 'loader-gone'); pageIn(); return; }
    const t0 = performance.now();
    // behind the loader: wait for every font. With no loader: wait only for the 2 fonts that ship with the kit,
    // so a slow font server can never hold an empty desk on screen
    const FS = D.fonts;
    const fonts = !FS ? Promise.resolve() : ld && FS.ready ? FS.ready : FS.load ? Promise.all([FS.load('800 1em Manrope'), FS.load('700 1em Caveat')]).catch(() => {}) : Promise.resolve();
    Promise.race([fonts, new Promise(r => setTimeout(r, 1800))]).then(() => {
      later(ld ? Math.max(0, CFG.loaderMin - (performance.now() - t0)) : 0, () => {
        H.classList.add('loader-out');                       // the blue sheet starts to leave
        later(ld ? 430 : 0, pageIn);                         // the headline starts while the sheet is still on its way out
        later(ld ? 1300 : 0, () => H.classList.add('loader-gone'));
      });
    });
  }

  /* -------------------------------------------------------------- scroll-in */
  // adds .is-seen to every .rv under root when a tenth of it is on screen (a very tall piece: a quarter of the screen)
  let rvIO = null, rvPoll = null;
  const rvWait = new Set();
  const markSeen = el => ready(() => el.classList.add('is-seen'));
  function reveal(root = D) {
    const els = within('.rv', root).filter(e => !e.classList.contains('is-seen') && !rvWait.has(e));
    if (!els.length) return;
    if (!ANIM || !('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('is-seen')); return; }
    if (TIMER) {
      // a window that is not painting never reports what is on screen: look for ourselves, 5 times a second
      els.forEach(e => rvWait.add(e));
      if (!rvPoll) rvPoll = setInterval(() => {
        rvWait.forEach(e => { const r = e.getBoundingClientRect(); if (r.top < innerHeight * .94 && r.bottom > 0) { rvWait.delete(e); markSeen(e); } });
        if (!rvWait.size) { clearInterval(rvPoll); rvPoll = null; }
      }, 200);
      return;
    }
    if (!rvIO) rvIO = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      if (e.intersectionRatio < .1 && e.intersectionRect.height < innerHeight * .25) return;
      rvIO.unobserve(e.target); rvWait.delete(e.target); markSeen(e.target);
    }), { threshold: [0, .01, .03, .06, .1], rootMargin: '0px 0px -6% 0px' });
    els.forEach(e => { rvWait.add(e); rvIO.observe(e); });
  }

  /* --------------------------------------------------------------- headline */
  // [data-split]: each word gets its own mask so it can rise; a child span (the highlight) keeps its words inside it
  function split(root = D) {
    within('[data-split]', root).forEach(el => {
      if (el.dataset.splitDone) return;
      el.dataset.splitDone = '1';
      let i = Number(el.dataset.i0) || 0;
      const fill = (src, into) => {
        Array.from(src.childNodes).forEach(node => {
          if (node.nodeType === 1) { const box = node.cloneNode(false); into.appendChild(box); fill(node, box); return; }
          node.textContent.split(/(\s+)/).forEach(part => {
            if (!part) return;
            if (/^\s+$/.test(part)) { into.appendChild(D.createTextNode(' ')); return; }
            const o = D.createElement('span'); o.className = 'w';
            const n = D.createElement('span'); n.className = 'wi'; n.style.setProperty('--i', i++); n.textContent = part;
            o.appendChild(n); into.appendChild(o);
          });
        });
      };
      const frag = D.createDocumentFragment();
      fill(el, frag);
      el.textContent = '';
      el.appendChild(frag);
    });
  }
  // .swap: the word that changes. Each .slip is slapped on, held, then flicked off by the next one. The last one stays.
  // data-hold="1150,1050,1400" ms each slip stays. data-wait ms before the first one. data-loop: start again after the last.
  function slips(root = D) {
    within('.swap', root).forEach(box => {
      if (box.dataset.swapDone) return;
      box.dataset.swapDone = '1';
      const list = $$('.slip', box);
      if (!ANIM || !list.length) return;                     // with motion off the CSS shows the last slip
      const holds = (box.dataset.hold || '').split(',').map(Number);
      const loop = box.hasAttribute('data-loop');
      const wait = box.dataset.wait != null ? Number(box.dataset.wait) : 570;
      let i = 0;
      const next = () => {
        const el = list[i], last = i === list.length - 1;
        const prev = list[(i - 1 + list.length) % list.length];
        if (prev !== el && prev.classList.contains('is-on')) flick(prev);
        slap(el, 0, last && !loop ? () => el.classList.add('is-set') : null);
        if (!last || (loop && list.length > 1)) later(holds[i] > 0 ? holds[i] : (last ? 2200 : 1100), () => { i = (i + 1) % list.length; next(); });
      };
      seen(box, () => later(wait, next));
    });
  }
  // [data-slap]: hidden until it is on screen, then slapped on. data-wait ms first. It gets .is-set when it has settled.
  function slaps(root = D) {
    within('[data-slap]', root).forEach(el => {
      if (el.dataset.slapDone) return;
      el.dataset.slapDone = '1';
      if (!ANIM) { el.classList.add('is-on', 'is-set'); return; }
      seen(el, () => later(Number(el.dataset.wait) || 0, () => slap(el, 0, () => el.classList.add('is-set'))));
    });
  }
  // [data-count]: the first number in the text counts up to its value (from data-count, or from 0) in 1.5 s.
  // "1,280" keeps its comma, "1.4x" keeps its decimal, the words around the number stay as they are.
  function countPlan(el) {
    if (el._count) return el._count;
    const end = el.textContent, m = end.match(/\d[\d,]*(\.\d+)?/);
    if (!m) return null;
    const to = parseFloat(m[0].replace(/,/g, '')), from = parseFloat(el.dataset.count) || 0;
    const dec = m[1] ? m[1].length - 1 : 0, comma = m[0].indexOf(',') > -1;
    const show = v => { const s = v.toFixed(dec).split('.'); if (comma) s[0] = s[0].replace(/\B(?=(\d{3})+$)/g, ','); return end.replace(m[0], s.join('.')); };
    return (el._count = { end, from, to, show });
  }
  function count(el, ms = 1500) {
    const c = countPlan(el);
    if (!ANIM || !c) return;
    el.textContent = c.end;
    el.style.minWidth = el.offsetWidth + 'px';               // the line does not jump while the number grows
    el.textContent = c.show(c.from);
    let t0 = null;
    const tick = now => {
      if (t0 === null) t0 = now;
      const p = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - p, 3);
      el.textContent = p >= 1 ? c.end : c.show(c.from + (c.to - c.from) * e);
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  function counts(root = D) {
    within('[data-count]', root).forEach(el => {
      if (el.dataset.countDone) return;
      el.dataset.countDone = '1';
      const c = ANIM && countPlan(el);
      if (!c) return;
      el.textContent = c.show(c.from);                       // it waits at its start value, so the end value is never seen first
      seen(el, () => later(Number(el.dataset.wait) || 0, () => count(el)));
    });
  }

  /* ------------------------------------------------------------------ rails */
  // each rail is a loop: the cards are copied once so the track can run forever without a seam
  function rails(root = D) {
    within('.rail__track', root).forEach(t => {
      if (t.dataset.railDone) return;
      t.dataset.railDone = '1';
      Array.from(t.children).forEach((li, n) => li.style.setProperty('--n', n));
      if (!ANIM) return;
      Array.from(t.children).forEach(li => {
        const c = li.cloneNode(true);
        c.setAttribute('aria-hidden', 'true');
        $$('img', c).forEach(im => { im.alt = ''; });
        $$('a,button', c).forEach(a => { a.tabIndex = -1; });
        t.appendChild(c);
      });
      t.parentNode.classList.add('is-live');
    });
    // .hero--side: the side cards begin under the headline's last line, wherever the layout puts it
    within('.hero--side', root).forEach(hero => {
      if (hero.dataset.sideDone) return;
      hero.dataset.sideDone = '1';
      const measure = () => {
        const lines = $$('.h1__l', hero), l = lines[lines.length - 1] || $('.h1', hero);
        if (l) hero.style.setProperty('--rail-top', Math.round(l.getBoundingClientRect().bottom - hero.getBoundingClientRect().top) + 'px');
      };
      measure();
      if (D.fonts && D.fonts.ready) D.fonts.ready.then(measure);
      addEventListener('resize', measure, { passive: true });
    });
  }

  /* ------------------------------------------------------ the note that drops in */
  const asEl = el => (typeof el === 'string' ? $(el) : el);
  const isModal = el => el.getAttribute('aria-modal') === 'true';
  // show a .drop note. A dialog (aria-modal="true") takes the keyboard and gives it back when it is lifted
  function drop(el) {
    el = asEl(el);
    if (!el || !el.hidden) return;
    el._back = isModal(el) ? D.activeElement : null;
    el.hidden = false;
    el.classList.add('is-in');
    if (isModal(el)) {
      const card = $('.drop__card', el) || el;
      if (!card.hasAttribute('tabindex')) card.tabIndex = -1;
      card.focus({ preventScroll: true });
    }
    el.dispatchEvent(new CustomEvent('vox:drop', { bubbles: true }));
  }
  function lift(el) {
    el = asEl(el);
    if (!el || el.hidden) return;
    el.hidden = true;
    el.classList.remove('is-in');
    const back = el._back; el._back = null;
    if (back && back.focus) back.focus({ preventScroll: true });
    el.dispatchEvent(new CustomEvent('vox:lift', { bubbles: true }));
  }
  function bindDrops() {
    D.addEventListener('click', e => {
      const t = e.target.closest ? e.target : e.target.parentNode;
      if (!t || !t.closest) return;
      const opener = t.closest('[data-drop]');
      if (opener) { const el = $(opener.dataset.drop); if (el) { if (opener.tagName === 'A') e.preventDefault(); drop(el); } return; }
      const closer = t.closest('[data-lift]');
      if (closer) { lift(closer.closest('.drop')); return; }                    // a link with data-lift still goes where it points
      if (t.classList.contains('drop') && isModal(t)) lift(t);                   // a click on the dimmed page
    });
    D.addEventListener('keydown', e => {                                         // on the document: Escape works wherever the focus is
      const open = $$('.drop').filter(d => !d.hidden);
      if (!open.length) return;
      const el = open[open.length - 1];
      if (e.key === 'Escape') { lift(el); return; }
      if (e.key !== 'Tab' || !isModal(el)) return;                               // keep the keyboard inside a dialog while it is open
      const f = $$('button,a[href],input,select,textarea,[tabindex]:not([tabindex="-1"])', el).filter(x => !x.disabled && !x.hidden && x.offsetParent !== null);
      if (!f.length) { e.preventDefault(); return; }
      const first = f[0], last = f[f.length - 1], at = D.activeElement;
      if (e.shiftKey && (at === first || !el.contains(at) || at === $('.drop__card', el))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (at === last || !el.contains(at))) { e.preventDefault(); first.focus(); }
    });
  }

  /* ------------------------------------------------------------------- start */
  let started = false;
  function init() {
    if (started) return;
    started = true;
    rails();
    paper();
    number();
    split();
    bindDrops();
    reveal();
    slips();
    slaps();
    counts();
    intro();
  }

  window.Vox = {
    anim: ANIM, frame: CFG.frame, cfg: CFG,
    rng, cutPoly, tearLine, tearPoly, tearTop,
    paper, number, reveal, split,
    later, poses, slap, flick,
    ready, seen,
    slips, slaps, count, counts, rails,
    drop, lift,
    init
  };

  // if anything above fails while it starts, the page must not stay hidden: take "anim" off, so every piece shows in place
  const boot = () => { try { init(); } catch (e) { H.classList.remove('anim'); throw e; } };
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot); else boot();
})();
