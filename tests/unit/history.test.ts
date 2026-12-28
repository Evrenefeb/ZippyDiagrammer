import { describe, expect, it, vi } from 'vitest';
import {
  configureDiagramStore,
  createDiagramStore,
  createInMemoryStorageAdapter,
  useDiagramStore,
} from '@/app/store';
import {
  err,
  ok,
  type CanvasMutation,
  type DiagramAdapter,
  type DiagramAdapterRegistry,
  type HistorySnapshot,
  type ParsedDiagram,
} from '@/core/contracts';
import {
  DEFAULT_MAX_HISTORY_SIZE,
  DiagramHistoryStack,
  createHistoryStack,
} from '@/core/history';
import type { DiagramType, ZippyMetadata } from '@/core/schema';

function makeSnapshot(
  mermaidSource: string,
  overrides?: Partial<HistorySnapshot>,
): HistorySnapshot {
  return {
    mermaidSource,
    diagramType: 'flowchart',
    themeId: 'clean-modern',
    animation: {
      autoRun: false,
      globalSpeed: 1,
      rules: [],
    },
    simulationSteps: [],
    timestamp: 1_700_000_000_000,
    source: 'code',
    ...overrides,
  };
}

function makeParsedDiagram(
  rawSource: string,
  options?: {
    readonly diagramType?: DiagramType;
    readonly metadata?: ZippyMetadata;
  },
): ParsedDiagram {
  return {
    diagramType: options?.diagramType ?? 'flowchart',
    elements: [
      {
        zdId: 'flowchart:node:A',
        kind: 'node',
        label: 'A',
        mermaidId: 'A',
        line: 2,
      },
    ],
    metadata: options?.metadata ?? {},
    cleanSource: rawSource,
    rawSource,
  };
}

function createMockFlowchartAdapter(): DiagramAdapterRegistry {
  const flowchartAdapter: DiagramAdapter = {
    type: 'flowchart',
    displayName: 'Flowchart',
    defaultTemplate: 'flowchart TD\n  A[Start] --> B[End]',
    detect(source: string): boolean {
      return source.trimStart().startsWith('flowchart');
    },
    parse(source: string) {
      if (source.includes('INVALID')) {
        return err({ message: 'Mock syntax error', line: 2 });
      }
      return ok(makeParsedDiagram(source));
    },
    annotateSvg(): ReadonlyMap<string, SVGElement> {
      return new Map();
    },
    applyMutation(source: string, mutation: CanvasMutation) {
      if (mutation.type === 'add-connected-node') {
        return ok(`${source}\n  A --> C[${mutation.label}]`);
      }
      if (mutation.type === 'update-label') {
        return ok(`${source}\n  %% updated ${mutation.zdId}=${mutation.label}`);
      }
      return err({ message: 'Unsupported mutation in mock' });
    },
    extractMetadata(): ZippyMetadata {
      return {};
    },
    injectMetadata(source: string): string {
      return source;
    },
    stripMetadataComments(source: string): string {
      return source;
    },
  };

  const map = new Map<DiagramType, DiagramAdapter>([
    ['flowchart', flowchartAdapter],
  ]);

  return {
    register(adapter: DiagramAdapter): void {
      map.set(adapter.type, adapter);
    },
    get(type: DiagramType): DiagramAdapter | undefined {
      return map.get(type);
    },
    detect(mermaidSource: string): DiagramAdapter | undefined {
      for (const adapter of map.values()) {
        if (adapter.detect(mermaidSource)) {
          return adapter;
        }
      }
      return undefined;
    },
    list(): readonly DiagramAdapter[] {
      return Array.from(map.values());
    },
  };
}

describe('DiagramHistoryStack (M1.2)', () => {
  it('starts empty and handles empty boundary calls safely', () => {
    const stack = createHistoryStack();

    expect(DEFAULT_MAX_HISTORY_SIZE).toBe(50);
    expect(stack.size()).toBe(0);
    expect(stack.current()).toBeNull();
    expect(stack.canUndo()).toBe(false);
    expect(stack.canRedo()).toBe(false);
    expect(stack.undo()).toBeNull();
    expect(stack.redo()).toBeNull();
  });

  it('rejects non-positive or non-finite maxSize values', () => {
    expect(() => new DiagramHistoryStack({ maxSize: 0 })).toThrow(RangeError);
    expect(() => new DiagramHistoryStack({ maxSize: -5 })).toThrow(RangeError);
    expect(() => new DiagramHistoryStack({ maxSize: Number.NaN })).toThrow(
      RangeError,
    );
  });

  it('handles a single snapshot without allowing undo past the oldest entry', () => {
    const stack = createHistoryStack();
    const s1 = makeSnapshot('flowchart TD\n  A --> B');

    stack.push(s1);

    expect(stack.size()).toBe(1);
    expect(stack.current()?.mermaidSource).toBe('flowchart TD\n  A --> B');
    expect(stack.canUndo()).toBe(false);
    expect(stack.canRedo()).toBe(false);
    expect(stack.undo()).toBeNull();
    expect(stack.redo()).toBeNull();
  });

  it('traverses undo/redo cursors accurately and truncates redo branch on push', () => {
    const stack = createHistoryStack();
    stack.push(makeSnapshot('S1'));
    stack.push(makeSnapshot('S2'));
    stack.push(makeSnapshot('S3'));

    expect(stack.size()).toBe(3);
    expect(stack.canUndo()).toBe(true);
    expect(stack.canRedo()).toBe(false);

    const backToS2 = stack.undo();
    expect(backToS2?.mermaidSource).toBe('S2');
    expect(stack.current()?.mermaidSource).toBe('S2');
    expect(stack.canUndo()).toBe(true);
    expect(stack.canRedo()).toBe(true);

    const backToS1 = stack.undo();
    expect(backToS1?.mermaidSource).toBe('S1');
    expect(stack.canUndo()).toBe(false);
    expect(stack.undo()).toBeNull();
    expect(stack.canRedo()).toBe(true);

    const forwardToS2 = stack.redo();
    expect(forwardToS2?.mermaidSource).toBe('S2');
    expect(stack.canRedo()).toBe(true);

    // Pushing a new branch at S2 must truncate S3 from redo history
    stack.push(makeSnapshot('S4'));
    expect(stack.size()).toBe(3);
    expect(stack.current()?.mermaidSource).toBe('S4');
    expect(stack.canRedo()).toBe(false);
    expect(stack.redo()).toBeNull();
    expect(stack.undo()?.mermaidSource).toBe('S2');
  });

  it('evicts the oldest snapshots when exceeding maxSize', () => {
    const stack = createHistoryStack({ maxSize: 3 });

    stack.push(makeSnapshot('S1'));
    stack.push(makeSnapshot('S2'));
    stack.push(makeSnapshot('S3'));
    stack.push(makeSnapshot('S4'));
    stack.push(makeSnapshot('S5'));

    expect(stack.size()).toBe(3);
    expect(stack.current()?.mermaidSource).toBe('S5');
    expect(stack.undo()?.mermaidSource).toBe('S4');
    expect(stack.undo()?.mermaidSource).toBe('S3');
    expect(stack.canUndo()).toBe(false);
    expect(stack.undo()).toBeNull();
  });

  it('suppresses consecutive duplicate snapshots while preserving redo on identical re-render (R-02)', () => {
    const stack = createHistoryStack();
    const base = makeSnapshot('flowchart TD\n  A --> B', {
      timestamp: 100,
      source: 'code',
    });
    const duplicateFromCanvas = makeSnapshot('flowchart TD\n  A --> B', {
      timestamp: 999,
      source: 'canvas',
    });

    stack.push(base);
    stack.push(duplicateFromCanvas);
    expect(stack.size()).toBe(1);

    stack.push(makeSnapshot('flowchart TD\n  A --> B --> C'));
    expect(stack.size()).toBe(2);

    // Undo back to base; pushing an equivalent re-render of base must not wipe redo
    stack.undo();
    expect(stack.canRedo()).toBe(true);
    stack.push(duplicateFromCanvas);
    expect(stack.size()).toBe(2);
    expect(stack.canRedo()).toBe(true);

    // Distinct theme, animation, or simulation step must NOT be suppressed
    stack.push(makeSnapshot('flowchart TD\n  A --> B', { themeId: 'dark-neon' }));
    expect(stack.size()).toBe(2);
    expect(stack.canRedo()).toBe(false);
    expect(stack.current()?.themeId).toBe('dark-neon');
  });

  it('deep-clones and freezes snapshots so external mutations cannot corrupt history', () => {
    const stack = createHistoryStack();
    const mutableRules = [
      {
        id: 'r1',
        targetId: 'flowchart:edge:A->B',
        effect: 'flow' as const,
        durationMs: 1500,
        delayMs: 0,
        iterationCount: 'infinite' as const,
        enabled: true,
      },
    ];
    const mutableSteps = [
      {
        id: 'st1',
        order: 0,
        targetId: 'flowchart:node:A',
        effect: 'pulse' as const,
        durationMs: 1000,
        caption: 'First step',
      },
    ];

    const input: HistorySnapshot = {
      mermaidSource: 'flowchart TD\n  A --> B',
      diagramType: 'flowchart',
      themeId: 'clean-modern',
      animation: {
        autoRun: true,
        globalSpeed: 1,
        rules: mutableRules,
      },
      simulationSteps: mutableSteps,
      timestamp: 123,
      source: 'code',
    };

    stack.push(input);

    // Mutate original arrays after pushing
    const firstRule = mutableRules[0];
    const firstStep = mutableSteps[0];
    if (firstRule) {
      firstRule.durationMs = 9999;
    }
    if (firstStep) {
      firstStep.caption = 'Mutated externally';
    }

    const stored = stack.current();
    expect(stored?.animation.rules[0]?.durationMs).toBe(1500);
    expect(stored?.simulationSteps[0]?.caption).toBe('First step');
    expect(Object.isFrozen(stored)).toBe(true);

    stack.clear();
    expect(stack.size()).toBe(0);
    expect(stack.current()).toBeNull();
  });
});

describe('useDiagramStore & createDiagramStore (M1.2)', () => {
  it('commits only valid renders to history and never records invalid syntax (Rule 6)', () => {
    const store = createDiagramStore();
    const codeV1 = 'flowchart TD\n  A[One] --> B[Two]';
    const codeV2 = 'flowchart TD\n  A[One] --> B[Two] --> C[Three]';

    store.getState().setMermaidSource(codeV1, 'code');
    store.getState().commitValidRender(makeParsedDiagram(codeV1), 'code');

    expect(store.getState().canUndo).toBe(false);
    expect(store.getState().syntaxError).toBeNull();
    expect(store.getState().parsedDiagram?.rawSource).toBe(codeV1);

    store.getState().setMermaidSource(codeV2, 'code');
    store.getState().commitValidRender(makeParsedDiagram(codeV2), 'code');

    expect(store.getState().canUndo).toBe(true);
    expect(store.getState().parsedDiagram?.rawSource).toBe(codeV2);

    // Introduce invalid Mermaid syntax
    const brokenCode = 'flowchart TD\n  A --> ??? [[[';
    store.getState().setMermaidSource(brokenCode, 'code');
    store.getState().reportSyntaxError({
      message: 'Parse error on line 2',
      line: 2,
    });

    expect(store.getState().mermaidSource).toBe(brokenCode);
    expect(store.getState().rawMermaid).toBe(brokenCode);
    expect(store.getState().parsedDiagram).toBeNull();
    expect(store.getState().syntaxError?.message).toBe('Parse error on line 2');
    expect(store.getState().canUndo).toBe(true);

    // First undo must restore V2 (the last valid render), NOT skip back to V1!
    store.getState().undo();

    expect(store.getState().syntaxError).toBeNull();
    expect(store.getState().mermaidSource).toBe(codeV2);
    expect(store.getState().rawMermaid).toBe(codeV2);
    expect(store.getState().parsedDiagram?.rawSource).toBe(codeV2);
    expect(store.getState().lastUpdateSource).toBe('system');
    expect(store.getState().canUndo).toBe(true);

    // Second undo steps further back to V1
    store.getState().undo();

    expect(store.getState().mermaidSource).toBe(codeV1);
    expect(store.getState().rawMermaid).toBe(codeV1);
    expect(store.getState().parsedDiagram?.rawSource).toBe(codeV1);
    expect(store.getState().canUndo).toBe(false);
    expect(store.getState().canRedo).toBe(true);

    // Redo moves forward back to V2 (brokenCode was never recorded)
    store.getState().redo();
    expect(store.getState().mermaidSource).toBe(codeV2);
    expect(store.getState().canRedo).toBe(false);
  });

  it('enables canUndo and recovers via undoToLastValid even when only 1 valid render exists', () => {
    const store = createDiagramStore();

    // Before any valid snapshot exists, syntax error cannot undo
    store.getState().setMermaidSource('broken 0', 'code');
    store.getState().reportSyntaxError({ message: 'Initial syntax error' });
    expect(store.getState().canUndo).toBe(false);
    store.getState().undoToLastValid();
    expect(store.getState().syntaxError?.message).toBe('Initial syntax error');

    // Commit first valid render
    const validV1 = 'flowchart TD\n  Start --> End';
    store.getState().setMermaidSource(validV1, 'code');
    store.getState().commitValidRender(makeParsedDiagram(validV1), 'code');
    expect(store.getState().canUndo).toBe(false);

    // Break syntax after 1st valid render: canUndo must flip to true!
    store.getState().setMermaidSource('flowchart TD\n  Start -->', 'code');
    store.getState().reportSyntaxError({ message: 'Unexpected EOF' });
    expect(store.getState().canUndo).toBe(true);
    expect(store.getState().parsedDiagram).toBeNull();

    // Recover explicitly via undoToLastValid('code')
    store.getState().undoToLastValid('code');
    expect(store.getState().syntaxError).toBeNull();
    expect(store.getState().mermaidSource).toBe(validV1);
    expect(store.getState().rawMermaid).toBe(validV1);
    expect(store.getState().parsedDiagram?.rawSource).toBe(validV1);
    expect(store.getState().lastUpdateSource).toBe('code');
    expect(store.getState().canUndo).toBe(false);
  });

  it('enforces R-02 bidirectional sync safety: tracks lastUpdateSource, suppresses identical source churn, and syncs aliases', () => {
    const store = createDiagramStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    const code1 = 'flowchart TD\n  X --> Y';
    store.getState().setMermaidSource(code1, 'canvas');

    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getState().lastUpdateSource).toBe('canvas');
    expect(store.getState().mermaidSource).toBe(code1);
    expect(store.getState().rawMermaid).toBe(code1);

    // Identical setMermaidSource must be a strict no-op (no subscriber notification or source flip)
    store.getState().setMermaidSource(code1, 'code');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getState().lastUpdateSource).toBe('canvas');

    // Theme alias synchronization
    store.getState().commitValidRender(makeParsedDiagram(code1), 'canvas');
    store.getState().setActiveThemeId('dark-neon', 'system');
    expect(store.getState().activeThemeId).toBe('dark-neon');
    expect(store.getState().activeTheme).toBe('dark-neon');
    expect(store.getState().lastUpdateSource).toBe('system');

    unsubscribe();
  });

  it('supports undo/redo across theme, animation, and simulation step mutations without polluting history during syntax errors', () => {
    const store = createDiagramStore();
    const baseCode = 'flowchart TD\n  A --> B';
    store.getState().setMermaidSource(baseCode, 'code');
    store.getState().commitValidRender(makeParsedDiagram(baseCode), 'code');

    store.getState().setActiveThemeId('minimal-sketch', 'system');
    store.getState().setAutoRun(true, 'system');
    store.getState().upsertAnimationRule(
      {
        id: 'rule-1',
        targetId: 'flowchart:edge:A->B',
        effect: 'flow',
        durationMs: 1200,
        delayMs: 0,
        iterationCount: 'infinite',
        enabled: true,
      },
      'system',
    );
    store.getState().addSimulationStep(
      {
        id: 'step-1',
        targetId: 'flowchart:node:A',
        effect: 'pulse',
        durationMs: 1000,
        caption: 'Inspect A',
      },
      'system',
    );
    store.getState().addSimulationStep(
      {
        id: 'step-2',
        targetId: 'flowchart:node:B',
        effect: 'glow',
        durationMs: 1000,
        caption: 'Inspect B',
      },
      'system',
    );
    store.getState().reorderSimulationSteps(['step-2', 'step-1'], 'system');

    expect(store.getState().simulationSteps.map((s) => s.id)).toEqual([
      'step-2',
      'step-1',
    ]);
    expect(store.getState().simulationSteps.map((s) => s.order)).toEqual([
      0, 1,
    ]);

    // While in broken syntax state, auxiliary changes must NOT push broken mermaidSource to history
    store.getState().setMermaidSource('broken ---', 'code');
    store.getState().reportSyntaxError({ message: 'Broken' });
    store.getState().setGlobalAnimationSpeed(2, 'system');

    store.getState().undo();
    expect(store.getState().syntaxError).toBeNull();
    expect(store.getState().mermaidSource).toBe(baseCode);
    expect(store.getState().simulationSteps.map((s) => s.id)).toEqual([
      'step-2',
      'step-1',
    ]);

    // Step backward through reorder
    store.getState().undo();
    expect(store.getState().simulationSteps.map((s) => s.id)).toEqual([
      'step-1',
      'step-2',
    ]);
  });

  it('integrates optional StorageAdapter, DiagramAdapterRegistry, AI payload import, and R-04 customCSS validation', async () => {
    const storage = createInMemoryStorageAdapter();
    const adapters = createMockFlowchartAdapter();
    const store = createDiagramStore({ storage, adapters, maxHistory: 20 });

    await store.getState().initialize();
    expect(store.getState().isInitialized).toBe(true);
    expect(store.getState().parsedDiagram).not.toBeNull();

    // Canvas mutation via injected DiagramAdapterRegistry
    const mutationResult = store.getState().applyCanvasMutation({
      type: 'add-connected-node',
      fromZdId: 'flowchart:node:A',
      label: 'Next Step',
    });
    expect(mutationResult.ok).toBe(true);
    expect(store.getState().lastUpdateSource).toBe('canvas');
    expect(store.getState().mermaidSource).toContain('C[Next Step]');
    expect(store.getState().canUndo).toBe(true);

    // AI payload import with Zod normalization
    store.getState().importAIPayload(
      {
        schemaVersion: '1.0.0',
        title: 'AI Generated Flow',
        workspaceMode: 'structured',
        diagramType: 'flowchart',
        mermaidSource: 'flowchart TD\n  AI1 --> AI2',
        theme: 'dark-neon',
        animation: {
          autoRun: true,
          globalSpeed: 1.5,
          rules: [
            {
              targetId: 'flowchart:edge:AI1->AI2',
              effect: 'dash',
              durationMs: 1500,
              delayMs: 0,
              iterationCount: 'infinite',
              enabled: true,
            },
          ],
        },
        simulationSteps: [
          {
            targetId: 'flowchart:node:AI1',
            effect: 'highlight',
            durationMs: 900,
            caption: 'Start at AI1',
          },
        ],
      },
      'system',
    );

    expect(store.getState().title).toBe('AI Generated Flow');
    expect(store.getState().activeThemeId).toBe('dark-neon');
    expect(store.getState().activeTheme).toBe('dark-neon');
    expect(store.getState().animation.rules[0]?.id).toBe('anim-rule-1');
    expect(store.getState().simulationSteps[0]?.id).toBe('sim-step-1');

    // R-04 defense-in-depth: unsafe customCSS must be rejected by Zod
    expect(() =>
      store
        .getState()
        .updateActiveThemeCustomCss('</style><script>alert(1)</script>'),
    ).toThrow();

    store.getState().updateActiveThemeCustomCss('.node rect { opacity: 0.95; }');
    expect(store.getState().activeThemeId).toBe('dark-neon-custom');
    expect(store.getState().activeTheme).toBe('dark-neon-custom');

    // Persist and reload roundtrip via StorageAdapter
    await store.getState().saveCurrentDiagram();
    const savedId = store.getState().documentId;
    expect(store.getState().savedDiagrams).toHaveLength(1);

    await store.getState().createNewDiagram({ title: 'Second Doc' });
    expect(store.getState().title).toBe('Second Doc');

    await store.getState().openDiagram(savedId);
    expect(store.getState().title).toBe('AI Generated Flow');
    expect(store.getState().mermaidSource).toBe('flowchart TD\n  AI1 --> AI2');

    // Singleton store configuration smoke check
    configureDiagramStore({ storage, adapters, maxHistory: 25 });
    expect(useDiagramStore.getState().mermaidSource).toBeTruthy();
  });
});
