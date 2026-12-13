// 敵人（數值跟原作，名原創）
// Goblin：全部 1 生命；反擊修正值 = 地城入面 goblin 數量
export const GOBLINS = [
  { id: 'bomber', name: '炸彈仔', icon: '💣', speed: 1, def: 4, reward: 'loot', rewardText: '1 件戰利品或者 1 張法術' },
  { id: 'spear', name: '長矛仔', icon: '🔱', speed: 3, def: 6, reward: 'lootReveal', rewardText: '1 件戰利品，再揭開 1 間房' },
  { id: 'xbow', name: '弩手仔', icon: '🎯', speed: 2, def: 5, reward: 'focus5', rewardText: '1 件戰利品或者 +5 專注' },
  { id: 'knife', name: '短刀仔', icon: '🔪', speed: 4, def: 4, reward: 'hp3', rewardText: '1 件戰利品或者 +3 生命' },
];

// Minion：melee / ranged = 反擊修正值；meleeDef / rangedDef = 對嗰種攻擊額外防禦
// act：move 步數之後，scope（room 同房 / near 1 格內）嘅英雄扣 hp、focus
export const MINIONS = [
  { id: 'serpent', name: '深淵巨蟒', icon: '🐍', hp: 6, speed: 3, def: 5, melee: 4, meleeDef: 1, ranged: 2, rangedDef: 0, act: { scope: 'room', hp: 3 } },
  { id: 'crawler', name: '千足蟲王', icon: '🐛', hp: 7, speed: 2, def: 5, melee: 3, meleeDef: 0, ranged: 2, rangedDef: 0, act: { scope: 'near', hp: 2, focus: 2 } },
  { id: 'ogre', name: '食人魔', icon: '👹', hp: 6, speed: 4, def: 5, melee: 2, meleeDef: 2, ranged: 2, rangedDef: 0, act: { scope: 'room', hp: 2 } },
  { id: 'ooze', name: '腐液怪', icon: '🟢', hp: 8, speed: 2, def: 4, melee: 3, meleeDef: 0, ranged: 1, rangedDef: 2, act: { scope: 'near', hp: 1, discardLoot: true } },
  { id: 'minotaur', name: '牛頭人', icon: '🐂', hp: 6, speed: 5, def: 4, melee: 3, meleeDef: 2, ranged: 1, rangedDef: 0, act: { scope: 'room', hp: 3 } },
  { id: 'skeleton', name: '骷髏兵', icon: '💀', hp: 8, speed: 3, def: 4, melee: 2, meleeDef: 0, ranged: 3, rangedDef: 0, act: { scope: 'room', hp: 2, focus: 3 } },
  { id: 'troglodyte', name: '穴居人', icon: '🗿', hp: 7, speed: 1, def: 5, melee: 2, meleeDef: 0, ranged: 3, rangedDef: 0, act: { scope: 'near', hp: 2, focus: 2 } },
  { id: 'troll', name: '巨魔', icon: '🧟', hp: 7, speed: 4, def: 4, melee: 3, meleeDef: 0, ranged: 2, rangedDef: 0, act: { scope: 'room', hp: 1, goblin: true } },
];

export const goblinDef = (id) => GOBLINS.find((g) => g.id === id);
export const minionDef = (id) => MINIONS.find((m) => m.id === id);
import { bossById } from './bosses.js';
export const enemyDef = (e) => (e.kind === 'goblin' ? goblinDef(e.card) : e.kind === 'boss' ? bossById(e.card) : minionDef(e.card));
export const MAX_GOBLINS = 4;
