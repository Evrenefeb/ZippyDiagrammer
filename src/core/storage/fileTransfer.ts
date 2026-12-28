import type { FileTransferService } from '@/core/contracts';
import {
  AIImportPayloadSchema,
  DiagramDocumentSchema,
  ThemeDefinitionSchema,
  type AIImportPayload,
  type DiagramDocument,
  type ThemeDefinition,
} from '@/core/schema';
import { StorageUnavailableError, StorageValidationError } from './errors';

export const MAX_FILENAME_BASE_LENGTH = 80 as const;
export const FALLBACK_FILENAME_BASE = 'diagram' as const;

export const MIME_TYPE_JSON = 'application/json;charset=utf-8' as const;
export const MIME_TYPE_MARKDOWN = 'text/markdown;charset=utf-8' as const;
export const MIME_TYPE_SVG = 'image/svg+xml;charset=utf-8' as const;

export type SupportedFileExtension = '.json' | '.md' | '.theme.json' | '.svg' | (string & {});

const TURKISH_CHAR_MAP: Readonly<Record<string, string>> = {
  ğ: 'g',
  Ğ: 'G',
  ü: 'u',
  Ü: 'U',
  ş: 's',
  Ş: 'S',
  ı: 'i',
  İ: 'I',
  ö: 'o',
  Ö: 'O',
  ç: 'c',
  Ç: 'C',
};

const TURKISH_CHAR_REGEX = /[ğĞüÜşŞıİöÖçÇ]/g;
const WINDOWS_RESERVED_DEVICE_REGEX = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;
const ILLEGAL_FS_AND_PATH_REGEX = /[<>:"/\\|?*]+/g;

function stripControlChars(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code > 0x1f && (code < 0x7f || code > 0x9f)) {
      out += input[i];
    }
  }
  return out;
}

function transliterateTurkish(input: string): string {
  // Handle decomposed uppercase dotted I (I + U+0307) first before NFKD stripping.
  return input
    .replace(/I\u0307/g, 'I')
    .replace(TURKISH_CHAR_REGEX, (ch) => TURKISH_CHAR_MAP[ch] ?? ch)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
}

function normalizeExtension(extension: string): string {
  const cleaned = stripControlChars(extension)
    .trim()
    .replace(/[<>:"/\\|?*\s]+/g, '')
    .replace(/^\.+/, '');

  if (cleaned.length === 0) {
    return '';
  }

  return `.${cleaned.toLowerCase()}`;
}

function stripMatchingExtension(baseInput: string, normalizedExt: string): string {
  if (normalizedExt.length === 0) {
    return baseInput;
  }

  const trimmed = baseInput.trim();
  const lower = trimmed.toLowerCase();

  if (normalizedExt === '.theme.json') {
    if (lower.endsWith('.theme.json')) {
      return trimmed.slice(0, trimmed.length - '.theme.json'.length);
    }
    if (lower.endsWith('.theme')) {
      return trimmed.slice(0, trimmed.length - '.theme'.length);
    }
    if (lower.endsWith('.json')) {
      return trimmed.slice(0, trimmed.length - '.json'.length);
    }
    return trimmed;
  }

  if (lower.endsWith(normalizedExt)) {
    return trimmed.slice(0, trimmed.length - normalizedExt.length);
  }

  return trimmed;
}

/**
 * Produces a cross-platform safe, deterministic download filename:
 * - Transliterates Turkish characters (`ğ->g`, `İ->I`, `ı->i`, `ş->s`, etc.)
 * - Strips null bytes, control chars, `..` traversal sequences, path separators, and `<>:"/\|?*`
 * - Guards against Windows reserved device names (`CON`, `PRN`, `AUX`, `NUL`, `COM1`-`COM9`, `LPT1`-`LPT9`)
 * - Normalizes whitespace & punctuation into single hyphens, trims dots/hyphens, caps length at 80 chars,
 *   falls back to `'diagram'`, and appends `extension` without duplicating `.theme.json` or simple extensions.
 */
export function sanitizeFilename(rawName: string, extension: SupportedFileExtension): string {
  const normalizedExt = normalizeExtension(extension);

  let working = stripControlChars(rawName);
  working = transliterateTurkish(working);
  working = stripMatchingExtension(working, normalizedExt);

  // Strip parent traversal sequences, path separators, and illegal filesystem characters
  working = working.replace(/\.\.+/g, '-').replace(ILLEGAL_FS_AND_PATH_REGEX, '-');

  // Normalize remaining whitespace and punctuation into hyphens
  working = working
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/\.+/g, '.')
    .replace(/-+/g, '-')
    .replace(/(\.-|-\.)+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '');

  if (working.length > MAX_FILENAME_BASE_LENGTH) {
    working = working.slice(0, MAX_FILENAME_BASE_LENGTH).replace(/^[.-]+|[.-]+$/g, '');
  }

  if (working.length === 0) {
    working = FALLBACK_FILENAME_BASE;
  }

  if (WINDOWS_RESERVED_DEVICE_REGEX.test(working)) {
    working = `${FALLBACK_FILENAME_BASE}-${working}`
      .slice(0, MAX_FILENAME_BASE_LENGTH)
      .replace(/^[.-]+|[.-]+$/g, '');
  }

  return `${working}${normalizedExt}`;
}

function splitExistingExtension(filename: string): {
  readonly base: string;
  readonly ext: string;
} {
  const trimmed = filename.trim();
  if (trimmed.toLowerCase().endsWith('.theme.json')) {
    return {
      base: trimmed.slice(0, trimmed.length - '.theme.json'.length),
      ext: '.theme.json',
    };
  }
  const match = /^([\s\S]*?)(\.[A-Za-z0-9]{1,16})$/.exec(trimmed);
  if (match && match[2]) {
    return {
      base: match[1] ?? '',
      ext: match[2].toLowerCase(),
    };
  }
  return { base: trimmed, ext: '' };
}

export interface UrlObjectApi {
  createObjectURL(obj: Blob | MediaSource): string;
  revokeObjectURL(url: string): void;
}

export interface BrowserFileTransferOptions {
  readonly documentRef?: Document;
  readonly urlApi?: UrlObjectApi;
  readonly revokeDelayMs?: number;
}

function parseJsonOrThrow(rawText: string, operation: string): unknown {
  try {
    return JSON.parse(rawText) as unknown;
  } catch (error: unknown) {
    throw new StorageValidationError({
      operation,
      cause: error,
      message: `Invalid JSON syntax while reading file during "${operation}".`,
    });
  }
}

/**
 * Browser-only implementation of `FileTransferService` with Zod-validated helpers
 * for `.json`, `.md`, `.svg`, and `.theme.json` import/export (`R-04`).
 */
export class BrowserFileTransferService implements FileTransferService {
  private readonly documentRef?: Document;
  private readonly urlApi?: UrlObjectApi;
  private readonly revokeDelayMs: number;

  constructor(options: BrowserFileTransferOptions = {}) {
    this.documentRef = options.documentRef;
    this.urlApi = options.urlApi;
    this.revokeDelayMs = options.revokeDelayMs ?? 0;
  }

  private getDocument(): Document {
    const doc =
      this.documentRef ?? (typeof globalThis !== 'undefined' ? globalThis.document : undefined);
    if (!doc) {
      throw new StorageUnavailableError('DOM Document is unavailable for file download.');
    }
    return doc;
  }

  private getUrlApi(): UrlObjectApi {
    const api = this.urlApi ?? (typeof globalThis !== 'undefined' ? globalThis.URL : undefined);
    if (!api || typeof api.createObjectURL !== 'function' || typeof api.revokeObjectURL !== 'function') {
      throw new StorageUnavailableError(
        'URL.createObjectURL / URL.revokeObjectURL is unavailable in this environment.',
      );
    }
    return api;
  }

  downloadFile(options: {
    readonly filename: string;
    readonly content: string;
    readonly mimeType: string;
  }): void {
    const doc = this.getDocument();
    const urlApi = this.getUrlApi();

    const { base, ext } = splitExistingExtension(options.filename);
    const safeFilename = sanitizeFilename(base, ext);
    const blob = new Blob([options.content], { type: options.mimeType });
    const objectUrl = urlApi.createObjectURL(blob);

    const anchor = doc.createElement('a');
    anchor.href = objectUrl;
    anchor.download = safeFilename;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';

    const container = doc.body ?? doc.documentElement;
    container.appendChild(anchor);
    try {
      anchor.click();
    } finally {
      anchor.remove();
      if (this.revokeDelayMs > 0) {
        setTimeout(() => {
          urlApi.revokeObjectURL(objectUrl);
        }, this.revokeDelayMs);
      } else {
        urlApi.revokeObjectURL(objectUrl);
      }
    }
  }

  async readTextFile(file: Blob): Promise<string> {
    if (typeof file.text === 'function') {
      return file.text();
    }

    if (typeof FileReader !== 'undefined') {
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          resolve(typeof reader.result === 'string' ? reader.result : '');
        };
        reader.onerror = () => {
          reject(reader.error ?? new Error('Failed to read text file via FileReader.'));
        };
        reader.readAsText(file, 'utf-8');
      });
    }

    throw new StorageUnavailableError('Neither Blob.text() nor FileReader is available.');
  }

  downloadDiagramJson(document: DiagramDocument, filenameBase?: string): string {
    const parsed = DiagramDocumentSchema.safeParse(document);
    if (!parsed.success) {
      throw new StorageValidationError({
        operation: 'downloadFile',
        issues: parsed.error.issues,
        cause: parsed.error,
      });
    }

    const filename = sanitizeFilename(filenameBase ?? parsed.data.title, '.json');
    this.downloadFile({
      filename,
      content: JSON.stringify(parsed.data, null, 2),
      mimeType: MIME_TYPE_JSON,
    });
    return filename;
  }

  downloadThemeJson(theme: ThemeDefinition, filenameBase?: string): string {
    const parsed = ThemeDefinitionSchema.safeParse(theme);
    if (!parsed.success) {
      throw new StorageValidationError({
        operation: 'downloadFile',
        issues: parsed.error.issues,
        cause: parsed.error,
      });
    }

    const filename = sanitizeFilename(filenameBase ?? parsed.data.name, '.theme.json');
    this.downloadFile({
      filename,
      content: JSON.stringify(parsed.data, null, 2),
      mimeType: MIME_TYPE_JSON,
    });
    return filename;
  }

  downloadMarkdown(markdownContent: string, filenameBase: string): string {
    const filename = sanitizeFilename(filenameBase, '.md');
    this.downloadFile({
      filename,
      content: markdownContent,
      mimeType: MIME_TYPE_MARKDOWN,
    });
    return filename;
  }

  downloadSvg(svgContent: string, filenameBase: string): string {
    const filename = sanitizeFilename(filenameBase, '.svg');
    this.downloadFile({
      filename,
      content: svgContent,
      mimeType: MIME_TYPE_SVG,
    });
    return filename;
  }

  async readDiagramJsonFile(file: Blob): Promise<DiagramDocument> {
    const text = await this.readTextFile(file);
    const raw = parseJsonOrThrow(text, 'readFile');
    const parsed = DiagramDocumentSchema.safeParse(raw);
    if (!parsed.success) {
      throw new StorageValidationError({
        operation: 'readFile',
        issues: parsed.error.issues,
        cause: parsed.error,
      });
    }
    return parsed.data;
  }

  async readAIImportJsonFile(file: Blob): Promise<AIImportPayload> {
    const text = await this.readTextFile(file);
    const raw = parseJsonOrThrow(text, 'readFile');
    const parsed = AIImportPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      throw new StorageValidationError({
        operation: 'readFile',
        issues: parsed.error.issues,
        cause: parsed.error,
      });
    }
    return parsed.data;
  }

  async readThemeJsonFile(file: Blob): Promise<ThemeDefinition> {
    const text = await this.readTextFile(file);
    const raw = parseJsonOrThrow(text, 'readFile');
    const parsed = ThemeDefinitionSchema.safeParse(raw);
    if (!parsed.success) {
      throw new StorageValidationError({
        operation: 'readFile',
        issues: parsed.error.issues,
        cause: parsed.error,
      });
    }
    return parsed.data;
  }

  async readMarkdownFile(file: Blob): Promise<string> {
    return this.readTextFile(file);
  }
}
