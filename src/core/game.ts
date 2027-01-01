import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import type { Manifest, Road, Tile } from '../../shared/mapFormat.ts';
import { FollowCamera } from '../controls/followCamera.ts';
import type { Input } from '../controls/input.ts';
import { isFull } from '../controls/touch.ts';
import { DEFAULT_LOOK, choiceOf } from '../../shared/look.ts';
import type { Look } from '../../shared/look.ts';
import { Player } from '../physics/player.ts';
import { STATE_LENGTH } from '../../shared/protocol.ts';
import type { NetState, Ride } from '../../shared/protocol.ts';
import { passengerSeats } from '../../shared/seats.ts';
import { STILL, writeGesture } from '../../shared/things.ts';
import type { Gesture } from '../../shared/things.ts';
import { INSTRUMENT_KINDS, hasPart } from '../../shared/samba.ts';
import { PoolView, FairView, Marks, Pigeons } from '../render/extrasView.ts';
import { BUS_HEIGHT, BUS_SEAT, BusModel } from '../render/busModel.ts';
import { BikeModel, rackGeometry, rackMesh } from '../render/bikeModel.ts';
import { Confetti } from '../render/confetti.ts';
import { Crowd } from '../render/crowd.ts';
import { Adventures } from '../play/adventures.ts';
import type { MatchClient } from '../play/matchClient.ts';
import { PLACE_STOPS } from '../play/taxi.ts';
import { findClues } from '../play/quests.ts';
import type { Shot } from '../play/quests.ts';
import { RACK, RACKS } from '../world/bikes.ts';
import { BUS, BUS_STOPS, busAt } from '../world/busLine.ts';
import type { BusState } from '../world/busLine.ts';
import { blocoAt, middleOf } from '../world/bloco.ts';
import { castOf } from '../world/cast.ts';
import { FAIR, STALL, beside, fairShops } from '../world/events.ts';
import { findWalkways } from '../world/walkways.ts';
import { periodOf, strokesBetween } from './dayCycle.ts';
import type { Period } from './dayCycle.ts';
import { TaxiGuest } from '../render/taxiGuest.ts';
import { Band } from '../audio/band.ts';
import { MUSIC_HEARD } from '../audio/sound.ts';
import type { Scene as SoundScene, Sound } from '../audio/sound.ts';
import type { RemotePlayers } from '../net/remotePlayers.ts';
import { Speech } from '../render/speech.ts';
import type { SurroundingsIndex } from '../world/surroundingsIndex.ts';
import type { Portrait } from '../controls/portraitCamera.ts';
import { PortraitCamera } from '../controls/portraitCamera.ts';
import { CarModel, createCarState } from '../render/carModel.ts';
import { PlayerModel } from '../render/playerModel.ts';
import type { WalkState } from '../render/playerModel.ts';
import type { Stage } from '../render/stage.ts';
import { KERB_HEIGHT } from '../render/groundGeometry.ts';
import { GROUPS } from '../physics/physicsWorld.ts';
import type { PhysicsWorld } from '../physics/physicsWorld.ts';
import RAPIER from '@dimforge/rapier3d-compat';
import { PLACE_NAMES, placeAt } from '../ui/cityMap.ts';
import type { Action, Ui } from '../ui/ui.ts';
import { BIKE, CAMERA, CAR, VIEW } from '../config/tuning.ts';
import type { Spots } from '../world/spots.ts';
import { Activities } from './activities.ts';
import type { Offering } from './activities.ts';
import type { Pocket } from './pocket.ts';
import type { Offer, OwnCar } from '../net/remotePlayers.ts';
import { createRoadHit } from '../world/roadIndex.ts';
import type { RoadIndex } from '../world/roadIndex.ts';
import { Simulation } from './simulation.ts';
import type { Intent } from './simulation.ts';

/** Beyond this distance from the kerb, no street name is shown. */
const STREET_NAME_RANGE = 12;
const NOTICE_TIME = 2.5;
/** The answer of the server about a seat takes less than this, in seconds. */
const ASK_TIME = 2;
/** From this far on, a mark shows where the own car is, in metres. */
const LOST_CAR = 9;

/** What the game needs from the rest of the program. */
export interface GameParts {
  stage: Stage;
  input: Input;
  ui: Ui;
  roads: RoadIndex;
  physics: PhysicsWorld;
  others: RemotePlayers;
  sound: Sound;
  /** Time of the server in milliseconds, for what everybody does together. */
  clock(): number;
  surroundings: SurroundingsIndex;
  spots: Spots;
  tiles: readonly Tile[];
  pocket: Pocket;
  matches: MatchClient;
  /** Hour of the city, from 0 to 24. */
  hour(): number;
  /** Rain and wet ground, from 0 to 1, and the seconds of rain so far. */
  weather(): { rain: number; wet: number; rained: number };
  /** Tells the others about a chord. */
  sendStrum(code: number): void;
  /** Asks the server for a seat, or tells it that this player got out. */
  askRide(to: Ride | null): void;
}

const SEATED: Gesture = { posture: 'sit', act: 'none', item: 'none' };
const isNamed = (r: Road): boolean => r.name !== null;
const isVehicleRoad = (r: Road): boolean => r.use === 'vehicle';

/** How far somebody can be to join a song. */
const RODA_RANGE = 14;
/** Nobody else has this number. */
const OWN = -1;
/** Numbers of the instruments that play along in the challenge, down from here. */
const BACKING = -2;
/** Numbers from here down are of src/world/cast.ts. */
const isCast = (id: number): boolean => id <= -100;
const isBacking = (id: number): boolean => id < 0 && !isCast(id);
/** How many people walk about, with a screen of each size. */
const WALKERS = { mouse: 34, touch: 16 };
const DANCERS = { mouse: 14, touch: 7 };
/** Where there are sounds of their own: the tower of the Catedral, the tables of the bar and the middle of the fair. */
const PLACES_HEARD = { bell: { x: -58, z: -8 }, bar: { x: -322, z: 239 }, fair: { x: -321.9, z: 305.9 } };
/** Seconds from one call of the fair to the next, and how far it is heard. */
const CALLS = { every: 8, reach: 45 };
const CONFETTI_NEAR = 75;
/** Places to get off the bus, relative to its middle: beside the door first. */
const BUS_EXITS: [x: number, z: number][] = [[2, -3.7], [2, -2], [2, 0], [2, 2], [2, 4], [-2, -3.7], [-2, 0], [-2, 3], [0, 6.2]];
const POOL_NEAR = 45;
/** Seconds of music ahead that the lane of the challenge shows. */
const LANE = 2.4;

/** Connects input, simulation, models, camera and interface. */
export class Game {
  readonly sim: Simulation;
  readonly camera: FollowCamera;
  readonly activities: Activities;
  private readonly playerModel = new PlayerModel(DEFAULT_LOOK);
  private readonly carModel = new CarModel(DEFAULT_LOOK);
  /** As they are drawn. Reused in every frame. */
  readonly walker: WalkState = { x: 0, y: 0, z: 0, heading: 0, speed: 0, grounded: true };
  readonly vehicle = createCarState();
  private readonly state: NetState = Array<number>(STATE_LENGTH).fill(0);
  private readonly portrait: PortraitCamera;
  private readonly hit = createRoadHit();
  private playerDrop = 0;
  private carDrop = KERB_HEIGHT;
  private look = DEFAULT_LOOK;
  /** The seat in somebody's car, in the mode 'ride'. */
  private ride: Ride | null = null;
  private asking = 0;
  private horn = false;
  private readonly band = new Band();
  /** The clock of the sounds minus that of the server, in seconds. */
  private beatOffset = 0;
  private impact = 0;
  private soft = false;
  private leaves = 0;
  private senseTime = 0;
  private readonly confetti: Confetti;
  /** Hour of the last frame, for the bell. */
  private lastHour: number | null = null;
  private lastCall = 0;
  private readonly speech: Speech;
  readonly adventures: Adventures;
  private readonly crowd: Crowd;
  private readonly pigeons: Pigeons;
  private readonly pool: PoolView;
  private readonly fair: FairView;
  private readonly marks: Marks;
  private readonly guest: TaxiGuest;
  private readonly stalls: ReturnType<PhysicsWorld['addStall']>[][];
  private readonly fairShops: Spots['shops'];
  private readonly parked = new BikeModel();
  private covered = false;
  /** The player already knows what the bicycle is for. */
  private rode = false;
  private readonly bus = new BusModel();
  private busState: BusState | null = null;
  private readonly busBody = { position: new Vector3(), rotation: new Quaternion(), speed: 0 };
  private onBus = false;
  /** Between the camera of the game and that of the table, from 0 to 1. */
  private readonly tableEye = new Vector3();
  private readonly tableLook = new Vector3();
  private atTable = false;
  private readonly euler = new Euler(0, 0, 0, 'YXZ');
  private readonly parts: GameParts;
  private readonly spot = new Vector3();
  private notice = '';
  private noticeTime = 0;
  private readonly intent: Intent = {
    right: 0, forward: 0, cameraYaw: 0, run: false, jump: false, throttle: 0, steer: 0, handbrake: false,
  };
  private readonly stage: Stage;
  private readonly input: Input;
  private readonly ui: Ui;
  private readonly roads: RoadIndex;

  constructor(parts: GameParts, spawn: Manifest['spawn']) {
    const { stage, input, ui, roads, physics } = (this.parts = parts);
    this.stage = stage;
    this.input = input;
    this.ui = ui;
    this.roads = roads;
    this.sim = new Simulation(physics, roads, spawn);
    this.camera = new FollowCamera(this.sim);
    this.speech = new Speech(stage.scene);
    this.portrait = new PortraitCamera(this.sim);
    stage.scene.add(this.playerModel.root, this.carModel.root);
    this.activities = new Activities({
      sim: this.sim, spots: parts.spots, pocket: parts.pocket, places: PLACE_NAMES,
      songNear: () => this.around[0]?.song ?? 0,
      isTaken: ({ x, z }) => parts.others.isSeated(x, z) || this.crowd.isSeated(x, z),
      stalls: () => (this.period === 'Manhã' ? this.fairShops : []),
      isCarBusy: () => parts.others.passengers(parts.others.self) > 0,
      greet: (emote) => this.crowd.react(emote),
      notify: (text) => this.notify(text),
      play: (effect) => parts.sound.play(effect),
      strum: (kind, code) => {
        this.playerModel.strum();
        parts.sound.music(kind, code, null, this.ears);
        parts.sendStrum(code);
      },
    });
    const ground = (x: number, z: number): number => this.sim.freeGround(x, z) ?? physics.terrain.heightAt(x, z);
    const clues = findClues(parts.tiles);
    this.adventures = new Adventures({
      sim: this.sim, spots: parts.spots, pocket: parts.pocket, clues, stops: PLACE_STOPS(clues, roads), matches: parts.matches,
      clock: () => parts.clock(),
      period: () => this.period,
      rain: () => parts.weather().rain,
      openShops: () => [...parts.spots.shops.filter((s) => s.delivers), ...(this.period === 'Manhã' ? this.fairShops.filter((s) => s.goods.some((g) => g.item !== 'flower')) : [])],
      neighbours: () => parts.others.list(),
      listeners: () => this.crowd.listeners() + parts.others.list().filter((o) => !o.inCar && o.distance < RODA_RANGE).length,
      followers: () => this.crowd.followers(OWN),
      partsNear: (song) => this.around.filter((m) => m.song === song).map((m) => m.instrument),
      offers: () => this.offers(),
      isCarBusy: () => parts.others.passengers(parts.others.self) > 0,
      notify: (text) => this.notify(text),
      play: (effect) => parts.sound.play(effect),
      strum: (kind, code) => {
        this.playerModel.strum();
        parts.sound.music(kind, code, null, this.ears);
        parts.sendStrum(code);
      },
    }, this.activities);
    this.activities.extras = this.adventures;
    const ways = findWalkways(parts.tiles, (x, z) => this.sim.freeGround(x, z));
    this.crowd = new Crowd(stage.scene, castOf(parts.spots, ways, ground, input.touch ? WALKERS.touch : WALKERS.mouse, input.touch ? DANCERS.touch : DANCERS.mouse), (x, z) => physics.terrain.heightAt(x, z) - this.playerDropAt({ x, z }));
    this.confetti = new Confetti(stage.scene);
    this.pigeons = new Pigeons(stage.scene, (x, z) => physics.terrain.heightAt(x, z));
    this.pool = new PoolView(stage.scene, parts.spots.tables);
    this.fair = new FairView(stage.scene, ground);
    this.fairShops = fairShops(ground);
    this.stalls = FAIR.map((stall) => {
      const { x, z, heading } = stall, y = ground(x, z), tent = beside(stall, 0, (STALL.front - STALL.back) / 2);
      return [
        physics.addStall(x, y, z, heading, { x: STALL.halfX, y: STALL.height / 2 + 0.2, z: STALL.halfZ }),
        physics.addStall(tent.x, y + STALL.roof, tent.z, heading, { x: STALL.side, y: 0.3, z: (STALL.front + STALL.back) / 2 }, true),
      ];
    });
    this.marks = new Marks(stage.scene, ground);
    this.guest = new TaxiGuest(stage.scene);
    const racks = rackGeometry();
    for (const { x, z, heading } of RACKS) {
      const y = ground(x, z), rack = rackMesh(racks);
      rack.position.set(x, y, z);
      rack.rotation.y = heading;
      physics.addStall(x, y, z, heading, RACK.half).setEnabled(true);
      stage.scene.add(rack);
    }
    stage.scene.add(this.bus.root, this.parked.root);
  }

  private get period(): Period {
    return periodOf(this.parts.hour());
  }

  /** Who plays a song close enough to join, closest first. */
  private get around(): ReturnType<RemotePlayers['musicians']> {
    return [...this.parts.others.musicians(), ...this.crowd.musicians()].filter((m) => m.distance < RODA_RANGE).sort((a, b) => a.distance - b.distance);
  }

  /** What the key E finds besides the usual things: the bus at its stop, and people. */
  private offers(): Offering[] {
    const { busState: bus, activities, parts } = this, out: Offering[] = [];
    if (bus && bus.stop !== null) {
      const sin = Math.sin(bus.heading), cos = Math.cos(bus.heading), dx = BUS.door.x + 0.7, dz = BUS.door.z;
      const x = bus.x + cos * dx + sin * dz, z = bus.z - sin * dx + cos * dz;
      out.push({
        at: { x, y: parts.physics.terrain.heightAt(x, z), z }, reach: 3, title: 'Pegar o ônibus', detail: `Até ${BUS_STOPS[bus.stop + 1]?.name ?? 'o ponto final'}, R$ ${BUS.fare}`, name: 'Entrar',
        act: () => {
          if (activities.money < BUS.fare) {
            this.notify(`A passagem custa R$ ${BUS.fare}`);
            parts.sound.play('refused');
            return;
          }
          activities.earn(-BUS.fare);
          activities.stop();
          parts.sound.play('coin');
          this.sim.board(this.busBody);
          this.onBus = true;
          this.notify('Desça em qualquer ponto com E');
        },
      });
    }
    const { sim } = this;
    if (sim.canMount) out.push({ at: sim.bike!, reach: 2, title: 'Subir na bicicleta', detail: '', name: 'Subir', act: () => this.mount() });
    for (const { x, z } of RACKS) {
      out.push({ at: { x, y: parts.physics.terrain.heightAt(x, z), z }, reach: RACK.reach, title: 'Pegar uma bicicleta', detail: 'É de graça. Deixe onde quiser', name: 'Pegar', act: () => this.mount(sim.player.heading) });
    }
    for (const { id, x, y, z } of this.crowd.near(2)) out.push({ at: { x, y, z }, reach: 2, title: 'Conversar', detail: '', name: 'Conversar', act: () => this.crowd.talkTo(id) });
    return out;
  }

  private mount(heading?: number): void {
    const { sim, activities, adventures, parts } = this;
    if (adventures.onlyOnFoot) this.notify('Este jogo é só a pé');
    else if (sim.mount(heading)) {
      activities.stop();
      parts.sound.play('bell');
      if (!this.rode) {
        this.rode = true;
        this.notify('Para trabalhar com ela, use Entregas (T)');
      }
    }
  }

  private dismount(): void {
    const { sim } = this;
    if (sim.dismount() === 'too-fast') this.notify('Freie para descer');
    else if (sim.bike && RACKS.some((r) => Math.hypot(r.x - sim.bike!.x, r.z - sim.bike!.z) < RACK.reach + 1)) {
      sim.bike = null;
      this.notify('Bicicleta devolvida');
    }
  }

  setLook(look: Look): void {
    this.look = look;
    this.playerModel.setLook(look);
    this.carModel.setLook(look);
  }

  step(dt: number): void {
    const { input, intent, sim, activities } = this;
    activities.step(input, dt);
    const { frozen } = this.adventures;
    const x = input.axis('KeyA', 'KeyD') || input.axis('ArrowLeft', 'ArrowRight') || input.stick.x;
    const y = input.axis('KeyS', 'KeyW') || input.axis('ArrowDown', 'ArrowUp');
    intent.right = intent.steer = x;
    intent.forward = y || input.stick.y;
    intent.throttle = y;
    intent.cameraYaw = this.camera.yaw;
    intent.run = input.isDown('ShiftLeft') || input.isDown('ShiftRight') || isFull(input.stick);
    intent.handbrake = input.isDown('Space');
    intent.jump = input.consume('Space');
    if (activities.photo) {
      intent.jump = false;
      // Whoever takes a selfie looks at the camera, and would walk backwards.
      if (activities.photo === 'selfie') intent.right = intent.forward = 0;
    }
    if (frozen) {
      intent.right = intent.forward = intent.steer = intent.throttle = 0;
      intent.jump = false;
      intent.handbrake = true;
    }
    if (input.consume('KeyE') && !frozen) this.toggleCar();
    if (input.consume('KeyF')) this.changeSeat();
    const horn = (sim.mode === 'drive' || sim.cycling) && input.isDown('KeyH');
    if (horn && !this.horn && sim.cycling) this.parts.sound.play('bell');
    this.horn = horn;
    if (intent.jump && sim.mode === 'walk' && !sim.cycling && !sim.perch && sim.player.grounded) this.parts.sound.play('jump');
    sim.step(dt, intent);
    if (sim.mode === 'drive') this.impact = Math.max(this.impact, sim.car.impact);
    input.endStep();
  }

  /** From the menu, for whoever is stuck: back on the closest street, with the car if driving. */
  respawn(): void {
    const { sim, adventures } = this;
    if (adventures.frozen) this.notify('Espere um pouco para renascer');
    else if (sim.mode === 'ride') this.notify('Na carona, só quem dirige pode renascer');
    else this.notify(sim.recover() ? 'De volta à rua mais próxima' : 'Nenhuma rua livre por perto');
  }

  private toggleCar(): void {
    const { sim, parts } = this;
    if (sim.mode === 'walk') {
      const offer = this.offer();
      if (this.activities.interact(this.carDistance(offer))) return;
      if (sim.cycling) {
        this.dismount();
        return;
      }
      if (offer) {
        parts.askRide(offer.ride);
        this.asking = ASK_TIME;
      } else if (sim.enter()) parts.sound.play('door');
      return;
    }
    const riding = sim.mode === 'ride';
    const result = this.onBus ? sim.exit(false, BUS_EXITS) : sim.exit();
    if (result === 'ok') {
      parts.sound.play('door');
      if (riding && !this.onBus) parts.askRide(null);
      this.onBus = false;
      this.ride = null;
    }
    if (result === 'too-fast') this.notify(this.onBus ? 'O ônibus ainda não chegou ao ponto' : riding ? 'Espere o carro parar para descer' : 'Pare o carro para sair');
    if (result === 'blocked') this.notify('Sem espaço para sair. Volte à rua primeiro');
  }

  /** From the player to the side of the car that E would open. */
  private carDistance(offer: Offer | null): number {
    const { sim } = this;
    if (offer) return offer.distance - CAR.halfWidth;
    if (!sim.canEnter) return Infinity;
    const p = sim.player.body.translation(), c = sim.car.body.translation();
    return Math.hypot(p.x - c.x, p.z - c.z) - CAR.halfWidth;
  }

  /** Where the player hears from. */
  get ears(): { x: number; z: number; yaw: number } {
    const { x, z } = this.place;
    return { x, z, yaw: this.camera.yaw };
  }

  /** The seat of somebody else that E would take, unless the own car is closer. */
  private offer(): Offer | null {
    const { sim } = this;
    if (sim.mode !== 'walk' || sim.perch || sim.cycling) return null;
    const p = sim.player.body.translation(), c = sim.car.body.translation();
    const offer = this.parts.others.offerNear(p.x, p.y, p.z);
    return offer && sim.canEnter && Math.hypot(p.x - c.x, p.z - c.z) <= offer.distance ? null : offer;
  }

  private changeSeat(): void {
    if (!this.ride) return;
    const next = this.parts.others.nextSeat(this.ride);
    if (next) {
      this.parts.askRide(next);
      this.asking = ASK_TIME;
    } else this.notify('Não há outro lugar livre neste carro');
  }

  /** What the server says about the seat of this player. */
  setRide(to: Ride | null): void {
    const { sim, parts } = this;
    const asked = this.asking > 0;
    this.asking = 0;
    if (!to) {
      if (sim.mode === 'ride' && !this.onBus) this.leaveCar('O carro foi embora');
      else if (asked) {
        this.notify('Esse lugar não está mais livre');
        parts.sound.play('refused');
      }
      return;
    }
    const car = parts.others.carOf(to.car);
    if (!car || sim.mode === 'drive' || (sim.mode === 'walk' && !asked)) {
      parts.askRide(null);
      return;
    }
    if (this.ride?.car !== to.car || this.ride.seat !== to.seat) parts.sound.play('door');
    sim.board(car.vehicle);
    this.onBus = false;
    this.ride = to;
  }

  private leaveCar(why: string): void {
    this.ride = null;
    this.sim.exit(true);
    this.notify(why);
  }

  /** A balloon over the own head. */
  say(text: string): void {
    this.speech.say(text);
  }

  notify(text: string): void {
    this.notice = text;
    this.noticeTime = NOTICE_TIME;
  }

  /** Where the player is, on foot or in a car. */
  get place(): { x: number; z: number; heading: number } {
    const { sim, walker, vehicle } = this;
    if (sim.mode === 'drive') return { x: vehicle.position.x, z: vehicle.position.z, heading: sim.car.heading };
    return { x: walker.x, z: walker.z, heading: walker.heading };
  }

  /** With somebody else in the same car. */
  get isSharingCar(): boolean {
    const { others } = this.parts;
    return this.ride !== null || others.passengers(others.self) > 0;
  }

  get ownCar(): OwnCar {
    return { root: this.carModel.root, vehicle: this.vehicle, look: this.look };
  }

  /** The own car, for the map, unless the player drives it. */
  get parkedCar(): { x: number; z: number; heading: number } | null {
    const { sim, vehicle: { position: p } } = this;
    return sim.mode === 'drive' ? null : { x: p.x, z: p.z, heading: sim.car.heading };
  }

  /** What the others need to know, as it is drawn. Reused. */
  readState(): NetState {
    const { sim, walker: w, vehicle: { position: p, rotation: r, steer, braking }, state } = this;
    [sim.mode === 'drive' ? 1 : 0, w.x, w.y, w.z, w.heading, w.grounded ? 0 : 1, p.x, p.y, p.z, r.x, r.y, r.z, r.w, steer, braking ? 1 : 0, this.horn ? 1 : 0, ...writeGesture(this.onBus ? SEATED : sim.mode === 'walk' ? this.activities.gesture : STILL), sim.mode === 'walk' ? this.activities.song : 0, ...(sim.bike ? [1, sim.bike.x, sim.bike.y - this.playerDropAt(sim.bike), sim.bike.z, sim.bike.heading] : [0, 0, 0, 0, 0])].forEach((v, i) => (state[i] = v));
    return state;
  }

  /** A bicycle on the street stands on the road that is drawn. */
  private playerDropAt(p: { x: number; z: number }): number {
    return this.roads.nearest(p.x, p.z, this.hit, isVehicleRoad) && this.hit.distance < this.hit.road!.width / 2 ? KERB_HEIGHT : 0;
  }

  /** While paused, only the picture is refreshed. `preview` is what is being customized. */
  render(dt: number, alpha: number, paused: boolean, preview: Portrait | null, covered: number): void {
    const { sim, parts } = this;
    const time = paused ? 0 : dt;
    this.asking -= time;
    this.updateBus(dt);
    sim.wet = parts.weather().wet;
    // The driver left, or the connection was lost.
    if (this.ride && !parts.others.carOf(this.ride.car)) this.leaveCar('O carro foi embora');
    sim.car.pose.interpolate(paused ? 1 : alpha);
    if (sim.mode === 'walk') sim.player.pose.interpolate(paused ? 1 : alpha);

    if (!paused) {
      this.activities.update(time, placeAt(this.place.x, this.place.z));
      this.adventures.update(time);
    }
    parts.others.hidden = this.adventures.hidden;
    parts.others.nameless = this.activities.photo === 'selfie';
    // Chairs already are where they are drawn.
    this.playerDrop = sim.perch && !sim.perch.floor ? 0 : this.kerbDrop(sim.player.pose.position, this.playerDrop, time);
    this.carDrop = this.kerbDrop(sim.car.pose.position, this.carDrop, time);
    this.updateModels(preview ? dt : time, preview !== null);
    this.camera.update(time, this.input, this.stage.camera);
    if (!paused) this.watchTable(dt);
    this.portrait.update(dt, preview, this.stage.camera, covered);
    this.aimPhone(preview !== null);
    this.updateCity(dt, paused);

    const p = sim.mode === 'walk' ? sim.player.pose.position : sim.ride.position;
    this.speech.update(time, p.x, p.y + (sim.mode === 'walk' ? 1.4 : 1.5), p.z, preview === null, this.ride ? this.ride.seat : sim.mode === 'drive' ? 0 : null);
    // Most of the shadows on screen are ahead of the camera.
    this.stage.setFocus(p.x - Math.sin(this.camera.yaw) * 70, p.y, p.z - Math.cos(this.camera.yaw) * 70);
    if (!paused) this.updateHud(p.x, p.z, time);
    for (const at of parts.others.rings()) parts.sound.ring(at, this.ears);
    parts.sound.update(dt, this.listen(p.x, p.z, dt, paused));
    if (!paused) this.playSongs();
    this.impact = 0;
  }

  /** The songs of everybody around, by the same clock. */
  private playSongs(): void {
    const { parts: { others, sound, clock }, activities: { instrument, song } } = this;
    const now = clock() / 1000, offset = sound.time - now;
    // The clock of the sounds advances in small jumps, which would be heard in the rhythm.
    this.beatOffset = Math.abs(offset - this.beatOffset) > 0.08 ? offset : this.beatOffset + (offset - this.beatOffset) * 0.03;
    const { rhythm } = this.adventures;
    // In the challenge, the rest of the roda plays along, and nobody else is heard.
    const all = rhythm
      ? INSTRUMENT_KINDS.filter((k) => k !== rhythm.kind && hasPart(rhythm.song, k)).slice(0, 5).map((k, i) => ({ id: BACKING - i, song: rhythm.song, instrument: k }))
      : [...others.musicians(), ...this.crowd.musicians()].filter((m) => m.distance < MUSIC_HEARD);
    for (const { id, instrument: kind, code, delay } of this.band.play(now, instrument && song ? [{ id: OWN, song, instrument }, ...all] : all)) {
      sound.music(kind, code, isBacking(id) ? null : isCast(id) ? this.crowd.whereIs(id) : others.whereIs(id), this.ears, now + delay + this.beatOffset);
      if (id === OWN) this.playerModel.strum();
      else if (isCast(id)) this.crowd.strum(id);
      else if (id >= 0) others.strum(id);
    }
  }

  /** What somebody else played with the hands. */
  hearStrum(id: number, code: number): void {
    const { others, sound } = this.parts, at = others.whereIs(id), kind = others.instrumentOf(id);
    if (!at || !kind) return;
    others.strum(id);
    sound.music(kind, code, at, this.ears);
  }

  /** The picture of the phone: what the player sees, or the player. */
  private aimPhone(still: boolean): void {
    const { sim, stage: { camera }, activities: { photo } } = this;
    const active = photo !== null && !still && sim.mode === 'walk';
    this.playerModel.root.visible = !(active && photo === 'front') && !(this.atTable && this.adventures.myShot && !still);
    this.playerModel.filming = active;
    const fov = active && photo === 'selfie' ? CAMERA.selfie.fov : VIEW.fov;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (!active) return;
    if (photo === 'selfie' && sim.perch) {
      // Whoever sits does not turn, so the camera stays in front.
      const front = sim.perch.heading + Math.PI, off = Math.atan2(Math.sin(this.camera.yaw - front), Math.cos(this.camera.yaw - front));
      this.camera.yaw = front + MathUtils.clamp(off, -CAMERA.selfie.maxTurn, CAMERA.selfie.maxTurn);
    }
    // No higher than the arm goes.
    if (photo === 'selfie') this.camera.pitch = Math.max(this.camera.pitch, CAMERA.selfie.minPitch);
    const p = sim.player.pose.position;
    camera.position.set(p.x, p.y + (sim.perch ? (sim.perch.floor ? -0.12 : 0.32) : 0.72), p.z);
    if (photo === 'front') return;
    if (!sim.perch) sim.player.heading = this.camera.yaw + Math.PI;
    camera.getWorldDirection(this.spot);
    const { distance, aside, side, down, ahead } = CAMERA.selfie;
    camera.position.addScaledVector(this.spot, -distance);
    camera.translateX(aside);
    camera.updateMatrixWorld();
    // The arm goes to the phone, which is the camera, and leaves by the corner of the picture.
    this.playerModel.holdCamera(camera.localToWorld(this.spot.set(-side, -down, -ahead)), camera.position);
  }

  private updateModels(dt: number, still: boolean): void {
    const { sim, walker, vehicle, playerModel, carModel, stage } = this;
    const { player, car } = sim;
    vehicle.position.copy(car.pose.position);
    vehicle.position.y -= this.carDrop;
    vehicle.rotation.copy(car.pose.rotation);
    vehicle.speed = car.speed;
    vehicle.steer = car.steer;
    vehicle.braking = sim.mode === 'drive' && car.braking;
    vehicle.driven = sim.mode === 'drive';
    for (let i = 0; i < car.wheelCount; i++) vehicle.wheels[i] = car.wheelHeight(i);
    carModel.update(vehicle, dt);

    const p = player.pose.position;
    walker.x = p.x;
    walker.y = p.y + Player.feet - this.playerDrop;
    walker.z = p.z;
    walker.heading = player.heading;
    // Nobody poses for a portrait running or in the air.
    walker.speed = still ? 0 : player.speed;
    walker.grounded = still || player.grounded;
    const host = this.ride ? this.parts.others.carOf(this.ride.car) : null;
    if (host) {
      walker.x = host.vehicle.position.x;
      walker.y = host.vehicle.position.y - 0.6;
      walker.z = host.vehicle.position.z;
      walker.heading = sim.ride.heading;
      walker.speed = 0;
    }
    if (this.onBus) {
      const { position, rotation } = this.busBody, at = this.spot.set(BUS_SEAT.x, BUS_SEAT.y - 0.46, BUS_SEAT.z).applyQuaternion(rotation).add(position);
      Object.assign(walker, { x: at.x, y: at.y, z: at.z, heading: sim.ride.heading, speed: 0, grounded: true });
    }
    // Whoever is in a car is part of it.
    const parent = this.onBus ? this.bus.root : host ? host.root : sim.mode === 'drive' ? carModel.root : stage.scene;
    if (playerModel.root.parent !== parent) parent.add(playerModel.root);
    if (this.onBus) playerModel.ride(BUS_SEAT, dt);
    else if (host) {
      const seats = passengerSeats(host.look);
      playerModel.ride(seats[Math.min(this.ride!.seat, seats.length) - 1]!, dt);
    } else if (sim.mode === 'drive') playerModel.sit(car.steer);
    else playerModel.walk(walker, dt, still && !sim.perch ? STILL : this.activities.gesture);
  }

  /** The road is drawn lower than the ground of the physics, so the models follow it. */
  private kerbDrop(p: { x: number; z: number }, current: number, dt: number): number {
    const onRoad = this.roads.nearest(p.x, p.z, this.hit, isVehicleRoad) && this.hit.distance < this.hit.road!.width / 2;
    return MathUtils.damp(current, onRoad ? KERB_HEIGHT : 0, 14, dt);
  }

  private updateHud(x: number, z: number, dt: number): void {
    const { sim, ui, hit, intent } = this;
    ui.setPlace(placeAt(x, z));
    const near = this.roads.nearest(x, z, hit, isNamed) && hit.distance < hit.road!.width / 2 + STREET_NAME_RANGE;
    ui.setStreet(near ? hit.road!.name! : '');
    ui.setSpeed(sim.cycling ? sim.player.speed : sim.mode === 'walk' ? null : sim.ride.speed, (sim.mode === 'drive' || sim.cycling) && intent.handbrake, sim.cycling);
    this.noticeTime -= dt;
    ui.setNotice(this.noticeTime > 0 ? this.notice : '');
    ui.setActions(this.actions());
    const { activities } = this;
    ui.setSheet(activities.sheet);
    ui.setMoney(activities.money);
    ui.setPhoto(activities.photo !== null);
    const { adventures } = this, now = this.parts.clock() / 1000, { banner, cover, gauge } = adventures.hud;
    ui.setBanner(banner);
    ui.setCover(cover);
    ui.setGauge(gauge);
    ui.setLane(adventures.rhythm && adventures.rhythm.notes.filter((n) => n.time > now - 0.35 && n.time < now + LANE).map((n) => ({ key: n.time, at: (n.time - now) / LANE, digit: n.digit, label: n.label, result: n.result })));
    const game = adventures.table?.domino;
    ui.setDominoes(game ? { line: game.line, hand: this.parts.matches.hand, players: adventures.table!.people.map((p, i) => ({ name: p.name, tiles: game.counts[i]!, turn: i === game.turn })) } : null);
    this.updateMarks();
  }

  /** What each key does now. */
  private actions(): Action[] {
    const { sim, input } = this;
    const held = (...codes: string[]): boolean => codes.some((c) => input.isDown(c));
    const move = held('KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight');
    const { activities } = this;
    if (sim.mode === 'walk') {
      if (activities.special) return activities.special;
      if (sim.cycling) {
        const { target } = activities;
        return [
          { key: 'W A S D', icon: 'move', name: 'Pedalar', held: move },
          { key: 'Shift', icon: 'run', name: 'Mais rápido', held: held('ShiftLeft', 'ShiftRight') },
          { key: 'Espaço', icon: 'brake', name: 'Frear', held: held('Space') },
          { key: 'H', icon: 'horn', name: 'Campainha', held: held('KeyH') },
          { key: 'T', icon: 'parcel', name: this.adventures.courier.on ? 'Parar as entregas' : 'Entregas', held: held('KeyT') },
          { key: 'E', icon: target ? 'hand' : 'bike', name: target?.name ?? 'Descer', held: held('KeyE'), off: !target && sim.player.speed > BIKE.maxExitSpeed },
        ];
      }
      const offer = this.offer(), car = this.carDistance(offer), { target } = activities;
      const near = target && target.distance <= car ? target : null;
      return [
        { key: 'W A S D', icon: 'move', name: 'Andar', held: move },
        { key: 'Shift', icon: 'run', name: 'Correr', held: held('ShiftLeft', 'ShiftRight') },
        { key: 'Espaço', icon: 'jump', name: 'Pular', held: held('Space') },
        { key: 'E', icon: sim.perch ? 'jump' : near ? 'hand' : 'door', name: sim.perch ? 'Levantar' : (near?.name ?? 'Entrar'), held: held('KeyE'), off: !near && !sim.perch && !sim.canEnter && !offer },
        ...activities.extra,
      ];
    }
    const moving = Math.abs(sim.ride.speed) > CAR.maxExitSpeed;
    const leave: Action = { key: 'E', icon: 'door', name: 'Sair', held: held('KeyE'), off: moving };
    if (this.onBus) return [{ ...leave, name: 'Descer' }];
    if (sim.mode === 'ride') return [{ key: 'F', icon: 'seat', name: 'Trocar de lugar', held: held('KeyF') }, leave];
    return [
      ...(input.touch
        ? [{ key: 'W', icon: 'jump' as const, name: 'Acelerar', held: held('KeyW') }, { key: 'S', icon: 'down' as const, name: 'Freio e ré', held: held('KeyS') }]
        : [{ key: 'W A S D', icon: 'move' as const, name: 'Dirigir', held: move }]),
      { key: 'Espaço', icon: 'brake', name: 'Freio de mão', held: held('Space') },
      { key: 'H', icon: 'horn', name: 'Buzina', held: held('KeyH') },
      { key: 'T', icon: 'coin', name: this.adventures.taxi.on ? 'Parar o táxi' : 'Táxi', held: held('KeyT') },
      leave,
    ];
  }

  /** What floats over the city: the key that opens a car, and where the own car is. */
  private updateMarks(): void {
    const { sim, ui, parts, vehicle: { position: own } } = this;
    const offer = this.offer();
    const host = offer && parts.others.carOf(offer.ride.car);
    const { target, goal, sheet } = this.activities;
    if (sheet || this.adventures.table || this.adventures.rhythm) ui.setPrompt('', '', null);
    else if (target && target.distance <= this.carDistance(offer)) ui.setPrompt(target.title, target.detail, this.onScreen(target, 1.25));
    else if (offer && host) ui.setPrompt(`Carona com ${offer.nick}`, offer.seatName, this.onScreen(host.vehicle.position, 1.35));
    else if (sim.mode === 'walk' && sim.canEnter) ui.setPrompt('Entrar no carro', '', this.onScreen(own, 1.35));
    else ui.setPrompt('', '', null);
    const p = sim.mode === 'walk' ? sim.player.pose.position : sim.ride.position;
    ui.setGoal(goal && `${goal.text} · ${Math.round(Math.hypot(goal.x - p.x, goal.z - p.z))} m`, goal && this.onScreen(goal, 2.3));
    const far = Math.hypot(p.x - own.x, p.z - own.z);
    ui.setCarMark(sim.mode === 'walk' && far > LOST_CAR ? far : null, sim.mode === 'walk' ? this.onScreen(own, 1.7) : null);
  }

  // --- What moves by the clock of the city

  private updateBus(dt: number): void {
    const { parts: { clock, physics: { terrain } }, busBody: b, bus, sim } = this;
    const state = (this.busState = busAt(clock() / 1000));
    if (this.onBus && (!state || sim.mode !== 'ride')) {
      this.onBus = false;
      if (sim.mode === 'ride') {
        sim.exit(true, BUS_EXITS);
        this.notify('Ponto final');
      }
    }
    const away = this.onBus ? { distance: 7, height: 1.6 } : sim.cycling ? CAMERA.bike : { distance: 0, height: 0 };
    this.camera.extra.distance = away.distance;
    this.camera.extra.height = away.height;
    bus.root.visible = state !== null;
    if (!state) return;
    const { x, z, heading, speed } = state, sin = Math.sin(heading) * 3, cos = Math.cos(heading) * 3;
    const front = terrain.heightAt(x - sin, z - cos), rear = terrain.heightAt(x + sin, z + cos);
    b.position.set(x, (front + rear) / 2 + BUS_HEIGHT - KERB_HEIGHT, z);
    b.rotation.setFromEuler(this.euler.set(Math.atan2(front - rear, 6), heading, 0));
    b.speed = speed;
    bus.root.position.copy(b.position);
    bus.root.quaternion.copy(b.rotation);
    bus.update(dt, state.next, Math.hypot(x - this.place.x, z - this.place.z) < 80, this.stage.night);
  }

  private updateCity(dt: number, paused: boolean): void {
    const { parts, sim, adventures, activities, place: me, walker } = this, { period } = this, now = parts.clock(), { rain, rained } = parts.weather();
    this.parked.root.visible = sim.bike !== null;
    if (sim.bike) this.parked.park(sim.bike.x, sim.bike.y - this.playerDropAt(sim.bike), sim.bike.z, sim.bike.heading);
    const plays = activities.instrument !== null && (activities.song > 0 || adventures.rhythm !== null);
    this.crowd.update(dt, now / 1000, period, me, plays, (at) => parts.others.isSeated(at.x, at.z) || (sim.perch !== null && Math.hypot(sim.perch.x - at.x, sim.perch.z - at.z) < 0.3), rain, rained,
      [...(plays && sim.mode === 'walk' && !sim.perch ? [{ id: OWN, x: me.x, z: me.z, speed: sim.player.speed }] : []), ...parts.others.leaders()]);
    const bloco = middleOf(now / 1000), close = bloco !== null && blocoAt(now / 1000)!.phase !== 'gather' && Math.hypot(bloco.x - me.x, bloco.z - me.z) < CONFETTI_NEAR;
    this.confetti.update(now / 1000, close ? { ...bloco, y: parts.physics.terrain.heightAt(bloco.x, bloco.z) } : null);
    this.ringBell(paused);
    this.callOut(now / 1000, paused);
    const speed = sim.mode === 'walk' ? sim.player.speed : Math.abs(sim.ride.speed);
    this.pigeons.update(dt, period !== 'Noite' && rain < 0.3, me.x, me.z, sim.mode !== 'walk' || sim.cycling ? 6 : speed > 3 ? 4.5 : 1.7);
    const fair = period === 'Manhã';
    this.fair.root.visible = fair;
    this.stalls.forEach((parts, i) => {
      // Never around somebody.
      if (parts[0]!.isEnabled() !== fair && (!fair || Math.hypot(FAIR[i]!.x - me.x, FAIR[i]!.z - me.z) > 4)) for (const part of parts) part.setEnabled(fair);
    });
    this.marks.update(dt, paused ? [] : adventures.gates, adventures.hiddenTiles, me);
    this.marks.hat.visible = plays && sim.mode === 'walk' && sim.player.speed < 1;
    this.marks.hat.position.set(walker.x - Math.sin(walker.heading) * 1.1, walker.y, walker.z - Math.cos(walker.heading) * 1.1);
    this.guest.update(dt, adventures.taxi.fare, this.carModel.root, this.look, me);
    const [first] = parts.spots.tables, near = first !== undefined && Math.hypot(first.x - me.x, first.z - me.z) < POOL_NEAR;
    const table = adventures.table?.pool ? adventures.table : null;
    this.pool.light(table ? table.variant : null, me, this.stage.night);
    this.pool.update(dt, now, parts.matches.all.values(), near, table && adventures.myShot ? { table: table.variant, angle: adventures.aim, power: adventures.hud.gauge ?? 0 } : null, (kind) => parts.sound.play(kind === 'hit' ? 'click' : 'drop'));
  }

  private ringBell(paused: boolean): void {
    const hour = this.parts.hour(), strokes = this.lastHour === null || paused ? 0 : strokesBetween(this.lastHour, hour);
    this.lastHour = hour;
    if (strokes) this.parts.sound.toll(strokes, PLACES_HEARD.bell, this.ears);
  }

  /** One seller after the other, the same for everybody. */
  private callOut(now: number, paused: boolean): void {
    const turn = Math.floor(now / CALLS.every);
    if (turn === this.lastCall) return;
    this.lastCall = turn;
    const i = (turn * 5) % FAIR.length, stall = FAIR[i]!, { x, z } = this.place;
    if (paused || this.period !== 'Manhã' || Math.hypot(stall.x - x, stall.z - z) > CALLS.reach) return;
    this.parts.sound.cry(i, stall, this.ears);
    this.crowd.shout(stall.line);
  }

  /** At a pool table the camera is behind the cue, or over the table while the others play. */
  private watchTable(dt: number): void {
    const { adventures, parts, stage: { camera }, input, tableEye: eye, tableLook: look } = this, m = adventures.table;
    if (!m?.pool) {
      this.atTable = false;
      return;
    }
    const table = parts.spots.tables[m.variant]!, wanted = this.spot.clone(), to = this.spot.clone();
    if (adventures.myShot) {
      adventures.aim += input.mouseX * (input.isDown('ShiftLeft') ? 0.0002 : 0.0016);
      const cue = m.pool.balls[0] ?? [0, 0], at = PoolView.place(table, cue[0], cue[1]), way = table.heading - adventures.aim, dx = Math.cos(way), dz = -Math.sin(way);
      wanted.set(at.x - dx * 1.15, at.y + 0.6, at.z - dz * 1.15);
      to.set(at.x + dx * 0.6, at.y, at.z + dz * 0.6);
    } else {
      const side = PoolView.place(table, 0, 1.25);
      wanted.set(side.x, side.y + 1.75, side.z);
      to.set(table.x, table.y, table.z);
    }
    const ease = this.atTable ? 1 - Math.exp(-9 * dt) : 1;
    this.atTable = true;
    eye.lerp(wanted, ease);
    look.lerp(to, ease);
    camera.position.copy(eye);
    camera.lookAt(look);
  }

  /** What is in the picture of the phone, for the challenges. */
  readShot(): Shot | null {
    const { activities: { photo, gesture }, sim, place, parts, busState, period } = this;
    if (!photo) return null;
    const { x, z } = place;
    return {
      mode: photo, x, z, period, item: gesture.item, seated: sim.perch !== null,
      sees: (at, reach) => {
        if (!at || Math.hypot(at.x - x, at.z - z) > reach) return false;
        const on = this.onScreen({ x: at.x, y: parts.physics.terrain.heightAt(at.x, at.z), z: at.z }, 1.2);
        return on !== null && Math.abs(on.x) < 0.95 && Math.abs(on.y) < 0.95;
      },
      musician: this.around[0]?.distance ?? Infinity, car: this.vehicle.position, bus: busState, pigeons: this.pigeons.near(x, z),
      fair: period === 'Manhã' ? [...FAIR].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]! : null,
    };
  }

  /** Where a point is in the picture, from -1 to 1, right and up. Null behind the camera. */
  private onScreen(p: { x: number; y: number; z: number }, above: number): { x: number; y: number } | null {
    const { camera } = this.stage;
    camera.updateMatrixWorld();
    const at = this.spot.set(p.x, p.y + above, p.z).applyMatrix4(camera.matrixWorldInverse);
    if (at.z > -0.1) return null;
    at.applyMatrix4(camera.projectionMatrix);
    return { x: at.x, y: at.y };
  }

  private listen(x: number, z: number, dt: number, paused: boolean): SoundScene {
    const { sim, parts, intent } = this;
    this.senseTime -= dt;
    if (this.senseTime < 0) {
      this.senseTime = 0.25;
      this.soft = parts.surroundings.isSoft(x, z);
      this.leaves = parts.surroundings.leafiness(x, z);
      const top = sim.mode === 'walk' ? sim.player.pose.position.y + 0.9 : sim.ride.position.y + 1;
      this.covered = parts.physics.world.castRay(new RAPIER.Ray({ x, y: top, z }, { x: 0, y: 1, z: 0 }), 25, true, undefined, GROUPS.camera, undefined, sim.mode === 'walk' ? sim.player.body : sim.car.body) !== null;
    }
    const own = sim.mode === 'drive' ? { x, z, speed: sim.car.speed, throttle: sim.car.braking ? 0 : intent.throttle, horn: this.horn, voice: choiceOf(this.look, 'carHorn'), running: true } : null;
    const host = this.ride ? parts.others.soundOf(this.ride.car) : null;
    return {
      x, z, yaw: this.camera.yaw, paused, car: own ?? host, slip: own ? sim.car.slip : 0, impact: own ? this.impact : 0, leaves: this.leaves,
      talk: [{ ...PLACES_HEARD.bar, level: this.period === 'Noite' ? 0.34 : 0 }, { ...PLACES_HEARD.fair, level: this.period === 'Manhã' ? 0.26 : 0 }], night: this.stage.night, rain: parts.weather().rain, covered: this.covered,
      walk: sim.mode === 'walk' && !sim.cycling ? { speed: sim.player.speed, grounded: sim.player.grounded, soft: this.soft } : null,
      others: [...parts.others.sounds(this.ride?.car ?? null), ...(this.busState ? [{ x: this.busState.x, z: this.busState.z, speed: this.busState.speed, throttle: 0.4, horn: false, voice: choiceOf(DEFAULT_LOOK, 'carHorn'), running: true }] : [])],
    };
  }
}
