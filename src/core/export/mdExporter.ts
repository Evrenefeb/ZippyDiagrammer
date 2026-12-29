import { injectMetadata, stripMetadataComments } from '@/core/adapters';
import type {
  DiagramExportService,
  MarkdownExportOptions,
} from '@/core/contracts';
import {
  DiagramDocumentSchema,
  type DiagramDocument,
  type ZippyMetadata,
} from '@/core/schema';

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
export const exportDiagramToMarkdown: DiagramExportService['exportMarkdown'] = (
  document: DiagramDocument,
  options?: MarkdownExportOptions,
): string => {
  const validatedDoc = DiagramDocumentSchema.parse(document);
  const includeTitleHeading = options?.includeTitleHeading ?? true;
  const includeMetadataComments = options?.includeMetadataComments ?? true;

  const cleanMermaid = stripMetadataComments(validatedDoc.mermaidSource).trim();
  const mermaidPayload = includeMetadataComments
    ? injectMetadata(cleanMermaid, buildDocumentMetadata(validatedDoc))
    : cleanMermaid;

  const sections: string[] = [];

  if (includeTitleHeading) {
    sections.push(`# ${sanitizeHeadingTitle(validatedDoc.title)}`, '');
  }

  sections.push('```mermaid', mermaidPayload, '```', '');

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
