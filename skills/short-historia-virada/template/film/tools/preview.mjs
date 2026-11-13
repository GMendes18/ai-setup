// Prévia: grava quadros em tempos exatos (quadro/30). Uso:
//   node tools/preview.mjs out_dir t1 t2 ...      (tempos em s; arredonda para o quadro)
//   node tools/preview.mjs out_dir holds          (1º e último quadro de cada plano)
import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';
import { startServer, CHROME_ARGS } from './serve.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const [out, ...rest] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const srv = await startServer(root);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: CHROME_ARGS });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto(`http://127.0.0.1:${srv.port}/index.html?blur=${process.env.BLUR ?? 4}`);
const t0 = Date.now();
await page.waitForFunction(() => window.READY || window.BOOT_ERR, null, { timeout: 180000 });
const err = await page.evaluate(() => window.BOOT_ERR);
if (err) { console.log('BOOT_ERR', err); console.log(logs.join('\n')); process.exit(1); }
console.log(`pronto em ${((Date.now() - t0) / 1000).toFixed(1)} s`);

let times = rest.map(Number);
let labels = rest.slice();
if (rest[0] === 'holds') {
  const hs = await page.evaluate(() => window.__holds);
  times = []; labels = [];
  for (const h of hs) { times.push(h.t0 + 1 / 60, h.t1 - 1 / 60); labels.push(`${h.name}_a`, `${h.name}_b`); }
}
const canvas = await page.$('canvas');
for (let i = 0; i < times.length; i++) {
  const f = Math.round(times[i] * 30);
  const t1 = Date.now();
  await page.evaluate((t) => window.seek(t), f / 30);
  const name = `${String(i).padStart(2, '0')}_${String(f).padStart(4, '0')}_${labels[i]}.png`;
  await canvas.screenshot({ path: path.join(out, name) });
  console.log(name, `${Date.now() - t1} ms`, JSON.stringify(await page.evaluate((t) => window.debugState(t), f / 30)));
}
const bad = logs.filter((l) => /error|warn/i.test(l));
if (bad.length) console.log(bad.slice(0, 20).join('\n'));
await browser.close(); srv.close();
