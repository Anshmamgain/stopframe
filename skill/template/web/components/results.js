/* ============================================================================
 UI_Results(host, opts) : end-to-end results dashboard, 'TARGETS · first 90 days'
 ----------------------------------------------------------------------------
 opts: { w, h, offAt }     host size in px (recommended 1760 x 960)
                           offAt (optional): local time the 'Flyer maker' row
                           (row 5, no lift) is switched off by its own toggle
 duration: ~9 s (holds its final state after 9 s; lt < 0 shows the opening state)
 Demo data: the fictional Acme Robotics rollout (re-dress it for a real film). No third-party logos.
 cue times (local seconds):
   0.3-3.2  six KPI tiles flip before -> target one by one (0.45 s stagger):
            reply after 6 p.m. (< 1 min) · rep time on stock lists · quote below
            floor · lapsed customers flagged (counts 0 -> 250) · tenders caught ·
            manual stock counts (8 -> 1 a month)
   0.5-6.0  'Hours returned to the team per week' draws weeks 1 -> 13,
            go-live flags pop at W2 stock-list feed / W6 Price Desk / W8 Lead Desk
   2.4-4.5  systems -> P&L table: 'switch off if no lift' toggles arm row by row
   6.6-7.5  lift checks tick in (keep) on the live systems
   offAt    Flyer maker toggle flips off (.25 s), status -> OFF, row greys (+.35)
 rowRect(i) -> {x, y, w, h} of table row i in the UI's own px (for anchoring)
 Pure function of lt.
============================================================================ */
function UI_Results(host, opts) {
  opts = opts || {};
  const W = opts.w || 1760, H = opts.h || 960;

  if (!document.getElementById('rs-css')) {
    const s = document.createElement('style'); s.id = 'rs-css';
    s.textContent = `
.rs-hd{position:absolute;left:0;right:0;top:44px;height:72px;display:flex;align-items:center;gap:14px;padding:0 24px;border-bottom:1px solid var(--faint);background:#fff}
.rs-logo{width:34px;height:34px;border-radius:10px;background:linear-gradient(140deg,#FF8A5C,#FF5B2E 60%,#E8481E);display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(255,91,46,.3);flex:none}
.rs-t1{font:700 22px IT,sans-serif;letter-spacing:-.02em;white-space:nowrap}
.rs-t2{font:500 15px IT,sans-serif;color:var(--mute);padding-left:14px;border-left:1px solid var(--line);white-space:nowrap}
.rs-tgt{display:flex;align-items:center;gap:10px;font:700 15px JBM,monospace;letter-spacing:.14em;color:#fff;background:var(--acc);padding:9px 16px;border-radius:10px;white-space:nowrap;box-shadow:0 6px 18px rgba(255,91,46,.28)}
.rs-seg{display:flex;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.rs-seg span{font:500 15px IT,sans-serif;padding:7px 14px;color:var(--mute);white-space:nowrap}
.rs-seg span.on{background:var(--ink);color:#fff;font-weight:600}
.rs-sb{font:500 13px JBM,monospace;color:var(--mute);white-space:nowrap}
.rs-kpi{position:absolute;background:#fff;border:1px solid var(--line);border-radius:14px;overflow:hidden}
.rs-kl{position:absolute;left:18px;right:46px;top:14px;height:42px;font:600 16px IT,sans-serif;letter-spacing:-.01em;line-height:21px;display:flex;align-items:flex-start;gap:8px}
.rs-kl img,.rs-kl span{margin-top:2px}
.rs-kc{position:absolute;left:18px;font:500 13px JBM,monospace;letter-spacing:.1em;text-transform:uppercase;white-space:nowrap}
.rs-kb{position:absolute;left:18px;font:500 18px IT,sans-serif;color:rgba(20,20,23,.5);white-space:nowrap}
.rs-ka{position:absolute;left:18px;font:700 36px IT,sans-serif;letter-spacing:-.035em;white-space:nowrap;line-height:40px;font-variant-numeric:tabular-nums}
.rs-ka small{font-size:20px;font-weight:600;letter-spacing:-.01em;color:rgba(20,20,23,.55);margin-left:4px}
.rs-pn{position:absolute;background:#fff;border:1px solid var(--line);border-radius:14px;overflow:hidden}
.rs-ph{position:absolute;left:20px;right:20px;top:0;height:52px;display:flex;align-items:center;gap:12px;border-bottom:1px solid var(--faint)}
.rs-ph .t{font:700 17px IT,sans-serif;letter-spacing:-.01em;white-space:nowrap}
.rs-ph .r{margin-left:auto;display:flex;align-items:center;gap:10px}
.rs-lg{display:flex;align-items:center;gap:6px;font:500 13px JBM,monospace;color:var(--mute);white-space:nowrap}
.rs-lg i{width:10px;height:10px;border-radius:3px;display:inline-block}
.rs-tr{position:absolute;left:12px;right:12px;border-radius:10px;display:flex;align-items:center}
.rs-tr .c{position:absolute;top:50%;transform:translateY(-50%)}
.rs-nm{font:600 16px IT,sans-serif;white-space:nowrap}
.rs-pl{display:inline-flex;align-items:center;gap:7px;font:600 15px IT,sans-serif;padding:5px 11px;border-radius:8px;white-space:nowrap}
.rs-tg{width:46px;height:26px;border-radius:13px;background:rgba(20,20,23,.14);position:relative;flex:none}
.rs-tg i{position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 2px 5px rgba(20,20,23,.25)}
`;
    document.head.appendChild(s);
  }
  const ACC = '#FF5B2E', OK = '#22A06B', INFO = '#3B82F6', VIO = '#7C5CFF', WARN = '#F5A524', ERR = '#E5484D', CHAT = '#4F5BD5';
  // neutral marks, no third-party logos: chat, sheet, erp, crm, mail. A real film that names a product swaps in its
  // official SVG from assets/logos/ here.
  const MARK = (h, bg, path) => `<span style="display:inline-flex;flex:none;width:${h}px;height:${h}px;border-radius:${Math.round(h * .26)}px;background:${bg};align-items:center;justify-content:center;vertical-align:middle"><svg width="${Math.round(h * .68)}" height="${Math.round(h * .68)}" viewBox="0 0 16 16" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${path}</svg></span>`;
  const GLYPH = {
    chat: [CHAT, '<path d="M8 2.2c-3.3 0-5.8 2.2-5.8 5 0 1.3.6 2.5 1.6 3.4l-.5 2.6 2.7-1.1c.6.2 1.3.3 2 .3 3.3 0 5.8-2.2 5.8-5.1S11.3 2.2 8 2.2z"/>'],
    sheet: [OK, '<rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><path d="M2.5 6.5h11M2.5 10h11M6.5 2.5v11"/>'],
    erp: [INFO, '<ellipse cx="8" cy="3.9" rx="5" ry="2"/><path d="M3 3.9v8.2c0 1.1 2.2 2 5 2s5-.9 5-2V3.9M3 8c0 1.1 2.2 2 5 2s5-.9 5-2"/>'],
    crm: [ACC, '<circle cx="8" cy="5.4" r="2.8"/><path d="M2.7 14.2c.6-2.9 2.7-4.4 5.3-4.4s4.7 1.5 5.3 4.4"/>'],
    mail: [VIO, '<rect x="2" y="3.5" width="12" height="9" rx="1.5"/><path d="M2.5 4.5L8 8.8l5.5-4.3"/>'],
  };
  const LG = (n, h) => MARK(h, GLYPH[n][0], GLYPH[n][1]);

  // ---------- chrome ----------
  const win = $('div', 'win', host, null, `left:0;top:0;width:${W}px;height:${H}px`);
  $('div', 'bar', win, '<i></i><i></i><i></i><span class="ttl">acme / results / p-and-l</span>');
  $('div', 'rs-hd', win, `<div class="rs-logo"><svg width="18" height="18" viewBox="0 0 18 18"><rect x="2" y="9" width="3.2" height="7" rx="1" fill="#fff"/><rect x="7.4" y="5.5" width="3.2" height="10.5" rx="1" fill="#fff"/><rect x="12.8" y="2" width="3.2" height="14" rx="1" fill="#fff"/></svg></div>
    <div class="rs-t1">Results</div><div class="rs-t2">Acme Robotics · every system tied to a P&amp;L line</div>
    <div style="flex:1"></div>
    <span class="rs-tgt"><svg width="16" height="16" viewBox="-8 -8 16 16"><circle r="6.5" fill="none" stroke="#fff" stroke-width="1.8"/><circle r="3" fill="none" stroke="#fff" stroke-width="1.8"/><circle r=".9" fill="#fff"/></svg>TARGETS · FIRST 90 DAYS</span>
    <div class="rs-seg"><span>30 d</span><span>60 d</span><span class="on">90 d</span></div>
    <span class="rs-sb" style="display:flex;align-items:center;gap:8px">reviewed weekly with the COO</span>`);

  const PAD = 24, KG = 14, KY = 132, KH = 186;
  const KW = (W - PAD * 2 - KG * 5) / 6;
  const KPI = [
    { l: 'Reply to a chat enquiry after 6 p.m.', lg: 'chat', b: 'next morning', a: '< 1', u: 'min', num: 0 },
    { l: 'Rep time spent sending stock lists by hand', lg: 'sheet', b: '1 hr / day', a: '0', u: 'hrs / day', num: 0 },
    { l: 'Approval for a quote below the price floor', b: 'up to 1 day', a: 'minutes', u: '', num: 0 },
    { l: 'Lapsed customers flagged by a system', b: 'none', a: 250, u: '', num: 1 },
    { l: 'Public tenders the team hears about in time', b: 'a few', a: 'every one', u: 'daily', num: 0 },
    { l: 'Manual stock counts per month', b: '8 a month', a: 1, u: 'a month', num: 2, n0: 8 },
  ];
  const kpiEls = KPI.map((k, i) => {
    const d = $('div', 'rs-kpi', win, `<div class="rs-kl">${k.lg ? LG(k.lg, 18) : ''}<div>${k.l}</div></div>
      <div class="rs-kc" style="top:64px;color:var(--mute)">before</div>
      <div class="rs-kb" style="top:82px"><span class="bv" style="position:relative">${k.b}<i class="st" style="position:absolute;left:-2px;top:52%;height:2px;width:0;background:${ERR}"></i></span></div>
      <div class="rs-kc tl" style="top:116px;color:${ACC};display:flex;align-items:center;gap:6px"><svg width="10" height="10" viewBox="0 0 10 10"><path d="M1 5h7M5 1.5L8.5 5 5 8.5" stroke="${ACC}" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>target</div>
      <div class="sk" style="position:absolute;left:18px;top:140px;width:${Math.round(KW * .5)}px;height:28px;border-radius:7px;background:linear-gradient(90deg,rgba(20,20,23,.06),rgba(20,20,23,.11),rgba(20,20,23,.06));background-size:300% 100%"></div>
      <div class="rs-ka" style="top:134px"><span class="av"></span><small class="au">${k.u}</small></div>
      <div class="ck" style="position:absolute;right:14px;top:14px;width:24px;height:24px;border-radius:50%;background:rgba(34,160,107,.12);display:flex;align-items:center;justify-content:center"><svg width="12" height="10" viewBox="0 0 12 10"><path d="M1 5l3 3 7-7" stroke="${OK}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`,
      `left:${PAD + i * (KW + KG)}px;top:${KY}px;width:${KW}px;height:${KH}px`);
    return { d, sk: d.querySelector('.sk'), st: d.querySelector('.st'), bv: d.querySelector('.bv'), tl: d.querySelector('.tl'), ka: d.querySelector('.rs-ka'), av: d.querySelector('.av'), au: d.querySelector('.au'), ck: d.querySelector('.ck') };
  });
  const KT = i => .3 + i * .45; // tile flip start

  // ---------- chart ----------
  const LY = KY + KH + 16, LH = H - 20 - LY;
  const CWID = Math.round((W - PAD * 2 - 16) * .47), TX = PAD + CWID + 16, TWID = W - PAD - TX;
  const ch = $('div', 'rs-pn', win, `<div class="rs-ph"><span class="t">Hours returned to the team per week</span><span class="r rs-sb">weeks 1–13 · target curve</span></div>
      <div style="position:absolute;right:24px;top:72px;display:grid;grid-template-columns:auto auto;gap:8px 18px">
      <span class="rs-lg"><i style="background:${INFO}"></i>sending stock lists</span><span class="rs-lg"><i style="background:${ACC}"></i>waiting on quote approval</span><span class="rs-lg"><i style="background:${VIO}"></i>following up leads</span></div>`,
    `left:${PAD}px;top:${LY}px;width:${CWID}px;height:${LH}px`);
  const big = $('div', '', ch, `<div style="display:flex;align-items:baseline;gap:10px"><span class="bn" style="font:700 46px IT,sans-serif;letter-spacing:-.04em;font-variant-numeric:tabular-nums">0</span><span style="font:600 20px IT,sans-serif;color:var(--mute)">h / week</span><span class="bw pillS st-acc" style="margin-left:6px">W1</span></div><div class="rs-sb" style="margin-top:2px">≈ <b class="fte" style="color:#141417;font-weight:600">0.0</b> full-time people back on selling</div>`, 'position:absolute;left:24px;top:68px');
  const bigN = big.querySelector('.bn'), bigW = big.querySelector('.bw'), fteEl = big.querySelector('.fte');
  const GX0 = 72, GX1 = CWID - 28, GY0 = 170, GY1 = LH - 50; // plot area inside panel
  const YMAX = 200;
  const WEEKS = 13;
  // layers, in go-live order: stock lists (W2), quote approvals (Price Desk, W6), lead follow-up (Lead Desk, W8)
  const LAY = [
    { c: INFO, v: [0, 6, 16, 28, 40, 52, 63, 72, 80, 86, 90, 93, 95] },
    { c: ACC, v: [0, 0, 0, 0, 0, 5, 9, 12, 14, 16, 17, 18, 18] },
    { c: VIO, v: [0, 0, 0, 0, 0, 0, 0, 6, 14, 22, 28, 32, 35] },
  ];
  const TOT = Array.from({ length: WEEKS }, (_, w) => LAY.reduce((s, l) => s + l.v[w], 0));
  const xw = w => GX0 + (w / (WEEKS - 1)) * (GX1 - GX0);
  const yv = v => GY1 - (v / YMAX) * (GY1 - GY0);
  const cum = LAY.map((_, li) => Array.from({ length: WEEKS }, (_, w) => LAY.slice(0, li + 1).reduce((s, l) => s + l.v[w], 0)));
  // smooth path through points (monotone-ish cardinal)
  const smooth = pts => { let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`; for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]; const k = .18; d += ` C${(p1[0] + (p2[0] - p0[0]) * k).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) * k).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) * k).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) * k).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`; } return d; };
  const smoothBack = pts => { const r = pts.slice().reverse(); return smooth(r).replace(/^M/, 'L'); };
  let svg = `<svg width="${CWID}" height="${LH}" style="position:absolute;left:0;top:0"><defs><clipPath id="rsclip"><rect class="cr" x="0" y="0" width="0" height="${LH}"/></clipPath>`;
  LAY.forEach((l, i) => { svg += `<linearGradient id="rsg${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${l.c}" stop-opacity=".55"/><stop offset="1" stop-color="${l.c}" stop-opacity=".28"/></linearGradient>`; });
  svg += `</defs>`;
  for (let v = 0; v <= YMAX; v += 50) svg += `<line x1="${GX0}" x2="${GX1}" y1="${yv(v)}" y2="${yv(v)}" stroke="rgba(20,20,23,${v ? .07 : .2})" ${v ? 'stroke-dasharray="3 5"' : ''}/><text x="${GX0 - 14}" y="${yv(v) + 4.5}" text-anchor="end" style="font:500 13px JBM,monospace;fill:rgba(20,20,23,.5)">${v}</text>`;
  for (let w = 0; w < WEEKS; w++) svg += `<text x="${xw(w)}" y="${GY1 + 26}" text-anchor="middle" style="font:500 13px JBM,monospace;fill:rgba(20,20,23,.5)">W${w + 1}</text>`;
  svg += `<g clip-path="url(#rsclip)">`;
  for (let li = LAY.length - 1; li >= 0; li--) {
    const top = cum[li].map((v, w) => [xw(w), yv(v)]);
    const bot = li ? cum[li - 1].map((v, w) => [xw(w), yv(v)]) : top.map(p => [p[0], yv(0)]);
    svg += `<path d="${smooth(top)} ${smoothBack(bot)} Z" fill="url(#rsg${li})"/>`;
    svg += `<path d="${smooth(top)}" fill="none" stroke="${LAY[li].c}" stroke-width="${li === LAY.length - 1 ? 3 : 1.5}" stroke-opacity="${li === LAY.length - 1 ? 1 : .8}"/>`;
  }
  svg += `</g><line class="hl" x1="0" x2="0" y1="${GY0 - 10}" y2="${GY1}" stroke="rgba(20,20,23,.35)" stroke-dasharray="3 4"/><circle class="hd" r="6" fill="#fff" stroke="#141417" stroke-width="3"/></svg>`;
  const chSvg = $('div', '', ch, svg, 'position:absolute;inset:0');
  const clipR = chSvg.querySelector('.cr'), headDot = chSvg.querySelector('.hd'), headLine = chSvg.querySelector('.hl');
  const headLbl = $('div', '', ch, '', `position:absolute;font:700 15px JBM,monospace;background:#141417;color:#fff;padding:4px 9px;border-radius:7px;white-space:nowrap`);
  // go-live flags
  // [week index, label, colour, label side]: W6 and W8 sit 2 weeks apart, so the Price Desk label hangs left of its line, one step up
  const FLAGS = [[1, 'Stock-list feed live', INFO, 0], [5, 'Price Desk live', ACC, 1], [7, 'Lead Desk live', VIO, 0]];
  const flagEls = FLAGS.map(f => $('div', '', ch, `<div style="position:absolute;left:0;bottom:0;width:2px;height:${GY1 - yv(TOT[f[0]]) + 14}px;background:${f[2]};opacity:.7;transform:translateX(-1px)"></div><div style="position:absolute;${f[3] ? 'right:1px;bottom:40px;border-radius:6px 0 0 6px' : 'left:-1px;bottom:10px;border-radius:0 6px 6px 0'};font:600 13px JBM,monospace;color:#fff;background:${f[2]};padding:3px 8px;white-space:nowrap;box-shadow:0 2px 8px rgba(20,20,23,.15)">${f[1]}</div>`, `position:absolute;left:${xw(f[0])}px;top:${GY1}px;width:0;height:0`));
  const CH0 = .5, CHW = .46; // chart timing: week w revealed at CH0 + w*CHW

  // ---------- systems table ----------
  const tb = $('div', 'rs-pn', win, `<div class="rs-ph"><span class="t">Systems → P&amp;L</span><span class="rs-sb">every line has an owner and a kill switch</span></div>`, `left:${TX}px;top:${LY}px;width:${TWID}px;height:${LH}`);
  tb.style.height = LH + 'px';
  const COLX = [20, 290, 522, TWID - 254];
  $('div', '', tb, `<span style="position:absolute;left:${COLX[0]}px">system</span><span style="position:absolute;left:${COLX[1]}px">p&amp;l line</span><span style="position:absolute;left:${COLX[2]}px">status</span><span style="position:absolute;left:${COLX[3]}px">switch off if no lift</span>`, `position:absolute;left:12px;right:12px;top:66px;height:18px;font:500 13px JBM,monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--mute)`);
  const PL = {
    orders: ['reorders', INFO, '<svg width="14" height="14" viewBox="0 0 14 14"><path d="M2.5 7a4.5 4.5 0 0 1 8-2.8M11.5 7a4.5 4.5 0 0 1-8 2.8M10.8 1.8v2.6H8.2M3.2 12.2V9.6h2.6" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'],
    won: ['deals won', VIO, '<svg width="14" height="14" viewBox="0 0 14 14"><path d="M2 10l3.5-3.5 2.5 2.5L12 4.5M8.5 4.5H12V8" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'],
    deals: ['deals recovered', OK, '<svg width="14" height="14" viewBox="0 0 14 14"><path d="M2 10l3.5-3.5 2.5 2.5L12 4.5M8.5 4.5H12V8" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'],
    margin: ['margin protected', ACC, '<svg width="14" height="14" viewBox="0 0 14 14"><path d="M7 1.5l5 2v3.7c0 3-2.2 4.8-5 5.8-2.8-1-5-2.8-5-5.8V3.5z" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round"/></svg>'],
  };
  // day-90 state, in go-live order (W2 stock-list feed · W6 Price Desk · W8 Lead Desk · win-back in build · Tender Scout next).
  // row 5 is the low-stakes example of the kill switch (switched off by opts.offAt)
  const ROWS = [
    { n: 'Stock-list feed', lg: ['sheet', 'chat'], s: 'daily stock list to 300 resellers', pl: 'orders', m: 'reorders from stock-list sends', st: 'live', on: 1, lift: 'lift +6% · keep', ck: 0 },
    { n: 'Price Desk', lg: ['erp', 'chat'], s: 'floor per SKU + market price', pl: 'margin', m: 'margin lost below floor', st: 'live', on: 1, lift: 'lift +0.8 pt · keep', ck: 1 },
    { n: 'Lead Desk', lg: ['chat', 'mail', 'crm'], s: 'trade-show scans, web forms and chat', pl: 'won', m: 'first orders from new leads', st: 'live', on: 1, lift: 'lift +18% · keep', ck: 2 },
    { n: 'Win-back', lg: ['crm', 'chat'], s: '250 past customers who stopped ordering', pl: 'deals', m: 'reorders from past customers', st: 'in build', on: 1, lift: 'lift check after week 13' },
    { n: 'Tender Scout', lg: ['chat', 'crm'], s: 'public tenders, matched daily', pl: 'won', m: 'bids from matched tenders', st: 'next', on: 0, lift: 'starts after day 90' },
    { n: 'Flyer maker', lg: ['chat'], s: 'new-stock flyers to resellers', pl: 'orders', m: 'reorders from flyer sends', st: 'live', on: 1, lift: 'no lift in 4 weeks', off: 1 },
  ];
  const RY = 94, RP = Math.floor((LH - RY - 12) / ROWS.length), RH = RP - 8;
  const stCls = { live: 'st-ok', 'in build': 'st-warn', next: 'st-idle', off: 'st-err' };
  const rowEls = ROWS.map((r, i) => {
    const p = PL[r.pl];
    const d = $('div', 'rs-tr', tb, `
      <div class="c" style="left:${COLX[0] - 12}px"><div class="rs-nm" style="display:flex;align-items:center;gap:7px">${r.n}<span style="display:flex;align-items:center;gap:5px;margin-left:4px">${r.lg.map(n => LG(n, 20)).join('')}</span></div><div class="rs-sb" style="margin-top:4px;white-space:normal;width:${COLX[1] - COLX[0] - 22}px;line-height:16px">${r.s}</div></div>
      <div class="c" style="left:${COLX[1] - 12}px"><span class="rs-pl" style="color:${p[1]};background:${p[1]}1A">${p[2]}${p[0]}</span><div class="rs-sb" style="margin-top:5px">${r.m}</div></div>
      <div class="c" style="left:${COLX[2] - 12}px"><span class="pillS ${stCls[r.st]}"><i style="width:7px;height:7px;border-radius:50%;background:currentColor;display:inline-block"></i><span class="stx">${r.st}</span></span></div>
      <div class="c" style="left:${COLX[3] - 12}px;display:flex;align-items:center;gap:12px"><span class="rs-tg"><i></i></span><span class="lf rs-sb" style="font-size:13px"></span></div>`,
      `top:${RY + i * RP}px;height:${RH}px;border:1px solid var(--faint)`);
    return { d, tg: d.querySelector('.rs-tg'), knob: d.querySelector('.rs-tg i'), lf: d.querySelector('.lf'), lfs: '', pill: d.querySelector('.pillS'), stx: d.querySelector('.stx'), nm: d.querySelector('.rs-nm'), sts: r.st };
  });
  const TG0 = 2.4, TGS = .42;

  const easeNum = (a, b, p) => a + (b - a) * p;

  function update(lt) {
    const t = lt;
    // KPI tiles
    KPI.forEach((k, i) => {
      const el = kpiEls[i], t0 = KT(i);
      const sp = E.io(P(t, t0, t0 + .4));             // strike
      const ap = E.out4(P(t, t0 + .3, t0 + .85));      // after value in
      el.st.style.width = `calc(${(sp * 100).toFixed(1)}% + 4px)`;
      el.st.style.opacity = sp > 0 ? 1 : 0;
      el.bv.style.color = sp > .5 ? 'rgba(20,20,23,.4)' : '';
      let txt;
      if (k.num === 1) txt = fmt(easeNum(0, k.a, E.out(P(t, t0 + .3, t0 + 1.4))));
      else if (k.num === 2) txt = String(Math.round(easeNum(k.n0 ?? 12, k.a, E.out(P(t, t0 + .3, t0 + 1.2)))));
      else txt = k.a;
      el.av.textContent = txt;
      el.sk.style.opacity = 1 - ap; el.sk.style.backgroundPosition = `${(100 - ((t * 70) % 200))}% 0`;
      el.ka.style.opacity = ap; el.ka.style.transform = `translateY(${(1 - ap) * 16}px)`;
      el.ka.style.color = ap > .02 && t < t0 + 1.8 ? `rgb(${Math.round(lerp(255, 20, P(t, t0 + .9, t0 + 1.8)))},${Math.round(lerp(91, 20, P(t, t0 + .9, t0 + 1.8)))},${Math.round(lerp(46, 23, P(t, t0 + .9, t0 + 1.8)))})` : '';
      el.tl.style.opacity = .3 + .7 * ap;
      const ck = E.soft(P(t, t0 + .7, t0 + 1.1));
      el.ck.style.transform = `scale(${ck})`; el.ck.style.opacity = clamp(ck);
      const gl = t >= t0 + .3 ? Math.exp(-(t - t0 - .3) * 1.6) : 0;
      el.d.style.borderColor = gl > .02 ? `rgba(255,91,46,${.2 + .6 * gl})` : '';
      el.d.style.boxShadow = gl > .02 ? `0 0 0 ${4 * gl}px rgba(255,91,46,${.14 * gl})` : '';
    });

    // chart reveal
    const wf = clamp((t - CH0) / CHW, 0, WEEKS - 1); // fractional week index
    const wi = Math.floor(wf), wfr = wf - wi;
    const xh = xw(wi) + (wi < WEEKS - 1 ? (xw(wi + 1) - xw(wi)) * E.io(wfr) : 0);
    clipR.setAttribute('width', t < CH0 ? GX0 - 2 : xh + 1);
    const vtot = wi < WEEKS - 1 ? lerp(TOT[wi], TOT[wi + 1], E.io(wfr)) : TOT[WEEKS - 1];
    const on = t >= CH0 - .2;
    // head y must follow the smoothed top edge: sample by linear interpolation is close enough visually; nudge with cubic ease
    const yh = yv(vtot);
    headDot.setAttribute('cx', xh.toFixed(1)); headDot.setAttribute('cy', yh.toFixed(1)); headDot.style.opacity = on ? 1 : 0;
    headLine.setAttribute('x1', xh.toFixed(1)); headLine.setAttribute('x2', xh.toFixed(1)); headLine.style.opacity = on ? 1 : 0;
    headLbl.textContent = `W${Math.min(WEEKS, Math.round(wf) + 1)} · ${Math.round(vtot)} h`;
    const leftSide = xh > GX0 + 150;
    headLbl.style.left = (leftSide ? xh - 12 : xh + 12) + 'px'; headLbl.style.top = (yh - 40) + 'px'; headLbl.style.opacity = on ? 1 : 0;
    headLbl.style.transform = `translateX(${leftSide ? -100 : 0}%)`;
    const vShow = on ? vtot : 0;
    bigN.textContent = fmt(vShow);
    bigW.textContent = `W${on ? Math.min(WEEKS, Math.round(wf) + 1) : 1}`;
    fteEl.textContent = (vShow / 40).toFixed(1);
    flagEls.forEach((f, i) => {
      const tf = CH0 + FLAGS[i][0] * CHW;
      const a = E.soft(P(t, tf - .1, tf + .35));
      f.style.opacity = clamp(a * 1.6); f.style.transform = `scale(${clamp(a, 0, 1.2)})`; f.style.transformOrigin = FLAGS[i][3] ? '100% 100%' : '0 100%';
    });

    // table toggles + lift
    const offAt = opts.offAt;
    ROWS.forEach((r, i) => {
      const el = rowEls[i], t0 = TG0 + i * TGS;
      const kOff = r.off && offAt != null ? E.io(P(t, offAt, offAt + .25)) : 0;
      const isOff = r.off && offAt != null && t >= offAt + .35;
      const k = r.on ? E.io(P(t, t0, t0 + .3)) * (1 - kOff) : 0;
      el.knob.style.left = (3 + 20 * k) + 'px';
      el.tg.style.background = k > .5 ? (r.st === 'live' ? OK : r.st === 'in build' ? '#E0A030' : 'rgba(20,20,23,.14)') : 'rgba(20,20,23,.14)';
      el.tg.style.boxShadow = k > .5 ? `0 0 0 ${4 * Math.exp(-(t - t0 - .3) * 3)}px rgba(34,160,107,.18)` : '';
      const rowGlow = t >= t0 ? Math.exp(-(t - t0) * 2.2) : 0;
      const offGlow = r.off && offAt != null && t >= offAt ? Math.exp(-(t - offAt) * 2.5) : 0;
      el.d.style.background = isOff ? `rgba(229,72,77,${.05 + .12 * offGlow})` : rowGlow > .02 ? `rgba(255,91,46,${.05 * rowGlow})` : '';
      el.d.style.opacity = isOff ? lerp(1, .62, E.out(P(t, offAt + .35, offAt + .9))) : '';
      // status pill flips to OFF on the switch
      const st = isOff ? 'off' : r.st;
      if (st !== el.sts) { el.sts = st; el.pill.className = 'pillS ' + stCls[st]; el.stx.textContent = st; }
      el.nm.style.textDecoration = isOff ? 'line-through' : '';
      // lift column text
      const liveCheck = r.st === 'live' && r.lift.includes('keep');
      const tl = 6.6 + (r.ck || 0) * .4;
      let s;
      if (!r.on) s = `<span style="color:rgba(20,20,23,.45)">${r.lift}</span>`;
      else if (isOff) s = `<span style="color:${ERR};font-weight:700">switched off</span>`;
      else if (k < .5 && !(r.off && kOff > 0)) s = '<span style="color:rgba(20,20,23,.4)">switch arming…</span>';
      else if (liveCheck && t >= tl) s = `<span style="color:${OK};font-weight:600">${r.lift}</span>`;
      else if (liveCheck) s = '<span>measuring lift…</span>';
      else s = `<span>${r.lift}</span>`;
      if (s !== el.lfs) { el.lfs = s; el.lf.innerHTML = s; }
      if (liveCheck) { const p = E.out(P(t, tl, tl + .35)); el.lf.style.transform = `translateX(${t >= tl ? (1 - p) * 6 : 0}px)`; el.lf.style.opacity = t >= tl ? p : 1; }
    });
  }
  // table row i in the UI's own px
  const rowRect = i => ({ x: TX + 12, y: LY + RY + i * RP, w: TWID - 24, h: RH });
  update(0);
  return { update, rowRect };
}
