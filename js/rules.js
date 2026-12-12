// 回合規則（M1：移動、揭房、轉向、完結回合）
import { DIRS, rotate, inBounds, dirBetween, validRotations, hasFrontier, connected } from './map.js';
import { roomById } from './data/rooms.js';

const log = (s, text) => s.log.push({ turn: s.turn, text });

function lose(s, reason) {
  s.phase = 'lost';
  s.lostReason = reason;
  log(s, `💀 ${reason}`);
}

// 檢查英雄可唔可以去 (x,y)；返回 { ok, kind, reason }
export function checkMove(s, x, y) {
  if (s.phase !== 'play') return { ok: false, reason: '而家唔係移動階段' };
  const h = s.hero;
  const d = dirBetween(h.x, h.y, x, y);
  if (!d) return { ok: false, reason: '只可以行去隔籬格' };
  if (!inBounds(x, y)) return { ok: false, reason: '出咗地圖' };
  if (h.movesLeft <= 0) return { ok: false, reason: '今個回合冇步數喇' };
  const here = s.grid[h.y][h.x];
  if (!(here.doors & d.bit)) return { ok: false, reason: `呢間房${d.name}邊冇門` };
  const target = s.grid[y][x];
  if (target) {
    if (!connected(s.grid, h.x, h.y, x, y)) return { ok: false, reason: '對面嗰間房冇門對返過嚟' };
    return { ok: true, kind: 'move' };
  }
  if (s.deck.length === 0) return { ok: false, reason: '房間牌已經用晒' };
  return { ok: true, kind: 'reveal' };
}

export function moveHero(s, x, y) {
  const c = checkMove(s, x, y);
  if (!c.ok) return c;
  const h = s.hero;
  if (c.kind === 'move') {
    h.x = x; h.y = y; h.movesLeft--;
    return c;
  }
  // 揭房：抽一張，搵出所有擺得落嘅方向
  const d = dirBetween(h.x, h.y, x, y);
  const roomId = s.deck.shift();
  const room = roomById(roomId);
  const options = validRotations(room.doors, d.opp);
  s.placing = { x, y, roomId, options, idx: 0 };
  s.phase = 'placing';
  log(s, `揭開咗：${room.icon} ${room.name}`);
  return c;
}

export function placingDoors(s) {
  const p = s.placing;
  return p ? rotate(roomById(p.roomId).doors, p.options[p.idx]) : 0;
}

export function rotatePlacing(s) {
  if (s.phase !== 'placing') return;
  const p = s.placing;
  p.idx = (p.idx + 1) % p.options.length;
}

export function confirmPlacing(s) {
  if (s.phase !== 'placing') return;
  const p = s.placing;
  const rot = p.options[p.idx];
  s.grid[p.y][p.x] = { roomId: p.roomId, rot, doors: rotate(roomById(p.roomId).doors, rot) };
  s.hero.x = p.x; s.hero.y = p.y; s.hero.movesLeft--;
  s.placing = null;
  s.phase = 'play';
  // 冇位再擺新房（M4 加：而且巢穴未出現）→ 輸
  if (s.deck.length > 0 && !hasFrontier(s.grid)) lose(s, '地城走到盡頭，冇位再擺新房');
}

export function endTurn(s) {
  if (s.phase !== 'play') return;
  s.torch--;
  if (s.torch <= 0) { s.torch = 0; lose(s, '火把熄咗，黑暗吞噬咗你'); return; }
  s.turn++;
  s.hero.movesLeft = s.hero.speed;
  s.hero.acted = false;
  log(s, `第 ${s.turn} 回合。火把剩 ${s.torch} 格。`);
}

// 俾 UI 用：而家可以撳邊幾格
export function reachableCells(s) {
  if (s.phase !== 'play') return [];
  const out = [];
  for (const d of DIRS) {
    const x = s.hero.x + d.dx, y = s.hero.y + d.dy;
    const c = checkMove(s, x, y);
    if (c.ok) out.push({ x, y, kind: c.kind });
  }
  return out;
}
