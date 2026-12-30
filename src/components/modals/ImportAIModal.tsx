import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  FileJson,
  FileText,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import { useProjectStore } from '@/app/store/useProjectStore';
import { useI18n } from '@/i18n';
import { defaultAdapterRegistry, extractMetadata } from '@/core/adapters';
import {
  copyLlmPromptTemplate,
} from '@/core/export/jsonExporter';
import { extractMermaidFromMarkdown } from '@/core/export/mdExporter';
import {
  AIImportPayloadSchema,
  DIAGRAM_SCHEMA_VERSION,
  type AIImportPayload,
  type ThemeDefinition,
} from '@/core/schema';

export interface ImportAIModalProps {
  readonly store?: BoundDiagramStore;
  readonly activeTheme?: ThemeDefinition;
}

type ImportMode = 'json' | 'markdown';

type ValidationOutcome =
  | { readonly state: 'empty' }
  | {
      readonly state: 'valid';
      readonly payload: AIImportPayload;
      readonly summary: {
        readonly title: string;
        readonly diagramType: string;
        readonly themeId: string;
        readonly animationRuleCount: number;
        readonly simulationStepCount: number;
      };
    }
  | {
      readonly state: 'invalid';
      readonly errors: readonly string[];
    };

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i.exec(trimmed);
  if (fenced && fenced[1] !== undefined) {
    return fenced[1].trim();
  }
  return trimmed;
}

function extractTitleFromMarkdown(raw: string): string | undefined {
  const headingMatch = /^\s*#\s+(.+?)\s*$/m.exec(raw);
  const candidate = headingMatch?.[1]?.trim();
  return candidate && candidate.length > 0 ? candidate.slice(0, 120) : undefined;
}

function validateImportText(
  rawText: string,
  mode: ImportMode,
  messages: {
    readonly jsonParseErrorPrefix: string;
    readonly mermaidSyntaxErrorPrefix: string;
    readonly linePrefix: string;
    readonly missingMermaidBlockError: string;
    readonly unsupportedDiagramHeaderError: string;
  },
): ValidationOutcome {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { state: 'empty' };
  }

  if (mode === 'json') {
    const cleanJson = stripJsonCodeFence(trimmed);
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(cleanJson) as unknown;
    } catch (error: unknown) {
      const msg =
        error instanceof Error ? error.message : 'Invalid JSON';
      return {
        state: 'invalid',
        errors: [`${messages.jsonParseErrorPrefix}: ${msg}`],
      };
    }

    const zodResult = AIImportPayloadSchema.safeParse(parsedJson);
    if (!zodResult.success) {
      const issues = zodResult.error.issues.slice(0, 5).map((issue) => {
        const path = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
        return `${path}${issue.message}`;
      });
      return { state: 'invalid', errors: issues };
    }

    const payload = zodResult.data;
    const adapter =
      defaultAdapterRegistry.get(payload.diagramType) ??
      defaultAdapterRegistry.detect(payload.mermaidSource);
    if (adapter) {
      const syntaxCheck = adapter.parse(payload.mermaidSource);
      if (!syntaxCheck.ok) {
        return {
          state: 'invalid',
          errors: [
            `${messages.mermaidSyntaxErrorPrefix}${
              syntaxCheck.error.line
                ? ` (${messages.linePrefix} ${syntaxCheck.error.line})`
                : ''
            }: ${syntaxCheck.error.message}`,
          ],
        };
      }
    }

    const resolvedThemeId =
      typeof payload.theme === 'string'
        ? payload.theme
        : payload.theme?.id ?? payload.themeId ?? 'clean-modern';

    return {
      state: 'valid',
      payload,
      summary: {
        title: payload.title ?? 'AI Imported Diagram',
        diagramType: payload.diagramType,
        themeId: resolvedThemeId,
        animationRuleCount: payload.animation.rules.length,
        simulationStepCount: payload.simulationSteps.length,
      },
    };
  }

  // Markdown / raw Mermaid import mode
  const mermaidBlock = extractMermaidFromMarkdown(trimmed);
  if (!mermaidBlock) {
    return {
      state: 'invalid',
      errors: [messages.missingMermaidBlockError],
    };
  }

  const adapter = defaultAdapterRegistry.detect(mermaidBlock);
  if (!adapter) {
    return {
      state: 'invalid',
      errors: [messages.unsupportedDiagramHeaderError],
    };
  }

  const parsedMermaid = adapter.parse(mermaidBlock);
  if (!parsedMermaid.ok) {
    return {
      state: 'invalid',
      errors: [
        `${messages.mermaidSyntaxErrorPrefix}${
          parsedMermaid.error.line
            ? ` (${messages.linePrefix} ${parsedMermaid.error.line})`
            : ''
        }: ${parsedMermaid.error.message}`,
      ],
    };
  }

  const embeddedMeta = extractMetadata(mermaidBlock);
  const extractedTitle = extractTitleFromMarkdown(trimmed);

  const candidatePayload = {
    schemaVersion: DIAGRAM_SCHEMA_VERSION,
    ...(extractedTitle ? { title: extractedTitle } : {}),
    workspaceMode: 'structured' as const,
    diagramType: adapter.type,
    mermaidSource: parsedMermaid.value.cleanSource || mermaidBlock,
    ...(embeddedMeta.themeId ? { themeId: embeddedMeta.themeId } : {}),
    ...(embeddedMeta.animation ? { animation: embeddedMeta.animation } : {}),
    ...(embeddedMeta.simulationSteps
      ? { simulationSteps: embeddedMeta.simulationSteps }
      : {}),
  };

  const zodResult = AIImportPayloadSchema.safeParse(candidatePayload);
  if (!zodResult.success) {
    const issues = zodResult.error.issues.slice(0, 5).map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
      return `${path}${issue.message}`;
    });
    return { state: 'invalid', errors: issues };
  }

  const payload = zodResult.data;
  return {
    state: 'valid',
    payload,
    summary: {
      title: payload.title ?? 'Markdown Imported Diagram',
      diagramType: payload.diagramType,
      themeId: payload.themeId ?? 'clean-modern',
      animationRuleCount: payload.animation.rules.length,
      simulationStepCount: payload.simulationSteps.length,
    },
  };
}

/**
 * Modal for importing AI-generated `.json` (`AIImportPayloadSchema`) or `.md` / Mermaid
 * diagrams with strict Zod validation (`R-04`) and one-click LLM prompt template copying (`M4.2`).
 */
export function ImportAIModal({
  store = useDiagramStore,
  activeTheme,
}: ImportAIModalProps) {
  const isOpen = store((s) => s.isImportModalOpen);
  const setImportModalOpen = store((s) => s.setImportModalOpen);
  const importAIPayload = store((s) => s.importAIPayload);
  const toDocument = store((s) => s.toDocument);
  const { t } = useI18n();
  const M = t.importModal;

  const [mode, setMode] = useState<ImportMode>('json');
  const [rawInput, setRawInput] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setImportModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, setImportModalOpen]);

  const validation = useMemo(
    () => validateImportText(rawInput, mode, M),
    [M, mode, rawInput],
  );

  if (!isOpen) {
    return null;
  }

  const handleClose = () => {
    setFileError(null);
    setImportModalOpen(false);
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    try {
      const text = await file.text();
      setFileError(null);
      if (file.name.toLowerCase().endsWith('.json')) {
        setMode('json');
      } else if (
        file.name.toLowerCase().endsWith('.md') ||
        file.name.toLowerCase().endsWith('.mmd')
      ) {
        setMode('markdown');
      }
      setRawInput(text);
    } catch {
      setFileError(M.fileReadError);
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await copyLlmPromptTemplate(toDocument(), activeTheme);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      setFileError(M.clipboardError);
    }
  };

  const handleImportSubmit = () => {
    if (validation.state !== 'valid') {
      return;
    }
    const currentThemeId =
      store.getState().activeThemeId === 'dark-neon'
        ? 'dark-neon'
        : 'clean-modern';
    const sanitizedPayload: AIImportPayload = {
      ...validation.payload,
      themeId: currentThemeId,
      theme: undefined,
    };
    const projectState = useProjectStore.getState();
    if (projectState.activeProject) {
      projectState.importDiagramIntoProject(sanitizedPayload);
      setImportModalOpen(false);
    } else {
      importAIPayload(sanitizedPayload, 'system');
    }
    setRawInput('');
    setFileError(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="zd-import-ai-modal-title"
      data-testid="import-ai-modal"
      onClick={handleClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700/90 bg-slate-900 text-slate-100 shadow-2xl"
      >
        {/* Header */}
        <header className="flex items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/40">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="zd-import-ai-modal-title"
                className="text-sm font-semibold text-slate-100"
              >
                {M.title}
              </h2>
              <p className="text-[11px] text-slate-400">
                {M.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label={M.closeAria}
            onClick={handleClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-5">
          {/* Format switcher + file upload + copy LLM prompt */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label={M.formatTabsAria}
              className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'json'}
                data-testid="import-tab-json"
                onClick={() => setMode('json')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  mode === 'json'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{M.jsonTab}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'markdown'}
                data-testid="import-tab-markdown"
                onClick={() => setMode('markdown')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  mode === 'markdown'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{M.markdownTab}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="copy-llm-prompt-btn"
                onClick={() => void handleCopyPrompt()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-950/40 px-2.5 py-1.5 text-xs font-medium text-indigo-200 transition hover:bg-indigo-950/80"
              >
                {copiedPrompt ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-emerald-300">{M.copied}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>{M.copyPrompt}</span>
                  </>
                )}
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.md,.mmd,.txt"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                data-testid="upload-import-file-btn"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
              >
                <Upload className="h-3.5 w-3.5 text-sky-400" />
                <span>{M.uploadFile}</span>
              </button>
            </div>
          </div>

          {/* Paste textarea */}
          <textarea
            data-testid="import-ai-textarea"
            aria-label={
              mode === 'json' ? M.jsonTextareaAria : M.markdownTextareaAria
            }
            rows={11}
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder={
              mode === 'json'
                ? '{\n  "schemaVersion": "1.0.0",\n  "diagramType": "flowchart",\n  "mermaidSource": "flowchart TD\\n  A[Start] --> B[End]",\n  "themeId": "dark-neon",\n  "simulationSteps": []\n}'
                : '```mermaid\nflowchart TD\n  A[Start] --> B[End]\n```'
            }
            className="w-full resize-y rounded-xl border border-slate-700/90 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100 placeholder:text-slate-600 focus:border-indigo-500 focus:outline-none"
          />

          {/* File error */}
          {fileError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{fileError}</span>
            </div>
          )}

          {/* Live Validation Feedback */}
          {validation.state === 'invalid' && (
            <div
              role="alert"
              data-testid="import-validation-error"
              className="flex flex-col gap-1 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200"
            >
              <div className="flex items-center gap-1.5 font-semibold text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{M.validationErrorTitle}</span>
              </div>
              <ul className="list-disc space-y-0.5 pl-5 text-[11px] text-rose-200/90">
                {validation.errors.map((errMsg, idx) => (
                  <li key={idx}>{errMsg}</li>
                ))}
              </ul>
            </div>
          )}

          {validation.state === 'valid' && (
            <div
              data-testid="import-validation-success"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-950/35 px-3.5 py-2.5 text-xs text-emerald-200"
            >
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  {M.validPrefix} <strong>{validation.summary.title}</strong>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-emerald-300/90">
                <span className="rounded bg-emerald-950/80 px-2 py-0.5">
                  {validation.summary.diagramType}
                </span>
                <span className="rounded bg-emerald-950/80 px-2 py-0.5">
                  {validation.summary.animationRuleCount} {M.effectSuffix}
                </span>
                <span className="rounded bg-emerald-950/80 px-2 py-0.5">
                  {validation.summary.simulationStepCount} {M.stepSuffix}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="flex items-center justify-end gap-2 border-t border-slate-800 bg-slate-950/50 px-5 py-3">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
          >
            {M.cancel}
          </button>
          <button
            type="button"
            data-testid="import-ai-submit-btn"
            disabled={validation.state !== 'valid'}
            onClick={handleImportSubmit}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{M.submit}</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
