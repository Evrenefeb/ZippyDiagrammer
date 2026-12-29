import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Code2, Palette, PlayCircle } from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import type { SidebarTab } from '@/core/contracts';
import { TopBar, type TopBarProps } from './TopBar';
import { subscribeTopBarCommands } from './menuCommands';

const SIDEBAR_MIN_WIDTH = 320;
const SIDEBAR_MAX_WIDTH = 420;
const SIDEBAR_DEFAULT_WIDTH = 360;
const SIDEBAR_KEYBOARD_STEP = 16;

export interface AppShellProps {
  readonly codePanel?: ReactNode;
  readonly simulationPanel?: ReactNode;
  readonly themePanel?: ReactNode;
  readonly canvasSlot?: ReactNode;
  readonly errorBannerSlot?: ReactNode;
  readonly playbackDockSlot?: ReactNode;
  readonly topBarProps?: TopBarProps;
  readonly store?: BoundDiagramStore;
}

const SIDEBAR_TABS: readonly {
  readonly id: SidebarTab;
  readonly label: string;
  readonly icon: typeof Code2;
}[] = [
  { id: 'code', label: 'Kod', icon: Code2 },
  { id: 'simulation', label: 'Simülasyon', icon: PlayCircle },
  { id: 'theme', label: 'Tema', icon: Palette },
];

function clampSidebarWidth(width: number): number {
  return Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, width));
}

function SidebarPlaceholder({
  title,
  description,
  milestone,
}: {
  readonly title: string;
  readonly description: string;
  readonly milestone: string;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
      <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-slate-400">
        {milestone}
      </span>
      <h2 className="text-sm font-medium text-slate-200">{title}</h2>
      <p className="max-w-xs text-xs leading-relaxed text-slate-400">
        {description}
      </p>
    </div>
  );
}

/**
 * Three-region desktop workspace shell: 48px TopBar, resizable left sidebar (320px–420px),
 * and primary canvas region with non-blocking bottom-anchored overlay slots.
 */
export function AppShell({
  codePanel,
  simulationPanel,
  themePanel,
  canvasSlot,
  errorBannerSlot,
  playbackDockSlot,
  topBarProps,
  store = useDiagramStore,
}: AppShellProps) {
  const sidebarTab = store((s) => s.sidebarTab);
  const setSidebarTab = store((s) => s.setSidebarTab);

  const [sidebarWidth, setSidebarWidth] = useState(SIDEBAR_DEFAULT_WIDTH);
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [isResizing, setIsResizing] = useState(false);

  useEffect(() => {
    return subscribeTopBarCommands((command) => {
      if (command.type === 'toggle-sidebar') {
        setSidebarVisible((prev) => !prev);
      }
    });
  }, []);

  const dragStateRef = useRef<{
    readonly startX: number;
    readonly startWidth: number;
  } | null>(null);

  const stopResizing = useCallback(() => {
    dragStateRef.current = null;
    setIsResizing(false);
  }, []);

  useEffect(() => {
    if (!isResizing) {
      return;
    }

    const handlePointerMove = (event: PointerEvent) => {
      const dragState = dragStateRef.current;
      if (!dragState) {
        return;
      }
      const delta = event.clientX - dragState.startX;
      setSidebarWidth(clampSidebarWidth(dragState.startWidth + delta));
    };

    const handlePointerUp = () => {
      stopResizing();
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [isResizing, stopResizing]);

  const handleResizePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragStateRef.current = {
      startX: event.clientX,
      startWidth: sidebarWidth,
    };
    setIsResizing(true);
  };

  const handleResizeKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setSidebarWidth((prev) => clampSidebarWidth(prev - SIDEBAR_KEYBOARD_STEP));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setSidebarWidth((prev) => clampSidebarWidth(prev + SIDEBAR_KEYBOARD_STEP));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setSidebarWidth(SIDEBAR_MIN_WIDTH);
    } else if (event.key === 'End') {
      event.preventDefault();
      setSidebarWidth(SIDEBAR_MAX_WIDTH);
    }
  };

  const activePanelContent = (() => {
    if (sidebarTab === 'code') {
      return (
        codePanel ?? (
          <SidebarPlaceholder
            title="Kod Editörü"
            description="Canlı Mermaid sözdizimi düzenleyicisi M2.2 ile bu panele bağlanacaktır."
            milestone="M2.2"
          />
        )
      );
    }

    if (sidebarTab === 'simulation') {
      return (
        simulationPanel ?? (
          <SidebarPlaceholder
            title="Simülasyon ve Animasyon"
            description="Otomatik animasyon kuralları ve adım adım simülasyon paneli M3.3 aşamasında burada yer alacaktır."
            milestone="M3.3"
          />
        )
      );
    }

    return (
      themePanel ?? (
        <SidebarPlaceholder
          title="Tema Düzenleyici"
          description="Hazır tema presetleri ve kapsamlı customCSS ayarları M2.5 ile bu panele bağlanacaktır."
          milestone="M2.5"
        />
      )
    );
  })();

  return (
    <div
      className={`flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100 ${
        isResizing ? 'cursor-col-resize select-none' : ''
      }`}
    >
      <TopBar {...topBarProps} store={topBarProps?.store ?? store} />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {sidebarVisible && (
          <>
            {/* Left resizable sidebar */}
            <aside
              aria-label="Workspace sidebar"
              style={{ width: `${sidebarWidth}px` }}
              className="flex min-h-0 shrink-0 flex-col border-r border-slate-800 bg-slate-900/90"
            >
              <div
                role="tablist"
                aria-label="Sidebar panels"
                className="grid shrink-0 grid-cols-3 border-b border-slate-800 bg-slate-900 px-1.5 pt-1.5"
              >
                {SIDEBAR_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = sidebarTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      id={`zd-sidebar-tab-${tab.id}`}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-controls={`zd-sidebar-panel-${tab.id}`}
                      onClick={() => setSidebarTab(tab.id)}
                      className={`flex items-center justify-center gap-1.5 rounded-t-md border-b-2 px-2 py-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-sky-500 ${
                        isActive
                          ? 'border-sky-400 bg-slate-800/70 text-slate-100'
                          : 'border-transparent text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <div
                id={`zd-sidebar-panel-${sidebarTab}`}
                role="tabpanel"
                aria-labelledby={`zd-sidebar-tab-${sidebarTab}`}
                className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto"
              >
                {activePanelContent}
              </div>
            </aside>

            {/* Pointer-drag & keyboard-accessible resize handle */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize sidebar"
              aria-valuemin={SIDEBAR_MIN_WIDTH}
              aria-valuemax={SIDEBAR_MAX_WIDTH}
              aria-valuenow={sidebarWidth}
              tabIndex={0}
              onPointerDown={handleResizePointerDown}
              onKeyDown={handleResizeKeyDown}
              className="group relative z-10 -ml-px flex w-1.5 shrink-0 cursor-col-resize items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <span
                aria-hidden="true"
                className={`h-full w-px transition-colors ${
                  isResizing
                    ? 'bg-sky-400'
                    : 'bg-transparent group-hover:bg-sky-500/70 group-focus-visible:bg-sky-400'
                }`}
              />
            </div>
          </>
        )}

        {/* Right primary canvas region */}
        <main className="relative min-w-0 flex-1 overflow-hidden bg-slate-950">
          {canvasSlot ?? (
            <div className="flex h-full w-full items-center justify-center p-6 text-center">
              <div className="max-w-sm space-y-1.5">
                <p className="text-sm font-medium text-slate-300">
                  Canvas ready
                </p>
                <p className="text-xs text-slate-500">
                  Connect the interactive Mermaid canvas slot to start
                  editing and simulating diagrams.
                </p>
              </div>
            </div>
          )}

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
      </div>
    </div>
  );
}
