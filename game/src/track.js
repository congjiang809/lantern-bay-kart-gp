// Track building: a sunset harbour loop made of road segments.
// Each segment carries its curve, height, roadside sprites, item boxes and boost pads.

import { SEG_LEN, RUMBLE, lerp } from './config.js';

const LENGTH = { none: 0, short: 17, medium: 34, long: 58 };
const CURVE = { none: 0, easy: 1.6, medium: 3.4, hard: 5.6 };
const HILL = { none: 0, low: 22, medium: 46, high: 78 };

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    sprites: [],
    cars: [],
    boxes: [],
    boostPad: false,
    shortcut: false,
    fog: 0,
    clip: 0,
    p1: { world: { x: 0, y: lastY(segments), z: n * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
    color: Math.floor(n / RUMBLE) % 2,
  });
}

function addRoad(segments, enter, hold, leave, curve, dy) {
  const startY = lastY(segments);
  const endY = startY + dy * SEG_LEN;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) {
    addSegment(segments, curve * (n / enter), lerp(startY, endY, n / total));
  }
  for (let n = 0; n < hold; n++) {
    addSegment(segments, curve, lerp(startY, endY, (enter + n) / total));
  }
  for (let n = 0; n < leave; n++) {
    addSegment(segments, curve * (1 - n / leave), lerp(startY, endY, (enter + hold + n) / total));
  }
}

function addStraight(segments, n = LENGTH.medium) { addRoad(segments, n, n, n, CURVE.none, HILL.none); }
function addHill(segments, n, dy) { addRoad(segments, n, n, n, CURVE.none, dy); }
function addCurve(segments, n, curve, dy = 0) { addRoad(segments, n, n, n, curve, dy); }
function addSCurves(segments) {
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.easy, HILL.low);
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.medium, HILL.medium);
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.easy, -HILL.low);
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.medium, HILL.medium);
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.easy, -HILL.medium);
}

export function buildTrack() {
  const segments = [];
  addStraight(segments, LENGTH.short);                    // start / finish straight
  addCurve(segments, LENGTH.medium, CURVE.easy, HILL.low);   // harbour bend
  addSCurves(segments);                                   // lantern S-curves
  addCurve(segments, LENGTH.long, CURVE.medium, HILL.high);  // lighthouse climb
  addHill(segments, LENGTH.medium, -HILL.high);           // the drop
  addCurve(segments, LENGTH.medium, -CURVE.hard, 0);      // market hairpin
  addStraight(segments, LENGTH.long);                     // pier straight (shortcut here)
  addCurve(segments, LENGTH.medium, CURVE.medium, HILL.low);
  addHill(segments, LENGTH.short, HILL.medium);
  addCurve(segments, LENGTH.long, -CURVE.medium, -HILL.low); // home bend
  addStraight(segments, LENGTH.short);

  // Remove the net elevation with a gentle ramp so the loop joins at y=0
  // with no cliff at the start/finish seam.
  const total = segments.length;
  const endY = segments[total - 1].p2.world.y;
  for (let i = 0; i < total; i++) {
    segments[i].p1.world.y -= endY * (i / total);
    segments[i].p2.world.y -= endY * ((i + 1) / total);
  }
  segments[total - 1].p2.world.y = 0;

  decorate(segments);
  return {
    segments,
    length: total * SEG_LEN,
    count: total,
    findSegment(z) {
      const zz = ((z % this.length) + this.length) % this.length;
      return segments[Math.floor(zz / SEG_LEN) % total];
    },
  };
}

function decorate(segments) {
  const total = segments.length;
  const rng = mulberry32(20261223);
  for (let i = 0; i < total; i++) {
    const seg = segments[i];
    // Lantern posts line the whole course, alternating sides.
    if (i % 6 === 0) seg.sprites.push({ kind: 'lantern', offset: (i % 12 === 0 ? -1.55 : 1.55) });
    if (i % 9 === 4) seg.sprites.push({ kind: 'tree', offset: rng() < 0.5 ? -2.6 - rng() * 2 : 2.6 + rng() * 2 });
    if (i % 23 === 11) seg.sprites.push({ kind: 'house', offset: rng() < 0.5 ? -4.2 : 4.2 });
    if (i % 37 === 19) seg.sprites.push({ kind: 'billboard', offset: rng() < 0.5 ? -2.1 : 2.1, seed: i });
    if (i % 53 === 30) seg.sprites.push({ kind: 'boat', offset: rng() < 0.5 ? -5.5 : 5.5 });
  }
  // Item box rows: three floating crates across the road.
  for (const at of [0.10, 0.30, 0.52, 0.74, 0.90]) {
    const seg = segments[Math.floor(total * at)];
    seg.boxes = [-0.62, 0, 0.62].map((offset) => ({ offset, taken: 0 }));
    seg.sprites.push({ kind: 'itemSign', offset: -1.7 });
  }
  // Boost pads on the exits of slow corners.
  for (const at of [0.20, 0.44, 0.63, 0.84]) {
    for (let k = 0; k < 3; k++) segments[Math.floor(total * at) + k].boostPad = true;
  }
  // The Lantern Shortcut: a paved apron on the right of the pier straight.
  // Riding it (offset 1.0..1.7) skips the off-road slowdown and hits boost pads.
  const scStart = Math.floor(total * 0.655);
  for (let k = 0; k < 46; k++) {
    const seg = segments[(scStart + k) % total];
    seg.shortcut = true;
    if (k % 9 === 4) seg.boostPad = true;
  }
  segments[scStart - 2].sprites.push({ kind: 'shortcutSign', offset: 1.85 });
  // Start gantry + grid markings live on the first segments.
  segments[2].sprites.push({ kind: 'gantry', offset: 0 });
  segments[2].isStartLine = true;
}

// Schematic harbour-loop outline for the minimap (fraction -> point).
export const MINIMAP = (() => {
  const pts = [];
  const shape = [
    [0.50, 0.92], [0.72, 0.88], [0.90, 0.74], [0.94, 0.52], [0.84, 0.34],
    [0.88, 0.16], [0.70, 0.06], [0.50, 0.14], [0.34, 0.06], [0.16, 0.14],
    [0.08, 0.34], [0.18, 0.50], [0.10, 0.68], [0.24, 0.86], [0.38, 0.94],
  ];
  for (let i = 0; i < shape.length; i++) {
    const a = shape[i], b = shape[(i + 1) % shape.length];
    for (let k = 0; k < 12; k++) pts.push([lerp(a[0], b[0], k / 12), lerp(a[1], b[1], k / 12)]);
  }
  return pts;
})();

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
