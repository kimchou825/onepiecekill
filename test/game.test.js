'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Game, bot, cards, identities, range, limit } = require('../game');

function seeded(seed) {
  return () => {
    seed = Math.imul(seed,1664525) + 1013904223 >>> 0;
    return seed / 4294967296;
  };
}

function exhaust(stream, answer = () => null) {
  let item = stream.next();
  let ticks = 0;
  while (!item.done) {
    assert.ok(++ticks < 20000, '对局未能结算');
    item = stream.next(answer(item.value));
  }
  return item.value;
}

function setup() {
  const g = new Game({role:'主', random:seeded(5)});
  for (const p of g.players) p.hand = [];
  return g;
}
const card = name => ({ name, rank: '5', suit: '♠' });
const reply = r => r.options?.[0];

test('军八身份、起手牌、主公加体力与首回合', () => {
  for (const role of ['主','忠','内','反','随机']) {
    const g = new Game({role});
    if (role !== '随机') assert.equal(g.players[0].role,role);
    assert.deepEqual(g.players.map(p=>p.role).sort(),identities.slice().sort());
    assert.ok(g.players.every(p => p.hand.length === 4 && p.hp === (p === g.lord ? 5 : 4)));
    assert.equal(new Set(g.players.map(p=>p.name)).size,8);
    const it = g.run();
    it.next();
    assert.equal(it.next().value.p,g.lord);
    assert.equal(g.lord.hand.length,6);
    const discard = it.next(null).value;
    assert.equal(discard.type,'discard');
    assert.equal(discard.count,1);
    it.next([g.lord.hand[0]]);
    assert.equal(g.lord.hand.length,5);
  }
});

test('距离沿存活座位计算，装备替换、出攻次数和目标选择', () => {
  const g = setup();
  const [p,,q] = g.players;
  const basic = card('攻');
  assert.deepEqual(g.plan(p,basic).targets,[g.players[1],g.players[7]]);
  g.players[1].alive = false;
  assert.equal(g.distance(p,q),1);
  q.gear.push(card('绝影'));
  assert.equal(g.distance(p,q),2);
  p.gear.push(card('赤兔'));
  assert.equal(g.distance(p,q),1);
  p.gear.push(card('虎符旗'));
  assert.equal(range(p),4);
  p.hand.push(basic,card('先锋旗'));
  exhaust(g.play(p,basic,[q]));
  assert.ok(g.plan(p,basic).reason);
  exhaust(g.play(p,p.hand[0],[]));
  assert.equal(limit(p),2);
  assert.equal(range(p),2);
  assert.equal(p.gear.length,2);
  assert.equal(g.plan(p,basic).reason,undefined);
});

test('闪抵消攻击，酒加伤，属性伤害沿连营只传递一遍', () => {
  const g = setup();
  const [p,q,t,u] = g.players;
  p.hand.push(...['攻','酒','雷攻'].map(card));
  q.hand.push(card('闪'));
  q.linked = t.linked = u.linked = true;
  exhaust(g.play(p,p.hand[0],[q]),reply);
  assert.equal(q.hp,4);
  assert.equal(q.hand.length,0);
  g.resetTurn();
  exhaust(g.play(p,p.hand[0],[]));
  exhaust(g.play(p,p.hand[0],[q]));
  assert.ok([q,t,u].every(x => x.hp === 2 && !x.linked));
  assert.equal(g.boost,false);
});

test('连续驳令消耗目标最后一张手牌，取牌安全结束', () => {
  const g = setup();
  const [p,q] = g.players;
  p.hand.push(card('夺粮'));
  q.hand.push(card('驳令'));
  g.players[2].hand.push(card('驳令'));
  exhaust(g.play(p,p.hand[0],[q]),r => {
    assert.notEqual(r.type,'take');
    return reply(r);
  });
  assert.equal(q.hand.length,0);
  assert.equal(g.discard.length,3);
});

test('延时牌按后进先出顺序判定，断粮失败后跳过摸牌', () => {
  const g = setup();
  const p = g.lord;
  p.delays.push(card('断粮'),card('围城'));
  g.pile.push(card('攻'),{ ...card('药'), suit:'♥' });
  exhaust(g.turn(p));
  assert.equal(p.delays.length,0);
  assert.equal(g.skipPlay,false);
  assert.equal(g.skipDraw,true);
  assert.equal(p.hand.length,0);
});

test('负体力允许连续救援，击败反贼摸三张，误杀忠臣清空手牌与装备', () => {
  const g = setup();
  const p = g.lord;
  const rebel = g.players.find(q=>q.role === '反');
  const loyal = g.players.find(q=>q.role === '忠');
  rebel.hp = 1;
  p.hand.push(card('药'),card('药'));
  exhaust(g.damage(rebel,p,2),reply);
  assert.equal(rebel.hp,1);
  assert.equal(p.hand.length,0);
  exhaust(g.damage(rebel,p));
  assert.equal(rebel.alive,false);
  assert.equal(p.hand.length,3);
  p.gear.push(card('赤兔'));
  p.delays.push(card('围城'));
  exhaust(g.damage(loyal,p,4));
  assert.equal(p.hand.length+p.gear.length,0);
  assert.equal(p.delays.length,1);
});

test('主忠、反贼及内奸的胜利条件', () => {
  for (const win of ['主忠','反','内']) {
    const g = setup();
    const spy = g.players.find(q=>q.role === '内');
    if (win === '主忠') {
      for (const p of g.players.filter(p=>p.role==='反')) p.alive = false;
      exhaust(g.damage(spy,g.lord,4));
    } else {
      if (win === '内') for (const p of g.players) p.alive = p === spy || p === g.lord;
      exhaust(g.damage(g.lord,spy,5));
    }
    assert.equal(g.winner,win);
  }
});

test('500 局可复现模拟均正常结算，牌的总数与唯一性保持不变', () => {
  const wins = new Set();
  const size = Object.values(cards).reduce((n,c)=>n+c.count,0);
  for (let i=1; i<=500; i++) {
    const g = new Game({ random:seeded(i), tutorial:i===1 });
    wins.add(exhaust(g.run(),request=>bot(g,request)));
    const all = [...g.pile, ...g.discard, ...g.players.flatMap(p=>[...p.hand,...p.gear,...p.delays])];
    assert.equal(all.length,size);
    assert.equal(new Set(all.map(c => c.id)).size,size);
  }
  assert.deepEqual(wins,new Set(['主忠','内','反']));
});
