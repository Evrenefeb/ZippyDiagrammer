import type { DiagramType } from '@/core/schema';
import type { FlowchartDirectionCommand } from './menuCommands';

export interface DiagramTemplatePreset {
  readonly id: string;
  readonly label: string;
  readonly diagramType: DiagramType;
  readonly mermaidSource: string;
}

export const DIAGRAM_TEMPLATE_PRESETS: readonly DiagramTemplatePreset[] = [
  {
    id: 'api-auth-sequence',
    label: 'API Authentication Flow (Sequence)',
    diagramType: 'sequence',
    mermaidSource: [
      'sequenceDiagram',
      '  participant Client as Client App',
      '  participant API as API Gateway',
      '  participant DB as Database',
      '  Client->>API: POST /login',
      '  API->>DB: Query user',
      '  DB-->>API: User record',
      '  API-->>Client: 200 OK (JWT)',
    ].join('\n'),
  },
  {
    id: 'microservice-flow',
    label: 'Microservice Request Flow (Flowchart)',
    diagramType: 'flowchart',
    mermaidSource: [
      'flowchart LR',
      '  Client[Client] --> GW[API Gateway]',
      '  GW --> Cache{In Cache?}',
      '  Cache -->|Yes| Resp[Return Response]',
      '  Cache -->|No| Svc[Service]',
      '  Svc --> DB[(Database)]',
      '  DB --> Resp',
    ].join('\n'),
  },
  {
    id: 'approval-error-flow',
    label: 'Approval & Error Handling (Flowchart)',
    diagramType: 'flowchart',
    mermaidSource: [
      'flowchart TD',
      '  Start([Request Received]) --> Check{Validate}',
      '  Check -->|Valid| Approve[Approve]',
      '  Check -->|Invalid| Reject[Report Error]',
      '  Approve --> Done([Completed])',
      '  Reject --> Done',
    ].join('\n'),
  },
];

export const FLOWCHART_DIRECTION_OPTIONS: readonly {
  readonly value: FlowchartDirectionCommand;
  readonly label: string;
}[] = [
  { value: 'TD', label: 'Top to Bottom (TD)' },
  { value: 'LR', label: 'Left to Right (LR)' },
  { value: 'BT', label: 'Bottom to Top (BT)' },
  { value: 'RL', label: 'Right to Left (RL)' },
];

export const GRID_COLOR_PRESETS: readonly {
  readonly id: string;
  readonly label: string;
  readonly colorMode: 'auto' | 'custom';
  readonly hex: string;
}[] = [
  {
    id: 'auto',
    label: 'Auto (Theme Contrast)',
    colorMode: 'auto',
    hex: '#64748b',
  },
  {
    id: 'slate-light',
    label: 'Light Gray',
    colorMode: 'custom',
    hex: '#94a3b8',
  },
  {
    id: 'slate-dark',
    label: 'Dark Gray',
    colorMode: 'custom',
    hex: '#475569',
  },
  {
    id: 'sky',
    label: 'Sky Blue',
    colorMode: 'custom',
    hex: '#38bdf8',
  },
  {
    id: 'white',
    label: 'High Contrast (White)',
    colorMode: 'custom',
    hex: '#e2e8f0',
  },
];

export const GRID_SIZE_PRESETS: readonly {
  readonly size: number;
  readonly label: string;
}[] = [
  { size: 1, label: 'Thin (1 px)' },
  { size: 1.6, label: 'Normal (1.6 px)' },
  { size: 2.4, label: 'Bold (2.4 px)' },
  { size: 3.2, label: 'Extra Bold (3.2 px)' },
];

export interface ShortcutGroup {
  readonly title: string;
  readonly items: readonly {
    readonly keys: string;
    readonly description: string;
  }[];
}

export const KEYBOARD_SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  {
    title: 'File (Project)',
    items: [
      { keys: 'Ctrl+S', description: 'Save active project locally' },
      { keys: 'F2', description: 'Rename active diagram title' },
      { keys: 'Alt+Shift+F', description: 'Add new Flowchart to project' },
      { keys: 'Alt+Shift+S', description: 'Add new Sequence diagram to project' },
      { keys: 'Alt+Shift+I', description: 'Import AI JSON / Markdown diagram into project' },
    ],
  },
  {
    title: 'Edit',
    items: [
      { keys: 'Ctrl+Z', description: 'Undo' },
      { keys: 'Ctrl+Y / Ctrl+Shift+Z', description: 'Redo' },
      { keys: 'Alt+Shift+C', description: 'Copy Mermaid code to clipboard' },
      { keys: 'Delete', description: 'Delete selected element (when canvas focused)' },
    ],
  },
  {
    title: 'View',
    items: [
      { keys: 'Ctrl+B', description: 'Toggle left panel (Project / Simulation)' },
      { keys: 'Alt+Shift+B', description: 'Toggle right panel (Code & Preview)' },
      { keys: 'Ctrl+= / Ctrl+-', description: 'Zoom canvas in / out' },
      { keys: 'Ctrl+0', description: 'Fit canvas to view' },
    ],
  },
  {
    title: 'Run & Help',
    items: [
      { keys: 'Space', description: 'Play / Pause (when canvas focused)' },
      { keys: '← / →', description: 'Previous / Next simulation step' },
      { keys: 'Ctrl+/', description: 'Open keyboard shortcuts' },
    ],
  },
];

/**
 * Single i18n-ready English label dictionary for `TopBar` and its modals.
 */
export const TOP_BAR_LABELS = {
  brandName: 'Zippy Diagrammer',
  menus: {
    file: 'File',
    edit: 'Edit',
    diagram: 'Diagram',
    view: 'View',
    run: 'Run',
    help: 'Help',
  },
  file: {
    newProject: 'New Project',
    savedProjects: 'Saved Projects',
    noSavedProjects: 'No saved projects yet.',
    saveProject: 'Save Project',
    saving: 'Saving...',
    renameProject: 'Rename Project',
    importProject: 'Import Project (.json)',
    exportProject: 'Export Project',
    exportProjectJson: 'Project Package (.json)',
    exportProjectMd: 'Project Summary (.md)',
    deleteProject: 'Delete Project',
  },
  edit: {
    undo: 'Undo',
    redo: 'Redo',
    copyMermaid: 'Copy Mermaid Code',
    deleteSelected: 'Delete Selected Element',
    autoLayout: 'Auto-Layout',
    clearAnimations: 'Clear Animation Rules',
    clearSimulations: 'Clear Simulation Steps',
  },
  diagram: {
    type: 'Diagram Type',
    flowchart: 'Flowchart',
    sequence: 'Sequence',
    classDiagram: 'Class Diagram',
    newDiagram: 'New',
    importDiagram: 'Import (AI JSON / MD)',
    exportDiagram: 'Export',
    exportJson: 'AI JSON (.json)',
    exportMd: 'Markdown + Simulation (.md)',
    exportSvg: 'Obsidian Animated SVG (.svg)',
    copyPrompt: 'Copy AI Prompt Template',
    direction: 'Direction',
    templates: 'Templates',
    resetDefault: 'Reset to Default Template',
  },
  view: {
    toggleLeftSidebar: 'Left Panel: Simulation',
    toggleRightSidebar: 'Right Panel: Code & Preview',
    appearance: 'Appearance',
    lightMode: 'Light Mode',
    darkMode: 'Dark Mode',
    zoomIn: 'Zoom In',
    zoomOut: 'Zoom Out',
    fitView: 'Fit to View',
    gridMenu: 'Grid',
    gridVisible: 'Show Grid',
    gridColorHeading: 'Color',
    gridCustomColor: 'Custom Color',
    gridSizeHeading: 'Thickness',
    gridReset: 'Reset Grid to Default',
    showMetadata: 'Show Metadata Comments (%%)',
    fullscreen: 'Fullscreen',
  },
  run: {
    modeAnimation: 'Mode: Animation',
    modeSimulation: 'Mode: Simulation',
    playPause: 'Play / Pause',
    stopReset: 'Stop / Reset',
    prevStep: 'Previous Step',
    nextStep: 'Next Step',
    toggleAutoRun: 'Toggle Auto-Run',
  },
  help: {
    shortcuts: 'Keyboard Shortcuts',
    mermaidGuide: 'Mermaid Quick Guide',
    about: 'About Zippy Diagrammer',
  },
  quick: {
    renameTooltip: 'Click to rename diagram',
    switchToLight: 'Switch to light mode',
    switchToDark: 'Switch to dark mode',
  },
  toasts: {
    saved: 'Project saved',
    projectImported: 'Project imported',
    projectImportError: 'Invalid project JSON file',
    mermaidCopied: 'Mermaid code copied',
    promptCopied: 'AI Prompt template copied',
  },
  confirm: {
    cancel: 'Cancel',
    confirm: 'Confirm',
    deleteProjectTitle: 'Delete current project?',
    deleteProjectMessage:
      'This project and all diagrams inside it will be permanently removed from local storage.',
    clearAnimationsTitle: 'Clear all animation rules?',
    clearAnimationsMessage:
      'All continuous animation rules in the current diagram will be deleted.',
    clearSimulationsTitle: 'Clear all simulation steps?',
    clearSimulationsMessage:
      'All ordered simulation steps in the current diagram will be deleted.',
    resetTemplateTitle: 'Reset to default template?',
    resetTemplateMessage:
      'The current Mermaid code will be replaced with the default template for this diagram type (can be undone with Ctrl+Z).',
  },
} as const;
