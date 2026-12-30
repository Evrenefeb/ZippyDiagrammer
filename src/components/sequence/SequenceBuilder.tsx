import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Layers,
  MessageSquare,
  Plus,
  Square,
  StickyNote,
  User,
  X,
} from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import { useI18n } from '@/i18n';
import {
  getParticipantDisplayName,
  nextSequenceUid,
  parseSequenceModel,
  renameParticipantInModel,
  SEQUENCE_FRAGMENT_OPTIONS,
  serializeSequenceModel,
  type SequenceActivation,
  type SequenceArrowKind,
  type SequenceDocumentModel,
  type SequenceFragmentItem,
  type SequenceFragmentKind,
  type SequenceMessageItem,
  type SequenceNoteItem,
  type SequenceNotePlacement,
  type SequenceParticipantItem,
  type SequenceParticipantKind,
  type SequenceTimelineItem,
} from './sequenceModel';

export interface SequenceBuilderProps {
  readonly store?: BoundDiagramStore;
  readonly className?: string;
}

function BufferedTextInput({
  value,
  placeholder,
  ariaLabel,
  onCommit,
  className = '',
}: {
  readonly value: string;
  readonly placeholder?: string;
  readonly ariaLabel: string;
  readonly onCommit: (next: string) => void;
  readonly className?: string;
}) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  const displayValue = focused ? draft : value;

  return (
    <input
      type="text"
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={displayValue}
      onFocus={() => {
        setDraft(value);
        setFocused(true);
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        setFocused(false);
        if (draft !== value) {
          onCommit(draft);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          setDraft(value);
          setFocused(false);
          e.currentTarget.blur();
        }
      }}
      className={className}
    />
  );
}

function ParticipantCard({
  participant,
  index,
  total,
  onMove,
  onChangeKind,
  onRename,
  onDelete,
}: {
  readonly participant: SequenceParticipantItem;
  readonly index: number;
  readonly total: number;
  readonly onMove: (direction: -1 | 1) => void;
  readonly onChangeKind: (kind: SequenceParticipantKind) => void;
  readonly onRename: (nextLabel: string) => void;
  readonly onDelete: () => void;
}) {
  const { t } = useI18n();
  const SE = t.sequenceEditor;
  const displayName = getParticipantDisplayName(participant);
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(displayName);

  const commitRename = () => {
    setEditing(false);
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== displayName) {
      onRename(trimmed);
    }
  };

  return (
    <div
      data-testid={`seq-participant-card-${index}`}
      className="flex min-w-[168px] shrink-0 flex-col gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/90 p-2.5 text-xs text-slate-100 shadow-sm transition hover:border-slate-600"
    >
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label={SE.moveLeftAria}
            disabled={index === 0}
            onClick={() => onMove(-1)}
            className="rounded p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30"
          >
            <ArrowLeft className="h-3 w-3" />
          </button>
          <button
            type="button"
            aria-label={SE.moveRightAria}
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            className="rounded p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30"
          >
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        <button
          type="button"
          aria-label={`${displayName} ${SE.deleteParticipantAriaSuffix}`}
          disabled={total <= 1}
          onClick={onDelete}
          className="rounded p-1 text-slate-400 transition hover:bg-rose-950/70 hover:text-rose-300 disabled:opacity-30"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-sky-500/15 text-sky-300">
          {participant.kind === 'actor' ? (
            <User className="h-3.5 w-3.5" />
          ) : (
            <Square className="h-3.5 w-3.5" />
          )}
        </span>

        {editing ? (
          <input
            type="text"
            autoFocus
            aria-label={SE.editParticipantNameAria}
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitRename();
              } else if (e.key === 'Escape') {
                setEditing(false);
                setDraftName(displayName);
              }
            }}
            className="min-w-0 flex-1 rounded border border-sky-500 bg-slate-950 px-1.5 py-0.5 text-xs font-medium text-slate-100 outline-none"
          />
        ) : (
          <button
            type="button"
            title={SE.doubleClickRenameTitle}
            onDoubleClick={() => {
              setDraftName(displayName);
              setEditing(true);
            }}
            className="min-w-0 flex-1 truncate rounded px-1 py-0.5 text-left text-xs font-semibold text-slate-100 hover:bg-slate-800/80"
          >
            {displayName}
          </button>
        )}
      </div>

      <select
        aria-label={`${displayName} ${SE.participantKindAriaSuffix}`}
        value={participant.kind}
        onChange={(e) =>
          onChangeKind(e.target.value as SequenceParticipantKind)
        }
        className="w-full rounded-md border border-slate-700/80 bg-slate-950 px-2 py-1 text-[11px] text-slate-300 focus:border-sky-500 focus:outline-none"
      >
        <option value="participant">{SE.participantOption}</option>
        <option value="actor">{SE.actorOption}</option>
      </select>
    </div>
  );
}

interface TimelineListProps {
  readonly items: readonly SequenceTimelineItem[];
  readonly participants: readonly SequenceParticipantItem[];
  readonly onChangeItems: (nextItems: readonly SequenceTimelineItem[]) => void;
  readonly depth?: number;
}

function TimelineList({
  items,
  participants,
  onChangeItems,
  depth = 0,
}: TimelineListProps) {
  const { t } = useI18n();
  const SE = t.sequenceEditor;
  const arrowOptions: ReadonlyArray<{
    readonly value: SequenceArrowKind;
    readonly label: string;
  }> = [
    { value: '->>', label: SE.arrows.solidArrow },
    { value: '-->>', label: SE.arrows.dottedArrow },
    { value: '->', label: SE.arrows.solidLine },
    { value: '-->', label: SE.arrows.dottedLine },
    { value: '-x', label: SE.arrows.solidCross },
    { value: '--x', label: SE.arrows.dottedCross },
    { value: '-)', label: SE.arrows.solidOpen },
    { value: '--)', label: SE.arrows.dottedOpen },
  ];

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= items.length) {
      return;
    }
    const copy = [...items];
    const current = copy[idx];
    const other = copy[target];
    if (!current || !other) {
      return;
    }
    copy[idx] = other;
    copy[target] = current;
    onChangeItems(copy);
  };

  const replaceItem = (idx: number, nextItem: SequenceTimelineItem) => {
    const copy = [...items];
    copy[idx] = nextItem;
    onChangeItems(copy);
  };

  const removeItem = (idx: number) => {
    onChangeItems(items.filter((_, i) => i !== idx));
  };

  const makeDefaultMessage = (): SequenceMessageItem => {
    const from = participants[0]?.id ?? 'Alice';
    const to = participants[1]?.id ?? from;
    return {
      kind: 'message',
      uid: nextSequenceUid('msg'),
      from,
      to,
      arrow: '->>',
      activation: 'none',
      text: 'Request',
    };
  };

  const makeDefaultNote = (): SequenceNoteItem => ({
    kind: 'note',
    uid: nextSequenceUid('note'),
    placement: 'over',
    participantA: participants[0]?.id ?? 'Alice',
    text: 'Note',
  });

  const makeDefaultFragment = (): SequenceFragmentItem => ({
    kind: 'fragment',
    uid: nextSequenceUid('frag'),
    fragmentKind: 'alt',
    branches: [
      {
        uid: nextSequenceUid('branch'),
        keyword: 'alt',
        label: 'condition',
        items: [],
      },
    ],
  });

  return (
    <div className="flex flex-col gap-2">
      {items.map((item, idx) => {
        if (item.kind === 'message') {
          return (
            <div
              key={item.uid}
              data-testid={`seq-msg-row-${depth}-${idx}`}
              className="flex flex-wrap items-center gap-1.5 rounded-xl border border-indigo-500/30 bg-slate-900/90 p-2 text-xs shadow-sm"
            >
              <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wide text-indigo-300">
                {SE.msgBadge}
              </span>

              <select
                aria-label={SE.senderAria}
                value={item.from}
                onChange={(e) =>
                  replaceItem(idx, { ...item, from: e.target.value })
                }
                className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                {participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {getParticipantDisplayName(p)}
                  </option>
                ))}
              </select>

              <select
                aria-label={SE.arrowKindAria}
                value={item.arrow}
                onChange={(e) =>
                  replaceItem(idx, {
                    ...item,
                    arrow: e.target.value as SequenceArrowKind,
                  })
                }
                className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-sky-300 focus:border-indigo-500 focus:outline-none"
              >
                {arrowOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                aria-label={SE.receiverAria}
                value={item.to}
                onChange={(e) =>
                  replaceItem(idx, { ...item, to: e.target.value })
                }
                className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                {participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {getParticipantDisplayName(p)}
                  </option>
                ))}
              </select>

              <select
                aria-label={SE.activationAria}
                value={item.activation}
                onChange={(e) =>
                  replaceItem(idx, {
                    ...item,
                    activation: e.target.value as SequenceActivation,
                  })
                }
                className="rounded-md border border-slate-700 bg-slate-950 px-1.5 py-1 text-[11px] text-slate-300 focus:border-indigo-500 focus:outline-none"
              >
                <option value="none">—</option>
                <option value="activate">{SE.activateOption}</option>
                <option value="deactivate">{SE.deactivateOption}</option>
              </select>

              <BufferedTextInput
                ariaLabel={SE.messagePlaceholder}
                placeholder={SE.messagePlaceholder}
                value={item.text}
                onCommit={(nextText) =>
                  replaceItem(idx, { ...item, text: nextText })
                }
                className="min-w-[120px] flex-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 placeholder:text-slate-600 focus:border-indigo-500 focus:outline-none"
              />

              <div className="ml-auto flex items-center gap-0.5">
                <button
                  type="button"
                  aria-label={SE.moveUpAria}
                  disabled={idx === 0}
                  onClick={() => moveItem(idx, -1)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={SE.moveDownAria}
                  disabled={idx === items.length - 1}
                  onClick={() => moveItem(idx, 1)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={SE.deleteItemAria}
                  onClick={() => removeItem(idx)}
                  className="rounded p-1 text-slate-400 hover:bg-rose-950/70 hover:text-rose-300"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>
          );
        }

        if (item.kind === 'note') {
          return (
            <div
              key={item.uid}
              data-testid={`seq-note-row-${depth}-${idx}`}
              className="flex flex-wrap items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-slate-900/90 p-2 text-xs shadow-sm"
            >
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wide text-emerald-300">
                {SE.noteBadge}
              </span>

              <select
                aria-label={SE.notePlacementAria}
                value={item.placement}
                onChange={(e) => {
                  const placement = e.target.value as SequenceNotePlacement;
                  replaceItem(idx, {
                    ...item,
                    placement,
                    ...(placement !== 'over' ? { participantB: undefined } : {}),
                  });
                }}
                className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="over">{SE.noteOver}</option>
                <option value="left of">{SE.noteLeftOf}</option>
                <option value="right of">{SE.noteRightOf}</option>
              </select>

              <select
                aria-label={SE.primaryParticipantAria}
                value={item.participantA}
                onChange={(e) =>
                  replaceItem(idx, { ...item, participantA: e.target.value })
                }
                className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                {participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {getParticipantDisplayName(p)}
                  </option>
                ))}
              </select>

              {item.placement === 'over' && (
                <select
                  aria-label={SE.secondaryParticipantAria}
                  value={item.participantB ?? ''}
                  onChange={(e) =>
                    replaceItem(idx, {
                      ...item,
                      participantB: e.target.value || undefined,
                    })
                  }
                  className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-300 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">{SE.singleParticipantOption}</option>
                  {participants.map((p) => (
                    <option key={p.id} value={p.id}>
                      {getParticipantDisplayName(p)}
                    </option>
                  ))}
                </select>
              )}

              <BufferedTextInput
                ariaLabel={SE.notePlaceholder}
                placeholder={SE.notePlaceholder}
                value={item.text}
                onCommit={(nextText) =>
                  replaceItem(idx, { ...item, text: nextText })
                }
                className="min-w-[120px] flex-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
              />

              <div className="ml-auto flex items-center gap-0.5">
                <button
                  type="button"
                  aria-label={SE.moveUpAria}
                  disabled={idx === 0}
                  onClick={() => moveItem(idx, -1)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={SE.moveDownAria}
                  disabled={idx === items.length - 1}
                  onClick={() => moveItem(idx, 1)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={SE.deleteItemAria}
                  onClick={() => removeItem(idx)}
                  className="rounded p-1 text-slate-400 hover:bg-rose-950/70 hover:text-rose-300"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>
          );
        }

        const fragMeta = SEQUENCE_FRAGMENT_OPTIONS.find(
          (o) => o.value === item.fragmentKind,
        );

        return (
          <div
            key={item.uid}
            data-testid={`seq-frag-row-${depth}-${idx}`}
            className="flex flex-col gap-2 rounded-xl border border-amber-500/35 bg-amber-950/15 p-2.5 text-xs shadow-sm"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wide text-amber-300">
                {SE.fragBadge}
              </span>

              <select
                aria-label={SE.fragmentKindAria}
                value={item.fragmentKind}
                onChange={(e) => {
                  const nextKind = e.target.value as SequenceFragmentKind;
                  const nextMeta = SEQUENCE_FRAGMENT_OPTIONS.find(
                    (o) => o.value === nextKind,
                  );
                  const nextBranches = item.branches.map((b, bIdx) => ({
                    ...b,
                    keyword:
                      bIdx === 0
                        ? nextKind
                        : (nextMeta?.branchKeyword ?? b.keyword),
                  }));
                  replaceItem(idx, {
                    ...item,
                    fragmentKind: nextKind,
                    branches: nextMeta?.branchKeyword
                      ? nextBranches
                      : nextBranches.slice(0, 1),
                  });
                }}
                className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-amber-200 focus:border-amber-500 focus:outline-none"
              >
                {SEQUENCE_FRAGMENT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <BufferedTextInput
                ariaLabel={SE.conditionPlaceholder}
                placeholder={SE.conditionPlaceholder}
                value={item.branches[0]?.label ?? ''}
                onCommit={(nextLabel) => {
                  const nextBranches = item.branches.map((b, bIdx) =>
                    bIdx === 0 ? { ...b, label: nextLabel } : b,
                  );
                  replaceItem(idx, { ...item, branches: nextBranches });
                }}
                className="min-w-[120px] flex-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-500 focus:outline-none"
              />

              <div className="ml-auto flex items-center gap-0.5">
                <button
                  type="button"
                  aria-label={SE.moveUpAria}
                  disabled={idx === 0}
                  onClick={() => moveItem(idx, -1)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={SE.moveDownAria}
                  disabled={idx === items.length - 1}
                  onClick={() => moveItem(idx, 1)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={SE.deleteItemAria}
                  onClick={() => removeItem(idx)}
                  className="rounded p-1 text-slate-400 hover:bg-rose-950/70 hover:text-rose-300"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>

            {item.branches.map((branch, bIdx) => (
              <div
                key={branch.uid}
                className="flex flex-col gap-2 border-l-2 border-amber-500/35 pl-3"
              >
                {bIdx > 0 && (
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                      {branch.keyword}
                    </span>
                    <BufferedTextInput
                      ariaLabel={`${branch.keyword} ${SE.branchConditionPlaceholder}`}
                      placeholder={SE.branchConditionPlaceholder}
                      value={branch.label}
                      onCommit={(nextLabel) => {
                        const nextBranches = item.branches.map((b, i) =>
                          i === bIdx ? { ...b, label: nextLabel } : b,
                        );
                        replaceItem(idx, { ...item, branches: nextBranches });
                      }}
                      className="min-w-[100px] flex-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label={SE.deleteItemAria}
                      onClick={() => {
                        const nextBranches = item.branches.filter(
                          (_, i) => i !== bIdx,
                        );
                        replaceItem(idx, { ...item, branches: nextBranches });
                      }}
                      className="rounded p-1 text-slate-400 hover:bg-rose-950/70 hover:text-rose-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}

                <TimelineList
                  items={branch.items}
                  participants={participants}
                  depth={depth + 1}
                  onChangeItems={(nextBranchItems) => {
                    const nextBranches = item.branches.map((b, i) =>
                      i === bIdx ? { ...b, items: nextBranchItems } : b,
                    );
                    replaceItem(idx, { ...item, branches: nextBranches });
                  }}
                />

                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      const nextBranches = item.branches.map((b, i) =>
                        i === bIdx
                          ? { ...b, items: [...b.items, makeDefaultMessage()] }
                          : b,
                      );
                      replaceItem(idx, { ...item, branches: nextBranches });
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900 px-2 py-0.5 text-[11px] text-indigo-300 hover:border-indigo-500/60 hover:bg-indigo-950/40"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{SE.inlineMessageBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextBranches = item.branches.map((b, i) =>
                        i === bIdx
                          ? { ...b, items: [...b.items, makeDefaultNote()] }
                          : b,
                      );
                      replaceItem(idx, { ...item, branches: nextBranches });
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900 px-2 py-0.5 text-[11px] text-emerald-300 hover:border-emerald-500/60 hover:bg-emerald-950/40"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{SE.inlineNoteBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextBranches = item.branches.map((b, i) =>
                        i === bIdx
                          ? { ...b, items: [...b.items, makeDefaultFragment()] }
                          : b,
                      );
                      replaceItem(idx, { ...item, branches: nextBranches });
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900 px-2 py-0.5 text-[11px] text-amber-300 hover:border-amber-500/60 hover:bg-amber-950/40"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{SE.inlineFragmentBtn}</span>
                  </button>
                </div>
              </div>
            ))}

            {fragMeta?.branchKeyword && (
              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    const nextBranches = [
                      ...item.branches,
                      {
                        uid: nextSequenceUid('branch'),
                        keyword: fragMeta.branchKeyword!,
                        label: '',
                        items: [],
                      },
                    ];
                    replaceItem(idx, { ...item, branches: nextBranches });
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-950/40 px-2 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-950/80"
                >
                  <span>
                    {SE.addBranchPrefix} {fragMeta.branchKeyword} {SE.addBranchSuffix}
                  </span>
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function SequenceBuilder({
  store = useDiagramStore,
  className = '',
}: SequenceBuilderProps) {
  const mermaidSource = store((s) => s.mermaidSource);
  const setMermaidSource = store((s) => s.setMermaidSource);
  const { t } = useI18n();
  const SE = t.sequenceEditor;

  const model = useMemo(
    () => parseSequenceModel(mermaidSource),
    [mermaidSource],
  );

  const commitModel = (nextModel: SequenceDocumentModel) => {
    const serialized = serializeSequenceModel(nextModel, mermaidSource);
    setMermaidSource(serialized, 'canvas');
  };

  const handleAddParticipant = (kind: SequenceParticipantKind) => {
    const base = kind === 'actor' ? 'Actor' : 'Service';
    let suffix = model.participants.length + 1;
    let id = `${base}${suffix}`;
    const existing = new Set(model.participants.map((p) => p.id));
    while (existing.has(id)) {
      suffix += 1;
      id = `${base}${suffix}`;
    }
    commitModel({
      ...model,
      participants: [...model.participants, { id, kind }],
    });
  };

  const handleMoveParticipant = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= model.participants.length) {
      return;
    }
    const next = [...model.participants];
    const current = next[index];
    const other = next[target];
    if (!current || !other) {
      return;
    }
    next[index] = other;
    next[target] = current;
    commitModel({ ...model, participants: next });
  };

  const handleDeleteParticipant = (id: string) => {
    if (model.participants.length <= 1) {
      return;
    }
    commitModel({
      ...model,
      participants: model.participants.filter((p) => p.id !== id),
    });
  };

  const handleAddRootMessage = () => {
    const from = model.participants[0]?.id ?? 'Alice';
    const to = model.participants[1]?.id ?? from;
    const nextMsg: SequenceMessageItem = {
      kind: 'message',
      uid: nextSequenceUid('msg'),
      from,
      to,
      arrow: '->>',
      activation: 'none',
      text: 'Request',
    };
    commitModel({ ...model, items: [...model.items, nextMsg] });
  };

  const handleAddRootNote = () => {
    const nextNote: SequenceNoteItem = {
      kind: 'note',
      uid: nextSequenceUid('note'),
      placement: 'over',
      participantA: model.participants[0]?.id ?? 'Alice',
      text: 'Note',
    };
    commitModel({ ...model, items: [...model.items, nextNote] });
  };

  const handleAddRootFragment = () => {
    const nextFrag: SequenceFragmentItem = {
      kind: 'fragment',
      uid: nextSequenceUid('frag'),
      fragmentKind: 'alt',
      branches: [
        {
          uid: nextSequenceUid('branch'),
          keyword: 'alt',
          label: 'condition',
          items: [],
        },
      ],
    };
    commitModel({ ...model, items: [...model.items, nextFrag] });
  };

  return (
    <div
      data-testid="sequence-builder"
      className={`flex h-full flex-col gap-4 overflow-y-auto bg-slate-950 p-4 text-slate-100 ${className}`.trim()}
    >
      {/* PARTICIPANTS SECTION */}
      <section className="flex flex-col gap-2.5 rounded-xl border border-slate-800 bg-slate-900/40 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              {SE.participantsHeading}
            </h2>
            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
              {model.participants.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={model.autonumber}
                onChange={(e) =>
                  commitModel({ ...model, autonumber: e.target.checked })
                }
                className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950 text-sky-500 focus:ring-sky-500"
              />
              <span className="font-mono text-[11px]">{SE.autonumber}</span>
            </label>

            <button
              type="button"
              data-testid="seq-add-participant-btn"
              onClick={() => handleAddParticipant('participant')}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:border-sky-500/60 hover:bg-slate-800"
            >
              <Plus className="h-3 w-3 text-sky-400" />
              <span>{SE.addParticipant}</span>
            </button>

            <button
              type="button"
              data-testid="seq-add-actor-btn"
              onClick={() => handleAddParticipant('actor')}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:border-sky-500/60 hover:bg-slate-800"
            >
              <Plus className="h-3 w-3 text-sky-400" />
              <span>{SE.addActor}</span>
            </button>
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {model.participants.map((p, idx) => (
            <ParticipantCard
              key={p.id}
              participant={p}
              index={idx}
              total={model.participants.length}
              onMove={(dir) => handleMoveParticipant(idx, dir)}
              onChangeKind={(kind) =>
                commitModel({
                  ...model,
                  participants: model.participants.map((item, i) =>
                    i === idx ? { ...item, kind } : item,
                  ),
                })
              }
              onRename={(nextLabel) =>
                commitModel(renameParticipantInModel(model, p.id, nextLabel))
              }
              onDelete={() => handleDeleteParticipant(p.id)}
            />
          ))}
        </div>
        <p className="text-[11px] text-slate-500">{SE.participantTip}</p>
      </section>

      {/* TIMELINE SECTION */}
      <section className="flex flex-1 flex-col gap-2.5 rounded-xl border border-slate-800 bg-slate-900/40 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              {SE.timelineHeading}
            </h2>
            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
              {model.items.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid="seq-add-message-btn"
              onClick={handleAddRootMessage}
              className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white shadow-sm transition hover:bg-indigo-500"
            >
              <MessageSquare className="h-3 w-3" />
              <span>{SE.addMessageBtn}</span>
            </button>

            <button
              type="button"
              data-testid="seq-add-note-btn"
              onClick={handleAddRootNote}
              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-950/50 px-2.5 py-1 text-[11px] font-medium text-emerald-200 transition hover:bg-emerald-950/90"
            >
              <StickyNote className="h-3 w-3" />
              <span>{SE.addNoteBtn}</span>
            </button>

            <button
              type="button"
              data-testid="seq-add-fragment-btn"
              onClick={handleAddRootFragment}
              className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-950/50 px-2.5 py-1 text-[11px] font-medium text-amber-200 transition hover:bg-amber-950/90"
            >
              <Layers className="h-3 w-3" />
              <span>{SE.addFragmentBtn}</span>
            </button>
          </div>
        </div>

        {model.items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 py-10 text-center text-xs text-slate-500">
            {SE.emptyTimeline}
          </div>
        ) : (
          <TimelineList
            items={model.items}
            participants={model.participants}
            onChangeItems={(nextItems) =>
              commitModel({ ...model, items: nextItems })
            }
          />
        )}
      </section>
    </div>
  );
}
