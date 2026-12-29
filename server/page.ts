import { MULTIPLAYER_PATH } from '../shared/protocol.ts';

/** Tells the game where the server is. A page without this tag is for playing alone. */
export const multiplayerTag = (url = MULTIPLAYER_PATH): string =>
  `<meta name="multiplayer" content="${url.replace(/[&"<>]/g, (c) => `&#${c.charCodeAt(0)};`)}" />`;

export const addTag = (html: string, url?: string): string =>
  html.includes('name="multiplayer"') ? html : html.replace('</head>', `  ${multiplayerTag(url)}\n  </head>`);
