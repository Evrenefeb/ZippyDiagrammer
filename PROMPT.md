# Zippy Diagrammer — Master Build & Architecture Prompt

Sen kıdemli bir Frontend ve Sistem Mimarı olarak **Zippy Diagrammer** adlı açık kaynak (MIT lisanslı) projeyi tasarlayıp geliştireceksin. Aşağıdaki tüm ürün, UX, teknik mimari, milestone, risk ve test gereksinimlerine eksiksiz uyarak çalış.

---

## 1. Proje Vizyonu & Temel Özellikler
- **Proje Adı:** Zippy Diagrammer
- **Lisans:** MIT
- **Referanslar:**
  - `mermaid-animator` (MIT) — otomatik SVG DOM animasyon yaklaşımı temel alınacak.
  - `Live Mermaid` — kod yazmadan UI üzerinden kolay diyagram/animasyon üretimi ve canlı kod sidebar'ı.
  - `Miro` / `ArkDraw` — tuval üzeri tıklanabilir, bağlamsal hızlı düzenleme deneyimi.
- **Amaç:** Hem yapılandırılmış (structured / Mermaid kodu bazlı) hem de görsel (UI/tuval üzerinden no-code) diyagram oluşturulabilen; çift modlu (**Otomatik Animasyon** ve **Adım Adım Simülasyon**) canlandırma motoruna, özelleştirilebilir tema sistemine ve AI uyumlu (`.json` / `.md`) çıktı formatlarına sahip tarayıcı tabanlı, Local-First bir diyagram uygulaması.

---

## 2. Kesinleşmiş Ürün & UX Kararları

### A. Diyagram Kapsamı & Modülerlik
- **MVP:** `Flowchart` ve `Sequence` diyagramları.
- **Eklenti Mimarisi:** Her diyagram türü ortak bir `DiagramAdapter` arayüzü üzerinden tanımlanmalı; ileride `Class`, `State`, `ER` gibi türler çekirdeği bozmadan eklenebilmeli.
- **Freeform Modu (İleri Faz):** İleride ayrı dosya formatıyla çalışan **Excalidraw** tabanlı bir Freeform sekmesi eklenecek. Şu an MVP kapsamı dışındadır; ancak mimari bu ayrık yapıya uygun tutulmalıdır.

### B. Hibrit Arayüz (Code + Canvas)
Üç bölgeli masaüstü odaklı çalışma alanı:
1. **TopBar (`48px`):** Dosya seçici/yönetimi, diyagram tipi seçici (`Flowchart` / `Sequence`), `Undo/Redo` (`Ctrl+Z` / `Ctrl+Y`), `Export` menüsü ve ilerideki `Freeform` sekmesi için yer tutucu.
2. **Sol Sidebar (Resizable `320px–420px`, 3 Sekme):**
   - **Kod (`CodeEditorPanel.tsx`):** `CodeMirror 6` tabanlı canlı Mermaid editörü (~250ms debounce ile tuvale yansır). `%%` metadata yorumlarını gizleme/gösterme anahtarı bulunur.
   - **Simülasyon (`SimulationPanel.tsx`):** Sürükle-bırak ile sıralanabilen adım kartları (`data-zd-id` hedefi, efekt türü ve opsiyonel `caption`).
   - **Tema (`ThemeEditorPanel.tsx`):** UI-first tema editörü (renk seçiciler, `borderRadius` ve `borderWidth` slider'ları, çizgi stili seçici).
3. **Ana Tuval (`CanvasWorkspace.tsx`):**
   - Pan/Zoom katmanı ve `Fit to View / Reset Zoom` kontrolleri.
   - Seçili düğüm/ok üzerinde açılan **ContextualToolbar** (Miro/ArkDraw tarzı): `+ Bağlı Düğüm Ekle`, `Etiket Düzenle`, `Animasyon Seç`, `Simülasyona Ekle`, `Sil`.

### C. Çift Modlu Canlandırma (`PlaybackDock.tsx`)
Timeline şimdilik **yapılmayacaktır** (ileri faz için akılda tutulabilir). Bunun yerine tuvalin altında yüzen `[ Animasyon | Simülasyon ]` modlu kontrol çubuğu yer alır:
- **Animasyon Modu:** `mermaid-animator` mantığıyla tüm tanımlı efektlerin (`flow`, `pulse`, `glow` vb.) otomatik/sürekli çalışmasını sağlayan **`Run`** butonu ve **`Auto-Run`** toggle'ı.
- **Simülasyon Modu:** Sıralı adım listesi mantığıyla çalışır (`Geri`, `Oynat/Duraklat`, `İleri` butonları ve adım sayacı). Her adımda **opsiyonel `caption` (açıklama)** desteklenir; metin varsa oynatıcı üzerinde gösterilir, boşsa yer kaplamaz.

### D. Tema / Preset Sistemi (VS Code Tarzı)
- **3 Hazır Preset:** *Clean Modern*, *Dark Neon*, *Minimal Sketch*.
- **UI-First Düzenleme:** Renk, `borderRadius`, `borderWidth`, çizgi stili vb. ayarlar öncelikle UI kontrolleri üzerinden yapılır ve arka planda otomatik olarak CSS değişkenlerine (`--zd-*`) bağlanır.
- **Global Kütüphane & Paylaşım:** Kullanıcı kendi temalarını oluşturup **`.theme.json`** olarak içe/dışa aktarabilir.
- **Advanced Custom CSS:** Yalnızca ileri düzey özelleştirmeler için açılabilir bir CSS alanı sunulur (yalnızca tuval konteynerine scoped uygulanır).

### E. Hatalı Syntax & Geri Al (Ctrl+Z) Davranışı
- Kullanıcı geçersiz Mermaid sözdizimi yazdığında eski diyagramı ekranda tutmak yerine **tuvali doğrudan temizle**.
- Tuvalin altında kırmızı bir **`SyntaxErrorBanner`** göster (hata mesajı + mümkünse satır numarası) ve yanına doğrudan son geçerli duruma dönen **`Geri Al (Ctrl+Z)`** butonu koy.
- `history` yığınına yalnızca geçerli render/aksiyonlar snapshot olarak yazılır.

### F. Veri Saklama (Local-First) & Çıktılar (Export)
- **Depolama:** Kesinlikle veritabanı veya bulut kullanılmayacaktır. Tarayıcıda **`IndexedDB` / `localStorage`** üzerinden çalışan, ileride değiştirilebilir modüler bir **`StorageAdapter`** arayüzü kurulacaktır.
- **Öncelikli Çıktılar:**
  - **`.json` (AI-Ready Şema):** Başka yapay zekalara prompt olarak verilebilecek sade, Zod ile doğrulanabilir şema (`diagramType`, `mermaidSource`, `theme`, `animation`, `simulationSteps`).
  - **`.md` (Markdown):** `%%` metadata yorumlu Mermaid çıktısı.
  - **Obsidian / Markdown `.svg`:** `<script>` içermeyen, saf CSS `@keyframes` animasyonlu bağımsız `.svg` çıktısı (ileri faz/M4).
- **Could-Have:** Dışarıdan bir LLM'in ürettiği `.json` veya `.md` metnini yapıştırıp tek tıkla animasyonlu/simülasyonlu diyagram oluşturma modalı.
- **Kapsam Dışı (Şu An İstenmeyen):** `GIF`, `WebM`, `MP4` video çıktıları ve canlı URL paylaşımı.

---

## 3. Teknoloji Yığını & Klasör Yapısı
- **Stack:** React, TypeScript (strict), Vite, Tailwind CSS, `lucide-react`, Zustand, Zod, CodeMirror 6, Vitest, React Testing Library, Playwright.
- **Klasör Mimarisi:**

```text
zippy-diagrammer/
├── src/
│   ├── core/
│   │   ├── contracts/          # DiagramAdapter, StorageAdapter, Theme/Sim arayüzleri
│   │   ├── schema/             # Zod şemaları (diagram.schema.ts, theme.schema.ts)
│   │   ├── adapters/           # flowchart.ts, sequence.ts (data-zd-id + %% metadata)
│   │   ├── storage/            # local.ts (IndexedDB / localStorage)
│   │   ├── history/            # Undo/Redo yığını (hatalı syntax kurtarma dahil)
│   │   └── export/             # jsonExporter.ts, mdExporter.ts, svgExporter.ts
│   ├── engine/
│   │   ├── animator/           # Otomatik SVG DOM animasyon motoru (Auto-Run)
│   │   ├── simulator/          # Adım adım yürütücü + opsiyonel caption
│   │   └── themes/             # Token -> CSS variable (--zd-*) motoru + preset'ler
│   ├── components/
│   │   ├── layout/             # AppShell.tsx, TopBar.tsx
│   │   ├── sidebar/            # CodeEditorPanel.tsx, SimulationPanel.tsx, ThemeEditorPanel.tsx
│   │   ├── canvas/             # CanvasWorkspace.tsx, ContextualToolbar.tsx
│   │   ├── controls/           # PlaybackDock.tsx, SyntaxErrorBanner.tsx
│   │   └── modals/             # ImportAIModal.tsx
│   └── app/store/              # useDiagramStore.ts (Zustand)
└── tests/
    ├── unit/                   # Vitest & RTL testleri
    ├── e2e/                    # Playwright E2E testleri
    └── fixtures/               # Örnek .json ve .mmd dosyaları
```

---

## 4. Kalite & Test Gereksinimleri
- **QR-01 (Birim & Şema):** Adaptörler, depolama, `history` yığını ve Zod şemaları **Vitest** ile test edilecek (hedef ≥ %80 çekirdek kapsam).
- **QR-02 (Bileşen Testleri):** `SyntaxErrorBanner`, `PlaybackDock` ve `ThemeEditorPanel` **React Testing Library** ile doğrulanacak.
- **QR-03 (E2E Testleri):** Kritik kullanıcı akışları **Playwright** ile doğrulanacak.
- **QR-04 (Paralel Geliştirme İzolasyonu):** Alt milestone'lar çakışmadan paralel geliştirilebilmesi için sözleşmelere (`src/core/contracts/`) bağlı ve klasör bazlı izole olacak.

---

## 5. Detaylı Milestone ve Alt Milestone Yol Haritası

- **M0 — Proje İskeleti, Sözleşmeler & Dokümantasyon**
  - `M0.1 [Bloklayıcı]`: React + TS + Vite + Tailwind + bağımlılık kurulumu, `LICENSE` (MIT), `README.md`.
  - `M0.2 [Bloklayıcı]`: `src/core/contracts/*` arayüzleri ve Zod şemaları (`diagram.schema.ts`, `theme.schema.ts`).
  - `M0.3 [Paralel]`: GitHub Actions CI (`typecheck`, `lint`, `vitest`), `vitest.config.ts`, `playwright.config.ts`.
- **M1 — Depolama, History & Diyagram Adaptörleri (Dalga 2 — Paralel)**
  - `M1.1`: `StorageAdapter` + `LocalStorageAdapter` (`IndexedDB`/`localStorage` CRUD & dosya indirme/yükleme).
  - `M1.2`: Zustand store + `history` (yalnızca geçerli render'ları kaydeden `Ctrl+Z` / `Ctrl+Y` yığını).
  - `M1.3`: `Flowchart` ve `Sequence` adaptörleri, deterministik **`data-zd-id`** SVG eşleştiricisi ve `%%` metadata okuyucu/yazıcı.
- **M2 — Hibrit Arayüz & Tema Sistemi (Dalga 3 — Paralel)**
  - `M2.1`: `AppShell` ve `TopBar`.
  - `M2.2`: `CodeEditorPanel` (`CodeMirror 6`, ~250ms debounce, `%%` gizle/göster).
  - `M2.3`: `CanvasWorkspace` (Pan/Zoom) ve `ContextualToolbar` (Miro/ArkDraw tarzı hızlı menü).
  - `M2.4`: `SyntaxErrorBanner` (tuval temizleme + kırmızı uyarı + `Geri Al`).
  - `M2.5`: `ThemeEditorPanel` (3 preset, UI-first token kontrolleri, `.theme.json` import/export, Advanced Custom CSS).
- **M3 — Animasyon & Simülasyon Motoru (Dalga 4)**
  - `M3.1 [Paralel]`: `animatorEngine.ts` (`mermaid-animator` mantığı, `Run` + `Auto-Run`).
  - `M3.2 [Paralel]`: `simulatorEngine.ts` (adım adım yürütme + opsiyonel `caption`).
  - `M3.3 [M3.1 & M3.2 sonrası]`: `SimulationPanel.tsx` ve `PlaybackDock.tsx`.
- **M4 — AI-Ready Export, Obsidian & İçe Aktarma (Dalga 5 — Paralel)**
  - `M4.1`: `jsonExporter.ts` & `mdExporter.ts` + LLM *"Prompt Şablonu Kopyala"*.
  - `M4.2`: `ImportAIModal.tsx` (Could-Have: LLM `.json`/`.md` çıktısını doğrulayıp içe aktarma).
  - `M4.3`: `svgExporter.ts` (Obsidian uyumlu, `<script>` içermeyen CSS `@keyframes` `.svg` çıktısı).
- **M5 — Kalite Güvencesi, Test Otomasyonu & Risk Doğrulama**
  - `M5.1 [Dalga 5]`: Vitest & RTL test paketi (`schema`, `adapters`, `storage`, `history`, `engines`, bileşen testleri).
  - `M5.2 [Dalga 6]`: Playwright E2E testleri (E2E-01 Flowchart senkronizasyon, E2E-02 Hatalı syntax + `Ctrl+Z`, E2E-03 Simülasyon & caption, E2E-04 `Auto-Run`, E2E-05 `.theme.json` import/export, E2E-06 Export doğrulama, E2E-07 50+ düğüm performansı).
  - `M5.3 [Dalga 6]`: `docs/risk-register.md` ve performans/güvenlik denetimi.
- **M6 — İleri Faz (Genişleme)**
  - `M6.1`: Ayrık **Excalidraw** tabanlı Freeform sekmesi.
  - `M6.2`: Yeni `DiagramAdapter` eklentileri (`Class`, `State`, `ER`).
  - `M6.3`: Structured → Freeform aktarımı, Timeline ve URL paylaşımı.

---

## 6. Risk Matrisi & Önlemler
- **R-01 (Mermaid SVG ID Kararsızlığı — Yüksek/Kritik):** `DiagramAdapter` içinde her düğüm ve oka deterministik `data-zd-id` atanacak ve snapshot testiyle korunacak.
- **R-02 (Çift Yönlü Senkronizasyon Döngüsü — Orta/Yüksek):** Güncellemeler `source: 'code' | 'canvas' | 'system'` etiketi ve ~250ms debounce ile yönetilecek; yalnızca geçerli render'lar `history` yığınına girecek.
- **R-03 (Obsidian `<script>` Kısıtı — Yüksek/Orta):** Export edilen `.svg` dosyaları saf CSS `@keyframes` kullanacak, `<script>` barındırmayacak.
- **R-04 (Custom CSS & JSON Güvenliği — Düşük/Yüksek):** Tüm içe aktarımlar Zod ile doğrulanacak; `customCSS` yalnızca tuval konteynerine (scoped) uygulanacak.
- **R-05 (Paralel Ajan Çakışmaları — Orta/Orta):** `src/core/contracts/` kilitlenecek, her alt milestone kendi klasöründe geliştirilecek.
