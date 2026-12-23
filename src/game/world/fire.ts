import { B, IS_OPAQUE, IS_SOLID } from "./blocks";

/**
 * Fire, following Minecraft's rules: each fire block ticks every 1.5 to 2
 * seconds, ages, burns away the flammable blocks next to it, spreads to air
 * cells near flammable blocks, and dies out on bare ground. Rain puts it out.
 */

export interface FireWorld {
  getBlock(x: number, y: number, z: number): number;
  setBlock(x: number, y: number, z: number, id: number): boolean;
  isLoaded(x: number, z: number): boolean;
}

export interface FireEnv {
  /** Rain falls on this cell. */
  rainingAt(x: number, y: number, z: number): boolean;
  /** 0 peaceful .. 3 hard; fire spreads faster on harder difficulties. */
  difficulty: number;
  /** Fire reached a TNT block: light it instead of burning it away. */
  ignite(x: number, y: number, z: number): void;
}

/** Chance to catch fire from a neighbour, and to burn away once lit (Minecraft's encouragement / flammability). */
export const IGNITE_ODDS = new Uint8Array(256);
export const BURN_ODDS = new Uint8Array(256);
const flammable = (ids: number[], ignite: number, burn: number) => ids.forEach((id) => { IGNITE_ODDS[id] = ignite; BURN_ODDS[id] = burn; });
flammable([B.PLANKS], 5, 20);
flammable([B.LOG, B.BIRCH_LOG, B.SPRUCE_LOG, B.JUNGLE_LOG], 5, 5);
flammable([B.LEAVES, B.BIRCH_LEAVES, B.SPRUCE_LEAVES, B.JUNGLE_LEAVES], 30, 60);
flammable([B.WOOL_WHITE, B.WOOL_BLACK, B.WOOL_GRAY, B.WOOL_LIGHT_GRAY, B.WOOL_BROWN, B.WOOL_PINK], 30, 60);
flammable([B.TALL_GRASS, B.FLOWER_YELLOW, B.FLOWER_RED], 60, 100);
flammable([B.TNT], 15, 100);

const N6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;
/** Burn-away chance divisors per neighbour, matching the order of N6 (fire eats sideways faster). */
const BURN_CHANCE = [300, 300, 250, 250, 300, 300];

/** Any flammable block touching the cell. */
export function nextToFlammable(w: FireWorld, x: number, y: number, z: number) {
  return N6.some(([dx, dy, dz]) => IGNITE_ODDS[w.getBlock(x + dx, y + dy, z + dz)] > 0);
}

/** Fire can sit on top of a full block, or on the side of anything flammable. */
export function canFireStay(w: FireWorld, x: number, y: number, z: number) {
  const below = w.getBlock(x, y - 1, z);
  return (IS_SOLID[below] === 1 && IS_OPAQUE[below] === 1) || nextToFlammable(w, x, y, z);
}

interface Flame {
  x: number;
  y: number;
  z: number;
  age: number;
  /** Seconds until its next tick. */
  wait: number;
}

const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
const nextWait = (rand: () => number) => (30 + Math.floor(rand() * 10)) / 20;

export class FireSim {
  private fires = new Map<string, Flame>();

  constructor(private world: FireWorld, private rand: () => number = Math.random) {}

  get count() {
    return this.fires.size;
  }

  /** Every block change goes through here, so new fires are picked up and put-out ones dropped. */
  notify(x: number, y: number, z: number, id: number) {
    const k = key(x, y, z);
    if (id !== B.FIRE) this.fires.delete(k);
    else if (!this.fires.has(k)) this.fires.set(k, { x, y, z, age: 0, wait: nextWait(this.rand) });
  }

  *positions(): Generator<[number, number, number]> {
    for (const f of this.fires.values()) yield [f.x, f.y, f.z];
  }

  tick(dt: number, env: FireEnv) {
    for (const [k, f] of [...this.fires]) {
      if (!this.world.isLoaded(f.x, f.z)) {
        // Its chunk left memory; it is picked up again when the chunk comes back.
        this.fires.delete(k);
        continue;
      }
      f.wait -= dt;
      if (f.wait > 0) continue;
      f.wait = nextWait(this.rand);
      this.step(f, env);
    }
  }

  private out(f: Flame) {
    if (this.world.getBlock(f.x, f.y, f.z) === B.FIRE) this.world.setBlock(f.x, f.y, f.z, B.AIR);
  }

  /** Lights a cell at the given age (the block change registers it, then the age is set). */
  private light(x: number, y: number, z: number, age: number) {
    if (!this.world.setBlock(x, y, z, B.FIRE)) return;
    const f = this.fires.get(key(x, y, z));
    if (f) f.age = age;
  }

  private step(f: Flame, env: FireEnv) {
    const w = this.world;
    const r = this.rand;
    const { x, y, z } = f;
    if (w.getBlock(x, y, z) !== B.FIRE) return void this.fires.delete(key(x, y, z));
    if (!canFireStay(w, x, y, z)) return this.out(f);
    if (env.rainingAt(x, y, z) && r() < 0.2 + f.age * 0.03) return this.out(f);
    f.age = Math.min(15, f.age + (r() < 1 / 3 ? 1 : 0));
    if (!nextToFlammable(w, x, y, z)) {
      // Bare ground: a fresh flame flickers a moment, then goes out.
      if (f.age > 3) this.out(f);
      return;
    }
    if (f.age === 15 && r() < 0.25 && !IGNITE_ODDS[w.getBlock(x, y - 1, z)]) return this.out(f);

    // Burn away (or set alight) the neighbours.
    N6.forEach(([dx, dy, dz], i) => {
      const nx = x + dx, ny = y + dy, nz = z + dz;
      const id = w.getBlock(nx, ny, nz);
      if (Math.floor(r() * BURN_CHANCE[i]) >= BURN_ODDS[id]) return;
      if (id === B.TNT) {
        w.setBlock(nx, ny, nz, B.AIR);
        env.ignite(nx, ny, nz);
      } else if (r() * (f.age + 10) < 5 && !env.rainingAt(nx, ny, nz)) {
        this.light(nx, ny, nz, Math.min(15, f.age + (r() < 0.2 ? 1 : 0)));
      } else {
        w.setBlock(nx, ny, nz, B.AIR);
      }
    });

    // Spread to air near flammable blocks: up to four above, one below, a block to each side.
    for (let dy = -1; dy <= 4; dy++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy && !dz) continue;
          const nx = x + dx, ny = y + dy, nz = z + dz;
          if (w.getBlock(nx, ny, nz) !== B.AIR) continue;
          let odds = 0;
          for (const [ax, ay, az] of N6) odds = Math.max(odds, IGNITE_ODDS[w.getBlock(nx + ax, ny + ay, nz + az)]);
          if (!odds) continue;
          const chance = Math.floor((odds + 40 + env.difficulty * 7) / (f.age + 30));
          const base = 100 + (dy > 1 ? (dy - 1) * 100 : 0);
          if (chance > 0 && Math.floor(r() * base) <= chance && !env.rainingAt(nx, ny, nz)) {
            this.light(nx, ny, nz, Math.min(15, f.age + (r() < 0.2 ? 1 : 0)));
          }
        }
      }
    }
  }

  clear() {
    this.fires.clear();
  }
}
