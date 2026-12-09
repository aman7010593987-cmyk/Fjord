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

  // === Geometry & Raycasting Utilities ===
  const MathUtil = {
    clamp(val, min, max) {
      return Math.max(min, Math.min(max, val));
    },

    lerp(a, b, t) {
      return a + (b - a) * t;
    },

    degToRad(deg) {
      return (deg * Math.PI) / 180;
    },

    radToDeg(rad) {
      return (rad * 180) / Math.PI;
    },

    wrapAngleDeg(deg) {
      let a = ((deg + 180) % 360 + 360) % 360 - 180;
      return a === -180 ? 180 : a;
    },

    formatTime(seconds) {
      const s = Math.max(0, Math.ceil(seconds));
      const m = Math.floor(s / 60);
      const rem = s % 60;
      return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
    },

    raySegmentIntersect(ox, oy, dx, dy, x1, y1, x2, y2) {
      const sx = x2 - x1;
      const sy = y2 - y1;
      const denom = dx * sy - dy * sx;
      if (Math.abs(denom) < 1e-8) return null;
      const qpx = x1 - ox;
      const qpy = y1 - oy;
      const t = (qpx * sy - qpy * sx) / denom;
      const u = (qpx * dy - qpy * dx) / denom;
      if (t >= 0.5 && u >= 0 && u <= 1) {
        const len = Math.hypot(sx, sy) || 1;
        let nx = -sy / len;
        let ny = sx / len;
        if (nx * dx + ny * dy > 0) {
          nx = -nx;
          ny = -ny;
        }
        return { t, x: ox + dx * t, y: oy + dy * t, nx, ny };
      }
      return null;
    },

    rayPolygonIntersect(ox, oy, dx, dy, points) {
      let best = null;
      for (let i = 0; i < points.length; i++) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        const hit = this.raySegmentIntersect(ox, oy, dx, dy, a.x, a.y, b.x, b.y);
        if (hit && (!best || hit.t < best.t)) {
          best = hit;
        }
      }
      return best;
    },

    rayCircleIntersect(ox, oy, dx, dy, cx, cy, r) {
      const fx = ox - cx;
      const fy = oy - cy;
      const a = dx * dx + dy * dy;
      const b = 2 * (fx * dx + fy * dy);
      const c = fx * fx + fy * fy - r * r;
      const disc = b * b - 4 * a * c;
      if (disc < 0) return null;
      const sqrtD = Math.sqrt(disc);
      const t1 = (-b - sqrtD) / (2 * a);
      const t2 = (-b + sqrtD) / (2 * a);
      const t = t1 >= 0.5 ? t1 : (t2 >= 0.5 ? t2 : -1);
      if (t < 0) return null;
      const hx = ox + dx * t;
      const hy = oy + dy * t;
      const len = Math.hypot(hx - cx, hy - cy) || 1;
      return { t, x: hx, y: hy, nx: (hx - cx) / len, ny: (hy - cy) / len };
    },

    rayWorldBounds(ox, oy, dx, dy) {
      const bounds = [
        { x: 0, y: 0 },
        { x: WORLD_W, y: 0 },
        { x: WORLD_W, y: WORLD_H },
        { x: 0, y: WORLD_H }
      ];
      return this.rayPolygonIntersect(ox, oy, dx, dy, bounds);
    }
  };

  // === Level Definitions (5 Progressive Fjord Sectors) ===
  const LEVELS = [
    {
      number: 1,
      name: 'The Basics',
      subtitle: 'Learn theodolite alignment and build a straight laser viaduct.',
      hint: 'Aim scope with Mouse or A/D (Q/E fine), slide with W/S, press Space to Fire Laser.',
      timeLimit: 90,
      lockDuration: 0.9,
      thermal: { enabled: false, baseTemp: -4, period: 16, minTemp: -4, maxTemp: -4, ampX: 0, ampY: 0, driftDeg: 0 },
      floes: [
        { x: 90, y: 205, w: 175, h: 380, expandAxisX: 1, expandAxisY: 0 }
      ],
      rigs: [
        { id: 1, label: 'RIG-1', floeIndex: 0, baseX: 225, railY1: 240, railY2: 550, startT: 0.22, startAngle: -16, minAngle: -52, maxAngle: 52 }
      ],
      targets: [
        { id: 1, label: 'PIER-A', x: 1015, y: 410, radius: 24, assignedRig: 1 }
      ],
      obstacles: [
        {
          type: 'rock',
          points: [
            { x: 560, y: 155 }, { x: 645, y: 162 }, { x: 668, y: 235 }, { x: 590, y: 248 }, { x: 545, y: 210 }
          ]
        },
        {
          type: 'rock',
          points: [
            { x: 585, y: 548 }, { x: 675, y: 560 }, { x: 695, y: 645 }, { x: 575, y: 655 }, { x: 555, y: 590 }
          ]
        }
      ],
      icebergs: [],
      calving: { enabled: false, interval: 10, warningSec: 2.2, zones: [] },
      starThresholds: { three: 55, two: 28 }
    },
    {
      number: 2,
      name: 'Split Channels',
      subtitle: 'Align dual targets across two separate lanes.',
      hint: 'Switch rigs with 1 / 2 or Tab. Slide each rig past its rock spire and bridge both lanes simultaneously.',
      timeLimit: 110,
      lockDuration: 1.0,
      thermal: { enabled: false, baseTemp: -6, period: 16, minTemp: -6, maxTemp: -6, ampX: 0, ampY: 0, driftDeg: 0 },
      floes: [
        { x: 85, y: 170, w: 175, h: 205, expandAxisX: 1, expandAxisY: -0.4 },
        { x: 85, y: 425, w: 175, h: 210, expandAxisX: 1, expandAxisY: 0.4 }
      ],
      rigs: [
        { id: 1, label: 'NORTH', floeIndex: 0, baseX: 222, railY1: 195, railY2: 348, startT: 0.2, startAngle: 14, minAngle: -52, maxAngle: 52 },
        { id: 2, label: 'SOUTH', floeIndex: 1, baseX: 222, railY1: 452, railY2: 608, startT: 0.8, startAngle: -14, minAngle: -52, maxAngle: 52 }
      ],
      targets: [
        { id: 1, label: 'NORTH PIER', x: 1015, y: 250, radius: 22, assignedRig: 1 },
        { id: 2, label: 'SOUTH PIER', x: 1015, y: 545, radius: 22, assignedRig: 2 }
      ],
      obstacles: [
        {
          type: 'rock',
          points: [
            { x: 495, y: 362 }, { x: 695, y: 356 }, { x: 718, y: 405 }, { x: 682, y: 442 }, { x: 505, y: 436 }, { x: 478, y: 398 }
          ]
        },
        {
          type: 'rock',
          points: [
            { x: 632, y: 160 }, { x: 715, y: 168 }, { x: 706, y: 258 }, { x: 642, y: 262 }, { x: 618, y: 212 }
          ]
        },
        {
          type: 'rock',
          points: [
            { x: 515, y: 528 }, { x: 602, y: 534 }, { x: 594, y: 638 }, { x: 510, y: 642 }, { x: 496, y: 582 }
          ]
        }
      ],
      icebergs: [],
      calving: { enabled: false, interval: 10, warningSec: 2.2, zones: [] },
      starThresholds: { three: 60, two: 30 }
    },
    {
      number: 3,
      name: 'Temperature Shift',
      subtitle: 'Handle expansion and contraction cycles while aligning scopes.',
      hint: 'Freeze (-16°C) expands floes inward; Thaw (+6°C) contracts them. Compensate with Q/E or mouse as floes drift.',
      timeLimit: 120,
      lockDuration: 1.05,
      thermal: { enabled: true, baseTemp: -5, period: 14, minTemp: -16, maxTemp: 6, ampX: 24, ampY: 20, driftDeg: 2.2 },
      floes: [
        { x: 85, y: 175, w: 175, h: 195, expandAxisX: 1, expandAxisY: -0.75 },
        { x: 85, y: 425, w: 175, h: 205, expandAxisX: 1, expandAxisY: 0.75 }
      ],
      rigs: [
        { id: 1, label: 'NORTH', floeIndex: 0, baseX: 222, railY1: 202, railY2: 342, startT: 0.45, startAngle: 8, minAngle: -52, maxAngle: 52 },
        { id: 2, label: 'SOUTH', floeIndex: 1, baseX: 222, railY1: 452, railY2: 595, startT: 0.55, startAngle: -8, minAngle: -52, maxAngle: 52 }
      ],
      targets: [
        { id: 1, label: 'NORTH PIER', x: 1015, y: 245, radius: 22, assignedRig: 1 },
        { id: 2, label: 'SOUTH PIER', x: 1015, y: 545, radius: 22, assignedRig: 2 }
      ],
      obstacles: [
        {
          type: 'rock',
          points: [
            { x: 545, y: 362 }, { x: 668, y: 356 }, { x: 690, y: 400 }, { x: 662, y: 440 }, { x: 552, y: 434 }, { x: 528, y: 398 }
          ]
        },
        {
          type: 'rock',
          points: [
            { x: 805, y: 372 }, { x: 870, y: 368 }, { x: 882, y: 412 }, { x: 855, y: 432 }, { x: 798, y: 420 }
          ]
        }
      ],
      icebergs: [],
      calving: { enabled: false, interval: 10, warningSec: 2.2, zones: [] },
      starThresholds: { three: 58, two: 28 }
    },
    {
      number: 4,
      name: 'Iceberg Danger',
      subtitle: 'Avoid moving and calving icebergs while completing the viaduct.',
      hint: 'Watch for amber calving cracks up north. Slide rigs or cut beams (Space) if an iceberg crosses your lane!',
      timeLimit: 125,
      lockDuration: 1.0,
      thermal: { enabled: false, baseTemp: -7, period: 16, minTemp: -7, maxTemp: -7, ampX: 0, ampY: 0, driftDeg: 0 },
      floes: [
        { x: 85, y: 175, w: 175, h: 205, expandAxisX: 1, expandAxisY: -0.3 },
        { x: 85, y: 420, w: 175, h: 215, expandAxisX: 1, expandAxisY: 0.3 }
      ],
      rigs: [
        { id: 1, label: 'NORTH', floeIndex: 0, baseX: 222, railY1: 198, railY2: 358, startT: 0.5, startAngle: 0, minAngle: -52, maxAngle: 52 },
        { id: 2, label: 'SOUTH', floeIndex: 1, baseX: 222, railY1: 442, railY2: 604, startT: 0.5, startAngle: 0, minAngle: -52, maxAngle: 52 }
      ],
      targets: [
        { id: 1, label: 'NORTH PIER', x: 1015, y: 255, radius: 22, assignedRig: 1 },
        { id: 2, label: 'SOUTH PIER', x: 1015, y: 535, radius: 22, assignedRig: 2 }
      ],
      obstacles: [
        {
          type: 'rock',
          points: [
            { x: 585, y: 374 }, { x: 652, y: 368 }, { x: 668, y: 405 }, { x: 642, y: 428 }, { x: 578, y: 418 }
          ]
        }
      ],
      icebergs: [
        { x: 425, y: 210, vy: 52, rx: 28, ry: 34, seed: 1 },
        { x: 625, y: 510, vy: 58, rx: 30, ry: 36, seed: 2 },
        { x: 810, y: 320, vy: 48, rx: 26, ry: 32, seed: 3 }
      ],
      calving: {
        enabled: true,
        interval: 8.5,
        warningSec: 2.2,
        zones: [
          { x: 525, rx: 25, ry: 30, vy: 64 }
        ]
      },
      starThresholds: { three: 56, two: 26 }
    },
    {
      number: 5,
      name: 'Fjord Master',
      subtitle: 'Combine dual targets, temperature changes, moving icebergs and tighter time limits.',
      hint: 'Mastery sector: weave past basalt spires, counter thermal drift, time calving bergs, and beat the 95s clock!',
      timeLimit: 95,
      lockDuration: 1.1,
      thermal: { enabled: true, baseTemp: -5, period: 12, minTemp: -18, maxTemp: 8, ampX: 22, ampY: 18, driftDeg: 2.4 },
      floes: [
        { x: 85, y: 170, w: 175, h: 195, expandAxisX: 1, expandAxisY: -0.75 },
        { x: 85, y: 430, w: 175, h: 195, expandAxisX: 1, expandAxisY: 0.75 }
      ],
      rigs: [
        { id: 1, label: 'NORTH', floeIndex: 0, baseX: 222, railY1: 195, railY2: 348, startT: 0.25, startAngle: 12, minAngle: -54, maxAngle: 54 },
        { id: 2, label: 'SOUTH', floeIndex: 1, baseX: 222, railY1: 452, railY2: 604, startT: 0.75, startAngle: -12, minAngle: -54, maxAngle: 54 }
      ],
      targets: [
        { id: 1, label: 'NORTH PIER', x: 1015, y: 240, radius: 21, assignedRig: 1 },
        { id: 2, label: 'SOUTH PIER', x: 1015, y: 550, radius: 21, assignedRig: 2 }
      ],
      obstacles: [
        {
          type: 'rock',
          points: [
            { x: 528, y: 358 }, { x: 642, y: 354 }, { x: 662, y: 398 }, { x: 636, y: 436 }, { x: 534, y: 432 }, { x: 510, y: 395 }
          ]
        },
        {
          type: 'rock',
          points: [
            { x: 686, y: 162 }, { x: 748, y: 168 }, { x: 742, y: 226 }, { x: 682, y: 222 }
          ]
        },
        {
          type: 'rock',
          points: [
            { x: 456, y: 568 }, { x: 520, y: 572 }, { x: 515, y: 642 }, { x: 452, y: 638 }
          ]
        }
      ],
      icebergs: [
        { x: 418, y: 245, vy: 56, rx: 25, ry: 30, seed: 4 },
        { x: 615, y: 540, vy: 62, rx: 26, ry: 32, seed: 5 },
        { x: 830, y: 370, vy: 54, rx: 24, ry: 28, seed: 6 }
      ],
      calving: {
        enabled: true,
        interval: 7.5,
        warningSec: 2.1,
        zones: [
          { x: 740, rx: 24, ry: 28, vy: 68 },
          { x: 510, rx: 23, ry: 27, vy: 64 }
        ]
      },
      starThresholds: { three: 40, two: 18 }
    }
  ];
})();
