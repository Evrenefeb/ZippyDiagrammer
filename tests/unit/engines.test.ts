// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DATA_ZD_ID_ATTR,
  type AnimatorState,
  type SimulatorState,
} from '@/core/contracts';
import type { AnimationConfig, SimulationStep } from '@/core/schema';
import {
  ANIMATOR_STYLE_ATTR,
  ANIM_ACTIVE_ATTR,
  ANIM_BASE_CLASS,
  createAnimatorEngine,
} from '@/engine/animator';
import {
  SIMULATOR_STYLE_ATTR,
  SIM_ACTIVE_ATTR,
  SIM_ACTIVE_CLASS,
  createSimulatorEngine,
} from '@/engine/simulator';

const SVG_NS = 'http://www.w3.org/2000/svg';

function buildMockSvg(randomSuffix: number): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('id', `mermaid-random-${randomSuffix}`);

  const nodeA = document.createElementNS(SVG_NS, 'g');
  nodeA.setAttribute('id', `flowchart-A-${randomSuffix}`);
  nodeA.setAttribute('class', 'node default');
  nodeA.setAttribute(DATA_ZD_ID_ATTR, 'flowchart:node:A');
  const rectA = document.createElementNS(SVG_NS, 'rect');
  nodeA.appendChild(rectA);

  const nodeB = document.createElementNS(SVG_NS, 'g');
  nodeB.setAttribute('id', `flowchart-B-${randomSuffix * 7}`);
  nodeB.setAttribute('class', 'node default');
  nodeB.setAttribute(DATA_ZD_ID_ATTR, 'flowchart:node:B');
  const rectB = document.createElementNS(SVG_NS, 'rect');
  nodeB.appendChild(rectB);

  const edgeGroup = document.createElementNS(SVG_NS, 'g');
  edgeGroup.setAttribute('id', `L-A-B-${randomSuffix}`);
  edgeGroup.setAttribute('class', 'edgePath');
  edgeGroup.setAttribute(DATA_ZD_ID_ATTR, 'flowchart:edge:A->B:0');
  const edgePath = document.createElementNS(SVG_NS, 'path');
  edgePath.setAttribute('class', 'flowchart-link');
  edgeGroup.appendChild(edgePath);

  svg.appendChild(nodeA);
  svg.appendChild(nodeB);
  svg.appendChild(edgeGroup);

  return svg;
}

describe('M3.1 — ZippyAnimatorEngine (Auto-Run & Manual SVG DOM Animator)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('targets deterministic data-zd-id elements for flow, pulse, and glow effects (R-01)', () => {
    const engine = createAnimatorEngine();
    const svg = buildMockSvg(4921);

    const config: AnimationConfig = {
      autoRun: false,
      globalSpeed: 1,
      rules: [
        {
          id: 'r-flow',
          targetId: 'flowchart:edge:A->B:0',
          effect: 'flow',
          durationMs: 1200,
          delayMs: 0,
          iterationCount: 'infinite',
          enabled: true,
        },
        {
          id: 'r-pulse',
          targetId: 'flowchart:node:A',
          effect: 'pulse',
          durationMs: 1000,
          delayMs: 0,
          iterationCount: 'infinite',
          enabled: true,
        },
        {
          id: 'r-glow',
          targetId: 'flowchart:node:B',
          effect: 'glow',
          durationMs: 1500,
          delayMs: 100,
          iterationCount: 'infinite',
          color: '#22d3ee',
          enabled: true,
        },
      ],
    };

    engine.attach(svg);
    engine.configure(config);
    expect(engine.getState().status).toBe('idle');

    engine.run();

    expect(engine.getState()).toEqual({
      status: 'running',
      autoRun: false,
      activeRuleCount: 3,
    });

    const styleEl = svg.querySelector(`[${ANIMATOR_STYLE_ATTR}="true"]`);
    expect(styleEl).not.toBeNull();
    const cssText = styleEl?.textContent ?? '';
    expect(cssText).toContain('@keyframes zd-anim-flow');
    expect(cssText).toContain('@keyframes zd-anim-pulse');
    expect(cssText).toContain('@keyframes zd-anim-glow');
    expect(cssText).toContain('[data-zd-id="flowchart:edge:A->B:0"]');
    expect(cssText).not.toContain('flowchart-A-4921');
    expect(cssText.toLowerCase()).not.toContain('<script');

    const nodeA = svg.querySelector('[data-zd-id="flowchart:node:A"]');
    const nodeB = svg.querySelector('[data-zd-id="flowchart:node:B"]');
    const edge = svg.querySelector('[data-zd-id="flowchart:edge:A->B:0"]');
    const edgePath = edge?.querySelector('path');

    expect(nodeA?.getAttribute(ANIM_ACTIVE_ATTR)).toBe('pulse');
    expect(nodeA?.classList.contains('zd-anim-pulse')).toBe(true);
    expect(nodeA?.classList.contains('node')).toBe(true);

    expect(nodeB?.getAttribute(ANIM_ACTIVE_ATTR)).toBe('glow');
    expect(nodeB?.classList.contains('zd-anim-glow')).toBe(true);

    expect(edge?.getAttribute(ANIM_ACTIVE_ATTR)).toBe('flow');
    expect(edgePath?.getAttribute(ANIM_ACTIVE_ATTR)).toBe('flow');
    expect(edgePath?.classList.contains('zd-anim-flow')).toBe(true);
  });

  it('cleans up classes, attributes, and <style> automatically after one-shot Run when Auto-Run is off', () => {
    const engine = createAnimatorEngine();
    const svg = buildMockSvg(101);
    const states: AnimatorState[] = [];
    engine.subscribe((state) => states.push(state));

    engine.attach(svg);
    engine.configure({
      autoRun: false,
      globalSpeed: 2, // 1000ms / 2 = 500ms effective duration
      rules: [
        {
          id: 'r1',
          targetId: 'flowchart:node:A',
          effect: 'pulse',
          durationMs: 1000,
          delayMs: 100, // 100ms / 2 = 50ms effective delay -> 550ms total
          iterationCount: 'infinite',
          enabled: true,
        },
      ],
    });

    engine.run();
    expect(engine.getState().status).toBe('running');
    expect(svg.querySelector(`[${ANIMATOR_STYLE_ATTR}]`)).not.toBeNull();

    vi.advanceTimersByTime(549);
    expect(engine.getState().status).toBe('running');

    vi.advanceTimersByTime(1);
    expect(engine.getState().status).toBe('idle');
    expect(engine.getState().activeRuleCount).toBe(0);
    expect(svg.querySelector(`[${ANIMATOR_STYLE_ATTR}]`)).toBeNull();
    expect(svg.querySelectorAll(`[${ANIM_ACTIVE_ATTR}]`).length).toBe(0);
    expect(svg.querySelectorAll(`.${ANIM_BASE_CLASS}`).length).toBe(0);
    expect(states.at(-1)?.status).toBe('idle');
  });

  it('runs continuously across SVG re-renders when Auto-Run is enabled and cleans up immediately when disabled', () => {
    const engine = createAnimatorEngine();
    const firstSvg = buildMockSvg(111);

    engine.configure({
      autoRun: true,
      globalSpeed: 1,
      rules: [
        {
          id: 'r-flow',
          targetId: 'flowchart:edge:A->B:0',
          effect: 'flow',
          durationMs: 1000,
          delayMs: 0,
          iterationCount: 'infinite',
          enabled: true,
        },
      ],
    });

    engine.attach(firstSvg);
    expect(engine.getState()).toEqual({
      status: 'running',
      autoRun: true,
      activeRuleCount: 1,
    });

    // Should keep running indefinitely without timing out
    vi.advanceTimersByTime(10_000);
    expect(engine.getState().status).toBe('running');
    expect(firstSvg.querySelector(`[${ANIMATOR_STYLE_ATTR}]`)?.textContent).toContain(
      'infinite',
    );

    // Simulate Mermaid re-render with brand-new random DOM IDs
    const secondSvg = buildMockSvg(99999);
    engine.attach(secondSvg);

    // Previous SVG cleaned up; new SVG automatically animated
    expect(firstSvg.querySelector(`[${ANIMATOR_STYLE_ATTR}]`)).toBeNull();
    expect(firstSvg.querySelectorAll(`[${ANIM_ACTIVE_ATTR}]`).length).toBe(0);
    expect(secondSvg.querySelector(`[${ANIMATOR_STYLE_ATTR}]`)).not.toBeNull();
    expect(
      secondSvg
        .querySelector('[data-zd-id="flowchart:edge:A->B:0"]')
        ?.getAttribute(ANIM_ACTIVE_ATTR),
    ).toBe('flow');

    // Toggle Auto-Run off -> immediate full cleanup
    engine.setAutoRun(false);
    expect(engine.getState()).toEqual({
      status: 'idle',
      autoRun: false,
      activeRuleCount: 0,
    });
    expect(secondSvg.querySelector(`[${ANIMATOR_STYLE_ATTR}]`)).toBeNull();
    expect(secondSvg.querySelectorAll(`[${ANIM_ACTIVE_ATTR}]`).length).toBe(0);
    expect(secondSvg.querySelectorAll(`.${ANIM_BASE_CLASS}`).length).toBe(0);
  });

  it('composes multiple effects on the same target and rejects unsafe CSS injection tokens (R-03, R-04)', () => {
    const engine = createAnimatorEngine();

    const css = engine.generateCss(
      {
        autoRun: true,
        globalSpeed: 1,
        rules: [
          {
            id: 'r-pulse',
            targetId: 'flowchart:node:A',
            effect: 'pulse',
            durationMs: 1200,
            delayMs: 0,
            iterationCount: 'infinite',
            enabled: true,
          },
          {
            id: 'r-glow',
            targetId: 'flowchart:node:A',
            effect: 'glow',
            durationMs: 1800,
            delayMs: 0,
            iterationCount: 'infinite',
            color: '#ff00ff; } </style><script>alert(1)</script>',
            enabled: true,
          },
          {
            id: 'r-disabled',
            targetId: 'flowchart:node:B',
            effect: 'fade',
            durationMs: 1000,
            delayMs: 0,
            iterationCount: 'infinite',
            enabled: false,
          },
        ],
      },
      { scopeSelector: '.zd-canvas-scope;<script>' },
    );

    expect(css.combinedCss).toContain('zd-anim-pulse 1200ms');
    expect(css.combinedCss).toContain('zd-anim-glow 1800ms');
    expect(css.combinedCss).not.toContain('zd-anim-fade');
    expect(css.combinedCss).not.toContain('<script>');
    expect(css.combinedCss).not.toContain('</style>');
  });
});

describe('M3.2 — ZippySimulatorEngine (Step-by-Step Simulation & Captions)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const sampleSteps: readonly SimulationStep[] = [
    {
      id: 's-2',
      order: 1,
      targetId: 'flowchart:edge:A->B:0',
      effect: 'flow',
      durationMs: 400,
      caption: '   ', // blank/whitespace -> should normalize to null
    },
    {
      id: 's-1',
      order: 0,
      targetId: 'flowchart:node:A',
      effect: 'highlight',
      durationMs: 300,
      caption: '  Kullanıcı isteği başlatır  ',
    },
    {
      id: 's-3',
      order: 2,
      targetId: 'flowchart:node:B',
      effect: 'pulse',
      durationMs: 500,
    },
  ];

  it('sorts steps by order, highlights deterministic data-zd-id targets, and normalizes optional captions (R-01)', () => {
    const sim = createSimulatorEngine();
    const svg = buildMockSvg(731);

    sim.attach(svg);
    sim.setSteps(sampleSteps);

    expect(sim.getState()).toEqual({
      status: 'idle',
      currentStepIndex: -1,
      totalSteps: 3,
      currentStep: null,
      activeCaption: null,
    });

    // Advance to first step (order 0 -> s-1)
    sim.next();
    expect(sim.getState().status).toBe('paused');
    expect(sim.getState().currentStepIndex).toBe(0);
    expect(sim.getState().currentStep?.id).toBe('s-1');
    expect(sim.getState().activeCaption).toBe('Kullanıcı isteği başlatır');

    const nodeA = svg.querySelector('[data-zd-id="flowchart:node:A"]');
    const nodeB = svg.querySelector('[data-zd-id="flowchart:node:B"]');
    expect(nodeA?.getAttribute(SIM_ACTIVE_ATTR)).toBe('true');
    expect(nodeA?.classList.contains(SIM_ACTIVE_CLASS)).toBe(true);
    expect(nodeB?.getAttribute(SIM_ACTIVE_ATTR)).toBeNull();
    expect(svg.querySelector(`[${SIMULATOR_STYLE_ATTR}="true"]`)).not.toBeNull();

    // Advance to second step (order 1 -> s-2, whitespace caption -> null)
    sim.next();
    expect(sim.getState().currentStepIndex).toBe(1);
    expect(sim.getState().currentStep?.id).toBe('s-2');
    expect(sim.getState().activeCaption).toBeNull();
    expect(nodeA?.getAttribute(SIM_ACTIVE_ATTR)).toBeNull();
    const edge = svg.querySelector('[data-zd-id="flowchart:edge:A->B:0"]');
    expect(edge?.getAttribute(SIM_ACTIVE_ATTR)).toBe('true');

    // Advance to third step (order 2 -> s-3, omitted caption -> null)
    sim.next();
    expect(sim.getState().currentStepIndex).toBe(2);
    expect(sim.getState().activeCaption).toBeNull();
    expect(nodeB?.getAttribute(SIM_ACTIVE_ATTR)).toBe('true');
  });

  it('prevents boundary overflow on prev(), next(), and goToStep(index)', () => {
    const sim = createSimulatorEngine();
    const svg = buildMockSvg(88);
    sim.attach(svg);
    sim.setSteps(sampleSteps);

    // prev() while idle (-1) stays idle at -1
    sim.prev();
    expect(sim.getState().currentStepIndex).toBe(-1);
    expect(sim.getState().status).toBe('idle');

    // goToStep(-50) clamps to 0
    sim.goToStep(-50);
    expect(sim.getState().currentStepIndex).toBe(0);

    // prev() at step 0 clamps to 0 (no underflow)
    sim.prev();
    expect(sim.getState().currentStepIndex).toBe(0);

    // goToStep(999) clamps to last step (index 2)
    sim.goToStep(999);
    expect(sim.getState().currentStepIndex).toBe(2);

    // next() at last step clamps to last step (index 2, no overflow)
    sim.next();
    expect(sim.getState().currentStepIndex).toBe(2);
  });

  it('supports play(), pause(), resume, completion, replay, and full DOM cleanup on reset()', () => {
    const sim = createSimulatorEngine();
    const svg = buildMockSvg(512);
    const states: SimulatorState[] = [];
    sim.subscribe((state) => states.push(state));

    sim.attach(svg);
    sim.setSteps(sampleSteps);

    // Start playback -> immediately on step 0 (300ms)
    sim.play();
    expect(sim.getState().status).toBe('playing');
    expect(sim.getState().currentStepIndex).toBe(0);

    // Advance 300ms -> moves to step 1 (400ms)
    vi.advanceTimersByTime(300);
    expect(sim.getState().currentStepIndex).toBe(1);
    expect(sim.getState().status).toBe('playing');

    // Pause mid-flight -> stops timer while keeping step 1 highlighted
    sim.pause();
    expect(sim.getState().status).toBe('paused');
    vi.advanceTimersByTime(2000);
    expect(sim.getState().currentStepIndex).toBe(1);

    // Resume play() from step 1 -> after 400ms moves to step 2 (500ms)
    sim.play();
    expect(sim.getState().status).toBe('playing');
    vi.advanceTimersByTime(400);
    expect(sim.getState().currentStepIndex).toBe(2);

    // After final step duration (500ms) -> transitions to 'completed' at index 2
    vi.advanceTimersByTime(500);
    expect(sim.getState().status).toBe('completed');
    expect(sim.getState().currentStepIndex).toBe(2);

    // Calling play() when completed restarts cleanly from step 0
    sim.play();
    expect(sim.getState().status).toBe('playing');
    expect(sim.getState().currentStepIndex).toBe(0);

    // reset() restores idle state (-1) and removes all injected simulator styles/attributes/classes
    sim.reset();
    expect(sim.getState()).toEqual({
      status: 'idle',
      currentStepIndex: -1,
      totalSteps: 3,
      currentStep: null,
      activeCaption: null,
    });
    expect(svg.querySelector(`[${SIMULATOR_STYLE_ATTR}]`)).toBeNull();
    expect(svg.querySelectorAll(`[${SIM_ACTIVE_ATTR}]`).length).toBe(0);
    expect(svg.querySelectorAll(`.${SIM_ACTIVE_CLASS}`).length).toBe(0);
    expect(states.at(-1)?.status).toBe('idle');
  });

  it('re-applies active step highlight deterministically across SVG re-renders with new Mermaid IDs', () => {
    const sim = createSimulatorEngine();
    const firstSvg = buildMockSvg(10);
    sim.attach(firstSvg);
    sim.setSteps(sampleSteps);
    sim.goToStep(0);

    expect(
      firstSvg
        .querySelector('[data-zd-id="flowchart:node:A"]')
        ?.getAttribute(SIM_ACTIVE_ATTR),
    ).toBe('true');

    const secondSvg = buildMockSvg(9999);
    sim.attach(secondSvg);

    expect(firstSvg.querySelector(`[${SIMULATOR_STYLE_ATTR}]`)).toBeNull();
    expect(firstSvg.querySelectorAll(`[${SIM_ACTIVE_ATTR}]`).length).toBe(0);
    expect(
      secondSvg
        .querySelector('[data-zd-id="flowchart:node:A"]')
        ?.getAttribute(SIM_ACTIVE_ATTR),
    ).toBe('true');
  });
});
