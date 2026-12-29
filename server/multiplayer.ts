import type { Server } from 'node:http';
import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';
import { MAX_PLAYERS, MULTIPLAYER_PATH, SEND_RATE } from '../shared/protocol.ts';
import { Room } from './room.ts';

const MAX_MESSAGE = 2048;
/** Connections that may exist at once, with those that have not joined yet. */
const MAX_SOCKETS = MAX_PLAYERS * 2;
const JOIN_TIME = 10_000;
const HEARTBEAT = 15_000;
const MAX_WAITING = 64 * 1024;

/** Adds the multiplayer to an HTTP server, without touching its other connections. Returns a function that stops it. */
export function attachMultiplayer(server: Server, path = MULTIPLAYER_PATH): () => void {
  const room = new Room();
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE, perMessageDeflate: false });
  const alive = new WeakSet<WebSocket>();

  server.on('upgrade', (request, socket, head) => {
    // Other paths belong to somebody else, such as the reloading of Vite.
    if (new URL(request.url ?? '/', 'http://localhost').pathname !== path) return;
    if (sockets.clients.size >= MAX_SOCKETS) {
      socket.destroy();
      return;
    }
    sockets.handleUpgrade(request, socket, head, (ws) => sockets.emit('connection', ws, request));
  });

  sockets.on('connection', (ws) => {
    const session = room.connect({
      send: (text) => {
        if (ws.readyState === ws.OPEN) ws.send(text);
      },
      get busy() { return ws.bufferedAmount > MAX_WAITING; },
    }, performance.now());
    alive.add(ws);
    let refused = false;
    const waiting = setTimeout(() => {
      if (!session.joined) ws.terminate();
    }, JOIN_TIME);
    ws.on('pong', () => alive.add(ws));
    ws.on('message', (data, binary) => {
      if (!binary && session.receive(String(data), performance.now())) return;
      refused = true;
      ws.close(1008);
    });
    ws.on('close', (code) => {
      clearTimeout(waiting);
      // 1000 and 1001: the game said goodbye, or its page was closed.
      session.close(refused || code === 1000 || code === 1001, performance.now());
    });
    // Without a listener, a broken connection would stop the server. It is followed by 'close'.
    ws.on('error', () => {});
  });

  const ticks = setInterval(() => room.tick(performance.now()), 1000 / SEND_RATE);
  const beats = setInterval(() => {
    for (const ws of sockets.clients) {
      if (!alive.has(ws)) {
        ws.terminate();
        continue;
      }
      alive.delete(ws);
      ws.ping();
    }
  }, HEARTBEAT);
  const stop = (): void => {
    clearInterval(ticks);
    clearInterval(beats);
    for (const ws of sockets.clients) ws.terminate();
  };
  server.on('close', stop);
  return stop;
}
