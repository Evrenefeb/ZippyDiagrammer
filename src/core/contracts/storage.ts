import type {
  DiagramDocument,
  DiagramType,
  ThemeDefinition,
  WorkspaceMode,
} from '@/core/schema';

/**
 * Lightweight metadata entry for `TopBar` diagram switcher listings.
 */
export interface DiagramSummary {
  readonly id: string;
  readonly title: string;
  readonly diagramType: DiagramType;
  readonly workspaceMode: WorkspaceMode;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * Local-First persistence contract (`M1.1`).
 * Implementations must operate strictly in the browser (`IndexedDB` / `localStorage`)
 * with zero cloud or external database dependencies.
 */
export interface StorageAdapter {
  init(): Promise<void>;

  listDiagrams(): Promise<DiagramSummary[]>;
  getDiagram(id: string): Promise<DiagramDocument | null>;
  saveDiagram(document: DiagramDocument): Promise<void>;
  deleteDiagram(id: string): Promise<void>;

  listCustomThemes(): Promise<ThemeDefinition[]>;
  getCustomTheme(id: string): Promise<ThemeDefinition | null>;
  saveCustomTheme(theme: ThemeDefinition): Promise<void>;
  deleteCustomTheme(id: string): Promise<void>;

  getLastActiveDiagramId(): Promise<string | null>;
  setLastActiveDiagramId(id: string | null): Promise<void>;
}

/**
 * Browser file download / upload helper contract for local `.json`, `.md`, `.svg`, and `.theme.json` files.
 */
export interface FileTransferService {
  downloadFile(options: {
    readonly filename: string;
    readonly content: string;
    readonly mimeType: string;
  }): void;
  readTextFile(file: Blob): Promise<string>;
}
