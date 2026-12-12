// 回合規則（M1 移動／揭房；M2 火把效果、技能檢定、攻擊、休息、goblin）
import { DIRS, rotate, inBounds, dirBetween, validRotations, hasFrontier, connected } from './map.js';
import { roomById } from './data/rooms.js';
import { ENEMIES } from './data/enemies.js';
import { torchEffect } from './torch.js';
import { rollDice, evaluate, FOCUS_PER_BUMP } from './dice.js';
import { enemiesWithHero, spawnGoblin, enemyActions } from './combat.js';

const log = (s, text) => s.log.push({ turn: s.turn, text });

function lose(s, reason) {
  if (s.phase === 'lost') return;
  s.phase = 'lost';
  s.lostReason = reason;
  log(s, `💀 ${reason}`);
}

function checkDeath(s) {
  if (s.hero.hp <= 0) { s.hero.hp = 0; lose(s, '你倒下咗'); }
}

function addGoblin(s, x, y) {
  if (!spawnGoblin(s, x, y)) { lose(s, 'Goblin 太多，第 5 隻嚟到，你被包圍咗'); return; }
  log(s, '👺 一隻 goblin 出現！');
}

// 行入有敵人嘅房，移動即刻停
function afterEnter(s) {
  if (enemiesWithHero(s).length) {
    s.hero.movesLeft = 0;
    log(s, '有敵人！你停低咗。');
  }
}

// ── 移動 ──────────────────────────────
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
    afterEnter(s);
    return c;
  }
  const d = dirBetween(h.x, h.y, x, y);
  const roomId = s.deck.shift();
  const room = roomById(roomId);
  s.placing = { x, y, roomId, options: validRotations(room.doors, d.opp), idx: 0 };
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
  const room = roomById(p.roomId);
  s.grid[p.y][p.x] = { roomId: p.roomId, rot, doors: rotate(room.doors, rot) };
  s.hero.x = p.x; s.hero.y = p.y; s.hero.movesLeft--;
  s.placing = null;
  s.phase = 'play';
  if (room.type === 'nest') addGoblin(s, p.x, p.y);
  if (s.phase !== 'play') return;
  afterEnter(s);
  if (s.deck.length > 0 && !hasFrontier(s.grid)) lose(s, '地城走到盡頭，冇位再擺新房');
}

// ── 英雄行動 ──────────────────────────
export function canAttack(s) {
  return s.phase === 'play' && !s.hero.acted && enemiesWithHero(s).length > 0;
}
export function canRest(s) {
  return s.phase === 'play' && !s.hero.acted && enemiesWithHero(s).length === 0;
}

export function startAttack(s) {
  if (!canAttack(s)) return { ok: false, reason: '呢間房冇敵人，或者今回合已經行動咗' };
  const enemy = enemiesWithHero(s)[0];
  const def = ENEMIES[enemy.type];
  s.roll = { kind: 'attack', enemyId: enemy.id, stat: 'str', target: def.def, dice: rollDice(s.rng, s.hero.str), bonus: 0 };
  s.phase = 'rolling';
  s.hero.acted = true;
  return { ok: true };
}

export function rollPreview(s) {
  return s.roll ? evaluate(s.roll.dice, s.roll.bonus) : null;
}

export function canBump(s) {
  const r = s.roll;
  if (!r || s.phase !== 'rolling' || s.hero.focus < FOCUS_PER_BUMP) return false;
  const kept = evaluate(r.dice, r.bonus).kept;
  return kept < 6 && kept < r.target + 2; // 已經重擊就唔使再嘥 Focus
}

export function bumpRoll(s) {
  if (!canBump(s)) return;
  s.hero.focus -= FOCUS_PER_BUMP;
  s.roll.bonus++;
}

export function resolveRoll(s) {
  if (s.phase !== 'rolling') return;
  const r = s.roll;
  const h = s.hero;
  const { kept, focusGain } = evaluate(r.dice, r.bonus);
  if (focusGain) {
    h.focus = Math.min(h.maxFocus, h.focus + focusGain);
    log(s, `額外嘅 6 俾咗你 +${focusGain} 🎯`);
  }
  s.roll = null;
  s.phase = 'play';

  if (r.kind === 'attack') {
    const enemy = s.enemies.find((e) => e.id === r.enemyId);
    const def = ENEMIES[enemy.type];
    if (kept >= r.target) {
      const dmg = kept >= r.target + 2 ? 2 : 1;
      enemy.hp -= dmg;
      if (enemy.hp <= 0) {
        s.enemies = s.enemies.filter((e) => e !== enemy);
        log(s, `⚔️ ${kept} ≥ ${r.target}，你打低咗 ${def.icon} ${def.name}！`);
      } else {
        log(s, `⚔️ ${kept} ≥ ${r.target}，${def.name} -${dmg}（剩 ${enemy.hp}）`);
      }
    } else {
      h.hp -= def.atk;
      log(s, `⚔️ ${kept} < ${r.target}，打唔中！${def.name} 反擊 -${def.atk} ❤️`);
      checkDeath(s);
    }
  }
}

export function rest(s) {
  if (!canRest(s)) return { ok: false, reason: '有敵人喺度，或者今回合已經行動咗' };
  const h = s.hero;
  h.hp = Math.min(h.maxHp, h.hp + 3);
  h.focus = Math.min(h.maxFocus, h.focus + 2);
  h.acted = true;
  log(s, '💤 你休息咗一陣：+3 ❤️ +2 🎯');
  return { ok: true };
}

// ── 完結回合 ──────────────────────────
export function endTurn(s) {
  if (s.phase !== 'play') return;
  s.torch--;
  if (s.torch <= 0) { s.torch = 0; lose(s, '火把熄咗，黑暗吞噬咗你'); return; }
  const fx = torchEffect(s.torch);
  if (fx === 'spawn') addGoblin(s);
  if (fx === 'enemies') {
    log(s, '⚔️ 敵人行動！');
    enemyActions(s, (t) => log(s, t));
    checkDeath(s);
  }
  if (s.phase !== 'play') return;
  s.turn++;
  s.hero.movesLeft = s.hero.speed;
  s.hero.acted = false;
  log(s, `第 ${s.turn} 回合。火把剩 ${s.torch} 格。`);
}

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
