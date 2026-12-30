import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
} from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  GripVertical,
  Pencil,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import { defaultAdapterRegistry } from '@/core/adapters';
import { CANVAS_SCOPE_CLASS } from '@/core/contracts';
import { BrowserFileTransferService, sanitizeFilename } from '@/core/storage';
import { useI18n } from '@/i18n';
import {
  addChildNode,
  addRootFolder,
  buildFolderModelFromFileList,
  deleteTreeNode,
  moveTreeNode,
  parseFolderAscii,
  renameTreeNode,
  serializeFolderAscii,
  type FolderDocumentModel,
  type FolderDropPosition,
  type FolderTreeNode,
} from './folderModel';

export interface FolderWorkspaceProps {
  readonly store?: BoundDiagramStore;
  readonly style?: CSSProperties;
  readonly className?: string;
}

type FolderEditorTab = 'visual' | 'upload' | 'ascii';

interface DropTargetState {
  readonly targetId: string;
  readonly position: FolderDropPosition;
}

export function FolderWorkspace({
  store = useDiagramStore,
  style,
  className = '',
}: FolderWorkspaceProps) {
  const mermaidSource = store((s) => s.mermaidSource);
  const title = store((s) => s.title);
  const activeThemeId = store((s) => s.activeThemeId);
  const setMermaidSource = store((s) => s.setMermaidSource);
  const commitValidRender = store((s) => s.commitValidRender);

  const isDark = activeThemeId === 'dark-neon';
  const { t } = useI18n();
  const F = t.folderDiagram;

  const [activeTab, setActiveTab] = useState<FolderEditorTab>('visual');
  const [collapsedIds, setCollapsedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTargetState | null>(null);
  const [ignoreHeavyFolders, setIgnoreHeavyFolders] = useState(true);
  const [trailingSlash, setTrailingSlash] = useState(true);
  const [copied, setCopied] = useState(false);

  const folderInputRef = useRef<HTMLInputElement>(null);
  const sourceRef = useRef(mermaidSource);
  sourceRef.current = mermaidSource;

  const model = useMemo(() => parseFolderAscii(mermaidSource), [mermaidSource]);
  const asciiOutput = useMemo(
    () => serializeFolderAscii(model, { trailingSlashOnFolders: trailingSlash }),
    [model, trailingSlash],
  );

  // Sync parsed diagram to store so Simulation / Metadata stay valid
  useEffect(() => {
    const timerId = window.setTimeout(() => {
      const adapter = defaultAdapterRegistry.get('folder');
      if (!adapter) {
        return;
      }
      const parsed = adapter.parse(mermaidSource);
      const latest = store.getState();
      if (parsed.ok) {
        if (
          latest.parsedDiagram?.rawSource !== mermaidSource ||
          latest.parsedDiagram?.diagramType !== 'folder'
        ) {
          commitValidRender(parsed.value, latest.lastUpdateSource);
        } else if (latest.syntaxError !== null) {
          latest.reportSyntaxError(null);
        }
      }
    }, 120);

    return () => window.clearTimeout(timerId);
  }, [commitValidRender, mermaidSource, store]);

  const commitModel = useCallback(
    (nextModel: FolderDocumentModel) => {
      const nextAscii = serializeFolderAscii(
        nextModel,
        { trailingSlashOnFolders: true },
        sourceRef.current,
      );
      setMermaidSource(nextAscii, 'canvas');
    },
    [setMermaidSource],
  );

  const toggleCollapse = useCallback((id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleAddRootFolder = useCallback(() => {
    commitModel(addRootFolder(model, 'new-folder'));
    setActiveTab('visual');
  }, [commitModel, model]);

  const handleClear = useCallback(() => {
    commitModel({ roots: [] });
  }, [commitModel]);

  const handleAddChild = useCallback(
    (parentId: string, kind: 'folder' | 'file') => {
      setCollapsedIds((prev) => {
        if (!prev.has(parentId)) {
          return prev;
        }
        const next = new Set(prev);
        next.delete(parentId);
        return next;
      });
      commitModel(addChildNode(model, parentId, kind));
    },
    [commitModel, model],
  );

  const startRename = useCallback((node: FolderTreeNode) => {
    setEditingId(node.id);
    setEditDraft(node.name);
  }, []);

  const commitRename = useCallback(() => {
    if (!editingId) {
      return;
    }
    const id = editingId;
    const trimmed = editDraft.trim();
    setEditingId(null);
    if (trimmed) {
      commitModel(renameTreeNode(model, id, trimmed));
    }
  }, [commitModel, editDraft, editingId, model]);

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      commitModel(deleteTreeNode(model, nodeId));
    },
    [commitModel, model],
  );

  const handleFolderUpload = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) {
        return;
      }
      const nextModel = buildFolderModelFromFileList(files, ignoreHeavyFolders);
      commitModel(nextModel);
      setActiveTab('visual');
    },
    [commitModel, ignoreHeavyFolders],
  );

  const handleCopyAscii = useCallback(() => {
    void navigator.clipboard?.writeText(asciiOutput).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  }, [asciiOutput]);

  const handleDownloadAscii = useCallback(() => {
    const transfer = new BrowserFileTransferService();
    transfer.downloadFile({
      filename: sanitizeFilename(title || 'folder-structure', '.txt'),
      content: asciiOutput,
      mimeType: 'text/plain;charset=utf-8',
    });
  }, [asciiOutput, title]);

  const handleDragStart = (event: DragEvent, nodeId: string) => {
    setDraggedId(nodeId);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', nodeId);
  };

  const handleDragOver = (event: DragEvent, node: FolderTreeNode) => {
    event.preventDefault();
    if (!draggedId || draggedId === node.id) {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const relY = (event.clientY - rect.top) / Math.max(1, rect.height);

    let position: FolderDropPosition;
    if (node.kind === 'folder') {
      if (relY < 0.25) {
        position = 'before';
      } else if (relY > 0.75) {
        position = 'after';
      } else {
        position = 'inside';
      }
    } else {
      position = relY < 0.5 ? 'before' : 'after';
    }

    setDropTarget((prev) =>
      prev?.targetId === node.id && prev.position === position
        ? prev
        : { targetId: node.id, position },
    );
  };

  const handleDrop = (event: DragEvent, targetNode: FolderTreeNode) => {
    event.preventDefault();
    const sourceId = draggedId || event.dataTransfer.getData('text/plain');
    const pos = dropTarget?.position ?? (targetNode.kind === 'folder' ? 'inside' : 'after');
    setDraggedId(null);
    setDropTarget(null);
    if (!sourceId || sourceId === targetNode.id) {
      return;
    }
    commitModel(moveTreeNode(model, sourceId, targetNode.id, pos));
  };

  const handleDragEnd = () => {
    setDraggedId(null);
    setDropTarget(null);
  };

  const renderTreeNodes = (
    nodes: readonly FolderTreeNode[],
    depth: number,
  ) => {
    return nodes.map((node) => {
      const isFolder = node.kind === 'folder';
      const isCollapsed = collapsedIds.has(node.id);
      const isEditing = editingId === node.id;
      const isDropHere = dropTarget?.targetId === node.id;
      const dropPos = isDropHere ? dropTarget.position : null;

      return (
        <div key={node.id}>
          <div
            draggable={!isEditing}
            onDragStart={(e) => handleDragStart(e, node.id)}
            onDragOver={(e) => handleDragOver(e, node)}
            onDrop={(e) => handleDrop(e, node)}
            onDragEnd={handleDragEnd}
            style={{ paddingLeft: `${depth * 22 + 10}px` }}
            className={`group relative flex items-center justify-between gap-2 rounded-md py-1.5 pr-2 text-sm transition ${
              draggedId === node.id ? 'opacity-40' : ''
            } ${
              dropPos === 'inside'
                ? 'bg-sky-500/20 ring-1 ring-sky-400'
                : isDark
                  ? 'hover:bg-slate-800/70'
                  : 'hover:bg-slate-100'
            }`}
          >
            {dropPos === 'before' ? (
              <div className="pointer-events-none absolute top-0 right-2 left-2 h-0.5 rounded bg-sky-400" />
            ) : null}
            {dropPos === 'after' ? (
              <div className="pointer-events-none absolute right-2 bottom-0 left-2 h-0.5 rounded bg-sky-400" />
            ) : null}

            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <span
                className="cursor-grab text-slate-500 opacity-50 transition group-hover:opacity-100 active:cursor-grabbing"
                title={F.dragTooltip}
              >
                <GripVertical className="h-3.5 w-3.5" />
              </span>

              {isFolder ? (
                <button
                  type="button"
                  onClick={() => toggleCollapse(node.id)}
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-slate-400 hover:text-slate-200"
                  aria-label={isCollapsed ? F.expandFolder : F.collapseFolder}
                >
                  {isCollapsed ? (
                    <ChevronRight className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              ) : (
                <span className="inline-block w-4 shrink-0" />
              )}

              {isFolder ? (
                isCollapsed ? (
                  <Folder className="h-4 w-4 shrink-0 text-amber-400" />
                ) : (
                  <FolderOpen className="h-4 w-4 shrink-0 text-amber-400" />
                )
              ) : (
                <FileText className="h-4 w-4 shrink-0 text-slate-400" />
              )}

              {isEditing ? (
                <input
                  type="text"
                  autoFocus
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') {
                      commitRename();
                    } else if (e.key === 'Escape') {
                      setEditingId(null);
                    }
                  }}
                  className="h-6 w-52 rounded border border-sky-400 bg-slate-950 px-1.5 font-mono text-xs text-white outline-none"
                />
              ) : (
                <span
                  onDoubleClick={() => startRename(node)}
                  title={F.doubleClickRename}
                  className={`truncate font-mono text-xs select-none ${
                    isDark ? 'text-slate-100' : 'text-slate-800'
                  }`}
                >
                  {node.name}
                </span>
              )}
            </div>

            {/* Hover Action Buttons */}
            {!isEditing ? (
              <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                {isFolder ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAddChild(node.id, 'folder')}
                      title={F.addSubfolder}
                      aria-label={F.addSubfolder}
                      className="flex h-6 w-6 items-center justify-center rounded text-amber-400 hover:bg-amber-500/15"
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddChild(node.id, 'file')}
                      title={F.addFile}
                      aria-label={F.addFile}
                      className="flex h-6 w-6 items-center justify-center rounded text-sky-400 hover:bg-sky-500/15"
                    >
                      <FilePlus className="h-3.5 w-3.5" />
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  onClick={() => startRename(node)}
                  title={F.rename}
                  aria-label={F.rename}
                  className="flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-700/60 hover:text-white"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteNode(node.id)}
                  title={F.delete}
                  aria-label={F.delete}
                  className="flex h-6 w-6 items-center justify-center rounded text-rose-400 hover:bg-rose-500/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}
          </div>

          {isFolder && !isCollapsed && node.children.length > 0 ? (
            <div>{renderTreeNodes(node.children, depth + 1)}</div>
          ) : null}
        </div>
      );
    });
  };

  const surfaceClass = isDark
    ? 'bg-slate-950 text-slate-100'
    : 'bg-slate-50 text-slate-900';
  const cardClass = isDark
    ? 'border-slate-800 bg-slate-900/90'
    : 'border-slate-200 bg-white';

  return (
    <div
      style={style}
      data-zd-canvas-workspace="folder"
      className={`${CANVAS_SCOPE_CLASS} flex h-full w-full flex-col overflow-hidden ${surfaceClass} ${className}`}
    >
      <div className="mx-auto flex h-full w-full max-w-4xl flex-col gap-3 p-4">
        {/* Top Controls Bar (UtilityCove-inspired) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className={`inline-flex items-center gap-1 rounded-lg border p-1 ${
              isDark
                ? 'border-slate-800 bg-slate-900'
                : 'border-slate-200 bg-white'
            }`}
          >
            <button
              type="button"
              onClick={() => setActiveTab('visual')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'visual'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : isDark
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Folder className="h-3.5 w-3.5" />
              <span>{F.tabVisual}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('upload')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'upload'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : isDark
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{F.tabUpload}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ascii')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'ascii'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : isDark
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{F.tabAscii}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAddRootFolder}
              className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-amber-400"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span>{F.addRootFolder}</span>
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={model.roots.length === 0}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                isDark
                  ? 'border-slate-700 bg-slate-900 text-slate-300 hover:border-rose-500/60 hover:text-rose-300'
                  : 'border-slate-300 bg-white text-slate-600 hover:border-rose-400 hover:text-rose-600'
              }`}
            >
              <X className="h-3.5 w-3.5" />
              <span>{F.clear}</span>
            </button>
          </div>
        </div>

        {/* Main Card */}
        <div
          className={`flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border shadow-sm ${cardClass}`}
        >
          {activeTab === 'visual' ? (
            <>
              <div
                className={`border-b px-4 py-2 text-[11px] ${
                  isDark
                    ? 'border-slate-800 bg-slate-900/50 text-slate-400'
                    : 'border-slate-200 bg-slate-50 text-slate-500'
                }`}
              >
                {F.dragBannerHint}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                {model.roots.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center gap-2 py-12 text-center">
                    <Folder className="h-8 w-8 text-slate-500 opacity-50" />
                    <p className="text-xs text-slate-400">{F.emptyState}</p>
                    <button
                      type="button"
                      onClick={handleAddRootFolder}
                      className="mt-1 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                    >
                      {F.addRootFolder}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    {renderTreeNodes(model.roots, 0)}
                  </div>
                )}
              </div>

              <div
                className={`border-t px-4 py-2 text-[11px] ${
                  isDark
                    ? 'border-slate-800 text-slate-500'
                    : 'border-slate-200 text-slate-500'
                }`}
              >
                {F.footerTip}
              </div>
            </>
          ) : activeTab === 'upload' ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
              <div
                className={`flex max-w-md flex-col items-center gap-3 rounded-xl border-2 border-dashed p-8 ${
                  isDark
                    ? 'border-slate-700 bg-slate-950/60'
                    : 'border-slate-300 bg-slate-50'
                }`}
              >
                <Upload className="h-8 w-8 text-sky-400" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold">{F.uploadTitle}</p>
                  <p className="text-xs text-slate-400">{F.uploadDescription}</p>
                </div>

                <input
                  ref={folderInputRef}
                  type="file"
                  multiple
                  webkitdirectory=""
                  onChange={(e) => {
                    handleFolderUpload(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white shadow transition hover:bg-sky-500"
                >
                  {F.selectFolderBtn}
                </button>

                <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-slate-400 select-none">
                  <input
                    type="checkbox"
                    checked={ignoreHeavyFolders}
                    onChange={(e) => setIgnoreHeavyFolders(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-sky-500"
                  />
                  <span>{F.ignoreHeavyLabel}</span>
                </label>
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <div
                className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 ${
                  isDark ? 'border-slate-800' : 'border-slate-200'
                }`}
              >
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-400 select-none">
                  <input
                    type="checkbox"
                    checked={trailingSlash}
                    onChange={(e) => setTrailingSlash(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-sky-500"
                  />
                  <span>{F.trailingSlashLabel}</span>
                </label>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyAscii}
                    className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-100 hover:border-sky-400"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copied ? F.copied : F.copyAscii}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadAscii}
                    className="flex items-center gap-1.5 rounded-md bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-500"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{F.downloadTxt}</span>
                  </button>
                </div>
              </div>

              <pre
                className={`min-h-0 flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed ${
                  isDark ? 'bg-slate-950 text-emerald-300' : 'bg-slate-50 text-slate-800'
                }`}
              >
                {asciiOutput.trim() || F.emptyState}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
