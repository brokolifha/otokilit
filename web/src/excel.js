// .xlsx ve .csv okuyucu: tarayıcının kendi araçlarını kullanır, dışarıdan kütüphane almaz. Dosya bilgisayardan çıkmadan burada okunur.
// Sonuç: [{ name, rows: [[hücre, …], …] }]. Hücre metin veya sayıdır; tarih gg.aa.yyyy metnine döner.
const MAX = 15e6, MAX_XML = 250e6;
const num = (s) => { let n = 0; for (const c of s) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
const all = (node, tag) => [...node.getElementsByTagNameNS('*', tag)];
const xml = (t) => { const d = new DOMParser().parseFromString(t, 'application/xml'); if (d.getElementsByTagName('parsererror').length) throw new Error('Excel dosyası bozuk görünüyor. Excel’de açıp yeniden kaydedin.'); return d; };

function unzip(buf) {
  const v = new DataView(buf), files = new Map(); let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Excel dosyası bozuk görünüyor. Excel’de açıp yeniden kaydedin.');
  let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i--;) {
    const len = v.getUint16(p + 28, true), name = new TextDecoder().decode(new Uint8Array(buf, p + 46, len)), at = v.getUint32(p + 42, true);
    files.set(name.replace(/^\//, ''), { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), real: v.getUint32(p + 24, true), from: at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true) });
    p += 46 + len + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async (name) => {
    const f = files.get(name); if (!f) return null; if (f.real > MAX_XML) throw new Error('Bu Excel dosyası çok büyük. Daha küçük parçalara bölün.'); const raw = new Uint8Array(buf, f.from, f.size);
    return f.method ? new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : new TextDecoder().decode(raw);
  };
}

async function xlsx(buf) {
  const read = unzip(buf), book = await read('xl/workbook.xml'); if (!book) throw new Error('Bu dosya bir Excel tablosu değil.');
  const doc = xml(book), rels = new Map(all(xml(await read('xl/_rels/workbook.xml.rels')), 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target')]));
  const textOf = (n) => all(n, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('');
  const shared = await read('xl/sharedStrings.xml'), strings = shared ? all(xml(shared), 'si').map(textOf) : [], styles = await read('xl/styles.xml'), kinds = [];
  if (styles) {
    const s = xml(styles), custom = new Map(all(s, 'numFmt').map((f) => [f.getAttribute('numFmtId'), f.getAttribute('formatCode')]));
    for (const x of all(all(s, 'cellXfs')[0] ?? s, 'xf')) { const id = x.getAttribute('numFmtId'), code = custom.get(id) ?? '', bare = code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''); kinds.push((+id >= 14 && +id <= 17) || +id === 22 || /[yd]/i.test(bare) ? 'date' : /€|EUR/.test(code) ? '€' : /\$(?!-)(?=[^\]]*[\]"])|USD/.test(code.replace(/\[\$-?[^\]$]*\]/g, (m) => (/\[\$(\$|USD)/.test(m) ? 'USD' : ''))) ? '$' : /^0+$/.test(code) ? code.length : ''); }
  }
  const from1904 = ['1', 'true'].includes(all(doc, 'workbookPr')[0]?.getAttribute('date1904')), out = [];
  for (const sh of all(doc, 'sheet')) {
    if ((sh.getAttribute('state') ?? 'visible') !== 'visible') continue;
    const id = sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ?? sh.getAttribute('r:id'), to = rels.get(id) ?? ''; const src = await read(to.startsWith('/') ? to.slice(1) : `xl/${to}`); if (!src) continue;
    const d = xml(src), rows = []; let r = -1;
    for (const row of all(d, 'row')) {
      r = row.hasAttribute('r') ? row.getAttribute('r') - 1 : r + 1; if (r > 50000) break; const line = rows[r] = []; let c = -1;
      for (const cell of row.children) {
        if (cell.localName !== 'c') continue; const ref = cell.getAttribute('r'); c = ref ? num(ref.replace(/\d/g, '')) : c + 1; if (c > 200) break;
        const t = cell.getAttribute('t'), val = all(cell, 'v')[0]?.textContent ?? ''; let x = t === 's' ? strings[val] ?? '' : t === 'inlineStr' ? textOf(cell) : t === 'e' ? '' : val;
        if (!t || t === 'n') { const n = Number(val), k = kinds[cell.getAttribute('s')] ?? ''; if (val === '') x = ''; else if (k === 'date' && n >= 1) { const day = new Date(Date.UTC(from1904 ? 1904 : 1899, from1904 ? 0 : 11, from1904 ? 1 : 30) + Math.floor(n) * 864e5); x = [day.getUTCDate(), day.getUTCMonth() + 1, day.getUTCFullYear()].map((q) => String(q).padStart(2, '0')).join('.'); } else x = k === '€' || k === '$' ? `${n} ${k}` : typeof k === 'number' ? val.padStart(k, '0') : n; }
        line[c] = typeof x === 'string' ? x.trim() : x;
      }
    }
    // Alt alta birleştirilmiş hücreler (marka gibi) her satırda okunur
    for (const m of all(d, 'mergeCell')) { const [a, b] = m.getAttribute('ref').split(':'); if (!b) continue; const c = num(a.replace(/\d/g, '')), r1 = a.replace(/\D/g, '') - 1, r2 = Math.min(b.replace(/\D/g, '') - 1, rows.length - 1); for (let i = r1 + 1; i <= r2; i++) if (rows[i]) rows[i][c] = rows[r1]?.[c] ?? ''; }
    out.push({ name: sh.getAttribute('name'), rows });
  }
  return out;
}

function csv(buf) {
  let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { t = new TextDecoder('windows-1254').decode(buf); } // Türkçe Excel'in CSV kaydı
  const first = t.slice(0, 5000), sep = [';', '\t', ','].map((s) => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0], rows = [[]]; let cell = '', quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) { if (c !== '"') cell += c; else if (t[i + 1] === '"') { cell += c; i++; } else quoted = false; } else if (c === '"' && !cell) quoted = true;
    else if (c === sep || c === '\n') { rows.at(-1).push(cell.trim()); cell = ''; if (c === '\n') rows.push([]); } else cell += c;
  }
  rows.at(-1).push(cell.trim()); return [{ name: 'CSV', rows }];
}

export async function readTable(file) {
  if (file.size > MAX) throw new Error('Dosya çok büyük. En fazla 15 MB olabilir.');
  const buf = await file.arrayBuffer(), b = new Uint8Array(buf, 0, Math.min(8, buf.byteLength)), is = (...x) => x.every((v, i) => b[i] === v);
  if (is(0xd0, 0xcf, 0x11, 0xe0)) throw new Error('Bu, eski Excel biçiminde (.xls) veya şifreli bir dosya. Excel’de açıp "Farklı Kaydet" ile "Excel Çalışma Kitabı (.xlsx)" olarak kaydedin, sonra onu yükleyin.');
  const sheets = (is(0x50, 0x4b) ? await xlsx(buf) : csv(buf)).map((s) => ({ ...s, rows: Array.from(s.rows, (r) => Array.from(r ?? [], (c) => c ?? '')) })).filter((s) => s.rows.some((r) => r.some((c) => c !== '')));
  if (!sheets.length) throw new Error('Dosyada dolu satır bulunamadı.'); return sheets;
}
