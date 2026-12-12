import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.md': 'text/markdown',
  '.svg': 'image/svg+xml',
};

// No fallback rewriting, custom response headers or database. Mirror a project Pages origin.
export async function serve(
  base = '/studio-playground/',
  root = resolve(import.meta.dirname, '../dist'),
) {
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      const file = resolve(
        root,
        path.slice(base.length) + (path.endsWith('/') ? 'index.html' : ''),
      );
      if (!path.startsWith(base) || !file.startsWith(root + '/') || req.method !== 'GET')
        throw Error();
      const bytes = await readFile(file);
      res
        .writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' })
        .end(bytes);
    } catch {
      res.writeHead(404).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    url: 'http://127.0.0.1:' + server.address().port + base,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
