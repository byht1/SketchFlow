/**
 * Deterministic generator of synthetic, hand-like stroke fixtures.
 *
 *   npm run fixtures
 *
 * Writes `tests/fixtures/strokes/synthetic-<kind>.json`, each in the fixture format
 * `{ expected, strokes, meta? }` (the same format the in-app recorder downloads,
 * plus optional per-stroke `meta` with the true arrow endpoints).
 *
 * The strokes imitate a human hand: low-frequency wobble, jitter, uneven pen speed,
 * soft corners, overshoot or a gap at closing, any start corner, both directions,
 * different sizes and aspect ratios, and slight rotation.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Vec } from '../src/geometry/types.ts';
import { distance, lerp, pathLength, resample, rotateAround } from '../src/geometry/index.ts';
import type { Stroke, StrokePoint } from '../src/input/types.ts';
import type { RecognitionLabel } from '../src/recognition/types.ts';

// ---------- seeded PRNG ----------

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let rnd = mulberry32(1);
const rand = (a: number, b: number) => a + (b - a) * rnd();
const randInt = (a: number, b: number) => Math.floor(rand(a, b + 1));
const chance = (p: number) => rnd() < p;
function gauss(): number {
  const u = Math.max(1e-9, rnd());
  const v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
const deg = (d: number) => (d * Math.PI) / 180;

// ---------- humanizing ----------

interface HumanizeOptions {
  /** Low-frequency perpendicular wobble amplitude, px. */
  wobble: number;
  /** Per-point gaussian jitter, px. */
  jitter: number;
  /** Corner rounding window, px of path. */
  soften: number;
}

/** Moving average over a 1 px-resampled path (rounds sharp corners like a real hand). */
function soften(path: Vec[], windowPx: number): Vec[] {
  const half = Math.max(0, Math.round(windowPx / 2));
  if (half === 0) return path;
  const out: Vec[] = [];
  for (let i = 0; i < path.length; i++) {
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (let j = Math.max(0, i - half); j <= Math.min(path.length - 1, i + half); j++) {
      sx += path[j]!.x;
      sy += path[j]!.y;
      n++;
    }
    out.push({ x: sx / n, y: sy / n });
  }
  return out;
}

function humanize(ideal: Vec[], o: HumanizeOptions): StrokePoint[] {
  const len = pathLength(ideal);
  const dense = soften(resample(ideal, Math.max(2, Math.round(len))), o.soften);

  // Low-frequency wobble: two sines of the arc length, perpendicular to the path.
  const f1 = rand(1, 3);
  const f2 = rand(3, 7);
  const p1 = rand(0, 2 * Math.PI);
  const p2 = rand(0, 2 * Math.PI);
  const a2 = o.wobble * rand(0.2, 0.5);
  const wobbled = dense.map((p, i) => {
    const prev = dense[Math.max(0, i - 2)]!;
    const next = dense[Math.min(dense.length - 1, i + 2)]!;
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const l = Math.hypot(dx, dy) || 1;
    const s = i / Math.max(1, dense.length - 1);
    const off =
      o.wobble * Math.sin(2 * Math.PI * f1 * s + p1) + a2 * Math.sin(2 * Math.PI * f2 * s + p2);
    return { x: p.x + (-dy / l) * off, y: p.y + (dx / l) * off };
  });

  // Uneven pen speed: walk the dense path with a varying step.
  const out: StrokePoint[] = [];
  let t = 1000 + rand(0, 500);
  let i = 0;
  const baseStep = rand(2.5, 6);
  while (i < wobbled.length) {
    const p = wobbled[i]!;
    out.push({
      x: round1(p.x + gauss() * o.jitter),
      y: round1(p.y + gauss() * o.jitter),
      t: Math.round(t),
    });
    const step = Math.max(1, Math.round(baseStep * rand(0.6, 1.5)));
    i += step;
    t += rand(7, 18);
  }
  const last = wobbled[wobbled.length - 1]!;
  const tail = out[out.length - 1]!;
  if (distance(tail, last) > 0.5)
    out.push({ x: round1(last.x), y: round1(last.y), t: Math.round(t) });
  return out;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** Walk a closed loop (given as vertices) from arc fraction `start` for `fraction` of its perimeter. */
function walkLoop(loop: Vec[], start: number, fraction: number, reverse: boolean): Vec[] {
  const verts = reverse ? [...loop].reverse() : loop;
  const closed = [...verts, verts[0]!];
  const total = pathLength(closed);
  const dense = resample(closed, Math.max(8, Math.round(total)));
  const n = dense.length - 1; // last == first
  const startIdx = Math.round(start * n);
  const count = Math.round(fraction * n);
  const out: Vec[] = [];
  for (let k = 0; k <= count; k++) out.push(dense[(startIdx + k) % n]!);
  return out;
}

function closingFraction(): number {
  // negative = gap, positive = overshoot
  return chance(0.5) ? 1 - rand(0, 0.05) : 1 + rand(0, 0.12);
}

function rotateAll(points: Vec[], center: Vec, angle: number): Vec[] {
  return points.map((p) => rotateAround(p, center, angle));
}

// ---------- shapes ----------

function sizeAndAspect(minAspect: number, maxAspect: number): { w: number; h: number } {
  const big = rand(60, 320);
  const aspect = Math.exp(rand(Math.log(minAspect), Math.log(maxAspect)));
  return aspect >= 1
    ? { w: big, h: Math.max(40, big / aspect) }
    : { w: Math.max(40, big * aspect), h: big };
}

function makeClosed(kind: 'rectangle' | 'ellipse' | 'diamond'): Stroke {
  const center = { x: rand(200, 800), y: rand(200, 600) };
  const isCircle = kind === 'ellipse' && chance(0.35);
  const { w, h } = isCircle ? { w: rand(50, 260), h: 0 } : sizeAndAspect(0.4, 2.5);
  const height = isCircle ? w : h;
  const hw = w / 2;
  const hh = height / 2;
  let loop: Vec[];
  if (kind === 'rectangle') {
    loop = [
      { x: center.x - hw, y: center.y - hh },
      { x: center.x + hw, y: center.y - hh },
      { x: center.x + hw, y: center.y + hh },
      { x: center.x - hw, y: center.y + hh },
    ];
  } else if (kind === 'diamond') {
    loop = [
      { x: center.x, y: center.y - hh },
      { x: center.x + hw, y: center.y },
      { x: center.x, y: center.y + hh },
      { x: center.x - hw, y: center.y },
    ];
  } else {
    loop = Array.from({ length: 96 }, (_, k) => {
      const a = (k / 96) * 2 * Math.PI;
      return { x: center.x + hw * Math.cos(a), y: center.y + hh * Math.sin(a) };
    });
  }
  // Rectangles and diamonds usually start at a corner; ellipses anywhere.
  const start = kind === 'ellipse' ? rand(0, 1) : randInt(0, 3) / 4 + rand(-0.02, 0.02);
  let path = walkLoop(loop, (start + 1) % 1, closingFraction(), chance(0.5));
  path = rotateAll(path, center, deg(rand(-10, 10)));
  const size = (w + height) / 2;
  return {
    id: '',
    points: humanize(path, {
      wobble: size * rand(0.005, 0.02),
      jitter: rand(0.3, 1.2),
      soften: kind === 'ellipse' ? 4 : rand(2, Math.min(18, size * 0.12)),
    }),
  };
}

// ---------- open strokes ----------

function dirVec(angle: number): Vec {
  return { x: Math.cos(angle), y: Math.sin(angle) };
}

function bowed(a: Vec, b: Vec, bow: number): Vec[] {
  const n = 24;
  const d = { x: b.x - a.x, y: b.y - a.y };
  const len = Math.hypot(d.x, d.y);
  const nx = -d.y / len;
  const ny = d.x / len;
  return Array.from({ length: n + 1 }, (_, k) => {
    const s = k / n;
    const off = bow * len * 4 * s * (1 - s);
    const p = lerp(a, b, s);
    return { x: p.x + nx * off, y: p.y + ny * off };
  });
}

function makeLine(): Stroke {
  const angle = chance(0.4)
    ? (randInt(0, 7) * Math.PI) / 4 + deg(rand(-6, 6))
    : rand(0, 2 * Math.PI);
  const len = rand(50, 420);
  const a = { x: rand(100, 900), y: rand(100, 700) };
  const b = { x: a.x + Math.cos(angle) * len, y: a.y + Math.sin(angle) * len };
  let path = bowed(a, b, rand(-0.04, 0.04));
  if (chance(0.3)) {
    // small hook when the pen lifts
    const hookDir = dirVec(angle + (chance(0.5) ? 1 : -1) * deg(rand(60, 150)));
    const hl = Math.min(6, len * 0.04);
    path = [...path, { x: b.x + hookDir.x * hl, y: b.y + hookDir.y * hl }];
  }
  return {
    id: '',
    points: humanize(path, { wobble: len * rand(0.002, 0.008), jitter: rand(0.3, 1), soften: 2 }),
  };
}

interface ArrowMeta {
  from: Vec;
  to: Vec;
}

function makeArrow(index: number): { stroke: Stroke; meta: ArrowMeta } {
  const angle = (index % 8) * (Math.PI / 4) + deg(rand(-8, 8));
  const len = rand(80, 380);
  const a = { x: rand(150, 850), y: rand(150, 650) };
  const d = dirVec(angle);
  const tip = { x: a.x + d.x * len, y: a.y + d.y * len };
  const head = rand(12, Math.min(45, len * 0.35));
  const spread = deg(rand(22, 45));
  const back = angle + Math.PI;
  const asym = rand(0.8, 1.2);
  const b1 = {
    x: tip.x + Math.cos(back + spread) * head,
    y: tip.y + Math.sin(back + spread) * head,
  };
  const b2 = {
    x: tip.x + Math.cos(back - spread) * head * asym,
    y: tip.y + Math.sin(back - spread) * head * asym,
  };
  const [h1, h2] = chance(0.5) ? [b1, b2] : [b2, b1];
  const near = (p: Vec) => ({ x: p.x + rand(-2, 2), y: p.y + rand(-2, 2) });
  const shaft = bowed(a, tip, rand(-0.03, 0.03));
  const variant = index % 5; // 0-2: out-and-back twice, 3: triangle head, 4: head drawn first
  let path: Vec[];
  if (variant <= 2) path = [...shaft, h1, near(tip), h2];
  else if (variant === 3) path = [...shaft, h1, h2, near(tip)];
  else path = [h1, tip, h2, near(tip), ...shaft.slice().reverse()];
  return {
    stroke: {
      id: '',
      points: humanize(path, {
        wobble: len * rand(0.002, 0.006),
        jitter: rand(0.3, 0.9),
        soften: rand(1, 3),
      }),
    },
    meta: { from: a, to: tip },
  };
}

function makeArrowhead(index: number): { stroke: Stroke; meta: { tip: Vec } } {
  const angle = (index % 8) * (Math.PI / 4) + deg(rand(-10, 10));
  const tip = { x: rand(100, 900), y: rand(100, 700) };
  const arm = rand(12, 45);
  const spread = deg(rand(20, 50));
  const back = angle + Math.PI;
  const h1 = { x: tip.x + Math.cos(back + spread) * arm, y: tip.y + Math.sin(back + spread) * arm };
  const arm2 = arm * rand(0.75, 1.3);
  const h2 = {
    x: tip.x + Math.cos(back - spread) * arm2,
    y: tip.y + Math.sin(back - spread) * arm2,
  };
  const path = chance(0.5) ? [h1, tip, h2] : [h2, tip, h1];
  return {
    stroke: {
      id: '',
      points: humanize(path, { wobble: arm * 0.01, jitter: rand(0.2, 0.6), soften: rand(1, 3) }),
    },
    meta: { tip },
  };
}

// ---------- unknown ----------

function makeUnknown(index: number): Stroke {
  const origin = { x: rand(150, 800), y: rand(150, 600) };
  const variant = index % 8;
  let path: Vec[] = [];
  let wobble = 1;
  switch (variant) {
    case 0: {
      // scribble: random walk with momentum
      let p = { ...origin };
      let heading = rand(0, 2 * Math.PI);
      const n = randInt(25, 60);
      for (let k = 0; k < n; k++) {
        heading += rand(-1.6, 1.6);
        const step = rand(10, 30);
        p = { x: p.x + Math.cos(heading) * step, y: p.y + Math.sin(heading) * step };
        path.push(p);
      }
      break;
    }
    case 1: {
      // zig-zag
      const segs = randInt(4, 9);
      const amp = rand(20, 70);
      const stepLen = rand(15, 45);
      const rot = rand(0, 2 * Math.PI);
      for (let k = 0; k <= segs; k++) {
        path.push(
          rotateAround(
            { x: origin.x + k * stepLen, y: origin.y + (k % 2 === 0 ? 0 : amp) },
            origin,
            rot,
          ),
        );
      }
      break;
    }
    case 2: {
      // spiral, outward or inward
      const turns = rand(1.6, 3.2);
      const r0 = rand(4, 12);
      const r1 = rand(50, 140);
      const n = 200;
      const dir = chance(0.5) ? 1 : -1;
      for (let k = 0; k <= n; k++) {
        const s = k / n;
        const ang = dir * s * turns * 2 * Math.PI;
        const r = r0 + (r1 - r0) * s;
        path.push({ x: origin.x + r * Math.cos(ang), y: origin.y + r * Math.sin(ang) });
      }
      if (chance(0.5)) path.reverse();
      break;
    }
    case 3: {
      // cursive "eeee"/"llll"-like loops along a baseline (prolate trochoid)
      const loops = randInt(3, 6);
      const a = rand(6, 14);
      const b = a * rand(1.6, 2.6);
      const n = loops * 40;
      for (let k = 0; k <= n; k++) {
        const t = (k / n) * loops * 2 * Math.PI;
        path.push({ x: origin.x + a * t - b * Math.sin(t), y: origin.y - b * (1 - Math.cos(t)) });
      }
      wobble = 0.5;
      break;
    }
    case 4: {
      // wave
      const periods = rand(2, 4);
      const len = rand(150, 400);
      const amp = len / periods / rand(3, 5);
      const rot = rand(0, 2 * Math.PI);
      const n = 120;
      for (let k = 0; k <= n; k++) {
        const s = k / n;
        path.push(
          rotateAround(
            {
              x: origin.x + s * len,
              y: origin.y + amp * Math.sin(s * periods * 2 * Math.PI),
            },
            origin,
            rot,
          ),
        );
      }
      break;
    }
    case 5: {
      // triangle (closed, but not a supported shape)
      const r = rand(50, 150);
      const rot = rand(-0.3, 0.3) + (chance(0.5) ? 0 : Math.PI);
      const loop = [0, 1, 2].map((k) => ({
        x: origin.x + r * Math.cos(rot - Math.PI / 2 + (k * 2 * Math.PI) / 3),
        y: origin.y + r * Math.sin(rot - Math.PI / 2 + (k * 2 * Math.PI) / 3),
      }));
      path = walkLoop(loop, randInt(0, 2) / 3, closingFraction(), chance(0.5));
      break;
    }
    case 6: {
      // open arc ("C" / "U"), about half to three quarters of a circle
      const r = rand(40, 140);
      const startA = rand(0, 2 * Math.PI);
      const sweep = rand(0.9, 1.5) * Math.PI;
      const n = 80;
      for (let k = 0; k <= n; k++) {
        const ang = startA + (k / n) * sweep;
        path.push({ x: origin.x + r * Math.cos(ang), y: origin.y + r * Math.sin(ang) });
      }
      break;
    }
    default: {
      // tiny dot / tick smaller than the recognition threshold
      const s = rand(2, 6);
      path = [
        origin,
        { x: origin.x + s, y: origin.y + rand(-s, s) },
        { x: origin.x + rand(0, s), y: origin.y + s },
      ];
      wobble = 0;
      break;
    }
  }
  return {
    id: '',
    points: humanize(path, { wobble, jitter: variant === 7 ? 0.2 : rand(0.3, 1), soften: 2 }),
  };
}

// ---------- connectors (bent / curved shafts) and scenes ----------

type Port = 'N' | 'E' | 'S' | 'W';
type ShapeName = 'rectangle' | 'ellipse' | 'diamond';

/** Port whose outward normal is `v` (an axis direction). */
function portOf(v: Vec): Port {
  if (Math.abs(v.x) >= Math.abs(v.y)) return v.x > 0 ? 'E' : 'W';
  return v.y > 0 ? 'S' : 'N';
}

const unit = (v: Vec): Vec => {
  const l = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / l, y: v.y / l };
};

/** Round the inner corners of a polyline with quadratic arcs of up to `r` px. */
function roundCorners(points: Vec[], r: number): Vec[] {
  if (points.length < 3 || r <= 0) return points;
  const out: Vec[] = [points[0]!];
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1]!;
    const p = points[i]!;
    const b = points[i + 1]!;
    const ra = Math.min(r, distance(a, p) / 2);
    const rb = Math.min(r, distance(p, b) / 2);
    const s = lerp(p, a, ra / Math.max(1e-9, distance(a, p)));
    const e = lerp(p, b, rb / Math.max(1e-9, distance(p, b)));
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      const u = 1 - t;
      out.push({
        x: u * u * s.x + 2 * u * t * p.x + t * t * e.x,
        y: u * u * s.y + 2 * u * t * p.y + t * t * e.y,
      });
    }
  }
  out.push(points[points.length - 1]!);
  return out;
}

function bezier(p0: Vec, p1: Vec, p2: Vec, p3: Vec, n = 40): Vec[] {
  return Array.from({ length: n + 1 }, (_, k) => {
    const t = k / n;
    const u = 1 - t;
    return {
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    };
  });
}

const CONNECTOR_SHAPES = ['L', 'Z', 'U', 'bend', 'curve', 'S'] as const;
type ConnectorShape = (typeof CONNECTOR_SHAPES)[number];

/**
 * A connector shaft in a canonical frame (start at the origin), the direction it
 * leaves the start and the direction it arrives at the end. `gentle` allows the
 * mild bends (35–55°) that a straight-arrow reading may also accept.
 */
function connectorShaft(shape: ConnectorShape, gentle: boolean): { path: Vec[]; leave: Vec } {
  const a = rand(120, 360);
  switch (shape) {
    case 'L': {
      const b = a * rand(0.45, 1.6);
      return {
        path: [
          { x: 0, y: 0 },
          { x: a, y: 0 },
          { x: a, y: b },
        ],
        leave: { x: 1, y: 0 },
      };
    }
    case 'Z': {
      const b = rand(80, 260);
      const m = a * rand(0.3, 0.7);
      return {
        path: [
          { x: 0, y: 0 },
          { x: m, y: 0 },
          { x: m, y: b },
          { x: a, y: b },
        ],
        leave: { x: 1, y: 0 },
      };
    }
    case 'U': {
      // Down, along, up: both ends point up into their nodes (like the "⊔" bug case).
      const depth = rand(60, 220);
      const width = rand(260, 900);
      const rise = Math.max(70, depth + rand(-20, 60));
      return {
        path: [
          { x: 0, y: 0 },
          { x: rand(-20, 30), y: depth },
          { x: width * rand(0.45, 0.55), y: depth + rand(-15, 25) },
          { x: width, y: depth + rand(-10, 10) },
          { x: width + rand(-35, 10), y: depth - rise },
        ],
        leave: { x: 0, y: 1 },
      };
    }
    case 'bend': {
      // A straight run, then one bend up (like the first bug case).
      const theta = deg(gentle ? rand(35, 55) : rand(60, 85));
      const c = a * rand(0.6, 1.2);
      return {
        path: [
          { x: 0, y: 0 },
          { x: a, y: rand(-10, 25) },
          { x: a + c * Math.cos(theta), y: -c * Math.sin(theta) },
        ],
        leave: { x: 1, y: 0 },
      };
    }
    case 'curve': {
      // One smooth arc that turns 80–130° (or 40–60° when gentle).
      const turn = deg(gentle ? rand(40, 60) : rand(80, 130));
      const len = a * rand(1.2, 2);
      const end = { x: len * Math.cos(turn / 2), y: len * Math.sin(turn / 2) };
      const k = len * rand(0.3, 0.45);
      const arrive = { x: Math.cos(turn), y: Math.sin(turn) };
      return {
        path: bezier(
          { x: 0, y: 0 },
          { x: k, y: 0 },
          { x: end.x - arrive.x * k, y: end.y - arrive.y * k },
          end,
        ),
        leave: { x: 1, y: 0 },
      };
    }
    default: {
      // "S": two smooth bends of opposite sign.
      const b = a * rand(0.8, 1.6) * (chance(0.5) ? 1 : -1);
      const k = a * rand(0.55, 0.8);
      return {
        path: bezier({ x: 0, y: 0 }, { x: k, y: 0 }, { x: a - k, y: b }, { x: a, y: b }),
        leave: { x: 1, y: 0 },
      };
    }
  }
}

const HEAD_STYLES = [
  'end',
  'end-triangle',
  'start',
  'start-tip-first',
  'uneven',
  'barb-tail',
  'none',
  'one-barb',
] as const;
type HeadStyle = (typeof HEAD_STYLES)[number];

interface ConnectorStroke {
  stroke: Stroke;
  /** The ideal shaft (before humanizing). */
  shaft: Vec[];
  /** Shaft start (tail) and end (where the head is, if any). */
  from: Vec;
  to: Vec;
  headed: boolean;
  /** Outward normals of the source and target ports. */
  leave: Vec;
  arrive: Vec;
  shape: ConnectorShape;
}

/** Transform: rotate by k·90° (and mirror y first), then translate. */
function placer(k: number, mirror: boolean, offset: Vec) {
  const rot = (v: Vec): Vec => {
    let p = mirror ? { x: v.x, y: -v.y } : v;
    for (let i = 0; i < k; i++) p = { x: -p.y, y: p.x };
    return p;
  };
  return {
    dir: rot,
    point: (v: Vec): Vec => {
      const p = rot(v);
      return { x: p.x + offset.x, y: p.y + offset.y };
    },
  };
}

function makeConnector(
  shape: ConnectorShape,
  style: HeadStyle,
  gentle: boolean,
  orientation: number,
): ConnectorStroke {
  const base = connectorShaft(shape, gentle);
  const corner = rand(4, 40);
  const ideal = shape === 'curve' || shape === 'S' ? base.path : roundCorners(base.path, corner);
  const place = placer(orientation % 4, orientation >= 4, { x: rand(300, 700), y: rand(250, 600) });
  const shaft = ideal.map(place.point);
  const from = shaft[0]!;
  const tip = shaft[shaft.length - 1]!;
  const prev = shaft[Math.max(0, shaft.length - 4)]!;
  const arriveDir = unit({ x: tip.x - prev.x, y: tip.y - prev.y });
  const back = Math.atan2(-arriveDir.y, -arriveDir.x);
  const size = pathLength(shaft);
  const head = rand(14, Math.min(55, 18 + size * 0.05));
  const spread = deg(rand(22, 45));
  const ratio =
    style === 'uneven' ? rand(0.4, 0.6) : style === 'barb-tail' ? rand(0.3, 0.45) : rand(0.8, 1.2);
  const b1 = {
    x: tip.x + Math.cos(back + spread) * head,
    y: tip.y + Math.sin(back + spread) * head,
  };
  const b2 = {
    x: tip.x + Math.cos(back - spread) * head * ratio,
    y: tip.y + Math.sin(back - spread) * head * ratio,
  };
  const [h1, h2] = style === 'uneven' || style === 'barb-tail' || chance(0.5) ? [b1, b2] : [b2, b1];
  const near = (p: Vec) => ({ x: p.x + rand(-2, 2), y: p.y + rand(-2, 2) });
  const rev = shaft.slice().reverse();
  let path: Vec[];
  switch (style) {
    case 'end':
    case 'uneven':
    case 'barb-tail':
      path = [...shaft, h1, near(tip), h2];
      break;
    case 'end-triangle':
      path = [...shaft, h1, h2, near(tip)];
      break;
    case 'start':
      path = [h1, tip, h2, near(tip), ...rev];
      break;
    case 'start-tip-first':
      path = [tip, h1, near(tip), h2, near(tip), ...rev];
      break;
    case 'one-barb':
      path = [...shaft, h1];
      break;
    default:
      path = shaft;
  }
  const stroke: Stroke = {
    id: '',
    points: humanize(path, {
      // Capped: the generator's wobble follows the path normal, which flips at the
      // tip and would draw a loop there as big as the wobble.
      wobble: Math.min(3, size * rand(0.002, 0.007)),
      jitter: rand(0.3, 1.1),
      soften: rand(1, 3),
    }),
  };
  return {
    stroke,
    shaft,
    from,
    to: tip,
    headed: style !== 'none',
    leave: unit(place.dir(base.leave)),
    arrive: arriveDir,
    shape,
  };
}

interface SceneNode {
  id: string;
  shape: ShapeName;
  bounds: { x: number; y: number; width: number; height: number };
}

export interface SceneFixture {
  id: string;
  /** What the scene checks, e.g. "U/start-tip-first". */
  note: string;
  nodes: SceneNode[];
  strokes: Stroke[];
  expect:
    | {
        type: 'edge';
        source: string;
        target: string;
        directed: boolean;
        sourcePort: Port;
        targetPort: Port;
      }
    | { type: 'free' };
}

/** A node whose `port` (outward normal `out`, an axis) sits at `p`. */
function nodeAt(id: string, p: Vec, out: Vec, shape?: ShapeName): SceneNode {
  const w = rand(110, 260);
  const h = rand(70, 180);
  const o = portOf(out);
  const lateral = rand(-0.12, 0.12);
  // Put the port at `p`, with a small sideways shift of the node.
  const cx = o === 'E' ? p.x - w / 2 : o === 'W' ? p.x + w / 2 : p.x + lateral * w;
  const cy = o === 'S' ? p.y - h / 2 : o === 'N' ? p.y + h / 2 : p.y + lateral * h;
  return {
    id,
    shape: shape ?? (['rectangle', 'ellipse', 'diamond'] as const)[randInt(0, 2)]!,
    bounds: { x: round1(cx - w / 2), y: round1(cy - h / 2), width: round1(w), height: round1(h) },
  };
}

function overlaps(a: SceneNode['bounds'], b: SceneNode['bounds'], pad = 30): boolean {
  return (
    a.x < b.x + b.width + pad &&
    b.x < a.x + a.width + pad &&
    a.y < b.y + b.height + pad &&
    b.y < a.y + a.height + pad
  );
}

/**
 * Move the stroke's start / end off the port by a random distance along the port
 * normal (− = inside the node), fading the shift over the nearest ~15 points so
 * the stroke does not get an artificial hook.
 */
function nudgeEnds(points: StrokePoint[], startOut: Vec | null, endOut: Vec | null): void {
  const fade = Math.min(15, Math.floor(points.length / 3));
  const shift = (idx: (k: number) => number, out: Vec, d: number) => {
    for (let k = 0; k < fade; k++) {
      const i = idx(k);
      const w = 1 - k / fade;
      const p = points[i]!;
      points[i] = { ...p, x: round1(p.x + out.x * d * w), y: round1(p.y + out.y * d * w) };
    }
  };
  if (startOut) shift((k) => k, startOut, rand(-12, 14));
  if (endOut) shift((k) => points.length - 1 - k, endOut, rand(-10, 12));
}

/** One-stroke connector scenes, or two-stroke ones (headless shaft, then a "V"). */
function makeConnectorScene(index: number, twoStroke: boolean): SceneFixture | null {
  const shape = CONNECTOR_SHAPES[index % CONNECTOR_SHAPES.length]!;
  const style: HeadStyle = twoStroke ? 'none' : HEAD_STYLES[index % HEAD_STYLES.length]!;
  const gentle = !twoStroke && index % 5 === 0;
  const c = makeConnector(shape, style, gentle, randInt(0, 7));
  // The stroke leaves `a` through the port facing `leave`, enters `b` against `arrive`.
  const srcOut = c.leave;
  const tgtOut = { x: -c.arrive.x, y: -c.arrive.y };
  const a = nodeAt('a', c.from, axis(srcOut));
  const b = nodeAt('b', c.to, axis(tgtOut));
  if (overlaps(a.bounds, b.bounds)) return null;
  const strokes = [c.stroke];
  // Head-first strokes start at the tip: the shaft end next to the target.
  const startsAtTip = style === 'start' || style === 'start-tip-first';
  if (startsAtTip) nudgeEnds(c.stroke.points, null, axis(srcOut));
  else nudgeEnds(c.stroke.points, axis(srcOut), style === 'none' ? axis(tgtOut) : null);
  let source = 'a';
  let target = 'b';
  let directed = c.headed;
  let sourcePort = portOf(axis(srcOut));
  let targetPort = portOf(axis(tgtOut));
  if (twoStroke) {
    // The "V" at the end (pointing into b) or, every third scene, at the start (into a).
    const atStart = index % 3 === 2;
    const tip = atStart ? c.from : c.to;
    const into = atStart ? c.leave : c.arrive;
    const dir = atStart ? { x: -into.x, y: -into.y } : into;
    const back = Math.atan2(-dir.y, -dir.x);
    const arm = rand(14, 40);
    const spread = deg(rand(22, 45));
    const v1 = {
      x: tip.x + Math.cos(back + spread) * arm,
      y: tip.y + Math.sin(back + spread) * arm,
    };
    const v2 = {
      x: tip.x + Math.cos(back - spread) * arm * rand(0.8, 1.2),
      y: tip.y + Math.sin(back - spread) * arm * rand(0.8, 1.2),
    };
    const vTip = { x: tip.x + rand(-4, 4), y: tip.y + rand(-4, 4) };
    const v = humanize(chance(0.5) ? [v1, vTip, v2] : [v2, vTip, v1], {
      wobble: arm * 0.01,
      jitter: rand(0.2, 0.6),
      soften: rand(1, 3),
    });
    const shaftEnd = c.stroke.points[c.stroke.points.length - 1]!.t;
    const shift = shaftEnd + Math.round(rand(150, 1100)) - v[0]!.t;
    strokes.push({ id: '', points: v.map((p) => ({ ...p, t: p.t + shift })) });
    directed = true;
    if (atStart) {
      [source, target] = ['b', 'a'];
      [sourcePort, targetPort] = [targetPort, sourcePort];
    }
  }
  return {
    id: '',
    note: `${shape}/${twoStroke ? 'two-stroke' : style}${gentle ? '/gentle' : ''}`,
    nodes: [a, b],
    strokes,
    expect: { type: 'edge', source, target, directed, sourcePort, targetPort },
  };
}

/** Snap a direction to the nearest axis. */
function axis(v: Vec): Vec {
  return Math.abs(v.x) >= Math.abs(v.y)
    ? { x: Math.sign(v.x) || 1, y: 0 }
    : { x: 0, y: Math.sign(v.y) || 1 };
}

/** Hard negatives: scribbles, zig-zags, waves, spirals and loops that start and end on nodes. */
function makeNegativeScene(index: number): SceneFixture | null {
  const variant = index % 6;
  const path: Vec[] = [];
  const origin = { x: rand(300, 600), y: rand(300, 500) };
  let note: string;
  switch (variant) {
    case 0: {
      note = 'scribble';
      let p = { ...origin };
      let heading = rand(0, 2 * Math.PI);
      for (let k = 0; k < randInt(25, 50); k++) {
        heading += rand(-1.6, 1.6);
        const step = rand(12, 30);
        p = { x: p.x + Math.cos(heading) * step, y: p.y + Math.sin(heading) * step };
        path.push(p);
      }
      break;
    }
    case 1: {
      note = 'zig-zag';
      const segs = randInt(5, 9);
      const amp = rand(30, 80);
      const stepLen = rand(30, 60);
      for (let k = 0; k <= segs; k++)
        path.push({ x: origin.x + k * stepLen, y: origin.y + (k % 2 === 0 ? 0 : amp) });
      break;
    }
    case 2: {
      note = 'wave';
      const periods = rand(2.5, 4);
      const len = rand(250, 500);
      const amp = len / periods / rand(3, 4.5);
      for (let k = 0; k <= 120; k++) {
        const s = k / 120;
        path.push({
          x: origin.x + s * len,
          y: origin.y + amp * Math.sin(s * periods * 2 * Math.PI),
        });
      }
      break;
    }
    case 3: {
      note = 'spiral';
      const turns = rand(1.8, 3);
      const r1 = rand(80, 160);
      for (let k = 0; k <= 200; k++) {
        const s = k / 200;
        const ang = s * turns * 2 * Math.PI;
        const r = 8 + (r1 - 8) * s;
        path.push({ x: origin.x + r * Math.cos(ang), y: origin.y + r * Math.sin(ang) });
      }
      break;
    }
    case 4: {
      note = 'loops';
      const loops = randInt(3, 6);
      const a = rand(10, 18);
      const b = a * rand(1.6, 2.6);
      const n = loops * 40;
      for (let k = 0; k <= n; k++) {
        const t = (k / n) * loops * 2 * Math.PI;
        path.push({ x: origin.x + a * t - b * Math.sin(t), y: origin.y - b * (1 - Math.cos(t)) });
      }
      break;
    }
    default: {
      // A "U" that starts and ends on the same node: no self-loops.
      note = 'same-node U';
      const w = rand(140, 260);
      const node: SceneNode = {
        id: 'a',
        shape: 'rectangle',
        bounds: {
          x: round1(origin.x - 20),
          y: round1(origin.y - 120),
          width: round1(w + 40),
          height: 120,
        },
      };
      const depth = rand(60, 160);
      const ideal = roundCorners(
        [
          { x: origin.x, y: origin.y - 5 },
          { x: origin.x, y: origin.y + depth },
          { x: origin.x + w, y: origin.y + depth },
          { x: origin.x + w, y: origin.y - 5 },
        ],
        rand(5, 30),
      );
      const stroke = { id: '', points: humanize(ideal, { wobble: 2, jitter: 0.6, soften: 2 }) };
      return { id: '', note, nodes: [node], strokes: [stroke], expect: { type: 'free' } };
    }
  }
  const points = humanize(path, { wobble: 1, jitter: rand(0.3, 1), soften: 2 });
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const outA = axis({
    x: first.x - points[Math.min(5, points.length - 1)]!.x,
    y: first.y - points[Math.min(5, points.length - 1)]!.y,
  });
  const outB = axis({
    x: last.x - points[Math.max(0, points.length - 6)]!.x,
    y: last.y - points[Math.max(0, points.length - 6)]!.y,
  });
  const a = nodeAt('a', first, { x: -outA.x, y: -outA.y });
  const b = nodeAt('b', last, { x: -outB.x, y: -outB.y });
  if (overlaps(a.bounds, b.bounds, 0)) return null;
  return { id: '', note, nodes: [a, b], strokes: [{ id: '', points }], expect: { type: 'free' } };
}

/** Per-stroke connector samples (clear bends only), labelled 'path'. */
function makePathSample(index: number): { stroke: Stroke; meta: Record<string, Vec> } {
  const shape = CONNECTOR_SHAPES[index % CONNECTOR_SHAPES.length]!;
  const style = HEAD_STYLES[Math.floor(index / CONNECTOR_SHAPES.length) % HEAD_STYLES.length]!;
  // Clear bends only: a nearly straight shaft is (correctly) read as a line / arrow.
  let c = makeConnector(shape, style, false, randInt(0, 7));
  for (let k = 0; k < 200 && distance(c.from, c.to) / pathLength(c.shaft) > 0.86; k++)
    c = makeConnector(shape, style, false, randInt(0, 7));
  const meta: Record<string, Vec> = { from: roundVec(c.from), to: roundVec(c.to) };
  if (c.headed) meta.head = roundVec(c.to);
  return { stroke: c.stroke, meta };
}

/** Per-stroke hard negatives drawn at connector scale: must stay 'unknown'. */
function makeHardNegative(index: number): Stroke {
  // Variants 0-4 only: the same-node "U" (5) is a scene-only case.
  const variant = index % 5;
  for (let k = 0; k < 1000; k++) {
    const s = makeNegativeScene(variant + 6 * k);
    if (s) return s.strokes[0]!;
  }
  throw new Error(`no hard negative for variant ${variant}`);
}

function buildScenes(
  count: number,
  make: (i: number) => SceneFixture | null,
  prefix: string,
): SceneFixture[] {
  const out: SceneFixture[] = [];
  for (let i = 0; out.length < count; i++) {
    if (i > count * 50) throw new Error(`${prefix}: too many rejected scenes`);
    const s = make(i);
    if (!s) continue;
    const n = String(out.length + 1).padStart(2, '0');
    s.id = `${prefix}-${n}`;
    s.strokes = s.strokes.map((st, k) => ({ ...st, id: `${prefix}-${n}-${k + 1}` }));
    out.push(s);
  }
  return out;
}

/** All connector scenes: one-stroke, two-stroke and hard negatives. */
export function buildSceneFixtures(seedBase = 0, scale = 1): SceneFixture[] {
  rnd = mulberry32(seedBase + 700);
  const one = buildScenes(
    Math.round(96 * scale),
    (i) => makeConnectorScene(i, false),
    'scene-connector',
  );
  rnd = mulberry32(seedBase + 710);
  const two = buildScenes(
    Math.round(30 * scale),
    (i) => makeConnectorScene(i, true),
    'scene-two-stroke',
  );
  rnd = mulberry32(seedBase + 720);
  const neg = buildScenes(Math.round(36 * scale), makeNegativeScene, 'scene-negative');
  return [...one, ...two, ...neg];
}

// ---------- output ----------

export interface Fixture {
  /** File name stem; default `synthetic-<expected>`. */
  name?: string;
  expected: RecognitionLabel;
  strokes: Stroke[];
  meta?: Array<Record<string, Vec>>;
}

function withIds(kind: string, strokes: Stroke[]): Stroke[] {
  return strokes.map((s, i) => ({ ...s, id: `syn-${kind}-${String(i + 1).padStart(2, '0')}` }));
}

/** Build all fixtures. `seedBase` changes the random draw; `perKind` scales the sample count. */
export function buildFixtures(seedBase = 0, perKind = 24): Fixture[] {
  const PER_KIND = perKind;
  const fixtures: Fixture[] = [];
  const kinds = ['rectangle', 'ellipse', 'diamond'] as const;
  kinds.forEach((kind, k) => {
    rnd = mulberry32(seedBase + 100 + k);
    fixtures.push({
      expected: kind,
      strokes: withIds(
        kind,
        Array.from({ length: PER_KIND }, () => makeClosed(kind)),
      ),
    });
  });

  rnd = mulberry32(seedBase + 200);
  fixtures.push({
    expected: 'line',
    strokes: withIds('line', Array.from({ length: PER_KIND }, makeLine)),
  });

  rnd = mulberry32(seedBase + 300);
  const arrows = Array.from({ length: Math.round(PER_KIND * 1.34) }, (_, i) => makeArrow(i));
  fixtures.push({
    expected: 'arrow',
    strokes: withIds(
      'arrow',
      arrows.map((a) => a.stroke),
    ),
    meta: arrows.map((a) => ({ from: roundVec(a.meta.from), to: roundVec(a.meta.to) })),
  });

  rnd = mulberry32(seedBase + 400);
  const heads = Array.from({ length: PER_KIND }, (_, i) => makeArrowhead(i));
  fixtures.push({
    expected: 'arrowhead',
    strokes: withIds(
      'arrowhead',
      heads.map((h) => h.stroke),
    ),
    meta: heads.map((h) => ({ tip: roundVec(h.meta.tip) })),
  });

  rnd = mulberry32(seedBase + 500);
  fixtures.push({
    expected: 'unknown',
    strokes: withIds(
      'unknown',
      Array.from({ length: Math.round(PER_KIND * 1.67) }, (_, i) => makeUnknown(i)),
    ),
  });

  // Added with bent connectors; own seeds, so the files above stay byte-identical.
  rnd = mulberry32(seedBase + 600);
  const paths = Array.from({ length: PER_KIND * 4 }, (_, i) => makePathSample(i));
  fixtures.push({
    expected: 'path',
    strokes: withIds(
      'path',
      paths.map((p) => p.stroke),
    ),
    meta: paths.map((p) => p.meta),
  });

  rnd = mulberry32(seedBase + 610);
  fixtures.push({
    name: 'synthetic-unknown-hard',
    expected: 'unknown',
    strokes: withIds(
      'unknown-hard',
      Array.from({ length: PER_KIND * 2 }, (_, i) => makeHardNegative(i)),
    ),
  });
  return fixtures;
}

const roundVec = (v: Vec): Vec => ({ x: round1(v.x), y: round1(v.y) });

function writeFixtures(): void {
  const outDir = join(
    dirname(fileURLToPath(import.meta.url)),
    '..',
    'tests',
    'fixtures',
    'strokes',
  );
  mkdirSync(outDir, { recursive: true });
  for (const f of buildFixtures()) {
    const { name, ...data } = f;
    const file = join(outDir, `${name ?? `synthetic-${f.expected}`}.json`);
    writeFileSync(file, JSON.stringify(data) + '\n');
    console.log(`${file}: ${f.strokes.length} strokes`);
  }
  const sceneDir = join(outDir, '..', 'scenes');
  mkdirSync(sceneDir, { recursive: true });
  const scenes = buildSceneFixtures();
  const sceneFile = join(sceneDir, 'synthetic-connectors.json');
  writeFileSync(sceneFile, JSON.stringify({ scenes }) + '\n');
  console.log(`${sceneFile}: ${scenes.length} scenes`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) writeFixtures();
