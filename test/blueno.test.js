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

test('布鲁诺基础体力和上限均为三，船长加一点',()=>{
  for (const role of '主忠反内') {
    const p=new Game({general:'布鲁诺',role,random:()=>.32}).players[0];
    const hp=role==='主'?4:3;
    assert.deepEqual([p.hp,p.max],[hp,hp]);
  }
});

test('布鲁诺入局，主动门门只弃手牌，取消不消耗，手牌越距仍须满足目标和防具限制',()=>{
  const g=table(),[p,,t]=g.players;
  assert.deepEqual([p.pack,p.faction,p.baseHp,p.gender,p.ability,p.skills],['异世之旅','政',3,'男','特',['门门','酒保']]);
  const cost=card('闪'),slash=card(),steal=card('夺粮'),delay=card('断粮'),stored=card();
  p.gear=[card('木牛流马')];p.cargo=[stored];
  assert.deepEqual(g.skillTargets(p,'门门'),[]);
  p.hand=[cost,slash,steal,delay];t.hand=[card()];
  run(g.offerDoor(p),()=>null);
  assert.ok(!g.plan(p,slash).targets.includes(t));
  g.pile.push(card('攻','♥'));
  run(g.playPhase(p),accept);
  assert.ok(g.discard.includes(cost));
  for (const c of p.hand) assert.ok(g.plan(p,c).targets.includes(t));
  assert.ok(!g.inAttackRange(p,t));
  assert.ok(!g.plan(p,stored).targets.includes(t));
  t.gear=[card('仁王盾')];
  assert.ok(g.plan(p,slash).targets.includes(t));
  assert.equal(g.plan(p,slash).blocked.get(t),'仁王盾');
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

test('门门空手判黑能挡实体和虚拟杀，只保护自己，每轮一次',()=>{
  for (const name of ['攻','炎攻','雷攻','刺攻']) {
    const g=table(),[p,a,b]=g.players;
    g.active=a;
    g.pile.push(card('闪','♣'));
    run(g.attackTargets(a,[p,b],name,1,card(name)),accept);
    assert.deepEqual([p.hp,b.hp,p.doorRound===g.round],[p.max,3,true]);
    run(g.attackTargets(b,[p],name,1,null,true),accept);
    assert.equal(p.hp,p.max-1);
    g.resetTurn();g.round++;
    g.pile.push(card());
    run(g.attackTargets(b,[p],name,1,null,true),accept);
    assert.equal(p.hp,p.max-1);
  }
});

test('门门判红可放弃弃牌，仍消耗本轮的判定',()=>{
  const g=table(),[p,a]=g.players;
  g.active=a;
  p.hand=[card('酒')];
  g.pile.push(card('药','♦'));
  run(g.attackTargets(a,[p],'攻',1,card()),r=>r.options[0]==='发动'?'发动':null);
  assert.deepEqual([p.hp,p.hand.length,p.doorRound===g.round],[p.max-1,1,true]);
});

test('其他角色回合的门门取消不计次，挡锦囊后额外阶段不重置，换回合仍不能用，下轮可再用',()=>{
  const g=table(),[p,a,b]=g.players;
  g.active=a;
  p.hand=[card('酒'),card('酒')];
  g.pile.push(card('药','♥'),card('药','♥'));
  run(g.single(b,p,'单挑'));
  assert.deepEqual([p.hp,p.doorRound===g.round,p.hand.length],[p.max-1,false,2]);
  run(g.single(b,p,'单挑'),accept);
  assert.deepEqual([p.hp,p.doorRound===g.round,p.hand.length],[p.max-1,true,1]);
  g.extraPlay=true;
  run(g.playPhase(a));
  run(g.single(a,p,'单挑'),accept);
  assert.equal(p.hp,p.max-2);
  g.active=b;g.resetTurn();
  assert.equal(run(g.avoidCard(p,b,'单挑'),accept),false);
  g.round++;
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

test('门门能拒绝延时锦囊和普通锦囊，自身回合也能判，技能伤害不能发动，空手判红不能弃牌',()=>{
  for(const name of ['断粮','单挑','夺粮']) {
    const g=table(),[p,a]=g.players;
    g.active=a;p.hand=[card('闪'),card('药')];
    const c=card(name);a.hand=[c];
    run(g.play(a,c,[p]),accept);
    assert.deepEqual([p.hp,p.hand.length,p.delays.length,a.hand.length],[p.max,1,0,0]);
    assert.ok(g.discard.includes(c));
  }
  const g=table(),[p,a]=g.players;
  g.active=p;
  p.hand=[card('酒')];
  g.pile.push(card('攻','♠'));
  run(g.attackTargets(a,[p],'攻',1,card()),accept);
  g.active=a;
  run(g.damage(p,a,1,'火'),accept);
  assert.deepEqual([p.hp,p.doorRound===g.round,p.hand.length],[p.max-1,true,1]);
  g.round++;g.pile.push(card('攻','♥'));
  p.hand=[];p.cargo=[card('酒')];
  run(g.attackTargets(a,[p],'攻',1,card()),accept);
  assert.equal(p.hp,p.max-2);
});

test('酒保保留原牌用法和实体牌，酒次数共用，酒杀只加一次',()=>{
  const g=table(),[p,t]=g.players;
  const black=card('单挑'),red=card('闪','♥'),club=card('攻','♣'),stored=card(),wine=card('酒');
  p.hand=[black,red,club,wine];p.cargo=[stored];
  assert.ok(g.plan(p,black).targets.includes(t));
  for(const c of [red,stored])assert.ok(g.plan(p,c,'酒保').reason);
  for(const c of [black,club])assert.ok(g.modes(p,c).includes('酒保'));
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

for (const suit of ['♠','♣']) test(suit+'酒保允许濒死自救、响应酒，不能救别人，消极和大佛照常限制手牌',()=>{
  const g=table(),[p,t]=g.players;
  const c=card('单挑',suit),other=card('闪',suit);
  p.hand=[c,other];p.hp=1;p.drank=true;
  assert.equal(g.canRescue(p,c,t),false);
  assert.ok(!g.modes(p,c).includes('酒保'));
  g.negative=p;
  assert.equal(g.canSelfRescue(p,c),false);
  g.negative=null;g.active=t;
  g.buddhaSeals=[{suit,rank:'K',exempt:[]}];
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
  g.pile.push(card('闪','♦'));
  run(g.offerDoor(p),r=>bot(g,r));
  assert.equal(g.openDoor,p);
  assert.ok(p.hand.includes(slash));
  assert.equal(bot(g,{type:'play',p}).mode,'酒保');
});

test('借刀杀人的受击者能用门门防火杀，之后不能再挡决斗',()=>{
  const g=table(),[p,holder,user]=g.players;
  g.active=user;
  const borrow=card('借势'),slash=card('炎攻');
  user.hand=[borrow];holder.hand=[slash];holder.gear=[card('青釭剑')];p.hand=[card('酒')];
  const reasons=[];
  g.pile.push(card('闪','♣'));
  run(g.play(user,borrow,[holder,p]),r=>{
    if (r.type==='reply' && r.forced) return slash;
    if (r.title==='门门' && r.options[0]==='发动') reasons.push(r.reason);
    return accept(r);
  });
  assert.equal(reasons.length,1);
  assert.deepEqual([p.hp,p.hand.length,p.doorRound===g.round],[p.max,1,true]);
  assert.ok(g.discard.includes(slash));
  run(g.single(user,p,'单挑'),accept);
  assert.deepEqual([p.hp,p.hand.length,p.doorRound===g.round],[p.max-1,1,true]);
});

test('布鲁诺正常出闪，仍能在同回合防下一张锦囊',()=>{
  const g=table(),[p,t]=g.players;
  g.active=t;
  const dodge=card('闪','♥');
  p.hand=[card('酒'),dodge];
  run(g.strike(t,p,'攻',1,card()),r=>r.type==='reply'?dodge:null);
  assert.deepEqual([p.hp,p.hand.length,p.doorRound===g.round],[p.max,1,false]);
  run(g.single(t,p,'单挑'),accept);
  assert.deepEqual([p.hp,p.hand.length,p.doorRound===g.round],[p.max,0,true]);
});

test('布鲁诺人机保留最后的桃，让船长拆掉忠臣的乐不思蜀',()=>{
  const g=new Game({general:'布鲁诺',role:'忠',random:()=>.32});
  const p=g.players[0],q=g.lord;
  for(const t of g.players){t.hand=[];if(t!==p)t.skills=[];}
  const peach=card('药','♥'),delay=card('围城'),trick=card('拆营');
  p.hp=1;p.support=3;p.hand=[peach];p.delays=[delay];
  g.active=q;g.phase='出牌';q.hand=[trick];
  run(g.play(q,trick,[p]),r=>bot(g,r));
  assert.deepEqual(p.hand,[peach]);
  assert.deepEqual(p.delays,[]);
  assert.equal(p.doorRound===g.round,false);
});

test('门门人机识别友方拆负面装备，仍可拒绝敌方拆牌，手动可以选择发动',()=>{
  for(const name of ['拆营','夺粮','互市']){
    const g=table(),[p,a]=g.players;
    g.active=a;a.support=5;
    p.hand=[card('攻')];p.gear=[card('折戟')];
    const ask=()=>g.avoidCard(p,a,name).next().value;
    const prompt=ask();
    assert.equal(prompt.optional,true);
    assert.equal(bot(g,prompt),null);
    a.support=-5;
    assert.equal(bot(g,ask()),'发动');
    a.support=5;
    run(g.avoidCard(p,a,name),accept);
    assert.ok(p.doorRound===g.round);
  }
});

test('门门人机不为无后续手牌的火攻交牌，仍防致命决斗，不根据暗牌名称改变决定',()=>{
  const g=table(),[p,a]=g.players;
  p.hp=1;p.hand=[card('药','♥')];g.active=a;a.support=-4;
  const answer=name=>bot(g,g.avoidCard(p,a,name).next().value);
  assert.equal(answer('火计'),null);
  assert.equal(answer('单挑'),'发动');
  g.silence={owner:a,group:[a]};
  assert.ok(g.quietFor(p));
  assert.equal(answer('火计'),answer('单挑'));
});

test('布鲁诺人机一血保留最后一张可自救的黑桃，不为免疫雷伤的目标开门',()=>{
  const g=table(),[p,,far]=g.players;
  far.support=-6;
  const slash=card('雷攻','♥'),spade=card('落雷');
  p.hand=[slash,spade];p.hp=1;
  const next=()=>bot(g,{type:'play',p});
  g.pile.push(card('闪','♥'));
  run(g.offerDoor(p),r=>bot(g,r));
  assert.equal(g.openDoor,null);
  assert.notEqual(next()?.mode,'酒保');
  p.hp=4;far.skills=['橡胶'];
  g.pile.push(card('闪','♥'));
  run(g.offerDoor(p),r=>bot(g,r));
  assert.equal(g.openDoor,null);
  far.skills=[];
  run(g.offerDoor(p),r=>bot(g,r));
  assert.equal(g.openDoor,p);
});

test('酒保可使用两种黑色手牌，饮酒仍限黑桃，非手牌不能转酒',()=>{
  const g=table(),[p,t]=g.players;
  t.skills=['饮酒'];
  for (const suit of ['♠','♣','♥','♦']) {
    const a=card('攻',suit),b=card('攻',suit),other=card('攻',suit);
    p.hand=[a];t.hand=[b];
    assert.equal(g.canBartend(p,a),['♠','♣'].includes(suit));
    assert.equal(g.canBartend(t,b),suit==='♠');
    assert.ok(!g.canBartend(p,other));
  }
});

test('低血时主动门门保留最后可转酒的梅花，优先弃掉其他牌',()=>{
  const g=table(),[p,,far]=g.players;
  far.support=-6;
  const a=card('雷攻','♥'),b=card('落雷','♣');
  p.hp=2;p.hand=[a,b];
  g.pile.push(card('闪','♥'),card('闪','♥'));
  run(g.offerDoor(p),r=>bot(g,r));
  assert.equal(g.openDoor,null);
  p.hand.push(card('落雷','♥'));
  run(g.offerDoor(p),r=>bot(g,r));
  assert.equal(g.openDoor,p);
  assert.deepEqual(p.hand,[a,b]);
});

test('低血弃牌保留最后可转酒的梅花',()=>{
  const g=table(),[p]=g.players;
  const c=card('单挑','♣');
  p.hp=1;p.hand=[c,card('攻','♥'),card('雷攻','♦')];
  assert.ok(!bot(g,{type:'discard',p,count:2}).includes(c));
});

test('两血人机仅在有机会以酒杀击杀时用最后一张自救牌',()=>{
  const g=table(),[p,t]=g.players;
  t.support=-6;t.hp=2;
  const slash=card('攻','♥'),spare=card('落雷','♣');
  p.hand=[slash,spare];p.hp=2;
  const next=()=>bot(g,{type:'play',p});
  t.armor=1;
  assert.notEqual(next()?.mode,'酒保');
  t.armor=0;
  const action=next();
  assert.equal(action.mode,'酒保');
  assert.equal(action.card,spare);
  run(g.play(p,spare,[],'酒保'));
  assert.ok(g.hasWine(p));
  assert.ok(g.discard.includes(spare));
});

test('门门人机有藤甲时不重复防御明牌南蛮万箭，暗牌不读取名称',()=>{
  for (const name of ['伏兵','箭雨']) {
    const g=table(),[p,t]=g.players;
    p.gear=[card('藤甲')];p.hand=[card('落雷','♦')];g.active=t;t.support=-5;
    assert.equal(run(g.avoidCard(p,t,name),r=>bot(g,r)),false);
    assert.equal(p.hand.length,1);
    g.silence={owner:t,group:[t]};
    const get=n=>bot(g,g.avoidCard(p,t,n).next().value);
    assert.equal(get(name),get('单挑'));
  }
});

test('人机正常响应群攻可保留门门防备同一回合的后续牌',()=>{
  for (const [mass,answer] of [['伏兵','攻'],['箭雨','闪']]) {
    const g=table(),[p,t]=g.players;
    p.hand=[card(answer,'♦')];g.active=t;t.support=-5;
    assert.equal(run(g.avoidCard(p,t,mass),r=>bot(g,r)),false);
    assert.equal(p.hand.length,1);
    assert.equal(bot(g,g.avoidCard(p,t,'单挑').next().value),'发动');
  }
});

test('出牌阶段开始时判黑无需手牌，防御另计，判红不弃牌不能在阶段中重试',()=>{
  for (const black of [true,false]) {
    const g=table(),[p,q]=g.players;
    g.active=p;
    if (!black) p.hand=[card('闪')];
    g.pile.push(card(),card('闪',black?'♣':'♦'));
    let asks=0;
    run(g.playPhase(p),r=>{
      if (r.title==='门门' && r.options[0]==='发动') { asks++; return '发动'; }
      return null;
    });
    assert.equal(asks,1);
    assert.equal(g.openDoor===p,black);
    assert.deepEqual(g.skillTargets(p,'门门'),[]);
    assert.equal(run(g.avoidCard(p,q,'攻'),accept),true);
    assert.equal(run(g.avoidCard(p,q,'攻'),accept),false);
  }
});
