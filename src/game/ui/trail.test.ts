import { describe, expect, it } from "vitest";
import { blockIndex, CHUNK_VOLUME } from "../config";
import { B } from "../world/blocks";
import { blockPosition, clockText, projectMarker, survey } from "./trail";

describe("trail map", () => {
  it("uses the block containing the player west of zero", () => {
    expect(blockPosition({ x: -0.5, y: 52.0001, z: -16.1 })).toEqual([-1, 52, -17]);
  });

  it("keeps off-map targets on their bearing with true distance and elevation", () => {
    expect(projectMarker([10, 52, 4], [-20, 45, 44], 12)).toEqual({
      x: -9, z: 12, dy: -7, distance: 50, outside: true,
    });
    expect(projectMarker([0, 0, 0], [0, 2, 0], 12)).toEqual({
      x: 0, z: 0, dy: 2, distance: 0, outside: false,
    });
  });

  it("wraps at midnight with dawn at tick zero", () => {
    expect([0, 6000, 17999, 18000, 24000].map(clockText)).toEqual(["06:00", "12:00", "23:59", "00:00", "06:00"]);
  });

  it("shows surface edits, water and snow while ignoring tall grass", () => {
    const blocks = new Uint8Array(CHUNK_VOLUME);
    const pixel = () => survey(blocks).slice(0, 4);
    blocks[blockIndex(0, 40, 0)] = B.GRASS;
    const ground = pixel();
    expect(ground[1]).toBeGreaterThan(ground[0]);
    const top = blockIndex(0, 41, 0);
    blocks[top] = B.TALL_GRASS;
    expect(pixel()).toEqual(ground);
    blocks[top] = B.WATER_FLOW_3;
    expect(pixel()[2]).toBeGreaterThan(pixel()[1]);
    blocks[top] = B.SNOW_LAYER;
    expect(pixel()[0]).toBeGreaterThan(230);
    blocks[top] = B.BRICKS;
    expect(pixel()[0]).toBeGreaterThan(pixel()[1]);
  });
});
