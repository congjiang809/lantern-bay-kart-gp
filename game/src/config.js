// Lantern Bay Kart GP — shared constants, roster and item definitions.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const SEG_LEN = 200;          // world units per road segment
export const RUMBLE = 3;             // segments per rumble-strip band
export const ROAD_W = 2150;          // half-width of the road in world units
export const CAM_H = 1150;           // camera height above the road
export const CAM_DEPTH = 0.84;       // 1 / tan(fov/2)
export const PLAYER_Z = CAM_H * CAM_DEPTH;
export const DRAW_DIST = 190;        // segments drawn ahead
export const FOG_DENSITY = 2.1;
export const MAX_SPEED = SEG_LEN * 62;
export const ACCEL = MAX_SPEED / 4.6;
export const BRAKE = -MAX_SPEED * 0.85;
export const DECEL = -MAX_SPEED / 6;
export const OFFROAD_DECEL = -MAX_SPEED / 1.1;
export const OFFROAD_LIMIT = MAX_SPEED / 3.4;
export const CENTRIFUGAL = 0.31;
export const TOTAL_LAPS = 3;
export const RACER_COUNT = 8;

// Original harbour-town roster: name, kart paint, helmet, skill (0..1), temperament.
export const ROSTER = [
  { name: 'Mira',   paint: '#e63b4e', trim: '#ffd166', helmet: '#fff3e0', skill: 0.97, temper: 0.8 },
  { name: 'Tomas',  paint: '#2a9d8f', trim: '#f4f1de', helmet: '#264653', skill: 0.94, temper: 0.5 },
  { name: 'June',   paint: '#f4a261', trim: '#264653', helmet: '#ffffff', skill: 0.92, temper: 0.7 },
  { name: 'Felix',  paint: '#4361ee', trim: '#b8f1ff', helmet: '#ffd166', skill: 0.90, temper: 0.4 },
  { name: 'Priya',  paint: '#9b5de5', trim: '#f15bb5', helmet: '#ffffff', skill: 0.89, temper: 0.6 },
  { name: 'YOU',    paint: '#ffb703', trim: '#023047', helmet: '#e63946', skill: 1.0,  temper: 0.5 },
  { name: 'Oskar',  paint: '#06d6a0', trim: '#073b4c', helmet: '#ffd166', skill: 0.87, temper: 0.9 },
  { name: 'Lena',   paint: '#ef476f', trim: '#ffffff', helmet: '#118ab2', skill: 0.85, temper: 0.3 },
];

export const ITEMS = {
  boost:  { label: 'Lantern Boost', icon: '»', color: '#ffb703', blurb: 'A burst of lantern-fire speed.' },
  shield: { label: 'Bubble Shield', icon: '◎', color: '#4cc9f0', blurb: 'Blocks one spin-out.' },
  peel:   { label: 'Peel Trap',     icon: '◐', color: '#ffe45e', blurb: 'Drop a slippery peel behind you.' },
  comet:  { label: 'Comet Shell',   icon: '★', color: '#f15bb5', blurb: 'Homes in on the kart ahead.' },
};

// Comeback-weighted item table: leaders get defence, trailers get comets.
export function rollItem(position, rng) {
  const r = rng();
  if (position <= 2) return r < 0.45 ? 'peel' : r < 0.8 ? 'shield' : 'boost';
  if (position <= 5) return r < 0.35 ? 'boost' : r < 0.6 ? 'shield' : r < 0.82 ? 'peel' : 'comet';
  return r < 0.42 ? 'comet' : r < 0.78 ? 'boost' : r < 0.92 ? 'shield' : 'peel';
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const overlap = (x1, w1, x2, w2, pct = 1) => {
  const half = (w1 + w2) / 2 * pct;
  return Math.abs(x1 - x2) < half;
};
export function fmtTime(sec) {
  if (!isFinite(sec) || sec == null) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
export function ordinal(n) {
  return n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4)] || 'th');
}
