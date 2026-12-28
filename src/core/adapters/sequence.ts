import {
  DATA_ZD_ID_ATTR,
  DATA_ZD_KIND_ATTR,
  err,
  ok,
  type CanvasMutation,
  type DiagramAdapter,
  type DiagramElement,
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

const SEQUENCE_HEADER_REGEX = /^sequenceDiagram\s*;?\s*$/i;

const SEQUENCE_RESERVED_KEYWORDS = new Set([
  'sequenceDiagram',
  'participant',
  'actor',
  'create',
  'destroy',
  'activate',
  'deactivate',
  'loop',
  'alt',
  'else',
  'opt',
  'par',
  'and',
  'critical',
  'option',
  'break',
  'rect',
  'box',
  'end',
  'Note',
  'note',
  'autonumber',
  'title',
  'links',
  'link',
]);

const PARTICIPANT_DECL_REGEX =
  /^(?:(create)\s+)?(participant|actor)\s+("[^"]+"|[A-Za-z0-9_]+(?:[.-][A-Za-z0-9_]+)*)(?:\s+as\s*(.*))?$/;

const MESSAGE_REGEX =
  /^("[^"]+"|[A-Za-z0-9_]+(?:[.-][A-Za-z0-9_]+)*?)\s*(<<->>|<<-->>|-->>|->>|-->|->|--x|-x|--\)|-\))([+-])?\s*("[^"]+"|[A-Za-z0-9_]+(?:[.-][A-Za-z0-9_]+)*)\s*:\s*(.*)$/;

const BLOCK_OPEN_REGEX = /^(loop|alt|opt|par|critical|break|rect|box)(?:\s+.*)?$/i;
const BLOCK_BRANCH_REGEX = /^(else|and|option)(?:\s+.*)?$/i;

interface ParticipantRecord {
  readonly zdId: string;
  readonly mermaidId: string;
  label: string;
  readonly line: number;
  explicitDeclLineIndices: number[];
  keyword: 'participant' | 'actor';
}

interface MessageRecord {
  readonly zdId: string;
  readonly index: number;
  readonly fromId: string;
  readonly toId: string;
  readonly arrow: string;
  readonly activation: string;
  readonly label: string;
  readonly line: number;
  readonly lineIndex: number;
}

interface InternalSequenceParse {
  readonly parsed: ParsedDiagram;
  readonly headerLineIndex: number;
  readonly participants: ReadonlyMap<string, ParticipantRecord>;
  readonly messages: readonly MessageRecord[];
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function unquoteToken(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"');
  }
  return trimmed;
}

function hasUnbalancedQuotes(text: string): boolean {
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '"' && text[i - 1] !== '\\') {
      inQuotes = !inQuotes;
    }
  }
  return inQuotes;
}

function parseSequenceInternal(
  mermaidSource: string,
): Result<InternalSequenceParse, SyntaxErrorInfo> {
  if (!mermaidSource || mermaidSource.trim() === '') {
    return err({ message: 'Sequence diagram source cannot be empty', line: 1 });
  }

  const lines = mermaidSource.split(/\r?\n/);
  const headerLookup = findHeaderLineIndex(lines);
  if ('error' in headerLookup) {
    return err({ message: headerLookup.error, line: headerLookup.line });
  }
  if (headerLookup.index < 0) {
    return err({ message: 'Sequence diagram source contains no header', line: 1 });
  }

  const headerLineIndex = headerLookup.index;
  const headerLineNum = headerLineIndex + 1;
  const headerCode = stripInlineComment(lines[headerLineIndex] ?? '').trim();

  if (!SEQUENCE_HEADER_REGEX.test(headerCode)) {
    return err({
      message: `Invalid sequence diagram header "${headerCode}". Expected "sequenceDiagram"`,
      line: headerLineNum,
    });
  }

  const participants = new Map<string, ParticipantRecord>();
  const messages: MessageRecord[] = [];
  const blockStack: Array<{ readonly keyword: string; readonly line: number }> = [];

  let inMultilineDirective = false;
  let directiveStartLine = 1;

  const ensureImplicitParticipant = (rawId: string, lineNum: number): string => {
    const cleanId = unquoteToken(rawId);
    if (!participants.has(cleanId)) {
      participants.set(cleanId, {
        zdId: `sequence:participant:${cleanId}`,
        mermaidId: cleanId,
        label: cleanId,
        line: lineNum,
        explicitDeclLineIndices: [],
        keyword: 'participant',
      });
    }
    return cleanId;
  };

  for (let i = headerLineIndex + 1; i < lines.length; i += 1) {
    const rawLine = lines[i] ?? '';
    const lineNum = i + 1;
    const trimmedRaw = rawLine.trim();

    if (inMultilineDirective) {
      if (trimmedRaw.includes('}%%')) {
        inMultilineDirective = false;
      }
      continue;
    }

    if (trimmedRaw === '' || (trimmedRaw.startsWith('%%') && !trimmedRaw.startsWith('%%{'))) {
      continue;
    }

    if (trimmedRaw.startsWith('%%{') && !trimmedRaw.includes('}%%')) {
      inMultilineDirective = true;
      directiveStartLine = lineNum;
      continue;
    }

    const codePart = stripInlineComment(rawLine).trim();
    if (codePart === '') {
      continue;
    }

    if (hasUnbalancedQuotes(codePart)) {
      return err({
        message: 'Unclosed double quote in sequence diagram statement',
        line: lineNum,
      });
    }

    // 1. Block closer `end`
    if (codePart === 'end') {
      if (blockStack.length === 0) {
        return err({
          message: 'Unexpected "end" without an open control block',
          line: lineNum,
        });
      }
      blockStack.pop();
      continue;
    }

    // 2. Block openers (`loop`, `alt`, `opt`, `par`, `critical`, `break`, `rect`, `box`)
    const blockOpenMatch = BLOCK_OPEN_REGEX.exec(codePart);
    if (blockOpenMatch) {
      const kw = (blockOpenMatch[1] ?? '').toLowerCase();
      // Make sure `box` or `loop` isn't part of a message arrow like `loop->>A: hi`
      if (!/(?:<<->>|<<-->>|-->>|->>|-->|->|--x|-x|--\)|-\))/.test(codePart)) {
        blockStack.push({ keyword: kw, line: lineNum });
        continue;
      }
    }

    // 3. Block branch dividers (`else`, `and`, `option`)
    const branchMatch = BLOCK_BRANCH_REGEX.exec(codePart);
    if (branchMatch && !/(?:<<->>|<<-->>|-->>|->>|-->|->|--x|-x|--\)|-\))/.test(codePart)) {
      if (blockStack.length === 0) {
        return err({
          message: `Unexpected "${branchMatch[1] ?? ''}" outside of a control block`,
          line: lineNum,
        });
      }
      continue;
    }

    // 4. Explicit `participant` / `actor` declarations
    if (/^(?:create\s+)?(?:participant|actor)(?:\s|$)/.test(codePart)) {
      const declMatch = PARTICIPANT_DECL_REGEX.exec(codePart);
      if (!declMatch) {
        return err({
          message: `Malformed participant declaration "${codePart}"`,
          line: lineNum,
        });
      }

      const keyword = (declMatch[2] ?? 'participant') as 'participant' | 'actor';
      const rawId = declMatch[3] ?? '';
      const rawAlias = declMatch[4];

      if (rawAlias !== undefined && rawAlias.trim() === '') {
        return err({
          message: `Missing alias after "as" in participant declaration`,
          line: lineNum,
        });
      }

      const cleanId = unquoteToken(rawId);
      const cleanLabel = rawAlias !== undefined ? unquoteToken(rawAlias) : cleanId;

      const existing = participants.get(cleanId);
      if (existing) {
        existing.label = cleanLabel;
        existing.keyword = keyword;
        existing.explicitDeclLineIndices.push(i);
      } else {
        participants.set(cleanId, {
          zdId: `sequence:participant:${cleanId}`,
          mermaidId: cleanId,
          label: cleanLabel,
          line: lineNum,
          explicitDeclLineIndices: [i],
          keyword,
        });
      }
      continue;
    }

    // 5. Standard sequence directives (`autonumber`, `activate`, `deactivate`, `destroy`, `Note`, `title`, `link`, `links`)
    if (/^autonumber(?:\s+\d+(?:\s+\d+)?)?$/i.test(codePart)) {
      continue;
    }
    if (/^(?:activate|deactivate|destroy)\s+(?:"[^"]+"|[A-Za-z0-9_.-]+)$/.test(codePart)) {
      continue;
    }
    if (
      /^Note\s+(?:left\s+of|right\s+of|over)\s+[^:]+:\s*.*$/i.test(codePart) ||
      /^(?:title|accTitle|accDescr)\s*:?\s+.+$/i.test(codePart) ||
      /^(?:link|links)\s+(?:"[^"]+"|[A-Za-z0-9_.-]+)\s*:\s*.+$/i.test(codePart)
    ) {
      continue;
    }

    // 6. Message statement (`From->>To: Label`)
    const msgMatch = MESSAGE_REGEX.exec(codePart);
    if (msgMatch) {
      const fromId = ensureImplicitParticipant(msgMatch[1] ?? '', lineNum);
      const arrow = msgMatch[2] ?? '->>';
      const activation = msgMatch[3] ?? '';
      const toId = ensureImplicitParticipant(msgMatch[4] ?? '', lineNum);
      const msgLabel = (msgMatch[5] ?? '').trim();
      const msgIndex = messages.length;

      messages.push({
        zdId: `sequence:msg:${msgIndex}:${fromId}->${toId}`,
        index: msgIndex,
        fromId,
        toId,
        arrow,
        activation,
        label: msgLabel,
        line: lineNum,
        lineIndex: i,
      });
      continue;
    }

    return err({
      message: `Invalid sequence diagram statement "${codePart}"`,
      line: lineNum,
    });
  }

  if (inMultilineDirective) {
    return err({
      message: 'Unclosed Mermaid directive ("%%{ ... }%%")',
      line: directiveStartLine,
    });
  }

  if (blockStack.length > 0) {
    const unclosed = blockStack[blockStack.length - 1];
    return err({
      message: `Unclosed "${unclosed?.keyword ?? 'block'}" block (missing "end")`,
      line: unclosed?.line ?? headerLineNum,
    });
  }

  if (participants.size === 0 && messages.length === 0) {
    return err({
      message: 'Sequence diagram contains no participants or messages',
      line: headerLineNum,
    });
  }

  const elements: DiagramElement[] = [];

  for (const p of participants.values()) {
    elements.push({
      zdId: p.zdId,
      kind: 'participant',
      mermaidId: p.mermaidId,
      label: p.label,
      line: p.line,
    });
  }

  for (const msg of messages) {
    elements.push({
      zdId: msg.zdId,
      kind: 'message',
      label: msg.label,
      fromZdId: `sequence:participant:${msg.fromId}`,
      toZdId: `sequence:participant:${msg.toId}`,
      line: msg.line,
    });
  }

  return ok({
    parsed: {
      diagramType: 'sequence',
      elements,
      metadata: extractMetadata(mermaidSource),
      cleanSource: stripMetadataComments(mermaidSource),
      rawSource: mermaidSource,
    },
    headerLineIndex,
    participants,
    messages,
  });
}

function generateUniqueParticipantId(
  label: string,
  existingParticipants: ReadonlyMap<string, ParticipantRecord>,
): string {
  const words = label
    .replace(/[^A-Za-z0-9\s]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  let base = words
    .map((w) => (w[0] ? w[0].toUpperCase() + w.slice(1) : ''))
    .join('');

  if (!base || !/^[A-Za-z]/.test(base) || SEQUENCE_RESERVED_KEYWORDS.has(base)) {
    base = 'Actor';
  }
  if (base.length > 24) {
    base = base.slice(0, 24);
  }

  if (base !== 'Actor' && !existingParticipants.has(base)) {
    return base;
  }

  let counter = base === 'Actor' ? 1 : 2;
  while (
    existingParticipants.has(`${base}${counter}`) ||
    SEQUENCE_RESERVED_KEYWORDS.has(`${base}${counter}`)
  ) {
    counter += 1;
  }
  return `${base}${counter}`;
}

function detectSequenceIndent(lines: readonly string[], headerIdx: number): string {
  for (let i = headerIdx + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    if (line.trim() !== '' && !line.trim().startsWith('%%')) {
      const match = /^(\s+)/.exec(line);
      return match?.[1] ?? '  ';
    }
  }
  return '  ';
}

function findInsertionLineBeforeTrailingMeta(lines: readonly string[]): number {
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
 * Sequence Diagram Mermaid adapter (`M1.3`, `R-01`).
 */
export class SequenceAdapter implements DiagramAdapter {
  public readonly type = 'sequence' as const;
  public readonly displayName = 'Sequence Diagram';
  public readonly defaultTemplate = [
    'sequenceDiagram',
    '  participant Client as Client App',
    '  participant API as API Gateway',
    '  participant DB as Database',
    '  Client->>API: POST /login',
    '  API->>DB: Query user',
    '  DB-->>API: User record',
    '  API-->>Client: 200 OK',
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
    const headerCode = stripInlineComment(lines[headerLookup.index] ?? '').trim();
    return SEQUENCE_HEADER_REGEX.test(headerCode);
  }

  public parse(mermaidSource: string): Result<ParsedDiagram, SyntaxErrorInfo> {
    const result = parseSequenceInternal(mermaidSource);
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

    const parsedParticipants = parsed.elements.filter((el) => el.kind === 'participant');
    const parsedMessages = parsed.elements.filter((el) => el.kind === 'message');
    const knownParticipantIds = new Set(
      parsedParticipants.map((p) => p.mermaidId).filter((id): id is string => Boolean(id)),
    );

    // 1. Deterministically match rendered SVG participants (`.actor`, `[name]`, `[data-participant]`)
    const matchedParticipantEls = new Set<SVGElement>();

    const groupContainsOtherParticipant = (groupEl: SVGElement, targetId: string): boolean => {
      const namedDescendants = Array.from(
        groupEl.querySelectorAll<SVGElement>('[name], [data-participant], [data-actor]'),
      );
      for (const desc of namedDescendants) {
        const nameAttr =
          desc.getAttribute('name') ??
          desc.getAttribute('data-participant') ??
          desc.getAttribute('data-actor');
        if (nameAttr && nameAttr !== targetId && knownParticipantIds.has(nameAttr)) {
          return true;
        }
      }
      return false;
    };

    for (const participant of parsedParticipants) {
      const mid = participant.mermaidId;
      if (!mid) {
        continue;
      }

      let chosen: SVGElement | undefined;

      // 1a. Check elements tagged with `[name="<mid>"]`, `[data-participant="<mid>"]`, or `[data-actor="<mid>"]`
      const namedCandidates = Array.from(
        svgRoot.querySelectorAll<SVGElement>('[name], [data-participant], [data-actor]'),
      ).filter((el) => {
        const attrVal =
          el.getAttribute('name') ??
          el.getAttribute('data-participant') ??
          el.getAttribute('data-actor');
        return attrVal === mid;
      });

      // Prefer non-bottom, non-lifeline visual elements or their dedicated `<g>` wrapper
      const sortedNamed = [...namedCandidates].sort((a, b) => {
        const score = (el: SVGElement): number => {
          let s = 0;
          if (el.classList.contains('actor-bottom')) s += 10;
          if (el.tagName.toLowerCase() === 'line') s += 5;
          if (el.classList.contains('actor-top')) s -= 3;
          if (el.tagName.toLowerCase() === 'g') s -= 2;
          return s;
        };
        return score(a) - score(b);
      });

      for (const cand of sortedNamed) {
        if (cand.tagName.toLowerCase() === 'g' && !matchedParticipantEls.has(cand)) {
          chosen = cand;
          break;
        }
        const parentG = cand.parentElement;
        if (
          parentG &&
          parentG instanceof SVGElement &&
          parentG.tagName.toLowerCase() === 'g' &&
          parentG !== (svgRoot as unknown as SVGElement) &&
          !matchedParticipantEls.has(parentG) &&
          !parentG.classList.contains('actor-bottom') &&
          !groupContainsOtherParticipant(parentG, mid)
        ) {
          chosen = parentG;
          break;
        }
        if (!matchedParticipantEls.has(cand)) {
          chosen = cand;
          break;
        }
      }

      // 1b. Check `id` matching `actor-<mid>-123` or `participant-<mid>-123` (ignoring pure numeric `actor0`)
      if (!chosen) {
        const idRegex = new RegExp(
          `^(?:actor|participant|root)[-_]${escapeRegex(mid)}(?:[-_]\\d+)?$`,
        );
        const allGroupsAndActors = Array.from(
          svgRoot.querySelectorAll<SVGElement>('g, rect.actor, .actor'),
        );
        chosen = allGroupsAndActors.find((el) => {
          if (matchedParticipantEls.has(el) || el.classList.contains('actor-bottom')) {
            return false;
          }
          const domId = el.getAttribute('id') ?? '';
          return idRegex.test(domId);
        });
      }

      // 1c. Fallback by rendered text matching `participant.label` or `participant.mermaidId`
      if (!chosen) {
        const actorGroups = Array.from(
          svgRoot.querySelectorAll<SVGElement>('g.actor, g.actor-man, g'),
        ).filter(
          (g) =>
            !matchedParticipantEls.has(g) &&
            !g.classList.contains('actor-bottom') &&
            g.querySelector('.actor, rect, circle') !== null &&
            g.querySelectorAll('rect.actor, circle.actor-man').length <= 1,
        );

        chosen = actorGroups.find((g) => {
          const text = (g.textContent ?? '').trim();
          return text === participant.label || text === mid;
        });

        if (!chosen) {
          const actorBoxes = Array.from(
            svgRoot.querySelectorAll<SVGElement>(
              'rect.actor:not(.actor-bottom), text.actor:not(.actor-bottom)',
            ),
          ).filter((el) => !matchedParticipantEls.has(el));

          chosen = actorBoxes.find((el) => {
            const txt = (el.textContent ?? '').trim();
            return txt !== '' && (txt === participant.label || txt === mid);
          });
        }
      }

      // 1d. Final fallback: first unmatched top `.actor` rect/group in DOM order
      if (!chosen) {
        const topActors = Array.from(
          svgRoot.querySelectorAll<SVGElement>(
            'g.actor:not(.actor-bottom), rect.actor.actor-top, rect.actor:not(.actor-bottom)',
          ),
        );
        chosen = topActors.find((el) => !matchedParticipantEls.has(el));
      }

      if (chosen) {
        matchedParticipantEls.add(chosen);
        chosen.setAttribute(DATA_ZD_ID_ATTR, participant.zdId);
        chosen.setAttribute(DATA_ZD_KIND_ATTR, participant.kind);
        annotated.set(participant.zdId, chosen);
      }
    }

    // 2. Deterministically match rendered SVG messages (`.messageLine0`, `.messageLine1`, `g.message`, `.messageText`)
    const rawMessageLines = Array.from(
      svgRoot.querySelectorAll<SVGElement>('.messageLine0, .messageLine1'),
    );

    const messageTargets: SVGElement[] = [];
    if (rawMessageLines.length > 0) {
      for (const lineEl of rawMessageLines) {
        const parent = lineEl.parentElement;
        if (
          parent &&
          parent instanceof SVGElement &&
          parent.tagName.toLowerCase() === 'g' &&
          /\bmessage/i.test(parent.getAttribute('class') ?? '') &&
          parent.querySelectorAll('.messageLine0, .messageLine1').length === 1
        ) {
          messageTargets.push(parent);
        } else {
          messageTargets.push(lineEl);
        }
      }
    } else {
      const groupFallbacks = Array.from(
        svgRoot.querySelectorAll<SVGElement>('g.message, g.messageGroup, path.messageLine, line.messageLine'),
      );
      if (groupFallbacks.length > 0) {
        messageTargets.push(...groupFallbacks);
      } else {
        messageTargets.push(
          ...Array.from(svgRoot.querySelectorAll<SVGElement>('.messageText')),
        );
      }
    }

    for (let i = 0; i < parsedMessages.length; i += 1) {
      const msg = parsedMessages[i];
      const svgEl = messageTargets[i];
      if (msg && svgEl) {
        svgEl.setAttribute(DATA_ZD_ID_ATTR, msg.zdId);
        svgEl.setAttribute(DATA_ZD_KIND_ATTR, msg.kind);
        annotated.set(msg.zdId, svgEl);
      }
    }

    return annotated;
  }

  public applyMutation(
    mermaidSource: string,
    mutation: CanvasMutation,
  ): Result<string, SyntaxErrorInfo> {
    const internalResult = parseSequenceInternal(mermaidSource);
    if (!internalResult.ok) {
      return internalResult;
    }

    const { parsed, headerLineIndex, participants, messages } = internalResult.value;
    const lineEnding = mermaidSource.includes('\r\n') ? '\r\n' : '\n';
    const lines = mermaidSource.split(/\r?\n/);
    const indent = detectSequenceIndent(lines, headerLineIndex);

    if (mutation.type === 'add-connected-node') {
      const fromParticipant = parsed.elements.find(
        (el) => el.zdId === mutation.fromZdId && el.kind === 'participant',
      );
      if (!fromParticipant || !fromParticipant.mermaidId) {
        return err({
          message: `Source participant "${mutation.fromZdId}" not found in sequence diagram`,
        });
      }

      if (mutation.targetZdId) {
        const targetParticipant = parsed.elements.find(
          (el) => el.zdId === mutation.targetZdId && el.kind === 'participant',
        );
        if (!targetParticipant || !targetParticipant.mermaidId) {
          return err({
            message: `Target participant "${mutation.targetZdId}" not found in sequence diagram`,
          });
        }

        const msgText = (mutation.edgeLabel ?? mutation.label).trim() || 'Message';
        const insertAt = findInsertionLineBeforeTrailingMeta(lines);
        const msgLine = `${indent}${fromParticipant.mermaidId}->>${targetParticipant.mermaidId}: ${msgText}`;
        const updatedLines = [
          ...lines.slice(0, insertAt),
          msgLine,
          ...lines.slice(insertAt),
        ];
        return ok(updatedLines.join(lineEnding));
      }

      // Create new participant + message from `fromParticipant`
      const newId = generateUniqueParticipantId(mutation.label, participants);
      const cleanAlias = mutation.label.trim();
      const declLine =
        cleanAlias && cleanAlias !== newId
          ? `${indent}participant ${newId} as ${cleanAlias}`
          : `${indent}participant ${newId}`;

      let lastDeclIdx = headerLineIndex;
      for (const p of participants.values()) {
        for (const idx of p.explicitDeclLineIndices) {
          if (idx > lastDeclIdx) {
            lastDeclIdx = idx;
          }
        }
      }

      const withDecl = [
        ...lines.slice(0, lastDeclIdx + 1),
        declLine,
        ...lines.slice(lastDeclIdx + 1),
      ];

      const msgText = (mutation.edgeLabel ?? '').trim() || 'Request';
      const msgInsertAt = findInsertionLineBeforeTrailingMeta(withDecl);
      const msgLine = `${indent}${fromParticipant.mermaidId}->>${newId}: ${msgText}`;
      const finalLines = [
        ...withDecl.slice(0, msgInsertAt),
        msgLine,
        ...withDecl.slice(msgInsertAt),
      ];

      return ok(finalLines.join(lineEnding));
    }

    if (mutation.type === 'update-label') {
      const target = parsed.elements.find((el) => el.zdId === mutation.zdId);
      if (!target) {
        return err({
          message: `Element "${mutation.zdId}" not found in sequence diagram`,
        });
      }

      if (target.kind === 'participant' && target.mermaidId) {
        const record = participants.get(target.mermaidId);
        if (!record) {
          return err({
            message: `Participant "${target.mermaidId}" not found`,
          });
        }

        const newAlias = mutation.label.trim() || record.mermaidId;
        if (record.explicitDeclLineIndices.length > 0) {
          const declIdx = record.explicitDeclLineIndices[0]!;
          const existingIndent = /^(\s*)/.exec(lines[declIdx] ?? '')?.[1] ?? indent;
          lines[declIdx] = `${existingIndent}${record.keyword} ${record.mermaidId} as ${newAlias}`;
          return ok(lines.join(lineEnding));
        }

        // Participant was implicit: insert explicit declaration right after last explicit decl or header
        let lastDeclIdx = headerLineIndex;
        for (const p of participants.values()) {
          for (const idx of p.explicitDeclLineIndices) {
            if (idx > lastDeclIdx) {
              lastDeclIdx = idx;
            }
          }
        }
        const declLine = `${indent}participant ${record.mermaidId} as ${newAlias}`;
        const updatedLines = [
          ...lines.slice(0, lastDeclIdx + 1),
          declLine,
          ...lines.slice(lastDeclIdx + 1),
        ];
        return ok(updatedLines.join(lineEnding));
      }

      if (target.kind === 'message') {
        const msgRecord = messages.find((m) => m.zdId === target.zdId);
        if (!msgRecord) {
          return err({
            message: `Message "${mutation.zdId}" not found in sequence diagram`,
          });
        }
        const existingIndent = /^(\s*)/.exec(lines[msgRecord.lineIndex] ?? '')?.[1] ?? indent;
        lines[msgRecord.lineIndex] =
          `${existingIndent}${msgRecord.fromId}${msgRecord.arrow}${msgRecord.activation}${msgRecord.toId}: ${mutation.label.trim()}`;
        return ok(lines.join(lineEnding));
      }

      return err({ message: `Unsupported element kind "${target.kind}" for update-label` });
    }

    if (mutation.type === 'delete-element') {
      const target = parsed.elements.find((el) => el.zdId === mutation.zdId);
      if (!target) {
        return err({
          message: `Element "${mutation.zdId}" not found in sequence diagram`,
        });
      }

      if (target.kind === 'participant' && target.mermaidId) {
        const deletedId = target.mermaidId;
        const record = participants.get(deletedId);
        const linesToDelete = new Set<number>(record?.explicitDeclLineIndices ?? []);

        for (const msg of messages) {
          if (msg.fromId === deletedId || msg.toId === deletedId) {
            linesToDelete.add(msg.lineIndex);
          }
        }

        // Also remove single-actor `activate`, `deactivate`, `destroy`, `Note ... of <id>` lines
        const singleLifecycleRegex = new RegExp(
          `^(?:activate|deactivate|destroy)\\s+(?:"${escapeRegex(deletedId)}"|${escapeRegex(deletedId)})$`,
        );
        const singleNoteRegex = new RegExp(
          `^Note\\s+(?:left\\s+of|right\\s+of|over)\\s+(?:"${escapeRegex(deletedId)}"|${escapeRegex(deletedId)})\\s*:`,
          'i',
        );

        for (let i = headerLineIndex + 1; i < lines.length; i += 1) {
          const code = stripInlineComment(lines[i] ?? '').trim();
          if (singleLifecycleRegex.test(code) || singleNoteRegex.test(code)) {
            linesToDelete.add(i);
          }
        }

        // Ensure implicit surviving participants do not vanish if all their messages were with `deletedId`
        const survivingMsgParticipants = new Set<string>();
        for (const msg of messages) {
          if (!linesToDelete.has(msg.lineIndex)) {
            survivingMsgParticipants.add(msg.fromId);
            survivingMsgParticipants.add(msg.toId);
          }
        }

        const preservedImplicitDecls: string[] = [];
        for (const p of participants.values()) {
          if (
            p.mermaidId !== deletedId &&
            p.explicitDeclLineIndices.length === 0 &&
            !survivingMsgParticipants.has(p.mermaidId)
          ) {
            preservedImplicitDecls.push(
              p.label !== p.mermaidId
                ? `${indent}participant ${p.mermaidId} as ${p.label}`
                : `${indent}participant ${p.mermaidId}`,
            );
          }
        }

        const keptLines: string[] = [];
        for (let i = 0; i < lines.length; i += 1) {
          if (linesToDelete.has(i)) {
            continue;
          }
          keptLines.push(lines[i] ?? '');
          if (i === headerLineIndex && preservedImplicitDecls.length > 0) {
            keptLines.push(...preservedImplicitDecls);
          }
        }

        return ok(keptLines.join(lineEnding));
      }

      if (target.kind === 'message') {
        const msgRecord = messages.find((m) => m.zdId === target.zdId);
        if (!msgRecord) {
          return err({
            message: `Message "${mutation.zdId}" not found in sequence diagram`,
          });
        }

        const remainingParticipantRefs = new Set<string>();
        for (const m of messages) {
          if (m.zdId !== msgRecord.zdId) {
            remainingParticipantRefs.add(m.fromId);
            remainingParticipantRefs.add(m.toId);
          }
        }

        const implicitEndpointsToPreserve: string[] = [];
        for (const endpointId of new Set([msgRecord.fromId, msgRecord.toId])) {
          const rec = participants.get(endpointId);
          if (
            rec &&
            rec.explicitDeclLineIndices.length === 0 &&
            !remainingParticipantRefs.has(endpointId)
          ) {
            implicitEndpointsToPreserve.push(
              rec.label !== rec.mermaidId
                ? `${indent}participant ${rec.mermaidId} as ${rec.label}`
                : `${indent}participant ${rec.mermaidId}`,
            );
          }
        }

        const keptLines: string[] = [];
        for (let i = 0; i < lines.length; i += 1) {
          if (i === msgRecord.lineIndex) {
            continue;
          }
          keptLines.push(lines[i] ?? '');
          if (i === headerLineIndex && implicitEndpointsToPreserve.length > 0) {
            keptLines.push(...implicitEndpointsToPreserve);
          }
        }

        return ok(keptLines.join(lineEnding));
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

export const sequenceAdapter = new SequenceAdapter();
