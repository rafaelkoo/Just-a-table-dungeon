// 入口：接駁畫面同規則
import { newGame } from './state.js';
import { randomSeed } from './rng.js';
import {
  moveHero, rotatePlacing, confirmPlacing, endTurn, startAttack, attackTargets, resolveRoll, nudgeDie,
  rest, search, disarm, canDisarm, useFree, chooseTarget, cancelTargeting, enterLair, activeHero,
} from './rules.js';
import { render, toast } from './ui/render.js';
import { save, load, clearSave } from './storage.js';

// 網址有 ?seed= 就開新局；否則讀返上次未完嘅一局
const params = new URLSearchParams(location.search);
const urlSeed = Number(params.get('seed'));
let state = (!urlSeed && load()) || newGame(urlSeed || randomSeed());
const ui = { picking: false };

const update = () => {
  render(state, ui);
  if (state.phase === 'lost' || state.phase === 'act1done') clearSave();
  else save(state);
};
const $ = (id) => document.getElementById(id);
const act = (fn) => () => { const r = fn(state); if (r && r.ok === false) toast(r.reason); update(); };

$('board').addEventListener('click', (e) => {
  const btn = e.target.closest('.cell');
  if (!btn) return;
  const x = Number(btn.dataset.x), y = Number(btn.dataset.y);
  if (state.phase === 'targeting') {
    const r = chooseTarget(state, x, y);
    if (!r.ok) toast(r.reason);
  } else if (state.phase === 'play') {
    const h = activeHero(state);
    if (x === h.x && y === h.y) return;
    const r = moveHero(state, x, y);
    if (!r.ok) toast(r.reason);
  }
  update();
});

$('dice').addEventListener('click', (e) => {
  const b = e.target.closest('.nudge');
  if (!b) return;
  nudgeDie(state, Number(b.dataset.die), Number(b.dataset.dir));
  update();
});

$('btn-rotate').addEventListener('click', act(rotatePlacing));
$('btn-confirm').addEventListener('click', act(confirmPlacing));
$('btn-resolve').addEventListener('click', act(resolveRoll));
$('btn-rest').addEventListener('click', act(rest));
$('btn-room').addEventListener('click', act((s) => (canDisarm(s) ? disarm(s) : search(s))));
$('btn-free').addEventListener('click', act(useFree));
$('btn-lair').addEventListener('click', act(enterLair));
$('btn-end').addEventListener('click', act(endTurn));
$('btn-cancel-target').addEventListener('click', act(cancelTargeting));

// 攻擊：同房得一隻就直接打；多過一隻就俾你揀
$('btn-attack').addEventListener('click', () => {
  const t = attackTargets(state);
  if (t.length > 1) ui.picking = true;
  else { const r = startAttack(state); if (!r.ok) toast(r.reason); }
  update();
});
$('pick-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-enemy]');
  if (!b) return;
  ui.picking = false;
  startAttack(state, b.dataset.enemy);
  update();
});
$('btn-cancel-pick').addEventListener('click', () => { ui.picking = false; update(); });

const restart = (ask) => {
  if (ask && state.phase !== 'lost' && state.phase !== 'act1done' && state.turn > 1 && !confirm('放棄呢局，開新一局？')) return;
  clearSave();
  state = newGame(randomSeed());
  ui.picking = false;
  history.replaceState(null, '', location.pathname);
  update();
};
$('btn-new').addEventListener('click', () => restart(true));
$('btn-again').addEventListener('click', () => restart(false));

update();

// 除錯用：喺 console 打 __game() 睇狀態
window.__game = () => state;
window.__render = update;
