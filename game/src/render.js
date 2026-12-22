// Rendering: sunset sky, pseudo-3D road projection, roadside harbour scenery,
// detailed vector karts, item crates, hazards, shells and particles.

import {
  VIEW_W, VIEW_H, SEG_LEN, ROAD_W, CAM_H, CAM_DEPTH, PLAYER_Z,
  DRAW_DIST, FOG_DENSITY, MAX_SPEED, clamp, lerp,
} from './config.js';

const COLORS = {
  skyTop: '#2b1055', skyMid: '#7597de', skyLow: '#ff9a76', sun: '#ffd166',
  mountain: '#4a3a6b', mountainFar: '#6d5a8f',
  roadA: '#4b4e57', roadB: '#43464f', lane: '#f8f4e3',
  rumbleA: '#e63946', rumbleB: '#f8f4e3',
  grassA: '#2e8b6e', grassB: '#27805f', sand: '#e9c46a',
  fog: 'rgba(255,154,118,',
};

function project(p, cameraX, cameraY, cameraZ) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  p.screen.scale = CAM_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(VIEW_W / 2 + p.screen.scale * p.camera.x * VIEW_W / 2);
  p.screen.y = Math.round(VIEW_H / 2 - p.screen.scale * p.camera.y * VIEW_H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * VIEW_W / 2);
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function fogAlpha(dist) {
  return clamp(1 - Math.exp(-FOG_DENSITY * FOG_DENSITY * dist * dist), 0, 0.92);
}

export function renderScene(ctx, state) {
  const { track, player } = state;
  const baseSegment = track.findSegment(state.position);
  const basePct = ((state.position % SEG_LEN) + SEG_LEN) % SEG_LEN / SEG_LEN;
  const playerSegment = track.findSegment(state.position + PLAYER_Z);
  const playerPct = ((state.position + PLAYER_Z) % SEG_LEN) / SEG_LEN;
  const playerY = lerp(playerSegment.p1.world.y, playerSegment.p2.world.y, playerPct);

  drawSky(ctx, state, playerSegment.curve);

  let maxY = VIEW_H;
  let x = 0;
  let dx = -(baseSegment.curve * basePct);
  const drawn = [];

  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = track.segments[(baseSegment.index + n) % track.count];
    const looped = seg.index < baseSegment.index;
    const fog = fogAlpha(n / DRAW_DIST);
    seg.fog = fog;
    seg.clip = maxY;
    const camZ = state.position - (looped ? track.length : 0);
    project(seg.p1, player.offset * ROAD_W - x, playerY + CAM_H, camZ);
    project(seg.p2, player.offset * ROAD_W - x - dx, playerY + CAM_H, camZ);
    x += dx;
    dx += seg.curve;

    if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) {
      continue;
    }
    drawSegment(ctx, seg);
    drawn.push(seg);
    maxY = seg.p1.screen.y;
  }

  // Sprites, crates, hazards and rival karts, far to near.
  for (let n = drawn.length - 1; n >= 0; n--) {
    const seg = drawn[n];
    for (const sprite of seg.sprites) drawSprite(ctx, state, seg, sprite);
    for (const box of seg.boxes) if (box.taken <= 0) drawItemBox(ctx, state, seg, box);
    drawHazardsOn(ctx, state, seg);
    drawShellsOn(ctx, state, seg);
    for (const car of seg.cars) drawRivalKart(ctx, state, seg, car);
  }

  drawPlayerKart(ctx, state);
  drawParticles(ctx, state);
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255,240,200,${state.flash * 0.35})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

function drawSegment(ctx, seg) {
  const c = seg.color;
  const r1 = seg.p1.screen.w / 7, r2 = seg.p2.screen.w / 7;
  const l1 = seg.p1.screen.w / 42, l2 = seg.p2.screen.w / 42;
  const y1 = seg.p1.screen.y, y2 = seg.p2.screen.y;
  // Grass / harbour apron, with a paved shortcut apron where one exists.
  ctx.fillStyle = c ? COLORS.grassA : COLORS.grassB;
  ctx.fillRect(0, y2, VIEW_W, y1 - y2);
  if (seg.shortcut) {
    polygon(ctx,
      seg.p1.screen.x + seg.p1.screen.w, y1,
      seg.p1.screen.x + seg.p1.screen.w * 1.85, y1,
      seg.p2.screen.x + seg.p2.screen.w * 1.85, y2,
      seg.p2.screen.x + seg.p2.screen.w, y2, '#8d6e63');
    polygon(ctx,
      seg.p1.screen.x + seg.p1.screen.w * 1.38, y1,
      seg.p1.screen.x + seg.p1.screen.w * 1.46, y1,
      seg.p2.screen.x + seg.p2.screen.w * 1.46, y2,
      seg.p2.screen.x + seg.p2.screen.w * 1.38, y2, '#ffd166');
  }
  polygon(ctx, seg.p1.screen.x - seg.p1.screen.w - r1, y1, seg.p1.screen.x - seg.p1.screen.w, y1,
    seg.p2.screen.x - seg.p2.screen.w, y2, seg.p2.screen.x - seg.p2.screen.w - r2, y2,
    c ? COLORS.rumbleA : COLORS.rumbleB);
  polygon(ctx, seg.p1.screen.x + seg.p1.screen.w + r1, y1, seg.p1.screen.x + seg.p1.screen.w, y1,
    seg.p2.screen.x + seg.p2.screen.w, y2, seg.p2.screen.x + seg.p2.screen.w + r2, y2,
    c ? COLORS.rumbleA : COLORS.rumbleB);
  polygon(ctx, seg.p1.screen.x - seg.p1.screen.w, y1, seg.p1.screen.x + seg.p1.screen.w, y1,
    seg.p2.screen.x + seg.p2.screen.w, y2, seg.p2.screen.x - seg.p2.screen.w, y2,
    seg.isStartLine ? '#f8f4e3' : (c ? COLORS.roadA : COLORS.roadB));
  if (seg.isStartLine) drawCheckerBand(ctx, seg);
  if (c === 0 && !seg.isStartLine) {
    for (const laneX of [-0.5, 0, 0.5]) {
      polygon(ctx,
        seg.p1.screen.x + seg.p1.screen.w * laneX - l1, y1,
        seg.p1.screen.x + seg.p1.screen.w * laneX + l1, y1,
        seg.p2.screen.x + seg.p2.screen.w * laneX + l2, y2,
        seg.p2.screen.x + seg.p2.screen.w * laneX - l2, y2, COLORS.lane);
    }
  }
  if (seg.boostPad) {
    const pad = (p, y, w) => [p.screen.x - w * 0.8, y, p.screen.x + w * 0.8, y];
    const [ax, ay, bx] = pad(seg.p1, y1, seg.p1.screen.w);
    const [cx, cy, dx2] = pad(seg.p2, y2, seg.p2.screen.w);
    polygon(ctx, ax, ay, bx, ay, dx2, cy, cx, cy, 'rgba(255,183,3,0.85)');
    ctx.fillStyle = '#023047';
    ctx.font = `bold ${Math.max(8, seg.p1.screen.w * 0.16)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    if (seg.p1.screen.w > 90) ctx.fillText('»»', seg.p1.screen.x, y1 - 4);
  }
  if (seg.fog > 0.02) {
    ctx.fillStyle = COLORS.fog + seg.fog + ')';
    ctx.fillRect(0, y2, VIEW_W, y1 - y2);
  }
}

function drawCheckerBand(ctx, seg) {
  const cells = 10;
  for (let i = 0; i < cells; i++) {
    const t0 = -1 + (i / cells) * 2, t1 = -1 + ((i + 1) / cells) * 2;
    polygon(ctx,
      seg.p1.screen.x + seg.p1.screen.w * t0, seg.p1.screen.y,
      seg.p1.screen.x + seg.p1.screen.w * t1, seg.p1.screen.y,
      seg.p2.screen.x + seg.p2.screen.w * t1, seg.p2.screen.y,
      seg.p2.screen.x + seg.p2.screen.w * t0, seg.p2.screen.y,
      i % 2 ? '#14213d' : '#ffffff');
  }
}

function drawSky(ctx, state, curve) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.62);
  grad.addColorStop(0, COLORS.skyTop);
  grad.addColorStop(0.45, COLORS.skyMid);
  grad.addColorStop(0.82, COLORS.skyLow);
  grad.addColorStop(1, '#ffd6a5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  state.skyOffset = (state.skyOffset + curve * state.player.speed / MAX_SPEED * 0.6) % VIEW_W;
  state.hillOffset = (state.hillOffset + curve * state.player.speed / MAX_SPEED * 1.6) % VIEW_W;
  // Sun with a soft halo.
  const sunX = VIEW_W * 0.72 - state.skyOffset * 0.15;
  const halo = ctx.createRadialGradient(sunX, 150, 10, sunX, 150, 190);
  halo.addColorStop(0, 'rgba(255,209,102,0.95)');
  halo.addColorStop(0.35, 'rgba(255,154,118,0.55)');
  halo.addColorStop(1, 'rgba(255,154,118,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 200, -50, 400, 400);
  ctx.fillStyle = COLORS.sun;
  ctx.beginPath(); ctx.arc(sunX, 150, 46, 0, Math.PI * 2); ctx.fill();
  // Clouds.
  ctx.fillStyle = 'rgba(255,241,230,0.85)';
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 263 - state.skyOffset * (0.4 + i * 0.06)) % (VIEW_W + 320) + VIEW_W + 320) % (VIEW_W + 320) - 160;
    const cy = 52 + (i % 3) * 44;
    cloud(ctx, cx, cy, 34 + (i % 4) * 12);
  }
  // Two mountain ridges + a lighthouse silhouette.
  ridge(ctx, state.hillOffset * 0.5, 330, 90, COLORS.mountainFar, 7);
  ridge(ctx, state.hillOffset, 372, 120, COLORS.mountain, 5);
  const lhX = ((VIEW_W * 0.16 - state.hillOffset * 0.8) % (VIEW_W + 200) + VIEW_W + 200) % (VIEW_W + 200) - 100;
  ctx.fillStyle = '#33254d';
  ctx.fillRect(lhX - 13, 238, 26, 128);
  ctx.fillRect(lhX - 20, 222, 40, 18);
  ctx.fillStyle = '#ffe45e';
  ctx.beginPath(); ctx.arc(lhX, 231, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,228,94,0.20)';
  ctx.beginPath();
  ctx.moveTo(lhX, 231); ctx.lineTo(lhX + 240, 196); ctx.lineTo(lhX + 240, 262);
  ctx.closePath(); ctx.fill();
}

function cloud(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.arc(x + r * 0.9, y + 6, r * 0.75, 0, Math.PI * 2);
  ctx.arc(x - r * 0.9, y + 8, r * 0.65, 0, Math.PI * 2);
  ctx.fill();
}

function ridge(ctx, offset, baseY, height, color, peaks) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  const step = VIEW_W / peaks;
  for (let i = -1; i <= peaks + 1; i++) {
    const x = i * step - (offset % step);
    ctx.lineTo(x + step / 2, baseY - height * (0.55 + 0.45 * Math.sin(i * 2.7)));
    ctx.lineTo(x + step, baseY);
  }
  ctx.lineTo(VIEW_W, VIEW_H); ctx.lineTo(0, VIEW_H);
  ctx.closePath(); ctx.fill();
}

// ---- roadside sprites -----------------------------------------------------

function spriteTransform(seg, offset) {
  const scale = seg.p1.screen.scale;
  return {
    x: seg.p1.screen.x + scale * offset * ROAD_W * VIEW_W / 2,
    y: seg.p1.screen.y,
    scale,
    clip: seg.clip,
  };
}

function drawSprite(ctx, state, seg, sprite) {
  const { x, y, scale, clip } = spriteTransform(seg, sprite.offset);
  const s = scale * VIEW_W / 2; // pixels per world unit-ish
  if (y > clip + 4 || s < 0.004) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, VIEW_W, clip); ctx.clip();
  if (sprite.kind === 'lantern') drawLanternPost(ctx, x, y, s * 620, state.time);
  else if (sprite.kind === 'tree') drawPineTree(ctx, x, y, s * 1500);
  else if (sprite.kind === 'house') drawHarbourHouse(ctx, x, y, s * 1900, seg.index);
  else if (sprite.kind === 'billboard') drawBillboard(ctx, x, y, s * 1300, sprite.seed);
  else if (sprite.kind === 'boat') drawBoat(ctx, x, y, s * 1600);
  else if (sprite.kind === 'gantry') drawStartGantry(ctx, seg);
  else if (sprite.kind === 'itemSign') drawSign(ctx, x, y, s * 900, '?', '#f15bb5');
  else if (sprite.kind === 'shortcutSign') drawSign(ctx, x, y, s * 1000, 'SHORTCUT »', '#ffb703');
  ctx.restore();
}

function drawLanternPost(ctx, x, y, h, time) {
  if (h < 6) return;
  ctx.strokeStyle = '#3d2c4e';
  ctx.lineWidth = Math.max(1, h * 0.035);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
  const glow = 0.75 + Math.sin(time * 3 + x * 0.01) * 0.25;
  const r = h * 0.13;
  const g = ctx.createRadialGradient(x, y - h, 1, x, y - h, r * 3.2);
  g.addColorStop(0, `rgba(255,214,120,${0.85 * glow})`);
  g.addColorStop(1, 'rgba(255,160,80,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y - h, r * 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffcf87';
  ctx.beginPath(); ctx.ellipse(x, y - h, r * 0.72, r, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#b3541e';
  ctx.lineWidth = Math.max(1, h * 0.016);
  ctx.beginPath(); ctx.ellipse(x, y - h, r * 0.72, r, 0, 0, Math.PI * 2); ctx.stroke();
}

function drawPineTree(ctx, x, y, h) {
  if (h < 8) return;
  ctx.fillStyle = '#5b3a29';
  ctx.fillRect(x - h * 0.03, y - h * 0.22, h * 0.06, h * 0.22);
  for (let i = 0; i < 3; i++) {
    const w = h * (0.42 - i * 0.1);
    const ty = y - h * (0.18 + i * 0.26);
    ctx.fillStyle = ['#14532d', '#166534', '#15803d'][i];
    ctx.beginPath();
    ctx.moveTo(x - w / 2, ty); ctx.lineTo(x + w / 2, ty); ctx.lineTo(x, ty - h * 0.34);
    ctx.closePath(); ctx.fill();
  }
}

function drawHarbourHouse(ctx, x, y, h, seed) {
  if (h < 14) return;
  const w = h * 0.95;
  const walls = ['#f4f1de', '#ffe5d9', '#d8f3dc', '#caf0f8'][seed % 4];
  ctx.fillStyle = walls;
  ctx.fillRect(x - w / 2, y - h * 0.55, w, h * 0.55);
  ctx.fillStyle = '#9d0208';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.58, y - h * 0.55); ctx.lineTo(x + w * 0.58, y - h * 0.55);
  ctx.lineTo(x, y - h * 0.92); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd166';
  for (const fx of [-0.28, 0.08]) ctx.fillRect(x + w * fx, y - h * 0.44, w * 0.18, h * 0.2);
  ctx.fillStyle = '#5b3a29';
  ctx.fillRect(x - w * 0.07, y - h * 0.3, w * 0.14, h * 0.3);
}

function drawBillboard(ctx, x, y, h, seed) {
  if (h < 16) return;
  const w = h * 1.5;
  ctx.fillStyle = '#3d2c4e';
  ctx.fillRect(x - h * 0.04, y - h * 0.55, h * 0.08, h * 0.55);
  const boards = [
    ['LANTERN BAY', '#023047', '#ffd166'],
    ['FRESH FISH »', '#9d0208', '#ffffff'],
    ['KART GP', '#5a189a', '#ffffff'],
    ['PIER CAFÉ', '#006d77', '#edf6f9'],
  ];
  const [text, bg, fg] = boards[Math.abs(seed) % boards.length];
  ctx.fillStyle = bg;
  roundRect(ctx, x - w / 2, y - h, w, h * 0.48, h * 0.05); ctx.fill();
  ctx.strokeStyle = fg; ctx.lineWidth = Math.max(1, h * 0.02);
  roundRect(ctx, x - w / 2, y - h, w, h * 0.48, h * 0.05); ctx.stroke();
  ctx.fillStyle = fg;
  ctx.font = `bold ${h * 0.17}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - h * 0.75);
  ctx.textBaseline = 'alphabetic';
}

function drawBoat(ctx, x, y, h) {
  if (h < 14) return;
  ctx.fillStyle = '#023047';
  ctx.beginPath();
  ctx.moveTo(x - h * 0.5, y); ctx.lineTo(x + h * 0.5, y);
  ctx.lineTo(x + h * 0.34, y + h * 0.14); ctx.lineTo(x - h * 0.34, y + h * 0.14);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = Math.max(1, h * 0.03);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h * 0.85); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x, y - h * 0.85); ctx.lineTo(x, y - h * 0.08); ctx.lineTo(x + h * 0.42, y - h * 0.08);
  ctx.closePath(); ctx.fill();
}

function drawSign(ctx, x, y, h, text, color) {
  if (h < 14) return;
  ctx.fillStyle = '#3d2c4e';
  ctx.fillRect(x - h * 0.03, y - h * 0.6, h * 0.06, h * 0.6);
  ctx.fillStyle = color;
  const w = Math.max(h * 0.7, text.length * h * 0.16);
  roundRect(ctx, x - w / 2, y - h, w, h * 0.42, h * 0.06); ctx.fill();
  ctx.fillStyle = '#14213d';
  ctx.font = `bold ${h * 0.2}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - h * 0.78);
  ctx.textBaseline = 'alphabetic';
}

function drawStartGantry(ctx, seg) {
  const scale = seg.p1.screen.scale;
  const roadHalf = seg.p1.screen.w;
  const cx = seg.p1.screen.x;
  const groundY = seg.p1.screen.y;
  const postH = scale * 2600 * VIEW_H / 2;
  if (postH < 30) return;
  ctx.fillStyle = '#14213d';
  ctx.fillRect(cx - roadHalf - postH * 0.06, groundY - postH, postH * 0.07, postH);
  ctx.fillRect(cx + roadHalf - postH * 0.01, groundY - postH, postH * 0.07, postH);
  // Chequered banner with the race name.
  const bannerY = groundY - postH;
  const bannerH = postH * 0.24;
  const x0 = cx - roadHalf - postH * 0.06;
  const x1 = cx + roadHalf + postH * 0.06;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x0, bannerY, x1 - x0, bannerH);
  const cell = bannerH / 2;
  ctx.fillStyle = '#14213d';
  for (let row = 0; row < 2; row++) {
    for (let cx2 = x0 + (row ? cell : 0); cx2 < x1; cx2 += cell * 2) {
      ctx.fillRect(cx2, bannerY + row * cell, Math.min(cell, x1 - cx2), cell);
    }
  }
  ctx.fillStyle = 'rgba(20,33,61,0.92)';
  const labelW = Math.min(x1 - x0, bannerH * 7.5);
  roundRect(ctx, cx - labelW / 2, bannerY + bannerH * 0.14, labelW, bannerH * 0.72, bannerH * 0.16);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold ${bannerH * 0.42}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('LANTERN BAY GP', cx, bannerY + bannerH * 0.52);
  ctx.textBaseline = 'alphabetic';
  // Lantern string under the banner.
  for (let i = 0; i <= 10; i++) {
    const lx = lerp(x0, x1, i / 10);
    const ly = bannerY + bannerH + Math.sin(i / 10 * Math.PI) * bannerH * 0.35 + bannerH * 0.18;
    ctx.fillStyle = ['#ffcf87', '#ff8fab', '#90e0ef'][i % 3];
    ctx.beginPath(); ctx.ellipse(lx, ly, bannerH * 0.09, bannerH * 0.13, 0, 0, Math.PI * 2); ctx.fill();
  }
}

// ---- items, hazards, shells ----------------------------------------------

function drawItemBox(ctx, state, seg, box) {
  const { x, y, scale, clip } = spriteTransform(seg, box.offset);
  const size = scale * 470 * VIEW_W / 2;
  if (size < 5 || y > clip + size) return;
  const bob = Math.sin(state.time * 3.2 + seg.index) * size * 0.1;
  const cy = y - size * 0.75 + bob;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, VIEW_W, clip); ctx.clip();
  const g = ctx.createRadialGradient(x, cy, 1, x, cy, size * 1.15);
  g.addColorStop(0, 'rgba(255,209,102,0.75)');
  g.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, cy, size * 1.15, 0, Math.PI * 2); ctx.fill();
  ctx.translate(x, cy);
  ctx.rotate(Math.sin(state.time * 2 + seg.index) * 0.16);
  const grad = ctx.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2);
  grad.addColorStop(0, '#ffe45e'); grad.addColorStop(0.55, '#ffb703'); grad.addColorStop(1, '#fb8500');
  ctx.fillStyle = grad;
  roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.18); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, size * 0.07);
  roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.18); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${size * 0.72}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, size * 0.04);
  ctx.restore();
}

function onSegment(state, seg, z) {
  const idx = Math.floor((((z % state.track.length) + state.track.length) % state.track.length) / SEG_LEN);
  return idx === seg.index;
}

function drawHazardsOn(ctx, state, seg) {
  for (const hazard of state.hazards) {
    if (!onSegment(state, seg, hazard.z)) continue;
    const { x, y, scale } = spriteTransform(seg, hazard.offset);
    const size = scale * 400 * VIEW_W / 2;
    if (size < 4) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 0, size * 0.5, size * 0.13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffe45e';
    ctx.lineWidth = Math.max(1.5, size * 0.13);
    ctx.lineCap = 'round';
    for (const dir of [-1, -0.4, 0.35, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.08);
      ctx.quadraticCurveTo(dir * size * 0.42, -size * 0.34, dir * size * 0.52, -size * 0.02);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath(); ctx.arc(0, -size * 0.1, size * 0.11, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawShellsOn(ctx, state, seg) {
  for (const shell of state.projectiles) {
    if (!onSegment(state, seg, shell.z)) continue;
    const { x, y, scale } = spriteTransform(seg, shell.offset);
    const size = scale * 360 * VIEW_W / 2;
    if (size < 4) continue;
    const cy = y - size * 0.55;
    const g = ctx.createRadialGradient(x, cy, 1, x, cy, size * 1.3);
    g.addColorStop(0, 'rgba(241,91,181,0.85)');
    g.addColorStop(1, 'rgba(241,91,181,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, cy, size * 1.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f15bb5';
    ctx.beginPath(); ctx.arc(x, cy, size * 0.42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${size * 0.55}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('★', x, cy);
    ctx.textBaseline = 'alphabetic';
  }
}

// ---- karts -----------------------------------------------------------------

export function drawKartShape(ctx, x, y, w, racer, opts = {}) {
  const h = w * 0.62;
  const steer = opts.steer || 0;
  const spin = opts.spinAngle || 0;
  ctx.save();
  ctx.translate(x, y);
  if (spin) ctx.rotate(spin);
  ctx.rotate((opts.tilt || 0) + steer * 0.045);
  // Shadow.
  ctx.fillStyle = 'rgba(10,10,30,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 0, w * 0.52, h * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  // Boost flames.
  if (opts.boosting) {
    for (const fx of [-0.2, 0.2]) {
      const flame = h * (0.55 + Math.random() * 0.4);
      const g = ctx.createLinearGradient(0, -h * 0.12, 0, flame * 0.7);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#ffd166'); g.addColorStop(1, 'rgba(251,133,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(w * fx - w * 0.09, -h * 0.1);
      ctx.lineTo(w * fx + w * 0.09, -h * 0.1);
      ctx.lineTo(w * fx, flame * 0.72);
      ctx.closePath(); ctx.fill();
    }
  }
  // Rear wheels.
  ctx.fillStyle = '#1b1b22';
  for (const side of [-1, 1]) {
    roundRect(ctx, side * w * 0.46 - w * 0.11, -h * 0.42, w * 0.22, h * 0.46, w * 0.06); ctx.fill();
    ctx.fillStyle = '#3a3a46';
    roundRect(ctx, side * w * 0.46 - w * 0.07, -h * 0.36, w * 0.14, h * 0.34, w * 0.04); ctx.fill();
    ctx.fillStyle = '#1b1b22';
  }
  // Body: nose cone, side pods, seat back.
  ctx.fillStyle = racer.paint;
  ctx.beginPath();
  ctx.moveTo(-w * 0.34, -h * 0.08);
  ctx.quadraticCurveTo(-w * 0.4, -h * 0.62, -w * 0.16, -h * 0.78);
  ctx.lineTo(w * 0.16, -h * 0.78);
  ctx.quadraticCurveTo(w * 0.4, -h * 0.62, w * 0.34, -h * 0.08);
  ctx.quadraticCurveTo(0, h * 0.06, -w * 0.34, -h * 0.08);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = racer.trim;
  ctx.beginPath();
  ctx.moveTo(-w * 0.13, -h * 0.76); ctx.lineTo(w * 0.13, -h * 0.76);
  ctx.lineTo(w * 0.2, -h * 0.3); ctx.lineTo(-w * 0.2, -h * 0.3);
  ctx.closePath(); ctx.fill();
  // Exhausts.
  ctx.fillStyle = '#6c757d';
  for (const fx of [-0.2, 0.2]) {
    ctx.beginPath(); ctx.ellipse(w * fx, -h * 0.12, w * 0.055, h * 0.07, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Rear wing on struts.
  ctx.fillStyle = '#14213d';
  ctx.fillRect(-w * 0.3, -h * 0.98, w * 0.07, h * 0.3);
  ctx.fillRect(w * 0.23, -h * 0.98, w * 0.07, h * 0.3);
  ctx.fillStyle = racer.paint;
  roundRect(ctx, -w * 0.44, -h * 1.1, w * 0.88, h * 0.15, h * 0.05); ctx.fill();
  ctx.fillStyle = racer.trim;
  ctx.fillRect(-w * 0.44, -h * 1.1, w * 0.88, h * 0.045);
  // Driver: suit shoulders, arms to the wheel, helmet with visor stripe.
  ctx.fillStyle = racer.trim;
  ctx.beginPath(); ctx.ellipse(0, -h * 0.78, w * 0.21, h * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = racer.trim;
  ctx.lineWidth = w * 0.075; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.17, -h * 0.8);
    ctx.lineTo(side * w * 0.13 + steer * w * 0.05, -h * 0.62);
    ctx.stroke();
  }
  const helmetR = w * 0.185;
  const hy = -h * 1.06;
  ctx.fillStyle = racer.helmet;
  ctx.beginPath(); ctx.arc(steer * w * 0.03, hy, helmetR, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = racer.paint;
  ctx.beginPath(); ctx.arc(steer * w * 0.03, hy, helmetR, Math.PI * 1.08, Math.PI * 1.92); ctx.fill();
  ctx.fillStyle = 'rgba(20,33,61,0.85)';
  roundRect(ctx, steer * w * 0.03 - helmetR * 0.78, hy - helmetR * 0.22, helmetR * 1.56, helmetR * 0.4, helmetR * 0.18);
  ctx.fill();
  // Shield bubble.
  if (racer.shield) {
    ctx.strokeStyle = 'rgba(76,201,240,0.9)';
    ctx.lineWidth = Math.max(1.5, w * 0.02);
    ctx.fillStyle = 'rgba(76,201,240,0.14)';
    ctx.beginPath(); ctx.ellipse(0, -h * 0.62, w * 0.62, h * 0.78, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawRivalKart(ctx, state, seg, car) {
  if (car.z < state.player.z - SEG_LEN * 1.1) return; // behind the camera kart
  const pct = ((car.z % SEG_LEN) + SEG_LEN) % SEG_LEN / SEG_LEN;
  const scale = lerp(seg.p1.screen.scale, seg.p2.screen.scale, pct);
  const x = lerp(seg.p1.screen.x, seg.p2.screen.x, pct)
    + scale * car.offset * ROAD_W * VIEW_W / 2;
  const y = lerp(seg.p1.screen.y, seg.p2.screen.y, pct);
  const w = scale * 640 * VIEW_W / 2;
  if (w < 6 || y > seg.clip + w * 0.3) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, VIEW_W, seg.clip); ctx.clip();
  drawKartShape(ctx, x, y, w, car, {
    steer: car.steerVis,
    boosting: car.boostTimer > 0,
    spinAngle: car.spinTimer > 0 ? (1.15 - car.spinTimer) * Math.PI * 2 : 0,
  });
  // Name plate so rivals read as racers, not traffic.
  if (w > 46) {
    ctx.font = `bold ${Math.min(19, w * 0.13)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    const label = `${car.position} ${car.name}`;
    const tw = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(20,33,61,0.72)';
    roundRect(ctx, x - tw / 2, y - w * 0.92 - 24, tw, 22, 11); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x, y - w * 0.92 - 8);
  }
  ctx.restore();
}

function drawPlayerKart(ctx, state) {
  const p = state.player;
  const speedPct = p.speed / MAX_SPEED;
  const bounce = Math.sin(state.time * 26) * 2.2 * speedPct
    + (Math.abs(p.offset) > 1 ? Math.sin(state.time * 47) * 3.4 * speedPct : 0);
  const x = VIEW_W / 2 + p.steerVis * 26;
  const y = VIEW_H - 26 + bounce;
  const w = 330;
  drawKartShape(ctx, x, y, w, p, {
    steer: p.steerVis,
    tilt: p.drifting !== 0 ? p.drifting * 0.13 : 0,
    boosting: p.boostTimer > 0,
    spinAngle: p.spinTimer > 0 ? (1.15 - p.spinTimer) * Math.PI * 2 : 0,
  });
  if (p.drifting !== 0) {
    ctx.fillStyle = p.driftCharge > 0.9 ? '#4cc9f0' : '#ffd166';
    for (let i = 0; i < 7; i++) {
      const sx = x + (Math.random() - 0.5) * w * 0.95;
      const sy = y - Math.random() * 14;
      ctx.beginPath(); ctx.arc(sx, sy, 2.5 + Math.random() * 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawParticles(ctx, state) {
  for (const pt of state.particles) {
    ctx.globalAlpha = clamp(pt.life, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}
