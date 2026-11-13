// Servidor local: entrega os arquivos do filme e recebe os pedaços do MP4 (POST /write?pos=N).
import http from 'http';
import fs from 'fs';
import path from 'path';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png' };

export function startServer(root, outFile = null) {
  const fd = outFile ? fs.openSync(outFile, 'w') : null;
  const srv = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (req.method === 'POST' && url.pathname === '/write') {
      const pos = +url.searchParams.get('pos');
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => { const b = Buffer.concat(chunks); fs.writeSync(fd, b, 0, b.length, pos); res.end('ok'); });
      return;
    }
    const f = path.join(root, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ port: srv.address().port, close: () => { srv.close(); if (fd) fs.closeSync(fd); } })));
}

export const CHROME_ARGS = ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=gl', '--enable-unsafe-swiftshader=false', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'];
