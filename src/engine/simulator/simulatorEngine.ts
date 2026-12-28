import {
  DATA_ZD_ID_ATTR,
  type SimulatorEngine,
  type SimulatorState,
  type SimulatorStatus,
} from '@/core/contracts';
import type { AnimationEffect, SimulationStep } from '@/core/schema';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Attribute marking the `<style>` element injected into an attached `<svg>` by `ZippySimulatorEngine`.
 */
export const SIMULATOR_STYLE_ATTR = 'data-zd-simulator-style' as const;

/**
 * Attribute placed on the active step's `[data-zd-id]` target element.
 */
export const SIM_ACTIVE_ATTR = 'data-zd-sim-active' as const;

/**
 * Marker tracking `data-zd-anim` attributes owned by the simulator so cleanup is surgical.
 */
export const SIM_ANIM_OWNER_ATTR = 'data-zd-sim-anim' as const;

/**
 * Attribute marking cloned stroke overlay elements used to render flowing balls in simulation.
 */
export const SIM_FLOW_OVERLAY_ATTR = 'data-zd-sim-flow-overlay' as const;

/**
 * Base CSS class placed on the active simulation step target.
 */
export const SIM_ACTIVE_CLASS = 'zd-sim-active' as const;

const ANIM_ACTIVE_ATTR = 'data-zd-anim';

const ALL_SIM_EFFECT_CLASSES: readonly string[] = [
  'zd-sim-flow',
  'zd-sim-pulse',
  'zd-sim-glow',
  'zd-sim-fade',
  'zd-sim-highlight',
  'zd-sim-dash',
];

const STROKE_EFFECTS: ReadonlySet<AnimationEffect> = new Set<AnimationEffect>([
  'flow',
  'dash',
]);

const SIM_KEYFRAMES_BY_EFFECT: Readonly<Record<AnimationEffect, string>> = {
  flow: `@keyframes zd-sim-kf-flow {
  0% { stroke-dashoffset: 20; }
  100% { stroke-dashoffset: 0; }
}`,
  dash: `@keyframes zd-sim-kf-dash {
  0% { stroke-dashoffset: 24; }
  100% { stroke-dashoffset: 0; }
}`,
  pulse: `@keyframes zd-sim-kf-pulse {
  0%, 100% {
    opacity: 1;
    filter: drop-shadow(0 0 2px var(--zd-highlight, #f59e0b));
  }
  50% {
    opacity: 0.72;
    filter: drop-shadow(0 0 12px var(--zd-highlight, #f59e0b));
  }
}`,
  glow: `@keyframes zd-sim-kf-glow {
  0%, 100% {
    filter: drop-shadow(0 0 3px var(--zd-highlight, #f59e0b));
  }
  50% {
    filter: drop-shadow(0 0 13px var(--zd-highlight, #f59e0b))
      drop-shadow(0 0 5px var(--zd-accent, #22d3ee));
  }
}`,
  fade: `@keyframes zd-sim-kf-fade {
  0% { opacity: 0.35; }
  50% { opacity: 1; }
  100% { opacity: 0.85; }
}`,
  highlight: `@keyframes zd-sim-kf-highlight {
  0%, 100% {
    filter: drop-shadow(0 0 4px var(--zd-highlight, #f59e0b));
  }
  50% {
    filter: drop-shadow(0 0 14px var(--zd-highlight, #f59e0b))
      drop-shadow(0 0 4px var(--zd-highlight, #f59e0b));
  }
}`,
};

function escapeCssAttrValue(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '')
    .replace(/\n/g, ' ');
}

function normalizeStepDuration(durationMs: number): number {
  if (!Number.isFinite(durationMs)) {
    return 1200;
  }
  return Math.min(60_000, Math.max(100, Math.round(durationMs)));
}

function normalizeCaption(caption: string | undefined): string | null {
  if (typeof caption !== 'string') {
    return null;
  }
  const trimmed = caption.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function cloneAndSortSteps(steps: readonly SimulationStep[]): SimulationStep[] {
  return steps
    .map((step, index) => ({
      step: {
        ...step,
        durationMs: normalizeStepDuration(step.durationMs),
        ...(step.caption !== undefined ? { caption: step.caption } : {}),
      },
      index,
    }))
    .sort((a, b) => {
      if (a.step.order !== b.step.order) {
        return a.step.order - b.step.order;
      }
      return a.index - b.index;
    })
    .map((entry) => entry.step);
}

function findTargetsByZdId(
  svgRoot: SVGSVGElement,
  targetId: string,
): SVGElement[] {
  const candidates = svgRoot.querySelectorAll<SVGElement>(`[${DATA_ZD_ID_ATTR}]`);
  const matches: SVGElement[] = [];
  for (const el of candidates) {
    if (el.getAttribute(DATA_ZD_ID_ATTR) === targetId) {
      matches.push(el);
    }
  }
  return matches;
}

function buildStepSimulationCss(step: SimulationStep): string {
  const escapedId = escapeCssAttrValue(step.targetId.trim());
  const activeSel = `[${DATA_ZD_ID_ATTR}="${escapedId}"][${SIM_ACTIVE_ATTR}="true"]`;
  const durationMs = normalizeStepDuration(step.durationMs);
  const keyframeBlock = SIM_KEYFRAMES_BY_EFFECT[step.effect];

  const dimRule = `[${DATA_ZD_ID_ATTR}]:not([${SIM_ACTIVE_ATTR}="true"]):not(:has([${SIM_ACTIVE_ATTR}="true"])) {
  opacity: 0.42;
  transition: opacity 180ms ease;
}`;

  if (step.effect === 'flow') {
    const overlaySel = `[${SIM_FLOW_OVERLAY_ATTR}="${escapedId}"]`;
    return [
      keyframeBlock,
      dimRule,
      `${activeSel} {
  opacity: 1;
}`,
      `${overlaySel} {
  fill: none !important;
  stroke: var(--zd-highlight, #f59e0b) !important;
  stroke-width: 7px !important;
  stroke-linecap: round !important;
  stroke-dasharray: 0.1 19.9 !important;
  marker-start: none !important;
  marker-end: none !important;
  pointer-events: none;
  filter: drop-shadow(0 0 4px var(--zd-highlight, #f59e0b));
  animation: zd-sim-kf-flow ${durationMs}ms linear 0ms infinite;
}`,
    ].join('\n\n');
  }

  if (STROKE_EFFECTS.has(step.effect)) {
    const dashArray = '6 6';
    const strokeSel = [
      activeSel,
      `${activeSel} path`,
      `${activeSel} line`,
      `${activeSel} polyline`,
    ].join(',\n');

    return [
      keyframeBlock,
      dimRule,
      `${activeSel} {
  opacity: 1;
  filter: drop-shadow(0 0 8px var(--zd-highlight, #f59e0b));
}`,
      `${strokeSel} {
  stroke-dasharray: ${dashArray};
  stroke: var(--zd-highlight, #f59e0b) !important;
  animation: zd-sim-kf-${step.effect} ${durationMs}ms linear 0ms infinite;
}`,
    ].join('\n\n');
  }

  const shapeStrokeSel = [
    `${activeSel} rect`,
    `${activeSel} polygon`,
    `${activeSel} circle`,
    `${activeSel} ellipse`,
    `${activeSel} path`,
    `${activeSel} line`,
    `${activeSel} polyline`,
    activeSel,
  ].join(',\n');

  return [
    keyframeBlock,
    dimRule,
    `${activeSel} {
  opacity: 1;
  animation: zd-sim-kf-${step.effect} ${durationMs}ms ease-in-out 0ms infinite;
}`,
    `${shapeStrokeSel} {
  stroke: var(--zd-highlight, #f59e0b) !important;
}`,
  ].join('\n\n');
}

/**
 * Ordered step-by-step walkthrough simulation engine (`M3.2`).
 * Targets deterministic `[data-zd-id]` elements exclusively (`R-01`), prevents boundary
 * overflow at first/last steps, and exposes trimmed optional step `activeCaption`.
 */
export class ZippySimulatorEngine implements SimulatorEngine {
  private svgRoot: SVGSVGElement | null = null;

  private steps: SimulationStep[] = [];

  private status: SimulatorStatus = 'idle';

  private currentStepIndex = -1;

  private stepTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly listeners = new Set<(state: SimulatorState) => void>();

  public attach(svgRoot: SVGSVGElement | null): void {
    if (this.svgRoot === svgRoot) {
      return;
    }

    if (this.svgRoot) {
      this.cleanupSvgDom(this.svgRoot);
    }

    this.svgRoot = svgRoot;

    if (!svgRoot) {
      if (this.status === 'playing') {
        this.clearStepTimer();
        this.status = 'paused';
        this.notifyListeners();
      }
      return;
    }

    const activeStep = this.getActiveStep();
    if (activeStep) {
      this.applyStepHighlight(svgRoot, activeStep);
    } else {
      this.cleanupSvgDom(svgRoot);
    }
  }

  public setSteps(steps: readonly SimulationStep[]): void {
    this.clearStepTimer();
    this.steps = cloneAndSortSteps(steps);

    if (this.steps.length === 0) {
      if (this.svgRoot) {
        this.cleanupSvgDom(this.svgRoot);
      }
      const changed = this.status !== 'idle' || this.currentStepIndex !== -1;
      this.status = 'idle';
      this.currentStepIndex = -1;
      if (changed) {
        this.notifyListeners();
      } else {
        this.notifyListeners();
      }
      return;
    }

    if (this.currentStepIndex >= this.steps.length) {
      this.currentStepIndex = this.steps.length - 1;
    }

    if (this.status === 'playing') {
      this.status = 'paused';
    }

    const activeStep = this.getActiveStep();
    if (this.svgRoot) {
      if (activeStep) {
        this.applyStepHighlight(this.svgRoot, activeStep);
      } else {
        this.cleanupSvgDom(this.svgRoot);
      }
    }

    this.notifyListeners();
  }

  public play(): void {
    if (this.steps.length === 0) {
      return;
    }
    if (this.status === 'playing') {
      return;
    }

    this.clearStepTimer();

    if (this.currentStepIndex < 0 || this.status === 'completed') {
      this.currentStepIndex = 0;
    }

    this.status = 'playing';
    this.syncActiveStepDom();
    this.notifyListeners();
    this.scheduleNextStepAdvance();
  }

  public pause(): void {
    if (this.status !== 'playing') {
      return;
    }
    this.clearStepTimer();
    this.status = 'paused';
    this.notifyListeners();
  }

  public next(): void {
    if (this.steps.length === 0) {
      return;
    }

    this.clearStepTimer();

    if (this.currentStepIndex < 0) {
      this.currentStepIndex = 0;
      this.status = 'paused';
      this.syncActiveStepDom();
      this.notifyListeners();
      return;
    }

    if (this.currentStepIndex < this.steps.length - 1) {
      this.currentStepIndex += 1;
      this.status = 'paused';
      this.syncActiveStepDom();
      this.notifyListeners();
      return;
    }

    // Already at last step — clamp without overflowing beyond `steps.length - 1`
    this.currentStepIndex = this.steps.length - 1;
    if (this.status === 'playing') {
      this.status = 'completed';
    }
    this.syncActiveStepDom();
    this.notifyListeners();
  }

  public prev(): void {
    if (this.steps.length === 0 || this.currentStepIndex < 0) {
      return;
    }

    this.clearStepTimer();

    if (this.currentStepIndex > 0) {
      this.currentStepIndex -= 1;
    } else {
      // Already at step 0 — clamp without underflowing to -1
      this.currentStepIndex = 0;
    }

    this.status = 'paused';
    this.syncActiveStepDom();
    this.notifyListeners();
  }

  public goToStep(index: number): void {
    if (this.steps.length === 0 || !Number.isFinite(index)) {
      return;
    }

    this.clearStepTimer();

    const clampedIndex = Math.min(
      this.steps.length - 1,
      Math.max(0, Math.trunc(index)),
    );

    this.currentStepIndex = clampedIndex;
    this.status = 'paused';
    this.syncActiveStepDom();
    this.notifyListeners();
  }

  public reset(): void {
    this.clearStepTimer();
    if (this.svgRoot) {
      this.cleanupSvgDom(this.svgRoot);
    }
    this.status = 'idle';
    this.currentStepIndex = -1;
    this.notifyListeners();
  }

  public getState(): SimulatorState {
    const currentStep = this.getActiveStep();
    return {
      status: this.status,
      currentStepIndex: this.currentStepIndex,
      totalSteps: this.steps.length,
      currentStep: currentStep ? { ...currentStep } : null,
      activeCaption: normalizeCaption(currentStep?.caption),
    };
  }

  public subscribe(listener: (state: SimulatorState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public dispose(): void {
    this.reset();
    this.svgRoot = null;
    this.steps = [];
    this.listeners.clear();
  }

  private getActiveStep(): SimulationStep | null {
    if (
      this.currentStepIndex < 0 ||
      this.currentStepIndex >= this.steps.length
    ) {
      return null;
    }
    return this.steps[this.currentStepIndex] ?? null;
  }

  private scheduleNextStepAdvance(): void {
    this.clearStepTimer();
    if (this.status !== 'playing') {
      return;
    }

    const activeStep = this.getActiveStep();
    if (!activeStep) {
      this.status = 'idle';
      this.currentStepIndex = -1;
      this.notifyListeners();
      return;
    }

    const durationMs = normalizeStepDuration(activeStep.durationMs);
    this.stepTimer = setTimeout(() => {
      this.stepTimer = null;
      if (this.status !== 'playing') {
        return;
      }

      if (this.currentStepIndex < this.steps.length - 1) {
        this.currentStepIndex += 1;
        this.syncActiveStepDom();
        this.notifyListeners();
        this.scheduleNextStepAdvance();
      } else {
        this.status = 'completed';
        this.notifyListeners();
      }
    }, durationMs);
  }

  private syncActiveStepDom(): void {
    if (!this.svgRoot) {
      return;
    }
    const activeStep = this.getActiveStep();
    if (!activeStep) {
      this.cleanupSvgDom(this.svgRoot);
      return;
    }
    this.applyStepHighlight(this.svgRoot, activeStep);
  }

  private applyStepHighlight(
    svgRoot: SVGSVGElement,
    step: SimulationStep,
  ): void {
    this.cleanupSvgDom(svgRoot);

    const trimmedTargetId = step.targetId.trim();
    if (!trimmedTargetId) {
      return;
    }

    const targets = findTargetsByZdId(svgRoot, trimmedTargetId);
    if (targets.length === 0) {
      return;
    }

    const doc = svgRoot.ownerDocument;
    const isSvgContainer = svgRoot.tagName.toLowerCase() === 'svg';
    const styleEl = isSvgContainer
      ? doc.createElementNS(SVG_NS, 'style')
      : doc.createElement('style');
    styleEl.setAttribute(SIMULATOR_STYLE_ATTR, 'true');
    styleEl.textContent = buildStepSimulationCss(step);
    svgRoot.insertBefore(styleEl, svgRoot.firstChild);

    for (const target of targets) {
      target.setAttribute(SIM_ACTIVE_ATTR, 'true');
      target.classList.add(SIM_ACTIVE_CLASS, `zd-sim-${step.effect}`);

      if (!target.hasAttribute(ANIM_ACTIVE_ATTR)) {
        target.setAttribute(ANIM_ACTIVE_ATTR, step.effect);
        target.setAttribute(SIM_ANIM_OWNER_ATTR, 'true');
      }

      if (step.effect === 'flow') {
        this.injectFlowBallOverlays(doc, target, trimmedTargetId);
      } else if (STROKE_EFFECTS.has(step.effect)) {
        const strokeChildren = target.querySelectorAll<SVGElement>(
          'path, line, polyline',
        );
        for (const child of strokeChildren) {
          if (!child.hasAttribute(ANIM_ACTIVE_ATTR)) {
            child.setAttribute(ANIM_ACTIVE_ATTR, step.effect);
            child.setAttribute(SIM_ANIM_OWNER_ATTR, 'true');
          }
        }
      }
    }
  }

  private injectFlowBallOverlays(
    doc: Document,
    target: SVGElement,
    targetId: string,
  ): void {
    const tag = target.tagName.toLowerCase();
    const isGeometry =
      tag === 'path' ||
      tag === 'line' ||
      tag === 'polyline' ||
      tag === 'rect' ||
      tag === 'polygon' ||
      tag === 'circle' ||
      tag === 'ellipse';

    const geometries: SVGElement[] = isGeometry
      ? [target]
      : Array.from(
          target.querySelectorAll<SVGElement>(
            'path, line, polyline, rect, polygon, circle, ellipse',
          ),
        ).filter((el) => !el.hasAttribute('data-zd-hit-target'));

    const geomAttrs = [
      'd',
      'x1',
      'y1',
      'x2',
      'y2',
      'points',
      'x',
      'y',
      'width',
      'height',
      'rx',
      'ry',
      'cx',
      'cy',
      'r',
      'transform',
    ];

    for (const geom of geometries) {
      const parent = geom.parentNode;
      if (!parent) {
        continue;
      }
      const overlay = doc.createElementNS(SVG_NS, geom.tagName.toLowerCase());
      for (const attr of geomAttrs) {
        const val = geom.getAttribute(attr);
        if (val !== null) {
          overlay.setAttribute(attr, val);
        }
      }
      overlay.setAttribute(SIM_FLOW_OVERLAY_ATTR, targetId);
      overlay.setAttribute('aria-hidden', 'true');
      parent.insertBefore(overlay, geom.nextSibling);
    }
  }

  private cleanupSvgDom(svgRoot: SVGSVGElement): void {
    const flowOverlays = svgRoot.querySelectorAll(`[${SIM_FLOW_OVERLAY_ATTR}]`);
    for (const overlay of flowOverlays) {
      overlay.parentNode?.removeChild(overlay);
    }

    const styles = svgRoot.querySelectorAll(`[${SIMULATOR_STYLE_ATTR}]`);
    for (const styleNode of styles) {
      styleNode.parentNode?.removeChild(styleNode);
    }

    const activeTargets = svgRoot.querySelectorAll<SVGElement>(
      `[${SIM_ACTIVE_ATTR}], .${SIM_ACTIVE_CLASS}`,
    );
    for (const el of activeTargets) {
      el.removeAttribute(SIM_ACTIVE_ATTR);
      el.classList.remove(SIM_ACTIVE_CLASS, ...ALL_SIM_EFFECT_CLASSES);
    }

    const ownedAnimNodes = svgRoot.querySelectorAll<SVGElement>(
      `[${SIM_ANIM_OWNER_ATTR}]`,
    );
    for (const el of ownedAnimNodes) {
      el.removeAttribute(SIM_ANIM_OWNER_ATTR);
      el.removeAttribute(ANIM_ACTIVE_ATTR);
    }
  }

  private clearStepTimer(): void {
    if (this.stepTimer !== null) {
      clearTimeout(this.stepTimer);
      this.stepTimer = null;
    }
  }

  private notifyListeners(): void {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}

export function createSimulatorEngine(): SimulatorEngine {
  return new ZippySimulatorEngine();
}

export const defaultSimulatorEngine: SimulatorEngine = createSimulatorEngine();
