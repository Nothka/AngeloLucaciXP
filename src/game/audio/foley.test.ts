import { describe, expect, it } from "vitest";
import { B, BLOCKS } from "../world/blocks";
import { cue, impact, RATE, type Action, type Cue, type Surface } from "./foley";

const surfaces: Surface[] = ["grass", "dirt", "leaves", "gravel", "sand", "snow", "wood", "stone", "cloth", "glass"];
const actions: Action[] = ["step", "dig", "break", "place", "land"];
const events: Cue[] = ["click", "slot", "craft", "pop", "chime", "hurt"];

function checkClip(pcm: Float32Array) {
  let peak = 0, energy = 0;
  for (const v of pcm) {
    peak = Math.max(peak, Math.abs(v));
    energy += v * v;
  }
  expect(peak).toBeLessThanOrEqual(0.821);
  expect(Math.sqrt(energy / pcm.length)).toBeGreaterThan(0.008);
  expect(Math.abs(pcm[0])).toBe(0);
  expect(Math.abs(pcm[pcm.length - 1])).toBe(0);
}

describe("rendered sound effects", () => {
  it("uses separate sounds for loose terrain and plants", () => {
    const ids = [B.GRASS, B.DIRT, B.GRAVEL, B.SAND, B.SNOW, B.LEAVES];
    expect(ids.map(id => BLOCKS[id].sound)).toEqual(["grass", "dirt", "gravel", "sand", "snow", "leaves"]);
  });

  it("renders every surface and action even before recordings arrive", () => {
    for (const kind of surfaces) {
      for (const action of actions) checkClip(impact(kind, action, () => null, () => 0.42));
    }
  });

  it("uses the recording at its own sample rate and keeps glass fragments audible after impact", () => {
    const data = Float32Array.from({ length: 22050 }, (_, i) => Math.sin(i * 0.217));
    const recorded = impact("glass", "break", () => ({ sampleRate: 44100, getChannelData: () => data }), () => 0.25);
    const dry = impact("glass", "break", () => null, () => 0.25);
    checkClip(recorded);
    expect(recorded[RATE * 0.31]).not.toBe(dry[RATE * 0.31]);
    expect(recorded.length).toBeGreaterThan(RATE / 2);
  });

  it("keeps all interface and reward sounds finite with headroom", () => {
    for (const event of events) checkClip(cue(event));
  });
});
