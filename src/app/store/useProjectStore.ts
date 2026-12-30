import { create } from 'zustand';
import { defaultAdapterRegistry } from '@/core/adapters';
import {
  DIAGRAM_SCHEMA_VERSION,
  DiagramDocumentSchema,
  type AIImportPayload,
  type DiagramDocument,
  type DiagramType,
} from '@/core/schema';
import {
  PROJECT_SCHEMA_VERSION,
  ProjectDocumentSchema,
  type ProjectDocument,
  type ProjectSummary,
} from '@/core/schema/project.schema';
import {
  deleteProjectFromStorage,
  getActiveProjectIdFromStorage,
  listProjectsFromStorage,
  loadProjectFromStorage,
  saveProjectToStorage,
  setActiveProjectIdInStorage,
} from '@/core/storage/projectStorage';
import { buildExportableProject } from '@/core/export/projectExporter';
import type {
  DiagramTemplatePreset,
  ProjectTemplatePreset,
} from '@/core/templates/presets';
import { defaultAnimatorEngine } from '@/engine/animator';
import { defaultSimulatorEngine } from '@/engine/simulator';
import { getDictionary, useLocaleStore } from '@/i18n';
import { useDiagramStore } from './useDiagramStore';

let idCounter = 0;

function generateEntityId(prefix: string): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

function getCurrentColorModeThemeId(): 'clean-modern' | 'dark-neon' {
  return useDiagramStore.getState().activeThemeId === 'dark-neon'
    ? 'dark-neon'
    : 'clean-modern';
}

function stopAndResetPlayback(): void {
  defaultAnimatorEngine.stop();
  defaultSimulatorEngine.reset();
}

function createFreshDiagramDocument(
  diagramType: DiagramType,
  title: string,
): DiagramDocument {
  const now = new Date().toISOString();
  const adapter = defaultAdapterRegistry.get(diagramType);
  const template =
    adapter?.defaultTemplate ??
    (diagramType === 'sequence'
      ? 'sequenceDiagram\n  Alice->>Bob: Hello!\n  Bob-->>Alice: Hi!'
      : 'flowchart TD\n  A[Start] --> B[End]');

  return DiagramDocumentSchema.parse({
    schemaVersion: DIAGRAM_SCHEMA_VERSION,
    id: generateEntityId('diag'),
    title,
    workspaceMode: 'structured',
    diagramType,
    mermaidSource: template,
    themeId: getCurrentColorModeThemeId(),
    animation: { autoRun: false, globalSpeed: 1, rules: [] },
    simulationSteps: [],
    createdAt: now,
    updatedAt: now,
  });
}

function makeUniqueDiagramTitle(
  existingDiagrams: readonly DiagramDocument[],
  diagramType: DiagramType,
  explicitTitle?: string,
): string {
  if (explicitTitle && explicitTitle.trim().length > 0) {
    return explicitTitle.trim().slice(0, 120);
  }
  const baseName =
    diagramType === 'sequence'
      ? 'Sequence'
      : diagramType === 'class'
        ? 'Class'
        : diagramType === 'er'
          ? 'ER'
          : diagramType === 'folder'
            ? 'Folder'
            : diagramType === 'state'
              ? 'State'
              : 'Flowchart';
  const countOfType =
    existingDiagrams.filter((d) => d.diagramType === diagramType).length + 1;
  return `${baseName} ${countOfType}`;
}

function loadDiagramIntoEditor(diagram: DiagramDocument): void {
  stopAndResetPlayback();
  const diagramStore = useDiagramStore.getState();
  const activeThemeId = getCurrentColorModeThemeId();
  diagramStore.setSelectedElementId(null);
  diagramStore.loadDocument(
    {
      ...diagram,
      themeId: activeThemeId,
      theme: undefined,
    },
    'system',
  );
}

export type LeftPanelTab = 'project' | 'simulation';

export interface ProjectStoreState {
  readonly isProjectInitialized: boolean;
  readonly activeProject: ProjectDocument | null;
  readonly savedProjects: readonly ProjectSummary[];
  readonly leftTab: LeftPanelTab;

  initializeProjects(): void;
  setLeftTab(tab: LeftPanelTab): void;
  syncActiveDiagramIntoProject(): ProjectDocument | null;
  getExportableActiveProject(): ProjectDocument | null;

  createProject(title?: string): ProjectDocument;
  createProjectFromTemplate(template: ProjectTemplatePreset): ProjectDocument;
  openProject(projectId: string): void;
  saveActiveProject(): ProjectDocument | null;
  renameProject(nextTitle: string): void;
  deleteActiveProject(): void;
  importProject(project: ProjectDocument): void;

  addDiagramToProject(diagramType: DiagramType, title?: string): DiagramDocument | null;
  addDiagramFromTemplate(preset: DiagramTemplatePreset): DiagramDocument | null;
  importDiagramIntoProject(payload: AIImportPayload): DiagramDocument | null;
  selectDiagram(diagramId: string): void;
  duplicateDiagram(diagramId: string): DiagramDocument | null;
  renameDiagram(diagramId: string, nextTitle: string): void;
  deleteDiagramFromProject(diagramId: string): void;
  switchActiveDiagramType(nextType: DiagramType): void;
}

export const useProjectStore = create<ProjectStoreState>((set, get) => ({
  isProjectInitialized: false,
  activeProject: null,
  savedProjects: [],
  leftTab: 'project',

  setLeftTab: (tab) => set({ leftTab: tab }),

  syncActiveDiagramIntoProject: () => {
    const currentProject = get().activeProject;
    if (!currentProject) {
      return null;
    }

    const liveDoc = useDiagramStore.getState().toDocument();
    const now = new Date().toISOString();
    let matched = false;

    const updatedDiagrams = currentProject.diagrams.map((diagram) => {
      if (diagram.id === currentProject.activeDiagramId) {
        matched = true;
        return DiagramDocumentSchema.parse({
          ...liveDoc,
          id: diagram.id,
          theme: undefined,
          updatedAt: now,
        });
      }
      return diagram;
    });

    const nextProject = ProjectDocumentSchema.parse({
      ...currentProject,
      diagrams: matched ? updatedDiagrams : currentProject.diagrams,
      updatedAt: now,
    });

    set({ activeProject: nextProject });
    return nextProject;
  },

  getExportableActiveProject: () => {
    const synced = get().syncActiveDiagramIntoProject();
    if (!synced) {
      return null;
    }
    return buildExportableProject(synced);
  },

  initializeProjects: () => {
    if (get().isProjectInitialized) {
      return;
    }

    const summaries = listProjectsFromStorage();
    const storedActiveId = getActiveProjectIdFromStorage();
    let projectToOpen: ProjectDocument | null = storedActiveId
      ? loadProjectFromStorage(storedActiveId)
      : null;

    if (!projectToOpen && summaries.length > 0) {
      projectToOpen = loadProjectFromStorage(summaries[0]!.id);
    }

    if (!projectToOpen) {
      const now = new Date().toISOString();
      const initialDiagram = DiagramDocumentSchema.parse({
        ...useDiagramStore.getState().toDocument(),
        theme: undefined,
        updatedAt: now,
      });

      projectToOpen = ProjectDocumentSchema.parse({
        schemaVersion: PROJECT_SCHEMA_VERSION,
        id: generateEntityId('proj'),
        title: 'Untitled Project',
        activeDiagramId: initialDiagram.id,
        diagrams: [initialDiagram],
        layouts: {},
        createdAt: now,
        updatedAt: now,
      });

      saveProjectToStorage(projectToOpen);
    }

    setActiveProjectIdInStorage(projectToOpen.id);

    const activeDiagram =
      projectToOpen.diagrams.find((d) => d.id === projectToOpen!.activeDiagramId) ??
      projectToOpen.diagrams[0]!;

    loadDiagramIntoEditor(activeDiagram);

    set({
      isProjectInitialized: true,
      activeProject: projectToOpen,
      savedProjects: listProjectsFromStorage(),
    });
  },

  createProject: (title) => {
    // Persist latest changes to departing project before creating a new one
    const prevSynced = get().syncActiveDiagramIntoProject();
    if (prevSynced) {
      saveProjectToStorage(prevSynced);
    }

    const now = new Date().toISOString();
    const firstDiagram = createFreshDiagramDocument('flowchart', 'Flowchart 1');
    const defaultNewProjectTitle = getDictionary(
      useLocaleStore.getState().locale,
    ).topBar.file.newProject;
    const cleanTitle =
      title && title.trim().length > 0
        ? title.trim().slice(0, 120)
        : defaultNewProjectTitle;

    const nextProject = ProjectDocumentSchema.parse({
      schemaVersion: PROJECT_SCHEMA_VERSION,
      id: generateEntityId('proj'),
      title: cleanTitle,
      activeDiagramId: firstDiagram.id,
      diagrams: [firstDiagram],
      layouts: {},
      createdAt: now,
      updatedAt: now,
    });

    saveProjectToStorage(nextProject);
    setActiveProjectIdInStorage(nextProject.id);
    loadDiagramIntoEditor(firstDiagram);

    set({
      isProjectInitialized: true,
      activeProject: nextProject,
      savedProjects: listProjectsFromStorage(),
    });

    return nextProject;
  },

  createProjectFromTemplate: (template) => {
    const prevSynced = get().syncActiveDiagramIntoProject();
    if (prevSynced) {
      saveProjectToStorage(prevSynced);
    }

    const now = new Date().toISOString();
    const themeId = getCurrentColorModeThemeId();
    const diagrams: DiagramDocument[] = template.diagrams.map((spec) =>
      DiagramDocumentSchema.parse({
        schemaVersion: DIAGRAM_SCHEMA_VERSION,
        id: generateEntityId('diag'),
        title: spec.title,
        workspaceMode: 'structured',
        diagramType: spec.diagramType,
        mermaidSource: spec.mermaidSource,
        themeId,
        animation: { autoRun: false, globalSpeed: 1, rules: [] },
        simulationSteps: spec.simulationSteps,
        createdAt: now,
        updatedAt: now,
      }),
    );

    const firstDiagram =
      diagrams[0] ?? createFreshDiagramDocument('flowchart', 'Flowchart 1');

    const nextProject = ProjectDocumentSchema.parse({
      schemaVersion: PROJECT_SCHEMA_VERSION,
      id: generateEntityId('proj'),
      title: template.projectTitle,
      activeDiagramId: firstDiagram.id,
      diagrams: diagrams.length > 0 ? diagrams : [firstDiagram],
      layouts: {},
      createdAt: now,
      updatedAt: now,
    });

    saveProjectToStorage(nextProject);
    setActiveProjectIdInStorage(nextProject.id);
    loadDiagramIntoEditor(firstDiagram);
    if (firstDiagram.simulationSteps.length > 0) {
      useDiagramStore.getState().setPlaybackMode('simulation');
    }

    set({
      isProjectInitialized: true,
      activeProject: nextProject,
      savedProjects: listProjectsFromStorage(),
    });

    return nextProject;
  },

  openProject: (projectId) => {
    const current = get().activeProject;
    if (current && current.id === projectId) {
      return;
    }

    const prevSynced = get().syncActiveDiagramIntoProject();
    if (prevSynced) {
      saveProjectToStorage(prevSynced);
    }

    const loaded = loadProjectFromStorage(projectId);
    if (!loaded) {
      return;
    }

    setActiveProjectIdInStorage(loaded.id);
    const activeDiagram =
      loaded.diagrams.find((d) => d.id === loaded.activeDiagramId) ??
      loaded.diagrams[0]!;

    loadDiagramIntoEditor(activeDiagram);

    set({
      activeProject: loaded,
      savedProjects: listProjectsFromStorage(),
    });
  },

  saveActiveProject: () => {
    const exportable = get().getExportableActiveProject();
    if (!exportable) {
      return null;
    }
    const saved = saveProjectToStorage(exportable);
    setActiveProjectIdInStorage(saved.id);
    set({
      activeProject: saved,
      savedProjects: listProjectsFromStorage(),
    });
    return saved;
  },

  renameProject: (nextTitle) => {
    const trimmed = nextTitle.trim().slice(0, 120);
    if (!trimmed) {
      return;
    }
    const synced = get().syncActiveDiagramIntoProject();
    if (!synced) {
      return;
    }
    const updated = ProjectDocumentSchema.parse({
      ...synced,
      title: trimmed,
      updatedAt: new Date().toISOString(),
    });
    saveProjectToStorage(updated);
    set({
      activeProject: updated,
      savedProjects: listProjectsFromStorage(),
    });
  },

  deleteActiveProject: () => {
    const current = get().activeProject;
    if (!current) {
      return;
    }
    deleteProjectFromStorage(current.id);
    const remaining = listProjectsFromStorage();

    if (remaining.length > 0) {
      const nextLoaded = loadProjectFromStorage(remaining[0]!.id);
      if (nextLoaded) {
        setActiveProjectIdInStorage(nextLoaded.id);
        const activeDiagram =
          nextLoaded.diagrams.find((d) => d.id === nextLoaded.activeDiagramId) ??
          nextLoaded.diagrams[0]!;
        loadDiagramIntoEditor(activeDiagram);
        set({
          activeProject: nextLoaded,
          savedProjects: remaining,
        });
        return;
      }
    }

    // Create a fresh default project so the workspace always has an active project
    set({ activeProject: null, savedProjects: [] });
    get().createProject('Untitled Project');
  },

  importProject: (project) => {
    const prevSynced = get().syncActiveDiagramIntoProject();
    if (prevSynced) {
      saveProjectToStorage(prevSynced);
    }

    const validated = ProjectDocumentSchema.parse({
      ...project,
      updatedAt: new Date().toISOString(),
    });

    saveProjectToStorage(validated);
    setActiveProjectIdInStorage(validated.id);

    const activeDiagram =
      validated.diagrams.find((d) => d.id === validated.activeDiagramId) ??
      validated.diagrams[0]!;

    loadDiagramIntoEditor(activeDiagram);

    set({
      isProjectInitialized: true,
      activeProject: validated,
      savedProjects: listProjectsFromStorage(),
    });
  },

  addDiagramToProject: (diagramType, title) => {
    const synced = get().syncActiveDiagramIntoProject();
    if (!synced) {
      return null;
    }

    const nextTitle = makeUniqueDiagramTitle(synced.diagrams, diagramType, title);
    const newDiagram = createFreshDiagramDocument(diagramType, nextTitle);

    const updatedProject = ProjectDocumentSchema.parse({
      ...synced,
      activeDiagramId: newDiagram.id,
      diagrams: [...synced.diagrams, newDiagram],
      updatedAt: new Date().toISOString(),
    });

    saveProjectToStorage(updatedProject);
    loadDiagramIntoEditor(newDiagram);

    set({
      activeProject: updatedProject,
      savedProjects: listProjectsFromStorage(),
    });

    return newDiagram;
  },

  addDiagramFromTemplate: (preset) => {
    const synced = get().syncActiveDiagramIntoProject();
    if (!synced) {
      return null;
    }

    const now = new Date().toISOString();
    const newDiagram = DiagramDocumentSchema.parse({
      schemaVersion: DIAGRAM_SCHEMA_VERSION,
      id: generateEntityId('diag'),
      title: preset.label,
      workspaceMode: 'structured',
      diagramType: preset.diagramType,
      mermaidSource: preset.mermaidSource,
      themeId: getCurrentColorModeThemeId(),
      animation: { autoRun: false, globalSpeed: 1, rules: [] },
      simulationSteps: preset.simulationSteps,
      createdAt: now,
      updatedAt: now,
    });

    const updatedProject = ProjectDocumentSchema.parse({
      ...synced,
      activeDiagramId: newDiagram.id,
      diagrams: [...synced.diagrams, newDiagram],
      updatedAt: now,
    });

    saveProjectToStorage(updatedProject);
    loadDiagramIntoEditor(newDiagram);
    if (preset.simulated && newDiagram.simulationSteps.length > 0) {
      useDiagramStore.getState().setPlaybackMode('simulation');
    }

    set({
      activeProject: updatedProject,
      savedProjects: listProjectsFromStorage(),
    });

    return newDiagram;
  },

  importDiagramIntoProject: (payload) => {
    const synced = get().syncActiveDiagramIntoProject();
    if (!synced) {
      return null;
    }

    const now = new Date().toISOString();
    const nextTitle = makeUniqueDiagramTitle(
      synced.diagrams,
      payload.diagramType,
      payload.title,
    );

    const importedDoc = DiagramDocumentSchema.parse({
      schemaVersion: DIAGRAM_SCHEMA_VERSION,
      id: generateEntityId('diag'),
      title: nextTitle,
      workspaceMode: 'structured',
      diagramType: payload.diagramType,
      mermaidSource: payload.mermaidSource,
      themeId: getCurrentColorModeThemeId(),
      animation: payload.animation,
      simulationSteps: payload.simulationSteps,
      createdAt: now,
      updatedAt: now,
    });

    const updatedProject = ProjectDocumentSchema.parse({
      ...synced,
      activeDiagramId: importedDoc.id,
      diagrams: [...synced.diagrams, importedDoc],
      updatedAt: now,
    });

    saveProjectToStorage(updatedProject);
    loadDiagramIntoEditor(importedDoc);

    set({
      activeProject: updatedProject,
      savedProjects: listProjectsFromStorage(),
    });

    return importedDoc;
  },

  selectDiagram: (diagramId) => {
    const current = get().activeProject;
    if (!current || current.activeDiagramId === diagramId) {
      return;
    }

    const synced = get().syncActiveDiagramIntoProject();
    if (!synced) {
      return;
    }

    const target = synced.diagrams.find((d) => d.id === diagramId);
    if (!target) {
      return;
    }

    const updated = ProjectDocumentSchema.parse({
      ...synced,
      activeDiagramId: target.id,
      updatedAt: new Date().toISOString(),
    });

    saveProjectToStorage(updated);
    loadDiagramIntoEditor(target);

    set({
      activeProject: updated,
      savedProjects: listProjectsFromStorage(),
    });
  },

  duplicateDiagram: (diagramId) => {
    const synced = get().syncActiveDiagramIntoProject();
    if (!synced) {
      return null;
    }

    const source = synced.diagrams.find((d) => d.id === diagramId);
    if (!source) {
      return null;
    }

    const now = new Date().toISOString();
    const copySuffix = getDictionary(
      useLocaleStore.getState().locale,
    ).topBar.file.copySuffix;
    const copyDoc = DiagramDocumentSchema.parse({
      ...source,
      id: generateEntityId('diag'),
      title: `${source.title} ${copySuffix}`.slice(0, 120),
      createdAt: now,
      updatedAt: now,
    });

    const updated = ProjectDocumentSchema.parse({
      ...synced,
      activeDiagramId: copyDoc.id,
      diagrams: [...synced.diagrams, copyDoc],
      updatedAt: now,
    });

    saveProjectToStorage(updated);
    loadDiagramIntoEditor(copyDoc);

    set({
      activeProject: updated,
      savedProjects: listProjectsFromStorage(),
    });

    return copyDoc;
  },

  renameDiagram: (diagramId, nextTitle) => {
    const trimmed = nextTitle.trim().slice(0, 120);
    if (!trimmed) {
      return;
    }

    const synced = get().syncActiveDiagramIntoProject();
    if (!synced) {
      return;
    }

    const now = new Date().toISOString();
    const updatedDiagrams = synced.diagrams.map((d) =>
      d.id === diagramId ? { ...d, title: trimmed, updatedAt: now } : d,
    );

    const updated = ProjectDocumentSchema.parse({
      ...synced,
      diagrams: updatedDiagrams,
      updatedAt: now,
    });

    if (synced.activeDiagramId === diagramId) {
      useDiagramStore.getState().setTitle(trimmed, 'system');
    }

    saveProjectToStorage(updated);
    set({
      activeProject: updated,
      savedProjects: listProjectsFromStorage(),
    });
  },

  deleteDiagramFromProject: (diagramId) => {
    const synced = get().syncActiveDiagramIntoProject();
    if (!synced) {
      return;
    }

    const remaining = synced.diagrams.filter((d) => d.id !== diagramId);
    const now = new Date().toISOString();

    const nextDiagrams =
      remaining.length > 0
        ? remaining
        : [createFreshDiagramDocument('flowchart', 'Flowchart 1')];

    const deletingActive = synced.activeDiagramId === diagramId;
    const nextActiveId = deletingActive
      ? nextDiagrams[0]!.id
      : synced.activeDiagramId;

    const updated = ProjectDocumentSchema.parse({
      ...synced,
      activeDiagramId: nextActiveId,
      diagrams: nextDiagrams,
      updatedAt: now,
    });

    saveProjectToStorage(updated);

    if (deletingActive) {
      const nextActive =
        nextDiagrams.find((d) => d.id === nextActiveId) ?? nextDiagrams[0]!;
      loadDiagramIntoEditor(nextActive);
    }

    set({
      activeProject: updated,
      savedProjects: listProjectsFromStorage(),
    });
  },

  switchActiveDiagramType: (nextType) => {
    const diagramStore = useDiagramStore.getState();
    if (diagramStore.diagramType === nextType) {
      return;
    }

    // Stop playback and clear incompatible diagram-type simulations & animations!
    stopAndResetPlayback();

    const currentDoc = diagramStore.toDocument();
    const adapter = defaultAdapterRegistry.get(nextType);
    const nextTemplate = adapter?.defaultTemplate ?? currentDoc.mermaidSource;

    const resetDoc = DiagramDocumentSchema.parse({
      ...currentDoc,
      diagramType: nextType,
      mermaidSource: nextTemplate,
      themeId: getCurrentColorModeThemeId(),
      theme: undefined,
      animation: { autoRun: false, globalSpeed: 1, rules: [] },
      simulationSteps: [],
      updatedAt: new Date().toISOString(),
    });

    diagramStore.setSelectedElementId(null);
    diagramStore.loadDocument(resetDoc, 'system');

    const synced = get().syncActiveDiagramIntoProject();
    if (synced) {
      saveProjectToStorage(synced);
      set({ savedProjects: listProjectsFromStorage() });
    }
  },
}));
