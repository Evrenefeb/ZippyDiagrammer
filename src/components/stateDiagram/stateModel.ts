/**
 * Bidirectional AST model, parser, and clean Mermaid `stateDiagram-v2` serializer
 * for the PixelOkay-inspired Visual FSM & Compound Workflow Editor (`Step 4.3`).
 *
 * Supports:
 * - Standard states (`State`), Initial (`[*]`), Final (`[*]`), Choice (`<<choice>>`),
 *   and nested Compound/Composite states (`state Group { ... }`)
 * - Structured transition labels (`event [guard] / action`)
 * - Optional state descriptions / entry-exit notes (`StateId : description`)
 * - Deterministic `data-zd-id` parity (`state:node:<id>`, `state:edge:<from>-><to>:<idx>`)
 */

export type StateNodeKind = 'state' | 'initial' | 'final' | 'choice' | 'compound';

export interface StateNodeItem {
  readonly id: string;
  readonly zdId: string;
  readonly label: string;
  readonly kind: StateNodeKind;
  readonly description?: string;
  readonly parentCompoundId?: string;
}

export interface StateTransitionItem {
  readonly id: string;
  readonly zdId: string;
  readonly from: string;
  readonly to: string;
  readonly event: string;
  readonly guard: string;
  readonly action: string;
  readonly label: string;
}

export interface StateDocumentModel {
  readonly states: readonly StateNodeItem[];
  readonly transitions: readonly StateTransitionItem[];
}

export const ROOT_INITIAL_ID = '__start__';
export const ROOT_FINAL_ID = '__end__';

const HEADER_RE = /^stateDiagram(?:-v2)?\b/i;
const META_COMMENT_RE = /^\s*%%\s*@zd-meta\b/;
const COMPOUND_START_RE = /^state\s+(?:"([^"]+)"\s+as\s+)?([A-Za-z_][A-Za-z0-9_-]*)\s*\{\s*$/i;
const CHOICE_DECL_RE = /^state\s+([A-Za-z_][A-Za-z0-9_-]*)\s*<<\s*choice\s*>>\s*$/i;
const ALIAS_DECL_RE = /^state\s+"([^"]+)"\s+as\s+([A-Za-z_][A-Za-z0-9_-]*)\s*$/i;
const TRANSITION_RE =
  /^(\[\*\]|[A-Za-z_][A-Za-z0-9_-]*)\s*-->\s*(\[\*\]|[A-Za-z_][A-Za-z0-9_-]*)(?:\s*:\s*(.*))?$/;
const STATE_DESC_RE = /^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.+)$/;

export function makeStateNodeZdId(stateId: string): string {
  return `state:node:${stateId}`;
}

export function makeStateEdgeZdId(
  from: string,
  to: string,
  occurrence: number,
): string {
  return `state:edge:${from}->${to}:${occurrence}`;
}

export function sanitizeStateId(raw: string): string {
  const cleaned = raw.trim().replace(/[^A-Za-z0-9_]/g, '_');
  if (!cleaned) {
    return 'State1';
  }
  return /^[0-9]/.test(cleaned) ? `S_${cleaned}` : cleaned;
}

export function makeScopedInitialId(parentCompoundId?: string): string {
  return parentCompoundId ? `${parentCompoundId}__start__` : ROOT_INITIAL_ID;
}

export function makeScopedFinalId(parentCompoundId?: string): string {
  return parentCompoundId ? `${parentCompoundId}__end__` : ROOT_FINAL_ID;
}

export function isPseudoInitialId(id: string): boolean {
  return id === ROOT_INITIAL_ID || id.endsWith('__start__');
}

export function isPseudoFinalId(id: string): boolean {
  return id === ROOT_FINAL_ID || id.endsWith('__end__');
}

/**
 * Formats structured FSM transition parts into standard UML/statechart notation:
 * `event [guard] / action`.
 */
export function formatTransitionLabel(
  event: string,
  guard: string,
  action: string,
): string {
  const parts: string[] = [];
  const e = event.trim();
  const g = guard.trim().replace(/^\[|\]$/g, '').trim();
  const a = action.trim().replace(/^\/\s*/, '').trim();

  if (e) {
    parts.push(e);
  }
  if (g) {
    parts.push(`[${g}]`);
  }
  if (a) {
    parts.push(`/ ${a}`);
  }
  return parts.join(' ');
}

/**
 * Parses a transition label like `submit [isValid] / lockOrder` into
 * `{ event, guard, action, label }`.
 */
export function parseTransitionLabel(rawLabel: string): {
  readonly event: string;
  readonly guard: string;
  readonly action: string;
  readonly label: string;
} {
  const trimmed = rawLabel.trim();
  if (!trimmed) {
    return { event: '', guard: '', action: '', label: '' };
  }

  let remainder = trimmed;
  let action = '';
  const slashIdx = remainder.indexOf('/');
  if (slashIdx !== -1) {
    action = remainder.slice(slashIdx + 1).trim();
    remainder = remainder.slice(0, slashIdx).trim();
  }

  let guard = '';
  const guardMatch = remainder.match(/\[([^\]]*)\]/);
  if (guardMatch) {
    guard = (guardMatch[1] ?? '').trim();
    remainder = remainder.replace(guardMatch[0], '').trim();
  }

  const event = remainder.trim();
  const label = formatTransitionLabel(event, guard, action);
  return { event, guard, action, label };
}

function extractTrailingMetaComments(source: string): string[] {
  return source
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => META_COMMENT_RE.test(line));
}

/**
 * Parses Mermaid `stateDiagram-v2` (or `stateDiagram`) source into a structured `StateDocumentModel`.
 */
export function parseStateModel(mermaidSource: string): StateDocumentModel {
  const lines = mermaidSource.replace(/\r\n/g, '\n').split('\n');

  const stateMap = new Map<
    string,
    {
      id: string;
      label: string;
      kind: StateNodeKind;
      descriptionLines: string[];
      parentCompoundId?: string;
    }
  >();

  const ensureState = (
    id: string,
    defaultKind: StateNodeKind = 'state',
    parentCompoundId?: string,
    explicitLabel?: string,
  ) => {
    let entry = stateMap.get(id);
    if (!entry) {
      entry = {
        id,
        label:
          explicitLabel ??
          (defaultKind === 'initial'
            ? 'Start'
            : defaultKind === 'final'
              ? 'End'
              : id),
        kind: defaultKind,
        descriptionLines: [],
        ...(parentCompoundId ? { parentCompoundId } : {}),
      };
      stateMap.set(id, entry);
    } else {
      if (explicitLabel && explicitLabel !== id) {
        entry.label = explicitLabel;
      }
      if (defaultKind !== 'state' && entry.kind === 'state') {
        entry.kind = defaultKind;
      }
      if (parentCompoundId && !entry.parentCompoundId && id !== parentCompoundId) {
        entry.parentCompoundId = parentCompoundId;
      }
    }
    return entry;
  };

  const transitions: StateTransitionItem[] = [];
  const pairCounts = new Map<string, number>();
  const compoundStack: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('%%') || HEADER_RE.test(trimmed)) {
      continue;
    }

    if (trimmed === '}') {
      if (compoundStack.length > 0) {
        compoundStack.pop();
      }
      continue;
    }

    // Ignore direction / note directives gently without failing
    if (/^(?:direction\s+(?:TB|TD|BT|LR|RL)|note\b|end note\b)/i.test(trimmed)) {
      continue;
    }

    const currentParent =
      compoundStack.length > 0
        ? compoundStack[compoundStack.length - 1]
        : undefined;

    const compoundMatch = trimmed.match(COMPOUND_START_RE);
    if (compoundMatch && compoundMatch[2]) {
      const explicitLabel = compoundMatch[1]?.trim();
      const id = compoundMatch[2].trim();
      ensureState(id, 'compound', currentParent, explicitLabel || id);
      compoundStack.push(id);
      continue;
    }

    const choiceMatch = trimmed.match(CHOICE_DECL_RE);
    if (choiceMatch && choiceMatch[1]) {
      ensureState(choiceMatch[1].trim(), 'choice', currentParent);
      continue;
    }

    const aliasMatch = trimmed.match(ALIAS_DECL_RE);
    if (aliasMatch && aliasMatch[1] && aliasMatch[2]) {
      ensureState(aliasMatch[2].trim(), 'state', currentParent, aliasMatch[1].trim());
      continue;
    }

    const transMatch = trimmed.match(TRANSITION_RE);
    if (transMatch && transMatch[1] && transMatch[2]) {
      const rawFrom = transMatch[1];
      const rawTo = transMatch[2];
      const rawLabel = (transMatch[3] ?? '').trim();

      const fromId =
        rawFrom === '[*]' ? makeScopedInitialId(currentParent) : rawFrom;
      const toId =
        rawTo === '[*]' ? makeScopedFinalId(currentParent) : rawTo;

      ensureState(
        fromId,
        rawFrom === '[*]' ? 'initial' : 'state',
        currentParent,
      );
      ensureState(
        toId,
        rawTo === '[*]' ? 'final' : 'state',
        currentParent,
      );

      const pairKey = `${fromId}->${toId}`;
      const occ = pairCounts.get(pairKey) ?? 0;
      pairCounts.set(pairKey, occ + 1);
      const zdId = makeStateEdgeZdId(fromId, toId, occ);
      const parsedLabel = parseTransitionLabel(rawLabel);

      transitions.push({
        id: zdId,
        zdId,
        from: fromId,
        to: toId,
        event: parsedLabel.event,
        guard: parsedLabel.guard,
        action: parsedLabel.action,
        label: parsedLabel.label,
      });
      continue;
    }

    const descMatch = trimmed.match(STATE_DESC_RE);
    if (descMatch && descMatch[1] && descMatch[2]) {
      const id = descMatch[1].trim();
      const desc = descMatch[2].trim();
      const entry = ensureState(id, 'state', currentParent);
      if (desc) {
        entry.descriptionLines.push(desc);
      }
    }
  }

  const states: StateNodeItem[] = Array.from(stateMap.values()).map((s) => ({
    id: s.id,
    zdId: makeStateNodeZdId(s.id),
    label: s.label,
    kind: s.kind,
    ...(s.descriptionLines.length > 0
      ? { description: s.descriptionLines.join('\n') }
      : {}),
    ...(s.parentCompoundId ? { parentCompoundId: s.parentCompoundId } : {}),
  }));

  return { states, transitions };
}

function serializeEndpointToken(id: string): string {
  if (isPseudoInitialId(id) || isPseudoFinalId(id)) {
    return '[*]';
  }
  return id;
}

/**
 * Serializes a `StateDocumentModel` back into clean, valid Mermaid `stateDiagram-v2` syntax,
 * preserving compound state nesting and trailing `%% @zd-meta` comments.
 */
export function serializeStateModel(
  model: StateDocumentModel,
  previousRawSource?: string,
): string {
  const lines: string[] = ['stateDiagram-v2'];

  const stateById = new Map<string, StateNodeItem>();
  for (const s of model.states) {
    stateById.set(s.id, s);
  }

  const emitScope = (parentId: string | undefined, indent: string) => {
    const scopeStates = model.states.filter(
      (s) => s.parentCompoundId === parentId,
    );

    // Emit declarations for states in this scope
    for (const s of scopeStates) {
      if (s.kind === 'initial' || s.kind === 'final') {
        continue;
      }
      if (s.kind === 'choice') {
        lines.push(`${indent}state ${s.id} <<choice>>`);
        continue;
      }
      if (s.kind === 'compound') {
        const header =
          s.label && s.label !== s.id
            ? `state "${s.label.replace(/"/g, "'")}" as ${s.id} {`
            : `state ${s.id} {`;
        lines.push(`${indent}${header}`);
        emitScope(s.id, `${indent}  `);
        lines.push(`${indent}}`);
        continue;
      }

      if (s.label && s.label !== s.id) {
        lines.push(
          `${indent}state "${s.label.replace(/"/g, "'")}" as ${s.id}`,
        );
      }
      if (s.description) {
        for (const descLine of s.description.split('\n')) {
          const clean = descLine.trim();
          if (clean) {
            lines.push(`${indent}${s.id} : ${clean}`);
          }
        }
      }
    }

    // Emit transitions whose endpoints both belong to this scope (or for root scope, any cross-scope transition)
    const scopeTransitions = model.transitions.filter((t) => {
      const fromParent = stateById.get(t.from)?.parentCompoundId;
      const toParent = stateById.get(t.to)?.parentCompoundId;
      if (parentId === undefined) {
        return !(fromParent !== undefined && fromParent === toParent);
      }
      return fromParent === parentId && toParent === parentId;
    });

    for (const t of scopeTransitions) {
      const fromToken = serializeEndpointToken(t.from);
      const toToken = serializeEndpointToken(t.to);
      const label =
        t.label || formatTransitionLabel(t.event, t.guard, t.action);
      if (label) {
        lines.push(`${indent}${fromToken} --> ${toToken} : ${label}`);
      } else {
        lines.push(`${indent}${fromToken} --> ${toToken}`);
      }
    }

    // Ensure standalone states with no transitions/descriptions/aliases still appear in Mermaid
    const referencedInScope = new Set<string>();
    for (const t of model.transitions) {
      referencedInScope.add(t.from);
      referencedInScope.add(t.to);
    }
    for (const s of scopeStates) {
      if (
        s.kind === 'state' &&
        !referencedInScope.has(s.id) &&
        !s.description &&
        s.label === s.id
      ) {
        lines.push(`${indent}state "${s.label}" as ${s.id}`);
      }
    }
  };

  emitScope(undefined, '  ');

  if (previousRawSource) {
    const metaLines = extractTrailingMetaComments(previousRawSource);
    if (metaLines.length > 0) {
      lines.push(...metaLines);
    }
  }

  return `${lines.join('\n')}\n`;
}

export function generateNextStateId(
  model: StateDocumentModel,
  kind: StateNodeKind,
): string {
  const existing = new Set(model.states.map((s) => s.id));
  if (kind === 'initial' && !existing.has(ROOT_INITIAL_ID)) {
    return ROOT_INITIAL_ID;
  }
  if (kind === 'final' && !existing.has(ROOT_FINAL_ID)) {
    return ROOT_FINAL_ID;
  }
  const base =
    kind === 'compound'
      ? 'Workflow'
      : kind === 'choice'
        ? 'Decision'
        : kind === 'initial'
          ? 'Start'
          : kind === 'final'
            ? 'End'
            : 'State';
  let idx = 1;
  while (existing.has(`${base}${idx}`)) {
    idx += 1;
  }
  return `${base}${idx}`;
}
