/*
 * Synthesised sound effects via the Web Audio API, so the repo ships no audio
 * assets. The context is created lazily on the first user gesture because
 * browsers block autoplay.
 */
(function (global) {
  'use strict';
  const TW = global.TW;

  function Audio2() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noise = null;
  }

  Audio2.prototype.unlock = function () {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 0.6);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noise = buf;
    } catch (err) {
      this.ctx = null;
    }
  };

  Audio2.prototype.setMuted = function (m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  };

  Audio2.prototype.tone = function (freq, dur, type, gain, slideTo, delay) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.18, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  };

  Audio2.prototype.burst = function (dur, cutoff, gain, delay) {
    if (!this.ctx || this.muted || !this.noise) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const src = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    const filt = this.ctx.createBiquadFilter();
    src.buffer = this.noise;
    src.playbackRate.value = 1 / Math.max(0.2, dur * 2);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(cutoff, t0);
    filt.frequency.exponentialRampToValueAtTime(120, t0 + dur);
    g.gain.setValueAtTime(gain || 0.3, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  };

  const SFX = {
    shoot: function (a) {
      a.tone(760, 0.09, 'square', 0.14, 180);
    },
    enemyShoot: function (a) {
      a.tone(420, 0.1, 'square', 0.1, 120);
    },
    hit: function (a) {
      a.tone(240, 0.06, 'square', 0.12, 90);
      a.burst(0.12, 2400, 0.18);
    },
    clang: function (a) {
      a.tone(1500, 0.07, 'triangle', 0.16, 900);
    },
    explodeSmall: function (a) {
      a.burst(0.34, 1600, 0.3);
      a.tone(120, 0.28, 'sawtooth', 0.12, 40);
    },
    explodeBig: function (a) {
      a.burst(0.7, 900, 0.42);
      a.tone(90, 0.6, 'sawtooth', 0.2, 30);
    },
    powerup: function (a) {
      a.tone(520, 0.08, 'square', 0.16);
      a.tone(780, 0.08, 'square', 0.16, 0, 0.08);
      a.tone(1180, 0.14, 'square', 0.16, 0, 0.16);
    },
    life: function (a) {
      [660, 880, 1320].forEach(function (f, i) {
        a.tone(f, 0.12, 'triangle', 0.18, 0, i * 0.1);
      });
    },
    move: function (a) {
      a.tone(150, 0.05, 'square', 0.05, 120);
    },
    menu: function (a) {
      a.tone(880, 0.05, 'square', 0.12, 1200);
    },
    start: function (a) {
      [392, 523, 659, 784].forEach(function (f, i) {
        a.tone(f, 0.16, 'square', 0.2, 0, i * 0.13);
      });
    },
    clear: function (a) {
      [523, 659, 784, 1046, 784, 1046].forEach(function (f, i) {
        a.tone(f, 0.15, 'triangle', 0.22, 0, i * 0.12);
      });
    },
    over: function (a) {
      [523, 392, 311, 196, 98].forEach(function (f, i) {
        a.tone(f, 0.3, 'sawtooth', 0.2, 0, i * 0.19);
      });
    },
    pause: function (a) {
      a.tone(600, 0.09, 'square', 0.14, 400);
    }
  };

  Audio2.prototype.play = function (name) {
    const fn = SFX[name];
    if (fn) {
      try {
        fn(this);
      } catch (err) {
        /* audio is decorative; never break the game loop */
      }
    }
  };

  TW.audio = new Audio2();
})(typeof window !== 'undefined' ? window : globalThis);
