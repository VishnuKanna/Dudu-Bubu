import * as THREE from 'three';

/** Everything that changes between morning, day, evening and night inside the apartment. */
export interface Look {
  /** Window glass colours / brightness. */
  sky: number;
  skyEmissive: number;
  skyIntensity: number;
  /** Strength of the sunlight coming through the windows (0..1). */
  sun: number;
  sunColor: number;
  /** Strength of the interior lamps relative to their night level (0..1). */
  lamps: number;
  /** Strength of the decorative fairy lights relative to the night level. */
  fairy: number;
  /** Ambient (hemisphere) light level indoors. */
  hemi: number;
  /** Stars and moon (0..1). */
  stars: number;
  /** Visible sun shafts (0..1). */
  beams: number;
}

export const LOOKS: Record<'night' | 'morning' | 'day' | 'evening', Look> = {
  night: { sky: 0x1b2146, skyEmissive: 0x7f8fe0, skyIntensity: 0.75, sun: 0, sunColor: 0xffd9a8, lamps: 1, fairy: 1, hemi: 0.55, stars: 1, beams: 0 },
  morning: { sky: 0xcfe6ff, skyEmissive: 0xffe2b8, skyIntensity: 1.5, sun: 0.9, sunColor: 0xffd49a, lamps: 0.12, fairy: 0.2, hemi: 0.95, stars: 0, beams: 1 },
  day: { sky: 0x9fd4ff, skyEmissive: 0xd8eeff, skyIntensity: 1.45, sun: 1, sunColor: 0xfff0d0, lamps: 0.1, fairy: 0.12, hemi: 1.0, stars: 0, beams: 0.8 },
  evening: { sky: 0xff9a6b, skyEmissive: 0xff9a6a, skyIntensity: 1.1, sun: 0.35, sunColor: 0xff9a5a, lamps: 0.85, fairy: 0.7, hemi: 0.65, stars: 0.15, beams: 0.35 },
};

const ca = new THREE.Color();
const cb = new THREE.Color();
function mixColor(a: number, b: number, u: number): number {
  return ca.set(a).lerp(cb.set(b), u).getHex();
}

export function mixLook(a: Look, b: Look, u: number): Look {
  const m = (x: number, y: number) => x + (y - x) * u;
  return {
    sky: mixColor(a.sky, b.sky, u),
    skyEmissive: mixColor(a.skyEmissive, b.skyEmissive, u),
    skyIntensity: m(a.skyIntensity, b.skyIntensity),
    sun: m(a.sun, b.sun),
    sunColor: mixColor(a.sunColor, b.sunColor, u),
    lamps: m(a.lamps, b.lamps),
    fairy: m(a.fairy, b.fairy),
    hemi: m(a.hemi, b.hemi),
    stars: m(a.stars, b.stars),
    beams: m(a.beams, b.beams),
  };
}
