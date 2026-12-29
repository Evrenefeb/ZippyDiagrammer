import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  ArrowRightLeft,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileCode2,
  FileJson,
  FileText,
  FolderOpen,
  Lock,
  Pencil,
  Plus,
  Redo2,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  Workflow,
  X,
  Zap,
} from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import type { DiagramType } from '@/core/schema';

export type ExportFormat = 'json' | 'md' | 'svg';

export interface TopBarProps {
  /** Optional custom callback invoked when the user clicks Flowchart or Sequence. */
  readonly onDiagramTypeSelect?: (type: DiagramType) => void;
  /** Optional export handler invoked when an export format is selected. */
  readonly onExport?: (format: ExportFormat) => void;
  /** Optional handler to copy the LLM prompt template to clipboard (`M4.1`). */
  readonly onCopyPromptTemplate?: () => void;
  /** Optional bound Zustand store override (defaults to `useDiagramStore`). */
  readonly store?: BoundDiagramStore;
}

const EXPORT_OPTIONS: readonly {
  readonly format: ExportFormat;
  readonly label: string;
  readonly description: string;
  readonly icon: typeof FileJson;
}[] = [
  {
    format: 'json',
    label: '.json',
    description: 'AI-ready document bundle',
    icon: FileJson,
  },
  {
    format: 'md',
    label: '.md',
    description: 'Markdown with Mermaid block',
    icon: FileText,
  },
  {
    format: 'svg',
    label: '.svg',
    description: 'Obsidian-safe animated SVG',
    icon: FileCode2,
  },
];

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false;
  }

  if (target instanceof HTMLElement && target.isContentEditable) {
    return true;
  }

  return Boolean(
    target.closest(
      'input, textarea, select, [contenteditable="true"], [contenteditable=""], .cm-editor',
    ),
  );
}

/**
 * Primary 48px studio toolbar housing document switching, inline title editing,
 * workspace/diagram type selectors, Undo/Redo shortcuts, and Export menu.
 */
export function TopBar({
  onDiagramTypeSelect,
  onExport,
  onCopyPromptTemplate,
  store = useDiagramStore,
}: TopBarProps) {
  const documentId = store((s) => s.documentId);
  const title = store((s) => s.title);
  const diagramType = store((s) => s.diagramType);
  const savedDiagrams = store((s) => s.savedDiagrams);
  const canUndo = store((s) => s.canUndo);
  const canRedo = store((s) => s.canRedo);
  const setTitle = store((s) => s.setTitle);
  const setDiagramType = store((s) => s.setDiagramType);
  const setImportModalOpen = store((s) => s.setImportModalOpen);
  const createNewDiagram = store((s) => s.createNewDiagram);
  const openDiagram = store((s) => s.openDiagram);
  const saveCurrentDiagram = store((s) => s.saveCurrentDiagram);
  const deleteDiagram = store((s) => s.deleteDiagram);
  const undo = store((s) => s.undo);
  const redo = store((s) => s.redo);

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(title);
  const [isFileMenuOpen, setIsFileMenuOpen] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const titleInputRef = useRef<HTMLInputElement>(null);
  const fileMenuRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isEditingTitle) {
      setTitleDraft(title);
    }
  }, [title, isEditingTitle]);

  useEffect(() => {
    if (isEditingTitle) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [isEditingTitle]);

  // Close menus on outside pointerdown or Escape key.
  useEffect(() => {
    if (!isFileMenuOpen && !isExportMenuOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }
      if (isFileMenuOpen && !fileMenuRef.current?.contains(target)) {
        setIsFileMenuOpen(false);
      }
      if (isExportMenuOpen && !exportMenuRef.current?.contains(target)) {
        setIsExportMenuOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsFileMenuOpen(false);
        setIsExportMenuOpen(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isFileMenuOpen, isExportMenuOpen]);

  // Global Undo/Redo shortcuts when focus is outside editable inputs and CodeMirror.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || !(event.ctrlKey || event.metaKey)) {
        return;
      }

      if (
        isEditableElement(event.target) ||
        isEditableElement(document.activeElement)
      ) {
        return;
      }

      const key = event.key.toLowerCase();
      const state = store.getState();

      if ((key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey)) {
        if (state.canRedo) {
          event.preventDefault();
          state.redo();
        }
        return;
      }

      if (key === 'z' && !event.shiftKey) {
        if (state.canUndo) {
          event.preventDefault();
          state.undo();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [store]);

  const startTitleEdit = () => {
    setTitleDraft(title);
    setIsEditingTitle(true);
  };

  const commitTitleEdit = () => {
    const nextTitle = titleDraft.trim();
    if (nextTitle.length > 0 && nextTitle !== title) {
      setTitle(nextTitle, 'system');
    } else {
      setTitleDraft(title);
    }
    setIsEditingTitle(false);
  };

  const cancelTitleEdit = () => {
    setTitleDraft(title);
    setIsEditingTitle(false);
  };

  const handleTitleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitTitleEdit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      cancelTitleEdit();
    }
  };

  const handleDiagramTypeClick = (nextType: DiagramType) => {
    if (onDiagramTypeSelect) {
      onDiagramTypeSelect(nextType);
      return;
    }
    setDiagramType(nextType, 'system');
  };

  const handleSave = async () => {
    if (isSaving) {
      return;
    }
    setIsSaving(true);
    try {
      await saveCurrentDiagram();
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreate = async (nextType: DiagramType) => {
    setIsFileMenuOpen(false);
    await createNewDiagram({ diagramType: nextType });
  };

  const handleOpen = async (id: string) => {
    setIsFileMenuOpen(false);
    await openDiagram(id);
  };

  const handleDelete = async (id: string) => {
    await deleteDiagram(id);
  };

  const handleExportClick = (format: ExportFormat) => {
    if (onExport) {
      setExportNotice(null);
      setIsExportMenuOpen(false);
      onExport(format);
      return;
    }
    setExportNotice(
      `Export (.${format}) will be enabled in M4 once exporters are connected.`,
    );
  };

  return (
    <header className="relative z-30 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/95 px-3 text-slate-100 select-none">
      {/* Left: Brand mark + File switcher + Inline title editing */}
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex shrink-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-sm shadow-sky-950/50"
          >
            <Zap className="h-4 w-4" strokeWidth={2.25} />
          </span>
          <span className="hidden text-sm font-semibold tracking-tight whitespace-nowrap text-slate-100 lg:inline">
            Zippy Diagrammer
          </span>
        </div>

        <span aria-hidden="true" className="h-5 w-px shrink-0 bg-slate-800" />

        {/* File switcher dropdown */}
        <div ref={fileMenuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsExportMenuOpen(false);
              setIsFileMenuOpen((prev) => !prev);
            }}
            aria-expanded={isFileMenuOpen}
            aria-haspopup="menu"
            aria-label="Open diagram switcher"
            className="flex h-8 items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-800/70 px-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
          >
            <FolderOpen className="h-3.5 w-3.5 text-slate-400" />
            <span className="hidden sm:inline">Files</span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          </button>

          {isFileMenuOpen && (
            <div
              role="menu"
              aria-label="Diagrams menu"
              className="absolute top-full left-0 mt-1.5 w-72 overflow-hidden rounded-lg border border-slate-700 bg-slate-900 shadow-xl shadow-black/50"
            >
              <div className="flex items-center gap-1 border-b border-slate-800 p-2">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleCreate('flowchart')}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-slate-800 px-2 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-slate-700"
                >
                  <Plus className="h-3.5 w-3.5 text-sky-400" />
                  Flowchart
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleCreate('sequence')}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-slate-800 px-2 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-slate-700"
                >
                  <Plus className="h-3.5 w-3.5 text-indigo-400" />
                  Sequence
                </button>
              </div>

              <div className="border-b border-slate-800 px-2 py-1.5">
                <button
                  type="button"
                  role="menuitem"
                  disabled={isSaving}
                  onClick={() => void handleSave()}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{isSaving ? 'Saving...' : 'Save current diagram'}</span>
                </button>
              </div>

              <div className="max-h-60 overflow-y-auto p-1.5">
                <div className="px-2 py-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                  Saved Diagrams ({savedDiagrams.length})
                </div>

                {savedDiagrams.length === 0 ? (
                  <p className="px-2 py-3 text-center text-xs text-slate-500">
                    No saved diagrams yet.
                  </p>
                ) : (
                  <ul className="space-y-0.5">
                    {savedDiagrams.map((item) => {
                      const isActive = item.id === documentId;
                      return (
                        <li
                          key={item.id}
                          className="group flex items-center gap-1 rounded-md"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => void handleOpen(item.id)}
                            className={`flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition ${
                              isActive
                                ? 'bg-sky-500/15 text-sky-200'
                                : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                            }`}
                          >
                            <span className="w-3.5 shrink-0">
                              {isActive && (
                                <Check className="h-3.5 w-3.5 text-sky-400" />
                              )}
                            </span>
                            <span className="truncate font-medium">
                              {item.title}
                            </span>
                            <span className="ml-auto shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-400 capitalize">
                              {item.diagramType}
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${item.title}`}
                            title={`Delete ${item.title}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              void handleDelete(item.id);
                            }}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Inline editable diagram title */}
        {isEditingTitle ? (
          <div className="flex min-w-0 items-center gap-1">
            <input
              ref={titleInputRef}
              type="text"
              value={titleDraft}
              maxLength={120}
              aria-label="Diagram title"
              onChange={(event) => setTitleDraft(event.target.value)}
              onBlur={commitTitleEdit}
              onKeyDown={handleTitleKeyDown}
              className="h-8 w-44 min-w-0 rounded-md border border-sky-500 bg-slate-950 px-2 text-xs font-medium text-slate-100 outline-none sm:w-52"
            />
            <button
              type="button"
              aria-label="Cancel title edit"
              onMouseDown={(event) => {
                event.preventDefault();
                cancelTitleEdit();
              }}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={startTitleEdit}
            title="Click to rename diagram"
            aria-label={`Rename diagram: ${title}`}
            className="group flex h-8 max-w-52 min-w-0 items-center gap-1.5 rounded-md px-2 text-left text-xs font-medium text-slate-200 transition hover:bg-slate-800/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
          >
            <span className="truncate">{title}</span>
            <Pencil className="h-3 w-3 shrink-0 text-slate-500 opacity-0 transition group-hover:opacity-100" />
          </button>
        )}

        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={isSaving}
          title="Save diagram locally"
          aria-label="Save diagram"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-800 hover:text-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Center: Workspace mode segmented tabs + Diagram type selector */}
      <div className="flex shrink-0 items-center gap-2">
        <div
          role="group"
          aria-label="Workspace mode"
          className="flex items-center rounded-lg border border-slate-800 bg-slate-950/70 p-0.5"
        >
          <button
            type="button"
            aria-pressed="true"
            className="flex h-7 items-center rounded-md bg-slate-800 px-2.5 text-xs font-medium text-slate-100 shadow-xs"
          >
            Structured
          </button>
          <button
            type="button"
            disabled
            aria-disabled="true"
            title="Freeform mode arrives in M6"
            className="flex h-7 cursor-not-allowed items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-500"
          >
            <Lock className="h-3 w-3" />
            <span>Freeform</span>
            <span className="rounded bg-slate-800/80 px-1 py-px text-[9px] font-semibold tracking-wide text-slate-400">
              M6
            </span>
          </button>
        </div>

        <span aria-hidden="true" className="h-5 w-px shrink-0 bg-slate-800" />

        <div
          role="group"
          aria-label="Diagram type"
          className="flex items-center rounded-lg border border-slate-800 bg-slate-950/70 p-0.5"
        >
          <button
            type="button"
            aria-pressed={diagramType === 'flowchart'}
            onClick={() => handleDiagramTypeClick('flowchart')}
            className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-500 ${
              diagramType === 'flowchart'
                ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/40 ring-inset'
                : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
            }`}
          >
            <Workflow className="h-3.5 w-3.5" />
            <span>Flowchart</span>
          </button>
          <button
            type="button"
            aria-pressed={diagramType === 'sequence'}
            onClick={() => handleDiagramTypeClick('sequence')}
            className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-500 ${
              diagramType === 'sequence'
                ? 'bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-500/40 ring-inset'
                : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
            }`}
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            <span>Sequence</span>
          </button>
        </div>
      </div>

      {/* Right: Undo/Redo + Export menu */}
      <div className="flex shrink-0 items-center gap-1.5">
        <div className="flex items-center gap-0.5 rounded-lg border border-slate-800 bg-slate-950/70 p-0.5">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo (Ctrl+Z)"
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-300 transition hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-500 disabled:cursor-not-allowed disabled:text-slate-600 disabled:hover:bg-transparent"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            aria-label="Redo (Ctrl+Y)"
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-300 transition hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-500 disabled:cursor-not-allowed disabled:text-slate-600 disabled:hover:bg-transparent"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          data-testid="open-import-ai-modal-btn"
          onClick={() => {
            setIsFileMenuOpen(false);
            setIsExportMenuOpen(false);
            setImportModalOpen(true);
          }}
          title="AI JSON veya Markdown içe aktar"
          className="flex h-8 items-center gap-1.5 rounded-md border border-indigo-500/40 bg-indigo-950/50 px-2.5 text-xs font-medium text-indigo-200 transition hover:border-indigo-400/60 hover:bg-indigo-900/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
        >
          <Sparkles className="h-3.5 w-3.5 text-indigo-300" />
          <span>AI İçe Aktar</span>
        </button>

        <div ref={exportMenuRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setIsFileMenuOpen(false);
              setExportNotice(null);
              setIsExportMenuOpen((prev) => !prev);
            }}
            aria-expanded={isExportMenuOpen}
            aria-haspopup="menu"
            className="flex h-8 items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-800 px-2.5 text-xs font-medium text-slate-100 transition hover:border-slate-600 hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
          >
            <Download className="h-3.5 w-3.5 text-sky-400" />
            <span>Export</span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          </button>

          {isExportMenuOpen && (
            <div
              role="menu"
              aria-label="Export options"
              className="absolute top-full right-0 mt-1.5 w-64 overflow-hidden rounded-lg border border-slate-700 bg-slate-900 shadow-xl shadow-black/50"
            >
              <div className="p-1.5">
                {EXPORT_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  return (
                    <button
                      key={option.format}
                      type="button"
                      role="menuitem"
                      onClick={() => handleExportClick(option.format)}
                      className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition hover:bg-slate-800"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-slate-400" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-100">
                          <span>Export {option.label}</span>
                          {onCopyPromptTemplate && (
                <div className="border-t border-slate-800 p-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onCopyPromptTemplate();
                      setIsExportMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition hover:bg-slate-800"
                  >
                    <Copy className="h-4 w-4 shrink-0 text-indigo-400" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-indigo-200">
                        Prompt Şablonu Kopyala
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        LLM için JSON şema promptu
                      </div>
                    </div>
                  </button>
                </div>
              )}

              {!onExport && (
                            <span className="rounded bg-amber-500/15 px-1 py-px text-[9px] font-semibold tracking-wide text-amber-300">
                              M4
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[11px] text-slate-400">
                          {option.description}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {onCopyPromptTemplate && (
                <div className="border-t border-slate-800 p-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onCopyPromptTemplate();
                      setIsExportMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition hover:bg-slate-800"
                  >
                    <Copy className="h-4 w-4 shrink-0 text-indigo-400" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-indigo-200">
                        Prompt Şablonu Kopyala
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        LLM için JSON şema promptu
                      </div>
                    </div>
                  </button>
                </div>
              )}

              {!onExport && (
                <div className="border-t border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px] text-slate-400">
                  {exportNotice ?? 'Placeholder menu — exporters land in M4.'}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
