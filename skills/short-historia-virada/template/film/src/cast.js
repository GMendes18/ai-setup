// Elenco: visuais (partes compartilhadas), cartões 2D voltados para a câmera,
// multidões instanciadas a partir de um atlas desenhado pelo mesmo rig.
import * as THREE from 'three';
import { drawRig, drawHorse, DEFAULT_POSE, alive } from './rig.js';
import { clamp, hash, lerp, css } from './util.js';
import { canvasTex } from './mat.js';

export const U2M = 1.4 / 360; // metros por unidade do rig

// ---------------------------------------------------------------- visuais
const base = { skin: '#f2c39a', hairColor: '#2a2036', shoes: '#2a2236', pants: '#3a3c6a', trim: '#f2dcb0' };
export const LOOKS = {
  hero: { ...base, hair: 'topknot', torsoColor: '#2f8fa0', robe: 72, robeColor: '#287c8e', lapel: true, belt: '#e8b040', sleeve: '#2f8fa0', moustache: 'thin', beard: 'goatee', blanket: '#c4504a' },
  heroYoung: { ...base, hair: 'young', torsoColor: '#4ab0bc', robe: 70, robeColor: '#3a9aa8', lapel: true, belt: '#f2dcb0', sleeve: '#4ab0bc' },
  mocker: { ...base, skin: '#eab08a', helmet: '#6a3a8a', plume: '#d0443a', helmetTrim: '#e8b040', armor: '#8a52a8', armor2: '#6a3a8a', torsoColor: '#5e3680', sleeve: '#a8343e', pants: '#3a2a4a', moustache: 'long', belt: '#e8b040', torsoW: 54, browColor: '#2a2036' },
  mockerYoung: { ...base, skin: '#eab08a', hair: 'young', torsoColor: '#8a5ab0', robe: 70, robeColor: '#7a4a9a', lapel: true, belt: '#d0443a', sleeve: '#8a5ab0' },
  soldier: { ...base, hat: 'cap', hatColor: '#2f8fa0', hair: 'none', torsoColor: '#ead2a2', belt: '#2f8fa0', sleeve: '#d8bc8a', pants: '#2f6f80', robe: 40, robeColor: '#e0c690' },
  archer: { ...base, hat: 'cap', hatColor: '#1f6a7a', torsoColor: '#2a7a8c', belt: '#e8b040', sleeve: '#2a7a8c', pants: '#24304a' },
  enemy: { ...base, skin: '#e8b48c', helmet: '#5e3680', plume: '#d0443a', helmetTrim: '#c08a40', torsoColor: '#7a4a9a', armor: '#8a5ab0', armor2: '#6a3a8a', sleeve: '#7a4a9a', pants: '#3a2a4a' },
  diner1: { ...base, skin: '#d89a70', hair: 'young', hairColor: '#3a2a20', torsoColor: '#e8b040', sleeve: '#e8b040', pants: '#3a4a8a' },
  diner2: { ...base, skin: '#f2c39a', hair: 'topknot', hairColor: '#6a3a2a', torsoColor: '#d0443a', sleeve: '#d0443a', pants: '#2a2a40' },
  waiter: { ...base, skin: '#e8b48c', hat: 'cap', hatColor: '#f4f0e8', torsoColor: '#f4f0e8', sleeve: '#f4f0e8', robe: 55, robeColor: '#d0443a', pants: '#2a2236', moustache: 'thin' },
};
export const HORSES = {
  bay: { coat: '#a8603a', dark: '#7a4228', mane: '#2a2036', saddle: '#6a3a8a' },
  grey: { coat: '#c8bcd8', dark: '#9a8eb0', mane: '#3a3048', saddle: '#d0443a' },
  cart: { coat: '#e8d0a8', dark: '#c0a880', mane: '#5a3a2a', saddle: '#2f8fa0' },
};

// ---------------------------------------------------------------- shader dos cartões
const CARD_VS = /* glsl */`
  varying vec2 vUv;
  #include <fog_pars_vertex>
  void main(){
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const CARD_FS = /* glsl */`
  uniform sampler2D map; uniform vec2 uTexel;
  uniform vec3 uAmb, uLit, uShade, uRim; uniform float uSide, uRimK, uOpacity;
  varying vec2 vUv;
  #include <fog_pars_fragment>
  void main(){
    vec4 tx = texture2D(map, vUv);
    if (tx.a < 0.02) discard;
    vec3 c = tx.rgb;
    float side = clamp(0.5 + (vUv.x - 0.5) * uSide * 1.8, 0.0, 1.0);
    vec3 light = mix(uShade, uLit, smoothstep(0.2, 0.8, side));
    vec3 col = c * (uAmb * 0.5 + light * 0.62);
    // rim: borda virada para a luz
    float aOff = texture2D(map, vUv + vec2(sign(uSide) * uTexel.x * 7.0, uTexel.y * 3.0)).a;
    float rim = tx.a * (1.0 - aOff) * smoothstep(0.05, 0.6, abs(uSide));
    col += uRim * rim * uRimK;
    gl_FragColor = vec4(col, tx.a * uOpacity);
    #include <fog_fragment>
  }`;

function cardMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: CARD_VS, fragmentShader: CARD_FS, fog: true, transparent: true, depthWrite: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      map: { value: null }, uTexel: { value: new THREE.Vector2(1 / 512, 1 / 512) },
      uAmb: { value: new THREE.Color() }, uLit: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uRim: { value: new THREE.Color() },
      uSide: { value: 1 }, uRimK: { value: 0.9 }, uOpacity: { value: 1 },
    }]),
  });
}

// mancha de sombra azul-violeta
const blobTex = canvasTex(128, 64, (x, w, h) => {
  const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  g.addColorStop(0, 'rgba(58,40,130,0.62)'); g.addColorStop(0.6, 'rgba(58,40,130,0.3)'); g.addColorStop(1, 'rgba(58,40,130,0)');
  x.save(); x.scale(1, 0.5); x.fillStyle = g; x.fillRect(0, 0, w, h * 2); x.restore();
});
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });

const SIZES = [512, 1024, 2048, 3072];
let ORDER = 100;

/**
 * Ator: um cartão com canvas redesenhado a cada quadro.
 * box: [larguraU, alturaU] do cartão em unidades do rig; pés no centro da base.
 */
export class Actor {
  constructor(scene, look, { box = [430, 470], scale = 1, horse = null, name = '' } = {}) {
    this.look = look == null ? null : (typeof look === 'string' ? LOOKS[look] : look);
    this.horse = horse ? HORSES[horse] : null;
    this.box = horse ? [760, 720] : box;
    this.scale = scale; this.name = name;
    this.mat = cardMaterial();
    const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.renderOrder = ORDER++;
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blobMat);
    this.blob.renderOrder = ORDER++;
    scene.add(this.mesh, this.blob);
    this.canvases = {};
    this.visible = false; this.anchors = null;
    this.pos = new THREE.Vector3();
  }
  _canvas(h) {
    if (!this.canvases[h]) {
      const c = document.createElement('canvas'); c.height = h; c.width = Math.round(h * this.box[0] / this.box[1]);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.premultiplyAlpha = false;
      tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4;
      this.canvases[h] = { c, tex };
    }
    return this.canvases[h];
  }
  /**
   * pose: campos do rig; at: {x,y,z}; light: {amb,lit,shade,rim,side}
   * horsePhase: fase do galope (se montado)
   */
  update(cam, t, { pose, at, light, show = true, horsePhase = 0, horseSpeed = 1, opacity = 1, seed = 1, yaw = null }) {
    const m = this.mesh;
    const H = this.box[1] * U2M * this.scale, Wd = this.box[0] * U2M * this.scale;
    this.pos.set(at.x, at.y, at.z);
    m.position.copy(this.pos); m.scale.set(Wd, H, 1);
    m.rotation.set(0, yaw ?? Math.atan2(cam.position.x - at.x, cam.position.z - at.z), 0);
    this.blob.position.set(at.x, at.groundY ?? at.y, at.z).add(new THREE.Vector3(0, 0.03, 0));
    const bw = (this.horse ? 2.1 : 0.85) * this.scale;
    this.blob.scale.set(bw, 1, bw * 0.6);
    this.blob.rotation.y = m.rotation.y;
    // tamanho na tela -> resolução do canvas; margem de corte proporcional ao tamanho
    const dist = cam.position.distanceTo(this.pos.clone().add(new THREE.Vector3(0, H / 2, 0)));
    const pxH = (H / (2 * dist * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)))) * 1920;
    const ndc = this.pos.clone().add(new THREE.Vector3(0, H / 2, 0)).project(cam);
    const marg = 1 + (pxH / 1920) * 2.2;
    const inView = show && ndc.z < 1 && Math.abs(ndc.x) < marg && Math.abs(ndc.y) < marg + 0.3 && dist > 0.35;
    m.visible = this.blob.visible = inView;
    this.visible = inView;
    if (!inView) return null;
    const hpx = SIZES.find((s) => s >= pxH * 1.15) ?? 3072;
    const { c, tex } = this._canvas(hpx);
    const ctx = c.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height);
    const k = c.height / this.box[1];
    ctx.setTransform(k, 0, 0, k, c.width / 2, c.height - 8 * k);
    const P = alive({ ...DEFAULT_POSE, ...pose }, t, seed);
    let anchors;
    if (this.horse) {
      const f = P.facing >= 0 ? 1 : -1;
      const hs = drawHorse(ctx, this.horse, horsePhase, f, horseSpeed);
      if (this.look) {
        ctx.save(); ctx.translate(hs.saddle[0], hs.saddle[1] + 70);
        anchors = drawRig(ctx, this.look, { ...P, seated: 1 });
        ctx.restore();
        anchors.handR = [anchors.handR[0] + hs.saddle[0], anchors.handR[1] + hs.saddle[1] + 70];
        anchors.head = [anchors.head[0] + hs.saddle[0], anchors.head[1] + hs.saddle[1] + 70];
      } else anchors = { handR: hs.saddle, handL: hs.saddle, head: hs.saddle, headR: 55 };
    } else {
      anchors = drawRig(ctx, this.look, P);
    }
    tex.needsUpdate = true;
    const u = this.mat.uniforms;
    u.map.value = tex; u.uTexel.value.set(1 / c.width, 1 / c.height);
    u.uAmb.value.setRGB(...light.amb, THREE.SRGBColorSpace); u.uLit.value.setRGB(...light.lit, THREE.SRGBColorSpace);
    u.uShade.value.setRGB(...light.shade, THREE.SRGBColorSpace); u.uRim.value.setRGB(...light.rim, THREE.SRGBColorSpace);
    u.uSide.value = light.side; u.uRimK.value = light.rimK ?? 0.9; u.uOpacity.value = opacity;
    // âncora da mão em coordenadas do mundo (para tochas, pincéis)
    const toWorld = (a) => {
      const right = new THREE.Vector3(1, 0, 0).applyEuler(m.rotation);
      return this.pos.clone().add(right.multiplyScalar(a[0] * U2M * this.scale)).add(new THREE.Vector3(0, (-a[1] + 8) * U2M * this.scale, 0));
    };
    this.anchors = { handR: toWorld(anchors.handR), head: toWorld(anchors.head), headR: anchors.headR * U2M * this.scale };
    return this.anchors;
  }
}

// ---------------------------------------------------------------- multidões (atlas)
const CROWD_VS = /* glsl */`
  attribute vec4 aP;      // x,y,z, escala
  attribute vec2 aF;      // quadro base, fase
  uniform float uTime, uFps, uCount, uCols, uRows, uAspect, uBob;
  varying vec2 vUv; varying float vSide;
  #include <fog_pars_vertex>
  void main(){
    float fr = aF.x + mod(floor(uTime * uFps + aF.y * 37.0), uCount);
    vec2 cell = vec2(mod(fr, uCols), floor(fr / uCols));
    vUv = (cell + uv) / vec2(uCols, uRows); vUv.y = 1.0 - (cell.y + 1.0 - uv.y) / uRows;
    vec3 base = aP.xyz;
    base.y += abs(sin(uTime * 5.0 + aF.y * 6.28)) * uBob * aP.w;
    vec3 toCam = cameraPosition - base; toCam.y = 0.0; toCam = normalize(toCam);
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
    vec3 p = base + right * position.x * aP.w * uAspect + vec3(0.0, position.y * aP.w, 0.0);
    vec4 mvPosition = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const CROWD_FS = CARD_FS.replace('uniform sampler2D map; uniform vec2 uTexel;', 'uniform sampler2D map; uniform vec2 uTexel;');

/**
 * frames: lista de {look, pose, horse?, phase?}. Desenha cada quadro num atlas.
 */
export class Crowd {
  constructor(scene, frames, count, { box = [430, 470], scale = 1, fps = 8, cycle = null, bob = 0 } = {}) {
    const cols = Math.min(frames.length, 8), rows = Math.ceil(frames.length / cols);
    const ch = 384, cw = Math.round(ch * box[0] / box[1]);
    const c = document.createElement('canvas'); c.width = cw * cols; c.height = ch * rows;
    const ctx = c.getContext('2d');
    frames.forEach((fr, i) => {
      const k = ch / box[1];
      ctx.setTransform(k, 0, 0, k, (i % cols) * cw + cw / 2, Math.floor(i / cols) * ch + ch - 6 * k);
      const P = { ...DEFAULT_POSE, ...fr.pose };
      const look = typeof fr.look === 'string' ? LOOKS[fr.look] : fr.look;
      if (fr.horse) {
        const hs = drawHorse(ctx, HORSES[fr.horse], fr.phase ?? 0, P.facing >= 0 ? 1 : -1, 1);
        ctx.translate(hs.saddle[0], hs.saddle[1] + 70); drawRig(ctx, look, { ...P, seated: 1 });
      } else drawRig(ctx, look, P);
    });
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
    this.aP = new Float32Array(count * 4); this.aF = new Float32Array(count * 2);
    geo.setAttribute('aP', new THREE.InstancedBufferAttribute(this.aP, 4));
    geo.setAttribute('aF', new THREE.InstancedBufferAttribute(this.aF, 2));
    geo.instanceCount = 0;
    const mat = cardMaterial();
    mat.vertexShader = CROWD_VS; mat.fragmentShader = CROWD_FS;
    Object.assign(mat.uniforms, {
      uTime: { value: 0 }, uFps: { value: fps }, uCount: { value: cycle ?? 1 }, uCols: { value: cols }, uRows: { value: rows },
      uAspect: { value: box[0] / box[1] }, uBob: { value: bob },
    });
    mat.uniforms.map.value = tex; mat.uniforms.uTexel.value.set(1 / c.width, 1 / c.height);
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = ORDER++;
    // sombras das multidões
    this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blobMat, count);
    this.blobs.frustumCulled = false; this.blobs.renderOrder = ORDER++;
    scene.add(this.mesh, this.blobs);
    this.geo = geo; this.mat = mat; this.count = count; this.H = box[1] * U2M * scale; this.scaleW = box[0] / box[1];
  }
  /** list: [{x,y,z,frame,phase,s}] */
  set(t, list, light, show = true) {
    const n = show ? Math.min(list.length, this.count) : 0;
    const M = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const q = list[i];
      this.aP.set([q.x, q.y, q.z, this.H * (q.s ?? 1)], i * 4); this.aF.set([q.frame ?? 0, q.phase ?? hash(i)], i * 2);
      const bw = (q.blob ?? 0.8) * (q.s ?? 1);
      M.makeScale(bw, 1, bw * 0.6).setPosition(q.x, (q.gy ?? q.y) + 0.03, q.z); this.blobs.setMatrixAt(i, M);
    }
    this.geo.instanceCount = n; this.blobs.count = n;
    this.geo.attributes.aP.needsUpdate = true; this.geo.attributes.aF.needsUpdate = true; this.blobs.instanceMatrix.needsUpdate = true;
    const u = this.mat.uniforms; u.uTime.value = t;
    u.uAmb.value.setRGB(...light.amb, THREE.SRGBColorSpace); u.uLit.value.setRGB(...light.lit, THREE.SRGBColorSpace);
    u.uShade.value.setRGB(...light.shade, THREE.SRGBColorSpace); u.uRim.value.setRGB(...light.rim, THREE.SRGBColorSpace);
    u.uSide.value = light.side; u.uRimK.value = light.rimK ?? 0.7;
    this.mesh.visible = this.blobs.visible = n > 0;
  }
}

/** quadros de caminhada: pernas e braços alternando */
export function walkFrames(look, n = 8, extra = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = Math.sin((i / n) * Math.PI * 2);
    out.push({ look, pose: { legL: [a * 0.45, Math.max(0, -a) * 0.6], legR: [-a * 0.45, Math.max(0, a) * 0.6], armL: [-a * 0.5, 0.3], armR: [a * 0.5 + 0.2, 0.4], ...extra } });
  }
  return out;
}
export function gallopFrames(look, horse, n = 8, extra = {}) {
  const out = [];
  for (let i = 0; i < n; i++) out.push({ look, horse, phase: i / n, pose: { lean: 0.25, armR: [1.2, 0.4], armL: [1.0, 0.5], ...extra } });
  return out;
}

/** luz do personagem a partir do look do céu + lado da luz na tela */
export function castLight(L, side, extra = {}) {
  return { amb: L.cAmb, lit: L.cLit, shade: L.cShade, rim: L.cRim, side, ...extra };
}
export { lerp, clamp, css };
