// 英雄（數值跟原作，名同能力名原創）。特殊能力喺 P2 先做，P1 只用基本武器
// weapon.mod：短匕 −1、戰鎚 0、戰斧 +1（都係力量近戰）
const DAGGER = { name: '短匕', stat: 'str', mod: -1 };
const HAMMER = { name: '戰鎚', stat: 'str', mod: 0 };
const AXE = { name: '戰斧', stat: 'str', mod: 1 };

export const HEROES = [
  { id: 'feina', name: '霏娜', title: '星語術士', icon: '🧝‍♀️', maxHp: 6, maxFocus: 8, speed: 4, def: 3, str: 1, agi: 2, int: 3, weapon: DAGGER },
  { id: 'lanbeard', name: '藍鬚', title: '古法師', icon: '🧙', maxHp: 5, maxFocus: 8, speed: 3, def: 4, str: 1, agi: 2, int: 3, weapon: DAGGER },
  { id: 'rockfang', name: '岩牙', title: '半獸狂戰士', icon: '🧌', maxHp: 8, maxFocus: 4, speed: 3, def: 2, str: 3, agi: 2, int: 1, weapon: AXE },
  { id: 'nightblade', name: '夜刃', title: '林影盜賊', icon: '🥷', maxHp: 6, maxFocus: 5, speed: 5, def: 3, str: 2, agi: 3, int: 1, weapon: DAGGER },
  { id: 'whiteshield', name: '白盾', title: '聖騎士', icon: '🤺', maxHp: 8, maxFocus: 5, speed: 3, def: 5, str: 3, agi: 1, int: 2, weapon: HAMMER },
  { id: 'ironbeard', name: '鐵鬚', title: '矮人戰士', icon: '🧔', maxHp: 7, maxFocus: 5, speed: 3, def: 4, str: 3, agi: 2, int: 1, weapon: HAMMER },
  { id: 'morningbell', name: '晨鐘', title: '矮人祭司', icon: '👩‍🦰', maxHp: 6, maxFocus: 7, speed: 4, def: 5, str: 2, agi: 1, int: 3, weapon: HAMMER },
  { id: 'gale', name: '疾風', title: '精靈遊俠', icon: '🧝', maxHp: 7, maxFocus: 5, speed: 4, def: 3, str: 2, agi: 3, int: 1, weapon: DAGGER },
];

export const heroDef = (id) => HEROES.find((h) => h.id === id);
export const STAT_NAMES = { str: '力量', agi: '敏捷', int: '智力' };
