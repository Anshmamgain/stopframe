/* vox-scenes.js: the scroll story engine of the Vox paper kit.
   Load order: vox.css, vox-scenes.css, then <script defer> vox.js and this file.

   A story is a list of scenes. The engine sets ONE number on each scene, --p (0 to 1). The CSS moves every
   piece from that number (see vox-scenes.css), so this file never touches a piece.
     wide window (900px+ wide, 600px+ tall): the story is pinned and the scroll drives --p
     phone or short window: no pin. Each scene plays once when it is seen
     motion off (no "anim" class on <html>): every scene shows its final state

   Vox.story(container, { title, scenes: [['intro', {...}], ['week', {...}], ...] })  -> handle
   <article class="story" data-vox-story data-title="..."> with hand-written <section class="scene"> inside is mounted for you.
   Vox.scene.register(name, fn) adds a scene builder.
   Full guide: references/scenes.md */
(() => {
  'use strict';

  const W = window, D = document, H = D.documentElement;
  const Vox = W.Vox = W.Vox || {};
  const $ = (s, r = D) => r.querySelector(s);
  const $$ = (s, r = D) => Array.from(r.querySelectorAll(s));
  const clamp01 = v => Math.min(1, Math.max(0, v));
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const num = (n, dp = 0) => Number(n).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  // seeded, so a scene lays its pieces out the same way on every visit
  const rng = seed => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const initials = s => String(s || '').split(/\s+/).filter(w => /^[A-Za-z0-9]/.test(w)).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  const warn = (...a) => { if (W.console && console.warn) console.warn('[vox-scenes]', ...a); };

  /* ----------------------------------------------------- tools for builders */
  // how much of the scroll each kind of scene gets when the data gives no "w"
  const WEIGHT = { intro: .9, week: 1.15, number: .8, tabs: .95, cards: 1.1, stack: 1.3, series: 1.25, compare: 1.05, prints: 1, inbox: 1.05, quote: .95, end: .7 };
  let SEED = 100;

  // one scene: words (txt) and a drawing (art). cls 'scene--wide' puts the words above a wide drawing.
  const wrap = (type, d, txt, art, cls = '', artStyle = '') => `<section class="scene scene--${type} ${cls}" data-w="${Number(d.w) || WEIGHT[type] || 1}"><div class="scene__in">${txt ? `<div class="sc-txt">${txt}</div>` : ''}${art ? `<div class="sc-art"${artStyle ? ` style="${artStyle}"` : ''}>${art}</div>` : ''}</div></section>`;
  // the attribute that makes Vox.paper() cut a .pc piece with scissors. A new seed each time.
  const cut = (rough = 1.8, nx = 14, ny = 8) => `data-cut="${++SEED},${rough},${nx},${ny}"`;
  // the lines of words. Each arrives early and then stays still, so it can be read while the drawing moves.
  const text = {
    k: (s, at = .02) => s ? `<p class="sc-k fx" style="--at:${at};--fy:20px">${esc(s)}</p>` : '',
    h: (s, at = .03, tag = 'h3') => s ? `<${tag} class="sc-h fx" style="--at:${at}">${esc(s)}</${tag}>` : '',
    sub: (s, at = .16) => s ? `<p class="sc-sub fx" style="--at:${at}">${esc(s)}</p>` : '',
    src: (s, at = .7) => s ? `<p class="sc-src fx" style="--at:${at}">${esc(s)}</p>` : ''
  };
  // a number that counts from "from" to "to" while the scene runs from "at" for "d"
  const cnt = (from, to, at, d, ease, dp) => `<span class="cnt" data-from="${Number(from) || 0}" data-to="${Number(to) || 0}" data-at="${at}" data-d="${d}"${ease ? ' data-ease="1"' : ''}${dp ? ` data-dp="${dp}"` : ''}>${num(to, dp)}</span>`;
  // a picture, or an empty slot that says where the picture goes
  const pic = (p, label, w = 900, h = 558) => {
    p = typeof p === 'string' ? { src: p } : (p || {});
    return p.src
      ? `<img src="${esc(p.src)}" alt="${esc(p.alt || '')}" width="${p.w || w}" height="${p.h || h}" loading="lazy" decoding="async">`
      : `<span class="slot" style="--ar:${p.w || w}/${p.h || h}" role="img" aria-label="${esc(p.alt || p.label || label)}"><b aria-hidden="true">${esc(p.label || label)}</b></span>`;
  };
  // a round sticker: a real photo when there is one, a flat disc with initials when there is not
  const sticker = (cls, style, who) => who.photo
    ? `<img class="abs fx sticker ${cls}" style="${style}" src="${esc(who.photo)}" alt="${esc(who.alt || '')}" width="320" height="320" loading="lazy" decoding="async">`
    : `<span class="abs fx sticker sticker--mark ${cls}" style="${style}" aria-hidden="true"><b>${esc(who.mark || '')}</b></span>`;
  // fact cards: [big, caption, 'sm'?] or { big, cap, small }. Up to 4, laid out 2 by 2, landing one after the other from t0
  const CARD_AT = [[2, 4, -2.4], [52, 13, 2], [6, 52, 1.6], [54, 60, -1.8]];
  const cards = (list, t0 = .3) => (list || []).slice(0, 4).map((c, i) => {
    const [big, cap, sm] = Array.isArray(c) ? c : [c.big, c.cap, c.small];
    return `<div class="abs fx fcard ${i === 1 ? 'fcard--blue' : i === 2 ? 'fcard--ink' : ''}" style="left:${CARD_AT[i][0]}%;top:${CARD_AT[i][1]}%;--fr:${CARD_AT[i][2]}deg;--fr0:${i % 2 ? 14 : -14}deg;--at:${(t0 + i * .1).toFixed(2)};--d:.08"><b${sm ? ' class="sm"' : ''}>${esc(big)}</b><span>${esc(cap)}</span></div>`;
  }).join('');
  // a quote on a cut slip, with the round sticker and a name label
  const slip = (q, qd, who, name, t0 = .16) =>
    `<blockquote class="abs fx pc q-slip ${String(q).length > 150 ? 'q-slip--long' : ''}" ${cut(2, 16, 10)} style="--at:${t0.toFixed(2)};--d:.1;--fy:-24cqw;--fr0:9deg"><i class="pc__sh"></i><p class="pc__face">${qd ? `<b class="qd">${esc(qd)}</b>` : ''}“${esc(q)}”</p></blockquote>` +
    (who ? sticker('q-photo', `--at:${(t0 + .14).toFixed(2)};--d:.08;--fy:-20cqw;--fr0:-20deg;--fs:.4`, who) : '') +
    (name ? `<span class="abs fx lab lab--ink q-who" style="--at:${(t0 + .24).toFixed(2)};--d:.06;--fy:14cqw">${esc(name)}</span>` : '');
  const ARROW = '<i aria-hidden="true"><svg width="16" height="16" viewBox="0 0 18 18" fill="none"><path d="M9 3.5v10M4.5 9.5 9 14l4.5-4.5" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></i>';

  /* ------------------------------------------------------------ the scenes */
  // Every builder gets (d, c): d is the scene's data, c is { story, title, mark, photo, tag, i, n }.
  // It returns the HTML of one <section class="scene">. Data shapes: references/scenes.md
  const SCENES = {
    // a title card: a taped picture, a round sticker, up to 3 labels, a pen note
    intro(d, c) {
      const who = { photo: d.photo || c.photo, alt: d.photoAlt, mark: d.mark || c.mark };
      const txt = text.k(d.k, .02) + text.h(d.h || c.title, .07, c.tag) + text.sub(d.sub, .2);
      const solo = d.pic === false;
      const labs = (d.labs || []).slice(0, 3).map((l, i) => `<span class="abs fx lab ${i === 1 ? 'lab--ink' : ''} i-l${i + 1}" style="--at:${(.4 + i * .09).toFixed(2)};--d:.07;--fy:-18cqw;--fr0:${i % 2 ? 14 : -14}deg;--fs:.3${solo ? `;left:${[2, 66, 30][i]}%;top:${[18, 27, 80][i]}%` : ''}">${esc(l)}</span>`).join('');
      const art = solo
        ? sticker('i-photo i-photo--solo', '--at:.1;--d:.14;--fy:-36cqw;--fr0:-14deg;--fs:.3', who) + labs
        : `<div class="abs fx print i-profile" style="--at:.1;--d:.16;--fy:46cqw;--fr0:7deg">${pic(d.pic, 'Your picture here')}<i class="tape fx i-tape1" style="--at:.26;--d:.03;--fy:0px;--fs:.5"></i><i class="tape fx i-tape2" style="--at:.3;--d:.03;--fy:0px;--fs:.5"></i></div>` +
          (d.sticker === false ? '' : sticker('i-photo', '--at:.28;--d:.1;--fy:-30cqw;--fr0:-14deg;--fs:.3', who)) + labs +
          (d.note ? `<span class="abs fx hand i-note" style="--at:.66;--d:.06;--fy:10px">${esc(d.note)}</span>` : '');
      return wrap('intro', d, txt, art);
    },

    // a drawing of a full week: paper slips land on a planner, red dots pile up, the yellow note loses
    week(d, c) {
      const r = rng(d.seed || ++SEED);
      const days = (d.days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']).slice(0, 7);
      const names = d.slips && d.slips.length ? d.slips : ['Call', 'Orders', 'Meeting', 'Delivery', 'Review', 'Stock', 'Visit', 'Invoices', 'Planning', 'Emails'];
      const per = d.per || [5, 4, 5, 4, 5, 2, 1], kinds = ['', '', 'wslip--b', 'wslip--k', 'wslip--s'];
      let n = 0;
      const cols = days.map((_, di) => {
        let out = '';
        for (let k = 0; k < Math.min(5, per[di] || 0); k++, n++) {
          const top = 4 + k * 18.5 + r() * 3, at = .1 + r() * .58;
          out += `<span class="wslip fx ${kinds[Math.floor(r() * kinds.length)]}" style="top:${top.toFixed(1)}%;--at:${at.toFixed(3)};--d:.07;--fx:${((r() - .5) * 150).toFixed(0)}cqw;--fy:${(-50 - r() * 50).toFixed(0)}cqw;--fr:${((r() - .5) * 7).toFixed(1)}deg;--fr0:${((r() - .5) * 70).toFixed(0)}deg">${esc(names[n % names.length])}</span>`;
        }
        return `<div class="wk__col">${out}</div>`;
      }).join('');
      const pn = d.pings == null ? 7 : Math.min(12, d.pings);
      const pings = Array.from({ length: pn }, (_, i) => `<i class="abs fx w-ping" style="left:${(8 + r() * 82).toFixed(1)}%;top:${(18 + r() * 58).toFixed(1)}%;--at:${(.5 + i * (.3 / Math.max(pn, 7))).toFixed(3)};--d:.03"></i>`).join('');
      const txt = text.k(d.k) + text.h(d.h, .02, c.tag) + text.sub(d.sub, .12) + text.src(d.src, .2);
      const art = (d.sticky ? `<span class="abs fx w-sticky" style="--at:.04;--d:.06;--fy:-20cqw;--fr0:-20deg">${esc(d.sticky)}</span>` : '') +
        `<div class="wk sheet fx" style="--days:${days.length};--at:.03;--d:.1;--fy:30cqw;--fr0:3deg" role="img" aria-label="${esc(d.alt || 'A drawing of a full week')}">${days.map(x => `<span class="wk__d">${esc(x)}</span>`).join('')}${cols}</div>${pings}` +
        (d.note ? `<span class="abs fx hand w-note" style="--at:.8;--d:.06;--fy:12px">${esc(d.note)}</span>` : '');
      return wrap('week', d, txt, art);
    },

    // one big number that counts. The drawing is a start bar (d.bar), a quote (d.quote), fact cards (d.cards) or nothing.
    number(d, c) {
      const txt = text.k(d.k) + text.h(d.h, .03, c.tag) + `<p class="sc-big fx" style="--at:.08;--d:.1">${esc(d.prefix || '')}${cnt(d.from, d.to, .1, .34, false, d.dp)}${esc(d.suffix || '')}</p>` + text.sub(d.unit, .2) + text.src(d.line, .6);
      const art = d.bar
        ? `<div class="ch sheet fx" style="--at:.14;--d:.12;--fy:36cqw;--fr0:-3deg"><div class="cols"><div class="col col--a" style="--h:${clamp01(Number(d.bar.ratio) || 0)}"><span class="col__v">${esc(d.prefix || '')}${num(d.to, d.dp)}${esc(d.suffix || '')}</span><i></i><span class="col__l">${esc(d.bar.label || '')}</span></div><div class="col"></div></div></div>`
        : (d.quote ? slip(d.quote, d.qd, d.sticker === false ? null : { photo: d.photo || c.photo, mark: d.mark || c.mark }, '', .3) : '') + cards(d.cards, .3);
      return wrap('number', d, txt, art, art ? '' : 'scene--solo');
    },

    // a hub with pen lines out to labelled paper tabs: "these people (or parts) came in"
    tabs(d, c) {
      const list = (d.tabs || []).slice(0, 7), n = list.length;
      const tabs = list.map((t, i) => ({ t, top: n > 1 ? 5 + i * (84 / (n - 1)) : 47, left: 60 + (i % 2) * 9, at: .34 + i * .07 }));
      const lines = tabs.map(t => `<path pathLength="1" style="--at:${(t.at - .03).toFixed(2)};--d:.07" d="M52 40C57 40 54 ${(t.top * .8 + 3.4).toFixed(1)} ${t.left - 1} ${(t.top * .8 + 3.4).toFixed(1)}"/>`).join('');
      const txt = text.k(d.k, .01) + text.h(d.h, .03, c.tag) + text.sub(d.sub, .16);
      const face = d.photo ? `<img src="${esc(d.photo)}" alt="${esc(d.photoAlt || '')}" width="320" height="320" loading="lazy" decoding="async">` : esc(d.mark || c.mark);
      const art = `<div class="abs fx pc t-card" ${cut(2.4, 10, 10)} style="--at:.04;--d:.2"><i class="pc__sh"></i><span class="pc__face">${face}</span><i class="tape t-tape"></i></div>
        <span class="abs fx lab lab--ink t-hub" style="--at:.24;--d:.06">${esc(d.hub || 'The team')}</span>
        <svg class="pen" viewBox="0 0 100 80" preserveAspectRatio="none" style="left:0;top:0;width:100%;height:100%" aria-hidden="true">${lines}</svg>
        ${tabs.map((t, i) => `<span class="abs fx lab ${i % 3 === 1 ? 'lab--blue' : ''} t-tab" style="left:${t.left}%;top:${t.top.toFixed(1)}%;--at:${t.at.toFixed(2)};--d:.07;--fr:${i % 2 ? 2.5 : -2.5}deg;--fr0:${i % 2 ? 16 : -16}deg">${esc(t.t)}</span>`).join('')}`;
      return wrap('tabs', d, txt, art);
    },

    // one big number (optional) and up to 4 fact cards. For facts that do not belong on one chart.
    cards(d, c) {
      const txt = text.k(d.k) + text.h(d.h, .02, c.tag) + (d.to != null ? `<p class="sc-big fx" style="--at:.08;--d:.08">${esc(d.prefix || '')}${cnt(d.from, d.to, .1, .42, true, d.dp)}${esc(d.suffix || '')}</p>` : '') + text.sub(d.unit, .16) + text.src(d.line, .74);
      return wrap('cards', d, txt, cards(d.cards, .34));
    },

    // a fan of paper cards flies onto the desk, each with a label on top and a counting number below
    stack(d, c) {
      const items = (d.items || []).slice(0, 8), n = items.length, dots = d.dots == null ? 3 : Math.min(5, d.dots);
      // wide: one row, the cards overlap like a hand of cards. narrow: rows of 3, the last row centred
      const w = Math.min(18, 97 / Math.max(n, 1) - .66), step = n > 1 ? Math.min((100 - w - 3) / (n - 1), w * 1.06) : 0, x0 = (100 - (w + (n - 1) * step)) / 2;
      const rows = Math.ceil(n / 3) || 1, stepN = 33.5;
      const art = items.map((p, i) => {
        const at = .06 + i * (.56 / n), top = i % 2 ? 16 : 3, left = x0 + i * step;
        const row = Math.floor(i / 3), count = Math.min(3, n - row * 3), leftN = 2 + (i % 3) * stepN + (3 - count) * stepN / 2, topN = 1 + row * (100 / rows);
        const hearts = Array.from({ length: dots }, (_, k) => `<i class="abs fx heart ${k === 1 ? 'heart--b' : ''}" style="--l:${(left + 1.5 + k * 2.6).toFixed(1)}%;--tp:${(top + (w * 1.742 + 2) * 2).toFixed(1)}%;--ln:${(leftN + 1.5 + k * 5).toFixed(1)}%;--tn:${(topN + 86 / rows).toFixed(1)}%;--at:${(at + .1 + k * .025).toFixed(3)};--d:.04"></i>`).join('');
        const face = p.src
          ? `<img src="${esc(p.src)}" alt="${esc(p.alt || p.title || '')}" width="${p.w || 480}" height="${p.h || 816}" loading="lazy" decoding="async">`
          : `<span class="pcard"><b>${esc(p.title || '')}</b>${'<i></i>'.repeat(Math.min(9, p.lines || 5))}<span></span></span>`;
        return `<figure class="abs fx post" style="--l:${left.toFixed(1)}%;--tp:${top}%;--ln:${leftN.toFixed(1)}%;--tn:${topN.toFixed(1)}%;--pw:${w.toFixed(2)}cqw;--fr:${i % 2 ? 2.6 : -2.6}deg;--fr0:${i % 2 ? 18 : -18}deg;--at:${at.toFixed(3)};--d:.1">
          ${p.top ? `<span class="lab post__d">${esc(p.top)}${p.extra ? `<span class="post__re"> · ${esc(p.extra)}</span>` : ''}</span>` : ''}
          <div class="print post__img">${face}</div>
          ${p.n != null ? `<span class="lab lab--ink post__n">${cnt(0, p.n, (at + .06).toFixed(3), .16)}${p.unit ? `<span class="post__u"> ${esc(p.unit)}</span>` : ''}</span>` : ''}</figure>${hearts}`;
      }).join('');
      const txt = text.k(d.k) + text.h(d.h, .02, c.tag) + text.sub(d.sub, .1);
      return wrap('stack', d, txt, art, 'scene--wide', `--arn:100/${rows * 60}`);
    },

    // a bar chart that grows bar by bar, with the big number counting beside it and a stamp at the end
    series(d, c) {
      const s = (d.series || []).slice(0, 16), max = Math.max(1, ...s.map(x => Number(x[1]) || 0));
      const peak = d.peak != null ? d.peak : s.reduce((b, x, i) => (x[1] > s[b][1] ? i : b), 0);
      const step = Math.min(.05, .5 / Math.max(1, s.length - 1));
      const txt = text.k(d.k) + text.h(d.h, .02, c.tag) +
        `<p class="sc-big fx" style="--at:.08;--d:.08">${esc(d.prefix || '')}${cnt(d.from, d.to, .1, .5, true, d.dp)}${esc(d.suffix || '')}${d.stamp ? `<b class="stamp fx" style="--at:.64;--d:.05;--fy:0px;--fr:-8deg;--fr0:-16deg;--fs:.8">${esc(d.stamp)}</b>` : ''}</p>` +
        text.sub(d.unit, .16) + text.src(d.line, .7) +
        (d.facts ? `<p class="facts">${d.facts.slice(0, 3).map((f, i) => `<span class="lab fx ${i === 1 ? 'lab--blue' : ''}" style="--at:${(.72 + i * .06).toFixed(2)};--d:.05;--fy:-24px;--fr:${i % 2 ? 1.5 : -1.5}deg;--fs:.2">${esc(f)}</span>`).join('')}</p>` : '');
      const art = `<div class="ch ch--series sheet fx" style="--at:.04;--d:.1;--fy:36cqw;--fr0:3deg" role="img" aria-label="${esc(d.alt || 'A bar chart: ' + s.map(x => x[0] + ' ' + (x[2] != null ? x[2] : num(x[1]))).join(', '))}"><div class="bars" aria-hidden="true">${s.map(([m, v, lab], i) => `<div class="mb ${i === peak ? 'mb--peak' : ''} ${i === 0 && d.first !== false ? 'mb--first' : ''}" style="--h:${((Number(v) || 0) / max).toFixed(4)};--at:${(.1 + i * step).toFixed(3)}"><span class="mb__v">${esc(lab != null ? lab : num(v))}</span><i></i><span class="mb__l">${esc(m)}</span></div>`).join('')}</div></div>`;
      return wrap('series', d, txt, art);
    },

    // 2 columns, before and after, on one scale. The second column grows while the number counts.
    compare(d, c) {
      const ratio = d.aRatio != null ? Number(d.aRatio) : (Number(d.from) || 0) / (Number(d.to) || 1), h0 = d.aRatio != null ? 0 : ratio;
      const txt = text.k(d.k) + text.h(d.h, .02, c.tag) +
        `<p class="sc-big fx" style="--at:.08;--d:.08">${esc(d.prefix || '')}${cnt(d.from, d.to, .1, .5, true, d.dp)}${esc(d.suffix || '')}${d.stamp ? `<b class="stamp fx" style="--at:.64;--d:.05;--fy:0px;--fr:-8deg;--fr0:-16deg;--fs:.8">${esc(d.stamp)}</b>` : ''}</p>` +
        text.sub(d.unit, .16) + text.src(d.line, .7);
      const art = `<div class="ch sheet fx" style="--at:.04;--d:.1;--fy:36cqw;--fr0:3deg"><div class="cols">
        <div class="col col--a" style="--h:${clamp01(ratio).toFixed(4)}"><span class="col__v">${esc(d.aV != null ? d.aV : (d.prefix || '') + num(d.from, d.dp) + (d.suffix || ''))}</span><i></i><span class="col__l">${esc(d.aL || '')}</span></div>
        <div class="col col--b" style="--h0:${clamp01(h0).toFixed(4)}"><span class="col__v">${esc(d.prefix || '')}${cnt(d.from, d.to, .1, .5, true, d.dp)}${esc(d.suffix || '')}</span><i></i><span class="col__l">${esc(d.bL || '')}</span></div>
      </div></div>`;
      return wrap('compare', d, txt, art);
    },

    // 2 pictures slide in from the sides, each with a label, and a dated quote slip under the headline
    prints(d, c) {
      const a = d.a || {}, b = d.b || {};
      const txt = text.k(d.k) + text.h(d.h, .03, c.tag) + text.sub(d.sub, .14) +
        (d.quote ? `<blockquote class="jq pc fx" ${cut(1.6, 12, 6)} style="--at:.56;--d:.08;--fy:-30px;--fr:-1.4deg;--fr0:8deg;--fs:.12"><i class="pc__sh"></i><p class="pc__face">${d.qd ? `<b class="qd">${esc(d.qd)}</b>` : ''}“${esc(d.quote)}”</p></blockquote>` : '');
      const art = `<div class="abs fx print p-prof" style="--at:.1;--d:.14;--fy:10cqw;--fr0:-10deg">${pic(a, 'First picture', 900, 570)}</div>
        <div class="abs fx print p-site" style="--at:.28;--d:.14;--fy:10cqw;--fr0:10deg">${pic(b, 'Second picture', 1100, 687)}</div>
        ${a.tag ? `<span class="abs fx lab lab--blue p-l1" style="--at:.24;--d:.06;--fy:-14cqw;--fs:.3">${esc(a.tag)}</span>` : ''}
        ${b.tag ? `<span class="abs fx lab lab--ink p-l2" style="--at:.44;--d:.06;--fy:-14cqw;--fs:.3">${esc(b.tag)}</span>` : ''}`;
      return wrap('prints', d, txt, art);
    },

    // rows of envelopes: the ones that were already there, then the new ones fly in while the number counts
    inbox(d, c) {
      const r = rng(d.seed || ++SEED), from = Number(d.from) || 0, to = Number(d.to) || 0;
      const each = Math.max(Number(d.each) || 1, Math.ceil(to / 120)), nTo = Math.round(to / each), nFrom = Math.min(nTo, Math.round(from / each));
      const envs = Array.from({ length: nTo }, (_, i) => {
        const isNew = i >= nFrom, at = isNew ? .34 + (i - nFrom) / Math.max(1, nTo - nFrom) * .42 : .08 + i / Math.max(1, nFrom) * .14;
        return `<i class="envl fx ${isNew ? 'envl--new' : ''}" style="--at:${at.toFixed(3)};--fx:${((r() - .5) * 90).toFixed(0)}cqw;--fy:${(-24 - r() * 30).toFixed(0)}cqw;--fr0:${((r() - .5) * 120).toFixed(0)}deg"></i>`;
      }).join('');
      const txt = text.k(d.k) + text.h(d.h, .02, c.tag) + text.sub(d.sub, .1);
      const art = `<div class="inbox sheet fx" style="--at:.03;--d:.08;--fy:30cqw"><p class="inbox__h"><span>${esc(d.label || '')}</span><b>${esc(d.pre ? d.pre + ' ' : '')}${cnt(from, to, .34, .42, false, d.dp)}</b></p><div class="envs" aria-hidden="true">${envs}</div>${each > 1 ? `<p class="inbox__k">${esc(d.key || '1 envelope = ' + num(each))}</p>` : ''}</div>` +
        (d.note ? `<span class="abs fx hand dm-note" style="--at:.8;--d:.06;--fy:12px">${esc(d.note)}</span>` : '');
      return wrap('inbox', d, txt, art, 'scene--wide');
    },

    // somebody's own words on a cut slip, with their sticker and name. d.plane adds a paper plane.
    quote(d, c) {
      const txt = text.k(d.k) + text.h(d.h, .06, c.tag) + text.sub(d.sub, .14);
      const art = slip(d.quote || '', d.qd, d.sticker === false ? null : { photo: d.photo || c.photo, alt: d.photoAlt, mark: d.mark || c.mark }, d.who, .16) +
        (d.plane ? '<i class="abs fx q-plane" style="--at:.5;--d:.3" aria-hidden="true"></i>' : '');
      return wrap('quote', d, txt, art);
    },

    // the last card: the one thing to remember, very big, and (optional) 1 button and 1 link
    end(d, c) {
      const btn = d.cta ? `<a class="pill pill--s" href="${esc(d.cta.href || '#')}">${esc(d.cta.label || '')} ${ARROW}</a>` : '';
      const again = d.again ? `<a class="again" href="${esc(d.again.href || '#')}">${esc(d.again.label || '')}</a>` : '';
      const txt = text.k(d.k != null ? d.k : c.title) + `<p class="sc-big fx" style="--at:.08;--d:.14;--fs:.5;--fy:0px">${esc(d.big)}</p>` + text.sub(d.sub, .26) +
        (btn || again ? `<p class="end-btns fx" style="--at:.4">${btn}${again}</p>` : '');
      return wrap('end', d, txt, '', 'scene--end');
    }
  };
  // the names the source page used
  SCENES.team = SCENES.tabs;
  SCENES.posts = SCENES.stack;

  /* ------------------------------------------------------------ the engine */
  const anim = () => H.classList.contains('anim');
  const canWatch = 'IntersectionObserver' in W;
  const mq = W.matchMedia('(min-width:900px) and (min-height:600px)');
  const live = [];             // mounted stories
  const POSE = /[?&]vox-pose=(\d+),([\d.]+)/.exec(W.location.search);   // test link: page.html?vox-pose=2,.5
  // vox.js has a checking aid, ?raf=timer (localhost and file:// only): frames come from a timer, for a window that is
  // not painting. Such a window never reports what is on screen either, so with that aid on we look for ourselves.
  const TIMER = /[?&]raf=timer/.test(W.location.search) && (W.location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(W.location.hostname));
  let ticking = false, bound = false, wasAnim = anim();

  // position:sticky dies inside a box that scrolls or hides its overflow. Then the story must not pin.
  function stickyOk(el) {
    for (let n = el.parentElement; n && n !== D.body && n !== H; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (/(auto|scroll|hidden)/.test(cs.overflowX + cs.overflowY)) { warn('this box has overflow ' + cs.overflow + ', so the story inside it cannot pin. It plays scene by scene instead. Use overflow-x:clip.', n); return false; }
    }
    return true;
  }
  const sceneState = el => ({
    el, w: Number(el.dataset.w) || 1, p: -1, done: false, held: false,
    cnt: $$('.cnt', el).map(c => ({ el: c, from: Number(c.dataset.from) || 0, to: Number(c.dataset.to) || 0, at: Number(c.dataset.at) || 0, d: Number(c.dataset.d) || .3, ease: c.dataset.ease === '1', dp: Number(c.dataset.dp) || 0, txt: null }))
  });

  // one scene at progress p: the CSS moves the pieces, this moves the numbers
  function drive(sc, p) {
    if (Math.abs(p - sc.p) < .0008) return;
    sc.p = p;
    sc.el.style.setProperty('--p', p.toFixed(4));
    sc.cnt.forEach(c => {
      let t = clamp01((p - c.at) / c.d); if (c.ease) t = easeOut(t);
      const txt = num(c.from + (c.to - c.from) * t, c.dp);
      if (txt !== c.txt) { c.txt = txt; c.el.textContent = txt; }
    });
  }
  function setCur(st, cur) { st.scenes.forEach((sc, i) => sc.el.classList.toggle('is-cur', i === cur)); }

  // pinned: read the scroll, find the scene it is in and how far through
  function update(st) {
    if (st.mode !== 'pin') return;
    if (st.hold) { setCur(st, st.hold.i); drive(st.scenes[st.hold.i], st.hold.p); return; }
    const r = st.el.getBoundingClientRect(), vh = W.innerHeight;
    if (r.bottom < -vh || r.top > vh * 2) return;
    const span = r.height - vh, p = span > 0 ? clamp01(-r.top / span) : 0;
    let acc = 0, cur = st.scenes.length - 1, q = 1;
    for (let i = 0; i < st.scenes.length; i++) { const w = st.scenes[i].w / st.total; if (p < acc + w) { cur = i; q = (p - acc) / w; break; } acc += w; }
    // the first scene starts to play while the story is still arriving, so it never opens on an empty desk
    if (cur === 0) { const pre = clamp01((vh - r.top) / vh); q = pre * .3 + q * .7; }
    else q = .035 + q * .965;   // a scene opens with its headline already arriving: no empty desk between scenes
    setCur(st, cur);
    drive(st.scenes[cur], q);
    if (st.prog) st.prog.style.setProperty('--sp', p.toFixed(4));
  }

  // phones: one scene plays once. It counts drawn frames, not wall time: a tab that was hidden, or a window
  // that is not painting, waits and then goes on from where it was. It never jumps to the end unseen.
  function play(st, sc) {
    if (sc.done) return;
    sc.done = true;
    const ms = 1500 + sc.w * 1700; let last = null, t = 0;
    const tick = now => {
      if (st.dead || st.mode !== 'flow' || sc.held) return;
      if (last !== null) t += Math.min(now - last, 100);
      last = now;
      const p = Math.min(1, t / ms);
      drive(sc, p);
      if (p < 1) W.requestAnimationFrame(tick);
    };
    W.requestAnimationFrame(tick);
  }

  function setMode(st) {
    const m = !anim() || !canWatch ? 'static' : st.pin && mq.matches ? 'pin' : 'flow';
    if (m === st.mode) return;
    st.mode = m;
    st.el.classList.toggle('is-pin', m === 'pin');
    if (st.io) { st.io.disconnect(); st.io = null; }
    if (st.poll) { clearInterval(st.poll); st.poll = 0; }
    setCur(st, -1);
    if (st.prog) st.prog.style.removeProperty('--sp');
    if (m === 'static') { st.scenes.forEach(sc => drive(sc, 1)); return; }
    if (m === 'pin') { st.el.style.setProperty('--len', (st.total * st.len).toFixed(2)); st.scenes.forEach(sc => drive(sc, 0)); update(st); return; }
    // narrow or short windows: no pinning. Each scene plays once when it comes into view.
    st.scenes.forEach(sc => drive(sc, sc.held ? sc.p : sc.done ? 1 : 0));
    if (TIMER) {
      st.poll = setInterval(() => {
        st.scenes.forEach(sc => { if (sc.done || sc.held) return; const r = sc.el.getBoundingClientRect(); if (r.top < W.innerHeight * .82 && r.bottom > W.innerHeight * .18) play(st, sc); });
        if (st.scenes.every(sc => sc.done)) { clearInterval(st.poll); st.poll = 0; }
      }, 200);
      return;
    }
    st.io = new IntersectionObserver(es => es.forEach(e => {
      // "in view" = 18% of the scene, or (for a scene taller than the window) a third of the window
      if (!e.isIntersecting || (e.intersectionRatio < .18 && e.intersectionRect.height < W.innerHeight * .34)) return;
      const sc = st.scenes.find(x => x.el === e.target);
      st.io.unobserve(e.target);
      if (sc && !sc.held) play(st, sc);
    }), { threshold: [0, .18, .4] });
    st.scenes.forEach(sc => { if (!sc.done) st.io.observe(sc.el); });
  }

  function onScroll() { if (!ticking) { ticking = true; W.requestAnimationFrame(() => { ticking = false; live.forEach(update); }); } }
  function refresh() { live.forEach(st => { setMode(st); update(st); }); }
  function bind() {
    if (bound) return; bound = true;
    W.addEventListener('scroll', onScroll, { passive: true });
    W.addEventListener('resize', refresh, { passive: true });
    // motion can be switched off while the page is open (the "anim" class goes): show every final state at once
    if ('MutationObserver' in W) new MutationObserver(() => { if (anim() !== wasAnim) { wasAnim = anim(); refresh(); } }).observe(H, { attributes: true, attributeFilter: ['class'] });
  }

  // hold scene i at progress p (for checking a scene by eye or in a test). pose() with no number lets go.
  function pose(st, i, p, stay) {
    st.scenes.forEach(sc => { sc.held = false; });
    if (i == null) { st.hold = null; if (st.mode === 'flow') st.scenes.forEach(sc => drive(sc, sc.done ? 1 : 0)); update(st); return; }
    i = Math.min(st.scenes.length - 1, Math.max(0, Math.round(i))); p = clamp01(p == null ? 1 : Number(p));
    const sc = st.scenes[i];
    st.hold = { i, p };
    if (st.mode === 'pin') {
      const r = st.el.getBoundingClientRect(), span = r.height - W.innerHeight;
      let acc = 0; for (let k = 0; k < i; k++) acc += st.scenes[k].w;
      if (!stay) W.scrollTo(0, r.top + W.scrollY + span * (acc + sc.w * .5) / st.total);
      update(st);
      if (st.prog) st.prog.style.setProperty('--sp', ((acc + sc.w * p) / st.total).toFixed(4));
    } else {
      sc.held = true; sc.done = true;
      if (st.mode === 'flow') drive(sc, p);
      if (!stay) sc.el.scrollIntoView({ block: 'start' });
    }
  }

  function unmount(st) {
    const i = live.indexOf(st); if (i < 0) return;
    live.splice(i, 1); st.dead = true;
    if (st.io) st.io.disconnect();
    if (st.poll) clearInterval(st.poll);
    if (st.built) { st.el.remove(); return; }
    // a hand-written story stays on the page, at rest
    st.el.classList.remove('is-pin'); setCur(st, -1);
    st.scenes.forEach(sc => drive(sc, 1));
    st.el.voxStory = null;
  }

  /* Vox.story(container, opts): mount a story. Returns a handle, or null when there is nothing to mount.
     opts.scenes   [['intro', {...}], ...]: the story is built from data and added inside the container.
                   Left out: the container itself is the story and its <section class="scene"> are used as they are.
     opts.title    the name in the top bar (and the label a screen reader hears)
     opts.mark     1 to 3 letters for the round paper mark. opts.photo: a real photo instead
     opts.key      the story gets id="story-<key>"
     opts.close    true or a label: a Close button that removes the story. opts.onClose(handle) runs after it
     opts.length   screens of scroll for each 1.0 of scene weight when pinned (default .92)
     opts.pin      false: never pin, always play scene by scene
     opts.level    2, 3 or 4: the heading level of scene headlines (default 3) */
  function story(container, opts = {}) {
    if (typeof container === 'string') container = $(container);
    if (!container) { warn('Vox.story: no container'); return null; }
    let el, built = false;
    const title = opts.title || container.dataset.title || '', mark = opts.mark || container.dataset.mark || initials(title), photo = opts.photo || container.dataset.photo || '';
    const close = opts.close ? (opts.close === true ? 'Close' : String(opts.close)) : '';
    const bar = `<header class="story__bar">${title || photo ? `<p class="story__who">${photo ? `<img src="${esc(photo)}" alt="" width="64" height="64">` : mark ? `<span class="story__mark" aria-hidden="true">${esc(mark)}</span>` : ''}<span>${esc(title)}</span></p>` : ''}<span class="story__prog" aria-hidden="true"><i></i></span>${close ? `<button class="story__close" type="button">${esc(close)}</button>` : ''}</header>`;

    if (Array.isArray(opts.scenes)) {
      const tag = 'h' + ([2, 3, 4].includes(opts.level) ? opts.level : 3), n = opts.scenes.length;
      const html = opts.scenes.map((s, i) => {
        const type = Array.isArray(s) ? s[0] : s && s.type, d = (Array.isArray(s) ? s[1] : s) || {};
        if (!SCENES[type]) { warn('no scene builder called "' + type + '". Add one with Vox.scene.register().'); return ''; }
        return SCENES[type](d, { story: opts, title, mark, photo, tag, i, n });
      }).join('');
      el = D.createElement('article');
      el.className = 'story';
      if (opts.key) el.id = 'story-' + opts.key;
      if (title) el.setAttribute('aria-label', title);
      el.innerHTML = `<div class="story__pin"><div class="story__stage">${bar}${html}</div></div>`;
      container.appendChild(el);
      built = true;
    } else {
      // hand-written scenes: wrap them in the pin and the stage, add the bar, leave the scenes as they are
      el = container;
      if (el.voxStory) return el.voxStory;
      if (!$('.scene', el)) { warn('Vox.story: no scenes in', el); return null; }
      el.classList.add('story');
      if (title && !el.hasAttribute('aria-label')) el.setAttribute('aria-label', title);
      if (!$('.story__stage', el)) {
        const pinEl = D.createElement('div'), stage = D.createElement('div');
        pinEl.className = 'story__pin'; stage.className = 'story__stage';
        while (el.firstChild) stage.appendChild(el.firstChild);
        pinEl.appendChild(stage); el.appendChild(pinEl);
      }
      if (!$('.story__bar', el)) $('.story__stage', el).insertAdjacentHTML('afterbegin', bar);
      $$('.scene', el).forEach(sc => {
        if ($(':scope > .scene__in', sc)) return;
        const inn = D.createElement('div'); inn.className = 'scene__in';
        while (sc.firstChild) inn.appendChild(sc.firstChild);
        sc.appendChild(inn);
      });
    }
    if (Vox.paper) Vox.paper(el); else warn('Vox.paper is missing: load vox.js before vox-scenes.js. Paper pieces stay uncut.');

    const scenes = $$('.scene', el).map(sceneState);
    if (!scenes.length) { if (built) el.remove(); warn('Vox.story: the story has no scenes'); return null; }
    scenes[scenes.length - 1].el.classList.add('is-last');
    // the counters move; a screen reader gets the final number instead
    scenes.forEach(sc => sc.cnt.forEach(c => { if (c.el.getAttribute('aria-hidden')) return; const sr = D.createElement('span'); sr.className = 'sr-only'; sr.textContent = c.el.textContent; c.el.after(sr); c.el.setAttribute('aria-hidden', 'true'); }));
    const st = {
      el, container, built, scenes, total: scenes.reduce((a, x) => a + x.w, 0), mode: null, io: null, poll: 0, hold: null, dead: false,
      prog: $('.story__prog i', el), len: Number(opts.length || el.dataset.length) || .92,
      pin: opts.pin !== false && el.dataset.pin !== 'off' && container.dataset.pin !== 'off'
    };
    if (st.pin && !stickyOk(el)) st.pin = false;
    const handle = st.handle = {
      el, scenes: scenes.map(s => s.el),
      get mode() { return st.mode; },
      update() { setMode(st); update(st); },
      pose(i, p) { pose(st, i, p); },
      show() { W.scrollTo(0, el.getBoundingClientRect().top + W.scrollY + 2); update(st); },
      unmount() { unmount(st); }
    };
    if (!built) el.voxStory = handle;
    const x = $('.story__close', el);
    if (x && built) x.addEventListener('click', () => {
      const y = container.getBoundingClientRect().top + W.scrollY;
      unmount(st);
      W.scrollTo(0, Math.max(0, y - W.innerHeight * .4));   // back to what stood just above the story
      if (typeof opts.onClose === 'function') opts.onClose(handle);
    });
    live.push(st);
    bind();
    setMode(st);
    if (POSE) pose(st, Number(POSE[1]), Number(POSE[2]), live.length > 1);   // the page goes to the first story only
    return handle;
  }

  // mount every hand-written story under root. A story can also carry its data:
  // <div data-vox-story><script type="application/json">{ "title": "...", "scenes": [...] }</script></div>
  function auto(root = D) {
    return $$('[data-vox-story]', root).map(el => {
      if (el.voxStory) return el.voxStory;
      if (el.dataset.voxStory === 'done') return null;
      const data = $(':scope > script[type="application/json"]', el);
      if (!data) return story(el);
      let opts = null;
      try { opts = JSON.parse(data.textContent); } catch (e) { warn('the JSON in this story does not parse', el, e); }
      el.dataset.voxStory = 'done';
      return opts ? story(el, opts) : null;
    }).filter(Boolean);
  }

  // look for timing mistakes in every scene under root. Returns the list and prints each one to the console.
  function check(root = D) {
    const out = [];
    $$('.scene', root).forEach(scene => {
      const last = scene.classList.contains('is-last');
      $$('.fx, .pen path, .mb', scene).forEach(el => {
        const cs = getComputedStyle(el), at = parseFloat(cs.getPropertyValue('--at')), d = parseFloat(cs.getPropertyValue('--d'));
        if (!isFinite(at) || !isFinite(d)) return;
        const end = at + d;
        let why = '';
        if (d <= 0) why = '--d must be above 0';
        else if (at < 0) why = '--at must be 0 or more';
        else if (end > 1.0001) why = 'never finishes: --at + --d is ' + end.toFixed(2) + ', over 1';
        else if (end > .9401 && !last) why = 'finishes at ' + end.toFixed(2) + ', after the pinned scene starts to leave (.94)';
        if (why) out.push({ el, scene, at, d, why });
      });
    });
    out.forEach(o => warn(o.why, o.el));
    return out;
  }

  story.live = () => live.map(st => st.handle);
  story.auto = auto;
  story.check = check;
  Vox.story = story;
  Vox.scene = {
    register(name, fn) { if (typeof fn !== 'function') { warn('Vox.scene.register: the builder must be a function'); return; } SCENES[name] = fn; },
    list: () => Object.keys(SCENES),
    wrap, text, cnt, cut, cards, pic, sticker, slip, esc, num, rng
  };

  auto();
})();
