/**
 * Bidirectional AST model, parser, and clean Mermaid `classDiagram` serializer
 * for the LiveMermaid-style Class Diagram Canvas (`Step 4.1`).
 *
 * Guarantees deterministic `data-zd-id` parity (`class:node:<id>`,
 * `class:edge:<from>-><to>:<idx>`) with `ClassDiagramAdapter`.
 */

export type ClassNodeKind = 'class' | 'abstract' | 'interface';

export type ClassRelationKind =
  | 'association'
  | 'inheritance'
  | 'composition'
  | 'aggregation'
  | 'dependency'
  | 'relationship';

export interface ClassNodeStyle {
  readonly fill?: string;
  readonly stroke?: string;
  readonly color?: string;
}

export interface ClassNodeItem {
  readonly id: string;
  readonly zdId: string;
  readonly name: string;
  readonly kind: ClassNodeKind;
  readonly attributes: readonly string[];
  readonly methods: readonly string[];
  readonly style?: ClassNodeStyle;
}

export interface ClassRelationItem {
  readonly id: string;
  readonly zdId: string;
  readonly from: string;
  readonly to: string;
  readonly relationKind: ClassRelationKind;
  readonly label: string;
}

export interface ClassDocumentModel {
  readonly classes: readonly ClassNodeItem[];
  readonly relations: readonly ClassRelationItem[];
}

export const CLASS_RELATION_OPTIONS: ReadonlyArray<{
  readonly kind: ClassRelationKind;
  readonly operator: string;
  readonly defaultLabel: string;
}> = [
  { kind: 'association', operator: '-->', defaultLabel: 'Association (-->)' },
  { kind: 'inheritance', operator: '--|>', defaultLabel: 'Inheritance (--|>)' },
  { kind: 'composition', operator: '*--', defaultLabel: 'Composition (*--)' },
  { kind: 'aggregation', operator: 'o--', defaultLabel: 'Aggregation (o--)' },
  { kind: 'dependency', operator: '..>', defaultLabel: 'Dependency (..>)' },
  { kind: 'relationship', operator: '..|>', defaultLabel: 'Relationship (..|>)' },
];

const META_COMMENT_RE = /^\s*%%\s*@zd-meta\b/;
const HEADER_RE = /^classDiagram\b/i;
const CLASS_BLOCK_START_RE = /^class\s+([A-Za-z_][A-Za-z0-9_-]*)\s*(?:~[^~]+~)?\s*\{\s*$/;
const CLASS_SINGLE_RE = /^class\s+([A-Za-z_][A-Za-z0-9_-]*)\s*$/;
const STEREOTYPE_LINE_RE = /^<<\s*(abstract|interface)\s*>>$/i;
const INLINE_STEREOTYPE_RE = /^<<\s*(abstract|interface)\s*>>\s+([A-Za-z_][A-Za-z0-9_-]*)\s*$/i;
const MEMBER_COLON_RE = /^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.+)$/;
const STYLE_RE = /^style\s+([A-Za-z_][A-Za-z0-9_-]*)\s+(.+)$/i;

// Matches Mermaid class relationships with optional cardinality strings and optional `: label`
const RELATION_RE =
  /^([A-Za-z_][A-Za-z0-9_-]*)\s*(?:"[^"]*"\s*)?(<\|--|\.\.\|>|--\|>|\*--|o--|--\*|--o|-->|<--|\.\.>|\.\.<|--|\.\.)\s*(?:"[^"]*"\s*)?([A-Za-z_][A-Za-z0-9_-]*)\s*(?::\s*(.*))?$/;

export function makeClassNodeZdId(classId: string): string {
  return `class:node:${classId}`;
}

export function makeClassEdgeZdId(
  from: string,
  to: string,
  occurrence: number,
): string {
  return `class:edge:${from}->${to}:${occurrence}`;
}

export function sanitizeClassId(raw: string): string {
  const cleaned = raw.trim().replace(/[^A-Za-z0-9_]/g, '_');
  if (!cleaned) {
    return 'Class1';
  }
  return /^[0-9]/.test(cleaned) ? `C_${cleaned}` : cleaned;
}

export function relationKindToOperator(kind: ClassRelationKind): string {
  switch (kind) {
    case 'inheritance':
      return '--|>';
    case 'composition':
      return '*--';
    case 'aggregation':
      return 'o--';
    case 'dependency':
      return '..>';
    case 'relationship':
      return '..|>';
    case 'association':
    default:
      return '-->';
  }
}

function operatorToRelation(
  op: string,
  left: string,
  right: string,
): { from: string; to: string; relationKind: ClassRelationKind } {
  switch (op) {
    case '--|>':
      return { from: left, to: right, relationKind: 'inheritance' };
    case '<|--':
      return { from: right, to: left, relationKind: 'inheritance' };
    case '*--':
      return { from: left, to: right, relationKind: 'composition' };
    case '--*':
      return { from: right, to: left, relationKind: 'composition' };
    case 'o--':
      return { from: left, to: right, relationKind: 'aggregation' };
    case '--o':
      return { from: right, to: left, relationKind: 'aggregation' };
    case '..>':
      return { from: left, to: right, relationKind: 'dependency' };
    case '<..':
    case '..<':
      return { from: right, to: left, relationKind: 'dependency' };
    case '..|>':
      return { from: left, to: right, relationKind: 'relationship' };
    case '<--':
      return { from: right, to: left, relationKind: 'association' };
    case '-->':
    case '--':
    case '..':
    default:
      return { from: left, to: right, relationKind: 'association' };
  }
}

function isMethodSignature(member: string): boolean {
  return /\([^)]*\)/.test(member);
}

function parseStyleDeclarations(raw: string): ClassNodeStyle {
  let fill: string | undefined;
  let stroke: string | undefined;
  let color: string | undefined;

  for (const part of raw.split(',')) {
    const [k, v] = part.split(':').map((s) => s.trim());
    if (!k || !v) {
      continue;
    }
    if (k === 'fill') {
      fill = v;
    } else if (k === 'stroke') {
      stroke = v;
    } else if (k === 'color') {
      color = v;
    }
  }

  return {
    ...(fill ? { fill } : {}),
    ...(stroke ? { stroke } : {}),
    ...(color ? { color } : {}),
  };
}

function extractTrailingMetaComments(source: string): string[] {
  return source
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => META_COMMENT_RE.test(line));
}

/**
 * Parses Mermaid `classDiagram` source into a structured `ClassDocumentModel`.
 */
export function parseClassModel(mermaidSource: string): ClassDocumentModel {
  const lines = mermaidSource.replace(/\r\n/g, '\n').split('\n');

  const classMap = new Map<
    string,
    {
      id: string;
      name: string;
      kind: ClassNodeKind;
      attributes: string[];
      methods: string[];
      style?: ClassNodeStyle;
    }
  >();

  const ensureClass = (id: string) => {
    let entry = classMap.get(id);
    if (!entry) {
      entry = {
        id,
        name: id,
        kind: 'class',
        attributes: [],
        methods: [],
      };
      classMap.set(id, entry);
    }
    return entry;
  };

  const relations: ClassRelationItem[] = [];
  const pairCounts = new Map<string, number>();

  let currentBlockClassId: string | null = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('%%') || HEADER_RE.test(trimmed)) {
      continue;
    }

    if (currentBlockClassId !== null) {
      if (trimmed === '}') {
        currentBlockClassId = null;
        continue;
      }

      const entry = ensureClass(currentBlockClassId);
      const stereoMatch = trimmed.match(STEREOTYPE_LINE_RE);
      if (stereoMatch) {
        const stereo = stereoMatch[1]?.toLowerCase();
        if (stereo === 'abstract' || stereo === 'interface') {
          entry.kind = stereo;
        }
        continue;
      }

      if (isMethodSignature(trimmed)) {
        entry.methods.push(trimmed);
      } else {
        entry.attributes.push(trimmed);
      }
      continue;
    }

    const blockStart = trimmed.match(CLASS_BLOCK_START_RE);
    if (blockStart && blockStart[1]) {
      const id = blockStart[1];
      ensureClass(id);
      currentBlockClassId = id;
      continue;
    }

    const singleClass = trimmed.match(CLASS_SINGLE_RE);
    if (singleClass && singleClass[1]) {
      ensureClass(singleClass[1]);
      continue;
    }

    const inlineStereo = trimmed.match(INLINE_STEREOTYPE_RE);
    if (inlineStereo && inlineStereo[1] && inlineStereo[2]) {
      const stereo = inlineStereo[1].toLowerCase();
      const entry = ensureClass(inlineStereo[2]);
      if (stereo === 'abstract' || stereo === 'interface') {
        entry.kind = stereo;
      }
      continue;
    }

    const styleMatch = trimmed.match(STYLE_RE);
    if (styleMatch && styleMatch[1] && styleMatch[2]) {
      const entry = ensureClass(styleMatch[1]);
      const parsedStyle = parseStyleDeclarations(styleMatch[2]);
      if (parsedStyle.fill || parsedStyle.stroke || parsedStyle.color) {
        entry.style = { ...entry.style, ...parsedStyle };
      }
      continue;
    }

    const relMatch = trimmed.match(RELATION_RE);
    if (relMatch && relMatch[1] && relMatch[2] && relMatch[3]) {
      const leftId = relMatch[1];
      const op = relMatch[2];
      const rightId = relMatch[3];
      const label = (relMatch[4] ?? '').trim();

      ensureClass(leftId);
      ensureClass(rightId);

      const { from, to, relationKind } = operatorToRelation(op, leftId, rightId);
      const pairKey = `${from}->${to}`;
      const occ = pairCounts.get(pairKey) ?? 0;
      pairCounts.set(pairKey, occ + 1);
      const zdId = makeClassEdgeZdId(from, to, occ);

      relations.push({
        id: zdId,
        zdId,
        from,
        to,
        relationKind,
        label,
      });
      continue;
    }

    const memberMatch = trimmed.match(MEMBER_COLON_RE);
    if (memberMatch && memberMatch[1] && memberMatch[2]) {
      const entry = ensureClass(memberMatch[1]);
      const member = memberMatch[2].trim();
      if (isMethodSignature(member)) {
        entry.methods.push(member);
      } else {
        entry.attributes.push(member);
      }
    }
  }

  const classes: ClassNodeItem[] = Array.from(classMap.values()).map((c) => ({
    id: c.id,
    zdId: makeClassNodeZdId(c.id),
    name: c.name,
    kind: c.kind,
    attributes: c.kind === 'interface' ? [] : c.attributes,
    methods: c.methods,
    ...(c.style ? { style: c.style } : {}),
  }));

  return {
    classes,
    relations,
  };
}

/**
 * Serializes a `ClassDocumentModel` back into clean Mermaid `classDiagram` syntax,
 * preserving any trailing `%% @zd-meta` comments from `previousRawSource`.
 */
export function serializeClassModel(
  model: ClassDocumentModel,
  previousRawSource?: string,
): string {
  const lines: string[] = ['classDiagram'];

  for (const cls of model.classes) {
    const hasStereo = cls.kind === 'abstract' || cls.kind === 'interface';
    const attrs = cls.kind === 'interface' ? [] : cls.attributes;
    const hasBody = hasStereo || attrs.length > 0 || cls.methods.length > 0;

    if (!hasBody) {
      lines.push(`  class ${cls.id}`);
    } else {
      lines.push(`  class ${cls.id} {`);
      if (cls.kind === 'abstract') {
        lines.push('    <<abstract>>');
      } else if (cls.kind === 'interface') {
        lines.push('    <<interface>>');
      }
      for (const attr of attrs) {
        const cleanAttr = attr.trim();
        if (cleanAttr) {
          lines.push(`    ${cleanAttr}`);
        }
      }
      for (const method of cls.methods) {
        const cleanMethod = method.trim();
        if (cleanMethod) {
          lines.push(`    ${cleanMethod}`);
        }
      }
      lines.push('  }');
    }
  }

  for (const rel of model.relations) {
    const op = relationKindToOperator(rel.relationKind);
    const cleanLabel = rel.label.replace(/[\r\n]+/g, ' ').trim();
    if (cleanLabel) {
      lines.push(`  ${rel.from} ${op} ${rel.to} : ${cleanLabel}`);
    } else {
      lines.push(`  ${rel.from} ${op} ${rel.to}`);
    }
  }

  for (const cls of model.classes) {
    if (!cls.style) {
      continue;
    }
    const parts: string[] = [];
    if (cls.style.fill) {
      parts.push(`fill:${cls.style.fill}`);
    }
    if (cls.style.stroke) {
      parts.push(`stroke:${cls.style.stroke}`);
    }
    if (cls.style.color) {
      parts.push(`color:${cls.style.color}`);
    }
    if (parts.length > 0) {
      lines.push(`  style ${cls.id} ${parts.join(',')}`);
    }
  }

  if (previousRawSource) {
    const metaLines = extractTrailingMetaComments(previousRawSource);
    if (metaLines.length > 0) {
      lines.push(...metaLines);
    }
  }

  return `${lines.join('\n')}\n`;
}

export function generateNextClassId(
  model: ClassDocumentModel,
  kind: ClassNodeKind,
): string {
  const existing = new Set(model.classes.map((c) => c.id));
  const base =
    kind === 'abstract'
      ? 'AbstractClass'
      : kind === 'interface'
        ? 'Interface'
        : 'Class';
  let idx = 1;
  while (existing.has(`${base}${idx}`)) {
    idx += 1;
  }
  return `${base}${idx}`;
}
