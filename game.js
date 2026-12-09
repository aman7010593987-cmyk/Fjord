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

  // === Scenery & World Renderer ===
  class FjordRenderer {
    constructor() {
      this.stars = Array.from({ length: 48 }, (_, i) => ({
        x: ((i * 197 + 43) % WORLD_W),
        y: ((i * 71 + 19) % 108),
        r: (i % 3 === 0 ? 1.5 : 0.9),
        phase: i * 0.7
      }));
    }

    drawBackdrop(ctx, time, thermalRatio) {
      // Polar sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, 155);
      skyGrad.addColorStop(0, '#05101d');
      skyGrad.addColorStop(0.55, '#0c2742');
      skyGrad.addColorStop(1, '#194563');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, WORLD_W, 155);

      // Subtle Arctic stars
      for (const s of this.stars) {
        const alpha = 0.35 + 0.35 * Math.sin(time * 1.4 + s.phase);
        ctx.fillStyle = `rgba(218, 244, 255, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Shimmering Aurora Borealis ribbons
      ctx.save();
      for (let band = 0; band < 2; band++) {
        ctx.beginPath();
        const baseY = 38 + band * 22;
        ctx.moveTo(0, baseY);
        for (let x = 0; x <= WORLD_W; x += 60) {
          const wave = Math.sin(x * 0.006 + time * (0.45 + band * 0.15) + band) * 14;
          ctx.lineTo(x, baseY + wave);
        }
        ctx.lineTo(WORLD_W, 0);
        ctx.lineTo(0, 0);
        ctx.closePath();
        const aurGrad = ctx.createLinearGradient(0, 0, 0, baseY + 25);
        aurGrad.addColorStop(0, 'rgba(62, 247, 212, 0)');
        aurGrad.addColorStop(0.7, band === 0 ? 'rgba(62, 247, 212, 0.12)' : 'rgba(88, 213, 255, 0.09)');
        aurGrad.addColorStop(1, 'rgba(62, 247, 212, 0)');
        ctx.fillStyle = aurGrad;
        ctx.fill();
      }
      ctx.restore();

      // Distant fjord mountain range
      const farPeaks = [
        [0, 138], [85, 76], [175, 112], [270, 56], [365, 108], [465, 68],
        [580, 118], [685, 58], [790, 102], [900, 62], [1010, 104], [1110, 66], [1200, 118], [1200, 150], [0, 150]
      ];
      ctx.fillStyle = '#0d2238';
      ctx.beginPath();
      farPeaks.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.closePath();
      ctx.fill();

      // Foreground snow-capped glacier cliffs on northern horizon
      const nearRidge = [
        [0, 146], [115, 102], [230, 128], [345, 92], [455, 124], [575, 96],
        [695, 130], [815, 90], [945, 124], [1065, 94], [1200, 132], [1200, 154], [0, 154]
      ];
      ctx.fillStyle = '#153450';
      ctx.beginPath();
      nearRidge.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.closePath();
      ctx.fill();

      // Snow rim along northern glacier shelf
      ctx.strokeStyle = thermalRatio < 0 ? 'rgba(182, 238, 255, 0.55)' : 'rgba(218, 236, 248, 0.42)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      nearRidge.slice(0, 11).forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();

      // Northern icy shelf lip overlooking the fjord channel
      const shelfGrad = ctx.createLinearGradient(0, 144, 0, 164);
      shelfGrad.addColorStop(0, '#5a93b8');
      shelfGrad.addColorStop(1, '#265475');
      ctx.fillStyle = shelfGrad;
      ctx.fillRect(0, 144, WORLD_W, 18);
    }

    drawWater(ctx, time, ripples) {
      const waterGrad = ctx.createLinearGradient(0, 158, 0, WORLD_H);
      waterGrad.addColorStop(0, '#0c354c');
      waterGrad.addColorStop(0.45, '#092a3d');
      waterGrad.addColorStop(1, '#061c2a');
      ctx.fillStyle = waterGrad;
      ctx.fillRect(0, 158, WORLD_W, WORLD_H - 158);

      // Subtle vertical fjord current lanes
      ctx.save();
      for (let lane = 0; lane < 18; lane++) {
        const lx = 180 + lane * 48 + Math.sin(time * 0.4 + lane) * 6;
        const speed = 28 + (lane % 3) * 10;
        for (let k = 0; k < 5; k++) {
          const ly = 168 + ((k * 118 + time * speed + lane * 47) % (WORLD_H - 170));
          const len = 24 + ((lane + k) % 3) * 16;
          ctx.strokeStyle = 'rgba(130, 215, 240, 0.08)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(lx + Math.sin(ly * 0.03) * 4, ly + len);
          ctx.stroke();
        }
      }

      // Horizontal wave crest glints
      for (let i = 0; i < 24; i++) {
        const wx = 175 + ((i * 139 + time * 11) % 830);
        const wy = 175 + ((i * 83) % 500);
        const shimmer = 0.05 + 0.07 * Math.sin(time * 2.1 + i);
        ctx.strokeStyle = `rgba(176, 238, 255, ${shimmer.toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.quadraticCurveTo(wx + 16, wy - 3, wx + 32, wy);
        ctx.stroke();
      }

      // Expanding calving & iceberg wake ripples
      for (const r of ripples) {
        const alpha = Math.max(0, 1 - r.age / r.life) * 0.45;
        ctx.strokeStyle = `rgba(176, 242, 255, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, r.radius, r.radius * 0.55, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    computeThermalState(level, elapsed) {
      const th = level.thermal;
      if (!th.enabled) {
        return {
          tempC: th.baseTemp,
          expansion: 0,
          dx: 0,
          dy: 0,
          driftDeg: 0,
          norm: 0.35,
          phaseLabel: 'STABLE'
        };
      }
      const angle = (elapsed / th.period) * Math.PI * 2;
      const wave = Math.sin(angle); // -1 = deep freeze, +1 = thaw
      const slope = Math.cos(angle);
      const expansion = -wave; // +1 = expanded (freeze), -1 = contracted (thaw)
      const tempC = MathUtil.lerp(th.minTemp, th.maxTemp, (wave + 1) * 0.5);
      let phaseLabel = wave < 0 ? 'PEAK FREEZE' : 'PEAK THAW';
      if (slope < -0.2) phaseLabel = 'FREEZING · EXPAND';
      else if (slope > 0.2) phaseLabel = 'THAWING · CONTRACT';
      return {
        tempC,
        expansion,
        dx: expansion * th.ampX,
        dy: expansion * th.ampY,
        driftDeg: wave * th.driftDeg,
        norm: (wave + 1) * 0.5,
        phaseLabel
      };
    }

    getFloeRect(floe, thermal) {
      const shiftX = thermal.dx * floe.expandAxisX;
      const shiftY = thermal.dy * floe.expandAxisY;
      return {
        x: floe.x,
        y: floe.y + shiftY * 0.45,
        w: Math.max(120, floe.w + shiftX),
        h: Math.max(130, floe.h + thermal.expansion * 12),
        rigOffsetX: shiftX,
        rigOffsetY: shiftY
      };
    }

    drawShorelinesAndFloes(ctx, level, thermal) {
      // Western glacier wall
      const westGrad = ctx.createLinearGradient(0, 155, 115, 155);
      westGrad.addColorStop(0, '#10293e');
      westGrad.addColorStop(0.75, '#1b415e');
      westGrad.addColorStop(1, '#2b6186');
      ctx.fillStyle = westGrad;
      ctx.beginPath();
      ctx.moveTo(0, 156);
      ctx.lineTo(108, 156);
      ctx.lineTo(96, 260);
      ctx.lineTo(114, 370);
      ctx.lineTo(98, 490);
      ctx.lineTo(110, 620);
      ctx.lineTo(94, WORLD_H);
      ctx.lineTo(0, WORLD_H);
      ctx.closePath();
      ctx.fill();

      // Eastern basalt cliff shore
      const eastGrad = ctx.createLinearGradient(1045, 155, WORLD_W, 155);
      eastGrad.addColorStop(0, '#1d2d3d');
      eastGrad.addColorStop(0.3, '#142230');
      eastGrad.addColorStop(1, '#0b1520');
      ctx.fillStyle = eastGrad;
      ctx.beginPath();
      ctx.moveTo(WORLD_W, 156);
      ctx.lineTo(1058, 156);
      ctx.lineTo(1042, 235);
      ctx.lineTo(1062, 345);
      ctx.lineTo(1038, 455);
      ctx.lineTo(1056, 565);
      ctx.lineTo(1040, WORLD_H);
      ctx.lineTo(WORLD_W, WORLD_H);
      ctx.closePath();
      ctx.fill();

      // Highlight rock cliff rim on East shore
      ctx.strokeStyle = 'rgba(130, 195, 225, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(1058, 156);
      ctx.lineTo(1042, 235);
      ctx.lineTo(1062, 345);
      ctx.lineTo(1038, 455);
      ctx.lineTo(1056, 565);
      ctx.lineTo(1040, WORLD_H);
      ctx.stroke();

      // Floating Glacier Floes carrying Theodolite Rigs
      level.floes.forEach((floe, idx) => {
        const rect = this.getFloeRect(floe, thermal);
        const x0 = rect.x;
        const y0 = rect.y;
        const x1 = rect.x + rect.w;
        const y1 = rect.y + rect.h;
        const poly = [
          { x: x0 + 8, y: y0 + 10 },
          { x: x1 - 14, y: y0 },
          { x: x1, y: y0 + 28 },
          { x: x1 - 6, y: y0 + rect.h * 0.5 },
          { x: x1, y: y1 - 24 },
          { x: x1 - 16, y: y1 },
          { x: x0 + 10, y: y1 - 8 }
        ];

        // Subsurface glacial shelf shadow
        ctx.fillStyle = 'rgba(54, 156, 196, 0.2)';
        ctx.beginPath();
        poly.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x + 8, p.y + 8) : ctx.lineTo(p.x + 8, p.y + 8)));
        ctx.closePath();
        ctx.fill();

        // Main crystalline glacier surface
        const floeGrad = ctx.createLinearGradient(x0, y0, x1, y1);
        floeGrad.addColorStop(0, '#c2ebfa');
        floeGrad.addColorStop(0.55, '#96d3ec');
        floeGrad.addColorStop(1, '#68adc9');
        ctx.fillStyle = floeGrad;
        ctx.beginPath();
        poly.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.closePath();
        ctx.fill();

        // Thermal stress outline (cyan frost on freeze, warm amber on thaw)
        if (level.thermal.enabled) {
          ctx.strokeStyle = thermal.expansion >= 0
            ? `rgba(158, 240, 255, ${(0.45 + 0.4 * thermal.expansion).toFixed(2)})`
            : `rgba(255, 166, 92, ${(0.45 + 0.4 * -thermal.expansion).toFixed(2)})`;
          ctx.lineWidth = 3;
        } else {
          ctx.strokeStyle = 'rgba(215, 246, 255, 0.65)';
          ctx.lineWidth = 2;
        }
        ctx.stroke();

        // Crevasse facet lines
        ctx.strokeStyle = 'rgba(22, 74, 104, 0.28)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x0 + 26, y0 + rect.h * 0.26);
        ctx.lineTo(x0 + rect.w * 0.62, y0 + rect.h * 0.34);
        ctx.lineTo(x0 + rect.w * 0.48, y0 + rect.h * 0.56);
        ctx.moveTo(x0 + 34, y0 + rect.h * 0.72);
        ctx.lineTo(x0 + rect.w * 0.7, y0 + rect.h * 0.64);
        ctx.stroke();

        // Floe tether struts to West shore
        ctx.strokeStyle = 'rgba(130, 190, 215, 0.4)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(96, y0 + 28 + idx * 4);
        ctx.lineTo(x0 + 18, y0 + 28);
        ctx.moveTo(96, y1 - 28);
        ctx.lineTo(x0 + 18, y1 - 28);
        ctx.stroke();
      });
    }

    drawObstacles(ctx, level) {
      for (const obs of level.obstacles) {
        const pts = obs.points;
        if (!pts.length) continue;

        // Water foam halo
        ctx.save();
        ctx.strokeStyle = 'rgba(150, 226, 250, 0.24)';
        ctx.lineWidth = 7;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.closePath();
        ctx.stroke();

        // Basalt rock body
        const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
        const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
        const rockGrad = ctx.createRadialGradient(cx - 10, cy - 10, 8, cx, cy, 95);
        rockGrad.addColorStop(0, '#3e5367');
        rockGrad.addColorStop(0.65, '#243444');
        rockGrad.addColorStop(1, '#14202b');
        ctx.fillStyle = rockGrad;
        ctx.beginPath();
        pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#5f7d99';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Snow ridge accent inside sea-stack
        ctx.fillStyle = 'rgba(218, 240, 252, 0.25)';
        ctx.beginPath();
        pts.forEach((p, i) => {
          const ix = MathUtil.lerp(p.x, cx, 0.42);
          const iy = MathUtil.lerp(p.y, cy - 4, 0.42);
          if (i === 0) ctx.moveTo(ix, iy);
          else ctx.lineTo(ix, iy);
        });
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    drawTargets(ctx, targets, time) {
      for (const t of targets) {
        ctx.save();
        // Anchored pier platform connecting target to east cliff
        ctx.fillStyle = '#25394d';
        ctx.strokeStyle = '#4e7396';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(t.x - 10, t.y - 26, 78, 52, 8);
        ctx.fill();
        ctx.stroke();

        // Outer receptor ring
        const pulse = t.isLit ? 1 + 0.08 * Math.sin(time * 12) : 1;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.radius * pulse, 0, Math.PI * 2);
        ctx.fillStyle = t.isLit ? 'rgba(62, 247, 212, 0.22)' : 'rgba(15, 36, 56, 0.9)';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = t.isLit ? '#3ef7d4' : '#f2bc52';
        ctx.stroke();

        // Lock progress arc
        if (t.lockProgress > 0.01) {
          ctx.beginPath();
          ctx.arc(
            t.x,
            t.y,
            t.radius + 6,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * MathUtil.clamp(t.lockProgress, 0, 1)
          );
          ctx.strokeStyle = t.lockProgress >= 0.99 ? '#4bf5a8' : '#3ef7d4';
          ctx.lineWidth = 4;
          ctx.stroke();
        }

        // Inner crystal core
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + time * (t.isLit ? 1.8 : 0.35);
          const rx = t.x + Math.cos(a) * 10;
          const ry = t.y + Math.sin(a) * 10;
          if (i === 0) ctx.moveTo(rx, ry);
          else ctx.lineTo(rx, ry);
        }
        ctx.closePath();
        ctx.fillStyle = t.isLit ? '#aefcf0' : '#f2bc52';
        ctx.fill();

        // Label
        ctx.font = '600 11px ui-monospace, Consolas, monospace';
        ctx.fillStyle = t.isLit ? '#aefcf0' : '#d6eaf8';
        ctx.textAlign = 'center';
        ctx.fillText(t.label, t.x + 14, t.y - t.radius - 12);
        ctx.restore();
      }
    }

    getRigWorldPosition(rig, level, thermal) {
      const floe = level.floes[rig.floeIndex];
      const floeRect = this.getFloeRect(floe, thermal);
      const y1 = rig.railY1 + floeRect.rigOffsetY * 0.5;
      const y2 = rig.railY2 + floeRect.rigOffsetY * 0.5;
      return {
        x: rig.baseX + floeRect.rigOffsetX,
        y: MathUtil.lerp(y1, y2, rig.railT),
        railY1: y1,
        railY2: y2
      };
    }

    drawRigs(ctx, rigs, activeRigId, level, thermal, time) {
      for (const rig of rigs) {
        const pos = this.getRigWorldPosition(rig, level, thermal);
        const isActive = rig.id === activeRigId;
        const effectiveDeg = rig.angleDeg + (level.thermal.enabled ? thermal.driftDeg : 0);
        const rad = MathUtil.degToRad(effectiveDeg);

        ctx.save();
        // Survey rail track embedded on glacier floe
        ctx.strokeStyle = 'rgba(26, 62, 88, 0.72)';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.railY1);
        ctx.lineTo(pos.x, pos.railY2);
        ctx.stroke();

        ctx.strokeStyle = isActive ? 'rgba(242, 188, 82, 0.75)' : 'rgba(130, 178, 206, 0.45)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.railY1);
        ctx.lineTo(pos.x, pos.railY2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Active selection halo
        if (isActive) {
          const haloR = 30 + Math.sin(time * 4) * 2;
          ctx.strokeStyle = 'rgba(242, 188, 82, 0.6)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, haloR, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Optical sightline preview (when laser off, or subtle vernier guide)
        if (!rig.laserOn) {
          ctx.save();
          ctx.strokeStyle = isActive ? 'rgba(242, 188, 82, 0.34)' : 'rgba(158, 232, 255, 0.14)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([7, 8]);
          ctx.beginPath();
          ctx.moveTo(pos.x, pos.y);
          ctx.lineTo(pos.x + Math.cos(rad) * 320, pos.y + Math.sin(rad) * 320);
          ctx.stroke();
          ctx.restore();
        }

        // Theodolite tripod base & leveling plate
        ctx.fillStyle = '#1b3044';
        ctx.strokeStyle = isActive ? '#f2bc52' : '#7ea9c8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Brass vernier degree arc
        ctx.strokeStyle = 'rgba(242, 188, 82, 0.5)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 23, MathUtil.degToRad(rig.minAngle), MathUtil.degToRad(rig.maxAngle));
        ctx.stroke();

        // Rotating transit scope barrel
        ctx.translate(pos.x, pos.y);
        ctx.rotate(rad);

        ctx.fillStyle = '#c89436';
        ctx.strokeStyle = '#ffe39b';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(-12, -6, 36, 12, 3);
        ctx.fill();
        ctx.stroke();

        // Eyepiece & Objective lens
        ctx.fillStyle = '#25394d';
        ctx.fillRect(-15, -4, 6, 8);
        ctx.fillStyle = rig.laserOn ? '#3ef7d4' : '#7ae7ff';
        ctx.beginPath();
        ctx.arc(24, 0, 4.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();

        // Rig badge with high-contrast backing pill
        ctx.save();
        ctx.font = '700 11px ui-monospace, Consolas, monospace';
        const badgeText = `${rig.id}:${rig.label}`;
        const textW = ctx.measureText(badgeText).width;
        const pillW = textW + 12;
        const pillH = 18;
        const pillX = pos.x - pillW * 0.5;
        const pillY = pos.y - 44;
        ctx.fillStyle = 'rgba(6, 19, 34, 0.86)';
        ctx.strokeStyle = isActive ? 'rgba(242, 188, 82, 0.9)' : 'rgba(120, 200, 235, 0.5)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, pillH, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isActive ? '#f2bc52' : '#e6f6ff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, pos.x, pillY + pillH * 0.5 + 0.5);
        ctx.restore();
      }
    }
  }

  // === Iceberg & Glacier Calving System ===
  class IcebergSystem {
    constructor() {
      this.bergs = [];
      this.calveTimer = 0;
      this.calveZoneIdx = 0;
      this.activeWarning = null;
    }

    init(level) {
      this.bergs = (level.icebergs || []).map((cfg) => this.createBerg(cfg, true));
      this.calveTimer = level.calving && level.calving.enabled ? level.calving.interval * 0.45 : 0;
      this.calveZoneIdx = 0;
      this.activeWarning = null;
    }

    createBerg(cfg, persistent) {
      const vertices = [];
      const count = 7;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const jitter = 0.78 + 0.34 * Math.abs(Math.sin(cfg.seed * 7.13 + i * 2.41));
        vertices.push({
          ox: Math.cos(a) * cfg.rx * jitter,
          oy: Math.sin(a) * cfg.ry * jitter
        });
      }
      return {
        x: cfg.x,
        y: cfg.y,
        rx: cfg.rx,
        ry: cfg.ry,
        vy: cfg.vy,
        seed: cfg.seed || 1,
        persistent,
        wobblePhase: (cfg.seed || 1) * 1.7,
        vertices
      };
    }

    getWorldPolygon(berg, time) {
      const swayX = Math.sin(time * 1.1 + berg.wobblePhase) * 4;
      return berg.vertices.map((v) => ({
        x: berg.x + swayX + v.ox,
        y: berg.y + v.oy
      }));
    }

    update(dt, level, time, onCalveSpawn, onWake) {
      for (let i = this.bergs.length - 1; i >= 0; i--) {
        const b = this.bergs[i];
        b.y += b.vy * dt;
        if (Math.random() < dt * 2.2 && onWake) {
          onWake(b.x, b.y - b.ry * 0.65);
        }
        if (b.y - b.ry > WORLD_H + 35) {
          if (b.persistent) {
            b.y = 148 - b.ry;
          } else {
            this.bergs.splice(i, 1);
          }
        }
      }

      const calv = level.calving;
      if (!calv || !calv.enabled || !calv.zones.length) return;

      this.calveTimer -= dt;
      if (!this.activeWarning && this.calveTimer <= calv.warningSec) {
        const zone = calv.zones[this.calveZoneIdx % calv.zones.length];
        this.activeWarning = {
          zone,
          remaining: Math.max(0.2, this.calveTimer),
          total: calv.warningSec
        };
      } else if (this.activeWarning) {
        this.activeWarning.remaining = Math.max(0, this.calveTimer);
      }

      if (this.calveTimer <= 0) {
        const zone = calv.zones[this.calveZoneIdx % calv.zones.length];
        this.calveZoneIdx += 1;
        this.activeWarning = null;
        this.calveTimer = calv.interval;
        const spawned = this.createBerg(
          {
            x: zone.x,
            y: 162,
            rx: zone.rx,
            ry: zone.ry,
            vy: zone.vy,
            seed: this.calveZoneIdx + Math.floor(time)
          },
          false
        );
        this.bergs.push(spawned);
        if (onCalveSpawn) onCalveSpawn(zone.x, 166);
      }
    }

    draw(ctx, time) {
      // Draw calving telegraph on northern shelf
      if (this.activeWarning) {
        const { zone, remaining, total } = this.activeWarning;
        const urgency = 1 - remaining / total;
        ctx.save();
        ctx.fillStyle = `rgba(255, 168, 76, ${(0.18 + 0.25 * urgency).toFixed(2)})`;
        ctx.fillRect(zone.x - zone.rx - 8, 144, (zone.rx + 8) * 2, 22);

        ctx.strokeStyle = `rgba(255, 200, 110, ${(0.55 + 0.45 * Math.sin(time * 18)).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(zone.x, 166);
        ctx.lineTo(zone.x, 260);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.font = '700 10px ui-monospace, Consolas, monospace';
        ctx.fillStyle = '#ffd58a';
        ctx.textAlign = 'center';
        ctx.fillText('CALVING!', zone.x, 138);
        ctx.restore();
      }

      // Draw drifting icebergs
      for (const b of this.bergs) {
        const poly = this.getWorldPolygon(b, time);
        ctx.save();

        // Underwater ice shelf glow
        ctx.fillStyle = 'rgba(72, 178, 212, 0.22)';
        ctx.beginPath();
        poly.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x + 5, p.y + 6) : ctx.lineTo(p.x + 5, p.y + 6)));
        ctx.closePath();
        ctx.fill();

        // Surface glacial body
        const grad = ctx.createLinearGradient(b.x - b.rx, b.y - b.ry, b.x + b.rx, b.y + b.ry);
        grad.addColorStop(0, '#eefaff');
        grad.addColorStop(0.55, '#a8e1f6');
        grad.addColorStop(1, '#589fc0');
        ctx.fillStyle = grad;
        ctx.beginPath();
        poly.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(225, 249, 255, 0.8)';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Internal facet line
        ctx.strokeStyle = 'rgba(28, 86, 118, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(b.x - b.rx * 0.35, b.y - b.ry * 0.25);
        ctx.lineTo(b.x + b.rx * 0.15, b.y + b.ry * 0.05);
        ctx.lineTo(b.x + b.rx * 0.35, b.y - b.ry * 0.3);
        ctx.stroke();

        ctx.restore();
      }
    }
  }

  // === Laser Optics, Raycasting & Viaduct Bridge Renderer ===
  class OpticsSystem {
    traceRigBeam(rig, renderer, level, thermal, icebergSystem, targets, time) {
      const pos = renderer.getRigWorldPosition(rig, level, thermal);
      const effectiveDeg = rig.angleDeg + (level.thermal.enabled ? thermal.driftDeg : 0);
      const rad = MathUtil.degToRad(effectiveDeg);
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);
      const ox = pos.x + dx * 22;
      const oy = pos.y + dy * 22;

      let closest = null;
      let hitType = 'bounds';
      let hitTarget = null;

      // Check rock obstacles
      for (const obs of level.obstacles) {
        const hit = MathUtil.rayPolygonIntersect(ox, oy, dx, dy, obs.points);
        if (hit && (!closest || hit.t < closest.t)) {
          closest = hit;
          hitType = 'rock';
          hitTarget = null;
        }
      }

      // Check drifting and calving icebergs
      for (const berg of icebergSystem.bergs) {
        const poly = icebergSystem.getWorldPolygon(berg, time);
        const hit = MathUtil.rayPolygonIntersect(ox, oy, dx, dy, poly);
        if (hit && (!closest || hit.t < closest.t)) {
          closest = hit;
          hitType = 'iceberg';
          hitTarget = null;
        }
      }

      // Check target receptors
      for (const target of targets) {
        const hit = MathUtil.rayCircleIntersect(ox, oy, dx, dy, target.x, target.y, target.radius);
        if (hit && (!closest || hit.t < closest.t)) {
          closest = hit;
          hitType = 'target';
          hitTarget = target;
        }
      }

      // Fallback world bounds
      if (!closest) {
        closest = MathUtil.rayWorldBounds(ox, oy, dx, dy) || { t: 1200, x: ox + dx * 1200, y: oy + dy * 1200 };
        hitType = 'bounds';
      }

      return {
        rigId: rig.id,
        laserOn: rig.laserOn,
        ox,
        oy,
        dx,
        dy,
        hitX: closest.x,
        hitY: closest.y,
        dist: closest.t,
        hitType,
        hitTarget
      };
    }

    drawBeams(ctx, traces, time) {
      for (const tr of traces) {
        if (!tr.laserOn) continue;

        const isTarget = tr.hitType === 'target';
        const isBlocked = tr.hitType === 'rock' || tr.hitType === 'iceberg';
        const progress = isTarget && tr.hitTarget ? tr.hitTarget.lockProgress : 0;

        ctx.save();
        // Outer beam bloom
        ctx.strokeStyle = isBlocked
          ? 'rgba(255, 118, 92, 0.28)'
          : 'rgba(62, 247, 212, 0.28)';
        ctx.lineWidth = isTarget ? 14 : 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tr.ox, tr.oy);
        ctx.lineTo(tr.hitX, tr.hitY);
        ctx.stroke();

        // Inner core beam
        ctx.strokeStyle = isBlocked ? '#ff8e72' : '#96fff0';
        ctx.lineWidth = isTarget ? 4 : 3;
        ctx.beginPath();
        ctx.moveTo(tr.ox, tr.oy);
        ctx.lineTo(tr.hitX, tr.hitY);
        ctx.stroke();

        // Straight Laser Viaduct Truss Materialization (when hitting target!)
        if (isTarget && progress > 0.05) {
          const nx = -tr.dy;
          const ny = tr.dx;
          const halfSpan = 9;
          const buildDist = tr.dist * MathUtil.clamp(progress, 0, 1);
          const bx = tr.ox + tr.dx * buildDist;
          const by = tr.oy + tr.dy * buildDist;

          // Twin viaduct side rails
          ctx.strokeStyle = `rgba(98, 250, 224, ${(0.35 + 0.55 * progress).toFixed(2)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(tr.ox + nx * halfSpan, tr.oy + ny * halfSpan);
          ctx.lineTo(bx + nx * halfSpan, by + ny * halfSpan);
          ctx.moveTo(tr.ox - nx * halfSpan, tr.oy - ny * halfSpan);
          ctx.lineTo(bx - nx * halfSpan, by - ny * halfSpan);
          ctx.stroke();

          // Diagonal truss lattice struts along constructed span
          const step = 28;
          ctx.strokeStyle = `rgba(174, 252, 240, ${(0.3 + 0.5 * progress).toFixed(2)})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          for (let d = 12; d + step <= buildDist; d += step) {
            const p1x = tr.ox + tr.dx * d + nx * halfSpan;
            const p1y = tr.oy + tr.dy * d + ny * halfSpan;
            const p2x = tr.ox + tr.dx * (d + step * 0.5) - nx * halfSpan;
            const p2y = tr.oy + tr.dy * (d + step * 0.5) - ny * halfSpan;
            const p3x = tr.ox + tr.dx * (d + step) + nx * halfSpan;
            const p3y = tr.oy + tr.dy * (d + step) + ny * halfSpan;
            ctx.moveTo(p1x, p1y);
            ctx.lineTo(p2x, p2y);
            ctx.lineTo(p3x, p3y);
          }
          ctx.stroke();
        }

        // Impact sparks / interference flare
        if (isBlocked) {
          const flareR = 7 + Math.sin(time * 32) * 3;
          ctx.fillStyle = 'rgba(255, 130, 92, 0.85)';
          ctx.beginPath();
          ctx.arc(tr.hitX, tr.hitY, flareR, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#ffd59a';
          ctx.lineWidth = 1.6;
          for (let i = 0; i < 5; i++) {
            const sa = time * 10 + i * 1.25;
            ctx.beginPath();
            ctx.moveTo(tr.hitX, tr.hitY);
            ctx.lineTo(tr.hitX + Math.cos(sa) * 16, tr.hitY + Math.sin(sa) * 16);
            ctx.stroke();
          }
        } else if (isTarget) {
          ctx.fillStyle = '#d8fff8';
          ctx.beginPath();
          ctx.arc(tr.hitX, tr.hitY, 6, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }
    }
  }

  // === Main Game Simulation Controller ===
  class FjordGame {
    constructor() {
      this.canvas = document.getElementById('fjord-canvas');
      this.ctx = this.canvas.getContext('2d');
      this.audio = new AudioEngine();
      this.storage = new StorageManager(LEVELS.length);
      this.renderer = new FjordRenderer();
      this.icebergs = new IcebergSystem();
      this.optics = new OpticsSystem();

      this.audio.setMuted(this.storage.data.muted);

      this.state = 'menu'; // 'menu' | 'playing' | 'paused' | 'victory' | 'gameover'
      this.currentLevelIndex = Math.max(0, this.storage.data.unlockedLevel - 1);
      this.level = LEVELS[this.currentLevelIndex];

      this.rigs = [];
      this.targets = [];
      this.traces = [];
      this.activeRigId = 1;
      this.timeRemaining = this.level.timeLimit;
      this.elapsed = 0;
      this.worldTime = 0;
      this.integrity = 100;
      this.obstructionSeconds = 0;
      this.score = 0;

      this.ripples = [];
      this.snowflakes = Array.from({ length: 44 }, (_, i) => ({
        x: (i * 97) % WORLD_W,
        y: (i * 53) % WORLD_H,
        vx: -12 - (i % 4) * 5,
        vy: 18 + (i % 5) * 6,
        r: 1 + (i % 3) * 0.7,
        alpha: 0.25 + (i % 4) * 0.12
      }));
      this.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.shakeTimer = 0;
      this.shakeIntensity = 0;

      this.keys = new Set();
      this.holdAction = null;
      this.pointerDragMode = null; // null | 'aim' | 'rail'

      this.cacheDom();
      this.bindKeyboard();
      this.bindPointer();
      this.bindUiDialogs();
      this.bindHudControls();
      this.loadLevel(this.currentLevelIndex, false);
      this.rebuildRigSelector();
      this.openMainMenu();
      this.lastFrameAt = performance.now();
      requestAnimationFrame((ts) => this.loop(ts));
    }

    bindHudControls() {
      this.dom.btnMute.textContent = this.audio.muted ? 'SFX: OFF' : 'SFX: ON';
      this.dom.btnMute.setAttribute('aria-pressed', String(this.audio.muted));
      this.dom.btnMute.addEventListener('click', () => this.toggleMute());

      this.dom.btnRestart.addEventListener('click', () => {
        if (this.state === 'playing' || this.state === 'paused') {
          this.restartCurrentLevel();
        }
      });

      this.dom.btnPause.addEventListener('click', () => {
        if (this.state === 'playing' && typeof this.pauseGame === 'function') {
          this.pauseGame();
        }
      });

      this.dom.btnFireLaser.addEventListener('click', () => {
        if (this.state === 'playing') {
          this.toggleActiveLaser();
        }
      });

      const bindHold = (btn, action) => {
        const start = (e) => {
          e.preventDefault();
          if (this.state === 'playing') this.holdAction = action;
        };
        const stop = () => {
          if (this.holdAction === action) this.holdAction = null;
        };
        btn.addEventListener('pointerdown', start);
        btn.addEventListener('pointerup', stop);
        btn.addEventListener('pointercancel', stop);
        btn.addEventListener('pointerleave', stop);
      };

      bindHold(this.dom.ctrlSlideUp, 'up');
      bindHold(this.dom.ctrlSlideDown, 'down');
      bindHold(this.dom.ctrlRotCcw, 'ccw');
      bindHold(this.dom.ctrlRotCw, 'cw');
    }

    rebuildRigSelector() {
      const container = this.dom.rigSelector;
      container.innerHTML = '';
      for (const rig of this.rigs) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rig-pill';
        btn.dataset.rigId = String(rig.id);
        btn.textContent = `${rig.id}: ${rig.label}`;
        btn.setAttribute('aria-pressed', String(rig.id === this.activeRigId));
        btn.addEventListener('click', () => {
          if (this.state === 'playing') {
            this.selectRig(rig.id);
          }
        });
        container.appendChild(btn);
      }
    }

    syncHud() {
      const thermal = this.renderer.computeThermalState(this.level, this.elapsed);
      const rig = this.getActiveRig();
      const avgLock = this.targets.reduce((acc, t) => acc + t.lockProgress, 0) / Math.max(1, this.targets.length);
      const lockPct = Math.round(avgLock * 100);
      const intPct = Math.round(this.integrity);

      this.dom.hudLevelBadge.textContent = `SECTOR 0${this.level.number}`;
      this.dom.hudLevelName.textContent = this.level.name;
      this.dom.hudHint.textContent = this.state === 'playing' ? this.level.hint : '';
      this.dom.hudScore.textContent = String(this.score).padStart(4, '0');
      this.dom.hudTimer.textContent = MathUtil.formatTime(this.timeRemaining);

      this.dom.hudTimer.classList.toggle('is-warning', this.timeRemaining <= 25 && this.timeRemaining > 12);
      this.dom.hudTimer.classList.toggle('is-danger', this.timeRemaining <= 12);

      const sign = thermal.tempC >= 0 ? '+' : '';
      this.dom.hudTemp.textContent = `${sign}${thermal.tempC.toFixed(1)}°C`;
      this.dom.hudTempPhase.textContent = thermal.phaseLabel;
      this.dom.hudTempBar.style.inlineSize = `${Math.round(thermal.norm * 100)}%`;

      this.dom.hudIntegrity.textContent = `${intPct}%`;
      this.dom.hudIntegrityBar.style.inlineSize = `${intPct}%`;
      this.dom.hudIntegrityBar.style.background = intPct > 50 ? 'var(--accent-success)' : (intPct > 25 ? 'var(--accent-thaw)' : 'var(--accent-danger)');

      this.dom.hudLock.textContent = `${lockPct}%`;
      this.dom.hudLockBar.style.inlineSize = `${lockPct}%`;

      const effectiveDeg = rig.angleDeg + (this.level.thermal.enabled ? thermal.driftDeg : 0);
      const degSign = effectiveDeg >= 0 ? '+' : '';
      this.dom.hudAngle.textContent = `${degSign}${effectiveDeg.toFixed(1)}°`;
      this.dom.hudElevation.textContent = `${Math.round(rig.railT * 100)}%`;

      this.dom.btnFireLaser.setAttribute('aria-pressed', String(rig.laserOn));
      this.dom.btnFireLaser.textContent = rig.laserOn ? 'CUT LASER [Space]' : 'FIRE LASER [Space]';

      const pills = this.dom.rigSelector.querySelectorAll('.rig-pill');
      for (const pill of pills) {
        const isSel = Number(pill.dataset.rigId) === this.activeRigId;
        if (pill.getAttribute('aria-pressed') !== String(isSel)) {
          pill.setAttribute('aria-pressed', String(isSel));
        }
      }
    }

    closeAllDialogs() {
      const dialogs = [
        this.dom.dialogMenu,
        this.dom.dialogLevels,
        this.dom.dialogManual,
        this.dom.dialogPause,
        this.dom.dialogVictory,
        this.dom.dialogGameover
      ];
      for (const d of dialogs) {
        if (d && d.open) d.close();
      }
    }

    openDialog(dlg) {
      this.closeAllDialogs();
      if (dlg && !dlg.open) {
        dlg.showModal();
      }
    }

    openMainMenu() {
      this.state = 'menu';
      const unlocked = this.storage.data.unlockedLevel;
      const total = this.storage.getTotalScore();
      this.dom.menuProgressSummary.textContent = `Sectors Unlocked: ${unlocked} / ${LEVELS.length} \u2022 Campaign Score: ${total}`;
      this.dom.menuPlayBtn.textContent = unlocked > 1 ? `Continue Sector 0${unlocked}` : 'Launch Sector 01';
      this.dom.menuAudioBtn.textContent = `Audio: ${this.audio.muted ? 'Muted' : 'Enabled'}`;
      this.openDialog(this.dom.dialogMenu);
    }

    renderLevelGrid() {
      const grid = this.dom.levelGrid;
      grid.innerHTML = '';
      for (const lvl of LEVELS) {
        const unlocked = this.storage.isUnlocked(lvl.number);
        const best = this.storage.getBestScore(lvl.number);
        const stars = this.storage.getStars(lvl.number);
        const starStr = `${'\u2605'.repeat(stars)}${'\u2606'.repeat(3 - stars)}`;

        const card = document.createElement('article');
        card.className = `level-card${unlocked ? '' : ' is-locked'}`;
        card.setAttribute('role', 'listitem');

        const head = document.createElement('div');
        head.className = 'level-card-head';
        const num = document.createElement('span');
        num.className = 'level-card-num';
        num.textContent = `SECTOR 0${lvl.number}`;
        const st = document.createElement('span');
        st.className = 'level-card-stars';
        st.setAttribute('aria-label', `${stars} of 3 stars`);
        st.textContent = starStr;
        head.append(num, st);

        const title = document.createElement('h2');
        title.textContent = lvl.name;

        const desc = document.createElement('p');
        desc.textContent = lvl.subtitle;

        const meta = document.createElement('div');
        meta.className = 'level-card-meta';
        const bestEl = document.createElement('span');
        bestEl.textContent = `BEST: ${best}`;
        const timeEl = document.createElement('span');
        timeEl.textContent = `LIMIT: ${lvl.timeLimit}s`;
        meta.append(bestEl, timeEl);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = unlocked ? 'btn btn--primary' : 'btn btn--ghost';
        btn.disabled = !unlocked;
        btn.textContent = unlocked ? `Deploy Sector 0${lvl.number}` : 'Locked';
        if (unlocked) {
          btn.addEventListener('click', () => {
            this.audio.playClick();
            this.startLevel(lvl.number - 1);
          });
        }

        card.append(head, title, desc, meta, btn);
        grid.appendChild(card);
      }
    }

    startLevel(index) {
      this.closeAllDialogs();
      this.loadLevel(index, true);
      if (typeof this.rebuildRigSelector === 'function') {
        this.rebuildRigSelector();
      }
      this.announce(`Started Sector ${this.level.number}: ${this.level.name}`);
    }

    bindUiDialogs() {
      this.dom.menuPlayBtn.addEventListener('click', () => {
        this.audio.playClick();
        const targetIndex = Math.max(0, this.storage.data.unlockedLevel - 1);
        this.startLevel(targetIndex);
      });

      this.dom.menuLevelsBtn.addEventListener('click', () => {
        this.audio.playClick();
        this.previousDialog = 'menu';
        this.renderLevelGrid();
        this.openDialog(this.dom.dialogLevels);
      });

      this.dom.menuManualBtn.addEventListener('click', () => {
        this.audio.playClick();
        this.openDialog(this.dom.dialogManual);
      });

      this.dom.menuAudioBtn.addEventListener('click', () => {
        this.toggleMute();
        this.dom.menuAudioBtn.textContent = `Audio: ${this.audio.muted ? 'Muted' : 'Enabled'}`;
      });

      this.dom.levelsBackBtn.addEventListener('click', () => {
        this.audio.playClick();
        if (this.previousDialog === 'pause') {
          this.openDialog(this.dom.dialogPause);
        } else {
          this.openMainMenu();
        }
      });

      this.dom.manualBackBtn.addEventListener('click', () => {
        this.audio.playClick();
        this.openMainMenu();
      });

      this.dom.pauseResumeBtn.addEventListener('click', () => this.resumeGame());
      this.dom.pauseRestartBtn.addEventListener('click', () => this.restartCurrentLevel());
      this.dom.pauseLevelsBtn.addEventListener('click', () => {
        this.audio.playClick();
        this.previousDialog = 'pause';
        this.renderLevelGrid();
        this.openDialog(this.dom.dialogLevels);
      });
      this.dom.pauseMenuBtn.addEventListener('click', () => {
        this.audio.playClick();
        this.openMainMenu();
      });

      this.dom.victoryNextBtn.addEventListener('click', () => {
        this.audio.playClick();
        if (this.currentLevelIndex + 1 < LEVELS.length) {
          this.startLevel(this.currentLevelIndex + 1);
        } else {
          this.openMainMenu();
        }
      });
      this.dom.victoryReplayBtn.addEventListener('click', () => this.restartCurrentLevel());
      this.dom.victoryLevelsBtn.addEventListener('click', () => {
        this.audio.playClick();
        this.previousDialog = 'menu';
        this.renderLevelGrid();
        this.openDialog(this.dom.dialogLevels);
      });

      this.dom.gameoverRetryBtn.addEventListener('click', () => this.restartCurrentLevel());
      this.dom.gameoverLevelsBtn.addEventListener('click', () => {
        this.audio.playClick();
        this.previousDialog = 'menu';
        this.renderLevelGrid();
        this.openDialog(this.dom.dialogLevels);
      });
      this.dom.gameoverMenuBtn.addEventListener('click', () => {
        this.audio.playClick();
        this.openMainMenu();
      });
    }

    pauseGame() {
      if (this.state !== 'playing') return;
      this.state = 'paused';
      this.keys.clear();
      this.holdAction = null;
      this.audio.playClick();
      this.dom.pauseSectorLabel.textContent = `Sector 0${this.level.number}: ${this.level.name}`;
      this.openDialog(this.dom.dialogPause);
      this.announce('Game paused');
    }

    resumeGame() {
      if (this.state !== 'paused') return;
      this.audio.playClick();
      this.closeAllDialogs();
      this.state = 'playing';
      this.announce('Game resumed');
    }

    handleVictory() {
      const breakdown = this.computeScoreBreakdown();
      this.score = breakdown.total;
      this.storage.recordCompletion(this.level.number, breakdown.total, breakdown.stars);

      const isFinal = this.currentLevelIndex === LEVELS.length - 1;
      this.dom.victoryTitle.textContent = isFinal ? 'Fjord Master Complete!' : `Sector 0${this.level.number} Bridged!`;
      this.dom.victoryStars.textContent = `${'\u2605'.repeat(breakdown.stars)}${'\u2606'.repeat(3 - breakdown.stars)}`;
      this.dom.victoryStars.setAttribute('aria-label', `${breakdown.stars} of 3 stars`);
      this.dom.vicBase.textContent = String(breakdown.base);
      this.dom.vicTime.textContent = `+${breakdown.timeBonus}`;
      this.dom.vicPrecision.textContent = `+${breakdown.precision}`;
      this.dom.vicTotal.textContent = String(breakdown.total);

      if (isFinal) {
        this.dom.victoryMessage.textContent = `All 5 Arctic sectors bridged! Campaign Total: ${this.storage.getTotalScore()} pts.`;
        this.dom.victoryNextBtn.textContent = 'Main Menu';
      } else {
        const nextLvl = LEVELS[this.currentLevelIndex + 1];
        this.dom.victoryMessage.textContent = `Unlocked Sector 0${nextLvl.number}: ${nextLvl.name}`;
        this.dom.victoryNextBtn.textContent = `Next: Sector 0${nextLvl.number}`;
      }

      this.openDialog(this.dom.dialogVictory);
      this.announce(`Victory! Score ${breakdown.total}, ${breakdown.stars} stars`);
    }

    handleGameOver(reason) {
      this.keys.clear();
      this.holdAction = null;
      this.dom.gameoverReason.textContent = reason;
      this.openDialog(this.dom.dialogGameover);
      this.announce(`Game over: ${reason}`);
    }

    toggleMute() {
      const next = !this.audio.muted;
      this.audio.setMuted(next);
      this.storage.setMuted(next);
      if (!next) this.audio.playClick();
      if (this.dom.btnMute) {
        this.dom.btnMute.textContent = next ? 'SFX: OFF' : 'SFX: ON';
        this.dom.btnMute.setAttribute('aria-pressed', String(next));
      }
    }

    toWorldCoords(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const canvasRatio = WORLD_W / WORLD_H;
      const boxRatio = rect.width / Math.max(1, rect.height);
      let drawW = rect.width;
      let drawH = rect.height;
      let offsetX = 0;
      let offsetY = 0;
      if (boxRatio > canvasRatio) {
        drawW = rect.height * canvasRatio;
        offsetX = (rect.width - drawW) * 0.5;
      } else {
        drawH = rect.width / canvasRatio;
        offsetY = (rect.height - drawH) * 0.5;
      }
      return {
        x: MathUtil.clamp(((clientX - rect.left - offsetX) / drawW) * WORLD_W, 0, WORLD_W),
        y: MathUtil.clamp(((clientY - rect.top - offsetY) / drawH) * WORLD_H, 0, WORLD_H)
      };
    }

    aimRigToward(rig, wx, wy, thermal) {
      const pos = this.renderer.getRigWorldPosition(rig, this.level, thermal);
      const dx = Math.max(12, wx - pos.x);
      const dy = wy - pos.y;
      const desiredDeg = MathUtil.radToDeg(Math.atan2(dy, dx));
      const driftOffset = this.level.thermal.enabled ? thermal.driftDeg : 0;
      rig.angleDeg = MathUtil.clamp(desiredDeg - driftOffset, rig.minAngle, rig.maxAngle);
      this.audio.playRatchet();
    }

    bindPointer() {
      this.canvas.addEventListener('pointerdown', (e) => {
        if (this.state !== 'playing') return;
        if (e.button === 2) {
          this.toggleActiveLaser();
          return;
        }
        this.canvas.setPointerCapture(e.pointerId);
        const { x: wx, y: wy } = this.toWorldCoords(e.clientX, e.clientY);
        const thermal = this.renderer.computeThermalState(this.level, this.elapsed);

        // Check if clicking near a rig or its rail to select / slide
        for (const rig of this.rigs) {
          const pos = this.renderer.getRigWorldPosition(rig, this.level, thermal);
          const distToRig = Math.hypot(wx - pos.x, wy - pos.y);
          const onRailColumn = Math.abs(wx - pos.x) <= 28 && wy >= pos.railY1 - 16 && wy <= pos.railY2 + 16;
          if (distToRig <= 32 || onRailColumn) {
            if (this.activeRigId !== rig.id) {
              this.selectRig(rig.id);
            }
            this.pointerDragMode = 'rail';
            rig.railT = MathUtil.clamp((wy - pos.railY1) / Math.max(1, pos.railY2 - pos.railY1), 0, 1);
            this.audio.playRatchet();
            return;
          }
        }

        this.pointerDragMode = 'aim';
        this.aimRigToward(this.getActiveRig(), wx, wy, thermal);
      });

      this.canvas.addEventListener('pointermove', (e) => {
        if (this.state !== 'playing' || !this.pointerDragMode) return;
        const { x: wx, y: wy } = this.toWorldCoords(e.clientX, e.clientY);
        const thermal = this.renderer.computeThermalState(this.level, this.elapsed);
        const rig = this.getActiveRig();

        if (this.pointerDragMode === 'rail') {
          const pos = this.renderer.getRigWorldPosition(rig, this.level, thermal);
          rig.railT = MathUtil.clamp((wy - pos.railY1) / Math.max(1, pos.railY2 - pos.railY1), 0, 1);
          this.audio.playRatchet();
        } else if (this.pointerDragMode === 'aim') {
          this.aimRigToward(rig, wx, wy, thermal);
        }
      });

      const endDrag = () => {
        this.pointerDragMode = null;
      };
      this.canvas.addEventListener('pointerup', endDrag);
      this.canvas.addEventListener('pointercancel', endDrag);

      this.canvas.addEventListener('dblclick', () => {
        if (this.state === 'playing') this.toggleActiveLaser();
      });

      this.canvas.addEventListener('contextmenu', (e) => {
        if (this.state === 'playing') e.preventDefault();
      });

      this.canvas.addEventListener('wheel', (e) => {
        if (this.state !== 'playing') return;
        e.preventDefault();
        const rig = this.getActiveRig();
        const step = Math.sign(e.deltaY) * 0.65;
        rig.angleDeg = MathUtil.clamp(rig.angleDeg + step, rig.minAngle, rig.maxAngle);
        this.audio.playRatchet();
      }, { passive: false });
    }

    bindKeyboard() {
      window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key) && this.state === 'playing') {
          e.preventDefault();
        }
        if (e.key === 'Tab' && this.state === 'playing') {
          e.preventDefault();
          if (!e.repeat) this.cycleRig();
          return;
        }
        if (e.repeat) {
          this.keys.add(e.key.toLowerCase());
          return;
        }

        const k = e.key.toLowerCase();
        this.keys.add(k);

        if (k === 'p' || e.key === 'Escape') {
          if (this.state === 'playing' && typeof this.pauseGame === 'function') {
            this.pauseGame();
          } else if (this.state === 'paused' && typeof this.resumeGame === 'function') {
            this.resumeGame();
          }
          return;
        }

        if (this.state !== 'playing') return;

        if (k === ' ' || k === 'f') {
          this.toggleActiveLaser();
        } else if (k === '1') {
          this.selectRig(1);
        } else if (k === '2') {
          this.selectRig(2);
        } else if (k === 'r') {
          this.restartCurrentLevel();
        }
      });

      window.addEventListener('keyup', (e) => {
        if (e.key === ' ' && this.state === 'playing') {
          e.preventDefault();
        }
        this.keys.delete(e.key.toLowerCase());
      });

      window.addEventListener('blur', () => {
        this.keys.clear();
        this.holdAction = null;
      });
    }

    selectRig(rigId) {
      const exists = this.rigs.some((r) => r.id === rigId);
      if (!exists) return;
      this.activeRigId = rigId;
      this.audio.playClick();
      this.announce(`Selected ${this.getActiveRig().label}`);
    }

    cycleRig() {
      if (this.rigs.length < 2) return;
      const idx = this.rigs.findIndex((r) => r.id === this.activeRigId);
      const next = this.rigs[(idx + 1) % this.rigs.length];
      this.selectRig(next.id);
    }

    toggleActiveLaser() {
      const rig = this.getActiveRig();
      rig.laserOn = !rig.laserOn;
      this.audio.playLaserToggle(rig.laserOn);
      this.announce(`${rig.label} laser ${rig.laserOn ? 'activated' : 'deactivated'}`);
    }

    restartCurrentLevel() {
      this.audio.playClick();
      this.loadLevel(this.currentLevelIndex, true);
      if (typeof this.closeAllDialogs === 'function') {
        this.closeAllDialogs();
      }
      if (typeof this.rebuildRigSelector === 'function') {
        this.rebuildRigSelector();
      }
      this.announce(`Restarted Sector ${this.level.number}: ${this.level.name}`);
    }

    applyContinuousInputs(dt) {
      const rig = this.getActiveRig();
      let moved = false;

      if (this.keys.has('w') || this.keys.has('arrowup') || this.holdAction === 'up') {
        rig.railT = MathUtil.clamp(rig.railT - dt * 0.58, 0, 1);
        moved = true;
      }
      if (this.keys.has('s') || this.keys.has('arrowdown') || this.holdAction === 'down') {
        rig.railT = MathUtil.clamp(rig.railT + dt * 0.58, 0, 1);
        moved = true;
      }
      if (this.keys.has('a') || this.keys.has('arrowleft') || this.holdAction === 'ccw') {
        rig.angleDeg = MathUtil.clamp(rig.angleDeg - dt * 36, rig.minAngle, rig.maxAngle);
        moved = true;
      }
      if (this.keys.has('d') || this.keys.has('arrowright') || this.holdAction === 'cw') {
        rig.angleDeg = MathUtil.clamp(rig.angleDeg + dt * 36, rig.minAngle, rig.maxAngle);
        moved = true;
      }
      if (this.keys.has('q')) {
        rig.angleDeg = MathUtil.clamp(rig.angleDeg - dt * 10, rig.minAngle, rig.maxAngle);
        moved = true;
      }
      if (this.keys.has('e')) {
        rig.angleDeg = MathUtil.clamp(rig.angleDeg + dt * 10, rig.minAngle, rig.maxAngle);
        moved = true;
      }

      if (moved) {
        this.audio.playRatchet();
      }
    }

    cacheDom() {
      this.dom = {
        hudLevelBadge: document.getElementById('hud-level-badge'),
        hudLevelName: document.getElementById('hud-level-name'),
        hudScore: document.getElementById('hud-score'),
        hudTimer: document.getElementById('hud-timer'),
        hudTemp: document.getElementById('hud-temp'),
        hudTempPhase: document.getElementById('hud-temp-phase'),
        hudTempBar: document.getElementById('hud-temp-bar'),
        hudIntegrity: document.getElementById('hud-integrity'),
        hudIntegrityBar: document.getElementById('hud-integrity-bar'),
        hudLock: document.getElementById('hud-lock'),
        hudLockBar: document.getElementById('hud-lock-bar'),
        hudHint: document.getElementById('hud-hint'),
        hudAngle: document.getElementById('hud-angle'),
        hudElevation: document.getElementById('hud-elevation'),
        rigSelector: document.getElementById('rig-selector'),
        btnFireLaser: document.getElementById('btn-fire-laser'),
        btnMute: document.getElementById('btn-mute'),
        btnRestart: document.getElementById('btn-restart'),
        btnPause: document.getElementById('btn-pause'),
        ctrlSlideUp: document.getElementById('ctrl-slide-up'),
        ctrlSlideDown: document.getElementById('ctrl-slide-down'),
        ctrlRotCcw: document.getElementById('ctrl-rot-ccw'),
        ctrlRotCw: document.getElementById('ctrl-rot-cw'),
        srAnnouncer: document.getElementById('sr-announcer'),

        dialogMenu: document.getElementById('dialog-menu'),
        dialogLevels: document.getElementById('dialog-levels'),
        dialogManual: document.getElementById('dialog-manual'),
        dialogPause: document.getElementById('dialog-pause'),
        dialogVictory: document.getElementById('dialog-victory'),
        dialogGameover: document.getElementById('dialog-gameover'),

        menuProgressSummary: document.getElementById('menu-progress-summary'),
        menuPlayBtn: document.getElementById('menu-play-btn'),
        menuLevelsBtn: document.getElementById('menu-levels-btn'),
        menuManualBtn: document.getElementById('menu-manual-btn'),
        menuAudioBtn: document.getElementById('menu-audio-btn'),
        levelGrid: document.getElementById('level-grid'),
        levelsBackBtn: document.getElementById('levels-back-btn'),
        manualBackBtn: document.getElementById('manual-back-btn'),
        pauseSectorLabel: document.getElementById('pause-sector-label'),
        pauseResumeBtn: document.getElementById('pause-resume-btn'),
        pauseRestartBtn: document.getElementById('pause-restart-btn'),
        pauseLevelsBtn: document.getElementById('pause-levels-btn'),
        pauseMenuBtn: document.getElementById('pause-menu-btn'),
        victoryTitle: document.getElementById('victory-title'),
        victoryStars: document.getElementById('victory-stars'),
        vicBase: document.getElementById('vic-base'),
        vicTime: document.getElementById('vic-time'),
        vicPrecision: document.getElementById('vic-precision'),
        vicTotal: document.getElementById('vic-total'),
        victoryMessage: document.getElementById('victory-message'),
        victoryNextBtn: document.getElementById('victory-next-btn'),
        victoryReplayBtn: document.getElementById('victory-replay-btn'),
        victoryLevelsBtn: document.getElementById('victory-levels-btn'),
        gameoverReason: document.getElementById('gameover-reason'),
        gameoverRetryBtn: document.getElementById('gameover-retry-btn'),
        gameoverLevelsBtn: document.getElementById('gameover-levels-btn'),
        gameoverMenuBtn: document.getElementById('gameover-menu-btn')
      };
    }

    announce(text) {
      if (this.dom.srAnnouncer) {
        this.dom.srAnnouncer.textContent = text;
      }
    }

    loadLevel(index, startPlaying = true) {
      this.currentLevelIndex = MathUtil.clamp(index, 0, LEVELS.length - 1);
      this.level = LEVELS[this.currentLevelIndex];
      this.timeRemaining = this.level.timeLimit;
      this.elapsed = 0;
      this.integrity = 100;
      this.obstructionSeconds = 0;
      this.score = 0;
      this.ripples = [];
      this.shakeTimer = 0;

      this.rigs = this.level.rigs.map((r) => ({
        ...r,
        railT: r.startT,
        angleDeg: r.startAngle,
        laserOn: false
      }));
      this.targets = this.level.targets.map((t) => ({
        ...t,
        lockProgress: 0,
        isLit: false
      }));
      this.activeRigId = this.rigs[0].id;
      this.icebergs.init(this.level);

      if (startPlaying) {
        this.state = 'playing';
      }
    }

    getActiveRig() {
      return this.rigs.find((r) => r.id === this.activeRigId) || this.rigs[0];
    }

    spawnRipple(x, y, maxR = 34) {
      this.ripples.push({ x, y, radius: 6, maxR, age: 0, life: 1.4 });
      if (this.ripples.length > 36) this.ripples.shift();
    }

    update(dt) {
      this.worldTime += dt;

      if (!this.reducedMotion) {
        for (const flake of this.snowflakes) {
          flake.x = (flake.x + flake.vx * dt + WORLD_W) % WORLD_W;
          flake.y = (flake.y + flake.vy * dt) % WORLD_H;
        }
      }

      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i];
        rp.age += dt;
        rp.radius = MathUtil.lerp(6, rp.maxR, rp.age / rp.life);
        if (rp.age >= rp.life) this.ripples.splice(i, 1);
      }

      if (this.shakeTimer > 0) {
        this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      }

      if (this.state !== 'playing') return;

      this.elapsed += dt;
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        this.triggerGameOver('Survey window closed before the laser viaduct stabilized.');
        return;
      }

      if (typeof this.applyContinuousInputs === 'function') {
        this.applyContinuousInputs(dt);
      }

      const thermal = this.renderer.computeThermalState(this.level, this.elapsed);

      this.icebergs.update(
        dt,
        this.level,
        this.worldTime,
        (cx, cy) => {
          this.audio.playCalving();
          this.spawnRipple(cx, cy, 48);
          this.shakeTimer = 0.32;
          this.shakeIntensity = 4.5;
        },
        (wx, wy) => this.spawnRipple(wx, wy, 20)
      );

      // Trace laser beams for all rigs
      this.traces = this.rigs.map((rig) =>
        this.optics.traceRigBeam(rig, this.renderer, this.level, thermal, this.icebergs, this.targets, this.worldTime)
      );

      // Update target lock states and optics integrity
      for (const target of this.targets) {
        target.isLit = false;
      }

      let blockedCount = 0;
      for (const tr of this.traces) {
        if (!tr.laserOn) continue;
        if (tr.hitType === 'target' && tr.hitTarget) {
          tr.hitTarget.isLit = true;
        } else if (tr.hitType === 'rock' || tr.hitType === 'iceberg') {
          blockedCount += 1;
        }
      }

      if (blockedCount > 0) {
        this.obstructionSeconds += dt * blockedCount;
        this.integrity = Math.max(0, this.integrity - dt * 15 * blockedCount);
        this.audio.playShatter();
        if (this.integrity <= 0) {
          this.triggerGameOver('Optics shattered from prolonged laser impact on icebergs or basalt.');
          return;
        }
      } else {
        this.integrity = Math.min(100, this.integrity + dt * 9);
      }

      let lockedCount = 0;
      for (const target of this.targets) {
        if (target.isLit) {
          target.lockProgress = Math.min(1, target.lockProgress + dt / this.level.lockDuration);
          if (target.lockProgress < 1) {
            this.audio.playLockPulse(target.lockProgress);
          }
        } else {
          target.lockProgress = Math.max(0, target.lockProgress - dt * 0.85);
        }
        if (target.lockProgress >= 1) {
          lockedCount += 1;
        }
      }

      if (lockedCount === this.targets.length && this.targets.length > 0) {
        this.triggerVictory();
      } else {
        const avgLock = this.targets.reduce((acc, t) => acc + t.lockProgress, 0) / Math.max(1, this.targets.length);
        this.score = Math.round(avgLock * 500 * this.level.number + (this.integrity / 100) * 200);
      }
    }

    computeScoreBreakdown() {
      const base = 1000 * this.level.number;
      const timeBonus = Math.round(this.timeRemaining * 35);
      const cleanShotBonus = this.obstructionSeconds < 0.25 ? 400 : Math.max(0, Math.round(300 - this.obstructionSeconds * 90));
      const precision = Math.round((this.integrity / 100) * 600) + cleanShotBonus;
      const total = base + timeBonus + precision;

      let stars = 1;
      if (this.timeRemaining >= this.level.starThresholds.three && this.integrity >= 75) {
        stars = 3;
      } else if (this.timeRemaining >= this.level.starThresholds.two) {
        stars = 2;
      }
      return { base, timeBonus, precision, total, stars };
    }

    triggerVictory() {
      this.state = 'victory';
      this.audio.playVictory();
      if (typeof this.handleVictory === 'function') {
        this.handleVictory();
      }
    }

    triggerGameOver(reason) {
      this.state = 'gameover';
      this.audio.playGameOver();
      if (typeof this.handleGameOver === 'function') {
        this.handleGameOver(reason);
      }
    }

    render() {
      const ctx = this.ctx;
      const thermal = this.renderer.computeThermalState(this.level, this.elapsed);

      ctx.save();
      if (this.shakeTimer > 0) {
        const mag = this.shakeIntensity * (this.shakeTimer / 0.32);
        ctx.translate((Math.random() * 2 - 1) * mag, (Math.random() * 2 - 1) * mag);
      }

      this.renderer.drawBackdrop(ctx, this.worldTime, thermal.tempC);
      this.renderer.drawWater(ctx, this.worldTime, this.ripples);
      this.renderer.drawShorelinesAndFloes(ctx, this.level, thermal);
      this.renderer.drawObstacles(ctx, this.level);
      this.icebergs.draw(ctx, this.worldTime);
      this.renderer.drawTargets(ctx, this.targets, this.worldTime);

      const traces = this.rigs.map((rig) =>
        this.optics.traceRigBeam(rig, this.renderer, this.level, thermal, this.icebergs, this.targets, this.worldTime)
      );
      this.optics.drawBeams(ctx, traces, this.worldTime);
      this.renderer.drawRigs(ctx, this.rigs, this.activeRigId, this.level, thermal, this.worldTime);

      // Ambient Arctic snowfall
      if (!this.reducedMotion) {
        ctx.save();
        for (const flake of this.snowflakes) {
          ctx.fillStyle = `rgba(228, 247, 255, ${flake.alpha})`;
          ctx.beginPath();
          ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Subtle thermal frost/thaw edge vignette on active thermal sectors
      if (this.level.thermal.enabled) {
        ctx.save();
        const intensity = Math.abs(thermal.expansion) * 0.16;
        ctx.strokeStyle = thermal.expansion >= 0
          ? `rgba(158, 232, 255, ${intensity.toFixed(2)})`
          : `rgba(255, 154, 74, ${intensity.toFixed(2)})`;
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, WORLD_W - 10, WORLD_H - 10);
        ctx.restore();
      }

      ctx.restore();
    }

    loop(ts) {
      const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastFrameAt) / 1000));
      this.lastFrameAt = ts;
      this.update(dt);
      this.render();
      if (typeof this.syncHud === 'function') {
        this.syncHud();
      }
      requestAnimationFrame((nextTs) => this.loop(nextTs));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.__fjordGame = new FjordGame();
  });
})();
