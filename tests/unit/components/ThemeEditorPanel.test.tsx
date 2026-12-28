// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createDiagramStore } from '@/app/store';
import { ThemeEditorPanel } from '@/components/sidebar/ThemeEditorPanel';
import {
  BUILT_IN_THEME_PRESETS,
  defaultThemeEngine,
  parseThemeJson,
  scopeCustomCss,
  tokensToCssVariables,
} from '@/engine/themes';

afterEach(() => {
  cleanup();
});

describe('ThemeEngine & ThemeEditorPanel (M2.5)', () => {
  it('renders all 3 built-in presets and switches active theme', () => {
    const store = createDiagramStore();
    render(<ThemeEditorPanel store={store} />);

    const cleanBtn = screen.getByTestId('theme-preset-clean-modern');
    const neonBtn = screen.getByTestId('theme-preset-dark-neon');
    const sketchBtn = screen.getByTestId('theme-preset-minimal-sketch');

    expect(cleanBtn).toHaveTextContent('Clean Modern');
    expect(neonBtn).toHaveTextContent('Dark Neon');
    expect(sketchBtn).toHaveTextContent('Minimal Sketch');
    expect(cleanBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(neonBtn);
    expect(store.getState().activeThemeId).toBe('dark-neon');
    expect(neonBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(sketchBtn);
    expect(store.getState().activeThemeId).toBe('minimal-sketch');
    expect(sketchBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('maps tokens to all --zd-* CSS variables and semantic aliases accurately', () => {
    const sketch = BUILT_IN_THEME_PRESETS.find((p) => p.id === 'minimal-sketch');
    expect(sketch).toBeDefined();

    const vars = tokensToCssVariables(sketch!.tokens);
    expect(vars['--zd-canvas-bg']).toBe('#fffdf9');
    expect(vars['--zd-background']).toBe('#fffdf9');
    expect(vars['--zd-node-bg']).toBe('#faf7f2');
    expect(vars['--zd-node-fill']).toBe('#faf7f2');
    expect(vars['--zd-node-border']).toBe('#292524');
    expect(vars['--zd-node-text']).toBe('#1c1917');
    expect(vars['--zd-edge-color']).toBe('#44403c');
    expect(vars['--zd-edge-label-bg']).toBe('#f5f5f4');
    expect(vars['--zd-edge-label-color']).toBe('#292524');
    expect(vars['--zd-accent']).toBe('#d97706');
    expect(vars['--zd-accent-glow']).toContain('rgba(217, 119, 6');
    expect(vars['--zd-highlight']).toBe('#f59e0b');
    expect(vars['--zd-error']).toBe('#b91c1c');
    expect(vars['--zd-font-family']).toBe('Georgia, serif');
    expect(vars['--zd-font-size']).toBe('14px');
    expect(vars['--zd-border-radius']).toBe('4px');
    expect(vars['--zd-border-width']).toBe('1.5px');
    expect(vars['--zd-line-style']).toBe('dashed');
    expect(vars['--zd-edge-style']).toBe('dashed');
    expect(vars['--zd-edge-dasharray']).toBe('6 4');

    const solidVars = tokensToCssVariables({
      ...sketch!.tokens,
      lineStyle: 'solid',
    });
    expect(solidVars['--zd-edge-dasharray']).toBe('none');

    const dottedVars = tokensToCssVariables({
      ...sketch!.tokens,
      lineStyle: 'dotted',
    });
    expect(dottedVars['--zd-edge-dasharray']).toBe('2 3');

    const container = document.createElement('div');
    defaultThemeEngine.applyThemeToContainer(container, sketch!);
    expect(container.classList.contains('zd-canvas-scope')).toBe(true);
    expect(container.style.getPropertyValue('--zd-canvas-bg')).toBe('#fffdf9');
    expect(container.style.getPropertyValue('--zd-edge-dasharray')).toBe('6 4');
  });

  it('updates store custom theme when UI-first token controls change', () => {
    const store = createDiagramStore();
    render(<ThemeEditorPanel store={store} />);

    const bgPicker = screen.getByTestId('color-picker-canvasBackground');
    fireEvent.change(bgPicker, { target: { value: '#123456' } });

    const radiusSlider = screen.getByTestId('slider-border-radius');
    fireEvent.change(radiusSlider, { target: { value: '20' } });

    const widthSlider = screen.getByTestId('slider-border-width');
    fireEvent.change(widthSlider, { target: { value: '4' } });

    const fontSlider = screen.getByTestId('slider-font-size');
    fireEvent.change(fontSlider, { target: { value: '18' } });

    const dottedBtn = screen.getByTestId('line-style-dotted');
    fireEvent.click(dottedBtn);

    const state = store.getState();
    expect(state.lastUpdateSource).toBe('system');
    expect(state.activeThemeId).toBe('clean-modern-custom');
    const custom = state.customThemes.find((t) => t.id === state.activeThemeId);
    expect(custom).toBeDefined();
    expect(custom?.tokens.canvasBackground).toBe('#123456');
    expect(custom?.tokens.borderRadius).toBe(20);
    expect(custom?.tokens.borderWidth).toBe(4);
    expect(custom?.tokens.fontSize).toBe(18);
    expect(custom?.tokens.lineStyle).toBe('dotted');
  });

  it('validates .theme.json import: accepts valid schema JSON and rejects malformed or unsafe JSON', async () => {
    const store = createDiagramStore();
    render(<ThemeEditorPanel store={store} />);

    const input = screen.getByTestId('theme-import-input') as HTMLInputElement;

    // Valid theme JSON
    const validTheme = {
      schemaVersion: '1.0.0',
      id: 'ocean-pulse',
      name: 'Ocean Pulse',
      tokens: {
        canvasBackground: '#042f2e',
        nodeBackground: '#134e4a',
        nodeBorderColor: '#2dd4bf',
        nodeTextColor: '#f0fdfa',
        edgeColor: '#5eead4',
        edgeLabelBackground: '#0f766e',
        edgeLabelColor: '#ccfbf1',
        accentColor: '#14b8a6',
        highlightColor: '#2dd4bf',
        errorColor: '#fb7185',
        fontFamily: 'Inter, sans-serif',
        fontSize: 15,
        borderRadius: 12,
        borderWidth: 2,
        lineStyle: 'solid',
      },
      customCSS: '.node rect { opacity: 0.96; }',
    };

    const validFile = new File([JSON.stringify(validTheme)], 'ocean.theme.json', {
      type: 'application/json',
    });
    fireEvent.change(input, { target: { files: [validFile] } });

    await waitFor(() => {
      expect(store.getState().activeThemeId).toBe('ocean-pulse');
    });
    expect(screen.getByTestId('theme-import-success')).toHaveTextContent('Ocean Pulse');
    expect(screen.getByTestId('custom-theme-ocean-pulse')).toBeInTheDocument();

    // Malformed JSON
    const badFile = new File(['{not-valid-json'], 'broken.theme.json', {
      type: 'application/json',
    });
    fireEvent.change(input, { target: { files: [badFile] } });
    await waitFor(() => {
      expect(screen.getByTestId('theme-import-error')).toBeInTheDocument();
    });

    // Unsafe <script> in customCSS
    const scriptTheme = {
      ...validTheme,
      id: 'evil-script',
      customCSS: '<script>alert(1)</script>',
    };
    const scriptFile = new File([JSON.stringify(scriptTheme)], 'evil.theme.json', {
      type: 'application/json',
    });
    fireEvent.change(input, { target: { files: [scriptFile] } });
    await waitFor(() => {
      expect(screen.getByTestId('theme-import-error')).toHaveTextContent(/customCSS/i);
    });
    expect(store.getState().customThemes.some((t) => t.id === 'evil-script')).toBe(false);

    // Unsafe @import (including comment-obfuscated)
    const importTheme = {
      ...validTheme,
      id: 'evil-import',
      customCSS: '@import url("https://evil.example/a.css");',
    };
    const importFile = new File([JSON.stringify(importTheme)], 'import.theme.json', {
      type: 'application/json',
    });
    fireEvent.change(input, { target: { files: [importFile] } });
    await waitFor(() => {
      expect(screen.getByTestId('theme-import-error')).toBeInTheDocument();
    });
    expect(store.getState().customThemes.some((t) => t.id === 'evil-import')).toBe(false);

    // Direct parseThemeJson check on comment-obfuscated @import
    const obfuscatedResult = parseThemeJson(
      JSON.stringify({
        ...validTheme,
        id: 'obfuscated-import',
        customCSS: '@/*bypass*/import url("https://evil.example/x.css");',
      }),
    );
    expect(obfuscatedResult.ok).toBe(false);

    // Delete custom theme and confirm active theme resets to default preset
    fireEvent.click(screen.getByTestId('delete-custom-theme-ocean-pulse'));
    await waitFor(() => {
      expect(store.getState().activeThemeId).toBe('clean-modern');
    });
    expect(screen.queryByTestId('custom-theme-ocean-pulse')).not.toBeInTheDocument();
  });

  it('keeps Advanced Custom CSS collapsed by default, blocks unsafe input, and scopes selectors strictly (R-04)', () => {
    const store = createDiagramStore();
    render(<ThemeEditorPanel store={store} />);

    // Collapsed by default
    const toggle = screen.getByTestId('advanced-custom-css-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('advanced-custom-css-panel')).not.toBeInTheDocument();

    // Expand
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const textarea = screen.getByTestId('custom-css-textarea');
    const applyBtn = screen.getByTestId('custom-css-apply');

    // Reject <script>
    fireEvent.change(textarea, { target: { value: '<script>alert(1)</script>' } });
    expect(screen.getByTestId('custom-css-error')).toBeInTheDocument();
    expect(applyBtn).toBeDisabled();

    // Reject </style>
    fireEvent.change(textarea, { target: { value: '.node {} </style><img src=x>' } });
    expect(screen.getByTestId('custom-css-error')).toBeInTheDocument();
    expect(applyBtn).toBeDisabled();

    // Reject @import
    fireEvent.change(textarea, {
      target: { value: '@import url("https://example.com/evil.css");' },
    });
    expect(screen.getByTestId('custom-css-error')).toBeInTheDocument();
    expect(applyBtn).toBeDisabled();

    // Reject javascript: and expression()
    fireEvent.change(textarea, {
      target: { value: '.node { background: url(javascript:alert(1)); }' },
    });
    expect(screen.getByTestId('custom-css-error')).toBeInTheDocument();
    expect(applyBtn).toBeDisabled();

    fireEvent.change(textarea, {
      target: { value: '.node { width: expression(alert(1)); }' },
    });
    expect(screen.getByTestId('custom-css-error')).toBeInTheDocument();
    expect(applyBtn).toBeDisabled();

    // Apply valid custom CSS
    fireEvent.change(textarea, {
      target: { value: '.node rect { stroke-width: 3px; }' },
    });
    expect(screen.queryByTestId('custom-css-error')).not.toBeInTheDocument();
    expect(applyBtn).toBeEnabled();
    fireEvent.click(applyBtn);

    const activeCustom = store
      .getState()
      .customThemes.find((t) => t.id === store.getState().activeThemeId);
    expect(activeCustom?.customCSS).toBe('.node rect { stroke-width: 3px; }');
    expect(screen.getByTestId('custom-css-applied')).toBeInTheDocument();

    // scopeCustomCss unit assertions
    const scoped = scopeCustomCss(`
      :root { --leak: red; }
      html, body .node { color: #111; }
      html > body .edgePath { stroke: #222; }
      .body-label { font-weight: 600; }
      @media (max-width: 600px) {
        body .label { font-size: 12px; }
      }
      @keyframes zdPulse {
        0% { opacity: 0.7; }
        100% { opacity: 1; }
      }
    `);

    expect(scoped).toContain('.zd-canvas-scope {');
    expect(scoped).toContain('.zd-canvas-scope, .zd-canvas-scope .node {');
    expect(scoped).toContain('.zd-canvas-scope .edgePath {');
    expect(scoped).toContain('.zd-canvas-scope .body-label {');
    expect(scoped).toContain('@media (max-width: 600px) {');
    expect(scoped).toContain('.zd-canvas-scope .label {');
    expect(scoped).toContain('@keyframes zdPulse {');
    expect(scoped).not.toMatch(/(^|[\s,{])(:root|html|body)(\s|,|\{)/i);

    expect(() => scopeCustomCss('@import url("x.css");')).toThrow();
    expect(() => scopeCustomCss('@/*x*/import url("x.css");')).toThrow();
    expect(() => scopeCustomCss('<script>alert(1)</script>')).toThrow();
    expect(() => scopeCustomCss('a { color: red; } </style>')).toThrow();
    expect(() =>
      scopeCustomCss('a { background: url(data:text/html,<svg>); }'),
    ).toThrow();
  });
});
