import { memo, useState, type CSSProperties } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { X } from 'lucide-react';
import { DATA_ZD_ID_ATTR, DATA_ZD_KIND_ATTR } from '@/core/contracts';
import { useI18n } from '@/i18n';
import type { ClassNodeKind, ClassNodeStyle } from './classModel';

export interface ClassNodeData extends Record<string, unknown> {
  readonly classId: string;
  readonly zdId: string;
  readonly name: string;
  readonly kind: ClassNodeKind;
  readonly attributes: readonly string[];
  readonly methods: readonly string[];
  readonly style?: ClassNodeStyle;
  readonly isDark: boolean;
  readonly onRenameClass: (classId: string, nextName: string) => void;
  readonly onUpdateMember: (
    classId: string,
    section: 'attribute' | 'method',
    index: number,
    nextValue: string,
  ) => void;
  readonly onDeleteMember: (
    classId: string,
    section: 'attribute' | 'method',
    index: number,
  ) => void;
}

export type ClassRfNode = Node<ClassNodeData, 'classNode'>;

const PORT_CLASS =
  '!h-2.5 !w-2.5 !rounded-full !border-2 !border-indigo-300 !bg-indigo-500 transition-transform hover:!scale-125';

export const ClassNode = memo(function ClassNode({
  data,
  selected,
}: NodeProps<ClassRfNode>) {
  const { t } = useI18n();
  const [editingHeader, setEditingHeader] = useState(false);
  const [headerDraft, setHeaderDraft] = useState(data.name);

  const [editingMember, setEditingMember] = useState<{
    section: 'attribute' | 'method';
    index: number;
  } | null>(null);
  const [memberDraft, setMemberDraft] = useState('');

  const isDark = data.isDark;
  const customFill = data.style?.fill;
  const customStroke = data.style?.stroke;
  const customColor = data.style?.color;

  const boxStyle: CSSProperties = {
    backgroundColor: customFill || (isDark ? '#1e243d' : '#ffffff'),
    borderColor: selected
      ? '#38bdf8'
      : customStroke || (isDark ? '#6366f1' : '#4f46e5'),
    color: customColor || (isDark ? '#f1f5f9' : '#0f172a'),
  };

  const dividerColor = customStroke || (isDark ? '#4f5580' : '#cbd5e1');

  const commitHeaderRename = () => {
    setEditingHeader(false);
    const trimmed = headerDraft.trim();
    if (trimmed && trimmed !== data.name) {
      data.onRenameClass(data.classId, trimmed);
    } else {
      setHeaderDraft(data.name);
    }
  };

  const commitMemberEdit = () => {
    if (!editingMember) {
      return;
    }
    const { section, index } = editingMember;
    setEditingMember(null);
    const trimmed = memberDraft.trim();
    if (!trimmed) {
      data.onDeleteMember(data.classId, section, index);
    } else {
      data.onUpdateMember(data.classId, section, index, trimmed);
    }
  };

  const displayTitle =
    data.kind === 'abstract' ? `<<${data.name}>>` : data.name;

  // Typography per user specification:
  // - Class: Bold
  // - Abstract Class: Bold + Italic + <<ClassName>>
  // - Interface: Normal (not bold or italic)
  const titleTypographyClass =
    data.kind === 'abstract'
      ? 'font-bold italic'
      : data.kind === 'interface'
        ? 'font-normal'
        : 'font-bold';

  return (
    <div
      {...{
        [DATA_ZD_ID_ATTR]: data.zdId,
        [DATA_ZD_KIND_ATTR]: 'node',
        'data-zd-selected': selected ? 'true' : undefined,
      }}
      style={boxStyle}
      className={`relative min-w-[200px] max-w-[320px] rounded-md border-2 shadow-lg transition-shadow ${
        selected ? 'ring-2 ring-sky-400/50' : ''
      }`}
    >
      {/* 8 Connection Handles matching LiveMermaid & Flowchart */}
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

      {/* Header compartment */}
      <div
        className="flex flex-col items-center justify-center px-3 py-2 text-center"
        style={{
          backgroundColor: customFill
            ? undefined
            : isDark
              ? 'rgba(99, 102, 241, 0.16)'
              : 'rgba(79, 70, 229, 0.08)',
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          setHeaderDraft(data.name);
          setEditingHeader(true);
        }}
        title={t.classDiagram.doubleClickRename}
      >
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
            className="nodrag nopan w-full rounded border border-sky-400 bg-slate-950/90 px-1.5 py-0.5 text-center text-sm text-white outline-none"
          />
        ) : (
          <span className={`text-sm tracking-wide select-none ${titleTypographyClass}`}>
            {displayTitle}
          </span>
        )}
      </div>

      {/* Attributes compartment — only for Class and Abstract Class (hidden for Interface) */}
      {data.kind !== 'interface' ? (
        <div
          className="min-h-[26px] border-t px-2.5 py-1.5 font-mono text-xs"
          style={{ borderColor: dividerColor }}
        >
          {data.attributes.length === 0 ? (
            <div className="h-3 select-none opacity-30" />
          ) : (
            <ul className="space-y-0.5">
              {data.attributes.map((attr, idx) => {
                const isEditingThis =
                  editingMember?.section === 'attribute' &&
                  editingMember.index === idx;
                return (
                  <li
                    key={`attr-${idx}`}
                    className="group flex items-center justify-between gap-1 rounded px-1 py-0.5 hover:bg-indigo-500/10"
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setMemberDraft(attr);
                      setEditingMember({ section: 'attribute', index: idx });
                    }}
                  >
                    {isEditingThis ? (
                      <input
                        type="text"
                        autoFocus
                        value={memberDraft}
                        onChange={(e) => setMemberDraft(e.target.value)}
                        onBlur={commitMemberEdit}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === 'Enter') {
                            commitMemberEdit();
                          } else if (e.key === 'Escape') {
                            setEditingMember(null);
                          }
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="nodrag nopan w-full rounded border border-sky-400 bg-slate-950/90 px-1 py-0.5 font-mono text-xs text-white outline-none"
                      />
                    ) : (
                      <>
                        <span className="truncate select-none">{attr}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            data.onDeleteMember(data.classId, 'attribute', idx);
                          }}
                          className="nodrag nopan hidden h-4 w-4 shrink-0 items-center justify-center rounded text-rose-400 hover:bg-rose-500/20 group-hover:flex"
                          aria-label={t.classDiagram.deleteSelection}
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
      ) : null}

      {/* Methods compartment — shown for Class, Abstract Class, and Interface */}
      <div
        className="min-h-[26px] border-t px-2.5 py-1.5 font-mono text-xs"
        style={{ borderColor: dividerColor }}
      >
        {data.methods.length === 0 ? (
          <div className="h-3 select-none opacity-30" />
        ) : (
          <ul className="space-y-0.5">
            {data.methods.map((method, idx) => {
              const isEditingThis =
                editingMember?.section === 'method' &&
                editingMember.index === idx;
              return (
                <li
                  key={`method-${idx}`}
                  className="group flex items-center justify-between gap-1 rounded px-1 py-0.5 hover:bg-indigo-500/10"
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setMemberDraft(method);
                    setEditingMember({ section: 'method', index: idx });
                  }}
                >
                  {isEditingThis ? (
                    <input
                      type="text"
                      autoFocus
                      value={memberDraft}
                      onChange={(e) => setMemberDraft(e.target.value)}
                      onBlur={commitMemberEdit}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Enter') {
                          commitMemberEdit();
                        } else if (e.key === 'Escape') {
                          setEditingMember(null);
                        }
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="nodrag nopan w-full rounded border border-sky-400 bg-slate-950/90 px-1 py-0.5 font-mono text-xs text-white outline-none"
                    />
                  ) : (
                    <>
                      <span className="truncate select-none">{method}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          data.onDeleteMember(data.classId, 'method', idx);
                        }}
                        className="nodrag nopan hidden h-4 w-4 shrink-0 items-center justify-center rounded text-rose-400 hover:bg-rose-500/20 group-hover:flex"
                        aria-label={t.classDiagram.deleteSelection}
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
    </div>
  );
});
