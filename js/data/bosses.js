// Boss（6 塊板；效果跟原作，名原創）
// altars：血條上嘅祭壇格（未放祭壇標記就擋住血量標記）
// counter：反擊。{ mod } = 加修正值；{ focus } = 施法者扣專注（唔扣血）
// action：火把觸發敵人行動時 —— move 步數，之後 range 格內英雄扣 hp／focus；goblin = 入口生 goblin；heal = Boss 回血
// torch：敵人骰擲到 🔥 嘅效果
// spaces：Boss 板 6 個英雄格（左至右）
//   mod {any|str|agi|int: n} 喺呢格做檢定 +n；dice −1 少擲一粒；entrance 入口格
//   hp 入嚟扣血；loseFocus 入嚟扣專注；focus 入嚟 +專注；healFull 回滿；moveAgain 可以即刻再行；goblin 入口生 goblin
export const BOSSES = [
  {
    id: 'dragon', name: '火龍', icon: '🐲', altars: [3], speed: 3, def: 8,
    counter: { melee: { mod: 4 }, ranged: { mod: 3 }, spell: { focus: 2 } },
    action: { move: 3, range: 4, hp: 2 }, torch: { range: 1, hp: 2 },
    spaces: [{ mod: { any: 3 } }, { mod: { agi: 2 } }, { mod: { str: 2 } }, { hp: 1 }, { entrance: true, hp: 2 }, { focus: 2 }],
    actionText: '行 3 步；4 格內英雄 −2 ❤️', torchText: '1 格內英雄 −2 ❤️',
  },
  {
    id: 'goblinking', name: '地精王', icon: '🤴', altars: [2], speed: 1, def: 6,
    counter: { melee: { mod: 4 }, ranged: { mod: 2 }, spell: { mod: 1 } },
    action: { goblin: true, heal: 2 }, torch: { goblinBlast: true },
    spaces: [{ mod: { any: 2 } }, { mod: { any: 1 } }, { focus: 1 }, { goblin: true }, { entrance: true, goblin: true }, { focus: 1 }],
    actionText: '入口生 1 隻 goblin；Boss 回 2 血', torchText: '每隻 goblin 2 格內嘅英雄各 −1 ❤️',
  },
  {
    id: 'gorgon', name: '蛇髮女妖', icon: '🐍', altars: [4], speed: 2, def: 6,
    counter: { melee: { mod: 4 }, ranged: { mod: 3 }, spell: { mod: 2 } },
    action: { move: 2, range: 3, hp: 2 }, torch: { range: 3, focus: 3, heal: 1 },
    spaces: [{ mod: { agi: 2 } }, { mod: { int: 2 } }, { focus: 2 }, { mod: { str: 2 } }, { dice: -1 }, { entrance: true, dice: -1 }],
    actionText: '行 2 步；3 格內英雄 −2 ❤️', torchText: '3 格內英雄 −3 🎯；Boss 回 1 血',
  },
  {
    id: 'hydra', name: '九頭蛇', icon: '🦎', altars: [2, 4, 6], speed: 2, def: 6,
    counter: { melee: { mod: 4 }, ranged: { mod: 2 }, spell: { mod: 1 } },
    action: { move: 2, range: 1, hp: 2 }, torch: { heal: 2 },
    spaces: [{ healFull: true }, { hp: 1 }, { hp: 1 }, { moveAgain: true }, { hp: 1 }, { entrance: true, mod: { any: -2 } }],
    actionText: '行 2 步；1 格內英雄 −2 ❤️', torchText: 'Boss 回 2 血',
  },
  {
    id: 'pharaoh', name: '古王', icon: '🧟‍♂️', altars: [2, 4], speed: 2, def: 7,
    counter: { melee: { mod: 3 }, ranged: { mod: 2 }, spell: { focus: 2 } },
    action: { move: 2, range: 2, hp: 2 }, torch: { range: 3, focus: 3, spellDiscard: true },
    spaces: [{ entrance: true, loseFocus: 2 }, { loseFocus: 1 }, { mod: { int: 2 } }, { mod: { agi: 2 } }, { mod: { str: 2 } }, { focus: 2 }],
    actionText: '行 2 步；2 格內英雄 −2 ❤️', torchText: '3 格內英雄 −3 🎯，唔夠就棄 1 張法術',
  },
  {
    id: 'seer', name: '先知', icon: '🧿', altars: [1, 4], speed: 3, def: 6,
    counter: { melee: { mod: 3 }, ranged: { mod: 4 }, spell: { focus: 3 } },
    action: { move: 3, range: 1, hp: 2, focus: 1 }, torch: { returnMat: true, heal: 2 },
    spaces: [{ entrance: true, loseFocus: 3 }, { loseFocus: 2 }, { focus: 1 }, { mod: { any: 1 } }, { focus: 1 }, { mod: { any: 2 } }],
    actionText: '行 3 步；1 格內英雄 −2 ❤️ −1 🎯', torchText: '返去 Boss 板；回 2 血',
  },
];

export const bossById = (id) => BOSSES.find((b) => b.id === id);
export const BOSS_HP_START = 8;

export function spaceText(sp) {
  const parts = [];
  if (sp.entrance) parts.push('入口');
  if (sp.mod) for (const [k, v] of Object.entries(sp.mod)) parts.push(`${{ any: '檢定', str: '力量', agi: '敏捷', int: '智力' }[k]}${v > 0 ? '+' : ''}${v}`);
  if (sp.dice) parts.push('少擲 1 骰');
  if (sp.hp) parts.push(`−${sp.hp}❤️`);
  if (sp.loseFocus) parts.push(`−${sp.loseFocus}🎯`);
  if (sp.focus) parts.push(`+${sp.focus}🎯`);
  if (sp.healFull) parts.push('回滿');
  if (sp.moveAgain) parts.push('再行');
  if (sp.goblin) parts.push('生 goblin');
  return parts.join(' ');
}
