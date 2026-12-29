import { useCallback, useEffect, useMemo, type CSSProperties } from 'react';
import { configureDiagramStore, useDiagramStore } from '@/app/store';
import { renderMermaidWithAnnotations } from '@/components/canvas/mermaidRenderer';
import { PlaybackDock } from '@/components/controls/PlaybackDock';
import { SyntaxErrorBanner } from '@/components/controls/SyntaxErrorBanner';
import { FlowchartWorkspace } from '@/components/flowchart';
import { AppShell, type ExportFormat } from '@/components/layout';
import { ImportAIModal } from '@/components/modals/ImportAIModal';
import { SequenceWorkspace } from '@/components/sequence';
import { CodeEditorPanel } from '@/components/sidebar/CodeEditorPanel';
import { SimulationPanel } from '@/components/sidebar/SimulationPanel';
import { ThemeEditorPanel } from '@/components/sidebar/ThemeEditorPanel';
import { defaultAdapterRegistry } from '@/core/adapters';
import { CANVAS_SCOPE_CLASS } from '@/core/contracts';
import {
  copyLlmPromptTemplate,
  exportDiagramToJson,
} from '@/core/export/jsonExporter';
import { exportDiagramToMarkdown } from '@/core/export/mdExporter';
import { exportDiagramToSvg } from '@/core/export/svgExporter';
import type { DiagramType } from '@/core/schema';
import {
  BrowserFileTransferService,
  LocalStorageAdapter,
  MIME_TYPE_JSON,
  sanitizeFilename,
} from '@/core/storage';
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

  const handleExport = useCallback(
    (format: ExportFormat) => {
      const doc = useDiagramStore.getState().toDocument();
      const fileTransfer = new BrowserFileTransferService();

      if (format === 'json') {
        const bundle = exportDiagramToJson(doc, activeTheme);
        fileTransfer.downloadFile({
          filename: sanitizeFilename(doc.title, '.json'),
          content: bundle.jsonString,
          mimeType: MIME_TYPE_JSON,
        });
        return;
      }

      if (format === 'md') {
        const md = exportDiagramToMarkdown(doc, {
          includeTitleHeading: true,
          includeMetadataComments: true,
        });
        fileTransfer.downloadMarkdown(md, doc.title);
        return;
      }

      if (format === 'svg') {
        const playbackMode = useDiagramStore.getState().playbackMode;
        void (async () => {
          const liveSvg = document.querySelector<SVGSVGElement>(
            `.${CANVAS_SCOPE_CLASS} [data-zd-svg-host="true"] svg`,
          );

          if (liveSvg) {
            const svgString = exportDiagramToSvg(liveSvg, doc, {
              theme: activeTheme,
              includeAnimations: true,
              playbackMode,
              includeSimulationCaptions: true,
            });
            fileTransfer.downloadSvg(svgString, doc.title);
            return;
          }

          // Flowchart (React Flow) mode: render clean annotated Mermaid SVG off-screen for standalone export
          const rendered = await renderMermaidWithAnnotations(
            doc.mermaidSource,
            doc.diagramType,
            Date.now(),
          );
          if (!rendered.ok) {
            return;
          }
          const parser = new DOMParser();
          const parsedDoc = parser.parseFromString(
            rendered.svgMarkup,
            'image/svg+xml',
          );
          const svgCandidate = parsedDoc.documentElement;
          if (!svgCandidate || svgCandidate.tagName.toLowerCase() !== 'svg') {
            return;
          }
          const svgString = exportDiagramToSvg(
            svgCandidate as unknown as SVGSVGElement,
            doc,
            {
              theme: activeTheme,
              includeAnimations: true,
              playbackMode,
              includeSimulationCaptions: true,
            },
          );
          fileTransfer.downloadSvg(svgString, doc.title);
        })();
      }
    },
    [activeTheme],
  );

  const handleCopyPromptTemplate = useCallback(() => {
    const doc = useDiagramStore.getState().toDocument();
    void copyLlmPromptTemplate(doc, activeTheme);
  }, [activeTheme]);

  return (
    <>
      <AppShell
        topBarProps={{
          onDiagramTypeSelect: handleDiagramTypeSelect,
          onExport: handleExport,
          onCopyPromptTemplate: handleCopyPromptTemplate,
        }}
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
      <ImportAIModal activeTheme={activeTheme} />
    </>
  );
}
