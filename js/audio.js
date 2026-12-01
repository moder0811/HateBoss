/**
 * @file audio.js
 * @description 壓力爆破 FPS — 街機級 Web Audio API 重低音混音與動感電音配樂引擎
 * 📌 功能意圖：透過 DynamicsCompressor 動態壓縮器防止爆音並強化低頻衝擊感，
 *    內建 138 BPM 動感電音搖滾 BGM 鼓組與貝斯循環，以及多層次武器／爆炸／爆頭／警報音效。
 * 💡 學習關鍵字：DynamicsCompressorNode, Procedural BGM Sequencer, Layered SFX
 */
(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.bgmGain = null;
      this.compressor = null;
      this.muted = false;
      this.bgmEnabled = true;
      this.bgmTimer = null;
      this.bgmStep = 0;
      this.intenseMode = false;
      this.noiseBuffer = null;
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();

        // 主混音動態壓縮器：讓連發與大爆炸厚實飽滿不破音
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
        this.compressor.knee.setValueAtTime(12, this.ctx.currentTime);
        this.compressor.ratio.setValueAtTime(8, this.ctx.currentTime);
        this.compressor.attack.setValueAtTime(0.002, this.ctx.currentTime);
        this.compressor.release.setValueAtTime(0.16, this.ctx.currentTime);

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(0.9, this.ctx.currentTime);

        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.setValueAtTime(0.26, this.ctx.currentTime);

        this.compressor.connect(this.masterGain);
        this.bgmGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        this.noiseBuffer = this._createNoiseBuffer(1.8);
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    _createNoiseBuffer(seconds) {
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * seconds);
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    _playNoise({ duration = 0.15, filterType = 'bandpass', freqStart = 1200, freqEnd = 300, gain = 0.4, delay = 0, target = null }) {
      if (this.muted || !this.ctx || !this.noiseBuffer) return;
      const now = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freqStart, now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

      const amp = this.ctx.createGain();
      amp.gain.setValueAtTime(gain, now);
      amp.gain.exponentialRampToValueAtTime(0.001, now + duration);

      src.connect(filter);
      filter.connect(amp);
      amp.connect(target || this.compressor);

      src.start(now);
      src.stop(now + duration);
    }

    _playTone({ type = 'sine', freqStart = 400, freqEnd = 100, duration = 0.1, gain = 0.3, delay = 0, target = null }) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

      const amp = this.ctx.createGain();
      amp.gain.setValueAtTime(gain, now);
      amp.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(amp);
      amp.connect(target || this.compressor);

      osc.start(now);
      osc.stop(now + duration);
    }

    /**
     * 啟動 138 BPM 動感電音搖滾背景循環 (Kick + Snare + Hi-Hat + Synth Bass)
     */
    startBGM() {
      this.init();
      this.stopBGM();
      if (!this.bgmEnabled || !this.ctx) return;

      const stepMs = (60 / 138 / 4) * 1000; // 16 分音符 (~108.7ms)
      const bassNotes = [55, 55, 110, 55, 65.41, 65.41, 73.42, 82.41]; // A1, C2, D2, E2 搖滾進行
      const leadNotes = [440, 0, 523.25, 0, 587.33, 659.25, 523.25, 440, 392, 0, 440, 523.25, 659.25, 0, 783.99, 659.25];

      this.bgmStep = 0;
      this.bgmTimer = setInterval(() => {
        if (this.muted || !this.bgmEnabled || !this.ctx) return;
        const s = this.bgmStep % 16;

        // 1. 四四拍重低音大鼓 (Kick)
        if (s % 4 === 0) {
          this._playTone({ type: 'sine', freqStart: 135, freqEnd: 38, duration: 0.14, gain: 0.85, target: this.bgmGain });
          this._playTone({ type: 'triangle', freqStart: 90, freqEnd: 42, duration: 0.08, gain: 0.45, target: this.bgmGain });
        }

        // 2. 反拍軍鼓 (Snare on 4 & 12)
        if (s === 4 || s === 12) {
          this._playNoise({ duration: 0.12, filterType: 'highpass', freqStart: 1400, freqEnd: 500, gain: 0.45, target: this.bgmGain });
          this._playTone({ type: 'triangle', freqStart: 210, freqEnd: 95, duration: 0.08, gain: 0.4, target: this.bgmGain });
        }

        // 3. 高速 Hi-Hat 節奏 (Boss 殘血狂暴時改為 16 分音符全開)
        if (this.intenseMode || s % 2 === 0) {
          this._playNoise({ duration: 0.035, filterType: 'highpass', freqStart: 6500, freqEnd: 4500, gain: s % 2 === 0 ? 0.14 : 0.08, target: this.bgmGain });
        }

        // 4. 強勁八分音符電音貝斯 (Driving Synth Bass)
        if (s % 2 === 0) {
          const bFreq = bassNotes[Math.floor(this.bgmStep / 4) % bassNotes.length];
          this._playTone({ type: 'sawtooth', freqStart: bFreq, freqEnd: bFreq * 0.98, duration: 0.16, gain: 0.24, target: this.bgmGain });
        }

        // 5. 街機合成器主旋律點綴
        const lFreq = leadNotes[s];
        if (lFreq > 0 && (this.intenseMode || s % 4 !== 3)) {
          this._playTone({ type: 'square', freqStart: lFreq, freqEnd: lFreq, duration: 0.09, gain: 0.09, target: this.bgmGain });
        }

        this.bgmStep++;
      }, stepMs);
    }

    stopBGM() {
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
    }

    toggleBGM() {
      this.bgmEnabled = !this.bgmEnabled;
      if (!this.bgmEnabled) {
        this.stopBGM();
      } else {
        this.startBGM();
      }
      return this.bgmEnabled;
    }

    playWeapon(weaponId) {
      this.init();
      switch (weaponId) {
        case 'melee':
          // 藍白拖脆響 + 拳擊重低音悶響
          this._playNoise({ duration: 0.07, filterType: 'bandpass', freqStart: 2800, freqEnd: 700, gain: 0.7 });
          this._playTone({ type: 'sine', freqStart: 200, freqEnd: 42, duration: 0.12, gain: 0.75 });
          break;
        case 'pistol':
          // 沙鷹重擊：高頻火藥爆裂 + 金屬滑套音 + 低頻胸口衝擊
          this._playNoise({ duration: 0.13, filterType: 'bandpass', freqStart: 2200, freqEnd: 360, gain: 0.6 });
          this._playTone({ type: 'sawtooth', freqStart: 380, freqEnd: 55, duration: 0.11, gain: 0.5 });
          this._playTone({ type: 'sine', freqStart: 150, freqEnd: 45, duration: 0.1, gain: 0.55 });
          break;
        case 'smg':
          this._playNoise({ duration: 0.065, filterType: 'bandpass', freqStart: 2400, freqEnd: 650, gain: 0.42 });
          this._playTone({ type: 'square', freqStart: 290, freqEnd: 75, duration: 0.06, gain: 0.32 });
          break;
        case 'shotgun':
          // 破門霰彈：超重低音轟鳴 + 上膛喀嚓聲
          this._playNoise({ duration: 0.28, filterType: 'lowpass', freqStart: 3200, freqEnd: 140, gain: 0.85 });
          this._playTone({ type: 'sawtooth', freqStart: 170, freqEnd: 32, duration: 0.24, gain: 0.75 });
          this._playTone({ type: 'sine', freqStart: 110, freqEnd: 28, duration: 0.26, gain: 0.8 });
          this._playNoise({ duration: 0.04, filterType: 'highpass', freqStart: 3500, freqEnd: 1800, gain: 0.25, delay: 0.22 });
          break;
        case 'rifle':
          this._playNoise({ duration: 0.1, filterType: 'bandpass', freqStart: 2100, freqEnd: 420, gain: 0.5 });
          this._playTone({ type: 'sawtooth', freqStart: 320, freqEnd: 65, duration: 0.09, gain: 0.42 });
          break;
        case 'grenade':
          // 拉插銷清脆聲 + 破空投擲
          this._playTone({ type: 'sine', freqStart: 1800, freqEnd: 2400, duration: 0.05, gain: 0.25 });
          this._playNoise({ duration: 0.16, filterType: 'bandpass', freqStart: 800, freqEnd: 300, gain: 0.3, delay: 0.04 });
          break;
        case 'rpg':
          // 火箭點火噴射呼嘯聲
          this._playNoise({ duration: 0.4, filterType: 'bandpass', freqStart: 1200, freqEnd: 240, gain: 0.7 });
          this._playTone({ type: 'sawtooth', freqStart: 180, freqEnd: 65, duration: 0.35, gain: 0.55 });
          break;
        case 'plasma':
          // 雙頻電漿脈衝雷射
          this._playTone({ type: 'sawtooth', freqStart: 1450, freqEnd: 190, duration: 0.13, gain: 0.38 });
          this._playTone({ type: 'sine', freqStart: 960, freqEnd: 140, duration: 0.13, gain: 0.32 });
          break;
        case 'railgun':
          // 軌道電磁砲：高壓充能 + 雷鳴貫穿爆音
          this._playTone({ type: 'sine', freqStart: 600, freqEnd: 2800, duration: 0.08, gain: 0.3 });
          this._playTone({ type: 'sawtooth', freqStart: 2600, freqEnd: 55, duration: 0.34, gain: 0.65, delay: 0.04 });
          this._playNoise({ duration: 0.28, filterType: 'highpass', freqStart: 3600, freqEnd: 400, gain: 0.6, delay: 0.04 });
          break;
        case 'minigun':
          this._playNoise({ duration: 0.05, filterType: 'bandpass', freqStart: 2600, freqEnd: 700, gain: 0.38 });
          this._playTone({ type: 'sawtooth', freqStart: 240, freqEnd: 65, duration: 0.045, gain: 0.3 });
          break;
        case 'nuke':
          this._playNoise({ duration: 0.55, filterType: 'bandpass', freqStart: 1500, freqEnd: 180, gain: 0.8 });
          this._playTone({ type: 'sawtooth', freqStart: 220, freqEnd: 40, duration: 0.5, gain: 0.7 });
          break;
      }
    }

    playExplosion() {
      this.init();
      // 三層史詩爆炸：深層地震 Sub-Bass + 中頻爆裂 + 碎片劈啪聲
      this._playTone({ type: 'sine', freqStart: 135, freqEnd: 22, duration: 0.72, gain: 1.0 });
      this._playNoise({ duration: 0.75, filterType: 'lowpass', freqStart: 1800, freqEnd: 55, gain: 0.95 });
      this._playNoise({ duration: 0.45, filterType: 'bandpass', freqStart: 2400, freqEnd: 400, gain: 0.45, delay: 0.08 });
    }

    playHitMarker(isCrit) {
      this.init();
      if (isCrit) {
        this._playTone({ type: 'triangle', freqStart: 1700, freqEnd: 1100, duration: 0.055, gain: 0.4 });
        this._playTone({ type: 'sine', freqStart: 2600, freqEnd: 1900, duration: 0.09, gain: 0.35, delay: 0.025 });
      } else {
        this._playTone({ type: 'triangle', freqStart: 1050, freqEnd: 650, duration: 0.045, gain: 0.28 });
      }
    }

    playSummonAlert() {
      this.init();
      this._playTone({ type: 'sawtooth', freqStart: 520, freqEnd: 880, duration: 0.16, gain: 0.35 });
      this._playTone({ type: 'sawtooth', freqStart: 880, freqEnd: 520, duration: 0.16, gain: 0.35, delay: 0.17 });
    }

    playShieldBlock() {
      this.init();
      this._playTone({ type: 'sine', freqStart: 1200, freqEnd: 480, duration: 0.12, gain: 0.35 });
    }

    /**
     * 隻狼式金屬打鐵彈反音效 (清脆高頻金屬共鳴 + 衝擊)
     */
    playParryClang() {
      this.init();
      // 雙重失諧金屬共鳴 (模擬太刀互擊清脆鐵聲)
      this._playTone({ type: 'triangle', freqStart: 2450, freqEnd: 1780, duration: 0.24, gain: 0.7 });
      this._playTone({ type: 'sine', freqStart: 3680, freqEnd: 2950, duration: 0.28, gain: 0.5 });
      this._playTone({ type: 'sawtooth', freqStart: 920, freqEnd: 420, duration: 0.12, gain: 0.45 });
      this._playNoise({ duration: 0.06, filterType: 'highpass', freqStart: 4200, freqEnd: 2000, gain: 0.55 });
    }

    /**
     * 勇者鬥惡龍元素施法音效
     */
    playMagicCast() {
      this.init();
      this._playTone({ type: 'sine', freqStart: 380, freqEnd: 1120, duration: 0.18, gain: 0.24 });
      this._playTone({ type: 'triangle', freqStart: 560, freqEnd: 1480, duration: 0.16, gain: 0.18, delay: 0.04 });
    }

    /**
     * Boss 破防暈眩音效
     */
    playStagger() {
      this.init();
      this._playTone({ type: 'sawtooth', freqStart: 260, freqEnd: 65, duration: 0.35, gain: 0.65 });
      this._playTone({ type: 'triangle', freqStart: 880, freqEnd: 440, duration: 0.25, gain: 0.4, delay: 0.05 });
    }

    /**
     * 擊毀補給無人機獲得外掛套件音效
     */
    playLootPickup() {
      this.init();
      this._playTone({ type: 'triangle', freqStart: 587.33, freqEnd: 880, duration: 0.12, gain: 0.4 });
      this._playTone({ type: 'sine', freqStart: 880, freqEnd: 1318.5, duration: 0.18, gain: 0.45, delay: 0.09 });
    }

    playPlayerHurt() {
      this.init();
      this._playTone({ type: 'sawtooth', freqStart: 180, freqEnd: 55, duration: 0.22, gain: 0.6 });
    }

    playSwitch() {
      this.init();
      this._playTone({ type: 'sine', freqStart: 560, freqEnd: 880, duration: 0.05, gain: 0.2 });
    }

    playNoEnergy() {
      this.init();
      this._playTone({ type: 'square', freqStart: 180, freqEnd: 120, duration: 0.1, gain: 0.22 });
    }

    playKO() {
      this.init();
      this.stopBGM();
      this.playExplosion();
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        this._playTone({ type: 'triangle', freqStart: freq, freqEnd: freq * 1.02, duration: 0.28, gain: 0.4, delay: 0.18 + idx * 0.09 });
      });
    }
  }

  Game.audio = new SoundEngine();
})(window);
