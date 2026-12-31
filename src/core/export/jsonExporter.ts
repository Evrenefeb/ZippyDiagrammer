import { stripMetadataComments } from '@/core/adapters';
import type { DiagramExportService, JsonExportBundle } from '@/core/contracts';
import {
  AIImportPayloadSchema,
  DIAGRAM_SCHEMA_VERSION,
  DiagramDocumentSchema,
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
  const strippedSource = stripMetadataComments(validatedDoc.mermaidSource).trim();
  const cleanMermaidSource =
    strippedSource.length > 0 ? strippedSource : validatedDoc.mermaidSource.trim();

  const normalizedThemeId =
    (activeTheme?.id ?? validatedDoc.themeId) === 'dark-neon'
      ? 'dark-neon'
      : 'clean-modern';
  const restWithoutCustomTheme = { ...validatedDoc };
  delete restWithoutCustomTheme.theme;

  const normalizedDoc = DiagramDocumentSchema.parse({
    ...restWithoutCustomTheme,
    schemaVersion: DIAGRAM_SCHEMA_VERSION,
    mermaidSource: cleanMermaidSource,
    themeId: normalizedThemeId,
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
    'You are a Zippy Diagrammer compatible diagram and simulation architect.',
    'Follow the rules below strictly and return ONLY a valid JSON object (no extra explanation, or wrapped in a single ```json code block):',
    '',
    '### 1. Required JSON Schema Rules (`schemaVersion: "1.0.0"`)',
    '- `schemaVersion`: `"1.0.0"` (fixed)',
    '- `title`: Diagram title (1-120 characters)',
    '- `workspaceMode`: `"structured"`',
    '- `diagramType`: `"flowchart"`, `"sequence"`, `"class"`, `"er"`, `"state"`, or `"folder"`',
    '- `mermaidSource`: Valid Mermaid code (or ASCII tree for `"folder"`). Do not include coordinates or `<script>` tags.',
    '- `animation`: `{ "autoRun": boolean, "globalSpeed": 0.25..4, "rules": AnimationRule[] }`',
    '- `simulationSteps`: Ordered `SimulationStep[]` array (`order`: 0, 1, 2..., `targetId`, `effect`, `durationMs`: 100..60000, optional `caption`).',
    '',
    '### 2. Deterministic `targetId` (`data-zd-id`) Rules (CRITICAL)',
    'Never use transient Mermaid DOM IDs! All `animation.rules[].targetId` and `simulationSteps[].targetId` values must follow these formats:',
    '- Flowchart node: `flowchart:node:<NodeId>` (e.g. `flowchart:node:A`)',
    '- Flowchart edge: `flowchart:edge:<FromId>-><ToId>:<0-based-occurrence>` (e.g. `flowchart:edge:A->B:0`)',
    '- Flowchart subgraph: `flowchart:subgraph:<SubgraphId>`',
    '- Sequence participant: `sequence:participant:<ParticipantId>` (e.g. `sequence:participant:Alice`)',
    '- Sequence message: `sequence:msg:<0-based-message-index>:<FromId>-><ToId>` (e.g. `sequence:msg:0:Alice->Bob`)',
    '- Class node / edge: `class:node:<ClassId>`, `class:edge:<FromId>-><ToId>:<0-based-occurrence>`',
    '- ER node / edge: `er:node:<EntityId>`, `er:edge:<FromId>-><ToId>:<0-based-occurrence>`',
    '- State node / edge: `state:node:<StateId>`, `state:edge:<FromId>-><ToId>:<0-based-occurrence>`',
    '- Folder node: `folder:node:<path/to/item>`',
    '',
    '### 3. Allowed Effect Types (`effect`)',
    '`"flow"` (moving orbs — recommended for edges/messages), `"highlight"`, `"pulse"`, `"glow"`, `"fade"`, `"dash"`',
    '',
  ];

  if (executionNarrative) {
    lines.push(
      '### 4. Current Execution / Simulation Summary',
      executionNarrative,
      '',
      '### 5. Current Diagram Context (Reference JSON)',
      '```json',
      currentJson,
      '```',
      '',
      '### 6. Requested Change / New Diagram Task',
      '[ENTER YOUR REQUEST HERE — e.g. "Add error handling and caching steps to this flow and create a 5-step simulation explaining each step."]',
    );
  } else {
    lines.push(
      '### 4. Current Diagram Context (Reference JSON)',
      '```json',
      currentJson,
      '```',
      '',
      '### 5. Requested Change / New Diagram Task',
      '[ENTER YOUR REQUEST HERE — e.g. "Add error handling and caching steps to this flow and create a 5-step simulation explaining each step."]',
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
