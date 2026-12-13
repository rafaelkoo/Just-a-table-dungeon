// 敵人：生成、尋路、行動（跟原作）
import { DIRS, connected } from './map.js';
import { goblinDef, minionDef, MAX_GOBLINS } from './data/enemies.js';

export const key = (x, y) => `${x},${y}`;
export const MAT = 'mat'; // Boss 板：成塊當一間房，經巢穴門出入

// 位置：喺 Boss 板就係 'mat'，否則係 "x,y"
export const nodeOf = (e) => (e.mat ? MAT : key(e.x, e.y));
const parse = (n) => n.split(',').map(Number);

function neighbors(s, node) {
  const lair = s.lairOpen && s.lairDoor ? key(s.lairDoor.x, s.lairDoor.y) : null;
  if (node === MAT) return lair ? [lair] : [];
  const [x, y] = parse(node);
  const out = [];
  for (const dir of DIRS) if (connected(s.grid, x, y, x + dir.dx, y + dir.dy)) out.push(key(x + dir.dx, y + dir.dy));
  if (node === lair) out.push(MAT);
  return out;
}

// 沿通路做 BFS：返回 Map(node → { d, prev, node })
export function graphBfs(s, start) {
  const seen = new Map([[start, { d: 0, prev: null, node: start }]]);
  const q = [start];
  while (q.length) {
    const n = q.shift();
    const d = seen.get(n).d;
    for (const m of neighbors(s, n)) {
      if (seen.has(m)) continue;
      seen.set(m, { d: d + 1, prev: n, node: m });
      q.push(m);
    }
  }
  return seen;
}

// 舊介面：由格仔出發（唔經 Boss 板）
export function bfs(grid, sx, sy) {
  const seen = new Map([[key(sx, sy), { d: 0, prev: null, x: sx, y: sy }]]);
  const q = [[sx, sy]];
  while (q.length) {
    const [x, y] = q.shift();
    const d = seen.get(key(x, y)).d;
    for (const dir of DIRS) {
      const nx = x + dir.dx, ny = y + dir.dy;
      if (seen.has(key(nx, ny)) || !connected(grid, x, y, nx, ny)) continue;
      seen.set(key(nx, ny), { d: d + 1, prev: [x, y], x: nx, y: ny });
      q.push([nx, ny]);
    }
  }
  return seen;
}

export const distBetween = (s, a, b) => graphBfs(s, nodeOf(a)).get(nodeOf(b))?.d ?? Infinity;
export const enemiesAt = (s, x, y) => s.enemies.filter((e) => !e.mat && e.x === x && e.y === y);
export const heroesAt = (s, x, y) => s.heroes.filter((h) => !h.mat && h.x === x && h.y === y);
export const roomEnemies = (s, ent) => s.enemies.filter((e) => nodeOf(e) === nodeOf(ent));
export const roomHeroes = (s, ent) => s.heroes.filter((h) => nodeOf(h) === nodeOf(ent));
export const goblinCount = (s) => s.enemies.filter((e) => e.kind === 'goblin').length;
export const conscious = (s) => s.heroes.filter((h) => !h.unconscious);

// 「N 格內」：有通路連住、步數 ≤ N（唔使直線）
export function heroesWithin(s, ent, n) {
  const m = graphBfs(s, nodeOf(ent));
  return s.heroes.filter((h) => (m.get(nodeOf(h))?.d ?? 99) <= n);
}
export function enemiesWithinOf(s, ent, n) {
  const m = graphBfs(s, nodeOf(ent));
  return s.enemies.filter((e) => (m.get(nodeOf(e))?.d ?? 99) <= n);
}

function placeAt(e, node) {
  if (node === MAT) { e.mat = true; return; }
  e.mat = false;
  [e.x, e.y] = parse(node);
}

// 返回 null 代表已經有 4 隻，要生第 5 隻 → 輸（由 rules.js 處理）
export function spawnGoblin(s, x, y, mat = false) {
  if (goblinCount(s) >= MAX_GOBLINS) return null;
  if (!s.goblinDeck.length) { s.goblinDeck = s.rng.shuffle(s.goblinDiscard); s.goblinDiscard = []; }
  const card = s.goblinDeck.shift();
  const used = new Set(s.enemies.filter((e) => e.kind === 'goblin').map((e) => e.slot));
  const slot = [1, 2, 3, 4].find((n) => !used.has(n));
  const e = { id: `g${s.nextId++}`, kind: 'goblin', card, x, y, mat, hp: 1, slot };
  s.enemies.push(e);
  return e;
}

export function spawnMinion(s, x, y) {
  const card = s.minionDeck.shift();
  const e = { id: `m${s.nextId++}`, kind: 'minion', card, x, y, hp: minionDef(card).hp };
  s.enemies.push(e);
  return e;
}

// 向最近嘅清醒英雄（或者指定英雄）行最多 steps 步；行到第一間有清醒英雄嘅房就停
export function moveToward(s, e, steps, only = null) {
  const m = graphBfs(s, nodeOf(e));
  let target = null;
  for (const h of only ? [only] : conscious(s)) {
    const n = m.get(nodeOf(h));
    if (n && (!target || n.d < target.d)) target = n;
  }
  if (!target || target.d === 0) return [];
  const path = [];
  for (let cur = target; cur && cur.prev !== null; cur = m.get(cur.prev)) path.unshift(cur.node);
  const visited = [];
  for (let i = 0; i < Math.min(steps, path.length); i++) {
    placeAt(e, path[i]);
    visited.push(path[i]);
    if (conscious(s).some((h) => nodeOf(h) === path[i])) break;
  }
  return visited;
}

// 將敵人移去某個位置（號角用）
export const moveEnemyTo = placeAt;

// 火把觸發嘅敵人行動：goblin（1→4 號位）→ minion（出場次序）
// fx = { damage(h, hp, focus), addGoblin(x, y), discardLoot(h), log(text) }；敵人行動嘅傷害唔受防禦影響
// 板上嘅 goblin 打晒所有板上英雄（原作 FAQ）；喺地城就照距離計
const inReach = (s, e, n) => (e.mat ? s.heroes.filter((h) => h.mat) : heroesWithin(s, e, n));

export function enemyActions(s, fx) {
  const goblins = s.enemies.filter((e) => e.kind === 'goblin').sort((a, b) => a.slot - b.slot);
  const minions = s.enemies.filter((e) => e.kind === 'minion');
  for (const e of goblins) {
    if (!s.enemies.includes(e) || s.phase === 'lost') continue;
    const g = goblinDef(e.card);
    const count = goblinCount(s);
    if (e.card === 'bomber') {
      const hit = inReach(s, e, 2);
      if (hit.some((h) => !h.unconscious)) { fx.log(`${g.icon} ${g.name}爆炸！`); hit.forEach((h) => fx.damage(h, 2)); }
      else moveToward(s, e, g.speed);
    } else if (e.card === 'spear') {
      const hit = inReach(s, e, 1);
      if (hit.some((h) => !h.unconscious)) { fx.log(`${g.icon} ${g.name}刺出長矛！`); hit.forEach((h) => fx.damage(h, count)); }
      else moveToward(s, e, g.speed);
    } else if (e.card === 'xbow') {
      if (!(e.mat && s.heroes.some((h) => h.mat))) moveToward(s, e, g.speed);
      const hit = inReach(s, e, 2);
      if (hit.length) { fx.log(`${g.icon} ${g.name}放冷箭！`); hit.forEach((h) => fx.damage(h, 1)); }
    } else if (e.card === 'knife') {
      let hit = roomHeroes(s, e);
      if (!hit.some((h) => !h.unconscious)) { moveToward(s, e, g.speed); hit = []; }
      if (hit.length) { fx.log(`${g.icon} ${g.name}亂捅！`); hit.forEach((h) => fx.damage(h, count + 1)); }
    }
  }
  for (const e of minions) {
    if (!s.enemies.includes(e) || s.phase === 'lost') continue;
    const m = minionDef(e.card);
    moveToward(s, e, m.speed);
    const hit = m.act.scope === 'room' ? roomHeroes(s, e) : heroesWithin(s, e, 1);
    if (hit.length) {
      fx.log(`${m.icon} ${m.name}發動攻擊！`);
      hit.forEach((h) => { fx.damage(h, m.act.hp, m.act.focus || 0); if (m.act.discardLoot) fx.discardLoot(h); });
      if (m.act.goblin) fx.addGoblin(e);
    }
  }
}
