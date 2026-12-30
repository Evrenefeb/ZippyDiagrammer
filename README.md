# Zippy Diagrammer

**Zippy Diagrammer** is an open-source (MIT), **Local-First** hybrid Mermaid diagram editor and visual modeling studio. It pairs a live CodeMirror 6 script editor with interactive visual canvases across **6 diagram types**, multi-diagram **Projects**, a dual-mode **Auto-Run Animation & Step-by-Step Simulation** engine, built-in **TR / EN localization**, and AI-ready / Obsidian-safe exports — with zero cloud dependency or backend database.

---

## Key Features

- **Local-First Studio Architecture:** All projects, diagrams, node positions, handle bindings, and preferences are stored locally in the browser (`IndexedDB` / `localStorage`).
- **3-Column Hybrid Workspace:**
  - **Left Panel:** `[ Project | Simulation ]` tabs for managing diagrams inside a project and sequencing simulation steps.
  - **Center Canvas:** Interactive visual builder tailored to the active diagram type.
  - **Right Panel:** Resizable split view with a live **CodeMirror 6** editor (top) and read-only **SVG / ASCII Preview** (bottom).
- **Dual-Mode Animation & Simulation Engine:**
  - **Animation Mode:** Continuous or one-shot CSS `@keyframes` effects (`flow` with animated moving orbs, `pulse`, `glow`, `fade`, `highlight`, `dash`) bound to deterministic `data-zd-id` targets.
  - **Simulation Mode:** Ordered, drag-reorderable walkthrough steps with optional captions displayed inside the floating `PlaybackDock`.
  - Animations and simulations are isolated per diagram inside multi-diagram projects.
- **Desktop-Style `TopBar` & Collision-Free Shortcuts:** Organized `File`, `Edit`, `Diagram`, `View`, `Run`, and `Help` menus, Light/Dark appearance switch, customizable dot grid (color & thickness), and shortcuts designed to avoid browser conflicts.
- **Safety & Obsidian Compatibility:**
  - Zod schema validation for all imported/exported `.json` and project payloads.
  - Standalone `.svg` exports strip all `<script>`, `<iframe>`, inline `on*` events, and `javascript:` URIs — animations run purely via CSS `@keyframes`.
  - Deterministic `data-zd-id` identifiers instead of Mermaid's transient SVG IDs.
  - Immediate `SyntaxErrorBanner` with one-click `Undo (Ctrl+Z)` recovery to the last valid snapshot.

---

## Supported Diagram Types

| Type | Visual Capabilities |
| --- | --- |
| **Flowchart** | React Flow free-editing canvas, 9 node shapes + resizable `Subgraph` containers, 8 connection ports with persisted handle positions, `Curved`/`Straight`/`Step` routing, arrowheads & line styles, Dagre `Auto-arrange`, `Click to place`, box-selection, node colors, and `MiniMap`. |
| **Sequence** | LiveMermaid-inspired structured builder with `Participants` (`participant` / `actor`, `autonumber`, auto-renaming references) and `Timeline` (8 arrow styles, activation, `Note`, nested `loop`/`alt`/`opt`/`par`/`critical`/`break` fragments). |
| **Class Diagram** | Visual UML canvas with **Class** (bold), **Abstract Class** (bold + italic `<<ClassName>>`), and **Interface** (normal title, methods-only). Supports 6 relationship connectors (`Association`, `Inheritance`, `Composition`, `Aggregation`, `Dependency`, `Relationship ..|>`), inline member editing, color styling, and 8-port handle persistence. |
| **ER Diagram** | LiveMermaid-style **Entity** boxes and Draw.io-inspired collapsible 2-column **Table** nodes (`PK \| UniqueID`, clickable `PK/FK/UK` cycle, expandable rows). Crow's Foot cardinality (`Zero or one`, `Exactly one`, `Zero or more`, `One or more`), `Identifying (solid)` toggle, default Many-to-many (`}o--o{`) connections, and 8-port persistence. |
| **State Machine (FSM)** | Visual `stateDiagram-v2` editor with `State`, `Initial [*]`, `Final [*]`, `Choice <<choice>>`, resizable nested **`Compound State`** workflows, structured `event [guard] / action` transitions, bottom-up Dagre layout, and a built-in **Interactive FSM Test Runner** (`Test FSM`) to fire events live with step-back & history trace. |
| **Folder Structure** | UtilityCove-inspired **Visual Editor** (drag-and-drop grip handle to reorder/nest, inline rename, hover actions), **Upload Folder** (local directory scan with optional `node_modules`/`.git`/`dist`/`build` filter), and **ASCII Preview** (`├──`, `└──`, `│`) synced bidirectionally with the script panel. |

---

## Export & Import Formats

- **AI-Ready JSON (`.json`):** Schema-validated diagram document with embedded theme, animation rules, and simulation steps, plus a one-click **Copy AI Prompt Template**.
- **Markdown + Simulation Narrative (`.md`):** GitHub/Obsidian-friendly fenced diagram block with lossless `%% @zd-meta` comments and readable execution walkthroughs.
- **Obsidian-Safe Animated SVG (`.svg`):** Self-contained, `<script>`-free SVG with pure CSS `@keyframes` animations and optional simulation captions.
- **English Naive Language Export (`.txt` / `.md`):** Deterministic, local-only natural-language descriptions generated directly from diagram ASTs (no external LLM required) for all 6 diagram types:
  - **Plain Language — Prose (`.txt`):** Clean paragraph narration.
  - **Plain Language — Structured (`.md`):** Overview paragraph + bulleted step-by-step flow + walkthrough highlights.
- **Project Packages (`.json` / `.md`):** Export and import entire multi-diagram projects with layouts, animations, and simulation steps intact.

---

## Built-In Templates

Every diagram type ships with English starter templates under **`Diagram → Diagram Type → <Type> → Templates`** — each available in both **Normal** and **(Simulated)** variants:

- **Flowchart:** `Microservice Request Flow`, `Approval & Error Handling`
- **Sequence:** `API Authentication Flow`
- **Class Diagram:** `E-Commerce Domain Model`, `GUI Window & Shapes`
- **ER Diagram:** `Academic Research Schema`
- **Folder Structure:** `Project Starter Tree`
- **State Machine:** `Order Processing FSM`

A full multi-diagram project template is available under **`File → Project Templates → E-Commerce Full-Stack Project`**, creating all 6 diagram types together with preconfigured simulations.

---

## Localization (i18n)

Zippy Diagrammer includes a modular, contributor-friendly localization system in [`src/i18n/`](./src/i18n/):

- Built-in languages: **English (`en`)** and **Turkish (`tr`)**.
- Automatically resolves initial language via `localStorage('zd:locale')` → browser `navigator.language` → `'en'` fallback.
- Switch languages anytime from the globe dropdown in the `TopBar` (between Undo/Redo and Light/Dark toggle).

### Adding a New Language

1. Copy [`src/i18n/locales/en.ts`](./src/i18n/locales/en.ts) to `src/i18n/locales/<code>.ts` and translate all keys matching `LocaleDictionary`.
2. Register the new locale in `LOCALE_REGISTRY` inside [`src/i18n/index.ts`](./src/i18n/index.ts).

---

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:5173/` in your browser.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local Vite development server |
| `npm run build` | Type-check and build production bundle to `dist/` |
| `npm run preview` | Preview the built production app locally |
| `npm run typecheck` | Run strict TypeScript checks (`tsconfig.app.json` & `tsconfig.node.json`) |
| `npm run lint` | Run ESLint across the repository |
| `npm run test:unit` | Run Vitest unit & component tests |
| `npm run test:e2e` | Run Playwright E2E and performance tests |

---

## Keyboard Shortcuts (Highlights)

| Shortcut | Action |
| --- | --- |
| `Ctrl+S` | Save active project locally |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo (also recovers from syntax errors) |
| `Ctrl+B` / `Alt+Shift+B` | Toggle left / right sidebar |
| `Alt+Shift+F` / `S` / `C` / `E` / `D` / `M` | Add new Flowchart / Sequence / Class / ER / Folder / State diagram |
| `Alt+Shift+I` | Open AI JSON / Markdown import modal |
| `Ctrl+/` | Open Keyboard Shortcuts modal |

---

## Project Structure

```text
src/
├── app/store/            # Zustand stores (diagram, project, history)
├── components/
│   ├── canvas/           # Legacy Mermaid SVG pan/zoom canvas & toolbars
│   ├── classDiagram/     # Class Diagram visual editor & AST model
│   ├── controls/         # PlaybackDock & SyntaxErrorBanner
│   ├── erDiagram/        # ER Diagram visual editor, Table nodes & Crow's Foot markers
│   ├── flowchart/        # Flowchart React Flow workspace & Dagre layout
│   ├── folderDiagram/    # Folder Structure tree editor, upload & ASCII sync
│   ├── layout/           # AppShell, TopBar, HelpModals & menu commands
│   ├── modals/           # ImportAIModal
│   ├── sequence/         # Sequence structured builder & split workspace
│   ├── sidebar/          # ProjectPanel, SimulationPanel, CodeEditorPanel, MermaidPreviewPanel
│   └── stateDiagram/     # State Machine (FSM) canvas, compound states & live test runner
├── core/
│   ├── adapters/         # DiagramAdapter implementations & registry
│   ├── contracts/        # Core TypeScript interfaces
│   ├── export/           # JSON, Markdown, Obsidian SVG, Project & Naive Language exporters
│   ├── history/          # Snapshot-based Undo/Redo stack
│   ├── schema/           # Zod schemas for documents, projects & themes
│   ├── storage/          # Local-First IndexedDB/localStorage adapters & safe file helpers
│   └── templates/        # Built-in diagram & project template presets
├── engine/
│   ├── animator/         # Auto-run CSS @keyframes animation engine
│   ├── simulator/        # Step-by-step simulation engine
│   └── themes/           # Light / Dark mode design tokens
└── i18n/                 # Modular TR / EN localization registry & dictionaries
```

---

## Tech Stack

- **UI & State:** React 19, TypeScript 5.7 (strict), Tailwind CSS v4, `lucide-react`, Zustand
- **Diagrams & Editors:** Mermaid v11, `@xyflow/react` (React Flow), `@dagrejs/dagre`, CodeMirror 6
- **Validation & Testing:** Zod, Vitest, React Testing Library, Playwright

---

## License

Released under the [MIT License](./LICENSE).
