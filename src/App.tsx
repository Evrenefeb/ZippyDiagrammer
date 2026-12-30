import { useCallback, useEffect, useMemo, type CSSProperties } from 'react';
import { configureDiagramStore, useDiagramStore } from '@/app/store';
import { useProjectStore } from '@/app/store/useProjectStore';
import { renderMermaidWithAnnotations } from '@/components/canvas/mermaidRenderer';
import { PlaybackDock } from '@/components/controls/PlaybackDock';
import { SyntaxErrorBanner } from '@/components/controls/SyntaxErrorBanner';
import { ClassWorkspace } from '@/components/classDiagram';
import { ErWorkspace } from '@/components/erDiagram';
import { FlowchartWorkspace } from '@/components/flowchart';
import { FolderWorkspace } from '@/components/folderDiagram';
import { StateWorkspace } from '@/components/stateDiagram';
import {
  AppShell,
  type ExportFormat,
  type ProjectExportFormat,
} from '@/components/layout';
import { ImportAIModal } from '@/components/modals/ImportAIModal';
import { SequenceWorkspace } from '@/components/sequence';
import { CodeEditorPanel } from '@/components/sidebar/CodeEditorPanel';
import { MermaidPreviewPanel } from '@/components/sidebar/MermaidPreviewPanel';
import { ProjectPanel } from '@/components/sidebar/ProjectPanel';
import { SimulationPanel } from '@/components/sidebar/SimulationPanel';
import { defaultAdapterRegistry } from '@/core/adapters';
import { CANVAS_SCOPE_CLASS } from '@/core/contracts';
import {
  copyLlmPromptTemplate,
  exportDiagramToJson,
} from '@/core/export/jsonExporter';
import { exportDiagramToMarkdown } from '@/core/export/mdExporter';
import { exportDiagramToNaiveLanguage } from '@/core/export/naiveLanguageExporter';
import {
  exportProjectToJson,
  exportProjectToMarkdown,
} from '@/core/export/projectExporter';
import { exportDiagramToSvg } from '@/core/export/svgExporter';
import {
  BrowserFileTransferService,
  LocalStorageAdapter,
  MIME_TYPE_JSON,
  sanitizeFilename,
} from '@/core/storage';
import { getPresetById, tokensToCssVariables } from '@/engine/themes';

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
  const initialize = useDiagramStore((state) => state.initialize);
  const setActiveThemeId = useDiagramStore((state) => state.setActiveThemeId);
  const initializeProjects = useProjectStore(
    (state) => state.initializeProjects,
  );

  useEffect(() => {
    void (async () => {
      await initialize();
      try {
        const savedMode = window.localStorage.getItem('zd:color-mode');
        const desiredThemeId =
          savedMode === 'light' ? 'clean-modern' : 'dark-neon';
        if (useDiagramStore.getState().activeThemeId !== desiredThemeId) {
          setActiveThemeId(desiredThemeId, 'system');
        }
      } catch {
        // Fallback to store theme if localStorage is unavailable
      }
      initializeProjects();
    })();
  }, [initialize, initializeProjects, setActiveThemeId]);

  const isDark = activeThemeId === 'dark-neon';

  const activeTheme = useMemo(
    () => getPresetById(isDark ? 'dark-neon' : 'clean-modern'),
    [isDark],
  );

  const canvasStyle = useMemo(
    () => tokensToCssVariables(activeTheme.tokens) as CSSProperties,
    [activeTheme.tokens],
  );

  const handleExportProject = useCallback((format: ProjectExportFormat) => {
    const project = useProjectStore.getState().getExportableActiveProject();
    if (!project) {
      return;
    }
    const fileTransfer = new BrowserFileTransferService();
    if (format === 'project-json') {
      const jsonString = exportProjectToJson(project);
      fileTransfer.downloadFile({
        filename: sanitizeFilename(`${project.title}-project`, '.json'),
        content: jsonString,
        mimeType: MIME_TYPE_JSON,
      });
      return;
    }
    const md = exportProjectToMarkdown(project);
    fileTransfer.downloadMarkdown(md, `${project.title}-project`);
  }, []);

  const handleExportDiagram = useCallback(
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

      if (format === 'naive-txt') {
        const prose = exportDiagramToNaiveLanguage(doc, {
          style: 'prose',
          includeSimulationWalkthrough: true,
        });
        fileTransfer.downloadFile({
          filename: sanitizeFilename(`${doc.title}-plain`, '.txt'),
          content: prose,
          mimeType: 'text/plain;charset=utf-8',
        });
        return;
      }

      if (format === 'naive-md') {
        const structured = exportDiagramToNaiveLanguage(doc, {
          style: 'structured',
          includeSimulationWalkthrough: true,
        });
        fileTransfer.downloadMarkdown(structured, `${doc.title}-plain`);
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
          onExport: handleExportDiagram,
          onExportProject: handleExportProject,
          onCopyPromptTemplate: handleCopyPromptTemplate,
        }}
        projectPanel={<ProjectPanel />}
        simulationPanel={<SimulationPanel />}
        codePanel={<CodeEditorPanel />}
        previewPanel={
          <MermaidPreviewPanel style={canvasStyle} isDark={isDark} />
        }
        canvasSlot={
          diagramType === 'sequence' ? (
            <SequenceWorkspace style={canvasStyle} />
          ) : diagramType === 'class' ? (
            <ClassWorkspace style={canvasStyle} />
          ) : diagramType === 'er' ? (
            <ErWorkspace style={canvasStyle} />
          ) : diagramType === 'folder' ? (
            <FolderWorkspace style={canvasStyle} />
          ) : diagramType === 'state' ? (
            <StateWorkspace style={canvasStyle} />
          ) : (
            <FlowchartWorkspace style={canvasStyle} />
          )
        }
        errorBannerSlot={<SyntaxErrorBanner />}
        playbackDockSlot={<PlaybackDock />}
      />
      <ImportAIModal activeTheme={activeTheme} />
    </>
  );
}
