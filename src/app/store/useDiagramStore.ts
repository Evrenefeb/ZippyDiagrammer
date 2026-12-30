import { create, type StoreApi, type UseBoundStore } from 'zustand';
import {
  err,
  ok,
  type CanvasMutation,
  type DiagramAdapterRegistry,
  type DiagramStore,
  type DiagramSummary,
  type HistorySnapshot,
  type HistoryStack,
  type ParsedDiagram,
  type PlaybackMode,
  type Result,
  type SidebarTab,
  type StorageAdapter,
  type SyntaxErrorInfo,
  type UpdateSource,
} from '@/core/contracts';
import {
  cloneAnimationConfig,
  cloneSimulationSteps,
  createHistoryStack,
} from '@/core/history';
import {
  AIImportPayloadSchema,
  AnimationRuleSchema,
  DIAGRAM_SCHEMA_VERSION,
  DiagramDocumentSchema,
  SafeCustomCssSchema,
  SimulationStepSchema,
  THEME_SCHEMA_VERSION,
  ThemeDefinitionSchema,
  ThemeTokensSchema,
  type AIImportPayload,
  type AnimationConfig,
  type AnimationRule,
  type DiagramDocument,
  type DiagramType,
  type SimulationStep,
  type ThemeDefinition,
  type ThemeTokens,
  type WorkspaceMode,
} from '@/core/schema';

/**
 * Extended Zustand store contract including bidirectional sync safety tracking (`R-02`),
 * alias fields (`rawMermaid`, `activeTheme`), and explicit valid-state undo recovery (Rule 6).
 */
export interface ZippyDiagramStore extends DiagramStore {
  /** Synchronized alias for `mermaidSource`. */
  readonly rawMermaid: string;
  /** Synchronized alias for `activeThemeId`. */
  readonly activeTheme: string;
  /** Origin tag of the most recent content/state mutation (`R-02`). */
  readonly lastUpdateSource: UpdateSource;

  /**
   * Restores `history.current()` (the most recent valid snapshot) and clears `syntaxError` (Rule 6).
   */
  undoToLastValid(source?: UpdateSource): void;
}

/**
 * Optional dependencies wired into `createDiagramStore` or `configureDiagramStore`.
 */
export interface DiagramStoreDependencies {
  readonly storage?: StorageAdapter;
  readonly adapters?: DiagramAdapterRegistry;
  readonly maxHistory?: number;
}

export type BoundDiagramStore = UseBoundStore<StoreApi<ZippyDiagramStore>>;

const DEFAULT_THEME_ID = 'clean-modern' as const;

const DEFAULT_TEMPLATES: Readonly<Record<DiagramType, string>> = {
  flowchart: 'flowchart TD\n  A[Start] --> B[End]',
  sequence: 'sequenceDiagram\n  Alice->>Bob: Hello Bob!\n  Bob-->>Alice: Hi Alice!',
  class: 'classDiagram\n  class Animal {\n    +String name\n    +move()\n  }\n  class Dog {\n    +bark()\n  }\n  Dog --|> Animal',
  er: 'erDiagram\n  CUSTOMER {\n    int CustomerID PK\n    string name\n  }\n  PRODUCT {\n    int ProductID PK\n    string name\n  }\n  CUSTOMER }o--o{ PRODUCT : orders',
  folder: 'my-project/\n├── src/\n│   ├── components/\n│   └── index.ts\n└── README.md\n',
  state: 'stateDiagram-v2\n  [*] --> Idle\n  Idle --> Active : start\n  Active --> [*] : stop\n',
};

const DEFAULT_ANIMATION_CONFIG: AnimationConfig = {
  autoRun: false,
  globalSpeed: 1,
  rules: [],
};

const CLEAN_MODERN_FALLBACK_TOKENS: ThemeTokens = {
  canvasBackground: '#f8fafc',
  nodeBackground: '#ffffff',
  nodeBorderColor: '#334155',
  nodeTextColor: '#0f172a',
  edgeColor: '#475569',
  edgeLabelBackground: '#f1f5f9',
  edgeLabelColor: '#334155',
  accentColor: '#2563eb',
  highlightColor: '#3b82f6',
  errorColor: '#dc2626',
  fontFamily: 'Inter, system-ui, sans-serif',
  fontSize: 14,
  borderRadius: 8,
  borderWidth: 1.5,
  lineStyle: 'solid',
};

const BUILTIN_FALLBACK_TOKENS: Readonly<Record<string, ThemeTokens>> = {
  'clean-modern': CLEAN_MODERN_FALLBACK_TOKENS,
  'dark-neon': {
    canvasBackground: '#090d16',
    nodeBackground: '#111827',
    nodeBorderColor: '#22d3ee',
    nodeTextColor: '#ecfeff',
    edgeColor: '#38bdf8',
    edgeLabelBackground: '#0f172a',
    edgeLabelColor: '#bae6fd',
    accentColor: '#22d3ee',
    highlightColor: '#a855f7',
    errorColor: '#f43f5e',
    fontFamily: 'JetBrains Mono, monospace',
    fontSize: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    lineStyle: 'solid',
  },
  'minimal-sketch': {
    canvasBackground: '#fffdf9',
    nodeBackground: '#faf7f2',
    nodeBorderColor: '#292524',
    nodeTextColor: '#1c1917',
    edgeColor: '#44403c',
    edgeLabelBackground: '#f5f5f4',
    edgeLabelColor: '#292524',
    accentColor: '#d97706',
    highlightColor: '#f59e0b',
    errorColor: '#b91c1c',
    fontFamily: 'Georgia, serif',
    fontSize: 14,
    borderRadius: 4,
    borderWidth: 1.5,
    lineStyle: 'dashed',
  },
};

let fallbackIdCounter = 0;

function generateId(prefix: string): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  fallbackIdCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${fallbackIdCounter.toString(36)}`;
}

/**
 * Clean standalone in-memory `StorageAdapter` fallback used when no browser persistence
 * adapter has been injected yet (e.g. unit tests and isolated Wave 2 development).
 */
export function createInMemoryStorageAdapter(): StorageAdapter {
  const diagrams = new Map<string, DiagramDocument>();
  const customThemes = new Map<string, ThemeDefinition>();
  let lastActiveDiagramId: string | null = null;

  return {
    async init(): Promise<void> {
      // No-op for in-memory storage.
    },
    async listDiagrams(): Promise<DiagramSummary[]> {
      return Array.from(diagrams.values())
        .map((doc) => ({
          id: doc.id,
          title: doc.title,
          diagramType: doc.diagramType,
          workspaceMode: doc.workspaceMode,
          createdAt: doc.createdAt,
          updatedAt: doc.updatedAt,
        }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async getDiagram(id: string): Promise<DiagramDocument | null> {
      const existing = diagrams.get(id);
      if (!existing) {
        return null;
      }
      return structuredClone(existing);
    },
    async saveDiagram(document: DiagramDocument): Promise<void> {
      const validated = DiagramDocumentSchema.parse(document);
      diagrams.set(validated.id, structuredClone(validated));
    },
    async deleteDiagram(id: string): Promise<void> {
      diagrams.delete(id);
      if (lastActiveDiagramId === id) {
        lastActiveDiagramId = null;
      }
    },
    async listCustomThemes(): Promise<ThemeDefinition[]> {
      return Array.from(customThemes.values()).map((t) => structuredClone(t));
    },
    async getCustomTheme(id: string): Promise<ThemeDefinition | null> {
      const existing = customThemes.get(id);
      return existing ? structuredClone(existing) : null;
    },
    async saveCustomTheme(theme: ThemeDefinition): Promise<void> {
      const validated = ThemeDefinitionSchema.parse(theme);
      customThemes.set(validated.id, structuredClone(validated));
    },
    async deleteCustomTheme(id: string): Promise<void> {
      customThemes.delete(id);
    },
    async getLastActiveDiagramId(): Promise<string | null> {
      return lastActiveDiagramId;
    },
    async setLastActiveDiagramId(id: string | null): Promise<void> {
      lastActiveDiagramId = id;
    },
  };
}

interface MutableStoreContext {
  storage: StorageAdapter;
  adapters: DiagramAdapterRegistry | undefined;
  history: HistoryStack;
  hasUncommittedSource: boolean;
  createdAtByDocId: Map<string, string>;
  parsedCache: Map<string, ParsedDiagram>;
}

function makeParsedCacheKey(
  diagramType: DiagramType,
  mermaidSource: string,
): string {
  return `${diagramType}\u0000${mermaidSource}`;
}

function computeCanUndo(
  history: HistoryStack,
  syntaxError: SyntaxErrorInfo | null,
): boolean {
  return (
    history.canUndo() || (syntaxError !== null && history.current() !== null)
  );
}

function buildSnapshotFromValues(params: {
  readonly mermaidSource: string;
  readonly diagramType: DiagramType;
  readonly themeId: string;
  readonly animation: AnimationConfig;
  readonly simulationSteps: readonly SimulationStep[];
  readonly source: UpdateSource;
}): HistorySnapshot {
  return {
    mermaidSource: params.mermaidSource,
    diagramType: params.diagramType,
    themeId: params.themeId,
    animation: cloneAnimationConfig(params.animation),
    simulationSteps: cloneSimulationSteps(params.simulationSteps),
    timestamp: Date.now(),
    source: params.source,
  };
}

function normalizeSimulationSteps(
  steps: readonly SimulationStep[],
): SimulationStep[] {
  return steps.map((step, index) => ({
    id: step.id,
    order: index,
    targetId: step.targetId,
    effect: step.effect,
    durationMs: step.durationMs,
    ...(step.caption !== undefined ? { caption: step.caption } : {}),
  }));
}

function getBaseThemeTokens(
  activeThemeId: string,
  customThemes: readonly ThemeDefinition[],
): ThemeTokens {
  const customMatch = customThemes.find((t) => t.id === activeThemeId);
  if (customMatch) {
    return customMatch.tokens;
  }
  const presetMatch = BUILTIN_FALLBACK_TOKENS[activeThemeId];
  if (presetMatch) {
    return presetMatch;
  }
  return CLEAN_MODERN_FALLBACK_TOKENS;
}

function createDiagramStoreWithContext(
  ctx: MutableStoreContext,
): BoundDiagramStore {
  const initialDocId = generateId('doc');
  ctx.createdAtByDocId.set(initialDocId, new Date().toISOString());

  const defaultTemplate =
    ctx.adapters?.get('flowchart')?.defaultTemplate ??
    DEFAULT_TEMPLATES.flowchart;

  const resolveParsedForSnapshot = (
    diagramType: DiagramType,
    mermaidSource: string,
  ): ParsedDiagram | null => {
    const cached = ctx.parsedCache.get(
      makeParsedCacheKey(diagramType, mermaidSource),
    );
    if (cached) {
      return cached;
    }
    const adapter =
      ctx.adapters?.get(diagramType) ?? ctx.adapters?.detect(mermaidSource);
    if (!adapter) {
      return null;
    }
    const parseResult = adapter.parse(mermaidSource);
    if (parseResult.ok) {
      ctx.parsedCache.set(
        makeParsedCacheKey(diagramType, mermaidSource),
        parseResult.value,
      );
      return parseResult.value;
    }
    return null;
  };

  const cacheParsedDiagram = (
    diagramType: DiagramType,
    mermaidSource: string,
    parsed: ParsedDiagram,
  ): void => {
    if (ctx.parsedCache.size >= 100) {
      const oldestKey = ctx.parsedCache.keys().next().value;
      if (oldestKey !== undefined) {
        ctx.parsedCache.delete(oldestKey);
      }
    }
    ctx.parsedCache.set(makeParsedCacheKey(diagramType, mermaidSource), parsed);
  };

  return create<ZippyDiagramStore>()((set, get) => {
    const applyValidSnapshotToState = (
      snapshot: HistorySnapshot,
      source: UpdateSource,
    ): void => {
      ctx.hasUncommittedSource = false;
      const restoredParsed = resolveParsedForSnapshot(
        snapshot.diagramType,
        snapshot.mermaidSource,
      );

      set({
        mermaidSource: snapshot.mermaidSource,
        rawMermaid: snapshot.mermaidSource,
        diagramType: snapshot.diagramType,
        activeThemeId: snapshot.themeId,
        activeTheme: snapshot.themeId,
        animation: cloneAnimationConfig(snapshot.animation),
        simulationSteps: cloneSimulationSteps(snapshot.simulationSteps),
        parsedDiagram: restoredParsed,
        syntaxError: null,
        canUndo: computeCanUndo(ctx.history, null),
        canRedo: ctx.history.canRedo(),
        lastUpdateSource: source,
      });
    };

    const pushAuxiliaryValidSnapshot = (
      prevState: ZippyDiagramStore,
      nextValues: {
        readonly themeId?: string;
        readonly animation?: AnimationConfig;
        readonly simulationSteps?: readonly SimulationStep[];
      },
      source: UpdateSource,
    ): void => {
      if (prevState.syntaxError !== null || ctx.hasUncommittedSource) {
        return;
      }

      if (ctx.history.size() === 0) {
        ctx.history.push(
          buildSnapshotFromValues({
            mermaidSource: prevState.mermaidSource,
            diagramType: prevState.diagramType,
            themeId: prevState.activeThemeId,
            animation: prevState.animation,
            simulationSteps: prevState.simulationSteps,
            source: prevState.lastUpdateSource,
          }),
        );
      }

      ctx.history.push(
        buildSnapshotFromValues({
          mermaidSource: prevState.mermaidSource,
          diagramType: prevState.diagramType,
          themeId: nextValues.themeId ?? prevState.activeThemeId,
          animation: nextValues.animation ?? prevState.animation,
          simulationSteps:
            nextValues.simulationSteps ?? prevState.simulationSteps,
          source,
        }),
      );
    };

    return {
      isInitialized: false,

      documentId: initialDocId,
      title: 'Untitled Diagram',
      workspaceMode: 'structured',
      diagramType: 'flowchart',
      mermaidSource: defaultTemplate,
      rawMermaid: defaultTemplate,
      savedDiagrams: [],

      parsedDiagram: null,
      syntaxError: null,
      selectedElementId: null,
      hideMetadataComments: false,

      sidebarTab: 'code',
      playbackMode: 'animation',
      isImportModalOpen: false,

      activeThemeId: DEFAULT_THEME_ID,
      activeTheme: DEFAULT_THEME_ID,
      customThemes: [],

      animation: cloneAnimationConfig(DEFAULT_ANIMATION_CONFIG),
      simulationSteps: [],

      canUndo: false,
      canRedo: false,
      lastUpdateSource: 'system',

      async initialize(): Promise<void> {
        await ctx.storage.init();
        const [customThemes, savedDiagrams, lastActiveId] = await Promise.all([
          ctx.storage.listCustomThemes(),
          ctx.storage.listDiagrams(),
          ctx.storage.getLastActiveDiagramId(),
        ]);

        set({ customThemes, savedDiagrams });

        let docToLoad: DiagramDocument | null = null;
        if (lastActiveId) {
          docToLoad = await ctx.storage.getDiagram(lastActiveId);
        }
        if (!docToLoad && savedDiagrams.length > 0) {
          const mostRecent = savedDiagrams[0];
          if (mostRecent) {
            docToLoad = await ctx.storage.getDiagram(mostRecent.id);
          }
        }

        if (docToLoad) {
          get().loadDocument(docToLoad, 'system');
          set({ isInitialized: true });
          return;
        }

        const current = get();
        const parsed = resolveParsedForSnapshot(
          current.diagramType,
          current.mermaidSource,
        );
        ctx.history.clear();
        ctx.hasUncommittedSource = false;
        ctx.history.push(
          buildSnapshotFromValues({
            mermaidSource: current.mermaidSource,
            diagramType: current.diagramType,
            themeId: current.activeThemeId,
            animation: current.animation,
            simulationSteps: current.simulationSteps,
            source: 'system',
          }),
        );

        set({
          isInitialized: true,
          parsedDiagram: parsed,
          syntaxError: null,
          canUndo: computeCanUndo(ctx.history, null),
          canRedo: ctx.history.canRedo(),
          lastUpdateSource: 'system',
        });
      },

      async createNewDiagram(options?: {
        readonly title?: string;
        readonly diagramType?: DiagramType;
      }): Promise<void> {
        const nextType: DiagramType = options?.diagramType ?? 'flowchart';
        const nextTitle = options?.title?.trim() || 'Untitled Diagram';
        const template =
          ctx.adapters?.get(nextType)?.defaultTemplate ??
          DEFAULT_TEMPLATES[nextType];
        const nextId = generateId('doc');
        const nowIso = new Date().toISOString();

        ctx.createdAtByDocId.set(nextId, nowIso);
        ctx.history.clear();
        ctx.hasUncommittedSource = false;

        const resetAnimation = cloneAnimationConfig(DEFAULT_ANIMATION_CONFIG);
        const parsed = resolveParsedForSnapshot(nextType, template);

        ctx.history.push(
          buildSnapshotFromValues({
            mermaidSource: template,
            diagramType: nextType,
            themeId: DEFAULT_THEME_ID,
            animation: resetAnimation,
            simulationSteps: [],
            source: 'system',
          }),
        );

        set({
          documentId: nextId,
          title: nextTitle,
          workspaceMode: 'structured',
          diagramType: nextType,
          mermaidSource: template,
          rawMermaid: template,
          parsedDiagram: parsed,
          syntaxError: null,
          selectedElementId: null,
          activeThemeId: DEFAULT_THEME_ID,
          activeTheme: DEFAULT_THEME_ID,
          animation: resetAnimation,
          simulationSteps: [],
          canUndo: computeCanUndo(ctx.history, null),
          canRedo: ctx.history.canRedo(),
          lastUpdateSource: 'system',
        });

        const doc = get().toDocument();
        await ctx.storage.saveDiagram(doc);
        await ctx.storage.setLastActiveDiagramId(doc.id);
        const savedDiagrams = await ctx.storage.listDiagrams();
        set({ savedDiagrams });
      },

      async openDiagram(id: string): Promise<void> {
        const doc = await ctx.storage.getDiagram(id);
        if (!doc) {
          return;
        }
        get().loadDocument(doc, 'system');
        await ctx.storage.setLastActiveDiagramId(doc.id);
      },

      async saveCurrentDiagram(): Promise<void> {
        const doc = get().toDocument();
        await ctx.storage.saveDiagram(doc);
        await ctx.storage.setLastActiveDiagramId(doc.id);
        const savedDiagrams = await ctx.storage.listDiagrams();
        set({ savedDiagrams });
      },

      async deleteDiagram(id: string): Promise<void> {
        await ctx.storage.deleteDiagram(id);
        ctx.createdAtByDocId.delete(id);
        const savedDiagrams = await ctx.storage.listDiagrams();
        set({ savedDiagrams });

        if (get().documentId === id) {
          const nextSummary = savedDiagrams[0];
          if (nextSummary) {
            await get().openDiagram(nextSummary.id);
          } else {
            await get().createNewDiagram();
          }
        }
      },

      setTitle(title: string, source: UpdateSource = 'system'): void {
        if (get().title === title) {
          return;
        }
        set({ title, lastUpdateSource: source });
      },

      setWorkspaceMode(mode: WorkspaceMode): void {
        if (get().workspaceMode === mode) {
          return;
        }
        set({ workspaceMode: mode, lastUpdateSource: 'system' });
      },

      loadDocument(
        document: DiagramDocument,
        source: UpdateSource = 'system',
      ): void {
        const validated = DiagramDocumentSchema.parse(document);
        ctx.createdAtByDocId.set(validated.id, validated.createdAt);

        const currentThemes = get().customThemes;
        let nextCustomThemes = currentThemes;
        if (validated.theme && !validated.theme.isBuiltIn) {
          const filtered = currentThemes.filter(
            (t) => t.id !== validated.theme?.id,
          );
          nextCustomThemes = [...filtered, validated.theme];
        }

        const normalizedSteps = normalizeSimulationSteps(
          [...validated.simulationSteps].sort((a, b) => a.order - b.order),
        );
        const clonedAnim = cloneAnimationConfig(validated.animation);

        ctx.history.clear();
        ctx.hasUncommittedSource = false;

        const adapter =
          ctx.adapters?.get(validated.diagramType) ??
          ctx.adapters?.detect(validated.mermaidSource);
        let parsed: ParsedDiagram | null = null;
        let syntaxError: SyntaxErrorInfo | null = null;

        if (adapter) {
          const parseResult = adapter.parse(validated.mermaidSource);
          if (parseResult.ok) {
            parsed = parseResult.value;
            cacheParsedDiagram(
              validated.diagramType,
              validated.mermaidSource,
              parsed,
            );
          } else {
            syntaxError = parseResult.error;
          }
        }

        if (syntaxError === null) {
          ctx.history.push(
            buildSnapshotFromValues({
              mermaidSource: validated.mermaidSource,
              diagramType: validated.diagramType,
              themeId: validated.themeId,
              animation: clonedAnim,
              simulationSteps: normalizedSteps,
              source,
            }),
          );
        }

        set({
          documentId: validated.id,
          title: validated.title,
          workspaceMode: validated.workspaceMode,
          diagramType: validated.diagramType,
          mermaidSource: validated.mermaidSource,
          rawMermaid: validated.mermaidSource,
          activeThemeId: validated.themeId,
          activeTheme: validated.themeId,
          customThemes: nextCustomThemes,
          animation: clonedAnim,
          simulationSteps: normalizedSteps,
          parsedDiagram: parsed,
          syntaxError,
          selectedElementId: null,
          canUndo: computeCanUndo(ctx.history, syntaxError),
          canRedo: ctx.history.canRedo(),
          lastUpdateSource: source,
        });
      },

      importAIPayload(
        payload: AIImportPayload,
        source: UpdateSource = 'system',
      ): void {
        const validated = AIImportPayloadSchema.parse(payload);
        const state = get();

        let resolvedThemeId = validated.themeId ?? state.activeThemeId;
        let nextCustomThemes = state.customThemes;

        if (typeof validated.theme === 'string') {
          resolvedThemeId = validated.theme;
        } else if (validated.theme && typeof validated.theme === 'object') {
          resolvedThemeId = validated.theme.id;
          if (!validated.theme.isBuiltIn) {
            const embeddedTheme = validated.theme;
            nextCustomThemes = [
              ...state.customThemes.filter((t) => t.id !== embeddedTheme.id),
              embeddedTheme,
            ];
          }
        }

        const normalizedRules: AnimationRule[] = validated.animation.rules.map(
          (rule, index) =>
            AnimationRuleSchema.parse({
              ...rule,
              id: rule.id ?? `anim-rule-${index + 1}`,
            }),
        );

        const normalizedAnimation: AnimationConfig = {
          autoRun: validated.animation.autoRun,
          globalSpeed: validated.animation.globalSpeed,
          rules: normalizedRules,
        };

        const orderedRawSteps = validated.simulationSteps
          .map((step, index) => ({
            ...step,
            id: step.id ?? `sim-step-${index + 1}`,
            order: step.order ?? index,
          }))
          .sort((a, b) => a.order - b.order);

        const normalizedSteps: SimulationStep[] = orderedRawSteps.map(
          (step, index) =>
            SimulationStepSchema.parse({
              ...step,
              order: index,
            }),
        );

        const nextDocId = validated.id ?? state.documentId;
        if (!ctx.createdAtByDocId.has(nextDocId)) {
          ctx.createdAtByDocId.set(nextDocId, new Date().toISOString());
        }

        const adapter =
          ctx.adapters?.get(validated.diagramType) ??
          ctx.adapters?.detect(validated.mermaidSource);
        let parsed: ParsedDiagram | null = null;
        let syntaxError: SyntaxErrorInfo | null = null;

        if (adapter) {
          const parseResult = adapter.parse(validated.mermaidSource);
          if (parseResult.ok) {
            parsed = parseResult.value;
            cacheParsedDiagram(
              validated.diagramType,
              validated.mermaidSource,
              parsed,
            );
          } else {
            syntaxError = parseResult.error;
          }
        }

        if (syntaxError === null) {
          ctx.hasUncommittedSource = false;
          ctx.history.push(
            buildSnapshotFromValues({
              mermaidSource: validated.mermaidSource,
              diagramType: validated.diagramType,
              themeId: resolvedThemeId,
              animation: normalizedAnimation,
              simulationSteps: normalizedSteps,
              source,
            }),
          );
        } else {
          ctx.hasUncommittedSource = true;
        }

        set({
          documentId: nextDocId,
          title: validated.title ?? state.title,
          workspaceMode: validated.workspaceMode,
          diagramType: validated.diagramType,
          mermaidSource: validated.mermaidSource,
          rawMermaid: validated.mermaidSource,
          activeThemeId: resolvedThemeId,
          activeTheme: resolvedThemeId,
          customThemes: nextCustomThemes,
          animation: cloneAnimationConfig(normalizedAnimation),
          simulationSteps: cloneSimulationSteps(normalizedSteps),
          parsedDiagram: parsed,
          syntaxError,
          selectedElementId: null,
          isImportModalOpen: false,
          canUndo: computeCanUndo(ctx.history, syntaxError),
          canRedo: ctx.history.canRedo(),
          lastUpdateSource: source,
        });
      },

      toDocument(): DiagramDocument {
        const state = get();
        const nowIso = new Date().toISOString();
        const createdAt =
          ctx.createdAtByDocId.get(state.documentId) ?? nowIso;
        if (!ctx.createdAtByDocId.has(state.documentId)) {
          ctx.createdAtByDocId.set(state.documentId, createdAt);
        }

        const customTheme = state.customThemes.find(
          (t) => t.id === state.activeThemeId,
        );

        return DiagramDocumentSchema.parse({
          schemaVersion: DIAGRAM_SCHEMA_VERSION,
          id: state.documentId,
          title: state.title,
          workspaceMode: state.workspaceMode,
          diagramType: state.diagramType,
          mermaidSource: state.mermaidSource,
          themeId: state.activeThemeId,
          ...(customTheme ? { theme: customTheme } : {}),
          animation: cloneAnimationConfig(state.animation),
          simulationSteps: cloneSimulationSteps(state.simulationSteps),
          createdAt,
          updatedAt: nowIso,
        });
      },

      setDiagramType(diagramType: DiagramType, source: UpdateSource): void {
        const state = get();
        if (state.diagramType === diagramType) {
          return;
        }
        ctx.hasUncommittedSource = true;
        set({
          diagramType,
          lastUpdateSource: source,
        });
      },

      setMermaidSource(mermaidSource: string, source: UpdateSource): void {
        const state = get();
        if (state.mermaidSource === mermaidSource) {
          return;
        }
        ctx.hasUncommittedSource = true;
        set({
          mermaidSource,
          rawMermaid: mermaidSource,
          lastUpdateSource: source,
        });
      },

      applyCanvasMutation(
        mutation: CanvasMutation,
        source: UpdateSource = 'canvas',
      ): Result<string, SyntaxErrorInfo> {
        const state = get();
        const adapter =
          ctx.adapters?.get(state.diagramType) ??
          ctx.adapters?.detect(state.mermaidSource);

        if (!adapter) {
          return err({
            message: `No diagram adapter registered for "${state.diagramType}".`,
          });
        }

        const mutationResult = adapter.applyMutation(
          state.mermaidSource,
          mutation,
        );
        if (!mutationResult.ok) {
          return mutationResult;
        }

        const nextSource = mutationResult.value;
        const parseResult = adapter.parse(nextSource);
        if (!parseResult.ok) {
          return err(parseResult.error);
        }

        cacheParsedDiagram(state.diagramType, nextSource, parseResult.value);
        ctx.hasUncommittedSource = false;

        ctx.history.push(
          buildSnapshotFromValues({
            mermaidSource: nextSource,
            diagramType: parseResult.value.diagramType,
            themeId: state.activeThemeId,
            animation: state.animation,
            simulationSteps: state.simulationSteps,
            source,
          }),
        );

        set({
          mermaidSource: nextSource,
          rawMermaid: nextSource,
          diagramType: parseResult.value.diagramType,
          parsedDiagram: parseResult.value,
          syntaxError: null,
          canUndo: computeCanUndo(ctx.history, null),
          canRedo: ctx.history.canRedo(),
          lastUpdateSource: source,
        });

        return ok(nextSource);
      },

      commitValidRender(parsed: ParsedDiagram, source: UpdateSource): void {
        const state = get();
        const nextMermaidSource =
          parsed.rawSource.length > 0 ? parsed.rawSource : state.mermaidSource;
        const nextDiagramType = parsed.diagramType;

        const nextThemeId =
          source === 'code' && parsed.metadata.themeId !== undefined
            ? parsed.metadata.themeId
            : state.activeThemeId;
        const nextAnimation =
          source === 'code' && parsed.metadata.animation !== undefined
            ? cloneAnimationConfig(parsed.metadata.animation)
            : state.animation;
        const nextSimulationSteps =
          source === 'code' && parsed.metadata.simulationSteps !== undefined
            ? cloneSimulationSteps(parsed.metadata.simulationSteps)
            : state.simulationSteps;

        cacheParsedDiagram(nextDiagramType, nextMermaidSource, parsed);
        ctx.hasUncommittedSource = false;

        ctx.history.push(
          buildSnapshotFromValues({
            mermaidSource: nextMermaidSource,
            diagramType: nextDiagramType,
            themeId: nextThemeId,
            animation: nextAnimation,
            simulationSteps: nextSimulationSteps,
            source,
          }),
        );

        set({
          mermaidSource: nextMermaidSource,
          rawMermaid: nextMermaidSource,
          diagramType: nextDiagramType,
          activeThemeId: nextThemeId,
          activeTheme: nextThemeId,
          animation: cloneAnimationConfig(nextAnimation),
          simulationSteps: cloneSimulationSteps(nextSimulationSteps),
          parsedDiagram: parsed,
          syntaxError: null,
          canUndo: computeCanUndo(ctx.history, null),
          canRedo: ctx.history.canRedo(),
          lastUpdateSource: source,
        });
      },

      reportSyntaxError(error: SyntaxErrorInfo | null): void {
        if (error === null) {
          set({
            syntaxError: null,
            canUndo: computeCanUndo(ctx.history, null),
            canRedo: ctx.history.canRedo(),
          });
          return;
        }

        set({
          syntaxError: error,
          parsedDiagram: null,
          selectedElementId: null,
          canUndo: computeCanUndo(ctx.history, error),
          canRedo: ctx.history.canRedo(),
        });
      },

      setSelectedElementId(zdId: string | null): void {
        if (get().selectedElementId === zdId) {
          return;
        }
        set({ selectedElementId: zdId });
      },

      setHideMetadataComments(hide: boolean): void {
        if (get().hideMetadataComments === hide) {
          return;
        }
        set({ hideMetadataComments: hide });
      },

      setSidebarTab(tab: SidebarTab): void {
        if (get().sidebarTab === tab) {
          return;
        }
        set({ sidebarTab: tab });
      },

      setPlaybackMode(mode: PlaybackMode): void {
        if (get().playbackMode === mode) {
          return;
        }
        set({ playbackMode: mode });
      },

      setImportModalOpen(open: boolean): void {
        if (get().isImportModalOpen === open) {
          return;
        }
        set({ isImportModalOpen: open });
      },

      setActiveThemeId(
        themeId: string,
        source: UpdateSource = 'system',
      ): void {
        const trimmed = themeId.trim();
        const state = get();
        if (!trimmed || state.activeThemeId === trimmed) {
          return;
        }

        pushAuxiliaryValidSnapshot(state, { themeId: trimmed }, source);

        set({
          activeThemeId: trimmed,
          activeTheme: trimmed,
          canUndo: computeCanUndo(ctx.history, state.syntaxError),
          canRedo: ctx.history.canRedo(),
          lastUpdateSource: source,
        });
      },

      async upsertCustomTheme(theme: ThemeDefinition): Promise<void> {
        const validated = ThemeDefinitionSchema.parse(theme);
        await ctx.storage.saveCustomTheme(validated);
        const state = get();
        const nextCustomThemes = [
          ...state.customThemes.filter((t) => t.id !== validated.id),
          validated,
        ];
        set({ customThemes: nextCustomThemes });
      },

      async deleteCustomTheme(themeId: string): Promise<void> {
        await ctx.storage.deleteCustomTheme(themeId);
        const state = get();
        const nextCustomThemes = state.customThemes.filter(
          (t) => t.id !== themeId,
        );
        const shouldResetActive = state.activeThemeId === themeId;

        if (shouldResetActive) {
          pushAuxiliaryValidSnapshot(
            state,
            { themeId: DEFAULT_THEME_ID },
            'system',
          );
        }

        set({
          customThemes: nextCustomThemes,
          ...(shouldResetActive
            ? {
                activeThemeId: DEFAULT_THEME_ID,
                activeTheme: DEFAULT_THEME_ID,
                canUndo: computeCanUndo(ctx.history, state.syntaxError),
                canRedo: ctx.history.canRedo(),
                lastUpdateSource: 'system' as const,
              }
            : {}),
        });
      },

      updateActiveThemeTokens(
        patch: Partial<ThemeTokens>,
        source: UpdateSource = 'system',
      ): void {
        const state = get();
        const existingCustom = state.customThemes.find(
          (t) => t.id === state.activeThemeId,
        );
        const baseTokens = getBaseThemeTokens(
          state.activeThemeId,
          state.customThemes,
        );
        const mergedTokens = ThemeTokensSchema.parse({
          ...baseTokens,
          ...patch,
        });

        const updatedTheme: ThemeDefinition = existingCustom
          ? ThemeDefinitionSchema.parse({
              ...existingCustom,
              isBuiltIn: false,
              tokens: mergedTokens,
            })
          : ThemeDefinitionSchema.parse({
              schemaVersion: THEME_SCHEMA_VERSION,
              id: `${state.activeThemeId}-custom`,
              name: `Custom (${state.activeThemeId})`,
              isBuiltIn: false,
              tokens: mergedTokens,
              customCSS: '',
            });

        const nextCustomThemes = [
          ...state.customThemes.filter((t) => t.id !== updatedTheme.id),
          updatedTheme,
        ];

        void ctx.storage.saveCustomTheme(updatedTheme);

        if (state.activeThemeId !== updatedTheme.id) {
          pushAuxiliaryValidSnapshot(
            state,
            { themeId: updatedTheme.id },
            source,
          );
        }

        set({
          customThemes: nextCustomThemes,
          activeThemeId: updatedTheme.id,
          activeTheme: updatedTheme.id,
          canUndo: computeCanUndo(ctx.history, state.syntaxError),
          canRedo: ctx.history.canRedo(),
          lastUpdateSource: source,
        });
      },

      updateActiveThemeCustomCss(
        customCSS: string,
        source: UpdateSource = 'system',
      ): void {
        const safeCss = SafeCustomCssSchema.parse(customCSS);
        const state = get();
        const existingCustom = state.customThemes.find(
          (t) => t.id === state.activeThemeId,
        );
        const baseTokens = getBaseThemeTokens(
          state.activeThemeId,
          state.customThemes,
        );

        const updatedTheme: ThemeDefinition = existingCustom
          ? ThemeDefinitionSchema.parse({
              ...existingCustom,
              isBuiltIn: false,
              customCSS: safeCss,
            })
          : ThemeDefinitionSchema.parse({
              schemaVersion: THEME_SCHEMA_VERSION,
              id: `${state.activeThemeId}-custom`,
              name: `Custom (${state.activeThemeId})`,
              isBuiltIn: false,
              tokens: baseTokens,
              customCSS: safeCss,
            });

        const nextCustomThemes = [
          ...state.customThemes.filter((t) => t.id !== updatedTheme.id),
          updatedTheme,
        ];

        void ctx.storage.saveCustomTheme(updatedTheme);

        if (state.activeThemeId !== updatedTheme.id) {
          pushAuxiliaryValidSnapshot(
            state,
            { themeId: updatedTheme.id },
            source,
          );
        }

        set({
          customThemes: nextCustomThemes,
          activeThemeId: updatedTheme.id,
          activeTheme: updatedTheme.id,
          canUndo: computeCanUndo(ctx.history, state.syntaxError),
          canRedo: ctx.history.canRedo(),
          lastUpdateSource: source,
        });
      },

      setAutoRun(autoRun: boolean, source: UpdateSource = 'system'): void {
        const state = get();
        if (state.animation.autoRun === autoRun) {
          return;
        }
        const nextAnimation: AnimationConfig = {
          ...state.animation,
          autoRun,
          rules: [...state.animation.rules],
        };
        pushAuxiliaryValidSnapshot(state, { animation: nextAnimation }, source);
        set({
          animation: cloneAnimationConfig(nextAnimation),
          canUndo: computeCanUndo(ctx.history, state.syntaxError),
          canRedo: ctx.history.canRedo(),
          lastUpdateSource: source,
        });
      },

      setGlobalAnimationSpeed(
        speed: number,
        source: UpdateSource = 'system',
      ): void {
        if (!Number.isFinite(speed)) {
          throw new RangeError('Animation globalSpeed must be a finite number.');
        }
        const clampedSpeed = Math.min(4, Math.max(0.25, speed));
        const state = get();
        if (state.animation.globalSpeed === clampedSpeed) {
          return;
        }
        const nextAnimation: AnimationConfig = {
          ...state.animation,
          globalSpeed: clampedSpeed,
          rules: [...state.animation.rules],
        };
        pushAuxiliaryValidSnapshot(state, { animation: nextAnimation }, source);
        set({
          animation: cloneAnimationConfig(nextAnimation),
          canUndo: computeCanUndo(ctx.history, state.syntaxError),
          canRedo: ctx.history.canRedo(),
          lastUpdateSource: source,
        });
      },

      upsertAnimationRule(
        rule: AnimationRule,
        source: UpdateSource = 'system',
      ): void {
        const validRule = AnimationRuleSchema.parse(rule);
        const state = get();
        const existingIndex = state.animation.rules.findIndex(
          (r) => r.id === validRule.id,
        );
        const nextRules = [...state.animation.rules];
        if (existingIndex >= 0) {
          nextRules[existingIndex] = validRule;
        } else {
          nextRules.push(validRule);
        }

        const nextAnimation: AnimationConfig = {
          ...state.animation,
          rules: nextRules,
        };
        pushAuxiliaryValidSnapshot(state, { animation: nextAnimation }, source);
        set({
          animation: cloneAnimationConfig(nextAnimation),
          canUndo: computeCanUndo(ctx.history, state.syntaxError),
          canRedo: ctx.history.canRedo(),
          lastUpdateSource: source,
        });
      },

      removeAnimationRule(
        ruleId: string,
        source: UpdateSource = 'system',
      ): void {
        const state = get();
        const nextRules = state.animation.rules.filter((r) => r.id !== ruleId);
        if (nextRules.length === state.animation.rules.length) {
          return;
        }
        const nextAnimation: AnimationConfig = {
          ...state.animation,
          rules: nextRules,
        };
        pushAuxiliaryValidSnapshot(state, { animation: nextAnimation }, source);
        set({
          animation: cloneAnimationConfig(nextAnimation),
          canUndo: computeCanUndo(ctx.history, state.syntaxError),
          canRedo: ctx.history.canRedo(),
          lastUpdateSource: source,
        });
      },

      addSimulationStep(
        step: Omit<SimulationStep, 'id' | 'order'> & { readonly id?: string },
        source: UpdateSource = 'system',
      ): void {
        const state = get();
        const assignedId = step.id?.trim() || generateId('step');
        const validatedStep = SimulationStepSchema.parse({
          ...step,
          id: assignedId,
          order: state.simulationSteps.length,
        });

        const nextSteps = normalizeSimulationSteps([
          ...state.simulationSteps,
          validatedStep,
        ]);
        pushAuxiliaryValidSnapshot(
          state,
          { simulationSteps: nextSteps },
          source,
        );
        set({
          simulationSteps: cloneSimulationSteps(nextSteps),
          canUndo: computeCanUndo(ctx.history, state.syntaxError),
          canRedo: ctx.history.canRedo(),
          lastUpdateSource: source,
        });
      },

      updateSimulationStep(
        stepId: string,
        patch: Partial<Omit<SimulationStep, 'id'>>,
        source: UpdateSource = 'system',
      ): void {
        const state = get();
        const targetIndex = state.simulationSteps.findIndex(
          (s) => s.id === stepId,
        );
        if (targetIndex < 0) {
          return;
        }
        const existing = state.simulationSteps[targetIndex];
        if (!existing) {
          return;
        }

        const updatedStep = SimulationStepSchema.parse({
          ...existing,
          ...patch,
          id: stepId,
        });

        const working = [...state.simulationSteps];
        working[targetIndex] = updatedStep;
        if (patch.order !== undefined) {
          working.sort((a, b) => a.order - b.order);
        }
        const nextSteps = normalizeSimulationSteps(working);

        pushAuxiliaryValidSnapshot(
          state,
          { simulationSteps: nextSteps },
          source,
        );
        set({
          simulationSteps: cloneSimulationSteps(nextSteps),
          canUndo: computeCanUndo(ctx.history, state.syntaxError),
          canRedo: ctx.history.canRedo(),
          lastUpdateSource: source,
        });
      },

      removeSimulationStep(
        stepId: string,
        source: UpdateSource = 'system',
      ): void {
        const state = get();
        const filtered = state.simulationSteps.filter((s) => s.id !== stepId);
        if (filtered.length === state.simulationSteps.length) {
          return;
        }
        const nextSteps = normalizeSimulationSteps(filtered);
        pushAuxiliaryValidSnapshot(
          state,
          { simulationSteps: nextSteps },
          source,
        );
        set({
          simulationSteps: cloneSimulationSteps(nextSteps),
          canUndo: computeCanUndo(ctx.history, state.syntaxError),
          canRedo: ctx.history.canRedo(),
          lastUpdateSource: source,
        });
      },

      reorderSimulationSteps(
        orderedStepIds: readonly string[],
        source: UpdateSource = 'system',
      ): void {
        const state = get();
        if (state.simulationSteps.length <= 1) {
          return;
        }

        const byId = new Map<string, SimulationStep>();
        for (const step of state.simulationSteps) {
          byId.set(step.id, step);
        }

        const reordered: SimulationStep[] = [];
        const seen = new Set<string>();
        for (const id of orderedStepIds) {
          const found = byId.get(id);
          if (found && !seen.has(id)) {
            reordered.push(found);
            seen.add(id);
          }
        }
        for (const step of state.simulationSteps) {
          if (!seen.has(step.id)) {
            reordered.push(step);
          }
        }

        const isUnchanged = reordered.every(
          (step, idx) => state.simulationSteps[idx]?.id === step.id,
        );
        if (isUnchanged) {
          return;
        }

        const nextSteps = normalizeSimulationSteps(reordered);
        pushAuxiliaryValidSnapshot(
          state,
          { simulationSteps: nextSteps },
          source,
        );
        set({
          simulationSteps: cloneSimulationSteps(nextSteps),
          canUndo: computeCanUndo(ctx.history, state.syntaxError),
          canRedo: ctx.history.canRedo(),
          lastUpdateSource: source,
        });
      },

      undoToLastValid(source: UpdateSource = 'system'): void {
        const latestValid = ctx.history.current();
        if (!latestValid) {
          return;
        }
        applyValidSnapshotToState(latestValid, source);
      },

      undo(): void {
        if (get().syntaxError !== null) {
          get().undoToLastValid('system');
          return;
        }

        const previousSnapshot = ctx.history.undo();
        if (!previousSnapshot) {
          return;
        }
        applyValidSnapshotToState(previousSnapshot, 'system');
      },

      redo(): void {
        const nextSnapshot = ctx.history.redo();
        if (!nextSnapshot) {
          return;
        }
        applyValidSnapshotToState(nextSnapshot, 'system');
      },
    };
  });
}

function buildStoreContext(
  deps?: DiagramStoreDependencies,
): MutableStoreContext {
  return {
    storage: deps?.storage ?? createInMemoryStorageAdapter(),
    adapters: deps?.adapters,
    history: createHistoryStack(
      deps?.maxHistory !== undefined
        ? { maxSize: deps.maxHistory }
        : undefined,
    ),
    hasUncommittedSource: false,
    createdAtByDocId: new Map<string, string>(),
    parsedCache: new Map<string, ParsedDiagram>(),
  };
}

/**
 * Factory creating an isolated Zustand diagram store instance (`M1.2`).
 */
export function createDiagramStore(
  deps?: DiagramStoreDependencies,
): BoundDiagramStore {
  return createDiagramStoreWithContext(buildStoreContext(deps));
}

const singletonContext: MutableStoreContext = buildStoreContext();

/**
 * Default application-wide Zustand store hook for Zippy Diagrammer.
 */
export const useDiagramStore: BoundDiagramStore =
  createDiagramStoreWithContext(singletonContext);

/**
 * Wires concrete `StorageAdapter`, `DiagramAdapterRegistry`, or `maxHistory`
 * into the default `useDiagramStore` singleton (used during Wave 3 integration).
 */
export function configureDiagramStore(deps: DiagramStoreDependencies): void {
  if (deps.storage !== undefined) {
    singletonContext.storage = deps.storage;
  }
  if (deps.adapters !== undefined) {
    singletonContext.adapters = deps.adapters;
  }
  if (deps.maxHistory !== undefined) {
    singletonContext.history = createHistoryStack({
      maxSize: deps.maxHistory,
    });
    const currentError = useDiagramStore.getState().syntaxError;
    useDiagramStore.setState({
      canUndo: computeCanUndo(singletonContext.history, currentError),
      canRedo: singletonContext.history.canRedo(),
    });
  }
}
