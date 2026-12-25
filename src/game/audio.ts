/** All audio is synthesised with the Web Audio API: original, royalty-free and no external files. */
const NOTE = (semi: number): number => 261.63 * Math.pow(2, semi / 12);

// C - Am - F - G lullaby loop (semitones above C4)
const CHORDS: number[][] = [
  [0, 4, 7, 12],
  [-3, 0, 4, 9],
  [-7, 0, 5, 9],
  [-5, -1, 2, 7],
];
const MELODY: number[][] = [
  [16, 14, 12, 14],
  [12, 11, 9, 12],
  [12, 14, 16, 17],
  [14, 11, 14, 7],
];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private music!: GainNode;
  private amb!: GainNode;
  private ambFilter!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private engine: { osc: OscillatorNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  private nextNote = 0;
  private step = 0;
  private chirpTimer = 2;
  private birds = 0;
  private night = 0;
  private cricketTimer = 1;
  private playful = false;
  private musicOn = true;
  private duck = 1;
  private ambSources: AudioScheduledSourceNode[] = [];

  /** Must be called from a user gesture. */
  start(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const Ctor: typeof AudioContext | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.gain.value = 0.5;
    this.music.connect(this.master);
    this.amb = ctx.createGain();
    this.amb.gain.value = 0.35;
    this.ambFilter = ctx.createBiquadFilter();
    this.ambFilter.type = 'lowpass';
    this.ambFilter.frequency.value = 900;
    this.ambFilter.connect(this.amb);
    this.amb.connect(this.master);

    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02; // brown-ish noise
      data[i] = last * 3.5;
    }
    // Ambient street hush
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const g = ctx.createGain();
    g.gain.value = 0.25;
    src.connect(g).connect(this.ambFilter);
    src.start();
    this.ambSources.push(src);
    this.nextNote = ctx.currentTime + 0.2;
  }

  dispose(): void {
    this.stopEngine();
    for (const s of this.ambSources) {
      try {
        s.stop();
      } catch {
        // already stopped
      }
    }
    this.ambSources = [];
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    if (this.ctx) this.music.gain.setTargetAtTime(on ? 0.5 * this.duck : 0, this.ctx.currentTime, 0.1);
  }

  setSfx(on: boolean): void {
    if (this.ctx) {
      this.sfx.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.05);
      this.amb.gain.setTargetAtTime(on ? 0.35 : 0, this.ctx.currentTime, 0.1);
    }
  }

  /** Lower the music while characters are speaking. */
  setDuck(speaking: boolean): void {
    this.duck = speaking ? 0.35 : 1;
    if (this.ctx && this.musicOn) this.music.gain.setTargetAtTime(0.5 * this.duck, this.ctx.currentTime, 0.2);
  }

  update(dt: number, indoors: boolean, active: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !active) return;
    this.ambFilter.frequency.setTargetAtTime(indoors ? 260 : 900, ctx.currentTime, 0.4);
    // Music scheduler
    const beat = 60 / (this.playful ? 118 : 84) / 2;
    while (this.nextNote < ctx.currentTime + 0.4) {
      const bar = Math.floor(this.step / 8) % 4;
      const i = this.step % 8;
      const chord = CHORDS[bar];
      const mel = MELODY[bar];
      if (chord) {
        const tone = chord[i % chord.length];
        if (tone !== undefined) this.tone(NOTE(tone), this.nextNote, beat * 1.8, 'triangle', 0.09, this.music);
        if (i === 0) this.tone(NOTE((chord[0] ?? 0) - 12), this.nextNote, beat * 7, 'sine', 0.09, this.music);
      }
      if (mel && (i % 2 === 0 || (this.playful && i % 2 === 1 && bar % 2 === 1))) {
        const m = mel[((i / 2) | 0) % mel.length];
        if (m !== undefined) this.tone(NOTE(m), this.nextNote + beat * 0.02, beat * 1.6, 'sine', 0.055, this.music);
      }
      this.nextNote += beat;
      this.step++;
    }
    // Birdsong outdoors (or faintly through the windows when birds are enabled)
    if (!indoors || this.birds > 0) {
      this.chirpTimer -= dt;
      if (this.chirpTimer <= 0) {
        this.chirp(indoors ? 0.45 * this.birds : 1);
        this.chirpTimer = (indoors ? 1.2 : 2) + Math.random() * 4;
      }
    }
    if (this.night > 0) {
      this.cricketTimer -= dt;
      if (this.cricketTimer <= 0) {
        this.cricket(this.night);
        this.cricketTimer = 0.45 + Math.random() * 0.7;
      }
    }
  }

  private tone(freq: number, when: number, dur: number, type: OscillatorType, vol: number, dest: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vol, when + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(g).connect(dest);
    osc.start(when);
    osc.stop(when + dur + 0.05);
  }

  private burst(dur: number, freq: number, q: number, vol: number, type: BiquadFilterType = 'bandpass', when = 0): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 1.5 + Math.random();
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  private chirp(level = 1): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const base = 2400 + Math.random() * 1400;
    const t = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const s = t + i * 0.11;
      osc.frequency.setValueAtTime(base, s);
      osc.frequency.exponentialRampToValueAtTime(base * 1.35, s + 0.07);
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.025 * level), s + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.09);
      osc.connect(g).connect(this.sfx);
      osc.start(s);
      osc.stop(s + 0.12);
    }
  }

  footstep(surface: 'pave' | 'wood' | 'stair', vol = 1): void {
    if (!this.ctx) return;
    if (surface === 'stair') this.burst(0.09, 220, 1.2, 0.5 * vol);
    else if (surface === 'wood') this.burst(0.07, 420, 1.4, 0.32 * vol);
    else this.burst(0.06, 700, 0.9, 0.22 * vol);
  }

  startEngine(): void {
    const ctx = this.ctx;
    if (!ctx || this.engine) return;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 55;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 280;
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    osc.connect(filter).connect(gain).connect(this.sfx);
    osc.start();
    this.engine = { osc, gain, filter };
  }

  /** speed01: 0 idle .. 1 full speed */
  setEngine(speed01: number, level: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.engine) return;
    this.engine.osc.frequency.setTargetAtTime(48 + speed01 * 38, ctx.currentTime, 0.1);
    this.engine.filter.frequency.setTargetAtTime(220 + speed01 * 260, ctx.currentTime, 0.1);
    this.engine.gain.gain.setTargetAtTime(Math.max(0.0001, level * 0.16), ctx.currentTime, 0.12);
  }

  stopEngine(): void {
    if (!this.engine) return;
    try {
      this.engine.osc.stop();
    } catch {
      // already stopped
    }
    this.engine = null;
  }

  carDoor(): void {
    this.burst(0.18, 160, 0.8, 0.8, 'lowpass');
    this.burst(0.05, 1800, 2, 0.3, 'bandpass', 0.12);
  }

  knock(): void {
    for (let i = 0; i < 3; i++) this.burst(0.11, 150, 1.5, 0.9, 'lowpass', i * 0.24);
  }

  /** A car door thumping shut. */
  doorClose(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.burst(0.12, 180, 2, 0.22, 'lowpass');
    this.tone(95, 0, 0.12, 'sine', 0.12, this.sfx);
  }
  /** The click of a seatbelt. */
  seatbelt(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.burst(0.05, 3200, 8, 0.1, 'bandpass');
    this.tone(1800, 0.04, 0.05, 'square', 0.03, this.sfx);
  }
  /** A starter turning over and the engine catching. */
  engineStart(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.startEngine();
    this.burst(0.5, 220, 1.5, 0.12, 'lowpass');
    this.tone(70, 0, 0.5, 'sawtooth', 0.05, this.sfx);
    this.tone(95, 0.5, 0.35, 'sawtooth', 0.05, this.sfx);
    this.setEngine(0.15, 0.4);
  }
  doorOpen(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.burst(0.7, 500, 6, 0.18, 'bandpass');
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(170, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(260, ctx.currentTime + 0.7);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.03, ctx.currentTime + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.8);
    osc.connect(g).connect(this.sfx);
    osc.start();
    osc.stop(ctx.currentTime + 0.85);
  }

  blip(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.tone(880, ctx.currentTime, 0.12, 'sine', 0.12, this.sfx);
    this.tone(1320, ctx.currentTime + 0.07, 0.14, 'sine', 0.1, this.sfx);
  }

  shutter(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.tone(2400, ctx.currentTime, 0.04, 'square', 0.06, this.sfx);
    this.tone(1500, ctx.currentTime + 0.06, 0.07, 'square', 0.05, this.sfx);
    this.tone(NOTE(24), ctx.currentTime + 0.16, 0.25, 'sine', 0.05, this.sfx);
  }

  ding(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.tone(NOTE(12), ctx.currentTime, 0.5, 'sine', 0.14, this.sfx);
    this.tone(NOTE(19), ctx.currentTime + 0.12, 0.7, 'sine', 0.12, this.sfx);
  }

  chime(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    [0, 4, 7, 12, 16].forEach((s, i) => this.tone(NOTE(s + 12), ctx.currentTime + i * 0.12, 1.2, 'sine', 0.1, this.sfx));
  }

  wheels(vol: number): void {
    this.burst(0.08, 120, 1, 0.25 * vol, 'lowpass');
  }

  /** Wooden chair scraping on the floor (soft). */
  chairScrape(): void {
    if (!this.ctx) return;
    this.burst(0.35, 260, 2.5, 0.16, 'bandpass');
    this.burst(0.12, 140, 1, 0.12, 'lowpass', 0.3);
  }

  /** Cutlery / plate clink. */
  clink(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const f = 2200 + Math.random() * 900;
    this.tone(f, ctx.currentTime, 0.18, 'sine', 0.05, this.sfx);
    this.tone(f * 1.5, ctx.currentTime + 0.02, 0.12, 'sine', 0.03, this.sfx);
    this.burst(0.04, 3200, 3, 0.05);
  }

  /** Setting a plate or glass down. */
  plate(): void {
    this.burst(0.08, 900, 2, 0.12, 'bandpass');
    this.clink();
  }

  /** Blanket rustle. */
  rustle(): void {
    if (!this.ctx) return;
    this.burst(0.9, 1800, 0.6, 0.1, 'highpass');
  }

  /** A very soft kiss sound. */
  softKiss(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(900, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(420, ctx.currentTime + 0.09);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.04, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.12);
    osc.connect(g).connect(this.sfx);
    osc.start();
    osc.stop(ctx.currentTime + 0.14);
  }

  /** Quiet room tone for the apartment; level 0..1. */
  setRoomTone(level: number): void {
    if (!this.ctx) return;
    this.amb.gain.setTargetAtTime(0.35 * level, this.ctx.currentTime, 0.4);
  }

  /** Faint birdsong through the windows (0 = off .. 1). */
  setBirds(level: number): void {
    this.birds = level;
  }

  /** Night crickets (0 = off .. 1). */
  setNight(level: number): void {
    this.night = level;
  }

  /** Bouncy tempo for the playtime montage; calm lullaby otherwise. */
  setPlayful(on: boolean): void {
    this.playful = on;
  }

  private cricket(level: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    for (let i = 0; i < 3; i++) {
      const t = ctx.currentTime + i * 0.07;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 4300;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.008 * level, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      osc.connect(g).connect(this.sfx);
      osc.start(t);
      osc.stop(t + 0.06);
    }
  }

  /** Kettle coming to the boil: rising whistle. */
  kettle(sec: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.burst(sec, 700, 0.5, 0.06, 'highpass');
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const t = ctx.currentTime;
    osc.frequency.setValueAtTime(900, t + sec * 0.6);
    osc.frequency.linearRampToValueAtTime(1500, t + sec * 0.95);
    g.gain.setValueAtTime(0.0001, t + sec * 0.55);
    g.gain.exponentialRampToValueAtTime(0.03, t + sec * 0.75);
    g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
    osc.connect(g).connect(this.sfx);
    osc.start(t);
    osc.stop(t + sec + 0.05);
  }

  /** Pouring liquid. */
  pour(sec: number): void {
    if (!this.ctx) return;
    this.burst(sec, 1400, 1.4, 0.1, 'bandpass');
    this.burst(sec * 0.6, 2400, 3, 0.04, 'bandpass', sec * 0.3);
  }

  /** Pan sizzling. */
  sizzle(sec: number): void {
    if (!this.ctx) return;
    this.burst(sec, 5200, 0.4, 0.07, 'highpass');
  }

  /** Toaster pop. */
  toastPop(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.burst(0.07, 300, 2, 0.2, 'lowpass');
    this.tone(1100, ctx.currentTime + 0.05, 0.12, 'sine', 0.05, this.sfx);
  }

  /** A short, soft, happy laugh. */
  giggle(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    for (let i = 0; i < 4; i++) {
      const t = ctx.currentTime + i * 0.12;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const f = 640 + Math.random() * 120 - i * 25;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.25, t + 0.08);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.035, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      osc.connect(g).connect(this.sfx);
      osc.start(t);
      osc.stop(t + 0.12);
    }
  }

  /** Light switch / lamp click. */
  lightSwitch(): void {
    if (!this.ctx) return;
    this.burst(0.03, 2600, 4, 0.12, 'bandpass');
  }

  /** Traffic bed for the city shots (0 = off .. 1). */
  setCity(level: number): void {
    if (!this.ctx) return;
    this.ambFilter.frequency.setTargetAtTime(level > 0 ? 1500 : 900, this.ctx.currentTime, 0.5);
    this.amb.gain.setTargetAtTime(0.35 + 0.5 * level, this.ctx.currentTime, 0.5);
  }

  /** A short, polite horn. */
  horn(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const f of [392, 494]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.012, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(g).connect(this.sfx);
      osc.start(t);
      osc.stop(t + 0.3);
    }
  }

  /** Calendar page flip. */
  pageFlip(): void {
    if (!this.ctx) return;
    this.burst(0.09, 3200, 0.8, 0.07, 'highpass');
  }

  /** Whoosh for a passing vehicle. */
  whoosh(): void {
    if (!this.ctx) return;
    this.burst(0.7, 600, 0.6, 0.08, 'bandpass');
  }
}
