# Zippy Diagrammer — Master Build & Architecture Prompt

> **Language:** **English (`PROMPT.md`)** | [Türkçe (`PROMPT_TR.md`)](./PROMPT_TR.md)

As a senior Frontend and Systems Architect, design and build the open-source (MIT-licensed) **Zippy Diagrammer** project. Follow all product, UX, technical architecture, milestone, risk, and testing requirements below.

---

## 1. Project Vision & Core Features
- **Project Name:** Zippy Diagrammer
- **License:** MIT
- **References:**
  - `mermaid-animator` (MIT) — baseline automatic SVG DOM animation approach.
  - `Live Mermaid` — no-code UI diagram/animation creation with live code sidebar.
  - `Miro` / `ArkDraw` — clickable, contextual quick-editing canvas experience.
- **Goal:** A browser-based, Local-First diagramming application supporting both structured (Mermaid code-based) and visual (UI/canvas no-code) diagramming, a dual-mode (**Auto-Run Animation** and **Step-by-Step Simulation**) engine, customizable theming, and AI-ready (`.json` / `.md`) export formats.

---

## 2. Confirmed Product & UX Decisions

### A. Diagram Scope & Modularity
- **MVP:** `Flowchart` and `Sequence` diagrams.
- **Plugin Architecture:** Each diagram type must implement a shared `DiagramAdapter` interface so future types (`Class`, `State`, `ER`, etc.) can be added without modifying core logic.

### B. Hybrid Interface (Code + Canvas)
Three-pane desktop-focused workspace:
1. **TopBar (`48px`):** File selector/management, diagram type switcher (`Flowchart` / `Sequence`), `Undo/Redo` (`Ctrl+Z` / `Ctrl+Y`), and `Export` menu.
2. **Left Sidebar (Resizable `320px–420px`, 3 Tabs):**
   - **Code (`CodeEditorPanel.tsx`):** `CodeMirror 6` live Mermaid editor (~250ms debounce to canvas) with a show/hide toggle for `%%` metadata comments.
   - **Simulation (`SimulationPanel.tsx`):** Drag-and-drop reorderable step cards (`data-zd-id` target, effect type, and optional `caption`).
   - **Theme (`ThemeEditorPanel.tsx`):** UI-first theme editor (color pickers, `borderRadius` and `borderWidth` sliders, line style selector).
3. **Main Canvas (`CanvasWorkspace.tsx`):**
   - Pan/Zoom layer with `Fit to View / Reset Zoom` controls.
   - Floating **ContextualToolbar** on selected nodes/edges (Miro/ArkDraw style): `+ Add Connected Node`, `Edit Label`, `Select Animation`, `Add to Simulation`, `Delete`.

### C. Dual-Mode Playback (`PlaybackDock.tsx`)
No timeline editor is built initially. Instead, a floating `[ Animation | Simulation ]` dock sits at the bottom of the canvas:
- **Animation Mode:** `Run` button and `Auto-Run` toggle powering continuous/automatic effects (`flow`, `pulse`, `glow`, etc.).
- **Simulation Mode:** Ordered step playback (`Previous`, `Play/Pause`, `Next`, and step counter) with optional **`caption`** text rendered only when non-empty.

### D. Theme / Preset System (VS Code Style)
- **3 Built-In Presets:** *Clean Modern*, *Dark Neon*, *Minimal Sketch*.
- **UI-First Editing:** Controls map automatically to CSS custom properties (`--zd-*`).
- **Global Library & Sharing:** Import/export custom themes as **`.theme.json`**.
- **Advanced Custom CSS:** Collapsible CSS panel scoped strictly to the canvas container.

### E. Invalid Syntax & Undo Recovery (`Ctrl+Z`)
- On invalid Mermaid syntax, **clear the canvas immediately** instead of showing a stale diagram.
- Display a red **`SyntaxErrorBanner`** at the bottom (error message + line number when available) with a direct **`Undo (Ctrl+Z)`** button restoring the last valid snapshot.
- Only valid renders/actions are recorded in the `history` stack.

### F. Local-First Storage & Exports
- **Storage:** Zero cloud or backend database. Browser **`IndexedDB` / `localStorage`** behind a replaceable **`StorageAdapter`** interface.
- **Primary Exports:**
  - **`.json` (AI-Ready Schema):** Clean, Zod-validated schema for external LLMs (`diagramType`, `mermaidSource`, `theme`, `animation`, `simulationSteps`).
  - **`.md` (Markdown):** Mermaid fenced block with `%%` metadata comments.
  - **Obsidian / Markdown `.svg`:** Standalone `<script>`-free `.svg` using pure CSS `@keyframes`.
- **Could-Have:** Paste an LLM-generated `.json` or `.md` payload to import an animated/simulated diagram in one click.
- **Out of Scope:** `GIF`, `WebM`, `MP4` video exports and live URL sharing.

---

## 3. Tech Stack & Folder Structure
- **Stack:** React, TypeScript (strict), Vite, Tailwind CSS, `lucide-react`, Zustand, Zod, CodeMirror 6, Vitest, React Testing Library, Playwright.
- **Architecture:**

```text
zippy-diagrammer/
├── src/
│   ├── core/
│   │   ├── contracts/          # DiagramAdapter, StorageAdapter, Theme/Sim interfaces
│   │   ├── schema/             # Zod schemas (diagram.schema.ts, theme.schema.ts)
│   │   ├── adapters/           # flowchart.ts, sequence.ts (data-zd-id + %% metadata)
│   │   ├── storage/            # local.ts (IndexedDB / localStorage)
│   │   ├── history/            # Undo/Redo stack (including invalid syntax recovery)
│   │   └── export/             # jsonExporter.ts, mdExporter.ts, svgExporter.ts
│   ├── engine/
│   │   ├── animator/           # Automatic SVG DOM animation engine (Auto-Run)
│   │   ├── simulator/          # Step-by-step runner + optional caption
│   │   └── themes/             # Token -> CSS variable (--zd-*) engine + presets
│   ├── components/
│   │   ├── layout/             # AppShell.tsx, TopBar.tsx
│   │   ├── sidebar/            # CodeEditorPanel.tsx, SimulationPanel.tsx, ThemeEditorPanel.tsx
│   │   ├── canvas/             # CanvasWorkspace.tsx, ContextualToolbar.tsx
│   │   ├── controls/           # PlaybackDock.tsx, SyntaxErrorBanner.tsx
│   │   └── modals/             # ImportAIModal.tsx
│   └── app/store/              # useDiagramStore.ts (Zustand)
└── tests/
    ├── unit/                   # Vitest & RTL tests
    ├── e2e/                    # Playwright E2E tests
    └── fixtures/               # Sample .json and .mmd files
```

---

## 4. Quality & Testing Requirements
- **QR-01 (Unit & Schema):** Adapters, storage, `history` stack, and Zod schemas tested with **Vitest** (target ≥ 80% core coverage).
- **QR-02 (Component Tests):** `SyntaxErrorBanner`, `PlaybackDock`, and `ThemeEditorPanel` verified with **React Testing Library**.
- **QR-03 (E2E Tests):** Critical user journeys verified with **Playwright**.
- **QR-04 (Parallel Isolation):** Sub-milestones depend on `src/core/contracts/` with strict folder isolation.

---

## 5. Detailed Milestone Roadmap

- **M0 — Project Scaffold, Contracts & Docs**
  - `M0.1 [Blocker]`: React + TS + Vite + Tailwind + dependencies, MIT `LICENSE`, `README.md`.
  - `M0.2 [Blocker]`: `src/core/contracts/*` interfaces and Zod schemas (`diagram.schema.ts`, `theme.schema.ts`).
  - `M0.3 [Parallel]`: GitHub Actions CI (`typecheck`, `lint`, `vitest`), `vitest.config.ts`, `playwright.config.ts`.
- **M1 — Storage, History & Diagram Adapters (Wave 2 — Parallel)**
  - `M1.1`: `StorageAdapter` + `LocalStorageAdapter` (`IndexedDB`/`localStorage` CRUD & file transfer).
  - `M1.2`: Zustand store + valid-render `history` stack (`Ctrl+Z` / `Ctrl+Y`).
  - `M1.3`: `Flowchart` and `Sequence` adapters, deterministic **`data-zd-id`** SVG annotator, and `%%` metadata codec.
- **M2 — Hybrid UI & Theme System (Wave 3 — Parallel)**
  - `M2.1`: `AppShell` and `TopBar`.
  - `M2.2`: `CodeEditorPanel` (`CodeMirror 6`, ~250ms debounce, `%%` toggle).
  - `M2.3`: `CanvasWorkspace` (Pan/Zoom) and `ContextualToolbar`.
  - `M2.4`: `SyntaxErrorBanner` (canvas clear + red alert + `Undo`).
  - `M2.5`: `ThemeEditorPanel` (3 presets, UI-first token controls, `.theme.json` import/export, Advanced Custom CSS).
- **M3 — Animation & Simulation Engine (Wave 4)**
  - `M3.1 [Parallel]`: `animatorEngine.ts` (`Run` + `Auto-Run`).
  - `M3.2 [Parallel]`: `simulatorEngine.ts` (step-by-step runner + optional `caption`).
  - `M3.3 [After M3.1 & M3.2]`: `SimulationPanel.tsx` and `PlaybackDock.tsx`.
- **M4 — AI-Ready Export, Obsidian & Import (Wave 5 — Parallel)**
  - `M4.1`: `jsonExporter.ts` & `mdExporter.ts` + LLM *"Copy Prompt Template"*.
  - `M4.2`: `ImportAIModal.tsx` (Could-Have: validate and import LLM `.json`/`.md` payloads).
  - `M4.3`: `svgExporter.ts` (Obsidian-safe, `<script>`-free CSS `@keyframes` `.svg` export).
- **M5 — Quality Assurance, Test Automation & Risk Audit**
  - `M5.1 [Wave 5]`: Vitest & RTL test suite.
  - `M5.2 [Wave 6]`: Playwright E2E suite (E2E-01 through E2E-07 including 50+ node performance).
  - `M5.3 [Wave 6]`: `docs/risk-register.md` and security/performance audit.

---

## 6. Risk Matrix & Mitigations
- **R-01 (Mermaid SVG ID Instability — High/Critical):** Assign deterministic `data-zd-id` inside `DiagramAdapter` and protect with snapshot tests.
- **R-02 (Bidirectional Sync Loop — Medium/High):** Tag mutations with `source: 'code' | 'canvas' | 'system'`, debounce ~250ms, and record only valid renders in `history`.
- **R-03 (Obsidian `<script>` Restriction — High/Medium):** Exported `.svg` files use pure CSS `@keyframes` with zero `<script>` tags.
- **R-04 (Custom CSS & JSON Security — Low/High):** Validate all imports with Zod and scope `customCSS` strictly to the canvas container.
- **R-05 (Parallel Agent Conflicts — Medium/Medium):** Freeze `src/core/contracts/` and isolate each sub-milestone by directory.
