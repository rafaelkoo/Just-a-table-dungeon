// 畫面：只讀狀態，唔改狀態
import { SIZE, N, E, S, W } from '../map.js';
import { cardById } from '../data/rooms.js';
import { heroDef, STAT_NAMES } from '../data/heroes.js';
import { enemyDef } from '../data/enemies.js';
import { lootById, SETS } from '../data/loot.js';
import { spellById } from '../data/spells.js';
import { ACT1, ACT2 } from '../data/torch.js';
import { spaceText, BOSS_HP_START } from '../data/bosses.js';
import { enemiesAt, goblinCount } from '../enemies.js';
import { speedOf, defenseOf, diceFor, setBonus, startingItems } from '../hero.js';
import {
  activeHero, reachableCells, placingDoors, rollPreview, canNudge, canAttack, castChoices, canSearch, canDisarm,
  canRest, freeAction, freeAbilities, canEnterLair, targetCells, torchLeft, rollOptions, rewardOptions, offerCard,
  offerSlot, equipOptions, attackChoices, boss, bossDef, matMoveOptions, canLeaveMat,
} from '../rules.js';

const $ = (id) => document.getElementById(id);
const TORCH_ICON = { g: '👺', e: '⚔️', skull: '💀' };
const TARGET_HEAD = {
  teleport: '🔮 撳一間已揭開嘅房傳送過去（2 🎯）',
  pulley: '⛓️ 撳一間有 goblin 嘅房（4 🎯）',
  heal: '🤲 撳 1 格內有英雄嘅房（2 🎯）',
  hornPick: '📯 撳 4 格內有敵人嘅房',
  hornMove: '📯 撳一間房，將敵人趕去嗰度（最多 2 步）',
  peek: '👁️ 撳一個未揭開嘅位置',
  charge: '💥 撳你要衝去嘅房',
};

function doorsHtml(doors) {
  return (doors & N ? '<span class="door n"></span>' : '') + (doors & E ? '<span class="door e"></span>' : '') +
    (doors & S ? '<span class="door s"></span>' : '') + (doors & W ? '<span class="door w"></span>' : '');
}

export const gearIcons = (h) => [
  ...h.loot.hand.map((x) => lootById(x.id).icon), ...h.loot.garb.map((id) => lootById(id).icon),
  ...h.loot.trinket.map((id) => lootById(id).icon), ...h.loot.spell.map((id) => spellById(id).icon),
].join('');

export function render(s, ui = {}) {
  const act = activeHero(s);
  const show = (id, on) => { $(id).hidden = !on; };

  // 火把
  $('torch-bar').innerHTML = (s.act === 2 ? ACT2 : ACT1).map((t, i) => {
    const cls = ['t', i < s.torch ? 'gone' : '', i === s.torch ? 'now' : '', t ? `fx-${t}` : ''].join(' ');
    return `<i class="${cls}">${TORCH_ICON[t] || ''}</i>`;
  }).join('');
  $('torch-num').textContent = `${torchLeft(s)}`;

  // 英雄卡
  $('heroes').innerHTML = s.heroes.map((h) => {
    const d = heroDef(h.id);
    const on = h === act;
    const sb = setBonus(h);
    const sets = Object.entries(sb.sets).filter(([, n]) => n >= 2).map(([k, n]) => `${SETS[k].name}×${n}`).join(' ');
    const hands = startingItems(h).map((it) => `<span class="${it.covered ? 'covered' : ''}">${it.name}</span>`).join('、');
    return `<div class="hero-card ${on ? 'on' : ''} ${h.unconscious ? 'ko' : ''}">
      <div class="hc-top"><span class="hc-icon">${d.icon}</span><b>${d.name}</b><small>${d.title}</small></div>
      <div class="hc-stats">❤️${h.hp}/${d.maxHp} 🎯${h.focus}/${d.maxFocus} 🛡${defenseOf(h)}${on ? ` 👣${h.movesLeft}/${speedOf(h)}` : ''}</div>
      <div class="hc-dice">💪${diceFor(h, 'str')} 🏃${diceFor(h, 'agi')} 🧠${diceFor(h, 'int')} · ${hands}</div>
      <div class="hc-gear">${gearIcons(h)}${sets ? ` <small>${sets}</small>` : ''}${h.stealth ? ' 🐾' : ''}</div>
    </div>`;
  }).join('');

  // 敵人一覽
  const foes = s.enemies.map((e) => {
    const d = enemyDef(e);
    const extra = e.kind === 'goblin' ? `${e.slot}號 防${d.def}` : e.kind === 'boss' ? `❤️${s.bossMarkers.join('/')} 防${d.def}` : `❤️${e.hp}/${d.hp} 防${d.def}`;
    return `<span class="foe">${d.icon}${d.name} <small>${extra}</small></span>`;
  });
  $('foes').innerHTML = `<span class="foe-count">👺 ${goblinCount(s)}/4 · 守衛 ${s.minionsKilled}/${s.heroes.length} · 🃏${s.deck.length}</span>${foes.join('')}`;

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
        const hs = s.heroes.filter((h) => !h.mat && h.x === x && h.y === y);
        if (hs.length) inner += `<span class="heroes-here">${hs.map((h) => `<span class="${h === act ? 'me' : ''} ${h.unconscious ? 'ko' : ''}">${heroDef(h.id).icon}</span>`).join('')}</span>`;
        const es = enemiesAt(s, x, y);
        if (es.length) inner += `<span class="foes-here">${es.map((e) => enemyDef(e).icon).join('')}</span>`;
        if (s.act === 2 && s.altarMarkers.some((a) => a.x === x && a.y === y)) inner += '<span class="altar-mark">🕯️</span>';
      }
      if (reach.has(k)) cls.push('reach', reach.get(k) === 'reveal' ? 'empty' : '');
      if (targets.has(k)) cls.push('target');
      html += `<button class="${cls.join(' ')}" data-x="${x}" data-y="${y}" aria-label="${label}">${inner}</button>`;
    }
  }
  $('board').innerHTML = html;

  // Boss 板
  show('mat', !!s.lairOpen);
  if (s.lairOpen && bossDef(s)) {
    const bd = bossDef(s);
    const b = boss(s);
    const where = b.mat ? '喺 Boss 板' : '喺地城入面遊蕩';
    $('mat-head').innerHTML = `${bd.icon} <b>${bd.name}</b> · 防 ${bd.def} · 速度 ${bd.speed} · ${where}<small>行動：${bd.actionText}｜🔥：${bd.torchText}｜反擊：近 ${bd.counter.melee.mod !== undefined ? '+' + bd.counter.melee.mod : ''} 遠 +${bd.counter.ranged.mod} 法 ${bd.counter.spell.mod !== undefined ? '+' + bd.counter.spell.mod : `−${bd.counter.spell.focus}🎯`}</small>`;
    $('mat-track').innerHTML = s.bossMarkers.map((v, i) => {
      let row = `<div class="row"><span>❤️${i + 1}</span>`;
      for (let n = 0; n <= BOSS_HP_START; n++) {
        const altar = bd.altars.includes(n);
        const cls = [altar ? 'altar' : '', altar && s.coveredAltars.includes(n) ? 'covered' : '', n === v ? 'here' : ''].join(' ');
        row += `<i class="${cls}">${n === v ? v : altar ? '🕯' : n}</i>`;
      }
      return row + '</div>';
    }).join('');
    const can = new Set(matMoveOptions(s));
    $('mat-spaces').innerHTML = bd.spaces.map((sp, i) => {
      const who = s.heroes.filter((h) => h.mat && h.space === i).map((h) => heroDef(h.id).icon).join('');
      return `<button class="space ${sp.entrance ? 'entrance' : ''} ${can.has(i) ? 'can' : ''}" data-space="${i}" ${can.has(i) ? '' : 'disabled'}><span class="who">${who}</span>${spaceText(sp)}</button>`;
    }).join('');
    const onMat = s.enemies.filter((e) => e.mat).map((e) => enemyDef(e).icon).join(' ');
    $('mat-foot').textContent = `板上敵人：${onMat || '冇'} · 地城仲有 ${s.altarMarkers.length} 個祭壇標記（🕯️）· 血條橙色格係祭壇，綠色已遮住`;
    $('btn-leave-mat').hidden = !act.mat;
    $('btn-leave-mat').disabled = !canLeaveMat(s);
  }

  // 擺卡
  show('placing', !!p);
  if (p) {
    const c = cardById(p.card);
    $('placing-head').innerHTML = `${c.icon} <b>${c.name}</b>${p.options.length > 1 ? ` · 有 ${p.options.length} 個方向` : ''}`;
    $('btn-rotate').disabled = p.options.length < 2;
  }

  // 擲骰
  const r = s.roll;
  show('roll', !!r);
  if (r) {
    const pv = rollPreview(s);
    const d = heroDef(act.id);
    const isAtk = r.kind === 'attack';
    $('roll-head').innerHTML = `${d.icon} ${d.name} · ${r.label}<br><small>${STAT_NAMES[r.stat]} ${r.dice.length} 粒骰${r.mod ? `，修正 ${r.mod > 0 ? '+' : ''}${r.mod}` : ''}${r.bonusNote ? `（${r.bonusNote}）` : ''} · ${isAtk ? `總數要大過防禦 <b>${r.target}</b>` : `目標 <b>${r.target}</b>`}${r.kind === 'cast' ? `，成功用 ${r.cast.cost} 🎯` : ''}</small>`;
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
    res.textContent = isAtk
      ? (pv.damage ? `總數 ${pv.total} − 防禦 ${r.target} = ${pv.damage} 傷害` : `總數 ${pv.total}，打唔入（要大過 ${r.target}）`)
      : `總數 ${pv.total}：${pv.pass ? '成功' : `失敗${r.failText ? `，${r.failText}` : ''}`}`;
    $('roll-opts').innerHTML = rollOptions(s).map((o) => `<button class="btn ${o.on ? 'on' : ''}" data-opt="${o.key}" ${o.ok ? '' : 'disabled'}>${o.on ? '✓ ' : ''}${o.label}</button>`).join('');
    $('roll-note').textContent = `▲▼ 每次用 2 🎯（而家 ${act.focus}）。1 同 2 嘅骰可以加落結果度。`;
  }

  // 揀格
  show('targeting', !!s.targeting);
  if (s.targeting) $('targeting-head').textContent = TARGET_HEAD[s.targeting.kind] || '揀一格';

  // 法術之後嘅選擇
  show('choice', s.phase === 'choice');

  // 獎勵
  show('reward', s.phase === 'reward');
  if (s.phase === 'reward') {
    const rw = s.rewards[0];
    const what = { any: '戰利品或者法術', loot: '戰利品', spell: '法術' }[rw.what];
    $('reward-head').innerHTML = `🎁 ${heroDef(act.id).name}${rw.type === 'discover' ? '發現' : '可以喺棄牌區撿'}${what}${s.rewards.length > 1 ? `（仲有 ${s.rewards.length - 1} 個）` : ''}`;
    $('reward-list').innerHTML = rewardOptions(s).map((o, i) => `<button class="btn" data-reward="${i}">${o.label}</button>`).join('');
  }

  // 裝備
  show('equip', s.phase === 'equip');
  if (s.phase === 'equip') {
    const c = offerCard(s);
    const slot = offerSlot(s);
    const extra = slot === 'spell' ? `${STAT_NAMES[c.stat]} ${c.target}，成功用 ${c.cost} 🎯` : { hand: '手', garb: '身', trinket: '飾物' }[slot];
    $('equip-head').innerHTML = `<div class="card-info">${c.icon} <b>${c.name}</b> <small>（${extra}）</small><br>${c.text}${c.set ? `<br><small>${SETS[c.set].name}套裝：${SETS[c.set].text}</small>` : ''}</div>`;
    $('equip-list').innerHTML = equipOptions(s).map((o, i) => `<button class="btn" data-equip="${i}">${o.label}</button>`).join('');
  }

  // 通用揀選（攻擊、施法、目標、棄裝備）
  const attackPick = s.phase === 'attackPick';
  show('pick', !!ui.pick || attackPick);
  if (attackPick) {
    $('pick-head').textContent = `揀武器同目標（+${s.pendingAttack.bonus}）`;
    $('pick-list').innerHTML = attackChoices(s, s.pendingAttack.type).map((c) => `<button class="btn" data-attack="${c.key}" ${c.ok ? '' : 'disabled'}>${c.label}</button>`).join('') || '<p>冇目標</p>';
  } else if (ui.pick) {
    $('pick-head').textContent = ui.pick.title;
    $('pick-list').innerHTML = ui.pick.items.map((it, i) => `<button class="btn" data-pick="${i}" ${it.ok === false ? 'disabled' : ''}>${it.label}${it.sub ? `<small>${it.sub}</small>` : ''}</button>`).join('');
  }

  // 主要掣
  const busy = s.phase !== 'play' || !!ui.pick;
  show('actions', !busy && !['lost', 'won'].includes(s.phase));
  $('btn-attack').disabled = !canAttack(s);
  $('btn-cast').disabled = !castChoices(s).length;
  const disarmable = canDisarm(s);
  $('btn-room').textContent = disarmable ? '🔧 拆' : '🔍 搜索';
  $('btn-room').disabled = !(disarmable || canSearch(s));
  $('btn-rest').disabled = !canRest(s);
  const fa = freeAction(s);
  const free = [];
  if (fa) free.push(`<button class="btn" data-free="room" ${fa.ok ? '' : 'disabled'} title="${fa.ok ? fa.hint : fa.reason}">✨ ${fa.label}</button>`);
  for (const a of freeAbilities(s)) free.push(`<button class="btn" data-free="${a.id}" ${a.ok ? '' : 'disabled'} title="${a.ok ? a.text : a.reason}">${a.icon} ${a.name}</button>`);
  $('free-row').innerHTML = free.join('');
  $('btn-lair').hidden = !s.lairDoor || s.minionsKilled < s.heroes.length || act.mat;
  $('btn-lair').textContent = s.lairOpen ? '🏰 上 Boss 板' : '🏰 入巢穴（開始 Act 2）';
  $('btn-lair').disabled = !canEnterLair(s);
  $('btn-end').disabled = s.phase !== 'play';
  $('btn-end').textContent = `完結 ${heroDef(act.id).name} 嘅回合 ▸`;

  $('log').innerHTML = s.log.slice(-40).reverse().map((l) => `<p>${l.text}</p>`).join('');
  $('seed').textContent = `Seed ${s.seed}`;
  $('owed').textContent = `🎒 ${s.lootDeck.length} 📜 ${s.spellDeck.length} · 棄牌區 ${s.lootDiscard.length + s.spellDiscard.length}`;

  const ov = $('overlay');
  ov.hidden = !(s.phase === 'lost' || s.phase === 'won');
  if (s.phase === 'lost') { $('overlay-title').textContent = '冒險失敗'; $('overlay-text').textContent = s.lostReason; }
  if (s.phase === 'won') { $('overlay-title').textContent = '🏆 勝利！'; $('overlay-text').textContent = `你哋喺第 ${s.turn} 輪打低咗 ${bossDef(s).name}，火把仲剩 ${torchLeft(s)} 格。`; }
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
