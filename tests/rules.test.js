// 規則測試（原作 Act 1）：瀏覽器開 tests/run.html，或者 `node tests/rules.test.js`
import { newGame } from '../js/state.js';
import { rotate, N, E, S, W, SIZE, connected } from '../js/map.js';
import { evaluate } from '../js/dice.js';
import { cardById } from '../js/data/rooms.js';
import { heroDef } from '../js/data/heroes.js';
import { minionDef } from '../js/data/enemies.js';
import { spawnGoblin, spawnMinion, enemyActions, moveToward } from '../js/enemies.js';
import {
  moveHero, confirmPlacing, endTurn, checkMove, startAttack, resolveRoll, nudgeDie, rollPreview, rest, search,
  disarm, canDisarm, useFree, chooseTarget, canEnterLair, enterLair, activeHero, damageHero, revealAt, raiseTorch,
} from '../js/rules.js';

const results = [];
const test = (name, fn) => {
  try { fn(); results.push({ name, ok: true }); } catch (e) { results.push({ name, ok: false, err: e.message }); }
};
const eq = (a, b, msg = '') => { if (a !== b) throw new Error(`${msg} 期望 ${b}，得到 ${a}`); };
const ok = (v, msg) => { if (!v) throw new Error(msg); };

// 固定英雄：白盾（力量 3、防禦 5）同霏娜（力量 1、防禦 3）
const game = (seed = 1) => newGame(seed, { heroIds: ['whiteshield', 'feina'] });
function revealNorth(g, cardId) {
  g.deck = [cardId, ...g.deck.filter((id) => id !== cardId)];
  moveHero(g, 3, 2);
  confirmPlacing(g);
}

// ── 擲骰 ──
test('「+」骰加落結果度：4、2、1 夠 7', () => {
  const ev = evaluate([4, 2, 1], 0, 7, 'need');
  eq(ev.total, 7); eq(ev.used.length, 3);
});
test('夠數就唔加，冇用到嘅 1–4 每粒 +1 專注', () => {
  const ev = evaluate([5, 1, 3], 0, 5, 'need');
  eq(ev.total, 5); eq(ev.focusGain, 2); eq(ev.hpGain, 0);
});
test('冇用到嘅 6 +1 生命', () => {
  const ev = evaluate([6, 6, 3], 0, 6, 'need');
  eq(ev.hpGain, 1); eq(ev.focusGain, 1);
});
test('攻擊用盡所有「+」骰', () => eq(evaluate([6, 2, 1], 1, 0, 'max').total, 10));
test('改骰每次用 2 專注，最高 6', () => {
  const g = game();
  spawnGoblin(g, 3, 3);
  startAttack(g);
  g.roll.dice = [5, 3, 3];
  const f = activeHero(g).focus;
  nudgeDie(g, 0, 1);
  eq(g.roll.dice[0], 6); eq(activeHero(g).focus, f - 2);
  nudgeDie(g, 0, 1);
  eq(g.roll.dice[0], 6, '唔可以過 6');
});

// ── 開局同牌堆 ──
test('2 個英雄：火把由第 7 格開始，各有滿血滿專注', () => {
  const g = game();
  eq(g.torch, 7); eq(g.heroes.length, 2);
  eq(g.heroes[0].hp, 8); eq(g.heroes[1].focus, 8);
});
test('牌堆：A 9 張、B 有 2 張 minion 遭遇、C 有巢穴門', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const g = game(seed);
    eq(g.deck.length, 9 + 8 + 4);
    ok(!g.deck.slice(0, 9).some((id) => cardById(id).minion), 'A 疊唔應該有 minion');
    eq(g.deck.slice(9, 17).filter((id) => cardById(id).minion).length, 2);
    ok(g.deck.slice(17).includes('lair-door'), '巢穴門要喺 C 疊');
  }
});

// ── 火把 ──
test('完結回合：火把跌一格，輪到下一個英雄', () => {
  const g = game();
  endTurn(g);
  eq(g.torch, 8); eq(g.active, 1);
});
test('火把跌到 👺 格喺入口生 goblin', () => {
  const g = game();
  g.torch = 8; endTurn(g); // 落第 9 格
  eq(g.enemies.length, 1); eq(g.enemies[0].kind, 'goblin'); eq(g.enemies[0].slot, 1);
});
test('火把去到骷髏就輸', () => {
  const g = game();
  g.torch = 19; endTurn(g);
  eq(g.phase, 'lost');
});
test('第 5 隻 goblin 就輸', () => {
  const g = game();
  for (let i = 0; i < 4; i++) spawnGoblin(g, 0, 0);
  g.torch = 8; endTurn(g);
  eq(g.phase, 'lost');
});
test('火把升唔可以升過起始格', () => {
  const g = game();
  g.torch = 10; raiseTorch(g, 6);
  eq(g.torch, 7);
});

// ── 探索同遭遇 ──
test('揭房一定有通路連返嚟', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const g = game(seed);
    moveHero(g, 3, 2); confirmPlacing(g);
    ok(connected(g.grid, 3, 3, 3, 2), `seed ${seed}`);
  }
});
test('行入去揭開 minion 遭遇：−2 生命、停低', () => {
  const g = game();
  revealNorth(g, 'menc-a');
  eq(activeHero(g).hp, 6); eq(activeHero(g).movesLeft, 0);
  eq(g.enemies.filter((e) => e.kind === 'minion').length, 1);
});
test('行入去揭開有 goblin 圖示嘅房：−1 生命、停低', () => {
  const card = cardById('jewel');
  card.goblin = true; // 模擬：未知邊幾張有圖示
  try {
    const g = game();
    revealNorth(g, 'jewel');
    eq(activeHero(g).hp, 7); eq(activeHero(g).movesLeft, 0); eq(g.enemies.length, 1);
  } finally { delete card.goblin; }
});
test('其他方式揭開遭遇唔使扣血', () => {
  const g = game();
  g.deck = ['menc-a', ...g.deck];
  revealAt(g, 3, 2);
  eq(activeHero(g).hp, 8); eq(g.enemies.length, 1);
});

// ── 戰鬥 ──
test('攻擊：總數大過防禦先有傷害，傷害 = 差數', () => {
  const g = game();
  spawnMinion(g, 3, 3);
  const m = g.enemies[0];
  const d = minionDef(m.card);
  startAttack(g);
  g.roll.dice = [6, 2, 1]; g.roll.enemyDie = 'torch';
  const target = g.roll.target;
  resolveRoll(g);
  eq(m.hp, d.hp - Math.max(0, 9 - target));
});
test('反擊：盾面 = 傷害等於修正值', () => {
  const g = game();
  spawnGoblin(g, 3, 3); spawnGoblin(g, 0, 0);
  startAttack(g);
  g.roll.dice = [1, 1, 1]; g.roll.enemyDie = 'shield';
  resolveRoll(g);
  eq(activeHero(g).hp, 8 - 2, 'goblin 修正值 = 2 隻');
});
test('反擊：數字面要減防禦', () => {
  const g = game();
  spawnGoblin(g, 3, 3);
  startAttack(g);
  g.roll.dice = [1, 1, 1]; g.roll.enemyDie = 5;
  resolveRoll(g);
  eq(activeHero(g).hp, 8 - (5 + 1 - 5));
});
test('反擊：火把面唔扣血但火把跌一格', () => {
  const g = game();
  spawnGoblin(g, 3, 3);
  g.torch = 10; // 跌落第 11 格（空格），費事觸發敵人行動
  startAttack(g);
  g.roll.dice = [1, 1, 1]; g.roll.enemyDie = 'torch';
  resolveRoll(g);
  eq(activeHero(g).hp, 8); eq(g.torch, 11);
});
test('打低 minion：火把升 6 格、欠 2 件戰利品', () => {
  const g = game();
  g.torch = 15;
  spawnMinion(g, 3, 3);
  g.enemies[0].hp = 1;
  startAttack(g); g.roll.dice = [6, 6, 6]; g.roll.enemyDie = 2;
  resolveRoll(g);
  eq(g.minionsKilled, 1); eq(g.torch, 9); eq(g.lootOwed, 2);
});
test('攻擊係英雄行動：做完唔可以再行', () => {
  const g = game();
  spawnGoblin(g, 3, 3);
  startAttack(g); resolveRoll(g);
  eq(activeHero(g).movesLeft, 0);
  eq(checkMove(g, 3, 2).ok, false);
});

// ── 陷阱同房間 ──
test('陷阱每次行入都要閃避，拆咗就唔使', () => {
  const g = game();
  revealNorth(g, 'vortex');
  eq(g.phase, 'rolling'); eq(g.roll.kind, 'evade');
  resolveRoll(g);
  ok(canDisarm(g), '應該拆得');
  disarm(g); g.roll.dice = [6, 6, 6]; resolveRoll(g);
  eq(g.grid[2][3].disarmed, true);
  endTurn(g); endTurn(g);
  moveHero(g, 3, 3); moveHero(g, 3, 2);
  eq(g.phase, 'play', '拆咗唔使再擲');
});
test('休息：+3 生命、+5 專注', () => {
  const g = game();
  const h = activeHero(g);
  h.hp = 2; h.focus = 0;
  rest(g);
  eq(h.hp, 5); eq(h.focus, 5);
});
test('搜索鎖箱：力量 5 成功欠 1 件戰利品', () => {
  const g = game();
  revealNorth(g, 'locked');
  search(g); g.roll.dice = [5, 3, 3]; resolveRoll(g);
  eq(g.lootOwed, 1);
});
test('古井：生命回滿，火把跌一格', () => {
  const g = game();
  revealNorth(g, 'well');
  activeHero(g).hp = 1;
  useFree(g);
  eq(activeHero(g).hp, 8); eq(g.torch, 8);
});
test('傳送陣：用 2 專注去任何已揭開嘅房', () => {
  const g = game();
  revealNorth(g, 'portal');
  useFree(g);
  eq(g.phase, 'targeting');
  chooseTarget(g, 3, 3);
  eq(activeHero(g).y, 3); eq(activeHero(g).focus, 3);
});
test('房間免費功能每回合每間一次', () => {
  const g = game();
  revealNorth(g, 'well');
  useFree(g);
  eq(useFree(g).ok, false);
});

// ── 敵人 ──
test('Minion 向最近英雄行，入到有英雄嘅房就停', () => {
  const g = game();
  revealNorth(g, 'vortex'); resolveRoll(g);
  spawnMinion(g, 3, 3);
  const m = g.enemies[0];
  moveToward(g, m, 5);
  eq(m.y, 3, '英雄喺入口度（霏娜），佢唔使郁');
});
test('敵人行動：minion 打同房英雄（無視防禦）', () => {
  const g = game();
  g.minionDeck = ['serpent', ...g.minionDeck.filter((x) => x !== 'serpent')];
  spawnMinion(g, 3, 3);
  enemyActions(g, { damage: (h, hp, f) => damageHero(g, h, hp, f), addGoblin: () => {}, log: () => {} });
  eq(g.heroes[0].hp, 5); eq(g.heroes[1].hp, 3);
});
test('昏迷：生命 0 就昏迷，下回合自動休息', () => {
  const g = game();
  const h = g.heroes[1];
  damageHero(g, h, 99);
  ok(h.unconscious, '應該昏迷');
  endTurn(g);
  eq(g.active, 1); eq(h.unconscious, false); eq(h.hp, 3); eq(h.acted, true);
});

// ── 巢穴門 ──
test('巢穴門：殺晒 minion 先入得', () => {
  const g = game();
  revealNorth(g, 'lair-door');
  eq(canEnterLair(g), false, '未殺 minion');
  g.minionsKilled = 2; activeHero(g).movesLeft = 1;
  ok(canEnterLair(g), '應該入得');
  enterLair(g);
  eq(g.phase, 'act1done');
});

// ── 隨機 ──
test('隨機打 300 局都唔會壞', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const g = newGame(seed);
    let guard = 0;
    while (!['lost', 'act1done'].includes(g.phase) && guard++ < 1500) {
      if (g.phase === 'placing') { confirmPlacing(g); continue; }
      if (g.phase === 'rolling') { resolveRoll(g); continue; }
      if (g.phase === 'targeting') { g.phase = 'play'; g.targeting = null; continue; }
      if (g.rng.int(3) === 0 && startAttack(g).ok) continue;
      const h = activeHero(g);
      const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][g.rng.int(4)];
      const r = moveHero(g, h.x + dx, h.y + dy);
      if (!r.ok && (h.movesLeft === 0 || g.rng.int(3) === 0)) endTurn(g);
    }
    for (const h of g.heroes) {
      const d = heroDef(h.id);
      ok(h.hp >= 0 && h.hp <= d.maxHp, `seed ${seed} 生命出界`);
      ok(h.focus >= 0 && h.focus <= d.maxFocus, `seed ${seed} 專注出界`);
    }
    ok(g.torch >= g.torchStart && g.torch <= 20, `seed ${seed} 火把出界`);
    ok(g.enemies.filter((e) => e.kind === 'goblin').length <= 4, `seed ${seed} goblin 太多`);
  }
});

export default results;

if (typeof window === 'undefined') {
  const fail = results.filter((r) => !r.ok);
  results.forEach((r) => console.log(`${r.ok ? '✅' : '❌'} ${r.name}${r.ok ? '' : ' — ' + r.err}`));
  console.log(`\n${results.length - fail.length}/${results.length} 通過`);
  if (fail.length) process.exitCode = 1;
}
