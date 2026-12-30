import type {
  DiagramType,
  SimulationStepInput,
} from '@/core/schema';

export interface DiagramTemplatePreset {
  readonly id: string;
  readonly label: string;
  readonly diagramType: DiagramType;
  readonly simulated: boolean;
  readonly mermaidSource: string;
  readonly simulationSteps: readonly SimulationStepInput[];
}

export interface ProjectTemplateDiagramSpec {
  readonly title: string;
  readonly diagramType: DiagramType;
  readonly mermaidSource: string;
  readonly simulationSteps: readonly SimulationStepInput[];
}

export interface ProjectTemplatePreset {
  readonly id: string;
  readonly label: string;
  readonly projectTitle: string;
  readonly diagrams: readonly ProjectTemplateDiagramSpec[];
}

// ---------------------------------------------------------------------------
// 1. Flowchart Templates (English content)
// ---------------------------------------------------------------------------

const MICROSERVICE_FLOW_SOURCE = [
  'flowchart LR',
  '  Client[Client App] --> GW[API Gateway]',
  '  GW --> Cache{In Cache?}',
  '  Cache -->|Yes| Resp[Return Response]',
  '  Cache -->|No| Svc[Microservice]',
  '  Svc --> DB[(Database)]',
  '  DB --> Resp',
].join('\n');

const MICROSERVICE_FLOW_SIM: readonly SimulationStepInput[] = [
  {
    id: 'sim-ms-1',
    order: 0,
    targetId: 'flowchart:node:Client',
    effect: 'highlight',
    durationMs: 1200,
    caption: 'Client sends an HTTP request',
  },
  {
    id: 'sim-ms-2',
    order: 1,
    targetId: 'flowchart:edge:Client->GW:0',
    effect: 'flow',
    durationMs: 1000,
    caption: 'Request enters the API Gateway',
  },
  {
    id: 'sim-ms-3',
    order: 2,
    targetId: 'flowchart:node:Cache',
    effect: 'pulse',
    durationMs: 1200,
    caption: 'Gateway checks Redis cache first',
  },
  {
    id: 'sim-ms-4',
    order: 3,
    targetId: 'flowchart:node:Svc',
    effect: 'highlight',
    durationMs: 1200,
    caption: 'Cache miss routes call to Microservice',
  },
  {
    id: 'sim-ms-5',
    order: 4,
    targetId: 'flowchart:node:DB',
    effect: 'glow',
    durationMs: 1200,
    caption: 'Database fetches the requested record',
  },
  {
    id: 'sim-ms-6',
    order: 5,
    targetId: 'flowchart:node:Resp',
    effect: 'highlight',
    durationMs: 1200,
    caption: 'Response is returned to the client',
  },
];

const APPROVAL_FLOW_SOURCE = [
  'flowchart TD',
  '  Start([Request Received]) --> Check{Validate Input}',
  '  Check -->|Valid| Approve[Approve Request]',
  '  Check -->|Invalid| Reject[Report Error]',
  '  Approve --> Done([Completed])',
  '  Reject --> Done',
].join('\n');

const APPROVAL_FLOW_SIM: readonly SimulationStepInput[] = [
  {
    id: 'sim-ap-1',
    order: 0,
    targetId: 'flowchart:node:Start',
    effect: 'highlight',
    durationMs: 1100,
    caption: 'Incoming request enters the workflow',
  },
  {
    id: 'sim-ap-2',
    order: 1,
    targetId: 'flowchart:node:Check',
    effect: 'pulse',
    durationMs: 1200,
    caption: 'Validation rules are evaluated',
  },
  {
    id: 'sim-ap-3',
    order: 2,
    targetId: 'flowchart:edge:Check->Approve:0',
    effect: 'flow',
    durationMs: 1000,
    caption: 'Payload passes validation checks',
  },
  {
    id: 'sim-ap-4',
    order: 3,
    targetId: 'flowchart:node:Approve',
    effect: 'highlight',
    durationMs: 1200,
    caption: 'Request is approved for execution',
  },
  {
    id: 'sim-ap-5',
    order: 4,
    targetId: 'flowchart:node:Done',
    effect: 'glow',
    durationMs: 1200,
    caption: 'Workflow finishes cleanly',
  },
];

// ---------------------------------------------------------------------------
// 2. Sequence Templates
// ---------------------------------------------------------------------------

const API_AUTH_SEQ_SOURCE = [
  'sequenceDiagram',
  '  participant Client as Client App',
  '  participant API as API Gateway',
  '  participant DB as Database',
  '  Client->>API: POST /login',
  '  API->>DB: Query user credentials',
  '  DB-->>API: User record',
  '  API-->>Client: 200 OK (JWT)',
].join('\n');

const API_AUTH_SEQ_SIM: readonly SimulationStepInput[] = [
  {
    id: 'sim-seq-1',
    order: 0,
    targetId: 'sequence:msg:0:Client->API',
    effect: 'flow',
    durationMs: 1200,
    caption: 'Client submits login credentials',
  },
  {
    id: 'sim-seq-2',
    order: 1,
    targetId: 'sequence:msg:1:API->DB',
    effect: 'flow',
    durationMs: 1200,
    caption: 'API Gateway queries the user table',
  },
  {
    id: 'sim-seq-3',
    order: 2,
    targetId: 'sequence:msg:2:DB->API',
    effect: 'flow',
    durationMs: 1200,
    caption: 'Database returns the hashed user record',
  },
  {
    id: 'sim-seq-4',
    order: 3,
    targetId: 'sequence:msg:3:API->Client',
    effect: 'flow',
    durationMs: 1300,
    caption: 'Gateway signs and returns a JWT token',
  },
];

// ---------------------------------------------------------------------------
// 3. Class Diagram Templates (E-Commerce + GUI Window & Shapes from reference)
// ---------------------------------------------------------------------------

const ECOMMERCE_CLASS_SOURCE = [
  'classDiagram',
  '  class Account {',
  '    <<abstract>>',
  '    +String id',
  '    +String email',
  '    +authenticate()',
  '  }',
  '  class Customer {',
  '    +String shippingAddress',
  '    +placeOrder()',
  '  }',
  '  class Admin {',
  '    +String role',
  '    +manageInventory()',
  '  }',
  '  class Payable {',
  '    <<interface>>',
  '    +processPayment()',
  '  }',
  '  class Order {',
  '    +String orderId',
  '    +float totalAmount',
  '    +calculateTotal()',
  '  }',
  '  class Product {',
  '    +String sku',
  '    +float price',
  '    +updateStock()',
  '  }',
  '  Customer --|> Account',
  '  Admin --|> Account',
  '  Order ..|> Payable',
  '  Customer --> Order : places',
  '  Order *-- Product : contains',
].join('\n');

const ECOMMERCE_CLASS_SIM: readonly SimulationStepInput[] = [
  {
    id: 'sim-ec-cls-1',
    order: 0,
    targetId: 'class:node:Account',
    effect: 'highlight',
    durationMs: 1200,
    caption: 'Abstract Account defines shared identity fields',
  },
  {
    id: 'sim-ec-cls-2',
    order: 1,
    targetId: 'class:node:Customer',
    effect: 'highlight',
    durationMs: 1200,
    caption: 'Customer inherits from Account and places orders',
  },
  {
    id: 'sim-ec-cls-3',
    order: 2,
    targetId: 'class:node:Order',
    effect: 'pulse',
    durationMs: 1200,
    caption: 'Order aggregates purchased products',
  },
  {
    id: 'sim-ec-cls-4',
    order: 3,
    targetId: 'class:node:Payable',
    effect: 'glow',
    durationMs: 1200,
    caption: 'Order implements the Payable interface for checkout',
  },
];

const GUI_SHAPES_CLASS_SOURCE = [
  'classDiagram',
  '  class Frame',
  '  class Event',
  '  class Window {',
  '    +open()',
  '    +close()',
  '    +move()',
  '    +display()',
  '    +handleEvent()',
  '  }',
  '  class DrawingContext {',
  '    +setPoint()',
  '    +clearScreen()',
  '    +getVerticalSize()',
  '    +getHorizontalSize()',
  '  }',
  '  class ConsoleWindow',
  '  class DialogBox',
  '  class DataController',
  '  class Shape {',
  '    <<abstract>>',
  '    +draw()',
  '    +erase()',
  '    +move()',
  '    +resize()',
  '  }',
  '  class Circle {',
  '    -float radius',
  '    -uint center',
  '    +area()',
  '    +circum()',
  '    +setCenter()',
  '    +setRadius()',
  '  }',
  '  class Rectangle',
  '  class Polygon',
  '  class Point',
  '  Window --|> Frame',
  '  Window ..> Event : dependency',
  '  Window --> DrawingContext',
  '  ConsoleWindow --|> Window',
  '  DialogBox --|> Window',
  '  DialogBox --> DataController : association',
  '  Window o-- Shape : aggregation',
  '  Circle --|> Shape',
  '  Rectangle --|> Shape',
  '  Polygon --|> Shape',
  '  Circle *-- Point : composition',
].join('\n');

const GUI_SHAPES_CLASS_SIM: readonly SimulationStepInput[] = [
  {
    id: 'sim-gui-1',
    order: 0,
    targetId: 'class:node:Window',
    effect: 'highlight',
    durationMs: 1200,
    caption: 'Window extends Frame and dispatches UI events',
  },
  {
    id: 'sim-gui-2',
    order: 1,
    targetId: 'class:node:Shape',
    effect: 'pulse',
    durationMs: 1200,
    caption: 'Abstract Shape defines draw, erase, move, and resize',
  },
  {
    id: 'sim-gui-3',
    order: 2,
    targetId: 'class:node:Circle',
    effect: 'highlight',
    durationMs: 1200,
    caption: 'Circle specializes Shape with radius and center',
  },
  {
    id: 'sim-gui-4',
    order: 3,
    targetId: 'class:node:Point',
    effect: 'glow',
    durationMs: 1200,
    caption: 'Circle is composed of Point coordinates',
  },
];

// ---------------------------------------------------------------------------
// 4. ER Diagram Template (Academic Research Database from reference image)
// ---------------------------------------------------------------------------

const ACADEMIC_ER_SOURCE = [
  'erDiagram',
  '  Position {',
  '    datetime Start PK',
  '    datetime End',
  '    varchar Type',
  '  }',
  '  Paper {',
  '    int ID PK',
  '    int ResearcherID FK',
  '    varchar Title',
  '  }',
  '  Researcher {',
  '    int ID PK',
  '    datetime PositionStart FK',
  '    varchar Name',
  '    int BirthDate',
  '  }',
  '  LabAssistant {',
  '    int ResearcherID FK',
  '  }',
  '  Professor {',
  '    int ID PK',
  '    int ResearcherID FK',
  '    varchar Grants',
  '  }',
  '  Project {',
  '    int ID PK',
  '    int ProfessorID FK',
  '    varchar Title',
  '    datetime Start',
  '    datetime End',
  '  }',
  '  School {',
  '    varchar Name PK',
  '    datetime PositionStart FK',
  '  }',
  '  Professor_School {',
  '    varchar SchoolName PK',
  '    int ProfessorID PK',
  '    varchar Name',
  '  }',
  '  Institution {',
  '    varchar Name PK',
  '    varchar Country PK',
  '    varchar SchoolName FK',
  '    int Year',
  '  }',
  '  Position ||..o{ Researcher : holds',
  '  Researcher ||..o{ Paper : authors',
  '  Researcher ||..o| LabAssistant : supervises',
  '  Researcher ||..o{ Professor : becomes',
  '  Professor ||..o| Project : leads',
  '  Professor ||--o{ Professor_School : affiliated',
  '  School ||--o{ Professor_School : employs',
  '  School ||..o{ Institution : part_of',
].join('\n');

const ACADEMIC_ER_SIM: readonly SimulationStepInput[] = [
  {
    id: 'sim-er-1',
    order: 0,
    targetId: 'er:node:Researcher',
    effect: 'highlight',
    durationMs: 1200,
    caption: 'Researcher is the core entity linked to positions and papers',
  },
  {
    id: 'sim-er-2',
    order: 1,
    targetId: 'er:node:Paper',
    effect: 'pulse',
    durationMs: 1200,
    caption: 'Each Researcher can author zero or more Papers',
  },
  {
    id: 'sim-er-3',
    order: 2,
    targetId: 'er:node:Professor',
    effect: 'highlight',
    durationMs: 1200,
    caption: 'Professors lead Projects and belong to Schools',
  },
  {
    id: 'sim-er-4',
    order: 3,
    targetId: 'er:node:Professor_School',
    effect: 'glow',
    durationMs: 1200,
    caption: 'Professor_School resolves the affiliation between Professor and School',
  },
];

// ---------------------------------------------------------------------------
// 5. Folder Structure Template (Default starter tree)
// ---------------------------------------------------------------------------

const STARTER_FOLDER_SOURCE = [
  'my-project/',
  '├── src/',
  '│   ├── components/',
  '│   │   ├── App.tsx',
  '│   │   └── Header.tsx',
  '│   ├── utils/',
  '│   │   └── helpers.ts',
  '│   └── index.ts',
  '├── package.json',
  '└── README.md',
].join('\n');

const STARTER_FOLDER_SIM: readonly SimulationStepInput[] = [
  {
    id: 'sim-fld-1',
    order: 0,
    targetId: 'folder:node:my-project/src',
    effect: 'highlight',
    durationMs: 1100,
    caption: 'Source directory holds all application modules',
  },
  {
    id: 'sim-fld-2',
    order: 1,
    targetId: 'folder:node:my-project/src/components',
    effect: 'pulse',
    durationMs: 1100,
    caption: 'Reusable UI components live under src/components',
  },
  {
    id: 'sim-fld-3',
    order: 2,
    targetId: 'folder:node:my-project/package.json',
    effect: 'glow',
    durationMs: 1100,
    caption: 'Project manifest defines scripts and dependencies',
  },
];

// ---------------------------------------------------------------------------
// 6. State Machine Template (Default starter FSM)
// ---------------------------------------------------------------------------

const STARTER_STATE_SOURCE = [
  'stateDiagram-v2',
  '  [*] --> Idle',
  '  Idle --> Processing : submit [isValid] / lockOrder',
  '  state Processing {',
  '    [*] --> Validating',
  '    Validating --> Charging : approved',
  '    Charging --> [*] : paid',
  '  }',
  '  Processing --> Completed : done / sendReceipt',
  '  Processing --> Failed : error / rollback',
  '  Failed --> Idle : retry',
  '  Completed --> [*]',
].join('\n');

const STARTER_STATE_SIM: readonly SimulationStepInput[] = [
  {
    id: 'sim-st-1',
    order: 0,
    targetId: 'state:node:Idle',
    effect: 'highlight',
    durationMs: 1200,
    caption: 'Machine starts in Idle waiting for submission',
  },
  {
    id: 'sim-st-2',
    order: 1,
    targetId: 'state:node:Validating',
    effect: 'pulse',
    durationMs: 1200,
    caption: 'Processing enters Validating sub-state first',
  },
  {
    id: 'sim-st-3',
    order: 2,
    targetId: 'state:node:Charging',
    effect: 'highlight',
    durationMs: 1200,
    caption: 'Approved order moves to Charging',
  },
  {
    id: 'sim-st-4',
    order: 3,
    targetId: 'state:node:Completed',
    effect: 'glow',
    durationMs: 1200,
    caption: 'Receipt is sent and order transitions to Completed',
  },
];

// ---------------------------------------------------------------------------
// Exported Diagram Templates (Normal + Simulated pair for every template)
// ---------------------------------------------------------------------------

export const DIAGRAM_TEMPLATE_PRESETS: readonly DiagramTemplatePreset[] = [
  // Flowchart
  {
    id: 'microservice-flow',
    label: 'Microservice Request Flow',
    diagramType: 'flowchart',
    simulated: false,
    mermaidSource: MICROSERVICE_FLOW_SOURCE,
    simulationSteps: [],
  },
  {
    id: 'microservice-flow-sim',
    label: 'Microservice Request Flow (Simulated)',
    diagramType: 'flowchart',
    simulated: true,
    mermaidSource: MICROSERVICE_FLOW_SOURCE,
    simulationSteps: MICROSERVICE_FLOW_SIM,
  },
  {
    id: 'approval-error-flow',
    label: 'Approval & Error Handling',
    diagramType: 'flowchart',
    simulated: false,
    mermaidSource: APPROVAL_FLOW_SOURCE,
    simulationSteps: [],
  },
  {
    id: 'approval-error-flow-sim',
    label: 'Approval & Error Handling (Simulated)',
    diagramType: 'flowchart',
    simulated: true,
    mermaidSource: APPROVAL_FLOW_SOURCE,
    simulationSteps: APPROVAL_FLOW_SIM,
  },

  // Sequence
  {
    id: 'api-auth-sequence',
    label: 'API Authentication Flow',
    diagramType: 'sequence',
    simulated: false,
    mermaidSource: API_AUTH_SEQ_SOURCE,
    simulationSteps: [],
  },
  {
    id: 'api-auth-sequence-sim',
    label: 'API Authentication Flow (Simulated)',
    diagramType: 'sequence',
    simulated: true,
    mermaidSource: API_AUTH_SEQ_SOURCE,
    simulationSteps: API_AUTH_SEQ_SIM,
  },

  // Class
  {
    id: 'ecommerce-class',
    label: 'E-Commerce Domain Model',
    diagramType: 'class',
    simulated: false,
    mermaidSource: ECOMMERCE_CLASS_SOURCE,
    simulationSteps: [],
  },
  {
    id: 'ecommerce-class-sim',
    label: 'E-Commerce Domain Model (Simulated)',
    diagramType: 'class',
    simulated: true,
    mermaidSource: ECOMMERCE_CLASS_SOURCE,
    simulationSteps: ECOMMERCE_CLASS_SIM,
  },
  {
    id: 'gui-shapes-class',
    label: 'GUI Window & Shapes',
    diagramType: 'class',
    simulated: false,
    mermaidSource: GUI_SHAPES_CLASS_SOURCE,
    simulationSteps: [],
  },
  {
    id: 'gui-shapes-class-sim',
    label: 'GUI Window & Shapes (Simulated)',
    diagramType: 'class',
    simulated: true,
    mermaidSource: GUI_SHAPES_CLASS_SOURCE,
    simulationSteps: GUI_SHAPES_CLASS_SIM,
  },

  // ER
  {
    id: 'academic-research-er',
    label: 'Academic Research Schema',
    diagramType: 'er',
    simulated: false,
    mermaidSource: ACADEMIC_ER_SOURCE,
    simulationSteps: [],
  },
  {
    id: 'academic-research-er-sim',
    label: 'Academic Research Schema (Simulated)',
    diagramType: 'er',
    simulated: true,
    mermaidSource: ACADEMIC_ER_SOURCE,
    simulationSteps: ACADEMIC_ER_SIM,
  },

  // Folder Structure
  {
    id: 'starter-folder',
    label: 'Project Starter Tree',
    diagramType: 'folder',
    simulated: false,
    mermaidSource: STARTER_FOLDER_SOURCE,
    simulationSteps: [],
  },
  {
    id: 'starter-folder-sim',
    label: 'Project Starter Tree (Simulated)',
    diagramType: 'folder',
    simulated: true,
    mermaidSource: STARTER_FOLDER_SOURCE,
    simulationSteps: STARTER_FOLDER_SIM,
  },

  // State Machine
  {
    id: 'order-processing-state',
    label: 'Order Processing FSM',
    diagramType: 'state',
    simulated: false,
    mermaidSource: STARTER_STATE_SOURCE,
    simulationSteps: [],
  },
  {
    id: 'order-processing-state-sim',
    label: 'Order Processing FSM (Simulated)',
    diagramType: 'state',
    simulated: true,
    mermaidSource: STARTER_STATE_SOURCE,
    simulationSteps: STARTER_STATE_SIM,
  },
];

export function getTemplatesForDiagramType(
  diagramType: DiagramType,
): readonly DiagramTemplatePreset[] {
  return DIAGRAM_TEMPLATE_PRESETS.filter((p) => p.diagramType === diagramType);
}

// ---------------------------------------------------------------------------
// Project Templates (E-Commerce Full-Stack Project with all 6 diagram types)
// ---------------------------------------------------------------------------

const ECOMMERCE_ER_SOURCE = [
  'erDiagram',
  '  CUSTOMER {',
  '    int CustomerID PK',
  '    string Email UK',
  '    string FullName',
  '  }',
  '  ORDER {',
  '    int OrderID PK',
  '    int CustomerID FK',
  '    float TotalAmount',
  '    string Status',
  '  }',
  '  PRODUCT {',
  '    int ProductID PK',
  '    string SKU UK',
  '    string Name',
  '    float Price',
  '  }',
  '  %% @zd-er-table: PAYMENT',
  '  PAYMENT {',
  '    int PaymentID PK',
  '    int OrderID FK',
  '    string Provider',
  '    string State',
  '  }',
  '  CUSTOMER ||--o{ ORDER : places',
  '  ORDER }o--o{ PRODUCT : includes',
  '  ORDER ||--o| PAYMENT : settled_by',
].join('\n');

const ECOMMERCE_FOLDER_SOURCE = [
  'ecommerce-platform/',
  '├── apps/',
  '│   ├── storefront/',
  '│   │   ├── src/',
  '│   │   └── package.json',
  '│   └── api-gateway/',
  '│       ├── src/',
  '│       └── Dockerfile',
  '├── packages/',
  '│   ├── domain-models/',
  '│   └── ui-kit/',
  '├── package.json',
  '└── README.md',
].join('\n');

export const PROJECT_TEMPLATE_PRESETS: readonly ProjectTemplatePreset[] = [
  {
    id: 'ecommerce-fullstack',
    label: 'E-Commerce Full-Stack Project',
    projectTitle: 'E-Commerce Full-Stack',
    diagrams: [
      {
        title: 'Checkout Request Flow',
        diagramType: 'flowchart',
        mermaidSource: MICROSERVICE_FLOW_SOURCE,
        simulationSteps: MICROSERVICE_FLOW_SIM,
      },
      {
        title: 'API Authentication Sequence',
        diagramType: 'sequence',
        mermaidSource: API_AUTH_SEQ_SOURCE,
        simulationSteps: API_AUTH_SEQ_SIM,
      },
      {
        title: 'Domain Class Model',
        diagramType: 'class',
        mermaidSource: ECOMMERCE_CLASS_SOURCE,
        simulationSteps: ECOMMERCE_CLASS_SIM,
      },
      {
        title: 'Database ER Schema',
        diagramType: 'er',
        mermaidSource: ECOMMERCE_ER_SOURCE,
        simulationSteps: [],
      },
      {
        title: 'Order Lifecycle FSM',
        diagramType: 'state',
        mermaidSource: STARTER_STATE_SOURCE,
        simulationSteps: STARTER_STATE_SIM,
      },
      {
        title: 'Monorepo Folder Structure',
        diagramType: 'folder',
        mermaidSource: ECOMMERCE_FOLDER_SOURCE,
        simulationSteps: [],
      },
    ],
  },
];
