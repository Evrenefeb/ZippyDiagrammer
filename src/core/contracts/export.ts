import type { DiagramDocument, ThemeDefinition } from '@/core/schema';

/**
 * Options for exporting a diagram to Markdown (`.md`) with `%%` metadata (`M4.1`).
 */
export interface MarkdownExportOptions {
  readonly includeTitleHeading?: boolean;
  readonly includeMetadataComments?: boolean;
}

/**
 * Options for exporting a standalone, `<script>`-free CSS `@keyframes` `.svg` (`M4.3`, `R-03`).
 */
export interface SvgExportOptions {
  readonly theme: ThemeDefinition;
  readonly includeAnimations?: boolean;
  readonly paddingPx?: number;
}

/**
 * AI-ready export & prompt template result (`M4.1`).
 */
export interface JsonExportBundle {
  readonly jsonString: string;
  readonly llmPromptTemplate: string;
}

/**
 * Unified export service signatures consumed by `TopBar` and `M4.1` / `M4.3`.
 */
export interface DiagramExportService {
  exportJson(document: DiagramDocument, activeTheme?: ThemeDefinition): JsonExportBundle;
  exportMarkdown(document: DiagramDocument, options?: MarkdownExportOptions): string;
  exportSvg(
    svgRoot: SVGSVGElement,
    document: DiagramDocument,
    options: SvgExportOptions,
  ): string;
}
