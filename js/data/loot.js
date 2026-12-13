// 戰利品（26 張；效果跟原作，名原創）
// slot：hand 手（最多 2）、garb 身（最多 1）、trinket 飾物（最多 2）
// 效果欄位（全部可選）：
//   dice {stat: n}         該屬性多擲 n 粒骰（上限 3 粒）
//   check {stat|all: n}    該屬性檢定 +n
//   def, speed             永久加減
//   defWhen {melee|ranged|spell: n}  用嗰種攻擊時防禦 +n
//   attacks [{type, stat, mod, range}]  呢件係武器（type: melee 近戰／ranged 遠程）
//   onAttack {melee|ranged: {focus}}  每次攻擊之後 +專注
//   strMod n               力量攻擊 +n（尖刺圓盾）
//   reroll                 每次攻擊可以重擲 1 粒英雄骰
//   stealth                移動唔會被敵人擋住
//   spellDmg n             傷害法術對一個目標 +n
//   free 'horn' | 'robe'   免費行動
//   extraFocusSwing        雄鷹長劍：近戰再用 2 專注 +1
//   allNear                夜狐長弓：用 3 專注改為打 1 格內所有目標
export const LOOT = [
  // 普通
  { id: 'fig-int', name: '紫晶雕像', icon: '🔮', slot: 'trinket', dice: { int: 1 }, text: '智力多擲 1 粒骰' },
  { id: 'fig-agi', name: '翡翠雕像', icon: '🟩', slot: 'trinket', dice: { agi: 1 }, text: '敏捷多擲 1 粒骰' },
  { id: 'fig-str', name: '紅玉雕像', icon: '🟥', slot: 'trinket', dice: { str: 1 }, text: '力量多擲 1 粒骰' },
  { id: 'xbow', name: '連弩', icon: '🏹', slot: 'hand', attacks: [{ type: 'ranged', stat: 'agi', mod: 1, range: 3 }], onAttack: { ranged: { focus: 1 } }, text: '敏捷遠程 3 間房 +1；每次遠程 +1 🎯' },
  { id: 'cursed', name: '詛咒龍鱗甲', icon: '🐉', slot: 'garb', def: -1, check: { all: 1 }, text: '防禦 −1；所有檢定 +1' },
  { id: 'chain', name: '精靈鏈甲', icon: '🧥', slot: 'garb', def: 1, speed: 1, text: '防禦 +1、速度 +1' },
  { id: 'hook', name: '鈎索', icon: '🪝', slot: 'hand', attacks: [{ type: 'melee', stat: 'str', mod: 1 }, { type: 'ranged', stat: 'agi', mod: 1, range: 1 }], text: '力量近戰 +1，或者敏捷遠程 1 間房 +1' },
  { id: 'spiked', name: '尖刺圓盾', icon: '🛡️', slot: 'hand', defWhen: { melee: 1 }, strMod: 1, text: '近戰時防禦 +1；力量攻擊 +1' },
  { id: 'sunhammer', name: '烈日鎚', icon: '🔨', slot: 'hand', attacks: [{ type: 'melee', stat: 'str', mod: 1 }], onAttack: { melee: { focus: 1 } }, text: '力量近戰 +1；每次近戰 +1 🎯' },
  { id: 'violet', name: '紫羅蘭斗篷', icon: '🧣', slot: 'garb', defWhen: { ranged: 1, spell: 1 }, check: { int: 1 }, text: '遠程同施法時防禦 +1；智力檢定 +1' },
  // 傳說：蠻牛
  { id: 'ox-axe', name: '蠻牛巨斧', icon: '🪓', slot: 'hand', set: 'ox', attacks: [{ type: 'melee', stat: 'str', mod: 2 }], speed: -1, text: '力量近戰 +2；速度 −1' },
  { id: 'ox-hide', name: '蠻牛皮甲', icon: '🦬', slot: 'garb', set: 'ox', defWhen: { melee: 1 }, text: '近戰時防禦 +1' },
  { id: 'ox-throw', name: '蠻牛飛斧', icon: '🌀', slot: 'hand', set: 'ox', attacks: [{ type: 'ranged', stat: 'str', mod: 2, range: 2 }], text: '力量遠程 2 間房 +2' },
  { id: 'ox-horn', name: '蠻牛號角', icon: '📯', slot: 'trinket', set: 'ox', free: 'horn', text: '免費：2 🎯，將 4 格內一個敵人移動最多 2 步' },
  // 傳說：雄鷹
  { id: 'hawk-greaves', name: '雄鷹脛甲', icon: '🦵', slot: 'trinket', set: 'hawk', speed: 1, text: '速度 +1' },
  { id: 'hawk-sword', name: '雄鷹長劍', icon: '⚔️', slot: 'hand', set: 'hawk', attacks: [{ type: 'melee', stat: 'str', mod: 1 }], extraFocusSwing: true, text: '力量近戰 +1；再用 2 🎯 可以多 +1' },
  { id: 'hawk-plate', name: '雄鷹板甲', icon: '🦺', slot: 'garb', set: 'hawk', def: 1, text: '防禦 +1' },
  { id: 'hawk-shield', name: '雄鷹大盾', icon: '🔰', slot: 'hand', set: 'hawk', defWhen: { melee: 1 }, reroll: true, text: '近戰時防禦 +1；每次攻擊可以重擲 1 粒骰' },
  // 傳說：夜狐
  { id: 'fox-claw', name: '夜狐利爪', icon: '🐾', slot: 'hand', set: 'fox', attacks: [{ type: 'melee', stat: 'agi', mod: 1 }], text: '敏捷近戰 +1' },
  { id: 'fox-cloak', name: '夜狐斗篷', icon: '🦊', slot: 'garb', set: 'fox', stealth: true, text: '潛行：移動唔會被敵人擋住' },
  { id: 'fox-gloves', name: '夜狐手套', icon: '🧤', slot: 'trinket', set: 'fox', check: { agi: 1 }, text: '敏捷檢定 +1' },
  { id: 'fox-bow', name: '夜狐長弓', icon: '🎯', slot: 'hand', set: 'fox', attacks: [{ type: 'ranged', stat: 'agi', mod: 0, range: 4 }], allNear: true, text: '敏捷遠程 4 間房；或者 3 🎯 打 1 格內所有目標' },
  // 傳說：火鳥
  { id: 'bird-staff', name: '火鳥法杖', icon: '🪄', slot: 'hand', set: 'bird', attacks: [{ type: 'ranged', stat: 'int', mod: 0, range: 3 }], text: '智力遠程 3 間房' },
  { id: 'bird-ring', name: '火鳥指環', icon: '💍', slot: 'trinket', set: 'bird', spellDmg: 1, text: '傷害法術對一個目標 +1' },
  { id: 'bird-robe', name: '火鳥法袍', icon: '👘', slot: 'garb', set: 'bird', free: 'robe', text: '免費：2 🎯，傳送去已揭開嘅房' },
  { id: 'bird-tome', name: '火鳥典籍', icon: '📕', slot: 'hand', set: 'bird', check: { int: 1 }, text: '智力檢定 +1' },
];

// 套裝獎勵：同一套裝備 2／3／4 件
export const SETS = {
  ox: { name: '蠻牛', bonus: (n) => ({ meleeMod: n - 1 }), text: '近戰 +1／+2／+3' },
  hawk: { name: '雄鷹', bonus: (n) => ({ meleeHeal: n - 1 }), text: '每次近戰回 1／2／3 ❤️' },
  fox: { name: '夜狐', bonus: (n) => ({ rangedMod: n - 1 }), text: '遠程 +1／+2／+3' },
  bird: { name: '火鳥', bonus: (n) => ({ castFocus: n - 1 }), text: '每次施法 +1／+2／+3 🎯' },
};

export const lootById = (id) => LOOT.find((l) => l.id === id);
export const SLOT_LIMIT = { hand: 2, garb: 1, trinket: 2, spell: 2 };
export const SLOT_NAMES = { hand: '手', garb: '身', trinket: '飾物', spell: '法術' };
