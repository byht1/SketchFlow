import { describe, expect, it } from 'vitest';
import { addNode, createEdge, emptyDiagram } from '../../src/model';
import type { DiagramNode, ShapeKind } from '../../src/model';
import { bindEdge, endPort } from '../../src/model/binding';
import { distanceToOutline } from '../../src/model/shapeGeometry';
import { parallelogramSlant, cylinderCap } from '../../src/model/shapeOutline';
import {
  PORTS,
  choosePort,
  isPort,
  nearestPort,
  portDirection,
  portPoint,
} from '../../src/model/ports';
import { SHAPE_KINDS } from '../../src/model/shapeKinds';

const node = (shape: ShapeKind, x = 100, y = 50, width = 120, height = 80): DiagramNode => ({
  id: `n-${shape}`,
  shape,
  bounds: { x, y, width, height },
  label: '',
});

describe('portPoint', () => {
  it.each(SHAPE_KINDS)('puts all four ports of a %s on its outline', (shape) => {
    const n = node(shape);
    for (const port of PORTS)
      expect(distanceToOutline(n, portPoint(n, port)), `${shape} ${port}`).toBeLessThan(0.5);
  });

  it.each(SHAPE_KINDS)('puts the ports of a %s on the matching side of its center', (shape) => {
    const n = node(shape);
    const c = { x: 160, y: 90 };
    expect(portPoint(n, 'N').y).toBeLessThan(c.y);
    expect(portPoint(n, 'S').y).toBeGreaterThan(c.y);
    expect(portPoint(n, 'E').x).toBeGreaterThan(c.x);
    expect(portPoint(n, 'W').x).toBeLessThan(c.x);
    // Each port leaves the shape along its outward direction.
    for (const port of PORTS) {
      const p = portPoint(n, port);
      const dir = portDirection(port);
      const out = { x: p.x + dir.x * 2, y: p.y + dir.y * 2 };
      expect(distanceToOutline(n, out), `${shape} ${port}`).toBeGreaterThan(0.5);
    }
  });

  it('uses side midpoints for rectangles, rounded rectangles, ellipses and diamonds', () => {
    for (const shape of ['rectangle', 'rounded', 'ellipse', 'diamond'] as const) {
      const n = node(shape);
      expect(portPoint(n, 'N')).toEqual({ x: 160, y: 50 });
      expect(portPoint(n, 'E')).toEqual({ x: 220, y: 90 });
      expect(portPoint(n, 'S')).toEqual({ x: 160, y: 130 });
      expect(portPoint(n, 'W')).toEqual({ x: 100, y: 90 });
    }
  });

  it('uses the top of the top cap and the bottom of the bottom cap for cylinders', () => {
    const n = node('cylinder');
    expect(cylinderCap(n.bounds)).toBeGreaterThan(0);
    expect(portPoint(n, 'N')).toEqual({ x: 160, y: 50 });
    expect(portPoint(n, 'S')).toEqual({ x: 160, y: 130 });
    expect(portPoint(n, 'E')).toEqual({ x: 220, y: 90 });
  });

  it('uses the midpoints of the edges of a parallelogram', () => {
    const n = node('parallelogram');
    const s = parallelogramSlant(n.bounds);
    expect(portPoint(n, 'N')).toEqual({ x: 100 + (120 + s) / 2, y: 50 });
    expect(portPoint(n, 'S')).toEqual({ x: 100 + (120 - s) / 2, y: 130 });
    expect(portPoint(n, 'E')).toEqual({ x: 220 - s / 2, y: 90 });
    expect(portPoint(n, 'W')).toEqual({ x: 100 + s / 2, y: 90 });
  });

  it('knows its ports', () => {
    expect(PORTS).toEqual(['N', 'E', 'S', 'W']);
    expect(isPort('E')).toBe(true);
    expect(isPort('NE')).toBe(false);
    expect(isPort(undefined)).toBe(false);
    expect(portDirection('N')).toEqual({ x: 0, y: -1 });
    expect(portDirection('W')).toEqual({ x: -1, y: 0 });
  });
});

describe('port snapping', () => {
  const n = node('rectangle'); // 100..220 × 50..130

  it('picks the port nearest to a point outside the node', () => {
    expect(nearestPort(n, { x: 150, y: 30 })).toBe('N');
    expect(nearestPort(n, { x: 240, y: 100 })).toBe('E');
    expect(choosePort(n, { x: 170, y: 145 }, { x: 900, y: 90 })).toBe('S');
  });

  it('picks the port facing the other end when the point is inside the node', () => {
    // The nearest port to (205, 60) is E; the other end is far below.
    expect(nearestPort(n, { x: 205, y: 60 })).toBe('E');
    expect(choosePort(n, { x: 205, y: 60 }, { x: 160, y: 400 })).toBe('S');
    expect(choosePort(n, { x: 160, y: 90 }, { x: -300, y: 100 })).toBe('W');
  });

  it('binds a drawn edge to the snapped ports of both nodes', () => {
    const a = { ...node('rectangle', 0, 0, 100, 60), id: 'a' };
    const b = { ...node('rectangle', 0, 200, 100, 60), id: 'b' };
    const d = addNode(addNode(emptyDiagram(), a), b);
    // From inside a (deep) to just above b.
    const e = bindEdge(d, createEdge({ x: 80, y: 10 }, { x: 40, y: 190 }, true));
    expect(e.source).toMatchObject({ nodeId: 'a', port: 'S' });
    expect(e.target).toMatchObject({ nodeId: 'b', port: 'N' });
    expect(e.source.portLocked).toBeUndefined();
    expect(e.target.portLocked).toBeUndefined();
  });

  it('locks a port only when the end was dropped on its dot (lockOnDot)', () => {
    const a = { ...node('rectangle', 0, 0, 100, 60), id: 'a' };
    const b = { ...node('rectangle', 300, 0, 100, 60), id: 'b' };
    const d = addNode(addNode(emptyDiagram(), a), b);
    const e = bindEdge(d, createEdge({ x: 50, y: 30 }, { x: 302, y: 33 }, true), {
      lockOnDot: true,
    });
    expect(e.source).toMatchObject({ nodeId: 'a', port: 'E' });
    expect(e.source.portLocked).toBeUndefined();
    expect(e.target).toMatchObject({ nodeId: 'b', port: 'W', portLocked: true });
  });

  it('falls back to the port facing the other end for data without a port', () => {
    const a = { ...node('rectangle', 0, 0, 100, 60), id: 'a' };
    const b = { ...node('rectangle', 400, 0, 100, 60), id: 'b' };
    const d = addNode(addNode(emptyDiagram(), a), b);
    const e = createEdge({ x: 0, y: 0 }, { x: 0, y: 0 }, true);
    const bound = {
      ...e,
      source: { nodeId: 'a', point: { x: 0, y: 0 } },
      target: { nodeId: 'b', point: { x: 0, y: 0 } },
    };
    expect(endPort(d, bound, 'source')).toBe('E');
    expect(endPort(d, bound, 'target')).toBe('W');
    expect(endPort(d, createEdge({ x: 0, y: 0 }, { x: 1, y: 1 }, true), 'source')).toBeNull();
  });
});
