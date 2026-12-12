// 規則（P1：原作 Act 1）。所有函數只改狀態，唔掂 DOM
import { DIRS, CENTER, rotate, inBounds, dirBetween, validRotations, hasFrontier, connected } from './map.js';
import { cardById, FREE_INFO } from './data/rooms.js';
import { heroDef, STAT_NAMES } from './data/heroes.js';
import { goblinDef, minionDef, enemyDef } from './data/enemies.js';
import { ACT1, SKULL, MINION_TORCH_REFILL } from './data/torch.js';
import { rollDice, rollEnemyDie, evaluate, FOCUS_PER_NUDGE } from './dice.js';
import { startTurn } from './state.js';
import { enemiesAt, heroesAt, goblinCount, spawnGoblin, spawnMinion, enemyActions } from './enemies.js';

// ── 小工具 ───────────────────────────
export const activeHero = (s) => s.heroes[s.active];
export const hdef = (h) => heroDef(h.id);
const log = (s, text) => s.log.push({ turn: s.turn, text });
const cellAt = (s, x, y) => s.grid[y]?.[x] || null;
const cardAt = (s, x, y) => { const c = cellAt(s, x, y); return c ? cardById(c.card) : null; };
const ended = (s) => s.phase === 'lost' || s.phase === 'act1done';

function lose(s, reason) {
  if (ended(s)) return;
  s.phase = 'lost';
  s.lostReason = reason;
  s.roll = null; s.placing = null; s.targeting = null;
  log(s, `💀 ${reason}`);
}

export function damageHero(s, h, hp, focus = 0) {
  if (focus) h.focus = Math.max(0, h.focus - focus);
  if (hp <= 0 || h.unconscious) return;
  h.hp -= hp;
  log(s, `${hdef(h).icon} ${hdef(h).name} −${hp} ❤️${focus ? ` −${focus} 🎯` : ''}`);
  if (h.hp <= 0) {
    h.hp = 0;
    h.unconscious = true;
    if (h === activeHero(s)) { h.movesLeft = 0; h.acted = true; }
    log(s, `😵 ${hdef(h).name}昏迷咗！`);
  }
}

function heal(h, hp) { h.hp = Math.min(hdef(h).maxHp, h.hp + hp); if (h.hp > 0) h.unconscious = false; }
function gainFocus(h, n) { h.focus = Math.min(hdef(h).maxFocus, h.focus + n); }

function addGoblin(s, x = CENTER, y = CENTER) {
  const e = spawnGoblin(s, x, y);
  if (!e) { lose(s, '第 5 隻 goblin 嚟到，你哋被包圍咗'); return null; }
  const g = goblinDef(e.card);
  log(s, `${g.icon} ${g.name}（${e.slot} 號）出現！`);
  return e;
}

// ── 火把 ─────────────────────────────
export function moveTorchDown(s) {
  if (ended(s)) return;
  s.torch = Math.min(SKULL, s.torch + 1);
  const space = ACT1[s.torch];
  if (space === 'skull') { lose(s, '火把熄咗，黑暗吞噬咗你哋'); return; }
  if (space === 'g') addGoblin(s);
  if (space === 'e') {
    log(s, '⚔️ 敵人行動！');
    enemyActions(s, {
      damage: (h, hp, focus) => damageHero(s, h, hp, focus),
      addGoblin: (x, y) => addGoblin(s, x, y),
      log: (t) => log(s, t),
    });
  }
}

export function raiseTorch(s, n) {
  const before = s.torch;
  s.torch = Math.max(s.torchStart, s.torch - n);
  if (s.torch < before) log(s, `🔥 火把 +${before - s.torch}`);
}

export const torchLeft = (s) => SKULL - s.torch;

function checkDeadEnd(s) {
  if (!ended(s) && !s.lairDoor && !hasFrontier(s.grid)) lose(s, '地城走到盡頭，搵唔到巢穴門');
}

// ── 擺卡 ─────────────────────────────
// entering：英雄行入去揭開 → 遭遇要扣血兼停低；其他方式揭開（探索、獎勵）就唔使
function placeCard(s, x, y, cardId, rot, entering) {
  const card = cardById(cardId);
  s.grid[y][x] = { card: cardId, rot, doors: rotate(card.doors, rot), disarmed: false };
  if (card.lairDoor) { s.lairDoor = { x, y }; log(s, '🏰 搵到巢穴門！'); }
  const h = activeHero(s);
  if (card.goblin) {
    addGoblin(s, x, y);
    if (entering && !ended(s)) { damageHero(s, h, 1); h.movesLeft = 0; h.blocked = true; }
  }
  if (card.minion) {
    const e = spawnMinion(s, x, y);
    const m = minionDef(e.card);
    log(s, `${m.icon} ${m.name}守住呢間房！`);
    if (entering) { damageHero(s, h, 2); h.movesLeft = 0; h.blocked = true; }
  }
}

// 喺 (x,y) 揭開一張卡，唔使英雄行入去（自動揀第一個擺得落嘅方向）
export function revealAt(s, x, y) {
  if (!s.deck.length || cellAt(s, x, y) || !inBounds(x, y)) return false;
  for (const d of DIRS) {
    const nx = x - d.dx, ny = y - d.dy; // 鄰格
    const from = cellAt(s, nx, ny);
    if (from && (from.doors & d.bit)) {
      const cardId = s.deck.shift();
      const rot = validRotations(cardById(cardId).doors, d.opp)[0];
      log(s, `揭開咗：${cardById(cardId).icon} ${cardById(cardId).name}`);
      placeCard(s, x, y, cardId, rot, false);
      checkDeadEnd(s);
      return true;
    }
  }
  return false;
}

export function frontierCells(s) {
  const out = [];
  for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
    const c = s.grid[y][x];
    if (!c) continue;
    for (const d of DIRS) {
      const nx = x + d.dx, ny = y + d.dy;
      if ((c.doors & d.bit) && inBounds(nx, ny) && !s.grid[ny][nx] && !out.some((p) => p.x === nx && p.y === ny)) out.push({ x: nx, y: ny });
    }
  }
  return out;
}

// ── 移動 ─────────────────────────────
export function checkMove(s, x, y) {
  if (s.phase !== 'play') return { ok: false, reason: '而家唔係移動階段' };
  const h = activeHero(s);
  if (h.unconscious && h.acted && h.movesLeft <= 0) return { ok: false, reason: '昏迷緊' };
  const d = dirBetween(h.x, h.y, x, y);
  if (!d) return { ok: false, reason: '只可以行去隔籬格' };
  if (!inBounds(x, y)) return { ok: false, reason: '地城最多伸出入口 3 格' };
  if (h.movesLeft <= 0) return { ok: false, reason: '今個回合冇步數喇' };
  if (!(cellAt(s, h.x, h.y).doors & d.bit)) return { ok: false, reason: `呢間房${d.name}邊冇門` };
  if (cellAt(s, x, y)) {
    if (!connected(s.grid, h.x, h.y, x, y)) return { ok: false, reason: '對面嗰間房冇門對返過嚟' };
    return { ok: true, kind: 'move' };
  }
  if (!s.deck.length) return { ok: false, reason: '地城卡已經用晒' };
  return { ok: true, kind: 'reveal' };
}

export function moveHero(s, x, y) {
  const c = checkMove(s, x, y);
  if (!c.ok) return c;
  const h = activeHero(s);
  if (c.kind === 'move') {
    h.x = x; h.y = y; h.movesLeft--;
    afterEnter(s, h);
    return c;
  }
  const d = dirBetween(h.x, h.y, x, y);
  const cardId = s.deck.shift();
  s.placing = { x, y, card: cardId, options: validRotations(cardById(cardId).doors, d.opp), idx: 0 };
  s.phase = 'placing';
  return c;
}

export function placingDoors(s) {
  const p = s.placing;
  return p ? rotate(cardById(p.card).doors, p.options[p.idx]) : 0;
}

export function rotatePlacing(s) {
  if (s.phase !== 'placing') return;
  s.placing.idx = (s.placing.idx + 1) % s.placing.options.length;
}

export function confirmPlacing(s) {
  if (s.phase !== 'placing') return;
  const p = s.placing;
  const h = activeHero(s);
  s.placing = null;
  s.phase = 'play';
  h.x = p.x; h.y = p.y; h.movesLeft--;
  log(s, `揭開咗：${cardById(p.card).icon} ${cardById(p.card).name}`);
  placeCard(s, p.x, p.y, p.card, p.options[p.idx], true);
  checkDeadEnd(s);
  if (s.phase === 'play' && !h.unconscious) afterEnter(s, h, true);
}

// 行入一間房之後：有敵人就停；陷阱同營房每次行入都要擲
function afterEnter(s, h, justRevealed = false) {
  if (!justRevealed && enemiesAt(s, h.x, h.y).length) {
    h.movesLeft = 0; h.blocked = true;
    log(s, '有敵人！停低咗。');
  }
  const cell = cellAt(s, h.x, h.y);
  const card = cardById(cell.card);
  if (card.trap && !cell.disarmed) {
    const stat = bestStat(h);
    startRoll(s, { kind: 'evade', stat, target: card.trap.evade, label: `閃避${card.name}`, failText: `中招 −${card.trap.dmg} ❤️` });
  } else if (card.bunks) {
    startRoll(s, { kind: 'bunks', stat: 'agi', target: 4, label: `潛過${card.name}`, failText: '吵醒咗 goblin，要停低' });
  }
}

const bestStat = (h) => ['str', 'agi', 'int'].reduce((a, b) => (hdef(h)[b] > hdef(h)[a] ? b : a), 'str');

// ── 擲骰 ─────────────────────────────
// roll = { kind, heroIdx, stat, target, mod, mode, dice, enemyDie, enemyId, label, failText }
function startRoll(s, r) {
  const h = activeHero(s);
  s.roll = { mod: 0, mode: 'need', heroIdx: s.active, ...r, dice: rollDice(s.rng, hdef(h)[r.stat]) };
  if (r.kind === 'attack') s.roll.enemyDie = rollEnemyDie(s.rng);
  s.phase = 'rolling';
}

export function rollPreview(s) {
  const r = s.roll;
  if (!r) return null;
  const ev = evaluate(r.dice, r.mod, r.target, r.mode);
  const pass = r.kind === 'attack' ? ev.total > r.target : ev.total >= r.target;
  return { ...ev, pass, damage: r.kind === 'attack' ? Math.max(0, ev.total - r.target) : 0 };
}

export function canNudge(s, i, dir) {
  const r = s.roll;
  if (!r || s.phase !== 'rolling') return false;
  const v = r.dice[i] + dir;
  return activeHero(s).focus >= FOCUS_PER_NUDGE && v >= 1 && v <= 6;
}

export function nudgeDie(s, i, dir) {
  if (!canNudge(s, i, dir)) return;
  activeHero(s).focus -= FOCUS_PER_NUDGE;
  s.roll.dice[i] += dir;
}

export function resolveRoll(s) {
  if (s.phase !== 'rolling') return;
  const r = s.roll;
  const h = activeHero(s);
  const p = rollPreview(s);
  s.roll = null;
  s.phase = 'play';
  if (p.pass && (p.focusGain || p.hpGain)) {
    gainFocus(h, p.focusGain); heal(h, p.hpGain);
    log(s, `冇用到嘅骰：${p.focusGain ? `+${p.focusGain} 🎯 ` : ''}${p.hpGain ? `+${p.hpGain} ❤️` : ''}`);
  }
  const cell = cellAt(s, h.x, h.y);
  const card = cardById(cell.card);
  const tag = `${STAT_NAMES[r.stat]} ${p.total}${r.kind === 'attack' ? ' vs 防禦 ' : ' / '}${r.target}`;
  switch (r.kind) {
    case 'attack': resolveAttack(s, r, p); break;
    case 'evade':
      if (p.pass) log(s, `${card.icon} ${tag}，避開咗。`);
      else { log(s, `${card.icon} ${tag}，中招！`); damageHero(s, h, card.trap.dmg); }
      break;
    case 'bunks':
      if (p.pass) { log(s, `🛏️ ${tag}，靜靜雞攞咗嘢。`); owe(s, 'loot'); }
      else { log(s, `🛏️ ${tag}，吵醒咗佢哋！`); addGoblin(s, h.x, h.y); h.movesLeft = 0; h.blocked = true; }
      break;
    case 'disarm':
      if (p.pass) { cell.disarmed = true; log(s, `🔧 ${tag}，拆咗${card.name}！`); owe(s, 'loot'); }
      else log(s, `🔧 ${tag}，拆唔到。`);
      break;
    case 'search': resolveSearch(s, h, card, p.pass, tag); break;
    case 'armory':
      if (p.pass) { log(s, `🗡️ ${tag}，搵到件好嘢。`); owe(s, 'loot'); }
      else { log(s, `🗡️ ${tag}，觸發咗機關…`); moveTorchDown(s); }
      break;
    case 'feast':
      if (p.pass && h.focus >= 3) { h.focus -= 3; h.hp = hdef(h).maxHp; log(s, `🍖 ${tag}，食飽咗，生命回滿。`); }
      else { log(s, `🍖 ${tag}，食錯嘢…`); damageHero(s, h, 2); }
      break;
  }
}

function owe(s, what, n = 1) {
  if (what === 'loot') s.lootOwed += n; else s.spellOwed += n;
  log(s, `🎁 ${what === 'loot' ? '戰利品' : '法術'} ×${n}（P2 先拎得到）`);
}

function resolveSearch(s, h, card, pass, tag) {
  const eff = card.search.effect;
  if (eff === 'altar') {
    if (pass && h.focus >= 4) { h.focus -= 4; log(s, `🕯️ ${tag}，祭壇亮起。`); raiseTorch(s, 2); }
    else log(s, `🕯️ ${tag}，冇反應。`);
  } else if (eff === 'loot') {
    if (pass) { log(s, `${card.icon} ${tag}，搵到嘢！`); owe(s, 'loot'); } else log(s, `${card.icon} ${tag}，乜都冇。`);
  } else if (eff === 'cauldron') {
    if (pass) { gainFocus(h, 2); log(s, `🧪 ${tag}，+2 🎯`); owe(s, 'spell'); }
    else { log(s, `🧪 ${tag}，鍋爆咗！`); moveTorchDown(s); }
  }
}

// 原作：檢定總數要「大過」防禦先有傷害；同時擲敵人骰，目標未死而喺同房就反擊
function resolveAttack(s, r, p) {
  const h = activeHero(s);
  const e = s.enemies.find((x) => x.id === r.enemyId);
  const d = enemyDef(e);
  if (p.damage > 0) {
    e.hp -= p.damage;
    log(s, `⚔️ ${p.total} vs 防禦 ${r.target}，${d.name} −${p.damage}`);
  } else log(s, `⚔️ ${p.total} vs 防禦 ${r.target}，打唔入。`);
  if (e.hp <= 0) { killEnemy(s, e, h); return; }
  // 反擊
  const mod = e.kind === 'goblin' ? goblinCount(s) : d.melee;
  const face = r.enemyDie;
  if (face === 'torch') { log(s, `🎲 敵人骰 🔥：${d.name}撲空，火把跌一格`); moveTorchDown(s); return; }
  const def = hdef(h).def;
  const total = face === 'shield' ? def + mod : face + mod;
  const dmg = Math.max(0, total - def);
  log(s, `🎲 敵人骰 ${face === 'shield' ? '🛡️' : face} +${mod} = ${total}，防禦 ${def}`);
  if (dmg > 0) damageHero(s, h, dmg); else log(s, '擋住咗反擊。');
}

function killEnemy(s, e, h) {
  const d = enemyDef(e);
  s.enemies = s.enemies.filter((x) => x !== e);
  log(s, `☠️ 打低咗 ${d.icon} ${d.name}！`);
  if (e.kind === 'goblin') {
    s.goblinDiscard.push(e.card);
    // P1 未有戰利品，有得揀就自動揀唔係戰利品嗰樣
    if (d.reward === 'focus5') { gainFocus(h, 5); log(s, '+5 🎯'); }
    else if (d.reward === 'hp3') { heal(h, 3); log(s, '+3 ❤️'); }
    else if (d.reward === 'loot') owe(s, 'loot');
    else if (d.reward === 'lootReveal') {
      owe(s, 'loot');
      const f = frontierCells(s);
      if (f.length) { const c = f[s.rng.int(f.length)]; revealAt(s, c.x, c.y); }
    }
  } else {
    s.minionsKilled++;
    raiseTorch(s, MINION_TORCH_REFILL);
    owe(s, 'loot', 2);
    if (s.minionsKilled === s.heroes.length) log(s, '🐉 所有守衛都倒下！去巢穴門入巢穴。');
  }
}

// ── 英雄行動（每回合一個，做咗就唔可以再行） ─────
const heroicFree = (s, h) => s.phase === 'play' && !h.acted && !h.unconscious;
const otherHeroHere = (s, h) => heroesAt(s, h.x, h.y).some((o) => o !== h && !o.unconscious);
const roomBlocked = (s, h) => enemiesAt(s, h.x, h.y).length > 0 && !otherHeroHere(s, h);

function spendHeroic(h) { h.acted = true; h.movesLeft = 0; }

export function attackTargets(s) {
  const h = activeHero(s);
  return heroicFree(s, h) ? enemiesAt(s, h.x, h.y) : [];
}

export function startAttack(s, enemyId) {
  const h = activeHero(s);
  const targets = attackTargets(s);
  const e = targets.find((t) => t.id === enemyId) || targets[0];
  if (!e) return { ok: false, reason: '呢間房冇敵人，或者今回合已經行動咗' };
  const d = enemyDef(e);
  const w = hdef(h).weapon;
  spendHeroic(h);
  startRoll(s, {
    kind: 'attack', stat: w.stat, mod: w.mod, mode: 'max', enemyId: e.id,
    target: d.def + (e.kind === 'minion' ? d.meleeDef : 0),
    label: `${w.name}攻擊 ${d.icon} ${d.name}`,
  });
  return { ok: true };
}

export function canSearch(s) {
  const h = activeHero(s);
  const card = cardAt(s, h.x, h.y);
  return !!card?.search && heroicFree(s, h) && !roomBlocked(s, h);
}

export function search(s) {
  if (!canSearch(s)) return { ok: false, reason: '呢度冇嘢搜，或者有敵人擋住' };
  const h = activeHero(s);
  const card = cardAt(s, h.x, h.y);
  spendHeroic(h);
  startRoll(s, { kind: 'search', stat: card.search.stat, target: card.search.target, label: `搜索${card.name}` });
  return { ok: true };
}

export function canDisarm(s) {
  const h = activeHero(s);
  const cell = cellAt(s, h.x, h.y);
  const card = cardById(cell.card);
  return !!card.trap && !cell.disarmed && heroicFree(s, h) && !roomBlocked(s, h);
}

export function disarm(s) {
  if (!canDisarm(s)) return { ok: false, reason: '呢度冇陷阱拆得，或者有敵人擋住' };
  const h = activeHero(s);
  const card = cardAt(s, h.x, h.y);
  spendHeroic(h);
  startRoll(s, { kind: 'disarm', stat: card.trap.disarm.stat, target: card.trap.disarm.target, label: `拆${card.name}` });
  return { ok: true };
}

export const canRest = (s) => heroicFree(s, activeHero(s));

export function rest(s) {
  if (!canRest(s)) return { ok: false, reason: '今回合已經行動咗' };
  const h = activeHero(s);
  spendHeroic(h);
  heal(h, 3); gainFocus(h, 5);
  log(s, `💤 ${hdef(h).name}休息：+3 ❤️ +5 🎯`);
  return { ok: true };
}

// ── 房間免費功能（每間房每個英雄每回合一次） ─────
export function freeAction(s) {
  const h = activeHero(s);
  const card = cardAt(s, h.x, h.y);
  if (!card?.free) return null;
  const info = FREE_INFO[card.free];
  const roomKey = `${h.x},${h.y}`;
  let reason = null;
  if (s.phase !== 'play' || h.unconscious || h.freeLocked) reason = '而家唔可以用免費行動';
  else if (h.usedFree.includes(roomKey)) reason = '今個回合用過呢間房喇';
  else if (card.free === 'library' && h.focus < 4) reason = '要 4 專注';
  else if (card.free === 'portal' && h.focus < 2) reason = '要 2 專注';
  else if (card.free === 'portal' && h.blocked) reason = '被敵人纏住，傳送唔到';
  else if (card.free === 'pulley' && h.focus < 4) reason = '要 4 專注';
  else if (card.free === 'pulley' && !goblinCount(s)) reason = '冇 goblin';
  return { type: card.free, ...info, ok: !reason, reason };
}

export function useFree(s) {
  const fa = freeAction(s);
  if (!fa || !fa.ok) return { ok: false, reason: fa?.reason || '呢度冇免費功能' };
  const h = activeHero(s);
  h.usedFree.push(`${h.x},${h.y}`);
  switch (fa.type) {
    case 'armory': startRoll(s, { kind: 'armory', stat: bestStat(h), target: 7, label: '翻兵器庫', failText: '火把 −1' }); break;
    case 'feast': startRoll(s, { kind: 'feast', stat: 'int', target: 4, label: '赴宴', failText: '−2 ❤️' }); break;
    case 'library': h.focus -= 4; log(s, '📚 用 4 🎯 讀書。'); owe(s, 'spell'); break;
    case 'portal': s.targeting = { kind: 'teleport' }; s.phase = 'targeting'; break;
    case 'pulley': s.targeting = { kind: 'pulley' }; s.phase = 'targeting'; break;
    case 'well': log(s, '🪣 飲咗井水，生命回滿，但時間過咗。'); h.hp = hdef(h).maxHp; moveTorchDown(s); break;
  }
  return { ok: true };
}

export function targetCells(s) {
  const t = s.targeting;
  if (!t) return [];
  const h = activeHero(s);
  const out = [];
  for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
    if (!s.grid[y][x]) continue;
    if (t.kind === 'teleport' && !(x === h.x && y === h.y)) out.push({ x, y });
    if (t.kind === 'pulley' && enemiesAt(s, x, y).some((e) => e.kind === 'goblin')) out.push({ x, y });
  }
  return out;
}

export function chooseTarget(s, x, y) {
  const t = s.targeting;
  if (!t || !targetCells(s).some((c) => c.x === x && c.y === y)) return { ok: false, reason: '揀唔到呢格' };
  const h = activeHero(s);
  s.targeting = null;
  s.phase = 'play';
  if (t.kind === 'teleport') {
    h.focus -= 2; h.x = x; h.y = y;
    log(s, `🔮 ${hdef(h).name}傳送咗。`);
    if (enemiesAt(s, x, y).length) { h.movesLeft = 0; h.blocked = true; }
  } else if (t.kind === 'pulley') {
    h.focus -= 4;
    log(s, '⛓️ 機關落下！');
    killEnemy(s, enemiesAt(s, x, y).find((e) => e.kind === 'goblin'), h);
  }
  return { ok: true };
}

export function cancelTargeting(s) {
  if (s.phase !== 'targeting') return;
  const h = activeHero(s);
  h.usedFree = h.usedFree.filter((k) => k !== `${h.x},${h.y}`);
  s.targeting = null;
  s.phase = 'play';
}

// ── 入巢穴（Act 2 喺 P3 先有） ─────
export function canEnterLair(s) {
  const h = activeHero(s);
  return s.phase === 'play' && !h.unconscious && !!s.lairDoor && h.x === s.lairDoor.x && h.y === s.lairDoor.y &&
    s.minionsKilled >= s.heroes.length && h.movesLeft >= 1;
}

export function enterLair(s) {
  if (!canEnterLair(s)) return { ok: false, reason: '要企喺巢穴門、殺晒所有 minion，仲要有 1 步' };
  s.phase = 'act1done';
  log(s, '🏰 你哋踏入巢穴…（Boss 戰喺 P3 先有）');
  return { ok: true };
}

// ── 完結回合 ─────────────────────────
export function endTurn(s) {
  if (s.phase !== 'play') return;
  moveTorchDown(s);
  if (ended(s)) return;
  s.active = (s.active + 1) % s.heroes.length;
  if (s.active === 0) s.turn++;
  startTurn(s);
  const h = activeHero(s);
  if (h.unconscious) {
    // 原作：昏迷嘅英雄下個回合一定要休息，之後可以移動，冇免費行動
    heal(h, 3); gainFocus(h, 5);
    h.acted = true; h.freeLocked = true;
    log(s, `💤 ${hdef(h).name}醒返（+3 ❤️ +5 🎯），今回合只可以移動。`);
  }
  log(s, `▶ 輪到 ${hdef(h).icon} ${hdef(h).name}。火把剩 ${torchLeft(s)} 格。`);
}

export function reachableCells(s) {
  if (s.phase !== 'play') return [];
  const h = activeHero(s);
  return DIRS.map((d) => ({ x: h.x + d.dx, y: h.y + d.dy }))
    .map((c) => ({ ...c, ...checkMove(s, c.x, c.y) }))
    .filter((c) => c.ok);
}
