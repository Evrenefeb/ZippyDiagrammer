import {
  generateNextClassId,
  parseClassModel,
  sanitizeClassId,
  serializeClassModel,
} from '@/components/classDiagram/classModel';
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

const CLASS_HEADER_RE = /^\s*classDiagram\b/i;

export const DEFAULT_CLASS_TEMPLATE = `classDiagram
  class Animal {
    +String name
    +move()
  }
  class Dog {
    +String breed
    +bark()
  }
  class Runnable {
    <<interface>>
    +run()
  }
  Dog --|> Animal
  Dog ..|> Runnable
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
    for (const ch of trimmed) {
      if (ch === '{') {
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth < 0) {
          return {
            message: 'Unexpected closing brace "}" in class diagram.',
            line: i + 1,
          };
        }
      }
    }
  }
  if (depth > 0) {
    return {
      message: 'Unclosed class block "{" in class diagram.',
    };
  }
  return null;
}

export class ClassDiagramAdapter implements DiagramAdapter {
  public readonly type = 'class' as const;
  public readonly displayName = 'Class Diagram';
  public readonly defaultTemplate = DEFAULT_CLASS_TEMPLATE;

  public detect(mermaidSource: string): boolean {
    const first = findFirstCodeLine(mermaidSource);
    return first !== null && CLASS_HEADER_RE.test(first.text);
  }

  public parse(mermaidSource: string): Result<ParsedDiagram, SyntaxErrorInfo> {
    const cleanSource = stripMetadataComments(mermaidSource);
    const first = findFirstCodeLine(cleanSource);
    if (!first) {
      return {
        ok: false,
        error: {
          message: 'Class diagram source is empty.',
          line: 1,
        },
      };
    }

    if (!CLASS_HEADER_RE.test(first.text)) {
      return {
        ok: false,
        error: {
          message: 'Class diagram must start with "classDiagram".',
          line: first.line,
        },
      };
    }

    const braceError = validateBraces(cleanSource);
    if (braceError) {
      return { ok: false, error: braceError };
    }

    const model = parseClassModel(cleanSource);
    const elements: DiagramElement[] = [];

    for (const cls of model.classes) {
      elements.push({
        zdId: cls.zdId,
        kind: 'node',
        label: cls.name,
        mermaidId: cls.id,
      });
    }

    for (const rel of model.relations) {
      elements.push({
        zdId: rel.zdId,
        kind: 'edge',
        label: rel.label || `${rel.from} -> ${rel.to}`,
        fromZdId: `class:node:${rel.from}`,
        toZdId: `class:node:${rel.to}`,
      });
    }

    return {
      ok: true,
      value: {
        diagramType: 'class',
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
      svgRoot.querySelectorAll<SVGElement>('g.node, g.classGroup'),
    );

    for (const el of nodeElements) {
      const targetId = el.mermaidId ?? el.label;
      const matched = svgNodes.find((svgEl) => {
        const rawId = svgEl.getAttribute('id') ?? '';
        const dataId = svgEl.getAttribute('data-id') ?? '';
        return (
          dataId === targetId ||
          rawId === targetId ||
          rawId.includes(`-${targetId}-`) ||
          rawId.endsWith(`-${targetId}`) ||
          rawId.startsWith(`classId-${targetId}`)
        );
      });

      if (matched) {
        matched.setAttribute('data-zd-id', el.zdId);
        matched.setAttribute('data-zd-kind', 'node');
        lookup.set(el.zdId, matched);
      }
    }

    const svgEdges = Array.from(
      svgRoot.querySelectorAll<SVGElement>('path.relation, g.edgePath path'),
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

    const model = parseClassModel(parsed.value.cleanSource);

    if (mutation.type === 'add-connected-node') {
      const fromId = mutation.fromZdId.replace(/^class:node:/, '');
      const newId = mutation.label
        ? sanitizeClassId(mutation.label)
        : generateNextClassId(model, 'class');
      const exists = model.classes.some((c) => c.id === newId);
      const nextClasses = exists
        ? model.classes
        : [
            ...model.classes,
            {
              id: newId,
              zdId: `class:node:${newId}`,
              name: newId,
              kind: 'class' as const,
              attributes: [],
              methods: [],
            },
          ];
      const nextRelations = [
        ...model.relations,
        {
          id: `class:edge:${fromId}->${newId}:${model.relations.length}`,
          zdId: `class:edge:${fromId}->${newId}:${model.relations.length}`,
          from: fromId,
          to: newId,
          relationKind: 'association' as const,
          label: mutation.edgeLabel ?? '',
        },
      ];
      return {
        ok: true,
        value: serializeClassModel(
          { classes: nextClasses, relations: nextRelations },
          mermaidSource,
        ),
      };
    }

    if (mutation.type === 'update-label') {
      if (mutation.zdId.startsWith('class:node:')) {
        const oldId = mutation.zdId.replace(/^class:node:/, '');
        const nextId = sanitizeClassId(mutation.label);
        const nextClasses = model.classes.map((c) =>
          c.id === oldId
            ? { ...c, id: nextId, zdId: `class:node:${nextId}`, name: nextId }
            : c,
        );
        const nextRelations = model.relations.map((r) => ({
          ...r,
          from: r.from === oldId ? nextId : r.from,
          to: r.to === oldId ? nextId : r.to,
        }));
        return {
          ok: true,
          value: serializeClassModel(
            { classes: nextClasses, relations: nextRelations },
            mermaidSource,
          ),
        };
      }

      if (mutation.zdId.startsWith('class:edge:')) {
        const nextRelations = model.relations.map((r) =>
          r.zdId === mutation.zdId ? { ...r, label: mutation.label.trim() } : r,
        );
        return {
          ok: true,
          value: serializeClassModel(
            { classes: model.classes, relations: nextRelations },
            mermaidSource,
          ),
        };
      }
    }

    if (mutation.type === 'delete-element') {
      if (mutation.zdId.startsWith('class:node:')) {
        const targetId = mutation.zdId.replace(/^class:node:/, '');
        const nextClasses = model.classes.filter((c) => c.id !== targetId);
        const nextRelations = model.relations.filter(
          (r) => r.from !== targetId && r.to !== targetId,
        );
        return {
          ok: true,
          value: serializeClassModel(
            { classes: nextClasses, relations: nextRelations },
            mermaidSource,
          ),
        };
      }

      if (mutation.zdId.startsWith('class:edge:')) {
        const nextRelations = model.relations.filter(
          (r) => r.zdId !== mutation.zdId,
        );
        return {
          ok: true,
          value: serializeClassModel(
            { classes: model.classes, relations: nextRelations },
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

export const classDiagramAdapter = new ClassDiagramAdapter();
