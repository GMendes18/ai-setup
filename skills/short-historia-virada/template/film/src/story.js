// A direção. Todo tempo aqui vem de T()/TL()/L(): planos, poses, mudanças, luzes e sons.
import * as THREE from 'three';
import { TL, TLE, L, LE, lineWords, duration } from './timeline.js';
import { lookAt } from './looks.js';
import { makeRig, applyCam } from './camera.js';
import { Actor, Crowd, walkFrames, gallopFrames, castLight } from './cast.js';
import { keyed } from './rig.js';
import { clamp, lerp, lerp3, smoothstep, hash, win } from './util.js';
import { flameMaterial } from './world.js';
import { toon, inked } from './mat.js';

export function buildStory({ scene, world, camera }) {
  const G = world.groundY;
  const END = duration() + 0.7;
  const S1 = world.sites[0], S2 = world.sites[1], S3 = world.sites[2];
  const EV = [];
  const ev = (t, name, gain = 0) => EV.push({ t: +t.toFixed(3), name, gain });

  // ================================================================ adereços extras
  const boulder = inked(new THREE.DodecahedronGeometry(1.25, 0).scale(1.3, 0.8, 1.1), toon('#b8584a'), { width: 0.04 });
  const BX = 37, BZ = 9;
  boulder.position.set(BX, G(BX, BZ) + 0.55, BZ); scene.add(boulder);
  const potGeo = new THREE.LatheGeometry([[0, 0], [0.26, 0.02], [0.32, 0.18], [0.28, 0.36], [0.3, 0.38]].map(([x, y]) => new THREE.Vector2(x, y)), 12);
  S3.pits.slice(0).sort((a, b) => Math.hypot(a.x - 10, a.z + 84) - Math.hypot(b.x - 10, b.z + 84)).slice(0, 7).forEach((p) => {
    const pot = inked(potGeo, toon('#3a3048'), { width: 0.02 }); pot.position.set(p.x, p.y + 0.42, p.z); scene.add(pot);
    for (let k = 0; k < 3; k++) {
      const leg = inked(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 4), toon('#5a3a2a'), { width: 0.012 });
      const a = (k / 3) * Math.PI * 2; leg.position.set(p.x + Math.cos(a) * 0.32, p.y + 0.55, p.z + Math.sin(a) * 0.32);
      leg.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3); scene.add(leg);
    }
  });
  // chama da tocha (uma instância do shader de fogo)
  const torchFlame = (() => {
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
    const aFire = new Float32Array([0, 0, 0, 0.37]), aY = new Float32Array([0]);
    g.setAttribute('aFire', new THREE.InstancedBufferAttribute(aFire, 4)); g.setAttribute('aY', new THREE.InstancedBufferAttribute(aY, 1));
    g.instanceCount = 1;
    const m = flameMaterial(); world.flameMats.push(m);
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 8; scene.add(mesh);
    return { set(p, s) { aFire[0] = p.x; aFire[1] = p.z; aFire[2] = s; aY[0] = p.y; g.attributes.aFire.needsUpdate = true; g.attributes.aY.needsUpdate = true; } };
  })();

  // ================================================================ elenco
  const hero = new Actor(scene, 'hero');
  const mocker = new Actor(scene, 'mocker', { scale: 1.05 });
  const mockerH = new Actor(scene, 'mocker', { horse: 'bay', scale: 1.05 });
  const lonelyHorse = new Actor(scene, null, { horse: 'bay', scale: 1.05 });
  const cartHorse = new Actor(scene, null, { horse: 'cart' });
  const heroY = new Actor(scene, 'heroYoung', { scale: 0.92 });
  const mockY = new Actor(scene, 'mockerYoung', { scale: 0.95 });
  const peel1 = new Actor(scene, 'soldier'), peel2 = new Actor(scene, 'soldier');
  const sad = new Actor(scene, 'enemy');
  const squeeze = [0, 1, 2, 3].map(() => new Actor(scene, 'soldier'));
  const diner1 = new Actor(scene, 'diner1'), diner2 = new Actor(scene, 'diner2'), waiter = new Actor(scene, 'waiter');

  const marchers = new Crowd(scene, walkFrames('soldier', 8, { propR: 'spear', propRAngle: 0.15 }), 300, { fps: 9, cycle: 8, bob: 0.015 });
  const sitFrames = [
    { look: 'soldier', pose: { seated: 1, armR: [1.1, 0.9], armL: [0.6, 0.8], mouth: 'grin' } },
    { look: 'soldier', pose: { seated: 1, armR: [0.4, 0.5], armL: [0.9, 1.0], facing: -1, mouth: 'smile' } },
    { look: 'archer', pose: { seated: 1, armR: [1.3, 1.2], armL: [0.3, 0.4], mouth: 'open', mouthOpen: 0.4 } },
    { look: 'soldier', pose: { seated: 1, armR: [0.2, 0.3], armL: [0.2, 0.3], facing: -1, eyes: 'laugh', mouth: 'laugh' } },
  ];
  const sitters = new Crowd(scene, sitFrames, 160, { cycle: 1 });
  const riders = new Crowd(scene, gallopFrames('enemy', 'grey', 8, { propR: 'spear', propRAngle: 0.9 }), 14, { box: [760, 720], fps: 10, cycle: 8, scale: 1.05 });
  const enemyFrames = [
    { look: 'enemy', pose: { armR: [0.1, 0.2], armL: [0.1, 0.2], propR: 'spear', mouth: 'flat' } },
    { look: 'enemy', pose: { armR: [0.2, 0.3], armL: [0.1, 0.2], propR: 'spear', facing: -1, mouth: 'frown' } },
    { look: 'enemy', pose: { armR: [2.6, 0.2], armL: [2.5, 0.2], propR: 'spear', mouth: 'laugh', eyes: 'laugh' } },
    { look: 'enemy', pose: { armR: [2.4, 0.4], armL: [2.7, 0.1], facing: -1, mouth: 'grin', eyes: 'laugh' } },
    { look: 'enemy', pose: { armR: [0.4, 0.4], armL: [0.1, 0.1], propR: 'spear', mouth: 'wavy', brows: -1, sweat: 1 } },
    { look: 'enemy', pose: { armR: [0.1, 0.1], armL: [0.2, 0.3], facing: -1, mouth: 'o', brows: -1 } },
  ];
  const foot = new Crowd(scene, enemyFrames, 70, { cycle: 1 });
  const archFrames = [
    { look: 'archer', pose: { crouch: 1, armR: [0.6, 0.6], armL: [0.4, 0.5], eyes: 'dot', mouth: 'flat', propR: 'crossbow', propRAngle: -0.4 } },
    { look: 'archer', pose: { crouch: 0.4, lean: 0.25, armR: [1.45, 0.05], armL: [1.4, 0.15], eyes: 'dot', brows: 1, mouth: 'flat', propR: 'crossbow', propRAngle: -1.6 } },
  ];
  const archers = new Crowd(scene, archFrames, 120, { cycle: 1 });

  // ================================================================ tempos-chave (todos de palavras)
  const tCut1 = L(2) - 0.08;                  // pátio
  const tCrane0 = TLE(2, 'out') - 0.05, tCrane1 = L(3) + 0.72;
  const tCut2 = L(7) - 0.03;                  // dia seguinte
  const tCut3 = L(11) - 0.08;                 // jantar
  const tCut4 = L(12) - 0.07;                 // pizzaria
  const tCut5 = L(13) - 0.12;                 // fogueira lotada
  const tTorch = TL(15, 'lights') + 0.12;
  const tFire = TL(16, 'so') - 0.15;          // flechas soltas
  ev(tCut1, 'cut'); ev(tCut2, 'cut'); ev(tCut3, 'cut'); ev(tCut4, 'cut_soft'); ev(tCut5, 'cut'); ev(TL(13, 'and') - 0.05, 'cut');

  // carroça na coluna
  const cartZ = (t) => -104 - 1.25 * (t - L(3));
  // cavaleiros
  const rideZ8 = (t) => -104 - 9.5 * (t - TL(8, 'leaves'));
  const rideZ13 = (t) => -286 - 8 * (t - TL(13, 'and'));
  const tArrive = TL(14, 'finds');
  const rideZ14 = (t) => lerp(-342, -365.4, smoothstep(TL(14, 'That') - 0.4, tArrive, t));

  // ================================================================ céu
  const LOOKKEYS = [
    [0, 'night'],
    [tCut1, 'dusk', 0],
    [tCrane1, 'day', 1.1],
    [TL(4, 'every'), 'dawn', 0.7],
    [TL(6, 'general') + 0.4, 'night', 0.6],
    [tCut2, 'dawn', 0],
    [TL(8, 'leaves') + 0.3, 'day', 0.6],
    [TL(10, 'peels') + 0.2, 'canyon', 0.8],
    [tCut3, 'night', 0],
    [tCut4, 'interior', 0],
    [tCut5, 'night', 0],
    [TL(13, 'and') - 0.05, 'canyonNight', 0],
  ];

  // ================================================================ câmera
  const pitNear = (site, x, z) => site.pits.slice().sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
  const P6 = pitNear(S3, 7.5, -88);              // fogueira do herói
  const P13 = pitNear(S3, 12.5, -84);            // fogueira lotada
  const M4 = { x: 10.6, z: 7.4 };                // zombador contando no acampamento 1
  const M7 = { x: 7.9, z: -40 };                 // zombador no acampamento 2
  const M9 = { x: 9.6, z: -84.8 };               // zombador no acampamento 3
  const TREE = world.tree;
  const MT = { x: 1.75, z: -366.9 };             // zombador junto à árvore
  const CART10 = { x: 0.9, z: -369.6 };
  S1.orderFrom(6.2, 12.6); S3.orderFrom(6.5, -80.5);
  const head = (p, h = 1.22) => [p.x, G(p.x, p.z) + h, p.z];

  const holds = [
    // 1 gancho: fogueiras apagando
    { name: 'hook', t0: 0, t1: TL(1, 'and') - 0.05, from: [4.2, 0.95, 21.5], to: [4.6, 0.9, 18.6], look0: [13, 0.2, 2], look1: [13.5, 0.25, 1.5], fov: [62, 60], ap: 4, focus: [10, 0.5, 8] },
    // 1b o inimigo rindo na pedra
    { name: 'hookMocker', t0: TL(1, 'enemy') + 0.3, t1: tCut1, from: [BX - 3.4, G(BX, BZ) + 1.45, BZ + 3.9], to: [BX - 2.7, G(BX, BZ) + 1.55, BZ + 3.0], look: [BX, G(BX, BZ) + 1.95, BZ], fov: [56, 54], ap: 8, arc: 2.5, focus: [BX, G(BX, BZ) + 2.2, BZ] },
    // 2 pátio da lembrança (corte)
    { name: 'court', cut: true, t0: tCut1, t1: tCrane0, from: [600.65, 0.82, 3.1], to: [600.35, 0.88, 1.35], look0: [600.1, 1.0, -4], look1: [600.15, 1.05, -4.2], fov: [56, 53], ap: 6, focus: [599.6, 0.9, -3.4] },
    // 3 coluna (grua pelo céu)
    { name: 'column', t0: tCrane1, t1: LE(3) - 0.15, from: [4.7, 0.72, cartZ(tCrane1) - 4.4], to: [4.0, 0.75, cartZ(LE(3)) - 3.2], look0: [0.2, 1.45, cartZ(tCrane1) + 0.3], look1: [0.2, 1.5, cartZ(LE(3)) + 0.3], fov: [60, 58], ap: 5,
      arc: 150, focus: (t) => [0, 1.3, cartZ(t) + 0.4],
      lookPath: (u, a, b, pos) => { const sky = [pos[0] - 120, pos[1] + 40, pos[2] - 40]; return u < 0.5 ? lerp3(a, sky, smoothstep(0.0, 0.4, u)) : lerp3(sky, b, smoothstep(0.55, 0.95, u)); } },
    // 4 macro: covas contadas
    { name: 'countMacro', t0: TL(4, 'every') + 0.05, t1: TL(4, 'a') + 0.05, from: [8.2, 0.95, 12.6], to: [8.55, 0.85, 11.4], look0: [10.2, 0.35, 7.6], look1: [10.4, 0.4, 7.3], fov: [58, 56], ap: 9, arc: 16, focus: [10.0, 0.4, 8.2] },
    // 4b acampamento 2: metade
    { name: 'site2', t0: TL(4, 'fifty') + 0.05, t1: TL(5, 'His') - 0.22, from: [5.0, 0.78, -35.4], to: [5.5, 0.82, -36.5], look: head(M7, 1.0), fov: [60, 58], ap: 6, arc: 2.5, focus: head(M7, 1.1) },
    // 5 close do zombador
    { name: 'mockerCU', t0: TL(5, 'His') + 0.08, t1: LE(5) + 0.12, from: [7.0, 1.02, -38.95], to: [7.15, 1.04, -39.2], look: head(M7, 1.27), fov: [60, 59], ap: 10, arc: 0.1, focus: head(M7, 1.25) },
    // 6 herói à noite
    { name: 'heroFire', t0: TL(6, 'general') + 0.6, t1: tCut2, from: [P6.x - 4.6, 0.62, P6.z + 4.4], to: [P6.x - 4.0, 0.64, P6.z + 3.3], look0: [P6.x - 2.6, 1.3, P6.z - 0.2], look1: [P6.x - 2.7, 1.35, P6.z - 0.3], fov: [56, 54], ap: 7, arc: 6, focus: [P6.x - 2.7, 1.3, P6.z - 0.2] },
    // 7 macro das covas ralas (corte)
    { name: 'sparse', cut: true, t0: tCut2, t1: TL(7, 'Half') - 0.32, from: [7.6, 1.0, -80.6], to: [7.9, 0.9, -81.6], look0: [9.4, 0.35, -85.0], look1: [9.5, 0.4, -85.3], fov: [58, 56], ap: 9, focus: [9.4, 0.4, -84.6] },
    // 7b ele aponta: "vamos pegar o resto"
    { name: 'catch', t0: TL(7, 'Half') - 0.02, t1: LE(7) - 0.1, from: [7.3, 0.8, -80.4], to: [7.6, 0.84, -81.4], look: head(M9, 1.05), fov: [60, 58], ap: 6, arc: 0.4, focus: head(M9, 1.1) },
    // 8 cavaleiros passam pela lente
    { name: 'riders', t0: TL(8, 'leaves') + 0.25, t1: TL(8, 'fastest') + 0.25, from: [2.7, 0.5, -129.8], to: [2.4, 0.52, -128.7], look0: [0.2, 1.2, -110], look1: [0.0, 1.3, -114], fov: [62, 60], ap: 4, arc: 3, focus: (t) => [0, 1.2, Math.min(-112, rideZ8(t))] },
    // 9 soldado a pé abandonado
    { name: 'dad', t0: TL(9, 'like') + 0.05, t1: LE(9) - 0.12, from: [4.9, 0.74, -120.0], to: [4.6, 0.78, -118.8], look: [3.7, 1.2, -115.3], fov: [58, 56], ap: 8, arc: 0.8, arcSide: [2.0, 0], focus: [3.7, 1.2, -115.3] },
    // 10 árvore: casca saindo
    { name: 'tree', t0: TL(10, 'peels') + 0.12, t1: TL(10, 'big') - 0.05, from: [-2.2, 0.6, -361.0], to: [-1.7, 0.63, -362.2], look: [2.4, 1.6, -368.0], fov: [60, 58], ap: 5, arc: 28, focus: [2.4, 1.6, -368] },
    // 10b macro: casca + escrita
    { name: 'writeMacro', t0: TL(10, 'tree') + 0.1, t1: TL(10, 'hides') + 0.2, from: [1.15, 1.7, -367.15], to: [1.4, 1.68, -367.55], look0: [2.42, 1.62, -367.95], look1: [2.42, 1.62, -368.0], fov: [56, 55], ap: 9, arc: 0.2, focus: [2.42, 1.62, -368] },
    // 10c sobe pelo paredão: arqueiros escondidos
    { name: 'archersHide', t0: TL(10, 'archers') - 0.05, t1: tCut3, from: [-1.4, 11.7, -353.6], to: [-1.9, 12.4, -354.6], look: [-5.6, 11.6, -361], fov: [60, 58], ap: 5, arc: 1, focus: [-5.6, 11.8, -359.5] },
    // 11 jantar (corte)
    { name: 'dinner', cut: true, t0: tCut3, t1: tCut4, from: [P13.x - 3.0, 3.6, P13.z + 9.5], to: [P13.x - 2.6, 2.0, P13.z + 6.4], look0: [P13.x + 1.0, 0.4, P13.z - 2], look1: [P13.x + 0.8, 0.6, P13.z - 1.5], fov: [60, 58], ap: 3, focus: [P13.x, 0.6, P13.z] },
    // 12 pizzaria (corte)
    { name: 'pizza', cut: true, t0: tCut4, t1: tCut5, from: [-599.85, 1.8, 4.7], to: [-599.95, 1.62, 3.7], look0: [-600.1, 0.55, -1.9], look1: [-600.1, 0.6, -2.1], fov: [62, 60], ap: 3, focus: [-600, 0.9, -1] },
    // 13 ninguém tinha saído (corte)
    { name: 'squeezed', cut: true, t0: tCut5, t1: TL(13, 'and') - 0.05, from: [P13.x - 2.9, 0.58, P13.z + 3.2], to: [P13.x - 2.5, 0.6, P13.z + 2.5], look: [P13.x - 0.2, 0.85, P13.z + 0.1], fov: [58, 56], ap: 8, focus: [P13.x - 0.4, 0.85, P13.z + 0.4] },
    // 13b o grupinho de cavaleiros no cânion enorme
    { name: 'fewRiders', cut: true, t0: TL(13, 'and') - 0.05, t1: LE(13) - 0.05, from: [-3.6, 6.8, -273.5], to: [-3.4, 6.3, -276.5], look0: [0.4, 0.4, -291], look1: [0.4, 0.5, -299], fov: [58, 54], ap: 2, focus: (t) => [0, 1, rideZ13(t) + 6] },
    // 14 chega ao desfiladeiro
    { name: 'pass', t0: L(14) + 0.35, t1: TLE(14, 'it') - 0.05, from: [-3.3, 0.9, -373.6], to: [-2.9, 0.95, -372.5], look0: [0.4, 1.7, -355], look1: [1.0, 1.5, -364], fov: [60, 56], ap: 5, arc: 6, focus: (t) => [0.8, 1.3, Math.min(-352, rideZ14(t))] },
    // 15 escuro demais: acende a tocha
    { name: 'torchLight', t0: L(15) + 0.25, t1: TL(15, 'it') - 0.2, from: [-0.2, 1.05, -363.7], to: [0.15, 1.08, -364.5], look: [MT.x + 0.2, 1.45, MT.z - 0.3], fov: [56, 54], ap: 8, arc: 0.4, focus: [MT.x, 1.4, MT.z] },
    // 15b macro: a escrita à luz da tocha
    { name: 'readMacro', t0: TL(15, 'says') + 0.02, t1: LE(15) + 0.05, from: [1.2, 1.72, -367.45], to: [1.42, 1.7, -367.75], look: [2.42, 1.6, -368.0], fov: [54, 53], ap: 9, arc: 0.15, focus: [2.42, 1.6, -368] },
    // 16 arqueiros miram
    { name: 'archersAim', t0: TL(16, 'archers') + 0.15, t1: TL(16, 'light') + 0.2, from: [-1.3, 11.5, -353.8], to: [-1.8, 12.3, -354.8], look: [-5.6, 11.6, -361], fov: [60, 58], ap: 5, arc: 2, arcSide: [-3.8, 3.2], focus: [-5.6, 11.8, -359.5] },
    // 16b espetáculo: as flechas vêm para a lente
    { name: 'finale', t0: TL(16, 'torch') - 0.05, t1: END, from: [0.2, 0.85, -371.6], to: [0.95, 1.3, -369.0], look0: [MT.x, 1.45, MT.z], look1: [MT.x + 0.25, 1.85, MT.z + 0.2], fov: [62, 52], ap: 6, arc: 1.5, focus: (t) => [MT.x, 1.5, MT.z] },
  ];
  const camAt = makeRig(holds);
  window.__holds = holds.map((h) => ({ name: h.name, t0: h.t0, t1: h.t1 }));
  // sons de viagem: whoosh no início de cada viagem
  for (let i = 1; i < holds.length; i++) if (!holds[i].cut) ev(holds[i - 1].t1, holds[i].arc > 10 ? 'whoosh_big' : 'whoosh');

  // ================================================================ poses (pose-to-pose)
  const lw = (n) => lineWords(n);
  const talkOf = (line, t) => { // boca acompanha as palavras da linha
    for (const w of lw(line)) if (t >= w.s && t <= w.e) return 0.25 + 0.55 * Math.sin(((t - w.s) / Math.max(0.05, w.e - w.s)) * Math.PI);
    return 0;
  };
  const K = {
    mockerHook: [
      { t: 0, eyes: 'smug', mouth: 'smirk', armR: [0.3, 1.6], armL: [0.3, 1.6], lean: -0.05, turn: 0.4 },
      { t: TL(1, 'couldn\'t'), eyes: 'laugh', mouth: 'laugh', lean: -0.22, armR: [0.5, 2.0], armL: [0.6, 2.1], squash: 0.95 },
      { t: TL(1, 'laughing'), lean: 0.18, squash: 1.06, armR: [1.8, 0.3], armL: [0.2, 1.8] },
    ],
    young: [
      { t: 0, eyes: 'dot', mouth: 'smile', seated: 1, armR: [1.2, 0.9], propR: 'brush', propRAngle: 0.6, armL: [0.8, 1.0], turn: 0.3, pupil: [0.2, 0.6] },
      { t: TL(2, 'kneecaps'), eyes: 'shock', mouth: 'o', armR: [0.9, 0.6], sweat: 1, pupil: [0.8, -0.2], lean: -0.1 },
    ],
    mockY: [
      { t: 0, eyes: 'dot', brows: 1, mouth: 'frown', armR: [0.5, 2.2], armL: [0.5, 2.2], facing: -1, turn: 0.45 },
      { t: TL(2, 'jealous'), brows: 1.6, mouth: 'wavy', lean: -0.08 },
      { t: TL(2, 'classmate'), eyes: 'smug', mouth: 'smirk', armR: [1.6, 0.0], lean: 0.12 },
    ],
    heroCart: [
      { t: 0, seated: 1, blanket: 1, eyes: 'dot', brows: 0.4, mouth: 'smile', armR: [0.9, 1.0], armL: [0.7, 1.1], turn: 0.25, facing: -1 },
      { t: TL(3, 'leading'), armR: [1.9, 0.25], mouth: 'smirk', eyes: 'smug', turn: 0.5 },
    ],
    count: [
      { t: 0, crouch: 1, eyes: 'dot', mouth: 'open', armR: [1.25, 0.1], armL: [0.6, 1.4], turn: 0.3, pupil: [0.6, 0.8] },
      { t: TL(4, 'pits'), armR: [1.0, 0.0], mouth: 'smirk' },
      { t: TL(4, 'behind'), armR: [1.35, 0.15], mouth: 'open', eyes: 'smug' },
    ],
    site2: [
      { t: 0, eyes: 'smug', mouth: 'smirk', armR: [0.5, 1.9], armL: [0.5, 1.9], turn: 0.55, brows: 0.6 },
      { t: TL(4, 'laughs') - 0.05, eyes: 'laugh', mouth: 'laugh', lean: -0.18, armR: [0.4, 2.1], squash: 0.96 },
    ],
    cu: [
      { t: 0, eyes: 'laugh', mouth: 'laugh', lean: 0.2, armR: [1.6, 0.3], armL: [0.4, 1.9], turn: 0.25, tilt: 0.06 },
      { t: TL(5, 'run'), eyes: 'smug', mouth: 'grin', lean: 0.32, armR: [2.0, -0.2], brows: 0.8 },
      { t: TL(5, 'ever'), eyes: 'laugh', mouth: 'laugh', lean: 0.12, squash: 0.94, tilt: -0.1 },
    ],
    heroFire: [
      { t: 0, seated: 1, blanket: 1, eyes: 'dot', mouth: 'flat', armR: [0.7, 1.0], armL: [0.6, 1.1], turn: 0.35, facing: 1 },
      { t: TL(6, 'smiles'), eyes: 'smug', mouth: 'smirk', brows: 0.7, tilt: 0.08 },
      { t: TL(6, 'Fewer') - 0.05, armR: [1.7, -0.5], mouth: 'smile' },
      { t: TL(6, 'tomorrow') + 0.15, armR: [1.2, -0.2] },
    ],
    sparse: [
      { t: 0, crouch: 1, eyes: 'dot', mouth: 'open', armR: [1.3, 0.1], armL: [0.7, 1.3], turn: 0.35, pupil: [0.6, 0.8] },
      { t: TL(7, 'thousand'), eyes: 'shock', mouth: 'grin' },
    ],
    catch: [
      { t: 0, eyes: 'smug', mouth: 'grin', armR: [2.3, 0.2], armL: [0.4, 1.8], turn: 0.4, brows: 1, lean: 0.1 },
      { t: TL(7, 'let\'s'), armR: [2.7, 0.0], lean: 0.28, mouth: 'laugh', eyes: 'laugh' },
    ],
    ride: [{ t: 0, eyes: 'smug', mouth: 'grin', armR: [1.5, -0.2], armL: [1.0, 0.6], lean: 0.35, brows: 1 }],
    sad: [
      { t: 0, eyes: 'dot', mouth: 'wavy', brows: -1, armR: [2.4, 0.4], armL: [0.1, 0.1], propL: 'spear', turn: 0.3, sweat: 0.6 },
      { t: TL(9, 'forgets'), armR: [2.7, -0.4], brows: -1.4, eyes: 'shock', mouth: 'o', sweat: 1 },
      { t: TL(9, 'gas'), armR: [2.4, 0.5], eyes: 'dot', mouth: 'wavy', lean: -0.06 },
    ],
    heroTree: [
      { t: 0, seated: 1, blanket: 1, eyes: 'smug', mouth: 'smirk', armR: [1.7, 0.1], armL: [0.6, 1.1], turn: 0.4, facing: 1 },
      { t: TL(10, 'writes') - 0.1, armR: [1.9, -0.3], propR: 'brush', propRAngle: 1.2, eyes: 'dot', mouth: 'flat' },
    ],
    peel: [
      { t: 0, armR: [1.9, 0.5], armL: [1.6, 0.8], propR: 'stick', propRAngle: 1.3, eyes: 'dot', mouth: 'flat', turn: 0.2 },
      { t: TL(10, 'bark'), armR: [1.3, 0.9], lean: 0.12 },
      { t: TL(10, 'one'), armR: [2.1, 0.3], lean: 0.0 },
      { t: TL(10, 'tree'), armR: [1.4, 0.8], lean: 0.12 },
    ],
    squeeze: [
      { t: 0, seated: 1, eyes: 'dot', mouth: 'grin', armR: [0.4, 0.3], armL: [0.4, 0.3], squash: 0.94, turn: 0.2 },
      { t: TL(13, 'nobody'), eyes: 'laugh', mouth: 'laugh', squash: 0.9 },
    ],
    waiter: [
      { t: 0, eyes: 'dot', mouth: 'flat', armR: [0.2, 1.2], armL: [0.8, 1.6], lean: -0.12, brows: -0.4, turn: 0.4 },
      { t: TL(12, 'think'), armR: [1.9, 1.4], armL: [1.9, 1.4], eyes: 'closed', mouth: 'wavy', lean: 0.0 },
    ],
    dinerA: [{ t: 0, seated: 1, eyes: 'laugh', mouth: 'open', armR: [1.4, 1.0], armL: [0.8, 0.9], turn: 0.3, facing: 1 }],
    dinerB: [{ t: 0, seated: 1, eyes: 'dot', mouth: 'smile', armR: [1.1, 1.2], armL: [0.5, 0.6], turn: 0.3, facing: -1 }],
    passRide: [{ t: 0, eyes: 'dot', mouth: 'open', armR: [1.2, 0.4], armL: [1.0, 0.6], lean: 0.18, brows: -0.2, sweat: 0.6 }],
    atTree: [
      { t: 0, eyes: 'dot', mouth: 'flat', brows: -0.6, armR: [0.6, 0.5], armL: [0.3, 0.3], turn: 0.55, lean: 0.12, pupil: [1, -0.2] },
      { t: TL(15, 'read') - 0.05, eyes: 'smug', brows: 1.2, lean: 0.22, mouth: 'wavy' },
      { t: tTorch - 0.15, armR: [2.2, 0.25], propR: 'torch', propRAngle: -0.2, eyes: 'dot', mouth: 'smile', lean: 0.1 },
      { t: TL(15, 'die'), eyes: 'shock', mouth: 'o', brows: -1, sweat: 0.8, lean: -0.12 },
      { t: TL(16, 'first') , eyes: 'shock', mouth: 'open', mouthOpen: 0.8, pupil: [0, -1], tilt: -0.12, sweat: 1 },
      { t: TL(16, 'signal'), eyes: 'shock', mouth: 'open', mouthOpen: 1, lean: -0.25, squash: 0.92, armL: [2.4, 0.2] },
    ],
  };
  ev(TL(1, 'couldn\'t'), 'laugh_evil'); ev(TL(2, 'taken') + 0.05, 'gate_slam', 2); ev(TL(4, 'laughs'), 'laugh_evil');
  ev(TL(5, 'ever'), 'laugh_evil'); ev(TL(6, 'Fewer'), 'pop'); ev(TL(7, 'let\'s'), 'crowd_cheer'); ev(TL(8, 'races') - 0.6, 'gallop');
  ev(TL(9, 'forgets'), 'sad_trombone', -6); ev(TL(10, 'peels'), 'bark_rip'); ev(TL(10, 'writes'), 'brush'); ev(TL(10, 'archers'), 'reveal');
  ev(TL(11, 'see'), 'ding', 2); ev(TL(13, 'nobody'), 'pop'); ev(L(14) + 0.3, 'gallop'); ev(tTorch - 0.05, 'torch_ignite', 2);
  ev(TL(15, 'die'), 'freeze_hit'); ev(TL(16, 'shoot'), 'crossbow_ready'); ev(tFire, 'arrows_volley', 3); ev(TL(16, 'signal') + 0.1, 'impact_big', 4);

  // ================================================================ quadro
  const tmp = new THREE.Vector3(), camRight = new THREE.Vector3();
  const sunDir = (L) => { const el = THREE.MathUtils.degToRad(L.sunElev), az = THREE.MathUtils.degToRad(L.sunAzim); return [Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el)]; };
  const sideFrom = (dx, dz) => { camRight.setFromMatrixColumn(camera.matrixWorld, 0); const l = Math.hypot(dx, dz) || 1; return clamp(((dx * camRight.x + dz * camRight.z) / l) * 1.5, -1, 1); };
  const at = (x, z, dy = 0) => ({ x, y: G(x, z) + dy, z, groundY: G(x, z) });
  const faceTo = (from, to) => { // +1 se o alvo está à direita na tela
    camRight.setFromMatrixColumn(camera.matrixWorld, 0);
    return (to.x - from.x) * camRight.x + (to.z - from.z) * camRight.z >= 0 ? 1 : -1;
  };

  function frame(t) {
    const look = lookAt(LOOKKEYS, t);
    const cs = camAt(t);
    applyCam(camera, cs);
    const night = look.stars > 0.6;
    const [sx, sz] = sunDir(look);
    const sunSide = sideFrom(sx, sz);
    const light = (side = sunSide, extra) => castLight(look, side, extra);
    const fireSide = (p, f) => sideFrom(f.x - p.x, f.z - p.z);
    const inT = (a, b) => t >= a && t < b;
    const ctx = {};

    // ---------- acampamentos
    const hookK = clamp(win(t, TL(1, 'lit'), TL(1, 'laughing')) * 0.78);
    S1.update(t, hookK, win(t, TL(4, 'every') + 0.3, TL(4, 'a')) * 0.55, t < tCut1, camera.quaternion);
    S2.update(t, 0, 0, false, camera.quaternion);
    const s3occ = inT(TL(6, 'general'), tCut2) || t >= tCut3;
    S3.update(t, 0, win(t, tCut2 + 0.15, TL(7, 'thousand') + 0.2) * 0.85, s3occ, camera.quaternion);

    // ---------- pátio e pizzaria
    world.courtyard.setGate(1 - smoothstep(TL(2, 'taken') - 0.08, TL(2, 'taken') + 0.12, t));
    world.courtyard.lamp.intensity = inT(tCut1, tCrane1) ? 14 : 0;
    world.pizza.lamps.forEach((l) => { l.intensity = inT(tCut4, tCut5) ? 16 : 0; });

    // ---------- árvore
    const torchOn = t >= tTorch ? smoothstep(tTorch, tTorch + 0.25, t) : 0;
    TREE.set(smoothstep(TL(10, 'peels'), TL(10, 'pass'), t), smoothstep(TL(10, 'writes') - 0.1, TL(10, 'hides') - 0.05, t), torchOn);

    // ---------- carroça
    const cart = world.cart;
    if (t < tCut2 + 0.5 && t > tCut1) { // coluna e fogueira
      if (t < TL(4, 'every')) { cart.position.set(0, G(0, cartZ(t)), cartZ(t)); cart.rotation.y = 0; }
      else { cart.position.set(P6.x - 2.7, G(P6.x - 2.7, P6.z), P6.z - 0.6); cart.rotation.y = 0.4 + Math.PI; }
    } else if (t < tCut3) { cart.position.set(CART10.x, G(CART10.x, CART10.z), CART10.z); cart.rotation.y = 0; }
    else cart.position.set(0, -60, 0);
    const cartTop = (dz = -0.78) => at(cart.position.x + Math.sin(cart.rotation.y) * dz, cart.position.z + Math.cos(cart.rotation.y) * dz, 0.93);

    // ---------- ATORES
    // herói
    if (inT(tCrane0, TL(4, 'every'))) hero.update(camera, t, { pose: keyed(K.heroCart, t), at: cartTop(), light: light(), seed: 3 });
    else if (inT(TL(6, 'general') - 0.2, tCut2)) hero.update(camera, t, { pose: { ...keyed(K.heroFire, t), facing: faceTo(cartTop(), P6) }, at: cartTop(), light: light(fireSide(cartTop(), P6), { lit: [1, 0.72, 0.45] }), seed: 3 });
    else if (inT(TL(10, 'peels') - 0.8, tCut3)) hero.update(camera, t, { pose: { ...keyed(K.heroTree, t), facing: faceTo(cartTop(), { x: TREE.x, z: TREE.z }) }, at: cartTop(), light: light(), seed: 3 });
    else hero.update(camera, t, { show: false, pose: {}, at: { x: 0, y: -50, z: 0 }, light: light() });
    // cavalo da carroça (na coluna)
    if (inT(tCrane0, TL(4, 'every'))) {
      const z = cartZ(t) - 2.6;
      cartHorse.update(camera, t, { pose: { facing: faceTo({ x: 0, z: z + 1 }, { x: 0, z: z - 5 }) }, at: at(0.05, z), light: light(), horsePhase: t * 0.9, horseSpeed: 0.35 });
    } else cartHorse.update(camera, t, { show: false, pose: {}, at: { x: 0, y: -50, z: 0 }, light: light() });

    // zombador a pé
    let mp = null, mpose = null;
    if (t < tCut1) { mp = at(BX, BZ, 1.0); mp.groundY = mp.y; mpose = keyed(K.mockerHook, t); mpose.facing = -1; }
    else if (inT(TL(4, 'every') - 0.2, TL(4, 'then'))) { mp = at(M4.x, M4.z); mpose = keyed(K.count, t); mpose.facing = faceTo(mp, { x: 7, z: 5 }); }
    else if (inT(TL(4, 'then'), TL(5, 'His') - 0.1)) { mp = at(M7.x, M7.z); mpose = keyed(K.site2, t); mpose.facing = -1; }
    else if (inT(TL(5, 'His') - 0.1, TL(6, 'general') + 0.3)) { mp = at(M7.x, M7.z); mpose = { ...keyed(K.cu, t), talk: talkOf(5, t) }; mpose.facing = -1; }
    else if (inT(tCut2, TL(7, 'Half') - 0.2)) { mp = at(M9.x, M9.z); mpose = keyed(K.sparse, t); mpose.facing = faceTo(mp, { x: 8, z: -86 }); }
    else if (inT(TL(7, 'Half') - 0.2, TL(8, 'leaves'))) { mp = at(M9.x, M9.z); mpose = { ...keyed(K.catch, t), talk: talkOf(7, t) * (t > TL(7, 'Half') ? 1 : 0) }; mpose.facing = 1; }
    else if (t >= TL(15, 'too') - 0.6) { mp = at(MT.x, MT.z); mpose = keyed(K.atTree, t); mpose.facing = faceTo(mp, { x: TREE.x, z: TREE.z }); }
    const anchorsM = mp ? mocker.update(camera, t, { pose: mpose, at: mp, light: torchOn > 0 && t > tTorch ? light(sideFrom(0.5, 0), { lit: [1, 0.66, 0.36], rim: [1, 0.6, 0.3], rimK: 1.3 }) : light(), seed: 7 })
      : mocker.update(camera, t, { show: false, pose: {}, at: { x: 0, y: -50, z: 0 }, light: light() });

    // zombador a cavalo
    let hp = null;
    if (inT(TL(8, 'leaves') - 0.3, TL(9, 'like'))) hp = { z: rideZ8(t), x: 0.8, sp: 1 };
    else if (inT(TL(13, 'and') - 0.05, L(14) - 0.2)) hp = { z: rideZ13(t), x: 0.3, sp: 1 };
    else if (inT(L(14) - 0.2, TL(15, 'too') - 0.6)) hp = { z: rideZ14(t), x: lerp(0.4, MT.x - 0.9, smoothstep(tArrive - 1, tArrive, t)), sp: lerp(0.8, 0.0, smoothstep(tArrive - 0.6, tArrive, t)) };
    if (hp) {
      const p = at(hp.x, hp.z);
      mockerH.update(camera, t, { pose: { ...keyed(t > L(14) - 0.3 ? K.passRide : K.ride, t), facing: faceTo(p, { x: hp.x, z: hp.z - 5 }) }, at: p, light: light(), horsePhase: t * 1.8 * Math.max(0.15, hp.sp), horseSpeed: hp.sp, seed: 7 });
    } else mockerH.update(camera, t, { show: false, pose: {}, at: { x: 0, y: -50, z: 0 }, light: light() });
    // cavalo sozinho, depois que ele desce
    if (t >= TL(15, 'too') - 0.6) { const p = at(-1.9, MT.z + 0.6); lonelyHorse.update(camera, t, { pose: { facing: faceTo(p, { x: TREE.x, z: TREE.z }) }, at: p, light: light(sideFrom(1, 0)), horsePhase: 0.1, horseSpeed: 0.05 }); }
    else lonelyHorse.update(camera, t, { show: false, pose: {}, at: { x: 0, y: -50, z: 0 }, light: light() });

    // pátio: os dois jovens
    if (inT(tCut1, tCrane1)) {
      const hy = at(599.35, -3.25); hy.y = 0; hy.groundY = 0;
      const my = at(601.15, -4.5); my.y = 0; my.groundY = 0;
      heroY.update(camera, t, { pose: keyed(K.young, t), at: hy, light: light(), seed: 11 });
      mockY.update(camera, t, { pose: { ...keyed(K.mockY, t), facing: faceTo(my, hy) }, at: my, light: light(), seed: 13 });
    } else { heroY.update(camera, t, { show: false, pose: {}, at: { x: 0, y: -50, z: 0 }, light: light() }); mockY.update(camera, t, { show: false, pose: {}, at: { x: 0, y: -50, z: 0 }, light: light() }); }

    // descascadores
    if (inT(TL(10, 'peels') - 0.8, tCut3)) {
      const a = at(2.05, -366.95), b = at(2.1, -369.05);
      peel1.update(camera, t, { pose: { ...keyed(K.peel, t), facing: faceTo(a, { x: TREE.x, z: TREE.z }) }, at: a, light: light(), seed: 21 });
      peel2.update(camera, t, { pose: { ...keyed(K.peel, t + 0.4), facing: faceTo(b, { x: TREE.x, z: TREE.z }) }, at: b, light: light(), seed: 23 });
    } else { peel1.update(camera, t, { show: false, pose: {}, at: { x: 0, y: -50, z: 0 }, light: light() }); peel2.update(camera, t, { show: false, pose: {}, at: { x: 0, y: -50, z: 0 }, light: light() }); }

    // soldado triste
    if (inT(TL(9, 'like') - 0.4, LE(9) + 0.2)) { const p = at(3.7, -115.2); sad.update(camera, t, { pose: keyed(K.sad, t), at: p, light: light(), seed: 31 }); }
    else sad.update(camera, t, { show: false, pose: {}, at: { x: 0, y: -50, z: 0 }, light: light() });

    // fogueira lotada
    if (inT(tCut5, TL(13, 'only') + 0.3)) {
      squeeze.forEach((a, i) => {
        const ang = -0.9 + i * 0.42; const p = at(P13.x - Math.sin(ang) * 1.05 - 0.2, P13.z + Math.cos(ang) * 1.05);
        a.update(camera, t, { pose: { ...keyed(K.squeeze, t + i * 0.13), facing: faceTo(p, P13), sweat: i === 2 ? 1 : 0, eyes: i === 2 ? 'shock' : undefined, mouth: i === 2 ? 'wavy' : undefined, lean: (i - 1.5) * -0.12 }, at: p, light: light(fireSide(p, P13), { lit: [1, 0.7, 0.42] }), seed: 41 + i });
      });
    } else squeeze.forEach((a) => a.update(camera, t, { show: false, pose: {}, at: { x: 0, y: -50, z: 0 }, light: light() }));

    // pizzaria
    if (inT(tCut4, tCut5)) {
      const lightIn = light(0.35);
      const tb = world.pizzaTables;
      const d1 = { x: tb[0].x + 0.5, y: 0.05, z: tb[0].z + 0.35, groundY: 0 }, d2 = { x: tb[3].x - 0.5, y: 0.05, z: tb[3].z + 0.35, groundY: 0 };
      diner1.update(camera, t, { pose: keyed(K.dinerA, t), at: d1, light: lightIn, seed: 51 });
      diner2.update(camera, t, { pose: keyed(K.dinerB, t), at: d2, light: lightIn, seed: 53 });
      waiter.update(camera, t, { pose: { ...keyed(K.waiter, t), facing: -1 }, at: { x: -600 + 2.6, y: 0, z: -4.6, groundY: 0 }, light: lightIn, seed: 55 });
    } else [diner1, diner2, waiter].forEach((a) => a.update(camera, t, { show: false, pose: {}, at: { x: 0, y: -50, z: 0 }, light: light() }));

    // ---------- MULTIDÕES
    // coluna marchando atrás da carroça
    if (inT(tCrane0, TL(4, 'every'))) {
      const list = [];
      for (let r = 0; r < 70; r++) for (let c = 0; c < 4; c++) {
        const z = cartZ(t) + 3.4 + r * 1.35, x = -1.8 + c * 1.2 + (hash(r * 4 + c) - 0.5) * 0.25;
        list.push({ x, y: G(x, z), z, frame: 0, phase: hash(r * 4.1 + c), s: 0.95 + hash(r + c * 9) * 0.1 });
      }
      marchers.set(t, list, light());
    } else marchers.set(t, [], light(), false);

    // sentados ao redor das fogueiras acesas do acampamento 3
    if (s3occ && (inT(TL(6, 'general'), tCut2) || inT(tCut3, tCut4) || inT(tCut5, TL(13, 'only') + 0.3))) {
      const list = [];
      S3.pits.forEach((p, i) => {
        if (p === P6 || (p === P13 && t >= tCut5)) return;
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + hash(i) * 3; const x = p.x + Math.cos(a) * 1.25, z = p.z + Math.sin(a) * 1.25;
          list.push({ x, y: G(x, z), z, frame: (i + k) % 4, phase: 0, s: 0.95 });
        }
      });
      sitters.set(t, list, light(sideFrom(1, 0), { lit: [1, 0.68, 0.4] }));
    } else sitters.set(t, [], light(), false);

    // cavaleiros
    let rz = null;
    if (inT(TL(8, 'leaves') - 0.3, TL(9, 'like'))) rz = rideZ8(t) + 3;
    else if (inT(TL(13, 'and') - 0.05, L(14) - 0.2)) rz = rideZ13(t) + 3;
    else if (inT(L(14) - 0.2, END)) rz = Math.min(rideZ14(t) + 3, -357);
    if (rz !== null) {
      const list = [];
      const moving = !(t > tArrive - 0.3 && t > L(14));
      for (let i = 0; i < 12; i++) {
        const x = -1.6 + (i % 3) * 1.4 + (hash(i) - 0.5) * 0.5, z = rz + Math.floor(i / 3) * 3.2 + hash(i * 3) * 1.2;
        list.push({ x, y: G(x, z), z, frame: 0, phase: hash(i * 7), s: 1, blob: 2.0 });
      }
      riders.set(moving ? t : 0.3, list, light());
    } else riders.set(t, [], light(), false);

    // soldados a pé (zombador apontando; deixados na entrada do cânion)
    if (inT(TL(7, 'Half') - 0.2, TL(8, 'leaves'))) {
      const list = [];
      for (let i = 0; i < 26; i++) {
        const x = M9.x + 2.5 + (i % 6) * 1.1 + hash(i) * 0.6, z = M9.z - 2.5 - Math.floor(i / 6) * 1.4;
        list.push({ x, y: G(x, z), z, frame: t > TL(7, 'let\'s') ? 2 + (i % 2) : (i % 2), phase: 0 });
      }
      foot.set(t, list, light());
    } else if (inT(TL(8, 'leaves') - 0.3, LE(9) + 0.2)) {
      const list = [];
      for (let i = 0; i < 48; i++) {
        const x = 3.0 + (i % 6) * 0.95 + (hash(i) - 0.5) * 0.4, z = -113.5 + Math.floor(i / 6) * 1.25;
        if (Math.abs(x - 3.7) < 0.55 && Math.abs(z + 115.2) < 0.75) continue; // o triste
        list.push({ x, y: G(x, z), z, frame: t > TL(8, 'races') ? 4 + (i % 2) : (i % 2), phase: 0 });
      }
      foot.set(t, list, light());
    } else foot.set(t, [], light(), false);

    // arqueiros nos paredões
    if (t >= TL(10, 'hides') - 0.3 && (t < tCut3 || t >= L(14))) {
      const list = [];
      world.ledges.forEach((l, li) => {
        for (let k = 0; k < 7; k++) {
          const z = l.z - 3.6 + k * 1.2, x = l.x - l.side * 0.3;
          list.push({ x, y: l.y, z, gy: l.y, frame: t > TL(16, 'shoot') - 0.1 + hash(li * 9 + k) * 0.3 ? 1 : 0, phase: 0, s: 0.95 });
        }
      });
      archers.set(t, list, light(night ? sideFrom(0.3, 1) : sunSide));
    } else archers.set(t, [], light(), false);

    // ---------- tocha + flechas
    let torchPos = null;
    if (t >= tTorch - 0.2 && mp && t >= TL(15, 'too') - 0.6) {
      torchPos = anchorsM ? anchorsM.handR.clone().add(new THREE.Vector3(0, 0.3, 0)) : new THREE.Vector3(MT.x + 0.3, G(MT.x, MT.z) + 2.05, MT.z - 0.2);
      torchFlame.set(torchPos, 0.42 * torchOn * (1 + Math.sin(t * 11) * 0.05) + (t > TL(16, 'signal') ? smoothstep(TL(16, 'signal'), END, t) * 0.5 : 0));
    } else torchFlame.set({ x: 0, y: -99, z: 0 }, 0);
    const shotT = t - tFire;
    const target = new THREE.Vector3(...cs.pos).add(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 2).multiplyScalar(-2.2));
    world.arrows.set(t >= L(14) ? shotT : -1, target);

    // ---------- luzes de fogueira mais próximas do alvo da câmera
    const tgt = new THREE.Vector3(...cs.look);
    let fires = [];
    for (const s of world.sites) for (const p of s.litFires()) fires.push({ x: p.x, y: p.y, z: p.z, k: 1, d: Math.hypot(p.x - tgt.x, p.z - tgt.z) });
    fires = fires.filter((f) => f.d < 30).sort((a, b) => a.d - b.d).slice(0, 4);
    if (torchPos) fires.unshift({ x: torchPos.x - 0.4, y: torchPos.y - 0.4, z: torchPos.z + 0.3, k: 0.75 * torchOn, d: 0 });

    // tufos: não nascer dentro do pátio/pizzaria nem do lado da árvore
    ctx.clear = (x, z) => Math.hypot(x - TREE.x, z - TREE.z) < 1.2;
    world.update(t, camera, ctx);

    const focus = new THREE.Vector3(...cs.focus);
    return { cam: cs, look, fireLights: fires, focusDist: camera.position.distanceTo(focus) };
  }

  return { frame, camAt, events: EV.sort((a, b) => a.t - b.t), debug: (t) => ({ hold: camAt(t).hold?.name, travel: camAt(t).travel }) };
}
