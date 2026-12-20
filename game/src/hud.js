// Flight instruments and screens: compass tape, speed and altitude tapes,
// artificial horizon, throttle and clock gauges, mission card, title and
// debrief panels. Everything is drawn on the same canvas as the world.

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(16,20,38,0.62)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,0.45)'; ctx.lineWidth = 1.2; ctx.stroke();
}

function text(ctx, s, x, y, size, color = '#fff4dc', align = 'center', weight = 700) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export function drawHud(ctx, W, H, state) {
  const { plane } = state;
  const headingDeg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
  const speedKt = Math.round(plane.speed * 1.94);
  const altFt = Math.max(0, Math.round(plane.y * 3.28));

  // Compass tape across the top.
  const cw = Math.min(520, W * 0.46), cx = W / 2 - cw / 2;
  panel(ctx, cx, 14, cw, 46, 10);
  ctx.save(); ctx.beginPath(); ctx.roundRect(cx, 14, cw, 46, 10); ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const deg = Math.round((headingDeg + d) / 5) * 5;
    const off = ((deg - headingDeg + 540) % 360) - 180;
    const x = W / 2 + off * (cw / 130);
    const major = ((deg % 45) + 360) % 45 === 0;
    ctx.strokeStyle = major ? '#ffd98a' : 'rgba(255,244,220,0.55)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(x, 44); ctx.lineTo(x, major ? 30 : 37); ctx.stroke();
    if (major) text(ctx, COMPASS[(((deg / 45) % 8) + 8) % 8], x, 25, 15, '#ffe9b8');
    else if (((deg % 30) + 360) % 30 === 0) text(ctx, String(((deg % 360) + 360) % 360 / 10), x, 25, 11, 'rgba(255,244,220,0.8)');
  }
  ctx.restore();
  ctx.beginPath(); ctx.moveTo(W / 2 - 8, 60); ctx.lineTo(W / 2 + 8, 60); ctx.lineTo(W / 2, 71);
  ctx.closePath(); ctx.fillStyle = '#ffc440'; ctx.fill();
  text(ctx, `${String(Math.round(headingDeg)).padStart(3, '0')}°`, W / 2, 84, 16, '#ffe9b8');

  // Speed tape (left) and altitude tape (right).
  tape(ctx, 18, H * 0.3, 86, H * 0.36, speedKt, 20, 'KT', '#8ae2ff');
  tape(ctx, W - 104, H * 0.3, 86, H * 0.36, altFt, 200, 'FT', '#ffd98a');

  // Mission card, top-left.
  panel(ctx, 18, 14, 252, 104, 12);
  text(ctx, '✉  DAWN MAIL RUN', 34, 36, 15, '#ffc98a', 'left');
  const goal = state.nextRing < state.course.length
    ? `Fly through ring ${state.nextRing + 1} of ${state.course.length}`
    : 'Land on the home runway ↓';
  text(ctx, goal, 34, 60, 15.5, '#fff4dc', 'left', 600);
  text(ctx, `Score ${state.score}   Combo ×${state.combo}`, 34, 84, 14.5, '#a8e6b0', 'left', 600);
  const mm = String(Math.floor(Math.max(0, state.timeLeft) / 60));
  const ss = String(Math.floor(Math.max(0, state.timeLeft) % 60)).padStart(2, '0');
  text(ctx, `⏱ ${mm}:${ss}`, 34, 104, 14.5, state.timeLeft < 25 ? '#ff9a8a' : '#cfe4ff', 'left', 600);
  // Ring pips.
  for (let i = 0; i < state.course.length; i++) {
    ctx.beginPath(); ctx.arc(150 + i * 11, 104, 4, 0, Math.PI * 2);
    ctx.fillStyle = i < state.nextRing ? '#7fe8a0' : i === state.nextRing ? '#ffc440' : 'rgba(255,244,220,0.35)';
    ctx.fill();
  }

  // Bottom instrument cluster: artificial horizon + throttle + vertical speed.
  const bx = W / 2, by = H - 78;
  panel(ctx, bx - 190, by - 56, 380, 112, 14);
  horizon(ctx, bx - 118, by - 7, 42, plane);
  gauge(ctx, bx - 8, by - 7, 42, plane.throttle, 'THR', '#ffb35c');
  const vs = Math.max(-1, Math.min(1, plane.vy / 26));
  gauge(ctx, bx + 102, by - 7, 42, (vs + 1) / 2, 'V/S', '#8ae2ff');
  text(ctx, 'HORIZON', bx - 118, by + 43, 10.5, 'rgba(255,244,220,0.75)');
  text(ctx, 'THROTTLE', bx - 8, by + 43, 10.5, 'rgba(255,244,220,0.75)');
  text(ctx, 'VERT SPEED', bx + 102, by + 43, 10.5, 'rgba(255,244,220,0.75)');

  // Centre reticle + stall warning.
  ctx.strokeStyle = 'rgba(255,244,220,0.8)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(W / 2, H * 0.46, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 30, H * 0.46); ctx.lineTo(W / 2 - 20, H * 0.46);
  ctx.moveTo(W / 2 + 20, H * 0.46); ctx.lineTo(W / 2 + 30, H * 0.46);
  ctx.moveTo(W / 2, H * 0.46 - 30); ctx.lineTo(W / 2, H * 0.46 - 20);
  ctx.stroke();
  if (plane.speed < 34 && state.mode === 'play') {
    panel(ctx, W / 2 - 92, H * 0.56, 184, 38, 9);
    text(ctx, '⚠ STALL — NOSE DOWN', W / 2, H * 0.56 + 19, 15, '#ff9a8a');
  }
  if (state.flash > 0) {
    ctx.globalAlpha = Math.min(1, state.flash);
    text(ctx, state.flashText, W / 2, H * 0.3, 34, '#ffe9b8');
    ctx.globalAlpha = 1;
  }
  // Off-screen guide arrow to the next ring.
  if (state.mode === 'play' && state.guide) {
    const { angle, dist } = state.guide;
    const gx = W / 2 + Math.sin(angle) * Math.min(W * 0.34, 430);
    const gy = H * 0.46 - Math.cos(angle) * H * 0.24;
    ctx.save(); ctx.translate(gx, gy); ctx.rotate(angle);
    ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(12, 12); ctx.lineTo(0, 5); ctx.lineTo(-12, 12);
    ctx.closePath(); ctx.fillStyle = '#ffc440';
    ctx.shadowColor = 'rgba(255,180,60,0.9)'; ctx.shadowBlur = 14; ctx.fill(); ctx.restore();
    text(ctx, `${Math.round(dist)} m`, gx, gy + 30, 14, '#ffe9b8');
  }
}

function tape(ctx, x, y, w, h, value, step, unit, color) {
  panel(ctx, x, y, w, h, 10);
  ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.clip();
  const mid = y + h / 2;
  for (let i = -4; i <= 4; i++) {
    const v = Math.round(value / step) * step + i * step;
    const yy = mid - (v - value) * (h / (step * 7));
    if (v < 0) continue;
    ctx.strokeStyle = 'rgba(255,244,220,0.6)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x + w - 16, yy); ctx.lineTo(x + w - 5, yy); ctx.stroke();
    text(ctx, String(v), x + w - 38, yy, 13, 'rgba(255,244,220,0.85)', 'right', 600);
  }
  ctx.restore();
  ctx.beginPath(); ctx.roundRect(x + 5, mid - 17, w - 10, 34, 7);
  ctx.fillStyle = 'rgba(10,14,28,0.88)'; ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, String(value), x + w / 2 - 8, mid, 21, color);
  text(ctx, unit, x + w - 20, mid + 1, 11, color);
}

function horizon(ctx, cx, cy, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(plane.roll);
  const off = plane.pitch * r * 1.5;
  ctx.fillStyle = '#4a86c2'; ctx.fillRect(-r * 1.6, -r * 1.6 + off, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a6a42'; ctx.fillRect(-r * 1.6, off, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#fff4dc'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, off); ctx.lineTo(r * 1.6, off); ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,214,150,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = '#ffc440'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.55, cy); ctx.lineTo(cx - r * 0.16, cy); ctx.lineTo(cx, cy + r * 0.16);
  ctx.lineTo(cx + r * 0.16, cy); ctx.lineTo(cx + r * 0.55, cy);
  ctx.stroke();
}

function gauge(ctx, cx, cy, r, frac, label, color) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10,14,28,0.85)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i * Math.PI * 1.5 / 10;
    ctx.strokeStyle = 'rgba(255,244,220,0.65)'; ctx.lineWidth = i % 5 ? 1 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
    ctx.lineTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
  ctx.strokeStyle = color; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fillStyle = '#ffe9b8'; ctx.fill();
  text(ctx, label, cx, cy + r * 0.52, 11, 'rgba(255,244,220,0.85)');
}

export function drawStart(ctx, W, H, state) {
  ctx.fillStyle = 'rgba(14,16,36,0.34)'; ctx.fillRect(0, 0, W, H);
  const bw = Math.min(680, W * 0.86), bx = W / 2 - bw / 2, by = H * 0.1;
  panel(ctx, bx, by, bw, 252, 18);
  text(ctx, '✉', W / 2, by + 40, 30, '#ffc98a');
  text(ctx, 'CRIMSON VALE COURIER', W / 2, by + 82, 43, '#fff4dc');
  text(ctx, 'Dawn mail run · ten rings down the river, then land her home', W / 2, by + 116, 16.5, '#ffd98a', 'center', 600);
  const lines = [
    '← →  or  A D  bank & turn        ↑ ↓  climb & dive',
    'W / S  throttle        mouse steers too        Shift  boost',
    'Thread each golden ring for combo points — mind the stall,',
    'watch the clock, and grease the landing on the lit runway.',
  ];
  lines.forEach((l, i) => text(ctx, l, W / 2, by + 148 + i * 25, 15.5, '#e8ecff', 'center', 550));
  const pulse = 0.75 + 0.25 * Math.sin(state.time * 3.4);
  ctx.globalAlpha = pulse;
  text(ctx, '▶  PRESS ENTER OR CLICK TO FLY', W / 2, by + 252 + 34, 20, '#ffc440');
  ctx.globalAlpha = 1;
}

export function drawEnd(ctx, W, H, state) {
  ctx.fillStyle = 'rgba(14,16,36,0.42)'; ctx.fillRect(0, 0, W, H);
  const bw = Math.min(620, W * 0.86), bx = W / 2 - bw / 2, by = H * 0.16;
  panel(ctx, bx, by, bw, 300, 18);
  const win = state.result === 'landed';
  text(ctx, win ? '🛬  MAIL DELIVERED!' : state.result === 'time' ? '🌅  THE SUN BEAT YOU' : '💥  ROUGH ARRIVAL',
    W / 2, by + 52, 38, win ? '#a8e6b0' : '#ffb0a0');
  text(ctx, win ? 'Every letter home before breakfast. The vale sends its thanks.'
    : state.result === 'time' ? 'Dawn came and the mail went back to the depot.'
    : 'The satchel survived. The aeroplane has opinions.',
    W / 2, by + 92, 16, '#ffd98a', 'center', 600);
  const rows = [
    ['Rings threaded', `${state.ringsHit} / ${state.course.length}`],
    ['Best combo', `×${state.bestCombo}`],
    ['Landing bonus', state.landingBonus ? `+${state.landingBonus}` : '—'],
    ['FINAL SCORE', String(state.score)],
  ];
  rows.forEach(([k, v], i) => {
    const y = by + 136 + i * 34, last = i === rows.length - 1;
    text(ctx, k, bx + 70, y, last ? 19 : 16, last ? '#ffc440' : '#e8ecff', 'left', last ? 800 : 600);
    text(ctx, v, bx + bw - 70, y, last ? 24 : 17, last ? '#ffc440' : '#fff4dc', 'right', 800);
  });
  text(ctx, 'PRESS ENTER TO FLY AGAIN', W / 2, by + 300 + 36, 18, '#ffc440');
}
