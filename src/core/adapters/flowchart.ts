import {
  DATA_ZD_ID_ATTR,
  DATA_ZD_KIND_ATTR,
  err,
  ok,
  type CanvasMutation,
  type DiagramAdapter,
  type DiagramElement,
  type FlowchartNodeShape,
  type ParsedDiagram,
  type Result,
  type SyntaxErrorInfo,
} from '@/core/contracts';
import type { ZippyMetadata } from '@/core/schema';
import {
  extractMetadata,
  findHeaderLineIndex,
  injectMetadata,
  stripInlineComment,
  stripMetadataComments,
} from './metadata';

const FLOWCHART_HEADER_DETECT_REGEX = /^(?:flowchart|graph)(?:\s+(?:TD|TB|BT|RL|LR))?\s*$/i;
const FLOWCHART_HEADER_STRICT_REGEX = /^(?:flowchart|graph)(?:\s+(TD|TB|BT|RL|LR))?$/i;

const RESERVED_KEYWORDS = new Set([
  'flowchart',
  'graph',
  'subgraph',
  'end',
  'direction',
  'classDef',
  'class',
  'style',
  'linkStyle',
  'click',
]);

const SHAPE_DELIMITERS: ReadonlyArray<{
  readonly open: string;
  readonly close: string;
}> = [
  { open: '(((', close: ')))' },
  { open: '((', close: '))' },
  { open: '([', close: '])' },
  { open: '[[', close: ']]' },
  { open: '[(', close: ')]' },
  { open: '{{', close: '}}' },
  { open: '[/', close: '/]' },
  { open: '[\\', close: '\\]' },
  { open: '[/', close: '\\]' },
  { open: '[\\', close: '/]' },
  { open: '>', close: ']' },
  { open: '[', close: ']' },
  { open: '(', close: ')' },
  { open: '{', close: '}' },
];

const PLAIN_ARROWS = [
  '<--->',
  '<-->',
  '<-.->',
  '<===>',
  '<==>',
  'o---o',
  'o--o',
  'x---x',
  'x--x',
  '-..->',
  '-.->',
  '-..-',
  '-.-',
  '====>',
  '===>',
  '==>',
  '====',
  '===',
  '---->',
  '--->',
  '-->',
  '----',
  '---',
  '--o',
  '--x',
  '~~~~',
  '~~~',
] as const;

interface NodeOccurrence {
  readonly mermaidId: string;
  readonly label: string;
  readonly hasExplicitShape: boolean;
  readonly shapeOpen: string;
  readonly shapeClose: string;
  readonly line: number;
  /** Absolute character range of this node token in `mermaidSource`. */
  readonly absStart: number;
  readonly absEnd: number;
  /** Raw text of this node token (e.g. `A[Start]`). */
  readonly rawText: string;
}

interface EdgeOccurrence {
  readonly zdId: string;
  readonly fromId: string;
  readonly toId: string;
  readonly pairOccurrenceIndex: number;
  readonly label: string;
  readonly baseArrow: string;
  readonly line: number;
  /** Absolute character range of the arrow operator (including label) in `mermaidSource`. */
  readonly arrowAbsStart: number;
  readonly arrowAbsEnd: number;
}

interface SubgraphOccurrence {
  readonly zdId: string;
  readonly mermaidId: string;
  readonly label: string;
  readonly line: number;
  readonly lineIndex: number;
}

interface StatementChainRecord {
  readonly line: number;
  readonly lineIndex: number;
  /** Absolute character range of the statement text in `mermaidSource`. */
  readonly absStart: number;
  readonly absEnd: number;
  readonly groups: ReadonlyArray<ReadonlyArray<NodeOccurrence>>;
  readonly arrows: ReadonlyArray<{
    readonly baseArrow: string;
    readonly label: string;
    readonly absStart: number;
    readonly absEnd: number;
    readonly rawArrow: string;
    readonly edges: ReadonlyArray<EdgeOccurrence>;
  }>;
}

interface InternalParseSuccess {
  readonly parsed: ParsedDiagram;
  readonly nodeOccurrences: readonly NodeOccurrence[];
  readonly edgeOccurrences: readonly EdgeOccurrence[];
  readonly subgraphOccurrences: readonly SubgraphOccurrence[];
  readonly statements: readonly StatementChainRecord[];
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function unquoteLabel(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed
      .slice(1, -1)
      .replace(/\\"/g, '"')
      .replace(/#quot;/gi, '"');
  }
  return trimmed.replace(/#quot;/gi, '"');
}

function formatNodeLabelForShape(label: string): string {
  const clean = label.trim();
  if (clean === '') {
    return '""';
  }
  if (/^[A-Za-z0-9 _.,:/?!+'-]+$/.test(clean)) {
    return clean;
  }
  const escaped = clean.replace(/"/g, '#quot;');
  return `"${escaped}"`;
}

function formatNodeWithShape(
  mermaidId: string,
  label: string,
  shape: FlowchartNodeShape = 'rect',
): string {
  const formatted = formatNodeLabelForShape(label);
  switch (shape) {
    case 'round':
      return `${mermaidId}(${formatted})`;
    case 'stadium':
      return `${mermaidId}([${formatted}])`;
    case 'diamond':
      return `${mermaidId}{${formatted}}`;
    case 'circle':
      return `${mermaidId}((${formatted}))`;
    case 'rect':
    default:
      return `${mermaidId}[${formatted}]`;
  }
}

function sanitizePipeLabel(label: string): string {
  return label.trim().replace(/\|/g, '/');
}

function deriveBaseArrow(rawBase: string): string {
  if (rawBase.includes('.')) {
    return rawBase.endsWith('>') ? '-.->' : '-.-';
  }
  if (rawBase.startsWith('==') || rawBase.startsWith('<==')) {
    return rawBase.endsWith('>') ? '==>' : '===';
  }
  if (rawBase.endsWith('o') || rawBase.endsWith('x') || rawBase.startsWith('<')) {
    return rawBase;
  }
  if (rawBase.startsWith('~')) {
    return '~~~';
  }
  return rawBase.endsWith('>') ? '-->' : '---';
}

function formatArrowWithLabel(baseArrow: string, label: string): string {
  const clean = sanitizePipeLabel(label);
  if (!clean) {
    return baseArrow;
  }
  return `${baseArrow}|${clean}|`;
}

/**
 * Splits a single line (already stripped of inline comments) into semicolon-separated segments
 * while tracking exact start offsets within the line. Also detects unclosed double quotes.
 */
function splitStatementsOnLine(
  codePart: string,
  lineNum: number,
): Result<ReadonlyArray<{ readonly text: string; readonly colOffset: number }>, SyntaxErrorInfo> {
  const segments: Array<{ readonly text: string; readonly colOffset: number }> = [];
  let inQuotes = false;
  let bracketDepth = 0;
  let segStart = 0;

  for (let i = 0; i < codePart.length; i += 1) {
    const ch = codePart[i];
    if (ch === '"' && codePart[i - 1] !== '\\') {
      inQuotes = !inQuotes;
      continue;
    }
    if (inQuotes) {
      continue;
    }
    if (ch === '[' || ch === '(' || ch === '{') {
      bracketDepth += 1;
    } else if (ch === ']' || ch === ')' || ch === '}') {
      bracketDepth = Math.max(0, bracketDepth - 1);
    } else if (ch === ';' && bracketDepth === 0) {
      segments.push({ text: codePart.slice(segStart, i), colOffset: segStart });
      segStart = i + 1;
    }
  }

  if (inQuotes) {
    return err({
      message: 'Unclosed double quote in flowchart statement',
      line: lineNum,
    });
  }

  segments.push({ text: codePart.slice(segStart), colOffset: segStart });
  return ok(segments);
}

/**
 * Parses a single node token at `pos` inside `stmt`.
 */
function parseNodeToken(
  stmt: string,
  pos: number,
  stmtAbsOffset: number,
  lineNum: number,
): Result<{ readonly node: NodeOccurrence; readonly nextPos: number }, SyntaxErrorInfo> {
  const rest = stmt.slice(pos);
  const idMatch = /^[A-Za-z0-9_]+(?:[.-][A-Za-z0-9_]+)*/.exec(rest);
  if (!idMatch) {
    return err({
      message: `Expected node identifier near "${rest.slice(0, 20).trim()}"`,
      line: lineNum,
      column: pos + 1,
    });
  }

  const mermaidId = idMatch[0];
  let cursor = pos + mermaidId.length;

  let hasExplicitShape = false;
  let shapeOpen = '';
  let shapeClose = '';
  let label = mermaidId;

  // Check if followed immediately by an opening shape delimiter
  const afterId = stmt.slice(cursor);
  const matchedDelimiter = SHAPE_DELIMITERS.find((d) => afterId.startsWith(d.open));

  if (matchedDelimiter) {
    hasExplicitShape = true;
    shapeOpen = matchedDelimiter.open;
    shapeClose = matchedDelimiter.close;
    const contentStart = cursor + shapeOpen.length;

    let inQuotes = false;
    let closePos = -1;
    for (let i = contentStart; i < stmt.length; i += 1) {
      const ch = stmt[i];
      if (ch === '"' && stmt[i - 1] !== '\\') {
        inQuotes = !inQuotes;
        continue;
      }
      if (!inQuotes && stmt.startsWith(shapeClose, i)) {
        closePos = i;
        break;
      }
    }

    if (closePos === -1) {
      return err({
        message: `Unclosed node shape bracket "${shapeOpen}" for node "${mermaidId}"`,
        line: lineNum,
        column: cursor + 1,
      });
    }

    const rawLabelContent = stmt.slice(contentStart, closePos);
    // Reject unbalanced raw brackets inside unquoted label (e.g. `A([Bad]`)
    if (!rawLabelContent.trim().startsWith('"')) {
      for (const ch of rawLabelContent) {
        if (ch === '[' || ch === ']' || ch === '(' || ch === ')' || ch === '{' || ch === '}') {
          return err({
            message: `Mismatched or unquoted bracket "${ch}" inside node "${mermaidId}"`,
            line: lineNum,
            column: contentStart + 1,
          });
        }
      }
    }

    label = unquoteLabel(rawLabelContent);
    cursor = closePos + shapeClose.length;
  } else if (
    afterId.startsWith(']') ||
    afterId.startsWith(')') ||
    afterId.startsWith('}')
  ) {
    return err({
      message: `Unexpected closing bracket "${afterId[0] ?? ''}" after node "${mermaidId}"`,
      line: lineNum,
      column: cursor + 1,
    });
  }

  // Optional `:::className` modifier
  const classMatch = /^:::[A-Za-z0-9_-]+/.exec(stmt.slice(cursor));
  if (classMatch) {
    cursor += classMatch[0].length;
  }

  const node: NodeOccurrence = {
    mermaidId,
    label,
    hasExplicitShape,
    shapeOpen,
    shapeClose,
    line: lineNum,
    absStart: stmtAbsOffset + pos,
    absEnd: stmtAbsOffset + cursor,
    rawText: stmt.slice(pos, cursor),
  };

  return ok({ node, nextPos: cursor });
}

/**
 * Parses an `&`-separated node group (e.g. `A` or `A & B[Beta]`).
 */
function parseNodeGroup(
  stmt: string,
  startPos: number,
  stmtAbsOffset: number,
  lineNum: number,
): Result<{ readonly nodes: readonly NodeOccurrence[]; readonly nextPos: number }, SyntaxErrorInfo> {
  const nodes: NodeOccurrence[] = [];
  let cursor = startPos;

  while (cursor < stmt.length && /\s/.test(stmt[cursor] ?? '')) {
    cursor += 1;
  }

  const first = parseNodeToken(stmt, cursor, stmtAbsOffset, lineNum);
  if (!first.ok) {
    return first;
  }
  nodes.push(first.value.node);
  cursor = first.value.nextPos;

  while (cursor < stmt.length) {
    let lookahead = cursor;
    while (lookahead < stmt.length && /\s/.test(stmt[lookahead] ?? '')) {
      lookahead += 1;
    }
    if (stmt[lookahead] !== '&') {
      break;
    }
    lookahead += 1;
    while (lookahead < stmt.length && /\s/.test(stmt[lookahead] ?? '')) {
      lookahead += 1;
    }
    if (lookahead >= stmt.length) {
      return err({
        message: 'Dangling "&" operator missing node identifier',
        line: lineNum,
        column: lookahead,
      });
    }
    const nextNode = parseNodeToken(stmt, lookahead, stmtAbsOffset, lineNum);
    if (!nextNode.ok) {
      return nextNode;
    }
    nodes.push(nextNode.value.node);
    cursor = nextNode.value.nextPos;
  }

  return ok({ nodes, nextPos: cursor });
}

/**
 * Parses a flowchart arrow operator (plain, pipe-labeled, or inline-text) at `pos`.
 */
function parseArrowToken(
  stmt: string,
  startPos: number,
  stmtAbsOffset: number,
  lineNum: number,
): Result<
  {
    readonly baseArrow: string;
    readonly label: string;
    readonly absStart: number;
    readonly absEnd: number;
    readonly rawArrow: string;
    readonly nextPos: number;
  },
  SyntaxErrorInfo
> {
  let pos = startPos;
  while (pos < stmt.length && /\s/.test(stmt[pos] ?? '')) {
    pos += 1;
  }

  const rest = stmt.slice(pos);

  // 1. Check plain arrows (longest match first)
  const matchedPlain = PLAIN_ARROWS.find((arrow) => rest.startsWith(arrow));
  if (matchedPlain) {
    let cursor = pos + matchedPlain.length;
    let label = '';

    // Optional `|label|` immediately or after spaces
    let pipeStart = cursor;
    while (pipeStart < stmt.length && /\s/.test(stmt[pipeStart] ?? '')) {
      pipeStart += 1;
    }
    if (stmt[pipeStart] === '|') {
      const closePipe = stmt.indexOf('|', pipeStart + 1);
      if (closePipe === -1) {
        return err({
          message: 'Unclosed edge label pipe "|"',
          line: lineNum,
          column: pipeStart + 1,
        });
      }
      label = unquoteLabel(stmt.slice(pipeStart + 1, closePipe));
      cursor = closePipe + 1;
    }

    return ok({
      baseArrow: deriveBaseArrow(matchedPlain),
      label,
      absStart: stmtAbsOffset + pos,
      absEnd: stmtAbsOffset + cursor,
      rawArrow: stmt.slice(pos, cursor),
      nextPos: cursor,
    });
  }

  // 2. Variable-length plain arrows (e.g. `----->`, `-...->`, `=====>`)
  const varPlainMatch = /^(<--+>|<-+\.+->|<==+>|o--+o|x--+x|-\.+->|-\.+-|==+>|===+|--+>|---+|--[ox]|~~~+)/.exec(
    rest,
  );
  if (varPlainMatch) {
    const rawOp = varPlainMatch[0];
    let cursor = pos + rawOp.length;
    let label = '';

    let pipeStart = cursor;
    while (pipeStart < stmt.length && /\s/.test(stmt[pipeStart] ?? '')) {
      pipeStart += 1;
    }
    if (stmt[pipeStart] === '|') {
      const closePipe = stmt.indexOf('|', pipeStart + 1);
      if (closePipe === -1) {
        return err({
          message: 'Unclosed edge label pipe "|"',
          line: lineNum,
          column: pipeStart + 1,
        });
      }
      label = unquoteLabel(stmt.slice(pipeStart + 1, closePipe));
      cursor = closePipe + 1;
    }

    return ok({
      baseArrow: deriveBaseArrow(rawOp),
      label,
      absStart: stmtAbsOffset + pos,
      absEnd: stmtAbsOffset + cursor,
      rawArrow: stmt.slice(pos, cursor),
      nextPos: cursor,
    });
  }

  // 3. Inline-labeled arrows:
  //    `-- text -->` | `-- text ---` | `-- text --o` | `-- text --x`
  //    `-. text .->` | `-. text .-`
  //    `== text ==>` | `== text ===`
  if (rest.startsWith('--')) {
    const closeMatch = /(--+>|---+|--[ox])/.exec(rest.slice(2));
    if (!closeMatch || closeMatch.index === undefined) {
      return err({
        message: 'Unclosed or dangling "--" edge operator',
        line: lineNum,
        column: pos + 1,
      });
    }
    const rawText = rest.slice(2, 2 + closeMatch.index).trim();
    if (!rawText) {
      return err({
        message: 'Malformed "--" edge operator',
        line: lineNum,
        column: pos + 1,
      });
    }
    const endRel = 2 + closeMatch.index + closeMatch[0].length;
    return ok({
      baseArrow: deriveBaseArrow(closeMatch[0]),
      label: unquoteLabel(rawText),
      absStart: stmtAbsOffset + pos,
      absEnd: stmtAbsOffset + pos + endRel,
      rawArrow: rest.slice(0, endRel),
      nextPos: pos + endRel,
    });
  }

  if (rest.startsWith('-.')) {
    const closeMatch = /(\.+->|\.-)/.exec(rest.slice(2));
    if (!closeMatch || closeMatch.index === undefined) {
      return err({
        message: 'Unclosed or dangling "-." dotted edge operator',
        line: lineNum,
        column: pos + 1,
      });
    }
    const rawText = rest.slice(2, 2 + closeMatch.index).trim();
    if (!rawText) {
      return err({
        message: 'Malformed "-." edge operator',
        line: lineNum,
        column: pos + 1,
      });
    }
    const endRel = 2 + closeMatch.index + closeMatch[0].length;
    return ok({
      baseArrow: closeMatch[0].endsWith('>') ? '-.->' : '-.-',
      label: unquoteLabel(rawText),
      absStart: stmtAbsOffset + pos,
      absEnd: stmtAbsOffset + pos + endRel,
      rawArrow: rest.slice(0, endRel),
      nextPos: pos + endRel,
    });
  }

  if (rest.startsWith('==')) {
    const closeMatch = /(==+>|===+)/.exec(rest.slice(2));
    if (!closeMatch || closeMatch.index === undefined) {
      return err({
        message: 'Unclosed or dangling "==" thick edge operator',
        line: lineNum,
        column: pos + 1,
      });
    }
    const rawText = rest.slice(2, 2 + closeMatch.index).trim();
    if (!rawText) {
      return err({
        message: 'Malformed "==" edge operator',
        line: lineNum,
        column: pos + 1,
      });
    }
    const endRel = 2 + closeMatch.index + closeMatch[0].length;
    return ok({
      baseArrow: closeMatch[0].endsWith('>') ? '==>' : '===',
      label: unquoteLabel(rawText),
      absStart: stmtAbsOffset + pos,
      absEnd: stmtAbsOffset + pos + endRel,
      rawArrow: rest.slice(0, endRel),
      nextPos: pos + endRel,
    });
  }

  return err({
    message: `Invalid flowchart arrow or unexpected token near "${rest.slice(0, 20).trim()}"`,
    line: lineNum,
    column: pos + 1,
  });
}

function parseSubgraphHeader(
  afterKeyword: string,
  lineNum: number,
  lineIndex: number,
): Result<SubgraphOccurrence, SyntaxErrorInfo> {
  const trimmed = afterKeyword.trim();
  if (!trimmed) {
    return err({
      message: 'Subgraph declaration requires an identifier or title',
      line: lineNum,
    });
  }

  // Form 1: `subgraph id [Label]` or `subgraph id["Label"]`
  const bracketForm = /^([A-Za-z0-9_.-]+)\s*\[(.+)\]$/.exec(trimmed);
  if (bracketForm) {
    const id = bracketForm[1] ?? '';
    const label = unquoteLabel(bracketForm[2] ?? '');
    return ok({
      zdId: `flowchart:subgraph:${id}`,
      mermaidId: id,
      label: label || id,
      line: lineNum,
      lineIndex,
    });
  }

  if (trimmed.includes('[') || trimmed.includes(']')) {
    return err({
      message: 'Unmatched bracket in subgraph declaration',
      line: lineNum,
    });
  }

  // Form 2: `subgraph "Title"`
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    const title = unquoteLabel(trimmed);
    const id = title.replace(/[^A-Za-z0-9_.-]+/g, '_').replace(/^_+|_+$/g, '') || 'subgraph';
    return ok({
      zdId: `flowchart:subgraph:${id}`,
      mermaidId: id,
      label: title,
      line: lineNum,
      lineIndex,
    });
  }

  // Form 3: `subgraph SimpleId`
  if (/^[A-Za-z0-9_.-]+$/.test(trimmed)) {
    return ok({
      zdId: `flowchart:subgraph:${trimmed}`,
      mermaidId: trimmed,
      label: trimmed,
      line: lineNum,
      lineIndex,
    });
  }

  // Form 4: multi-word unquoted title `subgraph My Auth Flow`
  const id = trimmed.replace(/[^A-Za-z0-9_.-]+/g, '_').replace(/^_+|_+$/g, '') || 'subgraph';
  return ok({
    zdId: `flowchart:subgraph:${id}`,
    mermaidId: id,
    label: trimmed,
    line: lineNum,
    lineIndex,
  });
}

function parseFlowchartInternal(mermaidSource: string): Result<InternalParseSuccess, SyntaxErrorInfo> {
  if (!mermaidSource || mermaidSource.trim() === '') {
    return err({ message: 'Flowchart source cannot be empty', line: 1 });
  }

  const lines = mermaidSource.split(/\r?\n/);
  // Compute absolute start offset of each line in `mermaidSource`
  const lineOffsets: number[] = [];
  let runningOffset = 0;
  for (let i = 0; i < lines.length; i += 1) {
    lineOffsets.push(runningOffset);
    const lineLen = (lines[i] ?? '').length;
    const hasCrlf = mermaidSource[runningOffset + lineLen] === '\r';
    runningOffset += lineLen + (hasCrlf ? 2 : 1);
  }

  const headerLookup = findHeaderLineIndex(lines);
  if ('error' in headerLookup) {
    return err({ message: headerLookup.error, line: headerLookup.line });
  }
  if (headerLookup.index < 0) {
    return err({ message: 'Flowchart source contains no diagram header', line: 1 });
  }

  const headerLineIdx = headerLookup.index;
  const headerLineNum = headerLineIdx + 1;
  const headerCode = stripInlineComment(lines[headerLineIdx] ?? '');
  const headerSegmentsResult = splitStatementsOnLine(headerCode, headerLineNum);
  if (!headerSegmentsResult.ok) {
    return headerSegmentsResult;
  }

  const firstHeaderSeg = (headerSegmentsResult.value[0]?.text ?? '').trim();
  if (!FLOWCHART_HEADER_STRICT_REGEX.test(firstHeaderSeg)) {
    return err({
      message: `Invalid flowchart header "${firstHeaderSeg}". Expected "flowchart" or "graph" with optional TD|TB|BT|RL|LR`,
      line: headerLineNum,
    });
  }

  const nodeMap = new Map<
    string,
    {
      mermaidId: string;
      label: string;
      hasExplicitLabel: boolean;
      line: number;
    }
  >();
  const nodeOccurrences: NodeOccurrence[] = [];
  const edgeOccurrences: EdgeOccurrence[] = [];
  const subgraphOccurrences: SubgraphOccurrence[] = [];
  const statements: StatementChainRecord[] = [];
  const pairCounts = new Map<string, number>();
  const subgraphStack: Array<{ readonly id: string; readonly line: number }> = [];

  let inMultilineDirective = false;
  let directiveStartLine = 1;

  const processSegment = (
    rawSeg: string,
    segAbsOffset: number,
    lineNum: number,
    lineIndex: number,
  ): SyntaxErrorInfo | null => {
    const trimmed = rawSeg.trim();
    if (trimmed === '') {
      return null;
    }

    const leadingWs = rawSeg.length - rawSeg.trimStart().length;
    const trailingWs = rawSeg.length - rawSeg.trimEnd().length;
    const stmtAbsStart = segAbsOffset + leadingWs;
    const stmtAbsEnd = segAbsOffset + rawSeg.length - trailingWs;

    // `end` closing a subgraph
    if (/^end$/i.test(trimmed) && trimmed === 'end') {
      if (subgraphStack.length === 0) {
        return { message: 'Unexpected "end" without an open subgraph', line: lineNum };
      }
      subgraphStack.pop();
      return null;
    }

    // `subgraph ...`
    const subgraphMatch = /^subgraph(?:\s+(.*))?$/.exec(trimmed);
    if (subgraphMatch && (trimmed === 'subgraph' || /^subgraph\s/.test(trimmed))) {
      const subRes = parseSubgraphHeader(subgraphMatch[1] ?? '', lineNum, lineIndex);
      if (!subRes.ok) {
        return subRes.error;
      }
      subgraphOccurrences.push(subRes.value);
      subgraphStack.push({ id: subRes.value.mermaidId, line: lineNum });
      return null;
    }

    // Layout / styling directives valid inside flowchart body
    if (/^direction(?:\s+|$)/i.test(trimmed)) {
      if (!/^direction\s+(?:TD|TB|BT|RL|LR)$/i.test(trimmed)) {
        return {
          message: `Invalid direction statement "${trimmed}". Expected TB, TD, BT, RL, or LR`,
          line: lineNum,
        };
      }
      return null;
    }

    if (/^(?:classDef|class|style|linkStyle|click)\s+.+$/.test(trimmed)) {
      return null;
    }
    if (/^(?:classDef|class|style|linkStyle|click)$/.test(trimmed)) {
      return {
        message: `Incomplete "${trimmed}" directive`,
        line: lineNum,
      };
    }

    // Reject dangling leading edge operators (`--> B`)
    if (/^(?:<|--|-\.|==|~~|->|=>)/.test(trimmed)) {
      return {
        message: 'Expected source node before edge operator',
        line: lineNum,
      };
    }

    // Parse node / edge chain
    const firstGroupRes = parseNodeGroup(trimmed, 0, stmtAbsStart, lineNum);
    if (!firstGroupRes.ok) {
      return firstGroupRes.error;
    }

    const groups: Array<readonly NodeOccurrence[]> = [firstGroupRes.value.nodes];
    const arrows: Array<{
      readonly baseArrow: string;
      readonly label: string;
      readonly absStart: number;
      readonly absEnd: number;
      readonly rawArrow: string;
      readonly edges: readonly EdgeOccurrence[];
    }> = [];

    let cursor = firstGroupRes.value.nextPos;
    while (cursor < trimmed.length) {
      let ws = cursor;
      while (ws < trimmed.length && /\s/.test(trimmed[ws] ?? '')) {
        ws += 1;
      }
      if (ws >= trimmed.length) {
        break;
      }

      const arrowRes = parseArrowToken(trimmed, ws, stmtAbsStart, lineNum);
      if (!arrowRes.ok) {
        return arrowRes.error;
      }

      let afterArrow = arrowRes.value.nextPos;
      while (afterArrow < trimmed.length && /\s/.test(trimmed[afterArrow] ?? '')) {
        afterArrow += 1;
      }
      if (afterArrow >= trimmed.length) {
        return {
          message: `Dangling edge operator "${arrowRes.value.rawArrow}" missing target node`,
          line: lineNum,
        };
      }

      const nextGroupRes = parseNodeGroup(trimmed, afterArrow, stmtAbsStart, lineNum);
      if (!nextGroupRes.ok) {
        return nextGroupRes.error;
      }

      const prevGroup = groups[groups.length - 1] ?? [];
      const currGroup = nextGroupRes.value.nodes;
      const stepEdges: EdgeOccurrence[] = [];

      for (const srcNode of prevGroup) {
        for (const dstNode of currGroup) {
          const pairKey = `${srcNode.mermaidId}->${dstNode.mermaidId}`;
          const pairIdx = pairCounts.get(pairKey) ?? 0;
          pairCounts.set(pairKey, pairIdx + 1);

          const edgeOcc: EdgeOccurrence = {
            zdId: `flowchart:edge:${srcNode.mermaidId}->${dstNode.mermaidId}:${pairIdx}`,
            fromId: srcNode.mermaidId,
            toId: dstNode.mermaidId,
            pairOccurrenceIndex: pairIdx,
            label: arrowRes.value.label,
            baseArrow: arrowRes.value.baseArrow,
            line: lineNum,
            arrowAbsStart: arrowRes.value.absStart,
            arrowAbsEnd: arrowRes.value.absEnd,
          };
          edgeOccurrences.push(edgeOcc);
          stepEdges.push(edgeOcc);
        }
      }

      arrows.push({
        baseArrow: arrowRes.value.baseArrow,
        label: arrowRes.value.label,
        absStart: arrowRes.value.absStart,
        absEnd: arrowRes.value.absEnd,
        rawArrow: arrowRes.value.rawArrow,
        edges: stepEdges,
      });
      groups.push(currGroup);
      cursor = nextGroupRes.value.nextPos;
    }

    // Register node occurrences
    for (const grp of groups) {
      for (const occ of grp) {
        nodeOccurrences.push(occ);
        const existing = nodeMap.get(occ.mermaidId);
        if (!existing) {
          nodeMap.set(occ.mermaidId, {
            mermaidId: occ.mermaidId,
            label: occ.label,
            hasExplicitLabel: occ.hasExplicitShape,
            line: occ.line,
          });
        } else if (occ.hasExplicitShape && (!existing.hasExplicitLabel || occ.label !== occ.mermaidId)) {
          nodeMap.set(occ.mermaidId, {
            ...existing,
            label: occ.label,
            hasExplicitLabel: true,
          });
        }
      }
    }

    statements.push({
      line: lineNum,
      lineIndex,
      absStart: stmtAbsStart,
      absEnd: stmtAbsEnd,
      groups,
      arrows,
    });

    return null;
  };

  // Process any trailing semicolon statements on the header line itself
  const headerBaseOffset = lineOffsets[headerLineIdx] ?? 0;
  for (let s = 1; s < headerSegmentsResult.value.length; s += 1) {
    const seg = headerSegmentsResult.value[s];
    if (seg) {
      const segErr = processSegment(
        seg.text,
        headerBaseOffset + seg.colOffset,
        headerLineNum,
        headerLineIdx,
      );
      if (segErr) {
        return err(segErr);
      }
    }
  }

  // Process subsequent lines
  for (let i = headerLineIdx + 1; i < lines.length; i += 1) {
    const rawLine = lines[i] ?? '';
    const lineNum = i + 1;
    const trimmedLine = rawLine.trim();

    if (inMultilineDirective) {
      if (trimmedLine.includes('}%%')) {
        inMultilineDirective = false;
      }
      continue;
    }

    if (trimmedLine === '' || (trimmedLine.startsWith('%%') && !trimmedLine.startsWith('%%{'))) {
      continue;
    }

    if (trimmedLine.startsWith('%%{') && !trimmedLine.includes('}%%')) {
      inMultilineDirective = true;
      directiveStartLine = lineNum;
      continue;
    }

    const codePart = stripInlineComment(rawLine);
    if (codePart.trim() === '') {
      continue;
    }

    const segsResult = splitStatementsOnLine(codePart, lineNum);
    if (!segsResult.ok) {
      return segsResult;
    }

    const baseOffset = lineOffsets[i] ?? 0;
    for (const seg of segsResult.value) {
      const segErr = processSegment(seg.text, baseOffset + seg.colOffset, lineNum, i);
      if (segErr) {
        return err(segErr);
      }
    }
  }

  if (inMultilineDirective) {
    return err({
      message: 'Unclosed Mermaid directive ("%%{ ... }%%")',
      line: directiveStartLine,
    });
  }

  if (subgraphStack.length > 0) {
    const unclosed = subgraphStack[subgraphStack.length - 1];
    return err({
      message: `Unclosed subgraph "${unclosed?.id ?? ''}" (missing "end")`,
      line: unclosed?.line ?? headerLineNum,
    });
  }

  if (nodeMap.size === 0 && subgraphOccurrences.length === 0) {
    return err({
      message: 'Flowchart contains no nodes or statements',
      line: headerLineNum,
    });
  }

  const elements: DiagramElement[] = [];

  for (const node of nodeMap.values()) {
    elements.push({
      zdId: `flowchart:node:${node.mermaidId}`,
      kind: 'node',
      mermaidId: node.mermaidId,
      label: node.label,
      line: node.line,
    });
  }

  for (const edge of edgeOccurrences) {
    elements.push({
      zdId: edge.zdId,
      kind: 'edge',
      label: edge.label,
      fromZdId: `flowchart:node:${edge.fromId}`,
      toZdId: `flowchart:node:${edge.toId}`,
      line: edge.line,
    });
  }

  for (const sub of subgraphOccurrences) {
    elements.push({
      zdId: sub.zdId,
      kind: 'subgraph',
      mermaidId: sub.mermaidId,
      label: sub.label,
      line: sub.line,
    });
  }

  const metadata = extractMetadata(mermaidSource);
  const cleanSource = stripMetadataComments(mermaidSource);

  return ok({
    parsed: {
      diagramType: 'flowchart',
      elements,
      metadata,
      cleanSource,
      rawSource: mermaidSource,
    },
    nodeOccurrences,
    edgeOccurrences,
    subgraphOccurrences,
    statements,
  });
}

function generateUniqueNodeId(
  label: string,
  existingElements: readonly DiagramElement[],
): string {
  const usedIds = new Set<string>();
  for (const el of existingElements) {
    if (el.mermaidId) {
      usedIds.add(el.mermaidId);
    }
  }

  const words = label
    .replace(/[^A-Za-z0-9\s]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  let base = words
    .map((w) => (w[0] ? w[0].toUpperCase() + w.slice(1) : ''))
    .join('');

  if (!base || !/^[A-Za-z]/.test(base) || RESERVED_KEYWORDS.has(base)) {
    base = 'Node';
  }
  if (base.length > 24) {
    base = base.slice(0, 24);
  }

  if (base !== 'Node' && !usedIds.has(base)) {
    return base;
  }

  let counter = base === 'Node' ? 1 : 2;
  while (usedIds.has(`${base}${counter}`) || RESERVED_KEYWORDS.has(`${base}${counter}`)) {
    counter += 1;
  }
  return `${base}${counter}`;
}

function detectBodyIndent(lines: readonly string[], headerLineIdx: number): string {
  for (let i = headerLineIdx + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    if (line.trim() !== '' && !line.trim().startsWith('%%')) {
      const match = /^(\s+)/.exec(line);
      return match?.[1] ?? '  ';
    }
  }
  return '  ';
}

function findInsertionLineIndexBeforeTrailingMeta(lines: readonly string[]): number {
  let idx = lines.length;
  while (idx > 0) {
    const trimmed = (lines[idx - 1] ?? '').trim();
    if (trimmed === '' || /^%%\s*@zd-meta/i.test(trimmed)) {
      idx -= 1;
    } else {
      break;
    }
  }
  return idx;
}

/**
 * Flowchart & Graph Mermaid adapter (`M1.3`, `R-01`).
 */
export class FlowchartAdapter implements DiagramAdapter {
  public readonly type = 'flowchart' as const;
  public readonly displayName = 'Flowchart';
  public readonly defaultTemplate = [
    'flowchart TD',
    '  Start([Start]) --> Process[Process Request]',
    '  Process --> Check{Is Valid?}',
    '  Check -->|Yes| Done([Success])',
    '  Check -->|No| Fail[Handle Error]',
  ].join('\n');

  public detect(mermaidSource: string): boolean {
    if (!mermaidSource) {
      return false;
    }
    const lines = mermaidSource.split(/\r?\n/);
    const headerLookup = findHeaderLineIndex(lines);
    if ('error' in headerLookup || headerLookup.index < 0) {
      return false;
    }
    const headerCode = stripInlineComment(lines[headerLookup.index] ?? '');
    const firstSegment = (headerCode.split(';')[0] ?? '').trim();
    return FLOWCHART_HEADER_DETECT_REGEX.test(firstSegment);
  }

  public parse(mermaidSource: string): Result<ParsedDiagram, SyntaxErrorInfo> {
    const result = parseFlowchartInternal(mermaidSource);
    if (!result.ok) {
      return result;
    }
    return ok(result.value.parsed);
  }

  public annotateSvg(
    svgRoot: SVGSVGElement,
    parsed: ParsedDiagram,
  ): ReadonlyMap<string, SVGElement> {
    const annotated = new Map<string, SVGElement>();

    const parsedNodes = parsed.elements.filter((el) => el.kind === 'node');
    const parsedEdges = parsed.elements.filter((el) => el.kind === 'edge');
    const parsedSubgraphs = parsed.elements.filter((el) => el.kind === 'subgraph');

    // 1. Deterministically match rendered SVG nodes (`g.node`)
    const svgNodes = Array.from(svgRoot.querySelectorAll<SVGElement>('g.node, .nodes > g'));
    const uniqueSvgNodes: SVGElement[] = [];
    const seenNodeEls = new Set<SVGElement>();
    for (const el of svgNodes) {
      if (!seenNodeEls.has(el) && !el.classList.contains('cluster')) {
        seenNodeEls.add(el);
        uniqueSvgNodes.push(el);
      }
    }

    const matchedSvgNodes = new Set<SVGElement>();
    const unmatchedParsedNodes: DiagramElement[] = [];

    // Sort candidate checks by longest mermaidId first to avoid prefix ambiguity (e.g. `Auth_DB` vs `Auth`)
    const nodesByLength = [...parsedNodes].sort(
      (a, b) => (b.mermaidId?.length ?? 0) - (a.mermaidId?.length ?? 0),
    );
    const nodeMatchByZdId = new Map<string, SVGElement>();

    for (const node of nodesByLength) {
      const mid = node.mermaidId;
      if (!mid) {
        continue;
      }
      const idPattern = new RegExp(
        `^(?:flowchart-|node-|state-)?${escapeRegex(mid)}(?:-\\d+)?$`,
      );
      const prefixedIdPattern = new RegExp(
        `^[A-Za-z0-9_-]+?_flowchart-${escapeRegex(mid)}(?:-\\d+)?$`,
      );

      const found = uniqueSvgNodes.find((svgEl) => {
        if (matchedSvgNodes.has(svgEl)) {
          return false;
        }
        const dataId = svgEl.getAttribute('data-id');
        if (dataId === mid) {
          return true;
        }
        const domId = svgEl.getAttribute('id') ?? '';
        return domId === mid || idPattern.test(domId) || prefixedIdPattern.test(domId);
      });

      if (found) {
        matchedSvgNodes.add(found);
        nodeMatchByZdId.set(node.zdId, found);
      }
    }

    for (const node of parsedNodes) {
      const matched = nodeMatchByZdId.get(node.zdId);
      if (matched) {
        matched.setAttribute(DATA_ZD_ID_ATTR, node.zdId);
        matched.setAttribute(DATA_ZD_KIND_ATTR, node.kind);
        annotated.set(node.zdId, matched);
      } else {
        unmatchedParsedNodes.push(node);
      }
    }

    // Fallback for SVG nodes lacking Mermaid IDs: match by label text, then DOM order
    for (const node of unmatchedParsedNodes) {
      const byText = uniqueSvgNodes.find((svgEl) => {
        if (matchedSvgNodes.has(svgEl)) {
          return false;
        }
        const text = (svgEl.textContent ?? '').trim();
        return text !== '' && (text === node.label || text === node.mermaidId);
      });
      const fallback =
        byText ?? uniqueSvgNodes.find((svgEl) => !matchedSvgNodes.has(svgEl));
      if (fallback) {
        matchedSvgNodes.add(fallback);
        fallback.setAttribute(DATA_ZD_ID_ATTR, node.zdId);
        fallback.setAttribute(DATA_ZD_KIND_ATTR, node.kind);
        annotated.set(node.zdId, fallback);
      }
    }

    // 2. Deterministically match rendered SVG edges (`g.edgePath` or `path.flowchart-link`)
    const edgePathGroups = Array.from(svgRoot.querySelectorAll<SVGElement>('g.edgePath'));
    const rawLinkPaths = Array.from(
      svgRoot.querySelectorAll<SVGElement>(
        'path.flowchart-link, path[data-edge="true"], g.edgePaths > path',
      ),
    );
    const svgEdges: SVGElement[] = [...edgePathGroups];
    for (const linkEl of rawLinkPaths) {
      const wrappingGroup = linkEl.closest('g.edgePath');
      if (!wrappingGroup && !svgEdges.includes(linkEl)) {
        svgEdges.push(linkEl);
      }
    }

    const matchedSvgEdges = new Set<SVGElement>();

    // Parse endpoint metadata for each parsed edge
    const parsedEdgeMeta = parsedEdges.map((edge) => {
      const fromId = (edge.fromZdId ?? '').replace(/^flowchart:node:/, '');
      const toId = (edge.toZdId ?? '').replace(/^flowchart:node:/, '');
      const occStr = edge.zdId.slice(edge.zdId.lastIndexOf(':') + 1);
      const occ = Number.parseInt(occStr, 10) || 0;
      return { edge, fromId, toId, occ };
    });

    // Pass 2a: Match by Mermaid edge ID pattern (`L_A_B_0`, `L-A-B-0`, `prefix_L_A_B_0-123`)
    for (const item of parsedEdgeMeta) {
      const edgeIdRegex = new RegExp(
        `^(?:[A-Za-z0-9-]+?[-_])?L[-_]${escapeRegex(item.fromId)}[-_]${escapeRegex(item.toId)}[-_]${item.occ}(?:[-_]\\d+)?$`,
      );

      const found = svgEdges.find((svgEl) => {
        if (matchedSvgEdges.has(svgEl)) {
          return false;
        }
        const dataId = svgEl.getAttribute('data-id') ?? '';
        const domId = svgEl.getAttribute('id') ?? '';
        return edgeIdRegex.test(dataId) || edgeIdRegex.test(domId);
      });

      if (found) {
        matchedSvgEdges.add(found);
        found.setAttribute(DATA_ZD_ID_ATTR, item.edge.zdId);
        found.setAttribute(DATA_ZD_KIND_ATTR, item.edge.kind);
        annotated.set(item.edge.zdId, found);
      }
    }

    // Pass 2b: Match by `LS-<fromId>` and `LE-<toId>` CSS classes on `.edgePath`
    for (const item of parsedEdgeMeta) {
      if (annotated.has(item.edge.zdId)) {
        continue;
      }
      const lsClass = `LS-${item.fromId}`;
      const leClass = `LE-${item.toId}`;
      const found = svgEdges.find(
        (svgEl) =>
          !matchedSvgEdges.has(svgEl) &&
          svgEl.classList.contains(lsClass) &&
          svgEl.classList.contains(leClass),
      );
      if (found) {
        matchedSvgEdges.add(found);
        found.setAttribute(DATA_ZD_ID_ATTR, item.edge.zdId);
        found.setAttribute(DATA_ZD_KIND_ATTR, item.edge.kind);
        annotated.set(item.edge.zdId, found);
      }
    }

    // Pass 2c: DOM declaration order fallback for remaining edges
    for (const item of parsedEdgeMeta) {
      if (annotated.has(item.edge.zdId)) {
        continue;
      }
      const nextUnmatched = svgEdges.find((svgEl) => !matchedSvgEdges.has(svgEl));
      if (nextUnmatched) {
        matchedSvgEdges.add(nextUnmatched);
        nextUnmatched.setAttribute(DATA_ZD_ID_ATTR, item.edge.zdId);
        nextUnmatched.setAttribute(DATA_ZD_KIND_ATTR, item.edge.kind);
        annotated.set(item.edge.zdId, nextUnmatched);
      }
    }

    // 3. Deterministically match rendered SVG subgraph clusters (`g.cluster`)
    const svgClusters = Array.from(svgRoot.querySelectorAll<SVGElement>('g.cluster'));
    const matchedClusters = new Set<SVGElement>();

    const subgraphsByLength = [...parsedSubgraphs].sort(
      (a, b) => (b.mermaidId?.length ?? 0) - (a.mermaidId?.length ?? 0),
    );
    const subgraphMatchByZdId = new Map<string, SVGElement>();

    for (const sub of subgraphsByLength) {
      const mid = sub.mermaidId;
      if (!mid) {
        continue;
      }
      const clusterIdRegex = new RegExp(
        `^(?:[A-Za-z0-9_-]+?-)?${escapeRegex(mid)}(?:-\\d+)?$`,
      );
      const found = svgClusters.find((svgEl) => {
        if (matchedClusters.has(svgEl)) {
          return false;
        }
        const dataId = svgEl.getAttribute('data-id') ?? '';
        const domId = svgEl.getAttribute('id') ?? '';
        return dataId === mid || domId === mid || clusterIdRegex.test(domId);
      });
      if (found) {
        matchedClusters.add(found);
        subgraphMatchByZdId.set(sub.zdId, found);
      }
    }

    for (const sub of parsedSubgraphs) {
      const matched = subgraphMatchByZdId.get(sub.zdId);
      if (matched) {
        matched.setAttribute(DATA_ZD_ID_ATTR, sub.zdId);
        matched.setAttribute(DATA_ZD_KIND_ATTR, sub.kind);
        annotated.set(sub.zdId, matched);
        continue;
      }

      const byLabel = svgClusters.find((svgEl) => {
        if (matchedClusters.has(svgEl)) {
          return false;
        }
        const labelEl = svgEl.querySelector('.cluster-label, text');
        const txt = (labelEl?.textContent ?? svgEl.textContent ?? '').trim();
        return txt !== '' && (txt === sub.label || txt === sub.mermaidId);
      });
      const fallback = byLabel ?? svgClusters.find((svgEl) => !matchedClusters.has(svgEl));
      if (fallback) {
        matchedClusters.add(fallback);
        fallback.setAttribute(DATA_ZD_ID_ATTR, sub.zdId);
        fallback.setAttribute(DATA_ZD_KIND_ATTR, sub.kind);
        annotated.set(sub.zdId, fallback);
      }
    }

    return annotated;
  }

  public applyMutation(
    mermaidSource: string,
    mutation: CanvasMutation,
  ): Result<string, SyntaxErrorInfo> {
    const internalResult = parseFlowchartInternal(mermaidSource);
    if (!internalResult.ok) {
      return internalResult;
    }

    const {
      parsed,
      nodeOccurrences,
      edgeOccurrences,
      subgraphOccurrences,
      statements,
    } = internalResult.value;
    const lineEnding = mermaidSource.includes('\r\n') ? '\r\n' : '\n';

    if (mutation.type === 'add-connected-node') {
      const fromEl = parsed.elements.find(
        (el) => el.zdId === mutation.fromZdId && el.kind === 'node',
      );
      if (!fromEl || !fromEl.mermaidId) {
        return err({
          message: `Source node "${mutation.fromZdId}" not found in flowchart`,
        });
      }

      let targetExpr: string;
      if (mutation.targetZdId) {
        const existingTarget = parsed.elements.find(
          (el) => el.zdId === mutation.targetZdId && el.kind === 'node',
        );
        if (existingTarget && existingTarget.mermaidId) {
          targetExpr = existingTarget.mermaidId;
        } else if (mutation.targetZdId.startsWith('flowchart:node:')) {
          const requestedId = mutation.targetZdId.slice('flowchart:node:'.length).trim();
          if (!requestedId) {
            return err({ message: `Invalid target node ID "${mutation.targetZdId}"` });
          }
          targetExpr = formatNodeWithShape(
            requestedId,
            mutation.label || requestedId,
            mutation.shape ?? 'rect',
          );
        } else {
          return err({
            message: `Target node "${mutation.targetZdId}" not found in flowchart`,
          });
        }
      } else {
        const newId = generateUniqueNodeId(mutation.label, parsed.elements);
        targetExpr = formatNodeWithShape(
          newId,
          mutation.label || newId,
          mutation.shape ?? 'rect',
        );
      }

      const arrow =
        mutation.edgeLabel && mutation.edgeLabel.trim() !== ''
          ? `-->|${sanitizePipeLabel(mutation.edgeLabel)}|`
          : '-->';

      const lines = mermaidSource.split(/\r?\n/);
      const headerLookup = findHeaderLineIndex(lines);
      const headerIdx = 'index' in headerLookup && headerLookup.index >= 0 ? headerLookup.index : 0;
      const indent = detectBodyIndent(lines, headerIdx);
      const insertAt = findInsertionLineIndexBeforeTrailingMeta(lines);

      const newStatementLine = `${indent}${fromEl.mermaidId} ${arrow} ${targetExpr}`;
      const updatedLines = [
        ...lines.slice(0, insertAt),
        newStatementLine,
        ...lines.slice(insertAt),
      ];
      return ok(updatedLines.join(lineEnding));
    }

    if (mutation.type === 'update-label') {
      const target = parsed.elements.find((el) => el.zdId === mutation.zdId);
      if (!target) {
        return err({
          message: `Element "${mutation.zdId}" not found in flowchart`,
        });
      }

      if (target.kind === 'node' && target.mermaidId) {
        const matchingOccs = nodeOccurrences.filter((o) => o.mermaidId === target.mermaidId);
        const shapedOccs = matchingOccs.filter((o) => o.hasExplicitShape);
        const formattedLabel = formatNodeLabelForShape(mutation.label);

        if (shapedOccs.length > 0) {
          // Replace all shaped occurrences from back to front so offsets stay valid
          let updated = mermaidSource;
          const sortedDesc = [...shapedOccs].sort((a, b) => b.absStart - a.absStart);
          for (const occ of sortedDesc) {
            const replacement = `${occ.mermaidId}${occ.shapeOpen}${formattedLabel}${occ.shapeClose}`;
            updated = `${updated.slice(0, occ.absStart)}${replacement}${updated.slice(occ.absEnd)}`;
          }
          return ok(updated);
        }

        const firstOcc = matchingOccs[0];
        if (firstOcc) {
          const replacement = `${firstOcc.mermaidId}[${formattedLabel}]`;
          return ok(
            `${mermaidSource.slice(0, firstOcc.absStart)}${replacement}${mermaidSource.slice(firstOcc.absEnd)}`,
          );
        }
      }

      if (target.kind === 'edge') {
        const edgeOcc = edgeOccurrences.find((e) => e.zdId === target.zdId);
        if (!edgeOcc) {
          return err({ message: `Edge "${mutation.zdId}" not found in flowchart` });
        }
        const replacementArrow = formatArrowWithLabel(edgeOcc.baseArrow, mutation.label);
        return ok(
          `${mermaidSource.slice(0, edgeOcc.arrowAbsStart)}${replacementArrow}${mermaidSource.slice(edgeOcc.arrowAbsEnd)}`,
        );
      }

      if (target.kind === 'subgraph') {
        const subOcc = subgraphOccurrences.find((s) => s.zdId === target.zdId);
        if (!subOcc) {
          return err({ message: `Subgraph "${mutation.zdId}" not found in flowchart` });
        }
        const lines = mermaidSource.split(/\r?\n/);
        const origLine = lines[subOcc.lineIndex] ?? '';
        const indentMatch = /^(\s*)/.exec(origLine);
        const indent = indentMatch?.[1] ?? '  ';
        const formattedTitle = formatNodeLabelForShape(mutation.label);
        lines[subOcc.lineIndex] = `${indent}subgraph ${subOcc.mermaidId} [${formattedTitle}]`;
        return ok(lines.join(lineEnding));
      }

      return err({ message: `Unsupported element kind "${target.kind}" for update-label` });
    }

    if (mutation.type === 'delete-element') {
      const target = parsed.elements.find((el) => el.zdId === mutation.zdId);
      if (!target) {
        return err({
          message: `Element "${mutation.zdId}" not found in flowchart`,
        });
      }

      if (target.kind === 'node' && target.mermaidId) {
        const deletedId = target.mermaidId;

        // Track best shaped declaration for every surviving node so isolated survivors keep their shape/label
        const bestTokenByNodeId = new Map<string, string>();
        for (const occ of nodeOccurrences) {
          if (occ.mermaidId === deletedId) {
            continue;
          }
          if (!bestTokenByNodeId.has(occ.mermaidId) || occ.hasExplicitShape) {
            bestTokenByNodeId.set(occ.mermaidId, occ.rawText);
          }
        }

        // Count how many statements will still contain each surviving node after pruning
        const survivingNodeIdsAfterPrune = new Set<string>();
        const statementReplacements: Array<{
          readonly absStart: number;
          readonly absEnd: number;
          readonly lineIndex: number;
          readonly replacementParts: string[];
        }> = [];

        for (const stmt of statements) {
          const touchesDeleted = stmt.groups.some((grp) =>
            grp.some((n) => n.mermaidId === deletedId),
          );
          if (!touchesDeleted) {
            for (const grp of stmt.groups) {
              for (const n of grp) {
                survivingNodeIdsAfterPrune.add(n.mermaidId);
              }
            }
            continue;
          }

          // Filter out deleted node from each group and break chain segments across empty groups
          const filteredGroups = stmt.groups.map((grp) =>
            grp.filter((n) => n.mermaidId !== deletedId),
          );

          const chainRuns: Array<{
            groups: Array<readonly NodeOccurrence[]>;
            arrows: string[];
          }> = [];
          let currentRun: {
            groups: Array<readonly NodeOccurrence[]>;
            arrows: string[];
          } | null = null;

          for (let g = 0; g < filteredGroups.length; g += 1) {
            const grp = filteredGroups[g] ?? [];
            if (grp.length === 0) {
              currentRun = null;
              continue;
            }
            if (!currentRun) {
              currentRun = { groups: [grp], arrows: [] };
              chainRuns.push(currentRun);
            } else {
              const prevArrow = stmt.arrows[g - 1];
              currentRun.arrows.push(prevArrow?.rawArrow ?? '-->');
              currentRun.groups.push(grp);
            }
          }

          const rebuiltParts: string[] = [];
          for (const run of chainRuns) {
            if (run.groups.length >= 2) {
              // Connected surviving sub-chain (e.g. `A --> C` when `D` was deleted from `A --> C --> D`)
              let expr = (run.groups[0] ?? []).map((n) => n.rawText).join(' & ');
              for (let k = 0; k < run.arrows.length; k += 1) {
                const nextGrp = run.groups[k + 1] ?? [];
                expr += ` ${run.arrows[k] ?? '-->'} ${nextGrp.map((n) => n.rawText).join(' & ')}`;
              }
              rebuiltParts.push(expr);
              for (const grp of run.groups) {
                for (const n of grp) {
                  survivingNodeIdsAfterPrune.add(n.mermaidId);
                }
              }
            }
          }

          statementReplacements.push({
            absStart: stmt.absStart,
            absEnd: stmt.absEnd,
            lineIndex: stmt.lineIndex,
            replacementParts: rebuiltParts,
          });
        }

        // Any surviving node that lost all its edges/statements (e.g. `A[Start]` when `B` is deleted in `A[Start] --> B[End]`)
        // is preserved as a standalone node on its first statement replacement
        const orphanedSurvivors: string[] = [];
        for (const el of parsed.elements) {
          if (
            el.kind === 'node' &&
            el.mermaidId &&
            el.mermaidId !== deletedId &&
            !survivingNodeIdsAfterPrune.has(el.mermaidId)
          ) {
            orphanedSurvivors.push(bestTokenByNodeId.get(el.mermaidId) ?? el.mermaidId);
            survivingNodeIdsAfterPrune.add(el.mermaidId);
          }
        }

        if (orphanedSurvivors.length > 0 && statementReplacements.length > 0) {
          const firstRep = statementReplacements[0];
          if (firstRep) {
            firstRep.replacementParts.unshift(...orphanedSurvivors);
          }
        }

        const editedLinesIdx = new Set<number>();
        let updated = mermaidSource;
        const sortedDesc = [...statementReplacements].sort((a, b) => b.absStart - a.absStart);
        for (const rep of sortedDesc) {
          editedLinesIdx.add(rep.lineIndex);
          const text = rep.replacementParts.join('; ');
          updated = `${updated.slice(0, rep.absStart)}${text}${updated.slice(rep.absEnd)}`;
        }

        // Clean lines that became completely empty (or trailing/leading semicolons) & style/class lines targeting deletedId
        const styleTargetRegex = new RegExp(
          `^\\s*(?:style|click)\\s+${escapeRegex(deletedId)}(?:\\s|$)`,
        );
        const origLines = mermaidSource.split(/\r?\n/);
        const finalLines: string[] = [];
        const splitUpdated = updated.split(/\r?\n/);

        for (let idx = 0; idx < splitUpdated.length; idx += 1) {
          const line = splitUpdated[idx] ?? '';
          if (styleTargetRegex.test(line)) {
            continue;
          }
          if (editedLinesIdx.has(idx) || (origLines[idx] ?? '') !== line) {
            const cleaned = line
              .replace(/^\s*;\s*/, '')
              .replace(/\s*;\s*$/, '')
              .replace(/;\s*;/g, ';');
            if (cleaned.trim() === '') {
              continue;
            }
            // Restore original indentation if leading whitespace was trimmed by semicolon cleanup
            const origIndent = /^(\s*)/.exec(origLines[idx] ?? '')?.[1] ?? '  ';
            finalLines.push(
              /^\s/.test(cleaned) ? cleaned : `${origIndent}${cleaned.trimStart()}`,
            );
          } else {
            finalLines.push(line);
          }
        }

        return ok(finalLines.join(lineEnding));
      }

      if (target.kind === 'edge') {
        const targetStmt = statements.find((stmt) =>
          stmt.arrows.some((a) => a.edges.some((e) => e.zdId === target.zdId)),
        );
        if (!targetStmt) {
          return err({ message: `Edge "${mutation.zdId}" not found in flowchart` });
        }

        // Count node occurrences outside `targetStmt`
        const nodesElsewhere = new Set<string>();
        for (const stmt of statements) {
          if (stmt === targetStmt) {
            continue;
          }
          for (const grp of stmt.groups) {
            for (const n of grp) {
              nodesElsewhere.add(n.mermaidId);
            }
          }
        }

        const arrowIdx = targetStmt.arrows.findIndex((a) =>
          a.edges.some((e) => e.zdId === target.zdId),
        );

        const leftGroups = targetStmt.groups.slice(0, arrowIdx + 1);
        const leftArrows = targetStmt.arrows.slice(0, arrowIdx);
        const rightGroups = targetStmt.groups.slice(arrowIdx + 1);
        const rightArrows = targetStmt.arrows.slice(arrowIdx + 1);

        const rebuiltSegments: string[] = [];
        const nodesKeptInStmt = new Set<string>();

        if (leftGroups.length >= 2) {
          let expr = (leftGroups[0] ?? []).map((n) => n.rawText).join(' & ');
          for (let k = 0; k < leftArrows.length; k += 1) {
            const grp = leftGroups[k + 1] ?? [];
            expr += ` ${leftArrows[k]?.rawArrow ?? '-->'} ${grp.map((n) => n.rawText).join(' & ')}`;
          }
          rebuiltSegments.push(expr);
          for (const grp of leftGroups) {
            for (const n of grp) {
              nodesKeptInStmt.add(n.mermaidId);
            }
          }
        }

        if (rightGroups.length >= 2) {
          let expr = (rightGroups[0] ?? []).map((n) => n.rawText).join(' & ');
          for (let k = 0; k < rightArrows.length; k += 1) {
            const grp = rightGroups[k + 1] ?? [];
            expr += ` ${rightArrows[k]?.rawArrow ?? '-->'} ${grp.map((n) => n.rawText).join(' & ')}`;
          }
          rebuiltSegments.push(expr);
          for (const grp of rightGroups) {
            for (const n of grp) {
              nodesKeptInStmt.add(n.mermaidId);
            }
          }
        }

        // Preserve any endpoint node that would otherwise vanish completely from the diagram
        for (const grp of targetStmt.groups) {
          for (const n of grp) {
            if (!nodesElsewhere.has(n.mermaidId) && !nodesKeptInStmt.has(n.mermaidId)) {
              rebuiltSegments.push(n.rawText);
              nodesKeptInStmt.add(n.mermaidId);
            }
          }
        }

        const origLines = mermaidSource.split(/\r?\n/);
        const origIndent = /^(\s*)/.exec(origLines[targetStmt.lineIndex] ?? '')?.[1] ?? '  ';
        const replacementText =
          rebuiltSegments.length <= 1
            ? (rebuiltSegments[0] ?? '')
            : rebuiltSegments.join(`${lineEnding}${origIndent}`);

        const updated = `${mermaidSource.slice(0, targetStmt.absStart)}${replacementText}${mermaidSource.slice(targetStmt.absEnd)}`;
        const splitLines = updated.split(/\r?\n/);

        if (replacementText === '') {
          const lineAtIdx = (splitLines[targetStmt.lineIndex] ?? '')
            .replace(/^\s*;\s*/, '')
            .replace(/\s*;\s*$/, '');
          if (lineAtIdx.trim() === '') {
            splitLines.splice(targetStmt.lineIndex, 1);
          } else {
            splitLines[targetStmt.lineIndex] = /^\s/.test(lineAtIdx)
              ? lineAtIdx
              : `${origIndent}${lineAtIdx}`;
          }
        }

        return ok(splitLines.join(lineEnding));
      }

      return err({ message: `Unsupported element kind "${target.kind}" for delete-element` });
    }

    return err({ message: 'Unsupported canvas mutation type' });
  }

  public extractMetadata(mermaidSource: string): ZippyMetadata {
    return extractMetadata(mermaidSource);
  }

  public injectMetadata(mermaidSource: string, metadata: ZippyMetadata): string {
    return injectMetadata(mermaidSource, metadata);
  }

  public stripMetadataComments(mermaidSource: string): string {
    return stripMetadataComments(mermaidSource);
  }
}

export const flowchartAdapter = new FlowchartAdapter();
