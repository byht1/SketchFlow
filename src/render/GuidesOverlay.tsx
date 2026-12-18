import type { Rect } from '../geometry/types.ts';
import type { Axis, GapSegment, SnapGuides } from '../ui/guides.ts';

/** Half the length of an end tick and of a mark cross (px). */
const TICK = 4;
const MARK = 3;
/** Distance of a same-size dimension line from its box (px). */
const SIZE_OFFSET = 16;

/** Point on an axis line: `along` on the axis, `across` perpendicular to it. */
const pt = (axis: Axis, along: number, across: number) =>
  axis === 'x' ? `${along} ${across}` : `${across} ${along}`;

/** A segment along `axis` from `from` to `to` at `at`, with end ticks across it. */
const measurePath = (axis: Axis, from: number, to: number, at: number) =>
  `M${pt(axis, from, at)} L${pt(axis, to, at)}` +
  ` M${pt(axis, from, at - TICK)} L${pt(axis, from, at + TICK)}` +
  ` M${pt(axis, to, at - TICK)} L${pt(axis, to, at + TICK)}`;

const formatSize = (v: number) => String(Math.round(v));

/** A rounded label with `text`, centered at (cx, cy). */
function Pill({ cx, cy, text }: { cx: number; cy: number; text: string }) {
  const w = 8 + text.length * 6.4;
  const h = 15;
  return (
    <g className="sf-guide-label">
      <rect x={cx - w / 2} y={cy - h / 2} width={w} height={h} rx={h / 2} />
      <text x={cx} y={cy} dy="0.35em" textAnchor="middle">
        {text}
      </text>
    </g>
  );
}

/** Center of a gap segment, as (x, y). */
const segmentCenter = (axis: Axis, s: GapSegment) => {
  const along = (s.from + s.to) / 2;
  return axis === 'x' ? { cx: along, cy: s.at } : { cx: s.at, cy: along };
};

/** The dimension line of a box's width (below it) or height (right of it). */
function sizeLine(axis: Axis, r: Rect) {
  if (axis === 'x') {
    const at = r.y + r.height + SIZE_OFFSET;
    return { d: measurePath('x', r.x, r.x + r.width, at), cx: r.x + r.width / 2, cy: at };
  }
  const at = r.x + r.width + SIZE_OFFSET;
  return { d: measurePath('y', r.y, r.y + r.height, at), cx: at, cy: r.y + r.height / 2 };
}

/**
 * Smart alignment guides while a box is moved, resized or placed: guide lines
 * with crosses at the aligned points, equal gaps with their length, and equal
 * sizes. Drawn above everything; never receives pointer events.
 */
export function GuidesOverlay({ guides }: { guides: SnapGuides | null }) {
  if (!guides) return null;
  return (
    <g className="sf-guides" pointerEvents="none">
      {guides.guides.map((g) => (
        <g key={`${g.axis}:${g.pos}`}>
          <path
            className="sf-guide-line"
            d={`M${pt(g.axis, g.pos, g.from)} L${pt(g.axis, g.pos, g.to)}`}
          />
          {g.marks.length > 0 && (
            <path
              className="sf-guide-mark"
              d={g.marks
                .map((m) => {
                  const [x, y] = g.axis === 'x' ? [g.pos, m] : [m, g.pos];
                  return `M${x - MARK} ${y - MARK} L${x + MARK} ${y + MARK} M${x - MARK} ${y + MARK} L${x + MARK} ${y - MARK}`;
                })
                .join(' ')}
            />
          )}
        </g>
      ))}
      {guides.spacings.map((s, i) => (
        <g key={`gap:${s.axis}:${i}`} className="sf-guide-gap">
          {s.segments.map((seg) => (
            <path
              key={`${seg.from}:${seg.at}`}
              className="sf-guide-line"
              d={measurePath(s.axis, seg.from, seg.to, seg.at)}
            />
          ))}
          {s.segments.map((seg) => (
            <Pill
              key={`l${seg.from}:${seg.at}`}
              {...segmentCenter(s.axis, seg)}
              text={formatSize(s.gap)}
            />
          ))}
        </g>
      ))}
      {guides.sizes.map((m) => (
        <g key={`size:${m.axis}`} className="sf-guide-size">
          {m.rects.map((r, i) => {
            const line = sizeLine(m.axis, r);
            return (
              <g key={i}>
                <path className="sf-guide-line" d={line.d} />
                <Pill cx={line.cx} cy={line.cy} text={formatSize(m.size)} />
              </g>
            );
          })}
        </g>
      ))}
    </g>
  );
}
