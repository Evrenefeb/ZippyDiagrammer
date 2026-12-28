import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { Maximize2, Minus, Plus, RotateCcw } from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import {
  CANVAS_SCOPE_CLASS,
  DATA_ZD_ID_ATTR,
  type DiagramElement,
} from '@/core/contracts';
import { SafeCustomCssSchema } from '@/core/schema';
import {
  ContextualToolbar,
  type ElementAnchorRect,
} from './ContextualToolbar';
import {
  renderMermaidWithAnnotations,
  sanitizeSvgElement,
} from './mermaidRenderer';
import { usePanZoom } from './usePanZoom';

export interface CanvasWorkspaceProps {
  readonly store?: BoundDiagramStore;
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly customCssText?: string;
}

const CODE_RENDER_DEBOUNCE_MS = 120;

const SCOPED_CANVAS_CSS = `
.${CANVAS_SCOPE_CLASS} {
  background-color: var(--zd-canvas-bg, #f8fafc);
  background-image: radial-gradient(
    color-mix(in srgb, var(--zd-node-border, #64748b) 22%, transparent) 1px,
    transparent 1px
  );
  background-size: 20px 20px;
}

.${CANVAS_SCOPE_CLASS} svg .node rect,
.${CANVAS_SCOPE_CLASS} svg .node polygon,
.${CANVAS_SCOPE_CLASS} svg .node circle,
.${CANVAS_SCOPE_CLASS} svg .node ellipse,
.${CANVAS_SCOPE_CLASS} svg .node path,
.${CANVAS_SCOPE_CLASS} svg .node .label-container {
  fill: var(--zd-node-bg, #ffffff) !important;
  stroke: var(--zd-node-border, #334155) !important;
  stroke-width: var(--zd-border-width, 1.5px) !important;
}

.${CANVAS_SCOPE_CLASS} svg .node rect,
.${CANVAS_SCOPE_CLASS} svg .node .label-container {
  rx: var(--zd-border-radius, 8px);
  ry: var(--zd-border-radius, 8px);
}

.${CANVAS_SCOPE_CLASS} svg .nodeLabel,
.${CANVAS_SCOPE_CLASS} svg .node .label,
.${CANVAS_SCOPE_CLASS} svg .node foreignObject div,
.${CANVAS_SCOPE_CLASS} svg .node foreignObject span,
.${CANVAS_SCOPE_CLASS} svg .node foreignObject p,
.${CANVAS_SCOPE_CLASS} svg .node text,
.${CANVAS_SCOPE_CLASS} svg text.actor,
.${CANVAS_SCOPE_CLASS} svg text.actor > tspan {
  fill: var(--zd-node-text, #0f172a) !important;
  color: var(--zd-node-text, #0f172a) !important;
  font-family: var(--zd-font-family, Inter, system-ui, sans-serif) !important;
  font-size: var(--zd-font-size, 14px) !important;
}

.${CANVAS_SCOPE_CLASS} svg .edgePath path,
.${CANVAS_SCOPE_CLASS} svg .flowchart-link {
  stroke: var(--zd-edge-color, #475569) !important;
  stroke-width: var(--zd-border-width, 1.5px) !important;
}

.${CANVAS_SCOPE_CLASS} svg .edgePath path:not([data-zd-anim]),
.${CANVAS_SCOPE_CLASS} svg .flowchart-link:not([data-zd-anim]),
.${CANVAS_SCOPE_CLASS} svg .messageLine0:not([data-zd-anim]),
.${CANVAS_SCOPE_CLASS} svg .messageLine1:not([data-zd-anim]) {
  stroke-dasharray: var(--zd-edge-dasharray, none);
}

.${CANVAS_SCOPE_CLASS} svg marker path,
.${CANVAS_SCOPE_CLASS} svg .arrowheadPath {
  fill: var(--zd-edge-color, #475569) !important;
  stroke: var(--zd-edge-color, #475569) !important;
}

.${CANVAS_SCOPE_CLASS} svg .edgeLabel,
.${CANVAS_SCOPE_CLASS} svg .edgeLabel rect,
.${CANVAS_SCOPE_CLASS} svg .edgeLabel span,
.${CANVAS_SCOPE_CLASS} svg .edgeLabel p,
.${CANVAS_SCOPE_CLASS} svg .edgeLabel foreignObject div {
  background-color: var(--zd-edge-label-bg, #f1f5f9) !important;
  fill: var(--zd-edge-label-bg, #f1f5f9) !important;
  color: var(--zd-edge-label-color, #334155) !important;
  font-family: var(--zd-font-family, Inter, system-ui, sans-serif) !important;
}

.${CANVAS_SCOPE_CLASS} svg .actor,
.${CANVAS_SCOPE_CLASS} svg rect.actor {
  fill: var(--zd-node-bg, #ffffff) !important;
  stroke: var(--zd-node-border, #334155) !important;
  stroke-width: var(--zd-border-width, 1.5px) !important;
}

.${CANVAS_SCOPE_CLASS} svg .messageLine0,
.${CANVAS_SCOPE_CLASS} svg .messageLine1 {
  stroke: var(--zd-edge-color, #475569) !important;
  stroke-width: var(--zd-border-width, 1.5px) !important;
}

.${CANVAS_SCOPE_CLASS} svg .messageText {
  fill: var(--zd-node-text, #0f172a) !important;
  color: var(--zd-node-text, #0f172a) !important;
  font-family: var(--zd-font-family, Inter, system-ui, sans-serif) !important;
  font-size: var(--zd-font-size, 14px) !important;
}

.${CANVAS_SCOPE_CLASS} svg [${DATA_ZD_ID_ATTR}] {
  cursor: pointer;
  transition: filter 140ms ease, opacity 140ms ease;
}

.${CANVAS_SCOPE_CLASS} svg [${DATA_ZD_ID_ATTR}]:hover {
  filter: drop-shadow(0 0 4px color-mix(in srgb, var(--zd-accent, #2563eb) 40%, transparent));
}

.${CANVAS_SCOPE_CLASS} svg [data-zd-selected="true"] {
  outline: 2px solid var(--zd-accent, #2563eb);
  outline-offset: 4px;
  filter: drop-shadow(0 0 8px color-mix(in srgb, var(--zd-accent, #2563eb) 55%, transparent));
}
`.trim();

/**
 * Lightly scopes validated `customCSS` rules to `.zd-canvas-scope` (`R-04`).
 */
function scopeCustomCss(rawCss: string | undefined): string {
  if (!rawCss || rawCss.trim().length === 0) {
    return '';
  }
  const parsed = SafeCustomCssSchema.safeParse(rawCss);
  if (!parsed.success) {
    return '';
  }
  const css = parsed.data.trim();
  if (!css) {
    return '';
  }

  return css.replace(
    /(^|})\s*([^@{}][^{]*)\{/g,
    (fullMatch, prefix: string, selectorGroup: string) => {
      const trimmed = selectorGroup.trim();
      if (!trimmed || trimmed.startsWith('from') || trimmed.startsWith('to') || /^\d+%/.test(trimmed)) {
        return fullMatch;
      }
      const scopedSelectors = trimmed
        .split(',')
        .map((sel) => {
          const clean = sel.trim();
          if (!clean) {
            return '';
          }
          if (clean.includes(`.${CANVAS_SCOPE_CLASS}`)) {
            return clean;
          }
          return `.${CANVAS_SCOPE_CLASS} ${clean}`;
        })
        .filter(Boolean)
        .join(', ');
      return `${prefix} ${scopedSelectors} {`;
    },
  );
}

function escapeAttributeValue(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function stopControlEvent(event: MouseEvent | PointerEvent): void {
  event.stopPropagation();
}

/**
 * Interactive Miro/ArkDraw-style diagram canvas with pan/zoom, deterministic SVG
 * annotation (`R-01`), safe bidirectional sync (`R-02`), and floating `ContextualToolbar`.
 */
export function CanvasWorkspace({
  store,
  className,
  style,
  customCssText,
}: CanvasWorkspaceProps) {
  const activeStore = store ?? useDiagramStore;

  const mermaidSource = activeStore((s) => s.mermaidSource);
  const diagramType = activeStore((s) => s.diagramType);
  const parsedDiagram = activeStore((s) => s.parsedDiagram);
  const syntaxError = activeStore((s) => s.syntaxError);
  const selectedElementId = activeStore((s) => s.selectedElementId);
  const lastUpdateSource = activeStore((s) => s.lastUpdateSource);
  const commitValidRender = activeStore((s) => s.commitValidRender);
  const reportSyntaxError = activeStore((s) => s.reportSyntaxError);
  const setSelectedElementId = activeStore((s) => s.setSelectedElementId);

  const viewportRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const svgHostRef = useRef<HTMLDivElement>(null);
  const renderSeqRef = useRef(0);

  const [svgMarkup, setSvgMarkup] = useState<string | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const [anchorRect, setAnchorRect] = useState<ElementAnchorRect | null>(null);

  const {
    transform,
    isPanning,
    zoomIn,
    zoomOut,
    resetZoom,
    fitToView,
    consumeDidPan,
    handlers: panHandlers,
  } = usePanZoom({ viewportRef });

  const scopedCustomCss = useMemo(() => scopeCustomCss(customCssText), [customCssText]);

  const selectedElement: DiagramElement | null = useMemo(() => {
    if (!selectedElementId || !parsedDiagram) {
      return null;
    }
    return parsedDiagram.elements.find((el) => el.zdId === selectedElementId) ?? null;
  }, [parsedDiagram, selectedElementId]);

  const measureSelectedAnchor = useCallback((): void => {
    const host = svgHostRef.current;
    const viewport = viewportRef.current;
    if (!host || !viewport || !selectedElementId) {
      setAnchorRect(null);
      return;
    }

    const escapedId = escapeAttributeValue(selectedElementId);
    const targetEl = host.querySelector(`[${DATA_ZD_ID_ATTR}="${escapedId}"]`);
    if (!targetEl) {
      setAnchorRect(null);
      return;
    }

    const targetRect = targetEl.getBoundingClientRect();
    const vpRect = viewport.getBoundingClientRect();
    if (targetRect.width === 0 && targetRect.height === 0) {
      setAnchorRect(null);
      return;
    }

    setAnchorRect({
      left: targetRect.left - vpRect.left,
      top: targetRect.top - vpRect.top,
      width: targetRect.width,
      height: targetRect.height,
    });
  }, [selectedElementId]);

  // Track viewport size for toolbar clamping and zoom-to-center.
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }
    const updateSize = (): void => {
      setViewportSize({
        width: viewport.clientWidth,
        height: viewport.clientHeight,
      });
      measureSelectedAnchor();
    };
    updateSize();

    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(updateSize);
    observer.observe(viewport);
    return () => {
      observer.disconnect();
    };
  }, [measureSelectedAnchor]);

  // Render Mermaid source through the adapter and commit valid renders safely (`R-01`, `R-02`).
  useEffect(() => {
    const seq = ++renderSeqRef.current;
    const originSource = lastUpdateSource;
    const delayMs = originSource === 'code' ? CODE_RENDER_DEBOUNCE_MS : 0;

    const executeRender = async (): Promise<void> => {
      const result = await renderMermaidWithAnnotations(
        mermaidSource,
        diagramType,
        seq,
      );

      if (seq !== renderSeqRef.current) {
        return;
      }

      if (!result.ok) {
        setSvgMarkup(null);
        reportSyntaxError(result.error);
        return;
      }

      setSvgMarkup(result.svgMarkup);

      const currentState = activeStore.getState();
      const needsCommit =
        currentState.syntaxError !== null ||
        currentState.parsedDiagram === null ||
        currentState.parsedDiagram.rawSource !== result.parsed.rawSource ||
        currentState.parsedDiagram.diagramType !== result.parsed.diagramType;

      if (needsCommit) {
        commitValidRender(result.parsed, originSource);
      }
    };

    if (delayMs === 0) {
      void executeRender();
      return () => {
        // Stale async responses are discarded via `renderSeqRef`.
      };
    }

    const timerId = window.setTimeout(() => {
      void executeRender();
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [
    activeStore,
    commitValidRender,
    diagramType,
    lastUpdateSource,
    mermaidSource,
    reportSyntaxError,
  ]);

  // Mount sanitized SVG markup via DOMParser + importNode (no dangerouslySetInnerHTML).
  useEffect(() => {
    const host = svgHostRef.current;
    if (!host) {
      return;
    }

    if (syntaxError !== null || !svgMarkup) {
      host.replaceChildren();
      setAnchorRect(null);
      return;
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
    const root = doc.documentElement;
    if (!root || root.tagName.toLowerCase() !== 'svg') {
      host.replaceChildren();
      setAnchorRect(null);
      return;
    }

    const svgEl = root as unknown as SVGSVGElement;
    sanitizeSvgElement(svgEl);
    const imported = document.importNode(svgEl, true);
    host.replaceChildren(imported);

    const activeSelected = activeStore.getState().selectedElementId;
    if (activeSelected) {
      const escapedId = escapeAttributeValue(activeSelected);
      const match = host.querySelector(`[${DATA_ZD_ID_ATTR}="${escapedId}"]`);
      if (match) {
        match.setAttribute('data-zd-selected', 'true');
      } else {
        setSelectedElementId(null);
      }
    }

    measureSelectedAnchor();
  }, [activeStore, measureSelectedAnchor, setSelectedElementId, svgMarkup, syntaxError]);

  // Sync `data-zd-selected` attribute and floating toolbar anchor position.
  useEffect(() => {
    const host = svgHostRef.current;
    if (!host) {
      return;
    }

    const previous = host.querySelectorAll('[data-zd-selected="true"]');
    for (const el of Array.from(previous)) {
      el.removeAttribute('data-zd-selected');
    }

    if (selectedElementId && syntaxError === null) {
      const escapedId = escapeAttributeValue(selectedElementId);
      const match = host.querySelector(`[${DATA_ZD_ID_ATTR}="${escapedId}"]`);
      if (match) {
        match.setAttribute('data-zd-selected', 'true');
      }
    }

    measureSelectedAnchor();
  }, [measureSelectedAnchor, selectedElementId, syntaxError, transform, viewportSize]);

  const handleCanvasClick = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      if (consumeDidPan()) {
        return;
      }

      const host = svgHostRef.current;
      const target = event.target;
      if (host && target instanceof Element) {
        const matched = target.closest(`[${DATA_ZD_ID_ATTR}]`);
        if (matched && host.contains(matched)) {
          const zdId = matched.getAttribute(DATA_ZD_ID_ATTR);
          if (zdId) {
            setSelectedElementId(zdId);
            return;
          }
        }
      }

      setSelectedElementId(null);
    },
    [consumeDidPan, setSelectedElementId],
  );

  const handleFitToView = useCallback(() => {
    fitToView(viewportRef.current, svgHostRef.current);
  }, [fitToView]);

  const zoomPercent = Math.round(transform.scale * 100);
  const rootClassName = [
    CANVAS_SCOPE_CLASS,
    'relative h-full w-full overflow-hidden select-none',
    isPanning ? 'cursor-grabbing' : 'cursor-grab',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={viewportRef}
      data-testid="canvas-workspace"
      className={rootClassName}
      style={style}
      onClick={handleCanvasClick}
      onPointerDown={panHandlers.onPointerDown}
      onPointerMove={panHandlers.onPointerMove}
      onPointerUp={panHandlers.onPointerUp}
      onPointerCancel={panHandlers.onPointerCancel}
    >
      <style data-zd-canvas-theme="true">{SCOPED_CANVAS_CSS}</style>
      {scopedCustomCss && (
        <style data-zd-custom-css="true">{scopedCustomCss}</style>
      )}

      <div
        ref={stageRef}
        data-testid="canvas-stage"
        style={{
          transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
          transformOrigin: '0 0',
        }}
        className="pointer-events-auto inline-flex min-h-full min-w-full items-center justify-center p-12 will-change-transform"
      >
        <div
          ref={svgHostRef}
          className="inline-block"
          aria-label="Diyagram tuvali"
        />
      </div>

      {selectedElement && syntaxError === null && (
        <ContextualToolbar
          key={selectedElement.zdId}
          element={selectedElement}
          anchorRect={anchorRect}
          viewportSize={viewportSize}
          store={activeStore}
        />
      )}

      <div
        data-zd-no-pan="true"
        onPointerDown={stopControlEvent}
        onClick={stopControlEvent}
        aria-label="Yakınlaştırma kontrolleri"
        className="absolute right-4 bottom-4 z-20 flex items-center gap-0.5 rounded-xl border border-slate-200/90 bg-white/90 p-1 text-slate-700 shadow-md ring-1 ring-slate-900/5 backdrop-blur-md dark:border-slate-700/90 dark:bg-slate-900/90 dark:text-slate-200"
      >
        <button
          type="button"
          onClick={zoomOut}
          aria-label="Zoom Out"
          title="Uzaklaştır"
          className="rounded-lg p-1.5 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>

        <span
          aria-live="polite"
          className="min-w-[3.25rem] text-center text-xs font-semibold tabular-nums"
        >
          {zoomPercent}%
        </span>

        <button
          type="button"
          onClick={zoomIn}
          aria-label="Zoom In"
          title="Yakınlaştır"
          className="rounded-lg p-1.5 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

        <button
          type="button"
          onClick={handleFitToView}
          aria-label="Fit to View"
          title="Ekrana Sığdır"
          className="rounded-lg p-1.5 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <Maximize2 className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={resetZoom}
          aria-label="Reset Zoom"
          title="Yakınlaştırmayı Sıfırla"
          className="rounded-lg p-1.5 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
