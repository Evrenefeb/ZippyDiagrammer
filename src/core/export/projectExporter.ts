import {
  loadFlowchartLayout,
  saveFlowchartLayout,
  type StoredFlowchartLayout,
} from '@/components/flowchart/layoutStorage';
import { buildExportableDiagramDocument } from './jsonExporter';
import { exportDiagramToMarkdown } from './mdExporter';
import {
  PROJECT_SCHEMA_VERSION,
  ProjectDocumentSchema,
  type ProjectDocument,
} from '@/core/schema/project.schema';

/**
 * Normalizes a `ProjectDocument` for export, collecting every Flowchart diagram's
 * persisted visual layout and sanitizing all embedded `DiagramDocument` entries.
 */
export function buildExportableProject(project: ProjectDocument): ProjectDocument {
  const validated = ProjectDocumentSchema.parse(project);

  const normalizedDiagrams = validated.diagrams.map((diagram) =>
    buildExportableDiagramDocument(diagram),
  );

  const layouts: Record<string, StoredFlowchartLayout> = {
    ...validated.layouts,
  };

  for (const diagram of normalizedDiagrams) {
    if (diagram.diagramType === 'flowchart') {
      const liveLayout = loadFlowchartLayout(diagram.id);
      if (
        Object.keys(liveLayout.nodes).length > 0 ||
        (liveLayout.edgeHandles && Object.keys(liveLayout.edgeHandles).length > 0) ||
        liveLayout.edgeRouting !== 'curved'
      ) {
        layouts[diagram.id] = liveLayout;
      }
    }
  }

  const activeDiagramId = normalizedDiagrams.some(
    (d) => d.id === validated.activeDiagramId,
  )
    ? validated.activeDiagramId
    : normalizedDiagrams[0]!.id;

  return ProjectDocumentSchema.parse({
    ...validated,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    activeDiagramId,
    diagrams: normalizedDiagrams,
    layouts,
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Exports an entire multi-diagram project (including all simulations, animations,
 * and Flowchart node layouts) as a Zod-validated `.json` string.
 */
export function exportProjectToJson(project: ProjectDocument): string {
  const exportable = buildExportableProject(project);
  return JSON.stringify(exportable, null, 2);
}

/**
 * Exports an entire project into a single AI-friendly Markdown (`.md`) document
 * containing every diagram's Mermaid source along with its resolved step-by-step
 * simulation walkthrough and animation rules.
 */
export function exportProjectToMarkdown(project: ProjectDocument): string {
  const exportable = buildExportableProject(project);
  const cleanTitle = exportable.title.replace(/[\r\n]+/g, ' ').trim() || 'Untitled Project';

  const sections: string[] = [
    `# Project: ${cleanTitle}`,
    '',
    `This project contains a total of **${exportable.diagrams.length}** ${exportable.diagrams.length === 1 ? 'diagram' : 'diagrams'}:`,
    '',
    ...exportable.diagrams.map((diagram, idx) => {
      const simCount = diagram.simulationSteps.length;
      const animCount = diagram.animation.rules.length;
      const metaSummary = [
        diagram.diagramType,
        simCount > 0 ? `${simCount} simulation ${simCount === 1 ? 'step' : 'steps'}` : null,
        animCount > 0 ? `${animCount} ${animCount === 1 ? 'animation' : 'animations'}` : null,
      ]
        .filter(Boolean)
        .join(' · ');
      return `${idx + 1}. **${diagram.title}** (${metaSummary})`;
    }),
    '',
    '---',
    '',
  ];

  exportable.diagrams.forEach((diagram, idx) => {
    const diagramMd = exportDiagramToMarkdown(diagram, {
      includeTitleHeading: false,
      includeMetadataComments: true,
      includeExecutionNarrative: true,
    })
      .replace(/^## /gm, '### ')
      .trim();

    sections.push(
      `## ${idx + 1}. ${diagram.title} (\`${diagram.diagramType}\`)`,
      '',
      diagramMd,
      '',
    );

    if (idx < exportable.diagrams.length - 1) {
      sections.push('---', '');
    }
  });

  return sections.join('\n');
}

/**
 * Validates an imported `.json` project string with Zod and restores any embedded
 * Flowchart visual layouts into `localStorage`.
 */
export function parseImportedProjectJson(
  rawJsonText: string,
): { readonly ok: true; readonly project: ProjectDocument } | { readonly ok: false; readonly error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJsonText);
  } catch (err) {
    return {
      ok: false,
      error: `JSON ayrıştırma hatası: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  const result = ProjectDocumentSchema.safeParse(parsed);
  if (!result.success) {
    const first = result.error.issues[0];
    const path = first && first.path.length > 0 ? `${first.path.join('.')}: ` : '';
    return {
      ok: false,
      error: `Geçersiz proje dosyası: ${path}${first?.message ?? 'Şema uyumsuz.'}`,
    };
  }

  const project = result.data;
  for (const [diagramId, layout] of Object.entries(project.layouts)) {
    saveFlowchartLayout(diagramId, layout);
  }

  return { ok: true, project };
}
