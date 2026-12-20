// The vale itself: a seeded river valley at dawn — terrain height, the mail
// course of glowing rings, villages, pine woods and the home runway.

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// The river wanders down the middle of the valley (world +Z is "north").
export function riverCenter(z) {
  return Math.sin(z * 0.0016) * 260 + Math.sin(z * 0.00043 + 1.7) * 180;
}

// Height of the ground at a world point. A flat green floor beside the river,
// rising into pine hills and bare shoulders on both sides.
export function terrainHeight(x, z) {
  const d = Math.abs(x - riverCenter(z));
  const floor = 6 + Math.sin(x * 0.004 + z * 0.002) * 3;
  const rise = Math.max(0, d - 560);
  const hills = rise * rise * 0.00042 + Math.max(0, d - 1150) * 0.2;
  const ripple = Math.sin(x * 0.011 + z * 0.007) * Math.min(20, rise * 0.04)
    + Math.cos(z * 0.013 - x * 0.005) * Math.min(12, rise * 0.024);
  let h = Math.min(430, floor + hills + ripple);
  // Level a grass apron around the home runway so the strip sits flat.
  const rdx = Math.abs(x - RUNWAY.x), rdz = Math.abs(z - RUNWAY.z);
  if (rdx < 260 && rdz < 720) {
    const t = Math.max(rdx / 260, rdz / 720);
    h = h * t + 14 * (1 - t);
  }
  return h;
}

// Patchwork colour for one terrain quad, by height and a seeded field pattern.
export function terrainColor(x, z, h) {
  const d = Math.abs(x - riverCenter(z));
  if (d < 95) return '#3f7f9e';                       // river water
  if (d < 130) return '#c9b183';                      // sandy bank
  if (h > 360) return '#9a8fa8';                      // bare rock shoulder
  if (h > 190) return '#4a6b52';                      // dark pine slope
  if (h > 110) return '#5d8455';                      // grassy hill
  const field = Math.floor(x / 240) * 7 + Math.floor(z / 240) * 13;
  const shades = ['#7fae56', '#93bc5e', '#6f9e4e', '#a8bf62', '#86a94f', '#b5b95f'];
  return shades[Math.abs(field) % shades.length];     // farm fields
}

// The mail course: ten rings strung along the river, then home to the runway.
export function buildCourse() {
  const rings = [];
  for (let i = 0; i < 10; i++) {
    const z = 900 + i * 780;
    rings.push({
      x: riverCenter(z) + Math.sin(i * 1.35) * 240,
      y: 150 + Math.sin(i * 0.9 + 0.4) * 62,
      z,
      r: 58,
    });
  }
  return rings;
}

export const RUNWAY = { x: 0, z: 9200, length: 980, width: 86, heading: 0 };
RUNWAY.x = riverCenter(RUNWAY.z) + 320;

// Villages, woods, a lighthouse-like mail tower and drifting dawn clouds,
// all placed from the seed so every screenshot of a seed is the same vale.
export function buildScenery(seed) {
  const rng = makeRng(seed * 7919 + 13);
  const houses = [], trees = [], clouds = [], boats = [];
  for (let v = 0; v < 7; v++) {
    const vz = 500 + v * 1350 + rng() * 500;
    const vx = riverCenter(vz) + (v % 2 ? 1 : -1) * (230 + rng() * 190);
    const n = 7 + Math.floor(rng() * 7);
    for (let i = 0; i < n; i++) {
      const x = vx + (rng() - 0.5) * 330, z = vz + (rng() - 0.5) * 330;
      houses.push({ x, z, w: 26 + rng() * 22, h: 20 + rng() * 20, rot: rng() * 0.9 - 0.45,
        wall: ['#f2e3c6', '#e8cfae', '#f6ead2', '#dfb98f'][Math.floor(rng() * 4)],
        roof: ['#a8442f', '#8c3a2c', '#b85a36', '#7a4a3a'][Math.floor(rng() * 4)] });
    }
  }
  for (let i = 0; i < 520; i++) {
    const z = rng() * 10400 - 300;
    const side = rng() < 0.5 ? -1 : 1;
    const x = riverCenter(z) + side * (180 + rng() * 1500);
    trees.push({ x, z, s: 0.7 + rng() * 0.9 });
  }
  for (let i = 0; i < 46; i++) {
    clouds.push({ x: (rng() - 0.5) * 5200, y: 430 + rng() * 260, z: rng() * 10800 - 400, s: 90 + rng() * 190 });
  }
  for (let i = 0; i < 9; i++) {
    const z = 700 + i * 1050 + rng() * 400;
    boats.push({ x: riverCenter(z) + (rng() - 0.5) * 70, z, rot: rng() * 0.6 - 0.3 });
  }
  return { houses, trees, clouds, boats };
}
