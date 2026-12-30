/**
 * Bidirectional AST model, parser, and clean Mermaid `erDiagram` serializer
 * for the LiveMermaid-style ER Diagram Canvas (`Step 4.2`).
 *
 * Supports both classic ER Entities (`+ Entity`) and Draw.io-inspired
 * 2-column Tables (`+ Table`) using 100% valid Mermaid `erDiagram` syntax.
 *
 * Guarantees deterministic `data-zd-id` parity (`er:node:<id>`,
 * `er:edge:<from>-><to>:<idx>`) with `ErDiagramAdapter`.
 */

export type ErEntityKind = 'entity' | 'table';

export type ErCardinality =
  | 'zero-or-one'
  | 'exactly-one'
  | 'zero-or-more'
  | 'one-or-more';

export type ErKeyTag = '' | 'PK' | 'FK' | 'UK';

export interface ErAttributeItem {
  readonly type: string;
  readonly name: string;
  readonly key: ErKeyTag;
}

export interface ErEntityItem {
  readonly id: string;
  readonly zdId: string;
  readonly name: string;
  readonly kind: ErEntityKind;
  readonly attributes: readonly ErAttributeItem[];
}

export interface ErRelationItem {
  readonly id: string;
  readonly zdId: string;
  readonly from: string;
  readonly to: string;
  readonly leftCard: ErCardinality;
  readonly rightCard: ErCardinality;
  readonly identifying: boolean;
  readonly label: string;
}

export interface ErDocumentModel {
  readonly entities: readonly ErEntityItem[];
  readonly relations: readonly ErRelationItem[];
}

export const ER_CARDINALITY_OPTIONS: ReadonlyArray<{
  readonly value: ErCardinality;
  readonly leftToken: string;
  readonly rightToken: string;
}> = [
  { value: 'zero-or-one', leftToken: '|o', rightToken: 'o|' },
  { value: 'exactly-one', leftToken: '||', rightToken: '||' },
  { value: 'zero-or-more', leftToken: '}o', rightToken: 'o{' },
  { value: 'one-or-more', leftToken: '}|', rightToken: '|{' },
];

const HEADER_RE = /^erDiagram\b/i;
const META_COMMENT_RE = /^\s*%%\s*@zd-meta\b/;
const TABLE_HINT_RE = /^\s*%%\s*@zd-er-table:\s*([A-Za-z_][A-Za-z0-9_-]*)\s*$/;
const ENTITY_BLOCK_START_RE = /^([A-Za-z_][A-Za-z0-9_-]*)\s*\{\s*$/;
const ENTITY_STANDALONE_RE = /^([A-Za-z_][A-Za-z0-9_-]*)\s*$/;

// Matches Mermaid ER relationship:
// CUSTOMER ||--o{ ORDER : places
const RELATION_RE =
  /^([A-Za-z_][A-Za-z0-9_-]*)\s*(\|o|o\||\|\||\}o|\}\|)\s*(--|\.\.)\s*(o\||\|o|\|\||o\{|\|\{)\s*([A-Za-z_][A-Za-z0-9_-]*)\s*(?::\s*(.*))?$/;

// Matches attribute line inside entity block:
// string name
// int CustomerID PK
// string email UK "optional comment"
const ATTRIBUTE_RE =
  /^([^\s]+)\s+([^\s]+)(?:\s+(PK|FK|UK)(?:,(?:PK|FK|UK))*)?(?:\s+"[^"]*")?\s*$/i;

export function makeErNodeZdId(entityId: string): string {
  return `er:node:${entityId}`;
}

export function makeErEdgeZdId(
  from: string,
  to: string,
  occurrence: number,
): string {
  return `er:edge:${from}->${to}:${occurrence}`;
}

export function sanitizeErId(raw: string): string {
  const cleaned = raw.trim().replace(/[^A-Za-z0-9_-]/g, '_');
  if (!cleaned) {
    return 'ENTITY';
  }
  return /^[0-9]/.test(cleaned) ? `E_${cleaned}` : cleaned;
}

export function leftCardinalityToToken(card: ErCardinality): string {
  switch (card) {
    case 'zero-or-one':
      return '|o';
    case 'exactly-one':
      return '||';
    case 'one-or-more':
      return '}|';
    case 'zero-or-more':
    default:
      return '}o';
  }
}

export function rightCardinalityToToken(card: ErCardinality): string {
  switch (card) {
    case 'zero-or-one':
      return 'o|';
    case 'exactly-one':
      return '||';
    case 'one-or-more':
      return '|{';
    case 'zero-or-more':
    default:
      return 'o{';
  }
}

function parseLeftCardinality(token: string): ErCardinality {
  switch (token) {
    case '|o':
    case 'o|':
      return 'zero-or-one';
    case '||':
      return 'exactly-one';
    case '}|':
      return 'one-or-more';
    case '}o':
    default:
      return 'zero-or-more';
  }
}

function parseRightCardinality(token: string): ErCardinality {
  switch (token) {
    case 'o|':
    case '|o':
      return 'zero-or-one';
    case '||':
      return 'exactly-one';
    case '|{':
      return 'one-or-more';
    case 'o{':
    default:
      return 'zero-or-more';
  }
}

export function formatErRelationOperator(
  leftCard: ErCardinality,
  rightCard: ErCardinality,
  identifying: boolean,
): string {
  return `${leftCardinalityToToken(leftCard)}${identifying ? '--' : '..'}${rightCardinalityToToken(rightCard)}`;
}

function extractTrailingMetaComments(source: string): string[] {
  return source
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => META_COMMENT_RE.test(line));
}

function stripWrappingQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

/**
 * Parses Mermaid `erDiagram` source into a structured `ErDocumentModel`.
 */
export function parseErModel(mermaidSource: string): ErDocumentModel {
  const lines = mermaidSource.replace(/\r\n/g, '\n').split('\n');
  const tableHintIds = new Set<string>();

  for (const rawLine of lines) {
    const hintMatch = rawLine.match(TABLE_HINT_RE);
    if (hintMatch && hintMatch[1]) {
      tableHintIds.add(hintMatch[1]);
    }
  }

  const entityMap = new Map<
    string,
    {
      id: string;
      name: string;
      kind: ErEntityKind;
      attributes: ErAttributeItem[];
    }
  >();

  const ensureEntity = (id: string) => {
    let entry = entityMap.get(id);
    if (!entry) {
      entry = {
        id,
        name: id,
        kind: tableHintIds.has(id) ? 'table' : 'entity',
        attributes: [],
      };
      entityMap.set(id, entry);
    }
    return entry;
  };

  const relations: ErRelationItem[] = [];
  const pairCounts = new Map<string, number>();

  let currentBlockEntityId: string | null = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('%%') || HEADER_RE.test(trimmed)) {
      continue;
    }

    if (currentBlockEntityId !== null) {
      if (trimmed === '}') {
        currentBlockEntityId = null;
        continue;
      }

      const entry = ensureEntity(currentBlockEntityId);
      const attrMatch = trimmed.match(ATTRIBUTE_RE);
      if (attrMatch && attrMatch[1] && attrMatch[2]) {
        const rawKey = (attrMatch[3] ?? '').toUpperCase();
        const key: ErKeyTag =
          rawKey === 'PK' || rawKey === 'FK' || rawKey === 'UK' ? rawKey : '';
        entry.attributes.push({
          type: attrMatch[1],
          name: attrMatch[2],
          key,
        });
      }
      continue;
    }

    const blockStart = trimmed.match(ENTITY_BLOCK_START_RE);
    if (blockStart && blockStart[1]) {
      ensureEntity(blockStart[1]);
      currentBlockEntityId = blockStart[1];
      continue;
    }

    const relMatch = trimmed.match(RELATION_RE);
    if (
      relMatch &&
      relMatch[1] &&
      relMatch[2] &&
      relMatch[3] &&
      relMatch[4] &&
      relMatch[5]
    ) {
      const from = relMatch[1];
      const leftToken = relMatch[2];
      const lineToken = relMatch[3];
      const rightToken = relMatch[4];
      const to = relMatch[5];
      const label = stripWrappingQuotes(relMatch[6] ?? '');

      ensureEntity(from);
      ensureEntity(to);

      const pairKey = `${from}->${to}`;
      const occ = pairCounts.get(pairKey) ?? 0;
      pairCounts.set(pairKey, occ + 1);
      const zdId = makeErEdgeZdId(from, to, occ);

      relations.push({
        id: zdId,
        zdId,
        from,
        to,
        leftCard: parseLeftCardinality(leftToken),
        rightCard: parseRightCardinality(rightToken),
        identifying: lineToken === '--',
        label,
      });
      continue;
    }

    const standalone = trimmed.match(ENTITY_STANDALONE_RE);
    if (standalone && standalone[1]) {
      ensureEntity(standalone[1]);
    }
  }

  const entities: ErEntityItem[] = Array.from(entityMap.values()).map((e) => ({
    id: e.id,
    zdId: makeErNodeZdId(e.id),
    name: e.name,
    kind: e.kind,
    attributes: e.attributes,
  }));

  return { entities, relations };
}

/**
 * Serializes an `ErDocumentModel` back into clean, 100% valid Mermaid `erDiagram` syntax,
 * preserving Table visual hints (`%% @zd-er-table: <id>`) and any trailing `%% @zd-meta` comments.
 */
export function serializeErModel(
  model: ErDocumentModel,
  previousRawSource?: string,
): string {
  const lines: string[] = ['erDiagram'];

  for (const entity of model.entities) {
    if (entity.kind === 'table') {
      lines.push(`  %% @zd-er-table: ${entity.id}`);
    }
    if (entity.attributes.length === 0) {
      lines.push(`  ${entity.id} {`);
      lines.push('  }');
    } else {
      lines.push(`  ${entity.id} {`);
      for (const attr of entity.attributes) {
        const cleanType = (attr.type || 'string').trim().replace(/\s+/g, '_');
        const cleanName = (attr.name || 'field').trim().replace(/\s+/g, '_');
        const keySuffix = attr.key ? ` ${attr.key}` : '';
        lines.push(`    ${cleanType} ${cleanName}${keySuffix}`);
      }
      lines.push('  }');
    }
  }

  for (const rel of model.relations) {
    const op = formatErRelationOperator(
      rel.leftCard,
      rel.rightCard,
      rel.identifying,
    );
    const cleanLabel = rel.label.replace(/[\r\n"]+/g, ' ').trim();
    const labelPart = cleanLabel
      ? cleanLabel.includes(' ')
        ? `"${cleanLabel}"`
        : cleanLabel
      : 'relates';
    lines.push(`  ${rel.from} ${op} ${rel.to} : ${labelPart}`);
  }

  if (previousRawSource) {
    const metaLines = extractTrailingMetaComments(previousRawSource);
    if (metaLines.length > 0) {
      lines.push(...metaLines);
    }
  }

  return `${lines.join('\n')}\n`;
}

export function generateNextErId(
  model: ErDocumentModel,
  kind: ErEntityKind,
): string {
  const existing = new Set(model.entities.map((e) => e.id));
  const base = kind === 'table' ? 'Table' : 'Entity';
  let idx = 1;
  while (existing.has(`${base}${idx}`)) {
    idx += 1;
  }
  return `${base}${idx}`;
}
