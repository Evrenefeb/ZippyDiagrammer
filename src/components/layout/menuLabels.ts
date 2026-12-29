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
    label: 'API Kimlik Doğrulama Akışı (Sequence)',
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
    label: 'Mikroservis İstek Akışı (Flowchart)',
    diagramType: 'flowchart',
    mermaidSource: [
      'flowchart LR',
      '  Client[İstemci] --> GW[API Gateway]',
      '  GW --> Cache{Önbellekte mi?}',
      '  Cache -->|Evet| Resp[Yanıt Dön]',
      '  Cache -->|Hayır| Svc[Servis]',
      '  Svc --> DB[(Veritabanı)]',
      '  DB --> Resp',
    ].join('\n'),
  },
  {
    id: 'approval-error-flow',
    label: 'Onay & Hata Yönetimi (Flowchart)',
    diagramType: 'flowchart',
    mermaidSource: [
      'flowchart TD',
      '  Start([Talep Alındı]) --> Check{Doğrulama}',
      '  Check -->|Geçerli| Approve[Onayla]',
      '  Check -->|Hatalı| Reject[Hata Bildir]',
      '  Approve --> Done([Tamamlandı])',
      '  Reject --> Done',
    ].join('\n'),
  },
];

export const FLOWCHART_DIRECTION_OPTIONS: readonly {
  readonly value: FlowchartDirectionCommand;
  readonly label: string;
}[] = [
  { value: 'TD', label: 'Yukarıdan Aşağıya (TD)' },
  { value: 'LR', label: 'Soldan Sağa (LR)' },
  { value: 'BT', label: 'Aşağıdan Yukarıya (BT)' },
  { value: 'RL', label: 'Sağdan Sola (RL)' },
];

export const GRID_COLOR_PRESETS: readonly {
  readonly id: string;
  readonly label: string;
  readonly colorMode: 'auto' | 'custom';
  readonly hex: string;
}[] = [
  {
    id: 'auto',
    label: 'Otomatik (Tema Kontrastı)',
    colorMode: 'auto',
    hex: '#64748b',
  },
  {
    id: 'slate-light',
    label: 'Açık Gri',
    colorMode: 'custom',
    hex: '#94a3b8',
  },
  {
    id: 'slate-dark',
    label: 'Koyu Gri',
    colorMode: 'custom',
    hex: '#475569',
  },
  {
    id: 'sky',
    label: 'Gök Mavisi',
    colorMode: 'custom',
    hex: '#38bdf8',
  },
  {
    id: 'white',
    label: 'Yüksek Kontrast (Beyaz)',
    colorMode: 'custom',
    hex: '#e2e8f0',
  },
];

export const GRID_SIZE_PRESETS: readonly {
  readonly size: number;
  readonly label: string;
}[] = [
  { size: 1, label: 'İnce (1 px)' },
  { size: 1.6, label: 'Normal (1.6 px)' },
  { size: 2.4, label: 'Kalın (2.4 px)' },
  { size: 3.2, label: 'Ekstra Kalın (3.2 px)' },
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
    title: 'Dosya (Proje)',
    items: [
      { keys: 'Ctrl+S', description: 'Aktif projeyi yerel kaydet' },
      { keys: 'F2', description: 'Aktif diyagram başlığını yeniden adlandır' },
      { keys: 'Alt+Shift+F', description: 'Projeye yeni Flowchart ekle' },
      { keys: 'Alt+Shift+S', description: 'Projeye yeni Sequence ekle' },
      { keys: 'Alt+Shift+I', description: 'Projeye AI JSON / Markdown diyagram içe aktar' },
    ],
  },
  {
    title: 'Düzenle',
    items: [
      { keys: 'Ctrl+Z', description: 'Geri Al' },
      { keys: 'Ctrl+Y / Ctrl+Shift+Z', description: 'Yinele' },
      { keys: 'Alt+Shift+C', description: 'Mermaid kodunu panoya kopyala' },
      { keys: 'Delete', description: 'Seçili öğeyi sil (tuval odaklıyken)' },
    ],
  },
  {
    title: 'Görünüm',
    items: [
      { keys: 'Ctrl+B', description: 'Sol paneli (Simülasyon) göster / gizle' },
      { keys: 'Alt+Shift+B', description: 'Sağ paneli (Kod & Preview) göster / gizle' },
      { keys: 'Ctrl+= / Ctrl+-', description: 'Tuvali yakınlaştır / uzaklaştır' },
      { keys: 'Ctrl+0', description: 'Tuvali ekrana sığdır (Fit to View)' },
    ],
  },
  {
    title: 'Oynat & Yardım',
    items: [
      { keys: 'Space', description: 'Oynat / Duraklat (tuval odaklıyken)' },
      { keys: '← / →', description: 'Önceki / Sonraki simülasyon adımı' },
      { keys: 'Ctrl+/', description: 'Klavye kısayollarını aç' },
    ],
  },
];

/**
 * Single i18n-ready Turkish label dictionary for `TopBar` and its modals.
 */
export const TOP_BAR_LABELS = {
  brandName: 'Zippy Diagrammer',
  menus: {
    file: 'Dosya',
    edit: 'Düzenle',
    diagram: 'Diyagram',
    view: 'Görünüm',
    run: 'Oynat',
    help: 'Yardım',
  },
  file: {
    newProject: 'Yeni Proje',
    savedProjects: 'Kayıtlı Projeler',
    noSavedProjects: 'Henüz kayıtlı proje yok.',
    saveProject: 'Projeyi Kaydet',
    saving: 'Kaydediliyor...',
    renameProject: 'Proje Adını Değiştir',
    importProject: 'Proje İçe Aktar (.json)',
    exportProject: 'Proje Dışa Aktar',
    exportProjectJson: 'Proje Paketi (.json)',
    exportProjectMd: 'Proje Özeti (.md)',
    deleteProject: 'Projeyi Sil',
  },
  edit: {
    undo: 'Geri Al',
    redo: 'Yinele',
    copyMermaid: 'Mermaid Kodunu Kopyala',
    deleteSelected: 'Seçili Öğeyi Sil',
    autoLayout: 'Otomatik Yerleşim (Auto-Layout)',
    clearAnimations: 'Animasyon Kurallarını Temizle',
    clearSimulations: 'Simülasyon Adımlarını Temizle',
  },
  diagram: {
    type: 'Diyagram Tipi',
    flowchart: 'Flowchart',
    sequence: 'Sequence',
    classDiagram: 'Class (Yakında · M6)',
    newDiagram: 'Yeni',
    importDiagram: 'İçe Aktar (AI JSON / MD)',
    exportDiagram: 'Dışa Aktar',
    exportJson: 'AI JSON (.json)',
    exportMd: 'Markdown + Simülasyon (.md)',
    exportSvg: 'Obsidian Animasyonlu SVG (.svg)',
    copyPrompt: 'AI Prompt Şablonu Kopyala',
    direction: 'Akış Yönü',
    templates: 'Hazır Şablonlar',
    resetDefault: 'Varsayılan Şablona Sıfırla',
  },
  view: {
    toggleLeftSidebar: 'Sol Panel: Simülasyon',
    toggleRightSidebar: 'Sağ Panel: Kod & Preview',
    appearance: 'Görünüm Modu',
    lightMode: 'Açık Mod (Light)',
    darkMode: 'Koyu Mod (Dark)',
    zoomIn: 'Yakınlaştır',
    zoomOut: 'Uzaklaştır',
    fitView: 'Ekrana Sığdır (Fit to View)',
    gridMenu: 'Izgara (Grid)',
    gridVisible: 'Izgarayı Göster',
    gridColorHeading: 'Renk',
    gridCustomColor: 'Özel Renk Seç',
    gridSizeHeading: 'Kalınlık',
    gridReset: 'Izgarayı Varsayılana Sıfırla',
    showMetadata: 'Metadata Yorumlarını Göster (%%)',
    fullscreen: 'Tam Ekran',
  },
  run: {
    modeAnimation: 'Mod: Animasyon',
    modeSimulation: 'Mod: Simülasyon',
    playPause: 'Oynat / Duraklat',
    stopReset: 'Durdur / Sıfırla',
    prevStep: 'Önceki Adım',
    nextStep: 'Sonraki Adım',
    toggleAutoRun: 'Auto-Run Aç / Kapat',
  },
  help: {
    shortcuts: 'Klavye Kısayolları',
    mermaidGuide: 'Mermaid Hızlı Rehber',
    about: 'Zippy Diagrammer Hakkında',
  },
  quick: {
    renameTooltip: 'Diyagramı yeniden adlandırmak için tıkla',
    switchToLight: 'Açık moda geç',
    switchToDark: 'Koyu moda geç',
  },
  toasts: {
    saved: 'Proje kaydedildi',
    projectImported: 'Proje içe aktarıldı',
    projectImportError: 'Geçersiz proje JSON dosyası',
    mermaidCopied: 'Mermaid kodu kopyalandı',
    promptCopied: 'AI Prompt şablonu kopyalandı',
  },
  confirm: {
    cancel: 'Vazgeç',
    confirm: 'Onayla',
    deleteProjectTitle: 'Mevcut proje silinsin mi?',
    deleteProjectMessage:
      'Bu proje ve içindeki tüm diyagramlar yerel depolamadan kalıcı olarak kaldırılacak.',
    clearAnimationsTitle: 'Tüm animasyon kuralları temizlensin mi?',
    clearAnimationsMessage:
      'Mevcut diyagramdaki tüm sürekli animasyon kuralları silinecek.',
    clearSimulationsTitle: 'Tüm simülasyon adımları temizlensin mi?',
    clearSimulationsMessage:
      'Mevcut diyagramdaki tüm sıralı simülasyon adımları silinecek.',
    resetTemplateTitle: 'Varsayılan şablona sıfırlansın mı?',
    resetTemplateMessage:
      'Mevcut Mermaid kodu seçili diyagram tipinin varsayılan şablonuyla değiştirilecek (Ctrl+Z ile geri alınabilir).',
  },
} as const;
