/* Headless functional tests for the Tank War simulation. Not shipped. */
const fs = require('fs');
const path = require('path');
const dir = process.argv[2] || path.join(__dirname, '..', 'js') + path.sep;
const g = globalThis;
g.window = undefined;
g.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] === undefined ? null : this._d[k]; },
  setItem(k, v) { this._d[k] = v; }
};
g.requestAnimationFrame = () => 0;

['constants.js', 'utils.js', 'levels.js', 'field.js', 'input.js', 'audio.js', 'entities.js', 'game.js']
  .forEach((f) => {
    new Function('window', 'globalThis', 'document', fs.readFileSync(dir + f, 'utf8'))(g, g, {});
  });

const TW = g.TW;
const C = TW.C;
TW.Renderer = function () {
  this.cacheVersion = -1;
  this.draw = () => {};
  this.resize = () => {};
};

let pass = 0;
let fail = 0;
function ok(name, cond, extra) {
  if (cond) {
    pass++;
    console.log('  ok  ' + name);
  } else {
    fail++;
    console.log('  FAIL ' + name + (extra ? '  ::  ' + extra : ''));
  }
}

function mk(mode) {
  const game = new TW.Game({ canvas: {}, dom: {} });
  ['showMenu', 'showClear', 'showEnd', 'showPause', 'hideOverlay', 'syncHud', 'syncHudSoft'].forEach((m) => {
    game[m] = () => {};
  });
  game.mode = mode || 'solo';
  game.score = 0;
  game.makePlayers();
  game.loadLevel(0);
  game.state = 'playing';
  return game;
}
function run(game, n) {
  for (let i = 0; i < n; i++) game.tick(1000 / 60);
}
function clearField(game, maxOnScreen) {
  // Pin the stage open so the auto-clear path cannot mask a failing assertion.
  game.enemies.length = 0;
  game.level = {
    name: 'TEST', subtitle: '', total: 999,
    maxOnScreen: maxOnScreen === undefined ? 0 : maxOnScreen,
    kinds: ['common'], bonus: 0
  };
  game.remaining = 999;
  game.bullets.length = 0;
  game.syncTanks();
}

console.log('\n[1] bullet kills enemy and scores');
{
  const game = mk();
  clearField(game);
  const p = game.players[0];
  const e = new TW.EnemyTank({ x: p.x - 100, y: p.y, dir: C.DIR.RIGHT, speed: 0, hp: 1, tint: '#fff' });
  e.spawnProtect = 0;
  e.fireTimer = 1e9;
  game.enemies.push(e);
  game.syncTanks();
  p.dir = C.DIR.LEFT;
  p.spawnProtect = 0;
  p.cooldown = 0;
  p.liveBullets = [];
  p.tryFire(game);
  const b = p.liveBullets[0];
  ok('player fire spawns bullet', !!b);
  const before = game.score;
  for (let i = 0; i < 120 && !e.dead; i++) game.tick(1000 / 60);
  ok('enemy destroyed by bullet', e.dead === true);
  ok('score +100', game.score - before === 100, 'got ' + (game.score - before));
  ok('enemy removed from list', game.enemies.length === 0);
}

console.log('\n[2] armour needs multiple hits');
{
  const game = mk();
  clearField(game);
  const p = game.players[0];
  p.spawnProtect = 0;
  p.dir = C.DIR.UP;
  const e = new TW.EnemyTank({ x: p.x - 100, y: p.y, dir: C.DIR.RIGHT, speed: 0, hp: 4, kind: 'armor', tint: '#8ce99a' });
  e.spawnProtect = 0;
  e.fireTimer = 1e9;
  game.enemies.push(e);
  game.syncTanks();
  p.dir = C.DIR.LEFT;
  let shots = 0;
  for (let i = 0; i < 900 && !e.dead; i++) {
    p.cooldown = 0;
    if (p.activeBullets() === 0) {
      p.tryFire(game);
      shots++;
    }
    game.tick(1000 / 60);
  }
  ok('needs >=3 shots', shots >= 3, 'shots=' + shots);
  ok('finally dead', e.dead === true);
  ok('armour worth 400', game.score === 400, 'score=' + game.score);
}

console.log('\n[3] power-ups');
{
  const game = mk();
  clearField(game);
  const p = game.players[0];
  p.spawnProtect = 0;
  game.powerups.push(new TW.PowerUp(Math.floor(p.x / 40), Math.floor(p.y / 40), 'star'));
  run(game, 2);
  ok('star raises tier to 2', p.tier === 2, 'tier=' + p.tier);
  ok('star raises bullet speed', p.bulletSpeed > 4.2);
  p.upgrade();
  p.upgrade();
  ok('LV3 breaks steel', p.breakSteel === true);
  ok('LV4 double shot', p.bullets === 2, 'bullets=' + p.bullets);

  const g2 = mk();
  clearField(g2);
  const q = g2.players[0];
  q.spawnProtect = 0;
  g2.powerups.push(new TW.PowerUp(Math.floor(q.x / 40), Math.floor(q.y / 40), 'clock'));
  run(g2, 2);
  ok('clock freezes enemies', g2.frozen > 8000);

  const g3 = mk();
  clearField(g3);
  ['common', 'fast', 'power'].forEach((k, i) => {
    const e = new TW.EnemyTank({ x: i * 40 + 40, y: 40, dir: C.DIR.DOWN, speed: 0, hp: 1, kind: k, tint: '#fff' });
    e.spawnProtect = 0;
    g3.enemies.push(e);
  });
  g3.syncTanks();
  const s3 = g3.players[0];
  s3.spawnProtect = 0;
  g3.powerups.push(new TW.PowerUp(Math.floor(s3.x / 40), Math.floor(s3.y / 40), 'grenade'));
  run(g3, 2);
  ok('grenade clears the field', g3.enemies.length === 0, 'left=' + g3.enemies.length);

  const g4 = mk();
  clearField(g4);
  const s4 = g4.players[0];
  s4.spawnProtect = 0;
  g4.powerups.push(new TW.PowerUp(Math.floor(s4.x / 40), Math.floor(s4.y / 40), 'shovel'));
  run(g4, 2);
  ok('shovel turns base cover to steel', g4.field.get(12, 22) === C.T.STEEL, 'v=' + g4.field.get(12, 22));
  g4.shovelT = 1;
  run(g4, 2);
  ok('shovel reverts when it expires', g4.field.get(12, 22) !== C.T.STEEL);

  const g5 = mk();
  clearField(g5);
  const s5 = g5.players[0];
  s5.spawnProtect = 0;
  const lives0 = s5.lives;
  g5.powerups.push(new TW.PowerUp(Math.floor(s5.x / 40), Math.floor(s5.y / 40), 'life'));
  run(g5, 2);
  ok('life adds a spawn', s5.lives === lives0 + 1);

  const g6 = mk();
  clearField(g6);
  const s6 = g6.players[0];
  s6.spawnProtect = 0;
  g6.powerups.push(new TW.PowerUp(Math.floor(s6.x / 40), Math.floor(s6.y / 40), 'shield'));
  run(g6, 2);
  ok('shield granted', s6.shield > 7000);
  g6.bullets.push(new TW.Bullet({ x: s6.x + 20, y: s6.y - 10, dir: C.DIR.DOWN, speed: 2, fromPlayer: false }));
  run(g6, 20);
  ok('shield absorbs one hit', s6.deathTimer === 0 && s6.shield <= 0, 'death=' + s6.deathTimer + ' shield=' + s6.shield);
}

console.log('\n[4] terrain rules');
{
  const game = mk();
  const f = game.field;
  const v0 = f.get(2, 2);
  f.shatter(2 * C.CELL + 9, 2 * C.CELL + 9, false);
  ok('shatter removes brick', f.get(2, 2) !== v0 || v0 !== C.T.BRICK, 'v0=' + v0);
  ok('terrain cache invalidated', f.staticVersion > 0);

  const g2 = mk();
  g2.loadLevel(1);
  g2.state = 'playing';
  clearField(g2);
  let steel = null;
  for (let y = 0; y < 26 && !steel; y++) {
    for (let x = 0; x < 26; x++) {
      if (g2.field.get(x, y) === C.T.STEEL) { steel = { x: x, y: y }; break; }
    }
  }
  ok('level 2 has steel', !!steel);
  if (steel) {
    const b = new TW.Bullet({ x: steel.x * 20 + 10, y: steel.y * 20 - 6, dir: C.DIR.DOWN, speed: 2, fromPlayer: true, breakSteel: false });
    g2.bullets.push(b);
    run(g2, 12);
    ok('normal bullet cannot break steel', g2.field.get(steel.x, steel.y) === C.T.STEEL);
  }

  let water = null;
  for (let y = 0; y < 26 && !water; y++) {
    for (let x = 0; x < 26; x++) {
      if (g2.field.get(x, y) === C.T.WATER) { water = { x: x, y: y }; break; }
    }
  }
  ok('level 2 has water', !!water);
  if (water) {
    ok('water blocks tanks', g2.field.blocksTank({ x: water.x * 20, y: water.y * 20, w: 20, h: 20 }) !== null);
    const g4 = mk();
    g4.loadLevel(1);
    g4.state = 'playing';
    clearField(g4);
    const b = new TW.Bullet({ x: water.x * 20 + 10, y: water.y * 20 + 30, dir: C.DIR.UP, speed: 1.5, fromPlayer: true });
    g4.bullets.push(b);
    run(g4, 8);
    ok('bullet flies over water', !b.dead);
  }

  const g5 = mk();
  const base = C.BASE_TILE;
  ok('base occupies its tile cells', g5.field.get(base.tx * 2, base.ty * 2) === C.T.BASE);
  ok('base blocks tanks', g5.field.blocksTank({ x: base.tx * 40, y: base.ty * 40, w: 40, h: 40 }) !== null);
}

console.log('\n[5] death, respawn, game over');
{
  const game = mk();
  clearField(game);
  const p = game.players[0];
  p.spawnProtect = 0;
  p.shield = 0;
  const lives0 = p.lives;
  game.killPlayer(p);
  ok('lives decremented', p.lives === lives0 - 1);
  ok('death flag set', p.deathTimer === 1);
  run(game, 90);
  ok('auto respawn after ~1s', p.deathTimer === 0 && p.spawnProtect > 0);
  ok('tier reset on respawn', p.tier === 1);
  ok('respawn keeps bullets bounded', p.liveBullets.length === 0);
  let guard = 0;
  while (p.lives >= 0 && guard++ < 10) {
    p.spawnProtect = 0;
    p.shield = 0;
    game.killPlayer(p);
    run(game, 120);
  }
  run(game, 5);
  ok('out of lives -> game over', game.state === 'over', 'state=' + game.state + ' lives=' + p.lives);
}

console.log('\n[6] base destroyed -> instant loss');
{
  const game = mk();
  clearField(game);
  const b = C.BASE_TILE;
  game.bullets.push(new TW.Bullet({ x: b.tx * 40 + 20, y: b.ty * 40 + 30, dir: C.DIR.DOWN, speed: 1, fromPlayer: false }));
  run(game, 12);
  ok('base flagged destroyed', game.field.baseAlive === false);
  ok('game over triggered', game.state === 'over', 'state=' + game.state);
}

console.log('\n[7] stage clear flow');
{
  const game = mk();
  const p = game.players[0];
  p.spawnProtect = 0;
  for (let round = 0; round < 400; round++) {
    run(game, 20);
    game.enemies.slice().forEach((e) => game.killEnemy(e, p));
    if (game.state !== 'playing') break;
  }
  ok('all enemies killed -> clear', game.state === 'clear' || game.state === 'win', 'state=' + game.state);
  ok('bonus awarded', game.score >= game.level.bonus, 'score=' + game.score);
  const idx = game.levelIndex;
  const hi = game.hiScore;
  game.nextLevel();
  ok('advances to next stage', game.levelIndex === idx + 1 && game.state === 'playing');
  ok('level counter shown', game.levelIndex === 1);
  ok('enemies reset', game.remaining === TW.LEVELS[game.levelIndex].total);
  ok('hiscore persisted', game.hiScore >= hi);

  // walk the remaining stages to the ending
  let guard = 0;
  while (game.state !== "win" && guard++ < 4000) {
    run(game, 10);
    game.enemies.slice().forEach((e) => game.killEnemy(e, p));
    if (game.state === 'clear') game.nextLevel();
    if (game.state === 'over') break;
  }
  ok('reaching final stage clears the game', game.state === 'win', 'state=' + game.state + ' level=' + game.levelIndex);
}

console.log('\n[8] two player mode');
{
  const game = mk('duo');
  ok('two players created', game.players.length === 2);
  const tiles = game.players.map((p) => p.x / 40 + ',' + p.y / 40);
  ok('distinct spawn tiles', new Set(tiles).size === 2, tiles.join(' '));
  ok('P2 uses its own colour', game.players[1].color === C.COLOR.p2);
  const p2 = game.players[1];
  p2.spawnProtect = 0;
  p2.cooldown = 0;
  const press = (code) => game.input._onKeyDown({ code: code, repeat: false, preventDefault() {} });
  const release = (code) => game.input._onKeyUp({ code: code });
  press('Enter');
  press('ArrowUp');
  run(game, 3);
  ok('P2 fires with Enter', game.bullets.some((b) => b.owner === p2));
  ok('P2 fire keys do not shoot for P1', !game.bullets.some((b) => b.owner === game.players[0]));
  ok('duo: arrow keys drive P2 only', game.input.dirFor(0) === null && game.input.dirFor(1) === C.DIR.UP);
  press('KeyW');
  ok('duo: WASD drives P1 only', game.input.dirFor(0) === C.DIR.UP);
  release('KeyW');
  ok('P1 and P2 are independent', p2 !== game.players[0]);

  // Enter can be swallowed by a focused button or a Chinese input method, so
  // the right-hand cluster must fire too.
  ['ShiftRight', 'Numpad0', 'Period', 'NumpadEnter'].forEach((code) => {
    const g2 = mk('duo');
    const q2 = g2.players[1];
    q2.spawnProtect = 0;
    q2.cooldown = 0;
    g2.bullets.length = 0;
    g2.input._onKeyDown({ code: code, repeat: false, preventDefault() {} });
    run(g2, 3);
    ok('P2 fires with ' + code, g2.bullets.some((b) => b.owner === q2));
  });

  const solo = mk('solo');
  solo.input._onKeyDown({ code: 'ArrowUp', repeat: false, preventDefault() {} });
  ok('solo: arrow keys steer the single tank', solo.input.dirFor(0) === C.DIR.UP);
  solo.input._onKeyDown({ code: 'KeyD', repeat: false, preventDefault() {} });
  ok('solo: newest key wins the turn', solo.input.dirFor(0) === C.DIR.RIGHT);
  solo.input._onKeyUp({ code: 'KeyD' });
  ok('solo: releasing falls back to the held key', solo.input.dirFor(0) === C.DIR.UP);
}

console.log('\n[9] stability: 60s of random input on every stage');
{
  let err = null;
  try {
    for (let lv = 0; lv < TW.LEVELS.length; lv++) {
      const game = mk();
      game.loadLevel(lv);
      game.state = 'playing';
      for (let i = 0; i < 60 * 60; i++) {
        if (i % 25 === 0) {
          game.input.touch.p1 = {
            x: ((Math.random() * 3) | 0) - 1,
            y: ((Math.random() * 3) | 0) - 1,
            fire: Math.random() < 0.85
          };
        }
        game.tick(1000 / 60);
        if (game.state !== 'playing') break;
      }
      if (game.bullets.length > 200) throw new Error('bullet leak on level ' + lv + ': ' + game.bullets.length);
      if (game.tanks.length > 60) throw new Error('tank leak on level ' + lv + ': ' + game.tanks.length);
      if (game.explosions.length > 400) throw new Error('explosion leak on level ' + lv);
      if (game.players[0].liveBullets.length > 50) throw new Error('liveBullets leak on level ' + lv);
    }
  } catch (e) {
    err = e;
  }
  ok('no exception or object leak', !err, err && err.message);
}

console.log('\n[10] enemy AI actually engages');
{
  const game = mk();
  clearField(game, 5);
  game.players[0].spawnProtect = 999999; // observe only
  let shots = 0;
  let travelled = 0;
  let turns = 0;
  let spawned = 0;
  const seen = new Set();
  const known = new Set();
  for (let i = 0; i < 60 * 45; i++) {
    game.tick(1000 / 60);
    game.enemies.forEach((e) => {
      if (!known.has(e.id)) {
        known.add(e.id);
        spawned++;
        e._px = e.x;
        e._py = e.y;
        e._pd = e.dir.name;
      }
      travelled += Math.abs(e.x - e._px) + Math.abs(e.y - e._py);
      if (e.dir.name !== e._pd) turns++;
      e._px = e.x;
      e._py = e.y;
      e._pd = e.dir.name;
    });
    game.bullets.forEach((b) => { if (!b.fromPlayer) seen.add(b.id); });
    if (game.state !== 'playing') break;
  }
  shots = seen.size;
  ok('enemies spawn over time', spawned >= 5, 'spawned=' + spawned);
  ok('enemies shoot at the player', shots > 0, 'enemy bullets=' + shots);
  ok('enemies drive across the field', travelled > 400, 'travelled=' + Math.round(travelled));
  ok('enemies change direction', turns > 10, 'turns=' + turns);
  ok('spawn cap respected', game.enemies.length <= 5, 'on screen=' + game.enemies.length);
}

console.log('\n[11] level maps are well formed and connected');
{
  const code = (ch) => C.TILES_CHARS[ch] || 0;
  const solidForTank = (v) => v === C.T.BRICK || v === C.T.STEEL || v === C.T.WATER;
  const region = (map, sx, sy) => {
    const seen = new Set([sx + ',' + sy]);
    const q = [[sx, sy]];
    while (q.length) {
      const [x, y] = q.shift();
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= 13 || ny >= 13) return;
        const k = nx + ',' + ny;
        if (seen.has(k) || solidForTank(code(map[ny][nx]))) return;
        seen.add(k);
        q.push([nx, ny]);
      });
    }
    return seen;
  };

  TW.LEVELS.forEach((lv, i) => {
    const problems = [];
    if (lv.map.length !== 13) problems.push('row count ' + lv.map.length);
    lv.map.forEach((row, y) => {
      if (row.length !== 13) problems.push('row ' + y + ' width ' + row.length);
      if (/[^.#@*~-]/.test(row)) problems.push('row ' + y + ' unknown tile char');
    });
    C.SPAWN_TILES.forEach((s) => {
      if (code(lv.map[s.ty][s.tx]) !== 0) problems.push('enemy spawn ' + s.tx + ',' + s.ty + ' blocked');
    });
    C.PLAYER_TILES.forEach((p, k) => {
      if (code(lv.map[p.ty][p.tx]) !== 0) problems.push('P' + (k + 1) + ' spawn blocked');
    });
    if (code(lv.map[C.BASE_TILE.ty][C.BASE_TILE.tx]) !== 0) problems.push('eagle tile blocked');

    const home = region(lv.map, 4, 12);
    if (![[6, 10], [5, 11], [7, 11]].some((t) => home.has(t.join(',')))) {
      problems.push('player cannot reach the eagle cover');
    }
    C.SPAWN_TILES.forEach((s, k) => {
      const r = region(lv.map, s.tx, s.ty);
      if (r.size < 15) problems.push('enemy spawn ' + k + ' is a pocket (' + r.size + ' tiles)');
      if (![[6, 10], [5, 11], [7, 11]].some((t) => r.has(t.join(',')))) {
        problems.push('enemy spawn ' + k + ' cannot threaten the base');
      }
    });
    ok('stage ' + (i + 1) + ' ' + lv.name, problems.length === 0, problems.join('; '));
  });
}

console.log('\n[12] title screen mode + stage picker');
{
  const game = new TW.Game({ canvas: {}, dom: {} });
  ['showMenu', 'showClear', 'showEnd', 'showPause', 'hideOverlay', 'syncHud', 'syncHudSoft'].forEach((m) => {
    game[m] = () => {};
  });
  let started = null;
  game.start = (m, s) => {
    started = [m, s];
  };
  game.state = 'menu';
  const key = (code, tagName) => game.onKey(code, { code, target: { tagName: tagName || 'BODY' } });

  key('Enter');
  ok('Enter starts the highlighted mode on the campaign', started && started[0] === 'solo' && started[1] === -1, JSON.stringify(started));
  started = null;
  key('ArrowDown');
  ok('arrow moves the mode selection', game.menuIndex === 1);
  key('Enter');
  ok('Enter then starts duo', started[0] === 'duo');
  started = null;
  key('ArrowUp');
  key('Space');
  ok('Space confirms the selection', started[0] === 'solo');
  ok('modes and stages share one screen', game.menuStage === -1 && game.stageChoices()[0] === -1);
  started = null;

  key('Digit3');
  ok('digit 3 picks stage 3', game.menuStage === 2, 'stage=' + game.menuStage);
  key('Enter');
  ok('Enter carries the picked stage', started[0] === 'solo' && started[1] === 2, JSON.stringify(started));
  started = null;
  key('KeyA');
  ok('left steps back one stage', game.menuStage === 1, 'stage=' + game.menuStage);
  key('Digit0');
  ok('0 selects the back-to-back run', game.menuStage === -1);
  key('ArrowLeft');
  ok('the stage row wraps', game.menuStage === TW.LEVELS.length - 1, 'stage=' + game.menuStage);
  key('ArrowRight');
  ok('and wraps back', game.menuStage === -1);
  ok('stage names reach the summary', game.menuSummary().indexOf('闯关') !== -1);
  started = null;

  key('Enter', 'BUTTON');
  ok('Enter on a focused button stays with the browser', started === null && game.menuIndex === 0);
  key('ArrowUp');
  ok('mode selection wraps around', game.menuIndex === 1);
  key('KeyS');
  ok('S also steps the mode selection', game.menuIndex === 0);
}

console.log('\n[13] picking a stage really starts there');
{
  const game = mk('solo');
  game.score = 500;
  game.start('solo', 2);
  ok('start(stage) loads that stage', game.levelIndex === 2 && game.state === 'playing', 'lv=' + game.levelIndex);
  ok('a fresh run starts at zero', game.score === 0);
  ok('the picked stage is remembered', game.startStage === 2);
  game.score = 900;
  game.restart();
  ok('restart returns to the picked stage', game.levelIndex === 2 && game.score === 0, 'lv=' + game.levelIndex);
  game.start('solo', -1);
  ok('the campaign option begins at stage 1', game.levelIndex === 0 && game.startStage === 0);
  game.start('duo', 1);
  ok('switching mode rebuilds the players', game.mode === 'duo' && game.players.length === 2 && game.levelIndex === 1);
}

console.log('\n[14] per-mode, per-stage progress');
{
  g.localStorage._d = {};
  const a = mk('solo');
  a.enemies.length = 0;
  a.remaining = 0;
  a.field.baseAlive = true;
  a.checkLevelEnd();
  ok('clearing stage 1 records that stage', a.stageDone('solo', 0) === true && a.prog.solo.stages.length === 1, JSON.stringify(a.prog.solo));
  ok('progress survives as a stored record', !!g.localStorage._d['tankwar.progress.v1']);

  const b = mk('duo');
  ok('duo keeps its own separate record', b.prog.duo.stages.length === 0 && b.prog.solo.stages.length === 1);
  ok('untouched mode reads as not started', b.progLine('duo') === '尚未开始', b.progLine('duo'));

  // jumping straight to stage 4 must not mark stages 1-3 as beaten
  const jump = mk('solo');
  jump.levelIndex = 3;
  jump.enemies.length = 0;
  jump.remaining = 0;
  jump.field.baseAlive = true;
  jump.state = 'playing';
  jump.checkLevelEnd();
  ok('a skipped stage stays unmarked', jump.stageDone('solo', 3) && !jump.stageDone('solo', 1) && !jump.stageDone('solo', 2), JSON.stringify(jump.prog.solo.stages));
  ok('the badge counts distinct stages', jump.progLine('solo').indexOf('2/5') !== -1, jump.progLine('solo'));

  const c = mk('duo');
  for (let i = 0; i < TW.LEVELS.length; i++) {
    c.levelIndex = i;
    c.enemies.length = 0;
    c.remaining = 0;
    c.field.baseAlive = true;
    c.state = 'playing';
    c.checkLevelEnd();
  }
  ok('finishing every stage flags the mode', c.allDone('duo') === true && c.prog.duo.stages.length === TW.LEVELS.length);
  const badge = new TW.Game({ canvas: {}, dom: {} }).progLine('duo');
  ok('the passed badge is readable', badge.indexOf('全通关 ✓') !== -1 && badge.indexOf('5/5') !== -1, badge);
  ok('the other mode stays unmarked', new TW.Game({ canvas: {}, dom: {} }).progLine('solo').indexOf('2/5') !== -1);

  g.localStorage._d['tankwar.progress.v1'] = JSON.stringify({ solo: { best: 3, hi: 1234 } });
  const legacy = new TW.Game({ canvas: {}, dom: {} });
  ok('an old streak record expands to stages', legacy.prog.solo.stages.join(',') === '0,1,2', JSON.stringify(legacy.prog.solo));
  ok('and keeps its high score', legacy.prog.solo.hi === 1234);
}

console.log('\n' + (fail ? 'FAILED ' + fail + ' of ' + (pass + fail) : 'ALL ' + pass + ' TESTS PASSED'));
process.exit(fail ? 1 : 0);
