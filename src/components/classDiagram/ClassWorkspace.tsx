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
import { ClassEdge, type ClassRfEdge } from './ClassEdge';
import {
  generateNextClassId,
  makeClassEdgeZdId,
  makeClassNodeZdId,
  parseClassModel,
  sanitizeClassId,
  serializeClassModel,
  type ClassDocumentModel,
  type ClassNodeItem,
  type ClassNodeKind,
  type ClassNodeStyle,
  type ClassRelationItem,
  type ClassRelationKind,
} from './classModel';
import { ClassNode, type ClassRfNode } from './ClassNode';
import { ClassPalette } from './ClassPalette';

export interface ClassWorkspaceProps {
  readonly store?: BoundDiagramStore;
  readonly style?: CSSProperties;
  readonly className?: string;
}

const NODE_TYPES = {
  classNode: ClassNode,
};

const EDGE_TYPES = {
  classEdge: ClassEdge,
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
  readonly classes: readonly ClassNodeItem[];
  readonly relations: readonly ClassRelationItem[];
  readonly positions: Readonly<Record<string, StoredPosition>>;
}

function loadClassEdgeHandles(
  diagramId: string,
): Record<string, StoredEdgeHandles> {
  try {
    const raw = window.localStorage.getItem(`zd:class-handles:${diagramId}`);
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

function saveClassEdgeHandles(
  diagramId: string,
  handles: Record<string, StoredEdgeHandles>,
): void {
  try {
    window.localStorage.setItem(
      `zd:class-handles:${diagramId}`,
      JSON.stringify(handles),
    );
  } catch {
    // Ignore storage quota errors for non-critical layout cache
  }
}

function loadClassLayout(diagramId: string): Record<string, StoredPosition> {
  try {
    const raw = window.localStorage.getItem(`zd:class-layout:${diagramId}`);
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

function saveClassLayout(
  diagramId: string,
  positions: Record<string, StoredPosition>,
): void {
  try {
    window.localStorage.setItem(
      `zd:class-layout:${diagramId}`,
      JSON.stringify(positions),
    );
  } catch {
    // Ignore storage quota errors for non-critical layout cache
  }
}

function computeClassDagreLayout(
  model: ClassDocumentModel,
): Record<string, StoredPosition> {
  const g = new dagre.graphlib.Graph();
  g.setGraph({
    rankdir: 'TB',
    nodesep: 80,
    ranksep: 96,
    marginx: 40,
    marginy: 40,
  });
  g.setDefaultEdgeLabel(() => ({}));

  for (const cls of model.classes) {
    const memberLines =
      (cls.kind === 'interface' ? 0 : Math.max(1, cls.attributes.length)) +
      Math.max(1, cls.methods.length);
    const height = 56 + memberLines * 24;
    g.setNode(cls.id, { width: 220, height });
  }

  for (const rel of model.relations) {
    if (g.hasNode(rel.from) && g.hasNode(rel.to)) {
      g.setEdge(rel.from, rel.to);
    }
  }

  dagre.layout(g);

  const result: Record<string, StoredPosition> = {};
  for (const cls of model.classes) {
    const pos = g.node(cls.id);
    if (pos) {
      result[cls.zdId] = {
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

function ClassMarkerDefs() {
  return (
    <svg
      width="0"
      height="0"
      aria-hidden="true"
      className="pointer-events-none absolute"
    >
      <defs>
        {/* Open Arrow (Association / Dependency) */}
        <marker
          id="zd-cls-open-arrow-end"
          viewBox="0 0 12 12"
          refX="10"
          refY="6"
          markerWidth="10"
          markerHeight="10"
          orient="auto"
        >
          <path
            d="M 2 2 L 10 6 L 2 10"
            fill="none"
            stroke="#94a3b8"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </marker>
        <marker
          id="zd-cls-open-arrow-end-selected"
          viewBox="0 0 12 12"
          refX="10"
          refY="6"
          markerWidth="10"
          markerHeight="10"
          orient="auto"
        >
          <path
            d="M 2 2 L 10 6 L 2 10"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </marker>

        {/* Hollow Triangle (Inheritance --|>) */}
        <marker
          id="zd-cls-hollow-triangle-end"
          viewBox="0 0 14 14"
          refX="12"
          refY="7"
          markerWidth="12"
          markerHeight="12"
          orient="auto"
        >
          <path
            d="M 2 2 L 12 7 L 2 12 Z"
            fill="#0f172a"
            stroke="#94a3b8"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </marker>
        <marker
          id="zd-cls-hollow-triangle-end-selected"
          viewBox="0 0 14 14"
          refX="12"
          refY="7"
          markerWidth="12"
          markerHeight="12"
          orient="auto"
        >
          <path
            d="M 2 2 L 12 7 L 2 12 Z"
            fill="#0f172a"
            stroke="#38bdf8"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </marker>

        {/* Filled Triangle (Interface Relationship ..|>) */}
        <marker
          id="zd-cls-filled-triangle-end"
          viewBox="0 0 14 14"
          refX="12"
          refY="7"
          markerWidth="12"
          markerHeight="12"
          orient="auto"
        >
          <path d="M 2 2 L 12 7 L 2 12 Z" fill="#94a3b8" />
        </marker>
        <marker
          id="zd-cls-filled-triangle-end-selected"
          viewBox="0 0 14 14"
          refX="12"
          refY="7"
          markerWidth="12"
          markerHeight="12"
          orient="auto"
        >
          <path d="M 2 2 L 12 7 L 2 12 Z" fill="#38bdf8" />
        </marker>

        {/* Filled Diamond (Composition *--) */}
        <marker
          id="zd-cls-filled-diamond-start"
          viewBox="0 0 16 12"
          refX="2"
          refY="6"
          markerWidth="13"
          markerHeight="10"
          orient="auto"
        >
          <path d="M 2 6 L 8 2 L 14 6 L 8 10 Z" fill="#94a3b8" />
        </marker>
        <marker
          id="zd-cls-filled-diamond-start-selected"
          viewBox="0 0 16 12"
          refX="2"
          refY="6"
          markerWidth="13"
          markerHeight="10"
          orient="auto"
        >
          <path d="M 2 6 L 8 2 L 14 6 L 8 10 Z" fill="#38bdf8" />
        </marker>

        {/* Hollow Diamond (Aggregation o--) */}
        <marker
          id="zd-cls-hollow-diamond-start"
          viewBox="0 0 16 12"
          refX="2"
          refY="6"
          markerWidth="13"
          markerHeight="10"
          orient="auto"
        >
          <path
            d="M 2 6 L 8 2 L 14 6 L 8 10 Z"
            fill="#0f172a"
            stroke="#94a3b8"
            strokeWidth="1.6"
          />
        </marker>
        <marker
          id="zd-cls-hollow-diamond-start-selected"
          viewBox="0 0 16 12"
          refX="2"
          refY="6"
          markerWidth="13"
          markerHeight="10"
          orient="auto"
        >
          <path
            d="M 2 6 L 8 2 L 14 6 L 8 10 Z"
            fill="#0f172a"
            stroke="#38bdf8"
            strokeWidth="1.8"
          />
        </marker>
      </defs>
    </svg>
  );
}

function ClassWorkspaceInner({
  store = useDiagramStore,
  style,
  className = '',
}: ClassWorkspaceProps) {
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
  const [armedKind, setArmedKind] = useState<ClassNodeKind | null>(null);
  const [defaultRelationKind, setDefaultRelationKind] =
    useState<ClassRelationKind>('association');

  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [selectedEdgeIds, setSelectedEdgeIds] = useState<string[]>([]);
  const [clipboard, setClipboard] = useState<ClipboardPayload | null>(null);

  const positionsRef = useRef<Record<string, StoredPosition>>({});
  const edgeHandlesRef = useRef<Record<string, StoredEdgeHandles>>({});
  const mermaidSourceRef = useRef(mermaidSource);
  mermaidSourceRef.current = mermaidSource;

  const model = useMemo(() => parseClassModel(mermaidSource), [mermaidSource]);
  const modelRef = useRef(model);
  modelRef.current = model;

  const [rfNodes, setRfNodes, onNodesChangeBase] = useNodesState<ClassRfNode>(
    [],
  );
  const [rfEdges, setRfEdges, onEdgesChange] = useEdgesState<ClassRfEdge>([]);

  // Load persisted layout per diagramId
  useEffect(() => {
    positionsRef.current = loadClassLayout(diagramId);
    edgeHandlesRef.current = loadClassEdgeHandles(diagramId);
  }, [diagramId]);

  // Parse & validate Mermaid source for SyntaxErrorBanner and store parsedDiagram
  useEffect(() => {
    const timerId = window.setTimeout(() => {
      const adapter = defaultAdapterRegistry.get('class');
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
        latest.parsedDiagram?.diagramType !== 'class'
      ) {
        commitValidRender(parsed.value, latest.lastUpdateSource);
      } else if (latest.syntaxError !== null) {
        latest.reportSyntaxError(null);
      }
    }, 150);

    return () => window.clearTimeout(timerId);
  }, [commitValidRender, mermaidSource, store]);

  const commitModel = useCallback(
    (nextModel: ClassDocumentModel) => {
      const serialized = serializeClassModel(
        nextModel,
        mermaidSourceRef.current,
      );
      setMermaidSource(serialized, 'canvas');
    },
    [setMermaidSource],
  );

  // Stable inline callbacks for React.memo nodes & edges
  const handleRenameClass = useCallback(
    (classId: string, nextName: string) => {
      const cur = modelRef.current;
      const sanitized = sanitizeClassId(nextName);
      if (!sanitized || sanitized === classId) {
        return;
      }
      if (cur.classes.some((c) => c.id === sanitized)) {
        return;
      }

      const oldZdId = makeClassNodeZdId(classId);
      const newZdId = makeClassNodeZdId(sanitized);
      if (positionsRef.current[oldZdId]) {
        positionsRef.current = {
          ...positionsRef.current,
          [newZdId]: positionsRef.current[oldZdId]!,
        };
        saveClassLayout(diagramId, positionsRef.current);
      }

      commitModel({
        classes: cur.classes.map((c) =>
          c.id === classId
            ? { ...c, id: sanitized, zdId: newZdId, name: sanitized }
            : c,
        ),
        relations: cur.relations.map((r) => ({
          ...r,
          from: r.from === classId ? sanitized : r.from,
          to: r.to === classId ? sanitized : r.to,
        })),
      });
    },
    [commitModel, diagramId],
  );

  const handleUpdateMember = useCallback(
    (
      classId: string,
      section: 'attribute' | 'method',
      index: number,
      nextValue: string,
    ) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        classes: cur.classes.map((c) => {
          if (c.id !== classId) {
            return c;
          }
          if (section === 'attribute') {
            const nextAttrs = [...c.attributes];
            nextAttrs[index] = nextValue;
            return { ...c, attributes: nextAttrs };
          }
          const nextMethods = [...c.methods];
          nextMethods[index] = nextValue;
          return { ...c, methods: nextMethods };
        }),
      });
    },
    [commitModel],
  );

  const handleDeleteMember = useCallback(
    (classId: string, section: 'attribute' | 'method', index: number) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        classes: cur.classes.map((c) => {
          if (c.id !== classId) {
            return c;
          }
          if (section === 'attribute') {
            return {
              ...c,
              attributes: c.attributes.filter((_, i) => i !== index),
            };
          }
          return {
            ...c,
            methods: c.methods.filter((_, i) => i !== index),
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
    const missingPositions = model.classes.some(
      (c) => !positionsRef.current[c.zdId],
    );
    let computed: Record<string, StoredPosition> | null = null;
    if (missingPositions && model.classes.length > 0) {
      computed = computeClassDagreLayout(model);
      for (const cls of model.classes) {
        if (!positionsRef.current[cls.zdId] && computed[cls.zdId]) {
          positionsRef.current[cls.zdId] = computed[cls.zdId]!;
        }
      }
      saveClassLayout(diagramId, positionsRef.current);
    }

    const selectedNodeSet = new Set(selectedNodeIds);
    const nextNodes: ClassRfNode[] = model.classes.map((cls, idx) => {
      const pos = positionsRef.current[cls.zdId] ?? {
        x: 120 + idx * 280,
        y: 120,
      };
      return {
        id: cls.id,
        type: 'classNode',
        position: pos,
        selected: selectedNodeSet.has(cls.id),
        data: {
          classId: cls.id,
          zdId: cls.zdId,
          name: cls.name,
          kind: cls.kind,
          attributes: cls.attributes,
          methods: cls.methods,
          ...(cls.style ? { style: cls.style } : {}),
          isDark,
          onRenameClass: handleRenameClass,
          onUpdateMember: handleUpdateMember,
          onDeleteMember: handleDeleteMember,
        },
      };
    });

    const selectedEdgeSet = new Set(selectedEdgeIds);
    const savedHandles = edgeHandlesRef.current;
    const nextEdges: ClassRfEdge[] = model.relations.map((rel) => {
      const boundHandles = savedHandles[rel.zdId];
      return {
        id: rel.zdId,
        type: 'classEdge',
        source: rel.from,
        target: rel.to,
        sourceHandle: boundHandles?.sourceHandle ?? 'bottom-center',
        targetHandle: boundHandles?.targetHandle ?? 'top-center',
        selected: selectedEdgeSet.has(rel.zdId),
        data: {
          zdId: rel.zdId,
          label: rel.label,
          relationKind: rel.relationKind,
          onRename: handleRenameEdge,
        },
      };
    });

    setRfNodes(nextNodes);
    setRfEdges(nextEdges);
  }, [
    diagramId,
    handleDeleteMember,
    handleRenameClass,
    handleRenameEdge,
    handleUpdateMember,
    isDark,
    model,
    selectedEdgeIds,
    selectedNodeIds,
    setRfEdges,
    setRfNodes,
  ]);

  const handleNodesChange: OnNodesChange<ClassRfNode> = useCallback(
    (changes) => {
      onNodesChangeBase(changes);
      let moved = false;
      for (const ch of changes) {
        if (ch.type === 'position' && ch.position && !ch.dragging) {
          positionsRef.current[makeClassNodeZdId(ch.id)] = {
            x: Math.round(ch.position.x),
            y: Math.round(ch.position.y),
          };
          moved = true;
        }
      }
      if (moved) {
        saveClassLayout(diagramId, positionsRef.current);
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
      const zdId = makeClassEdgeZdId(connection.source, connection.target, occ);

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
      saveClassEdgeHandles(diagramId, nextEdgeHandles);

      commitModel({
        ...cur,
        relations: [
          ...cur.relations,
          {
            id: zdId,
            zdId,
            from: connection.source,
            to: connection.target,
            relationKind: defaultRelationKind,
            label: '',
          },
        ],
      });
    },
    [commitModel, defaultRelationKind, diagramId],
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
        setSelectedElementId(makeClassNodeZdId(nextNodeIds[0]!));
      } else if (nextEdgeIds.length === 1 && nextNodeIds.length === 0) {
        setSelectedElementId(nextEdgeIds[0]!);
      } else {
        setSelectedElementId(null);
      }
    },
    [setSelectedElementId],
  );

  // Add class immediately or arm for Click-to-Place
  const placeClassAt = useCallback(
    (kind: ClassNodeKind, pos: StoredPosition) => {
      const cur = modelRef.current;
      const newId = generateNextClassId(cur, kind);
      const zdId = makeClassNodeZdId(newId);
      positionsRef.current[zdId] = {
        x: Math.round(pos.x),
        y: Math.round(pos.y),
      };
      saveClassLayout(diagramId, positionsRef.current);

      const newClass: ClassNodeItem = {
        id: newId,
        zdId,
        name: newId,
        kind,
        attributes: kind === 'interface' ? [] : ['+String attribute'],
        methods: ['+method()'],
      };

      commitModel({
        ...cur,
        classes: [...cur.classes, newClass],
      });
      setSelectedNodeIds([newId]);
      setSelectedEdgeIds([]);
    },
    [commitModel, diagramId],
  );

  const handleAddOrArmClass = useCallback(
    (kind: ClassNodeKind) => {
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
      placeClassAt(kind, center);
    },
    [clickToPlace, placeClassAt, reactFlow],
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
      placeClassAt(armedKind, pos);
      setArmedKind(null);
    },
    [armedKind, placeClassAt, reactFlow],
  );

  const handleAutoArrange = useCallback(() => {
    const computed = computeClassDagreLayout(modelRef.current);
    positionsRef.current = { ...positionsRef.current, ...computed };
    edgeHandlesRef.current = {};
    saveClassLayout(diagramId, positionsRef.current);
    saveClassEdgeHandles(diagramId, edgeHandlesRef.current);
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

  // Inspector Actions
  const handleAddAttribute = useCallback(
    (classId: string) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        classes: cur.classes.map((c) => {
          if (c.id !== classId || c.kind === 'interface') {
            return c;
          }
          const idx = c.attributes.length + 1;
          return {
            ...c,
            attributes: [...c.attributes, `+String field${idx}`],
          };
        }),
      });
    },
    [commitModel],
  );

  const handleAddMethod = useCallback(
    (classId: string) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        classes: cur.classes.map((c) => {
          if (c.id !== classId) {
            return c;
          }
          const idx = c.methods.length + 1;
          return {
            ...c,
            methods: [...c.methods, `+method${idx}()`],
          };
        }),
      });
    },
    [commitModel],
  );

  const handleChangeClassKind = useCallback(
    (classId: string, kind: ClassNodeKind) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        classes: cur.classes.map((c) =>
          c.id === classId
            ? {
                ...c,
                kind,
                attributes: kind === 'interface' ? [] : c.attributes,
              }
            : c,
        ),
      });
    },
    [commitModel],
  );

  const handleUpdateClassStyle = useCallback(
    (classId: string, patch: Partial<ClassNodeStyle>) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        classes: cur.classes.map((c) =>
          c.id === classId ? { ...c, style: { ...c.style, ...patch } } : c,
        ),
      });
    },
    [commitModel],
  );

  const handleClearClassStyleField = useCallback(
    (classId: string, field: keyof ClassNodeStyle) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        classes: cur.classes.map((c) => {
          if (c.id !== classId || !c.style) {
            return c;
          }
          const nextStyle: Record<string, string | undefined> = { ...c.style };
          delete nextStyle[field];
          const remaining = nextStyle as ClassNodeStyle;
          const hasAny = Boolean(
            remaining.fill || remaining.stroke || remaining.color,
          );
          if (!hasAny) {
            const { style: _removed, ...rest } = c;
            void _removed;
            return rest;
          }
          return { ...c, style: remaining };
        }),
      });
    },
    [commitModel],
  );

  const handleChangeEdgeRelationKind = useCallback(
    (edgeZdId: string, relationKind: ClassRelationKind) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        relations: cur.relations.map((r) =>
          r.zdId === edgeZdId ? { ...r, relationKind } : r,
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
          const nextZdId = makeClassEdgeZdId(
            flippedFrom,
            flippedTo,
            flippedOcc,
          );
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
          saveClassEdgeHandles(diagramId, nextHandles);
        }
      }
      commitModel({
        ...cur,
        relations: cur.relations.map((r) =>
          r.zdId === edgeZdId ? { ...r, from: r.to, to: r.from } : r,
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
    const classes = cur.classes.filter((c) => set.has(c.id));
    const relations = cur.relations.filter(
      (r) => set.has(r.from) && set.has(r.to),
    );
    const positions: Record<string, StoredPosition> = {};
    for (const cls of classes) {
      const pos = positionsRef.current[cls.zdId];
      if (pos) {
        positions[cls.id] = pos;
      }
    }
    setClipboard({ classes, relations, positions });
  }, [selectedNodeIds]);

  const pastePayload = useCallback(
    (payload: ClipboardPayload) => {
      const cur = modelRef.current;
      const workingClasses = [...cur.classes];
      const idMap = new Map<string, string>();
      const newIds: string[] = [];

      for (const cls of payload.classes) {
        const nextId = generateNextClassId(
          { classes: workingClasses, relations: cur.relations },
          cls.kind,
        );
        const nextZdId = makeClassNodeZdId(nextId);
        idMap.set(cls.id, nextId);
        newIds.push(nextId);

        const origPos = payload.positions[cls.id] ?? { x: 160, y: 160 };
        positionsRef.current[nextZdId] = {
          x: origPos.x + 48,
          y: origPos.y + 48,
        };

        workingClasses.push({
          ...cls,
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
          const zdId = makeClassEdgeZdId(from, to, nextRelations.length);
          nextRelations.push({
            ...rel,
            id: zdId,
            zdId,
            from,
            to,
          });
        }
      }

      saveClassLayout(diagramId, positionsRef.current);
      commitModel({ classes: workingClasses, relations: nextRelations });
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
    const classes = cur.classes.filter((c) => set.has(c.id));
    const relations = cur.relations.filter(
      (r) => set.has(r.from) && set.has(r.to),
    );
    const positions: Record<string, StoredPosition> = {};
    for (const cls of classes) {
      const pos = positionsRef.current[cls.zdId];
      if (pos) {
        positions[cls.id] = pos;
      }
    }
    pastePayload({ classes, relations, positions });
  }, [pastePayload, selectedNodeIds]);

  const handleDeleteSelection = useCallback(() => {
    if (selectedNodeIds.length === 0 && selectedEdgeIds.length === 0) {
      return;
    }
    const cur = modelRef.current;
    const nodeSet = new Set(selectedNodeIds);
    const edgeSet = new Set(selectedEdgeIds);

    commitModel({
      classes: cur.classes.filter((c) => !nodeSet.has(c.id)),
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

  // Keyboard Delete / Backspace for selection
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

  const selectedClass = useMemo(() => {
    if (selectedNodeIds.length !== 1) {
      return null;
    }
    return model.classes.find((c) => c.id === selectedNodeIds[0]) ?? null;
  }, [model.classes, selectedNodeIds]);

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
      data-zd-canvas-workspace="class"
      className={`${CANVAS_SCOPE_CLASS} relative h-full w-full overflow-hidden ${
        armedKind ? 'cursor-crosshair' : ''
      } ${className}`}
    >
      <ClassMarkerDefs />

      <ClassPalette
        clickToPlace={clickToPlace}
        armedKind={armedKind}
        defaultRelationKind={defaultRelationKind}
        selectedClassCount={selectedNodeIds.length}
        selectedEdgeCount={selectedEdgeIds.length}
        selectedClass={selectedClass}
        selectedEdge={selectedEdge}
        canPaste={clipboard !== null}
        onAutoArrange={handleAutoArrange}
        onToggleClickToPlace={(next) => {
          setClickToPlace(next);
          if (!next) {
            setArmedKind(null);
          }
        }}
        onAddOrArmClass={handleAddOrArmClass}
        onChangeDefaultRelationKind={setDefaultRelationKind}
        onAddAttribute={handleAddAttribute}
        onAddMethod={handleAddMethod}
        onChangeClassKind={handleChangeClassKind}
        onUpdateClassStyle={handleUpdateClassStyle}
        onClearClassStyleField={handleClearClassStyleField}
        onChangeEdgeRelationKind={handleChangeEdgeRelationKind}
        onFlipEdgeDirection={handleFlipEdgeDirection}
        onRenameEdge={handleRenameEdge}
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
          nodeColor={isDark ? '#6366f1' : '#4f46e5'}
          maskColor={isDark ? 'rgba(2, 6, 23, 0.7)' : 'rgba(241, 245, 249, 0.7)'}
          className="!rounded-lg !border !border-slate-700/80"
        />
      </ReactFlow>
    </div>
  );
}

export function ClassWorkspace(props: ClassWorkspaceProps) {
  return (
    <ReactFlowProvider>
      <ClassWorkspaceInner {...props} />
    </ReactFlowProvider>
  );
}
