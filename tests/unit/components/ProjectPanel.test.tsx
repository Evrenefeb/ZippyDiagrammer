// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useDiagramStore } from '@/app/store';
import { useProjectStore } from '@/app/store/useProjectStore';
import { ProjectPanel } from '@/components/sidebar/ProjectPanel';
import { ProjectDocumentSchema } from '@/core/schema/project.schema';
import { useLocaleStore } from '@/i18n';

const currentDir = dirname(fileURLToPath(import.meta.url));
const validProjectRaw = readFileSync(
  resolve(currentDir, '../../fixtures/valid-project.json'),
  'utf-8',
);

function resetStores(): void {
  window.localStorage.clear();
  useLocaleStore.getState().setLocale('tr');
  useProjectStore.setState({
    isProjectInitialized: false,
    activeProject: null,
    savedProjects: [],
    leftTab: 'project',
  });
}

describe('ProjectPanel', () => {
  beforeEach(() => {
    resetStores();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows loading state when no active project is initialized', () => {
    render(<ProjectPanel />);
    expect(screen.getByText('Proje yükleniyor...')).toBeInTheDocument();
  });

  it('renders project title, diagram list, and simulation step badges', () => {
    const project = ProjectDocumentSchema.parse(JSON.parse(validProjectRaw));
    useProjectStore.getState().importProject(project);

    render(<ProjectPanel />);

    expect(screen.getByTestId('project-panel')).toBeInTheDocument();
    expect(screen.getByText('E-Commerce Architecture')).toBeInTheDocument();
    expect(screen.getByText('2 diyagram')).toBeInTheDocument();
    expect(screen.getByText('Checkout Flowchart')).toBeInTheDocument();
    expect(screen.getByText('Auth Sequence')).toBeInTheDocument();
    expect(screen.getByText('1 adım')).toBeInTheDocument();
    expect(screen.getByText('2 adım')).toBeInTheDocument();
  });

  it('adds a new diagram, switches active diagram, and isolates simulation steps', async () => {
    const user = userEvent.setup();
    const project = ProjectDocumentSchema.parse(JSON.parse(validProjectRaw));
    useProjectStore.getState().importProject(project);

    render(<ProjectPanel />);

    // Switch to Auth Sequence
    await user.click(screen.getByText('Auth Sequence'));
    expect(useDiagramStore.getState().toDocument().id).toBe('diag-seq-1');
    expect(useDiagramStore.getState().simulationSteps).toHaveLength(2);

    // Add a new Flowchart diagram via the dropdown
    await user.click(screen.getByTestId('project-add-diagram-btn'));
    await user.click(screen.getByRole('button', { name: 'Flowchart' }));

    expect(screen.getByText('3 diyagram')).toBeInTheDocument();
    expect(useDiagramStore.getState().diagramType).toBe('flowchart');
    expect(useDiagramStore.getState().simulationSteps).toHaveLength(0);
  });

  it('allows renaming the project inline and deleting a diagram', async () => {
    const user = userEvent.setup();
    const project = ProjectDocumentSchema.parse(JSON.parse(validProjectRaw));
    useProjectStore.getState().importProject(project);

    render(<ProjectPanel />);

    // Rename project
    await user.click(screen.getByTitle('Proje adını düzenle'));
    const input = screen.getByDisplayValue('E-Commerce Architecture');
    await user.clear(input);
    await user.type(input, 'Zippy Studio Suite{Enter}');

    expect(screen.getByText('Zippy Studio Suite')).toBeInTheDocument();
    expect(useProjectStore.getState().activeProject?.title).toBe(
      'Zippy Studio Suite',
    );

    // Delete Auth Sequence
    await user.click(screen.getByRole('button', { name: 'Sil: Auth Sequence' }));
    expect(screen.queryByText('Auth Sequence')).not.toBeInTheDocument();
    expect(screen.getByText('1 diyagram')).toBeInTheDocument();
  });
});
