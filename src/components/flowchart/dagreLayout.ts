import dagre from '@dagrejs/dagre';
import type {
  FlowchartDocumentModel,
  FlowchartVisualShape,
} from './flowchartModel';
import type { StoredNodeLayout } from './layoutStorage';

const DEFAULT_NODE_WIDTH = 160;
const DEFAULT_NODE_HEIGHT = 56;
const SUBGRAPH_PADDING_X = 36;
const SUBGRAPH_PADDING_TOP = 48;
const SUBGRAPH_PADDING_BOTTOM = 28;

export function getDefaultNodeDimensions(shape: FlowchartVisualShape): {
  readonly width: number;
  readonly height: number;
} {
  switch (shape) {
    case 'circle':
      return { width: 88, height: 88 };
    case 'rhombus':
      return { width: 150, height: 86 };
    case 'cylinder':
      return { width: 148, height: 74 };
    case 'hexagon':
      return { width: 164, height: 64 };
    default:
      return { width: DEFAULT_NODE_WIDTH, height: DEFAULT_NODE_HEIGHT };
  }
}

/**
 * Computes hierarchical positions for all nodes and subgraph containers using `@dagrejs/dagre`.
 * Returns coordinates keyed by deterministic `zdId` (`flowchart:node:...` / `flowchart:subgraph:...`).
 */
export function computeDagreLayout(
  model: FlowchartDocumentModel,
): Record<string, StoredNodeLayout> {
  const g = new dagre.graphlib.Graph({ compound: true });
  const rankdir = model.direction === 'TD' ? 'TB' : model.direction;

  g.setGraph({
    rankdir,
    nodesep: 56,
    ranksep: 76,
    marginx: 40,
    marginy: 40,
  });
  g.setDefaultEdgeLabel(() => ({}));

  for (const sg of model.subgraphs) {
    g.setNode(sg.id, {
      label: sg.title,
      clusterLabelPos: 'top',
      paddingLeft: SUBGRAPH_PADDING_X,
      paddingRight: SUBGRAPH_PADDING_X,
      paddingTop: SUBGRAPH_PADDING_TOP,
      paddingBottom: SUBGRAPH_PADDING_BOTTOM,
    });
  }

  for (const sg of model.subgraphs) {
    if (sg.parentSubgraphId) {
      g.setParent(sg.id, sg.parentSubgraphId);
    }
  }

  for (const node of model.nodes) {
    const dims = getDefaultNodeDimensions(node.shape);
    g.setNode(node.id, { width: dims.width, height: dims.height });
    if (node.parentSubgraphId) {
      g.setParent(node.id, node.parentSubgraphId);
    }
  }

  for (const edge of model.edges) {
    if (g.hasNode(edge.from) && g.hasNode(edge.to)) {
      g.setEdge(edge.from, edge.to);
    }
  }

  dagre.layout(g);

  const absPositions = new Map<
    string,
    { x: number; y: number; width: number; height: number }
  >();

  for (const sg of model.subgraphs) {
    const positioned = g.node(sg.id) as
      | { x?: number; y?: number; width?: number; height?: number }
      | undefined;
    const width = Math.max(240, Math.round(positioned?.width ?? 280));
    const height = Math.max(160, Math.round(positioned?.height ?? 180));
    const cx = positioned?.x ?? width / 2;
    const cy = positioned?.y ?? height / 2;
    absPositions.set(sg.id, {
      x: Math.round(cx - width / 2),
      y: Math.round(cy - height / 2),
      width,
      height,
    });
  }

  for (const node of model.nodes) {
    const dims = getDefaultNodeDimensions(node.shape);
    const positioned = g.node(node.id) as
      | { x?: number; y?: number; width?: number; height?: number }
      | undefined;
    const width = Math.round(positioned?.width ?? dims.width);
    const height = Math.round(positioned?.height ?? dims.height);
    const cx = positioned?.x ?? width / 2;
    const cy = positioned?.y ?? height / 2;
    absPositions.set(node.id, {
      x: Math.round(cx - width / 2),
      y: Math.round(cy - height / 2),
      width,
      height,
    });
  }

  const result: Record<string, StoredNodeLayout> = {};

  // React Flow expects child positions relative to parent subgraph!
  for (const sg of model.subgraphs) {
    const pos = absPositions.get(sg.id);
    if (!pos) {
      continue;
    }
    const parentPos = sg.parentSubgraphId
      ? absPositions.get(sg.parentSubgraphId)
      : undefined;
    result[sg.zdId] = {
      x: parentPos ? pos.x - parentPos.x : pos.x,
      y: parentPos ? pos.y - parentPos.y : pos.y,
      width: pos.width,
      height: pos.height,
    };
  }

  for (const node of model.nodes) {
    const pos = absPositions.get(node.id);
    if (!pos) {
      continue;
    }
    const parentPos = node.parentSubgraphId
      ? absPositions.get(node.parentSubgraphId)
      : undefined;
    result[node.zdId] = {
      x: parentPos ? pos.x - parentPos.x : pos.x,
      y: parentPos ? pos.y - parentPos.y : pos.y,
      width: pos.width,
      height: pos.height,
    };
  }

  return result;
}
