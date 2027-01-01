import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { seed, NOTE, HATCH } from './seed.js';
import { addKatalog } from './katalog.js';
import { toV4 } from './uyum.js';
import { PARTS, FACTS } from '../web/src/parts.js';

const file = process.env.DB_FILE || resolve(import.meta.dirname, '../data/site.db');
export const dataDir = file === ':memory:' ? resolve(tmpdir(), `kilinet-${process.pid}`) : dirname(file);
if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
export const db = new DatabaseSync(file);
db.exec(`
  PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS brands (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE);
  CREATE TABLE IF NOT EXISTS models (id INTEGER PRIMARY KEY, brand_id INTEGER NOT NULL REFERENCES brands(id) ON DELETE CASCADE, name TEXT NOT NULL, years TEXT NOT NULL DEFAULT '');
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY, part TEXT NOT NULL, model_id INTEGER REFERENCES models(id) ON DELETE CASCADE, -- model_id boşsa tüm araçlar
    name TEXT NOT NULL, maker TEXT NOT NULL DEFAULT '', info TEXT NOT NULL DEFAULT '', price REAL, active INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
  CREATE INDEX IF NOT EXISTS products_lookup ON products(part, model_id);
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
`);
export const setting = (k) => db.prepare('SELECT value FROM settings WHERE key = ?').get(k)?.value ?? '';
export const setSetting = (k, v) => db.prepare('INSERT INTO settings VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v);
export function setPassword(pw) {
  const salt = randomBytes(16);
  setSetting('_password', `${salt.toString('hex')}:${scryptSync(pw, salt, 32).toString('hex')}`);
  db.exec('DELETE FROM sessions');
}
export function checkPassword(pw) {
  const [salt, hash] = setting('_password').split(':');
  return !!hash && timingSafeEqual(scryptSync(pw, Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'));
}
const backup = (name) => { const to = resolve(dirname(file), name); if (file !== ':memory:' && !existsSync(to)) db.prepare('VACUUM INTO ?').run(to); };
const version = () => db.prepare('PRAGMA user_version').get().user_version;
if (version() < 1) db.exec("BEGIN; ALTER TABLE models ADD COLUMN body TEXT NOT NULL DEFAULT 'otomobil'; ALTER TABLE models ADD COLUMN extras TEXT NOT NULL DEFAULT ''; PRAGMA user_version = 1; COMMIT");
if (version() < 2) { db.prepare("UPDATE products SET info = '' WHERE info = ?").run(NOTE); db.exec('PRAGMA user_version = 2'); }
// Sürüm 3: cam ve kontak kayıtları kalkar, ürün birden çok modele bağlanabilir, katalog eklenir.
// Önce eski kayıtların tamamı data/yedek-surum2.db dosyasına kopyalanır.
const fresh = !setting('_seeded');
if (version() < 3) {
  const old = setting('_seeded'); if (old) backup('yedek-surum2.db');
  db.exec('BEGIN');
  try {
    db.exec(`
      ALTER TABLE products ADD COLUMN fits TEXT NOT NULL DEFAULT ''; ALTER TABLE products ADD COLUMN oe TEXT NOT NULL DEFAULT ''; ALTER TABLE products ADD COLUMN image TEXT NOT NULL DEFAULT '';
      ALTER TABLE products ADD COLUMN listed INTEGER NOT NULL DEFAULT 0; ALTER TABLE products ADD COLUMN universal INTEGER NOT NULL DEFAULT 0; -- listed: Ürünler bölümünde görünür, universal: tüm araçlar
      CREATE TABLE product_models (product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE, model_id INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE, PRIMARY KEY (product_id, model_id)) WITHOUT ROWID;
      CREATE INDEX product_models_model ON product_models(model_id);`);
    db.prepare(`DELETE FROM products WHERE part NOT IN (${PARTS.map(() => '?')})`).run(...PARTS.map((p) => p.key));
    if (old) {
      db.exec('INSERT INTO product_models SELECT id, model_id FROM products WHERE model_id IS NOT NULL; UPDATE products SET universal = 1 WHERE model_id IS NULL; UPDATE products SET model_id = NULL');
      // Örnek listedeki küçük otomobiller artık SUV gövdesinde değil
      for (const [brand, names] of Object.entries(HATCH)) for (const n of names) db.prepare("UPDATE models SET body = 'otomobil' WHERE body = 'suv' AND name = ? AND brand_id = (SELECT id FROM brands WHERE name = ?)").run(n, brand);
      if (setting('business') === 'Oto Cam ve Kilit') setSetting('business', 'Kilinet Oto Kilit');
      for (const k of ['phone', 'whatsapp']) if (!setting(k)) setSetting(k, '+90 533 637 01 60');
    } else seed(db, setSetting);
    addKatalog(db); db.exec('PRAGMA user_version = 3; COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}
// Sürüm 4: uyumluluk kasa, yıl aralığı ve tip ile tutulur. Önceki hâli data/yedek-surum3.db dosyasında kalır.
if (version() < 4) {
  if (!fresh) backup('yedek-surum3.db');
  db.exec('BEGIN'); try { toV4(db); db.exec('PRAGMA user_version = 4; COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
}
// Sürüm 5: yan sanayi numarası ve Excel aktarımını geri alabilmek için aktarım numarası
if (version() < 5) db.exec("BEGIN; ALTER TABLE products ADD COLUMN alt TEXT NOT NULL DEFAULT ''; ALTER TABLE products ADD COLUMN import_id INTEGER; ALTER TABLE models ADD COLUMN import_id INTEGER; ALTER TABLE brands ADD COLUMN import_id INTEGER; PRAGMA user_version = 5; COMMIT");
// Sürüm 6: merkezi kilit motorları kendi bölümüne geçer. Panelden adı veya kilit türü değiştirilmiş kayda dokunulmaz.
if (version() < 6) {
  if (!fresh) backup('yedek-surum5.db');
  db.exec('BEGIN'); try {
    const move = db.prepare("UPDATE products SET part = 'merkezi_kilit', info = CASE WHEN info = '' THEN ? ELSE info END WHERE image = ? AND part = ? AND name = 'Merkezi kilit motoru'");
    move.run('Ön, sürgülü ve arka kapılar', '/urunler/17.webp', 'on_kapi_kilidi'); move.run('Bagaj kapağı', '/urunler/18.webp', 'bagaj_kilidi');
    db.exec("UPDATE products SET name = 'Ön kapı kilit aktüatörü' WHERE image = '/urunler/33.webp' AND name = 'Merkezi kilit kapı aktüatörü'; PRAGMA user_version = 6; COMMIT");
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}
// Sonradan eklenen ayarların ilk değerleri; kayıtlı olana dokunmaz
for (const [i, [a, b]] of FACTS.entries()) for (const [k, v] of [[`fact${i + 1}`, a], [`fact${i + 1}_text`, b]]) db.prepare('INSERT OR IGNORE INTO settings VALUES (?, ?)').run(k, v);
