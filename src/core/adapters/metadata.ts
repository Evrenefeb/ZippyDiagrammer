import { ZippyMetadataSchema, type ZippyMetadata } from '@/core/schema';

/**
 * Canonical Mermaid comment marker prefix for embedded Zippy Diagrammer metadata.
 */
export const ZD_META_PREFIX = '%% @zd-meta' as const;

const SINGLE_LINE_META_REGEX = /^\s*%%\s*@zd-meta(?!-start\b|-end\b)\s*(.*)$/i;
const BLOCK_START_META_REGEX = /^\s*%%\s*@zd-meta-start\b.*$/i;
const BLOCK_END_META_REGEX = /^\s*%%\s*@zd-meta-end\b.*$/i;
const COMMENT_PREFIX_REGEX = /^\s*%%\s?/;

/**
 * Builds a clean metadata object containing only defined fields, or `null` if empty.
 */
function normalizeMetadataForOutput(metadata: ZippyMetadata): ZippyMetadata | null {
  const candidate: Record<string, unknown> = {};

  if (metadata.themeId !== undefined) {
    candidate.themeId = metadata.themeId;
  }
  if (metadata.animation !== undefined) {
    candidate.animation = metadata.animation;
  }
  if (metadata.simulationSteps !== undefined) {
    candidate.simulationSteps = metadata.simulationSteps;
  }

  if (Object.keys(candidate).length === 0) {
    return null;
  }

  const validated = ZippyMetadataSchema.safeParse(candidate);
  if (!validated.success) {
    return null;
  }

  const clean: Record<string, unknown> = {};
  if (validated.data.themeId !== undefined) {
    clean.themeId = validated.data.themeId;
  }
  if (validated.data.animation !== undefined) {
    clean.animation = validated.data.animation;
  }
  if (validated.data.simulationSteps !== undefined) {
    clean.simulationSteps = validated.data.simulationSteps;
  }

  return Object.keys(clean).length > 0 ? (clean as ZippyMetadata) : null;
}

function tryParseMetadataJson(rawJson: string): ZippyMetadata | null {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return null;
  }

  try {
    const parsedJson: unknown = JSON.parse(trimmed);
    if (typeof parsedJson !== 'object' || parsedJson === null || Array.isArray(parsedJson)) {
      return null;
    }
    const validated = ZippyMetadataSchema.safeParse(parsedJson);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}

/**
 * Extracts and Zod-validates `ZippyMetadata` from `%% @zd-meta` comment lines.
 * Gracefully returns `{}` when metadata is absent or malformed so corrupt comments never crash parsing.
 */
export function extractMetadata(mermaidSource: string): ZippyMetadata {
  if (!mermaidSource) {
    return {};
  }

  const lines = mermaidSource.split(/\r?\n/);
  let merged: ZippyMetadata = {};
  let inBlock = false;
  let blockBuffer: string[] = [];

  for (const line of lines) {
    if (inBlock) {
      if (BLOCK_END_META_REGEX.test(line)) {
        inBlock = false;
        const parsedBlock = tryParseMetadataJson(blockBuffer.join('\n'));
        if (parsedBlock) {
          merged = { ...merged, ...parsedBlock };
        }
        blockBuffer = [];
        continue;
      }

      if (COMMENT_PREFIX_REGEX.test(line)) {
        blockBuffer.push(line.replace(COMMENT_PREFIX_REGEX, ''));
      } else {
        // Unclosed / broken block before normal Mermaid line: discard corrupt block safely
        inBlock = false;
        blockBuffer = [];
      }
      continue;
    }

    if (BLOCK_START_META_REGEX.test(line)) {
      inBlock = true;
      blockBuffer = [];
      continue;
    }

    const singleMatch = SINGLE_LINE_META_REGEX.exec(line);
    if (singleMatch) {
      const payloadText = singleMatch[1] ?? '';
      const parsedLine = tryParseMetadataJson(payloadText);
      if (parsedLine) {
        merged = { ...merged, ...parsedLine };
      }
    }
  }

  return merged;
}

/**
 * Removes Zippy `%% @zd-meta` comments while preserving regular user `%%` comments and directives.
 */
export function stripMetadataComments(mermaidSource: string): string {
  if (!mermaidSource) {
    return '';
  }

  const lineEnding = mermaidSource.includes('\r\n') ? '\r\n' : '\n';
  const lines = mermaidSource.split(/\r?\n/);
  const keptLines: string[] = [];
  let inBlock = false;
  let removedAny = false;

  for (const line of lines) {
    if (inBlock) {
      removedAny = true;
      if (BLOCK_END_META_REGEX.test(line)) {
        inBlock = false;
        continue;
      }
      if (COMMENT_PREFIX_REGEX.test(line)) {
        continue;
      }
      inBlock = false;
    }

    if (BLOCK_START_META_REGEX.test(line)) {
      inBlock = true;
      removedAny = true;
      continue;
    }

    if (SINGLE_LINE_META_REGEX.test(line)) {
      removedAny = true;
      continue;
    }

    keptLines.push(line);
  }

  if (!removedAny) {
    return mermaidSource;
  }

  // Trim trailing blank lines left behind after stripping metadata lines
  while (keptLines.length > 0 && (keptLines[keptLines.length - 1] ?? '').trim() === '') {
    keptLines.pop();
  }

  return keptLines.join(lineEnding);
}

/**
 * Writes, updates, or removes the `%% @zd-meta` comment line without disturbing user `%%` comments.
 */
export function injectMetadata(mermaidSource: string, metadata: ZippyMetadata): string {
  const lineEnding = mermaidSource.includes('\r\n') ? '\r\n' : '\n';
  const cleanBase = stripMetadataComments(mermaidSource).replace(/(?:\r?\n)+$/, '');
  const normalized = normalizeMetadataForOutput(metadata);

  if (!normalized) {
    return cleanBase;
  }

  const serializedLine = `${ZD_META_PREFIX} ${JSON.stringify(normalized)}`;
  if (!cleanBase) {
    return serializedLine;
  }

  return `${cleanBase}${lineEnding}${serializedLine}`;
}

/**
 * Splitsleading/preamble trivia (`---` frontmatter, `%%{...}%%` directives, `%%` comments, blank lines)
 * and returns the 0-based line index of the first active diagram header line (or `-1` if none),
 * or an error if frontmatter / directive blocks are unclosed.
 */
export function findHeaderLineIndex(
  lines: readonly string[],
): { readonly index: number } | { readonly error: string; readonly line: number } {
  let i = 0;

  // Skip leading blank lines before optional YAML frontmatter
  while (i < lines.length && (lines[i] ?? '').trim() === '') {
    i += 1;
  }

  // Optional YAML frontmatter (`---` ... `---`)
  if (i < lines.length && (lines[i] ?? '').trim() === '---') {
    const startLine = i + 1;
    i += 1;
    let closed = false;
    while (i < lines.length) {
      if ((lines[i] ?? '').trim() === '---') {
        closed = true;
        i += 1;
        break;
      }
      i += 1;
    }
    if (!closed) {
      return { error: 'Unclosed YAML frontmatter block ("---")', line: startLine };
    }
  }

  while (i < lines.length) {
    const trimmed = (lines[i] ?? '').trim();

    if (trimmed === '') {
      i += 1;
      continue;
    }

    // Multi-line or single-line `%%{ ... }%%` directive
    if (trimmed.startsWith('%%{')) {
      const startLine = i + 1;
      if (trimmed.includes('}%%')) {
        const afterDirective = trimmed.slice(trimmed.indexOf('}%%') + 3).trim();
        if (afterDirective === '' || afterDirective.startsWith('%%')) {
          i += 1;
          continue;
        }
      } else {
        i += 1;
        let closed = false;
        while (i < lines.length) {
          if ((lines[i] ?? '').includes('}%%')) {
            closed = true;
            i += 1;
            break;
          }
          i += 1;
        }
        if (!closed) {
          return { error: 'Unclosed Mermaid directive ("%%{ ... }%%")', line: startLine };
        }
        continue;
      }
    }

    // Standard `%%` comment
    if (trimmed.startsWith('%%')) {
      i += 1;
      continue;
    }

    return { index: i };
  }

  return { index: -1 };
}

/**
 * Strips trailing `%% ...` comments outside double quotes on a single Mermaid line.
 */
export function stripInlineComment(line: string): string {
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"' && line[i - 1] !== '\\') {
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && ch === '%' && line[i + 1] === '%') {
      // Allow inline %%{...}%% directive at start if followed by code
      if (line[i + 2] === '{') {
        const closeIdx = line.indexOf('}%%', i + 3);
        if (closeIdx !== -1) {
          const before = line.slice(0, i);
          const after = stripInlineComment(line.slice(closeIdx + 3));
          return `${before}${after}`;
        }
      }
      return line.slice(0, i);
    }
  }
  return line;
}
