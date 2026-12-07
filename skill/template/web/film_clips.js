// ===================== real meeting clips (recorded calls) =====================
// Config-driven: every per-clip value lives in clips.config.js (window.CLIPS_CONFIG). This file is the proven
// clip look of approved films, unchanged: a framed speaker panel with REC + meeting badges, name/role/date, and a
// word-synced quote whose key words turn accent on the exact spoken word.
//
// A clip scene spans [section 'clip:<id>'.start - .12, clip.end + .22] and transitions punch → zoom-thru.
// Shot builders must leave these windows empty (the clip covers them). Captions are hidden over clips by engine.js.
//
// Inputs per clip (from TL.clips, written by the audio build): id, start, end, dur, frames, who, role, date,
// plus the caption line LID('clip:<id>').cap (display tokens with times). Frames: assets/clips/<id>/fNNNN.jpg
// (30 fps, at the recording's own size: CLIPS_CONFIG.size[id], else clip.w/h, else srcW x srcH).
// Every clip in TL.clips gets a scene: ids in neither CLIPS_CONFIG.video nor .voice get the video scene with the
// whole frame as the tile (console.warn), so a forgotten config never leaves a blank clip window.
if (!FILM || FILM === 'clips') {
  const CC = window.CLIPS_CONFIG || {};
  // recording size in px: per clip (CLIPS_CONFIG.size[id] or clip.w/h from the timeline), else srcW x srcH
  const sizeOf = id => (CC.size && CC.size[id]) || (CLIPBY[id] && CLIPBY[id].w && CLIPBY[id].h ? [CLIPBY[id].w, CLIPBY[id].h] : [CC.srcW || 1280, CC.srcH || 720]);
  const PLAT = CC.platform || '', LABEL = CC.label || 'From our call';   // PLAT '' = no platform logo (LG('') is '')
  // speaker tile inside the SW x SH recording: [x, y, w, h]
  const CROP = CC.crop || {};
  const MEET = CC.meet || {};
  // the words in each quote that carry the point (matched as a run of display tokens, last occurrence)
  const KEY = CC.key || {};
  const AVATAR = CC.avatar || {};
  const cropOf = id => CROP[id] || [0, 0, sizeOf(id)[0], sizeOf(id)[1]];
  function clipScene(id) {
    const c = CLIPBY[id], line = LID('clip:' + id), cr = cropOf(id), [SW, SH] = sizeOf(id);
    const secM = SECS.find(s => s.id === 'clip:' + id);
    const t0 = secM ? secM.start - .12 : c.start - .4, t1 = c.end + .22;
    S(t0, t1, (root) => {
      const ly = layer(root);
      const PH = 800, PWv = Math.round(Math.min(1000, Math.max(460, PH * cr[2] / cr[3]))), PW = Math.max(PWv, 700), PX = Math.round(620 - PW / 2), PY = 96;
      const panel = $('div', 'abs', ly, null, `left:${PX}px;top:${PY}px;width:${PW}px;height:${PH}px;border-radius:26px;overflow:hidden;background:#202124;box-shadow:0 40px 100px rgba(20,20,23,.28),0 0 0 1px rgba(20,20,23,.1)`);
      // soft, darkened copy of the same frame fills the panel behind a narrow speaker tile
      const bgw = $('div', 'abs', panel, null, `left:0;top:0;width:${SW}px;height:${SH}px;transform-origin:0 0;filter:blur(26px) brightness(.5) saturate(1.1)`);
      const bgi = seqImg(bgw, `position:absolute;left:0;top:0;width:${SW}px;height:${SH}px`);
      const vid = $('div', 'abs', panel, null, `left:${(PW - PWv) / 2}px;top:0;width:${PWv}px;height:${PH}px;overflow:hidden`);
      const fr = $('div', 'abs', vid, null, `left:0;top:0;width:${SW}px;height:${SH}px;transform-origin:0 0`);
      const img = seqImg(fr, `position:absolute;left:0;top:0;width:${SW}px;height:${SH}px;filter:brightness(1.12) contrast(1.05)`);
      $('div', 'abs', panel, `<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:#EA4335;margin-right:10px;vertical-align:middle"></span><span style="vertical-align:middle">REC</span>`, 'left:22px;top:20px;font:600 15px JBM;letter-spacing:.14em;color:#fff;background:rgba(0,0,0,.45);padding:8px 14px;border-radius:10px');
      $('div', 'abs', panel, `${LG(PLAT, 22, 'margin-right:10px')}<span style="vertical-align:middle">${MEET[id] || CC.meetDefault || 'Recorded call'}</span>`, 'right:22px;top:20px;font:500 15px IT;color:#fff;background:rgba(0,0,0,.45);padding:7px 14px;border-radius:10px;white-space:nowrap;max-width:' + (PW - 150) + 'px;overflow:hidden');
      const bar = $('div', 'abs', panel, null, 'left:0;bottom:0;height:5px;width:0;background:#FF5B2E');
      const ring = AVATAR[id] ? $('div', 'abs', vid, null, 'border-radius:50%;border:4px solid rgba(255,255,255,.85);pointer-events:none') : null;
      const col = $('div', 'abs', ly, null, `left:${PX + PW + 70}px;top:150px;width:${1860 - PX - PW - 70}px`);
      const lab = $('div', 'mono', col, `${LABEL} · ${c.date}`, 'font-size:17px;color:rgba(20,20,23,.55)');
      const who = $('div', 't', col, c.who, 'font-size:66px;margin-top:22px;white-space:nowrap');
      const role = $('div', 'mono', col, c.role, 'font-size:17px;margin-top:14px;color:#FF5B2E');
      const q = $('div', '', col, '', 'margin-top:46px;font:600 50px/1.22 IT;letter-spacing:-.02em;color:#141417');
      const qm = $('div', 'abs sf acc', col, '“', 'left:-58px;top:190px;font-size:170px;line-height:1');
      const toks = line.cap.map(k => ({ t: k.t, d: k.d, key: false, el: $('span', '', q, k.d, 'opacity:.18;display:inline-block;margin-right:.26em;transform-origin:0 80%;border-radius:4px') }));
      // mark the key run (last occurrence of the sequence)
      const K = KEY[id] || [];
      for (let i = toks.length - K.length; i >= 0; i--) { if (K.every((w, j) => toks[i + j].d.replace(/[“”"]/g, '') === w)) { for (let j = 0; j < K.length; j++) toks[i + j].key = true; break; } }
      const firstKey = toks.find(k => k.key);
      const wv = $('div', 'abs', col, '', 'left:0;top:-70px;height:40px;display:flex;gap:5px;align-items:center');
      const bars = [...Array(22)].map(() => $('i', '', wv, null, 'display:block;width:6px;border-radius:3px;background:#FF5B2E;height:6px'));
      return t => {
        trans(ly, t, t0, t1, 'punch', 'zoom-thru', .4, .3);
        const lt = t - c.start, fnum = lt * 30;
        setSeq(img, id, Math.max(0, fnum), c.frames); setSeq(bgi, id, Math.max(0, fnum), c.frames);
        // opens already framed on the speaker, settles in, then drifts
        const z = 1 - .08 * (1 - E.out(P(t, t0, t0 + .6)));
        const kp = firstKey ? E.out(P(t, firstKey.t, firstKey.t + .25)) * (1 - P(t, firstKey.t + .25, firstKey.t + 1.2)) : 0;
        const s1 = Math.max(PWv / cr[2], PH / cr[3]) / z * (1 + .03 * P(t, t0 + .6, t1)) * (1 + .05 * kp);
        const cx = cr[0] + cr[2] / 2, cy = cr[1] + cr[3] / 2;
        fr.style.transform = `translate(${PWv / 2 - cx * s1}px,${PH / 2 - cy * s1}px) scale(${s1})`;
        const sb = Math.max(PW / SW, PH / SH) * 1.15; bgw.style.transform = `translate(${PW / 2 - SW / 2 * sb}px,${PH / 2 - SH / 2 * sb}px) scale(${sb})`;
        bar.style.width = (clamp(lt / c.dur) * 100) + '%';
        if (ring) { const r = 120 + rmsAt(t) * 40; ring.style.left = (PWv / 2 - r) + 'px'; ring.style.top = (PH / 2 - r) + 'px'; ring.style.width = ring.style.height = 2 * r + 'px'; ring.style.opacity = .8; }
        rise(lab, P(t, t0 + .1, t0 + .45), { y: 14 }); rise(who, P(t, t0 + .16, t0 + .55), { y: 24 }); rise(role, P(t, t0 + .22, t0 + .6), { y: 14 });
        rise(qm, P(t, t0 + .2, t0 + .55), { y: 30 });
        const dim = firstKey && t >= firstKey.t ? .45 : 1;
        toks.forEach(k => {
          const p = P(t, k.t - .12, k.t + .1);
          if (k.key) {
            const d = t - k.t; k.el.style.opacity = .18 + .82 * E.out(p); k.el.style.color = d >= -.1 ? '#FF5B2E' : '';
            k.el.style.transform = `scale(${d >= 0 ? 1 + .1 * Math.exp(-8 * d) : 1})`;
            k.el.style.boxShadow = d >= 0 ? `inset 0 ${-6 * E.out(P(t, k.t, k.t + .2))}px 0 rgba(255,91,46,.25)` : 'none';
          } else k.el.style.opacity = (.18 + .82 * E.out(p)) * (p >= 1 ? dim : 1);
        });
        const b = bandsAt(t); bars.forEach((e, i) => { e.style.height = (6 + (b[i + 1] || 0) * 34 * (lt > 0 && lt < c.dur ? 1 : .1)) + 'px'; });
      };
    });
  }
  // camera-off speakers: the words are the hero (no long hold on an avatar)
  function voiceScene(id) {
    const c = CLIPBY[id], line = LID('clip:' + id), cr = cropOf(id), [SW, SH] = sizeOf(id);
    const secM = SECS.find(s => s.id === 'clip:' + id);
    const t0 = secM ? secM.start - .12 : c.start - .4, t1 = c.end + .22;
    S(t0, t1, (root) => {
      const ly = layer(root);
      const cam = $('div', 'abs', ly, null, 'left:0;top:0;width:1920px;height:1080px;transform-origin:50% 45%');
      const card = $('div', 'abs', cam, null, 'left:110px;top:170px;width:400px;height:400px;border-radius:28px;overflow:hidden;background:#202124;box-shadow:0 40px 100px rgba(20,20,23,.28)');
      const fr = $('div', 'abs', card, null, `left:0;top:0;width:${SW}px;height:${SH}px;transform-origin:0 0`);
      const img = seqImg(fr, `position:absolute;left:0;top:0;width:${SW}px;height:${SH}px`);
      const ring = $('div', 'abs', card, null, 'border-radius:50%;border:5px solid rgba(255,255,255,.9)');
      const rec = $('div', 'abs', card, `<span style="display:inline-block;width:11px;height:11px;border-radius:50%;background:#EA4335;margin-right:8px;vertical-align:middle"></span><span style="vertical-align:middle">REC · camera off</span>`, 'left:18px;top:16px;font:600 13px JBM;letter-spacing:.12em;color:#fff;background:rgba(0,0,0,.4);padding:6px 11px;border-radius:9px');
      const who = $('div', 't', cam, c.who, 'position:absolute;left:112px;top:600px;font-size:54px;white-space:nowrap');
      const role = $('div', 'mono', cam, c.role, 'position:absolute;left:114px;top:672px;font-size:17px;color:#FF5B2E');
      const meet = $('div', 'mono', cam, `${LG(PLAT, 20, 'margin-right:10px')}<span style="vertical-align:middle">${LABEL} · ${c.date}</span>`, 'position:absolute;left:114px;top:712px;font-size:16px');
      const q = $('div', '', cam, '', 'position:absolute;left:600px;top:170px;width:1220px;font:700 76px/1.1 IT;letter-spacing:-.035em;color:#141417');
      const qm = $('div', 'abs sf acc', cam, '“', 'left:548px;top:120px;font-size:190px;line-height:1');
      const toks = line.cap.map(k => ({ t: k.t, d: k.d, key: false, el: $('span', '', q, k.d, 'opacity:.14;display:inline-block;margin-right:.24em;transform-origin:0 80%') }));
      const K = KEY[id] || [];
      for (let i = toks.length - K.length; i >= 0; i--) { if (K.every((w, j) => toks[i + j].d.replace(/[“”"]/g, '') === w)) { for (let j = 0; j < K.length; j++) { toks[i + j].key = true; toks[i + j].el.style.fontFamily = 'IS'; toks[i + j].el.style.fontStyle = 'italic'; toks[i + j].el.style.fontWeight = '400'; toks[i + j].el.style.letterSpacing = '-.01em'; } break; } }
      const wv = $('div', 'abs', cam, '', 'left:600px;top:840px;width:1220px;height:70px;display:flex;gap:6px;align-items:center');
      const bars = [...Array(64)].map(() => $('i', '', wv, null, 'display:block;flex:1;border-radius:4px;background:rgba(255,91,46,.85);height:6px'));
      const prog = $('div', 'abs', cam, null, 'left:600px;top:925px;height:4px;width:0;background:#141417;border-radius:2px');
      return t => {
        trans(ly, t, t0, t1, 'punch', 'zoom-thru', .4, .3);
        cam.style.transform = `scale(${1 + .06 * E.io(P(t, t0, t1))})`;
        const lt = t - c.start;
        setSeq(img, id, Math.max(0, lt * 30), c.frames);
        const s1 = Math.max(400 / cr[2], 400 / cr[3]); const cx = cr[0] + cr[2] / 2, cy = cr[1] + cr[3] / 2;
        fr.style.transform = `translate(${200 - cx * s1}px,${200 - cy * s1}px) scale(${s1})`;
        const r = 92 + rmsAt(t) * 55; ring.style.left = (200 - r) + 'px'; ring.style.top = (200 - r) + 'px'; ring.style.width = ring.style.height = 2 * r + 'px';
        rise(card, P(t, t0, t0 + .4), { y: 30, s: .9 }); rise(who, P(t, t0 + .1, t0 + .45), { y: 20 }); rise(role, P(t, t0 + .16, t0 + .5), { y: 12 }); rise(meet, P(t, t0 + .2, t0 + .55), { y: 12 }); rise(qm, P(t, t0 + .1, t0 + .45), { y: 40 });
        toks.forEach(k => {
          const p = P(t, k.t - .12, k.t + .1), d = t - k.t;
          k.el.style.opacity = .14 + .86 * E.out(p);
          if (k.key) { k.el.style.color = d >= -.1 ? '#FF5B2E' : ''; k.el.style.transform = `scale(${d >= 0 ? 1 + .12 * Math.exp(-8 * d) : 1})`; }
          else k.el.style.transform = `translateY(${(1 - E.out(p)) * 10}px)`;
        });
        const b = bandsAt(t); bars.forEach((e, i) => { const v = (b[(i % 22) + 1] || 0); e.style.height = (6 + v * 64 * (lt > 0 && lt < c.dur ? 1 : .12)) + 'px'; });
        prog.style.width = (clamp(lt / c.dur) * 1220) + 'px';
      };
    });
  }
  const have = id => { if (CLIPBY[id]) return true; console.warn('clips.config.js: clip ' + id + ' is not in TL.clips, skipped'); return false; };
  const VOICE = (CC.voice || []).filter(have);
  const VIDEO = (CC.video || []).filter(have);
  TL.clips.forEach(c => {
    if (VIDEO.includes(c.id) || VOICE.includes(c.id)) return;
    if (CC.video) console.warn('clips.config.js: clip ' + c.id + ' is in neither video nor voice: video scene, whole frame (set crop/meet/key)');
    VIDEO.push(c.id);
  });
  VIDEO.forEach(clipScene);
  VOICE.forEach(voiceScene);
}
