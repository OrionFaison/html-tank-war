/*
 * Game loop, state machine, collisions, spawning and HUD wiring.
 */
(function (global) {
  'use strict';
  const TW = global.TW;
  const C = TW.C;
  const T = C.T;
  const U = TW.U;
  const STEP = 1000 / 60;
  const HS_KEY = 'tankwar.hiscore.v1';
  const PROG_KEY = 'tankwar.progress.v1';
  const MENU_MODES = ['solo', 'duo'];
  const MENU_UP = ['KeyW', 'ArrowUp', 'KeyA', 'ArrowLeft'];
  const MENU_DOWN = ['KeyS', 'ArrowDown', 'KeyD', 'ArrowRight'];

  function Game(opts) {
    this.canvas = opts.canvas;
    this.dom = opts.dom;
    this.field = new TW.Field();
    this.renderer = new TW.Renderer(opts.canvas, this);
    this.input = new TW.Input(this);

    this.state = 'menu';
    this.mode = 'solo';
    this.menuIndex = 0;
    this.levelIndex = 0;
    this.players = [];
    this.enemies = [];
    this.tanks = [];
    this.bullets = [];
    this.explosions = [];
    this.powerups = [];
    this.frozen = 0;
    this.shovelT = 0;
    this.helpT = 0;
    this.time = 0;
    this.score = 0;
    this.hiScore = this.loadHi();
    this.prog = this.loadProg();
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.spawnCursor = 0;
    this.marksLeft = 0;
    this.killsForDrop = 0;
    this.levelStartScore = 0;
    this.levelStartT = 0;
    this._acc = 0;
    this._last = 0;
    this._raf = null;
    this.onStateChange = opts.onStateChange || function () {};
  }

  /* --------------------------------------------------------- storage -- */

  Game.prototype.loadHi = function () {
    try {
      return parseInt(global.localStorage.getItem(HS_KEY) || '0', 10) || 0;
    } catch (e) {
      return 0;
    }
  };

  Game.prototype.saveHi = function () {
    try {
      if (this.score > this.hiScore) {
        this.hiScore = this.score;
        global.localStorage.setItem(HS_KEY, String(this.hiScore));
      }
    } catch (e) {
      /* private mode: keep the session score only */
    }
  };

  // Per-mode record, so the title screen can show what each mode has reached.
  Game.prototype.loadProg = function () {
    const fresh = {
      solo: { best: 0, hi: 0, cleared: false },
      duo: { best: 0, hi: 0, cleared: false }
    };
    try {
      const raw = global.localStorage.getItem(PROG_KEY);
      if (!raw) return fresh;
      const v = JSON.parse(raw) || {};
      ['solo', 'duo'].forEach(function (k) {
        const p = v[k];
        if (!p) return;
        fresh[k].best = Math.min(TW.LEVELS.length, Math.max(0, parseInt(p.best, 10) || 0));
        fresh[k].hi = Math.max(0, parseInt(p.hi, 10) || 0);
        fresh[k].cleared = !!p.cleared;
      });
    } catch (e) {
      return fresh;
    }
    return fresh;
  };

  Game.prototype.progKey = function () {
    return this.mode === 'duo' ? 'duo' : 'solo';
  };

  Game.prototype.recordProg = function (stagesCleared, won) {
    const p = this.prog[this.progKey()];
    if (!p) return;
    if (stagesCleared > p.best) p.best = Math.min(TW.LEVELS.length, stagesCleared);
    if (won) p.cleared = true;
    if (this.score > p.hi) p.hi = this.score;
    try {
      global.localStorage.setItem(PROG_KEY, JSON.stringify(this.prog));
    } catch (e) {
      /* private mode: keep the session record only */
    }
  };

  Game.prototype.audio = function (name) {
    TW.audio.play(name);
  };

  /* ------------------------------------------------------------ setup - */

  Game.prototype.makePlayers = function () {
    const n = this.mode === 'duo' ? 2 : 1;
    this.players = [];
    for (let i = 0; i < n; i++) {
      const p = C.PLAYER_TILES[i];
      const tank = new TW.PlayerTank({
        x: p.tx * C.TILE,
        y: p.ty * C.TILE,
        dir: C.DIR.UP,
        speed: 1.65,
        hp: 1,
        color: i === 0 ? C.COLOR.p1 : C.COLOR.p2,
        slot: i,
        lives: 3,
        start: p
      });
      tank.spawnProtect = 1600;
      tank.liveBullets = [];
      this.players.push(tank);
    }
  };

  Game.prototype.loadLevel = function (index) {
    this.levelIndex = U.clamp(index, 0, TW.LEVELS.length - 1);
    const lv = TW.LEVELS[this.levelIndex];
    this.level = lv;
    this.field.load(lv);
    this.enemies = [];
    this.bullets = [];
    this.explosions = [];
    this.powerups = [];
    this.frozen = 0;
    this.shovelT = 0;
    this.helpT = this.mode === 'duo' ? 4200 : 2600;
    this.remaining = lv.total;
    this.spawnQueue = [];
    this.spawnTimer = 800;
    this.spawnCursor = 0;
    this.marksLeft = 3;
    this.killsForDrop = 0;
    this.levelStartScore = this.score;
    this.levelStartT = this.time;
    this.players.forEach(function (p) {
      p.tier = Math.max(1, Math.min(p.tier, 4));
      p.respawn(this);
    }, this);
    this.syncTanks();
    this.renderer.cacheVersion = -1;
  };

  Game.prototype.syncTanks = function () {
    this.tanks = this.players.filter(function (p) {
      return !p.deathTimer;
    }).concat(this.enemies);
  };

  Game.prototype.start = function (mode) {
    this.mode = mode || 'solo';
    this.score = 0;
    // A control that keeps focus would eat Space/Enter during the match.
    if (global.document && global.document.activeElement) global.document.activeElement.blur();
    this.makePlayers();
    this.loadLevel(0);
    this.state = 'playing';
    TW.audio.unlock();
    this.audio('start');
    this.hideOverlay();
    this.onStateChange();
    this.syncHud();
  };

  Game.prototype.restart = function () {
    this.start(this.mode);
  };

  Game.prototype.toMenu = function () {
    this.state = 'menu';
    this.showMenu();
    this.onStateChange();
  };

  /* -------------------------------------------------------- geometry -- */

  Game.prototype.tankBlocks = function (rect, self) {
    for (let i = 0; i < this.tanks.length; i++) {
      const t = this.tanks[i];
      if (t === self || t.dead || t.deathTimer) continue;
      if (U.overlap(rect, t.rect())) return true;
    }
    return false;
  };

  Game.prototype.baseCenter = function () {
    if (!this.field.baseAlive) return null;
    const b = C.BASE_TILE;
    return { x: b.tx * C.TILE + C.TILE / 2, y: b.ty * C.TILE + C.TILE / 2 };
  };

  Game.prototype.nearestPlayer = function (x, y) {
    let best = null;
    let bd = Infinity;
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      if (p.deathTimer) continue;
      const d = U.dist(x, y, p.x + p.size / 2, p.y + p.size / 2);
      if (d < bd) {
        bd = d;
        best = { x: p.x + p.size / 2, y: p.y + p.size / 2, tank: p };
      }
    }
    return best;
  };

  Game.prototype.clearLine = function (x0, y0, x1, y1) {
    const solid = function (v) {
      return v === T.BRICK || v === T.STEEL || v === T.BASE;
    };
    let ok = true;
    U.forEachPointAlong(x0, y0, x1, y1, C.CELL * 0.6, (x, y) => {
      const cx = Math.floor(x / C.CELL);
      const cy = Math.floor(y / C.CELL);
      if (solid(this.field.get(cx, cy))) {
        ok = false;
        return false;
      }
    });
    return ok;
  };

  Game.prototype.freeTiles = function () {
    const out = [];
    for (let ty = 0; ty < C.TILES; ty++) {
      for (let tx = 0; tx < C.TILES; tx++) {
        const r = { x: tx * C.TILE, y: ty * C.TILE, w: C.TILE, h: C.TILE };
        if (this.field.blocksTank(r)) continue;
        if (this.tankBlocks(r, null)) continue;
        out.push({ tx: tx, ty: ty });
      }
    }
    return out;
  };

  /* --------------------------------------------------------- spawning */

  Game.prototype.updateSpawner = function (dt) {
    if (this.remaining <= 0 || this.enemies.length >= this.level.maxOnScreen) return;
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;

    const s = C.SPAWN_TILES[this.spawnCursor % C.SPAWN_TILES.length];
    this.spawnCursor++;
    const rect = { x: s.tx * C.TILE, y: s.ty * C.TILE, w: C.TILE, h: C.TILE };
    if (this.field.blocksTank(rect) || this.tankBlocks(rect, null)) {
      this.spawnTimer = 420;
      return;
    }
    const kind = U.pick(this.level.kinds);
    const def = C.ENEMY_KINDS[kind];
    const scaled = kind === 'armor' ? 4 : 1;
    const e = new TW.EnemyTank({
      x: rect.x,
      y: rect.y,
      dir: C.DIR.DOWN,
      speed: def.speed * (1 + this.levelIndex * 0.05),
      hp: scaled,
      bulletSpeed: def.bullet,
      reload: 900,
      kind: kind,
      tint: def.tint,
      marked: this.marksLeft > 0
    });
    if (e.marked) this.marksLeft--;
    this.enemies.push(e);
    this.remaining--;
    this.spawnTimer = U.rand(1500, 2600);
    this.syncTanks();
  };

  /* ---------------------------------------------------------- bullets - */

  Game.prototype.updateBullets = function (dt) {
    const frames = dt / STEP;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (b.dead) {
        this.bullets.splice(i, 1);
        continue;
      }
      let travel = b.speed * frames;
      let guard = 0;
      let remove = false;
      while (travel > 0 && guard++ < 12) {
        const d = Math.min(3, travel);
        travel -= d;
        b.x += b.dir.x * d;
        b.y += b.dir.y * d;
        if (this.collideBullet(b)) {
          remove = true;
          break;
        }
      }
      b.life += dt;
      b.dead = b.dead || remove || b.life > 4000;
      if (b.dead) this.bullets.splice(i, 1);
    }
  };

  Game.prototype.collideBullet = function (b) {
    const r = b.rect();

    if (b.x < 2 || b.y < 2 || b.x > C.W - 2 || b.y > C.H - 2) {
      this.explosions.push(new TW.Explosion(U.clamp(b.x, 6, C.W - 6), U.clamp(b.y, 6, C.H - 6), false));
      b.dead = true;
      return true;
    }

    const hit = this.field.blocksBullet(r);
    if (hit) {
      if (hit.code === T.BASE) {
        this.destroyBase();
      } else if (hit.code === T.BRICK || (hit.code === T.STEEL && b.breakSteel)) {
        this.field.shatter(b.x + b.dir.x * 4, b.y + b.dir.y * 4, b.breakSteel && hit.code === T.STEEL);
        this.explosions.push(new TW.Explosion(b.x, b.y, false));
        this.audio('hit');
      } else {
        this.explosions.push(new TW.Explosion(b.x, b.y, false));
        this.audio('hit');
      }
      b.dead = true;
      return true;
    }

    // bullets from opposite sides cancel out
    for (let i = 0; i < this.bullets.length; i++) {
      const o = this.bullets[i];
      if (o === b || o.dead || o.fromPlayer === b.fromPlayer) continue;
      if (U.overlap(r, o.rect())) {
        o.dead = true;
        b.dead = true;
        this.explosions.push(new TW.Explosion((b.x + o.x) / 2, (b.y + o.y) / 2, false));
        return true;
      }
    }

    const tanks = this.tanks;
    for (let j = 0; j < tanks.length; j++) {
      const t = tanks[j];
      if (t.dead || t.deathTimer) continue;
      if (t === b.owner) continue;
      if (b.fromPlayer && t.isPlayer) continue;
      if (!b.fromPlayer && !t.isPlayer) continue;
      if (!U.overlap(r, t.rect())) continue;
      if (t.spawnProtect > 0) continue;

      if (b.fromPlayer) {
        const killed = t.damage(this, 1);
        if (killed) this.killEnemy(t, b.owner);
      } else {
        if (t.shield > 0) {
          t.shield = 0;
          this.audio('clang');
        } else {
          this.killPlayer(t);
        }
      }
      b.dead = true;
      return true;
    }
    return false;
  };

  Game.prototype.killEnemy = function (e, killer) {
    e.dead = true;
    this.explosions.push(new TW.Explosion(e.x + e.size / 2, e.y + e.size / 2, true));
    this.audio('explodeSmall');
    const def = C.ENEMY_KINDS[e.kind];
    if (killer && killer.isPlayer) {
      killer.score += def.score;
      killer.kills++;
    }
    this.score += def.score;
    this.enemies = this.enemies.filter(function (t) {
      return t !== e;
    });
    this.players.forEach(function (p) {
      p.liveBullets = p.liveBullets.filter(function (b) {
        return b.owner !== e && !b.dead;
      });
    });

    this.killsForDrop++;
    const drop = e.marked || (this.marksLeft <= 0 && this.killsForDrop >= 5 && U.chance(0.5));
    if (drop) {
      this.killsForDrop = 0;
      this.spawnPowerUp();
    }
    this.syncTanks();
    this.syncHud();
  };

  Game.prototype.killPlayer = function (p) {
    p.lives--;
    p.tier = 1;
    p.kill(this);
    this.saveHi();
    this.syncTanks();
    this.syncHud();
  };

  Game.prototype.destroyBase = function () {
    if (!this.field.hitBase()) return;
    this.explosions.push(new TW.Explosion(C.BASE_TILE.tx * C.TILE + 20, C.BASE_TILE.ty * C.TILE + 20, true));
    this.audio('explodeBig');
    this.gameOver('基地被摧毁', 'THE EAGLE IS GONE');
  };

  /* -------------------------------------------------------- powerups -- */

  Game.prototype.spawnPowerUp = function () {
    if (this.powerups.length >= 2) this.powerups.shift();
    const free = this.freeTiles().filter(function (f) {
      return f.ty < 11;
    });
    if (!free.length) return;
    const types = Object.keys(C.POWERUPS);
    const spot = U.pick(free);
    this.powerups.push(new TW.PowerUp(spot.tx, spot.ty, U.pick(types)));
  };

  Game.prototype.applyPowerUp = function (p, type) {
    this.audio(type === 'life' ? 'life' : 'powerup');
    switch (type) {
      case 'star':
        p.upgrade();
        break;
      case 'shield':
        p.shield = 8000;
        break;
      case 'grenade':
        this.enemies.slice().forEach((e) => this.killEnemy(e, p));
        this.audio('explodeBig');
        break;
      case 'clock':
        this.frozen = 9000;
        break;
      case 'life':
        p.lives++;
        break;
      case 'shovel':
        this.field.reinforceBase(true);
        this.shovelT = 14000;
        break;
      default:
        break;
    }
    this.syncHud();
  };

  Game.prototype.updatePowerUps = function (dt) {
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const pu = this.powerups[i];
      pu.ttl -= dt;
      if (pu.ttl <= 0) {
        this.powerups.splice(i, 1);
        continue;
      }
      for (let j = 0; j < this.players.length; j++) {
        const p = this.players[j];
        if (p.deathTimer) continue;
        if (U.overlap(p.rect(), { x: pu.x, y: pu.y, w: pu.w, h: pu.h })) {
          this.powerups.splice(i, 1);
          this.applyPowerUp(p, pu.type);
          break;
        }
      }
    }
    if (this.shovelT > 0) {
      this.shovelT -= dt;
      if (this.shovelT <= 0) this.field.reinforceBase(false);
    }
  };

  /* ----------------------------------------------------------- loop --- */

  Game.prototype.update = function (dt) {
    this.time += dt;
    if (this.helpT > 0) this.helpT -= dt;
    if (this.frozen > 0) this.frozen -= dt;

    this.updateSpawner(dt);

    for (let i = 0; i < this.tanks.length; i++) {
      const t = this.tanks[i];
      if (t.deathTimer || t.dead) continue;
      if (t.spawnProtect > 0) t.spawnProtect -= dt;
      if (t.shield > 0) t.shield -= dt;
      if (t.cooldown > 0) t.cooldown -= dt;

      if (t.isPlayer) {
        this.updatePlayer(t, dt);
      } else {
        t.update(this, dt);
      }
    }

    this.updateBullets(dt);
    this.updatePowerUps(dt);

    for (let i = this.players.length - 1; i >= 0; i--) {
      const p = this.players[i];
      if (p.deathTimer) {
        p.wreckT -= dt;
        if (p.lives >= 0 && p.wreckT <= 0) {
          p.deathTimer = 0;
          p.respawn(this);
          this.syncTanks();
        }
      }
    }

    for (let k = this.explosions.length - 1; k >= 0; k--) {
      const e = this.explosions[k];
      e.t += dt;
      if (e.t >= e.dur) this.explosions.splice(k, 1);
    }

    this.syncTanks();
    this.checkLevelEnd();
  };

  Game.prototype.updatePlayer = function (p, dt) {
    p.moving = false;
    const dir = this.input.dirFor(p.slot);
    if (dir) {
      const moved = p.step(this, dir, p.speed * dt * 0.06);
      p.moving = moved;
      if (moved) {
        p.trackPhase += dt * 0.02;
        p.moveTick = (p.moveTick || 0) + dt;
        if (p.moveTick > 220) {
          p.moveTick = 0;
          this.audio('move');
        }
      }
    }
    if (this.input.wantsFire(p.slot)) p.tryFire(this);
  };

  Game.prototype.checkLevelEnd = function () {
    if (this.state !== 'playing') return;
    if (!this.field.baseAlive) return;
    if (this.remaining > 0 || this.enemies.length > 0) return;

    const alive = this.players.some(function (p) {
      return p.lives >= 0;
    });
    if (!alive) return;

    const timeBonus = Math.max(0, 300 - Math.floor((this.time - this.levelStartT) / 1000) * 2);
    this.bonus = this.level.bonus + timeBonus;
    const last = this.levelIndex >= TW.LEVELS.length - 1;
    this.score += this.bonus;
    this.saveHi();
    this.recordProg(this.levelIndex + 1, last);
    this.audio('clear');
    if (last) {
      this.state = 'win';
      this.showEnd(true);
    } else {
      this.state = 'clear';
      this.showClear();
    }
    this.onStateChange();
  };

  Game.prototype.nextLevel = function () {
    this.loadLevel(this.levelIndex + 1);
    this.state = 'playing';
    this.hideOverlay();
    this.onStateChange();
    this.syncHud();
    this.audio('start');
  };

  Game.prototype.gameOver = function (reasonZh, reasonEn) {
    this.state = 'over';
    this.overReason = reasonZh || '全部坦克阵亡';
    this.overReasonEn = reasonEn || 'ALL TANKS DESTROYED';
    this.saveHi();
    this.recordProg(this.levelIndex, false);
    this.audio('over');
    this.showEnd(false);
    this.onStateChange();
  };

  Game.prototype.checkGameOver = function () {
    if (this.state !== 'playing') return;
    const anyLeft = this.players.some(function (p) {
      return p.lives >= 0;
    });
    if (anyLeft) return;
    this.gameOver('全部坦克阵亡', 'ALL TANKS DESTROYED');
  };

  Game.prototype.tick = function (dt) {
    if (this.state === 'playing') {
      this.update(dt);
      this.checkGameOver();
      this.syncHudSoft();
    } else if (this.state === 'paused' || this.state === 'clear' || this.state === 'over' || this.state === 'win') {
      // keep effects alive so explosions finish animating behind overlays
      for (let k = this.explosions.length - 1; k >= 0; k--) {
        const e = this.explosions[k];
        e.t += dt;
        if (e.t >= e.dur) this.explosions.splice(k, 1);
      }
      this.time += dt;
    }
  };

  Game.prototype.frame = function (ts) {
    if (!this._last) this._last = ts;
    let delta = ts - this._last;
    this._last = ts;
    if (delta > 120) delta = 120;
    this._acc += delta;
    let guard = 0;
    while (this._acc >= STEP && guard++ < 5) {
      this.tick(STEP);
      this._acc -= STEP;
    }
    this.renderer.draw(delta);
    this._raf = global.requestAnimationFrame((t) => this.frame(t));
  };

  Game.prototype.run = function () {
    this.resize();
    this.input.attach();
    this._last = 0;
    if (!this._raf) this._raf = global.requestAnimationFrame((t) => this.frame(t));
  };

  Game.prototype.resize = function () {
    this.renderer.resize();
  };

  /* --------------------------------------------------------- keys ----- */

  Game.prototype.onKey = function (code, e) {
    // A focused button already activates itself with Space/Enter.
    if (TW.Input.isControl(e && e.target) && (code === 'Enter' || code === 'Space')) return;
    if (code === 'KeyM') {
      TW.audio.unlock();
      TW.audio.setMuted(!TW.audio.muted);
      this.syncHud();
      this.onStateChange();
      return;
    }
    if (this.state === 'playing' && (code === 'KeyP' || code === 'Escape')) {
      this.pause();
      return;
    }
    if (this.state === 'paused' && (code === 'KeyP' || code === 'Escape' || code === 'Space')) {
      this.resume();
      return;
    }
    if (this.state === 'menu') {
      if (code === 'Digit1' || code === 'Numpad1') {
        this.start('solo');
      } else if (code === 'Digit2' || code === 'Numpad2') {
        this.start('duo');
      } else if (MENU_UP.indexOf(code) !== -1) {
        this.moveMenu(-1);
      } else if (MENU_DOWN.indexOf(code) !== -1) {
        this.moveMenu(1);
      } else if (code === 'Enter' || code === 'Space') {
        this.start(MENU_MODES[this.menuIndex]);
      }
      return;
    }
    if ((this.state === 'over' || this.state === 'win') && (code === 'Enter' || code === 'Space')) {
      this.restart();
      return;
    }
    if (this.state === 'clear' && (code === 'Enter' || code === 'Space')) {
      this.nextLevel();
    }
  };

  Game.prototype.pause = function () {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.audio('pause');
    this.showPause();
    this.onStateChange();
  };

  Game.prototype.resume = function () {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this._last = 0;
    this.audio('pause');
    this.hideOverlay();
    this.onStateChange();
  };

  /* ------------------------------------------------------------ HUD --- */

  Game.prototype.syncHud = function () {
    const d = this.dom;
    if (!d) return;
    const p = this.players[0];
    if (d.score) d.score.textContent = String(this.score).padStart(6, '0');
    if (d.hi) d.hi.textContent = String(Math.max(this.hiScore, this.score)).padStart(6, '0');
    if (d.level) d.level.textContent = this.levelIndex + 1 + ' / ' + TW.LEVELS.length;
    if (d.levelName) d.levelName.textContent = this.level ? this.level.name : '-';
    if (d.enemies) {
      const left = this.remaining + this.enemies.length;
      d.enemies.textContent = this.level ? String(left).padStart(2, '0') : '—';
    }
    if (d.lives) {
      d.lives.innerHTML = '';
      this.players.forEach((pl, i) => {
        const n = Math.max(0, pl.lives);
        const tag = document.createElement('span');
        tag.className = 'life';
        tag.style.color = i === 0 ? C.COLOR.p1 : C.COLOR.p2;
        tag.textContent = (this.mode === 'duo' ? 'P' + (i + 1) + ' ' : '') + '×' + n;
        d.lives.appendChild(tag);
      });
    }
    if (d.tier) {
      d.tier.textContent = p ? 'LV ' + p.tier + (p.breakSteel ? ' · 破钢' : '') : 'LV 1';
    }
    const s = [];
    if (this.frozen > 0) s.push('冻结 ' + Math.ceil(this.frozen / 1000) + 's');
    if (this.shovelT > 0) s.push('钢墙 ' + Math.ceil(this.shovelT / 1000) + 's');
    if (this.players.some((pl) => pl.shield > 0)) s.push('护盾');
    if (this.mode === 'duo' && this.players[1] && this.players[1].tier > 1) {
      s.push('P2 LV ' + this.players[1].tier);
    }
    if (d.status) d.status.textContent = s.length ? s.join(' · ') : '—';
    if (d.muteBtn) {
      d.muteBtn.textContent = TW.audio.muted ? '♪ 已静音' : '♪ 音效开';
      d.muteBtn.setAttribute('aria-pressed', String(TW.audio.muted));
    }
  };

  Game.prototype.syncHudSoft = function () {
    const d = this.dom;
    if (!d) return;
    if (d.score) d.score.textContent = String(this.score).padStart(6, '0');
    if (d.enemies) d.enemies.textContent = String(this.remaining + this.enemies.length).padStart(2, '0');
    if (!this._hudBeat || this.time - this._hudBeat > 400) {
      this._hudBeat = this.time;
      this.syncHud();
    }
  };

  /* -------------------------------------------------------- overlays -- */

  Game.prototype.progLine = function (mode) {
    const p = this.prog && this.prog[mode];
    if (!p) return '';
    if (!p.best && !p.hi && !p.cleared) return '尚未开始';
    let s = '已通关 ' + p.best + '/' + TW.LEVELS.length + ' · 最高 ' + String(p.hi).padStart(6, '0');
    if (p.cleared) s += ' · 全通关 ✓';
    return s;
  };

  Game.prototype.showMenu = function () {
    const lvRows = TW.LEVELS.map(function (l, i) {
      return '<li><span class="lv-n">' + (i + 1) + '</span><b>' + l.name + '</b><em>' + l.subtitle + '</em></li>';
    }).join('');
    const keys = function (list) {
      return list.map(function (k) { return '<kbd>' + k + '</kbd>'; }).join('');
    };
    this.setOverlay({
      grid: true,
      title: 'TANK WAR',
      sub: '选择下方模式开始 · HTML5 坦克大战 · Battle City 玩法',
      html:
        '<p class="tip">「单人」与「双人」是<b>两个并列的模式</b>，随时都能直接选，' +
        '<b>不需要先通关另一个</b>；关卡 1 → 5 只在所选模式内部按顺序进行，不能跳关。' +
        '也可以用 ' + keys(['↑', '↓']) + ' 移动高亮后按 ' + keys(['回车']) + '，或直接按 ' + keys(['1', '2']) + '。</p>' +
        '<h4>目标</h4>' +
        '<p>每关击毁全部敌军坦克，同时守住底部的 <b>基地鹰徽</b>；基地被毁或全员阵亡即结束。</p>' +
        '<div class="cols">' +
        '<div><h4>操作</h4>' +
        '<table class="ctrl"><tr><th>单人</th><td>移动 ' + keys(['W', 'A', 'S', 'D']) + '／方向键<br>开火 ' + keys(['空格', 'J']) + '</td></tr>' +
        '<tr><th>P1</th><td>移动 ' + keys(['W', 'A', 'S', 'D']) + '<br>开火 ' + keys(['空格', 'F']) + '</td></tr>' +
        '<tr><th>P2</th><td>移动 ' + keys(['↑', '←', '↓', '→']) + '<br>开火 ' + keys(['回车', '右Shift', '小键盘0']) + '</td></tr>' +
        '<tr><th>系统</th><td>' + keys(['P']) + '暂停 · ' + keys(['M']) + '静音 · ' + keys(['R']) + '重开</td></tr></table>' +
        '<p class="tip">双人时若按回车没反应，多半是中文输入法占用了该键，切到英文即可；' +
        'P2 也可以改用右 Shift 开火。每辆车同屏只能有 1 发自己的炮弹（LV4 是 2 发）。</p></div>' +
        '<div><h4>地形</h4><ul class="mini">' +
        '<li><i class="t brick"></i>砖墙：炮弹逐级击碎</li>' +
        '<li><i class="t steel"></i>钢墙：需 LV3 以上火力</li>' +
        '<li><i class="t water"></i>水域：挡坦克不挡炮弹</li>' +
        '<li><i class="t grass"></i>草丛：遮挡坦克</li>' +
        '<li><i class="t ice"></i>冰面：会打滑</li>' +
        '<li><i class="t base"></i>鹰徽：被毁即失败</li>' +
        '</ul><h4>关卡顺序</h4><ul class="lv-list">' + lvRows + '</ul></div>' +
        '</div>',
      buttons: [
        {
          label: '单人模式',
          hint: '1',
          note: 'WASD／方向键 + 空格',
          prog: this.progLine('solo'),
          mode: 'solo',
          act: () => this.start('solo')
        },
        {
          label: '双人合作',
          hint: '2',
          note: 'P1 WASD · P2 方向键',
          prog: this.progLine('duo'),
          mode: 'duo',
          act: () => this.start('duo')
        }
      ]
    });
    this.markMenuSelection();
  };

  Game.prototype.moveMenu = function (delta) {
    const n = MENU_MODES.length;
    const next = (((this.menuIndex + delta) % n) + n) % n;
    if (next === this.menuIndex) return;
    this.menuIndex = next;
    this.audio('menu');
    this.markMenuSelection();
  };

  Game.prototype.markMenuSelection = function () {
    const d = this.dom;
    if (!d || !d.actions || !d.actions.querySelectorAll) return;
    const cur = MENU_MODES[this.menuIndex] || 'solo';
    const list = d.actions.querySelectorAll('[data-mode]');
    for (let i = 0; i < list.length; i++) {
      list[i].classList.toggle('sel', list[i].getAttribute('data-mode') === cur);
    }
  };

  Game.prototype.showPause = function () {
    this.setOverlay({
      title: 'PAUSED',
      sub: '游戏暂停',
      html: '<p class="hint">按 P 或点击按钮继续；暂停中敌军同样静止。</p>',
      buttons: [
        { label: '继续游戏', hint: 'P', act: () => this.resume() },
        { label: '重新开始', hint: 'R', act: () => this.restart() },
        { label: '返回标题', act: () => this.toMenu() }
      ]
    });
  };

  Game.prototype.showClear = function () {
    const lv = TW.LEVELS[this.levelIndex + 1];
    this.setOverlay({
      title: 'STAGE ' + (this.levelIndex + 1) + ' CLEAR',
      sub: '关卡完成！',
      html:
        '<table class="stats"><tr><td>本关得分</td><td>' +
        (this.score - this.levelStartScore) +
        '</td></tr><tr><td>通关奖励</td><td>+' +
        this.bonus +
        '</td></tr><tr><td>累计总分</td><td><b>' +
        this.score +
        '</b></td></tr><tr><td>本模式进度</td><td>' +
        this.progLine(this.progKey()) +
        '</td></tr></table>' +
        '<p class="hint">下一关：' +
        (lv ? lv.name + ' · ' + lv.subtitle : '—') +
        '</p>',
      buttons: [{ label: '进入下一关', hint: '回车', act: () => this.nextLevel() }]
    });
  };

  Game.prototype.showEnd = function (won) {
    let kills = 0;
    this.players.forEach(function (p) {
      kills += p.kills;
    });
    this.setOverlay({
      title: won ? 'VICTORY' : 'GAME OVER',
      sub: won ? '全部关卡通关！' : this.overReason,
      html:
        '<table class="stats"><tr><td>总分</td><td><b>' +
        this.score +
        '</b></td></tr><tr><td>最高分</td><td>' +
        Math.max(this.hiScore, this.score) +
        '</td></tr><tr><td>到达关卡</td><td>' +
        (this.levelIndex + 1) +
        '</td></tr><tr><td>击毁坦克</td><td>' +
        kills +
        '</td></tr><tr><td>本模式进度</td><td>' +
        this.progLine(this.progKey()) +
        '</td></tr></table>' +
        (this.score >= this.hiScore && this.score > 0
          ? '<p class="newhigh">NEW HIGH SCORE!</p>'
          : ''),
      buttons: [
        { label: '再来一局', hint: 'R', act: () => this.restart() },
        { label: '返回标题', act: () => this.toMenu() }
      ]
    });
  };

  Game.prototype.setOverlay = function (cfg) {
    const d = this.dom;
    if (!d.overlay) return;
    d.title.textContent = cfg.title;
    d.title.className = cfg.title === 'GAME OVER' ? 'title danger' : cfg.title === 'VICTORY' ? 'title good' : 'title';
    d.sub.textContent = cfg.sub || '';
    d.body.innerHTML = cfg.html || '';
    d.actions.className = 'actions' + (cfg.grid ? ' grid' : '');
    if (d.panel && d.panel.classList) d.panel.classList.toggle('menu', !!cfg.grid);
    d.actions.innerHTML = '';
    (cfg.buttons || []).forEach(function (b) {
      const el = document.createElement('button');
      el.className = 'btn' + (b.note ? ' mode-card' : '');
      el.type = 'button';
      el.appendChild(document.createTextNode(b.label));
      if (b.hint) {
        const k = document.createElement('span');
        k.className = 'kbd';
        k.textContent = b.hint;
        el.appendChild(k);
      }
      if (b.note) {
        const n = document.createElement('small');
        n.className = 'note';
        n.textContent = b.note;
        el.appendChild(n);
      }
      if (b.prog) {
        const pr = document.createElement('small');
        pr.className = 'prog' + (b.prog.indexOf('✓') !== -1 ? ' passed' : '');
        pr.textContent = b.prog;
        el.appendChild(pr);
      }
      if (b.mode) el.setAttribute('data-mode', b.mode);
      el.addEventListener('click', function () {
        TW.audio.unlock();
        TW.audio.play('menu');
        b.act();
      });
      d.actions.appendChild(el);
    });
    d.overlay.classList.remove('hidden');
    d.overlay.setAttribute('aria-hidden', 'false');
  };

  Game.prototype.hideOverlay = function () {
    const d = this.dom;
    if (!d.overlay) return;
    d.overlay.classList.add('hidden');
    d.overlay.setAttribute('aria-hidden', 'true');
  };

  TW.Game = Game;
})(typeof window !== 'undefined' ? window : globalThis);
