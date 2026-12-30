import { memo, useState } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { DATA_ZD_ID_ATTR, DATA_ZD_KIND_ATTR } from '@/core/contracts';
import { useI18n } from '@/i18n';
import type { StateNodeKind } from './stateModel';

export interface StateNodeData extends Record<string, unknown> {
  readonly stateId: string;
  readonly zdId: string;
  readonly label: string;
  readonly kind: Exclude<StateNodeKind, 'compound'>;
  readonly description?: string;
  readonly isDark: boolean;
  readonly isFsmActive: boolean;
  readonly onRenameState: (stateId: string, nextLabel: string) => void;
}

export type StateRfNode = Node<StateNodeData, 'stateNode'>;

const PORT_CLASS =
  '!h-2.5 !w-2.5 !rounded-full !border-2 !border-violet-300 !bg-violet-500 transition-transform hover:!scale-125';

function EightHandles() {
  return (
    <>
      <Handle
        type="source"
        position={Position.Top}
        id="top-left"
        style={{ left: '20%' }}
        className={PORT_CLASS}
      />
      <Handle
        type="source"
        position={Position.Top}
        id="top-center"
        style={{ left: '50%' }}
        className={PORT_CLASS}
      />
      <Handle
        type="source"
        position={Position.Top}
        id="top-right"
        style={{ left: '80%' }}
        className={PORT_CLASS}
      />
      <Handle
        type="source"
        position={Position.Right}
        id="right-center"
        style={{ top: '50%' }}
        className={PORT_CLASS}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom-right"
        style={{ left: '80%' }}
        className={PORT_CLASS}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom-center"
        style={{ left: '50%' }}
        className={PORT_CLASS}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom-left"
        style={{ left: '20%' }}
        className={PORT_CLASS}
      />
      <Handle
        type="source"
        position={Position.Left}
        id="left-center"
        style={{ top: '50%' }}
        className={PORT_CLASS}
      />
    </>
  );
}

export const StateNode = memo(function StateNode({
  data,
  selected,
}: NodeProps<StateRfNode>) {
  const { t } = useI18n();
  const S = t.stateDiagram;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(data.label);

  const isDark = data.isDark;
  const active = data.isFsmActive;

  const commitRename = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed && trimmed !== data.label) {
      data.onRenameState(data.stateId, trimmed);
    } else {
      setDraft(data.label);
    }
  };

  // Initial pseudo-state: filled circle `[*]`
  if (data.kind === 'initial') {
    return (
      <div
        {...{
          [DATA_ZD_ID_ATTR]: data.zdId,
          [DATA_ZD_KIND_ATTR]: 'node',
          'data-zd-selected': selected ? 'true' : undefined,
        }}
        title={S.kindInitial}
        className={`relative flex h-9 w-9 items-center justify-center rounded-full border-2 shadow-md transition ${
          active
            ? 'border-emerald-300 bg-emerald-500 ring-4 ring-emerald-400/40'
            : selected
              ? 'border-sky-400 bg-slate-900 ring-2 ring-sky-400/40'
              : isDark
                ? 'border-violet-400 bg-slate-100'
                : 'border-slate-800 bg-slate-900'
        }`}
      >
        <EightHandles />
      </div>
    );
  }

  // Final pseudo-state: double bullseye circle `[*]`
  if (data.kind === 'final') {
    return (
      <div
        {...{
          [DATA_ZD_ID_ATTR]: data.zdId,
          [DATA_ZD_KIND_ATTR]: 'node',
          'data-zd-selected': selected ? 'true' : undefined,
        }}
        title={S.kindFinal}
        className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 shadow-md transition ${
          active
            ? 'border-emerald-400 bg-emerald-500/20 ring-4 ring-emerald-400/40'
            : selected
              ? 'border-sky-400 bg-slate-900/90 ring-2 ring-sky-400/40'
              : isDark
                ? 'border-violet-300 bg-slate-950'
                : 'border-slate-800 bg-white'
        }`}
      >
        <EightHandles />
        <div
          className={`h-5 w-5 rounded-full ${
            active
              ? 'bg-emerald-400'
              : isDark
                ? 'bg-slate-100'
                : 'bg-slate-900'
          }`}
        />
      </div>
    );
  }

  // Choice diamond `<<choice>>`
  if (data.kind === 'choice') {
    return (
      <div
        {...{
          [DATA_ZD_ID_ATTR]: data.zdId,
          [DATA_ZD_KIND_ATTR]: 'node',
          'data-zd-selected': selected ? 'true' : undefined,
        }}
        className="relative flex h-16 w-28 items-center justify-center"
        onDoubleClick={(e) => {
          e.stopPropagation();
          setDraft(data.label);
          setEditing(true);
        }}
        title={S.doubleClickRename}
      >
        <EightHandles />
        <div
          className={`h-12 w-12 rotate-45 rounded-sm border-2 shadow-md transition ${
            active
              ? 'border-emerald-400 bg-emerald-500/25 ring-4 ring-emerald-400/40'
              : selected
                ? 'border-sky-400 bg-violet-950/90 ring-2 ring-sky-400/40'
                : isDark
                  ? 'border-amber-400/80 bg-slate-900'
                  : 'border-amber-600 bg-amber-50'
          }`}
        />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-2">
          {editing ? (
            <input
              type="text"
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                  commitRename();
                } else if (e.key === 'Escape') {
                  setEditing(false);
                  setDraft(data.label);
                }
              }}
              onClick={(e) => e.stopPropagation()}
              className="nodrag nopan pointer-events-auto w-24 rounded border border-sky-400 bg-slate-950 px-1 py-0.5 text-center text-[11px] text-white outline-none"
            />
          ) : (
            <span
              className={`max-w-[96px] truncate rounded px-1 text-[11px] font-semibold select-none ${
                isDark ? 'text-amber-200' : 'text-amber-900'
              }`}
            >
              {data.label}
            </span>
          )}
        </div>
      </div>
    );
  }

  // Standard FSM State node
  const descLines = (data.description ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <div
      {...{
        [DATA_ZD_ID_ATTR]: data.zdId,
        [DATA_ZD_KIND_ATTR]: 'node',
        'data-zd-selected': selected ? 'true' : undefined,
      }}
      className={`relative min-w-[156px] max-w-[260px] rounded-xl border-2 shadow-lg transition-all ${
        active
          ? 'border-emerald-400 bg-emerald-950/90 text-emerald-50 ring-4 ring-emerald-400/35'
          : selected
            ? isDark
              ? 'border-sky-400 bg-slate-900 text-slate-100 ring-2 ring-sky-400/40'
              : 'border-sky-500 bg-white text-slate-900 ring-2 ring-sky-400/40'
            : isDark
              ? 'border-violet-500/70 bg-slate-900/95 text-slate-100'
              : 'border-violet-500 bg-white text-slate-900'
      }`}
    >
      <EightHandles />

      {active ? (
        <span className="pointer-events-none absolute -top-2.5 right-2 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-slate-950 uppercase shadow">
          {S.activeBadge}
        </span>
      ) : null}

      <div
        className="px-3.5 py-2 text-center"
        onDoubleClick={(e) => {
          e.stopPropagation();
          setDraft(data.label);
          setEditing(true);
        }}
        title={S.doubleClickRename}
      >
        {editing ? (
          <input
            type="text"
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') {
                commitRename();
              } else if (e.key === 'Escape') {
                setEditing(false);
                setDraft(data.label);
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="nodrag nopan w-full rounded border border-sky-400 bg-slate-950 px-1.5 py-0.5 text-center text-xs font-semibold text-white outline-none"
          />
        ) : (
          <span className="block truncate text-xs font-semibold tracking-wide select-none">
            {data.label}
          </span>
        )}
      </div>

      {descLines.length > 0 ? (
        <div
          className={`border-t px-3 py-1.5 font-mono text-[10px] leading-snug ${
            active
              ? 'border-emerald-500/40 text-emerald-200'
              : isDark
                ? 'border-slate-700/80 text-slate-300'
                : 'border-slate-200 text-slate-600'
          }`}
        >
          {descLines.map((line, idx) => (
            <div key={idx} className="truncate select-none">
              {line}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
});
