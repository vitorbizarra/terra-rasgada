import { MathUtils } from 'three';
import type { Manifest, Road } from '../../shared/mapFormat.ts';
import { FollowCamera } from '../controls/followCamera.ts';
import type { Input } from '../controls/input.ts';
import { DEFAULT_LOOK } from '../../shared/look.ts';
import type { Look, LookGroup } from '../../shared/look.ts';
import { Player } from '../physics/player.ts';
import { STATE_LENGTH } from '../../shared/protocol.ts';
import type { NetState } from '../../shared/protocol.ts';
import { PortraitCamera } from '../controls/portraitCamera.ts';
import { CarModel, createCarState } from '../render/carModel.ts';
import { PlayerModel } from '../render/playerModel.ts';
import type { WalkState } from '../render/playerModel.ts';
import type { Stage } from '../render/stage.ts';
import { KERB_HEIGHT } from '../render/groundGeometry.ts';
import type { PhysicsWorld } from '../physics/physicsWorld.ts';
import type { Ui } from '../ui/ui.ts';
import { createRoadHit } from '../world/roadIndex.ts';
import type { RoadIndex } from '../world/roadIndex.ts';
import { Simulation } from './simulation.ts';
import type { Intent } from './simulation.ts';

/** Beyond this distance from the kerb, no street name is shown. */
const STREET_NAME_RANGE = 12;
const NOTICE_TIME = 2;

const isNamed = (r: Road): boolean => r.name !== null;
const isVehicleRoad = (r: Road): boolean => r.use === 'vehicle';

/** Connects input, simulation, models, camera and interface. */
export class Game {
  readonly sim: Simulation;
  readonly camera: FollowCamera;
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
  private notice = '';
  private noticeTime = 0;
  private readonly intent: Intent = {
    right: 0, forward: 0, cameraYaw: 0, run: false, jump: false, throttle: 0, steer: 0, handbrake: false,
  };
  private readonly stage: Stage;
  private readonly input: Input;
  private readonly ui: Ui;
  private readonly roads: RoadIndex;

  constructor(stage: Stage, input: Input, ui: Ui, roads: RoadIndex, physics: PhysicsWorld, spawn: Manifest['spawn']) {
    this.stage = stage;
    this.input = input;
    this.ui = ui;
    this.roads = roads;
    this.sim = new Simulation(physics, roads, spawn);
    this.camera = new FollowCamera(this.sim);
    this.portrait = new PortraitCamera(this.sim);
    stage.scene.add(this.playerModel.root, this.carModel.root);
  }

  setLook(look: Look): void {
    this.playerModel.setLook(look);
    this.carModel.setLook(look);
  }

  step(dt: number): void {
    const { input, intent, sim } = this;
    const x = input.axis('KeyA', 'KeyD') || input.axis('ArrowLeft', 'ArrowRight');
    const y = input.axis('KeyS', 'KeyW') || input.axis('ArrowDown', 'ArrowUp');
    intent.right = intent.steer = x;
    intent.forward = intent.throttle = y;
    intent.cameraYaw = this.camera.yaw;
    intent.run = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
    intent.handbrake = input.isDown('Space');
    intent.jump = input.consume('Space');
    if (input.consume('KeyE')) this.toggleCar();
    if (input.consume('KeyR') && !sim.recover()) this.notify('Nenhuma rua livre por perto');
    sim.step(dt, intent);
    input.endStep();
  }

  private toggleCar(): void {
    if (this.sim.mode === 'walk') {
      this.sim.enter();
      return;
    }
    const result = this.sim.exit();
    if (result === 'too-fast') this.notify('Pare o carro para sair');
    if (result === 'blocked') this.notify('Sem espaço para sair. Use R para voltar à rua');
  }

  private notify(text: string): void {
    this.notice = text;
    this.noticeTime = NOTICE_TIME;
  }

  /** What the others need to know, as it is drawn. Reused. */
  readState(): NetState {
    const { sim, walker: w, vehicle: { position: p, rotation: r, steer, braking }, state } = this;
    [sim.mode === 'drive' ? 1 : 0, w.x, w.y, w.z, w.heading, w.grounded ? 0 : 1, p.x, p.y, p.z, r.x, r.y, r.z, r.w, steer, braking ? 1 : 0].forEach((v, i) => (state[i] = v));
    return state;
  }

  /** While paused, only the picture is refreshed. `preview` is what is being customized. */
  render(dt: number, alpha: number, paused: boolean, preview: LookGroup | null, covered: number): void {
    const { sim } = this;
    const time = paused ? 0 : dt;
    sim.car.pose.interpolate(paused ? 1 : alpha);
    if (sim.mode === 'walk') sim.player.pose.interpolate(paused ? 1 : alpha);

    this.playerDrop = this.kerbDrop(sim.player.pose.position, this.playerDrop, time);
    this.carDrop = this.kerbDrop(sim.car.pose.position, this.carDrop, time);
    this.updateModels(preview ? dt : time, preview !== null);
    this.camera.update(time, this.input, this.stage.camera);
    this.portrait.update(dt, preview, this.stage.camera, covered);

    const p = sim.mode === 'drive' ? sim.car.pose.position : sim.player.pose.position;
    // Most of the shadows on screen are ahead of the camera.
    this.stage.setFocus(p.x - Math.sin(this.camera.yaw) * 70, p.y, p.z - Math.cos(this.camera.yaw) * 70);
    this.updateHud(p.x, p.z, time);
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
    // The driver is part of the car.
    const parent = sim.mode === 'drive' ? carModel.root : stage.scene;
    if (playerModel.root.parent !== parent) parent.add(playerModel.root);
    if (sim.mode === 'drive') playerModel.sit(car.steer);
    else playerModel.walk(walker, dt);
  }

  /** The road is drawn lower than the ground of the physics, so the models follow it. */
  private kerbDrop(p: { x: number; z: number }, current: number, dt: number): number {
    const onRoad = this.roads.nearest(p.x, p.z, this.hit, isVehicleRoad) && this.hit.distance < this.hit.road!.width / 2;
    return MathUtils.damp(current, onRoad ? KERB_HEIGHT : 0, 14, dt);
  }

  private updateHud(x: number, z: number, dt: number): void {
    const { sim, ui, hit } = this;
    const near = this.roads.nearest(x, z, hit, isNamed) && hit.distance < hit.road!.width / 2 + STREET_NAME_RANGE;
    ui.setStreet(near ? hit.road!.name! : '');
    ui.setSpeed(sim.mode === 'drive' ? Math.round(Math.abs(sim.car.speed) * 3.6) : null);
    this.noticeTime -= dt;
    ui.setHint(this.noticeTime > 0 ? this.notice : sim.canEnter ? 'E: entrar no carro' : '');
  }
}
