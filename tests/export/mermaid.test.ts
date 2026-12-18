import { describe, expect, it } from 'vitest';
import { mermaidText, readingOrder, toMermaid } from '../../src/export';
import { emptyDiagram } from '../../src/model';
import { diagram, edge, node } from '../layout/fixtures';
import { sample } from './sample';

describe('toMermaid', () => {
  it('writes a flowchart with shapes, ordered ids and edges', () => {
    expect(toMermaid(sample())).toBe(
      [
        'flowchart TD',
        '  n1["Start #lt;#amp;#gt; #quot;go#quot;"]',
        '  n2(["It\'s<br>fine"])',
        '  n3{"ok?"}',
        '  n1 -->|"yes #amp; no"| n2',
        '  n1 ---|"side"| n3',
        '  %% skipped: 1 unconnected edge(s), 1 free stroke(s)',
        '',
      ].join('\n'),
    );
  });

  it('uses LR for left-to-right diagrams', () => {
    const d = { ...emptyDiagram(), settings: { direction: 'RIGHT' as const, autoLayout: false } };
    expect(toMermaid(d)).toBe('flowchart LR\n');
  });

  it('gives empty labels a blank text and plain arrows no label', () => {
    const d = diagram(
      [node('x', 'rectangle', 0, 0), node('y', 'rectangle', 0, 200)],
      [edge('e', 'x', 'y')],
    );
    expect(toMermaid(d)).toBe('flowchart TD\n  n1[" "]\n  n2[" "]\n  n1 --> n2\n');
  });

  it('orders edges by source then target id, not by insertion', () => {
    const d = diagram(
      [
        node('p', 'rectangle', 0, 0),
        node('q', 'rectangle', 0, 200),
        node('r', 'rectangle', 300, 200),
      ],
      [edge('late', 'q', 'r'), edge('early', 'p', 'r'), edge('first', 'p', 'q')],
    );
    expect(
      toMermaid(d)
        .split('\n')
        .filter((l) => l.includes('-->')),
    ).toEqual(['  n1 --> n2', '  n1 --> n3', '  n2 --> n3']);
  });
});

describe('mermaid helpers', () => {
  it('escapes quotes, hashes, angle brackets and pipes', () => {
    expect(mermaidText('a "b" #1 <x> | y & z')).toBe(
      'a #quot;b#quot; #35;1 #lt;x#gt; #124; y #amp; z',
    );
    expect(mermaidText('  ')).toBe(' ');
  });

  it('reads nodes top to bottom, then left to right', () => {
    const d = diagram([
      node('right', 'rectangle', 300, 0),
      node('below', 'rectangle', 0, 200),
      node('left', 'rectangle', 0, 0),
    ]);
    expect(readingOrder(d).map((n) => n.id)).toEqual(['left', 'right', 'below']);
  });
});
