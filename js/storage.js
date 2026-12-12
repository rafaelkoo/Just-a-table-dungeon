// 存檔：只係方便，放喺呢部機嘅 localStorage；有錯就當冇存檔
import { makeRng } from './rng.js';

const KEY = 'jatd-save-v2'; // v2 = 原作規則

export function save(s) {
  try {
    const { rng, ...rest } = s;
    localStorage.setItem(KEY, JSON.stringify({ ...rest, rngState: rng.getState() }));
  } catch { /* 私密模式或者冇位：唔存 */ }
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (data.v !== 2 || ['won', 'lost', 'act1done'].includes(data.phase)) return null;
    const rng = makeRng(data.seed);
    rng.setState(data.rngState);
    delete data.rngState;
    return { ...data, rng };
  } catch {
    return null;
  }
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch { /* 冇所謂 */ }
}
