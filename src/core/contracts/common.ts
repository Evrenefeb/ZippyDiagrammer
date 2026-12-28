/**
 * Deterministic DOM attribute injected onto rendered Mermaid SVG nodes/edges (`R-01`).
 */
export const DATA_ZD_ID_ATTR = 'data-zd-id' as const;

/**
 * Companion DOM attribute indicating the semantic element kind (`node`, `edge`, etc.).
 */
export const DATA_ZD_KIND_ATTR = 'data-zd-kind' as const;

/**
 * CSS class applied to the canvas wrapper so `customCSS` remains strictly scoped (`R-04`).
 */
export const CANVAS_SCOPE_CLASS = 'zd-canvas-scope' as const;

/**
 * Mandatory state mutation origin tag preventing bidirectional sync loops (`R-02`).
 */
export type UpdateSource = 'code' | 'canvas' | 'system';

/**
 * Dual-mode playback selector (`PlaybackDock.tsx`).
 */
export type PlaybackMode = 'animation' | 'simulation';

/**
 * Left resizable sidebar tab identifiers.
 */
export type SidebarTab = 'code' | 'simulation' | 'theme';

/**
 * Structured syntax error details surfaced in `SyntaxErrorBanner.tsx`.
 */
export interface SyntaxErrorInfo {
  readonly message: string;
  readonly line?: number;
  readonly column?: number;
  readonly rawError?: string;
}

/**
 * Discriminated result union for fallible parsing, mutation, and import operations.
 */
export type Result<T, E = SyntaxErrorInfo> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}
