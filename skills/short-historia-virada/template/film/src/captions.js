// Legendas: 1-2 palavras, Montserrat 800 76 px, branco com contorno 15 px #120e1a
// e sombra suave, centradas em y=1345. Pop 108% -> 100% em 0.09 s.
import * as THREE from 'three';
import { captionChunks } from './timeline.js';
import { clamp } from './util.js';

export class Captions {
  constructor(W, H) {
    this.c = document.createElement('canvas'); this.c.width = W; this.c.height = H;
    this.ctx = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c);
    this.tex.premultiplyAlpha = true; this.tex.colorSpace = THREE.NoColorSpace;
    this.chunks = captionChunks();
    this.key = '';
  }
  update(t) {
    const ch = this.chunks.find((c) => t >= c.on && t < c.off);
    const pop = ch ? clamp((t - ch.on) / 0.09) : 1;
    const key = ch ? ch.text + '|' + pop.toFixed(2) : '';
    if (key === this.key) return this.tex;
    this.key = key;
    const x = this.ctx, W = this.c.width;
    x.clearRect(0, 0, W, this.c.height);
    if (ch) {
      const s = 1.08 - 0.08 * (1 - Math.pow(1 - pop, 3));
      x.save(); x.translate(W / 2, 1345); x.scale(s, s);
      x.font = '800 76px Montserrat'; x.textAlign = 'center'; x.textBaseline = 'middle';
      const txt = ch.text.toUpperCase();
      x.shadowColor = 'rgba(10,6,20,0.55)'; x.shadowBlur = 22; x.shadowOffsetY = 8;
      x.lineJoin = 'round'; x.miterLimit = 2; x.lineWidth = 15; x.strokeStyle = '#120e1a';
      x.strokeText(txt, 0, 0);
      x.shadowColor = 'transparent';
      x.fillStyle = '#ffffff'; x.fillText(txt, 0, 0);
      x.restore();
    }
    this.tex.needsUpdate = true;
    return this.tex;
  }
}
