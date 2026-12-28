import type { DiagramType, ZippyMetadata } from '@/core/schema';
import type { Result, SyntaxErrorInfo } from './common';

/**
 * Semantic element kinds normalized across Flowchart, Sequence, and future adapters.
 */
export type DiagramElementKind =
  | 'node'
  | 'edge'
  | 'participant'
  | 'message'
  | 'subgraph';

/**
 * Normalized diagram element mapped to a deterministic `data-zd-id` (`R-01`).
 */
export interface DiagramElement {
  /** Deterministic Zippy identifier (e.g. `flowchart:node:A`, `sequence:msg:0:Alice->Bob`). */
  readonly zdId: string;
  readonly kind: DiagramElementKind;
  readonly label: string;
  /** Raw Mermaid token/identifier in source (e.g. `A`, `Alice`). */
  readonly mermaidId?: string;
  /** Source endpoint `zdId` for edges and sequence messages. */
  readonly fromZdId?: string;
  /** Target endpoint `zdId` for edges and sequence messages. */
  readonly toZdId?: string;
  /** 1-based line number in `mermaidSource`, when available. */
  readonly line?: number;
}

/**
 * Result of parsing Mermaid source through a `DiagramAdapter`.
 */
export interface ParsedDiagram {
  readonly diagramType: DiagramType;
  readonly elements: readonly DiagramElement[];
  readonly metadata: ZippyMetadata;
  /** Mermaid source stripped of `%%` Zippy metadata comments. */
  readonly cleanSource: string;
  /** Original Mermaid source passed to `parse()`. */
  readonly rawSource: string;
}

/**
 * Node shape hint when creating connected nodes from `ContextualToolbar`.
 */
export type FlowchartNodeShape = 'rect' | 'round' | 'stadium' | 'diamond' | 'circle';

/**
 * Visual canvas editing intents triggered from `ContextualToolbar` (Miro/ArkDraw style).
 */
export type CanvasMutation =
  | {
      readonly type: 'add-connected-node';
      readonly fromZdId: string;
      readonly label: string;
      readonly edgeLabel?: string;
      readonly targetZdId?: string;
      readonly shape?: FlowchartNodeShape;
    }
  | {
      readonly type: 'update-label';
      readonly zdId: string;
      readonly label: string;
    }
  | {
      readonly type: 'delete-element';
      readonly zdId: string;
    };

/**
 * Pluggable diagram adapter contract (`M1.3`, extensible in `M6.2` to Class/State/ER).
 */
export interface DiagramAdapter {
  readonly type: DiagramType;
  readonly displayName: string;
  readonly defaultTemplate: string;

  /**
   * Returns true if the given Mermaid code header belongs to this diagram type.
   */
  detect(mermaidSource: string): boolean;

  /**
   * Parses Mermaid syntax into normalized elements and embedded `%%` Zippy metadata.
   */
  parse(mermaidSource: string): Result<ParsedDiagram, SyntaxErrorInfo>;

  /**
   * Deterministically tags rendered SVG elements with `data-zd-id` and `data-zd-kind` (`R-01`),
   * returning a lookup map from `zdId` to the annotated `SVGElement`.
   */
  annotateSvg(
    svgRoot: SVGSVGElement,
    parsed: ParsedDiagram,
  ): ReadonlyMap<string, SVGElement>;

  /**
   * Applies a visual canvas mutation (`ContextualToolbar`) and returns updated Mermaid source.
   */
  applyMutation(
    mermaidSource: string,
    mutation: CanvasMutation,
  ): Result<string, SyntaxErrorInfo>;

  /**
   * Reads `%%` Zippy metadata comments embedded in Mermaid code.
   */
  extractMetadata(mermaidSource: string): ZippyMetadata;

  /**
   * Writes or updates `%%` Zippy metadata comments inside Mermaid code.
   */
  injectMetadata(mermaidSource: string, metadata: ZippyMetadata): string;

  /**
   * Removes `%%` Zippy metadata comments for clean display when hidden in `CodeEditorPanel`.
   */
  stripMetadataComments(mermaidSource: string): string;
}

/**
 * Registry contract managing available `DiagramAdapter` plugins.
 */
export interface DiagramAdapterRegistry {
  register(adapter: DiagramAdapter): void;
  get(type: DiagramType): DiagramAdapter | undefined;
  detect(mermaidSource: string): DiagramAdapter | undefined;
  list(): readonly DiagramAdapter[];
}
