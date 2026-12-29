import { stripMetadataComments } from '@/core/adapters';
import type { DiagramExportService, JsonExportBundle } from '@/core/contracts';
import {
  AIImportPayloadSchema,
  DIAGRAM_SCHEMA_VERSION,
  DiagramDocumentSchema,
  ThemeDefinitionSchema,
  type DiagramDocument,
  type ThemeDefinition,
} from '@/core/schema';
import { buildExecutionNarrativeMarkdown } from './narrativeBuilder';

/**
 * Normalizes a validated `DiagramDocument` (and optional `activeTheme`) into a canonical,
 * AI-ready `DiagramDocument` whose `mermaidSource` is free of redundant `%% @zd-meta` lines
 * and guaranteed to pass both `DiagramDocumentSchema` and `AIImportPayloadSchema` (`R-04`).
 */
export function buildExportableDiagramDocument(
  document: DiagramDocument,
  activeTheme?: ThemeDefinition,
): DiagramDocument {
  const validatedDoc = DiagramDocumentSchema.parse(document);
  const validatedTheme = activeTheme
    ? ThemeDefinitionSchema.parse(activeTheme)
    : validatedDoc.theme;

  const strippedSource = stripMetadataComments(validatedDoc.mermaidSource).trim();
  const cleanMermaidSource =
    strippedSource.length > 0 ? strippedSource : validatedDoc.mermaidSource.trim();

  const normalizedDoc = DiagramDocumentSchema.parse({
    ...validatedDoc,
    schemaVersion: DIAGRAM_SCHEMA_VERSION,
    mermaidSource: cleanMermaidSource,
    themeId: validatedTheme ? validatedTheme.id : validatedDoc.themeId,
    ...(validatedTheme ? { theme: validatedTheme } : {}),
  });

  // Guarantee exported JSON is 100% compatible with AIImportPayloadSchema (`M4.2` roundtrip)
  AIImportPayloadSchema.parse({
    schemaVersion: normalizedDoc.schemaVersion,
    id: normalizedDoc.id,
    title: normalizedDoc.title,
    workspaceMode: normalizedDoc.workspaceMode,
    diagramType: normalizedDoc.diagramType,
    mermaidSource: normalizedDoc.mermaidSource,
    themeId: normalizedDoc.themeId,
    ...(normalizedDoc.theme ? { theme: normalizedDoc.theme } : {}),
    animation: normalizedDoc.animation,
    simulationSteps: normalizedDoc.simulationSteps,
  });

  return normalizedDoc;
}

/**
 * Generates a structured LLM prompt template ("Prompt Şablonu Kopyala") teaching any
 * external AI assistant how to produce or modify a Zod-valid Zippy Diagrammer `.json` payload
 * with deterministic `data-zd-id` animation and step-by-step simulation bindings (`R-01`, `R-04`).
 */
export function buildLlmPromptTemplate(
  document: DiagramDocument,
  activeTheme?: ThemeDefinition,
): string {
  const normalizedDoc = buildExportableDiagramDocument(document, activeTheme);
  const currentJson = JSON.stringify(normalizedDoc, null, 2);
  const executionNarrative = buildExecutionNarrativeMarkdown(normalizedDoc, '###');

  const lines: string[] = [
    'Sen Zippy Diagrammer uyumlu bir diyagram ve simülasyon mimarısın.',
    'Aşağıdaki kurallara birebir uyarak YALNIZCA geçerli bir JSON nesnesi üret (açıklama metni ekleme veya tek bir ```json kod bloğu içinde döndür):',
    '',
    '### 1. Zorunlu JSON Şema Kuralları (`schemaVersion: "1.0.0"`)',
    '- `schemaVersion`: `"1.0.0"` (sabit)',
    '- `title`: Diyagram başlığı (1-120 karakter)',
    '- `workspaceMode`: `"structured"`',
    '- `diagramType`: `"flowchart"` veya `"sequence"`',
    '- `mermaidSource`: Geçerli Mermaid kodu (`flowchart TD/LR/...` veya `sequenceDiagram`). Koordinat veya `<script>` ekleme.',
    '- `themeId`: Hazır preset (`"clean-modern"`, `"dark-neon"`, `"minimal-sketch"`) veya özel tema kimliği.',
    '- `animation`: `{ "autoRun": boolean, "globalSpeed": 0.25..4, "rules": AnimationRule[] }`',
    '- `simulationSteps`: Sıralı `SimulationStep[]` dizisi (`order`: 0, 1, 2..., `targetId`, `effect`, `durationMs`: 100..60000, opsiyonel `caption`).',
    '',
    '### 2. Deterministik `targetId` (`data-zd-id`) Kuralları (KRİTİK)',
    'Mermaid rastgele DOM ID kullanma! Tüm `animation.rules[].targetId` ve `simulationSteps[].targetId` alanları şu formatta olmalıdır:',
    '- Flowchart düğümü: `flowchart:node:<NodeId>` (ör. `flowchart:node:A`)',
    '- Flowchart oku: `flowchart:edge:<FromId>-><ToId>:<0-tabanlı-tekrar>` (ör. `flowchart:edge:A->B:0`)',
    '- Flowchart alt grafiği: `flowchart:subgraph:<SubgraphId>`',
    '- Sequence katılımcısı: `sequence:participant:<ParticipantId>` (ör. `sequence:participant:Alice`)',
    '- Sequence mesajı: `sequence:msg:<0-tabanlı-mesaj-sırası>:<FromId>-><ToId>` (ör. `sequence:msg:0:Alice->Bob`)',
    '',
    '### 3. İzin Verilen Efekt Türleri (`effect`)',
    '`"flow"` (akan toplar - oklar/mesajlar için önerilir), `"highlight"`, `"pulse"`, `"glow"`, `"fade"`, `"dash"`',
    '',
  ];

  if (executionNarrative) {
    lines.push(
      '### 4. Mevcut Yürütme / Simülasyon Özeti (Diyagramın Çalışma Sırası)',
      executionNarrative,
      '',
      '### 5. Mevcut Diyagram Bağlamı (Referans JSON)',
      '```json',
      currentJson,
      '```',
      '',
      '### 6. İstenen Değişiklik / Yeni Diyagram Görevi',
      '[İSTEĞİNİZİ BURAYA YAZIN — örn. "Bu akışa hata yakalama ve önbellek adımlarını ekleyip her adımı anlatan 5 adımlık simülasyon oluştur."]',
    );
  } else {
    lines.push(
      '### 4. Mevcut Diyagram Bağlamı (Referans JSON)',
      '```json',
      currentJson,
      '```',
      '',
      '### 5. İstenen Değişiklik / Yeni Diyagram Görevi',
      '[İSTEĞİNİZİ BURAYA YAZIN — örn. "Bu akışa hata yakalama ve önbellek adımlarını ekleyip her adımı anlatan 5 adımlık simülasyon oluştur."]',
    );
  }

  return lines.join('\n');
}

/**
 * Exports a `DiagramDocument` into a Zod-validated JSON string and ready-to-copy LLM prompt template (`M4.1`).
 */
export const exportDiagramToJson: DiagramExportService['exportJson'] = (
  document: DiagramDocument,
  activeTheme?: ThemeDefinition,
): JsonExportBundle => {
  const normalizedDoc = buildExportableDiagramDocument(document, activeTheme);
  const jsonString = JSON.stringify(normalizedDoc, null, 2);
  const llmPromptTemplate = buildLlmPromptTemplate(normalizedDoc);

  return {
    jsonString,
    llmPromptTemplate,
  };
};

/**
 * Copies the generated LLM prompt template directly to the system clipboard ("Prompt Şablonu Kopyala")
 * and returns the copied prompt text.
 */
export async function copyLlmPromptTemplate(
  document: DiagramDocument,
  activeTheme?: ThemeDefinition,
  clipboardApi?: Pick<Clipboard, 'writeText'>,
): Promise<string> {
  const promptText = buildLlmPromptTemplate(document, activeTheme);
  const resolvedClipboard =
    clipboardApi ??
    (typeof globalThis.navigator !== 'undefined'
      ? globalThis.navigator.clipboard
      : undefined);

  if (resolvedClipboard && typeof resolvedClipboard.writeText === 'function') {
    await resolvedClipboard.writeText(promptText);
  }

  return promptText;
}
