/*
 * Entities: Bullet, Explosion, PowerUp, Tank and its Player/Enemy subclasses.
 * Positions are in field pixels; a tank occupies exactly one 40x40 tile.
 */
(function (global) {
  'use strict';
  const TW = global.TW;
  const C = TW.C;
  const U = TW.U;
  const T = C.T;

  let nextId = 1;

  /* ---------------------------------------------------------- bullet ---- */

  function Bullet(opts) {
    this.id = nextId++;
    this.x = opts.x;
    this.y = opts.y;
    this.dir = opts.dir;
    this.speed = opts.speed;
    this.fromPlayer = !!opts.fromPlayer;
    this.breakSteel = !!opts.breakSteel;
    this.owner = opts.owner;
    this.tier = opts.tier || 0;
    this.dead = false;
    this.r = 4;
    this.life = 0;
  }

  Bullet.prototype.rect = function () {
    return { x: this.x - this.r, y: this.y - this.r, w: this.r * 2, h: this.r * 2 };
  };

  /* -------------------------------------------------------- explosion --- */

  function Explosion(x, y, big) {
    this.x = x;
    this.y = y;
    this.big = !!big;
    this.t = 0;
    this.dur = big ? 460 : 260;
    this.dead = false;
    this.seed = Math.random() * Math.PI * 2;
  }

  /* -------------------------------------------------------- power-up ---- */

  function PowerUp(tx, ty, type) {
    this.type = type;
    this.x = tx * C.TILE;
    this.y = ty * C.TILE;
    this.w = C.TILE;
    this.h = C.TILE;
    this.ttl = 22000;
    this.dead = false;
    this.phase = Math.random() * 6;
  }

  /* ------------------------------------------------------------ tank ---- */

  function Tank(opts) {
    this.id = nextId++;
    this.size = C.TILE;
    this.x = opts.x;
    this.y = opts.y;
    this.dir = opts.dir || C.DIR.UP;
    this.speed = opts.speed || 1.4;
    this.hp = opts.hp || 1;
    this.maxHp = this.hp;
    this.color = opts.color || '#fff';
    this.tint = opts.tint || null;
    this.isPlayer = !!opts.isPlayer;
    this.kind = opts.kind || 'common';
    this.bulletSpeed = opts.bulletSpeed || 3.2;
    this.reload = opts.reload || 700;
    this.cooldown = 0;
    this.moving = false;
    this.trackPhase = 0;
    this.spawnProtect = 1400;
    this.shield = 0;
    this.dead = false;
    this.bullets = 1;
    this.breakSteel = false;
    this.flash = false;
    this.slide = 0;
  }

  Tank.prototype.rect = function () {
    return { x: this.x, y: this.y, w: this.size, h: this.size };
  };

  Tank.prototype.center = function () {
    return { x: this.x + this.size / 2, y: this.y + this.size / 2 };
  };

  Tank.prototype.canFire = function () {
    return this.cooldown <= 0 && this.spawnProtect <= 0;
  };

  Tank.prototype.muzzle = function () {
    const c = this.center();
    const off = this.size / 2 + 4;
    return { x: c.x + this.dir.x * off, y: c.y + this.dir.y * off };
  };

  Tank.prototype.fire = function (game) {
    if (!this.canFire()) return null;
    const m = this.muzzle();
    const b = new Bullet({
      x: m.x,
      y: m.y,
      dir: this.dir,
      speed: this.bulletSpeed,
      fromPlayer: this.isPlayer,
      breakSteel: this.breakSteel,
      owner: this,
      tier: this.tier || 0
    });
    game.bullets.push(b);
    this.cooldown = this.reload;
    game.audio(this.isPlayer ? 'shoot' : 'enemyShoot');
    return b;
  };

  // Move along `dir`; snap the perpendicular axis to the tile grid first so a
  // tank always lines up with the corridors, which are exactly one tile wide.
  Tank.prototype.step = function (game, dir, dist) {
    const was = { x: this.x, y: this.y };
    this.dir = dir;
    let nx = this.x;
    let ny = this.y;
    if (dir.x) {
      ny = U.clamp(U.snap(this.y, C.TILE), 0, C.H - this.size);
      nx += dir.x * dist;
    } else {
      nx = U.clamp(U.snap(this.x, C.TILE), 0, C.W - this.size);
      ny += dir.y * dist;
    }
    if (nx < 0 || ny < 0 || nx > C.W - this.size || ny > C.H - this.size) {
      this.x = was.x;
      this.y = was.y;
      return false;
    }
    const moved = { x: nx, y: ny, w: this.size, h: this.size };
    if (game.field.blocksTank(moved)) {
      this.x = was.x;
      this.y = was.y;
      return false;
    }
    if (game.tankBlocks(moved, this)) {
      this.x = was.x;
      this.y = was.y;
      return false;
    }
    const onIce = game.field.blockFor(moved, function (v) {
      return v === T.ICE;
    });
    this.x = nx;
    this.y = ny;
    this.slide = !!onIce;
    return true;
  };

  Tank.prototype.hits = function (other) {
    return U.overlap(this.rect(), other.rect());
  };

  /* ------------------------------------------------------ player ------ */

  function PlayerTank(opts) {
    Tank.call(this, opts);
    this.isPlayer = true;
    this.slot = opts.slot;
    this.tier = 1;
    this.applyTier();
    this.score = 0;
    this.lives = opts.lives || 3;
    this.deathTimer = 0;
    this.kills = 0;
    this.wreckT = 0;
    this.liveBullets = [];
    this.startTile = opts.start || C.PLAYER_TILES[opts.slot];
  }

  PlayerTank.prototype = Object.create(Tank.prototype);
  PlayerTank.prototype.constructor = PlayerTank;

  PlayerTank.prototype.applyTier = function () {
    const t = C.PLAYER_TIERS[U.clamp(this.tier, 1, 4) - 1];
    this.bulletSpeed = t.bullet;
    this.reload = t.reload;
    this.breakSteel = t.breakSteel;
    this.bullets = t.double ? 2 : 1;
  };

  PlayerTank.prototype.upgrade = function () {
    if (this.tier < 4) this.tier++;
    this.applyTier();
  };

  PlayerTank.prototype.activeBullets = function () {
    let n = 0;
    const keep = [];
    for (let i = 0; i < this.liveBullets.length; i++) {
      const b = this.liveBullets[i];
      if (b && !b.dead) {
        keep.push(b);
        n++;
      }
    }
    this.liveBullets = keep;
    return n;
  };

  PlayerTank.prototype.tryFire = function (game) {
    if (this.activeBullets() >= this.bullets) return;
    const b = this.fire(game);
    if (b) this.liveBullets.push(b);
  };

  PlayerTank.prototype.respawn = function (game) {
    const p = this.startTile || C.PLAYER_TILES[this.slot];
    this.x = p.tx * C.TILE;
    this.y = p.ty * C.TILE;
    this.dir = C.DIR.UP;
    this.spawnProtect = 2000;
    this.shield = 2000;
    this.deathTimer = 0;
    this.liveBullets = [];
    this.applyTier();
  };

  PlayerTank.prototype.kill = function (game) {
    if (this.shield > 0 || this.spawnProtect > 0) return;
    this.deathTimer = 1;
    this.wreckT = 900;
    game.explosions.push(new Explosion(this.x + this.size / 2, this.y + this.size / 2, true));
    game.audio('explodeBig');
  };

  /* ------------------------------------------------------- enemy ------ */

  function EnemyTank(opts) {
    Tank.call(this, opts);
    this.isPlayer = false;
    this.tier = 1;
    this.thinkTimer = 0;
    this.fireTimer = U.rand(400, 1500);
    this.marked = !!opts.marked;
    this.tookCorner = 0;
    this.trapped = 0;
  }

  EnemyTank.prototype = Object.create(Tank.prototype);
  EnemyTank.prototype.constructor = EnemyTank;

  EnemyTank.prototype.pickDirection = function (game) {
    const c = this.center();
    const base = game.baseCenter();
    const dirs = [C.DIR.UP, C.DIR.DOWN, C.DIR.LEFT, C.DIR.RIGHT];
    const weights = [];
    const player = game.nearestPlayer(c.x, c.y);

    dirs.forEach(function (d) {
      let w = 1;
      const tx = c.x + d.x * 400;
      const ty = c.y + d.y * 400;
      if (base && U.dist(tx, ty, base.x, base.y) < U.dist(c.x, c.y, base.x, base.y)) w += 3;
      if (player && U.dist(tx, ty, player.x, player.y) < U.dist(c.x, c.y, player.x, player.y)) w += 2.2;
      if (d === C.DIR.DOWN) w += 0.8;
      if (!game.field.blocksTank({
        x: this.x + d.x * (this.size + 6),
        y: this.y + d.y * (this.size + 6),
        w: this.size,
        h: this.size
      })) {
        w += 1.4;
      } else {
        w *= 0.18;
      }
      weights.push(w);
    }, this);

    let total = 0;
    weights.forEach(function (w) {
      total += w;
    });
    let r = Math.random() * total;
    for (let i = 0; i < dirs.length; i++) {
      r -= weights[i];
      if (r <= 0) return dirs[i];
    }
    return dirs[3];
  };

  EnemyTank.prototype.update = function (game, dt) {
    if (game.frozen > 0) return;
    this.moving = false;
    this.thinkTimer -= dt;
    this.fireTimer -= dt;

    if (this.thinkTimer <= 0) {
      this.dir = this.pickDirection(game);
      this.thinkTimer = U.rand(700, 2200);
    }

    const moved = this.step(game, this.dir, this.speed * dt * 0.06);
    if (!moved) {
      this.trapped += dt;
      if (this.trapped > 120) {
        this.dir = this.pickDirection(game);
        this.thinkTimer = U.rand(600, 1600);
        this.trapped = 0;
      }
    } else {
      this.trapped = 0;
      this.moving = true;
      this.trackPhase += dt * 0.02;
    }

    if (this.fireTimer <= 0) {
      const target = this.aimTarget(game);
      if (target) {
        this.dir = target;
        this.fire(game);
        this.fireTimer = U.rand(900, 2400);
      } else if (U.chance(0.22)) {
        // suppressive shot down the lane it is already facing
        this.fire(game);
        this.fireTimer = U.rand(1400, 3000);
      } else {
        this.fireTimer = 240;
      }
    }
  };

  // Shoot only down a clear lane, so enemies do not waste rounds on walls.
  EnemyTank.prototype.aimTarget = function (game) {
    const c = this.center();
    const base = game.baseCenter();
    const player = game.nearestPlayer(c.x, c.y);
    const shots = [];
    if (base) shots.push({ p: base, d: C.DIR.DOWN, w: 1 });
    if (player) {
      const dx = player.x - c.x;
      const dy = player.y - c.y;
      if (Math.abs(dx) > Math.abs(dy)) {
        shots.push({ p: player, d: dx > 0 ? C.DIR.RIGHT : C.DIR.LEFT, w: 2 });
      } else {
        shots.push({ p: player, d: dy > 0 ? C.DIR.DOWN : C.DIR.UP, w: 2 });
      }
    }
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i];
      if (Math.abs(c.x - s.p.x) > 26 && Math.abs(c.y - s.p.y) > 26) continue;
      if (!game.clearLine(c.x, c.y, s.p.x, s.p.y)) continue;
      if (s.d.x === 0 && Math.abs(c.x - s.p.x) > 26) continue;
      if (s.d.y === 0 && Math.abs(c.y - s.p.y) > 26) continue;
      if (U.dist(c.x, c.y, s.p.x, s.p.y) < 24) continue;
      return s.d;
    }
    return null;
  };

  EnemyTank.prototype.damage = function (game, amount) {
    this.hp -= amount || 1;
    if (this.hp > 0) {
      game.audio('clang');
      game.explosions.push(new Explosion(this.x + this.size / 2, this.y + this.size / 2, false));
      return false;
    }
    return true;
  };

  TW.Bullet = Bullet;
  TW.Explosion = Explosion;
  TW.PowerUp = PowerUp;
  TW.Tank = Tank;
  TW.PlayerTank = PlayerTank;
  TW.EnemyTank = EnemyTank;
})(typeof window !== 'undefined' ? window : globalThis);
