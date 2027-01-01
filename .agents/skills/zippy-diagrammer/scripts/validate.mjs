#!/usr/bin/env node
/**
 * Standalone validator for Zippy Diagrammer Single Diagram (.json) and Project (.json) payloads.
 * Zero external dependencies — mirrors `AIImportPayloadSchema`, `DiagramDocumentSchema`,
 * `ProjectDocumentSchema`, and adapter deterministic `data-zd-id` rules.
 *
 * Usage:
 *   node .agents/skills/zippy-diagrammer/scripts/validate.mjs <file.json>
 */

import fs from 'node:fs';
import path from 'node:path';

const SCHEMA_VERSION = '1.0.0';
const DIAGRAM_TYPES = new Set(['flowchart', 'sequence', 'class', 'er', 'folder', 'state']);
const WORKSPACE_MODES = new Set(['structured', 'freeform']);
const EFFECTS = new Set(['flow', 'pulse', 'glow', 'fade', 'highlight', 'dash']);
const ISO_DATETIME_OFFSET_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function isNonEmptyString(val, maxLen = Infinity) {
  return typeof val === 'string' && val.trim().length > 0 && val.trim().length <= maxLen;
}

function stripJsonFence(raw) {
  const trimmed = raw.trim();
  const match = /^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i.exec(trimmed);
  return match && match[1] !== undefined ? match[1].trim() : trimmed;
}

function firstNonEmptyCodeLine(source) {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  for (const line of lines) {
    const t = line.trim();
    if (!t || t.startsWith('%%') || t === '---') continue;
    return t;
  }
  return '';
}

function validateTargetIdFormat(targetId, diagramType, contextPath, errors) {
  if (!isNonEmptyString(targetId, 200)) {
    errors.push(`${contextPath}.targetId must be a non-empty string (<= 200 chars).`);
    return;
  }
  const id = targetId.trim();
  const patterns = {
    flowchart: /^flowchart:(?:node:[^\s]+|edge:[^\s]+->[^\s]+:\d+|subgraph:[^\s]+)$/,
    sequence: /^sequence:(?:participant:.+|msg:\d+:.+->.+)$/,
    class: /^class:(?:node:[A-Za-z_][A-Za-z0-9_-]*|edge:[A-Za-z_][A-Za-z0-9_-]*->[A-Za-z_][A-Za-z0-9_-]*:\d+)$/,
    er: /^er:(?:node:[A-Za-z_][A-Za-z0-9_-]*|edge:[A-Za-z_][A-Za-z0-9_-]*->[A-Za-z_][A-Za-z0-9_-]*:\d+)$/,
    state: /^state:(?:node:[A-Za-z_][A-Za-z0-9_-]*|edge:[A-Za-z_][A-Za-z0-9_-]*->[A-Za-z_][A-Za-z0-9_-]*:\d+)$/,
    folder: /^folder:node:.+$/,
  };

  const re = patterns[diagramType];
  if (re && !re.test(id)) {
    errors.push(
      `${contextPath}.targetId "${id}" does not match deterministic ${diagramType} format.`,
    );
  }
  if (diagramType === 'folder' && id.endsWith('/')) {
    errors.push(`${contextPath}.targetId "${id}" must not end with a trailing "/".`);
  }
}

function validateMermaidHeader(diagramType, source, contextPath, errors) {
  const first = firstNonEmptyCodeLine(source);
  if (!first) {
    errors.push(`${contextPath}.mermaidSource contains no diagram content.`);
    return;
  }

  switch (diagramType) {
    case 'flowchart':
      if (!/^(?:flowchart|graph)(?:\s+(?:TD|TB|BT|RL|LR))?\s*$/i.test(first)) {
        errors.push(
          `${contextPath}.mermaidSource must start with "flowchart TD|LR|TB|RL|BT" (found "${first}").`,
        );
      }
      break;
    case 'sequence':
      if (!/^sequenceDiagram\s*;?\s*$/i.test(first)) {
        errors.push(
          `${contextPath}.mermaidSource must start with "sequenceDiagram" (found "${first}").`,
        );
      }
      break;
    case 'class':
      if (!/^classDiagram\b/i.test(first)) {
        errors.push(
          `${contextPath}.mermaidSource must start with "classDiagram" (found "${first}").`,
        );
      }
      break;
    case 'er':
      if (!/^erDiagram\b/i.test(first)) {
        errors.push(
          `${contextPath}.mermaidSource must start with "erDiagram" (found "${first}").`,
        );
      }
      break;
    case 'state':
      if (!/^stateDiagram(?:-v2)?\b/i.test(first)) {
        errors.push(
          `${contextPath}.mermaidSource must start with "stateDiagram-v2" (found "${first}").`,
        );
      }
      break;
    case 'folder':
      if (/^(?:flowchart|graph|sequenceDiagram|classDiagram|erDiagram|stateDiagram)\b/i.test(first)) {
        errors.push(
          `${contextPath}.mermaidSource for "folder" must be an ASCII tree, not Mermaid syntax.`,
        );
      }
      if (!/[├└│]/.test(source) && !/^[^\s]+\/\s*$/m.test(source)) {
        errors.push(
          `${contextPath}.mermaidSource for "folder" must contain ASCII tree branches (├──, └──) or folder "/" entries.`,
        );
      }
      break;
  }

  if (/<script\b/i.test(source)) {
    errors.push(`${contextPath}.mermaidSource must never contain <script> tags.`);
  }
}

function validateDiagramObject(doc, { strictDiagram, contextPath }, errors) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    errors.push(`${contextPath} must be an object.`);
    return;
  }

  if (doc.schemaVersion !== undefined && doc.schemaVersion !== SCHEMA_VERSION) {
    errors.push(`${contextPath}.schemaVersion must be "${SCHEMA_VERSION}".`);
  }
  if (strictDiagram && doc.schemaVersion !== SCHEMA_VERSION) {
    errors.push(`${contextPath}.schemaVersion is required and must be "${SCHEMA_VERSION}".`);
  }

  if (strictDiagram) {
    if (!isNonEmptyString(doc.id, 128)) {
      errors.push(`${contextPath}.id is required (1-128 chars) inside a Project.`);
    }
    if (!isNonEmptyString(doc.createdAt) || !ISO_DATETIME_OFFSET_RE.test(doc.createdAt)) {
      errors.push(
        `${contextPath}.createdAt must be an ISO-8601 datetime with offset (e.g. "2027-01-01T00:00:00.000Z").`,
      );
    }
    if (!isNonEmptyString(doc.updatedAt) || !ISO_DATETIME_OFFSET_RE.test(doc.updatedAt)) {
      errors.push(
        `${contextPath}.updatedAt must be an ISO-8601 datetime with offset (e.g. "2027-01-01T00:00:00.000Z").`,
      );
    }
  } else if (doc.id !== undefined && !isNonEmptyString(doc.id, 128)) {
    errors.push(`${contextPath}.id must be a non-empty string (<= 128 chars).`);
  }

  if (doc.title !== undefined && !isNonEmptyString(doc.title, 120)) {
    errors.push(`${contextPath}.title must be 1-120 chars.`);
  }

  if (doc.workspaceMode !== undefined && !WORKSPACE_MODES.has(doc.workspaceMode)) {
    errors.push(`${contextPath}.workspaceMode must be "structured" or "freeform".`);
  }

  if (!DIAGRAM_TYPES.has(doc.diagramType)) {
    errors.push(
      `${contextPath}.diagramType must be one of: ${Array.from(DIAGRAM_TYPES).join(', ')}.`,
    );
  }

  if (!isNonEmptyString(doc.mermaidSource, 200000)) {
    errors.push(`${contextPath}.mermaidSource must be a non-empty string (<= 200,000 chars).`);
  } else if (DIAGRAM_TYPES.has(doc.diagramType)) {
    validateMermaidHeader(doc.diagramType, doc.mermaidSource, contextPath, errors);
  }

  if (doc.animation !== undefined) {
    const anim = doc.animation;
    if (!anim || typeof anim !== 'object' || Array.isArray(anim)) {
      errors.push(`${contextPath}.animation must be an object.`);
    } else {
      if (anim.autoRun !== undefined && typeof anim.autoRun !== 'boolean') {
        errors.push(`${contextPath}.animation.autoRun must be a boolean.`);
      }
      if (
        anim.globalSpeed !== undefined &&
        (typeof anim.globalSpeed !== 'number' || anim.globalSpeed < 0.25 || anim.globalSpeed > 4)
      ) {
        errors.push(`${contextPath}.animation.globalSpeed must be between 0.25 and 4.`);
      }
      if (anim.rules !== undefined) {
        if (!Array.isArray(anim.rules)) {
          errors.push(`${contextPath}.animation.rules must be an array.`);
        } else {
          anim.rules.forEach((rule, idx) => {
            const rp = `${contextPath}.animation.rules[${idx}]`;
            if (!rule || typeof rule !== 'object') {
              errors.push(`${rp} must be an object.`);
              return;
            }
            if (strictDiagram && !isNonEmptyString(rule.id, 128)) {
              errors.push(`${rp}.id is required inside a Project.`);
            } else if (rule.id !== undefined && !isNonEmptyString(rule.id, 128)) {
              errors.push(`${rp}.id must be 1-128 chars.`);
            }
            if (DIAGRAM_TYPES.has(doc.diagramType)) {
              validateTargetIdFormat(rule.targetId, doc.diagramType, rp, errors);
            }
            if (!EFFECTS.has(rule.effect)) {
              errors.push(`${rp}.effect must be one of: ${Array.from(EFFECTS).join(', ')}.`);
            }
            if (
              rule.durationMs !== undefined &&
              (!Number.isInteger(rule.durationMs) || rule.durationMs < 100 || rule.durationMs > 60000)
            ) {
              errors.push(`${rp}.durationMs must be an integer between 100 and 60000.`);
            }
            if (
              rule.delayMs !== undefined &&
              (!Number.isInteger(rule.delayMs) || rule.delayMs < 0 || rule.delayMs > 60000)
            ) {
              errors.push(`${rp}.delayMs must be an integer between 0 and 60000.`);
            }
            if (
              rule.iterationCount !== undefined &&
              rule.iterationCount !== 'infinite' &&
              (!Number.isInteger(rule.iterationCount) ||
                rule.iterationCount < 1 ||
                rule.iterationCount > 100)
            ) {
              errors.push(`${rp}.iterationCount must be "infinite" or integer 1..100.`);
            }
          });
        }
      }
    }
  }

  if (doc.simulationSteps !== undefined) {
    if (!Array.isArray(doc.simulationSteps)) {
      errors.push(`${contextPath}.simulationSteps must be an array.`);
    } else {
      doc.simulationSteps.forEach((step, idx) => {
        const sp = `${contextPath}.simulationSteps[${idx}]`;
        if (!step || typeof step !== 'object') {
          errors.push(`${sp} must be an object.`);
          return;
        }
        if (strictDiagram && !isNonEmptyString(step.id, 128)) {
          errors.push(`${sp}.id is required inside a Project.`);
        } else if (step.id !== undefined && !isNonEmptyString(step.id, 128)) {
          errors.push(`${sp}.id must be 1-128 chars.`);
        }
        if (strictDiagram && (!Number.isInteger(step.order) || step.order < 0)) {
          errors.push(`${sp}.order must be an integer >= 0 inside a Project.`);
        } else if (step.order !== undefined && (!Number.isInteger(step.order) || step.order < 0)) {
          errors.push(`${sp}.order must be an integer >= 0.`);
        }
        if (DIAGRAM_TYPES.has(doc.diagramType)) {
          validateTargetIdFormat(step.targetId, doc.diagramType, sp, errors);
        }
        if (!EFFECTS.has(step.effect)) {
          errors.push(`${sp}.effect must be one of: ${Array.from(EFFECTS).join(', ')}.`);
        }
        if (
          step.durationMs !== undefined &&
          (!Number.isInteger(step.durationMs) || step.durationMs < 100 || step.durationMs > 60000)
        ) {
          errors.push(`${sp}.durationMs must be an integer between 100 and 60000.`);
        }
        if (step.caption !== undefined && (typeof step.caption !== 'string' || step.caption.trim().length > 500)) {
          errors.push(`${sp}.caption must be a string <= 500 chars.`);
        }
      });
    }
  }
}

function validatePayload(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { kind: 'unknown', errors: ['Root JSON value must be an object.'] };
  }

  const isProject = Array.isArray(data.diagrams) || typeof data.activeDiagramId === 'string';

  if (isProject) {
    if (data.schemaVersion !== undefined && data.schemaVersion !== SCHEMA_VERSION) {
      errors.push(`project.schemaVersion must be "${SCHEMA_VERSION}".`);
    }
    if (!isNonEmptyString(data.id, 64)) {
      errors.push('project.id is required (1-64 chars).');
    }
    if (data.title !== undefined && !isNonEmptyString(data.title, 120)) {
      errors.push('project.title must be 1-120 chars.');
    }
    if (!isNonEmptyString(data.activeDiagramId, 64)) {
      errors.push('project.activeDiagramId is required (1-64 chars).');
    }
    if (!isNonEmptyString(data.createdAt)) {
      errors.push('project.createdAt is required.');
    }
    if (!isNonEmptyString(data.updatedAt)) {
      errors.push('project.updatedAt is required.');
    }
    if (!Array.isArray(data.diagrams) || data.diagrams.length === 0) {
      errors.push('project.diagrams must be a non-empty array with at least 1 diagram.');
    } else {
      const ids = new Set();
      data.diagrams.forEach((diag, idx) => {
        validateDiagramObject(
          diag,
          { strictDiagram: true, contextPath: `diagrams[${idx}]` },
          errors,
        );
        if (diag && typeof diag.id === 'string') {
          if (ids.has(diag.id)) {
            errors.push(`diagrams[${idx}].id "${diag.id}" is duplicated.`);
          }
          ids.add(diag.id);
        }
      });
      if (isNonEmptyString(data.activeDiagramId) && !ids.has(data.activeDiagramId)) {
        errors.push(
          `project.activeDiagramId "${data.activeDiagramId}" does not match any diagrams[].id.`,
        );
      }
    }
    return { kind: 'project', errors };
  }

  validateDiagramObject(data, { strictDiagram: false, contextPath: 'diagram' }, errors);
  return { kind: 'diagram', errors };
}

const targetArg = process.argv[2];
if (!targetArg) {
  console.error('Usage: node validate.mjs <path-to-json>');
  process.exit(1);
}

const resolved = path.resolve(process.cwd(), targetArg);
let raw;
try {
  raw = fs.readFileSync(resolved, 'utf8');
} catch (err) {
  console.error(`Failed to read file "${resolved}": ${err.message}`);
  process.exit(1);
}

let parsed;
try {
  parsed = JSON.parse(stripJsonFence(raw));
} catch (err) {
  console.error(`Invalid JSON syntax: ${err.message}`);
  process.exit(1);
}

const result = validatePayload(parsed);
if (result.errors.length > 0) {
  console.error(`INVALID ${result.kind.toUpperCase()} (${result.errors.length} error(s)):`);
  for (const e of result.errors) {
    console.error(`  - ${e}`);
  }
  process.exit(1);
}

const summary =
  result.kind === 'project'
    ? `Project "${parsed.title ?? parsed.id}" (${parsed.diagrams.length} diagram(s))`
    : `Diagram "${parsed.title ?? 'Untitled'}" (${parsed.diagramType}, ${(parsed.simulationSteps ?? []).length} sim steps, ${(parsed.animation?.rules ?? []).length} anim rules)`;

console.log(`VALID ${result.kind.toUpperCase()}: ${summary}`);
