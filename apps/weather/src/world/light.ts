import * as THREE from "three";

/** The colours of the air through the day, by how high the sun really stands. */

interface Hour {
  elevation: number;
  zenith: number;
  middle: number;
  horizon: number;
  /** What the air round the sun takes on. */
  glow: number;
  sun: number;
  ambient: number;
}

const HOURS: readonly Hour[] = [
  { elevation: -18, zenith: 0x02040c, middle: 0x060c1c, horizon: 0x101c33, glow: 0x000000, sun: 0x26324d, ambient: 0x1c2740 },
  { elevation: -10, zenith: 0x050b20, middle: 0x10203f, horizon: 0x2a3d61, glow: 0x1d1222, sun: 0x26324d, ambient: 0x263553 },
  { elevation: -5, zenith: 0x0d1c44, middle: 0x2f4478, horizon: 0x8a6a7e, glow: 0x8a3a28, sun: 0x553344, ambient: 0x41507a },
  { elevation: -1, zenith: 0x1d3568, middle: 0x5d72a3, horizon: 0xd99a80, glow: 0xe0662c, sun: 0xe0602a, ambient: 0x66709a },
  { elevation: 3, zenith: 0x2c5390, middle: 0x7f9cc4, horizon: 0xf0bf92, glow: 0xff8a3c, sun: 0xffa65c, ambient: 0x8088a8 },
  { elevation: 9, zenith: 0x2a62ab, middle: 0x7eabd8, horizon: 0xe8d6bb, glow: 0xe0a060, sun: 0xffd29a, ambient: 0x8b9cb9 },
  { elevation: 20, zenith: 0x1c5fb4, middle: 0x64a3e0, horizon: 0xcfe2ee, glow: 0x7d6a48, sun: 0xfff0d2, ambient: 0x93a9c8 },
  { elevation: 45, zenith: 0x1656b0, middle: 0x4f97e0, horizon: 0xc2dff2, glow: 0x5a5140, sun: 0xfffaee, ambient: 0x9cb4d4 },
];

export interface Light {
  zenith: THREE.Color;
  middle: THREE.Color;
  horizon: THREE.Color;
  glow: THREE.Color;
  sun: THREE.Color;
  ambient: THREE.Color;
}

export const newLight = (): Light => ({
  zenith: new THREE.Color(),
  middle: new THREE.Color(),
  horizon: new THREE.Color(),
  glow: new THREE.Color(),
  sun: new THREE.Color(),
  ambient: new THREE.Color(),
});

const PARTS = ["zenith", "middle", "horizon", "glow", "sun", "ambient"] as const;
const other = new THREE.Color();
const grey = new THREE.Color();

/**
 * Mixes the light of an instant: the hour's colours, then what the weather makes of them. Under
 * cloud everything drifts to one grey, warmer or bluer with the hour; under a storm it sinks.
 */
export function mixLight(into: Light, elevation: number, cover: number, gloom: number, fog: number): void {
  let below = HOURS[0];
  let above = HOURS.at(-1);
  for (const hour of HOURS) {
    if (hour.elevation <= elevation) below = hour;
    else {
      above = hour;
      break;
    }
  }
  if (below === undefined || above === undefined) return;
  const share = above.elevation === below.elevation ? 0 : THREE.MathUtils.clamp((elevation - below.elevation) / (above.elevation - below.elevation), 0, 1);
  for (const part of PARTS) into[part].setHex(below[part]).lerp(other.setHex(above[part]), share);
  // The air's own brightness at this hour, which the cloud keeps.
  const day = into.ambient.r * 0.35 + into.ambient.g * 0.45 + into.ambient.b * 0.2;
  const shut = THREE.MathUtils.smoothstep(cover, 0.45, 1);
  grey.setRGB(day * 0.99, day * 1.03, day * 1.09).multiplyScalar(1.22 - gloom * 0.74);
  into.zenith.lerp(other.copy(grey).multiplyScalar(0.62), shut * 0.94);
  into.middle.lerp(other.copy(grey).multiplyScalar(0.85), shut * 0.93);
  into.horizon.lerp(other.copy(grey).multiplyScalar(1.12), shut * 0.88);
  into.glow.multiplyScalar(1 - shut * 0.8);
  into.ambient.lerp(other.copy(grey).multiplyScalar(0.92), shut * 0.7);
  if (fog > 0) {
    other.copy(grey).multiplyScalar(1.12);
    into.horizon.lerp(other, fog * 0.9);
    into.middle.lerp(other, fog * 0.85);
    into.zenith.lerp(other, fog * 0.6);
  }
}
