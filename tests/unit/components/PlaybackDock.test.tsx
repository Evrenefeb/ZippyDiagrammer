// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDiagramStore } from '@/app/store';
import { PlaybackDock } from '@/components/controls/PlaybackDock';
import { DATA_ZD_ID_ATTR } from '@/core/contracts';
import { createAnimatorEngine } from '@/engine/animator';
import { createSimulatorEngine } from '@/engine/simulator';
import { useLocaleStore } from '@/i18n';

const SVG_NS = 'http://www.w3.org/2000/svg';

function buildTestSvg(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  const nodeA = document.createElementNS(SVG_NS, 'g');
  nodeA.setAttribute(DATA_ZD_ID_ATTR, 'flowchart:node:A');
  const nodeB = document.createElementNS(SVG_NS, 'g');
  nodeB.setAttribute(DATA_ZD_ID_ATTR, 'flowchart:node:B');
  const edgeAB = document.createElementNS(SVG_NS, 'g');
  edgeAB.setAttribute(DATA_ZD_ID_ATTR, 'flowchart:edge:A->B:0');
  edgeAB.appendChild(document.createElementNS(SVG_NS, 'path'));
  svg.appendChild(nodeA);
  svg.appendChild(nodeB);
  svg.appendChild(edgeAB);
  return svg;
}

describe('M3.3 — PlaybackDock (Dual-Mode Animation & Step Simulation Controls)', () => {
  beforeEach(() => {
    useLocaleStore.getState().setLocale('tr');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('switches cleanly between Animasyon and Simülasyon modes', () => {
    const store = createDiagramStore();
    const animator = createAnimatorEngine();
    const simulator = createSimulatorEngine();
    const svg = buildTestSvg();

    render(
      <PlaybackDock
        store={store}
        animator={animator}
        simulator={simulator}
        svgRoot={svg}
      />,
    );

    expect(store.getState().playbackMode).toBe('animation');
    expect(screen.getByTestId('animation-controls')).toBeInTheDocument();
    expect(screen.queryByTestId('simulation-controls')).toBeNull();

    fireEvent.click(screen.getByTestId('mode-simulation-btn'));

    expect(store.getState().playbackMode).toBe('simulation');
    expect(screen.getByTestId('simulation-controls')).toBeInTheDocument();
    expect(screen.queryByTestId('animation-controls')).toBeNull();
  });

  it('triggers animator.run() and toggles Auto-Run in Animation Mode', () => {
    const store = createDiagramStore();
    store.getState().upsertAnimationRule(
      {
        id: 'rule-a',
        targetId: 'flowchart:node:A',
        effect: 'pulse',
        durationMs: 1200,
        delayMs: 0,
        iterationCount: 'infinite',
        enabled: true,
      },
      'system',
    );

    const animator = createAnimatorEngine();
    const runSpy = vi.spyOn(animator, 'run');
    const setAutoRunSpy = vi.spyOn(animator, 'setAutoRun');
    const simulator = createSimulatorEngine();
    const svg = buildTestSvg();

    render(
      <PlaybackDock
        store={store}
        animator={animator}
        simulator={simulator}
        svgRoot={svg}
      />,
    );

    fireEvent.click(screen.getByTestId('animator-run-btn'));
    expect(runSpy).toHaveBeenCalledTimes(1);
    expect(animator.getState().status).toBe('running');

    const autoRunSwitch = screen.getByTestId('animator-autorun-toggle');
    expect(autoRunSwitch).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(autoRunSwitch);
    expect(store.getState().animation.autoRun).toBe(true);
    expect(setAutoRunSpy).toHaveBeenCalledWith(true);
    expect(autoRunSwitch).toHaveAttribute('aria-checked', 'true');
  });

  it('drives step controls, updates counter, and renders caption strip ONLY when active step has non-empty caption', () => {
    const store = createDiagramStore();
    store.getState().setPlaybackMode('simulation');
    store.getState().addSimulationStep(
      {
        targetId: 'flowchart:node:A',
        effect: 'highlight',
        durationMs: 1000,
        caption: '1. Adım: İstek doğrulandı',
      },
      'system',
    );
    store.getState().addSimulationStep(
      {
        targetId: 'flowchart:edge:A->B:0',
        effect: 'flow',
        durationMs: 1000,
        // No caption on step 2 -> caption strip MUST NOT exist in DOM
      },
      'system',
    );
    store.getState().addSimulationStep(
      {
        targetId: 'flowchart:node:B',
        effect: 'glow',
        durationMs: 1000,
        caption: '3. Adım: Yanıt döndürüldü',
      },
      'system',
    );

    const animator = createAnimatorEngine();
    const simulator = createSimulatorEngine();
    const playSpy = vi.spyOn(simulator, 'play');
    const pauseSpy = vi.spyOn(simulator, 'pause');
    const nextSpy = vi.spyOn(simulator, 'next');
    const prevSpy = vi.spyOn(simulator, 'prev');
    const svg = buildTestSvg();

    render(
      <PlaybackDock
        store={store}
        animator={animator}
        simulator={simulator}
        svgRoot={svg}
      />,
    );

    // Initially idle before step 1: counter is 0 / 3 and no caption strip in DOM
    expect(screen.getByTestId('simulation-step-counter')).toHaveTextContent(
      '0 / 3',
    );
    expect(screen.queryByTestId('playback-caption')).toBeNull();

    // Click Oynat -> enters step 1 (1 / 3), shows step 1 caption, button switches to Duraklat
    const playPauseBtn = screen.getByTestId('simulator-play-pause-btn');
    expect(playPauseBtn).toHaveTextContent('Oynat');
    fireEvent.click(playPauseBtn);

    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playPauseBtn).toHaveTextContent('Duraklat');
    expect(screen.getByTestId('simulation-step-counter')).toHaveTextContent(
      '1 / 3',
    );
    expect(screen.getByTestId('playback-caption')).toHaveTextContent(
      '1. Adım: İstek doğrulandı',
    );

    // Click Duraklat -> pauses playback
    fireEvent.click(playPauseBtn);
    expect(pauseSpy).toHaveBeenCalledTimes(1);
    expect(playPauseBtn).toHaveTextContent('Oynat');

    // Click İleri -> advances to step 2 (2 / 3), which has NO caption -> caption element removed from DOM!
    fireEvent.click(screen.getByTestId('simulator-next-btn'));
    expect(nextSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('simulation-step-counter')).toHaveTextContent(
      '2 / 3',
    );
    expect(screen.queryByTestId('playback-caption')).toBeNull();

    // Click İleri -> advances to step 3 (3 / 3) -> caption re-appears!
    fireEvent.click(screen.getByTestId('simulator-next-btn'));
    expect(screen.getByTestId('simulation-step-counter')).toHaveTextContent(
      '3 / 3',
    );
    expect(screen.getByTestId('playback-caption')).toHaveTextContent(
      '3. Adım: Yanıt döndürüldü',
    );

    // Click Geri -> returns to step 2 (2 / 3) -> caption removed again
    fireEvent.click(screen.getByTestId('simulator-prev-btn'));
    expect(prevSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('simulation-step-counter')).toHaveTextContent(
      '2 / 3',
    );
    expect(screen.queryByTestId('playback-caption')).toBeNull();
  });
});
