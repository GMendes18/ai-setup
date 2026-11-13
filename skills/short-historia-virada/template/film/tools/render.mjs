// Render final: cada quadro -> VideoEncoder (H.264) dentro da página -> POST /write -> arquivo.
//   node tools/render.mjs saida.mp4 [blur=10] [de=0] [ate=END]
import { chromium } from 'playwright';
import path from 'path';
import { startServer, CHROME_ARGS } from './serve.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const [out, blur = '10', from = '0', to = ''] = process.argv.slice(2);
const srv = await startServer(root, path.resolve(out));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: CHROME_ARGS });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(`http://127.0.0.1:${srv.port}/index.html?blur=${blur}`);
await page.waitForFunction(() => window.READY || window.BOOT_ERR, null, { timeout: 180000 });
const err = await page.evaluate(() => window.BOOT_ERR);
if (err) { console.log('BOOT_ERR', err); process.exit(1); }
const { END, FPS } = await page.evaluate(() => ({ END: window.END, FPS: window.FPS }));
const f0 = Math.round(+from * FPS), f1 = to ? Math.round(+to * FPS) : Math.ceil(END * FPS);
await page.evaluate(() => window.encodeStart({ bitrate: 40e6 }));
const t0 = Date.now();
for (let i = f0; i < f1; i++) {
  const r = await page.evaluate((i) => window.encodeFrame(i), i);
  if (r !== true) { console.log('ENC_ERR', r); process.exit(1); }
  if ((i - f0) % 60 === 59) {
    const el = (Date.now() - t0) / 1000, done = i - f0 + 1;
    console.log(`${done}/${f1 - f0}  ${(el / done).toFixed(2)} s/quadro  falta ~${((f1 - f0 - done) * el / done / 60).toFixed(1)} min`);
  }
}
const fin = await page.evaluate(() => window.encodeFinish());
console.log('fim', fin, `${((Date.now() - t0) / 60000).toFixed(1)} min`);
await browser.close(); srv.close();
