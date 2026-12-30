import { memo, useState, type CSSProperties } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { Minus, Plus, X } from 'lucide-react';
import { DATA_ZD_ID_ATTR, DATA_ZD_KIND_ATTR } from '@/core/contracts';
import { useI18n } from '@/i18n';
import type { ErAttributeItem, ErEntityKind, ErKeyTag } from './erModel';

export interface ErNodeData extends Record<string, unknown> {
  readonly entityId: string;
  readonly zdId: string;
  readonly name: string;
  readonly kind: ErEntityKind;
  readonly attributes: readonly ErAttributeItem[];
  readonly isDark: boolean;
  readonly onRenameEntity: (entityId: string, nextName: string) => void;
  readonly onUpdateAttribute: (
    entityId: string,
    index: number,
    nextAttr: ErAttributeItem,
  ) => void;
  readonly onDeleteAttribute: (entityId: string, index: number) => void;
  readonly onAddAttribute: (entityId: string) => void;
}

export type ErRfNode = Node<ErNodeData, 'erNode'>;

const PORT_CLASS =
  '!h-2.5 !w-2.5 !rounded-full !border-2 !border-indigo-300 !bg-indigo-500 transition-transform hover:!scale-125';

function nextKeyTag(current: ErKeyTag): ErKeyTag {
  switch (current) {
    case '':
      return 'PK';
    case 'PK':
      return 'FK';
    case 'FK':
      return 'UK';
    case 'UK':
    default:
      return '';
  }
}

function formatAttrLine(attr: ErAttributeItem): string {
  return attr.key ? `${attr.type} ${attr.name} ${attr.key}` : `${attr.type} ${attr.name}`;
}

function parseAttrLine(raw: string, fallback: ErAttributeItem): ErAttributeItem {
  const parts = raw.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return fallback;
  }
  if (parts.length === 1) {
    return { type: fallback.type || 'string', name: parts[0]!, key: fallback.key };
  }
  const lastUpper = (parts[parts.length - 1] ?? '').toUpperCase();
  if (
    parts.length >= 3 &&
    (lastUpper === 'PK' || lastUpper === 'FK' || lastUpper === 'UK')
  ) {
    return {
      type: parts[0]!,
      name: parts.slice(1, -1).join('_'),
      key: lastUpper as ErKeyTag,
    };
  }
  return {
    type: parts[0]!,
    name: parts.slice(1).join('_'),
    key: '',
  };
}

export const ErNode = memo(function ErNode({
  data,
  selected,
}: NodeProps<ErRfNode>) {
  const { t } = useI18n();
  const E = t.erDiagram;
  const [editingHeader, setEditingHeader] = useState(false);
  const [headerDraft, setHeaderDraft] = useState(data.name);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [attrDraft, setAttrDraft] = useState('');
  const [tableCollapsed, setTableCollapsed] = useState(false);

  const isDark = data.isDark;
  const isTable = data.kind === 'table';

  const commitHeaderRename = () => {
    setEditingHeader(false);
    const trimmed = headerDraft.trim();
    if (trimmed && trimmed !== data.name) {
      data.onRenameEntity(data.entityId, trimmed);
    } else {
      setHeaderDraft(data.name);
    }
  };

  const commitAttrEdit = (index: number) => {
    setEditingIdx(null);
    const trimmed = attrDraft.trim();
    if (!trimmed) {
      data.onDeleteAttribute(data.entityId, index);
      return;
    }
    const existing = data.attributes[index];
    if (!existing) {
      return;
    }
    if (isTable) {
      data.onUpdateAttribute(data.entityId, index, {
        ...existing,
        name: trimmed.replace(/\s+/g, '_'),
      });
    } else {
      data.onUpdateAttribute(
        data.entityId,
        index,
        parseAttrLine(trimmed, existing),
      );
    }
  };

  const boxStyle: CSSProperties = isTable
    ? {
        backgroundColor: isDark ? '#182033' : '#ffffff',
        borderColor: selected
          ? '#38bdf8'
          : isDark
            ? '#64748b'
            : '#1e293b',
        color: isDark ? '#f1f5f9' : '#0f172a',
      }
    : {
        backgroundColor: isDark ? '#1e243d' : '#ffffff',
        borderColor: selected
          ? '#38bdf8'
          : isDark
            ? '#6366f1'
            : '#4f46e5',
        color: isDark ? '#f1f5f9' : '#0f172a',
      };

  const dividerColor = isTable
    ? isDark
      ? '#475569'
      : '#334155'
    : isDark
      ? '#4f5580'
      : '#cbd5e1';

  return (
    <div
      {...{
        [DATA_ZD_ID_ATTR]: data.zdId,
        [DATA_ZD_KIND_ATTR]: 'node',
        'data-zd-selected': selected ? 'true' : undefined,
      }}
      style={boxStyle}
      className={`relative min-w-[210px] max-w-[340px] rounded-md border-2 shadow-lg transition-shadow ${
        selected ? 'ring-2 ring-sky-400/50' : ''
      }`}
    >
      {/* 8 Connection Handles matching Flowchart & Class */}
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

      {/* Header */}
      <div
        className="relative flex items-center justify-center px-3 py-2 text-center"
        style={{
          backgroundColor: isTable
            ? isDark
              ? 'rgba(148, 163, 184, 0.14)'
              : 'rgba(15, 23, 42, 0.04)'
            : isDark
              ? 'rgba(99, 102, 241, 0.18)'
              : 'rgba(79, 70, 229, 0.08)',
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          setHeaderDraft(data.name);
          setEditingHeader(true);
        }}
        title={E.doubleClickRename}
      >
        {isTable ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setTableCollapsed((prev) => !prev);
            }}
            className="nodrag nopan absolute left-2 flex h-4 w-4 items-center justify-center rounded border border-slate-500/60 bg-slate-800/40 text-slate-300 hover:border-sky-400 hover:text-white"
            aria-label={tableCollapsed ? E.expandTable : E.collapseTable}
          >
            {tableCollapsed ? (
              <Plus className="h-2.5 w-2.5" />
            ) : (
              <Minus className="h-2.5 w-2.5" />
            )}
          </button>
        ) : null}

        {editingHeader ? (
          <input
            type="text"
            autoFocus
            value={headerDraft}
            onChange={(e) => setHeaderDraft(e.target.value)}
            onBlur={commitHeaderRename}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') {
                commitHeaderRename();
              } else if (e.key === 'Escape') {
                setEditingHeader(false);
                setHeaderDraft(data.name);
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="nodrag nopan w-full rounded border border-sky-400 bg-slate-950/90 px-1.5 py-0.5 text-center text-sm font-bold text-white outline-none"
          />
        ) : (
          <span className="text-sm font-bold tracking-wide select-none">
            {data.name}
          </span>
        )}
      </div>

      {/* Draw.io-style 2-column Table body (PK | UniqueID + Rows) */}
      {isTable ? (
        !tableCollapsed ? (
          <div
            className="border-t text-xs"
            style={{ borderColor: dividerColor }}
          >
            {data.attributes.map((attr, idx) => {
              const isPkRow = attr.key === 'PK';
              const isEditingThis = editingIdx === idx;
              return (
                <div
                  key={`tbl-row-${idx}`}
                  className={`group grid grid-cols-[44px_1fr] items-center ${
                    isPkRow ? 'border-b' : ''
                  } hover:bg-indigo-500/10`}
                  style={{
                    borderColor: isPkRow ? dividerColor : undefined,
                  }}
                >
                  {/* Left narrow PK/FK/UK column */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      data.onUpdateAttribute(data.entityId, idx, {
                        ...attr,
                        key: nextKeyTag(attr.key),
                      });
                    }}
                    title={E.toggleKeyHint}
                    className="nodrag nopan flex h-full min-h-[26px] items-center justify-center border-r px-1.5 py-1 text-[11px] font-bold tracking-wide select-none"
                    style={{ borderColor: dividerColor }}
                  >
                    {attr.key || '\u00A0'}
                  </button>

                  {/* Right wide column name */}
                  <div
                    className="flex min-h-[26px] items-center justify-between gap-1 px-2.5 py-1"
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setAttrDraft(attr.name);
                      setEditingIdx(idx);
                    }}
                  >
                    {isEditingThis ? (
                      <input
                        type="text"
                        autoFocus
                        value={attrDraft}
                        onChange={(e) => setAttrDraft(e.target.value)}
                        onBlur={() => commitAttrEdit(idx)}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === 'Enter') {
                            commitAttrEdit(idx);
                          } else if (e.key === 'Escape') {
                            setEditingIdx(null);
                          }
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="nodrag nopan w-full rounded border border-sky-400 bg-slate-950/90 px-1 py-0.5 text-xs text-white outline-none"
                      />
                    ) : (
                      <>
                        <span
                          className={`truncate select-none ${
                            isPkRow ? 'font-bold underline' : 'font-normal'
                          }`}
                        >
                          {attr.name}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            data.onDeleteAttribute(data.entityId, idx);
                          }}
                          className="nodrag nopan hidden h-4 w-4 shrink-0 items-center justify-center rounded text-rose-400 hover:bg-rose-500/20 group-hover:flex"
                          aria-label={E.deleteSelection}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                data.onAddAttribute(data.entityId);
              }}
              className="nodrag nopan flex w-full items-center justify-center gap-1 border-t py-1 text-[10px] font-medium opacity-60 transition hover:bg-indigo-500/10 hover:opacity-100"
              style={{ borderColor: dividerColor }}
            >
              <Plus className="h-3 w-3" />
              <span>{E.addRow}</span>
            </button>
          </div>
        ) : null
      ) : (
        /* LiveMermaid-style classic ER Entity body */
        <div
          className="min-h-[28px] border-t px-2.5 py-1.5 font-mono text-xs"
          style={{ borderColor: dividerColor }}
        >
          {data.attributes.length === 0 ? (
            <div className="h-3 select-none opacity-30" />
          ) : (
            <ul className="divide-y divide-indigo-500/15">
              {data.attributes.map((attr, idx) => {
                const isEditingThis = editingIdx === idx;
                return (
                  <li
                    key={`attr-${idx}`}
                    className="group flex items-center justify-between gap-2 py-1 hover:bg-indigo-500/10"
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setAttrDraft(formatAttrLine(attr));
                      setEditingIdx(idx);
                    }}
                  >
                    {isEditingThis ? (
                      <input
                        type="text"
                        autoFocus
                        value={attrDraft}
                        onChange={(e) => setAttrDraft(e.target.value)}
                        onBlur={() => commitAttrEdit(idx)}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === 'Enter') {
                            commitAttrEdit(idx);
                          } else if (e.key === 'Escape') {
                            setEditingIdx(null);
                          }
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="nodrag nopan w-full rounded border border-sky-400 bg-slate-950/90 px-1 py-0.5 font-mono text-xs text-white outline-none"
                      />
                    ) : (
                      <>
                        <div className="flex min-w-0 flex-1 items-center justify-center gap-2 truncate select-none">
                          <span className="opacity-70">{attr.type}</span>
                          <span className="font-medium">{attr.name}</span>
                          {attr.key ? (
                            <span className="rounded bg-amber-500/20 px-1 py-0.2 text-[10px] font-bold text-amber-300">
                              {attr.key}
                            </span>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            data.onDeleteAttribute(data.entityId, idx);
                          }}
                          className="nodrag nopan hidden h-4 w-4 shrink-0 items-center justify-center rounded text-rose-400 hover:bg-rose-500/20 group-hover:flex"
                          aria-label={E.deleteSelection}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
});
