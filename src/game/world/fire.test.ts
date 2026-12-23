import { describe, expect, it } from "vitest";
import { B, I } from "./blocks";
import { FireSim, canFireStay, type FireEnv } from "./fire";
import { TNT_POWER, blastCells, blastImpact } from "./explosion";
import { matchRecipe } from "../items/crafting";
import { mulberry32 } from "../noise";

/** A little world in a map: everything not set is air, and y < 0 is stone. */
function grid() {
  const cells = new Map<string, number>();
  const k = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const w = {
    sim: null as FireSim | null,
    getBlock: (x: number, y: number, z: number) => (y < 0 ? B.STONE : cells.get(k(x, y, z)) ?? B.AIR),
    setBlock(x: number, y: number, z: number, id: number) {
      cells.set(k(x, y, z), id);
      w.sim?.notify(x, y, z, id);
      return true;
    },
    isLoaded: () => true,
    count: (id: number) => [...cells.values()].filter((v) => v === id).length,
  };
  return w;
}

const env = (lit: [number, number, number][] = [], raining = false): FireEnv => ({ rainingAt: () => raining, difficulty: 2, ignite: (x, y, z) => lit.push([x, y, z]) });

describe("fire", () => {
  it("sits on solid ground or beside something flammable, not in mid-air", () => {
    const w = grid();
    expect(canFireStay(w, 0, 0, 0)).toBe(true); // stone below
    expect(canFireStay(w, 0, 5, 0)).toBe(false);
    w.setBlock(1, 5, 0, B.PLANKS);
    expect(canFireStay(w, 0, 5, 0)).toBe(true);
  });

  it("goes out on bare stone after a few seconds", () => {
    const w = grid();
    w.sim = new FireSim(w, mulberry32(1));
    w.setBlock(0, 0, 0, B.FIRE);
    for (let t = 0; t < 120 && w.count(B.FIRE); t++) w.sim.tick(1, env());
    expect(w.count(B.FIRE)).toBe(0);
  });

  it("burns down a wooden hut and spreads through it", () => {
    const w = grid();
    w.sim = new FireSim(w, mulberry32(7));
    for (let x = -2; x <= 2; x++) for (let y = 0; y < 3; y++) for (let z = -2; z <= 2; z++) if (Math.abs(x) === 2 || Math.abs(z) === 2) w.setBlock(x, y, z, B.PLANKS);
    const planks = w.count(B.PLANKS);
    // Lit against the inside of a wall (fire with nothing flammable beside it just goes out).
    w.setBlock(1, 0, 0, B.FIRE);
    let mostFire = 0;
    for (let t = 0; t < 600; t++) {
      w.sim.tick(0.5, env());
      mostFire = Math.max(mostFire, w.count(B.FIRE));
    }
    expect(mostFire).toBeGreaterThan(3);
    expect(w.count(B.PLANKS)).toBeLessThan(planks / 2);
  });

  it("lights TNT instead of burning it away", () => {
    const w = grid();
    w.sim = new FireSim(w, mulberry32(3));
    w.setBlock(1, 0, 0, B.TNT);
    w.setBlock(0, 0, 0, B.FIRE);
    const lit: [number, number, number][] = [];
    for (let t = 0; t < 600 && !lit.length; t++) w.sim.tick(0.5, env(lit));
    expect(lit).toEqual([[1, 0, 0]]);
    expect(w.getBlock(1, 0, 0)).not.toBe(B.TNT);
  });

  it("dies in the rain", () => {
    const w = grid();
    w.sim = new FireSim(w, mulberry32(5));
    w.setBlock(1, 0, 0, B.LOG);
    w.setBlock(0, 0, 0, B.FIRE);
    for (let t = 0; t < 60 && w.count(B.FIRE); t++) w.sim.tick(1, env([], true));
    expect(w.count(B.FIRE)).toBe(0);
  });
});

describe("explosions", () => {
  it("TNT blows a crater in dirt but not through obsidian", () => {
    const dirt = { getBlock: (_x: number, y: number) => (y < 0 ? B.DIRT : B.AIR) };
    const cells = blastCells(dirt, 0.5, 0.06, 0.5, TNT_POWER, mulberry32(9));
    expect(cells.length).toBeGreaterThan(20);
    expect(cells.every(([, y]) => y < 0)).toBe(true);
    const obsidian = { getBlock: (_x: number, y: number) => (y < 0 ? B.OBSIDIAN : B.AIR) };
    expect(blastCells(obsidian, 0.5, 0.06, 0.5, TNT_POWER, mulberry32(9))).toEqual([]);
    const water = { getBlock: (_x: number, y: number) => (y < 3 ? B.WATER : B.AIR) };
    expect(blastCells(water, 0.5, 0.5, 0.5, TNT_POWER, mulberry32(9))).toEqual([]);
  });

  it("hurts by Minecraft's formula: 57 at point blank, nothing past 8 blocks or behind walls", () => {
    expect(blastImpact(0, TNT_POWER, 1).damage).toBe(57);
    expect(blastImpact(4, TNT_POWER, 1).damage).toBe(22);
    expect(blastImpact(8, TNT_POWER, 1).damage).toBe(0);
    expect(blastImpact(2, TNT_POWER, 0).damage).toBe(0);
  });
});

describe("recipes", () => {
  it("TNT from gunpowder and sand; flint and steel from iron and flint in any slots", () => {
    const G = { id: I.GUNPOWDER, count: 1 }, S = { id: B.SAND, count: 1 };
    expect(matchRecipe([G, S, G, S, G, S, G, S, G], 3)?.id).toBe(B.TNT);
    const iron = { id: I.IRON_INGOT, count: 1 }, flint = { id: I.FLINT, count: 1 };
    expect(matchRecipe([null, flint, iron, null], 2)?.id).toBe(I.FLINT_AND_STEEL);
    expect(matchRecipe([iron, null, null, null, null, null, null, null, flint], 3)?.id).toBe(I.FLINT_AND_STEEL);
  });
});
