// 地城卡（數值跟原作，名原創）。doors：1北 2東 4南 8西（原作每張卡嘅通路未有資料，暫時自己定）
// trap.evade 用「任意」屬性（暫時自動揀骰最多嗰項）
export const ENTRANCE = { id: 'entrance', name: '入口', icon: '🚪', doors: 15 };
export const LAIR_DOOR = { id: 'lair-door', name: '巢穴門', icon: '🏰', doors: 7, lairDoor: true };

export const MINION_ENCOUNTERS = [
  { id: 'menc-a', name: '守衛之間', icon: '💢', doors: 7, minion: true },
  { id: 'menc-b', name: '守衛之間', icon: '💢', doors: 15, minion: true },
  { id: 'menc-c', name: '守衛之間', icon: '💢', doors: 3, minion: true },
  { id: 'menc-d', name: '守衛之間', icon: '💢', doors: 5, minion: true },
];

const trap = (evade, dmg, stat, target) => ({ evade, dmg, disarm: { stat, target } });
const search = (stat, target, effect) => ({ stat, target, effect });

export const ROOMS = [
  // 陷阱
  { id: 'bridge', name: '斷魂吊橋', icon: '🌉', doors: 5, trap: trap(7, 2, 'agi', 6) },
  { id: 'saw', name: '迴旋鋸刃', icon: '⚙️', doors: 7, trap: trap(6, 3, 'str', 5) },
  { id: 'vortex', name: '烈焰漩渦', icon: '🌀', doors: 15, trap: trap(6, 3, 'int', 5) },
  { id: 'web', name: '巨蛛網', icon: '🕸️', doors: 3, trap: trap(7, 2, 'str', 6) },
  { id: 'log', name: '尖刺滾木', icon: '🪵', doors: 5, trap: trap(7, 2, 'agi', 6) },
  { id: 'pit', name: '尖刺陷坑', icon: '🕳️', doors: 7, trap: trap(6, 3, 'agi', 5) },
  { id: 'brambles', name: '纏繞荊棘', icon: '🌿', doors: 3, trap: trap(7, 2, 'int', 6) },
  { id: 'bunks', name: '地精營房', icon: '🛏️', doors: 15, bunks: true },
  // 免費功能
  { id: 'armory', name: '兵器庫', icon: '🗡️', doors: 7, free: 'armory' },
  { id: 'feast', name: '宴會廳', icon: '🍖', doors: 15, free: 'feast' },
  { id: 'library', name: '書庫', icon: '📚', doors: 3, free: 'library' },
  { id: 'portal', name: '傳送陣', icon: '🔮', doors: 5, free: 'portal' },
  { id: 'stairs', name: '暗梯', icon: '🪜', doors: 3, free: 'portal' },
  { id: 'pulley', name: '滑輪機關', icon: '⛓️', doors: 7, free: 'pulley' },
  { id: 'well', name: '古井', icon: '🪣', doors: 5, free: 'well' },
  // 搜索（英雄行動）
  { id: 'altar', name: '秘術祭壇', icon: '🕯️', doors: 3, search: search('int', 5, 'altar') },
  { id: 'graveyard', name: '墓園', icon: '🪦', doors: 7, search: search('any', 7, 'graveyard') },
  { id: 'jewel', name: '寶石箱', icon: '💎', doors: 3, search: search('agi', 5, 'loot') },
  { id: 'locked', name: '鎖箱', icon: '🔒', doors: 5, search: search('str', 5, 'loot') },
  { id: 'tomb', name: '古王陵墓', icon: '⚱️', doors: 7, search: search('agi', 5, 'loot') },
  { id: 'vault', name: '金庫', icon: '🏦', doors: 3, search: search('int', 5, 'loot') },
  { id: 'cauldron', name: '巫婆大鍋', icon: '🧪', doors: 15, search: search('int', 5, 'cauldron') },
  // ⚠️ 原作有部份房間印咗 goblin 圖示（行入去揭開會生 goblin），但未知係邊幾張；搵到資料就喺嗰張房加 goblin: true
];

const ALL = [ENTRANCE, LAIR_DOOR, ...MINION_ENCOUNTERS, ...ROOMS];
export const cardById = (id) => ALL.find((c) => c.id === id);

// A 疊嘅普通房數量（按英雄數目）
export const DECK_A_SIZE = { 1: 9, 2: 9, 3: 7, 4: 5 };

export const FREE_INFO = {
  armory: { label: '翻兵器庫', hint: '任意 7：成功攞 1 件戰利品；失敗火把 −1' },
  feast: { label: '赴宴', hint: '智力 4：成功再用 3 專注，生命回滿；失敗 −2 生命' },
  library: { label: '讀書', hint: '4 專注：抽 1 張法術' },
  portal: { label: '傳送', hint: '2 專注：傳送去任何已揭開嘅房' },
  pulley: { label: '拉機關', hint: '4 專注：殺死任何位置 1 隻 goblin' },
  well: { label: '飲井水', hint: '火把 −1，生命回滿' },
};

export const SEARCH_INFO = {
  altar: '成功再用 4 專注，火把 +2',
  loot: '成功攞 1 件戰利品或者法術',
  graveyard: '成功火把 +1，再喺棄牌區撿 1 件戰利品',
  cauldron: '成功 +2 專注，抽 1 張法術；失敗火把 −1',
};
