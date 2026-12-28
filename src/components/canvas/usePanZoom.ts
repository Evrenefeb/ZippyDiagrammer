import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';

export const MIN_ZOOM_SCALE = 0.25 as const;
export const MAX_ZOOM_SCALE = 3.0 as const;
const ZOOM_STEP = 1.2;
const FIT_PADDING_PX = 48;
const PAN_CLICK_THRESHOLD_PX = 3;

export interface PanZoomTransform {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

export interface UsePanZoomOptions {
  readonly viewportRef?: RefObject<HTMLElement | null>;
  readonly minScale?: number;
  readonly maxScale?: number;
  /**
   * When true, left-click dragging on empty background pans the canvas.
   * When false (default select/marquee mode), middle-click or Space+left-click pans.
   */
  readonly allowLeftButtonPan?: boolean;
}

export interface UsePanZoomResult {
  readonly transform: PanZoomTransform;
  readonly isPanning: boolean;
  readonly zoomIn: () => void;
  readonly zoomOut: () => void;
  readonly resetZoom: () => void;
  readonly fitToView: (
    viewportEl: HTMLElement | null,
    contentEl: HTMLElement | SVGElement | null,
  ) => void;
  readonly consumeDidPan: () => boolean;
  readonly handlers: {
    readonly onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
    readonly onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
    readonly onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
    readonly onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void;
  };
}

const DEFAULT_TRANSFORM: PanZoomTransform = { x: 0, y: 0, scale: 1 };

const NO_PAN_SELECTOR =
  '[data-zd-id], [data-zd-hit-for], button, input, select, textarea, [role="toolbar"], [role="menu"], [data-zd-no-pan="true"]';

const UI_CONTROL_SELECTOR =
  'button, input, select, textarea, [role="toolbar"], [role="menu"], [data-zd-no-pan="true"]';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundScale(scale: number): number {
  return Math.round(scale * 1000) / 1000;
}

function zoomAroundPoint(
  prev: PanZoomTransform,
  nextScaleRaw: number,
  originX: number,
  originY: number,
  minScale: number,
  maxScale: number,
): PanZoomTransform {
  const nextScale = roundScale(clamp(nextScaleRaw, minScale, maxScale));
  if (nextScale === prev.scale) {
    return prev;
  }
  const ratio = nextScale / prev.scale;
  return {
    x: originX - (originX - prev.x) * ratio,
    y: originY - (originY - prev.y) * ratio,
    scale: nextScale,
  };
}

/**
 * Manages canvas pan (`x`, `y`) and zoom (`scale`) transforms with cursor-centered
 * wheel zooming, empty-background pointer panning, and safe `fitToView`.
 */
export function usePanZoom(options: UsePanZoomOptions = {}): UsePanZoomResult {
  const minScale = options.minScale ?? MIN_ZOOM_SCALE;
  const maxScale = options.maxScale ?? MAX_ZOOM_SCALE;
  const allowLeftButtonPan = options.allowLeftButtonPan ?? true;
  const viewportRef = options.viewportRef;

  const [transform, setTransform] = useState<PanZoomTransform>(DEFAULT_TRANSFORM);
  const [isPanning, setIsPanning] = useState(false);

  const transformRef = useRef<PanZoomTransform>(DEFAULT_TRANSFORM);
  transformRef.current = transform;

  const didPanRef = useRef(false);
  const dragStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  const zoomAroundCenter = useCallback(
    (factor: number) => {
      const vp = viewportRef?.current;
      const centerX = vp ? vp.clientWidth / 2 : 0;
      const centerY = vp ? vp.clientHeight / 2 : 0;
      setTransform((prev) =>
        zoomAroundPoint(prev, prev.scale * factor, centerX, centerY, minScale, maxScale),
      );
    },
    [maxScale, minScale, viewportRef],
  );

  const zoomIn = useCallback(() => {
    zoomAroundCenter(ZOOM_STEP);
  }, [zoomAroundCenter]);

  const zoomOut = useCallback(() => {
    zoomAroundCenter(1 / ZOOM_STEP);
  }, [zoomAroundCenter]);

  const resetZoom = useCallback(() => {
    setTransform(DEFAULT_TRANSFORM);
  }, []);

  const fitToView = useCallback(
    (
      viewportEl: HTMLElement | null,
      contentEl: HTMLElement | SVGElement | null,
    ) => {
      if (!viewportEl || !contentEl) {
        setTransform(DEFAULT_TRANSFORM);
        return;
      }

      const vpWidth = viewportEl.clientWidth || viewportEl.getBoundingClientRect().width;
      const vpHeight = viewportEl.clientHeight || viewportEl.getBoundingClientRect().height;
      if (vpWidth <= 0 || vpHeight <= 0) {
        setTransform(DEFAULT_TRANSFORM);
        return;
      }

      const svgEl =
        contentEl.tagName.toLowerCase() === 'svg'
          ? (contentEl as SVGSVGElement)
          : contentEl.querySelector('svg');

      let contentWidth = 0;
      let contentHeight = 0;

      if (svgEl) {
        try {
          const bbox = svgEl.getBBox();
          if (
            Number.isFinite(bbox.width) &&
            Number.isFinite(bbox.height) &&
            bbox.width > 0 &&
            bbox.height > 0
          ) {
            contentWidth = bbox.width;
            contentHeight = bbox.height;
          }
        } catch {
          // jsdom and detached/hidden SVGs may throw on getBBox().
        }

        if (contentWidth <= 0 || contentHeight <= 0) {
          const svgRect = svgEl.getBoundingClientRect();
          const currentScale = transformRef.current.scale || 1;
          if (svgRect.width > 0 && svgRect.height > 0) {
            contentWidth = svgRect.width / currentScale;
            contentHeight = svgRect.height / currentScale;
          }
        }
      } else {
        const rect = contentEl.getBoundingClientRect();
        const currentScale = transformRef.current.scale || 1;
        if (rect.width > 0 && rect.height > 0) {
          contentWidth = rect.width / currentScale;
          contentHeight = rect.height / currentScale;
        }
      }

      if (contentWidth <= 0 || contentHeight <= 0) {
        setTransform(DEFAULT_TRANSFORM);
        return;
      }

      const vpRect = viewportEl.getBoundingClientRect();
      const targetEl = svgEl ?? contentEl;
      const targetRect = targetEl.getBoundingClientRect();
      const currentTransform = transformRef.current;
      const currentScale = currentTransform.scale || 1;

      // Compute unscaled box dimensions and position relative to the stage origin.
      const hasRenderedRect = targetRect.width > 0 && targetRect.height > 0;
      const boxWidth = hasRenderedRect
        ? targetRect.width / currentScale
        : contentWidth;
      const boxHeight = hasRenderedRect
        ? targetRect.height / currentScale
        : contentHeight;
      const unscaledLeft = hasRenderedRect
        ? (targetRect.left - vpRect.left - currentTransform.x) / currentScale
        : 0;
      const unscaledTop = hasRenderedRect
        ? (targetRect.top - vpRect.top - currentTransform.y) / currentScale
        : 0;

      const availableWidth = Math.max(1, vpWidth - FIT_PADDING_PX * 2);
      const availableHeight = Math.max(1, vpHeight - FIT_PADDING_PX * 2);
      const targetScale = roundScale(
        clamp(Math.min(availableWidth / boxWidth, availableHeight / boxHeight), minScale, maxScale),
      );

      setTransform({
        x: Math.round(vpWidth / 2 - (unscaledLeft + boxWidth / 2) * targetScale),
        y: Math.round(vpHeight / 2 - (unscaledTop + boxHeight / 2) * targetScale),
        scale: targetScale,
      });
    },
    [maxScale, minScale],
  );

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const isMiddleButton = event.button === 1;
      const isLeftButton = event.button === 0;

      if (!isMiddleButton && !(isLeftButton && allowLeftButtonPan)) {
        return;
      }

      const target = event.target;
      if (target instanceof Element) {
        if (target.closest(UI_CONTROL_SELECTOR)) {
          return;
        }
        if (isLeftButton && target.closest(NO_PAN_SELECTOR)) {
          return;
        }
      }

      if (isMiddleButton) {
        event.preventDefault();
      }

      didPanRef.current = false;
      dragStateRef.current = {
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        originX: transformRef.current.x,
        originY: transformRef.current.y,
        moved: false,
      };

      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore pointer capture errors in synthetic test environments.
      }
    },
    [allowLeftButtonPan],
  );

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }

    const dx = event.clientX - drag.startClientX;
    const dy = event.clientY - drag.startClientY;

    if (!drag.moved && Math.hypot(dx, dy) >= PAN_CLICK_THRESHOLD_PX) {
      drag.moved = true;
      didPanRef.current = true;
      setIsPanning(true);
    }

    if (drag.moved) {
      setTransform((prev) => ({
        x: drag.originX + dx,
        y: drag.originY + dy,
        scale: prev.scale,
      }));
    }
  }, []);

  const endPointerDrag = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    dragStateRef.current = null;
    setIsPanning(false);
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore release errors in synthetic environments.
    }
  }, []);

  const consumeDidPan = useCallback((): boolean => {
    const didPan = didPanRef.current;
    didPanRef.current = false;
    return didPan;
  }, []);

  useEffect(() => {
    const viewportEl = viewportRef?.current;
    if (!viewportEl) {
      return;
    }

    const handleWheel = (event: WheelEvent): void => {
      event.preventDefault();
      const rect = viewportEl.getBoundingClientRect();
      const cursorX = event.clientX - rect.left;
      const cursorY = event.clientY - rect.top;
      const sensitivity = event.ctrlKey ? 0.008 : 0.0018;
      const factor = Math.exp(-event.deltaY * sensitivity);

      setTransform((prev) =>
        zoomAroundPoint(prev, prev.scale * factor, cursorX, cursorY, minScale, maxScale),
      );
    };

    viewportEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      viewportEl.removeEventListener('wheel', handleWheel);
    };
  }, [maxScale, minScale, viewportRef]);

  return {
    transform,
    isPanning,
    zoomIn,
    zoomOut,
    resetZoom,
    fitToView,
    consumeDidPan,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endPointerDrag,
      onPointerCancel: endPointerDrag,
    },
  };
}
