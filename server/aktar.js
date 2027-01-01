import { PARTS, partByKey, BODIES } from '../web/src/parts.js';
import { parsePrice } from '../web/src/uyum.js';
// Excel satırlarını ürüne çevirir. plan() hiçbir şey yazmaz; önizleme ve kayıt aynı planı kullanır.
const ascii = (s) => String(s ?? '').toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (c) => 'cgiosuaiu'['çğıöşüâîû'.indexOf(c)]).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const words = (s) => ascii(s).replace(/[^a-z0-9]+/g, ' ').trim();
const key = (s) => words(s).replace(/ /g, '');
const KNOWN = ['Alfa Romeo', 'Audi', 'BMW', 'Chery', 'Chevrolet', 'Citroen', 'Cupra', 'Dacia', 'Daewoo', 'DS', 'Fiat', 'Ford', 'Honda', 'Hyundai', 'Isuzu', 'Iveco', 'Jaguar', 'Jeep', 'Kia', 'Lada', 'Lancia', 'Land Rover', 'MAN', 'Mazda', 'Mercedes-Benz', 'MG', 'Mini', 'Mitsubishi', 'Nissan', 'Opel', 'Peugeot', 'Porsche', 'Renault', 'Rover', 'Saab', 'Seat', 'Skoda', 'Smart', 'Subaru', 'Suzuki', 'Tofaş', 'Toyota', 'Volkswagen', 'Volvo'];
const ALIAS = { vw: 'volkswagen', volkswagon: 'volkswagen', wolkswagen: 'volkswagen', mercedes: 'mercedesbenz', mercedez: 'mercedesbenz', citroën: 'citroen', chevy: 'chevrolet' };
const brandKey = (s) => { const k = key(s); return ALIAS[k] ?? k; };
const VAN = /\b(transporter|caddy|caravelle|multivan|crafter|lt ?\d\d|doblo|fiorino|ducato|scudo|talento|fullback|transit|tourneo|connect|courier|custom|ranger|kangoo|express|trafic|master|partner|rifter|expert|traveller|boxer|bipper|berlingo|jumper|jumpy|nemo|vito|viano|sprinter|citan|combo|vivaro|movano|zafira life|amarok|dokker|proace|hiace|hilux|navara|np300|l200|l300|canter|h ?100|h ?1|h ?350|starex|staria|bongo|k2500|porter|daily|d max)\b/;
const SUV = /\b(tiguan|touareg|t roc|t cross|taigo|tayron|duster|jogger|bigster|qashqai|juke|x trail|tucson|ix35|santa fe|kona|bayon|creta|sportage|sorento|stonic|niro|seltos|kuga|ecosport|puma|edge|captur|kadjar|koleos|austral|arkana|rafale|mokka|crossland|grandland|antara|captiva|trax|kamiq|karoq|kodiaq|yeti|arona|ateca|tarraco|formentor|terramar|rav4|c hr|chr|yaris cross|corolla cross|land cruiser|cr v|crv|hr v|hrv|zr v|cx ?\d+|asx|outlander|pajero|eclipse cross|vitara|jimny|s cross|forester|xv|renegade|compass|cherokee|wrangler|500x|aircross|evoque|range rover|discovery|freelander|defender|cayenne|macan|xc ?\d\d|tiggo ?\d?|omoda ?\d?|jaecoo ?\d?|t10x|x[1-7]|q[2-8]|g[lc][abcekls]?|glk|ml|[2345]008)\b/;
// Araç tipi: önce dosyadaki sütun, yoksa model adından tahmin
const bodyOf = (t, name) => { const x = ` ${words(t)} `, w = words(name); if (/ (suv|jip|jeep|4x4|arazi|crossover)/.test(x)) return 'suv'; if (/ (ticari|hafif ticari|minibus|kamyonet|panel ?van|van|pick ?up|kombi)/.test(x)) return 'ticari'; if (/ (oto|otomobil|binek|sedan|hatch|hatchback|hb|station|sw|coupe|cabrio)/.test(x)) return 'otomobil'; return VAN.test(w) ? 'ticari' : SUV.test(w) ? 'suv' : 'otomobil'; };
const nice = (s) => s.replace(/\s+/g, ' ').split(' ').map((w) => (/^[A-Zİ]{4,}$/.test(w) ? w[0] + w.slice(1).replace(/İ/g, 'I').toLowerCase() : w)).join(' ').slice(0, 60);

export function partOf(...texts) {
  for (const t of texts) {
    const w = ` ${words(t)} `; if (w === '  ') continue; const exact = PARTS.find((p) => words(p.name) === w.trim()); if (exact) return exact.key;
    const central = / (merkezi kilit|central lock|zentralverriegelung)/.test(w); if (central && !/ (kapi|kapisi|door) /.test(w)) return 'merkezi_kilit';
    if (/ (bagaj|trunk|tailgate|boot)|arka kapak/.test(w)) return 'bagaj_kilidi'; if (/ (kaput|hood|bonnet)/.test(w)) return 'kaput_kilidi';
    if (/ (surgulu|surgu) /.test(w) || / arka /.test(w) && / (kapi|kapisi) /.test(w) || / rear door /.test(w)) return 'arka_kapi_kilidi'; if (/ on /.test(w) && / (kapi|kapisi) /.test(w) || / front door /.test(w)) return 'on_kapi_kilidi'; if (central) return 'merkezi_kilit';
  }
  return '';
}
const NOW = new Date().getFullYear();
/** "2010-2016", "2010 ve sonrası", "05.2010 > 11.2016", "10-16" → [ilk, son]; son null: sürüyor. Okunamazsa null. */
export function parseYears(t) {
  t = String(t ?? '').trim(); if (!t) return null; const ys = [...t.matchAll(/(?<!\d)(19[5-9]\d|20\d\d)(?!\d)/g)].map((m) => Number(m[0]));
  if (!ys.length) { const m = /^'?(\d\d)\s*[-–/]\s*'?(\d\d)$/.exec(t); if (!m) return null; const [a, b] = [m[1], m[2]].map((x) => (x >= 50 ? 1900 : 2000) + Number(x)); return a <= b ? [a, b] : null; }
  if (ys.length > 1) return [Math.min(...ys), Math.max(...ys)]; const [pre, post] = t.split(String(ys[0])), y = ys[0];
  if (/^\s*([-–>→+]|\.\.|…)|sonra|devam|itibaren|günümüz|bugün/i.test(post)) return [y, null]; if (/[-–<←]\s*$/.test(pre) || /önce|kadar/i.test(post)) return [null, y]; return [y, y];
}
// Hücrede birden çok numara olabilir: "1K6 827 505 E / 5K0827505A"
export function numbers(t) {
  return [...new Set(String(t ?? '').split(/[,;/|\n\r]+/).flatMap((x) => { const w = x.trim().split(/\s+/); return w.length > 1 && w.every((y) => key(y).length >= 7 && /\d/.test(y)) ? w : [x.trim()]; }).filter((x) => key(x).length >= 3 && /\d/.test(x)).map((x) => x.toLocaleUpperCase('en').slice(0, 60)))];
}
const fit300 = (list) => { let s = ''; for (const x of list) { const n = s ? `${s}, ${x}` : x; if (n.length > 300) break; s = n; } return s; };

export function plan(db, { rows, part: fallback = '', match = 'oe', bodies = {} }) {
  const q = (s) => db.prepare(s).all(), brands = new Map(q('SELECT id, name FROM brands').map((b) => [brandKey(b.name), { ...b, gens: [] }])), byId = new Map([...brands.values()].map((b) => [b.id, b])), gens = new Map();
  for (const m of q('SELECT id, brand_id, name, series, y1, y2 FROM models')) { const g = { ...m, brand: byId.get(m.brand_id) }; g.brand.gens.push(g); gens.set(m.id, g); }
  /* kayıtlı ürünlerin numaraları */
  const idsOf = (oe, alt) => { const o = oe.map(key), a = alt.map(key); return match === 'both' ? (o.length || a.length ? (o.length ? o : ['']).flatMap((x) => (a.length ? a : ['']).map((y) => `${x}|${y}`)) : []) : match === 'alt' ? (a.length ? a.map((x) => `a${x}`) : o.map((x) => `o${x}`)) : o.length ? o.map((x) => `o${x}`) : a.map((x) => `a${x}`); };
  const saved = new Map(), plain = new Map(), fits = new Map(); for (const f of q('SELECT product_id, model_id, y1, y2 FROM fitments')) fits.set(f.product_id, [...(fits.get(f.product_id) ?? []), f]);
  for (const p of q('SELECT id, part, name, oe, alt FROM products')) {
    const o = numbers(p.oe), a = numbers(p.alt); for (const k of match === 'both' ? idsOf(o, a) : [...o.map((x) => `o${key(x)}`), ...a.map((x) => `a${key(x)}`)]) saved.set(k, p);
    if (!o.length && !a.length) for (const f of fits.get(p.id) ?? []) { const g = gens.get(f.model_id); for (const n of new Set([key(g.name), key(g.series)])) { const k = `${p.part}|${key(p.name)}|${brandKey(g.brand.name)}|${n}`; plain.set(k, [...(plain.get(k) ?? []), [p, f.y1 ?? g.y1 ?? 0, f.y2 ?? g.y2 ?? 9999]]); } }
  }
  const brandNames = new Map([...KNOWN.map((n) => [brandKey(n), n]), ...[...brands].map(([k, b]) => [k, b.name])]);
  const heads = [...new Set([...[...brandNames.values()].map(words), ...Object.keys(ALIAS)])].filter(Boolean).sort((a, b) => b.length - a.length);
  const bad = [], same = [], products = [], found = new Map(), groups = new Map(), notes = [];

  /* 1. satırlar: ürün, araç metni ve yıl */
  rows.forEach((r, i) => {
    const n = Number(r.n) || i + 1, oe = numbers(r.oe), alt = numbers(r.alt), str = (k, max) => String(r[k] ?? '').replace(/\s+/g, ' ').trim().slice(0, max), title = str('name', 120), what = [oe[0] ?? alt[0], title, str('brand', 60), str('model', 80)].filter(Boolean).join(' · ');
    const fail = (why) => bad.push({ n, what, why }); if (!what) return fail('Satır boş veya eşleşen sütunlarda bilgi yok.');
    let ids = idsOf(oe, alt), old = ids.map((k) => saved.get(k)).find(Boolean); if (old) return same.push({ n, what, name: old.name });
    const part = partOf(r.part, r.name, r.info) || (partByKey[fallback] ? fallback : ''); if (!part) return fail('Kilit türü anlaşılamadı.');
    const name = title || partByKey[part].name, universal = ['tumaraclar', 'universal', 'evrensel'].includes(key(r.model) || key(r.brand)); let cars = [];
    if (!universal) {
      let brand = str('brand', 200); if (/[,;/]/.test(brand) && new Set(brand.split(/[,;/]/).map(brandKey)).size > 1) return fail('Tek satırda birden fazla marka var. Her markayı ayrı satıra yazın.');
      const full = String(r.model ?? '').trim(); if (!full) return fail(brand ? 'Model yazmıyor.' : 'Marka ve model yazmıyor.');
      let ys = parseYears(r.years); if (!ys && (r.y1 || r.y2)) { const a = parseYears(r.y1), b = parseYears(r.y2); ys = a || b ? [a?.[0] ?? a?.[1] ?? null, b?.[1] ?? b?.[0] ?? null] : null; } if (ys && ys[0] && ys[1] && ys[0] > ys[1]) return fail('Başlangıç yılı bitiş yılından büyük.');
      if (!ys && [r.years, r.y1, r.y2].some((x) => String(x ?? '').trim())) notes.push({ n, what, why: 'Yıl okunamadı, yılsız eklenir.' });
      const whole = [...brands.values()].some((b) => b.gens.some((g) => key(g.series) === key(full) || key(g.name) === key(full)));
      for (let t of whole ? [full] : full.split(/[,;/\n\r]+/)) {
        t = t.replace(/\s+/g, ' ').trim(); const own = [...t.matchAll(/(?<!\d)(19[5-9]\d|20\d\d)(?!\d)/g)].length ? parseYears(t.replace(/^.*?(?=(?:19[5-9]\d|20\d\d))/, '')) : null; let yy = ys;
        if (own && words(t) !== String(own[0])) { t = t.replace(/[([]?\s*(\d\d?[./])?(19[5-9]\d|20\d\d)(?!\d).*$/, '').trim(); yy ??= own; }
        const w = words(t), h = heads.find((x) => w === x || w.startsWith(`${x} `)); if (h && brandKey(h) !== brandKey(brand) || h && w !== h) { brand = brandNames.get(brandKey(h)) ?? brand; t = t.split(/[\s-]+/).slice(h.split(' ').length).join(' '); }
        if (!key(t)) continue; if (!brand) return fail('Marka yazmıyor.'); cars.push({ brand, text: t.slice(0, 60), ys: yy, body: str('body', 60) });
      }
      if (!cars.length) return fail('Model yazmıyor.');
    }
    if (!ids.length) { // numarasız satır: aynı ad, aynı araç ve çakışan yıl "aynı ürün" sayılır
      ids = universal ? [`${part}|${key(name)}|*`] : cars.map((c) => `${part}|${key(name)}|${brandKey(c.brand)}|${key(c.text)}`); const c = cars[0];
      old = ids.flatMap((k) => plain.get(k) ?? []).find(([, a, b]) => !c?.ys || ((c.ys[0] ?? 0) <= b && a <= (c.ys[1] ?? 9999))); if (old) return same.push({ n, what, name: old[0].name });
    }
    let price = null; if (r.price !== '' && r.price != null) { if (typeof r.price === 'number') price = Math.round(r.price * 100) / 100; else if (/[€$£]|eur|usd|gbp/i.test(r.price)) notes.push({ n, what, why: 'Fiyat TL değil, boş bırakılır.' }); else try { price = parsePrice(r.price); } catch { notes.push({ n, what, why: 'Fiyat okunamadı, boş bırakılır.' }); } if (price != null && !(price >= 0 && price < 1e8)) price = null; }
    const g = ids.map((k) => found.get(k)).find(Boolean);
    if (g) { // dosyada aynı ürün: araçları tek üründe toplanır
      if ((price != null && g.price != null && price !== g.price) || (alt.length && g.alt.length && !alt.some((x) => g.alt.some((y) => key(x) === key(y))))) notes.push({ n, what, why: `${g.n}. satırla aynı ürün sayıldı ama fiyatı veya yan sanayi numarası farklı. ${g.n}. satırdaki fiyat kalır.` });
      for (const [from, to] of [[oe, g.oe], [alt, g.alt]]) for (const x of from) if (!to.some((y) => key(y) === key(x))) to.push(x); g.price ??= price; g.cars.push(...cars.map((c) => ({ ...c, type: str('type', 60) }))); g.rows.push(n); for (const k of ids) found.set(k, g); return;
    }
    const p = { n, rows: [n], part, name, oe, alt, price, maker: str('maker', 60), info: str('info', 600), universal: universal ? 1 : 0, cars: cars.map((c) => ({ ...c, type: str('type', 60) })) };
    products.push(p); for (const k of ids) found.set(k, p);
  });

  /* 2. araçlar: kayıtlı kasalara bağla, olmayanı aç */
  const fresh = { brands: [], models: [] }, make = (b, name, series, y1, y2, hint) => { const g = { id: null, name, series, y1, y2, brand: b, key: [b.name, name, y1, y2].join('|') }; g.body = Object.hasOwn(BODIES, bodies[g.key]) ? bodies[g.key] : bodyOf(hint, `${name} ${series}`); b.gens.push(g); fresh.models.push(g); return g; };
  for (const p of products) for (const c of p.cars) { const bk = brandKey(c.brand); if (!brands.has(bk)) { const b = { id: null, name: (brandNames.get(bk) ?? nice(c.brand)).slice(0, 60), gens: [] }; brands.set(bk, b); fresh.brands.push(b); } c.b = brands.get(bk); const k = `${bk}|${key(c.text)}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
  for (const list of [...groups.values()].sort((a, b) => words(a[0].text).split(' ').length - words(b[0].text).split(' ').length)) {
    const { b, text } = list[0], hint = list.find((c) => c.body)?.body, k = key(text), w = words(text), spans = list.map((c) => c.ys).filter(Boolean), starts = (n) => w.startsWith(`${words(n)} `);
    const exact = b.gens.find((g) => key(g.name) === k && key(g.series) !== k), longer = !exact && b.gens.filter((g) => key(g.name) !== key(g.series) && starts(g.name)).sort((x, y) => y.name.length - x.name.length)[0];
    const fitOn = (c, g, type) => { let y1 = null, y2 = null, sure = 1; if (c.ys) { const lo = Math.max(c.ys[0] ?? 0, g.y1 ?? 0), hi = Math.min(c.ys[1] ?? 9999, g.y2 ?? 9999); if (lo > hi) sure = 0; else { y1 = lo && lo !== g.y1 ? lo : null; y2 = hi < 9999 && hi !== g.y2 ? hi : null; } } (c.fits ??= []).push({ g, y1, y2, sure, variant: [type, c.type].filter(Boolean).join(', ').slice(0, 60) }); };
    if (exact || longer) { const g = exact || longer, rest = exact ? '' : text.split(/\s+/).slice(words(g.name).split(' ').length).join(' '); for (const c of list) fitOn(c, g, rest); continue; }
    let set = b.gens.filter((g) => key(g.series) === k);
    if (!set.length) { const s = b.gens.map((g) => g.series).filter(starts).sort((x, y) => y.length - x.length)[0], lo = spans.map((x) => x[0]), hi = spans.map((x) => x[1]); set = [make(b, nice(text), s ?? nice(text), spans.length && lo.every(Boolean) ? Math.min(...lo) : null, spans.length && hi.every(Boolean) ? Math.max(...hi) : null, hint)]; } else if (spans.length && set.every((g) => g.y1)) {
      const gaps = new Set(), known = [...set]; for (const [a, z] of spans) for (let y = a ?? z; y <= Math.max(z ?? NOW, a ?? 0); y++) if (!known.some((g) => g.y1 <= y && y <= (g.y2 ?? 9999))) gaps.add(y);
      const ys = [...gaps].sort((x, y) => x - y); for (let i = 0; i < ys.length;) { let j = i; while (ys[j + 1] === ys[j] + 1) j++; set.push(make(b, set[0].series, set[0].series, ys[i], ys[j] >= NOW && spans.some((x) => x[1] === null) ? null : ys[j], hint)); i = j + 1; }
    }
    for (const c of list) { const on = c.ys ? set.filter((g) => Math.max(c.ys[0] ?? 0, g.y1 ?? 0) <= Math.min(c.ys[1] ?? 9999, g.y2 ?? 9999)) : set; for (const g of on) fitOn(c, g, ''); if (!c.ys && set.length > 1) for (const f of c.fits) f.sure = 0; }
  }
  for (const p of products) { const seen = new Set(); p.fits = p.cars.flatMap((c) => c.fits ?? []).filter((f) => { const k = [f.g.brand.name, f.g.name, f.g.y1, f.y1, f.y2, f.variant].join('|'); return !seen.has(k) && seen.add(k); }).slice(0, 500); }
  return { products, same, bad, notes, fresh };
}

export function save(db, { products, fresh }) {
  const id = Date.now(), run = (s, ...v) => Number(db.prepare(s).run(...v).lastInsertRowid);
  for (const b of fresh.brands) b.id = run('INSERT INTO brands (name, import_id) VALUES (?, ?)', b.name, id);
  for (const g of fresh.models) g.id = run('INSERT INTO models (brand_id, name, series, y1, y2, body, import_id) VALUES (?, ?, ?, ?, ?, ?, ?)', g.brand.id, g.name, g.series, g.y1, g.y2, g.body, id);
  for (const p of products) {
    const pid = run('INSERT INTO products (part, name, maker, info, price, oe, alt, universal, listed, import_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)', p.part, p.name, p.maker, p.info, p.price, fit300(p.oe), fit300(p.alt), p.universal, id);
    for (const f of p.fits) run('INSERT INTO fitments (product_id, model_id, y1, y2, variant, sure) VALUES (?, ?, ?, ?, ?, ?)', pid, f.g.id, f.y1, f.y2, f.variant, f.sure);
  }
  return id;
}
// Aktarımla gelen ürünler silinir; aktarımın açtığı marka ve modeller başka ürün bağlanmadıysa kalkar
export function undo(db, id) {
  const n = db.prepare('DELETE FROM products WHERE import_id = ?').run(id).changes;
  db.prepare('DELETE FROM models WHERE import_id = ? AND NOT EXISTS (SELECT 1 FROM fitments WHERE model_id = models.id)').run(id);
  db.prepare('DELETE FROM brands WHERE import_id = ? AND NOT EXISTS (SELECT 1 FROM models WHERE brand_id = brands.id)').run(id); return Number(n);
}
