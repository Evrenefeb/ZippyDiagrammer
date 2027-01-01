// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { useDiagramStore } from '@/app/store';
import { useProjectStore } from '@/app/store/useProjectStore';
import { loadFlowchartLayout, saveFlowchartLayout } from '@/components/flowchart/layoutStorage';
import {
  buildExportableProject,
  exportProjectToJson,
  exportProjectToMarkdown,
  parseImportedProjectJson,
} from '@/core/export/projectExporter';
import {
  PROJECT_SCHEMA_VERSION,
  ProjectDocumentSchema,
  type ProjectDocument,
} from '@/core/schema/project.schema';
import { useLocaleStore } from '@/i18n';
import {
  deleteProjectFromStorage,
  getActiveProjectIdFromStorage,
  listProjectsFromStorage,
  loadProjectFromStorage,
  saveProjectToStorage,
  setActiveProjectIdInStorage,
} from '@/core/storage/projectStorage';

const currentDir = dirname(fileURLToPath(import.meta.url));
const validProjectRaw = readFileSync(
  resolve(currentDir, '../fixtures/valid-project.json'),
  'utf-8',
);

function loadValidProjectFixture(): ProjectDocument {
  return ProjectDocumentSchema.parse(JSON.parse(validProjectRaw));
}

function resetStores(): void {
  window.localStorage.clear();
  useLocaleStore.getState().setLocale('en');
  useProjectStore.setState({
    isProjectInitialized: false,
    activeProject: null,
    savedProjects: [],
    leftTab: 'project',
  });
}

describe('ProjectDocumentSchema', () => {
  it('validates a multi-diagram project fixture with layouts and embedded simulations', () => {
    const parsed = ProjectDocumentSchema.safeParse(JSON.parse(validProjectRaw));
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.schemaVersion).toBe(PROJECT_SCHEMA_VERSION);
      expect(parsed.data.diagrams).toHaveLength(2);
      expect(parsed.data.layouts['diag-flow-1']?.edgeRouting).toBe('step');
      expect(parsed.data.layouts['diag-flow-1']?.nodes.A?.x).toBe(100);
    }
  });

  it('rejects a project with zero diagrams or invalid schemaVersion', () => {
    const base = loadValidProjectFixture();
    const emptyDiagrams = ProjectDocumentSchema.safeParse({
      ...base,
      diagrams: [],
    });
    expect(emptyDiagrams.success).toBe(false);

    const wrongVersion = ProjectDocumentSchema.safeParse({
      ...base,
      schemaVersion: '2.0.0',
    });
    expect(wrongVersion.success).toBe(false);
  });
});

describe('projectStorage (localStorage CRUD)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('saves, loads, lists, tracks active id, and deletes projects cleanly', () => {
    const projA = loadValidProjectFixture();
    const projB: ProjectDocument = {
      ...projA,
      id: 'proj-fixture-2',
      title: 'Payments Platform',
      updatedAt: '2026-04-02T12:00:00.000Z',
    };

    saveProjectToStorage(projA);
    saveProjectToStorage(projB);
    setActiveProjectIdInStorage(projB.id);

    expect(getActiveProjectIdFromStorage()).toBe(projB.id);

    const loadedA = loadProjectFromStorage(projA.id);
    expect(loadedA?.title).toBe('E-Commerce Architecture');
    expect(loadedA?.diagrams).toHaveLength(2);

    const listed = listProjectsFromStorage();
    expect(listed).toHaveLength(2);
    // Sorted newest updatedAt first
    expect(listed[0]?.id).toBe(projB.id);
    expect(listed[0]?.diagramCount).toBe(2);
    expect(listed[1]?.id).toBe(projA.id);

    deleteProjectFromStorage(projB.id);
    expect(loadProjectFromStorage(projB.id)).toBeNull();
    expect(getActiveProjectIdFromStorage()).toBeNull();
    expect(listProjectsFromStorage()).toHaveLength(1);
  });

  it('returns null when stored project JSON is corrupted', () => {
    window.localStorage.setItem('zd:projects:item:corrupt-id', '{not-json');
    expect(loadProjectFromStorage('corrupt-id')).toBeNull();
  });
});

describe('projectExporter (JSON roundtrip & Markdown summary)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('collects live flowchart layouts during export and restores them on import', () => {
    const project = loadValidProjectFixture();
    saveFlowchartLayout('diag-flow-1', {
      edgeRouting: 'straight',
      nodes: {
        A: { x: 250, y: 80, width: 180, height: 64 },
        B: { x: 250, y: 260, width: 180, height: 64 },
      },
      edgeHandles: {
        'flowchart:edge:A->B:0': {
          sourceHandle: 'bottom',
          targetHandle: 'top',
        },
      },
    });

    const exportedJson = exportProjectToJson(project);
    window.localStorage.clear();

    const imported = parseImportedProjectJson(exportedJson);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.project.title).toBe('E-Commerce Architecture');
      expect(imported.project.diagrams).toHaveLength(2);
      const restoredLayout = loadFlowchartLayout('diag-flow-1');
      expect(restoredLayout.edgeRouting).toBe('straight');
      expect(restoredLayout.nodes.A?.x).toBe(250);
    }
  });

  it('normalizes invalid activeDiagramId to the first diagram on export', () => {
    const project = loadValidProjectFixture();
    const normalized = buildExportableProject({
      ...project,
      activeDiagramId: 'non-existent-id',
    });
    expect(normalized.activeDiagramId).toBe(project.diagrams[0]?.id);
  });

  it('rejects malformed JSON and schema-invalid project files gracefully', () => {
    const syntaxErr = parseImportedProjectJson('{invalid');
    expect(syntaxErr.ok).toBe(false);
    if (!syntaxErr.ok) {
      expect(syntaxErr.error).toContain('JSON parse error');
    }

    const schemaErr = parseImportedProjectJson(JSON.stringify({ id: 'x', diagrams: [] }));
    expect(schemaErr.ok).toBe(false);
    if (!schemaErr.ok) {
      expect(schemaErr.error).toContain('Invalid project file');
    }
  });

  it('exports an AI-friendly Markdown summary including every diagram and simulation walkthrough', () => {
    const project = loadValidProjectFixture();
    const markdown = exportProjectToMarkdown(project);

    expect(markdown).toContain('# Project: E-Commerce Architecture');
    expect(markdown).toContain('total of **2** diagrams');
    expect(markdown).toContain('## 1. Checkout Flowchart (`flowchart`)');
    expect(markdown).toContain('## 2. Auth Sequence (`sequence`)');
    expect(markdown).toContain('```mermaid');
    expect(markdown).toContain('Cart is reviewed');
    expect(markdown).toContain('Login request is sent');
    expect(markdown).toContain('Success response is returned');
  });
});

describe('useProjectStore (multi-diagram switching & simulation isolation)', () => {
  beforeEach(() => {
    resetStores();
  });

  it('isolates simulationSteps and animation rules when switching between diagrams', () => {
    const fixture = loadValidProjectFixture();
    useProjectStore.getState().importProject(fixture);

    // Initially on diag-flow-1 (1 simulation step, 1 animation rule)
    expect(useDiagramStore.getState().toDocument().id).toBe('diag-flow-1');
    expect(useDiagramStore.getState().diagramType).toBe('flowchart');
    expect(useDiagramStore.getState().simulationSteps).toHaveLength(1);
    expect(useDiagramStore.getState().simulationSteps[0]?.targetId).toBe(
      'flowchart:node:A',
    );
    expect(useDiagramStore.getState().animation.rules).toHaveLength(1);

    // Add a new simulation step to the flowchart diagram
    useDiagramStore.getState().addSimulationStep(
      {
        id: 'flow-sim-2',
        order: 1,
        targetId: 'flowchart:node:B',
        effect: 'glow',
        durationMs: 900,
        caption: 'Payment is collected',
      },
      'canvas',
    );
    expect(useDiagramStore.getState().simulationSteps).toHaveLength(2);

    // Switch to the Sequence diagram — Flowchart steps must NOT leak over
    useProjectStore.getState().selectDiagram('diag-seq-1');
    expect(useDiagramStore.getState().toDocument().id).toBe('diag-seq-1');
    expect(useDiagramStore.getState().diagramType).toBe('sequence');
    expect(useDiagramStore.getState().simulationSteps).toHaveLength(2);
    expect(useDiagramStore.getState().simulationSteps[0]?.targetId).toBe(
      'sequence:msg:0:Client->API',
    );
    expect(useDiagramStore.getState().animation.rules).toHaveLength(0);

    // Switch back to Flowchart — our newly added step must still be preserved
    useProjectStore.getState().selectDiagram('diag-flow-1');
    expect(useDiagramStore.getState().simulationSteps).toHaveLength(2);
    expect(useDiagramStore.getState().simulationSteps[1]?.caption).toBe(
      'Payment is collected',
    );
  });

  it('clears incompatible simulationSteps and animations when switching active diagram type', () => {
    const fixture = loadValidProjectFixture();
    useProjectStore.getState().importProject(fixture);

    expect(useDiagramStore.getState().diagramType).toBe('flowchart');
    expect(useDiagramStore.getState().simulationSteps).toHaveLength(1);
    expect(useDiagramStore.getState().animation.rules).toHaveLength(1);

    useProjectStore.getState().switchActiveDiagramType('sequence');

    expect(useDiagramStore.getState().diagramType).toBe('sequence');
    expect(useDiagramStore.getState().simulationSteps).toHaveLength(0);
    expect(useDiagramStore.getState().animation.rules).toHaveLength(0);
  });

  it('supports adding, renaming, duplicating, and deleting diagrams inside a project', () => {
    useProjectStore.getState().createProject('Test Project');
    expect(useProjectStore.getState().activeProject?.diagrams).toHaveLength(1);

    const added = useProjectStore
      .getState()
      .addDiagramToProject('sequence', 'Login Flow');
    expect(added).not.toBeNull();
    expect(useProjectStore.getState().activeProject?.diagrams).toHaveLength(2);
    expect(useDiagramStore.getState().title).toBe('Login Flow');

    useProjectStore.getState().renameDiagram(added!.id, 'Login Flow v2');
    expect(useDiagramStore.getState().title).toBe('Login Flow v2');

    const copy = useProjectStore.getState().duplicateDiagram(added!.id);
    expect(copy?.title).toBe('Login Flow v2 (Copy)');
    expect(useProjectStore.getState().activeProject?.diagrams).toHaveLength(3);

    useProjectStore.getState().deleteDiagramFromProject(copy!.id);
    expect(useProjectStore.getState().activeProject?.diagrams).toHaveLength(2);
  });
});
