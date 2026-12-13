// 英雄嘅即時數值：基本數值 + 裝備 + 套裝獎勵
import { heroDef } from './data/heroes.js';
import { lootById, SETS } from './data/loot.js';
import { spellById } from './data/spells.js';

export const hdef = (h) => heroDef(h.id);

// 已裝備嘅戰利品（唔包法術）
export const gear = (h) => [...h.loot.hand.map((x) => x.id), ...h.loot.garb, ...h.loot.trinket].map(lootById);

export function setBonus(h) {
  const count = {};
  for (const g of gear(h)) if (g.set) count[g.set] = (count[g.set] || 0) + 1;
  const out = { meleeMod: 0, meleeHeal: 0, rangedMod: 0, castFocus: 0, sets: count };
  for (const [k, n] of Object.entries(count)) {
    if (n < 2) continue;
    for (const [field, v] of Object.entries(SETS[k].bonus(n))) out[field] += v;
  }
  return out;
}

const sum = (list) => list.reduce((a, b) => a + (b || 0), 0);

export const diceFor = (h, stat) => Math.min(3, hdef(h)[stat] + sum(gear(h).map((g) => g.dice?.[stat])));
export const checkMod = (h, stat) => sum(gear(h).map((g) => (g.check?.all || 0) + (g.check?.[stat] || 0)));
export const speedOf = (h) => hdef(h).speed + sum(gear(h).map((g) => g.speed)) + (h.sprint || 0);
export const defenseOf = (h, attackType) => hdef(h).def + sum(gear(h).map((g) => (g.def || 0) + (attackType ? g.defWhen?.[attackType] || 0 : 0)));
export const hasStealth = (h) => !!h.stealth || gear(h).some((g) => g.stealth);
export const spellDmgBonus = (h) => sum(gear(h).map((g) => g.spellDmg));

// 未被遮住嘅起始物品（index 0、1）
export const coveredIdx = (h) => h.loot.hand.map((x) => x.covers);
export const startingItems = (h) => hdef(h).hands.map((it, i) => ({ ...it, idx: i, covered: coveredIdx(h).includes(i) }));
export const activeStarting = (h) => startingItems(h).filter((it) => !it.covered);
export const hasPassive = (h, id) => activeStarting(h).some((it) => it.id === id);

// 可以用嘅攻擊方式
export function attackOptions(h) {
  const sb = setBonus(h);
  const strMod = sum(gear(h).map((g) => g.strMod));
  const out = [];
  const add = (src, name, a, extra = {}) => {
    let mod = a.mod + (a.stat === 'str' ? strMod : 0) + (a.type === 'melee' ? sb.meleeMod : sb.rangedMod) + checkMod(h, a.stat);
    out.push({ key: `${src}:${out.length}`, src, name, ...a, mod, ...extra });
  };
  for (const it of activeStarting(h)) if (it.kind === 'weapon') it.attacks.forEach((a) => add(it.id, it.name, a));
  for (const x of h.loot.hand) {
    const g = lootById(x.id);
    (g.attacks || []).forEach((a) => add(g.id, g.name, a, { swing: !!g.extraFocusSwing }));
    if (g.allNear) add(g.id, `${g.name}（全部）`, { type: 'ranged', stat: 'agi', mod: 0, range: 1 }, { allNear: true, cost: 3 });
  }
  // 冇任何近戰武器：都可以徒手（力量，冇修正）⚠️ 原作未確認
  if (!out.some((o) => o.type === 'melee')) add('fist', '徒手', { type: 'melee', stat: 'str', mod: 0 });
  return out;
}

export const gearGrants = (h, field) => gear(h).filter((g) => g[field]).map((g) => g[field]);
export const hasReroll = (h) => gear(h).some((g) => g.reroll);
export const onAttackFocus = (h, type) => sum(gear(h).map((g) => g.onAttack?.[type]?.focus));

// 可以施放嘅法術同英雄施法能力
export function castables(h) {
  const out = h.loot.spell.map((id) => ({ ...spellById(id), source: 'spell' }));
  for (const it of activeStarting(h)) if (it.kind === 'cast') out.push({ ...it, source: 'ability' });
  return out;
}
