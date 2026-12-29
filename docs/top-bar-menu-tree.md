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
    │   │   │   ├── Flowchart                     (Ctrl+Alt+F)
    │   │   │   └── Sequence                      (Ctrl+Alt+S)
    │   │   ├── Kayıtlı Diyagramlar ▸             (Liste + Aktif İşareti + Sil)
    │   │   ├── Kaydet                            (Ctrl+S)
    │   │   ├── Yeniden Adlandır                  (F2)
    │   │   ├── ──────────────────────
    │   │   ├── İçe Aktar ▸
    │   │   │   ├── AI JSON / Markdown İçe Aktar  (Ctrl+Shift+I)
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
    │   │   ├── Mermaid Kodunu Kopyala            (Ctrl+Shift+C)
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
