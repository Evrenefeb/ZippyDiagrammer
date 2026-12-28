# AGENTS.md — Zippy Diagrammer

Bu doküman, **Zippy Diagrammer** reposunda çalışan tüm yapay zeka kodlama ajanları (AI coding agents) için bağlayıcı çalışma kurallarını, mimari sınırları, araç/plugin kullanım protokolünü, soru-cevap iletişim düzenini ve paralel geliştirme (M1–M5) kurallarını tanımlar.

## 1. Proje Özeti & Teknoloji Yığını
- **Ürün:** Mermaid tabanlı, hibrit (canlı kod + Miro/ArkDraw tarzı tuval), çift modlu (otomatik **Animasyon** ve adım adım **Simülasyon**), özelleştirilebilir temalı, Local-First diyagram editörü.
- **Lisans:** MIT
- **Stack:** React, TypeScript, Vite, Tailwind CSS, `lucide-react`, Zustand, Zod, CodeMirror 6, Vitest, React Testing Library, Playwright.
- **Depolama:** Veritabanı ve bulut yoktur. Yalnızca `StorageAdapter` üzerinden yerel depolama (`IndexedDB` / `localStorage`) kullanılır.

## 2. Altın Kurallar (Tüm Ajanlar İçin Zorunlu)
1. **Sözleşmeler Kilitlidir:** `src/core/contracts/` ve `src/core/schema/` altındaki arayüzler/tipler M0.2'de dondurulmuştur. Bir ajan **açıkça istenmedikçe** bu dosyaları değiştiremez.
2. **Sıkı Klasör İzolasyonu:** Her ajan yalnızca atandığı alt milestone'un sahip olduğu klasörde (Ownership Matrix) dosya oluşturabilir veya düzenleyebilir.
3. **Çift Yönlü Senkronizasyon Güvenliği (`R-02`):** State güncellemelerinde mutlaka `source: 'code' | 'canvas' | 'system'` etiketi geçilmelidir. Yalnızca geçerli render/aksiyonlar `history` yığınına snapshot olarak yazılır.
4. **Deterministik Kimlik (`R-01`):** Animasyon ve simülasyon adımları asla Mermaid'in rastgele SVG ID'lerine bağlanmaz; her zaman `DiagramAdapter` tarafından üretilen `data-zd-id` hedeflenir.
5. **Güvenlik ve Obsidian Uyumluluğu (`R-03`, `R-04`):**
   - Tüm dışa/içe aktarılan `.json` ve `.theme.json` verileri Zod ile doğrulanır.
   - `svgExporter.ts` çıktılarında **asla `<script>` veya inline event (`onclick` vb.)** bulunmaz; animasyonlar saf CSS `@keyframes` ile üretilir.
   - `customCSS` alanı yalnızca tuval konteynerine (scoped) uygulanır.
6. **Hatalı Syntax Davranışı:** Geçersiz Mermaid sözdiziminde tuval temizlenir, kırmızı `SyntaxErrorBanner` ve yanında `Geri Al (Ctrl+Z)` butonu gösterilir. Son geçerli state `history` yığınından kurtarılır.
7. **Soru-Cevap Bazlı İlerleme (Önce Netleştir, Sonra Kodla):** Ajanlar varsayım yapıp kod yazmak yerine belirsiz, eksik, çelişkili veya kapsam dışı görünen her konuda **durup kullanıcıya kısa ve net sorular sorarak** ilerlemelidir. Detaylar için **Bölüm 9**'a uyulur.

## 3. Alt Milestone Sahiplik Matrisi (Merge Conflict Önleme)

Paralel çalışan her ajan yalnızca kendi satırındaki yollara (Allowed Paths) yazabilir:

| Alt Milestone | Dalga | İzin Verilen Dosya Yolları (Write Scope) | Salt Okunur Bağımlılıklar |
|---|---|---|---|
| **M0.3** (CI & Test Altyapısı) | Dalga 2 | `.github/workflows/**`, `vitest.config.ts`, `playwright.config.ts` | `package.json`, `tsconfig.json` |
| **M1.1** (Local Storage) | Dalga 2 | `src/core/storage/**`, `tests/unit/storage.test.ts` | `src/core/contracts/**`, `src/core/schema/**` |
| **M1.2** (Zustand & History) | Dalga 2 | `src/app/store/**`, `src/core/history/**`, `tests/unit/history.test.ts` | `src/core/contracts/**`, `src/core/schema/**` |
| **M1.3** (Adapters) | Dalga 2 | `src/core/adapters/**`, `tests/unit/adapters.test.ts` | `src/core/contracts/**`, `src/core/schema/**` |
| **M2.1** (App Shell & TopBar) | Dalga 3 | `src/components/layout/**` | `src/app/store/**`, `src/core/contracts/**` |
| **M2.2** (Code Editor) | Dalga 3 | `src/components/sidebar/CodeEditorPanel.tsx`, `src/components/sidebar/code/**` | `src/app/store/**` |
| **M2.3** (Canvas & Contextual Menu) | Dalga 3 | `src/components/canvas/**` | `src/app/store/**`, `src/core/adapters/**` |
| **M2.4** (Error Banner) | Dalga 3 | `src/components/controls/SyntaxErrorBanner.tsx`, `tests/unit/components/SyntaxErrorBanner.test.tsx` | `src/app/store/**` |
| **M2.5** (Theme Engine & UI) | Dalga 3 | `src/engine/themes/**`, `src/components/sidebar/ThemeEditorPanel.tsx`, `tests/unit/components/ThemeEditorPanel.test.tsx` | `src/core/schema/**`, `src/app/store/**` |
| **M3.1** (Auto-Run Animator) | Dalga 4 | `src/engine/animator/**` | `src/core/contracts/**`, `src/core/adapters/**` |
| **M3.2** (Step Simulator) | Dalga 4 | `src/engine/simulator/**` | `src/core/contracts/**`, `src/core/adapters/**` |
| **M3.3** (Sim Panel & PlaybackDock) | Dalga 4 | `src/components/sidebar/SimulationPanel.tsx`, `src/components/controls/PlaybackDock.tsx`, `tests/unit/components/PlaybackDock.test.tsx` | `src/engine/animator/**`, `src/engine/simulator/**`, `src/app/store/**` |
| **M4.1** (AI JSON & MD Export) | Dalga 5 | `src/core/export/jsonExporter.ts`, `src/core/export/mdExporter.ts` | `src/core/schema/**`, `src/core/adapters/**` |
| **M4.2** (AI Import Modal) | Dalga 5 | `src/components/modals/ImportAIModal.tsx` | `src/core/schema/**`, `src/app/store/**` |
| **M4.3** (Obsidian SVG Export) | Dalga 5 | `src/core/export/svgExporter.ts` | `src/engine/animator/**`, `src/engine/themes/**` |
| **M5.1** (Unit & Schema Tests) | Dalga 5 | `tests/unit/**`, `tests/fixtures/**` | Tüm `src/**` (salt okunur) |
| **M5.2** (Playwright E2E) | Dalga 6 | `tests/e2e/**` | Tüm uygulama (salt okunur) |
| **M5.3** (Risk & Perf Audit) | Dalga 6 | `docs/risk-register.md`, `tests/e2e/performance.spec.ts` | Tüm uygulama (salt okunur) |

> **Çakışma Kuralı:** İhtiyacın olan bir yardımcı fonksiyon kendi yazma alanının dışındaysa, dış dosyayı düzenleme; kendi modülünde yerel bir yardımcı yaz veya görev çıktısında *"Contract/Shared Update Needed"* başlığıyla raporla.

## 4. Paralel Çalışma (Dalga / Wave) Sırası
- **Dalga 1 (Sıralı — Başlangıç):** `M0.1` → `M0.2` tamamlanıp `main` dalına (branch) birleştirilmeden paralel ajan başlatılmaz.
- **Dalga 2 (Paralel):** `M0.3`, `M1.1`, `M1.2`, `M1.3`
- **Dalga 3 (Paralel):** `M2.1`, `M2.2`, `M2.3`, `M2.4`, `M2.5`
- **Dalga 4 (Paralel → Birleşim):** `M3.1`, `M3.2` → ardından `M3.3`
- **Dalga 5 (Paralel):** `M4.1`, `M4.2`, `M4.3`, `M5.1`
- **Dalga 6 (Paralel):** `M5.2`, `M5.3`

## 5. Araç, Skill & Plugin Kullanım Protokolü

Her oturumda **yalnızca ilgili dalganın** araçlarını aktif tutun; gereksiz eklentilerin aynı anda açık olması modelin doğru skill'i tetiklemesini zorlaştırabilir.

| Araç / Plugin | Aktif Alt Milestone'lar | Kurulum / Çağrı Komutu | Kullanım Amacı |
|---|---|---|---|
| **Superpowers** | **Tüm Dalgalar (M0–M5)** | `/plugin install superpowers@claude-plugins-official` | `using-git-worktrees` ile her alt milestone'a izole worktree açma, `test-driven-development` ile önce test yazma ve `subagent-driven-development` ile paralel görev yürütme. |
| **Frontend Design** | **M2.1 – M2.5, M3.3** | `/plugin install frontend-design@claude-plugins-official` *(veya `anthropics/skills`)* | `TopBar`, `ContextualToolbar`, `PlaybackDock` ve 3 hazır tema preset'inin (*Clean Modern*, *Dark Neon*, *Minimal Sketch*) tutarlı, yüksek kaliteli görsel dilini oluşturma. |
| **Playwright MCP** | **M2.3, M5.2, M5.3** | `npx @playwright/mcp@latest` *(MCP config)* / `npm run test:e2e` | Yerel geliştirme sunucusunu gerçek tarayıcıda açıp düğüm seçme, `ContextualToolbar` tıklama, konsol hatası okuma, ekran görüntüsü alma ve E2E testlerini doğrulama. |
| **security-guidance** | **M2.5, M4.2, M4.3, M5.3** | `/plugin install security-guidance@claude-plugins-official` | `customCSS` scoping, `.theme.json` ve AI JSON import doğrulaması ile Obsidian SVG çıktısında (`R-03`, `R-04`) `<script>`/XSS risklerini oturum sırasında denetleme. |

### Alt Milestone Bazlı Önerilen İş Akışı
- **M0–M1 (`Superpowers`):** Göreve başlamadan önce izole branch/worktree oluştur (`using-git-worktrees`), ardından adaptör, storage ve history modüllerinde TDD (`test-driven-development`) uygula.
- **M2.1–M2.4 (`Frontend Design` + `Playwright MCP`):** Arayüz bileşenlerini `Frontend Design` rehberliğinde kur; `M2.3` tuval ve `ContextualToolbar` etkileşimlerini `Playwright MCP` ile canlı tarayıcıda doğrula.
- **M2.5 (`Frontend Design` + `security-guidance`):** Tema preset'lerini tasarlarken `customCSS` enjeksiyonu ve `.theme.json` içe aktarma yollarını `security-guidance` ile denetle.
- **M4.2–M4.3 (`security-guidance`):** LLM'den yapıştırılan `.json`/`.md` içeriklerinin Zod doğrulamasını ve `svgExporter.ts` çıktısında `<script>` / inline event bulunmadığını kontrol et.
- **M5.2–M5.3 (`Playwright MCP` + `security-guidance`):** Tüm E2E senaryolarını gerçek tarayıcıda çalıştır ve `docs/risk-register.md` güvenlik/performans denetimini tamamla.

## 6. Git Branch & PR Kuralı
- Her ajan kendi branch'inde çalışır: `feat/m<dalga>-<alt-milestone>-<kisa-ad>` (örn. `feat/m1-3-adapters`, `feat/m2-5-theme-ui`).
- PR / Commit mesajı formatı: `feat(m2.4): add SyntaxErrorBanner with undo recovery`
- `package.json` veya kilit dosyasına (`package-lock.json` / `pnpm-lock.yaml`) yeni bağımlılık eklemek gerekiyorsa bunu önceden bildir; paralel ajanlar aynı anda yeni paket kurmamalıdır.

## 7. Kod Standartları & Doğrulama Komutları
Bir alt milestone'u "Tamamlandı (Done)" işaretlemeden önce ajan şu komutların tümünü çalıştırıp yeşil olduğunu doğrulamalıdır:

```bash
npm run typecheck   # TypeScript hata kontrolü (strict mode)
npm run lint        # ESLint kuralları
npm run test:unit   # Vitest birim testleri (ilgili modül veya tümü)
