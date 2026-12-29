/**
 * Local-first persistence for Flowchart visual node positions (`x`, `y`, optional dimensions)
 * and edge routing preference, keyed by document ID and deterministic `data-zd-id`.
 * Keeps Mermaid syntax completely free of coordinate clutter.
 */

export type FlowchartEdgeRouting = 'curved' | 'straight' | 'step';

export interface StoredNodeLayout {
  readonly x: number;
  readonly y: number;
  readonly width?: number;
  readonly height?: number;
}

export interface StoredEdgeHandles {
  readonly sourceHandle?: string;
  readonly targetHandle?: string;
}

export interface StoredFlowchartLayout {
  readonly edgeRouting: FlowchartEdgeRouting;
  readonly nodes: Record<string, StoredNodeLayout>;
  readonly edgeHandles?: Record<string, StoredEdgeHandles>;
}

const STORAGE_PREFIX = 'zd:layout:';

const DEFAULT_LAYOUT: StoredFlowchartLayout = {
  edgeRouting: 'curved',
  nodes: {},
  edgeHandles: {},
};

export function loadFlowchartLayout(documentId: string): StoredFlowchartLayout {
  if (typeof window === 'undefined' || !documentId) {
    return { edgeRouting: 'curved', nodes: {}, edgeHandles: {} };
  }
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${documentId}`);
    if (!raw) {
      return { edgeRouting: 'curved', nodes: {}, edgeHandles: {} };
    }
    const parsed = JSON.parse(raw) as Partial<StoredFlowchartLayout>;
    const edgeRouting: FlowchartEdgeRouting =
      parsed.edgeRouting === 'straight' || parsed.edgeRouting === 'step'
        ? parsed.edgeRouting
        : 'curved';
    const nodes: Record<string, StoredNodeLayout> = {};
    if (parsed.nodes && typeof parsed.nodes === 'object') {
      for (const [key, val] of Object.entries(parsed.nodes)) {
        if (
          val &&
          typeof val.x === 'number' &&
          Number.isFinite(val.x) &&
          typeof val.y === 'number' &&
          Number.isFinite(val.y)
        ) {
          nodes[key] = {
            x: val.x,
            y: val.y,
            ...(typeof val.width === 'number' && val.width > 0
              ? { width: val.width }
              : {}),
            ...(typeof val.height === 'number' && val.height > 0
              ? { height: val.height }
              : {}),
          };
        }
      }
    }
    const edgeHandles: Record<string, StoredEdgeHandles> = {};
    if (parsed.edgeHandles && typeof parsed.edgeHandles === 'object') {
      for (const [key, val] of Object.entries(parsed.edgeHandles)) {
        if (val && typeof val === 'object') {
          edgeHandles[key] = {
            ...(typeof val.sourceHandle === 'string' && val.sourceHandle
              ? { sourceHandle: val.sourceHandle }
              : {}),
            ...(typeof val.targetHandle === 'string' && val.targetHandle
              ? { targetHandle: val.targetHandle }
              : {}),
          };
        }
      }
    }
    return { edgeRouting, nodes, edgeHandles };
  } catch {
    return { ...DEFAULT_LAYOUT, nodes: {}, edgeHandles: {} };
  }
}

export function saveFlowchartLayout(
  documentId: string,
  layout: StoredFlowchartLayout,
): void {
  if (typeof window === 'undefined' || !documentId) {
    return;
  }
  try {
    window.localStorage.setItem(
      `${STORAGE_PREFIX}${documentId}`,
      JSON.stringify(layout),
    );
  } catch {
    // Ignore storage quota or private-mode errors gracefully.
  }
}
