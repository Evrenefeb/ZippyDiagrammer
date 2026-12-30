// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDiagramStore } from '@/app/store';
import { SyntaxErrorBanner } from '@/components/controls/SyntaxErrorBanner';
import type { ParsedDiagram } from '@/core/contracts';
import { useLocaleStore } from '@/i18n';

function makeValidParsedDiagram(rawSource: string): ParsedDiagram {
  return {
    diagramType: 'flowchart',
    rawSource,
    nodes: [
      { id: 'A', label: 'Start', shape: 'rect' },
      { id: 'B', label: 'End', shape: 'rect' },
    ],
    edges: [{ id: 'A->B', from: 'A', to: 'B', style: 'solid' }],
    metadata: {},
  };
}

describe('SyntaxErrorBanner', () => {
  beforeEach(() => {
    useLocaleStore.getState().setLocale('tr');
  });

  afterEach(() => {
    cleanup();
  });

  it('renders nothing when syntaxError is null', () => {
    const store = createDiagramStore();
    const { container } = render(<SyntaxErrorBanner store={store} />);

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByTestId('syntax-error-banner')).not.toBeInTheDocument();
  });

  it('displays error message and line badge when syntaxError includes line number', () => {
    const store = createDiagramStore();
    store.getState().reportSyntaxError({
      message: 'Unexpected token "-->"',
      line: 4,
    });

    render(<SyntaxErrorBanner store={store} />);

    const banner = screen.getByTestId('syntax-error-banner');
    expect(banner).toBeInTheDocument();
    expect(banner).toHaveAttribute('role', 'alert');
    expect(banner).toHaveAttribute('aria-live', 'assertive');
    expect(screen.getByText('Geçersiz Mermaid sözdizimi')).toBeInTheDocument();
    expect(screen.getByText('Unexpected token "-->"')).toBeInTheDocument();
    expect(screen.getByTestId('syntax-error-line-badge')).toHaveTextContent(
      'Satır 4',
    );
  });

  it('includes column in the line badge when both line and column are provided', () => {
    const store = createDiagramStore();
    store.getState().reportSyntaxError({
      message: 'Parse error near node label',
      line: 4,
      column: 12,
    });

    render(<SyntaxErrorBanner store={store} />);

    expect(screen.getByTestId('syntax-error-line-badge')).toHaveTextContent(
      'Satır 4, Sütun 12',
    );
  });

  it('displays error cleanly without a line badge when syntaxError.line is omitted', () => {
    const store = createDiagramStore();
    store.getState().reportSyntaxError({
      message: 'Unrecognized diagram header',
    });

    render(<SyntaxErrorBanner store={store} />);

    expect(screen.getByTestId('syntax-error-banner')).toBeInTheDocument();
    expect(screen.getByText('Unrecognized diagram header')).toBeInTheDocument();
    expect(
      screen.queryByTestId('syntax-error-line-badge'),
    ).not.toBeInTheDocument();
  });

  it('calls undoToLastValid, restores last valid source, and hides the banner on click', async () => {
    const user = userEvent.setup();
    const store = createDiagramStore();
    const validSource = 'flowchart TD\n  A[Start] --> B[End]';

    store
      .getState()
      .commitValidRender(makeValidParsedDiagram(validSource), 'code');
    store.getState().setMermaidSource('flowchart TD\n  A[Broken -->', 'code');
    store.getState().reportSyntaxError({
      message: 'Expecting closing bracket',
      line: 2,
    });

    const originalUndo = store.getState().undoToLastValid;
    const undoSpy = vi.fn((source?: 'code' | 'canvas' | 'system') => {
      originalUndo(source);
    });
    store.setState({ undoToLastValid: undoSpy });

    render(<SyntaxErrorBanner store={store} />);

    const undoButton = screen.getByRole('button', {
      name: /Geri Al \(Ctrl\+Z\)/i,
    });
    expect(undoButton).toBeEnabled();

    await user.click(undoButton);

    expect(undoSpy).toHaveBeenCalledTimes(1);
    expect(undoSpy).toHaveBeenCalledWith('system');
    expect(store.getState().mermaidSource).toBe(validSource);
    expect(store.getState().syntaxError).toBeNull();
    expect(screen.queryByTestId('syntax-error-banner')).not.toBeInTheDocument();
  });

  it('disables Geri Al (Ctrl+Z) button when canUndo is false', () => {
    const store = createDiagramStore();
    store.getState().reportSyntaxError({
      message: 'Invalid Mermaid header',
      line: 1,
    });

    expect(store.getState().canUndo).toBe(false);

    render(<SyntaxErrorBanner store={store} />);

    const undoButton = screen.getByRole('button', {
      name: /Geri Al \(Ctrl\+Z\)/i,
    });
    expect(undoButton).toBeDisabled();
  });
});
