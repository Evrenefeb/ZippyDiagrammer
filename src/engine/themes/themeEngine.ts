import {
  CANVAS_SCOPE_CLASS,
  err,
  ok,
  type Result,
  type SyntaxErrorInfo,
  type ThemeEngine,
} from '@/core/contracts';
import {
  SafeCustomCssSchema,
  ThemeDefinitionSchema,
  ThemeTokensSchema,
  type LineStyle,
  type ThemeDefinition,
  type ThemePresetId,
  type ThemeTokens,
} from '@/core/schema';
import {
  DEFAULT_THEME_PRESET_ID,
  getBuiltInPresets,
  getPresetById,
} from './presets';

const DEFAULT_SCOPE_SELECTOR = `.${CANVAS_SCOPE_CLASS}`;
const SCOPED_STYLE_ATTR = 'data-zd-theme-style';
const UNSAFE_SCOPE_SELECTOR_CHARS = /[;{}<>\\]/;
const DISALLOWED_AT_RULES = /@\s*(?:import|charset|namespace)\b/i;

const EDGE_DASHARRAY_BY_STYLE: Readonly<Record<LineStyle, string>> = {
  solid: 'none',
  dashed: '6 4',
  dotted: '2 3',
};

const PASSTHROUGH_AT_RULES = new Set([
  'keyframes',
  '-webkit-keyframes',
  '-moz-keyframes',
  '-o-keyframes',
  'font-face',
  'property',
]);

const NESTED_GROUP_AT_RULES = new Set([
  'media',
  'supports',
  'container',
  'layer',
  'document',
  'scope',
]);

function validateScopeSelector(scopeSelector: string): string {
  const trimmed = scopeSelector.trim();
  if (!trimmed || UNSAFE_SCOPE_SELECTOR_CHARS.test(trimmed)) {
    throw new Error('Invalid CSS scope selector.');
  }
  return trimmed;
}

function formatAccentGlow(accentColor: string): string {
  const hexMatch = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(accentColor.trim());
  if (hexMatch && hexMatch[1]) {
    const raw = hexMatch[1];
    const expanded =
      raw.length === 3
        ? `${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`
        : raw;
    const r = Number.parseInt(expanded.slice(0, 2), 16);
    const g = Number.parseInt(expanded.slice(2, 4), 16);
    const b = Number.parseInt(expanded.slice(4, 6), 16);
    return `0 0 12px rgba(${r}, ${g}, ${b}, 0.45)`;
  }
  return `0 0 12px ${accentColor.trim()}`;
}

/**
 * Removes CSS block comments safely while preserving string literals (`R-04`).
 * Also prevents comment-obfuscated directives such as `@/*x*\/import`.
 */
function stripCssComments(input: string, replacement: string = ' '): string {
  let out = '';
  let quote: '"' | "'" | null = null;
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    const next = input[i + 1];

    if (quote !== null) {
      out += ch;
      if (ch === '\\' && next !== undefined) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      i += 1;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '/' && next === '*') {
      const closeIndex = input.indexOf('*/', i + 2);
      if (closeIndex === -1) {
        break;
      }
      out += replacement;
      i = closeIndex + 2;
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

/**
 * Splits a selector list by top-level commas, respecting quotes and brackets.
 */
function splitSelectorList(selectorList: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let parenDepth = 0;
  let bracketDepth = 0;

  for (let i = 0; i < selectorList.length; i += 1) {
    const ch = selectorList[i] ?? '';
    const next = selectorList[i + 1];

    if (quote !== null) {
      current += ch;
      if (ch === '\\' && next !== undefined) {
        current += next;
        i += 1;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }

    if (ch === '(') {
      parenDepth += 1;
      current += ch;
      continue;
    }
    if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      current += ch;
      continue;
    }
    if (ch === '[') {
      bracketDepth += 1;
      current += ch;
      continue;
    }
    if (ch === ']') {
      bracketDepth = Math.max(0, bracketDepth - 1);
      current += ch;
      continue;
    }

    if (ch === ',' && parenDepth === 0 && bracketDepth === 0) {
      const trimmed = current.trim();
      if (trimmed) {
        parts.push(trimmed);
      }
      current = '';
      continue;
    }

    current += ch;
  }

  const trimmed = current.trim();
  if (trimmed) {
    parts.push(trimmed);
  }
  return parts;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function scopeSingleSelector(rawSelector: string, scopeSelector: string): string {
  const trimmed = rawSelector.trim();
  if (!trimmed) {
    return '';
  }

  const escapedScope = escapeRegExp(scopeSelector);
  const alreadyScopedRegex = new RegExp(
    `^${escapedScope}(?:$|[\\s.#:\\[>+~])`,
  );

  // Rewrite top-level global roots (`:root`, `:host`, `html`, `body`) strictly to `scopeSelector`
  // without touching class/id/attribute identifiers such as `.body-text` or `[data-html]`.
  let rewritten = trimmed.replace(
    /(^|[\s>+~,(])(?::root|:host|html|body)(?=$|[\s.#:[>+~),])/gi,
    (_match, prefix: string) => `${prefix}${scopeSelector}`,
  );

  // Collapse chained root replacements such as `html body` or `html > body`.
  const chainedScopeRegex = new RegExp(
    `${escapedScope}(?:\\s*>\\s*|\\s+)${escapedScope}(?=$|[\\s.#:\\[>+~),])`,
    'g',
  );
  while (chainedScopeRegex.test(rewritten)) {
    rewritten = rewritten.replace(chainedScopeRegex, scopeSelector);
  }

  if (alreadyScopedRegex.test(rewritten)) {
    return rewritten;
  }

  return `${scopeSelector} ${rewritten}`;
}

function findMatchingBrace(css: string, openIndex: number): number {
  let depth = 0;
  let quote: '"' | "'" | null = null;

  for (let i = openIndex; i < css.length; i += 1) {
    const ch = css[i];
    const next = css[i + 1];

    if (quote !== null) {
      if (ch === '\\' && next !== undefined) {
        i += 1;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }

    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return i;
      }
    }
  }

  return -1;
}

function scopeCssBlock(css: string, scopeSelector: string): string {
  const blocks: string[] = [];
  let cursor = 0;

  while (cursor < css.length) {
    while (cursor < css.length && /\s/.test(css[cursor] ?? '')) {
      cursor += 1;
    }
    if (cursor >= css.length) {
      break;
    }

    let nextBrace = -1;
    let nextSemicolon = -1;
    let quote: '"' | "'" | null = null;

    for (let i = cursor; i < css.length; i += 1) {
      const ch = css[i];
      const next = css[i + 1];

      if (quote !== null) {
        if (ch === '\\' && next !== undefined) {
          i += 1;
          continue;
        }
        if (ch === quote) {
          quote = null;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        continue;
      }
      if (ch === '{') {
        nextBrace = i;
        break;
      }
      if (ch === ';') {
        nextSemicolon = i;
        break;
      }
    }

    // Stray top-level declaration or statement ending with `;` (e.g. `@import` or junk).
    if (nextBrace === -1 || (nextSemicolon !== -1 && nextSemicolon < nextBrace)) {
      const end = nextSemicolon === -1 ? css.length : nextSemicolon + 1;
      const statement = css.slice(cursor, end).trim();
      if (DISALLOWED_AT_RULES.test(statement)) {
        throw new Error('Disallowed CSS at-rule detected.');
      }
      cursor = end;
      continue;
    }

    const prelude = css.slice(cursor, nextBrace).trim();
    const closeBrace = findMatchingBrace(css, nextBrace);
    if (closeBrace === -1) {
      throw new Error('Unclosed CSS block in customCSS.');
    }

    const innerBody = css.slice(nextBrace + 1, closeBrace).trim();
    cursor = closeBrace + 1;

    if (!prelude) {
      continue;
    }

    if (prelude.startsWith('@')) {
      const atNameMatch = /^@([a-zA-Z-]+)/.exec(prelude);
      const atName = atNameMatch?.[1]?.toLowerCase() ?? '';

      if (atName === 'import' || atName === 'charset' || atName === 'namespace') {
        throw new Error(`Disallowed CSS at-rule: @${atName}`);
      }

      if (PASSTHROUGH_AT_RULES.has(atName)) {
        blocks.push(`${prelude} {\n${innerBody}\n}`);
      } else if (NESTED_GROUP_AT_RULES.has(atName)) {
        const scopedInner = scopeCssBlock(innerBody, scopeSelector);
        if (scopedInner) {
          blocks.push(`${prelude} {\n${scopedInner}\n}`);
        }
      } else {
        // Unknown at-rule with a block: recursively scope inner content defensively.
        const scopedInner = scopeCssBlock(innerBody, scopeSelector);
        if (scopedInner) {
          blocks.push(`${prelude} {\n${scopedInner}\n}`);
        }
      }
      continue;
    }

    if (!innerBody) {
      continue;
    }

    const scopedSelectors = splitSelectorList(prelude)
      .map((sel) => scopeSingleSelector(sel, scopeSelector))
      .filter((sel) => sel.length > 0);

    if (scopedSelectors.length > 0) {
      blocks.push(`${scopedSelectors.join(', ')} {\n  ${innerBody}\n}`);
    }
  }

  return blocks.join('\n\n');
}

/**
 * Validates and strictly scopes user `customCSS` under `scopeSelector` (`.zd-canvas-scope`).
 * Throws `ZodError` on unsafe directives (`<script>`, `</style>`, `@import`, `javascript:`,
 * `expression()`, etc.) before and after stripping CSS comments (`R-04`).
 */
export function scopeCustomCss(
  rawCss: string,
  scopeSelector: string = DEFAULT_SCOPE_SELECTOR,
): string {
  const safeScope = validateScopeSelector(scopeSelector);
  const initialValidated = SafeCustomCssSchema.parse(rawCss);
  if (!initialValidated.trim()) {
    return '';
  }

  // Check comment-collapsed form to catch obfuscated bypasses like `@/*x*/import` or `exp/*x*/ression(`.
  const collapsedForSecurity = stripCssComments(initialValidated, '');
  SafeCustomCssSchema.parse(collapsedForSecurity);
  if (DISALLOWED_AT_RULES.test(collapsedForSecurity)) {
    throw new Error('Disallowed CSS at-rule (@import, @charset, or @namespace).');
  }

  const withoutComments = stripCssComments(initialValidated, ' ');
  const deobfuscatedValidated = SafeCustomCssSchema.parse(withoutComments);

  if (DISALLOWED_AT_RULES.test(deobfuscatedValidated)) {
    throw new Error('Disallowed CSS at-rule (@import, @charset, or @namespace).');
  }

  const trimmed = deobfuscatedValidated.trim();
  if (!trimmed) {
    return '';
  }

  return scopeCssBlock(trimmed, safeScope);
}

/**
 * Maps validated `ThemeTokens` to `--zd-*` CSS custom properties and semantic aliases.
 */
export function tokensToCssVariables(
  tokens: ThemeTokens,
): Readonly<Record<string, string>> {
  const validated = ThemeTokensSchema.parse(tokens);
  const dasharray = EDGE_DASHARRAY_BY_STYLE[validated.lineStyle];

  return {
    // Contract variables
    '--zd-canvas-bg': validated.canvasBackground,
    '--zd-node-bg': validated.nodeBackground,
    '--zd-node-border': validated.nodeBorderColor,
    '--zd-node-text': validated.nodeTextColor,
    '--zd-edge-color': validated.edgeColor,
    '--zd-edge-label-bg': validated.edgeLabelBackground,
    '--zd-edge-label-color': validated.edgeLabelColor,
    '--zd-accent': validated.accentColor,
    '--zd-highlight': validated.highlightColor,
    '--zd-error': validated.errorColor,
    '--zd-font-family': validated.fontFamily,
    '--zd-font-size': `${validated.fontSize}px`,
    '--zd-border-radius': `${validated.borderRadius}px`,
    '--zd-border-width': `${validated.borderWidth}px`,
    '--zd-line-style': validated.lineStyle,
    '--zd-edge-dasharray': dasharray,
    // Semantic aliases
    '--zd-background': validated.canvasBackground,
    '--zd-node-fill': validated.nodeBackground,
    '--zd-accent-glow': formatAccentGlow(validated.accentColor),
    '--zd-edge-style': validated.lineStyle,
  };
}

/**
 * Resolves the active `ThemeDefinition` from custom themes or built-in presets,
 * falling back to `clean-modern` when unknown.
 */
export function resolveThemeDefinition(
  activeThemeId: string,
  customThemes: readonly ThemeDefinition[],
): ThemeDefinition {
  const customMatch = customThemes.find((theme) => theme.id === activeThemeId);
  if (customMatch) {
    return customMatch;
  }

  const builtInMatch = getBuiltInPresets().find((preset) => preset.id === activeThemeId);
  if (builtInMatch) {
    return builtInMatch;
  }

  return getPresetById(DEFAULT_THEME_PRESET_ID);
}

/**
 * Validates an imported `.theme.json` string with Zod and checks `customCSS` safety (`R-04`).
 */
export function parseThemeJson(
  rawJson: string,
): Result<ThemeDefinition, SyntaxErrorInfo> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    return err({
      message: `Geçersiz JSON formatı: ${detail}`,
      rawError: detail,
    });
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return err({
      message: 'Tema dosyası bir JSON nesnesi olmalıdır.',
    });
  }

  const result = ThemeDefinitionSchema.safeParse(parsed);
  if (!result.success) {
    const issueMessage = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'theme'}: ${issue.message}`)
      .join('; ');
    return err({
      message: `Geçersiz tema şeması: ${issueMessage}`,
      rawError: result.error.message,
    });
  }

  try {
    // Defense-in-depth: catch comment-obfuscated directives or unclosed CSS blocks.
    scopeCustomCss(result.data.customCSS);
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    return err({
      message: `Güvensiz veya hatalı customCSS: ${detail}`,
      rawError: detail,
    });
  }

  return ok(result.data);
}

/**
 * Default implementation of the `ThemeEngine` contract (`M2.5`).
 */
export class ZippyThemeEngine implements ThemeEngine {
  getBuiltInPresets(): readonly ThemeDefinition[] {
    return getBuiltInPresets();
  }

  getPresetById(id: ThemePresetId): ThemeDefinition {
    return getPresetById(id);
  }

  tokensToCssVariables(tokens: ThemeTokens): Readonly<Record<string, string>> {
    return tokensToCssVariables(tokens);
  }

  buildScopedThemeCss(
    theme: ThemeDefinition,
    scopeSelector: string = DEFAULT_SCOPE_SELECTOR,
  ): string {
    const validated = ThemeDefinitionSchema.parse(theme);
    const safeScope = validateScopeSelector(scopeSelector);
    const vars = tokensToCssVariables(validated.tokens);

    const varDeclarations = Object.entries(vars)
      .map(([name, value]) => `  ${name}: ${value};`)
      .join('\n');

    const rootBlock = `${safeScope} {\n${varDeclarations}\n}`;
    const scopedCustom = scopeCustomCss(validated.customCSS, safeScope);

    return scopedCustom ? `${rootBlock}\n\n${scopedCustom}` : rootBlock;
  }

  applyThemeToContainer(container: HTMLElement, theme: ThemeDefinition): void {
    const validated = ThemeDefinitionSchema.parse(theme);
    const vars = tokensToCssVariables(validated.tokens);

    if (!container.classList.contains(CANVAS_SCOPE_CLASS)) {
      container.classList.add(CANVAS_SCOPE_CLASS);
    }

    for (const [name, value] of Object.entries(vars)) {
      container.style.setProperty(name, value);
    }
    container.dataset.zdTheme = validated.id;

    const scopedCustom = scopeCustomCss(validated.customCSS, DEFAULT_SCOPE_SELECTOR);
    const existingStyle = container.querySelector<HTMLStyleElement>(
      `style[${SCOPED_STYLE_ATTR}="true"]`,
    );

    if (!scopedCustom) {
      existingStyle?.remove();
      return;
    }

    const styleEl =
      existingStyle ?? container.ownerDocument.createElement('style');
    styleEl.setAttribute(SCOPED_STYLE_ATTR, 'true');
    // Assign via textContent to prevent HTML injection.
    styleEl.textContent = scopedCustom;

    if (!existingStyle) {
      container.appendChild(styleEl);
    }
  }
}

/**
 * Shared singleton instance of `ZippyThemeEngine`.
 */
export const defaultThemeEngine = new ZippyThemeEngine();
