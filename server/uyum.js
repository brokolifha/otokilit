import { KATALOG } from './katalog.js';
// Kasalar: [marka, kasa adı, sitede seçilen model, ilk yıl, son yıl (boş: sürüyor), eski adları]
const GEN = `
Volkswagen|Golf 4|Golf|1997|2006
Volkswagen|Golf 5|Golf|2003|2009
Volkswagen|Golf 6|Golf|2008|2013
Volkswagen|Golf 7|Golf|2012|2020
Volkswagen|Golf Plus|Golf Plus|2005|2014
Volkswagen|Polo 9N|Polo|2001|2009
Volkswagen|Polo 6R|Polo|2009|2017
Volkswagen|Passat B5|Passat|1996|2005
Volkswagen|Passat B6|Passat|2005|2010
Volkswagen|Passat B7|Passat|2010|2015
Volkswagen|Bora|Bora|1998|2005
Volkswagen|Jetta 4|Jetta|1998|2005
Volkswagen|Jetta 5|Jetta|2005|2010
Volkswagen|Jetta 6|Jetta|2010|2018
Volkswagen|Tiguan 1|Tiguan|2007|2016|Tiguan
Volkswagen|Touran 1|Touran|2003|2015|Touran
Volkswagen|Touareg 1 (7L)|Touareg|2002|2010|Touareg
Volkswagen|Touareg 2 (7P)|Touareg|2010|2018
Volkswagen|Sharan 2 (7N)|Sharan|2010|2022|Sharan
Volkswagen|CC|CC|2008|2017
Volkswagen|Scirocco 3|Scirocco|2008|2017|Scirocco
Volkswagen|Eos|Eos|2006|2015
Volkswagen|New Beetle|Beetle|1997|2010
Volkswagen|Beetle (5C)|Beetle|2011|2019|Beetle
Volkswagen|Phaeton|Phaeton|2002|2016
Volkswagen|Amarok 1|Amarok|2010|2022
Volkswagen|Caddy 3|Caddy|2003|2015|Caddy
Volkswagen|Transporter T3|Transporter / Caravelle|1979|1992
Volkswagen|Transporter T4|Transporter / Caravelle|1990|2003
Volkswagen|Transporter T5|Transporter / Caravelle|2003|2015
Volkswagen|Transporter T6|Transporter / Caravelle|2015|
Audi|A1 (8X)|A1|2010|2018|A1
Audi|A3 8P|A3|2003|2013|A3
Audi|A4 B6|A4|2000|2004
Audi|A4 B7|A4|2004|2008
Audi|A4 B8|A4|2007|2015|A4
Audi|A5 (8T)|A5|2007|2016|A5
Audi|A6 C5|A6|1997|2004
Audi|A6 C6|A6|2004|2011|A6
Audi|A6 C7|A6|2011|2018
Audi|A7 (4G)|A7|2010|2018|A7
Audi|A8 D3|A8|2002|2010|A8
Audi|A8 D4|A8|2010|2017
Audi|Q3 (8U)|Q3|2011|2018|Q3
Audi|Q5 (8R)|Q5|2008|2017|Q5
Audi|Q7 (4L)|Q7|2005|2015|Q7
Audi|TT 8N|TT|1998|2006|TT
Audi|TT 8J|TT|2006|2014
Skoda|Octavia 2|Octavia|2004|2013
Skoda|Fabia 1|Fabia|1999|2007
Skoda|Fabia 2|Fabia|2006|2014
Skoda|Roomster|Roomster|2006|2015
Skoda|Superb 2|Superb|2008|2015|Superb
Seat|Ibiza 6L|Ibiza|2002|2009|Ibiza
Seat|Leon 2|Leon|2005|2012
Seat|Altea|Altea|2004|2015
Seat|Toledo 3|Toledo|2004|2009`.trim().split('\n').map((l) => { const [brand, name, series, y1, y2, old] = l.split('|'); return { brand, name, series, y1: Number(y1), y2: y2 ? Number(y2) : null, old: old || name }; });
// Başlangıç verisindeki örnek araçlar: [marka, eski ad, eski yıl yazısı, yeni ad, model]
const SAMPLES = [['Volkswagen', 'Golf', '2020 ve sonrası', 'Golf 8', 'Golf'], ['Volkswagen', 'Passat', '2015–2022', 'Passat B8', 'Passat'], ['Volkswagen', 'Polo', '2018 ve sonrası', 'Polo AW', 'Polo']];

// Ürün sırasıyla araştırılan uyumluluk. "Kasa yıllar [tip] ?": "?" kaynaklarca doğrulanmadı, sitede "teyit gerekir" yazar.
// Yıl yoksa kasanın bütün yılları. Parça kataloğu 2015 model yılında bittiği için sonrası "?" ile ayrılır.
const V = 'Volkswagen', A = 'Audi', S = 'Skoda', E = 'Seat';
export const UYUM = [
  /* 01 1J5827505D */ [[V, 'Bora 2001-2005; Bora 1998-2000 ?; Jetta 4 2001-2005; Jetta 4 1998-2000 ?; Polo 9N 2003-2009 [Sedan] ?; Passat B5 ?']],
  /* 02 6Q6827505E */ [[V, 'Polo 9N [Hatchback]'], [E, 'Ibiza 6L ?']],
  /* 03 7E5827505A */ [[V, 'Transporter T5; Transporter T6 ?']],
  /* 04 5M0827505E… */ [[V, 'Polo 6R 2009-2015; Polo 6R 2016-2017 ?; Tiguan 1 2007-2015; Tiguan 1 2016-2016 ?; Golf Plus 2009-2014; Golf 6 [Variant / station]; Golf 7 2012-2015; Golf 7 2016-2020 ?; Beetle (5C) 2011-2015; Beetle (5C) 2016-2019 ?'], [E, 'Altea 2011-2015']],
  /* 05 1K6827505E… */ [[V, 'Golf 6 [Hatchback]; Golf 5 ?; Touran 1 2011-2015; Touran 1 2003-2010 ?; Passat B6 2009-2010 [Variant / station]; Passat B6 2005-2008 [Variant / station] ?; Passat B7 [Variant / station]']],
  /* 06 4F5827505D */ [[A, 'A4 B7 [Sedan]; A4 B8 [Sedan]; A5 (8T) [Coupe / Cabrio]; A5 (8T) [Sportback] ?; A6 C6 [Sedan]; A8 D3'], [V, 'Jetta 5; Passat B6 [Sedan]; Passat B7 [Sedan]; CC; Eos']],
  /* 07 7P0827505G */ [[V, 'Touareg 2 (7P) 2010-2015; Touareg 2 (7P) 2016-2018 ?; Sharan 2 (7N) 2010-2015; Sharan 2 (7N) 2016-2022 ?']],
  /* 08 1Z5827501D */ [[S, 'Octavia 2']],
  /* 09 5J0827501  */ [[S, 'Fabia 2; Roomster']],
  /* 10 8P4827505C */ [[A, 'A3 8P 2003-2008 [5 kapı / Sportback]; A4 B7 [Avant / station]; A6 C6 2004-2008 [Avant / station]; Q7 (4L) 2005-2009; TT 8J']],
  /* 11 8P3827505  */ [[A, 'A3 8P [3 kapı]']],
  /* 12 5C6827505C */ [[V, 'Jetta 6 2010-2015; Jetta 6 2016-2018 ?']],
  /* 13 8K9827505A */ [[A, 'A3 8P 2009-2013 [5 kapı / Sportback]; A4 B8 [Avant / station]; A5 (8T) [Sportback] ?; A6 C6 2009-2011 [Avant / station]; A6 C7 2011-2015 [Avant / station]; A6 C7 2016-2018 [Avant / station] ?; A7 (4G) 2010-2015; A7 (4G) 2016-2018 ?; Q3 (8U) 2011-2015; Q3 (8U) 2016-2018 ?; Q5 (8R) 2008-2012; Q5 (8R) 2013-2017 ?']],
  /* 14 3B1837015A */ [[V, 'Passat B5 1996-2002; Golf 4 1997-2001; Bora 1998-2001; Jetta 4 1998-2001; New Beetle']],
  /* 15 3B1837015AT */ [[V, 'Golf 5 2006-2009; Golf 5 2003-2005 ?; Golf Plus 2008-2009; Jetta 5; New Beetle 2006-2010 [Cabrio]; Transporter T5 2003-2010']],
  /* 16 4E1837015  */ [[A, 'A8 D3 2002-2007; A3 8P 2003-2007']],
  /* 17 7D0959781A */ [[V, 'Transporter T4; Transporter T3 1985-1992; Transporter T3 1979-1984 ?']],
  /* 18 3B0959781C */ [[V, 'New Beetle; Golf 4; Bora; Jetta 4; Passat B5 1996-2000; Passat B5 2001-2005 ?; Polo 9N; Touareg 1 (7L)']],
  /* 19 3D1837015  */ [[V, 'Jetta 5; Phaeton 2002-2007; Touareg 1 (7L) 2004-2005; Touareg 1 (7L) 2002-2003 ?; Golf 5 ?; Touran 1 ?; Caddy 3 ?'], [S, 'Octavia 2 ?']],
  /* 20 5K1837015  */ [[V, 'Golf 6 2008-2011; Golf 6 2012-2013 ?; Polo 6R 2009-2012; Polo 6R 2013-2017 ?; Beetle (5C) ?']],
  /* 21 5N1837015A */ [[V, 'Tiguan 1 2007-2011; Tiguan 1 2012-2016 ?; CC 2008-2012; CC 2013-2017 ?; Scirocco 3 2008-2014; Scirocco 3 2015-2017 ?; Amarok 1 2010-2012'], [S, 'Superb 2 ?; Fabia 2 ?']],
  /* 22 3B1837015AN */ [[V, 'Polo 9N; Caddy 3 2003-2011; Transporter T5']],
  /* 23 3B1837015AQ */ [[V, 'Polo 9N; Transporter T5; New Beetle 2003-2010 [Cabrio]'], [S, 'Fabia 1'], [E, 'Ibiza 6L']],
  /* 24 3B1837015AS */ [[V, 'Golf 4 1997-2001; Golf 4 2002-2006 ?; Bora; Jetta 4; New Beetle 2002-2010; Passat B5 2003-2005']],
  /* 25 4B1837015A */ [[A, 'A6 C5']],
  /* 26 3C1837015A */ [[V, 'Passat B6; Passat B7; Tiguan 1 2007-2011']],
  /* 27 4F1837015  */ [[A, 'A6 C6; A3 8P; A8 D3; A4 B7']],
  /* 28 8J1837015C */ [[A, 'A1 (8X) 2010-2015; A1 (8X) 2016-2018 ?; A4 B8; A5 (8T) 2007-2015; A5 (8T) 2016-2016 ?; A6 C7 2011-2015; A6 C7 2016-2018 ?; A7 (4G) 2010-2015; A7 (4G) 2016-2018 ?; A8 D4 2010-2015; A8 D4 2016-2017 ?; Q3 (8U) 2011-2015; Q3 (8U) 2016-2018 ?; Q5 (8R) 2008-2015; Q5 (8R) 2016-2017 ?; Q7 (4L) 2010-2015; TT 8J']],
  /* 29 8N1837015B */ [[A, 'TT 8N']],
  /* 30 1P1837015  */ [[E, 'Leon 2; Altea; Toledo 3'], [V, 'Eos']],
  /* 31 8E1837015D */ [[A, 'A4 B6 ?; A4 B7 ?']],
  /* 32 8J1837015A */ [[V, 'Touareg 2 (7P) 2010-2015; Touareg 2 (7P) 2016-2018 ?']],
  /* 33 5J1837015  */ [[S, 'Fabia 2 2006-2010; Fabia 2 2011-2014 ?; Roomster 2006-2010; Roomster 2011-2015 ?']],
  /* 34 1J6827505  */ [[V, 'Golf 4']],
].map((groups) => groups.flatMap(([brand, list]) => list.split('; ').map((t) => {
  const m = /^(.+?)(?: (\d{4})-(\d{4}))?(?: \[(.+?)\])?( \?)?$/.exec(t), gen = GEN.find((g) => g.brand === brand && g.name === m[1]);
  if (!gen) throw new Error(`Kasa bulunamadı: ${brand} ${m[1]}`);
  const y1 = m[2] ? Number(m[2]) : null, y2 = m[3] ? Number(m[3]) : null;
  return { gen, y1: y1 === gen.y1 ? null : y1, y2: y2 === gen.y2 ? null : y2, variant: m[4] ?? '', sure: m[5] ? 0 : 1 };
})));
const suv = /Tiguan|Touareg|^Q\d/, van = /Transporter|Caddy|Amarok/;

// Sürüm 4: serbest yıl yazısı sayıya döner, ürün-araç bağı yıl ve tip taşır, katalog araştırmaya göre yenilenir.
// Panelden değiştirilmiş katalog ürünlerinin araçları olduğu gibi kalır; ad, fiyat ve görünürlüğe hiç dokunulmaz.
export function toV4(db) {
  const q = (s) => db.prepare(s);
  db.exec(`
    ALTER TABLE models ADD COLUMN series TEXT NOT NULL DEFAULT ''; ALTER TABLE models ADD COLUMN y1 INTEGER; ALTER TABLE models ADD COLUMN y2 INTEGER;
    CREATE TABLE fitments (id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE, model_id INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
      y1 INTEGER, y2 INTEGER, variant TEXT NOT NULL DEFAULT '', sure INTEGER NOT NULL DEFAULT 1); -- yıl boşsa kasanın yılı geçerli
    CREATE INDEX fitments_product ON fitments(product_id); CREATE INDEX fitments_model ON fitments(model_id);`);
  const brandId = (n) => q('SELECT id FROM brands WHERE name = ?').get(n)?.id ?? q('INSERT INTO brands (name) VALUES (?)').run(n).lastInsertRowid;
  const find = (b, n) => q('SELECT id FROM models WHERE brand_id = ? AND name = ? ORDER BY id').get(b, n)?.id;
  const linksOf = (id) => q('SELECT b.name b, m.name m FROM product_models pm JOIN models m ON m.id = pm.model_id JOIN brands b ON b.id = m.brand_id WHERE pm.product_id = ?').all(id).map((r) => `${r.b}:${r.m}`).sort().join();
  const plan = [], emptied = new Set();
  KATALOG.forEach(([part, , fits, oe, , cars], i) => {
    const p = q('SELECT id, part, fits, universal FROM products WHERE image = ? AND oe = ?').get(`/urunler/${String(i + 1).padStart(2, '0')}.webp`, oe); if (!p || p.universal || p.part !== part) return;
    if (linksOf(p.id) !== cars.split(';').flatMap((g) => { const [b, ms] = g.split(':'); return ms.split(',').map((m) => `${b}:${m}`); }).sort().join()) return;
    for (const r of q('SELECT model_id FROM product_models WHERE product_id = ?').all(p.id)) emptied.add(r.model_id);
    q('DELETE FROM product_models WHERE product_id = ?').run(p.id); plan.push([p.id, UYUM[i]]);
    if (p.fits === fits) q("UPDATE products SET fits = '' WHERE id = ?").run(p.id); // site metni uyum listesinden yazar
    if (i === 17) q("UPDATE products SET part = 'bagaj_kilidi' WHERE id = ?").run(p.id); // 3B0959781C bagaj kapağı motorudur
    if (i === 16) q("UPDATE products SET oe = replace(oe, '701975783', '701959781') WHERE id = ?").run(p.id);
  });
  q('INSERT INTO fitments (product_id, model_id) SELECT product_id, model_id FROM product_models').run(); db.exec('DROP TABLE product_models');
  for (const [brand, name, years, to, series] of SAMPLES) {
    const b = brandId(brand), id = q('SELECT id FROM models WHERE brand_id = ? AND name = ? AND years = ?').get(b, name, years)?.id; if (!id) continue;
    const twin = find(b, to); if (twin && !q('SELECT 1 FROM fitments WHERE model_id = ?').get(twin)) q('DELETE FROM models WHERE id = ?').run(twin);
    q('UPDATE models SET name = ?, series = ? WHERE id = ?').run(to, series, id);
  }
  for (const m of q("SELECT id, name, years FROM models WHERE years <> ''").all()) {
    const r = /^((?:19|20)\d\d)\s*(?:[-–—]\s*((?:19|20)\d\d)?|ve sonrası|\+)?$/i.exec(m.years.trim()), two = r && (r[2] ? Number(r[2]) : /^\d+$/.test(m.years.trim()) ? Number(r[1]) : null);
    if (r && (two === null || two >= Number(r[1]))) q('UPDATE models SET y1 = ?, y2 = ? WHERE id = ?').run(Number(r[1]), two, m.id); else q('UPDATE models SET name = ? WHERE id = ?').run(`${m.name} (${m.years})`.slice(0, 60), m.id);
  }
  // Panelden başka ürün bağlanmış eski model kaydı ("A4" gibi) bölünmez, adı ve ürünleriyle kalır
  const used = (id) => q('SELECT 1 FROM fitments WHERE model_id = ?').get(id), ids = new Map();
  const genId = (g) => {
    if (ids.has(g)) return ids.get(g); const b = brandId(g.brand); let id = find(b, g.name);
    if (!id) { const old = g.old !== g.name && find(b, g.old); id = old && emptied.has(old) && !used(old) ? old : q('INSERT INTO models (brand_id, name, body) VALUES (?, ?, ?)').run(b, g.name, suv.test(g.name) ? 'suv' : van.test(g.name) ? 'ticari' : 'otomobil').lastInsertRowid; }
    q("UPDATE models SET name = ?, series = ?, y1 = coalesce(y1, ?), y2 = CASE WHEN y1 IS NULL THEN ? ELSE y2 END WHERE id = ?").run(g.name, g.series, g.y1, g.y2, id); ids.set(g, id); return id;
  };
  for (const [pid, list] of plan) for (const f of list) q('INSERT INTO fitments (product_id, model_id, y1, y2, variant, sure) VALUES (?, ?, ?, ?, ?, ?)').run(pid, genId(f.gen), f.y1, f.y2, f.variant, f.sure);
  for (const id of emptied) if (!used(id)) q('DELETE FROM models WHERE id = ?').run(id);
  db.exec("UPDATE models SET series = name WHERE series = ''; ALTER TABLE models DROP COLUMN years");
}
