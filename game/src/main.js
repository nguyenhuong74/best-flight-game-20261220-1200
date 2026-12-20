// Crimson Vale Courier — game state, flight model and input.
// Bank to turn, pitch to climb and dive, manage throttle against the stall,
// thread ten golden rings down the river valley, then land on the lit runway
// before the dawn clock runs out.

import { buildCourse, buildScenery, terrainHeight, riverCenter, RUNWAY } from './world.js';
import { drawScene } from './render.js';
import { drawHud, drawStart, drawEnd } from './hud.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1) || 1;
const shot = params.get('shot');

const course = buildCourse();
const scenery = buildScenery(seed);
const audio = new FlightAudio();

const state = {
  mode: 'start',            // start | play | end
  result: null,             // landed | crashed | time
  plane: null,
  course,
  nextRing: 0, ringsHit: 0,
  score: 0, combo: 1, bestCombo: 1, landingBonus: 0,
  time: 0, timeLeft: 170,
  flash: 0, flashText: '',
  particles: [],
  guide: null,
  prevZ: 0,
};

function resetPlane() {
  state.plane = {
    x: riverCenter(0), y: 175, z: -260,
    heading: 0, pitch: 0, roll: 0,
    speed: 62, throttle: 0.62, vy: 0,
  };
  state.prevZ = state.plane.z;
}

function resetRun() {
  resetPlane();
  state.nextRing = 0; state.ringsHit = 0;
  state.score = 0; state.combo = 1; state.bestCombo = 1; state.landingBonus = 0;
  state.timeLeft = 170; state.result = null; state.particles = [];
  state.flash = 0; state.flashText = '';
}

resetRun();

// ---- deterministic screenshot poses -------------------------------------
if (shot) {
  state.time = 12.5;
  if (shot === 'start') {
    state.mode = 'start';
    state.plane.z = 60; state.plane.x = riverCenter(60) - 30; state.plane.y = 168;
    state.plane.roll = -0.12;
  } else if (shot === 'play') {
    state.mode = 'play';
    const r = course[2];
    state.plane.x = r.x - 55; state.plane.y = r.y + 14; state.plane.z = r.z - 430;
    state.plane.heading = 0.1; state.plane.roll = 0.38; state.plane.pitch = 0.05;
    state.plane.speed = 66; state.plane.throttle = 0.78;
    state.nextRing = 2; state.ringsHit = 2; state.score = 1450;
    state.combo = 3; state.bestCombo = 3; state.timeLeft = 121;
    state.flash = 0.9; state.flashText = 'RING 2  +600';
  } else if (shot === 'landing') {
    state.mode = 'play';
    state.plane.x = RUNWAY.x - 270; state.plane.y = 104;
    state.plane.z = RUNWAY.z - RUNWAY.length / 2 - 540;
    state.plane.heading = 0.3; state.plane.roll = -0.06; state.plane.pitch = -0.09;
    state.plane.speed = 47; state.plane.throttle = 0.34; state.plane.vy = -6;
    state.nextRing = course.length; state.ringsHit = 10; state.score = 6850;
    state.combo = 5; state.bestCombo = 6; state.timeLeft = 38;
    state.flash = 0.9; state.flashText = 'FINAL APPROACH';
  } else if (shot === 'end') {
    state.mode = 'end'; state.result = 'landed';
    state.plane.x = RUNWAY.x - 60; state.plane.y = 74;
    state.plane.z = RUNWAY.z - 180; state.plane.heading = 0.03; state.plane.roll = 0.05;
    state.plane.speed = 44; state.plane.throttle = 0.3;
    state.nextRing = course.length; state.ringsHit = 10; state.score = 8420;
    state.bestCombo = 6; state.landingBonus = 900; state.timeLeft = 31;
  }
}

function burst(x, y, z, color, n) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    state.particles.push({
      x, y, z,
      vx: Math.cos(a) * 16, vy: Math.sin(a) * 16, vz: (Math.random() - 0.5) * 12,
      life: 1, size: 2.6, color,
    });
  }
}

// ---- input ----------------------------------------------------------------
const keys = new Set();
let mouseSteer = null;
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  keys.add(e.key.toLowerCase());
  if (e.key === 'Enter' || e.key === ' ') advance();
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointermove', (e) => {
  mouseSteer = { x: (e.clientX / innerWidth - 0.5) * 2, y: (e.clientY / innerHeight - 0.5) * 2 };
});
canvas.addEventListener('pointerdown', () => advance());

function advance() {
  audio.start();
  if (state.mode === 'start') {
    resetRun(); state.mode = 'play';
    status.textContent = 'Flying. Thread ring 1.';
  } else if (state.mode === 'end') {
    resetRun(); state.mode = 'start';
  }
}

const down = (...names) => names.some(n => keys.has(n));

// ---- flight model -----------------------------------------------------------
function step(dt) {
  const p = state.plane;
  state.time += dt;
  if (state.flash > 0) state.flash -= dt * 0.55;

  if (state.mode === 'start') {
    // Gentle autopilot glide behind the title.
    p.z += p.speed * dt * 0.55;
    p.x += (riverCenter(p.z) - p.x) * dt * 0.25;
    p.y += (172 - p.y) * dt * 0.4;
    p.roll = Math.sin(state.time * 0.45) * 0.14;
    p.heading = Math.sin(state.time * 0.3) * 0.07;
    if (p.z > 2600) resetPlane();
    updateParticles(dt);
    return;
  }
  if (state.mode !== 'play') { updateParticles(dt); return; }

  state.timeLeft -= dt;
  if (state.timeLeft <= 0) return finish('time');

  // Controls: bank, pitch, throttle (keyboard, with mouse as a gentle stick).
  let bankIn = (down('arrowleft', 'a') ? -1 : 0) + (down('arrowright', 'd') ? 1 : 0);
  let pitchIn = (down('arrowup') ? 1 : 0) + (down('arrowdown') ? -1 : 0);
  if (mouseSteer && !bankIn && !pitchIn) {
    bankIn = Math.max(-1, Math.min(1, mouseSteer.x * 1.5));
    pitchIn = Math.max(-1, Math.min(1, -mouseSteer.y * 1.4));
  }
  if (down('w')) p.throttle = Math.min(1, p.throttle + dt * 0.55);
  if (down('s')) p.throttle = Math.max(0, p.throttle - dt * 0.55);
  const boost = down('shift') ? 1.35 : 1;

  const targetRoll = bankIn * 0.95;
  p.roll += (targetRoll - p.roll) * Math.min(1, dt * 3.4);
  p.heading += Math.sin(p.roll) * (46 / Math.max(30, p.speed)) * dt * 1.55;

  const targetPitch = pitchIn * 0.42;
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 2.8);

  // Energy: throttle drives speed, climbing bleeds it, diving gains it.
  const thrust = p.throttle * 58 * boost;
  p.speed += (thrust - (p.speed - 26) * 0.62 - Math.sin(p.pitch) * 34) * dt;
  p.speed = Math.max(14, Math.min(118, p.speed));
  const stalled = p.speed < 34;
  if (stalled) p.pitch += (-0.5 - p.pitch) * dt * 1.6;

  p.vy = Math.sin(p.pitch) * p.speed * (stalled ? 0.35 : 0.92) - (stalled ? 13 : 1.6);
  state.prevZ = p.z;
  p.x += Math.sin(p.heading) * p.speed * dt;
  p.z += Math.cos(p.heading) * p.speed * dt;
  p.y += p.vy * dt;
  p.y = Math.min(p.y, 760);

  // Exhaust puffs.
  if (Math.random() < dt * 22) {
    state.particles.push({
      x: p.x - Math.sin(p.heading) * 10, y: p.y - 2, z: p.z - Math.cos(p.heading) * 10,
      vx: 0, vy: 2.5, vz: 0, life: 0.55, size: 2.2, color: '#e8ddcf',
    });
  }
  updateParticles(dt);
  audio.update(p.throttle, p.speed, true);

  checkRing();
  checkGround();
  updateGuide();
}

function updateParticles(dt) {
  for (const pt of state.particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    pt.life -= dt * 0.85;
  }
  state.particles = state.particles.filter(pt => pt.life > 0);
}

function checkRing() {
  const p = state.plane;
  if (state.nextRing >= course.length) return;
  const ring = course[state.nextRing];
  // Crossing the ring's plane close to its centre counts as threading it.
  if ((state.prevZ - ring.z) * (p.z - ring.z) <= 0 && state.prevZ !== p.z) {
    const dx = p.x - ring.x, dy = p.y - ring.y;
    if (dx * dx + dy * dy < ring.r * ring.r) {
      state.ringsHit++;
      const gained = 200 * state.combo + Math.round(Math.max(0, ring.r - Math.hypot(dx, dy)) * 2);
      state.score += gained;
      state.flash = 1.15;
      state.flashText = `RING ${state.nextRing + 1}  +${gained}`;
      burst(ring.x, ring.y, ring.z, '#ffc440', 34);
      audio.ring(state.combo);
      state.combo = Math.min(8, state.combo + 1);
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      state.nextRing++;
      status.textContent = state.nextRing < course.length
        ? `Ring threaded. Next: ring ${state.nextRing + 1}.`
        : 'All rings threaded. Land on the runway.';
      return;
    }
  }
  // Flew well past a ring: combo resets, ring stays live behind you.
  if (p.z > ring.z + 420) state.combo = 1;
}

function checkGround() {
  const p = state.plane;
  const ground = terrainHeight(p.x, p.z);
  if (p.y > ground + 7) return;
  const onRunway = Math.abs(p.x - RUNWAY.x) < RUNWAY.width / 2 + 6
    && Math.abs(p.z - RUNWAY.z) < RUNWAY.length / 2
    && Math.abs(((p.heading + Math.PI) % (Math.PI * 2)) - Math.PI) < 0.35;
  if (onRunway && p.vy > -17 && p.speed < 86) {
    const gentle = Math.max(0, 1 - Math.abs(p.vy) / 17);
    state.landingBonus = Math.round(350 + gentle * 550 + Math.max(0, state.timeLeft) * 6);
    state.score += state.landingBonus;
    audio.thump(false); audio.fanfare();
    return finish('landed');
  }
  audio.thump(true);
  finish('crashed');
}

function finish(result) {
  state.result = result;
  state.mode = 'end';
  audio.update(0, 0, false);
  status.textContent = result === 'landed'
    ? `Mail delivered. Final score ${state.score}.`
    : `Flight over. Final score ${state.score}.`;
}

function updateGuide() {
  const p = state.plane;
  const target = state.nextRing < course.length
    ? course[state.nextRing]
    : { x: RUNWAY.x, y: terrainHeight(RUNWAY.x, RUNWAY.z) + 30, z: RUNWAY.z - RUNWAY.length / 2 };
  const dx = target.x - p.x, dz = target.z - p.z, dy = target.y - p.y;
  let rel = Math.atan2(dx, dz) - p.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const dist = Math.hypot(dx, dy, dz);
  state.guide = (Math.abs(rel) > 0.32 || dist > 900)
    ? { angle: Math.max(-1.25, Math.min(1.25, rel)), dist }
    : null;
}

// ---- frame loop ---------------------------------------------------------------
function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
}
addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) step(dt);
  else { state.flash = Math.max(state.flash, 0); updateGuide(); }
  const W = canvas.width, H = canvas.height;
  drawScene(ctx, W, H, state, scenery, course);
  if (state.mode === 'play' || state.mode === 'end') drawHud(ctx, W, H, state);
  if (state.mode === 'start') { drawHud(ctx, W, H, state); drawStart(ctx, W, H, state); }
  if (state.mode === 'end') drawEnd(ctx, W, H, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
