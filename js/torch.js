// 火把條上面嘅效果格（只係向下跌嘅時候觸發）
export const SPAWN_MARKS = [22, 18, 14, 10, 6, 2];
export const ENEMY_MARKS = [20, 16, 12, 8, 4];

export const torchEffect = (pos) =>
  SPAWN_MARKS.includes(pos) ? 'spawn' : ENEMY_MARKS.includes(pos) ? 'enemies' : null;
