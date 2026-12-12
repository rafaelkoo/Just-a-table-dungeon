// 技能檢定（跟原作）
// 揀一粒做結果骰；擲到 1 或 2 嘅「+」骰可以加落結果骰（亦可以自己做結果骰）
// 成功之後，冇用到嘅骰：1–4 每粒 +1 專注（⚠️ 暫定每面 1 個圖示），6 每粒 +1 生命
export const FOCUS_PER_NUDGE = 2;
export const isPlus = (v) => v <= 2;

// mode 'max'：攻擊用，總數越大越好；mode 'need'：剛好夠目標就停，留返啲骰攞專注
export function evaluate(dice, mod, target, mode = 'need') {
  const n = dice.length;
  let best = null;
  for (let r = 0; r < n; r++) {
    const plus = dice.map((v, i) => i).filter((i) => i !== r && isPlus(dice[i])).sort((a, b) => dice[b] - dice[a]);
    if (mode === 'max') {
      const used = [r, ...plus];
      const total = dice[r] + plus.reduce((s, i) => s + dice[i], 0) + mod;
      if (!best || total > best.total) best = { total, used };
    } else {
      // 先只用結果骰，唔夠先逐粒加
      const used = [r];
      let total = dice[r] + mod;
      for (const i of plus) { if (total >= target) break; used.push(i); total += dice[i]; }
      const cand = { total, used };
      const pass = (c) => c.total >= target;
      if (!best || (pass(cand) && !pass(best)) ||
        (pass(cand) === pass(best) && (pass(cand) ? cand.used.length < best.used.length || (cand.used.length === best.used.length && cand.total > best.total) : cand.total > best.total))) best = cand;
    }
  }
  const unused = dice.map((v, i) => i).filter((i) => !best.used.includes(i));
  const focusGain = unused.filter((i) => dice[i] <= 4).length;
  const hpGain = unused.filter((i) => dice[i] === 6).length;
  return { total: best.total, resultIdx: best.used[0], used: best.used, focusGain, hpGain };
}

export function rollDice(rng, n) {
  return Array.from({ length: Math.min(3, Math.max(1, n)) }, () => rng.d6());
}

// 敵人骰：2、3、4、5、盾、火把
export const ENEMY_FACES = [2, 3, 4, 5, 'shield', 'torch'];
export const rollEnemyDie = (rng) => ENEMY_FACES[rng.int(6)];
