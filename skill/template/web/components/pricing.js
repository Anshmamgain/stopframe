/* ============================================================================
 UI_PricingDesk(host, opts) : Price Desk, the rep's quote builder with a price floor and one-tap exceptions
 ----------------------------------------------------------------------------
 opts: { w, h }            host size in px (recommended 1600 x 900)
 duration: ~8 s (holds its final state after 8 s; lt < 0 shows the opening state)
 Demo data: the fictional Acme Robotics price desk, customer Example Foods Ltd (re-dress it for a real film).
 No third-party logos: the ERP, sheet and chat marks are neutral inline shapes.
 cue times (local seconds):
   0.15-1.1  rep types 'Gripper kit G2' in SKU search, results populate
   1.15      first result clicked: SKU card resolves (skeleton -> data)
   1.6-2.6   floor $152.00 (locked) + recommended $164.80 resolve, margin gauge fills
   1.9-3.2   live market scan: North $158 · South $169 · East $161 · West $174
   3.3       quote line filled at $164.80, sent on chat
   3.9       customer asks $149 (below floor)
   4.2-4.5   rep enters $149.00: red 'below floor' state
   4.75      'Request exception' clicked: card routes to the product manager
   4.9-6.6   approval timer runs to 2m 48s
   6.6       1-tap Approve: 'approved in 2m 48s' next to struck 'before: up to 1 day'
   7.0       approved price sent to the customer on chat
 Pure function of lt.
============================================================================ */
function UI_PricingDesk(host, opts) {
  opts = opts || {};
  const W = opts.w || 1600, H = opts.h || 900;

  if (!document.getElementById('pd-css')) {
    const s = document.createElement('style'); s.id = 'pd-css';
    s.textContent = `
.pd-hd{position:absolute;left:0;right:0;top:44px;height:60px;display:flex;align-items:center;gap:14px;padding:0 24px;border-bottom:1px solid var(--faint);background:#fff}
.pd-logo{width:32px;height:32px;border-radius:9px;background:linear-gradient(140deg,#FF8A5C,#FF5B2E 60%,#E8481E);display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(255,91,46,.3);flex:none}
.pd-t1{font:700 20px IT,sans-serif;letter-spacing:-.02em;white-space:nowrap}
.pd-t2{font:500 15px IT,sans-serif;color:var(--mute);padding-left:14px;border-left:1px solid var(--line);white-space:nowrap}
.pd-tabs{display:flex;gap:2px;margin-left:14px}
.pd-tab{font:500 15px IT,sans-serif;color:var(--mute);padding:7px 12px;border-radius:8px;white-space:nowrap;display:flex;align-items:center;gap:6px}
.pd-tab.on{color:var(--ink);background:rgba(20,20,23,.06);font-weight:600}
.pd-tab b{font:600 13px JBM,monospace;background:var(--acc);color:#fff;border-radius:6px;padding:0 6px;display:inline-block}
.pd-sp{flex:1}
.pd-sync{font:500 13px JBM,monospace;color:var(--mute);white-space:nowrap;display:flex;align-items:center;gap:8px}
.pd-sync i{width:8px;height:8px;border-radius:50%;background:var(--ok);display:inline-block}
.pd-me{display:flex;align-items:center;gap:10px;padding:5px 12px 5px 5px;border:1px solid var(--line);border-radius:999px;font:600 15px IT,sans-serif;white-space:nowrap}
.pd-me small{font:500 13px JBM,monospace;color:var(--mute)}
.pd-av{width:28px;height:28px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font:700 13px JBM,monospace;color:#fff;flex:none}
.pd-pn{position:absolute;background:#fff;border:1px solid var(--line);border-radius:14px;overflow:hidden}
.pd-ph{position:absolute;left:16px;right:16px;top:0;height:42px;display:flex;align-items:center;gap:10px;border-bottom:1px solid var(--faint)}
.pd-ph .t{font:600 15px IT,sans-serif;white-space:nowrap}
.pd-ph .m{font:500 13px JBM,monospace;color:var(--mute);white-space:nowrap}
.pd-ph .r{margin-left:auto;display:flex;align-items:center;gap:8px}
.pd-lbl{font:500 13px JBM,monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--mute);white-space:nowrap;display:flex;align-items:center;gap:7px}
.pd-mono{font-family:JBM,monospace}
.pd-row{position:absolute;left:8px;right:8px;height:46px;border-radius:10px;display:flex;align-items:center;gap:12px;padding:0 12px}
.pd-gl{width:34px;height:34px;border-radius:8px;background:var(--sub);border:1px solid var(--faint);display:flex;align-items:center;justify-content:center;flex:none}
.pd-nm{font:600 15px IT,sans-serif;white-space:nowrap}
.pd-sb{font:500 13px JBM,monospace;color:var(--mute);white-space:nowrap}
.pd-sk{position:absolute;border-radius:6px;background:linear-gradient(90deg,rgba(20,20,23,.06) 0%,rgba(20,20,23,.12) 50%,rgba(20,20,23,.06) 100%);background-size:300% 100%}
.pd-tile{position:absolute;background:#fff;border:1px solid var(--line);border-radius:14px;overflow:hidden}
.pd-val{font:700 32px JBM,monospace;letter-spacing:-.04em;white-space:nowrap;font-variant-numeric:tabular-nums}
.pd-chip{position:absolute;border:1px solid var(--line);border-radius:12px;background:var(--sub);overflow:hidden}
.pd-cc{font:600 13px JBM,monospace;padding:1px 6px;border-radius:5px;background:rgba(20,20,23,.07);color:rgba(20,20,23,.62)}
.pd-bub{position:absolute;max-width:380px;padding:8px 12px 7px;border-radius:12px;font:500 15px IT,sans-serif;line-height:20px;white-space:nowrap;box-shadow:0 1px 1px rgba(20,20,23,.06)}
.pd-bub .mt{display:block;text-align:right;font:500 13px JBM,monospace;color:rgba(20,20,23,.45);line-height:16px;margin-top:1px}
.pd-bub.in{left:14px;background:#fff;border:1px solid var(--faint);border-top-left-radius:4px}
.pd-bub.out{right:14px;background:#E8EAFD;border-top-right-radius:4px}
.pd-btn{display:inline-flex;align-items:center;gap:7px;font:600 15px IT,sans-serif;padding:0 14px;height:34px;border-radius:9px;white-space:nowrap}
.pd-exr{position:absolute;left:12px;right:12px;height:48px;border:1px solid var(--faint);border-radius:10px;display:flex;align-items:center;gap:12px;padding:0 14px;background:#fff}
`;
    document.head.appendChild(s);
  }
  const ACC = '#FF5B2E', OK = '#22A06B', ERR = '#E5484D', VIO = '#7C5CFF', INFO = '#3B82F6', CHAT = '#4F5BD5';
  const LOCK = (c = 'rgba(20,20,23,.5)') => `<svg width="12" height="13" viewBox="0 0 12 13" style="flex:none"><rect x="1" y="5.5" width="10" height="7" rx="1.8" fill="${c}"/><path d="M3.3 5.5V3.8a2.7 2.7 0 0 1 5.4 0v1.7" fill="none" stroke="${c}" stroke-width="1.5"/></svg>`;
  const SPARK = c => `<svg width="12" height="12" viewBox="0 0 12 12" style="flex:none"><path d="M6 0.5 L7.3 4.7 L11.5 6 L7.3 7.3 L6 11.5 L4.7 7.3 L0.5 6 L4.7 4.7Z" fill="${c}"/></svg>`;
  // the product: a two-finger robot gripper (drawn, not a photo)
  const SWITCH = (w = 22) => `<svg width="${w}" height="${w * .6}" viewBox="0 0 22 13"><rect x="7" y=".8" width="8" height="4.2" rx="1" fill="#fff" stroke="rgba(20,20,23,.5)"/><path d="M8.2 5v2.6L5.6 11.8M13.8 5v2.6l2.6 4.2" fill="none" stroke="rgba(20,20,23,.55)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="11" cy="2.9" r=".9" fill="#22A06B"/></svg>`;
  const CHECK = (c, w = 12) => `<svg width="${w}" height="${w * .8}" viewBox="0 0 12 10" style="flex:none"><path d="M1 5l3 3 7-7" stroke="${c}" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  // neutral marks, no third-party logos: 'erp' (the system of record), 'sheet' (a spreadsheet), 'chat' (the chat channel).
  // A real film that names a product swaps in its official SVG from assets/logos/ here.
  const MARK = (h, bg, path) => `<span style="display:inline-flex;flex:none;width:${h}px;height:${h}px;border-radius:${Math.round(h * .26)}px;background:${bg};align-items:center;justify-content:center;vertical-align:middle"><svg width="${Math.round(h * .68)}" height="${Math.round(h * .68)}" viewBox="0 0 16 16" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${path}</svg></span>`;
  const LG = (n, h) => n === 'erp' ? MARK(h, INFO, '<ellipse cx="8" cy="3.9" rx="5" ry="2"/><path d="M3 3.9v8.2c0 1.1 2.2 2 5 2s5-.9 5-2V3.9M3 8c0 1.1 2.2 2 5 2s5-.9 5-2"/>')
    : n === 'sheet' ? MARK(h, OK, '<rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><path d="M2.5 6.5h11M2.5 10h11M6.5 2.5v11"/>')
    : MARK(h, CHAT, '<path d="M8 2.2c-3.3 0-5.8 2.2-5.8 5 0 1.3.6 2.5 1.6 3.4l-.5 2.6 2.7-1.1c.6.2 1.3.3 2 .3 3.3 0 5.8-2.2 5.8-5.1S11.3 2.2 8 2.2z"/>');

  // ---------- chrome ----------
  const win = $('div', 'win', host, null, `left:0;top:0;width:${W}px;height:${H}px`);
  $('div', 'bar', win, '<i></i><i></i><i></i><span class="ttl">acme / price-desk / quote-builder</span>');
  const hd = $('div', 'pd-hd', win, `<div class="pd-logo"><svg width="17" height="17" viewBox="0 0 17 17"><path d="M2 8.6V2.5A.5.5 0 0 1 2.5 2h6.1l6.4 6.4-6.6 6.6z" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><circle cx="5.6" cy="5.6" r="1.4" fill="#fff"/></svg></div>
    <div class="pd-t1">Price Desk</div><div class="pd-t2">Acme Robotics · Rep view</div>
    <div class="pd-tabs"><span class="pd-tab on">Quote builder</span><span class="pd-tab">SKUs</span><span class="pd-tab">Exceptions<b class="xb">0</b></span><span class="pd-tab">Price rules</span></div>
    <div class="pd-sp"></div><span class="pd-sync"><i></i>${LG('erp', 17)}Floors synced from your ERP · <b style="color:#141417;font-weight:600">2m</b> ago</span>
    <span class="pd-me"><span class="pd-av" style="background:#3B82F6">AM</span>Account manager <small>rep view</small></span>`);
  const xBadge = hd.querySelector('.xb');

  const PAD = 24, LW = 520, GAP = 16, LX = PAD, RX = PAD + LW + GAP, RW = W - PAD - RX;
  const pn = (x, y, w, h, head) => $('div', 'pd-pn', win, head ? `<div class="pd-ph">${head}</div>` : '', `left:${x}px;top:${y}px;width:${w}px;height:${h}px`);

  // ---------- LEFT: search ----------
  const sb = $('div', 'pd-pn', win, `<svg style="position:absolute;left:18px;top:19px" width="18" height="18" viewBox="0 0 18 18"><circle cx="7.5" cy="7.5" r="5.8" fill="none" stroke="#141417" stroke-width="2"/><path d="M12 12l4.5 4.5" stroke="#141417" stroke-width="2" stroke-linecap="round"/></svg><div class="q" style="position:absolute;left:48px;top:15px;font:500 19px IT,sans-serif;white-space:nowrap;letter-spacing:-.01em"><span class="tx"></span><span class="ph" style="color:rgba(20,20,23,.35)">Search SKU, model or description</span><i class="ca" style="display:inline-block;width:2px;height:22px;background:${ACC};vertical-align:-4px;margin-left:1px"></i></div><span style="position:absolute;right:14px;top:15px;font:600 13px JBM,monospace;color:var(--mute);border:1px solid var(--line);border-radius:6px;padding:2px 7px">⌘K</span>`, `left:${LX}px;top:120px;width:${LW}px;height:56px;border-width:1.5px`);
  const qTx = sb.querySelector('.tx'), qPh = sb.querySelector('.ph'), qCa = sb.querySelector('.ca');
  const QUERY = 'Gripper kit G2';

  // ---------- LEFT: results ----------
  const RES_Y = 188, RES_H = 172;
  const res = pn(LX, RES_Y, LW, RES_H, `<span class="t">Results</span><span class="m rc">searching…</span><span class="r m">category: tooling › grippers</span>`);
  const resCount = res.querySelector('.rc');
  const RES = [
    ['Gripper kit G2, 2-finger, 5 kg payload', 'GRP-G2 · 300 in stock', '$164.80'],
    ['Gripper kit G2 Lite, 2-finger, 2 kg', 'GRP-G2-LITE · 880 in stock', '$92.60'],
    ['Gripper kit G2 Pro, 3-finger, 8 kg', 'GRP-G2-PRO · 48 in stock', '$318.00'],
  ];
  const resRows = RES.map((r, i) => {
    const row = $('div', 'pd-row', res, `<div class="pd-gl">${SWITCH(20)}</div><div style="min-width:0"><div class="pd-nm">${r[0]}</div><div class="pd-sb">${r[1]}</div></div><div style="margin-left:auto;text-align:right"><div class="pd-mono" style="font:600 15px JBM,monospace">${r[2]}</div><div class="pd-sb">recommended</div></div>`, `top:${50 + i * 40}px;height:38px`);
    row.style.height = '38px';
    const sk = [$('div', 'pd-sk', res, null, `left:20px;top:${56 + i * 40}px;width:26px;height:26px`), $('div', 'pd-sk', res, null, `left:58px;top:${58 + i * 40}px;width:${220 - i * 30}px;height:10px`), $('div', 'pd-sk', res, null, `left:58px;top:${74 + i * 40}px;width:${140 + i * 20}px;height:8px`), $('div', 'pd-sk', res, null, `left:${LW - 90}px;top:${62 + i * 40}px;width:60px;height:10px`)];
    return { row, sk };
  });
  // make rows a bit taller visually: tighten text
  resRows.forEach(r => { r.row.querySelectorAll('.pd-nm').forEach(e => e.style.lineHeight = '18px'); r.row.querySelectorAll('.pd-sb').forEach(e => e.style.lineHeight = '16px'); });

  // ---------- LEFT: quote ----------
  const QY = RES_Y + RES_H + 12, QH = 164;
  const qp = pn(LX, QY, LW, QH, `<span class="t">Quote Q-1042</span><span class="m">Example Foods Ltd · US</span><span class="r"><span class="pillS st-idle qs">draft</span></span>`);
  const qStat = qp.querySelector('.qs');
  $('div', '', qp, `<span style="position:absolute;left:0">item</span><span style="position:absolute;left:214px">qty</span><span style="position:absolute;left:266px">unit price</span><span style="position:absolute;right:0">total</span>`, `position:absolute;left:16px;right:16px;top:52px;height:16px;font:500 13px JBM,monospace;letter-spacing:.06em;text-transform:uppercase;color:var(--mute)`);
  const qLine = $('div', '', qp, `<div style="position:absolute;left:0;top:7px;display:flex;align-items:center;gap:10px"><div class="pd-gl" style="width:28px;height:28px">${SWITCH(17)}</div><div><div class="pd-nm" style="font-size:15px;line-height:17px">Gripper kit G2</div><div class="pd-sb" style="line-height:15px">GRP-G2</div></div></div><span class="pd-mono" style="position:absolute;left:214px;top:12px;font:600 15px JBM,monospace">120</span><div class="uf" style="position:absolute;left:260px;top:3px;width:108px;height:34px;border:1.5px solid var(--line);border-radius:8px;font:600 15px JBM,monospace;display:flex;align-items:center;padding:0 10px;white-space:nowrap"><span class="uv"></span><i class="uc" style="display:inline-block;width:2px;height:17px;background:${ACC};margin-left:1px"></i></div><span class="tt pd-mono" style="position:absolute;right:0;top:12px;font:700 15px JBM,monospace"></span>`, `position:absolute;left:16px;right:16px;top:72px;height:40px`);
  const uf = qLine.querySelector('.uf'), uv = qLine.querySelector('.uv'), uc = qLine.querySelector('.uc'), qTot = qLine.querySelector('.tt');
  const qAlert = $('div', '', qp, '', `position:absolute;left:12px;right:12px;top:120px;height:34px;border-radius:9px;display:flex;align-items:center;gap:8px;padding:0 6px 0 12px;font:500 15px IT,sans-serif;white-space:nowrap`);
  let qAlertState = '';

  // ---------- LEFT: the customer chat ----------
  const WY = QY + QH + 12, WH = H - 20 - WY;
  const wa = pn(LX, WY, LW, WH, `${LG('chat', 24)}<span class="t">Example Foods Ltd</span><span class="m">Dana K. · chat</span><span class="r m" style="color:var(--chat)">online</span>`);
  wa.style.background = '#F4F1EA';
  const waBody = $('div', '', wa, null, `position:absolute;left:0;right:0;top:43px;bottom:52px;overflow:hidden;-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 26px);mask-image:linear-gradient(180deg,transparent 0,#000 26px)`);
  $('div', '', wa, `<div style="flex:1;height:34px;border-radius:17px;background:#fff;border:1px solid var(--faint);display:flex;align-items:center;padding:0 14px;font:500 15px IT,sans-serif;color:rgba(20,20,23,.4)">Message</div><div style="width:34px;height:34px;border-radius:50%;background:#4F5BD5;display:flex;align-items:center;justify-content:center"><svg width="14" height="14" viewBox="0 0 14 14"><path d="M1.5 7h10M7.5 2.5L12 7l-4.5 4.5" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`, `position:absolute;left:12px;right:12px;bottom:9px;height:34px;display:flex;gap:8px;align-items:center`);
  const MSG = [
    { d: 'in', t: -9, tm: 'Mon 16:12', l: ['Payment done, thanks'] },
    { d: 'out', t: -9, tm: 'Mon 16:25', l: ['Received, thank you Dana.'] },
    { d: 'in', t: -9, tm: '19:48', l: ['Do you have 120 units of the', 'Gripper kit G2? Need a price today.'] },
    { d: 'out', t: 3.35, tm: '19:48', l: ['$164.80 / unit for 120 units, from Warehouse A.', 'Quote Q-1042 attached.'] },
    { d: 'in', t: 3.9, tm: '19:49', l: ['Can you do $149? Another supplier', 'quoted lower.'] },
    { d: 'out', t: 7.0, tm: '19:52', l: ['Approved: $149.00 / unit × 120.', 'Updated quote attached.'] },
  ];
  const msgH = m => m.l.length * 20 + 15 + 17;
  const msgEls = MSG.map(m => $('div', 'pd-bub ' + m.d, waBody, m.l.join('<br>') + `<span class="mt">${m.tm}${m.d === 'out' ? ' <span class="tk" style="color:#4F5BD5">✓✓</span>' : ''}</span>`));

  // ---------- RIGHT: SKU card ----------
  const sku = pn(RX, 120, RW, 112);
  const skuC = $('div', '', sku, `<div style="position:absolute;left:16px;top:16px;width:80px;height:80px;border-radius:12px;background:linear-gradient(160deg,#F7F5F1,#ECE8E0);border:1px solid var(--faint);display:flex;align-items:center;justify-content:center">${SWITCH(56)}</div>
    <div style="position:absolute;left:112px;top:16px;font:700 22px IT,sans-serif;letter-spacing:-.02em;white-space:nowrap">Gripper kit G2 · 2-finger, 5 kg payload</div>
    <div style="position:absolute;left:112px;top:48px;font:500 13px JBM,monospace;color:var(--mute);white-space:nowrap">GRP-G2 · tooling › grippers · ISO 9409 flange · 24 V</div>
    <div style="position:absolute;left:112px;top:72px;display:flex;gap:8px">${[['Warehouse A', '300'], ['Warehouse B', '42'], ['Warehouse C', '16'], ['inbound 14 Mar', '500']].map(s => `<span style="font:500 13px JBM,monospace;padding:3px 8px;border-radius:6px;background:var(--sub);border:1px solid var(--faint);white-space:nowrap;color:var(--mute)">${s[0]} <b style="color:#141417;font-weight:600">${s[1]}</b></span>`).join('')}</div>
    <div style="position:absolute;right:16px;top:14px;text-align:right"><div class="pd-lbl" style="justify-content:flex-end">price book <b style="color:#141417;font-weight:600;letter-spacing:0;text-transform:none">v2027.03</b></div><div class="pd-sb" style="margin-top:8px;display:flex;align-items:center;gap:6px;justify-content:flex-end">${LG('erp', 16)}floors from your ERP · 2m ago</div><div class="pd-sb" style="margin-top:6px;display:flex;align-items:center;gap:6px;justify-content:flex-end">${LG('sheet', 16)}supplier price list imported 2 Mar</div></div>`, 'position:absolute;inset:0');
  const skuSk = $('div', '', sku, `<div class="pd-sk" style="left:16px;top:16px;width:80px;height:80px;border-radius:12px"></div><div class="pd-sk" style="left:112px;top:20px;width:380px;height:18px"></div><div class="pd-sk" style="left:112px;top:50px;width:460px;height:11px"></div><div class="pd-sk" style="left:112px;top:74px;width:320px;height:18px"></div><div class="pd-sk" style="right:16px;top:22px;width:90px;height:40px"></div>`, 'position:absolute;inset:0');

  // ---------- RIGHT: price tiles ----------
  const TY = 244, TH = 136, TG = 12, TW = (RW - TG * 3) / 4;
  const tile = (i, html) => $('div', 'pd-tile', win, html, `left:${RX + i * (TW + TG)}px;top:${TY}px;width:${TW}px;height:${TH}px`);
  const t0 = tile(0, `<div class="pd-lbl" style="position:absolute;left:16px;top:16px">${LOCK()}landed cost</div>
    <div style="position:absolute;left:16px;top:44px;height:40px;width:${TW - 32}px;border-radius:8px;background:repeating-linear-gradient(135deg,rgba(20,20,23,.05) 0 6px,rgba(20,20,23,.09) 6px 12px);display:flex;align-items:center;padding-left:12px;font:700 26px JBM,monospace;letter-spacing:.06em;color:rgba(20,20,23,.28)">$•••.••</div>
    <div class="pd-sb" style="position:absolute;left:16px;bottom:13px;display:flex;align-items:center;gap:6px"><svg width="15" height="11" viewBox="0 0 15 11"><path d="M1 5.5C3 2 5.2 1 7.5 1S12 2 14 5.5C12 9 9.8 10 7.5 10S3 9 1 5.5z" fill="none" stroke="rgba(20,20,23,.45)" stroke-width="1.3"/><path d="M2 10L13 1" stroke="rgba(20,20,23,.45)" stroke-width="1.3"/></svg>visible to PM only</div>`);
  const t1 = tile(1, `<div class="pd-lbl" style="position:absolute;left:16px;top:16px">${LOCK()}floor price</div>
    <div class="pd-val fv" style="position:absolute;left:16px;top:44px">$152.00</div>
    <div class="pd-sb fs" style="position:absolute;left:16px;bottom:13px">set by the PM · locked</div>`);
  const t2 = tile(2, `<div class="pd-lbl" style="position:absolute;left:16px;top:16px;color:${ACC}">${SPARK(ACC)}recommended</div>
    <div class="pd-val rv" style="position:absolute;left:16px;top:44px;color:${ACC}">$164.80</div>
    <div class="pd-sb" style="position:absolute;left:16px;bottom:13px"><b style="color:#141417;font-weight:600">+$12.80</b> over floor</div>`);
  const GR = 46, gcx = TW - 16 - GR - 6, gcy = TH - 26;
  const arcPt = (f, r) => { const a = Math.PI * (1 - f); return [gcx + r * Math.cos(a), gcy - r * Math.sin(a)]; };
  const arcD = (f0, f1, r) => { const a = arcPt(f0, r), b = arcPt(f1, r); return `M${a[0].toFixed(2)} ${a[1].toFixed(2)} A${r} ${r} 0 0 1 ${b[0].toFixed(2)} ${b[1].toFixed(2)}`; };
  const MAXM = 20, FLOORM = 5.2, RECM = 12.6;
  const fl0 = arcPt(FLOORM / MAXM, GR - 10), fl1 = arcPt(FLOORM / MAXM, GR + 8);
  const t3 = tile(3, `<div class="pd-lbl" style="position:absolute;left:16px;top:16px">margin at rec.</div>
    <svg style="position:absolute;left:0;top:0" width="${TW}" height="${TH}"><path d="${arcD(0, 1, GR)}" fill="none" stroke="rgba(20,20,23,.08)" stroke-width="9" stroke-linecap="round"/><path d="${arcD(0, FLOORM / MAXM, GR)}" fill="none" stroke="rgba(229,72,77,.35)" stroke-width="9" stroke-linecap="round"/><path class="ga" d="${arcD(FLOORM / MAXM, 1, GR)}" fill="none" stroke="${OK}" stroke-width="9" stroke-linecap="round" pathLength="1" stroke-dasharray="0 1"/><line x1="${fl0[0]}" y1="${fl0[1]}" x2="${fl1[0]}" y2="${fl1[1]}" stroke="${ERR}" stroke-width="2.5" stroke-dasharray="3 2.5"/><g class="nd"><line x1="${gcx}" y1="${gcy}" x2="${gcx - GR + 14}" y2="${gcy}" stroke="#141417" stroke-width="3" stroke-linecap="round"/><circle cx="${gcx}" cy="${gcy}" r="5.5" fill="#141417"/></g></svg>
    <div class="gv pd-val" style="position:absolute;left:16px;top:44px;color:${OK}"></div>
    <div class="pd-sb" style="position:absolute;left:16px;bottom:13px;display:flex;align-items:center;gap:6px"><i style="width:12px;border-top:2.5px dashed ${ERR};display:inline-block"></i>floor 5.2%</div>`);
  const gArc = t3.querySelector('.ga'), gNd = t3.querySelector('.nd'), gVal = t3.querySelector('.gv'), fVal = t1.querySelector('.fv'), fSub = t1.querySelector('.fs'), rVal = t2.querySelector('.rv');
  const tileSk = [t0, t1, t2, t3].map(tl => $('div', '', tl, `<div class="pd-sk" style="left:16px;top:18px;width:110px;height:11px"></div><div class="pd-sk" style="left:16px;top:48px;width:150px;height:30px"></div><div class="pd-sk" style="left:16px;bottom:16px;width:170px;height:10px"></div>`, 'position:absolute;inset:0;background:#fff'));

  // ---------- RIGHT: market scan + ladder ----------
  const MY = TY + TH + 12, MH = 212;
  const mk = pn(RX, MY, RW, MH, `<span class="t">Live market scan</span><span class="m ms">4 regions · 20 resellers</span><span class="r m"><svg class="msp" width="14" height="14" viewBox="-7 -7 14 14"><circle r="5.5" fill="none" stroke="rgba(20,20,23,.12)" stroke-width="2"/><path d="M0 -5.5 A5.5 5.5 0 0 1 5.5 0" fill="none" stroke="${INFO}" stroke-width="2" stroke-linecap="round"/></svg><span class="mst">scanning</span></span>`);
  const mSp = mk.querySelector('.msp'), mSt = mk.querySelector('.mst');
  const MK = [['N', 'North', 158, '6 resellers', 'North'], ['S', 'South', 169, '4 resellers', 'South'], ['E', 'East', 161, '7 resellers', 'East'], ['W', 'West', 174, '3 resellers', 'West']];
  const CG_ = 12, CW_ = (RW - 32 - CG_ * 3) / 4;
  const chips = MK.map((m, i) => {
    const c = $('div', 'pd-chip', mk, `<div style="position:absolute;left:12px;top:11px;display:flex;align-items:center;gap:8px"><span class="pd-cc">${m[0]}</span><span style="font:600 15px IT,sans-serif">${m[1]}</span></div>
      <div class="pv" style="position:absolute;right:12px;top:9px;font:700 21px JBM,monospace;letter-spacing:-.03em">$${m[2]}</div>
      <div class="ps pd-sb" style="position:absolute;left:12px;bottom:9px">median of ${m[3]}</div>
      <svg class="sp" style="position:absolute;right:14px;top:14px" width="16" height="16" viewBox="-8 -8 16 16"><circle r="6" fill="none" stroke="rgba(20,20,23,.12)" stroke-width="2"/><path d="M0 -6 A6 6 0 0 1 6 0" fill="none" stroke="${INFO}" stroke-width="2" stroke-linecap="round"/></svg>
      <div class="scn pd-sb" style="position:absolute;left:12px;bottom:9px">scraping…</div>`, `left:${16 + i * (CW_ + CG_)}px;top:54px;width:${CW_}px;height:62px`);
    return { c, pv: c.querySelector('.pv'), ps: c.querySelector('.ps'), sp: c.querySelector('.sp'), scn: c.querySelector('.scn') };
  });
  // ladder
  const LDX = 16 + 36, LDW = RW - 32 - 72, LDY = 158; // track y inside panel
  const PX = v => LDX + (v - 140) / 40 * LDW;
  const lad = $('div', '', mk, null, 'position:absolute;inset:0');
  $('div', '', lad, null, `position:absolute;left:${LDX}px;top:${LDY}px;width:${PX(152) - LDX}px;height:8px;border-radius:4px 0 0 4px;background:rgba(229,72,77,.18)`);
  const ladGreen = $('div', '', lad, null, `position:absolute;left:${PX(152)}px;top:${LDY}px;width:${LDX + LDW - PX(152)}px;height:8px;border-radius:0 4px 4px 0;background:linear-gradient(90deg,rgba(34,160,107,.22),rgba(34,160,107,.08))`);
  $('div', 'pd-sb', lad, '$140', `position:absolute;left:16px;top:${LDY - 5}px`);
  $('div', 'pd-sb', lad, '$180', `position:absolute;right:16px;top:${LDY - 5}px`);
  $('div', '', lad, null, `position:absolute;left:${PX(152) - 1}px;top:${LDY - 14}px;width:0;height:36px;border-left:2px dashed ${ERR}`);
  $('div', 'pd-sb', lad, `${LOCK(ERR)} floor $152.00`, `position:absolute;right:${RW - PX(152) + 6}px;top:${LDY + 16}px;color:${ERR};display:flex;align-items:center;gap:5px`);
  const dots = MK.map(m => {
    const d = $('div', '', lad, `<i style="position:absolute;left:-6px;top:-6px;width:12px;height:12px;border-radius:50%;background:#fff;border:2.5px solid #141417"></i><span class="pd-sb" style="position:absolute;left:0;top:14px;transform:translateX(-50%);color:#141417;font-weight:600">${m[4]}</span>`, `position:absolute;left:${PX(m[2])}px;top:${LDY + 4}px;width:0;height:0`);
    return d;
  });
  const recMk = $('div', '', lad, `<i style="position:absolute;left:-8px;top:-8px;width:16px;height:16px;border-radius:4px;transform:rotate(45deg);background:${ACC};box-shadow:0 0 0 4px rgba(255,91,46,.18)"></i><span class="rl2" style="position:absolute;left:0;top:-38px;transform:translateX(-50%);font:700 13px JBM,monospace;color:${ACC};white-space:nowrap">recommended $164.80</span>`, `position:absolute;left:${PX(164.8)}px;top:${LDY + 4}px;width:0;height:0`);
  const recLbl = recMk.querySelector('.rl2');
  const askMk = $('div', '', lad, `<i style="position:absolute;left:-7px;top:-7px;width:14px;height:14px;border-radius:50%;background:${ERR};box-shadow:0 0 0 4px rgba(229,72,77,.18)"></i><span style="position:absolute;left:0;top:-36px;transform:translateX(-50%);font:700 13px JBM,monospace;color:${ERR};white-space:nowrap">ask $149.00</span>`, `position:absolute;left:${PX(149)}px;top:${LDY + 4}px;width:0;height:0`);

  // ---------- RIGHT: exceptions ----------
  const XY = MY + MH + 12, XH = H - 20 - XY;
  const xp = pn(RX, XY, RW, XH, `<span class="t">Price exceptions</span><span class="m">below floor → product manager</span><span class="r m">median approval <b style="color:#141417;font-weight:600">3m 25s</b></span>`);
  const PAST = [
    ['EX-311', 'Sunfield Produce', 'Gripper pads × 400', '$12.40 → $11.90', '2m 40s', 'ok'],
    ['EX-309', 'Harbor Fresh', 'Suction cups × 900', '$4.10 → $3.95', '3m 55s', 'ok'],
    ['EX-305', 'Maple Lane Dairy', 'Wrist adapter × 60', '$88.00 → $82.00', 'countered $85.00', 'warn'],
    ['EX-302', 'Oakwood Canning', 'Arm service kit × 10', '$640 → $615', '3m 20s', 'ok'],
  ];
  const pastEls = PAST.map(p => $('div', 'pd-exr', xp, `<span class="pd-cc">${p[0]}</span><span style="font:600 15px IT,sans-serif;white-space:nowrap">${p[1]}</span><span class="pd-sb">${p[2]}</span><span class="pd-sb" style="margin-left:auto;color:#141417">${p[3]}</span><span class="pd-av" style="background:#0F766E;width:26px;height:26px">PM</span><span class="pillS st-${p[5]}" style="min-width:150px;justify-content:center">${p[5] === 'ok' ? CHECK(OK, 11) + ' ' + p[4] : p[4]}</span>`));
  const ROWP = Math.floor((XH - 54 - 6) / 3), ROWH = ROWP - 10, REQH = XH - 54 - 8 - 10 - ROWH;
  const req = $('div', '', xp, `
    <div style="position:absolute;left:16px;top:17px;display:flex;align-items:center;gap:10px;white-space:nowrap"><span class="pd-cc">EX-314</span><span style="font:700 16px IT,sans-serif">Example Foods Ltd</span><span class="pd-cc">US</span><span class="pd-sb" style="font-size:13px">Gripper kit G2 × 120</span></div>
    <span class="pillS rs" style="position:absolute;right:14px;top:15px"></span>
    <div style="position:absolute;left:16px;top:52px;display:flex;align-items:center;gap:14px;white-space:nowrap;font:500 15px IT,sans-serif;color:var(--mute)">asks <b class="pd-mono" style="color:${ERR};font-weight:700">$149.00</b><span>floor <b class="pd-mono" style="color:#141417;font-weight:600">$152.00</b></span><span class="pd-mono" style="font-size:13px;color:${ERR};background:rgba(229,72,77,.1);padding:2px 7px;border-radius:6px">−$3.00 / unit · −2.0%</span><span>deal <b class="pd-mono" style="color:#141417;font-weight:600">$17,880</b></span><span>lowest market <b class="pd-mono" style="color:#141417;font-weight:600">North $158</b></span></div>
    <div style="position:absolute;left:16px;top:90px;height:30px;display:flex;align-items:center;gap:10px;white-space:nowrap">
      <span class="pd-av" style="background:#3B82F6">AM</span><span style="font:500 15px IT,sans-serif">Account manager</span>
      <svg width="130" height="12" viewBox="0 0 130 12"><line x1="2" y1="6" x2="120" y2="6" stroke="rgba(20,20,23,.2)" stroke-width="2" stroke-dasharray="4 4"/><line class="rl" x1="2" y1="6" x2="120" y2="6" stroke="${VIO}" stroke-width="2" stroke-dasharray="4 4"/><path d="M118 1.5l6 4.5-6 4.5" fill="none" stroke="${VIO}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle class="rd" cy="6" r="4" fill="${VIO}"/></svg>
      <span class="pd-av" style="background:#0F766E">PM</span><span style="font:600 15px IT,sans-serif">Product manager</span><span class="pd-sb">via</span>${LG('chat', 17)}<span class="pd-sb" style="margin-left:-4px">chat</span></div>
    <div class="wt" style="position:absolute;right:14px;top:88px;display:flex;align-items:center;gap:10px;white-space:nowrap">
      <span class="pd-sb">waiting <b class="wtv pd-mono" style="color:#141417;font-weight:600">0m 00s</b></span>
      <span class="pd-btn" style="border:1px solid var(--line);color:var(--mute)">Decline</span>
      <span class="pd-btn ab" style="background:${OK};color:#fff;box-shadow:0 4px 14px rgba(34,160,107,.3)">${CHECK('#fff', 13)} Approve</span></div>
    <div class="dn" style="position:absolute;right:14px;top:88px;display:flex;align-items:center;gap:14px;white-space:nowrap">
      <span class="pd-sb bf" style="font-size:15px;font-family:IT,sans-serif;position:relative">before: up to 1 day<i class="bs" style="position:absolute;left:0;top:50%;height:2px;background:${ERR};width:0"></i></span>
      <span style="display:flex;align-items:center;gap:8px;font:600 15px IT,sans-serif;color:${OK};background:rgba(34,160,107,.1);padding:5px 12px;border-radius:9px">${CHECK(OK, 13)} approved in <b class="pd-mono" style="font:700 17px JBM,monospace">2m 48s</b></span></div>`,
    `position:absolute;left:12px;right:12px;height:${REQH}px;border-radius:12px;background:#fff;border:1.5px solid rgba(124,92,255,.5)`);
  const rStat = req.querySelector('.rs'), rl = req.querySelector('.rl'), rd = req.querySelector('.rd'), wt = req.querySelector('.wt'), wtv = req.querySelector('.wtv'), ab = req.querySelector('.ab'), dn = req.querySelector('.dn'), bs = req.querySelector('.bs');
  let rStatState = '';

  // cursor
  const cur = $('div', '', win, `<svg width="22" height="26" viewBox="0 0 22 26"><path d="M2 2 L2 20 L6.6 15.8 L9.6 23 L13 21.6 L10 14.6 L16.4 14.4 Z" fill="#141417" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg><i class="rp" style="position:absolute;left:-14px;top:-14px;width:28px;height:28px;border-radius:50%;border:2px solid ${ACC};opacity:0"></i>`, 'position:absolute;left:0;top:0;width:22px;height:26px;z-index:90;filter:drop-shadow(0 2px 3px rgba(0,0,0,.25))');
  const curRp = cur.querySelector('.rp');
  const btnX = LX + LW - 12 - 6 - 90, btnY = QY + 120 + 17;
  const CK = [[-1, LX + 440, 158], [0.9, LX + 440, 158], [1.12, LX + 250, RES_Y + 50 + 18], [1.75, LX + 380, QY + 60], [3.95, LX + 380, QY + 60], [4.6, btnX, btnY], [5.05, btnX, btnY], [5.4, btnX - 40, btnY + 150], [99, btnX - 40, btnY + 150]];
  const CLICKS = [1.15, 4.75];

  const money = v => '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const shimmer = (el, t) => { el.querySelectorAll('.pd-sk').forEach(s => { s.style.backgroundPosition = `${(100 - ((t * 70) % 200))}% 0`; }); };

  function update(lt) {
    const t = lt;
    // search typing
    const n = Math.floor(P(t, .15, 1.1) * QUERY.length + 1e-6);
    qTx.textContent = QUERY.slice(0, n);
    qPh.style.display = n ? 'none' : '';
    const typing = t > .1 && t < 1.15;
    qCa.style.opacity = typing ? 1 : (Math.floor(t * 2.4) % 2 ? 0 : 1) * (t < 1.2 ? 1 : .0);
    sb.style.borderColor = t < 1.2 ? 'rgba(255,91,46,.7)' : '';
    sb.style.boxShadow = t < 1.2 ? '0 0 0 4px rgba(255,91,46,.12)' : '';

    // results
    const rp = P(t, .45, .95);
    resCount.textContent = rp > 0 ? '3 SKUs · 18 ms' : 'searching…';
    resRows.forEach((r, i) => {
      const a = E.out(P(t, .5 + i * .1, .8 + i * .1));
      r.row.style.opacity = a; r.row.style.transform = `translateY(${(1 - a) * 6}px)`;
      r.sk.forEach(s => { s.style.opacity = 1 - a; });
      const sel = i === 0 && t >= 1.15;
      const hov = i === 0 && t >= 1.0 && t < 1.15;
      r.row.style.background = sel ? 'rgba(255,91,46,.08)' : hov ? 'rgba(20,20,23,.04)' : '';
      r.row.style.boxShadow = sel ? `inset 3px 0 0 ${ACC}` : '';
      if (i === 0) r.row.style.transform += ` scale(${1 - .015 * Math.sin(Math.PI * P(t, 1.12, 1.3))})`;
    });
    shimmer(res, t);

    // sku card + tiles
    const sp = E.out(P(t, 1.3, 1.75));
    skuC.style.opacity = sp; skuC.style.transform = `translateY(${(1 - sp) * 6}px)`; skuSk.style.opacity = 1 - sp; shimmer(sku, t);
    tileSk.forEach((s, i) => { const a = E.out(P(t, 1.45 + i * .12, 1.8 + i * .12)); s.style.opacity = 1 - a; s.style.display = a >= 1 ? 'none' : ''; shimmer(s, t); });
    const rv = lerp(155.2, 164.8, E.out(P(t, 1.8, 2.7)));
    rVal.textContent = money(rv);
    const gp = E.out(P(t, 2.0, 2.9));
    const mNow = FLOORM + (RECM - FLOORM) * gp;
    gArc.setAttribute('stroke-dasharray', `${((mNow - FLOORM) / (MAXM - FLOORM)).toFixed(4)} 1`);
    gNd.setAttribute('transform', `rotate(${(mNow / MAXM * 180).toFixed(2)} ${gcx} ${gcy})`);
    gVal.textContent = mNow.toFixed(1) + '%';

    // market scan
    let done = 0;
    chips.forEach((c, i) => {
      const t0 = 1.9 + i * .32, t1 = t0 + .5;
      const ok = t >= t1; if (ok) done++;
      c.sp.style.display = t >= t0 - .5 && !ok ? '' : 'none';
      c.sp.setAttribute('transform', `rotate(${(t * 540) % 360})`);
      const a = E.out(P(t, t1, t1 + .3));
      c.pv.style.opacity = a; c.ps.style.opacity = a; c.scn.style.opacity = 1 - a;
      c.pv.style.transform = `scale(${lerp(.85, 1, E.soft(P(t, t1, t1 + .4)))})`; c.pv.style.transformOrigin = 'right center';
      const f = Math.exp(-Math.max(0, t - t1) * 3) * (t >= t1 ? 1 : 0);
      c.c.style.borderColor = f > .02 ? `rgba(59,130,246,${.25 + .6 * f})` : '';
      c.c.style.background = f > .02 ? `rgba(59,130,246,${.08 * f})` : '';
      const d = dots[i]; const da = E.soft(P(t, t1, t1 + .4));
      d.style.opacity = clamp(da * 2); d.style.transform = `scale(${clamp(da, 0, 1.2)})`;
    });
    mSp.style.display = done < 4 ? '' : 'none'; mSp.setAttribute('transform', `rotate(${(t * 540) % 360})`);
    mSt.innerHTML = done < 4 ? `scanning ${done}/4` : `${CHECK(OK, 11)} updated ${Math.max(0, Math.floor(t - 3.4))}s ago`;
    mSt.style.color = done < 4 ? '' : OK; mSt.style.display = 'flex'; mSt.style.alignItems = 'center'; mSt.style.gap = '6px';
    const rm = E.out(P(t, 2.2, 3.0));
    recMk.style.left = lerp(PX(155.2), PX(164.8), E.out(P(t, 1.8, 2.7))) + 'px';
    recMk.style.opacity = rm; recLbl.textContent = 'recommended ' + money(rv);
    ladGreen.style.opacity = .4 + .6 * rm;

    // quote line
    const PRE = 3.25, ASK0 = 4.15;
    let unit = null, ustr = '';
    if (t >= PRE && t < ASK0) { unit = 164.8; ustr = money(164.8).slice(0, Math.max(1, Math.floor(P(t, PRE, PRE + .25) * 7 + 1e-6))); }
    else if (t >= ASK0) {
      const del = P(t, ASK0, ASK0 + .12), typ = P(t, ASK0 + .12, ASK0 + .42);
      if (del < 1) ustr = money(164.8).slice(0, Math.ceil((1 - del) * 7));
      else { const s = '$149.00'; ustr = s.slice(0, Math.max(1, Math.floor(typ * s.length + 1e-6))); }
      unit = 149;
    }
    uv.textContent = ustr || '';
    uv.style.color = ustr ? '' : 'rgba(20,20,23,.35)';
    if (!ustr) uv.textContent = '0.00';
    const editing = (t >= PRE && t < PRE + .35) || (t >= ASK0 && t < ASK0 + .6);
    uc.style.display = editing ? '' : 'none';
    const below = t >= ASK0 + .3;
    const appr = t >= 6.6;
    uf.style.borderColor = below ? (appr ? OK : ERR) : editing ? ACC : '';
    uf.style.background = below ? (appr ? 'rgba(34,160,107,.06)' : 'rgba(229,72,77,.06)') : '';
    uv.style.color = below && !appr ? ERR : uv.style.color;
    const tot = unit == null ? 0 : (t < ASK0 + .42 ? 164.8 : 149) * 120;
    qTot.textContent = unit == null ? '—' : money(tot);
    let qa;
    if (t < PRE + .3) qa = 'idle'; else if (t < ASK0 + .3) qa = 'ok'; else if (t < 4.75) qa = 'below'; else if (t < 6.6) qa = 'sent'; else qa = 'appr';
    if (qa !== qAlertState) {
      qAlertState = qa;
      const pill = { idle: ['st-idle', 'draft'], ok: ['st-ok', 'ready'], below: ['st-err', 'below floor'], sent: ['st-run', 'exception pending'], appr: ['st-ok', 'approved'] }[qa];
      qStat.className = 'pillS qs ' + pill[0]; qStat.textContent = pill[1];
      if (qa === 'idle') { qAlert.style.background = 'var(--sub)'; qAlert.style.color = 'var(--mute)'; qAlert.innerHTML = 'Pick a price · floor and market check run automatically'; }
      if (qa === 'ok') { qAlert.style.background = 'rgba(34,160,107,.08)'; qAlert.style.color = OK; qAlert.innerHTML = `${CHECK(OK)} Above floor · in line with 4 regions · sent on ${LG('chat', 16)} chat`; }
      if (qa === 'below' || qa === 'sent') {
        qAlert.style.background = qa === 'below' ? 'rgba(229,72,77,.08)' : 'rgba(59,130,246,.08)'; qAlert.style.color = qa === 'below' ? ERR : INFO;
        qAlert.innerHTML = qa === 'below' ? `${LOCK(ERR)} Below floor $152.00 · needs PM<span class="pd-btn qb" style="margin-left:auto;height:28px;padding:0 12px;background:${ACC};color:#fff;font-size:15px">Request exception</span>` : `<svg width="14" height="14" viewBox="-7 -7 14 14" class="qsp"><circle r="5.5" fill="none" stroke="rgba(59,130,246,.2)" stroke-width="2"/><path d="M0 -5.5 A5.5 5.5 0 0 1 5.5 0" fill="none" stroke="${INFO}" stroke-width="2" stroke-linecap="round"/></svg> Routed to the product manager on ${LG('chat', 16)} chat · waiting`;
      }
      if (qa === 'appr') { qAlert.style.background = 'rgba(34,160,107,.1)'; qAlert.style.color = OK; qAlert.innerHTML = `${CHECK(OK)} Approved by the PM · $149.00 pushed to ${LG('erp', 17)} your ERP`; }
    }
    const qsp = qAlert.querySelector('.qsp'); if (qsp) qsp.setAttribute('transform', `rotate(${(t * 540) % 360})`);
    const qb = qAlert.querySelector('.qb'); if (qb) { const pr = Math.sin(Math.PI * P(t, 4.68, 4.84)); qb.style.transform = `scale(${1 - .06 * pr})`; qb.style.boxShadow = `0 0 0 ${4 * (.5 + .5 * Math.sin(t * 8))}px rgba(255,91,46,.18)`; }
    const qaIn = qa === 'ok' ? P(t, PRE + .3, PRE + .6) : qa === 'below' ? P(t, ASK0 + .3, ASK0 + .6) : qa === 'sent' ? P(t, 4.75, 5.05) : qa === 'appr' ? P(t, 6.6, 6.9) : 1;
    qAlert.style.opacity = .3 + .7 * E.out(qaIn);

    // floor tile / ask marker reaction
    const bf = below && !appr ? 1 : 0;
    const bp = below ? Math.exp(-Math.max(0, t - ASK0 - .3) * 2.2) : 0;
    t1.style.borderColor = bf ? `rgba(229,72,77,${.4 + .5 * bp})` : '';
    t1.style.boxShadow = bf ? `0 0 0 ${4 * bp}px rgba(229,72,77,.15)` : '';
    fSub.textContent = bf ? 'ask $149.00 is $3.00 below' : appr ? 'exception approved · 1 tap' : 'set by the PM · locked';
    fSub.style.color = bf ? ERR : appr ? OK : '';
    const ak = E.soft(P(t, ASK0 + .3, ASK0 + .7));
    askMk.style.opacity = clamp(ak * 1.5); askMk.style.transform = `scale(${clamp(ak, 0, 1.2)})`;

    // exceptions list
    const rin = E.io(P(t, 4.8, 5.35));
    let y = 54;
    req.style.top = (y - (1 - rin) * 12) + 'px'; req.style.opacity = rin;
    req.style.boxShadow = `0 ${6 + 10 * rin}px ${20 + 10 * rin}px rgba(124,92,255,${.12 * rin})`;
    const off = (REQH + 10) * rin;
    pastEls.forEach((p, i) => {
      const py = 54 + i * ROWP + off;
      p.style.top = py + 'px'; p.style.height = ROWH + 'px';
      p.style.opacity = clamp(1 - (py + ROWH - (XH - 6)) / 14);
      p.style.visibility = py + ROWH > XH + 20 ? 'hidden' : 'visible';
    });
    xBadge.textContent = t >= 4.8 && t < 6.6 ? '1' : '0';
    xBadge.style.background = t >= 4.8 && t < 6.6 ? ACC : 'rgba(20,20,23,.12)';
    xBadge.style.color = t >= 4.8 && t < 6.6 ? '#fff' : 'var(--mute)';
    // routing dot
    const rp2 = P(t, 5.0, 5.7);
    rl.setAttribute('stroke-dasharray', '4 4'); rl.setAttribute('x2', (2 + 118 * E.io(rp2)).toFixed(1));
    rd.setAttribute('cx', (2 + 118 * E.io(rp2)).toFixed(1)); rd.style.opacity = rp2 > 0 && rp2 < 1 ? 1 : 0;
    // waiting timer (compressed clock: 0 → 2m 48s)
    const wsec = Math.round(168 * E.out(P(t, 4.9, 6.55)) );
    wtv.textContent = `${Math.floor(wsec / 60)}m ${String(wsec % 60).padStart(2, '0')}s`;
    const press = Math.sin(Math.PI * P(t, 6.45, 6.65));
    ab.style.transform = `scale(${1 - .07 * press})`;
    ab.style.boxShadow = `0 4px 14px rgba(34,160,107,.3),0 0 0 ${10 * press}px rgba(34,160,107,${.2 * press})`;
    const dq = E.out(P(t, 6.6, 6.74)), dp = E.out(P(t, 6.74, 7.0));
    wt.style.opacity = 1 - dq; wt.style.display = dq >= 1 ? 'none' : 'flex';
    dn.style.opacity = dp; dn.style.transform = `translateY(${(1 - dp) * 8}px)`; dn.style.display = dp <= 0 ? 'none' : 'flex';
    bs.style.width = (E.io(P(t, 6.95, 7.35)) * 100) + '%';
    const rs = t >= 6.6 ? 'appr' : 'wait';
    if (rs !== rStatState) { rStatState = rs; rStat.className = 'pillS rs ' + (rs === 'appr' ? 'st-ok' : 'st-run'); rStat.innerHTML = rs === 'appr' ? `${CHECK(OK, 11)} approved · 1 tap` : 'waiting for the PM'; }
    const ag = t >= 6.6 ? Math.exp(-(t - 6.6) * 1.2) : 0;
    req.style.borderColor = t >= 6.6 ? `rgba(34,160,107,${.35 + .5 * ag})` : 'rgba(124,92,255,.5)';
    if (t >= 6.6) req.style.boxShadow = `0 0 0 ${5 * ag}px rgba(34,160,107,${.18 * ag}),0 10px 30px rgba(34,160,107,${.12})`;

    // chat stack (anchored bottom)
    const bodyH = WH - 43 - 52;
    let yb = bodyH - 10;
    for (let i = MSG.length - 1; i >= 0; i--) {
      const m = MSG[i], el = msgEls[i], h = msgH(m);
      const a = m.t < 0 ? 1 : E.out(P(t, m.t, m.t + .4));
      yb -= h * a;
      el.style.top = yb + 'px';
      el.style.opacity = a; el.style.transform = `translateY(${(1 - a) * 10}px) scale(${lerp(.96, 1, a)})`;
      el.style.transformOrigin = m.d === 'out' ? 'right bottom' : 'left bottom';
      yb -= 8 * a;
    }
    // cursor
    let k = 0; while (k < CK.length - 2 && t >= CK[k + 1][0]) k++;
    const a0 = CK[k], a1 = CK[k + 1], cp = E.io(P(t, a0[0], a1[0]));
    const cx = lerp(a0[1], a1[1], cp), cy = lerp(a0[2], a1[2], cp);
    cur.style.transform = `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px)`;
    let rip = 0; CLICKS.forEach(c => { const q = P(t, c, c + .45); if (q > 0 && q < 1) rip = q; });
    curRp.style.opacity = rip ? (1 - rip) : 0; curRp.style.transform = `scale(${.4 + rip * 1.2})`;
    cur.style.opacity = (1 - P(t, 1.45, 1.75)) + P(t, 3.95, 4.2) - P(t, 5.2, 5.6);
  }
  update(0);
  return { update };
}
