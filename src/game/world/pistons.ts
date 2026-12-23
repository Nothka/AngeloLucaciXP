import { CHUNK_HEIGHT } from "../config";
import { sweepAxis, type Body, type SolidAt } from "../entities/physics";
import { B, BLOCKS, FACES, isDoor, isExtended, isPiston, isSticky, isWater, pistonFace } from "./blocks";
import type { RedstoneWorld } from "./redstone";

export interface PistonHooks {
  displace?(x: number, y: number, z: number, face: number): boolean;
  pop?(x: number, y: number, z: number, id: number): void;
}

const movable = (id: number) => BLOCKS[id]?.shape === "cube" && BLOCKS[id].hardness >= 0 &&
  id !== B.OBSIDIAN && id !== B.FURNACE && id !== B.FURNACE_LIT && !isExtended(id);

/** Validate every affected cell before modifying the row. The head replaces the first block. */
export function movePiston(w: RedstoneWorld, x: number, y: number, z: number, extend: boolean, hooks: PistonHooks = {}) {
  const id = w.getBlock(x, y, z);
  if (!isPiston(id) || isExtended(id) === extend) return false;
  const face = pistonFace(id);
  const [dx, dy, dz] = FACES[face];
  const cell = (n: number): [number, number, number] => [x + n * dx, y + n * dy, z + n * dz];
  const valid = (n: number) => y + dy * n >= 0 && y + dy * n < CHUNK_HEIGHT &&
    (w.isLoaded?.(x + dx * n, z + dz * n) ?? true);
  const head = (isSticky(id) ? B.STICKY_PISTON_HEAD : B.PISTON_HEAD) + face;
  if (!valid(1)) return false;
  if (!extend) {
    if (w.getBlock(...cell(1)) !== head) return false;
    if (isSticky(id) && !valid(2) && dy === 0) return false;
    const target = w.getBlock(...cell(2));
    const pull = isSticky(id) && valid(2) && movable(target);
    // Mark the base as closed first so removing the head won't break it.
    w.setBlock(x, y, z, id - 12);
    w.setBlock(...cell(1), pull ? target : B.AIR);
    if (pull) w.setBlock(...cell(2), B.AIR);
    return true;
  }

  const row: number[] = [];
  for (let n = 1; n <= 13; n++) {
    if (!valid(n)) return false;
    const next = w.getBlock(...cell(n));
    if (movable(next)) {
      if (n > 12) return false;
      row.push(next);
      continue;
    }
    const empty = next === B.AIR || isWater(next);
    if (!empty && (BLOCKS[next]?.solid || isDoor(next) || !BLOCKS[next])) return false;
    if (hooks.displace && !hooks.displace(...cell(n), face)) return false;
    if (!empty) hooks.pop?.(...cell(n), next);
    for (let i = row.length - 1; i >= 0; i--) w.setBlock(...cell(i + 2), row[i]);
    w.setBlock(...cell(1), head);
    w.setBlock(x, y, z, id + 12);
    return true;
  }
  return false;
}

/** Check clearance for all bodies first, so a trapped mob never leaves a half-completed push. */
export function displaceBodies(bodies: Body[], solid: SolidAt, x: number, y: number, z: number, face: number) {
  const axis = (face >> 1) as 0 | 1 | 2;
  const key = (["x", "y", "z"] as const)[axis];
  const moves = new Map<Body, number>();
  for (const body of bodies) {
    const { pos: p, half: h, height } = body;
    if (p.x + h <= x || p.x - h >= x + 1 || p.y + height <= y || p.y >= y + 1 || p.z + h <= z || p.z - h >= z + 1) continue;
    const end = [x, y, z][axis] + (face % 2 ? -(axis === 1 ? height : h) - 0.0001 : 1 + (axis === 1 ? 0 : h) + 0.0001);
    const trial = { ...body, pos: { x: p.x, y: p.y, z: p.z }, vel: { ...body.vel } };
    sweepAxis(trial, axis, end - p[key], solid);
    if (Math.abs(trial.pos[key] - end) > 0.00001) return false;
    moves.set(body, end);
  }
  for (const [body, end] of moves) {
    body.pos[key] = end;
    body.vel[key] = 0;
  }
  return true;
}
