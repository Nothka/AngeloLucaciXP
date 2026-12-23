import { describe, expect, it } from "vitest";
import { displaceBodies, movePiston } from "./pistons";
import { B, FACES, doorBlock, doorState, leverBlock, wireBlock, wirePower } from "./blocks";
import { RedstoneSim, blockPowered, sourcePower, torchShouldBeLit, wireShape, wireTarget, type RedstoneWorld } from "./redstone";

/** Everything at y <= 0 is stone, air above unless set. */
class Grid implements RedstoneWorld {
  cells = new Map<string, number>();
  /** Like the game's world, every change wakes the simulator around it. */
  sim: RedstoneSim | null = null;
  getBlock(x: number, y: number, z: number) {
    return this.cells.get(`${x},${y},${z}`) ?? (y <= 0 ? B.STONE : B.AIR);
  }
  setBlock(x: number, y: number, z: number, id: number) {
    if (this.getBlock(x, y, z) === id) return false;
    this.cells.set(`${x},${y},${z}`, id);
    this.sim?.notify(x, y, z);
    return true;
  }
}

function setup() {
  const w = new Grid();
  const sim = new RedstoneSim(w);
  w.sim = sim;
  return { w, sim };
}

const settle = (sim: RedstoneSim, seconds = 2) => {
  for (let t = 0; t < seconds; t += 0.05) sim.tick(0.05);
};

describe("redstone", () => {
  it("levers and lit torches are sources", () => {
    expect(sourcePower(leverBlock(0, true))).toBe(15);
    expect(sourcePower(leverBlock(0, false))).toBe(0);
    expect(sourcePower(B.REDSTONE_TORCH)).toBe(15);
    expect(sourcePower(B.REDSTONE_TORCH_OFF)).toBe(0);
    expect(sourcePower(B.PRESSURE_PLATE_ON)).toBe(15);
  });

  it("dust loses one level per block from a lever", () => {
    const { w, sim } = setup();
    w.setBlock(0, 1, 0, leverBlock(0, true));
    for (let x = 1; x <= 17; x++) w.setBlock(x, 1, 0, B.WIRE_0);
    settle(sim);
    expect(wirePower(w.getBlock(1, 1, 0))).toBe(15);
    expect(wirePower(w.getBlock(2, 1, 0))).toBe(14);
    expect(wirePower(w.getBlock(15, 1, 0))).toBe(1);
    expect(wirePower(w.getBlock(16, 1, 0))).toBe(0);
    expect(wireTarget(w, 3, 1, 0)).toBe(13);
  });

  it("keeps the strongest of two sources when one goes away", () => {
    const { w, sim } = setup();
    w.setBlock(0, 1, 0, leverBlock(0, true));
    w.setBlock(6, 1, 0, leverBlock(0, true));
    for (let x = 1; x <= 5; x++) w.setBlock(x, 1, 0, B.WIRE_0);
    settle(sim);
    expect(wirePower(w.getBlock(3, 1, 0))).toBe(13);
    w.setBlock(0, 1, 0, leverBlock(0, false));
    settle(sim);
    expect([1, 2, 3, 4, 5].map((x) => wirePower(w.getBlock(x, 1, 0)))).toEqual([11, 12, 13, 14, 15]);
  });

  it("dust goes dark when the lever is switched off", () => {
    const { w, sim } = setup();
    w.setBlock(0, 1, 0, leverBlock(0, true));
    for (let x = 1; x <= 5; x++) w.setBlock(x, 1, 0, B.WIRE_0);
    settle(sim);
    expect(wirePower(w.getBlock(5, 1, 0))).toBe(11);
    w.setBlock(0, 1, 0, leverBlock(0, false));
    settle(sim);
    for (let x = 1; x <= 5; x++) expect(w.getBlock(x, 1, 0)).toBe(B.WIRE_0);
  });

  it("a torch on a powered block turns off (inverter)", () => {
    const w = new Grid();
    // Torch on top of a stone block at (0,1,0); a lever on the block's side.
    w.setBlock(0, 1, 0, B.STONE);
    w.setBlock(0, 2, 0, B.REDSTONE_TORCH);
    expect(torchShouldBeLit(w, 0, 2, 0)).toBe(true);
    w.setBlock(1, 1, 0, leverBlock(3, true)); // face 3 hangs on -X, i.e. on the stone
    expect(blockPowered(w, 0, 1, 0)).toBe(true);
    expect(torchShouldBeLit(w, 0, 2, 0)).toBe(false);
    const sim = new RedstoneSim(w);
    sim.notify(1, 1, 0);
    settle(sim, 0.3);
    expect(w.getBlock(0, 2, 0)).toBe(B.REDSTONE_TORCH_OFF);
  });

  it("a redstone torch on a wall turns off when that wall block is powered", () => {
    const { w, sim } = setup();
    w.setBlock(0, 1, 0, B.STONE);
    w.setBlock(1, 1, 0, B.REDSTONE_WALL_TORCH + 2); // hangs on the stone at -X
    expect(torchShouldBeLit(w, 1, 1, 0)).toBe(true);
    expect(sourcePower(w.getBlock(1, 1, 0))).toBe(15);
    w.setBlock(-1, 1, 0, leverBlock(4, true)); // lever on the stone's other side
    settle(sim, 0.4);
    expect(w.getBlock(1, 1, 0)).toBe(B.REDSTONE_WALL_TORCH_OFF + 2);
  });

  it("iron doors open while powered and close after", () => {
    const w = new Grid();
    w.setBlock(0, 1, 0, doorBlock(true, 0, false, false));
    w.setBlock(0, 2, 0, doorBlock(true, 0, false, true));
    w.setBlock(1, 1, 0, leverBlock(0, true));
    const sim = new RedstoneSim(w);
    sim.notify(1, 1, 0);
    settle(sim);
    expect(doorState(w.getBlock(0, 1, 0)).open).toBe(true);
    expect(doorState(w.getBlock(0, 2, 0)).open).toBe(true);
    w.setBlock(1, 1, 0, leverBlock(0, false));
    sim.notify(1, 1, 0);
    settle(sim);
    expect(doorState(w.getBlock(0, 1, 0)).open).toBe(false);
  });

  it("draws dust as a line or a cross", () => {
    const w = new Grid();
    w.setBlock(0, 1, 0, wireBlock(0));
    expect(wireShape(w, 0, 1, 0)).toBe("cross");
    w.setBlock(1, 1, 0, wireBlock(0));
    expect(wireShape(w, 0, 1, 0)).toBe("x");
    w.setBlock(0, 1, 1, wireBlock(0));
    expect(wireShape(w, 0, 1, 0)).toBe("cross");
  });
});

describe("directed signals", () => {
  const east = B.REPEATER + 8;
  it("boosts a strength-one input to 15 after the selected delay, only in front", () => {
    const { w, sim } = setup();
    w.setBlock(0, 1, 0, B.REDSTONE_BLOCK);
    for (let x = 1; x <= 15; x++) w.setBlock(x, 1, 0, B.WIRE_0);
    w.setBlock(16, 1, 0, east + 6);
    w.setBlock(17, 1, 0, B.WIRE_0);
    w.setBlock(16, 1, 1, B.WIRE_0);
    sim.tick(0);
    sim.tick(0.39);
    expect(w.getBlock(17, 1, 0)).toBe(B.WIRE_0);
    sim.tick(0.01);
    expect(w.getBlock(17, 1, 0)).toBe(B.WIRE_15);
    expect(w.getBlock(16, 1, 1)).toBe(B.WIRE_0);
    w.setBlock(0, 1, 0, B.AIR);
    settle(sim);
    expect(w.getBlock(17, 1, 0)).toBe(B.WIRE_0);
  });

  it("holds the previous output while locked from the side", () => {
    const { w, sim } = setup();
    w.setBlock(0, 1, 0, east);
    w.setBlock(-1, 1, 0, B.REDSTONE_BLOCK);
    w.setBlock(0, 1, 1, B.REPEATER);
    w.setBlock(0, 1, 2, B.REDSTONE_BLOCK);
    settle(sim);
    expect(w.getBlock(0, 1, 1)).toBe(B.REPEATER + 1);
    const held = w.getBlock(0, 1, 0);
    w.setBlock(-1, 1, 0, held === east ? B.REDSTONE_BLOCK : B.AIR);
    settle(sim);
    expect(w.getBlock(0, 1, 0)).toBe(held);
    w.setBlock(0, 1, 2, B.AIR);
    settle(sim);
    expect(w.getBlock(0, 1, 0)).toBe(held ^ 1);
  });

  it("powers an endpoint lamp without leaking sideways or powering parallel TNT", () => {
    const { w, sim } = setup();
    const ignited: number[] = [];
    sim.hooks.ignite = (x, y, z) => { ignited.push(x); w.setBlock(x, y, z, B.AIR); };
    w.setBlock(0, 1, 0, leverBlock(0, true));
    for (let x = 1; x < 5; x++) w.setBlock(x, 1, 0, B.WIRE_0);
    w.setBlock(3, 1, 1, B.REDSTONE_LAMP);
    w.setBlock(3, 1, -1, B.TNT);
    w.setBlock(5, 1, 0, B.REDSTONE_LAMP);
    settle(sim);
    expect(w.getBlock(5, 1, 0)).toBe(B.REDSTONE_LAMP_ON);
    expect(w.getBlock(3, 1, 1)).toBe(B.REDSTONE_LAMP);
    expect(ignited).toEqual([]);
    w.setBlock(5, 1, 0, B.TNT);
    settle(sim);
    expect(ignited).toEqual([5]);
  });
});

describe("piston mechanisms", () => {
  it.each([B.PISTON, B.STICKY_PISTON])("pushes in all six directions and retracts correctly (%i)", base => {
    for (const [face, [dx, dy, dz]] of FACES.entries()) {
      const { w, sim } = setup();
      const p = (n: number): [number, number, number] => [dx * n, 22 + dy * n, dz * n];
      w.setBlock(...p(0), base + face);
      w.setBlock(...p(1), B.PLANKS);
      w.setBlock(...p(2), B.STONE);
      w.setBlock(...p(-1), B.REDSTONE_BLOCK);
      settle(sim);
      expect(w.getBlock(...p(1))).toBe(base + 24 + face);
      expect(w.getBlock(...p(2))).toBe(B.PLANKS);
      expect(w.getBlock(...p(3))).toBe(B.STONE);
      w.setBlock(...p(-1), B.AIR);
      settle(sim);
      expect(w.getBlock(...p(0))).toBe(base + face);
      expect(w.getBlock(...p(1))).toBe(base === B.PISTON ? B.AIR : B.PLANKS);
      expect(w.getBlock(...p(2))).toBe(base === B.PISTON ? B.PLANKS : B.AIR);
      expect(w.getBlock(...p(3))).toBe(B.STONE);
    }
  });

  it("rejects 13 blocks atomically and retries after the far end is cleared", () => {
    const { w, sim } = setup();
    w.setBlock(0, 1, 0, B.PISTON);
    for (let x = 1; x <= 13; x++) w.setBlock(x, 1, 0, B.STONE);
    w.setBlock(-1, 1, 0, B.REDSTONE_BLOCK);
    const before = new Map(w.cells);
    settle(sim);
    expect(w.cells).toEqual(before);
    w.setBlock(13, 1, 0, B.AIR);
    settle(sim);
    expect(w.getBlock(1, 1, 0)).toBe(B.PISTON_HEAD);
    expect(w.getBlock(13, 1, 0)).toBe(B.STONE);
  });

  it.each([B.OBSIDIAN, B.BEDROCK, B.FURNACE, B.FURNACE_LIT])("stops at immovable block %i", id => {
    const { w, sim } = setup();
    w.setBlock(0, 1, 0, B.STICKY_PISTON);
    w.setBlock(1, 1, 0, B.PLANKS);
    w.setBlock(2, 1, 0, id);
    w.setBlock(-1, 1, 0, B.REDSTONE_BLOCK);
    const before = new Map(w.cells);
    settle(sim);
    expect(w.cells).toEqual(before);
  });

  it("never pushes into a missing chunk or through the height limit", () => {
    const { w } = setup();
    w.setBlock(14, 1, 0, B.PISTON);
    w.setBlock(15, 1, 0, B.BRICKS);
    w.setBlock(0, 127, 0, B.PISTON + 2);
    const before = new Map(w.cells);
    Object.assign(w, { isLoaded: (x: number) => x < 16 });
    expect(movePiston(w, 14, 1, 0, true)).toBe(false);
    expect(movePiston(w, 0, 127, 0, true)).toBe(false);
    expect(w.cells).toEqual(before);
  });

  it("ignores power applied against the face", () => {
    const { w, sim } = setup();
    w.setBlock(0, 1, 0, B.PISTON);
    w.setBlock(1, 1, 0, B.REDSTONE_BLOCK);
    settle(sim);
    expect(w.getBlock(0, 1, 0)).toBe(B.PISTON);
  });

  it("can push a player clear, but refuses to trap one against a wall", () => {
    const player = { pos: { x: 1.35, y: 1, z: 0.5 }, vel: { x: 0, y: 0, z: 0 }, half: 0.3,
      height: 1.8, onGround: true, horizontalCollision: false };
    expect(displaceBodies([player], x => x >= 2, 1, 1, 0, 0)).toBe(false);
    expect(player.pos.x).toBe(1.35);
    expect(displaceBodies([player], () => false, 1, 1, 0, 0)).toBe(true);
    expect(player.pos.x).toBeCloseTo(2.3);
  });
});

describe("logic gates", () => {
  it("combines two levers as OR and inverts the result through a torch as NOR", () => {
    const { w, sim } = setup();
    w.setBlock(0, 1, 0, B.STONE);
    w.setBlock(0, 2, 0, B.REDSTONE_TORCH);
    for (const a of [false, true]) for (const b of [false, true]) {
      w.setBlock(1, 1, 0, leverBlock(3, a));
      w.setBlock(-1, 1, 0, leverBlock(4, b));
      settle(sim, 0.3);
      expect(blockPowered(w, 0, 1, 0)).toBe(a || b);
      expect(sourcePower(w.getBlock(0, 2, 0))).toBe(a || b ? 0 : 15);
    }
  });

  it("uses a ceiling lever to strongly power its support and switch a lamp", () => {
    const { w, sim } = setup();
    w.setBlock(0, 2, 0, B.STONE);
    w.setBlock(1, 2, 0, B.REDSTONE_LAMP);
    w.setBlock(0, 1, 0, leverBlock(5, true));
    sim.tick(0);
    expect(w.getBlock(1, 2, 0)).toBe(B.REDSTONE_LAMP_ON);
    w.setBlock(0, 1, 0, leverBlock(5, false));
    sim.tick(0);
    sim.tick(0.19);
    expect(w.getBlock(1, 2, 0)).toBe(B.REDSTONE_LAMP_ON);
    sim.tick(0.01);
    expect(w.getBlock(1, 2, 0)).toBe(B.REDSTONE_LAMP);
  });
});
