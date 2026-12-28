/**
 * Bidirectional AST model, parser, serializer, and refactoring helpers for
 * LiveMermaid-style Sequence Diagram structured visual editing.
 */

export type SequenceParticipantKind = 'participant' | 'actor';

export interface SequenceParticipantItem {
  readonly id: string;
  readonly alias?: string;
  readonly kind: SequenceParticipantKind;
}

export type SequenceArrowKind =
  | '->>'
  | '-->>'
  | '->'
  | '-->'
  | '-x'
  | '--x'
  | '-)'
  | '--)' ;

export type SequenceActivation = 'none' | 'activate' | 'deactivate';

export type SequenceNotePlacement = 'over' | 'left of' | 'right of';

export type SequenceFragmentKind =
  | 'loop'
  | 'alt'
  | 'opt'
  | 'par'
  | 'critical'
  | 'break';

export interface SequenceMessageItem {
  readonly kind: 'message';
  readonly uid: string;
  readonly from: string;
  readonly to: string;
  readonly arrow: SequenceArrowKind;
  readonly activation: SequenceActivation;
  readonly text: string;
}

export interface SequenceNoteItem {
  readonly kind: 'note';
  readonly uid: string;
  readonly placement: SequenceNotePlacement;
  readonly participantA: string;
  readonly participantB?: string;
  readonly text: string;
}

export interface SequenceFragmentBranch {
  readonly uid: string;
  readonly keyword: string;
  readonly label: string;
  readonly items: readonly SequenceTimelineItem[];
}

export interface SequenceFragmentItem {
  readonly kind: 'fragment';
  readonly uid: string;
  readonly fragmentKind: SequenceFragmentKind;
  readonly branches: readonly SequenceFragmentBranch[];
}

export type SequenceTimelineItem =
  | SequenceMessageItem
  | SequenceNoteItem
  | SequenceFragmentItem;

export interface SequenceDocumentModel {
  readonly autonumber: boolean;
  readonly participants: readonly SequenceParticipantItem[];
  readonly items: readonly SequenceTimelineItem[];
}

export const SEQUENCE_ARROW_OPTIONS: ReadonlyArray<{
  readonly value: SequenceArrowKind;
  readonly label: string;
}> = [
  { value: '->>', label: 'Solid arrowhead (->>)' },
  { value: '-->>', label: 'Dotted arrowhead (-->>)' },
  { value: '->', label: 'Solid line (->)' },
  { value: '-->', label: 'Dotted line (-->)' },
  { value: '-x', label: 'Solid cross (-x)' },
  { value: '--x', label: 'Dotted cross (--x)' },
  { value: '-)', label: 'Solid open (-))' },
  { value: '--)', label: 'Dotted open (--))' },
];

export const SEQUENCE_FRAGMENT_OPTIONS: ReadonlyArray<{
  readonly value: SequenceFragmentKind;
  readonly label: string;
  readonly branchKeyword?: string;
  readonly branchButtonLabel?: string;
}> = [
  { value: 'loop', label: 'loop' },
  { value: 'alt', label: 'alt', branchKeyword: 'else', branchButtonLabel: '+ else branch' },
  { value: 'opt', label: 'opt' },
  { value: 'par', label: 'par', branchKeyword: 'and', branchButtonLabel: '+ and branch' },
  { value: 'critical', label: 'critical', branchKeyword: 'option', branchButtonLabel: '+ option branch' },
  { value: 'break', label: 'break' },
];

const PARTICIPANT_RE = /^(participant|actor)\s+([^\s]+)(?:\s+as\s+(.+))?$/i;
const NOTE_RE = /^Note\s+(over|left of|right of)\s+([^:]+):\s*(.*)$/i;
const MESSAGE_RE =
  /^([^\s-]+?)\s*(-->>|->>|-->|->|--x|-x|--\)|-\))([+-])?\s*([^\s:]+)\s*:\s*(.*)$/;
const FRAGMENT_START_RE = /^(loop|alt|opt|par|critical|break)\b\s*(.*)$/i;
const FRAGMENT_BRANCH_RE = /^(else|and|option)\b\s*(.*)$/i;
const META_COMMENT_RE = /^\s*%%\s*@zd-meta\b/;

let uidSeq = 0;

export function nextSequenceUid(prefix: string): string {
  uidSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${uidSeq.toString(36)}`;
}

export function sanitizeParticipantId(raw: string): string {
  const cleaned = raw.trim().replace(/[^A-Za-z0-9_]/g, '_');
  if (!cleaned) {
    return 'Participant';
  }
  return /^[0-9]/.test(cleaned) ? `P_${cleaned}` : cleaned;
}

export function getParticipantDisplayName(p: SequenceParticipantItem): string {
  return p.alias?.trim() || p.id;
}

function extractTrailingMetaComments(source: string): string[] {
  return source
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => META_COMMENT_RE.test(line));
}

function ensureParticipant(
  list: SequenceParticipantItem[],
  seen: Set<string>,
  rawId: string,
): void {
  const id = rawId.trim();
  if (!id || seen.has(id)) {
    return;
  }
  seen.add(id);
  list.push({ id, kind: 'participant' });
}

interface MutableBranch {
  uid: string;
  keyword: string;
  label: string;
  items: SequenceTimelineItem[];
}

interface MutableFragmentFrame {
  uid: string;
  fragmentKind: SequenceFragmentKind;
  branches: MutableBranch[];
}

/**
 * Parses Mermaid `sequenceDiagram` source into a structured `SequenceDocumentModel`.
 */
export function parseSequenceModel(mermaidSource: string): SequenceDocumentModel {
  const lines = mermaidSource.replace(/\r\n/g, '\n').split('\n');
  let autonumber = false;
  const participants: SequenceParticipantItem[] = [];
  const seenParticipants = new Set<string>();
  const rootItems: SequenceTimelineItem[] = [];
  const stack: MutableFragmentFrame[] = [];

  const pushItem = (item: SequenceTimelineItem): void => {
    const top = stack[stack.length - 1];
    if (top) {
      const currentBranch = top.branches[top.branches.length - 1];
      if (currentBranch) {
        currentBranch.items.push(item);
        return;
      }
    }
    rootItems.push(item);
  };

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = (lines[i] ?? '').trim();
    if (!trimmed || trimmed.startsWith('%%') || /^sequenceDiagram\b/i.test(trimmed)) {
      continue;
    }

    if (/^autonumber$/i.test(trimmed)) {
      autonumber = true;
      continue;
    }

    const participantMatch = trimmed.match(PARTICIPANT_RE);
    if (participantMatch) {
      const kind = participantMatch[1]?.toLowerCase() === 'actor' ? 'actor' : 'participant';
      const id = (participantMatch[2] ?? '').trim();
      const alias = participantMatch[3]?.trim();
      if (id && !seenParticipants.has(id)) {
        seenParticipants.add(id);
        participants.push({
          id,
          kind,
          ...(alias ? { alias } : {}),
        });
      }
      continue;
    }

    const fragStartMatch = trimmed.match(FRAGMENT_START_RE);
    if (fragStartMatch) {
      const fragmentKind = (fragStartMatch[1] ?? 'loop').toLowerCase() as SequenceFragmentKind;
      const label = (fragStartMatch[2] ?? '').trim();
      stack.push({
        uid: `frag-${i}`,
        fragmentKind,
        branches: [
          {
            uid: `branch-${i}-0`,
            keyword: fragmentKind,
            label,
            items: [],
          },
        ],
      });
      continue;
    }

    const branchMatch = trimmed.match(FRAGMENT_BRANCH_RE);
    if (branchMatch && stack.length > 0) {
      const top = stack[stack.length - 1];
      if (top) {
        top.branches.push({
          uid: `branch-${i}-${top.branches.length}`,
          keyword: (branchMatch[1] ?? 'else').toLowerCase(),
          label: (branchMatch[2] ?? '').trim(),
          items: [],
        });
      }
      continue;
    }

    if (/^end$/i.test(trimmed) && stack.length > 0) {
      const finished = stack.pop();
      if (finished) {
        pushItem({
          kind: 'fragment',
          uid: finished.uid,
          fragmentKind: finished.fragmentKind,
          branches: finished.branches,
        });
      }
      continue;
    }

    const noteMatch = trimmed.match(NOTE_RE);
    if (noteMatch) {
      const placement = (noteMatch[1] ?? 'over').toLowerCase() as SequenceNotePlacement;
      const targets = (noteMatch[2] ?? '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const participantA = targets[0] ?? participants[0]?.id ?? 'Alice';
      const participantB = placement === 'over' && targets[1] ? targets[1] : undefined;
      ensureParticipant(participants, seenParticipants, participantA);
      if (participantB) {
        ensureParticipant(participants, seenParticipants, participantB);
      }
      pushItem({
        kind: 'note',
        uid: `note-${i}`,
        placement,
        participantA,
        ...(participantB ? { participantB } : {}),
        text: (noteMatch[3] ?? '').trim(),
      });
      continue;
    }

    const msgMatch = trimmed.match(MESSAGE_RE);
    if (msgMatch) {
      const from = (msgMatch[1] ?? '').trim();
      const arrow = (msgMatch[2] ?? '->>') as SequenceArrowKind;
      const actRaw = msgMatch[3];
      const activation: SequenceActivation =
        actRaw === '+' ? 'activate' : actRaw === '-' ? 'deactivate' : 'none';
      const to = (msgMatch[4] ?? '').trim();
      const text = (msgMatch[5] ?? '').trim();
      ensureParticipant(participants, seenParticipants, from);
      ensureParticipant(participants, seenParticipants, to);
      pushItem({
        kind: 'message',
        uid: `msg-${i}`,
        from,
        to,
        arrow,
        activation,
        text,
      });
    }
  }

  // Close any unclosed fragments gracefully
  while (stack.length > 0) {
    const unclosed = stack.pop();
    if (unclosed) {
      pushItem({
        kind: 'fragment',
        uid: unclosed.uid,
        fragmentKind: unclosed.fragmentKind,
        branches: unclosed.branches,
      });
    }
  }

  return {
    autonumber,
    participants,
    items: rootItems,
  };
}

function serializeItems(items: readonly SequenceTimelineItem[], indent: string): string[] {
  const out: string[] = [];
  for (const item of items) {
    if (item.kind === 'message') {
      const actSuffix =
        item.activation === 'activate'
          ? '+'
          : item.activation === 'deactivate'
            ? '-'
            : '';
      out.push(`${indent}${item.from}${item.arrow}${actSuffix}${item.to}: ${item.text}`);
    } else if (item.kind === 'note') {
      const targetStr =
        item.placement === 'over' && item.participantB
          ? `${item.participantA},${item.participantB}`
          : item.participantA;
      out.push(`${indent}Note ${item.placement} ${targetStr}: ${item.text}`);
    } else if (item.kind === 'fragment') {
      item.branches.forEach((branch, idx) => {
        const keyword = idx === 0 ? item.fragmentKind : branch.keyword;
        const header = branch.label.trim() ? `${keyword} ${branch.label.trim()}` : keyword;
        out.push(`${indent}${header}`);
        out.push(...serializeItems(branch.items, `${indent}  `));
      });
      out.push(`${indent}end`);
    }
  }
  return out;
}

/**
 * Serializes a `SequenceDocumentModel` back into clean Mermaid `sequenceDiagram` code,
 * preserving any `%% @zd-meta` comments from `originalSource`.
 */
export function serializeSequenceModel(
  model: SequenceDocumentModel,
  originalSource?: string,
): string {
  const lines: string[] = ['sequenceDiagram'];

  if (model.autonumber) {
    lines.push('  autonumber');
  }

  for (const p of model.participants) {
    if (p.alias && p.alias.trim() && p.alias.trim() !== p.id) {
      lines.push(`  ${p.kind} ${p.id} as ${p.alias.trim()}`);
    } else {
      lines.push(`  ${p.kind} ${p.id}`);
    }
  }

  if (model.participants.length > 0 && model.items.length > 0) {
    lines.push('');
  }

  lines.push(...serializeItems(model.items, '  '));

  if (originalSource) {
    const metaLines = extractTrailingMetaComments(originalSource);
    if (metaLines.length > 0) {
      lines.push(...metaLines);
    }
  }

  return lines.join('\n');
}

function refactorItemsParticipant(
  items: readonly SequenceTimelineItem[],
  oldId: string,
  newId: string,
): SequenceTimelineItem[] {
  return items.map((item) => {
    if (item.kind === 'message') {
      return {
        ...item,
        from: item.from === oldId ? newId : item.from,
        to: item.to === oldId ? newId : item.to,
      };
    }
    if (item.kind === 'note') {
      return {
        ...item,
        participantA: item.participantA === oldId ? newId : item.participantA,
        ...(item.participantB !== undefined
          ? { participantB: item.participantB === oldId ? newId : item.participantB }
          : {}),
      };
    }
    return {
      ...item,
      branches: item.branches.map((branch) => ({
        ...branch,
        items: refactorItemsParticipant(branch.items, oldId, newId),
      })),
    };
  });
}

/**
 * Renames a participant's display label/id and refactors all references across the timeline.
 */
export function renameParticipantInModel(
  model: SequenceDocumentModel,
  oldId: string,
  nextLabel: string,
): SequenceDocumentModel {
  const trimmed = nextLabel.trim();
  if (!trimmed) {
    return model;
  }

  const candidateId = sanitizeParticipantId(trimmed);
  const existingConflict = model.participants.some(
    (p) => p.id !== oldId && p.id === candidateId,
  );
  const nextId = existingConflict ? oldId : candidateId;
  const needsAlias = trimmed !== nextId;

  const nextParticipants = model.participants.map((p) => {
    if (p.id !== oldId) {
      return p;
    }
    return {
      id: nextId,
      kind: p.kind,
      ...(needsAlias ? { alias: trimmed } : {}),
    };
  });

  const nextItems =
    nextId !== oldId
      ? refactorItemsParticipant(model.items, oldId, nextId)
      : model.items;

  return {
    ...model,
    participants: nextParticipants,
    items: nextItems,
  };
}
