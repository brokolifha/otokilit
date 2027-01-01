import * as THREE from 'three';
// Oto sanayi dükkanı: 360° fotoğraf (Poly Haven "autoshop_01", CC0) tabana izdüşürülür, araç dükkanın zemininde durur.
// Tek çizim olduğu için döndürürken ek yük getirmez; araçtaki yansımalar da bir kez, açılışta hesaplanır.
const TOP = 36, BOTTOM = -72, NEAR = 10.5, TURN = -.005; // fotoğrafın kırpıldığı açılar, fotoğrafta zemine basan en yakın cismin açısı (bundan uzaktaki her şey duvarda dik durur, zemine yayılmaz), açılışta arkada görünen yön (0-1)
const rad = THREE.MathUtils.degToRad;

// Zemin ve duvar tek parça; yarıçap 1, sahne ölçeği kameraya göre ayarlar. Fotoğraftaki nokta piksel başına hesaplanır, duvarlar düz kalır.
function room() {
  const g = new THREE.LatheGeometry([[0, 0], [.5, 0], [1, 0], [1, .9], [.6, 1.3], [0, 1.4]].map((p) => new THREE.Vector2(...p)), 72);
  return g;
}
const shopMaterial = (map, gain, eye) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: { map: { value: map }, gain: { value: gain }, eye: { value: eye }, veil: { value: 0 }, size: { value: new THREE.Vector2(1, 1) } },
  vertexShader: 'varying vec3 p; void main(){ vec4 w = modelMatrix * vec4(position, 1.); p = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `uniform sampler2D map; uniform float gain, veil, eye; uniform vec2 size; varying vec3 p;
    void main(){ vec3 d = normalize(p - vec3(0., eye, 0.)); float u = atan(d.z, d.x) / 6.2831853 + .5 + ${TURN};
      float v = (degrees(asin(d.y)) - ${BOTTOM.toFixed(1)}) / ${(TOP - BOTTOM).toFixed(1)};
      gl_FragColor = vec4(textureLod(map, vec2(u, clamp(v, .002, .998)), 0.).rgb * gain, 1.);
      vec2 s = gl_FragCoord.xy / size; // başlığın arkasında, aracın gerisinde kalan açık perde
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.84, .865, .875), veil * smoothstep(.52, .8, s.y) * (1. - smoothstep(.34, .6, s.x * clamp(size.x / size.y - .6, 0., 1.))));
      #include <colorspace_fragment>
    }`,
});

export async function studio(renderer, scene, small) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  const load = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY' });
  const map = await load.loadAsync(small ? '/dukkan-m.webp' : '/dukkan.webp').then((img) => { const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.wrapS = THREE.RepeatWrapping; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }).catch(() => null);
  const shop = new THREE.Mesh(room(), map ? shopMaterial(map, 1, 5) : new THREE.MeshBasicMaterial({ color: 0xc4cbcf, side: THREE.DoubleSide, toneMapped: false })); shop.renderOrder = 1; /* araçtan sonra çizilir: arkada kalan pikseller boyanmaz */ shop.frustumCulled = false;
  const resizeRoom = (r) => { shop.scale.set(r, r * .75, r); if (map) shop.material.uniforms.eye.value = r * Math.tan(rad(NEAR)); };

  // Yansımalar: dükkanın kendisi + tavan lambaları
  const env = new THREE.Scene(); if (map) { const m = new THREE.Mesh(shop.geometry, shopMaterial(map, .95, 1.75)); m.scale.set(18, 9, 18); m.position.y = -.6; env.add(m); } else env.background = new THREE.Color(0x6e777b);
  const panel = (w, h, x, y, z, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
  panel(11, 2.6, 0, 7, 0, 9); panel(12, .9, 0, 3, 8, 9); panel(12, .9, 0, 3, -8, 9); panel(5, 1.4, 9, 3, 0, 6); panel(5, 1.4, -9, 3, 0, 6); // tavan lambaları
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, .02).texture; pm.dispose();
  const key = new THREE.DirectionalLight(0xffffff, .9); key.position.set(3, 6, 4); scene.add(key);

  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
  x.filter = 'blur(10px)'; x.fillStyle = 'rgba(10,13,15,.9)'; x.beginPath(); x.roundRect(30, 30, 196, 68, 22); x.fill(); x.filter = 'blur(5px)'; x.beginPath(); x.roundRect(40, 38, 176, 52, 16); x.fill();
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = .012; shadow.renderOrder = -1; scene.add(shop, shadow);
  return { shadow, resizeRoom, room: map ? shop.material.uniforms : null };
}
