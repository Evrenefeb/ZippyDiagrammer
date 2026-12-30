import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from 'react';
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
import { defaultAdapterRegistry } from '@/core/adapters';
import { CANVAS_SCOPE_CLASS } from '@/core/contracts';
import type { AnimationEffect } from '@/core/schema';
import { computeDagreLayout, getDefaultNodeDimensions } from './dagreLayout';
import { FlowchartEdge, type FlowchartRfEdge } from './FlowchartEdge';
import {
  generateNextFlowchartNodeId,
  generateNextSubgraphId,
  makeNodeZdId,
  makeSubgraphZdId,
  parseFlowchartModel,
  serializeFlowchartModel,
  type FlowchartDirection,
  type FlowchartDocumentModel,
  type FlowchartEdgeItem,
  type FlowchartNodeItem,
  type FlowchartNodeStyle,
  type FlowchartSubgraphItem,
  type FlowchartVisualShape,
} from './flowchartModel';
import { FlowchartNode, type FlowchartRfNode } from './FlowchartNode';
import {
  FlowchartPalette,
  type PalettePlaceTarget,
} from './FlowchartPalette';
import {
  loadFlowchartLayout,
  saveFlowchartLayout,
  type FlowchartEdgeRouting,
  type StoredFlowchartLayout,
  type StoredNodeLayout,
} from './layoutStorage';
import { SubgraphNode, type SubgraphRfNode } from './SubgraphNode';
import {
  loadGridConfig,
  resolveGridCssColor,
  subscribeTopBarCommands,
  type GridConfig,
} from '@/components/layout/menuCommands';

export interface FlowchartWorkspaceProps {
  readonly store?: BoundDiagramStore;
  readonly style?: CSSProperties;
  readonly customCssText?: string;
  readonly className?: string;
}

type AnyFlowRfNode = FlowchartRfNode | SubgraphRfNode;

const NODE_TYPES = {
  flowchartNode: FlowchartNode,
  subgraphNode: SubgraphNode,
};

const EDGE_TYPES = {
  flowchartEdge: FlowchartEdge,
};

interface ClipboardPayload {
  readonly nodes: readonly FlowchartNodeItem[];
  readonly edges: readonly FlowchartEdgeItem[];
  readonly positions: Readonly<Record<string, StoredNodeLayout>>;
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

function getDefaultEdgeHandles(direction: FlowchartDirection): {
  readonly sourceHandle: string;
  readonly targetHandle: string;
} {
  switch (direction) {
    case 'LR':
      return { sourceHandle: 'r', targetHandle: 'l' };
    case 'RL':
      return { sourceHandle: 'l', targetHandle: 'r' };
    case 'BT':
      return { sourceHandle: 't', targetHandle: 'b' };
    case 'TB':
    case 'TD':
    default:
      return { sourceHandle: 'b', targetHandle: 't' };
  }
}

function FlowchartCanvasInner({
  store = useDiagramStore,
  style,
  customCssText,
  className = '',
}: FlowchartWorkspaceProps) {
  const documentId = store((s) => s.documentId);
  const mermaidSource = store((s) => s.mermaidSource);
  const setMermaidSource = store((s) => s.setMermaidSource);
  const commitValidRender = store((s) => s.commitValidRender);
  const upsertAnimationRule = store((s) => s.upsertAnimationRule);
  const addSimulationStep = store((s) => s.addSimulationStep);
  const setSelectedElementId = store((s) => s.setSelectedElementId);

  const { screenToFlowPosition, fitView, zoomIn, zoomOut } = useReactFlow();

  const model = useMemo(
    () => parseFlowchartModel(mermaidSource),
    [mermaidSource],
  );

  // Stable refs so memoized node/edge callbacks never invalidate across renders
  const modelRef = useRef(model);
  modelRef.current = model;
  const mermaidSourceRef = useRef(mermaidSource);
  mermaidSourceRef.current = mermaidSource;
  const documentIdRef = useRef(documentId);
  documentIdRef.current = documentId;

  // In-memory layout cache persisted ONLY on drag/resize completion or explicit layout actions
  const layoutRef = useRef<StoredFlowchartLayout>(
    loadFlowchartLayout(documentId),
  );
  const forceLayoutSyncRef = useRef(false);

  const [edgeRouting, setEdgeRouting] = useState<FlowchartEdgeRouting>(
    () => layoutRef.current.edgeRouting,
  );
  const [rfNodes, setRfNodes, onRfNodesChange] =
    useNodesState<AnyFlowRfNode>([]);
  const [rfEdges, setRfEdges, onRfEdgesChange] =
    useEdgesState<FlowchartRfEdge>([]);

  const [selectedNodeIds, setSelectedNodeIds] = useState<readonly string[]>([]);
  const [selectedEdgeIds, setSelectedEdgeIds] = useState<readonly string[]>([]);
  const [clickToPlace, setClickToPlace] = useState(false);
  const [pendingPlaceShape, setPendingPlaceShape] =
    useState<PalettePlaceTarget | null>(null);
  const [clipboard, setClipboard] = useState<ClipboardPayload | null>(null);
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [gridConfig, setGridConfig] = useState<GridConfig>(() =>
    loadGridConfig(),
  );
  const [layoutVersion, setLayoutVersion] = useState(0);

  // Debounced sync of `parsedDiagram` into global store so SimulationPanel stays up to date without blocking edits
  useEffect(() => {
    const current = store.getState();
    if (
      current.parsedDiagram?.rawSource === mermaidSource &&
      current.parsedDiagram?.diagramType === 'flowchart'
    ) {
      return;
    }

    const timerId = window.setTimeout(() => {
      const adapter = defaultAdapterRegistry.get('flowchart');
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
        latest.parsedDiagram?.rawSource !== parsed.value.rawSource ||
        latest.parsedDiagram?.diagramType !== 'flowchart'
      ) {
        commitValidRender(parsed.value, latest.lastUpdateSource);
      } else if (latest.syntaxError !== null) {
        latest.reportSyntaxError(null);
      }
    }, 150);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [commitValidRender, mermaidSource, store]);

  const commitModel = useCallback(
    (nextModel: FlowchartDocumentModel) => {
      const serialized = serializeFlowchartModel(
        nextModel,
        mermaidSourceRef.current,
      );
      setMermaidSource(serialized, 'canvas');
    },
    [setMermaidSource],
  );

  // Stable inline rename callbacks (empty deps -> React.memo nodes/edges stay untouched!)
  const handleRenameNode = useCallback(
    (nodeId: string, nextLabel: string) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        nodes: cur.nodes.map((n) =>
          n.id === nodeId ? { ...n, label: nextLabel } : n,
        ),
      });
    },
    [commitModel],
  );

  const handleRenameSubgraph = useCallback(
    (subgraphId: string, nextTitle: string) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        subgraphs: cur.subgraphs.map((s) =>
          s.id === subgraphId ? { ...s, title: nextTitle } : s,
        ),
      });
    },
    [commitModel],
  );

  const handleRenameEdge = useCallback(
    (edgeZdId: string, nextLabel: string) => {
      const cur = modelRef.current;
      commitModel({
        ...cur,
        edges: cur.edges.map((e) =>
          e.zdId === edgeZdId ? { ...e, label: nextLabel } : e,
        ),
      });
    },
    [commitModel],
  );

  // Reload layout cache when switching documents
  const lastLoadedDocRef = useRef(documentId);
  if (lastLoadedDocRef.current !== documentId) {
    lastLoadedDocRef.current = documentId;
    layoutRef.current = loadFlowchartLayout(documentId);
    forceLayoutSyncRef.current = true;
  }

  // Reconcile `model` & `edgeRouting` into React Flow `rfNodes` / `rfEdges` while preserving `measured` & drag state
  useEffect(() => {
    if (edgeRouting !== layoutRef.current.edgeRouting) {
      setEdgeRouting(layoutRef.current.edgeRouting);
    }

    const storedNodes = layoutRef.current.nodes;
    const hasMissing =
      model.nodes.some((n) => !storedNodes[n.zdId]) ||
      model.subgraphs.some((s) => !storedNodes[s.zdId]);

    if (hasMissing) {
      const auto = computeDagreLayout(model);
      const merged: Record<string, StoredNodeLayout> = { ...auto, ...storedNodes };
      layoutRef.current = {
        edgeRouting: layoutRef.current.edgeRouting,
        nodes: merged,
      };
      saveFlowchartLayout(documentId, layoutRef.current);
    }

    const forcePositions = forceLayoutSyncRef.current;
    forceLayoutSyncRef.current = false;
    const activePositions = layoutRef.current.nodes;

    setRfNodes((prevNodes) => {
      const prevById = new Map(prevNodes.map((n) => [n.id, n]));
      const nextList: AnyFlowRfNode[] = [];

      for (const sg of model.subgraphs) {
        const existing = prevById.get(sg.id);
        const storedPos = activePositions[sg.zdId] ?? {
          x: 40,
          y: 40,
          width: 280,
          height: 180,
        };
        const position =
          existing && !forcePositions
            ? existing.position
            : { x: storedPos.x, y: storedPos.y };
        const width = storedPos.width ?? 280;
        const height = storedPos.height ?? 180;

        nextList.push({
          ...(existing ?? {}),
          id: sg.id,
          type: 'subgraphNode',
          position,
          style: existing && !forcePositions && existing.style
            ? existing.style
            : { width, height },
          ...(sg.parentSubgraphId ? { parentId: sg.parentSubgraphId } : { parentId: undefined }),
          data: {
            subgraphId: sg.id,
            zdId: sg.zdId,
            title: sg.title,
            onRename: handleRenameSubgraph,
          },
        } as SubgraphRfNode);
      }

      for (const node of model.nodes) {
        const existing = prevById.get(node.id);
        const dims = getDefaultNodeDimensions(node.shape);
        const storedPos = activePositions[node.zdId] ?? {
          x: 80,
          y: 80,
          ...dims,
        };
        const position =
          existing && !forcePositions
            ? existing.position
            : { x: storedPos.x, y: storedPos.y };

        nextList.push({
          ...(existing ?? {}),
          id: node.id,
          type: 'flowchartNode',
          position,
          ...(node.parentSubgraphId ? { parentId: node.parentSubgraphId } : { parentId: undefined }),
          data: {
            nodeId: node.id,
            zdId: node.zdId,
            label: node.label,
            shape: node.shape,
            customStyle: node.style,
            onRename: handleRenameNode,
          },
        } as FlowchartRfNode);
      }

      return nextList;
    });

    setRfEdges((prevEdges) => {
      const prevById = new Map(prevEdges.map((e) => [e.id, e]));
      const defaults = getDefaultEdgeHandles(model.direction);
      const savedHandles = layoutRef.current.edgeHandles ?? {};
      return model.edges.map((edge) => {
        const existing = prevById.get(edge.zdId);
        const boundHandles = savedHandles[edge.zdId];
        return {
          ...(existing ?? {}),
          id: edge.zdId,
          source: edge.from,
          target: edge.to,
          sourceHandle: boundHandles?.sourceHandle ?? defaults.sourceHandle,
          targetHandle: boundHandles?.targetHandle ?? defaults.targetHandle,
          type: 'flowchartEdge',
          data: {
            zdId: edge.zdId,
            label: edge.label,
            lineStyle: edge.lineStyle,
            sourceArrow: edge.sourceArrow,
            targetArrow: edge.targetArrow,
            routing: layoutRef.current.edgeRouting,
            onRename: handleRenameEdge,
          },
        };
      });
    });
  }, [
    documentId,
    edgeRouting,
    handleRenameEdge,
    handleRenameNode,
    handleRenameSubgraph,
    layoutVersion,
    model,
    setRfEdges,
    setRfNodes,
  ]);

  // Listen to Top Bar commands (`Düzenle`, `Diyagram`, `Görünüm`)
  useEffect(() => {
    return subscribeTopBarCommands((command) => {
      if (command.type === 'zoom-in') {
        void zoomIn({ duration: 200 });
      } else if (command.type === 'zoom-out') {
        void zoomOut({ duration: 200 });
      } else if (command.type === 'fit-view') {
        void fitView({ padding: 0.25, duration: 250 });
      } else if (command.type === 'set-grid-config') {
        setGridConfig(command.config);
      } else if (command.type === 'auto-layout') {
        layoutRef.current = {
          ...layoutRef.current,
          nodes: {},
          edgeHandles: {},
        };
        saveFlowchartLayout(documentIdRef.current, layoutRef.current);
        forceLayoutSyncRef.current = true;
        setLayoutVersion((v) => v + 1);
        window.setTimeout(() => {
          void fitView({ padding: 0.25, duration: 250 });
        }, 60);
      } else if (command.type === 'set-direction') {
        layoutRef.current = {
          ...layoutRef.current,
          nodes: {},
          edgeHandles: {},
        };
        saveFlowchartLayout(documentIdRef.current, layoutRef.current);
        forceLayoutSyncRef.current = true;
        commitModel({
          ...modelRef.current,
          direction: command.direction,
        });
        window.setTimeout(() => {
          void fitView({ padding: 0.25, duration: 250 });
        }, 60);
      }
    });
  }, [commitModel, fitView, zoomIn, zoomOut]);

  // Native 60 FPS React Flow change handlers: persist to localStorage ONLY when drag/resize finishes!
  const handleNodesChange: OnNodesChange<AnyFlowRfNode> = useCallback(
    (changes) => {
      onRfNodesChange(changes);

      let shouldFlushToDisk = false;
      const curModel = modelRef.current;

      for (const change of changes) {
        if (change.type === 'position') {
          if (change.position) {
            const sgMatch = curModel.subgraphs.find((s) => s.id === change.id);
            const zdId = sgMatch ? sgMatch.zdId : makeNodeZdId(change.id);
            const prev = layoutRef.current.nodes[zdId];
            layoutRef.current.nodes[zdId] = {
              ...prev,
              x: Math.round(change.position.x),
              y: Math.round(change.position.y),
            };
          }
          if (change.dragging === false) {
            shouldFlushToDisk = true;
          }
        } else if (change.type === 'dimensions') {
          const sgMatch = curModel.subgraphs.find((s) => s.id === change.id);
          if (sgMatch && change.dimensions && change.resizing !== undefined) {
            const prev = layoutRef.current.nodes[sgMatch.zdId] ?? { x: 40, y: 40 };
            layoutRef.current.nodes[sgMatch.zdId] = {
              ...prev,
              width: Math.round(change.dimensions.width),
              height: Math.round(change.dimensions.height),
            };
            if (change.resizing === false) {
              shouldFlushToDisk = true;
            }
          }
        }
      }

      if (shouldFlushToDisk) {
        saveFlowchartLayout(documentIdRef.current, layoutRef.current);
      }
    },
    [onRfNodesChange],
  );

  const handleSelectionChange: OnSelectionChangeFunc = useCallback(
    ({ nodes: selNodes, edges: selEdges }) => {
      const nextNodeIds = selNodes.map((n) => n.id);
      const nextEdgeIds = selEdges.map((e) => e.id);

      setSelectedNodeIds((prev) =>
        sameStringArray(prev, nextNodeIds) ? prev : nextNodeIds,
      );
      setSelectedEdgeIds((prev) =>
        sameStringArray(prev, nextEdgeIds) ? prev : nextEdgeIds,
      );

      let nextSingleZdId: string | null = null;
      if (nextNodeIds.length === 1 && nextEdgeIds.length === 0) {
        const id = nextNodeIds[0];
        if (id) {
          const isSg = modelRef.current.subgraphs.some((s) => s.id === id);
          nextSingleZdId = isSg ? makeSubgraphZdId(id) : makeNodeZdId(id);
        }
      } else if (nextEdgeIds.length === 1 && nextNodeIds.length === 0) {
        nextSingleZdId = nextEdgeIds[0] ?? null;
      }

      if (store.getState().selectedElementId !== nextSingleZdId) {
        setSelectedElementId(nextSingleZdId);
      }
    },
    [setSelectedElementId, store],
  );

  const applyProgrammaticSelection = useCallback(
    (nodeIds: readonly string[], edgeIds: readonly string[]) => {
      const nodeSet = new Set(nodeIds);
      const edgeSet = new Set(edgeIds);
      setRfNodes((prev) =>
        prev.map((n) =>
          Boolean(n.selected) === nodeSet.has(n.id)
            ? n
            : { ...n, selected: nodeSet.has(n.id) },
        ),
      );
      setRfEdges((prev) =>
        prev.map((e) =>
          Boolean(e.selected) === edgeSet.has(e.id)
            ? e
            : { ...e, selected: edgeSet.has(e.id) },
        ),
      );
      setSelectedNodeIds(nodeIds);
      setSelectedEdgeIds(edgeIds);
    },
    [setRfEdges, setRfNodes],
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) {
        return;
      }
      const cur = modelRef.current;
      const existingCount = cur.edges.filter(
        (e) => e.from === connection.source && e.to === connection.target,
      ).length;
      const zdId = `flowchart:edge:${connection.source}->${connection.target}:${existingCount}`;
      const nextEdgeHandles = { ...(layoutRef.current.edgeHandles ?? {}) };
      nextEdgeHandles[zdId] = {
        ...(connection.sourceHandle ? { sourceHandle: connection.sourceHandle } : {}),
        ...(connection.targetHandle ? { targetHandle: connection.targetHandle } : {}),
      };
      layoutRef.current = {
        ...layoutRef.current,
        edgeHandles: nextEdgeHandles,
      };
      saveFlowchartLayout(documentIdRef.current, layoutRef.current);

      const newEdge: FlowchartEdgeItem = {
        id: zdId,
        zdId,
        from: connection.source,
        to: connection.target,
        label: '',
        lineStyle: 'solid',
        sourceArrow: 'none',
        targetArrow: 'arrow',
      };
      commitModel({
        ...cur,
        edges: [...cur.edges, newEdge],
      });
    },
    [commitModel],
  );

  const addElementAtPosition = useCallback(
    (target: PalettePlaceTarget, pos: { x: number; y: number }) => {
      const cur = modelRef.current;
      const existingIds = new Set([
        ...cur.nodes.map((n) => n.id),
        ...cur.subgraphs.map((s) => s.id),
      ]);

      if (target === 'subgraph') {
        const sgId = generateNextSubgraphId(existingIds);
        const zdId = makeSubgraphZdId(sgId);
        const nextSg: FlowchartSubgraphItem = {
          id: sgId,
          zdId,
          title: `Group ${sgId}`,
        };
        layoutRef.current.nodes[zdId] = {
          x: Math.round(pos.x),
          y: Math.round(pos.y),
          width: 280,
          height: 180,
        };
        saveFlowchartLayout(documentIdRef.current, layoutRef.current);
        commitModel({
          ...cur,
          subgraphs: [...cur.subgraphs, nextSg],
        });
        return;
      }

      const nodeId = generateNextFlowchartNodeId(existingIds);
      const zdId = makeNodeZdId(nodeId);
      const nextNode: FlowchartNodeItem = {
        id: nodeId,
        zdId,
        label: `Node ${nodeId}`,
        shape: target,
      };
      layoutRef.current.nodes[zdId] = {
        x: Math.round(pos.x),
        y: Math.round(pos.y),
      };
      saveFlowchartLayout(documentIdRef.current, layoutRef.current);
      commitModel({
        ...cur,
        nodes: [...cur.nodes, nextNode],
      });
    },
    [commitModel],
  );

  const handleShapeAction = useCallback(
    (target: PalettePlaceTarget) => {
      if (clickToPlace) {
        setPendingPlaceShape((prev) => (prev === target ? null : target));
        return;
      }
      const cur = modelRef.current;
      const offset = (cur.nodes.length + cur.subgraphs.length) * 28;
      addElementAtPosition(target, {
        x: 260 + (offset % 180),
        y: 120 + (offset % 140),
      });
    },
    [addElementAtPosition, clickToPlace],
  );

  const handlePaneClick = useCallback(
    (event: ReactMouseEvent) => {
      if (clickToPlace && pendingPlaceShape) {
        const flowPos = screenToFlowPosition({
          x: event.clientX,
          y: event.clientY,
        });
        addElementAtPosition(pendingPlaceShape, flowPos);
        setPendingPlaceShape(null);
      }
    },
    [addElementAtPosition, clickToPlace, pendingPlaceShape, screenToFlowPosition],
  );

  const handleAutoArrange = useCallback(() => {
    const cur = modelRef.current;
    const arranged = computeDagreLayout(cur);
    layoutRef.current = {
      edgeRouting: layoutRef.current.edgeRouting,
      nodes: arranged,
    };
    saveFlowchartLayout(documentIdRef.current, layoutRef.current);

    setRfNodes((prev) =>
      prev.map((n) => {
        const isSg = n.type === 'subgraphNode';
        const zdId = isSg ? makeSubgraphZdId(n.id) : makeNodeZdId(n.id);
        const target = arranged[zdId];
        if (!target) {
          return n;
        }
        return {
          ...n,
          position: { x: target.x, y: target.y },
          ...(isSg && target.width && target.height
            ? { style: { width: target.width, height: target.height } }
            : {}),
        };
      }),
    );

    window.setTimeout(() => {
      void fitView({ padding: 0.2, duration: 220 });
    }, 30);
  }, [fitView, setRfNodes]);

  const handleDeleteSelection = useCallback(() => {
    if (selectedNodeIds.length === 0 && selectedEdgeIds.length === 0) {
      return;
    }
    const cur = modelRef.current;
    const delNodes = new Set(selectedNodeIds);
    const delEdges = new Set(selectedEdgeIds);
    commitModel({
      ...cur,
      subgraphs: cur.subgraphs.filter((s) => !delNodes.has(s.id)),
      nodes: cur.nodes
        .filter((n) => !delNodes.has(n.id))
        .map((n) =>
          n.parentSubgraphId && delNodes.has(n.parentSubgraphId)
            ? { ...n, parentSubgraphId: undefined }
            : n,
        ),
      edges: cur.edges.filter(
        (e) =>
          !delEdges.has(e.zdId) &&
          !delNodes.has(e.from) &&
          !delNodes.has(e.to),
      ),
    });
    setSelectedNodeIds([]);
    setSelectedEdgeIds([]);
  }, [commitModel, selectedEdgeIds, selectedNodeIds]);

  const handleSelectConnected = useCallback(() => {
    if (selectedNodeIds.length === 0 && selectedEdgeIds.length === 0) {
      return;
    }
    const cur = modelRef.current;
    const visitedNodes = new Set(selectedNodeIds);
    for (const edgeZdId of selectedEdgeIds) {
      const edge = cur.edges.find((e) => e.zdId === edgeZdId);
      if (edge) {
        visitedNodes.add(edge.from);
        visitedNodes.add(edge.to);
      }
    }
    const queue = Array.from(visitedNodes);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const edge of cur.edges) {
        if (edge.from === curr && !visitedNodes.has(edge.to)) {
          visitedNodes.add(edge.to);
          queue.push(edge.to);
        } else if (edge.to === curr && !visitedNodes.has(edge.from)) {
          visitedNodes.add(edge.from);
          queue.push(edge.from);
        }
      }
    }
    const connectedEdges = cur.edges
      .filter((e) => visitedNodes.has(e.from) && visitedNodes.has(e.to))
      .map((e) => e.zdId);
    applyProgrammaticSelection(Array.from(visitedNodes), connectedEdges);
  }, [applyProgrammaticSelection, selectedEdgeIds, selectedNodeIds]);

  const handleGrowSelection = useCallback(() => {
    const cur = modelRef.current;
    const nextNodes = new Set(selectedNodeIds);
    const nextEdges = new Set(selectedEdgeIds);
    for (const edge of cur.edges) {
      if (
        selectedNodeIds.includes(edge.from) ||
        selectedNodeIds.includes(edge.to)
      ) {
        nextNodes.add(edge.from);
        nextNodes.add(edge.to);
        nextEdges.add(edge.zdId);
      }
    }
    applyProgrammaticSelection(Array.from(nextNodes), Array.from(nextEdges));
  }, [applyProgrammaticSelection, selectedEdgeIds, selectedNodeIds]);

  const buildClipboardFromSelection = useCallback((): ClipboardPayload | null => {
    const cur = modelRef.current;
    const nodeSet = new Set(selectedNodeIds);
    const pickedNodes = cur.nodes.filter((n) => nodeSet.has(n.id));
    if (pickedNodes.length === 0) {
      return null;
    }
    const pickedEdges = cur.edges.filter(
      (e) => nodeSet.has(e.from) && nodeSet.has(e.to),
    );
    const positions: Record<string, StoredNodeLayout> = {};
    for (const n of pickedNodes) {
      positions[n.id] = layoutRef.current.nodes[n.zdId] ?? { x: 100, y: 100 };
    }
    return { nodes: pickedNodes, edges: pickedEdges, positions };
  }, [selectedNodeIds]);

  const pastePayload = useCallback(
    (payload: ClipboardPayload) => {
      const cur = modelRef.current;
      const existingIds = new Set([
        ...cur.nodes.map((n) => n.id),
        ...cur.subgraphs.map((s) => s.id),
      ]);
      const idMap = new Map<string, string>();
      const newNodes: FlowchartNodeItem[] = [];

      for (const orig of payload.nodes) {
        const newId = generateNextFlowchartNodeId(existingIds);
        existingIds.add(newId);
        idMap.set(orig.id, newId);
        const newZdId = makeNodeZdId(newId);
        newNodes.push({
          ...orig,
          id: newId,
          zdId: newZdId,
        });
        const origPos = payload.positions[orig.id] ?? { x: 100, y: 100 };
        layoutRef.current.nodes[newZdId] = {
          x: origPos.x + 44,
          y: origPos.y + 44,
        };
      }

      const newEdges: FlowchartEdgeItem[] = [];
      for (const origEdge of payload.edges) {
        const from = idMap.get(origEdge.from);
        const to = idMap.get(origEdge.to);
        if (!from || !to) {
          continue;
        }
        const zdId = `flowchart:edge:${from}->${to}:0`;
        newEdges.push({
          ...origEdge,
          id: zdId,
          zdId,
          from,
          to,
        });
      }

      saveFlowchartLayout(documentIdRef.current, layoutRef.current);
      commitModel({
        ...cur,
        nodes: [...cur.nodes, ...newNodes],
        edges: [...cur.edges, ...newEdges],
      });
    },
    [commitModel],
  );

  // Keyboard shortcuts: Space for temporary Pan, Delete/Backspace, Ctrl+Shift+A/G
  useEffect(() => {
    const isEditable = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) {
        return false;
      }
      const tag = target.tagName.toLowerCase();
      return (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target.isContentEditable ||
        Boolean(target.closest('[contenteditable="true"]'))
      );
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditable(event.target)) {
        return;
      }
      if (event.code === 'Space' && !event.repeat) {
        event.preventDefault();
        setIsSpacePressed(true);
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        handleDeleteSelection();
      } else if (
        (event.ctrlKey || event.metaKey) &&
        event.shiftKey &&
        event.key.toLowerCase() === 'a'
      ) {
        event.preventDefault();
        handleSelectConnected();
      } else if (
        (event.ctrlKey || event.metaKey) &&
        event.shiftKey &&
        event.key.toLowerCase() === 'g'
      ) {
        event.preventDefault();
        handleGrowSelection();
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') {
        setIsSpacePressed(false);
      }
    };

    const handleBlur = () => {
      setIsSpacePressed(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [handleDeleteSelection, handleGrowSelection, handleSelectConnected]);

  const selectedNodeItems = useMemo(
    () => model.nodes.filter((n) => selectedNodeIds.includes(n.id)),
    [model.nodes, selectedNodeIds],
  );
  const selectedEdgeItems = useMemo(
    () => model.edges.filter((e) => selectedEdgeIds.includes(e.zdId)),
    [model.edges, selectedEdgeIds],
  );

  return (
    <div
      data-testid="flowchart-workspace"
      style={{
        backgroundColor: 'var(--zd-canvas-bg, #f8fafc)',
        ...style,
      }}
      className={`${CANVAS_SCOPE_CLASS} relative h-full w-full overflow-hidden ${className}`.trim()}
    >
      {customCssText && (
        <style data-zd-custom-css="true">{customCssText}</style>
      )}

      {/* Shared SVG marker definitions for Flowchart arrowheads */}
      <svg className="pointer-events-none absolute h-0 w-0" aria-hidden="true">
        <defs>
          <marker
            id="zd-marker-arrow-end"
            viewBox="0 0 12 12"
            refX="10"
            refY="6"
            markerWidth="10"
            markerHeight="10"
            orient="auto"
          >
            <path d="M 1 1 L 11 6 L 1 11 z" fill="var(--zd-edge-color, #475569)" />
          </marker>
          <marker
            id="zd-marker-arrow-start"
            viewBox="0 0 12 12"
            refX="2"
            refY="6"
            markerWidth="10"
            markerHeight="10"
            orient="auto"
          >
            <path d="M 11 1 L 1 6 L 11 11 z" fill="var(--zd-edge-color, #475569)" />
          </marker>
          <marker
            id="zd-marker-circle-end"
            viewBox="0 0 12 12"
            refX="8"
            refY="6"
            markerWidth="9"
            markerHeight="9"
            orient="auto"
          >
            <circle cx="6" cy="6" r="4" fill="var(--zd-edge-color, #475569)" />
          </marker>
          <marker
            id="zd-marker-circle-start"
            viewBox="0 0 12 12"
            refX="4"
            refY="6"
            markerWidth="9"
            markerHeight="9"
            orient="auto"
          >
            <circle cx="6" cy="6" r="4" fill="var(--zd-edge-color, #475569)" />
          </marker>
          <marker
            id="zd-marker-cross-end"
            viewBox="0 0 12 12"
            refX="8"
            refY="6"
            markerWidth="10"
            markerHeight="10"
            orient="auto"
          >
            <path
              d="M 2 2 L 10 10 M 10 2 L 2 10"
              stroke="var(--zd-edge-color, #475569)"
              strokeWidth="2"
            />
          </marker>
          <marker
            id="zd-marker-cross-start"
            viewBox="0 0 12 12"
            refX="4"
            refY="6"
            markerWidth="10"
            markerHeight="10"
            orient="auto"
          >
            <path
              d="M 2 2 L 10 10 M 10 2 L 2 10"
              stroke="var(--zd-edge-color, #475569)"
              strokeWidth="2"
            />
          </marker>
          {/* Selected-state accent markers */}
          <marker
            id="zd-marker-arrow-end-selected"
            viewBox="0 0 12 12"
            refX="10"
            refY="6"
            markerWidth="10"
            markerHeight="10"
            orient="auto"
          >
            <path d="M 1 1 L 11 6 L 1 11 z" fill="var(--zd-accent, #2563eb)" />
          </marker>
          <marker
            id="zd-marker-arrow-start-selected"
            viewBox="0 0 12 12"
            refX="2"
            refY="6"
            markerWidth="10"
            markerHeight="10"
            orient="auto"
          >
            <path d="M 11 1 L 1 6 L 11 11 z" fill="var(--zd-accent, #2563eb)" />
          </marker>
          <marker
            id="zd-marker-circle-end-selected"
            viewBox="0 0 12 12"
            refX="8"
            refY="6"
            markerWidth="9"
            markerHeight="9"
            orient="auto"
          >
            <circle cx="6" cy="6" r="4" fill="var(--zd-accent, #2563eb)" />
          </marker>
          <marker
            id="zd-marker-circle-start-selected"
            viewBox="0 0 12 12"
            refX="4"
            refY="6"
            markerWidth="9"
            markerHeight="9"
            orient="auto"
          >
            <circle cx="6" cy="6" r="4" fill="var(--zd-accent, #2563eb)" />
          </marker>
          <marker
            id="zd-marker-cross-end-selected"
            viewBox="0 0 12 12"
            refX="8"
            refY="6"
            markerWidth="10"
            markerHeight="10"
            orient="auto"
          >
            <path
              d="M 2 2 L 10 10 M 10 2 L 2 10"
              stroke="var(--zd-accent, #2563eb)"
              strokeWidth="2"
            />
          </marker>
          <marker
            id="zd-marker-cross-start-selected"
            viewBox="0 0 12 12"
            refX="4"
            refY="6"
            markerWidth="10"
            markerHeight="10"
            orient="auto"
          >
            <path
              d="M 2 2 L 10 10 M 10 2 L 2 10"
              stroke="var(--zd-accent, #2563eb)"
              strokeWidth="2"
            />
          </marker>
        </defs>
      </svg>

      <FlowchartPalette
        direction={model.direction}
        edgeRouting={edgeRouting}
        clickToPlace={clickToPlace}
        pendingPlaceShape={pendingPlaceShape}
        subgraphs={model.subgraphs}
        selectedNodes={selectedNodeItems}
        selectedEdges={selectedEdgeItems}
        hasClipboard={clipboard !== null}
        onAutoArrange={handleAutoArrange}
        onDirectionChange={(nextDir: FlowchartDirection) => {
          const nextModel = { ...model, direction: nextDir };
          const arranged = computeDagreLayout(nextModel);
          layoutRef.current = {
            edgeRouting: layoutRef.current.edgeRouting,
            nodes: arranged,
          };
          forceLayoutSyncRef.current = true;
          saveFlowchartLayout(documentId, layoutRef.current);
          commitModel(nextModel);
        }}
        onEdgeRoutingChange={(nextRouting) => {
          layoutRef.current = {
            ...layoutRef.current,
            edgeRouting: nextRouting,
          };
          saveFlowchartLayout(documentId, layoutRef.current);
          setEdgeRouting(nextRouting);
        }}
        onToggleClickToPlace={(next) => {
          setClickToPlace(next);
          if (!next) {
            setPendingPlaceShape(null);
          }
        }}
        onShapeAction={handleShapeAction}
        onReshapeNode={(nodeId, shape: FlowchartVisualShape) =>
          commitModel({
            ...model,
            nodes: model.nodes.map((n) =>
              n.id === nodeId ? { ...n, shape } : n,
            ),
          })
        }
        onUpdateNodeStyle={(nodeId, patch: Partial<FlowchartNodeStyle>) =>
          commitModel({
            ...model,
            nodes: model.nodes.map((n) => {
              if (n.id !== nodeId) {
                return n;
              }
              const merged: FlowchartNodeStyle = {
                ...n.style,
                ...patch,
              };
              const cleaned: FlowchartNodeStyle = {
                ...(merged.fill ? { fill: merged.fill } : {}),
                ...(merged.stroke ? { stroke: merged.stroke } : {}),
                ...(merged.color ? { color: merged.color } : {}),
              };
              return {
                ...n,
                style:
                  cleaned.fill || cleaned.stroke || cleaned.color
                    ? cleaned
                    : undefined,
              };
            }),
          })
        }
        onGroupIntoSubgraph={(nodeIds, subgraphId) => {
          const idSet = new Set(nodeIds);
          commitModel({
            ...model,
            nodes: model.nodes.map((n) =>
              idSet.has(n.id)
                ? {
                    ...n,
                    ...(subgraphId
                      ? { parentSubgraphId: subgraphId }
                      : { parentSubgraphId: undefined }),
                  }
                : n,
            ),
          });
        }}
        onUpdateEdge={(edgeZdId, patch) =>
          commitModel({
            ...model,
            edges: model.edges.map((e) => {
              if (e.zdId !== edgeZdId) {
                return e;
              }
              const next = { ...e, ...patch };
              if (patch.lineStyle === 'open') {
                return {
                  ...next,
                  sourceArrow: 'none',
                  targetArrow: 'none',
                };
              }
              return next;
            }),
          })
        }
        onReverseEdge={(edgeZdId) => {
          const targetEdge = model.edges.find((e) => e.zdId === edgeZdId);
          if (!targetEdge) {
            return;
          }
          const newFrom = targetEdge.to;
          const newTo = targetEdge.from;
          const existingCount = model.edges.filter(
            (e) => e.zdId !== edgeZdId && e.from === newFrom && e.to === newTo,
          ).length;
          const newZdId = `flowchart:edge:${newFrom}->${newTo}:${existingCount}`;

          // Swap bound handles so the arrow stays anchored to the same pinpoints
          const savedHandles = { ...(layoutRef.current.edgeHandles ?? {}) };
          const oldHandles = savedHandles[edgeZdId];
          if (oldHandles) {
            savedHandles[newZdId] = {
              ...(oldHandles.targetHandle ? { sourceHandle: oldHandles.targetHandle } : {}),
              ...(oldHandles.sourceHandle ? { targetHandle: oldHandles.sourceHandle } : {}),
            };
            delete savedHandles[edgeZdId];
            layoutRef.current = {
              ...layoutRef.current,
              edgeHandles: savedHandles,
            };
            saveFlowchartLayout(documentIdRef.current, layoutRef.current);
          }

          commitModel({
            ...model,
            edges: model.edges.map((e) =>
              e.zdId === edgeZdId
                ? {
                    ...e,
                    id: newZdId,
                    zdId: newZdId,
                    from: newFrom,
                    to: newTo,
                  }
                : e,
            ),
          });
          setSelectedEdgeIds([newZdId]);
        }}
        onSelectConnected={handleSelectConnected}
        onGrowSelection={handleGrowSelection}
        onCopy={() => {
          const payload = buildClipboardFromSelection();
          if (payload) {
            setClipboard(payload);
          }
        }}
        onPaste={() => {
          if (clipboard) {
            pastePayload(clipboard);
          }
        }}
        onDuplicate={() => {
          const payload = buildClipboardFromSelection();
          if (payload) {
            pastePayload(payload);
          }
        }}
        onDeleteSelection={handleDeleteSelection}
        onApplyAnimation={(zdIds: readonly string[], effect: AnimationEffect) => {
          for (const zdId of zdIds) {
            upsertAnimationRule(
              {
                id: `rule:${zdId}`,
                targetId: zdId,
                effect,
                durationMs: 1500,
                delayMs: 0,
                iterationCount: 'infinite',
                enabled: true,
              },
              'canvas',
            );
          }
        }}
        onAddToSimulation={(items) => {
          for (const item of items) {
            addSimulationStep(
              {
                targetId: item.zdId,
                effect: item.isEdge ? 'flow' : 'highlight',
                durationMs: 1200,
              },
              'canvas',
            );
          }
        }}
      />

      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodesChange={handleNodesChange}
        onEdgesChange={onRfEdgesChange}
        onSelectionChange={handleSelectionChange}
        onConnect={handleConnect}
        onPaneClick={handlePaneClick}
        connectionMode={ConnectionMode.Loose}
        fitView
        fitViewOptions={{ padding: 0.25 }}
        selectionOnDrag={!isSpacePressed && !pendingPlaceShape}
        selectionMode={SelectionMode.Partial}
        panOnDrag={isSpacePressed ? [0, 1, 2] : [1, 2]}
        deleteKeyCode={null}
        proOptions={{ hideAttribution: true }}
      >
        {gridConfig.visible && (
          <Background
            variant={BackgroundVariant.Dots}
            gap={20}
            size={gridConfig.size}
            color={resolveGridCssColor(gridConfig)}
          />
        )}
        <Controls position="top-right" />
        <MiniMap
          position="bottom-right"
          pannable
          zoomable
          nodeColor="var(--zd-accent, #38bdf8)"
          maskColor="rgba(15, 23, 42, 0.55)"
          className="!rounded-xl !border !border-slate-700/80 !bg-slate-900/90"
        />
      </ReactFlow>
    </div>
  );
}

export function FlowchartWorkspace(props: FlowchartWorkspaceProps) {
  return (
    <ReactFlowProvider>
      <FlowchartCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
