import { FreeCamera } from './controls/freeCamera.ts';
import { Input } from './controls/input.ts';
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
import { placeTrees } from './world/trees.ts';

const CONTROLS: ControlList = [
  ['Mouse', 'Olhar em volta'],
  ['W A S D', 'Andar ou dirigir'],
  ['Shift', 'Correr'],
  ['Espaço', 'Pular ou puxar o freio de mão'],
  ['E', 'Entrar no carro ou sair dele'],
  ['R', 'Voltar à rua mais próxima'],
  ['Esc', 'Pausar'],
];

const hasWebGL = (): boolean => document.createElement('canvas').getContext('webgl2') !== null;

async function main(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
  const uiRoot = document.querySelector<HTMLElement>('#ui')!;
  const input = new Input(canvas);
  const ui = new Ui(uiRoot, CONTROLS, async () => {
    if (!(await input.lock())) ui.showLockRefused();
  });
  const query = new URLSearchParams(location.search);

  try {
    const manifest = await loadManifest();
    const stage = new Stage(canvas, manifest.bounds);
    const [physics, tiles] = await Promise.all([
      PhysicsWorld.create(manifest.bounds),
      Promise.all(manifest.tiles.map((t) => loadTile(t.file))),
    ]);
    const roads = new RoadIndex();
    for (const tile of tiles) roads.addTile(tile);
    for (const tile of tiles) {
      const trees = placeTrees(tile, tiles, roads);
      stage.addTile(tile, trees);
      physics.addTile(tile, trees);
    }

    const game = new Game(stage, input, ui, roads, physics, manifest.spawn);
    const debug = query.has('debug') ? new DebugPanel(uiRoot) : null;
    const colliders = debug ? new ColliderView(physics.world, stage.scene) : null;
    // ?livre flies over the city instead of playing, for inspecting the map.
    const free = query.has('livre') ? new FreeCamera(manifest.spawn.player) : null;
    if (debug) Object.assign(window, { terra: { stage, game, input, colliders, free } });

    document.addEventListener('pointerlockchange', () => ui.setPlaying(input.locked));
    ui.ready();

    startLoop({
      step: (dt) => {
        if (!input.locked || free) return;
        if (input.consume('KeyC')) colliders?.toggle();
        game.step(dt);
      },
      render: (frameTime, alpha) => {
        game.render(frameTime, alpha, !input.locked);
        free?.update(frameTime, input, stage.camera);
        input.endFrame();
        colliders?.update();
        stage.render();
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
