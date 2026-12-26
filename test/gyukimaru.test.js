'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,range,limit,slot,gearName,deck,cards}=require('../src/js/game');
const card=(name,rank='7',suit='♠')=>({name,rank,suit});
function table() {
  const g=new Game({general:'牛鬼丸',role:'主',random:()=>.32});
  for (const t of g.players) {
    t.hand=[];
    if (t.id) { t.skills=[]; t.hp=t.max=4; }
  }
  g.phase='出牌';
  const [p,q,r]=g.players;
  return {g,p,q,r};
}
function resolve(g,stream,answer=req=>bot(g,req)) {
  const events=[];
  for(let step=stream.next();!step.done;step=stream.next(answer(step.value))) events.push(step.value);
  return events;
}

test('牛鬼丸入局，夺刀只看其他角色的武器和双方手牌，不受距离影响，存牌不算手牌',()=>{
  const {g,p,q}=table(), t=g.players[4];
  assert.deepEqual([p.alias,p.pack,p.faction,p.baseHp,p.max,p.ability,p.gender,p.rarity],
    ['劫路桥的牛鬼','人人果实','民',4,5,'斩','男','稀有']);
  assert.deepEqual(p.tags,['和之国','动物','能力者']);
  p.gear=[card('折戟')];
  q.gear=[card('贯石斧')];
  q.cargo=[card('闪')];
  t.gear=[card('倚天剑')];
  t.hand=[card('酒')];
  assert.deepEqual(g.skillTargets(p,'夺刀'),[]);
  p.hand=[card('闪')];
  assert.deepEqual(g.skillTargets(p,'夺刀'),[t]);
});

test('夺刀不能凭暗置武器发起拼点，明武器旁有暗防具不受影响',()=>{
  const {g,p,q,r}=table();
  const blade=card('青釭剑'),stake=card('闪','K'),other=card('闪','3');
  p.hand=[stake];
  q.hand=[other];
  g.active=q;
  g.silence={owner:r,group:[q,r]};
  resolve(g,g.equip(q,blade));
  g.active=p;
  assert.deepEqual(g.skillTargets(p,'夺刀'),[]);
  assert.equal(bot(g,{type:'play',p}),null);
  assert.throws(()=>g.activate(p,'夺刀',q).next(),/技能或目标无效/);
  assert.deepEqual(p.hand,[stake]);
  assert.deepEqual(q.hand,[other]);
  assert.deepEqual(q.gear,[blade]);
  r.hand=[card('闪','4')];
  r.gear=[card('贯石斧'),card('藤甲')];
  g.conceal(r.gear[1]);
  g.silence=null;
  assert.deepEqual(g.skillTargets(p,'夺刀'),[r]);
});

test('夺刀看发动者的视角，同组能看见武器就能拼点',()=>{
  const {g,p,q,r}=table();
  const blade=card('青釭剑');
  q.gear=[blade];
  q.hand=[card('闪','3')];
  r.skills=['夺刀','秋水'];
  r.hand=[card('闪','K')];
  g.silence={owner:q,group:[q,r]};
  g.conceal(blade);
  g.active=r;
  assert.ok(g.isHidden(blade,p));
  assert.deepEqual(g.skillTargets(r,'夺刀'),[q]);
  resolve(g,g.activate(r,'夺刀',q));
  assert.ok(r.hand.includes(blade));
});

test('夺刀同时亮牌，各消耗一张手牌，赢取实体武器后可继续拼点',()=>{
  const {g,p,q,r}=table();
  const stake=card('攻','K'),other=card('闪','Q'),w=card('青釭剑');
  p.hand=[stake,card('闪','A')];
  q.hand=[other,card('酒','J')];
  q.gear=[w,card('藤甲')];
  r.hand=[card('酒','A')];
  r.gear=[card('贯石斧')];
  const stream=g.activate(p,'夺刀',q);
  assert.equal(stream.next().value.p,p);
  const next=stream.next(stake).value;
  assert.equal(next.p,q);
  assert.ok(p.hand.includes(stake));
  assert.equal(g.discard.length,0);
  assert.ok(!g.log.some(x=>x.text.includes('♠K')));
  assert.deepEqual(stream.next(other).value.cue.cards,[stake,other]);
  resolve(g,stream);
  assert.deepEqual(g.discard,[stake,other]);
  assert.ok(p.hand.includes(w));
  assert.equal(q.hand.length,1);
  assert.equal(q.gear[0].name,'藤甲');
  assert.deepEqual(g.skillTargets(p,'夺刀'),[r]);
});

for (const armed of [false,true]) for (const rank of ['9','10']) {
  test(`夺刀：${armed?'有':'无'}武器时${rank==='10'?'平点':'点数较小'}，本回合失去技能，下回合恢复`,()=>{
    const {g,p,q,r}=table();
    const w=card('折戟');
    if (armed) p.gear=[w];
    p.hand=[card('攻',rank),card('闪','K')];
    q.hand=[card('酒','10'),card('闪','3')];
    q.gear=[card('贯石斧')];
    r.hand=[card('闪','2')];
    r.gear=[card('青釭剑')];
    resolve(g,g.activate(p,'夺刀',q),req=>req.options?.[0]);
    assert.equal(q.hand.includes(w),armed);
    assert.equal(q.hand.length,armed?2:1);
    assert.equal(q.gear[0].name,'贯石斧');
    assert.equal(range(p),1);
    assert.equal(g.log.filter(e=>e.text.includes('本回合失去【夺刀】')).length,1);
    assert.deepEqual(g.skillTargets(p,'夺刀'),[]);
    g.extraPlay=true;
    assert.deepEqual(g.skillTargets(p,'夺刀'),[]);
    g.resetTurn();
    assert.deepEqual(g.skillTargets(p,'夺刀'),[q,r]);
  });
}

test('拼点中的毒公开移出时扣血，静中拼点对组外隐藏牌面',()=>{
  for (const quiet of [false,true]) {
    const {g,p,q,r}=table();
    g.active=q;
    q.skills=['夺刀','秋水'];
    q.hand=[card('毒','J')];
    r.hand=[card('闪','Q')];
    r.gear=[card('折戟')];
    if (quiet) g.silence={owner:r,group:[q,r]};
    const events=resolve(g,g.activate(q,'夺刀',r));
    assert.equal(q.hp,quiet?4:3);
    assert.equal(g.discard.length,2);
    assert.equal(g.isHidden(g.discard[0],p),quiet);
    assert.equal(g.isHidden(g.discard[0],q),false);
    assert.equal(events.some(e=>e.cue?.kind==='compare'),!quiet);
    assert.equal(g.log.some(e=>e.text.includes('♠J')),!quiet);
  }
});

test('秋水只替换装备效果，折戟变距离三，连弩不连杀，七星宝刀不清场',()=>{
  const {g,p,q}=table();
  p.gear=[card('藤甲')];
  p.delays=[card('断粮')];
  for (const c of deck.filter(c=>cards[c.name].slot==='武器')) {
    resolve(g,g.equip(p,c));
    assert.equal(slot(p,'武器'),c);
    assert.equal(range(p),3);
    assert.equal(limit(p),1);
    assert.equal(gearName(p,c),'秋水');
    assert.equal(gearName(q,c),c.name);
  }
  assert.equal(p.gear.length,2);
  assert.equal(p.delays.length,1);
  q.gear=[card('仁王盾')];
  assert.ok(g.plan(p,card('攻')).targets.includes(q));
  assert.equal(g.plan(p,card('攻')).blocked.get(q),'仁王盾');
});

test('秋水不能弃自身和木牛存牌，放弃时只需一闪',()=>{
  for (const decline of [false,true]) {
    const {g,p,q}=table();
    const slash=card('攻');
    p.gear=[card('贯石斧'),card('木牛流马')];
    p.cargo=[card('折戟')];
    p.hand=decline?[slash,card('折戟')]:[slash,card('酒')];
    q.hand=[card('闪')];
    const events=resolve(g,g.play(p,slash,[q]),r=>r.title==='秋水'?null:bot(g,r));
    assert.equal(events.some(e=>e.title==='秋水'),decline);
    assert.equal(p.gear.length,2);
    assert.equal(p.hand.length,1);
    assert.equal(q.hp,4);
  }
});

test('秋水只支付一次，酒和火杀叠加，少一闪仍承受完整伤害',()=>{
  for (const count of [0,1,2]) {
    const {g,p,q}=table();
    const slash=card('炎攻'),cost=card('折戟');
    p.gear=[card('青釭剑')];
    p.hand=[slash,cost];
    g.addWine(p);
    q.hand=Array.from({length:count},()=>card('闪'));
    const events=resolve(g,g.play(p,slash,[q]));
    assert.ok(g.discard.includes(cost));
    assert.equal(events.filter(e=>e.type==='reply').length,count);
    assert.equal(q.hand.length,0);
    assert.equal(q.hp,count===2?4:1);
    assert.equal(range(p),3);
  }
});

test('秋水两张手牌一起支付，八卦阵对两次闪分别判定',()=>{
  const {g,p,q}=table();
  const slash=card('攻');
  p.hand=[slash,card('酒'),card('单挑')];
  p.gear=[card('青釭剑')];
  q.gear=[card('八卦阵')];
  g.pile=[card('攻','5','♥'),card('闪','2','♦')];
  const events=resolve(g,g.play(p,slash,[q]));
  assert.equal(events.find(e=>e.type==='multi').count,2);
  assert.equal(p.hand.length,0);
  assert.equal(q.hp,4);
  assert.equal(g.pile.length,0);
});
