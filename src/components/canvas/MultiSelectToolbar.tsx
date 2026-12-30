import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type WheelEvent,
} from 'react';
import { Check, ListPlus, Sparkles, Trash2, X } from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import { useI18n } from '@/i18n';
import type { DiagramElement } from '@/core/contracts';
import type { AnimationEffect } from '@/core/schema';
import type { ElementAnchorRect } from './ContextualToolbar';

export interface MultiSelectToolbarProps {
  readonly elements: readonly DiagramElement[];
  readonly anchorRect: ElementAnchorRect | null;
  readonly viewportSize: { readonly width: number; readonly height: number };
  readonly onClearSelection: () => void;
  readonly store?: BoundDiagramStore;
}

const TOOLBAR_MARGIN_PX = 12;
const TOOLBAR_GAP_PX = 10;

function stopEvent(event: MouseEvent | PointerEvent | WheelEvent): void {
  event.stopPropagation();
}

/**
 * Floating bulk-action toolbar shown when 2+ diagram elements are selected via
 * drag-to-select marquee or Shift+Click. Dispatches all mutations with `source: 'canvas'`.
 */
export function MultiSelectToolbar({
  elements,
  anchorRect,
  viewportSize,
  onClearSelection,
  store,
}: MultiSelectToolbarProps) {
  const activeStore = store ?? useDiagramStore;

  const applyCanvasMutation = activeStore((s) => s.applyCanvasMutation);
  const upsertAnimationRule = activeStore((s) => s.upsertAnimationRule);
  const addSimulationStep = activeStore((s) => s.addSimulationStep);

  const [showAnimMenu, setShowAnimMenu] = useState(false);
  const [simAdded, setSimAdded] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const { t } = useI18n();
  const CT = t.canvasToolbar;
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
  }, [showAnimMenu, simAdded, actionError, elements.length]);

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
    const maxLeft = Math.max(
      TOOLBAR_MARGIN_PX,
      vpWidth - toolbarSize.width - TOOLBAR_MARGIN_PX,
    );
    const maxTop = Math.max(
      TOOLBAR_MARGIN_PX,
      vpHeight - toolbarSize.height - TOOLBAR_MARGIN_PX,
    );

    if (!anchorRect) {
      return {
        left: Math.min(
          maxLeft,
          Math.max(TOOLBAR_MARGIN_PX, (vpWidth - toolbarSize.width) / 2),
        ),
        top: TOOLBAR_MARGIN_PX + 4,
      };
    }

    const centeredLeft =
      anchorRect.left + anchorRect.width / 2 - toolbarSize.width / 2;
    const aboveTop = anchorRect.top - toolbarSize.height - TOOLBAR_GAP_PX;
    const belowTop = anchorRect.top + anchorRect.height + TOOLBAR_GAP_PX;
    const preferredTop = aboveTop >= TOOLBAR_MARGIN_PX ? aboveTop : belowTop;

    return {
      left: Math.round(
        Math.min(maxLeft, Math.max(TOOLBAR_MARGIN_PX, centeredLeft)),
      ),
      top: Math.round(
        Math.min(maxTop, Math.max(TOOLBAR_MARGIN_PX, preferredTop)),
      ),
    };
  };

  const pos = computePosition();

  const handleBulkAnimation = (effect: AnimationEffect): void => {
    for (const el of elements) {
      upsertAnimationRule(
        {
          id: `rule:${el.zdId}`,
          targetId: el.zdId,
          effect,
          durationMs: 1500,
          delayMs: 0,
          iterationCount: 'infinite',
          enabled: true,
        },
        'canvas',
      );
    }
    setActionError(null);
    setShowAnimMenu(false);
  };

  const handleBulkAddToSimulation = (): void => {
    for (const el of elements) {
      const defaultEffect: AnimationEffect =
        el.kind === 'edge' || el.kind === 'message' ? 'flow' : 'highlight';
      addSimulationStep(
        {
          targetId: el.zdId,
          effect: defaultEffect,
          durationMs: 1200,
        },
        'canvas',
      );
    }
    setActionError(null);
    setSimAdded(true);
    if (simTimerRef.current !== null) {
      window.clearTimeout(simTimerRef.current);
    }
    simTimerRef.current = window.setTimeout(() => {
      setSimAdded(false);
      simTimerRef.current = null;
    }, 1400);
  };

  const handleBulkDelete = (): void => {
    let lastError: string | null = null;
    for (const el of elements) {
      const result = applyCanvasMutation(
        {
          type: 'delete-element',
          zdId: el.zdId,
        },
        'canvas',
      );
      if (!result.ok) {
        lastError = result.error.message;
      }
    }
    if (lastError) {
      setActionError(lastError);
    } else {
      setActionError(null);
    }
    onClearSelection();
  };

  return (
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label={CT.multiToolbarAria}
      data-testid="multi-select-toolbar"
      data-zd-no-pan="true"
      onPointerDown={stopEvent}
      onClick={stopEvent}
      onWheel={stopEvent}
      style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
      className="absolute z-30 flex flex-col gap-1.5 rounded-xl border border-slate-700/90 bg-slate-900/95 p-1.5 text-xs text-slate-100 shadow-2xl ring-1 ring-white/10 backdrop-blur-md"
    >
      <div className="flex items-center gap-1">
        <span className="rounded-md bg-sky-500/15 px-2 py-1 font-semibold text-sky-300">
          {elements.length} {CT.selectedSuffix}
        </span>

        <div className="mx-0.5 h-4 w-px bg-slate-700" />

        <button
          type="button"
          onClick={() => setShowAnimMenu((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition ${
            showAnimMenu
              ? 'bg-indigo-600/30 text-indigo-200'
              : 'text-slate-200 hover:bg-slate-800'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
          <span>{CT.chooseAnimation}</span>
        </button>

        <button
          type="button"
          onClick={handleBulkAddToSimulation}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-slate-200 transition hover:bg-slate-800"
        >
          {simAdded ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span className="text-emerald-300">✓</span>
            </>
          ) : (
            <>
              <ListPlus className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              <span>{CT.addToSimulation}</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleBulkDelete}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-rose-300 transition hover:bg-rose-950/70 hover:text-rose-200"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{CT.delete}</span>
        </button>

        <button
          type="button"
          aria-label={CT.clearSelectionAria}
          title={CT.clearSelectionTitle}
          onClick={onClearSelection}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {showAnimMenu && (
        <div className="flex flex-wrap items-center gap-1 border-t border-slate-800 pt-1.5">
          {animEffects.map(({ effect, label }) => (
            <button
              key={effect}
              type="button"
              onClick={() => handleBulkAnimation(effect)}
              className="rounded-md border border-slate-700/80 bg-slate-950 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:border-indigo-500/70 hover:bg-indigo-950/60 hover:text-indigo-200"
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {actionError && (
        <p className="px-2 py-0.5 text-[11px] text-rose-300">{actionError}</p>
      )}
    </div>
  );
}
