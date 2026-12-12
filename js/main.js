// 入口：接駁畫面同規則
import { newGame } from './state.js';
import { randomSeed } from './rng.js';
import { moveHero, rotatePlacing, confirmPlacing, endTurn, startAttack, bumpRoll, resolveRoll, rest, interact } from './rules.js';
import { render, toast } from './ui/render.js';
import { save, load, clearSave } from './storage.js';

// 網址有 ?seed= 就開新局；否則讀返上次未完嘅一局
const params = new URLSearchParams(location.search);
const urlSeed = Number(params.get('seed'));
let state = (!urlSeed && load()) || newGame(urlSeed || randomSeed());

const update = () => {
  render(state);
  if (state.phase === 'won' || state.phase === 'lost') clearSave();
  else save(state);
};

document.getElementById('board').addEventListener('click', (e) => {
  const btn = e.target.closest('.cell');
  if (!btn || state.phase !== 'play') return;
  const x = Number(btn.dataset.x), y = Number(btn.dataset.y);
  if (x === state.hero.x && y === state.hero.y) return;
  const r = moveHero(state, x, y);
  if (!r.ok) toast(r.reason);
  update();
});

document.getElementById('btn-rotate').addEventListener('click', () => { rotatePlacing(state); update(); });
document.getElementById('btn-confirm').addEventListener('click', () => { confirmPlacing(state); update(); });
const act = (fn) => () => { const r = fn(state); if (r && !r.ok) toast(r.reason); update(); };
document.getElementById('btn-attack').addEventListener('click', act(startAttack));
document.getElementById('btn-rest').addEventListener('click', act(rest));
document.getElementById('btn-interact').addEventListener('click', act(interact));
document.getElementById('btn-bump').addEventListener('click', act(bumpRoll));
document.getElementById('btn-resolve').addEventListener('click', act(resolveRoll));
document.getElementById('btn-end').addEventListener('click', () => { endTurn(state); update(); });

const restart = (ask) => {
  if (ask && state.phase !== 'won' && state.phase !== 'lost' && state.turn > 1 && !confirm('放棄呢局，開新一局？')) return;
  clearSave();
  state = newGame(randomSeed());
  history.replaceState(null, '', location.pathname);
  update();
};
document.getElementById('btn-new').addEventListener('click', () => restart(true));
document.getElementById('btn-again').addEventListener('click', () => restart(false));

update();

// 除錯用：喺 console 打 __game() 睇狀態
window.__game = () => state;
window.__render = update;
