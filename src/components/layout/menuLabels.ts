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

export interface ShortcutGroup {
  readonly title: string;
  readonly items: readonly {
    readonly keys: string;
    readonly description: string;
  }[];
}

export const KEYBOARD_SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  {
    title: 'Dosya',
    items: [
      { keys: 'Alt+Shift+F', description: 'Yeni Flowchart oluştur' },
      { keys: 'Alt+Shift+S', description: 'Yeni Sequence oluştur' },
      { keys: 'Ctrl+S', description: 'Mevcut diyagramı yerel kaydet' },
      { keys: 'F2', description: 'Diyagram başlığını yeniden adlandır' },
      { keys: 'Alt+Shift+I', description: 'AI JSON / Markdown içe aktar' },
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
      { keys: 'Ctrl+B', description: 'Sol paneli göster / gizle' },
      { keys: 'Alt+1 / Alt+2 / Alt+3', description: 'Kod / Simülasyon / Tema sekmesi' },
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
 * Future `Locale` support can swap this object without refactoring UI components.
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
    newDiagram: 'Yeni Diyagram',
    newFlowchart: 'Flowchart',
    newSequence: 'Sequence',
    savedDiagrams: 'Kayıtlı Diyagramlar',
    noSavedDiagrams: 'Henüz kayıtlı diyagram yok.',
    save: 'Kaydet',
    saving: 'Kaydediliyor...',
    rename: 'Yeniden Adlandır',
    import: 'İçe Aktar',
    importAi: 'AI JSON / Markdown İçe Aktar',
    importTheme: 'Tema Dosyası (.theme.json)',
    export: 'Dışa Aktar',
    exportJson: 'AI JSON (.json)',
    exportJsonDesc: 'AI uyumlu belge paketi',
    exportMd: 'Markdown + Simülasyon (.md)',
    exportMdDesc: 'Mermaid bloğu ve adım özeti',
    exportSvg: 'Obsidian Animasyonlu SVG (.svg)',
    exportSvgDesc: 'Script içermeyen saf CSS SVG',
    copyPrompt: 'AI Prompt Şablonu Kopyala',
    copyPromptDesc: 'LLM için JSON şema promptu',
    deleteCurrent: 'Mevcut Diyagramı Sil',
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
    direction: 'Akış Yönü',
    templates: 'Hazır Şablonlar',
    resetDefault: 'Varsayılan Şablona Sıfırla',
  },
  view: {
    toggleSidebar: 'Sol Paneli Göster / Gizle',
    codePanel: 'Kod Paneli',
    simulationPanel: 'Simülasyon Paneli',
    themePanel: 'Tema Paneli',
    zoomIn: 'Yakınlaştır',
    zoomOut: 'Uzaklaştır',
    fitView: 'Ekrana Sığdır (Fit to View)',
    toggleGrid: 'Izgara (Grid) Göster / Gizle',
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
    aiImport: 'AI İçe Aktar',
    export: 'Dışa Aktar',
    renameTooltip: 'Diyagramı yeniden adlandırmak için tıkla',
  },
  toasts: {
    saved: 'Diyagram kaydedildi',
    mermaidCopied: 'Mermaid kodu kopyalandı',
    promptCopied: 'AI Prompt şablonu kopyalandı',
    themeImported: 'Tema içe aktarıldı',
    themeImportError: 'Geçersiz .theme.json dosyası',
  },
  confirm: {
    cancel: 'Vazgeç',
    confirm: 'Onayla',
    deleteDiagramTitle: 'Mevcut diyagram silinsin mi?',
    deleteDiagramMessage:
      'Bu diyagram yerel depolamadan kalıcı olarak kaldırılacak.',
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
