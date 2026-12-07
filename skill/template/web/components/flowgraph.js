/* ============================================================================
 UI_FlowGraph(host, opts) : an agent orchestration run view (a node-graph workflow tool)
 Recommended host: 1700 x 940   ·   Duration: ~9 s (holds on final state after 7.8 s)
 opts:
   w, h      host size in px (default 1700 x 940; layout is designed for that size)
   speed     time multiplier (default 1). All cues below scale by 1/speed.
   client    { name, logo, aspect } the client's logo on the CRM node/row (default FILM_CONFIG.client;
             no logo = the name as text, never a broken image)
 Demo data: the fictional Acme Robotics quote agent and its customer Example Foods Ltd (re-dress it for a real film).
 No third-party logos: the chat and ERP marks are neutral inline shapes.
 Cues (lt seconds, speed 1):
   0.00  canvas idle, header "listening"
   0.50  chat webhook fires (inbound message popover appears)
   1.00  Intent classifier running -> 2.00 success (confidence 0.97)
   2.20  fan-out: Stock lookup / Customer profile / Market price (parallel)
   2.55  Customer profile ok · 2.75 Stock lookup ok (412 ms)
   4.35  Market price ok (12 sources) -> 4.55 Pricing floor check -> 4.75 within floor
         (branch B "below floor -> Human approval" stays dimmed, NOT TAKEN)
   4.95  Quote generator running, reply text streams into Output panel -> 6.35
   6.55  Send reply -> 7.00 delivered 14:22:33
   7.20  Log to CRM -> 7.50 · 7.65 Schedule follow-up -> 7.80 run completed · 28.4 s
   7.80-9.0 hold (live dots / cursor idle)
 Pure function of lt: no Date/random/transitions/RAF.
============================================================================ */
function UI_FlowGraph(host, opts) {
  opts = opts || {};
  const W = opts.w || 1700, H = opts.h || 940, SPD = opts.speed || 1;
  // the client's own logo: FILM_CONFIG.client = { name, logo: 'assets/img/<client>.svg', aspect: w/h } or opts.client.
  // With no logo set, the client's name (or 'CRM') is written as text: a missing file would render a broken image.
  const CLI = Object.assign({ name: '', logo: '', aspect: 2.475 }, (window.FILM_CONFIG || {}).client || {}, opts.client || {});
  const CLOGO = h => CLI.logo ? `<img src="${CLI.logo}" style="display:inline-block;flex:none;height:${h}px;width:${(h * CLI.aspect).toFixed(1)}px;vertical-align:middle">`
    : `<span style="display:inline-block;flex:none;height:${h}px;font:700 ${Math.round(h * .82)}px/${h}px IT,sans-serif;letter-spacing:-.01em;color:#141417;vertical-align:middle;white-space:nowrap">${CLI.name || 'CRM'}</span>`;
  const CL = { acc: '#FF5B2E', ok: '#22A06B', info: '#3B82F6', warn: '#F5A524', err: '#E5484D', vio: '#7C5CFF', chat: '#4F5BD5', ink: '#141417' };
  const q = (e, s) => e.querySelector(s);
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

  if (!document.getElementById('fg-css')) {
    const st = document.createElement('style'); st.id = 'fg-css';
    st.textContent = `
.fg,.fg *{box-sizing:border-box}
.fg .pillS{font-size:13px;padding:3px 9px 3px 8px;gap:5px;line-height:18px;white-space:nowrap}
.fg-head{position:absolute;display:flex;align-items:center;gap:34px;padding:0 24px;border-bottom:1px solid rgba(20,20,23,.1);background:#fff}
.fg-f .l{font:500 13px JBM,monospace;letter-spacing:.08em;text-transform:uppercase;color:rgba(20,20,23,.45);margin-bottom:4px;white-space:nowrap}
.fg-f .v{font:600 16px IT,sans-serif;color:#141417;display:flex;align-items:center;gap:8px;white-space:nowrap}
.fg-f .v.m{font:600 15px JBM,monospace}
.fg-chip{font:500 13px JBM,monospace;color:rgba(20,20,23,.62);border:1px solid rgba(20,20,23,.12);border-radius:6px;padding:1px 7px;background:#F7F5F1}
.fg-cv{position:absolute;overflow:hidden;background-color:#FAF9F6;background-image:radial-gradient(rgba(20,20,23,.14) 1.1px,transparent 1.3px);background-size:22px 22px}
.fg-node{position:absolute;background:#fff;border:1px solid rgba(20,20,23,.14);border-radius:12px;padding:11px 12px 0;box-shadow:0 1px 2px rgba(20,20,23,.05),0 8px 20px rgba(20,20,23,.05)}
.fg-r1{display:flex;align-items:center;gap:8px;height:26px}
.fg-ic{width:26px;height:26px;border-radius:7px;display:flex;align-items:center;justify-content:center;flex:none}
.fg-ic svg{width:16px;height:16px}
.fg-type{font:600 13px JBM,monospace;letter-spacing:.06em;color:rgba(20,20,23,.5)}
.fg-dur{margin-left:auto;font:500 13px JBM,monospace;color:rgba(20,20,23,.45);font-variant-numeric:tabular-nums}
.fg-name{font:650 15px IT,sans-serif;letter-spacing:-.005em;margin-top:9px;white-space:nowrap;color:#141417}
.fg-sub{font:400 13px JBM,monospace;color:rgba(20,20,23,.5);margin-top:3px;white-space:nowrap}
.fg-r4{display:flex;align-items:center;margin-top:10px;height:24px}
.fg-r4 .pillS{padding:3px 8px 3px 7px;gap:4px}
.fg-meta{margin-left:auto;font:500 13px JBM,monospace;color:rgba(20,20,23,.55);white-space:nowrap}
.fg-prog{position:absolute;left:14px;right:14px;top:3px;height:3px;border-radius:2px;background:rgba(59,130,246,.12);overflow:hidden}
.fg-prog i{position:absolute;left:0;top:0;bottom:0;background:#3B82F6;border-radius:2px}
.fg-port{position:absolute;width:10px;height:10px;border-radius:50%;background:#fff;border:1.5px solid rgba(20,20,23,.3)}
.fg-lab{position:absolute;font:500 13px JBM,monospace;padding:2px 8px;border-radius:6px;white-space:nowrap;transform:translate(-50%,-50%)}
.fg-card{position:absolute;background:#fff;border:1px solid rgba(20,20,23,.12);border-radius:12px;box-shadow:0 1px 2px rgba(20,20,23,.05),0 10px 24px rgba(20,20,23,.06)}
.fg-ch{display:flex;align-items:center;gap:8px;height:38px;padding:0 14px;border-bottom:1px solid rgba(20,20,23,.08);font:600 15px IT,sans-serif}
.fg-ch .r{margin-left:auto;font:500 13px JBM,monospace;color:rgba(20,20,23,.45)}
.fg-kv{display:flex;align-items:center;height:21px;font:13px JBM,monospace;white-space:nowrap}
.fg-kv .k{width:132px;color:rgba(20,20,23,.48)}
.fg-kv .v{color:#141417;font-weight:500}
.fg-rp{position:absolute;background:#fff;border-left:1px solid rgba(20,20,23,.1)}
.fg-st{font:650 15px IT,sans-serif;display:flex;align-items:center;gap:8px}
.fg-st .r{margin-left:auto;font:500 13px JBM,monospace;color:rgba(20,20,23,.45)}
.fg-gr{position:absolute;left:0;right:0;height:27px}
.fg-gr .n{position:absolute;left:18px;top:4px;font:500 13px JBM,monospace;white-space:nowrap}
.fg-gr .d{position:absolute;right:18px;top:4px;font:500 13px JBM,monospace;text-align:right;font-variant-numeric:tabular-nums}
.fg-gr .b{position:absolute;top:8px;height:11px;border-radius:3px}
.fg-tile{flex:1;min-width:0;background:#F7F5F1;border:1px solid rgba(20,20,23,.07);border-radius:9px;padding:8px 10px}
.fg-tile .l{font:500 13px JBM,monospace;color:rgba(20,20,23,.48);white-space:nowrap}
.fg-tile .v{font:650 19px IT,sans-serif;margin-top:3px;font-variant-numeric:tabular-nums;white-space:nowrap}
.fg-log{position:absolute;background:#fff;border-top:1px solid rgba(20,20,23,.1)}
.fg-tabs{display:flex;align-items:center;gap:22px;height:42px;padding:0 20px;border-bottom:1px solid rgba(20,20,23,.08);font:500 15px IT,sans-serif;color:rgba(20,20,23,.5)}
.fg-tabs .on{color:#141417;font-weight:650;position:relative;height:42px;display:flex;align-items:center;gap:7px}
.fg-tabs .on:after{content:'';position:absolute;left:0;right:0;bottom:-1px;height:2px;background:#FF5B2E}
.fg-cnt{font:600 13px JBM,monospace;background:rgba(20,20,23,.07);border-radius:5px;padding:0 6px;color:rgba(20,20,23,.7)}
.fg-ln{position:absolute;left:0;right:0;height:21px;font:13px/21px JBM,monospace;white-space:nowrap;padding-left:20px;color:#141417}
.fg-ln .t{color:rgba(20,20,23,.42)}
.fg-ln .lv{display:inline-block;width:52px;margin-left:14px;font-weight:600}
.fg-ln .nd{display:inline-flex;align-items:center;width:118px;font-weight:600;vertical-align:top}
.fg-ln .nd i{display:inline-flex;align-items:center;justify-content:center;width:24px;margin-right:6px;flex:none}
.fg-ln .k{color:rgba(20,20,23,.45)}
.fg-bub{position:absolute;background:#E8EAFD;border-radius:12px 12px 3px 12px;padding:10px 12px 8px;box-shadow:0 1px 1px rgba(20,20,23,.08);font:400 15px/21px IT,sans-serif;color:#141417}
`;
    document.head.appendChild(st);
  }

  // ---------------------------------------------------------------- icons
  const IC = {
    chat: '<path d="M8 2.2c-3.3 0-5.8 2.2-5.8 5 0 1.3.6 2.5 1.6 3.4l-.5 2.6 2.7-1.1c.6.2 1.3.3 2 .3 3.3 0 5.8-2.2 5.8-5.1S11.3 2.2 8 2.2z"/>',
    llm: '<path d="M8 1.6l1.5 4.2 4.2 1.5-4.2 1.5L8 13 6.5 8.8 2.3 7.3l4.2-1.5z" fill="currentColor" stroke="none"/><path d="M12.6 11.2l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z" fill="currentColor" stroke="none"/>',
    db: '<ellipse cx="8" cy="3.9" rx="5" ry="2"/><path d="M3 3.9v8.2c0 1.1 2.2 2 5 2s5-.9 5-2V3.9M3 8c0 1.1 2.2 2 5 2s5-.9 5-2"/>',
    user: '<circle cx="8" cy="5.4" r="2.8"/><path d="M2.7 14.2c.6-2.9 2.7-4.4 5.3-4.4s4.7 1.5 5.3 4.4"/>',
    scout: '<circle cx="7" cy="7" r="4.4"/><path d="M10.3 10.3L14.2 14.2M5 7h4M7 5v4"/>',
    rule: '<path d="M8 1.8l5 2v4.1c0 3-2.2 5.3-5 6.3-2.8-1-5-3.3-5-6.3V3.8z"/><path d="M5.7 8l1.6 1.6 3-3"/>',
    pdf: '<path d="M3.8 1.8h5.4L12.6 5.2v9H3.8z"/><path d="M9 1.8v3.5h3.6M6 8.6h4.5M6 11.2h4.5"/>',
    send: '<path d="M14.2 1.8L6.9 9.1M14.2 1.8L9.6 14.2 6.9 9.1 1.8 6.4z"/>',
    log: '<path d="M3.5 1.9h9v12.2h-9z"/><path d="M6 5.2h4M6 8h4M6 10.8h2.4"/>',
    clock: '<circle cx="8" cy="8" r="6"/><path d="M8 4.7V8l2.3 1.6"/>',
    human: '<circle cx="6.3" cy="5.3" r="2.6"/><path d="M1.8 14c.5-2.7 2.3-4.1 4.5-4.1 1.3 0 2.4.4 3.2 1.2M10.2 12.3l1.6 1.6 2.8-3"/>',
    wf: '<circle cx="3.5" cy="8" r="1.8"/><circle cx="12.5" cy="3.8" r="1.8"/><circle cx="12.5" cy="12.2" r="1.8"/><path d="M5.3 8h2.2c1.2 0 1.6-.8 2-2l.4-.9a2 2 0 0 1 1-1.1M7.5 8c1.2 0 1.6.8 2 2l.4.9a2 2 0 0 0 1 1.1"/>',
  };
  const svgI = (k, sw = 1.7) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${IC[k]}</svg>`;
  // neutral marks, no third-party logos: 'chat' (the chat channel), 'erp' (the stock system), 'client' (FILM_CONFIG.client).
  // A real film that names a product swaps in its official SVG from assets/logos/ here.
  const MARK = (h, bg, k) => `<span style="display:inline-flex;flex:none;width:${h}px;height:${h}px;border-radius:${Math.round(h * .26)}px;background:${bg};color:#fff;align-items:center;justify-content:center;vertical-align:middle">${svgI(k, 1.8).replace('<svg', `<svg style="width:${Math.round(h * .7)}px;height:${Math.round(h * .7)}px"`)}</span>`;
  const LG = (k, h) => {
    if (k === 'client') return CLOGO(h);   // the client's logo (see CLI above)
    if (k === 'erp') return MARK(h, CL.info, 'db');
    return MARK(h, CL.chat, 'chat');
  };
  const TICK = '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M2.4 6.3l2.3 2.3 4.9-5.1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const SPIN = '<svg width="12" height="12" viewBox="-6 -6 12 12"><g><circle r="4.4" fill="none" stroke="currentColor" stroke-opacity=".25" stroke-width="2"/><path d="M0 -4.4A4.4 4.4 0 0 1 4.4 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></g></svg>';
  const DOT = '<svg width="8" height="8" viewBox="0 0 8 8"><circle cx="4" cy="4" r="3.2" fill="currentColor"/></svg>';

  // ---------------------------------------------------------------- time map (lt -> simulated run seconds)
  const KF = [[0.5, 0], [0.8, 0.041], [1.0, 0.06], [2.0, 2.18], [2.2, 2.2], [2.55, 2.486], [2.75, 2.612], [4.35, 16.4], [4.55, 16.42], [4.75, 16.438], [4.95, 16.46], [6.35, 26.8], [6.55, 26.84], [7.0, 28.02], [7.2, 28.04], [7.5, 28.38], [7.65, 28.39], [7.8, 28.41]];
  const END = 28.41;
  function simAt(t) {
    if (t <= KF[0][0]) return t - KF[0][0];
    for (let i = 0; i < KF.length - 1; i++) if (t <= KF[i + 1][0]) return lerp(KF[i][1], KF[i + 1][1], (t - KF[i][0]) / (KF[i + 1][0] - KF[i][0]));
    return END;
  }
  function ltAt(s) {
    if (s <= 0) return KF[0][0] + s;
    for (let i = 0; i < KF.length - 1; i++) if (s <= KF[i + 1][1]) return lerp(KF[i][0], KF[i + 1][0], (s - KF[i][1]) / (KF[i + 1][1] - KF[i][1]));
    return KF[KF.length - 1][0];
  }
  const T0 = 14 * 3600 + 22 * 60 + 5; // 14:22:05.000
  const clk = (s, ms = true) => { const x = T0 + s; const hh = Math.floor(x / 3600), mm = Math.floor(x / 60) % 60, ss = Math.floor(x) % 60, m3 = Math.floor((x - Math.floor(x)) * 1000 + 1e-6); return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}` + (ms ? '.' + String(m3).padStart(3, '0') : ''); };
  const fdur = (s) => s < 1 ? Math.max(1, Math.round(s * 1000)) + ' ms' : (s < 10 ? s.toFixed(2) : s.toFixed(1)) + ' s';

  // ---------------------------------------------------------------- nodes
  const NODES = [
    { id: 'wh', g: 'webhook', name: 'Chat webhook', type: 'HOOK', sub: 'trigger · inbound', icon: 'chat', logo: 'chat', col: CL.chat, c: 0, r: 1, s: 0, e: 0.041, meta: '1 item', res: '1 message parsed', run: 'receiving…' },
    { id: 'ic', g: 'intent_classify', name: 'Intent classifier', type: 'LLM', sub: 'LLM · router/fast', icon: 'llm', col: CL.vio, c: 1, r: 1, s: 0.06, e: 2.18, meta: '1 item', res: 'stock_and_price', run: 'classifying…' },
    { id: 'sl', g: 'stock_lookup', name: 'Stock lookup', type: 'ERP', sub: 'your ERP · inventory API', icon: 'db', logo: 'erp', col: CL.info, c: 2, r: 0, s: 2.2, e: 2.612, meta: '1 item', res: '300 in Warehouse A', run: 'querying items…' },
    { id: 'cp', g: 'customer_profile', name: 'Customer profile', type: 'CRM', sub: 'your CRM · account', icon: 'user', logo: 'client', col: CL.acc, c: 2, r: 1, s: 2.2, e: 2.486, meta: '1 item', res: 'gold tier · NET30', run: 'loading account…' },
    { id: 'mp', g: 'market_price', name: 'Market price', type: 'SCOUT', sub: 'price scout', icon: 'scout', col: '#D08A0E', c: 2, r: 2, s: 2.2, e: 16.4, meta: '12 items', res: 'median USD 163.20', prog: true },
    { id: 'fc', g: 'floor_check', name: 'Pricing floor check', type: 'RULE', sub: 'rule · floor v3', icon: 'rule', col: CL.ink, c: 3, r: 1, s: 16.42, e: 16.438, meta: '1 item', res: '8.4% above floor', run: 'evaluating…', branch: true },
    { id: 'qg', g: 'quote_generate', name: 'Quote from CRM', type: 'PDF', sub: 'your CRM price logic', icon: 'pdf', col: CL.err, c: 4, r: 0, s: 16.46, e: 26.8, meta: '1 item', res: 'Q-1042 ready', prog: true },
    { id: 'ha', g: 'human_approval', name: 'Human approval', type: 'HUMAN', sub: 'product manager', icon: 'human', col: '#6B6B73', c: 4, r: 2, skip: true },
    { id: 'sr', g: 'send_reply', name: 'Send reply', type: 'CHAT', sub: 'chat API', icon: 'send', logo: 'chat', col: CL.chat, c: 5, r: 0, s: 26.84, e: 28.02, meta: '1 item', res: 'delivered ✓✓', run: 'uploading PDF…' },
    { id: 'lc', g: 'log_crm', name: 'Log to CRM', type: 'CRM', sub: 'your CRM · deals', icon: 'log', logo: 'client', col: CL.acc, c: 5, r: 1, s: 28.04, e: 28.38, meta: '1 item', res: 'D-301 → Quoted', run: 'upserting deal…' },
    { id: 'fu', g: 'followup_24h', name: 'Schedule follow-up', type: 'DELAY', sub: 'delay · 24h', icon: 'clock', col: '#6B6B73', c: 5, r: 2, s: 28.39, e: 28.41, meta: '1 item', res: 'Mar 12 · 14:22', run: 'scheduling…' },
  ];
  const NB = {}; NODES.forEach(n => { NB[n.id] = n; if (!n.skip) { n.ls = ltAt(n.s); n.le = ltAt(n.e); } });

  // ---------------------------------------------------------------- layout
  const BAR = 44, HEAD = 68, RP = 392, LOGH = 232;
  const CW = W - RP, CY = BAR + HEAD, CH = H - CY - LOGH;
  const NW = 160, NH = 124, MX = 24;
  const GX = (CW - 2 * MX - 6 * NW) / 5;
  const RG = (CH - 60 - 3 * NH) / 2;
  const nx = c => MX + c * (NW + GX), ny = r => 30 + r * (NH + RG);

  const win = $('div', 'win fg', host, null, `left:0;top:0;width:${W}px;height:${H}px`);
  $('div', 'bar', win, `<i></i><i></i><i></i><span class="ttl">acme-agents / workflows / chat-quote-agent / executions</span>`);

  // ---------------------------------------------------------------- header
  const hd = $('div', 'fg-head', win, `
    <div class="fg-f" style="display:flex;align-items:center;gap:12px"><span class="fg-ic" style="width:36px;height:36px;border-radius:9px;background:${rgba(CL.acc, .12)};color:${CL.acc}">${svgI('wf', 1.6).replace('<svg', '<svg style="width:20px;height:20px"')}</span>
      <div><div class="l">workflow</div><div class="v">Chat quote agent <span class="fg-chip">v3</span><span class="fg-chip">prod</span></div></div></div>
    <div class="fg-f"><div class="l">run id</div><div class="v m">run_4a91d0</div></div>
    <div class="fg-f"><div class="l">trigger</div><div class="v">${LG('chat', 18)}<span data-k="trg">14:22:05 · Example Foods Ltd</span></div></div>
    <div class="fg-f"><div class="l">elapsed</div><div class="v m" data-k="el" style="min-width:74px">0.0 s</div></div>
    <div class="fg-f"><div class="l">nodes</div><div class="v m" data-k="nd">0 / 10</div></div>
    <div class="fg-f" style="margin-left:auto"><div class="l" style="text-align:right">status</div><div class="v" style="justify-content:flex-end"><span class="pillS" data-k="pill"></span><span class="mono" data-k="stx" style="font:500 15px JBM,monospace;color:rgba(20,20,23,.7)"></span></div></div>
    <div data-k="pb" style="position:absolute;left:0;bottom:-1px;height:2px;background:${CL.acc}"></div>
  `, `left:0;top:${BAR}px;width:${W}px;height:${HEAD}px`);
  const hEl = q(hd, '[data-k=el]'), hNd = q(hd, '[data-k=nd]'), hPill = q(hd, '[data-k=pill]'), hStx = q(hd, '[data-k=stx]'), hPb = q(hd, '[data-k=pb]'), hTrg = q(hd, '[data-k=trg]');

  // ---------------------------------------------------------------- canvas
  const cv = $('div', 'fg-cv', win, null, `left:0;top:${CY}px;width:${CW}px;height:${CH}px`);
  const svgNS = 'http://www.w3.org/2000/svg';
  const esvg = document.createElementNS(svgNS, 'svg'); esvg.setAttribute('width', CW); esvg.setAttribute('height', CH); esvg.style.cssText = 'position:absolute;left:0;top:0;overflow:visible'; cv.appendChild(esvg);
  const mk = (tag, attrs, par) => { const e = document.createElementNS(svgNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); (par || esvg).appendChild(e); return e; };
  const defs = mk('defs', {});
  defs.innerHTML = `<filter id="fg-glow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="3.2"/></filter>`;

  // bezier helpers
  function cub(p0, p1, p2, p3) {
    const pts = []; let L = 0, px = 0, py = 0;
    for (let i = 0; i <= 80; i++) {
      const t = i / 80, m = 1 - t;
      const x = m * m * m * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t * t * t * p3[0];
      const y = m * m * m * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t * t * t * p3[1];
      if (i) L += Math.hypot(x - px, y - py); pts.push([x, y, L]); px = x; py = y;
    }
    return { d: `M${p0[0]},${p0[1]} C${p1[0]},${p1[1]} ${p2[0]},${p2[1]} ${p3[0]},${p3[1]}`, pts, L };
  }
  function ptAt(g, u) {
    const s = clamp(u) * g.L, P_ = g.pts; let lo = 0, hi = P_.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P_[m][2] < s) lo = m; else hi = m; }
    const a = P_[lo], b = P_[hi], f = (s - a[2]) / ((b[2] - a[2]) || 1);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  }
  const R = id => { const n = NB[id]; return [nx(n.c) + NW, ny(n.r) + NH / 2]; };
  const Lp = id => { const n = NB[id]; return [nx(n.c), ny(n.r) + NH / 2]; };
  const Tp = id => { const n = NB[id]; return [nx(n.c) + NW / 2, ny(n.r)]; };
  const Bp = id => { const n = NB[id]; return [nx(n.c) + NW / 2, ny(n.r) + NH]; };
  const hz = (a, b) => { const k = (b[0] - a[0]) * .55; return cub(a, [a[0] + k, a[1]], [b[0] - k, b[1]], b); };
  const vt = (a, b) => { const k = (b[1] - a[1]) * .5; return cub(a, [a[0], a[1] + k], [b[0], b[1] - k], b); };
  const el = (a, b) => cub(a, [a[0], lerp(a[1], b[1], .78)], [lerp(a[0], b[0], .35), b[1]], b);

  const EDGES = [
    { a: 'wh', b: 'ic', g: hz(R('wh'), Lp('ic')) },
    { a: 'ic', b: 'sl', g: hz(R('ic'), Lp('sl')) },
    { a: 'ic', b: 'cp', g: hz(R('ic'), Lp('cp')) },
    { a: 'ic', b: 'mp', g: hz(R('ic'), Lp('mp')) },
    { a: 'sl', b: 'fc', g: hz(R('sl'), Lp('fc')) },
    { a: 'cp', b: 'fc', g: hz(R('cp'), Lp('fc')) },
    { a: 'mp', b: 'fc', g: hz(R('mp'), Lp('fc')) },
    { a: 'fc', b: 'qg', g: el(Tp('fc'), Lp('qg')), lab: 'price within floor', lp: [Tp('fc')[0], (ny(0) + NH + ny(1)) / 2] },
    { a: 'fc', b: 'ha', g: el(Bp('fc'), Lp('ha')), lab: 'price below floor', lp: [Bp('fc')[0], (ny(1) + NH + ny(2)) / 2], dead: true },
    { a: 'ha', b: 'qg', g: vt(Tp('ha'), Bp('qg')), lab: 'if manager approves', lp: [Tp('ha')[0], ny(1) + NH / 2], dead: true },
    { a: 'qg', b: 'sr', g: hz(R('qg'), Lp('sr')) },
    { a: 'sr', b: 'lc', g: vt(Bp('sr'), Tp('lc')) },
    { a: 'lc', b: 'fu', g: vt(Bp('lc'), Tp('fu')) },
  ];
  EDGES.forEach(E_ => {
    E_.base = mk('path', { d: E_.g.d, fill: 'none', stroke: 'rgba(20,20,23,.2)', 'stroke-width': 1.6, 'stroke-dasharray': E_.dead ? '5 5' : 'none' });
    if (!E_.dead) {
      E_.done = mk('path', { d: E_.g.d, fill: 'none', stroke: CL.ok, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-dasharray': `${E_.g.L} ${E_.g.L + 10}` });
      E_.flow = mk('path', { d: E_.g.d, fill: 'none', stroke: CL.ok, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-dasharray': '2 12', opacity: 0 });
      E_.glow = mk('circle', { r: 9, fill: CL.acc, opacity: 0, filter: 'url(#fg-glow)' });
      E_.trail = [0, 1, 2].map(i => mk('circle', { r: 3 - i * .7, fill: CL.acc, opacity: 0 }));
      E_.head = mk('circle', { r: 5, fill: CL.acc, stroke: '#fff', 'stroke-width': 2, opacity: 0 });
      E_.drip = [0, 1, 2].map(() => mk('circle', { r: 3, fill: CL.ok, opacity: 0 }));
    }
    E_.from = NB[E_.a]; E_.to = NB[E_.b];
    if (E_.lab) {
      E_.labEl = $('div', 'fg-lab', cv, E_.lab, `left:${E_.lp[0]}px;top:${E_.lp[1]}px;background:#fff;border:1px solid rgba(20,20,23,.14);color:rgba(20,20,23,.55)`);
    }
  });

  // inbound message popover (over column 0-1, top row)
  const popW = 2 * NW + GX, popX = MX, popY = 18, popH = ny(1) - 20 - popY;
  const pop = $('div', 'fg-card', cv, `
    <div class="fg-ch">${LG('chat', 18)}Inbound chat message<span class="r">14:22:05.000</span></div>
    <div style="padding:10px 14px 0">
      <div style="display:flex;align-items:center;gap:8px;font:600 15px IT,sans-serif">Example Foods Ltd · Dana K. <span style="font:400 13px JBM,monospace;color:rgba(20,20,23,.5)">+1 555 ••• 0142</span></div>
      <div style="margin-top:8px;background:#F4F2EE;border-radius:4px 12px 12px 12px;padding:8px 11px;font:400 15px/21px IT,sans-serif">Do you have 120 units of the Gripper kit G2? Need a price today.</div>
    </div>
    <div style="position:absolute;left:14px;right:14px;bottom:12px;display:flex;align-items:center;gap:8px;font:13px JBM,monospace;color:rgba(20,20,23,.45)"><span style="white-space:nowrap">msg…7Q · en</span>
      <span data-k="ichip" style="margin-left:auto;display:flex;align-items:center;gap:6px;white-space:nowrap;flex:none;padding:2px 8px;border-radius:6px;background:rgba(124,92,255,.1);color:#7C5CFF;font-weight:600">${svgI('llm').replace('<svg', '<svg style="width:12px;height:12px"')}stock_and_price · 0.97</span></div>`, `left:${popX}px;top:${popY}px;width:${popW}px;height:${popH}px;transform-origin:${NW / 2}px ${popH + 10}px`);
  const iChip = q(pop, '[data-k=ichip]');
  const popTail = $('div', '', pop, null, `position:absolute;left:${NW / 2 - 7}px;bottom:-8px;width:14px;height:14px;background:#fff;border-right:1px solid rgba(20,20,23,.12);border-bottom:1px solid rgba(20,20,23,.12);transform:rotate(45deg)`);

  // run state card (column 0-1, bottom row)
  const stY = ny(1) + NH + 22, stH = CH - stY - 16;
  const stc = $('div', 'fg-card', cv, `<div class="fg-ch"><span style="display:flex;color:rgba(20,20,23,.55)">${svgI('db', 1.6).replace('<svg', '<svg style="width:15px;height:15px"')}</span>Run state<span class="r" data-k="sv">v0</span></div><div data-k="rows" style="padding:8px 14px 0"></div>`, `left:${MX}px;top:${stY}px;width:${popW}px;height:${stH}px`);
  const STATE = [
    ['intent', '"stock_and_price"', 2.112],
    ['skus', '[GRP-G2] × 120', 2.18],
    ['customer.tier', '"gold" · NET30', 2.486],
    ['stock.on_hand', '300 · Warehouse A', 2.612],
    ['market.p50', 'USD 163.20', 16.4],
    ['floor', 'USD 152.00 · within (+8.4%)', 16.438],
    ['quote.total', 'USD 19,776.00', 21.9],
  ];
  const stRows = q(stc, '[data-k=rows]'), stVer = q(stc, '[data-k=sv]');
  STATE.forEach(s => { s.el = $('div', 'fg-kv', stRows, `<span class="k">${s[0]}</span><span class="v">${s[1]}</span>`); s.v = q(s.el, '.v'); s.lt = ltAt(s[2]); });

  // nodes DOM
  NODES.forEach(n => {
    const x = nx(n.c), y = ny(n.r);
    n.el = $('div', 'fg-node', cv, `
      <div class="fg-r1">${n.logo ? `<span class="fg-ic" style="background:#fff;border:1px solid rgba(20,20,23,.12);${n.logo === 'client' ? 'width:auto;padding:0 5px' : ''}">${n.logo === 'client' ? LG('client', 12) : LG(n.logo, 17)}</span>` : `<span class="fg-ic" style="background:${rgba(n.col.length === 7 ? n.col : '#6B6B73', .12)};color:${n.col}">${svgI(n.icon)}</span>`}<span class="fg-type">${n.type}</span><span class="fg-dur">—</span></div>
      <div class="fg-name">${n.name}</div>
      <div class="fg-sub">${n.sub}</div>
      <div class="fg-r4"><span class="pillS st-idle">idle</span><span class="fg-meta"></span></div>
      ${n.prog ? '<div class="fg-prog"><i></i></div>' : ''}`, `left:${x}px;top:${y}px;width:${NW}px;height:${NH}px`);
    n.subEl = q(n.el, '.fg-sub'); n.dur = q(n.el, '.fg-dur'); n.pill = q(n.el, '.pillS'); n.metaEl = q(n.el, '.fg-meta'); n.pr = q(n.el, '.fg-prog i'); n.st = '';
    const port = (l, t) => $('div', 'fg-port', n.el, null, `left:${l}px;top:${t}px`);
    n.ports = [];
    if (n.id !== 'wh') n.ports.push(port(-6, NH / 2 - 6));
    if (['wh', 'ic', 'sl', 'cp', 'mp', 'qg'].includes(n.id)) n.ports.push(port(NW - 6, NH / 2 - 6));
    if (n.id === 'fc') { n.ports.push(port(NW / 2 - 6, -6)); n.ports.push(port(NW / 2 - 6, NH - 6)); }
    if (n.id === 'sr' || n.id === 'lc') n.ports.push(port(NW / 2 - 6, NH - 6));
    if (n.id === 'lc' || n.id === 'fu') n.ports.push(port(NW / 2 - 6, -6));
    if (n.id === 'ha') n.ports.push(port(NW / 2 - 6, -6));
    if (n.id === 'qg') n.ports.push(port(NW / 2 - 6, NH - 6));
  });

  // canvas corner: zoom widget
  $('div', '', cv, `<span style="padding:0 10px">−</span><span style="padding:0 10px;border-left:1px solid rgba(20,20,23,.1);border-right:1px solid rgba(20,20,23,.1)">100%</span><span style="padding:0 10px">+</span>`, `position:absolute;right:${MX}px;bottom:10px;display:none`);

  // ---------------------------------------------------------------- right panel
  const rp = $('div', 'fg-rp', win, null, `left:${CW}px;top:${CY}px;width:${RP}px;height:${H - CY}px`);
  const gTitle = $('div', 'fg-st', rp, `Execution timeline<span class="r" data-k="gt">0.0 s</span>`, 'position:absolute;left:18px;right:18px;top:16px');
  const gT = q(gTitle, '[data-k=gt]');
  const GNX = 146, GDW = 62, GBX = GNX, GBW = RP - GNX - GDW - 18, GY = 76, GRH = 27, GMAX = 30;
  const gx = s => GBX + GBW * clamp(s / GMAX);
  // axis
  const ax = $('div', '', rp, null, `position:absolute;left:0;top:48px;width:${RP}px;height:22px`);
  [0, 10, 20, 30].forEach(s => $('div', '', ax, s + 's', `position:absolute;left:${gx(s)}px;top:2px;transform:translateX(${s === 0 ? '0' : s === 30 ? '-100%' : '-50%'});font:500 13px JBM,monospace;color:rgba(20,20,23,.42)`));
  const gGrid = $('div', '', rp, null, `position:absolute;left:0;top:${GY - 4}px;width:${RP}px;height:${GRH * 11 + 6}px`);
  [0, 5, 10, 15, 20, 25, 30].forEach(s => $('div', '', gGrid, null, `position:absolute;left:${gx(s)}px;top:0;bottom:0;width:1px;background:rgba(20,20,23,${s % 10 ? .04 : .08})`));
  const GORD = ['wh', 'ic', 'sl', 'cp', 'mp', 'fc', 'ha', 'qg', 'sr', 'lc', 'fu'];
  GORD.forEach((id, i) => {
    const n = NB[id];
    const row = $('div', 'fg-gr', rp, `<span class="n">${n.g}</span><span class="b"></span><span class="d"></span>`, `top:${GY + i * GRH}px;${i % 2 ? '' : 'background:rgba(20,20,23,.018)'}`);
    n.gn = q(row, '.n'); n.gb = q(row, '.b'); n.gd = q(row, '.d');
    if (n.skip) { n.gb.style.cssText += `;left:${gx(16.44)}px;width:${GBW - (gx(16.44) - GBX)}px;background:repeating-linear-gradient(135deg,rgba(20,20,23,.09) 0 4px,transparent 4px 8px);opacity:0`; n.gd.textContent = 'skipped'; n.gd.style.color = 'rgba(20,20,23,.35)'; }
  });
  const gCur = $('div', '', rp, `<b style="position:absolute;left:-4px;top:-5px;width:9px;height:9px;border-radius:50%;background:${CL.acc}"></b>`, `position:absolute;top:${GY - 4}px;height:${GRH * 11 + 6}px;width:1.5px;background:${CL.acc}`);

  // summary tiles
  const SY = GY + GRH * 11 + 26;
  $('div', '', rp, null, `position:absolute;left:18px;right:18px;top:${SY - 12}px;height:1px;background:rgba(20,20,23,.08)`);
  const sumT = $('div', 'fg-st', rp, `Run summary<span class="r" data-k="api">0 API calls · 0 retries</span>`, `position:absolute;left:18px;right:18px;top:${SY + 4}px`);
  const sumApi = q(sumT, '[data-k=api]');
  const tiles = $('div', '', rp, null, `position:absolute;left:18px;right:18px;top:${SY + 36}px;display:flex;gap:8px`);
  const TL_ = ['LLM calls', 'tokens', 'cost'].map(l => { const t = $('div', 'fg-tile', tiles, `<div class="l">${l}</div><div class="v">0</div>`); return q(t, '.v'); });

  // output
  const OY = SY + 118;
  $('div', '', rp, null, `position:absolute;left:18px;right:18px;top:${OY - 12}px;height:1px;background:rgba(20,20,23,.08)`);
  const oTitle = $('div', 'fg-st', rp, `Output<span style="font:500 13px JBM,monospace;color:rgba(20,20,23,.45)">send_reply</span><span class="pillS st-idle" data-k="op" style="margin-left:auto">pending</span>`, `position:absolute;left:18px;right:18px;top:${OY + 2}px`);
  const oPill = q(oTitle, '[data-k=op]');
  const chat = $('div', '', rp, null, `position:absolute;left:18px;right:18px;top:${OY + 38}px;bottom:16px;border-radius:12px;background:#F4F2EE;overflow:hidden;background-image:radial-gradient(rgba(20,20,23,.05) 1px,transparent 1.2px);background-size:14px 14px`);
  const chatHd = $('div', '', chat, `<span style="width:26px;height:26px;border-radius:50%;background:#C9D3DB;display:inline-flex;align-items:center;justify-content:center;font:700 13px IT;color:#fff">EF</span><span style="font:600 15px IT,sans-serif">Example Foods Ltd</span><span style="margin-left:auto;display:flex;align-items:center;gap:6px;font:13px JBM,monospace;color:rgba(20,20,23,.5)">${LG('chat', 16)}Chat</span>`, 'position:absolute;left:0;right:0;top:0;height:40px;display:flex;align-items:center;gap:9px;padding:0 12px;background:rgba(255,255,255,.75);border-bottom:1px solid rgba(20,20,23,.06)');
  const REPLY = 'Yes, 300 units in stock in Warehouse A. Your price: $164.80 per unit for 120.'; // same words as UI_ChatDesk
  const bubW = RP - 36 - 40;
  const bub = $('div', 'fg-bub', chat, `<div data-k="tx"></div><div data-k="att" style="margin-top:8px;display:flex;align-items:center;gap:9px;background:rgba(255,255,255,.6);border-radius:8px;padding:6px 9px"><span style="width:28px;height:32px;border-radius:4px;background:${CL.err};color:#fff;font:700 9px JBM;display:flex;align-items:flex-end;justify-content:center;padding-bottom:4px">PDF</span><span><div style="font:600 14px IT,sans-serif">Q-1042.pdf</div><div style="font:13px JBM,monospace;color:rgba(20,20,23,.5)">1 page · 84 KB</div></span></div><div data-k="tm" style="text-align:right;font:13px JBM,monospace;color:rgba(20,20,23,.45);margin-top:4px;display:flex;justify-content:flex-end;align-items:center;gap:5px"><span data-k="tt">14:22</span><span data-k="ck"></span></div>`, `right:12px;top:52px;width:${bubW}px`);
  const bTx = q(bub, '[data-k=tx]'), bAtt = q(bub, '[data-k=att]'), bTt = q(bub, '[data-k=tt]'), bCk = q(bub, '[data-k=ck]');
  const wait = $('div', '', chat, 'waiting for quote_generate…', 'position:absolute;left:0;right:0;top:120px;text-align:center;font:13px JBM,monospace;color:rgba(20,20,23,.4)');
  const CKS = (c) => `<svg width="18" height="12" viewBox="0 0 18 12"><path d="M1.5 6.5l3 3 6-7M7.5 9.5l1 0.8 6-7.3" fill="none" stroke="${c}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  // ---------------------------------------------------------------- logs
  const lg = $('div', 'fg-log', win, null, `left:0;top:${H - LOGH}px;width:${CW}px;height:${LOGH}px`);
  const tabs = $('div', 'fg-tabs', lg, `<span class="on">Logs <span class="fg-cnt" data-k="lc">0</span></span><span>Input</span><span>Output</span><span>Trace</span><span>Metrics</span>
    <span style="margin-left:auto;font:500 13px JBM,monospace;color:rgba(20,20,23,.5);border:1px solid rgba(20,20,23,.12);border-radius:6px;padding:3px 9px">level: all ▾</span>
    <span style="font:500 13px JBM,monospace;color:rgba(20,20,23,.5);border:1px solid rgba(20,20,23,.12);border-radius:6px;padding:3px 9px">node: all ▾</span>
    <span style="display:flex;align-items:center;gap:7px;font:600 13px JBM,monospace;color:${CL.ok}"><b data-k="lv" style="width:8px;height:8px;border-radius:50%;background:${CL.ok}"></b>LIVE TAIL</span>`);
  const lCnt = q(tabs, '[data-k=lc]'), lLive = q(tabs, '[data-k=lv]');
  const LA_TOP = 48, LH = 21, LROWS = 8;
  const lArea = $('div', '', lg, null, `position:absolute;left:0;right:0;top:${LA_TOP}px;height:${LH * LROWS + 4}px;overflow:hidden`);
  const lInner = $('div', '', lArea, null, 'position:absolute;left:0;right:0;top:0');
  const lMask = $('div', '', lArea, null, 'position:absolute;left:0;right:0;top:0;height:16px;background:linear-gradient(#fff,rgba(255,255,255,0))');
  const lPh = $('div', 'fg-ln', lArea, '<span class="t">listening on chat-gw · queue=chat-inbound · 0 events for this run</span>', 'top:0');
  const NDC = { webhook: CL.chat, intent: CL.vio, engine: 'rgba(20,20,23,.7)', stock: CL.info, crm: CL.acc, scout: '#C27C0E', rule: CL.ink, quote: CL.err, chat: CL.chat, sched: 'rgba(20,20,23,.6)' };
  const NLG = { webhook: LG('chat', 14), chat: LG('chat', 14), stock: LG('erp', 14), crm: LG('client', 9) };
  const LVC = { INFO: CL.info, DEBUG: 'rgba(20,20,23,.4)', WARN: '#C27C0E' };
  const LOGS = [
    [0.000, 'INFO', 'webhook', 'POST /hooks/chat/inbound from=+1555•••0142 contact="Example Foods Ltd" type=text'],
    [0.018, 'DEBUG', 'webhook', 'msg_id=msg.HC9xK2Pq…7Q lang=en chars=64 signature=valid'],
    [0.041, 'INFO', 'engine', 'run.start id=run_4a91d0 workflow=chat-quote-agent@v3 env=prod'],
    [0.061, 'INFO', 'intent', 'llm.call route=fast tokens_in=760 schema=QuoteIntent'],
    [1.380, 'DEBUG', 'intent', 'entities sku_hint="Gripper kit G2" qty=120 urgency=today'],
    [2.112, 'INFO', 'intent', 'intent=stock_and_price confidence=0.97 skus=1 lang=en'],
    [2.180, 'INFO', 'engine', 'fan_out branches=3 → stock_lookup customer_profile market_price'],
    [2.214, 'INFO', 'stock', 'GET erp/items?sku=GRP-G2 site=WH-A'],
    [2.240, 'INFO', 'scout', 'scan sources=12 regions=N,S,E,W sku=GRP-G2'],
    [2.486, 'INFO', 'crm', 'crm.accounts.get account="Example Foods Ltd" contact="Dana K." tier=gold terms=NET30'],
    [2.612, 'INFO', 'stock', 'GRP-G2 on_hand=300 wh=WH-A reserved=0 latency=412ms'],
    [4.10, 'DEBUG', 'scout', 'src=02/12 kind=distributor region=N unit=USD 158.00 in_stock=true'],
    [6.20, 'DEBUG', 'scout', 'src=04/12 kind=marketplace region=S unit=USD 169.00 in_stock=true'],
    [8.30, 'DEBUG', 'scout', 'src=06/12 kind=distributor region=E unit=USD 161.00 in_stock=true'],
    [10.40, 'DEBUG', 'scout', 'src=08/12 kind=reseller region=N unit=USD 162.40 in_stock=limited'],
    [12.50, 'WARN', 'scout', 'src=10/12 kind=portal region=S timeout=4000ms retry=1'],
    [14.60, 'DEBUG', 'scout', 'src=12/12 kind=marketplace region=W unit=USD 174.00 in_stock=true'],
    [16.380, 'INFO', 'scout', 'market p10=USD 158.00 p50=USD 163.20 p90=USD 174.00 n=12 conf=0.91'],
    [16.421, 'INFO', 'rule', 'floor_check sku=GRP-G2 offer=USD 164.80 floor=USD 152.00 result=within_floor margin=+8.4%'],
    [16.438, 'INFO', 'engine', 'branch=within_floor skip=human_approval'],
    [16.470, 'INFO', 'quote', 'crm.quote.build source=crm rule=last_price+list account="Example Foods Ltd" currency=USD'],
    [21.900, 'DEBUG', 'quote', 'draft lines=1 qty=120 unit=USD 164.80 total=USD 19,776.00 validity=7d'],
    [25.100, 'INFO', 'quote', 'pdf.render file=Q-1042.pdf pages=1 size=84KB'],
    [26.850, 'INFO', 'chat', 'POST /messages to=+1555•••0142 type=text+document'],
    [28.020, 'INFO', 'chat', 'status=delivered msg=HC9x…a91 sent_at=14:22:33'],
    [28.210, 'INFO', 'crm', 'crm.deals.upsert deal=D-301 quote=Q-1042 stage=Quoted amount=USD 19,776.00'],
    [28.392, 'INFO', 'sched', 'followup.create at=2027-03-12T14:22:33 channel=chat owner=sales.us'],
    [28.410, 'INFO', 'engine', 'run.complete status=success nodes=10/11 skipped=1 duration=28.4s'],
  ];
  const kv = s => s.replace(/(^|\s)([a-z_][\w.$]*)=("[^"]*"|\S+)/gi, (m, sp, k, v) => `${sp}<span class="k">${k}=</span>${v}`);
  LOGS.forEach((L_, i) => {
    L_.lt = ltAt(L_[0]);
    L_.el = $('div', 'fg-ln', lInner, `<span class="t">${clk(L_[0])}</span><span class="lv" style="color:${LVC[L_[1]]}">${L_[1]}</span><span class="nd" style="color:${NDC[L_[2]]}"><i>${NLG[L_[2]] || ''}</i>${L_[2]}</span>${kv(L_[3])}`, `top:${i * LH}px;opacity:0`);
  });

  // ---------------------------------------------------------------- per-node helpers
  const setPill = (el, st) => {
    if (el._st === st) return; el._st = st;
    if (st === 'run') { el.className = 'pillS st-run'; el.innerHTML = SPIN + 'running'; el._g = q(el, 'g'); }
    else if (st === 'ok') { el.className = 'pillS st-ok'; el.innerHTML = TICK + 'done'; }
    else if (st === 'skip') { el.className = 'pillS st-idle'; el.innerHTML = 'not taken'; }
    else { el.className = 'pillS st-idle'; el.innerHTML = 'idle'; }
  };

  // ---------------------------------------------------------------- update
  function update(lt) {
    const t = lt * SPD;
    const sim = simAt(t);
    const done = sim >= END - 1e-9;

    // header
    if (sim < 0) {
      setPill(hPill, 'idle'); hPill.innerHTML = DOT + 'listening'; hPill._st = 'listen';
      hStx.textContent = 'waiting for inbound message';
      hTrg.textContent = 'chat · inbound';
    } else {
      hTrg.textContent = '14:22:05 · Example Foods Ltd';
      if (!done) { setPill(hPill, 'run'); hStx.textContent = 'executing · ' + (NODES.filter(n => !n.skip && sim >= n.s && sim < n.e).map(n => n.g)[0] || 'dispatch'); }
      else { if (hPill._st !== 'done') { hPill.className = 'pillS st-ok'; hPill.innerHTML = TICK + 'completed'; hPill._st = 'done'; } hStx.textContent = '· reply sent 14:22:33 · 28.4 s'; }
    }
    if (hPill._g) hPill._g.setAttribute('transform', `rotate(${t * 400})`);
    const el_ = Math.max(0, sim);
    hEl.textContent = el_.toFixed(1) + ' s';
    const nDone = NODES.filter(n => !n.skip && sim >= n.e).length;
    hNd.innerHTML = `${nDone} / 10${sim >= 16.438 ? ' <span style="color:rgba(20,20,23,.4);font-weight:500">+1 skip</span>' : ''}`;
    hPb.style.width = (W * clamp(sim / END)) + 'px';
    hPb.style.opacity = done ? 1 - P(t, 7.9, 8.4) * .7 : 1;

    // nodes
    NODES.forEach(n => {
      let st;
      if (n.skip) st = sim >= 16.438 ? 'skip' : 'idle';
      else st = sim < n.s ? 'idle' : sim < n.e ? 'run' : 'ok';
      setPill(n.pill, st);
      if (n.pill._g) n.pill._g.setAttribute('transform', `rotate(${t * 420})`);
      const s = n.el.style;
      if (n.skip) {
        s.opacity = st === 'skip' ? .5 : .78; s.borderStyle = st === 'skip' ? 'dashed' : 'solid'; s.borderColor = 'rgba(20,20,23,.22)';
        n.dur.textContent = st === 'skip' ? '0 ms' : '—'; n.metaEl.textContent = '';
        n.subEl.textContent = st === 'skip' ? 'not needed' : n.sub;
        return;
      }
      if (st === 'idle') {
        s.borderColor = 'rgba(20,20,23,.14)'; s.boxShadow = '0 1px 2px rgba(20,20,23,.05),0 8px 20px rgba(20,20,23,.05)'; s.opacity = 1;
        n.dur.textContent = '—'; n.dur.style.color = 'rgba(20,20,23,.35)'; n.metaEl.textContent = '';
        n.subEl.textContent = n.sub; n.subEl.style.color = 'rgba(20,20,23,.5)';
        if (n.pr) { n.pr.style.width = '0%'; n.pr.parentNode.style.opacity = 0; }
      } else if (st === 'run') {
        const pulse = .5 + .5 * Math.sin(t * 7);
        s.borderColor = CL.info; s.boxShadow = `0 0 0 ${3 + pulse * 3}px rgba(59,130,246,${.14 - pulse * .06}),0 10px 26px rgba(59,130,246,.16)`;
        n.dur.textContent = fdur(sim - n.s); n.dur.style.color = CL.info;
        if (n.pr) { const f = (sim - n.s) / (n.e - n.s); n.pr.style.width = (f * 100) + '%'; n.pr.parentNode.style.opacity = 1; }
        n.metaEl.textContent = '';
        n.subEl.style.color = CL.info;
        if (n.id === 'mp') n.subEl.textContent = `scanning ${Math.min(12, Math.floor((sim - n.s) / (n.e - n.s) * 12 + 1))} of 12`;
        else if (n.id === 'qg') n.subEl.textContent = `drafting · ${Math.round(E.out(clamp((sim - n.s) / (n.e - n.s))) * 1038)} tok`;
        else n.subEl.textContent = n.run;
      } else {
        const f = P(t, n.le, n.le + .5);
        s.borderColor = f < 1 ? `rgba(34,160,107,${lerp(.9, .55, f)})` : 'rgba(34,160,107,.55)';
        s.boxShadow = `0 0 0 ${f < 1 ? E.out(f) * 10 : 0}px rgba(34,160,107,${f < 1 ? (1 - f) * .25 : 0}),0 8px 20px rgba(20,20,23,.06)`;
        n.dur.textContent = fdur(n.e - n.s); n.dur.style.color = 'rgba(20,20,23,.62)';
        n.metaEl.textContent = n.meta;
        n.subEl.textContent = n.res; n.subEl.style.color = f < 1 ? CL.ok : '#1C7C54';
        if (n.pr) n.pr.style.width = '100%';
        if (n.pr) n.pr.parentNode.style.opacity = 1 - f;
      }
      n.ports.forEach(p => { p.style.borderColor = st === 'ok' ? 'rgba(34,160,107,.8)' : st === 'run' ? CL.info : 'rgba(20,20,23,.3)'; });
    });

    // edges
    EDGES.forEach(E_ => {
      if (E_.dead) {
        const decided = sim >= 16.438;
        E_.base.setAttribute('stroke', decided ? 'rgba(20,20,23,.16)' : 'rgba(20,20,23,.22)');
        if (E_.labEl) { E_.labEl.style.opacity = decided ? .6 : .85; E_.labEl.style.textDecoration = decided && E_.lab === 'price below floor' ? 'line-through' : 'none'; }
        return;
      }
      const a = E_.from, b = E_.to, L = E_.g.L;
      const t0 = a.le, t1 = a.le + Math.max(.2, Math.min(.32, b.ls - a.le));
      const p = P(t, t0, t1), pe = E.io(p);
      E_.done.setAttribute('stroke-dashoffset', L * (1 - pe));
      E_.done.setAttribute('opacity', p > 0 ? 1 : 0);
      E_.base.setAttribute('stroke', p > 0 ? 'rgba(20,20,23,.1)' : 'rgba(20,20,23,.2)');
      const live = p > 0 && p < 1;
      const hp = ptAt(E_.g, pe);
      E_.head.setAttribute('cx', hp[0]); E_.head.setAttribute('cy', hp[1]); E_.head.setAttribute('opacity', live ? 1 : 0);
      E_.glow.setAttribute('cx', hp[0]); E_.glow.setAttribute('cy', hp[1]); E_.glow.setAttribute('opacity', live ? .55 : 0);
      E_.trail.forEach((c, i) => { const tp = ptAt(E_.g, E.io(clamp(p - (i + 1) * .07))); c.setAttribute('cx', tp[0]); c.setAttribute('cy', tp[1]); c.setAttribute('opacity', live && p - (i + 1) * .07 > 0 ? .7 - i * .2 : 0); });
      // steady flow while target is running
      const bRun = !b.skip && sim >= b.s && sim < b.e && p >= 1;
      E_.drip.forEach((c, i) => {
        const u = ((t * 140 / L) + i / 3) % 1;
        const pp = ptAt(E_.g, u);
        c.setAttribute('cx', pp[0]); c.setAttribute('cy', pp[1]);
        c.setAttribute('opacity', bRun ? Math.sin(u * Math.PI) * .9 : 0);
      });
      if (E_.labEl) { E_.labEl.style.borderColor = p >= 1 ? 'rgba(34,160,107,.5)' : 'rgba(20,20,23,.14)'; E_.labEl.style.color = p >= 1 ? CL.ok : 'rgba(20,20,23,.55)'; E_.labEl.style.background = p >= 1 ? '#EFF8F3' : '#fff'; }
    });

    // popover
    const pp = P(t, .5, .85), pe = E.out4(pp);
    const ic_ = P(t, NB.ic.le, NB.ic.le + .25); iChip.style.opacity = ic_; iChip.style.transform = `translateX(${(1 - E.out(ic_)) * 8}px)`;
    pop.style.opacity = clamp(pp * 1.6); pop.style.transform = `translateY(${(1 - pe) * 12}px) scale(${lerp(.96, 1, pe)})`;
    // run state
    let ver = 0;
    STATE.forEach(s => { const f = P(t, s.lt, s.lt + .3); s.el.style.opacity = lerp(.28, 1, f); s.v.textContent = f > 0 ? s[1] : '—'; s.v.style.color = f > 0 && f < 1 ? CL.acc : '#141417'; if (f > 0) ver++; });
    stVer.textContent = 'v' + ver + ' · ' + (sim < 0 ? 'empty' : done ? 'final' : 'live');

    // gantt
    gT.textContent = el_.toFixed(1) + ' s';
    GORD.forEach(id => {
      const n = NB[id];
      if (n.skip) { const f = P(sim, 16.438, 16.6); n.gb.style.opacity = f; n.gn.style.color = 'rgba(20,20,23,.35)'; n.gd.style.opacity = f; return; }
      const started = sim >= n.s, fin = sim >= n.e;
      const x0 = gx(n.s), x1 = gx(Math.min(sim, n.e));
      n.gb.style.left = x0 + 'px'; n.gb.style.width = started ? Math.max(3, x1 - x0) + 'px' : '0px';
      if (fin) { n.gb.style.background = n.col; n.gb.style.opacity = .85; }
      else if (started) { n.gb.style.background = `repeating-linear-gradient(135deg,${rgba(CL.info, .95)} 0 5px,${rgba(CL.info, .6)} 5px 10px)`; n.gb.style.backgroundPosition = `${t * 30}px 0`; n.gb.style.opacity = 1; }
      n.gn.style.color = started ? '#141417' : 'rgba(20,20,23,.38)';
      n.gd.textContent = started ? fdur(Math.min(sim, n.e) - n.s) : '';
      n.gd.style.color = fin ? 'rgba(20,20,23,.62)' : CL.info;
    });
    gCur.style.left = gx(Math.max(0, sim)) + 'px'; gCur.style.opacity = sim < 0 ? 0 : 1;

    // summary tiles
    const icF = P(sim, .06, 2.18), qgF = P(sim, 16.46, 26.8);
    TL_[0].textContent = (sim >= 2.18 ? 1 : 0) + (sim >= 26.8 ? 1 : 0) + (sim >= .06 && sim < 2.18 ? 1 : 0) + (sim >= 16.46 && sim < 26.8 ? 1 : 0);
    TL_[1].textContent = fmt(Math.round(icF * 980 + qgF * 4810));
    const api = (sim >= .041 ? 1 : 0) + (sim >= 2.486 ? 1 : 0) + (sim >= 2.612 ? 1 : 0) + Math.min(12, Math.floor(P(sim, 2.2, 16.4) * 12)) + (sim >= 28.02 ? 1 : 0) + (sim >= 28.38 ? 1 : 0) + (sim >= 28.41 ? 1 : 0);
    sumApi.textContent = api + ' API calls · 0 retries';
    TL_[2].textContent = '$' + (icF * .0019 + qgF * .0152 + clamp(sim / END) * .0007).toFixed(4);

    // output
    const typ = P(t, NB.qg.ls + .1, NB.qg.le - .08);
    const nch = Math.floor(REPLY.length * typ);
    bub.style.opacity = typ > 0 ? 1 : 0;
    wait.style.opacity = typ > 0 ? 0 : 1;
    wait.textContent = sim < 0 ? 'no output yet' : 'waiting for quote_generate…';
    const caret = typ < 1 && Math.floor(t * 3) % 2 === 0 ? `<span style="display:inline-block;width:2px;height:16px;background:${CL.ink};vertical-align:-3px;margin-left:1px"></span>` : '';
    bTx.innerHTML = REPLY.slice(0, nch) + caret;
    const attF = P(t, NB.qg.le - .05, NB.qg.le + .2);
    bAtt.style.display = attF > 0 ? 'flex' : 'none'; bAtt.style.opacity = attF;
    const sent = sim >= 28.02;
    bTt.textContent = sent ? '14:22:33' : (sim >= 26.84 ? 'sending…' : 'draft');
    bCk.innerHTML = sent ? CKS('#4F5BD5') : (sim >= 26.84 ? CKS('rgba(20,20,23,.35)') : '');
    if (sent) { oPill.className = 'pillS st-ok'; oPill.innerHTML = TICK + 'delivered'; }
    else if (sim >= 26.84) { oPill.className = 'pillS st-run'; oPill.innerHTML = SPIN + 'sending'; q(oPill, 'g').setAttribute('transform', `rotate(${t * 420})`); }
    else if (typ > 0) { oPill.className = 'pillS st-acc'; oPill.innerHTML = 'streaming'; }
    else { oPill.className = 'pillS st-idle'; oPill.innerHTML = 'pending'; }

    // logs
    let cnt = 0, vis = 0;
    LOGS.forEach(L_ => { const f = E.out(P(t, L_.lt, L_.lt + .16)); cnt += f; if (t >= L_.lt) vis++; L_.el.style.opacity = f; L_.el.style.background = f > 0 && f < 1 ? `rgba(255,91,46,${(1 - f) * .08})` : 'transparent'; });
    lInner.style.transform = `translateY(${-Math.max(0, cnt - LROWS) * LH}px)`;
    lMask.style.opacity = clamp(cnt - LROWS);
    lCnt.textContent = vis;
    lPh.style.opacity = vis ? 0 : .9;
    lLive.style.opacity = .45 + .55 * (.5 + .5 * Math.sin(t * 5));
  }
  update(0);
  return { update };
}
