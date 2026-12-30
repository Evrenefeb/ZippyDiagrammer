import { AlertTriangle, RotateCcw } from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import { useI18n } from '@/i18n';

export interface SyntaxErrorBannerProps {
  readonly store?: BoundDiagramStore;
  readonly className?: string;
}

export function SyntaxErrorBanner({
  store = useDiagramStore,
  className,
}: SyntaxErrorBannerProps) {
  const syntaxError = store((state) => state.syntaxError);
  const canUndo = store((state) => state.canUndo);
  const undoToLastValid = store((state) => state.undoToLastValid);
  const { t } = useI18n();

  if (syntaxError === null) {
    return null;
  }

  const lineBadgeText =
    syntaxError.line !== undefined
      ? syntaxError.column !== undefined
        ? `${t.syntaxError.lineLabel} ${syntaxError.line}, ${t.syntaxError.columnLabel} ${syntaxError.column}`
        : `${t.syntaxError.lineLabel} ${syntaxError.line}`
      : null;

  const containerClassName = [
    'flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-400 bg-red-50 px-4 py-3 text-red-950 shadow-sm',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      role="alert"
      aria-live="assertive"
      data-testid="syntax-error-banner"
      className={containerClassName}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-red-600 text-white">
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold leading-5 text-red-950">
              {t.syntaxError.heading}
            </h2>
            {lineBadgeText !== null && (
              <span
                data-testid="syntax-error-line-badge"
                className="inline-flex items-center rounded-md border border-red-300 bg-red-100 px-2 py-0.5 font-mono text-xs font-medium text-red-900"
              >
                {lineBadgeText}
              </span>
            )}
          </div>
          <p className="mt-0.5 break-words text-xs leading-5 text-red-800">
            {syntaxError.message}
          </p>
        </div>
      </div>

      <button
        type="button"
        disabled={!canUndo}
        onClick={() => undoToLastValid('system')}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-red-300 disabled:text-red-50"
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{t.syntaxError.undoButton}</span>
      </button>
    </div>
  );
}
