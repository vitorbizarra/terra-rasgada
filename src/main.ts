import { FreeCamera } from './controls/freeCamera.ts';
import { Input } from './controls/input.ts';
import { loadProfile, saveProfile } from './core/profile.ts';
import { Connection, serverUrl } from './net/connection.ts';
import type { NetStatus } from './net/connection.ts';
import { RemotePlayers } from './net/remotePlayers.ts';
import { Game } from './core/game.ts';
import { startLoop } from './core/loop.ts';
import { PhysicsWorld } from './physics/physicsWorld.ts';
import { ColliderView } from './render/colliderView.ts';
import { Stage } from './render/stage.ts';
import { DebugPanel } from './ui/debugPanel.ts';
import { Ui } from './ui/ui.ts';
import type { ControlList } from './ui/ui.ts';
import { loadManifest, loadTile } from './world/mapLoader.ts';
import { RoadIndex } from './world/roadIndex.ts';

const CONTROLS: ControlList = [
  ['Mouse', 'Olhar em volta'],
  ['W A S D', 'Andar ou dirigir'],
  ['Shift', 'Correr'],
  ['Espaço', 'Pular ou puxar o freio de mão'],
  ['E', 'Entrar no carro ou sair dele'],
  ['R', 'Voltar à rua mais próxima'],
  ['Tab', 'Ver quem está na cidade'],
  ['Esc', 'Pausar'],
];

const STATUS: Record<Exclude<NetStatus, 'online'>, string> = {
  connecting: 'Entrando na cidade dos outros jogadores…',
  offline: 'Sem contato com o servidor. Você joga sozinho enquanto tentamos de novo.',
  full: 'A cidade está cheia. Você joga sozinho por enquanto.',
  version: 'O jogo foi atualizado. Recarregue a página para jogar com os outros.',
};

const hasWebGL = (): boolean => document.createElement('canvas').getContext('webgl2') !== null;

async function main(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
  const uiRoot = document.querySelector<HTMLElement>('#ui')!;
  const input = new Input(canvas);
  let profile = loadProfile();
  let connection: Connection | null = null;
  let started = false;
  let onLook = (): void => {};
  const ui = new Ui(uiRoot, CONTROLS, profile, {
    async onStart() {
      started = true;
      connection?.setProfile(profile);
      if (!(await input.lock())) ui.showLockRefused();
    },
    onProfile(next) {
      const looks = next.look !== profile.look;
      profile = next;
      saveProfile(profile);
      if (looks) onLook();
      if (started) connection?.setProfile(profile);
    },
  });
  const query = new URLSearchParams(location.search);

  try {
    const manifest = await loadManifest();
    const stage = new Stage(canvas);
    const [physics, tiles] = await Promise.all([
      PhysicsWorld.create(manifest.bounds, manifest.terrain),
      Promise.all(manifest.tiles.map((t) => loadTile(t.file))),
    ]);
    const roads = new RoadIndex();
    for (const tile of tiles) {
      roads.addTile(tile);
      physics.addTile(tile);
    }
    stage.addMap(manifest, tiles);

    const game = new Game(stage, input, ui, roads, physics, manifest.spawn);
    game.setLook(profile.look);
    onLook = () => game.setLook(profile.look);

    const others = new RemotePlayers(stage.scene);
    const url = serverUrl();
    let self = { id: 0, nick: profile.nick };
    let placed = false;
    const showOnline = (): void => {
      const n = others.count;
      ui.setOnline(`Você está na cidade como ${self.nick}, ${n === 0 ? 'por enquanto sem outros jogadores' : n === 1 ? 'com mais 1 pessoa' : `com mais ${n} pessoas`}.`);
    };
    if (url) {
      connection = new Connection(url, (message) => {
        others.receive(message, performance.now());
        if (message.t === 'welcome') {
          self = { id: message.id, nick: message.nick };
          // Only at the start: a reconnection must not move anybody.
          if (!placed) game.sim.spread(message.slot);
          placed = true;
        }
        if (message.t === 'player' && message.p.id === self.id) self.nick = message.p.nick;
        if (message.t !== 'states') showOnline();
      }, (status) => {
        if (status === 'online') return;
        others.clear();
        if (status !== 'connecting') placed = true;
        ui.setOnline(STATUS[status]);
      });
    }
    let listed = false;
    const debug = query.has('debug') ? new DebugPanel(uiRoot) : null;
    const colliders = debug ? new ColliderView(physics.world, stage.scene) : null;
    // ?livre flies over the city instead of playing, for inspecting the map.
    const free = query.has('livre') ? new FreeCamera(manifest.spawn.player, physics.terrain) : null;
    if (debug) Object.assign(window, { terra: { stage, game, input, colliders, free, others } });

    document.addEventListener('pointerlockchange', () => ui.setPlaying(input.locked));
    ui.ready();

    startLoop({
      step: (dt) => {
        if (!input.locked || free) return;
        if (input.consume('KeyC')) colliders?.toggle();
        game.step(dt);
      },
      render: (frameTime, alpha) => {
        game.render(frameTime, alpha, !input.locked, ui.preview, ui.covered);
        const now = performance.now();
        const { x, z } = game.sim.mode === 'drive' ? game.vehicle.position : game.walker;
        others.update(now, frameTime, x, z);
        connection?.update(now, () => game.readState());
        const list = url !== null && input.isDown('Tab');
        if (list || listed) ui.setPlayers(self.nick, list ? others.list() : null);
        listed = list;
        free?.update(frameTime, input, stage.camera);
        input.endFrame();
        colliders?.update();
        stage.render(frameTime);
        debug?.update(frameTime, stage.renderer, stage.camera.position.x, stage.camera.position.z);
      },
    });
  } catch (error) {
    console.error(error);
    ui.fail(
      hasWebGL()
        ? 'Não foi possível carregar a cidade. Recarregue a página para tentar de novo.'
        : 'Este navegador está sem WebGL 2. Ative a aceleração de hardware ou use outro navegador.',
    );
  }
}

void main();
