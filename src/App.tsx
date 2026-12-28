import { useCallback, useEffect, useMemo, type CSSProperties } from 'react';
import { configureDiagramStore, useDiagramStore } from '@/app/store';
import { PlaybackDock } from '@/components/controls/PlaybackDock';
import { SyntaxErrorBanner } from '@/components/controls/SyntaxErrorBanner';
import { FlowchartWorkspace } from '@/components/flowchart';
import { AppShell } from '@/components/layout';
import { SequenceWorkspace } from '@/components/sequence';
import { CodeEditorPanel } from '@/components/sidebar/CodeEditorPanel';
import { SimulationPanel } from '@/components/sidebar/SimulationPanel';
import { ThemeEditorPanel } from '@/components/sidebar/ThemeEditorPanel';
import { defaultAdapterRegistry } from '@/core/adapters';
import type { DiagramType } from '@/core/schema';
import { LocalStorageAdapter } from '@/core/storage';
import {
  resolveThemeDefinition,
  scopeCustomCss,
  tokensToCssVariables,
} from '@/engine/themes';

let isStoreConfigured = false;

function ensureStoreConfigured(): void {
  if (isStoreConfigured) {
    return;
  }
  isStoreConfigured = true;
  configureDiagramStore({
    storage: new LocalStorageAdapter(),
    adapters: defaultAdapterRegistry,
  });
}

ensureStoreConfigured();

export function App() {
  const diagramType = useDiagramStore((state) => state.diagramType);
  const activeThemeId = useDiagramStore((state) => state.activeThemeId);
  const customThemes = useDiagramStore((state) => state.customThemes);
  const initialize = useDiagramStore((state) => state.initialize);
  const setDiagramType = useDiagramStore((state) => state.setDiagramType);
  const setMermaidSource = useDiagramStore((state) => state.setMermaidSource);
  const setSelectedElementId = useDiagramStore(
    (state) => state.setSelectedElementId,
  );

  useEffect(() => {
    void initialize();
  }, [initialize]);

  const activeTheme = useMemo(
    () => resolveThemeDefinition(activeThemeId, customThemes),
    [activeThemeId, customThemes],
  );

  const canvasStyle = useMemo(
    () => tokensToCssVariables(activeTheme.tokens) as CSSProperties,
    [activeTheme.tokens],
  );

  const scopedCustomCss = useMemo(() => {
    const raw = activeTheme.customCSS.trim();
    if (!raw) {
      return '';
    }
    try {
      return scopeCustomCss(raw);
    } catch {
      return '';
    }
  }, [activeTheme.customCSS]);

  const handleDiagramTypeSelect = useCallback(
    (nextType: DiagramType) => {
      const currentSource = useDiagramStore.getState().mermaidSource;
      const detected = defaultAdapterRegistry.detect(currentSource);
      const targetAdapter = defaultAdapterRegistry.get(nextType);

      setSelectedElementId(null);
      setDiagramType(nextType, 'system');

      if (targetAdapter && (!detected || detected.type !== nextType)) {
        setMermaidSource(targetAdapter.defaultTemplate, 'system');
      }
    },
    [setDiagramType, setMermaidSource, setSelectedElementId],
  );

  return (
    <AppShell
      topBarProps={{ onDiagramTypeSelect: handleDiagramTypeSelect }}
      codePanel={<CodeEditorPanel />}
      simulationPanel={<SimulationPanel />}
      themePanel={<ThemeEditorPanel />}
      canvasSlot={
        diagramType === 'sequence' ? (
          <SequenceWorkspace
            style={canvasStyle}
            customCssText={scopedCustomCss}
          />
        ) : (
          <FlowchartWorkspace
            style={canvasStyle}
            customCssText={scopedCustomCss}
          />
        )
      }
      errorBannerSlot={<SyntaxErrorBanner />}
      playbackDockSlot={<PlaybackDock />}
    />
  );
}
