import {
  DATA_ZD_ID_ATTR,
  type AnimatorEngine,
  type AnimatorState,
  type AnimatorStatus,
  type GeneratedCssAnimation,
} from '@/core/contracts';
import {
  CssColorTokenSchema,
  type AnimationConfig,
  type AnimationEffect,
  type AnimationRule,
} from '@/core/schema';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Attribute marking the `<style>` element injected into an attached `<svg>` by `ZippyAnimatorEngine`.
 */
export const ANIMATOR_STYLE_ATTR = 'data-zd-animator-style' as const;

/**
 * Attribute placed on actively animated `[data-zd-id]` elements (and stroke descendants)
 * so canvas theme rules yield `stroke-dasharray` during `flow` / `dash` playback.
 */
export const ANIM_ACTIVE_ATTR = 'data-zd-anim' as const;

/**
 * Attribute marking cloned stroke overlay elements used to render flowing balls (`flow`).
 */
export const ANIM_FLOW_OVERLAY_ATTR = 'data-zd-flow-overlay' as const;

/**
 * Base CSS class added to animated SVG targets while `AnimatorEngine` is running.
 */
export const ANIM_BASE_CLASS = 'zd-anim-active' as const;

const ALL_EFFECT_CLASSES: readonly string[] = [
  'zd-anim-flow',
  'zd-anim-pulse',
  'zd-anim-glow',
  'zd-anim-fade',
  'zd-anim-highlight',
  'zd-anim-dash',
];

const STROKE_EFFECTS: ReadonlySet<AnimationEffect> = new Set<AnimationEffect>([
  'flow',
  'dash',
]);

const UNSAFE_SELECTOR_CHARS = /[;{}<>\\]/g;

export interface GenerateCssOptions {
  readonly scopeSelector?: string;
  /**
   * Internal flag used by manual one-shot `run()` when `autoRun` is disabled:
   * converts `'infinite'` rule iterations into `'1'` so playback completes cleanly.
   */
  readonly oneShotInfiniteRules?: boolean;
}

const KEYFRAMES_BY_EFFECT: Readonly<Record<AnimationEffect, string>> = {
  flow: `@keyframes zd-anim-flow {
  0% { stroke-dashoffset: 20; }
  100% { stroke-dashoffset: 0; }
}`,
  dash: `@keyframes zd-anim-dash {
  0% { stroke-dashoffset: 24; }
  100% { stroke-dashoffset: 0; }
}`,
  pulse: `@keyframes zd-anim-pulse {
  0%, 100% {
    opacity: 1;
    filter: drop-shadow(0 0 2px var(--zd-rule-color, var(--zd-accent, #22d3ee)));
  }
  50% {
    opacity: 0.72;
    filter: drop-shadow(0 0 12px var(--zd-rule-color, var(--zd-accent, #22d3ee)));
  }
}`,
  glow: `@keyframes zd-anim-glow {
  0%, 100% {
    filter: drop-shadow(0 0 2px var(--zd-rule-color, var(--zd-accent, #22d3ee)));
  }
  50% {
    filter: drop-shadow(0 0 11px var(--zd-rule-color, var(--zd-accent, #22d3ee)))
      drop-shadow(0 0 4px var(--zd-rule-color, var(--zd-accent, #22d3ee)));
  }
}`,
  fade: `@keyframes zd-anim-fade {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}`,
  highlight: `@keyframes zd-anim-highlight {
  0%, 100% {
    filter: drop-shadow(0 0 0px transparent);
  }
  50% {
    filter: drop-shadow(0 0 12px var(--zd-rule-color, var(--zd-highlight, #f59e0b)))
      drop-shadow(0 0 4px var(--zd-rule-color, var(--zd-highlight, #f59e0b)));
  }
}`,
};

function clampGlobalSpeed(speed: number): number {
  if (!Number.isFinite(speed)) {
    return 1;
  }
  return Math.min(4, Math.max(0.25, speed));
}

function escapeCssAttrValue(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '')
    .replace(/\n/g, ' ');
}

function sanitizeScopeSelector(rawScope: string | undefined): string {
  if (!rawScope) {
    return '';
  }
  const cleaned = rawScope.replace(UNSAFE_SELECTOR_CHARS, '').trim();
  return cleaned;
}

function sanitizeRuleColor(rawColor: string | undefined): string | null {
  if (!rawColor) {
    return null;
  }
  const parsed = CssColorTokenSchema.safeParse(rawColor);
  return parsed.success ? parsed.data : null;
}

function cloneAnimationConfig(config: AnimationConfig): AnimationConfig {
  return {
    autoRun: Boolean(config.autoRun),
    globalSpeed: clampGlobalSpeed(config.globalSpeed),
    rules: config.rules.map((rule) => ({ ...rule })),
  };
}

function computeScaledMs(ms: number, speed: number, minMs: number): number {
  if (!Number.isFinite(ms)) {
    return minMs;
  }
  return Math.max(minMs, Math.round(ms / speed));
}

function findTargetElementsByZdId(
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

/**
 * Pure CSS `@keyframes` & `[data-zd-id]` rule generator (`R-01`, `R-03`, `R-04`).
 * Produces zero `<script>` tags or inline event attributes so it can be directly embedded
 * inside live SVG DOM as well as standalone Obsidian `.svg` exports (`M4.3`).
 */
export function buildCssAnimations(
  config: AnimationConfig,
  options?: GenerateCssOptions,
): GeneratedCssAnimation {
  const enabledRules = config.rules.filter(
    (rule) => rule.enabled && rule.targetId.trim().length > 0,
  );
  if (enabledRules.length === 0) {
    return { keyframesCss: '', rulesCss: '', combinedCss: '' };
  }

  const speed = clampGlobalSpeed(config.globalSpeed);
  const scopePrefix = sanitizeScopeSelector(options?.scopeSelector);
  const oneShot = Boolean(options?.oneShotInfiniteRules);

  const usedEffects = new Set<AnimationEffect>();
  const rulesByTarget = new Map<string, AnimationRule[]>();

  for (const rule of enabledRules) {
    usedEffects.add(rule.effect);
    const key = rule.targetId.trim();
    const list = rulesByTarget.get(key);
    if (list) {
      list.push(rule);
    } else {
      rulesByTarget.set(key, [rule]);
    }
  }

  const keyframesCss = Array.from(usedEffects)
    .map((effect) => KEYFRAMES_BY_EFFECT[effect])
    .join('\n\n');

  const ruleBlocks: string[] = [];

  for (const [targetId, targetRules] of rulesByTarget.entries()) {
    const escapedId = escapeCssAttrValue(targetId);
    const baseSelector = scopePrefix
      ? `${scopePrefix} [${DATA_ZD_ID_ATTR}="${escapedId}"]`
      : `[${DATA_ZD_ID_ATTR}="${escapedId}"]`;

    const strokeRules = targetRules.filter((r) => STROKE_EFFECTS.has(r.effect));
    const elementRules = targetRules.filter((r) => !STROKE_EFFECTS.has(r.effect));

    if (elementRules.length > 0) {
      const animations: string[] = [];
      let resolvedColor: string | null = null;
      let needsTransformOrigin = false;

      for (const rule of elementRules) {
        const durationMs = computeScaledMs(rule.durationMs, speed, 50);
        const delayMs = computeScaledMs(rule.delayMs, speed, 0);
        const iteration =
          oneShot && rule.iterationCount === 'infinite'
            ? '1'
            : String(rule.iterationCount);
        const fillMode = iteration === 'infinite' ? 'none' : 'both';

        animations.push(
          `zd-anim-${rule.effect} ${durationMs}ms ease-in-out ${delayMs}ms ${iteration} ${fillMode}`,
        );

        const safeColor = sanitizeRuleColor(rule.color);
        if (safeColor) {
          resolvedColor = safeColor;
        }
        if (rule.effect === 'pulse' || rule.effect === 'highlight') {
          needsTransformOrigin = true;
        }
      }

      const declarations: string[] = [];
      if (resolvedColor) {
        declarations.push(`  --zd-rule-color: ${resolvedColor};`);
      }
      if (needsTransformOrigin) {
        declarations.push('  transform-box: fill-box;');
        declarations.push('  transform-origin: center;');
      }
      declarations.push(`  animation: ${animations.join(', ')};`);

      ruleBlocks.push(`${baseSelector} {\n${declarations.join('\n')}\n}`);
    }

    if (strokeRules.length > 0) {
      const flowRules = strokeRules.filter((r) => r.effect === 'flow');
      const dashRules = strokeRules.filter((r) => r.effect === 'dash');

      if (flowRules.length > 0) {
        const animations: string[] = [];
        let resolvedColor: string | null = null;

        for (const rule of flowRules) {
          const durationMs = computeScaledMs(rule.durationMs, speed, 50);
          const delayMs = computeScaledMs(rule.delayMs, speed, 0);
          const iteration =
            oneShot && rule.iterationCount === 'infinite'
              ? '1'
              : String(rule.iterationCount);

          animations.push(
            `zd-anim-flow ${durationMs}ms linear ${delayMs}ms ${iteration}`,
          );

          const safeColor = sanitizeRuleColor(rule.color);
          if (safeColor) {
            resolvedColor = safeColor;
          }
        }

        const ballColor = resolvedColor ?? 'var(--zd-accent, #2563eb)';
        const overlaySelector = scopePrefix
          ? `${scopePrefix} [${ANIM_FLOW_OVERLAY_ATTR}="${escapedId}"]`
          : `[${ANIM_FLOW_OVERLAY_ATTR}="${escapedId}"]`;

        const overlayDeclarations: string[] = [
          '  fill: none !important;',
          `  stroke: ${ballColor} !important;`,
          '  stroke-width: 7px !important;',
          '  stroke-linecap: round !important;',
          '  stroke-dasharray: 0.1 19.9 !important;',
          '  marker-start: none !important;',
          '  marker-end: none !important;',
          '  pointer-events: none;',
          `  filter: drop-shadow(0 0 3px ${ballColor});`,
          `  animation: ${animations.join(', ')};`,
        ];

        ruleBlocks.push(
          `${baseSelector} {\n  opacity: 1;\n}\n\n${overlaySelector} {\n${overlayDeclarations.join('\n')}\n}`,
        );
      }

      if (dashRules.length > 0) {
        const animations: string[] = [];
        let resolvedStrokeColor: string | null = null;

        for (const rule of dashRules) {
          const durationMs = computeScaledMs(rule.durationMs, speed, 50);
          const delayMs = computeScaledMs(rule.delayMs, speed, 0);
          const iteration =
            oneShot && rule.iterationCount === 'infinite'
              ? '1'
              : String(rule.iterationCount);

          animations.push(
            `zd-anim-dash ${durationMs}ms linear ${delayMs}ms ${iteration}`,
          );

          const safeColor = sanitizeRuleColor(rule.color);
          if (safeColor) {
            resolvedStrokeColor = safeColor;
          }
        }

        const strokeSelectors = [
          baseSelector,
          `${baseSelector} path`,
          `${baseSelector} line`,
          `${baseSelector} polyline`,
        ].join(',\n');

        const declarations: string[] = ['  stroke-dasharray: 6 6;'];
        if (resolvedStrokeColor) {
          declarations.push(`  stroke: ${resolvedStrokeColor} !important;`);
        }
        declarations.push(`  animation: ${animations.join(', ')};`);

        ruleBlocks.push(`${strokeSelectors} {\n${declarations.join('\n')}\n}`);
      }
    }
  }

  const rulesCss = ruleBlocks.join('\n\n');
  const combinedCss = `${keyframesCss}\n\n${rulesCss}`;

  return {
    keyframesCss,
    rulesCss,
    combinedCss,
  };
}

/**
 * SVG DOM animation engine implementing manual one-shot `Run` and continuous `Auto-Run` (`M3.1`).
 * Targets deterministic `[data-zd-id]` elements exclusively (`R-01`).
 */
export class ZippyAnimatorEngine implements AnimatorEngine {
  private svgRoot: SVGSVGElement | null = null;

  private config: AnimationConfig = {
    autoRun: false,
    globalSpeed: 1,
    rules: [],
  };

  private status: AnimatorStatus = 'idle';

  private activeRuleCount = 0;

  private completionTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly listeners = new Set<(state: AnimatorState) => void>();

  public attach(svgRoot: SVGSVGElement | null): void {
    if (this.svgRoot === svgRoot) {
      return;
    }

    if (this.svgRoot) {
      this.cleanupSvgDom(this.svgRoot);
    }

    this.clearCompletionTimer();
    this.svgRoot = svgRoot;

    if (!svgRoot) {
      this.updateState('idle', 0);
      return;
    }

    if (this.config.autoRun) {
      this.applyPlayback({ oneShot: false });
    } else {
      this.cleanupSvgDom(svgRoot);
      this.updateState('idle', 0);
    }
  }

  public configure(config: AnimationConfig): void {
    const previousAutoRun = this.config.autoRun;
    this.config = cloneAnimationConfig(config);

    if (this.config.autoRun) {
      if (this.svgRoot) {
        this.applyPlayback({ oneShot: false });
      } else {
        this.updateState('idle', 0);
      }
      return;
    }

    if (previousAutoRun && !this.config.autoRun) {
      this.stop();
      return;
    }

    if (this.status === 'running' && this.svgRoot) {
      this.applyPlayback({ oneShot: true });
    } else {
      this.notifyListeners();
    }
  }

  public run(): void {
    this.clearCompletionTimer();

    if (!this.svgRoot) {
      this.updateState('idle', 0);
      return;
    }

    this.cleanupSvgDom(this.svgRoot);
    this.applyPlayback({ oneShot: !this.config.autoRun });
  }

  public stop(): void {
    this.clearCompletionTimer();
    if (this.svgRoot) {
      this.cleanupSvgDom(this.svgRoot);
    }
    this.updateState('idle', 0);
  }

  public setAutoRun(autoRun: boolean): void {
    const nextAutoRun = Boolean(autoRun);
    if (this.config.autoRun === nextAutoRun) {
      if (!nextAutoRun && this.status !== 'idle') {
        this.stop();
      } else if (nextAutoRun && this.svgRoot && this.status !== 'running') {
        this.applyPlayback({ oneShot: false });
      }
      return;
    }

    this.config = {
      ...this.config,
      autoRun: nextAutoRun,
    };

    if (nextAutoRun) {
      if (this.svgRoot) {
        this.applyPlayback({ oneShot: false });
      } else {
        this.updateState('idle', 0);
      }
    } else {
      this.stop();
    }
  }

  public generateCss(
    config: AnimationConfig,
    options?: { readonly scopeSelector?: string },
  ): GeneratedCssAnimation {
    return buildCssAnimations(config, options);
  }

  public getState(): AnimatorState {
    return {
      status: this.status,
      autoRun: this.config.autoRun,
      activeRuleCount: this.activeRuleCount,
    };
  }

  public subscribe(listener: (state: AnimatorState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public dispose(): void {
    this.stop();
    this.svgRoot = null;
    this.listeners.clear();
  }

  private applyPlayback(options: { readonly oneShot: boolean }): void {
    const svgRoot = this.svgRoot;
    if (!svgRoot) {
      this.updateState('idle', 0);
      return;
    }

    this.clearCompletionTimer();
    this.cleanupSvgDom(svgRoot);

    const matchedRules: AnimationRule[] = [];
    const elementsByRule = new Map<AnimationRule, SVGElement[]>();

    for (const rule of this.config.rules) {
      if (!rule.enabled || rule.targetId.trim().length === 0) {
        continue;
      }
      const targets = findTargetElementsByZdId(svgRoot, rule.targetId.trim());
      if (targets.length > 0) {
        matchedRules.push(rule);
        elementsByRule.set(rule, targets);
      }
    }

    if (matchedRules.length === 0) {
      this.updateState('idle', 0);
      return;
    }

    const activeConfig: AnimationConfig = {
      autoRun: this.config.autoRun,
      globalSpeed: this.config.globalSpeed,
      rules: matchedRules,
    };

    const generated = buildCssAnimations(activeConfig, {
      oneShotInfiniteRules: options.oneShot,
    });

    if (!generated.combinedCss) {
      this.updateState('idle', 0);
      return;
    }

    const doc = svgRoot.ownerDocument;
    const isSvgContainer = svgRoot.tagName.toLowerCase() === 'svg';
    const styleEl = isSvgContainer
      ? doc.createElementNS(SVG_NS, 'style')
      : doc.createElement('style');
    styleEl.setAttribute(ANIMATOR_STYLE_ATTR, 'true');
    styleEl.textContent = generated.combinedCss;
    svgRoot.insertBefore(styleEl, svgRoot.firstChild);

    const effectsByElement = new Map<SVGElement, Set<AnimationEffect>>();

    for (const [rule, targets] of elementsByRule.entries()) {
      for (const target of targets) {
        let set = effectsByElement.get(target);
        if (!set) {
          set = new Set<AnimationEffect>();
          effectsByElement.set(target, set);
        }
        set.add(rule.effect);

        if (rule.effect === 'flow') {
          this.injectFlowBallOverlays(doc, target, rule.targetId.trim());
        }
        if (STROKE_EFFECTS.has(rule.effect)) {
          const strokeChildren = target.querySelectorAll<SVGElement>(
            'path, line, polyline',
          );
          for (const child of strokeChildren) {
            let childSet = effectsByElement.get(child);
            if (!childSet) {
              childSet = new Set<AnimationEffect>();
              effectsByElement.set(child, childSet);
            }
            childSet.add(rule.effect);
          }
        }
      }
    }

    for (const [el, effects] of effectsByElement.entries()) {
      const effectNames = Array.from(effects);
      el.setAttribute(ANIM_ACTIVE_ATTR, effectNames.join(' '));
      el.classList.add(ANIM_BASE_CLASS);
      for (const effect of effectNames) {
        el.classList.add(`zd-anim-${effect}`);
      }
    }

    this.updateState('running', matchedRules.length);

    const maxCompletionMs = this.computeBoundedCompletionMs(
      matchedRules,
      options.oneShot,
    );
    if (maxCompletionMs !== null) {
      this.completionTimer = setTimeout(() => {
        this.completionTimer = null;
        if (this.svgRoot) {
          this.cleanupSvgDom(this.svgRoot);
        }
        this.updateState('idle', 0);
      }, maxCompletionMs);
    }
  }

  private computeBoundedCompletionMs(
    rules: readonly AnimationRule[],
    oneShot: boolean,
  ): number | null {
    const speed = clampGlobalSpeed(this.config.globalSpeed);
    let maxTotalMs = 0;

    for (const rule of rules) {
      const iterations =
        rule.iterationCount === 'infinite'
          ? oneShot
            ? 1
            : null
          : rule.iterationCount;

      if (iterations === null) {
        return null;
      }

      const durationMs = computeScaledMs(rule.durationMs, speed, 50);
      const delayMs = computeScaledMs(rule.delayMs, speed, 0);
      const totalMs = delayMs + durationMs * iterations;
      if (totalMs > maxTotalMs) {
        maxTotalMs = totalMs;
      }
    }

    return maxTotalMs > 0 ? maxTotalMs : null;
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
      overlay.setAttribute(ANIM_FLOW_OVERLAY_ATTR, targetId);
      overlay.setAttribute('aria-hidden', 'true');
      parent.insertBefore(overlay, geom.nextSibling);
    }
  }

  private cleanupSvgDom(svgRoot: SVGSVGElement): void {
    const flowOverlays = svgRoot.querySelectorAll(`[${ANIM_FLOW_OVERLAY_ATTR}]`);
    for (const overlay of flowOverlays) {
      overlay.parentNode?.removeChild(overlay);
    }

    const injectedStyles = svgRoot.querySelectorAll(`[${ANIMATOR_STYLE_ATTR}]`);
    for (const styleNode of injectedStyles) {
      styleNode.parentNode?.removeChild(styleNode);
    }

    const animatedNodes = svgRoot.querySelectorAll<SVGElement>(
      `[${ANIM_ACTIVE_ATTR}], .${ANIM_BASE_CLASS}`,
    );
    for (const node of animatedNodes) {
      node.removeAttribute(ANIM_ACTIVE_ATTR);
      node.classList.remove(ANIM_BASE_CLASS, ...ALL_EFFECT_CLASSES);
    }
  }

  private clearCompletionTimer(): void {
    if (this.completionTimer !== null) {
      clearTimeout(this.completionTimer);
      this.completionTimer = null;
    }
  }

  private updateState(status: AnimatorStatus, activeRuleCount: number): void {
    const changed =
      this.status !== status || this.activeRuleCount !== activeRuleCount;
    this.status = status;
    this.activeRuleCount = activeRuleCount;
    if (changed) {
      this.notifyListeners();
    } else {
      this.notifyListeners();
    }
  }

  private notifyListeners(): void {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}

export function createAnimatorEngine(): AnimatorEngine {
  return new ZippyAnimatorEngine();
}

export const defaultAnimatorEngine: AnimatorEngine = createAnimatorEngine();
