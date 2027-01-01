process.env.DB_FILE = ':memory:'; process.env.PANEL_YOLU = 'gizli-adres-1';
import test from 'node:test';
import assert from 'node:assert/strict';
const { app } = await import('./app.js'), { partOf } = await import('./aktar.js');
const srv = app.listen(0); await new Promise((r) => srv.once('listening', r));
const base = `http://127.0.0.1:${srv.address().port}/api`; let jar = '';
const call = async (method, path, body, h = {}) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', cookie: jar, ...h }, body: body && JSON.stringify(body) });
  const c = r.headers.get('set-cookie'); if (c) jar = c.split(';')[0]; return { status: r.status, body: await r.json() };
};
test.after(() => { srv.closeAllConnections(); srv.close(); });
test('giriş yapmadan yönetim kapalı', async () => {
  assert.equal((await call('GET', '/admin/all')).status, 401);
  assert.equal((await call('DELETE', '/admin/products/1')).status, 401);
  assert.equal((await call('POST', '/setup', { password: 'uzunsifre1' }, { 'x-forwarded-for': '8.8.8.8' })).status, 404);
});
test('panel internetten yalnızca gizli adresle açılır', async () => {
  const h = { 'x-forwarded-for': '8.8.8.8' }, site = base.replace('/api', ''), go = (p, more = {}) => fetch(site + p, { headers: { ...h, ...more } });
  for (const p of ['/yonetim', '/yonetim.html', '/Yonetim', '/yonetim/', '/api/session', '/API/session', '/api/admin/all']) assert.equal((await go(p)).status, 404, p);
  assert.equal((await call('POST', '/login', { password: 'x' }, h)).status, 404); assert.equal((await (await go('/api/catalog')).json()).panel, false); assert.equal((await call('GET', '/catalog')).body.panel, true);
  const r = await go('/gizli-adres-1'), c = r.headers.get('set-cookie')?.split(';')[0]; assert.match(c, /^kapi=/); assert.equal((await go('/api/session', { cookie: c })).status, 200); assert.equal((await go('/api/admin/all', { cookie: c })).status, 401);
  assert.equal((await go('/api/session', { cookie: 'kapi=' + 'a'.repeat(64) })).status, 404);
});
test('ürün ekleme, güncelleme, gizleme ve silme siteye yansır', async () => {
  assert.equal((await call('POST', '/setup', { password: 'uzunsifre1' })).status, 200);
  assert.equal((await call('POST', '/setup', { password: 'baskasifre' })).status, 409);
  const brand = (await call('POST', '/admin/brands', { name: 'Deneme' })).body.id;
  assert.equal((await call('POST', '/admin/brands', { name: 'deneme' })).status, 409);
  const model = (await call('POST', '/admin/models', { brand_id: brand, name: 'X', y1: 2010, y2: 2016 })).body.id;
  const item = { part: 'bagaj_kilidi', fitments: [{ model_id: model, variant: 'Vakumlu' }], name: 'Kilit', price: 100, listed: true };
  const id = (await call('POST', '/admin/products', item)).body.id;
  const list = async () => (await call('GET', `/products?part=bagaj_kilidi&models=${model}`)).body;
  assert.equal((await list())[0].price, 100);
  await call('PUT', `/admin/products/${id}`, { ...item, price: 250.5 }); assert.equal((await list())[0].price, 250.5);
  await call('PUT', `/admin/products/${id}`, { ...item, active: false }); assert.equal((await list()).length, 0);
  assert.equal((await call('POST', '/admin/products', { ...item, price: -5 })).status, 400);
  assert.equal((await call('POST', '/admin/products', { ...item, part: 'on_cam' })).status, 400);
  assert.equal((await call('POST', '/admin/products', { ...item, fitments: [] })).status, 400);
  assert.equal((await call('POST', '/admin/products', { ...item, image: '/../x.png' })).status, 400);
  assert.equal((await call('DELETE', `/admin/products/${id}`)).status, 200);
  assert.equal((await call('DELETE', `/admin/products/${id}`)).status, 404);
});
test('model silinince yalnızca ona bağlı ürün silinir, katalog araca göre gelir', async () => {
  const c = (await call('GET', '/catalog')).body, vw = c.brands.find((b) => b.name === 'Volkswagen').id, golf4 = c.models.find((m) => m.brand_id === vw && m.name === 'Golf 4');
  assert.equal((await call('GET', '/katalog')).body.length, 34); assert.ok((await call('GET', `/products?part=bagaj_kilidi&models=${golf4.id}`)).body.some((p) => p.oe.startsWith('1J6827505A')));
  const mk = async (name) => (await call('POST', '/admin/models', { brand_id: vw, name, body: 'ucak' })).body.id, a = await mk('A'), b = await mk('B');
  const one = (await call('POST', '/admin/products', { part: 'kaput_kilidi', name: '1', fitments: [{ model_id: a }] })).body.id, two = (await call('POST', '/admin/products', { part: 'kaput_kilidi', name: '2', fitments: [{ model_id: a }, { model_id: b }] })).body.id;
  await call('DELETE', `/admin/models/${a}`); const all = (await call('GET', '/admin/all')).body;
  assert.equal(all.models.find((m) => m.id === b).body, 'otomobil'); assert.ok(!all.products.some((p) => p.id === one)); assert.deepEqual(all.products.find((p) => p.id === two).fitments.map((f) => f.model_id), [b]);
});
test('uyumluluk yıl aralığı ve tip taşır, katalog araştırmaya göre gelir', async () => {
  const c = (await call('GET', '/catalog')).body, gen = (n) => c.models.find((m) => m.name === n), mk = (f) => call('POST', '/admin/products', { part: 'on_kapi_kilidi', name: 'F10', fitments: [f] });
  const at = async (part, n, y, v = '') => (await call('GET', `/products?part=${part}&models=${gen(n).id}`)).body.filter((p) => p.oe && p.fitments.some((f) => (f.y1 ?? gen(n).y1) <= y && y <= (f.y2 ?? gen(n).y2 ?? 9999) && (!v || !f.variant || f.variant === v))).map((p) => p.oe.split(',')[0]);
  assert.deepEqual(await at('bagaj_kilidi', 'A3 8P', 2006, '5 kapı / Sportback'), ['8P4827505C']); assert.deepEqual(await at('bagaj_kilidi', 'A3 8P', 2011, '5 kapı / Sportback'), ['8K9827505A']);
  assert.deepEqual(await at('bagaj_kilidi', 'Polo 9N', 2005, 'Hatchback'), ['6Q6827505E']);
  assert.deepEqual(await at('merkezi_kilit', 'Polo 9N', 2005), ['3B0959781C']); assert.deepEqual(await at('merkezi_kilit', 'Transporter T4', 1995), ['7D0959781A']);
  for (const m of c.models) assert.ok(m.series, m.name); assert.equal(gen('Golf 8').series, 'Golf'); assert.equal(c.models.filter((m) => m.name === 'Passat B8').length, 1); assert.ok(!gen('A4'));
  const x = gen('A4 B8').id; assert.equal((await mk({ model_id: x, y1: 2016, y2: 2010 })).status, 400); assert.equal((await mk({ model_id: x, y1: 10 })).status, 400); assert.equal((await mk({ model_id: 99999 })).status, 400);
  const id = (await mk({ model_id: x, y1: 2010, y2: 2014, variant: 'Vakumsuz', sure: false })).body.id; assert.deepEqual((await call('GET', '/admin/all')).body.products.find((p) => p.id === id).fitments, [{ model_id: x, y1: 2010, y2: 2014, variant: 'Vakumsuz', sure: 0 }]);
});
test('Excel aktarımı: kayıtlı ürün atlanır, yeniler eklenir, geri alınır', async () => {
  const imp = (rows, o = {}) => call('POST', '/admin/import', { rows, ...o }), all = async () => (await call('GET', '/admin/all')).body, before = await all();
  const rows = [
    { n: 2, oe: '1k6 827 505 e', part: 'Bagaj', brand: 'VW', model: 'Golf 5' }, // kayıtlı
    { n: 3, oe: 'TEST0001', alt: 'YS-1', part: 'Ön kapı', brand: 'vw', model: 'Polo', years: '2005-2012', price: '1.250,50' },
    { n: 4, oe: 'TEST 0001', brand: 'Renault', model: 'CLIO', years: '2005-2012', part: 'Ön kapı', price: 900 }, // aynı ürün, yeni araç
    { n: 5, oe: 'TEST0002', name: 'Kaput kilidi', model: 'Ford Transit 2006-', price: '12 €' }, { n: 6, oe: 'TEST0003', brand: 'Audi', model: 'A4' }, { n: 7, oe: 'TEST0004', part: 'Kaput' }, { n: 8, name: 'Kaput kilidi', brand: 'Renault', model: 'Clio', years: '2020' }];
  const p = (await imp(rows)).body; assert.deepEqual([p.count, p.same, p.bad, p.id], [2, 2, 2, null]); assert.deepEqual(p.badRows.map((x) => x.n), [6, 7]); assert.deepEqual(p.notes.map((x) => x.n), [4, 5]); assert.equal((await all()).products.length, before.products.length);
  const d = (await imp(rows, { save: true })).body, now = await all(), x = now.products.find((y) => y.oe === 'TEST0001'), car = (f) => { const m = now.models.find((k) => k.id === f.model_id); return [m.name, f.y1 ?? m.y1, f.y2 ?? m.y2].join(' '); };
  assert.equal(x.price, 1250.5); assert.equal(x.alt, 'YS-1'); assert.deepEqual(x.fitments.map(car), ['Polo 9N 2005 2009', 'Polo 6R 2009 2012', 'Clio 2005 2012']);
  const t = now.models.find((m) => m.name === 'Transit'); assert.deepEqual([t.y1, t.y2, t.body], [2006, null, 'ticari']); assert.equal(now.lastImport.n, 2);
  assert.equal((await imp(rows, { save: true })).status, 400); assert.equal((await imp(rows)).body.same, 5);
  assert.equal((await call('DELETE', `/admin/import/${d.id}`)).status, 200); const end = await all(); assert.deepEqual([end.products.length, end.models.length, end.brands.length], [before.products.length, before.models.length, before.brands.length]);
  const two = [{ oe: 'AYNI12345', alt: 'X-1000', part: 'Kaput', brand: 'Fiat', model: 'Egea' }, { oe: 'AYNI12345', alt: 'Y-2000', part: 'Kaput', brand: 'Fiat', model: 'Egea' }]; assert.equal((await imp(two)).body.count, 1); assert.equal((await imp(two, { match: 'both' })).body.count, 2);
  const k = jar; jar = ''; assert.equal((await imp(two)).status, 401); jar = k;
});
test('ayarlar: bağlantı ve e-posta denetlenir, fiyatlar gizlenince siteye gitmez', async () => {
  const put = (b) => call('PUT', '/admin/settings', b), shop = async () => (await call('GET', '/catalog')).body;
  assert.equal((await shop()).settings.fact1, '1996');
  for (const b of [{ map: 'javascript:alert(1)' }, { map: 'https://ornek.com/x' }, { email: 'yok' }, { instagram: 'a/b c' }]) assert.equal((await put(b)).status, 400, JSON.stringify(b));
  assert.equal((await put({ instagram: 'https://www.instagram.com/kilinet/?hl=tr', map: 'https://maps.app.goo.gl/abc', email: 'a@b.co', notice: 'Bayramda kapalıyız', hide_prices: '1' })).status, 200);
  const c = await shop(); assert.equal(c.settings.instagram, 'kilinet'); assert.equal(c.settings.business, 'Kilinet Oto Kilit');
  const egea = c.models.find((m) => m.name === 'Egea').id, price = async () => (await call('GET', `/products?part=kaput_kilidi&models=${egea}`)).body[0].price;
  assert.equal(await price(), null); await put({ hide_prices: '' }); assert.equal(await price(), 1500);
});
test('Excel: yeni modelin araç tipi sütundan, addan veya elle gelir', async () => {
  const rows = [{ n: 2, oe: 'TIP0001', brand: 'Nissan', model: 'Qashqai', part: 'Ön kapı kilidi' }, { n: 3, oe: 'TIP0002', brand: 'Nissan', model: 'Primastar', body: 'Hafif ticari', part: 'Ön kapı kilidi' }, { n: 4, oe: 'TIP0003', brand: 'Nissan', model: 'Micra', part: 'Ön kapı kilidi' }];
  const p = (await call('POST', '/admin/import', { rows })).body; assert.deepEqual(p.models.map((m) => m.body), ['suv', 'ticari', 'otomobil']);
  const r = (await call('POST', '/admin/import', { rows, save: true, bodies: { [p.models[2].key]: 'suv', yok: 'ucak' } })).body, ms = (await call('GET', '/catalog')).body.models;
  assert.deepEqual(['Qashqai', 'Primastar', 'Micra'].map((n) => ms.find((m) => m.name === n).body), ['suv', 'ticari', 'suv']); await call('DELETE', `/admin/import/${r.id}`);
});
test('fotoğraf yüklemede yalnızca gerçek görsel kabul edilir', async () => {
  const up = async (b) => { const r = await fetch(`${base}/admin/images`, { method: 'POST', headers: { 'Content-Type': 'image/png', cookie: jar }, body: b }); return [r.status, await r.json()]; };
  assert.equal((await up(Buffer.from('<svg onload=alert(1)>')))[0], 400); const [st, j] = await up(Buffer.from('89504e470d0a1a0a00', 'hex')); assert.equal(st, 201); assert.match(j.image, /^\/gorsel\/[a-f0-9]{24}\.png$/);
});
test('şifre özeti siteye sızmaz, yanlış şifre sınırlanır', async () => {
  assert.ok(!JSON.stringify((await call('GET', '/catalog')).body).includes('_password'));
  jar = ''; for (let i = 0; i < 8; i++) assert.equal((await call('POST', '/login', { password: 'yanlis' })).status, 401);
  assert.equal((await call('POST', '/login', { password: 'uzunsifre1' })).status, 429);
});
test('merkezi kilit türü Excel metninden tanınır', () => {
  for (const [t, part] of [['Merkezi kilit motoru', 'merkezi_kilit'], ['MERKEZİ KİLİT MOTORU BAGAJ', 'merkezi_kilit'], ['Merkezi kilit kapı aktüatörü', 'merkezi_kilit'], ['Merkezi kilit ön kapı aktüatörü', 'on_kapi_kilidi'], ['Bagaj kilit motoru', 'bagaj_kilidi'], ['Kapı kilidi', '']]) assert.equal(partOf(t), part, t);
});
