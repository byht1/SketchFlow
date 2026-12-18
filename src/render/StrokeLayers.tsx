import type { Vec } from '../geometry/types.ts';
import { smoothPath } from './paths.ts';

/** The stroke being drawn right now. */
export function LiveStroke({ points }: { points: readonly Vec[] | null }) {
  if (!points || points.length === 0) return null;
  return <path className="sf-live" d={smoothPath(points)} />;
}

export interface Ghost {
  id: string;
  points: Vec[];
}

/** Raw strokes that fade out while their clean replacement fades in. */
export function Ghosts({ ghosts, onDone }: { ghosts: Ghost[]; onDone: (id: string) => void }) {
  return (
    <g>
      {ghosts.map((g) => (
        <path
          key={g.id}
          className="sf-ghost"
          d={smoothPath(g.points)}
          onAnimationEnd={() => onDone(g.id)}
        />
      ))}
    </g>
  );
}

/** Light dot grid filling the canvas. */
export function DotGrid() {
  return (
    <>
      <defs>
        <pattern id="sf-dots" width="24" height="24" patternUnits="userSpaceOnUse">
          <circle cx="12" cy="12" r="1" className="sf-dot" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#sf-dots)" />
    </>
  );
}
