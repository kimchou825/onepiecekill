'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const { Game, generals }=require('../src/js/game');
const general='波特卡斯·D·艾斯';
const card=(name='闪',rank='7',suit='♥')=>({name,rank,suit});
function table() {
  const g=new Game({role:'忠',general,random:()=>.42});
  for (const p of g.players) {
    p.hand=[];
    if (!p.id) continue;
    p.skills=[];
    p.hp=p.max=4;
    p.tags=[];
  }
  g.active=g.players[1];
  g.phase='出牌';
  return [g,...g.players];
}
function run(it,answer=()=>null) {
  let step=it.next(),count=0;
  while (!step.done) {
    assert.ok(++count<250,'结算未结束');
    step=it.next(step.value.type==='event'?null:answer(step.value));
  }
  return step.value;
}
function compare(s) {
  if (s.title==='义愤') return s.options[0];
  return null;
}
const aid=(s,t)=>s.title==='求援' ? (s.options[0]?.hand ? t : '发动') : null;

test('兄弟团圆艾斯四血，初始火拳与萨博共用，原生火杀无距离、无视防具并加伤',()=>{
  const [g,a,,,,far]=table();
  assert.deepEqual([a.pack,a.alias,a.faction,a.hp,a.ability,a.rarity],['兄弟团圆','火拳','贼',4,'特','史诗']);
  assert.deepEqual(a.tags,['白胡子海贼团','人类','能力者']);
  assert.deepEqual(a.skills,['火拳','义愤','求援']);
  assert.ok(generals.find(h=>h.name==='萨博').derived.includes('火拳'));
  assert.equal(new Game({general,role:'主'}).players[0].hp,5);
  const c=card('炎攻'); a.hand=[c];
  far.gear=[card('白银狮子')];
  assert.ok(g.plan(a,c).targets.includes(far));
  assert.equal(g.playName(a,card('攻')),'炎攻');
  assert.equal(g.playName(a,card('雷攻')),'雷攻');
  assert.equal(g.playName(a,card('刺攻')),'刺攻');
  assert.ok(!g.plan(a,card('攻')).targets.includes(far));
  run(g.play(a,c,[far]));
  assert.equal(far.hp,2);
});
test('义愤在回合外拼赢后插入虚拟火杀，不占用当前角色的杀次数，享受火拳加成',()=>{
  const [g,a,s,t]=table();
  const high=card('攻','K'),low=card('攻','3');
  a.hand=[high]; s.hand=[low]; s.gear=[card('白银狮子')]; g.attacks=1;
  run(g.damage(t,s),compare);
  assert.deepEqual([s.hp,t.hp,g.attacks],[2,3,1]);
  assert.deepEqual(g.discard,[high,low]);
  const counter=g.log.findIndex(x=>x.text.includes('受到 2 点火属性伤害'));
  assert.ok(counter>=0 && counter<g.log.findIndex(x=>x.text.includes('受到 1 点伤害')));
});
test('义愤不响应失去体力、无来源、自伤、艾斯造成的伤害及无法拼点的场合',()=>{
  const [g,a,s,t]=table();
  a.hand=[card()];s.hand=[card()];t.hand=[card()];
  const no=s=>assert.notEqual(s.title,'义愤');
  run(g.loseHp(s,1,'测试'),no);
  run(g.damage(t,null),no);
  run(g.damage(s,s),no);
  run(g.damage(t,a),no);
  s.hand=[];
  run(g.damage(t,s),no);
  assert.equal(a.hand.length,1);
});
test('义愤平点算没赢，来源先摸再放乐，保留原牌花色点数，离开判定区恢复原牌',()=>{
  const [g,a,s,t]=table();
  const cost=card('酒','Q','♣');
  g.pile=[cost];a.hand=[card()];s.hand=[card()];
  run(g.damage(t,s),compare);
  assert.equal(s.hand.length,0);
  assert.equal(a.delays.length,1);
  const [delay]=a.delays;
  assert.equal(delay.name,'围城');
  assert.deepEqual([delay.suit,delay.rank,delay.delayCost],['♣','Q',cost]);
  run(g.drop(a,[delay]));
  assert.equal(g.discard.at(-1),cost);
});
test('义愤没赢后可不放乐，也可用装备，失去白银狮子正常回复',()=>{
  for(const pay of [false,true]) {
    const [g,a,s,t]=table();
    const armor=card('白银狮子'),draw=card('酒');
    s.hp=2;s.gear=[armor];a.hand=[card('攻','2')];s.hand=[card('攻','K')];g.pile=[draw];
    run(g.damage(t,s),q=>{
      if (q.title==='义愤' && q.options.includes(armor)) {
        assert.deepEqual(q.options,[draw,armor]);
        return pay?armor:null;
      }
      return compare(q);
    });
    assert.deepEqual(s.hand,[draw]);
    assert.equal(s.hp,pay?3:2);
    assert.equal(a.delays.length,Number(pay));
    if (pay) assert.equal(a.delays[0].delayCost,armor);
  }
});
test('判定区已有乐，义愤反击不消耗实体杀，但在自己的出牌阶段计次',()=>{
  const [g,a,s,t]=table();
  const draw=card('攻');
  s.skills=['火拳'];
  g.pile=[draw];a.delays=[card('围城')];a.hand=[card('攻','2')];s.hand=[card('攻','K')];
  run(g.damage(t,s),compare);
  assert.deepEqual([a.hp,t.hp,g.attacks],[3,3,1]);
  assert.ok(g.plan(s,draw).reason);
  assert.deepEqual(s.hand,[draw]);
  assert.equal(a.delays.length,1);
});

test('求援交出全部手牌并先摸一张，收牌者可用刚收到的闪，没伤害弃乐',()=>{
  const [g,a,s,,,,t]=table();
  const delay=card('围城'),dodge=card(),poison=card('毒'),draw=card('药');
  a.delays=[delay];a.hand=[dodge,poison];g.pile=[draw];
  assert.ok(!g.inAttackRange(s,t));
  run(g.attackTargets(s,[a],'攻',1,card('攻')),q=>{
    if (q.title==='求援') {
      assert.ok(!q.options.includes(s) && !q.options.includes(a) && q.options.includes(t));
      return t;
    }
    if (q.need==='闪') {
      assert.equal(q.p,t);
      assert.deepEqual(t.hand,[dodge,poison]);
      assert.deepEqual(a.hand,[draw]);
      return dodge;
    }
  });
  assert.deepEqual(t.hand,[poison]);
  assert.deepEqual([a.hp,t.hp],[4,4]);
  assert.ok(!a.delays.length && g.discard.includes(delay));
});
test('求援造成伤害后可失去体力移动原乐，或保留乐，每回合仅一次',()=>{
  for (const pay of [true,false]) {
    const [g,a,s,t]=table();
    const delay=card('围城');
    a.hand=[card('酒')];a.delays=[delay];g.pile=[card()];
    run(g.attackTargets(s,[a],'炎攻',1,card('炎攻')),q=>{
      if (q.options?.[0]==='发动') {
        assert.equal(t.hp,3);
        return pay?'发动':null;
      }
      return aid(q,t);
    });
    assert.equal(a.hp,pay?3:4);
    assert.equal((pay?s:a).delays[0],delay);
    assert.ok(a.appealUsed);
    if (!pay) run(g.attackTargets(s,[a],'攻',1,card('攻')),q=>assert.notEqual(q.title,'求援'));
    g.resetTurn();
    assert.equal(a.appealUsed,false);
  }
});
test('求援失去最后一点体力时先完成濒死，获救后才移动乐',()=>{
  const [g,a,s,t]=table();
  const delay=card('围城');
  a.hp=1;a.hand=[card('攻')];a.delays=[delay];g.pile=[card(),card('药')];
  run(g.attackTargets(s,[a],'攻',1,card('攻')),q=>{
    if (q.need==='药' && q.p===a) {
      assert.equal(a.hp,0);
      assert.equal(a.delays[0],delay);
      return q.options[0];
    }
    return aid(q,t);
  });
  assert.ok(a.alive && a.hp===1);
  assert.deepEqual(s.delays,[delay]);
});
test('求援对多目标杀、多目标群体牌和非伤害牌不触发，放弃不计次',()=>{
  const [g,a,s,t]=table();
  a.delays=[card('围城')];a.hand=[card('酒')];
  const no=q=>assert.notEqual(q.title,'求援');
  run(g.attackTargets(s,[a,t],'攻',1,card('攻')),no);
  run(g.mass(s,'箭雨',[],[a,t]),no);
  run(g.single(s,a,'整军'),no);
  assert.ok(!a.appealUsed);
  a.hp=3;
  run(g.single(s,a,'单挑'));
  assert.ok(!a.appealUsed);
});
test('求援可转移决斗、火攻和趁火打劫，无懈抵消后弃置乐',()=>{
  for (const name of ['单挑','火计','索贡']) {
    const [g,a,s,t]=table();
    const delay=card('围城');
    a.delays=[delay];a.hand=[card('驳令')];g.pile=[card('攻')];
    run(g.single(s,a,name),q=>{
      if (q.need==='驳令') {
        assert.equal(q.p,t);
        assert.equal(q.other,t);
        return q.options[0];
      }
      return aid(q,t);
    });
    assert.deepEqual([a.hp,t.hp],[4,4]);
    assert.ok(g.discard.includes(delay));
  }
});

test('义愤拼赢时火拳无视八卦阵，仍允许手牌闪，失去火拳则不再穿甲加伤',()=>{
  for(const [boost,dodge] of [[true,false],[true,true],[false,false]]) {
    const [g,a,s]=table();
    if(!boost) a.skills=['义愤'];
    a.hand=[card('攻','K')];s.hand=[card('攻','3')];s.gear=[card('八卦阵')];
    const evasion=card('闪');
    if(dodge)s.hand.push(evasion);
    let asked=false;
    run(g.damage(a,s),q=>{
      if(q.title==='八卦阵') asked=true;
      if(q.options?.includes(evasion) && q.title!=='义愤') return evasion;
      return compare(q);
    });
    assert.equal(asked,!boost);
    assert.deepEqual([s.hp,a.hp],[dodge?4:boost?2:3,3]);
  }
});

test('义愤只有艾斯拼赢后的火杀不限距离，远处来源拼赢只摸牌不能反击',()=>{
  for (const win of [true,false]) {
    const [g,a,t,,,s]=table();
    assert.ok(!g.inAttackRange(a,s) && !g.inAttackRange(s,a));
    a.hand=[card('攻',win?'K':'2')];s.hand=[card('攻','5')];
    a.delays=[card('围城')];g.pile=[card('酒')];
    run(g.damage(t,s),compare);
    assert.deepEqual([s.hp,a.hp,t.hp,s.hand.length],[win?2:4,4,3,win?0:1]);
  }
});

test('空手求援直接转移并摸牌，接手者不触发获牌事件，仍按原牌伤害处理乐',()=>{
  for (const dodge of [true,false]) {
    const [g,a,s,t]=table();
    const delay=card('围城'),draw=card('药'),gains=[];
    a.delays=[delay];
    g.pile=[draw];
    if (dodge) t.hand=[card('闪')];
    const gain=g.afterHandGain.bind(g);
    g.afterHandGain=function*(p) { gains.push(p); yield* gain(p); };
    run(g.attackTargets(s,[a],'攻',1,card('攻')),q=>{
      if (q.need==='闪') {
        assert.equal(q.p,t);
        assert.deepEqual(a.hand,[draw]);
        return t.hand[0];
      }
      return aid(q,t);
    });
    assert.ok(a.appealUsed);
    assert.deepEqual(gains.map(p=>p.id),[a.id]);
    assert.deepEqual(a.hand,[draw]);
    assert.deepEqual([a.hp,t.hp],[dodge?4:3,dodge?4:3]);
    assert.ok(!a.delays.length && (dodge ? g.discard.includes(delay) : s.delays.includes(delay)));
  }
});

test('没有乐或没有第三人时不能求援',()=>{
  for(const missing of ['乐','人']) {
    const [g,a,s]=table();
    if(missing!=='乐') a.delays=[card('围城')];
    a.hand=[card('闪')];
    if(missing==='人') g.players.slice(2).forEach(t=>t.alive=false);
    run(g.attackTargets(s,[a],'攻',1,card('攻')),q=>assert.notEqual(q.title,'求援'));
    assert.equal(a.hp,3);
  }
});

test('求援后即使有插入的其他伤害，原牌被防止仍按未造成伤害弃乐',()=>{
  const [g,a,s,t]=table();
  const delay=card('围城');
  a.delays=[delay];a.hand=[card('酒')];s.hand=[card('攻','2')];
  g.pile=[card('攻','K')];t.skills=['藏子'];
  run(g.attackTargets(s,[a],'攻',1,card('攻')),q=>{
    if (q.title==='义愤') return compare(q);
    if (q.title==='藏子') return '发动';
    return aid(q,t);
  });
  assert.deepEqual([a.hp,s.hp,t.hp,t.timeMarks],[4,2,4,1]);
  assert.ok(g.discard.includes(delay));
});

test('只有一个目标的群体锦囊能求援，收牌者以刚获得的闪响应',()=>{
  const [g,a,s,t]=table();
  const delay=card('围城');
  a.delays=[delay];a.hand=[card('闪')];g.pile=[card('攻')];
  run(g.mass(s,'箭雨',[],[a]),q=>{
    if (q.need==='闪') {
      assert.equal(q.p,t);
      return q.options[0];
    }
    return aid(q,t);
  });
  assert.ok(a.appealUsed && g.discard.includes(delay));
  assert.deepEqual([a.hp,t.hp],[4,4]);
});
