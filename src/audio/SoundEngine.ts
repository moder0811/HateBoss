/**
 * Web Audio API 戰術音效合成引擎（支援分頁切換自動靜音與動態壓縮防爆音）
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted = false;

  public init(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(8, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.85, this.ctx.currentTime);

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(1.2);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(muted ? 0 : 0.85, this.ctx.currentTime);
    }
  }

  private createNoiseBuffer(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private playTone(
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    gain: number,
    delay = 0
  ): void {
    if (this.muted || !this.ctx || !this.compressor) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), now + duration);

    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(amp);
    amp.connect(this.compressor);
    osc.start(now);
    osc.stop(now + duration);
  }

  private playNoise(duration: number, freqStart: number, freqEnd: number, gain: number): void {
    if (this.muted || !this.ctx || !this.compressor || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(amp);
    amp.connect(this.compressor);
    src.start(now);
    src.stop(now + duration);
  }

  public playGunshot(weaponId: string): void {
    if (weaponId === 'shotgun') {
      this.playNoise(0.22, 1400, 120, 0.55);
      this.playTone('sawtooth', 160, 42, 0.18, 0.45);
    } else if (weaponId === 'rpg') {
      this.playNoise(0.35, 600, 80, 0.6);
      this.playTone('triangle', 140, 45, 0.28, 0.5);
    } else if (weaponId === 'plasma') {
      this.playTone('sine', 1320, 240, 0.14, 0.36);
      this.playTone('triangle', 680, 140, 0.12, 0.28, 0.01);
    } else if (weaponId === 'smg') {
      this.playNoise(0.07, 2200, 500, 0.25);
      this.playTone('square', 320, 90, 0.06, 0.2);
    } else {
      this.playNoise(0.11, 1800, 320, 0.35);
      this.playTone('sawtooth', 260, 75, 0.1, 0.3);
    }
  }

  public playParryClang(): void {
    this.playTone('triangle', 1480, 1120, 0.22, 0.45);
    this.playTone('sine', 2450, 1980, 0.18, 0.3, 0.01);
  }

  public playPostureBreak(): void {
    this.playNoise(0.35, 900, 110, 0.65);
    this.playTone('sawtooth', 220, 55, 0.42, 0.5);
  }

  public playReloadClick(): void {
    this.playTone('square', 680, 880, 0.05, 0.18);
  }

  public playWarningBeep(): void {
    this.playTone('sawtooth', 880, 880, 0.09, 0.22);
    this.playTone('sawtooth', 1120, 1120, 0.11, 0.25, 0.11);
  }

  public playExplosion(): void {
    this.playNoise(0.42, 700, 60, 0.7);
    this.playTone('sine', 120, 28, 0.38, 0.55);
  }

  public playShieldBlock(): void {
    this.playTone('triangle', 260, 95, 0.09, 0.28);
  }

  public playPlayerHurt(): void {
    this.playTone('sawtooth', 190, 65, 0.22, 0.45);
  }
}
