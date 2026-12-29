/** Every value worth tweaking by feel lives here. Metres, seconds and radians. */
export const FREE_CAMERA = {
  speed: 22,
  fastMultiplier: 4,
  /** How quickly the velocity reaches its target, per second. */
  response: 8,
  mouseSensitivity: 0.0022,
  minHeight: 1.5,
  maxHeight: 400,
  startHeight: 45,
  startPitch: -0.45,
};

export const VIEW = {
  fov: 60,
  near: 0.2,
  far: 2600,
  /** Upper limit for the number of pixels drawn per frame. */
  maxPixels: 1920 * 1080,
  maxPixelRatio: 1.5,
  shadowMapSize: 2048,
  /** Half of the side of the square around the player that has shadows. */
  shadowRadius: 130,
};
