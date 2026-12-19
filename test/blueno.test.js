'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot}=require('../src/js/game');

const card=(name='攻',suit='♠')=>({name,suit,rank:'7'});
function table() {
  const g=new Game({general:'布鲁诺',role:'主',random:()=>.32});
  for (const t of g.players) {
    t.hand=[];
    if (t.id) { t.skills=[];t.hp=t.max=4; }
  }
  g.phase='出牌';
  return g;
}
function run(stream,answer=()=>null) {
  let item=stream.next();
  while (!item.done) item=stream.next(item.value.type==='event'?null:answer(item.value));
  return item.value;
}
const accept=r=>r.title==='门门'?r.options[0]:null;

test('布鲁诺基础体力和上限均为四，船长加一点',()=>{
  for (const role of '主忠反内') {
    const p=new Game({general:'布鲁诺',role,random:()=>.32}).players[0];
    const hp=role==='主'?5:4;
    assert.deepEqual([p.hp,p.max],[hp,hp]);
  }
});

test('布鲁诺入局，主动门门只弃手牌，取消不消耗，手牌越距仍须满足目标和防具限制',()=>{
  const g=table(),[p,,t]=g.players;
  assert.deepEqual([p.pack,p.faction,p.baseHp,p.gender,p.ability,p.skills],['异世之旅','政',4,'男','特',['门门','酒保']]);
  const cost=card('闪'),slash=card(),steal=card('夺粮'),delay=card('断粮'),stored=card();
  p.gear=[card('木牛流马')];p.cargo=[stored];
  assert.deepEqual(g.skillTargets(p,'门门'),[]);
  p.hand=[cost,slash,steal,delay];t.hand=[card()];
  run(g.activate(p,'门门',p),r=>{assert.deepEqual(r.options,p.hand);return null});
  assert.ok(!g.plan(p,slash).targets.includes(t));
  run(g.activate(p,'门门',p),accept);
  assert.ok(g.discard.includes(cost));
  for (const c of p.hand) assert.ok(g.plan(p,c).targets.includes(t));
  assert.ok(!g.inAttackRange(p,t));
  assert.ok(!g.plan(p,stored).targets.includes(t));
  t.gear=[card('仁王盾')];
  assert.ok(!g.plan(p,slash).targets.includes(t));
  t.gear=[];
  g.silence={owner:p,group:[p]};
  assert.ok(!g.plan(p,slash).targets.includes(t));
  g.silence=null;
  g.extraPlay=true;
  run(g.playPhase(p));
  assert.ok(g.plan(p,slash).targets.includes(t));
  g.resetTurn();
  assert.ok(!g.plan(p,slash).targets.includes(t));
});

test('门门不响应任何基本牌，实体杀、虚拟杀和多目标杀都不能挡',()=>{
  for (const name of ['攻','炎攻','雷攻','刺攻','药','酒','毒','闪']) {
    const g=table(),[p,a,b]=g.players;
    g.active=a;
    p.hand=[card('酒')];
    const never=()=>assert.fail('基本牌不应询问门门');
    assert.equal(run(g.avoidCard(p,a,name),never),false);
    if (['攻','炎攻','雷攻','刺攻'].includes(name)) {
      run(g.attackTargets(a,[p,b],name,1,card(name)),never);
      run(g.attackTargets(b,[p],name,1,null,true),never);
      assert.deepEqual([p.hp,b.hp],[p.max-2,3]);
    }
    assert.deepEqual([p.doorUsed,p.hand.length],[false,1]);
  }
});

test('其他角色回合的门门取消不计次，挡锦囊后额外阶段不重置，换回合可再用',()=>{
  const g=table(),[p,a,b]=g.players;
  g.active=a;
  p.hand=[card('酒'),card('酒')];
  run(g.single(b,p,'单挑'),r=>r.options[0]==='发动'?'发动':null);
  assert.deepEqual([p.hp,p.doorUsed,p.hand.length],[p.max-1,false,2]);
  run(g.single(b,p,'单挑'),accept);
  assert.deepEqual([p.hp,p.doorUsed,p.hand.length],[p.max-1,true,1]);
  g.extraPlay=true;
  run(g.playPhase(a));
  run(g.single(a,p,'单挑'),accept);
  assert.equal(p.hp,p.max-2);
  g.active=b;g.resetTurn();
  run(g.single(b,p,'单挑'),accept);
  assert.deepEqual([p.hp,p.hand.length],[p.max-2,0]);
});

test('门门对群体锦囊和铁索只保护自己，未跳过其他目标',()=>{
  for(const name of ['伏兵','连营']) {
    const g=table(),[p,a,b]=g.players;
    g.active=a;p.hand=[card('酒')];
    const c=card(name);a.hand=[c];
    run(g.play(a,c,name==='伏兵'?[]:[p,b]),accept);
    assert.deepEqual([p.hp,p.linked,p.hand.length],[p.max,false,0]);
    assert.ok(name==='连营'?b.linked:b.hp===3);
    assert.equal(g.discard.filter(x=>x===c).length,1);
  }
});

test('门门能拒绝延时锦囊和普通锦囊，自身回合、技能伤害或没有手牌时不能发动',()=>{
  for(const name of ['断粮','单挑','夺粮']) {
    const g=table(),[p,a]=g.players;
    g.active=a;p.hand=[card('闪'),card('药')];
    const c=card(name);a.hand=[c];
    run(g.play(a,c,[p]),accept);
    assert.deepEqual([p.hp,p.hand.length,p.delays.length,a.hand.length],[p.max,1,0,0]);
    assert.ok(g.discard.includes(c));
  }
  const g=table(),[p,a]=g.players;
  p.hand=[card('酒')];
  run(g.attackTargets(a,[p],'攻',1,card()),accept);
  g.active=a;
  run(g.damage(p,a,1,'火'),accept);
  assert.deepEqual([p.hp,p.doorUsed,p.hand.length],[p.max-2,false,1]);
  p.hand=[];p.cargo=[card('酒')];
  run(g.attackTargets(a,[p],'攻',1,card()),accept);
  assert.equal(p.hp,p.max-3);
});

test('酒保保留原牌用法和实体牌，酒次数共用，酒杀只加一次',()=>{
  const g=table(),[p,t]=g.players;
  const black=card('单挑'),red=card('闪','♥'),club=card('攻','♣'),stored=card(),wine=card('酒');
  p.hand=[black,red,club,wine];p.cargo=[stored];
  assert.ok(g.plan(p,black).targets.includes(t));
  for(const c of [red,club,stored])assert.ok(g.plan(p,c,'酒保').reason);
  assert.ok(g.modes(p,black).includes('酒保'));
  run(g.play(p,black,[],'酒保'));
  assert.equal(black.name,'单挑');
  assert.ok(g.discard.includes(black));
  assert.ok(g.plan(p,wine).reason);
  assert.ok(!g.modes(p,card()).includes('酒保'));
  run(g.play(p,club,[t]));
  assert.equal(t.hp,2);
  assert.equal(g.hasWine(p),false);
  assert.match(g.log.map(e=>e.text).join(' '),/决斗（酒保，视为酒）/);
});

test('酒保允许濒死自救、响应酒，不能救别人，消极和大佛照常限制手牌',()=>{
  const g=table(),[p,t]=g.players;
  const c=card('单挑'),other=card('闪');
  p.hand=[c,other];p.hp=1;p.drank=true;
  assert.equal(g.canRescue(p,c,t),false);
  assert.ok(!g.modes(p,c).includes('酒保'));
  g.negative=p;
  assert.equal(g.canSelfRescue(p,c),false);
  g.negative=null;g.active=t;
  g.buddhaSeals=[{suit:'♠',rank:'K',exempt:[]}];
  assert.equal(g.canSelfRescue(p,c),false);
  g.buddhaSeals=[];
  run(g.loseHp(p,1,'测试'),r=>r.options[0]);
  assert.deepEqual([p.alive,p.hp,p.hand.length],[true,1,1]);
  assert.ok(g.discard.includes(c));
  assert.equal(run(g.reply(p,'酒','测试',t),r=>r.options[0]),other);
  assert.ok(g.discard.includes(other));
});

test('酒保转化黑桃毒，公开使用失去体力，寂静暗用不扣',()=>{
  for(const silent of [false,true]) {
    const g=table(),[p]=g.players;
    const poison=card('毒');p.hand=[poison];
    if(silent)g.silence={owner:p,group:[p]};
    run(g.play(p,poison,[],'酒保'));
    assert.equal(p.hp,silent?p.max:p.max-1);
    assert.ok(g.hasWine(p));
    assert.ok(g.discard.includes(poison));
  }
});

test('人机保留能越距的牌，并能以另一张黑桃发动酒保',()=>{
  const g=table(),[p,,t]=g.players;
  t.support=-6;
  const slash=card('攻','♥'),cost=card('落雷'),spare=card('单挑');
  p.hand=[slash,cost,spare];
  const action=bot(g,{type:'play',p});
  assert.equal(action.skill,'门门');
  run(g.activate(p,action.skill,p),r=>bot(g,r));
  assert.ok(p.hand.includes(slash));
  assert.equal(bot(g,{type:'play',p}).mode,'酒保');
});

test('借刀杀人的受击者不能用门门防火杀，之后仍能挡决斗',()=>{
  const g=table(),[p,holder,user]=g.players;
  g.active=user;
  const borrow=card('借势'),slash=card('炎攻');
  user.hand=[borrow];holder.hand=[slash];holder.gear=[card('青釭剑')];p.hand=[card('酒')];
  const reasons=[];
  run(g.play(user,borrow,[holder,p]),r=>{
    if (r.type==='reply' && r.forced) return slash;
    if (r.title==='门门' && r.options[0]==='发动') reasons.push(r.reason);
    return accept(r);
  });
  assert.deepEqual(reasons,[]);
  assert.deepEqual([p.hp,p.hand.length,p.doorUsed],[p.max-1,1,false]);
  assert.ok(g.discard.includes(slash));
  run(g.single(user,p,'单挑'),accept);
  assert.deepEqual([p.hp,p.hand.length,p.doorUsed],[p.max-1,0,true]);
});

test('布鲁诺正常出闪，仍能在同回合防下一张锦囊',()=>{
  const g=table(),[p,t]=g.players;
  g.active=t;
  const dodge=card('闪','♥');
  p.hand=[card('酒'),dodge];
  run(g.strike(t,p,'攻',1,card()),r=>{assert.equal(r.type,'reply');return dodge;});
  assert.deepEqual([p.hp,p.hand.length,p.doorUsed],[p.max,1,false]);
  run(g.single(t,p,'单挑'),accept);
  assert.deepEqual([p.hp,p.hand.length,p.doorUsed],[p.max,0,true]);
});
