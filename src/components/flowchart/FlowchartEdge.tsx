import { memo, useState } from 'react';
import {
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import { DATA_ZD_ID_ATTR, DATA_ZD_KIND_ATTR } from '@/core/contracts';
import { useI18n } from '@/i18n';
import type {
  FlowchartArrowhead,
  FlowchartEdgeLineStyle,
} from './flowchartModel';
import type { FlowchartEdgeRouting } from './layoutStorage';

export interface FlowchartEdgeData extends Record<string, unknown> {
  readonly zdId: string;
  readonly label: string;
  readonly lineStyle: FlowchartEdgeLineStyle;
  readonly sourceArrow: FlowchartArrowhead;
  readonly targetArrow: FlowchartArrowhead;
  readonly routing: FlowchartEdgeRouting;
  readonly onRename: (edgeZdId: string, nextLabel: string) => void;
}

export type FlowchartRfEdge = Edge<FlowchartEdgeData, 'flowchartEdge'>;

function getMarkerUrl(
  arrow: FlowchartArrowhead,
  position: 'start' | 'end',
  selected?: boolean,
): string | undefined {
  if (arrow === 'none') {
    return undefined;
  }
  return `url(#zd-marker-${arrow}-${position}${selected ? '-selected' : ''})`;
}

export const FlowchartEdge = memo(function FlowchartEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  data,
}: EdgeProps<FlowchartRfEdge>) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(data?.label ?? '');
  const { t } = useI18n();

  const routing = data?.routing ?? 'curved';
  const lineStyle = data?.lineStyle ?? 'solid';
  const sourceArrow = data?.sourceArrow ?? 'none';
  const targetArrow = data?.targetArrow ?? 'arrow';
  const label = data?.label ?? '';
  const zdId = data?.zdId ?? '';

  const [edgePath, labelX, labelY] =
    routing === 'straight'
      ? getStraightPath({ sourceX, sourceY, targetX, targetY })
      : routing === 'step'
        ? getSmoothStepPath({
            sourceX,
            sourceY,
            targetX,
            targetY,
            sourcePosition,
            targetPosition,
            borderRadius: 8,
          })
        : getBezierPath({
            sourceX,
            sourceY,
            targetX,
            targetY,
            sourcePosition,
            targetPosition,
          });

  const strokeWidth =
    lineStyle === 'thick'
      ? 3.2
      : selected
        ? 2.4
        : 1.8;

  const strokeDasharray =
    lineStyle === 'dotted' ? '6 5' : undefined;

  const strokeOpacity = lineStyle === 'invisible' ? 0.14 : 1;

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
        {/* Invisible wide 20px hit target for effortless clicking & double-clicking */}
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

        {/* Visible vector edge path */}
        <path
          d={edgePath}
          fill="none"
          stroke={
            selected
              ? 'var(--zd-accent, #2563eb)'
              : 'var(--zd-edge-color, #475569)'
          }
          strokeWidth={strokeWidth}
          strokeDasharray={strokeDasharray}
          strokeOpacity={strokeOpacity}
          markerStart={getMarkerUrl(sourceArrow, 'start', selected)}
          markerEnd={getMarkerUrl(targetArrow, 'end', selected)}
          className="transition-colors"
        />
      </g>

      {(label || editing) && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              setDraft(label);
              setEditing(true);
            }}
            className="nodrag nopan"
          >
            {editing ? (
              <input
                type="text"
                autoFocus
                aria-label={t.canvasToolbar.editLabel}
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
                className="w-28 rounded-md border border-sky-400 bg-slate-950 px-2 py-0.5 text-center text-xs text-white shadow-md outline-none"
              />
            ) : (
              <span
                style={{
                  backgroundColor: 'var(--zd-edge-label-bg, #f1f5f9)',
                  color: 'var(--zd-edge-label-color, #334155)',
                }}
                className="cursor-pointer rounded-md border border-slate-500/30 px-2 py-0.5 text-[11px] font-medium shadow-sm"
              >
                {label}
              </span>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});
