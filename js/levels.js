/*
 * Level definitions.
 *
 * Every map is 13 rows x 13 tank tiles. Each tile expands into a 2x2 block of
 * destructible terrain cells, so bricks crumble piece by piece.
 *
 *   .  empty      #  brick      @  steel
 *   ~  water      *  grass      -  ice
 */
(function (global) {
  'use strict';
  const TW = (global.TW = global.TW || {});

  const BASE_RING_TOP = '.....###.....';
  const BASE_RING_BOT = '.....#.#.....';

  TW.LEVELS = [
    {
      name: 'OUTER WALL',
      subtitle: '砖墙巷战',
      total: 18,
      maxOnScreen: 4,
      kinds: ['common', 'common', 'common', 'fast'],
      bonus: 100,
      map: [
        '.............',
        '.#.###.###.#.',
        '.#.###.###.#.',
        '.....#.#.....',
        '.###.#.#.###.',
        '.###.#.#.###.',
        '.....#.#.....',
        '.#.#.###.#.#.',
        '.#.#.###.#.#.',
        '.#.#.....#.#.',
        '.#####.#####.',
        BASE_RING_TOP,
        BASE_RING_BOT
      ]
    },
    {
      name: 'STEEL GATE',
      subtitle: '钢铁门廊',
      total: 20,
      maxOnScreen: 4,
      kinds: ['common', 'common', 'fast', 'fast', 'power'],
      bonus: 200,
      map: [
        '.............',
        '.##.##.##.##.',
        '.##.##.##.##.',
        '.............',
        '.@@.......@@.',
        '.@@..~~~..@@.',
        '.....~~~.....',
        '..#..~~~..#..',
        '.##..*.*..##.',
        '.##..*.*..##.',
        '.@...#.#...@.',
        BASE_RING_TOP,
        BASE_RING_BOT
      ]
    },
    {
      name: 'FROZEN LAKE',
      subtitle: '冰封湖面',
      total: 22,
      maxOnScreen: 5,
      kinds: ['common', 'fast', 'fast', 'power', 'armor'],
      bonus: 300,
      map: [
        '.-.......-...',
        '.-.#####.-.-.',
        '.-.#...#.-.-.',
        '...#.~.#.....',
        '.#####.###.##',
        '.....~.~.....',
        '.@@..~~~..@@.',
        '.#...~~~...#.',
        '.#.***.***.#.',
        '.#.*.....*.#.',
        '.......#.....',
        '.##..#.#..##.',
        '.....#.#.....'
      ]
    },
    {
      name: 'IRON MAZE',
      subtitle: '钢铁迷宫',
      total: 24,
      maxOnScreen: 5,
      kinds: ['fast', 'power', 'power', 'armor', 'common'],
      bonus: 400,
      map: [
        '.............',
        '.@#@.@@@.@#@.',
        '.@..@...@..@.',
        '..@.@.*.@.@..',
        '.@..@.*.@..@.',
        '.@#@@@@@#@#@.',
        '.............',
        '.~~..@#@..~~.',
        '.~~..#.#..~~.',
        '.....###.....',
        '.#.......#.#.',
        '.#.#####.#.#.',
        '.....#.#.....'
      ]
    },
    {
      name: 'LAST FORTRESS',
      subtitle: '最终堡垒',
      total: 26,
      maxOnScreen: 6,
      kinds: ['power', 'armor', 'armor', 'fast', 'common'],
      bonus: 500,
      map: [
        '.............',
        '.###..#..###.',
        '.#.#.....#.#.',
        '.#.@.###.@.#.',
        '....#...#....',
        '.##..*.*..##.',
        '......#......',
        '.@@.......@@.',
        '.##..~~~..##.',
        '..~~.....~~..',
        '.#...#.#...#.',
        BASE_RING_TOP,
        BASE_RING_BOT
      ]
    }
  ];

  // The eagle always sits on the bottom-centre tile, so every map must leave it free.
  TW.MAP_SIZE = 13;
})(typeof window !== 'undefined' ? window : globalThis);
