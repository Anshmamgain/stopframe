const IMG = 'assets/img/';
const ACC = '#FF5B2E', INK = '#141417';
const MEAS = $('div', '', document.body, null, 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:nowrap');
function mw(html, cls, css) { MEAS.className = cls; MEAS.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:nowrap;' + css; MEAS.innerHTML = html; const r = MEAS.getBoundingClientRect(); return { w: r.width, h: r.height }; }
function cv(root) { const c = $('canvas', '', root); c.width = 1920; c.height = 1080; return c.getContext('2d'); }
function ringSvg(root, cx, cy, r, w = 3) { const d = $('div', 'abs', root, `<svg width="${2 * r + 20}" height="${2 * r + 20}" viewBox="${-r - 10} ${-r - 10} ${2 * r + 20} ${2 * r + 20}"><circle r="${r}" fill="none" stroke="${ACC}" stroke-width="${w}" stroke-linecap="round" transform="rotate(-90)" stroke-dasharray="0 9999"/></svg>`, `left:${cx - r - 10}px;top:${cy - r - 10}px`); const c = d.querySelector('circle'); const C = 2 * Math.PI * r; return { d, set(p) { c.setAttribute('stroke-dasharray', `${C * clamp(p)} 9999`); } }; }
const SH = {}; // positions shared between scenes (for the travelling dot)


// shared: left-column type block (big word + serif line + mono)
function block(root, big, serif, mono, { top = 300, size = 200, left = 170 } = {}) {
  const plain = big.replace(/&[a-z]+;/g, 'x'); size = Math.min(size, Math.floor(700 / (plain.length * .56)));
  const d = $('div', 'abs', root, `<div class="mk" style="overflow:hidden;padding-bottom:.14em"><span class="t bg" style="display:inline-block;font-size:${size}px;white-space:nowrap">${big}</span></div>${serif ? `<div class="mk" style="overflow:hidden;padding-bottom:.18em"><span class="sf" style="display:inline-block;font-size:76px;color:rgba(20,20,23,.8);white-space:nowrap">${serif}</span></div>` : ''}${mono ? `<div class="mk" style="overflow:hidden;margin-top:12px;padding-bottom:4px"><span class="mono" style="display:inline-block">${mono}</span></div>` : ''}`, `left:${left}px;top:${top}px;width:900px`);
  d.dataset.mask = 1;
  return { d, bg: d.querySelector('.bg') };
}
function isoCube(ctx, X, Y, A, B, h, c, a = 1) {
  const w = A * .8, d = B * .8; ctx.globalAlpha = a;
  ctx.fillStyle = c[1]; ctx.beginPath(); ctx.moveTo(X - w, Y - h); ctx.lineTo(X, Y + d - h); ctx.lineTo(X, Y + d); ctx.lineTo(X - w, Y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c[2]; ctx.beginPath(); ctx.moveTo(X + w, Y - h); ctx.lineTo(X, Y + d - h); ctx.lineTo(X, Y + d); ctx.lineTo(X + w, Y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c[0]; ctx.beginPath(); ctx.moveTo(X, Y - d - h); ctx.lineTo(X + w, Y - h); ctx.lineTo(X, Y + d - h); ctx.lineTo(X - w, Y - h); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
}
const CW = ['#FFFFFF', '#D8D2C8', '#B5AEA3'], CO = ['#FF9468', '#EE5A2C', '#C4471F'];
function toggle(root, x, y) {
  const d = $('div', 'abs', root, '<i></i>', `left:${x}px;top:${y}px;width:96px;height:52px;border-radius:26px;background:rgba(20,20,23,.14)`);
  const k = d.querySelector('i'); k.style.cssText = 'position:absolute;top:6px;left:6px;width:40px;height:40px;border-radius:50%;background:#FFFFFF;box-shadow:0 4px 12px rgba(20,20,23,.25)';
  return { d, set(on) { const e = clamp(on); k.style.left = lerp(6, 50, E.io(e)) + 'px'; d.style.background = e > .5 ? ACC : 'rgba(20,20,23,.14)'; d.style.boxShadow = e > .5 ? '0 0 30px rgba(255,91,46,.5)' : 'none'; } };
}
function chapterScene(t0, t1, label, title, serif, nextKey) {
  S(t0, t1, (root) => {
    const FS = 190, TOP = 360;
    const wrap = $('div', 'abs t', root, '', `left:0;width:1920px;top:${TOP}px;text-align:center;font-size:${FS}px;white-space:nowrap`);
    const ls = [...title].map(c => { const w = $('span', '', wrap, '', 'display:inline-block;overflow:hidden;vertical-align:top;padding-bottom:.1em'); return $('span', '', w, c === ' ' ? '&nbsp;' : c, 'display:inline-block'); });
    const tw = mw(title, 't', `font-size:${FS}px`).w;
    const num = $('div', 'abs mono', root, label, `left:0;width:1920px;top:${TOP - 70}px;text-align:center;font-size:18px`);
    const sf = serif ? $('div', 'abs sf acc', root, serif, `left:0;width:1920px;top:${TOP + FS + 30}px;text-align:center;font-size:84px`) : null;
    const h = $('div', 'hair', root, null, `left:0;top:${TOP + FS * .8}px;width:0`);
    const dot = $('div', 'dot', root, null, `left:${960 + tw / 2 + 26}px;top:${TOP + FS * .78}px`);
    return t => {
      ls.forEach((s, i) => { const p = E.io5(P(t, t0 + i * .03, t0 + .55 + i * .03)); const q = E.io5(P(t, t1 - .5 + i * .015, t1 - .1 + i * .015)); s.style.transform = `translateY(${((1 - p) + q) * 115}%)`; });
      rise(num, P(t, t0 + .2, t0 + .6), { y: 10 }); leave(num, P(t, t1 - .45, t1 - .15));
      if (sf) { rise(sf, P(t, t0 + .7, t0 + 1.2), { y: 20 }); leave(sf, P(t, t1 - .45, t1 - .1)); }
      h.style.width = (E.io(P(t, t0, t0 + 1.2)) * 1920) + 'px'; h.style.opacity = 1 - P(t, t1 - .5, t1 - .1);
      const dp = E.soft(P(t, t0 + .35, t0 + .75)); dot.style.transform = `scale(${dp * (1 - E.in(P(t, t1 - .3, t1 - .05)))})`;
    };
  });
}


const RX = 1000; // right-side object column
function pill(root, title, sub, x, y, w = 720, h = 128) {
  const d = $('div', 'pill', root, `<div style="position:absolute;left:40px;top:${h / 2 - 34}px;font-weight:700;font-size:38px;letter-spacing:-.02em;color:#fff">${title}</div><div class="ps" style="position:absolute;left:40px;top:${h / 2 + 12}px;font-family:JBM;font-size:15px;letter-spacing:.1em;text-transform:uppercase;color:rgba(255,255,255,.85)">${sub}</div><div style="position:absolute;right:16px;top:${(h - 96) / 2}px;width:96px;height:96px;border-radius:50%;background:#fff"><svg width="96" height="96" viewBox="-48 -48 96 96"><circle r="26" fill="none" stroke="rgba(255,91,46,.2)" stroke-width="6"/><circle class="pr" r="26" fill="none" stroke="${ACC}" stroke-width="6" stroke-linecap="round" transform="rotate(-90)" stroke-dasharray="0 999"/></svg></div>`, `left:${x}px;top:${y}px;width:${w}px;height:${h}px`);
  const pr = d.querySelector('.pr'), ps = d.querySelector('.ps');
  return { d, ps, set(p) { pr.setAttribute('stroke-dasharray', `${163.4 * clamp(p)} 999`); }, spin(t) { pr.setAttribute('stroke-dasharray', '60 999'); pr.setAttribute('transform', `rotate(${t * 420})`); } };
}
function checkRow(root, text, x, y, size = 52) {
  const d = $('div', 'abs', root, `<svg width="56" height="56" viewBox="-28 -28 56 56" style="vertical-align:middle;margin-right:26px"><circle r="24" fill="none" stroke="rgba(20,20,23,.25)" stroke-width="3"/><circle class="cf" r="24" fill="${ACC}" transform="scale(0)"/><path class="ck" d="M-10 0 L-3 8 L11 -8" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1"/></svg><span class="tx" style="font-weight:600;font-size:${size}px;letter-spacing:-.02em;vertical-align:middle">${text}</span>`, `left:${x}px;top:${y}px;white-space:nowrap`);
  const cf = d.querySelector('.cf'), ck = d.querySelector('.ck'), tx_ = d.querySelector('.tx');
  return { d, tx: tx_, set(p) { const e = E.soft(clamp(p)); cf.setAttribute('transform', `scale(${e})`); ck.setAttribute('stroke-dashoffset', 1 - E.io(P(p, .3, 1))); } };
}
function dayCells(root, x, y, n = 14, cols = 7, cs = 96, gap = 14) {
  const cells = []; for (let i = 0; i < n; i++) cells.push($('div', 'abs', root, `<span class="mono" style="position:absolute;left:12px;top:10px;font-size:13px">D${i + 1}</span>`, `left:${x + (i % cols) * (cs + gap)}px;top:${y + Math.floor(i / cols) * (cs + gap)}px;width:${cs}px;height:${cs}px;border-radius:14px;background:rgba(20,20,23,.06)`));
  return { cells, set(p, t) { const k = p * n; cells.forEach((c, i) => { const f = clamp(k - i); c.style.background = i === n - 1 && f >= 1 ? ACC : `rgba(20,20,23,${.06 + f * .8})`; c.querySelector('span').style.color = f > .5 ? '#fff' : ''; }); } };
}


function strike(el, p) { el.style.backgroundImage = `linear-gradient(${ACC},${ACC})`; el.style.backgroundRepeat = 'no-repeat'; el.style.backgroundPosition = '0 58%'; el.style.backgroundSize = `${E.out(clamp(p)) * 100}% 5px`; }
