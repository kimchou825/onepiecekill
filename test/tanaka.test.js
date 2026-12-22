'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,seatSelection}=require('../src/js/game');
const card=name=>({name,suit:'♠',rank:'7'});
function table() {
  const g=new Game({general:'田中先生',role:'主',random:()=>.32});
  for (const t of g.players) {
    t.hand=[];
    if (t.id) { t.skills=[]; t.hp=t.max=4; }
  }
  g.phase='出牌';
  return g;
}
function run(stream,answer=()=>null) {
  for (let item=stream.next();!item.done;) {
    const req=item.value;
    item=stream.next(req.type==='event' ? null : answer(req));
  }
}
function agree(g,t) {
  run(g.offerTribute(g.active),req=>req.p===g.active ? t : req.options[0]);
  assert.ok(g.tributeBetween(g.active,t));
}

test('田中先生从异世之旅入局，穿梭双向无视对手船只，保留自身船只和其他技能',()=>{
  const g=table(),[p,q,r,,t]=g.players;
  assert.deepEqual([p.alias,p.pack,p.baseHp,p.faction,p.ability,p.skills],
    ['田中教师','异世之旅',4,'民','特',['供金','穿梭']]);
  assert.equal(g.distance(p,p),0);
  assert.equal(g.distance(p,q),1);
  r.gear=[card('战象'),card('赤兔')];
  assert.equal(g.distance(p,r),1);
  assert.equal(g.distance(r,p),2);
  assert.equal(g.distance(q,r),2);
  t.gear=[card('驽马'),card('的卢')];
  assert.equal(g.distance(p,t),3);
  assert.equal(g.distance(t,p),4);
  assert.equal(g.distance(q,t),1);
  p.gear=[card('大宛'),card('绝影')];
  assert.equal(g.distance(p,t),2);
  assert.equal(g.distance(t,p),5);
  t.skills=['兽类'];
  assert.equal(g.distance(p,t),3);
  assert.equal(g.distance(t,p),4);
});

test('穿梭忽略战象阻挡赠予，其他角色的赠予仍会被挡下',()=>{
  const g=table(),[p,q,t]=g.players;
  t.gear=[card('战象')];
  for (const giver of [p,q]) {
    const gift={...card('闪'),gift:true};
    giver.hand=[gift];
    run(g.play(giver,gift,[t],'赠予'));
    assert.equal(t.hand.includes(gift),giver===p);
    assert.equal(g.discard.includes(gift),giver!==p);
  }
});

test('供金按攻击范围选人，镜世不会扩大范围，双方均可拒绝',()=>{
  const g=table(),[p,,t,q]=g.players;
  p.mirror=q.mirror=true;
  t.hand=[card('闪')]; q.hand=[card('攻')];
  for (const request of [false,true]) {
    let asked=0;
    run(g.playPhase(p),req=>{
      if (req.type==='play') return null;
      assert.equal(req.title,'供金');
      asked++;
      if (req.p===p) {
        assert.deepEqual(req.options,[t]);
        assert.equal(seatSelection(req,[t]).answer,t);
        return request ? t : null;
      }
      assert.equal(req.p,t);
      return null;
    });
    assert.equal(asked,request?2:1);
    assert.equal(t.hand.length,1);
    assert.ok(g.canTarget(p,t));
  }
});

test('供金成功后双方不能互相用牌、赠予、信鸽送牌，群体牌跳过对方，第三方不受限',()=>{
  const g=table(),[p,t,q]=g.players;
  const poison=card('毒');
  t.hand=[poison];
  agree(g,t);
  assert.equal(p.hand[0],poison);
  assert.equal(t.hp,t.max);
  assert.ok(g.log.every(e=>!e.text.includes('毒')));
  for (const [from,to] of [[p,t],[t,p]]) {
    const gift={...card('闪'),gift:true};
    from.hand.push(gift);
    from.gear=[card('信鸽')];
    for (const mode of ['赠予','信鸽']) {
      assert.ok(!g.plan(from,gift,mode).targets.includes(to));
      assert.throws(()=>run(g.play(from,gift,[to],mode)),/不能指定/);
    }
    for (const name of ['攻','单挑','连营','围城']) assert.ok(!g.plan(from,card(name)).targets.includes(to));
    for (const name of ['分粮','箭雨']) assert.ok(!g.massTargets(from,name).includes(to));
    assert.ok(g.canTarget(from,from) && g.canTarget(q,from) && g.canTarget(from,q));
  }
  run(g.mass(p,'箭雨',[]));
  assert.equal(t.hp,t.max);
  assert.equal(q.hp,q.max-1);
});

test('其他角色出牌阶段即使能攻击田中，也不能发动供金',()=>{
  const g=table(),[p,t]=g.players;
  g.active=t;
  const lion=card('白银狮子');
  p.hp--; p.gear=[lion]; p.hand=[card('攻')];
  assert.ok(g.inAttackRange(t,p));
  run(g.playPhase(t),req=>assert.equal(req.type,'play'));
  assert.equal(t.hand.length,0);
  assert.deepEqual(p.gear,[lion]);
  assert.equal(p.hand.length,1);
  assert.ok(g.canTarget(t,p) && g.canTarget(p,t));
});

test('田中自己发动供金，对方可交出白银狮子并正常回血',()=>{
  const g=table(),[p,t]=g.players;
  const lion=card('白银狮子');
  t.hp--; t.gear=[lion]; t.cargo=[card('毒')]; t.delays=[card('围城')];
  agree(g,t);
  assert.deepEqual(p.hand,[lion]);
  assert.equal(t.hp,t.max);
  assert.equal(t.gear.length,0);
});

test('供金在转交最后一张手牌时已生效，可触发自由，虚拟装备不可交出',()=>{
  const g=table(),[p,t]=g.players;
  t.skills=['自由'];
  t.gear=[{...card('八卦阵'),writing:true}];
  const last=card('闪');
  t.hand=[last]; g.pile=[card('攻')];
  run(g.offerTribute(p),req=>{
    if (req.p===p) return t;
    if (req.title==='供金') {
      assert.deepEqual(req.options,[last]);
      return last;
    }
    assert.equal(req.title,'自由');
    assert.ok(!g.canTarget(t,p));
    return '发动';
  });
  assert.equal(t.hand[0].name,'攻');
  assert.equal(p.hand[0],last);
});

test('每个出牌阶段都可供金，限制累积到回合结束，已跳过的阶段不询问',()=>{
  const g=table(),[p,t,q]=g.players;
  t.hand=[card('攻')]; q.hand=[card('闪')];
  for (const target of [t,q]) {
    run(g.playPhase(p),req=>req.type==='play' ? null : req.p===p ? target : req.options[0]);
  }
  assert.ok(!g.canTarget(p,t) && !g.canTarget(p,q) && g.canTarget(t,q));
  g.resetTurn();
  assert.ok(g.canTarget(p,t) && g.canTarget(p,q));
  t.hand=[card('闪')];
  p.delays=[card('围城')]; g.pile=[card('攻'),card('攻'),card('攻')];
  run(g.turn(p),req=>assert.notEqual(req.title,'供金'));
  assert.ok(g.skipPlay);
  run(g.turn(p),req=>{
    if (req.type==='play') {
      assert.ok(!g.canTarget(p,t));
      return null;
    }
    if (req.title==='供金') return req.p===p ? t : req.options[0];
    return bot(g,req);
  });
  assert.ok(g.canTarget(p,t) && g.canTarget(t,p));
});

test('供金人机会优先交出毒自保，保留关键救命牌',()=>{
  const g=table(),[p,t]=g.players;
  t.support=-4;
  t.hand=[card('毒'),card('药')]; t.hp=1;
  run(g.offerTribute(p),req=>bot(g,req));
  assert.equal(p.hand[0].name,'毒');
  g.resetTurn();
  run(g.offerTribute(p),req=>bot(g,req));
  assert.equal(t.hand[0].name,'药');
  assert.ok(g.canTarget(p,t));
});
