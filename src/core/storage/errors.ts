import type { ZodIssue } from 'zod';

export type StorageOperation =
  | 'init'
  | 'listDiagrams'
  | 'getDiagram'
  | 'saveDiagram'
  | 'deleteDiagram'
  | 'listCustomThemes'
  | 'getCustomTheme'
  | 'saveCustomTheme'
  | 'deleteCustomTheme'
  | 'getLastActiveDiagramId'
  | 'setLastActiveDiagramId'
  | 'downloadFile'
  | 'readFile';

export interface StorageQuotaErrorOptions {
  readonly operation: StorageOperation | string;
  readonly key?: string;
  readonly cause?: unknown;
  readonly message?: string;
}

/**
 * Thrown when `localStorage` or `IndexedDB` rejects a write due to browser storage quota limits.
 */
export class StorageQuotaExceededError extends Error {
  override readonly name = 'StorageQuotaExceededError' as const;
  readonly operation: string;
  readonly key?: string;
  override readonly cause?: unknown;

  constructor(options: StorageQuotaErrorOptions) {
    const defaultMsg = options.key
      ? `Browser storage quota exceeded during "${options.operation}" for key "${options.key}".`
      : `Browser storage quota exceeded during "${options.operation}".`;
    super(options.message ?? defaultMsg);
    Object.setPrototypeOf(this, new.target.prototype);
    this.operation = options.operation;
    this.key = options.key;
    this.cause = options.cause;
  }
}

export interface StorageValidationErrorOptions {
  readonly operation: StorageOperation | string;
  readonly key?: string;
  readonly issues?: readonly ZodIssue[];
  readonly cause?: unknown;
  readonly message?: string;
}

/**
 * Thrown when a persisted or imported payload fails JSON parsing or Zod schema validation (`R-04`).
 */
export class StorageValidationError extends Error {
  override readonly name = 'StorageValidationError' as const;
  readonly operation: string;
  readonly key?: string;
  readonly issues: readonly ZodIssue[];
  override readonly cause?: unknown;

  constructor(options: StorageValidationErrorOptions) {
    const issueSummary =
      options.issues && options.issues.length > 0
        ? `: ${options.issues.map((i) => `${i.path.join('.') || '<root>'} (${i.message})`).join('; ')}`
        : '';
    const defaultMsg = `Storage payload validation failed during "${options.operation}"${issueSummary}`;
    super(options.message ?? defaultMsg);
    Object.setPrototypeOf(this, new.target.prototype);
    this.operation = options.operation;
    this.key = options.key;
    this.issues = options.issues ?? [];
    this.cause = options.cause;
  }
}

/**
 * Thrown when no browser storage backend (`IndexedDB` or `localStorage`) is available.
 */
export class StorageUnavailableError extends Error {
  override readonly name = 'StorageUnavailableError' as const;
  override readonly cause?: unknown;

  constructor(message = 'No compatible browser storage backend is available.', cause?: unknown) {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);
    this.cause = cause;
  }
}

const QUOTA_ERROR_NAMES = new Set([
  'QuotaExceededError',
  'NS_ERROR_DOM_QUOTA_REACHED',
  'W3C_QuotaExceededError',
]);

const QUOTA_ERROR_CODES = new Set([22, 1014]);

/**
 * Detects browser quota errors across Chromium, Firefox, Safari, and `jsdom` mocks.
 */
export function isQuotaExceededError(error: unknown): boolean {
  if (error instanceof StorageQuotaExceededError) {
    return true;
  }
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const candidate = error as { readonly name?: unknown; readonly code?: unknown };
  if (typeof candidate.name === 'string' && QUOTA_ERROR_NAMES.has(candidate.name)) {
    return true;
  }
  if (typeof candidate.code === 'number' && QUOTA_ERROR_CODES.has(candidate.code)) {
    return true;
  }

  return false;
}

/**
 * Normalizes browser quota exceptions into `StorageQuotaExceededError` and rethrows all errors.
 */
export function toQuotaErrorIfApplicable(
  error: unknown,
  meta: { readonly operation: StorageOperation | string; readonly key?: string },
): never {
  if (error instanceof StorageQuotaExceededError) {
    throw error;
  }
  if (isQuotaExceededError(error)) {
    throw new StorageQuotaExceededError({
      operation: meta.operation,
      key: meta.key,
      cause: error,
    });
  }
  throw error;
}
