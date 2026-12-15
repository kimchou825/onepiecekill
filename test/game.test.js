'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Game, bot, cards, deck, identities, range, limit } = require('../game');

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
    const g = new Game({role,random:seeded(11)});
    if (role !== '随机') assert.equal(g.players[0].role,role);
    assert.deepEqual(g.players.map(p=>p.role).sort(),identities.slice().sort());
    assert.ok(g.players.every(p => p.hand.length === 4 && p.hp === (p === g.lord ? 5 : 4)));
    assert.equal(new Set(g.players.map(p=>p.name)).size,8);
    const it = g.run();
    let state = it.next();
    while (state.value.type !== 'play') state = it.next(null);
    assert.equal(state.value.p,g.lord);
    assert.equal(g.lord.hand.length,6);
    const discard = it.next(null).value;
    assert.equal(discard.type,'discard');
    assert.equal(discard.count,1);
    it.next([g.lord.hand.find(c => c.name !== '毒')]);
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
  p.gear.push(card('方天画戟'));
  assert.equal(range(p),4);
  p.hand.push(basic,card('诸葛连弩'));
  exhaust(g.play(p,basic,[q]));
  assert.ok(g.plan(p,basic).reason);
  exhaust(g.play(p,p.hand[0],[]));
  assert.equal(limit(p),Infinity);
  assert.equal(range(p),1);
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

test('208 张按花色点数逐格为标准两张、军争一张、用间一张，洗牌不改牌面', () => {
  assert.equal(deck.length,208);
  assert.equal(new Set(deck.map(c => c.id)).size,208);
  assert.equal(new Set(deck.map(c => c.label)).size,55);
  for (const suit of '♠♥♣♦') {
    for (const rank of 'A 2 3 4 5 6 7 8 9 10 J Q K'.split(' ')) {
      const prints = deck.filter(c => c.suit === suit && c.rank === rank);
      assert.deepEqual(prints.map(c => c.pack).sort(),['标准','标准','军争','用间'].sort());
    }
  }
  assert.deepEqual(['基本','锦囊','延时','装备'].map(kind =>
    deck.filter(c => cards[c.name].kind === kind).length),[114,57,6,31]);
  assert.equal(deck.filter(c => c.gift).length,23);
  assert.ok(deck.every(c => !c.gift || c.pack === '用间'));
  assert.ok(deck.every(c => !['寒冰剑','仁王盾','木牛流马'].includes(c.label)));
  assert.deepEqual(deck.filter(c=>c.label === '闪电').map(c=>c.suit+c.rank),['♠A']);
  assert.deepEqual(deck.filter(c=>c.suit === '♦' && c.rank === 'Q').map(c=>c.label),['方天画戟','桃','火攻','闪']);
  assert.deepEqual(deck.filter(c=>c.suit === '♦' && c.rank === '9').map(c=>c.label),['杀','闪','酒','推心置腹']);
  assert.deepEqual(deck.filter(c=>c.suit === '♦' && c.rank === '2').map(c=>[c.label,c.gift]),
    [['闪',false],['闪',false],['桃',false],['闪',true]]);
  assert.deepEqual(deck.filter(c=>c.label === '刺杀').map(c=>c.suit+c.rank),
    ['♠6','♠7','♠8','♣2','♣6','♣7','♣8','♣9','♣10','♦K']);
  for (const tutorial of [true,false]) {
    const g = new Game({tutorial,random:seeded(16)});
    const all = g.players.flatMap(p=>p.hand).concat(g.pile);
    assert.deepEqual(all.sort((a,b)=>a.id-b.id),deck);
    assert.ok(g.pile.every(c => deck[c.id] === c));
  }
});

test('刺攻被闪避后，有剩余手牌才需要追加弃牌', () => {
  for (const [remaining,decline,hp] of [[true,true,3],[true,false,4],[false,true,4]]) {
    const g = setup();
    const [p,q] = g.players;
    p.hand.push(card('刺攻'));
    q.hand.push(card('闪'));
    if (remaining) q.hand.push(card('攻'));
    let asked = false;
    exhaust(g.play(p,p.hand[0],[q]),r=>{
      if (r.type === 'pick') {
        asked = true;
        if (decline) return null;
      }
      return reply(r);
    });
    assert.equal(asked,remaining);
    assert.equal(q.hp,hp);
    assert.equal(q.hand.length,Number(remaining && decline));
  }
});

test('毒的安全转交、公开弃置、引蜂衣和解毒分开结算', () => {
  const g = setup();
  const [p,q] = g.players;
  const poison = card('毒');
  g.pile.push(poison);
  exhaust(g.drawCards(p,1),r => r.type === 'pick' ? q : null);
  assert.deepEqual(q.hand,[poison]);
  assert.equal(p.hp,5);
  q.gear.push(card('引蜂衣'));
  q.linked = true;
  exhaust(g.drop(q,[poison]));
  assert.equal(q.hp,2);
  assert.ok(q.linked);
  q.hand.push(card('毒'));
  p.hand.push(card('解毒'));
  assert.ok(g.plan(p,p.hand[0]).targets.includes(q));
  exhaust(g.play(p,p.hand[0],[q]),reply);
  assert.equal(q.hp,3);
  assert.equal(q.hand.length,0);
});

test('不能反复转交同一张起手毒，信鸽能暗中交牌且每回合限一次', () => {
  const g = setup();
  const [p,q] = g.players;
  const poison = card('毒');
  p.hand.push(poison);
  const run = g.run();
  assert.equal(run.next().value.title,'摸到毒');
  assert.equal(run.next(q).value.type,'event');
  assert.equal(run.next().value.type,'event');
  assert.deepEqual(q.hand,[poison]);
  q.gear.push(card('信鸽'));
  assert.deepEqual(g.modes(q,poison),['信鸽']);
  exhaust(g.play(q,poison,[p],'信鸽'));
  assert.equal(p.hand.at(-1),poison);
  assert.equal(q.hp,4);
  assert.deepEqual(g.modes(q,poison),[]);
});

test('赠予按实体牌标记，战象阻挡，装备直接进入装备区并触发效果', () => {
  const g = setup();
  const [p,q] = g.players;
  const gift = deck.find(c=>c.label === '七星宝刀');
  const poison = deck.find(c=>c.gift && c.name === '毒');
  const plain = deck.find(c=>!c.gift && c.name === '毒');
  p.hand.push(gift,poison,plain);
  assert.ok(g.plan(p,plain,'赠予').reason);
  assert.ok(g.plan(p,gift,'赠予').targets.includes(q));
  q.gear.push(card('战象'));
  exhaust(g.play(p,poison,[q],'赠予'));
  assert.equal(p.hp,4);
  assert.deepEqual(q.hand,[]);
  assert.ok(g.discard.includes(poison));
  q.hp = 3;
  q.gear = [card('白银狮子'),card('赤兔'),card('诸葛连弩')];
  q.delays.push(card('围城'));
  exhaust(g.play(p,gift,[q],'赠予'));
  assert.deepEqual(q.gear,[gift]);
  assert.deepEqual(q.delays,[]);
  assert.equal(q.hp,4);
  q.gear.push(card('折戟'));
  q.gear.shift();
  assert.equal(range(q),0);
  assert.ok(g.plan(q,card('攻')).reason);
});

test('火计要求同花色，藤甲、白银狮子分别调整火伤，青釭剑忽略防具', () => {
  const g = setup();
  const [p,q,r] = g.players;
  q.gear.push(card('藤甲'));
  r.gear.push(card('白银狮子'));
  q.linked = r.linked = true;
  q.hand.push(card('攻'));
  p.hand.push(card('火计'),{...card('闪'),suit:'♦'},card('闪'));
  exhaust(g.play(p,p.hand[0],[q]),reply);
  assert.deepEqual(p.hand.map(c => c.suit),['♦']);
  assert.equal(q.hp,2);
  assert.equal(r.hp,3);
  p.hand.push(card('攻'),card('攻'));
  exhaust(g.play(p,p.hand[1],[q]));
  assert.equal(q.hp,2);
  p.gear.push(card('青釭剑'));
  exhaust(g.play(p,p.hand[1],[q]));
  assert.equal(q.hp,1);
});

test('落雷判定失效时流转，命中时造成无来源雷伤害', () => {
  const g = setup();
  const [p,q] = g.players;
  const c = card('落雷');
  p.hand.push(c);
  exhaust(g.play(p,c,[]));
  g.pile.push({...card('闪'),rank:'10'});
  exhaust(g.resolveDelay(p,p.delays.pop()));
  assert.deepEqual(q.delays,[c]);
  g.pile.push({...card('攻'),rank:'2'});
  exhaust(g.resolveDelay(q,q.delays.pop()));
  assert.equal(q.hp,1);
  assert.ok(g.discard.includes(c));
  q.hp = 1;
  exhaust(g.damage(q,null,3,'雷'));
  assert.equal(q.alive,false);
  assert.equal(p.hand.length,0);
});

test('互市等量交还，易装弃装备额外摸牌，索贡可选择受伤', () => {
  const g = setup();
  const [p,q] = g.players;
  q.gear.push(card('赤兔'));
  q.hand.push(card('攻'));
  p.hand.push(card('互市'),card('毒'),card('药'));
  exhaust(g.play(p,p.hand[0],[q]),r => r.type === 'take' ? r.visible[0] : reply(r));
  assert.deepEqual(p.hand.map(c=>c.name),['赤兔','攻']);
  assert.deepEqual(q.hand.map(c=>c.name),['毒','药']);
  assert.equal(p.hp,5);
  p.hand.unshift(card('易装'));
  g.pile.push(card('药'),card('攻'),card('闪'));
  exhaust(g.play(p,p.hand[0],[]),reply);
  assert.equal(p.hand.length,3);
  p.hand.unshift(card('索贡'));
  exhaust(g.play(p,p.hand[0],[q]),r => r.type === 'pick' ? '承受伤害' : null);
  assert.equal(q.hp,3);
  assert.equal(q.hand.length,2);
});

test('丈八蛇矛消耗两张牌作一次攻击，方天画戟只对最后一张手牌开放多目标', () => {
  const g = setup();
  const [p,q,r,s] = g.players;
  p.gear.push(card('丈八蛇矛'));
  p.hand.push(card('闪'),card('药'));
  assert.deepEqual(g.modes(p,p.hand[0]),['丈八蛇矛']);
  exhaust(g.play(p,p.hand[0],[q],'丈八蛇矛'),reply);
  assert.equal(p.hand.length,0);
  assert.equal(g.discard.length,2);
  assert.equal(q.hp,3);
  assert.equal(g.attacks,1);
  g.resetTurn();
  p.gear = [card('方天画戟')];
  p.hand.push(card('攻'),card('闪'));
  assert.equal(g.plan(p,p.hand[0]).max,1);
  p.hand.pop();
  assert.equal(g.plan(p,p.hand[0]).max,3);
  exhaust(g.play(p,p.hand[0],[q,r,s]));
  assert.deepEqual([q.hp,r.hp,s.hp],[2,3,3]);
});
