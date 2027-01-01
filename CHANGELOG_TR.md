# Changelog

Bu projedeki tüm önemli değişiklikler bu dosyada versiyon bazlı olarak belgelenir.
Format [Keep a Changelog](https://keepachangelog.com/tr/1.1.0/) prensiplerini temel alır.

---

## [0.9.3] - 2027-01-01 — AI Import Skill, Güncel Ajan Kuralları & İngilizce Standardizasyonu

`v0.9.3` sürümü ile doğrulanmış Zippy Diagrammer importları üretmek için workspace AI skill'i ve tek dosyalık standalone rehber eklendi, `AGENTS.md` (ve `AGENTS_TR.md`) 6 diyagramlık güncel mimari ile skill bakım kurallarına göre yenilendi ve dokümantasyon/kaynak/test dosyaları İngilizceye standartlaştırıldı.

### Eklendi (Added)
- **Workspace AI Import Skill (`.agents/skills/zippy-diagrammer/`):**
  - Tek diyagram (`AIImportPayload`), çoklu diyagram projesi (`ProjectDocument`) ve isteğe bağlı Markdown (`%% @zd-meta`) üretimi için `SKILL.md`.
  - 6 diyagram türünün tamamı (`flowchart`, `sequence`, `class`, `er`, `state`, `folder`) için şema kısıtları ve deterministik `data-zd-id` / parser kuralları (`references/schema-and-ids.md`).
  - Tüm 6 diyagram türü, çoklu proje ve Markdown metadata için doğrulanmış örnekler (`references/examples.md`).
  - Harici bağımlılık gerektirmeyen Node.js doğrulama scripti (`scripts/validate.mjs`).
- **Standalone GitHub AI Import Rehberi (`docs/ai-import-skill.md`):** Harici LLM'ler (ChatGPT, Claude, Gemini, Cursor) için tek dosyalık rehber.
- **Türkçe Doküman Kopyaları:** İngilizce esas dosyaların yanında `AGENTS_TR.md`, `CHANGELOG_TR.md` ve `PROMPT_TR.md` korundu.

### Değiştirildi (Changed)
- **`AGENTS.md` Yenilemesi:** Tamamlanmış M0–M5 dalga tabloları yerine güncel 6 diyagramlık mimari, i18n/şema altın kuralları, soru-cevap protokolü ve yeni diyagram + AI skill güncelleme kontrol listesi eklendi.
- **İngilizce Standardizasyonu:** `CHANGELOG.md`, `PROMPT.md`, `docs/top-bar-menu-tree.md`, `docs/risk-register.md`, `src/components/layout/menuLabels.ts`, hata mesajları (`projectExporter.ts`, `themeEngine.ts`, `mermaidRenderer.ts`), `src/` yorumları, test fixture'ları, birim testler ve E2E testleri (`zd:locale = 'en'`) İngilizceye çevrildi.
- **Hakkında Modal Sürümü (`HelpModals.tsx`):** Sürüm etiketi `v0.9.3` olarak güncellendi.

---

## [0.9.2] - 2026-12-30 — Diyagram & Proje Şablonları ve Menü Yeniden Yapılandırması

`v0.9.2` sürümü ile tüm 6 diyagram tipi için hem normal hem simülasyonlu hazır şablonlar, 6 diyagramı tek tıkla kuran çoklu diyagram proje şablonu ve tip bazlı `Templates` menü düzeni eklendi.

### Eklendi (Added)
- **Diyagram Şablonları (`src/core/templates/presets.ts`):** Tüm şablon içerikleri İngilizce olmak üzere her şablon **Normal** ve **(Simulated)** (hazır `simulationSteps` ve açıklamalı) çifti halinde eklendi:
  - **Flowchart:** `Microservice Request Flow`, `Approval & Error Handling`
  - **Sequence:** `API Authentication Flow`
  - **Class Diagram:** `E-Commerce Domain Model` ve referans görselden **`GUI Window & Shapes`** (`Frame`, `Window`, `Event`, `DrawingContext`, `ConsoleWindow`, `DialogBox`, `DataController`, `<<abstract>> Shape`, `Circle`, `Rectangle`, `Polygon`, `Point`)
  - **ER Diagram:** referans görselden **`Academic Research Schema`** (`Position`, `Paper`, `Researcher`, `LabAssistant`, `Professor`, `Project`, `School`, `Professor_School`, `Institution`)
  - **Folder Structure:** `Project Starter Tree`
  - **State Machine:** `Order Processing FSM`
- **Proje Şablonu (`E-Commerce Full-Stack Project`):** `File → Project Templates` alt menüsünden tek tıkla tüm 6 diyagram tipini (Flowchart, Sequence, Class, ER, State Machine, Folder Structure) simülasyon adımlarıyla birlikte yeni proje olarak oluşturma desteği (`useProjectStore.createProjectFromTemplate`, `addDiagramFromTemplate`).

### Değiştirildi (Changed)
- **Tip Bazlı `Templates` Menüsü (`TopBar.tsx`):** Eski genel `Diagram → Preset Templates` menüsü kaldırılarak her diyagram tipinin kendi alt menüsüne (`Diagram → Diagram Type → <Tip> → Templates`) taşındı.
- **Otomatik Simülasyon Modu:** `(Simulated)` bir şablon veya simülasyon adımı içeren proje şablonu açıldığında oynatma modu otomatik olarak `simulation` moduna geçer.
- **i18n Güncellemesi (`types.ts`, `tr.ts`, `en.ts`):** `Project Templates` / `Proje Şablonları` ve `Templates` / `Şablonlar` anahtarları eklendi.

---

## [0.9.1] - 2026-12-30 — Çok Dilli Destek (i18n), Konuşma Dili Dışa Aktarımı & 4 Yeni Diyagram Tipi

`v0.9.1` sürümü ile modüler TR/EN yerelleştirme sistemi, İngilizce konuşma dili (Naive Language) dışa aktarımı ve 4 yeni görsel diyagram çalışma alanı (**Class**, **ER**, **Folder Structure**, **State Machine**) eklendi.

### Eklendi (Added)
- **Modüler Lokalizasyon / i18n Sistemi (`src/i18n/`, commit `f3a1498`):**
  - Açık kaynak katkıcıları için kayıt tabanlı `LOCALE_REGISTRY`, tarayıcı dil algılama (`localStorage('zd:locale')` → `navigator.language` → `'en'` varsayılanı), **Türkçe (`tr`)** ve **İngilizce (`en`)** tam sözlükleri (`types.ts`, `locales/tr.ts`, `locales/en.ts`).
  - `TopBar` üzerinde Undo/Redo ve Light/Dark düğmeleri arasına yerleştirilen dil seçici açılır menüsü (`data-testid="language-dropdown-btn"`).
  - Tüm arayüz bileşenlerindeki ve store varsayılanlarındaki sabit metinler `useI18n()` ile yerelleştirildi (`tests/unit/i18n.test.ts` eklendi).
- **İngilizce Konuşma Dili (Naive Language) Dışa Aktarımı (`src/core/export/naiveLanguageExporter.ts`, commit `a3dca5e`):**
  - Harici LLM/API gerektirmeden deterministik AST → doğal İngilizce (EN) anlatım motoru ve genişletilebilir `NAIVE_NARRATOR_REGISTRY`.
  - **Prose (`.txt`)** düz paragraf ve **Structured (`.md`)** özet + madde işaretli adım adım akış seçenekleri (`Diagram → <Tip> → Export`).
  - Tüm 6 diyagram tipi (`flowchart`, `sequence`, `class`, `er`, `folder`, `state`) ve varsa simülasyon adımları desteklenir.
- **Class Diagram Çalışma Alanı (`src/components/classDiagram/`, `src/core/adapters/classDiagram.ts`, commit `8893ba5`, `ebfd282`):**
  - LiveMermaid tarzı React Flow tuvali: `+ Class` (kalın başlık), `+ Abstract Class` (**kalın + italik** `<<ClassName>>`), `+ Interface` (normal başlık, yalnızca `[+ Method]`).
  - 6 ilişki oku (`Association`, `Inheritance`, `Composition`, `Aggregation`, `Dependency`, `Relationship ..|>`), çift tıkla satır içi başlık/üye düzenleme, renk seçiciler, 8 port ve `zd:class-handles:<diagramId>` pinpoint kalıcılığı.
- **ER Diagram Çalışma Alanı (`src/components/erDiagram/`, `src/core/adapters/erDiagram.ts`, commit `f69aa3e`):**
  - `+ Entity` (LiveMermaid tarzı) ve Draw.io esintili katlanabilir 2 sütunlu `+ Table` (`PK | UniqueID`, satır ekleme/düzenleme, tıklayarak `PK/FK/UK` değiştirme) düğümleri.
  - Crow's Foot kardinalite işaretçileri (`Zero or one`, `Exactly one`, `Zero or more`, `One or more`), `Identifying (solid)` düz/kesikli çizgi, varsayılan **Many-to-many (`}o--o{`)** bağlantı ve 8 port pinpoint kalıcılığı.
- **Folder Structure Diyagramı (`src/components/folderDiagram/`, `src/core/adapters/folderDiagram.ts`, commit `4d75165`):**
  - UtilityCove esintili `Visual Editor` (sürükle-bırak sıralama ve iç içe taşıma, çift tıkla yeniden adlandırma, alt klasör/dosya ekleme, kök klasör ekleme), `Upload Folder` (yerel klasör tarama ve `node_modules`/`.git`/`dist`/`build` filtresi) ve `ASCII Preview` (`/` toggle, kopyala, `.txt` indir).
  - Sağ üst Kod paneli ve sağ alt Önizleme paneli ile çift yönlü ASCII (`├──`, `└──`, `│`) senkronizasyonu; `.md` çıktısında `text` kod bloğu desteği.
- **State Machine (FSM) Diyagramı & Etkileşimli Test Runner (`src/components/stateDiagram/`, `src/core/adapters/stateDiagram.ts`, commit `48f057b`, `828c884`):**
  - PixelOkay esintili görsel FSM çalışma alanı: `State`, `Initial [*]`, `Final [*]`, `Choice <<choice>>`, yeniden boyutlandırılabilir **`Compound State`** ve `event [guard] / action` geçiş etiketleri.
  - Canlı **Etkileşimli FSM Test Runner** (`Test FSM` / `Durum Makinesini Dene`): aktif durum/üst bileşik durum vurgusu, tıklanabilir olay tetikleyicileri, `Step Back`, `Reset` ve geçiş geçmişi izi.

### Düzeltildi (Fixed)
- **Class Diagram Pinpoint Bağlantıları (`ebfd282`):** Kenarların her zaman düğümün `top-left` portuna bağlanması sorunu, `sourceHandle`/`targetHandle` değerlerinin `localStorage`'a (`zd:class-handles:<diagramId>`) kaydedilmesi ve yön değişiminde takas edilmesiyle giderildi.
- **State Diagram Compound Layout Çökmesi (`828c884`):** `@dagrejs/dagre` kütüphanesinin `compound: true` modunda parent düğümüne doğrudan bağlanan kenarlarda `TypeError: Cannot set properties of undefined (setting 'rank')` fırlatması sorunu, iki aşamalı (bottom-up) non-compound Dagre düzeni ve `try/catch` ızgara geri dönüşü ile çözüldü.

---

## [0.9.0] - 2026-12-30 — Stüdyo Arayüzü, Çoklu Diyagram Projeleri & Kalite Güvencesi (`M5`)

`v0.9.0` sürümü ile birlikte 3 sütunlu hibrit stüdyo yerleşimi, çoklu diyagram proje yönetimi, simülasyon izolasyonu, özelleştirilebilir ızgara (grid), Light/Dark mod sadeleştirmesi ve tam kapsamlı Vitest + Playwright E2E + performans/güvenlik test paketi tamamlandı.

### Eklendi (Added)
- **Çoklu Diyagram Proje Sistemi (`useProjectStore`, `ProjectPanel`, `projectStorage`, `projectExporter`):** Tek bir proje altında birden fazla Flowchart ve Sequence diyagramı oluşturma, yeniden adlandırma, çoğaltma, silme ve `.json` (Proje Paketi — tüm layout, simülasyon ve animasyonlarla) / `.md` (Proje Özeti) olarak içe/dışa aktarma.
- **Simülasyon & Animasyon İzolasyonu:** Diyagramlar arası geçişte ve diyagram tipi değişiminde her diyagramın kendi gömülü `simulationSteps` ve `animation.rules` verisi korunur; motorlar otomatik sıfırlanır.
- **3 Sütunlu Stüdyo Yerleşimi (`AppShell`, `MermaidPreviewPanel`):** Sol `[ Proje | Simülasyon ]` paneli, orta etkileşimli tuval ve sağda boyutlandırılabilir `%50 / %50` canlı `CodeEditorPanel` + salt okunur `MermaidPreviewPanel`.
- **Masaüstü Tarzı `TopBar` & Çakışmasız Kısayollar (`TopBar`, `menuCommands`, `menuLabels`, `HelpModals`):** `Dosya` (Proje), `Düzenle`, `Diyagram` (tip bazlı `Yeni` / `İçe Aktar` / `Dışa Aktar` + akış yönü + şablonlar), `Görünüm` (Light/Dark + özelleştirilebilir renk/kalınlıklı `Izgara` alt menüsü), `Oynat` ve `Yardım` menüleri; tarayıcı kısayollarıyla çakışmayan `Alt+Shift+*` / `Ctrl+*` kısayolları.
- **Simülasyon Destekli Dışa Aktarma (`narrativeBuilder`, `svgExporter`, `mdExporter`):** `.md` ve LLM Prompt Şablonu çıktılarında adım adım okunabilir simülasyon/animasyon akışları; `.svg` çıktılarında saf CSS `@keyframes` simülasyon zaman çizelgesi ve opsiyonel `caption` çubuğu.
- **Milestone 5 Test & Risk Denetimi (`M5.1` – `M5.3`):**
  - `tests/fixtures/` örnek `.json`/`.mmd` dosyaları ve `project.test.ts`, `exporters.test.ts`, `ProjectPanel.test.tsx`, `ImportAIModal.test.tsx` (12 dosya, 94/94 Vitest testi).
  - `tests/e2e/app.spec.ts`, `tests/e2e/export.spec.ts`, `tests/e2e/performance.spec.ts` (9/9 Playwright E2E + 55 düğümlü performans testi).
  - `docs/risk-register.md` (`R-01` – `R-05` güvenlik ve performans denetim kaydı).

### Değiştirildi (Changed)
- **Light / Dark Mod Sadeleştirmesi:** Özel tema editörü (`ThemeEditorPanel`) ve `.theme.json` içe/dışa aktarma kaldırılarak sade Light ve Dark moduna geçildi.
- **Kapsam Güncellemesi:** `Freeform` (`M6`) fazı proje kapsamından çıkarıldı.

### Düzeltildi (Fixed)
- **Flowchart Modunda `SyntaxErrorBanner`:** `FlowchartWorkspace` geçersiz Mermaid sözdizimi tespit ettiğinde artık `reportSyntaxError` çağırarak alt kurtarma şeridini (`Geri Al (Ctrl+Z)`) aktif eder.

---

## [0.5.0] - 2026-12-29 — Dalga 5 (AI-Ready Export/Import, Obsidian SVG & LiveMermaid Görsel Editörler)

Dalga 5 (`M4.1`, `M4.2`, `M4.3`) ile birlikte AI-ready dışa/içe aktarım, Obsidian uyumlu `<script>`-siz CSS `@keyframes` `.svg` dışa aktarımı ve LiveMermaid esintili görsel diyagram editörleri tamamlanarak doğrulandı.

### Eklendi (Added)

#### `M4.1` — AI-Ready JSON & Markdown Dışa Aktarım (commit `5570d3d`)
- **`jsonExporter.ts` (`src/core/export/jsonExporter.ts`):** `DiagramDocumentSchema` ve `AIImportPayloadSchema` (Zod `R-04`) doğrulamalı `exportDiagramToJson`, deterministik `data-zd-id` kurallarını öğreten `buildLlmPromptTemplate` ve panoya tek tıkla kopyalayan `copyLlmPromptTemplate` (*"Prompt Şablonu Kopyala"*).
- **`mdExporter.ts` (`src/core/export/mdExporter.ts`):** `%% @zd-meta` animasyon/simülasyon/tema metadata'sını kayıpsız gömen GitHub/Obsidian uyumlu `exportDiagramToMarkdown` ve Markdown içinden Mermaid bloğunu çıkaran `extractMermaidFromMarkdown`.

#### `M4.2` — AI İçe Aktarma Modalı & TopBar Entegrasyonu
- **`ImportAIModal.tsx` (`src/components/modals/ImportAIModal.tsx`):** LLM'den yapıştırılan veya yüklenen `.json` / `.md` / `.mmd` içeriklerini `AIImportPayloadSchema` ve adaptör sözdizimi kontrolüyle doğrulayıp `useDiagramStore.importAIPayload(...)` üzerinden tek tıkla yükleyen modal; modal içinden *"Prompt Şablonu Kopyala"* desteği.
- **`TopBar.tsx` & `App.tsx`:** `AI İçe Aktar` butonu, `Export` menüsüne `.json`, `.md`, `.svg` indirme ve `Prompt Şablonu Kopyala` aksiyonları bağlandı.

#### `M4.3` — Obsidian Uyumlu `<script>`-siz CSS `@keyframes` SVG Export
- **`svgExporter.ts` (`src/core/export/svgExporter.ts`):** Klonlanan SVG üzerinde tüm `<script>`, `<iframe>`, `on*` inline event ve `javascript:` URI'larını temizleyen (`R-03`, `R-04`), `--zd-*` tema değişkenlerini, kapsamlı `customCSS`'i ve saf CSS `@keyframes` animasyonlarını (`flow` akan toplar dahil) gömülü `<style>` etiketiyle üreten bağımsız `.svg` dışa aktarıcısı.

#### LiveMermaid Tarzı Görsel Editörler & UX İyileştirmeleri (commit `22afc07`, `5570d3d`)
- **Sequence Yapısal Oluşturucu (`src/components/sequence/`):** `Participants` (`autonumber`, `participant`/`actor`, sıralama, otomatik referans güncelleyen çift tık yeniden adlandırma) + `Timeline` (8 ok tipi, aktivasyon, tek/çift katılımcılı `Note`, iç içe `loop`/`alt`/`opt`/`par`/`critical`/`break` fragment'ları) ve sürüklenebilir ayırıcılı Split View (`SequenceWorkspace.tsx`).
- **Flowchart Serbest Düzenleme Tuvali (`src/components/flowchart/`):** `@xyflow/react` + `@dagrejs/dagre` tabanlı serbest sürüklenebilir 10 şekil + `Subgraph` tuvali, 8 kenar/köşe bağlantı portu (`ConnectionMode.Loose`), `Auto-arrange`, `Click to place`, `Curved`/`Straight`/`Step` kenar yönlendirme, düğüm renk seçicileri, ok uçları/stilleri, `MiniMap`, `Connected`/`Grow`/pano kısayolları ve doküman bazlı `localStorage` (`zd:layout:<docId>`) konum/port kalıcılığı.
- **Animasyon & Simülasyon Motoru İyileştirmeleri:** `flow` efektine yol boyunca akan yuvarlak top katmanı eklendi; `SimulationPanel`'de alta taşınan `+` butonu, `Tümünü Sil` ve yerel taslaklı `CaptionInput` eklendi; `PlaybackDock` `MutationObserver` yükü optimize edildi.

### Düzeltildi (Fixed)
- **Canvas Zoom Netliği & Simülasyon Kırılması:** `will-change-transform` kaynaklı zoom bulanıklığı, `MutationObserver` sonsuz döngüsü, `transform: scale()` kaynaklı düğüm ışınlanması ve Flowchart ok port/yön/stil (`Reverse direction`, `Source/Target tip`, `Open`) hataları giderildi.

---

## [0.4.0] - 2026-12-28 — Dalga 4 (Animasyon Motoru, Adım Adım Simülasyon & PlaybackDock)

Dalga 4 alt milestone'ları (`M3.1` → `M3.2` → `M3.3`) dondurulmuş çekirdek sözleşmelere bağlı kalınarak lineer sıra ve tam doğrulamayla (`typecheck`, `lint`, `vitest`, `build`) geliştirilip `main` dalına işlenmiştir.

### Eklendi (Added)

#### `M3.1` — Otomatik SVG DOM Animasyon Motoru (commit `f444552`)
- **`ZippyAnimatorEngine` (`src/engine/animator/animatorEngine.ts`, `index.ts`):**
  - `AnimatorEngine` sözleşmesini uygulayan, yalnızca deterministik `[data-zd-id]` hedeflerine bağlanan (`R-01`) ve `<script>` içermeyen saf CSS `@keyframes` üreten (`buildCssAnimations` — `R-03`, `R-04`) animasyon motoru kuruldu (`flow`, `pulse`, `glow`, `fade`, `highlight`, `dash`).
  - `Auto-Run` kapalıyken tek seferlik oynatma ve süre sonunda otomatik DOM temizliği yapan **`Run`** (`run()`) ile yeni SVG render'larında otomatik devreye girip kapatıldığında tüm sınıf/stilleri temizleyen **`Auto-Run`** (`setAutoRun()`) desteği sağlandı.
- **Birim Testleri (`tests/unit/engines.test.ts`):** Deterministik `data-zd-id` hedefleme, zamanlayıcı temizliği, yeniden render sürekliliği ve CSS enjeksiyon güvenliği testleri eklendi.

#### `M3.2` — Adım Adım Simülasyon Motoru (commit `ebbbd85`)
- **`ZippySimulatorEngine` (`src/engine/simulator/simulatorEngine.ts`, `index.ts`):**
  - Sıralı `simulationSteps` listesini `order` alanına göre yürüten (`play`, `pause`, `next`, `prev`, `goToStep`, `reset`) ve ilk/son adımda sınır taşmasını engelleyen motor yazıldı.
  - Aktif adımdaki `[data-zd-id]` öğesini odak vurgusuyla öne çıkarıp diğer öğeleri yumuşak biçimde solduran stil yönetimi ve boş/yalnızca boşluklu değerleri `null`'a indirgeyen opsiyonel **`activeCaption`** desteği eklendi.
- **Birim Testleri (`tests/unit/engines.test.ts`):** Adım sıralama, sınır koruması, `play/pause/resume/reset` döngüsü ve `caption` normalizasyon testleri eklendi.

#### `M3.3` — Simülasyon Paneli & Çift Modlu `PlaybackDock`
- **`SimulationPanel.tsx` (`src/components/sidebar/SimulationPanel.tsx`):** Sol sidebar `Simülasyon` sekmesi için HTML5 sürükle-bırak ve klavye/buton destekli sıralanabilir adım kartları (`data-zd-id` hedef seçici, efekt türü, süre, opsiyonel `caption`, `+ Adım Ekle` ve silme) oluşturuldu.
- **`PlaybackDock.tsx` (`src/components/controls/PlaybackDock.tsx`):**
  - Tuval altında yüzen `[ Animasyon | Simülasyon ]` modlu kontrol çubuğu ve `.zd-canvas-scope svg` canlı `MutationObserver` bağlantısı eklendi.
  - **Animasyon Modu:** `Run` / `Durdur` butonları, `Auto-Run` anahtarı ve aktif efekt sayacı.
  - **Simülasyon Modu:** `Geri`, `Oynat/Duraklat`, `İleri`, `Sıfırla` butonları, adım sayacı (`2 / 5`) ve yalnızca aktif adımda dolu `caption` bulunduğunda DOM'da yer kaplayan açıklama şeridi.
- **Bileşen Testleri (`tests/unit/components/PlaybackDock.test.tsx`) & Canlı Bağlantı (`src/App.tsx`):** Mod geçişi, `caption` görünür/gizli DOM davranışı ve oynatıcı kontrolleri için RTL testleri yazılıp `AppShell` içine bağlandı.

---

## [0.3.0] - 2026-12-28 — Dalga 3 (Hibrit Arayüz, CodeMirror Editörü, Tuval & Tema Sistemi)

Dalga 3 alt milestone'ları (`M2.1`, `M2.2`, `M2.3`, `M2.4`, `M2.5`) dondurulmuş sözleşmelere bağlı kalınarak 5 ayrı izole Git branch'inde paralel geliştirilmiş, sıfır çakışmayla `main` dalına birleştirilmiş ve `src/App.tsx` üzerinde canlı hibrit çalışma alanı olarak bağlanmıştır.

### Eklendi (Added)

#### `M2.1` — App Shell & TopBar (`feat/m2-1-app-shell-topbar`, commit `6b750bc`)
- **`TopBar.tsx` (`src/components/layout/TopBar.tsx`):** `48px` yüksekliğinde koyu stüdyo üst çubuğu; dosya seçici/kaydetme/silme menüsü, satır içi başlık düzenleme, `Structured` sekmesi ve pasif `Freeform (M6)` yer tutucusu, `Flowchart` / `Sequence` seçici, `Undo/Redo` (`Ctrl+Z` / `Ctrl+Y`) kısayolları ve `.json` / `.md` / `.svg` dışa aktarma menü iskeleti.
- **`AppShell.tsx` (`src/components/layout/AppShell.tsx`):** Üç bölgeli masaüstü çalışma alanı; fareyle ve klavyeyle boyutlandırılabilen `320px–420px` sol sidebar (`Kod`, `Simülasyon`, `Tema` sekmeleri) ve altta engelleyici olmayan `playbackDockSlot` / `errorBannerSlot` katmanlarına sahip tuval bölgesi.

#### `M2.2` — Canlı Kod Editörü (`feat/m2-2-code-editor`, commit `df4beb3`)
- **`CodeEditorPanel.tsx` & `src/components/sidebar/code/`:** `CodeMirror 6` tabanlı canlı Mermaid editörü (`lineNumbers`, sözdizimi vurgulama, koyu/açık tema geçişi), **250ms debounce** ile `source: 'code'` güncellemesi, `externalSyncAnnotation` ile çift yönlü döngü önleme (`R-02`) ve düzenleme sırasında kayıpsız korunan `%% @zd-meta` gizle/göster anahtarı.

#### `M2.3` — Etkileşimli Tuval & `ContextualToolbar` (`feat/m2-3-canvas-toolbar`, commit `008afd5`)
- **`mermaidRenderer.ts`:** Adaptör öncelikli doğrulama, `DOMParser` + `document.importNode` ile `<script>`'siz SVG yerleştirme ve deterministik `data-zd-id` / `data-zd-kind` etiketleme (`R-01`).
- **`usePanZoom.ts` & `CanvasWorkspace.tsx`:** Noktalı stüdyo ızgaralı Pan/Zoom tuval (`Fit to View`, `Reset Zoom`, zoom kontrolü), `--zd-*` tema değişkeni entegrasyonu, `syntaxError` durumunda tuvalin tamamen temizlenmesi (Kural 6) ve `[data-zd-id]` üzerinden seçim çerçevesi.
- **`ContextualToolbar.tsx`:** Seçili öğe üzerinde Miro/ArkDraw tarzı yüzen menü (`+ Bağlı Düğüm Ekle`, `Etiket Düzenle`, `Animasyon Seç`, `Simülasyona Ekle`, `Sil` — tümü `source: 'canvas'`).

#### `M2.4` — Hata & Kurtarma Şeridi (`feat/m2-4-error-banner`, commit `eb505b7`)
- **`SyntaxErrorBanner.tsx` & `tests/unit/components/SyntaxErrorBanner.test.tsx`:** Geçersiz sözdiziminde hata mesajını ve varsa satır/sütun rozetini gösteren kırmızı uyarı şeridi (`role="alert"`) ve doğrudan `undoToLastValid('system')` çağıran **`Geri Al (Ctrl+Z)`** butonu (6 RTL birim testi).

#### `M2.5` — Tema Motoru & `ThemeEditorPanel` (`feat/m2-5-theme-system`, commit `f1fb0c8`)
- **`src/engine/themes/`:** *Clean Modern*, *Dark Neon* ve *Minimal Sketch* preset'leri, `--zd-*` CSS değişken eşleştiricisi (`tokensToCssVariables`), yorum gizleme saldırılarına karşı güçlendirilmiş `.zd-canvas-scope` CSS sınırlayıcısı (`scopeCustomCss` — `R-04`) ve Zod doğrulamalı `.theme.json` ayrıştırıcısı (`parseThemeJson`).
- **`ThemeEditorPanel.tsx` & `tests/unit/components/ThemeEditorPanel.test.tsx`:** Preset kartları, UI-first renk/boyut/çizgi stili kontrolleri, `.theme.json` içe/dışa aktarma ve varsayılan olarak kapalı gelen **Advanced Custom CSS** bölümü (5 RTL & güvenlik testi).

#### Dalga 3 Canlı Entegrasyon (`src/App.tsx`)
- `LocalStorageAdapter`, `defaultAdapterRegistry`, `resolveThemeDefinition`, `AppShell`, `CodeEditorPanel`, `ThemeEditorPanel`, `CanvasWorkspace` ve `SyntaxErrorBanner` tek bir canlı hibrit çalışma alanında bağlandı.

### Düzeltildi (Fixed)
- **Mermaid v11 SVG Tema Özgüllüğü (`src/components/canvas/CanvasWorkspace.tsx`):** Canlı tarayıcı doğrulamasında yakalanan, Mermaid v11'in satır içi `#zd-mermaid-*` ID seçicilerinin `.zd-canvas-scope` tema kurallarını ezmesi sorunu çözüldü; düğüm dolguları, kenarlıklar, metinler, ok çizgileri, ok uçları ve Sequence bileşenleri artık `Dark Neon` dahil tüm preset'leri ve UI kontrollerini birebir yansıtmaktadır.

---

## [0.2.0] - 2026-12-28 — Dalga 2 (CI & Test, Local Storage, Store/History, Adaptörler)

Dalga 2 alt milestone'ları (`M0.3`, `M1.1`, `M1.2`, `M1.3`) dondurulmuş `M0.2` sözleşmelerine bağlı kalınarak 4 ayrı izole Git branch'inde paralel geliştirilmiş ve sıfır çakışmayla `main` dalına birleştirilmiştir.

### Eklendi (Added)

#### `M0.3` — CI & Test Altyapısı (`feat/m0-3-ci-test-setup`, commit `4ee90ed`)
- **Vitest Konfigürasyonu (`vitest.config.ts`):** `jsdom` test ortamı, `@` (`./src`) alias çözümü ve `tests/unit/**/*.{test,spec}.{ts,tsx}` birim testi kapsamı yapılandırıldı.
- **Playwright Konfigürasyonu (`playwright.config.ts`):** `Desktop Chrome` (`chromium`) projesi, `tests/e2e` dizini ve yerel üretim önizleme (`http://127.0.0.1:4173`) `webServer` entegrasyonu kuruldu.
- **GitHub Actions CI (`.github/workflows/ci.yml`):** `main` ve `feat/**` dallarında `npm ci`, `npm run typecheck`, `npm run lint`, `npm run test:unit` ve `npm run build` adımlarını otomatik doğrulayan iş akışı eklendi.

#### `M1.1` — Local Storage Katmanı & Güvenli Dosya Aktarımı (`feat/m1-1-local-storage`, commit `9e1f4c8`)
- **`LocalStorageAdapter` (`src/core/storage/local.ts`, `errors.ts`):**
  - `StorageAdapter` sözleşmesini uygulayan, tarayıcı içi Local-First (`IndexedDB` + otomatik `localStorage` geri dönüşlü) saklama servisi yazıldı.
  - Tüm okuma/yazma işlemlerinde `DiagramDocumentSchema` ve `ThemeDefinitionSchema` ile sıkı Zod doğrulaması (`R-04`) ve bozuk kayıt yalıtımı sağlandı.
  - Depolama alanı taşmalarını yakalayıp tanılayıcı üst veriyle sarmalayan `StorageQuotaExceededError` yönetimi eklendi.
- **Dosya Adı Güvenliği & İndirme/Yükleme (`src/core/storage/fileTransfer.ts`):**
  - Türkçe karakter dönüşümü (`ğ, ü, ş, ı, İ, ö, ç`), dizin geçişi (`..`, `/`, `\`) engeli ve Windows ayrılmış cihaz adları (`CON`, `PRN`, `AUX`, `NUL`, `COM1–9`, `LPT1–9`) korumalı `sanitizeFilename` yardımcısı eklendi.
  - `.json`, `.md`, `.svg` ve `.theme.json` dosyaları için tarayıcı indirme/okuma (`BrowserFileTransferService`) yardımcıları oluşturuldu.
- **Birim Testleri (`tests/unit/storage.test.ts`):** CRUD, Zod şema doğrulaması, kota aşımı ve dosya adı güvenliği için 16 birim testi eklendi.

#### `M1.2` — Zustand Store & Geçerli Render History Yığını (`feat/m1-2-zustand-history`, commit `e829eb0`)
- **`DiagramHistoryStack` (`src/core/history/historyStack.ts`):**
  - Yalnızca geçerli render/aksiyon anlık görüntülerini (`HistorySnapshot`) derin kopyalı ve salt okunur saklayan, ardışık kopya kayıtları bastıran (`R-02`) ve kapasite sınırlı (`maxSize = 50`) `Undo/Redo` yığını kuruldu.
- **`useDiagramStore` (`src/app/store/useDiagramStore.ts`):**
  - `DiagramStore` sözleşmesini ve uyumluluk alanlarını (`rawMermaid`, `activeTheme`, `lastUpdateSource`, `undoToLastValid`) sağlayan Zustand store oluşturuldu.
  - Tüm içerik mutasyonlarında `source: 'code' | 'canvas' | 'system'` takibi ve döngü önleme (`R-02`) zorunlu kılındı.
  - Geçersiz Mermaid sözdiziminde `parsedDiagram` temizlenip `history` yığını korunurken, `undoToLastValid()` ve `undo()` ile tek adımda son geçerli duruma kurtarma (Kural 6) sağlandı.
- **Birim Testleri (`tests/unit/history.test.ts`):** Sınır durumları, hatalı sözdizimi kurtarması ve çift yönlü senkronizasyon döngüsü önleme için 12 birim testi eklendi.

#### `M1.3` — Flowchart & Sequence Adaptörleri (`feat/m1-3-adapters`, commit `4be4d08`)
- **`%%` Metadata Codec (`src/core/adapters/metadata.ts`):**
  - Mermaid `%% @zd-meta` yorum satırlarına gömülü tema, animasyon ve simülasyon verilerini Zod doğrulamalı olarak kayıpsız okuyup yazan (`extractMetadata`, `injectMetadata`) ve kullanıcı yorumlarını bozmadan gizleyen (`stripMetadataComments`) katman yazıldı.
- **`FlowchartAdapter` & `SequenceAdapter` (`src/core/adapters/flowchart.ts`, `sequence.ts`, `registry.ts`):**
  - `Flowchart` (`flowchart` / `graph`) ve `Sequence` (`sequenceDiagram`) diyagramları için ayrıştırma (`parse`), satır numaralı sözdizimi hatası üretimi ve görsel tuval mutasyonları (`add-connected-node`, `update-label`, `delete-element`) uygulandı.
  - Mermaid her render'da rastgele DOM ID'leri üretse bile düğüm, ok, katılımcı ve mesajlara deterministik `data-zd-id` ve `data-zd-kind` atayan `annotateSvg` eşleştirme katmanı (`R-01`) kuruldu.
  - `defaultAdapterRegistry` (`DefaultDiagramAdapterRegistry`) ile `Flowchart` ve `Sequence` adaptörleri kayıt altına alındı.
- **Birim Testleri (`tests/unit/adapters.test.ts`):** Deterministik `data-zd-id` kararlılığı, `%%` metadata roundtrip/strip ve tuval mutasyonları için 16 birim testi eklendi.

---

## [0.1.0] - 2026-12-28 — Dalga 1 (Proje İskeleti, Sözleşmeler & Zod Şemaları)

Projenin sıralı temel dalgası (`M0.1` ve `M0.2`) tamamlanmış ve tüm paralel dalgaların (`M1–M5`) dayandığı çekirdek sözleşmeler dondurulmuştur.

### Eklendi (Added)

#### `M0.1` — Proje İskeleti, Bağımlılıklar & Dokümantasyon (commit `9cffcee`)
- **Yapılandırma & Araç Zinciri:** Git reposu (`main`), `.gitignore`, `package.json`, `tsconfig.json` / `tsconfig.app.json` / `tsconfig.node.json` (`strict: true`, `noUncheckedIndexedAccess: true`, `@/*` alias), `vite.config.ts` ve `eslint.config.js` (flat-config) oluşturuldu.
- **Tek Seferde MVP Bağımlılıkları:** React 19, TypeScript 5.7, Vite 6, Tailwind CSS v4 (`@tailwindcss/vite`), Mermaid, Zustand, Zod, `lucide-react`, CodeMirror 6, Vitest, React Testing Library, Playwright ve ESLint kuruldu.
- **Başlangıç Arayüzü & Açık Kaynak Dosyaları:** `index.html`, `src/main.tsx`, `src/App.tsx`, `--zd-*` kök tema değişkenlerini içeren `src/index.css`, MIT `LICENSE` ve `README.md` eklendi.

#### `M0.2` — Dondurulmuş Zod Şemaları & Çekirdek Sözleşmeler (commit `378d0a5`)
- **Zod Şemaları (`src/core/schema/`):**
  - `theme.schema.ts`: 3 hazır tema preset kimliği (`clean-modern`, `dark-neon`, `minimal-sketch`), `--zd-*` tasarım token şeması, CSS enjeksiyonlarına karşı korumalı `SafeCustomCssSchema` (`R-04`) ve `.theme.json` doğrulama şeması (`ThemeDefinitionSchema`).
  - `diagram.schema.ts`: `DiagramTypeSchema` (`flowchart`, `sequence`), `WorkspaceModeSchema` (`structured`, `freeform`), `AnimationEffectSchema` (`flow`, `pulse`, `glow`, `fade`, `highlight`, `dash`), `AnimationRuleSchema`, `AnimationConfigSchema`, opsiyonel `caption` destekli `SimulationStepSchema`, `ZippyMetadataSchema`, `DiagramDocumentSchema` ve `AIImportPayloadSchema`.
  - `index.ts`: Merkezi şema barrel export'u.
- **Çekirdek Sözleşmeler (`src/core/contracts/`):**
  - `common.ts`: `DATA_ZD_ID_ATTR` (`R-01`), `CANVAS_SCOPE_CLASS` (`R-04`), `UpdateSource` (`R-02`), `PlaybackMode`, `SidebarTab`, `SyntaxErrorInfo` ve `Result<T, E>`.
  - `adapter.ts`: `DiagramAdapter`, `DiagramAdapterRegistry`, `ParsedDiagram`, `DiagramElement` ve `CanvasMutation`.
  - `storage.ts`: Local-First `StorageAdapter` ve `FileTransferService`.
  - `history.ts`: Geçerli render snapshot'larını tutan `HistoryStack`.
  - `engine.ts`: `AnimatorEngine` (`generateCss` ile Obsidian saf CSS `@keyframes` uyumlu), `SimulatorEngine` ve `ThemeEngine`.
  - `export.ts`: `.json`, `.md` ve `<script>` içermeyen `.svg` dışa aktarma sözleşmeleri (`R-03`).
  - `store.ts`: Tüm mutasyonlarda `UpdateSource` taşıyan `DiagramStoreState` ve `DiagramStoreActions`.
  - `index.ts`: Merkezi sözleşme barrel export'u.
