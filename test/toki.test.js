'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,range}=require('../src/js/game');

const card=(name,suit='♦',rank='7')=>({name,suit,rank});
function table() {
  const g=new Game({general:'光月时',role:'忠',random:()=>.32});
  for (const t of g.players) {
    if (t.id) { t.skills=[]; t.hp=t.max=4; }
    t.hand=[];
  }
  g.active=g.players[0];
  g.phase='出牌';
  g.pile=Array.from({length:30},()=>card('闪'));
  return [g,...g.players];
}
function run(stream,answer=()=>null) {
  let step=stream.next();
  while (!step.done) step=stream.next(step.value.type==='event' ? undefined : answer(step.value));
  return step.value;
}

test('光月时进入异世之旅，穿越从底连续摸牌，判定和他人摸牌仍取顶',()=>{
  const [g,p,q]=table();
  assert.deepEqual([p.pack,p.alias,p.faction,p.hp,p.gender,p.ability,p.tags,p.skills],
    ['异世之旅','时夫人','民',4,'女','知',['和之国','光月家','人类','能力者'],['穿越','时间','托志']]);
  const a=card('闪'),b=card('攻'),c=card('酒'),d=card('药');
  g.pile=[a,b,c,d];
  run(g.drawCards(p,2));
  assert.deepEqual(p.hand,[a,b]);
  assert.equal(g.judgmentCard(),d);
  g.draw(q,1);
  assert.equal(q.hand[0],c);
  assert.ok(g.peachesChanged);
});

test('穿越按弃置执行者移出牌，拆桥本身正常弃置，被拆也进弃牌堆',()=>{
  const [g,p,q]=table();
  const trick=card('拆营'),own=card('闪'),lost=card('药'),other=card('攻');
  p.hand=[trick,own,lost]; q.hand=[other];
  run(g.play(p,trick,[q]),()=>({handIndex:0}));
  run(g.drop(p,[own]));
  run(g.take(q,p,'拆营'),()=>({handIndex:0}));
  assert.deepEqual(g.removed,[other,own]);
  assert.deepEqual(g.discard,[trick,lost]);
  g.pile=[];
  assert.equal(g.draw(p,3),2);
  assert.equal(g.winner,'平局');
  assert.deepEqual(g.removed,[other,own]);
});

test('穿越移出公开弃置的毒仍流失体力，打出的闪正常进弃牌堆',()=>{
  const [g,p,q]=table();
  const toxin=card('毒'),dodge=card('闪');
  p.hand=[toxin,dodge];
  run(g.drop(p,[toxin]));
  assert.equal(p.hp,3);
  run(g.reply(p,'闪','测试',q),()=>dodge);
  assert.deepEqual(g.removed,[toxin]);
  assert.deepEqual(g.discard,[dodge]);
  assert.equal(p.lastHandName,null);
});

test('时间记录应对杀使用的闪，转化牌记录闪，万箭打出与木牛存牌不更新',()=>{
  const [g,p,q]=table();
  const dodge=card('闪'),peach=card('药'),cost=card('整军');
  p.lastHandName='攻';
  p.hand=[dodge,peach,cost];
  run(g.mass(q,'箭雨',[],[p]),()=>dodge);
  assert.equal(p.lastHandName,'攻');
  p.cargo=[card('闪')];
  run(g.strike(q,p,'攻',1,card('攻')),()=>p.cargo[0]);
  assert.equal(p.lastHandName,'攻');
  g.peachesChanged=true;
  run(g.strike(q,p,'雷攻',1,card('雷攻')),()=>peach);
  assert.equal(p.lastHandName,'闪');
  run(g.strike(q,p,'攻',1,card('攻')),r=>r.options.find(c=>c.timeCost===cost));
  assert.ok(g.phaseUsed.has('时间'));
  assert.deepEqual([p.hp,p.hand.length,p.cargo.length],[p.max,0,0]);
});

test('时间只记录本人的手牌使用，杀被闪后受次数、距离和支付牌花色限制',()=>{
  const [g,p,q,far]=table();
  const slash=card('攻'),black=card('闪','♠'),red=card('闪','♥');
  p.hand=[slash,black,red];
  q.hand=[card('闪')];
  assert.equal(g.timeCards(p).length,0);
  run(g.play(p,slash,[q]),r=>r.options[0]);
  assert.equal(q.hp,4);
  assert.equal(p.lastHandName,'攻');
  assert.deepEqual(g.timeCards(p),[]);
  p.gear=[card('诸葛连弩')]; q.gear=[card('仁王盾')];
  for (const c of g.timeCards(p)) {
    const {targets,blocked}=g.plan(p,c);
    assert.ok(targets.includes(q));
    assert.equal(blocked?.get(q),c.suit==='♥' ? undefined : '仁王盾');
    assert.ok(!targets.includes(far));
  }
  run(g.activate(p,'时间',p),r=>r.type==='multi' ? [q] : red);
  assert.deepEqual([q.hp,g.attacks],[3,2]);
  assert.ok(g.discard.includes(red));
  assert.deepEqual(g.timeCards(p),[]);
});

test('时间可以取消选人，额外出牌阶段重新可用，跨回合清空记录',()=>{
  const [g,p,q]=table();
  const a=card('闪'),b=card('攻');
  p.lastHandName='单挑'; p.hand=[a,b];
  run(g.activate(p,'时间',p),r=>r.type==='pick' ? a : null);
  assert.ok(!g.phaseUsed.has('时间') && p.hand.includes(a));
  run(g.activate(p,'时间',p),r=>r.type==='pick' ? a : [q]);
  assert.ok(g.phaseUsed.has('时间'));
  run(g.playPhase(p));
  assert.equal(g.timeCards(p)[0].timeCost,b);
  g.resetTurn();
  assert.equal(p.lastHandName,null);
});

test('使用无懈可击可以更新记录，时间可再响应，单纯打出和木牛存牌不更新',()=>{
  const [g,p,q]=table();
  const counter=card('驳令'),cost=card('闪'),slash=card('攻');
  p.hand=[counter,cost,slash];
  run(g.reply(p,'驳令','测试',q),()=>counter);
  run(g.reply(p,'攻','决斗',q),()=>slash);
  const stored=card('整军');
  p.cargo=[stored];
  run(g.play(p,stored,[]));
  assert.equal(p.lastHandName,'驳令');
  assert.equal(g.skillTargets(p,'时间').length,0);
  const result=run(g.reply(p,'驳令','测试',q),r=>r.options.find(c=>c.timeCost===cost));
  assert.equal(result.name,'驳令');
  assert.ok(g.phaseUsed.has('时间') && g.discard.includes(cost));
  assert.equal(g.timeCards(p,'驳令',q).length,0);
});

test('时间遵守出牌阶段、休整和消极，不能把牌当铁索重铸',()=>{
  const [g,p]=table();
  p.lastHandName='连营'; p.hand=[card('闪')];
  assert.equal(g.plan(p,g.timeCards(p)[0]).min,1);
  g.negative=p;
  assert.deepEqual(g.timeCards(p),[]);
  g.negative=null; p.resting=true;
  assert.deepEqual(g.timeCards(p),[]);
  p.resting=false; g.phase='弃牌';
  assert.deepEqual(g.timeCards(p),[]);
});

test('时间复制武器，保留支付牌花色点数，被顺走后还原原牌',()=>{
  const [g,p,q]=table();
  const weapon=card('麒麟弓'),cost=card('闪','♠','Q');
  p.hand=[weapon,cost];
  run(g.play(p,weapon,[]));
  run(g.activate(p,'时间',p),()=>cost);
  const copy=p.gear[0];
  assert.deepEqual([copy.name,copy.suit,copy.rank,range(p)],['麒麟弓','♠','Q',5]);
  assert.ok(!g.discard.includes(cost) && !g.removed.includes(cost));
  run(g.take(q,p,'夺粮'),()=>copy);
  assert.equal(q.hand[0],cost);
  assert.equal(cost.name,'闪');
});

test('时间复制延时锦囊，不能重叠放置，判定后实体牌正常进弃牌堆',()=>{
  const [g,p,q,t]=table();
  const delay=card('围城'),cost=card('药','♣','A');
  p.hand=[delay,cost];
  run(g.play(p,delay,[q]));
  const copy=g.timeCards(p)[0];
  assert.ok(!g.plan(p,copy).targets.includes(q));
  run(g.activate(p,'时间',p),r=>r.type==='pick' ? cost : [t]);
  assert.deepEqual([t.delays[0].name,t.delays[0].suit,t.delays[0].rank],['围城','♣','A']);
  assert.ok(!g.discard.includes(cost));
  run(g.resolveDelay(t,t.delays.pop()));
  assert.ok(g.skipPlay && g.discard.includes(cost));
});

test('时间暗用毒不失去体力，原牌仍按寂静暗置，公开使用则流失体力',()=>{
  for (const silent of [true,false]) {
    const [g,p,q,outside]=table();
    if (silent) g.silence={owner:q,group:[p,q]};
    const cost=card('毒');
    p.lastHandName='整军'; p.hand=[cost];
    run(g.activate(p,'时间',p),()=>cost);
    assert.equal(p.hp,silent ? 4 : 3);
    assert.equal(g.isHidden(cost,outside),silent);
    assert.ok(g.discard.includes(cost));
  }
});

test('托志可放弃，已休整者不可选，复活阻止死亡时不发动',()=>{
  const [g,p,q]=table();
  q.resting=true;
  run(g.die(p,null),r=>{
    assert.equal(r.title,'托志');
    assert.ok(r.optional && !r.options.includes(q) && !r.options.includes(p));
    return null;
  });
  assert.ok(g.living.every(t=>!t.entrusted));
  const [h,t,law]=table();
  law.skills=['永生'];
  run(h.die(t,null),r=>{
    assert.notEqual(r.title,'托志');
    return r.suggested || r.options[0];
  });
  assert.ok(t.alive);
});

test('托志先复原再休整，下次轮到受托者先加上限、回复并补牌，再正常摸牌和出牌',()=>{
  const [g,p,t,q]=table();
  const delays=[card('围城'),card('断粮')],armor=card('仁王盾');
  t.hp=2; t.faceDown=t.linked=true; t.hand=[card('闪')];
  t.delays=delays.slice(); t.gear=[armor];
  const death=g.die(p,null);
  let step=death.next();
  while (!step.done && step.value.cue?.label!=='复原') step=death.next(step.value.title==='托志'?t:null);
  assert.ok(!step.done && !t.resting);
  assert.deepEqual([t.faceDown,t.linked,t.delays,t.gear],[false,false,[],[armor]]);
  assert.deepEqual(g.discard,delays);
  run(death);
  assert.ok(t.resting && t.alive && t.entrusted);
  assert.ok(g.blockedHand(t,t.hand[0]) && !g.canTarget(q,t) && !g.skillRecipients(q).includes(t));
  assert.deepEqual([t.hp,t.max,t.hand.length],[2,4,1]);
  const answer=r=>r.type==='discard' ? t.hand.slice(0,r.count) : null;
  let handAtPlay;
  run(g.turn(t),r=>{
    if (r.type==='play') handAtPlay=t.hand.length;
    return answer(r);
  });
  assert.deepEqual([t.hp,t.max,handAtPlay,t.resting,t.entrusted],[3,5,7,false,false]);
  assert.ok(g.canTarget(q,t));
  run(g.damage(t,q));
  assert.equal(t.hp,2);
  run(g.turn(t),answer);
  assert.equal(t.max,5);
});

test('义愤反击使光月时阵亡，原伤害目标被托志后免受尚未结算的伤害',()=>{
  const [g,p,t,ace]=table();
  p.hp=1;
  p.hand=[card('攻','♦','2')];
  ace.skills=['义愤'];
  ace.hand=[card('攻','♦','K')];
  const dealt=run(g.damage(t,p),r=>r.title==='义愤'?r.options[0]:r.title==='托志'?t:null);
  assert.ok(!p.alive && t.entrusted && t.resting);
  assert.ok(!dealt && !g.hurtThisTurn.has(t));
  assert.equal(t.hp,4);
});

test('人机会用时间复制无中生有并从牌堆底摸两张',()=>{
  const [g,p]=table();
  p.lastHandName='整军'; p.hand=[card('攻')];
  const bottom=g.pile.slice(0,2);
  const action=bot(g,{p,type:'play'});
  assert.equal(action.skill,'时间');
  run(g.activate(p,action.skill,p),r=>bot(g,r));
  assert.deepEqual(p.hand,bottom);
});
