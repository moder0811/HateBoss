/**
 * @file audio.js
 * @description 壓力爆破 FPS — Web Audio API 即時音效合成引擎
 * 📌 功能意圖：不依賴任何外部 MP3/WAV 音檔，透過瀏覽器內建 Web Audio API 即時合成
 *    槍聲、爆炸、巴掌、雷射、命中提示音 (Hit-Marker) 與勝利音效，確保離線雙擊即可暢玩。
 * 💡 學習關鍵字：Web Audio API, OscillatorNode, BiquadFilterNode, Noise Buffer
 */
(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.noiseBuffer = null;
    }

    /**
     * 延遲初始化 AudioContext（瀏覽器規定須在使用者互動後啟動）
     */
    init() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.noiseBuffer = this._createNoiseBuffer(1.5);
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    /**
     * 預先產生白噪音緩衝區，供槍聲與爆炸聲濾波使用
     */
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

    /**
     * 播放濾波白噪音（模擬火藥爆音、氣流、巴掌脆響）
     */
    _playNoise({ duration = 0.15, filterType = 'bandpass', freqStart = 1200, freqEnd = 300, gain = 0.4 }) {
      if (this.muted || !this.ctx || !this.noiseBuffer) return;
      const now = this.ctx.currentTime;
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
      amp.connect(this.ctx.destination);

      src.start(now);
      src.stop(now + duration);
    }

    /**
     * 播放振盪器音調（模擬後座力低頻衝擊、電漿雷射、Hit-Marker）
     */
    _playTone({ type = 'sine', freqStart = 400, freqEnd = 100, duration = 0.1, gain = 0.3, delay = 0 }) {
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
      amp.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + duration);
    }

    playWeapon(weaponId) {
      this.init();
      switch (weaponId) {
        case 'melee':
          this._playNoise({ duration: 0.08, filterType: 'bandpass', freqStart: 2200, freqEnd: 600, gain: 0.55 });
          this._playTone({ type: 'triangle', freqStart: 220, freqEnd: 70, duration: 0.09, gain: 0.45 });
          break;
        case 'pistol':
          this._playNoise({ duration: 0.11, filterType: 'highpass', freqStart: 1500, freqEnd: 400, gain: 0.42 });
          this._playTone({ type: 'sawtooth', freqStart: 320, freqEnd: 60, duration: 0.09, gain: 0.35 });
          break;
        case 'smg':
          this._playNoise({ duration: 0.07, filterType: 'bandpass', freqStart: 1900, freqEnd: 700, gain: 0.3 });
          this._playTone({ type: 'square', freqStart: 260, freqEnd: 85, duration: 0.06, gain: 0.22 });
          break;
        case 'shotgun':
          this._playNoise({ duration: 0.24, filterType: 'lowpass', freqStart: 2600, freqEnd: 180, gain: 0.65 });
          this._playTone({ type: 'sawtooth', freqStart: 180, freqEnd: 35, duration: 0.2, gain: 0.55 });
          break;
        case 'rifle':
          this._playNoise({ duration: 0.1, filterType: 'bandpass', freqStart: 1700, freqEnd: 450, gain: 0.38 });
          this._playTone({ type: 'sawtooth', freqStart: 280, freqEnd: 70, duration: 0.08, gain: 0.3 });
          break;
        case 'grenade':
          this._playTone({ type: 'sine', freqStart: 500, freqEnd: 240, duration: 0.12, gain: 0.25 });
          break;
        case 'rpg':
          this._playNoise({ duration: 0.35, filterType: 'bandpass', freqStart: 900, freqEnd: 220, gain: 0.5 });
          this._playTone({ type: 'sawtooth', freqStart: 150, freqEnd: 55, duration: 0.32, gain: 0.4 });
          break;
        case 'plasma':
          this._playTone({ type: 'sawtooth', freqStart: 1200, freqEnd: 220, duration: 0.12, gain: 0.28 });
          this._playTone({ type: 'sine', freqStart: 880, freqEnd: 180, duration: 0.12, gain: 0.2 });
          break;
        case 'railgun':
          this._playTone({ type: 'sawtooth', freqStart: 2400, freqEnd: 90, duration: 0.3, gain: 0.45 });
          this._playNoise({ duration: 0.25, filterType: 'highpass', freqStart: 3000, freqEnd: 500, gain: 0.45 });
          break;
      }
    }

    playExplosion() {
      this.init();
      this._playNoise({ duration: 0.65, filterType: 'lowpass', freqStart: 1400, freqEnd: 60, gain: 0.85 });
      this._playTone({ type: 'sine', freqStart: 120, freqEnd: 25, duration: 0.55, gain: 0.75 });
    }

    playHitMarker(isCrit) {
      this.init();
      if (isCrit) {
        this._playTone({ type: 'triangle', freqStart: 1500, freqEnd: 950, duration: 0.06, gain: 0.3 });
        this._playTone({ type: 'sine', freqStart: 2200, freqEnd: 1600, duration: 0.08, gain: 0.25, delay: 0.02 });
      } else {
        this._playTone({ type: 'triangle', freqStart: 950, freqEnd: 600, duration: 0.045, gain: 0.2 });
      }
    }

    playPlayerHurt() {
      this.init();
      this._playTone({ type: 'sawtooth', freqStart: 160, freqEnd: 65, duration: 0.18, gain: 0.45 });
    }

    playSwitch() {
      this.init();
      this._playTone({ type: 'sine', freqStart: 520, freqEnd: 780, duration: 0.05, gain: 0.15 });
    }

    playNoEnergy() {
      this.init();
      this._playTone({ type: 'square', freqStart: 180, freqEnd: 130, duration: 0.09, gain: 0.18 });
    }

    playKO() {
      this.init();
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        this._playTone({ type: 'triangle', freqStart: freq, freqEnd: freq * 1.02, duration: 0.22, gain: 0.28, delay: idx * 0.09 });
      });
    }
  }

  Game.audio = new SoundEngine();
})(window);
