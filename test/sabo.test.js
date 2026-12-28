'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,generals,bot}=require('../src/js/game');
const card=(name,suit='♥',rank='7')=>({name,suit,rank});
function table(fist=false) {
  const g=new Game({general:'萨博',role:'忠',random:()=>.42});
  for (const p of g.players) {
    p.hand=[];
    if (!p.id) continue;
    p.skills=[];
    p.max=p.hp=5;
  }
  const p=g.players[0];
  g.phase='出牌';
  g.active=p;
  if (fist) { p.skills=p.skills.concat('火拳'); p.tags.push('能力者'); }
  return [g,...g.players];
}
function run(it,answer=()=>null) {
  let step=it.next(), count=0;
  while (!step.done) {
    assert.ok(++count<600,'未结束的插入结算');
    step=it.next(step.value.type==='event'?null:answer(step.value));
  }
  return step.value;
}
function pick(s,option,who,index=0) {
  if (s.type==='take') return {handIndex:index};
  if (s.type==='multi' && s.options[0].hand) return [who];
  if (s.title!=='夺果') return null;
  if (s.options[0]==='发动') return '发动';
  if (s.options[0].hand) return who;
  return s.options.find(x=>x.startsWith(option));
}

test('萨博在兄弟团圆开放，火拳是整局获得的衍生技',()=>{
  const [,p]=table();
  assert.deepEqual([p.pack,p.name,p.alias,p.faction,p.hp,p.rarity,p.ability],['兄弟团圆','萨博','炎帝','革',4,'史诗','特']);
  assert.deepEqual(p.tags,['革命军','人类']);
  assert.deepEqual(p.skills,['龙爪','夺果']);
  assert.deepEqual(p.derived,['火拳']);
  assert.equal(new Game({general:'萨博',role:'主'}).players[0].hp,5);
});

test('龙爪选择一件装备弃置，保留手牌，对方的补牌可立即触发夺果',()=>{
  const [g,p,t]=table();
  const hit=card('攻'),armor=card('白银狮子'),weapon=card('青釭剑');
  const cost=card('攻');
  p.hand=[hit];t.gear=[armor,weapon];t.hand=[cost];g.pile=[card('酒')];
  let count=0;
  run(g.play(p,hit,[t]),s=>{
    if (s.title==='龙爪') {
      assert.equal(t.hp,4);
      return '发动';
    }
    if (s.type==='take' && s.name==='龙爪') {
      assert.deepEqual(s.visible,[armor,weapon]);
      assert.equal(s.handCount,0);
      return weapon;
    }
    if (s.type==='take') {
      count++;
      assert.equal(t.hp,4);
      assert.deepEqual(s.visible,[armor]);
      assert.equal(s.handCount,2);
    }
    return pick(s,'①',undefined,1);
  });
  assert.equal(count,1);
  assert.deepEqual(t.gear,[armor]);
  assert.deepEqual(t.hand,[cost]);
  assert.ok(g.discard.includes(weapon));
  assert.ok(p.drank && p.skills.includes('火拳'));
  assert.equal(g.attacks,1);
  g.resetTurn();
  assert.ok(p.skills.includes('火拳'));
  assert.ok(!generals.find(h=>h.name==='萨博').skills.includes('火拳'));
});

test('杀被闪避或非杀伤害不触发龙爪',()=>{
  const [g,p,t]=table();
  t.gear=[card('藤甲')];
  t.hand=[card('闪')];
  p.hand=[card('炎攻')];
  const answer=s=>{
    assert.notEqual(s.title,'龙爪');
    if(s.need==='闪') return t.hand[0];
  };
  run(g.play(p,p.hand[0],[t]),answer);
  assert.equal(t.hp,5);
  run(g.damage(t,p),answer);
});

test('龙爪命中无装备目标，可直接令其摸牌并发动夺果，不能动判定牌',()=>{
  const [g,p,t]=table();
  const delay=card('围城'),wine=card('酒');
  t.delays=[delay]; g.pile=[wine]; p.hand=[card('攻')];
  run(g.play(p,p.hand[0],[t]),s=>{
    if (s.title==='龙爪') return '发动';
    if (s.type==='take') {
      assert.equal(s.name,'夺果');
      assert.deepEqual(s.visible,[]);
      assert.deepEqual(t.hand,[wine]);
    }
    return pick(s,'①');
  });
  assert.ok(p.drank && p.skills.includes('火拳'));
  assert.deepEqual(t.delays,[delay]);
  assert.equal(g.fruitTarget,t);
});

test('发动龙爪可保留装备，仍然摸牌，本阶段已经夺果则不能再发动夺果',()=>{
  const [g,p,t,other]=table();
  const gear=card('折戟'),draw=card('闪');
  g.fruitTarget=other; t.gear=[gear]; g.pile=[draw];
  let offered=false;
  run(g.damage(t,p,1,'普通',{slash:'攻'}),s=>{
    if (s.title==='龙爪') return '发动';
    assert.notEqual(s.title,'夺果');
    if (s.type==='take') {
      assert.equal(s.name,'龙爪');
      assert.ok(s.optional);
      assert.equal(t.hand.length,0);
      offered=true;
      return false;
    }
  });
  assert.ok(offered);
  assert.deepEqual(t.gear,[gear]);
  assert.deepEqual(t.hand,[draw]);
  assert.equal(g.fruitTarget,other);
});

test('人机可借龙爪向无装备敌人发动夺果，限次用尽后不再白送牌',()=>{
  const [g,p,t]=table();
  p.role='反'; g.lord=t;
  const wine=card('酒'),left=card('闪');
  g.pile=[left,wine];
  const hit=()=>run(g.damage(t,p,1,'普通',{slash:'攻'}),s=>bot(g,s));
  hit();
  assert.equal(g.fruitTarget,t);
  assert.ok(p.drank);
  hit();
  assert.deepEqual(t.hand,[]);
  assert.deepEqual(g.pile,[left]);
});

test('龙爪可选暗装，不得弃手牌或判定牌',()=>{
  const [g,p,t]=table();
  const ship=card('赤兔'),left=card('药'),right=card('酒'),draw=card('闪'),delay=card('断粮');
  t.gear=[ship]; g.concealed.set(ship,[t]);
  t.hand=[left,right]; t.delays=[delay]; g.pile=[draw];
  let fruit=false;
  run(g.damage(t,p,1,'普通',{slash:'攻'}),s=>{
    if (s.title==='龙爪') {
      assert.ok(!s.reason.includes('赤兔'));
      return '发动';
    }
    if (s.type==='take') {
      assert.equal(s.action,'弃置');
      assert.equal(s.handCount,0);
      assert.deepEqual(s.visible,[ship]);
      assert.ok(g.isHidden(ship,p));
      return ship;
    }
    if (s.title==='夺果') fruit=true;
    return null;
  });
  assert.ok(fruit && g.discard.includes(ship));
  assert.deepEqual(t.hand,[left,right,draw]);
  assert.deepEqual(t.gear,[]);
  assert.deepEqual(t.delays,[delay]);
});

test('龙爪可对空手角色发动，放弃时不弃不摸',()=>{
  for (const empty of [true,false]) {
    const [g,p,t]=table();
    const weapon=card('青釭剑'),draw=card('攻'),hand=card('酒');
    t.gear=[weapon]; g.pile=[draw]; t.hand=empty ? [] : [hand];
    let asked=false;
    run(g.damage(t,p,1,'普通',{slash:'攻'}),s=>{
      if (s.title==='龙爪') {
        asked=true;
        return empty ? '发动' : null;
      }
      if (s.type==='take') return weapon;
      return null;
    });
    assert.ok(asked);
    assert.deepEqual(t.gear,empty ? [] : [weapon]);
    assert.deepEqual(t.hand,empty ? [draw] : [hand]);
    assert.deepEqual(g.pile,empty ? [] : [draw]);
  }
});

test('龙爪拒绝用手牌位置绕过装备区限制',()=>{
  const [g,p,t]=table();
  t.gear=[card('青釭剑')];
  t.hand=[card('酒')];
  assert.throws(()=>run(g.take(p,t,'龙爪'),()=>({handIndex:0})),/手牌位置无效/);
  assert.equal(t.hand.length,1);
  assert.equal(t.gear.length,1);
});

test('夺果每个出牌阶段共限一次，放弃不消耗，额外出牌阶段重置，自己摸牌不触发',()=>{
  const [g,p,a,b]=table();
  g.pile=Array.from({length:10},()=>card('青釭剑'));
  let count=0;
  const answer=s=>{
    if(s.options?.[0]==='发动' && s.title==='夺果') count++;
    return pick(s,'①');
  };
  run(g.drawCards(p,1),answer);
  g.phase='摸牌';
  run(g.drawCards(a,1),answer);
  g.phase='出牌';
  run(g.drawCards(a,1),()=>null);
  assert.equal(count,0);
  run(g.drawCards(a,1),answer);
  run(g.drawCards(a,1),answer);
  run(g.drawCards(b,1),answer);
  assert.equal(count,1);
  assert.equal(g.fruitTarget,a);
  assert.equal(p.skills.filter(x=>x==='火拳').length,1);
  g.extraPlay=true;
  run(g.playPhase(p));
  assert.equal(g.fruitTarget,null);
  run(g.drawCards(b,1),answer);
  assert.equal(count,2);
  assert.equal(g.fruitTarget,b);
  assert.equal(p.tags.filter(x=>x==='能力者').length,1);
  assert.deepEqual(generals.find(h=>h.name==='萨博').tags,['革命军','人类']);
});

test('夺果①按手牌位置选，远距离使用首张杀，结算完才获得火拳',()=>{
  const [g,p,t,,,far]=table();
  const old=card('闪'),hit=card('攻');
  t.hand=[old,hit];t.delays=[card('围城')];g.pile=[card('药')];
  run(g.drawCards(t,1),s=>{
    if (s.type==='take') {
      assert.equal(s.handCount,3);
      assert.deepEqual(s.visible,[]);
    }
    if (s.type==='multi') assert.ok(s.options.includes(far));
    assert.ok(!p.tags.includes('能力者'));
    if (s.title==='夺果') assert.ok(s.options.every(o=>!o.startsWith('③')));
    return pick(s,'①',far,1);
  });
  assert.deepEqual(t.hand,[old,card('药')]);
  assert.equal(far.hp,4);
  assert.equal(g.attacks,1);
  assert.ok(p.skills.includes('火拳'));
  assert.ok(p.tags.includes('能力者'));
  assert.ok(g.log.some(x=>x.text.includes('受到 1 点伤害')));
  assert.equal(g.discard.filter(c=>c===hit).length,1);
});

test('夺果②可以附带零张或任意张手牌杀，只能给第三人，第三人获牌不会再次触发',()=>{
  for (const n of [0,2]) {
    const [g,p,t,r]=table();
    const extras=[card('攻'),card('雷攻')],gift=card('闪'),keep=card('酒');
    p.hand=[...extras,keep];g.pile=[gift];
    let triggers=0;
    run(g.drawCards(t,1),s=>{
      if (s.title==='夺果' && s.options[0]==='发动') triggers++;
      if (s.type==='multi') {
        assert.deepEqual(s.options,extras);
        assert.equal(s.min,0);
        return extras.slice(0,n);
      }
      if (s.options?.[0]?.hand) assert.ok(!s.options.includes(p) && !s.options.includes(t));
      return pick(s,'②',r);
    });
    assert.deepEqual(r.hand,[gift,...extras.slice(0,n)]);
    assert.ok(!p.skills.includes('火拳'));
    assert.ok(!p.tags.includes('能力者'));
    assert.equal(triggers,1);
    assert.equal(g.fruitTarget,t);
  }
});

test('用完出杀次数后夺果不能选③，仍可选择②',()=>{
  const [g,p,t,to]=table(true);
  g.attacks=1;
  const hit=card('炎攻');
  g.pile=[hit];
  run(g.drawCards(t,1),s=>{
    if (s.promptCard) assert.deepEqual(s.options.map(o=>o[0]),['②']);
    return pick(s,'②',to);
  });
  assert.ok(to.hand.includes(hit));
  assert.equal(g.attacks,1);
});

test('夺果③不计次但保留距离和防具限制，拿原生火杀选③仍按转化处理',()=>{
  const [g,p,t,,,far]=table(true);
  t.gear=[card('白银狮子')];
  const hit=card('炎攻');
  g.pile=[hit];
  run(g.drawCards(t,1),s=>{
    if (s.promptCard) assert.ok(s.options.some(o=>o.startsWith('③')));
    if (s.type==='multi') assert.ok(!s.options.includes(far));
    return pick(s,'③',t);
  });
  assert.equal(t.hp,4);
  assert.equal(g.attacks,0);
  assert.ok(g.discard.includes(hit));
  assert.ok(g.plan(p,card('攻')).targets.includes(t));
});

test('夺果③使用非杀时不占普通杀次数，原牌进弃牌堆，毒公开使用照常扣血',()=>{
  const [g,p,t]=table(true);
  const poison=card('毒');
  p.hand=[poison];
  run(g.giveCard(p,t,poison,'供金'),s=>pick(s,'③',t));
  assert.equal(p.hp,p.max-1);
  assert.equal(t.hp,4);
  assert.equal(g.attacks,0);
  assert.ok(g.plan(p,card('攻')).targets.includes(t));
  assert.ok(g.discard.includes(poison));
});

test('火拳仅将普通杀转为火杀，雷杀和刺杀不变，只有原生火杀突破距离',()=>{
  const [g,p,t,,,far]=table(true);
  for (const [name,expected] of [['攻','炎攻'],['炎攻','炎攻'],['刺攻','刺攻'],['雷攻','雷攻']]) {
    const c=card(name);
    assert.equal(g.playName(p,c),expected);
    assert.equal(g.plan(p,c).targets.includes(far),name==='炎攻');
  }
  t.gear=[card('藤甲')]; t.linked=true;far.linked=true;
  p.hand=[card('攻')];
  run(g.play(p,p.hand[0],[t]));
  assert.equal(t.hp,3);
  assert.equal(far.hp,3);
});

test('原生火杀无视防具并加伤，酒加成只算一次，仍消耗出杀次数',()=>{
  for(const armor of ['八卦阵','仁王盾','藤甲','白银狮子']) {
    const [g,p,,,,t]=table(true);
    const c=card('炎攻','♠');
    p.hand=[c];t.gear=[card(armor)];
    g.addWine(p);
    assert.ok(g.plan(p,c).targets.includes(t));
    run(g.play(p,c,[t]),s=>{
      assert.notEqual(s.title,'八卦阵');
      return null;
    });
    assert.equal(t.hp,2,armor);
    assert.equal(g.attacks,1);
    assert.ok(g.plan(p,c).reason);
  }
});

test('日奈在场时夺果①能把铁索当杀无距离使用，选项③遵守仁王盾',()=>{
  const [g,p,t,h,,far]=table(true);
  h.skills=['羽槛'];
  t.gear=[card('仁王盾')];
  g.pile=[card('连营','♠')];
  run(g.drawCards(t,1),s=>{
    if (s.type==='multi') {
      assert.ok(s.options.includes(far));
      assert.ok(s.options.includes(t));
      assert.ok(!s.suggested.includes(t));
    }
    return pick(s,'①',far);
  });
  assert.equal(far.hp,4);
  assert.equal(g.attacks,1);
});

test('夺果①使用五谷丰登不再触发夺果，结算后才获得火拳和能力者标签',()=>{
  const [g,p,t]=table();
  const harvest=card('分粮');
  g.pile=[...g.players.map(()=>card('青釭剑')),harvest];
  run(g.drawCards(t,1),s=>{
    assert.ok(!p.tags.includes('能力者'));
    if (s.title==='五谷丰登') return s.options[0];
    if (s.title==='夺果' && s.options[0]==='发动') assert.equal(g.fruitTarget,null);
    return pick(s,'①');
  });
  assert.equal(g.harvest,null);
  assert.equal(p.skills.filter(skill=>skill==='火拳').length,1);
  assert.equal(g.log.filter(e=>e.text.includes('获得【火拳】')).length,1);
  assert.ok(g.discard.includes(harvest));
  assert.equal(g.fruitTarget,t);
  assert.equal(p.tags.filter(tag=>tag==='能力者').length,1);
});

test('跳过出牌阶段时不触发夺果，消极生效时只可交牌',()=>{
  const [g,p,t,r]=table(true);
  g.skipPlay=true;
  g.pile=[card('连营'),card('闪')];
  run(g.drawCards(t,1),s=>assert.notEqual(s.title,'夺果'));
  g.extraPlay=true;
  g.negative=p;
  run(g.drawCards(t,1),s=>{
    if (s.promptCard) assert.deepEqual(s.options.map(x=>x[0]),['②']);
    return pick(s,'②',r,1);
  });
  assert.equal(r.hand[0].name,'连营');
  assert.equal(g.attacks,0);
});

test('夺果拿装备可以直接使用，不移走判定牌和虚拟装备',()=>{
  const [g,p,t]=table();
  const gear=card('白银狮子'),virtual={...card('青釭剑'),writing:true};
  t.gear=[gear,virtual]; t.delays=[card('断粮')];t.hp=3;
  g.pile=[card('闪')];
  run(g.drawCards(t,1),s=>{
    if (s.type==='take') {
      assert.deepEqual(s.visible,[gear]);
      return gear;
    }
    return pick(s,'①');
  });
  assert.deepEqual(p.gear,[gear]);
  assert.equal(t.hp,4);
  assert.deepEqual(t.gear,[virtual]);
  assert.equal(t.delays.length,1);
  assert.ok(p.skills.includes('火拳'));
});

test('萨博仅在夺果①结算完获得能力者标签后受暗水影响',()=>{
  const [g,p,t,teach]=table();
  teach.skills=['暗水'];
  const slash=()=>run(g.attackTargets(teach,[p],'攻',1,card('攻')));
  slash();
  assert.deepEqual(p.skills,['龙爪','夺果']);
  g.pile=[card('青釭剑')];
  run(g.drawCards(t,1),s=>pick(s,'①'));
  slash();
  assert.deepEqual(p.skills,[]);
  g.resetTurn();
  assert.deepEqual(p.skills,['龙爪','夺果','火拳']);
  assert.deepEqual(p.tags,['革命军','人类','能力者']);
});

test('已获火拳的萨博人机先用五谷丰登创造夺果③的机会，再用手牌杀',()=>{
  const [g,p]=table(true);
  const harvest=card('分粮'),hit=card('攻');
  p.hand=[hit,harvest];
  assert.equal(bot(g,{type:'play',p}).card,harvest);
  g.fruitTarget=g.players[1];
  assert.equal(bot(g,{type:'play',p}).card,hit);
});
