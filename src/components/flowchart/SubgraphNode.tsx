import { memo, useState } from 'react';
import { NodeResizer, type Node, type NodeProps } from '@xyflow/react';
import { DATA_ZD_ID_ATTR, DATA_ZD_KIND_ATTR } from '@/core/contracts';
import { useI18n } from '@/i18n';

export interface SubgraphNodeData extends Record<string, unknown> {
  readonly subgraphId: string;
  readonly zdId: string;
  readonly title: string;
  readonly onRename: (subgraphId: string, nextTitle: string) => void;
}

export type SubgraphRfNode = Node<SubgraphNodeData, 'subgraphNode'>;

export const SubgraphNode = memo(function SubgraphNode({
  data,
  selected,
}: NodeProps<SubgraphRfNode>) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(data.title);
  const { t } = useI18n();

  const commit = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed && trimmed !== data.title) {
      data.onRename(data.subgraphId, trimmed);
    }
  };

  return (
    <div
      {...{
        [DATA_ZD_ID_ATTR]: data.zdId,
        [DATA_ZD_KIND_ATTR]: 'subgraph',
        'data-zd-selected': selected ? 'true' : undefined,
      }}
      className={`h-full w-full rounded-xl border-2 border-dashed bg-slate-500/5 transition-colors ${
        selected
          ? 'border-sky-400 bg-sky-500/10'
          : 'border-slate-500/50 hover:border-slate-400/70'
      }`}
    >
      <NodeResizer
        isVisible={Boolean(selected)}
        minWidth={200}
        minHeight={130}
        lineClassName="!border-sky-400"
        handleClassName="!h-2.5 !w-2.5 !rounded-sm !border-sky-400 !bg-slate-950"
      />

      <div
        onDoubleClick={(e) => {
          e.stopPropagation();
          setDraft(data.title);
          setEditing(true);
        }}
        className="inline-flex items-center rounded-tl-lg rounded-br-lg border-r border-b border-slate-500/40 bg-slate-900/75 px-2.5 py-1 text-xs font-semibold text-slate-200 backdrop-blur-sm"
      >
        {editing ? (
          <input
            type="text"
            autoFocus
            aria-label={t.flowchartPalette.editSubgraphTitleAria}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') {
                commit();
              } else if (e.key === 'Escape') {
                setEditing(false);
                setDraft(data.title);
              }
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className="nodrag nopan w-32 rounded border border-sky-400 bg-slate-950 px-1.5 py-0.5 text-xs text-white outline-none"
          />
        ) : (
          <span>{data.title}</span>
        )}
      </div>
    </div>
  );
});
