# Zippy Diagrammer — Top Bar & 3 Kolonlu Stüdyo Yerleşimi

Bu doküman, Zippy Diagrammer'ın **tek satır hibrit üst menü çubuğu (`TopBar`)** ve **LiveMermaid tarzı 3 kolonlu stüdyo yerleşimini** tanımlar.

## 1. Top Bar Menü Ağacı

```text
Zippy Diagrammer
└── Top Bar (48px — Tek Satır Hibrit)
    │
    ├── [SOL BÖLGE] Logo + Menü Çubuğu (Hover ile menüler arası geçiş)
    │   │
    │   ├── Dosya (Yalnızca Proje İşlemleri)
    │   │   ├── Yeni Proje
    │   │   ├── Kayıtlı Projeler ▸             (Liste + Aktif İşareti + Sil)
    │   │   ├── Projeyi Kaydet                    (Ctrl+S)
    │   │   ├── Proje Adını Değiştir
    │   │   ├── ──────────────────────
    │   │   ├── Proje İçe Aktar (.json)
    │   │   ├── Proje Dışa Aktar ▸
    │   │   │   ├── Proje Paketi (.json)
    │   │   │   └── Proje Özeti (.md)
    │   │   └── ──────────────────────
    │   │       └── Projeyi Sil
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
    │   ├── Diyagram (Aktif Proje İçinde)
    │   │   ├── Diyagram Tipi ▸
    │   │   │   ├── Flowchart ▸
    │   │   │   │   ├── Yeni                      (Alt+Shift+F)
    │   │   │   │   ├── İçe Aktar (AI JSON / MD)
    │   │   │   │   └── Dışa Aktar ▸ (.json / .md / .svg / Prompt Kopyala)
    │   │   │   ├── Sequence ▸
    │   │   │   │   ├── Yeni                      (Alt+Shift+S)
    │   │   │   │   ├── İçe Aktar (AI JSON / MD)
    │   │   │   │   └── Dışa Aktar ▸ (.json / .md / .svg / Prompt Kopyala)
    │   │   │   └── Class (Yakında · M6)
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
    │   │   ├── Sol Panel: Simülasyon             (Ctrl+B)
    │   │   ├── Sağ Panel: Kod & Preview          (Alt+Shift+B)
    │   │   ├── ──────────────────────
    │   │   ├── Görünüm Modu ▸
    │   │   │   ├── Açık Mod (Light)
    │   │   │   └── Koyu Mod (Dark)
    │   │   ├── ──────────────────────
    │   │   ├── Yakınlaştır                       (Ctrl+=)
    │   │   ├── Uzaklaştır                        (Ctrl+-)
    │   │   ├── Ekrana Sığdır (Fit to View)       (Ctrl+0)
    │   │   ├── ──────────────────────
    │   │   ├── Izgara (Grid) ▸
    │   │   │   ├── Izgarayı Göster
    │   │   │   ├── ──────────────────
    │   │   │   ├── Renk: Otomatik / Açık Gri / Koyu Gri / Gök Mavisi / Beyaz / Özel Renk
    │   │   │   ├── Kalınlık: 1 px / 1.6 px / 2.4 px / 3.2 px
    │   │   │   └── Izgarayı Varsayılana Sıfırla
    │   │   ├── Metadata Yorumlarını Göster (%%)
    │   │   └── Tam Ekran
    │   │
    │   ├── Oynat
    │   │   ├── Mod: Animasyon
    │   │   ├── Mod: Simülasyon
    │   │   ├── ──────────────────────
    │   │   ├── Oynat / Duraklat                  (Space — simülasyon modunda)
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
    └── [SAĞ BÖLGE] Hızlı Kontroller
        ├── Geri Al / Yinele ikon butonları
        └── Açık / Koyu Mod (☀ / 🌙) geçiş butonu
```

## 2. 3 Kolonlu Stüdyo Yerleşimi

- **Sol Kolon (`SimulationPanel`):** Boyutlandırılabilir ve `Ctrl+B` ile açılıp kapatılabilir adım adım simülasyon paneli.
- **Orta Kolon (Ana Tuval):** Etkileşimli `FlowchartWorkspace` / `SequenceWorkspace`, altta yüzen `SyntaxErrorBanner` ve `PlaybackDock`.
- **Sağ Kolon (`%50 Script / %50 Preview`):** Boyutlandırılabilir ve `Alt+Shift+B` ile açılıp kapatılabilir dikey bölünmüş konteyner; üstte canlı `CodeEditorPanel`, altta canlı salt-okunur `MermaidPreviewPanel`.
