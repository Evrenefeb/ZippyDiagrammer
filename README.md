# Zippy Diagrammer

**Zippy Diagrammer** is an open-source (MIT), Local-First, hybrid Mermaid diagram editor combining a live CodeMirror 6 editor with a Miro/ArkDraw-style interactive canvas, a dual-mode **Animation & Step Simulation** engine, customizable CSS-variable themes, and AI-ready / Obsidian-compatible exports.

## Key Features

- **Hybrid Editing (Code + Canvas):** Live Mermaid editor (~250ms debounce, toggleable `%%` metadata comments) paired with pan/zoom canvas and a contextual node/edge toolbar.
- **Modular Diagram Adapters:** Extensible `DiagramAdapter` architecture (`Flowchart` and `Sequence` in MVP) with deterministic `data-zd-id` SVG element mapping.
- **Dual-Mode Playback (`PlaybackDock`):**
  - **Animation Mode:** Continuous SVG DOM animations (`flow`, `pulse`, `glow`, `fade`, `highlight`, `dash`) with `Run` and `Auto-Run`.
  - **Simulation Mode:** Ordered step-by-step walkthroughs with optional per-step captions.
- **Theme Engine:** Built-in presets (*Clean Modern*, *Dark Neon*, *Minimal Sketch*), UI-first token editor (`--zd-*` CSS variables), `.theme.json` import/export, and canvas-scoped custom CSS.
- **Local-First & Safe Exports:**
  - Browser-only persistence via `StorageAdapter` (`IndexedDB` / `localStorage`) — no cloud or database required.
  - Zod-validated AI-ready `.json`, `%%`-annotated `.md`, and `<script>`-free pure CSS `@keyframes` `.svg` exports for Obsidian and Markdown viewers.

## Tech Stack

- **UI & State:** React 19, TypeScript (strict), Vite, Tailwind CSS v4, `lucide-react`, Zustand, CodeMirror 6
- **Diagrams & Validation:** Mermaid, Zod
- **Testing & Quality:** Vitest, React Testing Library, Playwright, ESLint

## Getting Started

```bash
npm install
npm run dev
```

## Verification Commands

```bash
npm run typecheck   # Strict TypeScript check
npm run lint        # ESLint flat-config check
npm run test:unit   # Vitest unit & schema suite
npm run build       # Production bundle verification
```

## Project Structure

```text
src/
├── core/
│   ├── contracts/   # Frozen core interfaces (DiagramAdapter, StorageAdapter, Engines, Store)
│   ├── schema/      # Frozen Zod schemas (diagram.schema.ts, theme.schema.ts)
│   ├── adapters/    # Flowchart & Sequence adapters + deterministic data-zd-id mapper
│   ├── storage/     # LocalStorage / IndexedDB implementation
│   ├── history/     # Valid-render Undo/Redo stack
│   └── export/      # .json, .md, and script-free .svg exporters
├── engine/
│   ├── animator/    # Auto-run SVG DOM animation engine
│   ├── simulator/   # Step-by-step simulation runner
│   └── themes/      # Theme presets & --zd-* CSS variable engine
├── components/
│   ├── layout/      # AppShell & TopBar
│   ├── sidebar/     # CodeEditorPanel, SimulationPanel, ThemeEditorPanel
│   ├── canvas/      # CanvasWorkspace & ContextualToolbar
│   ├── controls/    # PlaybackDock & SyntaxErrorBanner
│   └── modals/      # ImportAIModal
└── app/store/       # Zustand store (useDiagramStore)
```

## License

Released under the [MIT License](./LICENSE).
