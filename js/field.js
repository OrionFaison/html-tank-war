/*
 * Terrain field: a COLS x ROWS grid of cells, four cells per map tile.
 * Brick cells crumble individually, so a wall can be shot into quarters.
 */
(function (global) {
  'use strict';
  const TW = global.TW;
  const C = TW.C;
  const T = C.T;
  const U = TW.U;

  function Field() {
    this.cells = new Int8Array(C.COLS * C.ROWS);
    this.baseAlive = true;
    this.staticVersion = 0;
  }

  Field.prototype.index = function (cx, cy) {
    return cy * C.COLS + cx;
  };

  Field.prototype.get = function (cx, cy) {
    if (cx < 0 || cy < 0 || cx >= C.COLS || cy >= C.ROWS) return T.STEEL;
    return this.cells[this.index(cx, cy)];
  };

  Field.prototype.set = function (cx, cy, v) {
    if (cx < 0 || cy < 0 || cx >= C.COLS || cy >= C.ROWS) return;
    this.cells[this.index(cx, cy)] = v;
  };

  Field.prototype.tileOf = function (tx, ty) {
    return { x: tx * C.TILE, y: ty * C.TILE, w: C.TILE, h: C.TILE };
  };

  Field.prototype.load = function (level) {
    this.cells.fill(T.EMPTY);
    this.baseAlive = true;
    const chars = C.TILES_CHARS;

    for (let ty = 0; ty < C.TILES; ty++) {
      const row = level.map[ty];
      for (let tx = 0; tx < C.TILES; tx++) {
        const code = chars[row[tx]] || T.EMPTY;
        if (!code) continue;
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            this.set(tx * 2 + dx, ty * 2 + dy, code);
          }
        }
      }
    }
    this.stampBase();
    this.staticVersion++;
  };

  Field.prototype.stampBase = function () {
    const b = C.BASE_TILE;
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        this.set(b.tx * 2 + dx, b.ty * 2 + dy, T.BASE);
      }
    }
  };

  Field.prototype.blockFor = function (rect, test) {
    const r = U.cellRange(rect);
    for (let cy = r.y0; cy <= r.y1; cy++) {
      for (let cx = r.x0; cx <= r.x1; cx++) {
        if (test(this.get(cx, cy))) {
          return { cx: cx, cy: cy, code: this.get(cx, cy) };
        }
      }
    }
    return null;
  };

  // Bricks, steel, water and the eagle stop a tank.
  Field.prototype.blocksTank = function (rect) {
    return this.blockFor(rect, function (v) {
      return v === T.BRICK || v === T.STEEL || v === T.WATER || v === T.BASE;
    });
  };

  // Only brick and steel stop a bullet; bullets fly over water and grass.
  Field.prototype.blocksBullet = function (rect) {
    return this.blockFor(rect, function (v) {
      return v === T.BRICK || v === T.STEEL || v === T.BASE;
    });
  };

  // Blast the brick cells inside a tank-sized box centred on the impact.
  Field.prototype.shatter = function (px, py, breakSteel) {
    const ccx = Math.floor(px / C.CELL);
    const ccy = Math.floor(py / C.CELL);
    let changed = false;
    for (let dy = -1; dy <= 0; dy++) {
      for (let dx = -1; dx <= 0; dx++) {
        const cx = ccx + dx;
        const cy = ccy + dy;
        const v = this.get(cx, cy);
        if (v === T.BRICK || (breakSteel && v === T.STEEL)) {
          this.set(cx, cy, T.EMPTY);
          changed = true;
        }
      }
    }
    if (changed) this.staticVersion++;
    return changed;
  };

  Field.prototype.hitBase = function () {
    if (!this.baseAlive) return false;
    this.baseAlive = false;
    const b = C.BASE_TILE;
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) this.set(b.tx * 2 + dx, b.ty * 2 + dy, T.BASE);
    }
    return true;
  };

  // Shovel power-up: swap the eagle's cover for steel, then restore it later.
  Field.prototype.BASE_RING = [
    [5, 11], [6, 11], [7, 11],
    [5, 12], [7, 12]
  ];

  Field.prototype.reinforceBase = function (steel) {
    const ring = this.BASE_RING;
    if (steel) {
      this._ringSnapshot = ring.map(function (p) {
        return [
          p[0] * 2, p[1] * 2,
          this.get(p[0] * 2, p[1] * 2),
          this.get(p[0] * 2 + 1, p[1] * 2),
          this.get(p[0] * 2, p[1] * 2 + 1),
          this.get(p[0] * 2 + 1, p[1] * 2 + 1)
        ];
      }, this);
      ring.forEach(function (p) {
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            const cx = p[0] * 2 + dx;
            const cy = p[1] * 2 + dy;
            if (this.get(cx, cy) !== T.BASE) this.set(cx, cy, T.STEEL);
          }
        }
      }, this);
    } else if (this._ringSnapshot) {
      this._ringSnapshot.forEach(function (s) {
        this.set(s[0], s[1], s[2]);
        this.set(s[0] + 1, s[1], s[3]);
        this.set(s[0], s[1] + 1, s[4]);
        this.set(s[0] + 1, s[1] + 1, s[5]);
      }, this);
      this._ringSnapshot = null;
    }
    this.staticVersion++;
  };

  TW.Field = Field;
})(typeof window !== 'undefined' ? window : globalThis);
