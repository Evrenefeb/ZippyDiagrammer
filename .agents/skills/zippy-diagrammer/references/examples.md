# Zippy Diagrammer — Valid Examples for All Diagram Types & Projects

Use these examples as structural templates when generating `.json` or `.md` payloads.

---

## 1. Flowchart (Single Diagram JSON)

```json
{
  "schemaVersion": "1.0.0",
  "title": "API Cache & Database Request Flow",
  "workspaceMode": "structured",
  "diagramType": "flowchart",
  "mermaidSource": "flowchart LR\n  Client[Client App] --> GW[API Gateway]\n  GW --> Cache{In Cache?}\n  Cache -->|Yes| Resp[Return Response]\n  Cache -->|No| Svc[Microservice]\n  Svc --> DB[(Database)]\n  DB --> Resp",
  "themeId": "clean-modern",
  "animation": {
    "autoRun": true,
    "globalSpeed": 1,
    "rules": [
      {
        "id": "anim-flow-1",
        "targetId": "flowchart:edge:Client->GW:0",
        "effect": "flow",
        "durationMs": 1200,
        "delayMs": 0,
        "iterationCount": "infinite",
        "enabled": true
      },
      {
        "id": "anim-flow-2",
        "targetId": "flowchart:edge:Svc->DB:0",
        "effect": "flow",
        "durationMs": 1400,
        "delayMs": 0,
        "iterationCount": "infinite",
        "enabled": true
      }
    ]
  },
  "simulationSteps": [
    {
      "id": "sim-1",
      "order": 0,
      "targetId": "flowchart:node:Client",
      "effect": "highlight",
      "durationMs": 1200,
      "caption": "Client initiates an API request"
    },
    {
      "id": "sim-2",
      "order": 1,
      "targetId": "flowchart:edge:Client->GW:0",
      "effect": "flow",
      "durationMs": 1000,
      "caption": "Request reaches the API Gateway"
    },
    {
      "id": "sim-3",
      "order": 2,
      "targetId": "flowchart:node:Cache",
      "effect": "pulse",
      "durationMs": 1200,
      "caption": "Gateway checks if response is cached"
    },
    {
      "id": "sim-4",
      "order": 3,
      "targetId": "flowchart:node:DB",
      "effect": "glow",
      "durationMs": 1200,
      "caption": "On cache miss, Microservice queries Database"
    }
  ]
}
```

---

## 2. Sequence Diagram (Single Diagram JSON)

Notice how `sequence:msg:<index>:<From>-><To>` increments `<index>` globally (`0, 1, 2, 3`).

```json
{
  "schemaVersion": "1.0.0",
  "title": "JWT Login Sequence",
  "workspaceMode": "structured",
  "diagramType": "sequence",
  "mermaidSource": "sequenceDiagram\n  participant Client as Client App\n  participant API as Auth API\n  participant DB as User DB\n  Client->>API: POST /login\n  API->>DB: SELECT user by email\n  DB-->>API: User record\n  API-->>Client: 200 OK (JWT)",
  "themeId": "dark-neon",
  "animation": {
    "autoRun": true,
    "globalSpeed": 1,
    "rules": [
      {
        "id": "seq-anim-1",
        "targetId": "sequence:msg:0:Client->API",
        "effect": "flow",
        "durationMs": 1400,
        "delayMs": 0,
        "iterationCount": "infinite",
        "enabled": true
      }
    ]
  },
  "simulationSteps": [
    {
      "id": "seq-sim-1",
      "order": 0,
      "targetId": "sequence:msg:0:Client->API",
      "effect": "flow",
      "durationMs": 1200,
      "caption": "Client submits login credentials"
    },
    {
      "id": "seq-sim-2",
      "order": 1,
      "targetId": "sequence:msg:1:API->DB",
      "effect": "flow",
      "durationMs": 1200,
      "caption": "Auth API queries User DB"
    },
    {
      "id": "seq-sim-3",
      "order": 2,
      "targetId": "sequence:msg:2:DB->API",
      "effect": "flow",
      "durationMs": 1200,
      "caption": "Database returns hashed credentials"
    },
    {
      "id": "seq-sim-4",
      "order": 3,
      "targetId": "sequence:msg:3:API->Client",
      "effect": "glow",
      "durationMs": 1300,
      "caption": "Auth API issues signed JWT"
    }
  ]
}
```

---

## 3. Class Diagram (Single Diagram JSON)

```json
{
  "schemaVersion": "1.0.0",
  "title": "Payment Domain Model",
  "workspaceMode": "structured",
  "diagramType": "class",
  "mermaidSource": "classDiagram\n  class Payable {\n    <<interface>>\n    +pay(amount)\n  }\n  class Order {\n    +String id\n    +float total\n    +checkout()\n  }\n  class CardPayment {\n    +String last4\n    +pay(amount)\n  }\n  CardPayment ..|> Payable\n  Order --> CardPayment : uses",
  "themeId": "clean-modern",
  "animation": { "autoRun": false, "globalSpeed": 1, "rules": [] },
  "simulationSteps": [
    {
      "id": "cls-1",
      "order": 0,
      "targetId": "class:node:Payable",
      "effect": "highlight",
      "durationMs": 1200,
      "caption": "Payable defines the payment contract"
    },
    {
      "id": "cls-2",
      "order": 1,
      "targetId": "class:edge:CardPayment->Payable:0",
      "effect": "flow",
      "durationMs": 1200,
      "caption": "CardPayment implements Payable"
    },
    {
      "id": "cls-3",
      "order": 2,
      "targetId": "class:edge:Order->CardPayment:0",
      "effect": "flow",
      "durationMs": 1200,
      "caption": "Order delegates checkout to CardPayment"
    }
  ]
}
```

---

## 4. ER Diagram (Single Diagram JSON)

```json
{
  "schemaVersion": "1.0.0",
  "title": "Order Database Schema",
  "workspaceMode": "structured",
  "diagramType": "er",
  "mermaidSource": "erDiagram\n  CUSTOMER {\n    int CustomerID PK\n    string email UK\n  }\n  ORDER {\n    int OrderID PK\n    int CustomerID FK\n    datetime createdAt\n  }\n  CUSTOMER ||--o{ ORDER : places",
  "themeId": "clean-modern",
  "animation": { "autoRun": false, "globalSpeed": 1, "rules": [] },
  "simulationSteps": [
    {
      "id": "er-1",
      "order": 0,
      "targetId": "er:node:CUSTOMER",
      "effect": "highlight",
      "durationMs": 1200,
      "caption": "Customer entity holds unique account identity"
    },
    {
      "id": "er-2",
      "order": 1,
      "targetId": "er:edge:CUSTOMER->ORDER:0",
      "effect": "flow",
      "durationMs": 1200,
      "caption": "One customer can place zero or more orders"
    },
    {
      "id": "er-3",
      "order": 2,
      "targetId": "er:node:ORDER",
      "effect": "glow",
      "durationMs": 1200,
      "caption": "Order links back via CustomerID foreign key"
    }
  ]
}
```

---

## 5. State Machine (`stateDiagram-v2` Single Diagram JSON)

Notice `[*] --> Idle` maps to `state:edge:__start__->Idle:0`, and inside `state Processing { [*] --> Validating ... }` maps to `state:edge:Processing__start__->Validating:0`.

```json
{
  "schemaVersion": "1.0.0",
  "title": "Order Lifecycle FSM",
  "workspaceMode": "structured",
  "diagramType": "state",
  "mermaidSource": "stateDiagram-v2\n  [*] --> Idle\n  Idle --> Processing : submit [isValid] / lockOrder\n  state Processing {\n    [*] --> Validating\n    Validating --> Charging : approved\n    Charging --> [*] : paid\n  }\n  Processing --> Completed : done / sendReceipt\n  Completed --> [*]",
  "themeId": "clean-modern",
  "animation": { "autoRun": false, "globalSpeed": 1, "rules": [] },
  "simulationSteps": [
    {
      "id": "st-1",
      "order": 0,
      "targetId": "state:edge:__start__->Idle:0",
      "effect": "flow",
      "durationMs": 1000,
      "caption": "Order starts in Idle state"
    },
    {
      "id": "st-2",
      "order": 1,
      "targetId": "state:edge:Idle->Processing:0",
      "effect": "flow",
      "durationMs": 1200,
      "caption": "Valid submission locks order and enters Processing"
    },
    {
      "id": "st-3",
      "order": 2,
      "targetId": "state:node:Processing",
      "effect": "pulse",
      "durationMs": 1200,
      "caption": "Compound state validates and charges payment"
    },
    {
      "id": "st-4",
      "order": 3,
      "targetId": "state:node:Completed",
      "effect": "glow",
      "durationMs": 1200,
      "caption": "Receipt is sent and order completes"
    }
  ]
}
```

---

## 6. Folder Structure (Single Diagram JSON)

```json
{
  "schemaVersion": "1.0.0",
  "title": "Web App Folder Structure",
  "workspaceMode": "structured",
  "diagramType": "folder",
  "mermaidSource": "my-app/\n├── src/\n│   ├── components/\n│   │   └── App.tsx\n│   └── main.tsx\n├── package.json\n└── README.md",
  "themeId": "clean-modern",
  "animation": { "autoRun": false, "globalSpeed": 1, "rules": [] },
  "simulationSteps": [
    {
      "id": "fld-1",
      "order": 0,
      "targetId": "folder:node:my-app/src",
      "effect": "highlight",
      "durationMs": 1200,
      "caption": "Application source code lives inside src/"
    },
    {
      "id": "fld-2",
      "order": 1,
      "targetId": "folder:node:my-app/src/main.tsx",
      "effect": "glow",
      "durationMs": 1200,
      "caption": "Application entry point boots React"
    }
  ]
}
```

---

## 7. Multi-Diagram Project (`ProjectDocumentSchema` JSON)

Import via **File -> Import Project (.json)**.

```json
{
  "schemaVersion": "1.0.0",
  "id": "proj-checkout-suite",
  "title": "Checkout Service Suite",
  "activeDiagramId": "diag-checkout-flow",
  "diagrams": [
    {
      "schemaVersion": "1.0.0",
      "id": "diag-checkout-flow",
      "title": "Checkout Flowchart",
      "workspaceMode": "structured",
      "diagramType": "flowchart",
      "mermaidSource": "flowchart TD\n  Cart[Cart] --> Pay[Payment Gateway]\n  Pay --> Done[Confirmed]",
      "themeId": "clean-modern",
      "animation": {
        "autoRun": true,
        "globalSpeed": 1,
        "rules": [
          {
            "id": "rule-flow-1",
            "targetId": "flowchart:edge:Cart->Pay:0",
            "effect": "flow",
            "durationMs": 1200,
            "delayMs": 0,
            "iterationCount": "infinite",
            "enabled": true
          }
        ]
      },
      "simulationSteps": [
        {
          "id": "sim-flow-1",
          "order": 0,
          "targetId": "flowchart:node:Cart",
          "effect": "highlight",
          "durationMs": 1100,
          "caption": "User reviews items in Cart"
        },
        {
          "id": "sim-flow-2",
          "order": 1,
          "targetId": "flowchart:edge:Cart->Pay:0",
          "effect": "flow",
          "durationMs": 1200,
          "caption": "Checkout submits payment request"
        }
      ],
      "createdAt": "2027-01-01T00:00:00.000Z",
      "updatedAt": "2027-01-01T00:00:00.000Z"
    },
    {
      "schemaVersion": "1.0.0",
      "id": "diag-checkout-seq",
      "title": "Payment Sequence",
      "workspaceMode": "structured",
      "diagramType": "sequence",
      "mermaidSource": "sequenceDiagram\n  participant Web\n  participant Stripe\n  Web->>Stripe: Create PaymentIntent\n  Stripe-->>Web: client_secret",
      "themeId": "dark-neon",
      "animation": {
        "autoRun": false,
        "globalSpeed": 1,
        "rules": []
      },
      "simulationSteps": [
        {
          "id": "sim-seq-1",
          "order": 0,
          "targetId": "sequence:msg:0:Web->Stripe",
          "effect": "flow",
          "durationMs": 1200,
          "caption": "Backend creates PaymentIntent"
        }
      ],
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

## 8. Markdown Export/Import Format (Single Diagram Only)

````markdown
# Order Approval Flow

```mermaid
flowchart TD
  Start([Request]) --> Review{Approve?}
  Review -->|Yes| Done([Completed])
%% @zd-meta {"themeId":"clean-modern","animation":{"autoRun":true,"globalSpeed":1,"rules":[{"id":"anim-1","targetId":"flowchart:edge:Start->Review:0","effect":"flow","durationMs":1200,"delayMs":0,"iterationCount":"infinite","enabled":true}]},"simulationSteps":[{"id":"step-1","order":0,"targetId":"flowchart:node:Start","effect":"highlight","durationMs":1100,"caption":"Request enters queue"}]}
```
````
