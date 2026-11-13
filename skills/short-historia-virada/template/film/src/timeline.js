// Âncoras de tempo: toda a direção usa T('palavra', n), nunca um número digitado.
// Trocar a voz = rodar whisper + align.py de novo; nada aqui muda.

let DATA = null;

export async function loadTimeline(url = 'data/timeline.json') {
  DATA = await (await fetch(url)).json();
  return DATA;
}

const norm = (w) => w.toLowerCase().replace(/[^a-z0-9']/g, '');

function find(word, n) {
  const w = norm(word);
  let c = 0;
  for (const x of DATA.words) if (x.w === w && ++c === n) return x;
  throw new Error(`T(): '${word}' nº ${n} não existe no roteiro`);
}

/** início da n-ésima vez que a palavra é dita */
export const T = (word, n = 1) => find(word, n).s;
/** fim da n-ésima vez que a palavra é dita */
export const TE = (word, n = 1) => find(word, n).e;
/** n-ésima ocorrência da palavra DENTRO de uma linha: imune a palavras repetidas em outras linhas */
function findIn(line, word, n) {
  const w = norm(word);
  let c = 0;
  for (const x of DATA.words) if (x.line === line && x.w === w && ++c === n) return x;
  throw new Error(`TL(): '${word}' nº ${n} não existe na linha ${line}`);
}
export const TL = (line, word, n = 1) => findIn(line, word, n).s;
export const TLE = (line, word, n = 1) => findIn(line, word, n).e;
/** intervalos de cada palavra de uma linha (para a boca do personagem que "fala") */
export const lineWords = (line) => DATA.words.filter((x) => x.line === line);

/** início / fim de uma linha do roteiro (1..16) */
export const L = (line) => DATA.lines[line - 1].t0;
export const LE = (line) => DATA.lines[line - 1].t1;
export const duration = () => DATA.duration;
export const words = () => DATA.words;

// ---------- legendas: 1-2 palavras; palavras curtas vão com a seguinte ----------
const RIDE = new Set(['a', 'an', 'the', 'so', 'to', 'and', 'of', 'in', 'he', 'his', 'it', 'at', 'on', 'is', 'but', 'with', 'that', 'than', 'its', 'you', 'now', 'like', 'just', 'one', 'all']);

export function captionChunks() {
  const W = DATA.words;
  const out = [];
  for (let i = 0; i < W.length; i++) {
    const a = W[i];
    const clean = (s) => s.replace(/[".,]/g, '');
    if (RIDE.has(a.w) && i + 1 < W.length && W[i + 1].line === a.line) {
      const b = W[i + 1];
      out.push({ text: `${clean(a.text)} ${clean(b.text)}`, s: a.s, e: b.e, line: a.line });
      i++;
    } else {
      out.push({ text: clean(a.text), s: a.s, e: a.e, line: a.line });
    }
  }
  // cada legenda aparece 0.1 s antes da palavra e fica até a próxima (máx. +0.45 s de silêncio)
  for (let i = 0; i < out.length; i++) {
    out[i].on = out[i].s - 0.1;
    const next = out[i + 1] ? out[i + 1].s - 0.1 : out[i].e + 0.6;
    out[i].off = Math.min(next, out[i].e + 0.45);
  }
  return out;
}
