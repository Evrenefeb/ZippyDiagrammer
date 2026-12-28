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

export interface StoredFlowchartLayout {
  readonly edgeRouting: FlowchartEdgeRouting;
  readonly nodes: Record<string, StoredNodeLayout>;
}

const STORAGE_PREFIX = 'zd:layout:';

const DEFAULT_LAYOUT: StoredFlowchartLayout = {
  edgeRouting: 'curved',
  nodes: {},
};

export function loadFlowchartLayout(documentId: string): StoredFlowchartLayout {
  if (typeof window === 'undefined' || !documentId) {
    return { edgeRouting: 'curved', nodes: {} };
  }
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${documentId}`);
    if (!raw) {
      return { edgeRouting: 'curved', nodes: {} };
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
    return { edgeRouting, nodes };
  } catch {
    return { ...DEFAULT_LAYOUT, nodes: {} };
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
