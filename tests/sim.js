// 自動玩：一個簡單機械人控 2 個英雄，睇 Act 1 嘅完成率同輸嘅原因
// 目的係搵規則 bug，唔係調數值（數值跟原作）
// 用法：node tests/sim.js [局數]
import { newGame } from '../js/state.js';
import { DIRS, connected } from '../js/map.js';
import { bfs, key, enemiesAt } from '../js/enemies.js';
import { heroDef } from '../js/data/heroes.js';
import {
  activeHero, moveHero, confirmPlacing, endTurn, startAttack, resolveRoll, nudgeDie, canNudge, rollPreview,
  rest, search, canSearch, canEnterLair, enterLair, cancelTargeting, frontierCells, freeAction, useFree,
  rewardOptions, takeReward, equipOptions, equipOffer, makeChoice, castChoices, startCast, attackChoices,
  rollOptions, toggleRollOption, chooseTarget, targetCells,
} from '../js/rules.js';

// 由英雄位置沿通路搵去目標格嘅第一步
function stepTo(g, h, goals) {
  const m = bfs(g.grid, h.x, h.y);
  let best = null;
  for (const t of goals) { const n = m.get(key(t.x, t.y)); if (n && n.d > 0 && (!best || n.d < best.d)) best = n; }
  if (!best) return null;
  let cur = best;
  while (cur.prev && !(cur.prev[0] === h.x && cur.prev[1] === h.y)) cur = m.get(key(...cur.prev));
  return [cur.x, cur.y];
}

function step(g) {
  if (g.phase === 'placing') return confirmPlacing(g);
  if (g.phase === 'targeting') {
    const cells = targetCells(g);
    return cells.length ? chooseTarget(g, cells[0].x, cells[0].y) : cancelTargeting(g);
  }
  if (g.phase === 'reward') {
    const opts = rewardOptions(g);
    const h = activeHero(g);
    const wantSpell = heroDef(h.id).int >= 3;
    let i = opts.findIndex((o) => o.kind === 'draw' && o.deck === (wantSpell ? 'spell' : 'loot'));
    if (i < 0) i = opts.findIndex((o) => o.kind === 'draw' || o.kind === 'pick');
    if (i < 0) i = opts.findIndex((o) => o.kind === 'alt');
    return takeReward(g, i < 0 ? opts.length - 1 : i);
  }
  if (g.phase === 'equip') {
    const opts = equipOptions(g);
    const i = opts.findIndex((o) => o.kind === 'equip');
    return equipOffer(g, i < 0 ? opts.length - 1 : i);
  }
  if (g.phase === 'choice') return makeChoice(g, 'act');
  if (g.phase === 'attackPick') { const c = attackChoices(g, g.pendingAttack.type)[0]; return c ? startAttack(g, c.key) : (g.phase = 'play', g.pendingAttack = null); }
  if (g.phase === 'rolling') {
    for (const o of rollOptions(g)) if (o.key === 'rage' && !o.on && o.ok && !rollPreview(g).pass) toggleRollOption(g, 'rage');
    // 未夠就用專注推高結果骰
    for (let i = 0; i < 6 && !rollPreview(g).pass; i++) {
      const idx = rollPreview(g).resultIdx;
      if (!canNudge(g, idx, 1) || activeHero(g).focus < 2) break;
      nudgeDie(g, idx, 1);
    }
    return resolveRoll(g);
  }
  const h = activeHero(g);
  const d = heroDef(h.id);
  if (canEnterLair(g)) return enterLair(g);
  if (!h.acted && !h.unconscious) {
    const spell = castChoices(g).find((c) => c.ok && ['dmg', 'aoe', 'rain'].includes(c.effect.kind) && h.focus >= c.cost + 1);
    if (spell && h.hp > 2) return startCast(g, spell.key);
    if (attackChoices(g).length && h.hp > 2) {
      const best = attackChoices(g).filter((c) => c.ok).sort((a, b) => b.opt.mod - a.opt.mod)[0];
      if (best) return startAttack(g, best.key);
    }
    if (h.hp <= 2) return rest(g);
    const k = `${h.x},${h.y}`;
    g._searched ??= new Set();
    if (canSearch(g) && !g._searched.has(k) && h.movesLeft === 0) { g._searched.add(k); return search(g); }
  }
  const fa = freeAction(g);
  if (fa?.ok && fa.type === 'well' && h.hp <= 3) return useFree(g);
  if (h.movesLeft > 0) {
    const minions = g.enemies.filter((e) => e.kind === 'minion');
    let t = null;
    if (minions.length && h.hp >= 5) t = stepTo(g, h, minions);
    else if (!minions.length && g.minionsKilled >= g.heroes.length && g.lairDoor) t = stepTo(g, h, [g.lairDoor]);
    if (!t) {
      // 隔籬就揭新房，否則行去最近嘅邊界
      const near = DIRS.map((dd) => ({ x: h.x + dd.dx, y: h.y + dd.dy })).find((c) => frontierCells(g).some((f) => f.x === c.x && f.y === c.y) && (g.grid[h.y][h.x].doors & DIRS.find((dd) => h.x + dd.dx === c.x && h.y + dd.dy === c.y).bit));
      if (near) { const r = moveHero(g, near.x, near.y); if (r.ok) return; }
      const edge = [];
      for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) if (g.grid[y][x] && frontierCells(g).some((f) => DIRS.some((dd) => f.x === x + dd.dx && f.y === y + dd.dy && (g.grid[y][x].doors & dd.bit)))) edge.push({ x, y });
      t = stepTo(g, h, edge);
    }
    if (t) { const r = moveHero(g, t[0], t[1]); if (r.ok) return; }
  }
  if (!h.acted && !h.unconscious && h.hp < d.maxHp - 2) return rest(g);
  return endTurn(g);
}

// node tests/sim.js log <seed>：印出一局嘅紀錄
if (process.argv[2] === 'log') {
  const g = newGame(Number(process.argv[3]) || 1);
  let k = 0;
  while (!['lost', 'won'].includes(g.phase) && k++ < 5000) step(g);
  console.log(g.log.map((l) => `${l.turn} ${l.text}`).join('\n'));
  process.exit(0);
}

// node tests/sim.js act2 [局數]：由巢穴門直接開始，測 Boss 戰
function act2Game(seed) {
  const g = newGame(seed);
  g.deck = ['lair-door', ...g.deck.filter((id) => id !== 'lair-door')];
  moveHero(g, 3, 2); confirmPlacing(g);
  while (g.phase === 'rolling') resolveRoll(g);
  g.minionsKilled = g.heroes.length;
  g.heroes.forEach((h) => { h.x = 3; h.y = 2; });
  activeHero(g).movesLeft = 1;
  g.phase = 'play';
  return g;
}
if (process.argv[2]==="act2log"){const g=act2Game(Number(process.argv[3]));let k=0;while(!["lost","won"].includes(g.phase)&&k++<5000)step(g);console.log(g.log.map(l=>l.turn+" "+l.text).join("\n"));process.exit(0);}
if (process.argv[2] === "act2") {
  const N2 = Number(process.argv[3]) || 300;
  const res = { won: 0, reasons: {}, stuck: 0, rounds: [], bosses: {} };
  for (let seed = 1; seed <= N2; seed++) {
    const g = act2Game(seed);
    let k = 0;
    while (!['lost', 'won'].includes(g.phase) && k++ < 5000) step(g);
    const b = g.enemies.find((e) => e.kind === 'boss');
    if (b) res.bosses[b.card] = (res.bosses[b.card] || 0) + (g.phase === 'won' ? 1 : 0);
    if (g.phase === 'won') { res.won++; res.rounds.push(g.turn); }
    else if (g.phase === 'lost') res.reasons[g.lostReason] = (res.reasons[g.lostReason] || 0) + 1;
    else res.stuck++;
  }
  console.log(`Act 2 ${N2} 局：贏 ${((res.won / N2) * 100).toFixed(1)}%，卡死 ${res.stuck}`, res.reasons, '每個 Boss 贏咗：', res.bosses);
  process.exit(0);
}

const N = Number(process.argv[2]) || 500;
const out = { done: 0, reasons: {}, rounds: [], minions: 0, stuck: 0 };
for (let seed = 1; seed <= N; seed++) {
  const g = newGame(seed);
  let guard = 0;
  while (!['lost', 'won'].includes(g.phase) && guard++ < 5000) step(g);
  if (g.phase === 'won') { out.done++; out.rounds.push(g.turn); }
  else if (g.phase === 'lost') out.reasons[g.lostReason] = (out.reasons[g.lostReason] || 0) + 1;
  else out.stuck++;
  out.minions += g.minionsKilled;
}
const avg = (a) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '-');
console.log(`${N} 局：Act 1 完成 ${((out.done / N) * 100).toFixed(1)}%（平均第 ${avg(out.rounds)} 輪），卡死 ${out.stuck} 局`);
console.log(`平均殺 minion ${(out.minions / N).toFixed(2)} 隻`);
console.log('輸嘅原因：', out.reasons);
