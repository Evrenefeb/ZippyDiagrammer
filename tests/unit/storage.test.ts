// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DiagramDocument, ThemeDefinition } from '@/core/schema';
import {
  BrowserFileTransferService,
  LocalStorageAdapter,
  MAX_FILENAME_BASE_LENGTH,
  MIME_TYPE_JSON,
  MIME_TYPE_MARKDOWN,
  MIME_TYPE_SVG,
  StorageQuotaExceededError,
  StorageUnavailableError,
  StorageValidationError,
  isQuotaExceededError,
  sanitizeFilename,
} from '@/core/storage';

function createValidDiagram(overrides: Partial<DiagramDocument> = {}): DiagramDocument {
  return {
    schemaVersion: '1.0.0',
    id: 'diag-1',
    title: 'Checkout Flow',
    workspaceMode: 'structured',
    diagramType: 'flowchart',
    mermaidSource: 'flowchart TD\n  A[Cart] --> B[Payment]',
    themeId: 'clean-modern',
    animation: {
      autoRun: true,
      globalSpeed: 1,
      rules: [
        {
          id: 'rule-1',
          targetId: 'node:A',
          effect: 'pulse',
          durationMs: 1500,
          delayMs: 0,
          iterationCount: 'infinite',
          enabled: true,
        },
      ],
    },
    simulationSteps: [
      {
        id: 'step-1',
        order: 0,
        targetId: 'node:A',
        effect: 'highlight',
        durationMs: 1200,
        caption: 'Customer reviews cart',
      },
    ],
    createdAt: '2026-03-01T10:00:00Z',
    updatedAt: '2026-03-01T12:00:00Z',
    ...overrides,
  };
}

function createValidTheme(overrides: Partial<ThemeDefinition> = {}): ThemeDefinition {
  return {
    schemaVersion: '1.0.0',
    id: 'ocean-breeze',
    name: 'Ocean Breeze',
    description: 'Calm cyan palette',
    author: 'Zippy User',
    isBuiltIn: false,
    tokens: {
      canvasBackground: '#0f172a',
      nodeBackground: '#1e293b',
      nodeBorderColor: '#38bdf8',
      nodeTextColor: '#f8fafc',
      edgeColor: '#7dd3fc',
      edgeLabelBackground: '#0f172a',
      edgeLabelColor: '#e2e8f0',
      accentColor: '#0ea5e9',
      highlightColor: '#22d3ee',
      errorColor: '#ef4444',
      fontFamily: 'Inter, sans-serif',
      fontSize: 14,
      borderRadius: 10,
      borderWidth: 1.5,
      lineStyle: 'solid',
    },
    customCSS: '.node rect { transition: opacity 150ms ease; }',
    ...overrides,
  };
}

interface MockIdbOptions {
  readonly failOpen?: boolean;
  readonly failPutWithQuota?: boolean;
  readonly disableGetAll?: boolean;
}

interface MockIdbController {
  readonly factory: IDBFactory;
  readonly stores: Map<string, Map<string, unknown>>;
}

function createMockIndexedDB(options: MockIdbOptions = {}): MockIdbController {
  const stores = new Map<string, Map<string, unknown>>();

  const factory = {
    open(): IDBOpenDBRequest {
      const openReq: Record<string, unknown> = {
        result: null,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      };

      queueMicrotask(() => {
        if (options.failOpen) {
          openReq.error = new DOMException('IndexedDB disabled', 'InvalidStateError');
          if (typeof openReq.onerror === 'function') {
            (openReq.onerror as () => void)();
          }
          return;
        }

        const db = {
          objectStoreNames: {
            contains: (storeName: string) => stores.has(storeName),
          },
          createObjectStore: (storeName: string) => {
            if (!stores.has(storeName)) {
              stores.set(storeName, new Map<string, unknown>());
            }
            return {};
          },
          transaction: (storeName: string) => {
            let storeMap = stores.get(storeName);
            if (!storeMap) {
              storeMap = new Map<string, unknown>();
              stores.set(storeName, storeMap);
            }
            const mapRef = storeMap;

            const tx: Record<string, unknown> = {
              error: null,
              oncomplete: null,
              onerror: null,
              onabort: null,
              objectStore: () => {
                const objStore: Record<string, unknown> = {
                  get(key: string) {
                    const req: Record<string, unknown> = {
                      result: undefined,
                      error: null,
                      onsuccess: null,
                      onerror: null,
                    };
                    queueMicrotask(() => {
                      req.result = mapRef.get(key);
                      if (typeof req.onsuccess === 'function') {
                        (req.onsuccess as () => void)();
                      }
                    });
                    return req;
                  },
                  put(value: unknown, key: string) {
                    const req: Record<string, unknown> = {
                      result: undefined,
                      error: null,
                      onsuccess: null,
                      onerror: null,
                    };
                    queueMicrotask(() => {
                      if (options.failPutWithQuota) {
                        const quotaErr = new DOMException(
                          'IDB quota exceeded',
                          'QuotaExceededError',
                        );
                        req.error = quotaErr;
                        tx.error = quotaErr;
                        if (typeof req.onerror === 'function') {
                          (req.onerror as () => void)();
                        }
                        if (typeof tx.onabort === 'function') {
                          (tx.onabort as () => void)();
                        }
                        return;
                      }

                      mapRef.set(key, structuredClone(value));
                      req.result = key;
                      if (typeof req.onsuccess === 'function') {
                        (req.onsuccess as () => void)();
                      }
                      if (typeof tx.oncomplete === 'function') {
                        (tx.oncomplete as () => void)();
                      }
                    });
                    return req;
                  },
                  delete(key: string) {
                    const req: Record<string, unknown> = {
                      result: undefined,
                      error: null,
                      onsuccess: null,
                      onerror: null,
                    };
                    queueMicrotask(() => {
                      mapRef.delete(key);
                      if (typeof req.onsuccess === 'function') {
                        (req.onsuccess as () => void)();
                      }
                      if (typeof tx.oncomplete === 'function') {
                        (tx.oncomplete as () => void)();
                      }
                    });
                    return req;
                  },
                  openCursor() {
                    const entries = Array.from(mapRef.values());
                    let idx = 0;
                    const req: Record<string, unknown> = {
                      result: null,
                      error: null,
                      onsuccess: null,
                      onerror: null,
                    };

                    const step = () => {
                      queueMicrotask(() => {
                        if (idx < entries.length) {
                          const currentVal = structuredClone(entries[idx]);
                          req.result = {
                            value: currentVal,
                            continue: () => {
                              idx += 1;
                              step();
                            },
                          };
                        } else {
                          req.result = null;
                        }
                        if (typeof req.onsuccess === 'function') {
                          (req.onsuccess as () => void)();
                        }
                      });
                    };

                    step();
                    return req;
                  },
                };

                if (!options.disableGetAll) {
                  objStore.getAll = () => {
                    const req: Record<string, unknown> = {
                      result: [],
                      error: null,
                      onsuccess: null,
                      onerror: null,
                    };
                    queueMicrotask(() => {
                      req.result = Array.from(mapRef.values()).map((v) => structuredClone(v));
                      if (typeof req.onsuccess === 'function') {
                        (req.onsuccess as () => void)();
                      }
                    });
                    return req;
                  };
                }

                return objStore;
              },
            };

            return tx;
          },
        };

        openReq.result = db;
        if (typeof openReq.onupgradeneeded === 'function') {
          (openReq.onupgradeneeded as () => void)();
        }
        if (typeof openReq.onsuccess === 'function') {
          (openReq.onsuccess as () => void)();
        }
      });

      return openReq as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;

  return { factory, stores };
}

describe('LocalStorageAdapter (localStorage driver & jsdom auto fallback)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('defaults smoothly to localStorage in jsdom when indexedDB is absent', async () => {
    const adapter = new LocalStorageAdapter({ namespace: 'zd-test' });
    await adapter.init();
    expect(adapter.getActiveBackend()).toBe('localstorage');
  });

  it('performs full Diagram CRUD and sorts listDiagrams() by updatedAt descending', async () => {
    const adapter = new LocalStorageAdapter({ namespace: 'zd-test' });

    const older = createValidDiagram({
      id: 'diag-old',
      title: 'Older Diagram',
      updatedAt: '2026-03-01T08:00:00Z',
    });
    const newestOffset = createValidDiagram({
      id: 'diag-newest',
      title: 'Newest Diagram (+03:00)',
      // 14:30+03:00 === 11:30Z, which is newer than 11:00Z!
      updatedAt: '2026-03-01T14:30:00+03:00',
    });
    const middle = createValidDiagram({
      id: 'diag-mid',
      title: 'Middle Diagram',
      updatedAt: '2026-03-01T11:00:00Z',
    });

    await adapter.saveDiagram(older);
    await adapter.saveDiagram(middle);
    await adapter.saveDiagram(newestOffset);

    const summaries = await adapter.listDiagrams();
    expect(summaries.map((s) => s.id)).toEqual(['diag-newest', 'diag-mid', 'diag-old']);
    expect(summaries[0]).toEqual({
      id: 'diag-newest',
      title: 'Newest Diagram (+03:00)',
      diagramType: 'flowchart',
      workspaceMode: 'structured',
      createdAt: newestOffset.createdAt,
      updatedAt: newestOffset.updatedAt,
    });

    const loaded = await adapter.getDiagram('diag-mid');
    expect(loaded).toEqual(middle);
    expect(await adapter.getDiagram('non-existent')).toBeNull();
    expect(await adapter.getDiagram('   ')).toBeNull();

    // Update older diagram so it becomes the most recent
    const updatedOlder = { ...older, title: 'Promoted Diagram', updatedAt: '2026-03-02T09:00:00Z' };
    await adapter.saveDiagram(updatedOlder);

    const afterUpdate = await adapter.listDiagrams();
    expect(afterUpdate.map((s) => s.id)).toEqual(['diag-old', 'diag-newest', 'diag-mid']);
    expect((await adapter.getDiagram('diag-old'))?.title).toBe('Promoted Diagram');

    await adapter.deleteDiagram('diag-mid');
    expect(await adapter.getDiagram('diag-mid')).toBeNull();
    expect((await adapter.listDiagrams()).map((s) => s.id)).toEqual(['diag-old', 'diag-newest']);
  });

  it('performs full Custom Theme CRUD', async () => {
    const adapter = new LocalStorageAdapter({ namespace: 'zd-theme-test' });
    const themeB = createValidTheme({ id: 'zen-garden', name: 'Zen Garden' });
    const themeA = createValidTheme({ id: 'amber-glow', name: 'Amber Glow' });

    await adapter.saveCustomTheme(themeB);
    await adapter.saveCustomTheme(themeA);

    const listed = await adapter.listCustomThemes();
    expect(listed.map((t) => t.id)).toEqual(['amber-glow', 'zen-garden']);

    expect(await adapter.getCustomTheme('amber-glow')).toEqual(themeA);
    expect(await adapter.getCustomTheme('unknown')).toBeNull();

    await adapter.deleteCustomTheme('amber-glow');
    expect(await adapter.getCustomTheme('amber-glow')).toBeNull();
    expect((await adapter.listCustomThemes()).map((t) => t.id)).toEqual(['zen-garden']);
  });

  it('tracks getLastActiveDiagramId / setLastActiveDiagramId and clears it when active diagram is deleted', async () => {
    const adapter = new LocalStorageAdapter({ namespace: 'zd-active-test' });
    const d1 = createValidDiagram({ id: 'd-1' });
    const d2 = createValidDiagram({ id: 'd-2' });
    await adapter.saveDiagram(d1);
    await adapter.saveDiagram(d2);

    expect(await adapter.getLastActiveDiagramId()).toBeNull();

    await adapter.setLastActiveDiagramId('  d-1  ');
    expect(await adapter.getLastActiveDiagramId()).toBe('d-1');

    // Deleting a non-active diagram preserves lastActiveDiagramId
    await adapter.deleteDiagram('d-2');
    expect(await adapter.getLastActiveDiagramId()).toBe('d-1');

    // Deleting the active diagram clears lastActiveDiagramId
    await adapter.deleteDiagram('d-1');
    expect(await adapter.getLastActiveDiagramId()).toBeNull();

    await adapter.setLastActiveDiagramId('d-2');
    await adapter.setLastActiveDiagramId(null);
    expect(await adapter.getLastActiveDiagramId()).toBeNull();
  });

  it('rejects invalid payloads on write with StorageValidationError and skips corrupted entries on read (R-04)', async () => {
    const adapter = new LocalStorageAdapter({
      backend: 'localstorage',
      storage: window.localStorage,
      namespace: 'zd-val',
    });

    const invalidDiagram = {
      ...createValidDiagram(),
      diagramType: 'unsupported-type',
    } as unknown as DiagramDocument;

    await expect(adapter.saveDiagram(invalidDiagram)).rejects.toThrow(StorageValidationError);

    const unsafeTheme = createValidTheme({
      customCSS: '</style><script>alert(1)</script>',
    });
    await expect(adapter.saveCustomTheme(unsafeTheme)).rejects.toThrow(StorageValidationError);

    // Save one valid diagram and one valid theme
    const validDiagram = createValidDiagram({ id: 'good-diag' });
    const validTheme = createValidTheme({ id: 'good-theme' });
    await adapter.saveDiagram(validDiagram);
    await adapter.saveCustomTheme(validTheme);

    // Inject corrupted JSON & schema-violating entries directly into localStorage
    window.localStorage.setItem('zd-val:diagrams:bad-json', '{not-valid-json');
    window.localStorage.setItem(
      'zd-val:diagrams:bad-schema',
      JSON.stringify({ id: 'bad-schema', diagramType: 'pie' }),
    );
    window.localStorage.setItem(
      'zd-val:diagrams:mismatched-key',
      JSON.stringify(createValidDiagram({ id: 'other-id' })),
    );
    window.localStorage.setItem('zd-val:themes:bad-json', '<<<corrupt>>>');
    window.localStorage.setItem(
      'zd-val:themes:xss-theme',
      JSON.stringify({
        ...createValidTheme({ id: 'xss-theme' }),
        customCSS: '@import url("https://evil.example/x.css");',
      }),
    );

    const diagrams = await adapter.listDiagrams();
    expect(diagrams.map((d) => d.id)).toEqual(['good-diag']);
    expect(await adapter.getDiagram('bad-json')).toBeNull();
    expect(await adapter.getDiagram('bad-schema')).toBeNull();
    expect(await adapter.getDiagram('mismatched-key')).toBeNull();

    const themes = await adapter.listCustomThemes();
    expect(themes.map((t) => t.id)).toEqual(['good-theme']);
    expect(await adapter.getCustomTheme('bad-json')).toBeNull();
    expect(await adapter.getCustomTheme('xss-theme')).toBeNull();
  });

  it('converts browser QuotaExceededError variants into StorageQuotaExceededError with metadata', async () => {
    const quotaVariants: unknown[] = [
      new DOMException('Storage full', 'QuotaExceededError'),
      Object.assign(new Error('Firefox storage quota'), {
        name: 'NS_ERROR_DOM_QUOTA_REACHED',
        code: 1014,
      }),
      { name: 'UnknownQuota', code: 22 },
    ];

    for (const rawQuotaError of quotaVariants) {
      expect(isQuotaExceededError(rawQuotaError)).toBe(true);

      const mockStorage: Storage = {
        length: 0,
        clear: vi.fn(),
        getItem: vi.fn(() => null),
        key: vi.fn(() => null),
        removeItem: vi.fn(),
        setItem: vi.fn(() => {
          throw rawQuotaError;
        }),
      };

      const adapter = new LocalStorageAdapter({
        backend: 'localstorage',
        storage: mockStorage,
        namespace: 'zd-quota',
      });

      await expect(adapter.saveDiagram(createValidDiagram({ id: 'big-doc' }))).rejects.toSatisfy(
        (err: unknown) => {
          expect(err).toBeInstanceOf(StorageQuotaExceededError);
          const quotaErr = err as StorageQuotaExceededError;
          expect(quotaErr.operation).toBe('saveDiagram');
          expect(quotaErr.key).toBe('zd-quota:diagrams:big-doc');
          expect(quotaErr.cause).toBe(rawQuotaError);
          return true;
        },
      );
    }
  });
});

describe('LocalStorageAdapter (IndexedDB driver & fallback modes)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('persists diagrams, themes, and active diagram metadata via IndexedDB', async () => {
    const mockIdb = createMockIndexedDB();
    const adapter = new LocalStorageAdapter({
      backend: 'indexeddb',
      indexedDBFactory: mockIdb.factory,
      namespace: 'zd-idb',
    });

    await adapter.init();
    expect(adapter.getActiveBackend()).toBe('indexeddb');

    const d1 = createValidDiagram({ id: 'idb-1', updatedAt: '2026-03-01T10:00:00Z' });
    const d2 = createValidDiagram({ id: 'idb-2', updatedAt: '2026-03-01T15:00:00Z' });
    const theme = createValidTheme({ id: 'idb-theme' });

    await adapter.saveDiagram(d1);
    await adapter.saveDiagram(d2);
    await adapter.saveCustomTheme(theme);
    await adapter.setLastActiveDiagramId('idb-2');

    // Inject a corrupted entry directly into the mock IDB map to test R-04 filtering
    mockIdb.stores.get('diagrams')?.set('corrupt', { broken: true });

    expect((await adapter.listDiagrams()).map((d) => d.id)).toEqual(['idb-2', 'idb-1']);
    expect(await adapter.getDiagram('idb-1')).toEqual(d1);
    expect(await adapter.getDiagram('corrupt')).toBeNull();
    expect(await adapter.getCustomTheme('idb-theme')).toEqual(theme);
    expect(await adapter.getLastActiveDiagramId()).toBe('idb-2');

    await adapter.deleteDiagram('idb-2');
    expect(await adapter.getDiagram('idb-2')).toBeNull();
    expect(await adapter.getLastActiveDiagramId()).toBeNull();
  });

  it('supports IndexedDB cursor listing when objectStore.getAll is unavailable', async () => {
    const mockIdb = createMockIndexedDB({ disableGetAll: true });
    const adapter = new LocalStorageAdapter({
      backend: 'indexeddb',
      indexedDBFactory: mockIdb.factory,
      namespace: 'zd-cursor',
    });

    await adapter.saveDiagram(createValidDiagram({ id: 'cursor-1' }));
    const list = await adapter.listDiagrams();
    expect(list.map((d) => d.id)).toEqual(['cursor-1']);
  });

  it('maps IndexedDB write quota aborts to StorageQuotaExceededError', async () => {
    const mockIdb = createMockIndexedDB({ failPutWithQuota: true });
    const adapter = new LocalStorageAdapter({
      backend: 'indexeddb',
      indexedDBFactory: mockIdb.factory,
      namespace: 'zd-idb-quota',
    });

    await expect(adapter.saveDiagram(createValidDiagram({ id: 'huge' }))).rejects.toSatisfy(
      (err: unknown) => {
        expect(err).toBeInstanceOf(StorageQuotaExceededError);
        const quotaErr = err as StorageQuotaExceededError;
        expect(quotaErr.operation).toBe('saveDiagram');
        expect(quotaErr.key).toBe('diagrams:huge');
        return true;
      },
    );
  });

  it('falls back to localStorage in auto mode when IndexedDB open fails, and throws when indexeddb mode is forced', async () => {
    const failingIdb = createMockIndexedDB({ failOpen: true });

    const autoAdapter = new LocalStorageAdapter({
      backend: 'auto',
      indexedDBFactory: failingIdb.factory,
      storage: window.localStorage,
      namespace: 'zd-fallback',
    });
    await autoAdapter.init();
    expect(autoAdapter.getActiveBackend()).toBe('localstorage');

    await autoAdapter.saveDiagram(createValidDiagram({ id: 'saved-in-fallback' }));
    expect((await autoAdapter.getDiagram('saved-in-fallback'))?.id).toBe('saved-in-fallback');

    const strictIdbAdapter = new LocalStorageAdapter({
      backend: 'indexeddb',
      indexedDBFactory: failingIdb.factory,
      namespace: 'zd-strict-idb',
    });
    await expect(strictIdbAdapter.init()).rejects.toThrow(StorageUnavailableError);
  });
});

describe('sanitizeFilename', () => {
  it('transliterates Turkish characters accurately', () => {
    expect(sanitizeFilename('ğĞüÜşŞıİöÖçÇ', '.json')).toBe('gGuUsSiIoOcC.json');
    expect(sanitizeFilename('Müşteri Çağrı & Ödeme Akışı (v2)', '.md')).toBe(
      'Musteri-Cagri-Odeme-Akisi-v2.md',
    );
    expect(sanitizeFilename('I\u0307stanbul Şubesi', '.svg')).toBe('Istanbul-Subesi.svg');
  });

  it('strips path traversal, null bytes, control characters, and illegal filesystem symbols', () => {
    expect(sanitizeFilename('../../etc/passwd', '.json')).toBe('etc-passwd.json');
    expect(sanitizeFilename('..\\..\\Windows\\System32\\cmd', '.md')).toBe(
      'Windows-System32-cmd.md',
    );
    expect(sanitizeFilename('bad<>:"/\\|?*\u0000\u0007name', '.svg')).toBe('bad-name.svg');
    expect(sanitizeFilename('../../../<>:"|?*', '.json')).toBe('diagram.json');
    expect(sanitizeFilename('   ...---...   ', '.md')).toBe('diagram.md');
  });

  it('neutralizes Windows reserved device names across cases and sub-extensions', () => {
    const reserved = ['CON', 'prn', 'Aux', 'nul', 'COM1', 'com9', 'LPT1', 'lpt9', 'aux.backup'];
    for (const name of reserved) {
      const sanitized = sanitizeFilename(name, '.json');
      expect(sanitized.startsWith('diagram-')).toBe(true);
      expect(sanitized.endsWith('.json')).toBe(true);
    }
  });

  it('avoids duplicating compound .theme.json and single extensions while enforcing length cap', () => {
    expect(sanitizeFilename('Dark Neon.theme.json', '.theme.json')).toBe('Dark-Neon.theme.json');
    expect(sanitizeFilename('Dark Neon.THEME', 'theme.json')).toBe('Dark-Neon.theme.json');
    expect(sanitizeFilename('Dark Neon.json', '.theme.json')).toBe('Dark-Neon.theme.json');
    expect(sanitizeFilename('architecture.JSON', '.json')).toBe('architecture.json');

    const veryLong = 'A'.repeat(140);
    const capped = sanitizeFilename(veryLong, '.theme.json');
    expect(capped).toBe(`${'A'.repeat(MAX_FILENAME_BASE_LENGTH)}.theme.json`);
  });
});

describe('BrowserFileTransferService', () => {
  it('downloads files with sanitized download attribute, proper MIME blob, and URL cleanup', async () => {
    let capturedBlob: Blob | null = null;
    const createObjectURL = vi.fn((obj: Blob | MediaSource) => {
      capturedBlob = obj as Blob;
      return 'blob:zippy-test-1';
    });
    const revokeObjectURL = vi.fn();
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const appendSpy = vi.spyOn(document.body, 'appendChild');

    const service = new BrowserFileTransferService({
      documentRef: document,
      urlApi: { createObjectURL, revokeObjectURL },
    });

    const doc = createValidDiagram({ title: 'Ödeme Akışı: ../../v1?' });
    const filename = service.downloadDiagramJson(doc);

    expect(filename).toBe('Odeme-Akisi-v1.json');
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:zippy-test-1');

    const appendedAnchor = appendSpy.mock.calls[0]?.[0] as HTMLAnchorElement;
    expect(appendedAnchor.download).toBe('Odeme-Akisi-v1.json');
    expect(appendedAnchor.isConnected).toBe(false);
    expect(capturedBlob).not.toBeNull();
    expect(capturedBlob?.type).toBe(MIME_TYPE_JSON);

    // Also verify theme, markdown, and SVG download helpers
    const themeFilename = service.downloadThemeJson(
      createValidTheme({ name: 'Gece Mavisi.theme.json' }),
    );
    expect(themeFilename).toBe('Gece-Mavisi.theme.json');

    const mdFilename = service.downloadMarkdown('# Başlık\n```mermaid\nflowchart TD\n```', 'Notlar');
    expect(mdFilename).toBe('Notlar.md');
    expect((capturedBlob as Blob | null)?.type).toBe(MIME_TYPE_MARKDOWN);

    const svgFilename = service.downloadSvg('<svg></svg>', 'Çıktı');
    expect(svgFilename).toBe('Cikti.svg');
    expect((capturedBlob as Blob | null)?.type).toBe(MIME_TYPE_SVG);

    clickSpy.mockRestore();
    appendSpy.mockRestore();
  });

  it('reads text files via Blob.text() and via FileReader fallback, validating JSON & Theme schemas (R-04)', async () => {
    const service = new BrowserFileTransferService();

    const validDoc = createValidDiagram({ id: 'imported-1' });
    const docBlob = new Blob([JSON.stringify(validDoc)], { type: 'application/json' });
    expect(await service.readDiagramJsonFile(docBlob)).toEqual(validDoc);

    // AI import payload with optional step id/order omitted
    const aiPayloadRaw = {
      diagramType: 'sequence',
      mermaidSource: 'sequenceDiagram\n  Alice->>Bob: Merhaba',
      simulationSteps: [{ targetId: 'edge:Alice->Bob:0', effect: 'flow' }],
    };
    const aiFile = new File([JSON.stringify(aiPayloadRaw)], 'ai.json', {
      type: 'application/json',
    });
    const parsedAi = await service.readAIImportJsonFile(aiFile);
    expect(parsedAi.diagramType).toBe('sequence');
    expect(parsedAi.simulationSteps).toHaveLength(1);

    // Theme file via FileReader fallback (simulate environment without Blob.prototype.text)
    const validTheme = createValidTheme({ id: 'imported-theme' });
    const legacyBlob = new Blob([JSON.stringify(validTheme)], { type: 'application/json' });
    Object.defineProperty(legacyBlob, 'text', { value: undefined });
    expect(await service.readThemeJsonFile(legacyBlob)).toEqual(validTheme);

    // Markdown text read
    const mdBlob = new Blob(['```mermaid\nflowchart LR\n  A-->B\n```'], { type: 'text/markdown' });
    expect(await service.readMarkdownFile(mdBlob)).toContain('flowchart LR');

    // Malformed JSON and schema-invalid payloads must throw StorageValidationError
    const malformedBlob = new Blob(['{broken-json'], { type: 'application/json' });
    await expect(service.readDiagramJsonFile(malformedBlob)).rejects.toThrow(
      StorageValidationError,
    );

    const maliciousThemeBlob = new Blob(
      [
        JSON.stringify({
          ...validTheme,
          customCSS: 'body { background: url("javascript:alert(1)"); }',
        }),
      ],
      { type: 'application/json' },
    );
    await expect(service.readThemeJsonFile(maliciousThemeBlob)).rejects.toThrow(
      StorageValidationError,
    );
  });
});
