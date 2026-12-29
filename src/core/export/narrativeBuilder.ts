import { defaultAdapterRegistry, stripMetadataComments } from '@/core/adapters';
import type { DiagramElement, DiagramElementKind } from '@/core/contracts';
import type { AnimationRule, DiagramDocument, SimulationStep } from '@/core/schema';

const KIND_LABELS: Record<DiagramElementKind, string> = {
  node: 'Düğüm',
  edge: 'Bağlantı',
  participant: 'Katılımcı',
  message: 'Mesaj',
  subgraph: 'Alt Grafik',
};

function buildElementMap(document: DiagramDocument): Map<string, DiagramElement> {
  const map = new Map<string, DiagramElement>();
  const adapter = defaultAdapterRegistry.get(document.diagramType);
  if (!adapter) {
    return map;
  }

  const cleanSource = stripMetadataComments(document.mermaidSource).trim();
  const parsed = adapter.parse(cleanSource);
  if (!parsed.ok) {
    return map;
  }

  for (const el of parsed.value.elements) {
    map.set(el.zdId, el);
  }
  return map;
}

function sanitizeInlineText(text: string): string {
  return text.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Resolves a deterministic `data-zd-id` into a human- and AI-readable label
 * using the active diagram adapter's parsed element graph.
 */
export function describeTargetId(
  targetId: string,
  elements: ReadonlyMap<string, DiagramElement>,
): string {
  const el = elements.get(targetId);
  if (!el) {
    return targetId;
  }

  const kindLabel = KIND_LABELS[el.kind];
  const cleanLabel = sanitizeInlineText(el.label);

  if ((el.kind === 'edge' || el.kind === 'message') && el.fromZdId && el.toZdId) {
    const fromEl = elements.get(el.fromZdId);
    const toEl = elements.get(el.toZdId);
    const fromName = sanitizeInlineText(fromEl?.label ?? el.fromZdId);
    const toName = sanitizeInlineText(toEl?.label ?? el.toZdId);
    const hasDistinctLabel =
      cleanLabel.length > 0 &&
      cleanLabel !== el.zdId &&
      cleanLabel !== `${fromName} -> ${toName}`;

    return hasDistinctLabel
      ? `${kindLabel}: ${fromName} → ${toName} (${cleanLabel})`
      : `${kindLabel}: ${fromName} → ${toName}`;
  }

  return cleanLabel.length > 0 ? `${kindLabel}: ${cleanLabel}` : `${kindLabel}: ${targetId}`;
}

export function formatSimulationStepsMarkdown(
  steps: readonly SimulationStep[],
  elements: ReadonlyMap<string, DiagramElement>,
): string[] {
  if (steps.length === 0) {
    return [];
  }

  const sorted = [...steps].sort((a, b) => a.order - b.order);
  return sorted.map((step, index) => {
    const targetDesc = describeTargetId(step.targetId, elements);
    const caption = step.caption ? sanitizeInlineText(step.caption) : '';
    const captionSuffix = caption ? ` — *"${caption}"*` : '';
    return `${index + 1}. **[${targetDesc}]** (\`${step.targetId}\`) — Efekt: \`${step.effect}\`, Süre: \`${step.durationMs}ms\`${captionSuffix}`;
  });
}

export function formatAnimationRulesMarkdown(
  rules: readonly AnimationRule[],
  elements: ReadonlyMap<string, DiagramElement>,
): string[] {
  if (rules.length === 0) {
    return [];
  }

  return rules.map((rule) => {
    const targetDesc = describeTargetId(rule.targetId, elements);
    const statusTag = rule.enabled ? '' : ' *(pasif)*';
    const iterLabel =
      rule.iterationCount === 'infinite' ? 'sürekli' : `${rule.iterationCount}x`;
    return `- **[${targetDesc}]** (\`${rule.targetId}\`) — Efekt: \`${rule.effect}\`, Süre: \`${rule.durationMs}ms\`, Tekrar: \`${iterLabel}\`${statusTag}`;
  });
}

/**
 * Builds structured Markdown sections describing step-by-step simulation execution
 * and continuous animation rules for AI assistants and human readers.
 */
export function buildExecutionNarrativeMarkdown(
  document: DiagramDocument,
  headingLevel: '##' | '###' = '##',
): string {
  const hasSimulation = document.simulationSteps.length > 0;
  const hasAnimation = document.animation.rules.length > 0;

  if (!hasSimulation && !hasAnimation) {
    return '';
  }

  const elements = buildElementMap(document);
  const blocks: string[] = [];

  if (hasSimulation) {
    const stepLines = formatSimulationStepsMarkdown(document.simulationSteps, elements);
    blocks.push(
      `${headingLevel} Simülasyon Akışı (Adım Adım)`,
      '',
      ...stepLines,
    );
  }

  if (hasAnimation) {
    if (blocks.length > 0) {
      blocks.push('');
    }
    const autoRunLabel = document.animation.autoRun ? 'Açık' : 'Kapalı';
    const ruleLines = formatAnimationRulesMarkdown(document.animation.rules, elements);
    blocks.push(
      `${headingLevel} Animasyon Kuralları`,
      '',
      `- Genel Ayarlar: Auto-Run \`${autoRunLabel}\`, Hız \`${document.animation.globalSpeed}x\``,
      ...ruleLines,
    );
  }

  return blocks.join('\n');
}
