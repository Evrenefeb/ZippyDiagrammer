export {
  StorageQuotaExceededError,
  StorageValidationError,
  StorageUnavailableError,
  isQuotaExceededError,
  toQuotaErrorIfApplicable,
  type StorageOperation,
  type StorageQuotaErrorOptions,
  type StorageValidationErrorOptions,
} from './errors';

export {
  DEFAULT_STORAGE_NAMESPACE,
  LocalStorageAdapter,
  type StorageBackendMode,
  type LocalStorageAdapterOptions,
} from './local';

export {
  MAX_FILENAME_BASE_LENGTH,
  FALLBACK_FILENAME_BASE,
  MIME_TYPE_JSON,
  MIME_TYPE_MARKDOWN,
  MIME_TYPE_SVG,
  sanitizeFilename,
  BrowserFileTransferService,
  type SupportedFileExtension,
  type UrlObjectApi,
  type BrowserFileTransferOptions,
} from './fileTransfer';
