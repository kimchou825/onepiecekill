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

test('佩罗娜入局，幽灵按一次伤害判一次，双方判定都先于白银狮子',()=>{
  const g=table(),[p,t]=g.players;
  assert.deepEqual([p.pack,p.baseHp,p.faction,p.gender,p.ability,p.skills],
    ['异世之旅',3,'贼','女','特',['幽灵','消极','炸弹']]);
  assert.deepEqual(p.tags,['恐怖三桅帆船','恐怖三桅帆船海贼团','人类','能力者']);
  p.gear=[card('♣','白银狮子')]; t.gear=[card('♣','白银狮子')];
  g.pile=[card('♦'),card('♥')];
  run(g.damage(t,p,2));
  assert.deepEqual([p.spirits,t.hp,g.pile.length],[1,3,1]);
  run(g.damage(p,t,2));
  assert.deepEqual([p.spirits,p.hp,g.pile.length],[2,3,0]);
});

test('幽灵判黑取消伤害，不传导、不碎镜，失去体力不判定',()=>{
  const g=table(),[p,t]=g.players;
  g.pile=[card('♦'),card('♠'),card('♣')];
  t.linked=p.linked=t.mirror=true;
  assert.equal(run(g.damage(t,p,2,'火')),false);
  assert.equal(run(g.damage(p,null,3,'雷')),false);
  assert.deepEqual([p.hp,t.hp,p.spirits,t.linked,p.linked,t.mirror],[4,4,0,true,true,true]);
  run(g.loseHp(p,1,'毒'));
  assert.deepEqual([p.hp,p.spirits,g.pile.length],[3,0,1]);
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
  assert.deepEqual([p.hp,p.spirits],[2,2]);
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
  assert.deepEqual([g.pile.length,t.hp,t.hand.length,p.spirits],[0,4,1,0]);
});

test('消极空手可用，有手牌也不弃，每个出牌阶段限一次，灵可累积',()=>{
  const g=table(),[p,,,,t]=g.players;
  const hand=card();
  p.spirits=3;
  for (let i=0;i<2;i++) {
    const phase=begin(g,p);
    if (i) p.hand=[hand];
    assert.ok(g.skillTargets(p,'消极').includes(t));
    assert.ok(!g.skillTargets(p,'消极').includes(p));
    run(g.activate(p,'消极',t),()=>assert.fail('不应要求弃牌'));
    assert.deepEqual(g.skillTargets(p,'消极'),[]);
    phase.return();
  }
  assert.deepEqual([p.spirits,t.spirits,p.hand],[1,2,[hand]]);
});

test('每次实际出牌阶段只消耗一灵，跳过保留，额外阶段重判，失感按有效花色',()=>{
  const g=table(),[p,t]=g.players;
  t.spirits=3;
  t.delays=[card('♠','围城')];
  g.pile=[card(),card(),card('♠')];
  run(g.turn(t));
  assert.equal(t.spirits,3);
  p.alive=false;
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

test('消极判出红桃或方块均不限制手牌',()=>{
  for (const suit of ['♥','♦']) {
    const g=table(),t=g.players[1];
    t.spirits=1;
    g.pile=[card(suit)];
    const phase=begin(g,t);
    assert.equal(g.negative,null);
    assert.equal(t.spirits,0);
    phase.return();
  }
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

test('炸弹仅限攻击范围，只消耗一枚灵，幽灵对双方伤害失效至回合结束',()=>{
  const g=table(),[p,t,u]=g.players;
  g.pile=[card('♠'),card('♦')];p.spirits=2;p.hand=[card()];
  p.mirror=u.mirror=true;
  assert.deepEqual(g.skillTargets(p,'炸弹'),[p]);
  assert.ok(g.skillTargets(p,'消极').includes(u));
  run(g.activate(p,'炸弹',p),r=>{
    assert.equal(r.title,'炸弹');
    assert.ok(r.optional && r.options.includes(t) && !r.options.includes(u));
    assert.equal(g.pile.length,1);
    assert.equal(g.ghostSuppressed,p);
    return t;
  });
  assert.deepEqual([p.hp,p.spirits,t.hp,g.pile.length],[4,1,3,1]);
  assert.deepEqual(g.skillTargets(p,'炸弹'),[]);
  const phase=begin(g,p);
  assert.deepEqual(g.skillTargets(p,'炸弹'),[p]);
  run(g.damage(t,p));run(g.damage(p,t));
  assert.deepEqual([p.hp,t.hp,g.pile.length],[3,2,1]);
  phase.return();
  g.resetTurn();
  assert.equal(run(g.damage(p,t)),false);
  assert.equal(g.pile.length,0);
});

test('一血发动炸弹不进入濒死，不消耗桃，火焰伤害仍触发藤甲',()=>{
  const g=table(),[p,t]=g.players;
  p.hp=1;
  assert.deepEqual(g.skillTargets(p,'炸弹'),[]);
  p.spirits=1;
  const peach=card('♥','药');
  p.hand=[peach];
  t.gear=[card('♠','藤甲')];
  g.pile=[card()];
  run(g.activate(p,'炸弹',p),r=>{assert.equal(r.title,'炸弹');return t;});
  assert.deepEqual([p.alive,p.hp,p.spirits,t.hp],[true,1,0,2]);
  assert.deepEqual(p.hand,[peach]);
});

test('人机一血也会用炸弹，消极避开失感',()=>{
  const g=table(),[p,t,u]=g.players;
  p.hp=1;p.spirits=1;t.support=-5;
  assert.deepEqual(bot(g,{type:'play',p}),{skill:'炸弹',target:p});
  g.pile=[card()];
  run(g.activate(p,'炸弹',p),r=>bot(g,r));
  assert.equal(t.hp,3);
  p.spirits=1;
  t.skills=['失感'];u.support=-3;
  assert.deepEqual(bot(g,{type:'play',p}),{skill:'消极',target:u});
});

test('炸弹判黑、判红后放弃或无合法目标都消耗灵并关闭幽灵',()=>{
  for (const mode of ['黑','放弃','无目标']) {
    const g=table(),[p,t]=g.players;
    p.spirits=2;
    g.pile=[card('♠'),card(mode==='黑'?'♣':'♥')];
    if (mode==='无目标') p.gear=[card('♠','折戟')];
    let asked=false;
    run(g.activate(p,'炸弹',p),r=>{
      assert.equal(r.title,'炸弹');
      asked=true;
      return null;
    });
    assert.equal(asked,mode==='放弃');
    assert.deepEqual([p.spirits,t.hp,g.pile.length],[1,4,1]);
    assert.equal(g.ghostSuppressed,p);
    assert.deepEqual(g.skillTargets(p,'炸弹'),[]);
    run(g.damage(p,t));
    assert.deepEqual([p.hp,g.pile.length],[3,1]);
  }
});
