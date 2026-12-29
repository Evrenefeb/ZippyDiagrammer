import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Info,
  Keyboard,
  X,
  Zap,
} from 'lucide-react';
import { KEYBOARD_SHORTCUT_GROUPS, TOP_BAR_LABELS } from './menuLabels';

export type HelpModalKind = 'shortcuts' | 'mermaid-guide' | 'about' | null;

export interface HelpModalsProps {
  readonly activeModal: HelpModalKind;
  readonly onClose: () => void;
}

const MERMAID_SNIPPETS: readonly {
  readonly title: string;
  readonly code: string;
}[] = [
  {
    title: 'Flowchart — Düğüm Şekilleri & Oklar',
    code: [
      'flowchart TD',
      '  A[İşlem] --> B{Karar?}',
      '  B -->|Evet| C([Başarı])',
      '  B -.->|Hayır| D[(Hata Log)]',
    ].join('\n'),
  },
  {
    title: 'Sequence — Katılımcılar & Mesajlar',
    code: [
      'sequenceDiagram',
      '  participant U as Kullanıcı',
      '  participant S as Sunucu',
      '  U->>S: İstek Gönder',
      '  S-->>U: Yanıt Dön',
    ].join('\n'),
  },
];

export function HelpModals({ activeModal, onClose }: HelpModalsProps) {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!activeModal) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeModal, onClose]);

  if (!activeModal) {
    return null;
  }

  const handleCopySnippet = (code: string, idx: number) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(code);
    }
    setCopiedIdx(idx);
    window.setTimeout(() => setCopiedIdx(null), 1500);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            {activeModal === 'shortcuts' && (
              <>
                <Keyboard className="h-4 w-4 text-sky-400" />
                <h2 className="text-sm font-semibold">
                  {TOP_BAR_LABELS.help.shortcuts}
                </h2>
              </>
            )}
            {activeModal === 'mermaid-guide' && (
              <>
                <BookOpen className="h-4 w-4 text-indigo-400" />
                <h2 className="text-sm font-semibold">
                  {TOP_BAR_LABELS.help.mermaidGuide}
                </h2>
              </>
            )}
            {activeModal === 'about' && (
              <>
                <Info className="h-4 w-4 text-emerald-400" />
                <h2 className="text-sm font-semibold">
                  {TOP_BAR_LABELS.help.about}
                </h2>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5">
          {activeModal === 'shortcuts' && (
            <div className="grid gap-4 sm:grid-cols-2">
              {KEYBOARD_SHORTCUT_GROUPS.map((group) => (
                <div
                  key={group.title}
                  className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5"
                >
                  <h3 className="mb-2.5 text-xs font-semibold tracking-wider text-sky-300 uppercase">
                    {group.title}
                  </h3>
                  <ul className="space-y-2">
                    {group.items.map((item) => (
                      <li
                        key={item.keys}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-slate-300">{item.description}</span>
                        <kbd className="shrink-0 rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-200">
                          {item.keys}
                        </kbd>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {activeModal === 'mermaid-guide' && (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-slate-300">
                Zippy Diagrammer, standart Mermaid sözdizimini canlı olarak görselleştirir
                ve deterministik <code className="rounded bg-slate-800 px-1 py-0.5 text-sky-300">data-zd-id</code>{' '}
                kimlikleriyle animasyon ve adım adım simülasyon bağlar.
              </p>
              {MERMAID_SNIPPETS.map((snippet, idx) => (
                <div
                  key={snippet.title}
                  className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950"
                >
                  <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
                    <span className="text-xs font-medium text-slate-200">
                      {snippet.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopySnippet(snippet.code, idx)}
                      className="flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-slate-700"
                    >
                      {copiedIdx === idx ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          <span>Kopyalandı</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3 text-slate-400" />
                          <span>Kopyala</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-sky-200">
                    {snippet.code}
                  </pre>
                </div>
              ))}
            </div>
          )}

          {activeModal === 'about' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-md">
                  <Zap className="h-5 w-5" />
                </span>
                <div>
                  <div className="text-base font-semibold text-slate-100">
                    Zippy Diagrammer
                  </div>
                  <div className="text-xs text-slate-400">
                    Sürüm v0.5.0 · MIT Lisansı · Local-First
                  </div>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-slate-300">
                Mermaid tabanlı, canlı kod + görsel tuval hibrit editörü. Otomatik
                animasyonlar, adım adım simülasyonlar, özelleştirilebilir temalar,
                yapay zeka dostu <code className="text-sky-300">.json</code> /{' '}
                <code className="text-sky-300">.md</code> ve Obsidian uyumlu{' '}
                <code className="text-sky-300">&lt;script&gt;</code> içermeyen{' '}
                <code className="text-sky-300">.svg</code> dışa aktarma desteği sunar.
              </p>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-[11px] text-slate-400">
                Tüm verileriniz yalnızca tarayıcınızın yerel depolamasında saklanır;
                harici sunucu veya bulut bağlantısı kullanılmaz.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export interface ConfirmActionState {
  readonly title: string;
  readonly message: string;
  readonly onConfirm: () => void | Promise<void>;
}

export function ConfirmActionDialog({
  pending,
  onCancel,
}: {
  readonly pending: ConfirmActionState | null;
  readonly onCancel: () => void;
}) {
  useEffect(() => {
    if (!pending) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pending, onCancel]);

  if (!pending) {
    return null;
  }

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="zd-confirm-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="zd-confirm-title" className="text-sm font-semibold text-slate-100">
              {pending.title}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              {pending.message}
            </p>
          </div>
        </div>
        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
          >
            {TOP_BAR_LABELS.confirm.cancel}
          </button>
          <button
            type="button"
            onClick={() => {
              const fn = pending.onConfirm;
              onCancel();
              void fn();
            }}
            className="rounded-md bg-rose-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-rose-500"
          >
            {TOP_BAR_LABELS.confirm.confirm}
          </button>
        </div>
      </div>
    </div>
  );
}
