// film_example.js · the scene pattern in one file. Runs on the demo timeline that new_project.py writes
// (TL.demo) or with ?film=example. Copy its shapes, not its content.
//
// THE PATTERN
//   S(t0, t1, (root, s) => { build DOM once; return t => { update every frame } })
//     · a scene is displayed from t0 - 0.2 to t1 + 0.22; update(t) must be a pure function of film time t
//       (no Date, no Math.random (use rng(seed)), no CSS transitions/animations, no requestAnimationFrame)
//   Every edge and every hit comes from the timeline data, never from typed seconds:
//     LID('d2').start / .end        a line          WT('d2', 'anchored')   the time a word is sung/spoken
//     sec('drop').start / .end      a section       CLIPBY.<id>.start       a real meeting clip
//     snap(t) nearest beat · beatPulse(t) 0..1 kick · bump(t) scale bump on the beat
//   Small offsets (± .05 … .4 s) around those anchors are fine: they shape the motion, the data sets the time.
//   Adjacent shots overlap by their transition: next t0 <= previous t1, so there is never an empty frame.
//
//   layer(root)                             full-screen 3D layer; the thing trans() animates
//   trans(el, t, t0, t1, in, out, di, do)   in: cut fade zoom punch whip-l whip-r rise drop swing iris
//                                           out: cut fade zoom-thru shrink whip-l whip-r up down swing
//                                           Vary them; match the out of one shot to the in of the next (whip-l → whip-l).
//   maskText(root, text, x, y, size, css, align).set(pIn, pOut)   letters slide up out of a mask
//   mountUI(root, 'UI_Name', opts, W, H) → m; m.comp.update(tm(t, [[tFilm, lt], ...]))   drive a software UI
//   camUI(m, t, [[t, cx, cy, zoom, rotX, rotY], ...])    fly the camera over it (cx, cy in the UI's px; zoom 1 = fit)
//   rise(el, p, {y, blur, x, s}) / leave(el, p)          clean entrance / exit
//   countTo(el, t, t0, t1, a, b, fmt)  ·  LG('<logo>', h)  ·  capHide(t0, t1)  ·  E.* easings  ·  P(t, a, b)
if (FILM === 'example' || (!FILM && TL.demo)) {
(() => {
  const D1 = LID('d1'), D2 = LID('d2'), D3 = LID('d3'), D4 = LID('d4');
  const DROP = sec('drop'), END = TL.duration;

  // ---------------------------------------------------------------- shot 1 · title (0 → "Every")
  {
    const t0 = 0, t1 = WT('d2', 'every') + .1;
    capHide(D1.start - .2, D1.end + .3); // the title already says these words huge on screen
    S(t0, t1, (root) => {
      const ly = layer(root);
      const cam = $('div', 'abs', ly, null, 'left:0;top:0;width:1920px;height:1080px;transform-origin:50% 50%'); // slow push-in, so nothing ever holds still
      const lab = $('div', 'abs mono', cam, 'A DEMO OF THE SCENE PATTERN', 'left:0;width:1920px;top:318px;text-align:center;font-size:22px;letter-spacing:.24em;color:#141417');
      const title = maskText(cam, 'Stopframe', 0, 372, 250, 'width:1920px', 'center');
      const sub = $('div', 'abs sf acc', cam, 'every frame is a function of time', 'left:0;width:1920px;top:660px;text-align:center;font-size:86px');
      const hair = $('div', 'hair', cam, null, 'left:0;top:630px;width:0;background:rgba(20,20,23,.16)');
      const dot = $('div', 'dot', cam, null, 'left:1560px;top:606px');
      return t => {
        trans(ly, t, t0, t1, 'cut', 'whip-l', .45, .4);
        rise(lab, P(t, t0 - .3, t0 + .25), { y: 12 });                      // frame 0 already has content
        title.set(P(t, t0 - 1, D1.start + .25));                            // every letter already rising on frame 0 (never open on blank paper), set as the voice starts
        hair.style.width = E.io(P(t, t0, WT('d1', 'demo'))) * 1920 + 'px';
        rise(sub, P(t, WT('d1', 'demo') - .1, WT('d1', 'demo') + .4), { y: 22 });
        dot.style.transform = `scale(${E.soft(P(t, WT('d1', 'film'), WT('d1', 'film') + .35)) * bump(t, .25)})`;
        cam.style.transform = `scale(${1 + .05 * E.io(P(t, t0, t1))})`;
      };
    });
  }

  // ---------------------------------------------------------------- shot 2 · kinetic statement on the words of d2
  {
    const t0 = WT('d2', 'every') - .25, t1 = DROP.start + .1;
    S(t0, t1, (root) => {
      const ly = layer(root);
      const L1 = maskText(ly, 'Every scene edge', 170, 170, 170);
      const L2 = maskText(ly, 'is anchored', 170, 350, 170, 'color:#FF5B2E');
      const L3 = $('div', 'abs sf', ly, 'to a word in the timeline.', 'left:176px;top:540px;font-size:110px;white-space:nowrap');
      // a live mini-timeline: one tick per word of d2, a playhead at t, each word lights on its own time
      const TX = 176, TW = 1560, TY = 760;
      const axis = $('div', 'abs', ly, null, `left:${TX}px;top:${TY}px;width:${TW}px;height:2px;background:rgba(20,20,23,.18)`);
      const X = tt => TX + (tt - D2.start) / (D2.end - D2.start) * TW;
      const ticks = D2.words.map(w => {
        const e = $('div', 'abs', ly, `<i style="position:absolute;left:-1px;top:-14px;width:2px;height:30px;background:#141417"></i><span class="mono" style="position:absolute;left:0;top:26px;font-size:17px;transform:translateX(-50%);white-space:nowrap;color:#141417;letter-spacing:.04em;text-transform:none">${w.w}</span>`, `left:${X(w.t)}px;top:${TY}px`);
        return { e, t: w.t };
      });
      const head = $('div', 'abs', ly, null, `left:0;top:${TY - 30}px;width:3px;height:62px;background:#FF5B2E;box-shadow:0 0 16px rgba(255,91,46,.6)`);
      const ms = $('div', 'abs mono', ly, '', `left:${TX}px;top:${TY - 76}px;font-size:18px;color:#FF5B2E`);
      return t => {
        trans(ly, t, t0, t1, 'whip-l', 'zoom-thru', .45, .35);
        L1.set(P(t, WT('d2', 'every') - .1, WT('d2', 'edge') + .2));
        L2.set(P(t, WT('d2', 'anchored') - .12, WT('d2', 'anchored') + .4));
        rise(L3, P(t, WT('d2', 'word') - .1, WT('d2', 'word') + .35), { y: 24 });
        rise(axis, P(t, t0, t0 + .4), { y: 0, blur: 4 });
        ticks.forEach(k => { const p = P(t, k.t - .06, k.t + .12); k.e.style.opacity = .2 + .8 * p; k.e.style.transform = `scale(${1 + .25 * Math.exp(-10 * Math.max(0, t - k.t)) * (t >= k.t ? 1 : 0)})`; k.e.querySelector('i').style.background = t >= k.t ? '#FF5B2E' : '#141417'; });
        const hx = X(clamp(t, D2.start, D2.end)); head.style.left = hx + 'px'; ms.style.left = (hx - 40) + 'px';
        ms.textContent = 't = ' + t.toFixed(2) + ' s';
      };
    });
  }

  // ---------------------------------------------------------------- shot 3 · the drop (no voice: type + beat carry it)
  {
    const t0 = DROP.start - .05, t1 = D3.start + .15;
    S(t0, t1, (root) => {
      const ly = layer(root);
      const ring = ringSvg(ly, 960, 500, 330, 6);
      const w = big(ly, 'ON THE BEAT', 0, 400, 230, 'width:1920px;text-align:center');
      const hit = snap(DROP.start);
      return t => {
        trans(ly, t, t0, t1, 'punch', 'up', .3, .35);
        const p = P(t, hit - .06, hit + .22), e = E.out4(p);
        w.style.opacity = clamp(p * 3); w.style.transform = `scale(${lerp(1.7, 1, e) * bump(t, .05)})`; w.style.filter = p < 1 ? `blur(${(1 - e) * 18}px)` : 'none';
        ring.set(E.io(P(t, hit, DROP.end)));
        ring.d.style.transform = `rotate(${(t - hit) * 40}deg) scale(${bump(t, .06)})`;
      };
    });
  }

  // ---------------------------------------------------------------- shot 4 · fly over a real software UI on the words of d3
  {
    const t0 = D3.start - .2, t1 = WT('d4', 'land');
    S(t0, t1, (root) => {
      const ly = layer(root);
      const m = mountUI(ly, 'UI_FlowGraph', {}, 1700, 940);
      scrim(ly); // shotkit.js: paper under the caption band so dense UI rows never sit under the caption pill
      // UI_FlowGraph own px: webhook node (104, 410) · floor check node (764, 410) · output chat (1504, 795)
      const tC = WT('d3', 'camera'), tP = WT('d3', 'product'), tA = WT('d3', 'about');
      return t => {
        trans(ly, t, t0, t1, 'rise', 'whip-r', .5, .35);
        // component time: its cues (webhook .5, intent 1.0-2.0, floor check 4.55-4.75, reply 4.95-6.35) land on the
        // words that name the moment
        m.comp.update(tm(t, [[D3.start, .2], [tC, 1.2], [tP, 4.55], [D4.start, 6.6]]));
        camUI(m, t, [
          [t0, 850, 470, .9, 12, 0],
          [D3.start + .35, 850, 470, 1],
          [tC + .1, 300, 410, 1.9],
          [tP, 764, 410, 2.1],
          [tA, 764, 410, 2.25, 0, -3],
          [t1, 1504, 795, 1.9],
        ]);
      };
    });
  }

  // ---------------------------------------------------------------- shot 5 · the number lands on the word, then the end card
  {
    const t0 = WT('d4', 'land') - .3, t1 = END;
    S(t0, t1, (root) => {
      const ly = layer(root);
      const card = $('div', 'card', ly, null, 'left:250px;top:170px;width:1420px;height:640px');
      // a neutral chat mark drawn inline (a real film puts the product's official logo here: LG('<name>', 96))
      const lg = $('div', 'abs', ly, '<svg width="96" height="96" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="#4F5BD5"/><path d="M12 5.5c-3.9 0-6.9 2.6-6.9 5.9 0 1.5.7 2.9 1.9 4l-.6 3 3.2-1.3c.7.2 1.6.4 2.4.4 3.9 0 6.9-2.7 6.9-6S15.9 5.5 12 5.5z" fill="#fff"/></svg>', 'left:330px;top:250px');
      const lab = $('div', 'abs mono', ly, 'REPLIES SENT BY THE SUPPORT DESK, EVERY DAY', 'left:460px;top:282px;font-size:22px;color:#141417');
      const num = big(ly, '0', 322, 390, 300, 'font-variant-numeric:tabular-nums');
      const sf = $('div', 'abs sf acc', ly, 'replies a day, without a rep online', 'left:330px;top:690px;font-size:78px;white-space:nowrap');
      const tn = WT('d4', 'three'), tr = WT('d4', 'replies');
      return t => {
        trans(ly, t, t0, t1, 'whip-r', 'fade', .4, .35);
        countTo(num, t, tn - .5, tn, 0, 3000);
        num.style.color = t >= tn ? '#FF5B2E' : '#141417';
        num.style.transform = `scale(${1 + .08 * Math.exp(-8 * Math.max(0, t - tn)) * (t >= tn ? 1 : 0)})`;
        rise(lab, P(t, t0 + .1, t0 + .45), { y: 14 });
        rise(lg, P(t, t0, t0 + .4), { y: 20, s: .8 });
        rise(sf, P(t, tr - .1, tr + .35), { y: 20 });
        card.style.transform = `scale(${(1 + .02 * P(t, t0, t1)) * bump(t, .008)})`;
      };
    });
  }
})();
}
