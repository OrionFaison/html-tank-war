/* Global constants and shared namespace. */
(function (global) {
  'use strict';

  const TW = (global.TW = global.TW || {});

  // Terrain cell = smallest destructible piece. A tank occupies TILE = 2 x 2 cells.
  const CELL = 20;
  const TILES = 13; // playfield measured in tank-sized tiles
  const COLS = TILES * 2;
  const ROWS = TILES * 2;

  TW.C = {
    CELL: CELL,
    TILE: CELL * 2,
    COLS: COLS,
    ROWS: ROWS,
    TILES: TILES,
    W: COLS * CELL,
    H: ROWS * CELL,

    // Terrain codes
    T: {
      EMPTY: 0,
      BRICK: 1,
      STEEL: 2,
      WATER: 3,
      GRASS: 4,
      ICE: 5,
      BASE: 6
    },

    // Characters used in the level maps
    TILES_CHARS: {
      '.': 0, // EMPTY
      '#': 1, // BRICK
      '@': 2, // STEEL
      '~': 3, // WATER
      '*': 4, // GRASS
      '-': 5 // ICE
    },

    DIR: {
      UP: { x: 0, y: -1, name: 'up', angle: -Math.PI / 2 },
      DOWN: { x: 0, y: 1, name: 'down', angle: Math.PI / 2 },
      LEFT: { x: -1, y: 0, name: 'left', angle: Math.PI },
      RIGHT: { x: 1, y: 0, name: 'right', angle: 0 }
    },

    // Enemies still arrive from these three top-edge tiles
    SPAWN_TILES: [
      { tx: 0, ty: 0 },
      { tx: 6, ty: 0 },
      { tx: 12, ty: 0 }
    ],

    // Player 1 / Player 2 home tiles on the bottom edge
    PLAYER_TILES: [
      { tx: 4, ty: 12 },
      { tx: 8, ty: 12 }
    ],

    // The eagle sits on the bottom-centre tile
    BASE_TILE: { tx: 6, ty: 12 },

    HUD_WIDTH: 190,

    // Tints stay clear of the player colours (yellow / teal) so hostiles are
    // never mistaken for a friendly tank.
    ENEMY_KINDS: {
      common: { hp: 1, speed: 1.05, bullet: 3.2, score: 100, tint: '#b2bec9', label: '普通 100' },
      fast: { hp: 1, speed: 1.9, bullet: 3.2, score: 200, tint: '#4dabf7', label: '高速 200' },
      power: { hp: 1, speed: 1.15, bullet: 5.2, score: 300, tint: '#fa5252', label: '重炮 300' },
      armor: { hp: 4, speed: 0.85, bullet: 3.2, score: 400, tint: '#40c057', label: '装甲 400' }
    },

    POWERUPS: {
      star: { label: '火力升级', color: '#ffd166' },
      shield: { label: '无敌护盾', color: '#7fd1ff' },
      grenade: { label: '全屏清敌', color: '#ff8fa3' },
      clock: { label: '冻结敌军', color: '#b197fc' },
      life: { label: '额外生命', color: '#8ce99a' },
      shovel: { label: '基地加固', color: '#f08c00' }
    },

    // Player tier 1..4 unlocked by star pickups
    PLAYER_TIERS: [
      { bullet: 4.2, reload: 420, breakSteel: false, double: false },
      { bullet: 5.6, reload: 330, breakSteel: false, double: false },
      { bullet: 5.6, reload: 300, breakSteel: true, double: false },
      { bullet: 6.4, reload: 250, breakSteel: true, double: true }
    ],

    COLOR: {
      bg: '#0b0f14',
      field: '#12181f',
      grid: 'rgba(255,255,255,0.04)',
      brick: '#8b5a3c',
      brickDark: '#5e3a26',
      brickLight: '#c98a5e',
      steel: '#9aa5b1',
      steelDark: '#5c6672',
      water: '#1b4965',
      waterLight: '#5fa8d3',
      grass: '#2b8a3e',
      grassLight: '#57c95b',
      ice: '#a5d8ff',
      iceDark: '#74a9d8',
      p1: '#ffd43b',
      p2: '#63e6be',
      base: '#d9a441',
      baseDead: '#4a4a4a'
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
