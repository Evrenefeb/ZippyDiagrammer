# Changelog

Bu projedeki tüm önemli değişiklikler bu dosyada versiyon bazlı olarak belgelenir.
Format [Keep a Changelog](https://keepachangelog.com/tr/1.1.0/) prensiplerini temel alır.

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
