// HUD and screens. The race HUD is deliberately instrument-dense, like a
// cockpit: position and lap top-left, live standings under it, the heat
// gauge + ice integrity + speed + item slot on the right, the BOOST-vs-DRIFT
// decision panel bottom-left with the exact numbers the simulation uses,
// and a minimap bottom-right. Title, countdown, pause and results screens
// share the same dusk-lantern visual language.

import { VIEW_W, VIEW_H, CIRCUITS, ITEMS, LAPS, ICE_BY_LAP, HEAT, BOOST_KMH, DRIFT_GRIP_LOSS, clamp, fmtTime } from './config.js';

const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(8,24,44,${alpha})`;
  ctx.strokeStyle = 'rgba(150,210,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill(); ctx.stroke();
}
function text(ctx, str, x, y, size, color = '#eaf6ff', weight = 700, align = 'left') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function shadowText(ctx, str, x, y, size, color, weight = 800, align = 'center') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(4,14,28,0.75)';
  ctx.fillText(str, x + 3, y + 4);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function drawRaceHud(ctx, state) {
  const { player, karts, raceTime, circuit, message, messageT, coverBanner } = state;
  const ice = ICE_BY_LAP[clamp(player.lap - 1, 0, 2)];

  // --- top-left: position, lap, clock (hidden under the cover banner) ---
  if (!coverBanner) {
  panel(ctx, 18, 16, 252, 118);
  shadowText(ctx, ORD[player.position - 1], 44, 82, 58, player.position <= 3 ? '#ffd23f' : '#ffffff', 900, 'left');
  text(ctx, 'of 8 racers', 46, 108, 16, '#bfe0f2', 600);
  text(ctx, `LAP ${player.lap}/${LAPS}`, 168, 58, 26, '#ffffff', 900);
  text(ctx, fmtTime(raceTime), 168, 88, 21, '#9fdcff', 700);
  const best = player.lapTimes.length ? Math.min(...player.lapTimes) : null;
  text(ctx, best ? `best ${fmtTime(best)}` : 'best --:--.-', 168, 112, 15, '#8fb8d8', 600);

  // --- standings tower ---
  panel(ctx, 18, 146, 252, 196, 0.5);
  text(ctx, 'STANDINGS', 34, 172, 14, '#8fb8d8', 800);
  const sorted = [...karts].sort((a, b) => a.position - b.position);
  sorted.forEach((k, i) => {
    const y = 196 + i * 18.5;
    if (k.isPlayer) { ctx.fillStyle = 'rgba(255,210,63,0.18)'; ctx.beginPath(); ctx.roundRect(26, y - 14, 236, 18, 5); ctx.fill(); }
    ctx.fillStyle = k.def.kart;
    ctx.beginPath(); ctx.roundRect(34, y - 11, 14, 11, 3); ctx.fill();
    text(ctx, `${k.position}. ${k.name}`, 56, y, 15, k.isPlayer ? '#ffd23f' : '#eaf6ff', k.isPlayer ? 900 : 600);
    const gap = k === sorted[0] ? 'LEADER' : `+${Math.max(0, (sorted[0].progress - k.progress) / 38).toFixed(1)}s`;
    text(ctx, k.finished ? 'FINISHED' : gap, 254, y, 13, '#8fb8d8', 600, 'right');
  });
  } else {
    // Cover pose keeps a compact race-state pill: position + lap counter.
    panel(ctx, 18, 168, 252, 52, 0.72);
    shadowText(ctx, `${ORD[player.position - 1]} of 8`, 36, 204, 30, '#ffd23f', 900, 'left');
    text(ctx, `LAP ${player.lap}/${LAPS}`, 168, 204, 24, '#ffffff', 900);
  }

  // --- right instrument cluster: heat, ice, speed, item ---
  panel(ctx, VIEW_W - 292, 16, 274, 252);
  text(ctx, 'ICE UNDER YOU', VIEW_W - 268, 46, 14, '#8fb8d8', 800);
  // Heat gauge: a melting thermometer. Green -> amber -> red, cracks at 80.
  const heat = player.heat;
  const gx = VIEW_W - 268, gy = 58, gw = 226, gh = 30;
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath(); ctx.roundRect(gx, gy, gw, gh, 9); ctx.fill();
  const heatGrad = ctx.createLinearGradient(gx, 0, gx + gw, 0);
  heatGrad.addColorStop(0, '#37d99a'); heatGrad.addColorStop(0.55, '#ffd23f');
  heatGrad.addColorStop(0.8, '#f08c1e'); heatGrad.addColorStop(1, '#e63b2e');
  ctx.fillStyle = heatGrad;
  ctx.beginPath(); ctx.roundRect(gx, gy, gw * clamp(heat / 100, 0, 1), gh, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
  const warnX = gx + gw * HEAT.warnAt / 100;
  ctx.beginPath(); ctx.moveTo(warnX, gy - 4); ctx.lineTo(warnX, gy + gh + 4); ctx.stroke();
  shadowText(ctx, `${Math.round(heat)}°`, gx + gw / 2, gy + 24, 24, '#ffffff', 900);
  text(ctx, heat >= HEAT.warnAt ? '⚠ ICE CRACKING — DRIFT NOW!' :
       heat >= 55 ? 'ice thinning under your engine…' : 'ice holding — for now',
       gx, gy + 52, 14.5, heat >= HEAT.warnAt ? '#ff8a75' : '#bfe0f2', 800);
  // Lake integrity this lap.
  text(ctx, `LAKE ICE ${Math.round(ice * 100)}%`, gx, gy + 82, 16, '#9fdcff', 900);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath(); ctx.roundRect(gx, gy + 90, gw, 12, 6); ctx.fill();
  ctx.fillStyle = ice > 0.8 ? '#5ec8f2' : ice > 0.65 ? '#f2c14e' : '#f27d4e';
  ctx.beginPath(); ctx.roundRect(gx, gy + 90, gw * ice, 12, 6); ctx.fill();
  text(ctx, `grip ${Math.round((state.gripScale) * 100)}% · lap ${player.lap} melt`, gx, gy + 122, 13.5, '#8fb8d8', 600);
  // Speed + item slot.
  shadowText(ctx, `${player.kmh}`, gx + 6, gy + 188, 54, '#ffffff', 900, 'left');
  text(ctx, 'km/h', gx + 104, gy + 188, 17, '#8fb8d8', 700);
  const slotX = gx + 150, slotY = gy + 138;
  ctx.fillStyle = player.item ? 'rgba(255,210,63,0.2)' : 'rgba(255,255,255,0.07)';
  ctx.strokeStyle = player.item ? '#ffd23f' : 'rgba(150,210,255,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(slotX, slotY, 76, 62, 12); ctx.fill(); ctx.stroke();
  if (player.item) {
    text(ctx, ITEMS[player.item].icon, slotX + 38, slotY + 36, 30, '#ffd23f', 900, 'center');
    text(ctx, ITEMS[player.item].name, slotX + 38, slotY + 55, 11.5, '#ffe9b8', 800, 'center');
  } else {
    text(ctx, 'ITEM', slotX + 38, slotY + 28, 13, '#8fb8d8', 800, 'center');
    text(ctx, 'grab a ?', slotX + 38, slotY + 47, 12, '#8fb8d8', 600, 'center');
  }
  if (player.shieldT > 0) text(ctx, '✦ ward up', gx, gy + 212, 14, '#ffb347', 800);
  if (player.drafting) text(ctx, 'DRAFTING +heat', gx + 92, gy + 212, 14, '#ff8a75', 800);

  // --- bottom-left: the decision panel, the game's whole argument ---
  const dx = 18, dy = VIEW_H - 128;
  panel(ctx, dx, dy, 470, 110, 0.66);
  text(ctx, 'THE LAKE IS MELTING — CHOOSE', dx + 18, dy + 28, 14, '#8fb8d8', 900);
  const boostActive = player.boosting;
  const driftActive = player.drifting;
  ctx.fillStyle = boostActive ? 'rgba(230,59,46,0.32)' : 'rgba(255,255,255,0.06)';
  ctx.strokeStyle = boostActive ? '#e63b2e' : 'rgba(150,210,255,0.3)';
  ctx.beginPath(); ctx.roundRect(dx + 16, dy + 40, 214, 54, 10); ctx.fill(); ctx.stroke();
  text(ctx, `BOOST  +${BOOST_KMH} km/h`, dx + 30, dy + 64, 17, '#ffffff', 900);
  text(ctx, `HEAT +${HEAT.boostPerSec}°/s · ice melts`, dx + 30, dy + 85, 13.5, '#ffab9e', 700);
  text(ctx, 'vs', dx + 242, dy + 74, 16, '#8fb8d8', 900, 'center');
  ctx.fillStyle = driftActive ? 'rgba(55,217,154,0.3)' : 'rgba(255,255,255,0.06)';
  ctx.strokeStyle = driftActive ? '#37d99a' : 'rgba(150,210,255,0.3)';
  ctx.beginPath(); ctx.roundRect(dx + 256, dy + 40, 198, 54, 10); ctx.fill(); ctx.stroke();
  text(ctx, `DRIFT  −${HEAT.driftCoolPerSec}°C/s`, dx + 270, dy + 64, 17, '#ffffff', 900);
  text(ctx, `GRIP −${Math.round(DRIFT_GRIP_LOSS * 100)}% · snow cools`, dx + 270, dy + 85, 13.5, '#9df2cd', 700);

  drawMinimap(ctx, state);

  // Centre messages: lap calls, heat warnings, item names.
  if (message && messageT > 0 && !coverBanner) {
    const a = clamp(messageT, 0, 1);
    ctx.globalAlpha = a;
    ctx.font = `900 40px ${FONT}`;
    const w = ctx.measureText(message).width;
    const size = w > 620 ? Math.floor(40 * 620 / w) : 40;
    shadowText(ctx, message, VIEW_W / 2, 118, size, '#ffd23f', 900);
    ctx.globalAlpha = 1;
  }
  if (coverBanner) drawCoverBanner(ctx);
}

export function drawCoverBanner(ctx) {
  // The cover pose: title + tagline huge, scale strip along the bottom —
  // the whole pitch readable in three seconds.
  const grad = ctx.createLinearGradient(0, 0, 0, 196);
  grad.addColorStop(0, 'rgba(6,18,36,0.9)'); grad.addColorStop(1, 'rgba(6,18,36,0)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, 196);
  shadowText(ctx, 'THIN ICE GRAND PRIX', VIEW_W / 2, 68, 58, '#ffffff', 900);
  shadowText(ctx, 'Every lap, the lake melts thinner. Boost and break through — drift to stay cool.',
    VIEW_W / 2, 104, 24, '#ffd23f', 800);
  const strip = '3 CIRCUITS  ·  8 RACERS  ·  6 ITEMS  ·  3 LAPS  ·  ICE 94% → 76% → 58%';
  ctx.fillStyle = 'rgba(8,24,44,0.82)';
  ctx.beginPath(); ctx.roundRect(VIEW_W / 2 - 392, 118, 784, 36, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,63,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, strip, VIEW_W / 2, 142, 18, '#eaf6ff', 900, 'center');
}

function drawMinimap(ctx, state) {
  const { track, karts } = state;
  const w = 210, h = 168, x = VIEW_W - w - 18, y = VIEW_H - h - 18;
  panel(ctx, x, y, w, h, 0.55);
  const b = track.bounds;
  const sx = (w - 30) / (b.maxX - b.minX), sy = (h - 52) / (b.maxY - b.minY);
  const s = Math.min(sx, sy);
  const ox = x + w / 2 - (b.minX + b.maxX) / 2 * s;
  const oy = y + h / 2 + 12 - (b.minY + b.maxY) / 2 * s;
  ctx.beginPath();
  for (let i = 0; i <= track.stations.length; i += 6) {
    const st = track.station(i);
    i === 0 ? ctx.moveTo(ox + st.x * s, oy + st.y * s) : ctx.lineTo(ox + st.x * s, oy + st.y * s);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(190,228,250,0.9)'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = 'rgba(46,125,230,0.85)'; ctx.lineWidth = 2; ctx.stroke();
  for (const k of karts) {
    ctx.fillStyle = k.isPlayer ? '#ffd23f' : k.def.kart;
    ctx.strokeStyle = '#0a1c30'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(ox + k.x * s, oy + k.y * s, k.isPlayer ? 5.5 : 4, 0, 7); ctx.fill(); ctx.stroke();
  }
  text(ctx, state.circuit.name.toUpperCase(), x + w / 2, y + 20, 12.5, '#8fb8d8', 900, 'center');
}

export function drawTitle(ctx, state) {
  const { selected, time, hover } = state;
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, 'rgba(6,18,36,0.82)');
  grad.addColorStop(0.45, 'rgba(6,18,36,0.35)');
  grad.addColorStop(1, 'rgba(6,18,36,0.78)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  shadowText(ctx, 'THIN ICE', VIEW_W / 2, 118, 96, '#ffffff', 900);
  shadowText(ctx, 'GRAND PRIX', VIEW_W / 2, 206, 96, '#ffd23f', 900);
  shadowText(ctx, 'Every lap, the lake melts thinner. Boost and break through — drift to stay cool.',
    VIEW_W / 2, 252, 25, '#eaf6ff', 800);
  // Circuit cards (clickable).
  CIRCUITS.forEach((c, i) => {
    const x = VIEW_W / 2 - 480 + i * 330, y = 292, w = 300, h = 196;
    const active = i === selected, hov = hover === i;
    ctx.fillStyle = active ? 'rgba(20,58,96,0.92)' : 'rgba(8,24,44,0.78)';
    ctx.strokeStyle = active ? '#ffd23f' : hov ? '#9fdcff' : 'rgba(150,210,255,0.4)';
    ctx.lineWidth = active ? 3 : 1.5;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill(); ctx.stroke();
    drawCircuitOutline(ctx, c, x + w / 2, y + 74, 118, 96, active ? '#ffd23f' : '#9fdcff');
    text(ctx, c.name, x + w / 2, y + 152, 24, '#ffffff', 900, 'center');
    wrapText(ctx, c.blurb, x + w / 2, y + 174, w - 36, 14.5, '#bfe0f2');
  });
  // Start button.
  const bx = VIEW_W / 2 - 190, by = 522, bw = 380, bh = 66;
  const pulse = 0.5 + Math.sin(time * 3.2) * 0.5;
  ctx.fillStyle = '#e63b2e';
  ctx.strokeStyle = `rgba(255,210,63,${0.55 + pulse * 0.45})`; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 16); ctx.fill(); ctx.stroke();
  shadowText(ctx, '🏁  START RACE', VIEW_W / 2, by + 44, 30, '#ffffff', 900);
  text(ctx, 'WASD / arrows drive · SPACE drift-cool · E or click use item · mouse-hold steers · P pause · M mute',
    VIEW_W / 2, 632, 17, '#bfe0f2', 700, 'center');
  text(ctx, '3 circuits · 8 racers · 6 items · 3 laps · ice 94% → 76% → 58% · heat 100° = through the ice',
    VIEW_W / 2, 662, 16, '#8fb8d8', 800, 'center');
  state.buttons = [
    ...CIRCUITS.map((c, i) => ({ id: 'circuit' + i, x: VIEW_W / 2 - 480 + i * 330, y: 292, w: 300, h: 196 })),
    { id: 'start', x: bx, y: by, w: bw, h: bh },
  ];
}

function drawCircuitOutline(ctx, circuit, cx, cy, w, h, color) {
  const pts = circuit.points;
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const s = Math.min(w / (maxX - minX), h / (maxY - minY));
  const xy = pts.map(p => [cx + (p[0] - (minX + maxX) / 2) * s, cy + (p[1] - (minY + maxY) / 2) * s]);
  ctx.beginPath();
  xy.forEach((p, i) => {
    const prev = xy[(i - 1 + xy.length) % xy.length];
    const mid = [(prev[0] + p[0]) / 2, (prev[1] + p[1]) / 2];
    if (i === 0) ctx.moveTo(mid[0], mid[1]);
    ctx.quadraticCurveTo(prev[0], prev[1], mid[0], mid[1]);
  });
  ctx.closePath();
  ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(cx + (pts[0][0] - (minX + maxX) / 2) * s, cy + (pts[0][1] - (minY + maxY) / 2) * s, 4, 0, 7); ctx.fill();
}

function wrapText(ctx, str, cx, y, maxW, size, color) {
  ctx.font = `600 ${size}px ${FONT}`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) {
      text(ctx, line.trim(), cx, yy, size, color, 600, 'center');
      line = ''; yy += size + 4;
    }
    line += word + ' ';
  }
  if (line.trim()) text(ctx, line.trim(), cx, yy, size, color, 600, 'center');
}

export function drawCountdown(ctx, n) {
  ctx.fillStyle = 'rgba(6,18,36,0.25)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Start lights.
  for (let i = 0; i < 3; i++) {
    const lit = n > 0 && i < 4 - Math.ceil(n);
    ctx.fillStyle = lit ? '#e63b2e' : n <= 0 ? '#37d99a' : 'rgba(255,255,255,0.18)';
    ctx.strokeStyle = 'rgba(8,24,44,0.8)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(VIEW_W / 2 - 70 + i * 70, 150, 26, 0, 7); ctx.fill(); ctx.stroke();
  }
  shadowText(ctx, n > 0 ? String(Math.ceil(n)) : 'GO!', VIEW_W / 2, 300, 110, n > 0 ? '#ffffff' : '#37d99a', 900);
  if (n > 0) shadowText(ctx, 'Engines warm the ice. Drift to cool it.', VIEW_W / 2, 348, 24, '#ffd23f', 800);
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(6,18,36,0.66)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  shadowText(ctx, 'PAUSED', VIEW_W / 2, 300, 72, '#ffffff', 900);
  text(ctx, 'P / Esc resume · R restart race · Q quit to menu', VIEW_W / 2, 356, 20, '#bfe0f2', 700, 'center');
  text(ctx, 'WASD drive · SPACE drift-cool · E / click item · hold mouse to steer', VIEW_W / 2, 392, 17, '#8fb8d8', 600, 'center');
}

export function drawResults(ctx, state) {
  const { karts, player, circuit } = state;
  ctx.fillStyle = 'rgba(6,18,36,0.62)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const won = player.position === 1;
  shadowText(ctx, won ? '🏆 YOU CROSSED FIRST!' : `FINISHED ${ORD[player.position - 1].toUpperCase()}`,
    VIEW_W / 2, 104, 56, won ? '#ffd23f' : '#ffffff', 900);
  text(ctx, `${circuit.name} · 3 laps · the lake held at ${Math.round(ICE_BY_LAP[2] * 100)}% ice`,
    VIEW_W / 2, 140, 19, '#bfe0f2', 700, 'center');
  panel(ctx, VIEW_W / 2 - 330, 168, 660, 372, 0.85);
  const sorted = [...karts].sort((a, b) => a.position - b.position);
  sorted.forEach((k, i) => {
    const y = 216 + i * 40;
    if (k.isPlayer) { ctx.fillStyle = 'rgba(255,210,63,0.16)'; ctx.beginPath(); ctx.roundRect(VIEW_W / 2 - 312, y - 27, 624, 36, 8); ctx.fill(); }
    text(ctx, ORD[i], VIEW_W / 2 - 286, y, 22, i === 0 ? '#ffd23f' : '#eaf6ff', 900);
    ctx.fillStyle = k.def.kart;
    ctx.beginPath(); ctx.roundRect(VIEW_W / 2 - 216, y - 19, 26, 19, 5); ctx.fill();
    text(ctx, k.name, VIEW_W / 2 - 176, y, 21, k.isPlayer ? '#ffd23f' : '#eaf6ff', k.isPlayer ? 900 : 700);
    const best = k.lapTimes.length ? fmtTime(Math.min(...k.lapTimes)) : '--:--.-';
    text(ctx, `best lap ${best}`, VIEW_W / 2 + 60, y, 17, '#8fb8d8', 600);
    text(ctx, k.finishTime ? fmtTime(k.finishTime) : 'DNF', VIEW_W / 2 + 286, y, 21, '#ffffff', 800, 'right');
  });
  const bx = VIEW_W / 2 - 330, by = 568;
  ctx.fillStyle = '#e63b2e';
  ctx.beginPath(); ctx.roundRect(bx, by, 310, 58, 14); ctx.fill();
  shadowText(ctx, '↻ RACE AGAIN', bx + 155, by + 39, 24, '#ffffff', 900);
  ctx.fillStyle = 'rgba(20,58,96,0.95)';
  ctx.strokeStyle = 'rgba(150,210,255,0.5)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(bx + 350, by, 310, 58, 14); ctx.fill(); ctx.stroke();
  shadowText(ctx, 'CHANGE CIRCUIT', bx + 505, by + 39, 24, '#eaf6ff', 900);
  state.buttons = [
    { id: 'again', x: bx, y: by, w: 310, h: 58 },
    { id: 'menu', x: bx + 350, y: by, w: 310, h: 58 },
  ];
}
