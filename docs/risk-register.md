# Zippy Diagrammer — Risk Register & Security/Performance Audit (`M5.3`)

This document records the architectural risks (`R-01` – `R-05`) of **Zippy Diagrammer**, applied technical mitigations, related source files, and automated test verifications.

---

## 1. Risk Matrix (`R-01` – `R-05`)

| Risk ID | Risk Description | Impact / Likelihood | Technical Mitigation | Verification Tests | Status |
|---|---|---|---|---|---|
| **R-01** | **Mermaid SVG ID Instability:** Mermaid generates transient/incremental SVG DOM IDs on every render, breaking animation and simulation bindings. | High / High | The `DiagramAdapter` layer (`src/core/adapters/flowchart.ts`, `src/core/adapters/sequence.ts`) assigns deterministic `data-zd-id` attributes (e.g. `flowchart:node:A`, `flowchart:edge:A->B:0`, `sequence:msg:0:Client->API`) to every node, edge, participant, and message. All engines (`animatorEngine`, `simulatorEngine`) and exporters target only `data-zd-id`. | `tests/unit/adapters.test.ts`, `tests/unit/engines.test.ts`, `tests/unit/exporters.test.ts` | **Mitigated** |
| **R-02** | **Bidirectional Sync Loop & Corrupted History:** Infinite Code Editor ↔ Canvas update loops or invalid Mermaid syntax polluting the `history` stack. | High / Medium | `useDiagramStore` tags every mutation with mandatory `source: 'code' \| 'canvas' \| 'system'`. `CodeEditorPanel` marks external updates with `externalSyncAnnotation` and applies a ~250ms debounce. Only valid renders are pushed to `history`; on error, `SyntaxErrorBanner` invokes `undoToLastValid()` to restore the last valid snapshot. | `tests/unit/history.test.ts`, `tests/unit/components/SyntaxErrorBanner.test.tsx`, `tests/e2e/app.spec.ts` (`E2E-02`) | **Mitigated** |
| **R-03** | **Obsidian & Browser SVG Security (Script/XSS):** Exported `.svg` files containing `<script>`, inline `on*` event handlers, or `javascript:` URIs being blocked by Obsidian or introducing XSS risks. | Critical / Medium | `src/core/export/svgExporter.ts` strips all `<script>`, `<iframe>`, `<object>`, and `<embed>` elements, `on*` attributes, `javascript:`/`vbscript:`/`data:text/html` URIs, and transient interaction artifacts (`data-zd-hit-target`, etc.) from the cloned SVG tree. All animations and step-by-step simulation timelines (including caption bars) are emitted as **100% pure CSS `@keyframes`**. | `tests/unit/exporters.test.ts`, `tests/e2e/export.spec.ts` | **Mitigated** |
| **R-04** | **External JSON / AI Payload & Style Injection:** Malformed data or malicious CSS/script injected via LLM-generated or user-imported `.json`, `.md`, and project packages. | High / Medium | All imports/exports are strictly validated with Zod (`DiagramDocumentSchema`, `AIImportPayloadSchema`, `ProjectDocumentSchema`). Custom theme/CSS editor UI was removed in favor of built-in Light/Dark modes; inside `svgExporter`, `scopeCustomCss` restricts selectors to `svg.zd-canvas-scope` and neutralizes `</style` / `<script` sequences. | `tests/unit/project.test.ts`, `tests/unit/exporters.test.ts`, `tests/unit/components/ImportAIModal.test.tsx`, `tests/e2e/app.spec.ts` (`E2E-05`) | **Mitigated** |
| **R-05** | **Multi-Diagram Simulation Leakage & Large Diagram Performance (50+ Nodes):** Old simulations/animations leaking across diagram switches or DOM/MutationObserver stalls on 50+ node graphs. | Medium / Medium | `useProjectStore` syncs the departing diagram, invokes `defaultAnimatorEngine.stop()` + `defaultSimulatorEngine.reset()`, and loads the target diagram's own embedded `simulationSteps` / `animation`. Switching diagram types clears incompatible steps automatically. `PlaybackDock` skips heavy `subtree` MutationObservers on React Flow Flowchart views and observes only the direct SVG host in Sequence views. | `tests/unit/project.test.ts`, `tests/unit/components/ProjectPanel.test.tsx`, `tests/e2e/app.spec.ts` (`E2E-03`), `tests/e2e/performance.spec.ts` (`E2E-07`) | **Mitigated** |

---

## 2. Security Audit Summary

- **Storage Isolation (Local-First):** Zero server/database dependency; data is stored only in browser `localStorage` (`zd:*` prefix) with graceful `QuotaExceededError` handling.
- **Filename Sanitization:** `src/core/storage/fileTransfer.ts` transliterates Turkish and special characters, blocks path traversal (`..`, `/`, `\`), and enforces length caps.
- **SVG Sterilization:** Both unit tests and E2E download tests verify that `svgExporter.ts` outputs contain zero `<script>`, `on*=`, or `javascript:`.

---

## 3. Performance Targets & Measurement Criteria (`E2E-07`)

`tests/e2e/performance.spec.ts` automatically verifies the following thresholds:

1. **55-Node Flowchart Render Time:** After injecting Mermaid source with 55 nodes and 54 edges, both the main canvas and live `Preview` panel render without errors in under **8 seconds**.
2. **Interaction Responsiveness:** While the large diagram is loaded, Light/Dark toggling, switching to the Simulation tab, adding a step, and playback controls respond in under **3 seconds**.
3. **Zero Runtime Errors:** Zero uncaught `pageerror` exceptions occur during load and interaction.
