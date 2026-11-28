interface ActiveVoice {
  oscillators: OscillatorNode[];
  gainNode: GainNode;
}

function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Создаёт импульсный отклик небольшого уютного зала для мягкой реверберации.
 */
function createRoomImpulse(ctx: AudioContext, duration = 1.1, decay = 3.2): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * duration);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay);
    }
  }
  return impulse;
}

/**
 * Полифонический синтезатор рояля на Web Audio API:
 * - кастомный спектр гармоник струны (PeriodicWave)
 * - лёгкая расстройка двух струн (detune) для живого объёма
 * - компрессор на мастере (без хрипа на аккордах)
 * - мягкая комнатная реверберация
 */
class PianoSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private pianoWave: PeriodicWave | null = null;
  private voices = new Map<number, ActiveVoice>();
  private voiceRefCount = new Map<number, number>();
  private muted = false;
  private volume = 0.7;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.2;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;

      const dry = ctx.createGain();
      dry.gain.value = 0.86;

      const wet = ctx.createGain();
      wet.gain.value = 0.22;

      const convolver = ctx.createConvolver();
      convolver.buffer = createRoomImpulse(ctx, 1.0, 3.4);

      dry.connect(compressor);
      wet.connect(convolver);
      convolver.connect(compressor);
      compressor.connect(master);
      master.connect(ctx.destination);

      this.masterGain = master;
      this.dryGain = dry;
      this.wetGain = wet;

      // Гармоники фортепианной струны (основная + мягкие обертоны)
      const real = new Float32Array([0, 0, 0, 0, 0, 0, 0, 0]);
      const imag = new Float32Array([0, 1.0, 0.42, 0.24, 0.12, 0.07, 0.035, 0.015]);
      this.pianoWave = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.015);
    }
    if (muted) {
      this.stopAll();
    }
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
    }
  }

  public noteOn(midi: number, velocity = 0.8): void {
    const count = (this.voiceRefCount.get(midi) ?? 0) + 1;
    this.voiceRefCount.set(midi, count);

    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.dryGain || !this.wetGain || !this.pianoWave) return;

    this.releaseVoice(midi);

    const now = ctx.currentTime;
    const freq = midiToFrequency(midi);
    const vel = Math.max(0.12, Math.min(1, velocity));

    const voiceGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const startCutoff = Math.min(9500, freq * (4.5 + vel * 3.5) + 450);
    const endCutoff = Math.max(280, freq * 1.6);
    filter.frequency.setValueAtTime(startCutoff, now);
    filter.frequency.exponentialRampToValueAtTime(endCutoff, now + 1.6);

    // Две слегка расстроенные струны (эффект рояльного унисона)
    const osc1 = ctx.createOscillator();
    osc1.setPeriodicWave(this.pianoWave);
    osc1.frequency.setValueAtTime(freq, now);
    osc1.detune.setValueAtTime(-2.5, now);

    const osc2 = ctx.createOscillator();
    osc2.setPeriodicWave(this.pianoWave);
    osc2.frequency.setValueAtTime(freq, now);
    osc2.detune.setValueAtTime(2.5, now);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(voiceGain);
    voiceGain.connect(this.dryGain);
    voiceGain.connect(this.wetGain);

    // Более естественное затухание: басы звучат дольше, верха быстрее
    const sustainSec = Math.max(1.4, 4.2 - (midi - 36) * 0.04);
    const peak = 0.26 * vel;

    voiceGain.gain.setValueAtTime(0.0001, now);
    voiceGain.gain.linearRampToValueAtTime(peak, now + 0.008);
    voiceGain.gain.exponentialRampToValueAtTime(peak * 0.52, now + 0.22);
    voiceGain.gain.exponentialRampToValueAtTime(0.0006, now + sustainSec);

    osc1.start(now);
    osc2.start(now);

    this.voices.set(midi, {
      oscillators: [osc1, osc2],
      gainNode: voiceGain,
    });
  }

  private releaseVoice(midi: number): void {
    const voice = this.voices.get(midi);
    if (!voice || !this.ctx) return;

    const now = this.ctx.currentTime;
    voice.gainNode.gain.cancelScheduledValues(now);
    voice.gainNode.gain.setValueAtTime(Math.max(voice.gainNode.gain.value, 0.0001), now);
    voice.gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    for (const osc of voice.oscillators) {
      try {
        osc.stop(now + 0.16);
      } catch {
        // Осциллятор уже остановлен
      }
    }

    this.voices.delete(midi);
  }

  public noteOff(midi: number): void {
    const prev = this.voiceRefCount.get(midi) ?? 0;
    if (prev > 1) {
      this.voiceRefCount.set(midi, prev - 1);
      return;
    }
    this.voiceRefCount.delete(midi);
    this.releaseVoice(midi);
  }

  public stopAll(): void {
    this.voiceRefCount.clear();
    for (const midi of Array.from(this.voices.keys())) {
      this.releaseVoice(midi);
    }
  }

  /**
   * Короткий щелчок метронома (работает независимо от Mute пианино).
   */
  public playClick(accent = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 1320 : 880, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(accent ? 0.24 : 0.13, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.05);
  }
}

export const synth = new PianoSynth();
