// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { DATA_ZD_ID_ATTR, DATA_ZD_KIND_ATTR } from '@/core/contracts';
import type { ZippyMetadata } from '@/core/schema';
import {
  DefaultDiagramAdapterRegistry,
  FlowchartAdapter,
  SequenceAdapter,
  createDefaultAdapterRegistry,
  defaultAdapterRegistry,
  extractMetadata,
  flowchartAdapter,
  injectMetadata,
  sequenceAdapter,
  stripMetadataComments,
} from '@/core/adapters';

function parseSvg(svgMarkup: string): SVGSVGElement {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
  const root = doc.querySelector('svg');
  if (!root) {
    throw new Error('Failed to parse test SVG markup');
  }
  return root as unknown as SVGSVGElement;
}

describe('Zippy Metadata Codec (metadata.ts)', () => {
  const sampleMetadata: ZippyMetadata = {
    themeId: 'dark-neon',
    animation: {
      autoRun: true,
      globalSpeed: 1.5,
      rules: [
        {
          id: 'rule-1',
          targetId: 'flowchart:edge:Auth->DB:0',
          effect: 'flow',
          durationMs: 1200,
          delayMs: 0,
          iterationCount: 'infinite',
          color: '#00ffcc',
          enabled: true,
        },
      ],
    },
    simulationSteps: [
      {
        id: 'step-1',
        order: 0,
        targetId: 'flowchart:node:Auth',
        effect: 'pulse',
        durationMs: 1000,
        caption: 'Authenticate incoming token',
      },
    ],
  };

  it('roundtrips metadata via injectMetadata -> extractMetadata while preserving user comments', () => {
    const baseSource = [
      '%% User top comment',
      'flowchart TD',
      '  %% Step comment inside diagram',
      '  Auth[Auth Service] --> DB[(User DB)]',
    ].join('\n');

    const injected = injectMetadata(baseSource, sampleMetadata);
    expect(injected).toContain('%% User top comment');
    expect(injected).toContain('%% Step comment inside diagram');
    expect(injected).toContain('%% @zd-meta ');

    const extracted = extractMetadata(injected);
    expect(extracted).toEqual(sampleMetadata);

    const stripped = stripMetadataComments(injected);
    expect(stripped).toBe(baseSource);
  });

  it('replaces existing metadata in place and removes metadata block when empty object is injected', () => {
    const baseSource = 'flowchart LR\n  A --> B';
    const first = injectMetadata(baseSource, { themeId: 'clean-modern' });
    expect(extractMetadata(first)).toEqual({ themeId: 'clean-modern' });

    const second = injectMetadata(first, { themeId: 'minimal-sketch' });
    expect(extractMetadata(second)).toEqual({ themeId: 'minimal-sketch' });
    expect(second.match(/@zd-meta/g)?.length).toBe(1);

    const cleared = injectMetadata(second, {});
    expect(cleared).toBe(baseSource);
    expect(extractMetadata(cleared)).toEqual({});
  });

  it('gracefully returns {} on malformed JSON or Zod-invalid metadata without crashing', () => {
    const brokenJson = 'flowchart TD\n  A --> B\n%% @zd-meta {not-valid-json';
    expect(extractMetadata(brokenJson)).toEqual({});
    expect(flowchartAdapter.parse(brokenJson).ok).toBe(true);

    const invalidSchema =
      'flowchart TD\n  A --> B\n%% @zd-meta {"animation":{"globalSpeed":999}}';
    expect(extractMetadata(invalidSchema)).toEqual({});
    expect(flowchartAdapter.parse(invalidSchema).ok).toBe(true);

    const unclosedBlock =
      '%% @zd-meta-start\n%% {"themeId": "broken"\nflowchart TD\n  A --> B';
    expect(extractMetadata(unclosedBlock)).toEqual({});
    expect(flowchartAdapter.parse(unclosedBlock).ok).toBe(true);
  });
});

describe('FlowchartAdapter', () => {
  it('detects flowchart and graph headers ignoring leading comments, directives, and frontmatter', () => {
    expect(flowchartAdapter.detect('flowchart TD\n  A --> B')).toBe(true);
    expect(flowchartAdapter.detect('graph LR\n  A --> B')).toBe(true);
    expect(flowchartAdapter.detect('flowchart BT\n  A --> B')).toBe(true);
    expect(flowchartAdapter.detect('graph RL\n  A --> B')).toBe(true);
    expect(flowchartAdapter.detect('graph TB\n  A --> B')).toBe(true);
    expect(
      flowchartAdapter.detect(
        '---\ntitle: Sample\n---\n%%{init: {"theme": "dark"}}%%\n%% leading comment\nflowchart LR\n  A --> B',
      ),
    ).toBe(true);

    expect(flowchartAdapter.detect('sequenceDiagram\n  A->>B: Hi')).toBe(false);
    expect(flowchartAdapter.detect('pie title Pets\n  "Dogs" : 40')).toBe(false);
    expect(flowchartAdapter.detect('flowchart INVALID\n  A --> B')).toBe(false);
  });

  it('parses diverse node shapes, chained edges, parallel edges, subgraphs, and metadata', () => {
    const source = [
      'flowchart TD',
      '  subgraph backend [Backend Cluster]',
      '    A[Rect Node] --> B(Round Node) --> C([Stadium Node])',
      '    C -->|Yes| D{Diamond?}',
      '    D -- Retry --> A',
      '    D -.->|Fallback| E((Circle Node))',
      '    E ==> F[[Subroutine]]',
      '    A -->|Duplicate Edge| B',
      '    Q["Quoted (Special) [Label]"] --- BareNode',
      '  end',
      '%% @zd-meta {"themeId":"dark-neon"}',
    ].join('\n');

    const res = flowchartAdapter.parse(source);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const { elements, metadata, cleanSource, diagramType } = res.value;
    expect(diagramType).toBe('flowchart');
    expect(metadata).toEqual({ themeId: 'dark-neon' });
    expect(cleanSource).not.toContain('@zd-meta');

    const byId = new Map(elements.map((e) => [e.zdId, e]));

    expect(byId.get('flowchart:node:A')?.label).toBe('Rect Node');
    expect(byId.get('flowchart:node:B')?.label).toBe('Round Node');
    expect(byId.get('flowchart:node:C')?.label).toBe('Stadium Node');
    expect(byId.get('flowchart:node:D')?.label).toBe('Diamond?');
    expect(byId.get('flowchart:node:E')?.label).toBe('Circle Node');
    expect(byId.get('flowchart:node:F')?.label).toBe('Subroutine');
    expect(byId.get('flowchart:node:Q')?.label).toBe('Quoted (Special) [Label]');
    expect(byId.get('flowchart:node:BareNode')?.label).toBe('BareNode');

    // Parallel edges A -> B indexed deterministically as :0 and :1
    const edgeAB0 = byId.get('flowchart:edge:A->B:0');
    expect(edgeAB0).toMatchObject({
      kind: 'edge',
      fromZdId: 'flowchart:node:A',
      toZdId: 'flowchart:node:B',
      label: '',
      line: 3,
    });

    const edgeAB1 = byId.get('flowchart:edge:A->B:1');
    expect(edgeAB1).toMatchObject({
      kind: 'edge',
      fromZdId: 'flowchart:node:A',
      toZdId: 'flowchart:node:B',
      label: 'Duplicate Edge',
      line: 8,
    });

    expect(byId.get('flowchart:edge:C->D:0')?.label).toBe('Yes');
    expect(byId.get('flowchart:edge:D->A:0')?.label).toBe('Retry');
    expect(byId.get('flowchart:edge:D->E:0')?.label).toBe('Fallback');
    expect(byId.get('flowchart:edge:E->F:0')?.label).toBe('');
    expect(byId.get('flowchart:edge:Q->BareNode:0')?.label).toBe('');

    const sub = byId.get('flowchart:subgraph:backend');
    expect(sub).toMatchObject({
      kind: 'subgraph',
      mermaidId: 'backend',
      label: 'Backend Cluster',
      line: 2,
    });
  });

  it('reports accurate 1-based line numbers on invalid flowchart syntax', () => {
    const emptyRes = flowchartAdapter.parse('   ');
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) expect(emptyRes.error.line).toBe(1);

    const headerOnlyRes = flowchartAdapter.parse('flowchart TD\n  %% no nodes');
    expect(headerOnlyRes.ok).toBe(false);
    if (!headerOnlyRes.ok) expect(headerOnlyRes.error.line).toBe(1);

    const badHeaderRes = flowchartAdapter.parse('%% comment\nflowchart SIDEWAYS\n  A --> B');
    expect(badHeaderRes.ok).toBe(false);
    if (!badHeaderRes.ok) expect(badHeaderRes.error.line).toBe(2);

    const unclosedBracket = flowchartAdapter.parse('flowchart TD\n  A[Valid] --> B\n  B[Unclosed');
    expect(unclosedBracket.ok).toBe(false);
    if (!unclosedBracket.ok) expect(unclosedBracket.error.line).toBe(3);

    const unclosedQuote = flowchartAdapter.parse('flowchart TD\n  A["Missing quote] --> B');
    expect(unclosedQuote.ok).toBe(false);
    if (!unclosedQuote.ok) expect(unclosedQuote.error.line).toBe(2);

    const danglingArrow = flowchartAdapter.parse('flowchart TD\n  A --> B\n  B -->');
    expect(danglingArrow.ok).toBe(false);
    if (!danglingArrow.ok) expect(danglingArrow.error.line).toBe(3);

    const invalidArrow = flowchartAdapter.parse('flowchart TD\n  A -> B');
    expect(invalidArrow.ok).toBe(false);
    if (!invalidArrow.ok) expect(invalidArrow.error.line).toBe(2);

    const unclosedPipe = flowchartAdapter.parse('flowchart TD\n  A -->|unclosed B');
    expect(unclosedPipe.ok).toBe(false);
    if (!unclosedPipe.ok) expect(unclosedPipe.error.line).toBe(2);

    const unclosedSubgraph = flowchartAdapter.parse('flowchart TD\n  subgraph s1 [Group]\n    A --> B');
    expect(unclosedSubgraph.ok).toBe(false);
    if (!unclosedSubgraph.ok) expect(unclosedSubgraph.error.line).toBe(2);

    const strayEnd = flowchartAdapter.parse('flowchart TD\n  A --> B\n  end');
    expect(strayEnd.ok).toBe(false);
    if (!strayEnd.ok) expect(strayEnd.error.line).toBe(3);
  });

  it('R-01: deterministically annotates Flowchart SVGs with identical data-zd-id across random Mermaid render IDs', () => {
    const source = [
      'flowchart LR',
      '  subgraph clusterA [Core Services]',
      '    Auth[Auth Service] -->|Verify| DB[(Database)]',
      '    Auth -->|Audit| DB',
      '  end',
    ].join('\n');

    const parsedRes = flowchartAdapter.parse(source);
    expect(parsedRes.ok).toBe(true);
    if (!parsedRes.ok) return;

    // Render 1: Mermaid v11 style SVG with random IDs (-102, -441, -88)
    const svgRender1 = parseSvg(`
      <svg xmlns="http://www.w3.org/2000/svg" id="mermaid-svg-102">
        <g class="root">
          <g class="clusters">
            <g class="cluster" id="flowchart-clusterA-88">
              <rect width="300" height="150" />
              <g class="cluster-label"><text>Core Services</text></g>
            </g>
          </g>
          <g class="edgePaths">
            <path id="L_Auth_DB_0" class="edge-thickness-normal flowchart-link" d="M0,0 L100,0" />
            <path id="L_Auth_DB_1" class="edge-thickness-normal flowchart-link" d="M0,20 L100,20" />
          </g>
          <g class="nodes">
            <g class="node default" id="flowchart-Auth-102">
              <rect width="80" height="40" />
              <text>Auth Service</text>
            </g>
            <g class="node default" id="flowchart-DB-441">
              <rect width="80" height="40" />
              <text>Database</text>
            </g>
          </g>
        </g>
      </svg>
    `);

    // Render 2: Re-render with completely different random numeric suffixes & edgePath wrapper format (-9998, -7712, -5501)
    const svgRender2 = parseSvg(`
      <svg xmlns="http://www.w3.org/2000/svg" id="mermaid-svg-9998">
        <g class="root">
          <g class="clusters">
            <g class="cluster" id="m9998_flowchart-clusterA-5501">
              <rect width="300" height="150" />
              <g class="cluster-label"><text>Core Services</text></g>
            </g>
          </g>
          <g class="edgePaths">
            <g class="edgePath LS-Auth LE-DB" id="L-Auth-DB-0-3321">
              <path class="path" d="M0,0 L100,0" />
            </g>
            <g class="edgePath LS-Auth LE-DB" id="L-Auth-DB-1-3322">
              <path class="path" d="M0,20 L100,20" />
            </g>
          </g>
          <g class="nodes">
            <g class="node default" id="flowchart-Auth-9998">
              <rect width="80" height="40" />
              <text>Auth Service</text>
            </g>
            <g class="node default" id="flowchart-DB-7712">
              <rect width="80" height="40" />
              <text>Database</text>
            </g>
          </g>
        </g>
      </svg>
    `);

    const map1 = flowchartAdapter.annotateSvg(svgRender1, parsedRes.value);
    const map2 = flowchartAdapter.annotateSvg(svgRender2, parsedRes.value);

    expect(Array.from(map1.keys()).sort()).toEqual([
      'flowchart:edge:Auth->DB:0',
      'flowchart:edge:Auth->DB:1',
      'flowchart:node:Auth',
      'flowchart:node:DB',
      'flowchart:subgraph:clusterA',
    ]);
    expect(Array.from(map1.keys()).sort()).toEqual(Array.from(map2.keys()).sort());

    for (const [zdId, el1] of map1.entries()) {
      const el2 = map2.get(zdId);
      expect(el2).toBeDefined();
      expect(el1.getAttribute(DATA_ZD_ID_ATTR)).toBe(zdId);
      expect(el2?.getAttribute(DATA_ZD_ID_ATTR)).toBe(zdId);
      expect(el1.getAttribute(DATA_ZD_KIND_ATTR)).toBe(el2?.getAttribute(DATA_ZD_KIND_ATTR));
    }
  });

  it('supports applyMutation: add-connected-node, update-label, and delete-element while preserving metadata', () => {
    const initial = [
      'flowchart TD',
      '  %% Keep this comment',
      '  A[Gateway] --> B[Service]',
      '%% @zd-meta {"themeId":"clean-modern"}',
    ].join('\n');

    // 1. add-connected-node with diamond shape and edgeLabel
    const addedRes = flowchartAdapter.applyMutation(initial, {
      type: 'add-connected-node',
      fromZdId: 'flowchart:node:B',
      label: 'Check Cache',
      edgeLabel: 'Lookup',
      shape: 'diamond',
    });
    expect(addedRes.ok).toBe(true);
    if (!addedRes.ok) return;

    expect(addedRes.value).toContain('%% Keep this comment');
    expect(extractMetadata(addedRes.value)).toEqual({ themeId: 'clean-modern' });

    const parsedAfterAdd = flowchartAdapter.parse(addedRes.value);
    expect(parsedAfterAdd.ok).toBe(true);
    if (!parsedAfterAdd.ok) return;

    const addedNode = parsedAfterAdd.value.elements.find(
      (e) => e.kind === 'node' && e.label === 'Check Cache',
    );
    expect(addedNode).toBeDefined();
    expect(addedRes.value).toContain(`${addedNode?.mermaidId}{Check Cache}`);

    const addedEdge = parsedAfterAdd.value.elements.find(
      (e) => e.kind === 'edge' && e.toZdId === addedNode?.zdId,
    );
    expect(addedEdge?.label).toBe('Lookup');

    // 2. update-label on node & edge
    const updatedNodeRes = flowchartAdapter.applyMutation(addedRes.value, {
      type: 'update-label',
      zdId: 'flowchart:node:A',
      label: 'API Gateway v2',
    });
    expect(updatedNodeRes.ok).toBe(true);
    if (!updatedNodeRes.ok) return;

    const updatedEdgeRes = flowchartAdapter.applyMutation(updatedNodeRes.value, {
      type: 'update-label',
      zdId: 'flowchart:edge:A->B:0',
      label: 'HTTP POST',
    });
    expect(updatedEdgeRes.ok).toBe(true);
    if (!updatedEdgeRes.ok) return;

    const parsedAfterUpdate = flowchartAdapter.parse(updatedEdgeRes.value);
    expect(parsedAfterUpdate.ok).toBe(true);
    if (!parsedAfterUpdate.ok) return;
    expect(
      parsedAfterUpdate.value.elements.find((e) => e.zdId === 'flowchart:node:A')?.label,
    ).toBe('API Gateway v2');
    expect(
      parsedAfterUpdate.value.elements.find((e) => e.zdId === 'flowchart:edge:A->B:0')?.label,
    ).toBe('HTTP POST');

    // 3. delete-element on edge (preserves both endpoint nodes)
    const deletedEdgeRes = flowchartAdapter.applyMutation(updatedEdgeRes.value, {
      type: 'delete-element',
      zdId: 'flowchart:edge:A->B:0',
    });
    expect(deletedEdgeRes.ok).toBe(true);
    if (!deletedEdgeRes.ok) return;

    const parsedAfterEdgeDelete = flowchartAdapter.parse(deletedEdgeRes.value);
    expect(parsedAfterEdgeDelete.ok).toBe(true);
    if (!parsedAfterEdgeDelete.ok) return;
    expect(
      parsedAfterEdgeDelete.value.elements.some((e) => e.zdId === 'flowchart:edge:A->B:0'),
    ).toBe(false);
    expect(
      parsedAfterEdgeDelete.value.elements.some((e) => e.zdId === 'flowchart:node:A'),
    ).toBe(true);
    expect(
      parsedAfterEdgeDelete.value.elements.some((e) => e.zdId === 'flowchart:node:B'),
    ).toBe(true);

    // 4. delete-element on node B (removes node B and its connected edge to CheckCache, keeps A and CheckCache)
    const deletedNodeRes = flowchartAdapter.applyMutation(deletedEdgeRes.value, {
      type: 'delete-element',
      zdId: 'flowchart:node:B',
    });
    expect(deletedNodeRes.ok).toBe(true);
    if (!deletedNodeRes.ok) return;
    expect(extractMetadata(deletedNodeRes.value)).toEqual({ themeId: 'clean-modern' });

    const parsedAfterNodeDelete = flowchartAdapter.parse(deletedNodeRes.value);
    expect(parsedAfterNodeDelete.ok).toBe(true);
    if (!parsedAfterNodeDelete.ok) return;
    expect(
      parsedAfterNodeDelete.value.elements.some((e) => e.zdId === 'flowchart:node:B'),
    ).toBe(false);
    expect(
      parsedAfterNodeDelete.value.elements.some((e) => e.kind === 'edge'),
    ).toBe(false);
    expect(
      parsedAfterNodeDelete.value.elements.some((e) => e.zdId === 'flowchart:node:A'),
    ).toBe(true);
  });

  it('handles chained edge mutations, all node shapes, hyphenated SVG IDs, and unknown zdId errors', () => {
    const chainSource = 'flowchart LR\n  auth-svc[Auth] --> mid[Middle] --> user-db[Database]';
    const parsedChain = flowchartAdapter.parse(chainSource);
    expect(parsedChain.ok).toBe(true);
    if (!parsedChain.ok) return;

    // SVG with hyphenated node IDs and random suffixes
    const hyphenSvg = parseSvg(`
      <svg xmlns="http://www.w3.org/2000/svg">
        <g class="nodes">
          <g class="node" id="flowchart-auth-svc-512"><text>Auth</text></g>
          <g class="node" id="flowchart-mid-513"><text>Middle</text></g>
          <g class="node" id="flowchart-user-db-514"><text>Database</text></g>
        </g>
        <g class="edgePaths">
          <path class="flowchart-link" id="L_auth-svc_mid_0" />
          <path class="flowchart-link" id="L_mid_user-db_0" />
        </g>
      </svg>
    `);
    const annotated = flowchartAdapter.annotateSvg(hyphenSvg, parsedChain.value);
    expect(annotated.get('flowchart:node:auth-svc')?.getAttribute('id')).toBe(
      'flowchart-auth-svc-512',
    );
    expect(annotated.get('flowchart:edge:mid->user-db:0')?.getAttribute('id')).toBe(
      'L_mid_user-db_0',
    );

    // Add connected nodes across remaining shapes (`round`, `stadium`, `circle`, `rect`) and existing targetZdId
    let working = chainSource;
    for (const shape of ['round', 'stadium', 'circle', 'rect'] as const) {
      const res = flowchartAdapter.applyMutation(working, {
        type: 'add-connected-node',
        fromZdId: 'flowchart:node:user-db',
        label: `Shape ${shape}`,
        shape,
      });
      expect(res.ok).toBe(true);
      if (res.ok) working = res.value;
    }

    const linkExisting = flowchartAdapter.applyMutation(working, {
      type: 'add-connected-node',
      fromZdId: 'flowchart:node:user-db',
      targetZdId: 'flowchart:node:auth-svc',
      label: 'Ignored for existing',
      edgeLabel: 'Callback',
    });
    expect(linkExisting.ok).toBe(true);

    // Delete middle node from chained statement `auth-svc --> mid --> user-db` keeps surviving endpoints
    const delMid = flowchartAdapter.applyMutation(chainSource, {
      type: 'delete-element',
      zdId: 'flowchart:node:mid',
    });
    expect(delMid.ok).toBe(true);
    if (delMid.ok) {
      const reparsed = flowchartAdapter.parse(delMid.value);
      expect(reparsed.ok).toBe(true);
      if (reparsed.ok) {
        expect(reparsed.value.elements.map((e) => e.zdId).sort()).toEqual([
          'flowchart:node:auth-svc',
          'flowchart:node:user-db',
        ]);
      }
    }

    // Unknown zdId returns error Result
    const badMut = flowchartAdapter.applyMutation(chainSource, {
      type: 'update-label',
      zdId: 'flowchart:node:DoesNotExist',
      label: 'Nope',
    });
    expect(badMut.ok).toBe(false);
  });
});

describe('SequenceAdapter', () => {
  it('detects sequenceDiagram headers ignoring leading comments and directives', () => {
    expect(sequenceAdapter.detect('sequenceDiagram\n  Alice->>Bob: Hi')).toBe(true);
    expect(
      sequenceAdapter.detect('%% comment\n%%{init: {}}%%\nsequenceDiagram\n  Alice->>Bob: Hi'),
    ).toBe(true);
    expect(sequenceAdapter.detect('flowchart TD\n  A --> B')).toBe(false);
  });

  it('parses participants, actors, implicit participants, all message arrows, and blocks', () => {
    const source = [
      'sequenceDiagram',
      '  autonumber',
      '  actor U as End User',
      '  participant API as API Server',
      '  U->>+API: POST /orders',
      '  loop Retry check',
      '    API->Cache: Lookup session',
      '    Cache-->API: Hit',
      '  end',
      '  alt Authorized',
      '    API-)Queue: Publish event',
      '    Queue--)API: Ack',
      '    API-->>-U: 201 Created',
      '  else Unauthorized',
      '    API-xU: 401 Denied',
      '    U--xAPI: Abort',
      '  end',
      '%% @zd-meta {"themeId":"minimal-sketch"}',
    ].join('\n');

    const res = sequenceAdapter.parse(source);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.value.diagramType).toBe('sequence');
    expect(res.value.metadata).toEqual({ themeId: 'minimal-sketch' });

    const participants = res.value.elements.filter((e) => e.kind === 'participant');
    expect(participants.map((p) => ({ zdId: p.zdId, label: p.label }))).toEqual([
      { zdId: 'sequence:participant:U', label: 'End User' },
      { zdId: 'sequence:participant:API', label: 'API Server' },
      { zdId: 'sequence:participant:Cache', label: 'Cache' },
      { zdId: 'sequence:participant:Queue', label: 'Queue' },
    ]);

    const messages = res.value.elements.filter((e) => e.kind === 'message');
    expect(messages).toHaveLength(8);
    expect(messages[0]).toMatchObject({
      zdId: 'sequence:msg:0:U->API',
      fromZdId: 'sequence:participant:U',
      toZdId: 'sequence:participant:API',
      label: 'POST /orders',
      line: 5,
    });
    expect(messages[5]).toMatchObject({
      zdId: 'sequence:msg:5:API->U',
      label: '201 Created',
    });
    expect(messages[6]).toMatchObject({
      zdId: 'sequence:msg:6:API->U',
      label: '401 Denied',
    });

    // Hyphenated participant IDs parse unambiguously across solid and dashed arrows
    const hyphenRes = sequenceAdapter.parse(
      'sequenceDiagram\n  api-x->>user-db: Query\n  user-db-->>api-x: Result',
    );
    expect(hyphenRes.ok).toBe(true);
    if (hyphenRes.ok) {
      expect(hyphenRes.value.elements.map((e) => e.zdId)).toEqual([
        'sequence:participant:api-x',
        'sequence:participant:user-db',
        'sequence:msg:0:api-x->user-db',
        'sequence:msg:1:user-db->api-x',
      ]);
    }
  });

  it('reports accurate 1-based line numbers on invalid sequence syntax', () => {
    const emptyDiagram = sequenceAdapter.parse('sequenceDiagram\n  %% empty');
    expect(emptyDiagram.ok).toBe(false);
    if (!emptyDiagram.ok) expect(emptyDiagram.error.line).toBe(1);

    const unclosedLoop = sequenceAdapter.parse(
      'sequenceDiagram\n  Alice->>Bob: Hi\n  loop Forever\n    Bob-->>Alice: Ping',
    );
    expect(unclosedLoop.ok).toBe(false);
    if (!unclosedLoop.ok) expect(unclosedLoop.error.line).toBe(3);

    const strayEnd = sequenceAdapter.parse('sequenceDiagram\n  Alice->>Bob: Hi\n  end');
    expect(strayEnd.ok).toBe(false);
    if (!strayEnd.ok) expect(strayEnd.error.line).toBe(3);

    const invalidMsg = sequenceAdapter.parse('sequenceDiagram\n  Alice->>Bob');
    expect(invalidMsg.ok).toBe(false);
    if (!invalidMsg.ok) expect(invalidMsg.error.line).toBe(2);

    const missingAlias = sequenceAdapter.parse('sequenceDiagram\n  participant A as   ');
    expect(missingAlias.ok).toBe(false);
    if (!missingAlias.ok) expect(missingAlias.error.line).toBe(2);
  });

  it('R-01: deterministically annotates Sequence SVGs across renders with random Mermaid IDs', () => {
    const source = [
      'sequenceDiagram',
      '  participant Client as Web Client',
      '  participant Auth as Auth Service',
      '  Client->>Auth: Login',
      '  Auth-->>Client: Token',
    ].join('\n');

    const parsedRes = sequenceAdapter.parse(source);
    expect(parsedRes.ok).toBe(true);
    if (!parsedRes.ok) return;

    const svgRender1 = parseSvg(`
      <svg xmlns="http://www.w3.org/2000/svg" id="mermaid-seq-101">
        <g id="root-actor-101">
          <line id="actor101" name="Client" class="actor-line" x1="50" y1="50" x2="50" y2="300" />
          <rect class="actor actor-top" name="Client" x="10" y="10" width="80" height="40" />
          <text class="actor">Web Client</text>
        </g>
        <g id="root-actor-102">
          <line id="actor102" name="Auth" class="actor-line" x1="250" y1="50" x2="250" y2="300" />
          <rect class="actor actor-top" name="Auth" x="210" y="10" width="80" height="40" />
          <text class="actor">Auth Service</text>
        </g>
        <text class="messageText">Login</text>
        <line class="messageLine0" id="msg-101-0" x1="50" y1="100" x2="250" y2="100" />
        <text class="messageText">Token</text>
        <line class="messageLine1" id="msg-101-1" x1="250" y1="160" x2="50" y2="160" />
        <g class="actor-bottom">
          <rect class="actor actor-bottom" name="Client" x="10" y="300" width="80" height="40" />
        </g>
      </svg>
    `);

    const svgRender2 = parseSvg(`
      <svg xmlns="http://www.w3.org/2000/svg" id="mermaid-seq-8899">
        <g id="random-g-9991">
          <line id="actor8801" name="Client" class="actor-line" x1="50" y1="50" x2="50" y2="300" />
          <rect class="actor actor-top" name="Client" x="10" y="10" width="80" height="40" />
          <text class="actor">Web Client</text>
        </g>
        <g id="random-g-9992">
          <line id="actor8802" name="Auth" class="actor-line" x1="250" y1="50" x2="250" y2="300" />
          <rect class="actor actor-top" name="Auth" x="210" y="10" width="80" height="40" />
          <text class="actor">Auth Service</text>
        </g>
        <text class="messageText">Login</text>
        <path class="messageLine0" id="msg-8899-a" d="M50,100 L250,100" />
        <text class="messageText">Token</text>
        <path class="messageLine1" id="msg-8899-b" d="M250,160 L50,160" />
      </svg>
    `);

    const map1 = sequenceAdapter.annotateSvg(svgRender1, parsedRes.value);
    const map2 = sequenceAdapter.annotateSvg(svgRender2, parsedRes.value);

    const expectedIds = [
      'sequence:msg:0:Client->Auth',
      'sequence:msg:1:Auth->Client',
      'sequence:participant:Auth',
      'sequence:participant:Client',
    ];
    expect(Array.from(map1.keys()).sort()).toEqual(expectedIds);
    expect(Array.from(map2.keys()).sort()).toEqual(expectedIds);

    for (const zdId of expectedIds) {
      expect(map1.get(zdId)?.getAttribute(DATA_ZD_ID_ATTR)).toBe(zdId);
      expect(map2.get(zdId)?.getAttribute(DATA_ZD_ID_ATTR)).toBe(zdId);
      expect(map1.get(zdId)?.getAttribute(DATA_ZD_KIND_ATTR)).toBe(
        map2.get(zdId)?.getAttribute(DATA_ZD_KIND_ATTR),
      );
    }
  });

  it('supports applyMutation: add-connected-node, update-label, and delete-element while preserving metadata', () => {
    const initial = [
      'sequenceDiagram',
      '  actor User as Customer',
      '  participant Web as Web App',
      '  User->>Web: Open page',
      '%% @zd-meta {"themeId":"dark-neon"}',
    ].join('\n');

    // 1. add-connected-node (new participant + message)
    const addedRes = sequenceAdapter.applyMutation(initial, {
      type: 'add-connected-node',
      fromZdId: 'sequence:participant:Web',
      label: 'Billing API',
      edgeLabel: 'Fetch invoices',
    });
    expect(addedRes.ok).toBe(true);
    if (!addedRes.ok) return;
    expect(extractMetadata(addedRes.value)).toEqual({ themeId: 'dark-neon' });

    const parsed1 = sequenceAdapter.parse(addedRes.value);
    expect(parsed1.ok).toBe(true);
    if (!parsed1.ok) return;

    const billing = parsed1.value.elements.find(
      (e) => e.kind === 'participant' && e.label === 'Billing API',
    );
    expect(billing).toBeDefined();

    // 2. add-connected-node to existing targetZdId
    const replyRes = sequenceAdapter.applyMutation(addedRes.value, {
      type: 'add-connected-node',
      fromZdId: billing!.zdId,
      targetZdId: 'sequence:participant:Web',
      label: '200 OK',
    });
    expect(replyRes.ok).toBe(true);
    if (!replyRes.ok) return;

    // 3. update-label on actor & message
    const updatedActorRes = sequenceAdapter.applyMutation(replyRes.value, {
      type: 'update-label',
      zdId: 'sequence:participant:User',
      label: 'VIP Customer',
    });
    expect(updatedActorRes.ok).toBe(true);
    if (!updatedActorRes.ok) return;
    expect(updatedActorRes.value).toContain('actor User as VIP Customer');

    const updatedMsgRes = sequenceAdapter.applyMutation(updatedActorRes.value, {
      type: 'update-label',
      zdId: 'sequence:msg:0:User->Web',
      label: 'Open dashboard',
    });
    expect(updatedMsgRes.ok).toBe(true);
    if (!updatedMsgRes.ok) return;

    const parsed2 = sequenceAdapter.parse(updatedMsgRes.value);
    expect(parsed2.ok).toBe(true);
    if (!parsed2.ok) return;
    expect(
      parsed2.value.elements.find((e) => e.zdId === 'sequence:msg:0:User->Web')?.label,
    ).toBe('Open dashboard');

    // 4. delete-element on single message
    const deletedMsgRes = sequenceAdapter.applyMutation(updatedMsgRes.value, {
      type: 'delete-element',
      zdId: `sequence:msg:2:${billing!.mermaidId}->Web`,
    });
    expect(deletedMsgRes.ok).toBe(true);
    if (!deletedMsgRes.ok) return;

    // 5. delete-element on participant (removes Billing API + its messages)
    const deletedPartRes = sequenceAdapter.applyMutation(deletedMsgRes.value, {
      type: 'delete-element',
      zdId: billing!.zdId,
    });
    expect(deletedPartRes.ok).toBe(true);
    if (!deletedPartRes.ok) return;
    expect(extractMetadata(deletedPartRes.value)).toEqual({ themeId: 'dark-neon' });

    const parsed3 = sequenceAdapter.parse(deletedPartRes.value);
    expect(parsed3.ok).toBe(true);
    if (!parsed3.ok) return;
    expect(parsed3.value.elements.some((e) => e.zdId === billing!.zdId)).toBe(false);
    expect(parsed3.value.elements.filter((e) => e.kind === 'message')).toHaveLength(1);
  });

  it('promotes implicit participants on label update and preserves implicit endpoints when their only message is deleted', () => {
    const implicitSrc = 'sequenceDiagram\n  Frontend->>Backend: Ping';

    const promotedRes = sequenceAdapter.applyMutation(implicitSrc, {
      type: 'update-label',
      zdId: 'sequence:participant:Frontend',
      label: 'React SPA',
    });
    expect(promotedRes.ok).toBe(true);
    if (promotedRes.ok) {
      expect(promotedRes.value).toContain('participant Frontend as React SPA');
      const reparsed = sequenceAdapter.parse(promotedRes.value);
      expect(reparsed.ok).toBe(true);
      if (reparsed.ok) {
        expect(
          reparsed.value.elements.find((e) => e.zdId === 'sequence:participant:Frontend')?.label,
        ).toBe('React SPA');
      }
    }

    const delOnlyMsg = sequenceAdapter.applyMutation(implicitSrc, {
      type: 'delete-element',
      zdId: 'sequence:msg:0:Frontend->Backend',
    });
    expect(delOnlyMsg.ok).toBe(true);
    if (delOnlyMsg.ok) {
      const reparsed = sequenceAdapter.parse(delOnlyMsg.value);
      expect(reparsed.ok).toBe(true);
      if (reparsed.ok) {
        expect(reparsed.value.elements.map((e) => e.zdId)).toEqual([
          'sequence:participant:Frontend',
          'sequence:participant:Backend',
        ]);
      }
    }
  });
});

describe('DefaultDiagramAdapterRegistry', () => {
  it('registers, retrieves, lists, and auto-detects Flowchart and Sequence adapters', () => {
    expect(defaultAdapterRegistry.list()).toHaveLength(6);
    expect(defaultAdapterRegistry.get('flowchart')).toBe(flowchartAdapter);
    expect(defaultAdapterRegistry.get('sequence')).toBe(sequenceAdapter);

    expect(defaultAdapterRegistry.detect(flowchartAdapter.defaultTemplate)?.type).toBe(
      'flowchart',
    );
    expect(defaultAdapterRegistry.detect(sequenceAdapter.defaultTemplate)?.type).toBe(
      'sequence',
    );
    expect(defaultAdapterRegistry.detect('gantt\n  title Plan')).toBeUndefined();

    // Default templates parse cleanly
    expect(flowchartAdapter.parse(flowchartAdapter.defaultTemplate).ok).toBe(true);
    expect(sequenceAdapter.parse(sequenceAdapter.defaultTemplate).ok).toBe(true);

    // Isolated registry instance construction
    const customRegistry = new DefaultDiagramAdapterRegistry();
    expect(customRegistry.list()).toHaveLength(0);
    customRegistry.register(new FlowchartAdapter());
    customRegistry.register(new SequenceAdapter());
    expect(createDefaultAdapterRegistry().list()).toHaveLength(6);
  });
});
