import { injectMetadata, stripMetadataComments } from '@/core/adapters';
import type { MarkdownExportOptions } from '@/core/contracts';
import {
  DiagramDocumentSchema,
  type DiagramDocument,
  type ZippyMetadata,
} from '@/core/schema';
import { buildExecutionNarrativeMarkdown } from './narrativeBuilder';

export interface ExtendedMarkdownExportOptions extends MarkdownExportOptions {
  /**
   * Appends human- and AI-readable Markdown sections describing step-by-step
   * simulation execution and continuous animation rules. Defaults to `true`.
   */
  readonly includeExecutionNarrative?: boolean;
}

function sanitizeHeadingTitle(rawTitle: string): string {
  const singleLine = rawTitle.replace(/[\r\n]+/g, ' ').trim();
  return singleLine.length > 0 ? singleLine : 'Untitled Diagram';
}

function buildDocumentMetadata(document: DiagramDocument): ZippyMetadata {
  const hasRules = document.animation.rules.length > 0;
  const hasNonDefaultAnimation =
    document.animation.autoRun ||
    document.animation.globalSpeed !== 1 ||
    hasRules;
  const hasSimSteps = document.simulationSteps.length > 0;

  return {
    themeId: document.themeId,
    ...(hasNonDefaultAnimation ? { animation: document.animation } : {}),
    ...(hasSimSteps ? { simulationSteps: document.simulationSteps } : {}),
  };
}

/**
 * Exports a `DiagramDocument` to a clean GitHub/Obsidian-compatible Markdown (`.md`) string
 * containing a fenced ```mermaid``` block with optional `# Title` heading and `%% @zd-meta`
 * lossless animation/simulation/theme metadata (`M4.1`).
 */
export const exportDiagramToMarkdown: (
  document: DiagramDocument,
  options?: ExtendedMarkdownExportOptions,
) => string = (
  document: DiagramDocument,
  options?: ExtendedMarkdownExportOptions,
): string => {
  const validatedDoc = DiagramDocumentSchema.parse(document);
  const includeTitleHeading = options?.includeTitleHeading ?? true;
  const includeMetadataComments = options?.includeMetadataComments ?? true;
  const includeExecutionNarrative = options?.includeExecutionNarrative ?? true;

  const cleanMermaid = stripMetadataComments(validatedDoc.mermaidSource).trim();
  const mermaidPayload = includeMetadataComments
    ? injectMetadata(cleanMermaid, buildDocumentMetadata(validatedDoc))
    : cleanMermaid;

  const sections: string[] = [];

  if (includeTitleHeading) {
    sections.push(`# ${sanitizeHeadingTitle(validatedDoc.title)}`, '');
  }

  const fenceLang = validatedDoc.diagramType === 'folder' ? 'text' : 'mermaid';
  sections.push(`\`\`\`${fenceLang}`, mermaidPayload, '```', '');

  if (includeExecutionNarrative) {
    const narrative = buildExecutionNarrativeMarkdown(validatedDoc, '##');
    if (narrative) {
      sections.push(narrative, '');
    }
  }

  return sections.join('\n');
};

/**
 * Extracts the first ```mermaid ... ``` fenced code block from a Markdown document
 * (or returns the trimmed input as-is when raw Mermaid code is pasted directly).
 */
export function extractMermaidFromMarkdown(markdownOrMermaid: string): string {
  const trimmed = markdownOrMermaid.trim();
  if (!trimmed) {
    return '';
  }

  const fencedMatch = /```mermaid[ \t]*\r?\n([\s\S]*?)```/i.exec(trimmed);
  if (fencedMatch && fencedMatch[1] !== undefined) {
    return fencedMatch[1].trim();
  }

  const genericFenceMatch = /^```[a-z0-9_-]*[ \t]*\r?\n([\s\S]*?)\r?\n```$/i.exec(
    trimmed,
  );
  if (genericFenceMatch && genericFenceMatch[1] !== undefined) {
    return genericFenceMatch[1].trim();
  }

  return trimmed;
}
