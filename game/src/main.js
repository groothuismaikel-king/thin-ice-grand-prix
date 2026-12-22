// Thin Ice Grand Prix — entry point and race director.
//
// Every lap, the lake melts thinner. Your engine heats the ice under your
// kart: boost and draft and it cracks, drift through snow spray and it
// refreezes. Heat 100° and you break through. Three circuits on frozen
// lakes at dusk, eight racers, six items, three laps at 94% → 76% → 58% ice.
//
// States: title (circuit select) -> countdown (grid) -> race -> results,
// with pause. Screenshot poses (?shot=cover|grid|item|finish) stage real
// race states deterministically for the entry's screenshots.

import { CIRCUITS, RACERS, ITEMS, ICE_BY_LAP, LAPS, mulberry32, clamp } from './config.js';
import { Track } from './track.js';
import { Kart, gripForLap } from './kart.js';
import { ItemSystem } from './items.js';
import { Scenery, Particles, Renderer } from './art.js';
import { drawRaceHud, drawTitle, drawCountdown, drawPause, drawResults } from './hud.js';
import { GameAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 1);

const audio = new GameAudio();
const renderer = new Renderer();

const game = {
  state: 'title',           // title | countdown | race | pause | results
  circuitIndex: 0,
  track: null, scenery: null, items: null, karts: [], player: null,
  particles: new Particles(),
  camera: { x: 0, y: 0, scale: 10.5 },
  time: 0, raceTime: 0, countdownT: 0, lastCount: 4,
  message: '', messageT: 0,
  buttons: [], hover: -1,
  rng: mulberry32(seed * 7919 + 13),
  coverBanner: false,
  finishedAt: null,
};

function loadCircuit(index) {
  game.circuitIndex = index;
  game.circuit = CIRCUITS[index];
  game.track = new Track(game.circuit);
  game.scenery = new Scenery(game.track, seed + index);
  resetRace();
}

function resetRace() {
  game.items = new ItemSystem(game.track);
  game.particles = new Particles();
  // Player starts P5 on the grid: four rivals ahead to hunt, three behind.
  const order = [1, 2, 3, 4, 0, 5, 6, 7];
  game.karts = order.map((racerIdx, slot) => new Kart(RACERS[racerIdx], slot, game.track));
  game.player = game.karts.find(k => k.isPlayer);
  game.raceTime = 0;
  game.finishedAt = null;
  game.message = ''; game.messageT = 0;
  updatePositions();
  snapCamera();
}

function startRace() {
  audio.ensure();
  resetRace();
  game.state = 'countdown';
  game.countdownT = 3.6;
  game.lastCount = 4;
}

function snapCamera() {
  game.camera.x = game.player.x;
  game.camera.y = game.player.y;
  game.camera.scale = 10.5;
}

// ---------- input: keyboard + mouse ----------
const keys = new Set();
const mouse = { x: 640, y: 360, down: false };
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  audio.ensure();
  if (e.code === 'KeyM') audio.muted = !audio.muted;
  if (game.state === 'title' && (e.code === 'Enter' || e.code === 'Space')) startRace();
  else if (game.state === 'race' && (e.code === 'KeyP' || e.code === 'Escape')) game.state = 'pause';
  else if (game.state === 'pause') {
    if (e.code === 'KeyP' || e.code === 'Escape') game.state = 'race';
    if (e.code === 'KeyR') startRace();
    if (e.code === 'KeyQ') { game.state = 'title'; resetRace(); }
  } else if (game.state === 'results' && e.code === 'Enter') startRace();
  if (game.state === 'race' && (e.code === 'KeyE' || e.code === 'KeyF')) usePlayerItem();
});
addEventListener('keyup', (e) => keys.delete(e.code));

function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * 1280, y: (e.clientY - r.top) / r.height * 720 };
}
canvas.addEventListener('pointermove', (e) => {
  const p = canvasPos(e); mouse.x = p.x; mouse.y = p.y;
  game.hover = -1;
  game.buttons.forEach((b, i) => {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) game.hover = i;
  });
});
canvas.addEventListener('pointerdown', (e) => {
  const p = canvasPos(e); mouse.x = p.x; mouse.y = p.y; mouse.down = true;
  audio.ensure();
  for (const b of game.buttons) {
    if (p.x < b.x || p.x > b.x + b.w || p.y < b.y || p.y > b.y + b.h) continue;
    if (b.id.startsWith('circuit')) { loadCircuit(Number(b.id.slice(7))); audio.tone(740, 0.08, 'triangle', 0.1); return; }
    if (b.id === 'start' || b.id === 'again') { startRace(); return; }
    if (b.id === 'menu') { game.state = 'title'; resetRace(); return; }
  }
  if (game.state === 'race') usePlayerItem();
});
addEventListener('pointerup', () => mouse.down = false);

function playerInput() {
  const up = keys.has('KeyW') || keys.has('ArrowUp');
  const down = keys.has('KeyS') || keys.has('ArrowDown');
  let steer = (keys.has('KeyA') || keys.has('ArrowLeft') ? -1 : 0) +
              (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
  // Hold the mouse to steer toward the pointer side; throttle stays on keys,
  // or hold mouse with no keys for a gentle auto-throttle cruise.
  let throttle = up ? 1 : down ? -1 : 0;
  if (mouse.down && steer === 0) {
    steer = clamp((mouse.x - 640) / 260, -1, 1);
    if (throttle === 0) throttle = 0.85;
  }
  return { throttle, steer, drift: keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight') };
}

function usePlayerItem() {
  const id = game.items.use(game.player, onEvent);
  if (id) showMessage(`${ITEMS[id].icon} ${ITEMS[id].name.toUpperCase()}`);
}

function showMessage(str, dur = 2.2) { game.message = str; game.messageT = dur; }

function onEvent(kind, kart, extra) {
  const p = game.player;
  if (kind === 'pickup' && kart.isPlayer) { audio.pickup(); showMessage(`${ITEMS[kart.item].icon} ${ITEMS[kart.item].name} — E to use`, 1.8); }
  if (kind === 'useItem') {
    if (kart.isPlayer) { audio.useItem(); if (extra === 'cocoa' || extra === 'aurora') audio.boost(); }
  }
  if (kind === 'hit') {
    burst(kart.x, kart.y, '#ffffff', 26, 13);
    if (kart.isPlayer) { audio.hit(); showMessage('SPUN OUT!', 1.6); }
  }
  if (kind === 'blocked' && kart.isPlayer) { audio.blocked(); showMessage('✦ WARD BLOCKED IT', 1.6); }
  if (kind === 'heatWarn' && kart.isPlayer) showMessage('⚠ ICE CRACKING — DRIFT!', 1.8);
  if (kind === 'breakthrough') {
    burst(kart.x, kart.y, '#bfe9ff', 60, 17);
    burst(kart.x, kart.y, '#2e6eae', 34, 11);
    if (kart.isPlayer) { audio.breakthrough(); showMessage('💥 THROUGH THE ICE!', 2.4); }
  }
  if (kind === 'lap' && kart.isPlayer) {
    audio.lap();
    if (kart.lap === LAPS) showMessage(`FINAL LAP — ice ${Math.round(ICE_BY_LAP[2] * 100)}%!`, 2.6);
    else showMessage(`LAP ${kart.lap} — ice ${Math.round(ICE_BY_LAP[kart.lap - 1] * 100)}%`, 2.4);
  }
  if (kind === 'finish' && kart.isPlayer) {
    game.finishedAt = game.raceTime;
    audio.finish(kart.position === 1);
    showMessage(kart.position === 1 ? '🏆 YOU CROSSED FIRST!' : 'FINISH!', 3);
  }
}

function burst(x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = game.rng() * Math.PI * 2, v = speed * (0.3 + game.rng());
    game.particles.spawn(x, y, Math.cos(a) * v, Math.sin(a) * v, 0.5 + game.rng() * 0.6, 0.35 + game.rng() * 0.6, color);
  }
}

function updatePositions() {
  const sorted = [...game.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((k, i) => k.position = i + 1);
}

// ---------- simulation ----------
function simulate(dt) {
  game.raceTime += dt;
  const player = game.player;
  const ice = ICE_BY_LAP[clamp(player.lap - 1, 0, 2)];

  // Drafting: close behind a rival = free speed, paid for in heat.
  for (const k of game.karts) {
    k.drafting = false;
    for (const other of game.karts) {
      if (other === k) continue;
      const dx = other.x - k.x, dy = other.y - k.y;
      const ahead = dx * Math.cos(k.angle) + dy * Math.sin(k.angle);
      const side = Math.abs(dx * -Math.sin(k.angle) + dy * Math.cos(k.angle));
      if (ahead > 4 && ahead < 15 && side < 3.4 && k.speed > 22) k.drafting = true;
    }
  }

  for (const kart of game.karts) {
    const gripScale = gripForLap(kart.lap);
    let input;
    if (kart.finished) input = { throttle: 0.35, steer: 0, drift: false };
    else if (kart.isPlayer) input = playerInput();
    else {
      input = kart.aiInput({ track: game.track, dt });
      // Gentle rubber-banding keeps the pack honest but beatable.
      const gap = player.progress - kart.progress;
      kart.aiPace = clamp(1 + gap / 2600, 0.94, 1.045);
      kart.aiItemT -= dt;
      // Rivals respect the ice too: no hot cocoa on a cracking lake.
      const hotItem = kart.item === 'cocoa' || kart.item === 'aurora';
      if (kart.item && kart.aiItemT <= 0 && !(hotItem && kart.heat > 68)) {
        game.items.use(kart, onEvent);
        kart.aiItemT = 5 + game.rng() * 9;
      }
    }
    kart.update(input, {
      track: game.track, dt, raceTime: game.raceTime,
      gripScale, iceIntegrity: ICE_BY_LAP[clamp(kart.lap - 1, 0, 2)],
      aiPace: kart.aiPace || 1, onEvent,
    });
    // Spray and boost particles.
    if (kart.spray > 0.05 && kart.speed > 10) {
      const bx = kart.x - Math.cos(kart.angle) * 3.6, by = kart.y - Math.sin(kart.angle) * 3.6;
      for (let i = 0; i < 2; i++) {
        game.particles.spawn(bx, by,
          -kart.vx * 0.25 + (game.rng() - 0.5) * 9,
          -kart.vy * 0.25 + (game.rng() - 0.5) * 9,
          0.45 + game.rng() * 0.4, 0.4 + game.rng() * 0.75, 'rgba(255,255,255,0.95)');
      }
    }
    if (kart.heat > 80 && game.rng() < 0.5) {
      game.particles.spawn(kart.x, kart.y - 2, (game.rng() - 0.5) * 3, -6 - game.rng() * 4,
        0.7, 0.5, 'rgba(255,220,200,0.8)');   // steam off the melting ice
    }
  }

  // Kart-on-kart: soft shoves, star karts shove harder.
  for (let i = 0; i < game.karts.length; i++) {
    for (let j = i + 1; j < game.karts.length; j++) {
      const a = game.karts[i], b = game.karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 6.4) {
        const push = (6.4 - d) / d * 0.5;
        a.x -= dx * push * 0.5; a.y -= dy * push * 0.5;
        b.x += dx * push * 0.5; b.y += dy * push * 0.5;
        const rel = (b.vx - a.vx) * dx / d + (b.vy - a.vy) * dy / d;
        if (rel < 0) {
          const impulse = -rel * (a.starT > 0 || b.starT > 0 ? 0.85 : 0.45);
          a.vx -= dx / d * impulse; a.vy -= dy / d * impulse;
          b.vx += dx / d * impulse; b.vy += dy / d * impulse;
          if (a.isPlayer || b.isPlayer) audio.noise(0.12, 0.1, 500);
        }
      }
    }
  }

  game.items.update(dt, game.karts, game.rng, onEvent);
  game.particles.update(dt);
  updatePositions();

  // Camera: follow with speed lookahead, ease the zoom out at boost speed.
  const look = clamp(player.speed * 0.42, 0, 20);
  const tx = player.x + Math.cos(player.angle) * look;
  const ty = player.y + Math.sin(player.angle) * look;
  game.camera.x += (tx - game.camera.x) * Math.min(1, dt * 4.2);
  game.camera.y += (ty - game.camera.y) * Math.min(1, dt * 4.2);
  const targetScale = player.boosting ? 9.4 : 10.5;
  game.camera.scale += (targetScale - game.camera.scale) * Math.min(1, dt * 2);

  audio.engine(clamp(player.speed / 59, 0, 1), player.drifting, player.boosting, true);
  if (player.heat > 80 && Math.floor(game.raceTime * 4) !== Math.floor((game.raceTime - dt) * 4)) audio.heatTick();

  // Race ends shortly after the player finishes (or everyone has).
  if (game.finishedAt !== null && game.raceTime - game.finishedAt > 2.6) game.state = 'results';
  if (game.karts.every(k => k.finished)) game.state = 'results';
}

// ---------- screenshot poses: real states, staged deterministically ----------
function stageShot(name) {
  loadCircuit(name === 'item' ? 1 : name === 'finish' ? 2 : 0);
  const track = game.track, player = game.player;
  const place = (kart, f, lat, speed, heat) => {
    const p = track.pointAt(f, lat);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
    kart.vx = Math.cos(p.angle) * speed; kart.vy = Math.sin(p.angle) * speed;
    kart.heat = heat;
    kart.station = track.nearest(kart.x, kart.y, 0, 360).index;
    kart.progress = f * track.length + (kart.lap - 1) * track.length;
  };
  if (name === 'grid') {
    game.state = 'countdown'; game.countdownT = 2.4;
    game.camera.x = player.x + 4; game.camera.y = player.y - 2; game.camera.scale = 8.3;
  } else if (name === 'cover') {
    // Lap 3, heat 91, boosting past two rivals toward the item row: the
    // decision moment, cracks everywhere, banner on.
    game.state = 'race'; game.coverBanner = true;
    game.raceTime = 96.4;
    for (const k of game.karts) { k.lap = 3; k.lapTimes = [41.2, 39.8]; }
    place(player, 0.525, -3, 52, 91);
    player.boostT = 1.6; player.item = 'freeze'; player.drifting = false;
    const rivals = game.karts.filter(k => !k.isPlayer);
    place(rivals[0], 0.545, 4.5, 47, 64);
    place(rivals[1], 0.538, -7.5, 45, 72);
    place(rivals[2], 0.512, 6, 44, 48);
    place(rivals[3], 0.505, -8, 43, 55);
    place(rivals[4], 0.565, -1, 46, 58);
    place(rivals[5], 0.49, 2, 41, 40);
    place(rivals[6], 0.478, -5, 40, 36);
    showMessage('⚠ ICE CRACKING — DRIFT!', 99);
    game.camera.x = player.x + Math.cos(player.angle) * 9;
    game.camera.y = player.y + Math.sin(player.angle) * 9;
    game.camera.scale = 9.6;
    for (let i = 0; i < 90; i++) {
      game.particles.spawn(player.x - Math.cos(player.angle) * (3 + game.rng() * 12) + (game.rng() - 0.5) * 7,
        player.y - Math.sin(player.angle) * (3 + game.rng() * 12) + (game.rng() - 0.5) * 7,
        (game.rng() - 0.5) * 6, (game.rng() - 0.5) * 6, 0.8, 0.45 + game.rng() * 0.7, 'rgba(255,255,255,0.95)');
    }
  } else if (name === 'item') {
    // Just grabbed the aurora star on Inlet Eight, ward up, rivals alongside.
    game.state = 'race'; game.raceTime = 58.2;
    for (const k of game.karts) { k.lap = 2; k.lapTimes = [44.6]; }
    place(player, 0.395, 0, 55, 67);
    player.starT = 2.4; player.boostT = 2.4; player.item = 'snowball';
    const rivals = game.karts.filter(k => !k.isPlayer);
    place(rivals[0], 0.408, -6.5, 46, 59);
    place(rivals[1], 0.402, 7, 45, 81);
    rivals[1].shieldT = 6;
    place(rivals[2], 0.382, -5, 43, 44);
    place(rivals[3], 0.375, 5.5, 42, 51);
    place(rivals[4], 0.42, 1.5, 47, 63);
    place(rivals[5], 0.362, -2, 40, 38);
    place(rivals[6], 0.352, 6, 39, 33);
    showMessage('★ AURORA STAR!', 99);
    game.camera.x = player.x + Math.cos(player.angle) * 8;
    game.camera.y = player.y + Math.sin(player.angle) * 8;
    game.camera.scale = 9.8;
  } else if (name === 'finish') {
    // Crossing first on Waterfall Bay, checkered line under the kart.
    game.state = 'race'; game.raceTime = 128.7;
    for (const k of game.karts) { k.lap = 3; k.lapTimes = [43.1, 41.7]; }
    place(player, 0.998, -2, 50, 84);
    player.boostT = 0.9;
    const rivals = game.karts.filter(k => !k.isPlayer);
    place(rivals[0], 0.978, 5, 46, 77);
    place(rivals[1], 0.966, -6, 45, 69);
    place(rivals[2], 0.952, 2, 43, 58);
    place(rivals[3], 0.94, -7, 42, 62);
    place(rivals[4], 0.928, 6.5, 41, 47);
    place(rivals[5], 0.914, -3, 40, 41);
    place(rivals[6], 0.9, 3, 39, 35);
    showMessage('🏆 YOU CROSSED FIRST!', 99);
    game.camera.x = player.x + Math.cos(player.angle) * 7;
    game.camera.y = player.y + Math.sin(player.angle) * 7;
    game.camera.scale = 9.8;
    const colors = ['#ffd23f', '#e63b2e', '#37d99a', '#5ec8f2', '#ff7ab6'];
    for (let i = 0; i < 130; i++) {
      game.particles.spawn(player.x + (game.rng() - 0.5) * 46, player.y + (game.rng() - 0.5) * 30,
        (game.rng() - 0.5) * 5, -3 - game.rng() * 6, 1.4, 0.4 + game.rng() * 0.55, colors[i % colors.length]);
    }
  }
  updatePositions();
  if (name === 'cover') { player.position = 3; }
  if (name === 'item') { player.position = 2; }
  if (name === 'finish') { player.position = 1; }
}

// ---------- main loop ----------
loadCircuit(0);
if (shot) stageShot(shot);

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.time += dt;
  if (game.messageT > 0 && !shot) game.messageT -= dt;

  if (!shot) {
    if (game.state === 'countdown') {
      game.countdownT -= dt;
      const c = Math.ceil(game.countdownT);
      if (c !== game.lastCount && c >= 0) { game.lastCount = c; audio.countdown(c === 0); }
      // Karts rev on the grid, heat already climbing.
      for (const k of game.karts) k.heat = Math.min(30, k.heat + dt * 2.2);
      game.particles.update(dt);
      if (game.countdownT <= -0.55) { game.state = 'race'; showMessage('GO! Drift to stay cool', 2); }
    } else if (game.state === 'race') {
      // Fixed-step the simulation for stable physics at any refresh rate.
      let remaining = dt;
      while (remaining > 0) {
        const step = Math.min(remaining, 1 / 120);
        simulate(step);
        remaining -= step;
        if (game.state !== 'race') break;
      }
    } else if (game.state === 'title' || game.state === 'results') {
      // Slow orbit over the circuit behind the menus.
      const t = game.time * 0.045;
      const p = game.track.pointAt(t % 1, 0);
      game.camera.x += (p.x - game.camera.x) * Math.min(1, dt * 1.6);
      game.camera.y += (p.y - game.camera.y) * Math.min(1, dt * 1.6);
      game.camera.scale += (7.6 - game.camera.scale) * Math.min(1, dt * 1.2);
      game.particles.update(dt);
      audio.engine(0, false, false, false);
    }
  }

  // Draw.
  ctx.clearRect(0, 0, 1280, 720);
  renderer.drawWorld(ctx, {
    track: game.track, scenery: game.scenery, karts: game.karts,
    items: game.items, particles: game.particles, camera: game.camera,
    time: shot ? 12.34 : game.time,
    lap: game.player ? game.player.lap : 1,
  });
  game.buttons = [];
  if (game.state === 'title') {
    drawTitle(ctx, { selected: game.circuitIndex, time: game.time, hover: game.hover, buttons: game.buttons });
  } else {
    drawRaceHud(ctx, {
      player: game.player, karts: game.karts, raceTime: game.raceTime,
      circuit: game.circuit, track: game.track,
      message: game.message, messageT: game.messageT,
      gripScale: gripForLap(game.player.lap),
      coverBanner: game.coverBanner,
    });
    if (game.state === 'countdown') drawCountdown(ctx, game.countdownT);
    if (game.state === 'pause') drawPause(ctx);
    if (game.state === 'results') {
      const holder = { karts: game.karts, player: game.player, circuit: game.circuit, buttons: game.buttons };
      drawResults(ctx, holder);
      game.buttons = holder.buttons;
    }
  }
}
requestAnimationFrame(frame);

// Exposed for local smoke tests (headless checks drive the real game).
window.__thinIce = { game, startRace, loadCircuit, simulate };
