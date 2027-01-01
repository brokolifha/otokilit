import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// Modeller CC BY 4.0: sedan ve SUV Sketchfab (tools/yeni-araclar.mjs), ticari vinish.dev (tools/araclar.mjs). Ölçüler metre; model önü +Z, sol yanı +X.
// at: dokunma noktası, lock: açılan parçanın üstündeki kilidin yeri
const L = (x, y, z) => [x, y, z], R = ([x, y, z]) => [-x, y, z];
const pair = (part, nodes, at, lock) => [{ part, side: 'sol', nodes: [nodes[0]], at, lock }, { part, side: 'sag', nodes: [nodes[1]], at: R(at), lock: R(lock) }];
export const CARS = {
  otomobil: { file: 'sedan', len: 4.9, h: 1.95, y: .6, parts: [
    ...pair('on_kapi_kilidi', ['Door_FL', 'Door_FR'], L(.97, .79, -.13), L(.88, .7, -.27)), ...pair('arka_kapi_kilidi', ['Door_RL', 'Door_RR'], L(.96, .84, -1.11), L(.87, .74, -1.16)),
    { part: 'bagaj_kilidi', side: '', nodes: ['Boot'], at: L(0, .85, -2.27), lock: L(0, .66, -2.18) }, { part: 'kaput_kilidi', side: '', nodes: ['Bonnet'], at: L(0, .82, 2.2), lock: L(0, .76, 2.1) }] },
  suv: { file: 'suv', len: 5, h: 2.45, y: .85, parts: [
    ...pair('on_kapi_kilidi', ['Door_FL', 'Door_FR'], L(1, 1.13, -.06), L(.9, 1.02, -.24)), ...pair('arka_kapi_kilidi', ['Door_RL', 'Door_RR'], L(1, 1.15, -1.13), L(.9, 1.06, -1.2)),
    { part: 'bagaj_kilidi', side: '', nodes: ['Tailgate'], at: L(0, 1, -2.42), lock: L(0, .84, -2.3) }, { part: 'kaput_kilidi', side: '', nodes: ['Bonnet'], at: L(0, 1.1, 2.25), lock: L(0, 1.03, 2.14) }] },
  ticari: { file: 'ticari', len: 6.2, h: 3.2, y: 1.15, parts: [
    ...pair('on_kapi_kilidi', ['Door_L', 'Door_R'], L(1.01, 1.1, .95), L(.93, 1.08, .53)),
    { part: 'arka_kapi_kilidi', side: 'sag', nodes: ['Sliding_Door'], at: L(-1.02, 1.06, -.2), lock: L(-.94, 1.06, .27) },
    { part: 'bagaj_kilidi', side: '', nodes: ['Rear_Door_L', 'Rear_Door_R'], at: L(.08, 1.08, -2.97), lock: L(.06, 1.08, -2.9) }, { part: 'kaput_kilidi', side: '', nodes: ['Bonnet'], at: L(0, 1.02, 2.82), lock: L(0, 1, 2.72) }] },
};
export const ORANGE = new THREE.Color(0xff6a00);

/* Seçilen parçanın üstünde parlayan kilit: gövde, çatal yuvası, sac ve dil */
function lockModel() {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: ORANGE, emissive: ORANGE, emissiveIntensity: .22, metalness: .2, roughness: .4, transparent: true });
  const steel = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd9b8, emissiveIntensity: .12, metalness: .6, roughness: .3, transparent: true });
  const s = new THREE.Shape([[-.05, -.085], [.05, -.085], [.05, -.02], [.012, -.02], [.012, .012], [.05, .012], [.05, .085], [.02, .1], [-.05, .1]].map((p) => new THREE.Vector2(...p)));
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .05, bevelSize: .006, bevelThickness: .006, bevelSegments: 2 }), m); body.position.z = -.025;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(.012, .2, .075), steel); plate.position.x = -.056;
  const claw = new THREE.Mesh(new THREE.TorusGeometry(.024, .007, 10, 20, 4.4), steel); claw.position.set(.03, -.004, .034);
  const plug = new THREE.Mesh(new THREE.BoxGeometry(.035, .04, .035), m); plug.position.set(-.02, .118, 0);
  g.add(body, plate, claw, plug); g.scale.setScalar(1.25);
  // Kapı sacının arkasında kalsa da görünsün: önce derinlik temizlenir, kilit en son çizilir
  g.children.forEach((c, i) => { c.renderOrder = 20 + i; }); body.onBeforeRender = (r) => r.clearDepth(); g.visible = false; return g;
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = {};
export const loadCar = (kind) => (cache[kind] ??= build(kind).catch((e) => { delete cache[kind]; throw e; }));
async function build(kind) {
  const spec = CARS[kind], { scene } = await loader.loadAsync(`/araclar/${spec.file}.glb?v=2`), car = new THREE.Group(), paints = [], solid = [];
  scene.rotation.y = Math.PI / 2; car.add(scene); car.updateMatrixWorld(true);
  const dress = (m) => { const p = m.clone(); Object.assign(p, { metalness: .45, roughness: .36, clearcoat: 1, clearcoatRoughness: kind === 'suv' ? .16 : .04, side: THREE.DoubleSide }); p.emissive.set(0xffffff); p.emissiveIntensity = 0; paints.push(p); return p; };
  const parts = spec.parts.map((d) => {
    const hinges = d.nodes.map((n) => {
      const o = scene.getObjectByName(n), { pivot, axis, deg, slide } = o.userData.open, h = new THREE.Group(); h.position.set(...pivot); scene.add(h); h.updateMatrixWorld(true); h.attach(o);
      return { h, home: h.position.clone(), axis: axis && new THREE.Vector3(...axis), rad: THREE.MathUtils.degToRad(deg ?? 0), slide };
    });
    const lock = lockModel(), h = hinges[0].h; lock.position.set(...d.lock).sub(h.position); h.add(lock);
    if (d.side === 'sag') lock.rotation.y = Math.PI; if (d.part === 'kaput_kilidi') lock.rotation.set(0, Math.PI / 2, 0); if (d.part === 'bagaj_kilidi' && kind !== 'ticari') lock.rotation.set(0, -Math.PI / 2, 0);
    const spot = new THREE.Object3D(); spot.position.set(...d.at); scene.add(spot);
    let paint; for (const x of hinges) x.h.traverse((o) => { if (o.isMesh && !lock.children.includes(o)) { o.userData.part = d; if (o.material.name === 'Paint') { paint ??= dress(o.material); o.material = paint; } } });
    return { ...d, hinges, lock, spot, paint, value: 0, target: 0 };
  });
  let base; scene.traverse((o) => { if (o.isMesh) { if (o.material.name === 'Paint' && !o.userData.part) { base ??= dress(o.material); o.material = base; } if (o.material.name === 'Paint' || (o.material.transparent && o.renderOrder < 20)) solid.push(o); o.material.forceSinglePass = true; } });
  return { car, spec, parts, paints, solid };
}
export function pose(p) {
  for (const { h, home, axis, rad, slide } of p.hinges) {
    if (slide) { h.position.copy(home); h.position.x += slide[0] * Math.min(1, p.value * 5); h.position.z += slide[2] * p.value; } else h.quaternion.setFromAxisAngle(axis, rad * p.value);
  }
}
