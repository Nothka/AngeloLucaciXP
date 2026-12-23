import { CHUNK_HEIGHT, CHUNK_SIZE, DAY_TICKS, blockIndex } from "../config";
import { B, IS_SOLID, isWater } from "../world/blocks";

export type Marker = [number, number, number];

export function blockPosition(pos: { x: number; y: number; z: number }): Marker {
  return [Math.floor(pos.x), Math.floor(pos.y), Math.floor(pos.z)];
}

export function clockText(ticks: number) {
  const minutes = Math.floor(((ticks + DAY_TICKS / 4) % DAY_TICKS + DAY_TICKS) % DAY_TICKS * 1440 / DAY_TICKS);
  return [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, "0")).join(":");
}

/** North is -Z. Distant targets stay at the edge along their actual bearing. */
export function projectMarker(origin: Marker, target: Marker, radius: number) {
  const dx = target[0] - origin[0], dz = target[2] - origin[2], dy = target[1] - origin[1];
  const extent = Math.max(Math.abs(dx), Math.abs(dz));
  const scale = extent > radius ? radius / extent : 1;
  return { x: dx * scale, z: dz * scale, dy, distance: Math.round(Math.hypot(dx, dz)), outside: extent > radius };
}

const palette: Record<number, number> = {
  [B.GRASS]: 0x84b257, [B.LEAVES]: 0x397646, [B.BIRCH_LEAVES]: 0x659449,
  [B.SPRUCE_LEAVES]: 0x285e4b, [B.JUNGLE_LEAVES]: 0x377c2b,
  [B.DIRT]: 0x946843, [B.SAND]: 0xe9cb88, [B.SANDSTONE]: 0xb39257,
  [B.SNOW]: 0xf3faff, [B.SNOW_LAYER]: 0xf3faff, [B.SNOWY_GRASS]: 0xd7e9f2, [B.ICE]: 0x94dfe9,
  [B.PLANKS]: 0xc98d44, [B.BRICKS]: 0xbc6253, [B.GLASS]: 0xbbe8dc,
  [B.COBBLESTONE]: 0x787580, [B.FARMLAND]: 0x73492e, [B.LOG]: 0x895131,
};

/** One relief-shaded pixel per column. Read actual terrain, including player builds. */
export function survey(blocks: Uint8Array) {
  const pixels = new Uint8ClampedArray(CHUNK_SIZE * CHUNK_SIZE * 4);
  const heights = new Uint8Array(CHUNK_SIZE);
  for (let z = 0; z < CHUNK_SIZE; z++) for (let x = 0; x < CHUNK_SIZE; x++) {
    for (let y = CHUNK_HEIGHT - 1; y >= 0; y--) {
      const id = blocks[blockIndex(x, y, z)];
      const water = isWater(id);
      if (!water && !IS_SOLID[id] && id !== B.SNOW_LAYER) continue;
      const color = water ? 0x3989b7 : palette[id] ?? 0x999995;
      const slope = z && !water ? Math.max(-2, Math.min(2, y - heights[x])) : 0;
      const shade = slope * 13 + ((x * 3 + z * 7 + y) % 9) - 4;
      const i = (z * CHUNK_SIZE + x) * 4;
      pixels[i] = (color >> 16) + shade;
      pixels[i + 1] = ((color >> 8) & 255) + shade;
      pixels[i + 2] = (color & 255) + shade;
      pixels[i + 3] = 255;
      heights[x] = y;
      break;
    }
  }
  return pixels;
}
