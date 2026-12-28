import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Palette,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import { CANVAS_SCOPE_CLASS } from '@/core/contracts';
import {
  SafeCustomCssSchema,
  type LineStyle,
  type ThemeDefinition,
  type ThemeTokens,
} from '@/core/schema';
import {
  getBuiltInPresets,
  parseThemeJson,
  resolveThemeDefinition,
  scopeCustomCss,
} from '@/engine/themes';

export interface ThemeEditorPanelProps {
  readonly store?: BoundDiagramStore;
  readonly className?: string;
}

type ColorTokenKey =
  | 'canvasBackground'
  | 'nodeBackground'
  | 'nodeBorderColor'
  | 'nodeTextColor'
  | 'edgeColor'
  | 'accentColor';

interface ColorControlConfig {
  readonly key: ColorTokenKey;
  readonly label: string;
}

const COLOR_CONTROLS: readonly ColorControlConfig[] = [
  { key: 'canvasBackground', label: 'Arka Plan' },
  { key: 'nodeBackground', label: 'Düğüm Dolgu' },
  { key: 'nodeBorderColor', label: 'Düğüm Kenarlık' },
  { key: 'nodeTextColor', label: 'Metin' },
  { key: 'edgeColor', label: 'Ok Rengi' },
  { key: 'accentColor', label: 'Vurgu' },
];

interface LineStyleOption {
  readonly value: LineStyle;
  readonly label: string;
  readonly dashArray: string;
}

const LINE_STYLE_OPTIONS: readonly LineStyleOption[] = [
  { value: 'solid', label: 'Solid', dashArray: 'none' },
  { value: 'dashed', label: 'Dashed', dashArray: '6 3' },
  { value: 'dotted', label: 'Dotted', dashArray: '2 3' },
];

function toColorInputHex(color: string): string {
  const trimmed = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  const shortMatch = /^#([0-9a-fA-F]{3})$/.exec(trimmed);
  if (shortMatch && shortMatch[1]) {
    const [r, g, b] = shortMatch[1];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return '#000000';
}

function validateCustomCssLive(rawCss: string): string | null {
  const schemaResult = SafeCustomCssSchema.safeParse(rawCss);
  if (!schemaResult.success) {
    return (
      schemaResult.error.issues[0]?.message ??
      'Custom CSS contains disallowed or unsafe directives (<script>, </style>, @import, javascript:, or expression).'
    );
  }
  try {
    scopeCustomCss(schemaResult.data, `.${CANVAS_SCOPE_CLASS}`);
    return null;
  } catch (cause) {
    return cause instanceof Error
      ? cause.message
      : 'Custom CSS could not be safely scoped.';
  }
}

async function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error('Dosya okunamadı.'));
    };
    reader.readAsText(file);
  });
}

function downloadThemeJson(theme: ThemeDefinition): void {
  const safeFilename = `${theme.id.replace(/[^a-zA-Z0-9_-]/g, '_') || 'theme'}.theme.json`;
  const payload = JSON.stringify(theme, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeFilename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function ThemeSwatchStrip({ tokens }: { readonly tokens: ThemeTokens }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      <span
        className="h-3.5 w-3.5 rounded-sm border border-slate-400/40"
        style={{ backgroundColor: tokens.canvasBackground }}
      />
      <span
        className="h-3.5 w-3.5 rounded-sm border border-slate-400/40"
        style={{ backgroundColor: tokens.nodeBackground }}
      />
      <span
        className="h-3.5 w-3.5 rounded-sm border border-slate-400/40"
        style={{ backgroundColor: tokens.nodeBorderColor }}
      />
      <span
        className="h-3.5 w-3.5 rounded-sm border border-slate-400/40"
        style={{ backgroundColor: tokens.accentColor }}
      />
    </span>
  );
}

export function ThemeEditorPanel({
  store,
  className = '',
}: ThemeEditorPanelProps) {
  const boundStore = store ?? useDiagramStore;
  const activeThemeId = boundStore((s) => s.activeThemeId);
  const customThemes = boundStore((s) => s.customThemes);
  const setActiveThemeId = boundStore((s) => s.setActiveThemeId);
  const upsertCustomTheme = boundStore((s) => s.upsertCustomTheme);
  const deleteCustomTheme = boundStore((s) => s.deleteCustomTheme);
  const updateActiveThemeTokens = boundStore((s) => s.updateActiveThemeTokens);
  const updateActiveThemeCustomCss = boundStore(
    (s) => s.updateActiveThemeCustomCss,
  );

  const builtInPresets = getBuiltInPresets();
  const activeTheme = resolveThemeDefinition(activeThemeId, customThemes);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const customCssPanelId = useId();
  const customCssTextareaId = useId();

  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [isCustomCssOpen, setIsCustomCssOpen] = useState(false);
  const [draftCss, setDraftCss] = useState<string>(activeTheme.customCSS);
  const [cssAppliedNotice, setCssAppliedNotice] = useState<string | null>(null);
  const lastAppliedCssRef = useRef<string | null>(null);

  useEffect(() => {
    setDraftCss(activeTheme.customCSS);
    if (lastAppliedCssRef.current === activeTheme.customCSS) {
      lastAppliedCssRef.current = null;
      return;
    }
    setCssAppliedNotice(null);
  }, [activeTheme.id, activeTheme.customCSS]);

  const liveCssError = validateCustomCssLive(draftCss);

  const handleTokenPatch = (patch: Partial<ThemeTokens>) => {
    updateActiveThemeTokens(patch, 'system');
  };

  const handleExport = () => {
    downloadThemeJson(activeTheme);
  };

  const handleImportClick = () => {
    setImportError(null);
    setImportSuccess(null);
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    setImportError(null);
    setImportSuccess(null);

    try {
      const rawText = await readFileAsText(file);
      const parsed = parseThemeJson(rawText);
      if (!parsed.ok) {
        setImportError(parsed.error.message);
        return;
      }

      const importedTheme: ThemeDefinition = {
        ...parsed.value,
        isBuiltIn: false,
      };
      await upsertCustomTheme(importedTheme);
      setActiveThemeId(importedTheme.id, 'system');
      setImportSuccess(`"${importedTheme.name}" teması içe aktarıldı.`);
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : 'Tema içe aktarılamadı.';
      setImportError(message);
    }
  };

  const handleApplyCustomCss = () => {
    if (liveCssError !== null) {
      return;
    }
    try {
      lastAppliedCssRef.current = draftCss;
      updateActiveThemeCustomCss(draftCss, 'system');
      setCssAppliedNotice(
        `Özel CSS uygulandı ve .${CANVAS_SCOPE_CLASS} kapsamına alındı.`,
      );
    } catch (cause) {
      lastAppliedCssRef.current = null;
      setCssAppliedNotice(null);
      setImportError(
        cause instanceof Error ? cause.message : 'Özel CSS uygulanamadı.',
      );
    }
  };

  return (
    <section
      aria-label="Theme Editor"
      data-testid="theme-editor-panel"
      className={`flex h-full flex-col gap-5 overflow-y-auto bg-slate-950 p-4 text-slate-100 ${className}`.trim()}
    >
      {/* Header & JSON import/export */}
      <header className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Palette className="h-4 w-4 text-sky-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold tracking-tight text-slate-100">
            Tema Editörü
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.theme.json"
            className="hidden"
            data-testid="theme-import-input"
            aria-label="Import theme JSON file"
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={handleImportClick}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>İçe Aktar</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Dışa Aktar</span>
          </button>
        </div>
      </header>

      {importError && (
        <div
          role="alert"
          data-testid="theme-import-error"
          className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-950/60 p-2.5 text-xs text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <span className="leading-relaxed">{importError}</span>
        </div>
      )}

      {importSuccess && !importError && (
        <div
          role="status"
          data-testid="theme-import-success"
          className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/50 p-2.5 text-xs text-emerald-200"
        >
          <Check className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <span>{importSuccess}</span>
        </div>
      )}

      {/* Built-in Presets */}
      <div className="space-y-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Hazır Temalar
        </h3>
        <div className="grid grid-cols-1 gap-2">
          {builtInPresets.map((preset) => {
            const isActive = activeThemeId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isActive}
                data-testid={`theme-preset-${preset.id}`}
                onClick={() => {
                  setImportError(null);
                  setActiveThemeId(preset.id, 'system');
                }}
                className={`group flex flex-col gap-1.5 rounded-lg border p-2.5 text-left transition ${
                  isActive
                    ? 'border-sky-500 bg-sky-500/10 ring-1 ring-sky-500/40'
                    : 'border-slate-800 bg-slate-900/70 hover:border-slate-600 hover:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-100">
                      {preset.name}
                    </span>
                    {isActive && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
                        <Check className="h-2.5 w-2.5" aria-hidden="true" />
                        Aktif
                      </span>
                    )}
                  </div>
                  <ThemeSwatchStrip tokens={preset.tokens} />
                </div>
                {preset.description && (
                  <span className="text-[11px] leading-snug text-slate-400">
                    {preset.description}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Saved Themes */}
      {customThemes.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Özel Temalar
          </h3>
          <div className="flex flex-col gap-1.5">
            {customThemes.map((theme) => {
              const isActive = activeThemeId === theme.id;
              return (
                <div
                  key={theme.id}
                  data-testid={`custom-theme-${theme.id}`}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition ${
                    isActive
                      ? 'border-sky-500 bg-sky-500/10'
                      : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setActiveThemeId(theme.id, 'system')}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <ThemeSwatchStrip tokens={theme.tokens} />
                    <span className="truncate text-xs font-medium text-slate-100">
                      {theme.name}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`${theme.name} temasını sil`}
                    data-testid={`delete-custom-theme-${theme.id}`}
                    onClick={() => {
                      void deleteCustomTheme(theme.id);
                    }}
                    className="rounded p-1 text-slate-400 transition hover:bg-rose-950/70 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Color Token Pickers */}
      <div className="space-y-2.5 border-t border-slate-800 pt-4">
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Renk Tokenları
          </h3>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {COLOR_CONTROLS.map(({ key, label }) => {
            const currentValue = activeTheme.tokens[key];
            const inputId = `zd-color-${key}`;
            return (
              <label
                key={key}
                htmlFor={inputId}
                className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-slate-800 bg-slate-900/70 px-2.5 py-2 transition hover:border-slate-700"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[11px] font-medium text-slate-200">
                    {label}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {currentValue}
                  </span>
                </span>
                <input
                  id={inputId}
                  type="color"
                  aria-label={label}
                  data-testid={`color-picker-${key}`}
                  value={toColorInputHex(currentValue)}
                  onChange={(event) => {
                    handleTokenPatch({ [key]: event.target.value });
                  }}
                  className="h-6 w-7 shrink-0 cursor-pointer rounded border border-slate-600 bg-transparent p-0"
                />
              </label>
            );
          })}
        </div>
      </div>

      {/* Geometry & Stroke Controls */}
      <div className="space-y-3 border-t border-slate-800 pt-4">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Geometri & Çizgi
        </h3>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="zd-slider-border-radius" className="text-slate-300">
              Köşe Yarıçapı
            </label>
            <span className="font-mono text-[11px] text-slate-400">
              {activeTheme.tokens.borderRadius}px
            </span>
          </div>
          <input
            id="zd-slider-border-radius"
            type="range"
            min={0}
            max={32}
            step={1}
            aria-label="Köşe Yarıçapı"
            data-testid="slider-border-radius"
            value={activeTheme.tokens.borderRadius}
            onChange={(event) => {
              handleTokenPatch({ borderRadius: Number(event.target.value) });
            }}
            className="w-full accent-sky-500"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="zd-slider-border-width" className="text-slate-300">
              Kenarlık Kalınlığı
            </label>
            <span className="font-mono text-[11px] text-slate-400">
              {activeTheme.tokens.borderWidth}px
            </span>
          </div>
          <input
            id="zd-slider-border-width"
            type="range"
            min={0.5}
            max={8}
            step={0.5}
            aria-label="Kenarlık Kalınlığı"
            data-testid="slider-border-width"
            value={activeTheme.tokens.borderWidth}
            onChange={(event) => {
              handleTokenPatch({ borderWidth: Number(event.target.value) });
            }}
            className="w-full accent-sky-500"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="zd-slider-font-size" className="text-slate-300">
              Yazı Boyutu
            </label>
            <span className="font-mono text-[11px] text-slate-400">
              {activeTheme.tokens.fontSize}px
            </span>
          </div>
          <input
            id="zd-slider-font-size"
            type="range"
            min={10}
            max={32}
            step={1}
            aria-label="Yazı Boyutu"
            data-testid="slider-font-size"
            value={activeTheme.tokens.fontSize}
            onChange={(event) => {
              handleTokenPatch({ fontSize: Number(event.target.value) });
            }}
            className="w-full accent-sky-500"
          />
        </div>

        <div className="space-y-1.5 pt-1">
          <span className="block text-xs text-slate-300">Çizgi Stili</span>
          <div
            role="group"
            aria-label="Çizgi Stili"
            className="grid grid-cols-3 gap-1.5"
          >
            {LINE_STYLE_OPTIONS.map((option) => {
              const isSelected = activeTheme.tokens.lineStyle === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isSelected}
                  data-testid={`line-style-${option.value}`}
                  onClick={() => handleTokenPatch({ lineStyle: option.value })}
                  className={`flex flex-col items-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium transition ${
                    isSelected
                      ? 'border-sky-500 bg-sky-500/15 text-sky-200'
                      : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <svg
                    width="34"
                    height="6"
                    viewBox="0 0 34 6"
                    aria-hidden="true"
                    className="overflow-visible"
                  >
                    <line
                      x1="0"
                      y1="3"
                      x2="34"
                      y2="3"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeDasharray={
                        option.dashArray === 'none' ? undefined : option.dashArray
                      }
                    />
                  </svg>
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Advanced Custom CSS Accordion (collapsed by default) */}
      <div className="border-t border-slate-800 pt-4">
        <button
          type="button"
          aria-expanded={isCustomCssOpen}
          aria-controls={customCssPanelId}
          data-testid="advanced-custom-css-toggle"
          onClick={() => setIsCustomCssOpen((open) => !open)}
          className="flex w-full items-center justify-between rounded-md border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-900"
        >
          <span className="flex items-center gap-2">
            {isCustomCssOpen ? (
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            )}
            <span>Advanced Custom CSS</span>
          </span>
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
        </button>

        {isCustomCssOpen && (
          <div
            id={customCssPanelId}
            data-testid="advanced-custom-css-panel"
            className="mt-2 space-y-2.5 rounded-md border border-slate-800 bg-slate-900/50 p-3"
          >
            <p className="text-[11px] leading-relaxed text-slate-400">
              Güvenlik (R-04): Özel CSS yalnızca{' '}
              <code className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[10px] text-sky-300">
                .{CANVAS_SCOPE_CLASS}
              </code>{' '}
              tuval kapsayıcısına uygulanır; <code className="font-mono text-[10px]">body</code>,{' '}
              <code className="font-mono text-[10px]">:root</code> ve uygulama arayüzünü etkilemez.
            </p>

            <label
              htmlFor={customCssTextareaId}
              className="sr-only"
            >
              Advanced Custom CSS
            </label>
            <textarea
              id={customCssTextareaId}
              data-testid="custom-css-textarea"
              rows={5}
              value={draftCss}
              spellCheck={false}
              placeholder=".node rect { stroke-width: 2px; }"
              onChange={(event) => {
                setDraftCss(event.target.value);
                setCssAppliedNotice(null);
              }}
              className={`w-full resize-y rounded-md border bg-slate-950 p-2 font-mono text-[11px] text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-1 ${
                liveCssError
                  ? 'border-rose-500 focus:ring-rose-500'
                  : 'border-slate-700 focus:border-sky-500 focus:ring-sky-500'
              }`}
            />

            {liveCssError && (
              <div
                role="alert"
                data-testid="custom-css-error"
                className="flex items-start gap-2 rounded-md border border-rose-500/40 bg-rose-950/60 p-2 text-[11px] text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" aria-hidden="true" />
                <span>{liveCssError}</span>
              </div>
            )}

            {cssAppliedNotice && !liveCssError && (
              <div
                role="status"
                data-testid="custom-css-applied"
                className="flex items-center gap-1.5 text-[11px] text-emerald-300"
              >
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{cssAppliedNotice}</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                data-testid="custom-css-apply"
                disabled={liveCssError !== null}
                onClick={handleApplyCustomCss}
                className="rounded-md bg-sky-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
              >
                Uygula
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
