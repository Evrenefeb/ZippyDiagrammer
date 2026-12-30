import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { Check, Copy, Maximize2, Minus, Plus } from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import {
  parseFolderAscii,
  serializeFolderAscii,
} from '@/components/folderDiagram/folderModel';
import {
  renderMermaidWithAnnotations,
  sanitizeSvgElement,
} from '@/components/canvas/mermaidRenderer';
import { usePanZoom } from '@/components/canvas/usePanZoom';
import { useI18n } from '@/i18n';

export interface MermaidPreviewPanelProps {
  readonly store?: BoundDiagramStore;
  readonly style?: CSSProperties;
  readonly isDark?: boolean;
  readonly className?: string;
}

const PREVIEW_SCOPE_CLASS = 'zd-preview-scope';

const PREVIEW_THEME_CSS = `
.${PREVIEW_SCOPE_CLASS} {
  background-color: var(--zd-canvas-bg, #f8fafc);
}

.${PREVIEW_SCOPE_CLASS} svg .node rect,
.${PREVIEW_SCOPE_CLASS} svg .node polygon,
.${PREVIEW_SCOPE_CLASS} svg .node circle,
.${PREVIEW_SCOPE_CLASS} svg .node ellipse,
.${PREVIEW_SCOPE_CLASS} svg .node path,
.${PREVIEW_SCOPE_CLASS} svg .node .label-container,
.${PREVIEW_SCOPE_CLASS} svg .actor,
.${PREVIEW_SCOPE_CLASS} svg rect.actor {
  fill: var(--zd-node-bg, #ffffff) !important;
  stroke: var(--zd-node-border, #334155) !important;
  stroke-width: var(--zd-border-width, 1.5px) !important;
}

.${PREVIEW_SCOPE_CLASS} svg .node rect,
.${PREVIEW_SCOPE_CLASS} svg .node .label-container {
  rx: var(--zd-border-radius, 8px);
  ry: var(--zd-border-radius, 8px);
}

.${PREVIEW_SCOPE_CLASS} svg .nodeLabel,
.${PREVIEW_SCOPE_CLASS} svg .node .label,
.${PREVIEW_SCOPE_CLASS} svg .node foreignObject div,
.${PREVIEW_SCOPE_CLASS} svg .node foreignObject span,
.${PREVIEW_SCOPE_CLASS} svg .node foreignObject p,
.${PREVIEW_SCOPE_CLASS} svg .node text,
.${PREVIEW_SCOPE_CLASS} svg text.actor,
.${PREVIEW_SCOPE_CLASS} svg text.actor > tspan,
.${PREVIEW_SCOPE_CLASS} svg .messageText {
  fill: var(--zd-node-text, #0f172a) !important;
  color: var(--zd-node-text, #0f172a) !important;
  font-family: var(--zd-font-family, Inter, system-ui, sans-serif) !important;
  font-size: var(--zd-font-size, 14px) !important;
}

.${PREVIEW_SCOPE_CLASS} svg .edgePath path,
.${PREVIEW_SCOPE_CLASS} svg .flowchart-link,
.${PREVIEW_SCOPE_CLASS} svg .messageLine0,
.${PREVIEW_SCOPE_CLASS} svg .messageLine1 {
  stroke: var(--zd-edge-color, #475569) !important;
  stroke-width: var(--zd-border-width, 1.5px) !important;
}

.${PREVIEW_SCOPE_CLASS} svg marker path,
.${PREVIEW_SCOPE_CLASS} svg .arrowheadPath {
  fill: var(--zd-edge-color, #475569) !important;
  stroke: var(--zd-edge-color, #475569) !important;
}

.${PREVIEW_SCOPE_CLASS} svg .edgeLabel,
.${PREVIEW_SCOPE_CLASS} svg .edgeLabel rect,
.${PREVIEW_SCOPE_CLASS} svg .edgeLabel span,
.${PREVIEW_SCOPE_CLASS} svg .edgeLabel p,
.${PREVIEW_SCOPE_CLASS} svg .edgeLabel foreignObject div {
  background-color: var(--zd-edge-label-bg, #f1f5f9) !important;
  fill: var(--zd-edge-label-bg, #f1f5f9) !important;
  color: var(--zd-edge-label-color, #334155) !important;
}
`.trim();

/**
 * LiveMermaid-style read-only Mermaid SVG preview panel mounted in the bottom half
 * of the right studio sidebar, with pan, wheel zoom, and `-  %  +  Fit` header controls.
 */
export function MermaidPreviewPanel({
  store = useDiagramStore,
  style,
  isDark = true,
  className = '',
}: MermaidPreviewPanelProps) {
  const mermaidSource = store((s) => s.mermaidSource);
  const diagramType = store((s) => s.diagramType);
  const { t } = useI18n();
  const P = t.previewPanel;

  const viewportRef = useRef<HTMLDivElement>(null);
  const svgHostRef = useRef<HTMLDivElement>(null);
  const renderSeqRef = useRef(0);
  const hasAutoFittedRef = useRef(false);

  const [renderError, setRenderError] = useState<string | null>(null);
  const [asciiCopied, setAsciiCopied] = useState(false);

  const isFolderMode = diagramType === 'folder';
  const folderAsciiPreview = isFolderMode
    ? serializeFolderAscii(parseFolderAscii(mermaidSource), {
        trailingSlashOnFolders: true,
      })
    : '';

  const {
    transform,
    isPanning,
    zoomIn,
    zoomOut,
    fitToView,
    handlers: panHandlers,
  } = usePanZoom({ viewportRef, allowLeftButtonPan: true });

  const handleFit = useCallback(() => {
    const svgEl = svgHostRef.current?.querySelector('svg') ?? svgHostRef.current;
    fitToView(viewportRef.current, svgEl);
  }, [fitToView]);

  useEffect(() => {
    if (isFolderMode) {
      setRenderError(null);
      return;
    }
    let cancelled = false;
    const seq = renderSeqRef.current + 1;
    renderSeqRef.current = seq;

    const timer = window.setTimeout(() => {
      void (async () => {
        const result = await renderMermaidWithAnnotations(
          mermaidSource,
          diagramType,
          seq + 900_000,
        );
        if (cancelled || renderSeqRef.current !== seq) {
          return;
        }
        if (!result.ok) {
          setRenderError(result.error.message);
          return;
        }

        setRenderError(null);
        const host = svgHostRef.current;
        if (!host) {
          return;
        }

        const parser = new DOMParser();
        const parsed = parser.parseFromString(
          result.svgMarkup,
          'image/svg+xml',
        );
        const svgEl = parsed.documentElement;
        if (!svgEl || svgEl.tagName.toLowerCase() !== 'svg') {
          return;
        }
        sanitizeSvgElement(svgEl as unknown as SVGSVGElement);
        const importedSvg = document.importNode(svgEl, true) as unknown as SVGElement;
        host.replaceChildren(importedSvg);

        if (!hasAutoFittedRef.current) {
          hasAutoFittedRef.current = true;
          window.requestAnimationFrame(() => {
            fitToView(viewportRef.current, importedSvg);
          });
        }
      })();
    }, 140);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [diagramType, fitToView, isFolderMode, mermaidSource]);

  // Re-fit when switching diagram type
  useEffect(() => {
    hasAutoFittedRef.current = false;
  }, [diagramType]);

  const zoomPercent = Math.round(transform.scale * 100);

  return (
    <section
      aria-label={P.regionAria}
      data-testid="mermaid-preview-panel"
      className={[
        'flex h-full min-h-0 flex-col overflow-hidden',
        isDark
          ? 'bg-[#0b1120] text-slate-200'
          : 'bg-white text-slate-800',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <header
        className={[
          'flex shrink-0 items-center justify-between gap-2 border-b px-3 py-1.5 select-none',
          isDark
            ? 'border-slate-800 bg-slate-900/90'
            : 'border-slate-200 bg-slate-50',
        ].join(' ')}
      >
        <span
          className={[
            'text-[11px] font-semibold tracking-wider uppercase',
            isDark ? 'text-slate-400' : 'text-slate-500',
          ].join(' ')}
        >
          {P.headerTitle}
        </span>

        <div className="flex items-center gap-1">
          {isFolderMode ? (
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(folderAsciiPreview).then(() => {
                  setAsciiCopied(true);
                  window.setTimeout(() => setAsciiCopied(false), 1600);
                });
              }}
              className={[
                'flex h-6 items-center gap-1 rounded px-2 text-[11px] font-medium transition',
                isDark
                  ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900',
              ].join(' ')}
            >
              {asciiCopied ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              <span>{asciiCopied ? t.folderDiagram.copied : t.folderDiagram.copyAscii}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={zoomOut}
                title={P.zoomOutTitle}
                aria-label={P.zoomOutAria}
                className={[
                  'flex h-6 w-6 items-center justify-center rounded transition',
                  isDark
                    ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                    : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900',
                ].join(' ')}
              >
                <Minus className="h-3 w-3" />
              </button>
              <span
                className={[
                  'min-w-10 text-center font-mono text-[11px] font-medium tabular-nums',
                  isDark ? 'text-slate-300' : 'text-slate-700',
                ].join(' ')}
              >
                {zoomPercent}%
              </span>
              <button
                type="button"
                onClick={zoomIn}
                title={P.zoomInTitle}
                aria-label={P.zoomInAria}
                className={[
                  'flex h-6 w-6 items-center justify-center rounded transition',
                  isDark
                    ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                    : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900',
                ].join(' ')}
              >
                <Plus className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={handleFit}
                title={P.fitTitle}
                aria-label={P.fitAria}
                className={[
                  'flex h-6 w-6 items-center justify-center rounded transition',
                  isDark
                    ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                    : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900',
                ].join(' ')}
              >
                <Maximize2 className="h-3 w-3" />
              </button>
            </>
          )}
        </div>
      </header>

      {isFolderMode ? (
        <pre
          className={[
            'min-h-0 flex-1 overflow-auto p-3 font-mono text-xs leading-relaxed',
            isDark
              ? 'bg-[#0b1120] text-emerald-300'
              : 'bg-slate-50 text-slate-800',
          ].join(' ')}
        >
          {folderAsciiPreview.trim() || t.folderDiagram.emptyState}
        </pre>
      ) : (
        <div
          ref={viewportRef}
          style={style}
          {...panHandlers}
          className={[
            PREVIEW_SCOPE_CLASS,
            'relative min-h-0 flex-1 overflow-hidden select-none',
            isPanning ? 'cursor-grabbing' : 'cursor-grab',
          ].join(' ')}
        >
          <style data-zd-preview-theme="true">{PREVIEW_THEME_CSS}</style>

          <div
            style={{
              transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
              transformOrigin: '0 0',
            }}
            className="inline-flex min-h-full min-w-full items-center justify-center p-6"
          >
            <div
              ref={svgHostRef}
              className="pointer-events-none inline-block"
              aria-label={P.regionAria}
            />
          </div>

          {renderError && (
            <div className="pointer-events-none absolute inset-x-2 bottom-2 rounded-md border border-rose-500/40 bg-rose-950/90 px-2.5 py-1.5 text-[11px] text-rose-200">
              {renderError}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
