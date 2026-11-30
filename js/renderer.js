/*
 * Canvas renderer. Everything is drawn procedurally so the repository needs no
 * binary art assets: bricks, steel, water, grass, ice, tanks, the eagle and all
 * effects are generated from primitives.
 */
(function (global) {
  'use strict';
  const TW = global.TW;
  const C = TW.C;
  const T = C.T;
  const U = TW.U;
  const COL = C.COLOR;

  function Renderer(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.ctx = canvas.getContext('2d');
    this.cache = document.createElement('canvas');
    this.cache.width = C.W;
    this.cache.height = C.H;
    this.cacheCtx = this.cache.getContext('2d');
    this.cacheVersion = -1;
    this.time = 0;
  }

  Renderer.prototype.resize = function () {
    const dpr = Math.min(2, global.devicePixelRatio || 1);
    this.canvas.width = C.W * dpr;
    this.canvas.height = C.H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  };

  /* -------------------------------------------------------- terrain --- */

  Renderer.prototype.paintStatic = function () {
    const g = this.game;
    const ctx = this.cacheCtx;
    ctx.clearRect(0, 0, C.W, C.H);
    ctx.fillStyle = COL.field;
    ctx.fillRect(0, 0, C.W, C.H);

    ctx.strokeStyle = COL.grid;
    ctx.lineWidth = 1;
    for (let i = 1; i < C.COLS; i++) {
      ctx.beginPath();
      ctx.moveTo(i * C.CELL + 0.5, 0);
      ctx.lineTo(i * C.CELL + 0.5, C.H);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * C.CELL + 0.5);
      ctx.lineTo(C.W, i * C.CELL + 0.5);
      ctx.stroke();
    }

    for (let cy = 0; cy < C.ROWS; cy++) {
      for (let cx = 0; cx < C.COLS; cx++) {
        const v = g.field.get(cx, cy);
        const x = cx * C.CELL;
        const y = cy * C.CELL;
        if (v === T.BRICK) this.drawBrick(ctx, x, y);
        else if (v === T.STEEL) this.drawSteel(ctx, x, y);
      }
    }
    this.cacheVersion = g.field.staticVersion;
  };

  Renderer.prototype.drawBrick = function (ctx, x, y) {
    const s = C.CELL;
    ctx.fillStyle = COL.brickDark;
    ctx.fillRect(x, y, s, s);
    ctx.fillStyle = COL.brick;
    const h = s / 2;
    const w = s / 2;
    for (let r = 0; r < 2; r++) {
      const off = r % 2 === 0 ? 0 : -w / 2;
      for (let c = -1; c < 2; c++) {
        const bx = x + off + c * w;
        const bw = Math.min(w - 1.5, x + s - bx);
        if (bx < x - 0.5 || bw <= 0) continue;
        ctx.fillRect(bx + 0.75, y + r * h + 0.75, bw, h - 1.5);
      }
    }
    ctx.fillStyle = COL.brickLight;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(x + 1, y + 1, s - 2, 1);
    ctx.globalAlpha = 1;
  };

  Renderer.prototype.drawSteel = function (ctx, x, y) {
    const s = C.CELL;
    ctx.fillStyle = COL.steelDark;
    ctx.fillRect(x, y, s, s);
    ctx.fillStyle = COL.steel;
    ctx.fillRect(x + 2, y + 2, s - 4, s - 4);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(x + 2, y + 2, s - 4, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x + 2, y + s - 4, s - 4, 2);
    ctx.fillStyle = COL.steelDark;
    ctx.fillRect(x + 4, y + 4, 2, 2);
    ctx.fillRect(x + s - 6, y + s - 6, 2, 2);
  };

  Renderer.prototype.drawDynamic = function (ctx, t) {
    const g = this.game;
    for (let cy = 0; cy < C.ROWS; cy++) {
      for (let cx = 0; cx < C.COLS; cx++) {
        const v = g.field.get(cx, cy);
        if (v !== T.WATER && v !== T.ICE) continue;
        const x = cx * C.CELL;
        const y = cy * C.CELL;
        if (v === T.WATER) this.drawWater(ctx, x, y, t);
        else this.drawIce(ctx, x, y);
      }
    }
    this.drawBase(ctx, t);
  };

  Renderer.prototype.drawWater = function (ctx, x, y, t) {
    const s = C.CELL;
    ctx.fillStyle = COL.water;
    ctx.fillRect(x, y, s, s);
    ctx.fillStyle = COL.waterLight;
    const phase = Math.floor(t / 320) % 2;
    for (let i = 0; i < 2; i++) {
      const wy = y + 4 + i * 9 + phase * 2;
      ctx.globalAlpha = 0.55;
      ctx.fillRect(x + 2, wy, 7, 2);
      ctx.fillRect(x + 12, wy + 2, 6, 2);
    }
    ctx.globalAlpha = 1;
  };

  Renderer.prototype.drawIce = function (ctx, x, y) {
    const s = C.CELL;
    ctx.fillStyle = COL.ice;
    ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = COL.iceDark;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 2, y + s - 3);
    ctx.lineTo(x + s - 3, y + 2);
    ctx.moveTo(x + 2, y + s / 2);
    ctx.lineTo(x + s / 2, y + 2);
    ctx.stroke();
  };

  Renderer.prototype.drawBase = function (ctx, t) {
    const b = C.BASE_TILE;
    const x = b.tx * C.TILE;
    const y = b.ty * C.TILE;
    const alive = this.game.field.baseAlive;
    ctx.save();
    ctx.translate(x, y);
    if (!alive) {
      ctx.fillStyle = COL.baseDead;
      ctx.fillRect(4, 10, 32, 26);
      ctx.fillStyle = '#2b2b2b';
      ctx.fillRect(8, 16, 8, 6);
      ctx.fillRect(24, 22, 9, 6);
      ctx.strokeStyle = '#6b6b6b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(6, 12);
      ctx.lineTo(34, 34);
      ctx.stroke();
      ctx.restore();
      return;
    }
    const pulse = 0.6 + 0.4 * Math.sin(t / 260);
    ctx.fillStyle = '#3b2f1d';
    ctx.fillRect(2, 2, 36, 36);
    ctx.fillStyle = COL.base;
    // wings
    ctx.beginPath();
    ctx.moveTo(20, 10);
    ctx.lineTo(6, 22);
    ctx.lineTo(13, 24);
    ctx.lineTo(7, 32);
    ctx.lineTo(20, 26);
    ctx.lineTo(33, 32);
    ctx.lineTo(27, 24);
    ctx.lineTo(34, 22);
    ctx.closePath();
    ctx.fill();
    // head
    ctx.fillStyle = '#f6e7c1';
    ctx.beginPath();
    ctx.arc(20, 12, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f08c00';
    ctx.beginPath();
    ctx.moveTo(20, 9);
    ctx.lineTo(25, 12);
    ctx.lineTo(20, 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,' + (0.12 * pulse).toFixed(3) + ')';
    ctx.fillRect(2, 2, 36, 36);
    ctx.restore();
  };

  Renderer.prototype.drawGrass = function (ctx) {
    const g = this.game;
    for (let cy = 0; cy < C.ROWS; cy++) {
      for (let cx = 0; cx < C.COLS; cx++) {
        if (g.field.get(cx, cy) !== T.GRASS) continue;
        const x = cx * C.CELL;
        const y = cy * C.CELL;
        ctx.fillStyle = COL.grass;
        ctx.fillRect(x, y, C.CELL, C.CELL);
        ctx.fillStyle = COL.grassLight;
        for (let i = 0; i < 5; i++) {
          const gx = x + 2 + ((i * 7 + (cy * 3 + cx * 5)) % (C.CELL - 4));
          const gy = y + 3 + ((i * 11) % (C.CELL - 6));
          ctx.fillRect(gx, gy, 2, 6);
          ctx.fillRect(gx - 2, gy + 3, 2, 4);
        }
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(x, y + C.CELL - 2, C.CELL, 2);
      }
    }
  };

  /* ----------------------------------------------------------- tanks -- */

  Renderer.prototype.drawTank = function (ctx, tank, t) {
    if (tank.deathTimer) return;
    const s = tank.size;
    const c = s / 2;

    ctx.save();
    ctx.translate(tank.x + c, tank.y + c);

    if (tank.spawnProtect > 0) {
      this.drawSpawnFx(ctx, c, t);
      if (Math.floor(t / 70) % 2 === 0) {
        ctx.restore();
        return;
      }
    }

    ctx.rotate(tank.dir.angle + Math.PI / 2);

    const body = tank.isPlayer ? tank.color : tank.tint || COL.p1;
    const dark = 'rgba(0,0,0,0.45)';

    // treads
    ctx.fillStyle = '#31363d';
    ctx.fillRect(-c, -c + 3, 8, s - 6);
    ctx.fillRect(c - 8, -c + 3, 8, s - 6);
    ctx.fillStyle = '#5b626b';
    const step = (tank.trackPhase * 10) % 5;
    for (let i = -1; i < 9; i++) {
      const ty = -c + 3 + i * 5 + step;
      if (ty > c - 4 || ty < -c + 2) continue;
      ctx.fillRect(-c + 1, ty, 6, 2);
      ctx.fillRect(c - 7, ty, 6, 2);
    }

    // hull
    ctx.fillStyle = body;
    ctx.fillRect(-c + 8, -c + 5, s - 16, s - 10);
    ctx.fillStyle = dark;
    ctx.fillRect(-c + 8, c - 8, s - 16, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(-c + 8, -c + 5, s - 16, 3);

    // turret
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(0, 1, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath();
    ctx.arc(-2, -1, 3, 0, Math.PI * 2);
    ctx.fill();

    // barrel
    ctx.fillStyle = tank.isPlayer ? '#f8f9fa' : '#e9ecef';
    const bl = tank.isPlayer && tank.tier >= 3 ? 20 : 16;
    ctx.fillRect(-2.5, -c - 4, 5, bl + 4);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(-2.5, -c - 4, 5, 3);

    if (!tank.isPlayer) {
      // armour bars show remaining hit points
      const bars = tank.maxHp;
      for (let i = 0; i < bars; i++) {
        ctx.fillStyle = i < tank.hp ? '#ffecd1' : 'rgba(0,0,0,0.35)';
        ctx.fillRect(-c + 10 + i * 5, c - 12, 4, 4);
      }
      if (tank.marked) {
        ctx.strokeStyle = 'rgba(255,90,90,' + (0.4 + 0.6 * Math.abs(Math.sin(t / 180))).toFixed(3) + ')';
        ctx.lineWidth = 2;
        ctx.strokeRect(-c + 1, -c + 1, s - 2, s - 2);
        ctx.lineWidth = 1;
      }
    }
    ctx.restore();

    if (tank.shield > 0 || tank.spawnProtect > 0) this.drawShield(ctx, tank, t);
  };

  Renderer.prototype.drawSpawnFx = function (ctx, c, t) {
    const n = 4;
    ctx.save();
    ctx.translate(0, 0);
    ctx.rotate((t / 240) % (Math.PI * 2));
    ctx.strokeStyle = '#ffec99';
    ctx.lineWidth = 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (c * 0.35), Math.sin(a) * (c * 0.35));
      ctx.lineTo(Math.cos(a) * (c * 0.95), Math.sin(a) * (c * 0.95));
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.arc(0, 0, c * (0.5 + 0.4 * Math.sin(t / 90)), 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.restore();
  };

  Renderer.prototype.drawShield = function (ctx, tank, t) {
    const c = tank.size / 2;
    ctx.save();
    ctx.translate(tank.x + c, tank.y + c);
    ctx.rotate(t / 220);
    ctx.strokeStyle = 'rgba(140,220,255,0.9)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * Math.PI * 2;
      const a1 = a0 + Math.PI / 7;
      ctx.beginPath();
      ctx.arc(0, 0, c + 2, a0, a1);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    ctx.restore();
  };

  Renderer.prototype.drawWreck = function (ctx, tank) {
    const s = tank.size;
    ctx.save();
    ctx.translate(tank.x, tank.y);
    ctx.fillStyle = '#495057';
    ctx.fillRect(4, 8, s - 8, s - 14);
    ctx.fillStyle = '#343a40';
    ctx.fillRect(8, 4, 8, s - 8);
    ctx.strokeStyle = '#212529';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(6, 10);
    ctx.lineTo(s - 8, s - 10);
    ctx.moveTo(s - 8, 10);
    ctx.lineTo(6, s - 10);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.restore();
  };

  /* -------------------------------------------------------- effects --- */

  Renderer.prototype.drawBullet = function (ctx, b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.dir.angle + Math.PI / 2);
    ctx.fillStyle = b.fromPlayer ? '#fff3bf' : '#ffc9c9';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 8;
    ctx.fillRect(-2.5, -7, 5, 14);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff';
    ctx.fillRect(-1.5, -6, 3, 4);
    ctx.restore();
  };

  Renderer.prototype.drawExplosion = function (ctx, e) {
    const k = U.clamp(e.t / e.dur, 0, 1);
    const max = e.big ? 34 : 16;
    const r = max * (0.35 + 0.65 * k);
    const fade = 1 - k;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.globalAlpha = fade;
    const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, r);
    grad.addColorStop(0, '#fff9db');
    grad.addColorStop(0.35, e.big ? '#ffa94d' : '#ffd43b');
    grad.addColorStop(0.75, '#ff6b6b');
    grad.addColorStop(1, 'rgba(120,20,20,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,235,180,' + (fade * 0.9).toFixed(3) + ')';
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const a = e.seed + (i / 7) * Math.PI * 2;
      const r0 = r * 0.75;
      const r1 = r * (1.1 + 0.5 * k);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    ctx.globalAlpha = 1;
    ctx.restore();
  };

  Renderer.prototype.drawPowerUp = function (ctx, p, t) {
    const blink = p.ttl < 4200 && Math.floor(t / 140) % 2 === 0;
    if (blink) return;
    const info = C.POWERUPS[p.type];
    ctx.save();
    ctx.translate(p.x, p.y);
    const bob = Math.sin((t / 400) + p.phase) * 1.6;
    ctx.translate(0, bob);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    U.roundRect(ctx, 1, 1, p.w - 2, p.h - 2, 6);
    ctx.fill();
    ctx.strokeStyle = info.color;
    ctx.lineWidth = 2;
    U.roundRect(ctx, 1, 1, p.w - 2, p.h - 2, 6);
    ctx.stroke();
    ctx.lineWidth = 1;
    const cx = p.w / 2;
    const cy = p.h / 2;
    ctx.fillStyle = info.color;
    switch (p.type) {
      case 'star':
        this.star(ctx, cx, cy, 5, 11, 5);
        break;
      case 'shield':
        ctx.beginPath();
        ctx.moveTo(cx, cy - 11);
        ctx.lineTo(cx + 9, cy - 5);
        ctx.lineTo(cx + 7, cy + 8);
        ctx.lineTo(cx, cy + 12);
        ctx.lineTo(cx - 7, cy + 8);
        ctx.lineTo(cx - 9, cy - 5);
        ctx.closePath();
        ctx.fill();
        break;
      case 'grenade':
        ctx.beginPath();
        ctx.arc(cx, cy + 3, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(cx - 3, cy - 11, 6, 5);
        break;
      case 'clock':
        ctx.beginPath();
        ctx.arc(cx, cy, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#111';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx, cy - 6);
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + 5, cy + 2);
        ctx.stroke();
        break;
      case 'life':
        ctx.fillRect(cx - 4, cy - 11, 8, 22);
        ctx.fillRect(cx - 11, cy - 4, 22, 8);
        break;
      case 'shovel':
        ctx.fillRect(cx - 2, cy - 11, 4, 14);
        ctx.beginPath();
        ctx.moveTo(cx - 7, cy + 3);
        ctx.lineTo(cx + 7, cy + 3);
        ctx.lineTo(cx + 4, cy + 12);
        ctx.lineTo(cx - 4, cy + 12);
        ctx.closePath();
        ctx.fill();
        break;
      default:
        ctx.fillRect(cx - 9, cy - 9, 18, 18);
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 8px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(p.type.toUpperCase(), cx, p.h - 4);
    ctx.restore();
  };

  Renderer.prototype.star = function (ctx, cx, cy, points, outer, inner) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  };

  /* ---------------------------------------------------------- frame --- */

  Renderer.prototype.draw = function (dt) {
    const g = this.game;
    const ctx = this.ctx;
    this.time += dt;
    const t = this.time;

    if (this.cacheVersion !== g.field.staticVersion) this.paintStatic();

    ctx.clearRect(0, 0, C.W, C.H);
    ctx.drawImage(this.cache, 0, 0);
    this.drawDynamic(ctx, t);

    g.powerups.forEach((p) => this.drawPowerUp(ctx, p, t));
    g.tanks.forEach((tank) => {
      if (tank.spawnProtect > 0 && Math.floor(t / 70) % 2 === 0) return;
      if (!tank.isPlayer || !tank.deathTimer) this.drawTank(ctx, tank, t);
    });
    g.players.forEach((p) => {
      if (p.deathTimer && p.wreckT > 0) this.drawWreck(ctx, p);
    });
    g.bullets.forEach((b) => this.drawBullet(ctx, b));
    g.explosions.forEach((e) => this.drawExplosion(ctx, e));
    this.drawGrass(ctx);

    if (g.state === 'playing' && g.helpT > 0) {
      ctx.globalAlpha = U.clamp(g.helpT / 600, 0, 1);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        g.mode === 'duo'
          ? 'P1 WASD+空格    P2 方向键+回车/右Shift    P 暂停'
          : 'SPACE / J 开火   ·   P 暂停',
        C.W / 2,
        C.H - 16
      );
      ctx.globalAlpha = 1;
    }
  };

  TW.Renderer = Renderer;
})(typeof window !== 'undefined' ? window : globalThis);
