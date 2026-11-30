/* Bootstrap: wire the DOM, touch controls and the render loop. */
(function (global) {
  'use strict';
  const TW = global.TW;
  const C = TW.C;
  const doc = global.document;

  function $(id) {
    return doc.getElementById(id);
  }

  function buildDom() {
    return {
      canvas: $('game'),
      stage: $('stage'),
      overlay: $('overlay'),
      panel: $('ov-panel'),
      title: $('ov-title'),
      sub: $('ov-sub'),
      body: $('ov-body'),
      actions: $('ov-actions'),
      score: $('hud-score'),
      hi: $('hud-hi'),
      level: $('hud-level'),
      levelName: $('hud-level-name'),
      enemies: $('hud-enemies'),
      tier: $('hud-tier'),
      lives: $('hud-lives'),
      status: $('hud-status'),
      muteBtn: $('btn-mute'),
      pauseBtn: $('btn-pause'),
      touch: $('touch'),
      line: $('status-line')
    };
  }

  const dom = buildDom();

  const game = new TW.Game({
    canvas: dom.canvas,
    dom: dom,
    onStateChange: function () {
      if (dom.line) {
        dom.line.textContent =
          game.state === 'playing'
            ? '战斗中 · 第 ' + (game.levelIndex + 1) + ' 关 ' + (game.level ? game.level.name : '')
            : game.state === 'paused'
            ? '已暂停'
            : game.state === 'menu'
            ? '选择模式开始游戏'
            : game.state === 'clear'
            ? '关卡完成，准备进入下一关'
            : game.state === 'win'
            ? '通关！感谢游玩'
            : '游戏结束';
      }
      if (dom.pauseBtn) {
        dom.pauseBtn.textContent = game.state === 'paused' ? '继续 (P)' : '暂停 (P)';
      }
    }
  });

  /* ------------------------------------------------------- buttons ---- */

  if (dom.muteBtn) {
    dom.muteBtn.addEventListener('click', function () {
      TW.audio.unlock();
      TW.audio.setMuted(!TW.audio.muted);
      game.syncHud();
    });
  }

  if (dom.pauseBtn) {
    dom.pauseBtn.addEventListener('click', function () {
      if (game.state === 'playing') game.pause();
      else if (game.state === 'paused') game.resume();
    });
  }

  /* unlock audio on the first interaction anywhere */
  ['pointerdown', 'keydown'].forEach(function (ev) {
    global.addEventListener(ev, function once() {
      TW.audio.unlock();
      global.removeEventListener(ev, once);
    }, { once: true, passive: true });
  });

  /* --------------------------------------------------------- touch ---- */

  const coarse =
    'ontouchstart' in global ||
    (global.matchMedia && global.matchMedia('(pointer: coarse)').matches);

  function setupTouch() {
    if (!dom.touch) return;
    if (!coarse) return;
    dom.touch.hidden = false;

    const keys = { up: false, down: false, left: false, right: false };
    const pad = { x: 0, y: 0, fire: false };

    function push() {
      pad.x = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      pad.y = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      game.input.touch.p1 = pad;
    }

    dom.touch.querySelectorAll('[data-dir]').forEach(function (btn) {
      const dir = btn.getAttribute('data-dir');
      const on = function (e) {
        e.preventDefault();
        keys[dir] = true;
        btn.classList.add('on');
        push();
      };
      const off = function () {
        keys[dir] = false;
        btn.classList.remove('on');
        push();
      };
      btn.addEventListener('pointerdown', on);
      btn.addEventListener('pointerup', off);
      btn.addEventListener('pointercancel', off);
      btn.addEventListener('pointerleave', off);
    });

    const fire = $('btn-fire');
    if (fire) {
      fire.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        pad.fire = true;
        fire.classList.add('on');
        push();
      });
      const stop = function () {
        pad.fire = false;
        fire.classList.remove('on');
        push();
      };
      fire.addEventListener('pointerup', stop);
      fire.addEventListener('pointercancel', stop);
      fire.addEventListener('pointerleave', stop);
    }
  }

  /* --------------------------------------------------------- boot ----- */

  (function fillEnemyLegend() {
    const ul = $('hud-enemies-legend');
    if (!ul) return;
    Object.keys(C.ENEMY_KINDS).forEach(function (k) {
      const e = C.ENEMY_KINDS[k];
      const li = doc.createElement('li');
      const sw = doc.createElement('i');
      sw.className = 'dot';
      sw.style.background = e.tint;
      li.appendChild(sw);
      li.appendChild(doc.createTextNode(k.toUpperCase() + ' · ' + e.label + ' · ' + e.hp + 'HP'));
      ul.appendChild(li);
    });
    const li = doc.createElement('li');
    const sw = doc.createElement('i');
    sw.className = 'dot';
    sw.style.background = 'transparent';
    sw.style.boxShadow = 'inset 0 0 0 2px #ff6b6b';
    li.appendChild(sw);
    li.appendChild(doc.createTextNode('红框闪烁的敌军掉落道具'));
    ul.appendChild(li);
  })();

  game.onKey = (function (original) {
    return function (code, e) {
      if (code === 'KeyR' && game.state !== 'menu' && !TW.Input.isControl(e && e.target)) {
        game.restart();
        return;
      }
      original.call(game, code, e);
    };
  })(game.onKey);

  global.addEventListener('resize', function () {
    game.resize();
  });

  doc.addEventListener('visibilitychange', function () {
    if (doc.hidden && game.state === 'playing') game.pause();
  });

  setupTouch();
  game.run();
  game.showMenu();
  game.syncHud();
  game.onStateChange();
  TW.game = game;
})(typeof window !== 'undefined' ? window : globalThis);
