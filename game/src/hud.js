// Heads-up display: lap counter, position, item slot, race tower, minimap,
// speedometer, centre banners (countdown / final lap / finish) and results.

import { VIEW_W, VIEW_H, TOTAL_LAPS, ITEMS, clamp, fmtTime, ordinal } from './config.js';
import { MINIMAP } from './track.js';
import { roundRect } from './render.js';

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(13,20,43,${alpha})`;
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.55)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, h, 14); ctx.stroke();
}

export function drawHud(ctx, state) {
  const p = state.player;
  drawLapPanel(ctx, state);
  drawPositionPanel(ctx, state);
  drawItemSlot(ctx, state);
  drawTower(ctx, state);
  drawMinimap(ctx, state);
  drawSpeed(ctx, state);
  if (state.banner && state.banner.until > state.time) drawBanner(ctx, state.banner.text, state.banner.sub);
  if (state.phase === 'countdown') drawCountdown(ctx, state);
  if (state.phase === 'finished') drawResults(ctx, state);
  if (state.phase === 'paused') drawBanner(ctx, 'PAUSED', 'Press P or click Resume');
}

function drawLapPanel(ctx, state) {
  const p = state.player;
  panel(ctx, 22, 20, 238, 92);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('LAP', 40, 50);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText(`${clamp(p.lap, 1, TOTAL_LAPS)}/${TOTAL_LAPS}`, 92, 62);
  ctx.font = '600 19px ui-monospace, monospace';
  ctx.fillStyle = '#caf0f8';
  ctx.fillText(fmtTime(state.raceTime), 40, 94);
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillStyle = '#adb5bd';
  ctx.fillText(`best ${fmtTime(p.bestLap)}`, 140, 94);
}

function drawPositionPanel(ctx, state) {
  const p = state.player;
  panel(ctx, VIEW_W - 196, 20, 174, 92);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('POSITION', VIEW_W - 109, 48);
  ctx.fillStyle = p.position === 1 ? '#ffe45e' : '#ffffff';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText(ordinal(p.position), VIEW_W - 109, 102);
}

function drawItemSlot(ctx, state) {
  const p = state.player;
  const x = VIEW_W / 2 - 86, y = 18, w = 172, h = 78;
  panel(ctx, x, y, w, h, p.item ? 0.78 : 0.45);
  ctx.textAlign = 'center';
  if (p.item) {
    const item = ITEMS[p.item];
    const pulse = 1 + Math.sin(state.time * 6) * 0.05;
    ctx.save();
    ctx.translate(VIEW_W / 2 - 48, y + h / 2);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = item.color;
    roundRect(ctx, -24, -24, 48, 48, 12); ctx.fill();
    ctx.fillStyle = '#14213d';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.icon, 0, 2);
    ctx.restore();
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'left';
    wrapLabel(ctx, item.label, VIEW_W / 2 - 12, y + 34);
    ctx.fillStyle = '#ffd166';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText('SPACE / click', VIEW_W / 2 - 12, y + 62);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('NO ITEM', VIEW_W / 2, y + 36);
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,209,102,0.8)';
    ctx.fillText('drive through a ? crate', VIEW_W / 2, y + 60);
  }
  if (p.shield) {
    ctx.fillStyle = '#4cc9f0';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('◎ SHIELD UP', VIEW_W / 2, y + h + 22);
  }
}

function wrapLabel(ctx, label, x, y) {
  const words = label.split(' ');
  if (words.length > 1 && ctx.measureText(label).width > 92) {
    ctx.fillText(words[0], x, y - 4);
    ctx.fillText(words.slice(1).join(' '), x, y + 16);
  } else {
    ctx.fillText(label, x, y + 6);
  }
}

function drawTower(ctx, state) {
  const x = 22, y = 128, w = 168, rowH = 27;
  panel(ctx, x, y, w, rowH * state.racers.length + 16, 0.5);
  ctx.textAlign = 'left';
  state.standings.forEach((racer, i) => {
    const ry = y + 10 + i * rowH;
    if (racer.isPlayer) {
      ctx.fillStyle = 'rgba(255,183,3,0.28)';
      roundRect(ctx, x + 6, ry, w - 12, rowH - 3, 8); ctx.fill();
    }
    ctx.fillStyle = racer.paint;
    ctx.beginPath(); ctx.arc(x + 24, ry + rowH / 2 - 1, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `${racer.isPlayer ? '900' : '600'} 16px system-ui, sans-serif`;
    ctx.fillText(`${i + 1}. ${racer.name}`, x + 42, ry + rowH / 2 + 4);
    if (racer.finished) {
      ctx.fillStyle = '#ffe45e';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('FIN', x + w - 12, ry + rowH / 2 + 4);
      ctx.textAlign = 'left';
    }
  });
}

function drawMinimap(ctx, state) {
  const x = 30, y = VIEW_H - 196, w = 168, h = 168;
  panel(ctx, x - 8, y - 8, w + 16, h + 16, 0.5);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  MINIMAP.forEach(([fx, fy], i) => {
    const px = x + fx * w, py = y + fy * h;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = 'rgba(20,33,61,0.9)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // Start/finish tick.
  const [sx, sy] = MINIMAP[0];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + sx * w - 7, y + sy * h - 2, 14, 4);
  for (const racer of state.racers) {
    const frac = ((racer.z % state.track.length) + state.track.length) % state.track.length / state.track.length;
    const [fx, fy] = MINIMAP[Math.floor(frac * MINIMAP.length) % MINIMAP.length];
    ctx.fillStyle = racer.paint;
    ctx.strokeStyle = racer.isPlayer ? '#ffffff' : 'rgba(20,33,61,0.8)';
    ctx.lineWidth = racer.isPlayer ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.arc(x + fx * w, y + fy * h, racer.isPlayer ? 7 : 5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LANTERN BAY', x, y - 16);
}

function drawSpeed(ctx, state) {
  const p = state.player;
  const kmh = Math.round(p.speed / 200 * 3.6 * 0.86);
  const x = VIEW_W - 228, y = VIEW_H - 118;
  panel(ctx, x, y, 206, 96);
  ctx.textAlign = 'right';
  ctx.fillStyle = p.boostTimer > 0 ? '#ffe45e' : '#ffffff';
  ctx.font = '900 50px system-ui, sans-serif';
  ctx.fillText(String(kmh), x + 140, y + 58);
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('km/h', x + 192, y + 58);
  // Drift charge meter.
  ctx.textAlign = 'left';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillStyle = '#adb5bd';
  ctx.fillText(p.drifting !== 0 ? 'DRIFT!' : 'DRIFT (SHIFT)', x + 16, y + 82);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, x + 96, y + 70, 92, 12, 6); ctx.fill();
  if (p.driftCharge > 0) {
    ctx.fillStyle = p.driftCharge > 0.9 ? '#4cc9f0' : '#ffd166';
    roundRect(ctx, x + 96, y + 70, 92 * clamp(p.driftCharge / 1.2, 0, 1), 12, 6); ctx.fill();
  }
}

function drawBanner(ctx, text, sub) {
  ctx.textAlign = 'center';
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffe45e';
  ctx.font = '900 76px system-ui, sans-serif';
  ctx.fillText(text, VIEW_W / 2, 238);
  if (sub) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText(sub, VIEW_W / 2, 282);
  }
  ctx.restore();
}

function drawCountdown(ctx, state) {
  const remain = state.countdown;
  const n = Math.ceil(remain);
  ctx.textAlign = 'center';
  // Start lights.
  const cx = VIEW_W / 2, cy = 196;
  panel(ctx, cx - 118, cy - 44, 236, 76, 0.78);
  for (let i = 0; i < 3; i++) {
    const lit = remain <= 3 - i;
    ctx.fillStyle = lit ? '#e63946' : 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.arc(cx - 62 + i * 62, cy - 6, 24, 0, Math.PI * 2); ctx.fill();
    if (lit) {
      ctx.fillStyle = 'rgba(230,57,70,0.35)';
      ctx.beginPath(); ctx.arc(cx - 62 + i * 62, cy - 6, 36, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 20;
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 110px system-ui, sans-serif';
  ctx.fillText(n > 0 ? String(n) : 'GO!', cx, 392);
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('Hold W / ↑ to launch — Shift to drift, Space for items', cx, 436);
  ctx.restore();
}

function drawResults(ctx, state) {
  const p = state.player;
  ctx.fillStyle = 'rgba(10,14,34,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 560, h = 520, x = VIEW_W / 2 - w / 2, y = 92;
  panel(ctx, x, y, w, h, 0.9);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe45e';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.fillText(p.position === 1 ? '🏆 YOU WIN!' : `FINISHED ${ordinal(p.position).toUpperCase()}`, VIEW_W / 2, y + 74);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText(`Lantern Bay GP · ${TOTAL_LAPS} laps · your time ${fmtTime(p.finishTime)} · best lap ${fmtTime(p.bestLap)}`, VIEW_W / 2, y + 110);
  state.standings.forEach((racer, i) => {
    const ry = y + 138 + i * 40;
    if (racer.isPlayer) {
      ctx.fillStyle = 'rgba(255,183,3,0.3)';
      roundRect(ctx, x + 28, ry - 27, w - 56, 36, 10); ctx.fill();
    }
    ctx.fillStyle = racer.paint;
    ctx.beginPath(); ctx.arc(x + 66, ry - 9, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `${racer.isPlayer ? '900' : '600'} 22px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}.  ${racer.name}`, x + 92, ry);
    ctx.textAlign = 'right';
    ctx.font = '600 20px ui-monospace, monospace';
    ctx.fillStyle = '#caf0f8';
    ctx.fillText(racer.finished ? fmtTime(racer.finishTime) : 'racing…', x + w - 44, ry);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#ffd166';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('Press R or click Race Again', VIEW_W / 2, y + h - 26);
}
