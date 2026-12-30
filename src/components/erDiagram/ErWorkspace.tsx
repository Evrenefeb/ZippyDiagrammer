import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import dagre from '@dagrejs/dagre';
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type OnNodesChange,
  type OnSelectionChangeFunc,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import {
  loadGridConfig,
  resolveGridCssColor,
  subscribeTopBarCommands,
  type GridConfig,
} from '@/components/layout/menuCommands';
import { defaultAdapterRegistry } from '@/core/adapters';
import { CANVAS_SCOPE_CLASS } from '@/core/contracts';
import { ErEdge, type ErRfEdge } from './ErEdge';
import {
  generateNextErId,
  makeErEdgeZdId,
  makeErNodeZdId,
  parseErModel,
  sanitizeErId,
  serializeErModel,
  type ErAttributeItem,
  type ErCardinality,
  type ErDocumentModel,
  type ErEntityItem,
  type ErEntityKind,
  type ErRelationItem,
} from './erModel';
import { ErNode, type ErRfNode } from './ErNode';
import { ErPalette } from './ErPalette';

export interface ErWorkspaceProps {
  readonly store?: BoundDiagramStore;
  readonly style?: CSSProperties;
  readonly className?: string;
}

const NODE_TYPES = {
  erNode: ErNode,
};

const EDGE_TYPES = {
  erEdge: ErEdge,
};

interface StoredPosition {
  readonly x: number;
  readonly y: number;
}

interface StoredEdgeHandles {
  readonly sourceHandle?: string;
  readonly targetHandle?: string;
}

interface ClipboardPayload {
  readonly entities: readonly ErEntityItem[];
  readonly relations: readonly ErRelationItem[];
  readonly positions: Readonly<Record<string, StoredPosition>>;
}

function loadErLayout(diagramId: string): Record<string, StoredPosition> {
  try {
    const raw = window.localStorage.getItem(`zd:er-layout:${diagramId}`);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return {};
    }
    return parsed as Record<string, StoredPosition>;
  } catch {
    return {};
  }
}

function saveErLayout(
  diagramId: string,
  positions: Record<string, StoredPosition>,
): void {
  try {
    window.localStorage.setItem(
      `zd:er-layout:${diagramId}`,
      JSON.stringify(positions),
    );
  } catch {
    // Ignore storage quota errors
  }
}

function loadErEdgeHandles(
  diagramId: string,
): Record<string, StoredEdgeHandles> {
  try {
    const raw = window.localStorage.getItem(`zd:er-handles:${diagramId}`);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return {};
    }
    const result: Record<string, StoredEdgeHandles> = {};
    for (const [key, val] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (val && typeof val === 'object') {
        const entry = val as Partial<StoredEdgeHandles>;
        result[key] = {
          ...(typeof entry.sourceHandle === 'string' && entry.sourceHandle
            ? { sourceHandle: entry.sourceHandle }
            : {}),
          ...(typeof entry.targetHandle === 'string' && entry.targetHandle
            ? { targetHandle: entry.targetHandle }
            : {}),
        };
      }
    }
    return result;
  } catch {
    return {};
  }
}

function saveErEdgeHandles(
  diagramId: string,
  handles: Record<string, StoredEdgeHandles>,
): void {
  try {
    window.localStorage.setItem(
      `zd:er-handles:${diagramId}`,
      JSON.stringify(handles),
    );
  } catch {
    // Ignore storage quota errors
  }
}

function computeErDagreLayout(
  model: ErDocumentModel,
): Record<string, StoredPosition> {
  const g = new dagre.graphlib.Graph();
  g.setGraph({
    rankdir: 'TB',
    nodesep: 96,
    ranksep: 108,
    marginx: 40,
    marginy: 40,
  });
  g.setDefaultEdgeLabel(() => ({}));

  for (const entity of model.entities) {
    const rows = Math.max(1, entity.attributes.length);
    const height = 54 + rows * 28;
    g.setNode(entity.id, { width: 230, height });
  }

  for (const rel of model.relations) {
    if (g.hasNode(rel.from) && g.hasNode(rel.to)) {
      g.setEdge(rel.from, rel.to);
    }
  }

  dagre.layout(g);

  const result: Record<string, StoredPosition> = {};
  for (const entity of model.entities) {
    const pos = g.node(entity.id);
    if (pos) {
      result[entity.zdId] = {
        x: Math.round(pos.x - pos.width / 2),
        y: Math.round(pos.y - pos.height / 2),
      };
    }
  }
  return result;
}

function sameStringArray(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}

/**
 * Crow's Foot SVG Markers using `orient="auto-start-reverse"` so each marker
 * renders correctly at both `markerStart` (source) and `markerEnd` (target).
 * Point `(18, 9)` touches the entity border; `(0, 9)` faces along the edge.
 */
function ErMarkerDefs() {
  const variants = [
    { suffix: '', stroke: '#94a3b8' },
    { suffix: '-selected', stroke: '#38bdf8' },
  ] as const;

  return (
    <svg
      width="0"
      height="0"
      aria-hidden="true"
      className="pointer-events-none absolute"
    >
      <defs>
        {variants.map(({ suffix, stroke }) => (
          <g key={`er-markers${suffix}`}>
            {/* Exactly one (||): two perpendicular bars */}
            <marker
              id={`zd-er-exactly-one${suffix}`}
              viewBox="0 0 20 18"
              refX="18"
              refY="9"
              markerWidth="16"
              markerHeight="14"
              orient="auto-start-reverse"
            >
              <path
                d="M 10 3 L 10 15 M 15 3 L 15 15"
                fill="none"
                stroke={stroke}
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </marker>

            {/* Zero or one (o|): circle + bar */}
            <marker
              id={`zd-er-zero-or-one${suffix}`}
              viewBox="0 0 20 18"
              refX="18"
              refY="9"
              markerWidth="16"
              markerHeight="14"
              orient="auto-start-reverse"
            >
              <circle
                cx="6"
                cy="9"
                r="3.2"
                fill="#0f172a"
                stroke={stroke}
                strokeWidth="1.7"
              />
              <path
                d="M 14 3 L 14 15"
                fill="none"
                stroke={stroke}
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </marker>

            {/* Zero or more (o{): circle + crow's foot */}
            <marker
              id={`zd-er-zero-or-more${suffix}`}
              viewBox="0 0 22 18"
              refX="20"
              refY="9"
              markerWidth="18"
              markerHeight="14"
              orient="auto-start-reverse"
            >
              <circle
                cx="5"
                cy="9"
                r="3.2"
                fill="#0f172a"
                stroke={stroke}
                strokeWidth="1.7"
              />
              <path
                d="M 11 9 L 20 3 M 11 9 L 20 9 M 11 9 L 20 15"
                fill="none"
                stroke={stroke}
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </marker>

            {/* One or more (|{): bar + crow's foot */}
            <marker
              id={`zd-er-one-or-more${suffix}`}
              viewBox="0 0 22 18"
              refX="20"
              refY="9"
              markerWidth="18"
              markerHeight="14"
              orient="auto-start-reverse"
            >
              <path
                d="M 8 3 L 8 15 M 11 9 L 20 3 M 11 9 L 20 9 M 11 9 L 20 15"
                fill="none"
                stroke={stroke}
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </marker>
          </g>
        ))}
      </defs>
    </svg>
  );
}

function ErWorkspaceInner({
  store = useDiagramStore,
  style,
  className = '',
}: ErWorkspaceProps) {
  const diagramId = store((s) => s.documentId);
  const mermaidSource = store((s) => s.mermaidSource);
  const activeThemeId = store((s) => s.activeThemeId);
  const setMermaidSource = store((s) => s.setMermaidSource);
  const commitValidRender = store((s) => s.commitValidRender);
  const setSelectedElementId = store((s) => s.setSelectedElementId);

  const isDark = activeThemeId === 'dark-neon';
  const reactFlow = useReactFlow();
  const containerRef = useRef<HTMLDivElement>(null);

  const [gridConfig, setGridConfig] = useState<GridConfig>(() =>
    loadGridConfig(),
  );
  const [clickToPlace, setClickToPlace] = useState(false);
  const [armedKind, setArmedKind] = useState<ErEntityKind | null>(null);

  // Per user specification: default new relationship is Many-to-many (`zero-or-more` <-> `zero-or-more`)
  const [defaultLeftCard, setDefaultLeftCard] =
    useState<ErCardinality>('zero-or-more');
  const [defaultRightCard, setDefaultRightCard] =
    useState<ErCardinality>('zero-or-more');
  const [defaultIdentifying, setDefaultIdentifying] = useState(true);

  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [selectedEdgeIds, setSelectedEdgeIds] = useState<string[]>([]);
  const [clipboard, setClipboard] = useState<ClipboardPayload | null>(null);

  const positionsRef = useRef<Record<string, StoredPosition>>({});
  const edgeHandlesRef = useRef<Record<string, StoredEdgeHandles>>({});
  const mermaidSourceRef = useRef(mermaidSource);
  mermaidSourceRef.current = mermaidSource;

  const model = useMemo(() => parseErModel(mermaidSource), [mermaidSource]);
  const modelRef = useRef(model);
  modelRef.current = model;

  const [rfNodes, setRfNodes, onNodesChangeBase] = useNodesState<ErRfNode>([]);
  const [rfEdges, setRfEdges, onEdgesChange] = useEdgesState<ErRfEdge>([]);

  // Load persisted positions & handle bindings per diagramId
  useEffect(() => {
    positionsRef.current = loadErLayout(diagramId);
    edgeHandlesRef.current = loadErEdgeHandles(diagramId);
  }, [diagramId]);

  // Parse & validate Mermaid source for SyntaxErrorBanner and store parsedDiagram
  useEffect(() => {
    const timerId = window.setTimeout(() => {
      const adapter = defaultAdapterRegistry.get('er');
      if (!adapter) {
        return;
      }
      const parsed = adapter.parse(mermaidSource);
      const latest = store.getState();
      if (!parsed.ok) {
        latest.reportSyntaxError(parsed.error);
        return;
      }
      if (
        latest.parsedDiagram?.rawSource !== mermaidSource ||
        latest.parsedDiagram?.diagramType !== 'er'
      ) {
        commitValidRender(parsed.value, latest.lastUpdateSource);
      } else if (latest.syntaxError !== null) {
        latest.reportSyntaxError(null);
      }
    }, 150);

    return () => window.clearTimeout(timerId);
  }, [commitValidRender, mermaidSource, store]);

  const commitModel = useCallback(
    (nextModel: ErDocumentModel) => {
      const serialized = serializeErModel(
        nextModel,
        mermaidSourceRef.current,
      );
      setMermaidSource(serialized, 'canvas');
    },
    [setMermaidSource],
  );

  // Stable inline callbacks for React.memo nodes & edges
  const handleRenameEntity = useCallback(
    (entityId: string, nextName: string) => {
      const cur = modelRef.current;
      const sanitized = sanitizeErId(nextName);
      if (!sanitized || sanitized === entityId) {
        return;
      }
      if (cur.entities.some((e) => e.id === sanitized)) {
        return;
      }

      const oldZdId = makeErNodeZdId(entityId);
      const newZdId = makeErNodeZdId(sanitized);
      if (positionsRef.current[oldZdId]) {
        positionsRef.current = {
          ...positionsRef.current,
          [newZdId]: positionsRef.current[oldZdId]!,
        };
        saveErLayout(diagramId, positionsRef.current);
      }

      commitModel({
        entities: cur.entities.map((e) =>
          e.id === entityId
            ? { ...e, id: sanitized, zdId: newZdId, name: sanitized }
            : e,
        ),
        relations: cur.relations.map((r) => ({
          ...r,
          from: r.from === entityId ? sanitized : r.from,
          to: r.to === entityId ? sanitized : r.to,
        })),
      });
    },
    [commitModel, diagramId],
  );

  const handleUpdateAttribute = useCallback(
    (entityId: string, index: number, nextAttr: ErAttributeItem) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        entities: cur.entities.map((e) => {
          if (e.id !== entityId) {
            return e;
          }
          const nextAttrs = [...e.attributes];
          nextAttrs[index] = nextAttr;
          return { ...e, attributes: nextAttrs };
        }),
      });
    },
    [commitModel],
  );

  const handleDeleteAttribute = useCallback(
    (entityId: string, index: number) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        entities: cur.entities.map((e) =>
          e.id === entityId
            ? {
                ...e,
                attributes: e.attributes.filter((_, i) => i !== index),
              }
            : e,
        ),
      });
    },
    [commitModel],
  );

  const handleAddAttribute = useCallback(
    (entityId: string) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        entities: cur.entities.map((e) => {
          if (e.id !== entityId) {
            return e;
          }
          const nextIdx = e.attributes.length + 1;
          const nextAttr: ErAttributeItem =
            e.kind === 'table'
              ? { type: 'string', name: `Row${nextIdx}`, key: '' }
              : { type: 'string', name: `field${nextIdx}`, key: '' };
          return {
            ...e,
            attributes: [...e.attributes, nextAttr],
          };
        }),
      });
    },
    [commitModel],
  );

  const handleRenameEdge = useCallback(
    (edgeZdId: string, nextLabel: string) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        relations: cur.relations.map((r) =>
          r.zdId === edgeZdId ? { ...r, label: nextLabel } : r,
        ),
      });
    },
    [commitModel],
  );

  // Sync AST -> React Flow nodes & edges
  useEffect(() => {
    const missingPositions = model.entities.some(
      (e) => !positionsRef.current[e.zdId],
    );
    if (missingPositions && model.entities.length > 0) {
      const computed = computeErDagreLayout(model);
      for (const entity of model.entities) {
        if (!positionsRef.current[entity.zdId] && computed[entity.zdId]) {
          positionsRef.current[entity.zdId] = computed[entity.zdId]!;
        }
      }
      saveErLayout(diagramId, positionsRef.current);
    }

    const selectedNodeSet = new Set(selectedNodeIds);
    const nextNodes: ErRfNode[] = model.entities.map((entity, idx) => {
      const pos = positionsRef.current[entity.zdId] ?? {
        x: 120 + idx * 290,
        y: 120,
      };
      return {
        id: entity.id,
        type: 'erNode',
        position: pos,
        selected: selectedNodeSet.has(entity.id),
        data: {
          entityId: entity.id,
          zdId: entity.zdId,
          name: entity.name,
          kind: entity.kind,
          attributes: entity.attributes,
          isDark,
          onRenameEntity: handleRenameEntity,
          onUpdateAttribute: handleUpdateAttribute,
          onDeleteAttribute: handleDeleteAttribute,
          onAddAttribute: handleAddAttribute,
        },
      };
    });

    const selectedEdgeSet = new Set(selectedEdgeIds);
    const savedHandles = edgeHandlesRef.current;
    const nextEdges: ErRfEdge[] = model.relations.map((rel) => {
      const boundHandles = savedHandles[rel.zdId];
      return {
        id: rel.zdId,
        type: 'erEdge',
        source: rel.from,
        target: rel.to,
        sourceHandle: boundHandles?.sourceHandle ?? 'bottom-center',
        targetHandle: boundHandles?.targetHandle ?? 'top-center',
        selected: selectedEdgeSet.has(rel.zdId),
        data: {
          zdId: rel.zdId,
          label: rel.label,
          leftCard: rel.leftCard,
          rightCard: rel.rightCard,
          identifying: rel.identifying,
          onRename: handleRenameEdge,
        },
      };
    });

    setRfNodes(nextNodes);
    setRfEdges(nextEdges);
  }, [
    diagramId,
    handleAddAttribute,
    handleDeleteAttribute,
    handleRenameEdge,
    handleRenameEntity,
    handleUpdateAttribute,
    isDark,
    model,
    selectedEdgeIds,
    selectedNodeIds,
    setRfEdges,
    setRfNodes,
  ]);

  const handleNodesChange: OnNodesChange<ErRfNode> = useCallback(
    (changes) => {
      onNodesChangeBase(changes);
      let moved = false;
      for (const ch of changes) {
        if (ch.type === 'position' && ch.position && !ch.dragging) {
          positionsRef.current[makeErNodeZdId(ch.id)] = {
            x: Math.round(ch.position.x),
            y: Math.round(ch.position.y),
          };
          moved = true;
        }
      }
      if (moved) {
        saveErLayout(diagramId, positionsRef.current);
      }
    },
    [diagramId, onNodesChangeBase],
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) {
        return;
      }
      const cur = modelRef.current;
      const occ = cur.relations.filter(
        (r) => r.from === connection.source && r.to === connection.target,
      ).length;
      const zdId = makeErEdgeZdId(connection.source, connection.target, occ);

      const nextEdgeHandles = { ...edgeHandlesRef.current };
      nextEdgeHandles[zdId] = {
        ...(connection.sourceHandle
          ? { sourceHandle: connection.sourceHandle }
          : {}),
        ...(connection.targetHandle
          ? { targetHandle: connection.targetHandle }
          : {}),
      };
      edgeHandlesRef.current = nextEdgeHandles;
      saveErEdgeHandles(diagramId, nextEdgeHandles);

      commitModel({
        ...cur,
        relations: [
          ...cur.relations,
          {
            id: zdId,
            zdId,
            from: connection.source,
            to: connection.target,
            leftCard: defaultLeftCard,
            rightCard: defaultRightCard,
            identifying: defaultIdentifying,
            label: 'relates',
          },
        ],
      });
    },
    [
      commitModel,
      defaultIdentifying,
      defaultLeftCard,
      defaultRightCard,
      diagramId,
    ],
  );

  const handleSelectionChange: OnSelectionChangeFunc = useCallback(
    ({ nodes, edges }) => {
      const nextNodeIds = nodes.map((n) => n.id);
      const nextEdgeIds = edges.map((e) => e.id);

      setSelectedNodeIds((prev) =>
        sameStringArray(prev, nextNodeIds) ? prev : nextNodeIds,
      );
      setSelectedEdgeIds((prev) =>
        sameStringArray(prev, nextEdgeIds) ? prev : nextEdgeIds,
      );

      if (nextNodeIds.length === 1 && nextEdgeIds.length === 0) {
        setSelectedElementId(makeErNodeZdId(nextNodeIds[0]!));
      } else if (nextEdgeIds.length === 1 && nextNodeIds.length === 0) {
        setSelectedElementId(nextEdgeIds[0]!);
      } else {
        setSelectedElementId(null);
      }
    },
    [setSelectedElementId],
  );

  const placeEntityAt = useCallback(
    (kind: ErEntityKind, pos: StoredPosition) => {
      const cur = modelRef.current;
      const newId = generateNextErId(cur, kind);
      const zdId = makeErNodeZdId(newId);
      positionsRef.current[zdId] = {
        x: Math.round(pos.x),
        y: Math.round(pos.y),
      };
      saveErLayout(diagramId, positionsRef.current);

      const defaultAttributes: readonly ErAttributeItem[] =
        kind === 'table'
          ? [
              { type: 'int', name: 'UniqueID', key: 'PK' },
              { type: 'string', name: 'Row1', key: '' },
              { type: 'string', name: 'Row2', key: '' },
              { type: 'string', name: 'Row3', key: '' },
            ]
          : [
              { type: 'int', name: 'id', key: 'PK' },
              { type: 'string', name: 'name', key: '' },
            ];

      commitModel({
        ...cur,
        entities: [
          ...cur.entities,
          {
            id: newId,
            zdId,
            name: newId,
            kind,
            attributes: defaultAttributes,
          },
        ],
      });
      setSelectedNodeIds([newId]);
      setSelectedEdgeIds([]);
    },
    [commitModel, diagramId],
  );

  const handleAddOrArmEntity = useCallback(
    (kind: ErEntityKind) => {
      if (clickToPlace) {
        setArmedKind((prev) => (prev === kind ? null : kind));
        return;
      }
      const bounds = containerRef.current?.getBoundingClientRect();
      const center = bounds
        ? reactFlow.screenToFlowPosition({
            x: bounds.left + bounds.width / 2 + (Math.random() * 80 - 40),
            y: bounds.top + bounds.height / 2 + (Math.random() * 80 - 40),
          })
        : { x: 240, y: 180 };
      placeEntityAt(kind, center);
    },
    [clickToPlace, placeEntityAt, reactFlow],
  );

  const handlePaneClick = useCallback(
    (event: ReactMouseEvent) => {
      if (!armedKind) {
        return;
      }
      const pos = reactFlow.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      placeEntityAt(armedKind, pos);
      setArmedKind(null);
    },
    [armedKind, placeEntityAt, reactFlow],
  );

  const handleAutoArrange = useCallback(() => {
    const computed = computeErDagreLayout(modelRef.current);
    positionsRef.current = { ...positionsRef.current, ...computed };
    edgeHandlesRef.current = {};
    saveErLayout(diagramId, positionsRef.current);
    saveErEdgeHandles(diagramId, edgeHandlesRef.current);
    setRfNodes((prev) =>
      prev.map((node) => {
        const nextPos = computed[node.data.zdId];
        return nextPos ? { ...node, position: nextPos } : node;
      }),
    );
    window.requestAnimationFrame(() => {
      void reactFlow.fitView({ padding: 0.2, duration: 240 });
    });
  }, [diagramId, reactFlow, setRfNodes]);

  const handleChangeEntityKind = useCallback(
    (entityId: string, kind: ErEntityKind) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        entities: cur.entities.map((e) =>
          e.id === entityId ? { ...e, kind } : e,
        ),
      });
    },
    [commitModel],
  );

  const handleUpdateEdgeRelation = useCallback(
    (
      edgeZdId: string,
      patch: Partial<
        Pick<ErRelationItem, 'leftCard' | 'rightCard' | 'identifying' | 'label'>
      >,
    ) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        relations: cur.relations.map((r) =>
          r.zdId === edgeZdId ? { ...r, ...patch } : r,
        ),
      });
    },
    [commitModel],
  );

  const handleFlipEdgeDirection = useCallback(
    (edgeZdId: string) => {
      const cur = modelRef.current;
      const target = cur.relations.find((r) => r.zdId === edgeZdId);
      if (target) {
        const prevHandles = edgeHandlesRef.current[edgeZdId];
        if (prevHandles) {
          const flippedFrom = target.to;
          const flippedTo = target.from;
          const flippedOcc = cur.relations.filter(
            (r) =>
              r.zdId !== edgeZdId &&
              r.from === flippedFrom &&
              r.to === flippedTo,
          ).length;
          const nextZdId = makeErEdgeZdId(flippedFrom, flippedTo, flippedOcc);
          const nextHandles = { ...edgeHandlesRef.current };
          delete nextHandles[edgeZdId];
          nextHandles[nextZdId] = {
            ...(prevHandles.targetHandle
              ? { sourceHandle: prevHandles.targetHandle }
              : {}),
            ...(prevHandles.sourceHandle
              ? { targetHandle: prevHandles.sourceHandle }
              : {}),
          };
          edgeHandlesRef.current = nextHandles;
          saveErEdgeHandles(diagramId, nextHandles);
        }
      }
      commitModel({
        ...cur,
        relations: cur.relations.map((r) =>
          r.zdId === edgeZdId
            ? {
                ...r,
                from: r.to,
                to: r.from,
                leftCard: r.rightCard,
                rightCard: r.leftCard,
              }
            : r,
        ),
      });
    },
    [commitModel, diagramId],
  );

  // Selection Utilities
  const handleSelectConnected = useCallback(() => {
    const cur = modelRef.current;
    const visited = new Set<string>(selectedNodeIds);
    const queue = [...selectedNodeIds];
    while (queue.length > 0) {
      const id = queue.shift()!;
      for (const rel of cur.relations) {
        if (rel.from === id && !visited.has(rel.to)) {
          visited.add(rel.to);
          queue.push(rel.to);
        } else if (rel.to === id && !visited.has(rel.from)) {
          visited.add(rel.from);
          queue.push(rel.from);
        }
      }
    }
    const nextNodes = Array.from(visited);
    const nextEdges = cur.relations
      .filter((r) => visited.has(r.from) && visited.has(r.to))
      .map((r) => r.zdId);
    setSelectedNodeIds(nextNodes);
    setSelectedEdgeIds(nextEdges);
  }, [selectedNodeIds]);

  const handleGrowSelection = useCallback(() => {
    const cur = modelRef.current;
    const currentSet = new Set<string>(selectedNodeIds);
    const nextSet = new Set<string>(selectedNodeIds);
    for (const rel of cur.relations) {
      if (currentSet.has(rel.from)) {
        nextSet.add(rel.to);
      }
      if (currentSet.has(rel.to)) {
        nextSet.add(rel.from);
      }
    }
    setSelectedNodeIds(Array.from(nextSet));
  }, [selectedNodeIds]);

  const handleCopy = useCallback(() => {
    if (selectedNodeIds.length === 0) {
      return;
    }
    const cur = modelRef.current;
    const set = new Set(selectedNodeIds);
    const entities = cur.entities.filter((e) => set.has(e.id));
    const relations = cur.relations.filter(
      (r) => set.has(r.from) && set.has(r.to),
    );
    const positions: Record<string, StoredPosition> = {};
    for (const entity of entities) {
      const pos = positionsRef.current[entity.zdId];
      if (pos) {
        positions[entity.id] = pos;
      }
    }
    setClipboard({ entities, relations, positions });
  }, [selectedNodeIds]);

  const pastePayload = useCallback(
    (payload: ClipboardPayload) => {
      const cur = modelRef.current;
      const workingEntities = [...cur.entities];
      const idMap = new Map<string, string>();
      const newIds: string[] = [];

      for (const entity of payload.entities) {
        const nextId = generateNextErId(
          { entities: workingEntities, relations: cur.relations },
          entity.kind,
        );
        const nextZdId = makeErNodeZdId(nextId);
        idMap.set(entity.id, nextId);
        newIds.push(nextId);

        const origPos = payload.positions[entity.id] ?? { x: 160, y: 160 };
        positionsRef.current[nextZdId] = {
          x: origPos.x + 48,
          y: origPos.y + 48,
        };

        workingEntities.push({
          ...entity,
          id: nextId,
          zdId: nextZdId,
          name: nextId,
        });
      }

      const nextRelations = [...cur.relations];
      for (const rel of payload.relations) {
        const from = idMap.get(rel.from);
        const to = idMap.get(rel.to);
        if (from && to) {
          const zdId = makeErEdgeZdId(from, to, nextRelations.length);
          nextRelations.push({
            ...rel,
            id: zdId,
            zdId,
            from,
            to,
          });
        }
      }

      saveErLayout(diagramId, positionsRef.current);
      commitModel({ entities: workingEntities, relations: nextRelations });
      setSelectedNodeIds(newIds);
      setSelectedEdgeIds([]);
    },
    [commitModel, diagramId],
  );

  const handlePaste = useCallback(() => {
    if (clipboard) {
      pastePayload(clipboard);
    }
  }, [clipboard, pastePayload]);

  const handleDuplicate = useCallback(() => {
    if (selectedNodeIds.length === 0) {
      return;
    }
    const cur = modelRef.current;
    const set = new Set(selectedNodeIds);
    const entities = cur.entities.filter((e) => set.has(e.id));
    const relations = cur.relations.filter(
      (r) => set.has(r.from) && set.has(r.to),
    );
    const positions: Record<string, StoredPosition> = {};
    for (const entity of entities) {
      const pos = positionsRef.current[entity.zdId];
      if (pos) {
        positions[entity.id] = pos;
      }
    }
    pastePayload({ entities, relations, positions });
  }, [pastePayload, selectedNodeIds]);

  const handleDeleteSelection = useCallback(() => {
    if (selectedNodeIds.length === 0 && selectedEdgeIds.length === 0) {
      return;
    }
    const cur = modelRef.current;
    const nodeSet = new Set(selectedNodeIds);
    const edgeSet = new Set(selectedEdgeIds);

    commitModel({
      entities: cur.entities.filter((e) => !nodeSet.has(e.id)),
      relations: cur.relations.filter(
        (r) =>
          !edgeSet.has(r.zdId) && !nodeSet.has(r.from) && !nodeSet.has(r.to),
      ),
    });
    setSelectedNodeIds([]);
    setSelectedEdgeIds([]);
    setSelectedElementId(null);
  }, [commitModel, selectedEdgeIds, selectedNodeIds, setSelectedElementId]);

  // Subscribe to TopBar commands (zoom, fitView, grid)
  useEffect(() => {
    return subscribeTopBarCommands((cmd) => {
      if (cmd.type === 'zoom-in') {
        void reactFlow.zoomIn({ duration: 150 });
      } else if (cmd.type === 'zoom-out') {
        void reactFlow.zoomOut({ duration: 150 });
      } else if (cmd.type === 'fit-view') {
        void reactFlow.fitView({ padding: 0.2, duration: 200 });
      } else if (cmd.type === 'set-grid-config') {
        setGridConfig(cmd.config);
      }
    });
  }, [reactFlow]);

  // Keyboard Delete / Backspace / Escape
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest(
          'input, textarea, select, [contenteditable="true"], .cm-editor',
        )
      ) {
        return;
      }
      if (event.key === 'Escape' && armedKind) {
        setArmedKind(null);
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (selectedNodeIds.length > 0 || selectedEdgeIds.length > 0) {
          event.preventDefault();
          handleDeleteSelection();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [armedKind, handleDeleteSelection, selectedEdgeIds, selectedNodeIds]);

  const selectedEntity = useMemo(() => {
    if (selectedNodeIds.length !== 1) {
      return null;
    }
    return model.entities.find((e) => e.id === selectedNodeIds[0]) ?? null;
  }, [model.entities, selectedNodeIds]);

  const selectedEdge = useMemo(() => {
    if (selectedEdgeIds.length !== 1) {
      return null;
    }
    return model.relations.find((r) => r.zdId === selectedEdgeIds[0]) ?? null;
  }, [model.relations, selectedEdgeIds]);

  return (
    <div
      ref={containerRef}
      style={style}
      data-zd-canvas-workspace="er"
      className={`${CANVAS_SCOPE_CLASS} relative h-full w-full overflow-hidden ${
        armedKind ? 'cursor-crosshair' : ''
      } ${className}`}
    >
      <ErMarkerDefs />

      <ErPalette
        clickToPlace={clickToPlace}
        armedKind={armedKind}
        defaultLeftCard={defaultLeftCard}
        defaultRightCard={defaultRightCard}
        defaultIdentifying={defaultIdentifying}
        selectedEntityCount={selectedNodeIds.length}
        selectedEdgeCount={selectedEdgeIds.length}
        selectedEntity={selectedEntity}
        selectedEdge={selectedEdge}
        canPaste={clipboard !== null}
        onAutoArrange={handleAutoArrange}
        onToggleClickToPlace={(next) => {
          setClickToPlace(next);
          if (!next) {
            setArmedKind(null);
          }
        }}
        onAddOrArmEntity={handleAddOrArmEntity}
        onChangeDefaultLeftCard={setDefaultLeftCard}
        onChangeDefaultRightCard={setDefaultRightCard}
        onToggleDefaultIdentifying={setDefaultIdentifying}
        onAddAttribute={handleAddAttribute}
        onChangeEntityKind={handleChangeEntityKind}
        onUpdateEdgeRelation={handleUpdateEdgeRelation}
        onFlipEdgeDirection={handleFlipEdgeDirection}
        onSelectConnected={handleSelectConnected}
        onGrowSelection={handleGrowSelection}
        onCopy={handleCopy}
        onPaste={handlePaste}
        onDuplicate={handleDuplicate}
        onDeleteSelection={handleDeleteSelection}
      />

      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodesChange={handleNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={handleConnect}
        onSelectionChange={handleSelectionChange}
        onPaneClick={handlePaneClick}
        connectionMode={ConnectionMode.Loose}
        selectionOnDrag
        selectionMode={SelectionMode.Partial}
        panOnDrag={[1, 2]}
        panOnScroll={false}
        zoomOnScroll
        fitView
        fitViewOptions={{ padding: 0.25 }}
        minZoom={0.2}
        maxZoom={2.5}
        deleteKeyCode={null}
        proOptions={{ hideAttribution: true }}
      >
        {gridConfig.visible ? (
          <Background
            variant={BackgroundVariant.Dots}
            gap={20}
            size={gridConfig.size}
            color={resolveGridCssColor(gridConfig)}
          />
        ) : null}
        <Controls position="top-right" showInteractive />
        <MiniMap
          position="bottom-right"
          pannable
          zoomable
          nodeColor={isDark ? '#f59e0b' : '#d97706'}
          maskColor={
            isDark ? 'rgba(2, 6, 23, 0.7)' : 'rgba(241, 245, 249, 0.7)'
          }
          className="!rounded-lg !border !border-slate-700/80"
        />
      </ReactFlow>
    </div>
  );
}

export function ErWorkspace(props: ErWorkspaceProps) {
  return (
    <ReactFlowProvider>
      <ErWorkspaceInner {...props} />
    </ReactFlowProvider>
  );
}
