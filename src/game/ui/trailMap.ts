import { CHUNK_SIZE, DAY_TICKS } from "../config";
import type { Session } from "../session";
import type { Chunk } from "../world/chunk";
import { BIOME_NAMES } from "../world/terrain";
import { h } from "./dom";
import { blockPosition, clockText, projectMarker, survey, type Marker } from "./trail";

const RADIUS = 36;
const WIDTH = RADIUS * 2 + 1;
const COLORS = { Spawn: "#9ce3ff", Camp: "#ffda53", Fall: "#ff7c77" };

export class TrailMap {
  private ground = h("canvas", { width: WIDTH, height: WIDTH });
  private pins = h("canvas", { width: WIDTH * 3, height: WIDTH * 3 });
  private title = h("div.bv-map-title");
  private info = h("div.bv-map-info");
  private legend = h("div.bv-map-legend");
  private arrow = h("div.bv-map-arrow");
  readonly el = h("div.bv-trail-map.bv-hidden", {}, this.title,
    h("div.bv-map-frame", {}, this.ground, this.pins, this.arrow, h("span", {}, "N")),
    this.info, this.legend);
  private tiles = new WeakMap<Chunk, { seq: number; image: ImageData }>();
  private timer = 0;
  private spawn: Marker = [0, 0, 0];

  reset(session: Session) {
    this.spawn = session.spawn();
    this.timer = 0;
  }

  update(dt: number, session: Session | null) {
    this.el.classList.toggle("bv-hidden", !session);
    if (!session) {
      this.timer = 0;
      return;
    }
    this.arrow.style.transform = `rotate(${-session.player.yaw}rad)`;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.2;
    const origin = blockPosition(session.player.pos);
    const [x, y, z] = origin;
    const terrain = this.ground.getContext("2d")!;
    terrain.clearRect(0, 0, WIDTH, WIDTH);
    for (let cz = Math.floor((z - RADIUS) / CHUNK_SIZE); cz <= Math.floor((z + RADIUS) / CHUNK_SIZE); cz++) {
      for (let cx = Math.floor((x - RADIUS) / CHUNK_SIZE); cx <= Math.floor((x + RADIUS) / CHUNK_SIZE); cx++) {
        const chunk = session.world.chunkAt(cx, cz);
        if (!chunk) continue;
        let tile = this.tiles.get(chunk);
        if (!tile || tile.seq !== chunk.appliedSeq) {
          tile = { seq: chunk.appliedSeq, image: new ImageData(survey(chunk.blocks), CHUNK_SIZE) };
          this.tiles.set(chunk, tile);
        }
        terrain.putImageData(tile.image, cx * CHUNK_SIZE - x + RADIUS, cz * CHUNK_SIZE - z + RADIUS);
      }
    }
    const biome = session.world.generator.column(x, z).biome;
    this.title.textContent = BIOME_NAMES[biome];
    this.info.textContent = `Day ${1 + Math.floor(session.time / DAY_TICKS)} · ${clockText(session.time)}\n${x}  ${y}  ${z}`;
    const ctx = this.pins.getContext("2d")!;
    ctx.clearRect(0, 0, this.pins.width, this.pins.height);
    const rows: { text: string; color: string }[] = [];
    const mark = (name: keyof typeof COLORS, target: Marker) => {
      const pin = projectMarker(origin, target, RADIUS - 3);
      const ix = Math.round((pin.x + RADIUS) * 3) + 1, iz = Math.round((pin.z + RADIUS) * 3) + 1;
      ctx.fillStyle = "#1a1820";
      ctx.fillRect(ix - 7, iz - 7, 15, 15);
      ctx.fillStyle = COLORS[name];
      ctx.fillRect(ix - 5, iz - 5, 11, 11);
      if (!pin.outside) ctx.clearRect(ix - 2, iz - 2, 5, 5);
      const height = pin.dy ? `  ${pin.dy > 0 ? "+" : ""}${pin.dy}y` : "";
      rows.push({ text: `${name}  ${pin.distance}m${height}`, color: COLORS[name] });
    };
    mark("Spawn", session.meta.spawnPoint ?? this.spawn);
    if (session.meta.camp) mark("Camp", session.meta.camp);
    if (session.meta.lastFall) mark("Fall", session.meta.lastFall);
    const text = rows.map(row => row.text).join("");
    if (this.legend.textContent !== text) {
      this.legend.replaceChildren(...rows.map(row =>
        h("div", { style: `color:${row.color}` }, row.text)));
    }
  }
}
