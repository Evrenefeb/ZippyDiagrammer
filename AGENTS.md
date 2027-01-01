# AGENTS.md — Zippy Diagrammer

> **Language / Dil:** **English (`AGENTS.md`)** | [Türkçe (`AGENTS_TR.md`)](./AGENTS_TR.md)

This document defines the binding operational rules, current architecture boundaries, new diagram & AI skill maintenance checklists, Q&A communication protocol, and verification commands for all AI coding agents working in the **Zippy Diagrammer** repository.

---

## 1. Project Overview & Tech Stack
- **Product:** A Local-First, 3-column hybrid (live code + interactive visual canvas) diagramming studio with multi-diagram projects, dual-mode **Auto-Run Animation** and step-by-step **Simulation**, TR/EN localization, and AI/Obsidian-compatible exports.
- **Supported Diagram Types (6 Types):**
  1. `flowchart` — React Flow free-editing canvas, Dagre auto-layout, `Subgraph`, 8 connection ports, and `localStorage` position persistence.
  2. `sequence` — LiveMermaid-style structured builder (`Participants`, `Timeline`, 8 arrow styles, nested fragments).
  3. `class` — Visual UML Class / Abstract Class / Interface canvas, 6 relationship arrows, and 8-port handle persistence.
  4. `er` — Entity & Draw.io-style collapsible 2-column Table nodes, Crow's Foot cardinalities, and 8-port handle persistence.
  5. `state` — Visual `stateDiagram-v2` FSM editor, `Compound State`, `event [guard] / action` transitions, and an interactive **FSM Test Runner**.
  6. `folder` — Drag-and-drop visual folder tree editor, local folder upload/scan, and bidirectional ASCII (`├──`, `└──`, `│`) preview.
- **License:** MIT
- **Stack:** React 19, TypeScript (strict), Vite 6, Tailwind CSS 4, `@xyflow/react`, `@dagrejs/dagre`, `mermaid` v11, `lucide-react`, Zustand, Zod, CodeMirror 6, Vitest, React Testing Library, Playwright.
- **Storage:** Zero cloud or backend database. All projects, diagrams, node positions/handles, and language preferences are persisted locally in the browser (`IndexedDB` / `localStorage`).
- **Appearance Mode:** Simplified **Light (`clean-modern`) / Dark (`dark-neon`)** theme switch (`ThemeEditorPanel`, `.theme.json`, and `M6 Freeform` are out of scope).

---

## 2. Golden Rules (Mandatory for All Agents)
1. **Schema & Contract Discipline:** Interfaces and Zod schemas under `src/core/contracts/` and `src/core/schema/` are the single source of truth. Whenever a schema changes, all adapters, importers/exporters, tests, and AI skill files must be synchronized in the same change.
2. **Bidirectional Sync Safety (`R-02`):** Every state mutation must pass `source: 'code' | 'canvas' | 'system'`. Only valid renders/actions are pushed to the `history` snapshot stack.
3. **Deterministic Identifiers (`R-01`):** Animation rules and simulation steps must never bind to Mermaid's transient auto-generated SVG IDs; they must always target the deterministic `data-zd-id` format (`<type>:<kind>:<id>`) produced by the corresponding `DiagramAdapter`.
4. **Security & Obsidian Compatibility (`R-03`, `R-04`):**
   - All imported/exported `.json` diagram and project payloads are strictly validated with Zod (`AIImportPayloadSchema`, `DiagramDocumentSchema`, `ProjectDocumentSchema`).
   - `svgExporter.ts` outputs must **never contain `<script>`, `<iframe>`, `javascript:` URIs, or inline event handlers (`onclick`, etc.)**; animations and simulations are generated purely with CSS `@keyframes`.
   - `customCSS` is strictly scoped to `.zd-canvas-scope`.
5. **Invalid Syntax & Recovery Behavior:** On invalid syntax, `reportSyntaxError` is called, the canvas is cleared, and the red `SyntaxErrorBanner` with an `Undo (Ctrl+Z)` button is shown so the last valid snapshot can be restored in one step from `history`.
6. **Localization (i18n) Requirement:** Never hardcode new user-facing UI strings directly in components; add keys to `src/i18n/types.ts`, `src/i18n/locales/en.ts`, and `src/i18n/locales/tr.ts`, and consume them via `useI18n()`.
7. **AI Skill & Docs Synchronization:** Whenever a new diagram type is added or import/export schemas, `data-zd-id` formats, or effect types change, both `.agents/skills/zippy-diagrammer/` and `docs/ai-import-skill.md` must be updated in lockstep (see **Sections 4 & 5**).
8. **Q&A-First Execution (Clarify Before Coding):** Instead of making assumptions on ambiguous, underspecified, or out-of-scope requirements, stop and ask the user concise questions with recommended options (see **Section 6**).

---

## 3. Current Module & Folder Architecture

```text
ZippyDiagrammer/
├── .agents/skills/zippy-diagrammer/   # Workspace AI Skill (SKILL.md, references/, scripts/validate.mjs)
├── docs/
│   ├── ai-import-skill.md             # Standalone single-file AI Skill guide for GitHub / external LLMs
│   ├── risk-register.md               # Security & performance risk register (R-01 – R-05)
│   └── top-bar-menu-tree.md           # Desktop-style TopBar menu structure
├── src/
│   ├── app/store/                     # useDiagramStore.ts, useProjectStore.ts
│   ├── core/
│   │   ├── adapters/                  # flowchart, sequence, classDiagram, erDiagram, stateDiagram, folderDiagram, metadata, registry
│   │   ├── contracts/                 # Shared interfaces and types
│   │   ├── export/                    # jsonExporter, mdExporter, svgExporter, projectExporter, naiveLanguageExporter, narrativeBuilder
│   │   ├── history/                   # Valid-snapshot Undo/Redo stack
│   │   ├── schema/                    # diagram.schema.ts, project.schema.ts, theme.schema.ts
│   │   ├── storage/                   # local.ts, projectStorage.ts, fileTransfer.ts
│   │   └── templates/                 # presets.ts (6 diagram types + multi-diagram project template)
│   ├── engine/
│   │   ├── animator/                  # Auto-Run / Run SVG DOM animation engine
│   │   ├── simulator/                 # Step-by-step simulation runner + optional caption
│   │   └── themes/                    # clean-modern / dark-neon token mapper
│   ├── i18n/                          # LOCALE_REGISTRY, types.ts, locales/en.ts, locales/tr.ts
│   └── components/
│       ├── layout/                    # AppShell, TopBar, HelpModals, menuCommands, menuLabels
│       ├── sidebar/                   # ProjectPanel, SimulationPanel, CodeEditorPanel, MermaidPreviewPanel
│       ├── canvas/                    # CanvasWorkspace, ContextualToolbar, mermaidRenderer, usePanZoom
│       ├── controls/                  # PlaybackDock, SyntaxErrorBanner
│       ├── modals/                    # ImportAIModal
│       ├── flowchart/                 # Flowchart React Flow canvas, dagreLayout, layoutStorage
│       ├── sequence/                  # SequenceBuilder, SequenceWorkspace
│       ├── classDiagram/              # ClassWorkspace, classModel
│       ├── erDiagram/                 # ErWorkspace, erModel
│       ├── stateDiagram/              # StateWorkspace, stateModel, FSM Test Runner
│       └── folderDiagram/             # FolderWorkspace, folderModel
└── tests/
    ├── unit/                          # Vitest & React Testing Library tests
    ├── e2e/                           # Playwright E2E & performance tests
    └── fixtures/                      # Sample valid/invalid .json and .mmd files
```

---

## 4. Adding a New Diagram Type & Updating AI Skills Checklist

Whenever a new diagram type (e.g. `gantt`, `mindmap`, `architecture`) is added to the application, **all steps below** must be completed in order:

### A. Core Schema & Adapter Layer
1. **Schema:** Add the new type to `DiagramTypeSchema` in `src/core/schema/diagram.schema.ts`.
2. **Model & Adapter:**
   - Implement the bidirectional parser/serializer and deterministic `data-zd-id` generators (`<type>:node:<id>`, `<type>:edge:<from>-><to>:<occ>`) in `src/components/<newType>/<newType>Model.ts`.
   - Implement the `DiagramAdapter` interface (`detect`, `parse`, `annotateSvg`, `applyMutation`, `extractMetadata`, `injectMetadata`, `stripMetadataComments`) in `src/core/adapters/<newType>.ts`.
   - Register the adapter in `src/core/adapters/registry.ts` and export it from `src/core/adapters/index.ts`.

### B. Visual Workspace, Menus, Templates & Exporters
3. **Workspace & UI Integration:**
   - Build the workspace under `src/components/<newType>/` and wire it into `src/App.tsx`.
   - Connect creation, selection, icons, and shortcuts in `src/components/layout/TopBar.tsx`, `src/components/sidebar/ProjectPanel.tsx`, and `src/app/store/useProjectStore.ts`.
4. **Templates & Exporters:**
   - Add at least one **Normal** and **(Simulated)** starter template to `src/core/templates/presets.ts`.
   - Register an English narrator in `NAIVE_NARRATOR_REGISTRY` inside `src/core/export/naiveLanguageExporter.ts`.
   - Update `buildLlmPromptTemplate` in `src/core/export/jsonExporter.ts` with the new `diagramType` and `targetId` format.
5. **Localization (i18n):** Add all labels for the new type to `src/i18n/types.ts`, `src/i18n/locales/en.ts`, and `src/i18n/locales/tr.ts`.

### C. AI Skill & Documentation Synchronization (Mandatory)
So AI assistants can generate valid imports for the new diagram type without errors, **both the workspace skill and the standalone `docs/` guide** must be updated:

6. **Workspace Skill (`.agents/skills/zippy-diagrammer/`):**
   - `SKILL.md`: Add the new type to the frontmatter `description` and the deterministic `targetId` table in Section 2.
   - `references/schema-and-ids.md`: Add the new type to the `diagramType` enum, document its deterministic `targetId` format, and list parser syntax rules (header, special characters, node/edge ID conventions).
   - `references/examples.md`: Add a complete, valid single-diagram `.json` example with simulation steps.
   - `scripts/validate.mjs`: Add the new type to `DIAGRAM_TYPES`, and add exact validation rules to `validateTargetIdFormat(...)` and `validateMermaidHeader(...)`.
7. **Standalone GitHub Skill Guide (`docs/ai-import-skill.md`):**
   - Update the `diagramType` list, deterministic `targetId` & syntax rules, and examples in `docs/ai-import-skill.md` so it stays 100% consistent with `.agents/skills/zippy-diagrammer/`.
8. **Verification:** Validate every new JSON example with `validate.mjs` and add unit tests under `tests/unit/`.

---

## 5. AI Skill Maintenance & Synchronization Rules
Even when no new diagram type is added, both `.agents/skills/zippy-diagrammer/` and `docs/ai-import-skill.md` must be updated simultaneously whenever any of the following change:
- Fields or constraints in `AIImportPayloadSchema`, `DiagramDocumentSchema`, `ProjectDocumentSchema`, or `ZippyMetadataSchema`.
- Allowed values in `AnimationEffectSchema`.
- Any adapter's `data-zd-id` format or syntax parser rules.
- Import behavior in `ImportAIModal` or `parseImportedProjectJson`.

> **Golden Rule:** Never leave schema or `targetId` drift between `.agents/skills/zippy-diagrammer/` (modular workspace skill) and `docs/ai-import-skill.md` (standalone GitHub/external LLM guide).

---

## 6. Q&A Communication Protocol
Before writing code, agents must stop and ask the user **short, clear questions with a recommended option** when:
- Requirements are ambiguous, conflicting, or have multiple valid architectural paths.
- A change requires modifying core schemas/contracts, adding a new dependency, or touching out-of-scope features.
- Do not ask questions that can be answered directly by reading the codebase; inspect relevant files first and only ask genuine product/design decisions.
- Never perform destructive operations or unsolicited `git commit` / `git push` actions without explicit user approval.

---

## 7. Git Branch, Commit & Verification Commands
- **Branch format:** `feat/<short-topic>`, `fix/<short-topic>`, `docs/<short-topic>`
- **Commit format:** Conventional Commits (`feat(scope): ...`, `fix(scope): ...`, `docs(scope): ...`, `test(scope): ...`).
- Inform the user before adding any new dependency to `package.json` or lockfiles.
- Before marking a task done, confirm all relevant verification commands pass:

```bash
npm run typecheck   # Strict TypeScript checks (tsconfig.app.json & tsconfig.node.json)
npm run lint        # ESLint rules
npm run test:unit   # Vitest & React Testing Library unit/component tests
npm run build       # Production build verification (when applicable)
npm run test:e2e    # Playwright E2E tests (for UI / critical flow changes)

# AI Skill JSON validation (whenever skill or examples change):
node .agents/skills/zippy-diagrammer/scripts/validate.mjs <file.json>
```
