// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { CANVAS_SCOPE_CLASS, DATA_ZD_ID_ATTR } from '@/core/contracts';
import {
  buildExportableDiagramDocument,
  buildLlmPromptTemplate,
  copyLlmPromptTemplate,
  exportDiagramToJson,
} from '@/core/export/jsonExporter';
import {
  exportDiagramToMarkdown,
  extractMermaidFromMarkdown,
} from '@/core/export/mdExporter';
import {
  buildExecutionNarrativeMarkdown,
  describeTargetId,
} from '@/core/export/narrativeBuilder';
import { exportDiagramToSvg } from '@/core/export/svgExporter';
import {
  AIImportPayloadSchema,
  DiagramDocumentSchema,
  type DiagramDocument,
} from '@/core/schema';
import { resolveThemeDefinition } from '@/engine/themes';

const currentDir = dirname(fileURLToPath(import.meta.url));
const validDiagramRaw = readFileSync(
  resolve(currentDir, '../fixtures/valid-diagram.json'),
  'utf-8',
);
const invalidDiagramRaw = readFileSync(
  resolve(currentDir, '../fixtures/invalid-diagram.json'),
  'utf-8',
);
const sampleFlowchartMmd = readFileSync(
  resolve(currentDir, '../fixtures/sample-flowchart.mmd'),
  'utf-8',
);
const sampleSequenceMmd = readFileSync(
  resolve(currentDir, '../fixtures/sample-sequence.mmd'),
  'utf-8',
);

function loadValidDiagramFixture(): DiagramDocument {
  return DiagramDocumentSchema.parse(JSON.parse(validDiagramRaw));
}

function createSampleSvgElement(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 400 240');

  const nodeA = document.createElementNS(ns, 'g');
  nodeA.setAttribute('class', 'node');
  nodeA.setAttribute(DATA_ZD_ID_ATTR, 'flowchart:node:A');
  nodeA.setAttribute('onclick', 'alert("xss")');
  const rectA = document.createElementNS(ns, 'rect');
  rectA.setAttribute('x', '20');
  rectA.setAttribute('y', '20');
  rectA.setAttribute('width', '100');
  rectA.setAttribute('height', '40');
  nodeA.appendChild(rectA);

  const edgeAB = document.createElementNS(ns, 'path');
  edgeAB.setAttribute('class', 'flowchart-link');
  edgeAB.setAttribute(DATA_ZD_ID_ATTR, 'flowchart:edge:A->B:0');
  edgeAB.setAttribute('d', 'M 120 40 L 240 40');

  const evilScript = document.createElementNS(ns, 'script');
  evilScript.textContent = 'window.hacked = true;';

  const evilLink = document.createElementNS(ns, 'a');
  evilLink.setAttribute('href', 'javascript:alert(1)');

  const transientHit = document.createElementNS(ns, 'path');
  transientHit.setAttribute('data-zd-hit-target', 'true');

  svg.appendChild(nodeA);
  svg.appendChild(edgeAB);
  svg.appendChild(evilScript);
  svg.appendChild(evilLink);
  svg.appendChild(transientHit);

  return svg;
}

describe('jsonExporter & AIImportPayloadSchema', () => {
  it('validates the fixture and rejects invalid-diagram.json via Zod', () => {
    expect(DiagramDocumentSchema.safeParse(JSON.parse(validDiagramRaw)).success).toBe(true);
    expect(AIImportPayloadSchema.safeParse(JSON.parse(invalidDiagramRaw)).success).toBe(false);
  });

  it('exports a canonical Zod-valid JSON bundle and LLM prompt template', () => {
    const doc = loadValidDiagramFixture();
    const bundle = exportDiagramToJson(doc, resolveThemeDefinition('dark-neon', []));

    const parsed = JSON.parse(bundle.jsonString) as Record<string, unknown>;
    expect(AIImportPayloadSchema.safeParse(parsed).success).toBe(true);
    expect(parsed.themeId).toBe('dark-neon');
    expect(parsed.theme).toBeUndefined();

    expect(bundle.llmPromptTemplate).toContain('flowchart:node:<NodeId>');
    expect(bundle.llmPromptTemplate).toContain('Simülasyon Akışı');
    expect(bundle.llmPromptTemplate).toContain('Kullanıcı siparişi başlatır');
    expect(bundle.llmPromptTemplate).toContain('```json');
  });

  it('strips embedded %% @zd-meta comments when building exportable document', () => {
    const doc = loadValidDiagramFixture();
    const normalized = buildExportableDiagramDocument({
      ...doc,
      mermaidSource: `${doc.mermaidSource}\n%% @zd-meta {"themeId":"dark-neon"}`,
    });
    expect(normalized.mermaidSource).not.toContain('@zd-meta');
  });

  it('copies the LLM prompt template through the provided clipboard API', async () => {
    const doc = loadValidDiagramFixture();
    const writeText = vi.fn().mockResolvedValue(undefined);
    const copied = await copyLlmPromptTemplate(doc, undefined, { writeText });
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(copied);
    expect(copied).toBe(buildLlmPromptTemplate(doc));
  });
});

describe('mdExporter & narrativeBuilder', () => {
  it('builds resolved Turkish execution narratives for simulation steps and animation rules', () => {
    const doc = loadValidDiagramFixture();
    const narrative = buildExecutionNarrativeMarkdown(doc, '##');

    expect(narrative).toContain('## Simülasyon Akışı (Adım Adım)');
    expect(narrative).toContain('Düğüm: Start');
    expect(narrative).toContain('Bağlantı: Start → Validate');
    expect(narrative).toContain('Kullanıcı siparişi başlatır');
    expect(narrative).toContain('## Animasyon Kuralları');
    expect(narrative).toContain('Auto-Run `Açık`');
    expect(narrative).toContain('Efekt: `flow`');
  });

  it('falls back to raw targetId when element map does not contain the target', () => {
    const emptyMap = new Map();
    expect(describeTargetId('flowchart:node:Unknown', emptyMap)).toBe(
      'flowchart:node:Unknown',
    );
  });

  it('exports Markdown with title, fenced mermaid block, metadata, and execution narrative', () => {
    const doc = loadValidDiagramFixture();
    const md = exportDiagramToMarkdown(doc);

    expect(md).toContain('# Order Checkout Flow');
    expect(md).toContain('```mermaid');
    expect(md).toContain('@zd-meta');
    expect(md).toContain('## Simülasyon Akışı (Adım Adım)');

    const minimalMd = exportDiagramToMarkdown(doc, {
      includeTitleHeading: false,
      includeMetadataComments: false,
      includeExecutionNarrative: false,
    });
    expect(minimalMd).not.toContain('# Order Checkout Flow');
    expect(minimalMd).not.toContain('@zd-meta');
    expect(minimalMd).not.toContain('Simülasyon Akışı');
  });

  it('extracts raw Mermaid code from fenced Markdown blocks and raw fixtures', () => {
    const wrappedFlow = `# Demo\n\n\`\`\`mermaid\n${sampleFlowchartMmd}\`\`\`\n`;
    expect(extractMermaidFromMarkdown(wrappedFlow)).toBe(sampleFlowchartMmd.trim());
    expect(extractMermaidFromMarkdown(sampleSequenceMmd)).toBe(
      sampleSequenceMmd.trim(),
    );
    expect(extractMermaidFromMarkdown('   ')).toBe('');
  });
});

describe('svgExporter (Obsidian-safe pure CSS animations & simulation timeline)', () => {
  it('strips <script>, inline on* handlers, javascript: hrefs, and transient hit targets (R-03, R-04)', () => {
    const doc = loadValidDiagramFixture();
    const svgEl = createSampleSvgElement();

    const output = exportDiagramToSvg(svgEl, doc, {
      theme: resolveThemeDefinition('clean-modern', []),
      includeAnimations: true,
      playbackMode: 'animation',
    });

    expect(output).not.toMatch(/<script/i);
    expect(output).not.toMatch(/\sonclick=/i);
    expect(output).not.toMatch(/javascript:/i);
    expect(output).not.toContain('data-zd-hit-target');
    expect(output).toContain(`class="${CANVAS_SCOPE_CLASS}"`);
    expect(output).toContain('data-zd-export-style="true"');
    expect(output).toMatch(/data-zd-flow-overlay="flowchart:edge:A-(?:>|&gt;)B:0"/);
    expect(output).toContain('@keyframes');
  });

  it('embeds pure-CSS simulation timeline keyframes and caption bar in simulation mode', () => {
    const doc = loadValidDiagramFixture();
    const svgEl = createSampleSvgElement();

    const output = exportDiagramToSvg(svgEl, doc, {
      theme: resolveThemeDefinition('dark-neon', []),
      includeAnimations: true,
      playbackMode: 'simulation',
      includeSimulationCaptions: true,
    });

    expect(output).not.toMatch(/<script/i);
    expect(output).toContain('zd-export-sim-t0');
    expect(output).toContain('zd-export-sim-flow-beads');
    expect(output).toMatch(/data-zd-sim-flow-overlay="flowchart:edge:A-(?:>|&gt;)B:0"/);
    expect(output).toContain('data-zd-export-captions="true"');
    expect(output).toContain('1 / 3 · Kullanıcı siparişi başlatır');
    expect(output).toContain('3 / 3 · Sipariş tamamlanır');
  });

  it('omits animations and captions when includeAnimations is false', () => {
    const doc = loadValidDiagramFixture();
    const svgEl = createSampleSvgElement();

    const output = exportDiagramToSvg(svgEl, doc, {
      theme: resolveThemeDefinition('clean-modern', []),
      includeAnimations: false,
      playbackMode: 'simulation',
    });

    expect(output).not.toContain('zd-export-sim-t0');
    expect(output).not.toContain('data-zd-export-captions');
    expect(output).not.toContain('data-zd-flow-overlay');
  });
});
