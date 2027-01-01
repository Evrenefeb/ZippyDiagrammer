# Zippy Diagrammer — Top Bar & 3-Column Studio Layout

This document describes Zippy Diagrammer's **single-row hybrid top menu bar (`TopBar`)** and **LiveMermaid-style 3-column studio layout**.

## 1. Top Bar Menu Tree

```text
Zippy Diagrammer
└── Top Bar (48px — Single-Row Hybrid)
    │
    ├── [LEFT ZONE] Logo + Menu Bar (hover-switching between open menus)
    │   │
    │   ├── File (Project Lifecycle Only)
    │   │   ├── New Project
    │   │   ├── Saved Projects ▸                  (List + Active Check + Delete)
    │   │   ├── Save Project                      (Ctrl+S)
    │   │   ├── Rename Project
    │   │   ├── ──────────────────────
    │   │   ├── Import Project (.json)
    │   │   ├── Export Project ▸
    │   │   │   ├── Project Package (.json)
    │   │   │   └── Project Summary (.md)
    │   │   └── ──────────────────────
    │   │       └── Delete Project
    │   │
    │   ├── Edit
    │   │   ├── Undo                              (Ctrl+Z)
    │   │   ├── Redo                              (Ctrl+Y / Ctrl+Shift+Z)
    │   │   ├── ──────────────────────
    │   │   ├── Copy Mermaid Code                 (Alt+Shift+C)
    │   │   ├── Delete Selected Element           (Delete)
    │   │   ├── ──────────────────────
    │   │   ├── Auto-Layout                       (Dagre reset for Flowchart)
    │   │   ├── Clear Animation Rules
    │   │   └── Clear Simulation Steps
    │   │
    │   ├── Diagram (Inside Active Project)
    │   │   ├── Diagram Type ▸
    │   │   │   ├── Flowchart ▸
    │   │   │   │   ├── New                       (Alt+Shift+F)
    │   │   │   │   ├── Import (AI JSON / MD)
    │   │   │   │   └── Export ▸ (.json / .md / .svg / Copy Prompt)
    │   │   │   ├── Sequence ▸
    │   │   │   │   ├── New                       (Alt+Shift+S)
    │   │   │   │   ├── Import (AI JSON / MD)
    │   │   │   │   └── Export ▸ (.json / .md / .svg / Copy Prompt)
    │   │   │   └── Class (Coming Soon · legacy draft note)
    │   │   ├── Direction ▸                       (Active when Flowchart is selected)
    │   │   │   ├── Top to Bottom (TD)
    │   │   │   ├── Left to Right (LR)
    │   │   │   ├── Bottom to Top (BT)
    │   │   │   └── Right to Left (RL)
    │   │   ├── ──────────────────────
    │   │   ├── Preset Templates ▸
    │   │   │   ├── API Authentication Flow (Sequence)
    │   │   │   ├── Microservice Request Flow (Flowchart)
    │   │   │   └── Approval & Error Handling (Flowchart)
    │   │   └── ──────────────────────
    │   │       └── Reset to Default Template
    │   │
    │   ├── View
    │   │   ├── Left Panel: Simulation            (Ctrl+B)
    │   │   ├── Right Panel: Code & Preview       (Alt+Shift+B)
    │   │   ├── ──────────────────────
    │   │   ├── Appearance ▸
    │   │   │   ├── Light Mode
    │   │   │   └── Dark Mode
    │   │   ├── ──────────────────────
    │   │   ├── Zoom In                           (Ctrl+=)
    │   │   ├── Zoom Out                          (Ctrl+-)
    │   │   ├── Fit to View                       (Ctrl+0)
    │   │   ├── ──────────────────────
    │   │   ├── Grid ▸
    │   │   │   ├── Show Grid
    │   │   │   ├── ──────────────────
    │   │   │   ├── Color: Auto / Light Gray / Dark Gray / Sky Blue / White / Custom Color
    │   │   │   ├── Thickness: 1 px / 1.6 px / 2.4 px / 3.2 px
    │   │   │   └── Reset Grid to Default
    │   │   ├── Show Metadata Comments (%%)
    │   │   └── Fullscreen
    │   │
    │   ├── Run
    │   │   ├── Mode: Animation
    │   │   ├── Mode: Simulation
    │   │   ├── ──────────────────────
    │   │   ├── Play / Pause                      (Space — in simulation mode)
    │   │   ├── Stop / Reset
    │   │   ├── ──────────────────────
    │   │   ├── Previous Step                     (←)
    │   │   ├── Next Step                         (→)
    │   │   └── ──────────────────────
    │   │       └── Toggle Auto-Run
    │   │
    │   └── Help
    │       ├── Keyboard Shortcuts                (Ctrl+/)
    │       ├── Mermaid Quick Guide
    │       ├── ──────────────────────
    │       └── About Zippy Diagrammer (Version & License)
    │
    ├── [CENTER ZONE] Active Document
    │   ├── Diagram Title (click → inline edit)
    │   └── Diagram Type Badge (quick switcher)
    │
    └── [RIGHT ZONE] Quick Controls
        ├── Undo / Redo icon buttons
        └── Light / Dark Mode (☀ / 🌙) toggle button
```

## 2. 3-Column Studio Layout

- **Left Column (`SimulationPanel`):** Resizable step-by-step simulation panel toggled via `Ctrl+B`.
- **Center Column (Main Canvas):** Interactive `FlowchartWorkspace` / `SequenceWorkspace`, with floating `SyntaxErrorBanner` and `PlaybackDock` at the bottom.
- **Right Column (`50% Script / 50% Preview`):** Resizable vertical split pane toggled via `Alt+Shift+B`; live `CodeEditorPanel` on top and read-only `MermaidPreviewPanel` below.
