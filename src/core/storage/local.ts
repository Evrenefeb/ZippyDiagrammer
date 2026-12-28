import type { DiagramSummary, StorageAdapter } from '@/core/contracts';
import {
  DiagramDocumentSchema,
  ThemeDefinitionSchema,
  type DiagramDocument,
  type ThemeDefinition,
} from '@/core/schema';
import {
  StorageUnavailableError,
  StorageValidationError,
  isQuotaExceededError,
  toQuotaErrorIfApplicable,
  type StorageOperation,
} from './errors';

export const DEFAULT_STORAGE_NAMESPACE = 'zippy-diagrammer' as const;

export type StorageBackendMode = 'auto' | 'indexeddb' | 'localstorage';

export interface LocalStorageAdapterOptions {
  readonly backend?: StorageBackendMode;
  readonly storage?: Storage;
  readonly indexedDBFactory?: IDBFactory;
  readonly namespace?: string;
}

const IDB_DB_VERSION = 1;
const STORE_DIAGRAMS = 'diagrams' as const;
const STORE_THEMES = 'themes' as const;
const STORE_META = 'meta' as const;
const META_LAST_ACTIVE_DIAGRAM_KEY = 'lastActiveDiagramId' as const;

type StoreName = typeof STORE_DIAGRAMS | typeof STORE_THEMES | typeof STORE_META;

interface RawStorageEntry {
  readonly key?: string;
  readonly value: unknown;
}

interface StorageDriver {
  readonly kind: 'indexeddb' | 'localstorage';
  getAllRaw(store: StoreName, operation: StorageOperation): Promise<RawStorageEntry[]>;
  getRaw(store: StoreName, key: string, operation: StorageOperation): Promise<unknown>;
  putRaw(store: StoreName, key: string, value: unknown, operation: StorageOperation): Promise<void>;
  deleteRaw(store: StoreName, key: string, operation: StorageOperation): Promise<void>;
}

class WebLocalStorageDriver implements StorageDriver {
  readonly kind = 'localstorage' as const;
  private readonly storage: Storage;
  private readonly namespace: string;

  constructor(storage: Storage, namespace: string) {
    this.storage = storage;
    this.namespace = namespace;
  }

  private buildPrefix(store: StoreName): string {
    return `${this.namespace}:${store}:`;
  }

  private buildKey(store: StoreName, key: string): string {
    return `${this.buildPrefix(store)}${key}`;
  }

  async getAllRaw(store: StoreName): Promise<RawStorageEntry[]> {
    const prefix = this.buildPrefix(store);
    const matchingKeys: string[] = [];

    for (let i = 0; i < this.storage.length; i += 1) {
      const k = this.storage.key(i);
      if (k !== null && k.startsWith(prefix)) {
        matchingKeys.push(k);
      }
    }

    const items: RawStorageEntry[] = [];
    for (const fullKey of matchingKeys) {
      const raw = this.storage.getItem(fullKey);
      if (raw === null) {
        continue;
      }
      try {
        items.push({
          key: fullKey.slice(prefix.length),
          value: JSON.parse(raw) as unknown,
        });
      } catch {
        // Corrupted JSON entry is skipped cleanly rather than crashing listing (`R-04`).
      }
    }

    return items;
  }

  async getRaw(store: StoreName, key: string): Promise<unknown> {
    const fullKey = this.buildKey(store, key);
    const raw = this.storage.getItem(fullKey);
    if (raw === null) {
      return null;
    }
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      return null;
    }
  }

  async putRaw(
    store: StoreName,
    key: string,
    value: unknown,
    operation: StorageOperation,
  ): Promise<void> {
    const fullKey = this.buildKey(store, key);
    const serialized = JSON.stringify(value);
    try {
      this.storage.setItem(fullKey, serialized);
    } catch (error: unknown) {
      toQuotaErrorIfApplicable(error, { operation, key: fullKey });
    }
  }

  async deleteRaw(store: StoreName, key: string): Promise<void> {
    const fullKey = this.buildKey(store, key);
    this.storage.removeItem(fullKey);
  }
}

class IndexedDbStorageDriver implements StorageDriver {
  readonly kind = 'indexeddb' as const;
  private readonly db: IDBDatabase;

  private constructor(db: IDBDatabase) {
    this.db = db;
  }

  static open(idbFactory: IDBFactory, namespace: string): Promise<IndexedDbStorageDriver> {
    const dbName = `${namespace}:db`;
    return new Promise<IndexedDbStorageDriver>((resolve, reject) => {
      let request: IDBOpenDBRequest;
      try {
        request = idbFactory.open(dbName, IDB_DB_VERSION);
      } catch (error: unknown) {
        reject(error);
        return;
      }

      request.onupgradeneeded = () => {
        const db = request.result;
        for (const storeName of [STORE_DIAGRAMS, STORE_THEMES, STORE_META] as const) {
          if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName);
          }
        }
      };

      request.onsuccess = () => {
        resolve(new IndexedDbStorageDriver(request.result));
      };

      request.onerror = () => {
        reject(request.error ?? new Error(`Failed to open IndexedDB database "${dbName}".`));
      };

      request.onblocked = () => {
        reject(new Error(`IndexedDB database "${dbName}" open request was blocked.`));
      };
    });
  }

  getAllRaw(store: StoreName, operation: StorageOperation): Promise<RawStorageEntry[]> {
    return new Promise<RawStorageEntry[]>((resolve, reject) => {
      try {
        const tx = this.db.transaction(store, 'readonly');
        const objectStore = tx.objectStore(store);

        if (typeof objectStore.getAll === 'function') {
          const valuesReq = objectStore.getAll();
          const keysReq =
            typeof objectStore.getAllKeys === 'function' ? objectStore.getAllKeys() : null;

          valuesReq.onsuccess = () => {
            const values = Array.isArray(valuesReq.result) ? (valuesReq.result as unknown[]) : [];
            if (!keysReq) {
              resolve(values.map((value) => ({ value })));
              return;
            }
            const finalizeWithKeys = () => {
              const keys = Array.isArray(keysReq.result) ? keysReq.result : [];
              resolve(
                values.map((value, idx) => {
                  const k = keys[idx];
                  return typeof k === 'string' ? { key: k, value } : { value };
                }),
              );
            };
            if (keysReq.readyState === 'done') {
              finalizeWithKeys();
            } else {
              keysReq.onsuccess = finalizeWithKeys;
              keysReq.onerror = () => resolve(values.map((value) => ({ value })));
            }
          };
          valuesReq.onerror = () => {
            reject(valuesReq.error ?? new Error(`IndexedDB getAll failed on "${store}".`));
          };
          return;
        }

        const results: RawStorageEntry[] = [];
        const cursorReq = objectStore.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor) {
            const cursorKey = typeof cursor.key === 'string' ? cursor.key : undefined;
            results.push(
              cursorKey !== undefined
                ? { key: cursorKey, value: cursor.value as unknown }
                : { value: cursor.value as unknown },
            );
            cursor.continue();
          } else {
            resolve(results);
          }
        };
        cursorReq.onerror = () => {
          reject(cursorReq.error ?? new Error(`IndexedDB cursor failed on "${store}".`));
        };
      } catch (error: unknown) {
        try {
          toQuotaErrorIfApplicable(error, { operation, key: store });
        } catch (mapped: unknown) {
          reject(mapped);
        }
      }
    });
  }

  getRaw(store: StoreName, key: string, operation: StorageOperation): Promise<unknown> {
    const fullKey = `${store}:${key}`;
    return new Promise<unknown>((resolve, reject) => {
      try {
        const tx = this.db.transaction(store, 'readonly');
        const objectStore = tx.objectStore(store);
        const request = objectStore.get(key);

        request.onsuccess = () => {
          resolve(request.result === undefined ? null : (request.result as unknown));
        };
        request.onerror = () => {
          reject(request.error ?? new Error(`IndexedDB get failed for "${fullKey}".`));
        };
      } catch (error: unknown) {
        try {
          toQuotaErrorIfApplicable(error, { operation, key: fullKey });
        } catch (mapped: unknown) {
          reject(mapped);
        }
      }
    });
  }

  putRaw(
    store: StoreName,
    key: string,
    value: unknown,
    operation: StorageOperation,
  ): Promise<void> {
    const fullKey = `${store}:${key}`;
    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const fail = (rawError: unknown) => {
        if (settled) {
          return;
        }
        settled = true;
        try {
          toQuotaErrorIfApplicable(rawError, { operation, key: fullKey });
        } catch (mapped: unknown) {
          reject(mapped);
        }
      };

      try {
        const tx = this.db.transaction(store, 'readwrite');
        const objectStore = tx.objectStore(store);
        const request = objectStore.put(value, key);

        tx.oncomplete = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };
        tx.onerror = () => {
          fail(tx.error ?? request.error ?? new Error(`IndexedDB write error for "${fullKey}".`));
        };
        tx.onabort = () => {
          fail(tx.error ?? request.error ?? new Error(`IndexedDB write aborted for "${fullKey}".`));
        };
        request.onerror = () => {
          fail(request.error ?? tx.error ?? new Error(`IndexedDB put error for "${fullKey}".`));
        };
      } catch (error: unknown) {
        fail(error);
      }
    });
  }

  deleteRaw(store: StoreName, key: string, operation: StorageOperation): Promise<void> {
    const fullKey = `${store}:${key}`;
    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const fail = (rawError: unknown) => {
        if (settled) {
          return;
        }
        settled = true;
        try {
          toQuotaErrorIfApplicable(rawError, { operation, key: fullKey });
        } catch (mapped: unknown) {
          reject(mapped);
        }
      };

      try {
        const tx = this.db.transaction(store, 'readwrite');
        const objectStore = tx.objectStore(store);
        const request = objectStore.delete(key);

        tx.oncomplete = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };
        tx.onerror = () => {
          fail(tx.error ?? request.error ?? new Error(`IndexedDB delete error for "${fullKey}".`));
        };
        tx.onabort = () => {
          fail(
            tx.error ?? request.error ?? new Error(`IndexedDB delete aborted for "${fullKey}".`),
          );
        };
        request.onerror = () => {
          fail(request.error ?? tx.error ?? new Error(`IndexedDB delete failed for "${fullKey}".`));
        };
      } catch (error: unknown) {
        fail(error);
      }
    });
  }
}

function resolveBrowserLocalStorage(explicit?: Storage): Storage | undefined {
  if (explicit) {
    return explicit;
  }
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function resolveBrowserIndexedDb(
  explicit: IDBFactory | undefined,
  preferCustomLocalStorage: boolean,
): IDBFactory | undefined {
  if (explicit) {
    return explicit;
  }
  if (preferCustomLocalStorage) {
    return undefined;
  }
  try {
    if (typeof globalThis !== 'undefined' && 'indexedDB' in globalThis && globalThis.indexedDB) {
      return globalThis.indexedDB;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function toDiagramSummary(doc: DiagramDocument): DiagramSummary {
  return {
    id: doc.id,
    title: doc.title,
    diagramType: doc.diagramType,
    workspaceMode: doc.workspaceMode,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/**
 * Browser-only Local-First persistence adapter (`M1.1`).
 * Supports `IndexedDB` with automatic or explicit fallback to `localStorage`,
 * Zod schema validation on every read/write (`R-04`), and typed quota detection.
 */
export class LocalStorageAdapter implements StorageAdapter {
  private readonly backendMode: StorageBackendMode;
  private readonly explicitStorage?: Storage;
  private readonly explicitIndexedDb?: IDBFactory;
  private readonly namespace: string;

  private driver: StorageDriver | null = null;
  private initPromise: Promise<StorageDriver> | null = null;

  constructor(options: LocalStorageAdapterOptions = {}) {
    this.backendMode = options.backend ?? 'auto';
    this.explicitStorage = options.storage;
    this.explicitIndexedDb = options.indexedDBFactory;
    const trimmedNs = options.namespace?.trim();
    this.namespace = trimmedNs && trimmedNs.length > 0 ? trimmedNs : DEFAULT_STORAGE_NAMESPACE;
  }

  /**
   * Returns the active driver kind once initialized (`'indexeddb'` or `'localstorage'`), or `null` prior to `init()`.
   */
  getActiveBackend(): 'indexeddb' | 'localstorage' | null {
    return this.driver?.kind ?? null;
  }

  async init(): Promise<void> {
    await this.ensureDriver();
  }

  private ensureDriver(): Promise<StorageDriver> {
    if (this.driver) {
      return Promise.resolve(this.driver);
    }
    if (!this.initPromise) {
      this.initPromise = this.initializeDriver().catch((error: unknown) => {
        this.initPromise = null;
        throw error;
      });
    }
    return this.initPromise;
  }

  private async initializeDriver(): Promise<StorageDriver> {
    if (this.backendMode === 'localstorage') {
      const storage = resolveBrowserLocalStorage(this.explicitStorage);
      if (!storage) {
        throw new StorageUnavailableError('localStorage backend was requested, but localStorage is unavailable.');
      }
      this.driver = new WebLocalStorageDriver(storage, this.namespace);
      return this.driver;
    }

    if (this.backendMode === 'indexeddb') {
      const idb = resolveBrowserIndexedDb(this.explicitIndexedDb, false);
      if (!idb) {
        throw new StorageUnavailableError('IndexedDB backend was requested, but indexedDB is unavailable.');
      }
      try {
        this.driver = await IndexedDbStorageDriver.open(idb, this.namespace);
        return this.driver;
      } catch (error: unknown) {
        if (isQuotaExceededError(error)) {
          toQuotaErrorIfApplicable(error, { operation: 'init', key: `${this.namespace}:db` });
        }
        throw new StorageUnavailableError('Failed to open IndexedDB database.', error);
      }
    }

    // 'auto' mode: prefer IndexedDB when available (unless only an explicit Storage mock was injected),
    // and fall back cleanly to localStorage when IndexedDB is absent or blocked.
    const preferCustomLocalStorage =
      this.explicitStorage !== undefined && this.explicitIndexedDb === undefined;
    const idb = resolveBrowserIndexedDb(this.explicitIndexedDb, preferCustomLocalStorage);

    if (idb) {
      try {
        this.driver = await IndexedDbStorageDriver.open(idb, this.namespace);
        return this.driver;
      } catch (error: unknown) {
        if (isQuotaExceededError(error)) {
          toQuotaErrorIfApplicable(error, { operation: 'init', key: `${this.namespace}:db` });
        }
        // Fall through to localStorage fallback
      }
    }

    const storage = resolveBrowserLocalStorage(this.explicitStorage);
    if (storage) {
      this.driver = new WebLocalStorageDriver(storage, this.namespace);
      return this.driver;
    }

    throw new StorageUnavailableError(
      'Neither IndexedDB nor localStorage is available in the current environment.',
    );
  }

  async listDiagrams(): Promise<DiagramSummary[]> {
    const driver = await this.ensureDriver();
    const rawItems = await driver.getAllRaw(STORE_DIAGRAMS, 'listDiagrams');
    const summaries: DiagramSummary[] = [];

    for (const entry of rawItems) {
      const parsed = DiagramDocumentSchema.safeParse(entry.value);
      if (parsed.success && (entry.key === undefined || parsed.data.id === entry.key)) {
        summaries.push(toDiagramSummary(parsed.data));
      }
    }

    summaries.sort((a, b) => {
      const diff = Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
      if (diff !== 0 && !Number.isNaN(diff)) {
        return diff;
      }
      return b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id);
    });

    return summaries;
  }

  async getDiagram(id: string): Promise<DiagramDocument | null> {
    const trimmedId = id.trim();
    if (trimmedId.length === 0) {
      return null;
    }

    const driver = await this.ensureDriver();
    const raw = await driver.getRaw(STORE_DIAGRAMS, trimmedId, 'getDiagram');
    if (raw === null || raw === undefined) {
      return null;
    }

    const parsed = DiagramDocumentSchema.safeParse(raw);
    if (!parsed.success || parsed.data.id !== trimmedId) {
      return null;
    }

    return parsed.data;
  }

  async saveDiagram(document: DiagramDocument): Promise<void> {
    const parsed = DiagramDocumentSchema.safeParse(document);
    if (!parsed.success) {
      throw new StorageValidationError({
        operation: 'saveDiagram',
        key: typeof document?.id === 'string' ? document.id : undefined,
        issues: parsed.error.issues,
        cause: parsed.error,
      });
    }

    const driver = await this.ensureDriver();
    await driver.putRaw(STORE_DIAGRAMS, parsed.data.id, parsed.data, 'saveDiagram');
  }

  async deleteDiagram(id: string): Promise<void> {
    const trimmedId = id.trim();
    if (trimmedId.length === 0) {
      return;
    }

    const driver = await this.ensureDriver();
    await driver.deleteRaw(STORE_DIAGRAMS, trimmedId, 'deleteDiagram');

    const lastActive = await this.getLastActiveDiagramId();
    if (lastActive === trimmedId) {
      await driver.deleteRaw(STORE_META, META_LAST_ACTIVE_DIAGRAM_KEY, 'deleteDiagram');
    }
  }

  async listCustomThemes(): Promise<ThemeDefinition[]> {
    const driver = await this.ensureDriver();
    const rawItems = await driver.getAllRaw(STORE_THEMES, 'listCustomThemes');
    const themes: ThemeDefinition[] = [];

    for (const entry of rawItems) {
      const parsed = ThemeDefinitionSchema.safeParse(entry.value);
      if (parsed.success && (entry.key === undefined || parsed.data.id === entry.key)) {
        themes.push(parsed.data);
      }
    }

    themes.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    return themes;
  }

  async getCustomTheme(id: string): Promise<ThemeDefinition | null> {
    const trimmedId = id.trim();
    if (trimmedId.length === 0) {
      return null;
    }

    const driver = await this.ensureDriver();
    const raw = await driver.getRaw(STORE_THEMES, trimmedId, 'getCustomTheme');
    if (raw === null || raw === undefined) {
      return null;
    }

    const parsed = ThemeDefinitionSchema.safeParse(raw);
    if (!parsed.success || parsed.data.id !== trimmedId) {
      return null;
    }

    return parsed.data;
  }

  async saveCustomTheme(theme: ThemeDefinition): Promise<void> {
    const parsed = ThemeDefinitionSchema.safeParse(theme);
    if (!parsed.success) {
      throw new StorageValidationError({
        operation: 'saveCustomTheme',
        key: typeof theme?.id === 'string' ? theme.id : undefined,
        issues: parsed.error.issues,
        cause: parsed.error,
      });
    }

    const driver = await this.ensureDriver();
    await driver.putRaw(STORE_THEMES, parsed.data.id, parsed.data, 'saveCustomTheme');
  }

  async deleteCustomTheme(id: string): Promise<void> {
    const trimmedId = id.trim();
    if (trimmedId.length === 0) {
      return;
    }

    const driver = await this.ensureDriver();
    await driver.deleteRaw(STORE_THEMES, trimmedId, 'deleteCustomTheme');
  }

  async getLastActiveDiagramId(): Promise<string | null> {
    const driver = await this.ensureDriver();
    const raw = await driver.getRaw(
      STORE_META,
      META_LAST_ACTIVE_DIAGRAM_KEY,
      'getLastActiveDiagramId',
    );
    if (typeof raw !== 'string') {
      return null;
    }
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  async setLastActiveDiagramId(id: string | null): Promise<void> {
    const driver = await this.ensureDriver();
    if (id === null || id.trim().length === 0) {
      await driver.deleteRaw(STORE_META, META_LAST_ACTIVE_DIAGRAM_KEY, 'setLastActiveDiagramId');
      return;
    }

    await driver.putRaw(
      STORE_META,
      META_LAST_ACTIVE_DIAGRAM_KEY,
      id.trim(),
      'setLastActiveDiagramId',
    );
  }
}
