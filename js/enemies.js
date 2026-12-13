// 敵人：生成、尋路、行動（跟原作）
import { DIRS, connected } from './map.js';
import { goblinDef, minionDef, MAX_GOBLINS } from './data/enemies.js';

export const key = (x, y) => `${x},${y}`;

// 沿住兩邊都有門嘅通路做 BFS：返回 Map(key → { d, prev })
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

export const enemiesAt = (s, x, y) => s.enemies.filter((e) => e.x === x && e.y === y);
export const heroesAt = (s, x, y) => s.heroes.filter((h) => h.x === x && h.y === y);
export const goblinCount = (s) => s.enemies.filter((e) => e.kind === 'goblin').length;
export const conscious = (s) => s.heroes.filter((h) => !h.unconscious);

// 「N 格內」：有通路連住、步數 ≤ N（唔使直線）
export function heroesWithin(s, x, y, n) {
  const m = bfs(s.grid, x, y);
  return s.heroes.filter((h) => m.has(key(h.x, h.y)) && m.get(key(h.x, h.y)).d <= n);
}

// 返回 null 代表已經有 4 隻，要生第 5 隻 → 輸（由 rules.js 處理）
export function spawnGoblin(s, x, y) {
  if (goblinCount(s) >= MAX_GOBLINS) return null;
  if (!s.goblinDeck.length) { s.goblinDeck = s.rng.shuffle(s.goblinDiscard); s.goblinDiscard = []; }
  const card = s.goblinDeck.shift();
  const used = new Set(s.enemies.filter((e) => e.kind === 'goblin').map((e) => e.slot));
  const slot = [1, 2, 3, 4].find((n) => !used.has(n));
  const e = { id: `g${s.nextId++}`, kind: 'goblin', card, x, y, hp: 1, slot };
  s.enemies.push(e);
  return e;
}

export function spawnMinion(s, x, y) {
  const card = s.minionDeck.shift();
  const e = { id: `m${s.nextId++}`, kind: 'minion', card, x, y, hp: minionDef(card).hp };
  s.enemies.push(e);
  return e;
}

// 向最近嘅清醒英雄行最多 steps 步；行到第一間有清醒英雄嘅房就停
export function moveToward(s, e, steps) {
  const m = bfs(s.grid, e.x, e.y);
  let target = null;
  for (const h of conscious(s)) {
    const n = m.get(key(h.x, h.y));
    if (n && (!target || n.d < target.d)) target = n;
  }
  if (!target || target.d === 0) return;
  const path = [];
  for (let cur = target; cur && cur.prev; cur = m.get(key(...cur.prev))) path.unshift([cur.x, cur.y]);
  for (let i = 0; i < Math.min(steps, path.length); i++) {
    [e.x, e.y] = path[i];
    if (conscious(s).some((h) => h.x === e.x && h.y === e.y)) break;
  }
}

// 火把觸發嘅敵人行動：goblin（1→4 號位）→ minion（出場次序）
// fx = { damage(h, hp, focus), addGoblin(x, y), discardLoot(h), log(text) }；敵人行動嘅傷害唔受防禦影響
export function enemyActions(s, fx) {
  const goblins = s.enemies.filter((e) => e.kind === 'goblin').sort((a, b) => a.slot - b.slot);
  const minions = s.enemies.filter((e) => e.kind === 'minion');
  for (const e of goblins) {
    if (!s.enemies.includes(e) || s.phase === 'lost') continue;
    const g = goblinDef(e.card);
    const count = goblinCount(s);
    if (e.card === 'bomber') {
      const hit = heroesWithin(s, e.x, e.y, 2);
      if (hit.some((h) => !h.unconscious)) { fx.log(`${g.icon} ${g.name}爆炸！`); hit.forEach((h) => fx.damage(h, 2)); }
      else moveToward(s, e, g.speed);
    } else if (e.card === 'spear') {
      const hit = heroesWithin(s, e.x, e.y, 1);
      if (hit.some((h) => !h.unconscious)) { fx.log(`${g.icon} ${g.name}刺出長矛！`); hit.forEach((h) => fx.damage(h, count)); }
      else moveToward(s, e, g.speed);
    } else if (e.card === 'xbow') {
      moveToward(s, e, g.speed);
      const hit = heroesWithin(s, e.x, e.y, 2);
      if (hit.length) { fx.log(`${g.icon} ${g.name}放冷箭！`); hit.forEach((h) => fx.damage(h, 1)); }
    } else if (e.card === 'knife') {
      let hit = heroesAt(s, e.x, e.y);
      if (!hit.some((h) => !h.unconscious)) { moveToward(s, e, g.speed); hit = []; }
      if (hit.length) { fx.log(`${g.icon} ${g.name}亂捅！`); hit.forEach((h) => fx.damage(h, count + 1)); }
    }
  }
  for (const e of minions) {
    if (!s.enemies.includes(e) || s.phase === 'lost') continue;
    const m = minionDef(e.card);
    moveToward(s, e, m.speed);
    const hit = m.act.scope === 'room' ? heroesAt(s, e.x, e.y) : heroesWithin(s, e.x, e.y, 1);
    if (hit.length) {
      fx.log(`${m.icon} ${m.name}發動攻擊！`);
      hit.forEach((h) => { fx.damage(h, m.act.hp, m.act.focus || 0); if (m.act.discardLoot) fx.discardLoot(h); });
      if (m.act.goblin) fx.addGoblin(e.x, e.y);
    }
  }
}
