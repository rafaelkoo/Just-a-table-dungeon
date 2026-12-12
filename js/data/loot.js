// 戰利品（原創），抽到即刻生效
export const LOOT = [
  { id: 'gauntlet', name: '鐵護手', icon: '🧤', text: '力量骰 +1', apply: (s) => { s.hero.str = Math.min(4, s.hero.str + 1); } },
  { id: 'boots', name: '輕靴', icon: '👢', text: '速度 +1', apply: (s) => { s.hero.speed += 1; s.hero.movesLeft += 1; } },
  { id: 'scroll', name: '舊卷軸', icon: '📜', text: '智力骰 +1', apply: (s) => { s.hero.int = Math.min(4, s.hero.int + 1); } },
  { id: 'potion-a', name: '治療藥水', icon: '🧪', text: '+4 ❤️', apply: (s) => { s.hero.hp = Math.min(s.hero.maxHp, s.hero.hp + 4); } },
  { id: 'potion-b', name: '治療藥水', icon: '🧪', text: '+4 ❤️', apply: (s) => { s.hero.hp = Math.min(s.hero.maxHp, s.hero.hp + 4); } },
  { id: 'oil-a', name: '火油瓶', icon: '🛢️', text: '火把 +3', apply: (s, h) => h.refillTorch(s, 3) },
  { id: 'oil-b', name: '火油瓶', icon: '🛢️', text: '火把 +3', apply: (s, h) => h.refillTorch(s, 3) },
  { id: 'stone', name: '專注石', icon: '💎', text: 'Focus 上限 +2，Focus +2', apply: (s) => { s.hero.maxFocus += 2; s.hero.focus = Math.min(s.hero.maxFocus, s.hero.focus + 2); } },
];

export const lootById = (id) => LOOT.find((l) => l.id === id);
