import { useState } from 'react';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  Files,
  LayoutGrid,
  Plus,
  Table2,
  Trash2,
} from 'lucide-react';
import { useI18n } from '@/i18n';
import {
  ER_CARDINALITY_OPTIONS,
  type ErCardinality,
  type ErEntityItem,
  type ErEntityKind,
  type ErRelationItem,
} from './erModel';

export interface ErPaletteProps {
  readonly clickToPlace: boolean;
  readonly armedKind: ErEntityKind | null;
  readonly defaultLeftCard: ErCardinality;
  readonly defaultRightCard: ErCardinality;
  readonly defaultIdentifying: boolean;
  readonly selectedEntityCount: number;
  readonly selectedEdgeCount: number;
  readonly selectedEntity: ErEntityItem | null;
  readonly selectedEdge: ErRelationItem | null;
  readonly canPaste: boolean;
  readonly onAutoArrange: () => void;
  readonly onToggleClickToPlace: (next: boolean) => void;
  readonly onAddOrArmEntity: (kind: ErEntityKind) => void;
  readonly onChangeDefaultLeftCard: (card: ErCardinality) => void;
  readonly onChangeDefaultRightCard: (card: ErCardinality) => void;
  readonly onToggleDefaultIdentifying: (next: boolean) => void;
  readonly onAddAttribute: (entityId: string) => void;
  readonly onChangeEntityKind: (entityId: string, kind: ErEntityKind) => void;
  readonly onUpdateEdgeRelation: (
    edgeZdId: string,
    patch: Partial<
      Pick<ErRelationItem, 'leftCard' | 'rightCard' | 'identifying' | 'label'>
    >,
  ) => void;
  readonly onFlipEdgeDirection: (edgeZdId: string) => void;
  readonly onSelectConnected: () => void;
  readonly onGrowSelection: () => void;
  readonly onCopy: () => void;
  readonly onPaste: () => void;
  readonly onDuplicate: () => void;
  readonly onDeleteSelection: () => void;
}

export function ErPalette({
  clickToPlace,
  armedKind,
  defaultLeftCard,
  defaultRightCard,
  defaultIdentifying,
  selectedEntityCount,
  selectedEdgeCount,
  selectedEntity,
  selectedEdge,
  canPaste,
  onAutoArrange,
  onToggleClickToPlace,
  onAddOrArmEntity,
  onChangeDefaultLeftCard,
  onChangeDefaultRightCard,
  onToggleDefaultIdentifying,
  onAddAttribute,
  onChangeEntityKind,
  onUpdateEdgeRelation,
  onFlipEdgeDirection,
  onSelectConnected,
  onGrowSelection,
  onCopy,
  onPaste,
  onDuplicate,
  onDeleteSelection,
}: ErPaletteProps) {
  const { t } = useI18n();
  const E = t.erDiagram;
  const [collapsed, setCollapsed] = useState(false);

  const totalSelected = selectedEntityCount + selectedEdgeCount;
  const hasSelection = totalSelected > 0;

  const cardLabel = (card: ErCardinality): string => {
    switch (card) {
      case 'zero-or-one':
        return E.cardinalities.zeroOrOne;
      case 'exactly-one':
        return E.cardinalities.exactlyOne;
      case 'one-or-more':
        return E.cardinalities.oneOrMore;
      case 'zero-or-more':
      default:
        return E.cardinalities.zeroOrMore;
    }
  };

  if (collapsed) {
    return (
      <div className="pointer-events-auto absolute left-3 top-3 z-20">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/95 px-2.5 py-2 text-xs font-medium text-slate-200 shadow-xl backdrop-blur hover:border-sky-500/60 hover:text-white"
          title={E.expandPalette}
        >
          <LayoutGrid className="h-3.5 w-3.5 text-sky-400" />
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label={E.paletteLabel}
      className="pointer-events-auto absolute left-3 top-3 z-20 flex max-h-[calc(100%-24px)] w-60 flex-col gap-3 overflow-y-auto rounded-xl border border-slate-700/80 bg-slate-900/95 p-3 text-xs text-slate-200 shadow-2xl backdrop-blur"
    >
      {/* Auto-arrange + Collapse */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onAutoArrange}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-white shadow transition hover:bg-sky-400"
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          <span>{E.autoArrange}</span>
        </button>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-950/60 text-slate-400 transition hover:border-slate-500 hover:text-white"
          title={E.collapsePalette}
          aria-label={E.collapsePalette}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      {/* ADD Section: + Entity and + Table */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          {E.addSection}
        </div>
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => onAddOrArmEntity('entity')}
            className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
              armedKind === 'entity'
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : 'border-slate-700/80 bg-slate-950/70 text-slate-100 hover:border-indigo-400/70 hover:bg-slate-800/80'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{E.addEntity}</span>
          </button>
          <button
            type="button"
            onClick={() => onAddOrArmEntity('table')}
            className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
              armedKind === 'table'
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : 'border-slate-700/80 bg-slate-950/70 text-slate-100 hover:border-indigo-400/70 hover:bg-slate-800/80'
            }`}
          >
            <Table2 className="h-3.5 w-3.5 text-amber-300" />
            <span>{E.addTable}</span>
          </button>
        </div>

        <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-[11px] text-slate-300 select-none">
          <input
            type="checkbox"
            checked={clickToPlace}
            onChange={(e) => onToggleClickToPlace(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950 text-sky-500 accent-sky-500"
          />
          <span>{E.clickToPlace}</span>
        </label>
      </div>

      {/* NEW RELATIONSHIP (Left / Right cardinality + Identifying solid) */}
      <div className="space-y-1.5 border-t border-slate-800 pt-2.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          {E.newRelationship}
        </div>

        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="zd-er-default-left"
            className="w-11 shrink-0 text-[11px] text-slate-400"
          >
            {E.leftLabel}
          </label>
          <select
            id="zd-er-default-left"
            value={defaultLeftCard}
            onChange={(e) =>
              onChangeDefaultLeftCard(e.target.value as ErCardinality)
            }
            className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
          >
            {ER_CARDINALITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {cardLabel(opt.value)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="zd-er-default-right"
            className="w-11 shrink-0 text-[11px] text-slate-400"
          >
            {E.rightLabel}
          </label>
          <select
            id="zd-er-default-right"
            value={defaultRightCard}
            onChange={(e) =>
              onChangeDefaultRightCard(e.target.value as ErCardinality)
            }
            className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
          >
            {ER_CARDINALITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {cardLabel(opt.value)}
              </option>
            ))}
          </select>
        </div>

        <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-[11px] text-slate-300 select-none">
          <input
            type="checkbox"
            checked={defaultIdentifying}
            onChange={(e) => onToggleDefaultIdentifying(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950 text-sky-500 accent-sky-500"
          />
          <span>{E.identifyingSolid}</span>
        </label>
      </div>

      {/* SELECTION Inspector */}
      <div className="space-y-2 border-t border-slate-800 pt-2.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          {E.selectionHeading} ({totalSelected})
        </div>

        {/* Single Entity / Table Inspector */}
        {selectedEntity &&
        selectedEntityCount === 1 &&
        selectedEdgeCount === 0 ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => onAddAttribute(selectedEntity.id)}
              className="flex w-full items-center justify-center gap-1 rounded-md border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs font-medium text-slate-100 transition hover:border-sky-400 hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5 text-sky-400" />
              <span>
                {selectedEntity.kind === 'table' ? E.addRow : E.addAttribute}
              </span>
            </button>

            <div className="space-y-1">
              <label
                htmlFor="zd-er-entity-kind"
                className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400"
              >
                {E.entityStyleLabel}
              </label>
              <select
                id="zd-er-entity-kind"
                value={selectedEntity.kind}
                onChange={(e) =>
                  onChangeEntityKind(
                    selectedEntity.id,
                    e.target.value as ErEntityKind,
                  )
                }
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
              >
                <option value="entity">{E.kindEntity}</option>
                <option value="table">{E.kindTable}</option>
              </select>
            </div>
          </div>
        ) : null}

        {/* Single Relationship Edge Inspector */}
        {selectedEdge &&
        selectedEdgeCount === 1 &&
        selectedEntityCount === 0 ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="zd-er-edge-left"
                className="w-11 shrink-0 text-[11px] text-slate-400"
              >
                {E.leftLabel}
              </label>
              <select
                id="zd-er-edge-left"
                value={selectedEdge.leftCard}
                onChange={(e) =>
                  onUpdateEdgeRelation(selectedEdge.zdId, {
                    leftCard: e.target.value as ErCardinality,
                  })
                }
                className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
              >
                {ER_CARDINALITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {cardLabel(opt.value)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="zd-er-edge-right"
                className="w-11 shrink-0 text-[11px] text-slate-400"
              >
                {E.rightLabel}
              </label>
              <select
                id="zd-er-edge-right"
                value={selectedEdge.rightCard}
                onChange={(e) =>
                  onUpdateEdgeRelation(selectedEdge.zdId, {
                    rightCard: e.target.value as ErCardinality,
                  })
                }
                className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
              >
                {ER_CARDINALITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {cardLabel(opt.value)}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-300 select-none">
              <input
                type="checkbox"
                checked={selectedEdge.identifying}
                onChange={(e) =>
                  onUpdateEdgeRelation(selectedEdge.zdId, {
                    identifying: e.target.checked,
                  })
                }
                className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950 text-sky-500 accent-sky-500"
              />
              <span>{E.identifyingSolid}</span>
            </label>

            <div className="space-y-1">
              <label
                htmlFor="zd-er-edge-label"
                className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400"
              >
                {E.edgeLabelHeading}
              </label>
              <input
                id="zd-er-edge-label"
                type="text"
                value={selectedEdge.label}
                onChange={(e) =>
                  onUpdateEdgeRelation(selectedEdge.zdId, {
                    label: e.target.value,
                  })
                }
                placeholder={E.edgeLabelPlaceholder}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
              />
            </div>

            <button
              type="button"
              onClick={() => onFlipEdgeDirection(selectedEdge.zdId)}
              className="flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs text-slate-200 transition hover:border-sky-400 hover:text-white"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>{E.flipDirection}</span>
            </button>
          </div>
        ) : null}

        {/* Selection Utilities */}
        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            type="button"
            disabled={selectedEntityCount === 0}
            onClick={onSelectConnected}
            className="rounded-md border border-slate-700/80 bg-slate-950/60 px-2 py-1 text-[11px] text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            {E.selectConnected}
          </button>
          <button
            type="button"
            disabled={selectedEntityCount === 0}
            onClick={onGrowSelection}
            className="rounded-md border border-slate-700/80 bg-slate-950/60 px-2 py-1 text-[11px] text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            {E.growSelection}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            disabled={selectedEntityCount === 0}
            onClick={onCopy}
            className="flex items-center justify-center gap-1 rounded-md border border-slate-700/80 bg-slate-950/60 px-1.5 py-1 text-[11px] text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Copy className="h-3 w-3" />
            <span>{E.copy}</span>
          </button>
          <button
            type="button"
            disabled={!canPaste}
            onClick={onPaste}
            className="rounded-md border border-slate-700/80 bg-slate-950/60 px-1.5 py-1 text-[11px] text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            {E.paste}
          </button>
          <button
            type="button"
            disabled={selectedEntityCount === 0}
            onClick={onDuplicate}
            className="flex items-center justify-center gap-1 rounded-md border border-slate-700/80 bg-slate-950/60 px-1.5 py-1 text-[11px] text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Files className="h-3 w-3" />
            <span>{E.duplicate}</span>
          </button>
        </div>

        <button
          type="button"
          disabled={!hasSelection}
          onClick={onDeleteSelection}
          className="flex w-full items-center justify-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-950/30 px-2 py-1.5 text-xs font-medium text-rose-300 transition hover:border-rose-400/60 hover:bg-rose-900/40 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{E.deleteSelection}</span>
        </button>
      </div>

      {/* Footer Hint */}
      <p className="border-t border-slate-800 pt-2 text-[10px] leading-relaxed text-slate-500">
        {E.footerHint}
      </p>
    </aside>
  );
}
