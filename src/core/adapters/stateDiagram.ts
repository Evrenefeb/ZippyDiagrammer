import {
  generateNextStateId,
  parseStateModel,
  parseTransitionLabel,
  sanitizeStateId,
  serializeStateModel,
} from '@/components/stateDiagram/stateModel';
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

const STATE_HEADER_RE = /^\s*stateDiagram(?:-v2)?\b/i;

export const DEFAULT_STATE_TEMPLATE = `stateDiagram-v2
  [*] --> Idle
  Idle --> Processing : submit [isValid] / lockOrder
  state Processing {
    [*] --> Validating
    Validating --> Charging : approved
    Charging --> [*] : paid
  }
  Processing --> Completed : done / sendReceipt
  Processing --> Failed : error / rollback
  Failed --> Idle : retry
  Completed --> [*]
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
            message: 'Unexpected closing brace "}" in state diagram.',
            line: i + 1,
          };
        }
      }
    }
  }
  if (depth > 0) {
    return {
      message: 'Unclosed compound state block "{" in state diagram.',
    };
  }
  return null;
}

export class StateDiagramAdapter implements DiagramAdapter {
  public readonly type = 'state' as const;
  public readonly displayName = 'State Diagram';
  public readonly defaultTemplate = DEFAULT_STATE_TEMPLATE;

  public detect(mermaidSource: string): boolean {
    const first = findFirstCodeLine(mermaidSource);
    return first !== null && STATE_HEADER_RE.test(first.text);
  }

  public parse(mermaidSource: string): Result<ParsedDiagram, SyntaxErrorInfo> {
    const cleanSource = stripMetadataComments(mermaidSource);
    const first = findFirstCodeLine(cleanSource);
    if (!first) {
      return {
        ok: false,
        error: {
          message: 'State diagram source is empty.',
          line: 1,
        },
      };
    }

    if (!STATE_HEADER_RE.test(first.text)) {
      return {
        ok: false,
        error: {
          message: 'State diagram must start with "stateDiagram-v2".',
          line: first.line,
        },
      };
    }

    const braceError = validateBraces(cleanSource);
    if (braceError) {
      return { ok: false, error: braceError };
    }

    const model = parseStateModel(cleanSource);
    const elements: DiagramElement[] = [];

    for (const state of model.states) {
      elements.push({
        zdId: state.zdId,
        kind: state.kind === 'compound' ? 'subgraph' : 'node',
        label: state.label,
        mermaidId: state.id,
      });
    }

    for (const trans of model.transitions) {
      elements.push({
        zdId: trans.zdId,
        kind: 'edge',
        label: trans.label || `${trans.from} -> ${trans.to}`,
        fromZdId: `state:node:${trans.from}`,
        toZdId: `state:node:${trans.to}`,
      });
    }

    return {
      ok: true,
      value: {
        diagramType: 'state',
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
    const nodeElements = parsed.elements.filter(
      (el) => el.kind === 'node' || el.kind === 'subgraph',
    );
    const edgeElements = parsed.elements.filter((el) => el.kind === 'edge');

    const svgNodes = Array.from(
      svgRoot.querySelectorAll<SVGElement>('g.statediagram-state, g.node'),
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
          rawId.startsWith(`state-${targetId}-`)
        );
      });

      if (matched) {
        matched.setAttribute('data-zd-id', el.zdId);
        matched.setAttribute('data-zd-kind', el.kind);
        lookup.set(el.zdId, matched);
      }
    }

    const svgEdges = Array.from(
      svgRoot.querySelectorAll<SVGElement>('path.transition, g.edgePath path'),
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

    const model = parseStateModel(parsed.value.cleanSource);

    if (mutation.type === 'add-connected-node') {
      const fromId = mutation.fromZdId.replace(/^state:node:/, '');
      const newId = mutation.label
        ? sanitizeStateId(mutation.label)
        : generateNextStateId(model, 'state');
      const exists = model.states.some((s) => s.id === newId);
      const nextStates = exists
        ? model.states
        : [
            ...model.states,
            {
              id: newId,
              zdId: `state:node:${newId}`,
              label: mutation.label?.trim() || newId,
              kind: 'state' as const,
            },
          ];
      const parsedLabel = parseTransitionLabel(mutation.edgeLabel ?? 'next');
      const nextTransitions = [
        ...model.transitions,
        {
          id: `state:edge:${fromId}->${newId}:${model.transitions.length}`,
          zdId: `state:edge:${fromId}->${newId}:${model.transitions.length}`,
          from: fromId,
          to: newId,
          event: parsedLabel.event,
          guard: parsedLabel.guard,
          action: parsedLabel.action,
          label: parsedLabel.label,
        },
      ];
      return {
        ok: true,
        value: serializeStateModel(
          { states: nextStates, transitions: nextTransitions },
          mermaidSource,
        ),
      };
    }

    if (mutation.type === 'update-label') {
      if (mutation.zdId.startsWith('state:node:')) {
        const targetId = mutation.zdId.replace(/^state:node:/, '');
        const nextStates = model.states.map((s) =>
          s.id === targetId ? { ...s, label: mutation.label.trim() || s.id } : s,
        );
        return {
          ok: true,
          value: serializeStateModel(
            { states: nextStates, transitions: model.transitions },
            mermaidSource,
          ),
        };
      }

      if (mutation.zdId.startsWith('state:edge:')) {
        const parsedLabel = parseTransitionLabel(mutation.label);
        const nextTransitions = model.transitions.map((t) =>
          t.zdId === mutation.zdId
            ? {
                ...t,
                event: parsedLabel.event,
                guard: parsedLabel.guard,
                action: parsedLabel.action,
                label: parsedLabel.label,
              }
            : t,
        );
        return {
          ok: true,
          value: serializeStateModel(
            { states: model.states, transitions: nextTransitions },
            mermaidSource,
          ),
        };
      }
    }

    if (mutation.type === 'delete-element') {
      if (mutation.zdId.startsWith('state:node:')) {
        const targetId = mutation.zdId.replace(/^state:node:/, '');
        const nextStates = model.states
          .filter((s) => s.id !== targetId)
          .map((s) =>
            s.parentCompoundId === targetId
              ? { ...s, parentCompoundId: undefined }
              : s,
          );
        const nextTransitions = model.transitions.filter(
          (t) => t.from !== targetId && t.to !== targetId,
        );
        return {
          ok: true,
          value: serializeStateModel(
            { states: nextStates, transitions: nextTransitions },
            mermaidSource,
          ),
        };
      }

      if (mutation.zdId.startsWith('state:edge:')) {
        const nextTransitions = model.transitions.filter(
          (t) => t.zdId !== mutation.zdId,
        );
        return {
          ok: true,
          value: serializeStateModel(
            { states: model.states, transitions: nextTransitions },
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

export const stateDiagramAdapter = new StateDiagramAdapter();
