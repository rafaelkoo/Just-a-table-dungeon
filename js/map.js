// 地圖：門口用 bitmask 表示 北=1 東=2 南=4 西=8
export const N = 1, E = 2, S = 4, W = 8;
export const SIZE = 7;
export const CENTER = 3;

export const DIRS = [
  { bit: N, dx: 0, dy: -1, opp: S, name: '北' },
  { bit: E, dx: 1, dy: 0, opp: W, name: '東' },
  { bit: S, dx: 0, dy: 1, opp: N, name: '南' },
  { bit: W, dx: -1, dy: 0, opp: E, name: '西' },
];

// 順時針轉 r 次 90°
export function rotate(doors, r) {
  let d = doors;
  for (let i = 0; i < ((r % 4) + 4) % 4; i++) d = ((d << 1) | (d >> 3)) & 15;
  return d;
}

export const inBounds = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;

export function dirBetween(x1, y1, x2, y2) {
  return DIRS.find((d) => x1 + d.dx === x2 && y1 + d.dy === y2) || null;
}

// 揀邊幾個方向擺得落：要有一道門對住英雄行入嚟嗰邊
export function validRotations(baseDoors, needBit) {
  return [0, 1, 2, 3].filter((r) => rotate(baseDoors, r) & needBit);
}

export function emptyGrid() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
}

// 仲有冇任何一道門通去未擺房嘅位置
export function hasFrontier(grid) {
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const cell = grid[y][x];
      if (!cell) continue;
      for (const d of DIRS) {
        const nx = x + d.dx, ny = y + d.dy;
        if ((cell.doors & d.bit) && inBounds(nx, ny) && !grid[ny][nx]) return true;
      }
    }
  }
  return false;
}

// 兩格之間係咪真係通（兩邊都有門）
export function connected(grid, x1, y1, x2, y2) {
  const d = dirBetween(x1, y1, x2, y2);
  if (!d) return false;
  const a = grid[y1]?.[x1], b = grid[y2]?.[x2];
  return !!(a && b && (a.doors & d.bit) && (b.doors & d.opp));
}
