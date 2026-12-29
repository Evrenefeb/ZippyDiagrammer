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
  Moon,
  Pencil,
  Redo2,
  Sun,
  Trash2,
  Undo2,
  Workflow,
  X,
  Zap,
} from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import { useProjectStore } from '@/app/store/useProjectStore';
import { defaultAdapterRegistry } from '@/core/adapters';
import { parseImportedProjectJson } from '@/core/export/projectExporter';
import type { DiagramType } from '@/core/schema';
import { deleteProjectFromStorage } from '@/core/storage/projectStorage';
import { defaultAnimatorEngine } from '@/engine/animator';
import { defaultSimulatorEngine } from '@/engine/simulator';
import {
  ConfirmActionDialog,
  HelpModals,
  type ConfirmActionState,
  type HelpModalKind,
} from './HelpModals';
import {
  DEFAULT_GRID_CONFIG,
  dispatchTopBarCommand,
  loadGridConfig,
  saveGridConfig,
  type FlowchartDirectionCommand,
  type GridConfig,
} from './menuCommands';
import {
  DIAGRAM_TEMPLATE_PRESETS,
  FLOWCHART_DIRECTION_OPTIONS,
  GRID_COLOR_PRESETS,
  GRID_SIZE_PRESETS,
  TOP_BAR_LABELS,
  type DiagramTemplatePreset,
} from './menuLabels';

export type ExportFormat = 'json' | 'md' | 'svg';
export type ProjectExportFormat = 'project-json' | 'project-md';

export interface TopBarProps {
  readonly onDiagramTypeSelect?: (type: DiagramType) => void;
  readonly onExport?: (format: ExportFormat) => void;
  readonly onExportProject?: (format: ProjectExportFormat) => void;
  readonly onCopyPromptTemplate?: () => void;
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
  | null;

const DIAGRAM_EXPORT_OPTIONS: readonly {
  readonly format: ExportFormat;
  readonly label: string;
}[] = [
  { format: 'json', label: TOP_BAR_LABELS.diagram.exportJson },
  { format: 'md', label: TOP_BAR_LABELS.diagram.exportMd },
  { format: 'svg', label: TOP_BAR_LABELS.diagram.exportSvg },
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
  readonly swatchColor?: string;
  readonly onClick: () => void;
}

function MenuItem({
  label,
  shortcut,
  checked,
  disabled = false,
  danger = false,
  swatchColor,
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
      {swatchColor && (
        <span
          aria-hidden="true"
          style={{ backgroundColor: swatchColor }}
          className="h-3 w-3 shrink-0 rounded-full border border-slate-600"
        />
      )}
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
 * - `Dosya`: strictly Project lifecycle (New, Saved Projects, Save, Rename, Import/Export Project, Delete)
 * - `Diyagram`: per-type submenus (`Flowchart`, `Sequence`, `Class`) with `Yeni`, `İçe Aktar`, `Dışa Aktar`
 *   plus preserved `Akış Yönü`, `Hazır Şablonlar`, and `Varsayılan Şablona Sıfırla`
 */
export function TopBar({
  onExport,
  onExportProject,
  onCopyPromptTemplate,
  store = useDiagramStore,
}: TopBarProps) {
  const title = store((s) => s.title);
  const diagramType = store((s) => s.diagramType);
  const mermaidSource = store((s) => s.mermaidSource);
  const selectedElementId = store((s) => s.selectedElementId);
  const hideMetadataComments = store((s) => s.hideMetadataComments);
  const playbackMode = store((s) => s.playbackMode);
  const activeThemeId = store((s) => s.activeThemeId);
  const animation = store((s) => s.animation);
  const simulationSteps = store((s) => s.simulationSteps);
  const canUndo = store((s) => s.canUndo);
  const canRedo = store((s) => s.canRedo);

  const setMermaidSource = store((s) => s.setMermaidSource);
  const applyCanvasMutation = store((s) => s.applyCanvasMutation);
  const setSelectedElementId = store((s) => s.setSelectedElementId);
  const setHideMetadataComments = store((s) => s.setHideMetadataComments);
  const setPlaybackMode = store((s) => s.setPlaybackMode);
  const setAutoRun = store((s) => s.setAutoRun);
  const removeAnimationRule = store((s) => s.removeAnimationRule);
  const removeSimulationStep = store((s) => s.removeSimulationStep);
  const setImportModalOpen = store((s) => s.setImportModalOpen);
  const setActiveThemeId = store((s) => s.setActiveThemeId);
  const undo = store((s) => s.undo);
  const redo = store((s) => s.redo);

  const activeProject = useProjectStore((s) => s.activeProject);
  const savedProjects = useProjectStore((s) => s.savedProjects);
  const createProject = useProjectStore((s) => s.createProject);
  const openProject = useProjectStore((s) => s.openProject);
  const saveActiveProject = useProjectStore((s) => s.saveActiveProject);
  const renameProject = useProjectStore((s) => s.renameProject);
  const deleteActiveProject = useProjectStore((s) => s.deleteActiveProject);
  const importProject = useProjectStore((s) => s.importProject);
  const addDiagramToProject = useProjectStore((s) => s.addDiagramToProject);
  const selectDiagram = useProjectStore((s) => s.selectDiagram);
  const renameDiagram = useProjectStore((s) => s.renameDiagram);
  const switchActiveDiagramType = useProjectStore(
    (s) => s.switchActiveDiagramType,
  );

  const hasActiveProject = activeProject !== null;
  const isDark = activeThemeId === 'dark-neon';

  const [openMenu, setOpenMenu] = useState<TopMenuKey>(null);
  const [editingTarget, setEditingTarget] = useState<'diagram' | 'project' | null>(
    null,
  );
  const [titleDraft, setTitleDraft] = useState(title);
  const [leftSidebarVisible, setLeftSidebarVisible] = useState(true);
  const [rightSidebarVisible, setRightSidebarVisible] = useState(true);
  const [gridConfig, setGridConfig] = useState<GridConfig>(() =>
    loadGridConfig(),
  );
  const [activeHelpModal, setActiveHelpModal] = useState<HelpModalKind>(null);
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmActionState | null>(
    null,
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const headerRef = useRef<HTMLElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const projectFileInputRef = useRef<HTMLInputElement>(null);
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
    if (editingTarget !== null) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [editingTarget]);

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

  const applyGridPatch = useCallback((patch: Partial<GridConfig>) => {
    setGridConfig((prev) => {
      const next: GridConfig = { ...prev, ...patch };
      saveGridConfig(next);
      dispatchTopBarCommand({ type: 'set-grid-config', config: next });
      return next;
    });
  }, []);

  const handleSetColorMode = useCallback(
    (mode: 'light' | 'dark') => {
      const nextThemeId = mode === 'dark' ? 'dark-neon' : 'clean-modern';
      setActiveThemeId(nextThemeId, 'system');
      try {
        window.localStorage.setItem('zd:color-mode', mode);
      } catch {
        // Ignore storage errors
      }
    },
    [setActiveThemeId],
  );

  const startDiagramTitleEdit = useCallback(() => {
    setOpenMenu(null);
    setTitleDraft(title);
    setEditingTarget('diagram');
  }, [title]);

  const startProjectTitleEdit = useCallback(() => {
    if (!activeProject) {
      return;
    }
    setOpenMenu(null);
    setTitleDraft(activeProject.title);
    setEditingTarget('project');
  }, [activeProject]);

  const commitTitleEdit = () => {
    const trimmed = titleDraft.trim();
    if (trimmed.length > 0) {
      if (editingTarget === 'project') {
        renameProject(trimmed);
      } else if (editingTarget === 'diagram' && activeProject) {
        renameDiagram(activeProject.activeDiagramId, trimmed);
      }
    }
    setEditingTarget(null);
  };

  const cancelTitleEdit = () => {
    setEditingTarget(null);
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

  const handleSaveProject = useCallback(() => {
    setOpenMenu(null);
    saveActiveProject();
    showToast(TOP_BAR_LABELS.toasts.saved);
  }, [saveActiveProject, showToast]);

  const handleProjectFileImport = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseImportedProjectJson(text);
      if (!parsed.ok) {
        showToast(TOP_BAR_LABELS.toasts.projectImportError);
        return;
      }
      importProject(parsed.project);
      showToast(TOP_BAR_LABELS.toasts.projectImported);
    } catch {
      showToast(TOP_BAR_LABELS.toasts.projectImportError);
    }
  };

  const handleAddDiagram = useCallback(
    (nextType: DiagramType) => {
      if (!hasActiveProject) {
        return;
      }
      setOpenMenu(null);
      addDiagramToProject(nextType);
    },
    [addDiagramToProject, hasActiveProject],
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

  const handleExportDiagramClick = useCallback(
    (format: ExportFormat) => {
      setOpenMenu(null);
      if (onExport) {
        onExport(format);
      }
    },
    [onExport],
  );

  const handleExportProjectClick = useCallback(
    (format: ProjectExportFormat) => {
      setOpenMenu(null);
      if (onExportProject) {
        onExportProject(format);
      }
    },
    [onExportProject],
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

  const handleToggleLeftSidebar = useCallback(() => {
    setOpenMenu(null);
    setLeftSidebarVisible((prev) => !prev);
    dispatchTopBarCommand({ type: 'toggle-left-sidebar' });
  }, []);

  const handleToggleRightSidebar = useCallback(() => {
    setOpenMenu(null);
    setRightSidebarVisible((prev) => !prev);
    dispatchTopBarCommand({ type: 'toggle-right-sidebar' });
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
      if (diagramType !== preset.diagramType) {
        switchActiveDiagramType(preset.diagramType);
      } else {
        defaultAnimatorEngine.stop();
        defaultSimulatorEngine.reset();
        const animIds = store.getState().animation.rules.map((r) => r.id);
        for (const id of animIds) {
          removeAnimationRule(id, 'system');
        }
        const simIds = store.getState().simulationSteps.map((s) => s.id);
        for (const id of simIds) {
          removeSimulationStep(id, 'system');
        }
      }
      setSelectedElementId(null);
      setMermaidSource(preset.mermaidSource, 'system');
    },
    [
      diagramType,
      removeAnimationRule,
      removeSimulationStep,
      setMermaidSource,
      setSelectedElementId,
      store,
      switchActiveDiagramType,
    ],
  );

  const handleResetToDefaultTemplate = useCallback(() => {
    setOpenMenu(null);
    setPendingConfirm({
      title: TOP_BAR_LABELS.confirm.resetTemplateTitle,
      message: TOP_BAR_LABELS.confirm.resetTemplateMessage,
      onConfirm: () => {
        defaultAnimatorEngine.stop();
        defaultSimulatorEngine.reset();
        const adapter = defaultAdapterRegistry.get(diagramType);
        if (adapter) {
          const animIds = store.getState().animation.rules.map((r) => r.id);
          for (const id of animIds) {
            removeAnimationRule(id, 'system');
          }
          const simIds = store.getState().simulationSteps.map((s) => s.id);
          for (const id of simIds) {
            removeSimulationStep(id, 'system');
          }
          setSelectedElementId(null);
          setMermaidSource(adapter.defaultTemplate, 'system');
        }
      },
    });
  }, [
    diagramType,
    removeAnimationRule,
    removeSimulationStep,
    setMermaidSource,
    setSelectedElementId,
    store,
  ]);

  const handleClearAnimations = useCallback(() => {
    setOpenMenu(null);
    setPendingConfirm({
      title: TOP_BAR_LABELS.confirm.clearAnimationsTitle,
      message: TOP_BAR_LABELS.confirm.clearAnimationsMessage,
      onConfirm: () => {
        defaultAnimatorEngine.stop();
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
        defaultSimulatorEngine.reset();
        const ids = store.getState().simulationSteps.map((s) => s.id);
        for (const id of ids) {
          removeSimulationStep(id, 'system');
        }
      },
    });
  }, [removeSimulationStep, store]);

  const handleDeleteCurrentProject = useCallback(() => {
    setOpenMenu(null);
    setPendingConfirm({
      title: TOP_BAR_LABELS.confirm.deleteProjectTitle,
      message: TOP_BAR_LABELS.confirm.deleteProjectMessage,
      onConfirm: () => {
        deleteActiveProject();
      },
    });
  }, [deleteActiveProject]);

  // Global conflict-free keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const isMod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      const editable =
        isEditableElement(event.target) ||
        isEditableElement(document.activeElement);

      if (isMod && !event.altKey && !event.shiftKey && key === 's') {
        event.preventDefault();
        handleSaveProject();
        return;
      }

      if (isMod && !event.altKey && !event.shiftKey && key === 'b') {
        event.preventDefault();
        handleToggleLeftSidebar();
        return;
      }

      if (isMod && !event.altKey && (event.key === '/' || event.code === 'Slash')) {
        event.preventDefault();
        setActiveHelpModal((prev) => (prev === 'shortcuts' ? null : 'shortcuts'));
        return;
      }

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

      if (event.altKey && event.shiftKey && !isMod) {
        if (key === 'f') {
          event.preventDefault();
          handleAddDiagram('flowchart');
          return;
        }
        if (key === 's') {
          event.preventDefault();
          handleAddDiagram('sequence');
          return;
        }
        if (key === 'i') {
          if (hasActiveProject) {
            event.preventDefault();
            setImportModalOpen(true);
          }
          return;
        }
        if (key === 'c') {
          event.preventDefault();
          handleCopyMermaid();
          return;
        }
        if (key === 'b') {
          event.preventDefault();
          handleToggleRightSidebar();
          return;
        }
      }

      if (editable) {
        return;
      }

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

      if (event.key === 'F2' && !isMod && !event.altKey && !event.shiftKey) {
        event.preventDefault();
        startDiagramTitleEdit();
        return;
      }

      if (event.key === 'Delete' && !isMod && !event.altKey && !event.shiftKey) {
        if (store.getState().selectedElementId) {
          event.preventDefault();
          handleDeleteSelected();
        }
        return;
      }

      if (!isMod && !event.altKey && !event.shiftKey) {
        if (event.code === 'Space' && !event.repeat) {
          if (store.getState().playbackMode === 'simulation') {
            event.preventDefault();
            dispatchTopBarCommand({ type: 'playback-toggle' });
          }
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
    handleAddDiagram,
    handleCopyMermaid,
    handleDeleteSelected,
    handleSaveProject,
    handleToggleLeftSidebar,
    handleToggleRightSidebar,
    hasActiveProject,
    setImportModalOpen,
    startDiagramTitleEdit,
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

  const renderDiagramTypeActions = (
    targetType: DiagramType,
    shortcutNew: string,
  ) => {
    const isActiveType = diagramType === targetType;
    return (
      <>
        <MenuItem
          label={TOP_BAR_LABELS.diagram.newDiagram}
          shortcut={shortcutNew}
          disabled={!hasActiveProject}
          onClick={() => handleAddDiagram(targetType)}
        />
        <MenuItem
          label={TOP_BAR_LABELS.diagram.importDiagram}
          disabled={!hasActiveProject}
          onClick={() => {
            setOpenMenu(null);
            setImportModalOpen(true);
          }}
        />
        <SubMenuItem
          label={TOP_BAR_LABELS.diagram.exportDiagram}
          disabled={!isActiveType || !onExport}
        >
          {DIAGRAM_EXPORT_OPTIONS.map((opt) => (
            <MenuItem
              key={opt.format}
              label={opt.label}
              disabled={!onExport}
              onClick={() => handleExportDiagramClick(opt.format)}
            />
          ))}
          {onCopyPromptTemplate && (
            <>
              <MenuSeparator />
              <MenuItem
                label={TOP_BAR_LABELS.diagram.copyPrompt}
                onClick={handleCopyPrompt}
              />
            </>
          )}
        </SubMenuItem>
      </>
    );
  };

  return (
    <>
      <header
        ref={headerRef}
        className="relative z-30 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/95 px-3 text-slate-100 select-none"
      >
        {/* Hidden input for Project JSON import */}
        <input
          ref={projectFileInputRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={(e) => void handleProjectFileImport(e)}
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
            {/* 1. DOSYA (Strictly Project Operations) */}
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
                  <MenuItem
                    label={TOP_BAR_LABELS.file.newProject}
                    onClick={() => {
                      setOpenMenu(null);
                      createProject();
                    }}
                  />

                  <SubMenuItem
                    label={`${TOP_BAR_LABELS.file.savedProjects} (${savedProjects.length})`}
                  >
                    {savedProjects.length === 0 ? (
                      <p className="px-2.5 py-2 text-xs text-slate-500">
                        {TOP_BAR_LABELS.file.noSavedProjects}
                      </p>
                    ) : (
                      <div className="max-h-60 space-y-0.5 overflow-y-auto">
                        {savedProjects.map((item) => {
                          const isActive = activeProject?.id === item.id;
                          return (
                            <div
                              key={item.id}
                              className="flex items-center gap-1 rounded-md"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenu(null);
                                  openProject(item.id);
                                }}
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
                                <span className="ml-auto shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400 tabular-nums">
                                  {item.diagramCount}
                                </span>
                              </button>
                              {!isActive && (
                                <button
                                  type="button"
                                  aria-label={`Sil: ${item.title}`}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    deleteProjectFromStorage(item.id);
                                    saveActiveProject();
                                  }}
                                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-400"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </SubMenuItem>

                  <MenuItem
                    label={TOP_BAR_LABELS.file.saveProject}
                    shortcut="Ctrl+S"
                    disabled={!hasActiveProject}
                    onClick={handleSaveProject}
                  />
                  <MenuItem
                    label={TOP_BAR_LABELS.file.renameProject}
                    disabled={!hasActiveProject}
                    onClick={startProjectTitleEdit}
                  />

                  <MenuSeparator />

                  <MenuItem
                    label={TOP_BAR_LABELS.file.importProject}
                    onClick={() => {
                      setOpenMenu(null);
                      projectFileInputRef.current?.click();
                    }}
                  />

                  <SubMenuItem
                    label={TOP_BAR_LABELS.file.exportProject}
                    disabled={!hasActiveProject || !onExportProject}
                  >
                    <MenuItem
                      label={TOP_BAR_LABELS.file.exportProjectJson}
                      disabled={!onExportProject}
                      onClick={() => handleExportProjectClick('project-json')}
                    />
                    <MenuItem
                      label={TOP_BAR_LABELS.file.exportProjectMd}
                      disabled={!onExportProject}
                      onClick={() => handleExportProjectClick('project-md')}
                    />
                  </SubMenuItem>

                  <MenuSeparator />

                  <MenuItem
                    label={TOP_BAR_LABELS.file.deleteProject}
                    disabled={!hasActiveProject}
                    danger
                    onClick={handleDeleteCurrentProject}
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

            {/* 3. DİYAGRAM (Per-Type Submenus: New / Import / Export + Direction & Templates) */}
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
                  <SubMenuItem
                    label={TOP_BAR_LABELS.diagram.type}
                    disabled={!hasActiveProject}
                  >
                    <SubMenuItem label={TOP_BAR_LABELS.diagram.flowchart}>
                      {renderDiagramTypeActions('flowchart', 'Alt+Shift+F')}
                    </SubMenuItem>
                    <SubMenuItem label={TOP_BAR_LABELS.diagram.sequence}>
                      {renderDiagramTypeActions('sequence', 'Alt+Shift+S')}
                    </SubMenuItem>
                    <MenuItem
                      label={TOP_BAR_LABELS.diagram.classDiagram}
                      disabled
                      onClick={() => {}}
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
                    label={TOP_BAR_LABELS.view.toggleLeftSidebar}
                    shortcut="Ctrl+B"
                    checked={leftSidebarVisible}
                    onClick={handleToggleLeftSidebar}
                  />
                  <MenuItem
                    label={TOP_BAR_LABELS.view.toggleRightSidebar}
                    shortcut="Alt+Shift+B"
                    checked={rightSidebarVisible}
                    onClick={handleToggleRightSidebar}
                  />

                  <MenuSeparator />

                  <SubMenuItem label={TOP_BAR_LABELS.view.appearance}>
                    <MenuItem
                      label={TOP_BAR_LABELS.view.lightMode}
                      checked={!isDark}
                      onClick={() => {
                        setOpenMenu(null);
                        handleSetColorMode('light');
                      }}
                    />
                    <MenuItem
                      label={TOP_BAR_LABELS.view.darkMode}
                      checked={isDark}
                      onClick={() => {
                        setOpenMenu(null);
                        handleSetColorMode('dark');
                      }}
                    />
                  </SubMenuItem>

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

                  <SubMenuItem label={TOP_BAR_LABELS.view.gridMenu}>
                    <MenuItem
                      label={TOP_BAR_LABELS.view.gridVisible}
                      checked={gridConfig.visible}
                      onClick={() =>
                        applyGridPatch({ visible: !gridConfig.visible })
                      }
                    />

                    <MenuSeparator />

                    <div className="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                      {TOP_BAR_LABELS.view.gridColorHeading}
                    </div>
                    {GRID_COLOR_PRESETS.map((preset) => {
                      const isSelected =
                        preset.colorMode === 'auto'
                          ? gridConfig.colorMode === 'auto'
                          : gridConfig.colorMode === 'custom' &&
                            gridConfig.customColor.toLowerCase() ===
                              preset.hex.toLowerCase();
                      return (
                        <MenuItem
                          key={preset.id}
                          label={preset.label}
                          checked={isSelected}
                          swatchColor={preset.hex}
                          onClick={() =>
                            applyGridPatch({
                              visible: true,
                              colorMode: preset.colorMode,
                              customColor: preset.hex,
                            })
                          }
                        />
                      );
                    })}

                    <label className="mt-0.5 flex cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs text-slate-200 transition hover:bg-slate-800">
                      <span className="pl-5">
                        {TOP_BAR_LABELS.view.gridCustomColor}
                      </span>
                      <input
                        type="color"
                        value={gridConfig.customColor}
                        aria-label={TOP_BAR_LABELS.view.gridCustomColor}
                        onChange={(e) =>
                          applyGridPatch({
                            visible: true,
                            colorMode: 'custom',
                            customColor: e.target.value,
                          })
                        }
                        className="h-5 w-7 cursor-pointer rounded border border-slate-700 bg-transparent p-0"
                      />
                    </label>

                    <MenuSeparator />

                    <div className="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                      {TOP_BAR_LABELS.view.gridSizeHeading}
                    </div>
                    {GRID_SIZE_PRESETS.map((item) => (
                      <MenuItem
                        key={item.size}
                        label={item.label}
                        checked={Math.abs(gridConfig.size - item.size) < 0.15}
                        onClick={() =>
                          applyGridPatch({ visible: true, size: item.size })
                        }
                      />
                    ))}

                    <MenuSeparator />

                    <MenuItem
                      label={TOP_BAR_LABELS.view.gridReset}
                      onClick={() => applyGridPatch(DEFAULT_GRID_CONFIG)}
                    />
                  </SubMenuItem>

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

        {/* CENTER: Project / Active Diagram Title + Quick Project Diagram Switcher */}
        <div className="flex min-w-0 items-center gap-1.5">
          {editingTarget !== null ? (
            <div className="flex min-w-0 items-center gap-1">
              <input
                ref={titleInputRef}
                type="text"
                value={titleDraft}
                maxLength={120}
                aria-label={
                  editingTarget === 'project' ? 'Proje adı' : 'Diyagram adı'
                }
                onChange={(event) => setTitleDraft(event.target.value)}
                onBlur={commitTitleEdit}
                onKeyDown={handleTitleKeyDown}
                className="h-7 w-48 min-w-0 rounded-md border border-sky-500 bg-slate-950 px-2 text-xs font-medium text-slate-100 outline-none sm:w-56"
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
            <div className="flex min-w-0 items-center gap-1 text-xs">
              {activeProject && (
                <>
                  <button
                    type="button"
                    onClick={startProjectTitleEdit}
                    title="Proje adını değiştir"
                    className="hidden max-w-32 truncate rounded px-1.5 py-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200 md:inline-block"
                  >
                    {activeProject.title}
                  </button>
                  <span className="hidden text-slate-600 md:inline">/</span>
                </>
              )}
              <button
                type="button"
                onClick={startDiagramTitleEdit}
                title={TOP_BAR_LABELS.quick.renameTooltip}
                aria-label={`Yeniden adlandır: ${title}`}
                className="group flex h-7 max-w-44 min-w-0 items-center gap-1.5 rounded-md px-2 text-left text-xs font-medium text-slate-200 transition hover:bg-slate-800/80"
              >
                <span className="truncate">{title}</span>
                <Pencil className="h-3 w-3 shrink-0 text-slate-500 opacity-0 transition group-hover:opacity-100" />
              </button>
            </div>
          )}

          {/* Compact active diagram badge & project diagram quick-switcher */}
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

            {openMenu === 'quick-type' && activeProject && (
              <div
                role="menu"
                aria-label="Proje diyagramları"
                className="absolute top-full left-1/2 z-40 mt-1.5 w-56 -translate-x-1/2 rounded-lg border border-slate-700 bg-slate-900 p-1.5 shadow-xl shadow-black/60"
              >
                <div className="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                  Projedeki Diyagramlar
                </div>
                <div className="max-h-52 space-y-0.5 overflow-y-auto">
                  {activeProject.diagrams.map((d) => (
                    <MenuItem
                      key={d.id}
                      label={`${d.title} (${d.diagramType})`}
                      checked={d.id === activeProject.activeDiagramId}
                      onClick={() => {
                        setOpenMenu(null);
                        selectDiagram(d.id);
                      }}
                    />
                  ))}
                </div>
                <MenuSeparator />
                <MenuItem
                  label="+ Yeni Flowchart"
                  onClick={() => handleAddDiagram('flowchart')}
                />
                <MenuItem
                  label="+ Yeni Sequence"
                  onClick={() => handleAddDiagram('sequence')}
                />
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Toast + Undo/Redo + Light/Dark Toggle */}
        <div className="flex shrink-0 items-center gap-1.5">
          {toastMessage && (
            <span
              role="status"
              className="hidden rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2 py-1 text-[11px] font-medium text-emerald-200 lg:inline-flex"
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
            data-testid="color-mode-toggle-btn"
            onClick={() => handleSetColorMode(isDark ? 'light' : 'dark')}
            title={
              isDark
                ? TOP_BAR_LABELS.quick.switchToLight
                : TOP_BAR_LABELS.quick.switchToDark
            }
            aria-label={
              isDark
                ? TOP_BAR_LABELS.quick.switchToLight
                : TOP_BAR_LABELS.quick.switchToDark
            }
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-950/70 text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-amber-300" />
            ) : (
              <Moon className="h-4 w-4 text-sky-300" />
            )}
          </button>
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
