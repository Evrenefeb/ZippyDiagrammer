# Changelog

> **Language:** **English (`CHANGELOG.md`)** | [Türkçe (`CHANGELOG_TR.md`)](./CHANGELOG_TR.md)

All notable changes to this project are documented in this file by version.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) principles.

---

## [0.9.3] - 2027-01-01 — AI Import Skill, Updated Agent Guidelines & English Standardization

`v0.9.3` introduces a workspace AI skill and standalone guide for generating validated Zippy Diagrammer imports, refreshes `AGENTS.md` (with `AGENTS_TR.md`) for the 6-diagram architecture and skill-maintenance workflow, and standardizes docs, source messages/comments, and tests to English.

### Added
- **Workspace AI Import Skill (`.agents/skills/zippy-diagrammer/`):**
  - `SKILL.md` with progressive-disclosure workflow for single-diagram (`AIImportPayload`), multi-diagram project (`ProjectDocument`), and optional Markdown (`%% @zd-meta`) generation.
  - `references/schema-and-ids.md` documenting exact schema constraints and deterministic `data-zd-id` / parser rules for all 6 diagram types (`flowchart`, `sequence`, `class`, `er`, `state`, `folder`).
  - `references/examples.md` with validated JSON examples for all 6 diagram types, a multi-diagram project, and Markdown metadata.
  - `scripts/validate.mjs` zero-dependency Node.js validator for single-diagram and project JSON payloads.
- **Standalone GitHub AI Import Guide (`docs/ai-import-skill.md`):** Self-contained single-file skill/prompt guide ready for external LLMs (ChatGPT, Claude, Gemini, Cursor).
- **Turkish Reference Copies:** Kept `AGENTS_TR.md`, `CHANGELOG_TR.md`, and `PROMPT_TR.md` alongside their English primary counterparts.

### Changed
- **`AGENTS.md` Overhaul:** Replaced the completed M0–M5 wave ownership tables with the current 6-diagram architecture, i18n/schema golden rules, Q&A-first protocol, and mandatory new-diagram & AI skill synchronization checklists.
- **English Standardization:** Translated `CHANGELOG.md`, `PROMPT.md`, `docs/top-bar-menu-tree.md`, `docs/risk-register.md`, `src/components/layout/menuLabels.ts`, error messages (`projectExporter.ts`, `themeEngine.ts`, `mermaidRenderer.ts`), inline comments across `src/`, fixtures (`valid-diagram.json`, `valid-project.json`), unit tests, and Playwright E2E tests (pinned to `zd:locale = 'en'`).
- **About Modal Version (`HelpModals.tsx`):** Updated displayed version string to `v0.9.3`.

---

## [0.9.2] - 2026-12-30 — Diagram & Project Templates and Menu Reorganization

`v0.9.2` adds both normal and simulated starter templates for all 6 diagram types, a one-click multi-diagram project template creating all 6 diagrams together, and a type-scoped `Templates` menu layout.

### Added
- **Diagram Templates (`src/core/templates/presets.ts`):** All template contents are in English, and every template is provided in both **Normal** and **(Simulated)** (with preconfigured `simulationSteps` and captions) variants:
  - **Flowchart:** `Microservice Request Flow`, `Approval & Error Handling`
  - **Sequence:** `API Authentication Flow`
  - **Class Diagram:** `E-Commerce Domain Model` and **`GUI Window & Shapes`** from the reference design (`Frame`, `Window`, `Event`, `DrawingContext`, `ConsoleWindow`, `DialogBox`, `DataController`, `<<abstract>> Shape`, `Circle`, `Rectangle`, `Polygon`, `Point`)
  - **ER Diagram:** **`Academic Research Schema`** from the reference design (`Position`, `Paper`, `Researcher`, `LabAssistant`, `Professor`, `Project`, `School`, `Professor_School`, `Institution`)
  - **Folder Structure:** `Project Starter Tree`
  - **State Machine:** `Order Processing FSM`
- **Project Template (`E-Commerce Full-Stack Project`):** Create a new project containing all 6 diagram types (Flowchart, Sequence, Class, ER, State Machine, Folder Structure) with simulation steps in one click via `File → Project Templates` (`useProjectStore.createProjectFromTemplate`, `addDiagramFromTemplate`).

### Changed
- **Type-Scoped `Templates` Menu (`TopBar.tsx`):** Removed the old global `Diagram → Preset Templates` menu and moved templates under each diagram type's submenu (`Diagram → Diagram Type → <Type> → Templates`).
- **Auto Simulation Mode:** Opening a `(Simulated)` template or a project template containing simulation steps automatically switches playback mode to `simulation`.
- **i18n Updates (`types.ts`, `tr.ts`, `en.ts`):** Added `Project Templates` and `Templates` localization keys.

---

## [0.9.1] - 2026-12-30 — Localization (i18n), Naive Language Export & 4 New Diagram Types

`v0.9.1` introduces the modular TR/EN localization system, deterministic English Naive Language export, and 4 new visual diagram workspaces (**Class**, **ER**, **Folder Structure**, **State Machine**).

### Added
- **Modular Localization / i18n System (`src/i18n/`, commit `f3a1498`):**
  - Contributor-friendly registry-based `LOCALE_REGISTRY`, automatic browser language detection (`localStorage('zd:locale')` → `navigator.language` → `'en'` fallback), and complete **English (`en`)** and **Turkish (`tr`)** dictionaries (`types.ts`, `locales/en.ts`, `locales/tr.ts`).
  - Language selector dropdown on the `TopBar` between Undo/Redo and the Light/Dark toggle (`data-testid="language-dropdown-btn"`).
  - Hardcoded UI and store default strings localized via `useI18n()` (added `tests/unit/i18n.test.ts`).
- **English Naive Language Export (`src/core/export/naiveLanguageExporter.ts`, commit `a3dca5e`):**
  - Deterministic AST → natural English narration engine requiring zero external LLM/API calls, backed by an extensible `NAIVE_NARRATOR_REGISTRY`.
  - **Prose (`.txt`)** plain paragraph and **Structured (`.md`)** overview + bulleted step-by-step flow formats (`Diagram → <Type> → Export`).
  - Supports all 6 diagram types (`flowchart`, `sequence`, `class`, `er`, `folder`, `state`) and optional simulation steps.
- **Class Diagram Workspace (`src/components/classDiagram/`, `src/core/adapters/classDiagram.ts`, commits `8893ba5`, `ebfd282`):**
  - LiveMermaid-style React Flow canvas: `+ Class` (bold title), `+ Abstract Class` (**bold + italic** `<<ClassName>>`), `+ Interface` (normal title, `[+ Method]` only).
  - 6 relationship arrows (`Association`, `Inheritance`, `Composition`, `Aggregation`, `Dependency`, `Relationship ..|>`), double-click inline title/member editing, color pickers, 8 ports, and `zd:class-handles:<diagramId>` pinpoint persistence.
- **ER Diagram Workspace (`src/components/erDiagram/`, `src/core/adapters/erDiagram.ts`, commit `f69aa3e`):**
  - `+ Entity` (LiveMermaid-style) and Draw.io-inspired collapsible 2-column `+ Table` (`PK | UniqueID`, add/edit rows, click to cycle `PK/FK/UK`) nodes.
  - Crow's Foot cardinality markers (`Zero or one`, `Exactly one`, `Zero or more`, `One or more`), `Identifying (solid)` solid/dashed toggle, default **Many-to-many (`}o--o{`)** connectors, and 8-port pinpoint persistence.
- **Folder Structure Diagram (`src/components/folderDiagram/`, `src/core/adapters/folderDiagram.ts`, commit `4d75165`):**
  - UtilityCove-inspired `Visual Editor` (drag-and-drop reordering and nesting, double-click rename, add child folder/file, add root folder), `Upload Folder` (local directory scan with `node_modules`/`.git`/`dist`/`build` filter), and `ASCII Preview` (`/` toggle, copy, download `.txt`).
  - Bidirectional ASCII (`├──`, `└──`, `│`) sync with the top-right Code panel and bottom-right Preview panel; `text` fenced code block support in `.md` exports.
- **State Machine (FSM) Diagram & Interactive Test Runner (`src/components/stateDiagram/`, `src/core/adapters/stateDiagram.ts`, commits `48f057b`, `828c884`):**
  - PixelOkay-inspired visual FSM workspace: `State`, `Initial [*]`, `Final [*]`, `Choice <<choice>>`, resizable **`Compound State`**, and `event [guard] / action` transition labels.
  - Live **Interactive FSM Test Runner** (`Test FSM`): highlights active state and parent compound state, clickable event triggers, `Step Back`, `Reset`, and transition history trace.

### Fixed
- **Class Diagram Pinpoint Connections (`ebfd282`):** Fixed edges always snapping to the `top-left` port by persisting `sourceHandle`/`targetHandle` in `localStorage` (`zd:class-handles:<diagramId>`) and swapping handles when direction reverses.
- **State Diagram Compound Layout Crash (`828c884`):** Fixed `@dagrejs/dagre` throwing `TypeError: Cannot set properties of undefined (setting 'rank')` on compound edges connecting directly to parent nodes by introducing a two-pass (bottom-up) non-compound Dagre layout with a `try/catch` grid fallback.

---

## [0.9.0] - 2026-12-30 — Studio UI, Multi-Diagram Projects & Quality Assurance (`M5`)

`v0.9.0` completes the 3-column hybrid studio layout, multi-diagram project management, simulation isolation, customizable dot grid, Light/Dark simplification, and full Vitest + Playwright E2E + performance/security test suite.

### Added
- **Multi-Diagram Project System (`useProjectStore`, `ProjectPanel`, `projectStorage`, `projectExporter`):** Create, rename, duplicate, and delete multiple Flowchart and Sequence diagrams inside a single project, and import/export `.json` (Project Package with layouts, simulations, and animations) or `.md` (Project Summary).
- **Simulation & Animation Isolation:** Switching diagrams or changing diagram types preserves each diagram's embedded `simulationSteps` and `animation.rules` and resets playback engines automatically.
- **3-Column Studio Layout (`AppShell`, `MermaidPreviewPanel`):** Left `[ Project | Simulation ]` sidebar, center interactive canvas, and right resizable `50% / 50%` live `CodeEditorPanel` + read-only `MermaidPreviewPanel`.
- **Desktop-Style `TopBar` & Collision-Free Shortcuts (`TopBar`, `menuCommands`, `menuLabels`, `HelpModals`):** `File` (Project), `Edit`, `Diagram` (per-type `New` / `Import` / `Export` + direction + templates), `View` (Light/Dark + customizable color/size `Grid` submenu), `Run`, and `Help` menus with collision-free `Alt+Shift+*` / `Ctrl+*` shortcuts.
- **Simulation-Aware Exports (`narrativeBuilder`, `svgExporter`, `mdExporter`):** Step-by-step readable simulation/animation narratives inside `.md` and LLM Prompt Template outputs; pure CSS `@keyframes` simulation timeline and optional `caption` bar inside `.svg` exports.
- **Milestone 5 Tests & Risk Audit (`M5.1` – `M5.3`):**
  - `tests/fixtures/` sample `.json`/`.mmd` files plus `project.test.ts`, `exporters.test.ts`, `ProjectPanel.test.tsx`, `ImportAIModal.test.tsx` (12 files, 94/94 Vitest tests).
  - `tests/e2e/app.spec.ts`, `tests/e2e/export.spec.ts`, `tests/e2e/performance.spec.ts` (9/9 Playwright E2E + 55-node performance test).
  - `docs/risk-register.md` (`R-01` – `R-05` security and performance audit record).

### Changed
- **Light / Dark Simplification:** Removed the custom theme editor (`ThemeEditorPanel`) and `.theme.json` import/export in favor of a streamlined Light and Dark appearance toggle.
- **Scope Update:** Removed the `Freeform` (`M6`) phase from project scope.

### Fixed
- **`SyntaxErrorBanner` in Flowchart Mode:** `FlowchartWorkspace` now invokes `reportSyntaxError` on invalid Mermaid syntax so the bottom recovery banner (`Undo (Ctrl+Z)`) activates properly.

---

## [0.5.0] - 2026-12-29 — Wave 5 (AI-Ready Export/Import, Obsidian SVG & LiveMermaid Visual Editors)

Wave 5 (`M4.1`, `M4.2`, `M4.3`) delivered AI-ready import/export, Obsidian-safe `<script>`-free CSS `@keyframes` `.svg` export, and LiveMermaid-inspired visual diagram editors.

### Added

#### `M4.1` — AI-Ready JSON & Markdown Export (commit `5570d3d`)
- **`jsonExporter.ts` (`src/core/export/jsonExporter.ts`):** `DiagramDocumentSchema` and `AIImportPayloadSchema` (Zod `R-04`) validated `exportDiagramToJson`, deterministic `data-zd-id` `buildLlmPromptTemplate`, and one-click `copyLlmPromptTemplate` (*"Copy Prompt Template"*).
- **`mdExporter.ts` (`src/core/export/mdExporter.ts`):** GitHub/Obsidian-compatible `exportDiagramToMarkdown` embedding lossless `%% @zd-meta` animation/simulation/theme metadata and `extractMermaidFromMarkdown`.

#### `M4.2` — AI Import Modal & TopBar Integration
- **`ImportAIModal.tsx` (`src/components/modals/ImportAIModal.tsx`):** Modal validating pasted or uploaded `.json` / `.md` / `.mmd` payloads against `AIImportPayloadSchema` and adapter syntax parsing, importing via `useDiagramStore.importAIPayload(...)` with one-click *"Copy Prompt Template"*.
- **`TopBar.tsx` & `App.tsx`:** Wired `Import AI`, `.json`/`.md`/`.svg` downloads, and `Copy Prompt Template` actions.

#### `M4.3` — Obsidian-Safe `<script>`-Free CSS `@keyframes` SVG Export
- **`svgExporter.ts` (`src/core/export/svgExporter.ts`):** Strips `<script>`, `<iframe>`, `on*` inline events, and `javascript:` URIs on cloned SVGs (`R-03`, `R-04`), embedding `--zd-*` theme variables, scoped `customCSS`, and pure CSS `@keyframes` animations (including moving `flow` orbs) inside `<style>`.

#### LiveMermaid-Style Visual Editors & UX Improvements (commits `22afc07`, `5570d3d`)
- **Sequence Structured Builder (`src/components/sequence/`):** `Participants` (`autonumber`, `participant`/`actor`, reordering, reference-updating double-click rename) + `Timeline` (8 arrow styles, activation, single/multi-participant `Note`, nested `loop`/`alt`/`opt`/`par`/`critical`/`break` fragments) with draggable split view (`SequenceWorkspace.tsx`).
- **Flowchart Free-Editing Canvas (`src/components/flowchart/`):** `@xyflow/react` + `@dagrejs/dagre` canvas with 10 draggable shapes + `Subgraph`, 8 edge/corner ports (`ConnectionMode.Loose`), `Auto-arrange`, `Click to place`, `Curved`/`Straight`/`Step` routing, node color pickers, arrowheads/styles, `MiniMap`, clipboard shortcuts, and per-document `localStorage` (`zd:layout:<docId>`) layout/handle persistence.
- **Animation & Simulation Engine Improvements:** Added moving orb layer to `flow` effect; moved `+` button to the bottom in `SimulationPanel`, added `Delete All` and draft-buffered `CaptionInput`; reduced `PlaybackDock` `MutationObserver` overhead.

### Fixed
- **Canvas Zoom Sharpness & Simulation Stability:** Resolved zoom blur caused by `will-change-transform`, infinite `MutationObserver` loops, node teleporting from `transform: scale()`, and Flowchart arrow port/direction/style bugs (`Reverse direction`, `Source/Target tip`, `Open`).

---

## [0.4.0] - 2026-12-28 — Wave 4 (Animator Engine, Step Simulator & PlaybackDock)

Wave 4 sub-milestones (`M3.1` → `M3.2` → `M3.3`) were implemented sequentially against the frozen core contracts with full verification (`typecheck`, `lint`, `vitest`, `build`).

### Added

#### `M3.1` — Automated SVG DOM Animator Engine (commit `f444552`)
- **`ZippyAnimatorEngine` (`src/engine/animator/animatorEngine.ts`, `index.ts`):**
  - Implements `AnimatorEngine`, binding strictly to deterministic `[data-zd-id]` targets (`R-01`) and generating `<script>`-free pure CSS `@keyframes` (`buildCssAnimations` — `R-03`, `R-04`) for `flow`, `pulse`, `glow`, `fade`, `highlight`, and `dash`.
  - Supports one-shot **`Run`** (`run()`) with automatic DOM cleanup and continuous **`Auto-Run`** (`setAutoRun()`).
- **Unit Tests (`tests/unit/engines.test.ts`):** Added deterministic `data-zd-id` targeting, timer cleanup, re-render persistence, and CSS injection safety tests.

#### `M3.2` — Step-by-Step Simulator Engine (commit `ebbbd85`)
- **`ZippySimulatorEngine` (`src/engine/simulator/simulatorEngine.ts`, `index.ts`):**
  - Steps through ordered `simulationSteps` (`play`, `pause`, `next`, `prev`, `goToStep`, `reset`) with bounds guards at first/last step.
  - Highlights active `[data-zd-id]` element while dimming inactive elements, normalizing blank values to `null` for optional **`activeCaption`**.
- **Unit Tests (`tests/unit/engines.test.ts`):** Added ordering, bounds protection, `play/pause/resume/reset` lifecycle, and `caption` normalization tests.

#### `M3.3` — Simulation Panel & Dual-Mode `PlaybackDock`
- **`SimulationPanel.tsx` (`src/components/sidebar/SimulationPanel.tsx`):** Drag-and-drop and keyboard-reorderable step cards (`data-zd-id` target picker, effect type, duration, optional `caption`, `+ Add Step`, and delete).
- **`PlaybackDock.tsx` (`src/components/controls/PlaybackDock.tsx`):**
  - Floating `[ Animation | Simulation ]` control bar linked to `.zd-canvas-scope svg` via `MutationObserver`.
  - **Animation Mode:** `Run` / `Stop` buttons, `Auto-Run` toggle, and active rule count.
  - **Simulation Mode:** `Previous`, `Play/Pause`, `Next`, `Reset` buttons, step counter (`2 / 5`), and conditional caption strip rendered only when the active step has a non-empty `caption`.
- **Component Tests (`tests/unit/components/PlaybackDock.test.tsx`) & Wiring (`src/App.tsx`):** RTL tests for mode switching, conditional `caption` visibility, and playback controls wired into `AppShell`.

---

## [0.3.0] - 2026-12-28 — Wave 3 (Hybrid UI, CodeMirror Editor, Canvas & Theme System)

Wave 3 sub-milestones (`M2.1`, `M2.2`, `M2.3`, `M2.4`, `M2.5`) were developed in parallel across 5 isolated branches, merged cleanly into `main`, and integrated in `src/App.tsx`.

### Added

#### `M2.1` — App Shell & TopBar (`feat/m2-1-app-shell-topbar`, commit `6b750bc`)
- **`TopBar.tsx` (`src/components/layout/TopBar.tsx`):** `48px` dark studio top bar with file selector/save/delete menu, inline title editing, `Structured` tab, `Flowchart`/`Sequence` switcher, `Undo/Redo` (`Ctrl+Z` / `Ctrl+Y`), and `.json`/`.md`/`.svg` export menu.
- **`AppShell.tsx` (`src/components/layout/AppShell.tsx`):** Three-pane desktop workspace with resizable `320px–420px` left sidebar and non-blocking `playbackDockSlot` / `errorBannerSlot` overlays.

#### `M2.2` — Live Code Editor (`feat/m2-2-code-editor`, commit `df4beb3`)
- **`CodeEditorPanel.tsx` & `src/components/sidebar/code/`:** `CodeMirror 6` live Mermaid editor with **250ms debounce** emitting `source: 'code'`, `externalSyncAnnotation` loop guard (`R-02`), and lossless `%% @zd-meta` show/hide toggle.

#### `M2.3` — Interactive Canvas & `ContextualToolbar` (`feat/m2-3-canvas-toolbar`, commit `008afd5`)
- **`mermaidRenderer.ts`:** Adapter-first validation, `DOMParser` + `document.importNode` `<script>`-free SVG insertion, and deterministic `data-zd-id` / `data-zd-kind` annotation (`R-01`).
- **`usePanZoom.ts` & `CanvasWorkspace.tsx`:** Dotted studio grid Pan/Zoom canvas (`Fit to View`, `Reset Zoom`), `--zd-*` theme variable binding, canvas clearing on `syntaxError`, and `[data-zd-id]` selection frame.
- **`ContextualToolbar.tsx`:** Miro/ArkDraw-style floating toolbar on selected elements (`+ Add Connected Node`, `Edit Label`, `Select Animation`, `Add to Simulation`, `Delete` — all tagged `source: 'canvas'`).

#### `M2.4` — Error & Recovery Banner (`feat/m2-4-error-banner`, commit `eb505b7`)
- **`SyntaxErrorBanner.tsx` & `tests/unit/components/SyntaxErrorBanner.test.tsx`:** Red alert banner (`role="alert"`) displaying syntax error message + line/column badge and **`Undo (Ctrl+Z)`** triggering `undoToLastValid('system')` (6 RTL tests).

#### `M2.5` — Theme Engine & `ThemeEditorPanel` (`feat/m2-5-theme-system`, commit `f1fb0c8`)
- **`src/engine/themes/`:** *Clean Modern*, *Dark Neon*, and *Minimal Sketch* presets, `--zd-*` CSS variable mapper (`tokensToCssVariables`), comment-stripping `.zd-canvas-scope` CSS scoper (`scopeCustomCss` — `R-04`), and Zod-validated `parseThemeJson`.
- **`ThemeEditorPanel.tsx` & `tests/unit/components/ThemeEditorPanel.test.tsx`:** Preset cards, UI-first token controls, `.theme.json` import/export, and collapsible **Advanced Custom CSS** section (5 RTL & security tests).

#### Wave 3 Live Integration (`src/App.tsx`)
- Wired `LocalStorageAdapter`, `defaultAdapterRegistry`, `resolveThemeDefinition`, `AppShell`, `CodeEditorPanel`, `ThemeEditorPanel`, `CanvasWorkspace`, and `SyntaxErrorBanner`.

### Fixed
- **Mermaid v11 SVG Theme Specificity (`src/components/canvas/CanvasWorkspace.tsx`):** Fixed Mermaid v11 inline `#zd-mermaid-*` ID selectors overriding `.zd-canvas-scope` theme rules.

---

## [0.2.0] - 2026-12-28 — Wave 2 (CI & Tests, Local Storage, Store/History, Adapters)

Wave 2 sub-milestones (`M0.3`, `M1.1`, `M1.2`, `M1.3`) were built in parallel across 4 isolated branches and merged cleanly into `main`.

### Added

#### `M0.3` — CI & Test Infrastructure (`feat/m0-3-ci-test-setup`, commit `4ee90ed`)
- **Vitest (`vitest.config.ts`):** `jsdom` environment, `@` (`./src`) alias, and `tests/unit/**/*.{test,spec}.{ts,tsx}` pattern.
- **Playwright (`playwright.config.ts`):** `Desktop Chrome` (`chromium`) project, `tests/e2e` directory, and local preview (`http://127.0.0.1:4173`) `webServer`.
- **GitHub Actions CI (`.github/workflows/ci.yml`):** Automated `npm ci`, `npm run typecheck`, `npm run lint`, `npm run test:unit`, and `npm run build` on `main` and `feat/**`.

#### `M1.1` — Local Storage Layer & Safe File Transfer (`feat/m1-1-local-storage`, commit `9e1f4c8`)
- **`LocalStorageAdapter` (`src/core/storage/local.ts`, `errors.ts`):** Local-first `StorageAdapter` (`IndexedDB` + automatic `localStorage` fallback), strict Zod validation (`R-04`), corrupt record isolation, and `StorageQuotaExceededError`.
- **Safe File Transfer (`src/core/storage/fileTransfer.ts`):** `sanitizeFilename` (Turkish character transliteration, path traversal blocking, Windows reserved device protection) and `BrowserFileTransferService`.
- **Unit Tests (`tests/unit/storage.test.ts`):** 16 unit tests covering CRUD, Zod validation, quota handling, and filename safety.

#### `M1.2` — Zustand Store & Valid-Snapshot History Stack (`feat/m1-2-zustand-history`, commit `e829eb0`)
- **`DiagramHistoryStack` (`src/core/history/historyStack.ts`):** Deep-cloned read-only `HistorySnapshot` stack (`maxSize = 50`) suppressing duplicate consecutive states (`R-02`).
- **`useDiagramStore` (`src/app/store/useDiagramStore.ts`):** Mandatory `source: 'code' | 'canvas' | 'system'` tracking, loop prevention (`R-02`), and single-step invalid syntax recovery via `undoToLastValid()` / `undo()`.
- **Unit Tests (`tests/unit/history.test.ts`):** 12 unit tests covering boundary cases, error recovery, and sync loop prevention.

#### `M1.3` — Flowchart & Sequence Adapters (`feat/m1-3-adapters`, commit `4be4d08`)
- **`%%` Metadata Codec (`src/core/adapters/metadata.ts`):** Lossless Zod-validated `extractMetadata`, `injectMetadata`, and `stripMetadataComments` for `%% @zd-meta` comments.
- **`FlowchartAdapter` & `SequenceAdapter` (`src/core/adapters/flowchart.ts`, `sequence.ts`, `registry.ts`):** Parsing, line-numbered syntax errors, canvas mutations, and deterministic `data-zd-id` / `data-zd-kind` SVG annotation (`R-01`).
- **Unit Tests (`tests/unit/adapters.test.ts`):** 16 unit tests for deterministic ID stability, metadata roundtrip/strip, and canvas mutations.

---

## [0.1.0] - 2026-12-28 — Wave 1 (Project Scaffold, Contracts & Zod Schemas)

The sequential foundation wave (`M0.1` and `M0.2`) established the repository scaffold and frozen core contracts used by waves `M1–M5`.

### Added

#### `M0.1` — Project Scaffold, Dependencies & Documentation (commit `9cffcee`)
- **Configuration & Tooling:** Git repository (`main`), `.gitignore`, `package.json`, `tsconfig.json` / `tsconfig.app.json` / `tsconfig.node.json` (`strict: true`, `noUncheckedIndexedAccess: true`, `@/*` alias), `vite.config.ts`, and `eslint.config.js`.
- **Dependencies:** React 19, TypeScript 5.7, Vite 6, Tailwind CSS v4, Mermaid, Zustand, Zod, `lucide-react`, CodeMirror 6, Vitest, React Testing Library, Playwright, and ESLint.
- **Starter Files:** `index.html`, `src/main.tsx`, `src/App.tsx`, `src/index.css` (`--zd-*` tokens), MIT `LICENSE`, and `README.md`.

#### `M0.2` — Frozen Zod Schemas & Core Contracts (commit `378d0a5`)
- **Zod Schemas (`src/core/schema/`):** `theme.schema.ts`, `diagram.schema.ts`, and barrel `index.ts`.
- **Core Contracts (`src/core/contracts/`):** `common.ts`, `adapter.ts`, `storage.ts`, `history.ts`, `engine.ts`, `export.ts`, `store.ts`, and barrel `index.ts`.
