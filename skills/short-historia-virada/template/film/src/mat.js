// Materiais toon, contornos de tinta e texturas desenhadas em canvas.
import * as THREE from 'three';
import { rng, css } from './util.js';

export const INK = '#2a2230';

// rampa toon suave de 4 degraus: sombras nunca ficam pretas
const ramp = new Uint8Array([168, 206, 236, 255]);
export const GRADIENT = new THREE.DataTexture(ramp, 4, 1, THREE.RedFormat);
GRADIENT.minFilter = GRADIENT.magFilter = THREE.NearestFilter;
GRADIENT.generateMipmaps = false;
GRADIENT.needsUpdate = true;

export const col = (c) => new THREE.Color().setStyle(c, THREE.SRGBColorSpace);

export function toon(color, opts = {}) {
  return new THREE.MeshToonMaterial({ color: col(color), gradientMap: GRADIENT, ...opts });
}

// contorno por empurrão ao longo da normal (formas redondas e instâncias)
const outlineCache = new Map();
export function outlineMat(width = 0.035) {
  if (outlineCache.has(width)) return outlineCache.get(width);
  const m = new THREE.MeshBasicMaterial({ color: col(INK), side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n transformed += normalize(normal) * ${width.toFixed(4)};`);
  };
  m.customProgramCacheKey = () => 'outline' + width;
  outlineCache.set(width, m);
  return m;
}
const shellMat = new THREE.MeshBasicMaterial({ color: col(INK), side: THREE.BackSide });

/** mesh com contorno: caixa usa casca 3,5 cm maior; o resto empurra a normal */
export function inked(geo, mat, { box = null, width = 0.035, shadow = true } = {}) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadow; m.receiveShadow = true;
  g.add(m);
  let shell;
  if (box) shell = new THREE.Mesh(new THREE.BoxGeometry(box[0] + 0.07, box[1] + 0.07, box[2] + 0.07), shellMat);
  else shell = new THREE.Mesh(geo, outlineMat(width));
  shell.castShadow = false;
  g.add(shell);
  g.userData.body = m;
  return g;
}

export function boxI(w, h, d, mat, opts = {}) {
  return inked(new THREE.BoxGeometry(w, h, d), mat, { box: [w, h, d], ...opts });
}

/** instanced com contorno; frustumCulled=false porque as matrizes mudam */
export function instancedInked(geo, mat, count, width = 0.03) {
  const body = new THREE.InstancedMesh(geo, mat, count);
  const ink = new THREE.InstancedMesh(geo, outlineMat(width), count);
  ink.instanceMatrix = body.instanceMatrix;
  body.frustumCulled = ink.frustumCulled = false;
  body.castShadow = true; body.receiveShadow = true;
  const g = new THREE.Group(); g.add(body, ink);
  g.userData.body = body; g.userData.ink = ink;
  return g;
}

// ---------------------------------------------------------------- texturas
function canvasTex(w, h, paint, { repeat = [1, 1], srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  paint(x, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function speckle(x, w, h, r, n, colors, size = [1, 3]) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = colors[(r() * colors.length) | 0];
    const s = size[0] + r() * (size[1] - size[0]);
    x.fillRect(r() * w, r() * h, s, s);
  }
}

export const TEX = {};

export function buildTextures() {
  // chão de terra/cascalho quente
  TEX.dirt = canvasTex(512, 512, (x, w, h) => {
    const r = rng(11);
    x.fillStyle = '#ecc898'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      x.fillStyle = css(r() < 0.5 ? '#dcb084' : '#f6dcae', 0.35);
      x.beginPath(); x.ellipse(r() * w, r() * h, 20 + r() * 60, 10 + r() * 30, r() * 3, 0, 7); x.fill();
    }
    speckle(x, w, h, r, 2600, ['#c49a78', '#f8dcae', '#d0a880', '#a08090', '#fff4d8'], [1, 4]);
  }, { repeat: [60, 60] });

  // estrada batida com sulcos (linhas que guiam o olhar)
  TEX.road = canvasTex(256, 512, (x, w, h) => {
    const r = rng(12);
    x.fillStyle = '#e2b886'; x.fillRect(0, 0, w, h);
    speckle(x, w, h, r, 1600, ['#b98250', '#e8b47c', '#a06a40', '#f2c890'], [1, 4]);
    for (const cx of [0.3, 0.7]) {
      x.strokeStyle = css('#8a5a3a', 0.55); x.lineWidth = 14;
      x.beginPath(); x.moveTo(cx * w, 0); x.lineTo(cx * w, h); x.stroke();
      x.strokeStyle = css('#f6d0a0', 0.4); x.lineWidth = 3;
      x.beginPath(); x.moveTo(cx * w + 9, 0); x.lineTo(cx * w + 9, h); x.stroke();
    }
  }, { repeat: [1, 40] });

  // rocha em estratos (cânion vermelho, sombras roxas vêm da luz)
  TEX.rock = canvasTex(512, 512, (x, w, h) => {
    const r = rng(13);
    const bands = ['#d8845a', '#e4966a', '#cc7456', '#eeae7c', '#bf6a58', '#de8a60', '#f4c08a'];
    let y = 0;
    while (y < h) {
      const bh = 10 + r() * 34;
      x.fillStyle = bands[(r() * bands.length) | 0];
      x.beginPath(); x.moveTo(0, y);
      for (let i = 0; i <= 16; i++) x.lineTo((i / 16) * w, y + Math.sin(i * 1.3 + y) * 3);
      x.lineTo(w, y + bh); x.lineTo(0, y + bh); x.fill();
      x.strokeStyle = css('#5a3a6a', 0.45); x.lineWidth = 2;
      x.beginPath(); x.moveTo(0, y + bh); x.lineTo(w, y + bh); x.stroke();
      y += bh;
    }
    for (let i = 0; i < 70; i++) { // rachaduras
      x.strokeStyle = css('#4a3060', 0.35); x.lineWidth = 1.5;
      let px = r() * w, py = r() * h; x.beginPath(); x.moveTo(px, py);
      for (let k = 0; k < 4; k++) { px += (r() - 0.5) * 30; py += r() * 26; x.lineTo(px, py); }
      x.stroke();
    }
    speckle(x, w, h, r, 1500, ['#f6c08c', '#8a5a7a', '#ffd8a8'], [1, 3]);
  }, { repeat: [3, 2] });

  // lona de tenda
  TEX.cloth = canvasTex(256, 256, (x, w, h) => {
    const r = rng(14);
    x.fillStyle = '#f2dcb0'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 32) { x.fillStyle = css('#d8b888', 0.6); x.fillRect(i, 0, 3, h); }
    x.fillStyle = '#c4504a'; x.fillRect(0, h - 40, w, 22);
    speckle(x, w, h, r, 500, ['#e6cc9c', '#fff2d4'], [1, 2]);
  });

  // tábuas (carroça, mesas, portão)
  TEX.planks = canvasTex(512, 256, (x, w, h) => {
    const r = rng(15);
    const n = 6, ph = h / n;
    for (let i = 0; i < n; i++) {
      x.fillStyle = ['#b06a3c', '#c07a46', '#a45e36'][i % 3]; x.fillRect(0, i * ph, w, ph);
      for (let k = 0; k < 16; k++) {
        x.strokeStyle = css('#7a4228', 0.4); x.lineWidth = 1;
        const yy = i * ph + r() * ph; x.beginPath(); x.moveTo(0, yy); x.bezierCurveTo(w * 0.3, yy + 4, w * 0.6, yy - 4, w, yy); x.stroke();
      }
      x.fillStyle = css(INK, 0.8); x.fillRect(0, i * ph, w, 3);
      for (const px of [24, w - 24]) { x.fillStyle = '#4a3a3a'; x.beginPath(); x.arc(px, i * ph + ph / 2, 4, 0, 7); x.fill(); }
    }
  });

  // pedra em fiadas (pátio, pátio de escola)
  TEX.stone = canvasTex(512, 512, (x, w, h) => {
    const r = rng(16);
    x.fillStyle = '#5a4a62'; x.fillRect(0, 0, w, h);
    const rows = 8, rh = h / rows;
    for (let i = 0; i < rows; i++) {
      let px = (i % 2) * -40;
      while (px < w) {
        const bw = 60 + r() * 50;
        x.fillStyle = ['#b8a8a0', '#c8b6a6', '#a8989a', '#d2c0ae'][(r() * 4) | 0];
        x.fillRect(px + 3, i * rh + 3, bw - 6, rh - 6);
        x.fillStyle = css('#ffffff', 0.12); x.fillRect(px + 3, i * rh + 3, bw - 6, 5);
        px += bw;
      }
    }
    speckle(x, w, h, r, 1200, ['#8a7a80', '#e6d6c6'], [1, 3]);
  }, { repeat: [6, 6] });

  // telhas (telhado do pavilhão)
  TEX.tiles = canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#3a4a8a'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) {
      x.fillStyle = (i + k) % 2 ? '#4a5ca0' : '#42529a';
      x.beginPath(); x.arc(k * 32 + 16 + (i % 2) * 16, i * 32 + 32, 17, Math.PI, 0); x.fill();
      x.strokeStyle = css(INK, 0.7); x.lineWidth = 2; x.stroke();
    }
  }, { repeat: [4, 2] });

  // azulejo verde-azulado da pizzaria
  TEX.teal = canvasTex(256, 256, (x, w, h) => {
    const n = 4, s = w / n;
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
      x.fillStyle = (i + k) % 2 ? '#2aa8a0' : '#32b8ae'; x.fillRect(k * s, i * s, s, s);
      x.fillStyle = css('#ffffff', 0.15); x.fillRect(k * s + 6, i * s + 6, s * 0.5, 6);
    }
    x.strokeStyle = '#e8f0e0'; x.lineWidth = 4;
    for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, h); x.moveTo(0, i * s); x.lineTo(w, i * s); x.stroke(); }
  }, { repeat: [8, 8] });

  // piso xadrez creme/ameixa
  TEX.checker = canvasTex(256, 256, (x, w, h) => {
    const n = 4, s = w / n;
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { x.fillStyle = (i + k) % 2 ? '#f2e2c4' : '#7a4a7a'; x.fillRect(k * s, i * s, s, s); }
  }, { repeat: [10, 10] });

  // casca de árvore
  TEX.bark = canvasTex(256, 512, (x, w, h) => {
    const r = rng(17);
    x.fillStyle = '#6a4434'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      x.strokeStyle = css(r() < 0.5 ? '#4a2c26' : '#8a5a42', 0.8); x.lineWidth = 3 + r() * 6;
      const px = r() * w; x.beginPath(); x.moveTo(px, 0);
      for (let y = 0; y <= h; y += 32) x.lineTo(px + Math.sin(y * 0.03 + i) * 8, y);
      x.stroke();
    }
  }, { repeat: [2, 2] });
}

/** madeira clara exposta + texto a pincel, revelado por k (0..1) */
export function makeCarvingCanvas() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 1024;
  return c;
}

/** placa simples com texto (nenhum logo real) */
export function signTex(text, bg, fg, w = 512, h = 160) {
  return canvasTex(w, h, (x) => {
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.strokeStyle = INK; x.lineWidth = 10; x.strokeRect(5, 5, w - 10, h - 10);
    x.fillStyle = fg; x.font = `800 ${h * 0.55}px Montserrat`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, w / 2, h / 2 + 4);
  });
}

export { canvasTex };
