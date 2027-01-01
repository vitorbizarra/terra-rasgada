/** Every value worth tweaking by feel lives here. Metres, seconds, radians and kilograms. */
export const PLAYER = {
  radius: 0.32,
  /** Half of the straight part of the capsule. */
  halfHeight: 0.55,
  walkSpeed: 3.2,
  runSpeed: 7.5,
  /** How quickly the speed reaches its target, per second. */
  groundResponse: 12,
  airResponse: 2.5,
  jumpSpeed: 5.6,
  gravity: 17,
  turnResponse: 12,
  /** Distance from the centre of the car at which it can be entered. */
  enterRange: 3.2,
  /** The same for a chair, a counter or a bin. */
  reach: 1.35,
};

export const BIKE = {
  speed: 8,
  sprint: 12.5,
  /** In m/s each second: with the legs, without them, and with the brakes. */
  push: 5,
  coast: 1.6,
  brake: 13,
  /** Turn in radians per second when slow, and the speed at which half of it is left. */
  turn: 3.6,
  turnSpeed: 7,
  /** What is left of the turn and of the brakes on a wet street. */
  wet: 0.72,
  /** Above this speed it is not possible to get off. */
  maxExitSpeed: 4,
  enterRange: 2,
};

export const CAR = {
  halfWidth: 0.86,
  halfHeight: 0.32,
  halfLength: 1.95,
  cabin: { halfWidth: 0.62, halfHeight: 0.29, halfLength: 0.85, y: 0.57, z: 0.55 },
  mass: 1100,
  /** Low centre of mass and a lot of roll inertia: this is what keeps the car on its wheels. */
  centreOfMass: -0.45,
  inertia: { pitch: 2600, yaw: 1900, roll: 2200 },
  angularDamping: 1.2,
  /** Turns the car back onto its wheels when it leans more than any street does. */
  righting: { uprightness: 0.92, torque: 26000 },

  maxSpeed: 25,
  maxReverseSpeed: 8,
  engineForce: 7200,
  reverseForce: 5200,
  brake: 55,
  handbrake: 45,
  /** Slows the car down when no key is pressed. */
  rollingBrake: 5,

  maxSteer: 0.6,
  /** Steering that is left at top speed. */
  highSpeedSteer: 0.09,
  steerResponse: 7,

  wheelRadius: 0.34,
  wheelTrack: 0.76,
  frontAxle: -1.25,
  rearAxle: 1.25,
  suspensionRest: 0.3,
  suspensionTravel: 0.2,
  suspensionStiffness: 32,
  suspensionCompression: 3.2,
  suspensionRelaxation: 4.2,
  grip: 2.6,
  /** What is left of the grip on a wet street. */
  wetGrip: 0.72,
  handbrakeGrip: 1.1,
  sideGrip: 1,

  /** Above this speed it is not possible to get out. */
  maxExitSpeed: 3,
};

export const CAMERA = {
  mouseSensitivity: 0.0022,
  minPitch: -1.2,
  maxPitch: 0.5,
  /** Radius of the ball that is swept from the target to the camera. */
  collisionRadius: 0.3,
  /** How quickly the camera moves away again after an obstacle, per second. */
  releaseResponse: 5,
  walk: { distance: 4.2, height: 0.75, pitch: -0.18 },
  /** How much lower the camera is when the player sits. */
  sitting: 0.3,
  /** From the phone to the head, with the head `aside` so that more people fit, and where the hand is from there: to the side, down and ahead, just out of the picture. */
  selfie: { fov: 68, distance: 0.78, aside: 0.4, side: 0.4, down: 0.4, ahead: 0.24, minPitch: -0.42, maxTurn: 0.65 },
  /** Added to the walk, on a bicycle. */
  bike: { distance: 1.5, height: 0.25 },
  car: { distance: 7.5, height: 1.5, pitch: -0.2, followResponse: 3.2, positionResponse: 14 },
  /** Time without moving the mouse before the camera returns to the back of the car. */
  recentreDelay: 1.2,
};

export const FREE_CAMERA = {
  speed: 22,
  fastMultiplier: 4,
  response: 8,
  minHeight: 1.5,
  maxHeight: 400,
  startHeight: 45,
  startPitch: -0.45,
};

export const VIEW = {
  fov: 60,
  near: 0.15,
  far: 2600,
};

/** What each choice of the graphics means. */
export const GRAPHICS = {
  /** Upper limit for the number of pixels drawn per frame, and for the pixels of each point of the screen. */
  resolution: {
    low: { maxPixels: 960 * 540, maxPixelRatio: 1 },
    medium: { maxPixels: 1280 * 640, maxPixelRatio: 2 },
    high: { maxPixels: 1920 * 1080, maxPixelRatio: 1.5 },
    ultra: { maxPixels: 3840 * 2160, maxPixelRatio: 2 },
  },
  /** `radius` is half of the side of the square around the player that has shadows. */
  shadows: {
    off: null,
    low: { mapSize: 1024, radius: 75 },
    high: { mapSize: 2048, radius: 130 },
    ultra: { mapSize: 4096, radius: 150 },
  },
  /** Beyond `distance`, repeated objects use simpler models. `drops` is for the rain, and a phone has fewer. */
  detail: {
    low: { distance: 50, drops: 2000 },
    high: { distance: 110, drops: 5000 },
    ultra: { distance: 220, drops: 5000 },
  },
} as const;
