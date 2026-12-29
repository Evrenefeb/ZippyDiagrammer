import {
  THEME_SCHEMA_VERSION,
  ThemeDefinitionSchema,
  type ThemeDefinition,
  type ThemePresetId,
} from '@/core/schema';

export const DEFAULT_THEME_PRESET_ID: ThemePresetId = 'clean-modern';

const CLEAN_MODERN_PRESET: ThemeDefinition = ThemeDefinitionSchema.parse({
  schemaVersion: THEME_SCHEMA_VERSION,
  id: 'clean-modern',
  name: 'Clean Modern',
  description: 'Crisp light studio canvas with slate borders and vibrant blue accents.',
  author: 'Zippy Diagrammer',
  isBuiltIn: true,
  tokens: {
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
  },
  customCSS: '',
});

const DARK_NEON_PRESET: ThemeDefinition = ThemeDefinitionSchema.parse({
  schemaVersion: THEME_SCHEMA_VERSION,
  id: 'dark-neon',
  name: 'Dark Studio',
  description: 'Clean dark studio canvas with crisp slate borders and sky-blue accents.',
  author: 'Zippy Diagrammer',
  isBuiltIn: true,
  tokens: {
    canvasBackground: '#111318',
    nodeBackground: '#1c212b',
    nodeBorderColor: '#475569',
    nodeTextColor: '#f1f5f9',
    edgeColor: '#94a3b8',
    edgeLabelBackground: '#1e293b',
    edgeLabelColor: '#e2e8f0',
    accentColor: '#38bdf8',
    highlightColor: '#60a5fa',
    errorColor: '#f43f5e',
    fontFamily: 'Inter, system-ui, sans-serif',
    fontSize: 14,
    borderRadius: 8,
    borderWidth: 1.5,
    lineStyle: 'solid',
  },
  customCSS: '',
});

const MINIMAL_SKETCH_PRESET: ThemeDefinition = ThemeDefinitionSchema.parse({
  schemaVersion: THEME_SCHEMA_VERSION,
  id: 'minimal-sketch',
  name: 'Minimal Sketch',
  description: 'Warm paper canvas with charcoal ink, dashed strokes, and serif typography.',
  author: 'Zippy Diagrammer',
  isBuiltIn: true,
  tokens: {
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
  customCSS: '',
});

/**
 * Frozen list of built-in Zippy Diagrammer theme presets validated with Zod.
 */
export const BUILT_IN_THEME_PRESETS: readonly ThemeDefinition[] = Object.freeze([
  CLEAN_MODERN_PRESET,
  DARK_NEON_PRESET,
  MINIMAL_SKETCH_PRESET,
]);

const PRESET_MAP: ReadonlyMap<ThemePresetId, ThemeDefinition> = new Map(
  BUILT_IN_THEME_PRESETS.map((preset) => [preset.id as ThemePresetId, preset]),
);

/**
 * Returns all built-in theme presets.
 */
export function getBuiltInPresets(): readonly ThemeDefinition[] {
  return BUILT_IN_THEME_PRESETS;
}

/**
 * Looks up a built-in theme preset by identifier, falling back to `clean-modern`.
 */
export function getPresetById(id: ThemePresetId): ThemeDefinition {
  return PRESET_MAP.get(id) ?? CLEAN_MODERN_PRESET;
}
