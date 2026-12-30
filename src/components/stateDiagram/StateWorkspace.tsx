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
import {
  Play,
  RotateCcw,
  Square as StopIcon,
  Undo2,
  Zap,
} from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import {
  loadGridConfig,
  resolveGridCssColor,
  subscribeTopBarCommands,
  type GridConfig,
} from '@/components/layout/menuCommands';
import { defaultAdapterRegistry } from '@/core/adapters';
import { CANVAS_SCOPE_CLASS } from '@/core/contracts';
import { useI18n } from '@/i18n';
import {
  CompoundStateNode,
  type CompoundStateRfNode,
} from './CompoundStateNode';
import { StateEdge, type StateRfEdge } from './StateEdge';
import {
  formatTransitionLabel,
  generateNextStateId,
  makeScopedInitialId,
  makeStateEdgeZdId,
  makeStateNodeZdId,
  parseStateModel,
  parseTransitionLabel,
  ROOT_INITIAL_ID,
  serializeStateModel,
  type StateDocumentModel,
  type StateNodeItem,
  type StateNodeKind,
  type StateTransitionItem,
} from './stateModel';
import { StateNode, type StateRfNode } from './StateNode';
import { StatePalette } from './StatePalette';

export interface StateWorkspaceProps {
  readonly store?: BoundDiagramStore;
  readonly style?: CSSProperties;
  readonly className?: string;
}

type AnyStateRfNode = StateRfNode | CompoundStateRfNode;

const NODE_TYPES = {
  stateNode: StateNode,
  compoundStateNode: CompoundStateNode,
};

const EDGE_TYPES = {
  stateEdge: StateEdge,
};

interface StoredNodeLayout {
  readonly x: number;
  readonly y: number;
  readonly width?: number;
  readonly height?: number;
}

interface StoredEdgeHandles {
  readonly sourceHandle?: string;
  readonly targetHandle?: string;
}

interface ClipboardPayload {
  readonly states: readonly StateNodeItem[];
  readonly transitions: readonly StateTransitionItem[];
  readonly positions: Readonly<Record<string, StoredNodeLayout>>;
}

interface FsmHistoryEntry {
  readonly stateId: string;
  readonly eventLabel?: string;
}

function loadStateLayout(diagramId: string): Record<string, StoredNodeLayout> {
  try {
    const raw = window.localStorage.getItem(`zd:state-layout:${diagramId}`);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return {};
    }
    return parsed as Record<string, StoredNodeLayout>;
  } catch {
    return {};
  }
}

function saveStateLayout(
  diagramId: string,
  layout: Record<string, StoredNodeLayout>,
): void {
  try {
    window.localStorage.setItem(
      `zd:state-layout:${diagramId}`,
      JSON.stringify(layout),
    );
  } catch {
    // Ignore storage quota errors
  }
}

function loadStateEdgeHandles(
  diagramId: string,
): Record<string, StoredEdgeHandles> {
  try {
    const raw = window.localStorage.getItem(`zd:state-handles:${diagramId}`);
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

function saveStateEdgeHandles(
  diagramId: string,
  handles: Record<string, StoredEdgeHandles>,
): void {
  try {
    window.localStorage.setItem(
      `zd:state-handles:${diagramId}`,
      JSON.stringify(handles),
    );
  } catch {
    // Ignore storage quota errors
  }
}

function getDefaultStateDimensions(state: StateNodeItem): {
  readonly width: number;
  readonly height: number;
} {
  if (state.kind === 'initial' || state.kind === 'final') {
    return { width: 42, height: 42 };
  }
  if (state.kind === 'choice') {
    return { width: 112, height: 64 };
  }
  if (state.kind === 'compound') {
    return { width: 320, height: 220 };
  }
  const descLines = (state.description ?? '')
    .split('\n')
    .filter((l) => l.trim().length > 0).length;
  return { width: 176, height: 46 + descLines * 18 };
}

function computeStateDagreLayout(
  model: StateDocumentModel,
): Record<string, StoredNodeLayout> {
  const result: Record<string, StoredNodeLayout> = {};
  const stateById = new Map<string, StateNodeItem>();
  for (const s of model.states) {
    stateById.set(s.id, s);
  }

  const resolvedDims = new Map<string, { width: number; height: number }>();
  const visitingScopes = new Set<string>();

  const COMPOUND_PAD_X = 32;
  const COMPOUND_PAD_TOP = 54;
  const COMPOUND_PAD_BOTTOM = 28;

  /**
   * Bottom-up non-compound Dagre layout:
   * 1) Recursively layouts each compound state's children in its own flat Dagre graph
   *    to determine exact child relative positions and the compound container's bounding box.
   * 2) Layouts the parent scope in a flat Dagre graph where each compound state is a
   *    regular sized node — completely avoiding Dagre's compound-edge crash bug.
   */
  const layoutScope = (
    parentId: string | undefined,
  ): { width: number; height: number } => {
    const scopeKey = parentId ?? '__root__';
    if (visitingScopes.has(scopeKey)) {
      return { width: 320, height: 220 };
    }
    visitingScopes.add(scopeKey);

    const scopeStates = model.states.filter((s) => {
      const validParent =
        s.parentCompoundId &&
        stateById.get(s.parentCompoundId)?.kind === 'compound'
          ? s.parentCompoundId
          : undefined;
      return validParent === parentId;
    });

    if (scopeStates.length === 0) {
      return { width: 280, height: 180 };
    }

    // 1) Layout nested compound states first so we know their exact dimensions
    for (const s of scopeStates) {
      if (s.kind === 'compound') {
        const innerDims = layoutScope(s.id);
        resolvedDims.set(s.id, {
          width: Math.max(280, innerDims.width),
          height: Math.max(180, innerDims.height),
        });
      } else {
        resolvedDims.set(s.id, getDefaultStateDimensions(s));
      }
    }

    const scopeIdSet = new Set(scopeStates.map((s) => s.id));

    // Helper: maps any descendant state ID to its direct representative in `scopeStates`
    const liftToScope = (id: string): string | undefined => {
      let cur: string | undefined = id;
      const seen = new Set<string>();
      while (cur && !seen.has(cur)) {
        seen.add(cur);
        if (scopeIdSet.has(cur)) {
          return cur;
        }
        cur = stateById.get(cur)?.parentCompoundId;
      }
      return undefined;
    };

    const g = new dagre.graphlib.Graph();
    g.setGraph({
      rankdir: 'TB',
      nodesep: parentId ? 48 : 68,
      ranksep: parentId ? 60 : 84,
      marginx: parentId ? 0 : 40,
      marginy: parentId ? 0 : 40,
    });
    g.setDefaultEdgeLabel(() => ({}));

    for (const s of scopeStates) {
      const dims = resolvedDims.get(s.id) ?? getDefaultStateDimensions(s);
      g.setNode(s.id, { width: dims.width, height: dims.height });
    }

    const addedEdges = new Set<string>();
    for (const t of model.transitions) {
      const src = liftToScope(t.from);
      const dst = liftToScope(t.to);
      if (src && dst && src !== dst) {
        const edgeKey = `${src}->${dst}`;
        if (!addedEdges.has(edgeKey)) {
          addedEdges.add(edgeKey);
          g.setEdge(src, dst);
        }
      }
    }

    let layoutSucceeded = true;
    try {
      dagre.layout(g);
    } catch {
      layoutSucceeded = false;
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    const rawPositions = new Map<
      string,
      { x: number; y: number; width: number; height: number }
    >();

    scopeStates.forEach((s, idx) => {
      const dims = resolvedDims.get(s.id) ?? getDefaultStateDimensions(s);
      const dagreNode = layoutSucceeded ? g.node(s.id) : undefined;
      const hasValidCoords =
        dagreNode &&
        typeof dagreNode.x === 'number' &&
        Number.isFinite(dagreNode.x) &&
        typeof dagreNode.y === 'number' &&
        Number.isFinite(dagreNode.y);

      const x = hasValidCoords
        ? Math.round(dagreNode.x - dims.width / 2)
        : (idx % 3) * 240;
      const y = hasValidCoords
        ? Math.round(dagreNode.y - dims.height / 2)
        : Math.floor(idx / 3) * 140;

      rawPositions.set(s.id, {
        x,
        y,
        width: dims.width,
        height: dims.height,
      });

      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + dims.width);
      maxY = Math.max(maxY, y + dims.height);
    });

    const shiftX = parentId ? COMPOUND_PAD_X - minX : 0;
    const shiftY = parentId ? COMPOUND_PAD_TOP - minY : 0;

    for (const s of scopeStates) {
      const pos = rawPositions.get(s.id);
      if (!pos) {
        continue;
      }
      result[s.zdId] = {
        x: Math.round(pos.x + shiftX),
        y: Math.round(pos.y + shiftY),
        ...(s.kind === 'compound'
          ? { width: pos.width, height: pos.height }
          : {}),
      };
    }

    const contentWidth = Number.isFinite(maxX - minX) ? maxX - minX : 220;
    const contentHeight = Number.isFinite(maxY - minY) ? maxY - minY : 120;

    return {
      width: Math.round(contentWidth + COMPOUND_PAD_X * 2),
      height: Math.round(contentHeight + COMPOUND_PAD_TOP + COMPOUND_PAD_BOTTOM),
    };
  };

  layoutScope(undefined);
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
 * Resolves entry into a state: if the target is a compound state containing its
 * own `[*]` initial sub-transition (or child states), automatically enters the initial child.
 */
function resolveEntryState(
  model: StateDocumentModel,
  candidateId: string,
  visited = new Set<string>(),
): string {
  if (visited.has(candidateId)) {
    return candidateId;
  }
  visited.add(candidateId);

  const state = model.states.find((s) => s.id === candidateId);
  if (!state || state.kind !== 'compound') {
    return candidateId;
  }

  const scopedInit = makeScopedInitialId(state.id);
  const initTransition = model.transitions.find((t) => t.from === scopedInit);
  if (initTransition) {
    return resolveEntryState(model, initTransition.to, visited);
  }

  const firstChild = model.states.find(
    (s) =>
      s.parentCompoundId === state.id &&
      s.kind !== 'initial' &&
      s.kind !== 'final',
  );
  if (firstChild) {
    return resolveEntryState(model, firstChild.id, visited);
  }

  return candidateId;
}

function findInitialFsmState(model: StateDocumentModel): string | null {
  const rootInitTrans = model.transitions.find(
    (t) => t.from === ROOT_INITIAL_ID,
  );
  if (rootInitTrans) {
    return resolveEntryState(model, rootInitTrans.to);
  }
  const anyInitTrans = model.transitions.find((t) => {
    const src = model.states.find((s) => s.id === t.from);
    return src?.kind === 'initial';
  });
  if (anyInitTrans) {
    return resolveEntryState(model, anyInitTrans.to);
  }
  const firstRegular = model.states.find(
    (s) => s.kind === 'state' || s.kind === 'compound',
  );
  return firstRegular ? resolveEntryState(model, firstRegular.id) : null;
}

function getActiveStateAncestry(
  model: StateDocumentModel,
  activeId: string | null,
): Set<string> {
  const set = new Set<string>();
  if (!activeId) {
    return set;
  }
  const byId = new Map(model.states.map((s) => [s.id, s]));
  let cursor: string | undefined = activeId;
  while (cursor && !set.has(cursor)) {
    set.add(cursor);
    cursor = byId.get(cursor)?.parentCompoundId;
  }
  return set;
}

function StateMarkerDefs() {
  return (
    <svg
      width="0"
      height="0"
      aria-hidden="true"
      className="pointer-events-none absolute"
    >
      <defs>
        <marker
          id="zd-state-arrow"
          viewBox="0 0 12 12"
          refX="10"
          refY="6"
          markerWidth="10"
          markerHeight="10"
          orient="auto"
        >
          <path d="M 2 2 L 10 6 L 2 10 Z" fill="#94a3b8" />
        </marker>
        <marker
          id="zd-state-arrow-selected"
          viewBox="0 0 12 12"
          refX="10"
          refY="6"
          markerWidth="10"
          markerHeight="10"
          orient="auto"
        >
          <path d="M 2 2 L 10 6 L 2 10 Z" fill="#38bdf8" />
        </marker>
        <marker
          id="zd-state-arrow-available"
          viewBox="0 0 12 12"
          refX="10"
          refY="6"
          markerWidth="10"
          markerHeight="10"
          orient="auto"
        >
          <path d="M 2 2 L 10 6 L 2 10 Z" fill="#34d399" />
        </marker>
      </defs>
    </svg>
  );
}

function StateWorkspaceInner({
  store = useDiagramStore,
  style,
  className = '',
}: StateWorkspaceProps) {
  const diagramId = store((s) => s.documentId);
  const mermaidSource = store((s) => s.mermaidSource);
  const activeThemeId = store((s) => s.activeThemeId);
  const setMermaidSource = store((s) => s.setMermaidSource);
  const commitValidRender = store((s) => s.commitValidRender);
  const setSelectedElementId = store((s) => s.setSelectedElementId);

  const isDark = activeThemeId === 'dark-neon';
  const { t } = useI18n();
  const S = t.stateDiagram;
  const reactFlow = useReactFlow();
  const containerRef = useRef<HTMLDivElement>(null);

  const [gridConfig, setGridConfig] = useState<GridConfig>(() =>
    loadGridConfig(),
  );
  const [clickToPlace, setClickToPlace] = useState(false);
  const [armedKind, setArmedKind] = useState<StateNodeKind | null>(null);

  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [selectedEdgeIds, setSelectedEdgeIds] = useState<string[]>([]);
  const [clipboard, setClipboard] = useState<ClipboardPayload | null>(null);

  // Interactive FSM Test Runner state
  const [fsmRunning, setFsmRunning] = useState(false);
  const [fsmActiveStateId, setFsmActiveStateId] = useState<string | null>(null);
  const [fsmHistory, setFsmHistory] = useState<readonly FsmHistoryEntry[]>([]);

  const positionsRef = useRef<Record<string, StoredNodeLayout>>({});
  const edgeHandlesRef = useRef<Record<string, StoredEdgeHandles>>({});
  const mermaidSourceRef = useRef(mermaidSource);
  mermaidSourceRef.current = mermaidSource;

  const model = useMemo(() => parseStateModel(mermaidSource), [mermaidSource]);
  const modelRef = useRef(model);
  modelRef.current = model;

  const [rfNodes, setRfNodes, onNodesChangeBase] =
    useNodesState<AnyStateRfNode>([]);
  const [rfEdges, setRfEdges, onEdgesChange] = useEdgesState<StateRfEdge>([]);

  // Load persisted positions & handle bindings per diagramId
  useEffect(() => {
    positionsRef.current = loadStateLayout(diagramId);
    edgeHandlesRef.current = loadStateEdgeHandles(diagramId);
    setFsmRunning(false);
    setFsmActiveStateId(null);
    setFsmHistory([]);
  }, [diagramId]);

  // Parse & validate Mermaid source for SyntaxErrorBanner and store parsedDiagram
  useEffect(() => {
    const timerId = window.setTimeout(() => {
      const adapter = defaultAdapterRegistry.get('state');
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
        latest.parsedDiagram?.diagramType !== 'state'
      ) {
        commitValidRender(parsed.value, latest.lastUpdateSource);
      } else if (latest.syntaxError !== null) {
        latest.reportSyntaxError(null);
      }
    }, 150);

    return () => window.clearTimeout(timerId);
  }, [commitValidRender, mermaidSource, store]);

  const commitModel = useCallback(
    (nextModel: StateDocumentModel) => {
      const serialized = serializeStateModel(
        nextModel,
        mermaidSourceRef.current,
      );
      setMermaidSource(serialized, 'canvas');
    },
    [setMermaidSource],
  );

  // FSM Runner derived state
  const activeStateAncestry = useMemo(
    () =>
      fsmRunning
        ? getActiveStateAncestry(model, fsmActiveStateId)
        : new Set<string>(),
    [fsmActiveStateId, fsmRunning, model],
  );

  const availableFsmTransitions = useMemo(() => {
    if (!fsmRunning || !fsmActiveStateId) {
      return [] as StateTransitionItem[];
    }
    return model.transitions.filter((tr) => activeStateAncestry.has(tr.from));
  }, [activeStateAncestry, fsmActiveStateId, fsmRunning, model.transitions]);

  const availableEdgeIdSet = useMemo(
    () => new Set(availableFsmTransitions.map((tr) => tr.zdId)),
    [availableFsmTransitions],
  );

  const handleStartOrStopFsm = useCallback(() => {
    if (fsmRunning) {
      setFsmRunning(false);
      setFsmActiveStateId(null);
      setFsmHistory([]);
      return;
    }
    const startId = findInitialFsmState(modelRef.current);
    setFsmRunning(true);
    setFsmActiveStateId(startId);
    setFsmHistory(startId ? [{ stateId: startId }] : []);
  }, [fsmRunning]);

  const handleResetFsm = useCallback(() => {
    const startId = findInitialFsmState(modelRef.current);
    setFsmActiveStateId(startId);
    setFsmHistory(startId ? [{ stateId: startId }] : []);
  }, []);

  const handleStepBackFsm = useCallback(() => {
    setFsmHistory((prev) => {
      if (prev.length <= 1) {
        return prev;
      }
      const next = prev.slice(0, -1);
      setFsmActiveStateId(next[next.length - 1]?.stateId ?? null);
      return next;
    });
  }, []);

  const handleFireFsmTransition = useCallback((edgeZdId: string) => {
    const cur = modelRef.current;
    const transition = cur.transitions.find((tr) => tr.zdId === edgeZdId);
    if (!transition) {
      return;
    }
    const resolvedNext = resolveEntryState(cur, transition.to);
    setFsmActiveStateId(resolvedNext);
    setFsmHistory((prev) => [
      ...prev,
      {
        stateId: resolvedNext,
        eventLabel: transition.label || transition.event || '→',
      },
    ]);
  }, []);

  // Keep FSM active state valid if user edits/deletes states while testing
  useEffect(() => {
    if (
      fsmRunning &&
      fsmActiveStateId &&
      !model.states.some((s) => s.id === fsmActiveStateId)
    ) {
      const fallback = findInitialFsmState(model);
      setFsmActiveStateId(fallback);
      setFsmHistory(fallback ? [{ stateId: fallback }] : []);
    }
  }, [fsmActiveStateId, fsmRunning, model]);

  // Stable inline callbacks
  const handleRenameState = useCallback(
    (stateId: string, nextLabel: string) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        states: cur.states.map((s) =>
          s.id === stateId ? { ...s, label: nextLabel } : s,
        ),
      });
    },
    [commitModel],
  );

  const handleRenameEdge = useCallback(
    (edgeZdId: string, nextRawLabel: string) => {
      const cur = modelRef.current;
      const parsed = parseTransitionLabel(nextRawLabel);
      commitModel({
        ...cur,
        transitions: cur.transitions.map((tr) =>
          tr.zdId === edgeZdId
            ? {
                ...tr,
                event: parsed.event,
                guard: parsed.guard,
                action: parsed.action,
                label: parsed.label,
              }
            : tr,
        ),
      });
    },
    [commitModel],
  );

  // Sync AST -> React Flow nodes & edges (compounds MUST precede children for React Flow parentId!)
  useEffect(() => {
    const missingPositions = model.states.some(
      (s) => !positionsRef.current[s.zdId],
    );
    if (missingPositions && model.states.length > 0) {
      const computed = computeStateDagreLayout(model);
      for (const s of model.states) {
        if (!positionsRef.current[s.zdId] && computed[s.zdId]) {
          positionsRef.current[s.zdId] = computed[s.zdId]!;
        }
      }
      saveStateLayout(diagramId, positionsRef.current);
    }

    const selectedNodeSet = new Set(selectedNodeIds);
    const compounds = model.states.filter((s) => s.kind === 'compound');
    const regular = model.states.filter((s) => s.kind !== 'compound');
    const orderedStates = [...compounds, ...regular];

    const nextNodes: AnyStateRfNode[] = orderedStates.map((s, idx) => {
      const saved = positionsRef.current[s.zdId] ?? {
        x: 120 + idx * 180,
        y: 120,
      };
      const isFsmActive = activeStateAncestry.has(s.id);
      const validParent =
        s.parentCompoundId &&
        model.states.some(
          (p) => p.id === s.parentCompoundId && p.kind === 'compound',
        )
          ? s.parentCompoundId
          : undefined;

      if (s.kind === 'compound') {
        return {
          id: s.id,
          type: 'compoundStateNode',
          position: { x: saved.x, y: saved.y },
          style: {
            width: saved.width ?? 320,
            height: saved.height ?? 220,
          },
          ...(validParent ? { parentId: validParent, extent: 'parent' as const } : {}),
          selected: selectedNodeSet.has(s.id),
          data: {
            stateId: s.id,
            zdId: s.zdId,
            label: s.label,
            isDark,
            isFsmActive,
            onRenameState: handleRenameState,
          },
        };
      }

      return {
        id: s.id,
        type: 'stateNode',
        position: { x: saved.x, y: saved.y },
        ...(validParent ? { parentId: validParent, extent: 'parent' as const } : {}),
        selected: selectedNodeSet.has(s.id),
        data: {
          stateId: s.id,
          zdId: s.zdId,
          label: s.label,
          kind: s.kind,
          ...(s.description ? { description: s.description } : {}),
          isDark,
          isFsmActive,
          onRenameState: handleRenameState,
        },
      };
    });

    const selectedEdgeSet = new Set(selectedEdgeIds);
    const savedHandles = edgeHandlesRef.current;
    const nextEdges: StateRfEdge[] = model.transitions.map((tr) => {
      const boundHandles = savedHandles[tr.zdId];
      return {
        id: tr.zdId,
        type: 'stateEdge',
        source: tr.from,
        target: tr.to,
        sourceHandle: boundHandles?.sourceHandle ?? 'bottom-center',
        targetHandle: boundHandles?.targetHandle ?? 'top-center',
        selected: selectedEdgeSet.has(tr.zdId),
        data: {
          zdId: tr.zdId,
          event: tr.event,
          guard: tr.guard,
          action: tr.action,
          label: tr.label,
          isFsmAvailable: availableEdgeIdSet.has(tr.zdId),
          onRename: handleRenameEdge,
          onTriggerFsmTransition: handleFireFsmTransition,
        },
      };
    });

    setRfNodes(nextNodes);
    setRfEdges(nextEdges);
  }, [
    activeStateAncestry,
    availableEdgeIdSet,
    diagramId,
    handleFireFsmTransition,
    handleRenameEdge,
    handleRenameState,
    isDark,
    model,
    selectedEdgeIds,
    selectedNodeIds,
    setRfEdges,
    setRfNodes,
  ]);

  const handleNodesChange: OnNodesChange<AnyStateRfNode> = useCallback(
    (changes) => {
      onNodesChangeBase(changes);
      let shouldPersist = false;
      for (const ch of changes) {
        if (ch.type === 'position' && ch.position && !ch.dragging) {
          const zdId = makeStateNodeZdId(ch.id);
          const prev = positionsRef.current[zdId];
          positionsRef.current[zdId] = {
            ...prev,
            x: Math.round(ch.position.x),
            y: Math.round(ch.position.y),
          };
          shouldPersist = true;
        } else if (
          ch.type === 'dimensions' &&
          ch.dimensions &&
          ch.resizing === false
        ) {
          const zdId = makeStateNodeZdId(ch.id);
          const prev = positionsRef.current[zdId] ?? { x: 80, y: 80 };
          positionsRef.current[zdId] = {
            ...prev,
            width: Math.round(ch.dimensions.width),
            height: Math.round(ch.dimensions.height),
          };
          shouldPersist = true;
        }
      }
      if (shouldPersist) {
        saveStateLayout(diagramId, positionsRef.current);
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
      const occ = cur.transitions.filter(
        (tr) => tr.from === connection.source && tr.to === connection.target,
      ).length;
      const zdId = makeStateEdgeZdId(connection.source, connection.target, occ);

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
      saveStateEdgeHandles(diagramId, nextEdgeHandles);

      const srcState = cur.states.find((s) => s.id === connection.source);
      const defaultEvent =
        srcState?.kind === 'initial' ? '' : 'event';

      commitModel({
        ...cur,
        transitions: [
          ...cur.transitions,
          {
            id: zdId,
            zdId,
            from: connection.source,
            to: connection.target,
            event: defaultEvent,
            guard: '',
            action: '',
            label: defaultEvent,
          },
        ],
      });
    },
    [commitModel, diagramId],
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
        setSelectedElementId(makeStateNodeZdId(nextNodeIds[0]!));
      } else if (nextEdgeIds.length === 1 && nextNodeIds.length === 0) {
        setSelectedElementId(nextEdgeIds[0]!);
      } else {
        setSelectedElementId(null);
      }
    },
    [setSelectedElementId],
  );

  const placeStateAt = useCallback(
    (kind: StateNodeKind, pos: { x: number; y: number }) => {
      const cur = modelRef.current;
      const newId = generateNextStateId(cur, kind);
      const zdId = makeStateNodeZdId(newId);
      positionsRef.current[zdId] = {
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        ...(kind === 'compound' ? { width: 320, height: 220 } : {}),
      };
      saveStateLayout(diagramId, positionsRef.current);

      const nextState: StateNodeItem = {
        id: newId,
        zdId,
        label:
          kind === 'initial' ? 'Start' : kind === 'final' ? 'End' : newId,
        kind,
      };

      commitModel({
        ...cur,
        states: [...cur.states, nextState],
      });
      setSelectedNodeIds([newId]);
      setSelectedEdgeIds([]);
    },
    [commitModel, diagramId],
  );

  const handleAddOrArmState = useCallback(
    (kind: StateNodeKind) => {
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
      placeStateAt(kind, center);
    },
    [clickToPlace, placeStateAt, reactFlow],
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
      placeStateAt(armedKind, pos);
      setArmedKind(null);
    },
    [armedKind, placeStateAt, reactFlow],
  );

  const handleAutoArrange = useCallback(() => {
    const computed = computeStateDagreLayout(modelRef.current);
    positionsRef.current = { ...positionsRef.current, ...computed };
    edgeHandlesRef.current = {};
    saveStateLayout(diagramId, positionsRef.current);
    saveStateEdgeHandles(diagramId, edgeHandlesRef.current);
    setRfNodes((prev) =>
      prev.map((node) => {
        const nextLayout = computed[node.data.zdId];
        if (!nextLayout) {
          return node;
        }
        return {
          ...node,
          position: { x: nextLayout.x, y: nextLayout.y },
          ...(node.type === 'compoundStateNode' &&
          nextLayout.width &&
          nextLayout.height
            ? { style: { width: nextLayout.width, height: nextLayout.height } }
            : {}),
        };
      }),
    );
    window.requestAnimationFrame(() => {
      void reactFlow.fitView({ padding: 0.2, duration: 240 });
    });
  }, [diagramId, reactFlow, setRfNodes]);

  // Inspector mutations
  const handleChangeStateDescription = useCallback(
    (stateId: string, description: string) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        states: cur.states.map((s) =>
          s.id === stateId
            ? {
                ...s,
                ...(description.trim()
                  ? { description }
                  : { description: undefined }),
              }
            : s,
        ),
      });
    },
    [commitModel],
  );

  const handleChangeStateParent = useCallback(
    (stateId: string, parentCompoundId: string | undefined) => {
      const cur = modelRef.current;
      const zdId = makeStateNodeZdId(stateId);
      if (parentCompoundId) {
        positionsRef.current[zdId] = { x: 40, y: 64 };
      } else {
        positionsRef.current[zdId] = { x: 140, y: 140 };
      }
      saveStateLayout(diagramId, positionsRef.current);
      commitModel({
        ...cur,
        states: cur.states.map((s) =>
          s.id === stateId ? { ...s, parentCompoundId } : s,
        ),
      });
    },
    [commitModel, diagramId],
  );

  const handleUpdateTransitionParts = useCallback(
    (
      edgeZdId: string,
      patch: Partial<Pick<StateTransitionItem, 'event' | 'guard' | 'action'>>,
    ) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        transitions: cur.transitions.map((tr) => {
          if (tr.zdId !== edgeZdId) {
            return tr;
          }
          const event = patch.event ?? tr.event;
          const guard = patch.guard ?? tr.guard;
          const action = patch.action ?? tr.action;
          return {
            ...tr,
            event,
            guard,
            action,
            label: formatTransitionLabel(event, guard, action),
          };
        }),
      });
    },
    [commitModel],
  );

  const handleFlipEdgeDirection = useCallback(
    (edgeZdId: string) => {
      const cur = modelRef.current;
      const target = cur.transitions.find((tr) => tr.zdId === edgeZdId);
      if (target) {
        const prevHandles = edgeHandlesRef.current[edgeZdId];
        if (prevHandles) {
          const flippedFrom = target.to;
          const flippedTo = target.from;
          const flippedOcc = cur.transitions.filter(
            (tr) =>
              tr.zdId !== edgeZdId &&
              tr.from === flippedFrom &&
              tr.to === flippedTo,
          ).length;
          const nextZdId = makeStateEdgeZdId(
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
          saveStateEdgeHandles(diagramId, nextHandles);
        }
      }
      commitModel({
        ...cur,
        transitions: cur.transitions.map((tr) =>
          tr.zdId === edgeZdId ? { ...tr, from: tr.to, to: tr.from } : tr,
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
      for (const tr of cur.transitions) {
        if (tr.from === id && !visited.has(tr.to)) {
          visited.add(tr.to);
          queue.push(tr.to);
        } else if (tr.to === id && !visited.has(tr.from)) {
          visited.add(tr.from);
          queue.push(tr.from);
        }
      }
    }
    const nextNodes = Array.from(visited);
    const nextEdges = cur.transitions
      .filter((tr) => visited.has(tr.from) && visited.has(tr.to))
      .map((tr) => tr.zdId);
    setSelectedNodeIds(nextNodes);
    setSelectedEdgeIds(nextEdges);
  }, [selectedNodeIds]);

  const handleGrowSelection = useCallback(() => {
    const cur = modelRef.current;
    const currentSet = new Set<string>(selectedNodeIds);
    const nextSet = new Set<string>(selectedNodeIds);
    for (const tr of cur.transitions) {
      if (currentSet.has(tr.from)) {
        nextSet.add(tr.to);
      }
      if (currentSet.has(tr.to)) {
        nextSet.add(tr.from);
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
    const states = cur.states.filter(
      (s) => set.has(s.id) && s.kind !== 'initial' && s.kind !== 'final',
    );
    const transitions = cur.transitions.filter(
      (tr) => set.has(tr.from) && set.has(tr.to),
    );
    const positions: Record<string, StoredNodeLayout> = {};
    for (const s of states) {
      const pos = positionsRef.current[s.zdId];
      if (pos) {
        positions[s.id] = pos;
      }
    }
    setClipboard({ states, transitions, positions });
  }, [selectedNodeIds]);

  const pastePayload = useCallback(
    (payload: ClipboardPayload) => {
      const cur = modelRef.current;
      const workingStates = [...cur.states];
      const idMap = new Map<string, string>();
      const newIds: string[] = [];

      for (const s of payload.states) {
        const nextId = generateNextStateId(
          { states: workingStates, transitions: cur.transitions },
          s.kind,
        );
        const nextZdId = makeStateNodeZdId(nextId);
        idMap.set(s.id, nextId);
        newIds.push(nextId);

        const orig = payload.positions[s.id] ?? { x: 160, y: 160 };
        positionsRef.current[nextZdId] = {
          ...orig,
          x: orig.x + 48,
          y: orig.y + 48,
        };

        workingStates.push({
          ...s,
          id: nextId,
          zdId: nextZdId,
          label: nextId,
        });
      }

      const nextTransitions = [...cur.transitions];
      for (const tr of payload.transitions) {
        const from = idMap.get(tr.from);
        const to = idMap.get(tr.to);
        if (from && to) {
          const zdId = makeStateEdgeZdId(from, to, nextTransitions.length);
          nextTransitions.push({
            ...tr,
            id: zdId,
            zdId,
            from,
            to,
          });
        }
      }

      saveStateLayout(diagramId, positionsRef.current);
      commitModel({ states: workingStates, transitions: nextTransitions });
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
    const states = cur.states.filter(
      (s) => set.has(s.id) && s.kind !== 'initial' && s.kind !== 'final',
    );
    if (states.length === 0) {
      return;
    }
    const transitions = cur.transitions.filter(
      (tr) => set.has(tr.from) && set.has(tr.to),
    );
    const positions: Record<string, StoredNodeLayout> = {};
    for (const s of states) {
      const pos = positionsRef.current[s.zdId];
      if (pos) {
        positions[s.id] = pos;
      }
    }
    pastePayload({ states, transitions, positions });
  }, [pastePayload, selectedNodeIds]);

  const handleDeleteSelection = useCallback(() => {
    if (selectedNodeIds.length === 0 && selectedEdgeIds.length === 0) {
      return;
    }
    const cur = modelRef.current;
    const nodeSet = new Set(selectedNodeIds);
    const edgeSet = new Set(selectedEdgeIds);

    commitModel({
      states: cur.states
        .filter((s) => !nodeSet.has(s.id))
        .map((s) =>
          s.parentCompoundId && nodeSet.has(s.parentCompoundId)
            ? { ...s, parentCompoundId: undefined }
            : s,
        ),
      transitions: cur.transitions.filter(
        (tr) =>
          !edgeSet.has(tr.zdId) &&
          !nodeSet.has(tr.from) &&
          !nodeSet.has(tr.to),
      ),
    });
    setSelectedNodeIds([]);
    setSelectedEdgeIds([]);
    setSelectedElementId(null);
  }, [commitModel, selectedEdgeIds, selectedNodeIds, setSelectedElementId]);

  // Subscribe to TopBar commands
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
      } else if (cmd.type === 'auto-layout') {
        handleAutoArrange();
      }
    });
  }, [handleAutoArrange, reactFlow]);

  // Keyboard shortcuts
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

  const compoundOptions = useMemo(
    () => model.states.filter((s) => s.kind === 'compound'),
    [model.states],
  );

  const selectedState = useMemo(() => {
    if (selectedNodeIds.length !== 1) {
      return null;
    }
    return model.states.find((s) => s.id === selectedNodeIds[0]) ?? null;
  }, [model.states, selectedNodeIds]);

  const selectedEdge = useMemo(() => {
    if (selectedEdgeIds.length !== 1) {
      return null;
    }
    return model.transitions.find((tr) => tr.zdId === selectedEdgeIds[0]) ?? null;
  }, [model.transitions, selectedEdgeIds]);

  const stateById = useMemo(
    () => new Map(model.states.map((s) => [s.id, s])),
    [model.states],
  );

  const activePathLabel = useMemo(() => {
    if (!fsmActiveStateId) {
      return S.noActiveState;
    }
    const chain: string[] = [];
    let cur: string | undefined = fsmActiveStateId;
    const seen = new Set<string>();
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      const st = stateById.get(cur);
      chain.unshift(st?.label ?? cur);
      cur = st?.parentCompoundId;
    }
    return chain.join(' / ');
  }, [S.noActiveState, fsmActiveStateId, stateById]);

  const isTerminalState = useMemo(() => {
    if (!fsmActiveStateId) {
      return false;
    }
    const st = stateById.get(fsmActiveStateId);
    return st?.kind === 'final' || availableFsmTransitions.length === 0;
  }, [availableFsmTransitions.length, fsmActiveStateId, stateById]);

  return (
    <div
      ref={containerRef}
      style={style}
      data-zd-canvas-workspace="state"
      className={`${CANVAS_SCOPE_CLASS} relative h-full w-full overflow-hidden ${
        armedKind ? 'cursor-crosshair' : ''
      } ${className}`}
    >
      <StateMarkerDefs />

      <StatePalette
        clickToPlace={clickToPlace}
        armedKind={armedKind}
        compoundOptions={compoundOptions}
        selectedStateCount={selectedNodeIds.length}
        selectedEdgeCount={selectedEdgeIds.length}
        selectedState={selectedState}
        selectedEdge={selectedEdge}
        canPaste={clipboard !== null}
        onAutoArrange={handleAutoArrange}
        onToggleClickToPlace={(next) => {
          setClickToPlace(next);
          if (!next) {
            setArmedKind(null);
          }
        }}
        onAddOrArmState={handleAddOrArmState}
        onChangeStateDescription={handleChangeStateDescription}
        onChangeStateParent={handleChangeStateParent}
        onUpdateTransitionParts={handleUpdateTransitionParts}
        onFlipEdgeDirection={handleFlipEdgeDirection}
        onSelectConnected={handleSelectConnected}
        onGrowSelection={handleGrowSelection}
        onCopy={handleCopy}
        onPaste={handlePaste}
        onDuplicate={handleDuplicate}
        onDeleteSelection={handleDeleteSelection}
      />

      {/* Interactive FSM Event Runner Floating Bar */}
      <div className="pointer-events-auto absolute top-3 left-1/2 z-20 flex max-w-[calc(100%-340px)] -translate-x-1/2 flex-col items-center gap-1.5">
        <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/95 px-2.5 py-1.5 text-xs text-slate-100 shadow-2xl backdrop-blur">
          <button
            type="button"
            data-testid="fsm-runner-toggle"
            onClick={handleStartOrStopFsm}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              fsmRunning
                ? 'bg-rose-600/90 text-white hover:bg-rose-500'
                : 'bg-emerald-600 text-white hover:bg-emerald-500'
            }`}
          >
            {fsmRunning ? (
              <>
                <StopIcon className="h-3 w-3 fill-current" />
                <span>{S.stopFsmTest}</span>
              </>
            ) : (
              <>
                <Play className="h-3 w-3 fill-current" />
                <span>{S.startFsmTest}</span>
              </>
            )}
          </button>

          {fsmRunning ? (
            <>
              <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/70 px-2.5 py-1">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <span className="text-[11px] text-slate-400">
                  {S.currentStateLabel}:
                </span>
                <span className="font-mono text-xs font-semibold text-emerald-200">
                  {activePathLabel}
                </span>
              </div>

              <button
                type="button"
                onClick={handleStepBackFsm}
                disabled={fsmHistory.length <= 1}
                title={S.stepBack}
                className="flex h-7 items-center gap-1 rounded-md border border-slate-700 bg-slate-950/70 px-2 text-[11px] text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Undo2 className="h-3 w-3" />
                <span>{S.stepBack}</span>
              </button>

              <button
                type="button"
                onClick={handleResetFsm}
                title={S.resetFsm}
                className="flex h-7 items-center gap-1 rounded-md border border-slate-700 bg-slate-950/70 px-2 text-[11px] text-slate-300 transition hover:border-slate-500 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{S.resetFsm}</span>
              </button>
            </>
          ) : null}
        </div>

        {/* Clickable Event Triggers + Trace History when FSM Test is active */}
        {fsmRunning ? (
          <div className="flex max-w-2xl flex-wrap items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/95 px-3 py-1.5 text-xs shadow-xl backdrop-blur">
            {availableFsmTransitions.length > 0 ? (
              <>
                <span className="flex items-center gap-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  <Zap className="h-3 w-3 text-emerald-400" />
                  {S.triggerEventLabel}:
                </span>
                {availableFsmTransitions.map((tr) => {
                  const toState = stateById.get(tr.to);
                  const toLabel =
                    toState?.kind === 'final'
                      ? '[*]'
                      : toState?.label ?? tr.to;
                  const eventName = tr.event || S.autoTransition;
                  return (
                    <button
                      key={tr.zdId}
                      type="button"
                      onClick={() => handleFireFsmTransition(tr.zdId)}
                      className="flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 font-mono text-[11px] text-emerald-100 transition hover:border-emerald-400 hover:bg-emerald-500/30"
                    >
                      <span className="font-semibold">{eventName}</span>
                      {tr.guard ? (
                        <span className="text-amber-300">[{tr.guard}]</span>
                      ) : null}
                      <span className="text-slate-400">→</span>
                      <span className="text-sky-200">{toLabel}</span>
                    </button>
                  );
                })}
              </>
            ) : (
              <span className="text-[11px] font-medium text-amber-300">
                {isTerminalState ? S.terminalReached : S.noTransitionsAvailable}
              </span>
            )}
          </div>
        ) : null}

        {fsmRunning && fsmHistory.length > 1 ? (
          <div className="flex max-w-2xl flex-wrap items-center justify-center gap-1 rounded-lg border border-slate-800 bg-slate-950/90 px-2.5 py-1 font-mono text-[10px] text-slate-400 shadow">
            {fsmHistory.slice(-6).map((entry, idx) => {
              const st = stateById.get(entry.stateId);
              const name =
                st?.kind === 'final' ? '[*]' : st?.label ?? entry.stateId;
              return (
                <span key={`${entry.stateId}-${idx}`} className="inline-flex items-center gap-1">
                  {idx > 0 ? (
                    <span className="text-emerald-400">
                      —{entry.eventLabel ? `(${entry.eventLabel})` : ''}→
                    </span>
                  ) : null}
                  <span className="text-slate-200">{name}</span>
                </span>
              );
            })}
          </div>
        ) : null}
      </div>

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
          nodeColor={isDark ? '#8b5cf6' : '#7c3aed'}
          maskColor={
            isDark ? 'rgba(2, 6, 23, 0.7)' : 'rgba(241, 245, 249, 0.7)'
          }
          className="!rounded-lg !border !border-slate-700/80"
        />
      </ReactFlow>
    </div>
  );
}

export function StateWorkspace(props: StateWorkspaceProps) {
  return (
    <ReactFlowProvider>
      <StateWorkspaceInner {...props} />
    </ReactFlowProvider>
  );
}
