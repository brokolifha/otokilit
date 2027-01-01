import { PARTS, partByKey, BODIES } from './parts.js';
import { span, parsePrice } from './uyum.js';
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
const btn = (text, onclick, cls = '') => el('button', { type: 'button', className: `btn ${cls}`, textContent: text, onclick });
const field = (label, input) => el('label', {}, label, input);
const select = (opts, value, props = {}) => { const s = el('select', props, ...opts.map(([v, t]) => new Option(t, v))); s.value = value ?? ''; return s; };
async function api(method, path, body) {
  let r; try { r = await fetch(`/api${path}`, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) }); } catch { throw new Error('Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.'); }
  const j = await r.json().catch(() => ({})); if (r.status === 401 && path.startsWith('/admin')) { $('dlg').close(); start(); }
  if (!r.ok) throw new Error(j.error || 'İşlem tamamlanamadı.'); return j;
}
let timer; const toast = (t) => { $('toast').textContent = t; clearTimeout(timer); timer = setTimeout(() => { $('toast').textContent = ''; }, 3500); };
// Fotoğrafı tarayıcıda küçültüp yükler
async function upload(file) {
  let bmp; try { bmp = await createImageBitmap(file); } catch { throw new Error('Bu dosya açılamadı. JPEG, PNG veya WebP seçin.'); }
  const k = Math.min(1, 900 / Math.max(bmp.width, bmp.height)), c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) }), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height); const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', .86));
  const r = await fetch('/api/admin/images', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Fotoğraf yüklenemedi.'); return j.image;
}
const showPrice = (n) => (n == null ? '' : new Intl.NumberFormat('tr-TR', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n));

let db, tab = 'products', filter = { part: '', brand: '', model: '', q: '' }, limit = 50;
const modelName = (id) => { const m = db.models.find((x) => x.id === id), b = db.brands.find((x) => x.id === m?.brand_id); return m ? `${b.name} ${m.name}${m.y1 || m.y2 ? ` (${span(m.y1, m.y2)})` : ''}` : ''; };
const modelsOf = (p) => [...new Set(p.fitments.map((f) => f.model_id))];
const cars = (p) => { if (p.universal) return 'Tüm araçlar'; const n = modelsOf(p).map(modelName); return n.length > 4 ? `${n.slice(0, 3).join(', ')} ve ${n.length - 3} araç daha` : n.join(', '); };

function dialog(title, body, save, okText = 'Kaydet', okCls = '') {
  const f = $('dlg').querySelector('form'), err = el('p', { className: 'err' }), ok = el('button', { className: `btn ${okCls}`, textContent: okText }); err.setAttribute('role', 'alert');
  f.replaceChildren(el('h2', { textContent: title }), ...body, err, el('div', { className: 'end' }, btn('Vazgeç', () => $('dlg').close(), 'quiet'), ok));
  f.onsubmit = async (e) => { e.preventDefault(); ok.disabled = true; err.textContent = ''; try { await save(); $('dlg').close(); await refresh(); } catch (x) { err.textContent = x.message; } ok.disabled = false; };
  $('dlg').showModal();
}
const remove = (title, text, path) => dialog(title, [el('p', { textContent: text })], async () => { await api('DELETE', path); toast('Silindi.'); }, 'Sil', 'danger');

function editProduct(p) {
  const isNew = !p?.id, inp = (k, o = {}) => el('input', { value: p?.[k] ?? '', ...o }), name = inp('name', { required: true, maxLength: 120 }), maker = inp('maker', { maxLength: 60 }), alt = inp('alt', { maxLength: 300 }), oe = inp('oe', { maxLength: 300, placeholder: '1K6827505E, 5K0827505A' }), fitsText = inp('fits', { maxLength: 300, placeholder: 'Boşsa yukarıdaki listeden yazılır' }), info = el('textarea', { value: p?.info ?? '', rows: 2, maxLength: 600 }), price = el('input', { value: showPrice(p?.price), inputMode: 'decimal' });
  const part = select(PARTS.map((x) => [x.key, x.name]), p?.part ?? (filter.part || PARTS[0].key)), check = (checked) => el('input', { type: 'checkbox', checked }), active = check(p?.active !== 0), listed = check(isNew || !!p.listed), universal = check(!!p?.universal);
  const first = Number(filter.model), fits = (isNew ? (first ? [{ model_id: first }] : []) : p.fitments).map((f) => ({ ...f })), box = el('div', { className: 'fitlist' }), sum = el('span', { className: 'muted' }), tools = el('div', { className: 'bar' });
  const gen = (id) => db.models.find((m) => m.id === id), cell = (f, k, o) => { const i = el('input', { value: f[k] ?? '', oninput: () => { f[k] = i.value.trim(); }, ...o }); return i; };
  const count = () => { sum.textContent = universal.checked ? 'Tüm araçlarda gösterilecek' : fits.length ? `${fits.length} kayıt` : 'Henüz araç eklenmedi'; box.hidden = tools.hidden = universal.checked; }; universal.onchange = count;
  const rows = () => { count(); box.replaceChildren(...fits.map((f) => { const m = gen(f.model_id), yr = (k, ph) => cell(f, k, { inputMode: 'numeric', maxLength: 4, placeholder: ph }), ok = el('input', { type: 'checkbox', checked: f.sure !== 0, onchange: () => { f.sure = ok.checked ? 1 : 0; } }), copy = btn('Çoğalt', () => { fits.splice(fits.indexOf(f) + 1, 0, { ...f, variant: '' }); rows(); }, 'quiet'), del = btn('Çıkar', () => { fits.splice(fits.indexOf(f), 1); rows(); }, 'quiet del');
    const type = cell(f, 'variant', { maxLength: 60, placeholder: 'Vakumlu, Sedan…' }); type.setAttribute('list', 'tipler');
    return el('div', { className: 'fit' }, el('b', { textContent: modelName(m.id) }), field('İlk yıl', yr('y1', m.y1 ?? '')), field('Son yıl', yr('y2', m.y2 ?? 'sürüyor')), field('Tip (farklıysa)', type), el('label', { className: 'check' }, ok, 'Uyumu kesin'), el('span', { className: 'end' }, copy, del)); })); }; rows();
  const add = el('select', {}, new Option('Araç seçin', ''), ...db.brands.map((b) => { const g = el('optgroup', { label: b.name }); g.append(...db.models.filter((m) => m.brand_id === b.id).map((m) => new Option(modelName(m.id), m.id))); return g; }));
  tools.append(field('Araç ekle', add), btn('Ekle', () => { if (!add.value) return add.focus(); fits.push({ model_id: Number(add.value), sure: 1 }); add.value = ''; rows(); box.lastChild.scrollIntoView({ block: 'nearest' }); }, 'quiet'));
  const types = el('datalist', { id: 'tipler' }, ...[...new Set(['Vakumlu', 'Vakumsuz', ...db.products.flatMap((x) => x.fitments.map((f) => f.variant))])].filter(Boolean).map((t) => new Option(t)));
  let image = p?.image ?? ''; const file = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp' }), img = el('img', { alt: '' }), drop = btn('Fotoğrafı kaldır', () => { image = ''; file.value = ''; draw(); }, 'quiet'), draw = (src = image) => { img.hidden = drop.hidden = !src; if (src) img.src = src; }; draw(); file.onchange = () => { if (file.files[0]) draw(URL.createObjectURL(file.files[0])); };
  dialog(isNew ? 'Yeni ürün' : 'Ürünü düzenle', [el('div', { className: 'two' }, field('Ürün adı', name), field('Kilit türü', part)), el('div', { className: 'two' }, field('Fiyat, ₺ (boşsa "Fiyat sorun" yazar)', price), field('OEM numaraları (isteğe bağlı)', oe)), field('Yan sanayi numaraları (isteğe bağlı)', alt),
    el('div', { className: 'photo' }, img, field('Fotoğraf (isteğe bağlı)', file), drop),
    el('fieldset', {}, el('legend', {}, 'Uyumlu araçlar ', sum), el('label', { className: 'check' }, universal, 'Tüm araçlar'), el('p', { className: 'muted small' }, 'Yılları boş bırakırsanız kasanın bütün yılları geçerli olur. Aynı araçta iki farklı kilit varsa tipini yazın, müşteriye sorulur.'), box, tools, types), field('Sitede yazacak araç metni (isteğe bağlı)', fitsText), el('div', { className: 'two' }, field('Üretici (isteğe bağlı)', maker), field('Açıklama (isteğe bağlı)', info)),
    el('label', { className: 'check' }, active, 'Sitede göster'), el('label', { className: 'check' }, listed, 'Ürünler bölümünde de listele')],
  async () => {
    const b = { part: part.value, name: name.value, maker: maker.value, oe: oe.value, alt: alt.value, fits: fitsText.value, info: info.value, price: parsePrice(price.value), active: active.checked, listed: listed.checked, universal: universal.checked, fitments: fits };
    if (!b.universal && !fits.length) throw new Error('En az bir araç ekleyin veya "Tüm araçlar"ı işaretleyin.');
    if (file.files[0]) { image = await upload(file.files[0]); file.value = ''; } await api(isNew ? 'POST' : 'PUT', `/admin/products${isNew ? '' : `/${p.id}`}`, { ...b, image }); toast('Kaydedildi. Sitede güncellendi.');
  });
}
function editBrand(b) { const n = el('input', { value: b?.name ?? '', required: true, maxLength: 60 }); dialog(b ? 'Markayı düzenle' : 'Yeni marka', [field('Marka adı', n)], async () => { await api(b ? 'PUT' : 'POST', `/admin/brands${b ? `/${b.id}` : ''}`, { name: n.value }); toast('Kaydedildi.'); }); }
function editModel(m, brandId) {
  const inp = (k, o) => el('input', { value: m?.[k] ?? '', ...o }), n = inp('name', { required: true, maxLength: 60, placeholder: 'Polo 9N' }), sr = inp('series', { maxLength: 60, placeholder: 'Polo' }), y1 = inp('y1', { inputMode: 'numeric', maxLength: 4, placeholder: '2001' }), y2 = inp('y2', { inputMode: 'numeric', maxLength: 4, placeholder: 'Boşsa sürüyor' }), body = select(Object.entries(BODIES), m?.body ?? 'otomobil'), b = select(db.brands.map((x) => [x.id, x.name]), m?.brand_id ?? brandId);
  dialog(m ? 'Kasayı düzenle' : 'Yeni model veya kasa', [field('Marka', b), el('div', { className: 'two' }, field('Kasa adı', n), field('Müşterinin seçeceği model adı', sr)), el('div', { className: 'two' }, field('İlk yıl', y1), field('Son yıl', y2)), field('Araç tipi (sitedeki 3B gövde)', body)], async () => { await api(m ? 'PUT' : 'POST', `/admin/models${m ? `/${m.id}` : ''}`, { brand_id: Number(b.value), name: n.value, series: sr.value, y1: y1.value, y2: y2.value, body: body.value }); toast('Kaydedildi.'); });
}
const table = (heads, rows) => el('table', {}, el('thead', {}, el('tr', {}, ...heads.map((h) => el('th', { textContent: h })))), el('tbody', {}, ...rows));

const VIEWS = {
  products() {
    const set = (k) => (e) => { filter[k] = e.target.value; if (k === 'brand') filter.model = ''; limit = 50; if (k === 'q') list(); else render(); };
    const holder = el('div'), list = () => {
      const q = filter.q.toLocaleLowerCase('tr'), rows = db.products.filter((p) => (!filter.part || p.part === filter.part) && (!filter.model || modelsOf(p).includes(Number(filter.model))) && (!filter.brand || modelsOf(p).some((id) => db.models.find((m) => m.id === id)?.brand_id === Number(filter.brand))) && (!q || `${p.name} ${p.maker} ${p.info} ${p.oe} ${p.alt} ${p.fits} ${modelsOf(p).map(modelName).join(' ')}`.toLocaleLowerCase('tr').includes(q)));
      holder.replaceChildren(el('p', { className: 'muted', textContent: `${rows.length} ürün` }), rows.length ? table(['Ürün', 'Araç', 'Fiyat (₺)', ''], rows.slice(0, limit).map((p) => {
        const inp = el('input', { value: showPrice(p.price), inputMode: 'decimal' }); inp.setAttribute('aria-label', `${p.name} fiyatı`);
        inp.onchange = async () => { try { const price = parsePrice(inp.value); await api('PUT', `/admin/products/${p.id}`, { ...p, price }); p.price = price; inp.value = showPrice(price); toast('Fiyat güncellendi.'); } catch (x) { inp.value = showPrice(p.price); toast(x.message); } };
        return el('tr', { className: p.active ? '' : 'off' }, el('td', { className: p.image ? 'with' : '' }, p.image ? el('img', { src: p.image, alt: '', loading: 'lazy' }) : null, el('b', { textContent: p.name }), el('div', { className: 'muted', textContent: [partByKey[p.part]?.name, p.oe && `OEM ${p.oe.split(',')[0]}`, p.maker, p.active ? '' : 'Gizli'].filter(Boolean).join(' · ') })), el('td', { textContent: cars(p) }), el('td', {}, el('div', { className: 'quick' }, inp)),
          el('td', { className: 'act' }, btn('Düzenle', () => editProduct(p), 'quiet'), btn('Sil', () => remove('Ürünü sil', `"${p.name}" (${cars(p)}) kalıcı olarak silinecek.`, `/admin/products/${p.id}`), 'quiet del')));
      })) : el('p', { textContent: 'Bu filtreye uyan ürün yok.' }), rows.length > limit ? btn('Daha fazla göster', () => { limit += 50; list(); }, 'quiet') : null || '');
    };
    list();
    return [el('div', { className: 'bar' }, field('Ara', el('input', { type: 'search', value: filter.q, oninput: set('q') })), field('Parça', select([['', 'Tümü'], ...PARTS.map((p) => [p.key, p.name])], filter.part, { onchange: set('part') })), field('Marka', select([['', 'Tümü'], ...db.brands.map((b) => [b.id, b.name])], filter.brand, { onchange: set('brand') })),
      field('Model', select([['', 'Tümü'], ...db.models.filter((m) => m.brand_id === Number(filter.brand)).map((m) => [m.id, m.name])], filter.model, { onchange: set('model'), disabled: !filter.brand })), btn('Yeni ürün', () => editProduct())), holder];
  },
  cars() {
    return [el('div', {}, btn('Yeni marka', () => editBrand())), ...db.brands.map((b) => { const ms = db.models.filter((m) => m.brand_id === b.id), warn = (n) => (n ? ` Yalnızca buna bağlı ${n} ürün de silinecek.` : ''), count = (ids) => db.products.filter((p) => !p.universal && modelsOf(p).every((x) => ids.includes(x))).length;
      return table([b.name, '', ''], [el('tr', {}, el('td', {}, el('strong', { textContent: b.name })), el('td'), el('td', { className: 'act' }, btn('Kasa ekle', () => editModel(null, b.id), 'quiet'), btn('Düzenle', () => editBrand(b), 'quiet'), btn('Sil', () => remove('Markayı sil', `${b.name} ve ${ms.length} kasası silinecek.${warn(count(ms.map((m) => m.id)))}`, `/admin/brands/${b.id}`), 'quiet del'))),
        ...ms.map((m) => el('tr', {}, el('td', { textContent: m.name }), el('td', { className: 'muted', textContent: [span(m.y1, m.y2), m.series !== m.name && `Model: ${m.series}`, BODIES[m.body]].filter(Boolean).join(' · ') }), el('td', { className: 'act' }, btn('Düzenle', () => editModel(m), 'quiet'), btn('Sil', () => remove('Kasayı sil', `${modelName(m.id)} silinecek.${warn(count([m.id]))}`, `/admin/models/${m.id}`), 'quiet del'))))]); }).map((t) => { t.querySelector('thead').remove(); return t; })];
  },
  excel() { const box = el('div', { className: 'excel' }); import('./aktar.js').then((m) => m.excelView(box, { el, btn, field, select, api, toast, db, refresh, dialog, showPrice })).catch(() => { box.textContent = 'Bu bölüm yüklenemedi. Sayfayı yenileyin.'; }); return [box]; },
  settings() {
    const F = [['business', 'İşletme adı'], ['phone', 'Telefon'], ['whatsapp', 'WhatsApp numarası'], ['address', 'Adres'], ['hours', 'Çalışma saatleri'], ['price_note', 'Fiyatların altındaki not']];
    const form = (fields, text, save) => { const err = el('p', { className: 'err' }), f = el('form', {}, ...fields, err, el('div', {}, el('button', { className: 'btn', textContent: text }))); f.onsubmit = async (e) => { e.preventDefault(); err.textContent = ''; try { await save(Object.fromEntries(new FormData(f))); await refresh(); toast('Kaydedildi.'); } catch (x) { err.textContent = x.message; } }; return f; };
    return [el('div', { className: 'settings' }, form([el('h2', { textContent: 'İşletme bilgileri' }), ...F.map(([k, l]) => field(l, el('input', { name: k, value: db.settings[k], maxLength: 200 })))], 'Kaydet', (b) => api('PUT', '/admin/settings', b)),
      form([el('h2', { textContent: 'Şifre değiştir' }), field('Mevcut şifre', el('input', { name: 'current', type: 'password', required: true, autocomplete: 'current-password' })), field('Yeni şifre (en az 8 karakter)', el('input', { name: 'password', type: 'password', required: true, minLength: 8, autocomplete: 'new-password' }))], 'Şifreyi değiştir', (b) => api('PUT', '/admin/password', b)))];
  },
};
function render() {
  $('tabs').replaceChildren(...[['products', 'Ürünler ve fiyatlar'], ['cars', 'Marka ve modeller'], ['excel', "Excel'den aktar"], ['settings', 'Ayarlar']].map(([k, t]) => { const b = el('button', { type: 'button', textContent: t, onclick: () => { tab = k; render(); } }); if (k === tab) b.setAttribute('aria-current', 'page'); return b; }));
  $('view').replaceChildren(...VIEWS[tab]());
}
async function refresh() { db = await api('GET', '/admin/all'); render(); }
async function start() {
  const s = await api('GET', '/session'); $('login').hidden = s.loggedIn; $('app').hidden = !s.loggedIn; if (s.loggedIn) return refresh();
  const f = $('loginForm'), err = f.querySelector('.err'), first = s.needsSetup; f.reset();
  $('loginTitle').textContent = first ? 'Yönetim şifrenizi belirleyin' : 'Yönetim paneli'; f.querySelector('button').textContent = first ? 'Şifreyi kaydet' : 'Giriş yap'; f.password.autocomplete = first ? 'new-password' : 'current-password';
  $('loginInfo').textContent = first ? (s.canSetup ? 'En az 8 karakter olmalı. Bu şifreyle ürünleri ve fiyatları yöneteceksiniz.' : 'İlk şifre, sitenin çalıştığı bilgisayardan belirlenmeli.') : '';
  f.onsubmit = async (e) => { e.preventDefault(); err.textContent = ''; try { await api('POST', first ? '/setup' : '/login', { password: f.password.value }); start(); } catch (x) { err.textContent = x.message; } };
}
$('logout').onclick = async () => { await api('POST', '/logout'); start(); };
start().catch((e) => { $('login').hidden = false; $('loginForm').querySelector('.err').textContent = e.message; });
