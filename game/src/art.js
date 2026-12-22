// Rendering: a dusk frozen lake drawn entirely in canvas vector art —
// aurora reflections streaking the ice, lanterns ringing the circuit, pine
// forest and snowmen in the infield, cracks that multiply as the laps melt
// the lake, and karts with drivers, spray, boost flames and shadows.
// North-up camera with speed lookahead; the player kart stays large.

import { VIEW_W, VIEW_H, mulberry32, clamp } from './config.js';
import { STATIONS, TRACK_HALF } from './track.js';

export class Scenery {
  constructor(track, seed = 7) {
    const rng = mulberry32(seed * 1000 + track.length | 0);
    const b = track.bounds, pad = 190;
    this.bounds = { minX: b.minX - pad, minY: b.minY - pad, maxX: b.maxX + pad, maxY: b.maxY + pad };
    // Crack networks: random walks, revealed in three densities by lap.
    this.cracks = [[], [], []];
    for (let layer = 0; layer < 3; layer++) {
      const count = [46, 80, 130][layer];
      for (let i = 0; i < count; i++) {
        let x = this.bounds.minX + rng() * (this.bounds.maxX - this.bounds.minX);
        let y = this.bounds.minY + rng() * (this.bounds.maxY - this.bounds.minY);
        let a = rng() * Math.PI * 2;
        const pts = [[x, y]];
        const segs = 3 + (rng() * 5 | 0);
        for (let s = 0; s < segs; s++) {
          a += (rng() - 0.5) * 1.5;
          const len = 7 + rng() * 16;
          x += Math.cos(a) * len; y += Math.sin(a) * len;
          pts.push([x, y]);
        }
        this.cracks[layer].push(pts);
      }
    }
    // Snow patches (coolant you can drive through) and melt puddles.
    this.snowPatches = [];
    for (let i = 0; i < 90; i++) {
      const x = this.bounds.minX + rng() * (this.bounds.maxX - this.bounds.minX);
      const y = this.bounds.minY + rng() * (this.bounds.maxY - this.bounds.minY);
      this.snowPatches.push({ x, y, r: 9 + rng() * 22, squish: 0.55 + rng() * 0.4, rot: rng() * 3 });
    }
    this.puddles = [];
    for (let i = 0; i < 46; i++) {
      const f = rng(), lat = (rng() - 0.5) * (TRACK_HALF * 1.5);
      const p = track.pointAt(f, lat);
      this.puddles.push({ x: p.x, y: p.y, r: 3.5 + rng() * 5, rot: rng() * 3, fromLap: rng() < 0.5 ? 2 : 3 });
    }
    // Props off the racing surface: pines, rocks, tents, snowmen, signs.
    this.props = [];
    let tries = 0;
    while (this.props.length < 560 && tries++ < 7000) {
      const x = this.bounds.minX + rng() * (this.bounds.maxX - this.bounds.minX);
      const y = this.bounds.minY + rng() * (this.bounds.maxY - this.bounds.minY);
      if (track.distanceToTrack(x, y) < TRACK_HALF + 6.5) continue;
      const r = rng();
      const kind = r < 0.62 ? 'pine' : r < 0.78 ? 'rock' : r < 0.86 ? 'snowman' : r < 0.93 ? 'tent' : 'sign';
      this.props.push({ kind, x, y, s: 0.75 + rng() * 0.9, rot: rng() * Math.PI * 2, hue: rng() });
    }
    this.props.sort((a, b2) => a.y - b2.y);
    // Lanterns hugging both edges of the circuit.
    this.lanterns = [];
    for (let i = 0; i < STATIONS; i += 16) {
      const side = (i / 16) % 2 === 0 ? 1 : -1;
      const p = track.pointAt(i / STATIONS, side * (TRACK_HALF + 3.2));
      this.lanterns.push({ x: p.x, y: p.y, phase: rng() * 6 });
    }
    // Aurora reflection bands across the whole lake.
    this.aurora = [];
    for (let i = 0; i < 7; i++) {
      this.aurora.push({
        y: this.bounds.minY + (i / 7) * (this.bounds.maxY - this.bounds.minY) + rng() * 60,
        amp: 26 + rng() * 40, width: 16 + rng() * 30,
        color: ['rgba(64,255,170,', 'rgba(120,90,255,', 'rgba(60,200,255,'][i % 3],
        phase: rng() * 6,
      });
    }
  }
}

export class Particles {
  constructor() { this.list = []; }
  spawn(x, y, vx, vy, life, size, color, gravity = 0) {
    if (this.list.length > 900) return;
    this.list.push({ x, y, vx, vy, life, maxLife: life, size, color, gravity });
  }
  update(dt) {
    for (const p of this.list) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.vx *= Math.pow(0.4, dt); p.vy *= Math.pow(0.4, dt);
    }
    this.list = this.list.filter(p => p.life > 0);
  }
  draw(ctx) {
    for (const p of this.list) {
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1) * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor() { this.snow = []; const rng = mulberry32(42);
    for (let i = 0; i < 130; i++) this.snow.push({ x: rng() * VIEW_W, y: rng() * VIEW_H, s: 0.8 + rng() * 2.2, v: 14 + rng() * 30, ph: rng() * 6 });
  }

  drawWorld(ctx, state) {
    const { track, scenery, camera, time, lap } = state;
    ctx.save();
    ctx.translate(VIEW_W / 2, VIEW_H / 2);
    ctx.scale(camera.scale, camera.scale);
    ctx.translate(-camera.x, -camera.y);
    const viewR = VIEW_W / camera.scale * 0.72;
    const inView = (x, y, m = 30) => Math.abs(x - camera.x) < viewR + m && Math.abs(y - camera.y) < viewR * 0.62 + m;

    // The lake itself: dusk-blue ice with a soft radial light.
    const b = scenery.bounds;
    const grad = ctx.createRadialGradient(camera.x, camera.y, 40, camera.x, camera.y, viewR * 1.5);
    grad.addColorStop(0, '#9fcbe9'); grad.addColorStop(0.55, '#74a9d4'); grad.addColorStop(1, '#4a7cb2');
    ctx.fillStyle = grad;
    ctx.fillRect(camera.x - viewR * 1.4, camera.y - viewR, viewR * 2.8, viewR * 2);

    // Aurora reflections shimmering in the ice.
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const band of scenery.aurora) {
      if (Math.abs(band.y - camera.y) > viewR) continue;
      ctx.beginPath();
      for (let x = camera.x - viewR * 1.3; x <= camera.x + viewR * 1.3; x += 26) {
        const y = band.y + Math.sin(x * 0.008 + band.phase + time * 0.25) * band.amp;
        x === camera.x - viewR * 1.3 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.strokeStyle = band.color + '0.30)';
      ctx.lineWidth = band.width; ctx.lineCap = 'round'; ctx.stroke();
      ctx.strokeStyle = band.color + '0.16)';
      ctx.lineWidth = band.width * 2.1; ctx.stroke();
    }
    ctx.restore();

    // Snow patches on the lake.
    for (const p of scenery.snowPatches) {
      if (!inView(p.x, p.y, p.r)) continue;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, p.squish);
      ctx.fillStyle = 'rgba(248,252,255,0.85)';
      ctx.beginPath(); ctx.arc(0, 0, p.r, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(220,238,250,0.7)';
      ctx.beginPath(); ctx.arc(p.r * 0.35, p.r * 0.2, p.r * 0.62, 0, 7); ctx.fill();
      ctx.restore();
    }

    this.drawTrack(ctx, track, state, inView);

    // Cracks: more layers of them every lap as the lake melts.
    ctx.lineCap = 'round';
    for (let layer = 0; layer < lap; layer++) {
      ctx.strokeStyle = layer === 0 ? 'rgba(240,250,255,0.55)' : 'rgba(70,130,175,0.5)';
      ctx.lineWidth = layer === 2 ? 0.55 : 0.38;
      ctx.beginPath();
      for (const crack of scenery.cracks[layer]) {
        if (!inView(crack[0][0], crack[0][1], 60)) continue;
        ctx.moveTo(crack[0][0], crack[0][1]);
        for (let i = 1; i < crack.length; i++) ctx.lineTo(crack[i][0], crack[i][1]);
      }
      ctx.stroke();
    }

    // Melt puddles on the racing surface from lap 2.
    for (const p of scenery.puddles) {
      if (lap < p.fromLap || !inView(p.x, p.y, p.r)) continue;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, 0.6);
      ctx.fillStyle = 'rgba(38,96,150,0.55)';
      ctx.beginPath(); ctx.arc(0, 0, p.r, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(170,225,255,0.35)';
      ctx.beginPath(); ctx.arc(-p.r * 0.3, -p.r * 0.25, p.r * 0.45, 0, 7); ctx.fill();
      ctx.restore();
    }

    // Props, then lanterns with warm glow.
    for (const prop of scenery.props) if (inView(prop.x, prop.y, 26)) this.drawProp(ctx, prop, time);
    for (const l of scenery.lanterns) {
      if (!inView(l.x, l.y, 20)) continue;
      const flicker = 0.85 + Math.sin(time * 7 + l.phase) * 0.15;
      const glow = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, 13 * flicker);
      glow.addColorStop(0, 'rgba(255,176,66,0.5)'); glow.addColorStop(1, 'rgba(255,176,66,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(l.x, l.y, 13 * flicker, 0, 7); ctx.fill();
      ctx.fillStyle = '#5a3d22';
      ctx.fillRect(l.x - 0.35, l.y - 0.4, 0.7, 3.4);
      ctx.fillStyle = '#ffb347';
      roundedRect(ctx, l.x - 1.15, l.y - 3.1, 2.3, 2.9, 0.8); ctx.fill();
      ctx.fillStyle = '#ffe9b8';
      roundedRect(ctx, l.x - 0.7, l.y - 2.7, 1.4, 2.1, 0.6); ctx.fill();
      ctx.fillStyle = '#e63b2e';
      ctx.beginPath(); ctx.moveTo(l.x - 1.5, l.y - 3.1); ctx.lineTo(l.x + 1.5, l.y - 3.1); ctx.lineTo(l.x, l.y - 4.4); ctx.closePath(); ctx.fill();
    }

    this.drawItems(ctx, state, inView);
    state.particles.draw(ctx);

    // Karts sorted by y so overlaps read correctly.
    const sorted = [...state.karts].sort((a, b2) => a.y - b2.y);
    for (const kart of sorted) this.drawKart(ctx, kart, time);

    ctx.restore();

    // Screen-space weather + dusk vignette.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (const flake of this.snow) {
      const y = (flake.y + time * flake.v) % VIEW_H;
      const x = (flake.x + Math.sin(time * 0.9 + flake.ph) * 16 + VIEW_W) % VIEW_W;
      ctx.globalAlpha = 0.25 + flake.s * 0.16;
      ctx.beginPath(); ctx.arc(x, y, flake.s, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
    vig.addColorStop(0, 'rgba(8,20,40,0)'); vig.addColorStop(1, 'rgba(8,20,40,0.42)');
    ctx.fillStyle = vig; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  drawTrack(ctx, track, state, inView) {
    const path = (width, style) => {
      ctx.beginPath();
      for (let i = 0; i <= STATIONS; i += 3) {
        const st = track.station(i);
        i === 0 ? ctx.moveTo(st.x, st.y) : ctx.lineTo(st.x, st.y);
      }
      ctx.closePath();
      ctx.strokeStyle = style; ctx.lineWidth = width;
      ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
    };
    path(TRACK_HALF * 2 + 7, 'rgba(250,253,255,0.97)');       // snow banks
    path(TRACK_HALF * 2 + 3.4, '#cfe6f7');                     // bank shadow line
    path(TRACK_HALF * 2, '#4f9fd8');                           // polished racing ice
    path(TRACK_HALF * 2 - 3, '#63b2e4');
    path(1.1, 'rgba(255,255,255,0.5)');                       // centre sheen
    // Edge stripes: alternating festival red / white blocks.
    for (let i = 0; i < STATIONS; i += 9) {
      const st = track.station(i);
      if (!inView(st.x, st.y, 40)) continue;
      for (const side of [-1, 1]) {
        const ex = st.x + -st.ty * side * (TRACK_HALF + 0.9);
        const ey = st.y + st.tx * side * (TRACK_HALF + 0.9);
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(Math.atan2(st.ty, st.tx));
        ctx.fillStyle = (i / 9) % 2 === 0 ? '#e63b2e' : '#ffffff';
        ctx.fillRect(-2.6, -0.95, 5.2, 1.9);
        ctx.restore();
      }
    }
    // Direction chevrons painted on the ice.
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    for (let i = 30; i < STATIONS; i += 60) {
      const st = track.station(i);
      if (!inView(st.x, st.y, 30)) continue;
      ctx.save(); ctx.translate(st.x, st.y); ctx.rotate(Math.atan2(st.ty, st.tx));
      ctx.beginPath();
      ctx.moveTo(3.4, 0); ctx.lineTo(-1.6, -3.4); ctx.lineTo(-0.4, 0); ctx.lineTo(-1.6, 3.4);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // Start / finish: checkered band + banner poles.
    const s0 = track.pointAt(0, 0);
    ctx.save(); ctx.translate(s0.x, s0.y); ctx.rotate(s0.angle);
    const cell = 3.1;
    for (let r = 0; r < 2; r++) for (let c = 0; c < 10; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#16222e' : '#ffffff';
      ctx.fillRect(-cell + r * cell, -TRACK_HALF + c * cell, cell, cell);
    }
    ctx.restore();
    for (const side of [-1, 1]) {
      const p = track.pointAt(0, side * (TRACK_HALF + 4.5));
      ctx.fillStyle = '#5a3d22'; ctx.fillRect(p.x - 0.6, p.y - 1, 1.2, 15);
      ctx.fillStyle = side < 0 ? '#e63b2e' : '#2e7de6';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 1); ctx.lineTo(p.x + side * 7, p.y + 2.2); ctx.lineTo(p.x, p.y + 5.4);
      ctx.closePath(); ctx.fill();
    }
  }

  drawProp(ctx, prop, time) {
    ctx.save(); ctx.translate(prop.x, prop.y); ctx.scale(prop.s, prop.s);
    // Soft shadow to the south-east: low dusk sun.
    ctx.fillStyle = 'rgba(40,80,120,0.22)';
    ctx.beginPath(); ctx.ellipse(2.6, 2.2, 5.2, 2.1, 0.4, 0, 7); ctx.fill();
    if (prop.kind === 'pine') {
      ctx.fillStyle = '#5a3d22'; ctx.fillRect(-0.7, 1.5, 1.4, 3.4);
      const greens = ['#175c43', '#1d7350', '#258a5f'];
      for (let i = 0; i < 3; i++) {
        const w = 6.4 - i * 1.7, y = 2.6 - i * 3.4;
        ctx.fillStyle = greens[i];
        ctx.beginPath();
        ctx.moveTo(-w, y); ctx.lineTo(w, y); ctx.lineTo(0, y - 6.4);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.moveTo(-w * 0.55, y - 2.6); ctx.lineTo(w * 0.55, y - 2.6); ctx.lineTo(0, y - 6.4);
        ctx.closePath(); ctx.fill();
      }
    } else if (prop.kind === 'rock') {
      ctx.fillStyle = '#7d8b99';
      ctx.beginPath();
      ctx.moveTo(-4.6, 2.4); ctx.lineTo(-2.6, -2.8); ctx.lineTo(1.8, -4.2); ctx.lineTo(4.8, 0.6); ctx.lineTo(3.4, 2.8);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.moveTo(-2.6, -2.8); ctx.lineTo(1.8, -4.2); ctx.lineTo(3.2, -1.6); ctx.lineTo(-0.8, -1.2);
      ctx.closePath(); ctx.fill();
    } else if (prop.kind === 'snowman') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, 1.8, 3.4, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -2.6, 2.3, 0, 7); ctx.fill();
      ctx.fillStyle = '#16222e';
      ctx.beginPath(); ctx.arc(-0.8, -3.1, 0.34, 0, 7); ctx.arc(0.8, -3.1, 0.34, 0, 7); ctx.fill();
      ctx.fillStyle = '#f08c1e';
      ctx.beginPath(); ctx.moveTo(0, -2.5); ctx.lineTo(2.4, -2.1); ctx.lineTo(0, -1.9); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#e63b2e'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, -1.2, 1.9, 0.25, Math.PI - 0.25); ctx.stroke();
      ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 0.65;
      ctx.beginPath(); ctx.moveTo(-2.6, 0.4); ctx.lineTo(-6, -2.2); ctx.moveTo(2.6, 0.4); ctx.lineTo(6, -2.6); ctx.stroke();
    } else if (prop.kind === 'tent') {
      const colors = ['#e63b2e', '#2e7de6', '#f08c1e', '#12b76a'];
      ctx.fillStyle = colors[(prop.hue * 4) | 0];
      ctx.beginPath();
      ctx.moveTo(-6, 3.4); ctx.lineTo(0, -5.4); ctx.lineTo(6, 3.4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.moveTo(0, -5.4); ctx.lineTo(6, 3.4); ctx.lineTo(0, 3.4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffe9b8';
      ctx.beginPath();
      ctx.moveTo(-1.9, 3.4); ctx.lineTo(0, -0.6); ctx.lineTo(1.9, 3.4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.moveTo(-2.2, -2.2); ctx.lineTo(0, -5.4); ctx.lineTo(2.2, -2.2); ctx.lineTo(0, -3.1); ctx.closePath(); ctx.fill();
    } else { // sign
      ctx.fillStyle = '#5a3d22'; ctx.fillRect(-0.5, -1, 1, 5.4);
      ctx.fillStyle = '#8a5a30'; roundedRect(ctx, -4.4, -5.6, 8.8, 4.6, 0.8); ctx.fill();
      ctx.fillStyle = '#ffe9b8';
      ctx.font = 'bold 3.1px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('ICE →', 0, -3.2);
    }
    ctx.restore();
  }

  drawItems(ctx, state, inView) {
    const { items, time } = state;
    for (const s of items.slicks) {
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(time * 0.6);
      ctx.fillStyle = 'rgba(120,210,255,0.75)';
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2, r = i % 2 ? 2 : 3.6;
        i === 0 ? ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(0, 0, 1.1, 0, 7); ctx.fill();
      ctx.restore();
    }
    for (const c of items.crates) {
      if (!c.active || !inView(c.x, c.y, 16)) continue;
      const bobY = Math.sin(c.bob) * 0.7;
      const glow = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, 9);
      glow.addColorStop(0, 'rgba(255,210,63,0.55)'); glow.addColorStop(1, 'rgba(255,210,63,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(c.x, c.y, 9, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(40,80,120,0.3)';
      ctx.beginPath(); ctx.ellipse(c.x + 0.8, c.y + 2.6, 3.4, 1.4, 0, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(c.x, c.y + bobY); ctx.rotate(Math.sin(c.bob * 0.7) * 0.12);
      const g = ctx.createLinearGradient(-3, -3, 3, 3);
      g.addColorStop(0, '#ffe066'); g.addColorStop(1, '#f08c1e');
      ctx.fillStyle = g; roundedRect(ctx, -3.1, -3.1, 6.2, 6.2, 1.4); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.7; ctx.stroke();
      ctx.fillStyle = '#7a3b00';
      ctx.font = 'bold 4.6px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 0.2);
      ctx.restore();
    }
    for (const p of items.projectiles) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.7, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(190,225,250,0.8)';
      ctx.beginPath(); ctx.arc(p.x - p.vx * 0.03, p.y - p.vy * 0.03, 1.1, 0, 7); ctx.fill();
    }
    for (const b of items.bursts) {
      const t = b.t / 0.7;
      ctx.strokeStyle = b.color; ctx.globalAlpha = 1 - t; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.arc(b.x, b.y, 2 + t * 9, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  drawKart(ctx, kart, time) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    // Shadow + melt ring: the ice visibly darkens and cracks under a hot kart.
    ctx.fillStyle = 'rgba(30,70,110,0.32)';
    ctx.beginPath(); ctx.ellipse(1.6, 2.4, 4.6, 2.5, kart.angle, 0, 7); ctx.fill();
    if (kart.heat > 45) {
      const danger = clamp((kart.heat - 45) / 55, 0, 1);
      ctx.strokeStyle = `rgba(46,110,170,${0.25 + danger * 0.55})`;
      ctx.lineWidth = 0.5 + danger * 0.5;
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2 + kart.x * 0.13;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 3.4, Math.sin(a) * 3.4);
        ctx.lineTo(Math.cos(a + 0.35) * (5.6 + danger * 3.4), Math.sin(a + 0.35) * (5.6 + danger * 3.4));
        ctx.stroke();
      }
      ctx.fillStyle = `rgba(38,96,150,${danger * 0.35})`;
      ctx.beginPath(); ctx.ellipse(0, 0.6, 5.4 + danger * 2, 3.6 + danger, kart.angle, 0, 7); ctx.fill();
    }
    if (kart.breakT > 0) {
      ctx.fillStyle = 'rgba(16,52,86,0.85)';
      ctx.beginPath(); ctx.ellipse(0, 0.8, 6.4, 4.4, kart.angle, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(240,250,255,0.9)'; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.ellipse(0, 0.8, 6.4, 4.4, kart.angle, 0, 7); ctx.stroke();
    }
    ctx.rotate(kart.angle);
    const sink = kart.breakT > 0 ? 0.55 : 1;
    ctx.scale(1, sink);
    // Boost flame.
    if (kart.boosting && kart.spinT <= 0) {
      const flick = 3.4 + Math.sin(time * 42 + kart.x) * 1.3;
      const flame = ctx.createLinearGradient(-4, 0, -4 - flick - 3, 0);
      flame.addColorStop(0, kart.starT > 0 ? 'rgba(120,255,190,0.95)' : 'rgba(255,210,63,0.95)');
      flame.addColorStop(0.5, 'rgba(240,110,30,0.8)');
      flame.addColorStop(1, 'rgba(240,60,30,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-4.1, -1.25); ctx.lineTo(-4.1 - flick - 3.4, 0); ctx.lineTo(-4.1, 1.25);
      ctx.closePath(); ctx.fill();
    }
    // Wheels.
    ctx.fillStyle = '#101a26';
    for (const [wx, wy] of [[3.0, -2.85], [3.0, 2.85], [-3.2, -3.0], [-3.2, 3.0]]) {
      ctx.save(); ctx.translate(wx, wy);
      if (wx > 0) ctx.rotate(kart.steerVis * 0.42);
      roundedRect(ctx, -1.7, -1.0, 3.4, 2.0, 0.8); ctx.fill();
      ctx.fillStyle = '#c8d6e2';
      ctx.beginPath(); ctx.arc(0, 0, 0.55, 0, 7); ctx.fill();
      ctx.fillStyle = '#16222e';
      ctx.restore();
    }
    // Body: tapered nose, side pods, rear wing.
    const bodyGrad = ctx.createLinearGradient(0, -3, 0, 3);
    bodyGrad.addColorStop(0, kart.def.kart);
    bodyGrad.addColorStop(1, shade(kart.def.kart, -38));
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(5.6, 0);
    ctx.quadraticCurveTo(4.9, -1.7, 2.6, -2.15);
    ctx.lineTo(-3.4, -2.55);
    ctx.quadraticCurveTo(-4.5, -2.55, -4.5, -1.3);
    ctx.lineTo(-4.5, 1.3);
    ctx.quadraticCurveTo(-4.5, 2.55, -3.4, 2.55);
    ctx.lineTo(2.6, 2.15);
    ctx.quadraticCurveTo(4.9, 1.7, 5.6, 0);
    ctx.closePath(); ctx.fill();
    // Side pods.
    ctx.fillStyle = shade(kart.def.kart, -22);
    roundedRect(ctx, -2.6, -3.05, 3.6, 1.15, 0.55); ctx.fill();
    roundedRect(ctx, -2.6, 1.9, 3.6, 1.15, 0.55); ctx.fill();
    ctx.strokeStyle = 'rgba(10,24,40,0.35)'; ctx.lineWidth = 0.35; ctx.stroke();
    // Racing stripe + nose number roundel.
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(0.9, -0.55, 4.4, 1.1);
    ctx.beginPath(); ctx.arc(3.7, 0, 0.95, 0, 7); ctx.fill();
    ctx.fillStyle = '#16222e';
    ctx.font = 'bold 1.55px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(kart.position), 3.7, 0.1);
    // Rear wing.
    ctx.fillStyle = shade(kart.def.kart, -55);
    roundedRect(ctx, -5.1, -3.1, 1.15, 6.2, 0.4); ctx.fill();
    // Seat + driver: torso, arms to the wheel, helmet with visor.
    ctx.fillStyle = '#22303c';
    roundedRect(ctx, -2.7, -1.75, 3.1, 3.5, 1.1); ctx.fill();
    ctx.fillStyle = shade(kart.def.kart, 26);
    ctx.beginPath(); ctx.ellipse(-0.9, 0, 1.65, 1.5, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = shade(kart.def.kart, 26); ctx.lineWidth = 0.95; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-0.4, -1.25); ctx.lineTo(1.15, -1.05);
    ctx.moveTo(-0.4, 1.25); ctx.lineTo(1.15, 1.05);
    ctx.stroke();
    ctx.strokeStyle = '#16222e'; ctx.lineWidth = 0.55;
    ctx.beginPath(); ctx.ellipse(1.35, 0, 0.62, 1.25, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = kart.def.helmet;
    ctx.beginPath(); ctx.arc(-1.05, 0, 1.12, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(18,34,52,0.92)';
    ctx.beginPath(); ctx.ellipse(-0.5, 0, 0.62, 0.84, 0, -1.15, 1.15); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(-1.45, -0.42, 0.4, 0.24, -0.6, 0, 7); ctx.fill();
    ctx.restore();

    // Shield ward / star aura / name plate, upright in screen space of world.
    if (kart.shieldT > 0) {
      ctx.strokeStyle = `rgba(255,179,71,${0.65 + Math.sin(time * 6) * 0.25})`;
      ctx.lineWidth = 0.55;
      ctx.beginPath(); ctx.arc(kart.x, kart.y, 6.3, 0, 7); ctx.stroke();
    }
    if (kart.starT > 0) {
      ctx.strokeStyle = 'rgba(120,255,190,0.8)'; ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.arc(kart.x, kart.y, 6.8 + Math.sin(time * 10) * 0.5, 0, 7); ctx.stroke();
    }
    if (!kart.isPlayer) {
      ctx.font = 'bold 2.15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const w = ctx.measureText(kart.name).width + 2.2;
      ctx.fillStyle = 'rgba(8,24,44,0.55)';
      roundedRect(ctx, kart.x - w / 2, kart.y - 8.7, w, 3.2, 1.5); ctx.fill();
      ctx.fillStyle = '#eaf6ff';
      ctx.fillText(kart.name, kart.x, kart.y - 6.3);
    } else {
      // Player marker: bouncing chevron so you never lose yourself.
      const bounce = Math.sin(time * 5) * 0.8;
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = 'rgba(90,50,0,0.6)'; ctx.lineWidth = 0.3;
      ctx.beginPath();
      ctx.moveTo(kart.x - 2.2, kart.y - 11.4 + bounce);
      ctx.lineTo(kart.x + 2.2, kart.y - 11.4 + bounce);
      ctx.lineTo(kart.x, kart.y - 8.2 + bounce);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
}

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255);
  const g = clamp(((n >> 8) & 0xff) + amt, 0, 255);
  const b = clamp((n & 0xff) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}
