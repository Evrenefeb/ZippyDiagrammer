import { useEffect, useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
} from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import {
  CANVAS_SCOPE_CLASS,
  type AnimatorEngine,
  type AnimatorState,
  type PlaybackMode,
  type SimulatorEngine,
  type SimulatorState,
} from '@/core/contracts';
import { defaultAnimatorEngine } from '@/engine/animator';
import { defaultSimulatorEngine } from '@/engine/simulator';
import { subscribeTopBarCommands } from '@/components/layout/menuCommands';
import { useI18n } from '@/i18n';

export interface PlaybackDockProps {
  readonly store?: BoundDiagramStore;
  readonly animator?: AnimatorEngine;
  readonly simulator?: SimulatorEngine;
  /**
   * Optional explicit `<svg>` root element (primarily for isolated tests).
   * When omitted, automatically locates and tracks `.zd-canvas-scope svg` across re-renders.
   */
  readonly svgRoot?: SVGSVGElement | null;
  readonly className?: string;
}

export function PlaybackDock({
  store = useDiagramStore,
  animator = defaultAnimatorEngine,
  simulator = defaultSimulatorEngine,
  svgRoot,
  className = '',
}: PlaybackDockProps) {
  const diagramType = store((state) => state.diagramType);
  const playbackMode = store((state) => state.playbackMode);
  const setPlaybackMode = store((state) => state.setPlaybackMode);
  const animation = store((state) => state.animation);
  const setAutoRun = store((state) => state.setAutoRun);
  const simulationSteps = store((state) => state.simulationSteps);
  const { t } = useI18n();
  const D = t.playbackDock;

  const [animatorState, setAnimatorState] = useState<AnimatorState>(() =>
    animator.getState(),
  );
  const [simulatorState, setSimulatorState] = useState<SimulatorState>(() =>
    simulator.getState(),
  );

  // Subscribe to AnimatorEngine & SimulatorEngine state updates
  useEffect(() => {
    setAnimatorState(animator.getState());
    const unsubAnimator = animator.subscribe((next) => {
      setAnimatorState(next);
    });

    setSimulatorState(simulator.getState());
    const unsubSimulator = simulator.subscribe((next) => {
      setSimulatorState(next);
    });

    return () => {
      unsubAnimator();
      unsubSimulator();
    };
  }, [animator, simulator]);

  // Listen for Top Bar playback commands (`Oynat` menu & shortcuts)
  useEffect(() => {
    return subscribeTopBarCommands((command) => {
      const mode = store.getState().playbackMode;
      if (command.type === 'playback-toggle') {
        if (mode === 'simulation') {
          const simState = simulator.getState();
          if (simState.status === 'playing') {
            simulator.pause();
          } else {
            simulator.play();
          }
        } else {
          const animState = animator.getState();
          if (animState.status === 'running') {
            animator.stop();
          } else {
            animator.run();
          }
        }
      } else if (command.type === 'playback-reset') {
        if (mode === 'simulation') {
          simulator.reset();
        } else {
          animator.stop();
        }
      } else if (command.type === 'playback-prev') {
        if (mode === 'simulation') {
          simulator.prev();
        }
      } else if (command.type === 'playback-next') {
        if (mode === 'simulation') {
          simulator.next();
        }
      }
    });
  }, [animator, simulator, store]);

  // Attach engines to explicit `svgRoot` prop OR live `.zd-canvas-scope svg` element
  useEffect(() => {
    if (svgRoot !== undefined) {
      if (playbackMode === 'animation') {
        simulator.attach(null);
        animator.attach(svgRoot);
      } else {
        animator.attach(null);
        simulator.attach(svgRoot);
      }
      return;
    }

    if (typeof document === 'undefined') {
      return;
    }

    let lastAttachedRoot: SVGSVGElement | null | undefined;
    let rafId: number | null = null;

    const resolveLiveRoot = (): {
      readonly root: SVGSVGElement | null;
      readonly isReactFlow: boolean;
      readonly svgHost: HTMLElement | null;
    } => {
      const reactFlowRoot = document.querySelector<HTMLElement>(
        `.${CANVAS_SCOPE_CLASS} .react-flow`,
      );
      if (reactFlowRoot) {
        return {
          root:
            (document.querySelector<HTMLElement>(
              `.${CANVAS_SCOPE_CLASS}`,
            ) as unknown as SVGSVGElement | null) ?? null,
          isReactFlow: true,
          svgHost: null,
        };
      }
      const svgHost = document.querySelector<HTMLElement>(
        `.${CANVAS_SCOPE_CLASS} [data-zd-svg-host="true"]`,
      );
      const svg = (svgHost ?? document).querySelector<SVGSVGElement>(
        svgHost ? 'svg' : `.${CANVAS_SCOPE_CLASS} svg`,
      );
      return { root: svg, isReactFlow: false, svgHost };
    };

    const syncLiveSvgAttachment = () => {
      const { root: liveSvg } = resolveLiveRoot();
      if (liveSvg === lastAttachedRoot) {
        return;
      }
      lastAttachedRoot = liveSvg;
      if (playbackMode === 'animation') {
        simulator.attach(null);
        animator.attach(liveSvg);
      } else {
        animator.attach(null);
        simulator.attach(liveSvg);
      }
    };

    const initial = resolveLiveRoot();
    syncLiveSvgAttachment();

    // In Flowchart (React Flow) mode, `.zd-canvas-scope` is persistent — skip `subtree` observer completely!
    if (initial.isReactFlow && initial.root) {
      return;
    }

    const scheduleSync = () => {
      if (rafId !== null) {
        return;
      }
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        syncLiveSvgAttachment();
      });
    };

    const observer = new MutationObserver(scheduleSync);
    if (initial.svgHost) {
      // Narrow direct-child observer: fires ONLY when Mermaid replaces `<svg>`, zero subtree noise!
      observer.observe(initial.svgHost, { childList: true, subtree: false });
    } else {
      const scopeContainer =
        document.querySelector(`.${CANVAS_SCOPE_CLASS}`) ?? document.body;
      observer.observe(scopeContainer, { childList: true, subtree: true });
    }

    return () => {
      observer.disconnect();
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [animator, diagramType, simulator, playbackMode, svgRoot]);

  // Sync AnimationConfig with AnimatorEngine
  useEffect(() => {
    if (playbackMode === 'animation') {
      animator.configure(animation);
    } else {
      animator.stop();
    }
  }, [animation, animator, playbackMode]);

  // Sync SimulationSteps with SimulatorEngine
  useEffect(() => {
    simulator.setSteps(simulationSteps);
    if (playbackMode !== 'simulation') {
      simulator.reset();
    }
  }, [simulationSteps, simulator, playbackMode]);

  const handleModeSwitch = (nextMode: PlaybackMode) => {
    if (nextMode === playbackMode) {
      return;
    }
    if (nextMode === 'simulation') {
      animator.stop();
    } else {
      simulator.reset();
    }
    setPlaybackMode(nextMode);
  };

  const handleToggleAutoRun = () => {
    const next = !animation.autoRun;
    setAutoRun(next, 'system');
    animator.setAutoRun(next);
  };

  const enabledRulesCount = animation.rules.filter((r) => r.enabled).length;
  const totalSteps = simulatorState.totalSteps;
  const currentStepIndex = simulatorState.currentStepIndex;
  const displayStepNumber = currentStepIndex >= 0 ? currentStepIndex + 1 : 0;
  const isPlayingSimulation = simulatorState.status === 'playing';
  const canStepPrev = totalSteps > 0 && currentStepIndex > 0;
  const canStepNext = totalSteps > 0 && currentStepIndex < totalSteps - 1;
  const canResetSim =
    simulatorState.status !== 'idle' || currentStepIndex >= 0;

  // Strictly non-empty trimmed caption in Simulation Mode ONLY (takes zero DOM space otherwise)
  const visibleCaption =
    playbackMode === 'simulation' ? simulatorState.activeCaption : null;

  return (
    <div
      data-testid="playback-dock"
      className={`flex flex-col items-center gap-1.5 ${className}`.trim()}
    >
      {visibleCaption !== null && (
        <div
          data-testid="playback-caption"
          role="status"
          aria-live="polite"
          className="max-w-xl rounded-lg border border-amber-400/35 bg-slate-900/95 px-3.5 py-1.5 text-center text-xs font-medium text-amber-100 shadow-lg backdrop-blur-md"
        >
          {visibleCaption}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-700/80 bg-slate-900/95 px-3 py-2 text-slate-100 shadow-2xl backdrop-blur-md">
        {/* Mode Switcher: [ Animation | Simulation ] */}
        <div
          role="group"
          aria-label={D.modeSelectorAria}
          className="inline-flex rounded-xl border border-slate-800 bg-slate-950 p-0.5"
        >
          <button
            type="button"
            data-testid="mode-animation-btn"
            aria-pressed={playbackMode === 'animation'}
            onClick={() => handleModeSwitch('animation')}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              playbackMode === 'animation'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {D.animationMode}
          </button>
          <button
            type="button"
            data-testid="mode-simulation-btn"
            aria-pressed={playbackMode === 'simulation'}
            onClick={() => handleModeSwitch('simulation')}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              playbackMode === 'simulation'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {D.simulationMode}
          </button>
        </div>

        <span
          aria-hidden="true"
          className="h-5 w-px bg-slate-800"
        />

        {playbackMode === 'animation' ? (
          <div
            data-testid="animation-controls"
            className="flex items-center gap-2.5"
          >
            <button
              type="button"
              data-testid="animator-run-btn"
              onClick={() => animator.run()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{D.run}</span>
            </button>

            {animatorState.status === 'running' && !animation.autoRun && (
              <button
                type="button"
                data-testid="animator-stop-btn"
                aria-label={D.stopAria}
                onClick={() => animator.stop()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
              >
                <Square className="h-3 w-3" aria-hidden="true" />
                <span>{D.stop}</span>
              </button>
            )}

            <button
              type="button"
              role="switch"
              data-testid="animator-autorun-toggle"
              aria-checked={animation.autoRun}
              aria-label={D.autoRun}
              onClick={handleToggleAutoRun}
              className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                animation.autoRun
                  ? 'border-emerald-500/60 bg-emerald-950/70 text-emerald-200'
                  : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${
                  animation.autoRun ? 'bg-emerald-400' : 'bg-slate-600'
                }`}
              />
              <span>{D.autoRun}</span>
            </button>

            <span
              data-testid="animator-rule-badge"
              className="rounded-md bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-400"
            >
              {enabledRulesCount} {D.effectCountSuffix}
            </span>
          </div>
        ) : (
          <div
            data-testid="simulation-controls"
            className="flex items-center gap-1.5"
          >
            <button
              type="button"
              data-testid="simulator-prev-btn"
              aria-label={D.prev}
              disabled={!canStepPrev}
              onClick={() => simulator.prev()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{D.prev}</span>
            </button>

            <button
              type="button"
              data-testid="simulator-play-pause-btn"
              aria-label={isPlayingSimulation ? D.pause : D.play}
              disabled={totalSteps === 0}
              onClick={() =>
                isPlayingSimulation ? simulator.pause() : simulator.play()
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isPlayingSimulation ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{D.pause}</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{D.play}</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="simulator-next-btn"
              aria-label={D.next}
              disabled={!canStepNext}
              onClick={() => simulator.next()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>{D.next}</span>
              <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="simulator-reset-btn"
              aria-label={D.resetAria}
              title={D.resetTitle}
              disabled={!canResetSim}
              onClick={() => simulator.reset()}
              className="inline-flex items-center justify-center rounded-lg border border-slate-800 bg-slate-950 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-slate-200 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <span
              data-testid="simulation-step-counter"
              className="ml-1 rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1 font-mono text-xs font-semibold text-amber-300"
            >
              {displayStepNumber} / {totalSteps}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
