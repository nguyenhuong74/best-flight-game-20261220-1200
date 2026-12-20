// Canvas renderer: a hand-rolled perspective projection over the vale.
// Sky, terrain quads, villages, woods, rings, runway, then the mail plane
// large in chase view with its shadow racing over the fields below.

import { terrainHeight, terrainColor, riverCenter, RUNWAY } from './world.js';

const FOG = [246, 183, 140];
function fogged(hex, depth) {
  const t = Math.min(0.82, Math.max(0, (depth - 900) / 5200));
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return `rgb(${Math.round(r + (FOG[0] - r) * t)},${Math.round(g + (FOG[1] - g) * t)},${Math.round(b + (FOG[2] - b) * t)})`;
}

export function makeCamera(plane) {
  const fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
  return {
    x: plane.x - fx * 42, y: plane.y + 15, z: plane.z - fz * 42,
    fx, fz, rx: Math.cos(plane.heading), rz: -Math.sin(plane.heading),
    pitch: plane.pitch * 0.55,
  };
}

// Project a world point; returns [screenX, screenY, depth] or null behind us.
export function projector(cam, W, H) {
  const f = H * 1.02, cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  return (x, y, z) => {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const cx = dx * cam.rx + dz * cam.rz;
    const cz0 = dx * cam.fx + dz * cam.fz;
    const cy = dy * cp - cz0 * sp;
    const cz = dy * sp + cz0 * cp;
    if (cz < 14) return null;
    return [W / 2 + (cx / cz) * f, H * 0.54 - (cy / cz) * f, cz];
  };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawSky(ctx, W, H, plane, time) {
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  g.addColorStop(0, '#232c5e'); g.addColorStop(0.34, '#5b4a8a');
  g.addColorStop(0.58, '#c65f7c'); g.addColorStop(0.8, '#f08a5c'); g.addColorStop(1, '#ffc98a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Last stars fading over the ridge.
  ctx.fillStyle = 'rgba(255,244,214,0.75)';
  for (let i = 0; i < 70; i++) {
    const sx = ((i * 173.3) % W), sy = ((i * 97.7) % (H * 0.3));
    ctx.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(i * 2.1 + time * 0.4));
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  // Sun low over the north-east shoulder; slides with heading.
  let rel = 0.55 - plane.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const sunX = W / 2 + Math.tan(Math.max(-1.1, Math.min(1.1, rel))) * H;
  const sunY = H * 0.5 - plane.pitch * H * 0.5;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, H * 0.55);
  glow.addColorStop(0, 'rgba(255,236,180,0.95)'); glow.addColorStop(0.12, 'rgba(255,190,110,0.55)');
  glow.addColorStop(1, 'rgba(255,160,90,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  ctx.beginPath(); ctx.arc(sunX, sunY, H * 0.045, 0, Math.PI * 2);
  ctx.fillStyle = '#fff3cf'; ctx.fill();
  // Two silhouette ridges for depth, parallaxed by heading.
  for (const [base, amp, col, par] of [[0.565, 46, '#6b5570', 260], [0.6, 34, '#4c4468', 420]]) {
    ctx.beginPath(); ctx.moveTo(-4, H);
    for (let x = -4; x <= W + 40; x += 40) {
      const y = H * base - plane.pitch * H * 0.5
        - Math.abs(Math.sin((x + plane.heading * par) * 0.004)) * amp
        - Math.abs(Math.sin((x + plane.heading * par) * 0.011 + 2)) * amp * 0.45;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W + 4, H); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  }
}

function drawTerrain(ctx, W, H, plane, project) {
  const step = 130, range = 2900;
  const x0 = Math.floor((plane.x - range) / step) * step;
  const z0 = Math.floor((plane.z - range * 0.35) / step) * step;
  const quads = [];
  for (let gx = x0; gx < plane.x + range; gx += step) {
    for (let gz = z0; gz < plane.z + range; gz += step) {
      const c = [[gx, gz], [gx + step, gz], [gx + step, gz + step], [gx, gz + step]];
      const pts = [], hs = [];
      let ok = true, depth = 0;
      for (const [x, z] of c) {
        const h = terrainHeight(x, z); hs.push(h);
        const p = project(x, h, z);
        if (!p) { ok = false; break; }
        pts.push(p); depth += p[2];
      }
      if (ok) quads.push({ pts, depth: depth / 4, gx: gx + step / 2, gz: gz + step / 2, h: hs[0] });
    }
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) {
    poly(ctx, q.pts, fogged(terrainColor(q.gx, q.gz, q.h), q.depth));
    // Sun glitter path on the river.
    if (Math.abs(q.gx - riverCenter(q.gz)) < 80 && q.depth < 2600) {
      ctx.strokeStyle = 'rgba(255,214,150,0.35)'; ctx.lineWidth = Math.max(1, 900 / q.depth);
      ctx.beginPath();
      ctx.moveTo((q.pts[0][0] + q.pts[3][0]) / 2, (q.pts[0][1] + q.pts[3][1]) / 2);
      ctx.lineTo((q.pts[1][0] + q.pts[2][0]) / 2, (q.pts[1][1] + q.pts[2][1]) / 2);
      ctx.stroke();
    }
  }
}

function drawRunway(ctx, project, time) {
  const { x, z, length, width } = RUNWAY;
  const y = 16;
  const corner = (dx, dz, dy = 0) => project(x + dx, y + dy, z + dz);
  const strip = [corner(-width / 2, -length / 2), corner(width / 2, -length / 2),
    corner(width / 2, length / 2), corner(-width / 2, length / 2)];
  if (strip.some(p => !p)) return;
  poly(ctx, strip, fogged('#3c414d', strip[0][2]));
  for (let i = 0; i < 9; i++) {                       // centreline dashes
    const dz = -length / 2 + 60 + i * 95;
    const dash = [corner(-3, dz), corner(3, dz), corner(3, dz + 46), corner(-3, dz + 46)];
    if (dash.every(Boolean)) poly(ctx, dash, 'rgba(255,244,200,0.9)');
  }
  for (let i = -2; i <= 2; i++) {                     // threshold piano keys
    const key = [corner(i * 13 - 4, -length / 2 + 8), corner(i * 13 + 4, -length / 2 + 8),
      corner(i * 13 + 4, -length / 2 + 70), corner(i * 13 - 4, -length / 2 + 70)];
    if (key.every(Boolean)) poly(ctx, key, 'rgba(255,255,255,0.92)');
  }
  for (let i = 0; i <= 10; i++) {                     // edge lights, lit at dawn
    const dz = -length / 2 + i * (length / 10);
    for (const s of [-1, 1]) {
      const p = corner(s * (width / 2 + 7), dz, 3);
      if (!p) continue;
      const r = Math.max(1.6, 2600 / p[2]);
      ctx.beginPath(); ctx.arc(p[0], p[1], r * (1.6 + 0.5 * Math.sin(time * 3 + i)), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,205,110,0.35)'; ctx.fill();
      ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe9b0'; ctx.fill();
    }
  }
  // Hangar + windsock beside the strip.
  const hx = x + 130, hz = z - 120, hy = terrainHeight(hx, hz);
  const hp = [project(hx - 55, hy, hz), project(hx + 55, hy, hz),
    project(hx + 55, hy + 42, hz), project(hx - 55, hy + 42, hz)];
  if (hp.every(Boolean)) poly(ctx, hp, fogged('#7d4a3a', hp[0][2]));
  const roof = [project(hx - 62, hy + 42, hz), project(hx + 62, hy + 42, hz), project(hx, hy + 72, hz)];
  if (roof.every(Boolean)) poly(ctx, roof, fogged('#a8442f', roof[0][2]));
}

function drawScenery(ctx, H, project, scenery, plane) {
  const items = [];
  for (const t of scenery.trees) {
    const p = project(t.x, terrainHeight(t.x, t.z), t.z);
    if (p && p[2] < 3400) items.push({ d: p[2], p, t, kind: 'tree' });
  }
  for (const hs of scenery.houses) {
    const p = project(hs.x, terrainHeight(hs.x, hs.z), hs.z);
    if (p && p[2] < 3400) items.push({ d: p[2], p, t: hs, kind: 'house' });
  }
  for (const b of scenery.boats) {
    const p = project(b.x, 8, b.z);
    if (p && p[2] < 3400) items.push({ d: p[2], p, t: b, kind: 'boat' });
  }
  items.sort((a, b) => b.d - a.d);
  for (const it of items) {
    const [sx, sy, d] = it.p, s = (H * 1.02) / d;
    if (it.kind === 'tree') {
      const h = 52 * it.t.s * s, w = 17 * it.t.s * s;
      if (h < 2) continue;
      ctx.fillStyle = fogged('#2f5d3a', d);
      for (let i = 0; i < 3; i++) {
        const yy = sy - h * (0.25 + i * 0.27), ww = w * (1 - i * 0.24);
        ctx.beginPath(); ctx.moveTo(sx - ww, yy); ctx.lineTo(sx + ww, yy);
        ctx.lineTo(sx, yy - h * 0.42); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = fogged('#5a4030', d);
      ctx.fillRect(sx - w * 0.08, sy - h * 0.22, w * 0.16, h * 0.22);
    } else if (it.kind === 'house') {
      const w = it.t.w * s, h = it.t.h * s;
      if (w < 2) continue;
      ctx.fillStyle = fogged(it.t.wall, d);
      ctx.fillRect(sx - w / 2, sy - h, w, h);
      ctx.fillStyle = fogged(it.t.roof, d);
      ctx.beginPath(); ctx.moveTo(sx - w * 0.62, sy - h); ctx.lineTo(sx + w * 0.62, sy - h);
      ctx.lineTo(sx, sy - h * 1.62); ctx.closePath(); ctx.fill();
      if (w > 9) {                                     // lit dawn windows
        ctx.fillStyle = 'rgba(255,205,110,0.95)';
        ctx.fillRect(sx - w * 0.3, sy - h * 0.68, w * 0.16, h * 0.24);
        ctx.fillRect(sx + w * 0.14, sy - h * 0.68, w * 0.16, h * 0.24);
      }
    } else {
      const w = 30 * s, h = 34 * s;
      if (w < 2) continue;
      ctx.fillStyle = fogged('#6b4630', d);
      ctx.beginPath(); ctx.moveTo(sx - w / 2, sy); ctx.lineTo(sx + w / 2, sy);
      ctx.lineTo(sx + w * 0.3, sy + h * 0.16); ctx.lineTo(sx - w * 0.3, sy + h * 0.16);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,246,224,0.95)';
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - h); ctx.lineTo(sx + w * 0.42, sy);
      ctx.closePath(); ctx.fill();
    }
  }
  void plane;
}

function drawRings(ctx, H, project, course, nextRing, time) {
  for (let i = course.length - 1; i >= 0; i--) {
    const ring = course[i];
    const pts = [];
    for (let a = 0; a < 36; a++) {
      const t = (a / 36) * Math.PI * 2;
      const p = project(ring.x + Math.cos(t) * ring.r, ring.y + Math.sin(t) * ring.r, ring.z);
      if (p) pts.push(p);
    }
    if (pts.length < 20) continue;
    const depth = pts[0][2];
    const isNext = i === nextRing, done = i < nextRing;
    if (isNext) {                                      // beacon column of light
      const top = project(ring.x, ring.y + 420, ring.z), bot = project(ring.x, ring.y - ring.r, ring.z);
      if (top && bot) {
        const grad = ctx.createLinearGradient(0, top[1], 0, bot[1]);
        grad.addColorStop(0, 'rgba(255,210,110,0)'); grad.addColorStop(1, 'rgba(255,210,110,0.30)');
        ctx.fillStyle = grad;
        const bw = Math.max(3, (ring.r * 0.5 * H) / depth);
        ctx.fillRect(bot[0] - bw / 2, top[1], bw, bot[1] - top[1]);
      }
    }
    ctx.beginPath();
    pts.forEach((p, j) => j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    ctx.closePath();
    const pulse = isNext ? 0.75 + 0.25 * Math.sin(time * 5) : 1;
    ctx.strokeStyle = done ? 'rgba(120,230,160,0.35)'
      : isNext ? `rgba(255,196,64,${0.95 * pulse})` : 'rgba(94,225,220,0.55)';
    ctx.lineWidth = Math.max(1.5, (isNext ? 6200 : 3800) / depth);
    ctx.shadowColor = isNext ? 'rgba(255,180,60,0.9)' : 'rgba(80,220,215,0.7)';
    ctx.shadowBlur = isNext ? 22 : 8;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(0.8, 1600 / depth);
    ctx.stroke();
    if (isNext) {                                      // floating ring number
      const c = project(ring.x, ring.y + ring.r + 26, ring.z);
      if (c) {
        ctx.font = `700 ${Math.max(13, Math.min(30, 16000 / depth))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff2cf';
        ctx.strokeStyle = 'rgba(60,30,10,0.8)'; ctx.lineWidth = 4;
        ctx.strokeText(`RING ${i + 1}`, c[0], c[1]);
        ctx.fillText(`RING ${i + 1}`, c[0], c[1]);
      }
    }
  }
}

function drawClouds(ctx, H, project, scenery, time) {
  const list = [];
  for (const c of scenery.clouds) {
    const p = project(c.x + Math.sin(time * 0.05 + c.z) * 30, c.y, c.z);
    if (p && p[2] < 5200) list.push({ p, c });
  }
  list.sort((a, b) => b.p[2] - a.p[2]);
  for (const { p, c } of list) {
    const w = (c.s * H * 1.02) / p[2];
    if (w < 8) continue;
    ctx.fillStyle = 'rgba(255,226,205,0.5)';
    for (const [ox, oy, r] of [[-0.42, 0.08, 0.34], [-0.14, -0.1, 0.46], [0.18, -0.04, 0.4], [0.46, 0.1, 0.3]]) {
      ctx.beginPath();
      ctx.ellipse(p[0] + ox * w, p[1] + oy * w * 0.4, r * w, r * w * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,183,150,0.35)';
    ctx.beginPath();
    ctx.ellipse(p[0], p[1] + w * 0.1, w * 0.55, w * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// The mail plane from behind and slightly above: crimson wings, cream
// fuselage, glass canopy, spinning prop arc and a leather mail satchel.
export function drawPlane(ctx, W, H, plane, time) {
  const cx = W / 2, cy = H * 0.68 + plane.pitch * H * 0.06;
  const u = Math.min(W, H) / 100;                      // design unit
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll * 0.85);
  // Propeller blur, seen past the nose.
  ctx.save();
  ctx.translate(0, -13.5 * u);
  ctx.beginPath(); ctx.ellipse(0, 0, 15 * u, 4.6 * u, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,36,44,0.30)'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, 15 * u, 4.6 * u, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,230,190,0.35)'; ctx.lineWidth = 0.5 * u; ctx.stroke();
  const pa = time * 42;
  ctx.strokeStyle = 'rgba(30,26,34,0.55)'; ctx.lineWidth = 1.1 * u;
  ctx.beginPath();
  ctx.moveTo(Math.cos(pa) * 14.5 * u, Math.sin(pa) * 4.4 * u);
  ctx.lineTo(-Math.cos(pa) * 14.5 * u, -Math.sin(pa) * 4.4 * u);
  ctx.stroke();
  ctx.restore();
  // Main wing (low-wing monoplane), crimson with cream tips and roundels.
  for (const s of [-1, 1]) {
    const wing = ctx.createLinearGradient(0, -4 * u, 0, 5 * u);
    wing.addColorStop(0, '#c33d31'); wing.addColorStop(1, '#8e2620');
    ctx.beginPath();
    ctx.moveTo(s * 3 * u, -3.4 * u); ctx.lineTo(s * 34 * u, 1.6 * u);
    ctx.lineTo(s * 34.6 * u, 4.4 * u); ctx.lineTo(s * 4 * u, 4.6 * u);
    ctx.closePath(); ctx.fillStyle = wing; ctx.fill();
    ctx.strokeStyle = 'rgba(70,16,12,0.65)'; ctx.lineWidth = 0.35 * u; ctx.stroke();
    ctx.beginPath();                                   // cream tip
    ctx.moveTo(s * 29 * u, 0.6 * u); ctx.lineTo(s * 34 * u, 1.6 * u);
    ctx.lineTo(s * 34.6 * u, 4.4 * u); ctx.lineTo(s * 29.4 * u, 4.5 * u);
    ctx.closePath(); ctx.fillStyle = '#f6ead2'; ctx.fill();
    ctx.beginPath(); ctx.arc(s * 23 * u, 2.4 * u, 2.5 * u, 0, Math.PI * 2);
    ctx.fillStyle = '#f6ead2'; ctx.fill();
    ctx.beginPath(); ctx.arc(s * 23 * u, 2.4 * u, 1.5 * u, 0, Math.PI * 2);
    ctx.fillStyle = '#2e5f8a'; ctx.fill();
    ctx.beginPath(); ctx.arc(s * 23 * u, 2.4 * u, 0.7 * u, 0, Math.PI * 2);
    ctx.fillStyle = '#e8a33d'; ctx.fill();
    // Aileron hinge line + nav light.
    ctx.strokeStyle = 'rgba(70,16,12,0.5)'; ctx.lineWidth = 0.3 * u;
    ctx.beginPath(); ctx.moveTo(s * 12 * u, 3.2 * u); ctx.lineTo(s * 32 * u, 4.1 * u); ctx.stroke();
    ctx.beginPath(); ctx.arc(s * 34.3 * u, 3 * u, 0.85 * u, 0, Math.PI * 2);
    ctx.fillStyle = s < 0 ? '#ff5a4e' : '#5aff8a';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12; ctx.fill(); ctx.shadowBlur = 0;
  }
  // Tailplane + fin.
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 1.6 * u, 11.5 * u); ctx.lineTo(s * 13.5 * u, 14.5 * u);
    ctx.lineTo(s * 13.8 * u, 16.6 * u); ctx.lineTo(s * 2 * u, 15.4 * u);
    ctx.closePath(); ctx.fillStyle = '#a93228'; ctx.fill();
    ctx.strokeStyle = 'rgba(70,16,12,0.6)'; ctx.lineWidth = 0.3 * u; ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-0.9 * u, 16 * u); ctx.lineTo(-0.7 * u, 6.5 * u);
  ctx.quadraticCurveTo(0, 4.6 * u, 0.9 * u, 6.2 * u);
  ctx.lineTo(1.1 * u, 16 * u); ctx.closePath();
  ctx.fillStyle = '#c33d31'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 10.5 * u, 1.15 * u, 0, Math.PI * 2);
  ctx.fillStyle = '#f6ead2'; ctx.fill();
  ctx.fillStyle = '#8e2620'; ctx.font = `700 ${1.7 * u}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.fillText('M', 0, 11.1 * u);
  // Fuselage, tapering from engine cowling to tail.
  ctx.beginPath();
  ctx.moveTo(-3.6 * u, -12 * u);
  ctx.quadraticCurveTo(-4.4 * u, -4 * u, -3.4 * u, 3 * u);
  ctx.quadraticCurveTo(-2.4 * u, 10 * u, -1.2 * u, 16.4 * u);
  ctx.lineTo(1.2 * u, 16.4 * u);
  ctx.quadraticCurveTo(2.4 * u, 10 * u, 3.4 * u, 3 * u);
  ctx.quadraticCurveTo(4.4 * u, -4 * u, 3.6 * u, -12 * u);
  ctx.quadraticCurveTo(0, -14.6 * u, -3.6 * u, -12 * u);
  ctx.closePath();
  ctx.fillStyle = '#f3e5c8'; ctx.fill();
  ctx.strokeStyle = 'rgba(120,90,50,0.55)'; ctx.lineWidth = 0.35 * u; ctx.stroke();
  // Crimson cheatline along the spine.
  ctx.beginPath();
  ctx.moveTo(-1.5 * u, -11 * u); ctx.lineTo(1.5 * u, -11 * u);
  ctx.lineTo(0.8 * u, 15.8 * u); ctx.lineTo(-0.8 * u, 15.8 * u);
  ctx.closePath(); ctx.fillStyle = 'rgba(179,49,40,0.85)'; ctx.fill();
  // Canopy glass with the pilot's helmet inside.
  const glass = ctx.createLinearGradient(0, -8 * u, 0, 2 * u);
  glass.addColorStop(0, '#bfe6f2'); glass.addColorStop(0.55, '#5d93b8'); glass.addColorStop(1, '#33597e');
  ctx.beginPath(); ctx.ellipse(0, -3.4 * u, 2.7 * u, 5.6 * u, 0, 0, Math.PI * 2);
  ctx.fillStyle = glass; ctx.fill();
  ctx.strokeStyle = 'rgba(30,50,70,0.8)'; ctx.lineWidth = 0.4 * u; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -1.2 * u, 1.55 * u, 0, Math.PI * 2);
  ctx.fillStyle = '#7a4a2c'; ctx.fill();               // leather helmet
  ctx.beginPath(); ctx.arc(0, -0.4 * u, 1.2 * u, 0, Math.PI); ctx.fillStyle = '#e8b98d'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 0.45 * u;
  ctx.beginPath(); ctx.moveTo(-1.7 * u, -7.6 * u); ctx.quadraticCurveTo(-2.2 * u, -3 * u, -1.5 * u, 0.5 * u); ctx.stroke();
  // Mail satchel strapped behind the canopy.
  ctx.fillStyle = '#8a5a33';
  ctx.beginPath(); ctx.roundRect(-2.2 * u, 3.4 * u, 4.4 * u, 3.6 * u, 0.8 * u); ctx.fill();
  ctx.strokeStyle = 'rgba(60,36,16,0.8)'; ctx.lineWidth = 0.35 * u; ctx.stroke();
  ctx.fillStyle = '#f6ead2'; ctx.font = `700 ${1.9 * u}px system-ui, sans-serif`;
  ctx.fillText('✉', 0, 6.1 * u);
  ctx.restore();
}

export function drawScene(ctx, W, H, state, scenery, course) {
  const { plane, time } = state;
  const cam = makeCamera(plane);
  const project = projector(cam, W, H);
  drawSky(ctx, W, H, plane, time);
  drawTerrain(ctx, W, H, plane, project);
  drawRunway(ctx, project, time);
  drawScenery(ctx, H, project, scenery, plane);
  drawRings(ctx, H, project, course, state.nextRing, time);
  // Plane shadow on the ground below.
  const gy = terrainHeight(plane.x, plane.z);
  const sh = project(plane.x + 14, gy + 1, plane.z + 20);
  if (sh && plane.y - gy < 420) {
    const w = Math.max(8, (46 * H) / sh[2]) * (1 - (plane.y - gy) / 900);
    ctx.save(); ctx.translate(sh[0], sh[1]); ctx.rotate(-plane.roll * 0.4);
    ctx.fillStyle = 'rgba(30,40,30,0.35)';
    ctx.beginPath(); ctx.ellipse(0, 0, w, w * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, 0, w * 0.16, w * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  drawClouds(ctx, H, project, scenery, time);
  // Exhaust puffs + ring-burst sparks.
  for (const p of state.particles) {
    const q = project(p.x, p.y, p.z);
    if (!q) continue;
    const r = Math.max(1, (p.size * H) / q[2]);
    ctx.globalAlpha = Math.max(0, p.life) * 0.4;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawPlane(ctx, W, H, plane, time);
  // Gentle dawn vignette.
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(20,16,40,0)'); vg.addColorStop(1, 'rgba(20,16,40,0.34)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  return project;
}
