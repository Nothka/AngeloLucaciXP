import { afterEach, describe, expect, it, vi } from "vitest";
import { Input } from "./input";
import { Player } from "../player/player";
import { B } from "../world/blocks";

function setup() {
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("window", new EventTarget());
  const canvas = { requestPointerLock: vi.fn() };
  const input = new Input(canvas as unknown as HTMLElement);
  input.touchMode = true;
  const player = new Player({
    isLoaded: () => true,
    getBlock: (_x, y) => y < 1 ? B.STONE : B.AIR,
  });
  player.pos.set(0, 1, 0);
  player.onGround = true;
  return { input, player, canvas };
}

afterEach(() => vi.unstubAllGlobals());

describe("touch gameplay", () => {
  it("can play without a mouse or a pointer lock request", () => {
    const { input, canvas } = setup();
    input.requestLock();
    expect(canvas.requestPointerLock).not.toHaveBeenCalled();
    expect(input.active).toBe(true);
    input.touchMode = false;
    expect(input.active).toBe(false);
  });

  it("steers diagonally, sprints at full forward tilt and slows on release", () => {
    const { input, player } = setup();
    input.stickX = 0.4;
    input.stickY = -0.5;
    player.update(0.1, input, true);
    expect(player.pos.x).toBeGreaterThan(0);
    expect(player.pos.z).toBeLessThan(0);
    expect(player.sprinting).toBe(false);
    input.stickX = 0;
    input.stickY = -1;
    player.update(0.1, input, true);
    expect(player.sprinting).toBe(true);
    input.stickY = -0.4;
    player.update(0.1, input, true);
    expect(player.sprinting).toBe(false);
  });

  it("ignores held input while a menu is open", () => {
    const { input, player } = setup();
    input.stickY = -1;
    input.pressKey("Space");
    player.update(0.1, input, false);
    expect(player.pos.z).toBe(0);
    expect(player.pos.y).toBeCloseTo(1);
  });

  it("recognizes quick jump taps and double-tap creative flight", () => {
    const { input, player } = setup();
    player.mode = "creative";
    input.pressKey("Space");
    input.keys.delete("Space");
    player.update(0.05, input, true);
    expect(player.pos.y).toBeGreaterThan(1);
    expect(player.flying).toBe(false);
    input.endFrame();
    input.pressKey("Space");
    player.update(0.05, input, true);
    expect(player.flying).toBe(true);
  });
});
