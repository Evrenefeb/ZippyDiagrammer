import type {
  AnimationConfig,
  DiagramType,
  SimulationStep,
} from '@/core/schema';
import type { UpdateSource } from './common';

/**
 * Immutable snapshot of a known-valid diagram state (`R-02` & Rule 6).
 * Invalid Mermaid syntax states are never pushed onto the history stack.
 */
export interface HistorySnapshot {
  readonly mermaidSource: string;
  readonly diagramType: DiagramType;
  readonly themeId: string;
  readonly animation: AnimationConfig;
  readonly simulationSteps: readonly SimulationStep[];
  readonly timestamp: number;
  readonly source: UpdateSource;
}

/**
 * Undo/Redo stack contract (`M1.2`).
 *
 * Error recovery note (Rule 6):
 * When the editor currently holds uncommitted invalid syntax (`syntaxError !== null`),
 * triggering Undo (`Ctrl+Z` or `SyntaxErrorBanner` button) must first restore `current()`
 * (the most recent valid snapshot) before stepping further back with `undo()`.
 */
export interface HistoryStack {
  /**
   * Records a new valid state snapshot and clears the redo branch.
   */
  push(snapshot: HistorySnapshot): void;

  /**
   * Returns the latest valid snapshot without moving the cursor.
   */
  current(): HistorySnapshot | null;

  /**
   * Moves backward one valid snapshot and returns it, or `null` if at the oldest entry.
   */
  undo(): HistorySnapshot | null;

  /**
   * Moves forward one valid snapshot and returns it, or `null` if no redo entry exists.
   */
  redo(): HistorySnapshot | null;

  canUndo(): boolean;
  canRedo(): boolean;
  size(): number;
  clear(): void;
}
