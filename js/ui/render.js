// 畫面：只讀狀態，唔改狀態
import { SIZE, N, E, S, W } from '../map.js';
import { cardById } from '../data/rooms.js';
import { heroDef, STAT_NAMES } from '../data/heroes.js';
import { enemyDef } from '../data/enemies.js';
import { ACT1 } from '../data/torch.js';
import { enemiesAt, goblinCount } from '../enemies.js';
import {
  activeHero, reachableCells, placingDoors, rollPreview, canNudge, attackTargets, canSearch, canDisarm,
  canRest, freeAction, canEnterLair, targetCells, torchLeft,
} from '../rules.js';

const $ = (id) => document.getElementById(id);
const TORCH_ICON = { g: '👺', e: '⚔️', skull: '💀' };

function doorsHtml(doors) {
  return (doors & N ? '<span class="door n"></span>' : '') + (doors & E ? '<span class="door e"></span>' : '') +
    (doors & S ? '<span class="door s"></span>' : '') + (doors & W ? '<span class="door w"></span>' : '');
}

export function render(s, ui = {}) {
  const act = activeHero(s);

  // 火把：已燒過嘅格變暗；下一格亮起
  $('torch-bar').innerHTML = ACT1.map((t, i) => {
    const cls = ['t', i < s.torch ? 'gone' : '', i === s.torch ? 'now' : '', i === s.torchStart ? 'start' : '', t ? `fx-${t}` : ''].join(' ');
    return `<i class="${cls}">${TORCH_ICON[t] || ''}</i>`;
  }).join('');
  $('torch-num').textContent = `${torchLeft(s)}`;

  // 英雄
  $('heroes').innerHTML = s.heroes.map((h) => {
    const d = heroDef(h.id);
    const on = h === act;
    return `<div class="hero-card ${on ? 'on' : ''} ${h.unconscious ? 'ko' : ''}">
      <div class="hc-top"><span class="hc-icon">${d.icon}</span><b>${d.name}</b><small>${d.title}</small></div>
      <div class="hc-stats">❤️${h.hp}/${d.maxHp} 🎯${h.focus}/${d.maxFocus} 🛡${d.def}${on ? ` 👣${h.movesLeft}` : ''}</div>
      <div class="hc-dice">💪${d.str} 🏃${d.agi} 🧠${d.int} · ${d.weapon.name}${d.weapon.mod ? (d.weapon.mod > 0 ? '+' : '') + d.weapon.mod : ''}</div>
    </div>`;
  }).join('');

  // 敵人一覽
  const foes = s.enemies.map((e) => {
    const d = enemyDef(e);
    const extra = e.kind === 'goblin' ? `${e.slot}號 防${d.def}` : `❤️${e.hp}/${d.hp} 防${d.def}`;
    return `<span class="foe">${d.icon}${d.name} <small>${extra}</small></span>`;
  });
  $('foes').innerHTML = `<span class="foe-count">👺 ${goblinCount(s)}/4 · 守衛 ${s.minionsKilled}/${s.heroes.length}</span>${foes.join('')}`;

  // 地圖
  const reach = new Map(reachableCells(s).map((c) => [`${c.x},${c.y}`, c.kind]));
  const targets = new Set(targetCells(s).map((c) => `${c.x},${c.y}`));
  const p = s.placing;
  let html = '';
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const cell = s.grid[y][x];
      const k = `${x},${y}`;
      const cls = ['cell'];
      let inner = '';
      let label = '未探索';
      const showCard = cell ? cardById(cell.card) : p && p.x === x && p.y === y ? cardById(p.card) : null;
      if (showCard) {
        const doors = cell ? cell.doors : placingDoors(s);
        cls.push('room');
        if (!cell) cls.push('preview');
        if (cell?.disarmed) cls.push('used');
        if (showCard.trap && !cell?.disarmed) cls.push('trap');
        label = showCard.name;
        inner += `<span class="walls"></span>${doorsHtml(doors)}<span class="icon">${showCard.icon}</span>`;
        const hs = s.heroes.filter((h) => h.x === x && h.y === y);
        if (hs.length) inner += `<span class="heroes-here">${hs.map((h) => `<span class="${h === act ? 'me' : ''} ${h.unconscious ? 'ko' : ''}">${heroDef(h.id).icon}</span>`).join('')}</span>`;
        const es = enemiesAt(s, x, y);
        if (es.length) inner += `<span class="foes-here">${es.map((e) => enemyDef(e).icon).join('')}</span>`;
      }
      if (reach.has(k)) cls.push('reach', reach.get(k) === 'reveal' ? 'empty' : '');
      if (targets.has(k)) cls.push('target');
      html += `<button class="${cls.join(' ')}" data-x="${x}" data-y="${y}" aria-label="${label}">${inner}</button>`;
    }
  }
  $('board').innerHTML = html;

  // 面板
  const show = (id, on) => { $(id).hidden = !on; };
  show('placing', !!p);
  if (p) {
    const c = cardById(p.card);
    $('placing-head').innerHTML = `${c.icon} <b>${c.name}</b>${p.options.length > 1 ? ` · 有 ${p.options.length} 個方向` : ''}`;
    $('btn-rotate').disabled = p.options.length < 2;
  }

  const r = s.roll;
  show('roll', !!r);
  if (r) {
    const pv = rollPreview(s);
    const d = heroDef(act.id);
    $('roll-head').innerHTML = `${d.icon} ${d.name} · ${r.label}<br><small>${STAT_NAMES[r.stat]} ${r.dice.length} 粒骰${r.mod ? `，修正 ${r.mod > 0 ? '+' : ''}${r.mod}` : ''} · ${r.kind === 'attack' ? `總數要大過防禦 <b>${r.target}</b>` : `目標 <b>${r.target}</b>`}</small>`;
    $('dice').innerHTML = r.dice.map((v, i) => {
      const role = i === pv.resultIdx ? 'result' : pv.used.includes(i) ? 'plus' : 'spare';
      const gain = role === 'spare' && pv.pass ? (v <= 4 ? '+🎯' : v === 6 ? '+❤️' : '') : '';
      return `<div class="die-wrap">
        <button class="nudge" data-die="${i}" data-dir="1" ${canNudge(s, i, 1) ? '' : 'disabled'}>▲</button>
        <span class="die ${role}">${v}${v <= 2 ? '<sup>+</sup>' : ''}</span>
        <button class="nudge" data-die="${i}" data-dir="-1" ${canNudge(s, i, -1) ? '' : 'disabled'}>▼</button>
        <small class="gain">${gain}</small>
      </div>`;
    }).join('') + (r.enemyDie !== undefined ? `<div class="die-wrap enemy"><small>敵人骰</small><span class="die enemy-die">${r.enemyDie === 'shield' ? '🛡️' : r.enemyDie === 'torch' ? '🔥' : r.enemyDie}</span></div>` : '');
    const res = $('roll-result');
    res.className = `roll-result ${pv.pass ? 'pass' : 'fail'}`;
    res.textContent = r.kind === 'attack'
      ? (pv.damage ? `總數 ${pv.total} − 防禦 ${r.target} = ${pv.damage} 傷害` : `總數 ${pv.total}，打唔入（要大過 ${r.target}）`)
      : `總數 ${pv.total}：${pv.pass ? '成功' : `失敗${r.failText ? `，${r.failText}` : ''}`}`;
    $('roll-note').textContent = `▲▼ 每次用 2 🎯（而家 ${act.focus}）。1 同 2 嘅骰可以加落結果度。`;
  }

  show('targeting', !!s.targeting);
  if (s.targeting) $('targeting-head').textContent = s.targeting.kind === 'teleport' ? '🔮 撳一間已揭開嘅房傳送過去（2 🎯）' : '⛓️ 撳一間有 goblin 嘅房（4 🎯）';

  show('pick', !!ui.picking);
  if (ui.picking) {
    $('pick-list').innerHTML = attackTargets(s).map((e) => {
      const d = enemyDef(e);
      return `<button class="btn" data-enemy="${e.id}">${d.icon} ${d.name}（防 ${d.def}${e.kind === 'minion' ? `，❤️${e.hp}` : ''}）</button>`;
    }).join('');
  }

  const busy = !!(p || r || s.targeting || ui.picking);
  show('actions', !busy);
  $('btn-attack').disabled = !attackTargets(s).length;
  const disarmable = canDisarm(s);
  $('btn-room').textContent = disarmable ? '🔧 拆陷阱' : '🔍 搜索';
  $('btn-room').disabled = !(disarmable || canSearch(s));
  $('btn-rest').disabled = !canRest(s);
  const fa = freeAction(s);
  $('btn-free').hidden = !fa;
  if (fa) { $('btn-free').textContent = `✨ ${fa.label}（免費）`; $('btn-free').disabled = !fa.ok; $('btn-free').title = fa.ok ? fa.hint : fa.reason; }
  $('btn-lair').hidden = !s.lairDoor || s.minionsKilled < s.heroes.length;
  $('btn-lair').disabled = !canEnterLair(s);
  $('btn-end').disabled = s.phase !== 'play';
  $('btn-end').textContent = `完結 ${heroDef(act.id).name} 嘅回合 ▸`;

  $('log').innerHTML = s.log.slice(-40).reverse().map((l) => `<p>${l.text}</p>`).join('');
  $('seed').textContent = `Seed ${s.seed}`;
  $('owed').textContent = s.lootOwed || s.spellOwed ? `🎁 待領：戰利品 ${s.lootOwed}、法術 ${s.spellOwed}` : '';

  const ov = $('overlay');
  ov.hidden = !(s.phase === 'lost' || s.phase === 'act1done');
  if (s.phase === 'lost') { $('overlay-title').textContent = '冒險失敗'; $('overlay-text').textContent = s.lostReason; }
  if (s.phase === 'act1done') { $('overlay-title').textContent = 'Act 1 完成！'; $('overlay-text').textContent = `第 ${s.turn} 輪入到巢穴，火把仲剩 ${torchLeft(s)} 格。Boss 戰喺 P3 先有。`; }
}

let toastTimer;
export function toast(msg) {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

