// Sketchfab modellerini (CC BY 4.0) siteye hazırlar: logolar silinir, açılan parçalar ayrılır, telefon için küçültülür.
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
//   node tools/yeni-araclar.mjs <bmw_m340i.glb ile mmc_generic_small_suv_car.glb klasörü> web/public/araclar [sedan|suv]
import { NodeIO, Document, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, dedup, palette, join, weld, compactPrimitive, weldPrimitive, reorder, quantize, unpartition } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const [src, out, which] = process.argv.slice(2);
const CREDIT = { bmw: '"BMW M340i" by carmodifier (https://sketchfab.com/3d-models/bmw-m340i-74c378c8329e44b28b752e1bf530b1af)', suv: '"MMC Generic Small SUV Car" by MMC Works (https://sketchfab.com/3d-models/mmc-generic-small-suv-car-5db696c6ed5d4bdc87905c1040fa072a)' };

/* üçgen torbası: her köşe [x,y,z, nx,ny,nz, u,v]; yerleşim: kaydır sonra ölçekle */
function read(node, prim, [dx, dy, dz, s]) {
  const M = node.getWorldMatrix(), P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), U = prim.getAttribute('TEXCOORD_0'), I = prim.getIndices().getArray(), d = [dx, dy, dz];
  const V = Array.from({ length: P.getCount() }, (_, i) => { const p = P.getElement(i, []), n = N.getElement(i, []), w = [0, 1, 2].map((k) => (M[k] * p[0] + M[4 + k] * p[1] + M[8 + k] * p[2] + M[12 + k] + d[k]) * s), m = [0, 1, 2].map((k) => M[k] * n[0] + M[4 + k] * n[1] + M[8 + k] * n[2]), l = Math.hypot(...m) || 1; return [...w, ...m.map((x) => x / l), ...(U ? U.getElement(i, []) : [0, 0])]; });
  const det = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5]), t = [];
  for (let i = 0; i < I.length; i += 3) t.push(det < 0 ? [V[I[i]], V[I[i + 2]], V[I[i + 1]]] : [V[I[i]], V[I[i + 1]], V[I[i + 2]]]); return t;
}
const key = (v) => `${Math.round(v[0] * 5000)},${Math.round(v[1] * 5000)},${Math.round(v[2] * 5000)}`;
function islands(tris) {
  const par = [], id = new Map(), f = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, get = (v) => { const k = key(v); if (!id.has(k)) { id.set(k, par.length); par.push(par.length); } return id.get(k); };
  const ks = tris.map((t) => { const [a, b, c] = t.map(get); par[f(a)] = f(b); par[f(c)] = f(b); return a; }), m = new Map();
  tris.forEach((t, i) => { const r = f(ks[i]); let o = m.get(r); if (!o) m.set(r, o = { tris: [], a: [9, 9, 9], b: [-9, -9, -9] }); o.tris.push(t); for (const v of t) for (let j = 0; j < 3; j++) { o.a[j] = Math.min(o.a[j], v[j]); o.b[j] = Math.max(o.b[j], v[j]); } });
  return [...m.values()].map((o) => ({ ...o, c: o.a.map((x, i) => (x + o.b[i]) / 2), s: o.a.map((x, i) => o.b[i] - x) }));
}
const mix = (p, q, t) => p.map((x, i) => x + (q[i] - x) * t);
// z = f(y) düzlemiyle böl: önde kalan, arkada kalan
function split(tris, a, b) { const F = [], B = [], d = (v) => v[2] - (a + b * v[1]); for (const t of tris) { const I = [], O = []; t.forEach((p, k) => { const q = t[(k + 1) % 3], dp = d(p), dq = d(q); (dp >= 0 ? I : O).push(p); if ((dp >= 0) !== (dq >= 0)) { const m = mix(p, q, dp / (dp - dq)); I.push(m); O.push(m); } }); for (let k = 2; k < I.length; k++) F.push([I[0], I[k - 1], I[k]]); for (let k = 2; k < O.length; k++) B.push([O[0], O[k - 1], O[k]]); } return [F, B]; }
function border(tris) { const m = new Map(); for (const t of tris) for (let k = 0; k < 3; k++) { const p = t[k], q = t[(k + 1) % 3], a = key(p), b = key(q); if (a === b) continue; const r = `${b}|${a}`; if (m.has(r)) m.delete(r); else m.set(`${a}|${b}`, [p, q]); } return [...m.values()]; }
const facet = (t) => { const [a, b, c] = t, u = [0, 1, 2].map((i) => b[i] - a[i]), w = [0, 1, 2].map((i) => c[i] - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; return t.map((v) => [v[0], v[1], v[2], ...n.map((x) => x / l), 0, 0]); };
const quad = (a, b, c, d) => [facet([a, b, c]), facet([a, c, d])];
const move = (t, d) => t.map((q) => q.map((v) => [v[0] + d[0], v[1] + d[1], v[2] + d[2], ...v.slice(3)]));
// içi görünen kutu (bagaj, motor bölümü): üstü açık
function tub([x0, x1], [y0, y1], [z0, z1], top = 0) { const c = (x, y, z) => [x, y + (y > y0 ? top * (z - z0) / (z1 - z0) : 0), z]; return [...quad(c(x0, y0, z0), c(x0, y0, z1), c(x1, y0, z1), c(x1, y0, z0)), ...quad(c(x0, y0, z0), c(x0, y1, z0), c(x0, y1, z1), c(x0, y0, z1)), ...quad(c(x1, y0, z0), c(x1, y0, z1), c(x1, y1, z1), c(x1, y1, z0)), ...quad(c(x0, y0, z0), c(x1, y0, z0), c(x1, y1, z0), c(x0, y1, z0)), ...quad(c(x0, y0, z1), c(x0, y1, z1), c(x1, y1, z1), c(x1, y0, z1))]; }

// lastik: yanak + üç oluklu sırt profili döndürülerek çizilir
function tyre(r, R, w, seg = 72) {
  const h = w / 2, k = R - r, g = .006, e = .004, half = [[r, h * .8], [r + k * .12, h * .93], [r + k * .45, h], [r + k * .78, h * .97], [R - .012, h * .88], [R - .002, h * .74], [R, h * .5], [R - g, h * .5 - e], [R - g, h * .5 - 3 * e], [R, h * .5 - 4 * e], [R, h * .1], [R - g, h * .1 - e / 2]], pf = [...half, ...half.map(([a, x]) => [a, -x]).reverse()], t = [];
  const nr = pf.map((_, i) => { const a = pf[Math.max(0, i - 1)], b = pf[Math.min(pf.length - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d); return [-d[1] / l, d[0] / l]; }), at = (i, j) => { const a = j / seg * Math.PI * 2; return [pf[i][1], pf[i][0] * Math.sin(a), pf[i][0] * Math.cos(a), nr[i][1], nr[i][0] * Math.sin(a), nr[i][0] * Math.cos(a), 0, 0]; };
  for (let i = 1; i < pf.length; i++) for (let j = 0; j < seg; j++) { const a = at(i - 1, j), b = at(i, j), c = at(i, j + 1), d = at(i - 1, j + 1); t.push([a, b, c], [a, c, d]); } return t;
}

// logo yuvasını sil, açılan deliği çevredeki boyayla kapat
function plug(tris, c, r) {
  const near = (t) => Math.hypot(...[0, 1, 2].map((k) => (t[0][k] + t[1][k] + t[2][k]) / 3 - c[k])) < r, stay = tris.filter((t) => !near(t)), cut = new Set(tris.filter(near).flatMap((t) => t.map(key))), out = [...stay];
  const e = border(stay).filter(([p, q]) => cut.has(key(p)) && cut.has(key(q))), from = new Map(e.map((x) => [key(x[0]), x])), sizes = [];
  while (from.size) { let [k, x] = from.entries().next().value; const loop = []; while (x) { from.delete(k); loop.push(x); k = key(x[1]); x = from.get(k); } sizes.push(loop.length); if (loop.length < 8) continue;
    const m = loop[0][0].map((_, i) => loop.reduce((a, [p]) => a + p[i], 0) / loop.length), l = Math.hypot(m[3], m[4], m[5]); for (let i = 3; i < 6; i++) m[i] /= l; const h = loop.reduce((a, [p]) => { const d = [0, 1, 2].map((i) => m[i] - p[i]); return a + (d[0] * p[3] + d[1] * p[4] + d[2] * p[5]) / 2; }, 0) / loop.length; for (let i = 0; i < 3; i++) m[i] -= m[3 + i] * h;
    for (const [p, q] of loop) out.push([q, p, m]); }
  console.log('logo yuvası: silinen', tris.length - stay.length, 'halka', sizes.join()); return out;
}

class Car {
  constructor() { this.doc = new Document(); this.buf = this.doc.createBuffer(); this.scene = this.doc.createScene(); this.bag = {}; this.mats = {}; }
  put(n, m, t) { if (t.length) { const a = ((this.bag[n] ??= {})[m] ??= []); for (const x of t) a.push(x); } }
  mat(name, color, metal, rough, o = {}) { const m = this.mats[name] ??= this.doc.createMaterial(name); m.setBaseColorFactor(color).setMetallicFactor(metal).setRoughnessFactor(rough).setDoubleSided(!!o.ds); if (color[3] < 1) m.setAlphaMode('BLEND'); if (o.glow) m.setEmissiveFactor(o.glow); if (o.map) m.setBaseColorTexture(o.map); if (o.orm) m.setMetallicRoughnessTexture(o.orm); if (o.nrm) m.setNormalTexture(o.nrm); return m; }
  async tex(img, size, q = 78) { return this.doc.createTexture('t').setMimeType('image/webp').setImage(await sharp(img).resize(size, size).webp({ quality: q }).toBuffer()); }
  async prim(m, tris, ratio, error) {
    const doc = this.doc, mat = this.mats[m]; if (!mat) throw Error('malzeme yok: ' + m);
    const acc = (o, n, type) => { const a = new Float32Array(tris.length * 3 * n); let i = 0; for (const t of tris) for (const v of t) for (let j = 0; j < n; j++) a[i++] = v[o + j]; return doc.createAccessor().setBuffer(this.buf).setType(type).setArray(a); };
    const p = doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc(0, 3, 'VEC3')).setAttribute('NORMAL', acc(3, 3, 'VEC3')); if (mat.getBaseColorTexture()) p.setAttribute('TEXCOORD_0', acc(6, 2, 'VEC2'));
    weldPrimitive(p); if (ratio < 1) { // normaller de hesaba katılır, yoksa boyadaki yansıma bozulur
      const I = new Uint32Array(p.getIndices().getArray()), P = new Float32Array(p.getAttribute('POSITION').getArray()), N = new Float32Array(p.getAttribute('NORMAL').getArray());
      const [J] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, N, 3, [1, 1, 1], null, Math.floor(I.length * ratio / 3) * 3, error, /Ampul|Reflektor|StopCam|Kirmizi$|Jant|Disk|Parlak/.test(m) ? ['Prune'] : []); p.setIndices(doc.createAccessor().setBuffer(this.buf).setType('SCALAR').setArray(J)); compactPrimitive(p);
    } return p;
  }
  async save(name, { open, ratio, credit, wheels }) {
    const { doc } = this, root = doc.getRoot(), stat = {};
    for (const [n, ms] of Object.entries(this.bag)) {
      const me = doc.createMesh(n); for (const [m, t] of Object.entries(ms)) { const [r, e] = ratio(m, n), p = await this.prim(m, t, r, e); stat[m] = (stat[m] ?? 0) + p.getIndices().getCount() / 3 * (n === 'Wheel' ? 4 : 1); me.addPrimitive(p); }
      if (n === 'Wheel') this.scene.addChild(doc.createNode('Wheel').setMesh(me));
      else { const o = doc.createNode(n).setMesh(me); if (open[n]) { const [pivot, axis, deg] = open[n]; o.setExtras({ open: { pivot, axis, deg } }); } this.scene.addChild(o); }
    }
    if (process.env.STAT) console.log(stat);
    const paint = this.mats.Paint, painted = root.listMeshes().flatMap((m) => m.listPrimitives()).filter((q) => q.getMaterial() === paint); for (const q of painted) q.setMaterial(null);
    await doc.transform(palette({ min: 3, cleanup: true })); for (const q of painted) q.setMaterial(paint);
    await doc.transform(weld(), join({ keepNamed: true }), dedup({ propertyTypes: [PropertyType.MATERIAL, PropertyType.TEXTURE] }), prune({ keepExtras: true, keepLeaves: false }), unpartition(), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }));
    const w = root.listNodes().find((n) => n.getName() === 'Wheel'); // dört tekerlek tek ağı paylaşır
    wheels.forEach(([x, y, z, flip], i) => this.scene.addChild(doc.createNode(`Wheel_${i}`).setTranslation([x, y, z]).setRotation(flip ? [0, 1, 0, 0] : [0, 0, 0, 1]).addChild(doc.createNode(`Wheel_Mesh_${i}`).setMesh(w.getMesh()).setTranslation(w.getTranslation()).setScale(w.getScale())))); w.dispose();
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
    root.getAsset().copyright = `${credit.join('; ')}, CC BY 4.0, değiştirildi`;
    await io.write(`${out}/${name}.glb`, doc); let tri = 0, pr = 0; for (const n of root.listNodes()) for (const p of n.getMesh()?.listPrimitives() ?? []) { tri += p.getIndices().getCount() / 3; pr++; }
    console.log(name, 'üçgen', tri, 'çizim', pr, 'malzeme', root.listMaterials().map((m) => m.getName()).join(','));
  }
}
const SUV = `${src}/mmc_generic_small_suv_car.glb`, prims = function* (d) { for (const n of d.getRoot().listNodes()) for (const p of n.getMesh()?.listPrimitives() ?? []) yield [n.getName(), p.getMaterial().getName(), n, p]; };
const raw = async (img, size) => ({ size, px: await sharp(img).resize(size, size, { kernel: 'nearest' }).removeAlpha().raw().toBuffer() });

/* ---- SUV: parçalar zaten ayrı; düğümler gruplanır, boya rengi maskeye çevrilir ---- */
async function suv() {
  const d = await io.read(SUV), c = new Car(), T = [0, .8, .045, 1.15], src = Object.fromEntries(d.getRoot().listMaterials().map((m) => [m.getName(), m]));
  const B = await raw(src.body.getBaseColorTexture().getImage(), 2048), paintAt = ([u, v]) => { u -= Math.floor(u); v -= Math.floor(v); const i = ((Math.min(2047, v * 2048 | 0)) * 2048 + Math.min(2047, u * 2048 | 0)) * 3; return B.px[i] + B.px[i + 1] + B.px[i + 2]; };
  const mask = Buffer.alloc(2048 * 2048 * 3); for (let i = 0; i < mask.length; i += 3) { const s = B.px[i] + B.px[i + 1] + B.px[i + 2]; mask.fill(s > 300 ? 255 : 12, i, i + 3); }
  c.mat('Paint', [1, 1, 1, 1], .45, .36, { ds: 1, map: await c.tex(await sharp(mask, { raw: { width: 2048, height: 2048, channels: 3 } }).png().toBuffer(), 1024, 60) });
  c.mat('Parlak', [.012, .013, .014, 1], .3, .18, { ds: 1 }); c.mat('Plastik', [.022, .023, .025, 1], 0, .62, { ds: 1 });
  for (const [n, s, f] of [['interior', 1024, [1, 1, 1, 1]], ['engine', 512, [.28, .28, .3, 1]], ['mechanics-chassis', 512, [.16, .16, .17, 1]], ['wheels-brakes', 512, [1, 1, 1, 1]]]) { const m = src[n]; c.mat(n, f, 1, 1, { ds: n !== 'wheels-brakes', map: await c.tex(m.getBaseColorTexture().getImage(), s), orm: await c.tex(m.getMetallicRoughnessTexture().getImage(), 256, 70) }); }
  c.mat('tire-low', [.03, .03, .032, 1], 0, .85, { ds: 1 }); c.mat('glass-headlight-cover', [.05, .05, .055, .22], 0, .06, { ds: 1 }); c.mat('black-plastic-glossy', [.008, .008, .009, 1], 0, .2, { ds: 1 });
  c.mat('Glass_ext-tinted', [.01, .012, .014, .72], 0, .04, { ds: 1 }); c.mat('glass-windshield', [.01, .014, .016, .42], 0, .04, { ds: 1 }); c.mat('headligth-lines', [1, 1, 1, 1], 0, .3, { glow: [.85, .92, 1] });
  c.mat('Car_paint_-_black_matte', [.02, .02, .02, 1], 0, .8, { ds: 1 }); c.mat('mirror', [.5, .55, .6, 1], 1, .05); c.mat('Glass_-_Red_-_Rough_0.001', [.25, .004, .004, 1], 0, .25); c.mat('Glass_-_Red', [.6, .01, .01, 1], 0, .3, { glow: [.55, .01, .01] }); c.mat('Headlight_Metal', [.3, .31, .33, 1], .9, .25);
  for (const [n, m, nd, p] of prims(d)) {
    if (/spring|suspension|pedals/.test(n)) continue; const t = read(nd, p, T), L = (x) => (x[0] > 0 ? 'L' : 'R'), e = /left/.test(n) ? 'L' : 'R';
    if (/^tire/.test(n)) continue; if (/^(wheel|brake-disc|tire-low)-/.test(n)) { if (/-fl_/.test(n)) c.put('Wheel', m, move(t, [-.745 * 1.15, -.335 * 1.15, -1.37 * 1.15])); continue; }
    const to = /^(door-front|door-panel-front|glass-door-front|mirror-(left|right))/.test(n) ? `Door_F${e}` : /^(door-rear|door-panel-rear|glass-door-rear)/.test(n) ? `Door_R${e}` : /^hood/.test(n) ? 'Bonnet' : /^(trunk_|trunk-panel|taillight-trunk|glass-rear_|wiper-rear)/.test(n) ? 'Tailgate' : 'Body';
    if (m !== 'body') { c.put(to, m, t); continue; }
    for (const q of t) { const s = [...q.map((v) => mix(v, mix(mix(q[0], q[1], .5), q[2], 1 / 3), .08)), mix(mix(q[0], q[1], .5), q[2], 1 / 3)].map((v) => paintAt(v.slice(6))); c.put(to, s.every((x) => x < 300) ? (q[0][1] > 1.2 || Math.max(...s) < 75 ? 'Parlak' : 'Plastik') : 'Paint', [q]); }
  }
  c.put('Wheel', 'tire-low', tyre(.3, .38, .29)); // köşeli lastik yerine yuvarlak
  const s = 1.15, z = (v) => (v + .045) * s, y = (v) => (v + .8) * s;
  await c.save('suv', { credit: [CREDIT.suv], ratio: (m) => [/interior/.test(m) ? .8 : 1, .001], wheels: [[.745 * s, .38, z(1.325), 0], [-.745 * s, .38, z(1.325), 1], [.745 * s, .38, z(-1.345), 0], [-.745 * s, .38, z(-1.345), 1]],
    open: { Door_FL: [[.84 * s, 1, z(.74)], [0, 1, 0], -62], Door_FR: [[-.84 * s, 1, z(.74)], [0, 1, 0], 62], Door_RL: [[.84 * s, 1, z(-.36)], [0, 1, 0], -62], Door_RR: [[-.84 * s, 1, z(-.36)], [0, 1, 0], 62], Bonnet: [[0, y(.26), z(.84)], [1, 0, 0], -46], Tailgate: [[0, y(.69), z(-1.62)], [1, 0, 0], 58] } });
}

/* ---- Sedan: gövde parçaları ada ada ayrılır; kapı kalınlığı, direk, bagaj ve motor bölümü eklenir ---- */
async function sedan() {
  const d = await io.read(`${src}/bmw_m340i.glb`), c = new Car(), S = .885, T = [.495, 0, .095, S];
  const WX = (.475 + .495) * S, WY = .375 * S, WF = (1.505 + .095) * S, WR = (-1.66 + .095) * S;
  c.mat('Paint', [1, 1, 1, 1], .45, .36, { ds: 1 });
  const M = { Parlak: [[.01, .011, .012, 1], .4, .2, { ds: 1 }], Plastik: [[.016, .017, .018, 1], 0, .6, { ds: 1 }], Ic: [[.03, .031, .034, 1], 0, .7, { ds: 1 }], Koltuk: [[.045, .043, .042, 1], 0, .55, { ds: 1 }], Cam: [[.008, .01, .012, .86], 0, .03, { ds: 1 }], Jant: [[.05, .052, .056, 1], .85, .3], Jant2: [[.75, .76, .78, 1], .95, .2], Lastik: [[.02, .02, .021, 1], 0, .88, { ds: 1 }], Disk: [[.4, .4, .41, 1], .9, .35], Kaliper: [[.55, .01, .008, 1], 0, .3], Krom: [[.45, .46, .48, 1], .95, .22, { ds: 1 }], Reflektor: [[.35, .36, .38, 1], .9, .2, { ds: 1 }], Ampul: [[1, 1, 1, 1], 0, .4, { glow: [.8, .88, 1] }], FarCam: [[.06, .065, .07, .28], 0, .03, { ds: 1 }], Kirmizi: [[.45, .004, .004, 1], 0, .2, { ds: 1 }], KirmiziIsik: [[.8, .01, .01, 1], 0, .4, { glow: [.55, .008, .006] }], KirmiziCam: [[.5, 0, 0, .6], 0, .05, { ds: 1 }], StopCam: [[.06, .06, .065, .5], 0, .05, { ds: 1 }], Ayna: [[.5, .55, .6, 1], 1, .05] };
  for (const [n, a] of Object.entries(M)) c.mat(n, ...a);
  const MAP = [[/Body_Paint$/, 'Paint'], [/Windows/, 'Cam'], [/Leather/, 'Koltuk'], [/Black_Body_Paint_Metallic|Carbon|Grill_Plastic$/, 'Parlak'], [/Steel$/, 'Krom'], [/Black_Body_Paint_Plastic|Panel|Rubber|Housing|rough|Void|Painted_Steel/, 'Plastik'], [/Rim_Main/, 'Jant'], [/Rim_Accent/, 'Jant2'], [/Tire/, 'Lastik'], [/Disc/, 'Disk'], [/Calliper/, 'Kaliper'], [/Light_Reflectors|Indicator_Glass/, 'Reflektor'], [/Healdight_Glass/, 'FarCam'], [/HL_|Headlamp_Glass/, 'Ampul'], [/Red_TL_Glass/, 'KirmiziCam'], [/Clear_TL/, 'StopCam'], [/Brake_Light|Bumper_Light/, 'KirmiziIsik'], [/Red_Light|Bottom_Indicator|TL_Indicator/, 'Kirmizi'], [/TL_/, 'Reflektor'], [/Mirror/, 'Ayna']];
  const split0 = [-.34, -.11]; // orta direk: z = a + b*y
  for (const [n, m, nd, p] of prims(d)) {
    if (/Badge|Txt|Hidden|Hose|Pads|Copper|Shocks|Calliper_.*Steel/.test(n + m)) continue; // logolar, yazılar, görünmeyen parçalar
    const to = MAP.find(([r]) => r.test(m))?.[1]; if (!to) throw Error(m); const t = read(nd, p, T);
    if (/^Tires/.test(n)) continue; if (/^(Rims|Brake Disk)_Front\.[LR]/.test(n)) { if (/Front\.R/.test(n)) c.put('Wheel', to, move(t, [-WX, -WY, -WF])); continue; } if (/^Rear (Rims|Tires|Brake Disc)/.test(n)) continue;
    if (/^Body_Doors/.test(n)) { for (const o of islands(t)) { const k = `Door_${o.c[2] > 0 ? 'F' : 'R'}${o.c[0] > 0 ? 'L' : 'R'}`, sg = Math.sign(o.c[0]); if (to === 'Paint') { c.put(k, 'Paint', o.tris); continue; }
      const inn = move(o.tris, [-sg * .075, 0, 0]); c.put(k, 'Ic', inn); const e = border(o.tris), low = e.filter(([p, q]) => !(Math.min(p[1], q[1]) > .85 && Math.abs(p[1] - q[1]) < .3 * Math.abs(p[2] - q[2]))), deep = (a, b, l = e) => l.flatMap(([p, q]) => { const f = (v, w) => [v[0] - sg * w, v[1], v[2]]; return quad(f(p, a), f(q, a), f(q, b), f(p, b)); }); c.put(k, 'Paint', deep(.006, .075)); c.put('Body', 'Ic', deep(.012, .12, low)); } continue; }
    if (/^Window and Trim_Doors/.test(n)) { const [f, r] = split(t, ...split0); for (const [k, q] of [['F', f], ['R', r]]) for (const x of q) c.put(`Door_${k}${x[0][0] > 0 ? 'L' : 'R'}`, to, [x]); continue; }
    if (/^(Door Had|Side View)/.test(n)) { for (const o of islands(t)) c.put(`Door_${/Side/.test(n) || o.c[2] > -.35 ? 'F' : 'R'}${o.c[0] > 0 ? 'L' : 'R'}`, to, o.tris); continue; }
    if (/^Body_Trunk/.test(n)) { for (const o of islands([[0, .885, 2.495], [0, 1.035, -2.51]].reduce((a, q) => plug(a, q.map((x) => x * S), .051 * S), t))) c.put(o.a[1] > .5 && o.b[2] < 0 ? 'Boot' : o.a[1] > .6 && o.s[0] > 1.2 && o.a[2] > 0 ? 'Bonnet' : 'Body', to, o.tris); continue; }
    if (/^Rear Wing/.test(n)) { c.put('Boot', to, t); continue; }
    if (/^(TL|Tail)/.test(n)) { for (const o of islands(t)) c.put(Math.max(Math.abs(o.a[0]), Math.abs(o.b[0])) < .628 ? 'Boot' : 'Body', to, o.tris); continue; }
    c.put('Body', to, /Basic (Floor|Interior)/.test(n) ? t.filter((q) => !(/Floor/.test(n) && q.every((v) => v[2] < -1.2) && q.some((v) => Math.abs(v[0]) < .56 && v[1] > .45))) : t); // bagajın içine taşmasın
  }
  // Motor bölümü: diğer modelin motoru ölçeklenip yerleştirilir
  const sd = await io.read(SUV), em = sd.getRoot().listMaterials().find((m) => m.getName() === 'engine'); c.mat('engine', [.3, .3, .32, 1], .5, .6, { ds: 1, map: await c.tex(em.getBaseColorTexture().getImage(), 256) });
  for (const [n, , nd, p] of prims(sd)) if (/^engine-low/.test(n)) c.put('Body', 'engine', read(nd, p, [0, .8, .045, 1]).map((t) => t.map((v) => [v[0] * 1.02, .3 + (v[1] - .29) * .68, 1.02 + (v[2] - .815) * .88, ...v.slice(3)])));
  c.put('Body', 'Plastik', tub([-.66, .66], [.25, .9], [.9, 2.08], -.27)); c.put('Body', 'Ic', tub([-.56, .56], [.5, .82], [-2.1, -1.35]));
  c.put('Wheel', 'Lastik', tyre(.312 * S, .375 * S, .212 * S));
  // orta direk
  const X = [[.22, .99], [.5, 1.03], [.7, 1.04], [.95, .965], [1.18, .85], [1.37, .71]].map(([y, x]) => [y, x * S - .03 - (y > .9 ? .03 : .05)]);
  for (const g of [1, -1]) for (let i = 1; i < X.length; i++) { const [[y0, x0], [y1, x1]] = [X[i - 1], X[i]], P = (x, y, d, k) => [g * (x - k), y, -.37 * S - .03 * (y - .3) + d]; for (const [d0, d1, k0, k1] of [[-.07, .07, 0, 0], [-.07, -.07, .07, 0], [.07, .07, 0, .07]]) c.put('Body', 'Ic', quad(P(x0, y0, d0, k0), P(x0, y0, d1, k1), P(x1, y1, d1, k1), P(x1, y1, d0, k0))); }
  await c.save('sedan', { credit: [CREDIT.bmw, CREDIT.suv], wheels: [[WX, WY, WF, 0], [-WX, WY, WF, 1], [WX, WY, WR, 0], [-WX, WY, WR, 1]],
    ratio: (m, n) => { if (m === 'Ic' && n === 'Body') return [1, 0]; const r = { Lastik: 1, Jant: .07, Jant2: .2, Disk: .04, Kaliper: .04, Parlak: .1, Plastik: .15, Reflektor: .08, Ampul: .08, Kirmizi: .15, KirmiziIsik: .2, KirmiziCam: .2, StopCam: .08, Krom: .12, Paint: n.startsWith('Door') ? .3 : .28, Ic: .4, Koltuk: .5, Ayna: 1, engine: 1, Cam: .4, FarCam: .5 }[m] ?? 1; return [r, /Lastik|Jant|Disk|Kaliper|Ampul|Reflektor|StopCam/.test(m) ? .03 : .01]; },
    open: { Door_FL: [[1.06 * S, .7, .87 * S], [0, 1, 0], -62], Door_FR: [[-1.06 * S, .7, .87 * S], [0, 1, 0], 62], Door_RL: [[1.07 * S, .7, -.37 * S], [0, 1, 0], -62], Door_RR: [[-1.07 * S, .7, -.37 * S], [0, 1, 0], 62], Bonnet: [[0, 1.09 * S, .85 * S], [1, 0, 0], -46], Boot: [[0, 1.17 * S, -1.93 * S], [1, 0, 0], 62] } });
}
if (!which || which === 'suv') await suv();
if (!which || which === 'sedan') await sedan();
