/* =========================================================
   Ikadou — scène 3D « De la parcelle à la maison » (v2, rendu réaliste)
   Ciel physique + éclairage d'ambiance dérivé du ciel, matériaux PBR
   (textures CC0 Poly Haven), arêtes arrondies, feuillage en cartes,
   occlusion ambiante (GTAO) sur ordinateur.
   Le défilement (S) démonte la villa, pose les bornes, scelle le titre,
   puis la reconstruit jusqu'à la nuit.
   ========================================================= */
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const range = (v, a, b) => clamp((v - a) / (b - a));
const smooth = (t) => t * t * (3 - 2 * t);
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const damp = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const col = (h) => new THREE.Color(h);

// Textures CC0 (polyhaven.com), auto-hébergées en WebP : 1024 px (+ normal maps) sur ordinateur, 512 px sur mobile
const TEX_BASE = new URL('../assets/tex/', import.meta.url).href;
const TEX = { laterite: 'red_laterite_soil_stones', stucco: 'white_stucco_02', clay: 'clay_plaster', planks: 'brown_planks_05', paving: 'rectangular_paving' };

export async function createScene(canvas, { mobile = false, reduced = false } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  } catch (e) { return null; }
  if (!renderer.getContext()) return null;

  const DPR = Math.min(window.devicePixelRatio || 1, mobile ? 1.35 : 1.6);
  renderer.setPixelRatio(DPR);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const FOG_DAY = col('#d9b79b'), FOG_NIGHT = col('#0d1726');
  scene.fog = new THREE.Fog(FOG_DAY.clone(), 80, 700);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.3, 1600);
  camera.position.set(13, 5, 27);
  const noAO = []; // objets exclus de l'occlusion ambiante (transparents, feuillage, ciel)

  // ---------------------------------------------------------------- textures
  const manager = new THREE.LoadingManager();
  let texResolve; const texReady = new Promise((r) => { texResolve = r; });
  manager.onLoad = () => texResolve();
  manager.onError = () => {};
  const loader = new THREE.TextureLoader(manager); loader.setCrossOrigin('anonymous');
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const texRes = mobile ? '512' : '1k';
  const tex = (name, map, srgb) => {
    const t = loader.load(`${TEX_BASE}${name}_${map}_${map === 'diff' ? texRes : '1k'}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const T = {};
  for (const k in TEX) T[k] = { diff: tex(TEX[k], 'diff', true), nor: mobile ? null : tex(TEX[k], 'nor_gl', false) };

  function pbr({ set = null, color = '#ffffff', tile = 2, rough = 0.9, metal = 0, ns = 0.7, flat = false } = {}) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: flat });
    if (set) { m.map = set.diff; if (set.nor) { m.normalMap = set.nor; m.normalScale.set(ns, ns); } }
    m.userData.tile = tile;
    return m;
  }
  // variation de couleur à grande échelle (casse la répétition des textures)
  function macro(mat, k = 0.04, lo = 0.8, hi = 1.12) {
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPosM;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWPosM = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWPosM;
        float hshM(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vnM(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hshM(i), hshM(i + vec2(1, 0)), f.x), mix(hshM(i + vec2(0, 1)), hshM(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
        float macM = vnM(vWPosM.xz * ${k.toFixed(3)}) * 0.6 + vnM(vWPosM.xz * ${(k * 3.3).toFixed(3)}) * 0.4;
        diffuseColor.rgb *= mix(${lo.toFixed(2)}, ${hi.toFixed(2)}, macM);`);
    };
    mat.customProgramCacheKey = () => `macro-${k}-${lo}-${hi}`;
    return mat;
  }

  // ---------------------------------------------------------------- matériaux
  const M = {
    wall: pbr({ set: T.stucco, color: '#f5eee4', tile: 2.4, rough: 0.92, ns: 0.55 }),
    wall2: pbr({ set: T.stucco, color: '#ebdfcd', tile: 2.4, rough: 0.9, ns: 0.5 }),
    concrete: pbr({ set: T.stucco, color: '#c9c2b6', tile: 2, rough: 0.95, ns: 0.8 }),
    terracotta: pbr({ set: T.clay, color: '#c9734c', tile: 1.2, rough: 0.88, ns: 0.9 }),
    ochre: pbr({ set: T.clay, color: '#e6cba6', tile: 2.2, rough: 0.95, ns: 0.9 }),
    cap: pbr({ set: T.clay, color: '#c8ab86', tile: 1.5, rough: 0.9, ns: 0.6 }),
    wood: pbr({ set: T.planks, color: '#b07d55', tile: 1.4, rough: 0.7, ns: 0.6 }),
    paving: pbr({ set: T.paving, color: '#efe3d2', tile: 2.2, rough: 0.85, ns: 0.8 }),
    ground: macro(pbr({ set: T.laterite, color: '#ffffff', tile: 3.2, rough: 1, ns: 1.0 }), 0.035, 0.95, 1.4),
    parcel: macro(pbr({ set: T.laterite, color: '#ffe0cc', tile: 2.6, rough: 1, ns: 0.8 }), 0.12, 1.15, 1.32),
    road: macro(pbr({ set: T.laterite, color: '#ffc49e', tile: 4, rough: 1, ns: 0.35 }), 0.05, 1.15, 1.38),
    mud: macro(pbr({ set: T.clay, color: '#b9825a', tile: 3, rough: 1 }), 0.05),
    gate: new THREE.MeshStandardMaterial({ color: '#155a63', roughness: 0.42, metalness: 0.3 }),
    alu: new THREE.MeshStandardMaterial({ color: '#2e3236', roughness: 0.4, metalness: 0.75 }),
    white: new THREE.MeshStandardMaterial({ color: '#eceae5', roughness: 0.5, metalness: 0.05 }),
    red: new THREE.MeshStandardMaterial({ color: '#a82c22', roughness: 0.6 }),
    tank: new THREE.MeshStandardMaterial({ color: '#1c1f21', roughness: 0.55 }),
    solar: new THREE.MeshStandardMaterial({ color: '#16233d', roughness: 0.18, metalness: 0.8 }),
    trunk: new THREE.MeshStandardMaterial({ color: '#4d3a2c', roughness: 0.95 }),
    pole: new THREE.MeshStandardMaterial({ color: '#9d978d', roughness: 0.9 }),
    hill: new THREE.MeshStandardMaterial({ color: '#9b7462', roughness: 1 }),
    river: new THREE.MeshStandardMaterial({ color: '#58909a', roughness: 0.15, metalness: 0.2 }),
    soil: new THREE.MeshStandardMaterial({ color: '#6b3c25', roughness: 1 }),
    glass: new THREE.MeshStandardMaterial({ color: '#1d2a33', roughness: 0.06, metalness: 0.85, emissive: col('#ffb35c'), emissiveIntensity: 0.0 }),
    lamp: new THREE.MeshStandardMaterial({ color: '#3a2e22', emissive: col('#ffb766'), emissiveIntensity: 0.1, roughness: 0.5 }),
    bulb: new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: col('#ffc477'), emissiveIntensity: 0.2, roughness: 0.4 }),
    claustraGlow: new THREE.MeshStandardMaterial({ color: '#241a12', emissive: col('#ffa24d'), emissiveIntensity: 0.0, roughness: 1 }),
  };
  M.road.polygonOffset = true; M.road.polygonOffsetFactor = -1; M.parcel.polygonOffset = true; M.parcel.polygonOffsetFactor = -1;

  // ---------------------------------------------------------------- helpers géométrie
  function projectUV(geo, tile, ox = 0, oy = 0, oz = 0) {
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + ox, y = p.getY(i) + oy, z = p.getZ(i) + oz;
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      let u, v;
      if (ax >= ay && ax >= az) { u = z; v = y; } else if (ay >= az) { u = x; v = z; } else { u = x; v = y; }
      uv[i * 2] = u / tile; uv[i * 2 + 1] = v / tile;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  function box(w, h, d, mat, x = 0, y = 0, z = 0, parent = scene, shadow = true, round = 0.035) {
    const r = Math.min(round, Math.min(w, h, d) / 2 - 0.002);
    const g = r > 0.008 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
    g.translate(0, h / 2, 0);
    projectUV(g, mat.userData.tile || 2, x, y, z);
    const m = new THREE.Mesh(g, mat); m.position.set(x, y, z);
    m.castShadow = shadow && !(w < 0.16 && d < 0.16); m.receiveShadow = true; parent.add(m); return m;
  }
  function flat(w, d, mat, x, y, z, parent = scene) {
    const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); projectUV(g, mat.userData.tile || 2, x, 0, z);
    const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.receiveShadow = true; parent.add(m); return m;
  }
  function cyl(rt, rb, h, mat, x, y, z, parent = scene, seg = 14) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.translate(0, h / 2, 0);
    const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  }
  const group = (x = 0, y = 0, z = 0, parent = scene) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

  // fenêtre complète : vitrage + cadre alu + appui
  function windowZ(parent, cx, y0, z, w, h, sill = true) {
    box(w, h, 0.05, M.glass, cx, y0, z, parent, false, 0);
    const t = 0.07, dp = 0.11;
    box(w + t * 2, t, dp, M.alu, cx, y0 + h, z, parent, false, 0);
    box(w + t * 2, t, dp, M.alu, cx, y0 - t, z, parent, false, 0);
    box(t, h, dp, M.alu, cx - w / 2 - t / 2, y0, z, parent, false, 0);
    box(t, h, dp, M.alu, cx + w / 2 + t / 2, y0, z, parent, false, 0);
    if (w > 1.6) box(0.05, h, dp, M.alu, cx, y0, z, parent, false, 0);
    if (sill) box(w + 0.24, 0.07, 0.2, M.wall2, cx, y0 - t - 0.07, z + 0.06, parent, true, 0.01);
  }
  function windowX(parent, x, y0, cz, w, h) {
    box(0.05, h, w, M.glass, x, y0, cz, parent, false, 0);
    const t = 0.07, dp = 0.11;
    box(dp, t, w + t * 2, M.alu, x, y0 + h, cz, parent, false, 0);
    box(dp, t, w + t * 2, M.alu, x, y0 - t, cz, parent, false, 0);
    box(dp, h, t, M.alu, x, y0, cz - w / 2 - t / 2, parent, false, 0);
    box(dp, h, t, M.alu, x, y0, cz + w / 2 + t / 2, parent, false, 0);
    box(0.2, 0.07, w + 0.24, M.wall2, x + 0.06, y0 - t - 0.07, cz, parent, true, 0.01);
  }
  // climatiseur (unité extérieure) — omniprésent à Bamako
  function acUnit(parent, x, y, z, rotY = 0) {
    const g = group(x, y, z, parent); g.rotation.y = rotY;
    box(0.82, 0.56, 0.3, M.white, 0, 0, 0, g, true, 0.03);
    const grill = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), M.alu); grill.position.set(-0.13, 0.28, 0.152); g.add(grill);
    box(0.04, 0.9, 0.04, M.white, 0.3, 0.5, -0.1, g, false, 0);
    return g;
  }
  // gargouille (évacuation de toit)
  const spout = (parent, x, y, z, rotY = 0) => { const s = box(0.14, 0.12, 0.6, M.concrete, x, y, z, parent, true, 0.01); s.rotation.y = rotY; return s; };

  // ---------------------------------------------------------------- feuillage (cartes)
  function atlas(kind, seed) {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d'), r = rng(seed);
    if (kind === 'grass') {
      for (let i = 0; i < 90; i++) {
        const x = 40 + r() * 432, h = 150 + r() * 300, bend = (r() - 0.5) * 120;
        g.strokeStyle = `hsl(${55 + r() * 30}, ${35 + r() * 25}%, ${30 + r() * 30}%)`; g.lineWidth = 2 + r() * 4; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, 512); g.quadraticCurveTo(x + bend * 0.3, 512 - h * 0.6, x + bend, 512 - h); g.stroke();
      }
    } else {
      const n = kind === 'bougain' ? 120 : 95;
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2, rad = Math.sqrt(r()) * 205, x = 256 + Math.cos(a) * rad, y = 256 + Math.sin(a) * rad;
        const flower = kind === 'bougain' && r() > 0.3;
        const L = flower ? 22 + r() * 20 : (kind === 'mango' ? 46 + r() * 34 : 30 + r() * 26), W = L * (flower ? 0.7 : kind === 'mango' ? 0.27 : 0.42);
        g.save(); g.translate(x, y); g.rotate(r() * Math.PI * 2);
        g.fillStyle = flower ? `hsl(${318 + r() * 18}, ${70 + r() * 20}%, ${38 + r() * 18}%)`
          : kind === 'mango' ? `hsl(${98 + r() * 24}, ${38 + r() * 22}%, ${16 + r() * 18}%)` : `hsl(${80 + r() * 34}, ${30 + r() * 25}%, ${20 + r() * 22}%)`;
        g.beginPath(); g.moveTo(-L / 2, 0); g.quadraticCurveTo(0, -W, L / 2, 0); g.quadraticCurveTo(0, W, -L / 2, 0); g.fill();
        if (!flower) { g.strokeStyle = 'rgba(230,240,190,.22)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(L / 2, 0); g.stroke(); }
        g.restore();
      }
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  const leafUniforms = { uTime: { value: 0 }, uSway: { value: reduced ? 0 : 1 } };
  function leafMaterial(map, rough = 0.75) {
    const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: rough, metalness: 0 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = leafUniforms.uTime; sh.uniforms.uSway = leafUniforms.uSway;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aNrm;\nuniform float uTime, uSway;')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(aNrm);')
        .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
          #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.45;
          #else
          float ph = 0.0;
          #endif
          float sw = sin(uTime * 1.4 + ph) * uSway;
          transformed.x += sw * 0.05 * (position.y + 0.6); transformed.z += cos(uTime * 1.1 + ph) * 0.03 * uSway;`);
      // normales cohérentes des deux côtés de la carte (pas d'inversion en face arrière)
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal); nonPerturbedNormal = normal;');
    };
    m.customProgramCacheKey = () => 'leaf-v1';
    return m;
  }
  const leafDepth = (map) => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.45 });
  // nuage de cartes dans un ellipsoïde ; normales orientées vers l'extérieur pour un ombrage volumique
  function foliage(parent, map, canopies, opt = {}) {
    const { card = 1.5, per = 120, shade = [0.55, 1.08], rough = 0.75 } = opt;
    const count = canopies.reduce((a, c) => a + (c.n || per), 0);
    const geo = new THREE.PlaneGeometry(card, card);
    const nrm = new Float32Array(count * 3);
    const mesh = new THREE.InstancedMesh(geo, leafMaterial(map, rough), count);
    mesh.customDepthMaterial = leafDepth(map);
    mesh.castShadow = true; mesh.receiveShadow = true;
    const d = new THREE.Object3D(), q = new THREE.Quaternion(), out = new THREE.Vector3(), c = new THREE.Color(), r = rng(opt.seed || 9);
    let k = 0;
    canopies.forEach((cp) => {
      const n = cp.n || per;
      for (let i = 0; i < n; i++) {
        const u = r() * Math.PI * 2, v = Math.acos(2 * r() - 1), rr = Math.pow(r(), 0.35);
        out.set(Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u));
        d.position.set(cp.x + out.x * cp.rx * rr, cp.y + out.y * cp.ry * rr, cp.z + out.z * cp.rz * rr);
        d.rotation.set(r() * Math.PI, r() * Math.PI * 2, r() * Math.PI);
        const s = (cp.s || 1) * (0.75 + r() * 0.6); d.scale.set(s, s, s); d.updateMatrix(); mesh.setMatrixAt(k, d.matrix);
        out.y += 0.35; out.normalize();
        q.copy(d.quaternion).invert(); out.applyQuaternion(q);
        nrm[k * 3] = out.x; nrm[k * 3 + 1] = out.y; nrm[k * 3 + 2] = out.z;
        const hgt = (d.position.y - (cp.y - cp.ry)) / (2 * cp.ry);
        const l = lerp(shade[0], shade[1], clamp(hgt * 0.7 + rr * 0.3)) * (0.88 + r() * 0.2);
        mesh.setColorAt(k, c.setRGB(l, l, l)); k++;
      }
    });
    geo.setAttribute('aNrm', new THREE.InstancedBufferAttribute(nrm, 3));
    parent.add(mesh); noAO.push(mesh);
    return mesh;
  }
  const leafMango = atlas('mango', 3), leafNeem = atlas('neem', 5), leafBougain = atlas('bougain', 7), grassTex = atlas('grass', 11);

  // ---------------------------------------------------------------- parts pilotées par S
  const parts = [];
  const part = (obj, { sink = [-10, -9], build = [-10, -9], out = null, mode = 'grow' } = {}) => {
    parts.push({ obj, sink, build, out, mode, p0: obj.position.clone(), s0: obj.scale.clone(), last: -1 });
    return obj;
  };
  function applyPart(p, s) {
    let v = Math.max(1 - range(s, p.sink[0], p.sink[1]), range(s, p.build[0], p.build[1]));
    if (p.out) v *= 1 - range(s, p.out[0], p.out[1]);
    if (Math.abs(v - p.last) < 1e-4) return;
    p.last = v;
    const o = p.obj;
    o.visible = v > 0.002;
    if (!o.visible) return;
    if (p.mode === 'grow') o.scale.y = p.s0.y * Math.max(0.001, easeOutCubic(v));
    else if (p.mode === 'pop') { const k = Math.max(0.001, easeOutBack(v)); o.scale.set(p.s0.x * k, p.s0.y * k, p.s0.z * k); }
    else if (p.mode === 'drop') { o.position.y = p.p0.y + (1 - easeOutCubic(v)) * 6; }
    else if (p.mode === 'spread') { const k = Math.max(0.001, easeOutCubic(v)); o.scale.set(p.s0.x * k, p.s0.y, p.s0.z * k); }
    else if (p.mode === 'stretch') { o.scale.x = p.s0.x * Math.max(0.001, easeOutCubic(v)); }
    else if (p.mode === 'show') { o.visible = v > 0.5; }
  }

  // ---------------------------------------------------------------- ciel physique + nuages
  const sunDir = (el, azDeg = -32) => new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - el), THREE.MathUtils.degToRad(azDeg));
  function makeSky() {
    const s = new Sky(); s.scale.setScalar(1300);
    const u = s.material.uniforms;
    u.turbidity.value = 3.2; u.rayleigh.value = 3.0; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.78;
    return s;
  }
  const sky = makeSky(); scene.add(sky); noAO.push(sky);
  const SUN_DAY = 19, SUN_NIGHT = -10;
  sky.material.uniforms.sunPosition.value.copy(sunDir(SUN_DAY));

  // éclairage d'ambiance : carte d'environnement générée depuis le même ciel
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene(); const envSky = makeSky(); envScene.add(envSky);
  envSky.material.uniforms.sunPosition.value.copy(sunDir(SUN_DAY));
  const envDay = pmrem.fromScene(envScene, 0.03, 0.1, 3000).texture;
  envSky.material.uniforms.sunPosition.value.copy(sunDir(-4));
  const envNight = pmrem.fromScene(envScene, 0.03, 0.1, 3000).texture;
  scene.environment = envDay; scene.environmentIntensity = 1;

  const cloudU = { uTime: { value: 0 }, uLit: { value: col('#ffd6ae') }, uShade: { value: col('#a98d9e') }, uOpacity: { value: 0.85 }, uCover: { value: 0.52 } };
  const clouds = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: cloudU, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime, uOpacity, uCover; uniform vec3 uLit, uShade; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++){ v += a * n(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }
      void main(){
        vec2 p = vW.xz * 0.0016 + vec2(uTime * 0.0035, uTime * 0.001);
        float base = fbm(p * vec2(1.0, 2.4));
        float m = smoothstep(uCover, uCover + 0.22, base);
        float lit = smoothstep(uCover, uCover + 0.5, fbm(p * 1.7 + 3.0));
        float fade = smoothstep(1500.0, 380.0, length(vW.xz));
        gl_FragColor = vec4(mix(uShade, uLit, lit), m * fade * uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  clouds.position.y = 230; scene.add(clouds); noAO.push(clouds);

  // étoiles + lune
  const starGeo = new THREE.BufferGeometry();
  { const r = rng(7), n = mobile ? 900 : 1800, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const u = r() * Math.PI * 2, v = Math.acos(1 - r() * 0.92); pos[i * 3] = Math.sin(v) * Math.cos(u) * 600; pos[i * 3 + 1] = Math.cos(v) * 600 + 15; pos[i * 3 + 2] = Math.sin(v) * Math.sin(u) * 600; }
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); }
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#ffffff', size: mobile ? 1.5 : 1.7, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  scene.add(stars); noAO.push(stars);
  const moonDirV = new THREE.Vector3(-0.32, 0.4, -0.86).normalize();
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,255,245,1)'); gr.addColorStop(0.09, 'rgba(250,248,235,1)'); gr.addColorStop(0.11, 'rgba(200,215,255,.35)'); gr.addColorStop(0.4, 'rgba(150,175,255,.08)'); gr.addColorStop(1, 'rgba(120,150,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })(), transparent: true, opacity: 0, fog: false, depthWrite: false }));
  moon.scale.setScalar(70); scene.add(moon); noAO.push(moon);

  // ---------------------------------------------------------------- lumière
  const hemi = new THREE.HemisphereLight('#cfdcff', '#a55c38', 0.18);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffbd7d', 5.2);
  sun.target.position.set(0, 0, -2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mobile ? 1536 : 4096, mobile ? 1536 : 4096);
  Object.assign(sun.shadow.camera, { left: -27, right: 27, top: 27, bottom: -27, near: 1, far: 160 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.022;
  scene.add(sun, sun.target);
  const SUN_COL_DAY = col('#ffbb7a'), MOON_COL = col('#9fb4ff');
  const sunPosDay = sunDir(SUN_DAY).multiplyScalar(80), moonPos = moonDirV.clone().multiplyScalar(80);

  const warm1 = new THREE.PointLight('#ffad5a', 0, 15, 2); warm1.position.set(-2.5, 2.8, 5.5);
  const warm2 = new THREE.PointLight('#ffad5a', 0, 13, 2); warm2.position.set(1.5, 3.2, 1.2);
  const warm3 = new THREE.PointLight('#ffc27a', 0, 9, 2); warm3.position.set(0, 3.0, 11.2);
  scene.add(warm1, warm2, warm3);

  // ---------------------------------------------------------------- sol, routes, ombres de contact
  flat(3200, 3200, M.ground, 0, 0, 0);
  flat(15, 20, M.parcel, 0, 0.006, 0);
  flat(1400, 7, M.road, 0, 0.012, 14);
  flat(6.5, 1400, M.road, -11.2, 0.01, 0);

  const aoTex = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 128; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
    return new THREE.CanvasTexture(c); })();
  const aoMat = new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false, opacity: mobile ? 0.45 : 0.28, color: '#2a140a', polygonOffset: true, polygonOffsetFactor: -2 });
  // bande d'ombre de contact le long d'un mur : (x1,z1)->(x2,z2), côté = normale sortante
  function contact(parent, x1, z1, x2, z2, nx, nz, w = 0.9) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const g = new THREE.PlaneGeometry(len, w); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, aoMat); m.renderOrder = 1;
    m.position.set((x1 + x2) / 2 + nx * w / 2, 0.02, (z1 + z2) / 2 + nz * w / 2);
    m.rotation.y = Math.atan2(nx, nz); parent.add(m); noAO.push(m); return m;
  }

  // ---------------------------------------------------------------- voisinage
  const nbMats = [['#efe5d6', T.stucco], ['#e5c9a8', T.clay], ['#ecd3c6', T.stucco], ['#d6cfc3', T.stucco], ['#e6d0a6', T.clay], ['#f1e8da', T.stucco], ['#dcc4ad', T.clay]]
    .map(([c, s]) => pbr({ set: s, color: c, tile: 2.4, rough: 0.95, ns: 0.6 }));
  const darkWin = new THREE.MeshStandardMaterial({ color: '#1a1d20', roughness: 0.2, metalness: 0.6 });
  function neighbor(x, z, seed, built = true) {
    const r = rng(seed), g = group(x, 0, z), m = nbMats[Math.floor(r() * nbMats.length)];
    const W = 15, D = 20, Hw = 1.9 + r() * 0.5, Tk = 0.2;
    box(W, Hw, Tk, m, 0, 0, D / 2, g); box(W, Hw, Tk, m, 0, 0, -D / 2, g);
    box(Tk, Hw, D, m, -W / 2, 0, 0, g); box(Tk, Hw, D, m, W / 2, 0, 0, g);
    box(W + 0.1, 0.1, Tk + 0.1, M.cap, 0, Hw, D / 2, g, false, 0);
    contact(g, -W / 2, D / 2 + 0.1, W / 2, D / 2 + 0.1, 0, 1);
    if (!built) return g;
    const hw = 8 + r() * 3, hd = 7 + r() * 3, hh = 3 + r() * 0.6, hz = -D / 2 + hd / 2 + 1 + r() * 2, hx = (r() - 0.5) * 2;
    box(hw, hh, hd, m, hx, 0, hz, g);
    box(hw + 0.4, 0.3, hd + 0.4, M.cap, hx, hh, hz, g);
    for (let i = 0; i < 3; i++) box(1.1, 1.2, 0.06, darkWin, hx - hw / 2 + 1.4 + i * (hw - 2.8) / 2, 1.0, hz + hd / 2 + 0.01, g, false, 0);
    if (r() > 0.45) { const uw = hw * (0.5 + r() * 0.3); box(uw, 2.8, hd * 0.7, m, hx + (r() - 0.5) * 3, hh + 0.3, hz - 0.5, g); box(1.0, 1.1, 0.06, darkWin, hx, hh + 1.3, hz - 0.5 + hd * 0.35 + 0.01, g, false, 0); }
    if (r() > 0.35) cyl(0.5, 0.5, 1.15, M.tank, hx + hw / 2 - 1, hh + 0.3, hz - hd / 2 + 1, g);
    return g;
  }
  [[15.4, 0, 1, true], [15.4, -20.4, 2, true], [0, -20.4, 3, false], [-22, 0, 4, true], [-22, -20.4, 5, false],
   [30.8, 0, 6, true], [36, 27.7, 10, true], [52, 27.7, 16, false],
   [30.8, -20.4, 11, true], [-37.4, 0, 12, false], [-37.4, 27.7, 13, true], [-22, -40.8, 14, true], [15.4, -40.8, 15, true]]
    .forEach(([x, z, s, b]) => neighbor(x, z, s, b));

  // ville lointaine
  {
    const r = rng(21), n = mobile ? 110 : 220;
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0); projectUV(geo, 0.3);
    const im = new THREE.InstancedMesh(geo, pbr({ set: T.stucco, tile: 0.3, rough: 0.95 }), n);
    const d = new THREE.Object3D(), c = new THREE.Color(), cs = ['#e4d6c0', '#d9b99a', '#e8cfc4', '#cfc9bd', '#dcc7a2', '#c9a37f', '#efe6d6'];
    for (let i = 0; i < n; i++) {
      let x, z; do { const a = r() * Math.PI * 2, rad = 55 + r() * 230; x = Math.cos(a) * rad; z = Math.sin(a) * rad; } while (Math.abs(x) < 50 && z > -60 && z < 45);
      d.position.set(x, 0, z); d.rotation.y = (r() < 0.5 ? 0 : Math.PI / 2) + (r() - 0.5) * 0.1;
      d.scale.set(6 + r() * 8, 2.8 + r() * (r() > 0.85 ? 9 : 4), 6 + r() * 8); d.updateMatrix();
      im.setMatrixAt(i, d.matrix); im.setColorAt(i, c.set(cs[Math.floor(r() * cs.length)]));
    }
    im.receiveShadow = true; scene.add(im);
  }

  // arbres : troncs instanciés + feuillage en cartes
  {
    const r = rng(33), n = mobile ? 70 : 150;
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.3, 1, 7); trunkGeo.translate(0, 0.5, 0);
    const trunks = new THREE.InstancedMesh(trunkGeo, M.trunk, n); trunks.castShadow = true;
    const d = new THREE.Object3D(), canopies = [];
    const fixed = [[-36, 23], [31, 21], [-17.5, 9], [-16.8, -12], [24, 11.5], [9.5, -12.5], [-30, 8], [40, 9], [-8, -14]];
    for (let i = 0; i < n; i++) {
      let x, z;
      if (i < fixed.length) [x, z] = fixed[i];
      else do { const a = r() * Math.PI * 2, rad = 20 + r() * 200; x = Math.cos(a) * rad; z = Math.sin(a) * rad; }
      while ((Math.abs(x) < 9 && Math.abs(z) < 12) || (x > -32 && x < 32 && z > 9 && z < 48) || Math.abs(z - 14) < 4.5 || Math.abs(x + 11.2) < 4);
      const s = 0.8 + r() * 0.75, th = 2.3 * s;
      d.position.set(x, 0, z); d.rotation.set(0, r() * 6, 0); d.scale.set(s, th, s); d.updateMatrix(); trunks.setMatrixAt(i, d.matrix);
      const far = Math.hypot(x, z) > 70;
      canopies.push({ x, y: th + 1.3 * s, z, rx: 2.4 * s, ry: 1.6 * s, rz: 2.4 * s, n: far ? 22 : (mobile ? 30 : 48), s: 1.25 * s });
    }
    scene.add(trunks);
    foliage(scene, leafNeem, canopies, { card: 1.6, seed: 34, shade: [0.5, 1.0] });
  }

  // poteaux électriques + câbles le long de la route
  {
    const wireMat = new THREE.LineBasicMaterial({ color: '#1d1b1a', transparent: true, opacity: 0.85 });
    const xs = [-90, -58, -26, 38, 70, 102]; // aucun poteau dans l'axe des caméras
    xs.forEach((x) => {
      cyl(0.11, 0.16, 8.6, M.pole, x, 0, 18.2, scene, 8);
      const cb = box(1.6, 0.1, 0.1, M.pole, x, 8.2, 18.2, scene, true, 0); cb.castShadow = true;
    });
    for (let i = 0; i < xs.length - 1; i++) for (const dx of [-0.7, 0, 0.7]) {
      if (xs[i] === -26) continue; // pas de câbles devant la maison
      const A = new THREE.Vector3(xs[i] + dx * 0.0, 8.3, 18.2 + dx), B = new THREE.Vector3(xs[i + 1], 8.3, 18.2 + dx), pts = [];
      for (let k = 0; k <= 16; k++) { const t = k / 16, p = A.clone().lerp(B, t); p.y -= Math.sin(t * Math.PI) * 0.9; pts.push(p); }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat); scene.add(line); noAO.push(line);
    }
  }

  // herbes sèches au pied des murs et en bord de route
  {
    const r = rng(61), spots = [];
    for (let i = 0; i < 70; i++) spots.push([-7.75 + (r() - 0.5) * 0.4, 10.4 + r() * 0.8]);
    for (let i = 0; i < 70; i++) { const x = -7.2 + r() * 14.4; if (Math.abs(x) > 2.6) spots.push([x, 10.25 + r() * 0.5]); }
    for (let i = 0; i < 200; i++) spots.push([(r() - 0.5) * 120, 17.6 + r() * 1.8]);
    for (let i = 0; i < 120; i++) spots.push([-14.6 + r() * 0.9, (r() - 0.5) * 100]);
    for (let i = 0; i < 60; i++) spots.push([7.75 + r() * 0.4, -9 + r() * 18]);
    const geo = new THREE.PlaneGeometry(0.7, 0.55); geo.translate(0, 0.27, 0);
    const n = spots.length * 2, nrm = new Float32Array(n * 3);
    const mesh = new THREE.InstancedMesh(geo, leafMaterial(grassTex, 0.9), n); mesh.receiveShadow = true;
    const d = new THREE.Object3D(), c = new THREE.Color(); let k = 0;
    spots.forEach(([x, z]) => { const s = 0.6 + r() * 0.9, a = r() * Math.PI; for (let j = 0; j < 2; j++) {
      d.position.set(x, 0, z); d.rotation.set(0, a + j * Math.PI / 2, 0); d.scale.set(s, s * (0.8 + r() * 0.5), s); d.updateMatrix(); mesh.setMatrixAt(k, d.matrix);
      nrm[k * 3] = 0; nrm[k * 3 + 1] = 1; nrm[k * 3 + 2] = 0; const l = 0.75 + r() * 0.35; mesh.setColorAt(k, c.setRGB(l, l, l * 0.9)); k++; } });
    geo.setAttribute('aNrm', new THREE.InstancedBufferAttribute(nrm, 3));
    scene.add(mesh); noAO.push(mesh);
  }

  // château d'eau, mosquée soudano-sahélienne, collines, fleuve
  {
    const g = group(74, 0, -46), legM = pbr({ set: T.stucco, color: '#d9d4ca', tile: 1.5 }), tankM = pbr({ set: T.stucco, color: '#eceff1', tile: 2 });
    [[-2, -2], [2, -2], [-2, 2], [2, 2]].forEach(([x, z]) => cyl(0.3, 0.4, 13, legM, x, 0, z, g, 8));
    cyl(4.2, 3.2, 4.6, tankM, 0, 12.9, 0, g, 24);
    cyl(4.25, 4.25, 0.7, new THREE.MeshStandardMaterial({ color: '#13889c', roughness: 0.6 }), 0, 16.0, 0, g, 24);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.3, 1.6, 24), tankM); roof.position.y = 18.3; g.add(roof);
  }
  {
    const g = group(66, 0, -118); g.rotation.y = -0.5;
    box(18, 7, 12, M.mud, 0, 0, 0, g, false, 0.2);
    const towerGeo = new THREE.CylinderGeometry(0.9, 1.7, 13, 4, 1); towerGeo.translate(0, 6.5, 0); projectUV(towerGeo, 3);
    [-6.5, 0, 6.5].forEach((x, i) => {
      const t = new THREE.Mesh(towerGeo, M.mud); t.position.set(x, 0, -6.2); t.rotation.y = Math.PI / 4; t.scale.y = i === 1 ? 1.25 : 1; g.add(t);
      const egg = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), M.white); egg.position.set(x, (i === 1 ? 16.4 : 13.2), -6.2); g.add(egg);
    });
    const tor = new THREE.CylinderGeometry(0.07, 0.07, 1.4, 4); tor.rotateZ(Math.PI / 2);
    const ti = new THREE.InstancedMesh(tor, M.trunk, 54), d = new THREE.Object3D(); let k = 0;
    for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) { d.position.set(-9.1, 1.6 + row * 2, -5 + i * 1.25); d.updateMatrix(); ti.setMatrixAt(k++, d.matrix); d.position.set(9.1, 1.6 + row * 2, -5 + i * 1.25); d.updateMatrix(); ti.setMatrixAt(k++, d.matrix); }
    g.add(ti);
    for (let i = 0; i < 9; i++) box(0.6, 1.4, 0.6, M.mud, -8 + i * 2, 7, 6, g, false, 0.05);
  }
  {
    const r = rng(44);
    for (let i = 0; i < 9; i++) { const h = new THREE.Mesh(new THREE.IcosahedronGeometry(120 + r() * 70, 3), M.hill); h.position.set(-520 + i * 125 + r() * 40, -14, -470 - r() * 90); h.scale.set(1.6, 0.13 + r() * 0.07, 0.8); scene.add(h); }
    const river = flat(1800, 70, M.river, 0, 0.05, -215); river.receiveShadow = false;
  }

  // ---------------------------------------------------------------- LA PARCELLE (15 m × 20 m, portail au sud)
  const W2 = 7.5, D2 = 10;
  const corners = [[-W2, D2], [W2, D2], [W2, -D2], [-W2, -D2]];
  corners.forEach(([x, z], i) => {
    const g = group(x, 0, z);
    box(0.3, 0.7, 0.3, M.concrete, 0, 0, 0, g, true, 0.02);
    box(0.32, 0.12, 0.32, M.red, 0, 0.7, 0, g, true, 0.02);
    part(g, { build: [0.17 + i * 0.025, 0.205 + i * 0.025], out: [0.685, 0.7], mode: 'pop' });
  });
  const lineMat = new THREE.MeshBasicMaterial({ color: '#5fe6f4', toneMapped: false, transparent: true, opacity: 0.95 });
  corners.forEach(([x, z], i) => {
    const [x2, z2] = corners[(i + 1) % 4], len = Math.hypot(x2 - x, z2 - z);
    const g = new THREE.PlaneGeometry(len, 0.14); g.translate(len / 2, 0, 0); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, lineMat); m.position.set(x, 0.05, z); m.rotation.y = -Math.atan2(z2 - z, x2 - x);
    scene.add(m); noAO.push(m);
    part(m, { build: [0.21 + i * 0.022, 0.25 + i * 0.022], out: [0.66, 0.695], mode: 'stretch' });
  });

  // dôme du titre foncier
  const domeU = { uOpacity: { value: 0 }, uTime: { value: 0 }, uColor: { value: col('#f3c56b') } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: domeU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform float uOpacity, uTime; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      void main(){
        float f = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 2.4); // borné : pow(<0) = NaN sur GPU
        float scan = smoothstep(0.46, 0.5, abs(fract(vUv.y * 12.0 - uTime * 0.18) - 0.5)) * 0.35;
        float mer = smoothstep(0.482, 0.5, abs(fract(vUv.x * 32.0) - 0.5)) * 0.22;
        gl_FragColor = vec4(uColor * (0.8 + f), (f * 0.95 + scan + mer) * uOpacity);
        #include <colorspace_fragment>
      }`,
  }));
  dome.visible = false; scene.add(dome); noAO.push(dome);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 96), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08; ring.visible = false; scene.add(ring); noAO.push(ring);

  // ---------------------------------------------------------------- textures nominatives (plaque + titre)
  const plaqueCanvas = document.createElement('canvas'); plaqueCanvas.width = 640; plaqueCanvas.height = 340;
  const plaqueTex = new THREE.CanvasTexture(plaqueCanvas); plaqueTex.colorSpace = THREE.SRGBColorSpace; plaqueTex.anisotropy = 4;
  const deedCanvas = document.createElement('canvas'); deedCanvas.width = 600; deedCanvas.height = 780;
  const deedTex = new THREE.CanvasTexture(deedCanvas); deedTex.colorSpace = THREE.SRGBColorSpace; deedTex.anisotropy = 4;
  let familyName = '';
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function fitFont(g, text, maxW, size, tpl) { let s = size; g.font = tpl(s); while (g.measureText(text).width > maxW && s > 30) { s -= 3; g.font = tpl(s); } return s; }
  function drawPlaque() {
    const g = plaqueCanvas.getContext('2d'), W = 640, Hh = 340;
    g.clearRect(0, 0, W, Hh);
    const gr = g.createLinearGradient(0, 0, W, Hh);
    gr.addColorStop(0, '#9f7337'); gr.addColorStop(0.42, '#ecd39a'); gr.addColorStop(0.6, '#d9b56f'); gr.addColorStop(1, '#94672f');
    g.fillStyle = gr; rr(g, 0, 0, W, Hh, 28); g.fill();
    g.strokeStyle = 'rgba(60,38,12,.55)'; g.lineWidth = 6; rr(g, 18, 18, W - 36, Hh - 36, 18); g.stroke();
    g.textAlign = 'center';
    const engrave = (t, x, y) => { g.fillStyle = 'rgba(255,240,205,.55)'; g.fillText(t, x, y + 2); g.fillStyle = '#3a2610'; g.fillText(t, x, y); };
    g.font = '700 30px Manrope, sans-serif'; if ('letterSpacing' in g) g.letterSpacing = '10px';
    engrave('FAMILLE', W / 2 + 5, 104);
    if ('letterSpacing' in g) g.letterSpacing = '0px';
    const name = familyName || 'Votre nom';
    fitFont(g, name, W - 100, 108, (s) => `italic 500 ${s}px Fraunces, Georgia, serif`);
    if (!familyName) g.globalAlpha = 0.5;
    engrave(name, W / 2, 236); g.globalAlpha = 1;
    g.strokeStyle = '#3a2610'; g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(W / 2 - 110, 290); g.lineTo(W / 2 + 62, 290); g.lineTo(W / 2 + 86, 272); g.lineTo(W / 2 + 110, 290); g.stroke();
    plaqueTex.needsUpdate = true;
  }
  function drawDeed() {
    const g = deedCanvas.getContext('2d'), W = 600, Hh = 780;
    const gr = g.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, '#fbf5e8'); gr.addColorStop(1, '#efe3cb');
    g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
    g.strokeStyle = '#b8893f'; g.lineWidth = 6; g.strokeRect(22, 22, W - 44, Hh - 44); g.lineWidth = 2; g.strokeRect(36, 36, W - 72, Hh - 72);
    g.textAlign = 'center'; g.fillStyle = '#2a2014';
    g.font = '600 20px Manrope, sans-serif'; if ('letterSpacing' in g) g.letterSpacing = '6px';
    g.fillText('LIVRE FONCIER', W / 2, 104); if ('letterSpacing' in g) g.letterSpacing = '0px';
    g.font = '500 66px Fraunces, Georgia, serif'; g.fillText('Titre foncier', W / 2, 180);
    g.strokeStyle = '#b8893f'; g.lineWidth = 2; g.beginPath(); g.moveTo(120, 214); g.lineTo(W - 120, 214); g.stroke();
    const rows = [['Propriétaire', familyName ? 'Famille ' + familyName : 'Votre famille'], ['Superficie', '300 m²'], ['Situation', 'Bamako, Mali'], ['Bornage', 'Contradictoire · 4 bornes']];
    g.textAlign = 'left';
    rows.forEach(([k, v], i) => {
      const y = 290 + i * 86;
      g.font = '700 17px Manrope, sans-serif'; g.fillStyle = '#8a7a63'; g.fillText(k.toUpperCase(), 80, y);
      fitFont(g, v, W - 160, 34, (s) => `italic 500 ${s}px Fraunces, Georgia, serif`); g.fillStyle = '#2a2014'; g.fillText(v, 80, y + 42);
      g.strokeStyle = 'rgba(42,32,20,.15)'; g.lineWidth = 1; g.beginPath(); g.moveTo(80, y + 58); g.lineTo(W - 80, y + 58); g.stroke();
    });
    const cx = 455, cy = 650, R = 72;
    const sg = g.createRadialGradient(cx - 20, cy - 20, 10, cx, cy, R); sg.addColorStop(0, '#f5d58f'); sg.addColorStop(1, '#b5852f');
    g.fillStyle = sg; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#7d5a1c'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, R - 10, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#5c3f10'; g.textAlign = 'center'; g.font = '600 46px Fraunces, Georgia, serif'; g.fillText('TF', cx, cy + 16);
    deedTex.needsUpdate = true;
  }
  const deed = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 5.2), new THREE.MeshBasicMaterial({ map: deedTex, transparent: true, side: THREE.DoubleSide, toneMapped: false }));
  const deedGlow = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 5.8), new THREE.MeshBasicMaterial({ color: '#ffcf6e', transparent: true, opacity: 0.3, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  deedGlow.position.z = -0.02;
  const deedG = new THREE.Group(); deedG.add(deedGlow, deed); deedG.visible = false; scene.add(deedG); noAO.push(deedG);

  // ---------------------------------------------------------------- LA MAISON
  const H = group();

  part(box(11.6, 0.35, 11.2, M.concrete, 0, 0, -3.3, H, true, 0.03), { sink: [0.07, 0.1], build: [0.485, 0.515] });

  // rez-de-chaussée
  const gf = group(0, 0.35, 0, H);
  box(10.6, 3.2, 8.4, M.wall, 0, 0, -4.6, gf, true, 0.05);
  windowZ(gf, -2.8, 0.12, -0.37, 4.0, 2.5, false);                    // baie vitrée
  box(1.3, 2.45, 0.1, M.wood, 0.75, 0.08, -0.36, gf, false, 0.01);     // porte bois
  box(1.48, 0.08, 0.14, M.alu, 0.75, 2.53, -0.36, gf, false, 0);
  windowZ(gf, 3.55, 1.0, -0.37, 2.5, 1.45);
  for (let i = 0; i < 7; i++) box(0.09, 1.85, 0.16, M.wood, 2.3 + i * 0.42, 0.7, -0.22, gf, false, 0.01); // brise-soleil
  windowX(gf, 5.32, 1.0, -3.0, 2.1, 1.4); windowX(gf, 5.32, 1.0, -6.8, 2.1, 1.4);
  acUnit(gf, 5.47, 2.2, -4.9, Math.PI / 2);
  box(0.5, 0.3, 0.2, M.white, -4.8, 2.6, -0.4, gf, false, 0.02);      // applique / caméra
  part(gf, { sink: [0.045, 0.085], build: [0.5, 0.57] });

  const cols = group(0, 0.35, 0, H);
  [-5.45, 5.45].forEach((x) => box(0.32, 3.2, 0.32, M.wall2, x, 0, 1.8, cols, true, 0.03));
  part(cols, { sink: [0.04, 0.07], build: [0.55, 0.585] });

  const gfRoof = group(0, 3.55, 0, H);
  box(11.6, 0.28, 11.0, M.wall2, 0, 0, -3.4, gfRoof, true, 0.04);
  box(10.6, 0.04, 0.1, M.lamp, 0, -0.04, 1.95, gfRoof, false, 0);
  spout(gfRoof, -5.0, 0.55, 2.35); spout(gfRoof, 5.0, 0.55, 2.35);
  part(gfRoof, { sink: [0.035, 0.065], build: [0.565, 0.6], mode: 'drop' });

  // étage
  const uf = group(0, 3.83, 0, H);
  box(6.8, 3.0, 7.4, M.wall, -1.9, 0, -4.8, uf, true, 0.05);
  windowZ(uf, -3.75, 0.8, -1.07, 2.4, 1.45);
  windowX(uf, 1.56, 0.8, -3.6, 2.3, 1.45);
  box(6.9, 0.32, 0.12, M.terracotta, -1.9, 2.68, -1.06, uf, false, 0.01);
  box(2.7, 2.4, 0.04, M.claustraGlow, -0.15, 0.2, -1.07, uf, false, 0);
  {
    const cell = 0.3, nx = 9, ny = 8;
    const geo = new RoundedBoxGeometry(0.18, 0.18, 0.16, 1, 0.02); geo.rotateZ(Math.PI / 4); projectUV(geo, 0.4);
    const im = new THREE.InstancedMesh(geo, M.terracotta, nx * ny), d = new THREE.Object3D(); let k = 0;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { d.position.set(-0.15 - (nx - 1) * cell / 2 + i * cell, 0.2 + cell / 2 + j * cell, -0.98); d.updateMatrix(); im.setMatrixAt(k++, d.matrix); }
    im.castShadow = true; im.receiveShadow = true; uf.add(im);
    box(2.9, 0.14, 0.22, M.terracotta, -0.15, 0.06, -0.98, uf, true, 0.02); box(2.9, 0.14, 0.22, M.terracotta, -0.15, 2.6, -0.98, uf, true, 0.02);
    box(0.14, 2.68, 0.22, M.terracotta, -1.6, 0.06, -0.98, uf, true, 0.02); box(0.14, 2.68, 0.22, M.terracotta, 1.3, 0.06, -0.98, uf, true, 0.02);
  }
  acUnit(uf, 1.67, 1.9, -6.6, Math.PI / 2);
  part(uf, { sink: [0.02, 0.055], build: [0.59, 0.655] });

  const ufRoof = group(0, 6.83, 0, H);
  box(7.2, 0.25, 7.8, M.wall2, -1.9, 0, -4.8, ufRoof, true, 0.04);
  box(7.2, 0.5, 0.15, M.wall2, -1.9, 0.25, -0.97, ufRoof, true, 0.03); box(7.2, 0.5, 0.15, M.wall2, -1.9, 0.25, -8.63, ufRoof, true, 0.03);
  box(0.15, 0.5, 7.8, M.wall2, -5.43, 0.25, -4.8, ufRoof, true, 0.03); box(0.15, 0.5, 7.8, M.wall2, 1.63, 0.25, -4.8, ufRoof, true, 0.03);
  spout(ufRoof, -5.6, 0.3, -3.0, Math.PI / 2);
  { const st = group(-4.3, 0.25, -7.4, ufRoof); box(1.4, 0.35, 1.4, M.alu, 0, 0, 0, st, true, 0); const t = cyl(0.6, 0.6, 1.3, M.tank, 0, 0.35, 0, st, 20);
    for (let i = 1; i < 4; i++) cyl(0.615, 0.615, 0.04, M.tank, 0, 0.35 + i * 0.32, 0, st, 20); t.castShadow = true; }
  for (let i = 0; i < 3; i++) { const p = box(1.05, 0.04, 1.7, M.solar, -3.2 + i * 1.22, 0.62, -4.2, ufRoof, true, 0); p.rotation.x = -0.28; box(1.1, 0.05, 0.05, M.alu, -3.2 + i * 1.22, 0.55, -3.4, ufRoof, false, 0); }
  { const dish = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 8, 0, Math.PI * 2, 0, 0.9), M.white); dish.rotation.x = -1.1; dish.position.set(0.9, 0.95, -6.2); dish.castShadow = true; ufRoof.add(dish); cyl(0.03, 0.03, 0.7, M.alu, 0.9, 0.25, -6.0, ufRoof, 6); }
  part(ufRoof, { sink: [0.0, 0.035], build: [0.655, 0.69], mode: 'drop' });

  const terr = group(0, 3.83, 0, H);
  box(4.3, 0.95, 0.15, M.wall2, 3.65, 0, 2.03, terr, true, 0.03); box(0.15, 0.95, 11.0, M.wall2, 5.73, 0, -3.4, terr, true, 0.03);
  box(7.3, 0.5, 0.15, M.wall2, -2.15, 0, 2.03, terr, true, 0.03); box(0.15, 0.5, 11.0, M.wall2, -5.73, 0, -3.4, terr, true, 0.03);
  box(0.7, 0.32, 1.7, M.wood, 2.6, 0.04, -1.4, terr, true, 0.04); box(0.7, 0.32, 1.7, M.wood, 3.7, 0.04, -1.4, terr, true, 0.04);
  [[5.2, 1.4], [2.0, 1.5]].forEach(([x, z]) => cyl(0.3, 0.22, 0.5, M.terracotta, x, 0, z, terr, 14));
  foliage(terr, leafNeem, [{ x: 5.2, y: 0.95, z: 1.4, rx: 0.45, ry: 0.45, rz: 0.45, n: 26 }, { x: 2.0, y: 0.95, z: 1.5, rx: 0.45, ry: 0.5, rz: 0.45, n: 26 }], { card: 0.7, seed: 71 });
  part(terr, { sink: [0.005, 0.04], build: [0.66, 0.7] });

  const perg = group(0, 3.83, 0, H);
  [[1.85, 1.6], [5.4, 1.6], [1.85, -3.0], [5.4, -3.0]].forEach(([x, z]) => box(0.16, 2.5, 0.16, M.wood, x, 0, z, perg, true, 0.01));
  box(3.9, 0.18, 0.16, M.wood, 3.62, 2.5, 1.6, perg, true, 0.01); box(3.9, 0.18, 0.16, M.wood, 3.62, 2.5, -3.0, perg, true, 0.01);
  for (let i = 0; i < 11; i++) box(0.1, 0.13, 5.1, M.wood, 1.9 + i * 0.35, 2.68, -0.7, perg, true, 0.01);
  part(perg, { sink: [0.0, 0.035], build: [0.675, 0.71], mode: 'drop' });

  // cour : pavés + bac de terre autour du manguier + ombres de contact
  const court = group(0, 0, 6.05, H);
  flat(14.6, 7.6, M.paving, 0, 0.03, 0, court);
  box(3.4, 0.18, 3.0, M.cap, -4.4, 0, 0.2, court, true, 0.03);
  flat(3.0, 2.6, M.soil, -4.4, 0.19, 0.2, court);
  part(court, { sink: [0.0, 0.04], build: [0.695, 0.73], mode: 'spread' });
  const courtAO = group(0, 0, 0, H);
  contact(courtAO, -5.3, -0.4, 5.3, -0.4, 0, 1, 1.1);
  contact(courtAO, -7.39, 2.2, -7.39, 9.9, 1, 0, 0.8); contact(courtAO, 7.39, 2.2, 7.39, 9.9, -1, 0, 0.8);
  part(courtAO, { sink: [0.0, 0.04], build: [0.72, 0.75], mode: 'show' });

  // mur d'enceinte
  const walls = group(0, 0, 0, H);
  const wseg = (w, d, x, z) => { box(w, 2.2, d, M.ochre, x, 0, z, walls, true, 0.03); box(w + 0.12, 0.12, d + 0.12, M.cap, x, 2.2, z, walls, true, 0.02); };
  wseg(4.85, 0.22, -5.075, D2); wseg(4.85, 0.22, 5.075, D2);
  wseg(15, 0.22, 0, -D2); wseg(0.22, 20, -W2, 0); wseg(0.22, 20, W2, 0);
  contact(walls, -W2, D2 + 0.11, -2.6, D2 + 0.11, 0, 1); contact(walls, 2.6, D2 + 0.11, W2, D2 + 0.11, 0, 1);
  contact(walls, -W2 - 0.11, -D2, -W2 - 0.11, D2, -1, 0); contact(walls, W2 + 0.11, -D2, W2 + 0.11, D2, 1, 0);
  box(0.4, 0.55, 0.18, M.white, -3.4, 1.0, D2 + 0.2, walls, true, 0.02); // coffret compteur EDM
  part(walls, { sink: [0.0, 0.05], build: [0.7, 0.75] });

  // piliers, lanternes, plaque
  const pillars = group(0, 0, 0, H);
  let plaque;
  [-2.35, 2.35].forEach((x, i) => {
    box(0.72, 2.75, 0.72, M.wall2, x, 0, D2, pillars, true, 0.04);
    box(0.86, 0.12, 0.86, M.cap, x, 2.75, D2, pillars, true, 0.03);
    box(0.28, 0.34, 0.28, M.alu, x, 2.87, D2, pillars, false, 0.01);
    box(0.22, 0.26, 0.29, M.lamp, x, 2.91, D2, pillars, false, 0);
    if (i === 1) {
      plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.34), new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.32, metalness: 0.6, emissive: col('#ffcf8a'), emissiveMap: plaqueTex, emissiveIntensity: 0.05 }));
      plaque.position.set(x, 1.72, D2 + 0.366); pillars.add(plaque);
    }
  });
  part(pillars, { sink: [0.0, 0.04], build: [0.735, 0.765] });

  // portail : deux vantaux métalliques
  const gate = group(0, 0, D2, H);
  function leaf(sign) {
    const hinge = group(sign * 2.0, 0, 0, gate), L = 1.98, cx = -sign * L / 2;
    box(L, 1.05, 0.06, M.gate, cx, 0.12, 0, hinge, true, 0.01);
    for (let i = 0; i < 4; i++) box(L - 0.1, 0.05, 0.08, M.gate, cx, 0.3 + i * 0.22, 0.01, hinge, false, 0);
    box(L, 0.1, 0.09, M.gate, cx, 2.05, 0, hinge, true, 0);
    box(L, 0.08, 0.09, M.gate, cx, 1.17, 0, hinge, true, 0);
    for (let i = 0; i < 9; i++) { box(0.045, 0.85, 0.045, M.gate, cx - L / 2 + 0.12 + i * 0.218, 1.2, 0, hinge, false, 0);
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 6), M.gate); sp.position.set(cx - L / 2 + 0.12 + i * 0.218, 2.22, 0); hinge.add(sp); }
    return hinge;
  }
  const leafL = leaf(-1), leafR = leaf(1);
  part(gate, { sink: [0.0, 0.03], build: [0.75, 0.78], mode: 'pop' });

  // manguier
  const tree = group(-4.4, 0.18, 6.25, H);
  { const t = cyl(0.2, 0.32, 2.2, M.trunk, 0, 0, 0, tree, 9);
    [[0.9, 0.5, 0.3], [-0.8, 0.45, -0.5], [0.2, 0.6, -0.9]].forEach(([dx, , dz]) => {
      const b = cyl(0.07, 0.14, 1.8, M.trunk, 0, 1.7, 0, tree, 7); b.rotation.set(dz * 0.7, 0, -dx * 0.7); });
    t.castShadow = true;
    foliage(tree, leafMango, [
      { x: 0, y: 3.6, z: 0, rx: 2.4, ry: 1.7, rz: 2.3, n: mobile ? 160 : 260 },
      { x: 1.2, y: 3.2, z: 0.8, rx: 1.4, ry: 1.1, rz: 1.3, n: mobile ? 50 : 80 },
      { x: -1.1, y: 3.1, z: -0.6, rx: 1.3, ry: 1.0, rz: 1.3, n: mobile ? 50 : 80 },
    ], { card: 1.35, seed: 81, shade: [0.42, 1.0], rough: 0.55 }); }
  part(tree, { sink: [0.0, 0.04], build: [0.74, 0.8], mode: 'pop' });

  // bougainvilliers sur le mur gauche et l'avant
  const bou = group(0, 0, 0, H);
  { const cps = []; for (let i = 0; i < 9; i++) cps.push({ x: -W2 + 0.05, y: 2.35, z: -6 + i * 1.6, rx: 0.55, ry: 0.5, rz: 0.9, n: 16 });
    for (let i = 0; i < 4; i++) cps.push({ x: -6.9 + i * 1.2, y: 2.35, z: D2 - 0.05, rx: 0.8, ry: 0.5, rz: 0.5, n: 16 });
    foliage(bou, leafBougain, cps, { card: 0.9, seed: 91, shade: [0.6, 1.08] }); }
  part(bou, { sink: [0.0, 0.03], build: [0.765, 0.8] });

  // coin du thé
  const grin = group(-3.6, 0.03, 8.4, H);
  box(1.8, 0.42, 0.5, M.wood, 0, 0, 0, grin, true, 0.03); box(1.8, 0.5, 0.08, M.wood, 0, 0.42, -0.22, grin, true, 0.02);
  cyl(0.35, 0.35, 0.4, M.wood, 1.4, 0, -0.9, grin, 18);
  part(grin, { sink: [0.0, 0.03], build: [0.78, 0.81], mode: 'pop' });

  // guirlande lumineuse
  const lights = group(0, 0, 0, H);
  { const strands = [[[-3.3, 3.0, 6.7], [3.4, 3.42, 2.15]], [[7.3, 2.3, 6.0], [5.45, 3.45, 1.95]], [[-3.6, 3.1, 6.6], [-7.3, 2.3, 3.0]]], pts = [];
    const wire = new THREE.LineBasicMaterial({ color: '#2b2522' });
    strands.forEach(([a, b]) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), n = Math.round(A.distanceTo(B) / 0.42), w = [];
      for (let i = 0; i <= n; i++) { const t = i / n, p = A.clone().lerp(B, t); p.y -= Math.sin(t * Math.PI) * 0.7; w.push(p); if (i > 0 && i < n) pts.push(p); }
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(w), wire); lights.add(l); noAO.push(l); });
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), M.bulb, pts.length), d = new THREE.Object3D();
    pts.forEach((p, i) => { d.position.copy(p); d.position.y -= 0.08; d.updateMatrix(); im.setMatrixAt(i, d.matrix); }); lights.add(im); noAO.push(im); }
  part(lights, { sink: [0.0, 0.02], build: [0.8, 0.83], mode: 'show' });

  // ---------------------------------------------------------------- poussière dorée → lucioles
  const pCount = mobile ? 100 : 220;
  const pGeo = new THREE.BufferGeometry();
  { const r = rng(77), pos = new Float32Array(pCount * 3), seed = new Float32Array(pCount);
    for (let i = 0; i < pCount; i++) { pos[i * 3] = (r() - 0.5) * 40; pos[i * 3 + 1] = 0.3 + r() * 7; pos[i * 3 + 2] = (r() - 0.5) * 36 + 3; seed[i] = r(); }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pGeo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1)); }
  const pU = { uTime: { value: 0 }, uNight: { value: 0 }, uPixel: { value: 400 }, uColor: { value: col('#ffd9a0') }, uOpacity: { value: 0.2 }, uMove: { value: reduced ? 0 : 1 } };
  const particles = new THREE.Points(pGeo, new THREE.ShaderMaterial({
    uniforms: pU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime, uNight, uPixel, uMove; attribute float aSeed; varying float vA;
      void main(){ vec3 p = position; float t = uTime * 0.15 * uMove + aSeed * 6.2831;
        p.x += sin(t * 1.3 + aSeed * 10.0) * 0.9; p.y += sin(t * 0.9 + aSeed * 4.0) * 0.6; p.z += cos(t * 1.1 + aSeed * 7.0) * 0.9;
        p.y = mix(p.y, p.y * 0.45 + 0.3, uNight);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        vA = mix(0.55 + 0.45 * sin(uTime * 0.7 + aSeed * 20.0), pow(max(0.0, 0.5 + 0.5 * sin(uTime * 2.2 + aSeed * 40.0)), 3.0), uNight);
        gl_PointSize = uPixel * mix(0.07, 0.14, uNight) / -mv.z; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(uColor, a * a * uOpacity * vA);
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(particles); noAO.push(particles);

  // ---------------------------------------------------------------- post-traitement (ordinateur)
  let composer = null, bloom = null, gtao = null;
  if (!mobile) {
    try {
      const [{ EffectComposer }, { RenderPass }, { GTAOPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
        import('three/addons/postprocessing/EffectComposer.js'),
        import('three/addons/postprocessing/RenderPass.js'),
        import('three/addons/postprocessing/GTAOPass.js'),
        import('three/addons/postprocessing/UnrealBloomPass.js'),
        import('three/addons/postprocessing/OutputPass.js'),
      ]);
      const rt = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, samples: 4 });
      composer = new EffectComposer(renderer, rt);
      composer.addPass(new RenderPass(scene, camera));
      gtao = new GTAOPass(scene, camera, 256, 256);
      gtao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 16, distanceFallOff: 1 });
      gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
      gtao.blendIntensity = 0.9;
      const gtaoRender = gtao.render.bind(gtao);
      gtao.render = (...a) => { const vis = noAO.map((o) => o.visible); noAO.forEach((o) => { o.visible = false; }); gtaoRender(...a); noAO.forEach((o, i) => { o.visible = vis[i]; }); };
      composer.addPass(gtao);
      bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.05, 0.45, 0.95);
      // garde-fou : un seul pixel NaN/Inf, étalé par le flou du halo, noircit un grand rectangle de l'écran
      const hp = bloom.materialHighPassFilter;
      hp.fragmentShader = hp.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );',
        'vec4 texel = texture2D( tDiffuse, vUv );\n\t\t\tif ( any( isnan( texel ) ) || any( isinf( texel ) ) ) texel = vec4( 0.0 );\n\t\t\ttexel = min( texel, vec4( 512.0 ) );');
      hp.needsUpdate = true;
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
    } catch (e) { composer = null; bloom = null; gtao = null; }
  }

  // ---------------------------------------------------------------- caméra
  const KEYS = [
    { s: -0.2, p: [13, 5.0, 27], t: [0.6, 3.0, -1.5] },
    { s: 0.03, p: [22, 20, 31], t: [0, 0.5, 0] },
    { s: 0.2, p: [3, 31, 23], t: [0, 0, 0.5] },
    { s: 0.37, p: [18, 14, 26], t: [0, 3.4, 0] },
    { s: 0.56, p: [21, 9.5, 21], t: [0, 2.6, -2] },
    { s: 0.73, p: [-5, 9.5, 30], t: [0.5, 2.6, -0.5] },
    { s: 0.93, p: [9.5, 2.3, 26.5], t: [0, 4.4, -2] },
  ].map((k) => ({ s: k.s, p: new THREE.Vector3(...k.p), t: new THREE.Vector3(...k.t) }));
  const camP = new THREE.Vector3(), camT = new THREE.Vector3(), tmpP = new THREE.Vector3(), tmpT = new THREE.Vector3();
  function storyCam(s, outP, outT) {
    if (s <= KEYS[0].s) { outP.copy(KEYS[0].p); outT.copy(KEYS[0].t); return; }
    for (let i = 0; i < KEYS.length - 1; i++) {
      const a = KEYS[i], b = KEYS[i + 1];
      if (s <= b.s) { const f = smooth(range(s, a.s, b.s)); outP.lerpVectors(a.p, b.p, f); outT.lerpVectors(a.t, b.t, f); return; }
    }
    const last = KEYS[KEYS.length - 1]; outP.copy(last.p); outT.copy(last.t);
  }
  const plaqueP = new THREE.Vector3(5.4, 1.95, 15.6), plaqueT = new THREE.Vector3(2.35, 1.72, D2);

  // ---------------------------------------------------------------- état
  const state = { targetS: -0.2, S: -0.2, finale: false, fin: 0, focus: false, foc: 0, gate: 0, active: true, mx: 0, my: 0, sx: 0, sy: 0 };
  let W = 1, Hh = 1, isNarrow = false, lastEnv = null;
  const tmpV = new THREE.Vector3(), cTmp = new THREE.Color();
  const CL = { litD: col('#ffd6ae'), shadeD: col('#a98d9e'), litN: col('#33405a'), shadeN: col('#141b29'), dust: col('#ffd9a0'), fly: col('#d8ff8a') };

  function resize() {
    W = canvas.clientWidth || window.innerWidth; Hh = canvas.clientHeight || window.innerHeight;
    isNarrow = W < 760;
    renderer.setSize(W, Hh, false);
    if (composer) { composer.setPixelRatio(DPR); composer.setSize(W, Hh); }
    camera.fov = isNarrow ? 50 : 34;
    pU.uPixel.value = Hh * DPR * 0.5;
  }
  function frameShift() {
    const f = state.fin;
    const dx = isNarrow ? 0 : W * 0.17 * (1 - f) * (1 - state.foc * 0.35);
    const dy = isNarrow ? lerp(Hh * 0.16, -Hh * 0.12, f) : lerp(0, -Hh * 0.17, f);
    const fw = W + 2 * Math.abs(dx), fh = Hh + 2 * Math.abs(dy);
    camera.aspect = fw / fh;
    camera.setViewOffset(fw, fh, dx > 0 ? 0 : 2 * Math.abs(dx), dy > 0 ? 2 * dy : 0, W, Hh);
  }

  // ---------------------------------------------------------------- boucle
  const clock = new THREE.Clock();
  let raf = 0, firstFrame = null;
  const firstRender = new Promise((res) => { firstFrame = res; });
  const ready = Promise.all([firstRender, Promise.race([texReady, new Promise((r) => setTimeout(r, 6000))])]).then(() => {});

  function update(dt, time) {
    state.S = damp(state.S, state.targetS, reduced ? 30 : 5.5, dt);
    state.fin = damp(state.fin, state.finale ? 1 : 0, 1.8, dt);
    state.foc = damp(state.foc, state.focus ? 1 : 0, 3.2, dt);
    state.gate = damp(state.gate, state.finale ? 1 : 0, 0.9, dt);
    state.sx = damp(state.sx, state.mx, 2.5, dt); state.sy = damp(state.sy, state.my, 2.5, dt);

    const s = lerp(state.S, 1, state.fin);
    for (const p of parts) applyPart(p, s);

    const dIn = range(s, 0.33, 0.39), dDim = range(s, 0.47, 0.53), dOut = range(s, 0.8, 0.86);
    const dop = smooth(dIn) * (1 - 0.7 * dDim) * (1 - dOut);
    domeU.uOpacity.value = dop; domeU.uTime.value = time; dome.visible = dop > 0.003;
    const dk = lerp(0.55, 1, easeOutCubic(dIn)); dome.scale.set(9.6 * dk, 9.2 * dk, 12.4 * dk);
    const docIn = range(s, 0.335, 0.375), docOut = range(s, 0.45, 0.49);
    deedG.visible = docIn > 0 && docOut < 1;
    if (deedG.visible) {
      deedG.scale.setScalar(Math.max(0.001, easeOutBack(docIn) * (1 - easeOutCubic(docOut))));
      deedG.position.set(0, 7.2 + Math.sin(time * 1.3) * 0.18 - docOut * 5, 0.5);
      deedG.quaternion.copy(camera.quaternion); deedG.rotateY(Math.sin(time * 0.6) * 0.12);
    }
    const rr2 = range(s, 0.465, 0.54);
    ring.visible = rr2 > 0 && rr2 < 1; ring.scale.setScalar(1 + rr2 * 17); ring.material.opacity = (1 - rr2) * 0.95;

    const ga = easeOutCubic(state.gate) * 1.15;
    leafL.rotation.y = ga; leafR.rotation.y = -ga;

    // jour → nuit : le soleil descend sous l'horizon
    const n = smooth(range(s, 0.84, 0.96));
    sky.material.uniforms.sunPosition.value.copy(sunDir(lerp(SUN_DAY, SUN_NIGHT, n)));
    sky.material.uniforms.rayleigh.value = lerp(3.0, 0.8, n);
    const env = n < 0.5 ? envDay : envNight;
    if (env !== lastEnv) { scene.environment = env; lastEnv = env; }
    scene.environmentIntensity = n < 0.5 ? lerp(0.5, 0.3, n * 2) : lerp(0.7, 0.3, (n - 0.5) * 2);
    scene.fog.color.lerpColors(FOG_DAY, FOG_NIGHT, n);
    sun.position.lerpVectors(sunPosDay, moonPos, smooth(range(n, 0.2, 0.8)));
    sun.color.lerpColors(SUN_COL_DAY, MOON_COL, n); sun.intensity = lerp(5.2, 0.45, n);
    hemi.intensity = lerp(0.18, 0.12, n);
    cloudU.uLit.value.lerpColors(CL.litD, CL.litN, n); cloudU.uShade.value.lerpColors(CL.shadeD, CL.shadeN, n); cloudU.uOpacity.value = lerp(0.85, 0.55, n); cloudU.uTime.value = reduced ? 0 : time;
    M.glass.emissiveIntensity = lerp(0.0, 1.15, n);
    M.lamp.emissiveIntensity = lerp(0.1, 2.6, n);
    M.bulb.emissiveIntensity = lerp(0.2, 3.4, n);
    M.claustraGlow.emissiveIntensity = lerp(0.0, 2.0, n);
    plaque.material.emissiveIntensity = lerp(0.04, 0.5, n);
    warm1.intensity = n * 11; warm2.intensity = n * 8; warm3.intensity = n * 5;
    stars.material.opacity = smooth(range(n, 0.35, 1));
    moon.material.opacity = smooth(range(n, 0.3, 1));
    leafUniforms.uTime.value = time;
    pU.uNight.value = n; pU.uTime.value = time; pU.uColor.value.lerpColors(CL.dust, CL.fly, n); pU.uOpacity.value = lerp(0.18, 0.9, n);
    renderer.toneMappingExposure = lerp(1.05, 1.15, n);
    if (bloom) { bloom.strength = lerp(0.04, 0.38, n); bloom.threshold = lerp(0.97, 0.88, n); }
    if (gtao) gtao.blendIntensity = lerp(0.9, 0.55, n);

    // caméra
    storyCam(state.S, camP, camT);
    if (isNarrow) camP.sub(camT).multiplyScalar(1.55).add(camT);
    if (state.fin > 0.001) {
      const a = 0.3 + (reduced ? 0 : Math.sin(time * 0.06) * 0.55);
      tmpP.set(Math.sin(a) * 35, 3.0 + Math.sin(time * 0.2) * 0.3, 2 + Math.cos(a) * 35); tmpT.set(0, 6.6, -1.5);
      if (isNarrow) tmpP.sub(tmpT).multiplyScalar(1.3).add(tmpT);
      camP.lerp(tmpP, smooth(state.fin)); camT.lerp(tmpT, smooth(state.fin));
    }
    if (state.foc > 0.001) { camP.lerp(plaqueP, smooth(state.foc)); camT.lerp(plaqueT, smooth(state.foc)); }
    if (!reduced) {
      camP.x += Math.sin(time * 0.13) * 0.45 + state.sx * 1.0 * (1 - state.foc * 0.7);
      camP.y += Math.sin(time * 0.17) * 0.2 - state.sy * 0.45 * (1 - state.foc * 0.7);
    }
    camera.position.copy(camP); camera.lookAt(camT);
    stars.position.copy(camera.position);
    tmpV.copy(moonDirV).multiplyScalar(520).add(camera.position); moon.position.copy(tmpV);
    frameShift();
  }

  // qualité adaptative : si l'appareil peine, on retire l'occlusion ambiante puis on baisse la résolution
  const adaptive = !/[?&]debug/.test(location.search);
  let perfFrames = 0, perfSum = 0, perfLevel = 0, warm = 60;
  function adapt(ms) {
    if (!adaptive || perfLevel >= 2) return;
    if (warm > 0) { warm--; return; }
    perfFrames++; perfSum += Math.min(ms, 80);
    if (perfFrames < 45) return;
    const avg = perfSum / perfFrames; perfFrames = 0; perfSum = 0;
    if (avg < 26) return;
    perfLevel++;
    if (perfLevel === 1 && gtao) gtao.enabled = false;
    else { renderer.setPixelRatio(1); if (composer) composer.setPixelRatio(1); sun.shadow.mapSize.set(2048, 2048); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } resize(); }
  }

  function render() {
    raf = requestAnimationFrame(render);
    if (!state.active || document.hidden) return;
    const dt = Math.min(clock.getDelta(), 0.1), time = clock.elapsedTime;
    update(dt, time);
    if (composer) composer.render(); else renderer.render(scene, camera);
    if (firstFrame) { firstFrame(); firstFrame = null; }
    else adapt(dt * 1000);
  }

  // ---------------------------------------------------------------- démarrage
  drawPlaque(); drawDeed();
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load('italic 500 80px Fraunces'), document.fonts.load('500 60px Fraunces'), document.fonts.load('700 30px Manrope')])
      .then(() => { drawPlaque(); drawDeed(); }).catch(() => {});
  }
  resize();
  let lastW = window.innerWidth, lastH = window.innerHeight;
  window.addEventListener('resize', () => {
    const w = window.innerWidth, h = window.innerHeight;
    if (w !== lastW || Math.abs(h - lastH) > 120) { lastW = w; lastH = h; resize(); }
  });
  if (!mobile) window.addEventListener('pointermove', (e) => { state.mx = (e.clientX / window.innerWidth) * 2 - 1; state.my = (e.clientY / window.innerHeight) * 2 - 1; }, { passive: true });
  render();

  const api = {
    ready,
    debug: () => ({ S: +state.S.toFixed(3), target: +state.targetS.toFixed(3), fin: +state.fin.toFixed(2), active: state.active, cam: camera.position.toArray().map((v) => +v.toFixed(1)), calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
    setScroll(S) { state.targetS = S; },
    snap() { state.S = state.targetS; state.fin = state.finale ? 1 : 0; state.gate = state.fin; state.foc = state.focus ? 1 : 0; },
    setFinale(on) { state.finale = !!on; },
    setActive(on) { if (on && !state.active) clock.getDelta(); state.active = !!on; },
    setName(name) { familyName = name || ''; drawPlaque(); drawDeed(); },
    focusPlaque(on) { state.focus = !!on; },
    forceAt(S, fin) { state.targetS = S; state.finale = !!fin; api.snap(); },
    // diagnostic (?debug) : coupe une passe ou masque un groupe d'objets par matériau
    pass(name, on) { const p = { bloom, gtao }[name]; if (p) p.enabled = !!on; return !!p; },
    hideMat(name, hide) { let n = 0; scene.traverse((o) => { if (o.material && (o.material === M[name] || o.material.name === name)) { o.visible = !hide; n++; } }); return n; },
    dispose() { cancelAnimationFrame(raf); renderer.dispose(); },
  };
  return api;
}
