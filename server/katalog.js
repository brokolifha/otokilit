// otokilit.net'teki 34 ürün. Araç eşleşmeleri ürün adlarından ve OE numaralarından çıkarıldı; panelden değiştirilebilir.
// [parça, ad, "uyumlu araçlar" yazısı, OE numaraları, açıklama, bağlı modeller]
const B = 'bagaj_kilidi', K = 'on_kapi_kilidi', act = 'Bagaj kilit aktüatörü', door = 'Ön kapı kilit aktüatörü';
export const KATALOG = [
  [B, act, 'VW Jetta 4, Bora, Passat B5, Polo', '1J5827505D', '', 'Volkswagen:Jetta 4,Bora,Passat B5,Polo 9N'],
  [B, 'Bagaj kilit mekanizması', 'VW Polo 9N', '6Q6827505E, 3B9827505C, 1J9827505, 6L6827505A', '', 'Volkswagen:Polo 9N'],
  [B, 'Bagaj kilit mekanizması', 'VW Transporter T5, T6, Multivan', '7E5827505A', '', 'Volkswagen:Transporter T5,Transporter T6'],
  [B, act, 'VW Polo 6R, Jetta, Tiguan', '5M0827505E, 6R0827505B, 1P0827505D, 5P0827505F, 5P5827505B, 5ND827505, 5P8827505B, 5G6827505', '', 'Volkswagen:Polo 6R,Jetta 4,Tiguan'],
  [B, act, 'VW Golf 5, Golf 6, Touran, Passat', '1K6827505E, 5K0827505A, 1T0827505H', '', 'Volkswagen:Golf 5,Golf 6,Touran,Passat B6'],
  [B, act, 'Audi A4, A5, A6, A8, VW Jetta 5, Passat B6', '4F5827505D, 4E0827505C', '', 'Audi:A4,A5,A6,A8;Volkswagen:Jetta 5,Passat B6'],
  [B, 'Bagaj kilit motoru', 'VW Touareg, Sharan (2011–2016)', '7P0827505G', '', 'Volkswagen:Touareg,Sharan'],
  [B, act, 'Skoda Octavia 2 (2004–2012)', '1Z5827501D', '', 'Skoda:Octavia 2'],
  [B, act, 'Skoda Fabia 2, Roomster (2006–2015)', '5J0827501A, 5J0827501B, 5J0827501C, 5J0827501D', '', 'Skoda:Fabia 2,Roomster'],
  [B, 'Bagaj kilit mekanizması', 'Audi A3 8P, A4 B7, A6 C6 Avant, Q7', '8P4827505C, 8P4827505D', '', 'Audi:A3,A4,A6,Q7'],
  [B, 'Bagaj kilit mekanizması', 'Audi A3 8P', '8P3827505', '', 'Audi:A3'],
  [B, act, 'VW Jetta 6 Sedan', '5C6827505C', '', 'Volkswagen:Jetta 6'],
  [B, 'Bagaj kilit mekanizması', 'Audi A3, A4, A5, A6, A7, Q3, Q5', '8K9827505A, 8R0827505A, 4H0827505', '', 'Audi:A3,A4,A5,A6,A7,Q3,Q5'],
  [K, 'Kapı kilidi', 'VW Passat B5, Golf 4', '3B1837015A, 6X1837013H', '12 volt', 'Volkswagen:Passat B5,Golf 4'],
  [K, 'Ön sol kapı kilidi', 'VW Jetta, Golf GTI, Beetle', '3B1837015AT, 3B1837015P', '', 'Volkswagen:Jetta 4,Golf 4,Beetle'],
  [K, 'Ön sol kapı kilidi', 'Audi A3, A8', '4E1837015A, 4E1837015', '', 'Audi:A3,A8'],
  [K, 'Merkezi kilit motoru', 'VW Transporter ve Caravelle T3, T4', '7D0959781A, 701975783, 255959781, 255959783A', '', 'Volkswagen:Transporter T3,Transporter T4'],
  [K, 'Merkezi kilit motoru', 'VW Beetle, Polo, Touareg, Golf, Passat', '3B0959781C, 3B5827061B, 7L6959781', '', 'Volkswagen:Beetle,Polo 9N,Touareg,Golf 4,Passat B5'],
  [K, door, 'VW Golf 5, Touareg, Touran, Caddy, Skoda Octavia', '3D1837015A, 3D1837015', 'Ön sol, 12 volt', 'Volkswagen:Golf 5,Touareg,Touran,Caddy;Skoda:Octavia 2'],
  [K, door, 'VW Golf 6, Beetle (2013–2015)', '5K1837015, 6RD837015A, 5ED837015B', 'Ön sol, 12 volt', 'Volkswagen:Golf 6,Beetle'],
  [K, door, 'VW Tiguan, CC, Scirocco, Skoda Superb, Fabia', '5N1837015A, 5ND837015B', 'Sürücü tarafı', 'Volkswagen:Tiguan,CC,Scirocco;Skoda:Superb,Fabia 2'],
  [K, door, 'VW Polo, Jetta, Golf, Beetle', '3B1837015AN', '12 volt', 'Volkswagen:Polo 9N,Jetta 4,Golf 4,Beetle'],
  [K, door, 'Seat Ibiza, Skoda Fabia, VW Polo, Transporter T5, Multivan', '3B1837015AQ, 3B1837015AM, 6QD837015A', '', 'Seat:Ibiza;Skoda:Fabia 1;Volkswagen:Polo 9N,Transporter T5'],
  [K, door, 'VW Jetta, Golf, Beetle', '3B1837015AS, 3B1837015AJ, 3B1837015AK', 'Ön sol, sürücü tarafı', 'Volkswagen:Jetta 4,Golf 4,Beetle'],
  [K, door, 'Audi A6 ve S6 (C5)', '4B1837015A', 'Ön sol, sürücü tarafı', 'Audi:A6'],
  [K, door, 'VW Passat B6, Audi A4 B6', '3C1837015A', 'Ön sol, sürücü tarafı', 'Volkswagen:Passat B6;Audi:A4'],
  [K, door, 'Audi A6 ve S6 (C6)', '4F1837015, 8E1837015AA', 'Sürücü tarafı', 'Audi:A6'],
  [K, door, 'Audi A1, A4, A5, A6, A7, A8', '8J1837015C', 'Ön sol, 7 pin', 'Audi:A1,A4,A5,A6,A7,A8'],
  [K, door, 'Audi TT', '8N1837015B', 'Ön sol, sürücü tarafı', 'Audi:TT'],
  [K, door, 'Seat Leon 2, Altea, Toledo 3', '1P1837015', 'Sürücü tarafı', 'Seat:Leon 2,Altea,Toledo 3'],
  [K, 'Ön kapı aktüatörü', 'Audi A3, A4', '8E1837015D', '12 volt', 'Audi:A3,A4'],
  [K, 'Ön kapı aktüatörü', 'Audi A4 B8, A5, Q5, TT, VW Passat B6, B8', '8J1837015A', '', 'Audi:A4,A5,Q5,TT;Volkswagen:Passat B6,Passat B8'],
  [K, 'Merkezi kilit kapı aktüatörü', 'Skoda Fabia 2, Roomster', '5J1837015', 'Ön sol', 'Skoda:Fabia 2,Roomster'],
  [B, 'Bagaj kilit mekanizması', 'VW Golf 4', '1J6827505A, 1J6827505B', '', 'Volkswagen:Golf 4'],
];
const bodyOf = (n) => (/Transporter|Caddy/.test(n) ? 'ticari' : /Tiguan|Touareg|Q\d/.test(n) ? 'suv' : 'otomobil');
export function addKatalog(db) {
  const brandId = (n) => db.prepare('SELECT id FROM brands WHERE name = ?').get(n)?.id ?? db.prepare('INSERT INTO brands (name) VALUES (?)').run(n).lastInsertRowid;
  const modelId = (b, n) => db.prepare('SELECT id FROM models WHERE brand_id = ? AND name = ?').get(b, n)?.id ?? db.prepare('INSERT INTO models (brand_id, name, body) VALUES (?, ?, ?)').run(b, n, bodyOf(n)).lastInsertRowid;
  KATALOG.forEach(([part, name, fits, oe, info, cars], i) => {
    const id = db.prepare('INSERT INTO products (part, name, fits, oe, info, image, listed) VALUES (?, ?, ?, ?, ?, ?, 1)').run(part, name, fits, oe, info, `/urunler/${String(i + 1).padStart(2, '0')}.webp`).lastInsertRowid;
    for (const g of cars.split(';')) { const [brand, models] = g.split(':'), b = brandId(brand); for (const m of models.split(',')) db.prepare('INSERT INTO product_models VALUES (?, ?)').run(id, modelId(b, m)); }
  });
}
