// O mundo: um só cenário conectado. Vale com 3 acampamentos -> estrada -> cânion
// vermelho -> desfiladeiro com a árvore. Pátio (x=+600) e pizzaria (x=-600) ficam
// longe e só são alcançados por corte.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, hash, clamp, lerp, smoothstep } from './util.js';
import { toon, boxI, inked, instancedInked, outlineMat, TEX, col, INK, signTex, canvasTex } from './mat.js';

// ------------------------------------------------------------ terreno
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const h = (a, b) => hash(a * 57.31 + b * 113.7);
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(h(xi, zi), h(xi + 1, zi), u), lerp(h(xi, zi + 1), h(xi + 1, zi + 1), u), v);
}
export function wallDist(z) {
  // meia-largura do cânion
  if (z > -120) return 60;
  if (z > -200) return lerp(26, 15, (-120 - z) / 80);
  if (z > -330) return lerp(15, 10, (-200 - z) / 130);
  if (z > -345) return lerp(10, 5.6, (-330 - z) / 15);
  return 5.6 + Math.max(0, (-395 - z)) * 0.4;
}
export function groundY(x, z) {
  const ax = Math.abs(x);
  const n = vnoise(x * 0.018, z * 0.018);
  let h = smoothstep(52, 150, ax) * (5 + n * 22) + smoothstep(70, 30, z) * smoothstep(20, 70, ax) * 3;
  const c = smoothstep(-100, -132, z);
  const wd = wallDist(z);
  const plateau = smoothstep(wd + 1.5, wd + 9, ax) * (26 + n * 10);
  h = lerp(h, plateau, c);
  return h;
}

// ------------------------------------------------------------ fogo (shader)
const FLAME_VS = /* glsl */`
  attribute vec4 aFire;          // x,z da base, escala, semente
  attribute float aY;
  uniform float uTime;
  varying vec2 vUv; varying float vSeed; varying float vScale;
  void main(){
    vUv = uv; vSeed = aFire.w; vScale = aFire.z;
    vec3 base = vec3(aFire.x, aY, aFire.y);
    // billboard cilíndrico
    vec3 toCam = cameraPosition - base; toCam.y = 0.0; toCam = normalize(toCam);
    vec3 right = normalize(cross(vec3(0.0,1.0,0.0), toCam));
    float s = aFire.z;
    vec3 p = base + right * position.x * s * 1.15 + vec3(0.0, (position.y + 0.5) * s * 2.0, 0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;
const FLAME_FS = /* glsl */`
  uniform float uTime; uniform float uBoost;
  varying vec2 vUv; varying float vSeed; varying float vScale;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
  void main(){
    if (vScale < 0.01) discard;
    vec2 uv = vUv; float t = uTime * 2.2 + vSeed * 17.0;
    float flick = n(vec2(uv.x*3.0, uv.y*4.0 - t*1.7)) * 0.55 + n(vec2(uv.x*7.0, uv.y*9.0 - t*3.1)) * 0.3;
    float w = (1.0 - uv.y) * 0.55 + 0.05;
    float d = abs(uv.x - 0.5) / w;
    float shape = 1.0 - smoothstep(0.55, 1.0, d + (1.0 - flick) * 0.55 * uv.y + uv.y * 0.25);
    shape *= smoothstep(0.0, 0.08, uv.y);
    if (shape < 0.08) discard;
    float core = smoothstep(0.35, 0.95, shape) * (1.0 - uv.y);
    vec3 c = mix(vec3(1.0, 0.32, 0.06), vec3(1.0, 0.72, 0.25), core);
    c = mix(c, vec3(1.0, 0.95, 0.75), smoothstep(0.75, 1.0, core));
    gl_FragColor = vec4(c * (1.15 + core * 1.6) * uBoost, 1.0);
  }`;

export function flameMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: FLAME_VS, fragmentShader: FLAME_FS,
    uniforms: { uTime: { value: 0 }, uBoost: { value: 1 } },
    side: THREE.DoubleSide, toneMapped: false,
  });
}

// brilho no chão (decal aditivo)
function glowTex() {
  return canvasTex(128, 128, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,170,90,1)'); g.addColorStop(0.35, 'rgba(255,120,60,0.45)'); g.addColorStop(1, 'rgba(255,90,40,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
}

// ------------------------------------------------------------ construção
export function buildWorld(scene) {
  const W = { scene, groundY, wallDist, sites: [], updaters: [] };
  const R = rng(2024);

  // ---------- chão principal (vale + planalto do cânion)
  {
    const geo = new THREE.PlaneGeometry(900, 900, 260, 260);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, -150);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, groundY(p.getX(i), p.getZ(i)));
    geo.computeVertexNormals();
    const m = toon('#ffffff', { map: TEX.dirt });
    W.groundMat = m;
    const g = new THREE.Mesh(geo, m); g.receiveShadow = true;
    scene.add(g);
    // estrada
    const road = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 520, 1, 1).rotateX(-Math.PI / 2).translate(0, 0.02, -170), toon('#ffffff', { map: TEX.road, transparent: false }));
    TEX.road.repeat.set(1, 60);
    road.receiveShadow = true; scene.add(road);
    W.roadMat = road.material;
  }

  // ---------- paredes do cânion (colunas de rocha fundidas, estratos em y do mundo)
  {
    const geos = [];
    const addColumn = (x, z, r, h, seed) => {
      const g = new THREE.CylinderGeometry(r * 0.82, r, h, 9, 8);
      const p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
        const a = Math.atan2(pz, px);
        const k = 1 + (vnoise(a * 1.7 + seed, py * 0.25 + seed) - 0.5) * 0.45;
        p.setXYZ(i, px * k + x, py + h / 2 - 1.5, pz * k + z);
      }
      for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.atan2(p.getZ(i) - z, p.getX(i) - x) / Math.PI + 1) * r / 3, p.getY(i) / 14);
      g.computeVertexNormals();
      geos.push(g);
    };
    let id = 0;
    for (let z = -112; z > -440; z -= 5.2) {
      const wd = wallDist(z);
      for (const side of [-1, 1]) {
        const r = 4.2 + hash(id * 3.1) * 3.2;
        const h = 26 + hash(id * 7.7) * 18 + (z < -330 ? 10 : 0);
        addColumn(side * (wd + r * 0.8 + hash(id) * 1.2), z + (hash(id * 5.3) - 0.5) * 2, r, h, id * 1.37);
        // segunda fileira para dar volume
        addColumn(side * (wd + r * 2.2 + 3), z - 2.6, r * 1.2, h * 0.9, id * 2.11 + 9);
        id++;
      }
    }
    // mesas/buttes no horizonte do vale
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const d = 210 + hash(i * 9.1) * 120;
      const x = Math.cos(a) * d, z = Math.sin(a) * d - 40;
      if (z < -100 && Math.abs(x) < 80) continue;
      addColumn(x, z, 14 + hash(i) * 20, 30 + hash(i * 4.4) * 50, i * 4.1);
    }
    const geo = mergeGeometries(geos);
    const mat = toon('#ffffff', { map: TEX.rock });
    TEX.rock.repeat.set(1, 1);
    const walls = inked(geo, mat, { width: 0.06 });
    scene.add(walls);
    // saliências para os arqueiros no desfiladeiro
    W.ledges = [];
    for (const side of [-1, 1]) for (const [y, z0] of [[6.5, -352], [11.5, -360], [16.5, -372], [9, -384], [14, -392]]) {
      const wd = wallDist(z0);
      // saliência para fora da parede (as colunas avançam ~1 m para dentro do desfiladeiro)
      const l = boxI(2.6, 0.9, 9, toon('#ffffff', { map: TEX.rock }));
      l.position.set(side * (wd - 1.1), y - 0.45, z0);
      scene.add(l);
      W.ledges.push({ x: side * (wd - 1.2), y, z: z0, side });
    }
  }

  // ---------- acampamentos
  const tentGeo = (() => {
    const s = new THREE.Shape(); s.moveTo(-1.6, 0); s.lineTo(0, 2.1); s.lineTo(1.6, 0); s.lineTo(-1.6, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: 3.2, bevelEnabled: false });
    g.translate(0, 0, -1.6); return g;
  })();
  const tentMat = toon('#ffffff', { map: TEX.cloth });
  const stoneGeo = new THREE.DodecahedronGeometry(0.16, 0);
  const stoneMat = toon('#9a8aa6');
  const ashGeo = new THREE.CircleGeometry(0.62, 14).rotateX(-Math.PI / 2);
  const ashMat = toon('#4a3a52');
  const logGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.8, 6).rotateZ(Math.PI / 2);
  const logMat = toon('#6a4030');
  const fMat = flameMaterial();
  const gTex = glowTex();
  W.flameMats = [fMat];

  function buildSite(z0, density, seed) {
    const r = rng(seed);
    const site = { z0, pits: [], occupied: true, fires: 0, count: 0 };
    const grp = new THREE.Group(); scene.add(grp);
    // grade de covas
    for (let row = 0; row < 7; row++) for (let c = 0; c < 12; c++) {
      const side = c < 6 ? -1 : 1; const ci = c % 6;
      const x = side * (7.5 + ci * 5) + (r() - 0.5) * 1.6;
      const z = z0 - 15 + row * 5 + (r() - 0.5) * 1.6;
      if (r() > density) continue;
      site.pits.push({ x, z, y: groundY(x, z), thr: 0, seed: r() });
    }
    // limiar de apagar: do fundo para a frente (fileiras longe primeiro)
    site.pits.forEach((p) => { p.thr = clamp(((p.z - (z0 - 15)) / 30) * 0.82 + p.seed * 0.16, 0, 0.99); });
    const n = site.pits.length;
    // pedras (7 por cova), cinza, lenha
    const stones = instancedInked(stoneGeo, stoneMat, n * 7, 0.02);
    const ash = new THREE.InstancedMesh(ashGeo, ashMat, n); ash.receiveShadow = true; ash.frustumCulled = false;
    const logs = instancedInked(logGeo, logMat, n * 3, 0.015);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
    site.pits.forEach((p, i) => {
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + p.seed;
        P.set(p.x + Math.cos(a) * 0.62, p.y + 0.06, p.z + Math.sin(a) * 0.62);
        Q.setFromEuler(new THREE.Euler(p.seed * 9 + k, k * 1.3, 0));
        const s = 0.8 + hash(i * 7 + k) * 0.6; S.set(s, s * 0.8, s);
        M.compose(P, Q, S); stones.userData.body.setMatrixAt(i * 7 + k, M);
      }
      M.makeTranslation(p.x, p.y + 0.025, p.z); ash.setMatrixAt(i, M);
      for (let k = 0; k < 3; k++) {
        Q.setFromEuler(new THREE.Euler(0, (k / 3) * Math.PI + p.seed * 3, 0.25));
        P.set(p.x, p.y + 0.12, p.z); S.set(1, 1, 1); M.compose(P, Q, S); logs.userData.body.setMatrixAt(i * 3 + k, M);
      }
    });
    grp.add(stones, ash, logs);
    // chamas instanciadas
    const fg = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
    const aFire = new Float32Array(n * 4), aY = new Float32Array(n);
    site.pits.forEach((p, i) => { aFire.set([p.x, p.z, 1, p.seed], i * 4); aY[i] = p.y + 0.05; });
    fg.setAttribute('aFire', new THREE.InstancedBufferAttribute(aFire, 4));
    fg.setAttribute('aY', new THREE.InstancedBufferAttribute(aY, 1));
    fg.instanceCount = n;
    const flames = new THREE.Mesh(fg, fMat); flames.frustumCulled = false; flames.renderOrder = 5;
    grp.add(flames);
    // brilho no chão
    const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: gTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, color: new THREE.Color(0.9, 0.9, 0.9) }), n);
    glow.frustumCulled = false; glow.renderOrder = 4; grp.add(glow);
    // fumaça (puff quando apaga)
    const puffTex = canvasTex(128, 128, (x, w, h) => {
      const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(200,190,230,0.9)'); g.addColorStop(1, 'rgba(200,190,230,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    });
    const puffs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: puffTex, transparent: true, depthWrite: false }), n);
    puffs.frustumCulled = false; puffs.renderOrder = 6; grp.add(puffs);
    // marcadores de contagem (pedrinha branca ao lado de cada cova contada)
    const marks = instancedInked(new THREE.OctahedronGeometry(0.2, 0), toon('#fff4e0', { emissive: col('#fff0d0'), emissiveIntensity: 0.35 }), n, 0.025);
    grp.add(marks);

    // tendas + adereços (só quando ocupado)
    const occ = new THREE.Group(); grp.add(occ);
    for (let i = 0; i < 26; i++) {
      const side = r() < 0.5 ? -1 : 1;
      const x = side * (10 + r() * 24), z = z0 - 17 + r() * 34;
      if (site.pits.some((p) => Math.hypot(p.x - x, p.z - z) < 2.6)) continue;
      const t = inked(tentGeo, tentMat, { width: 0.04 });
      t.position.set(x, groundY(x, z), z); t.rotation.y = (r() - 0.5) * 0.5 + (side < 0 ? 0 : Math.PI);
      occ.add(t);
    }
    // estandartes, lanças, barris, sacos
    for (let i = 0; i < 18; i++) {
      const side = r() < 0.5 ? -1 : 1; const x = side * (3.6 + r() * 1.2), z = z0 - 16 + i * 1.9;
      const kind = i % 3;
      let o;
      if (kind === 0) { o = makeBanner(r() < 0.5 ? '#2a8aa0' : '#e8b040'); }
      else if (kind === 1) { o = makeBarrel(); }
      else { o = makeSacks(); }
      o.position.set(x, groundY(x, z), z); o.rotation.y = r() * 6; occ.add(o);
    }
    site.group = grp; site.occGroup = occ;
    const deb = new THREE.Group(); grp.add(deb); site.debris = deb; // restos de acampamento abandonado
    for (let i = 0; i < 10; i++) {
      const x = (r() < 0.5 ? -1 : 1) * (6 + r() * 26), z = z0 - 16 + r() * 32;
      const o = i % 2 ? makeSpearBroken() : makeSacks(0.6);
      o.position.set(x, groundY(x, z), z); o.rotation.y = r() * 6; deb.add(o);
    }

    site.update = (t, fireK, countK, occupied, camQ) => {
      occ.visible = occupied; deb.visible = !occupied;
      const lit = occupied;
      for (let i = 0; i < n; i++) {
        const p = site.pits[i];
        // apagar: 0 = acesa, 1 = apagada (rampa visível de 0.04 em k)
        const out = lit ? smoothstep(p.thr, p.thr + 0.04, fireK) : 1;
        const s = lit ? (1 - out) * (0.9 + 0.15 * Math.sin(t * 7 + p.seed * 40)) : 0;
        aFire[i * 4 + 2] = s;
        M.compose(P.set(p.x, p.y + 0.04, p.z), Q.identity(), S.set(4.2 * s + 0.0001, 1, 4.2 * s + 0.0001)); glow.setMatrixAt(i, M);
        // fumaça logo depois de apagar
        const ph = lit ? clamp((fireK - p.thr - 0.02) / 0.16) : 1;
        const pa = ph > 0 && ph < 1 ? Math.sin(ph * Math.PI) : 0;
        const ps = 0.5 + ph * 1.6;
        M.compose(P.set(p.x, p.y + 0.4 + ph * 2.2, p.z), camQ || Q.identity(), S.set(ps * pa + 1e-4, ps * pa + 1e-4, 1)); puffs.setMatrixAt(i, M);
        // contagem
        const rk = site.rank ? site.rank[i] : i;
        const cnt = smoothstep(rk / n, rk / n + 0.02, countK);
        M.compose(P.set(p.x + 0.95, p.y + 0.08, p.z + 0.2), Q.identity(), S.set(cnt + 1e-4, cnt + 1e-4, cnt + 1e-4)); marks.userData.body.setMatrixAt(i, M);
      }
      fg.attributes.aFire.needsUpdate = true;
      glow.instanceMatrix.needsUpdate = true; puffs.instanceMatrix.needsUpdate = true; marks.userData.body.instanceMatrix.needsUpdate = true;
      site.occupied = occupied; site.fireK = fireK;
    };
    // a contagem anda das covas mais próximas de (x,z) para as mais longe
    site.orderFrom = (x, z) => {
      const idx = site.pits.map((p, i) => [Math.hypot(p.x - x, p.z - z), i]).sort((a, b) => a[0] - b[0]);
      site.rank = new Array(n); idx.forEach(([, i], r) => { site.rank[i] = r; });
    };
    // posição das chamas acesas mais próximas (para as PointLights)
    site.litFires = () => site.occupied ? site.pits.filter((p) => smoothstep(p.thr, p.thr + 0.04, site.fireK) < 0.5) : [];
    return site;
  }
  W.sites.push(buildSite(0, 1.0, 101), buildSite(-45, 0.5, 202), buildSite(-90, 0.3, 303));

  // ---------- props reutilizáveis
  function makeBanner(color) {
    const g = new THREE.Group();
    const pole = inked(new THREE.CylinderGeometry(0.04, 0.05, 3.4, 6), toon('#5a3a2a'), { width: 0.02 }); pole.position.y = 1.7; g.add(pole);
    const flag = inked(new THREE.BoxGeometry(0.9, 1.4, 0.03), toon(color), { box: [0.9, 1.4, 0.03] }); flag.position.set(0.47, 2.6, 0); g.add(flag);
    const sym = inked(new THREE.CircleGeometry(0.22, 12), toon('#fff0d0'), { width: 0.015 }); sym.position.set(0.47, 2.65, 0.03); g.add(sym);
    return g;
  }
  function makeBarrel() {
    const pts = []; for (let i = 0; i <= 8; i++) { const y = i / 8; pts.push(new THREE.Vector2(0.32 + Math.sin(y * Math.PI) * 0.07, y * 0.85)); }
    const g = inked(new THREE.LatheGeometry(pts, 12), toon('#a0603a'), { width: 0.025 });
    const band = inked(new THREE.TorusGeometry(0.38, 0.025, 4, 14).rotateX(Math.PI / 2), toon('#4a4058'), { width: 0.01 }); band.position.y = 0.42; g.add(band);
    return g;
  }
  function makeSacks(s = 1) {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const m = inked(new THREE.SphereGeometry(0.3 * s, 10, 8).scale(1, 0.75, 0.85), toon('#e6c890'), { width: 0.025 });
      m.position.set((i - 1) * 0.45 * s, 0.22 * s, (i % 2) * 0.2); g.add(m);
    }
    return g;
  }
  function makeSpearBroken() {
    const g = new THREE.Group();
    const a = inked(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 5).rotateZ(Math.PI / 2), toon('#7a5038'), { width: 0.015 }); a.position.y = 0.05; g.add(a);
    const b = inked(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 5).rotateZ(Math.PI / 2 + 0.5), toon('#7a5038'), { width: 0.015 }); b.position.set(0.9, 0.08, 0.3); g.add(b);
    return g;
  }
  W.makeBanner = makeBanner; W.makeBarrel = makeBarrel; W.makeSacks = makeSacks;

  // ---------- carroça do herói
  W.cart = (() => {
    const g = new THREE.Group();
    const wood = toon('#ffffff', { map: TEX.planks });
    const bed = boxI(1.7, 0.18, 2.4, wood); bed.position.y = 0.85; g.add(bed);
    for (const sx of [-1, 1]) {
      const side = boxI(0.08, 0.38, 2.4, wood); side.position.set(sx * 0.82, 1.12, 0); g.add(side);
      const wheel = inked(new THREE.CylinderGeometry(0.62, 0.62, 0.12, 18).rotateZ(Math.PI / 2), toon('#7a4a2e'), { width: 0.03 });
      wheel.position.set(sx * 0.98, 0.62, 0.15); g.add(wheel);
      const hub = inked(new THREE.CylinderGeometry(0.12, 0.12, 0.2, 8).rotateZ(Math.PI / 2), toon('#3a3048'), { width: 0.02 }); hub.position.copy(wheel.position); g.add(hub);
      for (let k = 0; k < 6; k++) {
        const sp = boxI(0.05, 1.1, 0.06, toon('#5a3824')); sp.position.copy(wheel.position); sp.position.x += sx * 0.07; sp.rotation.x = (k / 6) * Math.PI; g.add(sp);
      }
      const shaft = boxI(0.08, 0.08, 2.2, toon('#7a4a2e')); shaft.position.set(sx * 0.45, 0.82, -2.1); shaft.rotation.x = -0.12; g.add(shaft);
    }
    // toldo de pano azul-petróleo sobre arcos
    const canopy = inked(new THREE.CylinderGeometry(0.9, 0.9, 1.6, 16, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).rotateY(Math.PI / 2),
      toon('#2f8fa0', { side: THREE.DoubleSide }), { width: 0.03 });
    canopy.position.set(0, 1.55, 0.55); g.add(canopy);
    for (const z of [-0.25, 1.35]) { const arc = inked(new THREE.TorusGeometry(0.9, 0.035, 5, 16, Math.PI), toon('#5a3824'), { width: 0.015 }); arc.position.set(0, 1.55, z); g.add(arc); }
    scene.add(g);
    return g;
  })();

  // ---------- a árvore do desfiladeiro
  W.tree = (() => {
    const g = new THREE.Group();
    const x = 3.0, z = -368;
    g.position.set(x, 0, z);
    const pts = []; for (let i = 0; i <= 10; i++) { const y = i / 10; pts.push(new THREE.Vector2(0.62 - y * 0.32 + (i === 0 ? 0.25 : 0), y * 6.5)); }
    const trunk = inked(new THREE.LatheGeometry(pts, 16), toon('#ffffff', { map: TEX.bark }), { width: 0.04 });
    g.add(trunk);
    const branchMat = toon('#ffffff', { map: TEX.bark });
    const crowns = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.4; const len = 2.6 + hash(i) * 1.6;
      const b = inked(new THREE.CylinderGeometry(0.08, 0.2, len, 7), branchMat, { width: 0.03 });
      b.position.set(Math.cos(a) * len * 0.35, 5.2 + hash(i * 3) * 1.2, Math.sin(a) * len * 0.35);
      b.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); g.add(b);
      crowns.push([Math.cos(a) * len * 0.75, 6.0 + hash(i * 3) * 1.4, Math.sin(a) * len * 0.75]);
    }
    // copa seca cor de ocre/laranja (verde nunca lidera)
    const leafGeo = new THREE.IcosahedronGeometry(0.75, 0);
    const leaves = instancedInked(leafGeo, toon('#e0884a'), 70, 0.04);
    const M = new THREE.Matrix4();
    for (let i = 0; i < 70; i++) {
      const c = crowns[i % crowns.length];
      M.compose(new THREE.Vector3(c[0] + (hash(i * 1.1) - 0.5) * 2.2, c[1] + (hash(i * 2.3) - 0.5) * 1.4, c[2] + (hash(i * 3.7) - 0.5) * 2.2),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(i, i * 2, 0)), new THREE.Vector3(1, 1, 1).multiplyScalar(0.7 + hash(i * 9) * 0.7));
      leaves.userData.body.setMatrixAt(i, M);
    }
    g.add(leaves);
    // painel descascado: pedaço de cilindro um pouco fora do tronco, virado para a estrada (-x)
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 1024;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const panelMat = toon('#ffffff', { map: tex, transparent: true, alphaTest: 0.05 });
    const panel = new THREE.Mesh(new THREE.CylinderGeometry(0.585, 0.6, 1.5, 16, 1, true, Math.PI * 1.5 - 0.75, 1.5), panelMat);
    panel.position.y = 1.65; panel.rotation.y = 0; g.add(panel);
    scene.add(g);
    const tree = { group: g, x, z, panelY: 1.65, tex, canvas: cv, _k: [-1, -1] };
    const GLYPHS = '庞涓死于此树之下';
    tree.set = (bark, writing, torchGlow = 0) => {
      const key = [Math.round(bark * 60), Math.round(writing * 80), Math.round(torchGlow * 20)];
      if (key.join() === tree._k.join()) return;
      tree._k = key;
      const x2 = cv.getContext('2d'); const w = cv.width, h = cv.height;
      x2.clearRect(0, 0, w, h);
      // madeira clara aparece em faixas (casca sai em pedaços visíveis)
      const strips = 7;
      for (let i = 0; i < strips; i++) {
        const k = clamp(bark * strips - i);
        if (k <= 0) continue;
        const sx = (i / strips) * w;
        x2.fillStyle = '#f6dcae';
        x2.beginPath();
        x2.moveTo(sx, h * 0.04); x2.lineTo(sx + w / strips + 2, h * 0.04 + 8);
        x2.lineTo(sx + w / strips + 2, h * (0.04 + 0.92 * k)); x2.lineTo(sx, h * (0.04 + 0.92 * k) - 10);
        x2.fill();
        x2.strokeStyle = '#b07a50'; x2.lineWidth = 2;
        for (let gy = 40; gy < h * 0.92 * k; gy += 46) { x2.beginPath(); x2.moveTo(sx + 6, gy); x2.quadraticCurveTo(sx + w / strips / 2, gy + 10, sx + w / strips - 4, gy); x2.stroke(); }
      }
      x2.strokeStyle = INK; x2.lineWidth = 8; x2.strokeRect(4, h * 0.04, w - 8, h * 0.92 * Math.min(1, bark * 1.2));
      // escrita a pincel, caractere por caractere, em 2 colunas (direita para a esquerda)
      const nShow = writing * GLYPHS.length;
      x2.fillStyle = '#1e1426'; x2.textAlign = 'center'; x2.textBaseline = 'middle';
      x2.font = `900 104px "Noto Serif CJK SC","Noto Sans CJK SC","WenQuanYi Zen Hei",serif`;
      for (let i = 0; i < GLYPHS.length; i++) {
        const k = clamp(nShow - i);
        if (k <= 0) break;
        const colI = i < 4 ? 0 : 1; const rowI = i % 4;
        x2.globalAlpha = k;
        x2.fillText(GLYPHS[i], w * (colI === 0 ? 0.68 : 0.32), h * (0.17 + rowI * 0.215));
      }
      x2.globalAlpha = 1;
      tex.needsUpdate = true;
    };
    tree.set(0, 0);
    return tree;
  })();

  // ---------- flechas (instanciadas: haste + emplumação)
  W.arrows = (() => {
    const N = 420;
    const geo = mergeGeometries([
      new THREE.CylinderGeometry(0.018, 0.018, 1.1, 4).rotateX(Math.PI / 2),
      new THREE.ConeGeometry(0.05, 0.16, 4).rotateX(-Math.PI / 2).translate(0, 0, -0.62),
      new THREE.BoxGeometry(0.12, 0.005, 0.22).translate(0, 0, 0.48),
      new THREE.BoxGeometry(0.005, 0.12, 0.22).translate(0, 0, 0.48),
    ]);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: col('#2a2230') }), N);
    mesh.frustumCulled = false; scene.add(mesh);
    const streak = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.05, 2.6).rotateX(-Math.PI / 2).translate(0, 0, 1.4),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.2, 0.8), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }), N);
    streak.frustumCulled = false; streak.renderOrder = 7; scene.add(streak);
    const data = [];
    const r = rng(77);
    for (let i = 0; i < N; i++) data.push({ side: r() < 0.5 ? -1 : 1, ledge: (r() * 5) | 0, dz: (r() - 0.5) * 8, delay: r() * 1.4, spread: [(r() - 0.5) * 9, (r() - 0.2) * 3, (r() - 0.5) * 14] });
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), D = new THREE.Vector3(), F = new THREE.Vector3(0, 0, -1);
    return {
      /** k: segundos desde a ordem de atirar; target: ponto que as flechas buscam (perto da lente) */
      set(k, target) {
        for (let i = 0; i < N; i++) {
          const d = data[i];
          const L = W.ledges.filter((l) => l.side === d.side)[d.ledge];
          const u = (k - d.delay) / 1.15;
          if (!L || u <= 0 || u >= 1.25 || k <= 0) { M.makeScale(0, 0, 0); mesh.setMatrixAt(i, M); streak.setMatrixAt(i, M); continue; }
          const from = P.set(L.x - d.side * 0.5, L.y + 1.4, L.z + d.dz);
          const to = new THREE.Vector3(target.x + d.spread[0], target.y + d.spread[1], target.z + d.spread[2]);
          const uu = Math.min(u, 1.25);
          const pos = from.clone().lerp(to, uu); pos.y += Math.sin(Math.min(uu, 1) * Math.PI) * 3.5;
          const pos2 = from.clone().lerp(to, uu + 0.01); pos2.y += Math.sin(Math.min(uu + 0.01, 1) * Math.PI) * 3.5;
          D.subVectors(pos2, pos).normalize(); Q.setFromUnitVectors(F, D);
          S.set(1, 1, 1); M.compose(pos, Q, S); mesh.setMatrixAt(i, M); streak.setMatrixAt(i, M);
        }
        mesh.instanceMatrix.needsUpdate = true; streak.instanceMatrix.needsUpdate = true;
      },
    };
  })();

  // ---------- pátio da lembrança (x=+600)
  W.courtyard = (() => {
    const g = new THREE.Group(); g.position.set(600, 0, 0); scene.add(g);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), toon('#ffffff', { map: TEX.stone })); floor.receiveShadow = true; g.add(floor);
    const plaster = toon('#f0d8b0');
    // muros
    for (const [x, z, w, d] of [[0, -12, 30, 0.6], [-12, 0, 0.6, 30], [12, 0, 0.6, 30]]) {
      const m = boxI(w, 4.2, d, plaster); m.position.set(x, 2.1, z); g.add(m);
      const cap = boxI(w + 0.4, 0.35, d + 0.6, toon('#3a4a8a', { map: TEX.tiles })); cap.position.set(x, 4.35, z); g.add(cap);
    }
    // pavilhão: 4 pilares vermelhos + telhado com beirais
    const red = toon('#d0443a');
    for (const [x, z] of [[-3.2, -6.5], [3.2, -6.5], [-3.2, -1.5], [3.2, -1.5]]) {
      const p = inked(new THREE.CylinderGeometry(0.2, 0.22, 3.4, 10), red, { width: 0.03 }); p.position.set(x, 1.7, z); g.add(p);
    }
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-4.8, 0); roofShape.quadraticCurveTo(-3.4, 0.2, -2.6, 1.0); roofShape.lineTo(0, 1.9); roofShape.lineTo(2.6, 1.0); roofShape.quadraticCurveTo(3.4, 0.2, 4.8, 0); roofShape.lineTo(-4.8, 0);
    const roof = inked(new THREE.ExtrudeGeometry(roofShape, { depth: 6.6, bevelEnabled: false }).translate(0, 0, -3.3), toon('#ffffff', { map: TEX.tiles }), { width: 0.04 });
    roof.position.set(0, 3.4, -4); g.add(roof);
    const beam = boxI(7.2, 0.3, 0.3, red); beam.position.set(0, 3.3, -1.5); g.add(beam);
    const beam2 = boxI(7.2, 0.3, 0.3, red); beam2.position.set(0, 3.3, -6.5); g.add(beam2);
    // mesa baixa + pergaminho + almofadas
    const desk = boxI(2.2, 0.12, 0.9, toon('#ffffff', { map: TEX.planks })); desk.position.set(0, 0.55, -4); g.add(desk);
    for (const sx of [-1, 1]) { const leg = boxI(0.1, 0.5, 0.7, toon('#6a3a28')); leg.position.set(sx * 0.95, 0.25, -4); g.add(leg); }
    const scroll = boxI(1.0, 0.02, 0.5, toon('#fff2d8')); scroll.position.set(0, 0.62, -4); g.add(scroll);
    for (const sx of [-0.7, 0.7]) { const c = inked(new THREE.CylinderGeometry(0.4, 0.42, 0.14, 12), toon('#7a5ab8'), { width: 0.02 }); c.position.set(sx, 0.07, -3.0); g.add(c); }
    // portão de duas folhas no muro do fundo (fecha com setGate)
    const doors = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group(); pivot.position.set(sx * 1.6, 0, -11.6);
      const leaf = boxI(1.6, 3.2, 0.12, toon('#ffffff', { map: TEX.planks })); leaf.position.set(-sx * 0.8, 1.6, 0); pivot.add(leaf);
      g.add(pivot); doors.push([pivot, sx]);
    }
    // lanternas
    for (const x of [-3.2, 3.2]) {
      const l = inked(new THREE.SphereGeometry(0.28, 12, 10).scale(1, 1.25, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.4, 0.6) }), { width: 0.02 });
      l.position.set(x, 2.8, -1.2); g.add(l);
    }
    const lamp = new THREE.PointLight(col('#ff9a50'), 0, 14, 2); lamp.position.set(0, 2.6, -2.5); g.add(lamp);
    return {
      group: g, lamp,
      setGate(k) { for (const [p, sx] of doors) p.rotation.y = sx * lerp(1.35, 0, k); },
    };
  })();

  // ---------- pizzaria (x=-600)
  W.pizza = (() => {
    const g = new THREE.Group(); g.position.set(-600, 0, 0); scene.add(g);
    const RW = 14, RD = 11, RH = 4.2;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD).rotateX(-Math.PI / 2), toon('#ffffff', { map: TEX.checker })); floor.receiveShadow = true; g.add(floor);
    TEX.checker.repeat.set(7, 5.5);
    const tile = toon('#ffffff', { map: TEX.teal });
    TEX.teal.repeat.set(7, 1);
    const cream = toon('#f4e2c0');
    for (const [x, z, w, d, ry] of [[0, -RD / 2, RW, 0.2, 0], [-RW / 2, 0, RD, 0.2, Math.PI / 2], [RW / 2, 0, RD, 0.2, Math.PI / 2]]) {
      const lower = boxI(w, 1.4, d, tile); lower.position.set(x, 0.7, z); lower.rotation.y = ry; g.add(lower);
      const upper = boxI(w, RH - 1.4, d, cream); upper.position.set(x, 1.4 + (RH - 1.4) / 2, z); upper.rotation.y = ry; g.add(upper);
    }
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD).rotateX(Math.PI / 2), toon('#5a3a6a')); ceil.position.y = RH; g.add(ceil);
    // janelas com céu de entardecer
    const duskTex = canvasTex(256, 256, (x, w, h) => {
      const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#26308c'); gr.addColorStop(0.65, '#ff8466'); gr.addColorStop(1, '#ffc07e');
      x.fillStyle = gr; x.fillRect(0, 0, w, h);
      x.fillStyle = '#3a2a5a'; for (let i = 0; i < 6; i++) x.fillRect(i * 46, h * 0.78 - (i % 3) * 18, 40, h);
    });
    for (const x of [-4.2, 0, 4.2]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.6), new THREE.MeshBasicMaterial({ map: duskTex, color: new THREE.Color(1.4, 1.4, 1.4) }));
      win.position.set(x, 2.5, -RD / 2 + 0.12); g.add(win);
      const fr = boxI(2.8, 0.12, 0.12, toon('#7a4a7a')); fr.position.set(x, 3.36, -RD / 2 + 0.15); g.add(fr);
      const fr2 = boxI(2.8, 0.12, 0.12, toon('#7a4a7a')); fr2.position.set(x, 1.64, -RD / 2 + 0.15); g.add(fr2);
      const fr3 = boxI(0.1, 1.7, 0.12, toon('#7a4a7a')); fr3.position.set(x, 2.5, -RD / 2 + 0.15); g.add(fr3);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.0), new THREE.MeshBasicMaterial({ map: signTex('PIZZA', '#d0443a', '#fff4dc'), color: new THREE.Color(1.3, 1.3, 1.3) }));
    sign.position.set(-RW / 2 + 0.15, 3.1, 0); sign.rotation.y = Math.PI / 2; g.add(sign);
    // mesas redondas + cadeiras
    W.pizzaTables = [];
    const tableMat = toon('#f4ecd8'), chairMat = toon('#d0443a');
    let i = 0;
    for (const z of [-3.9, -2.1, -0.3]) for (const x of [-1.45, 1.25]) {
      const t = new THREE.Group();
      const top = inked(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 18), tableMat, { width: 0.02 }); top.position.y = 0.76; t.add(top);
      const leg = inked(new THREE.CylinderGeometry(0.05, 0.05, 0.74, 6), toon('#3a3048'), { width: 0.01 }); leg.position.y = 0.38; t.add(leg);
      for (const a of [0.3, Math.PI + 0.3]) {
        const ch = new THREE.Group();
        const seat = boxI(0.44, 0.06, 0.44, chairMat); seat.position.y = 0.46; ch.add(seat);
        const back = boxI(0.44, 0.26, 0.06, chairMat); back.position.set(0, 0.62, 0.2); ch.add(back);
        ch.position.set(Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95); ch.rotation.y = -a + Math.PI / 2; t.add(ch);
      }
      // pizza nas mesas ocupadas (0 e 3)
      if (i === 0 || i === 3) { const p = inked(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 16), toon('#f0a040'), { width: 0.01 }); p.position.y = 0.81; t.add(p); }
      t.position.set(x, 0, z); g.add(t); W.pizzaTables.push({ x: x - 600, z, occupied: i === 0 || i === 3 }); i++;
    }
    // balcão + forno
    const counter = boxI(0.9, 1.1, 5, tile); counter.position.set(RW / 2 - 1.4, 0.55, 0.5); g.add(counter);
    const ctop = boxI(1.0, 0.08, 5.1, toon('#f4ecd8')); ctop.position.set(RW / 2 - 1.4, 1.14, 0.5); g.add(ctop);
    const pts = []; for (let k = 0; k <= 12; k++) { const a = (k / 12) * Math.PI / 2; pts.push(new THREE.Vector2(Math.cos(a) * 1.3, Math.sin(a) * 1.4)); }
    const oven = inked(new THREE.LatheGeometry(pts, 18), toon('#c86a48'), { width: 0.03 }); oven.position.set(RW / 2 - 1.3, 0.9, -RD / 2 + 1.6); g.add(oven);
    const ovenBase = boxI(2.8, 0.9, 2.4, toon('#8a5a6a')); ovenBase.position.set(RW / 2 - 1.3, 0.45, -RD / 2 + 1.6); g.add(ovenBase);
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.5, 16, 0, Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.6, 0.5) }));
    mouth.position.set(RW / 2 - 2.62, 0.92, -RD / 2 + 1.6); mouth.rotation.y = -Math.PI / 2; g.add(mouth);
    // luminárias pendentes
    const lamps = [];
    for (const [x, z] of [[-1.45, -3.9], [1.25, -3.9], [-1.45, -2.1], [1.25, -2.1], [-1.45, -0.3], [1.25, -0.3]]) {
      const cord = boxI(0.02, 1.0, 0.02, toon(INK)); cord.position.set(x, RH - 0.5, z); g.add(cord);
      const shade = inked(new THREE.ConeGeometry(0.36, 0.34, 14, 1, true), toon('#d0443a', { side: THREE.DoubleSide }), { width: 0.02 }); shade.position.set(x, RH - 1.1, z); g.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.4, 1.8) })); bulb.position.set(x, RH - 1.24, z); g.add(bulb);
    }
    for (const [x, z] of [[-1.4, -2.2], [1.3, -2.2], [0, 1.8]]) { const l = new THREE.PointLight(col('#ffb070'), 0, 12, 1.6); l.position.set(x, RH - 1.4, z); g.add(l); lamps.push(l); }
    return { group: g, lamps };
  })();

  // ---------- tufos de capim seco e pedrinhas perto da lente (grade presa ao mundo)
  {
    const tuftGeo = mergeGeometries([0, 1, 2, 3, 4].map((k) => new THREE.ConeGeometry(0.035, 0.42 + (k % 3) * 0.12, 3)
      .translate(0, 0.2, 0).rotateZ((k - 2) * 0.28).rotateY(k * 1.3)));
    const tufts = new THREE.InstancedMesh(tuftGeo, toon('#e8c47a'), 1500);
    const tufts2 = new THREE.InstancedMesh(tuftGeo, toon('#c89a5a'), 1500);
    const pebbles = instancedInked(new THREE.DodecahedronGeometry(0.09, 0), toon('#8a7aa0'), 900, 0.015);
    for (const m of [tufts, tufts2]) { m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; scene.add(m); }
    scene.add(pebbles);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();
    const pitNear = (x, z) => W.sites.some((s) => Math.abs(z - s.z0) < 19 && s.pits.some((p) => Math.abs(p.x - x) < 1.9 && Math.abs(p.z - z) < 1.9));
    W.updaters.push((t, cam, ctx) => {
      const cx = cam.position.x, cz = cam.position.z;
      let a = 0, b = 0, c = 0;
      const on = Math.abs(cx) < 450;
      if (on) {
        const R = 26, step = 0.8;
        // direção da câmera: só preenche o que fica à frente
        const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd);
        for (let gx = Math.floor((cx - R) / step); gx <= Math.ceil((cx + R) / step); gx++) {
          for (let gz = Math.floor((cz - R) / step); gz <= Math.ceil((cz + R) / step); gz++) {
            const h1 = hash(gx * 12.9898 + gz * 78.233);
            const x = (gx + hash(gx * 3.1 + gz * 1.7)) * step, z = (gz + hash(gx * 5.3 + gz * 9.1)) * step;
            const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
            if (d2 > R * R || dx * fwd.x + dz * fwd.z < -2) continue;
            if (Math.abs(x) < 2.9 || x * x + 0 > wallDist(z) * wallDist(z)) continue;
            if (ctx.clear && ctx.clear(x, z)) continue;
            if (pitNear(x, z)) continue;
            const y = groundY(x, z);
            const s = 0.7 + hash(gx * 7.7 + gz) * 0.9;
            if (h1 < 0.30 && a < 1500) { E.set(0, h1 * 40, 0); Q.setFromEuler(E); M.compose(P.set(x, y, z), Q, S.set(s, s * (0.8 + hash(gz) * 0.6), s)); tufts.setMatrixAt(a++, M); }
            else if (h1 < 0.52 && b < 1500) { E.set(0, h1 * 30, 0); Q.setFromEuler(E); M.compose(P.set(x, y, z), Q, S.set(s, s, s)); tufts2.setMatrixAt(b++, M); }
            else if (h1 < 0.66 && c < 900) { E.set(h1 * 9, h1 * 20, 0); Q.setFromEuler(E); M.compose(P.set(x, y + 0.03, z), Q, S.set(s, s * 0.7, s)); pebbles.userData.body.setMatrixAt(c++, M); }
          }
        }
      }
      tufts.count = a; tufts2.count = b; pebbles.userData.body.count = c; pebbles.userData.ink.count = c;
      tufts.instanceMatrix.needsUpdate = tufts2.instanceMatrix.needsUpdate = pebbles.userData.body.instanceMatrix.needsUpdate = true;
    });
  }

  // ---------- pedregulhos e arbustos secos no cânion e na entrada
  {
    const bGeo = new THREE.DodecahedronGeometry(1, 0);
    const boulders = instancedInked(bGeo, toon('#c88a6a'), 160, 0.05);
    const M = new THREE.Matrix4(); const r = rng(55);
    let n = 0;
    for (let i = 0; i < 160; i++) {
      const z = -110 - r() * 300; const wd = wallDist(z);
      const side = r() < 0.5 ? -1 : 1; const x = side * (3.5 + r() * Math.max(0.5, wd - 4.5));
      if (Math.abs(z - W.tree.z) < 6 && side > 0) continue;
      const s = 0.4 + r() * 1.3;
      M.compose(new THREE.Vector3(x, groundY(x, z) + s * 0.4, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 3, 0)), new THREE.Vector3(s, s * 0.75, s));
      boulders.userData.body.setMatrixAt(n++, M);
    }
    boulders.userData.body.count = boulders.userData.ink.count = n;
    scene.add(boulders);
  }

  W.update = (t, cam, ctx = {}) => {
    for (const m of W.flameMats) m.uniforms.uTime.value = t;
    for (const u of W.updaters) u(t, cam, ctx);
  };
  return W;
}
