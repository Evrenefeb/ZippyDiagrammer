import { useCallback, useEffect, useRef, useState } from 'react';
import { Compartment, EditorState } from '@codemirror/state';
import { EditorView, type ViewUpdate } from '@codemirror/view';
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  Eye,
  EyeOff,
  Loader2,
  Moon,
  Sun,
} from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import {
  extractMetadataBlock,
  mergeMetadataBlock,
} from './code/metadataComments';
import {
  createMermaidExtensions,
  externalSyncAnnotation,
  getEditorThemeExtension,
  resolveDefaultEditorTheme,
  type EditorThemeMode,
} from './code/mermaidExtension';

export interface CodeEditorPanelProps {
  readonly store?: BoundDiagramStore;
  readonly debounceMs?: number;
  readonly className?: string;
}

const DEFAULT_DEBOUNCE_MS = 250;

export function CodeEditorPanel({
  store = useDiagramStore,
  debounceMs = DEFAULT_DEBOUNCE_MS,
  className = '',
}: CodeEditorPanelProps) {
  const mermaidSource = store((state) => state.mermaidSource);
  const hideMetadataComments = store((state) => state.hideMetadataComments);
  const syntaxError = store((state) => state.syntaxError);
  const activeThemeId = store((state) => state.activeThemeId);
  const setHideMetadataComments = store(
    (state) => state.setHideMetadataComments,
  );

  const [themeOverride, setThemeOverride] = useState<EditorThemeMode | null>(
    null,
  );
  const [isDirty, setIsDirty] = useState(false);

  const initialExtracted = extractMetadataBlock(mermaidSource);
  const [lineCount, setLineCount] = useState(() => {
    const initialText = hideMetadataComments
      ? initialExtracted.visibleSource
      : mermaidSource;
    return initialText.length === 0 ? 1 : initialText.split(/\r?\n/).length;
  });

  const metadataCount = initialExtracted.metadataLines.length;
  const effectiveTheme: EditorThemeMode =
    themeOverride ?? resolveDefaultEditorTheme(activeThemeId);
  const isDark = effectiveTheme === 'dark';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const themeCompartmentRef = useRef<Compartment>(new Compartment());
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const storeRef = useRef<BoundDiagramStore>(store);
  const debounceMsRef = useRef<number>(debounceMs);
  const hideMetaRef = useRef<boolean>(hideMetadataComments);
  const hiddenMetaLinesRef = useRef<string[]>(initialExtracted.metadataLines);
  const lastSentSourceRef = useRef<string | null>(null);
  const prevHideMetaRef = useRef<boolean>(hideMetadataComments);
  const initialSourceRef = useRef<string>(
    hideMetadataComments ? initialExtracted.visibleSource : mermaidSource,
  );
  const initialThemeRef = useRef<EditorThemeMode>(effectiveTheme);

  useEffect(() => {
    storeRef.current = store;
  }, [store]);

  useEffect(() => {
    debounceMsRef.current = debounceMs;
  }, [debounceMs]);

  useEffect(() => {
    hideMetaRef.current = hideMetadataComments;
  }, [hideMetadataComments]);

  const cancelPendingCommit = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const commitCurrentDoc = useCallback(() => {
    cancelPendingCommit();
    const view = viewRef.current;
    if (!view) {
      setIsDirty(false);
      return;
    }

    const currentVisible = view.state.doc.toString();
    const nextFullSource =
      hideMetaRef.current && hiddenMetaLinesRef.current.length > 0
        ? mergeMetadataBlock(currentVisible, hiddenMetaLinesRef.current)
        : currentVisible;

    lastSentSourceRef.current = nextFullSource;
    storeRef.current.getState().setMermaidSource(nextFullSource, 'code');
    setIsDirty(false);
  }, [cancelPendingCommit]);

  // Mount CodeMirror 6 view once and dispose cleanly on unmount.
  useEffect(() => {
    const host = containerRef.current;
    if (!host) {
      return;
    }

    const handleViewUpdate = (update: ViewUpdate) => {
      if (!update.docChanged) {
        return;
      }

      const isExternalSync = update.transactions.some(
        (tr) => tr.annotation(externalSyncAnnotation) === true,
      );
      if (isExternalSync) {
        return;
      }

      setLineCount(update.state.doc.lines);
      setIsDirty(true);

      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        const activeView = viewRef.current;
        if (!activeView) {
          return;
        }

        const visibleDoc = activeView.state.doc.toString();
        const nextFullMermaid =
          hideMetaRef.current && hiddenMetaLinesRef.current.length > 0
            ? mergeMetadataBlock(visibleDoc, hiddenMetaLinesRef.current)
            : visibleDoc;

        lastSentSourceRef.current = nextFullMermaid;
        storeRef.current.getState().setMermaidSource(nextFullMermaid, 'code');
        setIsDirty(false);
      }, debounceMsRef.current);
    };

    const state = EditorState.create({
      doc: initialSourceRef.current,
      extensions: createMermaidExtensions({
        themeCompartment: themeCompartmentRef.current,
        themeMode: initialThemeRef.current,
        onUpdate: handleViewUpdate,
        placeholderText: 'flowchart TD\n  A[Start] --> B[End]',
      }),
    });

    const view = new EditorView({
      state,
      parent: host,
    });
    viewRef.current = view;

    return () => {
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  // Reconfigure dark/light theme compartment without recreating EditorView.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }

    view.dispatch({
      effects: themeCompartmentRef.current.reconfigure(
        getEditorThemeExtension(effectiveTheme),
      ),
    });
  }, [effectiveTheme]);

  // Bidirectional store -> editor synchronization (`R-02`).
  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }

    const extracted = extractMetadataBlock(mermaidSource);
    hiddenMetaLinesRef.current = extracted.metadataLines;

    const desiredVisibleText = hideMetadataComments
      ? extracted.visibleSource
      : mermaidSource;
    const hideModeChanged = prevHideMetaRef.current !== hideMetadataComments;
    prevHideMetaRef.current = hideMetadataComments;

    // Skip echoing our own debounced `'code'` update back into the document.
    if (!hideModeChanged && mermaidSource === lastSentSourceRef.current) {
      return;
    }

    lastSentSourceRef.current = null;
    cancelPendingCommit();
    setIsDirty(false);

    if (desiredVisibleText !== view.state.doc.toString()) {
      view.dispatch({
        changes: {
          from: 0,
          to: view.state.doc.length,
          insert: desiredVisibleText,
        },
        annotations: externalSyncAnnotation.of(true),
      });
      setLineCount(view.state.doc.lines);
    }
  }, [mermaidSource, hideMetadataComments, cancelPendingCommit]);

  const handleToggleMetadata = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      commitCurrentDoc();
    }
    setHideMetadataComments(!hideMetadataComments);
  }, [commitCurrentDoc, hideMetadataComments, setHideMetadataComments]);

  const handleToggleTheme = useCallback(() => {
    setThemeOverride((prev) => {
      const current = prev ?? resolveDefaultEditorTheme(activeThemeId);
      return current === 'dark' ? 'light' : 'dark';
    });
  }, [activeThemeId]);

  const statusTone =
    syntaxError !== null
      ? isDark
        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
        : 'bg-rose-50 text-rose-700 border-rose-200'
      : isDirty
        ? isDark
          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
          : 'bg-amber-50 text-amber-700 border-amber-200'
        : isDark
          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
          : 'bg-emerald-50 text-emerald-700 border-emerald-200';

  const statusLabel =
    syntaxError !== null ? 'Hata' : isDirty ? 'Yazılıyor...' : 'Senkron';

  return (
    <section
      aria-label="Mermaid kod editörü"
      data-editor-theme={effectiveTheme}
      className={[
        'flex h-full min-h-0 flex-col overflow-hidden border-r',
        isDark
          ? 'border-slate-800 bg-[#0b1120] text-slate-200'
          : 'border-slate-200 bg-white text-slate-800',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <header
        className={[
          'flex shrink-0 items-center justify-between gap-2 border-b px-3 py-2',
          isDark
            ? 'border-slate-800 bg-slate-900/90'
            : 'border-slate-200 bg-slate-50',
        ].join(' ')}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={[
              'inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide',
              isDark ? 'text-slate-100' : 'text-slate-800',
            ].join(' ')}
          >
            <Code2 className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
            <span>Mermaid</span>
          </span>

          <span
            role="status"
            aria-live="polite"
            className={[
              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-none',
              statusTone,
            ].join(' ')}
          >
            {syntaxError !== null ? (
              <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
            ) : isDirty ? (
              <Loader2
                className="h-3 w-3 shrink-0 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
            )}
            <span>{statusLabel}</span>
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span
            className={[
              'tabular-nums text-[11px]',
              isDark ? 'text-slate-400' : 'text-slate-500',
            ].join(' ')}
            aria-label={`Toplam ${lineCount} satır`}
          >
            {lineCount} satır
          </span>

          <button
            type="button"
            onClick={handleToggleMetadata}
            aria-pressed={hideMetadataComments}
            aria-label={
              hideMetadataComments
                ? '%% metadata yorumlarını göster'
                : '%% metadata yorumlarını gizle'
            }
            title={
              hideMetadataComments
                ? '%% metadata yorumlarını göster (gizliyken korunur)'
                : '%% metadata yorumlarını gizle'
            }
            className={[
              'inline-flex items-center gap-1 rounded-md border px-1.5 py-1 text-[11px] font-mono font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500',
              hideMetadataComments
                ? isDark
                  ? 'border-sky-500/40 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
                  : 'border-sky-300 bg-sky-50 text-sky-700 hover:bg-sky-100'
                : isDark
                  ? 'border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100',
            ].join(' ')}
          >
            {hideMetadataComments ? (
              <EyeOff className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Eye className="h-3 w-3" aria-hidden="true" />
            )}
            <span>%%</span>
            {hideMetadataComments && metadataCount > 0 && (
              <span
                className={[
                  'ml-0.5 rounded px-1 py-0 text-[10px] font-sans font-semibold tabular-nums leading-4',
                  isDark
                    ? 'bg-sky-400/20 text-sky-200'
                    : 'bg-sky-200/70 text-sky-800',
                ].join(' ')}
                aria-label={`${metadataCount} gizli metadata satırı`}
              >
                {metadataCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={
              isDark ? 'Açık editör temasına geç' : 'Koyu editör temasına geç'
            }
            title={
              isDark ? 'Açık editör teması' : 'Koyu editör teması'
            }
            className={[
              'inline-flex h-6 w-6 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500',
              isDark
                ? 'border-slate-700 bg-slate-800/80 text-amber-300 hover:bg-slate-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100',
            ].join(' ')}
          >
            {isDark ? (
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      <div
        ref={containerRef}
        className="min-h-0 flex-1 overflow-hidden"
        data-testid="code-editor-container"
      />
    </section>
  );
}
