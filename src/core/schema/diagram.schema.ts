import { z } from 'zod';
import { ThemeDefinitionSchema } from './theme.schema';

/**
 * Canonical AI-ready & persisted document schema version frozen in M0.2.
 */
export const DIAGRAM_SCHEMA_VERSION = '1.0.0' as const;

/**
 * MVP structured diagram types supported via `DiagramAdapter`.
 */
export const DiagramTypeSchema = z.enum([
  'flowchart',
  'sequence',
  'class',
  'er',
  'folder',
  'state',
]);

export type DiagramType = z.infer<typeof DiagramTypeSchema>;

/**
 * Workspace mode separation (`structured` Mermaid MVP vs future M6 `freeform` tab).
 */
export const WorkspaceModeSchema = z.enum(['structured', 'freeform']);

export type WorkspaceMode = z.infer<typeof WorkspaceModeSchema>;

/**
 * Standard SVG DOM & pure-CSS `@keyframes` animation effect set.
 */
export const AnimationEffectSchema = z.enum([
  'flow',
  'pulse',
  'glow',
  'fade',
  'highlight',
  'dash',
]);

export type AnimationEffect = z.infer<typeof AnimationEffectSchema>;

/**
 * Deterministic `data-zd-id` identifier schema (R-01).
 * Never binds to Mermaid's transient auto-generated DOM IDs.
 */
export const ZdTargetIdSchema = z
  .string()
  .trim()
  .min(1, 'Target data-zd-id cannot be empty')
  .max(200, 'Target data-zd-id is too long');

/**
 * Iteration count for continuous or bounded animation rules.
 */
export const AnimationIterationSchema = z.union([
  z.literal('infinite'),
  z.number().int().min(1).max(100),
]);

export type AnimationIteration = z.infer<typeof AnimationIterationSchema>;

/**
 * Single auto-run / continuous animation rule bound to a deterministic `data-zd-id`.
 */
export const AnimationRuleSchema = z.object({
  id: z.string().trim().min(1).max(128),
  targetId: ZdTargetIdSchema,
  effect: AnimationEffectSchema,
  durationMs: z.number().int().min(100).max(60_000).default(1500),
  delayMs: z.number().int().min(0).max(60_000).default(0),
  iterationCount: AnimationIterationSchema.default('infinite'),
  color: z.string().trim().max(64).optional(),
  enabled: z.boolean().default(true),
});

export type AnimationRule = z.infer<typeof AnimationRuleSchema>;
export type AnimationRuleInput = z.input<typeof AnimationRuleSchema>;

/**
 * Diagram-wide Animation Mode configuration (`PlaybackDock` Auto-Run & speed).
 */
export const AnimationConfigSchema = z.object({
  autoRun: z.boolean().default(false),
  globalSpeed: z.number().min(0.25).max(4).default(1),
  rules: z.array(AnimationRuleSchema).default(() => []),
});

export type AnimationConfig = z.infer<typeof AnimationConfigSchema>;
export type AnimationConfigInput = z.input<typeof AnimationConfigSchema>;

/**
 * Single ordered step in Step-by-Step Simulation Mode.
 * `caption` is optional; when omitted or blank, `PlaybackDock` renders no caption area.
 */
export const SimulationStepSchema = z.object({
  id: z.string().trim().min(1).max(128),
  order: z.number().int().min(0),
  targetId: ZdTargetIdSchema,
  effect: AnimationEffectSchema,
  durationMs: z.number().int().min(100).max(60_000).default(1200),
  caption: z.string().trim().max(500).optional(),
});

export type SimulationStep = z.infer<typeof SimulationStepSchema>;
export type SimulationStepInput = z.input<typeof SimulationStepSchema>;

/**
 * Metadata payload serialized into / parsed from `%%` Mermaid metadata comments.
 */
export const ZippyMetadataSchema = z.object({
  themeId: z.string().trim().min(1).max(64).optional(),
  animation: AnimationConfigSchema.optional(),
  simulationSteps: z.array(SimulationStepSchema).optional(),
});

export type ZippyMetadata = z.infer<typeof ZippyMetadataSchema>;

/**
 * Canonical persisted & AI-ready `.json` document schema (`R-04`).
 */
export const DiagramDocumentSchema = z.object({
  schemaVersion: z.literal(DIAGRAM_SCHEMA_VERSION).default(DIAGRAM_SCHEMA_VERSION),
  id: z.string().trim().min(1).max(128),
  title: z.string().trim().min(1).max(120).default('Untitled Diagram'),
  workspaceMode: WorkspaceModeSchema.default('structured'),
  diagramType: DiagramTypeSchema,
  mermaidSource: z.string().max(200_000),
  themeId: z.string().trim().min(1).max(64).default('clean-modern'),
  theme: ThemeDefinitionSchema.optional(),
  animation: AnimationConfigSchema.default(() => ({
    autoRun: false,
    globalSpeed: 1,
    rules: [],
  })),
  simulationSteps: z.array(SimulationStepSchema).default(() => []),
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
});

export type DiagramDocument = z.infer<typeof DiagramDocumentSchema>;
export type DiagramDocumentInput = z.input<typeof DiagramDocumentSchema>;

/**
 * Flexible step input accepted from external LLM `.json` payloads (`M4.2` ImportAIModal),
 * allowing `id` and `order` to be omitted and assigned deterministically during import.
 */
export const AISimulationStepInputSchema = z.object({
  id: z.string().trim().min(1).max(128).optional(),
  order: z.number().int().min(0).optional(),
  targetId: ZdTargetIdSchema,
  effect: AnimationEffectSchema,
  durationMs: z.number().int().min(100).max(60_000).default(1200),
  caption: z.string().trim().max(500).optional(),
});

export type AISimulationStepInput = z.infer<typeof AISimulationStepInputSchema>;

/**
 * Flexible animation rule input accepted from external LLM `.json` payloads (`M4.2`).
 */
export const AIAnimationRuleInputSchema = z.object({
  id: z.string().trim().min(1).max(128).optional(),
  targetId: ZdTargetIdSchema,
  effect: AnimationEffectSchema,
  durationMs: z.number().int().min(100).max(60_000).default(1500),
  delayMs: z.number().int().min(0).max(60_000).default(0),
  iterationCount: AnimationIterationSchema.default('infinite'),
  color: z.string().trim().max(64).optional(),
  enabled: z.boolean().default(true),
});

export const AIAnimationConfigInputSchema = z.object({
  autoRun: z.boolean().default(false),
  globalSpeed: z.number().min(0.25).max(4).default(1),
  rules: z.array(AIAnimationRuleInputSchema).default(() => []),
});

/**
 * Zod validation schema for AI-generated `.json` payloads pasted into `ImportAIModal` (`M4.2`)
 * and produced by `jsonExporter.ts` (`M4.1`).
 */
export const AIImportPayloadSchema = z.object({
  schemaVersion: z.literal(DIAGRAM_SCHEMA_VERSION).default(DIAGRAM_SCHEMA_VERSION),
  id: z.string().trim().min(1).max(128).optional(),
  title: z.string().trim().min(1).max(120).optional(),
  workspaceMode: WorkspaceModeSchema.default('structured'),
  diagramType: DiagramTypeSchema,
  mermaidSource: z.string().trim().min(1, 'mermaidSource cannot be empty').max(200_000),
  themeId: z.string().trim().min(1).max(64).optional(),
  theme: z.union([z.string().trim().min(1).max(64), ThemeDefinitionSchema]).optional(),
  animation: AIAnimationConfigInputSchema.default(() => ({
    autoRun: false,
    globalSpeed: 1,
    rules: [],
  })),
  simulationSteps: z.array(AISimulationStepInputSchema).default(() => []),
});

export type AIImportPayload = z.infer<typeof AIImportPayloadSchema>;
export type AIImportPayloadInput = z.input<typeof AIImportPayloadSchema>;
