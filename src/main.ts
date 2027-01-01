import { FreeCamera } from './controls/freeCamera.ts';
import { Input } from './controls/input.ts';
import { TouchControls, goLandscape, isTouch } from './controls/touch.ts';
import { Sound } from './audio/sound.ts';
import { loadProfile, saveProfile } from './core/profile.ts';
import { loadSettings, saveSettings } from './core/settings.ts';
import type { Settings } from './core/settings.ts';
import { Connection, serverUrl } from './net/connection.ts';
import type { NetStatus } from './net/connection.ts';
import { RemotePlayers } from './net/remotePlayers.ts';
import { Game } from './core/game.ts';
import { keepWorn, loadPocket, savePocket } from './core/pocket.ts';
import { keepPictures, makeCode, readCode } from './core/recovery.ts';
import { MatchClient } from './play/matchClient.ts';
import { LOOK_KEYS, choiceOf } from '../shared/look.ts';
import { rainAt, rainedUntil, wetAt } from './core/weather.ts';
import { AFTERNOON_HOUR, hourAt } from './core/dayCycle.ts';
import { startLoop } from './core/loop.ts';
import { PhysicsWorld } from './physics/physicsWorld.ts';
import { ColliderView } from './render/colliderView.ts';
import { Stage } from './render/stage.ts';
import { drawPostcard, missingPhoto, savePhoto, savePostcard, smallPhoto } from './ui/photo.ts';
import { CityMap, colorOfPerson, placeAt } from './ui/cityMap.ts';
import { DebugPanel } from './ui/debugPanel.ts';
import { Ui } from './ui/ui.ts';
import type { ControlList } from './ui/ui.ts';
import { loadManifest, loadTile } from './world/mapLoader.ts';
import { RoadIndex } from './world/roadIndex.ts';
import { findSpots } from './world/spots.ts';
import { SurroundingsIndex } from './world/surroundingsIndex.ts';

const CONTROLS: ControlList = [
  ['A pé', [
    ['W A S D', 'Andar'],
    ['Shift', 'Correr'],
    ['Espaço', 'Pular'],
    ['E', 'Entrar no carro, pegar carona, sentar, comprar'],
    ['G com a câmera', 'A foto sai como cartão-postal'],
    ['T', 'Celular: câmera, entregas, desafios, jogos, chamar o carro'],
    ['F', 'Sentado a uma mesa: jogar dominó'],
    ['G', 'Pegar um instrumento e tocar'],
    ['B', 'Gestos: acenar, sambar, fazer pose. Na selfie, mudar a pose'],
    ['Q', 'Beber ou comer'],
    ['X', 'Largar o que está na mão'],
  ]],
  ['Na roda de samba', [
    ['1 a 7', 'Tocar um acorde ou uma batida'],
    ['Shift 1 a 7', 'Dedilhar, no violão e no cavaquinho'],
    ['Q', 'Entrar na roda, tocar sozinho e trocar de música'],
    ['F', 'Desafio de ritmo'],
    ['W A S D', 'Andar tocando: quem está perto vai atrás'],
    ['G', 'Guardar'],
  ]],
  ['Na sinuca', [
    ['Mouse', 'Mirar, ou A e D. Com Shift, bem devagar'],
    ['Espaço', 'Segure para a força e solte para tacar'],
    ['E', 'Sair da mesa'],
  ]],
  ['De bicicleta', [
    ['W A S D', 'Pedalar para onde a câmera olha'],
    ['Shift', 'Pedalar mais rápido'],
    ['Espaço', 'Frear'],
    ['H', 'Campainha'],
    ['T', 'Começar ou parar o turno de entregas'],
    ['E', 'Descer, devagar'],
  ]],
  ['No carro', [
    ['W A S D', 'Acelerar, frear e virar'],
    ['Espaço', 'Freio de mão'],
    ['H', 'Buzina'],
    ['T', 'Começar ou parar o turno de táxi'],
    ['F', 'Trocar de lugar, na carona'],
    ['E', 'Sair, com o carro parado'],
  ]],
  ['Sempre', [
    ['Mouse', 'Olhar em volta'],
    ['/ ou Enter', 'Conversar'],
    ['M', 'Mapa do Centro'],
    ['Tab', 'Quem está na cidade'],
    ['N', 'Ligar ou desligar o som'],
    ['K', 'Mostrar ou esconder as teclas'],
    ['Esc', 'Pausar. No menu, Renascer volta à rua mais próxima'],
  ]],
];

const TOUCH_CONTROLS: ControlList = [
  ['A pé', [
    ['Lado esquerdo', 'Arraste para andar, e até a borda para correr'],
    ['Lado direito', 'Arraste para olhar em volta'],
    ['Botões', 'Aparecem conforme o que dá para fazer ali'],
  ]],
  ['No carro', [
    ['Lado esquerdo', 'Arraste para virar'],
    ['Pedais', 'Acelerar, frear e dar ré'],
  ]],
  ['No iPhone', [
    ['Tela cheia', 'No Safari, toque em Compartilhar e em Adicionar à Tela de Início'],
  ]],
];

const STATUS: Record<Exclude<NetStatus, 'online'>, string> = {
  connecting: 'Entrando na cidade dos outros jogadores…',
  offline: 'Sem contato com o servidor. Você joga sozinho enquanto tentamos de novo.',
  full: 'A cidade está cheia. Você joga sozinho por enquanto.',
  version: 'O jogo foi atualizado. Recarregue a página para jogar com os outros.',
};

/** The names on the map and over the people are drawn, so the letters have to be there before. */
const FONTS = ['16px "Barlow Semi Condensed"', 'bold 16px "Barlow Semi Condensed"', '16px Bungee'];

/** Distance from the centre of the small map to its edge, in metres. */
const MAP_RANGE = { walk: 60, car: 95 };

const hasWebGL = (): boolean => document.createElement('canvas').getContext('webgl2') !== null;

async function main(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
  const uiRoot = document.querySelector<HTMLElement>('#ui')!;
  const touch = isTouch();
  const input = new Input(canvas, touch);
  let profile = loadProfile();
  const settings = loadSettings(touch);
  const pocket = loadPocket();
  keepWorn(pocket, profile.look);
  const sound = new Sound(settings.volume);
  input.sensitivity = settings.sensitivity;
  let connection: Connection | null = null;
  let started = false;
  /** Clock of the server minus the one of this computer, so that everybody has the same hour. */
  let clockError = 0;
  let onLook = (): void => {};
  let onSay = (_text: string): void => {};
  let onRespawn = (): void => {};
  let onGraphics = (_settings: Settings): void => {};
  const ui = new Ui(uiRoot, touch ? TOUCH_CONTROLS : CONTROLS, profile, settings, {
    onSettings(next) {
      saveSettings(next);
      sound.setVolume(next.volume);
      input.sensitivity = next.sensitivity;
      onGraphics(next);
    },
    onSay: (text) => onSay(text),
    onRespawn: () => onRespawn(),
    onClick: () => sound.play('click'),
    onLandscape: () => void goLandscape(),
    shop: {
      money: () => pocket.money,
      owns: (id) => pocket.owned.includes(id),
      buy({ id, price }) {
        if (pocket.money < price || pocket.owned.includes(id)) return;
        pocket.money -= price;
        pocket.owned.push(id);
        savePocket(pocket);
        sound.start();
        sound.play('coin');
      },
    },
    progress: {
      code: () => makeCode({ profile, pocket }),
      read: (text) => readCode(text, missingPhoto()),
      restore(next) {
        keepPictures(next.pocket, pocket);
        saveProfile(next.profile);
        savePocket(next.pocket);
        // Everything starts again with what was saved.
        location.reload();
      },
    },
    async onStart() {
      sound.start();
      if (touch) void goLandscape();
      started = true;
      connection?.setProfile(profile);
      if (!(await input.lock())) ui.showLockRefused();
    },
    onProfile(next) {
      const looks = next.look !== profile.look;
      const changed = LOOK_KEYS.filter((k) => next.look[k] !== profile.look[k]);
      if (changed.length === 1 && changed[0] === 'carHorn') {
        sound.start();
        sound.honk(choiceOf(next.look, 'carHorn'));
      }
      profile = next;
      saveProfile(profile);
      if (looks) onLook();
      if (started) connection?.setProfile(profile);
    },
  }, touch);
  if (touch) new TouchControls(input, canvas, uiRoot);
  const query = new URLSearchParams(location.search);

  try {
    const manifest = await loadManifest();
    const stage = new Stage(canvas, settings, touch);
    let drawn = settings;
    onGraphics = (next) => {
      // The volume also comes here, and must not start the resolution again.
      if (next.graphics !== drawn.graphics || next.autoResolution !== drawn.autoResolution) stage.setGraphics(next);
      drawn = next;
    };
    const [physics, tiles] = await Promise.all([
      PhysicsWorld.create(manifest.area, manifest.terrain),
      Promise.all(manifest.tiles.map((t) => loadTile(t.file))),
      // Without them, the game goes on with other letters.
      Promise.allSettled(FONTS.map((f) => document.fonts.load(f, 'ãç'))),
    ]);
    const roads = new RoadIndex();
    for (const tile of tiles) {
      roads.addTile(tile);
      physics.addTile(tile);
    }
    stage.addMap(manifest, tiles);

    const others = new RemotePlayers(stage.scene);
    const clock = (): number => Date.now() + clockError;
    // ?hora=21.5 stops the city at one hour, for inspecting.
    const asked = Number(query.get('hora') ?? NaN);
    const hourNow = (): number => (asked >= 0 && asked < 24 ? asked : hourAt(clock()));
    // ?chuva=1 makes it rain all the time, and ?chuva=0 never.
    const storm = query.has('chuva') ? Math.min(1, Math.max(0, Number(query.get('chuva')) || 0)) : null;
    const sky = { rain: 0, wet: 0, rained: 0 };
    const lookUp = (): void => {
      const now = clock() / 1000;
      Object.assign(sky, { rain: storm ?? rainAt(now), wet: storm ?? wetAt(now), rained: storm === null ? rainedUntil(now) : now % 1e6 * storm });
    };
    lookUp();
    const matches = new MatchClient((message) => connection?.tell(message), clock, () => profile.nick);
    const game = new Game({ stage, input, ui, roads, physics, others, sound, clock, hour: hourNow, weather: () => sky, tiles, pocket, matches, surroundings: new SurroundingsIndex(tiles), spots: findSpots(tiles), sendStrum: (code) => connection?.strum(code), askRide: (to) => connection?.ride(to) }, manifest.spawn);
    const map = new CityMap(ui.smallMap, ui.largeMap, tiles, manifest.bounds, manifest.area);
    game.setLook(profile.look);
    onLook = () => game.setLook(profile.look);

    const url = serverUrl();
    let self = { id: 0, nick: profile.nick };
    let placed = false;
    let room = '';
    const showOnline = (): void => {
      const n = others.count;
      ui.setOnline(`Você está na cidade como ${self.nick}, ${n === 0 ? 'por enquanto sem outros jogadores' : n === 1 ? 'com mais 1 pessoa' : `com mais ${n} pessoas`}.`, n + 1);
    };
    if (url) {
      ui.chat.set({ available: true });
      onSay = (text) => {
        if (!connection?.say(text)) ui.chat.tell('Sem contato com o servidor: ninguém recebeu a mensagem.');
      };
      connection = new Connection(url, { people: () => others.count + 1, isTied: () => game.isSharingCar || matches.isTied }, (message) => {
        if (message.t === 'leave' && others.nickOf(message.id)) ui.chat.tell(`${others.nickOf(message.id)} saiu.`);
        if (message.t === 'player' && message.p.id !== self.id && !others.nickOf(message.p.id)) {
          ui.chat.tell(`${message.p.nick} chegou à cidade.`);
          sound.play('arrive');
        }
        others.receive(message, performance.now());
        if (message.t === 'match' || message.t === 'unmatch' || message.t === 'hand') matches.hear(message);
        if (message.t === 'strum') game.hearStrum(message.id, message.c);
        if (message.t === 'chat') {
          const mine = message.id === self.id;
          if (mine) game.say(message.text);
          else sound.play('message');
          ui.chat.add(mine ? self.nick : (others.nickOf(message.id) ?? 'Alguém'), colorOfPerson(message.id), message.text);
        }
        if (message.t === 'slow') ui.chat.tell('Muitas mensagens seguidas. Espere um pouco e mande de novo.');
        if (message.t === 'ride' && message.id === self.id) game.setRide(message.to);
        if (message.t === 'welcome') {
          self = { id: message.id, nick: message.nick };
          matches.connected(message.id);
          clockError = (message.clock || Date.now()) - Date.now();
          if (room && room !== message.room && message.players.length) ui.chat.tell(message.players.length === 1 ? 'Você encontrou mais 1 pessoa.' : `Você encontrou mais ${message.players.length} pessoas.`);
          room = message.room;
          // Only at the start: a reconnection must not move anybody.
          if (!placed) game.sim.spread(message.slot);
          placed = true;
          game.setRide(message.ride);
        }
        if (message.t === 'player' && message.p.id === self.id) self.nick = message.p.nick;
        if (message.t !== 'states') showOnline();
      }, (status) => {
        if (status === 'online') return;
        others.clear();
        matches.disconnected();
        if (status !== 'connecting') placed = true;
        ui.setOnline(STATUS[status], null);
      });
    }
    let listed = false;
    let oddFrame = false;
    const debug = query.has('debug') ? new DebugPanel(uiRoot) : null;
    const colliders = debug ? new ColliderView(physics.world, stage.scene) : null;
    // ?livre flies over the city instead of playing, for inspecting the map.
    const free = query.has('livre') ? new FreeCamera(manifest.spawn.player, physics.terrain) : null;
    if (debug) Object.assign(window, { terra: { stage, game, input, colliders, free, others, matches, pocket } });

    onRespawn = () => game.respawn();
    input.onLock = (playing) => ui.setPlaying(playing);
    ui.setHour(hourNow(), sky.rain > 0.1);
    ui.ready();

    startLoop({
      step: (dt) => {
        if (!input.locked || free) return;
        if (input.consume('KeyC')) colliders?.toggle();
        if (input.consume('KeyM')) ui.toggleAtlas();
        if (input.consume('KeyN')) ui.toggleSound();
        if (input.consume('KeyK')) ui.toggleKeys();
        game.step(dt);
      },
      render: (frameTime, alpha) => {
        const now = performance.now(), hour = hourNow();
        lookUp();
        ui.setHour(hour, sky.rain > 0.1);
        if (ui.customizing) stage.setHour(AFTERNOON_HOUR);
        else stage.setHour(hour, sky.rain, sky.wet);
        // Before the game, because the player may be in the car of somebody.
        others.update(now, frameTime, game.place.x, game.place.z, game.ownCar);
        game.render(frameTime, alpha, !input.locked, ui.portrait, ui.covered);
        connection?.update(now, () => game.readState());
        const list = url !== null && input.isDown('Tab');
        if (list || listed) ui.setPlayers(self, list ? others.list() : null);
        listed = list;
        oddFrame = !oddFrame;
        if (input.locked && oddFrame) {
          const scene = { player: game.place, yaw: game.camera.yaw, car: game.parkedCar, bike: game.sim.bike, goal: game.activities.goal, others: others.list().filter((o) => !others.hidden.has(o.id)) };
          if (ui.atlasOpen) map.drawLarge(scene);
          else map.drawSmall(scene, game.sim.mode === 'walk' ? MAP_RANGE.walk : MAP_RANGE.car);
        }
        ui.update(frameTime);
        free?.update(frameTime, input, stage.camera);
        input.endFrame();
        colliders?.update();
        stage.render(frameTime);
        // In the same frame, or the picture would already be gone.
        if (game.activities.takePhoto()) {
          const shot = game.readShot(), quest = shot && game.adventures.judge(shot);
          ui.flash();
          const where = placeAt(game.place.x, game.place.z) || 'Centro de Sorocaba';
          if (game.activities.postcard) {
            const card = drawPostcard(canvas, where, hour);
            ui.showCard(card, null);
            void savePostcard(card, where, hour, touch).then((share) => {
              if (share) ui.showCard(card, share);
              game.notify(share ? 'Toque no cartão-postal para compartilhar' : 'Cartão-postal salvo nos downloads');
            });
          } else {
            savePhoto(canvas, where, hour);
            game.notify('Foto salva nos downloads');
          }
          if (quest) game.adventures.keepPhoto(quest.id, smallPhoto(canvas));
        }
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
