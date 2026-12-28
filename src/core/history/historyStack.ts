import type { HistorySnapshot, HistoryStack } from '@/core/contracts';
import type {
  AnimationConfig,
  AnimationRule,
  SimulationStep,
} from '@/core/schema';

/**
 * Default maximum number of valid diagram snapshots retained in memory.
 */
export const DEFAULT_MAX_HISTORY_SIZE = 50 as const;

/**
 * Configuration options for `DiagramHistoryStack` / `createHistoryStack`.
 */
export interface HistoryStackOptions {
  readonly maxSize?: number;
}

function cloneAnimationRule(rule: AnimationRule): AnimationRule {
  return Object.freeze({
    id: rule.id,
    targetId: rule.targetId,
    effect: rule.effect,
    durationMs: rule.durationMs,
    delayMs: rule.delayMs,
    iterationCount: rule.iterationCount,
    ...(rule.color !== undefined ? { color: rule.color } : {}),
    enabled: rule.enabled,
  });
}

/**
 * Creates a deep-cloned, runtime-frozen copy of `AnimationConfig`.
 */
export function cloneAnimationConfig(config: AnimationConfig): AnimationConfig {
  const clonedRules: AnimationRule[] = config.rules.map(cloneAnimationRule);
  Object.freeze(clonedRules);
  return Object.freeze({
    autoRun: config.autoRun,
    globalSpeed: config.globalSpeed,
    rules: clonedRules,
  });
}

function cloneSimulationStep(step: SimulationStep): SimulationStep {
  return Object.freeze({
    id: step.id,
    order: step.order,
    targetId: step.targetId,
    effect: step.effect,
    durationMs: step.durationMs,
    ...(step.caption !== undefined ? { caption: step.caption } : {}),
  });
}

/**
 * Creates a deep-cloned, runtime-frozen copy of `SimulationStep[]`.
 */
export function cloneSimulationSteps(
  steps: readonly SimulationStep[],
): SimulationStep[] {
  const clonedSteps: SimulationStep[] = steps.map(cloneSimulationStep);
  Object.freeze(clonedSteps);
  return clonedSteps;
}

/**
 * Creates a deep-cloned, immutable `HistorySnapshot`.
 */
export function cloneHistorySnapshot(
  snapshot: HistorySnapshot,
): HistorySnapshot {
  return Object.freeze({
    mermaidSource: snapshot.mermaidSource,
    diagramType: snapshot.diagramType,
    themeId: snapshot.themeId,
    animation: cloneAnimationConfig(snapshot.animation),
    simulationSteps: cloneSimulationSteps(snapshot.simulationSteps),
    timestamp: snapshot.timestamp,
    source: snapshot.source,
  });
}

function areAnimationRulesEqual(a: AnimationRule, b: AnimationRule): boolean {
  return (
    a.id === b.id &&
    a.targetId === b.targetId &&
    a.effect === b.effect &&
    a.durationMs === b.durationMs &&
    a.delayMs === b.delayMs &&
    a.iterationCount === b.iterationCount &&
    a.color === b.color &&
    a.enabled === b.enabled
  );
}

function areAnimationConfigsEqual(
  a: AnimationConfig,
  b: AnimationConfig,
): boolean {
  if (
    a.autoRun !== b.autoRun ||
    a.globalSpeed !== b.globalSpeed ||
    a.rules.length !== b.rules.length
  ) {
    return false;
  }

  for (let i = 0; i < a.rules.length; i += 1) {
    const ruleA = a.rules[i];
    const ruleB = b.rules[i];
    if (!ruleA || !ruleB || !areAnimationRulesEqual(ruleA, ruleB)) {
      return false;
    }
  }

  return true;
}

function areSimulationStepsEqual(
  a: readonly SimulationStep[],
  b: readonly SimulationStep[],
): boolean {
  if (a.length !== b.length) {
    return false;
  }

  for (let i = 0; i < a.length; i += 1) {
    const stepA = a[i];
    const stepB = b[i];
    if (
      !stepA ||
      !stepB ||
      stepA.id !== stepB.id ||
      stepA.order !== stepB.order ||
      stepA.targetId !== stepB.targetId ||
      stepA.effect !== stepB.effect ||
      stepA.durationMs !== stepB.durationMs ||
      stepA.caption !== stepB.caption
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Compares diagram content fields of two snapshots to suppress consecutive
 * duplicate history entries during bidirectional sync (`R-02`).
 */
export function areSnapshotsEquivalent(
  a: HistorySnapshot,
  b: HistorySnapshot,
): boolean {
  return (
    a.mermaidSource === b.mermaidSource &&
    a.diagramType === b.diagramType &&
    a.themeId === b.themeId &&
    areAnimationConfigsEqual(a.animation, b.animation) &&
    areSimulationStepsEqual(a.simulationSteps, b.simulationSteps)
  );
}

/**
 * Bounded Undo/Redo stack storing only known-valid diagram snapshots (`M1.2`, `R-02`, Rule 6).
 */
export class DiagramHistoryStack implements HistoryStack {
  private entries: HistorySnapshot[] = [];
  private cursor = -1;
  private readonly maxSize: number;

  public constructor(options?: HistoryStackOptions) {
    const requestedSize = options?.maxSize ?? DEFAULT_MAX_HISTORY_SIZE;
    if (!Number.isFinite(requestedSize) || requestedSize < 1) {
      throw new RangeError(
        'HistoryStack maxSize must be a finite positive integer (>= 1).',
      );
    }
    this.maxSize = Math.floor(requestedSize);
  }

  public push(snapshot: HistorySnapshot): void {
    const currentSnapshot =
      this.cursor >= 0 ? this.entries[this.cursor] : undefined;
    if (currentSnapshot && areSnapshotsEquivalent(currentSnapshot, snapshot)) {
      return;
    }

    if (this.cursor < this.entries.length - 1) {
      this.entries = this.entries.slice(0, this.cursor + 1);
    }

    this.entries.push(cloneHistorySnapshot(snapshot));

    if (this.entries.length > this.maxSize) {
      const overflow = this.entries.length - this.maxSize;
      this.entries.splice(0, overflow);
    }

    this.cursor = this.entries.length - 1;
  }

  public current(): HistorySnapshot | null {
    if (this.cursor < 0 || this.cursor >= this.entries.length) {
      return null;
    }
    const snapshot = this.entries[this.cursor];
    return snapshot ? cloneHistorySnapshot(snapshot) : null;
  }

  public undo(): HistorySnapshot | null {
    if (!this.canUndo()) {
      return null;
    }
    this.cursor -= 1;
    const snapshot = this.entries[this.cursor];
    return snapshot ? cloneHistorySnapshot(snapshot) : null;
  }

  public redo(): HistorySnapshot | null {
    if (!this.canRedo()) {
      return null;
    }
    this.cursor += 1;
    const snapshot = this.entries[this.cursor];
    return snapshot ? cloneHistorySnapshot(snapshot) : null;
  }

  public canUndo(): boolean {
    return this.cursor > 0;
  }

  public canRedo(): boolean {
    return this.cursor >= 0 && this.cursor < this.entries.length - 1;
  }

  public size(): number {
    return this.entries.length;
  }

  public clear(): void {
    this.entries = [];
    this.cursor = -1;
  }
}

/**
 * Factory creating a bounded valid-render `HistoryStack` (`default maxSize = 50`).
 */
export function createHistoryStack(
  options?: HistoryStackOptions,
): HistoryStack {
  return new DiagramHistoryStack(options);
}
