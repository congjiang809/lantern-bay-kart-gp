// Items in flight: comet shells that hunt the kart ahead, peel traps left on
// the racing line, and the moment a racer fires whatever they are holding.

import { SEG_LEN, MAX_SPEED, overlap } from './config.js';
import { spinOut } from './karts.js';

export function useItem(state, racer, events) {
  if (!racer.item || racer.spinTimer > 0 || state.phase !== 'race') return;
  const item = racer.item;
  racer.item = null;
  if (item === 'boost') {
    racer.boostTimer = Math.max(racer.boostTimer, 1.5);
    events.push({ type: 'boost', racer });
  } else if (item === 'shield') {
    racer.shield = true;
    events.push({ type: 'shieldUp', racer });
  } else if (item === 'peel') {
    state.hazards.push({
      z: racer.z - SEG_LEN * 1.2,
      offset: racer.offset,
      owner: racer,
      age: 0,
      life: 26,
    });
    events.push({ type: 'peelDrop', racer });
  } else if (item === 'comet') {
    const ahead = state.racers
      .filter((r) => r !== racer && !r.finished && r.z > racer.z)
      .sort((a, b) => a.z - b.z)[0] || null;
    state.projectiles.push({
      z: racer.z + SEG_LEN,
      offset: racer.offset,
      speed: Math.max(racer.speed, MAX_SPEED * 0.8) + MAX_SPEED * 0.55,
      owner: racer,
      target: ahead,
      age: 0,
    });
    events.push({ type: 'cometFire', racer, target: ahead });
  }
}

export function updateItems(state, dt, events) {
  // Comet shells steer toward their target's lane and spin whoever they meet.
  for (const shell of state.projectiles) {
    shell.age += dt;
    if (shell.target && !shell.target.finished) {
      const want = shell.target.offset;
      shell.offset += Math.max(-dt * 2.4, Math.min(dt * 2.4, want - shell.offset));
      shell.speed = Math.max(shell.speed, shell.target.speed + MAX_SPEED * 0.42);
    }
    shell.z += shell.speed * dt;
    for (const racer of state.racers) {
      if (racer === shell.owner || racer.finished) continue;
      if (Math.abs(racer.z - shell.z) < SEG_LEN * 0.8
        && overlap(shell.offset, 0.4, racer.offset, 0.55, 1)) {
        spinOut(racer, events, 'comet');
        shell.age = 99;
        break;
      }
    }
    if (shell.age > 9) shell.dead = true;
  }
  state.projectiles = state.projectiles.filter((s) => !s.dead && s.age <= 9);

  // Peel traps wait on the road; the owner is immune for the first second.
  for (const hazard of state.hazards) {
    hazard.age += dt;
    for (const racer of state.racers) {
      if (racer.finished) continue;
      if (racer === hazard.owner && hazard.age < 1) continue;
      if (Math.abs(racer.z - hazard.z) < SEG_LEN * 0.7
        && overlap(hazard.offset, 0.42, racer.offset, 0.55, 1)) {
        spinOut(racer, events, 'peel');
        hazard.age = hazard.life + 1;
        break;
      }
    }
  }
  state.hazards = state.hazards.filter((h) => h.age <= h.life);
}
