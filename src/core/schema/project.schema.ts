import { z } from 'zod';
import { DiagramDocumentSchema } from './diagram.schema';

export const PROJECT_SCHEMA_VERSION = '1.0.0' as const;

export const StoredNodeLayoutSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
});

export const StoredEdgeHandlesSchema = z.object({
  sourceHandle: z.string().min(1).max(16).optional(),
  targetHandle: z.string().min(1).max(16).optional(),
});

export const StoredFlowchartLayoutSchema = z.object({
  edgeRouting: z.enum(['curved', 'straight', 'step']).default('curved'),
  nodes: z.record(z.string(), StoredNodeLayoutSchema).default({}),
  edgeHandles: z.record(z.string(), StoredEdgeHandlesSchema).optional(),
});

export const ProjectDocumentSchema = z.object({
  schemaVersion: z.literal(PROJECT_SCHEMA_VERSION).default(PROJECT_SCHEMA_VERSION),
  id: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(120).default('Untitled Project'),
  activeDiagramId: z.string().trim().min(1).max(64),
  diagrams: z.array(DiagramDocumentSchema).min(1),
  layouts: z.record(z.string(), StoredFlowchartLayoutSchema).default({}),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export type ProjectDocument = z.infer<typeof ProjectDocumentSchema>;

export interface ProjectSummary {
  readonly id: string;
  readonly title: string;
  readonly diagramCount: number;
  readonly updatedAt: string;
}
