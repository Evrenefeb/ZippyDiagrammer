import { useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  ArrowRightLeft,
  Boxes,
  CircleDot,
  Copy,
  Database,
  FolderKanban,
  FolderTree,
  Pencil,
  PlayCircle,
  Plus,
  Trash2,
  Workflow,
  Check,
  X,
} from 'lucide-react';
import { useDiagramStore } from '@/app/store';
import { useProjectStore } from '@/app/store/useProjectStore';
import type { DiagramType } from '@/core/schema';
import { useI18n } from '@/i18n';

export function ProjectPanel() {
  const activeProject = useProjectStore((s) => s.activeProject);
  const renameProject = useProjectStore((s) => s.renameProject);
  const addDiagramToProject = useProjectStore((s) => s.addDiagramToProject);
  const selectDiagram = useProjectStore((s) => s.selectDiagram);
  const duplicateDiagram = useProjectStore((s) => s.duplicateDiagram);
  const renameDiagram = useProjectStore((s) => s.renameDiagram);
  const deleteDiagramFromProject = useProjectStore(
    (s) => s.deleteDiagramFromProject,
  );

  // Live counts for the currently active diagram so badges stay instantly in sync
  const liveSimCount = useDiagramStore((s) => s.simulationSteps.length);
  const liveTitle = useDiagramStore((s) => s.title);

  const [isEditingProjectTitle, setIsEditingProjectTitle] = useState(false);
  const [projectTitleDraft, setProjectTitleDraft] = useState('');
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const [editingDiagramId, setEditingDiagramId] = useState<string | null>(null);
  const [diagramTitleDraft, setDiagramTitleDraft] = useState('');

  const { t } = useI18n();
  const P = t.projectPanel;

  if (!activeProject) {
    return (
      <div className="flex h-full items-center justify-center p-4 text-xs text-slate-500">
        {P.loading}
      </div>
    );
  }

  const startProjectRename = () => {
    setProjectTitleDraft(activeProject.title);
    setIsEditingProjectTitle(true);
  };

  const commitProjectRename = () => {
    if (projectTitleDraft.trim()) {
      renameProject(projectTitleDraft);
    }
    setIsEditingProjectTitle(false);
  };

  const handleProjectKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitProjectRename();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsEditingProjectTitle(false);
    }
  };

  const startDiagramRename = (id: string, currentTitle: string) => {
    setEditingDiagramId(id);
    setDiagramTitleDraft(currentTitle);
  };

  const commitDiagramRename = (id: string) => {
    if (diagramTitleDraft.trim()) {
      renameDiagram(id, diagramTitleDraft);
    }
    setEditingDiagramId(null);
  };

  const handleAddDiagram = (type: DiagramType) => {
    setIsAddMenuOpen(false);
    addDiagramToProject(type);
  };

  return (
    <div
      data-testid="project-panel"
      className="flex h-full flex-col gap-3 p-3 text-slate-100 select-none"
    >
      {/* Project Header */}
      <div className="space-y-2 border-b border-slate-800 pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <FolderKanban className="h-4 w-4 shrink-0 text-sky-400" />
            {isEditingProjectTitle ? (
              <div className="flex min-w-0 flex-1 items-center gap-1">
                <input
                  type="text"
                  autoFocus
                  value={projectTitleDraft}
                  maxLength={120}
                  onChange={(e) => setProjectTitleDraft(e.target.value)}
                  onBlur={commitProjectRename}
                  onKeyDown={handleProjectKeyDown}
                  className="h-7 min-w-0 flex-1 rounded border border-sky-500 bg-slate-950 px-2 text-xs font-semibold text-slate-100 outline-none"
                />
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    commitProjectRename();
                  }}
                  aria-label={P.save}
                  className="flex h-6 w-6 items-center justify-center rounded text-emerald-400 hover:bg-slate-800"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={startProjectRename}
                title={P.renameProjectTitle}
                className="group flex min-w-0 flex-1 items-center gap-1.5 rounded px-1 py-0.5 text-left text-xs font-semibold text-slate-100 transition hover:bg-slate-800"
              >
                <span className="truncate">{activeProject.title}</span>
                <Pencil className="h-3 w-3 shrink-0 text-slate-500 opacity-0 transition group-hover:opacity-100" />
              </button>
            )}
          </div>
          <span className="shrink-0 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-400 tabular-nums">
            {activeProject.diagrams.length} {P.diagramCountSuffix}
          </span>
        </div>

        {/* + Yeni Diyagram CTA */}
        <div className="relative">
          <button
            type="button"
            data-testid="project-add-diagram-btn"
            onClick={() => setIsAddMenuOpen((prev) => !prev)}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-500"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{P.addDiagram}</span>
          </button>

          {isAddMenuOpen && (
            <div className="mt-1.5 grid grid-cols-1 gap-1 rounded-lg border border-slate-700 bg-slate-950 p-1.5 shadow-lg">
              <button
                type="button"
                onClick={() => handleAddDiagram('flowchart')}
                className="flex items-center justify-center gap-1.5 rounded-md bg-slate-800/90 px-2.5 py-2 text-xs font-medium text-sky-200 transition hover:bg-sky-500/20"
              >
                <Workflow className="h-3.5 w-3.5 text-sky-400" />
                <span>{t.topBar.diagram.flowchart}</span>
              </button>
              <button
                type="button"
                onClick={() => handleAddDiagram('sequence')}
                className="flex items-center justify-center gap-1.5 rounded-md bg-slate-800/90 px-2.5 py-2 text-xs font-medium text-indigo-200 transition hover:bg-indigo-500/20"
              >
                <ArrowRightLeft className="h-3.5 w-3.5 text-indigo-400" />
                <span>{t.topBar.diagram.sequence}</span>
              </button>
              <button
                type="button"
                onClick={() => handleAddDiagram('class')}
                className="flex items-center justify-center gap-1.5 rounded-md bg-slate-800/90 px-2.5 py-2 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/20"
              >
                <Boxes className="h-3.5 w-3.5 text-emerald-400" />
                <span>{t.topBar.diagram.classDiagram}</span>
              </button>
              <button
                type="button"
                onClick={() => handleAddDiagram('er')}
                className="flex items-center justify-center gap-1.5 rounded-md bg-slate-800/90 px-2.5 py-2 text-xs font-medium text-amber-200 transition hover:bg-amber-500/20"
              >
                <Database className="h-3.5 w-3.5 text-amber-400" />
                <span>{t.topBar.diagram.erDiagram}</span>
              </button>
              <button
                type="button"
                onClick={() => handleAddDiagram('folder')}
                className="flex items-center justify-center gap-1.5 rounded-md bg-slate-800/90 px-2.5 py-2 text-xs font-medium text-orange-200 transition hover:bg-orange-500/20"
              >
                <FolderTree className="h-3.5 w-3.5 text-orange-400" />
                <span>{t.topBar.diagram.folderDiagram}</span>
              </button>
              <button
                type="button"
                onClick={() => handleAddDiagram('state')}
                className="flex items-center justify-center gap-1.5 rounded-md bg-slate-800/90 px-2.5 py-2 text-xs font-medium text-violet-200 transition hover:bg-violet-500/20"
              >
                <CircleDot className="h-3.5 w-3.5 text-violet-400" />
                <span>{t.topBar.diagram.stateDiagram}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Diagrams List */}
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        {activeProject.diagrams.map((diagram) => {
          const isActive = diagram.id === activeProject.activeDiagramId;
          const displayTitle = isActive ? liveTitle : diagram.title;
          const simCount = isActive
            ? liveSimCount
            : diagram.simulationSteps.length;
          const isEditing = editingDiagramId === diagram.id;

          return (
            <div
              key={diagram.id}
              data-testid={`project-diagram-item-${diagram.id}`}
              className={`group rounded-lg border p-2 transition ${
                isActive
                  ? 'border-sky-500/50 bg-sky-500/10'
                  : 'border-slate-800/80 bg-slate-950/40 hover:border-slate-700 hover:bg-slate-800/50'
              }`}
            >
              {isEditing ? (
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    autoFocus
                    value={diagramTitleDraft}
                    maxLength={120}
                    onChange={(e) => setDiagramTitleDraft(e.target.value)}
                    onBlur={() => commitDiagramRename(diagram.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitDiagramRename(diagram.id);
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setEditingDiagramId(null);
                      }
                    }}
                    className="h-7 min-w-0 flex-1 rounded border border-sky-500 bg-slate-950 px-2 text-xs text-slate-100 outline-none"
                  />
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setEditingDiagramId(null);
                    }}
                    aria-label={P.cancel}
                    className="flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-800"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => selectDiagram(diagram.id)}
                    className="flex min-w-0 flex-1 flex-col gap-1 text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      {diagram.diagramType === 'flowchart' ? (
                        <Workflow className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                      ) : diagram.diagramType === 'class' ? (
                        <Boxes className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      ) : diagram.diagramType === 'er' ? (
                        <Database className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      ) : diagram.diagramType === 'folder' ? (
                        <FolderTree className="h-3.5 w-3.5 shrink-0 text-orange-400" />
                      ) : diagram.diagramType === 'state' ? (
                        <CircleDot className="h-3.5 w-3.5 shrink-0 text-violet-400" />
                      ) : (
                        <ArrowRightLeft className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                      )}
                      <span
                        className={`truncate text-xs font-medium ${
                          isActive ? 'text-white' : 'text-slate-200'
                        }`}
                      >
                        {displayTitle}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 pl-5">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
                        {diagram.diagramType === 'flowchart'
                          ? t.topBar.diagram.flowchart
                          : diagram.diagramType === 'class'
                            ? t.topBar.diagram.classDiagram
                            : diagram.diagramType === 'er'
                              ? t.topBar.diagram.erDiagram
                              : diagram.diagramType === 'folder'
                                ? t.topBar.diagram.folderDiagram
                                : diagram.diagramType === 'state'
                                  ? t.topBar.diagram.stateDiagram
                                  : t.topBar.diagram.sequence}
                      </span>
                      {simCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                          <PlayCircle className="h-2.5 w-2.5" />
                          {simCount} {P.stepCountSuffix}
                        </span>
                      )}
                    </div>
                  </button>

                  {/* Row Actions */}
                  <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                    <button
                      type="button"
                      title={P.renameDiagram}
                      aria-label={`${P.renameDiagram}: ${displayTitle}`}
                      onClick={() => startDiagramRename(diagram.id, displayTitle)}
                      className="flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title={P.duplicateDiagram}
                      aria-label={`${P.duplicateDiagram}: ${displayTitle}`}
                      onClick={() => duplicateDiagram(diagram.id)}
                      className="flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title={P.deleteDiagram}
                      aria-label={`${P.deleteDiagram}: ${displayTitle}`}
                      onClick={() => deleteDiagramFromProject(diagram.id)}
                      className="flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
