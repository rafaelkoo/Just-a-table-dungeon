// 遊戲狀態：所有嘢集中喺一個 object，規則邏輯唔掂 DOM
import { makeRng } from './rng.js';
import { emptyGrid, CENTER } from './map.js';
import { ENTRANCE, ROOMS } from './data/rooms.js';
import { HERO } from './data/hero.js';
import { LOOT } from './data/loot.js';

export const TORCH_MAX = 24;

// Minion 房一定喺牌堆下半部份
export function buildDeck(rng) {
  const minions = ROOMS.filter((r) => r.type === 'minion').map((r) => r.id);
  const others = rng.shuffle(ROOMS.filter((r) => r.type !== 'minion').map((r) => r.id));
  const half = Math.ceil(ROOMS.length / 2);
  const top = others.slice(0, half);
  const bottom = rng.shuffle([...others.slice(half), ...minions]);
  return [...top, ...bottom];
}

export function newGame(seed) {
  const rng = makeRng(seed);
  const grid = emptyGrid();
  grid[CENTER][CENTER] = { roomId: ENTRANCE.id, rot: 0, doors: ENTRANCE.doors };
  return {
    seed,
    rng, // 唔會存檔；讀檔時用 seed + rngCalls 重建（M4）
    turn: 1,
    phase: 'play', // 'play' | 'placing' | 'rolling' | 'won' | 'lost'
    hero: { ...HERO, x: CENTER, y: CENTER, movesLeft: HERO.speed, acted: false },
    torch: TORCH_MAX,
    grid,
    deck: buildDeck(rng),
    lootDeck: rng.shuffle(LOOT.map((l) => l.id)),
    minionsKilled: 0,
    lairPlaced: false,
    placing: null, // { x, y, roomId, options:[rot], idx }
    roll: null, // { kind, enemyId, stat, target, dice, bonus }（phase 'rolling'）
    enemies: [], // { id, type, x, y, hp }
    nextEnemyId: 1,
    lostReason: null,
    log: [{ turn: 1, text: '你踏入地城，火把仲有 24 格。' }],
  };
}
