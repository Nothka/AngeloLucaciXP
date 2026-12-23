import type { Habitat, Voice } from "./habitat";
import type { SoundKind } from "../world/blocks";
import { cue, impact, RATE, type Action, type Cue } from "./foley";
import { HEARING_RANGE, spatialize, type Listener } from "./spatial";
import { SampleBank } from "./samples";

export type MobSound = "idle" | "hurt" | "death" | "eat" | "plop" | "step" | "graze" | "milk" | "scream" | "teleport";

/** Keep voices recognizable between calls, with a higher register for young animals. */
export const mobPitch = (baby: boolean, rand: () => number = Math.random) => (baby ? 1.3 : 0.8) + (rand() + rand()) * 0.2;

const BLOCK_VOLUME: Record<Action, number> = {
  step: 0.32, land: 0.63, dig: 0.44, place: 0.72, break: 0.84,
};

/** Pentatonic scale degrees (semitones) for the generative ambient music. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

/** Mix recorded voices, rendered foley, environmental effects and generative music. */
export class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private impacts = new Map<string, { takes: AudioBuffer[]; last: number }>();
  private cues = new Map<Cue, AudioBuffer>();
  private leftFoot = false;
  private lastCraft = -Infinity;
  private lastPickup = -Infinity;
  private lastOrb = -Infinity;
  private orbNote = 0;
  private sfx!: GainNode;
  private music!: GainNode;
  private ambience!: GainNode;
  private wind: { source: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  private voice?: Voice;
  private calls?: GainNode;
  private nextCall = 0;
  private audibleWorld = false;
  private reverb!: ConvolverNode;
  private noise!: AudioBuffer;
  private musicTimer: number | null = null;
  private volumes = { master: 0.8, music: 0.5, ambience: 0.65 };
  private musicEnabled = false;
  /** Where the ears are: the player's eye and camera yaw, updated every frame. */
  private listener: Listener = { x: 0, y: 0, z: 0, yaw: 0 };
  /** Recorded animal and monster voices; synthesised ones stand in until (or unless) they load. */
  readonly samples = new SampleBank();

  /** Must be called from a user gesture before anything is audible. */
  unlock() {
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.connect(ctx.destination);
      this.sfx = ctx.createGain();
      // Tame stacked explosions and nearby mobs without compressing quiet footsteps.
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 6;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.14;
      this.sfx.connect(limiter).connect(this.master);
      this.ambience = ctx.createGain();
      this.ambience.gain.value = 0;
      this.ambience.connect(this.master);
      this.music = ctx.createGain();
      this.reverb = ctx.createConvolver();
      this.reverb.buffer = this.impulse(3.2);
      this.music.connect(this.reverb);
      this.reverb.connect(this.master);
      const dry = ctx.createGain();
      dry.gain.value = 0.35;
      this.music.connect(dry);
      dry.connect(this.master);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.applyVolumes();
      // Discard any temporary synthetic takes rendered before recordings arrived.
      void this.samples.load(ctx).then(() => this.impacts.clear());
      if (this.musicEnabled) this.scheduleMusic(4);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setVolumes(master: number, music: number, ambience: number) {
    this.volumes = { master: master / 100, music: music / 100, ambience: ambience / 100 };
    this.applyVolumes();
  }

  private applyVolumes() {
    if (!this.ctx) return;
    this.master.gain.value = this.volumes.master;
    this.music.gain.value = this.volumes.music * 0.32;
    this.ambience.gain.setTargetAtTime(this.audibleWorld ? this.volumes.ambience : 0, this.ctx.currentTime, 0.06);
  }

  private impulse(seconds: number) {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    return buf;
  }

  setListener(x: number, y: number, z: number, yaw: number) {
    this.listener.x = x;
    this.listener.y = y;
    this.listener.z = z;
    this.listener.yaw = yaw;
  }

  /**
   * A gain node feeding a stereo panner for a sound at (x, y, z), already
   * scaled for distance; null when it is out of earshot (16 blocks).
   */
  private placed(x: number, y: number, z: number, loudness = 1): GainNode | null {
    if (!this.ctx) return null;
    const at = spatialize(this.listener, x, y, z);
    if (!at || at.volume * loudness < 0.01) return null;
    const out = this.ctx.createGain();
    out.gain.value = at.volume * loudness;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = at.pan;
    out.connect(panner);
    panner.connect(this.sfx);
    return out;
  }

  /** A block sound at a world position: silent past 16 blocks, louder nearer, panned by direction. */
  blockAt(kind: SoundKind, action: Action, x: number, y: number, z: number, pitch = 1) {
    const at = spatialize(this.listener, x, y, z);
    if (at) this.block(kind, action, at.pan, at.distance, pitch);
  }

  private mono(pcm: Float32Array) {
    const buffer = this.ctx!.createBuffer(1, pcm.length, RATE);
    buffer.getChannelData(0).set(pcm);
    return buffer;
  }

  /** Build one take per hit until there are four, then avoid immediate repeats. */
  block(kind: SoundKind, action: Action, pan = 0, distance = 0, pitch = 1, gain = 1) {
    if (!this.ctx || kind === "none") return;
    const volume = BLOCK_VOLUME[action] * gain * (1 - distance / HEARING_RANGE);
    if (volume <= 0.01) return;
    const key = `${kind}/${action}`;
    let group = this.impacts.get(key);
    if (!group) {
      group = { takes: [], last: -1 };
      this.impacts.set(key, group);
    }
    const { takes } = group;
    if (takes.length < 4) {
      const pcm = impact(kind, action, name => this.samples.pick("block", name));
      group.last = takes.push(this.mono(pcm)) - 1;
    } else {
      group.last = (group.last + 1 + Math.floor(Math.random() * (takes.length - 1))) % takes.length;
    }
    this.playBuffer(takes[group.last], volume, pan, pitch * (0.95 + Math.random() * 0.1));
  }

  footstep(kind: SoundKind, sprinting: boolean, sneaking: boolean) {
    this.leftFoot = !this.leftFoot;
    this.block(kind, "step", this.leftFoot ? -0.085 : 0.085, 0,
      sprinting ? 1.07 : 1, sneaking ? 0.25 : sprinting ? 1.2 : 1);
  }

  private effect(name: Cue, volume: number, rate = 1, delay = 0, dest?: AudioNode) {
    if (!this.ctx) return;
    let buffer = this.cues.get(name);
    if (!buffer) {
      buffer = this.mono(cue(name));
      this.cues.set(name, buffer);
    }
    this.playBuffer(buffer, volume, 0, rate, dest, this.ctx.currentTime + delay);
  }

  private bells(semitones: number[], interval: number, volume: number) {
    semitones.forEach((note, i) => this.effect("chime", volume, 2 ** (note / 12), interval * i));
  }

  private tone(freq: number, length: number, gain: number, type: OscillatorType, at?: number, dest?: AudioNode, endFreq?: number) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = at ?? ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + length);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0005, t + length);
    osc.connect(g);
    g.connect(dest ?? this.sfx);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }

  slot() {
    this.effect("slot", 0.155, 0.93 + Math.random() * 0.12);
  }

  mapCue(open: boolean, camp = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(this.sfx, t, 0.14, 0.08, "bandpass", 1500);
    const notes = camp ? [-12, -5, 0] : [-17, -12];
    this.bells(open ? notes : notes.reverse(), 0.064, 0.145);
  }

  swim(submerged: boolean) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(this.sfx, t, 0.29, 0.27, "lowpass", submerged ? 420 : 1350);
    this.noiseBurst(this.sfx, t + 0.13, 0.22, 0.16, "bandpass", submerged ? 240 : 850);
  }

  pickup() {
    if (!this.ctx || this.ctx.currentTime - this.lastPickup < 0.045) return;
    this.lastPickup = this.ctx.currentTime;
    this.effect("pop", 0.41, 0.86 + Math.random() * 0.35);
  }

  click() {
    this.effect("click", 0.47);
  }

  craft() {
    // Shift-click can deliver a whole stack of recipes in a single frame.
    if (!this.ctx || this.ctx.currentTime - this.lastCraft < 0.08) return;
    this.lastCraft = this.ctx.currentTime;
    this.effect("craft", 0.46, 0.96 + Math.random() * 0.08);
  }

  achievement(challenge = false) {
    this.bells(challenge ? [-12, -5, -2, 4, 7] : [-10, -3, 2], 0.104, 0.24);
  }

  /** Plays a mono take through its own gain and panner. */
  private playBuffer(buf: AudioBuffer, volume: number, pan = 0, rate = 1, dest?: AudioNode, at?: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = volume;
    if (dest) {
      src.connect(g);
      g.connect(dest);
    } else {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      src.connect(g);
      g.connect(panner);
      panner.connect(this.sfx);
    }
    src.start(at ?? ctx.currentTime);
  }

  /** Returns false if no recording is loaded, so the caller can synthesize a fallback. */
  private recorded(folder: string, event: string, volume: number, rate: number, at?: { x: number; y: number; z: number }): boolean {
    if (!this.ctx) return false;
    const buf = this.samples.pick(folder, event);
    if (!buf) return false;
    if (at) {
      const out = this.placed(at.x, at.y, at.z, volume);
      if (out) this.playBuffer(buf, 1, 0, rate, out);
    } else {
      this.playBuffer(buf, volume, 0, rate);
    }
    return true;
  }

  /** Doors swinging open or shut. */
  door(open: boolean, x: number, y: number, z: number) {
    const out = this.placed(x, y, z);
    if (!out) return;
    this.effect("click", 0.46, open ? 0.86 : 0.62, open ? 0 : 0.22, out);
    const buf = this.samples.pick("sfx", open ? "door_open" : "door_close");
    if (buf) this.playBuffer(buf, 0.62, 0, 1.02 + Math.random() * 0.13, out);
    else this.blockAt("wood", "place", x, y, z);
  }

  /** An arrow thudding into something. */
  arrowHit(x: number, y: number, z: number) {
    if (!this.recorded("sfx", "arrow_hit", 0.7, 1.1 + Math.random() * 0.2, { x, y, z })) this.blockAt("wood", "step", x, y, z);
  }

  /** Swallowing a drink (milk). */
  drink() {
    if (!this.recorded("player", "drink", 0.5, 0.9 + Math.random() * 0.2)) this.eat();
  }

  /** A short noise burst through a filter, e.g. a crunch, hiss or click. */
  private noiseBurst(dest: AudioNode, at: number, length: number, gain: number, type: BiquadFilterType, freq: number, q = 1) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0005, at + length);
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    src.start(at, Math.random() * 0.5, length + 0.05);
  }

  /** A voiced call: an oscillator gliding through `freqs`, shaped by a formant filter and optional vibrato. */
  private call(dest: AudioNode, at: number, length: number, gain: number, type: OscillatorType, freqs: number[], formant: number, vibrato = 0) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqs[0], at);
    freqs.slice(1).forEach((f, i) => osc.frequency.exponentialRampToValueAtTime(f, at + (length * (i + 1)) / (freqs.length - 1)));
    if (vibrato) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 7;
      const depth = ctx.createGain();
      depth.gain.value = vibrato;
      lfo.connect(depth);
      depth.connect(osc.frequency);
      lfo.start(at);
      lfo.stop(at + length + 0.05);
    }
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = formant;
    f.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + Math.min(0.06, length * 0.2));
    g.gain.setValueAtTime(gain, at + length * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0005, at + length);
    osc.connect(f);
    f.connect(g);
    g.connect(dest);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }

  /**
   * A mob's voice at its position. Babies speak higher; hurt sounds are
   * sharp and high, death sounds longer and falling.
   */
  mobSound(type: string, sound: MobSound, x: number, y: number, z: number, baby = false) {
    if (sound === "step") {
      // Bony clacks and skittering legs on top of the ground's own footstep sound.
      if (type !== "skeleton" && type !== "spider" && type !== "chicken") return;
      const out = this.placed(x, y, z, 0.5);
      if (!out) return;
      const t = this.ctx!.currentTime;
      if (type === "skeleton") for (let i = 0; i < 2; i++) this.noiseBurst(out, t + i * 0.04, 0.025, 0.35, "highpass", 2800);
      else if (type === "spider") for (let i = 0; i < 3; i++) this.noiseBurst(out, t + i * 0.035, 0.02, 0.25, "bandpass", 2200);
      else this.noiseBurst(out, t, 0.03, 0.2, "bandpass", 1800);
      return;
    }
    const out = this.placed(x, y, z);
    if (!out) return;
    const t = this.ctx!.currentTime + 0.01;
    const k = mobPitch(baby);
    // Give idle calls room behind player actions. Distinguish borrowed hurt and death takes.
    if (sound === "idle" || sound === "hurt" || sound === "death" || sound === "plop") {
      const buf = this.samples.pick(type, sound);
      if (buf) {
        const src = this.ctx!.createBufferSource();
        src.buffer = buf;
        const pitch = k * (sound === "hurt" ? 1.09 : sound === "death" ? 0.95 : 1);
        src.playbackRate.setValueAtTime(pitch, t);
        if (sound === "death") {
          src.playbackRate.exponentialRampToValueAtTime(pitch * 0.7, t + buf.duration / pitch);
        }
        out.gain.value *= sound === "idle" ? 0.45 : 0.72;
        src.connect(out);
        src.start(t);
        return;
      }
    }
    if (sound === "graze") return; // played as the grass block's break sound
    if (sound === "milk") {
      for (let i = 0; i < 2; i++) this.noiseBurst(out, t + i * 0.18, 0.14, 0.4, "lowpass", 900);
      this.call(out, t, 0.3, 0.2, "sine", [520, 380], 600);
      return;
    }
    if (sound === "eat") {
      for (let i = 0; i < 3; i++) {
        const bite = this.samples.pick("player", "eat");
        if (bite) this.playBuffer(bite, 0.34, 0, k * (1.05 + Math.random() * 0.22), out, t + i * 0.17);
        else this.noiseBurst(out, t + i * 0.16, 0.09, 0.35, "bandpass", 1100, 0.9);
      }
      return;
    }
    if (sound === "plop") {
      this.call(out, t, 0.14, 0.6, "sine", [320 * k, 90 * k], 300);
      this.noiseBurst(out, t, 0.06, 0.25, "lowpass", 700);
      return;
    }
    const hurt = sound === "hurt";
    const death = sound === "death";
    const len = (base: number) => base * (death ? 1.6 : 1);
    switch (type) {
      case "cow":
        if (hurt || death) this.call(out, t, len(0.35), 0.5, "sawtooth", [210 * k, 150 * k, death ? 90 * k : 140 * k], 650);
        else this.call(out, t, 1.1, 0.42, "sawtooth", [100 * k, 112 * k, 92 * k], 420, 2);
        break;
      case "pig":
        if (hurt || death) this.call(out, t, len(0.32), 0.42, "sawtooth", [620 * k, 900 * k, death ? 380 * k : 560 * k], 1400);
        else for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) this.call(out, t + i * 0.2, 0.12, 0.42, "square", [170 * k, 120 * k], 700);
        break;
      case "sheep":
        this.call(out, t, hurt ? 0.25 : death ? 0.6 : 0.75, 0.42, "sawtooth", hurt || death ? [420 * k, 330 * k] : [290 * k, 300 * k, 270 * k], 950, hurt ? 0 : 16 * k);
        break;
      case "chicken":
        if (hurt || death) this.call(out, t, len(0.16), 0.4, "triangle", [1400 * k, 900 * k], 1600);
        else for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) this.call(out, t + i * 0.11, 0.06, 0.35, "triangle", [720 * k, 1150 * k], 1100);
        break;
      case "zombie":
        this.call(out, t, hurt ? 0.3 : death ? 0.9 : 1.2, 0.48, "sawtooth", hurt ? [150, 110] : [82, 70, death ? 45 : 64], 380, 3);
        this.noiseBurst(out, t, hurt ? 0.25 : 0.8, 0.12, "lowpass", 500);
        break;
      case "skeleton":
        for (let i = 0; i < (hurt ? 3 : 6); i++) this.noiseBurst(out, t + i * 0.045, 0.03, 0.45, "highpass", 2600 + Math.random() * 1500);
        if (hurt || death) this.call(out, t, len(0.2), 0.2, "square", [500, 300], 900);
        break;
      case "enderman":
        if (sound === "teleport") {
          // The "vwoop": a quick swoop down, then back up.
          this.call(out, t, 0.32, 0.4, "sine", [900, 240, 520], 700, 30);
          this.noiseBurst(out, t, 0.25, 0.15, "bandpass", 1200, 2);
        } else if (sound === "scream") {
          this.call(out, t, 1.1, 0.4, "sawtooth", [380, 520, 300, 460], 1500, 40);
          this.noiseBurst(out, t, 1, 0.22, "bandpass", 2400, 1.5);
        } else if (hurt || death) {
          this.call(out, t, len(0.4), 0.42, "sawtooth", [420, 260, death ? 120 : 220], 1100, 25);
        } else {
          // Idle: low, warbling, backwards-sounding murmurs.
          this.call(out, t, 0.9, 0.32, "triangle", [140, 190, 120, 170], 500, 18);
        }
        break;
      case "spider":
        this.noiseBurst(out, t, hurt ? 0.18 : death ? 0.5 : 0.55, 0.38, "highpass", 3200, 0.7);
        for (let i = 0; i < 3; i++) this.noiseBurst(out, t + 0.08 + i * 0.07, 0.03, 0.3, "bandpass", 1800);
        break;
      default:
        this.call(out, t, 0.25, 0.35, "sawtooth", [300 * k, 200 * k], 800);
    }
  }

  /** A sound at a world position heard up to `range` blocks away (louder things carry further). */
  private far(x: number, y: number, z: number, range: number, loudness = 1): GainNode | null {
    if (!this.ctx) return null;
    const at = spatialize(this.listener, x, y, z, range);
    if (!at) return null;
    const out = this.ctx.createGain();
    out.gain.value = at.volume * loudness;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = at.pan;
    out.connect(panner);
    panner.connect(this.sfx);
    return out;
  }

  /** An explosion: a crack and a low, rolling boom, heard from far off. */
  explosion(x: number, y: number, z: number) {
    const out = this.far(x, y, z, 64, 1.2);
    if (!out) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.01;
    this.noiseBurst(out, t, 0.25, 1, "lowpass", 2500);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(700, t);
    lp.frequency.exponentialRampToValueAtTime(60, t + 1.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1.2, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 2);
    src.connect(lp);
    lp.connect(g);
    g.connect(out);
    src.start(t);
    src.stop(t + 2.1);
    this.tone(55 + Math.random() * 15, 0.9, 0.5, "sine", t, out, 30);
  }

  /** A lit fuse hissing. */
  fuse(x: number, y: number, z: number) {
    const out = this.placed(x, y, z);
    if (!out) return;
    this.noiseBurst(out, this.ctx!.currentTime + 0.01, 0.9, 0.35, "highpass", 4000, 0.6);
  }

  /** Flint striking steel. */
  strike(x: number, y: number, z: number) {
    const out = this.placed(x, y, z, 0.8);
    if (!out) return;
    const t = this.ctx!.currentTime + 0.01;
    this.noiseBurst(out, t, 0.05, 0.6, "highpass", 3500);
    this.noiseBurst(out, t + 0.06, 0.08, 0.4, "bandpass", 5000, 2);
  }

  /** Fire crackling now and then. */
  crackle(x: number, y: number, z: number) {
    const out = this.placed(x, y, z, 0.6);
    if (!out) return;
    const t = this.ctx!.currentTime + 0.01;
    for (let i = 0; i < 3 + Math.floor(Math.random() * 4); i++) this.noiseBurst(out, t + Math.random() * 0.5, 0.015 + Math.random() * 0.02, 0.5, "bandpass", 1500 + Math.random() * 2500, 1.5);
    this.noiseBurst(out, t, 0.6, 0.08, "lowpass", 400);
  }

  /** Fire going out (punched, or doused). */
  fizz(x: number, y: number, z: number) {
    const out = this.placed(x, y, z, 0.5);
    if (out) this.noiseBurst(out, this.ctx!.currentTime + 0.01, 0.45, 0.5, "highpass", 2500, 0.8);
  }

  /** A bow twang; at a position for other archers, or right at the player when omitted. */
  bowShot(at?: { x: number; y: number; z: number }, pitch = 1) {
    if (!this.ctx) return;
    const out = at ? this.placed(at.x, at.y, at.z) : this.sfx;
    if (!out) return;
    this.tone(335 * pitch, 0.18, 0.093, "triangle", undefined, out, 130 * pitch);
    const buf = this.samples.pick("sfx", "bow");
    if (buf) return this.playBuffer(buf, 0.58, 0, pitch * (0.9 + Math.random() * 0.2), out);
    if (at) this.blockAt("cloth", "step", at.x, at.y, at.z);
    else this.block("cloth", "step");
  }

  xpOrb() {
    if (!this.ctx) return;
    const gap = this.ctx.currentTime - this.lastOrb;
    if (gap < 0.055) return;
    this.lastOrb = this.ctx.currentTime;
    const notes = [-3, 0, 4, 7, 9, 12];
    this.orbNote = gap > 0.85 ? 0 : (this.orbNote + 1) % notes.length;
    this.effect("chime", 0.22, 2 ** (notes[this.orbNote] / 12));
  }

  levelUp() {
    this.bells([-8, -3, 0, 4, 9], 0.086, 0.27);
  }

  hurt() {
    this.effect("hurt", 0.82, 0.95 + Math.random() * 0.1);
    this.recorded("player", "hurt", 0.38, 0.92 + Math.random() * 0.14);
  }

  eat() {
    if (this.recorded("player", "eat", 0.4, 0.93 + Math.random() * 0.23)) return;
    this.block("grass", "dig");
    this.block("sand", "step");
  }

  burp() {
    if (this.recorded("player", "burp", 0.5, 0.9 + Math.random() * 0.1)) return;
    this.tone(150, 0.3, 0.16, "sawtooth", undefined, undefined, 80);
  }

  /** Water sloshing; at a position when given (buckets, fishing), otherwise around the player. */
  splash(at?: { x: number; y: number; z: number }) {
    if (!this.ctx) return;
    const out = at ? this.placed(at.x, at.y, at.z) : this.sfx;
    if (!out) return;
    const buf = this.samples.pick("sfx", "splash");
    if (buf) this.playBuffer(buf, 0.52, 0, 0.94 + Math.random() * 0.18, out);
    else this.noiseBurst(out, this.ctx.currentTime, 0.43, 0.47, "lowpass", 2100);
    for (let i = 0; i < 5; i++) {
      this.effect("pop", 0.12 - 0.016 * i, 0.37 + Math.random() * 0.56, 0.025 + i * 0.067, out);
    }
  }

  piston(extend: boolean, x: number, y: number, z: number) {
    const out = this.placed(x, y, z);
    if (!out) return;
    this.effect("click", 0.46, extend ? 0.78 : 0.65, 0, out);
    this.noiseBurst(out, this.ctx!.currentTime, 0.23, 0.38, "bandpass", extend ? 1150 : 780);
    this.effect("craft", 0.52, extend ? 0.68 : 0.55, 0.067, out);
  }

  /** Lever, button and door clicks. */
  switchClick(on: boolean, x: number, y: number, z: number) {
    const out = this.placed(x, y, z);
    if (out) this.effect("click", 0.6, on ? 0.78 : 0.59, 0, out);
  }

  /** Bobber hitting the water, or a fish taking the bait (louder). */
  bobber(bite: boolean, x: number, y: number, z: number) {
    const out = this.placed(x, y, z);
    if (!out) return;
    this.effect("pop", bite ? 0.57 : 0.32, bite ? 0.53 : 0.76, 0, out);
    const buf = this.samples.pick("sfx", "splash");
    if (buf) this.playBuffer(buf, bite ? 0.4 : 0.21, 0, bite ? 1.27 : 1.64, out);
  }

  /** Fade environmental audio out on pause without muting menu clicks. */
  setWorldAudible(active: boolean) {
    if (active === this.audibleWorld) return;
    this.audibleWorld = active;
    this.applyVolumes();
  }

  stopEnvironment() {
    this.setWorldAudible(false);
    this.setRain(0);
    if (this.wind && this.ctx) this.wind.source.stop(this.ctx.currentTime + 0.4);
    this.wind = null;
    this.voice = undefined;
    if (this.ctx) this.calls?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
    this.calls = undefined;
  }

  environment(scene: Habitat) {
    if (!this.ctx || !this.audibleWorld || this.volumes.ambience === 0) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    if (!this.wind) {
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = scene.cutoff;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(this.ambience);
      source.start();
      this.wind = { source, filter, gain };
    }
    const swell = 0.79 + 0.14 * Math.sin(t * 0.85) + 0.07 * Math.cos(t * 2.2);
    this.wind.filter.frequency.setTargetAtTime(scene.cutoff * swell, t, 0.35);
    this.wind.gain.gain.setTargetAtTime(scene.wind * swell, t, 0.35);

    // Fade ongoing calls and surf as the listener dives or moves under cover.
    if (!this.calls || scene.voice !== this.voice) {
      this.calls?.gain.setTargetAtTime(0, t, 0.12);
      this.calls = ctx.createGain();
      this.calls.connect(this.ambience);
      this.voice = scene.voice;
      this.nextCall = t + 0.5 + Math.random();
    }
    this.calls.gain.setTargetAtTime(scene.volume, t, 0.15);
    if (t < this.nextCall || scene.volume < 0.05) return;
    const out = ctx.createStereoPanner();
    out.pan.value = (Math.random() - 0.5) * 1.5;
    out.connect(this.calls);
    const pitch = 0.88 + Math.random() * 0.24;
    switch (scene.voice) {
      case "bird":
        for (const [delay, from, to] of [[0, 1700, 2650], [0.14, 2350, 1540], [0.36, 1850, 2460]]) {
          this.tone(from * pitch, 0.12, 0.025, "sine", t + delay, out, to * pitch);
        }
        this.nextCall = t + 4 + Math.random() * 7;
        break;
      case "cricket":
        for (let i = 0; i < 6; i++) {
          this.tone(3380 * pitch, 0.043, 0.012, "sine", t + Math.floor(i / 3) * 0.35 + i * 0.066, out, 3580 * pitch);
        }
        this.nextCall = t + 2 + Math.random() * 3;
        break;
      case "bubble":
        for (let i = 0; i < 4; i++) {
          const f = pitch * (220 + Math.random() * 260);
          this.tone(f, 0.09, 0.04, "sine", t + i * 0.1, out, f * 2);
        }
        this.nextCall = t + 1.7 + Math.random() * 2;
        break;
      case "drip":
        this.tone(660 * pitch, 0.16, 0.048, "sine", t, out, 1480 * pitch);
        this.tone(690 * pitch, 0.48, 0.014, "sine", t + 0.15, out, 1270 * pitch);
        this.nextCall = t + 3 + Math.random() * 5;
        break;
      case "surf":
      case "breeze": {
        const surf = scene.voice === "surf";
        const source = ctx.createBufferSource();
        source.buffer = this.noise;
        source.loop = true;
        source.playbackRate.value = pitch;
        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.Q.value = surf ? 0.6 : 3.5;
        filter.frequency.setValueAtTime(surf ? 410 : 260, t);
        filter.frequency.linearRampToValueAtTime(surf ? 1370 : 510, t + 1.6);
        filter.frequency.linearRampToValueAtTime(360, t + 4);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(surf ? 0.095 : 0.082, t + 1.45);
        env.gain.linearRampToValueAtTime(0, t + 4);
        source.connect(filter).connect(env).connect(out);
        source.start();
        source.stop(t + 4.1);
        this.nextCall = t + (surf ? 4 : 7) + Math.random() * 3;
        break;
      }
    }
  }

  private rainNodes: { src: AudioBufferSourceNode; gain: GainNode; lp: BiquadFilterNode } | null = null;

  /** Steady hiss of rain at `level` 0..1 (0 stops it). Muffled under a roof via `muffle`. */
  setRain(level: number, muffle = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    if (level <= 0.01) {
      if (this.rainNodes) {
        const r = this.rainNodes;
        r.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
        r.src.stop(ctx.currentTime + 1.5);
        this.rainNodes = null;
      }
      return;
    }
    if (!this.rainNodes) {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 900;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 5200;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(hp);
      hp.connect(lp);
      lp.connect(gain);
      gain.connect(this.ambience);
      src.start();
      this.rainNodes = { src, gain, lp };
    }
    // Through a roof the patter loses its top end as well as some volume.
    this.rainNodes.lp.frequency.setTargetAtTime(5200 - muffle * 4000, ctx.currentTime, 0.4);
    this.rainNodes.gain.gain.setTargetAtTime(level * 0.16 * (1 - muffle * 0.7), ctx.currentTime, 0.4);
  }

  /** Rolling thunder; `distance` 0..1 makes it quieter and duller. */
  thunder(distance = 0.5) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.05;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(900 - distance * 600, t);
    lp.frequency.exponentialRampToValueAtTime(120, t + 3.5);
    const g = ctx.createGain();
    const peak = 0.9 * (1 - distance * 0.6);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.04);
    g.gain.exponentialRampToValueAtTime(peak * 0.35, t + 0.6);
    g.gain.linearRampToValueAtTime(peak * 0.5, t + 1.1);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 4.2);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.ambience);
    src.start(t);
    src.stop(t + 4.4);
  }

  /* ------------------------------------------------------------------ music */

  setMusicEnabled(on: boolean) {
    this.musicEnabled = on;
    if (!on) {
      if (this.musicTimer !== null) clearTimeout(this.musicTimer);
      this.musicTimer = null;
    } else if (this.ctx && this.musicTimer === null) {
      this.scheduleMusic(3);
    }
  }

  private scheduleMusic(delaySeconds: number) {
    if (this.musicTimer !== null) clearTimeout(this.musicTimer);
    this.musicTimer = window.setTimeout(() => {
      this.musicTimer = null;
      if (!this.musicEnabled) return;
      const length = this.playPiece();
      this.scheduleMusic(length + 40 + Math.random() * 80);
    }, delaySeconds * 1000);
  }

  /** Plays one short generative phrase; returns its length in seconds. */
  private playPiece(): number {
    if (!this.ctx) return 0;
    const ctx = this.ctx;
    const roots = [48, 50, 53, 55, 57];
    const root = roots[Math.floor(Math.random() * roots.length)];
    let t = ctx.currentTime + 0.2;
    const notes = 14 + Math.floor(Math.random() * 10);
    let degree = Math.floor(Math.random() * 5);
    for (let i = 0; i < notes; i++) {
      degree = Math.max(0, Math.min(SCALE.length - 1, degree + Math.floor(Math.random() * 5) - 2));
      const midi = root + SCALE[degree] + 12;
      this.pianoNote(midi, t, 0.9 + Math.random() * 0.4);
      if (Math.random() < 0.3) this.pianoNote(midi - 12, t, 0.6);
      if (i % 4 === 0) this.pianoNote(root, t, 0.5);
      t += [0.9, 1.2, 1.8, 2.4][Math.floor(Math.random() * 4)];
    }
    return t - ctx.currentTime + 4;
  }

  private pianoNote(midi: number, at: number, velocity: number) {
    const ctx = this.ctx!;
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.22 * velocity, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.06 * velocity, at + 0.6);
    g.gain.exponentialRampToValueAtTime(0.0005, at + 3.6);
    g.connect(this.music);
    for (const [mult, type, level] of [[1, "triangle", 1], [2, "sine", 0.35], [3, "sine", 0.12]] as [number, OscillatorType, number][]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = f * mult * (1 + (Math.random() - 0.5) * 0.002);
      const og = ctx.createGain();
      og.gain.value = level;
      osc.connect(og);
      og.connect(g);
      osc.start(at);
      osc.stop(at + 3.7);
    }
  }
}
