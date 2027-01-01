// Araçtaki seçilebilir kilitler. Sunucu ve arayüz aynı listeyi kullanır. van: ticari araçtaki adı.
export const PARTS = [
  { key: 'on_kapi_kilidi', name: 'Ön kapı kilidi', sided: true },
  { key: 'arka_kapi_kilidi', name: 'Arka kapı kilidi', van: 'Sürgülü kapı kilidi', sided: true },
  { key: 'bagaj_kilidi', name: 'Bagaj kilidi', van: 'Arka kapı kilidi' },
  { key: 'kaput_kilidi', name: 'Kaput kilidi' },
  { key: 'merkezi_kilit', name: 'Merkezi kilit' }, // tek kapının değil, bütün kapılardaki kilitleme motorları
];
export const partByKey = Object.fromEntries(PARTS.map((p) => [p.key, p]));
export const BODIES = { otomobil: 'Otomobil', suv: 'SUV', ticari: 'Ticari' };
// Ana sayfadaki bilgi kutularının ilk hâli; Ayarlar'dan değişir, başlığı boş bırakılan kutu gizlenir
export const FACTS = [['1996', 'yılından beri yalnızca oto kilit'], ['OEM uyumlu', 'orijinal parça numarasıyla eşleşen kilitler'], ['1 yıl garanti', 'kalite sorununda yenisi verilir'], ['7/24 destek', 'telefon ve WhatsApp hattı']];
