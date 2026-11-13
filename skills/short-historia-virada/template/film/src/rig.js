// Rig 2D desenhado em código. Unidades do rig: pés em (0,0), y para cima é negativo.
// Cabeça r55, tronco ~100, pernas ~150, braços 92 => ~360 u = 1,4 m.
import { clamp, lerp, backOut, hash } from './util.js';

export const OUT = '#272236';
export const LW = 4; // contorno 4 px (em px do canvas de 1024; escalado no draw)

export const DEFAULT_POSE = {
  lean: 0, bend: 0, squash: 1, facing: 1, turn: 0.35, tilt: 0, headX: 0,
  armL: [0.15, 0.2], armR: [0.15, 0.2], legL: [0.05, 0], legR: [-0.05, 0],
  seated: 0, crouch: 0, blanket: 0,
  eyes: 'dot', blink: 0, brows: 0, browRaise: 0, mouth: 'smile', mouthOpen: 0,
  blush: 0, sweat: 0, pupil: [0, 0],
  propR: null, propRAngle: 0, propL: null, propLAngle: 0,
  talk: 0, y: 0,
};

const NUM = ['lean', 'bend', 'squash', 'facing', 'turn', 'tilt', 'headX', 'seated', 'crouch', 'blanket', 'brows', 'browRaise', 'mouthOpen', 'blush', 'sweat', 'propRAngle', 'propLAngle', 'talk', 'y'];
const PAIRS = ['armL', 'armR', 'legL', 'legR', 'pupil'];
const DISCRETE = ['eyes', 'mouth', 'propR', 'propL'];

/**
 * Pose-to-pose: cada chave entra com overshoot (backOut) em `snap` s e segura.
 * keys: [{t, ...campos}] em ordem. Campos ausentes herdam da chave anterior.
 */
export function keyed(keys, t, snap = 0.26) {
  let prev = { ...DEFAULT_POSE }, cur = { ...DEFAULT_POSE, ...keys[0] };
  let tk = keys[0].t ?? -1e9;
  for (let i = 1; i < keys.length; i++) {
    if (keys[i].t > t) break;
    prev = cur; cur = { ...cur, ...keys[i] }; tk = keys[i].t;
  }
  const k = clamp((t - tk) / snap);
  if (k >= 1 || prev === cur) return { ...cur };
  const e = backOut(k);
  const o = { ...cur };
  for (const f of NUM) o[f] = lerp(prev[f], cur[f], e);
  for (const f of PAIRS) o[f] = [lerp(prev[f][0], cur[f][0], e), lerp(prev[f][1], cur[f][1], e)];
  for (const f of DISCRETE) o[f] = k < 0.35 ? prev[f] : cur[f];
  return o;
}

/** piscadas + respiração mantêm as poses vivas */
export function alive(p, t, seed = 1) {
  const o = { ...p };
  const period = 3.1 + hash(seed) * 1.6;
  const ph = (t + hash(seed * 7) * period) % period;
  if (ph < 0.12 && (o.eyes === 'dot' || o.eyes === 'smug')) o.blink = 1;
  o.squash = o.squash * (1 + Math.sin((t + seed) * 2 * Math.PI / 3.4) * 0.012);
  o.tilt = o.tilt + Math.sin((t + seed * 3) * 0.9) * 0.015;
  return o;
}

// --------------------------------------------------------------- desenho
const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

function ink(ctx, w) { ctx.strokeStyle = OUT; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; }

function limb(ctx, a, b, c, width, color) {
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(b[0], b[1], c[0], c[1]);
  ink(ctx, width + LW * 2); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}
function ball(ctx, x, y, r, color) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); ink(ctx, LW); ctx.stroke();
}

function armPoints(S, ang, facing, len = 92) {
  const [a, b] = ang;
  const E = [S[0] + Math.sin(a) * facing * len * 0.5, S[1] + Math.cos(a) * len * 0.5];
  const H = [E[0] + Math.sin(a + b) * facing * len * 0.52, E[1] + Math.cos(a + b) * len * 0.52];
  return [E, H];
}

function drawProp(ctx, kind, H, angle, facing, look) {
  if (!kind) return;
  ctx.save(); ctx.translate(H[0], H[1]); ctx.rotate(angle * facing);
  if (kind === 'spear') {
    ink(ctx, 10); ctx.beginPath(); ctx.moveTo(0, 150); ctx.lineTo(0, -230); ctx.stroke();
    ctx.strokeStyle = '#8a5a3a'; ctx.lineWidth = 6; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, -230); ctx.lineTo(0, -275); ctx.lineTo(10, -230); ctx.closePath();
    ctx.fillStyle = '#d8d4e8'; ctx.fill(); ink(ctx, LW); ctx.stroke();
  } else if (kind === 'torch' || kind === 'stick') {
    ink(ctx, 14); ctx.beginPath(); ctx.moveTo(0, 30); ctx.lineTo(0, -70); ctx.stroke();
    ctx.strokeStyle = '#7a4a2e'; ctx.lineWidth = 9; ctx.stroke();
    if (kind === 'torch') { ctx.fillStyle = '#4a3a3a'; ctx.beginPath(); ctx.ellipse(0, -72, 11, 16, 0, 0, 7); ctx.fill(); ink(ctx, LW); ctx.stroke(); }
  } else if (kind === 'brush') {
    ink(ctx, 9); ctx.beginPath(); ctx.moveTo(0, 20); ctx.lineTo(0, -40); ctx.stroke();
    ctx.strokeStyle = '#c8a060'; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = '#1e1426'; ctx.beginPath(); ctx.ellipse(0, -48, 5, 11, 0, 0, 7); ctx.fill();
  } else if (kind === 'crossbow') {
    ink(ctx, 11); ctx.beginPath(); ctx.moveTo(-10, 10); ctx.lineTo(70, -10); ctx.stroke();
    ctx.strokeStyle = '#7a4a2e'; ctx.lineWidth = 7; ctx.stroke();
    ink(ctx, 9); ctx.beginPath(); ctx.moveTo(55, -45); ctx.quadraticCurveTo(78, -10, 55, 25); ctx.stroke();
    ctx.strokeStyle = '#5a3a2a'; ctx.lineWidth = 5; ctx.stroke();
  } else if (kind === 'scroll') {
    ctx.fillStyle = '#fff2d8'; ctx.fillRect(-26, -16, 52, 32); ink(ctx, LW); ctx.strokeRect(-26, -16, 52, 32);
  } else if (kind === 'reins') {
    ink(ctx, 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(60, 20); ctx.stroke();
  }
  ctx.restore();
}

/**
 * Desenha um personagem. ctx já transladado para os pés e escalado (1 u = 1 px lógico).
 * Retorna âncoras em unidades do rig.
 */
export function drawRig(ctx, look, P) {
  const f = P.facing >= 0 ? 1 : -1;
  const legLen = look.legs ?? 150, torsoLen = look.torso ?? 100, headR = look.headR ?? 55;
  const sq = P.squash;
  ctx.save();
  ctx.translate(0, -P.y);

  // ---- quadril
  const seat = clamp(P.seated), cr = clamp(P.crouch);
  const hipY = -legLen * lerp(1, 0.55, seat) * lerp(1, 0.62, cr);
  const Hp = [0, hipY];
  // ---- coluna
  const spineA = P.lean;
  const C = [Hp[0] + Math.sin(spineA) * torsoLen * sq * f, Hp[1] - Math.cos(spineA) * torsoLen * sq];
  const Mc = [(Hp[0] + C[0]) / 2 + Math.cos(spineA) * P.bend * 36 * f, (Hp[1] + C[1]) / 2 + Math.sin(spineA) * P.bend * 36];
  const headA = spineA + P.bend * 0.6 + P.tilt;
  const neck = [C[0] + Math.sin(headA) * 8 * f, C[1] - 8];
  const Hd = [neck[0] + Math.sin(headA) * headR * f + P.headX * f, neck[1] - Math.cos(headA) * headR * 0.92];

  const shoulderN = [C[0] + 16 * f, C[1] + 16], shoulderF = [C[0] - 12 * f, C[1] + 14];
  const [EF, HF] = armPoints(shoulderF, P.armL, f);
  const [EN, HN] = armPoints(shoulderN, P.armR, f);

  const legPts = (hipOff, ang) => {
    const Hh = [Hp[0] + hipOff * f, Hp[1]];
    if (seat > 0.5) {
      const K = [Hh[0] + 70 * f, Hh[1] + 4];
      const Ft = [K[0] + 8 * f, K[1] + legLen * 0.52];
      return [Hh, K, Ft];
    }
    const a = ang[0], kb = ang[1] + cr * 1.4;
    const K = [Hh[0] + Math.sin(a) * f * legLen * 0.5 + cr * 34 * f, Hh[1] + Math.cos(a) * legLen * 0.5 * (1 - cr * 0.35)];
    const Ft = [K[0] + Math.sin(a - kb) * f * legLen * 0.5 - cr * 12 * f, 0]; // pé sempre no chão
    return [Hh, K, Ft];
  };

  // ---- braço de trás
  limb(ctx, shoulderF, EF, HF, 15, look.sleeveBack ?? look.sleeve);
  drawProp(ctx, P.propL, HF, P.propLAngle, f, look);
  ball(ctx, HF[0], HF[1], 12, look.skin);

  // ---- pernas
  if (P.blanket < 0.5) {
    for (const [off, ang, c] of [[-10, P.legL, look.pantsBack ?? look.pants], [12, P.legR, look.pants]]) {
      const [Hh, K, Ft] = legPts(off, ang);
      limb(ctx, Hh, K, Ft, 15, c);
      ctx.beginPath(); ctx.ellipse(Ft[0] + 10 * f, Ft[1] - 7, 20, 10, 0, 0, Math.PI * 2);
      ctx.fillStyle = look.shoes; ctx.fill(); ink(ctx, LW); ctx.stroke();
    }
  }

  // ---- saia do manto (por cima das pernas)
  if (look.robe && P.blanket < 0.5) {
    const len = look.robe;
    ctx.beginPath();
    ctx.moveTo(Hp[0] - 40, Hp[1] - 6); ctx.lineTo(Hp[0] + 40, Hp[1] - 6);
    ctx.lineTo(Hp[0] + 46 + seat * 50 * f + 6, Hp[1] + len * (1 - seat * 0.7)); ctx.lineTo(Hp[0] - 48, Hp[1] + len * (1 - seat * 0.7));
    ctx.closePath(); ctx.fillStyle = look.robeColor ?? look.torsoColor; ctx.fill(); ink(ctx, LW); ctx.stroke();
    ctx.strokeStyle = look.trim; ctx.lineWidth = 7; ctx.beginPath();
    ctx.moveTo(Hp[0] - 46, Hp[1] + len * (1 - seat * 0.7) - 6); ctx.lineTo(Hp[0] + 50 + seat * 50 * f, Hp[1] + len * (1 - seat * 0.7) - 6); ctx.stroke();
  }

  // ---- tronco (feijão)
  const samples = [];
  for (let i = 0; i <= 12; i++) {
    const s = i / 12, a = 1 - s;
    const x = a * a * Hp[0] + 2 * a * s * Mc[0] + s * s * C[0];
    const y = a * a * Hp[1] + 2 * a * s * Mc[1] + s * s * C[1];
    samples.push([x, y, s]);
  }
  const wBase = (look.torsoW ?? 46) / Math.sqrt(sq);
  const edge = (sgn) => samples.map(([x, y, s], i) => {
    const j = Math.min(i + 1, 12), k = Math.max(i - 1, 0);
    const dx = samples[j][0] - samples[k][0], dy = samples[j][1] - samples[k][1];
    const L = Math.hypot(dx, dy) || 1;
    const w = wBase * (0.92 + Math.sin(s * Math.PI) * 0.16 - s * 0.12) + (s < 0.15 ? 4 : 0);
    return [x + (-dy / L) * w * sgn, y + (dx / L) * w * sgn];
  });
  const L1 = edge(1), L2 = edge(-1);
  const bodyPath = () => {
    ctx.beginPath(); ctx.moveTo(L1[0][0], L1[0][1]);
    for (const p of L1) ctx.lineTo(p[0], p[1]);
    // ombros arredondados
    ctx.quadraticCurveTo(C[0], C[1] - 26, L2[12][0], L2[12][1]);
    for (let i = 12; i >= 0; i--) ctx.lineTo(L2[i][0], L2[i][1]);
    ctx.quadraticCurveTo(Hp[0], Hp[1] + 18, L1[0][0], L1[0][1]);
    ctx.closePath();
  };
  bodyPath(); ctx.fillStyle = look.torsoColor; ctx.fill();
  ctx.save(); bodyPath(); ctx.clip();
  // detalhes de figurino
  if (look.armor) { // lamelar
    for (let r = 0; r < 7; r++) {
      const yy = C[1] + 14 + r * 12;
      for (let c = -5; c <= 5; c++) {
        ctx.fillStyle = (r + c) % 2 ? look.armor : look.armor2 ?? look.armor;
        ctx.fillRect(Hp[0] + c * 10 + (r % 2) * 5 + Math.sin(spineA) * (yy - Hp[1]) * -f, yy, 9, 10);
        ctx.strokeStyle = OUT; ctx.lineWidth = 1.5; ctx.strokeRect(Hp[0] + c * 10 + (r % 2) * 5 + Math.sin(spineA) * (yy - Hp[1]) * -f, yy, 9, 10);
      }
    }
  }
  if (look.lapel) { // gola cruzada de manto
    ctx.strokeStyle = look.trim; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(C[0] - 26 * f, C[1] + 4); ctx.lineTo(lerp(C[0], Hp[0], 0.55) + 10 * f, lerp(C[1], Hp[1], 0.55)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(C[0] + 24 * f, C[1] + 4); ctx.lineTo(lerp(C[0], Hp[0], 0.45) - 2 * f, lerp(C[1], Hp[1], 0.45)); ctx.stroke();
  }
  if (look.belt) { const by = lerp(Hp[1], C[1], 0.2); ctx.fillStyle = look.belt; ctx.fillRect(-80, by - 9, 160, 18); ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.strokeRect(-80, by - 9, 160, 18); }
  ctx.restore();
  bodyPath(); ink(ctx, LW); ctx.stroke();

  // ---- cobertor no colo (herói sentado na carroça)
  if (P.blanket > 0.5) {
    ctx.beginPath();
    ctx.moveTo(Hp[0] - 52, Hp[1] - 20); ctx.quadraticCurveTo(Hp[0] + 40 * f, Hp[1] - 40, Hp[0] + 100 * f, Hp[1] - 6);
    ctx.lineTo(Hp[0] + 104 * f, Hp[1] + 60); ctx.lineTo(Hp[0] - 56, Hp[1] + 60); ctx.closePath();
    ctx.fillStyle = look.blanket ?? '#c4504a'; ctx.fill(); ink(ctx, LW); ctx.stroke();
    ctx.strokeStyle = '#f2dcb0'; ctx.lineWidth = 5;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(Hp[0] - 40 + i * 44 * f, Hp[1] - 18 + i * 6); ctx.lineTo(Hp[0] - 40 + i * 44 * f, Hp[1] + 56); ctx.stroke(); }
  }

  // ---- cabeça
  drawHead(ctx, look, P, Hd, headR, headA, f);

  // ---- braço da frente
  limb(ctx, shoulderN, EN, HN, 16, look.sleeve);
  drawProp(ctx, P.propR, HN, P.propRAngle, f, look);
  ball(ctx, HN[0], HN[1], 12.5, look.skin);

  ctx.restore();
  return { handR: [HN[0], HN[1] - P.y], handL: [HF[0], HF[1] - P.y], head: [Hd[0], Hd[1] - P.y], headR };
}

function drawHead(ctx, look, P, Hd, R, headA, f) {
  ctx.save();
  ctx.translate(Hd[0], Hd[1]); ctx.rotate(headA * 0.6 * f);
  const turn = clamp(P.turn, -1, 1) * f;
  const fx = turn * 24;
  // cabelo atrás / capacete atrás
  if (look.hair === 'topknot' || look.hair === 'young') {
    ball(ctx, -fx * 0.4, -R - 6, look.hair === 'young' ? 15 : 19, look.hairColor);
  }
  if (look.helmet) {
    // pluma
    ctx.beginPath(); ctx.moveTo(-fx * 0.3, -R - 18);
    ctx.quadraticCurveTo(-fx * 0.3 - 30 * f, -R - 70, -fx * 0.3 - 70 * f, -R - 40);
    ctx.quadraticCurveTo(-fx * 0.3 - 30 * f, -R - 40, -fx * 0.3, -R - 10);
    ctx.fillStyle = look.plume; ctx.fill(); ink(ctx, LW); ctx.stroke();
  }
  // orelha do lado oposto ao rosto
  const earX = -fx * 1.6 + (turn >= 0 ? -1 : 1) * R * 0.55 * Math.sign(turn || 1) * 0.0 - Math.sign(turn || f) * R * 0.78 * Math.min(1, Math.abs(turn) * 2.2);
  if (Math.abs(turn) > 0.12) ball(ctx, earX, 6, 11, look.skin);
  // crânio
  ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fillStyle = look.skin; ctx.fill(); ink(ctx, LW); ctx.stroke();
  // cabelo / capacete na frente
  if (look.hair === 'topknot' || look.hair === 'young') {
    ctx.beginPath(); ctx.arc(0, 0, R, Math.PI * 1.02, Math.PI * 1.98);
    ctx.quadraticCurveTo(fx * 0.5, -R * 0.45, -R * 0.98, -R * 0.2); ctx.closePath();
    ctx.fillStyle = look.hairColor; ctx.fill(); ink(ctx, LW); ctx.stroke();
  }
  if (look.helmet) {
    ctx.beginPath(); ctx.arc(0, -4, R + 5, Math.PI * 0.98, Math.PI * 2.02); ctx.lineTo(R + 6, -2);
    ctx.quadraticCurveTo(fx, -R * 0.38, -R - 6, -2); ctx.closePath();
    ctx.fillStyle = look.helmet; ctx.fill(); ink(ctx, LW); ctx.stroke();
    ctx.fillStyle = look.helmetTrim ?? '#e8b040'; ctx.beginPath(); ctx.arc(-fx * 0.3, -R - 6, 9, 0, 7); ctx.fill(); ink(ctx, 3); ctx.stroke();
    // protetor de face do lado de trás
    ctx.beginPath(); ctx.moveTo(-fx * 1.2 - Math.sign(turn || f) * R * 0.75, -6); ctx.lineTo(-fx * 1.2 - Math.sign(turn || f) * R * 0.92, 34);
    ctx.lineTo(-fx * 1.2 - Math.sign(turn || f) * R * 0.5, 30); ctx.closePath(); ctx.fillStyle = look.helmet; ctx.fill(); ink(ctx, 3); ctx.stroke();
  }
  if (look.hat === 'cap') { // gorro de estudante
    ctx.fillStyle = look.hatColor; ctx.beginPath(); ctx.ellipse(0, -R + 6, R * 0.7, 18, 0, Math.PI, 0); ctx.fill(); ink(ctx, LW); ctx.stroke();
  }

  // ---- rosto
  const eyeY = -6, sp = 18 * (1 - Math.abs(turn) * 0.28);
  const eyes = [[fx - sp + turn * 6, eyeY], [fx + sp + turn * 6, eyeY]];
  const mode = P.blink > 0.5 ? 'closed' : P.eyes;
  for (let i = 0; i < 2; i++) {
    const [ex, ey] = eyes[i];
    if (mode === 'dot' || mode === 'smug') {
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(ex + P.pupil[0] * 4, ey + P.pupil[1] * 4, 5.5, 7.5, 0, 0, 7); ctx.fill();
      if (mode === 'smug') { ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(ex - 9, ey - 3); ctx.lineTo(ex + 9, ey - 4); ctx.stroke(); }
    } else if (mode === 'shock') {
      ctx.beginPath(); ctx.arc(ex, ey - 2, 13.5, 0, 7); ctx.fillStyle = '#ffffff'; ctx.fill(); ink(ctx, 3.5); ctx.stroke();
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(ex + P.pupil[0] * 5, ey - 2 + P.pupil[1] * 5, 4.5, 0, 7); ctx.fill();
    } else if (mode === 'laugh') {
      ctx.strokeStyle = OUT; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.arc(ex, ey + 4, 8, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    } else if (mode === 'closed') {
      ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(ex, ey - 2, 7, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke();
    } else if (mode === 'angry') {
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(ex, ey + 1, 6, 5, 0, 0, 7); ctx.fill();
    }
  }
  // sobrancelhas: brows>0 bravo/convencido (pontas internas para baixo), <0 preocupado
  ctx.strokeStyle = look.browColor ?? OUT; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const [ex] = eyes[i]; const inner = i === 0 ? 1 : -1;
    const raise = (i === 1 ? P.browRaise : 0) * 9 + (mode === 'shock' ? 8 : 0);
    const by = eyeY - 22 - raise;
    ctx.beginPath();
    ctx.moveTo(ex - inner * 10, by - P.brows * 4); // ponta externa
    ctx.lineTo(ex + inner * 9, by + P.brows * 6); ctx.stroke();
  }
  // nariz
  ctx.strokeStyle = OUT; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(fx + turn * 14, 8, 6, Math.PI * 0.2, Math.PI * 1.0); ctx.stroke();
  // bigode / barba
  const mx = fx + turn * 9, my = 24;
  if (look.moustache === 'long') {
    ctx.fillStyle = look.hairColor; ctx.beginPath();
    ctx.moveTo(mx, my - 6); ctx.bezierCurveTo(mx - 22, my - 10, mx - 30, my + 2, mx - 34, my + 22); ctx.bezierCurveTo(mx - 22, my + 4, mx - 10, my + 2, mx, my);
    ctx.bezierCurveTo(mx + 10, my + 2, mx + 22, my + 4, mx + 34, my + 22); ctx.bezierCurveTo(mx + 30, my + 2, mx + 22, my - 10, mx, my - 6);
    ctx.fill(); ink(ctx, 3); ctx.stroke();
  } else if (look.moustache === 'thin') {
    ctx.strokeStyle = look.hairColor; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(mx - 18, my + 4); ctx.quadraticCurveTo(mx, my - 6, mx + 18, my + 4); ctx.stroke();
  }
  if (look.beard === 'goatee') { ctx.fillStyle = look.hairColor; ctx.beginPath(); ctx.moveTo(mx - 8, R * 0.72); ctx.lineTo(mx, R * 1.08); ctx.lineTo(mx + 8, R * 0.72); ctx.closePath(); ctx.fill(); ink(ctx, 3); ctx.stroke(); }
  // boca
  const talk = P.talk;
  const open = clamp(P.mouthOpen + talk);
  const bx = mx, by2 = my + 10;
  ctx.lineWidth = 4; ctx.strokeStyle = OUT;
  const m = P.mouth;
  if (m === 'smile') { ctx.beginPath(); ctx.arc(bx, by2 - 8, 12, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke(); }
  else if (m === 'smirk') { ctx.beginPath(); ctx.moveTo(bx - 12, by2); ctx.quadraticCurveTo(bx + 2, by2 + 4, bx + 14 * f, by2 - 8); ctx.stroke(); }
  else if (m === 'flat') { ctx.beginPath(); ctx.moveTo(bx - 10, by2); ctx.lineTo(bx + 10, by2); ctx.stroke(); }
  else if (m === 'frown') { ctx.beginPath(); ctx.arc(bx, by2 + 10, 11, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke(); }
  else if (m === 'wavy') { ctx.beginPath(); ctx.moveTo(bx - 14, by2); for (let i = 1; i <= 6; i++) ctx.lineTo(bx - 14 + i * 4.7, by2 + (i % 2 ? -4 : 4)); ctx.stroke(); }
  else if (m === 'grin' || m === 'laugh' || m === 'open' || m === 'o') {
    const w = m === 'o' ? 8 : m === 'open' ? 13 : 20, h = m === 'o' ? 9 + open * 6 : m === 'open' ? 8 + open * 12 : m === 'laugh' ? 16 + open * 8 : 10 + open * 6;
    ctx.beginPath();
    if (m === 'grin' || m === 'laugh') { ctx.moveTo(bx - w, by2 - 6); ctx.quadraticCurveTo(bx, by2 - 2, bx + w, by2 - 6); ctx.quadraticCurveTo(bx + w * 0.7, by2 + h, bx, by2 + h); ctx.quadraticCurveTo(bx - w * 0.7, by2 + h, bx - w, by2 - 6); }
    else ctx.ellipse(bx, by2 + 2, w, h * 0.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#5a1e2e'; ctx.fill(); ink(ctx, 3.5); ctx.stroke();
    if (m === 'grin' || m === 'laugh') { ctx.save(); ctx.clip(); ctx.fillStyle = '#ffffff'; ctx.fillRect(bx - w, by2 - 8, w * 2, 8); ctx.fillStyle = '#e86a7a'; ctx.beginPath(); ctx.ellipse(bx, by2 + h, w * 0.5, 7, 0, 0, 7); ctx.fill(); ctx.restore(); }
  } else if (talk > 0) { ctx.beginPath(); ctx.ellipse(bx, by2, 9, 3 + talk * 9, 0, 0, 7); ctx.fillStyle = '#5a1e2e'; ctx.fill(); ink(ctx, 3); ctx.stroke(); }
  // rubor e suor
  if (P.blush > 0.05) {
    ctx.fillStyle = `rgba(240,100,130,${0.45 * P.blush})`;
    for (const [ex] of eyes) { ctx.beginPath(); ctx.ellipse(ex + (ex < fx ? -4 : 4), 16, 11, 6, 0, 0, 7); ctx.fill(); }
  }
  if (P.sweat > 0.05) {
    const sx = fx + (turn >= 0 ? -1 : 1) * R * 0.72, sy = -R * 0.35 + (1 - P.sweat) * -10;
    ctx.globalAlpha = clamp(P.sweat * 1.5);
    ctx.beginPath(); ctx.moveTo(sx, sy - 16); ctx.quadraticCurveTo(sx + 10, sy + 2, sx, sy + 8); ctx.quadraticCurveTo(sx - 10, sy + 2, sx, sy - 16);
    ctx.fillStyle = '#bfe6ff'; ctx.fill(); ink(ctx, 3); ctx.stroke(); ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// --------------------------------------------------------------- cavalo
export function drawHorse(ctx, look, phase, f = 1, speed = 1) {
  // pés em (0,0); corpo ~ 260 u de comprimento
  const g = (o) => Math.sin(phase * Math.PI * 2 + o) * speed;
  const bob = Math.abs(Math.sin(phase * Math.PI * 2)) * 10 * speed;
  ctx.save(); ctx.translate(0, -bob); ctx.scale(f, 1);
  const bodyY = -175;
  // pernas (2 de trás escuras, 2 da frente)
  const leg = (x, o, c) => {
    const a = g(o) * 0.55;
    const K = [x + Math.sin(a) * 50, bodyY + 30 + Math.cos(a) * 50];
    const F = [K[0] + Math.sin(a - Math.max(0, g(o + 1.2)) * 0.9) * 62, Math.min(bob, K[1] + 70)];
    limb(ctx, [x, bodyY + 20], K, F, 18, c);
    ctx.fillStyle = OUT; ctx.fillRect(F[0] - 10, F[1] - 10, 20, 12);
  };
  leg(-80, Math.PI, look.dark); leg(70, Math.PI + 1.4, look.dark);
  // cauda
  ctx.beginPath(); ctx.moveTo(-120, bodyY - 20); ctx.quadraticCurveTo(-170, bodyY + g(0.5) * 20, -160, bodyY + 70);
  ctx.quadraticCurveTo(-140, bodyY + 30, -110, bodyY); ctx.closePath(); ctx.fillStyle = look.mane; ctx.fill(); ink(ctx, LW); ctx.stroke();
  // corpo
  ctx.beginPath(); ctx.ellipse(0, bodyY, 128, 52, 0, 0, Math.PI * 2); ctx.fillStyle = look.coat; ctx.fill(); ink(ctx, LW); ctx.stroke();
  // pescoço + cabeça
  ctx.beginPath(); ctx.moveTo(80, bodyY - 30); ctx.quadraticCurveTo(130, bodyY - 90 + g(2) * 6, 150, bodyY - 130);
  ctx.lineTo(205, bodyY - 92); ctx.quadraticCurveTo(212, bodyY - 70, 196, bodyY - 64); ctx.lineTo(150, bodyY - 80);
  ctx.quadraticCurveTo(130, bodyY - 30, 110, bodyY + 10); ctx.closePath();
  ctx.fillStyle = look.coat; ctx.fill(); ink(ctx, LW); ctx.stroke();
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(170, bodyY - 106, 5, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(150, bodyY - 130); ctx.lineTo(146, bodyY - 152); ctx.lineTo(160, bodyY - 132); ctx.fillStyle = look.coat; ctx.fill(); ink(ctx, 3); ctx.stroke();
  // crina
  ctx.beginPath(); ctx.moveTo(150, bodyY - 128); ctx.quadraticCurveTo(110, bodyY - 90, 84, bodyY - 36); ctx.lineTo(96, bodyY - 30);
  ctx.quadraticCurveTo(118, bodyY - 80, 156, bodyY - 120); ctx.closePath(); ctx.fillStyle = look.mane; ctx.fill(); ink(ctx, 3); ctx.stroke();
  // sela
  ctx.beginPath(); ctx.ellipse(-6, bodyY - 46, 44, 16, 0, Math.PI, 0); ctx.fillStyle = look.saddle; ctx.fill(); ink(ctx, LW); ctx.stroke();
  ctx.fillStyle = look.saddle; ctx.fillRect(-30, bodyY - 46, 52, 60); ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.strokeRect(-30, bodyY - 46, 52, 60);
  // pernas da frente (claras)
  leg(-70, 0, look.coat); leg(84, 1.4, look.coat);
  ctx.restore();
  return { saddle: [-6 * f, bodyY - 52 - bob] };
}
