import { useState } from 'react';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  Files,
  LayoutGrid,
  Plus,
  Trash2,
} from 'lucide-react';
import { useI18n } from '@/i18n';
import {
  CLASS_RELATION_OPTIONS,
  type ClassNodeItem,
  type ClassNodeKind,
  type ClassNodeStyle,
  type ClassRelationItem,
  type ClassRelationKind,
} from './classModel';

export interface ClassPaletteProps {
  readonly clickToPlace: boolean;
  readonly armedKind: ClassNodeKind | null;
  readonly defaultRelationKind: ClassRelationKind;
  readonly selectedClassCount: number;
  readonly selectedEdgeCount: number;
  readonly selectedClass: ClassNodeItem | null;
  readonly selectedEdge: ClassRelationItem | null;
  readonly canPaste: boolean;
  readonly onAutoArrange: () => void;
  readonly onToggleClickToPlace: (next: boolean) => void;
  readonly onAddOrArmClass: (kind: ClassNodeKind) => void;
  readonly onChangeDefaultRelationKind: (kind: ClassRelationKind) => void;
  readonly onAddAttribute: (classId: string) => void;
  readonly onAddMethod: (classId: string) => void;
  readonly onChangeClassKind: (classId: string, kind: ClassNodeKind) => void;
  readonly onUpdateClassStyle: (
    classId: string,
    patch: Partial<ClassNodeStyle>,
  ) => void;
  readonly onClearClassStyleField: (
    classId: string,
    field: keyof ClassNodeStyle,
  ) => void;
  readonly onChangeEdgeRelationKind: (
    edgeZdId: string,
    kind: ClassRelationKind,
  ) => void;
  readonly onFlipEdgeDirection: (edgeZdId: string) => void;
  readonly onRenameEdge: (edgeZdId: string, nextLabel: string) => void;
  readonly onSelectConnected: () => void;
  readonly onGrowSelection: () => void;
  readonly onCopy: () => void;
  readonly onPaste: () => void;
  readonly onDuplicate: () => void;
  readonly onDeleteSelection: () => void;
}

export function ClassPalette({
  clickToPlace,
  armedKind,
  defaultRelationKind,
  selectedClassCount,
  selectedEdgeCount,
  selectedClass,
  selectedEdge,
  canPaste,
  onAutoArrange,
  onToggleClickToPlace,
  onAddOrArmClass,
  onChangeDefaultRelationKind,
  onAddAttribute,
  onAddMethod,
  onChangeClassKind,
  onUpdateClassStyle,
  onClearClassStyleField,
  onChangeEdgeRelationKind,
  onFlipEdgeDirection,
  onRenameEdge,
  onSelectConnected,
  onGrowSelection,
  onCopy,
  onPaste,
  onDuplicate,
  onDeleteSelection,
}: ClassPaletteProps) {
  const { t } = useI18n();
  const C = t.classDiagram;
  const [collapsed, setCollapsed] = useState(false);

  const totalSelected = selectedClassCount + selectedEdgeCount;
  const hasSelection = totalSelected > 0;

  const relationLabel = (kind: ClassRelationKind): string => {
    switch (kind) {
      case 'inheritance':
        return C.relations.inheritance;
      case 'composition':
        return C.relations.composition;
      case 'aggregation':
        return C.relations.aggregation;
      case 'dependency':
        return C.relations.dependency;
      case 'relationship':
        return C.relations.relationship;
      case 'association':
      default:
        return C.relations.association;
    }
  };

  if (collapsed) {
    return (
      <div className="pointer-events-auto absolute left-3 top-3 z-20">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/95 px-2.5 py-2 text-xs font-medium text-slate-200 shadow-xl backdrop-blur hover:border-sky-500/60 hover:text-white"
          title={C.expandPalette}
        >
          <LayoutGrid className="h-3.5 w-3.5 text-sky-400" />
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label={C.paletteLabel}
      className="pointer-events-auto absolute left-3 top-3 z-20 flex max-h-[calc(100%-24px)] w-60 flex-col gap-3 overflow-y-auto rounded-xl border border-slate-700/80 bg-slate-900/95 p-3 text-xs text-slate-200 shadow-2xl backdrop-blur"
    >
      {/* Top Row: Auto-arrange + Collapse */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onAutoArrange}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-white shadow transition hover:bg-sky-400"
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          <span>{C.autoArrange}</span>
        </button>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-950/60 text-slate-400 transition hover:border-slate-500 hover:text-white"
          title={C.collapsePalette}
          aria-label={C.collapsePalette}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      {/* ADD Section: Class, Abstract Class, Interface */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          {C.addSection}
        </div>
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => onAddOrArmClass('class')}
            className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-bold transition ${
              armedKind === 'class'
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : 'border-slate-700/80 bg-slate-950/70 text-slate-100 hover:border-indigo-400/70 hover:bg-slate-800/80'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{C.addClass}</span>
          </button>
          <button
            type="button"
            onClick={() => onAddOrArmClass('abstract')}
            className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-bold italic transition ${
              armedKind === 'abstract'
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : 'border-slate-700/80 bg-slate-950/70 text-slate-100 hover:border-indigo-400/70 hover:bg-slate-800/80'
            }`}
          >
            <Plus className="h-3.5 w-3.5 not-italic" />
            <span>{C.addAbstractClass}</span>
          </button>
          <button
            type="button"
            onClick={() => onAddOrArmClass('interface')}
            className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-normal transition ${
              armedKind === 'interface'
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : 'border-slate-700/80 bg-slate-950/70 text-slate-100 hover:border-indigo-400/70 hover:bg-slate-800/80'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{C.addInterface}</span>
          </button>
        </div>

        <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-[11px] text-slate-300 select-none">
          <input
            type="checkbox"
            checked={clickToPlace}
            onChange={(e) => onToggleClickToPlace(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950 text-sky-500 accent-sky-500"
          />
          <span>{C.clickToPlace}</span>
        </label>
      </div>

      {/* NEW RELATIONSHIP Selector */}
      <div className="space-y-1">
        <label
          htmlFor="zd-class-new-relation"
          className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400"
        >
          {C.newRelationship}
        </label>
        <select
          id="zd-class-new-relation"
          value={defaultRelationKind}
          onChange={(e) =>
            onChangeDefaultRelationKind(e.target.value as ClassRelationKind)
          }
          className="w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-500"
        >
          {CLASS_RELATION_OPTIONS.map((opt) => (
            <option key={opt.kind} value={opt.kind}>
              {relationLabel(opt.kind)}
            </option>
          ))}
        </select>
      </div>

      {/* SELECTION Inspector */}
      <div className="space-y-2 border-t border-slate-800 pt-2.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          {C.selectionHeading} ({totalSelected})
        </div>

        {/* Single Class / Abstract / Interface Inspector */}
        {selectedClass && selectedClassCount === 1 && selectedEdgeCount === 0 ? (
          <div className="space-y-2">
            {/* [+ Attribute] (Class & Abstract only) and [+ Method] (All) */}
            <div className="flex flex-col gap-1">
              {selectedClass.kind !== 'interface' ? (
                <button
                  type="button"
                  onClick={() => onAddAttribute(selectedClass.id)}
                  className="flex items-center justify-center gap-1 rounded-md border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs font-medium text-slate-100 transition hover:border-sky-400 hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5 text-sky-400" />
                  <span>{C.addAttribute}</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => onAddMethod(selectedClass.id)}
                className="flex items-center justify-center gap-1 rounded-md border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs font-medium text-slate-100 transition hover:border-sky-400 hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5 text-sky-400" />
                <span>{C.addMethod}</span>
              </button>
            </div>

            {/* Kind Switcher */}
            <div className="space-y-1">
              <label
                htmlFor="zd-class-kind-select"
                className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400"
              >
                {C.classKindLabel}
              </label>
              <select
                id="zd-class-kind-select"
                value={selectedClass.kind}
                onChange={(e) =>
                  onChangeClassKind(
                    selectedClass.id,
                    e.target.value as ClassNodeKind,
                  )
                }
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
              >
                <option value="class">{C.kindClass}</option>
                <option value="abstract">{C.kindAbstract}</option>
                <option value="interface">{C.kindInterface}</option>
              </select>
            </div>

            {/* Color Controls */}
            <div className="space-y-1.5 pt-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {C.colorSection}
              </div>
              {(
                [
                  { key: 'fill', label: C.colorFill, fallback: '#1e243d' },
                  { key: 'stroke', label: C.colorBorder, fallback: '#6366f1' },
                  { key: 'color', label: C.colorText, fallback: '#f1f5f9' },
                ] as const
              ).map(({ key, label, fallback }) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="text-[11px] text-slate-300">{label}</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={selectedClass.style?.[key] ?? fallback}
                      onChange={(e) =>
                        onUpdateClassStyle(selectedClass.id, {
                          [key]: e.target.value,
                        })
                      }
                      className="h-5 w-8 cursor-pointer rounded border border-slate-700 bg-transparent p-0"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onClearClassStyleField(selectedClass.id, key)
                      }
                      className="rounded border border-slate-700/80 px-1.5 py-0.5 text-[10px] text-slate-400 hover:border-slate-500 hover:text-white"
                    >
                      {C.clearColor}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Single Relationship Edge Inspector */}
        {selectedEdge && selectedEdgeCount === 1 && selectedClassCount === 0 ? (
          <div className="space-y-2">
            <div className="space-y-1">
              <label
                htmlFor="zd-class-edge-kind"
                className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400"
              >
                {C.relationshipTypeLabel}
              </label>
              <select
                id="zd-class-edge-kind"
                value={selectedEdge.relationKind}
                onChange={(e) =>
                  onChangeEdgeRelationKind(
                    selectedEdge.zdId,
                    e.target.value as ClassRelationKind,
                  )
                }
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
              >
                {CLASS_RELATION_OPTIONS.map((opt) => (
                  <option key={opt.kind} value={opt.kind}>
                    {relationLabel(opt.kind)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="zd-class-edge-label"
                className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400"
              >
                {C.edgeLabelHeading}
              </label>
              <input
                id="zd-class-edge-label"
                type="text"
                value={selectedEdge.label}
                onChange={(e) =>
                  onRenameEdge(selectedEdge.zdId, e.target.value)
                }
                placeholder={C.edgeLabelPlaceholder}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
              />
            </div>

            <button
              type="button"
              onClick={() => onFlipEdgeDirection(selectedEdge.zdId)}
              className="flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs text-slate-200 transition hover:border-sky-400 hover:text-white"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>{C.flipDirection}</span>
            </button>
          </div>
        ) : null}

        {/* Selection Utility Buttons */}
        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            type="button"
            disabled={selectedClassCount === 0}
            onClick={onSelectConnected}
            className="rounded-md border border-slate-700/80 bg-slate-950/60 px-2 py-1 text-[11px] text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            {C.selectConnected}
          </button>
          <button
            type="button"
            disabled={selectedClassCount === 0}
            onClick={onGrowSelection}
            className="rounded-md border border-slate-700/80 bg-slate-950/60 px-2 py-1 text-[11px] text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            {C.growSelection}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            disabled={selectedClassCount === 0}
            onClick={onCopy}
            className="flex items-center justify-center gap-1 rounded-md border border-slate-700/80 bg-slate-950/60 px-1.5 py-1 text-[11px] text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Copy className="h-3 w-3" />
            <span>{C.copy}</span>
          </button>
          <button
            type="button"
            disabled={!canPaste}
            onClick={onPaste}
            className="rounded-md border border-slate-700/80 bg-slate-950/60 px-1.5 py-1 text-[11px] text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            {C.paste}
          </button>
          <button
            type="button"
            disabled={selectedClassCount === 0}
            onClick={onDuplicate}
            className="flex items-center justify-center gap-1 rounded-md border border-slate-700/80 bg-slate-950/60 px-1.5 py-1 text-[11px] text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Files className="h-3 w-3" />
            <span>{C.duplicate}</span>
          </button>
        </div>

        <button
          type="button"
          disabled={!hasSelection}
          onClick={onDeleteSelection}
          className="flex w-full items-center justify-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-950/30 px-2 py-1.5 text-xs font-medium text-rose-300 transition hover:border-rose-400/60 hover:bg-rose-900/40 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{C.deleteSelection}</span>
        </button>
      </div>

      {/* Footer Hint */}
      <p className="border-t border-slate-800 pt-2 text-[10px] leading-relaxed text-slate-500">
        {C.footerHint}
      </p>
    </aside>
  );
}
