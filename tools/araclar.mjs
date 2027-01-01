// vinish.dev modellerini (CC BY 4.0) siteye hazırlar. Yalnızca modeller değişecekse gerekir:
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
//   node tools/araclar.mjs <indirilen klasör> web/public/araclar
import { NodeIO, Document, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, dedup, palette, join, weld, simplify, reorder, quantize, textureCompress, unpartition } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const [src, out] = process.argv.slice(2);
const node = (d, n) => d.getRoot().listNodes().find((x) => x.getName() === n);

/* üçgen torbası: her köşe [x,y,z, nx,ny,nz, u,v] */
function read(prim) {
  const A = ['POSITION', 'NORMAL', 'TEXCOORD_0'].map((k) => prim.getAttribute(k)), I = prim.getIndices(), n = I ? I.getCount() : A[0].getCount(), t = [];
  const vert = (i) => { i = I ? I.getScalar(i) : i; return [...A[0].getElement(i, []), ...(A[1] ? A[1].getElement(i, []) : [0, 1, 0]), ...(A[2] ? A[2].getElement(i, []) : [0, 0])]; };
  for (let i = 0; i < n; i += 3) t.push([vert(i), vert(i + 1), vert(i + 2)]); return t;
}
function write(doc, buf, mat, tris) {
  const f = tris.flat(), acc = (o, n, type) => doc.createAccessor().setBuffer(buf).setType(type).setArray(new Float32Array(f.flatMap((v) => v.slice(o, o + n))));
  const p = doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc(0, 3, 'VEC3')).setAttribute('NORMAL', acc(3, 3, 'VEC3'));
  if (mat.getBaseColorTexture() || mat.getNormalTexture()) p.setAttribute('TEXCOORD_0', acc(6, 2, 'VEC2')); return p;
}
function islands(tris) {
  const par = [], id = new Map(), f = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  const key = (v) => { const k = `${Math.round(v[0] * 2000)},${Math.round(v[1] * 2000)},${Math.round(v[2] * 2000)}`; if (!id.has(k)) { id.set(k, par.length); par.push(par.length); } return id.get(k); };
  const ks = tris.map((t) => { const [a, b, c] = t.map(key); par[f(a)] = f(b); par[f(c)] = f(b); return a; }), m = new Map();
  tris.forEach((t, i) => { const r = f(ks[i]); let o = m.get(r); if (!o) m.set(r, o = { tris: [], a: [9, 9, 9], b: [-9, -9, -9] }); o.tris.push(t); for (const v of t) for (let j = 0; j < 3; j++) { o.a[j] = Math.min(o.a[j], v[j]); o.b[j] = Math.max(o.b[j], v[j]); } });
  return [...m.values()].map((o) => ({ ...o, c: o.a.map((x, i) => (x + o.b[i]) / 2), s: o.a.map((x, i) => o.b[i] - x) }));
}
// Bir dışbükey çokgenle (z,y düzleminde) kes: içi → inn, dışı → outn, kesim kenarı → seg
const mix = (p, q, t) => p.map((x, i) => x + (q[i] - x) * t);
function cut(tri, poly, inn, outn, seg) {
  let cur = tri;
  for (let i = 0; i < poly.length && cur.length; i++) {
    const [a, b] = [poly[i], poly[(i + 1) % poly.length]], d = (v) => (b[0] - a[0]) * (v[1] - a[1]) - (b[1] - a[1]) * (v[2] - a[0]);
    const I = [], O = [], X = [];
    cur.forEach((p, k) => { const q = cur[(k + 1) % cur.length], dp = d(p), dq = d(q); (dp >= 0 ? I : O).push(p); if ((dp >= 0) !== (dq >= 0)) { const m = mix(p, q, dp / (dp - dq)); I.push(m); O.push(m); X.push(m); } });
    for (let k = 2; k < O.length; k++) outn.push([O[0], O[k - 1], O[k]]);
    if (X.length === 2 && !a[2]) seg?.push(X); cur = I;
  }
  for (let k = 2; k < cur.length; k++) inn.push([cur[0], cur[k - 1], cur[k]]);
}
const cutAll = (tris, polys, seg) => { const inn = []; let rest = tris; for (const p of polys) { const o = []; for (const t of rest) cut(t, p, inn, o, seg); rest = o; } return [inn, rest]; };
const inside = ([, y, z], polys) => polys.some((p) => p.every((a, i) => { const b = p[(i + 1) % p.length]; return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (z - a[0]) >= 0; }));

// Kaputun altı boş olan modellere sedanın motor bölümü ölçeklenip yerleştirilir
async function engine(to) {
  const taxi = await io.read(`${src}/o-city-taxi.glb`), parts = node(taxi, 'Body').getMesh().listPrimitives().filter((p) => /^(Engine|Hose|Fluid|Radiator|Bay)/.test(p.getMaterial().getName())).map((p) => [p.getMaterial(), read(p)]);
  const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const [, t] of parts) for (const v of t.flat()) for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], v[j]); hi[j] = Math.max(hi[j], v[j]); }
  return parts.map(([m, t]) => [{ name: m.getName(), color: m.getBaseColorTexture() ? [.03, .03, .03, 1] : m.getBaseColorFactor(), metal: m.getMetallicFactor(), rough: m.getRoughnessFactor() }, t.map((x) => x.map((v) => [...[0, 1, 2].map((j) => to[j][0] + ((v[j] - lo[j]) / (hi[j] - lo[j])) * (to[j][1] - to[j][0])), ...v.slice(3)]))]);
}
const flat = (doc, m) => doc.createMaterial(m.name).setBaseColorFactor(m.color).setMetallicFactor(m.metal).setRoughnessFactor(m.rough);

/* ---- ticari: kaput gövdeden ayrılır, kapıların önünden geçen yan çıta kaldırılır ---- */
async function van() {
  const doc = await io.read(`${src}/o-vip-luxury-van.glb`), root = doc.getRoot(), buf = root.listBuffers()[0], body = node(doc, 'VIP_Van').setName('Body'), me = body.getMesh(), prims = Object.fromEntries(me.listPrimitives().map((p) => [p.getMaterial().getName(), p]));
  const set = (name, tris) => { const p = prims[name]; me.addPrimitive(write(doc, buf, p.getMaterial(), tris)); me.removePrimitive(p); };
  set('Chrome', islands(read(prims.Chrome)).filter((o) => o.s[2] < 3).flatMap((o) => o.tris));
  const line = islands(read(prims.Gap)).find((o) => o.a[2] > 2.1 && o.s[0] > 1.6 && o.s[2] > .5).tris.flat().map((v) => [v[2], v[0]]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const half = (pts) => { const h = []; for (const p of pts) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (p[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (p[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; }, poly = [...half(line), ...half([...line].reverse())];
  const swap = (v) => [v[1], v[0], ...v.slice(2)], hood = [], stay = [];
  for (const t of read(prims.Paint_Obsidian)) { if (t.some((v) => v[1] < .95 || v[1] > 1.24 || v[2] < 2.1 || v[4] < .2)) { stay.push(t); continue; } const i = [], o = []; cut(t.map(swap), poly, i, o); hood.push(...i.map((x) => x.map(swap))); stay.push(...o.map((x) => x.map(swap))); }
  set('Paint_Obsidian', stay); const P = [0, 1.2, 2.2];
  root.listScenes()[0].addChild(doc.createNode('Bonnet').setTranslation(P).setExtras({ open: { axis: [1, 0, 0], deg: -50 } }).setMesh(doc.createMesh('Bonnet').addPrimitive(write(doc, buf, prims.Paint_Obsidian.getMaterial(), hood.map((t) => t.map((v) => [v[0], v[1] - P[1], v[2] - P[2], ...v.slice(3)]))))));
  for (const [m, t] of await engine([[-.82, .82], [.6, .985], [2.1, 2.76]])) me.addPrimitive(write(doc, buf, flat(doc, m), t));
  return doc;
}

/* ---- köşeli SUV: kapılar, kaput ve arka kapı tek gövdeden ayrılır, arazi aksesuarları atılır ---- */
async function boxy() {
  const doc = await io.read(`${src}/boxy-off-roader.glb`), root = doc.getRoot(), buf = root.listBuffers()[0], body = node(doc, 'Body'), scene = root.listScenes()[0];
  const mats = Object.fromEntries(root.listMaterials().map((m) => [m.getName(), m])), bag = {}; // düğüm → malzeme → üçgenler
  const put = (n, m, t) => { if (t.length) ((bag[n] ??= {})[m] ??= []).push(...t); };
  // [z, y, iç kenar mı] saat yönünün tersine; iç kenarda kapı kalınlığı çizilmez
  const F = [[[-.13, .47], [.9, .47], [.9, 1.14, 1], [-.13, 1.14]], [[-.13, 1.14, 1], [.75, 1.14], [.375, 1.79], [-.13, 1.80]]];
  const rear = (g) => [[[-.885 + g, .47 + g], [-.1, .47 + g], [-.1, .92, 1], [-.885 + g, .92]], [[-.885 + g, .92, 1], [-.1, .92], [-.1, 1.02, 1], [-.985 + g, 1.02]], [[-.985 + g, 1.02, 1], [-.1, 1.02], [-.1, 1.80 - g], [-.985 + g, 1.80 - g]]];
  const R = rear(0), R2 = rear(.007), CUT = /^(Paint|Skin|Seal|Glass|Frit|Plastic|Gap|Handle_Cup|Trim|Speaker|Piano|Chrome|Mirror|Mirror_Case|Lamp_Amber|Satin)/;
  const deep = (seg, s, w) => seg.flatMap(([p, q]) => { const n = [0, 0, 0], i = (v) => { const r = [...v]; r[0] -= s * w; return r; }, a = [...p], b = [...q], e = [b[2] - a[2], b[1] - a[1]], l = Math.hypot(...e) || 1; n[1] = e[0] / l; n[2] = -e[1] / l; for (const v of [a, b]) [v[3], v[4], v[5]] = n; const c = i(a), d = i(b); return [[a, b, c], [b, d, c]]; });
  const both = (t) => t.flatMap((q) => [q, [...q].reverse()]);
  for (const prim of body.getMesh().listPrimitives()) {
    const m = prim.getMaterial().getName();
    for (const o of islands(read(prim))) {
      const { a, b, c, s, tris } = o, side = c[0] > 0 ? 'L' : 'R', sg = c[0] > 0 ? 1 : -1, ax = Math.min(Math.abs(a[0]), Math.abs(b[0]));
      if (m === 'Skin' && s[0] > 1.6 && a[2] > .7) for (const v of tris.flat()) v[0] = Math.sign(v[0]) * Math.min(.8, Math.abs(v[0])); // açılan kapıya değmesin
      if (((a[1] > 1.885 && b[1] > 2) || c[1] > 1.95) && m !== 'Paint_White') continue; // port bagaj, ışık barı, tavan kutusu
      if (c[1] > 1.2 && ax > .84 && /Plastic|Steel|Rubber|Gap|Dark|Mesh|Under/.test(m) && c[2] > .5 && s[1] > .3) continue; // şnorkel
      if (m === 'Plastic' && a[2] < -2.14 && a[0] > .45 && b[0] < .8) continue; // merdiven
      if (c[2] > 2.13 && b[1] > .72 && /Plastic|Steel|Rubber/.test(m)) continue; // ön koruma demiri
      if (/^Caliper_Red/.test(m)) continue; // çeki kancaları
      if (a[2] > .86 && b[1] > 1 && a[1] > 1 && c[1] > 1.02 && /Paint|Gap/.test(m)) { put('Bonnet', m, tris); continue; }
      if (b[2] < -1.9 && s[0] > 1.0 && a[1] > .6 && /Paint|Skin|Seal|Glass|Frit|Gap/.test(m) || (b[2] < -2.0 && Math.abs(c[0]) < .3 && c[1] > .8 && !/Paint_White/.test(m)) || (/Handle|Plate|Wiper/.test(m) && b[2] < -2 && a[1] > .64 && Math.abs(c[0]) < .7)) { put('Tailgate', m, tris); continue; }
      if (!CUT.test(m) || ax < .69 || a[0] * b[0] < 0) { if (m === 'Gap' && s[0] > 1.6 && s[2] > 3) sides(m, tris); else put('Body', m, tris); continue; }
      if (ax > .9 && c[1] > 1.1 && c[1] < 1.5 && c[2] > .4 && c[2] < .8) { put(`Door_F${side}`, m, tris); continue; } // ayna
      if (s[2] < .3 && !/Paint/.test(m)) { put(inside([0, c[1], c[2] + .02], F) ? `Door_F${side}` : inside(c, R) ? `Door_R${side}` : 'Body', m, tris); continue; }
      if (/Paint/.test(m) && s[2] < .12) { put(c[2] < 0 && c[2] > -.3 ? `Door_R${side}` : 'Body', m, tris); continue; } // menteşe
      split(m, tris, side, sg, /^Plastic/.test(m) && b[2] < -.88 && b[1] < 1);
    }
  }
  function sides(m, tris) { for (const t of tris) { const x = (t[0][0] + t[1][0] + t[2][0]) / 3; if (Math.abs(x) > .69) split(m, [t], x > 0 ? 'L' : 'R', Math.sign(x)); else put('Body', m, [t]); } }
  function split(m, tris, side, sg, keep) {
    if (keep) return put('Body', m, tris);
    const paint = /Paint/.test(m), e1 = [], e2 = [], [f, rest] = cutAll(tris, F, paint ? e1 : null), [r, stay] = cutAll(rest, R, null), [rin, rim] = cutAll(r, R2, paint ? e2 : null);
    put(`Door_F${side}`, m, f); put(`Door_R${side}`, m, rin); put('Body', paint ? 'Gap' : m, rim); put('Body', m, stay);
    if (paint) { for (const n of [`Door_R${side}`, 'Body']) put(n, 'Seal', both(deep(e2, sg, .06))); }
  }
  // Ön kapı paneli zaten ayrı; kalınlığını kenar çizgisinden üret
  for (const [side, sg] of [['L', 1], ['R', -1]]) {
    const w = Array(28).fill(0); for (const v of bag[`Door_F${side}`].Paint_Sand.flat()) { const k = Math.round((v[1] - .47) / .05); w[k] = Math.max(w[k], Math.abs(v[0])); }
    for (let k = 1; k < 28; k++) w[k] ||= w[k - 1]; const at = (y) => { const f = Math.max(0, (y - .47) / .05), k = Math.floor(f); return sg * (w[k] + ((w[k + 1] ?? w[k]) - w[k]) * (f - k) - .012); }, seg = [], rim = [[-.125, .475], [.895, .475], [.895, 1.14], [.745, 1.14], [.37, 1.785], [-.125, 1.795], [-.125, .475]];
    for (let i = 0; i < rim.length - 1; i++) for (let k = 0; k < 12; k++) { const p = (t) => { const z = rim[i][0] + (rim[i + 1][0] - rim[i][0]) * t, y = rim[i][1] + (rim[i + 1][1] - rim[i][1]) * t; return [at(y), y, z, 0, 0, 0, 0, 0]; }; seg.push([p(k / 12), p((k + 1) / 12)]); }
    const strip = (z, y0, y1, w) => Array.from({ length: 10 }, (_, k) => [y0 + (y1 - y0) * k / 10, y0 + (y1 - y0) * (k + 1) / 10].map((y) => [at(y), y, z, 0, 0, 0, 0, 0])), quad = (a, b, c, d) => [[a, b, c], [a, c, d]];
    put(`Door_R${side}`, 'Seal', both(deep(strip(-.137, .477, 1.793), sg, .06)));
    for (let k = 0; k < 12; k++) { const [y0, y1] = [.45 + k * .1125, .45 + (k + 1) * .1125], P = (y, z, d, nx, nz) => [at(y) - sg * d, y, z, nx, 0, nz, 0, 0]; // orta direk
      put('Body', 'Seal', [...quad(P(y0, -.17, .07, sg, 0), P(y0, -.09, .07, sg, 0), P(y1, -.09, .07, sg, 0), P(y1, -.17, .07, sg, 0)), ...[-.17, -.09].flatMap((z) => quad(P(y0, z, .07, 0, 1), P(y0, z, .16, 0, 1), P(y1, z, .16, 0, 1), P(y1, z, .07, 0, 1)))].flatMap((t) => [t, [...t].reverse()])); }
    put(`Door_F${side}`, 'Seal', both(deep(seg, sg, .06))); put('Body', 'Seal', both(deep(seg.map((s) => s.map((v) => [v[0] - sg * .008, ...v.slice(1)])), sg, .05)));
  }
  for (const [mt, t] of await engine([[-.7, .7], [.5, 1.03], [.98, 2.0]])) { mats[mt.name] ??= flat(doc, mt); put('Body', mt.name, t); }
  const PIV = { Body: [0, 0, 0], Door_FL: [.87, 1, .895, -62], Door_FR: [-.87, 1, .895, 62], Door_RL: [.88, 1, -.132, -62], Door_RR: [-.88, 1, -.132, 62], Bonnet: [0, 1.17, .9, -48], Tailgate: [-.8, 1.2, -2.12, 80] };
  body.setMesh(null); let holder = body;
  for (const [n, ms] of Object.entries(bag)) {
    const [x, y, z, deg] = PIV[n], me = doc.createMesh(n); for (const [m, t] of Object.entries(ms)) me.addPrimitive(write(doc, buf, mats[m], t.map((q) => q.map((v) => [v[0] - x, v[1] - y, v[2] - z, ...v.slice(3)]))));
    if (n === 'Body') holder.setMesh(me); else { const g = doc.createNode(n).setMesh(me).setTranslation([x, y, z]).setExtras({ open: { axis: n === 'Bonnet' ? [1, 0, 0] : [0, 1, 0], deg } }); scene.addChild(g); if (n === 'Tailgate') { const w = node(doc, 'Spare_Wheel'), p = w.getTranslation(); g.addChild(w.setTranslation([p[0] - x, p[1] - y, p[2] - z])); } }
  }
  return doc;
}

// Bütün tekerlekler aynı ağı kullansın (dosya küçülür, sıkıştırma ölçeği tek olur)
function unshare(doc) { const w = doc.getRoot().listNodes().filter((n) => /Wheel(_|$)/.test(n.getName()) && n.getName() !== 'Steering_Wheel'), first = w[0].getMesh(); for (const n of w) if (n.getMesh() !== first) { const old = n.getMesh(); n.setMesh(first); if (old.listParents().length < 2) old.dispose(); } }

// Boyada dalgalı yansıma olmasın diye normaller alan ağırlıklı yeniden hesaplanır (keskin kenarlar korunur)
function smooth(tris) {
  const at = new Map(), key = (v) => `${Math.round(v[0] * 4000)},${Math.round(v[1] * 4000)},${Math.round(v[2] * 4000)}`;
  const face = tris.map(([a, b, c]) => { const u = [0, 1, 2].map((i) => b[i] - a[i]), w = [0, 1, 2].map((i) => c[i] - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1e-12; return { n, d: n.map((x) => x / l) }; });
  tris.forEach((t, i) => t.forEach((v) => { const k = key(v); if (!at.has(k)) at.set(k, []); at.get(k).push(face[i]); }));
  return tris.map((t, i) => t.map((v) => { const s = [0, 0, 0], d = face[i].d; for (const f of at.get(key(v))) if (f.d[0] * d[0] + f.d[1] * d[1] + f.d[2] * d[2] > .8) for (let j = 0; j < 3; j++) s[j] += f.n[j]; const l = Math.hypot(...s); return l > 1e-10 ? [...v.slice(0, 3), ...s.map((x) => x / l), ...v.slice(6)] : v; }));
}

async function finish(doc, name, { drop, dark }) {
  const root = doc.getRoot(), [keep, ...rest] = root.listScenes(); root.setDefaultScene(keep); for (const s of rest) { for (const n of s.listChildren()) n.dispose(); s.dispose(); }
  for (const n of root.listNodes()) { const e = n.getExtras(); if (e.open) n.setExtras({ open: { ...e.open, pivot: n.getTranslation() } }); } // sıkıştırma düğümü kaydırır, menteşe yeri burada saklanır
  let paint; const buf = root.listBuffers()[0];
  for (const m of root.listMaterials()) {
    const n = m.getName();
    if (/^Paint/.test(n)) { if (!paint) { paint = m.setName('Paint').setBaseColorFactor([1, 1, 1, 1]).setDoubleSided(true); m.setNormalTexture(null).setBaseColorTexture(null).setMetallicRoughnessTexture(null); } else for (const p of m.listParents()) if (p.propertyType === 'Primitive') p.setMaterial(paint); }
    if (dark?.test(n)) m.setBaseColorFactor([.012, .013, .014, 1]).setMetallicFactor(.4).setRoughnessFactor(.16);
    if (/^Plate$/.test(n)) m.setBaseColorTexture(null).setBaseColorFactor([.015, .016, .018, 1]).setRoughnessFactor(.35); // uydurma plaka yazısı kalmasın
    if (/^(LED|LED_Red|Lamp_Amber)$/.test(n)) m.setEmissiveFactor(n === 'LED' ? [.9, .95, 1] : n === 'LED_Red' ? [.75, .02, .01] : [.1, .03, 0]);
  }
  for (const me of root.listMeshes()) for (const p of me.listPrimitives()) {
    const m = p.getMaterial().getName(); if (drop?.test(m)) { p.dispose(); continue; }
    if (m === 'Paint' && name === 'ticari') { me.addPrimitive(write(doc, buf, paint, smooth(read(p)))); p.dispose(); continue; }
    if (m === 'Paint') p.setAttribute('TEXCOORD_0', null);
    if (m === 'Bay' && name === 'sedan') { const t = read(p).map((q) => q.map((v) => { v = [...v]; if (v[2] > 1.6) v[0] *= .82; if (v[2] > 1.9) v[1] -= .06; return v; })), w = write(doc, buf, p.getMaterial(), t); me.addPrimitive(w); p.dispose(); }
    if (name === 'sedan' && /Paint|Plastic|Taxi|Chrome|Steel|Trim|Screens|Screen_Edge|Glass_Clear|Alu/.test(m) && me.getName() === node(doc, 'Body').getMesh().getName()) { // tavan levhası ve taksimetre bölmesi
      const isl = islands(read(p)), ok = isl.filter((o) => !(o.a[1] > 1.4 && !(m === 'Paint' && o.c[2] < -.7)) ); if (ok.length < isl.length) { if (ok.length) me.addPrimitive(write(doc, buf, p.getMaterial(), ok.flatMap((o) => o.tris))); p.dispose(); }
    }
  }

  const painted = root.listMeshes().flatMap((m) => m.listPrimitives()).filter((q) => q.getMaterial() === paint); for (const q of painted) q.setMaterial(null); // boya, renk paletine karışmasın
  await doc.transform(prune({ keepExtras: true, propertyTypes: [PropertyType.NODE, PropertyType.MESH, PropertyType.PRIMITIVE, PropertyType.ACCESSOR] }), dedup({ propertyTypes: [PropertyType.MATERIAL, PropertyType.TEXTURE, PropertyType.MESH] }), palette({ min: 3, cleanup: true })); for (const q of painted) q.setMaterial(paint);
  await doc.transform(weld(), join({ keepNamed: true, keepMeshes: false }), simplify({ simplifier: MeshoptSimplifier, ratio: .5, error: name === 'ticari' ? .00004 : .0002, lockBorder: true }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 80, slots: /^(?!.*palette)/i }), prune({ keepExtras: true, keepLeaves: false }), unpartition(), unshare, prune({ keepExtras: true }), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ quantizePosition: 14 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  root.getAsset().copyright = '"City Taxi", "VIP Luxury Van", "Boxy Off-Roader" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, değiştirildi';
  await io.write(`${out}/${name}.glb`, doc);
  let tri = 0, pr = 0; for (const n of root.listNodes()) for (const p of n.getMesh()?.listPrimitives() ?? []) { tri += (p.getIndices()?.getCount() ?? 0) / 3; pr++; }
  console.log(name, 'üçgen', tri, 'çizim', pr, root.listMaterials().length, 'malzeme', root.listMaterials().some((m) => m.getName() === 'Paint') ? '' : 'BOYA YOK');
}
const which = process.argv[4];
if (!which || which === 'sedan') await finish(await io.read(`${src}/o-city-taxi.glb`), 'sedan', { drop: /^(Collision|Taxi_Glow|Spring|Damper|Chassis|Exhaust|Bolt|Glass_Clear)$/, dark: /^(Chrome|Grille_Frame)$/ });
if (!which || which === 'suv') await finish(await boxy(), 'suv', { drop: /^(Collision|Spring|Damper|Bolt)$/ });
if (!which || which === 'ticari') await finish(await van(), 'ticari', { drop: /^(Collision|Spring|Damper|Chassis|Bolt)$/ });
