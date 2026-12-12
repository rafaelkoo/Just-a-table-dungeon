// 敵人：生成、尋路、行動
import { DIRS, CENTER, connected } from './map.js';
import { ENEMIES, MAX_GOBLINS } from './data/enemies.js';

export const enemiesAt = (s, x, y) => s.enemies.filter((e) => e.x === x && e.y === y);
export const enemiesWithHero = (s) => enemiesAt(s, s.hero.x, s.hero.y);
export const goblinCount = (s) => s.enemies.filter((e) => e.type === 'goblin').length;

// 返回 false 代表要生第 5 隻 → 輸（由 rules.js 處理）
export function spawnGoblin(s, x = CENTER, y = CENTER) {
  if (goblinCount(s) >= MAX_GOBLINS) return false;
  s.enemies.push({ id: `g${s.nextEnemyId++}`, type: 'goblin', x, y, hp: ENEMIES.goblin.hp });
  return true;
}

export function spawnMinion(s, x, y, name, icon) {
  s.enemies.push({ id: `m${s.nextEnemyId++}`, type: 'minion', x, y, hp: ENEMIES.minion.hp, name, icon });
}

export function spawnBoss(s, x, y) {
  s.enemies.push({ id: 'boss', type: 'boss', x, y, hp: ENEMIES.boss.hp });
}

// 敵人顯示用嘅名同圖示（minion 各有自己嘅名）
export const foeInfo = (e) => ({ ...ENEMIES[e.type], ...(e.name ? { name: e.name } : {}), ...(e.icon ? { icon: e.icon } : {}) });

// BFS：沿住兩邊都有門嘅房，搵去英雄嘅第一步
export function stepToward(s, fromX, fromY, toX, toY) {
  const key = (x, y) => `${x},${y}`;
  const prev = new Map([[key(fromX, fromY), null]]);
  const q = [[fromX, fromY]];
  while (q.length) {
    const [x, y] = q.shift();
    if (x === toX && y === toY) break;
    for (const d of DIRS) {
      const nx = x + d.dx, ny = y + d.dy;
      if (prev.has(key(nx, ny)) || !connected(s.grid, x, y, nx, ny)) continue;
      prev.set(key(nx, ny), [x, y]);
      q.push([nx, ny]);
    }
  }
  if (!prev.has(key(toX, toY))) return null;
  let cur = [toX, toY];
  while (true) {
    const p = prev.get(key(...cur));
    if (!p || (p[0] === fromX && p[1] === fromY)) return p ? cur : null;
    cur = p;
  }
}

// 全部敵人行動：同房就打，唔同房 goblin 就行一步
export function enemyActions(s, log) {
  const h = s.hero;
  for (const e of s.enemies) {
    const def = foeInfo(e);
    if (e.x === h.x && e.y === h.y) {
      h.hp -= def.atk;
      log(`${def.icon} ${def.name} 打中你，-${def.atk} ❤️`);
    } else if (e.type === 'goblin') {
      const step = stepToward(s, e.x, e.y, h.x, h.y);
      if (step) { e.x = step[0]; e.y = step[1]; }
    }
  }
}
