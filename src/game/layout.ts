import { Nav } from './nav';

/** Shared constants describing where everything is. The Nav (collision) and the World (visuals) both use them. */
export const FLOOR_H = 4;

export const COLORS = {
  ext: 0xf2c4a2,
  cream: 0xf9e9d6,
  warm: 0xf1d2b4,
  trim: 0xd98f6a,
};

/** Staircase lanes (x ranges). Lane A climbs toward -z, lane B climbs toward +z. */
export const LANE_A = { x0: -5.0, x1: -2.2 };
export const LANE_B = { x0: -1.8, x1: 1.0 };
export const STAIR = { zTop: -15, zBottom: -21, landingZ0: -27, landingZ1: -21, tread: 0.6, rise: 0.2, steps: 10 };

export const POS = {
  /** Where Dudu stands to enter the building. */
  entrance: { x: 0, z: -2.6 },
  /** Luggage trolley in the lobby. */
  trolley: { x: -8, z: -10 },
  /** Where Dudu waits to knock. */
  knock: { x: 3.4, z: -11.5 },
  /** Apartment door hinge (x, z) and the door's inner end. */
  doorHinge: { x: 5.1, z: -10.2 },
  cabStop: { x: -19.5, z: 6.2 },
};

export const FLOOR_Y = [0, FLOOR_H, FLOOR_H * 2];

function flightHeight(base: number, t: number): number {
  const idx = Math.min(STAIR.steps, Math.floor(t / STAIR.tread) + 1);
  return base + STAIR.rise * idx;
}

export function buildNav(): Nav {
  const nav = new Nav();
  const wall = (
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    y0: number,
    y1: number,
    kind: 'solid' | 'rail' | 'invisible' | 'door',
    color: number = COLORS.cream,
    id?: string,
  ) => nav.addWall({ x0, x1, z0, z1, y0, y1 }, kind, color, id);

  // ---- Building shell (interior x:-16..16, z:-28..-4.3) ----
  wall(-16.3, -1.6, -4.3, -4.0, 0, 12, 'solid', COLORS.ext);
  wall(1.6, 16.3, -4.3, -4.0, 0, 12, 'solid', COLORS.ext);
  wall(-1.6, 1.6, -4.3, -4.0, 3.4, 12, 'solid', COLORS.ext);
  wall(-16.3, 16.3, -28.3, -28.0, 0, 12, 'solid', COLORS.ext);
  wall(-16.3, -16.0, -28.3, -4.0, 0, 12, 'solid', COLORS.ext);
  wall(16.0, 16.3, -28.3, -4.0, 0, 12, 'solid', COLORS.ext);

  // Ground floor: lobby / stair hall partition (lane A is the only opening).
  wall(-16, -5.4, -15.2, -15.0, 0, FLOOR_H, 'solid', COLORS.cream);
  wall(-2.2, 16, -15.2, -15.0, 0, FLOOR_H, 'solid', COLORS.cream);

  for (let level = 0; level < 3; level++) {
    const y0 = level * FLOOR_H;
    const y1 = y0 + FLOOR_H;
    // Stairwell side rails
    wall(-5.4, -5.0, -28, -15, y0, y1, 'rail');
    wall(-2.2, -1.8, -21, -15, y0, y1, 'rail');
    wall(1.0, 1.4, -28, -15, y0, y1, 'rail');
    if (level === 0) continue;
    // Upper floors: partitions, corridor wall, apartment shell
    wall(-16, -5.4, -15.2, -15.0, y0, y1, 'solid', COLORS.cream);
    wall(1.4, 5.0, -15.2, -15.0, y0, y1, 'solid', COLORS.cream);
    wall(-16, 5.0, -8.2, -8.0, y0, y1, 'solid', COLORS.cream);
    wall(5.0, 5.2, -16, -12.8, y0, y1, 'solid', COLORS.warm);
    wall(5.0, 5.2, -10.2, -6, y0, y1, 'solid', COLORS.warm);
    wall(5.0, 5.2, -12.8, -10.2, y0 + 2.8, y1, 'solid', COLORS.warm);
    if (level === 2) wall(5.0, 5.2, -12.8, -10.2, y0, y0 + 2.8, 'door', COLORS.warm, 'aptDoor');
    else wall(5.0, 5.2, -12.8, -10.2, y0, y0 + 2.8, 'solid', COLORS.trim);
    wall(5.0, 16, -16.2, -16.0, y0, y1, 'solid', COLORS.warm);
    wall(5.0, 16, -6.2, -6.0, y0, y1, 'solid', COLORS.warm);
  }

  // ---- Outdoor bounds (invisible) ----
  wall(-36.4, -36, -4.4, 5, 0, 6, 'invisible');
  wall(36, 36.4, -4.4, 5, 0, 6, 'invisible');
  wall(-36, -16.3, -4.5, -4.0, 0, 6, 'invisible');
  wall(16.3, 36, -4.5, -4.0, 0, 6, 'invisible');
  wall(-36, 36, 4.6, 5.0, 0, 6, 'invisible');

  // ---- Walkable surfaces ----
  const flat = (x0: number, x1: number, z0: number, z1: number, y: number) =>
    nav.addSurface({ x0, x1, z0, z1, height: () => y });
  flat(-200, 200, -200, 60, 0);
  for (let f = 1; f <= 2; f++) {
    const y = f * FLOOR_H;
    flat(-16, -5, -28, -4, y);
    flat(1, 16, -28, -4, y);
    flat(-5, 1, -15, -4, y);
  }
  flat(-5, 1, STAIR.landingZ0, STAIR.landingZ1, 2);
  flat(-5, 1, STAIR.landingZ0, STAIR.landingZ1, 6);
  // Lane A climbs toward -z, lane B climbs toward +z
  const flightA = (base: number) =>
    nav.addSurface({ ...LANE_A, z0: STAIR.zBottom, z1: STAIR.zTop, height: (_x, z) => flightHeight(base, STAIR.zTop - z) });
  const flightB = (base: number) =>
    nav.addSurface({ ...LANE_B, z0: STAIR.zBottom, z1: STAIR.zTop, height: (_x, z) => flightHeight(base, z - STAIR.zBottom) });
  flightA(0);
  flightB(2);
  flightA(4);
  flightB(6);

  // ---- Camera blockers: floor slabs and roof ----
  for (let f = 1; f <= 2; f++) {
    const y = f * FLOOR_H;
    nav.camBoxes.push({ x0: -16, x1: -5, z0: -28, z1: -4, y0: y - 0.3, y1: y });
    nav.camBoxes.push({ x0: 1, x1: 16, z0: -28, z1: -4, y0: y - 0.3, y1: y });
    nav.camBoxes.push({ x0: -5, x1: 1, z0: -15, z1: -4, y0: y - 0.3, y1: y });
  }
  nav.camBoxes.push({ x0: -16, x1: 16, z0: -28, z1: -4, y0: 11.7, y1: 12 });
  return nav;
}

/** Heights of the stair treads, used by the visual builder. */
export function treadTop(base: number, index: number): number {
  return base + STAIR.rise * (index + 1);
}
