'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,skills,bot}=require('../src/js/game');
const name='马歇尔·D·蒂奇';
const card=(name='攻',suit='♥')=>({name,suit,rank:'8'});

function setup() {
  const g=new Game({general:name,role:'忠',random:()=>.42});
  for (const p of g.players) {
    p.hand=[];
    if (!p.id) continue;
    p.skills=[]; p.tags=['人类']; p.hp=p.max=4; p.ability='斩';
  }
  g.active=g.players[0]; g.phase='出牌';
  g.pile=Array.from({length:30},()=>card());
  return [g,...g.players];
}
function run(stream,answer=()=>null) {
  let step=stream.next(),steps=0;
  while (!step.done) {
    assert.ok(++steps<300,'结算未结束');
    const req=step.value;
    step=stream.next(req.type==='event'?null:answer(req));
  }
  return step.value;
}
function stab(req) {
  if (req.title==='背刺') return req.options[0];
  if (req.type==='take') return {handIndex:0};
  return null;
}
const noStab=req=>assert.notEqual(req.title,'背刺');

test('蒂奇在幻包开放，幻势力三血特属性，暗水自动生效',()=>{
  const [,p]=setup();
  assert.deepEqual([p.name,p.pack,p.alias,p.faction,p.hp,p.max,p.rarity,p.ability],
    [name,'幻','黑胡子','幻',3,3,'史诗','特']);
  assert.deepEqual(p.tags,['黑胡子海贼团','人类','能力者']);
  assert.deepEqual(p.skills,['暗水','不眠','背刺']);
  assert.equal(p.portrait,'assets/generals/teach.jpg');
  assert.doesNotMatch(skills.暗水,/可令/);
  assert.equal(new Game({general:name,role:'主'}).players[0].hp,4);
});

test('暗水按目标分别生效，先封技能后响应，闪避也不解除，装备仍正常生效',()=>{
  const [g,p,a,b,c]=setup();
  a.tags.push('能力者'); b.tags.push('能力者');
  a.skills=['求援','火拳','义愤']; a.delays=[card('围城')]; a.hand=[card('闪')];
  b.skills=['感化','幽灵']; b.gear=[card('八卦阵')];
  c.skills=['硬汉'];c.toughCount=1;
  let dodged=false,armor=false;
  run(g.attackTargets(p,[a,b,c],'攻',1,card()),req=>{
    assert.deepEqual(a.skills,[]);
    assert.deepEqual(b.skills,[]);
    if(req.need==='闪') {dodged=true;return a.hand[0];}
    assert.equal(req.title,'八卦阵'); armor=true; return '发动';
  });
  assert.ok(dodged && armor);
  assert.deepEqual([a.hp,b.hp,c.hp],[4,4,2]);
  assert.deepEqual(c.skills,['硬汉']);
  assert.deepEqual(a.skills,[]);
  run(g.attackTargets(p,[a],'攻',1,card()));
  g.resetTurn();
  assert.deepEqual(a.skills,['求援','火拳','义愤']);
  assert.deepEqual(b.skills,['感化','幽灵']);
});

test('暗水封锁衍生技、怪物与坚城，保留牌和限定技状态，回合结束自动恢复',()=>{
  const [g,p,t]=setup();
  t.tags=['能力者']; t.skills=['怪物','坚城','火拳']; t.rumble='怪物';
  t.used.add('其他'); t.fortress=[card('闪')];
  const hit=card();
  p.hand=[hit]; let played=false;
  run(g.turn(p),req=>{
    if(req.type==='play' && !played) {played=true;return {card:hit,targets:[t]};}
    if(req.type==='play') {
      assert.equal(t.hp,3);
      assert.deepEqual(t.skills,[]);
      assert.equal(g.playName(t,card()),'攻');
    }
    assert.notEqual(req.need,'闪');
    return null;
  });
  assert.ok(played && t.used.has('其他'));
  assert.equal(t.fortress.length,1);
  assert.deepEqual(t.skills,['怪物','坚城','火拳']);
  assert.equal(g.playName(t,card()),'炎攻');
});

test('暗水减伤取特属性来源到蒂奇的距离，仅对杀生效，减至零不再传导',()=>{
  const [g,p,t,far]=setup();
  p.hp=p.max=10;
  t.ability=far.ability='特'; p.gear=[card('的卢')];
  assert.equal(g.distance(t,p),2);
  assert.equal(g.distance(p,t),1);
  run(g.damage(p,t,1,'普通',{slash:'攻'}));
  assert.equal(p.hp,9);
  p.gear=[]; far.gear=[card('赤兔')];
  assert.equal(g.distance(far,p),1);
  p.linked=t.linked=true;
  run(g.damage(p,far,1,'火',{slash:'炎攻'}));
  assert.ok(p.linked && t.linked && p.hp===9 && t.hp===4);
  run(g.damage(p,far,2,'普通',{slash:'攻'}));
  run(g.damage(p,t,1));
  t.ability='打';
  run(g.damage(p,t,1,'普通',{slash:'攻'}));
  assert.equal(p.hp,6);
});

test('不眠拒绝乐和兵粮，包括转移和虚拟牌，允许闪电',()=>{
  const [g,p,t,u]=setup();
  for(const key of ['围城','断粮']) {
    const c=card(key);
    t.hand=[c];u.delays=[c];
    assert.ok(!g.canTarget(t,p,key));
    assert.ok(!g.plan(t,c).targets.includes(p));
    assert.ok(!g.plan(t,{...c,writing:true}).targets.includes(p));
    assert.ok(!g.movableDelays(t).some(m=>m.targets.includes(p)));
  }
  assert.ok(g.canTarget(t,p,'落雷'));
});

test('背刺排除本人、获牌者自己的摸牌阶段、休整及攻击范围外，镜世不扩大技能范围',()=>{
  const [g,p,t,u]=setup();
  p.hand=[card()];
  g.active=t; g.phase='摸牌';
  run(g.drawCards(t,2),noStab);
  run(g.drawCards(p,1),noStab);
  u.mirror=p.mirror=true;
  run(g.drawCards(u,1),noStab);
  t.resting=true; g.active=u;
  run(g.drawCards(t,1),noStab);
  t.resting=false;
  run(g.drawCards(t,1),stab);
  assert.equal(t.hp,3);
  assert.equal(g.active.backstabRound,g.round);
});

test('背刺须有剩余出杀次数，拒绝不计次，装备连弩也不能同回合换人再背刺',()=>{
  const [g,p,t,,,,,,u]=setup();
  p.hand=[card(),card()]; g.attacks=1;
  run(g.drawCards(t,1),noStab);
  assert.equal(p.hand.length,2);
  p.gear=[card('诸葛连弩')];
  run(g.drawCards(t,1));
  assert.equal(g.active.backstabRound,undefined);
  assert.equal(g.attacks,1);
  run(g.drawCards(t,1),stab);
  assert.equal(g.attacks,2);
  assert.ok(g.canAttackAgain(p));
  run(g.drawCards(u,1),noStab);
  assert.deepEqual([t.hp,u.hp],[3,4]);
});

test('背刺每轮按当前回合的角色限一次，换人行动可再刺同一目标且不占他人次数',()=>{
  const [g,p,t,,,,,,u]=setup();
  p.hand=[card(),card(),card()];
  run(g.drawCards(t,1),stab);
  assert.equal(g.attacks,1);
  assert.ok(!g.canAttackAgain(p));
  g.resetTurn(); g.active=u; g.attacks=1;
  run(g.drawCards(t,1),stab);
  assert.equal(g.attacks,1);
  assert.equal(t.hp,2);
  g.resetTurn(); g.active=p;
  run(g.drawCards(t,1),noStab);
  g.round++;
  run(g.drawCards(t,1),stab);
  assert.equal(t.hp,1);
});

test('背刺弃装备，先取判定牌，再由藏子防止伤害',()=>{
  const [g,p,t]=setup();
  const cost=card('青釭剑'),delay=card('围城'),gear=card('诸葛连弩');
  p.gear=[cost]; t.gear=[gear]; t.delays=[delay]; t.skills=['藏子'];
  run(g.drawCards(t,2),req=>{
    if(req.type==='take' && req.name==='背刺') {
      assert.deepEqual(req.visible,[gear,delay]);
      assert.equal(req.handCount,2);
      return delay;
    }
    if(req.title==='藏子') {
      assert.deepEqual(p.hand,[delay]);
      return '发动';
    }
    return stab(req);
  });
  assert.deepEqual([t.hp,t.timeMarks,t.delays.length],[4,1,0]);
  assert.ok(g.discard.includes(cost) && g.discard.includes(delay));
});

test('背刺先触发暗水再取牌，随后被闪避也保留所获的牌，空手无装备不能发动',()=>{
  const [g,p,t]=setup();
  t.tags.push('能力者'); t.skills=['感化'];
  run(g.drawCards(t,1),noStab);
  const dodge=card('闪'),gain=card('酒');
  p.hand=[card()]; t.hand=[dodge]; g.pile.push(gain);
  const order=[];
  run(g.drawCards(t,1),req=>{
    if(req.type==='take') {
      assert.deepEqual(t.skills,[]);
      assert.equal(req.optional,false);
      order.push('取牌');
      return {handIndex:1};
    }
    if(req.need==='闪') {
      assert.deepEqual(p.hand,[gain]);
      order.push('闪');
      return dodge;
    }
    return stab(req);
  });
  assert.deepEqual(order,['取牌','闪']);
  assert.deepEqual(p.hand,[gain]);
  assert.equal(t.hp,4);
  assert.equal(g.active.backstabRound,g.round);
});

test('背刺拿走唯一的闪后无法再出闪，命中也不重复拿牌',()=>{
  const [g,p,t]=setup();
  const dodge=card('闪'),gain=card('酒');
  p.hand=[card()]; t.hand=[dodge]; g.pile.push(gain);
  run(g.drawCards(t,1),req=>{
    assert.notEqual(req.need,'闪');
    return stab(req);
  });
  assert.deepEqual(p.hand,[dodge]);
  assert.deepEqual(t.hand,[gain]);
  assert.equal(t.hp,3);
});

test('背刺先获得八卦阵，对方不能再用它判闪',()=>{
  const [g,p,t]=setup();
  const shield=card('八卦阵');
  p.hand=[card()]; t.gear=[shield];
  run(g.drawCards(t,1),req=>{
    assert.notEqual(req.title,'八卦阵');
    return req.type==='take' ? shield : stab(req);
  });
  assert.deepEqual(p.hand,[shield]);
  assert.equal(t.hp,3);
});

test('背刺从手牌原始位置拿牌，不能选择角色牌上的牌',()=>{
  const [g,p,t]=setup();
  p.hand=[card()];
  const first=card('酒'),second=card('药'),stored=card('攻');
  t.hand=[first];t.fortress=[stored];g.pile=[second];
  run(g.drawCards(t,1),req=>{
    if(req.type==='take') {
      assert.equal(req.handCount,2);assert.deepEqual(req.visible,[]);
      return {handIndex:1};
    }
    return stab(req);
  });
  assert.deepEqual(p.hand,[second]);
  assert.deepEqual(t.hand,[first]);
  assert.deepEqual(t.fortress,[stored]);
});

test('推心置腹取牌被插入背刺后，按剩余手牌和装备总数交还',()=>{
  for (const [n,equipped] of [[1,false],[2,false],[1,true],[2,true]]) {
    const [g,p,t,u]=setup();
    g.active=t;p.hand=[card()];u.hand=[card('药'),card('酒')].slice(0,n);
    if (equipped) t.gear=[card('白银狮子')];
    const expected=n-1+Number(equipped);
    run(g.single(t,u,'互市'),req=>{
      if(req.name==='互市') return u.hand.map((_,handIndex)=>({handIndex}));
      if(req.type==='multi') {assert.equal(req.count,expected);return req.options.slice();}
      return stab(req);
    });
    assert.deepEqual([p.hand.length,t.hand.length,t.gear.length,u.hand.length],[1,0,0,expected]);
    assert.equal(t.hp,t.max-1+Number(equipped));
  }
});

test('夺果结算中被背刺封技，新获得的火拳直到回合结束才生效',()=>{
  const [g,p,sabo,t]=setup();
  g.active=sabo; sabo.tags.push('能力者'); sabo.skills=['夺果'];
  p.hand=[card()]; sabo.hand=[card()]; t.hand=[card('酒')];
  run(g.offerFruit(sabo,t),req=>{
    if(req.type==='take') return {handIndex:0};
    if(req.title==='夺果' || req.title==='背刺') return req.options[0];
    return null;
  });
  assert.equal(sabo.hp,3);
  assert.deepEqual(sabo.skills,[]);
  g.resetTurn();
  assert.deepEqual(sabo.skills,['夺果','火拳']);
});

test('背刺取走夺果刚获得的牌，萨博不能用该牌获得火拳',()=>{
  const [g,p,sabo,t]=setup();
  g.active=sabo; sabo.tags.push('能力者'); sabo.skills=['夺果'];
  const wine=card('酒');
  p.hand=[card()]; t.hand=[wine];
  run(g.offerFruit(sabo,t),req=>req.title==='夺果' ? req.options[0] : stab(req));
  assert.deepEqual(p.hand,[wine]);
  g.resetTurn();
  assert.deepEqual(sabo.skills,['夺果']);
});

test('人机背刺根据公开行动判断敌友，放过身份未明者，保留本回合机会',()=>{
  const [g,p,t]=setup();
  p.hand=[card()];
  t.role='反';
  run(g.drawCards(t,1),r=>bot(g,r));
  assert.equal(g.active.backstabRound,undefined);
  t.support=3;
  run(g.drawCards(t,1),r=>bot(g,r));
  assert.equal(g.active.backstabRound,undefined);
  t.support=-3;
  run(g.drawCards(t,1),r=>bot(g,r));
  assert.equal(g.active.backstabRound,g.round);
  assert.equal(t.hp,3);
});

test('人机留牌等敌方能力者行动时背刺，未命中也能封技',()=>{
  const [g,p,t]=setup();
  p.hand=[card('驳令')];
  t.tags.push('能力者');
  t.skills=['幽灵'];
  t.support=-3;
  t.hand=[card('闪'),card(),card()];
  run(g.drawCards(t,1),r=>bot(g,r));
  assert.equal(g.active.backstabRound,undefined);
  g.active=t;
  run(g.drawCards(t,1),r=>bot(g,r));
  assert.equal(g.active.backstabRound,g.round);
  assert.deepEqual(t.skills,[]);
  assert.equal(t.hp,4);
});

test('背刺不透视手牌，优先弃负面装备，保留救命牌、最后的闪和破藤甲的武器',()=>{
  const [g,p,t]=setup();
  t.support=-3;
  t.hp=1;
  t.gear=[card('藤甲')];
  const sword=card('青釭剑');
  p.gear=[sword];
  p.hp=1;
  p.hand=[card('闪'),card('药'),card('酒'),card('毒')];
  for (const c of [card('闪'),card()]) {
    t.hand=[c];
    run(g.offerBackstab(t),r=>bot(g,r));
    assert.equal(g.active.backstabRound,undefined);
  }
  const bad=card('驽马');
  p.gear.push(bad);
  t.hand=[card('闪')];
  run(g.offerBackstab(t),r=>bot(g,r));
  assert.equal(g.active.backstabRound,g.round);
  assert.deepEqual(p.gear,[sword]);
  assert.ok(g.discard.includes(bad));
});

test('背刺判断只参考明置防具，八卦阵会降低命中预期，但不影响行动中封技',()=>{
  for (const hidden of [false,true]) {
    const [g,p,t]=setup();
    t.support=-3;
    t.gear=[card('八卦阵')];
    t.hand=[card(),card(),card()];
    p.hand=[card()];
    if (hidden) g.concealed.set(t.gear[0],[t]);
    run(g.offerBackstab(t),r=>r.title==='八卦阵'?null:bot(g,r));
    assert.equal(g.active.backstabRound,hidden ? g.round : undefined);
    if (hidden) continue;
    t.hand.length=1;
    p.hand=[card('驳令')];
    t.tags.push('能力者');
    t.skills=['幽灵'];
    g.active=t;
    run(g.offerBackstab(t),r=>r.title==='八卦阵'?null:bot(g,r));
    assert.equal(g.active.backstabRound,g.round);
  }
});
