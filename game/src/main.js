// Lantern Bay Kart GP — race state machine, keyboard + mouse input, event
// feedback (particles, banners, sound) and deterministic screenshot scenes.

import { VIEW_W, VIEW_H, SEG_LEN, PLAYER_Z, TOTAL_LAPS, ITEMS, ordinal, clamp } from './config.js';
import { buildTrack, mulberry32 } from './track.js';
import {
  createRacers, updatePlayer, updateAI, updatePositions,
  collectItemBoxes, checkLapAndFinish,
} from './karts.js';
import { useItem, updateItems } from './items.js';
import { renderScene } from './render.js';
import { drawHud } from './hud.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const sound = new SoundBank();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const state = {
  track: buildTrack(),
  racers: [],
  player: null,
  standings: [],
  hazards: [],
  projectiles: [],
  particles: [],
  phase: 'menu', // menu | countdown | race | paused | finished
  position: 0,
  raceTime: 0,
  time: 0,
  countdown: 0,
  lastCount: 4,
  banner: null,
  flash: 0,
  skyOffset: 0,
  hillOffset: 0,
  shortcutSeen: false,
  lastDt: 0,
  goBannerUntil: 0,
};

const input = {
  keys: new Set(),
  steer: 0,
  accelerate: false,
  brake: false,
  drift: false,
  mouseSteer: 0,
  mouseDown: false,
};

function resetRace() {
  state.racers = createRacers(state.track);
  state.player = state.racers.find((r) => r.isPlayer);
  state.hazards = [];
  state.projectiles = [];
  state.particles = [];
  for (const seg of state.track.segments) {
    seg.cars = [];
    for (const box of seg.boxes) box.taken = 0;
  }
  state.raceTime = 0;
  state.shortcutSeen = false;
  state.banner = null;
  state.standings = updatePositions(state.racers);
  syncCamera();
}

function syncCamera() {
  const len = state.track.length;
  state.position = ((state.player.z - PLAYER_Z) % len + len) % len;
}

function startRace() {
  sound.unlock();
  sound.click();
  resetRace();
  state.phase = 'countdown';
  state.countdown = 3.2;
  state.lastCount = 4;
  document.getElementById('menu').classList.add('hidden');
  document.getElementById('results-bar').classList.add('hidden');
}

function banner(text, sub, seconds = 2.2) {
  state.banner = { text, sub, until: state.time + seconds };
}

function burst(x, y, color, count = 16, speed = 260) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90,
      life: 0.6 + Math.random() * 0.5, size: 2.5 + Math.random() * 4, color,
    });
  }
}

function handleEvents(events) {
  for (const ev of events) {
    const isPlayer = ev.racer && ev.racer.isPlayer;
    switch (ev.type) {
      case 'pickup':
        sound.pickup();
        banner(ITEMS[ev.item].label + '!', ITEMS[ev.item].blurb + '  (Space / click)', 1.6);
        burst(VIEW_W / 2, VIEW_H - 190, '#ffd166', 18);
        break;
      case 'boost': if (isPlayer) { sound.boost(); state.flash = 0.7; } break;
      case 'driftBoost': sound.boost(); burst(VIEW_W / 2, VIEW_H - 60, '#4cc9f0', 20); break;
      case 'padBoost': sound.boost(); break;
      case 'shieldUp': if (isPlayer) sound.shieldPop(); break;
      case 'shieldPop':
        if (isPlayer) { sound.shieldPop(); banner('SHIELD SAVED YOU!', '', 1.4); }
        break;
      case 'spin':
        if (isPlayer) { sound.hit(); banner('SPUN OUT!', ev.cause === 'peel' ? 'That peel was waiting for you.' : 'A comet shell found you.', 1.6); }
        else if (ev.racer.position <= 3) banner(`${ev.racer.name} spun out!`, '', 1.2);
        break;
      case 'bump': sound.bump(); break;
      case 'dust': burst(VIEW_W / 2 + (Math.random() - 0.5) * 260, VIEW_H - 40, '#c9a86a', 2, 120); break;
      case 'shortcut': banner('LANTERN SHORTCUT!', 'Boost pads on the pier apron — nice find.', 2); sound.lap(); break;
      case 'cometFire': if (isPlayer) sound.boost(); break;
      case 'aiUseItem': useItem(state, ev.racer, events); break;
      case 'lap':
        if (isPlayer) {
          sound.lap();
          banner(ev.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${ev.lap}/${TOTAL_LAPS}`,
            `You are ${ordinal(state.player.position)} of ${state.racers.length}`, 2);
        }
        break;
      case 'finish':
        if (isPlayer) {
          sound.finish();
          state.phase = 'finished';
          document.getElementById('results-bar').classList.remove('hidden');
          for (let i = 0; i < 5; i++) {
            burst(200 + i * 220, 180 + (i % 2) * 90, ['#ffd166', '#f15bb5', '#4cc9f0', '#06d6a0', '#ffe45e'][i], 34, 340);
          }
        }
        break;
    }
  }
}

function step(dt) {
  state.time += dt;
  state.lastDt = dt;
  state.flash = Math.max(0, state.flash - dt * 2.4);
  const events = [];

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const n = Math.ceil(state.countdown);
    if (n !== state.lastCount && n >= 0) {
      state.lastCount = n;
      sound.countdown(n === 0);
    }
    if (state.countdown <= 0) {
      state.phase = 'race';
      state.raceTime = 0;
      for (const r of state.racers) r.lapStart = 0;
      banner('GO!', 'First to cross the line after 3 laps wins', 1.4);
    }
  }

  if (state.phase === 'race' || state.phase === 'finished' || state.phase === 'countdown') {
    if (state.phase === 'race') state.raceTime += dt;
    readInput();
    updatePlayer(state, dt, input, events);
    updateAI(state, dt, events);
    updateItems(state, dt, events);
    collectItemBoxes(state, events);
    for (const racer of state.racers) checkLapAndFinish(racer, state.track, state.raceTime, events);
    state.standings = updatePositions(state.racers);
    // Place rival karts into their segments for the renderer.
    for (const seg of state.track.segments) if (seg.cars.length) seg.cars = [];
    for (const racer of state.racers) {
      if (!racer.isPlayer) state.track.findSegment(racer.z).cars.push(racer);
    }
    syncCamera();
  }

  handleEvents(events);
  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 520 * dt;
    pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  sound.setEngine(state.phase === 'race' ? state.player.speed / (SEG_LEN * 62) : 0,
    state.player.boostTimer > 0);
}

function readInput() {
  const k = input.keys;
  const left = k.has('arrowleft') || k.has('a');
  const right = k.has('arrowright') || k.has('d');
  let steer = (right ? 1 : 0) - (left ? 1 : 0);
  if (input.mouseDown) steer = clamp(steer + input.mouseSteer, -1, 1);
  input.steer = steer;
  input.accelerate = k.has('arrowup') || k.has('w') || input.mouseDown && input.mouseAccel;
  input.brake = k.has('arrowdown') || k.has('s');
  input.drift = k.has('shift');
}

// ---- input wiring -----------------------------------------------------------

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  input.keys.add(key === ' ' ? 'space' : key);
  sound.unlock();
  if (key === ' ' && state.phase === 'race') useItem(state, state.player, []);
  if (key === 'p' || key === 'escape') togglePause();
  if (key === 'r' && (state.phase === 'race' || state.phase === 'finished' || state.phase === 'paused')) startRace();
  if (key === 'enter' && state.phase === 'menu') startRace();
  if (key === 'm') { sound.muted = !sound.muted; banner(sound.muted ? 'SOUND OFF' : 'SOUND ON', '', 1); }
});
window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  input.keys.delete(key === ' ' ? 'space' : key);
});

function canvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) / rect.width * VIEW_W,
    y: (e.clientY - rect.top) / rect.height * VIEW_H,
  };
}
canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  const pt = canvasPoint(e);
  // Clicking the item slot fires the item; holding elsewhere steers + accelerates.
  if (state.phase === 'race' && pt.y < 110 && Math.abs(pt.x - VIEW_W / 2) < 100) {
    useItem(state, state.player, []);
    return;
  }
  input.mouseDown = true;
  input.mouseAccel = true;
  input.mouseSteer = clamp((pt.x - VIEW_W / 2) / (VIEW_W * 0.32), -1, 1);
});
canvas.addEventListener('pointermove', (e) => {
  if (!input.mouseDown) return;
  const pt = canvasPoint(e);
  input.mouseSteer = clamp((pt.x - VIEW_W / 2) / (VIEW_W * 0.32), -1, 1);
});
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) {
  canvas.addEventListener(ev, () => { input.mouseDown = false; input.mouseAccel = false; input.mouseSteer = 0; });
}

function togglePause() {
  if (state.phase === 'race') state.phase = 'paused';
  else if (state.phase === 'paused') state.phase = 'race';
  document.getElementById('pause-btn').textContent = state.phase === 'paused' ? '▶ Resume' : '⏸ Pause';
}

document.getElementById('start-btn').addEventListener('click', startRace);
document.getElementById('again-btn').addEventListener('click', startRace);
document.getElementById('pause-btn').addEventListener('click', () => { sound.unlock(); togglePause(); });
document.getElementById('item-btn').addEventListener('click', () => {
  sound.unlock();
  if (state.phase === 'race') useItem(state, state.player, []);
});
document.getElementById('sound-btn').addEventListener('click', (e) => {
  sound.unlock();
  sound.muted = !sound.muted;
  e.target.textContent = sound.muted ? '🔇 Sound' : '🔊 Sound';
});

// ---- deterministic screenshot scenes (real renders of the game itself) -----

function setupShot(name) {
  const rng = mulberry32(7);
  Math.random = rng;
  resetRace();
  document.getElementById('menu').classList.add('hidden');
  const p = state.player;
  const place = (racer, aheadSegs, offset, speedPct = 0.92) => {
    racer.z = p.z + aheadSegs * SEG_LEN;
    racer.offset = offset;
    racer.speed = SEG_LEN * 62 * speedPct;
  };
  if (name === 'grid') {
    state.phase = 'countdown';
    state.countdown = 2.4;
    state.raceTime = 0;
    banner('', '', 0);
  } else if (name === 'cover' || name === 'race') {
    state.phase = 'race';
    p.z = state.track.length * 1.265;          // lap 2, item row ahead
    p.offset = -0.25; p.speed = SEG_LEN * 62 * 0.98; p.boostTimer = 1.2;
    p.item = 'comet'; p.lap = 2; p.bestLap = 48.6;
    state.raceTime = 74.3;
    const others = state.racers.filter((r) => !r.isPlayer);
    place(others[0], 26, -0.5); place(others[1], 17, 0.45);
    place(others[2], 9, -0.15); place(others[3], -7, 0.5);
    place(others[4], -14, -0.45); place(others[5], -30, 0.1);
    place(others[6], -22, 0.15);
    banner('LAP 2/3', 'You are 4th of 8 — comet shell ready', 99);
  } else if (name === 'items') {
    state.phase = 'race';
    p.z = state.track.length * 2.482;           // final lap, item row ahead
    p.offset = 0.1; p.speed = SEG_LEN * 62 * 0.9; p.item = 'shield'; p.shield = true;
    p.lap = 3; p.bestLap = 47.9;
    state.raceTime = 121.8;
    const others = state.racers.filter((r) => !r.isPlayer);
    place(others[0], 15, -0.55); place(others[1], 7, 0.5);
    others[1].spinTimer = 0.8;
    place(others[2], -6, -0.4); place(others[3], -13, 0.35);
    place(others[4], 30, 0.05); place(others[5], -20, -0.1);
    place(others[6], 44, -0.3);
    state.hazards.push({ z: p.z + SEG_LEN * 11, offset: 0.35, owner: others[0], age: 3, life: 26 });
    banner('FINAL LAP!', 'Shield up — peel trap ahead', 99);
  } else if (name === 'finish') {
    state.phase = 'finished';
    p.z = state.track.length * 3 + SEG_LEN * 6;
    p.offset = 0; p.speed = SEG_LEN * 62 * 0.7; p.lap = 4;
    p.finished = true; p.finishTime = 146.2; p.bestLap = 47.9;
    state.raceTime = 146.2;
    const others = state.racers.filter((r) => !r.isPlayer);
    others.forEach((r, i) => {
      r.z = p.z - (i + 1) * SEG_LEN * 9;
      r.offset = (i % 2 ? 0.45 : -0.45);
      r.speed = SEG_LEN * 62 * 0.8;
      r.lap = 3;
      if (i < 2) { r.finished = true; r.finishTime = 148.5 + i * 2.3; }
    });
    document.getElementById('results-bar').classList.remove('hidden');
  }
  state.standings = updatePositions(state.racers);
  for (const seg of state.track.segments) seg.cars = [];
  for (const racer of state.racers) {
    if (!racer.isPlayer) state.track.findSegment(racer.z).cars.push(racer);
  }
  syncCamera();
  state.time = 12.5;
  if (state.banner) state.banner.until = state.time + 99;
}

// ---- main loop ---------------------------------------------------------------

resetRace();
if (shot) {
  setupShot(shot);
  renderScene(ctx, state);
  drawHud(ctx, state);
  document.title = `Lantern Bay Kart GP — ${shot}`;
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (state.phase !== 'paused') step(dt);
    renderScene(ctx, state);
    if (state.phase !== 'menu') drawHud(ctx, state);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
