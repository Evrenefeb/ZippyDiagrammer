import { memo, useState } from 'react';
import {
  EdgeLabelRenderer,
  getBezierPath,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import { DATA_ZD_ID_ATTR, DATA_ZD_KIND_ATTR } from '@/core/contracts';
import { useI18n } from '@/i18n';
import type { ClassRelationKind } from './classModel';

export interface ClassEdgeData extends Record<string, unknown> {
  readonly zdId: string;
  readonly label: string;
  readonly relationKind: ClassRelationKind;
  readonly onRename: (edgeZdId: string, nextLabel: string) => void;
}

export type ClassRfEdge = Edge<ClassEdgeData, 'classEdge'>;

function resolveMarkers(
  kind: ClassRelationKind,
  selected?: boolean,
): { markerStart?: string; markerEnd?: string; dashed: boolean } {
  const suffix = selected ? '-selected' : '';
  switch (kind) {
    case 'inheritance':
      return {
        markerEnd: `url(#zd-cls-hollow-triangle-end${suffix})`,
        dashed: false,
      };
    case 'composition':
      return {
        markerStart: `url(#zd-cls-filled-diamond-start${suffix})`,
        dashed: false,
      };
    case 'aggregation':
      return {
        markerStart: `url(#zd-cls-hollow-diamond-start${suffix})`,
        dashed: false,
      };
    case 'dependency':
      return {
        markerEnd: `url(#zd-cls-open-arrow-end${suffix})`,
        dashed: true,
      };
    case 'relationship':
      // Interface-specific relationship connector (dashed line + filled triangle arrow)
      return {
        markerEnd: `url(#zd-cls-filled-triangle-end${suffix})`,
        dashed: true,
      };
    case 'association':
    default:
      return {
        markerEnd: `url(#zd-cls-open-arrow-end${suffix})`,
        dashed: false,
      };
  }
}

export const ClassEdge = memo(function ClassEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  data,
}: EdgeProps<ClassRfEdge>) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(data?.label ?? '');
  const { t } = useI18n();

  const zdId = data?.zdId ?? '';
  const label = data?.label ?? '';
  const relationKind = data?.relationKind ?? 'association';

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  const { markerStart, markerEnd, dashed } = resolveMarkers(
    relationKind,
    selected,
  );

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
        {/* Wide 20px invisible hit target for easy selection & double-click */}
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
          strokeDasharray={dashed ? '6 5' : undefined}
          markerStart={markerStart}
          markerEnd={markerEnd}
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
                placeholder={t.classDiagram.edgeLabelPlaceholder}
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
