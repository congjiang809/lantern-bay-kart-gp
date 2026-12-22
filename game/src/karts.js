// Racers: grid placement, player driving feel (drift, boost, spin), AI drivers
// with racing lines and rubber-banding, and live race positions.

import {
  ROSTER, MAX_SPEED, ACCEL, BRAKE, DECEL, OFFROAD_DECEL, OFFROAD_LIMIT,
  CENTRIFUGAL, SEG_LEN, TOTAL_LAPS, clamp, overlap, rollItem,
} from './config.js';

export function createRacers(track) {
  return ROSTER.map((info, i) => {
    const slot = i; // grid slot: 0 = pole position
    return {
      ...info,
      id: i,
      isPlayer: info.name === 'YOU',
      // Grid: two columns behind the start line, player starts 6th.
      z: 2 * SEG_LEN - slot * SEG_LEN * 2.4,
      offset: slot % 2 === 0 ? -0.45 : 0.45,
      speed: 0,
      lap: 1,
      position: slot + 1,
      item: null,
      boostTimer: 0,
      spinTimer: 0,
      shield: false,
      driftCharge: 0,
      drifting: 0,
      steerVis: 0,
      finished: false,
      finishTime: null,
      bestLap: null,
      lapStart: 0,
      lanePhase: Math.random() * Math.PI * 2,
      itemCooldown: 2 + Math.random() * 4,
      wobble: Math.random() * 10,
    };
  });
}

export function raceProgress(racer) { return racer.z; }

export function updatePositions(racers) {
  const sorted = [...racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.z - a.z;
  });
  sorted.forEach((r, i) => { r.position = i + 1; });
  return sorted;
}

export function checkLapAndFinish(racer, track, raceTime, events) {
  const lapFloat = racer.z / track.length;
  const newLap = clamp(Math.floor(lapFloat) + 1, 1, TOTAL_LAPS + 1);
  if (newLap > racer.lap && !racer.finished) {
    const lapTime = raceTime - racer.lapStart;
    if (racer.lap >= 1 && lapTime > 5) {
      racer.bestLap = racer.bestLap == null ? lapTime : Math.min(racer.bestLap, lapTime);
    }
    racer.lapStart = raceTime;
    racer.lap = newLap;
    if (newLap > TOTAL_LAPS) {
      racer.finished = true;
      racer.finishTime = raceTime;
      events.push({ type: 'finish', racer });
    } else {
      events.push({ type: 'lap', racer, lap: newLap });
    }
  }
}

export function spinOut(racer, events, cause) {
  if (racer.shield) {
    racer.shield = false;
    events.push({ type: 'shieldPop', racer, cause });
    return false;
  }
  if (racer.spinTimer > 0) return false;
  racer.spinTimer = 1.15;
  racer.boostTimer = 0;
  events.push({ type: 'spin', racer, cause });
  return true;
}

// ---- player driving -------------------------------------------------------

export function updatePlayer(state, dt, input, events) {
  const p = state.player;
  const seg = state.track.findSegment(p.z + 0); // segment under the kart
  const speedPct = p.speed / MAX_SPEED;
  const dx = dt * 2.1 * speedPct;

  if (p.spinTimer > 0) {
    p.spinTimer -= dt;
    p.speed = Math.max(0, p.speed + BRAKE * 0.55 * dt);
  } else if (state.phase === 'race') {
    const steer = input.steer; // -1..1 keyboard + mouse blended by main.js
    p.steerVis += (steer - p.steerVis) * Math.min(1, dt * 10);
    const wantDrift = input.drift && Math.abs(steer) > 0.25 && speedPct > 0.45;
    if (wantDrift) {
      if (p.drifting === 0) p.drifting = Math.sign(steer);
      p.driftCharge = Math.min(1.6, p.driftCharge + dt);
      p.offset += dx * steer * 1.55;
    } else {
      if (p.drifting !== 0 && p.driftCharge > 0.45) {
        p.boostTimer = Math.max(p.boostTimer, 0.55 + p.driftCharge * 0.55);
        events.push({ type: 'driftBoost', racer: p });
      }
      p.drifting = 0;
      p.driftCharge = 0;
      p.offset += dx * steer;
    }
    // Centrifugal push throws the kart wide in fast corners.
    p.offset -= dx * speedPct * seg.curve * CENTRIFUGAL;

    const boosting = p.boostTimer > 0;
    const topSpeed = boosting ? MAX_SPEED * 1.38 : MAX_SPEED;
    if (input.accelerate || boosting) p.speed += ACCEL * (boosting ? 1.7 : 1) * dt;
    else if (input.brake) p.speed += BRAKE * dt;
    else p.speed += DECEL * dt;
    if (boosting) p.boostTimer -= dt;
    p.speed = clamp(p.speed, 0, topSpeed);
    if (!boosting && p.speed > MAX_SPEED) p.speed = Math.max(MAX_SPEED, p.speed - ACCEL * dt);

    const onShortcut = seg.shortcut && p.offset > 0.95 && p.offset < 1.85;
    const offroad = Math.abs(p.offset) > 1 && !onShortcut;
    if (offroad && p.speed > OFFROAD_LIMIT) {
      p.speed += OFFROAD_DECEL * dt;
      if (Math.random() < dt * 22) events.push({ type: 'dust', racer: p });
    }
    if (seg.boostPad && Math.abs(p.offset) < 0.85 && p.boostTimer < 0.35) {
      p.boostTimer = 0.8;
      events.push({ type: 'padBoost', racer: p });
    }
    if (onShortcut && !state.shortcutSeen) {
      state.shortcutSeen = true;
      events.push({ type: 'shortcut', racer: p });
    }
  }
  p.offset = clamp(p.offset, -2.3, 2.3);
  p.z += p.speed * dt;
  collideWithRacers(state, p, dt, events);
}

function collideWithRacers(state, p, dt, events) {
  for (const other of state.racers) {
    if (other === p) continue;
    const dz = other.z - p.z;
    if (Math.abs(dz) < SEG_LEN * 0.9 && overlap(p.offset, 0.55, other.offset, 0.55, 0.9)) {
      if (dz > 0 && p.speed > other.speed) {
        p.speed = other.speed * 0.96;
        p.offset += (p.offset < other.offset ? -1 : 1) * dt * 1.4;
        events.push({ type: 'bump', racer: p, other });
      } else if (dz < 0 && other.speed > p.speed) {
        other.speed = p.speed * 0.98;
        other.offset += (other.offset < p.offset ? -1 : 1) * dt * 1.2;
      }
    }
  }
}

// ---- AI drivers -----------------------------------------------------------

export function updateAI(state, dt, events) {
  const p = state.player;
  for (const ai of state.racers) {
    if (ai.isPlayer) continue;
    const seg = state.track.findSegment(ai.z);
    if (ai.spinTimer > 0) {
      ai.spinTimer -= dt;
      ai.speed = Math.max(0, ai.speed + BRAKE * 0.55 * dt);
    } else if (state.phase === 'race') {
      // Rubber-banding keeps the pack honest but beatable.
      const gap = (ai.z - p.z) / SEG_LEN;
      const rubber = clamp(1 - gap * 0.0022, 0.90, 1.06);
      const cornerSlow = 1 - Math.min(0.38, Math.abs(seg.curve) * 0.055 * (1.15 - ai.skill));
      const target = MAX_SPEED * (0.812 + ai.skill * 0.115) * rubber * cornerSlow
        * (ai.boostTimer > 0 ? 1.34 : 1) * (ai.finished ? 0.45 : 1);
      const rate = ai.speed < target ? ACCEL * (0.75 + ai.skill * 0.4) : BRAKE * 0.7;
      ai.speed = clamp(ai.speed + rate * dt, 0, MAX_SPEED * 1.4);
      if (ai.boostTimer > 0) ai.boostTimer -= dt;
      // Racing line: drift toward the inside of the coming curve, plus personality.
      const ahead = state.track.findSegment(ai.z + SEG_LEN * 14);
      const lineTarget = clamp(-ahead.curve * 0.16, -0.72, 0.72)
        + Math.sin(state.raceTime * 0.35 + ai.lanePhase) * 0.18 * ai.temper;
      ai.offset += clamp(lineTarget - ai.offset, -dt * 0.55, dt * 0.55);
      ai.steerVis = clamp((lineTarget - ai.offset) * 2, -1, 1);
      ai.itemCooldown -= dt;
      if (ai.item && ai.itemCooldown <= 0) {
        events.push({ type: 'aiUseItem', racer: ai });
        ai.itemCooldown = 4 + Math.random() * 6;
      }
    }
    ai.z += ai.speed * dt;
  }
}

// Item boxes are shared: whoever reaches one first (and holds nothing) takes it.
export function collectItemBoxes(state, events) {
  for (const racer of state.racers) {
    if (racer.item || racer.finished) continue;
    const seg = state.track.findSegment(racer.z);
    for (const box of seg.boxes) {
      if (box.taken > 0) continue;
      if (overlap(racer.offset, 0.6, box.offset, 0.5, 1)) {
        box.taken = 9; // seconds until the crate respawns
        racer.item = rollItem(racer.position, Math.random);
        if (racer.isPlayer) events.push({ type: 'pickup', racer, item: racer.item });
        break;
      }
    }
  }
  for (const seg of state.track.segments) {
    for (const box of seg.boxes) if (box.taken > 0) box.taken -= state.lastDt;
  }
}
