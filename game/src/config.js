// Thin Ice Grand Prix — static data: the three frozen-lake circuits, the eight
// racers, the six items, and every tuning number the HUD quotes back to the
// player (boost gain, drift cooling, grip loss), so the decision panel on
// screen always tells the truth about the simulation.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const LAPS = 3;

// The lake melts as the race goes on: ice integrity per lap drives grip,
// crack density and puddle count. Lap 3 is raced on 58% ice.
export const ICE_BY_LAP = [0.94, 0.76, 0.58];
export const GRIP_BY_LAP = [1.0, 0.92, 0.83];

// Heat is the signature mechanic: your engine melts the ice under your kart.
// Boosting and drafting cook it, drifting through snow spray cools it, and at
// 100 the ice gives way and you break through.
export const HEAT = {
  boostPerSec: 7,        // HUD: "BOOST +38 km/h · HEAT +7/s"
  draftPerSec: 4,
  fastPerSec: 1,
  driftCoolPerSec: 14,   // HUD: "DRIFT −14°C/s · GRIP −22%"
  snowCoolPerSec: 8,
  idleCoolPerSec: 6,
  warnAt: 80,
  breakAt: 100,
  afterBreak: 35,
};
export const BOOST_KMH = 38;
export const DRIFT_GRIP_LOSS = 0.22;

// Three circuits, each a closed loop of control points (world units) that
// track.js turns into a Catmull-Rom spline. Names and shapes are original:
// a lantern-lit oval, a figure-eight-ish inlet loop, and a long dusk circuit
// around a frozen waterfall bay.
export const CIRCUITS = [
  {
    id: 'lantern-oval',
    name: 'Lantern Oval',
    blurb: 'A fast ring of festival lanterns on the town lake. Learn the heat here.',
    sky: ['#1b3a5c', '#2c5a7c'],
    ice: '#bfe0f2',
    points: [
      [0, -190], [120, -175], [205, -105], [225, 0], [195, 110], [105, 180],
      [-10, 195], [-125, 170], [-205, 95], [-225, -15], [-190, -120], [-105, -180],
    ],
  },
  {
    id: 'inlet-eight',
    name: 'Inlet Eight',
    blurb: 'Two frozen inlets pinched into a waist. Drift the pinch or cook.',
    sky: ['#232a5e', '#3c4a8a'],
    ice: '#c4dcf5',
    points: [
      [0, -60], [95, -150], [195, -165], [245, -70], [200, 35], [95, 55],
      [30, 120], [70, 205], [175, 235], [120, 300], [-30, 300], [-150, 255],
      [-215, 165], [-160, 60], [-70, 30], [-95, -70], [-60, -140],
    ],
  },
  {
    id: 'waterfall-bay',
    name: 'Waterfall Bay',
    blurb: 'The long way round the frozen falls, under full aurora. Thin ice, big nerve.',
    sky: ['#10283f', '#1d4a63'],
    ice: '#b7ddf0',
    points: [
      [0, -260], [150, -235], [265, -140], [300, 10], [250, 150], [150, 235],
      [185, 330], [60, 385], [-90, 360], [-150, 260], [-265, 205], [-315, 70],
      [-280, -80], [-185, -190], [-90, -255],
    ],
  },
];

// Eight racers: you plus seven rivals with distinct kart colours, helmet
// colours and skill (top speed / cornering) so the field strings out.
export const RACERS = [
  { name: 'YOU',    kart: '#e63b2e', helmet: '#ffd23f', skill: 1.0,  player: true },
  { name: 'BRYN',   kart: '#2e7de6', helmet: '#ffffff', skill: 0.985 },
  { name: 'SABLE',  kart: '#7b3fe4', helmet: '#ffb3e2', skill: 0.975 },
  { name: 'OTTO',   kart: '#f08c1e', helmet: '#22303c', skill: 0.965 },
  { name: 'MIRA',   kart: '#12b76a', helmet: '#fff3c4', skill: 0.955 },
  { name: 'JUNIPER',kart: '#e6e2d3', helmet: '#2e7de6', skill: 0.945 },
  { name: 'KODA',   kart: '#22303c', helmet: '#e63b2e', skill: 0.935 },
  { name: 'WREN',   kart: '#ff7ab6', helmet: '#12b76a', skill: 0.925 },
];

// Six items. `heat` is what using the item does to your melt gauge — the
// cocoa is fast because it is literally hot.
export const ITEMS = {
  cocoa:   { name: 'Hot Cocoa',    icon: '☕', heat: +14, blurb: 'Boost +38 km/h for 2.2s — and it heats the ice' },
  freeze:  { name: 'Freeze Patch', icon: '❄',  heat: -45, blurb: 'Refreezes the ice under you: −45°C, grip up' },
  snowball:{ name: 'Snowball',     icon: '●',  heat: 0,   blurb: 'Lobbed ahead: spins the rival it hits' },
  shard:   { name: 'Ice Shard',    icon: '◆',  heat: 0,   blurb: 'Dropped behind: a slick that spins whoever crosses it' },
  lantern: { name: 'Lantern Ward', icon: '✦',  heat: 0,   blurb: 'A ward of lantern light: blocks one hit' },
  aurora:  { name: 'Aurora Star',  icon: '★',  heat: +10, blurb: '3s of aurora speed, untouchable — but warm' },
};
export const ITEM_IDS = Object.keys(ITEMS);

// Deterministic RNG so screenshot poses and prop scatter are reproducible.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
export const fmtTime = (s) => {
  if (!isFinite(s)) return '--:--.-';
  const m = Math.floor(s / 60), sec = s - m * 60;
  return `${m}:${sec.toFixed(1).padStart(4, '0')}`;
};
