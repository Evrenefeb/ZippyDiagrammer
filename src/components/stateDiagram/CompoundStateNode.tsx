import { memo, useState } from 'react';
import {
  Handle,
  NodeResizer,
  Position,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { Layers } from 'lucide-react';
import { DATA_ZD_ID_ATTR, DATA_ZD_KIND_ATTR } from '@/core/contracts';
import { useI18n } from '@/i18n';

export interface CompoundStateNodeData extends Record<string, unknown> {
  readonly stateId: string;
  readonly zdId: string;
  readonly label: string;
  readonly isDark: boolean;
  readonly isFsmActive: boolean;
  readonly onRenameState: (stateId: string, nextLabel: string) => void;
}

export type CompoundStateRfNode = Node<
  CompoundStateNodeData,
  'compoundStateNode'
>;

const PORT_CLASS =
  '!h-2.5 !w-2.5 !rounded-full !border-2 !border-violet-300 !bg-violet-500 transition-transform hover:!scale-125';

export const CompoundStateNode = memo(function CompoundStateNode({
  data,
  selected,
}: NodeProps<CompoundStateRfNode>) {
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

  return (
    <div
      {...{
        [DATA_ZD_ID_ATTR]: data.zdId,
        [DATA_ZD_KIND_ATTR]: 'subgraph',
        'data-zd-selected': selected ? 'true' : undefined,
      }}
      className={`relative h-full w-full min-h-[160px] min-w-[260px] rounded-2xl border-2 border-dashed transition-colors ${
        active
          ? 'border-emerald-400 bg-emerald-500/10 ring-2 ring-emerald-400/30'
          : selected
            ? 'border-sky-400 bg-violet-500/10'
            : isDark
              ? 'border-violet-400/50 bg-slate-900/45'
              : 'border-violet-400/70 bg-violet-50/40'
      }`}
    >
      <NodeResizer
        isVisible={Boolean(selected)}
        minWidth={240}
        minHeight={150}
        lineClassName="!border-sky-400"
        handleClassName="!h-2.5 !w-2.5 !rounded-sm !border !border-sky-300 !bg-sky-500"
      />

      {/* 8 Connection Handles for transitions entering/leaving the compound workflow */}
      <Handle
        type="source"
        position={Position.Top}
        id="top-left"
        style={{ left: '16%' }}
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
        style={{ left: '84%' }}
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
        style={{ left: '84%' }}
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
        style={{ left: '16%' }}
        className={PORT_CLASS}
      />
      <Handle
        type="source"
        position={Position.Left}
        id="left-center"
        style={{ top: '50%' }}
        className={PORT_CLASS}
      />

      {/* Header bar */}
      <div
        className={`flex items-center justify-between gap-2 rounded-t-[14px] border-b px-3 py-1.5 ${
          active
            ? 'border-emerald-400/40 bg-emerald-500/15'
            : isDark
              ? 'border-violet-400/30 bg-violet-500/10'
              : 'border-violet-300/60 bg-violet-100/60'
        }`}
        onDoubleClick={(e) => {
          e.stopPropagation();
          setDraft(data.label);
          setEditing(true);
        }}
        title={S.doubleClickRename}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 shrink-0 text-violet-400" />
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
              className="nodrag nopan w-40 rounded border border-sky-400 bg-slate-950 px-1.5 py-0.5 text-xs font-semibold text-white outline-none"
            />
          ) : (
            <span
              className={`truncate text-xs font-semibold select-none ${
                isDark ? 'text-violet-100' : 'text-violet-950'
              }`}
            >
              {data.label}
            </span>
          )}
        </div>

        <span
          className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase ${
            active
              ? 'bg-emerald-500 text-slate-950'
              : isDark
                ? 'bg-violet-500/20 text-violet-300'
                : 'bg-violet-200 text-violet-800'
          }`}
        >
          {active ? S.activeBadge : S.compoundBadge}
        </span>
      </div>
    </div>
  );
});
