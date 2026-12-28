const SINGLE_LINE_META_REGEX = /^\s*%%\s*@zd-meta(?!-start\b|-end\b)\s*(.*)$/i;
const BLOCK_START_META_REGEX = /^\s*%%\s*@zd-meta-start\b.*$/i;
const BLOCK_END_META_REGEX = /^\s*%%\s*@zd-meta-end\b.*$/i;
const COMMENT_PREFIX_REGEX = /^\s*%%\s?/;

export interface ExtractedMetadataBlock {
  readonly visibleSource: string;
  readonly metadataLines: string[];
  readonly hasMetadata: boolean;
}

/**
 * Separates Zippy Diagrammer metadata comments (`%% @zd-meta` lines and
 * `%% @zd-meta-start` .. `%% @zd-meta-end` blocks) from visible Mermaid code
 * while keeping regular user `%%` comments and directives intact.
 *
 * Self-contained helper mirroring `src/core/adapters/metadata.ts` so the
 * M2.2 code editor stays decoupled from adapter internals.
 */
export function extractMetadataBlock(source: string): ExtractedMetadataBlock {
  if (!source) {
    return {
      visibleSource: '',
      metadataLines: [],
      hasMetadata: false,
    };
  }

  const lineEnding = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(/\r?\n/);
  const visibleLines: string[] = [];
  const metadataLines: string[] = [];
  let inBlock = false;

  for (const line of lines) {
    if (inBlock) {
      if (BLOCK_END_META_REGEX.test(line)) {
        metadataLines.push(line);
        inBlock = false;
        continue;
      }

      if (COMMENT_PREFIX_REGEX.test(line)) {
        metadataLines.push(line);
        continue;
      }

      // Unclosed block before normal Mermaid code: stop treating subsequent lines as metadata.
      inBlock = false;
    }

    if (BLOCK_START_META_REGEX.test(line)) {
      metadataLines.push(line);
      inBlock = true;
      continue;
    }

    if (SINGLE_LINE_META_REGEX.test(line)) {
      metadataLines.push(line);
      continue;
    }

    visibleLines.push(line);
  }

  return {
    visibleSource: visibleLines.join(lineEnding),
    metadataLines,
    hasMetadata: metadataLines.length > 0,
  };
}

/**
 * Re-attaches previously extracted `%% @zd-meta` lines to edited Mermaid code
 * without losing or corrupting hidden metadata.
 */
export function mergeMetadataBlock(
  visibleSource: string,
  metadataLines: readonly string[],
): string {
  if (metadataLines.length === 0) {
    return visibleSource;
  }

  const lineEnding =
    visibleSource.includes('\r\n') ||
    metadataLines.some((line) => line.includes('\r\n'))
      ? '\r\n'
      : '\n';

  const normalizedMeta = metadataLines.join(lineEnding);
  if (visibleSource.length === 0) {
    return normalizedMeta;
  }

  return `${visibleSource}${lineEnding}${normalizedMeta}`;
}

/**
 * Counts embedded Zippy metadata comment lines without altering the source.
 */
export function countMetadataLines(source: string): number {
  return extractMetadataBlock(source).metadataLines.length;
}
