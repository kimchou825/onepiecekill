'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,deck,playable,range,limit,slot}=require('../src/js/game');

function card(name) {
  const found=deck.find(c=>c.name===name);
  assert.ok(found,name);
  return {...found};
}
function setup(role='反') {
  const g=new Game({general:'卡彭·贝基',role,random:()=>.32});
  for (const t of g.players) {
    if (t.id) {
      t.skills=[];
      t.hp=t.max=4;
    }
    t.hand=[];
  }
  g.active=g.players[0];
  g.phase='出牌';
  return [g,...g.players];
}
function run(g,stream,choose=req=>bot(g,req)) {
  let step=stream.next();
  while (!step.done) step=stream.next(step.value.type==='event' ? undefined : choose(step.value));
  return step.value;
}
function place(g,p,c) {
  p.hand.push(c);
  run(g,g.activate(p,'坚城',p),()=>c);
}

test('坚城只在自己的出牌阶段发动，取消不消耗，同回合额外阶段不能再放',()=>{
  const [g,p,q]=setup();
  const poison=card('毒');
  p.hand=[card('闪')];
  g.phase='摸牌';
  assert.deepEqual(g.skillTargets(p,'坚城'),[]);
  g.phase='出牌';
  run(g,g.activate(p,'坚城',p),()=>null);
  place(g,p,poison);
  assert.equal(p.hp,3);
  assert.equal(p.hand.length,1);
  assert.equal(g.isHidden(poison,p),false);
  assert.equal(g.isHidden(poison,q),false);
  assert.ok(g.log.some(e=>e.cardId===poison.id && e.text.includes('毒')));
  assert.deepEqual(g.modes(p,poison),[]);
  g.extraPlay=true;
  g.phaseUsed.clear();
  assert.deepEqual(g.skillTargets(p,'坚城'),[]);
  g.resetTurn();
  place(g,p,card('闪'));
  g.resetTurn();
  assert.equal(g.fortressLimit(p),2);
  assert.deepEqual(g.skillTargets(p,'坚城'),[]);
});

test('坚城能出杀、响应闪，存牌不计手牌，使用后范围立即回落',()=>{
  const [g,p,q,r]=setup();
  const attack=card('攻'),dodge=card('闪');
  place(g,p,attack);
  assert.ok(g.plan(p,attack).targets.includes(r));
  assert.ok(!g.plan(q,card('拆营')).targets.includes(p));
  assert.ok(!g.plan(q,card('夺粮')).targets.includes(p));
  assert.deepEqual(playable(p),[attack]);
  run(g,g.play(p,attack,[r]));
  assert.equal(r.hp,3);
  assert.equal(range(p),1);
  assert.equal(g.isHidden(attack,q),false);
  g.resetTurn();
  place(g,p,dodge);
  run(g,g.reply(p,'闪','响应',q),()=>dodge);
  assert.equal(p.fortress.length,0);
  assert.ok(g.discard.includes(dodge));
  assert.equal(g.isHidden(dodge,q),false);
});

test('同类装备并存，原范围取最长武器，公开的坚城武器仍不能借刀或夺刀',()=>{
  const [g,p,q,r,s]=setup();
  place(g,p,card('青釭剑'));
  g.resetTurn();
  place(g,p,card('诸葛连弩'));
  assert.equal(range(p),4);
  assert.equal(limit(p),Infinity);
  assert.equal(slot(p,'武器'),undefined);
  assert.ok(g.visibleEffect(p,'诸葛连弩',q));
  assert.ok(!g.plan(q,card('借势')).targets.includes(p));
  g.active=q;
  q.skills=['夺刀'];
  q.hand=[card('闪')];
  p.hand=[card('攻')];
  assert.ok(!g.skillTargets(q,'夺刀').includes(p));
  g.active=p;
  p.gear=[card('古锭刀')];
  r.gear=[card('藤甲')];
  assert.ok(g.plan(p,p.hand[0]).targets.includes(r));
  run(g,g.play(p,p.hand[0],[r]));
  assert.equal(r.hp,2);
  p.gear=[card('麒麟弓')];
  assert.equal(range(p),7);
  assert.equal(g.distance(p,s),3);
});

test('坚城明置防具阻止选人，结算时与明装防具同时生效，船只距离叠加',()=>{
  const [g,p,q,r]=setup();
  place(g,p,card('藤甲'));
  p.gear=[card('白银狮子')];
  const slash=card('攻');
  q.hand=[slash];
  assert.ok(!g.plan(q,slash).targets.includes(p));
  assert.equal(g.equipmentName(p,'藤甲',q),'藤甲');
  run(g,g.damage(p,q,2,'火'));
  assert.equal(p.hp,3);
  p.gear=[card('绝影')];
  g.resetTurn();
  place(g,p,card('的卢'));
  assert.equal(g.distance(r,p),4);
  r.skills=['穿梭'];
  assert.equal(g.distance(r,p),1);
});

test('受伤和流失体力后由贝基选择弃掉超限牌，弃置毒不再失血',()=>{
  for (const loss of ['damage','loseHp']) {
    const [g,p,q]=setup();
    const poison=card('毒'),dodge=card('闪');
    place(g,p,poison);
    g.resetTurn();
    place(g,p,dodge);
    assert.equal(p.hp,3);
    run(g,loss==='damage' ? g.damage(p,q,1) : g.loseHp(p,1,'测试'),req=>{
      assert.equal(req.type,'multi');
      assert.equal(req.count,1);
      return [poison];
    });
    assert.equal(p.hp,2);
    assert.deepEqual(p.fortress,[dodge]);
    assert.ok(g.discard.includes(poison));
    assert.equal(g.isHidden(poison,q),false);
    run(g,g.die(p,q));
    assert.equal(p.fortress.length,0);
    assert.ok(g.discard.includes(dodge));
  }
});

test('坦克仅压制原范围外的本次伤害，保留防具、非锁定技能，连环按各自距离结算',()=>{
  const [g,p,q,r]=setup();
  p.fortress=[card('药')];
  q.skills=['毛皮'];
  r.skills=['毛皮','信念'];
  q.linked=r.linked=true;
  run(g,g.damage(r,p,1,'火'));
  assert.equal(r.hp,3);
  assert.equal(q.hp,4);
  assert.deepEqual(r.skills,['毛皮','信念']);
  r.gear=[card('白银狮子')];
  run(g,g.damage(r,p,3));
  assert.equal(r.hp,2);
  p.gear=[card('青釭剑')];
  run(g,g.damage(r,p,1));
  assert.equal(r.hp,2);
  assert.equal(r.tankMuted,false);
});

test('坦克可令幽灵、濒死时的不屈、死亡时的灵魂失效，结算完恢复',()=>{
  const [g,p,q,r]=setup('主');
  r.skills=['幽灵','灵魂','不屈'];
  r.hp=1;
  q.tags=['人类'];
  q.hand=[card('药')];
  const before=g.pile.length;
  run(g,g.damage(r,p,1),req=>req.type==='reply' ? req.options[0] : null);
  assert.equal(r.hp,1);
  assert.equal(q.hand.length,0);
  assert.ok(r.skills.includes('幽灵'));
  run(g,g.damage(r,p,1),()=>assert.fail('不应询问灵魂'));
  assert.equal(r.alive,false);
  assert.equal(r.souls.length,0);
  assert.equal(g.pile.length,before-(r.role==='反'?3:0));
});

test('匪帮仅船长且有其他同团角色时转火，每多一名存活成员容量加一',()=>{
  for (const role of ['主','忠']) {
    const [g,p,q,r,s]=setup(role);
    const initial=role==='主'?3:2;
    assert.equal(g.fortressLimit(p),initial);
    q.gear=[card('藤甲')];
    run(g,g.damage(q,p,1));
    assert.equal(q.hp,3);
    r.tags=s.tags=['火焰坦克海贼团'];
    assert.equal(g.fortressLimit(p),role==='主'?5:2);
    run(g,g.damage(q,p,1,'雷'));
    assert.equal(q.hp,role==='主'?1:2);
    if (role==='主') {
      p.fortress=['攻','药','酒','闪','毒'].map(card);
      run(g,g.die(r,null),req=>[req.options[4]]);
      assert.equal(p.fortress.length,4);
      assert.equal(g.fortressLimit(p),4);
    }
  }
});

test('濒死优先用坚城里的桃自救，随后按存活体力检查上限',()=>{
  const [g,p,q]=setup();
  const peach=card('药');
  p.hp=1;
  place(g,p,peach);
  run(g,g.damage(p,q),req=>{
    assert.equal(req.type,'reply');
    assert.equal(req.need,'药');
    return peach;
  });
  assert.equal(p.alive,true);
  assert.equal(p.hp,1);
  assert.equal(p.fortress.length,0);
  assert.ok(g.discard.includes(peach));
});

test('城中的木牛流马可存牌但不能转移，超限弃置后清空木牛存牌',()=>{
  const [g,p]=setup();
  const ox=card('木牛流马'),dodge=card('闪');
  place(g,p,ox);
  p.hand.push(dodge);
  assert.ok(g.modes(p,dodge).includes('木牛流马'));
  run(g,g.store(p,dodge),()=>assert.fail('不能询问转移'));
  assert.deepEqual(p.cargo,[dodge]);
  g.resetTurn();
  place(g,p,card('酒'));
  run(g,g.loseHp(p,2,'测试'),()=>[ox]);
  assert.equal(p.cargo.length,0);
  assert.ok(g.discard.includes(ox) && g.discard.includes(dodge));
});

test('坦克不影响信念，伤害被完全防止后也恢复锁定技',()=>{
  const [g,p,,r]=setup();
  r.skills=['毛皮','信念'];
  r.hand=[card('闪'),card('酒')];
  run(g,g.damage(r,p,2),req=>{
    assert.equal(req.title,'信念');
    assert.deepEqual(r.skills,['信念']);
    return req.type==='pick' ? '发动' : req.options;
  });
  assert.equal(r.hp,4);
  assert.equal(r.hand.length,0);
  assert.deepEqual(r.skills,['毛皮','信念']);
});

test('双藤甲累计增加火伤，双八卦阵按需依次判定，青釭剑无视全部防具',()=>{
  const [g,p,q]=setup();
  p.gear=[card('藤甲')];
  place(g,p,card('藤甲'));
  run(g,g.damage(p,q,1,'火'));
  assert.equal(p.hp,1);
  p.gear=[card('八卦阵')];
  p.fortress=[card('八卦阵')];
  g.pile=[card('闪'),{...card('闪'),suit:'♥'},{...card('闪'),suit:'♠'}];
  assert.equal(run(g,g.reply(p,'闪','响应',q)),true);
  assert.equal(g.pile.length,1);
  assert.equal(run(g,g.reply(p,'闪','响应',q,{ignore:true})),false);
  assert.equal(g.pile.length,1);
});

test('静组内看得见坚城，组外看不到牌面与回放，放毒不流失体力',()=>{
  const [g,viewer,p,owner]=setup();
  p.skills=['坚城'];
  g.active=p;
  g.silence={owner,group:[owner,p]};
  const poison=card('毒');
  place(g,p,poison);
  assert.equal(p.hp,4);
  assert.ok(!g.isHidden(poison,owner) && !g.isHidden(poison,p));
  assert.ok(g.isHidden(poison,viewer));
  assert.ok(!g.log.some(e=>e.text.includes('毒') || e.cardId===poison.id));
  g.resetTurn();
  const armor=card('藤甲');
  place(g,p,armor);
  g.silence=null;
  assert.ok(g.plan(viewer,card('攻')).targets.includes(p));
  assert.equal(g.equipmentName(p,'藤甲',viewer),'暗置装备');
  const slash=card('攻');
  viewer.hand=[slash];
  g.active=viewer;
  run(g,g.play(viewer,slash,[p]));
  assert.equal(p.hp,4);
});

test('公开放置清除旧暗置记录，放毒扣血后立即重新检查容量',()=>{
  const [g,p,q]=setup();
  p.hp=3;
  const armor=card('藤甲'),poison=card('毒');
  g.concealed.set(armor,[p]);
  place(g,p,armor);
  assert.ok(!g.isHidden(armor,q));
  g.resetTurn();
  p.hand=[poison];
  assert.notEqual(bot(g,{type:'play',p})?.skill,'坚城');
  run(g,g.activate(p,'坚城',p),req=>req.type==='pick' ? poison : [poison]);
  assert.equal(p.hp,2);
  assert.deepEqual(p.fortress,[armor]);
  assert.ok(g.discard.includes(poison));
});
