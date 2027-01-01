import { TIMES } from '../../shared/matches.ts';
import type { Match, MatchKind } from '../../shared/matches.ts';
import { canPlay, endsFor } from '../../shared/domino.ts';
import type { End } from '../../shared/domino.ts';
import { leftOf } from '../../shared/pool.ts';
import type { PoolState } from '../../shared/pool.ts';
import { INSTRUMENTS } from '../../shared/samba.ts';
import type { Instrument } from '../../shared/samba.ts';
import type { Effect } from '../audio/sound.ts';
import type { Input } from '../controls/input.ts';
import type { Activities, Extras, Goal, Offering, Option, Sheet } from '../core/activities.ts';
import type { Period } from '../core/dayCycle.ts';
import { savePocket } from '../core/pocket.ts';
import type { Pocket } from '../core/pocket.ts';
import type { Simulation } from '../core/simulation.ts';
import type { Action } from '../ui/ui.ts';
import { racksFrom } from '../world/bikes.ts';
import type { Rack } from '../world/bikes.ts';
import type { Shop, Spots } from '../world/spots.ts';
import { Courier } from './courier.ts';
import type { CourierEvent } from './courier.ts';
import { COURSES, MEDALS, PASS, Run, lengthOf, medalOf, timeText, trialPrize } from './courses.ts';
import type { Course } from './courses.ts';
import type { MatchClient } from './matchClient.ts';
import { WALK, blocoAt, middleOf, untilBloco } from '../world/bloco.ts';
import { Hat, Rhythm, rhythmPrize, songFor } from './music.ts';
import { ALL_TILES_PRIZE, AZULEJOS, CLUES_A_DAY, HUNT_PRIZE, PHOTO_QUESTS, TILE_PRIZE, cluesOf, dayOf } from './quests.ts';
import type { Clue, Shot } from './quests.ts';
import { Taxi } from './taxi.ts';
import type { Stop, TaxiEvent } from './taxi.ts';

/** Somebody else in the city. */
export interface Neighbour { id: number; x: number; z: number; inCar: boolean }

export interface AdventureWorld {
  sim: Simulation;
  spots: Spots;
  pocket: Pocket;
  clues: readonly Clue[];
  stops: readonly Stop[];
  matches: MatchClient;
  /** Clock of the server, in milliseconds. */
  clock(): number;
  period(): Period;
  /** How much it rains, from 0 to 1. */
  rain(): number;
  /** Shops that send things now. */
  openShops(): readonly Shop[];
  neighbours(): readonly Neighbour[];
  /** People who listen, and the different instruments of the others in a song. */
  listeners(): number;
  partsNear(song: number): readonly Instrument[];
  /** People who go behind the player, while it plays and walks. */
  followers?(): number;
  /** What else the key E finds: the bus, and people to talk to. */
  offers(): Offering[];
  /** Somebody sits in the own car. */
  isCarBusy(): boolean;
  notify(text: string): void;
  play(effect: Effect): void;
  strum(kind: Instrument, code: number): void;
}

/** A point of a course, for whoever draws it. */
export interface Gate { x: number; z: number; r: number; next: boolean }
/** What the interface shows besides the usual things. */
export interface Hud {
  banner: string;
  /** Over the whole picture. */
  cover: string;
  /** Strength of the shot, from 0 to 1. */
  gauge: number | null;
}

const COUNT = 3000;
/** Of the pool and of the dominoes, in reais. */
const STAKE = 5;
const PRIZES: Record<MatchKind, number> = { race: 25, tag: 20, hide: 20, pool: 20, domino: 20 };
const NAMES: Record<MatchKind, string> = { race: 'Corrida', tag: 'Pega-pega', hide: 'Esconde-esconde', pool: 'Sinuca', domino: 'Dominó' };
const TABLE_REACH = 2.3;
/** The catcher touches without pressing anything. */
const CATCH = 1.8;
const FIND = 2.6;
/** Seconds for the bar of strength to fill. */
const CHARGE = 1.3;
/** With the bloco: how close, which part of the way, and what it pays. Playing pays more. */
const BLOCO_PAYS = { near: 14, part: 0.6, prize: 30, playing: 20 };
/** An own bloco: how many people, and for how many metres. Once in each part of the day. */
const LEAD = { people: 3, metres: 60, prize: 25 };
const reais = (n: number): string => `R$ ${n}`;

/** What there is to do besides the errands: courses, matches, pictures, tiles, the treasure, the taxi, and playing for tips. */
export class Adventures implements Extras {
  readonly taxi: Taxi;
  readonly courier: Courier;
  /** Where the phone sends whoever wants a bicycle. */
  private rack: Rack | null = null;
  /** Direction of the cue, in the coordinates of the table. */
  aim = 0;
  rhythm: Rhythm | null = null;
  private trial: { course: Course; at: number | null; run: Run | null } | null = null;
  private race: { match: number; run: Run } | null = null;
  private readonly hat = new Hat();
  /** The bloco of today, and the seconds that the player went with it. */
  private parade = { day: -1, near: 0, played: 0, paid: false };
  /** The phone shows the way to the bloco. */
  private seeking = false;
  private lead: { period: string; metres: number; told: boolean; paid: boolean; x: number; z: number } = { period: '', metres: 0, told: false, paid: false, x: 0, z: 0 };
  private power = 0;
  private charging = false;
  /** The tile that waits for its side. */
  private choosing: number | null = null;
  /** Matches that were already paid. */
  private readonly charged = new Set<number>();
  private readonly settled = new Set<number>();
  private touched = 0;
  private turnTold = '';
  private readonly world: AdventureWorld;
  private readonly act: Activities;

  constructor(world: AdventureWorld, act: Activities) {
    this.world = world;
    this.act = act;
    this.taxi = new Taxi(world.stops);
    this.courier = new Courier(() => world.openShops(), world.spots.doors);
  }

  private get now(): number {
    return this.world.clock();
  }

  private get at(): { x: number; z: number } {
    const { sim } = this.world;
    return sim.mode === 'walk' ? sim.player.body.translation() : sim.ride.position;
  }

  // --- State that others ask for

  /** The match at a table where this player is, once it has started. */
  get table(): Match | null {
    const { mine } = this.world.matches;
    return mine && mine.phase !== 'open' && (mine.kind === 'pool' || mine.kind === 'domino') ? mine : null;
  }

  private seatIn(m: Match): number {
    return m.people.findIndex((p) => p.id === this.world.matches.me);
  }

  /** It is the turn of this player, and the table is still. */
  get myShot(): boolean {
    const m = this.table;
    return m?.phase === 'on' && m.pool !== undefined && m.pool.turn === this.seatIn(m) && this.now >= m.pool.ready;
  }

  private get myTile(): boolean {
    const m = this.table;
    return m?.phase === 'on' && m.domino !== undefined && m.domino.turn === this.seatIn(m);
  }

  /** The player cannot move now. */
  get frozen(): boolean {
    const { mine } = this.world.matches, { now } = this;
    if (this.table || this.rhythm) return true;
    if (this.trial?.at && now < this.trial.at) return true;
    if (mine?.phase !== 'on' || now >= mine.start) return false;
    if (mine.kind === 'hide') return mine.it === this.world.matches.me;
    const start = mine.kind === 'race' ? COURSES[mine.variant]!.points[0]! : null;
    return start !== null && Math.hypot(this.at.x - start[0], this.at.z - start[1]) < 14;
  }

  /** People whose names would tell where they hide. */
  get hidden(): ReadonlySet<number> {
    const { mine, me } = this.world.matches;
    if (mine?.kind !== 'hide' || mine.phase !== 'on') return new Set();
    return new Set(mine.people.map((p) => p.id).filter((id) => id !== me && !mine.found!.includes(id)));
  }

  private get run(): Run | null {
    return this.race?.run ?? this.trial?.run ?? null;
  }

  get gates(): Gate[] {
    const { run, trial } = this, course = run?.course ?? trial?.course;
    if (!course) return [];
    const r = course.onFoot ? PASS.foot : PASS.car, next = run && this.now / 1000 >= run.start ? run.next : 0;
    return course.points.slice(next, next + 2).map(([x, z], i) => ({ x, z, r: r * 0.7, next: i === 0 }));
  }

  /** The tiles that nobody has found yet. */
  get hiddenTiles(): readonly { id: string; x: number; z: number }[] {
    return AZULEJOS.filter((a) => !this.world.pocket.tiles.includes(a.id));
  }

  get goal(): Goal | null {
    const { sim } = this.world, y = sim.mode === 'walk' ? sim.player.body.translation().y - 0.9 : sim.ride.position.y - 0.5;
    const [gate] = this.gates;
    if (gate) return { x: gate.x, y, z: gate.z, text: this.run && this.now / 1000 >= this.run.start ? 'Próximo' : 'Largada' };
    const round = this.courier.goal(this.at.x, this.at.z), { rack } = this;
    if (round) return round;
    if (rack) return { x: rack.x, y, z: rack.z, text: 'Bicicletas' };
    const bloco = this.seeking ? middleOf(this.now / 1000) : null;
    if (bloco) return { ...bloco, y, text: 'Bloco' };
    const { goal } = this.taxi;
    return goal && { ...goal, y: goal.y };
  }

  get hud(): Hud {
    const { matches } = this.world, m = matches.mine, { now } = this;
    const left = (until: number): string => timeText(Math.max(0, until - now) / 1000).split(',')[0]!;
    const out: Hud = { banner: '', cover: '', gauge: this.myShot ? this.power : null };
    if (this.rhythm) out.banner = `Desafio: ${this.rhythm.score}% · sequência de ${this.rhythm.combo}`;
    else if (m?.phase === 'open') out.banner = `${NAMES[m.kind]}: ${m.people.length} ${m.people.length === 1 ? 'pessoa' : 'pessoas'}. ${this.canBegin(m) ? 'Comece pelo celular ou espere' : 'Esperando mais gente'}`;
    else if (m?.phase === 'over') out.banner = this.result(m);
    else if (m?.pool) {
      const group = m.pool.groups[this.seatIn(m) as 0 | 1], name = m.people[m.pool.turn]!.name;
      out.banner = `${now < m.pool.ready ? 'As bolas rolam' : this.myShot ? `Sua vez (${left(m.end)})` : `Vez de ${name}`}${group ? ` · as suas: ${group === 'low' ? 'lisas' : 'listradas'}, faltam ${this.ballsLeft(m, group)}` : ''}${m.pool.say && now >= m.pool.ready ? ` · ${m.pool.say}` : ''}`;
    } else if (m?.domino) out.banner = this.myTile ? `Sua vez (${left(m.end)})` : `Vez de ${m.people[m.domino.turn]!.name}`;
    else if (m && now < m.start) {
      if (m.kind === 'hide' && m.it === matches.me) out.cover = `Conte até ${Math.ceil((m.start - now) / 1000)}. Os outros estão se escondendo`;
      else out.banner = m.kind === 'hide' ? `Esconda-se! ${left(m.start)}` : `Começa em ${Math.ceil((m.start - now) / 1000)}`;
    } else if (m?.kind === 'tag') out.banner = `${m.it === matches.me ? 'Está com você! Encoste em alguém' : `Fuja de ${m.people.find((p) => p.id === m.it)?.name ?? 'alguém'}`} · ${left(m.end)}`;
    else if (m?.kind === 'hide') out.banner = `${m.it === matches.me ? 'Procure os outros' : m.found!.includes(matches.me) ? 'Acharam você' : 'Fique escondido'} · faltam ${m.people.length - 1 - m.found!.length} · ${left(m.end)}`;
    else if (this.run) out.banner = this.running(this.run);
    else if (this.trial) out.banner = this.trial.at ? `${Math.ceil((this.trial.at - now) / 1000)}` : `${this.trial.course.name}: vá até a largada ${this.trial.course.onFoot ? 'a pé' : 'de carro'}`;
    else if (this.courier.round?.picked) {
      const { orders, total, left: time } = this.courier.round;
      out.banner = `Entregas: ${total - orders.length} de ${total} · ${time > 0 ? `gorjeta por mais ${timeText(time).split(',')[0]}` : 'sem gorjeta, esfriou'}`;
    } else if (this.taxi.fare?.aboard) out.banner = `Táxi: ${this.taxi.fare.left > 0 ? `gorjeta por mais ${timeText(this.taxi.fare.left).split(',')[0]}` : 'sem gorjeta, chegou tarde'}`;
    else if (this.parade.near > 4 && !this.parade.paid && this.withBloco) out.banner = `Com o bloco até a praça: ${Math.round(Math.min(1, this.parade.near / (WALK * BLOCO_PAYS.part)) * 100)}%`;
    return out;
  }

  private get withBloco(): boolean {
    const at = middleOf(this.now / 1000);
    return at !== null && this.world.sim.mode === 'walk' && Math.hypot(at.x - this.at.x, at.z - this.at.z) < BLOCO_PAYS.near;
  }

  private updateBloco(dt: number): void {
    const state = blocoAt(this.now / 1000), { notify, play } = this.world, { withBloco } = this;
    if (!state || withBloco) this.seeking = false;
    if (!state) return;
    if (this.parade.day !== state.day) {
      this.parade = { day: state.day, near: 0, played: 0, paid: false };
      if (state.phase === 'gather') notify('O bloco está se juntando no Largo de São Bento');
    }
    const { parade } = this;
    if (!withBloco || parade.paid) return;
    if (state.phase === 'walk') {
      parade.near += dt;
      if (this.act.instrument && this.act.song) parade.played += dt;
    } else if (state.phase === 'party' && parade.near > WALK * BLOCO_PAYS.part) {
      const played = parade.played > parade.near / 2, prize = BLOCO_PAYS.prize + (played ? BLOCO_PAYS.playing : 0);
      parade.paid = true;
      this.act.earn(prize);
      play('coin');
      notify(`Você veio com o bloco até a praça${played ? ', tocando' : ''}! Ganhou ${reais(prize)}`);
    }
  }

  /** People go behind whoever plays and walks. */
  private updateLead({ x, z }: { x: number; z: number }): void {
    const { lead } = this, period = this.world.period(), step = Math.hypot(x - lead.x, z - lead.z), { notify, play } = this.world;
    [lead.x, lead.z] = [x, z];
    if (lead.period !== period) Object.assign(lead, { period, metres: 0, told: false, paid: false });
    if (lead.paid || (this.world.followers?.() ?? 0) < LEAD.people) return;
    if (!lead.told) notify(`Tem gente atrás da sua música! Leve todos por ${LEAD.metres} metros`);
    lead.told = true;
    // Coming back to the street is not a walk.
    if (step < 2) lead.metres += step;
    if (lead.metres < LEAD.metres) return;
    lead.paid = true;
    this.act.earn(LEAD.prize);
    play('coin');
    notify(`Seu cortejo tomou a rua! Ganhou ${reais(LEAD.prize)}`);
  }

  private running(run: Run): string {
    const time = run.time ?? this.now / 1000 - run.start;
    return `${run.course.name} · ${timeText(time)} · ${run.next - 1} de ${run.course.points.length - 1}`;
  }

  private ballsLeft(m: Match, group: 'low' | 'high'): number {
    return leftOf({ balls: m.pool!.balls.map((b) => ({ in: b !== null })) } as unknown as PoolState, group);
  }

  private canBegin(m: Match): boolean {
    return m.kind === 'race' || m.kind === 'pool' || m.kind === 'domino' || m.people.length > 1;
  }

  private result(m: Match): string {
    const { me } = this.world.matches, winners = m.winners ?? [];
    if (m.pool && this.now < m.pool.ready) return 'As bolas rolam';
    if (m.kind === 'hide') return winners.includes(m.it!) ? 'Acharam todo mundo!' : 'Teve quem não foi achado!';
    if (winners.includes(me)) return `Você ganhou! ${m.domino?.blocked ? 'O jogo fechou' : ''}`;
    const names = m.people.filter((p) => winners.includes(p.id)).map((p) => p.name).join(' e ');
    return names ? `${names} ganhou${winners.length > 1 ? ' (empate)' : ''}` : 'Fim de jogo';
  }

  // --- Keys

  /** True when nothing else should read the keys of this step. */
  step(input: Input, dt: number): boolean {
    if (this.rhythm) {
      for (let digit = input.consumeDigit(); digit; digit = input.consumeDigit()) {
        const note = this.rhythm.hit(digit, this.now / 1000);
        if (note) this.world.strum(this.rhythm.kind, note.code);
        else this.world.play('refused');
      }
      if (input.consume('KeyF') || input.consume('KeyG')) this.endRhythm(true);
      return true;
    }
    const m = this.table;
    if (m?.pool) {
      if (input.consume('KeyE')) this.world.matches.leave();
      else this.stepPool(input, dt);
      return true;
    }
    if (m?.domino) {
      if (input.consume('KeyE')) {
        this.world.matches.leave();
        this.world.sim.stand();
      } else this.stepDomino(input);
      return true;
    }
    if (this.world.sim.mode === 'walk' && !this.world.sim.cycling && !this.act.photo && input.consume('KeyF')) this.play();
    return false;
  }

  /** The key F on foot: the challenge of the roda, or the game of this table. */
  private play(): void {
    const { sim, matches, pocket, notify } = this.world, { perch } = sim, { instrument } = this.act;
    if (instrument) {
      this.act.song = 0;
      this.rhythm = new Rhythm(instrument, songFor(instrument, pocket.records[`rhythm-times:${instrument}`] ?? 0), this.now / 1000);
      notify(`Toque junto: ${INSTRUMENTS[instrument].name}. F para`);
      return;
    }
    if (perch?.table === undefined) return;
    if (matches.mine?.kind === 'domino' && matches.mine.phase === 'open') matches.begin();
    else this.sitAt('domino', perch.table);
  }

  private sitAt(kind: 'pool' | 'domino', table: number): void {
    const { matches, notify, play } = this.world;
    if (matches.mine && matches.mine.phase !== 'over') notify('Você já está em um jogo');
    else if (this.act.money < STAKE) {
      notify(`A partida custa ${reais(STAKE)}`);
      play('refused');
    } else if ([...matches.all.values()].some((m) => m.kind === kind && m.variant === table && m.phase === 'on')) notify('Esta mesa está ocupada. Espere ou escolha outra');
    else {
      const alone = !matches.waiting(kind, table);
      this.quitTrial();
      this.act.stop();
      matches.join(kind, table);
      play('click');
      if (alone) notify(kind === 'pool' ? 'Espere alguém, ou aperte E para jogar com o pessoal do bar' : 'Espere mais gente, ou aperte F para jogar com o pessoal do bar');
    }
  }

  private stepPool(input: Input, dt: number): void {
    const turn = (input.isDown('KeyA') || input.isDown('ArrowLeft') ? -1 : 0) + (input.isDown('KeyD') || input.isDown('ArrowRight') ? 1 : 0) + input.stick.x;
    this.aim += turn * dt * (input.isDown('ShiftLeft') ? 0.1 : 0.7);
    if (!this.myShot) {
      this.power = 0;
      this.charging = false;
      return;
    }
    if (input.isDown('Space')) {
      this.charging = true;
      // Up to the top, and down again.
      this.phase += dt / CHARGE;
      this.power = 1 - Math.abs(1 - (this.phase % 2));
      return;
    }
    if (this.charging) {
      this.world.matches.act({ k: 'shot', dx: Math.cos(this.aim), dz: Math.sin(this.aim), power: Math.max(0.05, this.power) });
      this.world.play('drop');
    }
    this.charging = false;
    this.power = this.phase = 0;
  }
  private phase = 0;

  private stepDomino(input: Input): void {
    const digit = input.consumeDigit(), { matches, play, notify } = this.world, m = this.table!;
    if (!digit || !this.myTile) {
      if (!this.myTile) this.choosing = null;
      return;
    }
    const send = (index: number, end: End): void => {
      matches.act({ k: 'tile', index, end });
      this.choosing = null;
      play('drop');
    };
    if (this.choosing !== null) {
      if (digit <= 2) send(this.choosing, digit === 1 ? 'left' : 'right');
      return;
    }
    const tile = matches.hand[digit - 1];
    if (!tile) return;
    const { line } = m.domino!, state = { line } as Parameters<typeof canPlay>[0];
    const ends = endsFor(tile, line).filter((e) => canPlay(state, tile, e));
    if (!ends.length) {
      play('refused');
      notify(line.length ? 'Essa pedra não encaixa' : 'Quem começa joga o 6 e 6');
    } else if (ends.length === 2 && line[0]![0] !== line.at(-1)![1]) this.choosing = digit - 1;
    else send(digit - 1, ends[0]!);
  }

  // --- Every frame

  update(dt: number): void {
    const { matches, sim, notify, play, pocket } = this.world, { now } = this;
    matches.update();
    this.updateMatch();
    if (this.rhythm && (this.rhythm.update(now / 1000) || this.act.instrument !== this.rhythm.kind)) this.endRhythm(this.act.instrument !== this.rhythm.kind);
    this.updateTrial();
    const { x, z } = this.at;
    if (this.taxi.on && this.world.isCarBusy()) this.toggleTaxi();
    if (this.taxi.on && sim.mode === 'drive') this.tellTaxi(this.taxi.update(dt, x, z, sim.car.speed));
    this.updateCourier(dt, x, z);
    this.updateBloco(dt);
    this.updateLead({ x, z });
    const { instrument, song } = this.act, parts = instrument && song ? new Set([instrument, ...this.world.partsNear(song)]).size : 1;
    const tip = this.hat.update(dt, { playing: instrument !== null && song > 0 && sim.mode === 'walk', listeners: this.world.listeners(), parts, x, z, period: this.world.period() });
    if (tip) {
      this.act.earn(tip);
      play('coin');
      notify(`Caiu ${reais(tip)} no chapéu${parts > 1 ? `. A roda tem ${parts} instrumentos` : ''}`);
    } else if (tip === null) notify('Quem está aqui já deu o que tinha. Toque em outro lugar ou mais tarde');
    if (sim.mode !== 'walk') return;
    const found = AZULEJOS.find((a) => !pocket.tiles.includes(a.id) && Math.hypot(a.x - x, a.z - z) < 1.5);
    if (!found) return;
    pocket.tiles.push(found.id);
    const all = pocket.tiles.length === AZULEJOS.length;
    this.act.earn(TILE_PRIZE + (all ? ALL_TILES_PRIZE : 0));
    play('coin');
    this.act.open(() => ({ kind: 'board', title: `Azulejo: ${found.name}`, detail: `${found.story}\n\n${pocket.tiles.length} de ${AZULEJOS.length}. Ganhou ${reais(TILE_PRIZE + (all ? ALL_TILES_PRIZE : 0))}${all ? ', com todos!' : ''}`, options: [], close: 'E' }));
  }

  private tellTaxi(event: TaxiEvent | null): void {
    if (!event) return;
    const { notify, play } = this.world;
    if (event.kind === 'aboard') {
      play('door');
      notify(`Para: ${event.fare.to.name}. ${reais(event.fare.pay)} e gorjeta, se for rápido`);
      return;
    }
    this.act.earn(event.amount);
    play('coin');
    notify(`Corrida paga: ${reais(event.amount)}${event.tip ? ', com gorjeta' : ''}. Há outro passageiro`);
  }

  private updateCourier(dt: number, x: number, z: number): void {
    const { courier, rack } = this, { sim } = this.world;
    if (rack && (sim.cycling || sim.mode !== 'walk' || Math.hypot(rack.x - x, rack.z - z) < 3)) this.rack = null;
    if (!courier.on) return;
    if (this.act.busy || sim.mode !== 'walk') {
      courier.stop();
      this.world.notify('Fim do turno de entregas');
    } else if (sim.cycling) this.tellCourier(courier.update(dt, x, z, sim.player.speed, this.world.rain()));
  }

  private tellCourier(event: CourierEvent): void {
    if (!event) return;
    const { notify, play, pocket } = this.world;
    if (event.kind === 'picked') {
      play('drop');
      notify(`${event.round.total} entregas na caixa. Siga a marca e pare em cada porta`);
      return;
    }
    pocket.deliveries++;
    this.act.earn(event.amount);
    play('coin');
    notify(`${event.name}: ${reais(event.amount)}${event.wet ? ', com adicional de chuva' : event.tip ? ', com gorjeta' : ''}. ${event.more ? `Faltam ${event.more}` : 'A próxima rodada paga mais'}`);
  }

  get loaded(): boolean {
    return this.courier.round?.picked === true;
  }

  /** The key T on a bicycle. */
  toggleCourier(): void {
    const { notify, sim } = this.world, { mine } = this.world.matches;
    if (this.courier.on) {
      this.courier.stop();
      notify('Fim do turno de entregas');
    } else if (this.act.busy) notify('Termine antes a entrega do celular');
    else if (mine && mine.phase !== 'over') notify('Você já está em um jogo');
    else if (sim.cycling) {
      this.quitTrial();
      this.courier.start(this.at.x, this.at.z);
      notify('Turno de entregas: siga a marca e pare perto da loja');
    }
  }

  /** From the phone, which nobody uses on a bicycle. */
  private findBike(): void {
    const { sim, notify } = this.world, [near] = racksFrom(this.at.x, this.at.z);
    if (this.courier.on) this.toggleCourier();
    else if (sim.bike && Math.hypot(sim.bike.x - this.at.x, sim.bike.z - this.at.z) < near!.distance) notify('Sua bicicleta está perto. Suba nela e use Entregas (T)');
    else {
      this.rack = near!;
      notify(`Pegue uma bicicleta (${near!.name}) e use Entregas (T)`);
    }
    this.act.close();
  }

  /** Games where a bicycle would be cheating. */
  get onlyOnFoot(): boolean {
    const { mine } = this.world.matches;
    return mine?.phase === 'on' && (mine.kind === 'tag' || mine.kind === 'hide' || (mine.kind === 'race' && COURSES[mine.variant]!.onFoot));
  }

  /** The key T inside the own car. */
  toggleTaxi(): void {
    const { sim, notify, isCarBusy } = this.world;
    if (this.taxi.on) {
      this.taxi.stop();
      notify('Fim do turno de táxi');
    } else if (sim.mode !== 'drive') notify('Só quem dirige pode trabalhar de táxi');
    else if (isCarBusy()) notify('Tem gente no seu carro');
    else {
      this.quitTrial();
      this.taxi.start(this.at.x, this.at.z);
      notify('Turno de táxi: siga a marca e pare perto do passageiro');
    }
  }

  private updateMatch(): void {
    const { matches, sim, play, spots } = this.world, m = matches.mine, { now, at } = this;
    if (!m) {
      this.race = null;
      return;
    }
    // Whoever walks away from a table is not waiting any more.
    if (m.phase === 'open' && m.kind === 'pool' && Math.hypot(at.x - spots.tables[m.variant]!.x, at.z - spots.tables[m.variant]!.z) > 6) matches.leave();
    if (m.kind === 'domino' && m.phase !== 'over' && sim.perch?.table !== m.variant) matches.leave();
    if (m.phase === 'on' && !this.charged.has(m.id)) {
      this.charged.add(m.id);
      play('arrive');
      this.act.stop();
      this.quitTrial();
      this.taxi.stop();
      this.courier.stop();
      if (this.onlyOnFoot) sim.dismount(true);
      if (m.kind === 'pool' || m.kind === 'domino') this.act.earn(-STAKE);
    }
    if (m.kind === 'race' && m.phase === 'on') {
      if (this.race?.match !== m.id) this.race = { match: m.id, run: new Run(COURSES[m.variant]!, m.start / 1000) };
      const { run } = this.race;
      if (this.isRight(run.course) && run.update(at.x, at.z, now / 1000)) {
        play(run.time === null ? 'message' : 'coin');
        if (run.time !== null) {
          matches.act({ k: 'done' });
          this.keepTime(run.course, run.time);
        }
      }
    } else this.race = null;
    if (m.phase === 'on' && m.kind === 'tag' && m.it === matches.me && now >= m.start && now - this.touched > 300 && sim.mode === 'walk') {
      const near = this.world.neighbours().find((n) => !n.inCar && m.people.some((p) => p.id === n.id) && Math.hypot(n.x - at.x, n.z - at.z) < CATCH);
      if (near && (m.since === m.start || now - m.since! > TIMES.immune)) {
        this.touched = now;
        matches.act({ k: 'touch', id: near.id });
      }
    }
    if (m.pool || m.domino) {
      const mine = `${m.id}|${m.pool ? this.myShot : this.myTile}|${m.domino?.line.length ?? m.pool?.shot?.n}`;
      if ((this.myShot || this.myTile) && this.turnTold !== mine) {
        play('message');
        if (m.pool) this.pointAtBall(m);
      }
      this.turnTold = mine;
    }
    if (m.phase === 'over' && !this.settled.has(m.id) && (!m.pool || now >= m.pool.ready)) {
      this.settled.add(m.id);
      const won = m.winners?.includes(matches.me) === true && (m.people.length > 1);
      if (won) this.act.earn(PRIZES[m.kind]);
      play(won ? 'coin' : 'drop');
      this.world.notify(won ? `Você ganhou ${reais(PRIZES[m.kind])}` : this.result(m));
    }
  }

  /** The cue starts turned to the closest ball of the player. */
  private pointAtBall(m: Match): void {
    const { balls, groups } = m.pool!, cue = balls[0], group = groups[this.seatIn(m) as 0 | 1];
    if (!cue) return;
    const mine = balls.flatMap((b, i) => (b && i > 0 && (group === null ? i !== 8 : this.ballsLeft(m, group) ? (group === 'low' ? i < 8 : i > 8) : i === 8) ? [b] : []));
    const [near] = mine.sort((a, b) => Math.hypot(a[0] - cue[0], a[1] - cue[1]) - Math.hypot(b[0] - cue[0], b[1] - cue[1]));
    if (near) this.aim = Math.atan2(near[1] - cue[1], near[0] - cue[0]);
  }

  private isRight(course: Course): boolean {
    return this.world.sim.mode === (course.onFoot ? 'walk' : 'drive') && !this.world.sim.cycling;
  }

  private updateTrial(): void {
    const { trial, now, at } = this, { play, notify } = this.world;
    if (!trial) return;
    const { course } = trial, [x, z] = course.points[0]!;
    if (!trial.run) {
      if (!trial.at) {
        if (!this.isRight(course) || Math.hypot(at.x - x, at.z - z) > (course.onFoot ? 2.5 : 6)) return;
        trial.at = now + COUNT;
        play('message');
      } else if (now >= trial.at) {
        trial.run = new Run(course, trial.at / 1000);
        play('arrive');
        notify('Já!');
      }
      return;
    }
    if (!this.isRight(course)) {
      this.trial = null;
      notify(course.onFoot ? 'Este percurso é a pé' : 'Este percurso é de carro');
      return;
    }
    if (!trial.run.update(at.x, at.z, now / 1000)) return;
    play(trial.run.time === null ? 'message' : 'coin');
    if (trial.run.time === null) return;
    this.trial = null;
    this.keepTime(course, trial.run.time);
  }

  /** Remembers the best time, and pays for new medals. */
  private keepTime(course: Course, seconds: number): void {
    const { records } = this.world.pocket, key = `trial:${course.id}`, before = records[key], medal = MEDALS[medalOf(course, seconds)];
    const prize = trialPrize(course, seconds, before), best = before === undefined || seconds < before;
    if (best) records[key] = Math.floor(seconds * 10) / 10;
    this.act.earn(prize);
    this.world.notify(`${timeText(seconds)}${medal ? `, medalha de ${medal}` : ''}.${best && before !== undefined ? ' Novo recorde!' : ''}${prize ? ` Ganhou ${reais(prize)}` : ''}`);
  }

  private quitTrial(): void {
    this.trial = null;
  }

  private endRhythm(stopped: boolean): void {
    const { rhythm } = this, { records } = this.world.pocket;
    this.rhythm = null;
    if (!rhythm || stopped) return;
    const { score, kind } = rhythm, best = records[`rhythm:${kind}`] ?? 0, prize = rhythmPrize(score);
    records[`rhythm:${kind}`] = Math.max(best, score);
    records[`rhythm-times:${kind}`] = (records[`rhythm-times:${kind}`] ?? 0) + 1;
    this.act.earn(prize);
    this.world.play(prize ? 'coin' : 'drop');
    this.world.notify(`${score}% certo${score > best ? ', seu recorde' : ''}. ${prize ? `Ganhou ${reais(prize)}` : 'Tente de novo com F'}`);
  }

  // --- What the key E finds

  offerings(): Offering[] {
    const { sim, spots, matches, clues, pocket, notify, play, clock } = this.world, out: Offering[] = [];
    if (sim.mode !== 'walk' || sim.perch || sim.cycling) return out;
    const { mine, me } = matches;
    if (mine?.kind === 'hide' && mine.phase === 'on' && mine.it === me && this.now >= mine.start) {
      const y = sim.player.body.translation().y - 0.87;
      for (const n of this.world.neighbours()) {
        const person = mine.people.find((p) => p.id === n.id);
        if (person && !n.inCar && !mine.found!.includes(n.id)) out.push({ at: { x: n.x, y, z: n.z }, reach: FIND, title: 'Achei!', detail: person.name, name: 'Achei!', act: () => matches.act({ k: 'touch', id: n.id }) });
      }
      return out;
    }
    out.push(...this.world.offers());
    spots.tables.forEach((t, i) => {
      const waiting = matches.waiting('pool', i), ours = waiting && waiting === mine;
      out.push({
        at: { x: t.x, y: t.y - 0.83, z: t.z }, reach: TABLE_REACH, title: ours ? 'Jogar com o pessoal do bar' : waiting ? `Jogar com ${waiting.people[0]!.name}` : 'Jogar sinuca', detail: ours ? 'ou espere alguém' : `Bola 8, ${reais(STAKE)}`, name: ours ? 'Começar' : 'Sinuca',
        act: () => (ours ? matches.begin() : this.sitAt('pool', i)),
      });
    });
    const day = dayOf(clock());
    if (pocket.hunt.day === day && pocket.hunt.found < CLUES_A_DAY) {
      const wanted = cluesOf(day, clues)[pocket.hunt.found];
      // Every place that could be the right one asks, so asking tells nothing.
      for (const clue of clues) {
        out.push({
          at: clue.at, reach: 3, title: 'Procurar a pista', detail: '', name: 'Procurar', act: () => {
            if (clue !== wanted) {
              play('refused');
              notify('Nada por aqui');
              return;
            }
            const last = ++pocket.hunt.found === CLUES_A_DAY;
            this.act.earn(last ? HUNT_PRIZE : 0);
            play('coin');
            notify(last ? `Você achou o tesouro de hoje! Ganhou ${reais(HUNT_PRIZE)}` : `Era ${clue.name}! Há outra pista no celular`);
          },
        });
      }
    }
    return out;
  }

  // --- The keys at the bottom of the screen

  get special(): Action[] | null {
    if (this.rhythm) return [...INSTRUMENTS[this.rhythm.kind].hits.map((name, i): Action => ({ key: String(i + 1), icon: 'note', name, held: false })), { key: 'F', icon: 'back', name: 'Parar', held: false }];
    const m = this.table;
    if (m?.pool) {
      const off = !this.myShot;
      return [{ key: 'A D', icon: 'move', name: 'Mirar', held: false, off }, { key: 'Espaço', icon: 'play', name: 'Segure e solte', held: this.charging, off }, { key: 'E', icon: 'door', name: 'Sair da mesa', held: false }];
    }
    if (m?.domino) {
      const leave: Action = { key: 'E', icon: 'door', name: 'Sair', held: false };
      if (this.choosing !== null) return [{ key: '1', icon: 'left', name: 'Na esquerda', held: false }, { key: '2', icon: 'play', name: 'Na direita', held: false }, leave];
      const { line } = m.domino, state = { line } as Parameters<typeof canPlay>[0];
      return [...this.world.matches.hand.map((t, i): Action => ({ key: String(i + 1), icon: 'dice', name: `${t[0]} e ${t[1]}`, held: false, off: !this.myTile || !endsFor(t, line).some((e) => canPlay(state, t, e)) })), leave];
    }
    return null;
  }

  get extra(): Action[] {
    const { sim, matches } = this.world;
    if (sim.perch?.table === undefined) return [];
    return [{ key: 'F', icon: 'dice', name: matches.mine?.kind === 'domino' ? 'Começar' : 'Dominó', held: false }];
  }

  // --- Phone

  menu(): Option[] {
    const { open } = this.act, { pocket } = this.world;
    const hour = this.world.period();
    return [
      { label: 'Desafios', note: `${Object.keys(pocket.photos).length + pocket.tiles.length} de ${PHOTO_QUESTS.length + AZULEJOS.length}`, act: () => open(() => this.challenges()) },
      { label: 'Jogar com a cidade', note: this.world.matches.mine ? 'em jogo' : '', act: () => open(() => this.games()) },
      { label: this.taxi.on ? 'Parar o táxi' : 'Trabalhar de táxi', note: 'no seu carro', act: () => (this.taxi.on ? this.toggleTaxi() : this.world.notify('Entre no seu carro e aperte T')) },
      { label: this.courier.on ? 'Parar as entregas de bicicleta' : 'Entregar de bicicleta', note: this.courier.on ? '' : 'rende mais', act: () => this.findBike() },
      { label: 'Agora na cidade', note: this.world.rain() > 0.1 ? `${hour}, chuva` : hour, act: () => open(() => this.agenda()) },
    ];
  }

  private agenda(): Sheet {
    const mark = (p: Period): string => (this.world.period() === p ? '▶' : '○');
    const now = this.now / 1000, bloco = blocoAt(now), wait = Math.ceil(untilBloco(now) / 60);
    return {
      kind: 'phone', title: 'Agora na cidade', close: 'T',
      options: [{ label: 'Ir até o bloco', note: bloco ? 'na rua agora' : `em ${wait} min`, off: !bloco, act: () => {
        this.seeking = true;
        this.act.close();
        this.world.notify('Siga a marca e vá atrás do bloco');
      } }, this.act.back()],
      detail: `${this.world.rain() > 0.1 ? 'Está chovendo: as entregas de bicicleta pagam mais, e a rua escorrega\n' : ''}${mark('Manhã')} De manhã: feira na Praça Frei Baraúna, no caminho do Fórum\n${mark('Tarde')} À tarde: roda de samba no Largo de São Bento\n${mark('Noite')} À noite: bloco do Largo de São Bento até a Praça Frei Baraúna, e bar da esquina cheio\n\nO ônibus passa na Rua Cesário Mota, no Largo e na Rua de São Bento, menos quando o bloco toma a rua.`,
    };
  }

  private toChallenges(): Option {
    return { label: 'Voltar', act: () => this.act.open(() => this.challenges()) };
  }

  private challenges(): Sheet {
    const { pocket, clock } = this.world, { open } = this.act, today = pocket.hunt.day === dayOf(clock());
    return {
      kind: 'phone', title: 'Desafios', close: 'T',
      options: [
        { label: 'Contra o relógio', note: `${COURSES.filter((c) => pocket.records[`trial:${c.id}`] !== undefined).length} de ${COURSES.length}`, act: () => open(() => this.trials()) },
        { label: 'Fotos', note: `${Object.keys(pocket.photos).length} de ${PHOTO_QUESTS.length}`, act: () => open(() => this.photos()) },
        { label: 'Tesouro de hoje', note: today ? `${pocket.hunt.found} de ${CLUES_A_DAY}` : 'novo', act: () => this.openHunt() },
        { label: 'Azulejos', note: `${pocket.tiles.length} de ${AZULEJOS.length}`, act: () => open(() => this.stories()) },
        this.act.back(),
      ],
    };
  }

  private trials(): Sheet {
    const { records } = this.world.pocket, { trial } = this;
    return {
      kind: 'phone', title: 'Contra o relógio', close: 'T', detail: 'Cada medalha nova rende um prêmio. Na roda, aperte F para o desafio de ritmo.',
      options: [
        ...(trial ? [{ label: 'Desistir', note: trial.course.name, act: () => this.quitTrial() }] : []),
        ...COURSES.map((c): Option => {
          const best = records[`trial:${c.id}`], medal = best === undefined ? undefined : MEDALS[medalOf(c, best)];
          return {
            label: c.name, note: best === undefined ? `${c.onFoot ? 'a pé' : 'de carro'}, ${Math.round(lengthOf(c) / 10) * 10} m` : `${timeText(best)}${medal ? `, ${medal}` : ''}`,
            act: () => {
              if (this.world.matches.mine) {
                this.world.notify('Você já está em um jogo');
                return;
              }
              this.taxi.stop();
              this.courier.stop();
              this.trial = { course: c, at: null, run: null };
              this.act.close();
              this.world.notify(`Vá até a largada. Ouro: ${timeText(c.medals[0])}`);
            },
          };
        }),
        this.toChallenges(),
      ],
    };
  }

  private photos(): Sheet {
    const { photos } = this.world.pocket;
    const next = PHOTO_QUESTS.filter((q) => !photos[q.id]);
    return {
      kind: 'phone', title: 'Álbum', close: 'T', detail: next.length ? next.slice(0, 4).map((q) => `○ ${q.hint}: ${reais(q.prize)}`).join('\n') : 'Álbum completo!',
      pictures: PHOTO_QUESTS.flatMap((q) => (photos[q.id] ? [{ src: photos[q.id]!, name: q.name }] : [])), options: [this.toChallenges()],
    };
  }

  private stories(): Sheet {
    const { tiles } = this.world.pocket;
    const list = AZULEJOS.map((a): Option => {
      const has = tiles.includes(a.id);
      return { label: has ? a.name : 'Ainda não achou', off: !has, act: () => this.act.open(() => ({ kind: 'phone', title: a.name, detail: a.story, close: 'T', options: [{ label: 'Voltar', act: () => this.act.open(() => this.stories()) }] })) };
    });
    // The keys go up to nine, so the found ones come first and the way back is always there.
    const found = list.filter((o) => !o.off), pages = Math.max(1, Math.ceil(found.length / 7)), page = this.storyPage % pages;
    return {
      kind: 'phone', title: 'Azulejos', close: 'T', detail: `Há ${AZULEJOS.length} espalhados pelo Centro, cada um com uma história da cidade. Você achou ${tiles.length}.`,
      options: [...found.slice(page * 7, page * 7 + 7), ...(pages > 1 ? [{ label: 'Mais', act: () => void this.storyPage++ }] : []), this.toChallenges()],
    };
  }
  private storyPage = 0;

  private openHunt(): void {
    const { pocket, clock } = this.world, day = dayOf(clock());
    if (pocket.hunt.day !== day) {
      pocket.hunt = { day, found: 0 };
      savePocket(pocket);
    }
    this.act.open(() => this.hunt());
  }

  private hunt(): Sheet {
    const { pocket, clues } = this.world, { found, day } = pocket.hunt, all = cluesOf(day, clues);
    const lines = all.slice(0, found + 1).map((c, i) => (i < found ? `✓ ${c.name}` : `“${c.text}”`));
    return { kind: 'phone', title: 'Tesouro de hoje', close: 'T', detail: `${lines.join('\n')}\n\n${found < CLUES_A_DAY ? `Vá até lá e aperte E. São ${CLUES_A_DAY} pistas, iguais para todos, e ${reais(HUNT_PRIZE)} no fim.` : 'Tesouro achado! Amanhã tem outro.'}`, options: [this.toChallenges()] };
  }

  private games(): Sheet {
    const { matches, notify } = this.world, m = matches.mine;
    if (m) {
      return {
        kind: 'phone', title: NAMES[m.kind], close: 'T', detail: `${m.kind === 'race' ? `${COURSES[m.variant]!.name}\n` : ''}${m.people.map((p) => `• ${p.name}`).join('\n')}`,
        options: [
          ...(m.phase === 'open' ? [{ label: 'Começar', note: this.canBegin(m) ? '' : 'falta gente', off: !this.canBegin(m), act: () => { this.act.close(); matches.begin(); } }] : []),
          { label: 'Sair do jogo', act: () => matches.leave() }, this.act.back(),
        ],
      };
    }
    const waiting = (kind: MatchKind): string => {
      const open = matches.waiting(kind);
      return open ? `${open.people.length} esperando` : '';
    };
    const join = (kind: MatchKind) => (): void => {
      matches.join(kind, 0);
      notify('Quando houver gente, comece por aqui');
    };
    return {
      kind: 'phone', title: 'Jogar com a cidade', close: 'T', detail: 'A sinuca e o dominó ficam nas mesas do bar.',
      options: [
        { label: 'Corrida', note: waiting('race'), act: () => this.act.open(() => this.races()) },
        { label: 'Pega-pega', note: waiting('tag') || '2 ou mais', act: join('tag') },
        { label: 'Esconde-esconde', note: waiting('hide') || '2 ou mais', act: join('hide') },
        this.act.back(),
      ],
    };
  }

  private races(): Sheet {
    const { matches } = this.world;
    if (matches.mine) return this.games();
    return {
      kind: 'phone', title: 'Corrida', close: 'T', detail: 'A largada é a mesma para todos. Vá para lá antes de começar.',
      options: [
        ...COURSES.map((c, i): Option => ({ label: c.name, note: matches.waiting('race', i) ? `${matches.waiting('race', i)!.people.length} esperando` : c.onFoot ? 'a pé' : 'de carro', act: () => {
          matches.join('race', i);
          this.act.open(() => this.games());
          this.world.notify('Convide pela conversa, e comece por aqui');
        } })),
        { label: 'Voltar', act: () => this.act.open(() => this.games()) },
      ],
    };
  }

  /** The challenge that a new picture solves, or null. */
  judge(shot: Shot): (typeof PHOTO_QUESTS)[number] | null {
    return PHOTO_QUESTS.find((q) => !this.world.pocket.photos[q.id] && q.fits(shot)) ?? null;
  }

  /** Puts a picture in the album. */
  keepPhoto(id: string, picture: string): void {
    const quest = PHOTO_QUESTS.find((q) => q.id === id)!;
    this.world.pocket.photos[id] = picture;
    this.act.earn(quest.prize);
    this.world.play('coin');
    this.world.notify(`Desafio de foto: ${quest.name}. Ganhou ${reais(quest.prize)}`);
  }
}
