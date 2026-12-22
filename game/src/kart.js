// Kart simulation: arcade ice physics (velocity split into forward/lateral,
// lateral grip is what the melting lake takes away), the heat gauge that
// melts the ice under you, drift cooling, breakthrough spins, and the seven
// rival drivers who follow the racing line, use items and rubber-band gently.

import { clamp, HEAT, DRIFT_GRIP_LOSS, GRIP_BY_LAP, LAPS } from './config.js';
import { STATIONS, TRACK_HALF } from './track.js';

export const BASE_TOP_SPEED = 44;    // world units / s  (~106 km/h on the HUD)
export const BOOST_TOP_SPEED = 59;   // +38 km/h, as the decision panel says
export const KMH = 2.53;             // world speed -> HUD km/h

export class Kart {
  constructor(def, slot, track) {
    this.def = def;
    this.name = def.name;
    this.isPlayer = !!def.player;
    const g = track.gridSlot(slot);
    this.x = g.x; this.y = g.y; this.angle = g.angle;
    this.vx = 0; this.vy = 0;
    this.heat = 12;                  // engines already warm on the grid
    this.item = null;
    this.boostT = 0; this.starT = 0; this.shieldT = 0; this.gripT = 0;
    this.spinT = 0; this.breakT = 0; this.drifting = false; this.driftDir = 0;
    this.offTrack = false; this.drafting = false;
    this.station = track.nearest(this.x, this.y, 0, STATIONS / 2).index;
    this.progress = -10 - Math.floor(slot / 2) * 11;  // metres of race covered
    this.lap = 1; this.lapStart = 0; this.lapTimes = []; this.finished = false;
    this.finishTime = null; this.position = slot + 1;
    this.steerVis = 0; this.wheelSpin = 0; this.spray = 0;
    this.aiOffset = (slot % 2 === 0 ? -5 : 5);
    this.aiWander = Math.random() * Math.PI * 2;
    this.aiItemT = 4 + Math.random() * 8;
    this.heatWarned = false;
  }

  get speed() { return Math.hypot(this.vx, this.vy); }
  get kmh() { return Math.round(this.speed * KMH); }
  get boosting() { return this.boostT > 0 || this.starT > 0; }

  /**
   * input: {throttle -1..1, steer -1..1, drift bool}
   * env:   {track, dt, raceTime, gripScale, onEvent(kind, kart)}
   */
  update(input, env) {
    const { track, dt, raceTime } = env;
    const gripScale = env.gripScale * (this.gripT > 0 ? 1.25 : 1);
    this.boostT = Math.max(0, this.boostT - dt);
    this.starT = Math.max(0, this.starT - dt);
    this.shieldT = Math.max(0, this.shieldT - dt);
    this.gripT = Math.max(0, this.gripT - dt);

    const fx = Math.cos(this.angle), fy = Math.sin(this.angle);
    let fwd = this.vx * fx + this.vy * fy;
    let lat = this.vx * -fy + this.vy * fx;

    if (this.spinT > 0 || this.breakT > 0) {
      // Spinning on cracked ice / climbing out of the hole you melted.
      this.spinT = Math.max(0, this.spinT - dt);
      this.breakT = Math.max(0, this.breakT - dt);
      this.angle += dt * (this.breakT > 0 ? 2.2 : 9);
      fwd *= Math.pow(0.12, dt); lat *= Math.pow(0.12, dt);
      this.drifting = false;
    } else {
      const topSpeed = (this.boosting ? BOOST_TOP_SPEED : BASE_TOP_SPEED) *
        (this.isPlayer ? 1 : this.def.skill * env.aiPace) *
        (this.offTrack ? 0.52 : 1);
      const accel = this.boosting ? 30 : 21;
      if (input.throttle > 0) fwd += accel * input.throttle * dt * clamp(1 - fwd / (topSpeed * 1.15), 0.15, 1);
      else if (input.throttle < 0) fwd += (fwd > 1 ? -34 : -12) * dt;
      fwd -= fwd * (this.offTrack ? 0.55 : 0.16) * dt;      // snow drag / ice drag
      if (fwd > topSpeed) fwd -= (fwd - topSpeed) * 1.6 * dt;
      fwd = clamp(fwd, -13, BOOST_TOP_SPEED + 4);

      // Steering: karts turn with speed, drift turns harder and slides.
      this.drifting = input.drift && Math.abs(input.steer) > 0.15 && fwd > 14;
      if (this.drifting) this.driftDir = Math.sign(input.steer);
      const speedFactor = clamp(Math.abs(fwd) / 18, 0, 1) * (fwd < 0 ? -1 : 1);
      const turnRate = (this.drifting ? 2.55 : 1.72) * gripScale;
      this.angle += input.steer * turnRate * speedFactor * dt;
      this.steerVis = input.steer;

      // Lateral grip: the melting lake's whole argument. Drift deliberately
      // throws grip away (the panel's −22%) to spray snow and cool the ice.
      const grip = (this.drifting ? 2.1 : 6.4) * gripScale * (1 - (this.drifting ? DRIFT_GRIP_LOSS : 0));
      lat *= Math.exp(-grip * dt);
      this.spray = this.drifting ? clamp(Math.abs(lat) / 14, 0.25, 1) : (this.offTrack && fwd > 8 ? 0.5 : 0);
    }

    const nfx = Math.cos(this.angle), nfy = Math.sin(this.angle);
    this.vx = nfx * fwd + -nfy * lat;
    this.vy = nfy * fwd + nfx * lat;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.wheelSpin += fwd * dt;

    // Where are we on the circuit?
    const near = track.nearest(this.x, this.y, this.station, 70);
    let delta = near.index - this.station;
    if (delta > STATIONS / 2) delta -= STATIONS;
    if (delta < -STATIONS / 2) delta += STATIONS;
    this.station = near.index;
    this.lat = near.lat;
    this.offTrack = Math.abs(near.lat) > TRACK_HALF;
    if (!this.finished) {
      const prevLap = this.lap;
      this.progress += delta * (track.length / STATIONS);
      this.lap = clamp(Math.floor(this.progress / track.length) + 1, 1, LAPS);
      if (this.lap > prevLap) {
        this.lapTimes.push(raceTime - this.lapStart);
        this.lapStart = raceTime;
        env.onEvent('lap', this);
      }
      if (this.progress >= track.length * LAPS) {
        this.finished = true;
        this.finishTime = raceTime;
        this.lapTimes.push(raceTime - this.lapStart);
        env.onEvent('finish', this);
      }
    }

    this.updateHeat(input, env, fwd);
  }

  updateHeat(input, env, fwd) {
    const dt = env.dt;
    if (this.breakT > 0) { this.heat = Math.max(HEAT.afterBreak, this.heat - 30 * dt); return; }
    let d = 0;
    if (this.boosting) d += HEAT.boostPerSec;
    else if (fwd > 34) d += HEAT.fastPerSec;
    if (this.drafting && fwd > 20) d += HEAT.draftPerSec;
    if (this.drifting) d -= HEAT.driftCoolPerSec;
    if (this.offTrack && fwd > 6) d -= HEAT.snowCoolPerSec;   // snow is a coolant
    if (fwd < 4) d -= HEAT.idleCoolPerSec;
    // Later laps start from thinner ice: the same heat is more dangerous,
    // modelled as faster melt as integrity falls.
    const meltScale = 1 + (1 - env.iceIntegrity) * 0.55;
    this.heat = clamp(this.heat + d * (d > 0 ? meltScale : 1) * dt, 0, HEAT.breakAt + 5);

    if (this.heat >= HEAT.warnAt && !this.heatWarned) {
      this.heatWarned = true;
      env.onEvent('heatWarn', this);
    }
    if (this.heat < HEAT.warnAt - 12) this.heatWarned = false;
    if (this.heat >= HEAT.breakAt && this.starT <= 0) {
      // Through the ice. The lake always collects.
      this.breakT = 1.7;
      this.heat = HEAT.afterBreak;
      env.onEvent('breakthrough', this);
    }
  }

  /** Rival driving: chase a point up the racing line, brake for bends. */
  aiInput(env) {
    const { track, dt } = env;
    this.aiWander += dt * 0.35;
    const lookAhead = 26 + this.speed * 0.55;
    const f = (this.station / STATIONS) + lookAhead / track.length;
    const bend = track.station(this.station + 26).curve;
    const racingLat = clamp(-bend * 26, -8.5, 8.5);
    const target = track.pointAt(f, racingLat + Math.sin(this.aiWander) * 2.4 + this.aiOffset * 0.35);
    const want = Math.atan2(target.y - this.y, target.x - this.x);
    let diff = want - this.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const cornerSpeed = BASE_TOP_SPEED * clamp(1 - Math.abs(bend) * 1.15, 0.42, 1) * this.def.skill;
    const throttle = this.speed > cornerSpeed + 3 && Math.abs(diff) > 0.35 ? -0.4 : 1;
    // Rivals feel the heat too: past 78 they drift-cool through the bend.
    const drift = Math.abs(diff) > 0.55 && this.speed > 24 || this.heat > 68 && Math.abs(diff) > 0.18;
    return { throttle, steer: clamp(diff * 2.4, -1, 1), drift };
  }
}

export function gripForLap(lap) { return GRIP_BY_LAP[clamp(lap - 1, 0, 2)]; }
