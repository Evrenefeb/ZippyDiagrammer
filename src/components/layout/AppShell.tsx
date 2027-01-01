import {
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { FolderKanban, PlayCircle } from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import { useProjectStore } from '@/app/store/useProjectStore';
import { useI18n } from '@/i18n';
import { TopBar, type TopBarProps } from './TopBar';
import { subscribeTopBarCommands } from './menuCommands';

const LEFT_MIN_WIDTH = 280;
const LEFT_MAX_WIDTH = 440;
const LEFT_DEFAULT_WIDTH = 330;

const RIGHT_MIN_WIDTH = 320;
const RIGHT_MAX_WIDTH = 620;
const RIGHT_DEFAULT_WIDTH = 400;

const SPLIT_MIN_RATIO = 0.2;
const SPLIT_MAX_RATIO = 0.8;
const SPLIT_DEFAULT_RATIO = 0.5;

export interface AppShellProps {
  readonly projectPanel?: ReactNode;
  readonly simulationPanel?: ReactNode;
  readonly codePanel?: ReactNode;
  readonly previewPanel?: ReactNode;
  readonly canvasSlot?: ReactNode;
  readonly errorBannerSlot?: ReactNode;
  readonly playbackDockSlot?: ReactNode;
  readonly topBarProps?: TopBarProps;
  readonly store?: BoundDiagramStore;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Three-column LiveMermaid-inspired studio workspace:
 * - Top: 48px single-row hybrid `TopBar`
 * - Left: Collapsible & resizable `SimulationPanel`
 * - Center: Interactive canvas + bottom-anchored `SyntaxErrorBanner` & `PlaybackDock`
 * - Right: Collapsible & resizable 50%–50% split container (`CodeEditorPanel` top, `MermaidPreviewPanel` bottom)
 */
export function AppShell({
  projectPanel,
  simulationPanel,
  codePanel,
  previewPanel,
  canvasSlot,
  errorBannerSlot,
  playbackDockSlot,
  topBarProps,
  store = useDiagramStore,
}: AppShellProps) {
  const activeThemeId = store((s) => s.activeThemeId);
  const isDark = activeThemeId === 'dark-neon';
  const leftTab = useProjectStore((s) => s.leftTab);
  const setLeftTab = useProjectStore((s) => s.setLeftTab);
  const { t } = useI18n();

  const [leftVisible, setLeftVisible] = useState(true);
  const [rightVisible, setRightVisible] = useState(true);
  const [leftWidth, setLeftWidth] = useState(LEFT_DEFAULT_WIDTH);
  const [rightWidth, setRightWidth] = useState(RIGHT_DEFAULT_WIDTH);
  const [rightSplitRatio, setRightSplitRatio] = useState(SPLIT_DEFAULT_RATIO);

  const [activeDrag, setActiveDrag] = useState<'left' | 'right' | 'split' | null>(
    null,
  );

  const rightContainerRef = useRef<HTMLElement>(null);
  const dragStartRef = useRef<{
    readonly startX: number;
    readonly startY: number;
    readonly startWidth: number;
  } | null>(null);

  useEffect(() => {
    return subscribeTopBarCommands((command) => {
      if (command.type === 'toggle-left-sidebar') {
        setLeftVisible((prev) => !prev);
      } else if (command.type === 'toggle-right-sidebar') {
        setRightVisible((prev) => !prev);
      }
    });
  }, []);

  const stopDragging = useCallback(() => {
    dragStartRef.current = null;
    setActiveDrag(null);
  }, []);

  useEffect(() => {
    if (!activeDrag) {
      return;
    }

    const handlePointerMove = (event: PointerEvent) => {
      if (activeDrag === 'left' && dragStartRef.current) {
        const delta = event.clientX - dragStartRef.current.startX;
        setLeftWidth(
          clamp(
            dragStartRef.current.startWidth + delta,
            LEFT_MIN_WIDTH,
            LEFT_MAX_WIDTH,
          ),
        );
      } else if (activeDrag === 'right' && dragStartRef.current) {
        const delta = dragStartRef.current.startX - event.clientX;
        setRightWidth(
          clamp(
            dragStartRef.current.startWidth + delta,
            RIGHT_MIN_WIDTH,
            RIGHT_MAX_WIDTH,
          ),
        );
      } else if (activeDrag === 'split' && rightContainerRef.current) {
        const rect = rightContainerRef.current.getBoundingClientRect();
        if (rect.height > 0) {
          const ratio = (event.clientY - rect.top) / rect.height;
          setRightSplitRatio(clamp(ratio, SPLIT_MIN_RATIO, SPLIT_MAX_RATIO));
        }
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', stopDragging);
    window.addEventListener('pointercancel', stopDragging);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', stopDragging);
      window.removeEventListener('pointercancel', stopDragging);
    };
  }, [activeDrag, stopDragging]);

  const startLeftResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragStartRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      startWidth: leftWidth,
    };
    setActiveDrag('left');
  };

  const startRightResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragStartRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      startWidth: rightWidth,
    };
    setActiveDrag('right');
  };

  const startSplitResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    setActiveDrag('split');
  };

  const topPct = Math.round(rightSplitRatio * 1000) / 10;
  const bottomPct = Math.round((1 - rightSplitRatio) * 1000) / 10;

  const cursorClass =
    activeDrag === 'split'
      ? 'cursor-row-resize select-none'
      : activeDrag !== null
        ? 'cursor-col-resize select-none'
        : '';

  return (
    <div
      className={[
        'flex h-screen w-screen flex-col overflow-hidden',
        isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900',
        cursorClass,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <TopBar {...topBarProps} store={topBarProps?.store ?? store} />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT COLUMN: [ Project | Simulation ] Sidebar */}
        {leftVisible && (
          <>
            <aside
              aria-label={t.shell.leftPanelAria}
              style={{ width: `${leftWidth}px` }}
              className="flex min-h-0 shrink-0 flex-col overflow-hidden border-r border-slate-800 bg-slate-900/95 text-slate-100"
            >
              <div
                role="tablist"
                aria-label={t.shell.leftTabsAria}
                className="grid shrink-0 grid-cols-2 border-b border-slate-800 bg-slate-900 px-1.5 pt-1.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftTab === 'project'}
                  onClick={() => setLeftTab('project')}
                  className={`flex items-center justify-center gap-1.5 rounded-t-md border-b-2 px-2 py-2 text-xs font-medium transition ${
                    leftTab === 'project'
                      ? 'border-sky-400 bg-slate-800/70 text-slate-100'
                      : 'border-transparent text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                  }`}
                >
                  <FolderKanban className="h-3.5 w-3.5 shrink-0" />
                  <span>{t.shell.projectTab}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftTab === 'simulation'}
                  onClick={() => setLeftTab('simulation')}
                  className={`flex items-center justify-center gap-1.5 rounded-t-md border-b-2 px-2 py-2 text-xs font-medium transition ${
                    leftTab === 'simulation'
                      ? 'border-sky-400 bg-slate-800/70 text-slate-100'
                      : 'border-transparent text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                  }`}
                >
                  <PlayCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{t.shell.simulationTab}</span>
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
                {leftTab === 'project' ? projectPanel : simulationPanel}
              </div>
            </aside>

            <div
              role="separator"
              aria-orientation="vertical"
              aria-label={t.shell.resizeLeftAria}
              onPointerDown={startLeftResize}
              className="group relative z-10 -ml-px flex w-1.5 shrink-0 cursor-col-resize items-center justify-center"
            >
              <span
                aria-hidden="true"
                className={`h-full w-px transition-colors ${
                  activeDrag === 'left'
                    ? 'bg-sky-400'
                    : 'bg-transparent group-hover:bg-sky-500/70'
                }`}
              />
            </div>
          </>
        )}

        {/* CENTER COLUMN: Primary Interactive Canvas */}
        <main className="relative min-w-0 flex-1 overflow-hidden">
          {canvasSlot}

          {(errorBannerSlot || playbackDockSlot) && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 p-3">
              {errorBannerSlot && (
                <div className="pointer-events-auto w-full max-w-2xl">
                  {errorBannerSlot}
                </div>
              )}
              {playbackDockSlot && (
                <div className="pointer-events-auto">{playbackDockSlot}</div>
              )}
            </div>
          )}
        </main>

        {/* RIGHT COLUMN: 50% Code Editor (top) + 50% Mermaid Preview (bottom) */}
        {rightVisible && (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label={t.shell.resizeRightAria}
              onPointerDown={startRightResize}
              className="group relative z-10 -mr-px flex w-1.5 shrink-0 cursor-col-resize items-center justify-center"
            >
              <span
                aria-hidden="true"
                className={`h-full w-px transition-colors ${
                  activeDrag === 'right'
                    ? 'bg-sky-400'
                    : 'bg-transparent group-hover:bg-sky-500/70'
                }`}
              />
            </div>

            <aside
              ref={rightContainerRef}
              aria-label={t.shell.rightPanelAria}
              style={{ width: `${rightWidth}px` }}
              className={[
                'flex min-h-0 shrink-0 flex-col overflow-hidden border-l',
                isDark
                  ? 'border-slate-800 bg-[#0b1120]'
                  : 'border-slate-200 bg-white',
              ].join(' ')}
            >
              {/* Top 50%: Live CodeMirror Editor */}
              <div
                style={{ height: `${topPct}%` }}
                className="min-h-0 w-full overflow-hidden"
              >
                {codePanel}
              </div>

              {/* Draggable Horizontal 50/50 Divider */}
              <div
                role="separator"
                aria-orientation="horizontal"
                aria-label={t.shell.resizeSplitAria}
                onPointerDown={startSplitResize}
                className={[
                  'group relative z-10 flex h-1.5 shrink-0 cursor-row-resize items-center justify-center border-y',
                  isDark
                    ? 'border-slate-800 bg-slate-900'
                    : 'border-slate-200 bg-slate-100',
                ].join(' ')}
              >
                <span
                  aria-hidden="true"
                  className={`h-0.5 w-8 rounded-full transition-colors ${
                    activeDrag === 'split'
                      ? 'bg-sky-400'
                      : 'bg-slate-500/40 group-hover:bg-sky-400'
                  }`}
                />
              </div>

              {/* Bottom 50%: Live Read-Only Mermaid Preview */}
              <div
                style={{ height: `${bottomPct}%` }}
                className="min-h-0 w-full overflow-hidden"
              >
                {previewPanel}
              </div>
            </aside>
          </>
        )}
      </div>
    </div>
  );
}
