import type {
  AnimationConfig,
  SimulationStep,
  ThemeDefinition,
  ThemePresetId,
  ThemeTokens,
} from '@/core/schema';

/**
 * Runtime status of the continuous SVG DOM `AnimatorEngine` (`M3.1`).
 */
export type AnimatorStatus = 'idle' | 'running' | 'paused';

export interface AnimatorState {
  readonly status: AnimatorStatus;
  readonly autoRun: boolean;
  readonly activeRuleCount: number;
}

/**
 * Pure CSS `@keyframes` output generated from `AnimationConfig`.
 * Reused by `M4.3` (`svgExporter.ts`) to produce `<script>`-free animated Obsidian SVGs (`R-03`).
 */
export interface GeneratedCssAnimation {
  readonly keyframesCss: string;
  readonly rulesCss: string;
  readonly combinedCss: string;
}

/**
 * Auto-Run / continuous SVG DOM animation engine contract (`M3.1`).
 * Targets `[data-zd-id="..."]` exclusively (`R-01`).
 */
export interface AnimatorEngine {
  attach(svgRoot: SVGSVGElement | null): void;
  configure(config: AnimationConfig): void;
  run(): void;
  stop(): void;
  setAutoRun(autoRun: boolean): void;
  generateCss(
    config: AnimationConfig,
    options?: { readonly scopeSelector?: string },
  ): GeneratedCssAnimation;
  getState(): AnimatorState;
  subscribe(listener: (state: AnimatorState) => void): () => void;
  dispose(): void;
}

/**
 * Runtime status of the step-by-step `SimulatorEngine` (`M3.2`).
 */
export type SimulatorStatus = 'idle' | 'playing' | 'paused' | 'completed';

export interface SimulatorState {
  readonly status: SimulatorStatus;
  /** `-1` when idle/reset; `0..totalSteps - 1` when positioned on a step. */
  readonly currentStepIndex: number;
  readonly totalSteps: number;
  readonly currentStep: SimulationStep | null;
  /** Trimmed non-empty step caption, or `null` when absent so UI takes zero extra space. */
  readonly activeCaption: string | null;
}

/**
 * Ordered step-by-step walkthrough simulation engine contract (`M3.2`).
 * Targets `[data-zd-id="..."]` exclusively (`R-01`).
 */
export interface SimulatorEngine {
  attach(svgRoot: SVGSVGElement | null): void;
  setSteps(steps: readonly SimulationStep[]): void;
  play(): void;
  pause(): void;
  next(): void;
  prev(): void;
  goToStep(index: number): void;
  reset(): void;
  getState(): SimulatorState;
  subscribe(listener: (state: SimulatorState) => void): () => void;
  dispose(): void;
}

/**
 * Token -> `--zd-*` CSS custom property & scoped `customCSS` theme engine contract (`M2.5`).
 */
export interface ThemeEngine {
  getBuiltInPresets(): readonly ThemeDefinition[];
  getPresetById(id: ThemePresetId): ThemeDefinition;
  tokensToCssVariables(tokens: ThemeTokens): Readonly<Record<string, string>>;
  /**
   * Produces CSS rules (variables + `customCSS`) strictly scoped under `scopeSelector`
   * (defaults to `.zd-canvas-scope` per `R-04`).
   */
  buildScopedThemeCss(theme: ThemeDefinition, scopeSelector?: string): string;
  applyThemeToContainer(container: HTMLElement, theme: ThemeDefinition): void;
}
