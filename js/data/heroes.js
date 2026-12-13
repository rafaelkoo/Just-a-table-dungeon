// 英雄（數值跟原作，名同能力名原創）
// hands：英雄板底部嘅 2 件起始物品／能力。手部戰利品會遮住其中一件（遮住就用唔到）⚠️ 邊兩件喺底部係估嘅
// free：免費能力（唔會被遮）
const DAGGER = { id: 'dagger', kind: 'weapon', name: '短匕', attacks: [{ type: 'melee', stat: 'str', mod: -1 }] };
const HAMMER = { id: 'hammer', kind: 'weapon', name: '戰鎚', attacks: [{ type: 'melee', stat: 'str', mod: 0 }] };
const AXE = { id: 'axe', kind: 'weapon', name: '戰斧', attacks: [{ type: 'melee', stat: 'str', mod: 1 }] };
const LONGBOW = { id: 'longbow', kind: 'weapon', name: '長弓', attacks: [{ type: 'ranged', stat: 'agi', mod: -1, range: 2 }] };

// kind 'cast'：英雄行動，好似法術咁（檢定成功先俾專注）
// kind 'passive'：攻擊／施法時可以揀用
const STARBOLT = { id: 'starbolt', kind: 'cast', name: '星矢', icon: '🌠', stat: 'int', target: 5, cost: 2, effect: { kind: 'dmg', n: 1, range: 4, targets: 1 }, text: '智力 5，2 🎯：4 格內一個目標受 1 傷害' };
const FLAMEBOLT = { id: 'flamebolt', kind: 'cast', name: '秘焰箭', icon: '☄️', stat: 'int', target: 6, cost: 2, effect: { kind: 'dmg', n: 2, range: 2, targets: 1 }, text: '智力 6，2 🎯：2 格內一個目標受 2 傷害' };
const SHADOWSTEP = { id: 'shadowstep', kind: 'cast', name: '影步', icon: '🌒', stat: 'agi', target: 6, cost: 3, effect: { kind: 'charge', n: 1, ignore: true }, text: '敏捷 6，3 🎯：無視敵人移動，再對終點所有目標造成 1 傷害' };
const SMITE = { id: 'smite', kind: 'cast', name: '聖威', icon: '🌟', stat: 'int', target: 4, cost: 2, effect: { kind: 'weapon', type: 'melee', bonus: 2 }, text: '智力 4，2 🎯：做一次近戰攻擊 +2' };
const RAGE = { id: 'rage', kind: 'passive', name: '戰怒', icon: '😤', text: '攻擊時用 3 🎯，結果 +2' };
const STANCE = { id: 'stance', kind: 'passive', name: '磐石架勢', icon: '🪨', text: '近戰時用 2 🎯，防禦 +2' };
const BLESSING = { id: 'blessing', kind: 'passive', name: '神恩', icon: '🙏', text: '施法成功時加用 2 🎯：3 格內一個英雄 +4 ❤️' };

export const FREE_ABILITIES = {
  research: { name: '研究', icon: '📖', cost: 4, text: '4 🎯：抽 1 張法術（牌堆或者棄牌區）' },
  sprint: { name: '衝刺', icon: '💨', cost: 1, text: '1 🎯：今個回合速度 +1' },
  lockpick: { name: '開鎖', icon: '🗝️', cost: 2, text: '2 🎯：即刻拆走呢間房嘅陷阱' },
  heal: { name: '癒手', icon: '🤲', cost: 2, text: '2 🎯：1 格內一個英雄 +2 ❤️' },
  bash: { name: '盾擊', icon: '🛡️', cost: 5, text: '5 🎯：即殺同房 1 隻 goblin' },
  stealth: { name: '潛行', icon: '🐾', cost: 2, text: '2 🎯：今個回合移動唔會被敵人擋住' },
};

export const HEROES = [
  { id: 'feina', name: '霏娜', title: '星語術士', icon: '🧝‍♀️', maxHp: 6, maxFocus: 8, speed: 4, def: 3, str: 1, agi: 2, int: 3, hands: [STARBOLT, DAGGER], free: ['research'] },
  { id: 'lanbeard', name: '藍鬚', title: '古法師', icon: '🧙', maxHp: 5, maxFocus: 8, speed: 3, def: 4, str: 1, agi: 2, int: 3, hands: [FLAMEBOLT, DAGGER], free: ['research'] },
  { id: 'rockfang', name: '岩牙', title: '半獸狂戰士', icon: '🧌', maxHp: 8, maxFocus: 4, speed: 3, def: 2, str: 3, agi: 2, int: 1, hands: [RAGE, AXE], free: ['sprint'] },
  { id: 'nightblade', name: '夜刃', title: '林影盜賊', icon: '🥷', maxHp: 6, maxFocus: 5, speed: 5, def: 3, str: 2, agi: 3, int: 1, hands: [SHADOWSTEP, DAGGER], free: ['lockpick'] },
  { id: 'whiteshield', name: '白盾', title: '聖騎士', icon: '🤺', maxHp: 8, maxFocus: 5, speed: 3, def: 5, str: 3, agi: 1, int: 2, hands: [SMITE, HAMMER], free: ['heal'] },
  { id: 'ironbeard', name: '鐵鬚', title: '矮人戰士', icon: '🧔', maxHp: 7, maxFocus: 5, speed: 3, def: 4, str: 3, agi: 2, int: 1, hands: [STANCE, HAMMER], free: ['bash'] },
  { id: 'morningbell', name: '晨鐘', title: '矮人祭司', icon: '👩‍🦰', maxHp: 6, maxFocus: 7, speed: 4, def: 5, str: 2, agi: 1, int: 3, hands: [BLESSING, HAMMER], free: ['research'] },
  { id: 'gale', name: '疾風', title: '精靈遊俠', icon: '🧝', maxHp: 7, maxFocus: 5, speed: 4, def: 3, str: 2, agi: 3, int: 1, hands: [LONGBOW, DAGGER], free: ['stealth'] },
];

export const heroDef = (id) => HEROES.find((h) => h.id === id);
export const STAT_NAMES = { str: '力量', agi: '敏捷', int: '智力', any: '任意' };
