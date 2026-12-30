import { memo, useState } from 'react';
import {
  EdgeLabelRenderer,
  getBezierPath,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import { DATA_ZD_ID_ATTR, DATA_ZD_KIND_ATTR } from '@/core/contracts';
import { useI18n } from '@/i18n';
import type { ErCardinality } from './erModel';

export interface ErEdgeData extends Record<string, unknown> {
  readonly zdId: string;
  readonly label: string;
  readonly leftCard: ErCardinality;
  readonly rightCard: ErCardinality;
  readonly identifying: boolean;
  readonly onRename: (edgeZdId: string, nextLabel: string) => void;
}

export type ErRfEdge = Edge<ErEdgeData, 'erEdge'>;

function getErMarkerUrl(
  card: ErCardinality,
  selected?: boolean,
): string {
  const suffix = selected ? '-selected' : '';
  return `url(#zd-er-${card}${suffix})`;
}

export const ErEdge = memo(function ErEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  data,
}: EdgeProps<ErRfEdge>) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(data?.label ?? '');
  const { t } = useI18n();

  const zdId = data?.zdId ?? '';
  const label = data?.label ?? '';
  const leftCard = data?.leftCard ?? 'zero-or-more';
  const rightCard = data?.rightCard ?? 'zero-or-more';
  const identifying = data?.identifying ?? true;

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  const commitRename = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed !== label && data?.onRename) {
      data.onRename(zdId, trimmed);
    }
  };

  return (
    <>
      <g
        {...{
          [DATA_ZD_ID_ATTR]: zdId,
          [DATA_ZD_KIND_ATTR]: 'edge',
          'data-zd-selected': selected ? 'true' : undefined,
        }}
        className="react-flow__edge-group"
      >
        {/* Wide 20px invisible hit target for easy clicking & double-clicking */}
        <path
          d={edgePath}
          fill="none"
          stroke="transparent"
          strokeWidth={20}
          data-zd-hit-target="true"
          className="cursor-pointer"
          onDoubleClick={(e) => {
            e.stopPropagation();
            setDraft(label);
            setEditing(true);
          }}
        />
        <path
          d={edgePath}
          fill="none"
          stroke={selected ? '#38bdf8' : '#94a3b8'}
          strokeWidth={selected ? 2.4 : 1.8}
          strokeDasharray={identifying ? undefined : '6 5'}
          markerStart={getErMarkerUrl(leftCard, selected)}
          markerEnd={getErMarkerUrl(rightCard, selected)}
          className="transition-colors"
        />
      </g>

      {label || editing ? (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: 'all',
            }}
            className="nodrag nopan"
            onDoubleClick={(e) => {
              e.stopPropagation();
              setDraft(label);
              setEditing(true);
            }}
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
                    setDraft(label);
                  }
                }}
                placeholder={t.erDiagram.edgeLabelPlaceholder}
                className="w-32 rounded border border-sky-400 bg-slate-950 px-2 py-0.5 text-center text-xs text-white shadow outline-none"
              />
            ) : (
              <span className="rounded border border-slate-700/80 bg-slate-900/90 px-2 py-0.5 text-[11px] font-medium text-slate-200 shadow-sm">
                {label}
              </span>
            )}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
});
