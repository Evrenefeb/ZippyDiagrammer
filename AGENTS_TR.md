# AGENTS.md — Zippy Diagrammer

> **Dil / Language:** [English (`AGENTS.md`)](./AGENTS.md) | **Türkçe (`AGENTS_TR.md`)**

Bu doküman, **Zippy Diagrammer** reposunda çalışan tüm yapay zeka kodlama ajanları (AI coding agents) için bağlayıcı çalışma kurallarını, güncel mimari sınırları, yeni diyagram ekleme ve AI skill güncelleme kontrol listesini, soru-cevap iletişim düzenini ve doğrulama komutlarını tanımlar.

---

## 1. Proje Özeti & Güncel Teknoloji Yığını
- **Ürün:** Local-First, 3 sütunlu hibrit (canlı kod + etkileşimli görsel tuval), çoklu diyagram projeli, çift modlu (**Otomatik Animasyon** ve adım adım **Simülasyon**), TR/EN çok dilli ve AI/Obsidian uyumlu diyagram stüdyosu.
- **Desteklenen Diyagram Türleri (6 Tür):**
  1. `flowchart` — React Flow serbest düzenleme tuvali, Dagre otomatik yerleşim, `Subgraph`, 8 port ve `localStorage` konum kalıcılığı.
  2. `sequence` — LiveMermaid tarzı yapısal oluşturucu (`Participants`, `Timeline`, 8 ok stili, fragment'lar).
  3. `class` — UML Class / Abstract Class / Interface tuvali, 6 ilişki oku ve 8 port kalıcılığı.
  4. `er` — Entity & Draw.io tarzı 2 sütunlu Table düğümleri, Crow's Foot kardinaliteleri ve 8 port kalıcılığı.
  5. `state` — `stateDiagram-v2` görsel FSM editörü, `Compound State`, `event [guard] / action` geçişleri ve etkileşimli **FSM Test Runner**.
  6. `folder` — Sürükle-bırak görsel klasör ağacı editörü, yerel klasör tarama ve çift yönlü ASCII (`├──`, `└──`, `│`) önizleme.
- **Lisans:** MIT
- **Stack:** React 19, TypeScript (strict), Vite 6, Tailwind CSS 4, `@xyflow/react`, `@dagrejs/dagre`, `mermaid` v11, `lucide-react`, Zustand, Zod, CodeMirror 6, Vitest, React Testing Library, Playwright.
- **Depolama:** Veritabanı ve bulut yoktur. Tüm projeler, diyagramlar, konum/port tercihleri ve dil ayarları tarayıcıda (`IndexedDB` / `localStorage`) saklanır.
- **Görünüm Modu:** Sadeleştirilmiş **Light (`clean-modern`) / Dark (`dark-neon`)** görünüm geçişi kullanılır (`ThemeEditorPanel`, `.theme.json` ve `M6 Freeform` kapsam dışıdır).

---

## 2. Altın Kurallar (Tüm Ajanlar İçin Zorunlu)
1. **Şema ve Sözleşme Disiplini:** `src/core/contracts/` ve `src/core/schema/` altındaki arayüzler/Zod şemaları tüm uygulamanın tek doğruluk kaynağıdır. Şema değişikliği gerektiğinde tüm adaptörler, dışa/içe aktarıcılar, testler ve AI skill dosyaları aynı değişiklik kapsamında senkronize edilir.
2. **Çift Yönlü Senkronizasyon Güvenliği (`R-02`):** State güncellemelerinde mutlaka `source: 'code' | 'canvas' | 'system'` etiketi geçilmelidir. Yalnızca geçerli render/aksiyonlar `history` yığınına snapshot olarak yazılır.
3. **Deterministik Kimlik (`R-01`):** Animasyon kuralları ve simülasyon adımları asla Mermaid'in rastgele SVG ID'lerine bağlanmaz; her zaman ilgili `DiagramAdapter` tarafından üretilen deterministik `data-zd-id` formatı (`<type>:<kind>:<id>`) hedeflenir.
4. **Güvenlik ve Obsidian Uyumluluğu (`R-03`, `R-04`):**
   - Tüm dışa/içe aktarılan `.json` diyagram ve proje verileri Zod ile doğrulanır (`AIImportPayloadSchema`, `DiagramDocumentSchema`, `ProjectDocumentSchema`).
   - `svgExporter.ts` çıktılarında **asla `<script>`, `<iframe>`, `javascript:` URI veya inline event (`onclick` vb.)** bulunmaz; animasyonlar ve simülasyonlar saf CSS `@keyframes` ile üretilir.
   - `customCSS` alanı yalnızca `.zd-canvas-scope` konteynerine (scoped) uygulanır.
5. **Hatalı Syntax & Kurtarma Davranışı:** Geçersiz sözdiziminde `reportSyntaxError` çağrılır, tuval temizlenir, kırmızı `SyntaxErrorBanner` ve yanında `Geri Al (Ctrl+Z)` butonu gösterilir; son geçerli durum `history` yığınından tek adımda kurtarılır.
6. **Çok Dilli Destek (i18n) Zorunluluğu:** Yeni kullanıcı arayüzü metinleri bileşenlere sabit (hardcoded) yazılmaz; `src/i18n/types.ts`, `src/i18n/locales/en.ts` ve `src/i18n/locales/tr.ts` dosyalarına eklenerek `useI18n()` üzerinden tüketilir.
7. **AI Skill & Dokümantasyon Senkronizasyonu:** Yeni diyagram türü eklendiğinde veya import/export şemaları, `data-zd-id` biçimleri ya da efekt listesi değiştiğinde `.agents/skills/zippy-diagrammer/` ve `docs/ai-import-skill.md` dosyalarının güncellenmesi zorunludur (bkz. **Bölüm 4 & 5**).
8. **Soru-Cevap Bazlı İlerleme (Önce Netleştir, Sonra Kodla):** Varsayım yapmak yerine belirsiz, eksik veya kapsam dışı görünen konularda durup kullanıcıya kısa ve net sorular sorulur (bkz. **Bölüm 6**).

---

## 3. Güncel Modül & Klasör Mimarisi

```text
ZippyDiagrammer/
├── .agents/skills/zippy-diagrammer/   # Workspace AI Skill (SKILL.md, references/, scripts/validate.mjs)
├── docs/
│   ├── ai-import-skill.md             # Harici LLM'ler / GitHub için tek dosyalık standalone AI Skill rehberi
│   ├── risk-register.md               # Güvenlik ve performans risk kaydı (R-01 – R-05)
│   └── top-bar-menu-tree.md           # Masaüstü tarzı TopBar menü yapısı
├── src/
│   ├── app/store/                     # useDiagramStore.ts, useProjectStore.ts
│   ├── core/
│   │   ├── adapters/                  # flowchart, sequence, classDiagram, erDiagram, stateDiagram, folderDiagram, metadata, registry
│   │   ├── contracts/                 # Ortak arayüzler ve tipler
│   │   ├── export/                    # jsonExporter, mdExporter, svgExporter, projectExporter, naiveLanguageExporter, narrativeBuilder
│   │   ├── history/                   # Geçerli snapshot Undo/Redo yığını
│   │   ├── schema/                    # diagram.schema.ts, project.schema.ts, theme.schema.ts
│   │   ├── storage/                   # local.ts, projectStorage.ts, fileTransfer.ts
│   │   └── templates/                 # presets.ts (6 diyagram türü + çoklu diyagram proje şablonu)
│   ├── engine/
│   │   ├── animator/                  # Otomatik SVG DOM animasyon motoru (Auto-Run / Run)
│   │   ├── simulator/                 # Adım adım simülasyon yürütücüsü + opsiyonel caption
│   │   └── themes/                    # clean-modern / dark-neon token eşleyici
│   ├── i18n/                          # LOCALE_REGISTRY, types.ts, locales/en.ts, locales/tr.ts
│   └── components/
│       ├── layout/                    # AppShell, TopBar, HelpModals, menuCommands, menuLabels
│       ├── sidebar/                   # ProjectPanel, SimulationPanel, CodeEditorPanel, MermaidPreviewPanel
│       ├── canvas/                    # CanvasWorkspace, ContextualToolbar, mermaidRenderer, usePanZoom
│       ├── controls/                  # PlaybackDock, SyntaxErrorBanner
│       ├── modals/                    # ImportAIModal
│       ├── flowchart/                 # Flowchart React Flow tuvali, dagreLayout, layoutStorage
│       ├── sequence/                  # SequenceBuilder, SequenceWorkspace
│       ├── classDiagram/              # ClassWorkspace, classModel
│       ├── erDiagram/                 # ErWorkspace, erModel
│       ├── stateDiagram/              # StateWorkspace, stateModel, FSM Test Runner
│       └── folderDiagram/             # FolderWorkspace, folderModel
└── tests/
    ├── unit/                          # Vitest & React Testing Library testleri
    ├── e2e/                           # Playwright E2E & performans testleri
    └── fixtures/                      # Örnek valid/invalid .json ve .mmd dosyaları
```

---

## 4. Yeni Diyagram Türü Ekleme & AI Skill Güncelleme Kontrol Listesi

Sisteme yeni bir diyagram türü (örn. `gantt`, `mindmap`, `architecture`) eklendiğinde **aşağıdaki adımların tamamı** sırayla tamamlanmalıdır:

### A. Çekirdek Şema & Adaptör Katmanı
1. **Şema:** `src/core/schema/diagram.schema.ts` içindeki `DiagramTypeSchema` enum'una yeni türü ekle.
2. **Model & Adaptör:**
   - `src/components/<yeniTur>/<yeniTur>Model.ts` içinde çift yönlü parser/serializer ve deterministik `data-zd-id` üreticilerini (`<tur>:node:<id>`, `<tur>:edge:<from>-><to>:<occ>`) tanımla.
   - `src/core/adapters/<yeniTur>.ts` içinde `DiagramAdapter` arayüzünü (`detect`, `parse`, `annotateSvg`, `applyMutation`, `extractMetadata`, `injectMetadata`, `stripMetadataComments`) uygula.
   - `src/core/adapters/registry.ts` ve `src/core/adapters/index.ts` içine adaptörü kaydet.

### B. Görsel Çalışma Alanı, Menü, Şablonlar & Dışa Aktarım
3. **Çalışma Alanı & UI Entegrasyonu:**
   - `src/components/<yeniTur>/` çalışma alanını oluştur ve `src/App.tsx` tuval seçicisine bağla.
   - `src/components/layout/TopBar.tsx`, `src/components/sidebar/ProjectPanel.tsx` ve `src/app/store/useProjectStore.ts` içinde yeni diyagram türü ekleme/seçme/ikon/kısayol bağlantılarını yap.
4. **Şablonlar & Exporter'lar:**
   - `src/core/templates/presets.ts` içine en az bir **Normal** ve **(Simulated)** başlangıç şablonu ekle.
   - `src/core/export/naiveLanguageExporter.ts` içindeki `NAIVE_NARRATOR_REGISTRY` kaydına yeni türün İngilizce anlatıcısını ekle.
   - `src/core/export/jsonExporter.ts` içindeki `buildLlmPromptTemplate` listesine yeni `diagramType` ve `targetId` biçimini ekle.
5. **Yerelleştirme (i18n):** `src/i18n/types.ts`, `src/i18n/locales/en.ts` ve `src/i18n/locales/tr.ts` dosyalarına yeni türün tüm etiketlerini ekle.

### C. AI Skill & Dokümantasyon Güncellemesi (Zorunlu)
Yeni diyagram türünü yapay zekaların hatasız üretebilmesi için **hem workspace skill'i hem de `docs/` altındaki standalone rehber** güncellenmelidir:

6. **Workspace Skill (`.agents/skills/zippy-diagrammer/`):**
   - `SKILL.md`: Frontmatter `description` alanına ve Bölüm 2'deki deterministik `targetId` tablosuna yeni diyagram türünü ekle.
   - `references/schema-and-ids.md`: `diagramType` enum'una, deterministik `targetId` kurallarına ve parser sözdizimi notlarına (başlık, özel karakterler, kenar/düğüm ID biçimi) yeni türü ekle.
   - `references/examples.md`: Yeni tür için eksiksiz, geçerli, simülasyon adımlı tek diyagram `.json` örneği ekle.
   - `scripts/validate.mjs`: `DIAGRAM_TYPES` kümesine yeni türü ekle; `validateTargetIdFormat(...)` ve `validateMermaidHeader(...)` fonksiyonlarına yeni türün kesin doğrulama kurallarını ekle.
7. **Standalone GitHub Skill Rehberi (`docs/ai-import-skill.md`):**
   - `docs/ai-import-skill.md` içindeki `diagramType` listesini, deterministik `targetId` & sözdizimi kurallarını ve gerekirse örnekleri `.agents/skills/zippy-diagrammer/` ile birebir uyumlu olacak şekilde güncelle.
8. **Doğrulama:** Yeni eklenen tüm JSON örneklerini `validate.mjs` ve birim testleri (`tests/unit/`) ile doğrula.

---

## 5. AI Skill Bakım & Senkronizasyon Kuralları
Yeni diyagram eklenmese bile aşağıdaki değişikliklerden herhangi biri yapıldığında `.agents/skills/zippy-diagrammer/` ve `docs/ai-import-skill.md` dosyaları eş zamanlı güncellenir:
- `AIImportPayloadSchema`, `DiagramDocumentSchema`, `ProjectDocumentSchema` veya `ZippyMetadataSchema` üzerinde alan ekleme/çıkarma/kısıt değişikliği.
- `AnimationEffectSchema` içine yeni efekt eklenmesi.
- Herhangi bir adaptörün `data-zd-id` formatının veya sözdizimi parser kurallarının değişmesi.
- `ImportAIModal` veya `parseImportedProjectJson` içe aktarma davranışının değişmesi.

> **Altın Kural:** `.agents/skills/zippy-diagrammer/` (modüler ajan skill'i) ile `docs/ai-import-skill.md` (GitHub/harici LLM standalone rehberi) arasında şema veya `targetId` çelişkisi bırakılmamalıdır.

---

## 6. Soru-Cevap İletişim Protokolü
Ajanlar kod yazmaya başlamadan önce aşağıdaki durumlarda durup kullanıcıya **kısa, net ve önerilen seçenekli** sorular sormalıdır:
- Gereksinimlerde belirsizlik, çelişki veya birden fazla mimari seçenek varsa.
- Şema/sözleşme değişikliği, yeni bağımlılık eklenmesi veya kapsam dışı bir özellik talebi söz konusuysa.
- Kod tabanından okunarak doğrudan cevaplanabilecek sorular kullanıcıya sorulmaz; önce ilgili dosyalar incelenir, yalnızca gerçek tasarım/ürün kararları sorulur.
- Kullanıcı açıkça onay vermeden yıkıcı işlemler veya istenmeyen commit/push işlemleri yapılmaz.

---

## 7. Git Branch, Commit & Doğrulama Komutları
- **Branch formatı:** `feat/<kisa-konu>`, `fix/<kisa-konu>`, `docs/<kisa-konu>`
- **Commit mesajı formatı:** Conventional Commits (`feat(scope): ...`, `fix(scope): ...`, `docs(scope): ...`, `test(scope): ...`).
- `package.json` veya kilit dosyasına yeni bağımlılık eklenmesi gerekiyorsa önceden kullanıcıya bildirilir.
- Bir görevi tamamlamadan önce ilgili doğrulama komutlarının yeşil olduğu teyit edilir:

```bash
npm run typecheck   # TypeScript strict hata kontrolü (tsconfig.app.json & tsconfig.node.json)
npm run lint        # ESLint kuralları
npm run test:unit   # Vitest & React Testing Library birim/bileşen testleri
npm run build       # Üretim derlemesi doğrulaması (gerektiğinde)
npm run test:e2e    # Playwright E2E testleri (UI / kritik akış değişikliklerinde)

# AI Skill JSON doğrulama (skill veya örnek güncellendiğinde):
node .agents/skills/zippy-diagrammer/scripts/validate.mjs <dosya.json>
```
