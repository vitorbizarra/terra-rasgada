import { INSTRUMENTS, INSTRUMENT_KINDS, SONGS, hasChords, hasPart } from '../../shared/samba.ts';
import type { Instrument } from '../../shared/samba.ts';
import { instrumentLock } from '../../shared/prices.ts';
import { strumCode } from '../../shared/things.ts';
import type { Act, Emote, Gesture, Item } from '../../shared/things.ts';
import type { Effect } from '../audio/sound.ts';
import { PLAYER } from '../config/tuning.ts';
import type { Input } from '../controls/input.ts';
import type { Action } from '../ui/ui.ts';
import type { Icon } from '../ui/icons.ts';
import type { Door, Good, Perch, Shop, Spots } from '../world/spots.ts';
import { savePocket } from './pocket.ts';
import type { Pocket } from './pocket.ts';
import type { Simulation } from './simulation.ts';

/** What the activities need from the rest of the game. */
export interface World {
  sim: Simulation;
  spots: Spots;
  pocket: Pocket;
  /** Places to visit. */
  places: readonly string[];
  /** The song that somebody plays by, from 1, or 0. */
  songNear(): number;
  isTaken(perch: Perch): boolean;
  /** Somebody sits in the own car. */
  isCarBusy(): boolean;
  notify(text: string): void;
  play(effect: Effect): void;
  /** Sounds a chord or a beat here and for the others. */
  strum(kind: Instrument, code: number): void;
  /** People around answer what the player does. */
  greet?(emote: Emote): void;
  /** Shops that are not always there. */
  stalls?(): readonly Shop[];
}

export interface Option { label: string; note?: string; off?: boolean; act(): void }
/** A list to choose from with the numbers: the phone, or the board of a shop. */
export interface Sheet { kind: 'phone' | 'board'; title: string; detail?: string; options: Option[]; close: string; pictures?: { src: string; name: string }[] }
/** Something that the key E does here. */
export interface Target { x: number; y: number; z: number; distance: number; title: string; detail: string; name: string; act(): void }
/** Where the player has to go. */
export interface Goal { x: number; y: number; z: number; text: string }
/** Something else that the key E can do, within `reach` metres. */
export interface Offering extends Omit<Target, 'x' | 'y' | 'z' | 'distance'> { at: { x: number; y: number; z: number }; reach: number }
/** What the rest of the game adds to the activities: see src/play/adventures.ts. */
export interface Extras {
  readonly goal: Goal | null;
  readonly special: Action[] | null;
  readonly extra: Action[];
  menu(): Option[];
  offerings(): Offering[];
  step(input: Input, dt: number): boolean;
  toggleTaxi(): void;
  /** The bicycle carries orders. */
  readonly loaded: boolean;
  toggleCourier(): void;
}
interface Job { shop: Shop; door: Door; pay: number; limit: number; left: number; picked: boolean }

interface Use { verb: string; uses: number; icon: Icon; sound: Effect }
const DRINK: Use = { verb: 'Beber', uses: 4, icon: 'cup', sound: 'sip' };
const FOOD: Use = { verb: 'Comer', uses: 3, icon: 'food', sound: 'bite' };
const USES: Partial<Record<Item, Use>> = {
  coffee: DRINK, soda: DRINK, water: DRINK, cane: DRINK, beer: DRINK, copao: { ...DRINK, uses: 6 }, caipirinha: DRINK, cachaca: { ...DRINK, uses: 1 }, snack: FOOD, icecream: FOOD, pastel: FOOD, apple: FOOD,
  flower: { verb: 'Cheirar', uses: Infinity, icon: 'flower', sound: 'sniff' },
};
const USE_TIME = 1.2;
/** Seconds of the gestures that end by themselves. */
const EMOTE_TIMES: Partial<Record<Emote, number>> = { wave: 2.6, kiss: 2.6, cheer: 4, point: 4 };
const EMOTES: readonly [Emote, string][] = [['wave', 'Acenar'], ['clap', 'Bater palmas'], ['dance', 'Dançar'], ['samba', 'Sambar'], ['cheer', 'Comemorar'], ['pose', 'Fazer pose'], ['point', 'Apontar'], ['kiss', 'Mandar beijo']];
/** The free hand, in a selfie. */
const SELFIES = ['selfie', 'peace', 'hug'] as const;
const TIP = 5;
const VISIT_PRIZE = 10;
/** A shop closes its board when the customer is this far from it. */
const SHOP_RANGE = 2.6;
/** Closer than this, a delivery is not worth the trip. */
const SHORTEST_JOB = 70;

const reais = (n: number): string => `R$ ${n}`;
const minutes = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** Everything to do in the city on foot: sit, eat, drink, play, take pictures and deliver. */
export class Activities {
  /** What the camera of the phone shows. */
  photo: 'front' | 'selfie' | null = null;
  target: Target | null = null;
  private page: (() => Sheet) | null = null;
  /** The next picture is a postcard. */
  postcard = false;
  private shutter = false;
  private item: Item = 'none';
  private left = 0;
  private useTime = 0;
  private selfie = 0;
  private emote: Emote | null = null;
  private emoteTime = 0;
  /** What the player plays, and the song that it plays by itself, from 1. */
  instrument: Instrument | null = null;
  song = 0;
  private job: Job | null = null;
  private offers: Job[] = [];
  extras: Extras | null = null;
  private readonly world: World;
  private readonly random: () => number;

  constructor(world: World, random: () => number = Math.random) {
    this.world = world;
    this.random = random;
  }

  get gesture(): Gesture {
    const { perch, cycling } = this.world.sim;
    if (cycling) return { posture: 'bike', act: 'none', item: this.carrying || this.extras?.loaded ? 'parcel' : 'none' };
    const act: Act = this.instrument ? 'play' : this.photo === 'selfie' ? SELFIES[this.selfie]! : this.photo || this.sheet?.kind === 'phone' ? 'phone' : this.useTime > 0 ? 'use' : (this.emote ?? 'none');
    return { posture: perch ? (perch.floor ? 'floor' : 'sit') : 'stand', act, item: this.carrying ? 'parcel' : (this.instrument ?? this.item) };
  }

  get sheet(): Sheet | null {
    return this.page?.() ?? null;
  }

  get money(): number {
    return this.world.pocket.money;
  }

  /** With a delivery of the phone. */
  get busy(): boolean {
    return this.job !== null;
  }

  private get carrying(): boolean {
    return this.job?.picked === true;
  }

  get goal(): Goal | null {
    const { job } = this;
    if (!job) return this.extras?.goal ?? null;
    const to = job.picked ? job.door : job.shop;
    return { x: to.x, y: to.y, z: to.z, text: job.picked ? `Entregar: ${to.name}, ${job.left > 0 ? minutes(job.left) : 'atrasado'}` : `Buscar: ${to.name}` };
  }

  /** True once, when somebody pressed the shutter. */
  takePhoto(): boolean {
    const { shutter } = this;
    this.shutter = false;
    return shutter;
  }

  /** Shows a page, on the phone or as a board. */
  readonly open = (page: () => Sheet): void => {
    this.page = page;
  };

  close(): void {
    this.page = null;
  }

  /** The keys of this step. The rest of the game reads what is left. */
  step(input: Input, dt = 0): void {
    if (this.extras?.step(input, dt)) return;
    const digit = input.consumeDigit();
    const { sim } = this.world;
    if (sim.mode !== 'walk') {
      if (!input.consume('KeyT')) return;
      if (this.extras && sim.mode === 'drive') this.extras.toggleTaxi();
      else this.world.notify('Desça do carro para usar o celular');
      return;
    }
    if (sim.cycling) {
      if (input.consume('KeyT')) this.extras?.toggleCourier();
      for (const key of ['KeyB', 'KeyG', 'KeyQ', 'KeyX']) if (input.consume(key)) this.world.notify('Desça da bicicleta primeiro');
      return;
    }
    if (input.consume('KeyT')) this.togglePhone();
    if (this.photo === 'selfie' && input.consume('KeyB')) this.selfie = (this.selfie + 1) % SELFIES.length;
    if (input.consume('KeyB')) this.toggleGestures();
    if (this.photo && input.consume('KeyG')) {
      this.postcard = !this.postcard;
      this.world.notify(this.postcard ? 'A próxima foto sai como cartão-postal' : 'Foto comum');
    }
    if (input.consume('KeyG')) this.toggleMusic();
    if (input.consume('KeyX')) this.putAway();
    const click = input.consume('Click');
    if (this.photo) {
      if (click || input.consume('Space')) this.shoot();
      if (input.consume('KeyF')) this.photo = this.photo === 'front' ? 'selfie' : 'front';
      return;
    }
    const { instrument } = this;
    if (instrument) {
      if (input.consume('KeyQ')) this.nextSong();
      if (digit > 0 && digit <= INSTRUMENTS[instrument].hits.length) {
        this.song = 0;
        this.world.strum(instrument, strumCode(digit - 1, hasChords(instrument) && (input.isDown('ShiftLeft') || input.isDown('ShiftRight')) ? 'pick' : 'strum'));
      }
      return;
    }
    if (input.consume('KeyQ')) this.use();
    if (digit > 0) this.choose(digit);
  }

  private choose(digit: number): void {
    const option = this.sheet?.options[digit - 1];
    if (!option) return;
    if (option.off) this.world.play('refused');
    else {
      this.world.play('click');
      option.act();
    }
  }

  /** The key E. `car` is how far the closest car is. False when it has nothing to do with this. */
  interact(car: number): boolean {
    const { sim } = this.world;
    if (this.photo) {
      this.photo = null;
      return true;
    }
    if (this.page && this.sheet?.kind === 'board') {
      this.page = null;
      return true;
    }
    if (sim.perch) {
      sim.stand();
      return true;
    }
    if (!this.target || this.target.distance > car) return false;
    this.target.act();
    this.target = null;
    return true;
  }

  /** Nothing of this goes on inside a car, except the delivery. */
  stop(): void {
    this.page = this.photo = this.emote = this.instrument = null;
    this.song = 0;
    this.useTime = 0;
  }

  update(dt: number, place: string): void {
    const { sim } = this.world;
    if (this.job?.picked) this.job.left = Math.max(0, this.job.left - dt);
    if (sim.mode !== 'walk') {
      if (this.page || this.photo || this.instrument || this.emote) this.stop();
      this.target = null;
      this.visit(place);
      return;
    }
    if (this.useTime > 0 && (this.useTime -= dt) <= 0) this.finishUse();
    if (this.emote && (this.emoteTime -= dt) <= 0) this.emote = null;
    // Dancing goes along with walking, as behind a bloco.
    if (sim.player.speed > (this.emote === 'samba' || this.emote === 'dance' ? PLAYER.walkSpeed * 1.3 : 0.5)) this.emote = null;
    this.visit(place);
    this.target = this.findTarget();
  }

  // --- What is around

  private findTarget(): Target | null {
    const { sim, spots, isTaken } = this.world;
    if (sim.perch || this.photo) return null;
    const p = sim.player.body.translation();
    const feet = p.y - PLAYER.halfHeight - PLAYER.radius;
    let best: Target | null = null;
    const offer = (at: { x: number; y: number; z: number }, reach: number, what: Omit<Target, 'x' | 'y' | 'z' | 'distance'>): void => {
      const distance = Math.hypot(at.x - p.x, at.z - p.z);
      if (distance < reach && distance < (best?.distance ?? Infinity) && Math.abs(at.y - feet) < 1.4) best = { x: at.x, y: at.y, z: at.z, distance, ...what };
    };
    const { job } = this;
    // The delivery comes first: its shop also sells other things.
    if (job) {
      if (job.picked) offer(job.door, PLAYER.reach * 1.6, { title: 'Entregar', detail: job.door.name, name: 'Entregar', act: () => this.deliver() });
      else offer(job.shop, PLAYER.reach * 1.3, { title: 'Pegar a encomenda', detail: job.shop.name, name: 'Pegar', act: () => this.pickUp() });
      if (best) return best;
    }
    if (sim.cycling) return null;
    for (const { at, reach, ...what } of this.extras?.offerings() ?? []) offer(at, reach, what);
    for (const shop of [...spots.shops, ...(this.world.stalls?.() ?? [])]) offer(shop, PLAYER.reach, { title: shop.name, detail: 'Ver o que tem', name: 'Comprar', act: () => (this.page = () => this.board(shop)) });
    if (this.item === 'empty') for (const bin of spots.bins) offer(bin, PLAYER.reach, { title: 'Jogar na lixeira', detail: '', name: 'Jogar fora', act: () => this.recycle() });
    for (const perch of spots.perches) {
      if (Math.abs(perch.x - p.x) < PLAYER.reach && Math.abs(perch.z - p.z) < PLAYER.reach && !isTaken(perch)) offer(perch, PLAYER.reach, { title: 'Sentar', detail: '', name: 'Sentar', act: () => this.sit(perch) });
    }
    return best;
  }

  private sit(perch: Perch): void {
    if (this.world.sim.sit(perch)) this.emote = null;
  }

  private visit(place: string): void {
    const { pocket, places, notify, play } = this.world;
    if (!places.includes(place) || pocket.places.includes(place)) return;
    pocket.places.push(place);
    const all = places.every((p) => pocket.places.includes(p));
    this.earn(all ? VISIT_PRIZE * 5 : VISIT_PRIZE);
    notify(all ? `Você conheceu o Centro inteiro! Ganhou ${reais(VISIT_PRIZE * 5)}` : `Lugar novo: ${place}. Ganhou ${reais(VISIT_PRIZE)}`);
    play('coin');
  }

  /** Adds to the money, or takes from it, and saves everything. */
  earn(amount: number): void {
    const { pocket } = this.world;
    pocket.money = Math.max(0, pocket.money + amount);
    savePocket(pocket);
  }

  // --- Food and drinks

  private board(shop: Shop): Sheet {
    const { sim, pocket } = this.world;
    const p = sim.player.body.translation();
    if (Math.hypot(shop.x - p.x, shop.z - p.z) > SHOP_RANGE) this.page = null;
    return {
      kind: 'board', title: shop.name, detail: `Você tem ${reais(pocket.money)}`, close: 'E',
      options: shop.goods.map((good) => ({ label: good.name, note: reais(good.price), off: pocket.money < good.price, act: () => this.buy(good) })),
    };
  }

  private buy(good: Good): void {
    const { notify, play } = this.world;
    if (this.carrying) {
      notify('Suas mãos estão ocupadas com a entrega');
      return;
    }
    this.earn(-good.price);
    this.item = good.item;
    this.left = USES[good.item]?.uses ?? Infinity;
    this.instrument = null;
    this.song = 0;
    this.useTime = 0;
    this.page = null;
    play('coin');
    notify(`Você comprou: ${good.name}`);
  }

  private use(): void {
    const use = USES[this.item];
    if (!use || this.useTime > 0 || this.carrying || this.sheet?.kind === 'phone') return;
    this.emote = null;
    this.useTime = USE_TIME;
    this.world.play(use.sound);
  }

  private finishUse(): void {
    if (--this.left > 0 || this.item === 'none') return;
    this.item = 'empty';
    this.world.notify('Acabou. Jogue o lixo em uma lixeira');
  }

  private recycle(): void {
    this.item = 'none';
    this.earn(1);
    this.world.play('drop');
    this.world.notify(`A praça agradece. Ganhou ${reais(1)}`);
  }

  private putAway(): void {
    if (this.carrying) this.world.notify('Para desistir da entrega, use o celular');
    else if (this.item !== 'none') {
      this.item = 'none';
      this.useTime = 0;
    }
  }

  // --- Music

  private toggleMusic(): void {
    if (this.instrument) {
      this.instrument = null;
      this.song = 0;
      return;
    }
    if (this.sheet?.title === 'Instrumentos') {
      this.page = null;
      return;
    }
    if (this.carrying) {
      this.world.notify('Suas mãos estão ocupadas com a entrega');
      return;
    }
    this.stop();
    this.page = () => ({
      kind: 'board', title: 'Instrumentos', close: 'G',
      options: INSTRUMENT_KINDS.map((kind) => {
        const { pocket, notify } = this.world, lock = instrumentLock(kind), locked = lock !== null && !pocket.owned.includes(lock.id);
        return { label: INSTRUMENTS[kind].name, note: locked ? reais(lock.price) : '', off: locked && pocket.money < lock.price, act: () => {
          if (locked) {
            pocket.owned.push(lock.id);
            this.earn(-lock.price);
            this.world.play('coin');
            notify(`Você comprou: ${INSTRUMENTS[kind].name}`);
          }
          this.stop();
          this.instrument = kind;
        } };
      }),
    });
  }

  /** The song of the closest person, when this instrument can join it. */
  private get around(): number {
    const song = this.world.songNear();
    return this.instrument && hasPart(song, this.instrument) ? song : 0;
  }

  private nextSong(): void {
    const kind = this.instrument!, { around } = this;
    if (!this.song && around) {
      this.song = around;
      this.world.notify(`Você entrou na roda: ${SONGS[around - 1]!.name}`);
      return;
    }
    do this.song = (this.song + 1) % (SONGS.length + 1);
    while (this.song && !hasPart(this.song, kind));
    this.world.notify(this.song ? `Tocando sozinho: ${SONGS[this.song - 1]!.name}` : 'Agora é com você: toque com os números');
  }

  // --- Gestures

  private toggleGestures(): void {
    const { sim } = this.world;
    if (this.sheet?.title === 'Gestos') {
      this.page = null;
      return;
    }
    this.photo = this.instrument = null;
    this.song = 0;
    const start = (emote: Emote) => (): void => {
      this.page = null;
      this.useTime = 0;
      this.emote = emote;
      this.emoteTime = EMOTE_TIMES[emote] ?? Infinity;
      this.world.greet?.(emote);
    };
    this.page = () => ({
      kind: 'board', title: 'Gestos', close: 'B',
      options: [
        ...EMOTES.map(([emote, label]) => ({ label, act: start(emote) })),
        {
          label: sim.perch ? 'Levantar' : 'Sentar no chão',
          act: () => {
            this.page = null;
            if (sim.perch) sim.stand();
            else if (sim.player.grounded) {
              const p = sim.player.body.translation();
              this.sit({ x: p.x, y: p.y - PLAYER.halfHeight - PLAYER.radius - 0.02, z: p.z, heading: sim.player.heading, floor: true });
            }
          },
        },
      ],
    });
  }

  // --- Phone

  private togglePhone(): void {
    if (this.photo || this.sheet?.kind === 'phone') {
      this.photo = this.page = null;
      return;
    }
    this.stop();
    this.page = () => this.home();
    this.world.play('click');
  }

  private home(): Sheet {
    const { pocket, places, sim, notify, play, isCarBusy } = this.world;
    const seen = places.filter((p) => pocket.places.includes(p)).length;
    return {
      kind: 'phone', title: 'Celular', close: 'T',
      options: [
        {
          label: 'Câmera', act: () => {
            this.page = null;
            this.photo = 'front';
          },
        },
        { label: 'Entregas', note: this.job ? 'em andamento' : 'ganhe dinheiro', act: () => this.openJobs() },
        {
          label: 'Chamar meu carro', act: () => {
            this.page = null;
            if (isCarBusy()) notify('Tem gente no seu carro');
            else if (sim.callCar()) {
              play('door');
              notify('Seu carro está na rua mais próxima');
            } else notify('Nenhuma rua livre por perto');
          },
        },
        { label: 'Lugares do Centro', note: `${seen} de ${places.length}`, act: () => (this.page = () => this.album()) },
        ...(this.extras?.menu() ?? []),
      ],
    };
  }

  back(): Option {
    return { label: 'Voltar', act: () => (this.page = () => this.home()) };
  }

  private album(): Sheet {
    const { pocket, places } = this.world;
    return {
      kind: 'phone', title: 'Lugares do Centro', detail: `Cada lugar novo vale ${reais(VISIT_PRIZE)}. ${places.map((p) => `${pocket.places.includes(p) ? '✓' : '○'} ${p}`).join('\n')}`, close: 'T',
      options: [this.back()],
    };
  }

  private shoot(): void {
    this.shutter = true;
    this.world.play('shutter');
  }

  // --- Deliveries

  private openJobs(): void {
    if (!this.offers.length) this.offers = this.makeOffers();
    this.page = () => this.jobs();
  }

  private makeOffers(): Job[] {
    const { shops, doors } = this.world.spots;
    const pairs = shops.filter((s) => s.delivers).flatMap((shop) => doors.map((door) => ({ shop, door, way: Math.hypot(shop.x - door.x, shop.z - door.z) }))).filter(({ way }) => way > SHORTEST_JOB);
    const offers: Job[] = [];
    while (offers.length < 3 && pairs.length) {
      const { shop, door, way } = pairs.splice(Math.floor(this.random() * pairs.length), 1)[0]!;
      if (offers.some((o) => o.door === door)) continue;
      const limit = Math.round(40 + way / 2.5);
      offers.push({ shop, door, pay: Math.round(8 + way / 14), limit, left: limit, picked: false });
    }
    return offers;
  }

  private jobs(): Sheet {
    const { job } = this;
    const { pocket } = this.world;
    if (job) {
      return {
        kind: 'phone', title: 'Entrega em andamento', close: 'T', detail: `${job.shop.name} → ${job.door.name}\nPagamento: ${reais(job.pay)}`,
        options: [this.back(), {
          label: 'Desistir', act: () => {
            this.job = null;
            this.offers = [];
            this.page = () => this.home();
          },
        }],
      };
    }
    return {
      kind: 'phone', title: 'Entregas', close: 'T', detail: `Feitas até hoje: ${pocket.deliveries}. Chegue no prazo e ganhe mais ${reais(TIP)}.`,
      options: [...this.offers.map((o) => ({
        label: `${o.shop.name} → ${o.door.name}`, note: reais(o.pay),
        act: () => {
          this.job = o;
          this.offers = [];
          this.page = null;
          this.world.notify(`Busque ${o.shop.delivers}: ${o.shop.name}. Siga a marca laranja`);
        },
      })), this.back()],
    };
  }

  private pickUp(): void {
    const job = this.job!;
    job.picked = true;
    job.left = job.limit;
    this.instrument = null;
    this.song = 0;
    this.world.play('drop');
    this.world.notify(`Leve ${job.shop.delivers} até: ${job.door.name}`);
  }

  private deliver(): void {
    const { pay, left } = this.job!;
    const { pocket, play, notify } = this.world;
    this.job = null;
    pocket.deliveries++;
    this.earn(pay + (left > 0 ? TIP : 0));
    play('coin');
    notify(left > 0 ? `Entregue no prazo: ${reais(pay + TIP)}, com a gorjeta` : `Entregue: ${reais(pay)}`);
  }

  // --- The keys at the bottom of the screen

  /** The keys of this moment, or null when they are the usual ones. */
  get special(): Action[] | null {
    const other = this.extras?.special;
    if (other) return other;
    if (this.photo) {
      return [
        { key: 'Espaço', icon: 'camera', name: 'Fotografar', held: false },
        { key: 'F', icon: 'back', name: this.photo === 'front' ? 'Selfie' : 'Para a frente', held: false },
        ...(this.photo === 'selfie' ? [{ key: 'B', icon: 'wave' as const, name: 'Mudar a pose', held: false }] : []),
        { key: 'G', icon: 'card', name: 'Cartão-postal', held: this.postcard },
        { key: 'T', icon: 'phone', name: 'Fechar', held: false },
      ];
    }
    const { instrument, song } = this;
    if (this.world.sim.cycling) return null;
    if (!instrument) return null;
    return [
      ...INSTRUMENTS[instrument].hits.map((name, i): Action => ({ key: String(i + 1), icon: 'note', name, held: false })),
      { key: 'Q', icon: 'play', name: song ? 'Outra música' : this.around ? 'Entrar na roda' : 'Tocar sozinho', held: false },
      { key: 'F', icon: 'styles', name: 'Desafio', held: false },
      { key: 'G', icon: 'guitar', name: 'Guardar', held: false },
    ];
  }

  /** Those that join the usual ones. */
  get extra(): Action[] {
    const use = USES[this.item];
    return [
      ...(this.extras?.extra ?? []),
      ...(use && !this.carrying ? [{ key: 'Q', icon: use.icon, name: use.verb, held: this.useTime > 0 }] : []),
      ...(this.item !== 'none' && !this.carrying ? [{ key: 'X', icon: 'bin' as const, name: 'Largar', held: false }] : []),
      { key: 'G', icon: 'guitar', name: 'Tocar', held: this.sheet?.title === 'Instrumentos' },
      { key: 'T', icon: 'phone', name: 'Celular', held: this.sheet?.kind === 'phone' },
      { key: 'B', icon: 'wave', name: 'Gestos', held: this.sheet?.title === 'Gestos' },
    ];
  }
}
