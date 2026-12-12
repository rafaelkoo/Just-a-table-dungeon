// 畫面：只讀狀態，唔改狀態
import { SIZE, N, E, S, W } from '../map.js';
import { roomById } from '../data/rooms.js';
import { TORCH_MAX } from '../state.js';
import { reachableCells, placingDoors, canAttack, canRest, canBump, rollPreview, canInteract, interaction } from '../rules.js';
import { SPAWN_MARKS as SPAWN, ENEMY_MARKS as ENEMY } from '../torch.js';
import { enemiesAt, foeInfo } from '../combat.js';
import { ENEMIES } from '../data/enemies.js';

const $ = (id) => document.getElementById(id);


function doorsHtml(doors) {
  return (doors & N ? '<span class="door n"></span>' : '') +
    (doors & E ? '<span class="door e"></span>' : '') +
    (doors & S ? '<span class="door s"></span>' : '') +
    (doors & W ? '<span class="door w"></span>' : '');
}

export function render(s) {
  // 火把
  const bar = $('torch-bar');
  let barHtml = '';
  for (let i = 1; i <= TORCH_MAX; i++) {
    const cls = [i <= s.torch ? 'lit' : '', SPAWN.includes(i) ? 'mark' : '', ENEMY.includes(i) ? 'mark enemy' : ''].join(' ');
    barHtml += `<i class="${cls}"></i>`;
  }
  bar.innerHTML = barHtml;
  $('torch-num').textContent = `${s.torch}/${TORCH_MAX}`;

  const h = s.hero;
  const boss = s.enemies.find((e) => e.type === 'boss');
  $('stats').innerHTML =
    `<span>❤️ <b>${h.hp}</b>/${h.maxHp}</span>` +
    `<span>🎯 <b>${h.focus}</b>/${h.maxFocus}</span>` +
    `<span>👣 <b>${h.movesLeft}</b>/${h.speed}</span>` +
    `<span>🃏 ${s.deck.length}</span>` +
    (boss ? `<span>🐉 <b>${boss.hp}</b>/${ENEMIES.boss.hp}</span>` : `<span>💀 ${s.minionsKilled}/3</span>`);

  // 地圖
  const reach = new Map(reachableCells(s).map((c) => [`${c.x},${c.y}`, c.kind]));
  const p = s.placing;
  let html = '';
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const cell = s.grid[y][x];
      const key = `${x},${y}`;
      const cls = ['cell'];
      let inner = '';
      if (cell) {
        const room = roomById(cell.roomId);
        cls.push('room');
        if (cell.used || cell.disarmed) cls.push('used');
        inner += `<span class="walls"></span>${doorsHtml(cell.doors)}`;
        if (h.x === x && h.y === y) inner += `<span class="hero">${h.icon}</span>`;
        inner += `<span class="icon">${room.icon}</span>`;
        const foes = enemiesAt(s, x, y);
        if (foes.length) inner += `<span class="foes">${foes.map((e) => foeInfo(e).icon).join('')}</span>`;
      } else if (p && p.x === x && p.y === y) {
        const room = roomById(p.roomId);
        cls.push('room', 'preview');
        inner += `<span class="walls"></span>${doorsHtml(placingDoors(s))}<span class="icon">${room.icon}</span>`;
      }
      if (reach.has(key)) cls.push('reach', reach.get(key) === 'reveal' ? 'empty' : '');
      const label = cell ? roomById(cell.roomId).name : '未探索';
      html += `<button class="${cls.join(' ')}" data-x="${x}" data-y="${y}" aria-label="${label}">${inner}</button>`;
    }
  }
  $('board').innerHTML = html;

  // 擺房面板
  const panel = $('placing');
  panel.hidden = !p;
  if (p) {
    const room = roomById(p.roomId);
    $('placing-icon').textContent = room.icon;
    $('placing-name').textContent = room.name;
    $('placing-hint').textContent = p.options.length > 1
      ? `有 ${p.options.length} 個方向擺得落，撳 ⟳ 轉`
      : '只得一個方向擺得落';
    $('btn-rotate').disabled = p.options.length < 2;
  }
  // 擲骰面板
  const r = s.roll;
  $('roll').hidden = !r;
  $('actions').hidden = !!p || !!r;
  if (r) {
    const ev = rollPreview(s);
    const statName = { str: '力量', agi: '敏捷', int: '智力' }[r.stat];
    $('roll-head').innerHTML = `${statName}檢定 · ${r.label} · 目標 <b>${r.target}</b>${r.crit ? `（≥ ${r.target + 2} 扣 2）` : ''}`;
    $('dice').innerHTML = r.dice.map((d, i) => {
      const kept = i === ev.keptIdx;
      const val = kept ? ev.kept : d;
      const cls = ['die', kept ? 'kept' : '', !kept && d === 6 ? 'six' : ''].join(' ');
      const style = r.bonus ? ' style="animation:none"' : '';
      return `<span class="${cls}"${style}>${val}${kept && r.bonus ? `<sup>+${r.bonus}</sup>` : ''}</span>`;
    }).join('');
    const pass = ev.kept >= r.target;
    const res = $('roll-result');
    res.className = `roll-result ${pass ? 'pass' : 'fail'}`;
    res.textContent = !pass ? r.failText : (r.crit && ev.kept >= r.target + 2 ? r.critText : r.passText);
    $('btn-bump').disabled = !canBump(s);
  }
  $('btn-attack').disabled = !canAttack(s);
  $('btn-rest').disabled = !canRest(s);
  const it = interaction(s);
  const ib = $('btn-interact');
  ib.textContent = it ? `${it.icon} ${it.label}` : '✋ 互動';
  ib.title = it ? it.hint : '呢間房冇嘢做';
  ib.disabled = !canInteract(s);
  $('btn-end').disabled = s.phase !== 'play';

  // 紀錄（新嘅喺上面）
  $('log').innerHTML = s.log.slice(-30).reverse().map((l) => `<p>${l.text}</p>`).join('');
  $('seed').textContent = `Seed ${s.seed}`;

  // 輸贏
  const ov = $('overlay');
  ov.hidden = !(s.phase === 'lost' || s.phase === 'won');
  if (s.phase === 'lost') {
    $('overlay-title').textContent = '冒險失敗';
    $('overlay-text').textContent = s.lostReason;
  } else if (s.phase === 'won') {
    $('overlay-title').textContent = '勝利！';
    $('overlay-text').textContent = `你喺第 ${s.turn} 回合打低咗 Boss，火把仲剩 ${s.torch} 格。`;
  }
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
