import * as THREE from "three";
import { FIRE_FRAMES, fireTexture } from "../entities/mobModels";

const MAX = 1024;
/** Fire blocks farther than this are not drawn. */
export const FIRE_DRAW_RANGE = 64;

/** Four upright sheets of flame in a # pattern filling one block cell (origin at the cell corner). */
function fireBlockGeometry() {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const sheet = (ax: number, az: number, bx: number, bz: number) => {
    const base = pos.length / 3;
    pos.push(ax, 0, az, bx, 0, bz, bx, 1, bz, ax, 1, az);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (const t of [0.25, 0.75]) {
    sheet(0, t, 1, t);
    sheet(t, 0, t, 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

/**
 * Burning blocks: every fire cell nearby is one instance of the same
 * animated flame sheets. Mirroring and turning each one keeps a field of
 * fire from flickering in step.
 */
export class FireRenderer {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh;
  private tex = fireTexture();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);
  private s = new THREE.Vector3();
  private p = new THREE.Vector3();

  constructor() {
    this.mesh = new THREE.InstancedMesh(
      fireBlockGeometry(),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, alphaTest: 0.1, depthWrite: false, side: THREE.DoubleSide }),
      MAX,
    );
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.group.add(this.mesh);
  }

  update(time: number, eye: THREE.Vector3, fires: Iterable<[number, number, number]>) {
    let n = 0;
    const r2 = FIRE_DRAW_RANGE * FIRE_DRAW_RANGE;
    for (const [x, y, z] of fires) {
      if (n >= MAX) break;
      if ((x + 0.5 - eye.x) ** 2 + (y - eye.y) ** 2 + (z + 0.5 - eye.z) ** 2 > r2) continue;
      // A fixed per-cell variation: which way it faces, and whether it is mirrored.
      const h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0;
      const turn = (h & 3) * (Math.PI / 2);
      const flip = h & 4 ? -1 : 1;
      this.q.setFromAxisAngle(this.up, turn);
      this.s.set(flip, 1.15, 1);
      // compose() scales, then turns: keep the sheets' centre on the cell's centre.
      this.p.set(0.5, 0, 0.5).multiply(this.s).applyQuaternion(this.q);
      this.m.compose(new THREE.Vector3(x + 0.5 - this.p.x, y, z + 0.5 - this.p.z), this.q, this.s);
      this.mesh.setMatrixAt(n++, this.m);
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.tex.offset.y = (Math.floor(time * 12) % FIRE_FRAMES) / FIRE_FRAMES;
  }
}
