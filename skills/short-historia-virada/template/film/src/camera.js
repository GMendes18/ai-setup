// Câmera: lista de planos. Cada plano empurra devagar (ease-out); o intervalo
// entre dois planos é uma viagem (smootherstep + arco). cut:true = corte seco.
import * as THREE from 'three';
import { lerp, lerp3, smootherstep, easeOutCubic, clamp } from './util.js';

/**
 * hold: { t0, t1, from:[x,y,z], to:[x,y,z], look:[x,y,z] | look0/look1, fov:[a,b],
 *         focus:[x,y,z] (default = look), ap: abertura (0 = tudo nítido), cut, arc, name }
 */
export function makeRig(holds) {
  holds.forEach((h, i) => {
    h.look0 = h.look0 ?? h.look; h.look1 = h.look1 ?? h.look ?? h.look0;
    h.fov = h.fov ?? [58, 56];
    h.ap = h.ap ?? 6;
    h.idx = i;
  });
  const holdState = (h, t) => {
    const k = easeOutCubic((t - h.t0) / Math.max(1e-3, h.t1 - h.t0));
    const pos = lerp3(h.from, h.to, k), look = lerp3(h.look0, h.look1, k);
    const fov = lerp(h.fov[0], h.fov[1], k);
    const focus = h.focus ? (typeof h.focus === 'function' ? h.focus(t) : h.focus) : look;
    return { pos, look, fov, focus, ap: h.ap, hold: h, travel: 0 };
  };
  return function camAt(t) {
    if (t <= holds[0].t1) return holdState(holds[0], Math.max(t, holds[0].t0));
    for (let i = 0; i < holds.length; i++) {
      const h = holds[i], n = holds[i + 1];
      if (t >= h.t0 && t <= h.t1) return holdState(h, t);
      if (n && t > h.t1 && t < n.t0) {
        if (n.cut) return holdState(h, t); // segura o plano até o corte (empurrão continua com o ease já no fim)
        const a = holdState(h, h.t1), b = holdState(n, n.t0);
        const u = smootherstep((t - h.t1) / (n.t0 - h.t1));
        const pos = lerp3(a.pos, b.pos, u);
        const arc = n.arc ?? 1.2;
        pos[1] += Math.sin(u * Math.PI) * arc;
        if (n.arcSide) { pos[0] += Math.sin(u * Math.PI) * n.arcSide[0]; pos[2] += Math.sin(u * Math.PI) * n.arcSide[1]; }
        const look = n.lookPath ? n.lookPath(u, a.look, b.look, pos) : lerp3(a.look, b.look, smootherstep(clamp((u - 0.05) / 0.9)));
        const focus = lerp3(a.focus, b.focus, u);
        return { pos, look, fov: lerp(a.fov, b.fov, u), focus, ap: lerp(a.ap, b.ap, u), hold: n, travel: 1, u };
      }
    }
    const last = holds[holds.length - 1];
    return holdState(last, Math.min(t, last.t1 + 2));
  };
}

export function applyCam(cam, s) {
  cam.position.set(...s.pos);
  cam.fov = s.fov; cam.updateProjectionMatrix();
  cam.lookAt(new THREE.Vector3(...s.look));
  cam.updateMatrixWorld();
}
