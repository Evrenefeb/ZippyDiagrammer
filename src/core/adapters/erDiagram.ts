import {
  generateNextErId,
  parseErModel,
  sanitizeErId,
  serializeErModel,
} from '@/components/erDiagram/erModel';
import type {
  CanvasMutation,
  DiagramAdapter,
  DiagramElement,
  ParsedDiagram,
  Result,
  SyntaxErrorInfo,
} from '@/core/contracts';
import type { ZippyMetadata } from '@/core/schema';
import {
  extractMetadata,
  injectMetadata,
  stripMetadataComments,
} from './metadata';

const ER_HEADER_RE = /^\s*erDiagram\b/i;

export const DEFAULT_ER_TEMPLATE = `erDiagram
  CUSTOMER {
    int CustomerID PK
    string name
  }
  SHOPPING_CART {
    int ID PK
    string name
  }
  PRODUCT {
    int ProductID PK
    string name
  }
  CUSTOMER ||--o{ SHOPPING_CART : owns
  SHOPPING_CART }o--o{ PRODUCT : contains
`;

function findFirstCodeLine(source: string): { line: number; text: string } | null {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = (lines[i] ?? '').trim();
    if (!trimmed || trimmed.startsWith('%%')) {
      continue;
    }
    return { line: i + 1, text: trimmed };
  }
  return null;
}

function validateBraces(source: string): SyntaxErrorInfo | null {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  let depth = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = (lines[i] ?? '').trim();
    if (!trimmed || trimmed.startsWith('%%')) {
      continue;
    }
    // Skip ER relationship lines because they contain `{` and `}` in crow's foot tokens (`}o--o{`)
    if (/(--|\.\.)/.test(trimmed) && trimmed.includes(':')) {
      continue;
    }
    for (const ch of trimmed) {
      if (ch === '{') {
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth < 0) {
          return {
            message: 'Unexpected closing brace "}" in ER diagram.',
            line: i + 1,
          };
        }
      }
    }
  }
  if (depth > 0) {
    return {
      message: 'Unclosed entity block "{" in ER diagram.',
    };
  }
  return null;
}

export class ErDiagramAdapter implements DiagramAdapter {
  public readonly type = 'er' as const;
  public readonly displayName = 'ER Diagram';
  public readonly defaultTemplate = DEFAULT_ER_TEMPLATE;

  public detect(mermaidSource: string): boolean {
    const first = findFirstCodeLine(mermaidSource);
    return first !== null && ER_HEADER_RE.test(first.text);
  }

  public parse(mermaidSource: string): Result<ParsedDiagram, SyntaxErrorInfo> {
    const cleanSource = stripMetadataComments(mermaidSource);
    const first = findFirstCodeLine(cleanSource);
    if (!first) {
      return {
        ok: false,
        error: {
          message: 'ER diagram source is empty.',
          line: 1,
        },
      };
    }

    if (!ER_HEADER_RE.test(first.text)) {
      return {
        ok: false,
        error: {
          message: 'ER diagram must start with "erDiagram".',
          line: first.line,
        },
      };
    }

    const braceError = validateBraces(cleanSource);
    if (braceError) {
      return { ok: false, error: braceError };
    }

    const model = parseErModel(cleanSource);
    const elements: DiagramElement[] = [];

    for (const entity of model.entities) {
      elements.push({
        zdId: entity.zdId,
        kind: 'node',
        label: entity.name,
        mermaidId: entity.id,
      });
    }

    for (const rel of model.relations) {
      elements.push({
        zdId: rel.zdId,
        kind: 'edge',
        label: rel.label || `${rel.from} -> ${rel.to}`,
        fromZdId: `er:node:${rel.from}`,
        toZdId: `er:node:${rel.to}`,
      });
    }

    return {
      ok: true,
      value: {
        diagramType: 'er',
        elements,
        metadata: extractMetadata(mermaidSource),
        cleanSource,
        rawSource: mermaidSource,
      },
    };
  }

  public annotateSvg(
    svgRoot: SVGSVGElement,
    parsed: ParsedDiagram,
  ): ReadonlyMap<string, SVGElement> {
    const lookup = new Map<string, SVGElement>();
    const nodeElements = parsed.elements.filter((el) => el.kind === 'node');
    const edgeElements = parsed.elements.filter((el) => el.kind === 'edge');

    const svgNodes = Array.from(
      svgRoot.querySelectorAll<SVGElement>('g.entityBox, g[id^="entity-"], g.node'),
    );

    for (const el of nodeElements) {
      const targetId = el.mermaidId ?? el.label;
      const matched = svgNodes.find((svgEl) => {
        const rawId = svgEl.getAttribute('id') ?? '';
        const dataId = svgEl.getAttribute('data-id') ?? '';
        return (
          dataId === targetId ||
          rawId === targetId ||
          rawId.startsWith(`entity-${targetId}-`) ||
          rawId.includes(`-${targetId}-`)
        );
      });

      if (matched) {
        matched.setAttribute('data-zd-id', el.zdId);
        matched.setAttribute('data-zd-kind', 'node');
        lookup.set(el.zdId, matched);
      }
    }

    const svgEdges = Array.from(
      svgRoot.querySelectorAll<SVGElement>('path.relationshipLine, g.edgePath path'),
    );
    edgeElements.forEach((el, idx) => {
      const matched = svgEdges[idx];
      if (matched) {
        matched.setAttribute('data-zd-id', el.zdId);
        matched.setAttribute('data-zd-kind', 'edge');
        lookup.set(el.zdId, matched);
      }
    });

    return lookup;
  }

  public applyMutation(
    mermaidSource: string,
    mutation: CanvasMutation,
  ): Result<string, SyntaxErrorInfo> {
    const parsed = this.parse(mermaidSource);
    if (!parsed.ok) {
      return parsed;
    }

    const model = parseErModel(parsed.value.cleanSource);

    if (mutation.type === 'add-connected-node') {
      const fromId = mutation.fromZdId.replace(/^er:node:/, '');
      const newId = mutation.label
        ? sanitizeErId(mutation.label)
        : generateNextErId(model, 'entity');
      const exists = model.entities.some((e) => e.id === newId);
      const nextEntities = exists
        ? model.entities
        : [
            ...model.entities,
            {
              id: newId,
              zdId: `er:node:${newId}`,
              name: newId,
              kind: 'entity' as const,
              attributes: [{ type: 'int', name: 'id', key: 'PK' as const }],
            },
          ];
      const nextRelations = [
        ...model.relations,
        {
          id: `er:edge:${fromId}->${newId}:${model.relations.length}`,
          zdId: `er:edge:${fromId}->${newId}:${model.relations.length}`,
          from: fromId,
          to: newId,
          leftCard: 'zero-or-more' as const,
          rightCard: 'zero-or-more' as const,
          identifying: true,
          label: mutation.edgeLabel ?? 'relates',
        },
      ];
      return {
        ok: true,
        value: serializeErModel(
          { entities: nextEntities, relations: nextRelations },
          mermaidSource,
        ),
      };
    }

    if (mutation.type === 'update-label') {
      if (mutation.zdId.startsWith('er:node:')) {
        const oldId = mutation.zdId.replace(/^er:node:/, '');
        const nextId = sanitizeErId(mutation.label);
        const nextEntities = model.entities.map((e) =>
          e.id === oldId
            ? { ...e, id: nextId, zdId: `er:node:${nextId}`, name: nextId }
            : e,
        );
        const nextRelations = model.relations.map((r) => ({
          ...r,
          from: r.from === oldId ? nextId : r.from,
          to: r.to === oldId ? nextId : r.to,
        }));
        return {
          ok: true,
          value: serializeErModel(
            { entities: nextEntities, relations: nextRelations },
            mermaidSource,
          ),
        };
      }

      if (mutation.zdId.startsWith('er:edge:')) {
        const nextRelations = model.relations.map((r) =>
          r.zdId === mutation.zdId ? { ...r, label: mutation.label.trim() } : r,
        );
        return {
          ok: true,
          value: serializeErModel(
            { entities: model.entities, relations: nextRelations },
            mermaidSource,
          ),
        };
      }
    }

    if (mutation.type === 'delete-element') {
      if (mutation.zdId.startsWith('er:node:')) {
        const targetId = mutation.zdId.replace(/^er:node:/, '');
        const nextEntities = model.entities.filter((e) => e.id !== targetId);
        const nextRelations = model.relations.filter(
          (r) => r.from !== targetId && r.to !== targetId,
        );
        return {
          ok: true,
          value: serializeErModel(
            { entities: nextEntities, relations: nextRelations },
            mermaidSource,
          ),
        };
      }

      if (mutation.zdId.startsWith('er:edge:')) {
        const nextRelations = model.relations.filter(
          (r) => r.zdId !== mutation.zdId,
        );
        return {
          ok: true,
          value: serializeErModel(
            { entities: model.entities, relations: nextRelations },
            mermaidSource,
          ),
        };
      }
    }

    return { ok: true, value: mermaidSource };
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

export const erDiagramAdapter = new ErDiagramAdapter();
