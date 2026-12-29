# Zippy Diagrammer — Top Bar Menü Ağacı (Tasarım Taslağı)

Bu doküman, Zippy Diagrammer'ın **tek satır hibrit (VS Code / Figma tarzı)** üst menü çubuğu (`TopBar`) yapısını tanımlar. İleride eklenecek yeni diyagram tipleri (`M6`) ve `Locale` (i18n) desteği için referans olarak kullanılacaktır.

```text
Zippy Diagrammer
└── Top Bar (48px — Tek Satır Hibrit)
    │
    ├── [SOL BÖLGE] Logo + Menü Çubuğu (Hover ile menüler arası geçiş)
    │   │
    │   ├── Dosya
    │   │   ├── Yeni Diyagram ▸
    │   │   │   ├── Flowchart                     (Alt+Shift+F)
    │   │   │   └── Sequence                      (Alt+Shift+S)
    │   │   ├── Kayıtlı Diyagramlar ▸             (Liste + Aktif İşareti + Sil)
    │   │   ├── Kaydet                            (Ctrl+S)
    │   │   ├── Yeniden Adlandır                  (F2)
    │   │   ├── ──────────────────────
    │   │   ├── İçe Aktar ▸
    │   │   │   ├── AI JSON / Markdown İçe Aktar  (Alt+Shift+I)
    │   │   │   └── Tema Dosyası (.theme.json)
    │   │   ├── Dışa Aktar ▸
    │   │   │   ├── AI JSON (.json)
    │   │   │   ├── Markdown + Simülasyon (.md)
    │   │   │   ├── Obsidian Animasyonlu SVG (.svg)
    │   │   │   ├── ──────────────────
    │   │   │   └── AI Prompt Şablonu Kopyala
    │   │   └── ──────────────────────
    │   │       └── Mevcut Diyagramı Sil
    │   │
    │   ├── Düzenle
    │   │   ├── Geri Al                           (Ctrl+Z)
    │   │   ├── Yinele                            (Ctrl+Y / Ctrl+Shift+Z)
    │   │   ├── ──────────────────────
    │   │   ├── Mermaid Kodunu Kopyala            (Alt+Shift+C)
    │   │   ├── Seçili Öğeyi Sil                  (Delete)
    │   │   ├── ──────────────────────
    │   │   ├── Otomatik Yerleşim (Auto-Layout)   (Flowchart için Dagre sıfırlama)
    │   │   ├── Animasyon Kurallarını Temizle
    │   │   └── Simülasyon Adımlarını Temizle
    │   │
    │   ├── Diyagram
    │   │   ├── Diyagram Tipi ▸                   (M6'da yeni tipler buraya eklenir)
    │   │   │   ├── ● Flowchart
    │   │   │   └── ○ Sequence
    │   │   ├── Akış Yönü ▸                       (Yalnızca Flowchart aktifken)
    │   │   │   ├── Yukarıdan Aşağıya (TD)
    │   │   │   ├── Soldan Sağa (LR)
    │   │   │   ├── Aşağıdan Yukarıya (BT)
    │   │   │   └── Sağdan Sola (RL)
    │   │   ├── ──────────────────────
    │   │   ├── Hazır Şablonlar ▸
    │   │   │   ├── API Kimlik Doğrulama Akışı (Sequence)
    │   │   │   ├── Mikroservis İstek Akışı (Flowchart)
    │   │   │   └── Onay & Hata Yönetimi (Flowchart)
    │   │   └── ──────────────────────
    │   │       └── Varsayılan Şablona Sıfırla
    │   │
    │   ├── Görünüm
    │   │   ├── Sol Paneli Göster / Gizle         (Ctrl+B)
    │   │   ├── ──────────────────────
    │   │   ├── Kod Paneli                        (Alt+1)
    │   │   ├── Simülasyon Paneli                 (Alt+2)
    │   │   ├── Tema Paneli                       (Alt+3)
    │   │   ├── ──────────────────────
    │   │   ├── Yakınlaştır                       (Ctrl+=)
    │   │   ├── Uzaklaştır                        (Ctrl+-)
    │   │   ├── Ekrana Sığdır (Fit to View)       (Ctrl+0)
    │   │   ├── ──────────────────────
    │   │   ├── Izgara (Grid) Göster / Gizle
    │   │   ├── Metadata Yorumlarını Göster (%%)
    │   │   └── Tam Ekran                         (F11)
    │   │
    │   ├── Oynat
    │   │   ├── Mod: Animasyon
    │   │   ├── Mod: Simülasyon
    │   │   ├── ──────────────────────
    │   │   ├── Oynat / Duraklat                  (Space — tuval odaklıyken)
    │   │   ├── Durdur / Sıfırla
    │   │   ├── ──────────────────────
    │   │   ├── Önceki Adım                       (←)
    │   │   ├── Sonraki Adım                      (→)
    │   │   └── ──────────────────────
    │   │       └── Auto-Run Aç / Kapat
    │   │
    │   └── Yardım
    │       ├── Klavye Kısayolları                (Ctrl+/)
    │       ├── Mermaid Hızlı Rehber
    │       ├── ──────────────────────
    │       └── Zippy Diagrammer Hakkında (Sürüm & Lisans)
    │
    ├── [ORTA BÖLGE] Aktif Belge
    │   ├── Diyagram Başlığı (tıkla → satır içi düzenle)
    │   └── Diyagram Tipi Rozeti (Flowchart / Sequence hızlı geçiş)
    │
    └── [SAĞ BÖLGE] Hızlı Erişim (Sık Kullanılanlar)
        ├── Geri Al / Yinele ikon butonları
        ├── AI İçe Aktar (hızlı buton)
        └── Dışa Aktar ▾ (.json / .md / .svg / Prompt Kopyala)
```

## Kısayol Güvenlik Kuralları
- **DevTools & `AltGr` çakışmaları önlendi:** `Ctrl+Shift+I` → `Alt+Shift+I`, `Ctrl+Shift+C` → `Alt+Shift+C`, `Ctrl+Alt+F/S` → `Alt+Shift+F/S`.
- **Zoom & Kayıt:** `Ctrl+=` / `Ctrl+-` / `Ctrl+0`, `Ctrl+S` ve `Ctrl+B` `preventDefault()` ile uygulama içi tuval/aksiyonlara yönlendirilir.
- **Odak koruması:** `Space`, `←`, `→`, `Delete` ve `F2` yalnızca `input`, `textarea`, `select`, `contenteditable` ve `.cm-editor` (CodeMirror) **odak dışı** olduğunda çalışır.
- **Tam Ekran:** `F11` ile savaşmak yerine `Görünüm > Tam Ekran` Fullscreen API (`requestFullscreen`) kullanır.
