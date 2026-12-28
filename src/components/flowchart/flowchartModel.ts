/**
 * Bidirectional AST model, parser, and clean Mermaid serializer for the
 * LiveMermaid-style Free-Editing Flowchart Canvas.
 *
 * Guarantees deterministic `data-zd-id` parity (`flowchart:node:<id>`,
 * `flowchart:edge:<from>-><to>:<idx>`, `flowchart:subgraph:<id>`) with `FlowchartAdapter`.
 */

export type FlowchartDirection = 'TB' | 'TD' | 'BT' | 'LR' | 'RL';

export type FlowchartVisualShape =
  | 'rect'
  | 'round'
  | 'stadium'
  | 'circle'
  | 'rhombus'
  | 'hexagon'
  | 'subroutine'
  | 'cylinder'
  | 'parallelogram';

export type FlowchartEdgeLineStyle =
  | 'solid'
  | 'dotted'
  | 'thick'
  | 'open'
  | 'invisible';

export type FlowchartArrowhead = 'arrow' | 'circle' | 'cross' | 'none';

export interface FlowchartNodeStyle {
  readonly fill?: string;
  readonly stroke?: string;
  readonly color?: string;
}

export interface FlowchartNodeItem {
  readonly id: string;
  readonly zdId: string;
  readonly label: string;
  readonly shape: FlowchartVisualShape;
  readonly parentSubgraphId?: string;
  readonly style?: FlowchartNodeStyle;
}

export interface FlowchartSubgraphItem {
  readonly id: string;
  readonly zdId: string;
  readonly title: string;
  readonly parentSubgraphId?: string;
}

export interface FlowchartEdgeItem {
  readonly id: string;
  readonly zdId: string;
  readonly from: string;
  readonly to: string;
  readonly label: string;
  readonly lineStyle: FlowchartEdgeLineStyle;
  readonly sourceArrow: FlowchartArrowhead;
  readonly targetArrow: FlowchartArrowhead;
}

export interface FlowchartDocumentModel {
  readonly direction: FlowchartDirection;
  readonly nodes: readonly FlowchartNodeItem[];
  readonly subgraphs: readonly FlowchartSubgraphItem[];
  readonly edges: readonly FlowchartEdgeItem[];
}

export const FLOWCHART_SHAPE_META: ReadonlyArray<{
  readonly shape: FlowchartVisualShape;
  readonly label: string;
  readonly shortLabel: string;
}> = [
  { shape: 'rect', label: 'Process (rect)', shortLabel: 'Process' },
  { shape: 'round', label: 'Rounded Process (round)', shortLabel: 'Rounded' },
  { shape: 'stadium', label: 'Start / End (stadium)', shortLabel: 'Stadium' },
  { shape: 'circle', label: 'Connector (circle)', shortLabel: 'Circle' },
  { shape: 'rhombus', label: 'Decision (rhombus)', shortLabel: 'Decision' },
  { shape: 'hexagon', label: 'Preparation (hexagon)', shortLabel: 'Hexagon' },
  { shape: 'subroutine', label: 'Subprocess (subroutine)', shortLabel: 'Subprocess' },
  { shape: 'cylinder', label: 'Database (cylinder)', shortLabel: 'Database' },
  { shape: 'parallelogram', label: 'Input / Output (parallelogram)', shortLabel: 'I/O' },
];

const HEADER_RE = /^(?:flowchart|graph)\s+(TB|TD|BT|LR|RL)\b/i;
const SUBGRAPH_RE = /^subgraph\s+([A-Za-z0-9_-]+)(?:\s*\[(.*?)\])?\s*$/i;
const STYLE_RE = /^style\s+([A-Za-z0-9_-]+)\s+(.+)$/i;
const META_COMMENT_RE = /^\s*%%\s*@zd-meta\b/;

/**
 * Matches node token with optional Mermaid shape delimiters.
 * Ordered from longest delimiters to shortest so `([..])`, `[[..]]`, `[(..)]`, `((..))`, `{{..}}`, `[/../]` match first.
 */
const NODE_TOKEN_PATTERN =
  '([A-Za-z_][A-Za-z0-9_-]*)(?:\\(\\[([^\\]]*)\\]\\)|\\[\\[([^\\]]*)\\]\\]|\\[\\(([^)]*)\\)\\]|\\(\\(([^)]*)\\)\\)|\\{\\{([^}]*)\\}\\}|\\[\\/([^/\\]]*)\\/\\]|\\[([^\\]]*)\\]|\\(([^)]*)\\)|\\{([^}]*)\\})?';

const EDGE_OP_PATTERN =
  '(~~~|<-->|o--o|x--x|<-\\.->|<==>|o-\\.-o|x-\\.-x|o==o|x==x|--o|--x|-->|-\\.->|-\\.-o|-\\.-x|==>|==o|==x|---|\\.-\\.|===)';

const EDGE_LINE_RE = new RegExp(
  `^${NODE_TOKEN_PATTERN}\\s*${EDGE_OP_PATTERN}(?:\\|([^|]*)\\|)?\\s*${NODE_TOKEN_PATTERN}$`,
);

const STANDALONE_NODE_RE = new RegExp(`^${NODE_TOKEN_PATTERN}$`);

export function makeNodeZdId(nodeId: string): string {
  return `flowchart:node:${nodeId}`;
}

export function makeSubgraphZdId(subgraphId: string): string {
  return `flowchart:subgraph:${subgraphId}`;
}

export function makeEdgeZdId(
  from: string,
  to: string,
  occurrence: number,
): string {
  return `flowchart:edge:${from}->${to}:${occurrence}`;
}

function parseNodeTokenFromGroups(
  id: string,
  groups: readonly (string | undefined)[],
): { id: string; label?: string; shape?: FlowchartVisualShape } {
  // Group order: stadium, subroutine, cylinder, circle, hexagon, parallelogram, rect, round, rhombus
  const shapeOrder: readonly FlowchartVisualShape[] = [
    'stadium',
    'subroutine',
    'cylinder',
    'circle',
    'hexagon',
    'parallelogram',
    'rect',
    'round',
    'rhombus',
  ];

  for (let i = 0; i < shapeOrder.length; i += 1) {
    const raw = groups[i];
    if (raw !== undefined) {
      return {
        id,
        label: raw.replace(/^"(.*)"$/, '$1').trim() || id,
        shape: shapeOrder[i],
      };
    }
  }
  return { id };
}

function decodeEdgeOperator(op: string): {
  lineStyle: FlowchartEdgeLineStyle;
  sourceArrow: FlowchartArrowhead;
  targetArrow: FlowchartArrowhead;
} {
  if (op === '~~~') {
    return { lineStyle: 'invisible', sourceArrow: 'none', targetArrow: 'none' };
  }

  let lineStyle: FlowchartEdgeLineStyle = 'solid';
  if (op.includes('.')) {
    lineStyle = 'dotted';
  } else if (op.includes('==')) {
    lineStyle = 'thick';
  } else if (op === '---') {
    lineStyle = 'open';
  }

  let sourceArrow: FlowchartArrowhead = 'none';
  if (op.startsWith('<')) {
    sourceArrow = 'arrow';
  } else if (op.startsWith('o')) {
    sourceArrow = 'circle';
  } else if (op.startsWith('x')) {
    sourceArrow = 'cross';
  }

  let targetArrow: FlowchartArrowhead = 'none';
  if (op.endsWith('>')) {
    targetArrow = 'arrow';
  } else if (op.endsWith('o')) {
    targetArrow = 'circle';
  } else if (op.endsWith('x')) {
    targetArrow = 'cross';
  }

  return { lineStyle, sourceArrow, targetArrow };
}

export function encodeEdgeOperator(
  lineStyle: FlowchartEdgeLineStyle,
  sourceArrow: FlowchartArrowhead,
  targetArrow: FlowchartArrowhead,
): string {
  if (lineStyle === 'invisible') {
    return '~~~';
  }
  if (lineStyle === 'open' && sourceArrow === 'none' && targetArrow === 'none') {
    return '---';
  }

  const left =
    sourceArrow === 'arrow'
      ? '<'
      : sourceArrow === 'circle'
        ? 'o'
        : sourceArrow === 'cross'
          ? 'x'
          : '';
  const right =
    targetArrow === 'arrow'
      ? '>'
      : targetArrow === 'circle'
        ? 'o'
        : targetArrow === 'cross'
          ? 'x'
          : '';

  if (lineStyle === 'dotted') {
    if (!left && !right) {
      return '-.-';
    }
    return `${left}-.-${right}`;
  }
  if (lineStyle === 'thick') {
    if (!left && !right) {
      return '===';
    }
    return `${left}==${right}`;
  }
  // solid (or open with arrowheads)
  if (!left && !right) {
    return '---';
  }
  return `${left}--${right}`;
}

export function formatNodeDeclaration(node: FlowchartNodeItem): string {
  const safeLabel = node.label.replace(/"/g, "'").trim() || node.id;
  switch (node.shape) {
    case 'round':
      return `${node.id}(${safeLabel})`;
    case 'stadium':
      return `${node.id}([${safeLabel}])`;
    case 'circle':
      return `${node.id}((${safeLabel}))`;
    case 'rhombus':
      return `${node.id}{${safeLabel}}`;
    case 'hexagon':
      return `${node.id}{{${safeLabel}}}`;
    case 'subroutine':
      return `${node.id}[[${safeLabel}]]`;
    case 'cylinder':
      return `${node.id}[(${safeLabel})]`;
    case 'parallelogram':
      return `${node.id}[/${safeLabel}/]`;
    case 'rect':
    default:
      return `${node.id}[${safeLabel}]`;
  }
}

function parseStyleDeclarations(raw: string): FlowchartNodeStyle {
  let fill: string | undefined;
  let stroke: string | undefined;
  let color: string | undefined;

  for (const part of raw.split(',')) {
    const [k, v] = part.split(':').map((s) => s.trim());
    if (!k || !v) {
      continue;
    }
    if (k === 'fill') {
      fill = v;
    } else if (k === 'stroke') {
      stroke = v;
    } else if (k === 'color') {
      color = v;
    }
  }

  return {
    ...(fill ? { fill } : {}),
    ...(stroke ? { stroke } : {}),
    ...(color ? { color } : {}),
  };
}

function extractTrailingMetaComments(source: string): string[] {
  return source
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => META_COMMENT_RE.test(line));
}

/**
 * Parses Mermaid `flowchart` / `graph` source into a structured `FlowchartDocumentModel`.
 */
export function parseFlowchartModel(mermaidSource: string): FlowchartDocumentModel {
  const lines = mermaidSource.replace(/\r\n/g, '\n').split('\n');
  let direction: FlowchartDirection = 'TD';

  const nodeMap = new Map<
    string,
    {
      id: string;
      label: string;
      shape: FlowchartVisualShape;
      parentSubgraphId?: string;
      style?: FlowchartNodeStyle;
    }
  >();
  const nodeOrder: string[] = [];
  const subgraphs: FlowchartSubgraphItem[] = [];
  const subgraphStack: string[] = [];
  const edges: FlowchartEdgeItem[] = [];
  const edgePairCounts = new Map<string, number>();

  const upsertNode = (
    parsed: { id: string; label?: string; shape?: FlowchartVisualShape },
    activeSubgraphId?: string,
  ): void => {
    const existing = nodeMap.get(parsed.id);
    if (!existing) {
      nodeOrder.push(parsed.id);
      nodeMap.set(parsed.id, {
        id: parsed.id,
        label: parsed.label ?? parsed.id,
        shape: parsed.shape ?? 'rect',
        ...(activeSubgraphId ? { parentSubgraphId: activeSubgraphId } : {}),
      });
      return;
    }
    if (parsed.label !== undefined) {
      existing.label = parsed.label;
    }
    if (parsed.shape !== undefined) {
      existing.shape = parsed.shape;
    }
    if (activeSubgraphId && !existing.parentSubgraphId) {
      existing.parentSubgraphId = activeSubgraphId;
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('%%')) {
      continue;
    }

    const headerMatch = trimmed.match(HEADER_RE);
    if (headerMatch?.[1]) {
      direction = headerMatch[1].toUpperCase() as FlowchartDirection;
      continue;
    }

    const sgMatch = trimmed.match(SUBGRAPH_RE);
    if (sgMatch?.[1]) {
      const sgId = sgMatch[1];
      const title = sgMatch[2]?.trim() || sgId;
      const parentSubgraphId = subgraphStack[subgraphStack.length - 1];
      subgraphs.push({
        id: sgId,
        zdId: makeSubgraphZdId(sgId),
        title,
        ...(parentSubgraphId ? { parentSubgraphId } : {}),
      });
      subgraphStack.push(sgId);
      continue;
    }

    if (/^end$/i.test(trimmed)) {
      if (subgraphStack.length > 0) {
        subgraphStack.pop();
      }
      continue;
    }

    const styleMatch = trimmed.match(STYLE_RE);
    if (styleMatch?.[1] && styleMatch[2]) {
      const targetId = styleMatch[1];
      const parsedStyle = parseStyleDeclarations(styleMatch[2]);
      const existing = nodeMap.get(targetId);
      if (existing) {
        existing.style = { ...existing.style, ...parsedStyle };
      } else {
        nodeOrder.push(targetId);
        nodeMap.set(targetId, {
          id: targetId,
          label: targetId,
          shape: 'rect',
          style: parsedStyle,
        });
      }
      continue;
    }

    const currentSubgraphId = subgraphStack[subgraphStack.length - 1];

    const edgeMatch = trimmed.match(EDGE_LINE_RE);
    if (edgeMatch) {
      const fromId = edgeMatch[1] ?? '';
      const fromNode = parseNodeTokenFromGroups(fromId, edgeMatch.slice(2, 11));
      const op = edgeMatch[11] ?? '-->';
      const edgeLabel = (edgeMatch[12] ?? '').trim();
      const toId = edgeMatch[13] ?? '';
      const toNode = parseNodeTokenFromGroups(toId, edgeMatch.slice(14, 23));

      if (fromId && toId) {
        upsertNode(fromNode, currentSubgraphId);
        upsertNode(toNode, currentSubgraphId);

        const pairKey = `${fromId}->${toId}`;
        const occ = edgePairCounts.get(pairKey) ?? 0;
        edgePairCounts.set(pairKey, occ + 1);
        const zdId = makeEdgeZdId(fromId, toId, occ);
        const { lineStyle, sourceArrow, targetArrow } = decodeEdgeOperator(op);

        edges.push({
          id: zdId,
          zdId,
          from: fromId,
          to: toId,
          label: edgeLabel,
          lineStyle,
          sourceArrow,
          targetArrow,
        });
      }
      continue;
    }

    const standaloneMatch = trimmed.match(STANDALONE_NODE_RE);
    if (standaloneMatch?.[1]) {
      const parsed = parseNodeTokenFromGroups(
        standaloneMatch[1],
        standaloneMatch.slice(2, 11),
      );
      upsertNode(parsed, currentSubgraphId);
    }
  }

  const nodes: FlowchartNodeItem[] = nodeOrder
    .map((id) => nodeMap.get(id))
    .filter((n): n is NonNullable<typeof n> => n !== undefined)
    .map((n) => ({
      id: n.id,
      zdId: makeNodeZdId(n.id),
      label: n.label,
      shape: n.shape,
      ...(n.parentSubgraphId ? { parentSubgraphId: n.parentSubgraphId } : {}),
      ...(n.style && (n.style.fill || n.style.stroke || n.style.color)
        ? { style: n.style }
        : {}),
    }));

  return {
    direction,
    nodes,
    subgraphs,
    edges,
  };
}

/**
 * Serializes a `FlowchartDocumentModel` back into clean, human-readable Mermaid `flowchart` code,
 * preserving `%% @zd-meta` comments when `originalSource` is supplied.
 */
export function serializeFlowchartModel(
  model: FlowchartDocumentModel,
  originalSource?: string,
): string {
  const lines: string[] = [`flowchart ${model.direction}`];

  const emitSubgraph = (
    sg: FlowchartSubgraphItem,
    indent: string,
  ): void => {
    lines.push(`${indent}subgraph ${sg.id}[${sg.title}]`);
    const childNodes = model.nodes.filter((n) => n.parentSubgraphId === sg.id);
    for (const node of childNodes) {
      lines.push(`${indent}  ${formatNodeDeclaration(node)}`);
    }
    const childSgs = model.subgraphs.filter((s) => s.parentSubgraphId === sg.id);
    for (const childSg of childSgs) {
      emitSubgraph(childSg, `${indent}  `);
    }
    lines.push(`${indent}end`);
  };

  // Top-level nodes first
  const rootNodes = model.nodes.filter((n) => !n.parentSubgraphId);
  for (const node of rootNodes) {
    lines.push(`  ${formatNodeDeclaration(node)}`);
  }

  // Top-level subgraphs (recursively emitting nested subgraphs & member nodes)
  const rootSubgraphs = model.subgraphs.filter((s) => !s.parentSubgraphId);
  for (const sg of rootSubgraphs) {
    emitSubgraph(sg, '  ');
  }

  // Edges
  for (const edge of model.edges) {
    const op = encodeEdgeOperator(
      edge.lineStyle,
      edge.sourceArrow,
      edge.targetArrow,
    );
    const labelSegment = edge.label.trim() ? `|${edge.label.trim()}|` : '';
    lines.push(`  ${edge.from} ${op}${labelSegment} ${edge.to}`);
  }

  // Per-node style directives
  for (const node of model.nodes) {
    if (!node.style) {
      continue;
    }
    const props: string[] = [];
    if (node.style.fill) {
      props.push(`fill:${node.style.fill}`);
    }
    if (node.style.stroke) {
      props.push(`stroke:${node.style.stroke}`);
    }
    if (node.style.color) {
      props.push(`color:${node.style.color}`);
    }
    if (props.length > 0) {
      lines.push(`  style ${node.id} ${props.join(',')}`);
    }
  }

  if (originalSource) {
    const metaLines = extractTrailingMetaComments(originalSource);
    if (metaLines.length > 0) {
      lines.push(...metaLines);
    }
  }

  return lines.join('\n');
}

export function generateNextFlowchartNodeId(
  existingIds: ReadonlySet<string>,
): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let i = 0; i < letters.length; i += 1) {
    const candidate = letters[i]!;
    if (!existingIds.has(candidate)) {
      return candidate;
    }
  }
  let n = 1;
  while (existingIds.has(`N${n}`)) {
    n += 1;
  }
  return `N${n}`;
}

export function generateNextSubgraphId(
  existingIds: ReadonlySet<string>,
): string {
  let n = 1;
  while (existingIds.has(`SG${n}`)) {
    n += 1;
  }
  return `SG${n}`;
}
