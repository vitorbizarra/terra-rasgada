import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { attachMultiplayer } from './multiplayer.ts';
import { addTag } from './page.ts';

/*
 * Serves the built game and the multiplayer from the same address:
 *   npm start                 only for this computer
 *   npm start -- --host       also for the other computers of the network
 *   npm start -- --port 8080
 */
const { values } = parseArgs({ options: { port: { type: 'string', default: process.env['PORT'] ?? '8080' }, host: { type: 'boolean', default: false } } });
const port = Number(values.port);
const dist = fileURLToPath(new URL('../dist', import.meta.url));

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
};
const compress = promisify(gzip);
/** The files do not change while the server runs, so each one is read and compressed once. */
const cache = new Map<string, Promise<Buffer | null>>();

async function load(path: string): Promise<Buffer | null> {
  const file = normalize(join(dist, path));
  if (!file.startsWith(dist + sep) || !TYPES[extname(file)]) return null;
  try {
    const data = await readFile(file);
    return await compress(path === '/index.html' ? addTag(data.toString('utf8')) : data);
  } catch {
    return null;
  }
}

if (!existsSync(join(dist, 'index.html'))) {
  console.error('O jogo ainda não foi compilado. Rode "npm run build" primeiro.');
  process.exit(1);
}

const server = createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405).end();
    return;
  }
  let path: string;
  try {
    path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  } catch {
    response.writeHead(400).end();
    return;
  }
  if (path === '/') path = '/index.html';
  let body = cache.get(path);
  if (!body) {
    body = load(path);
    // Only files that exist are remembered, or any address would fill the memory.
    if (await body) cache.set(path, body);
  }
  const data = await body;
  if (!data) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, {
    'content-type': TYPES[extname(path)],
    'content-encoding': 'gzip',
    'content-length': data.length,
    'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    'x-content-type-options': 'nosniff',
  });
  response.end(request.method === 'HEAD' ? undefined : data);
});
attachMultiplayer(server);
server.on('error', (error: NodeJS.ErrnoException) => {
  console.error(error.code === 'EADDRINUSE' ? `A porta ${port} está em uso. Escolha outra com "npm start -- --port 8081".` : error.message);
  process.exit(1);
});
server.listen(port, values.host ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`Terra Rasgada em http://localhost:${port}/`);
  if (!values.host) return;
  for (const address of Object.values(networkInterfaces()).flat()) {
    if (address?.family === 'IPv4' && !address.internal) console.log(`Na sua rede: http://${address.address}:${port}/`);
  }
});
