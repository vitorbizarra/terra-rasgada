import { MathUtils, Vector3 } from 'three';
import type { Manifest, Road } from '../../shared/mapFormat.ts';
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
import type { PhysicsWorld } from '../physics/physicsWorld.ts';
import { PLACE_NAMES, placeAt } from '../ui/cityMap.ts';
import type { Action, Ui } from '../ui/ui.ts';
import { CAMERA, CAR } from '../config/tuning.ts';
import type { Spots } from '../world/spots.ts';
import { Activities } from './activities.ts';
import { loadPocket } from './pocket.ts';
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
  /** Tells the others about a chord. */
  sendStrum(code: number): void;
  /** Asks the server for a seat, or tells it that this player got out. */
  askRide(to: Ride | null): void;
}

const isNamed = (r: Road): boolean => r.name !== null;
const isVehicleRoad = (r: Road): boolean => r.use === 'vehicle';

/** How far somebody can be to join a song. */
const RODA_RANGE = 14;
/** Nobody else has this number. */
const OWN = -1;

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
  private readonly speech: Speech;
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
      sim: this.sim, spots: parts.spots, pocket: loadPocket(), places: PLACE_NAMES,
      songNear: () => parts.others.musicians().find((m) => m.distance < RODA_RANGE)?.song ?? 0,
      isTaken: ({ x, z }) => parts.others.isSeated(x, z),
      isCarBusy: () => parts.others.passengers(parts.others.self) > 0,
      notify: (text) => this.notify(text),
      play: (effect) => parts.sound.play(effect),
      strum: (kind, code) => {
        this.playerModel.strum();
        parts.sound.music(kind, code, null, this.ears);
        parts.sendStrum(code);
      },
    });
  }

  setLook(look: Look): void {
    this.look = look;
    this.playerModel.setLook(look);
    this.carModel.setLook(look);
  }

  step(dt: number): void {
    const { input, intent, sim, activities } = this;
    activities.step(input);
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
    if (input.consume('KeyE')) this.toggleCar();
    if (input.consume('KeyF')) this.changeSeat();
    if (input.consume('KeyR') && !sim.recover()) this.notify(sim.mode === 'ride' ? 'Só quem dirige pode voltar à rua' : 'Nenhuma rua livre por perto');
    this.horn = sim.mode === 'drive' && input.isDown('KeyH');
    if (intent.jump && sim.mode === 'walk' && !sim.perch && sim.player.grounded) this.parts.sound.play('jump');
    sim.step(dt, intent);
    if (sim.mode === 'drive') this.impact = Math.max(this.impact, sim.car.impact);
    input.endStep();
  }

  private toggleCar(): void {
    const { sim, parts } = this;
    if (sim.mode === 'walk') {
      const offer = this.offer();
      if (this.activities.interact(this.carDistance(offer))) return;
      if (offer) {
        parts.askRide(offer.ride);
        this.asking = ASK_TIME;
      } else if (sim.enter()) parts.sound.play('door');
      return;
    }
    const riding = sim.mode === 'ride';
    const result = sim.exit();
    if (result === 'ok') {
      parts.sound.play('door');
      if (riding) parts.askRide(null);
      this.ride = null;
    }
    if (result === 'too-fast') this.notify(riding ? 'Espere o carro parar para descer' : 'Pare o carro para sair');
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
    if (sim.mode !== 'walk' || sim.perch) return null;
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
      if (sim.mode === 'ride') this.leaveCar('O carro foi embora');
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
    [sim.mode === 'drive' ? 1 : 0, w.x, w.y, w.z, w.heading, w.grounded ? 0 : 1, p.x, p.y, p.z, r.x, r.y, r.z, r.w, steer, braking ? 1 : 0, this.horn ? 1 : 0, ...writeGesture(sim.mode === 'walk' ? this.activities.gesture : STILL), sim.mode === 'walk' ? this.activities.song : 0].forEach((v, i) => (state[i] = v));
    return state;
  }

  /** While paused, only the picture is refreshed. `preview` is what is being customized. */
  render(dt: number, alpha: number, paused: boolean, preview: Portrait | null, covered: number): void {
    const { sim, parts } = this;
    const time = paused ? 0 : dt;
    this.asking -= time;
    // The driver left, or the connection was lost.
    if (this.ride && !parts.others.carOf(this.ride.car)) this.leaveCar('O carro foi embora');
    sim.car.pose.interpolate(paused ? 1 : alpha);
    if (sim.mode === 'walk') sim.player.pose.interpolate(paused ? 1 : alpha);

    if (!paused) this.activities.update(time, placeAt(this.place.x, this.place.z));
    // Chairs already are where they are drawn.
    this.playerDrop = sim.perch && !sim.perch.floor ? 0 : this.kerbDrop(sim.player.pose.position, this.playerDrop, time);
    this.carDrop = this.kerbDrop(sim.car.pose.position, this.carDrop, time);
    this.updateModels(preview ? dt : time, preview !== null);
    this.camera.update(time, this.input, this.stage.camera);
    this.portrait.update(dt, preview, this.stage.camera, covered);
    this.aimPhone(preview !== null);

    const p = sim.mode === 'walk' ? sim.player.pose.position : sim.ride.position;
    this.speech.update(time, p.x, p.y + (sim.mode === 'walk' ? 1.4 : 1.5), p.z, preview === null, this.ride ? this.ride.seat : sim.mode === 'drive' ? 0 : null);
    // Most of the shadows on screen are ahead of the camera.
    this.stage.setFocus(p.x - Math.sin(this.camera.yaw) * 70, p.y, p.z - Math.cos(this.camera.yaw) * 70);
    if (!paused) this.updateHud(p.x, p.z, time);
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
    const all = others.musicians().filter((m) => m.distance < MUSIC_HEARD);
    for (const { id, instrument: kind, code, delay } of this.band.play(now, instrument && song ? [{ id: OWN, song, instrument }, ...all] : all)) {
      sound.music(kind, code, id === OWN ? null : others.whereIs(id), this.ears, now + delay + this.beatOffset);
      if (id === OWN) this.playerModel.strum();
      else others.strum(id);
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
    this.playerModel.root.visible = !(active && photo === 'front');
    this.playerModel.filming = active;
    if (!active) return;
    if (photo === 'selfie' && sim.perch) {
      // Whoever sits does not turn, so the camera stays in front.
      const front = sim.perch.heading + Math.PI, off = Math.atan2(Math.sin(this.camera.yaw - front), Math.cos(this.camera.yaw - front));
      this.camera.yaw = front + Math.min(0.9, Math.max(-0.9, off));
    }
    const p = sim.player.pose.position;
    camera.position.set(p.x, p.y + (sim.perch ? (sim.perch.floor ? -0.12 : 0.32) : 0.72), p.z);
    if (photo === 'front') return;
    if (!sim.perch) sim.player.heading = this.camera.yaw + Math.PI;
    camera.getWorldDirection(this.spot);
    camera.position.addScaledVector(this.spot, -CAMERA.selfie);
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
    // Whoever is in a car is part of it.
    const parent = host ? host.root : sim.mode === 'drive' ? carModel.root : stage.scene;
    if (playerModel.root.parent !== parent) parent.add(playerModel.root);
    if (host) {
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
    ui.setSpeed(sim.mode === 'walk' ? null : sim.ride.speed, sim.mode === 'drive' && intent.handbrake);
    this.noticeTime -= dt;
    ui.setNotice(this.noticeTime > 0 ? this.notice : '');
    ui.setActions(this.actions());
    const { activities } = this;
    ui.setSheet(activities.sheet);
    ui.setMoney(activities.money);
    ui.setPhoto(activities.photo !== null);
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
      const offer = this.offer(), car = this.carDistance(offer), { target } = activities;
      const near = target && target.distance <= car ? target : null;
      return [
        { key: 'W A S D', icon: 'move', name: 'Andar', held: move },
        { key: 'Shift', icon: 'run', name: 'Correr', held: held('ShiftLeft', 'ShiftRight') },
        { key: 'Espaço', icon: 'jump', name: 'Pular', held: held('Space') },
        { key: 'E', icon: sim.perch ? 'jump' : near ? 'hand' : 'door', name: sim.perch ? 'Levantar' : (near?.name ?? 'Entrar'), held: held('KeyE'), off: !near && !sim.perch && !sim.canEnter && !offer },
        ...activities.extra,
        { key: 'R', icon: 'back', name: 'Voltar à rua', held: held('KeyR') },
      ];
    }
    const moving = Math.abs(sim.ride.speed) > CAR.maxExitSpeed;
    const leave: Action = { key: 'E', icon: 'door', name: 'Sair', held: held('KeyE'), off: moving };
    if (sim.mode === 'ride') return [{ key: 'F', icon: 'seat', name: 'Trocar de lugar', held: held('KeyF') }, leave];
    return [
      ...(input.touch
        ? [{ key: 'W', icon: 'jump' as const, name: 'Acelerar', held: held('KeyW') }, { key: 'S', icon: 'down' as const, name: 'Freio e ré', held: held('KeyS') }]
        : [{ key: 'W A S D', icon: 'move' as const, name: 'Dirigir', held: move }]),
      { key: 'Espaço', icon: 'brake', name: 'Freio de mão', held: held('Space') },
      { key: 'H', icon: 'horn', name: 'Buzina', held: held('KeyH') },
      leave,
      { key: 'R', icon: 'back', name: 'Voltar à rua', held: held('KeyR') },
    ];
  }

  /** What floats over the city: the key that opens a car, and where the own car is. */
  private updateMarks(): void {
    const { sim, ui, parts, vehicle: { position: own } } = this;
    const offer = this.offer();
    const host = offer && parts.others.carOf(offer.ride.car);
    const { target, goal, sheet } = this.activities;
    if (sheet) ui.setPrompt('', '', null);
    else if (target && target.distance <= this.carDistance(offer)) ui.setPrompt(target.title, target.detail, this.onScreen(target, 1.25));
    else if (offer && host) ui.setPrompt(`Carona com ${offer.nick}`, offer.seatName, this.onScreen(host.vehicle.position, 1.35));
    else if (sim.mode === 'walk' && sim.canEnter) ui.setPrompt('Entrar no carro', '', this.onScreen(own, 1.35));
    else ui.setPrompt('', '', null);
    const p = sim.mode === 'walk' ? sim.player.pose.position : sim.ride.position;
    ui.setGoal(goal && `${goal.text} · ${Math.round(Math.hypot(goal.x - p.x, goal.z - p.z))} m`, goal && this.onScreen(goal, 2.3));
    const far = Math.hypot(p.x - own.x, p.z - own.z);
    ui.setCarMark(sim.mode === 'walk' && far > LOST_CAR ? far : null, sim.mode === 'walk' ? this.onScreen(own, 1.7) : null);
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
    }
    const own = sim.mode === 'drive' ? { x, z, speed: sim.car.speed, throttle: sim.car.braking ? 0 : intent.throttle, horn: this.horn, voice: choiceOf(this.look, 'carHorn'), running: true } : null;
    const host = this.ride ? parts.others.soundOf(this.ride.car) : null;
    return {
      x, z, yaw: this.camera.yaw, paused, car: own ?? host, slip: own ? sim.car.slip : 0, impact: own ? this.impact : 0, leaves: this.leaves, night: this.stage.night,
      walk: sim.mode === 'walk' ? { speed: sim.player.speed, grounded: sim.player.grounded, soft: this.soft } : null,
      others: parts.others.sounds(this.ride?.car ?? null),
    };
  }
}
