import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { loadCar, pose } from './car.js';
import { studio } from './studio.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Her parça için bakış yönü (derece): 0 = tam önden, 90 = yandan, 180 = arkadan
const VIEW = { on_kapi_kilidi: [112, 6], arka_kapi_kilidi: [122, 6], bagaj_kilidi: [148, 8], kaput_kilidi: [32, 12], merkezi_kilit: [128, 12] };
export const COLORS = { Lacivert: '#152f5c', Gümüş: '#a9b0b5', Kırmızı: '#8d0f15', Beyaz: '#e9ebeb', Siyah: '#15181a' };

export async function startScene({ canvas, stage, spots, tag, label, onPick, onTouch, onBusy, onZoom }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const wide = () => innerWidth >= 940, panel = document.querySelector('.panel');
  // Dururken tam netlik, hareket ederken cihazın akıcı çizebildiği netlik kullanılır
  const sharp = () => Math.min(devicePixelRatio, wide() ? 2 : 1.75);
  let fast = Math.min(sharp(), wide() ? 1.25 : 1.5), dpr = sharp(), W = 1, H = 1, pad = 0, rest = 0;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, .2, 90);
  const { shadow, resizeRoom, room } = await studio(renderer, scene, !wide());
  let now3d = null, want = null, B = null, color = new THREE.Color(Object.values(COLORS)[0]);

  const ctl = new OrbitControls(cam, canvas);
  Object.assign(ctl, { enablePan: false, enableZoom: false, enableDamping: true, dampingFactor: .08, minPolarAngle: .6, maxPolarAngle: 1.53, autoRotate: !calm, autoRotateSpeed: .8 });
  ctl.target.set(0, .62, 0);
  canvas.style.touchAction = 'pan-y'; // yatay sürükleme aracı döndürür, dikey sürükleme sayfayı kaydırır

  let rise = 0, shift = () => {}; // başlık küçülünce araç yukarı kayar
  let focus = null, far = 9, zoom = 1, dirty = true, visible = true, raf = 0, selected = null, all = null, hovered = null, tween = null, last = 0;
  const rad = THREE.MathUtils.degToRad, home = () => new THREE.Vector3(0, B?.spec.y ?? .62, 0);
  const place = (az, pol) => cam.position.setFromSphericalCoords(far * zoom, pol, az).add(ctl.target);
  const angles = () => new THREE.Spherical().setFromVector3(cam.position.clone().sub(ctl.target));
  const az0 = rad(90 - 36); if (calm) place(az0, 1.48); else place(az0 - 1.5, 1.05);
  const wake = () => { dirty = true; if (!raf && B && visible && !document.hidden) raf = requestAnimationFrame(frame); };
  // Kapı, kaput, bagaj ve kamera aynı yayla hareket eder: birlikte kalkar, birlikte durur. Yarıda başka parça seçilirse hız korunur, sıçrama olmaz.
  const SPEED = 5.5, spring = (x, v, to, w, dt) => { const d = x - to, k = v + w * d, e = Math.exp(-w * dt); return [to + (d + k * dt) * e, (v - w * k * dt) * e]; };
  const glide = (theta, phi, z, at, w = SPEED) => { const a = angles(), o = tween; theta = a.theta + THREE.MathUtils.euclideanModulo(theta - a.theta + Math.PI, 2 * Math.PI) - Math.PI; /* kısa yoldan dön */ tween = { x: [a.theta, a.phi, zoom, ...ctl.target.toArray()], to: [theta, phi, z, ...at.toArray()], v: o ? o.v : [0, 0, 0, 0, 0, 0], w }; };

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; const a = angles(); W = w; H = h; pad = wide() ? panel.offsetWidth + 20 : 0;
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); cam.aspect = w / h;
    const fit = 2 * Math.tan(rad(cam.fov / 2)), { len, h: tall } = B?.spec ?? { len: 4.9, h: 1.95 }; // aracın boyu ve yüksekliği kadraja sığsın
    far = Math.max(len / (fit * cam.aspect * (1 - pad / w)), (wide() ? 1.5 : 1.42) * tall / fit) + 1; resizeRoom(Math.max(17, far * 1.3)); // kamera hep dükkanın içinde kalır
    shift = () => cam.setViewOffset(w, h, pad / 2, h * (wide() ? (tall > 3 ? -.015 : -.07) : tall > 3 ? -.05 + .04 * rise : -.05), w, h); shift(); place(a.theta, a.phi); cam.updateProjectionMatrix(); wake();
  }

  const quality = (q) => { if (Math.abs(q - dpr) < .01) return; dpr = q; renderer.setPixelRatio(q); renderer.setSize(W, H, false); };

  let buttons = []; const v = new THREE.Vector3(), n = new THREE.Vector3();
  function makeSpots() {
    spots.replaceChildren(); buttons = B.parts.map((p) => {
      const b = document.createElement('button'); b.className = 'spot'; b.type = 'button'; b.title = label(p.part, p.side); b.setAttribute('aria-label', b.title); b.tabIndex = -1;
      b.innerHTML = '<i><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg></i>';
      b.onclick = () => onPick(p.part, p.side); spots.append(b);
      const [x, , z] = p.at; return { b, p, n: p.side ? new THREE.Vector3(0, 0, -Math.sign(x)) : new THREE.Vector3(Math.sign(z), .25, 0).normalize() };
    });
  }
  let tagW = 0; new ResizeObserver(() => { tagW = tag.offsetWidth; wake(); }).observe(tag); // ölçü her karede değil, değişince alınır
  function placeSpots() {
    const w = W, h = H;
    for (const s of buttons) {
      s.p.spot.getWorldPosition(v); n.copy(cam.position).sub(v).normalize(); const face = n.dot(s.n) > .22;
      v.project(cam); s.b.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`; s.b.classList.toggle('away', !face || (s.p === selected && s.p.target === 1) || lit(s.p));
    }
    const p = selected; tag.hidden = !p; if (!p) return; // seçilen kilidin üstünde ad ve fiyat
    p.lock.getWorldPosition(v).project(cam); const half = tagW / 2 + 10, x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h, cx = Math.min(w - pad - half, Math.max(half, x));
    tag.style.transform = `translate(${cx}px, ${Math.max(y, wide() ? 150 : 132)}px)`; tag.style.setProperty('--dx', `${x - cx}px`);
  }
  // Merkezi kilit tek parça değildir: kapılar kapalı kalır, motorların durduğu yerler parlar
  const lit = (p) => (all ? all.includes(p) : p === selected);
  const paint = () => {
    for (const p of B.paints) p.color.copy(color);
    for (const p of B.parts) { p.lock.visible = lit(p); if (p.paint) p.paint.emissiveIntensity = p === hovered && p !== selected ? .07 : 0; }
    for (const s of buttons) s.b.setAttribute('aria-pressed', lit(s.p));
    wake();
  };
  const render = () => { if (room) { renderer.getDrawingBufferSize(room.size.value); room.veil.value = .9 * (1 - .35 * rise); } renderer.render(scene, cam); };
  async function setBody(kind) {
    want = kind; if (kind === now3d) return; onBusy(true); let next; try { next = await loadCar(kind); } finally { if (want === kind) onBusy(false); }
    await renderer.compileAsync(next.car, cam, scene); next.car.traverse((o) => { if (o.isMesh) for (const t of Object.values(o.material)) if (t?.isTexture) renderer.initTexture(t); }); // ilk dönüşte takılmasın
    if (want !== kind || kind === now3d) return;
    const first = !B; if (B) scene.remove(B.car); B = next; now3d = kind; selected = all = hovered = null; scene.add(B.car); shadow.scale.set(B.spec.len / 4.9, kind === 'otomobil' ? 1 : 1.12, 1);
    for (const p of B.parts) { p.value = p.target = p.speed = 0; pose(p); }
    zoom = 1; focus = null; onZoom(1); tween = null; const a = angles(); ctl.target.copy(home()); makeSpots(); resize(); place(a.theta, a.phi);
    if (!first && !calm) canvas.animate([{ opacity: 0, transform: 'translateX(4%)' }, { opacity: 1, transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.2,.8,.3,1)' });
    paint();
  }

  const times = [];
  function frame(now) {
    // Süre yalnızca ekranın kare saatinden ölçülür; kod çalışma süresi karışırsa hareket titrer
    raf = 0; const raw = last && now - last < 400 ? now - last : 0, dt = raw ? Math.min(.05, raw / 1000) : 1 / 60; last = now; let moving = ctl.autoRotate;
    if (tween) {
      const t = tween; let rest = true;
      t.x.forEach((x, i) => { [t.x[i], t.v[i]] = spring(x, t.v[i], t.to[i], t.w, dt); if (Math.abs(t.x[i] - t.to[i]) > 5e-4 || Math.abs(t.v[i]) > 5e-3) rest = false; });
      const x = rest ? t.to : t.x; zoom = x[2]; ctl.target.fromArray(x, 3); place(x[0], x[1]); if (rest) tween = null; moving = true;
    }
    for (const p of B.parts) if (p.value !== p.target) {
      [p.value, p.speed] = spring(p.value, p.speed, p.target, SPEED, dt); if (Math.abs(p.target - p.value) < 1e-3 && Math.abs(p.speed) < 1e-2) { p.value = p.target; p.speed = 0; } pose(p); moving = true;
    }
    if (rise < 1 && stage.classList.contains('touched')) { rise = calm ? 1 : Math.min(1, rise + dt * 2.5); shift(); moving = true; }
    ctl.dampingFactor = 1 - Math.exp(-dt * 7); // süzülme süresi ekran hızından bağımsız
    if (ctl.update(dt)) moving = true;
    if (moving) {
      quality(fast); clearTimeout(rest); rest = setTimeout(() => { if (!raf) { quality(sharp()); wake(); } }, 160);
      // Son 20 karenin ortancası 50 fps altındaysa hareket netliğini kademeli düşür
      if (raw) { times.push(raw); if (times.length === 20) { const mid = times.sort((a, b) => a - b)[10]; if (mid > 20 && fast > .5) fast = Math.max(.5, fast * (mid > 32 ? .7 : .85)); times.length = 0; } }
    }
    if (dirty || moving) { render(); placeSpots(); }
    dirty = false;
    if (moving) wake(); else if (!raf) last = 0;
  }

  /* dokunma ve tıklama */
  const ray = new THREE.Raycaster();
  const hit = (e) => {
    const r = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), cam);
    const d = B && ray.intersectObjects(B.solid, false)[0]?.object.userData.part; return d ? B.parts.find((p) => p.part === d.part && p.side === d.side) : null;
  };
  let down = null, busy = 0;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; ctl.autoRotate = false; tween = null; onTouch(); wake(); });
  canvas.addEventListener('pointerup', (e) => { const from = down; down = null; if (!from || Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 7) return; const p = hit(e); if (p) onPick(p.part, p.side); });
  canvas.addEventListener('pointercancel', () => { down = null; });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || e.buttons || !B) return; clearTimeout(busy); busy = setTimeout(() => { if (down) return; const p = hit(e); canvas.style.cursor = p ? 'pointer' : ''; if (p !== hovered) { hovered = p; paint(); } }, 60); });
  canvas.addEventListener('pointerleave', () => { clearTimeout(busy); if (hovered) { hovered = null; paint(); } });
  ctl.addEventListener('change', () => { if (!raf) wake(); });
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault()); canvas.addEventListener('webglcontextrestored', wake);

  await setBody('otomobil');
  new ResizeObserver(resize).observe(stage);
  if (!calm) glide(angles().theta + 1.5, 1.48, 1, home(), 3);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }).observe(stage);
  document.addEventListener('visibilitychange', wake); wake();

  return {
    setBody, refresh: wake, setColor(hex) { color.set(hex); if (B) paint(); },
    // Yakınlaştırma yalnızca kullanıcı isteyince: seçili kilide, seçim yoksa aracın ortasına doğru
    zoom(step) {
      const z = Math.min(1, Math.max(.55, (tween?.to[2] ?? zoom) * (step > 0 ? .8 : 1.25))), to = z > .97 ? 1 : z, a = angles(); ctl.autoRotate = false;
      glide(tween ? tween.to[0] : a.theta, tween ? tween.to[1] : a.phi, to, home().lerp(focus && selected ? focus : home(), (1 - to) * 1.7), 9);
      onZoom(to); wake();
    },
    glow(boot) { if (!B || !all) return; all = B.parts.filter((p) => (boot ? p.part === 'bagaj_kilidi' : p.part !== 'kaput_kilidi')); selected = all.find((p) => p.side !== 'sag') ?? all[0]; paint(); },
    clear() { selected = focus = all = null; if (!B) return; for (const p of B.parts) p.target = 0; paint(); },
    select(part, side) {
      if (!B) return; const many = part === 'merkezi_kilit', was0 = all; all = many ? B.parts.filter((x) => x.part !== 'kaput_kilidi') : null;
      const p = many ? B.parts[0] : B.parts.find((x) => x.part === part && (x.side === side || !x.side)) ?? B.parts.find((x) => x.part === part); if (!p) return;
      const same = p === selected && !was0 === !many; for (const x of B.parts) x.target = x === p && !many ? 1 : 0;
      selected = p; ctl.autoRotate = false;
      if (!same) {
        const [deg, el] = VIEW[part], a = angles(); let to = rad(90) - rad(deg) * (p.side === 'sol' ? -1 : 1); if (!p.side) to = Math.cos(a.theta) < 0 ? rad(90) + rad(deg) : to; // ortadaki parçaya en yakın taraftan bak
        const d = THREE.MathUtils.euclideanModulo(to - a.theta + Math.PI, 2 * Math.PI) - Math.PI, was = p.value; // kamera, parça açıkken kilidin duracağı yere yaklaşır
        if (!many) p.value = 1; pose(p); B.car.updateMatrixWorld(true); const at = p.lock.getWorldPosition(new THREE.Vector3()); p.value = was; pose(p);
        glide(a.theta + d, rad(90 - el), 1, home()); focus = at; onZoom(1);
      }
      paint();
    },
  };
}
