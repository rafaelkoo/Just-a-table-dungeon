// 遊戲狀態：所有嘢集中喺一個 object；規則邏輯唔掂 DOM
import { makeRng } from './rng.js';
import { emptyGrid, CENTER } from './map.js';
import { ENTRANCE, LAIR_DOOR, MINION_ENCOUNTERS, ROOMS, DECK_A_SIZE } from './data/rooms.js';
import { HEROES, heroDef } from './data/heroes.js';
import { GOBLINS, MINIONS } from './data/enemies.js';
import { LOOT } from './data/loot.js';
import { SPELLS } from './data/spells.js';
import { speedOf } from './hero.js';
import { TORCH_START } from './data/torch.js';

// 原作牌堆：A（普通房）→ B（每個英雄 1 張 minion 遭遇 + 3 張普通房，洗勻）→ C（3 張普通房 + 巢穴門，洗勻）
export function buildDeck(rng, heroCount) {
  const pool = rng.shuffle(ROOMS.map((r) => r.id));
  const a = pool.splice(0, DECK_A_SIZE[heroCount]);
  const b = rng.shuffle([...MINION_ENCOUNTERS.slice(0, heroCount).map((m) => m.id), ...pool.splice(0, 3 * heroCount)]);
  const c = rng.shuffle([...pool.splice(0, 3), LAIR_DOOR.id]);
  return [...a, ...b, ...c];
}

export function makeHero(id, i) {
  const d = heroDef(id);
  return {
    id: d.id, seat: i,
    hp: d.maxHp, focus: d.maxFocus,
    x: CENTER, y: CENTER, mat: false, space: null, // mat：喺 Boss 板；space：板上第幾格
    movesLeft: 0, acted: false, unconscious: false,
    blocked: false, // 今個回合行入咗有敵人嘅房（唔可以傳送走）
    usedFree: [], // 今個回合用過嘅房間免費功能（每間每回合一次）
    loot: { hand: [], garb: [], trinket: [], spell: [] }, // hand: [{ id, covers }]
    stealth: false, sprint: 0, nextBonus: 0, usedAbility: [],
  };
}

export function newGame(seed, opts = {}) {
  const rng = makeRng(seed);
  const count = opts.heroIds?.length || opts.count || 2;
  const ids = opts.heroIds || rng.shuffle(HEROES.map((h) => h.id)).slice(0, count);
  const grid = emptyGrid();
  grid[CENTER][CENTER] = { card: ENTRANCE.id, rot: 0, doors: ENTRANCE.doors, disarmed: false };
  const s = {
    v: 2,
    seed,
    rng,
    act: 1,
    phase: 'play', // play | placing | rolling | targeting | reward | equip | choice | attackPick | won | lost
    turn: 1,
    active: 0,
    heroes: ids.map(makeHero),
    torch: TORCH_START[count],
    torchStart: TORCH_START[count],
    grid,
    deck: buildDeck(rng, count),
    goblinDeck: rng.shuffle(GOBLINS.map((g) => g.id)),
    goblinDiscard: [],
    minionDeck: rng.shuffle(MINIONS.map((m) => m.id)),
    enemies: [], // { id, kind, card, x, y, hp, slot }
    nextId: 1,
    minionsKilled: 0,
    minionRooms: [], // minion 遭遇卡嘅位置（Act 2 放祭壇標記）
    lairOpen: false,
    bossMarkers: [], // 每個英雄一個血量標記，由 8 開始
    coveredAltars: [], // 血條上已經放咗祭壇標記嘅祭壇格
    altarMarkers: [], // 地城入面仲未被 Boss 拎走嘅祭壇標記 {x,y}
    bossChase: null, // 挑釁：Boss 只追呢個英雄
    lairDoor: null, // {x,y}
    lootDeck: rng.shuffle(LOOT.map((l) => l.id)),
    spellDeck: rng.shuffle(SPELLS.map((x) => x.id)),
    lootDiscard: [], // 原作嘅「棄牌區」：公開，可以撿返
    spellDiscard: [],
    rewards: [], // 等緊領嘅獎勵：{ type: 'discover'|'pickup', what: 'any'|'loot'|'spell', alt? }
    offer: null, // 抽咗出嚟、等緊決定裝唔裝嘅卡：{ deck, id }
    choice: null, // 法術之後揀「再行」定「多一個行動」
    pendingAttack: null, // 法術／能力帶出嘅武器攻擊：{ type, bonus }
    placing: null,
    roll: null,
    targeting: null,
    lostReason: null,
    log: [],
  };
  startTurn(s);
  s.log.push({ turn: 1, text: `${ids.map((id) => heroDef(id).name).join('、')}踏入地城。` });
  return s;
}

// 由 rules.js 用；放喺度係為咗開局都用得
export function startTurn(s) {
  const h = s.heroes[s.active];
  h.sprint = 0;
  h.stealth = false;
  h.nextBonus = 0;
  h.usedAbility = [];
  h.movesLeft = speedOf(h);
  h.acted = false;
  h.blocked = false;
  h.usedFree = [];
  h.freeLocked = false;
}
