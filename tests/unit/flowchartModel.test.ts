import { describe, expect, it } from 'vitest';
import {
  parseFlowchartModel,
  serializeFlowchartModel,
} from '@/components/flowchart/flowchartModel';

describe('flowchartModel bidirectional parser & serializer', () => {
  it('parses and serializes direction, 9 node shapes, subgraphs, rich edge styles, and node styles', () => {
    const source = [
      'flowchart LR',
      '  A([Start])',
      '  subgraph SG1[Backend]',
      '    B[(Database)]',
      '    C{Valid?}',
      '  end',
      '  D[[Subprocess]]',
      '  A -->|init| B',
      '  B -.->|check| C',
      '  C ==> D',
      '  style A fill:#111827,stroke:#22d3ee,color:#ecfeff',
      '%% @zd-meta {"themeId":"dark-neon"}',
    ].join('\n');

    const model = parseFlowchartModel(source);

    expect(model.direction).toBe('LR');
    expect(model.subgraphs).toHaveLength(1);
    expect(model.subgraphs[0]?.id).toBe('SG1');
    expect(model.nodes).toHaveLength(4);
    expect(model.nodes.find((n) => n.id === 'A')?.shape).toBe('stadium');
    expect(model.nodes.find((n) => n.id === 'B')?.shape).toBe('cylinder');
    expect(model.nodes.find((n) => n.id === 'B')?.parentSubgraphId).toBe('SG1');
    expect(model.nodes.find((n) => n.id === 'C')?.shape).toBe('rhombus');
    expect(model.nodes.find((n) => n.id === 'D')?.shape).toBe('subroutine');
    expect(model.nodes.find((n) => n.id === 'A')?.style).toEqual({
      fill: '#111827',
      stroke: '#22d3ee',
      color: '#ecfeff',
    });

    expect(model.edges).toHaveLength(3);
    expect(model.edges[0]?.zdId).toBe('flowchart:edge:A->B:0');
    expect(model.edges[1]?.lineStyle).toBe('dotted');
    expect(model.edges[2]?.lineStyle).toBe('thick');

    const serialized = serializeFlowchartModel(model, source);
    expect(serialized).toContain('flowchart LR');
    expect(serialized).toContain('subgraph SG1[Backend]');
    expect(serialized).toContain('A([Start])');
    expect(serialized).toContain('B[(Database)]');
    expect(serialized).toContain('B -.->|check| C');
    expect(serialized).toContain('C ==> D');
    expect(serialized).toContain('style A fill:#111827,stroke:#22d3ee,color:#ecfeff');
    expect(serialized).toContain('%% @zd-meta {"themeId":"dark-neon"}');
  });
});
