// 規則測試：瀏覽器開 tests/run.html，或者 `node tests/rules.test.js`
import { newGame } from '../js/state.js';
import { rotate, N, E, S, W, SIZE, connected, hasFrontier } from '../js/map.js';
import { moveHero, confirmPlacing, rotatePlacing, endTurn, checkMove, placingDoors, startAttack, resolveRoll, bumpRoll, rollPreview, rest } from '../js/rules.js';
import { evaluate } from '../js/dice.js';
import { spawnGoblin, enemyActions } from '../js/combat.js';
import { interact, canInteract, lairReady } from '../js/rules.js';
import { save, load } from '../js/storage.js';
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
    while ((g.phase === 'play' || g.phase === 'rolling') && guard++ < 400) {
      if (g.phase === 'rolling') { resolveRoll(g); continue; }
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

// ── M2 ──
test('技能檢定：只計最高、其餘 6 加 Focus', () => {
  const ev = evaluate([6, 6, 2]);
  eq(ev.kept, 6); eq(ev.focusGain, 1);
  eq(evaluate([3, 1], 2).kept, 5);
  eq(evaluate([5], 3).kept, 6, '上限 6');
});

test('火把跌到 22 喺入口生 goblin', () => {
  const g = newGame(3);
  endTurn(g); endTurn(g);
  eq(g.torch, 22); eq(g.enemies.length, 1);
  eq(g.enemies[0].x, 3); eq(g.enemies[0].y, 3);
});

test('要生第 5 隻 goblin 就輸', () => {
  const g = newGame(3);
  for (let i = 0; i < 4; i++) spawnGoblin(g, 0, 0);
  g.torch = 23; endTurn(g);
  eq(g.phase, 'lost');
});

test('攻擊：擲到目標就殺死 goblin', () => {
  const g = newGame(5);
  spawnGoblin(g, 3, 3);
  startAttack(g);
  eq(g.phase, 'rolling');
  g.roll.dice = [4, 1, 1];
  resolveRoll(g);
  eq(g.enemies.length, 0); eq(g.hero.hp, 8);
});

test('攻擊失手會被反擊', () => {
  const g = newGame(5);
  spawnGoblin(g, 3, 3);
  startAttack(g); g.roll.dice = [2, 1, 1];
  resolveRoll(g);
  eq(g.enemies.length, 1); eq(g.hero.hp, 7);
});

test('用 Focus 改骰', () => {
  const g = newGame(5);
  spawnGoblin(g, 3, 3);
  startAttack(g); g.roll.dice = [2, 1, 1];
  bumpRoll(g);
  eq(g.hero.focus, 2); eq(rollPreview(g).kept, 3);
  resolveRoll(g);
  eq(g.enemies.length, 0);
});

test('一個回合只可以行動一次', () => {
  const g = newGame(5);
  rest(g);
  eq(rest(g).ok, false);
});

test('有敵人唔准休息', () => {
  const g = newGame(5);
  spawnGoblin(g, 3, 3);
  eq(rest(g).ok, false);
});

test('Goblin 沿住門口行向英雄', () => {
  const g = newGame(7);
  moveHero(g, 3, 2); confirmPlacing(g);
  g.hero.movesLeft = 0;
  spawnGoblin(g, 3, 3);
  enemyActions(g, () => {});
  eq(g.enemies[0].y, 2);
});

test('行入有敵人嘅房，移動即刻停', () => {
  const g = newGame(7);
  moveHero(g, 3, 2); confirmPlacing(g);
  spawnGoblin(g, 3, 3);
  g.hero.movesLeft = 2;
  moveHero(g, 3, 3);
  eq(g.hero.movesLeft, 0);
});

test('隨機打 500 局（有戰鬥）都唔會壞', () => {
  let lost = 0;
  for (let seed = 1; seed <= 500; seed++) {
    const g = newGame(seed);
    let guard = 0;
    while (g.phase !== 'lost' && guard++ < 600) {
      if (g.phase === 'placing') { confirmPlacing(g); continue; }
      if (g.phase === 'rolling') { if (g.rng.int(2)) bumpRoll(g); resolveRoll(g); continue; }
      if (startAttack(g).ok) continue;
      const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][g.rng.int(4)];
      const r = moveHero(g, g.hero.x + dx, g.hero.y + dy);
      if (!r.ok && (g.hero.movesLeft === 0 || g.rng.int(4) === 0)) { rest(g); endTurn(g); }
    }
    ok(g.hero.hp >= 0 && g.hero.hp <= g.hero.maxHp, `seed ${seed} HP 出界`);
    ok(g.hero.focus >= 0 && g.hero.focus <= g.hero.maxFocus, `seed ${seed} Focus 出界`);
    ok(g.enemies.filter((e) => e.type === 'goblin').length <= 4, `seed ${seed} goblin 太多`);
    if (g.phase === 'lost') lost++;
  }
  ok(lost > 0, '冇一局輸過，好可疑');
});

// ── 拆陷阱 ──
test('拆陷阱成功：抽 1 張，之後冇人會再中', () => {
  const g = newGame(12);
  g.deck = ['spikes-b', ...g.deck.filter((id) => id !== 'spikes-b')];
  moveHero(g, 3, 2); confirmPlacing(g);
  g.roll.dice = [1, 1]; resolveRoll(g); // 中咗
  const n = g.lootDeck.length;
  ok(canInteract(g), '應該拆得');
  interact(g); g.roll.dice = [5, 1]; resolveRoll(g);
  eq(g.grid[2][3].disarmed, true); eq(g.lootDeck.length, n - 1);
  endTurn(g);
  moveHero(g, 3, 3); moveHero(g, 3, 2);
  eq(g.phase, 'play', '拆咗之後行返入去唔應該再中');
  eq(canInteract(g), false, '拆咗唔可以再拆');
});

test('拆陷阱失敗：冇事，下回合可以再試', () => {
  const g = newGame(12);
  g.deck = ['spikes-b', ...g.deck.filter((id) => id !== 'spikes-b')];
  moveHero(g, 3, 2); confirmPlacing(g);
  g.roll.dice = [6, 1]; resolveRoll(g);
  const hp = g.hero.hp;
  interact(g); g.roll.dice = [4, 1]; resolveRoll(g);
  eq(g.hero.hp, hp); eq(g.grid[2][3].disarmed, false);
  eq(canInteract(g), false, '同一回合唔可以再試');
  endTurn(g);
  eq(canInteract(g), true, '下回合可以再試');
});

test('有敵人唔准拆陷阱', () => {
  const g = newGame(12);
  g.deck = ['spikes-b', ...g.deck.filter((id) => id !== 'spikes-b')];
  moveHero(g, 3, 2); confirmPlacing(g);
  resolveRoll(g);
  spawnGoblin(g, 3, 2);
  eq(canInteract(g), false);
});

// ── M3 ──
// 將指定房間放喺牌堆頂，再向北揭開佢
function revealNorth(g, roomId) {
  g.deck = [roomId, ...g.deck.filter((id) => id !== roomId)];
  moveHero(g, 3, 2);
  // 揀第一個方向擺低
  confirmPlacing(g);
}

test('Minion 房揭開就有 minion', () => {
  const g = newGame(11);
  revealNorth(g, 'minion-a');
  const m = g.enemies.find((e) => e.type === 'minion');
  ok(m, '冇 minion'); eq(m.x, 3); eq(m.y, 2); eq(m.hp, 3);
  eq(g.hero.movesLeft, 0, '有敵人要停');
});

test('打低 minion：火把 +5、抽戰利品、計數 +1', () => {
  const g = newGame(11);
  revealNorth(g, 'minion-a');
  const loot = g.lootDeck.length;
  g.torch = 10;
  const m = g.enemies.find((e) => e.type === 'minion');
  m.hp = 1;
  startAttack(g); g.roll.dice = [4, 1, 1]; resolveRoll(g);
  eq(g.minionsKilled, 1);
  ok(g.torch >= 15, `火把 ${g.torch}`);
  eq(g.lootDeck.length, loot - 1);
});

test('未拆嘅陷阱每次行入都要擲（跟原作）', () => {
  const g = newGame(12);
  revealNorth(g, 'spikes-b');
  eq(g.phase, 'rolling'); eq(g.roll.kind, 'trap');
  g.roll.dice = [1, 1]; resolveRoll(g);
  eq(g.hero.hp, 6);
  endTurn(g);
  moveHero(g, 3, 3); moveHero(g, 3, 2);
  eq(g.phase, 'rolling', '行返入去要再擲');
});

test('留喺陷阱房開始回合唔使再擲', () => {
  const g = newGame(12);
  revealNorth(g, 'spikes-b');
  resolveRoll(g);
  endTurn(g);
  eq(g.phase, 'play');
});

test('古泉回滿 HP，只用一次', () => {
  const g = newGame(13);
  revealNorth(g, 'spring');
  g.hero.hp = 2;
  ok(canInteract(g), '應該可以互動');
  interact(g);
  eq(g.hero.hp, 8);
  endTurn(g);
  eq(canInteract(g), false);
});

test('祭壇：-2 HP，火把 +3', () => {
  const g = newGame(14);
  revealNorth(g, 'altar');
  g.torch = 10;
  interact(g);
  eq(g.hero.hp, 6); eq(g.torch, 13);
});

test('寶箱撬唔開會生 goblin', () => {
  const g = newGame(15);
  revealNorth(g, 'chest');
  interact(g); g.roll.dice = [1, 1, 1]; resolveRoll(g);
  eq(g.enemies.length, 1); eq(g.enemies[0].x, 3); eq(g.enemies[0].y, 2);
});

test('寶箱撬開抽 2 張', () => {
  const g = newGame(15);
  revealNorth(g, 'chest');
  const n = g.lootDeck.length;
  interact(g); g.roll.dice = [5, 1, 1]; resolveRoll(g);
  eq(g.lootDeck.length, n - 2);
});

test('鐵護手令力量骰 +1', () => {
  const g = newGame(16);
  g.lootDeck = ['gauntlet'];
  spawnGoblin(g, 3, 3);
  startAttack(g); g.roll.dice = [6, 1, 1]; resolveRoll(g);
  eq(g.hero.str, 4);
});

test('隨機打 500 局（全部 M3 內容）都唔會壞', () => {
  const stats = { lost: 0, minions: 0 };
  for (let seed = 1; seed <= 500; seed++) {
    const g = newGame(seed);
    let guard = 0;
    while (g.phase !== 'lost' && guard++ < 800) {
      if (g.phase === 'placing') { confirmPlacing(g); continue; }
      if (g.phase === 'rolling') { if (g.rng.int(2)) bumpRoll(g); resolveRoll(g); continue; }
      if (startAttack(g).ok) continue;
      if (canInteract(g)) { interact(g); continue; }
      const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][g.rng.int(4)];
      const r = moveHero(g, g.hero.x + dx, g.hero.y + dy);
      if (!r.ok && (g.hero.movesLeft === 0 || g.rng.int(4) === 0)) { rest(g); endTurn(g); }
    }
    ok(g.hero.hp >= 0 && g.hero.hp <= g.hero.maxHp, `seed ${seed} HP 出界`);
    ok(g.torch >= 0 && g.torch <= 24, `seed ${seed} 火把出界`);
    if (g.phase === 'lost') stats.lost++;
    stats.minions += g.minionsKilled;
  }
  ok(stats.minions > 0, '冇殺過任何 minion');
});

// ── M4 ──
function killAllMinions(g) { g.minionsKilled = 3; }

test('殺晒 3 隻 minion，下一間揭開嘅就係巢穴同 Boss', () => {
  const g = newGame(21);
  killAllMinions(g);
  ok(lairReady(g), '應該 ready');
  moveHero(g, 3, 2);
  eq(g.placing.roomId, 'lair');
  confirmPlacing(g);
  eq(g.lairPlaced, true);
  const boss = g.enemies.find((e) => e.type === 'boss');
  ok(boss, '冇 Boss'); eq(boss.x, 3); eq(boss.y, 2);
  eq(g.hero.movesLeft, 0, '入巢穴要停');
});

test('牌堆用晒都揭得到巢穴', () => {
  const g = newGame(21);
  g.deck = [];
  eq(checkMove(g, 3, 2).ok, false);
  killAllMinions(g);
  eq(checkMove(g, 3, 2).ok, true);
});

test('打低 Boss 就贏', () => {
  const g = newGame(21);
  killAllMinions(g);
  moveHero(g, 3, 2); confirmPlacing(g);
  const boss = g.enemies.find((e) => e.type === 'boss');
  boss.hp = 1;
  startAttack(g); g.roll.dice = [5, 1, 1]; resolveRoll(g);
  eq(g.phase, 'won');
});

test('Boss 喺敵人行動時打同房英雄', () => {
  const g = newGame(21);
  killAllMinions(g);
  moveHero(g, 3, 2); confirmPlacing(g);
  enemyActions(g, () => {});
  eq(g.hero.hp, 5);
});

test('存檔再讀返，狀態同亂數都一樣', () => {
  const mem = {};
  globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => { delete mem[k]; } };
  const g = newGame(33);
  moveHero(g, 3, 2); confirmPlacing(g);
  if (g.phase === 'rolling') resolveRoll(g);
  save(g);
  const h = load();
  eq(h.hero.y, g.hero.y); eq(h.deck.join(), g.deck.join());
  eq(h.rng.d6(), g.rng.d6(), '亂數要接得返');
  delete globalThis.localStorage;
});

export default results;

// Node：直接印結果
if (typeof window === 'undefined') {
  const fail = results.filter((r) => !r.ok);
  results.forEach((r) => console.log(`${r.ok ? '✅' : '❌'} ${r.name}${r.ok ? '' : ' — ' + r.err}`));
  console.log(`\n${results.length - fail.length}/${results.length} 通過`);
  if (fail.length) process.exitCode = 1;
}
