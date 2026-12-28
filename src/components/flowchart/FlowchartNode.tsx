import { memo, useState, type CSSProperties } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { DATA_ZD_ID_ATTR, DATA_ZD_KIND_ATTR } from '@/core/contracts';
import type {
  FlowchartNodeStyle,
  FlowchartVisualShape,
} from './flowchartModel';

export interface FlowchartNodeData extends Record<string, unknown> {
  readonly nodeId: string;
  readonly zdId: string;
  readonly label: string;
  readonly shape: FlowchartVisualShape;
  readonly customStyle?: FlowchartNodeStyle;
  readonly onRename: (nodeId: string, nextLabel: string) => void;
}

export type FlowchartRfNode = Node<FlowchartNodeData, 'flowchartNode'>;

const PORTS: ReadonlyArray<{
  readonly id: string;
  readonly position: Position;
  readonly style: CSSProperties;
}> = [
  { id: 't', position: Position.Top, style: { left: '50%', top: 0 } },
  { id: 'r', position: Position.Right, style: { right: 0, top: '50%' } },
  { id: 'b', position: Position.Bottom, style: { left: '50%', bottom: 0 } },
  { id: 'l', position: Position.Left, style: { left: 0, top: '50%' } },
  { id: 'tl', position: Position.Top, style: { left: '14%', top: '8%' } },
  { id: 'tr', position: Position.Top, style: { left: '86%', top: '8%' } },
  { id: 'bl', position: Position.Bottom, style: { left: '14%', bottom: '8%' } },
  { id: 'br', position: Position.Bottom, style: { left: '86%', bottom: '8%' } },
];

function renderShapeSvg(
  shape: FlowchartVisualShape,
  fill: string,
  stroke: string,
) {
  const sw = 'var(--zd-border-width, 1.5px)';
  switch (shape) {
    case 'rhombus':
      return (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          viewBox="0 0 150 86"
          preserveAspectRatio="none"
        >
          <polygon
            points="75,2 148,43 75,84 2,43"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      );
    case 'hexagon':
      return (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          viewBox="0 0 164 64"
          preserveAspectRatio="none"
        >
          <polygon
            points="18,2 146,2 162,32 146,62 18,62 2,32"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      );
    case 'parallelogram':
      return (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          viewBox="0 0 160 56"
          preserveAspectRatio="none"
        >
          <polygon
            points="18,2 158,2 142,54 2,54"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      );
    case 'cylinder':
      return (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          viewBox="0 0 148 74"
          preserveAspectRatio="none"
        >
          <path
            d="M2,13 C2,5 146,5 146,13 L146,61 C146,69 2,69 2,61 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            vectorEffect="non-scaling-stroke"
          />
          <ellipse
            cx="74"
            cy="13"
            rx="72"
            ry="8"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      );
    case 'subroutine':
      return (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          viewBox="0 0 160 56"
          preserveAspectRatio="none"
        >
          <rect
            x="2"
            y="2"
            width="156"
            height="52"
            rx="4"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1="14"
            y1="2"
            x2="14"
            y2="54"
            stroke={stroke}
            strokeWidth={sw}
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1="146"
            y1="2"
            x2="146"
            y2="54"
            stroke={stroke}
            strokeWidth={sw}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      );
    default:
      return null;
  }
}

export const FlowchartNode = memo(function FlowchartNode({
  data,
  selected,
}: NodeProps<FlowchartRfNode>) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(data.label);

  const fill = data.customStyle?.fill ?? 'var(--zd-node-bg, #ffffff)';
  const stroke = data.customStyle?.stroke ?? 'var(--zd-node-border, #334155)';
  const color = data.customStyle?.color ?? 'var(--zd-node-text, #0f172a)';

  const isSvgShape =
    data.shape === 'rhombus' ||
    data.shape === 'hexagon' ||
    data.shape === 'parallelogram' ||
    data.shape === 'cylinder' ||
    data.shape === 'subroutine';

  const borderRadius =
    data.shape === 'circle'
      ? '9999px'
      : data.shape === 'stadium'
        ? '9999px'
        : data.shape === 'round'
          ? '14px'
          : 'var(--zd-border-radius, 6px)';

  const sizeClass =
    data.shape === 'circle'
      ? 'h-[88px] w-[88px]'
      : data.shape === 'rhombus'
        ? 'min-h-[86px] min-w-[150px] px-7 py-4'
        : data.shape === 'cylinder'
          ? 'min-h-[74px] min-w-[148px] px-4 pt-5 pb-3'
          : 'min-h-[56px] min-w-[160px] px-5 py-3';

  const commitRename = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed && trimmed !== data.label) {
      data.onRename(data.nodeId, trimmed);
    }
  };

  return (
    <div
      {...{
        [DATA_ZD_ID_ATTR]: data.zdId,
        [DATA_ZD_KIND_ATTR]: 'node',
        'data-zd-selected': selected ? 'true' : undefined,
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        setDraft(data.label);
        setEditing(true);
      }}
      style={
        isSvgShape
          ? { color, fontFamily: 'var(--zd-font-family, Inter, system-ui, sans-serif)' }
          : {
              backgroundColor: fill,
              borderColor: stroke,
              borderWidth: 'var(--zd-border-width, 1.5px)',
              borderStyle: 'solid',
              borderRadius,
              color,
              fontFamily: 'var(--zd-font-family, Inter, system-ui, sans-serif)',
            }
      }
      className={`group relative flex items-center justify-center text-center text-sm font-medium transition-shadow ${sizeClass} ${
        selected
          ? 'ring-2 ring-sky-400 ring-offset-2 ring-offset-transparent'
          : 'hover:ring-1 hover:ring-sky-400/50'
      }`}
    >
      {isSvgShape && renderShapeSvg(data.shape, fill, stroke)}

      <div className="relative z-10 max-w-[180px] break-words select-none">
        {editing ? (
          <input
            type="text"
            autoFocus
            aria-label="Düğüm etiketi düzenle"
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
            onPointerDown={(e) => e.stopPropagation()}
            className="nodrag nopan w-full min-w-[90px] rounded border border-sky-400 bg-slate-950/90 px-1.5 py-0.5 text-center text-xs text-white outline-none"
          />
        ) : (
          <span style={{ fontSize: 'var(--zd-font-size, 14px)' }}>
            {data.label}
          </span>
        )}
      </div>

      {/* 8-Port Connection Handles (4 cardinal + 4 corner) */}
      {PORTS.map((port) => (
        <Handle
          key={`${port.id}-src`}
          id={port.id}
          type="source"
          position={port.position}
          style={port.style}
          className="!h-2.5 !w-2.5 !border-2 !border-sky-400 !bg-slate-950 opacity-0 transition-opacity group-hover:opacity-100"
        />
      ))}
      {PORTS.map((port) => (
        <Handle
          key={`${port.id}-tgt`}
          id={`${port.id}-target`}
          type="target"
          position={port.position}
          style={port.style}
          className="!h-2.5 !w-2.5 !border-2 !border-sky-400 !bg-slate-950 opacity-0 transition-opacity group-hover:opacity-100"
        />
      ))}
    </div>
  );
});
