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

// ---------- output ----------

export interface Fixture {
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
    const file = join(outDir, `synthetic-${f.expected}.json`);
    writeFileSync(file, JSON.stringify(f) + '\n');
    console.log(`${file}: ${f.strokes.length} strokes`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) writeFixtures();
