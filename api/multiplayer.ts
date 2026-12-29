import { createServer } from 'node:http';
import { attachMultiplayer } from '../server/multiplayer.ts';

/*
 * The multiplayer as a function of Vercel. A connection lasts at most a few minutes there,
 * so the game opens a new one before that. The room lives in the memory of one instance:
 * if Vercel starts a second one, the people in each do not see each other.
 */
const server = createServer((_request, response) => {
  response.writeHead(426, { 'content-type': 'text/plain; charset=utf-8' }).end('Este endereço é só para o jogo.');
});
attachMultiplayer(server, '/api/multiplayer');

export default server;
