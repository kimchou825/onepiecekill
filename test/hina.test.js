'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot}=require('../src/js/game');

const card=(name,suit='♣',rank='7')=>({name,suit,rank});
function setup(role='忠') {
  const g=new Game({general:'日奈',role,random:()=>.32});
  for (const p of g.players) {
    p.hand=[];
    if (p.id) { p.skills=[]; p.hp=p.max=4; }
  }
  g.active=g.players[0];
  g.phase='出牌';
  g.pile=Array.from({length:20},()=>card('闪','♦'));
  return [g,...g.players];
}
function run(stream,answer=req=>assert.fail('意外询问：'+(req.title || req.reason || req.type))) {
  let step=stream.next();
  while (!step.done) step=stream.next(step.value.type==='event' ? null : answer(step.value));
  return step.value;
}

test('日奈在囚徒困境正式选用，普通身份四血、船长五血',()=>{
  const [,p]=setup();
  assert.deepEqual([p.name,p.alias,p.pack,p.faction,p.ability,p.gender,p.rarity,p.hp,p.max],
    ['日奈','黑槛','囚徒困境','军','特','女','稀有',4,4]);
  assert.deepEqual(p.tags,['海军','人类','能力者']);
  assert.deepEqual(p.skills,['羽槛','黑枪','黒槛']);
  assert.equal(setup('主')[1].hp,5);
});

test('羽槛将梅花普通锦囊和延时锦囊当铁索使用，可横置、解除和重铸',()=>{
  const [g,h,q,r]=setup();
  const counter=card('驳令'),delay=card('围城'),borrow=card('借势'),supply=card('断粮');
  h.hand=[counter,delay,borrow,supply];
  for (const c of h.hand) {
    assert.equal(g.playName(h,c),'连营');
    assert.equal(g.plan(h,c).max,2);
  }
  run(g.play(h,counter,[q,r]));
  assert.ok(q.linked && r.linked);
  assert.equal(h.hand.length,5);
  run(g.play(h,delay,[q]));
  assert.equal(q.linked,false);
  assert.deepEqual(q.delays,[]);
  run(g.play(h,borrow,[r]));
  assert.equal(r.linked,false);
  run(g.play(h,supply,[]));
  assert.equal(h.hand.length,3);
  assert.equal(g.log.filter(e=>e.text.includes('【黒槛】')).length,2);
  assert.deepEqual(g.discard,[counter,delay,borrow,supply]);
  assert.equal(g.playName(h,supply),'断粮');
});

test('黒槛每横置一人立即摸一张，被无懈抵消不摸',()=>{
  const [g,h,q,r]=setup();
  const chain=card('连营','♠'),second=card('连营'),reward=card('攻','♥');
  h.hand=[chain,second];
  g.pile.push(reward);
  r.hand=[card('驳令','♠')];
  run(g.play(h,chain,[q,r]),req=>{
    assert.equal(req.need,'驳令');
    assert.equal(h.hand.includes(reward),q.linked);
    return null;
  });
  assert.ok(q.linked && r.linked);
  assert.deepEqual(h.hand.slice(0,2),[second,reward]);
  assert.equal(h.hand.length,3);
  run(g.play(h,second,[q]),req=>req.options[0]);
  assert.ok(q.linked);
  assert.equal(h.hand.length,2);
  assert.equal(g.log.filter(e=>e.text.includes('【黒槛】')).length,2);
});

test('日奈使用铁索不会触发御田的烹刑，照常横置并因黒槛摸牌',()=>{
  const [g,h]=setup('主');
  const q=g.players.find(t=>t.role==='反');
  q.skills=['烹刑'];
  q.cooking=[card('攻')];
  q.hp=1;
  h.hand=[card('连营')];
  run(g.play(h,h.hand[0],[q]));
  assert.ok(q.alive && q.linked);
  assert.equal(q.cooking.length,1);
  assert.equal(h.hand.length,1);
  assert.ok(g.log.some(e=>e.text.includes('【黒槛】')));
});

test('黒槛重铸只摸一张，不叠加使用奖励，其他角色将铁索当杀不触发',()=>{
  const [g,h,q]=setup();
  h.hand=[card('连营','♠')];
  run(g.play(h,h.hand[0],[]));
  assert.equal(h.hand.length,1);
  g.active=q;
  q.hand=[card('连营')];
  run(g.play(q,q.hand[0],[h]),()=>null);
  assert.equal(h.hand.length,1);
  assert.equal(q.hand.length,0);
  assert.equal(g.log.filter(e=>e.text.includes('【黒槛】')).length,0);
});

test('羽槛保留梅花装备和基本牌原效果，其他花色锦囊不变',()=>{
  const [g,h]=setup();
  const armor=card('藤甲'),wine=card('酒'),trick=card('拆营','♠');
  h.hand=[armor,wine,trick];
  for (const c of h.hand) assert.equal(g.playName(h,c),c.name);
  run(g.play(h,armor,[]));
  assert.ok(h.gear.includes(armor));
  run(g.play(h,wine,[]));
  assert.ok(h.drank && g.hasWine(h));
});

test('梅花毒摸到时可转交，不能重铸，公开弃置照常失去体力',()=>{
  const [g,h]=setup();
  const poison=card('毒');
  g.pile.push(poison);
  let offered=false;
  run(g.drawCards(h,1),req=>{
    assert.equal(req.title,'摸到毒');
    offered=true;
    return null;
  });
  assert.ok(offered);
  assert.deepEqual(h.hand,[poison]);
  assert.equal(g.playName(h,poison),'毒');
  assert.ok(g.plan(h,poison).reason);
  run(g.drop(h,[poison]));
  assert.equal(h.hp,3);
});

test('日奈可以响应梅花杀和酒，梅花无懈只能作铁索，消极时只能重铸',()=>{
  const [g,h,q]=setup();
  const counter=card('驳令');
  h.hand=[card('攻'),counter,card('酒')];
  assert.equal(run(g.reply(h,'驳令','响应',h)),false);
  for (const need of ['攻','酒']) assert.ok(run(g.reply(h,need,'响应',h),req=>req.options[0]));
  g.negative=h;
  assert.equal(g.plan(h,counter).recastOnly,true);
  assert.throws(()=>run(g.play(h,counter,[q])),/目标无效/);
  run(g.play(h,counter,[]));
  assert.equal(h.hand.length,1);
});

test('其他角色的铁索作普通杀，受次数、距离及防具限制，不可重铸',()=>{
  const [g,h,q,r,,far]=setup();
  g.active=q;
  const chain=card('连营'),second=card('连营','♠');
  q.hand=[chain,second];
  assert.equal(g.plan(q,chain).min,1);
  assert.ok(!g.plan(q,chain).targets.includes(far));
  assert.throws(()=>run(g.play(q,chain,[])),/目标无效/);
  r.gear=[card('仁王盾')];
  assert.ok(g.plan(q,chain).targets.includes(r));
  assert.equal(g.plan(q,chain).blocked.get(r),'仁王盾');
  run(g.play(q,chain,[h]));
  assert.equal(h.hp,3);
  assert.equal(g.attacks,1);
  assert.match(g.plan(q,second).reason,/次数/);
  g.negative=q;
  assert.ok(!g.plan(q,second).recastOnly);
  assert.equal(g.discard.at(-1),chain);
  assert.equal(chain.name,'连营');
});

test('羽槛对其他角色可当杀或闪打出，借刀受命出杀后仍按杀结算',()=>{
  const [g,h,q,r]=setup();
  const pick=req=>req.options[0];
  q.hand=[card('连营'),card('连营','♠'),card('连营')];
  assert.ok(run(g.reply(q,'攻','决斗',h),pick));
  run(g.strike(h,q,'攻',1,card('攻','♦')),pick);
  assert.equal(q.hp,4);
  q.gear=[card('青釭剑')];
  h.hand=[card('借势','♠')];
  run(g.play(h,h.hand[0],[q,r]),pick);
  assert.equal(r.hp,3);
  assert.equal(q.hand.length,0);
  assert.equal(q.gear.length,1);
});

test('羽槛只影响手牌，换手、日奈离场即时失效，虚拟铁索及存牌不受影响',()=>{
  const [g,h,q]=setup();
  const c=card('连营','♠');
  h.hand=[c];
  assert.equal(g.playName(h,c),'连营');
  run(g.giveCard(h,q,c,'测试'));
  assert.equal(g.playName(q,c),'攻');
  assert.equal(g.playName(q,{name:'连营',writing:true}),'连营');
  q.cargo.push(q.hand.pop());
  assert.equal(g.playName(q,c),'连营');
  q.hand.push(q.cargo.pop());
  h.alive=false;
  assert.equal(g.plan(q,c).min,0);
  assert.equal(g.playName(q,c),'连营');
  assert.equal(run(g.reply(q,'闪','测试',h)),false);
});

test('黑枪不改变普通杀的牌种，明置藤甲不影响选人，青釭剑能忽略防具',()=>{
  const [g,h,q,r]=setup();
  q.gear=[card('藤甲')];
  const attack=card('攻','♦');
  h.hand=[attack];
  const plan=g.plan(h,attack);
  assert.equal(plan.blocked.get(q),'藤甲');
  assert.ok(plan.targets.includes(q));
  assert.ok(g.misledTargets(h,r).includes(q));
  h.gear=[card('青釭剑')];
  assert.ok(g.plan(h,attack).targets.includes(q));
  assert.ok(g.misledTargets(h,r).includes(q));
  run(g.play(h,attack,[q]));
  assert.equal(q.hp,3);
});

test('暗置藤甲在结算时挡住黑枪的普通杀，不造成伤害也不解除连环',()=>{
  const [g,h,q,r]=setup();
  q.linked=r.linked=true;
  g.silence={owner:r,group:[q,r]};
  g.active=q;
  run(g.equip(q,card('藤甲')));
  g.active=h;
  const attack=card('攻','♦');
  h.hand=[attack];
  assert.ok(g.plan(h,attack).targets.includes(q));
  run(g.play(h,attack,[q]));
  assert.deepEqual([q.hp,r.hp,q.linked,r.linked,g.attacks],[4,4,true,true,1]);
  assert.ok(g.log.some(e=>e.text.includes('暗置装备挡下')));
});

test('黑枪命中后可传导至装备藤甲的角色，不触发藤甲加伤或书室',()=>{
  const [g,h,q,r]=setup();
  q.linked=r.linked=true;
  r.gear=[card('藤甲')]; r.skills=['书室']; r.books=[card('闪')];
  const attack=card('攻','♦');
  h.hand=[attack];
  assert.ok(g.plan(h,attack).targets.includes(q));
  run(g.damage(q,h));
  assert.ok(q.linked && r.linked);
  run(g.play(h,attack,[q]));
  assert.deepEqual([q.hp,r.hp,q.linked,r.linked,r.books.length],[2,3,false,false,1]);
});

test('黑枪不影响刺杀通过藤甲且不传导，黑色普通杀仍受仁王盾抵挡',()=>{
  const [g,h,q,r]=setup();
  q.linked=r.linked=true;
  q.gear=[card('仁王盾')];
  const normal=card('攻','♠');
  assert.equal(g.plan(h,normal).blocked.get(q),'仁王盾');
  run(g.strike(h,q,'攻',1,normal));
  assert.equal(q.hp,4);
  q.gear=[card('藤甲')];
  h.hand=[card('刺攻','♠')];
  assert.equal(g.plan(h,h.hand[0]).blocked,undefined);
  run(g.play(h,h.hand[0],[q]));
  assert.deepEqual([q.hp,r.hp,q.linked,r.linked],[3,4,true,true]);
});

test('黑枪不改变火杀、雷杀原属性',()=>{
  for (const [name,extra] of [['炎攻',1],['雷攻',0]]) {
    const [g,h,q,r]=setup();
    q.linked=r.linked=true;
    r.gear=[card('藤甲')];
    const c=card(name,'♥');
    h.hand=[c];
    run(g.play(h,c,[q]));
    assert.deepEqual([q.hp,r.hp,q.linked,r.linked],[3,3-extra,false,false]);
  }
});

test('人机能先用梅花锦囊横置敌人，再以梅花杀触发黑枪',()=>{
  const [g,h,q]=setup('反');
  const r=g.lord;
  assert.ok(!g.inAttackRange(h,r));
  const distant=g.players.find(t=>t!==h && t!==r && !g.inAttackRange(h,t));
  distant.support=5;
  const chain=card('围城'),attack=card('攻');
  h.hand=[attack,chain];
  const action=bot(g,{p:h,type:'play'});
  assert.equal(action.card,chain);
  assert.ok(action.targets.includes(q));
  assert.ok(action.targets.includes(r));
  run(g.play(h,action.card,action.targets));
  const slash=bot(g,{p:h,type:'play'});
  assert.equal(slash.card,attack);
  run(g.play(h,slash.card,slash.targets));
  assert.equal(r.hp,3);
});
