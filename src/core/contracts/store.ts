import type {
  AIImportPayload,
  AnimationConfig,
  AnimationRule,
  DiagramDocument,
  DiagramType,
  SimulationStep,
  ThemeDefinition,
  ThemeTokens,
  WorkspaceMode,
} from '@/core/schema';
import type { CanvasMutation, ParsedDiagram } from './adapter';
import type {
  PlaybackMode,
  Result,
  SidebarTab,
  SyntaxErrorInfo,
  UpdateSource,
} from './common';
import type { DiagramSummary } from './storage';

/**
 * Canonical Zustand store state shared across `M1.2`, `M2.1–M2.5`, `M3.3`, and `M4.2`.
 */
export interface DiagramStoreState {
  readonly isInitialized: boolean;

  // Document identity & library
  readonly documentId: string;
  readonly title: string;
  readonly workspaceMode: WorkspaceMode;
  readonly diagramType: DiagramType;
  readonly mermaidSource: string;
  readonly savedDiagrams: readonly DiagramSummary[];

  // Parse, render & error recovery state
  readonly parsedDiagram: ParsedDiagram | null;
  readonly syntaxError: SyntaxErrorInfo | null;
  readonly selectedElementId: string | null;
  readonly hideMetadataComments: boolean;

  // UI & dual-mode playback state
  readonly sidebarTab: SidebarTab;
  readonly playbackMode: PlaybackMode;
  readonly isImportModalOpen: boolean;

  // Theme state
  readonly activeThemeId: string;
  readonly customThemes: readonly ThemeDefinition[];

  // Animation & Simulation data
  readonly animation: AnimationConfig;
  readonly simulationSteps: readonly SimulationStep[];

  // History flags (`Ctrl+Z` / `Ctrl+Y` & broken syntax recovery)
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

/**
 * Canonical Zustand store actions (`M1.2`).
 * All state mutations affecting diagram content carry an explicit `UpdateSource` (`R-02`).
 */
export interface DiagramStoreActions {
  // Initialization & document lifecycle
  initialize(): Promise<void>;
  createNewDiagram(options?: {
    readonly title?: string;
    readonly diagramType?: DiagramType;
  }): Promise<void>;
  openDiagram(id: string): Promise<void>;
  saveCurrentDiagram(): Promise<void>;
  deleteDiagram(id: string): Promise<void>;
  setTitle(title: string, source?: UpdateSource): void;
  setWorkspaceMode(mode: WorkspaceMode): void;
  loadDocument(document: DiagramDocument, source?: UpdateSource): void;
  importAIPayload(payload: AIImportPayload, source?: UpdateSource): void;
  toDocument(): DiagramDocument;

  // Code & canvas synchronization (`R-02`)
  setDiagramType(diagramType: DiagramType, source: UpdateSource): void;
  setMermaidSource(mermaidSource: string, source: UpdateSource): void;
  applyCanvasMutation(
    mutation: CanvasMutation,
    source?: UpdateSource,
  ): Result<string, SyntaxErrorInfo>;
  commitValidRender(parsed: ParsedDiagram, source: UpdateSource): void;
  reportSyntaxError(error: SyntaxErrorInfo | null): void;

  // Selection & UI controls
  setSelectedElementId(zdId: string | null): void;
  setHideMetadataComments(hide: boolean): void;
  setSidebarTab(tab: SidebarTab): void;
  setPlaybackMode(mode: PlaybackMode): void;
  setImportModalOpen(open: boolean): void;

  // Theme management (`M2.5`)
  setActiveThemeId(themeId: string, source?: UpdateSource): void;
  upsertCustomTheme(theme: ThemeDefinition): Promise<void>;
  deleteCustomTheme(themeId: string): Promise<void>;
  updateActiveThemeTokens(patch: Partial<ThemeTokens>, source?: UpdateSource): void;
  updateActiveThemeCustomCss(customCSS: string, source?: UpdateSource): void;

  // Animation rules (`M3.1` & `M3.3`)
  setAutoRun(autoRun: boolean, source?: UpdateSource): void;
  setGlobalAnimationSpeed(speed: number, source?: UpdateSource): void;
  upsertAnimationRule(rule: AnimationRule, source?: UpdateSource): void;
  removeAnimationRule(ruleId: string, source?: UpdateSource): void;

  // Simulation steps (`M3.2` & `M3.3`)
  addSimulationStep(
    step: Omit<SimulationStep, 'id' | 'order'> & { readonly id?: string },
    source?: UpdateSource,
  ): void;
  updateSimulationStep(
    stepId: string,
    patch: Partial<Omit<SimulationStep, 'id'>>,
    source?: UpdateSource,
  ): void;
  removeSimulationStep(stepId: string, source?: UpdateSource): void;
  reorderSimulationSteps(
    orderedStepIds: readonly string[],
    source?: UpdateSource,
  ): void;

  // History & broken-syntax undo recovery (`Rule 6`)
  undo(): void;
  redo(): void;
}

export type DiagramStore = DiagramStoreState & DiagramStoreActions;
