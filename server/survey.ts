import { execFile } from 'node:child_process';
import { readFile, rename, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { parseRecords } from '../shared/facade.ts';

/*
 * Backend of fichas.html, only in the development server: reads and saves the records,
 * and builds the map again. It writes to the project, so it only answers to a page
 * opened on this same computer.
 */
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const RECORDS_FILE = fileURLToPath(new URL('../tools/map/facades.json', import.meta.url));
const MAX_BODY = 2_000_000;
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const run = promisify(execFile);

export function isLocal(request: IncomingMessage): boolean {
  const address = request.socket.remoteAddress ?? '';
  const { host, origin } = request.headers;
  return /^(::1|127\.|::ffff:127\.)/.test(address) && LOCAL.test(host ?? '') && (origin === undefined || origin === `http://${host}`);
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error('Fichas grandes demais.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** One at a time, so that two saves never write over each other. */
let queue: Promise<unknown> = Promise.resolve();
function inOrder<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task);
  queue = result.catch(() => undefined);
  return result;
}

async function save(text: string): Promise<void> {
  const records = parseRecords(JSON.parse(text));
  const lines = Object.entries(records).map(([id, r]) => `  ${JSON.stringify(id)}: ${JSON.stringify(r)}`);
  await writeFile(`${RECORDS_FILE}.tmp`, lines.length ? `{\n${lines.join(',\n')}\n}\n` : '{}\n');
  await rename(`${RECORDS_FILE}.tmp`, RECORDS_FILE);
}

/** Handles /api/fichas/records (GET, PUT) and /api/fichas/build (POST). */
export async function handleSurvey(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const reply = (status: number, body: unknown): void => {
    response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    response.end(JSON.stringify(body));
  };
  if (!isLocal(request)) return reply(403, { error: 'Só funciona neste computador.' });
  const action = `${request.method} ${(request.url ?? '').split('?')[0]}`;
  try {
    if (action === 'GET /records') return reply(200, JSON.parse(await readFile(RECORDS_FILE, 'utf8')));
    if (action === 'PUT /records') {
      const text = await readBody(request);
      await inOrder(() => save(text));
      return reply(200, { ok: true });
    }
    if (action === 'POST /build') {
      await inOrder(() => run(process.execPath, ['tools/map/build.ts'], { cwd: ROOT, timeout: 120_000 }));
      return reply(200, { ok: true });
    }
    return reply(404, { error: 'Endereço desconhecido.' });
  } catch (error) {
    const { stderr, message } = error as Error & { stderr?: string };
    return reply(400, { error: stderr?.trim().split('\n').at(-1) || message });
  }
}
