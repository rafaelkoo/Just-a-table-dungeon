// 房間牌（全部原創）。doors = 未轉方向時嘅門口：1北 2東 4南 8西
// 效果喺 M3 先會生效，M1 只係用嚟擺地圖
export const ENTRANCE = { id: 'entrance', name: '入口', icon: '🚪', doors: 15, type: 'entrance' };

export const ROOMS = [
  { id: 'hall-a', name: '空走廊', icon: '·', doors: 5, type: 'empty' },
  { id: 'hall-b', name: '空走廊', icon: '·', doors: 3, type: 'empty' },
  { id: 'hall-c', name: '空走廊', icon: '·', doors: 7, type: 'empty' },
  { id: 'spikes-a', name: '暗刺陷阱', icon: '🗡️', doors: 5, type: 'trap' },
  { id: 'spikes-b', name: '暗刺陷阱', icon: '🗡️', doors: 15, type: 'trap' },
  { id: 'rubble', name: '碎石堆', icon: '🪨', doors: 3, type: 'search' },
  { id: 'spring', name: '古泉', icon: '⛲', doors: 7, type: 'heal' },
  { id: 'chest', name: '鏽寶箱', icon: '🧰', doors: 3, type: 'chest' },
  { id: 'altar', name: '熄燈祭壇', icon: '🕯️', doors: 5, type: 'altar' },
  { id: 'nest-a', name: 'Goblin 巢', icon: '🕳️', doors: 15, type: 'nest' },
  { id: 'nest-b', name: 'Goblin 巢', icon: '🕳️', doors: 7, type: 'nest' },
  { id: 'minion-a', name: '骨堆守衛', icon: '💀', doors: 7, type: 'minion' },
  { id: 'minion-b', name: '霉菌巨蟲', icon: '🐛', doors: 3, type: 'minion' },
  { id: 'minion-c', name: '鐵面看守', icon: '🛡️', doors: 15, type: 'minion' },
];

// 三隻 minion 全部打低之後，下一間揭開嘅房就係巢穴（唔喺牌堆入面）
export const LAIR = { id: 'lair', name: 'Boss 巢穴', icon: '🏰', doors: 1, type: 'lair' };

export const roomById = (id) => (id === 'entrance' ? ENTRANCE : id === 'lair' ? LAIR : ROOMS.find((r) => r.id === id));
