import { useState } from 'react';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleDot,
  Copy,
  Diamond,
  Files,
  Layers,
  LayoutGrid,
  Square,
  Trash2,
} from 'lucide-react';
import { useI18n } from '@/i18n';
import type {
  StateNodeItem,
  StateNodeKind,
  StateTransitionItem,
} from './stateModel';

export interface StatePaletteProps {
  readonly clickToPlace: boolean;
  readonly armedKind: StateNodeKind | null;
  readonly compoundOptions: readonly StateNodeItem[];
  readonly selectedStateCount: number;
  readonly selectedEdgeCount: number;
  readonly selectedState: StateNodeItem | null;
  readonly selectedEdge: StateTransitionItem | null;
  readonly canPaste: boolean;
  readonly onAutoArrange: () => void;
  readonly onToggleClickToPlace: (next: boolean) => void;
  readonly onAddOrArmState: (kind: StateNodeKind) => void;
  readonly onChangeStateDescription: (stateId: string, desc: string) => void;
  readonly onChangeStateParent: (
    stateId: string,
    parentCompoundId: string | undefined,
  ) => void;
  readonly onUpdateTransitionParts: (
    edgeZdId: string,
    patch: Partial<Pick<StateTransitionItem, 'event' | 'guard' | 'action'>>,
  ) => void;
  readonly onFlipEdgeDirection: (edgeZdId: string) => void;
  readonly onSelectConnected: () => void;
  readonly onGrowSelection: () => void;
  readonly onCopy: () => void;
  readonly onPaste: () => void;
  readonly onDuplicate: () => void;
  readonly onDeleteSelection: () => void;
}

export function StatePalette({
  clickToPlace,
  armedKind,
  compoundOptions,
  selectedStateCount,
  selectedEdgeCount,
  selectedState,
  selectedEdge,
  canPaste,
  onAutoArrange,
  onToggleClickToPlace,
  onAddOrArmState,
  onChangeStateDescription,
  onChangeStateParent,
  onUpdateTransitionParts,
  onFlipEdgeDirection,
  onSelectConnected,
  onGrowSelection,
  onCopy,
  onPaste,
  onDuplicate,
  onDeleteSelection,
}: StatePaletteProps) {
  const { t } = useI18n();
  const S = t.stateDiagram;
  const [collapsed, setCollapsed] = useState(false);

  const totalSelected = selectedStateCount + selectedEdgeCount;
  const hasSelection = totalSelected > 0;

  if (collapsed) {
    return (
      <div className="pointer-events-auto absolute left-3 top-3 z-20">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/95 px-2.5 py-2 text-xs font-medium text-slate-200 shadow-xl backdrop-blur hover:border-sky-500/60 hover:text-white"
          title={S.expandPalette}
        >
          <LayoutGrid className="h-3.5 w-3.5 text-violet-400" />
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label={S.paletteLabel}
      className="pointer-events-auto absolute left-3 top-3 z-20 flex max-h-[calc(100%-24px)] w-60 flex-col gap-3 overflow-y-auto rounded-xl border border-slate-700/80 bg-slate-900/95 p-3 text-xs text-slate-200 shadow-2xl backdrop-blur"
    >
      {/* Top Row: Auto-arrange + Collapse */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onAutoArrange}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white shadow transition hover:bg-violet-500"
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          <span>{S.autoArrange}</span>
        </button>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-950/60 text-slate-400 transition hover:border-slate-500 hover:text-white"
          title={S.collapsePalette}
          aria-label={S.collapsePalette}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      {/* ADD Section */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          {S.addSection}
        </div>
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => onAddOrArmState('state')}
            className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
              armedKind === 'state'
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : 'border-slate-700/80 bg-slate-950/70 text-slate-100 hover:border-violet-400/70 hover:bg-slate-800/80'
            }`}
          >
            <Square className="h-3.5 w-3.5 text-violet-400" />
            <span>{S.addState}</span>
          </button>

          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => onAddOrArmState('initial')}
              className={`flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium transition ${
                armedKind === 'initial'
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : 'border-slate-700/80 bg-slate-950/70 text-slate-100 hover:border-violet-400/70 hover:bg-slate-800/80'
              }`}
            >
              <Circle className="h-3 w-3 fill-current" />
              <span>{S.addInitial}</span>
            </button>
            <button
              type="button"
              onClick={() => onAddOrArmState('final')}
              className={`flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium transition ${
                armedKind === 'final'
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : 'border-slate-700/80 bg-slate-950/70 text-slate-100 hover:border-violet-400/70 hover:bg-slate-800/80'
              }`}
            >
              <CircleDot className="h-3 w-3" />
              <span>{S.addFinal}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onAddOrArmState('choice')}
            className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
              armedKind === 'choice'
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : 'border-slate-700/80 bg-slate-950/70 text-slate-100 hover:border-amber-400/70 hover:bg-slate-800/80'
            }`}
          >
            <Diamond className="h-3.5 w-3.5 text-amber-400" />
            <span>{S.addChoice}</span>
          </button>

          <button
            type="button"
            onClick={() => onAddOrArmState('compound')}
            className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
              armedKind === 'compound'
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : 'border-violet-500/40 bg-violet-950/40 text-violet-200 hover:border-violet-400 hover:bg-violet-900/40'
            }`}
          >
            <Layers className="h-3.5 w-3.5 text-violet-300" />
            <span>{S.addCompound}</span>
          </button>
        </div>

        <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-[11px] text-slate-300 select-none">
          <input
            type="checkbox"
            checked={clickToPlace}
            onChange={(e) => onToggleClickToPlace(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950 accent-violet-500"
          />
          <span>{S.clickToPlace}</span>
        </label>
      </div>

      {/* SELECTION Inspector */}
      <div className="space-y-2 border-t border-slate-800 pt-2.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          {S.selectionHeading} ({totalSelected})
        </div>

        {/* Single State Inspector */}
        {selectedState && selectedStateCount === 1 && selectedEdgeCount === 0 ? (
          <div className="space-y-2">
            {selectedState.kind === 'state' ? (
              <div className="space-y-1">
                <label
                  htmlFor="zd-state-desc"
                  className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400"
                >
                  {S.descriptionLabel}
                </label>
                <textarea
                  id="zd-state-desc"
                  rows={3}
                  value={selectedState.description ?? ''}
                  onChange={(e) =>
                    onChangeStateDescription(selectedState.id, e.target.value)
                  }
                  placeholder={S.descriptionPlaceholder}
                  className="w-full resize-none rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-[11px] text-slate-100 outline-none focus:border-violet-400"
                />
              </div>
            ) : null}

            {compoundOptions.filter((c) => c.id !== selectedState.id).length >
            0 ? (
              <div className="space-y-1">
                <label
                  htmlFor="zd-state-parent"
                  className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400"
                >
                  {S.parentCompoundLabel}
                </label>
                <select
                  id="zd-state-parent"
                  value={selectedState.parentCompoundId ?? ''}
                  onChange={(e) =>
                    onChangeStateParent(
                      selectedState.id,
                      e.target.value || undefined,
                    )
                  }
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-violet-400"
                >
                  <option value="">{S.topLevelOption}</option>
                  {compoundOptions
                    .filter((c) => c.id !== selectedState.id)
                    .map((comp) => (
                      <option key={comp.id} value={comp.id}>
                        {comp.label}
                      </option>
                    ))}
                </select>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Single Transition Inspector (Event / Guard / Action) */}
        {selectedEdge && selectedEdgeCount === 1 && selectedStateCount === 0 ? (
          <div className="space-y-2">
            <div className="space-y-1">
              <label
                htmlFor="zd-state-edge-event"
                className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400"
              >
                {S.eventLabel}
              </label>
              <input
                id="zd-state-edge-event"
                type="text"
                value={selectedEdge.event}
                onChange={(e) =>
                  onUpdateTransitionParts(selectedEdge.zdId, {
                    event: e.target.value,
                  })
                }
                placeholder={S.eventPlaceholder}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-slate-100 outline-none focus:border-violet-400"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="zd-state-edge-guard"
                className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400"
              >
                {S.guardLabel}
              </label>
              <input
                id="zd-state-edge-guard"
                type="text"
                value={selectedEdge.guard}
                onChange={(e) =>
                  onUpdateTransitionParts(selectedEdge.zdId, {
                    guard: e.target.value,
                  })
                }
                placeholder={S.guardPlaceholder}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-amber-200 outline-none focus:border-violet-400"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="zd-state-edge-action"
                className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400"
              >
                {S.actionLabel}
              </label>
              <input
                id="zd-state-edge-action"
                type="text"
                value={selectedEdge.action}
                onChange={(e) =>
                  onUpdateTransitionParts(selectedEdge.zdId, {
                    action: e.target.value,
                  })
                }
                placeholder={S.actionPlaceholder}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-sky-200 outline-none focus:border-violet-400"
              />
            </div>

            <button
              type="button"
              onClick={() => onFlipEdgeDirection(selectedEdge.zdId)}
              className="flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs text-slate-200 transition hover:border-sky-400 hover:text-white"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>{S.flipDirection}</span>
            </button>
          </div>
        ) : null}

        {/* Utility Buttons */}
        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            type="button"
            disabled={selectedStateCount === 0}
            onClick={onSelectConnected}
            className="rounded-md border border-slate-700/80 bg-slate-950/60 px-2 py-1 text-[11px] text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            {S.selectConnected}
          </button>
          <button
            type="button"
            disabled={selectedStateCount === 0}
            onClick={onGrowSelection}
            className="rounded-md border border-slate-700/80 bg-slate-950/60 px-2 py-1 text-[11px] text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            {S.growSelection}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            disabled={selectedStateCount === 0}
            onClick={onCopy}
            className="flex items-center justify-center gap-1 rounded-md border border-slate-700/80 bg-slate-950/60 px-1.5 py-1 text-[11px] text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Copy className="h-3 w-3" />
            <span>{S.copy}</span>
          </button>
          <button
            type="button"
            disabled={!canPaste}
            onClick={onPaste}
            className="rounded-md border border-slate-700/80 bg-slate-950/60 px-1.5 py-1 text-[11px] text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            {S.paste}
          </button>
          <button
            type="button"
            disabled={selectedStateCount === 0}
            onClick={onDuplicate}
            className="flex items-center justify-center gap-1 rounded-md border border-slate-700/80 bg-slate-950/60 px-1.5 py-1 text-[11px] text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Files className="h-3 w-3" />
            <span>{S.duplicate}</span>
          </button>
        </div>

        <button
          type="button"
          disabled={!hasSelection}
          onClick={onDeleteSelection}
          className="flex w-full items-center justify-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-950/30 px-2 py-1.5 text-xs font-medium text-rose-300 transition hover:border-rose-400/60 hover:bg-rose-900/40 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{S.deleteSelection}</span>
        </button>
      </div>

      {/* Footer Hint */}
      <p className="border-t border-slate-800 pt-2 text-[10px] leading-relaxed text-slate-500">
        {S.footerHint}
      </p>
    </aside>
  );
}
