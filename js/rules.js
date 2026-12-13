// 規則（P1 原作 Act 1 + P2 戰利品、法術、裝備、能力）。所有函數只改狀態，唔掂 DOM
import { DIRS, CENTER, rotate, inBounds, dirBetween, validRotations, hasFrontier, connected } from './map.js';
import { cardById, FREE_INFO } from './data/rooms.js';
import { STAT_NAMES, FREE_ABILITIES } from './data/heroes.js';
import { goblinDef, minionDef, enemyDef } from './data/enemies.js';
import { lootById, SLOT_LIMIT, SLOT_NAMES } from './data/loot.js';
import { spellById } from './data/spells.js';
import { ACT1, ACT2, SKULL, MINION_TORCH_REFILL, TORCH_START } from './data/torch.js';
import { BOSSES, bossById, BOSS_HP_START } from './data/bosses.js';
import { rollDice, rollEnemyDie, evaluate, FOCUS_PER_NUDGE } from './dice.js';
import { startTurn } from './state.js';
import {
  key, enemiesAt, heroesAt, goblinCount, spawnGoblin, spawnMinion, enemyActions, graphBfs, nodeOf, roomEnemies, roomHeroes,
  heroesWithin, enemiesWithinOf, moveToward, moveEnemyTo, MAT,
} from './enemies.js';
import {
  hdef, diceFor, checkMod, speedOf, defenseOf, hasStealth, spellDmgBonus, attackOptions, castables, hasPassive,
  hasReroll, onAttackFocus, setBonus, startingItems, gear,
} from './hero.js';

export { hdef };

// ── 小工具 ───────────────────────────
export const activeHero = (s) => s.heroes[s.active];
const log = (s, text) => s.log.push({ turn: s.turn, text });
const cellAt = (s, x, y) => s.grid[y]?.[x] || null;
const cardAt = (s, x, y) => { const c = cellAt(s, x, y); return c ? cardById(c.card) : null; };
const ended = (s) => s.phase === 'lost' || s.phase === 'won';
const nm = (h) => hdef(h).name;

function lose(s, reason) {
  if (ended(s)) return;
  s.phase = 'lost';
  s.lostReason = reason;
  s.roll = null; s.placing = null; s.targeting = null; s.offer = null; s.choice = null; s.pendingAttack = null;
  log(s, `💀 ${reason}`);
}

export function damageHero(s, h, hp, focus = 0) {
  if (focus) h.focus = Math.max(0, h.focus - focus);
  if (hp <= 0 || h.unconscious) return;
  h.hp -= hp;
  log(s, `${hdef(h).icon} ${nm(h)} −${hp} ❤️${focus ? ` −${focus} 🎯` : ''}`);
  if (h.hp <= 0) {
    h.hp = 0;
    h.unconscious = true;
    if (h === activeHero(s)) { h.movesLeft = 0; h.acted = true; }
    log(s, `😵 ${nm(h)}昏迷咗！`);
  }
}

function heal(h, hp) { h.hp = Math.min(hdef(h).maxHp, h.hp + hp); if (h.hp > 0) h.unconscious = false; }
function gainFocus(h, n) { h.focus = Math.min(hdef(h).maxFocus, h.focus + n); }

function addGoblin(s, x = CENTER, y = CENTER, mat = false) {
  const e = spawnGoblin(s, x, y, mat);
  if (!e) { lose(s, '第 5 隻 goblin 嚟到，你哋被包圍咗'); return null; }
  const g = goblinDef(e.card);
  log(s, `${g.icon} ${g.name}（${e.slot} 號）出現！`);
  return e;
}

// 距離：沿任何通路；直線：同一行／列、中間每格都通

export function lineCells(s, x, y, range) {
  const out = [];
  for (const d of DIRS) {
    let cx = x, cy = y;
    for (let k = 1; k <= range; k++) {
      const nx = cx + d.dx, ny = cy + d.dy;
      if (!connected(s.grid, cx, cy, nx, ny)) break;
      out.push({ x: nx, y: ny, d: k });
      cx = nx; cy = ny;
    }
  }
  return out;
}
// Boss 板同巢穴門之間當係直線 1 格
const atLairDoor = (s, e) => !e.mat && s.lairDoor && e.x === s.lairDoor.x && e.y === s.lairDoor.y;
const matLink = (s, a, b) => s.lairOpen && ((a.mat && atLairDoor(s, b)) || (b.mat && atLairDoor(s, a)));
export function inSight(s, h, e) {
  if (nodeOf(h) === nodeOf(e) || matLink(s, h, e)) return true;
  if (h.mat || e.mat) return false;
  return lineCells(s, h.x, h.y, 6).some((c) => c.x === e.x && c.y === e.y);
}
// 遠程目標：直線、唔可以同房
function rangedTargets(s, h, range) {
  if (range < 1) return [];
  return s.enemies.filter((e) => {
    if (nodeOf(e) === nodeOf(h)) return false;
    if (matLink(s, h, e)) return true;
    if (h.mat || e.mat) return false;
    return lineCells(s, h.x, h.y, range).some((c) => c.x === e.x && c.y === e.y);
  });
}
const enemiesWithin = (s, h, range) => enemiesWithinOf(s, h, range);
const heroesWithinOf = (s, h, range) => heroesWithin(s, h, range);

// ── 火把 ─────────────────────────────
export function moveTorchDown(s) {
  if (ended(s)) return;
  s.torch = Math.min(SKULL, s.torch + 1);
  const space = (s.act === 2 ? ACT2 : ACT1)[s.torch];
  if (space === 'skull') { lose(s, '火把熄咗，黑暗吞噬咗你哋'); return; }
  if (space === 'g') addGoblin(s);
  if (space === 'e') {
    log(s, '⚔️ 敵人行動！');
    enemyActions(s, {
      damage: (h, hp, focus) => damageHero(s, h, hp, focus),
      addGoblin: (pos) => addGoblin(s, pos.x, pos.y, pos.mat),
      discardLoot: (h) => discardOneLoot(s, h),
      log: (t) => log(s, t),
    });
    if (s.act === 2) bossAction(s);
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
function placeCard(s, x, y, cardId, rot, entering) {
  const card = cardById(cardId);
  s.grid[y][x] = { card: cardId, rot, doors: rotate(card.doors, rot), disarmed: false };
  if (card.lairDoor) { s.lairDoor = { x, y }; log(s, '🏰 搵到巢穴門！'); }
  const h = activeHero(s);
  if (card.goblin) {
    addGoblin(s, x, y);
    if (entering && !ended(s)) { damageHero(s, h, 1); stopHere(h); }
  }
  if (card.minion) {
    s.minionRooms.push({ x, y });
    const e = spawnMinion(s, x, y);
    const m = minionDef(e.card);
    log(s, `${m.icon} ${m.name}守住呢間房！`);
    if (entering) { damageHero(s, h, 2); stopHere(h); }
  }
}

function stopHere(h) { if (!hasStealth(h)) { h.movesLeft = 0; h.blocked = true; } }

export function revealAt(s, x, y) {
  if (!s.deck.length || cellAt(s, x, y) || !inBounds(x, y)) return false;
  for (const d of DIRS) {
    const from = cellAt(s, x - d.dx, y - d.dy);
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
  if (h.mat) return { ok: false, reason: '喺 Boss 板：喺下面嘅板上移動，或者由入口格離開' };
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

function afterEnter(s, h, justRevealed = false) {
  if (!justRevealed && roomEnemies(s, h).length && !hasStealth(h)) {
    stopHere(h);
    log(s, '有敵人！停低咗。');
  }
  const cell = cellAt(s, h.x, h.y);
  const card = cardById(cell.card);
  if (card.trap && !cell.disarmed) {
    startRoll(s, { kind: 'evade', stat: 'any', target: card.trap.evade, label: `閃避${card.name}`, failText: `中招 −${card.trap.dmg} ❤️` });
  } else if (card.bunks) {
    startRoll(s, { kind: 'bunks', stat: 'agi', target: 4, label: `潛過${card.name}`, failText: '吵醒咗 goblin，要停低' });
  }
}

// 「任意」屬性：揀骰最多、修正最高嗰項
const bestStat = (h) => ['str', 'agi', 'int'].reduce((a, b) => (diceFor(h, b) * 10 + checkMod(h, b) > diceFor(h, a) * 10 + checkMod(h, a) ? b : a), 'str');

// ── 獎勵同裝備 ───────────────────────
// type 'discover'：抽牌堆頂，或者喺棄牌區揀；'pickup'：只可以喺棄牌區揀
function reward(s, type, what = 'any', alt = null) { s.rewards.push({ type, what, alt }); }
function settle(s) { if (s.phase === 'play' && s.rewards.length) s.phase = 'reward'; }

export function rewardOptions(s) {
  const r = s.rewards[0];
  if (!r) return [];
  const opts = [];
  const wantLoot = r.what !== 'spell', wantSpell = r.what !== 'loot';
  if (r.type === 'discover') {
    if (wantLoot && s.lootDeck.length) opts.push({ kind: 'draw', deck: 'loot', label: '🎒 抽 1 件戰利品' });
    if (wantSpell && s.spellDeck.length) opts.push({ kind: 'draw', deck: 'spell', label: '📜 抽 1 張法術' });
  }
  if (wantLoot) s.lootDiscard.forEach((id) => opts.push({ kind: 'pick', deck: 'loot', id, label: `撿 ${lootById(id).icon} ${lootById(id).name}` }));
  if (wantSpell) s.spellDiscard.forEach((id) => opts.push({ kind: 'pick', deck: 'spell', id, label: `撿 ${spellById(id).icon} ${spellById(id).name}` }));
  if (r.alt) opts.push({ kind: 'alt', label: r.alt.focus ? `改為 +${r.alt.focus} 🎯` : `改為 +${r.alt.hp} ❤️` });
  opts.push({ kind: 'skip', label: opts.length ? '唔要' : '棄牌區冇嘢，算數' });
  return opts;
}

export function takeReward(s, idx) {
  if (s.phase !== 'reward') return;
  const r = s.rewards[0];
  const o = rewardOptions(s)[idx];
  if (!o) return;
  const h = activeHero(s);
  s.rewards.shift();
  if (o.kind === 'alt') {
    if (r.alt.focus) gainFocus(h, r.alt.focus);
    if (r.alt.hp) heal(h, r.alt.hp);
    log(s, `${nm(h)} ${o.label.replace('改為 ', '')}`);
  } else if (o.kind === 'draw' || o.kind === 'pick') {
    if (o.kind === 'draw') s.offer = { deck: o.deck, id: (o.deck === 'loot' ? s.lootDeck : s.spellDeck).shift() };
    else {
      const row = o.deck === 'loot' ? s.lootDiscard : s.spellDiscard;
      row.splice(row.indexOf(o.id), 1);
      s.offer = { deck: o.deck, id: o.id };
    }
    s.phase = 'equip';
    return;
  }
  s.phase = 'play';
  settle(s);
}

export const offerCard = (s) => (s.offer ? (s.offer.deck === 'loot' ? lootById(s.offer.id) : spellById(s.offer.id)) : null);
export const offerSlot = (s) => (s.offer?.deck === 'spell' ? 'spell' : offerCard(s)?.slot);

export function equipOptions(s) {
  if (!s.offer) return [];
  const h = activeHero(s);
  const slot = offerSlot(s);
  const list = h.loot[slot];
  const opts = [];
  const nameOf = (id) => (slot === 'spell' ? spellById(id) : lootById(id));
  if (slot === 'hand') {
    if (list.length < SLOT_LIMIT.hand) {
      startingItems(h).filter((it) => !it.covered).forEach((it) => opts.push({ kind: 'equip', covers: it.idx, label: `裝備（遮住 ${it.name}）` }));
    }
    list.forEach((x, i) => opts.push({ kind: 'replace', i, label: `換走 ${lootById(x.id).icon} ${lootById(x.id).name}` }));
  } else {
    if (list.length < SLOT_LIMIT[slot]) opts.push({ kind: 'equip', label: `裝備（${SLOT_NAMES[slot]}）` });
    list.forEach((id, i) => opts.push({ kind: 'replace', i, label: `換走 ${nameOf(id).icon} ${nameOf(id).name}` }));
  }
  opts.push({ kind: 'discard', label: '唔要，放入棄牌區' });
  return opts;
}

function toDiscard(s, deck, id) { (deck === 'loot' ? s.lootDiscard : s.spellDiscard).push(id); }

export function equipOffer(s, idx) {
  if (s.phase !== 'equip') return;
  const o = equipOptions(s)[idx];
  if (!o) return;
  const h = activeHero(s);
  const slot = offerSlot(s);
  const { deck, id } = s.offer;
  const card = offerCard(s);
  const speedBefore = speedOf(h);
  if (o.kind === 'discard') { toDiscard(s, deck, id); log(s, `${card.icon} ${card.name}放咗入棄牌區。`); }
  else if (o.kind === 'equip') {
    if (slot === 'hand') h.loot.hand.push({ id, covers: o.covers });
    else h.loot[slot].push(id);
    log(s, `${hdef(h).icon} ${nm(h)}裝備咗 ${card.icon} ${card.name}`);
  } else if (o.kind === 'replace') {
    const old = h.loot[slot][o.i];
    if (slot === 'hand') { toDiscard(s, 'loot', old.id); h.loot.hand[o.i] = { id, covers: old.covers }; }
    else { toDiscard(s, deck, old); h.loot[slot][o.i] = id; }
    log(s, `${hdef(h).icon} ${nm(h)}換上 ${card.icon} ${card.name}`);
  }
  if (!h.acted || h.movesLeft > 0) h.movesLeft = Math.max(0, h.movesLeft + speedOf(h) - speedBefore);
  s.offer = null;
  s.phase = 'play';
  settle(s);
}

// 免費行動：棄掉一件裝備
export function discardGear(s, slot, i) {
  const h = activeHero(s);
  if (!['play'].includes(s.phase)) return { ok: false, reason: '而家唔得' };
  const list = h.loot[slot];
  if (!list[i]) return { ok: false, reason: '冇呢件' };
  const id = slot === 'hand' ? list[i].id : list[i];
  list.splice(i, 1);
  toDiscard(s, slot === 'spell' ? 'spell' : 'loot', id);
  log(s, `${nm(h)}棄咗 ${(slot === 'spell' ? spellById(id) : lootById(id)).name}`);
  return { ok: true };
}

function discardOneLoot(s, h) {
  for (const slot of ['trinket', 'garb', 'hand']) {
    const list = h.loot[slot];
    if (list.length) {
      const x = list.pop();
      const id = slot === 'hand' ? x.id : x;
      toDiscard(s, 'loot', id);
      log(s, `🟢 ${nm(h)}嘅 ${lootById(id).name}被腐蝕咗！`);
      return;
    }
  }
}

// ── 擲骰 ─────────────────────────────
// roll = { kind, stat, target, mod, mode, dice, enemyDie, opts, ... }
function startRoll(s, r) {
  const h = activeHero(s);
  const stat = r.stat === 'any' ? bestStat(h) : r.stat;
  const baseMod = r.skipCheckMod ? 0 : checkMod(h, stat);
  const bonus = h.nextBonus || 0;
  h.nextBonus = 0;
  const sp = matSpace(s, h);
  const matMod = sp?.mod ? (sp.mod.any || 0) + (sp.mod[stat] || 0) : 0;
  const dice = Math.max(1, diceFor(h, stat) + (sp?.dice || 0));
  s.roll = { mode: 'need', ...r, stat, mod: (r.mod || 0) + baseMod + bonus + matMod, dice: rollDice(s.rng, dice), opts: {} };
  const notes = [bonus && `鴻運 +${bonus}`, matMod && `Boss 板 ${matMod > 0 ? '+' : ''}${matMod}`, sp?.dice && 'Boss 板少 1 骰'].filter(Boolean);
  if (notes.length) s.roll.bonusNote = notes.join('，');
  if (r.kind === 'attack' || (r.kind === 'cast' && r.counter)) s.roll.enemyDie = rollEnemyDie(s.rng);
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

// 擲骰時可以揀用嘅能力／裝備
export function rollOptions(s) {
  const r = s.roll;
  if (!r) return [];
  const h = activeHero(s);
  const out = [];
  const atk = r.kind === 'attack';
  if (atk && hasPassive(h, 'rage')) out.push({ key: 'rage', label: '😤 戰怒 +2（3 🎯）', on: !!r.opts.rage, cost: 3 });
  if (atk && r.attackType === 'melee' && hasPassive(h, 'stance')) out.push({ key: 'stance', label: '🪨 磐石架勢 防禦 +2（2 🎯）', on: !!r.opts.stance, cost: 2 });
  if (atk && r.swing) out.push({ key: 'swing', label: '⚔️ 雄鷹長劍 +1（2 🎯）', on: !!r.opts.swing, cost: 2 });
  if (atk && hasReroll(h) && !r.opts.rerolled) out.push({ key: 'reroll', label: '🔰 重擲最細一粒', on: false, cost: 0 });
  if (r.kind === 'cast' && hasPassive(h, 'blessing')) out.push({ key: 'blessing', label: '🙏 神恩：成功時多用 2 🎯 醫 3 格內最傷嗰個 +4', on: !!r.opts.blessing, cost: 0 });
  return out.map((o) => ({ ...o, ok: o.on || h.focus >= o.cost }));
}

export function toggleRollOption(s, k) {
  const r = s.roll;
  const h = activeHero(s);
  const o = rollOptions(s).find((x) => x.key === k);
  if (!o || !o.ok) return;
  if (k === 'reroll') {
    const idx = r.dice.reduce((best, v, i) => (v > 2 && (best < 0 || v < r.dice[best]) ? i : best), -1);
    const i = idx < 0 ? r.dice.indexOf(Math.min(...r.dice)) : idx;
    r.dice[i] = s.rng.d6();
    r.opts.rerolled = true;
    return;
  }
  const on = !r.opts[k];
  r.opts[k] = on;
  if (o.cost) h.focus += on ? -o.cost : o.cost;
  if (k === 'rage') r.mod += on ? 2 : -2;
  if (k === 'swing') r.mod += on ? 1 : -1;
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
    case 'cast': resolveCast(s, r, p, tag); break;
    case 'evade':
      if (p.pass) log(s, `${card.icon} ${tag}，避開咗。`);
      else { log(s, `${card.icon} ${tag}，中招！`); damageHero(s, h, card.trap.dmg); }
      break;
    case 'bunks':
      if (p.pass) { log(s, `🛏️ ${tag}，靜靜雞攞咗嘢。`); reward(s, 'pickup', 'loot'); }
      else { log(s, `🛏️ ${tag}，吵醒咗佢哋！`); addGoblin(s, h.x, h.y); stopHere(h); }
      break;
    case 'disarm':
      if (p.pass) { cell.disarmed = true; log(s, `🔧 ${tag}，拆咗${card.name}！`); reward(s, 'discover'); }
      else log(s, `🔧 ${tag}，拆唔到。`);
      break;
    case 'search': resolveSearch(s, h, card, p.pass, tag); break;
    case 'armory':
      if (p.pass) { log(s, `🗡️ ${tag}，搵到件好嘢。`); reward(s, 'pickup', 'loot'); }
      else { log(s, `🗡️ ${tag}，觸發咗機關…`); moveTorchDown(s); }
      break;
    case 'feast':
      if (p.pass && h.focus >= 3) { h.focus -= 3; h.hp = hdef(h).maxHp; log(s, `🍖 ${tag}，食飽咗，生命回滿。`); }
      else { log(s, `🍖 ${tag}，食錯嘢…`); damageHero(s, h, 2); }
      break;
  }
  settle(s);
}

function resolveSearch(s, h, card, pass, tag) {
  const eff = card.search.effect;
  if (eff === 'altar') {
    if (pass && h.focus >= 4) { h.focus -= 4; log(s, `🕯️ ${tag}，祭壇亮起。`); raiseTorch(s, 2); }
    else log(s, `🕯️ ${tag}，冇反應。`);
  } else if (eff === 'loot') {
    if (pass) { log(s, `${card.icon} ${tag}，可以喺棄牌區撿嘢。`); reward(s, 'pickup'); } else log(s, `${card.icon} ${tag}，乜都冇。`);
  } else if (eff === 'graveyard') {
    if (pass) { log(s, `🪦 ${tag}，墓碑下面有嘢。`); raiseTorch(s, 1); reward(s, 'pickup', 'loot'); } else log(s, `🪦 ${tag}，乜都冇。`);
  } else if (eff === 'cauldron') {
    if (pass) { gainFocus(h, 2); log(s, `🧪 ${tag}，+2 🎯`); reward(s, 'discover', 'spell'); }
    else { log(s, `🧪 ${tag}，鍋爆咗！`); moveTorchDown(s); }
  }
}

// ── 傷害同反擊 ───────────────────────
function hurtEnemy(s, e, n, h) {
  if (!s.enemies.includes(e) || n <= 0) return;
  if (e.kind === 'boss') { damageBoss(s, n); return; }
  e.hp -= n;
  log(s, `${enemyDef(e).icon} ${enemyDef(e).name} −${n}`);
  if (e.hp <= 0) killEnemy(s, e, h);
}

// type：melee 近戰／ranged 遠程／spell 法術（法術同遠程用同一個反擊修正值）
function counterAttack(s, h, e, type, face, extraDef = 0) {
  if (!s.enemies.includes(e) || ended(s)) return;
  if (type !== 'melee' && !inSight(s, h, e)) return;
  if (type === 'melee' && nodeOf(e) !== nodeOf(h)) return;
  const d = enemyDef(e);
  if (face === 'torch') {
    log(s, `🎲 敵人骰 🔥：${d.name}撲空，火把跌一格`);
    if (s.act === 2) bossTorch(s);
    moveTorchDown(s);
    return;
  }
  if (e.kind === 'boss') {
    const c = d.counter[type];
    if (c.focus) { h.focus = Math.max(0, h.focus - c.focus); log(s, `🎲 ${d.name}反擊：${nm(h)} −${c.focus} 🎯`); return; }
  }
  const mod = e.kind === 'goblin' ? goblinCount(s) : e.kind === 'boss' ? d.counter[type].mod : type === 'melee' ? d.melee : d.ranged;
  const def = defenseOf(h, type) + extraDef;
  const total = face === 'shield' ? def + mod : face + mod;
  const dmg = Math.max(0, total - def);
  log(s, `🎲 ${d.name}反擊：${face === 'shield' ? '🛡️' : face} +${mod} = ${total}，防禦 ${def}`);
  if (dmg > 0) damageHero(s, h, dmg); else log(s, '擋住咗反擊。');
}

const enemyDefense = (e, type) => {
  const d = enemyDef(e);
  if (e.kind !== 'minion') return d.def;
  return d.def + (type === 'melee' ? d.meleeDef : d.rangedDef);
};

function resolveAttack(s, r, p) {
  const h = activeHero(s);
  const targets = r.targetIds.map((id) => s.enemies.find((x) => x.id === id)).filter(Boolean);
  for (const e of targets) {
    const def = enemyDefense(e, r.attackType);
    const dmg = Math.max(0, p.total - def);
    if (dmg > 0) { log(s, `⚔️ ${p.total} vs 防禦 ${def}`); hurtEnemy(s, e, dmg, h); }
    else log(s, `⚔️ ${p.total} vs ${enemyDef(e).name} 防禦 ${def}，打唔入。`);
  }
  const f = onAttackFocus(h, r.attackType);
  if (f) { gainFocus(h, f); log(s, `+${f} 🎯`); }
  if (r.attackType === 'melee' && setBonus(h).meleeHeal) heal(h, setBonus(h).meleeHeal);
  // 多個目標時由反擊力最強嗰隻反擊
  const alive = targets.filter((e) => s.enemies.includes(e));
  alive.sort((a, b) => (enemyDef(b).melee || 0) - (enemyDef(a).melee || 0) || b.hp - a.hp);
  if (alive[0]) counterAttack(s, h, alive[0], r.attackType, r.enemyDie, r.opts.stance ? 2 : 0);
}

function killEnemy(s, e, h) {
  const d = enemyDef(e);
  s.enemies = s.enemies.filter((x) => x !== e);
  log(s, `☠️ 打低咗 ${d.icon} ${d.name}！`);
  if (e.kind === 'goblin') {
    s.goblinDiscard.push(e.card);
    if (d.reward === 'loot') reward(s, 'discover');
    else if (d.reward === 'focus5') reward(s, 'discover', 'loot', { focus: 5 });
    else if (d.reward === 'hp3') reward(s, 'discover', 'loot', { hp: 3 });
    else if (d.reward === 'lootReveal') {
      reward(s, 'discover', 'loot');
      const f = frontierCells(s);
      if (f.length) { const c = f[s.rng.int(f.length)]; revealAt(s, c.x, c.y); }
    }
  } else {
    s.minionsKilled++;
    raiseTorch(s, MINION_TORCH_REFILL);
    reward(s, 'discover'); reward(s, 'discover');
    if (s.minionsKilled === s.heroes.length) log(s, '🐉 所有守衛都倒下！去巢穴門入巢穴。');
  }
  void h;
}

// ── 英雄行動（每回合一個，做咗就唔可以再行） ─────
const heroicFree = (s, h) => s.phase === 'play' && !h.acted && !h.unconscious;
const otherHeroHere = (s, h) => roomHeroes(s, h).some((o) => o !== h && !o.unconscious);
const roomBlocked = (s, h) => roomEnemies(s, h).length > 0 && !otherHeroHere(s, h);
function spendHeroic(h) { h.acted = true; h.movesLeft = 0; }

// 所有「攻擊方式 × 目標」組合
export function attackChoices(s, onlyType = null) {
  const h = activeHero(s);
  const out = [];
  for (const o of attackOptions(h)) {
    if (onlyType && o.type !== onlyType) continue;
    if (o.allNear) {
      const ts = enemiesWithin(s, h, 1);
      if (ts.length) out.push({ key: `${o.key}`, opt: o, targetIds: ts.map((e) => e.id), label: `${o.name}：1 格內 ${ts.length} 個目標（3 🎯）`, ok: h.focus >= 3 });
      continue;
    }
    const ts = o.type === 'melee' ? roomEnemies(s, h) : rangedTargets(s, h, o.range);
    for (const e of ts) {
      const d = enemyDef(e);
      out.push({ key: `${o.key}>${e.id}`, opt: o, targetIds: [e.id], ok: true,
        label: `${o.name}${o.type === 'ranged' ? '（遠程）' : ''} → ${d.icon} ${d.name}（防 ${enemyDefense(e, o.type)}${e.kind !== 'goblin' ? `，❤️${e.hp}` : ''}）` });
    }
  }
  return out;
}

export const canAttack = (s) => heroicFree(s, activeHero(s)) && attackChoices(s).some((c) => c.ok);

export function startAttack(s, choiceKey) {
  const h = activeHero(s);
  const pending = s.phase === 'attackPick' ? s.pendingAttack : null;
  if (!pending && !heroicFree(s, h)) return { ok: false, reason: '今回合已經行動咗' };
  const choices = attackChoices(s, pending?.type);
  const c = choices.find((x) => x.key === choiceKey) || (choiceKey ? null : choices[0]);
  if (!c || !c.ok) return { ok: false, reason: '揀唔到呢個攻擊' };
  if (!pending) spendHeroic(h);
  if (c.opt.cost) h.focus -= c.opt.cost;
  const first = s.enemies.find((e) => e.id === c.targetIds[0]);
  s.pendingAttack = null;
  s.phase = 'play';
  startRoll(s, {
    kind: 'attack', stat: c.opt.stat, mod: c.opt.mod + (pending?.bonus || 0), skipCheckMod: true, mode: 'max',
    attackType: c.opt.type, targetIds: c.targetIds, swing: c.opt.swing,
    target: enemyDefense(first, c.opt.type),
    label: `${c.opt.name}攻擊${c.targetIds.length > 1 ? `（${c.targetIds.length} 個目標）` : ` ${enemyDef(first).icon} ${enemyDef(first).name}`}${pending ? `（+${pending.bonus}）` : ''}`,
  });
  return { ok: true };
}

export function cancelAttackPick(s) {
  if (s.phase !== 'attackPick') return;
  log(s, '放棄咗嗰次攻擊。');
  s.pendingAttack = null;
  s.phase = 'play';
  settle(s);
}

// ── 施法（法術同英雄施法能力） ─────
export function castChoices(s) {
  const h = activeHero(s);
  if (!heroicFree(s, h)) return [];
  return castables(h).map((c) => {
    const e = c.effect;
    let targets = null, reason = null;
    const short = h.focus < c.cost; // 原作：專注唔夠都可以施，賭擲骰嘅冇用骰俾返專注
    if (e.kind === 'dmg' || e.kind === 'rain') {
      targets = enemiesWithin(s, h, e.kind === 'rain' ? 3 : e.range);
      if (!targets.length) reason = '射程內冇敵人';
    } else if (e.kind === 'aoe') {
      if (!enemiesWithin(s, h, e.range).length) reason = '射程內冇敵人';
    } else if (e.kind === 'weapon') {
      if (!attackChoices(s, e.type).length) reason = e.type === 'melee' ? '同房冇敵人' : '直線射程內冇敵人';
    } else if (e.kind === 'peek') {
      if (!frontierCells(s).length || !s.deck.length) reason = '冇房可以揭';
    }
    return { ...c, key: `${c.source}:${c.id}`, targets, ok: !reason, reason, short };
  });
}

export function startCast(s, castKey, targetId) {
  const h = activeHero(s);
  const c = castChoices(s).find((x) => x.key === castKey);
  if (!c || !c.ok) return { ok: false, reason: c?.reason || '施唔到' };
  let targetIds = [];
  if (c.targets) {
    const first = c.targets.find((e) => e.id === targetId) || c.targets[0];
    targetIds = [first.id];
    if (c.effect.targets === 2) {
      const m = graphBfs(s, nodeOf(h));
      const second = c.targets.filter((e) => e !== first).sort((a, b) => m.get(nodeOf(a)).d - m.get(nodeOf(b)).d)[0];
      if (second) targetIds.push(second.id);
    }
  }
  spendHeroic(h);
  const counter = targetIds.some((id) => inSight(s, h, s.enemies.find((e) => e.id === id))) || c.effect.kind === 'aoe' || c.effect.kind === 'rain';
  startRoll(s, { kind: 'cast', stat: c.stat, target: c.target, cast: c, targetIds, counter, label: `${c.icon} ${c.name}`, failText: c.fail === 'torch' ? '火把 −1' : c.fail === 'goblin' ? '生 1 隻 goblin' : '' });
  return { ok: true };
}

function resolveCast(s, r, p, tag) {
  const h = activeHero(s);
  const c = r.cast;
  const extra = r.opts.blessing ? 2 : 0;
  if (!p.pass || h.focus < c.cost) {
    log(s, `${c.icon} ${tag}，${p.pass ? `專注唔夠 ${c.cost}，` : ''}施法失敗。`);
    if (c.fail === 'torch') moveTorchDown(s);
    if (c.fail === 'goblin') addGoblin(s);
    return;
  }
  h.focus -= c.cost;
  log(s, `${c.icon} ${tag}，${c.name}成功！（−${c.cost} 🎯）`);
  const cf = setBonus(h).castFocus;
  if (cf) { gainFocus(h, cf); log(s, `火鳥套裝 +${cf} 🎯`); }
  if (extra && h.focus >= 2) {
    const hurt = heroesWithinOf(s, h, 3).sort((a, b) => (a.hp - hdef(a).maxHp) - (b.hp - hdef(b).maxHp))[0];
    if (hurt) { h.focus -= 2; heal(hurt, 4); log(s, `🙏 神恩：${nm(hurt)} +4 ❤️`); }
  }
  const e = c.effect;
  const ring = spellDmgBonus(h);
  const targets = r.targetIds.map((id) => s.enemies.find((x) => x.id === id)).filter(Boolean);
  let hit = [];
  if (e.kind === 'dmg') {
    targets.forEach((t, i) => hurtEnemy(s, t, e.n + (i === 0 ? ring : 0), h));
    hit = targets;
  } else if (e.kind === 'aoe') {
    hit = enemiesWithin(s, h, e.range);
    hit.forEach((t, i) => hurtEnemy(s, t, e.n + (i === 0 ? ring : 0), h));
  } else if (e.kind === 'rain') {
    const near = enemiesWithin(s, h, 1);
    near.forEach((t) => hurtEnemy(s, t, 1, h));
    if (targets[0]) hurtEnemy(s, targets[0], 2 + ring, h);
    hit = [...near, ...targets];
  } else if (e.kind === 'healAll') {
    for (const o of heroesWithinOf(s, h, e.range)) {
      if (e.full) { o.hp = hdef(o).maxHp; o.unconscious = false; }
      if (e.hp) heal(o, e.hp);
      if (e.focus) gainFocus(o, e.focus);
    }
    log(s, '英雄回復咗。');
    if (e.goblin) addGoblin(s);
  } else if (e.kind === 'weapon') {
    s.pendingAttack = { type: e.type, bonus: e.bonus };
    s.phase = 'attackPick';
  } else if (e.kind === 'extra') {
    h.acted = false; h.nextBonus = e.bonus;
    log(s, `可以多做一個行動，下次檢定 +${e.bonus}`);
  } else if (e.kind === 'peek') {
    s.targeting = { kind: 'peek' }; s.phase = 'targeting';
  } else if (e.kind === 'charge') {
    s.targeting = { kind: 'charge', n: e.n, ignore: !!e.ignore }; s.phase = 'targeting';
  } else if (e.kind === 'invis') {
    h.stealth = true; h.blocked = false; h.movesLeft = speedOf(h); h.acted = false;
    log(s, '👻 隱身：可以無視敵人再行，仲可以多做一個行動');
  }
  // 法術反擊：仲生存、望到你嘅目標之中，揀一隻反擊
  const alive = hit.filter((t) => s.enemies.includes(t) && inSight(s, h, t));
  if (alive[0] && r.enemyDie !== undefined) counterAttack(s, h, alive[0], 'spell', r.enemyDie);
}

// ── 搜索、拆陷阱、休息 ─────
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
  log(s, `💤 ${nm(h)}休息：+3 ❤️ +5 🎯`);
  return { ok: true };
}

// ── 房間免費功能（每間房每個英雄每回合一次） ─────
const canFreeNow = (s, h) => s.phase === 'play' && !h.unconscious && !h.freeLocked;

export function freeAction(s) {
  const h = activeHero(s);
  const card = cardAt(s, h.x, h.y);
  if (!card?.free) return null;
  const info = FREE_INFO[card.free];
  const roomKey = `${h.x},${h.y}`;
  let reason = null;
  if (!canFreeNow(s, h)) reason = '而家唔可以用免費行動';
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
    case 'armory': startRoll(s, { kind: 'armory', stat: 'any', target: 7, label: '翻兵器庫', failText: '火把 −1' }); break;
    case 'feast': startRoll(s, { kind: 'feast', stat: 'int', target: 4, label: '赴宴', failText: '−2 ❤️' }); break;
    case 'library': h.focus -= 4; log(s, '📚 用 4 🎯 讀書。'); reward(s, 'discover', 'spell'); break;
    case 'portal': s.targeting = { kind: 'teleport', cost: 2 }; s.phase = 'targeting'; break;
    case 'pulley': s.targeting = { kind: 'pulley' }; s.phase = 'targeting'; break;
    case 'well': log(s, '🪣 飲咗井水，生命回滿，但時間過咗。'); h.hp = hdef(h).maxHp; moveTorchDown(s); break;
  }
  settle(s);
  return { ok: true };
}

// ── 英雄同裝備嘅免費能力 ─────
export function freeAbilities(s) {
  const h = activeHero(s);
  const out = [];
  const can = canFreeNow(s, h);
  for (const id of hdef(h).free) {
    const a = FREE_ABILITIES[id];
    let reason = !can ? '而家唔得' : h.focus < a.cost ? `要 ${a.cost} 🎯` : null;
    if (!reason && id === 'sprint' && h.usedAbility.includes('sprint')) reason = '今回合用過';
    if (!reason && id === 'lockpick') { const c = cellAt(s, h.x, h.y); if (h.mat || !cardById(c.card).trap || c.disarmed) reason = '呢度冇陷阱'; }
    if (!reason && id === 'bash' && !roomEnemies(s, h).some((e) => e.kind === 'goblin')) reason = '同房冇 goblin';
    if (!reason && id === 'stealth' && h.stealth) reason = '已經潛行緊';
    if (!reason && id === 'research' && !s.spellDeck.length && !s.spellDiscard.length) reason = '冇法術剩';
    out.push({ id, ...a, ok: !reason, reason });
  }
  if (s.act === 2 && boss(s)) {
    const reason = !can ? '而家唔得' : h.focus < 2 ? '要 2 🎯' : nodeOf(boss(s)) === nodeOf(h) ? 'Boss 已經喺度' : null;
    out.push({ id: 'taunt', name: '挑釁', icon: '😠', text: '2 🎯：Boss 向你行，之後只追你', ok: !reason, reason });
  }
  for (const g of gear(h)) {
    if (g.free === 'horn') {
      const reason = !can ? '而家唔得' : h.focus < 2 ? '要 2 🎯' : !enemiesWithin(s, h, 4).length ? '4 格內冇敵人' : null;
      out.push({ id: 'horn', name: '號角', icon: '📯', text: g.text, ok: !reason, reason });
    }
    if (g.free === 'robe') {
      const reason = !can ? '而家唔得' : h.focus < 2 ? '要 2 🎯' : h.blocked && !hasStealth(h) ? '被敵人纏住' : null;
      out.push({ id: 'robe', name: '法袍傳送', icon: '👘', text: g.text, ok: !reason, reason });
    }
  }
  return out;
}

export function useAbility(s, id) {
  const a = freeAbilities(s).find((x) => x.id === id);
  if (!a || !a.ok) return { ok: false, reason: a?.reason || '用唔到' };
  const h = activeHero(s);
  switch (id) {
    case 'research': h.focus -= 4; log(s, `📖 ${nm(h)}研究法術。`); reward(s, 'discover', 'spell'); break;
    case 'sprint': h.focus -= 1; h.sprint = 1; h.movesLeft += 1; h.usedAbility.push('sprint'); log(s, '💨 衝刺：速度 +1'); break;
    case 'lockpick': {
      h.focus -= 2;
      cellAt(s, h.x, h.y).disarmed = true;
      log(s, '🗝️ 開鎖：陷阱拆咗！');
      reward(s, 'discover');
      break;
    }
    case 'bash': {
      h.focus -= 5;
      const g = roomEnemies(s, h).find((e) => e.kind === 'goblin');
      log(s, '🛡️ 盾擊！');
      killEnemy(s, g, h);
      break;
    }
    case 'stealth': h.focus -= 2; h.stealth = true; h.blocked = false; log(s, '🐾 潛行：今回合移動唔會被擋'); break;
    case 'heal': s.targeting = { kind: 'heal' }; s.phase = 'targeting'; break;
    case 'horn': s.targeting = { kind: 'hornPick' }; s.phase = 'targeting'; break;
    case 'robe': s.targeting = { kind: 'teleport', cost: 2 }; s.phase = 'targeting'; break;
    case 'taunt': taunt(s, h); break;
  }
  settle(s);
  return { ok: true };
}

// ── 揀格（傳送、機關、法術、號角…） ─────
export function targetCells(s) {
  const t = s.targeting;
  if (!t) return [];
  const h = activeHero(s);
  const out = [];
  if (t.kind === 'peek') return frontierCells(s);
  const m = graphBfs(s, nodeOf(h));
  for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
    if (!s.grid[y][x]) continue;
    const here = !h.mat && x === h.x && y === h.y;
    const d = m.get(key(x, y))?.d ?? 99;
    if (t.kind === 'teleport' && !here) out.push({ x, y });
    if (t.kind === 'pulley' && enemiesAt(s, x, y).some((e) => e.kind === 'goblin')) out.push({ x, y });
    if (t.kind === 'heal' && d <= 1 && heroesAt(s, x, y).length) out.push({ x, y });
    if (t.kind === 'hornPick' && d <= 4 && enemiesAt(s, x, y).length) out.push({ x, y });
    if (t.kind === 'hornMove') { const em = graphBfs(s, t.from).get(key(x, y))?.d ?? 99; if (em >= 1 && em <= 2) out.push({ x, y }); }
    if (t.kind === 'charge' && !here && chargeReach(s, h, t.ignore).has(key(x, y))) out.push({ x, y });
  }
  return out;
}

// 衝鋒可以去到嘅格：普通移動入到有敵人嘅房就要停，影步就無視
function chargeReach(s, h, ignore) {
  const steps = speedOf(h);
  const seen = new Map([[key(h.x, h.y), 0]]);
  const q = [[h.x, h.y]];
  while (q.length) {
    const [x, y] = q.shift();
    const d = seen.get(key(x, y));
    if (d >= steps) continue;
    if (!ignore && d > 0 && enemiesAt(s, x, y).length) continue;
    for (const dir of DIRS) {
      const nx = x + dir.dx, ny = y + dir.dy;
      if (seen.has(key(nx, ny)) || !connected(s.grid, x, y, nx, ny)) continue;
      seen.set(key(nx, ny), d + 1);
      q.push([nx, ny]);
    }
  }
  return seen;
}

export function chooseTarget(s, x, y) {
  const t = s.targeting;
  if (!t || !targetCells(s).some((c) => c.x === x && c.y === y)) return { ok: false, reason: '揀唔到呢格' };
  const h = activeHero(s);
  s.targeting = null;
  s.phase = 'play';
  if (t.kind === 'teleport') {
    h.focus -= t.cost; h.x = x; h.y = y; h.mat = false; h.space = null;
    log(s, `🔮 ${nm(h)}傳送咗。`);
    if (enemiesAt(s, x, y).length) stopHere(h);
  } else if (t.kind === 'pulley') {
    h.focus -= 4;
    log(s, '⛓️ 機關落下！');
    killEnemy(s, enemiesAt(s, x, y).find((e) => e.kind === 'goblin'), h);
  } else if (t.kind === 'heal') {
    h.focus -= 2;
    const o = heroesAt(s, x, y).sort((a, b) => (a.hp - hdef(a).maxHp) - (b.hp - hdef(b).maxHp))[0];
    heal(o, 2);
    log(s, `🤲 癒手：${nm(o)} +2 ❤️`);
  } else if (t.kind === 'hornPick') {
    const e = enemiesAt(s, x, y)[0];
    s.targeting = { kind: 'hornMove', enemyId: e.id, from: key(x, y) };
    s.phase = 'targeting';
    return { ok: true };
  } else if (t.kind === 'hornMove') {
    h.focus -= 2;
    const e = s.enemies.find((q) => q.id === t.enemyId);
    moveEnemyTo(e, key(x, y));
    log(s, `📯 號角響起，${enemyDef(e).name}被趕走。`);
  } else if (t.kind === 'peek') {
    revealAt(s, x, y);
    if (!ended(s)) { s.choice = { kind: 'peek' }; s.phase = 'choice'; }
    return { ok: true };
  } else if (t.kind === 'charge') {
    h.x = x; h.y = y; h.mat = false; h.space = null;
    log(s, `💥 ${nm(h)}衝到目標！`);
    enemiesAt(s, x, y).forEach((e) => hurtEnemy(s, e, t.n, h));
  }
  settle(s);
  return { ok: true };
}

export function cancelTargeting(s) {
  if (s.phase !== 'targeting') return;
  const h = activeHero(s);
  const t = s.targeting;
  // 法術帶出嚟嘅揀格唔可以取消（已經成功咗）；揀唔到就當放棄
  if (['peek', 'charge'].includes(t.kind)) log(s, '放棄咗法術效果。');
  if (t.kind === 'teleport' || t.kind === 'pulley') h.usedFree = h.usedFree.filter((k) => k !== `${h.x},${h.y}`);
  s.targeting = null;
  s.phase = 'play';
  settle(s);
}

export function makeChoice(s, which) {
  if (s.phase !== 'choice') return;
  const h = activeHero(s);
  if (which === 'move') { h.movesLeft = speedOf(h); log(s, '👁️ 可以再行一次'); }
  else { h.acted = false; log(s, '👁️ 可以多做一個行動'); }
  s.choice = null;
  s.phase = 'play';
  settle(s);
}

// ── 巢穴同 Boss 戰（Act 2） ─────
export const boss = (s) => s.enemies.find((e) => e.kind === 'boss') || null;
export const bossDef = (s) => (boss(s) ? bossById(boss(s).card) : null);
export function matSpace(s, h) { return h.mat && bossDef(s) ? bossDef(s).spaces[h.space] : null; }
export const entranceIdx = (s) => bossDef(s).spaces.findIndex((sp) => sp.entrance);

export function canEnterLair(s) {
  const h = activeHero(s);
  return s.phase === 'play' && !h.unconscious && !h.mat && !!s.lairDoor && h.x === s.lairDoor.x && h.y === s.lairDoor.y &&
    s.minionsKilled >= s.heroes.length && h.movesLeft >= 1 &&
    !(s.lairOpen && s.heroes.some((o) => o.mat && o.space === entranceIdx(s)));
}

// 免費行動：由巢穴門行上 Boss 板嘅入口格（用 1 點速度）。第一個入去就開始 Act 2
export function enterLair(s) {
  if (!canEnterLair(s)) return { ok: false, reason: '要企喺巢穴門、殺晒所有 minion、有 1 步，而且入口格冇人' };
  const h = activeHero(s);
  if (!s.lairOpen) startAct2(s);
  h.mat = true; h.space = entranceIdx(s); h.movesLeft--;
  log(s, `🏰 ${nm(h)}踏上 Boss 板。`);
  enterSpace(s, h);
  settle(s);
  return { ok: true };
}

function startAct2(s) {
  s.act = 2;
  s.lairOpen = true;
  const b = BOSSES[s.rng.int(BOSSES.length)];
  s.enemies.push({ id: 'boss', kind: 'boss', card: b.id, x: s.lairDoor.x, y: s.lairDoor.y, mat: true, hp: BOSS_HP_START * s.heroes.length });
  s.bossMarkers = s.heroes.map(() => BOSS_HP_START);
  s.coveredAltars = [];
  s.altarMarkers = [{ x: CENTER, y: CENTER }, ...s.minionRooms];
  s.torch = TORCH_START[s.heroes.length];
  log(s, `🔥 Act 2！${b.icon} ${b.name}醒咗！火把翻轉，重新由 ${torchLeft(s)} 格開始。`);
}

// 喺 Boss 板上移去隔籬格（用 1 點速度；一格只可以企一個英雄）
export function matMoveOptions(s) {
  const h = activeHero(s);
  if (s.phase !== 'play' || !h.mat || h.movesLeft <= 0) return [];
  return [h.space - 1, h.space + 1].filter((i) => i >= 0 && i < 6 && !s.heroes.some((o) => o.mat && o.space === i));
}

export function moveOnMat(s, i) {
  if (!matMoveOptions(s).includes(i)) return { ok: false, reason: '去唔到嗰格' };
  const h = activeHero(s);
  h.space = i; h.movesLeft--;
  enterSpace(s, h);
  settle(s);
  return { ok: true };
}

export const canLeaveMat = (s) => { const h = activeHero(s); return s.phase === 'play' && h.mat && h.space === entranceIdx(s) && h.movesLeft > 0; };

export function leaveMat(s) {
  if (!canLeaveMat(s)) return { ok: false, reason: '要企喺入口格先離開得' };
  const h = activeHero(s);
  h.mat = false; h.space = null; h.x = s.lairDoor.x; h.y = s.lairDoor.y; h.movesLeft--;
  log(s, `${nm(h)}離開 Boss 板。`);
  afterEnter(s, h);
  return { ok: true };
}

function enterSpace(s, h) {
  const sp = matSpace(s, h);
  if (!sp) return;
  if (sp.hp) damageHero(s, h, sp.hp);
  if (sp.loseFocus) { h.focus = Math.max(0, h.focus - sp.loseFocus); log(s, `${nm(h)} −${sp.loseFocus} 🎯`); }
  if (sp.focus) { gainFocus(h, sp.focus); log(s, `${nm(h)} +${sp.focus} 🎯`); }
  if (sp.healFull) { h.hp = hdef(h).maxHp; h.focus = hdef(h).maxFocus; log(s, `${nm(h)}生命同專注回滿`); }
  if (sp.moveAgain) { h.movesLeft = speedOf(h); log(s, `${nm(h)}可以再行`); }
  if (sp.goblin) addGoblin(s);
}

// 血量標記：唔可以落到或者穿過未遮嘅祭壇格
const markerFloor = (s, v) => {
  const below = bossDef(s).altars.filter((a) => a < v && !s.coveredAltars.includes(a));
  return below.length ? Math.max(...below) + 1 : 0;
};

function syncBossHp(s) { const b = boss(s); if (b) b.hp = s.bossMarkers.reduce((a, c) => a + c, 0); }

function damageBoss(s, n) {
  let dealt = 0;
  for (let i = 0; i < n; i++) {
    const order = s.bossMarkers.map((v, idx) => ({ v, idx })).filter((m) => m.v > markerFloor(s, m.v)).sort((a, b) => b.v - a.v);
    if (!order.length) break;
    s.bossMarkers[order[0].idx]--;
    dealt++;
  }
  syncBossHp(s);
  const d = bossDef(s);
  if (dealt) log(s, `${d.icon} ${d.name} −${dealt}（血條 ${s.bossMarkers.join('、')}）`);
  if (dealt < n) log(s, `🕯️ 有祭壇擋住，${n - dealt} 點傷害冇效。`);
  if (s.bossMarkers.every((v) => v === 0)) {
    s.phase = 'won';
    s.roll = null; s.targeting = null;
    log(s, `🏆 打低咗 ${d.name}！第 ${s.turn} 輪，火把剩 ${torchLeft(s)} 格。`);
  }
}

function healBoss(s, n) {
  const alive = s.bossMarkers.map((v, idx) => ({ v, idx })).filter((m) => m.v > 0).sort((a, b) => a.v - b.v);
  if (!alive.length) return;
  s.bossMarkers[alive[0].idx] = Math.min(BOSS_HP_START, alive[0].v + n);
  syncBossHp(s);
  log(s, `${bossDef(s).icon} ${bossDef(s).name}回咗 ${n} 血（${s.bossMarkers.join('、')}）`);
}

// Boss 行過有祭壇標記嘅房：將標記放去血條最高嗰個未遮嘅祭壇格
function bossVisit(s, nodes) {
  for (const n of nodes) {
    if (n === MAT) continue;
    const i = s.altarMarkers.findIndex((a) => key(a.x, a.y) === n);
    if (i < 0) continue;
    const free = bossDef(s).altars.filter((a) => !s.coveredAltars.includes(a));
    s.altarMarkers.splice(i, 1);
    if (free.length) { const a = Math.max(...free); s.coveredAltars.push(a); log(s, `🕯️ ${bossDef(s).name}拎走祭壇標記，血條第 ${a} 格嘅祭壇遮住咗！`); }
  }
}

function moveBoss(s, steps) {
  const b = boss(s);
  const d = bossDef(s);
  if (b.mat && s.heroes.some((h) => h.mat && !h.unconscious) && !s.bossChase) return;
  const chase = s.heroes.find((h) => h.id === s.bossChase && !h.unconscious) || null;
  const visited = moveToward(s, b, steps, chase);
  if (visited.length) log(s, `${d.icon} ${d.name}移動咗 ${visited.length} 步`);
  bossVisit(s, visited);
}

// 原作 FAQ：Boss（或者板上嘅 goblin）喺巢穴入面攻擊，只會打中 Boss 板上嘅英雄
function bossTargets(s, e, range) {
  return e.mat ? s.heroes.filter((h) => h.mat) : heroesWithin(s, e, range);
}

function bossAction(s) {
  const b = boss(s);
  if (!b || ended(s)) return;
  const d = bossDef(s);
  const a = d.action;
  log(s, `${d.icon} ${d.name}行動！`);
  if (a.goblin) addGoblin(s);
  if (a.heal) healBoss(s, a.heal);
  if (a.move) moveBoss(s, a.move);
  if (a.range !== undefined && a.hp) bossTargets(s, b, a.range).forEach((h) => damageHero(s, h, a.hp, a.focus || 0));
}

function bossTorch(s) {
  const b = boss(s);
  if (!b) return;
  const d = bossDef(s);
  const t = d.torch;
  log(s, `${d.icon} ${d.name}嘅火把效果：${d.torchText}`);
  if (t.goblinBlast) s.enemies.filter((e) => e.kind === 'goblin').forEach((g) => bossTargets(s, g, 2).forEach((h) => damageHero(s, h, 1)));
  if (t.range !== undefined) {
    for (const h of bossTargets(s, b, t.range)) {
      if (t.hp) damageHero(s, h, t.hp);
      if (t.focus) {
        if (t.spellDiscard && h.focus < t.focus && h.loot.spell.length) { const id = h.loot.spell.pop(); s.spellDiscard.push(id); log(s, `${nm(h)}專注唔夠，棄咗 ${spellById(id).name}`); }
        h.focus = Math.max(0, h.focus - t.focus);
      }
    }
  }
  if (t.returnMat) { b.mat = true; b.x = s.lairDoor.x; b.y = s.lairDoor.y; }
  if (t.heal) healBoss(s, t.heal);
}

// 挑釁（免費行動）：2 專注，Boss 向你行「速度」咁多步，之後只追你
function taunt(s, h) {
  h.focus -= 2;
  s.bossChase = h.id;
  log(s, `😠 ${nm(h)}挑釁 ${bossDef(s).name}！`);
  const b = boss(s);
  const visited = moveToward(s, b, bossDef(s).speed, h);
  bossVisit(s, visited);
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
    heal(h, 3); gainFocus(h, 5);
    h.acted = true; h.freeLocked = true;
    log(s, `💤 ${nm(h)}醒返（+3 ❤️ +5 🎯），今回合只可以移動。`);
  }
  log(s, `▶ 輪到 ${hdef(h).icon} ${nm(h)}。火把剩 ${torchLeft(s)} 格。`);
}

export function reachableCells(s) {
  if (s.phase !== 'play') return [];
  const h = activeHero(s);
  return DIRS.map((d) => ({ x: h.x + d.dx, y: h.y + d.dy }))
    .map((c) => ({ ...c, ...checkMove(s, c.x, c.y) }))
    .filter((c) => c.ok);
}
