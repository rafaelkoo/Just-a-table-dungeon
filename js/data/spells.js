// 法術（14 張；效果跟原作，名原創）
// stat 'any' = 自己揀屬性（暫時自動揀骰最多嗰項）
// 檢定成功先俾 cost 專注；唔夠專注就當失敗
// effect 種類：
//   dmg      {n, range, targets}         一個或者幾個目標各受 n 傷害（無視防禦）
//   aoe      {n, range}                  range 格內所有敵人各受 n 傷害
//   rain                                 1 格內所有目標 1 傷害，再對 3 格內一個目標 2 傷害
//   healAll  {range, hp, focus, full}    range 格內所有英雄回血／專注
//   weapon   {type, bonus}               用武器做一次攻擊，結果 +bonus
//   extra    {bonus}                     再做多一個英雄行動，嗰次檢定 +bonus
//   peek                                 揭開一間房，之後再行一次或者多一個行動
//   charge   {n, ignore}                 移動（ignore = 無視敵人），然後對終點所有目標 n 傷害
//   invis                                無視敵人移動，之後多一個行動
export const SPELLS = [
  { id: 'chain', name: '連鎖雷', icon: '⚡', stat: 'int', target: 6, cost: 3, effect: { kind: 'dmg', n: 1, range: 2, targets: 2 }, text: '2 格內最多 2 個目標各受 1 傷害' },
  { id: 'claw', name: '暗影爪', icon: '🌑', stat: 'int', target: 6, cost: 4, effect: { kind: 'dmg', n: 3, range: 2, targets: 1 }, fail: 'torch', text: '2 格內一個目標受 3 傷害；失敗火把 −1' },
  { id: 'gamble', name: '豪賭咒', icon: '🎲', stat: 'int', target: 7, cost: 5, effect: { kind: 'dmg', n: 4, range: 3, targets: 1 }, fail: 'goblin', text: '3 格內一個目標受 4 傷害；失敗生 1 隻 goblin' },
  { id: 'fog', name: '死霧', icon: '🌫️', stat: 'int', target: 6, cost: 4, effect: { kind: 'aoe', n: 2, range: 1 }, text: '1 格內所有敵人各受 2 傷害' },
  { id: 'bargain', name: '黑暗交易', icon: '🩸', stat: 'int', target: 7, cost: 4, effect: { kind: 'healAll', range: 2, full: true, goblin: true }, text: '2 格內所有英雄生命回滿；生 1 隻 goblin' },
  { id: 'fortune', name: '冒險者鴻運', icon: '🍀', stat: 'any', target: 7, cost: 4, effect: { kind: 'extra', bonus: 3 }, text: '再做多一個行動，嗰次檢定 +3' },
  { id: 'peek', name: '地城窺視', icon: '👁️', stat: 'any', target: 5, cost: 2, effect: { kind: 'peek' }, text: '揭開一間房，之後再行一次或者多一個行動' },
  { id: 'hawk', name: '迅鷹術', icon: '🦅', stat: 'int', target: 3, cost: 3, effect: { kind: 'weapon', type: 'ranged', bonus: 3 }, text: '用武器做一次遠程攻擊 +3' },
  { id: 'charge', name: '元素衝鋒', icon: '💥', stat: 'any', target: 5, cost: 2, effect: { kind: 'charge', n: 2 }, text: '移動，再對終點所有目標造成 2 傷害' },
  { id: 'fireball', name: '火球', icon: '🔥', stat: 'int', target: 7, cost: 6, effect: { kind: 'dmg', n: 4, range: 2, targets: 1 }, text: '2 格內一個目標受 4 傷害' },
  { id: 'giant', name: '巨人之力', icon: '💪', stat: 'int', target: 3, cost: 3, effect: { kind: 'weapon', type: 'melee', bonus: 3 }, text: '用武器做一次近戰攻擊 +3' },
  { id: 'abundance', name: '聖光豐盛', icon: '✨', stat: 'int', target: 5, cost: 4, effect: { kind: 'healAll', range: 4, hp: 3, focus: 2 }, text: '4 格內所有英雄 +3 ❤️、+2 🎯' },
  { id: 'invis', name: '隱身', icon: '👻', stat: 'any', target: 5, cost: 2, effect: { kind: 'invis' }, text: '無視敵人移動，之後多一個行動' },
  { id: 'rain', name: '箭雨', icon: '🌧️', stat: 'int', target: 6, cost: 5, effect: { kind: 'rain' }, text: '1 格內所有目標各受 1 傷害，再對 3 格內一個目標造成 2 傷害' },
];

export const spellById = (id) => SPELLS.find((x) => x.id === id);
