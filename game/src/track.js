// Circuit geometry: a closed Catmull-Rom spline through the control points,
// resampled to evenly spaced stations. Every kart's race progress, lap and
// position come from its nearest station; the racing surface is the ribbon
// of half-width TRACK_HALF around the spline, snow beyond it.

export const TRACK_HALF = 15;      // half the polished-ice racing width
export const STATIONS = 720;       // spline samples per lap

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor(circuit) {
    this.circuit = circuit;
    const pts = circuit.points, n = pts.length;
    const raw = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      for (let j = 0; j < 60; j++) raw.push(catmull(p0, p1, p2, p3, j / 60));
    }
    // Resample to STATIONS evenly spaced by arc length.
    const cum = [0];
    for (let i = 1; i <= raw.length; i++) {
      const a = raw[i - 1], b = raw[i % raw.length];
      cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    this.length = cum[cum.length - 1];
    this.stations = [];
    let seg = 0;
    for (let s = 0; s < STATIONS; s++) {
      const d = (s / STATIONS) * this.length;
      while (seg < raw.length - 1 && cum[seg + 1] < d) seg++;
      const a = raw[seg % raw.length], b = raw[(seg + 1) % raw.length];
      const segLen = Math.max(1e-6, cum[seg + 1] - cum[seg]);
      const t = (d - cum[seg]) / segLen;
      this.stations.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, tx: 0, ty: 0, curve: 0 });
    }
    for (let s = 0; s < STATIONS; s++) {
      const prev = this.stations[(s - 1 + STATIONS) % STATIONS];
      const next = this.stations[(s + 1) % STATIONS];
      const dx = next.x - prev.x, dy = next.y - prev.y;
      const m = Math.hypot(dx, dy) || 1;
      this.stations[s].tx = dx / m; this.stations[s].ty = dy / m;
    }
    for (let s = 0; s < STATIONS; s++) {
      const a = this.stations[(s - 6 + STATIONS) % STATIONS];
      const b = this.stations[(s + 6) % STATIONS];
      const cross = a.tx * b.ty - a.ty * b.tx;
      const dot = a.tx * b.tx + a.ty * b.ty;
      this.stations[s].curve = Math.atan2(cross, dot); // signed bend over ~12 stations
    }
    // World bounds for prop scatter and the minimap.
    this.bounds = { minX: 1e9, minY: 1e9, maxX: -1e9, maxY: -1e9 };
    for (const st of this.stations) {
      this.bounds.minX = Math.min(this.bounds.minX, st.x);
      this.bounds.maxX = Math.max(this.bounds.maxX, st.x);
      this.bounds.minY = Math.min(this.bounds.minY, st.y);
      this.bounds.maxY = Math.max(this.bounds.maxY, st.y);
    }
  }

  station(i) { return this.stations[((i % STATIONS) + STATIONS) % STATIONS]; }

  /** Point at fractional lap position f (0..1) with lateral offset lat. */
  pointAt(f, lat = 0) {
    const idx = ((f % 1) + 1) % 1 * STATIONS;
    const i0 = Math.floor(idx), t = idx - i0;
    const a = this.station(i0), b = this.station(i0 + 1);
    const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
    const tx = a.tx + (b.tx - a.tx) * t, ty = a.ty + (b.ty - a.ty) * t;
    const m = Math.hypot(tx, ty) || 1;
    return { x: x + (-ty / m) * lat, y: y + (tx / m) * lat, tx: tx / m, ty: ty / m, angle: Math.atan2(ty, tx) };
  }

  /**
   * Nearest station to (x,y), searching a window around `hint` so progress
   * never teleports across the infield. Returns station index, lateral
   * offset (signed) and distance from the centreline.
   */
  nearest(x, y, hint = 0, window = 90) {
    let best = hint, bestD = Infinity;
    for (let k = -window; k <= window; k++) {
      const i = hint + k, st = this.station(i);
      const d = (st.x - x) ** 2 + (st.y - y) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    const st = this.station(best);
    const lat = (x - st.x) * -st.ty + (y - st.y) * st.tx;
    return { index: ((best % STATIONS) + STATIONS) % STATIONS, rawIndex: best, lat, dist: Math.sqrt(bestD) };
  }

  /** Full scan, for prop placement only. */
  distanceToTrack(x, y) {
    let best = Infinity;
    for (let i = 0; i < STATIONS; i += 4) {
      const st = this.stations[i];
      const d = (st.x - x) ** 2 + (st.y - y) ** 2;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  /** Starting grid: two columns behind the start line, player in P5. */
  gridSlot(slot) {
    const row = Math.floor(slot / 2), col = slot % 2;
    const back = 10 + row * 11;                       // world units behind the line
    const f = 1 - back / this.length;
    return this.pointAt(f, col === 0 ? -6.5 : 6.5);
  }
}
