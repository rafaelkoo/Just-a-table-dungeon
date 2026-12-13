// 規則測試（原作 Act 1）：瀏覽器開 tests/run.html，或者 `node tests/rules.test.js`
import { newGame } from '../js/state.js';
import { rotate, N, E, S, W, SIZE, connected } from '../js/map.js';
import { evaluate } from '../js/dice.js';
import { cardById } from '../js/data/rooms.js';
import { heroDef } from '../js/data/heroes.js';
import { minionDef } from '../js/data/enemies.js';
import { spawnGoblin, spawnMinion, enemyActions, moveToward } from '../js/enemies.js';
import { bossById } from '../js/data/bosses.js';
import { attackOptions, diceFor, defenseOf, speedOf, castables } from '../js/hero.js';
import {
  takeReward, rewardOptions, equipOptions, equipOffer, attackChoices, castChoices, startCast, toggleRollOption,
  rollOptions, useAbility, freeAbilities, discardGear, makeChoice, matMoveOptions, moveOnMat,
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
test('打低 minion：火把升 6 格、發現 2 件戰利品或者法術', () => {
  const g = game();
  g.torch = 15;
  spawnMinion(g, 3, 3);
  g.enemies[0].hp = 1;
  startAttack(g); g.roll.dice = [6, 6, 6]; g.roll.enemyDie = 2;
  resolveRoll(g);
  eq(g.minionsKilled, 1); eq(g.torch, 9); eq(g.rewards.length, 2); eq(g.phase, 'reward');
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
  eq(g.phase, 'reward', '拆咗有獎勵');
  takeReward(g, rewardOptions(g).length - 1);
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
test('搜索鎖箱：力量 5 成功可以喺棄牌區撿嘢', () => {
  const g = game();
  revealNorth(g, 'locked');
  search(g); g.roll.dice = [5, 3, 3]; resolveRoll(g);
  eq(g.rewards[0].type, 'pickup');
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
// 去到巢穴門、殺晒 minion，入巢穴，Boss 固定做 bossId
function toLair(g, bossId = 'dragon') {
  revealNorth(g, 'lair-door');
  g.minionsKilled = g.heroes.length;
  activeHero(g).movesLeft = 1;
  enterLair(g);
  const b = g.enemies.find((e) => e.kind === 'boss');
  b.card = bossId;
  // 重新放好入口格（唔同 Boss 入口位唔同）
  const h = activeHero(g);
  h.space = bossById(bossId).spaces.findIndex((sp) => sp.entrance);
  if (g.phase === 'reward') g.phase = 'play';
  return b;
}

test('巢穴門：殺晒 minion 先入得', () => {
  const g = game();
  revealNorth(g, 'lair-door');
  eq(canEnterLair(g), false, '未殺 minion');
  g.minionsKilled = 2; activeHero(g).movesLeft = 1;
  ok(canEnterLair(g), '應該入得');
});

// ── P3：巢穴同 Boss ──
test('入巢穴：開始 Act 2，Boss 喺板上，血量標記每人一個 8', () => {
  const g = game();
  g.minionRooms = [{ x: 0, y: 0 }, { x: 1, y: 1 }];
  const b = toLair(g);
  eq(g.act, 2); ok(b.mat, 'Boss 喺板上'); eq(g.bossMarkers.join(), '8,8');
  eq(g.torch, 7); eq(g.altarMarkers.length, 3, '入口 + 2 間 minion 房');
  ok(activeHero(g).mat, '英雄喺板上');
});
test('Act 2 火把用另一條：第 8 格係空格', () => {
  const g = game();
  toLair(g);
  const before = g.enemies.filter((e) => e.kind === 'goblin').length; // 地精王入口格會生 goblin
  endTurn(g);
  eq(g.torch, 8); eq(g.enemies.filter((e) => e.kind === 'goblin').length, before);
});
test('祭壇擋住血量標記，遮咗先打得落', () => {
  const g = game();
  toLair(g, 'dragon'); // 祭壇喺第 3 格
  const h = activeHero(g);
  h.acted = false;
  startAttack(g); g.roll.dice = [6, 6, 6]; g.roll.mod = 20; g.roll.enemyDie = 'torch'; g.torch = 10;
  resolveRoll(g);
  eq(g.bossMarkers.join(), '4,4', '最多打到 4');
  g.coveredAltars.push(3);
  g.phase = 'play'; h.acted = false;
  startAttack(g); g.roll.dice = [6, 6, 6]; g.roll.mod = 20; g.roll.enemyDie = 'torch'; g.torch = 10;
  resolveRoll(g);
  eq(g.phase, 'won');
});
test('Boss 行入有祭壇標記嘅房：遮住血條上最高嘅祭壇', () => {
  const g = game();
  const b = toLair(g, 'hydra'); // 祭壇 2、4、6
  g.altarMarkers = [{ x: 3, y: 3 }];
  // 英雄全部離開板，Boss 會行出嚟追
  g.heroes.forEach((h) => { h.mat = false; h.x = 3; h.y = 3; });
  moveToward(g, b, 2);
  // 手動觸發（moveBoss 係內部函數）：用敵人行動
  b.mat = true; b.x = g.lairDoor.x; b.y = g.lairDoor.y;
  g.torch = 8; endTurn(g); // 落第 9 格 = ⚔️
  ok(g.coveredAltars.includes(6), `應該遮住第 6 格：${g.coveredAltars}`);
});
test('挑釁：2 專注，Boss 向你行', () => {
  const g = game();
  const b = toLair(g, 'dragon');
  const h = activeHero(g);
  h.mat = false; h.x = 3; h.y = 3;
  useAbility(g, 'taunt');
  ok(!b.mat, 'Boss 應該離開咗板'); eq(g.bossChase, h.id);
});
test('Boss 法術反擊：施法者扣專注', () => {
  const g = game();
  toLair(g, 'dragon');
  g.active = 1;
  const h = activeHero(g);
  h.mat = true; h.space = 0; h.acted = false;
  startCast(g, 'ability:starbolt');
  g.roll.dice = [5, 1, 1]; g.roll.enemyDie = 5;
  resolveRoll(g);
  eq(h.focus, 8 - 2 - 2, '星矢 2 + 反擊 2');
});
test('Boss 板格效果：火龍入口 −2 生命', () => {
  const g = game();
  revealNorth(g, 'lair-door');
  g.minionsKilled = 2; activeHero(g).movesLeft = 1;
  g.rng = { ...g.rng, int: () => 0 }; // 第一個 Boss = 火龍
  enterLair(g);
  eq(activeHero(g).hp, 6);
});
test('喺 Boss 板移動：一格一個英雄', () => {
  const g = game();
  toLair(g, 'dragon');
  const h = activeHero(g);
  h.movesLeft = 2;
  const opts = matMoveOptions(g);
  ok(opts.length >= 1, '應該有得行');
  moveOnMat(g, opts[0]);
  eq(h.space, opts[0]);
});
test('Boss 回血：最低嗰個標記向上移', () => {
  const g = game();
  toLair(g, 'hydra');
  g.bossMarkers = [3, 7];
  g.torch = 10; activeHero(g).acted = false;
  spawnGoblin(g, 0, 0, false);
  // 九頭蛇火把效果 = 回 2 血：用敵人骰火把面觸發
  const gob = g.enemies.find((e) => e.kind === 'goblin');
  gob.x = activeHero(g).x; gob.y = activeHero(g).y; gob.mat = true;
  startAttack(g, attackChoices(g).find((c) => c.targetIds[0] === gob.id)?.key);
  g.roll.dice = [1, 1, 1]; g.roll.enemyDie = 'torch';
  resolveRoll(g);
  eq(g.bossMarkers.join(), '5,7');
});

// ── 隨機 ──
test('隨機打 300 局都唔會壞', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const g = newGame(seed);
    let guard = 0;
    while (!['lost', 'won'].includes(g.phase) && guard++ < 1500) {
      if (g.phase === 'placing') { confirmPlacing(g); continue; }
      if (g.phase === 'rolling') { resolveRoll(g); continue; }
      if (g.phase === 'targeting') { g.phase = 'play'; g.targeting = null; continue; }
      if (g.phase === 'reward') { takeReward(g, 0); continue; }
      if (g.phase === 'equip') { equipOffer(g, 0); continue; }
      if (g.phase === 'choice') { makeChoice(g, 'move'); continue; }
      if (g.phase === 'attackPick') { if (!startAttack(g).ok) { g.phase = 'play'; g.pendingAttack = null; } continue; }
      if (g.rng.int(4) === 0 && castChoices(g).some((c) => c.ok)) { const c = castChoices(g).find((x) => x.ok); startCast(g, c.key); continue; }
      if (g.rng.int(3) === 0 && attackChoices(g).length && startAttack(g).ok) continue;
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

// ── P2：戰利品、法術、裝備、能力 ──
function give(g, deck, id) {
  // 直接將一張卡交俾而家嘅英雄（測試用）
  g.rewards.push({ type: 'discover', what: deck });
  g.phase = 'reward';
  if (deck === 'loot') g.lootDeck = [id, ...g.lootDeck.filter((x) => x !== id)];
  else g.spellDeck = [id, ...g.spellDeck.filter((x) => x !== id)];
  takeReward(g, 0);
}

test('發現：可以抽戰利品或者法術，抽完要決定裝唔裝', () => {
  const g = game();
  g.rewards.push({ type: 'discover', what: 'any' }); g.phase = 'reward';
  const opts = rewardOptions(g);
  ok(opts.some((o) => o.deck === 'loot') && opts.some((o) => o.deck === 'spell'), '兩樣都要揀得');
  takeReward(g, 0);
  eq(g.phase, 'equip');
});
test('撿起：只可以喺棄牌區揀；冇嘢就算數', () => {
  const g = game();
  g.rewards.push({ type: 'pickup', what: 'any' }); g.phase = 'reward';
  eq(rewardOptions(g).length, 1);
  g.lootDiscard.push('chain'); 
  ok(rewardOptions(g).some((o) => o.kind === 'pick'), '棄牌區有嘢就撿得');
});
test('唔要嘅卡會放入棄牌區', () => {
  const g = game();
  give(g, 'loot', 'chain');
  equipOffer(g, equipOptions(g).length - 1);
  eq(g.lootDiscard[0], 'chain'); eq(g.phase, 'play');
});
test('精靈鏈甲：防禦 +1、速度 +1', () => {
  const g = game();
  const h = activeHero(g);
  give(g, 'loot', 'chain'); equipOffer(g, 0);
  eq(defenseOf(h), 6); eq(speedOf(h), 4); eq(h.movesLeft, 4);
});
test('身只可以著 1 件：要換走舊嗰件', () => {
  const g = game();
  const h = activeHero(g);
  give(g, 'loot', 'chain'); equipOffer(g, 0);
  give(g, 'loot', 'hawk-plate');
  const opts = equipOptions(g);
  ok(!opts.some((o) => o.kind === 'equip'), '唔應該仲有位');
  equipOffer(g, opts.findIndex((o) => o.kind === 'replace'));
  eq(h.loot.garb[0], 'hawk-plate'); ok(g.lootDiscard.includes('chain'), '舊嘅入棄牌區');
});
test('手部裝備會遮住起始物品', () => {
  const g = game();
  const h = activeHero(g); // 白盾：聖威、戰鎚
  give(g, 'loot', 'sunhammer');
  const opts = equipOptions(g);
  eq(opts.filter((o) => o.kind === 'equip').length, 2);
  equipOffer(g, opts.findIndex((o) => o.covers === 1)); // 遮住戰鎚
  const names = attackOptions(h).map((a) => a.name);
  ok(names.includes('烈日鎚') && !names.includes('戰鎚'), names.join());
});
test('雕像：多擲 1 粒骰，上限 3', () => {
  const g = game();
  const h = g.heroes[1]; // 霏娜 力量 1
  g.active = 1;
  give(g, 'loot', 'fig-str'); equipOffer(g, 0);
  eq(diceFor(h, 'str'), 2);
  const w = g.heroes[0]; g.active = 0;
  give(g, 'loot', 'fig-str'); equipOffer(g, 0);
  eq(diceFor(w, 'str'), 3, '白盾本身 3 粒，唔可以過 3');
});
test('套裝：蠻牛 2 件，近戰 +1', () => {
  const g = game();
  const h = activeHero(g);
  give(g, 'loot', 'ox-hide'); equipOffer(g, 0);
  give(g, 'loot', 'ox-axe'); equipOffer(g, 0);
  const axe = attackOptions(h).find((a) => a.name === '蠻牛巨斧');
  eq(axe.mod, 3, '巨斧 +2，套裝 +1');
});
test('遠程：直線望到先打得，唔可以打同房', () => {
  const g = newGame(1, { heroIds: ['gale', 'feina'] });
  revealNorth(g, 'library');
  activeHero(g).y = 3; // 返入口
  spawnGoblin(g, 3, 2);
  const c = attackChoices(g).filter((x) => x.opt.type === 'ranged');
  eq(c.length, 1, '長弓打到北面嗰隻');
  spawnGoblin(g, 3, 3);
  ok(!attackChoices(g).some((x) => x.opt.type === 'ranged' && x.targetIds[0] === g.enemies[1].id), '同房唔可以遠程');
});
test('法術：成功先俾專注，無視防禦', () => {
  const g = game();
  g.active = 1; // 霏娜
  give(g, 'spell', 'fireball'); equipOffer(g, 0);
  spawnMinion(g, 3, 3);
  const m = g.enemies[0];
  const before = m.hp;
  startCast(g, 'spell:fireball');
  g.roll.dice = [6, 1, 0 + 1]; g.roll.enemyDie = 'torch';
  g.torch = 10;
  resolveRoll(g);
  eq(m.hp, before - 4); eq(activeHero(g).focus, 8 - 6 + 0);
});
test('法術失敗唔使俾專注；暗影爪失敗火把 −1', () => {
  const g = game();
  g.active = 1;
  give(g, 'spell', 'claw'); equipOffer(g, 0);
  spawnGoblin(g, 3, 3);
  g.torch = 10;
  startCast(g, 'spell:claw');
  g.roll.dice = [1, 1, 1];
  resolveRoll(g);
  eq(activeHero(g).focus, 8); eq(g.torch, 11);
});
test('英雄能力：霏娜星矢 4 格內 1 傷害', () => {
  const g = game();
  g.active = 1;
  spawnMinion(g, 3, 3);
  const m = g.enemies[0];
  const before = m.hp;
  ok(castChoices(g).some((c) => c.id === 'starbolt' && c.ok), '星矢應該用得');
  startCast(g, 'ability:starbolt');
  g.roll.dice = [5, 1, 1]; g.roll.enemyDie = 'torch'; g.torch = 10;
  resolveRoll(g);
  eq(m.hp, before - 1); eq(activeHero(g).focus, 6);
});
test('巨人之力：成功後揀武器攻擊 +3（唔再用英雄行動）', () => {
  const g = game();
  give(g, 'spell', 'giant'); equipOffer(g, 0);
  spawnGoblin(g, 3, 3);
  startCast(g, 'spell:giant');
  g.roll.dice = [3, 3, 3]; resolveRoll(g);
  eq(g.phase, 'attackPick');
  startAttack(g);
  eq(g.phase, 'rolling'); eq(g.roll.mod, 3);
});
test('戰怒：用 3 專注 +2', () => {
  const g = newGame(1, { heroIds: ['rockfang', 'feina'] });
  spawnGoblin(g, 3, 3);
  startAttack(g);
  const mod = g.roll.mod;
  ok(rollOptions(g).some((o) => o.key === 'rage'), '應該有戰怒');
  toggleRollOption(g, 'rage');
  eq(g.roll.mod, mod + 2); eq(activeHero(g).focus, 1);
  toggleRollOption(g, 'rage');
  eq(activeHero(g).focus, 4, '取消會退返');
});
test('衝刺：1 專注速度 +1，每回合一次', () => {
  const g = newGame(1, { heroIds: ['rockfang', 'feina'] });
  useAbility(g, 'sprint');
  eq(activeHero(g).movesLeft, 4);
  eq(useAbility(g, 'sprint').ok, false);
});
test('潛行：行入有敵人嘅房唔使停', () => {
  const g = newGame(1, { heroIds: ['gale', 'feina'] });
  revealNorth(g, 'library');
  spawnGoblin(g, 3, 3);
  useAbility(g, 'stealth');
  moveHero(g, 3, 3);
  ok(activeHero(g).movesLeft > 0, '唔應該停');
});
test('開鎖：即刻拆陷阱兼有獎勵', () => {
  const g = newGame(1, { heroIds: ['nightblade', 'feina'] });
  revealNorth(g, 'vortex'); resolveRoll(g);
  useAbility(g, 'lockpick');
  eq(g.grid[2][3].disarmed, true); eq(g.rewards.length, 1);
});
test('盾擊：5 專注即殺同房 goblin', () => {
  const g = newGame(1, { heroIds: ['ironbeard', 'feina'] });
  spawnGoblin(g, 3, 3);
  useAbility(g, 'bash');
  eq(g.enemies.length, 0);
});
test('地城窺視：揭一間房，再揀再行或者多一個行動', () => {
  const g = game();
  give(g, 'spell', 'peek'); equipOffer(g, 0);
  startCast(g, 'spell:peek');
  g.roll.dice = [5, 3, 3]; resolveRoll(g);
  eq(g.phase, 'targeting');
  const deckBefore = g.deck.length;
  chooseTarget(g, 3, 2);
  eq(g.deck.length, deckBefore - 1); eq(g.phase, 'choice');
  makeChoice(g, 'act');
  eq(activeHero(g).acted, false);
});
test('棄裝備係免費行動', () => {
  const g = game();
  give(g, 'loot', 'chain'); equipOffer(g, 0);
  discardGear(g, 'garb', 0);
  eq(activeHero(g).loot.garb.length, 0); eq(g.lootDiscard[0], 'chain');
});

// ── 網上核對之後嘅修正 ──
test('墓園：任意 7，成功火把 +1 兼撿 1 件戰利品', () => {
  const g = game();
  revealNorth(g, 'graveyard');
  g.torch = 10;
  search(g); g.roll.dice = [6, 1, 1]; g.roll.mod = 0; resolveRoll(g);
  eq(g.torch, 9); eq(g.rewards[0].type, 'pickup'); eq(g.rewards[0].what, 'loot');
});
test('專注唔夠都可以施法（靠冇用骰攞返專注）', () => {
  const g = game();
  g.active = 1;
  give(g, 'spell', 'fireball'); equipOffer(g, 0);
  activeHero(g).focus = 4;
  spawnGoblin(g, 3, 3);
  const c = castChoices(g).find((x) => x.id === 'fireball');
  ok(c.ok && c.short, '應該施得，但標住專注唔夠');
});
test('Boss 喺巢穴：行動只打中 Boss 板上嘅英雄', () => {
  const g = game();
  toLair(g, 'dragon'); // 火龍：4 格內 −2
  g.enemies = g.enemies.filter((e) => e.kind === 'boss'); // 清走隨機 Boss 入口生嘅 goblin
  const out = g.heroes[1]; // 晨鐘…霏娜喺入口，唔喺板上
  const hpOut = out.hp;
  const hpIn = activeHero(g).hp;
  g.torch = 8; endTurn(g); // 落第 9 格 ⚔️
  eq(out.hp, hpOut, '板外英雄唔受傷');
  ok(g.heroes[0].hp < hpIn, '板上英雄受傷');
});

export default results;

if (typeof window === 'undefined') {
  const fail = results.filter((r) => !r.ok);
  results.forEach((r) => console.log(`${r.ok ? '✅' : '❌'} ${r.name}${r.ok ? '' : ' — ' + r.err}`));
  console.log(`\n${results.length - fail.length}/${results.length} 通過`);
  if (fail.length) process.exitCode = 1;
}
