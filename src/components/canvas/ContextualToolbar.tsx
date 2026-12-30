import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type WheelEvent,
} from 'react';
import {
  Check,
  ListPlus,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import { useI18n } from '@/i18n';
import type { DiagramElement } from '@/core/contracts';
import type { AnimationEffect } from '@/core/schema';

export interface ElementAnchorRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface ContextualToolbarProps {
  readonly element: DiagramElement;
  readonly anchorRect: ElementAnchorRect | null;
  readonly viewportSize: { readonly width: number; readonly height: number };
  readonly store?: BoundDiagramStore;
}

type ActivePanel = 'none' | 'add-node' | 'edit-label' | 'animation';

const TOOLBAR_MARGIN_PX = 12;
const TOOLBAR_GAP_PX = 10;

function stopEvent(
  event: MouseEvent | PointerEvent | WheelEvent,
): void {
  event.stopPropagation();
}

/**
 * Miro/ArkDraw-style floating contextual toolbar anchored near the selected SVG element.
 * Every mutation dispatches with `source: 'canvas'` (`R-02`).
 */
export function ContextualToolbar({
  element,
  anchorRect,
  viewportSize,
  store,
}: ContextualToolbarProps) {
  const activeStore = store ?? useDiagramStore;

  const applyCanvasMutation = activeStore((s) => s.applyCanvasMutation);
  const upsertAnimationRule = activeStore((s) => s.upsertAnimationRule);
  const removeAnimationRule = activeStore((s) => s.removeAnimationRule);
  const addSimulationStep = activeStore((s) => s.addSimulationStep);
  const setSelectedElementId = activeStore((s) => s.setSelectedElementId);
  const animationRules = activeStore((s) => s.animation.rules);

  const ruleId = `rule:${element.zdId}`;
  const existingRule = animationRules.find(
    (rule) => rule.id === ruleId || rule.targetId === element.zdId,
  );

  const { t } = useI18n();
  const CT = t.canvasToolbar;
  const [activePanel, setActivePanel] = useState<ActivePanel>('none');
  const [newNodeLabel, setNewNodeLabel] = useState(CT.defaultNewNodeLabel);
  const [editLabel, setEditLabel] = useState(element.label);
  const [actionError, setActionError] = useState<string | null>(null);
  const [simAdded, setSimAdded] = useState(false);
  const animEffects: ReadonlyArray<{
    readonly effect: AnimationEffect;
    readonly label: string;
  }> = [
    { effect: 'flow', label: t.simulationPanel.effects.flow },
    { effect: 'pulse', label: t.simulationPanel.effects.pulse },
    { effect: 'glow', label: t.simulationPanel.effects.glow },
    { effect: 'fade', label: t.simulationPanel.effects.fade },
    { effect: 'highlight', label: t.simulationPanel.effects.highlight },
    { effect: 'dash', label: t.simulationPanel.effects.dash },
  ];

  const toolbarRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const simTimerRef = useRef<number | null>(null);
  const [toolbarSize, setToolbarSize] = useState({ width: 380, height: 46 });

  useLayoutEffect(() => {
    const el = toolbarRef.current;
    if (!el) {
      return;
    }
    const updateSize = (): void => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setToolbarSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();

    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [activePanel, actionError, simAdded, existingRule]);

  useEffect(() => {
    if (activePanel === 'add-node' || activePanel === 'edit-label') {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [activePanel]);

  useEffect(() => {
    return () => {
      if (simTimerRef.current !== null) {
        window.clearTimeout(simTimerRef.current);
      }
    };
  }, []);

  const computePosition = (): { left: number; top: number } => {
    const vpWidth = Math.max(viewportSize.width, 320);
    const vpHeight = Math.max(viewportSize.height, 240);
    const maxLeft = Math.max(TOOLBAR_MARGIN_PX, vpWidth - toolbarSize.width - TOOLBAR_MARGIN_PX);
    const maxTop = Math.max(TOOLBAR_MARGIN_PX, vpHeight - toolbarSize.height - TOOLBAR_MARGIN_PX);

    if (!anchorRect) {
      return {
        left: Math.min(maxLeft, Math.max(TOOLBAR_MARGIN_PX, (vpWidth - toolbarSize.width) / 2)),
        top: TOOLBAR_MARGIN_PX + 4,
      };
    }

    const centeredLeft = anchorRect.left + anchorRect.width / 2 - toolbarSize.width / 2;
    const aboveTop = anchorRect.top - toolbarSize.height - TOOLBAR_GAP_PX;
    const belowTop = anchorRect.top + anchorRect.height + TOOLBAR_GAP_PX;
    const preferredTop = aboveTop >= TOOLBAR_MARGIN_PX ? aboveTop : belowTop;

    return {
      left: Math.round(Math.min(maxLeft, Math.max(TOOLBAR_MARGIN_PX, centeredLeft))),
      top: Math.round(Math.min(maxTop, Math.max(TOOLBAR_MARGIN_PX, preferredTop))),
    };
  };

  const pos = computePosition();

  const togglePanel = (panel: ActivePanel): void => {
    setActionError(null);
    if (activePanel === panel) {
      setActivePanel('none');
      return;
    }
    if (panel === 'add-node') {
      setNewNodeLabel(CT.defaultNewNodeLabel);
    } else if (panel === 'edit-label') {
      setEditLabel(element.label);
    }
    setActivePanel(panel);
  };

  const handleAddNodeSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const label = newNodeLabel.trim() || CT.defaultNewNodeLabel;
    const result = applyCanvasMutation(
      {
        type: 'add-connected-node',
        fromZdId: element.zdId,
        label,
      },
      'canvas',
    );
    if (!result.ok) {
      setActionError(result.error.message);
      return;
    }
    setActionError(null);
    setActivePanel('none');
  };

  const handleEditLabelSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const label = editLabel.trim();
    if (!label) {
      setActionError(CT.emptyLabelError);
      return;
    }
    const result = applyCanvasMutation(
      {
        type: 'update-label',
        zdId: element.zdId,
        label,
      },
      'canvas',
    );
    if (!result.ok) {
      setActionError(result.error.message);
      return;
    }
    setActionError(null);
    setActivePanel('none');
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setActionError(null);
      setActivePanel('none');
    }
  };

  const handleSelectAnimation = (effect: AnimationEffect): void => {
    upsertAnimationRule(
      {
        id: ruleId,
        targetId: element.zdId,
        effect,
        durationMs: 1500,
        delayMs: 0,
        iterationCount: 'infinite',
        enabled: true,
      },
      'canvas',
    );
    setActionError(null);
    setActivePanel('none');
  };

  const handleRemoveAnimation = (): void => {
    if (existingRule) {
      removeAnimationRule(existingRule.id, 'canvas');
    }
    setActionError(null);
    setActivePanel('none');
  };

  const handleAddSimulationStep = (): void => {
    addSimulationStep(
      {
        targetId: element.zdId,
        effect: 'highlight',
        durationMs: 1200,
        caption: element.label,
      },
      'canvas',
    );
    setActionError(null);
    setSimAdded(true);
    if (simTimerRef.current !== null) {
      window.clearTimeout(simTimerRef.current);
    }
    simTimerRef.current = window.setTimeout(() => {
      setSimAdded(false);
      simTimerRef.current = null;
    }, 1600);
  };

  const handleDelete = (): void => {
    const result = applyCanvasMutation(
      {
        type: 'delete-element',
        zdId: element.zdId,
      },
      'canvas',
    );
    if (!result.ok) {
      setActionError(result.error.message);
      return;
    }
    setActionError(null);
    setSelectedElementId(null);
  };

  return (
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label={CT.toolbarAria}
      data-testid="contextual-toolbar"
      data-zd-no-pan="true"
      onPointerDown={stopEvent}
      onClick={stopEvent}
      onDoubleClick={stopEvent}
      onWheel={stopEvent}
      style={{ left: pos.left, top: pos.top }}
      className="absolute z-30 flex flex-col gap-1.5 rounded-xl border border-slate-200/90 bg-white/95 p-1.5 text-slate-800 shadow-lg ring-1 ring-slate-900/5 backdrop-blur-md dark:border-slate-700/90 dark:bg-slate-900/95 dark:text-slate-100"
    >
      <div className="flex flex-wrap items-center gap-1">
        <div
          title={element.zdId}
          className="mr-0.5 flex max-w-[140px] items-center gap-1.5 border-r border-slate-200 pr-2 pl-1 dark:border-slate-700"
        >
          <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-600 uppercase dark:bg-slate-800 dark:text-slate-300">
            {CT.kinds[element.kind]}
          </span>
          <span className="truncate text-xs font-medium text-slate-700 dark:text-slate-200">
            {element.label || element.zdId}
          </span>
        </div>

        <button
          type="button"
          onClick={() => togglePanel('add-node')}
          aria-expanded={activePanel === 'add-node'}
          title={CT.addConnectedNode}
          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
            activePanel === 'add-node'
              ? 'bg-blue-600 text-white'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">{CT.addConnectedNode}</span>
        </button>

        <button
          type="button"
          onClick={() => togglePanel('edit-label')}
          aria-expanded={activePanel === 'edit-label'}
          title={CT.editLabel}
          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
            activePanel === 'edit-label'
              ? 'bg-blue-600 text-white'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">{CT.editLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => togglePanel('animation')}
          aria-expanded={activePanel === 'animation'}
          title={CT.chooseAnimation}
          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
            activePanel === 'animation'
              ? 'bg-blue-600 text-white'
              : existingRule
                ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">{CT.chooseAnimation}</span>
        </button>

        <button
          type="button"
          onClick={handleAddSimulationStep}
          title={CT.addToSimulation}
          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
            simAdded
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          {simAdded ? (
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">
            {simAdded ? '✓' : CT.addToSimulation}
          </span>
        </button>

        <div className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

        <button
          type="button"
          onClick={handleDelete}
          aria-label={CT.delete}
          title={CT.delete}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">{CT.delete}</span>
        </button>
      </div>

      {activePanel === 'add-node' && (
        <form
          onSubmit={handleAddNodeSubmit}
          className="flex items-center gap-1.5 border-t border-slate-200 pt-1.5 dark:border-slate-700"
        >
          <input
            ref={inputRef}
            type="text"
            value={newNodeLabel}
            onChange={(e) => setNewNodeLabel(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder={CT.newNodePlaceholder}
            aria-label={CT.newNodePlaceholder}
            className="min-w-[160px] flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
          />
          <button
            type="submit"
            className="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-blue-700"
          >
            {CT.addBtn}
          </button>
          <button
            type="button"
            onClick={() => setActivePanel('none')}
            aria-label={CT.cancelAria}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </form>
      )}

      {activePanel === 'edit-label' && (
        <form
          onSubmit={handleEditLabelSubmit}
          className="flex items-center gap-1.5 border-t border-slate-200 pt-1.5 dark:border-slate-700"
        >
          <input
            ref={inputRef}
            type="text"
            value={editLabel}
            onChange={(e) => setEditLabel(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder={CT.editLabelPlaceholder}
            aria-label={CT.editLabelPlaceholder}
            className="min-w-[160px] flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
          />
          <button
            type="submit"
            className="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-blue-700"
          >
            {CT.saveBtn}
          </button>
          <button
            type="button"
            onClick={() => setActivePanel('none')}
            aria-label={CT.cancelAria}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </form>
      )}

      {activePanel === 'animation' && (
        <div
          role="menu"
          aria-label={CT.chooseAnimation}
          className="flex flex-col gap-1.5 border-t border-slate-200 pt-1.5 dark:border-slate-700"
        >
          <div className="grid grid-cols-3 gap-1">
            {animEffects.map(({ effect, label }) => {
              const isSelected = existingRule?.effect === effect;
              return (
                <button
                  key={effect}
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelectAnimation(effect)}
                  className={`rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          {existingRule && (
            <button
              type="button"
              onClick={handleRemoveAnimation}
              className="rounded-md border border-red-200 bg-red-50 px-2 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {CT.removeAnimation}
            </button>
          )}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
        >
          {actionError}
        </div>
      )}
    </div>
  );
}
