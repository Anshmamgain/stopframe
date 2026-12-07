/* =====================================================================
   UI_ChatDesk(host, opts) · a business chat inbox (light): chat list + one conversation
   ---------------------------------------------------------------------
   opts : { w, h, mode: 'asis' (default) | 'agent' }
   Recommended host : 1500 x 860 px     Recommended duration : asis ~7 s · agent ~8 s
   No third-party logos: every mark is a neutral inline shape.
   Demo data: the fictional Acme Robotics desk and its customer Example Foods Ltd (re-dress it for a real film).
   Cue times (local seconds, lt):
   asis
     0.30  customer msg 19:48 "Do you have 120 units of the Gripper kit G2? ..."
     0.3-7.8 unread badges in the chat list climb (~280 total)
     1.50-4.50 header clock chip races 19:48 -> 09:05 next day ('Sales rep is offline tonight', night tint)
     2.60  customer "Hello?" (22:30)          2.79 clock passes midnight (TODAY -> YESTERDAY)
     4.15-4.75 rep types in composer           4.50 chip -> 'Next morning, the rep is back'
     4.80  rep reply 09:05 "Good morning, checking with the team, will revert."
     5.70  read (ticks turn blue)
     5.60  grey system line "Customer asked at 19:48. Reply went out at 09:05 the next morning." (scene ends here, hold ~1 s)
   agent
     0.30  customer msg 19:48        0.90 'Acme Assistant is typing...'
     1.70  reply streams in (19:48)  2.40 PDF quote card Q-1042.pdf
     2.80 / 3.20 / 3.60 chips (stacked): 'Stock checked in your ERP: 300 units in Warehouse A' /
           'Price $164.80 is above the approved floor' / "Quote Q-1042 saved to Example Foods' account"
     3.70  customer counters "Can you do $149?" (19:49)   3.85 "Approved: $149.00 per unit for 120." (19:52, after the PM's one-tap approval)
     4.40  "Great, reserve them."   4.70 assistant typing
     5.20  "Reserved. Sales order SO-2001 created. Delivery Thursday." (19:53)
     5.90  chip 'The account manager was notified about SO-2001'
     0.9-7.6 other chats in the list receive a message and are answered, badges clear in ~1 s
   Pure function of lt. No timers, no randomness, no CSS transitions.
   ===================================================================== */
function UI_ChatDesk(host, opts = {}) {
  const W = opts.w || 1500, H = opts.h || 860, AG = opts.mode === 'agent';
  if (!document.getElementById('cd-css')) {
    const s = document.createElement('style'); s.id = 'cd-css';
    s.textContent = `
.cd *{box-sizing:border-box}
.cd-rail{position:absolute;left:0;top:44px;bottom:0;background:#F3F2EF;border-right:1px solid #E6E3DD;display:flex;flex-direction:column;align-items:center;padding:12px 0 14px}
.cd-ri{width:42px;height:42px;border-radius:50%;display:flex;align-items:center;justify-content:center;position:relative;margin-bottom:8px;color:#5A5A63}
.cd-ri.on{background:rgba(20,20,23,.09);color:#141417}
.cd-rb{position:absolute;right:-13px;top:-8px;min-width:22px;height:20px;border-radius:10px;background:#4F5BD5;color:#fff;font:700 13px JBM,monospace;display:flex;align-items:center;justify-content:center;padding:0 5px;border:2px solid #F3F2EF}
.cd-list{position:absolute;top:44px;bottom:0;background:#fff;border-right:1px solid #E6E3DD;overflow:hidden}
.cd-lh{position:absolute;left:0;right:0;top:0;height:56px;display:flex;align-items:center;padding:0 12px 0 20px;gap:6px}
.cd-lh b{font:700 23px IT,sans-serif;color:#141417;letter-spacing:-.01em;margin-right:auto}
.cd-ib{width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#5A5A63}
.cd-search{position:absolute;left:12px;right:12px;top:58px;height:38px;border-radius:9px;background:#F3F2EF;display:flex;align-items:center;gap:14px;padding:0 14px;font:400 15px IT,sans-serif;color:#6B6B73}
.cd-chips{position:absolute;left:12px;right:12px;top:104px;height:34px;display:flex;gap:8px;align-items:center}
.cd-chip{height:32px;padding:0 13px;border-radius:999px;background:#F3F2EF;font:500 15px IT,sans-serif;color:#5A5A63;display:flex;align-items:center;gap:6px;white-space:nowrap}
.cd-chip.on{background:#E8EAFD;color:#3640A8}
.cd-row{position:absolute;left:0;right:0;display:flex;align-items:center;padding:0 14px 0 12px}
.cd-row.sel{background:#F3F2EF}
.cd-av{border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;font-family:IT,sans-serif;font-weight:600;flex:none;letter-spacing:.01em}
.cd-rt{flex:1;min-width:0;margin-left:13px;height:100%;display:flex;flex-direction:column;justify-content:center;gap:2px;border-bottom:1px solid #EFEDE8}
.cd-l1,.cd-l2{display:flex;align-items:center;gap:8px;min-width:0}
.cd-nm{flex:1;min-width:0;font:500 16.5px/21px IT,sans-serif;color:#141417;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cd-tm{font:500 13px JBM,monospace;color:#6B6B73;flex:none}
.cd-tm.g{color:#4F5BD5}
.cd-pv{flex:1;min-width:0;display:flex;align-items:center;gap:4px;font:400 15px/20px IT,sans-serif;color:#6B6B73}
.cd-pv .ic{flex:none;display:flex;align-items:center}
.cd-pv .tx{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cd-pv.dark{color:#3A3A42}
.cd-bd{flex:none;min-width:22px;height:22px;border-radius:11px;background:#4F5BD5;color:#fff;font:700 13px JBM,monospace;display:flex;align-items:center;justify-content:center;padding:0 6px}
.cd-conv{position:absolute;top:44px;bottom:0;right:0;background:#F4F2EE;overflow:hidden}
.cd-ch{position:absolute;left:0;right:0;top:0;height:62px;background:#F3F2EF;border-bottom:1px solid #E6E3DD;display:flex;align-items:center;padding:0 12px 0 16px;gap:13px;z-index:4}
.cd-cn{display:flex;flex-direction:column;justify-content:center;min-width:0}
.cd-cn b{font:600 17px/21px IT,sans-serif;color:#141417;display:flex;align-items:center;gap:8px;white-space:nowrap}
.cd-cn span{font:400 15px/20px IT,sans-serif;color:#6B6B73;white-space:nowrap}
.cd-lab{font:500 13px JBM,monospace;color:#8A5A12;background:#FDF0D5;border-radius:6px;padding:1px 7px;letter-spacing:.02em}
.cd-msgs{position:absolute;left:0;right:0;top:62px;bottom:64px;overflow:hidden}
.cd-comp{position:absolute;left:0;right:0;bottom:0;height:64px;background:#F3F2EF;border-top:1px solid #E6E3DD;display:flex;align-items:center;gap:10px;padding:0 14px;z-index:4}
.cd-inp{flex:1;height:44px;border-radius:10px;background:#fff;display:flex;align-items:center;gap:10px;padding:0 16px;font:400 17px IT,sans-serif;color:#8A8A93;white-space:nowrap;overflow:hidden}
.cd-inp .tx{color:#141417}
.cd-b{position:absolute;padding:6px 9px 8px 10px;border-radius:8px;font:400 17px/24px IT,sans-serif;color:#141417;box-shadow:0 1px .5px rgba(20,20,23,.13);word-wrap:break-word}
.cd-b.i{background:#fff}
.cd-b.o{background:#E8EAFD}
.cd-b.i.tl{border-top-left-radius:0}
.cd-b.o.tl{border-top-right-radius:0}
.cd-b.i.tl::before{content:"";position:absolute;left:-8px;top:0;width:8px;height:13px;background:#fff;clip-path:polygon(0 0,100% 0,100% 100%)}
.cd-b.o.tl::before{content:"";position:absolute;right:-8px;top:0;width:8px;height:13px;background:#E8EAFD;clip-path:polygon(0 0,100% 0,0 100%)}
.cd-meta{position:absolute;right:8px;bottom:5px;display:flex;align-items:center;gap:4px;font:500 13px JBM,monospace;color:#6B6B73;line-height:14px}
.cd-sp{display:inline-block;height:1px;vertical-align:middle}
.cd-lbl{font:600 13px JBM,monospace;color:#E0491F;letter-spacing:.06em;display:flex;align-items:center;gap:6px;margin-bottom:2px}
.cd-dv{position:absolute;padding:5px 12px;border-radius:8px;background:#fff;color:#5A5A63;font:500 13px JBM,monospace;letter-spacing:.08em;box-shadow:0 1px .5px rgba(20,20,23,.13);white-space:nowrap}
.cd-sys{position:absolute;padding:8px 16px;border-radius:9px;background:#ECEAE5;color:#2E2E35;font:500 16px IT,sans-serif;white-space:nowrap;display:flex;align-items:center;gap:10px;box-shadow:0 1px .5px rgba(20,20,23,.1)}
.cd-crow{position:absolute;display:flex;flex-direction:column;align-items:flex-end}
.cd-cw{display:flex;overflow:hidden;justify-content:flex-end;flex:none}
.cd-cl2{display:flex;flex-direction:column;justify-content:center;white-space:nowrap}
.cd-cl2 .s{font:600 13px/16px JBM,monospace;letter-spacing:.01em}
.cd-cl2 .u{font:500 13px/16px JBM,monospace;color:#6B6B73}
.cd-logo{display:block;flex:none;width:auto}
.cd-sc{display:inline-flex;align-items:center;gap:7px;height:30px;padding:0 12px 0 8px;align-self:flex-end;border-radius:999px;background:rgba(255,255,255,.95);border:1px solid rgba(79,91,213,.32);color:#3640A8;font:500 13px JBM,monospace;white-space:nowrap;box-shadow:0 1px 2px rgba(20,20,23,.06)}
.cd-doc{width:392px;padding:4px!important}
.cd-thumb{height:148px;border-radius:6px;background:#fff;overflow:hidden;position:relative;border:1px solid rgba(20,20,23,.06)}
.cd-frow{display:flex;align-items:center;gap:11px;padding:9px 8px 22px 8px;background:rgba(20,20,23,.035);border-radius:6px;margin-top:4px}
.cd-pdf{width:36px;height:44px;border-radius:5px;background:#E5484D;color:#fff;font:700 13px JBM,monospace;display:flex;align-items:flex-end;justify-content:center;padding-bottom:6px;flex:none;position:relative}
.cd-pdf::after{content:"";position:absolute;right:0;top:0;width:11px;height:11px;background:linear-gradient(225deg,#F4F2EE 50%,#B83238 50%)}
.cd-fn{font:600 16px/20px IT,sans-serif;color:#141417}
.cd-fs{font:500 13px/18px JBM,monospace;color:#6B6B73}
.cd-clk{display:flex;align-items:center;gap:10px;height:40px;padding:0 12px 0 10px;border-radius:10px;background:#fff;border:1px solid #E6E3DD;margin-left:auto;white-space:nowrap}
.cd-clk .t{font:600 18px JBM,monospace;color:#141417;letter-spacing:.02em;min-width:56px}
.cd-clk .u{font:500 13px JBM,monospace;color:#6B6B73}
.cd-clk .pillS{font-size:13px}
.cd-typ{display:inline-flex;align-items:center;gap:9px;font:500 15px IT,sans-serif;color:#3A3A42}
.cd-dots{display:inline-flex;gap:4px;align-items:center;height:14px}
.cd-dots i{width:7px;height:7px;border-radius:50%;background:#6B6B73;display:block}
.cd-take{font:600 13px JBM,monospace;letter-spacing:.05em;color:#3640A8;border:1px solid rgba(54,64,168,.3);border-radius:8px;padding:6px 10px;background:#fff;text-transform:uppercase}
`;
    document.head.appendChild(s);
  }
  const uid = 'cd' + (window.__cdN = (window.__cdN || 0) + 1);
  // neutral marks (no third-party logos): the desk's own chat glyph, and a generic ERP database mark
  const DESKL = h => `<span style="display:inline-flex;flex:none;width:${h}px;height:${h}px;border-radius:${Math.round(h * .28)}px;background:#4F5BD5;align-items:center;justify-content:center"><svg width="${Math.round(h * .62)}" height="${Math.round(h * .62)}" viewBox="0 0 24 24"><path d="M12 4c-4.7 0-8.3 3.1-8.3 7 0 1.9.8 3.6 2.2 4.9l-.8 3.6 3.9-1.5c.9.3 2 .5 3 .5 4.7 0 8.3-3.2 8.3-7.1S16.7 4 12 4z" fill="#fff"/></svg></span>`;
  const ERPL = h => `<span style="display:inline-flex;flex:none;width:${h}px;height:${h}px;border-radius:${Math.round(h * .25)}px;background:#3B82F6;align-items:center;justify-content:center"><svg width="${Math.round(h * .66)}" height="${Math.round(h * .66)}" viewBox="0 0 16 16" fill="none" stroke="#fff" stroke-width="1.6"><ellipse cx="8" cy="3.9" rx="5" ry="2"/><path d="M3 3.9v8.2c0 1.1 2.2 2 5 2s5-.9 5-2V3.9M3 8c0 1.1 2.2 2 5 2s5-.9 5-2"/></svg></span>`;

  /* ---------- icons ---------- */
  const sv = (s, inner, vb = '0 0 24 24', st = '') => `<svg width="${s}" height="${s}" viewBox="${vb}" style="display:block;${st}">${inner}</svg>`;
  const SK = 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
  const IC = {
    search: s => sv(s, `<circle cx="10.5" cy="10.5" r="6.3" ${SK}/><path d="M15.3 15.3L20.5 20.5" ${SK}/>`),
    chat: s => sv(s, `<path d="M12 3.5c-4.8 0-8.5 3.4-8.5 7.6 0 1.9.8 3.7 2.1 5l-.9 4 4.3-1.4c1 .4 2 .6 3 .6 4.8 0 8.5-3.4 8.5-7.7S16.8 3.5 12 3.5z" ${SK}/><path d="M8.5 10h7M8.5 13.2h4.5" ${SK}/>`),
    status: s => sv(s, `<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5z" ${SK}/><path d="M10 20.5h4" ${SK}/>`),
    chan: s => sv(s, `<path d="M4 9.8v4.4h3.2L12.5 18V6L7.2 9.8z" ${SK}/><path d="M15.8 9.2c.9.8 1.4 1.7 1.4 2.8s-.5 2-1.4 2.8M18.4 6.6c1.6 1.5 2.4 3.3 2.4 5.4s-.8 3.9-2.4 5.4" ${SK}/>`),
    comm: s => sv(s, `<circle cx="9" cy="8.6" r="3.1" ${SK}/><path d="M3.2 19c.3-3.1 2.8-5.2 5.8-5.2s5.5 2.1 5.8 5.2" ${SK}/><circle cx="16.8" cy="9.4" r="2.4" ${SK}/><path d="M16.4 13.9c2.4.2 4.2 2 4.4 4.4" ${SK}/>`),
    store: s => sv(s, `<path d="M4 9l1.6-4.6h12.8L20 9M4 9h16M4 9c0 1.6 1.2 2.7 2.7 2.7S9.3 10.6 9.3 9c0 1.6 1.2 2.7 2.7 2.7s2.7-1.1 2.7-2.7c0 1.6 1.2 2.7 2.6 2.7S20 10.6 20 9M5.6 12.2V20h12.8v-7.8M10 20v-4.2h4V20" ${SK}/>`),
    star: s => sv(s, `<path d="M12 3.8l2.5 5.2 5.6.7-4.1 3.9 1 5.6L12 16.5l-5 2.7 1-5.6-4.1-3.9 5.6-.7z" ${SK}/>`),
    gear: s => sv(s, `<circle cx="12" cy="12" r="7.6" fill="none" stroke="currentColor" stroke-width="3.2" stroke-dasharray="2.95 3.02"/><circle cx="12" cy="12" r="6" ${SK}/><circle cx="12" cy="12" r="2.4" ${SK}/>`),
    newc: s => sv(s, `<path d="M19 13.5V19a1.2 1.2 0 0 1-1.2 1.2H5.2A1.2 1.2 0 0 1 4 19V6.2A1.2 1.2 0 0 1 5.2 5h5.6" ${SK}/><path d="M17.4 3.6l3 3-8.6 8.6H8.8v-3z" ${SK}/>`),
    dots: s => sv(s, `<circle cx="12" cy="5.5" r="1.9" fill="currentColor"/><circle cx="12" cy="12" r="1.9" fill="currentColor"/><circle cx="12" cy="18.5" r="1.9" fill="currentColor"/>`),
    video: s => sv(s, `<rect x="3" y="6.5" width="12.5" height="11" rx="2.4" ${SK}/><path d="M15.5 10.4l5-2.9v9l-5-2.9z" ${SK}/>`),
    phone: s => sv(s, `<path d="M19.6 15.4c-1.2 0-2.3-.2-3.4-.6a1 1 0 0 0-1 .2l-2 2a15 15 0 0 1-6.3-6.3l2-2c.3-.3.4-.7.3-1-.4-1-.6-2.2-.6-3.4 0-.6-.4-1-1-1H4.4c-.6 0-1 .4-1 1 0 9 7.3 16.2 16.2 16.2.6 0 1-.4 1-1v-3.1c0-.6-.4-1-1-1z" ${SK}/>`),
    emoji: s => sv(s, `<circle cx="12" cy="12" r="8.6" ${SK}/><circle cx="9" cy="10" r="1.2" fill="currentColor"/><circle cx="15" cy="10" r="1.2" fill="currentColor"/><path d="M8.2 14c1 1.5 2.3 2.2 3.8 2.2s2.8-.7 3.8-2.2" ${SK}/>`),
    plus: s => sv(s, `<path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`),
    mic: s => sv(s, `<rect x="9" y="3.2" width="6" height="11" rx="3" ${SK}/><path d="M5.6 11.2a6.4 6.4 0 0 0 12.8 0M12 17.6v3.2" ${SK}/>`),
    send: s => sv(s, `<path d="M4 19.5l16.5-7.5L4 4.5l2.2 7.5z" fill="currentColor"/>`),
    spark: (s, c = '#FF5B2E') => sv(s, `<path d="M11 2.5l2 6.2 6.3 2-6.3 2-2 6.3-2-6.3-6.3-2 6.3-2z" fill="${c}"/><path d="M19 15l.8 2.3 2.2.7-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.7z" fill="${c}" opacity=".75"/>`),
    moon: s => sv(s, `<path d="M19.5 14.6A7.8 7.8 0 0 1 9.4 4.5a7.8 7.8 0 1 0 10.1 10.1z" fill="#4B5A8C"/>`),
    sun: s => sv(s, `<circle cx="12" cy="12" r="4.2" fill="#F5A524"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" stroke="#F5A524" stroke-width="1.9" stroke-linecap="round"/>`),
    clock: s => sv(s, `<circle cx="12" cy="12" r="8.4" ${SK}/><path d="M12 7.4V12l3 2" ${SK}/>`),
    chk: (s, c = '#22A06B') => sv(s, `<circle cx="12" cy="12" r="10" fill="${c}"/><path d="M7.4 12.3l3 3 6.2-6.5" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`),
    grp: s => sv(s, `<circle cx="9.2" cy="9" r="3.3" fill="#fff"/><path d="M2.8 19.5c.4-3.4 3-5.6 6.4-5.6s6 2.2 6.4 5.6z" fill="#fff"/><circle cx="16.8" cy="9.6" r="2.6" fill="#fff" opacity=".85"/><path d="M16.2 14.2c2.9.1 4.9 2.2 5.1 5.3h-4.4c-.2-2-.8-3.8-2.1-5z" fill="#fff" opacity=".85"/>`),
    micS: s => sv(s, `<rect x="9" y="3.2" width="6" height="11" rx="3" fill="#4F5BD5"/><path d="M5.6 11.2a6.4 6.4 0 0 0 12.8 0M12 17.6v3.2" fill="none" stroke="#4F5BD5" stroke-width="1.9" stroke-linecap="round"/>`),
    doc: s => sv(s, `<path d="M6 3h8l4 4v14H6z" fill="#E5484D"/><path d="M14 3v4h4" fill="#B83238"/>`),
    lock: s => sv(s, `<rect x="5.5" y="10.5" width="13" height="9.5" rx="2" ${SK}/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" ${SK}/>`),
  };
  // delivery ticks: 0 pending, 1 sent, 2 delivered, 3 read
  const TICK = st => {
    if (st <= 0) return sv(15, `<circle cx="8" cy="8" r="5.6" fill="none" stroke="#8A8A93" stroke-width="1.4"/><path d="M8 5.2V8l1.8 1.2" fill="none" stroke="#8A8A93" stroke-width="1.4" stroke-linecap="round"/>`, '0 0 16 16');
    const c = st >= 3 ? '#4F5BD5' : '#8A8A93';
    if (st === 1) return `<svg width="17" height="12" viewBox="0 0 17 12" style="display:block"><path d="M3 6.4l3 3 7-7.2" fill="none" stroke="${c}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    return `<svg width="19" height="12" viewBox="0 0 19 12" style="display:block"><path d="M1.2 6.4l3 3 7-7.2M7.6 8.2l1.3 1.2 7-7.2" fill="none" stroke="${c}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  };

  /* ---------- time helpers ---------- */
  const hm = m => { m = ((Math.floor(m) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const M0 = 19 * 60 + 48, M1 = 33 * 60 + 5; // 19:48 -> 09:05 next day
  const clockMin = lt => {
    if (AG) return M0 + (lt >= 3.7 ? 1 : 0) + (lt >= 3.85 ? 3 : 0) + (lt >= 5.2 ? 1 : 0); // 19:48 ask+quote, 19:49 counter, 19:52 approved, 19:53 order
    if (lt < 1.5) return M0;
    if (lt < 4.5) return lerp(M0, M1, E.io(P(lt, 1.5, 4.5)));
    return M1 + Math.floor(Math.max(0, lt - 5.4) / 0.55);
  };
  const nightP = lt => AG ? 0 : clamp(P(lt, 1.5, 2.1) - P(lt, 4.0, 4.6));

  /* ---------- window ---------- */
  const win = $('div', 'win cd', host, '', `left:0;top:0;width:${W}px;height:${H}px`);
  $('div', 'bar', win, `<i></i><i></i><i></i><span style="margin-left:10px;display:flex">${DESKL(24)}</span><span class="ttl" style="margin-left:2px">Acme Support Desk · Inbox</span>`);
  const BH = H - 44, RW = 62, LW = Math.round(clamp(W * .29, 380, 470)), CX = RW + LW, CWd = W - CX;

  /* rail */
  const rail = $('div', 'cd-rail', win, '', `width:${RW}px`);
  const rChat = $('div', 'cd-ri on', rail, IC.chat(24)); const rBadge = $('div', 'cd-rb', rChat, '0');
  const rSt = $('div', 'cd-ri', rail, IC.status(24)); $('div', '', rSt, '', 'position:absolute;right:6px;top:6px;width:9px;height:9px;border-radius:50%;background:#4F5BD5;border:2px solid #F3F2EF');
  $('div', 'cd-ri', rail, IC.chan(24)); $('div', 'cd-ri', rail, IC.comm(24)); $('div', 'cd-ri', rail, IC.store(24));
  $('div', '', rail, '', 'flex:1');
  $('div', 'cd-ri', rail, IC.star(23)); $('div', 'cd-ri', rail, IC.gear(23));
  $('div', 'cd-av', rail, 'AR', 'width:38px;height:38px;background:#141417;font-size:14px;margin-top:4px');

  /* chat list */
  const list = $('div', 'cd-list', win, '', `left:${RW}px;width:${LW}px`);
  $('div', 'cd-lh', list, `<b>Chats</b><div class="cd-ib">${IC.newc(23)}</div><div class="cd-ib">${IC.dots(23)}</div>`);
  $('div', 'cd-search', list, `${IC.search(19)}<span>Search or start a new chat</span>`);
  const chipsEl = $('div', 'cd-chips', list);
  const chipAll = $('div', 'cd-chip on', chipsEl, 'All');
  const chipUn = $('div', 'cd-chip', chipsEl, 'Unread');
  $('div', 'cd-chip', chipsEl, 'Favourites'); $('div', 'cd-chip', chipsEl, 'Groups');

  const ROWS = [
    { n: 'Example Foods Ltd', c: '#E07A3F', ini: 'EF', lab: 'US' },
    { n: 'Riverside Foods', c: '#3E7CE0', ini: 'RF', pv: ['Need 400 suction cups, price?', 'Price?? Line is waiting', 'Please call me back'], b0: 3, b1: 37,
      aIn: 'Need 400 suction cups, price?', aOut: 'Quote Q-1043 sent · $4.10/unit', aPrev: 'Invoice INV-5182 attached' },
    { n: 'Acme Sales · Team', grp: 1, c: '#8A8A93', pv: ['Ops: stock list for tomorrow?', 'Ops: warehouse closes at 18:00', 'Ops: who is on call tonight?'], b0: 10, b1: 78,
      aIn: 'Ops: stock list for tomorrow?', aOut: 'Acme Assistant: stock list goes to 300 resellers at 09:00', aPrev: 'Acme Assistant: 11 quotes sent since 18:00', grpOut: 1 },
    { n: 'Hill Street Bakery', c: '#7C5CFF', ini: 'HB', pv: ['Stock of the G2 Pro gripper?', 'Need answer before 10 am', 'Hello?'], b0: 2, b1: 21,
      aIn: 'Stock of the G2 Pro gripper?', aOut: 'Yes, 48 in stock. Price list attached', aPrev: 'SO-1994 dispatched today' },
    { n: 'Blue Pine Packaging', c: '#1E9E6A', ini: 'BP', pv: ['Send updated price list pls', 'Still waiting for the list'], b0: 4, b1: 13,
      aIn: 'Send updated price list pls', aOut: 'price-list-0312.pdf', aPrev: 'Quote Q-1031 sent', doc: 1 },
    { n: 'Harbor Fresh', c: '#D9467A', ini: 'HF', pv: ['Hello', 'Hello??', 'Anyone there?'], b0: 1, b1: 8,
      aIn: 'Hello', aOut: 'Hi, how can I help you tonight?', aPrev: 'Delivery booked for Monday' },
    { n: 'Maple Lane Dairy', c: '#0E9AA0', ini: 'ML', pv: ['Invoice INV-5160 is wrong', 'Please fix, auditor is here today'], b0: 3, b1: 15,
      aIn: 'Invoice INV-5160 is wrong', aOut: 'Corrected invoice INV-5160-R sent', aPrev: 'Payment received, thank you' },
    { n: 'Stonebridge Meals', c: '#B7791F', ini: 'SM', pv: ['Can you do $150 for 200 pcs?', 'Other supplier gave $148'], b0: 2, b1: 10,
      aIn: 'Can you do $150 for 200 pcs?', aOut: 'Best is $158.20 for 200. Hold for 24h?', aPrev: 'Quote Q-1028 sent' },
    { n: 'Sunfield Produce', c: '#5B61E0', ini: 'SP', pv: ['Are the G2 finger pads back?', 'Need 80 sets urgently'], b0: 6, b1: 29,
      aIn: 'Are the G2 finger pads back?', aOut: 'Back in stock: 120 sets in Warehouse A', aPrev: 'Stock list shared' },
    { n: 'Oakwood Canning', c: '#E5484D', ini: 'OC', pv: ['Payment sent, pls confirm', 'Sent the proof twice'], b0: 1, b1: 7,
      aIn: 'Payment sent, pls confirm', aOut: 'Received $6,150. Thank you', aPrev: 'PI-3305 attached' },
    { n: 'Clearwater Drinks', c: '#2E9E4F', ini: 'CD', pv: ['#Voice message (0:38)', '#Voice message (1:04)'], b0: 3, b1: 11,
      aIn: '#Voice message (0:38)', aOut: 'Transcribed. Quote for 30 adapters sent', aPrev: 'Quote Q-1025 sent' },
    { n: 'Redfern Snacks', c: '#9333EA', ini: 'RS', pv: ['Delivery ETA for SO-1987?', 'Truck is waiting at the dock'], b0: 2, b1: 17,
      aIn: 'Delivery ETA for SO-1987?', aOut: 'SO-1987 ships Thursday, tracking shared', aPrev: 'Order confirmed' },
    { n: 'Northfield Grains', c: '#0F766E', ini: 'NG', pv: ['Do you have spare servo motors?', 'Need 12 pcs'], b0: 1, b1: 9,
      aIn: 'Do you have spare servo motors?', aOut: 'Yes, 64 units. Quote sent', aPrev: 'Invoice INV-5150 attached' },
  ];
  const LTOP = 146, avail = BH - LTOP;
  let NR = Math.max(12, Math.floor(avail / 62)); NR = Math.min(NR, ROWS.length);
  const RH = avail / NR, AV = Math.round(clamp(RH - 14, 38, 50));
  const rows = ROWS.slice(0, NR).map((d, i) => {
    const r = $('div', 'cd-row' + (i === 0 ? ' sel' : ''), list, '', `top:${LTOP + i * RH}px;height:${RH}px`);
    $('div', 'cd-av', r, d.grp ? IC.grp(Math.round(AV * .62)) : d.ini, `width:${AV}px;height:${AV}px;background:${d.c};font-size:${Math.round(AV * .36)}px`);
    const rt = $('div', 'cd-rt', r);
    const l1 = $('div', 'cd-l1', rt); const nm = $('div', 'cd-nm', l1, d.n); const tm = $('div', 'cd-tm', l1, '');
    const l2 = $('div', 'cd-l2', rt); const pv = $('div', 'cd-pv', l2, '<span class="ic"></span><span class="tx"></span>'); const bd = $('div', 'cd-bd', l2, '');
    if (i === 0) $('span', '', l2, sv(17, `<path d="M9 3.5h6l-1 5 3.5 3.5v1.5H6.5V12L10 8.5z" fill="#8A8A93"/><path d="M12 14v6.5" stroke="#8A8A93" stroke-width="1.8" stroke-linecap="round"/>`), 'display:flex;flex:none;transform:rotate(40deg)');
    return { d, r, tm, pv, pvI: pv.querySelector('.ic'), pvT: pv.querySelector('.tx'), bd, _k: '' };
  });

  /* conversation */
  const conv = $('div', 'cd-conv', win, '', `left:${CX}px`);
  const pat = uid + 'p';
  const wall = $('div', '', conv, `<svg width="100%" height="100%" style="display:block"><defs><pattern id="${pat}" width="22" height="22" patternUnits="userSpaceOnUse">
    <circle cx="11" cy="11" r="1.1" fill="rgba(20,20,23,.09)"/></pattern></defs><rect width="100%" height="100%" fill="url(#${pat})"/></svg>`, 'position:absolute;inset:0');
  const night = $('div', '', conv, '', 'position:absolute;left:0;right:0;top:62px;bottom:64px;background:linear-gradient(180deg,rgba(24,34,72,.20),rgba(24,34,72,.10));opacity:0;z-index:3;pointer-events:none');

  const ch = $('div', 'cd-ch', conv);
  $('div', 'cd-av', ch, 'EF', 'width:42px;height:42px;background:#E07A3F;font-size:15px');
  const cn = $('div', 'cd-cn', ch, `<b>Example Foods Ltd <span class="cd-lab">Key account</span></b><span class="sub">online</span>`);
  const cSub = cn.querySelector('.sub');
  let clk, clkIc, clkT, clkPill, clkU, agP1, agP2;
  if (!AG) {
    clk = $('div', 'cd-clk', ch, `<span class="ic" style="width:22px;display:flex"></span><span class="t">19:48</span><span class="cd-cl2"><span class="s">Waiting for a rep to reply</span><span class="u">Unanswered for 0h 00m</span></span>`);
    clkIc = clk.querySelector('.ic'); clkT = clk.querySelector('.t'); clkPill = clk.querySelector('.s'); clkU = clk.querySelector('.u');
  } else {
    clk = $('div', 'cd-clk', ch, `<span class="ic" style="width:22px;display:flex">${IC.spark(20)}</span><span class="t">19:48</span><span class="cd-cl2"><span class="s" style="color:#E0491F">Acme Assistant is replying</span><span class="u p2" style="min-width:190px">First reply in 0.0 s</span></span>`);
    clkT = clk.querySelector('.t'); agP2 = clk.querySelector('.p2');
  }
  $('div', 'cd-ib', ch, IC.video(23), 'margin-left:6px'); $('div', 'cd-ib', ch, IC.phone(22)); $('div', 'cd-ib', ch, IC.search(21)); $('div', 'cd-ib', ch, IC.dots(22));

  const msgs = $('div', 'cd-msgs', conv, '', 'z-index:1');
  const topFade = $('div', '', conv, '', 'position:absolute;left:0;right:0;top:62px;height:26px;background:linear-gradient(#F4F2EE,rgba(244,242,238,0));z-index:2');
  const comp = $('div', 'cd-comp', conv);
  $('div', 'cd-ib', comp, IC.plus(24)); $('div', 'cd-ib', comp, IC.emoji(24));
  const inp = $('div', 'cd-inp', comp, AG ? `${IC.spark(18)}<span style="color:#3A3A42">Acme Assistant is replying automatically</span><span style="margin-left:auto" class="cd-take">Take over</span>` : `<span class="ph">Type a message</span><span class="tx"></span><span class="car" style="width:2px;height:22px;background:#4F5BD5;margin-left:-8px"></span>`);
  const inpPh = inp.querySelector('.ph'), inpTx = inp.querySelector('.tx'), inpCar = inp.querySelector('.car');
  const micB = $('div', 'cd-ib', comp, IC.mic(24));

  /* ---------- message stack ---------- */
  const PADX = Math.round(clamp(CWd * .06, 40, 70)), MAXW = Math.round(CWd * .6);
  const items = [];
  const wrapWords = t => t.split(' ').map(w => `<span class="w">${w} </span>`).join('');
  function push(it) { it.gap = 12; const pr = items[items.length - 1]; if (pr) { if (it.kind === 'b' && pr.kind === 'b' && pr.side === it.side) it.gap = 3; if (it.kind === 'chips') it.gap = 6; if (it.kind === 'dv' || it.kind === 'sys' || (pr && pr.kind === 'dv')) it.gap = 12; } it.tail = it.kind === 'b' && !(pr && pr.kind === 'b' && pr.side === it.side) && !(pr && pr.kind === 'typ' && pr.side === it.side); items.push(it); return it; }
  function bub(side, text, time, o = {}) {
    const el = $('div', 'cd-b ' + side, msgs, '', `max-width:${MAXW}px;${side === 'i' ? 'left' : 'right'}:${PADX}px`);
    let h = '';
    if (o.label) h += `<div class="cd-lbl">${IC.spark(14)}ACME ASSISTANT</div>`;
    h += `<span class="bt">${o.stream ? wrapWords(text) : text}</span><span class="cd-sp" style="width:${side === 'o' ? 76 : 54}px"></span>`;
    h += `<span class="cd-meta"><span>${time}</span>${side === 'o' ? '<span class="tk"></span>' : ''}</span>`;
    el.innerHTML = h;
    const it = push({ el, kind: 'b', side, t0: o.t0, tk: o.tk, stream: o.stream, words: o.stream ? [...el.querySelectorAll('.w')] : null });
    if (it.tail) el.classList.add('tl');
    it.tkEl = el.querySelector('.tk'); it._tk = -9;
    if (!o.t0 && it.tkEl) it.tkEl.innerHTML = TICK(3);
    return it;
  }
  function divd(label, t0) { const el = $('div', 'cd-dv', msgs, label); return push({ el, kind: 'dv', side: 'c', t0 }); }
  function sys(html, t0) { const el = $('div', 'cd-sys', msgs, html); return push({ el, kind: 'sys', side: 'c', t0 }); }
  function chips(list, t0) {
    const el = $('div', 'cd-crow', msgs, '', `right:${PADX}px`);
    const cs = list.map(([txt, t, ic]) => { const w = $('div', 'cd-cw', el); return { w, e: $('span', 'cd-sc', w, `${ic || IC.chk(15)}${txt}`), t }; });
    return push({ el, kind: 'chips', side: 'o', t0, cs });
  }
  function typing(side, t0, t1, label) {
    const el = $('div', 'cd-b ' + side, msgs, `<span class="cd-typ">${label ? IC.spark(16) + label : ''}<span class="cd-dots"><i></i><i></i><i></i></span></span>`, `${side === 'i' ? 'left' : 'right'}:${PADX}px;padding:10px 14px`);
    const it = push({ el, kind: 'typ', side, t0, t1, dots: [...el.querySelectorAll('.cd-dots i')] });
    el.classList.add('tl'); return it;
  }
  function docBubble(t0, time, small) {
    const el = $('div', 'cd-b o cd-doc', msgs, '', `right:${PADX}px`);
    if (small) {
      el.style.width = '330px';
      el.innerHTML = `<div class="cd-frow"><div class="cd-pdf">PDF</div><div><div class="cd-fn">INV-5170.pdf</div><div class="cd-fs">1 page · PDF · 61 kB</div></div></div><span class="cd-meta"><span>${time}</span><span class="tk">${TICK(3)}</span></span>`;
    } else {
      el.innerHTML = `<div class="cd-thumb">
        <div style="position:absolute;left:18px;top:14px;font:800 15px IT,sans-serif;letter-spacing:.14em;color:#141417">QUOTATION</div>
        <div style="position:absolute;right:16px;top:15px;font:500 13px JBM,monospace;color:#6B6B73">Q-1042</div>
        <div style="position:absolute;left:18px;top:40px;width:120px;height:6px;border-radius:3px;background:#E6E3DD"></div>
        <div style="position:absolute;left:18px;top:52px;width:84px;height:6px;border-radius:3px;background:#E6E3DD"></div>
        <div style="position:absolute;left:18px;right:16px;top:70px;height:24px;border-radius:4px;background:#F5F4F1;display:flex;align-items:center;padding:0 8px;gap:8px;font:500 13px JBM,monospace;color:#3A3A42"><span>Gripper kit G2</span><span style="margin-left:auto">120 × 164.80</span></div>
        <div style="position:absolute;left:18px;top:102px;width:150px;height:6px;border-radius:3px;background:#E6E3DD"></div>
        <div style="position:absolute;left:18px;top:114px;width:110px;height:6px;border-radius:3px;background:#E6E3DD"></div>
        <div style="position:absolute;right:16px;top:104px;font:700 15px JBM,monospace;color:#141417">$19,776.00</div>
        <div style="position:absolute;left:0;right:0;bottom:0;height:3px;background:#FF5B2E"></div></div>
        <div class="cd-frow"><div class="cd-pdf">PDF</div><div><div class="cd-fn">Q-1042.pdf</div><div class="cd-fs">quotation · 1 page · 84 kB</div></div></div>
        <span class="cd-meta"><span>${time}</span><span class="tk"></span></span>`;
    }
    const it = push({ el, kind: 'b', side: 'o', t0, tk: small ? null : [t0, t0 + .25, t0 + .7] });
    if (it.tail) el.classList.add('tl');
    it.tkEl = el.querySelector('.tk'); it._tk = -9; return it;
  }

  // history (same in both modes)
  divd('02/03/2027');
  bub('i', 'Are the G2 finger pads back in stock?', '09:20');
  bub('o', 'Not yet, expected next week', '13:35');
  divd('05/03/2027');
  bub('i', 'Do you have wrist adapters? Need 20 units', '10:05');
  bub('o', 'Checking stock, will revert', '16:10');
  bub('o', 'Yes available. $88.00 per unit for 20.', '18:02');
  bub('i', 'Ok, send the invoice tomorrow', '18:44');
  divd('MONDAY');
  bub('i', 'Hi, need a price for 10 arm service kits', '11:06');
  bub('o', 'Hi Dana, $640 per kit for 10. Valid till Friday.', '14:41');
  bub('i', 'Ok, confirmed. Please send the invoice', '14:55');
  docBubble(null, '15:28', true);
  bub('i', 'Payment done, thanks', '16:12');

  const Q = 'Do you have 120 units of the Gripper kit G2? Need a price today.';
  let dvToday, dvTomorrow;
  if (!AG) {
    dvToday = divd('TODAY', .28);
    bub('i', Q, '19:48', { t0: .3 });
    bub('i', 'Hello?', '22:30', { t0: 2.6 });
    dvTomorrow = divd('TODAY', 4.78);
    bub('o', 'Good morning, checking with the team, will revert.', '09:05', { t0: 4.8, tk: [4.8, 5.05, 5.7] });
    sys(`<span style="color:#5A5A63;display:flex">${IC.clock(18)}</span>Customer asked at 19:48. Reply went out at 09:05 the next morning.`, 5.6);
  } else {
    divd('TODAY', .28);
    bub('i', Q, '19:48', { t0: .3 });
    typing('o', .9, 1.68, 'Acme Assistant is typing');
    bub('o', 'Yes, 300 units in stock in Warehouse A. Your price: $164.80 per unit for 120.', '19:48', { t0: 1.7, label: 1, stream: [1.72, 2.2], tk: [1.7, 1.95, 2.3] });
    docBubble(2.4, '19:48');
    chips([['Stock checked in your ERP: 300 units in Warehouse A', 2.8, ERPL(18)], ['Price $164.80 is above the approved floor', 3.2], ["Quote Q-1042 saved to Example Foods' account", 3.6]], 2.78);
    bub('i', 'Can you do $149? Another supplier quoted lower.', '19:49', { t0: 3.7 });
    bub('o', 'Approved: $149.00 per unit for 120. Updated quote attached.', '19:52', { t0: 3.85, label: 1, tk: [3.85, 3.95, 4.1] });
    bub('i', 'Great, reserve them.', '19:52', { t0: 4.4 });
    typing('o', 4.7, 5.18, 'Acme Assistant is typing');
    bub('o', 'Reserved. Sales order SO-2001 created. Delivery Thursday.', '19:53', { t0: 5.2, label: 1, stream: [5.22, 5.6], tk: [5.2, 5.45, 5.95] });
    chips([['The account manager was notified about SO-2001', 5.9]], 5.88);
  }

  /* ---------- update ---------- */
  let lastBadge = '';
  function setRow(r, k, pvHTML, icHTML, time, badge, green, dark) {
    const key = pvHTML + '|' + icHTML + '|' + time + '|' + badge + '|' + green + '|' + dark;
    if (key === r._k) return; r._k = key;
    r.pvT.innerHTML = pvHTML; r.pvI.innerHTML = icHTML; r.pvI.style.display = icHTML ? 'flex' : 'none';
    r.tm.textContent = time; r.tm.className = 'cd-tm' + (green ? ' g' : '');
    r.bd.textContent = badge; r.bd.style.display = badge ? 'flex' : 'none';
    r.pv.className = 'cd-pv' + (dark ? ' dark' : '');
  }
  const pvText = s => s[0] === '#' ? s.slice(1) : s;
  const pvIcon = s => s[0] === '#' ? IC.micS(17) : '';

  function update(lt) {
    const cm = clockMin(lt), np = nightP(lt), afterMid = cm >= 1440;
    /* chat list */
    let total = 0;
    rows.forEach((r, i) => {
      const d = r.d;
      if (i === 0) {
        // the hero customer's row mirrors the conversation
        let pv = 'Payment done, thanks', ic = '', tm = 'Monday', b = '', dark = false;
        if (!AG) {
          if (lt >= .3) { pv = Q; tm = '19:48'; }
          if (lt >= 2.6) { pv = 'Hello?'; tm = afterMid ? 'Yesterday' : '22:30'; }
          if (lt >= 4.8) { pv = 'Good morning, checking with the team, will revert.'; ic = TICK(lt >= 5.7 ? 3 : 2); tm = '09:05'; }
        } else {
          if (lt >= .3) { pv = Q; tm = '19:48'; }
          if (lt >= .9 && lt < 1.7) { pv = '<span style="color:#4F5BD5">Acme Assistant is typing…</span>'; }
          if (lt >= 1.7) { pv = 'Yes, 300 units in stock in Warehouse A. Your price: $164.80…'; ic = IC.spark(15) + TICK(lt >= 2.3 ? 3 : 2); }
          if (lt >= 2.4) { pv = 'Q-1042.pdf'; ic = IC.spark(15) + TICK(lt >= 3.1 ? 3 : 2) + IC.doc(16); }
          if (lt >= 3.7) { pv = 'Can you do $149? Another supplier quoted lower.'; ic = ''; tm = '19:49'; }
          if (lt >= 3.85) { pv = 'Approved: $149.00 per unit for 120.'; ic = IC.spark(15) + TICK(3); tm = '19:52'; }
          if (lt >= 4.4) { pv = 'Great, reserve them.'; ic = ''; tm = '19:52'; }
          if (lt >= 4.7 && lt < 5.2) { pv = '<span style="color:#4F5BD5">Acme Assistant is typing…</span>'; }
          if (lt >= 5.2) { pv = 'Reserved. Sales order SO-2001 created. Delivery Thursday.'; ic = IC.spark(15) + TICK(lt >= 5.95 ? 3 : 2); tm = '19:53'; }
        }
        setRow(r, i, pv, ic, tm, b, false, dark);
        return;
      }
      if (!AG) {
        const g = clamp(.42 * P(lt, .35 + i * .04, 7.9) + .58 * E.io(P(lt, 1.4 + i * .03, 4.7 + i * .05)));
        const cnt = Math.floor(d.b0 + (d.b1 - d.b0) * g);
        total += cnt;
        const pi = Math.min(d.pv.length - 1, Math.floor(g * d.pv.length * .999));
        const k = i * (2 + 9 * np + (cm > M1 - 60 ? 0 : 0));
        const tm = hm(cm - k - 3);
        setRow(r, i, pvText(d.pv[pi]), pvIcon(d.pv[pi]), tm, String(cnt), true, true);
        const fr = (d.b0 + (d.b1 - d.b0) * g) % 1; r.bd.style.transform = `scale(${1 + .22 * clamp(1 - fr * 5) * (g > 0 && g < 1 ? 1 : 0)})`;
      } else {
        const te = .9 + (i - 1) * .6, tr = te + 1.0;
        let pv, ic = '', tm, b = '', green = false, dark = false;
        const prevT = hm(M0 - 6 - i * 4);
        if (lt < te) { pv = d.aPrev; ic = (d.grpOut ? '' : TICK(3)); tm = prevT; }
        else if (lt < tr) { pv = pvText(d.aIn); ic = pvIcon(d.aIn); tm = hm(clockMin(te)); b = '1'; green = true; dark = true; total += 1; }
        else { pv = d.aOut; ic = IC.spark(15) + (d.grpOut ? '' : TICK(lt > tr + .5 ? 3 : 2)) + (d.doc ? IC.doc(16) : ''); tm = hm(clockMin(tr)); }
        setRow(r, i, pv, ic, tm, b, green, dark);
        const bp = P(lt, te, te + .25); r.bd.style.transform = `scale(${lt < tr ? E.soft(bp) : 1})`;
        r.r.style.background = (lt >= tr && lt < tr + .6) ? `rgba(255,91,46,${.07 * (1 - P(lt, tr, tr + .6))})` : '';
      }
    });
    const tb = String(total); if (tb !== lastBadge) { rBadge.textContent = tb; lastBadge = tb; }
    rBadge.style.display = total > 0 ? 'flex' : 'none';
    chipUn.innerHTML = total > 0 ? `Unread <span style="font:700 13px JBM,monospace;color:#4F5BD5">${total}</span>` : 'Unread';

    /* header */
    let sub = 'online', subC = '#6B6B73';
    if (!AG) {
      if (lt < 1.4) sub = 'online';
      else if (lt < 2.35) sub = 'last seen today at 19:50';
      else if (lt < 2.6) { sub = 'typing…'; subC = '#4F5BD5'; }
      else if (lt < 5.5) sub = afterMid ? 'last seen yesterday at 22:30' : 'last seen today at 22:30';
      else sub = 'online';
      // clock chip
      clkT.textContent = hm(cm);
      const st = lt < 1.5 ? 0 : lt < 4.5 ? 1 : lt < 4.8 ? 2 : 3;
      if (clk._st !== st) {
        clk._st = st;
        clkIc.innerHTML = st === 0 ? `<span style="color:#6B6B73">${IC.clock(21)}</span>` : st === 1 ? IC.moon(21) : IC.sun(22);
        clkPill.style.color = st === 0 ? '#B7791F' : st === 1 ? '#C4383D' : st === 2 ? '#B7791F' : '#3A3A42';
        clkPill.textContent = st === 0 ? 'Waiting for a rep to reply' : st === 1 ? 'Sales rep is offline tonight' : st === 2 ? 'Next morning, the rep is back' : 'Rep replied the next morning';
      }
      const um = Math.max(0, Math.min(cm, M1) - M0);
      const ustr = `${Math.floor(um / 60)}h ${String(Math.floor(um % 60)).padStart(2, '0')}m`;
      clkU.textContent = lt >= 4.8 ? `Replied ${ustr} after the ask` : `Unanswered for ${ustr}`;
      clkU.style.color = um > 60 ? '#C4383D' : '#6B6B73';
      clk.style.background = np > .5 ? '#F3F4FA' : '#fff';
      night.style.opacity = np;
    } else {
      if ((lt >= 3.55 && lt < 3.7) || (lt >= 4.15 && lt < 4.4)) { sub = 'typing…'; subC = '#4F5BD5'; }
      clkT.textContent = hm(cm);
      const rt = Math.round(28 * clamp((lt - .3) / 1.4));
      agP2.textContent = lt >= 1.7 ? `First reply sent in ${rt} s` : `Reply time so far: ${rt} s`;
      agP2.style.color = lt >= 1.7 ? 'var(--ok)' : 'var(--info)';
    }
    if (cSub.textContent !== sub) cSub.textContent = sub; cSub.style.color = subC;

    /* composer */
    if (!AG) {
      const R = 'Good morning, checking with the team, will revert.';
      const tp = P(lt, 4.15, 4.72), n = lt >= 4.8 ? 0 : Math.floor(tp * R.length);
      inpTx.textContent = R.slice(0, n); inpPh.style.display = n > 0 ? 'none' : '';
      inpCar.style.opacity = (lt > 4.1 && lt < 4.8 && (n < R.length ? true : Math.floor(lt * 5) % 2 === 0)) ? 1 : 0;
      const sendMode = n > 0; if (micB._s !== sendMode) { micB._s = sendMode; micB.innerHTML = sendMode ? `<span style="color:#4F5BD5">${IC.send(24)}</span>` : IC.mic(24); }
    }

    /* message stack */
    const MH = msgs.clientHeight || (BH - 126);
    let cur = MH - 14;
    for (let k = items.length - 1; k >= 0; k--) {
      const it = items[k], el = it.el;
      const a = it.t0 == null ? 1 : P(lt, it.t0, it.t0 + .32);
      const dd = it.t1 == null ? 0 : P(lt, it.t1, it.t1 + .2);
      const g = E.io(a) * (1 - E.io(dd));
      if (it.t0 != null && lt < it.t0) { el.style.visibility = 'hidden'; continue; }
      if (dd >= 1) { el.style.visibility = 'hidden'; continue; }
      const h = el.offsetHeight;
      el.style.visibility = cur < -40 ? 'hidden' : 'visible';
      const off = dd > 0 ? 0 : (1 - g) * (h + it.gap);
      const top = cur - h + off;
      el.style.top = top + 'px';
      if (it.side === 'c') { el.style.left = ((CWd - el.offsetWidth) / 2) + 'px'; }
      const op = dd > 0 ? 1 - P(lt, it.t1, it.t1 + .12) : clamp(a * 2.2);
      el.style.opacity = op;
      const sc = lerp(.94, 1, E.out(clamp(a * 1.4)));
      el.style.transformOrigin = it.side === 'i' ? '0% 100%' : it.side === 'o' ? '100% 100%' : '50% 50%';
      el.style.transform = `scale(${sc})`;
      cur -= (h + it.gap) * g;
      // inner states
      if (it.tk && it.tkEl) { const st = lt < it.tk[0] + .08 ? 0 : lt < it.tk[1] ? 1 : lt < it.tk[2] ? 2 : 3; if (st !== it._tk) { it._tk = st; it.tkEl.innerHTML = TICK(st); } }
      if (it.stream && it.words) { const n = it.words.length; it.words.forEach((w, j) => { const p = P(lt, lerp(it.stream[0], it.stream[1], j / n), lerp(it.stream[0], it.stream[1], j / n) + .12); w.style.opacity = .08 + .92 * E.out(p); }); }
      if (it.dots) it.dots.forEach((dt, j) => { const s = Math.sin(lt * 9.5 - j * .9); dt.style.transform = `translateY(${-Math.max(0, s) * 4}px)`; dt.style.opacity = .45 + .55 * Math.max(0, s); });
      if (it.cs) it.cs.forEach((c, j) => { const p = P(lt, c.t, c.t + .34), e = E.io(P(lt, c.t - .04, c.t + .26)); c.w.style.height = (e * 32) + 'px'; c.w.style.marginTop = (j ? e * 5 : 0) + 'px'; c.e.style.opacity = E.out(P(lt, c.t + .08, c.t + .34)); c.e.style.transform = `translateY(${(1 - E.out(p)) * 6}px) scale(${lerp(.9, 1, E.soft(p))})`; });
    }
    if (!AG) {
      const lab = afterMid ? 'YESTERDAY' : 'TODAY';
      if (dvToday.el.textContent !== lab) dvToday.el.textContent = lab;
    }
  }
  update(0);
  return { update };
}
