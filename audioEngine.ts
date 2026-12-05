import { CoachEngineProfile, CoachHornProfile } from '../types/game';

export interface EngineAudioOptions {
  speedKmh?: number;
  brake?: number;
  roadType?: string;
  engineBraking?: boolean;
  isShifting?: boolean;
}

export class BusAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  // Separate submix channels
  private engineBus: GainNode | null = null;
  private brakeBus: GainNode | null = null;
  private envBus: GainNode | null = null;
  private interiorBus: GainNode | null = null;

  // 3-layer diesel engine + turbo + mechanical rumble
  private engineOscSub: OscillatorNode | null = null;
  private engineOscMid: OscillatorNode | null = null;
  private engineNoiseSource: AudioBufferSourceNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineNoiseFilter: BiquadFilterNode | null = null;
  private engineSubGain: GainNode | null = null;
  private engineMidGain: GainNode | null = null;
  private engineMechGain: GainNode | null = null;

  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;

  // Continuous brake hiss, tire road rolling & rain
  private brakeHissSource: AudioBufferSourceNode | null = null;
  private brakeHissFilter: BiquadFilterNode | null = null;
  private brakeHissGain: GainNode | null = null;

  private tireSource: AudioBufferSourceNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private tireGain: GainNode | null = null;

  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private initialized = false;
  private muted = false;
  private volume = 0.75;
  private lastIndicatorTick = 0;
  private lastAirBrakeMs = 0;
  private wasShifting = false;
  private engineProfile: CoachEngineProfile = 'classic_diesel';
  private hornProfile: CoachHornProfile = 'hino_dual';

  public setBusAudioProfile(
    engineProfile?: CoachEngineProfile,
    hornProfile?: CoachHornProfile
  ): void {
    this.engineProfile = engineProfile ?? 'classic_diesel';
    this.hornProfile = hornProfile ?? 'hino_dual';
  }

  public init(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();

    // Master dynamics compressor & output gain
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.14;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;

    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Submix buses
    this.engineBus = this.ctx.createGain();
    this.engineBus.gain.value = 0.92;
    this.engineBus.connect(this.compressor);

    this.brakeBus = this.ctx.createGain();
    this.brakeBus.gain.value = 0.85;
    this.brakeBus.connect(this.compressor);

    this.envBus = this.ctx.createGain();
    this.envBus.gain.value = 0.8;
    this.envBus.connect(this.compressor);

    this.interiorBus = this.ctx.createGain();
    this.interiorBus.gain.value = 0.78;
    this.interiorBus.connect(this.compressor);

    // Pre-bake seamless 2-second pink/white noise buffer
    const sampleRate = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, sampleRate * 2, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let b0 = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.96 * b0 + white * 0.08;
      data[i] = Math.max(-1, Math.min(1, b0 * 2.5));
    }

    // Layer 1 & 2: Diesel Sub-Bass Thump + Mid Cylinder Pulse
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 175;
    this.engineFilter.Q.value = 2.4;

    this.engineSubGain = this.ctx.createGain();
    this.engineSubGain.gain.value = 0;

    this.engineMidGain = this.ctx.createGain();
    this.engineMidGain.gain.value = 0;

    this.engineOscSub = this.ctx.createOscillator();
    this.engineOscSub.type = 'sawtooth';
    this.engineOscSub.frequency.value = 31;

    this.engineOscMid = this.ctx.createOscillator();
    this.engineOscMid.type = 'triangle';
    this.engineOscMid.frequency.value = 62;

    this.engineOscSub.connect(this.engineSubGain);
    this.engineOscMid.connect(this.engineMidGain);
    this.engineSubGain.connect(this.engineFilter);
    this.engineMidGain.connect(this.engineFilter);
    this.engineFilter.connect(this.engineBus);

    // Layer 3: Filtered Mechanical / Exhaust Rumble Noise
    this.engineNoiseFilter = this.ctx.createBiquadFilter();
    this.engineNoiseFilter.type = 'bandpass';
    this.engineNoiseFilter.frequency.value = 140;
    this.engineNoiseFilter.Q.value = 1.1;
    this.engineMechGain = this.ctx.createGain();
    this.engineMechGain.gain.value = 0;
    this.engineNoiseSource = this.ctx.createBufferSource();
    this.engineNoiseSource.buffer = this.noiseBuffer;
    this.engineNoiseSource.loop = true;
    this.engineNoiseSource.connect(this.engineNoiseFilter);
    this.engineNoiseFilter.connect(this.engineMechGain);
    this.engineMechGain.connect(this.engineBus);

    // Turbocharger spool whistle
    this.turboOsc = this.ctx.createOscillator();
    this.turboOsc.type = 'sine';
    this.turboOsc.frequency.value = 1100;
    this.turboGain = this.ctx.createGain();
    this.turboGain.gain.value = 0;
    this.turboOsc.connect(this.turboGain);
    this.turboGain.connect(this.engineBus);

    // Continuous pneumatic brake hiss
    this.brakeHissFilter = this.ctx.createBiquadFilter();
    this.brakeHissFilter.type = 'bandpass';
    this.brakeHissFilter.frequency.value = 2600;
    this.brakeHissFilter.Q.value = 0.9;
    this.brakeHissGain = this.ctx.createGain();
    this.brakeHissGain.gain.value = 0;
    this.brakeHissSource = this.ctx.createBufferSource();
    this.brakeHissSource.buffer = this.noiseBuffer;
    this.brakeHissSource.loop = true;
    this.brakeHissSource.connect(this.brakeHissFilter);
    this.brakeHissFilter.connect(this.brakeHissGain);
    this.brakeHissGain.connect(this.brakeBus);

    // Road-surface & speed-dependent tire rolling sound
    this.tireFilter = this.ctx.createBiquadFilter();
    this.tireFilter.type = 'lowpass';
    this.tireFilter.frequency.value = 280;
    this.tireFilter.Q.value = 0.8;
    this.tireGain = this.ctx.createGain();
    this.tireGain.gain.value = 0;
    this.tireSource = this.ctx.createBufferSource();
    this.tireSource.buffer = this.noiseBuffer;
    this.tireSource.loop = true;
    this.tireSource.connect(this.tireFilter);
    this.tireFilter.connect(this.tireGain);
    this.tireGain.connect(this.envBus);

    // Monsoon rain loop
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 950;
    rainFilter.Q.value = 0.7;
    this.rainSource = this.ctx.createBufferSource();
    this.rainSource.buffer = this.noiseBuffer;
    this.rainSource.loop = true;
    this.rainSource.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.envBus);

    this.engineOscSub.start();
    this.engineOscMid.start();
    this.engineNoiseSource.start();
    this.turboOsc.start();
    this.brakeHissSource.start();
    this.tireSource.start();
    this.rainSource.start();
    this.initialized = true;
  }

  public setVolume(vol: number, muted: boolean): void {
    this.volume = vol;
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : vol, this.ctx.currentTime, 0.05);
    }
  }

  public updateEngine(
    rpm: number,
    throttle: number,
    isRunning: boolean,
    isRaining: boolean,
    opts?: EngineAudioOptions
  ): void {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.engineOscSub ||
      !this.engineOscMid ||
      !this.engineFilter ||
      !this.engineSubGain ||
      !this.engineMidGain ||
      !this.engineMechGain ||
      !this.engineNoiseFilter ||
      !this.turboOsc ||
      !this.turboGain ||
      !this.brakeHissGain ||
      !this.tireGain ||
      !this.tireFilter ||
      !this.rainGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const speedKmh = opts?.speedKmh ?? 0;
    const brake = opts?.brake ?? 0;
    const roadType = opts?.roadType ?? 'highway';
    const engineBraking = Boolean(opts?.engineBraking);
    const isShifting = Boolean(opts?.isShifting);

    if (!isRunning) {
      this.engineSubGain.gain.setTargetAtTime(0, now, 0.12);
      this.engineMidGain.gain.setTargetAtTime(0, now, 0.12);
      this.engineMechGain.gain.setTargetAtTime(0, now, 0.12);
      this.turboGain.gain.setTargetAtTime(0, now, 0.1);
      this.brakeHissGain.gain.setTargetAtTime(0, now, 0.08);
      this.tireGain.gain.setTargetAtTime(0, now, 0.15);
    } else {
      const norm = Math.max(0, Math.min(1, (rpm - 680) / 1950));
      const profileBaseFreq =
        this.engineProfile === 'scania_v8'
          ? 24
          : this.engineProfile === 'volvo_d11'
            ? 27
            : this.engineProfile === 'hyundai_turbo'
              ? 30
              : this.engineProfile === 'hino_6cyl'
                ? 32
                : 28;
      const profileHarmonic =
        this.engineProfile === 'scania_v8'
          ? 1.98
          : this.engineProfile === 'volvo_d11'
            ? 2.04
            : 2.02;
      const baseFreq = profileBaseFreq + norm * (this.engineProfile === 'scania_v8' ? 52 : 58);
      this.engineOscSub.frequency.setTargetAtTime(baseFreq, now, 0.04);
      this.engineOscMid.frequency.setTargetAtTime(baseFreq * profileHarmonic, now, 0.04);

      const loadFilterBoost = throttle * 160 + (engineBraking ? 95 : 0);
      const filterBase = this.engineProfile === 'scania_v8' ? 155 : this.engineProfile === 'volvo_d11' ? 125 : 135;
      this.engineFilter.frequency.setTargetAtTime(filterBase + norm * 310 + loadFilterBoost, now, 0.05);

      const subAmp =
        (this.engineProfile === 'scania_v8' ? 0.075 : 0.065) + throttle * 0.06 + norm * 0.04;
      const midAmp = 0.032 + throttle * 0.045 + (engineBraking ? 0.025 : 0);
      const mechAmp = 0.018 + norm * 0.032 + (engineBraking ? 0.026 : throttle * 0.016);

      this.engineSubGain.gain.setTargetAtTime(subAmp, now, 0.06);
      this.engineMidGain.gain.setTargetAtTime(midAmp, now, 0.06);
      this.engineMechGain.gain.setTargetAtTime(mechAmp, now, 0.06);
      this.engineNoiseFilter.frequency.setTargetAtTime(110 + norm * 240, now, 0.06);

      // Turbo whistle spool + shift blow-off flutter
      const turboScale =
        this.engineProfile === 'volvo_d11' || this.engineProfile === 'hyundai_turbo'
          ? 0.025
          : this.engineProfile === 'classic_diesel'
            ? 0.014
            : 0.02;
      const turboLevel =
        rpm > 1500 ? ((rpm - 1500) / 1100) * turboScale * Math.max(0.22, throttle) : 0;
      const turboBase = this.engineProfile === 'volvo_d11' ? 1050 : 920;
      this.turboOsc.frequency.setTargetAtTime(turboBase + norm * 1780, now, 0.07);
      this.turboGain.gain.setTargetAtTime(turboLevel, now, 0.07);

      if (isShifting && !this.wasShifting && rpm > 1600) {
        this.playTurboFlutter();
      }
      this.wasShifting = isShifting;

      // Progressive brake hiss proportional to pedal pressure when rolling
      const hissLevel = brake > 0.08 && speedKmh > 1.5 ? brake * 0.032 : 0;
      this.brakeHissGain.gain.setTargetAtTime(hissLevel, now, 0.05);

      // Speed & road-surface dependent tire rolling noise
      const spdNorm = Math.min(1, speedKmh / 95);
      const roughMul =
        roadType === 'narrow_road' || roadType === 'village_road'
          ? 1.45
          : roadType === 'bridge' || roadType === 'flyover'
            ? 1.25
            : 1.0;
      const tireAmp = speedKmh > 3 ? Math.pow(spdNorm, 1.3) * 0.055 * roughMul : 0;
      this.tireFilter.frequency.setTargetAtTime(180 + spdNorm * 420 * roughMul, now, 0.08);
      this.tireGain.gain.setTargetAtTime(tireAmp, now, 0.08);
    }

    this.rainGain.gain.setTargetAtTime(isRaining ? 0.14 : 0, now, 0.4);
  }

  public playEngineStart(): void {
    this.init();
    if (!this.ctx || !this.engineBus) return;
    const now = this.ctx.currentTime;
    const starterOsc = this.ctx.createOscillator();
    const starterGain = this.ctx.createGain();
    starterOsc.type = 'sawtooth';
    starterOsc.frequency.setValueAtTime(52, now);
    starterOsc.frequency.linearRampToValueAtTime(78, now + 0.35);
    starterOsc.frequency.exponentialRampToValueAtTime(34, now + 0.65);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;

    starterGain.gain.setValueAtTime(0.01, now);
    starterGain.gain.linearRampToValueAtTime(0.16, now + 0.12);
    starterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

    starterOsc.connect(filter);
    filter.connect(starterGain);
    starterGain.connect(this.engineBus);
    starterOsc.start(now);
    starterOsc.stop(now + 0.72);
  }

  public playEngineShutdown(): void {
    if (!this.initialized || !this.ctx || !this.engineBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(48, now);
    osc.frequency.exponentialRampToValueAtTime(18, now + 0.45);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(gain);
    gain.connect(this.engineBus);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  private playTurboFlutter(): void {
    if (!this.initialized || !this.ctx || !this.engineBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(1100, now + 0.18);
    filter.Q.value = 3.5;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.engineBus);
    src.start(now);
    src.stop(now + 0.2);
  }

  public playHorn(): void {
    this.init();
    if (!this.ctx || !this.envBus) return;
    const now = this.ctx.currentTime;
    // Per-coach Bangladeshi highway air-horn chord & melodic pattern
    const hornMap: Record<CoachHornProfile, { freqs: number[]; stepSec: number; holdSec: number }> = {
      scania_airchord: { freqs: [233.08, 293.66, 349.23], stepSec: 0.02, holdSec: 0.34 },
      volvo_brass: { freqs: [261.63, 329.63, 392.0], stepSec: 0.025, holdSec: 0.32 },
      hino_dual: { freqs: [349.23, 440.0], stepSec: 0.03, holdSec: 0.28 },
      melodic_dhaka: { freqs: [311.13, 392.0, 466.16, 392.0], stepSec: 0.075, holdSec: 0.22 },
      classic_bass: { freqs: [220.0, 277.18], stepSec: 0.02, holdSec: 0.34 },
    };
    const cfg = hornMap[this.hornProfile] ?? hornMap.hino_dual;
    cfg.freqs.forEach((f, idx) => {
      if (!this.ctx || !this.envBus) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = this.hornProfile === 'classic_bass' ? 1100 : 1450;

      const start = now + idx * cfg.stepSec;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.09, start + 0.03);
      gain.gain.setValueAtTime(0.09, start + cfg.holdSec);
      gain.gain.exponentialRampToValueAtTime(0.001, start + cfg.holdSec + 0.14);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.envBus);
      osc.start(start);
      osc.stop(start + cfg.holdSec + 0.17);
    });
  }

  public playAirBrake(): void {
    if (!this.initialized || !this.ctx || !this.brakeBus || !this.noiseBuffer) return;
    const nowMs = performance.now();
    if (nowMs - this.lastAirBrakeMs < 240) return;
    this.lastAirBrakeMs = nowMs;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1750;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.brakeBus);
    src.start(now);
    src.stop(now + 0.36);
  }

  public playDoorSound(open: boolean): void {
    this.init();
    if (!this.ctx || !this.interiorBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Pneumatic actuator hiss
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = open ? 2100 : 1650;
    filter.Q.value = 1.4;
    const hissGain = this.ctx.createGain();
    hissGain.gain.setValueAtTime(0.08, now);
    hissGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    src.connect(filter);
    filter.connect(hissGain);
    hissGain.connect(this.interiorBus);
    src.start(now);
    src.stop(now + 0.4);

    // Mechanical latch thud
    const osc = this.ctx.createOscillator();
    const latchGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(open ? 120 : 88, now + (open ? 0.02 : 0.25));
    osc.frequency.exponentialRampToValueAtTime(42, now + (open ? 0.12 : 0.35));
    latchGain.gain.setValueAtTime(0.1, now + (open ? 0.02 : 0.25));
    latchGain.gain.exponentialRampToValueAtTime(0.001, now + (open ? 0.13 : 0.36));
    osc.connect(latchGain);
    latchGain.connect(this.interiorBus);
    osc.start(now + (open ? 0.02 : 0.25));
    osc.stop(now + (open ? 0.14 : 0.38));
  }

  public playGearShift(): void {
    if (!this.initialized || !this.ctx || !this.interiorBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.085);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain);
    gain.connect(this.interiorBus);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playIndicatorRelayTick(isOn: boolean): void {
    if (!this.initialized || !this.ctx || !this.interiorBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(isOn ? 940 : 690, now);
    gain.gain.setValueAtTime(isOn ? 0.038 : 0.026, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.024);
    osc.connect(gain);
    gain.connect(this.interiorBus);
    osc.start(now);
    osc.stop(now + 0.028);
  }

  public playIndicatorTick(timeMs: number): void {
    if (!this.initialized || !this.ctx || !this.interiorBus) return;
    if (timeMs - this.lastIndicatorTick < 420) return;
    this.lastIndicatorTick = timeMs;
    this.playIndicatorRelayTick(true);
  }

  public playTerminalChime(): void {
    this.init();
    if (!this.ctx || !this.interiorBus) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      if (!this.ctx || !this.interiorBus) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.12);
      gain.gain.setValueAtTime(0.001, now + i * 0.12);
      gain.gain.linearRampToValueAtTime(0.1, now + i * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.45);
      osc.connect(gain);
      gain.connect(this.interiorBus);
      osc.start(now + i * 0.12);
      osc.stop(now + i * 0.12 + 0.5);
    });
  }

  public playCollisionImpact(): void {
    this.playHeavyCrashImpact('moderate');
  }

  public playTireScreech(durationSec = 0.65): void {
    if (!this.initialized || !this.ctx || !this.envBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, now);
    bp.frequency.linearRampToValueAtTime(1320, now + durationSec);
    bp.Q.value = 4.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.envBus);
    src.start(now);
    src.stop(now + durationSec + 0.03);
  }

  public playHeavyCrashImpact(severity: 'minor' | 'moderate' | 'severe'): void {
    if (!this.initialized || !this.ctx || !this.envBus) return;
    const now = this.ctx.currentTime;
    const scale = severity === 'severe' ? 1.0 : severity === 'moderate' ? 0.72 : 0.45;

    // 1. Sub-bass structural thud
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(115, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.34 * scale + 0.1);
    subGain.gain.setValueAtTime(0.32 * scale, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    sub.connect(subGain);
    subGain.connect(this.envBus);
    sub.start(now);
    sub.stop(now + 0.45);

    // 2. Metallic crunch + shattered safety glass transient burst
    if (this.noiseBuffer) {
      const crunch = this.ctx.createBufferSource();
      crunch.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1900, now);
      bp.frequency.exponentialRampToValueAtTime(420, now + 0.36);
      bp.Q.value = 1.2;

      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.28 * scale, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      crunch.connect(bp);
      bp.connect(cg);
      cg.connect(this.envBus);
      crunch.start(now);
      crunch.stop(now + 0.42);
    }

    if (severity !== 'minor') {
      this.playTireScreech(severity === 'severe' ? 0.85 : 0.52);
    }
  }

  public playPoliceWhistleTrill(): void {
    this.init();
    if (!this.ctx || !this.envBus) return;
    const now = this.ctx.currentTime;
    [0, 0.24].forEach((offset, idx) => {
      if (!this.ctx || !this.envBus) return;
      const t0 = now + offset;
      const dur = idx === 0 ? 0.18 : 0.28;
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const g = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(2850, t0);
      lfo.frequency.setValueAtTime(36, t0);
      lfoGain.gain.setValueAtTime(140, t0);

      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.09, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

      osc.connect(g);
      g.connect(this.envBus);
      lfo.start(t0);
      osc.start(t0);
      lfo.stop(t0 + dur + 0.02);
      osc.stop(t0 + dur + 0.02);
    });
  }

  public playEmergencyDispatch(): void {
    this.init();
    if (!this.ctx || !this.interiorBus) return;
    const now = this.ctx.currentTime;
    [980, 1240, 980].forEach((freq, i) => {
      if (!this.ctx || !this.interiorBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      g.gain.setValueAtTime(0.001, now + i * 0.09);
      g.gain.linearRampToValueAtTime(0.09, now + i * 0.09 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.075);
      osc.connect(g);
      g.connect(this.interiorBus);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.08);
    });
  }

  public playPoliceSiren(durationSec = 2.4): void {
    this.init();
    if (!this.ctx || !this.envBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 920;
    filter.Q.value = 1.6;
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    const cycles = Math.max(2, Math.round(durationSec / 0.6));
    for (let i = 0; i < cycles; i++) {
      const t0 = now + i * 0.6;
      osc.frequency.setValueAtTime(640, t0);
      osc.frequency.linearRampToValueAtTime(980, t0 + 0.28);
      osc.frequency.linearRampToValueAtTime(640, t0 + 0.58);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.12);
    gain.gain.setValueAtTime(0.11, now + durationSec - 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.envBus);
    osc.start(now);
    osc.stop(now + durationSec + 0.05);
  }

  public playWaterSplash(): void {
    if (!this.initialized || !this.ctx || !this.envBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1100, now);
    bp.frequency.exponentialRampToValueAtTime(380, now + 0.35);
    bp.Q.value = 0.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.envBus);
    src.start(now);
    src.stop(now + 0.38);
  }

  public playFerryHorn(): void {
    this.init();
    if (!this.ctx || !this.envBus) return;
    const now = this.ctx.currentTime;
    for (const freq of [112, 138]) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.value = 520;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.12, now + 0.12);
      g.gain.setValueAtTime(0.12, now + 1.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.envBus);
      osc.start(now);
      osc.stop(now + 1.5);
    }
  }

  public dispose(): void {
    try {
      this.engineOscSub?.stop();
      this.engineOscMid?.stop();
      this.engineNoiseSource?.stop();
      this.turboOsc?.stop();
      this.brakeHissSource?.stop();
      this.tireSource?.stop();
      this.rainSource?.stop();
      this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.initialized = false;
  }
}
