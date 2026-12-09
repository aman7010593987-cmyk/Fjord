(() => {
  'use strict';

  const WORLD_W = 1200;
  const WORLD_H = 700;
  const STORAGE_KEY = 'g0966_fjord_theodolite_v1';

  // === Procedural Web Audio Synthesizer ===
  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.lastRatchetAt = 0;
      this.lastShatterAt = 0;
      this.lastLockAt = 0;
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
    }

    playTone({ freq = 440, endFreq = null, duration = 0.12, type = 'sine', gain = 0.12, delay = 0 } = {}) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }
      amp.gain.setValueAtTime(0.0001, now);
      amp.gain.linearRampToValueAtTime(gain, now + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playNoise({ duration = 0.25, gain = 0.09, filterFreq = 800, delay = 0 } = {}) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.45));
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      filter.Q.value = 1.2;
      const amp = ctx.createGain();
      amp.gain.value = gain;
      src.connect(filter);
      filter.connect(amp);
      amp.connect(ctx.destination);
      src.start(ctx.currentTime + delay);
    }

    playClick() {
      this.playTone({ freq: 620, endFreq: 420, duration: 0.06, type: 'triangle', gain: 0.08 });
    }

    playRatchet() {
      const now = performance.now();
      if (now - this.lastRatchetAt < 55) return;
      this.lastRatchetAt = now;
      this.playTone({ freq: 240, endFreq: 180, duration: 0.028, type: 'square', gain: 0.03 });
    }

    playLaserToggle(on) {
      if (on) {
        this.playTone({ freq: 280, endFreq: 860, duration: 0.16, type: 'sawtooth', gain: 0.08 });
        this.playTone({ freq: 560, endFreq: 1120, duration: 0.18, type: 'sine', gain: 0.07, delay: 0.03 });
      } else {
        this.playTone({ freq: 640, endFreq: 200, duration: 0.12, type: 'triangle', gain: 0.07 });
      }
    }

    playLockPulse(progress) {
      const now = performance.now();
      if (now - this.lastLockAt < 210) return;
      this.lastLockAt = now;
      const freq = 480 + progress * 440;
      this.playTone({ freq, endFreq: freq * 1.06, duration: 0.09, type: 'sine', gain: 0.06 });
    }

    playShatter() {
      const now = performance.now();
      if (now - this.lastShatterAt < 260) return;
      this.lastShatterAt = now;
      this.playNoise({ duration: 0.18, gain: 0.1, filterFreq: 1600 });
      this.playTone({ freq: 310, endFreq: 110, duration: 0.14, type: 'sawtooth', gain: 0.06 });
    }

    playCalving() {
      this.playTone({ freq: 110, endFreq: 48, duration: 0.42, type: 'triangle', gain: 0.14 });
      this.playNoise({ duration: 0.45, gain: 0.14, filterFreq: 450, delay: 0.06 });
    }

    playVictory() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        this.playTone({ freq: n, duration: 0.34, type: 'triangle', gain: 0.11, delay: idx * 0.09 });
      });
    }

    playGameOver() {
      const notes = [246.94, 207.65, 164.81];
      notes.forEach((n, idx) => {
        this.playTone({ freq: n, endFreq: n * 0.92, duration: 0.35, type: 'sawtooth', gain: 0.08, delay: idx * 0.15 });
      });
    }
  }

  // === Persistence Manager (localStorage) ===
  class StorageManager {
    constructor(totalLevels = 5) {
      this.totalLevels = totalLevels;
      this.data = this.load();
    }

    defaultState() {
      return {
        unlockedLevel: 1,
        bestScores: {},
        stars: {},
        muted: false
      };
    }

    load() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return this.defaultState();
        const parsed = JSON.parse(raw);
        return {
          unlockedLevel: Math.min(this.totalLevels, Math.max(1, Number(parsed.unlockedLevel) || 1)),
          bestScores: parsed.bestScores && typeof parsed.bestScores === 'object' ? parsed.bestScores : {},
          stars: parsed.stars && typeof parsed.stars === 'object' ? parsed.stars : {},
          muted: Boolean(parsed.muted)
        };
      } catch {
        return this.defaultState();
      }
    }

    save() {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      } catch {
        // Ignore quota or private-browsing storage errors gracefully
      }
    }

    isUnlocked(levelNumber) {
      return levelNumber <= this.data.unlockedLevel;
    }

    getBestScore(levelNumber) {
      return Number(this.data.bestScores[levelNumber]) || 0;
    }

    getStars(levelNumber) {
      return Number(this.data.stars[levelNumber]) || 0;
    }

    getTotalScore() {
      let sum = 0;
      for (let i = 1; i <= this.totalLevels; i++) {
        sum += this.getBestScore(i);
      }
      return sum;
    }

    recordCompletion(levelNumber, score, starCount) {
      if (levelNumber >= this.data.unlockedLevel && levelNumber < this.totalLevels) {
        this.data.unlockedLevel = levelNumber + 1;
      }
      if (score > this.getBestScore(levelNumber)) {
        this.data.bestScores[levelNumber] = score;
      }
      if (starCount > this.getStars(levelNumber)) {
        this.data.stars[levelNumber] = starCount;
      }
      this.save();
    }

    setMuted(muted) {
      this.data.muted = Boolean(muted);
      this.save();
    }
  }
})();
