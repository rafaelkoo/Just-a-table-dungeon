// 技能檢定（原創版本）：擲 n 粒 d6，只計最高嗰粒；其餘每粒 6 = +1 Focus；每 2 Focus 可以令計分骰 +1
export const FOCUS_PER_BUMP = 2;

export function rollDice(rng, n) {
  return Array.from({ length: Math.max(1, n) }, () => rng.d6());
}

export function evaluate(dice, bonus = 0) {
  const max = Math.max(...dice);
  const kept = Math.min(6, max + bonus);
  const keptIdx = dice.indexOf(max);
  const focusGain = dice.filter((d, i) => i !== keptIdx && d === 6).length;
  return { kept, keptIdx, focusGain };
}
