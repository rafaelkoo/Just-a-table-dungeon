// 平衡測試：一個「識少少諗」嘅機械人自動玩好多局，睇勝率同輸嘅原因
// 用法：node tests/sim.js [局數]
import { newGame } from '../js/state.js';
import { DIRS, connected } from '../js/map.js';
import {
  moveHero, confirmPlacing, endTurn, startAttack, bumpRoll, canBump, resolveRoll, rest,
  interact, canInteract, interaction, rollPreview, reachableCells,
} from '../js/rules.js';
import { enemiesWithHero } from '../js/combat.js';

// 由英雄位置出發，沿住通路搵去「有咩目標」嘅最近一格，返回第一步
function stepTo(g, isGoal) {
  const key = (x, y) => `${x},${y}`;
  const start = [g.hero.x, g.hero.y];
  const prev = new Map([[key(...start), null]]);
  const q = [start];
  while (q.length) {
    const [x, y] = q.shift();
    if (!(x === start[0] && y === start[1]) && isGoal(x, y)) {
      let cur = [x, y];
      while (true) {
        const p = prev.get(key(...cur));
        if (p[0] === start[0] && p[1] === start[1]) return cur;
        cur = p;
      }
    }
    for (const d of DIRS) {
      const nx = x + d.dx, ny = y + d.dy;
      if (prev.has(key(nx, ny)) || !connected(g.grid, x, y, nx, ny)) continue;
      prev.set(key(nx, ny), [x, y]);
      q.push([nx, ny]);
    }
  }
  return null;
}

function playTurnStep(g) {
  const h = g.hero;
  if (g.phase === 'placing') { confirmPlacing(g); return; }
  if (g.phase === 'rolling') {
    const r = g.roll;
    while (canBump(g) && rollPreview(g).kept < r.target) bumpRoll(g);
    resolveRoll(g);
    return;
  }
  // 行動
  if (!h.acted) {
    const foes = enemiesWithHero(g);
    if (foes.length && h.hp > 3) { startAttack(g); return; }
    const it = interaction(g);
    if (canInteract(g) && !(it.type === 'altar' && h.hp < 6) && !(it.type === 'heal' && h.hp > 5)) { interact(g); return; }
    if (!foes.length && h.hp <= 4) { rest(g); return; }
    if (foes.length) { startAttack(g); return; }
  }
  // 移動
  if (h.movesLeft > 0 && !enemiesWithHero(g).length) {
    const reveal = reachableCells(g).find((c) => c.kind === 'reveal');
    const boss = g.enemies.find((e) => e.type === 'boss');
    const minion = g.enemies.find((e) => e.type === 'minion');
    let target = null;
    const goblins = g.enemies.filter((e) => e.type === 'goblin');
    if (goblins.length >= 3) target = stepTo(g, (x, y) => goblins.some((e) => e.x === x && e.y === y));
    if (target) { const r = moveHero(g, target[0], target[1]); if (r.ok) return; target = null; }
    if (boss && h.hp >= 6) target = stepTo(g, (x, y) => x === boss.x && y === boss.y);
    else if (minion && h.hp >= 5) target = stepTo(g, (x, y) => x === minion.x && y === minion.y);
    if (!target && reveal && !boss) { moveHero(g, reveal.x, reveal.y); return; }
    if (!target && !boss) target = stepTo(g, (x, y) => reachableFrom(g, x, y));
    if (target) { const r = moveHero(g, target[0], target[1]); if (r.ok) return; }
  }
  if (!h.acted && !enemiesWithHero(g).length && h.hp < h.maxHp) { rest(g); return; }
  endTurn(g);
}

// 呢格有冇門通去未揭開嘅位置
function reachableFrom(g, x, y) {
  const c = g.grid[y][x];
  return DIRS.some((d) => (c.doors & d.bit) && g.grid[y + d.dy]?.[x + d.dx] === null);
}

const N = Number(process.argv[2]) || 500;
const out = { won: 0, reasons: {}, turns: [], minions: 0, lair: 0 };
for (let seed = 1; seed <= N; seed++) {
  const g = newGame(seed);
  let guard = 0;
  while (g.phase !== 'won' && g.phase !== 'lost' && guard++ < 3000) playTurnStep(g);
  if (g.phase === 'won') { out.won++; out.turns.push(g.turn); }
  else out.reasons[g.lostReason || '卡住'] = (out.reasons[g.lostReason || '卡住'] || 0) + 1;
  out.minions += g.minionsKilled;
  if (g.lairPlaced) out.lair++;
}
const avg = (a) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '-');
console.log(`${N} 局：勝率 ${((out.won / N) * 100).toFixed(1)}%，贏嘅平均回合 ${avg(out.turns)}`);
console.log(`平均殺 minion ${(out.minions / N).toFixed(2)} 隻；搵到巢穴 ${((out.lair / N) * 100).toFixed(1)}%`);
console.log('輸嘅原因：', out.reasons);
