/*
 * Keyboard and touch input.
 *
 * Solo:  WASD or arrow keys move, Space fires.
 * Duo:   P1 uses WASD + Space, P2 uses the arrow keys + Enter (or Right Shift).
 *
 * When two directions are held, the most recently pressed one wins so a tank
 * turns the moment you tap the new key instead of waiting for the old one.
 */
(function (global) {
  'use strict';
  const TW = global.TW;
  const C = TW.C;

  const BINDINGS = {
    solo: {
      up: ['KeyW', 'ArrowUp'],
      down: ['KeyS', 'ArrowDown'],
      left: ['KeyA', 'ArrowLeft'],
      right: ['KeyD', 'ArrowRight'],
      fire: ['Space', 'KeyJ', 'Enter', 'Numpad0']
    },
    p1: {
      up: ['KeyW'],
      down: ['KeyS'],
      left: ['KeyA'],
      right: ['KeyD'],
      fire: ['Space', 'KeyF']
    },
    p2: {
      up: ['ArrowUp'],
      down: ['ArrowDown'],
      left: ['ArrowLeft'],
      right: ['ArrowRight'],
      // Enter alone is unreliable: a focused HUD button steals it and a Chinese
      // input method swallows it, so the right-hand cluster also fires.
      fire: ['Enter', 'NumpadEnter', 'Numpad0', 'ShiftRight', 'ControlRight', 'Period', 'Slash']
    }
  };

  const ALL_DIR_KEYS = (function () {
    const set = [];
    Object.keys(BINDINGS).forEach(function (m) {
      ['up', 'down', 'left', 'right'].forEach(function (a) {
        BINDINGS[m][a].forEach(function (k) {
          if (set.indexOf(k) === -1) set.push(k);
        });
      });
    });
    return set;
  })();

  // Keys the page must not scroll or re-trigger with.
  const SWALLOW = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Slash'];

  // True when the keypress belongs to a focused control, which must keep its
  // native Space/Enter activation instead of being swallowed by the game.
  function isControl(el) {
    const tag = el && el.tagName;
    return tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  function Input(game) {
    this.game = game;
    this.down = Object.create(null);
    this.order = [];
    this.touch = { p1: null };
    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onBlur = this._onBlur.bind(this);
  }

  Input.prototype.attach = function () {
    global.addEventListener('keydown', this._onKeyDown, { passive: false });
    global.addEventListener('keyup', this._onKeyUp);
    global.addEventListener('blur', this._onBlur);
  };

  Input.prototype._onBlur = function () {
    this.down = Object.create(null);
    this.order = [];
  };

  Input.prototype._onKeyDown = function (e) {
    if (SWALLOW.indexOf(e.code) !== -1 && !isControl(e.target)) e.preventDefault();
    if (e.repeat) return;
    this.down[e.code] = true;
    if (ALL_DIR_KEYS.indexOf(e.code) !== -1) {
      const at = this.order.indexOf(e.code);
      if (at !== -1) this.order.splice(at, 1);
      this.order.push(e.code);
    }
    this.game.onKey(e.code, e);
  };

  Input.prototype._onKeyUp = function (e) {
    this.down[e.code] = false;
    const at = this.order.indexOf(e.code);
    if (at !== -1) this.order.splice(at, 1);
  };

  Input.prototype.held = function (codes) {
    for (let i = 0; i < codes.length; i++) {
      if (this.down[codes[i]]) return true;
    }
    return false;
  };

  // Highest position in the press stack among these codes, or -1.
  Input.prototype.recency = function (codes) {
    let best = -1;
    for (let i = 0; i < codes.length; i++) {
      const at = this.order.lastIndexOf(codes[i]);
      if (at > best) best = at;
    }
    return best;
  };

  Input.prototype.bindingsFor = function (slot) {
    if (this.game.mode === 'duo') return slot === 0 ? BINDINGS.p1 : BINDINGS.p2;
    return BINDINGS.solo;
  };

  // The on-screen pad always drives the solo tank or player one.
  Input.prototype.touchFor = function (slot) {
    return slot === 0 ? this.touch.p1 : null;
  };

  Input.prototype.dirFor = function (slot) {
    const map = this.bindingsFor(slot);
    const cand = [
      { dir: C.DIR.UP, axis: 'y', at: this.recency(map.up) },
      { dir: C.DIR.DOWN, axis: 'y', at: this.recency(map.down) },
      { dir: C.DIR.LEFT, axis: 'x', at: this.recency(map.left) },
      { dir: C.DIR.RIGHT, axis: 'x', at: this.recency(map.right) }
    ].filter(function (c) {
      return c.at >= 0;
    });

    let vertical = null;
    let horizontal = null;
    cand.forEach(function (c) {
      const bucket = c.axis === 'y' ? vertical : horizontal;
      if (!bucket || c.at > bucket.at) {
        if (c.axis === 'y') vertical = c;
        else horizontal = c;
      }
    });

    if (vertical && horizontal) return vertical.at >= horizontal.at ? vertical.dir : horizontal.dir;
    if (vertical) return vertical.dir;
    if (horizontal) return horizontal.dir;

    const t = this.touchFor(slot);
    if (t) {
      if (t.y < 0) return C.DIR.UP;
      if (t.y > 0) return C.DIR.DOWN;
      if (t.x < 0) return C.DIR.LEFT;
      if (t.x > 0) return C.DIR.RIGHT;
    }
    return null;
  };

  Input.prototype.wantsFire = function (slot) {
    if (this.held(this.bindingsFor(slot).fire)) return true;
    const t = this.touchFor(slot);
    return !!(t && t.fire);
  };

  TW.Input = Input;
  TW.Input.isControl = isControl;
  TW.BINDINGS = BINDINGS;
})(typeof window !== 'undefined' ? window : globalThis);
