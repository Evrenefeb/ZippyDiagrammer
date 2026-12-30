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
import {
  Hand,
  Maximize2,
  Minus,
  MousePointer2,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import { useI18n } from '@/i18n';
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
import { MultiSelectToolbar } from './MultiSelectToolbar';
import {
  DATA_ZD_HIT_FOR_ATTR,
  renderMermaidWithAnnotations,
  sanitizeSvgElement,
} from './mermaidRenderer';
import { usePanZoom } from './usePanZoom';
import {
  loadGridConfig,
  resolveGridCssColor,
  subscribeTopBarCommands,
  type GridConfig,
} from '@/components/layout/menuCommands';

export interface CanvasWorkspaceProps {
  readonly store?: BoundDiagramStore;
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly customCssText?: string;
}

const CODE_RENDER_DEBOUNCE_MS = 120;
const MARQUEE_DRAG_THRESHOLD_PX = 4;
const NO_MARQUEE_SELECTOR =
  `[${DATA_ZD_ID_ATTR}], [${DATA_ZD_HIT_FOR_ATTR}], button, input, select, textarea, [role="toolbar"], [role="menu"], [data-zd-no-pan="true"]`;

type CanvasToolMode = 'select' | 'pan';

interface MarqueeRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    return true;
  }
  return target.isContentEditable || Boolean(target.closest('[contenteditable="true"]'));
}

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
  const [toolMode, setToolMode] = useState<CanvasToolMode>('select');
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [multiSelectedIds, setMultiSelectedIds] = useState<readonly string[]>([]);
  const [marqueeBox, setMarqueeBox] = useState<MarqueeRect | null>(null);
  const [gridConfig, setGridConfig] = useState<GridConfig>(() =>
    loadGridConfig(),
  );

  const didMarqueeRef = useRef(false);
  const marqueeDragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    moved: boolean;
    shiftKey: boolean;
    baseIds: readonly string[];
  } | null>(null);

  const effectivePanMode = toolMode === 'pan' || isSpacePressed;

  const {
    transform,
    isPanning,
    zoomIn,
    zoomOut,
    resetZoom,
    fitToView,
    consumeDidPan,
    handlers: panHandlers,
  } = usePanZoom({ viewportRef, allowLeftButtonPan: effectivePanMode });

  const scopedCustomCss = useMemo(() => scopeCustomCss(customCssText), [customCssText]);

  const activeSelectedIds: readonly string[] = useMemo(() => {
    if (multiSelectedIds.length > 0) {
      return multiSelectedIds;
    }
    return selectedElementId ? [selectedElementId] : [];
  }, [multiSelectedIds, selectedElementId]);

  const selectedElements: readonly DiagramElement[] = useMemo(() => {
    if (activeSelectedIds.length === 0 || !parsedDiagram) {
      return [];
    }
    const idSet = new Set(activeSelectedIds);
    return parsedDiagram.elements.filter((el) => idSet.has(el.zdId));
  }, [activeSelectedIds, parsedDiagram]);

  const selectedElement: DiagramElement | null =
    selectedElements.length === 1 ? (selectedElements[0] ?? null) : null;

  const applySelectionIds = useCallback(
    (ids: readonly string[]) => {
      const unique = Array.from(new Set(ids));
      if (unique.length === 0) {
        setMultiSelectedIds([]);
        setSelectedElementId(null);
      } else if (unique.length === 1) {
        setMultiSelectedIds([]);
        setSelectedElementId(unique[0] ?? null);
      } else {
        setSelectedElementId(null);
        setMultiSelectedIds(unique);
      }
    },
    [setSelectedElementId],
  );

  const clearSelection = useCallback(() => {
    applySelectionIds([]);
  }, [applySelectionIds]);

  // Keyboard shortcuts: hold Space for temporary Pan mode, Escape to clear selection.
  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (isEditableKeyboardTarget(event.target)) {
        return;
      }
      if (event.code === 'Space' && !event.repeat) {
        event.preventDefault();
        setIsSpacePressed(true);
      } else if (event.key === 'Escape') {
        clearSelection();
      }
    };

    const handleKeyUp = (event: globalThis.KeyboardEvent) => {
      if (event.code === 'Space') {
        setIsSpacePressed(false);
      }
    };

    const handleWindowBlur = () => {
      setIsSpacePressed(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [clearSelection]);

  const measureSelectedAnchor = useCallback((): void => {
    const host = svgHostRef.current;
    const viewport = viewportRef.current;
    if (!host || !viewport || activeSelectedIds.length === 0) {
      setAnchorRect(null);
      return;
    }

    const vpRect = viewport.getBoundingClientRect();
    let minLeft = Number.POSITIVE_INFINITY;
    let minTop = Number.POSITIVE_INFINITY;
    let maxRight = Number.NEGATIVE_INFINITY;
    let maxBottom = Number.NEGATIVE_INFINITY;

    for (const id of activeSelectedIds) {
      const escapedId = escapeAttributeValue(id);
      const matches = host.querySelectorAll(`[${DATA_ZD_ID_ATTR}="${escapedId}"]`);
      for (const targetEl of Array.from(matches)) {
        const targetRect = targetEl.getBoundingClientRect();
        if (targetRect.width === 0 && targetRect.height === 0) {
          continue;
        }
        minLeft = Math.min(minLeft, targetRect.left - vpRect.left);
        minTop = Math.min(minTop, targetRect.top - vpRect.top);
        maxRight = Math.max(maxRight, targetRect.right - vpRect.left);
        maxBottom = Math.max(maxBottom, targetRect.bottom - vpRect.top);
      }
    }

    if (!Number.isFinite(minLeft) || !Number.isFinite(minTop)) {
      setAnchorRect(null);
      return;
    }

    setAnchorRect({
      left: minLeft,
      top: minTop,
      width: Math.max(0, maxRight - minLeft),
      height: Math.max(0, maxBottom - minTop),
    });
  }, [activeSelectedIds]);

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

    if (activeSelectedIds.length > 0 && syntaxError === null) {
      for (const id of activeSelectedIds) {
        const escapedId = escapeAttributeValue(id);
        const matches = host.querySelectorAll(`[${DATA_ZD_ID_ATTR}="${escapedId}"]`);
        for (const match of Array.from(matches)) {
          match.setAttribute('data-zd-selected', 'true');
        }
      }
    }

    measureSelectedAnchor();
  }, [activeSelectedIds, measureSelectedAnchor, syntaxError, transform, viewportSize]);

  const collectIntersectingIds = useCallback(
    (clientLeft: number, clientTop: number, clientRight: number, clientBottom: number): string[] => {
      const host = svgHostRef.current;
      if (!host) {
        return [];
      }
      const matchedIds: string[] = [];
      const seen = new Set<string>();
      const candidates = host.querySelectorAll<SVGElement>(`[${DATA_ZD_ID_ATTR}]`);
      for (const el of Array.from(candidates)) {
        const zdId = el.getAttribute(DATA_ZD_ID_ATTR);
        if (!zdId || seen.has(zdId)) {
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) {
          continue;
        }
        const intersects =
          rect.left <= clientRight &&
          rect.right >= clientLeft &&
          rect.top <= clientBottom &&
          rect.bottom >= clientTop;
        if (intersects) {
          seen.add(zdId);
          matchedIds.push(zdId);
        }
      }
      return matchedIds;
    },
    [],
  );

  const handleViewportPointerDown = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      panHandlers.onPointerDown(event);

      if (event.button !== 0 || effectivePanMode) {
        return;
      }

      const target = event.target;
      if (target instanceof Element && target.closest(NO_MARQUEE_SELECTOR)) {
        return;
      }

      didMarqueeRef.current = false;
      marqueeDragRef.current = {
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        moved: false,
        shiftKey: event.shiftKey,
        baseIds: event.shiftKey ? activeSelectedIds : [],
      };

      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore pointer capture errors in synthetic test environments.
      }
    },
    [activeSelectedIds, effectivePanMode, panHandlers],
  );

  const handleViewportPointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      panHandlers.onPointerMove(event);

      const drag = marqueeDragRef.current;
      const viewport = viewportRef.current;
      if (!drag || drag.pointerId !== event.pointerId || !viewport) {
        return;
      }

      const dx = event.clientX - drag.startClientX;
      const dy = event.clientY - drag.startClientY;

      if (!drag.moved && Math.hypot(dx, dy) >= MARQUEE_DRAG_THRESHOLD_PX) {
        drag.moved = true;
        didMarqueeRef.current = true;
      }

      if (!drag.moved) {
        return;
      }

      const vpRect = viewport.getBoundingClientRect();
      const clientLeft = Math.min(drag.startClientX, event.clientX);
      const clientRight = Math.max(drag.startClientX, event.clientX);
      const clientTop = Math.min(drag.startClientY, event.clientY);
      const clientBottom = Math.max(drag.startClientY, event.clientY);

      setMarqueeBox({
        left: clientLeft - vpRect.left,
        top: clientTop - vpRect.top,
        width: clientRight - clientLeft,
        height: clientBottom - clientTop,
      });

      const hitIds = collectIntersectingIds(
        clientLeft,
        clientTop,
        clientRight,
        clientBottom,
      );
      const combinedIds = drag.shiftKey
        ? [...drag.baseIds, ...hitIds]
        : hitIds;
      applySelectionIds(combinedIds);
    },
    [applySelectionIds, collectIntersectingIds, panHandlers],
  );

  const endMarqueeDrag = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      panHandlers.onPointerUp(event);

      const drag = marqueeDragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) {
        return;
      }
      marqueeDragRef.current = null;
      setMarqueeBox(null);

      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore release errors in synthetic environments.
      }
    },
    [panHandlers],
  );

  const handleCanvasClick = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      if (consumeDidPan()) {
        return;
      }
      if (didMarqueeRef.current) {
        didMarqueeRef.current = false;
        return;
      }

      const host = svgHostRef.current;
      const target = event.target;
      if (host && target instanceof Element) {
        const hitMatched = target.closest(`[${DATA_ZD_HIT_FOR_ATTR}]`);
        const directMatched = target.closest(`[${DATA_ZD_ID_ATTR}]`);
        const matched =
          hitMatched && host.contains(hitMatched)
            ? hitMatched
            : directMatched && host.contains(directMatched)
              ? directMatched
              : null;

        if (matched) {
          const zdId =
            matched.getAttribute(DATA_ZD_HIT_FOR_ATTR) ??
            matched.getAttribute(DATA_ZD_ID_ATTR);
          if (zdId) {
            if (event.shiftKey) {
              const exists = activeSelectedIds.includes(zdId);
              const nextIds = exists
                ? activeSelectedIds.filter((id) => id !== zdId)
                : [...activeSelectedIds, zdId];
              applySelectionIds(nextIds);
            } else {
              applySelectionIds([zdId]);
            }
            return;
          }
        }
      }

      if (!event.shiftKey) {
        clearSelection();
      }
    },
    [activeSelectedIds, applySelectionIds, clearSelection, consumeDidPan],
  );

  const handleFitToView = useCallback(() => {
    fitToView(viewportRef.current, svgHostRef.current);
  }, [fitToView]);

  const { t } = useI18n();
  const CT = t.canvasToolbar;

  const zoomPercent = Math.round(transform.scale * 100);
  const cursorClass = isPanning
    ? 'cursor-grabbing'
    : effectivePanMode
      ? 'cursor-grab'
      : marqueeBox
        ? 'cursor-crosshair'
        : 'cursor-default';

  const rootClassName = [
    CANVAS_SCOPE_CLASS,
    'relative h-full w-full overflow-hidden select-none',
    cursorClass,
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  // Subscribe to Top Bar commands (`Görünüm` menu: Zoom, Fit, Toggle Grid)
  useEffect(() => {
    return subscribeTopBarCommands((command) => {
      if (command.type === 'zoom-in') {
        zoomIn();
      } else if (command.type === 'zoom-out') {
        zoomOut();
      } else if (command.type === 'fit-view') {
        handleFitToView();
      } else if (command.type === 'set-grid-config') {
        setGridConfig(command.config);
      }
    });
  }, [handleFitToView, zoomIn, zoomOut]);

  const gridStyle: CSSProperties = gridConfig.visible
    ? {
        ...style,
        backgroundImage: `radial-gradient(${resolveGridCssColor(gridConfig)} ${gridConfig.size}px, transparent ${gridConfig.size}px)`,
        backgroundSize: '20px 20px',
      }
    : {
        ...style,
        backgroundImage: 'none',
      };

  return (
    <div
      ref={viewportRef}
      data-testid="canvas-workspace"
      className={rootClassName}
      style={gridStyle}
      onClick={handleCanvasClick}
      onPointerDown={handleViewportPointerDown}
      onPointerMove={handleViewportPointerMove}
      onPointerUp={endMarqueeDrag}
      onPointerCancel={endMarqueeDrag}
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
        className="pointer-events-auto inline-flex min-h-full min-w-full items-center justify-center p-12"
      >
        <div
          ref={svgHostRef}
          data-zd-svg-host="true"
          className="inline-block"
          aria-label={CT.canvasAria}
        />
      </div>

      {marqueeBox && (
        <div
          data-testid="marquee-selection-box"
          aria-hidden="true"
          style={{
            left: `${marqueeBox.left}px`,
            top: `${marqueeBox.top}px`,
            width: `${marqueeBox.width}px`,
            height: `${marqueeBox.height}px`,
          }}
          className="pointer-events-none absolute z-20 rounded-sm border border-sky-400 bg-sky-400/15 shadow-sm"
        />
      )}

      {selectedElement && syntaxError === null && (
        <ContextualToolbar
          key={selectedElement.zdId}
          element={selectedElement}
          anchorRect={anchorRect}
          viewportSize={viewportSize}
          store={activeStore}
        />
      )}

      {selectedElements.length >= 2 && syntaxError === null && (
        <MultiSelectToolbar
          elements={selectedElements}
          anchorRect={anchorRect}
          viewportSize={viewportSize}
          onClearSelection={clearSelection}
          store={activeStore}
        />
      )}

      <div
        data-zd-no-pan="true"
        onPointerDown={stopControlEvent}
        onClick={stopControlEvent}
        aria-label={CT.controlsAria}
        className="absolute right-4 bottom-4 z-20 flex items-center gap-0.5 rounded-xl border border-slate-200/90 bg-white/90 p-1 text-slate-700 shadow-md ring-1 ring-slate-900/5 backdrop-blur-md dark:border-slate-700/90 dark:bg-slate-900/90 dark:text-slate-200"
      >
        <button
          type="button"
          data-testid="canvas-tool-select-btn"
          aria-pressed={!effectivePanMode}
          aria-label={CT.selectToolAria}
          title={CT.selectToolTitle}
          onClick={() => setToolMode('select')}
          className={`rounded-lg p-1.5 transition-colors ${
            !effectivePanMode
              ? 'bg-sky-500/20 text-sky-600 dark:text-sky-300'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <MousePointer2 className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="canvas-tool-pan-btn"
          aria-pressed={effectivePanMode}
          aria-label={CT.panToolAria}
          title={CT.panToolTitle}
          onClick={() => setToolMode('pan')}
          className={`rounded-lg p-1.5 transition-colors ${
            effectivePanMode
              ? 'bg-sky-500/20 text-sky-600 dark:text-sky-300'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Hand className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />
        <button
          type="button"
          onClick={zoomOut}
          aria-label={CT.zoomOutTitle}
          title={CT.zoomOutTitle}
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
          aria-label={CT.zoomInTitle}
          title={CT.zoomInTitle}
          className="rounded-lg p-1.5 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

        <button
          type="button"
          onClick={handleFitToView}
          aria-label={CT.fitViewTitle}
          title={CT.fitViewTitle}
          className="rounded-lg p-1.5 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <Maximize2 className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={resetZoom}
          aria-label={CT.resetZoomTitle}
          title={CT.resetZoomTitle}
          className="rounded-lg p-1.5 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
