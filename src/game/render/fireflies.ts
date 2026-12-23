import * as THREE from "three";
import { hash2 } from "../noise";
import { B, IS_SOLID, isWater } from "../world/blocks";
import type { World } from "../world/world";

const RANGE = 6;
const CELLS = (2 * RANGE + 1) ** 2;

/** Seeded glades of tiny, independently blinking lights. No entities or network state. */
export class Fireflies {
  private positions = new THREE.BufferAttribute(new Float32Array(CELLS * 3), 3);
  private phases = new THREE.BufferAttribute(new Float32Array(CELLS), 1);
  private geometry = new THREE.BufferGeometry();
  private material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { seconds: { value: 0 }, intensity: { value: 0 } },
    vertexShader: `
      attribute float phase;
      uniform float seconds;
      uniform float intensity;
      varying float glow;
      void main() {
        float t = seconds * (0.65 + 0.02 * phase) + phase;
        vec3 drift = vec3(sin(t), 0.42 * cos(t * 1.7), cos(t * 0.79)) * 0.72;
        vec4 mv = modelViewMatrix * vec4(position + drift, 1.);
        float d = length(mv.xyz);
        float pulse = smoothstep(-0.8, 0.8, sin(t * 2.3 + phase));
        glow = intensity * pulse * smoothstep(0.55, 2., d) * (1. - smoothstep(13., 18., d));
        gl_PointSize = clamp(185. / max(1., d), 9., 42.);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float glow;
      void main() {
        vec2 p = abs(gl_PointCoord - 0.5);
        float halo = 0.6 * pow(max(0., 1. - length(p) * 2.), 2.);
        float core = 1. - step(0.095, max(p.x, p.y));
        gl_FragColor = vec4(0.89, 1., 0.29, (core + halo) * glow);
      }`,
  });
  readonly points = new THREE.Points(this.geometry, this.material);
  private refresh = 0;

  constructor() {
    this.geometry.setAttribute("position", this.positions);
    this.geometry.setAttribute("phase", this.phases);
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  update(dt: number, world: World, eye: THREE.Vector3, intensity: number) {
    const u = this.material.uniforms;
    u.seconds.value += dt;
    u.intensity.value += (intensity - u.intensity.value) * (1 - Math.exp(-dt * 3));
    this.points.visible = u.intensity.value > 0.02;
    this.refresh -= dt;
    if (!this.points.visible || this.refresh > 0) return;
    this.refresh = 0.65;
    let count = 0;
    const cx = Math.floor(eye.x / 3), cz = Math.floor(eye.z / 3);
    for (let a = cx - RANGE; a <= cx + RANGE; a++) for (let b = cz - RANGE; b <= cz + RANGE; b++) {
      const phase = hash2(world.seed, a, b);
      if (phase < 0.23) continue;
      const x = a * 3 + Math.floor(hash2(world.seed + 1, a, b) * 3);
      const z = b * 3 + Math.floor(hash2(world.seed + 2, a, b) * 3);
      const top = Math.floor(eye.y) + 4;
      for (let y = top; y >= top - 12; y--) {
        const id = world.getBlock(x, y, z);
        if (id === B.GRASS && (world.getLight(x, y + 1, z) >> 4) >= 9) {
          this.positions.setXYZ(count, x + 0.5, y + 1.6 + phase, z + 0.5);
          this.phases.setX(count++, phase * 25);
          break;
        }
        if (IS_SOLID[id] || isWater(id)) break;
      }
    }
    this.geometry.setDrawRange(0, count);
    this.positions.needsUpdate = this.phases.needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
