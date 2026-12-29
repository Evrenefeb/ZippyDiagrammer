import {
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  ArrowRightLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileCode2,
  FileJson,
  FileText,
  Pencil,
  Redo2,
  Sparkles,
  Trash2,
  Undo2,
  Workflow,
  X,
  Zap,
} from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import { defaultAdapterRegistry } from '@/core/adapters';
import { ThemeDefinitionSchema, type DiagramType } from '@/core/schema';
import {
  ConfirmActionDialog,
  HelpModals,
  type ConfirmActionState,
  type HelpModalKind,
} from './HelpModals';
import {
  dispatchTopBarCommand,
  type FlowchartDirectionCommand,
} from './menuCommands';
import {
  DIAGRAM_TEMPLATE_PRESETS,
  FLOWCHART_DIRECTION_OPTIONS,
  TOP_BAR_LABELS,
  type DiagramTemplatePreset,
} from './menuLabels';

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

type TopMenuKey =
  | 'file'
  | 'edit'
  | 'diagram'
  | 'view'
  | 'run'
  | 'help'
  | 'quick-type'
  | 'quick-export'
  | null;

const EXPORT_OPTIONS: readonly {
  readonly format: ExportFormat;
  readonly label: string;
  readonly description: string;
  readonly icon: typeof FileJson;
}[] = [
  {
    format: 'json',
    label: TOP_BAR_LABELS.file.exportJson,
    description: TOP_BAR_LABELS.file.exportJsonDesc,
    icon: FileJson,
  },
  {
    format: 'md',
    label: TOP_BAR_LABELS.file.exportMd,
    description: TOP_BAR_LABELS.file.exportMdDesc,
    icon: FileText,
  },
  {
    format: 'svg',
    label: TOP_BAR_LABELS.file.exportSvg,
    description: TOP_BAR_LABELS.file.exportSvgDesc,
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

function MenuSeparator() {
  return <div role="separator" className="my-1 h-px bg-slate-800" />;
}

interface MenuItemProps {
  readonly label: string;
  readonly shortcut?: string;
  readonly checked?: boolean;
  readonly disabled?: boolean;
  readonly danger?: boolean;
  readonly onClick: () => void;
}

function MenuItem({
  label,
  shortcut,
  checked,
  disabled = false,
  danger = false,
  onClick,
}: MenuItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition disabled:cursor-not-allowed disabled:opacity-40 ${
        danger
          ? 'text-rose-300 hover:bg-rose-500/15 hover:text-rose-200'
          : 'text-slate-200 hover:bg-slate-800 hover:text-white'
      }`}
    >
      <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
        {checked && <Check className="h-3.5 w-3.5 text-sky-400" />}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {shortcut && (
        <span className="ml-3 shrink-0 font-mono text-[10px] text-slate-500">
          {shortcut}
        </span>
      )}
    </button>
  );
}

function SubMenuItem({
  label,
  disabled = false,
  children,
}: {
  readonly label: string;
  readonly disabled?: boolean;
  readonly children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div
      className="relative"
      onMouseEnter={() => {
        if (!disabled) {
          setOpen(true);
        }
      }}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => {
          if (!disabled) {
            setOpen((prev) => !prev);
          }
        }}
        className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-slate-200 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
      >
        <span className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
      </button>

      {open && !disabled && (
        <div
          role="menu"
          className="absolute top-0 left-full z-50 ml-1 min-w-56 rounded-lg border border-slate-700 bg-slate-900 p-1.5 shadow-xl shadow-black/60"
        >
          {children}
        </div>
      )}
    </div>
  );
}

/**
 * Single-row hybrid desktop/studio Top Bar (`docs/top-bar-menu-tree.md`):
 * - Left: Logo + 6 native-style dropdown menus (Dosya, Düzenle, Diyagram, Görünüm, Oynat, Yardım)
 * - Center: Inline editable diagram title + compact diagram type selector
 * - Right: Quick Undo/Redo, AI Import, and Export dropdown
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
  const mermaidSource = store((s) => s.mermaidSource);
  const savedDiagrams = store((s) => s.savedDiagrams);
  const selectedElementId = store((s) => s.selectedElementId);
  const hideMetadataComments = store((s) => s.hideMetadataComments);
  const sidebarTab = store((s) => s.sidebarTab);
  const playbackMode = store((s) => s.playbackMode);
  const animation = store((s) => s.animation);
  const simulationSteps = store((s) => s.simulationSteps);
  const canUndo = store((s) => s.canUndo);
  const canRedo = store((s) => s.canRedo);

  const setTitle = store((s) => s.setTitle);
  const setDiagramType = store((s) => s.setDiagramType);
  const setMermaidSource = store((s) => s.setMermaidSource);
  const applyCanvasMutation = store((s) => s.applyCanvasMutation);
  const setSelectedElementId = store((s) => s.setSelectedElementId);
  const setHideMetadataComments = store((s) => s.setHideMetadataComments);
  const setSidebarTab = store((s) => s.setSidebarTab);
  const setPlaybackMode = store((s) => s.setPlaybackMode);
  const setAutoRun = store((s) => s.setAutoRun);
  const removeAnimationRule = store((s) => s.removeAnimationRule);
  const removeSimulationStep = store((s) => s.removeSimulationStep);
  const setImportModalOpen = store((s) => s.setImportModalOpen);
  const upsertCustomTheme = store((s) => s.upsertCustomTheme);
  const setActiveThemeId = store((s) => s.setActiveThemeId);
  const createNewDiagram = store((s) => s.createNewDiagram);
  const openDiagram = store((s) => s.openDiagram);
  const saveCurrentDiagram = store((s) => s.saveCurrentDiagram);
  const deleteDiagram = store((s) => s.deleteDiagram);
  const undo = store((s) => s.undo);
  const redo = store((s) => s.redo);

  const [openMenu, setOpenMenu] = useState<TopMenuKey>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(title);
  const [isSaving, setIsSaving] = useState(false);
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [gridVisible, setGridVisible] = useState(true);
  const [activeHelpModal, setActiveHelpModal] = useState<HelpModalKind>(null);
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmActionState | null>(
    null,
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const headerRef = useRef<HTMLElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const themeFileInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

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

  // Close open dropdown menu on outside click or Escape.
  useEffect(() => {
    if (!openMenu) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }
      if (!headerRef.current?.contains(target)) {
        setOpenMenu(null);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenu(null);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [openMenu]);

  const startTitleEdit = useCallback(() => {
    setOpenMenu(null);
    setTitleDraft(title);
    setIsEditingTitle(true);
  }, [title]);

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

  const handleSave = useCallback(async () => {
    if (isSaving) {
      return;
    }
    setOpenMenu(null);
    setIsSaving(true);
    try {
      await saveCurrentDiagram();
      showToast(TOP_BAR_LABELS.toasts.saved);
    } finally {
      setIsSaving(false);
    }
  }, [isSaving, saveCurrentDiagram, showToast]);

  const handleCreate = useCallback(
    async (nextType: DiagramType) => {
      setOpenMenu(null);
      await createNewDiagram({ diagramType: nextType });
    },
    [createNewDiagram],
  );

  const handleOpen = useCallback(
    async (id: string) => {
      setOpenMenu(null);
      await openDiagram(id);
    },
    [openDiagram],
  );

  const handleDiagramTypeClick = useCallback(
    (nextType: DiagramType) => {
      setOpenMenu(null);
      if (onDiagramTypeSelect) {
        onDiagramTypeSelect(nextType);
        return;
      }
      setDiagramType(nextType, 'system');
    },
    [onDiagramTypeSelect, setDiagramType],
  );

  const handleCopyMermaid = useCallback(() => {
    setOpenMenu(null);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(mermaidSource);
    }
    showToast(TOP_BAR_LABELS.toasts.mermaidCopied);
  }, [mermaidSource, showToast]);

  const handleCopyPrompt = useCallback(() => {
    setOpenMenu(null);
    if (onCopyPromptTemplate) {
      onCopyPromptTemplate();
      showToast(TOP_BAR_LABELS.toasts.promptCopied);
    }
  }, [onCopyPromptTemplate, showToast]);

  const handleExportClick = useCallback(
    (format: ExportFormat) => {
      setOpenMenu(null);
      if (onExport) {
        onExport(format);
      }
    },
    [onExport],
  );

  const handleDeleteSelected = useCallback(() => {
    setOpenMenu(null);
    if (!selectedElementId) {
      return;
    }
    const result = applyCanvasMutation(
      { type: 'delete-element', zdId: selectedElementId },
      'canvas',
    );
    if (result.ok) {
      setSelectedElementId(null);
    }
  }, [applyCanvasMutation, selectedElementId, setSelectedElementId]);

  const handleToggleSidebar = useCallback(() => {
    setOpenMenu(null);
    setSidebarVisible((prev) => !prev);
    dispatchTopBarCommand({ type: 'toggle-sidebar' });
  }, []);

  const handleToggleGrid = useCallback(() => {
    setOpenMenu(null);
    setGridVisible((prev) => !prev);
    dispatchTopBarCommand({ type: 'toggle-grid' });
  }, []);

  const handleFullscreen = useCallback(() => {
    setOpenMenu(null);
    if (typeof document === 'undefined') {
      return;
    }
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const handleApplyTemplate = useCallback(
    (preset: DiagramTemplatePreset) => {
      setOpenMenu(null);
      setSelectedElementId(null);
      setDiagramType(preset.diagramType, 'system');
      setMermaidSource(preset.mermaidSource, 'system');
    },
    [setDiagramType, setMermaidSource, setSelectedElementId],
  );

  const handleResetToDefaultTemplate = useCallback(() => {
    setOpenMenu(null);
    setPendingConfirm({
      title: TOP_BAR_LABELS.confirm.resetTemplateTitle,
      message: TOP_BAR_LABELS.confirm.resetTemplateMessage,
      onConfirm: () => {
        const adapter = defaultAdapterRegistry.get(diagramType);
        if (adapter) {
          setSelectedElementId(null);
          setMermaidSource(adapter.defaultTemplate, 'system');
        }
      },
    });
  }, [diagramType, setMermaidSource, setSelectedElementId]);

  const handleClearAnimations = useCallback(() => {
    setOpenMenu(null);
    setPendingConfirm({
      title: TOP_BAR_LABELS.confirm.clearAnimationsTitle,
      message: TOP_BAR_LABELS.confirm.clearAnimationsMessage,
      onConfirm: () => {
        const ids = store.getState().animation.rules.map((r) => r.id);
        for (const id of ids) {
          removeAnimationRule(id, 'system');
        }
      },
    });
  }, [removeAnimationRule, store]);

  const handleClearSimulations = useCallback(() => {
    setOpenMenu(null);
    setPendingConfirm({
      title: TOP_BAR_LABELS.confirm.clearSimulationsTitle,
      message: TOP_BAR_LABELS.confirm.clearSimulationsMessage,
      onConfirm: () => {
        const ids = store.getState().simulationSteps.map((s) => s.id);
        for (const id of ids) {
          removeSimulationStep(id, 'system');
        }
      },
    });
  }, [removeSimulationStep, store]);

  const handleDeleteCurrentDiagram = useCallback(() => {
    setOpenMenu(null);
    setPendingConfirm({
      title: TOP_BAR_LABELS.confirm.deleteDiagramTitle,
      message: TOP_BAR_LABELS.confirm.deleteDiagramMessage,
      onConfirm: async () => {
        await deleteDiagram(documentId);
      },
    });
  }, [deleteDiagram, documentId]);

  const handleThemeFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    try {
      const rawText = await file.text();
      const parsedJson: unknown = JSON.parse(rawText);
      const validated = ThemeDefinitionSchema.parse(parsedJson);
      await upsertCustomTheme(validated);
      setActiveThemeId(validated.id, 'system');
      setSidebarTab('theme');
      showToast(TOP_BAR_LABELS.toasts.themeImported);
    } catch {
      showToast(TOP_BAR_LABELS.toasts.themeImportError);
    }
  };

  // Global conflict-free keyboard shortcuts (`docs/top-bar-menu-tree.md`)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const isMod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      const editable =
        isEditableElement(event.target) ||
        isEditableElement(document.activeElement);

      // Ctrl+S: Save (works globally)
      if (isMod && !event.altKey && !event.shiftKey && key === 's') {
        event.preventDefault();
        void handleSave();
        return;
      }

      // Ctrl+B: Toggle Sidebar
      if (isMod && !event.altKey && !event.shiftKey && key === 'b') {
        event.preventDefault();
        handleToggleSidebar();
        return;
      }

      // Ctrl+/ : Open Keyboard Shortcuts modal
      if (isMod && !event.altKey && (event.key === '/' || event.code === 'Slash')) {
        event.preventDefault();
        setActiveHelpModal((prev) => (prev === 'shortcuts' ? null : 'shortcuts'));
        return;
      }

      // Ctrl+= / Ctrl+- / Ctrl+0 : Canvas Zoom / Fit (Figma-style)
      if (isMod && !event.altKey && !event.shiftKey) {
        if (event.key === '=' || event.key === '+') {
          event.preventDefault();
          dispatchTopBarCommand({ type: 'zoom-in' });
          return;
        }
        if (event.key === '-') {
          event.preventDefault();
          dispatchTopBarCommand({ type: 'zoom-out' });
          return;
        }
        if (event.key === '0') {
          event.preventDefault();
          dispatchTopBarCommand({ type: 'fit-view' });
          return;
        }
      }

      // Alt+Shift+... (safe from DevTools & AltGr collisions)
      if (event.altKey && event.shiftKey && !isMod) {
        if (key === 'f') {
          event.preventDefault();
          void handleCreate('flowchart');
          return;
        }
        if (key === 's') {
          event.preventDefault();
          void handleCreate('sequence');
          return;
        }
        if (key === 'i') {
          event.preventDefault();
          setImportModalOpen(true);
          return;
        }
        if (key === 'c') {
          event.preventDefault();
          handleCopyMermaid();
          return;
        }
      }

      // Alt+1 / Alt+2 / Alt+3: Switch Sidebar tabs
      if (event.altKey && !event.shiftKey && !isMod) {
        if (event.key === '1') {
          event.preventDefault();
          setSidebarTab('code');
          return;
        }
        if (event.key === '2') {
          event.preventDefault();
          setSidebarTab('simulation');
          return;
        }
        if (event.key === '3') {
          event.preventDefault();
          setSidebarTab('theme');
          return;
        }
      }

      // Remaining shortcuts only fire when focus is outside editable inputs & CodeMirror
      if (editable) {
        return;
      }

      // Undo / Redo
      if (isMod && !event.altKey) {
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
          return;
        }
      }

      // F2: Rename diagram
      if (event.key === 'F2' && !isMod && !event.altKey && !event.shiftKey) {
        event.preventDefault();
        startTitleEdit();
        return;
      }

      // Delete: Delete selected element
      if (event.key === 'Delete' && !isMod && !event.altKey && !event.shiftKey) {
        if (store.getState().selectedElementId) {
          event.preventDefault();
          handleDeleteSelected();
        }
        return;
      }

      // Playback shortcuts (Space / ArrowLeft / ArrowRight)
      if (!isMod && !event.altKey && !event.shiftKey) {
        if (event.code === 'Space') {
          event.preventDefault();
          dispatchTopBarCommand({ type: 'playback-toggle' });
          return;
        }
        if (event.key === 'ArrowLeft') {
          if (store.getState().playbackMode === 'simulation') {
            event.preventDefault();
            dispatchTopBarCommand({ type: 'playback-prev' });
          }
          return;
        }
        if (event.key === 'ArrowRight') {
          if (store.getState().playbackMode === 'simulation') {
            event.preventDefault();
            dispatchTopBarCommand({ type: 'playback-next' });
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleCopyMermaid,
    handleCreate,
    handleDeleteSelected,
    handleSave,
    handleToggleSidebar,
    setImportModalOpen,
    setSidebarTab,
    startTitleEdit,
    store,
  ]);

  const isTopBarMenuOpen =
    openMenu === 'file' ||
    openMenu === 'edit' ||
    openMenu === 'diagram' ||
    openMenu === 'view' ||
    openMenu === 'run' ||
    openMenu === 'help';

  const handleMenuTriggerClick = (menu: Exclude<TopMenuKey, null>) => {
    setOpenMenu((prev) => (prev === menu ? null : menu));
  };

  const handleMenuTriggerHover = (menu: Exclude<TopMenuKey, null>) => {
    if (isTopBarMenuOpen) {
      setOpenMenu(menu);
    }
  };

  const menuButtonClass = (menu: TopMenuKey) =>
    `flex h-7 items-center rounded-md px-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-sky-500 ${
      openMenu === menu
        ? 'bg-slate-800 text-white'
        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
    }`;

  return (
    <>
      <header
        ref={headerRef}
        className="relative z-30 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/95 px-3 text-slate-100 select-none"
      >
        {/* Hidden input for .theme.json import */}
        <input
          ref={themeFileInputRef}
          type="file"
          accept=".json,.theme.json"
          className="hidden"
          onChange={(e) => void handleThemeFileChange(e)}
        />

        {/* LEFT: Brand icon + 6 native desktop menus */}
        <div className="flex shrink-0 items-center gap-1">
          <span
            title={TOP_BAR_LABELS.brandName}
            aria-hidden="true"
            className="mr-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-sm shadow-sky-950/50"
          >
            <Zap className="h-4 w-4" strokeWidth={2.25} />
          </span>

          <nav
            role="menubar"
            aria-label="Ana menü çubuğu"
            className="flex items-center gap-0.5"
          >
            {/* 1. DOSYA */}
            <div className="relative">
              <button
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={openMenu === 'file'}
                onClick={() => handleMenuTriggerClick('file')}
                onMouseEnter={() => handleMenuTriggerHover('file')}
                className={menuButtonClass('file')}
              >
                {TOP_BAR_LABELS.menus.file}
              </button>

              {openMenu === 'file' && (
                <div
                  role="menu"
                  aria-label={TOP_BAR_LABELS.menus.file}
                  className="absolute top-full left-0 z-40 mt-1.5 w-64 rounded-lg border border-slate-700 bg-slate-900 p-1.5 shadow-xl shadow-black/60"
                >
                  <SubMenuItem label={TOP_BAR_LABELS.file.newDiagram}>
                    <MenuItem
                      label={TOP_BAR_LABELS.file.newFlowchart}
                      shortcut="Alt+Shift+F"
                      onClick={() => void handleCreate('flowchart')}
                    />
                    <MenuItem
                      label={TOP_BAR_LABELS.file.newSequence}
                      shortcut="Alt+Shift+S"
                      onClick={() => void handleCreate('sequence')}
                    />
                  </SubMenuItem>

                  <SubMenuItem
                    label={`${TOP_BAR_LABELS.file.savedDiagrams} (${savedDiagrams.length})`}
                  >
                    {savedDiagrams.length === 0 ? (
                      <p className="px-2.5 py-2 text-xs text-slate-500">
                        {TOP_BAR_LABELS.file.noSavedDiagrams}
                      </p>
                    ) : (
                      <div className="max-h-60 space-y-0.5 overflow-y-auto">
                        {savedDiagrams.map((item) => {
                          const isActive = item.id === documentId;
                          return (
                            <div
                              key={item.id}
                              className="flex items-center gap-1 rounded-md"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => void handleOpen(item.id)}
                                className={`flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition ${
                                  isActive
                                    ? 'bg-sky-500/15 text-sky-200'
                                    : 'text-slate-200 hover:bg-slate-800'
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
                                <span className="ml-auto shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400 capitalize">
                                  {item.diagramType}
                                </span>
                              </button>
                              <button
                                type="button"
                                aria-label={`Sil: ${item.title}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  void deleteDiagram(item.id);
                                }}
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-400"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </SubMenuItem>

                  <MenuItem
                    label={
                      isSaving ? TOP_BAR_LABELS.file.saving : TOP_BAR_LABELS.file.save
                    }
                    shortcut="Ctrl+S"
                    disabled={isSaving}
                    onClick={() => void handleSave()}
                  />
                  <MenuItem
                    label={TOP_BAR_LABELS.file.rename}
                    shortcut="F2"
                    onClick={startTitleEdit}
                  />

                  <MenuSeparator />

                  <SubMenuItem label={TOP_BAR_LABELS.file.import}>
                    <MenuItem
                      label={TOP_BAR_LABELS.file.importAi}
                      shortcut="Alt+Shift+I"
                      onClick={() => {
                        setOpenMenu(null);
                        setImportModalOpen(true);
                      }}
                    />
                    <MenuItem
                      label={TOP_BAR_LABELS.file.importTheme}
                      onClick={() => {
                        setOpenMenu(null);
                        themeFileInputRef.current?.click();
                      }}
                    />
                  </SubMenuItem>

                  <SubMenuItem label={TOP_BAR_LABELS.file.export}>
                    {EXPORT_OPTIONS.map((opt) => (
                      <MenuItem
                        key={opt.format}
                        label={opt.label}
                        disabled={!onExport}
                        onClick={() => handleExportClick(opt.format)}
                      />
                    ))}
                    {onCopyPromptTemplate && (
                      <>
                        <MenuSeparator />
                        <MenuItem
                          label={TOP_BAR_LABELS.file.copyPrompt}
                          onClick={handleCopyPrompt}
                        />
                      </>
                    )}
                  </SubMenuItem>

                  <MenuSeparator />

                  <MenuItem
                    label={TOP_BAR_LABELS.file.deleteCurrent}
                    danger
                    onClick={handleDeleteCurrentDiagram}
                  />
                </div>
              )}
            </div>

            {/* 2. DÜZENLE */}
            <div className="relative">
              <button
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={openMenu === 'edit'}
                onClick={() => handleMenuTriggerClick('edit')}
                onMouseEnter={() => handleMenuTriggerHover('edit')}
                className={menuButtonClass('edit')}
              >
                {TOP_BAR_LABELS.menus.edit}
              </button>

              {openMenu === 'edit' && (
                <div
                  role="menu"
                  aria-label={TOP_BAR_LABELS.menus.edit}
                  className="absolute top-full left-0 z-40 mt-1.5 w-64 rounded-lg border border-slate-700 bg-slate-900 p-1.5 shadow-xl shadow-black/60"
                >
                  <MenuItem
                    label={TOP_BAR_LABELS.edit.undo}
                    shortcut="Ctrl+Z"
                    disabled={!canUndo}
                    onClick={() => {
                      setOpenMenu(null);
                      undo();
                    }}
                  />
                  <MenuItem
                    label={TOP_BAR_LABELS.edit.redo}
                    shortcut="Ctrl+Y"
                    disabled={!canRedo}
                    onClick={() => {
                      setOpenMenu(null);
                      redo();
                    }}
                  />

                  <MenuSeparator />

                  <MenuItem
                    label={TOP_BAR_LABELS.edit.copyMermaid}
                    shortcut="Alt+Shift+C"
                    onClick={handleCopyMermaid}
                  />
                  <MenuItem
                    label={TOP_BAR_LABELS.edit.deleteSelected}
                    shortcut="Delete"
                    disabled={!selectedElementId}
                    onClick={handleDeleteSelected}
                  />

                  <MenuSeparator />

                  <MenuItem
                    label={TOP_BAR_LABELS.edit.autoLayout}
                    disabled={diagramType !== 'flowchart'}
                    onClick={() => {
                      setOpenMenu(null);
                      dispatchTopBarCommand({ type: 'auto-layout' });
                    }}
                  />
                  <MenuItem
                    label={TOP_BAR_LABELS.edit.clearAnimations}
                    disabled={animation.rules.length === 0}
                    danger
                    onClick={handleClearAnimations}
                  />
                  <MenuItem
                    label={TOP_BAR_LABELS.edit.clearSimulations}
                    disabled={simulationSteps.length === 0}
                    danger
                    onClick={handleClearSimulations}
                  />
                </div>
              )}
            </div>

            {/* 3. DİYAGRAM */}
            <div className="relative">
              <button
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={openMenu === 'diagram'}
                onClick={() => handleMenuTriggerClick('diagram')}
                onMouseEnter={() => handleMenuTriggerHover('diagram')}
                className={menuButtonClass('diagram')}
              >
                {TOP_BAR_LABELS.menus.diagram}
              </button>

              {openMenu === 'diagram' && (
                <div
                  role="menu"
                  aria-label={TOP_BAR_LABELS.menus.diagram}
                  className="absolute top-full left-0 z-40 mt-1.5 w-64 rounded-lg border border-slate-700 bg-slate-900 p-1.5 shadow-xl shadow-black/60"
                >
                  <SubMenuItem label={TOP_BAR_LABELS.diagram.type}>
                    <MenuItem
                      label={TOP_BAR_LABELS.diagram.flowchart}
                      checked={diagramType === 'flowchart'}
                      onClick={() => handleDiagramTypeClick('flowchart')}
                    />
                    <MenuItem
                      label={TOP_BAR_LABELS.diagram.sequence}
                      checked={diagramType === 'sequence'}
                      onClick={() => handleDiagramTypeClick('sequence')}
                    />
                  </SubMenuItem>

                  <SubMenuItem
                    label={TOP_BAR_LABELS.diagram.direction}
                    disabled={diagramType !== 'flowchart'}
                  >
                    {FLOWCHART_DIRECTION_OPTIONS.map((dir) => (
                      <MenuItem
                        key={dir.value}
                        label={dir.label}
                        onClick={() => {
                          setOpenMenu(null);
                          dispatchTopBarCommand({
                            type: 'set-direction',
                            direction: dir.value as FlowchartDirectionCommand,
                          });
                        }}
                      />
                    ))}
                  </SubMenuItem>

                  <MenuSeparator />

                  <SubMenuItem label={TOP_BAR_LABELS.diagram.templates}>
                    {DIAGRAM_TEMPLATE_PRESETS.map((preset) => (
                      <MenuItem
                        key={preset.id}
                        label={preset.label}
                        onClick={() => handleApplyTemplate(preset)}
                      />
                    ))}
                  </SubMenuItem>

                  <MenuSeparator />

                  <MenuItem
                    label={TOP_BAR_LABELS.diagram.resetDefault}
                    danger
                    onClick={handleResetToDefaultTemplate}
                  />
                </div>
              )}
            </div>

            {/* 4. GÖRÜNÜM */}
            <div className="relative">
              <button
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={openMenu === 'view'}
                onClick={() => handleMenuTriggerClick('view')}
                onMouseEnter={() => handleMenuTriggerHover('view')}
                className={menuButtonClass('view')}
              >
                {TOP_BAR_LABELS.menus.view}
              </button>

              {openMenu === 'view' && (
                <div
                  role="menu"
                  aria-label={TOP_BAR_LABELS.menus.view}
                  className="absolute top-full left-0 z-40 mt-1.5 w-64 rounded-lg border border-slate-700 bg-slate-900 p-1.5 shadow-xl shadow-black/60"
                >
                  <MenuItem
                    label={TOP_BAR_LABELS.view.toggleSidebar}
                    shortcut="Ctrl+B"
                    checked={sidebarVisible}
                    onClick={handleToggleSidebar}
                  />

                  <MenuSeparator />

                  <MenuItem
                    label={TOP_BAR_LABELS.view.codePanel}
                    shortcut="Alt+1"
                    checked={sidebarTab === 'code'}
                    onClick={() => {
                      setOpenMenu(null);
                      setSidebarTab('code');
                    }}
                  />
                  <MenuItem
                    label={TOP_BAR_LABELS.view.simulationPanel}
                    shortcut="Alt+2"
                    checked={sidebarTab === 'simulation'}
                    onClick={() => {
                      setOpenMenu(null);
                      setSidebarTab('simulation');
                    }}
                  />
                  <MenuItem
                    label={TOP_BAR_LABELS.view.themePanel}
                    shortcut="Alt+3"
                    checked={sidebarTab === 'theme'}
                    onClick={() => {
                      setOpenMenu(null);
                      setSidebarTab('theme');
                    }}
                  />

                  <MenuSeparator />

                  <MenuItem
                    label={TOP_BAR_LABELS.view.zoomIn}
                    shortcut="Ctrl+="
                    onClick={() => {
                      setOpenMenu(null);
                      dispatchTopBarCommand({ type: 'zoom-in' });
                    }}
                  />
                  <MenuItem
                    label={TOP_BAR_LABELS.view.zoomOut}
                    shortcut="Ctrl+-"
                    onClick={() => {
                      setOpenMenu(null);
                      dispatchTopBarCommand({ type: 'zoom-out' });
                    }}
                  />
                  <MenuItem
                    label={TOP_BAR_LABELS.view.fitView}
                    shortcut="Ctrl+0"
                    onClick={() => {
                      setOpenMenu(null);
                      dispatchTopBarCommand({ type: 'fit-view' });
                    }}
                  />

                  <MenuSeparator />

                  <MenuItem
                    label={TOP_BAR_LABELS.view.toggleGrid}
                    checked={gridVisible}
                    onClick={handleToggleGrid}
                  />
                  <MenuItem
                    label={TOP_BAR_LABELS.view.showMetadata}
                    checked={!hideMetadataComments}
                    onClick={() => {
                      setOpenMenu(null);
                      setHideMetadataComments(!hideMetadataComments);
                    }}
                  />
                  <MenuItem
                    label={TOP_BAR_LABELS.view.fullscreen}
                    onClick={handleFullscreen}
                  />
                </div>
              )}
            </div>

            {/* 5. OYNAT */}
            <div className="relative">
              <button
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={openMenu === 'run'}
                onClick={() => handleMenuTriggerClick('run')}
                onMouseEnter={() => handleMenuTriggerHover('run')}
                className={menuButtonClass('run')}
              >
                {TOP_BAR_LABELS.menus.run}
              </button>

              {openMenu === 'run' && (
                <div
                  role="menu"
                  aria-label={TOP_BAR_LABELS.menus.run}
                  className="absolute top-full left-0 z-40 mt-1.5 w-60 rounded-lg border border-slate-700 bg-slate-900 p-1.5 shadow-xl shadow-black/60"
                >
                  <MenuItem
                    label={TOP_BAR_LABELS.run.modeAnimation}
                    checked={playbackMode === 'animation'}
                    onClick={() => {
                      setOpenMenu(null);
                      setPlaybackMode('animation');
                    }}
                  />
                  <MenuItem
                    label={TOP_BAR_LABELS.run.modeSimulation}
                    checked={playbackMode === 'simulation'}
                    onClick={() => {
                      setOpenMenu(null);
                      setPlaybackMode('simulation');
                    }}
                  />

                  <MenuSeparator />

                  <MenuItem
                    label={TOP_BAR_LABELS.run.playPause}
                    shortcut="Space"
                    onClick={() => {
                      setOpenMenu(null);
                      dispatchTopBarCommand({ type: 'playback-toggle' });
                    }}
                  />
                  <MenuItem
                    label={TOP_BAR_LABELS.run.stopReset}
                    onClick={() => {
                      setOpenMenu(null);
                      dispatchTopBarCommand({ type: 'playback-reset' });
                    }}
                  />

                  <MenuSeparator />

                  <MenuItem
                    label={TOP_BAR_LABELS.run.prevStep}
                    shortcut="←"
                    disabled={
                      playbackMode !== 'simulation' || simulationSteps.length === 0
                    }
                    onClick={() => {
                      setOpenMenu(null);
                      dispatchTopBarCommand({ type: 'playback-prev' });
                    }}
                  />
                  <MenuItem
                    label={TOP_BAR_LABELS.run.nextStep}
                    shortcut="→"
                    disabled={
                      playbackMode !== 'simulation' || simulationSteps.length === 0
                    }
                    onClick={() => {
                      setOpenMenu(null);
                      dispatchTopBarCommand({ type: 'playback-next' });
                    }}
                  />

                  <MenuSeparator />

                  <MenuItem
                    label={TOP_BAR_LABELS.run.toggleAutoRun}
                    checked={animation.autoRun}
                    onClick={() => {
                      setOpenMenu(null);
                      setAutoRun(!animation.autoRun, 'system');
                    }}
                  />
                </div>
              )}
            </div>

            {/* 6. YARDIM */}
            <div className="relative">
              <button
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={openMenu === 'help'}
                onClick={() => handleMenuTriggerClick('help')}
                onMouseEnter={() => handleMenuTriggerHover('help')}
                className={menuButtonClass('help')}
              >
                {TOP_BAR_LABELS.menus.help}
              </button>

              {openMenu === 'help' && (
                <div
                  role="menu"
                  aria-label={TOP_BAR_LABELS.menus.help}
                  className="absolute top-full left-0 z-40 mt-1.5 w-60 rounded-lg border border-slate-700 bg-slate-900 p-1.5 shadow-xl shadow-black/60"
                >
                  <MenuItem
                    label={TOP_BAR_LABELS.help.shortcuts}
                    shortcut="Ctrl+/"
                    onClick={() => {
                      setOpenMenu(null);
                      setActiveHelpModal('shortcuts');
                    }}
                  />
                  <MenuItem
                    label={TOP_BAR_LABELS.help.mermaidGuide}
                    onClick={() => {
                      setOpenMenu(null);
                      setActiveHelpModal('mermaid-guide');
                    }}
                  />
                  <MenuSeparator />
                  <MenuItem
                    label={TOP_BAR_LABELS.help.about}
                    onClick={() => {
                      setOpenMenu(null);
                      setActiveHelpModal('about');
                    }}
                  />
                </div>
              )}
            </div>
          </nav>
        </div>

        {/* CENTER: Active document title + Diagram type badge */}
        <div className="flex min-w-0 items-center gap-2">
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
                className="h-7 w-44 min-w-0 rounded-md border border-sky-500 bg-slate-950 px-2 text-xs font-medium text-slate-100 outline-none sm:w-52"
              />
              <button
                type="button"
                aria-label="İptal"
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
              title={TOP_BAR_LABELS.quick.renameTooltip}
              aria-label={`Yeniden adlandır: ${title}`}
              className="group flex h-7 max-w-48 min-w-0 items-center gap-1.5 rounded-md px-2 text-left text-xs font-medium text-slate-200 transition hover:bg-slate-800/80 focus-visible:outline-2 focus-visible:outline-sky-500"
            >
              <span className="truncate">{title}</span>
              <Pencil className="h-3 w-3 shrink-0 text-slate-500 opacity-0 transition group-hover:opacity-100" />
            </button>
          )}

          {/* Compact diagram type badge (scalable for M6) */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => handleMenuTriggerClick('quick-type')}
              aria-haspopup="menu"
              aria-expanded={openMenu === 'quick-type'}
              className={`flex h-7 items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium transition ${
                diagramType === 'flowchart'
                  ? 'border-sky-500/35 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                  : 'border-indigo-500/35 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25'
              }`}
            >
              {diagramType === 'flowchart' ? (
                <Workflow className="h-3 w-3" />
              ) : (
                <ArrowRightLeft className="h-3 w-3" />
              )}
              <span>
                {diagramType === 'flowchart'
                  ? TOP_BAR_LABELS.diagram.flowchart
                  : TOP_BAR_LABELS.diagram.sequence}
              </span>
              <ChevronDown className="h-3 w-3 opacity-75" />
            </button>

            {openMenu === 'quick-type' && (
              <div
                role="menu"
                aria-label={TOP_BAR_LABELS.diagram.type}
                className="absolute top-full left-1/2 z-40 mt-1.5 w-44 -translate-x-1/2 rounded-lg border border-slate-700 bg-slate-900 p-1.5 shadow-xl shadow-black/60"
              >
                <MenuItem
                  label={TOP_BAR_LABELS.diagram.flowchart}
                  checked={diagramType === 'flowchart'}
                  onClick={() => handleDiagramTypeClick('flowchart')}
                />
                <MenuItem
                  label={TOP_BAR_LABELS.diagram.sequence}
                  checked={diagramType === 'sequence'}
                  onClick={() => handleDiagramTypeClick('sequence')}
                />
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Quick Access (Undo/Redo, AI Import, Export) */}
        <div className="flex shrink-0 items-center gap-1.5">
          {toastMessage && (
            <span
              role="status"
              className="hidden rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2 py-1 text-[11px] font-medium text-emerald-200 xl:inline-flex"
            >
              {toastMessage}
            </span>
          )}

          <div className="flex items-center gap-0.5 rounded-lg border border-slate-800 bg-slate-950/70 p-0.5">
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              title={`${TOP_BAR_LABELS.edit.undo} (Ctrl+Z)`}
              aria-label={`${TOP_BAR_LABELS.edit.undo} (Ctrl+Z)`}
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:text-slate-600 disabled:hover:bg-transparent"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              title={`${TOP_BAR_LABELS.edit.redo} (Ctrl+Y)`}
              aria-label={`${TOP_BAR_LABELS.edit.redo} (Ctrl+Y)`}
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:text-slate-600 disabled:hover:bg-transparent"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            data-testid="open-import-ai-modal-btn"
            onClick={() => {
              setOpenMenu(null);
              setImportModalOpen(true);
            }}
            title={`${TOP_BAR_LABELS.file.importAi} (Alt+Shift+I)`}
            className="flex h-8 items-center gap-1.5 rounded-md border border-indigo-500/40 bg-indigo-950/50 px-2.5 text-xs font-medium text-indigo-200 transition hover:border-indigo-400/60 hover:bg-indigo-900/60"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-300" />
            <span className="hidden md:inline">{TOP_BAR_LABELS.quick.aiImport}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => handleMenuTriggerClick('quick-export')}
              aria-expanded={openMenu === 'quick-export'}
              aria-haspopup="menu"
              className="flex h-8 items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-800 px-2.5 text-xs font-medium text-slate-100 transition hover:border-slate-600 hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5 text-sky-400" />
              <span className="hidden sm:inline">{TOP_BAR_LABELS.quick.export}</span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>

            {openMenu === 'quick-export' && (
              <div
                role="menu"
                aria-label={TOP_BAR_LABELS.file.export}
                className="absolute top-full right-0 z-40 mt-1.5 w-64 overflow-hidden rounded-lg border border-slate-700 bg-slate-900 shadow-xl shadow-black/60"
              >
                <div className="p-1.5">
                  {EXPORT_OPTIONS.map((option) => {
                    const Icon = option.icon;
                    return (
                      <button
                        key={option.format}
                        type="button"
                        role="menuitem"
                        disabled={!onExport}
                        onClick={() => handleExportClick(option.format)}
                        className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition hover:bg-slate-800 disabled:opacity-40"
                      >
                        <Icon className="h-4 w-4 shrink-0 text-slate-400" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-slate-100">
                            {option.label}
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
                      onClick={handleCopyPrompt}
                      className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition hover:bg-slate-800"
                    >
                      <Copy className="h-4 w-4 shrink-0 text-indigo-400" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-indigo-200">
                          {TOP_BAR_LABELS.file.copyPrompt}
                        </div>
                        <div className="truncate text-[11px] text-slate-400">
                          {TOP_BAR_LABELS.file.copyPromptDesc}
                        </div>
                      </div>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <HelpModals
        activeModal={activeHelpModal}
        onClose={() => setActiveHelpModal(null)}
      />
      <ConfirmActionDialog
        pending={pendingConfirm}
        onCancel={() => setPendingConfirm(null)}
      />
    </>
  );
}
