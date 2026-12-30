import { useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  ClipboardPaste,
  CopyPlus,
  Expand,
  FolderPlus,
  LayoutGrid,
  ListPlus,
  Network,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AnimationEffect } from '@/core/schema';
import { useI18n } from '@/i18n';
import {
  FLOWCHART_SHAPE_META,
  type FlowchartArrowhead,
  type FlowchartDirection,
  type FlowchartEdgeItem,
  type FlowchartEdgeLineStyle,
  type FlowchartNodeItem,
  type FlowchartNodeStyle,
  type FlowchartSubgraphItem,
  type FlowchartVisualShape,
} from './flowchartModel';
import type { FlowchartEdgeRouting } from './layoutStorage';

export type PalettePlaceTarget = FlowchartVisualShape | 'subgraph';

export interface FlowchartPaletteProps {
  readonly direction: FlowchartDirection;
  readonly edgeRouting: FlowchartEdgeRouting;
  readonly clickToPlace: boolean;
  readonly pendingPlaceShape: PalettePlaceTarget | null;
  readonly subgraphs: readonly FlowchartSubgraphItem[];
  readonly selectedNodes: readonly FlowchartNodeItem[];
  readonly selectedEdges: readonly FlowchartEdgeItem[];
  readonly hasClipboard: boolean;
  readonly onAutoArrange: () => void;
  readonly onDirectionChange: (dir: FlowchartDirection) => void;
  readonly onEdgeRoutingChange: (routing: FlowchartEdgeRouting) => void;
  readonly onToggleClickToPlace: (next: boolean) => void;
  readonly onShapeAction: (target: PalettePlaceTarget) => void;
  readonly onReshapeNode: (nodeId: string, shape: FlowchartVisualShape) => void;
  readonly onUpdateNodeStyle: (
    nodeId: string,
    patch: Partial<FlowchartNodeStyle>,
  ) => void;
  readonly onGroupIntoSubgraph: (
    nodeIds: readonly string[],
    subgraphId: string | undefined,
  ) => void;
  readonly onUpdateEdge: (
    edgeZdId: string,
    patch: Partial<
      Pick<FlowchartEdgeItem, 'lineStyle' | 'sourceArrow' | 'targetArrow'>
    >,
  ) => void;
  readonly onReverseEdge: (edgeZdId: string) => void;
  readonly onSelectConnected: () => void;
  readonly onGrowSelection: () => void;
  readonly onCopy: () => void;
  readonly onPaste: () => void;
  readonly onDuplicate: () => void;
  readonly onDeleteSelection: () => void;
  readonly onApplyAnimation: (
    zdIds: readonly string[],
    effect: AnimationEffect,
  ) => void;
  readonly onAddToSimulation: (
    items: ReadonlyArray<{ readonly zdId: string; readonly isEdge: boolean }>,
  ) => void;
}

const DIRECTIONS: readonly FlowchartDirection[] = ['TB', 'TD', 'BT', 'LR', 'RL'];

export function FlowchartPalette({
  direction,
  edgeRouting,
  clickToPlace,
  pendingPlaceShape,
  subgraphs,
  selectedNodes,
  selectedEdges,
  hasClipboard,
  onAutoArrange,
  onDirectionChange,
  onEdgeRoutingChange,
  onToggleClickToPlace,
  onShapeAction,
  onReshapeNode,
  onUpdateNodeStyle,
  onGroupIntoSubgraph,
  onUpdateEdge,
  onReverseEdge,
  onSelectConnected,
  onGrowSelection,
  onCopy,
  onPaste,
  onDuplicate,
  onDeleteSelection,
  onApplyAnimation,
  onAddToSimulation,
}: FlowchartPaletteProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [showAnimPicker, setShowAnimPicker] = useState(false);
  const [simFlash, setSimFlash] = useState(false);
  const { t } = useI18n();
  const FP = t.flowchartPalette;

  const animEffects: readonly {
    readonly effect: AnimationEffect;
    readonly label: string;
  }[] = [
    { effect: 'flow', label: t.simulationPanel.effects.flow },
    { effect: 'pulse', label: t.simulationPanel.effects.pulse },
    { effect: 'glow', label: t.simulationPanel.effects.glow },
    { effect: 'highlight', label: t.simulationPanel.effects.highlight },
    { effect: 'fade', label: t.simulationPanel.effects.fade },
    { effect: 'dash', label: t.simulationPanel.effects.dash },
  ];

  const getShapeMetaLabel = (shape: PalettePlaceTarget) => {
    const entry = FP.shapes[shape];
    return entry ?? { short: shape, full: shape };
  };

  const selectionCount = selectedNodes.length + selectedEdges.length;
  const singleNode =
    selectedNodes.length === 1 && selectedEdges.length === 0
      ? selectedNodes[0]
      : undefined;
  const singleEdge =
    selectedEdges.length === 1 && selectedNodes.length === 0
      ? selectedEdges[0]
      : undefined;

  const selectedZdIds = [
    ...selectedNodes.map((n) => n.zdId),
    ...selectedEdges.map((e) => e.zdId),
  ];

  const handleSimClick = () => {
    onAddToSimulation([
      ...selectedNodes.map((n) => ({ zdId: n.zdId, isEdge: false })),
      ...selectedEdges.map((e) => ({ zdId: e.zdId, isEdge: true })),
    ]);
    setSimFlash(true);
    window.setTimeout(() => setSimFlash(false), 1200);
  };

  if (collapsed) {
    return (
      <div className="absolute top-3 left-3 z-20">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title={FP.openPaletteTitle}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-700/90 bg-slate-900/95 px-2.5 py-2 text-xs font-medium text-slate-200 shadow-xl backdrop-blur-md hover:border-sky-500/60 hover:bg-slate-800"
        >
          <ChevronRight className="h-4 w-4 text-sky-400" />
          <span>{FP.paletteLabel}</span>
        </button>
      </div>
    );
  }

  return (
    <aside
      data-testid="flowchart-palette"
      className="absolute top-3 left-3 z-20 flex max-h-[calc(100%-5.5rem)] w-[238px] flex-col gap-2.5 overflow-y-auto rounded-2xl border border-slate-700/85 bg-slate-900/95 p-3 text-xs text-slate-100 shadow-2xl backdrop-blur-md"
    >
      {/* Header + Auto-arrange */}
      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          data-testid="flowchart-auto-arrange-btn"
          onClick={onAutoArrange}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-sky-500"
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          <span>{FP.autoArrange}</span>
        </button>

        <button
          type="button"
          aria-label={FP.collapsePaletteTitle}
          title={FP.collapsePaletteTitle}
          onClick={() => setCollapsed(true)}
          className="rounded-lg border border-slate-700 bg-slate-950 p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Direction & Edge Routing */}
      <div className="grid grid-cols-2 gap-1.5 border-b border-slate-800 pb-2.5">
        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
            {FP.directionHeading}
          </span>
          <select
            aria-label={FP.directionAria}
            value={direction}
            onChange={(e) =>
              onDirectionChange(e.target.value as FlowchartDirection)
            }
            className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
          >
            {DIRECTIONS.map((dir) => (
              <option key={dir} value={dir}>
                {dir}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
            {FP.edgesHeading}
          </span>
          <select
            aria-label={FP.edgesAria}
            value={edgeRouting}
            onChange={(e) =>
              onEdgeRoutingChange(e.target.value as FlowchartEdgeRouting)
            }
            className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
          >
            <option value="curved">{FP.edgeRoutings.curved}</option>
            <option value="straight">{FP.edgeRoutings.straight}</option>
            <option value="step">{FP.edgeRoutings.step}</option>
          </select>
        </label>
      </div>

      {/* 10-Shape Add Node Palette */}
      <div className="flex flex-col gap-1.5 border-b border-slate-800 pb-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
            {FP.addNodeHeading}
          </span>
          <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-slate-300">
            <input
              type="checkbox"
              checked={clickToPlace}
              onChange={(e) => onToggleClickToPlace(e.target.checked)}
              className="h-3 w-3 rounded border-slate-600 bg-slate-950 text-sky-500"
            />
            <span>{FP.clickToPlace}</span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-1">
          {FLOWCHART_SHAPE_META.map((item) => {
            const isPending = clickToPlace && pendingPlaceShape === item.shape;
            const localizedShape = getShapeMetaLabel(item.shape);
            return (
              <button
                key={item.shape}
                type="button"
                title={localizedShape.full}
                onClick={() => onShapeAction(item.shape)}
                className={`rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition ${
                  isPending
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-slate-800 bg-slate-950/80 text-slate-200 hover:border-slate-600 hover:bg-slate-800'
                }`}
              >
                {localizedShape.short}
              </button>
            );
          })}

          <button
            type="button"
            title={FP.shapes.subgraph.full}
            onClick={() => onShapeAction('subgraph')}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition ${
              clickToPlace && pendingPlaceShape === 'subgraph'
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-slate-800 bg-slate-950/80 text-amber-300 hover:border-amber-500/50 hover:bg-slate-800'
            }`}
          >
            <FolderPlus className="h-3 w-3 shrink-0" />
            <span>{FP.shapes.subgraph.short}</span>
          </button>
        </div>

        {clickToPlace && pendingPlaceShape && (
          <p className="rounded-md bg-sky-950/60 px-2 py-1 text-[10px] text-sky-300">
            {FP.clickToPlaceHintBefore}{' '}
            <strong>{getShapeMetaLabel(pendingPlaceShape).short}</strong>{' '}
            {FP.clickToPlaceHintAfter}
          </p>
        )}
      </div>

      {/* Context-Sensitive Selection Inspector */}
      {selectionCount > 0 && (
        <div
          data-testid="flowchart-selection-inspector"
          className="flex flex-col gap-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold tracking-wider text-sky-400 uppercase">
              {FP.selectionHeading} ({selectionCount})
            </span>
            <button
              type="button"
              onClick={onDeleteSelection}
              title={FP.deleteSelectedTitle}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-rose-300 hover:bg-rose-950/70"
            >
              <Trash2 className="h-3 w-3" />
              <span>{t.canvasToolbar.delete}</span>
            </button>
          </div>

          {/* Single Node Inspector */}
          {singleNode && (
            <div className="flex flex-col gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-2">
              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-medium text-slate-400">
                  {FP.reshapeNodeHeading}
                </span>
                <select
                  aria-label={FP.changeShapeAria}
                  value={singleNode.shape}
                  onChange={(e) =>
                    onReshapeNode(
                      singleNode.id,
                      e.target.value as FlowchartVisualShape,
                    )
                  }
                  className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                >
                  {FLOWCHART_SHAPE_META.map((m) => (
                    <option key={m.shape} value={m.shape}>
                      {getShapeMetaLabel(m.shape).full}
                    </option>
                  ))}
                </select>
              </label>

              {/* Per-Node Color Pickers */}
              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-medium text-slate-400">
                  {FP.colorsHeading}
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { key: 'fill', label: FP.fillColor, fallback: '#1e293b' },
                      { key: 'stroke', label: FP.borderColor, fallback: '#38bdf8' },
                      { key: 'color', label: FP.textColor, fallback: '#f8fafc' },
                    ] as const
                  ).map(({ key, label, fallback }) => {
                    const current = singleNode.style?.[key];
                    return (
                      <div
                        key={key}
                        className="flex flex-col items-center gap-0.5 rounded border border-slate-800 bg-slate-900 p-1"
                      >
                        <input
                          type="color"
                          aria-label={label}
                          value={current ?? fallback}
                          onChange={(e) =>
                            onUpdateNodeStyle(singleNode.id, {
                              [key]: e.target.value,
                            })
                          }
                          className="h-5 w-full cursor-pointer rounded border-0 bg-transparent"
                        />
                        <div className="flex w-full items-center justify-between text-[9px] text-slate-400">
                          <span>{label}</span>
                          {current && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateNodeStyle(singleNode.id, {
                                  [key]: undefined,
                                })
                              }
                              className="text-rose-400 hover:underline"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Group into Subgraph (Single or Multi-select Nodes) */}
          {selectedNodes.length > 0 && subgraphs.length > 0 && (
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-medium text-slate-400">
                {FP.groupIntoSubgraphHeading}
              </span>
              <select
                aria-label={FP.groupIntoSubgraphAria}
                value={
                  selectedNodes.length === 1
                    ? (selectedNodes[0]?.parentSubgraphId ?? '')
                    : ''
                }
                onChange={(e) =>
                  onGroupIntoSubgraph(
                    selectedNodes.map((n) => n.id),
                    e.target.value || undefined,
                  )
                }
                className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
              >
                <option value="">{FP.topLevelOption}</option>
                {subgraphs.map((sg) => (
                  <option key={sg.id} value={sg.id}>
                    {sg.title} ({sg.id})
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* Single Edge Inspector */}
          {singleEdge && (
            <div className="flex flex-col gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-2">
              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-medium text-slate-400">
                  {FP.lineStyleHeading}
                </span>
                <select
                  aria-label={FP.edgeStyleAria}
                  value={singleEdge.lineStyle}
                  onChange={(e) =>
                    onUpdateEdge(singleEdge.zdId, {
                      lineStyle: e.target.value as FlowchartEdgeLineStyle,
                    })
                  }
                  className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                >
                  <option value="solid">{FP.lineStyles.solid}</option>
                  <option value="dotted">{FP.lineStyles.dotted}</option>
                  <option value="thick">{FP.lineStyles.thick}</option>
                  <option value="open">{FP.lineStyles.open}</option>
                  <option value="invisible">{FP.lineStyles.invisible}</option>
                </select>
              </label>

              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-medium text-slate-400">
                    {FP.sourceTipHeading}
                  </span>
                  <select
                    aria-label={FP.sourceTipAria}
                    value={singleEdge.sourceArrow}
                    onChange={(e) =>
                      onUpdateEdge(singleEdge.zdId, {
                        sourceArrow: e.target.value as FlowchartArrowhead,
                      })
                    }
                    className="rounded-md border border-slate-700 bg-slate-900 px-1.5 py-1 text-[11px] text-slate-100"
                  >
                    <option value="none">{FP.arrowheads.none}</option>
                    <option value="arrow">{FP.arrowheads.arrow}</option>
                    <option value="circle">{FP.arrowheads.circle}</option>
                    <option value="cross">{FP.arrowheads.cross}</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-medium text-slate-400">
                    {FP.targetTipHeading}
                  </span>
                  <select
                    aria-label={FP.targetTipAria}
                    value={singleEdge.targetArrow}
                    onChange={(e) =>
                      onUpdateEdge(singleEdge.zdId, {
                        targetArrow: e.target.value as FlowchartArrowhead,
                      })
                    }
                    className="rounded-md border border-slate-700 bg-slate-900 px-1.5 py-1 text-[11px] text-slate-100"
                  >
                    <option value="arrow">{FP.arrowheads.arrow}</option>
                    <option value="circle">{FP.arrowheads.circle}</option>
                    <option value="cross">{FP.arrowheads.cross}</option>
                    <option value="none">{FP.arrowheads.none}</option>
                  </select>
                </label>
              </div>

              <button
                type="button"
                onClick={() => onReverseEdge(singleEdge.zdId)}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-sky-500/60 hover:bg-slate-800"
              >
                <ArrowLeftRight className="h-3 w-3 text-sky-400" />
                <span>{FP.reverseDirection}</span>
              </button>
            </div>
          )}

          {/* Zippy Animation & Simulation Quick Actions */}
          <div className="flex flex-col gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-950/20 p-2">
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setShowAnimPicker((prev) => !prev)}
                className="inline-flex items-center justify-center gap-1 rounded-md border border-indigo-500/40 bg-indigo-950/60 px-2 py-1 text-[11px] font-medium text-indigo-200 hover:bg-indigo-900/70"
              >
                <Sparkles className="h-3 w-3" />
                <span>{FP.animationBtn}</span>
              </button>

              <button
                type="button"
                onClick={handleSimClick}
                className="inline-flex items-center justify-center gap-1 rounded-md border border-amber-500/40 bg-amber-950/50 px-2 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-900/60"
              >
                {simFlash ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    <span className="text-emerald-300">✓</span>
                  </>
                ) : (
                  <>
                    <ListPlus className="h-3 w-3" />
                    <span>{FP.simulationBtn}</span>
                  </>
                )}
              </button>
            </div>

            {showAnimPicker && (
              <div className="grid grid-cols-3 gap-1 pt-0.5">
                {animEffects.map(({ effect, label }) => (
                  <button
                    key={effect}
                    type="button"
                    onClick={() => {
                      onApplyAnimation(selectedZdIds, effect);
                      setShowAnimPicker(false);
                    }}
                    className="rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-[10px] font-medium text-slate-200 hover:border-indigo-400 hover:text-indigo-200"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Graph & Clipboard Utilities */}
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={onSelectConnected}
              title={FP.selectConnectedTitle}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-800 bg-slate-950 px-2 py-1 text-[10px] text-slate-300 hover:border-slate-600 hover:bg-slate-800"
            >
              <Network className="h-3 w-3 text-sky-400" />
              <span>{FP.selectConnected}</span>
            </button>
            <button
              type="button"
              onClick={onGrowSelection}
              title={FP.growSelectionTitle}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-800 bg-slate-950 px-2 py-1 text-[10px] text-slate-300 hover:border-slate-600 hover:bg-slate-800"
            >
              <Expand className="h-3 w-3 text-sky-400" />
              <span>{FP.growSelection}</span>
            </button>
            <button
              type="button"
              onClick={onCopy}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-800 bg-slate-950 px-2 py-1 text-[10px] text-slate-300 hover:border-slate-600 hover:bg-slate-800"
            >
              <ClipboardCopy className="h-3 w-3" />
              <span>{FP.copySelection}</span>
            </button>
            <button
              type="button"
              onClick={onDuplicate}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-800 bg-slate-950 px-2 py-1 text-[10px] text-slate-300 hover:border-slate-600 hover:bg-slate-800"
            >
              <CopyPlus className="h-3 w-3" />
              <span>{FP.duplicateSelection}</span>
            </button>
          </div>
        </div>
      )}

      {hasClipboard && (
        <button
          type="button"
          onClick={onPaste}
          className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200 hover:border-sky-500/60 hover:bg-slate-800"
        >
          <ClipboardPaste className="h-3 w-3 text-sky-400" />
          <span>{FP.pasteCopiedNodes}</span>
        </button>
      )}

      <p className="text-[10px] leading-relaxed text-slate-500">
        {FP.helpFooter}
      </p>
    </aside>
  );
}
