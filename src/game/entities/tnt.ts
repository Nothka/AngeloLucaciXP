import * as THREE from "three";
import { blockItemGeometry } from "../render/itemMeshes";
import { B } from "../world/blocks";
import { sweepAxis, type Body, type SolidAt } from "./physics";

/** Seconds a TNT block burns before it blows: 4 when lit, 0.5 to 1.5 when another blast sets it off. */
export const FUSE_SECONDS = 4;
export const chainFuse = (rand: () => number = Math.random) => (10 + Math.floor(rand() * 21)) / 20;

interface Primed extends Body {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
}

const flashMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
const flashGeometry = new THREE.BoxGeometry(1.002, 1.002, 1.002).translate(0.5, 0.5, 0.5);

/**
 * Lit TNT: hops up a little, falls like any block, flashes white every half
 * second and swells just before it explodes.
 */
export class TntManager {
  readonly group = new THREE.Group();
  private list: Primed[] = [];
  /** Guests only show the host's TNT; the host's world decides when and where it blows. */
  visualOnly = false;

  constructor(
    private entityMaterial: () => THREE.ShaderMaterial,
    private lightAt: (x: number, y: number, z: number) => number,
    /** The fuse ran out at this point (the TNT's centre). */
    private onExplode: (x: number, y: number, z: number) => void,
  ) {}

  get count() {
    return this.list.length;
  }

  /** Lights a TNT block that stood at cell (x, y, z) (the block itself is already gone). */
  prime(x: number, y: number, z: number, fuse = FUSE_SECONDS, vel?: THREE.Vector3) {
    const a = Math.random() * Math.PI * 2;
    const v = vel ?? new THREE.Vector3(Math.sin(a) * 0.4, 4, Math.cos(a) * 0.4);
    return this.add(new THREE.Vector3(x + 0.5, y, z + 0.5), v, fuse);
  }

  /** A primed TNT at a feet position, moving at `vel` blocks per second. */
  add(pos: THREE.Vector3, vel: THREE.Vector3, fuse: number) {
    const material = this.entityMaterial();
    const mesh = new THREE.Mesh(blockItemGeometry(B.TNT), material);
    mesh.frustumCulled = false;
    mesh.add(new THREE.Mesh(flashGeometry, flashMaterial));
    this.group.add(mesh);
    const t: Primed = { pos: pos.clone(), vel: vel.clone(), fuse, mesh, material, half: 0.49, height: 0.98, onGround: false, horizontalCollision: false };
    this.list.push(t);
    this.place(t);
    return t;
  }

  /** Every lit TNT within `radius` of a point, for blasts to throw about. */
  *near(x: number, y: number, z: number, radius: number): Generator<Primed> {
    for (const t of this.list) if (t.pos.distanceToSquared(new THREE.Vector3(x, y, z)) < radius * radius) yield t;
  }

  /** Guests: the host says one blew up here; drop our copy of it. */
  removeNear(x: number, y: number, z: number) {
    let best: Primed | null = null;
    let bestD = 9;
    for (const t of this.list) {
      const d = (t.pos.x - x) ** 2 + (t.pos.y - y) ** 2 + (t.pos.z - z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    if (best) this.remove(best);
  }

  update(dt: number, solidAt: SolidAt) {
    for (const t of [...this.list]) {
      t.fuse -= dt;
      if (t.fuse <= 0) {
        this.remove(t);
        if (!this.visualOnly) this.onExplode(t.pos.x, t.pos.y + 0.06125, t.pos.z);
        continue;
      }
      // 0.04 blocks per tick squared of gravity and 2% drag per tick, as in the classic game.
      t.vel.y -= 16 * dt;
      const drag = Math.pow(0.98, dt * 20);
      t.vel.multiplyScalar(drag);
      t.onGround = false;
      t.horizontalCollision = false;
      sweepAxis(t, 1, t.vel.y * dt, solidAt);
      sweepAxis(t, 0, t.vel.x * dt, solidAt);
      sweepAxis(t, 2, t.vel.z * dt, solidAt);
      if (t.onGround) {
        const friction = Math.pow(0.7, dt * 20);
        t.vel.x *= friction;
        t.vel.z *= friction;
      }
      if (t.pos.y < -64) {
        this.remove(t);
        continue;
      }
      this.place(t);
    }
  }

  private place(t: Primed) {
    // Swells by up to 30% over the last half second.
    const s = 1 + Math.max(0, 1 - t.fuse / 0.5) * 0.3;
    t.mesh.scale.setScalar(s);
    t.mesh.position.set(t.pos.x - s / 2, t.pos.y - (s - 1) / 2, t.pos.z - s / 2);
    t.mesh.children[0].visible = Math.floor(t.fuse * 2) % 2 === 1;
    const light = this.lightAt(Math.floor(t.pos.x), Math.floor(t.pos.y + 0.5), Math.floor(t.pos.z));
    (t.material.uniforms.u_lightOverride.value as THREE.Vector2).set((light >> 4) / 15, (light & 15) / 15);
  }

  private remove(t: Primed) {
    this.group.remove(t.mesh);
    t.material.dispose();
    this.list.splice(this.list.indexOf(t), 1);
  }

  clear() {
    for (const t of [...this.list]) this.remove(t);
  }
}
