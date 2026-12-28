import { z } from 'zod';

/**
 * Schema version frozen in M0.2.
 */
export const THEME_SCHEMA_VERSION = '1.0.0' as const;

/**
 * Built-in theme preset identifiers required by PROMPT.md Section 2.D.
 */
export const ThemePresetIdSchema = z.enum([
  'clean-modern',
  'dark-neon',
  'minimal-sketch',
]);

export type ThemePresetId = z.infer<typeof ThemePresetIdSchema>;

/**
 * Connector / border stroke line styles.
 */
export const LineStyleSchema = z.enum(['solid', 'dashed', 'dotted']);

export type LineStyle = z.infer<typeof LineStyleSchema>;

/**
 * Rejects characters that could break out of a `--zd-*: <value>;` CSS declaration (R-04).
 */
const DISALLOWED_CSS_VALUE_CHARS = /[;{}<>\\]/;

export const CssColorTokenSchema = z
  .string()
  .trim()
  .min(1, 'Color token cannot be empty')
  .max(64, 'Color token is too long')
  .refine(
    (val) => !DISALLOWED_CSS_VALUE_CHARS.test(val),
    'Color token contains disallowed CSS characters',
  );

export const FontFamilyTokenSchema = z
  .string()
  .trim()
  .min(1, 'Font family cannot be empty')
  .max(160, 'Font family is too long')
  .refine(
    (val) => !DISALLOWED_CSS_VALUE_CHARS.test(val),
    'Font family contains disallowed CSS characters',
  );

/**
 * UI-first theme design tokens mapped to `--zd-*` CSS custom properties.
 */
export const ThemeTokensSchema = z.object({
  canvasBackground: CssColorTokenSchema,
  nodeBackground: CssColorTokenSchema,
  nodeBorderColor: CssColorTokenSchema,
  nodeTextColor: CssColorTokenSchema,
  edgeColor: CssColorTokenSchema,
  edgeLabelBackground: CssColorTokenSchema,
  edgeLabelColor: CssColorTokenSchema,
  accentColor: CssColorTokenSchema,
  highlightColor: CssColorTokenSchema,
  errorColor: CssColorTokenSchema,
  fontFamily: FontFamilyTokenSchema,
  fontSize: z.number().min(10).max(32).default(14),
  borderRadius: z.number().min(0).max(32).default(8),
  borderWidth: z.number().min(0.5).max(8).default(1.5),
  lineStyle: LineStyleSchema.default('solid'),
});

export type ThemeTokens = z.infer<typeof ThemeTokensSchema>;

/**
 * Defense-in-depth validation for `customCSS` (R-04):
 * - Scoped exclusively to the canvas container at render/export time.
 * - Rejects `<script>`, `<style>` breakout, `@import`, `javascript:`, `expression()`,
 *   and HTML data-URI injections at parse time.
 */
const UNSAFE_CUSTOM_CSS_PATTERNS: readonly RegExp[] = [
  /<\/?\s*style/i,
  /<\/?\s*script/i,
  /javascript\s*:/i,
  /@import\b/i,
  /expression\s*\(/i,
  /url\s*\(\s*['"]?\s*(?:javascript|data\s*:\s*text\/html)/i,
];

export const SafeCustomCssSchema = z
  .string()
  .max(10_000, 'Custom CSS exceeds 10,000 character limit')
  .refine(
    (css) => !UNSAFE_CUSTOM_CSS_PATTERNS.some((pattern) => pattern.test(css)),
    'Custom CSS contains disallowed or unsafe directives (<script>, </style>, @import, javascript:, or expression)',
  )
  .default('');

/**
 * Portable `.theme.json` schema for built-in presets and user-created themes.
 */
export const ThemeDefinitionSchema = z.object({
  schemaVersion: z.literal(THEME_SCHEMA_VERSION).default(THEME_SCHEMA_VERSION),
  id: z
    .string()
    .trim()
    .min(1, 'Theme id is required')
    .max(64, 'Theme id must be at most 64 characters')
    .regex(/^[a-zA-Z0-9_-]+$/, 'Theme id may only contain letters, digits, hyphens, and underscores'),
  name: z.string().trim().min(1, 'Theme name is required').max(80),
  description: z.string().trim().max(300).optional(),
  author: z.string().trim().max(80).optional(),
  isBuiltIn: z.boolean().default(false),
  tokens: ThemeTokensSchema,
  customCSS: SafeCustomCssSchema,
});

export type ThemeDefinition = z.infer<typeof ThemeDefinitionSchema>;
export type ThemeDefinitionInput = z.input<typeof ThemeDefinitionSchema>;
