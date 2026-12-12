// 規則測試：瀏覽器開 tests/run.html，或者 `node tests/rules.test.js`
import { newGame } from '../js/state.js';
import { rotate, N, E, S, W, SIZE, connected, hasFrontier } from '../js/map.js';
import { moveHero, confirmPlacing, rotatePlacing, endTurn, checkMove, placingDoors } from '../js/rules.js';
import { ROOMS } from '../js/data/rooms.js';

const results = [];
const test = (name, fn) => {
  try { fn(); results.push({ name, ok: true }); }
  catch (e) { results.push({ name, ok: false, err: e.message }); }
};
const eq = (a, b, msg = '') => { if (a !== b) throw new Error(`${msg} 期望 ${b}，得到 ${a}`); };
const ok = (v, msg) => { if (!v) throw new Error(msg); };

test('轉 90° 順時針：北 → 東', () => eq(rotate(N, 1), E));
test('轉 4 次返原位', () => eq(rotate(N | E, 4), N | E));
test('西轉一次變北', () => eq(rotate(W, 1), N));

test('同一個 seed 出同一副牌', () => {
  eq(newGame(42).deck.join(), newGame(42).deck.join());
});

test('Minion 房一定喺牌堆下半部', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const g = newGame(seed);
    const half = Math.ceil(ROOMS.length / 2);
    g.deck.slice(0, half).forEach((id) => ok(!id.startsWith('minion'), `seed ${seed} 上半部有 ${id}`));
  }
});

test('揭房之後一定有門通返嚟', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const g = newGame(seed);
    moveHero(g, 3, 2); // 向北
    eq(g.phase, 'placing');
    ok(placingDoors(g) & S, `seed ${seed} 預覽冇南門`);
    rotatePlacing(g);
    ok(placingDoors(g) & S, `seed ${seed} 轉完冇南門`);
    confirmPlacing(g);
    ok(connected(g.grid, 3, 3, 3, 2), `seed ${seed} 冇連通`);
    eq(g.hero.y, 2);
  }
});

test('步數用晒就唔可以再行', () => {
  const g = newGame(7);
  moveHero(g, 3, 2); confirmPlacing(g);
  moveHero(g, 3, 3); // 行返入口
  eq(g.hero.movesLeft, 0);
  eq(checkMove(g, 4, 3).ok, false);
});

test('完結回合：火把 -1，步數重置', () => {
  const g = newGame(7);
  moveHero(g, 3, 2); confirmPlacing(g);
  endTurn(g);
  eq(g.torch, 23); eq(g.hero.movesLeft, g.hero.speed);
});

test('火把燒晒就輸', () => {
  const g = newGame(1);
  for (let i = 0; i < 24; i++) endTurn(g);
  eq(g.phase, 'lost');
});

test('隨機行 500 局都唔會壞', () => {
  for (let seed = 1; seed <= 500; seed++) {
    const g = newGame(seed);
    let guard = 0;
    while (g.phase === 'play' && guard++ < 400) {
      const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      const [dx, dy] = dirs[g.rng.int(4)];
      const r = moveHero(g, g.hero.x + dx, g.hero.y + dy);
      if (g.phase === 'placing') confirmPlacing(g);
      else if (!r.ok && g.hero.movesLeft === 0) endTurn(g);
      else if (!r.ok && g.rng.int(5) === 0) endTurn(g);
    }
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const c = g.grid[y][x];
      if (c) ok(c.doors > 0 && c.doors < 16, `seed ${seed} 有壞門`);
    }
    ok(g.phase === 'lost' || g.deck.length === 0 || !hasFrontier(g.grid) || guard >= 400, `seed ${seed} 狀態怪`);
  }
});

export default results;

// Node：直接印結果
if (typeof window === 'undefined') {
  const fail = results.filter((r) => !r.ok);
  results.forEach((r) => console.log(`${r.ok ? '✅' : '❌'} ${r.name}${r.ok ? '' : ' — ' + r.err}`));
  console.log(`\n${results.length - fail.length}/${results.length} 通過`);
  if (fail.length) process.exitCode = 1;
}
