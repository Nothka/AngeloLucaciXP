import { DAY_TICKS } from "../config";
import { Biome } from "../world/terrain";

export type Voice = "bird" | "cricket" | "drip" | "bubble" | "surf" | "breeze";

export interface Habitat {
  voice: Voice;
  volume: number;
  wind: number;
  cutoff: number;
  fireflies: number;
}

/** Use skylight, not torch light. A lit mine is still a mine. */
export function habitat(biome: Biome, time: number, sky: number, depth: number, rain: number, underwater: boolean): Habitat {
  if (underwater) return { voice: "bubble", volume: 1, wind: 0.21, cutoff: 175, fireflies: 0 };
  if (sky < 7 && depth > 3) return { voice: "drip", volume: 1, wind: 0.09, cutoff: 250, fireflies: 0 };
  const exposed = Math.max(0, Math.min(1, (sky - 3) / 12));
  const clear = exposed * (1 - rain);
  const night = Math.min(1, Math.max(0, -Math.sin(time / DAY_TICKS * Math.PI * 2) * 5));
  const coast = biome === Biome.BEACH || biome === Biome.OCEAN;
  const windy = biome === Biome.DESERT || biome === Biome.MOUNTAINS || biome === Biome.TAIGA;
  const voice = coast ? "surf" : windy ? "breeze" : night > 0.3 ? "cricket" : "bird";
  return {
    voice, volume: clear * (biome === Biome.JUNGLE ? 1.15 : 1),
    wind: exposed * ((windy ? 0.115 : 0.053) + 0.045 * rain),
    cutoff: windy ? 680 : 510,
    fireflies: windy || coast ? 0 : night * clear,
  };
}
