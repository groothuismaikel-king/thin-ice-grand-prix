// Items: glowing pickup crates in rows across the ice, six effects, snowball
// projectiles and dropped ice-shard slicks. What you draw depends on where
// you run — leaders get snowballs, tail-enders get aurora stars — and every
// item's heat cost is applied the moment it is used, in the open.

import { ITEMS, clamp } from './config.js';

const ROW_FRACTIONS = [0.09, 0.24, 0.39, 0.54, 0.69, 0.84, 0.97];
const ROW_LATS = [-8, 0, 8];

export class ItemSystem {
  constructor(track) {
    this.crates = [];
    for (const f of ROW_FRACTIONS) {
      for (const lat of ROW_LATS) {
        const p = track.pointAt(f, lat);
        this.crates.push({ x: p.x, y: p.y, f, lat, active: true, respawnT: 0, bob: Math.random() * 6 });
      }
    }
    this.projectiles = [];   // snowballs in flight
    this.slicks = [];        // dropped ice shards
    this.bursts = [];        // pickup / hit particle bursts {x,y,t,color}
  }

  rollFor(position, rng) {
    // Position-weighted table: the further back, the warmer the help.
    const t = clamp((position - 1) / 7, 0, 1);
    const table = [
      ['snowball', 0.34 - 0.22 * t],
      ['shard', 0.22 - 0.10 * t],
      ['lantern', 0.16],
      ['freeze', 0.14 + 0.10 * t],
      ['cocoa', 0.12 + 0.16 * t],
      ['aurora', 0.02 + 0.20 * t * t],
    ];
    let r = rng(), acc = 0;
    for (const [id, w] of table) { acc += w; if (r <= acc) return id; }
    return 'cocoa';
  }

  update(dt, karts, rng, onEvent) {
    for (const c of this.crates) {
      c.bob += dt * 3;
      if (!c.active) {
        c.respawnT -= dt;
        if (c.respawnT <= 0) c.active = true;
        continue;
      }
      for (const k of karts) {
        if (k.item || k.finished) continue;
        if (Math.hypot(k.x - c.x, k.y - c.y) < 4.6) {
          c.active = false; c.respawnT = 6;
          k.item = this.rollFor(k.position, rng);
          this.bursts.push({ x: c.x, y: c.y, t: 0, color: '#ffd23f' });
          onEvent('pickup', k);
          break;
        }
      }
    }
    // Snowballs fly straight and spin the first rival they meet.
    for (const p of this.projectiles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      for (const k of karts) {
        if (k === p.owner || k.finished || p.life <= 0) continue;
        if (Math.hypot(k.x - p.x, k.y - p.y) < 4.2) {
          p.life = 0;
          this.hit(k, onEvent, '#ffffff');
        }
      }
    }
    this.projectiles = this.projectiles.filter(p => p.life > 0);
    // Slicks wait, then spin whoever crosses — including, carelessly, you.
    for (const s of this.slicks) {
      s.life -= dt; s.armT -= dt;
      if (s.armT > 0) continue;
      for (const k of karts) {
        if (k.finished) continue;
        if (Math.hypot(k.x - s.x, k.y - s.y) < 3.6) {
          s.life = 0;
          this.hit(k, onEvent, '#9fdcff');
          break;
        }
      }
    }
    this.slicks = this.slicks.filter(s => s.life > 0);
    for (const b of this.bursts) b.t += dt;
    this.bursts = this.bursts.filter(b => b.t < 0.7);
  }

  hit(kart, onEvent, color) {
    if (kart.starT > 0) return;
    if (kart.shieldT > 0) {
      kart.shieldT = 0;
      this.bursts.push({ x: kart.x, y: kart.y, t: 0, color: '#ffb347' });
      onEvent('blocked', kart);
      return;
    }
    kart.spinT = Math.max(kart.spinT, 1.25);
    this.bursts.push({ x: kart.x, y: kart.y, t: 0, color });
    onEvent('hit', kart);
  }

  /** Use the kart's held item. Returns the item id, or null. */
  use(kart, onEvent) {
    const id = kart.item;
    if (!id || kart.spinT > 0 || kart.breakT > 0) return null;
    kart.item = null;
    kart.heat = clamp(kart.heat + ITEMS[id].heat, 0, 100);
    const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
    switch (id) {
      case 'cocoa': kart.boostT = Math.max(kart.boostT, 2.2); break;
      case 'aurora': kart.starT = 3; kart.boostT = Math.max(kart.boostT, 3); break;
      case 'freeze': kart.gripT = 4; this.bursts.push({ x: kart.x, y: kart.y, t: 0, color: '#9fdcff' }); break;
      case 'lantern': kart.shieldT = 9; break;
      case 'snowball':
        this.projectiles.push({
          x: kart.x + fx * 5, y: kart.y + fy * 5,
          vx: fx * 78 + kart.vx * 0.4, vy: fy * 78 + kart.vy * 0.4,
          life: 1.6, owner: kart,
        });
        break;
      case 'shard':
        this.slicks.push({ x: kart.x - fx * 6, y: kart.y - fy * 6, life: 14, armT: 0.8 });
        break;
    }
    onEvent('useItem', kart, id);
    return id;
  }
}
