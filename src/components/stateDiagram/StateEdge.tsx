import { memo, useState } from 'react';
import {
  EdgeLabelRenderer,
  getBezierPath,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import { DATA_ZD_ID_ATTR, DATA_ZD_KIND_ATTR } from '@/core/contracts';
import { useI18n } from '@/i18n';

export interface StateEdgeData extends Record<string, unknown> {
  readonly zdId: string;
  readonly event: string;
  readonly guard: string;
  readonly action: string;
  readonly label: string;
  readonly isFsmAvailable: boolean;
  readonly onRename: (edgeZdId: string, nextRawLabel: string) => void;
  readonly onTriggerFsmTransition?: (edgeZdId: string) => void;
}

export type StateRfEdge = Edge<StateEdgeData, 'stateEdge'>;

export const StateEdge = memo(function StateEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  data,
}: EdgeProps<StateRfEdge>) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(data?.label ?? '');

  const zdId = data?.zdId ?? '';
  const event = data?.event ?? '';
  const guard = data?.guard ?? '';
  const action = data?.action ?? '';
  const label = data?.label ?? '';
  const available = Boolean(data?.isFsmAvailable);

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

  const strokeColor = available
    ? '#34d399'
    : selected
      ? '#38bdf8'
      : '#94a3b8';

  const markerUrl = available
    ? 'url(#zd-state-arrow-available)'
    : selected
      ? 'url(#zd-state-arrow-selected)'
      : 'url(#zd-state-arrow)';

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
          stroke={strokeColor}
          strokeWidth={available ? 2.6 : selected ? 2.4 : 1.8}
          markerEnd={markerUrl}
          className="transition-colors"
        />
      </g>

      {label || editing || available ? (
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
                placeholder={t.stateDiagram.transitionPlaceholder}
                className="w-44 rounded border border-sky-400 bg-slate-950 px-2 py-0.5 text-center font-mono text-[11px] text-white shadow outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  if (available && data?.onTriggerFsmTransition) {
                    e.stopPropagation();
                    data.onTriggerFsmTransition(zdId);
                  }
                }}
                title={
                  available ? t.stateDiagram.clickToFireTransition : undefined
                }
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] shadow-sm transition ${
                  available
                    ? 'cursor-pointer border-emerald-400 bg-emerald-950/95 text-emerald-100 hover:bg-emerald-800/90'
                    : 'border-slate-700/80 bg-slate-900/90 text-slate-200'
                }`}
              >
                {event ? <span className="font-semibold">{event}</span> : null}
                {guard ? (
                  <span className="text-amber-300">[{guard}]</span>
                ) : null}
                {action ? (
                  <span className="text-sky-300">/ {action}</span>
                ) : null}
                {!event && !guard && !action ? (
                  <span className="opacity-70">{t.stateDiagram.autoTransition}</span>
                ) : null}
              </button>
            )}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
});
