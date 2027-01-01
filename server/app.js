import express from 'express';
import compression from 'compression';
import { randomBytes, createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { db, dataDir, setting, setSetting, setPassword, checkPassword } from './db.js';
import { plan, save, undo } from './aktar.js';
import { partByKey, BODIES, FACTS } from '../web/src/parts.js';

const PUBLIC = ['business', 'phone', 'whatsapp', 'address', 'hours', 'price_note', 'email', 'map', 'instagram', 'notice', 'hide_prices', ...FACTS.flatMap((_f, i) => [`fact${i + 1}`, `fact${i + 1}_text`])];
const DAY = 864e5, sha = (t) => createHash('sha256').update(t).digest('hex');
class Bad extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }
const text = (v, label, { max = 120, required = false } = {}) => {
  const s = String(v ?? '').trim();
  if (required && !s) throw new Bad(`${label} boş olamaz.`);
  if (s.length > max) throw new Bad(`${label} en fazla ${max} karakter olabilir.`);
  return s;
};
const found = (r) => { if (!r.changes) throw new Bad('Kayıt bulunamadı. Silinmiş olabilir.', 404); };

export const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));
app.use(compression());
app.use((_q, s, next) => { s.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin', ...(process.env.DEMO ? { 'X-Robots-Tag': 'noindex, nofollow' } : {}) }); next(); });
app.use('/api', (_q, s, next) => { s.set('Cache-Control', 'no-store'); next(); });

/* ---- oturum ---- */
const cookie = (q) => /(?:^|;\s*)oturum=([a-f0-9]{64})/.exec(q.headers.cookie ?? '')?.[1];
// Panel yerel ağdan /yonetim adresinde açılır. İnternette yalnızca PANEL_YOLU ile verilen gizli adresten açılır; verilmemişse tümüyle kapalıdır.
const home = (q) => /^(::ffff:)?(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|^::1$/.test(q.socket.remoteAddress ?? '') && !q.headers['x-forwarded-for'] && !q.headers.forwarded;
const secret = /^[\w-]{8,80}$/.test(process.env.PANEL_YOLU ?? '') ? process.env.PANEL_YOLU : ''; if (process.env.PANEL_YOLU && !secret) console.error('PANEL_YOLU en az 8 karakter olmalı; harf, rakam ve tire içerebilir. Panel kapalı.');
const pass = secret && sha(`panel:${secret}`), panelOpen = (q) => home(q) || (!!pass && /(?:^|;\s*)kapi=([a-f0-9]{64})/.exec(q.headers.cookie ?? '')?.[1] === pass);
app.use(['/api/session', '/api/setup', '/api/login', '/api/logout', '/api/admin'], (q, _s, next) => next(panelOpen(q) ? undefined : new Bad('Bulunamadı.', 404)));
const loggedIn = (q) => { const t = cookie(q); return !!t && !!db.prepare('SELECT 1 FROM sessions WHERE token = ? AND expires > ?').get(sha(t), Date.now()); };
const bigJson = express.json({ limit: '12mb' });
app.use('/api/admin/import', (q, s, next) => (loggedIn(q) ? bigJson(q, s, next) : next(new Bad('Oturum kapandı. Tekrar giriş yapın.', 401)))); // büyük gövde yalnızca oturum açıkken okunur
app.use(express.json({ limit: '50kb' }));

/* ---- ziyaretçi ---- */
const catalog = () => ({
  settings: Object.fromEntries(PUBLIC.map((k) => [k, setting(k)])),
  brands: db.prepare('SELECT id, name FROM brands ORDER BY name').all(),
  models: db.prepare('SELECT id, brand_id, name, series, y1, y2, body FROM models ORDER BY series, y1, name').all(),
});
app.get('/api/catalog', (q, s) => s.json({ ...catalog(), panel: home(q) }));
const fitsOf = db.prepare('SELECT model_id, y1, y2, variant, sure FROM fitments WHERE product_id = ? ORDER BY id'), withFits = (p) => ({ ...p, fitments: fitsOf.all(p.id) });
const visible = (p) => (setting('hide_prices') ? { ...p, price: null } : p); // fiyatlar gizliyse siteye hiç gönderilmez
// models: kasa numaraları (virgülle). Yıl ve tip elemesini, soru gerekip gerekmediğini de bilen site yapar.
app.get('/api/products', (q, s) => {
  const ids = [...new Set(String(q.query.models ?? '').split(',').map(Number).filter(Number.isInteger))].slice(0, 30);
  s.json(db.prepare(`SELECT id, name, maker, info, price, oe, alt, image, universal FROM products p WHERE active = 1 AND part = ?
    AND (universal = 1 OR EXISTS (SELECT 1 FROM fitments WHERE product_id = p.id AND model_id IN (${ids.map(() => '?')}))) ORDER BY price IS NULL, price, id`).all(String(q.query.part ?? ''), ...ids).map(withFits).map(visible).map((p) => ({ ...p, fitments: p.fitments.filter((f) => ids.includes(f.model_id)) })));
});
app.get('/api/katalog', (_q, s) => s.json(db.prepare('SELECT id, part, name, maker, info, price, fits, oe, alt, image, universal FROM products WHERE active = 1 AND listed = 1 ORDER BY id').all().map(withFits).map(visible)));

const isLocal = (q) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(q.socket.remoteAddress) && !q.headers['x-forwarded-for'] && !q.headers.forwarded;
const login = (q, s) => {
  const t = randomBytes(32).toString('hex');
  db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
  db.prepare('INSERT INTO sessions VALUES (?, ?)').run(sha(t), Date.now() + 7 * DAY);
  s.cookie('oturum', t, { httpOnly: true, sameSite: 'strict', secure: q.secure, maxAge: 7 * DAY, path: '/' }).json({ ok: true });
};
const password = (v) => { const p = String(v ?? ''); if (p.length < 8 || p.length > 200) throw new Bad('Şifre en az 8 karakter olmalı.'); return p; };
const tries = new Map(); // ip → { n, until }
app.get('/api/session', (q, s) => s.json({ loggedIn: loggedIn(q), needsSetup: !setting('_password'), canSetup: isLocal(q) }));
app.post('/api/setup', (q, s) => {
  if (setting('_password')) throw new Bad('Şifre zaten belirlenmiş.', 409);
  if (!isLocal(q)) throw new Bad('İlk şifre yalnızca sitenin çalıştığı bilgisayardan belirlenebilir.', 403);
  setPassword(password(q.body?.password)); login(q, s);
});
app.post('/api/login', (q, s) => {
  const now = Date.now(); for (const [ip, t] of tries) if (t.until < now) tries.delete(ip);
  const t = tries.get(q.ip) ?? { n: 0, until: now + 15 * 6e4 };
  if (t.n >= 8) throw new Bad('Çok fazla deneme yapıldı. 15 dakika sonra tekrar deneyin.', 429);
  if (!checkPassword(String(q.body?.password ?? '').slice(0, 200))) { t.n++; tries.set(q.ip, t); throw new Bad('Şifre yanlış.', 401); }
  tries.delete(q.ip); login(q, s);
});
app.post('/api/logout', (q, s) => { const t = cookie(q); if (t) db.prepare('DELETE FROM sessions WHERE token = ?').run(sha(t)); s.clearCookie('oturum').json({ ok: true }); });

/* ---- yönetim ---- */
const images = resolve(dataDir, 'gorsel');
const admin = express.Router();
admin.use((q, _s, next) => { if (!loggedIn(q)) throw new Bad('Oturum kapandı. Tekrar giriş yapın.', 401); next(); });
admin.get('/all', (_q, s) => s.json({ ...catalog(), lastImport: db.prepare('SELECT import_id id, count(*) n FROM products WHERE import_id IS NOT NULL GROUP BY import_id ORDER BY import_id DESC LIMIT 1').get() ?? null, products: db.prepare('SELECT id, part, name, maker, info, price, active, fits, oe, alt, image, listed, universal FROM products ORDER BY listed DESC, id DESC').all().map(withFits) }));

const year = (v) => { if (v === '' || v == null) return null; const n = Number(v); if (!Number.isInteger(n) || n < 1950 || n > 2100) throw new Bad('Yılı dört haneli yazın. Örnek: 2010'); return n; };
const range = (b) => { const y1 = year(b.y1), y2 = year(b.y2); if (y1 && y2 && y1 > y2) throw new Bad('Başlangıç yılı bitiş yılından büyük olamaz.'); return { y1, y2 }; };
const exists = (table, id) => { if (!db.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).get(id)) throw new Bad('Seçilen marka veya model bulunamadı.'); return id; };
const TABLES = {
  brands: (b) => ({ name: text(b.name, 'Marka adı', { required: true, max: 60 }) }),
  models: (b) => ({ brand_id: exists('brands', Number(b.brand_id) || 0), name: text(b.name, 'Kasa adı', { required: true, max: 60 }), series: text(b.series, 'Model', { max: 60 }) || text(b.name, 'Kasa adı', { max: 60 }), ...range(b), body: Object.hasOwn(BODIES, b.body) ? b.body : 'otomobil' }),
  products: (b) => {
    if (!Object.hasOwn(partByKey, b.part)) throw new Bad('Parça seçin.');
    const price = b.price === '' || b.price == null ? null : Number(b.price);
    if (price !== null && !(price >= 0 && price < 1e8)) throw new Bad('Fiyat geçerli bir sayı olmalı.');
    const image = text(b.image, 'Görsel', { max: 80 }); if (image && !/^\/(urunler|gorsel)\/[\w-]+\.(webp|jpg|png)$/.test(image)) throw new Bad('Görsel geçersiz.');
    return { part: b.part, universal: b.universal ? 1 : 0, listed: b.listed ? 1 : 0, image, fits: text(b.fits, 'Uyumlu araçlar', { max: 300 }), oe: text(b.oe, 'OEM numaraları', { max: 300 }), alt: text(b.alt, 'Yan sanayi numaraları', { max: 300 }), name: text(b.name, 'Ürün adı', { required: true }), maker: text(b.maker, 'Üretici', { max: 60 }), info: text(b.info, 'Açıklama', { max: 600 }), price, active: b.active === false || b.active === 0 ? 0 : 1 };
  },
};
// Ürünün uyduğu kasa, yıl ve tipler ayrı tabloda durur. Yıl boşsa kasanın bütün yılları geçerlidir.
const link = (t, id, b) => {
  if (t !== 'products') return; const list = b.universal ? [] : Array.isArray(b.fitments) ? b.fitments : []; if (list.length > 500) throw new Bad('Çok fazla araç seçildi.');
  if (!b.universal && !list.length) throw new Bad('En az bir araç ekleyin veya "Tüm araçlar"ı işaretleyin.');
  db.prepare('DELETE FROM fitments WHERE product_id = ?').run(id);
  for (const f of list) { const { y1, y2 } = range(f ?? {}); db.prepare('INSERT INTO fitments (product_id, model_id, y1, y2, variant, sure) VALUES (?, ?, ?, ?, ?, ?)').run(id, exists('models', Number(f?.model_id) || 0), y1, y2, text(f.variant, 'Tip', { max: 60 }), f.sure === false || f.sure === 0 ? 0 : 1); }
};
const atomic = (fn) => { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };
// Marka veya model silinince yalnızca ona bağlı olan ürünler de silinir; başka araçlara da uyanlar kalır
const orphans = `DELETE FROM products WHERE universal = 0 AND NOT EXISTS (SELECT 1 FROM fitments WHERE product_id = products.id)`;
for (const [t, parse] of Object.entries(TABLES)) {
  const stamp = t === 'products' ? ', updated_at = CURRENT_TIMESTAMP' : '';
  admin.post(`/${t}`, (q, s) => { const r = parse(q.body ?? {}), k = Object.keys(r); s.status(201).json({ id: atomic(() => { const id = Number(db.prepare(`INSERT INTO ${t} (${k}) VALUES (${k.map(() => '?')})`).run(...Object.values(r)).lastInsertRowid); link(t, id, q.body); return id; }) }); });
  admin.put(`/${t}/:id`, (q, s) => { const r = parse(q.body ?? {}), k = Object.keys(r), id = Number(q.params.id); atomic(() => { found(db.prepare(`UPDATE ${t} SET ${k.map((c) => `${c} = ?`)}${stamp} WHERE id = ?`).run(...Object.values(r), id)); link(t, id, q.body); }); s.json({ ok: true }); });
  admin.delete(`/${t}/:id`, (q, s) => { atomic(() => { found(db.prepare(`DELETE FROM ${t} WHERE id = ?`).run(Number(q.params.id))); if (t !== 'products') db.exec(orphans); }); s.json({ ok: true }); });
}
// Excel aktarımı: save yoksa yalnızca önizleme döner. Kayıtlı ürünler hiçbir zaman değiştirilmez.
admin.post('/import', (q, s) => {
  const { rows, part, match, bodies, save: write } = q.body ?? {}; if (!Array.isArray(rows) || !rows.length) throw new Bad('Aktarılacak satır yok.'); if (rows.length > 20000) throw new Bad('Tek seferde en fazla 20.000 satır aktarılabilir.');
  if (rows.some((r) => !r || typeof r !== 'object')) throw new Bad('Satırlar okunamadı.'); let id = null; const o = { rows, part, match: ['oe', 'alt', 'both'].includes(match) ? match : 'oe', bodies: bodies && typeof bodies === 'object' ? bodies : {} };
  const p = write === true ? atomic(() => { const x = plan(db, o); if (!x.products.length) throw new Bad('Eklenecek yeni ürün yok.'); id = save(db, x); return x; }) : plan(db, o);
  const span = (f) => ({ car: `${f.g.brand.name} ${f.g.name}`, y1: f.y1 ?? f.g.y1, y2: f.y2 ?? f.g.y2, variant: f.variant });
  s.json({ id, count: p.products.length, same: p.same.length, bad: p.bad.length, notes: p.notes.slice(0, 200), samples: p.products.slice(0, 200).map((x) => ({ n: x.n, part: x.part, name: x.name, oe: x.oe, alt: x.alt, price: x.price, universal: x.universal, fits: x.fits.slice(0, 6).map(span), more: Math.max(0, x.fits.length - 6) })), sameRows: p.same.slice(0, 200), badRows: p.bad.slice(0, 1000), brands: p.fresh.brands.map((b) => b.name), models: p.fresh.models.map((g) => ({ car: `${g.brand.name} ${g.name}`, y1: g.y1, y2: g.y2, key: g.key, body: g.body })).slice(0, 300), modelCount: p.fresh.models.length });
});
admin.delete('/import/:id', (q, s) => { const n = atomic(() => undo(db, Number(q.params.id) || 0)); if (!n) throw new Bad('Geri alınacak aktarım bulunamadı.', 404); s.json({ n }); });
// Ürün fotoğrafı: içeriğine bakılarak yalnızca JPEG, PNG ve WebP kabul edilir
admin.post('/images', express.raw({ type: 'image/*', limit: '4mb' }), (q, s) => {
  const b = q.body, ext = !Buffer.isBuffer(b) ? '' : b.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'jpg' : b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' ? 'png' : b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' ? 'webp' : '';
  if (!ext) throw new Bad('Fotoğraf JPEG, PNG veya WebP olmalı.'); const name = `${createHash('sha256').update(b).digest('hex').slice(0, 24)}.${ext}`;
  mkdirSync(images, { recursive: true }); writeFileSync(resolve(images, name), b); s.status(201).json({ image: `/gorsel/${name}` });
});
const link3 = (v, label, hosts) => { if (!v) return ''; let u; try { u = new URL(v); } catch { /* aşağıda reddedilir */ } if (u?.protocol !== 'https:' || !hosts.test(u.hostname)) throw new Bad(`${label} geçersiz. Adresi uygulamadaki "Paylaş" düğmesinden kopyalayın.`); return u.href; };
admin.put('/settings', (q, s) => {
  const b = q.body ?? {}, v = PUBLIC.filter((k) => b[k] !== undefined).map((k) => [k, text(b[k], 'Alan', { max: k === 'map' ? 1000 : 200 })]), o = Object.fromEntries(v);
  if (o.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email)) throw new Bad('E-posta adresi geçersiz.');
  for (const x of v) { if (x[0] === 'map') x[1] = link3(x[1], 'Harita bağlantısı', /(^|\.)(google\.[a-z.]+|goo\.gl|yandex\.[a-z.]+|apple\.com)$/); if (x[0] === 'instagram' && x[1]) { const n = /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([\w.]+)|^@?([\w.]+)$/.exec(x[1]); if (!n) throw new Bad('Instagram kullanıcı adı geçersiz. Örnek: kilinet'); x[1] = n[1] ?? n[2]; } }
  for (const [k, x] of v) setSetting(k, x); s.json({ ok: true });
});
admin.put('/password', (q, s) => { if (!checkPassword(String(q.body?.current ?? '').slice(0, 200))) throw new Bad('Mevcut şifre yanlış.'); setPassword(password(q.body?.password)); login(q, s); });
app.use('/api/admin', admin);
app.use('/api', () => { throw new Bad('Bulunamadı.', 404); });

const dist = resolve(import.meta.dirname, '../dist');
app.use('/assets', express.static(resolve(dist, 'assets'), { immutable: true, maxAge: '1y' }));
const panelPage = (s) => s.sendFile(resolve(dist, 'yonetim.html'));
app.get(['/yonetim', '/yonetim.html'], (q, s, next) => (home(q) ? panelPage(s) : next(new Bad('Bulunamadı.', 404))));
if (secret) app.get(`/${secret}`, (q, s) => { s.set('Cache-Control', 'no-store').cookie('kapi', pass, { httpOnly: true, sameSite: 'strict', secure: q.secure, maxAge: 7 * DAY, path: '/' }); panelPage(s); });
app.use('/gorsel', express.static(images, { immutable: true, maxAge: '1y' }));
app.use(express.static(dist, { setHeaders: (s, p) => { if (/[\\/](araclar|urunler)[\\/]/.test(p)) s.set('Cache-Control', 'public, max-age=86400'); } }));
app.use((err, _q, s, _n) => {
  if (/UNIQUE/.test(err.message)) err = new Bad('Bu marka zaten kayıtlı.', 409);
  const status = err.status ?? 500; if (status >= 500) console.error(err);
  s.status(status).json({ error: status >= 500 ? 'Beklenmeyen bir hata oluştu.' : err instanceof Bad ? err.message : status === 413 ? 'Dosya çok büyük.' : 'Geçersiz istek.' });
});
