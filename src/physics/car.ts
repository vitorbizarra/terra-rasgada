import RAPIER from '@dimforge/rapier3d-compat';
import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { CAR as T } from '../config/tuning.ts';
import { GROUPS } from './physicsWorld.ts';
import type { PhysicsWorld } from './physicsWorld.ts';
import { Pose } from './pose.ts';

export interface DriveIntent {
  /** 1 accelerates, -1 brakes and reverses. */
  throttle: number;
  /** 1 turns right. */
  steer: number;
  handbrake: boolean;
}

export const PARKED: DriveIntent = { throttle: 0, steer: 0, handbrake: true };

const CORNER = 0.14;
const WHEELS: { x: number; z: number; front: boolean }[] = [
  { x: -T.wheelTrack, z: T.frontAxle, front: true },
  { x: T.wheelTrack, z: T.frontAxle, front: true },
  { x: -T.wheelTrack, z: T.rearAxle, front: false },
  { x: T.wheelTrack, z: T.rearAxle, front: false },
];
/** Height of the point where the suspension starts, from the centre of the body. */
const HARD_POINT = -0.1;
/** Speed below which the pedals change between forward and reverse. */
const STANDSTILL = 0.6;

/** The front of the car points to -Z. */
export class Car {
  readonly pose = new Pose();
  /** Forward speed in m/s. Negative in reverse. */
  speed = 0;
  steer = 0;
  /** Sideways speed in m/s, when the tyres lose their grip. */
  slip = 0;
  /** Sudden change of speed in the last step, in m/s. */
  impact = 0;
  /** The driver is stopping the car. */
  braking = false;
  /** How wet the street is, from 0 to 1. */
  wet = 0;
  readonly body: RAPIER.RigidBody;
  readonly shape = new RAPIER.Cuboid(T.halfWidth, T.halfHeight, T.halfLength);
  private readonly vehicle: RAPIER.DynamicRayCastVehicleController;
  private readonly forward = new Vector3();
  private readonly velocity = new Vector3();
  private readonly before = new Vector3();
  private readonly up = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly euler = new Euler();

  constructor(physics: PhysicsWorld) {
    const { world } = physics;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setCcdEnabled(true)
        .setAngularDamping(T.angularDamping)
        .setCanSleep(false)
        .setAdditionalMassProperties(
          T.mass,
          { x: 0, y: T.centreOfMass, z: 0 },
          { x: T.inertia.pitch, y: T.inertia.yaw, z: T.inertia.roll },
          { x: 0, y: 0, z: 0, w: 1 },
        ),
    );
    const attach = (desc: RAPIER.ColliderDesc): void => {
      desc
        .setDensity(0)
        .setFriction(0.1)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
        .setCollisionGroups(GROUPS.car);
      world.createCollider(desc, this.body);
    };
    attach(RAPIER.ColliderDesc.roundCuboid(T.halfWidth - CORNER, T.halfHeight - CORNER, T.halfLength - CORNER, CORNER));
    const { halfWidth, halfHeight, halfLength, y, z } = T.cabin;
    attach(RAPIER.ColliderDesc.cuboid(halfWidth, halfHeight, halfLength).setTranslation(0, y, z));
    this.vehicle = world.createVehicleController(this.body);
    WHEELS.forEach((w, i) => {
      const v = this.vehicle;
      v.addWheel({ x: w.x, y: HARD_POINT, z: w.z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, T.suspensionRest, T.wheelRadius);
      v.setWheelSuspensionStiffness(i, T.suspensionStiffness);
      v.setWheelSuspensionCompression(i, T.suspensionCompression);
      v.setWheelSuspensionRelaxation(i, T.suspensionRelaxation);
      v.setWheelMaxSuspensionTravel(i, T.suspensionTravel);
      v.setWheelMaxSuspensionForce(i, T.mass * 40);
      v.setWheelSideFrictionStiffness(i, T.sideGrip);
      v.setWheelFrictionSlip(i, T.grip);
    });
  }

  /** Height of the centre of the body when standing on flat ground. */
  static readonly rideHeight = T.wheelRadius + T.suspensionRest - HARD_POINT - 0.07;

  get heading(): number {
    this.body.rotation(this.rotation);
    return this.euler.setFromQuaternion(this.rotation, 'YXZ').y;
  }

  get upright(): boolean {
    this.body.rotation(this.rotation);
    return this.forward.set(0, 1, 0).applyQuaternion(this.rotation).y > 0.5;
  }

  place(x: number, groundY: number, z: number, heading: number): void {
    const half = heading / 2;
    this.body.setTranslation({ x, y: groundY + Car.rideHeight, z }, true);
    this.body.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.speed = 0;
    this.steer = 0;
    this.slip = 0;
    this.before.set(0, 0, 0);
    this.pose.reset(this.body);
  }

  /** Call before the step of the world. */
  step(dt: number, intent: DriveIntent): void {
    this.body.rotation(this.rotation);
    this.forward.set(0, 0, -1).applyQuaternion(this.rotation);
    this.speed = this.forward.dot(this.body.linvel(this.velocity) as Vector3);
    this.impact = Math.hypot(this.velocity.x - this.before.x, this.velocity.z - this.before.z);
    this.before.copy(this.velocity);
    this.up.set(1, 0, 0).applyQuaternion(this.rotation);
    this.slip = Math.abs(this.up.dot(this.velocity));
    this.up.set(0, 1, 0).applyQuaternion(this.rotation);
    if (this.up.y < T.righting.uprightness) {
      const push = T.righting.torque * dt;
      this.body.applyTorqueImpulse(this.up.set(-this.up.z * push, 0, this.up.x * push), true);
    }
    const fraction = Math.min(1, Math.abs(this.speed) / T.maxSpeed);

    const steerLimit = MathUtils.lerp(T.maxSteer, T.highSpeedSteer, Math.sqrt(fraction));
    this.steer += (intent.steer * steerLimit - this.steer) * (1 - Math.exp(-T.steerResponse * dt));

    let engine = 0;
    let brake = 0;
    if (intent.throttle > 0) {
      if (this.speed < -STANDSTILL) brake = T.brake;
      else engine = T.engineForce * Math.max(0, 1 - fraction ** 2);
    } else if (intent.throttle < 0) {
      if (this.speed > STANDSTILL) brake = T.brake;
      else if (this.speed > -T.maxReverseSpeed) engine = -T.reverseForce;
    } else {
      brake = T.rollingBrake;
    }

    const grip = 1 - this.wet * (1 - T.wetGrip);
    this.braking = intent.handbrake || brake === T.brake;
    for (let i = 0; i < WHEELS.length; i++) {
      const w = WHEELS[i]!;
      const v = this.vehicle;
      const locked = intent.handbrake && !w.front;
      // The controller drives towards +Z and the car faces -Z.
      v.setWheelEngineForce(i, locked ? 0 : -engine / 4);
      v.setWheelBrake(i, locked ? T.handbrake : brake);
      v.setWheelFrictionSlip(i, locked && Math.abs(this.speed) > 4 ? T.handbrakeGrip : T.grip * grip);
      if (w.front) v.setWheelSteering(i, -this.steer);
    }
    this.vehicle.updateVehicle(dt, undefined, GROUPS.wheels);
  }

  get wheelCount(): number {
    return WHEELS.length;
  }

  /** Height of a wheel relative to the body. */
  wheelHeight(i: number): number {
    return HARD_POINT - (this.vehicle.wheelSuspensionLength(i) ?? T.suspensionRest);
  }
}
