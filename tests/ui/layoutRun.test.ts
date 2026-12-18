import { describe, expect, it } from 'vitest';
import { emptyDiagram } from '../../src/model';
import { hasNodes, layoutOutcome } from '../../src/ui/layoutRun';
import { diagram, node } from '../layout/fixtures';

describe('layoutOutcome', () => {
  const started = diagram([node('a', 'rectangle', 0, 0)]);
  const result = diagram([node('a', 'rectangle', 8, 8)]);

  it('applies a fresh result', () => {
    expect(layoutOutcome(started, started, result)).toBe('apply');
  });

  it('ignores a result after the diagram changed', () => {
    const changed = { ...started };
    expect(layoutOutcome(started, changed, result)).toBe('stale');
  });

  it('ignores a result while the user draws or drags', () => {
    expect(layoutOutcome(started, started, result, true)).toBe('stale');
  });

  it('skips a result that changes nothing', () => {
    expect(layoutOutcome(started, started, started)).toBe('noop');
  });
});

describe('hasNodes', () => {
  it('is false for an empty diagram', () => {
    expect(hasNodes(emptyDiagram())).toBe(false);
    expect(hasNodes(diagram([node('a', 'ellipse', 0, 0)]))).toBe(true);
  });
});
