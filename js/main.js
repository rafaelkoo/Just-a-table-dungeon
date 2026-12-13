// 入口：接駁畫面同規則
import { newGame } from './state.js';
import { randomSeed } from './rng.js';
import { lootById } from './data/loot.js';
import { spellById } from './data/spells.js';
import { STAT_NAMES } from './data/heroes.js';
import { enemyDef } from './data/enemies.js';
import {
  moveHero, rotatePlacing, confirmPlacing, endTurn, startAttack, attackChoices, resolveRoll, nudgeDie, rest, search,
  disarm, canDisarm, useFree, chooseTarget, cancelTargeting, enterLair, activeHero, castChoices, startCast,
  toggleRollOption, takeReward, equipOffer, makeChoice, useAbility, discardGear, cancelAttackPick, moveOnMat, leaveMat,
} from './rules.js';
import { render, toast } from './ui/render.js';
import { save, load, clearSave } from './storage.js';

// 網址有 ?seed= 就開新局；否則讀返上次未完嘅一局
const params = new URLSearchParams(location.search);
const urlSeed = Number(params.get('seed'));
let state = (!urlSeed && load()) || newGame(urlSeed || randomSeed());
const ui = { pick: null };

const update = () => {
  render(state, ui);
  if (state.phase === 'lost' || state.phase === 'won') clearSave();
  else save(state);
};
const $ = (id) => document.getElementById(id);
const act = (fn) => () => { const r = fn(state); if (r && r.ok === false) toast(r.reason); update(); };
const openPick = (title, items) => { ui.pick = { title, items }; update(); };
const closePick = () => { ui.pick = null; };
const run = (fn) => { const r = fn(); if (r && r.ok === false) toast(r.reason); };

$('board').addEventListener('click', (e) => {
  const btn = e.target.closest('.cell');
  if (!btn || ui.pick) return;
  const x = Number(btn.dataset.x), y = Number(btn.dataset.y);
  if (state.phase === 'targeting') run(() => chooseTarget(state, x, y));
  else if (state.phase === 'play') {
    const h = activeHero(state);
    if (x === h.x && y === h.y) return;
    run(() => moveHero(state, x, y));
  }
  update();
});

$('dice').addEventListener('click', (e) => {
  const b = e.target.closest('.nudge');
  if (!b) return;
  nudgeDie(state, Number(b.dataset.die), Number(b.dataset.dir));
  update();
});
$('roll-opts').addEventListener('click', (e) => {
  const b = e.target.closest('[data-opt]');
  if (!b) return;
  toggleRollOption(state, b.dataset.opt);
  update();
});

$('btn-rotate').addEventListener('click', act(rotatePlacing));
$('btn-confirm').addEventListener('click', act(confirmPlacing));
$('btn-resolve').addEventListener('click', act(resolveRoll));
$('btn-rest').addEventListener('click', act(rest));
$('btn-room').addEventListener('click', act((s) => (canDisarm(s) ? disarm(s) : search(s))));
$('btn-lair').addEventListener('click', act(enterLair));
$('btn-end').addEventListener('click', act(endTurn));
$('btn-cancel-target').addEventListener('click', act(cancelTargeting));
$('mat-spaces').addEventListener('click', (e) => {
  const b = e.target.closest('[data-space]');
  if (!b || state.phase !== 'play') return;
  run(() => moveOnMat(state, Number(b.dataset.space)));
  update();
});
$('btn-leave-mat').addEventListener('click', act(leaveMat));
$('btn-choice-move').addEventListener('click', act((s) => makeChoice(s, 'move')));
$('btn-choice-act').addEventListener('click', act((s) => makeChoice(s, 'act')));

$('reward-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-reward]');
  if (b) { takeReward(state, Number(b.dataset.reward)); update(); }
});
$('equip-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-equip]');
  if (b) { equipOffer(state, Number(b.dataset.equip)); update(); }
});

$('free-row').addEventListener('click', (e) => {
  const b = e.target.closest('[data-free]');
  if (!b) return;
  run(() => (b.dataset.free === 'room' ? useFree(state) : useAbility(state, b.dataset.free)));
  update();
});

// 攻擊：列出所有武器 × 目標
$('btn-attack').addEventListener('click', () => {
  const list = attackChoices(state);
  if (list.length === 1) { run(() => startAttack(state, list[0].key)); update(); return; }
  openPick('揀武器同目標', list.map((c) => ({ label: c.label, ok: c.ok, run: () => startAttack(state, c.key) })));
});

// 施法：先揀法術，再揀目標
$('btn-cast').addEventListener('click', () => {
  const list = castChoices(state);
  openPick('揀法術或者能力', list.map((c) => ({
    label: `${c.icon} ${c.name}${c.short && c.ok ? '（⚠️ 專注唔夠，要靠擲骰攞返）' : ''}`, sub: `${STAT_NAMES[c.stat]} ${c.target}，${c.cost} 🎯 · ${c.ok ? c.text : c.reason}`, ok: c.ok,
    run: () => {
      if (c.targets && c.targets.length > 1 && c.effect.targets !== 2) {
        openPick(`${c.name}：揀目標`, c.targets.map((t) => ({ label: `${enemyDef(t).icon} ${enemyDef(t).name}${t.kind === 'minion' ? `（❤️${t.hp}）` : ''}`, run: () => startCast(state, c.key, t.id) })));
        return 'keep';
      }
      return startCast(state, c.key);
    },
  })));
});

// 裝備：睇同棄
$('btn-gear').addEventListener('click', () => {
  const h = activeHero(state);
  const items = [];
  for (const slot of ['hand', 'garb', 'trinket', 'spell']) {
    h.loot[slot].forEach((x, i) => {
      const id = slot === 'hand' ? x.id : x;
      const c = slot === 'spell' ? spellById(id) : lootById(id);
      const sub = slot === 'spell' ? `${STAT_NAMES[c.stat]} ${c.target}，${c.cost} 🎯 · ${c.text}` : c.text;
      items.push({ label: `棄掉 ${c.icon} ${c.name}`, sub, run: () => discardGear(state, slot, i) });
    });
  }
  if (!items.length) { toast('未有任何裝備'); return; }
  openPick('身上裝備（撳一件就棄掉，係免費行動）', items);
});

$('pick-list').addEventListener('click', (e) => {
  const atk = e.target.closest('[data-attack]');
  if (atk) { run(() => startAttack(state, atk.dataset.attack)); update(); return; }
  const b = e.target.closest('[data-pick]');
  if (!b || !ui.pick) return;
  const it = ui.pick.items[Number(b.dataset.pick)];
  closePick();
  const r = it.run();
  if (r === 'keep') return;
  if (r && r.ok === false) toast(r.reason);
  update();
});
$('btn-cancel-pick').addEventListener('click', () => {
  if (state.phase === 'attackPick') cancelAttackPick(state);
  closePick();
  update();
});

const restart = (ask) => {
  if (ask && state.phase !== 'lost' && state.phase !== 'won' && state.turn > 1 && !confirm('放棄呢局，開新一局？')) return;
  clearSave();
  state = newGame(randomSeed());
  ui.pick = null;
  history.replaceState(null, '', location.pathname);
  update();
};
$('btn-new').addEventListener('click', () => restart(true));
$('btn-again').addEventListener('click', () => restart(false));

update();

// 除錯用：喺 console 打 __game() 睇狀態
window.__game = () => state;
window.__render = update;
