import { movePiston, type PistonHooks } from "./pistons";
import { CHUNK_HEIGHT } from "../config";
import {
  FACES, isPiston, isExtended, pistonFace, isRepeater, repeaterFace, repeaterOn, repeaterDelay, isLamp,
  ATTACH_DIRS, B, IS_OPAQUE, IS_SOLID, doorBlock, doorState, isButton, isDoor, isLever, isLitRedstoneTorch, isPlate, isRedstoneTorch, isWire,
  redstoneTorchLit, supportDir, switchFace, switchOn, wireBlock, wirePower,
} from "./blocks";

/**
 * Blockvale circuit rules:
 *  - Sources (15): switches, plates, redstone blocks, lit torches and repeater outputs.
 *  - Repeaters read the rear and output in front after 1–4 ticks. Side inputs lock them.
 *  - Pistons ignore power coming through their moving face. Lamps stay lit two extra ticks.
 *  - Dust takes the strongest neighbouring signal minus one: from dust beside
 *    it (also one step up or down a block edge), or 15 straight from a source
 *    or a strongly powered block next to it.
 *  - Blocks: strongly powered by a switch hanging on them, a plate on top of
 *    them or a lit torch under them; weakly powered by dust on or beside them.
 *  - A redstone torch is lit unless the block it stands or hangs on is powered
 *    (that's the inverter). It reacts one tick late, so torch loops blink rather than hang.
 *  - Doors open while powered. Iron doors only respond to redstone; wooden
 *    doors follow redstone when the signal changes and can also be opened by hand.
 */

export interface BlockGetter {
  getBlock(x: number, y: number, z: number): number;
}

const N6 = FACES;
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** Signal a block emits on its own. */
export function sourcePower(id: number): number {
  if (id === B.REDSTONE_BLOCK || isLitRedstoneTorch(id) || id === B.PRESSURE_PLATE_ON) return 15;
  if ((isLever(id) || isButton(id)) && switchOn(id)) return 15;
  return 0;
}

const isConductor = (id: number) => IS_OPAQUE[id] === 1 && IS_SOLID[id] === 1 && !isPiston(id) && id !== B.REDSTONE_BLOCK;

// dx/dy/dz is the offset from the receiver to its neighbour.
function pointsAt(id: number, dx: number, dy: number, dz: number) {
  if (!repeaterOn(id)) return false;
  const [a, b, c] = FACES[repeaterFace(id)];
  return dx === -a && dy === -b && dz === -c;
}

function emits(id: number, dx: number, dy: number, dz: number) {
  if (pointsAt(id, dx, dy, dz)) return true;
  if (!sourcePower(id)) return false;
  if (!isRedstoneTorch(id)) return true;
  const [a, b, c] = supportDir(id)!;
  return dx !== -a || dy !== -b || dz !== -c;
}

/** Strong power: a switch attached to this block, a pressed plate on top, or a lit torch underneath. */
export function stronglyPowered(w: BlockGetter, x: number, y: number, z: number): boolean {
  if (!isConductor(w.getBlock(x, y, z))) return false;
  for (const [dx, dy, dz] of N6) {
    const id = w.getBlock(x + dx, y + dy, z + dz);
    if (pointsAt(id, dx, dy, dz)) return true;
    if ((isLever(id) || isButton(id)) && switchOn(id)) {
      const [ax, ay, az] = ATTACH_DIRS[switchFace(id)];
      if (dx + ax === 0 && dy + ay === 0 && dz + az === 0) return true;
    }
    if (dy === 1 && id === B.PRESSURE_PLATE_ON) return true;
    if (dy === -1 && isLitRedstoneTorch(id)) return true;
  }
  return false;
}

/** Strong power, or weak power from active dust on top of or beside the block. */
export function blockPowered(w: BlockGetter, x: number, y: number, z: number): boolean {
  if (!isConductor(w.getBlock(x, y, z))) return false;
  if (stronglyPowered(w, x, y, z)) return true;
  if (wirePower(w.getBlock(x, y + 1, z)) > 0) return true;
  for (const [dx, dz] of N4) {
    if (wirePower(w.getBlock(x + dx, y, z + dz)) && wirePoints(w, x + dx, y, z + dz, -dx, -dz)) return true;
  }
  return false;
}

/** The power level dust at (x,y,z) should have. */
export function wireTarget(w: BlockGetter, x: number, y: number, z: number): number {
  let best = 0;
  for (const [dx, dy, dz] of N6) {
    const id = w.getBlock(x + dx, y + dy, z + dz);
    if (emits(id, dx, dy, dz)) return 15;
    if (isConductor(id) && stronglyPowered(w, x + dx, y + dy, z + dz)) return 15;
  }
  const upOpen = !IS_OPAQUE[w.getBlock(x, y + 1, z)];
  for (const [dx, dz] of N4) {
    const side = w.getBlock(x + dx, y, z + dz);
    best = Math.max(best, wirePower(side) - 1);
    // Dust climbing a block edge, or stepping down off one.
    if (upOpen && IS_OPAQUE[side]) best = Math.max(best, wirePower(w.getBlock(x + dx, y + 1, z + dz)) - 1);
    if (!IS_OPAQUE[side]) best = Math.max(best, wirePower(w.getBlock(x + dx, y - 1, z + dz)) - 1);
  }
  return Math.max(0, best);
}

/** Is any signal reaching a cell (for doors): a source, live dust, or a powered block next to it. */
export function cellReceivesPower(w: BlockGetter, x: number, y: number, z: number, ignoreFace = -1): boolean {
  for (const dir of N6) {
    if (dir === FACES[ignoreFace]) continue;
    const [dx, dy, dz] = dir;
    const id = w.getBlock(x + dx, y + dy, z + dz);
    if (emits(id, dx, dy, dz)) return true;
    if (wirePower(id) && (dy === 1 || (dy === 0 && wirePoints(w, x + dx, y, z + dz, -dx, -dz)))) return true;
    if (blockPowered(w, x + dx, y + dy, z + dz)) return true;
  }
  return false;
}

/** A redstone torch stays lit unless the block it stands or hangs on is powered. */
export function torchShouldBeLit(w: BlockGetter, x: number, y: number, z: number) {
  const [dx, dy, dz] = supportDir(w.getBlock(x, y, z)) ?? [0, -1, 0];
  return !blockPowered(w, x + dx, y + dy, z + dz);
}

/** Four connection bits in N4 order. A lone connection continues straight through. */
export function wireMask(w: BlockGetter, x: number, y: number, z: number) {
  let mask = 0;
  for (let i = 0; i < N4.length; i++) {
    const [dx, dz] = N4[i];
    const id = w.getBlock(x + dx, y, z + dz);
    const connected = isWire(id) || !!sourcePower(id) || isRedstoneTorch(id) || isLever(id) || isButton(id) || isPlate(id)
      || (isRepeater(id) && Math.abs(FACES[repeaterFace(id)][0]) === Math.abs(dx))
      || (!IS_OPAQUE[id] && isWire(w.getBlock(x + dx, y - 1, z + dz)))
      || (IS_OPAQUE[id] && !IS_OPAQUE[w.getBlock(x, y + 1, z)] && isWire(w.getBlock(x + dx, y + 1, z + dz)));
    if (connected) mask |= 1 << i;
  }
  if (!mask) return 15;
  if (!(mask & 3)) return 12;
  if (!(mask & 12)) return 3;
  return mask;
}

function wirePoints(w: BlockGetter, x: number, y: number, z: number, dx: number, dz: number) {
  const bit = dx ? (dx > 0 ? 1 : 2) : (dz > 0 ? 4 : 8);
  return !!(wireMask(w, x, y, z) & bit);
}

export function wireShape(w: BlockGetter, x: number, y: number, z: number) {
  const mask = wireMask(w, x, y, z);
  return mask === 3 ? "x" : mask === 12 ? "z" : "cross";
}

function repeaterInput(w: BlockGetter, x: number, y: number, z: number, id: number) {
  const [dx, , dz] = FACES[repeaterFace(id)];
  const rear = w.getBlock(x - dx, y, z - dz);
  return emits(rear, -dx, 0, -dz) || wirePower(rear) > 0 || blockPowered(w, x - dx, y, z - dz);
}

export function repeaterLocked(w: BlockGetter, x: number, y: number, z: number, id: number) {
  const [dx, , dz] = FACES[repeaterFace(id)];
  return pointsAt(w.getBlock(x + dz, y, z + dx), dz, 0, dx)
    || pointsAt(w.getBlock(x - dz, y, z - dx), -dz, 0, -dx);
}

export interface RedstoneWorld extends BlockGetter {
  isLoaded?(x: number, z: number): boolean;
  setBlock(x: number, y: number, z: number, id: number): boolean;
}

const pack = (x: number, y: number, z: number) => `${x},${y},${z}`;

/**
 * Event-driven redstone. Changes near a component queue it; each tick settles
 * all dust immediately (dust has no delay) and schedules torch flips for the
 * next tick.
 */
export class RedstoneSim {
  private queue = new Map<string, [number, number, number]>();
  /** Delayed component changes, by game time. */
  private scheduled = new Map<string, { at: number; run: () => void }>();
  /** Last redstone signal seen by each door (wooden doors only follow changes). */
  private doorPower = new Map<string, boolean>();
  private time = 0;

  readonly hooks: PistonHooks & { ignite?(x: number, y: number, z: number): void } = {};

  constructor(private world: RedstoneWorld, private budget = 4096) {}

  get pending() {
    return this.queue.size + this.scheduled.size;
  }

  /** Recheck a saved component without simulating a fresh neighbour change. */
  wake(x: number, y: number, z: number) {
    this.queue.set(pack(x, y, z), [x, y, z]);
  }

  notify(x: number, y: number, z: number) {
    for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const yy = y + dy;
      if (yy < 0 || yy >= CHUNK_HEIGHT) continue;
      const k = pack(x + dx, yy, z + dz);
      if (!this.queue.has(k)) this.queue.set(k, [x + dx, yy, z + dz]);
    }
    // Doors and torches react to the block two away being powered too.
    for (const [dx, dy, dz] of N6) {
      const k = pack(x + dx * 2, y + dy * 2, z + dz * 2);
      if (!this.queue.has(k)) this.queue.set(k, [x + dx * 2, y + dy * 2, z + dz * 2]);
    }
  }

  /** Runs `run` after `delay` seconds of game time (replacing any pending action for `key`). */
  schedule(key: string, delay: number, run: () => void) {
    this.scheduled.set(key, { at: this.time + delay, run });
  }

  tick(dt: number) {
    this.time += dt;
    for (const [k, s] of [...this.scheduled]) {
      if (s.at <= this.time + 1e-8 && this.scheduled.get(k) === s) {
        this.scheduled.delete(k);
        s.run();
      }
    }
    let ops = 0;
    while (this.queue.size && ops++ < this.budget) {
      const [k, [x, y, z]] = this.queue.entries().next().value!;
      this.queue.delete(k);
      this.update(x, y, z);
    }
  }

  private update(x: number, y: number, z: number) {
    const w = this.world;
    const id = w.getBlock(x, y, z);
    if (isWire(id)) {
      const target = wireTarget(w, x, y, z);
      const now = wirePower(id);
      // Weakening dust first goes dark, so neighbouring dust can't keep
      // feeding each other; the neighbours it wakes then rebuild the signal
      // from whatever sources are left.
      if (target < now) w.setBlock(x, y, z, wireBlock(0));
      else if (target > now) w.setBlock(x, y, z, wireBlock(target));
      return;
    }
    if (isRepeater(id)) {
      const key = "repeat:" + pack(x, y, z);
      const on = repeaterInput(w, x, y, z, id);
      if (repeaterLocked(w, x, y, z, id)) {
        this.scheduled.delete(key);
      } else if (on !== repeaterOn(id) && !this.scheduled.has(key)) {
        this.schedule(key, repeaterDelay(id) * 0.1, () => {
          const now = w.getBlock(x, y, z);
          if (now !== id) return this.update(x, y, z);
          if (repeaterLocked(w, x, y, z, id)) return;
          // A short pulse is stretched to one full delay. Cancel a falling edge if power returned.
          if (on || !repeaterInput(w, x, y, z, id)) w.setBlock(x, y, z, id ^ 1);
        });
      }
      return;
    }
    if (isPiston(id)) {
      const key = "piston:" + pack(x, y, z);
      // During streaming an absent power source looks like air. Defer until we can read all inputs.
      if (w.isLoaded && N4.some(([dx, dz]) => !w.isLoaded!(x + dx * 2, z + dz * 2))) {
        this.schedule(key, 0.25, () => this.update(x, y, z));
        return;
      }
      const extend = cellReceivesPower(w, x, y, z, pistonFace(id));
      if (extend === isExtended(id)) this.scheduled.delete(key);
      else if (!this.scheduled.has(key)) {
        this.schedule(key, 0.1, () => {
          if (w.getBlock(x, y, z) !== id) return this.update(x, y, z);
          if (cellReceivesPower(w, x, y, z, pistonFace(id)) !== extend) return;
          if (!movePiston(w, x, y, z, extend, this.hooks)) {
            // A distant obstruction or an unloaded chunk can change without waking the base.
            this.schedule(key, 0.25, () => this.update(x, y, z));
          }
        });
      }
      return;
    }
    if (isLamp(id)) {
      const on = cellReceivesPower(w, x, y, z);
      const key = "lamp:" + pack(x, y, z);
      if (on) {
        this.scheduled.delete(key);
        if (id === B.REDSTONE_LAMP) w.setBlock(x, y, z, B.REDSTONE_LAMP_ON);
      } else if (id === B.REDSTONE_LAMP_ON && !this.scheduled.has(key)) {
        this.schedule(key, 0.2, () => {
          if (w.getBlock(x, y, z) === B.REDSTONE_LAMP_ON && !cellReceivesPower(w, x, y, z)) w.setBlock(x, y, z, B.REDSTONE_LAMP);
        });
      }
      return;
    }
    if (id === B.TNT && this.hooks.ignite && cellReceivesPower(w, x, y, z)) {
      this.hooks.ignite(x, y, z);
      return;
    }
    if (isRedstoneTorch(id)) {
      const lit = torchShouldBeLit(w, x, y, z);
      const key = "torch:" + pack(x, y, z);
      if (lit !== isLitRedstoneTorch(id) && !this.scheduled.has(key)) {
        this.schedule(key, 0.1, () => {
          const now = w.getBlock(x, y, z);
          if (!isRedstoneTorch(now)) return;
          const want = torchShouldBeLit(w, x, y, z);
          w.setBlock(x, y, z, redstoneTorchLit(now, want));
        });
      }
      return;
    }
    if (isDoor(id)) {
      const s = doorState(id);
      const by = s.upper ? y - 1 : y;
      const lower = w.getBlock(x, by, z);
      if (!isDoor(lower)) return;
      const powered = cellReceivesPower(w, x, by, z) || cellReceivesPower(w, x, by + 1, z);
      const key = pack(x, by, z);
      const before = this.doorPower.get(key);
      this.doorPower.set(key, powered);
      const ls = doorState(lower);
      // Iron doors always mirror the signal; wooden ones only when it changes.
      if (ls.iron ? powered !== ls.open : before !== undefined && before !== powered && powered !== ls.open) {
        setDoorOpen(w, x, by, z, powered);
      }
    }
  }

  clear() {
    this.queue.clear();
    this.scheduled.clear();
    this.doorPower.clear();
  }
}

/** Opens or closes both halves of the door whose lower half is at (x,y,z). */
export function setDoorOpen(w: RedstoneWorld, x: number, y: number, z: number, open: boolean) {
  const lower = w.getBlock(x, y, z);
  if (!isDoor(lower)) return;
  const s = doorState(lower);
  w.setBlock(x, y, z, doorBlock(s.iron, s.facing, open, false));
  if (isDoor(w.getBlock(x, y + 1, z))) w.setBlock(x, y + 1, z, doorBlock(s.iron, s.facing, open, true));
}
