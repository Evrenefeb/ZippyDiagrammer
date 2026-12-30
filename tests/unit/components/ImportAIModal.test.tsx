// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDiagramStore } from '@/app/store';
import { useProjectStore } from '@/app/store/useProjectStore';
import { ImportAIModal } from '@/components/modals/ImportAIModal';
import { useLocaleStore } from '@/i18n';

const currentDir = dirname(fileURLToPath(import.meta.url));
const validDiagramRaw = readFileSync(
  resolve(currentDir, '../../fixtures/valid-diagram.json'),
  'utf-8',
);
const invalidDiagramRaw = readFileSync(
  resolve(currentDir, '../../fixtures/invalid-diagram.json'),
  'utf-8',
);
const sampleSequenceMmd = readFileSync(
  resolve(currentDir, '../../fixtures/sample-sequence.mmd'),
  'utf-8',
);

function resetProjectStore(): void {
  window.localStorage.clear();
  useLocaleStore.getState().setLocale('tr');
  useProjectStore.setState({
    isProjectInitialized: false,
    activeProject: null,
    savedProjects: [],
    leftTab: 'project',
  });
}

describe('ImportAIModal', () => {
  beforeEach(() => {
    resetProjectStore();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders nothing when isImportModalOpen is false', () => {
    const store = createDiagramStore();
    const { container } = render(<ImportAIModal store={store} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows Zod validation errors and disables submit for invalid AI JSON', () => {
    const store = createDiagramStore();
    store.getState().setImportModalOpen(true);

    render(<ImportAIModal store={store} />);

    const textarea = screen.getByTestId('import-ai-textarea');
    fireEvent.change(textarea, { target: { value: invalidDiagramRaw } });

    expect(screen.getByTestId('import-validation-error')).toBeInTheDocument();
    expect(screen.getByTestId('import-ai-submit-btn')).toBeDisabled();
  });

  it('validates valid AI JSON and imports it into the active project', async () => {
    const user = userEvent.setup();
    const store = createDiagramStore();
    store.getState().setImportModalOpen(true);
    useProjectStore.getState().createProject('AI Import Projesi');

    render(<ImportAIModal store={store} />);

    const textarea = screen.getByTestId('import-ai-textarea');
    fireEvent.change(textarea, { target: { value: validDiagramRaw } });

    expect(screen.getByTestId('import-validation-success')).toBeInTheDocument();
    expect(screen.getByText('Order Checkout Flow')).toBeInTheDocument();

    const submitBtn = screen.getByTestId('import-ai-submit-btn');
    expect(submitBtn).toBeEnabled();

    await user.click(submitBtn);

    const activeProject = useProjectStore.getState().activeProject;
    expect(activeProject?.diagrams).toHaveLength(2);
    expect(activeProject?.diagrams[1]?.title).toBe('Order Checkout Flow');
    expect(activeProject?.diagrams[1]?.simulationSteps).toHaveLength(3);
    expect(store.getState().isImportModalOpen).toBe(false);
  });

  it('supports Markdown / Mermaid tab import when no active project is loaded', async () => {
    const user = userEvent.setup();
    const store = createDiagramStore();
    store.getState().setImportModalOpen(true);

    render(<ImportAIModal store={store} />);

    await user.click(screen.getByTestId('import-tab-markdown'));

    const wrappedMarkdown = `# Login Sequence\n\n\`\`\`mermaid\n${sampleSequenceMmd}\`\`\``;
    const textarea = screen.getByTestId('import-ai-textarea');
    fireEvent.change(textarea, { target: { value: wrappedMarkdown } });

    expect(screen.getByTestId('import-validation-success')).toBeInTheDocument();
    expect(screen.getByText('Login Sequence')).toBeInTheDocument();

    await user.click(screen.getByTestId('import-ai-submit-btn'));

    expect(store.getState().diagramType).toBe('sequence');
    expect(store.getState().title).toBe('Login Sequence');
    expect(store.getState().isImportModalOpen).toBe(false);
  });
});
