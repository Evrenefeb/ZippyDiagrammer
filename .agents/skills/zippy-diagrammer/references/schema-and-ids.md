# Zippy Diagrammer — Schemas, Deterministic IDs & Syntax Reference

This reference defines the exact Zod-validated JSON schemas, Markdown metadata format, deterministic `data-zd-id` (`targetId`) rules, and parser-safe syntax for all 6 diagram types in **Zippy Diagrammer**.

---

## 1. Single Diagram Schema (`AIImportPayloadSchema`)

Use this format when generating a **single diagram** for `Import AI / Markdown` (`Alt+Shift+I` -> JSON tab).

```json
{
  "schemaVersion": "1.0.0",
  "title": "Diagram Title",
  "workspaceMode": "structured",
  "diagramType": "flowchart",
  "mermaidSource": "flowchart TD\n  A[Start] --> B[End]",
  "themeId": "clean-modern",
  "animation": {
    "autoRun": false,
    "globalSpeed": 1,
    "rules": [
      {
        "id": "anim-1",
        "targetId": "flowchart:edge:A->B:0",
        "effect": "flow",
        "durationMs": 1500,
        "delayMs": 0,
        "iterationCount": "infinite",
        "enabled": true
      }
    ]
  },
  "simulationSteps": [
    {
      "id": "step-1",
      "order": 0,
      "targetId": "flowchart:node:A",
      "effect": "highlight",
      "durationMs": 1200,
      "caption": "Explain what happens at this step"
    }
  ]
}
```

### Field Constraints (`AIImportPayloadSchema`)

| Field | Type & Constraints | Notes |
| --- | --- | --- |
| `schemaVersion` | `"1.0.0"` | Exact literal string. |
| `id` | `string` (1–128 chars, optional) | Auto-generated if omitted on single-diagram import. |
| `title` | `string` (1–120 chars, optional) | Displayed in project list and exports. |
| `workspaceMode` | `"structured"` | Always `"structured"`. |
| `diagramType` | `"flowchart" \| "sequence" \| "class" \| "er" \| "state" \| "folder"` | Required. |
| `mermaidSource` | `string` (1–200,000 chars) | Required. Valid Mermaid syntax (or ASCII tree for `"folder"`). No `<script>` tags or coordinates. |
| `themeId` | `"clean-modern" \| "dark-neon"` | Optional. Note: single-diagram import preserves the user's currently active light/dark theme; project import preserves each diagram's `themeId`. |
| `animation.autoRun` | `boolean` (default `false`) | Set `true` if continuous animation should play immediately. |
| `animation.globalSpeed` | `number` (`0.25` to `4`, default `1`) | Playback multiplier. |
| `animation.rules[]` | Array of rules | Each rule requires `targetId` and `effect`. Optional: `id` (1–128 chars), `durationMs` (`100..60000`, default `1500`), `delayMs` (`0..60000`, default `0`), `iterationCount` (`"infinite"` or int `1..100`, default `"infinite"`), `color` (max 64 chars), `enabled` (default `true`). |
| `simulationSteps[]` | Array of steps | Ordered walkthrough. Each step requires `targetId` and `effect`. Optional in `AIImportPayload`: `id`, `order` (int `>= 0`), `durationMs` (`100..60000`, default `1200`), `caption` (max 500 chars). **Best practice: always include explicit `id` and `0, 1, 2...` `order`.** |

### Allowed `effect` Values

| Effect | Visual Behavior | Recommended Target |
| --- | --- | --- |
| `"flow"` | Moving glowing orbs along paths | Edges, transitions, sequence messages |
| `"highlight"` | Strong accent ring / emphasis | Active nodes, participants, entities, states |
| `"pulse"` | Rhythmic scale/opacity pulse | Decision nodes, gateways, checks |
| `"glow"` | Soft outer halo | Terminal/success nodes, databases, key components |
| `"dash"` | Marching dashed stroke | Async calls, optional/dependency links |
| `"fade"` | Subtle opacity pulse | Secondary/background elements |

---

## 2. Multi-Diagram Project Schema (`ProjectDocumentSchema`)

Use this format when generating a **complete project with 1 or more diagrams** for `File -> Import Project (.json)`.

**CRITICAL:** Inside `ProjectDocumentSchema`, every item in `diagrams[]` is validated against the **strict `DiagramDocumentSchema`**, NOT the relaxed `AIImportPayloadSchema`. Therefore:
1. Project-level `id`, `title`, `activeDiagramId`, `diagrams`, `layouts`, `createdAt`, `updatedAt` are **all required**.
2. `activeDiagramId` **must match** the `id` of one entry in `diagrams[]`.
3. Every diagram inside `diagrams[]` **must explicitly include**:
   - `schemaVersion`: `"1.0.0"`
   - `id`: unique string (1–128 chars, e.g. `"diag-flow-1"`)
   - `title`: string (1–120 chars)
   - `workspaceMode`: `"structured"`
   - `diagramType`
   - `mermaidSource`
   - `themeId`: `"clean-modern"` or `"dark-neon"`
   - `animation`: `{ "autoRun": ..., "globalSpeed": 1, "rules": [...] }` — every rule **must** include `id`
   - `simulationSteps`: `[...]` — every step **must** include `id` AND `order` (`0, 1, 2...`)
   - `createdAt` & `updatedAt`: valid ISO-8601 datetime with offset (e.g. `"2027-01-01T00:00:00.000Z"`)
4. Always set `"layouts": {}` so Zippy Diagrammer's Dagre auto-layout arranges Flowchart nodes cleanly without overlap.

```json
{
  "schemaVersion": "1.0.0",
  "id": "proj-auth-system",
  "title": "Auth System Architecture",
  "activeDiagramId": "diag-flow-1",
  "diagrams": [
    {
      "schemaVersion": "1.0.0",
      "id": "diag-flow-1",
      "title": "Login Flow",
      "workspaceMode": "structured",
      "diagramType": "flowchart",
      "mermaidSource": "flowchart LR\n  Client[Client] --> API[Auth API]",
      "themeId": "clean-modern",
      "animation": { "autoRun": true, "globalSpeed": 1, "rules": [] },
      "simulationSteps": [],
      "createdAt": "2027-01-01T00:00:00.000Z",
      "updatedAt": "2027-01-01T00:00:00.000Z"
    }
  ],
  "layouts": {},
  "createdAt": "2027-01-01T00:00:00.000Z",
  "updatedAt": "2027-01-01T00:00:00.000Z"
}
```

---

## 3. Markdown + `%% @zd-meta` Format (Single Diagram Only)

Only use Markdown when the user explicitly requests `.md` or Mermaid format.

- Include `# Diagram Title` as the first heading.
- Put valid Mermaid code inside a ` ```mermaid ` fenced block.
- Append a single-line `%% @zd-meta <JSON>` comment at the bottom of the fenced block.
- Inside `%% @zd-meta`, `ZippyMetadataSchema` uses **strict** `AnimationRuleSchema` and `SimulationStepSchema`, so every rule must include `id` and every simulation step must include `id` and `order`.
- **Important for `folder` type:** `ImportAIModal` Markdown parser looks for ` ```mermaid ` first. For `folder` diagrams, always prefer `.json` format. If Markdown is strictly required for `folder`, omit the `# Title` heading and provide only a single ` ```text ` fenced block (no `%% @zd-meta` needed unless parsed by `.md` export).

---

## 4. Deterministic `targetId` (`data-zd-id`) & Syntax Rules per Type

Never invent arbitrary IDs or Mermaid's transient SVG IDs. Every `targetId` must match the adapter's exact deterministic format:

### A. Flowchart (`diagramType: "flowchart"`)
- **Header:** `flowchart TD`, `flowchart LR`, `flowchart TB`, `flowchart RL`, or `flowchart BT`
- **Node ID pattern:** `[A-Za-z0-9_]+(?:[.-][A-Za-z0-9_]+)*`
- **Targets:**
  - Node: `flowchart:node:<NodeId>` (e.g. `flowchart:node:API`)
  - Edge: `flowchart:edge:<FromId>-><ToId>:<0-based-occurrence>` (e.g. `flowchart:edge:Client->API:0`; if a second `Client --> API` edge exists, its occurrence is `:1`)
  - Subgraph: `flowchart:subgraph:<SubgraphId>` (e.g. `flowchart:subgraph:Backend`)
- **Syntax tips:**
  - Quote labels containing special characters like `()`, `[]`, `{}`, `:`, `/` inside shapes: `A["POST /login (JSON)"]`.
  - Avoid pipe characters `|` inside edge labels (`-->|label|`).
  - Use `subgraph SubgraphId [Display Title]` ... `end` so `<SubgraphId>` is explicit and clean.

### B. Sequence Diagram (`diagramType: "sequence"`)
- **Header:** `sequenceDiagram`
- **Targets:**
  - Participant: `sequence:participant:<ParticipantId>` (e.g. `sequence:participant:Client`)
  - Message: `sequence:msg:<0-based-message-index>:<FromId>-><ToId>` (e.g. `sequence:msg:0:Client->API`, `sequence:msg:1:API->DB`, `sequence:msg:2:DB->API`)
- **CRITICAL:** `<0-based-message-index>` counts **all messages in the diagram sequentially from 0**, regardless of sender/receiver or `alt`/`loop`/`opt` blocks!
- **Supported arrows:** `->>`, `-->>`, `->`, `-->`, `-x`, `--x`, `-)`, `--)`, `<<->>`, `<<-->>`
- **Syntax tips:**
  - Declare explicit participants cleanly: `participant API as API Gateway` (then `<ParticipantId>` is `API`).
  - Every `loop`, `alt`, `opt`, `par`, `critical`, `break`, `rect`, `box` must have a matching `end`.

### C. Class Diagram (`diagramType: "class"`)
- **Header:** `classDiagram`
- **Class ID pattern:** `[A-Za-z_][A-Za-z0-9_-]*`
- **Targets:**
  - Class / Abstract / Interface: `class:node:<ClassId>` (e.g. `class:node:Order`)
  - Relation: `class:edge:<FromId>-><ToId>:<0-based-occurrence>` (e.g. `class:edge:Order->Product:0`)
- **Syntax tips:**
  - Always write relationships left-to-right (`A --> B`, `A --|> B`, `A *-- B`, `A o-- B`, `A ..> B`, `A ..|> B`) so `FromId` is always the left class and `ToId` is always the right class. (Avoid reverse operators like `<|--` or `<--` because the parser swaps `from`/`to`.)
  - Put `<<abstract>>` or `<<interface>>` inside `class Name { ... }`.
  - Methods must include parentheses `()` (e.g. `+calculateTotal()`), attributes must not (e.g. `+float totalAmount`).

### D. ER Diagram (`diagramType: "er"`)
- **Header:** `erDiagram`
- **Entity ID pattern:** `[A-Za-z_][A-Za-z0-9_-]*`
- **Targets:**
  - Entity / Table: `er:node:<EntityId>` (e.g. `er:node:CUSTOMER`)
  - Relationship: `er:edge:<FromId>-><ToId>:<0-based-occurrence>` (e.g. `er:edge:CUSTOMER->ORDER:0`)
- **Syntax tips:**
  - Attributes inside `ENTITY { ... }`: `<type> <name> [PK|FK|UK]`, e.g. `int CustomerID PK`.
  - Relationships: `<Left> <leftCard><--|\.\.><rightCard> <Right> : <label>`
    - Left cardinalities: `|o` (zero or one), `||` (exactly one), `}o` (zero or more), `}|` (one or more)
    - Right cardinalities: `o|` (zero or one), `||` (exactly one), `o{` (zero or more), `|{` (one or more)
    - Line: `--` (identifying) or `..` (non-identifying)
  - Optional: add `%% @zd-er-table: ENTITY_ID` comment to render an entity as a 2-column Draw.io-style Table node.

### E. State Machine (`diagramType: "state"`)
- **Header:** `stateDiagram-v2`
- **State ID pattern:** `[A-Za-z_][A-Za-z0-9_-]*`
- **Targets:**
  - State / Compound / Choice: `state:node:<StateId>` (e.g. `state:node:Idle`, `state:node:Processing`)
  - Root Initial / Final pseudo-states: `state:node:__start__` (`[*] --> ...`) and `state:node:__end__` (`... --> [*]`)
  - Compound-scoped Initial / Final pseudo-states inside `state Group { ... }`: `state:node:<Group>__start__` and `state:node:<Group>__end__`
  - Transition: `state:edge:<FromId>-><ToId>:<0-based-occurrence>` (e.g. `state:edge:__start__->Idle:0`, `state:edge:Idle->Processing:0`, `state:edge:Completed->__end__:0`)
- **Syntax tips:**
  - Transition label format: `StateA --> StateB : event [guard] / action`
  - Choice pseudo-state: `state CheckValid <<choice>>`
  - Compound state: `state Processing { ... }`

### F. Folder Structure (`diagramType: "folder"`)
- **Format:** Plain ASCII tree (NOT Mermaid!).
- **Targets:**
  - Folder or file node: `folder:node:<path/to/item>` (e.g. `folder:node:my-app`, `folder:node:my-app/src`, `folder:node:my-app/src/index.ts`)
- **Syntax tips:**
  - End folder names with `/` (e.g., `src/`), omit `/` on files (e.g., `index.ts`).
  - Use standard 4-character indentation per depth level (`│   ` or `    ` followed by `├── ` or `└── `).
  - Never include trailing `/` in `folder:node:<path>`!
  - Note: Folder diagrams support node targets only (no edges). Use `highlight`, `pulse`, `glow`, or `fade` effects.
