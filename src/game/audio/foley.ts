import type { SoundKind } from "../world/blocks";

export type Surface = Exclude<SoundKind, "none">;
export type Action = "step" | "dig" | "place" | "break" | "land";
export type Cue = "click" | "slot" | "pop" | "chime" | "craft" | "hurt";
export const RATE = 24000;
const TAU = 2 * Math.PI;
type Take = (name: string) => Pick<AudioBuffer, "getChannelData" | "sampleRate"> | null;

/** Render short mono clips once. Each layer has its own attack and decay. */
class Clip {
  samples: Float32Array;

  constructor(seconds: number, readonly random: () => number) {
    this.samples = new Float32Array(Math.round(seconds * RATE));
  }

  // A damped resonance with a short downward pitch bend at impact.
  ring(at: number, hz: number, seconds: number, gain: number, bend = 0) {
    const start = Math.round(at * RATE);
    const n = Math.min(this.samples.length - start, Math.round(seconds * RATE));
    const decay = Math.exp(-6 / n);
    let phase = 0;
    for (let i = 0; i < n; i++) {
      phase += TAU * hz / RATE * (1 + bend * Math.max(0, 1 - i / (n * 0.22)));
      this.samples[start + i] += Math.sin(phase) * gain * Math.min(1, i / 18);
      gain *= decay;
    }
  }

  // Difference of two low passes, from broad scuffs down to individual grains.
  dust(at: number, low: number, high: number, seconds: number, gain: number) {
    const start = Math.round(at * RATE);
    const n = Math.min(this.samples.length - start, Math.round(seconds * RATE));
    const a = 1 - Math.exp(-TAU * low / RATE), b = 1 - Math.exp(-TAU * high / RATE);
    const decay = Math.exp(-5 / n);
    let slow = 0, fast = 0;
    for (let i = 0; i < n; i++) {
      const noise = this.random() * 2 - 1;
      slow += a * (noise - slow);
      fast += b * (noise - fast);
      this.samples[start + i] += (fast - slow) * gain * Math.min(1, i / 24);
      gain *= decay;
    }
  }

  // Repitch a short slice of the project's recorded foley, tapering its tail.
  texture(source: ReturnType<Take>, at: number, speed: number, seconds: number, gain: number) {
    if (!source) return;
    const pcm = source.getChannelData(0);
    const stride = source.sampleRate * speed / RATE;
    const start = Math.round(at * RATE);
    const n = Math.min(Math.floor((pcm.length - 1) / stride), Math.round(seconds * RATE), this.samples.length - start);
    for (let i = 0; i < n; i++) {
      const x = i * stride, j = Math.floor(x);
      const sample = pcm[j] + (pcm[j + 1] - pcm[j]) * (x - j);
      this.samples[start + i] += sample * gain * Math.min(1, (n - i) / (n * 0.45));
    }
  }

  /** Match the energy of the attack, leaving headroom for several nearby sounds. */
  finish() {
    const pcm = this.samples;
    let energy = 0, peak = 0;
    for (let i = 0; i < pcm.length; i++) {
      pcm[i] *= Math.min(1, i / 12, (pcm.length - 1 - i) / 180);
      if (i < RATE * 0.065) energy += pcm[i] ** 2;
      peak = Math.max(peak, Math.abs(pcm[i]));
    }
    const gain = Math.min(0.82 / Math.max(peak, 0.001), 0.14 / Math.sqrt(energy / (RATE * 0.065) + 1e-8));
    for (let i = 0; i < pcm.length; i++) pcm[i] *= gain;
    return pcm;
  }
}

// Impact frequency, granular noise band, density and recorded surface texture.
const materials: Record<Surface, [number, number, number, number, string]> = {
  grass:  [108, 850, 5800, 19, "grass_step"],
  leaves: [162, 1550, 7900, 28, "grass_step"],
  dirt:   [96, 360, 2400, 14, "cloth_dig"],
  sand:   [110, 1250, 5500, 36, "cloth_step"],
  gravel: [139, 640, 4900, 29, "stone_step"],
  snow:   [94, 470, 3400, 10, "snow_step"],
  stone:  [133, 540, 3000, 5, "stone_step"],
  wood:   [156, 720, 3400, 4, "wood_step"],
  glass:  [237, 1300, 6600, 3, "stone_step"],
  cloth:  [86, 220, 1100, 3, "cloth_step"],
};

const duration = { dig: 0.13, place: 0.21, step: 0.2, break: 0.34, land: 0.28 };

export function impact(kind: Surface, action: Action, take: Take, random = Math.random) {
  const [base, low, high, grains, recording] = materials[kind];
  const breaking = action === "break", digging = action === "dig", placing = action === "place";
  const foot = action === "step" || action === "land";
  const hard = kind === "wood" || kind === "stone" || kind === "glass";
  const length = breaking && kind === "glass" ? 0.56 : duration[action];
  const c = new Clip(length, random);
  const pitch = (0.92 + random() * 0.16) * (digging ? 1.18 : placing ? 0.84 : 1);
  const hz = base * pitch;
  const loose = kind === "sand" || kind === "gravel" || kind === "grass" || kind === "leaves" || kind === "snow";
  const body = loose ? 0.39 : 1;

  // Heel and toe, a tool's short contact, or a block settling into place.
  c.ring(0, hz, digging ? 0.063 : 0.142, body * (hard ? 0.19 : 0.16), 0.46);
  c.dust(0, 55, hard ? 1800 : 650, digging ? 0.053 : 0.13, body * 0.79);
  const speed = kind === "snow" ? 0.91 : loose ? 0.64 : 0.86;
  c.texture(take(recording), 0, pitch * speed, length * 0.94, foot ? 1.16 : 0.67);
  if (foot) {
    const toe = 0.043 + random() * 0.031;
    c.dust(toe, low, high, 0.095, hard ? 0.21 : 0.33);
    if (hard) c.texture(take(recording), toe, pitch * 1.15, 0.11, 0.48);
    if (action === "land") {
      c.ring(0.012, 68, 0.25, 0.48, 0.8);
      c.texture(take("cloth_dig"), toe, 0.74, 0.15, 0.82);
    }
  } else if (placing) {
    c.texture(take("cloth_dig"), 0.012, 0.88, 0.15, 0.52 * body);
    c.ring(0.026, hz * 0.72, 0.134, 0.15 * body);
  } else if (breaking) {
    c.texture(take(recording), 0.056, pitch * 1.2, 0.18, 0.7);
    c.dust(0.027, low, high, 0.2, 0.7);
  }

  // Granular surfaces shed many little fragments on a break, very few on placement.
  const count = Math.ceil(grains * (breaking ? 1.7 : placing || digging ? 0.6 : 1));
  const spread = length * (placing ? 0.48 : 0.78);
  for (let i = 0; i < count; i++) {
    const at = random() ** (loose ? 0.97 : 1.55) * spread;
    const weight = (0.1 + random() * 0.28) * (1 - at / length);
    c.dust(at, low, high, 0.012 + random() * (kind === "sand" ? 0.07 : 0.036), weight);
    if (kind === "gravel") {
      c.ring(at, 330 + random() * 1260, 0.035, weight * 0.65);
      if (i % 5 === 0) c.texture(take("stone_step"), at, 1.1 + random() * 0.7, 0.051, 0.54);
    }
  }
  if (kind === "sand") {
    c.dust(0.005, 460, 3100, length * 1.5, 0.51);
  } else if (kind === "grass" || kind === "leaves") {
    for (let i = 0; i < 4; i++) {
      c.texture(take("grass_step"), random() * spread, 0.62 + random() * 0.6, 0.082, 0.57);
    }
  } else if (kind === "wood") {
    c.ring(0.002, hz * 2.71, 0.105, 0.089);
    if (!foot) c.texture(take("wood_dig"), 0, pitch * 0.86, length, 1.25);
    if (breaking) {
      for (const at of [0.031, 0.075, 0.123]) c.texture(take("wood_step"), at, 0.87 + random() * 0.53, 0.114, 0.65);
    }
  } else if (kind === "stone" && !foot) {
    c.texture(take("stone_dig"), 0, pitch * 0.81, breaking ? 0.31 : 0.12, placing ? 0.52 : 1.18);
    if (breaking) {
      for (let i = 0; i < 7; i++) c.texture(take("stone_step"), 0.035 + random() * 0.16, 0.62 + random() * 0.72, 0.1, 0.46);
    }
  } else if (kind === "glass") {
    c.ring(0, 1420 * pitch, 0.18, foot ? 0.059 : 0.096);
    if (breaking) {
      c.texture(take("glass_break"), 0, pitch, length, 1.1);
      for (let i = 0; i < 33; i++) {
        const at = random() ** 1.4 * 0.38;
        const hz = 1750 + random() * 3100;
        const gain = 0.115 * (1 - at * 2);
        c.ring(at, hz, 0.031 + random() * 0.115, gain);
        c.ring(at, hz * 1.38, 0.039, gain * 0.54);
        c.dust(at, 1900, 7900, 0.045, gain * 2);
      }
    }
  }
  return c.finish();
}

/** Short mechanical clicks, a rising bubble and a struck, slightly inharmonic bell. */
export function cue(event: Cue, random = Math.random) {
  const c = new Clip(event === "chime" ? 0.71 : event === "craft" ? 0.25 : 0.14, random);
  switch (event) {
    case "click":
    case "slot": {
      const hz = event === "click" ? 415 : 630;
      c.dust(0, 450, 4800, 0.036, 0.61);
      c.ring(0, hz, 0.065, 0.33, 0.36);
      c.ring(0.002, hz * 2.32, 0.04, 0.12);
      if (event === "click") {
        c.dust(0.032, 360, 3000, 0.039, 0.44);
        c.ring(0.032, hz * 0.71, 0.081, 0.21);
      }
      break;
    }
    case "craft":
      for (const at of [0, 0.078]) {
        c.dust(at, 140, 2800, 0.092, 0.82);
        c.ring(at, at ? 416 : 278, 0.13, 0.32, 0.12);
        c.ring(at, at ? 1255 : 836, 0.06, 0.11);
      }
      break;
    case "pop":
      c.ring(0, 814, 0.129, 0.39, -0.74);
      c.ring(0, 1628, 0.065, 0.064, -0.74);
      c.dust(0, 150, 1000, 0.045, 0.5);
      break;
    case "chime":
      c.dust(0, 900, 4100, 0.025, 0.22);
      c.ring(0, 880, 0.67, 0.35);
      c.ring(0, 1763, 0.285, 0.12);
      c.ring(0, 2656, 0.109, 0.084);
      c.ring(0.003, 4273, 0.084, 0.036);
      break;
    case "hurt":
      c.dust(0, 60, 1100, 0.14, 1);
      c.ring(0, 81, 0.14, 0.4, 1.6);
      c.dust(0.009, 900, 4800, 0.055, 0.46);
      break;
  }
  return c.finish();
}
