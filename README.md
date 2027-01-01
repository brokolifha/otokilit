<div align="center">

<img src="web/public/logo.webp" alt="Kilinet" width="170">

# Kilinet Oto Kilit

**3B araç üzerinde kilidi seç, aracını belirt, doğru parçayı ve fiyatını gör.**

![Node.js](https://img.shields.io/badge/Node.js-22.13%2B-14171a?logo=nodedotjs&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-3B%20ara%C3%A7-ff6a00?logo=threedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-14171a?logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-tek%20dosya-ff6a00?logo=sqlite&logoColor=white)

<img src="docs/ana.webp" alt="Ana sayfa: oto sanayi dükkanında 3B araç ve kilit seçimi" width="100%">

</div>

Oto kilit işletmesi için tanıtım ve fiyat sitesi. Satış yapmaz; müşteri aracına uyan kilidi bulur ve WhatsApp'tan sorar. Ürünleri ve fiyatları işletme kendi panelinden yönetir.

## Site

| Araçta seç | Otomobil, SUV, ticari |
| :---: | :---: |
| <img src="docs/bagaj.webp" alt="Bagaj kilidi seçili, Polo 2012 için sonuç"> | <img src="docs/suv.webp" alt="SUV üzerinde kaput kilidi"> |

- Araç 360° döner; kapı, bagaj ve kaput açılıp kilidin yerini gösterir.
- Aynı modelin kilidi yıla göre değiştiği için sıra **marka, model, yıl** şeklindedir.
- Kasa veya tip (vakumlu, sedan gibi) yalnızca sonucu değiştirecekse sorulur.
- Uyumu kesin olmayan eşleşmede "Uyumu teyit edilmeli" yazar.

<img src="docs/urunler.webp" alt="Ürün kataloğu, arama ve filtreler" width="100%">

### Telefonda

<p align="center">
<img src="docs/telefon-1.webp" alt="Telefonda 3B araç ve açık ön kapı" width="270">&nbsp;&nbsp;&nbsp;
<img src="docs/telefon-2.webp" alt="Telefonda Audi A3 2006 için bagaj kilidi sonucu" width="270">
</p>

## Yönetim paneli

| Ürünler ve fiyatlar | Excel'den aktarma |
| :---: | :---: |
| <img src="docs/panel.webp" alt="Panelde ürün listesi ve fiyatlar"> | <img src="docs/excel.webp" alt="Excel sütunlarını eşleştirme ekranı"> |

- Ürün, fiyat, fotoğraf, marka, model, yıl aralığı ve tip ekleme, düzenleme, silme.
- `.xlsx` ve `.csv` dosyasından aktarma: sütunlar eşleştirilir, sonuç önce gösterilir, kayıtlı ürünler değişmez, son aktarım geri alınabilir. Eski `.xls` dosyaları önce `.xlsx` olarak kaydedilmelidir.

## Teknik öne çıkanlar

- **Akıcı 3B:** Hareket sırasında çözünürlük cihazın hızına göre ayarlanır, araç durunca tam netliğe döner. 3B kod ayrı yüklenir; form, fiyat ve ürünler onu beklemez.
- **Yıla duyarlı uyumluluk:** Ürünler araçlara kasa, yıl aralığı ve tip ile bağlanır. Soru yalnızca yanıtı sonucu değiştirecekse çıkar.
- **Kütüphanesiz Excel okuma:** `.xlsx` dosyası tarayıcının kendi `DecompressionStream` ve `DOMParser` araçlarıyla çözülür, dosyanın kendisi yüklenmez, yalnızca eşleştirilen satırlar sunucuya gider.
- **Güvenlik:** Şifre `scrypt` ile özetlenir, oturum çerezi `HttpOnly` ve `SameSite=Strict`, hatalı girişler sınırlanır. Panel internetten yalnızca gizli adresle açılır.
- **Veri güvenliği:** Veritabanı sürüm geçişlerinde önceki kayıtlar yedeklenir. Sunucu kuralları `node:test` ile sınanır.

## Çalıştırma

Windows'ta `Baslat.bat` dosyasına çift tıklayın. Başka sistemde:

```bash
npm install
npm run build
npm start
```

| Adres | Ne açılır |
| --- | --- |
| http://localhost:3000 | Site |
| http://localhost:3000/yonetim | Panel; ilk girişte şifreyi siz belirlersiniz |

Şifreyi unutursanız: `npm run sifre -- "yeni şifre"` · Testler: `npm test`

Site ilk açılışta 34 ürün, araç eşleşmeleri ve **örnek** fiyatlarla kurulur. Kendi kayıtlarınız ve şifreniz `data/` klasöründe durur, depoya girmez.

## Canlıya alma

Depodaki `render.yaml`, [Render](https://render.com) için hazırdır: **New > Blueprint** ile depoyu seçin, istenen iki değeri yazın.

| Değişken | Anlamı |
| --- | --- |
| `PANEL_YOLU` | Panelin gizli adresi, en az 8 karakter. Panel yalnızca `site-adresi/PANEL_YOLU` ile açılır. Boşsa panel internete kapalıdır. |
| `PANEL_SIFRE` | İlk panel şifresi, en az 8 karakter |
| `DEMO` | Doluysa arama motorlarına kapalı |
| `TRUST_PROXY` | Sunucu bir ara sunucunun arkasındaysa `1` |
| `DB_FILE` | Veritabanının yeri; kalıcı disk kullanırken verin |

Ücretsiz Render planında disk kalıcı değildir: panelden yapılan değişiklikler site uyuyunca silinir ve ürünler ilk hâline döner. Müşteriye göstermek için yeterlidir, gerçek yayın için kalıcı disk gerekir.

## Yapı

| Yer | İçerik |
| --- | --- |
| `web/src/scene.js`, `car.js`, `studio.js` | 3B sahne, araçlar, dükkan |
| `web/src/site.js`, `panel.js`, `aktar.js`, `excel.js` | Site, panel, Excel aktarma ekranı ve okuyucusu |
| `server/app.js`, `db.js` | API, oturum, veritabanı |
| `server/katalog.js`, `uyum.js` | İlk ürünler ve araştırılmış araç, yıl, tip eşleşmeleri |
| `server/aktar.js` | Excel satırlarını ürüne çeviren kurallar |
| `tools/` | 3B araç ve arka plan hazırlama araçları; siteyi çalıştırmak için gerekmez |

## Kaynaklar

- 3B araçlar: otomobil [carmodifier](https://sketchfab.com/3d-models/bmw-m340i-74c378c8329e44b28b752e1bf530b1af), SUV [MMC Works](https://sketchfab.com/3d-models/mmc-generic-small-suv-car-5db696c6ed5d4bdc87905c1040fa072a), ticari [vinish.dev](https://vinish.dev/free-3d-models/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.tr), uyarlandı. Sayfa altındaki kaynak bağlantıları kaldırılmamalıdır.
- Arka plan: [Poly Haven](https://polyhaven.com/a/autoshop_01) `autoshop_01`, CC0.
