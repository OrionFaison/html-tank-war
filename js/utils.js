/* Small math / geometry helpers shared by the simulation and the renderer. */
(function (global) {
  'use strict';
  const TW = (global.TW = global.TW || {});

  const U = (TW.U = {});

  U.clamp = function (v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  };

  U.rand = function (lo, hi) {
    return lo + Math.random() * (hi - lo);
  };

  U.randInt = function (lo, hi) {
    return Math.floor(U.rand(lo, hi + 1));
  };

  U.pick = function (arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  };

  U.chance = function (p) {
    return Math.random() < p;
  };

  U.overlap = function (a, b) {
    return (
      a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
    );
  };

  U.center = function (r) {
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  };

  U.dist = function (ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  };

  U.sign = function (v) {
    return v < 0 ? -1 : v > 0 ? 1 : 0;
  };

  // Snap a coordinate to the closest multiple of `step`.
  U.snap = function (v, step) {
    return Math.round(v / step) * step;
  };

  // Axis-aligned rectangle covering every terrain cell a rect touches.
  U.cellRange = function (rect) {
    const C = TW.C;
    return {
      x0: Math.floor(rect.x / C.CELL),
      x1: Math.floor((rect.x + rect.w - 0.001) / C.CELL),
      y0: Math.floor(rect.y / C.CELL),
      y1: Math.floor((rect.y + rect.h - 0.001) / C.CELL)
    };
  };

  // Bresenham-ish walk between two points, stepping half a cell.
  U.forEachPointAlong = function (x0, y0, x1, y1, step, fn) {
    const d = U.dist(x0, y0, x1, y1);
    const n = Math.max(1, Math.ceil(d / step));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      if (fn(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, i) === false) return;
    }
  };

  U.roundRect = function (ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  };
})(typeof window !== 'undefined' ? window : globalThis);
