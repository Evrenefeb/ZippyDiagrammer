import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import type { BoundDiagramStore } from '@/app/store';
import { CanvasWorkspace } from '@/components/canvas';
import { useI18n } from '@/i18n';
import { SequenceBuilder } from './SequenceBuilder';

export interface SequenceWorkspaceProps {
  readonly store?: BoundDiagramStore;
  readonly style?: CSSProperties;
  readonly customCssText?: string;
  readonly className?: string;
}

const MIN_BUILDER_RATIO = 0.28;
const MAX_BUILDER_RATIO = 0.72;
const DEFAULT_BUILDER_RATIO = 0.48;

/**
 * Resizable Split View for Sequence Diagrams:
 * Left pane: LiveMermaid-style `SequenceBuilder` (Participants + Timeline).
 * Right pane: Live interactive `CanvasWorkspace` supporting Themes, Animations, and Step Simulation.
 */
export function SequenceWorkspace({
  store,
  style,
  customCssText,
  className = '',
}: SequenceWorkspaceProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [builderRatio, setBuilderRatio] = useState(DEFAULT_BUILDER_RATIO);
  const [isBuilderVisible, setIsBuilderVisible] = useState(true);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const { t } = useI18n();
  const Seq = t.sequenceEditor;

  const stopDragging = useCallback(() => {
    setIsDraggingSplit(false);
  }, []);

  useEffect(() => {
    if (!isDraggingSplit) {
      return;
    }

    const handlePointerMove = (event: PointerEvent) => {
      const container = containerRef.current;
      if (!container) {
        return;
      }
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) {
        return;
      }
      const rawRatio = (event.clientX - rect.left) / rect.width;
      const clamped = Math.min(
        MAX_BUILDER_RATIO,
        Math.max(MIN_BUILDER_RATIO, rawRatio),
      );
      setBuilderRatio(clamped);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', stopDragging);
    window.addEventListener('pointercancel', stopDragging);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', stopDragging);
      window.removeEventListener('pointercancel', stopDragging);
    };
  }, [isDraggingSplit, stopDragging]);

  const handleSplitPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDraggingSplit(true);
  };

  return (
    <div
      ref={containerRef}
      data-testid="sequence-workspace"
      className={`relative flex h-full w-full overflow-hidden ${
        isDraggingSplit ? 'cursor-col-resize select-none' : ''
      } ${className}`.trim()}
    >
      {isBuilderVisible && (
        <>
          <div
            style={{ width: `${Math.round(builderRatio * 1000) / 10}%` }}
            className="h-full min-w-[280px] shrink-0 overflow-hidden border-r border-slate-800"
          >
            <SequenceBuilder store={store} />
          </div>

          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={Seq.splitterAria}
            onPointerDown={handleSplitPointerDown}
            className="group relative z-10 -ml-px flex w-1.5 shrink-0 cursor-col-resize items-center justify-center"
          >
            <span
              aria-hidden="true"
              className={`h-full w-px transition-colors ${
                isDraggingSplit
                  ? 'bg-sky-400'
                  : 'bg-transparent group-hover:bg-sky-500/70'
              }`}
            />
          </div>
        </>
      )}

      <div className="relative h-full min-w-0 flex-1 overflow-hidden">
        <button
          type="button"
          data-testid="toggle-sequence-builder-btn"
          onClick={() => setIsBuilderVisible((prev) => !prev)}
          title={
            isBuilderVisible ? Seq.hideEditorTitle : Seq.showEditorTitle
          }
          className="absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 text-xs font-medium text-slate-200 shadow-md backdrop-blur-md transition hover:border-sky-500/60 hover:bg-slate-800"
        >
          {isBuilderVisible ? (
            <>
              <PanelLeftClose className="h-3.5 w-3.5 text-sky-400" />
              <span>{Seq.hideEditorBtn}</span>
            </>
          ) : (
            <>
              <PanelLeftOpen className="h-3.5 w-3.5 text-sky-400" />
              <span>{Seq.showEditorBtn}</span>
            </>
          )}
        </button>

        <CanvasWorkspace
          store={store}
          style={style}
          customCssText={customCssText}
        />
      </div>
    </div>
  );
}
