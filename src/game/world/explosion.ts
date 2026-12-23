import { B, IS_SOLID, blastResistance } from "./blocks";

/**
 * Explosions, the way Minecraft does them: rays fan out from the centre to
 * the surface of a 16x16x16 grid, each starting with a random share of the
 * power and losing some at every step and to every block's blast resistance.
 * Whatever a ray still has strength for when it reaches a block is destroyed.
 */

export interface BlastWorld {
  getBlock(x: number, y: number, z: number): number;
}

/** TNT's power. */
export const TNT_POWER = 4;

/** Cells the explosion destroys (each once), in no particular order. */
export function blastCells(w: BlastWorld, cx: number, cy: number, cz: number, power: number, rand: () => number = Math.random): [number, number, number][] {
  const hit = new Map<string, [number, number, number]>();
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 16; j++) {
      for (let k = 0; k < 16; k++) {
        if (i !== 0 && i !== 15 && j !== 0 && j !== 15 && k !== 0 && k !== 15) continue;
        let dx = (i / 15) * 2 - 1, dy = (j / 15) * 2 - 1, dz = (k / 15) * 2 - 1;
        const len = Math.hypot(dx, dy, dz);
        dx /= len; dy /= len; dz /= len;
        let strength = power * (0.7 + rand() * 0.6);
        let x = cx, y = cy, z = cz;
        while (strength > 0) {
          const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
          const id = w.getBlock(bx, by, bz);
          if (id !== B.AIR) strength -= (blastResistance(id) + 0.3) * 0.3;
          if (strength > 0 && id !== B.AIR && Number.isFinite(blastResistance(id))) hit.set(`${bx},${by},${bz}`, [bx, by, bz]);
          x += dx * 0.3; y += dy * 0.3; z += dz * 0.3;
          strength -= 0.22500001;
        }
      }
    }
  }
  return [...hit.values()];
}

/** Share of sample points on a box that see the centre unblocked (1 = in the open, 0 = fully behind walls). */
export function exposure(w: BlastWorld, cx: number, cy: number, cz: number, box: { x: number; y: number; z: number; half: number; height: number }): number {
  let seen = 0, total = 0;
  for (let a = 0; a <= 2; a++) {
    for (let b = 0; b <= 2; b++) {
      for (let c = 0; c <= 2; c++) {
        const px = box.x - box.half + (box.half * 2 * a) / 2;
        const py = box.y + (box.height * b) / 2;
        const pz = box.z - box.half + (box.half * 2 * c) / 2;
        total++;
        if (clear(w, px, py, pz, cx, cy, cz)) seen++;
      }
    }
  }
  return seen / total;
}

function clear(w: BlastWorld, ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  const steps = Math.ceil(Math.hypot(bx - ax, by - ay, bz - az) / 0.25);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (IS_SOLID[w.getBlock(Math.floor(ax + (bx - ax) * t), Math.floor(ay + (by - ay) * t), Math.floor(az + (bz - az) * t))]) return false;
  }
  return true;
}

/**
 * How hard the blast hits something `distance` blocks away (in half-hearts, Normal difficulty)
 * and how strongly it is thrown: 0 beyond twice the power.
 */
export function blastImpact(distance: number, power: number, seen: number): { damage: number; impact: number } {
  const reach = power * 2;
  if (distance >= reach) return { damage: 0, impact: 0 };
  const impact = (1 - distance / reach) * seen;
  if (impact <= 0) return { damage: 0, impact: 0 };
  return { damage: Math.floor(((impact * impact + impact) / 2) * 7 * reach + 1), impact };
}
