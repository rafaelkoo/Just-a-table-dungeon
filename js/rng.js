// 有 seed 嘅亂數：同一個 seed 一定出同一局，方便重現 bug
export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    getState: () => a,
    setState: (v) => { a = v >>> 0; },
    int: (n) => Math.floor(next() * n),
    d6: () => 1 + Math.floor(next() * 6),
    shuffle(arr) {
      const a2 = arr.slice();
      for (let i = a2.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [a2[i], a2[j]] = [a2[j], a2[i]];
      }
      return a2;
    },
  };
}

export const randomSeed = () => Math.floor(Math.random() * 1e9);
