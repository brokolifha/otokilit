import { PARTS, partByKey, BODIES } from './parts.js';
import { FAQ } from './icerik.js';
import { span, years, covers, SURE } from './uyum.js';
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null && k !== '')); return e; };
const lower = (s) => s.toLocaleLowerCase('tr'), bare = (s) => lower(s).replace(/[\s.\-]/g, '');
const money = (n) => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
const nameOf = (part) => (body === 'ticari' && partByKey[part].van) || partByKey[part].name;
const label = (part, side) => { const n = nameOf(part); if (!partByKey[part].sided || !side || (body === 'ticari' && part === 'arka_kapi_kilidi')) return n; return `${side === 'sol' ? 'Sol' : 'Sağ'} ${lower(n[0])}${n.slice(1)}`; };
const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); };
const photo = (src, alt, cls = 'pic') => el('span', { className: cls }, el('img', { src, alt, loading: 'lazy', decoding: 'async', width: 400, height: 400 }));

let body = 'otomobil', data = null, pick = null, scene = null, req = 0;

/* ---- araç ve fiyat sorgusu ---- */
const ICON = { on_kapi_kilidi: 'M4 20V9l6-5h9v16zM4 11h15M14 14h3', arka_kapi_kilidi: 'M5 20V4h8l6 6v10h-4a4 4 0 0 0-4 0zM5 11h14M8 14h3', bagaj_kilidi: 'M3 17V9l5-4h13v12zM3 11h18M10 14h4', kaput_kilidi: 'M3 18v-5l5-3h13v8zM8 10 18 4M10 15h4', merkezi_kilit: 'M8 11h8v6H8zM10 11V9a2 2 0 0 1 4 0v2M5 6a9 9 0 0 0 0 13M19 6a9 9 0 0 1 0 13' };
for (const p of PARTS) {
  const b = el('button', { className: 'chip', type: 'button', onclick: () => choose(p.key, p.sided ? pick?.side || 'sol' : '') }); b.dataset.part = p.key; b.setAttribute('aria-pressed', 'false');
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[p.key]}"/></svg><span></span>`; $('parts').append(b);
}
const names = () => { for (const b of $('parts').children) b.lastChild.textContent = nameOf(b.dataset.part); }; names();
// Seçilen model ve yıla uyan kasalar. Yıl "bilmiyorum" ise modelin bütün kasaları.
const inSeries = () => data?.models.filter((m) => m.body === body && m.brand_id === Number($('brand').value) && m.series === $('model').value) ?? [];
const currentYear = () => Number($('modelYear').value) || null;
const currentCars = () => (!$('modelYear').value ? [] : inSeries().filter((m) => !currentYear() || covers(null, m, currentYear())));
function setBody(kind) {
  if (kind !== body) touched(); body = kind; for (const b of $('bodies').children) b.setAttribute('aria-pressed', b.dataset.body === kind);
  names(); if (pick) $('partTitle').textContent = label(pick.part, pick.side);
  return scene?.setBody(kind).then(() => { if (body === kind && pick) { scene.select(pick.part, pick.side); scene.glow(boot); } }).catch(() => { $('hint').textContent = 'Bu araç yüklenemedi. Parçayı listeden seçebilirsiniz.'; });
}
for (const [k, t] of Object.entries(BODIES)) {
  const b = el('button', { type: 'button', textContent: t, onclick: () => changeBody(k) });
  b.dataset.body = k; b.setAttribute('aria-pressed', k === body); $('bodies').append(b);
}
// Araç tipi değişince listeler yalnızca o tipi gösterir. Marka o tipte de varsa seçili kalır, model yeniden seçilir.
function changeBody(k) { if (k === body) return; const old = $('brand').value; setBody(k); fillBrands(old); }
function fillBrands(keep = '') {
  if (!data) return; const has = new Set(data.models.filter((m) => m.body === body).map((m) => m.brand_id)), list = data.brands.filter((b) => has.has(b.id));
  $('brand').replaceChildren(new Option('Marka seçin', ''), ...list.map((b) => new Option(b.name, b.id))); $('brand').value = list.some((b) => String(b.id) === String(keep)) ? keep : ''; $('brand').onchange();
}
const KIND = { otomobil: ['otomobiller', 'Otomobil'], suv: ["SUV'lar", 'SUV'], ticari: ['ticari araçlar', 'Ticari'] };
function others() {
  const b = Number($('brand').value), n = (k) => new Set(data.models.filter((m) => m.body === k && (!b || m.brand_id === b)).map((m) => `${m.brand_id}|${m.series}`)).size, list = Object.keys(BODIES).filter((k) => k !== body && n(k));
  $('others').hidden = !list.length; $('others').replaceChildren(el('span', { textContent: `Yalnızca ${KIND[body][0]}. Diğerleri:` }), ...list.map((k) => el('button', { type: 'button', textContent: b ? `${KIND[k][1]} (${n(k)})` : KIND[k][1], onclick: () => { changeBody(k); $('model').disabled ? $('brand').focus() : $('model').focus(); } })));
}
function choose(part, side = '', keep = false) {
  // Açık parçaya yeniden basınca kapanır ve seçim kalkar
  if (!keep && pick?.part === part && (pick.side === side || !partByKey[part].sided)) { pick = null; $('partTitle').textContent = 'Hangi kilidi arıyorsunuz?'; for (const b of $('parts').children) b.setAttribute('aria-pressed', 'false'); scene?.clear(); return prices(); }
  pick = { part, side }; touched(); $('partTitle').textContent = label(part, side);
  for (const b of $('parts').children) b.setAttribute('aria-pressed', b.dataset.part === part);
  scene?.select(part, side); prices();
}
$('zoomIn').onclick = () => { touched(); scene?.zoom(1); }; $('zoomOut').onclick = () => scene?.zoom(-1);
const touched = () => $('stage').classList.add('touched');
const message = (t, extra) => $('results').replaceChildren(el('p', { className: 'muted', textContent: t }), ...(extra ? [extra] : []));
const tag = (price = '') => { if (!pick) return; const [a, b] = $('tag').children; a.textContent = label(pick.part, pick.side); b.textContent = price; b.hidden = !price; scene?.refresh(); };
const answers = { car: '', type: '' }, UNSURE = '?', OTHER = '-';
// Soru yalnızca yanıtı sonucu değiştirecekse sorulur
function question(key, title, options) {
  const box = el('div', { className: 'q' }, el('b', { textContent: title }));
  const row = el('div', { className: 'pills' }, ...[...options, [UNSURE, 'Emin değilim']].map(([v, t]) => { const b = el('button', { type: 'button', textContent: t, onclick: async () => { answers[key] = v; if (key === 'car') answers.type = ''; await prices(); $('results').querySelector(`[data-q="${key}"][aria-pressed=true]`)?.focus({ preventScroll: true }); } }); b.dataset.q = key; b.setAttribute('aria-pressed', answers[key] === v); return b; }));
  row.setAttribute('role', 'group'); row.setAttribute('aria-label', title); box.append(row); return box;
}
let boot = false; const glow = (v) => { boot = v; scene?.glow(v); };
async function prices() {
  const id = ++req, year = currentYear(); let cars = currentCars(); tag(); if (!cars.length) glow(false); if (!data) return;
  if (!pick) return message(cars.length ? 'Şimdi araçtan veya listeden bir kilit seçin.' : 'Araçtaki kilit simgelerine dokunun ya da yukarıdan seçin. Sonra aracınızı belirtin.');
  if (!$('model').value) return message('Aracınıza uyan kilidi görmek için marka, model ve yıl seçin.');
  if (!$('modelYear').value) return message('Aynı modelin kilidi yıla göre değişir. Model yılını seçin.');
  let list; try { list = await get(`/api/products?part=${pick.part}&models=${cars.map((m) => m.id)}`); } catch { if (id === req) message('Fiyatlar alınamadı.', el('button', { className: 'btn quiet', type: 'button', textContent: 'Tekrar dene', onclick: prices })); return; }
  if (id !== req) return;
  const car = (f) => cars.find((m) => m.id === f.model_id), narrow = (ok) => { list = list.map((p) => ({ ...p, fitments: p.fitments.filter(ok) })).filter((p) => p.universal || p.fitments.length); };
  narrow((f) => !year || covers(f, car(f), year)); const asks = [];
  const sets = new Set(cars.map((m) => list.filter((p) => p.fitments.some((f) => f.model_id === m.id)).map((p) => p.id).join()));
  if (sets.size > 1) {
    if (!cars.some((m) => String(m.id) === answers.car) && answers.car !== UNSURE) answers.car = ''; asks.push(question('car', year ? `${year} yılında ${cars.length > 2 ? 'birkaç' : 'iki'} kasa satıldı. Sizinki hangisi?` : 'Kasanız hangisi?', cars.map((m) => [String(m.id), [m.name, span(m.y1, m.y2)].filter(Boolean).join(', ')])));
    if (!answers.car) return $('results').replaceChildren(...asks);
    if (answers.car !== UNSURE) narrow((f) => String(f.model_id) === answers.car);
  } else answers.car = '';
  const types = [...new Set(list.flatMap((p) => p.fitments.map((f) => f.variant)).filter(Boolean))];
  if (types.length) {
    if (![...types, OTHER, UNSURE].includes(answers.type) || (answers.type === OTHER && types.length > 1)) answers.type = ''; asks.push(question('type', 'Aracınızın tipi hangisi?', [...types.map((t) => [t, t]), ...(types.length === 1 ? [[OTHER, 'Diğer']] : [])]));
    if (!answers.type) return $('results').replaceChildren(...asks);
    if (answers.type !== UNSURE) narrow((f) => !f.variant || f.variant === answers.type);
  } else answers.type = '';
  const open = [answers.car, answers.type].includes(UNSURE) || !year, chosen = cars.find((m) => String(m.id) === answers.car) ?? (cars.length === 1 ? cars[0] : null);
  if (pick.part === 'merkezi_kilit') glow(list.length > 0 && list.every((p) => /bagaj/i.test(p.info))); // motor yalnızca bagajdaysa kapılar parlamasın
  if (list[0]?.price != null) tag(list.length > 1 ? `${money(list[0].price)} ve üzeri` : money(list[0].price));
  if (innerWidth < 940) requestAnimationFrame(() => $('results').scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  const name = [$('brand').selectedOptions[0].text, chosen?.name ?? $('model').value, year && `${year} model`, ![UNSURE, OTHER, ''].includes(answers.type) && answers.type].filter(Boolean).join(' '), wa = whatsapp(`Merhaba, ${name} için ${lower(label(pick.part, pick.side))} hakkında bilgi almak istiyorum.`);
  const motor = pick.part !== 'merkezi_kilit' && pick.part !== 'kaput_kilidi' && items.some((p) => p.part === 'merkezi_kilit' && p.fitments.some((f) => { const m = car(f); return m && (!year || covers(f, m, year)); })) ? [el('button', { className: 'btn quiet', type: 'button', textContent: 'Merkezi kilit motoruna bak', onclick: () => choose('merkezi_kilit') })] : [];
  if (!list.length) return $('results').replaceChildren(...asks, el('p', { className: 'muted', textContent: 'Bu araç için kayıtlı ürün yok. Kilidin üzerindeki numarayı bize yazın, bulalım.' }), ...motor, ...(wa ? [wa] : []));
  let doubt = false;
  const rows = list.map((p, i) => {
    const f = p.fitments.find((x) => x.sure) ?? p.fitments[0], check = !p.universal && !f.sure; doubt ||= check;
    const why = p.universal ? 'Tüm araçlar' : `${[car(f).name, span(...years(f, car(f)))].filter(Boolean).join(', ')}${f.variant ? `, ${f.variant}` : ''}`;
    const row = el('article', { className: 'item' }, p.image ? photo(p.image, '', 'thumb') : null, el('div', {}, el('b', { textContent: p.name }), el('p', { className: 'why', textContent: why }), check ? el('p', { className: 'check', textContent: 'Uyumu teyit edilmeli' }) : null, el('p', { textContent: [p.maker, p.oe && `OEM ${p.oe}`, p.alt && `Yan sanayi ${p.alt}`, p.info].filter(Boolean).join('\n') })), el('span', { className: p.price == null ? 'price none' : 'price', textContent: p.price == null ? 'Fiyat sorun' : money(p.price) }));
    row.style.animationDelay = `${i * 50}ms`; return row;
  });
  const many = list.filter((p) => p.oe || p.alt).length > 1;
  $('results').replaceChildren(...asks, ...(open || many || doubt ? [el('p', { className: 'note', textContent: open ? 'Kesin sonuç için kilidin üzerindeki parça numarasını aşağıdakilerle karşılaştırın.' : many ? 'Bu araçta birden fazla kilit tipi var. Kilidinizin üzerindeki numarayla eşleşeni seçin.' : 'Almadan önce kilidin üzerindeki parça numarasını bize yazın, uyumu teyit edelim.' })] : []), ...rows,
    ...(data.settings.price_note && list.some((p) => p.price != null) ? [el('p', { className: 'note', textContent: data.settings.price_note })] : []), ...motor, ...(wa ? [wa] : []));
}
const waNumber = () => { let n = (data?.settings.whatsapp ?? '').replace(/\D/g, ''); if (n.length === 11 && n[0] === '0') n = `9${n}`; else if (n.length === 10) n = `90${n}`; return n; };
const waLink = (text) => `https://wa.me/${waNumber()}?text=${encodeURIComponent(text)}`;
const whatsapp = (text) => (waNumber() ? el('a', { className: 'btn', target: '_blank', rel: 'noopener', textContent: "WhatsApp'tan sor", href: waLink(text) }) : null);

$('brand').onchange = () => {
  const id = Number($('brand').value), list = [...new Set(data.models.filter((m) => m.body === body && m.brand_id === id).map((m) => m.series))]; others();
  $('model').replaceChildren(new Option(!id ? 'Önce marka seçin' : list.length ? 'Model seçin' : 'Kayıtlı model yok', ''), ...list.map((n) => new Option(n, n)));
  $('model').disabled = !list.length; if (list.length === 1) $('model').selectedIndex = 1; onModel();
};
function onModel() {
  const gens = inSeries(), now = new Date().getFullYear(), known = gens.filter((m) => m.y1), set = new Set(known.flatMap((m) => Array.from({ length: Math.max(0, (m.y2 ?? now) - m.y1 + 1) }, (_, i) => m.y1 + i)));
  $('modelYear').replaceChildren(new Option(gens.length ? 'Yıl seçin' : 'Önce model seçin', ''), ...[...set].sort((a, b) => b - a).map((y) => new Option(y, y)), ...(gens.length ? [new Option(set.size ? 'Yılını bilmiyorum' : 'Tüm yıllar', 'all')] : []));
  $('modelYear').disabled = !gens.length; if (gens.length && !set.size) $('modelYear').selectedIndex = 1; onYear();
}
function onYear() { answers.car = answers.type = ''; prices(); }
$('model').onchange = onModel; $('modelYear').onchange = onYear;

/* ---- ürün kataloğu ---- */
let items = [], show = { kind: '', make: '', type: '', q: '', all: 0 };
const short = (n) => (n === 'Volkswagen' ? 'VW' : n), carOf = (id) => data.models.find((m) => m.id === id), makeOf = (m) => data.brands.find((b) => b.id === m.brand_id).name;
// Ürünün uyduğu araçlar: her kasa ve tip bir satır, yıllar yan yana
function fitLines(p) {
  const by = new Map(), from = (f) => years(f, carOf(f.model_id) ?? {})[0] ?? 0; for (const f of [...p.fitments].sort((a, b) => from(a) - from(b))) { const m = carOf(f.model_id); if (!m) continue; const k = `${short(makeOf(m))} ${m.name}${f.variant ? `, ${f.variant}` : ''}`; by.set(k, [...(by.get(k) ?? []), [span(...years(f, m)), f.sure ? '' : SURE].filter(Boolean).join(' ')]); }
  return [...by].map(([k, y]) => [k, y.join(', ')]);
}
const fitText = (p) => { if (p.fits) return p.fits; if (p.universal) return 'Tüm araçlar'; const n = [...new Set(p.fitments.map((f) => { const m = carOf(f.model_id); return m ? `${short(makeOf(m))} ${m.name}` : ''; }).filter(Boolean))]; return n.length > 4 ? `${n.slice(0, 3).join(', ')} ve ${n.length - 3} araç daha` : n.join(', '); };
const kindOf = (p) => (p.part === 'bagaj_kilidi' ? 'Bagaj' : p.part === 'kaput_kilidi' ? 'Kaput' : p.part === 'merkezi_kilit' ? 'Merkezi' : 'Kapı');
function pills(box, key, list) {
  $(box).replaceChildren(...[['', 'Tümü'], ...list].map(([v, t]) => { const b = el('button', { type: 'button', textContent: t, onclick: () => { show[key] = v; show.all = 0; for (const x of $(box).children) x.setAttribute('aria-pressed', x === b); drawGrid(); } }); b.setAttribute('aria-pressed', show[key] === v); return b; }));
}
function drawGrid() {
  const q = bare(show.q), list = items.filter((p) => (!show.kind || kindOf(p) === show.kind) && (p.universal || p.cars.some((m) => (!show.make || String(m.brand_id) === show.make) && (!show.type || m.body === show.type))) && (!q || p.words.includes(q)));
  const step = 3 * getComputedStyle($('grid')).gridTemplateColumns.split(' ').length, cut = list.slice(0, show.all ? step + show.all * 24 : step);
  $('count').textContent = items.length ? (list.length ? `${list.length} ürün` : 'Bu aramaya uyan ürün yok. Parça numaranızı bize yazın, bulalım.') : '';
  $('grid').replaceChildren(...cut.map((p) => el('button', { type: 'button', className: 'card', onclick: () => detail(p) }, p.image ? photo(p.image, '') : el('span', { className: 'pic' }), el('span', { className: 'txt' }, el('b', { textContent: p.name }), el('span', { textContent: fitText(p) }), el('small', { textContent: (p.oe || p.alt || '').split(',')[0] })), p.price != null ? el('strong', { textContent: money(p.price) }) : null)));
  $('more').hidden = cut.length === list.length; $('more').textContent = list.length - cut.length > 24 ? `24 ürün daha göster (${list.length - cut.length} kaldı)` : `Kalan ${list.length - cut.length} ürünü göster`;
}
$('more').onclick = () => { const n = $('grid').children.length; show.all++; drawGrid(); $('grid').children[n]?.focus({ preventScroll: true }); };
$('q').oninput = (e) => { show.q = e.target.value; show.all = 0; drawGrid(); };
function detail(p) {
  const d = $('sheet'), row = (t, v) => (v ? el('div', {}, el('dt', { textContent: t }), el('dd', { textContent: v })) : null);
  const x = el('button', { type: 'button', className: 'x', onclick: () => d.close() }); x.setAttribute('aria-label', 'Kapat'); x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  d.replaceChildren(x, p.image ? photo(p.image, p.name) : '', el('div', { className: 'body' }, el('h3', { textContent: p.name }), el('p', { className: p.price == null ? 'price none' : 'price', textContent: p.price == null ? 'Fiyat için bize yazın' : money(p.price) }),
    el('dl', {}, p.fitments.length ? el('div', {}, el('dt', { textContent: 'Uyumlu araçlar' }), el('dd', {}, el('ul', { className: 'fits' }, ...fitLines(p).map(([n, y]) => el('li', {}, el('span', { textContent: n }), el('span', { textContent: y })))))) : row('Uyumlu araçlar', fitText(p)), row('OEM numaraları', p.oe), row('Yan sanayi numaraları', p.alt), row('Üretici', p.maker), row('Not', p.info)),
    el('div', { className: 'acts' }, whatsapp(`Merhaba, ${p.name} (${p.oe.split(',')[0] || fitText(p)}) hakkında bilgi almak istiyorum.`), el('button', { type: 'button', className: 'btn quiet', textContent: 'Araçta göster', onclick: () => { d.close(); $('sorgu').scrollIntoView({ behavior: 'smooth' }); if (p.cars.length && !p.cars.some((m) => m.body === body)) changeBody(p.cars[0].body); choose(p.part, partByKey[p.part].sided ? 'sol' : '', true); } }))));
  d.showModal();
}
$('sheet').onclick = (e) => { if (e.target === $('sheet')) $('sheet').close(); };

/* ---- bilgi merkezi, menü, iletişim ---- */
$('faq').append(...FAQ.map(([q, a], i) => { const d = el('details', { name: 'sss', open: i === 0 }, el('summary', { textContent: q }), el('p', { textContent: a })); return d; }));
const menu = (open) => { $('top').classList.toggle('open', open); $('burger').setAttribute('aria-expanded', open); };
$('burger').onclick = () => menu(!$('top').classList.contains('open')); $('nav').onclick = (e) => { if (e.target.tagName === 'A') menu(false); };
addEventListener('keydown', (e) => { if (e.key === 'Escape') menu(false); });
$('year').textContent = new Date().getFullYear();
$('form').onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target); if (waNumber()) window.open(waLink(`Merhaba, ben ${f.get('ad')}.\nTelefon: ${f.get('tel')}\n${f.get('mesaj')}`), '_blank', 'noopener'); };

async function loadCatalog() {
  try { data = await get('/api/catalog'); } catch { return message('Araç listesi alınamadı.', el('button', { className: 'btn quiet', type: 'button', textContent: 'Tekrar dene', onclick: loadCatalog })); }
  if (data.models.some((m) => !m.series)) { data = null; return message('Site güncellendi. Siteyi çalıştıran Baslat.bat penceresini kapatıp yeniden açın, sonra sayfayı yenileyin.'); }
  $('panelLink').hidden = !data.panel; // yalnızca kendi bilgisayarınızda görünür
  const s = data.settings; document.querySelector('[data-business]').textContent = s.business;
  if (s.phone) { const href = `tel:${s.phone.replace(/[^\d+]/g, '')}`; for (const [a, t] of [[$('call'), $('callText')], [$('tel'), $('tel')]]) { a.href = href; t.textContent = s.phone; a.hidden = false; } }
  $('contact').textContent = [s.address, s.hours].filter(Boolean).join('\n'); $('form').hidden = !waNumber();
  const https = (u) => /^https:\/\//.test(u); $('links').replaceChildren(...[s.email && [s.email, `mailto:${s.email}`], https(s.map) && ['Yol tarifi', s.map], s.instagram && ['Instagram', `https://www.instagram.com/${encodeURIComponent(s.instagram)}/`]].filter(Boolean).map(([t, href]) => el('a', { textContent: t, href, ...(https(href) ? { target: '_blank', rel: 'noopener' } : {}) })));
  $('notice').textContent = s.notice ?? ''; $('notice').hidden = !s.notice; if (s.hide_prices) document.querySelector('.lead h1').textContent = 'Kilidi seçin, ürünü görün.';
  const facts = [1, 2, 3, 4].map((i) => [s[`fact${i}`], s[`fact${i}_text`]]).filter(([t]) => t); if (s.fact1 !== undefined) { $('facts').replaceChildren(...facts.map(([t, x]) => el('li', {}, el('b', { textContent: t }), el('span', { textContent: x })))); $('facts').hidden = !facts.length; }
  fillBrands($('brand').value);
  try { items = await get('/api/katalog'); } catch { $('count').textContent = 'Ürünler alınamadı. Sayfayı yenileyin.'; return; }
  for (const p of items) { const ms = p.fitments.map((f) => carOf(f.model_id)).filter(Boolean); p.cars = ms; p.brands = new Set(ms.map((m) => String(m.brand_id))); p.words = bare(`${p.name} ${p.fits} ${p.oe} ${p.alt} ${p.maker} ${ms.map((m) => `${short(makeOf(m))} ${m.name} ${makeOf(m)} ${m.series}`).join(' ')}`); }
  const used = new Set(items.flatMap((p) => [...p.brands])), kinds = [...new Set(items.map(kindOf))];
  $('urunler').hidden = !items.length; pills('kinds', 'kind', kinds.map((k) => [k, k === 'Merkezi' ? 'Merkezi kilit' : `${k} kilitleri`])); pills('types', 'type', Object.entries(BODIES).filter(([k]) => items.some((p) => p.cars.some((m) => m.body === k)))); pills('makes', 'make', data.brands.filter((b) => used.has(String(b.id))).map((b) => [String(b.id), b.name])); drawGrid();
}
loadCatalog();

// 3B kod ayrı dosyadadır; form, fiyatlar ve ürünler onu beklemeden çalışır
requestAnimationFrame(() => setTimeout(async () => {
  try {
    const { startScene, COLORS } = await import('./scene.js');
    scene = await startScene({ canvas: $('car'), stage: $('stage'), spots: $('spots'), tag: $('tag'), label, onPick: choose, onTouch: touched, onZoom: (z) => { $('zoomIn').disabled = z < .6; $('zoomOut').disabled = z === 1; }, onBusy: (on) => { $('load').classList.toggle('on', on); } });
    $('stage').classList.add('ready'); $('hint').textContent = 'Döndürmek için sürükleyin, kilide dokunun';
    for (const [name, hex] of Object.entries(COLORS)) { const b = el('button', { type: 'button', title: name, onclick: () => { scene.setColor(hex); for (const x of $('colors').children) x.setAttribute('aria-pressed', x === b); } }); b.style.setProperty('--c', hex); b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', !$('colors').children.length); $('colors').append(b); }
    if (body !== 'otomobil') await setBody(body); else if (pick) scene.select(pick.part, pick.side);
  } catch (e) { console.error(e); document.body.classList.add('no3d'); $('hint').textContent = '3B araç bu cihazda açılamadı. Kilidi listeden seçebilirsiniz.'; }
}));
