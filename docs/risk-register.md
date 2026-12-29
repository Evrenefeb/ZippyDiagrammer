# Zippy Diagrammer — Risk Register & Security/Performance Audit (`M5.3`)

Bu doküman, **Zippy Diagrammer** uygulamasının mimari risklerini (`R-01` – `R-05`), uygulanan teknik önlemleri, ilgili kaynak dosyalarını ve otomatik test doğrulamalarını kayıt altına alır.

---

## 1. Risk Matrisi (`R-01` – `R-05`)

| Risk ID | Risk Tanımı | Etki / Olasılık | Uygulanan Teknik Önlem | Doğrulama Testleri | Durum |
|---|---|---|---|---|---|
| **R-01** | **Mermaid SVG ID Kararsızlığı:** Mermaid her render işleminde rastgele/artımlı SVG DOM ID'leri ürettiği için animasyon ve simülasyon bağlamlarının kopması. | Yüksek / Yüksek | `DiagramAdapter` katmanı (`src/core/adapters/flowchart.ts`, `src/core/adapters/sequence.ts`) her düğüm, bağlantı, katılımcı ve mesaja deterministik `data-zd-id` (örn. `flowchart:node:A`, `flowchart:edge:A->B:0`, `sequence:msg:0:Client->API`) atar. Tüm motorlar (`animatorEngine`, `simulatorEngine`) ve dışa aktarıcılar yalnızca `data-zd-id` hedefler. | `tests/unit/adapters.test.ts`, `tests/unit/engines.test.ts`, `tests/unit/exporters.test.ts` | **Kapalı (Mitigated)** |
| **R-02** | **Çift Yönlü Senkronizasyon Döngüsü & Bozuk Geçmiş:** Kod editörü ↔ Tuval güncellemelerinin sonsuz döngüye girmesi veya geçersiz Mermaid kodunun `history` yığınını bozması. | Yüksek / Orta | `useDiagramStore` tüm mutasyonlarda zorunlu `source: 'code' \| 'canvas' \| 'system'` etiketi taşır. `CodeEditorPanel` harici güncellemeleri `externalSyncAnnotation` ile işaretler ve ~250ms debounce uygular. Yalnızca geçerli render'lar `history` yığınına snapshot olarak yazılır; hata durumunda `SyntaxErrorBanner` üzerinden `undoToLastValid()` ile son geçerli durum kurtarılır. | `tests/unit/history.test.ts`, `tests/unit/components/SyntaxErrorBanner.test.tsx`, `tests/e2e/app.spec.ts` (`E2E-02`) | **Kapalı (Mitigated)** |
| **R-03** | **Obsidian & Tarayıcı SVG Güvenliği (Script/XSS):** Dışa aktarılan `.svg` dosyalarının `<script>` etiketi, inline `on*` olay işleyicileri veya `javascript:` URI'leri içermesi nedeniyle Obsidian tarafından engellenmesi veya XSS riski doğurması. | Kritik / Orta | `src/core/export/svgExporter.ts` klonlanan SVG ağacından tüm `<script>`, `<iframe>`, `<object>`, `<embed>` düğümlerini, `on*` özniteliklerini, `javascript:`/`vbscript:`/`data:text/html` bağlantılarını ve geçici etkileşim artefaktlarını (`data-zd-hit-target`, vb.) temizler. Tüm animasyonlar ve adım adım simülasyon zaman çizelgeleri (caption bar dahil) **%100 saf CSS `@keyframes`** ile üretilir. | `tests/unit/exporters.test.ts`, `tests/e2e/export.spec.ts` | **Kapalı (Mitigated)** |
| **R-04** | **Harici JSON / AI Payload & Stil Enjeksiyonu:** LLM veya kullanıcıdan gelen `.json`, `.md` ve proje paketlerinin bozuk veri veya kötü niyetli CSS/script enjekte etmesi. | Yüksek / Orta | Tüm içe/dışa aktarmalar sıkı Zod şemalarıyla doğrulanır (`DiagramDocumentSchema`, `AIImportPayloadSchema`, `ProjectDocumentSchema`). Özel tema/CSS editörü arayüzden tamamen kaldırılarak yalnızca yerleşik Light/Dark modlarına geçilmiştir; `svgExporter` içinde `scopeCustomCss` yalnızca `svg.zd-canvas-scope` kapsamına izin verir ve `</style` / `<script` dizilerini nötralize eder. | `tests/unit/project.test.ts`, `tests/unit/exporters.test.ts`, `tests/unit/components/ImportAIModal.test.tsx`, `tests/e2e/app.spec.ts` (`E2E-05`) | **Kapalı (Mitigated)** |
| **R-05** | **Çoklu Diyagram Simülasyon Sızıntısı & Büyük Diyagram Performansı (50+ Düğüm):** Farklı diyagramlar arasında geçişte eski simülasyon/animasyonların taşınması veya 50+ düğümlü akışlarda DOM/MutationObserver kilitlenmesi. | Orta / Orta | `useProjectStore` her diyagram geçişinde mevcut diyagramı senkronize eder, `defaultAnimatorEngine.stop()` + `defaultSimulatorEngine.reset()` çağırır ve hedef diyagramın kendi gömülü `simulationSteps` / `animation` verisini yükler. Diyagram tipi değiştiğinde uyumsuz adımlar otomatik temizlenir. Flowchart (React Flow) görünümünde `PlaybackDock` ağır `subtree` MutationObserver'ı atlar; Sequence görünümünde ise yalnızca doğrudan SVG host izlenir. | `tests/unit/project.test.ts`, `tests/unit/components/ProjectPanel.test.tsx`, `tests/e2e/app.spec.ts` (`E2E-03`), `tests/e2e/performance.spec.ts` (`E2E-07`) | **Kapalı (Mitigated)** |

---

## 2. Güvenlik Denetimi Özeti

- **Depolama İzolasyonu (Local-First):** Uygulama sıfır sunucu/veritabanı ile çalışır; veriler yalnızca tarayıcı `localStorage` (`zd:*` ön eki) üzerinde saklanır ve `QuotaExceededError` durumları yakalanarak kullanıcıya güvenli biçimde bildirilir.
- **Dosya Adı Temizliği:** `src/core/storage/fileTransfer.ts` Türkçe ve özel karakterleri temizler, path traversal (`..`, `/`, `\`) karakterlerini engeller ve uzunluk sınırı uygular.
- **SVG Sterilizasyonu:** `svgExporter.ts` çıktılarında `<script>`, `on*=` ve `javascript:` geçmediği hem birim testlerinde hem E2E indirme testlerinde doğrulanır.

---

## 3. Performans Hedefleri & Ölçüm Kriterleri (`E2E-07`)

`tests/e2e/performance.spec.ts` dosyası aşağıdaki eşikleri otomatik olarak doğrular:

1. **55 Düğümlü Flowchart Render Süresi:** 55 düğüm ve 54 bağlantılı Mermaid kodunun editöre enjekte edilmesinden sonra hem ana tuvalin hem canlı `Preview` panelinin **8 saniye** altında hatasız render edilmesi.
2. **Etkileşim Akıcılığı:** Büyük diyagram yüklüyken Light/Dark geçişi, Simülasyon sekmesine geçiş, yeni adım ekleme ve oynatma kontrollerinin **3 saniye** altında yanıt vermesi.
3. **Sıfır Çalışma Zamanı Hatası:** Yükleme ve etkileşim boyunca tarayıcıda tek bir yakalanmamış `pageerror` oluşmaması.
