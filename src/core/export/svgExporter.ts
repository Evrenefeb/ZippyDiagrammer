import {
  CANVAS_SCOPE_CLASS,
  DATA_ZD_ID_ATTR,
  type PlaybackMode,
  type SvgExportOptions,
} from '@/core/contracts';
import {
  DiagramDocumentSchema,
  ThemeDefinitionSchema,
  type AnimationRule,
  type DiagramDocument,
  type SimulationStep,
  type ThemeDefinition,
} from '@/core/schema';
import { ANIMATOR_STYLE_ATTR, buildCssAnimations } from '@/engine/animator';
import { SIMULATOR_STYLE_ATTR } from '@/engine/simulator';
import { scopeCustomCss, tokensToCssVariables } from '@/engine/themes';

export interface ExtendedSvgExportOptions extends SvgExportOptions {
  /**
   * Determines whether to embed continuous `animation.rules` (`'animation'`) or a
   * pure-CSS `@keyframes` step-by-step `simulationSteps` loop (`'simulation'`).
   * Defaults to `'animation'`.
   */
  readonly playbackMode?: PlaybackMode;
  /**
   * When exporting in `'simulation'` mode, renders a pure-CSS animated caption bar at the
   * bottom of the SVG if any step defines a non-empty `caption`. Defaults to `true`.
   */
  readonly includeSimulationCaptions?: boolean;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';
const ANIM_FLOW_OVERLAY_ATTR = 'data-zd-flow-overlay';
const SIM_FLOW_OVERLAY_ATTR = 'data-zd-sim-flow-overlay';

const DEFAULT_PADDING_PX = 16;
const CAPTION_BAR_HEIGHT_PX = 44;

const EXPORT_THEME_RULES_CSS = `
svg.${CANVAS_SCOPE_CLASS} {
  background-color: var(--zd-canvas-bg, #f8fafc);
  font-family: var(--zd-font-family, Inter, system-ui, sans-serif);
}

svg.${CANVAS_SCOPE_CLASS} .node rect,
svg.${CANVAS_SCOPE_CLASS} .node polygon,
svg.${CANVAS_SCOPE_CLASS} .node circle,
svg.${CANVAS_SCOPE_CLASS} .node ellipse,
svg.${CANVAS_SCOPE_CLASS} .node path,
svg.${CANVAS_SCOPE_CLASS} .node .label-container,
svg.${CANVAS_SCOPE_CLASS} .actor,
svg.${CANVAS_SCOPE_CLASS} rect.actor {
  fill: var(--zd-node-bg, #ffffff) !important;
  stroke: var(--zd-node-border, #334155) !important;
  stroke-width: var(--zd-border-width, 1.5px) !important;
}

svg.${CANVAS_SCOPE_CLASS} .node rect,
svg.${CANVAS_SCOPE_CLASS} .node .label-container {
  rx: var(--zd-border-radius, 8px);
  ry: var(--zd-border-radius, 8px);
}

svg.${CANVAS_SCOPE_CLASS} .nodeLabel,
svg.${CANVAS_SCOPE_CLASS} .node .label,
svg.${CANVAS_SCOPE_CLASS} .node foreignObject div,
svg.${CANVAS_SCOPE_CLASS} .node foreignObject span,
svg.${CANVAS_SCOPE_CLASS} .node foreignObject p,
svg.${CANVAS_SCOPE_CLASS} .node text,
svg.${CANVAS_SCOPE_CLASS} text.actor,
svg.${CANVAS_SCOPE_CLASS} text.actor > tspan,
svg.${CANVAS_SCOPE_CLASS} .messageText {
  fill: var(--zd-node-text, #0f172a) !important;
  color: var(--zd-node-text, #0f172a) !important;
  font-family: var(--zd-font-family, Inter, system-ui, sans-serif) !important;
  font-size: var(--zd-font-size, 14px) !important;
}

svg.${CANVAS_SCOPE_CLASS} .edgePath path,
svg.${CANVAS_SCOPE_CLASS} .flowchart-link,
svg.${CANVAS_SCOPE_CLASS} .messageLine0,
svg.${CANVAS_SCOPE_CLASS} .messageLine1 {
  stroke: var(--zd-edge-color, #475569) !important;
  stroke-width: var(--zd-border-width, 1.5px) !important;
}

svg.${CANVAS_SCOPE_CLASS} marker path,
svg.${CANVAS_SCOPE_CLASS} .arrowheadPath {
  fill: var(--zd-edge-color, #475569) !important;
  stroke: var(--zd-edge-color, #475569) !important;
}

svg.${CANVAS_SCOPE_CLASS} .edgeLabel,
svg.${CANVAS_SCOPE_CLASS} .edgeLabel rect,
svg.${CANVAS_SCOPE_CLASS} .edgeLabel span,
svg.${CANVAS_SCOPE_CLASS} .edgeLabel p,
svg.${CANVAS_SCOPE_CLASS} .edgeLabel foreignObject div {
  background-color: var(--zd-edge-label-bg, #f1f5f9) !important;
  fill: var(--zd-edge-label-bg, #f1f5f9) !important;
  color: var(--zd-edge-label-color, #334155) !important;
}
`.trim();

/**
 * Strips `<script>` elements, inline `on*` event attributes, `javascript:` URIs,
 * and transient interactive canvas artifacts from a cloned SVG tree (`R-03`, `R-04`).
 */
function sanitizeClonedSvg(svgEl: SVGSVGElement): void {
  const forbiddenTags = svgEl.querySelectorAll('script, iframe, object, embed');
  for (const node of Array.from(forbiddenTags)) {
    node.parentNode?.removeChild(node);
  }

  const transientNodes = svgEl.querySelectorAll(
    `[data-zd-hit-target="true"], [${ANIMATOR_STYLE_ATTR}], [${SIMULATOR_STYLE_ATTR}], [${ANIM_FLOW_OVERLAY_ATTR}], [${SIM_FLOW_OVERLAY_ATTR}]`,
  );
  for (const node of Array.from(transientNodes)) {
    node.parentNode?.removeChild(node);
  }

  const allElements: Element[] = [svgEl, ...Array.from(svgEl.querySelectorAll('*'))];
  for (const el of allElements) {
    el.removeAttribute('data-zd-selected');
    el.removeAttribute('data-zd-sim-active');
    el.removeAttribute('data-zd-sim-anim');
    el.removeAttribute('data-zd-anim');

    const attrNames = Array.from(el.attributes).map((attr) => attr.name);
    for (const name of attrNames) {
      const lower = name.toLowerCase();
      if (lower.startsWith('on')) {
        el.removeAttribute(name);
      } else if (lower === 'href' || lower === 'xlink:href') {
        const val = el.getAttribute(name) ?? '';
        if (/^\s*(?:javascript|vbscript|data\s*:\s*text\/html)/i.test(val)) {
          el.removeAttribute(name);
        }
      }
    }
  }
}

function injectFlowOverlaysForTargets(
  svgEl: SVGSVGElement,
  targetIds: ReadonlySet<string>,
  overlayAttr: string,
): void {
  if (targetIds.size === 0) {
    return;
  }

  const doc = svgEl.ownerDocument;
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

  const candidates = svgEl.querySelectorAll<SVGElement>(`[${DATA_ZD_ID_ATTR}]`);
  for (const target of Array.from(candidates)) {
    const zdId = target.getAttribute(DATA_ZD_ID_ATTR);
    if (!zdId || !targetIds.has(zdId)) {
      continue;
    }

    const tag = target.tagName.toLowerCase();
    const isGeom =
      tag === 'path' ||
      tag === 'line' ||
      tag === 'polyline' ||
      tag === 'rect' ||
      tag === 'polygon' ||
      tag === 'circle' ||
      tag === 'ellipse';

    const geometries: SVGElement[] = isGeom
      ? [target]
      : Array.from(
          target.querySelectorAll<SVGElement>(
            'path, line, polyline, rect, polygon, circle, ellipse',
          ),
        );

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
      overlay.setAttribute(overlayAttr, zdId);
      overlay.setAttribute('aria-hidden', 'true');
      parent.insertBefore(overlay, geom.nextSibling);
    }
  }
}

function injectExportFlowOverlays(
  svgEl: SVGSVGElement,
  rules: readonly AnimationRule[],
): void {
  const flowTargetIds = new Set(
    rules
      .filter((r) => r.enabled && r.effect === 'flow' && r.targetId.trim().length > 0)
      .map((r) => r.targetId.trim()),
  );
  injectFlowOverlaysForTargets(svgEl, flowTargetIds, ANIM_FLOW_OVERLAY_ATTR);
}

interface ParsedViewBox {
  minX: number;
  minY: number;
  width: number;
  height: number;
}

function parseViewBox(svgEl: SVGSVGElement): ParsedViewBox | null {
  const rawViewBox = svgEl.getAttribute('viewBox');
  if (!rawViewBox) {
    return null;
  }
  const parts = rawViewBox
    .trim()
    .split(/[\s,]+/)
    .map((p) => Number.parseFloat(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    return null;
  }
  const [minX, minY, width, height] = parts as [number, number, number, number];
  return { minX, minY, width, height };
}

function applyPaddingToViewBox(svgEl: SVGSVGElement, paddingPx: number): void {
  if (!Number.isFinite(paddingPx) || paddingPx <= 0) {
    return;
  }
  const vb = parseViewBox(svgEl);
  if (!vb) {
    return;
  }
  const pad = Math.round(paddingPx);
  svgEl.setAttribute(
    'viewBox',
    `${vb.minX - pad} ${vb.minY - pad} ${vb.width + pad * 2} ${vb.height + pad * 2}`,
  );
}

interface StepTimeWindow {
  readonly stepIndex: number;
  readonly step: SimulationStep;
  readonly startPct: number;
  readonly endPct: number;
}

function computeSimulationTimeline(steps: readonly SimulationStep[]): {
  readonly totalDurationMs: number;
  readonly windows: readonly StepTimeWindow[];
} {
  const sorted = [...steps].sort((a, b) => a.order - b.order);
  const totalDurationMs = Math.max(
    100,
    sorted.reduce((sum, s) => sum + s.durationMs, 0),
  );

  let elapsed = 0;
  const windows: StepTimeWindow[] = sorted.map((step, stepIndex) => {
    const startPct = (elapsed / totalDurationMs) * 100;
    elapsed += step.durationMs;
    const endPct =
      stepIndex === sorted.length - 1 ? 100 : (elapsed / totalDurationMs) * 100;
    return { stepIndex, step, startPct, endPct };
  });

  return { totalDurationMs, windows };
}

function fmtPct(pct: number): string {
  const clamped = Math.max(0, Math.min(100, pct));
  return `${Number(clamped.toFixed(3))}%`;
}

function escapeAttrValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function buildWindowKeyframeStops(
  windows: readonly { startPct: number; endPct: number }[],
  inactiveBody: string,
  activeBody: string,
): string {
  const stops = new Map<number, string>();
  const eps = 0.05;

  const setStop = (pct: number, body: string) => {
    const rounded = Number(Math.max(0, Math.min(100, pct)).toFixed(3));
    stops.set(rounded, body);
  };

  setStop(0, inactiveBody);
  setStop(100, inactiveBody);

  for (const w of windows) {
    if (w.startPct > eps) {
      setStop(w.startPct - eps, inactiveBody);
    }
    setStop(w.startPct, activeBody);
    if (w.endPct < 100 - eps) {
      setStop(w.endPct - eps, activeBody);
      setStop(w.endPct, inactiveBody);
    } else {
      setStop(100, activeBody);
    }
  }

  return Array.from(stops.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([pct, body]) => `  ${fmtPct(pct)} { ${body} }`)
    .join('\n');
}

function injectExportSimulationCaptions(
  svgEl: SVGSVGElement,
  windows: readonly StepTimeWindow[],
): boolean {
  const captionWindows = windows.filter(
    (w) => typeof w.step.caption === 'string' && w.step.caption.trim().length > 0,
  );
  if (captionWindows.length === 0) {
    return false;
  }

  const vb = parseViewBox(svgEl) ?? { minX: 0, minY: 0, width: 640, height: 360 };
  const barY = vb.minY + vb.height + 6;
  svgEl.setAttribute(
    'viewBox',
    `${vb.minX} ${vb.minY} ${vb.width} ${vb.height + CAPTION_BAR_HEIGHT_PX}`,
  );

  const doc = svgEl.ownerDocument;
  const container = doc.createElementNS(SVG_NS, 'g');
  container.setAttribute('data-zd-export-captions', 'true');

  const centerX = vb.minX + vb.width / 2;
  const maxPillWidth = Math.max(220, vb.width - 24);
  const totalSteps = windows.length;

  for (const w of captionWindows) {
    const cleanCaption = w.step.caption!.replace(/[\r\n]+/g, ' ').trim();
    const labelText = `${w.stepIndex + 1} / ${totalSteps} · ${cleanCaption}`;
    const estWidth = Math.min(
      maxPillWidth,
      Math.max(140, labelText.length * 7.6 + 28),
    );

    const group = doc.createElementNS(SVG_NS, 'g');
    group.setAttribute('data-zd-export-caption-step', String(w.stepIndex));

    const rect = doc.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', String(Math.round(centerX - estWidth / 2)));
    rect.setAttribute('y', String(Math.round(barY)));
    rect.setAttribute('width', String(Math.round(estWidth)));
    rect.setAttribute('height', '30');
    rect.setAttribute('rx', '15');
    rect.setAttribute('ry', '15');
    rect.setAttribute('fill', '#0f172a');
    rect.setAttribute('fill-opacity', '0.92');
    rect.setAttribute('stroke', 'var(--zd-accent, #3b82f6)');
    rect.setAttribute('stroke-width', '1');

    const text = doc.createElementNS(SVG_NS, 'text');
    text.setAttribute('x', String(Math.round(centerX)));
    text.setAttribute('y', String(Math.round(barY + 19)));
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('fill', '#f8fafc');
    text.setAttribute('font-size', '12.5');
    text.setAttribute('font-weight', '600');
    text.setAttribute(
      'font-family',
      'var(--zd-font-family, Inter, system-ui, sans-serif)',
    );
    text.textContent = labelText;

    group.appendChild(rect);
    group.appendChild(text);
    container.appendChild(group);
  }

  svgEl.appendChild(container);
  return true;
}

/**
 * Compiles ordered `simulationSteps` into a `<script>`-free, Obsidian-safe pure CSS
 * `@keyframes` timeline loop (with glowing flow beads and optional caption sync).
 */
function buildSimulationExportCss(
  steps: readonly SimulationStep[],
  scopeSelector: string,
  hasCaptions: boolean,
): string {
  const { totalDurationMs, windows } = computeSimulationTimeline(steps);
  const rules: string[] = [
    `${scopeSelector} [${DATA_ZD_ID_ATTR}] {\n  opacity: 0.45;\n}`,
    `@keyframes zd-export-sim-flow-beads {\n  from { stroke-dashoffset: 20; }\n  to { stroke-dashoffset: 0; }\n}`,
  ];

  // Group active windows by targetId for main element highlight/opacity
  const byTarget = new Map<string, StepTimeWindow[]>();
  const flowByTarget = new Map<string, StepTimeWindow[]>();

  for (const w of windows) {
    const id = w.step.targetId.trim();
    if (!id) {
      continue;
    }
    const list = byTarget.get(id) ?? [];
    list.push(w);
    byTarget.set(id, list);

    if (w.step.effect === 'flow') {
      const flowList = flowByTarget.get(id) ?? [];
      flowList.push(w);
      flowByTarget.set(id, flowList);
    }
  }

  let targetIdx = 0;
  for (const [targetId, targetWindows] of byTarget.entries()) {
    const kfName = `zd-export-sim-t${targetIdx}`;
    targetIdx += 1;

    const hasFade = targetWindows.some((w) => w.step.effect === 'fade');
    const activeBody = hasFade
      ? 'opacity: 1; filter: drop-shadow(0 0 6px var(--zd-accent, #3b82f6));'
      : 'opacity: 1; filter: drop-shadow(0 0 8px var(--zd-accent, #3b82f6));';
    const inactiveBody = 'opacity: 0.45; filter: none;';

    const stopsCss = buildWindowKeyframeStops(
      targetWindows,
      inactiveBody,
      activeBody,
    );
    const escapedId = escapeAttrValue(targetId);

    rules.push(
      `@keyframes ${kfName} {\n${stopsCss}\n}`,
      `${scopeSelector} [${DATA_ZD_ID_ATTR}="${escapedId}"] {\n  animation: ${kfName} ${totalDurationMs}ms linear infinite;\n}`,
    );
  }

  let flowIdx = 0;
  for (const [targetId, flowWindows] of flowByTarget.entries()) {
    const visKf = `zd-export-sim-fv${flowIdx}`;
    flowIdx += 1;

    const stopsCss = buildWindowKeyframeStops(
      flowWindows,
      'opacity: 0;',
      'opacity: 1;',
    );
    const escapedId = escapeAttrValue(targetId);

    rules.push(
      `@keyframes ${visKf} {\n${stopsCss}\n}`,
      `${scopeSelector} [${SIM_FLOW_OVERLAY_ATTR}="${escapedId}"] {\n  fill: none !important;\n  stroke: var(--zd-accent, #3b82f6) !important;\n  stroke-width: 7px !important;\n  stroke-linecap: round !important;\n  stroke-dasharray: 0.1 19.9 !important;\n  marker-start: none !important;\n  marker-end: none !important;\n  filter: drop-shadow(0 0 4px var(--zd-accent, #3b82f6));\n  animation: ${visKf} ${totalDurationMs}ms linear infinite, zd-export-sim-flow-beads 0.9s linear infinite;\n}`,
    );
  }

  if (hasCaptions) {
    for (const w of windows) {
      if (!w.step.caption || w.step.caption.trim().length === 0) {
        continue;
      }
      const capKf = `zd-export-sim-cap${w.stepIndex}`;
      const stopsCss = buildWindowKeyframeStops(
        [w],
        'opacity: 0;',
        'opacity: 1;',
      );
      rules.push(
        `@keyframes ${capKf} {\n${stopsCss}\n}`,
        `${scopeSelector} [data-zd-export-caption-step="${w.stepIndex}"] {\n  opacity: 0;\n  animation: ${capKf} ${totalDurationMs}ms linear infinite;\n}`,
      );
    }
  }

  return rules.join('\n\n');
}

function buildEmbeddedExportCss(
  theme: ThemeDefinition,
  document: DiagramDocument,
  mode: 'none' | 'anim' | 'sim',
  hasSimulationCaptions: boolean,
): string {
  const scopeSelector = `svg.${CANVAS_SCOPE_CLASS}`;
  const cssVars = tokensToCssVariables(theme.tokens);
  const varDecls = Object.entries(cssVars)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n');

  const chunks: string[] = [
    `${scopeSelector} {\n${varDecls}\n}`,
    EXPORT_THEME_RULES_CSS,
  ];

  const trimmedCustom = theme.customCSS.trim();
  if (trimmedCustom.length > 0) {
    try {
      const scopedCustom = scopeCustomCss(trimmedCustom, scopeSelector);
      if (scopedCustom) {
        chunks.push(scopedCustom);
      }
    } catch {
      // Drop unsafe customCSS rather than failing or leaking into standalone SVG (`R-04`)
    }
  }

  if (mode === 'sim' && document.simulationSteps.length > 0) {
    chunks.push(
      buildSimulationExportCss(
        document.simulationSteps,
        scopeSelector,
        hasSimulationCaptions,
      ),
    );
  } else if (mode === 'anim' && document.animation.rules.length > 0) {
    const animCss = buildCssAnimations(document.animation, { scopeSelector });
    if (animCss.combinedCss) {
      chunks.push(animCss.combinedCss);
    }
  }

  // Neutralize any accidental `</style>` or `<script` sequence inside CSS comments/strings
  return chunks
    .join('\n\n')
    .replace(/<\/style/gi, '')
    .replace(/<script/gi, '');
}

/**
 * Exports a standalone, Obsidian-compatible `.svg` string embedding `--zd-*` theme variables,
 * scoped `customCSS`, and pure CSS `@keyframes` animations or step-by-step simulation timelines
 * with ZERO `<script>` tags or inline `on*` event attributes (`M4.3`, `R-03`, `R-04`).
 */
export const exportDiagramToSvg: (
  svgRoot: SVGSVGElement,
  document: DiagramDocument,
  options: ExtendedSvgExportOptions,
) => string = (
  svgRoot: SVGSVGElement,
  document: DiagramDocument,
  options: ExtendedSvgExportOptions,
): string => {
  const validatedDoc = DiagramDocumentSchema.parse(document);
  const validatedTheme = ThemeDefinitionSchema.parse(options.theme);
  const includeAnimations = options.includeAnimations ?? true;
  const paddingPx = options.paddingPx ?? DEFAULT_PADDING_PX;
  const requestedMode: PlaybackMode = options.playbackMode ?? 'animation';
  const includeSimulationCaptions = options.includeSimulationCaptions ?? true;

  const effectiveMode: 'none' | 'anim' | 'sim' = !includeAnimations
    ? 'none'
    : requestedMode === 'simulation' && validatedDoc.simulationSteps.length > 0
      ? 'sim'
      : validatedDoc.animation.rules.length > 0
        ? 'anim'
        : 'none';

  const cloned = svgRoot.cloneNode(true) as SVGSVGElement;
  sanitizeClonedSvg(cloned);

  cloned.setAttribute('xmlns', SVG_NS);
  cloned.setAttribute('xmlns:xlink', XLINK_NS);

  const existingClasses = (cloned.getAttribute('class') ?? '')
    .split(/\s+/)
    .filter(Boolean);
  if (!existingClasses.includes(CANVAS_SCOPE_CLASS)) {
    existingClasses.push(CANVAS_SCOPE_CLASS);
  }
  cloned.setAttribute('class', existingClasses.join(' '));

  applyPaddingToViewBox(cloned, paddingPx);

  let hasSimulationCaptions = false;

  if (effectiveMode === 'sim') {
    const simFlowTargets = new Set(
      validatedDoc.simulationSteps
        .filter((s) => s.effect === 'flow' && s.targetId.trim().length > 0)
        .map((s) => s.targetId.trim()),
    );
    injectFlowOverlaysForTargets(cloned, simFlowTargets, SIM_FLOW_OVERLAY_ATTR);

    if (includeSimulationCaptions) {
      const { windows } = computeSimulationTimeline(validatedDoc.simulationSteps);
      hasSimulationCaptions = injectExportSimulationCaptions(cloned, windows);
    }
  } else if (effectiveMode === 'anim') {
    injectExportFlowOverlays(cloned, validatedDoc.animation.rules);
  }

  const embeddedCss = buildEmbeddedExportCss(
    validatedTheme,
    validatedDoc,
    effectiveMode,
    hasSimulationCaptions,
  );

  const doc = cloned.ownerDocument;
  const styleEl = doc.createElementNS(SVG_NS, 'style');
  styleEl.setAttribute('data-zd-export-style', 'true');
  styleEl.textContent = embeddedCss;
  cloned.insertBefore(styleEl, cloned.firstChild);

  const serializer = new XMLSerializer();
  return serializer.serializeToString(cloned);
};
