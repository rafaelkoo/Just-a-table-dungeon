// 回合規則
// M1 移動／揭房；M2 火把效果、技能檢定、攻擊、休息、goblin；M3 minion、戰利品、房間效果
import { DIRS, rotate, inBounds, dirBetween, validRotations, hasFrontier, connected } from './map.js';
import { roomById } from './data/rooms.js';
import { lootById } from './data/loot.js';
import { torchEffect } from './torch.js';
import { TORCH_MAX } from './state.js';
import { rollDice, evaluate, FOCUS_PER_BUMP } from './dice.js';
import { enemiesWithHero, spawnGoblin, spawnMinion, spawnBoss, enemyActions, foeInfo } from './combat.js';

const log = (s, text) => s.log.push({ turn: s.turn, text });

function lose(s, reason) {
  if (s.phase === 'lost') return;
  s.phase = 'lost';
  s.lostReason = reason;
  s.roll = null;
  log(s, `💀 ${reason}`);
}

export const lairReady = (s) => s.minionsKilled >= 3 && !s.lairPlaced;

// 巢穴未出現，又冇任何門通去空位 → 輸
function checkDeadEnd(s) {
  if (s.phase !== 'play' || s.lairPlaced) return;
  if (!hasFrontier(s.grid)) lose(s, '地城走到盡頭，搵唔到 Boss 嘅巢穴');
}

function checkDeath(s) {
  if (s.hero.hp <= 0) { s.hero.hp = 0; lose(s, '你倒下咗'); }
}

function addGoblin(s, x, y) {
  if (!spawnGoblin(s, x, y)) { lose(s, 'Goblin 太多，第 5 隻嚟到，你被包圍咗'); return; }
  log(s, '👺 一隻 goblin 出現！');
}

// 火把升返：經過嘅格唔觸發效果
export function refillTorch(s, n) {
  const before = s.torch;
  s.torch = Math.min(TORCH_MAX, s.torch + n);
  if (s.torch > before) log(s, `🔥 火把 +${s.torch - before}（${s.torch}）`);
}

function drawLoot(s, n = 1) {
  for (let i = 0; i < n; i++) {
    const id = s.lootDeck.shift();
    if (!id) { log(s, '戰利品已經冇晒。'); return; }
    const loot = lootById(id);
    loot.apply(s, { refillTorch });
    log(s, `🎁 ${loot.icon} ${loot.name}：${loot.text}`);
  }
}

const heroCell = (s) => s.grid[s.hero.y][s.hero.x];

function startRoll(s, roll) {
  s.roll = { bonus: 0, ...roll, dice: rollDice(s.rng, s.hero[roll.stat]) };
  s.phase = 'rolling';
}

// 行入一間房之後：有敵人就停；未拆嘅陷阱每次行入都要擲閃避（跟原作）
function afterEnter(s) {
  if (enemiesWithHero(s).length) {
    s.hero.movesLeft = 0;
    log(s, '有敵人！你停低咗。');
  }
  const cell = heroCell(s);
  const room = roomById(cell.roomId);
  if (room.type === 'trap' && !cell.disarmed) {
    log(s, `${room.icon} 你踩中機關！`);
    startRoll(s, { kind: 'trap', stat: 'agi', target: 4, label: `避開${room.name}`, passText: '避開咗！', failText: '中招，-2 ❤️' });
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
  const here = heroCell(s);
  if (!(here.doors & d.bit)) return { ok: false, reason: `呢間房${d.name}邊冇門` };
  const target = s.grid[y][x];
  if (target) {
    if (!connected(s.grid, h.x, h.y, x, y)) return { ok: false, reason: '對面嗰間房冇門對返過嚟' };
    return { ok: true, kind: 'move' };
  }
  if (s.deck.length === 0 && !lairReady(s)) return { ok: false, reason: '房間牌已經用晒' };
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
  const roomId = lairReady(s) ? 'lair' : s.deck.shift();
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
  s.grid[p.y][p.x] = { roomId: p.roomId, rot, doors: rotate(room.doors, rot), used: false, disarmed: false };
  s.hero.x = p.x; s.hero.y = p.y; s.hero.movesLeft--;
  s.placing = null;
  s.phase = 'play';
  if (room.type === 'nest') addGoblin(s, p.x, p.y);
  if (room.type === 'minion') {
    spawnMinion(s, p.x, p.y, room.name, room.icon);
    log(s, `${room.icon} ${room.name}守住呢間房！`);
  }
  if (room.type === 'lair') {
    s.lairPlaced = true;
    spawnBoss(s, p.x, p.y);
    log(s, '🐉 你搵到 Boss 嘅巢穴！佢醒咗…');
  }
  checkDeadEnd(s);
  if (s.phase !== 'play') return;
  afterEnter(s);
}

// ── 英雄行動 ──────────────────────────
const hasFoes = (s) => enemiesWithHero(s).length > 0;
const free = (s) => s.phase === 'play' && !s.hero.acted;

export const canAttack = (s) => free(s) && hasFoes(s);
export const canRest = (s) => free(s) && !hasFoes(s);

const INTERACTIONS = {
  search: { label: '搜碎石', icon: '🪨', hint: 'INT 4：成功抽 1 張戰利品' },
  heal: { label: '飲古泉', icon: '⛲', hint: 'HP 回滿（只可以用一次）' },
  chest: { label: '撬寶箱', icon: '🧰', hint: 'STR 5：成功抽 2 張；失敗生 1 隻 goblin' },
  altar: { label: '獻祭壇', icon: '🕯️', hint: '犧牲 2 ❤️，火把 +3' },
  trap: { label: '拆陷阱', icon: '🔧', hint: 'AGI 5：成功之後所有人都唔會再中，仲抽 1 張戰利品；失敗冇事，可以再試' },
};

// 呢間房有咩可以互動；冇就返回 null
export function interaction(s) {
  const cell = heroCell(s);
  if (!cell) return null;
  const room = roomById(cell.roomId);
  if (room.type === 'trap' ? cell.disarmed : cell.used) return null;
  return INTERACTIONS[room.type] ? { type: room.type, ...INTERACTIONS[room.type] } : null;
}

export function canInteract(s) {
  const it = interaction(s);
  if (!it || !free(s) || hasFoes(s)) return false;
  if (it.type === 'altar' && s.hero.hp <= 2) return false;
  return true;
}

export function interact(s) {
  if (!canInteract(s)) return { ok: false, reason: '呢度冇嘢做得，或者有敵人喺度' };
  const it = interaction(s);
  if (it.type !== 'trap') heroCell(s).used = true; // 陷阱拆唔到可以再試
  s.hero.acted = true;
  if (it.type === 'heal') {
    s.hero.hp = s.hero.maxHp;
    log(s, '⛲ 泉水好清涼，HP 回滿。');
  } else if (it.type === 'altar') {
    s.hero.hp -= 2;
    log(s, '🕯️ 你將血滴落祭壇…');
    refillTorch(s, 3);
  } else if (it.type === 'search') {
    startRoll(s, { kind: 'search', stat: 'int', target: 4, label: '搜碎石', passText: '搵到嘢！', failText: '乜都搵唔到' });
  } else if (it.type === 'trap') {
    startRoll(s, { kind: 'disarm', stat: 'agi', target: 5, label: '拆陷阱', passText: '拆咗！抽 1 張', failText: '拆唔到，冇事，下回合可以再試' });
  } else if (it.type === 'chest') {
    startRoll(s, { kind: 'chest', stat: 'str', target: 5, label: '撬寶箱', passText: '撬開咗！抽 2 張', failText: '撬唔開，仲驚動咗 goblin' });
  }
  return { ok: true };
}

export function startAttack(s) {
  if (!canAttack(s)) return { ok: false, reason: '呢間房冇敵人，或者今回合已經行動咗' };
  // 優先打 goblin 以外最弱嘅？簡單起見：先打 HP 最少嗰隻
  const enemy = enemiesWithHero(s).slice().sort((a, b) => a.hp - b.hp)[0];
  const f = foeInfo(enemy);
  s.hero.acted = true;
  startRoll(s, {
    kind: 'attack', enemyId: enemy.id, stat: 'str', target: f.def, label: `攻擊 ${f.icon} ${f.name}（${enemy.hp} HP）`,
    crit: f.def + 2 <= 6, passText: '命中！扣 1', critText: '重擊！扣 2', failText: `打唔中，會被反擊 -${f.atk} ❤️`,
  });
  return { ok: true };
}

export const rollPreview = (s) => (s.roll ? evaluate(s.roll.dice, s.roll.bonus) : null);

export function canBump(s) {
  const r = s.roll;
  if (!r || s.phase !== 'rolling' || s.hero.focus < FOCUS_PER_BUMP) return false;
  const kept = evaluate(r.dice, r.bonus).kept;
  const enough = r.crit ? r.target + 2 : r.target; // 已經夠就唔使再嘥 Focus
  return kept < 6 && kept < enough;
}

export function bumpRoll(s) {
  if (!canBump(s)) return;
  s.hero.focus -= FOCUS_PER_BUMP;
  s.roll.bonus++;
}

function killEnemy(s, enemy) {
  const f = foeInfo(enemy);
  s.enemies = s.enemies.filter((e) => e !== enemy);
  log(s, `你打低咗 ${f.icon} ${f.name}！`);
  if (enemy.type === 'boss') {
    s.phase = 'won';
    log(s, `🏆 第 ${s.turn} 回合，火把剩 ${s.torch} 格，你贏咗！`);
    return;
  }
  if (enemy.type === 'minion') {
    s.minionsKilled++;
    refillTorch(s, 5);
    if (s.minionsKilled === 3) log(s, '🐉 三個守衛都倒下咗！下一間揭開嘅房就係 Boss 巢穴。');
  }
  drawLoot(s, 1);
  checkDeadEnd(s);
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
  const pass = kept >= r.target;

  if (r.kind === 'attack') {
    const enemy = s.enemies.find((e) => e.id === r.enemyId);
    const f = foeInfo(enemy);
    if (pass) {
      const dmg = kept >= r.target + 2 ? 2 : 1;
      enemy.hp -= dmg;
      log(s, `⚔️ ${kept} ≥ ${r.target}，${f.name} -${dmg}`);
      if (enemy.hp <= 0) killEnemy(s, enemy);
    } else {
      h.hp -= f.atk;
      log(s, `⚔️ ${kept} < ${r.target}，打唔中！${f.name} 反擊 -${f.atk} ❤️`);
    }
  } else if (r.kind === 'trap') {
    if (pass) log(s, `🗡️ ${kept} ≥ ${r.target}，避開咗。`);
    else { h.hp -= 2; log(s, `🗡️ ${kept} < ${r.target}，中招 -2 ❤️`); }
  } else if (r.kind === 'disarm') {
    if (pass) { heroCell(s).disarmed = true; log(s, `🔧 ${kept} ≥ ${r.target}，陷阱拆除咗！`); drawLoot(s, 1); }
    else log(s, `🔧 ${kept} < ${r.target}，拆唔到。`);
  } else if (r.kind === 'search') {
    if (pass) drawLoot(s, 1); else log(s, `🪨 ${kept} < ${r.target}，乜都搵唔到。`);
  } else if (r.kind === 'chest') {
    if (pass) drawLoot(s, 2);
    else { log(s, `🧰 ${kept} < ${r.target}，撬唔開！`); addGoblin(s, h.x, h.y); }
  }
  checkDeath(s);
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
