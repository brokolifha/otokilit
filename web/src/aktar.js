import { readTable } from './excel.js';
import { partByKey, PARTS, BODIES } from './parts.js';
import { span } from './uyum.js';
// Sütun karşılıkları: [alan, ekrandaki adı, başlıkta aranan sözcükler, birden çok sütun bağlanabilir mi]
const FIELDS = [
  ['oe', 'OEM (orijinal) numarası', /^(oe|oem|orj|orijinal|orjinal|original)( |$)|\boem?\b.*\b(no|kod|num)|^(parca|urun|stok)? ?(no|numarasi|numara|kodu|kod)$/, true],
  ['alt', 'Yan sanayi numarası', /yan ?sanayi(?!.*(marka|firma|uretici))|aftermarket|muadil|esdeger|capraz|cross|referans/, true],
  ['brand', 'Araç markası', /^(arac|oto|araba)? ?marka(si)?$|^brand$|^make$/],
  ['model', 'Araç modeli', /^(arac|oto|araba)? ?model(i|ler|leri)?$|^kasa|uyumlu|^arac(lar)?$|uygulama|kullanildigi/, true],
  ['body', 'Araç tipi (otomobil, SUV, ticari)', /^(arac|tasit|oto) ?(tip|tipi|tur|turu|sinif|sinifi|segment|segmenti)$|^segment$/],
  ['years', 'Yıl veya yıl aralığı', /^(model )?(yil|yili|yillar|yillari|year|years)$|yil araligi|uretim yil/],
  ['y1', 'Başlangıç yılı', /(bas|ilk|from).*(yil|tarih|year)|yil.*(bas|ilk)|^(baslangic|from)$/],
  ['y2', 'Bitiş yılı', /(bit|son|to).*(yil|tarih|year)|yil.*(bit|son)|^(bitis|to)$/],
  ['part', 'Kilit türü', /kilit tur|^(tur|turu|tip kategori|kategori|grup|grubu|cins|cinsi|parca|parca turu|konum|pozisyon)$|urun (grubu|turu|tipi)/],
  ['name', 'Ürün adı', /urun ad|parca ad|^(urun|ad|adi|isim|malzeme|stok adi|stok ismi|tanim|urun tanimi)$|malzeme ad/],
  ['type', 'Tip (vakumlu, sedan gibi)', /vakum|^(tip|tipi|donanim|varyant|govde|kasa tipi)$/],
  ['price', 'Fiyat (₺)', /fiyat|tutar|price|satis|liste/],
  ['maker', 'Üretici', /uretici|imalatci|yan ?sanayi.*(marka|firma)|parca marka|urun marka|^firma$/],
  ['info', 'Açıklama', /aciklama|^not(lar)?$|detay|ozellik/, true],
];
const ascii = (s) => String(s).toLocaleLowerCase('tr').replace(/[çğıöşü]/g, (c) => 'cgiosu'['çğıöşü'.indexOf(c)]).replace(/[^a-z0-9]+/g, ' ').trim();
const guess = (h) => { const t = ascii(h); if (!t) return ''; return FIELDS.filter(([k]) => ['y1', 'y2', 'maker', 'alt', 'body'].includes(k)).concat(FIELDS).find(([, , re]) => re.test(t))?.[0] ?? ''; };
const letter = (i) => (i > 25 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + (i % 26));
const many = (k) => FIELDS.find((f) => f[0] === k)?.[3];

export function excelView(root, { el, btn, field, select, api, toast, db, refresh, dialog, showPrice }) {
  let title = '', sheets = [], rows = [], head = 0, map = [], state = null; const file = el('input', { type: 'file', accept: '.xlsx,.xlsm,.csv,.txt' }), err = el('p', { className: 'err' }), body = el('div', { className: 'steps' }), out = el('div', { className: 'steps' }); err.setAttribute('role', 'alert');
  const fail = (x) => { err.textContent = x?.message ?? x; if (x) err.scrollIntoView({ block: 'nearest' }); };
  const last = db.lastImport, undo = last ? el('div', { className: 'undo' }, el('span', { textContent: `Son aktarım: ${new Date(last.id).toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'short' })}, ${last.n} ürün.` }), btn('Geri al', () => dialog('Son aktarımı geri al', [el('p', { textContent: `Bu aktarımla eklenen ${last.n} ürün, sonradan düzenledikleriniz de dahil, silinecek. Diğer ürünlere dokunulmaz.` })], async () => { const r = await api('DELETE', `/admin/import/${last.id}`); toast(`${r.n} ürün geri alındı.`); }, 'Geri al', 'danger'), 'quiet del')) : null;
  root.replaceChildren(el('h2', { textContent: "Excel'den ürün aktar" }), el('p', { className: 'muted', textContent: 'Dosyanızı seçin, hangi sütunun ne olduğunu belirtin, sonucu görüp onaylayın. Onaylamadan hiçbir şey kaydedilmez, kayıtlı ürünleriniz değişmez.' }), ...(undo ? [undo] : []), field('Excel dosyası (.xlsx veya .csv)', file), err, body, out);

  file.onchange = async () => { const f = file.files[0]; body.replaceChildren(); out.replaceChildren(); fail(''); if (!f) return; body.append(el('p', { className: 'muted', textContent: 'Dosya okunuyor…' })); try { sheets = await readTable(f); title = f.name; openSheet(0); } catch (x) { body.replaceChildren(); fail(x); } file.value = ''; };
  const openSheet = (i) => {
    rows = sheets[i].rows; let best = -1; head = 0; // başlık: ilk 20 satırda en çok tanınan sütun adı
    rows.slice(0, 20).forEach((r, n) => { const full = r.filter((c) => c !== '').length, known = new Set(r.map(guess).filter(Boolean)).size, score = known * 10 + Math.min(full, 9) * (known ? 1 : .1); if (full > 1 && known > 1 && score > best) { best = score; head = n + 1; } });
    setHead(i);
  };
  const width = () => Math.min(60, Math.max(...rows.slice(0, 500).map((r) => r.length))), names = () => Array.from({ length: width() }, (_, c) => String((head && rows[head - 1]?.[c]) || '').replace(/\s+/g, ' ')), memory = () => `aktar:${names().map(ascii).join('|')}`.slice(0, 900);
  function setHead(i) {
    const seen = new Set(); map = names().map((n) => { const k = guess(n); if (!k || (seen.has(k) && !many(k))) return ''; seen.add(k); return k; });
    try { const m = JSON.parse(localStorage.getItem(memory())); if (head && Array.isArray(m) && m.length === map.length) map = m; } catch { /* hatırlanan eşleşme yoksa tahmin kullanılır */ }
    draw(i);
  }
  function draw(i) {
    out.replaceChildren(); const data = rows.slice(head), sample = (c) => [...new Set(data.slice(0, 300).map((r) => r[c]).filter((x) => x !== '' && x != null).map(String))].slice(0, 3).join('  ·  ');
    const line = select([['0', 'Başlık satırı yok'], ...rows.slice(0, 20).map((r, n) => [String(n + 1), `${n + 1}. satır: ${r.filter((c) => c !== '').slice(0, 4).join(', ').slice(0, 60)}`])], String(head), { onchange: () => { head = Number(line.value); setHead(i); } });
    const cols = names().map((n, c) => [n, c]).filter(([n, c]) => n || sample(c)).map(([n, c]) => { const s = select([['', 'Kullanma'], ...FIELDS.map(([k, t]) => [k, t])], map[c], { onchange: () => { map[c] = s.value; row.classList.toggle('on', !!s.value); out.replaceChildren(); } }); s.setAttribute('aria-label', `${n || letter(c)} sütunu`); const row = el('div', { className: `map${map[c] ? ' on' : ''}` }, el('div', {}, el('b', { textContent: n || `${letter(c)} sütunu` }), el('span', { className: 'muted', textContent: sample(c) || 'Boş' })), s); return row; });
    const part = select([['', 'Ekleme, eksik say'], ...PARTS.map((p) => [p.key, p.name])], ''), match = select([['oe', 'OEM numarası aynıysa'], ['alt', 'Yan sanayi numarası aynıysa'], ['both', 'OEM ve yan sanayi numarası birlikte aynıysa']], 'oe'), down = el('input', { type: 'checkbox' });
    for (const x of [part, match, down]) x.onchange = () => out.replaceChildren();
    body.replaceChildren(el('p', {}, el('b', { textContent: title }), `, ${data.filter((r) => r.some((c) => c !== '')).length} satır`), el('div', { className: 'two' }, ...(sheets.length > 1 ? [field('Sayfa', select(sheets.map((s, n) => [n, s.name]), i, { onchange: (e) => openSheet(Number(e.target.value)) }))] : []), field('Sütun adları hangi satırda?', line)),
      el('div', {}, el('h3', { textContent: 'Sütunları eşleştirin' }), el('p', { className: 'muted', textContent: 'Soldaki sizin sütununuz ve içinden örnekler, sağdaki sitedeki karşılığı. Gerekmeyenleri "Kullanma" olarak bırakın.' })), el('div', { className: 'maps' }, ...cols),
      el('div', { className: 'two' }, field('Ürün ne zaman zaten kayıtlı sayılsın?', match), field('Kilit türü yazmayan satırlar', part)), el('label', { className: 'check' }, down, 'Marka ve model boşsa üstteki satırdakini kullan'),
      el('div', {}, btn('Kontrol et', () => check(data, { part: part.value, match: match.value, down: down.checked }))));
  }
  const build = (data, down) => {
    const list = []; let above = {};
    data.forEach((r, i) => {
      const o = { n: head + i + 1 }; map.forEach((k, c) => { const v = r[c]; if (!k || v === '' || v == null) return; if (k === 'price' || k === 'y1' || k === 'y2') o[k] ??= v; else o[k] = o[k] ? `${o[k]}${k === 'oe' || k === 'alt' ? ', ' : ' '}${v}` : String(v).slice(0, 1000); });
      if (Object.keys(o).length === 1) return; if (down) { if (o.brand) above = { brand: o.brand, model: o.model }; else { o.brand = above.brand; if (o.model) above.model = o.model; else o.model = above.model; } } list.push(o);
    }); return list;
  };
  async function check(data, o) {
    fail(''); const used = map.filter(Boolean), twice = used.find((k, i) => used.indexOf(k) !== i && !many(k)), label = (k) => FIELDS.find((f) => f[0] === k)[1];
    if (twice) return fail(`"${label(twice)}" iki sütuna birden verilmiş. Birini değiştirin.`); if (!used.includes('model')) return fail('Hangi sütunda araç modeli yazdığını seçin. Marka ve model aynı sütundaysa onu "Araç modeli" yapın.');
    if (!used.some((k) => ['oe', 'alt', 'name'].includes(k))) return fail('OEM numarası, yan sanayi numarası veya ürün adından en az birini eşleştirin.');
    if (o.match === 'alt' && !used.includes('alt')) return fail('Kayıtlı ürünleri yan sanayi numarasıyla bulmak için o sütunu da eşleştirin.');
    const list = build(data, o.down); if (!list.length) return fail('Bu sayfada aktarılacak satır yok.'); state = { rows: list, part: o.part, match: o.match };
    out.replaceChildren(el('p', { className: 'muted', textContent: 'Kontrol ediliyor…' })); try { result(await api('POST', '/admin/import', state), list.length); } catch (x) { out.replaceChildren(); fail(x.message === 'Bulunamadı.' ? 'Site güncellendi. Baslat.bat penceresini kapatıp yeniden açın, sonra bu sayfayı yenileyin.' : x); }
  }
  const more = (title, items, draw1, open = false) => (items.length ? el('details', { open }, el('summary', { textContent: title }), el('ul', { className: 'rows' }, ...items.map(draw1))) : null);
  const rowLine = (r, why) => el('li', {}, el('b', { textContent: `${r.n}. satır` }), el('span', { textContent: [r.what, why].filter(Boolean).join(': ') }));
  function result(r, total) {
    const car = (f) => [f.car, span(f.y1, f.y2), f.variant].filter(Boolean).join(', ');
    const go = btn(`${r.count} ürünü ekle`, async () => { go.disabled = true; try { const d = await api('POST', '/admin/import', { ...state, save: true }); if (head) try { localStorage.setItem(memory(), JSON.stringify(map)); } catch { /* hatırlanamazsa sorun değil */ } toast(`${d.count} ürün eklendi.`); await refresh(); } catch (x) { go.disabled = false; fail(x); } });
    out.replaceChildren(el('h3', { textContent: 'Sonuç, henüz kaydedilmedi' }), el('dl', { className: 'sum' }, ...[[r.count, 'yeni ürün eklenecek'], [r.same, 'satır zaten kayıtlı, atlanacak'], [r.bad, 'satır eksik, eklenmeyecek'], [r.modelCount, 'yeni model açılacak']].map(([n, t]) => el('div', { className: n ? '' : 'zero' }, el('dt', { textContent: t }), el('dd', { textContent: n })))),
      el('p', { className: 'muted', textContent: `${total} satır okundu. Aynı üründe birleşen satırlar tek ürün olur, araçları toplanır.` }), ...[
        more(`Eksik satırlar (${r.bad})`, r.badRows, (x) => rowLine(x, x.why), true), more(`Dikkat edilecekler (${r.notes.length})`, r.notes, (x) => rowLine(x, x.why), true),
        more(`Eklenecek ürünler (${r.count})`, r.samples, (x) => el('li', {}, el('b', { textContent: x.name }), el('span', { textContent: [partByKey[x.part].name, x.oe.length && `OEM ${x.oe.join(', ')}`, x.alt.length && `Yan sanayi ${x.alt.join(', ')}`, x.price != null && `₺${showPrice(x.price)}`].filter(Boolean).join(' · ') }), el('span', { className: 'muted', textContent: x.universal ? 'Tüm araçlar' : x.fits.map(car).join('; ') + (x.more ? ` ve ${x.more} araç daha` : '') })), true),
        more(`Açılacak yeni modeller (${r.modelCount}), araç tipini kontrol edin`, r.models, (x) => { const s = select(Object.entries(BODIES), x.body, { onchange: () => { (state.bodies ??= {})[x.key] = s.value; } }); s.setAttribute('aria-label', `${car(x)} araç tipi`); return el('li', { className: 'kind' }, el('span', { textContent: car(x) }), s); }, true), more(`Zaten kayıtlı satırlar (${r.same})`, r.sameRows, (x) => rowLine(x))].filter(Boolean),
      el('div', { className: 'go' }, r.count ? go : el('p', { textContent: 'Eklenecek yeni ürün yok.' }))); out.firstChild.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
}
