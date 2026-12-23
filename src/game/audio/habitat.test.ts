import { describe, expect, it } from "vitest";
import { Biome } from "../world/terrain";
import { habitat } from "./habitat";

describe("environmental sounds and fireflies", () => {
  it("switches from birds to crickets and lights at dusk", () => {
    const noon = habitat(Biome.FOREST, 6000, 15, 0, 0, false);
    const night = habitat(Biome.FOREST, 18000, 15, 0, 0, false);
    expect(noon).toMatchObject({ voice: "bird", fireflies: 0 });
    expect(night).toMatchObject({ voice: "cricket", fireflies: 1 });
    expect(habitat(Biome.FOREST, 42000, 15, 0, 0, false)).toEqual(night);
  });

  it("fades insects and lights together as rain builds", () => {
    const rain = (amount: number) => habitat(Biome.PLAINS, 18000, 15, 0, amount, false);
    expect(rain(0.5)).toMatchObject({ volume: 0.5, fireflies: 0.5 });
    expect(rain(1)).toMatchObject({ volume: 0, fireflies: 0 });
  });

  it("separates shelter, caves and flooded caves", () => {
    expect(habitat(Biome.PLAINS, 6000, 0, 0, 0, false)).toMatchObject({ volume: 0, wind: 0 });
    expect(habitat(Biome.PLAINS, 6000, 0, 15, 0, false).voice).toBe("drip");
    expect(habitat(Biome.PLAINS, 6000, 0, 15, 0, true).voice).toBe("bubble");
  });

  it("uses surf on the coast and wind on exposed peaks", () => {
    expect(habitat(Biome.BEACH, 18000, 15, 0, 0, false)).toMatchObject({ voice: "surf", fireflies: 0 });
    expect(habitat(Biome.MOUNTAINS, 18000, 15, 0, 0, false)).toMatchObject({ voice: "breeze", fireflies: 0 });
  });
});
