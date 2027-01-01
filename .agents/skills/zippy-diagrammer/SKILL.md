---
name: zippy-diagrammer
description: >-
  Generates and validates import-ready diagrams and multi-diagram projects for
  Zippy Diagrammer (.json or Markdown with %% @zd-meta). Use when the user asks
  to create, convert, or modify a Flowchart, Sequence, Class, ER, State Machine,
  Folder Structure diagram, or a multi-diagram Zippy Diagrammer project with
  animations and step-by-step simulations.
---

# Zippy Diagrammer Import Generator

Produce schema-valid, immediately importable single diagrams (`AIImportPayload`) and multi-diagram projects (`ProjectDocument`) for **Zippy Diagrammer** across all 6 supported diagram types: `flowchart`, `sequence`, `class`, `er`, `state`, and `folder`.

For complete field constraints, parser quirks, and copy-paste templates, read:
- [Schema & Deterministic ID Reference](./references/schema-and-ids.md)
- [Valid Examples for All Types & Projects](./references/examples.md)

---

## Workflow

### 1. Choose the Output Format

| User Request | Output Schema / Format | Import Path in Zippy Diagrammer |
| --- | --- | --- |
| **Single diagram** (default) | `.json` (`AIImportPayloadSchema`) | **Import AI / Markdown** (`Alt+Shift+I`) -> **JSON** tab |
| **Multi-diagram project** (2+ diagrams or explicitly a project) | `.json` (`ProjectDocumentSchema`) | **File -> Import Project (.json)** |
| **User explicitly asks for Markdown / Mermaid** (single diagram only) | `.md` with ` ```mermaid ` + `%% @zd-meta` | **Import AI / Markdown** (`Alt+Shift+I`) -> **Markdown** tab |

> **Rule:** Never output a multi-diagram project as `.md` for import — project import only accepts `ProjectDocumentSchema` `.json`. For `folder` diagrams, always prefer `.json`.

### 2. Write Valid Syntax & Deterministic `targetId`s

Never bind `animation.rules[].targetId` or `simulationSteps[].targetId` to Mermaid's transient SVG IDs. Always use the exact deterministic `data-zd-id` format for each `diagramType`:

| `diagramType` | Header / Format | Node / Item `targetId` | Edge / Message `targetId` |
| --- | --- | --- | --- |
| `flowchart` | `flowchart TD` (or `LR`, `TB`, `RL`, `BT`) | `flowchart:node:<NodeId>` / `flowchart:subgraph:<SubgraphId>` | `flowchart:edge:<FromId>-><ToId>:<occ>` (`0`-based per pair) |
| `sequence` | `sequenceDiagram` | `sequence:participant:<ParticipantId>` | `sequence:msg:<globalMsgIndex>:<FromId>-><ToId>` (`0`-based across all messages) |
| `class` | `classDiagram` | `class:node:<ClassId>` | `class:edge:<FromId>-><ToId>:<occ>` (write arrows left-to-right: `-->`, `--\|>`, `*--`, `o--`, `..>`, `..\|>`) |
| `er` | `erDiagram` | `er:node:<EntityId>` | `er:edge:<FromId>-><ToId>:<occ>` |
| `state` | `stateDiagram-v2` | `state:node:<StateId>` (`__start__` / `__end__` for root `[*]`) | `state:edge:<FromId>-><ToId>:<occ>` |
| `folder` | Plain ASCII tree (`├──`, `└──`, `│   `, trailing `/` on folders) | `folder:node:<path/to/item>` (no trailing `/`) | *(nodes only)* |

**Critical Parser Rules:**
- Quote Flowchart labels containing special characters like `()`, `[]`, `{}`, `:`, `/` (e.g. `API["POST /login (JSON)"]`).
- In `ProjectDocument`, every item inside `diagrams[]` is validated **strictly** (`DiagramDocumentSchema`): every diagram MUST include `id`, `schemaVersion: "1.0.0"`, `createdAt`, and `updatedAt` (ISO-8601 with offset, e.g. `"2027-01-01T00:00:00.000Z"`), every `animation.rules[]` item MUST include `id`, and every `simulationSteps[]` item MUST include `id` and `order` (`0, 1, 2...`).
- In `ProjectDocument`, set `"layouts": {}` so Dagre auto-layout positions Flowchart nodes cleanly without overlap, and ensure `activeDiagramId` matches one `diagrams[].id`.
- Never include `<script>` tags, inline HTML events, or raw coordinates in `mermaidSource`.

### 3. Add Meaningful Animations & Step-by-Step Simulations

Unless the user asks for a static diagram:
- Populate `simulationSteps` (`order: 0, 1, 2...`) walking through the diagram logically, with concise `caption` strings written in **the same language as the user's prompt**.
- Add targeted `animation.rules` on key flows/bottlenecks (`"flow"` for edges/messages; `"highlight"`, `"pulse"`, `"glow"`, `"dash"`, or `"fade"` for nodes) and set `"autoRun": true` when continuous motion helps explain the system.
- Use `"themeId": "clean-modern"` or `"dark-neon"` according to user preference (default `"clean-modern"`).

### 4. Validate Before Delivering

When working in a workspace with Node.js available, save the generated `.json` file and validate it using [validate.mjs](./scripts/validate.mjs):

```bash
node .agents/skills/zippy-diagrammer/scripts/validate.mjs path/to/output.json
```

Fix every reported issue before finishing.

### 5. Deliver According to Environment

- **Coding-agent / workspace environment:** Write the validated `.json` (or `.md`) file to the workspace and give the user the file path plus a 1-line import instruction (`Alt+Shift+I` for a single diagram, `File -> Import Project (.json)` for a project).
- **Chat / web LLM environment (no file system):** Output a single clean, copy-pasteable `json` (or `markdown`) code block with no stray comments inside JSON, followed by a brief import hint.
