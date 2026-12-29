import { FreeCamera } from './controls/freeCamera.ts';
import { Input } from './controls/input.ts';
import { startLoop } from './core/loop.ts';
import { Stage } from './render/stage.ts';
import { DebugPanel } from './ui/debugPanel.ts';
import { Ui } from './ui/ui.ts';
import type { ControlList } from './ui/ui.ts';
import { loadManifest, loadTile } from './world/mapLoader.ts';
import { RoadIndex, createRoadHit } from './world/roadIndex.ts';
import { placeTrees } from './world/trees.ts';

const CONTROLS: ControlList = [
  ['Mouse', 'Olhar em volta'],
  ['W A S D', 'Voar'],
  ['Q / E', 'Descer e subir'],
  ['Shift', 'Voar mais rápido'],
  ['Esc', 'Pausar'],
];

/** Beyond this distance from the kerb, no street name is shown. */
const STREET_NAME_RANGE = 12;

async function main(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
  const uiRoot = document.querySelector<HTMLElement>('#ui')!;
  const input = new Input(canvas);
  const ui = new Ui(uiRoot, CONTROLS, async () => {
    if (!(await input.lock())) ui.showLockRefused();
  });

  try {
    const manifest = await loadManifest();
    const stage = new Stage(canvas, manifest.bounds);
    const tiles = await Promise.all(manifest.tiles.map((t) => loadTile(t.file)));
    const roads = new RoadIndex();
    for (const tile of tiles) roads.addTile(tile);
    for (const tile of tiles) stage.addTile(tile, placeTrees(tile, tiles, roads));

    const debug = new URLSearchParams(location.search).has('debug') ? new DebugPanel(uiRoot) : null;
    const free = new FreeCamera(manifest.spawn.player);
    const hit = createRoadHit();
    if (debug) Object.assign(window, { terra: { stage, free, roads } });

    document.addEventListener('pointerlockchange', () => ui.setPlaying(input.locked));
    ui.ready();

    startLoop({
      step: () => {},
      render: (frameTime) => {
        free.update(frameTime, input, stage.camera);
        input.endFrame();
        const p = free.position;
        // Shadows follow the point that the camera is looking at.
        const reach = Math.min(110, p.y * 1.6);
        stage.setFocus(p.x - Math.sin(free.yaw) * reach, 0, p.z - Math.cos(free.yaw) * reach);
        roads.nearest(p.x, p.z, hit, (r) => r.name !== null);
        const close = hit.road !== null && hit.distance < hit.road.width / 2 + STREET_NAME_RANGE;
        ui.setStreet(close ? hit.road!.name! : '');
        stage.render();
        debug?.update(frameTime, stage.renderer, p.x, p.z);
      },
    });
  } catch (error) {
    console.error(error);
    ui.fail('Não foi possível carregar a cidade. Recarregue a página para tentar de novo.');
  }
}

void main();
