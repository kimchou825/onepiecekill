'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,deck,playable,baseRange,range,limit}=require('../src/js/game');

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

test('坚城只在自己的出牌阶段发动，取消不消耗，同回合额外阶段可以再放',()=>{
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
  assert.deepEqual(g.skillTargets(p,'坚城'),[]);
  g.extraPlay=true;
  run(g,g.playPhase(p),()=>null);
  assert.deepEqual(g.skillTargets(p,'坚城'),[p]);
  place(g,p,card('闪'));
  g.resetTurn();
  assert.equal(g.fortressLimit(p),2);
  assert.deepEqual(g.skillTargets(p,'坚城'),[]);
});

test('坚城存牌不计手牌，存杀可以选扩展范围的目标，出牌和响应后实时缩减范围',()=>{
  const [g,p,q,r]=setup();
  const attack=card('攻'),dodge=card('闪');
  place(g,p,attack);
  assert.equal(range(p),2);
  assert.ok(g.plan(p,attack).targets.includes(q));
  assert.ok(g.plan(p,attack).targets.includes(r));
  assert.ok(!g.plan(q,card('拆营')).targets.includes(p));
  assert.ok(!g.plan(q,card('夺粮')).targets.includes(p));
  assert.deepEqual(playable(p),[attack]);
  r.skills=['毛皮'];
  run(g,g.play(p,attack,[r]));
  assert.equal(r.hp,3);
  assert.equal(range(p),1);
  assert.equal(g.isHidden(attack,q),false);
  g.resetTurn();
  place(g,p,dodge);
  assert.equal(range(p),2);
  run(g,g.reply(p,'闪','响应',q),()=>dodge);
  assert.equal(range(p),1);
  assert.equal(p.fortress.length,0);
  assert.ok(g.discard.includes(dodge));
  assert.equal(g.isHidden(dodge,q),false);
});

test('坚城只允许非装备手牌，装备不能通过选牌或人机决策入城',()=>{
  const [g,p]=setup();
  const blade=card('麒麟弓'),dodge=card('闪');
  p.hand=[blade];
  assert.deepEqual(g.skillTargets(p,'坚城'),[]);
  assert.throws(()=>g.activate(p,'坚城',p).next(),/技能或目标无效/);
  assert.equal(bot(g,{type:'play',p}).card,blade);
  p.hand.push(dodge);
  run(g,g.activate(p,'坚城',p),req=>{
    assert.deepEqual(req.options,[dodge]);
    return blade;
  });
  assert.equal(g.phaseUsed.has('坚城'),false);
  run(g,g.activate(p,'坚城',p));
  assert.deepEqual(p.fortress,[dodge]);
  assert.deepEqual(p.hand,[blade]);
  assert.equal(limit(p),1);
});

test('头目空手范围一，连弩单装为零，与其他武器并存时仍可连杀',()=>{
  const [g,p,q,r]=setup();
  const crossbow=card('诸葛连弩'),bow=card('麒麟弓'),slash=card('攻');
  assert.equal(range(p),1);
  p.hand=[crossbow,bow];
  assert.equal(bot(g,{type:'play',p}).card,bow);
  p.hand=[slash];
  run(g,g.equip(p,crossbow));
  assert.equal(range(p),0);
  assert.ok(!g.inAttackRange(p,q));
  assert.ok(!g.plan(p,slash).targets.includes(q));
  run(g,g.equip(p,bow));
  assert.equal(range(p),4);
  g.attacks=1;
  assert.ok(g.plan(p,slash).targets.includes(r));
  run(g,g.drop(p,[bow]));
  assert.equal(range(p),0);
  run(g,g.drop(p,[crossbow]));
  assert.equal(range(p),1);
  run(g,g.equip(p,card('折戟')));
  assert.equal(range(p),0);
  run(g,g.equip(q,crossbow));
  assert.equal(range(q),1);
});

test('坦克以头目修正后的最长范围为界，距离相等不触发，存牌不影响判定',()=>{
  const [g,p,,,,far]=setup();
  far.skills=['毛皮'];
  p.gear=[card('诸葛连弩'),card('麒麟弓')];
  p.fortress=[card('闪'),card('药')];
  assert.equal(baseRange(p),4);
  assert.equal(range(p),6);
  assert.equal(g.distance(p,far),4);
  run(g,g.damage(far,p,1));
  assert.equal(far.hp,4);
  far.gear=[card('绝影')];
  assert.equal(g.distance(p,far),5);
  run(g,g.damage(far,p,1));
  assert.equal(far.hp,3);
  assert.deepEqual(far.skills,['毛皮']);
});

test('头目仅武器可叠加，武器效果并存，最长武器范围减一',()=>{
  const [g,p,q,r]=setup();
  const items=['诸葛连弩','青釭剑','古锭刀','麒麟弓','藤甲','绝影'].map(card);
  for (const c of items) {
    p.hand.push(c);
    run(g,g.play(p,c,[]));
  }
  assert.deepEqual(p.gear,items);
  assert.equal(range(p),4);
  assert.equal(limit(p),Infinity);
  place(g,p,card('闪'));
  assert.equal(range(p),5);
  r.gear=[card('藤甲')];
  const attack=card('攻');
  p.hand=[attack];
  assert.ok(g.plan(p,attack).targets.includes(r));
  run(g,g.play(p,attack,[r]));
  assert.equal(r.hp,2);
  const old=card('倚天剑'),newer=card('丈八蛇矛');
  run(g,g.equip(q,old));
  run(g,g.equip(q,newer));
  assert.deepEqual(q.gear,[newer]);
  assert.ok(g.discard.includes(old));
  const clear=card('七星宝刀');
  run(g,g.equip(p,clear));
  assert.deepEqual(p.gear,[clear]);
  assert.equal(p.fortress.length,1);
});

for (const skill of ['借刀杀人','夺刀']) {
  test(skill+'由发动者指定一把明置武器，首件暗装不遮蔽其他武器',()=>{
    const [g,p,q,r]=setup();
    const hidden=card('青釭剑'),first=card('古锭刀'),second=card('麒麟弓');
    p.gear=[hidden,first,second];
    g.concealed.set(hidden,[p]);
    g.active=q;
    let stream;
    if (skill==='夺刀') {
      q.skills=['夺刀','秋水'];
      q.hand=[{...card('闪'),rank:'K'}];
      p.hand=[{...card('闪'),rank:'A'}];
      assert.ok(g.skillTargets(q,'夺刀').includes(p));
      stream=g.activate(q,'夺刀',p);
    } else {
      const trick=card('借势');
      q.hand=[trick];
      assert.ok(g.plan(q,trick).victims.get(p).includes(r));
      stream=g.play(q,trick,[p,r]);
    }
    let asked=0;
    run(g,stream,req=>{
      if (!req.options.includes(second)) return req.options[0];
      assert.equal(req.title,skill);
      assert.equal(req.p,q);
      assert.deepEqual(req.options,[first,second]);
      asked++;
      return second;
    });
    assert.equal(asked,1);
    assert.deepEqual(p.gear,[hidden,first]);
    assert.deepEqual(q.hand,[second]);
    assert.equal(range(p),1);
    assert.ok(g.isHidden(hidden,q));
  });
}

test('头目暗置武器对静组内可见，仍不能作为明置武器取得',()=>{
  const [g,p,q]=setup();
  const hidden=card('青釭剑'),shown=card('古锭刀');
  p.gear=[hidden];
  g.concealed.set(hidden,[p,q]);
  g.active=q;
  q.skills=['夺刀'];
  q.hand=[card('闪')];
  p.hand=[card('攻')];
  assert.ok(g.visibleEffect(p,'青釭剑',q));
  assert.ok(!g.skillTargets(q,'夺刀').includes(p));
  assert.ok(!g.plan(q,card('借势')).targets.includes(p));
  p.gear.push(shown);
  assert.deepEqual(g.claimableWeapons(p,q),[shown]);
});

test('头目收到折戟时保留原武器和攻击范围',()=>{
  const [g,p,q]=setup();
  const long=card('麒麟弓'),gift=card('折戟');
  p.gear=[long];
  q.hand=[gift];
  g.active=q;
  run(g,g.send(q,gift,p,'赠予'));
  assert.deepEqual(p.gear,[long,gift]);
  assert.equal(range(p),4);
});

test('头目同栏防具和船只替换，进攻船和防御船仍可各装一件',()=>{
  const [g,p,q,r]=setup();
  const lion=card('白银狮子'),vine=card('藤甲');
  p.hp=3;
  run(g,g.equip(p,lion));
  run(g,g.equip(p,vine));
  assert.equal(p.hp,4);
  assert.ok(g.discard.includes(lion));
  assert.ok(g.plan(q,card('攻')).targets.includes(p));
  assert.equal(g.plan(q,card('攻')).blocked.get(p),'藤甲');
  run(g,g.damage(p,q,2,'火'));
  assert.equal(p.hp,1);
  const defence=card('的卢'),offence=card('大宛');
  for(const c of [card('绝影'),defence,card('赤兔'),offence]) run(g,g.equip(p,c));
  assert.deepEqual(p.gear,[vine,defence,offence]);
  assert.equal(g.distance(r,p),3);
  assert.equal(g.distance(p,r),1);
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
  p.gear=[card('倚天剑')];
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
  p.gear=[card('贯石斧')];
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
    assert.deepEqual(p.tags,['火焰坦克海贼团','BIG MOM海贼团旗下','人类','超新星','能力者']);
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

test('信鸽替换木牛流马时弃置存牌，坚城不受影响',()=>{
  const [g,p]=setup();
  const ox=card('木牛流马'),pigeon=card('信鸽'),dodge=card('闪'),wine=card('酒');
  run(g,g.equip(p,ox));
  p.hand.push(dodge);
  run(g,g.store(p,dodge),()=>null);
  place(g,p,wine);
  run(g,g.equip(p,pigeon));
  assert.deepEqual(p.gear,[pigeon]);
  assert.deepEqual(p.fortress,[wine]);
  assert.deepEqual(p.cargo,[]);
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

test('同名防具只保留后一件，藤甲不叠加，八卦阵只判一次',()=>{
  const [g,p,q]=setup();
  for (const name of ['藤甲','八卦阵']) {
    const [first,second]=deck.filter(c=>c.name===name);
    run(g,g.equip(p,first));
    run(g,g.equip(p,second));
    assert.deepEqual(p.gear,[second]);
    assert.ok(g.discard.includes(first));
    if (name==='藤甲') {
      run(g,g.damage(p,q,1,'火'));
      assert.equal(p.hp,2);
    }
  }
  g.pile=[card('闪'),{...card('闪'),suit:'♥'},{...card('闪'),suit:'♠'}];
  assert.equal(run(g,g.reply(p,'闪','响应',q)),false);
  assert.equal(g.pile.length,2);
});

test('静组内看得见坚城，组外看不到牌面与回放，放毒不流失体力',()=>{
  const [g,viewer,p,owner]=setup();
  viewer.skills=[];
  p.skills=['坚城','头目'];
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
  run(g,g.equip(p,armor));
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
  const dodge=card('闪'),poison=card('毒');
  g.concealed.set(dodge,[p]);
  place(g,p,dodge);
  assert.ok(!g.isHidden(dodge,q));
  g.resetTurn();
  p.hand=[poison];
  assert.notEqual(bot(g,{type:'play',p})?.skill,'坚城');
  run(g,g.activate(p,'坚城',p),req=>req.type==='pick' ? poison : [poison]);
  assert.equal(p.hp,2);
  assert.deepEqual(p.fortress,[dodge]);
  assert.ok(g.discard.includes(poison));
});

test('未装备武器时相邻目标保留锁定技，连弩配一张坚城能连杀并压制相邻目标',()=>{
  const [g,p,q]=setup();
  const slash=card('攻');
  p.hand=[slash];
  q.skills=['毛皮'];
  assert.equal(g.distance(p,q),1);
  assert.ok(g.plan(p,slash).targets.includes(q));
  run(g,g.damage(q,p,1));
  assert.equal(q.hp,4);
  p.gear=[card('诸葛连弩')];
  place(g,p,card('药'));
  assert.equal(baseRange(p),0);
  assert.equal(range(p),1);
  g.attacks=1;
  assert.ok(g.plan(p,slash).targets.includes(q));
  run(g,g.play(p,slash,[q]));
  assert.equal(q.hp,3);
  assert.deepEqual(q.skills,['毛皮']);
});
