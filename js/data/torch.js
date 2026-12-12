// 火把條（跟原作）：21 格，第 0 格喺頂，第 20 格係骷髏
// g = 入口生 goblin；e = 全部敵人行動；skull = 輸
export const ACT1 = ['', '', '', '', 'g', 'e', '', 'g', 'e', 'g', 'e', '', 'g', 'e', '', 'g', 'e', '', 'g', 'e', 'skull'];
export const ACT2 = ['', '', 'e', 'g', 'e', '', 'e', 'g', '', 'e', 'g', 'e', '', 'e', 'g', 'e', '', 'e', 'e', 'e', 'skull'];
export const SKULL = 20;
export const TORCH_START = { 1: 7, 2: 7, 3: 4, 4: 0 };
export const MINION_TORCH_REFILL = 6;
