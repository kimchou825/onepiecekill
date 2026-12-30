'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot}=require('../src/js/game');

const card=(suit='♥',name='闪')=>({name,suit,rank:'7'});
function table() {
  const g=new Game({general:'佩罗娜',role:'主',random:()=>.32});
  for (const t of g.players) {
    t.hand=[];
    if (t.id) { t.skills=[]; t.hp=t.max=4; }
  }
  g.phase='出牌';
  return g;
}
function run(stream,answer=()=>null) {
  let item=stream.next();
  while (!item.done) item=stream.next(item.value.type==='event'?null:answer(item.value));
  return item.value;
}
function begin(g,p) {
  g.active=p;
  const phase=g.playPhase(p);
  let item=phase.next();
  while (item.value?.type==='event') item=phase.next();
  assert.equal(item.value?.type,'play');
  return phase;
}

test('佩罗娜入局，幽灵按一次伤害判一次，受伤不判定，伤害来源获得灵',()=>{
  const g=table(),[p,t]=g.players;
  assert.deepEqual([p.pack,p.baseHp,p.faction,p.gender,p.ability,p.skills],
    ['异世之旅',4,'贼','女','特',['幽灵','消极','炸弹']]);
  assert.deepEqual(p.tags,['恐怖三桅帆船','恐怖三桅帆船海贼团','人类','能力者']);
  assert.deepEqual([p.hp,p.max],[5,5]);
  p.gear=[card('♣','白银狮子')]; t.gear=[card('♣','白银狮子')];
  g.pile=[card('♦'),card('♥')];
  run(g.damage(t,p,2));
  assert.deepEqual([p.spirits,t.hp,g.pile.length],[1,3,1]);
  run(g.damage(p,t,2));
  assert.deepEqual([p.spirits,t.spirits,p.hp,g.pile.length],[1,1,4,1]);
});

test('幽灵判黑取消伤害，不传导、不碎镜，失去体力不判定',()=>{
  const g=table(),[p,t]=g.players;
  g.pile=[card('♦'),card('♠'),card('♣')];
  t.linked=p.linked=t.mirror=true;
  assert.equal(run(g.damage(t,p,2,'火')),false);
  assert.deepEqual([p.hp,t.hp,p.spirits,t.linked,p.linked,t.mirror],[5,4,1,true,true,true]);
  run(g.damage(p,null,1));
  run(g.loseHp(p,1,'毒'));
  assert.deepEqual([p.hp,p.spirits,g.pile.length],[3,1,2]);
});

test('古锭刀和藤甲增加伤害，幽灵判红仍只给一枚灵',()=>{
  const g=table(),[p,t]=g.players;
  p.gear=[card('♠','古锭刀'),card('♠','藤甲')];
  t.gear=[card('♠','藤甲')];
  g.pile=[card(),card()];
  run(g.strike(p,t,'炎攻',1,card('♥','炎攻')));
  assert.equal(t.hp,1);
  assert.equal(p.spirits,1);
  run(g.damage(p,t,1,'火'));
  assert.deepEqual([p.hp,p.spirits,t.spirits],[3,1,1]);
});

test('正常响应成功无判定，幽灵黑判先于寒冰剑、藏子和感化',()=>{
  const g=table(),[p,t]=g.players;
  g.pile=[card('♣')];
  t.hand=[card(),card()];
  t.skills=['藏子','感化'];
  p.gear=[card('♠','寒冰剑')];
  run(g.strike(p,t,'攻',1,card('♠','攻')),r=>r.options[0]);
  assert.equal(g.pile.length,1);
  run(g.strike(p,t,'攻',1,card('♠','攻')),r=>{assert.equal(r.type,'reply');return null;});
  assert.deepEqual([g.pile.length,t.hp,t.hand.length,p.spirits],[0,4,1,1]);
});

test('炸弹空手可用，有手牌也不弃，每个出牌阶段限一次，灵可累积',()=>{
  const g=table(),[p,,,,t]=g.players;
  const hand=card();
  p.spirits=3;
  for (let i=0;i<2;i++) {
    const phase=begin(g,p);
    if (i) p.hand=[hand];
    assert.ok(g.skillTargets(p,'炸弹').includes(t));
    assert.ok(!g.skillTargets(p,'炸弹').includes(p));
    run(g.activate(p,'炸弹',t),()=>assert.fail('不应要求弃牌'));
    assert.deepEqual(g.skillTargets(p,'消极'),[]);
    assert.deepEqual(g.skillTargets(p,'炸弹'),[]);
    phase.return();
  }
  assert.deepEqual([p.spirits,t.spirits,p.hand],[1,2,[hand]]);
});

test('每次实际出牌阶段只消耗一灵，跳过保留，额外阶段重判，失感按有效花色',()=>{
  const g=table(),t=g.players[1];
  t.spirits=3;
  t.delays=[card('♠','围城')];
  g.pile=[card(),card(),card('♠')];
  run(g.turn(t));
  assert.equal(t.spirits,3);
  g.resetTurn(); g.phase='出牌';
  g.pile=[card('♣'),card('♠'),card('♣')];
  let phase=begin(g,t);
  assert.equal(g.negative,t);
  assert.equal(t.spirits,2);
  run(phase);
  assert.equal(g.negative,null);
  g.extraPlay=true;
  phase=begin(g,t);
  assert.equal(g.negative,t);
  assert.equal(t.spirits,1);
  phase.return();
  t.skills=['失感'];
  phase=begin(g,t);
  assert.equal(g.negative,null);
  assert.equal(t.spirits,0);
  phase.return();
});

test('消极判红由佩罗娜造成火焰伤害，幽灵判黑可抵消，红黑均得灵',()=>{
  for (const suit of ['♥','♦']) for (const ghost of ['♣','♥']) {
    const g=table(),[p,t]=g.players;
    t.spirits=2;
    t.gear=[card('♠','藤甲')];
    g.pile=[card(ghost),card(suit)];
    const phase=begin(g,t);
    assert.equal(g.negative,null);
    assert.deepEqual([p.spirits,t.spirits,t.hp,g.pile.length],[1,1,ghost==='♣'?4:2,0]);
    phase.return();
  }
});

test('消极不会消耗自己身上的灵，场上无其他消极持有者也保留标记',()=>{
  const g=table(),[p,t]=g.players;
  p.spirits=t.spirits=2;
  g.pile=[card('♠')];
  begin(g,p).return();
  p.alive=false;
  begin(g,t).return();
  assert.deepEqual([p.spirits,t.spirits,g.pile.length],[2,2,1]);
});

test('消极♣限制手牌使用、响应与救援，仍可赠予、信鸽、存牌、重铸、使用存牌和虚拟牌',()=>{
  const g=table(),[p,t]=g.players;
  t.spirits=1;
  const gift={...card('♠','攻'),gift:true},dodge=card(),peach=card('♥','药'),chain=card('♣','连营');
  t.hand=[gift,dodge,peach,chain]; t.gear=[card('♦','信鸽')];
  g.pile=[card(),card(),card('♣')];
  const phase=begin(g,t);
  assert.match(g.plan(t,gift).reason,/消极/);
  assert.throws(()=>run(g.play(t,gift,[p])),/不能使用此牌/);
  assert.equal(run(g.reply(t,'闪','测试',p),()=>assert.fail()),false);
  assert.equal(g.canRescue(t,peach,p),false);
  for (const mode of ['赠予','信鸽']) assert.ok(g.plan(t,gift,mode).targets.includes(p));
  t.gear=[card('♦','木牛流马')];
  run(g.play(t,dodge,[],'木牛流马'));
  assert.equal(run(g.reply(t,'闪','测试',p),r=>r.options[0]),dodge);
  assert.ok(g.plan(t,chain).recastOnly);
  run(g.play(t,chain,[]));
  assert.ok(g.discard.includes(chain));
  t.skills=['文书'];t.books=[card(),card()];
  const virtual=run(g.reply(t,'闪','测试',p),r=>r.options[0]);
  assert.ok(virtual.writing);
  phase.return();
  assert.ok(g.canRescue(t,peach,p));
});

test('炸弹可选攻击范围外的角色，转移不判定，回合内失去幽灵，回合结束时恢复',()=>{
  const g=table(),[p,t,,u]=g.players;
  const before=p.skills.slice();
  g.pile=[card('♠')];
  assert.deepEqual(g.skillTargets(p,'炸弹'),[]);
  p.spirits=2;
  assert.ok(!g.inAttackRange(p,u));
  assert.throws(()=>run(g.activate(p,'炸弹',p)),/无效/);
  run(g.activate(p,'炸弹',u),()=>assert.fail());
  assert.deepEqual([p.spirits,u.spirits,u.hp,g.pile.length],[1,1,4,1]);
  assert.ok(!p.skills.includes('幽灵'));
  run(g.damage(t,p)); run(g.damage(p,t));
  assert.deepEqual([p.hp,t.hp,t.spirits,p.spirits,g.pile.length],[4,3,0,1,1]);
  g.resetTurn();
  assert.deepEqual(p.skills,before);
  assert.equal(run(g.damage(t,p)),false);
  assert.deepEqual([p.spirits,g.pile.length],[2,0]);
});

test('炸弹只在实际失去幽灵时触发执念，失去全部技能后不恢复',()=>{
  const g=table(),[p,t]=g.players;
  p.skills=[...p.skills,'执念'];
  p.spirits=2;
  run(g.activate(p,'炸弹',t));
  assert.equal(p.hand.length,1);
  const phase=begin(g,p);
  run(g.activate(p,'炸弹',t));
  assert.equal(p.hand.length,1);
  phase.return();
  run(g.stripSkills(p));
  g.resetTurn();
  assert.deepEqual(p.skills,[]);
});

test('只获得炸弹时转移标记不会凭空获得幽灵',()=>{
  const g=table(),[p,t]=g.players;
  p.skills=['炸弹'];
  p.spirits=1;
  run(g.activate(p,'炸弹',t));
  g.resetTurn();
  assert.deepEqual(p.skills,['炸弹']);
  assert.equal(t.spirits,1);
});

test('人机把灵转给敌人，优先选择还没有灵的目标',()=>{
  const g=table(),[p,t,u]=g.players;
  p.hp=1; p.spirits=1; t.support=-5; u.support=-3;
  assert.deepEqual(bot(g,{type:'play',p}),{skill:'炸弹',target:t});
  t.spirits=1;
  assert.deepEqual(bot(g,{type:'play',p}),{skill:'炸弹',target:u});
});
