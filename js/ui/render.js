// 畫面：只讀狀態，唔改狀態
import { SIZE, N, E, S, W } from '../map.js';
import { roomById } from '../data/rooms.js';
import { TORCH_MAX } from '../state.js';
import { reachableCells, placingDoors } from '../rules.js';

const $ = (id) => document.getElementById(id);

// 火把條上面嘅效果格（M2 先會觸發）
const SPAWN = [22, 18, 14, 10, 6, 2];
const ENEMY = [20, 16, 12, 8, 4];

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
  $('stats').innerHTML =
    `<span>❤️ <b>${h.hp}</b>/${h.maxHp}</span>` +
    `<span>🎯 <b>${h.focus}</b>/${h.maxFocus}</span>` +
    `<span>👣 <b>${h.movesLeft}</b>/${h.speed}</span>` +
    `<span>🃏 ${s.deck.length}</span>`;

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
        inner += `<span class="walls"></span>${doorsHtml(cell.doors)}`;
        if (h.x === x && h.y === y) inner += `<span class="hero">${h.icon}</span>`;
        inner += `<span class="icon">${room.icon}</span>`;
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
  $('actions').hidden = !!p;
  if (p) {
    const room = roomById(p.roomId);
    $('placing-icon').textContent = room.icon;
    $('placing-name').textContent = room.name;
    $('placing-hint').textContent = p.options.length > 1
      ? `有 ${p.options.length} 個方向擺得落，撳 ⟳ 轉`
      : '只得一個方向擺得落';
    $('btn-rotate').disabled = p.options.length < 2;
  }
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
    $('overlay-text').textContent = '你打低咗 Boss。';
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
