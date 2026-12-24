'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,generals,skills}=require('../src/js/game');

const general='爱德华·纽盖特';
const card=(name='攻',suit='♥')=>({name,suit,rank:'7'});
function table(role='忠') {
  const g=new Game({general,role,random:()=>.42});
  for (const t of g.players) t.hand=[];
  for (const t of g.players.slice(1)) {
    t.tags=[];
    t.skills=[];
    t.max=t.hp=4;
  }
  g.active=g.players[0];
  g.phase='出牌';
  g.pile=Array.from({length:30},()=>card());
  return [g,...g.players];
}
function run(stream,answer=()=>null) {
  let s=stream.next(),n=0;
  while (!s.done) {
    assert.ok(++n<300,'结算未结束');
    s=stream.next(s.value.type==='event' ? null : answer(s.value));
  }
  return s.value;
}

test('答案回答白胡子基础体力 6，船长 7，使用独立的屹立说明',()=>{
  const [,p]=table();
  assert.deepEqual([p.name,p.alias,p.pack,p.faction,p.ability,p.hp,p.max,p.rarity],
    [general,'白胡子','答案回答','贼','斩',6,6,'史诗']);
  assert.deepEqual(p.tags,['人类','白胡子海贼团','能力者']);
  assert.deepEqual(p.skills,['震震','饮酒','屹立','震慑','父爱']);
  assert.match(skills.屹立,/免疫/);
  assert.deepEqual(generals.filter(h=>h.skills.includes('不屈')).map(h=>h.name),['费舍尔·泰格']);
  assert.deepEqual(generals.filter(h=>h.skills.includes('屹立')).map(h=>h.name),[general]);
  assert.match(skills.不屈,/濒死/);
  assert.equal(table('主')[1].hp,7);
});

test('饮酒使用黑桃手牌，酒杀触发震震，从受伤者算距离，不选白胡子或休整角色',()=>{
  const [g,p,t,q,r]=table();
  t.gear=[card('赤兔')];
  g.players[7].gear=[card('绝影')];
  q.resting=true;
  assert.equal(g.distance(t,r),1);
  assert.equal(g.distance(r,t),2);
  const wine=card('单挑','♠'),slash=card();
  p.hand=[wine,slash,card('闪','♣')];
  assert.ok(g.modes(p,wine).includes('饮酒'));
  assert.ok(g.plan(p,p.hand[2],'饮酒').reason);
  assert.ok(g.plan(p,wine,'酒保').reason);
  run(g.play(p,wine,[],'饮酒'));
  assert.ok(g.hasWine(p));
  assert.ok(g.plan(p,card('酒')).reason);
  run(g.play(p,slash,[t]),req=>{
    assert.equal(req.title,'震震');
    assert.deepEqual(req.options,[r]);
    assert.ok(req.optional);
    return r;
  });
  assert.deepEqual([t.hp,q.hp,r.hp],[2,4,3]);
  assert.match(g.log.map(l=>l.text).join(' '),/饮酒，视为酒/);
});

test('震震只看普通杀造成的伤害，刺杀不能发动，受伤者阵亡仍用受伤时的距离',()=>{
  for(const [name,n,armor,trigger] of [['攻',1,null,false],['炎攻',2,null,false],
    ['雷攻',2,null,false],['攻',2,'白银狮子',false],['刺攻',2,null,false],['攻',2,null,true]]) {
    const [g,p,t,q]=table('主');
    if (armor) t.gear=[card(armor)];
    if (trigger) t.hp=1;
    let times=0;
    run(g.attackTargets(p,[t],name,n,card(name)),req=>{
      if (req.title==='震震') {
        assert.deepEqual(req.options,[q]);
        times++;
        return null;
      }
    });
    assert.equal(times,Number(trigger));
    assert.equal(q.hp,4);
  }
});

test('屹立免疫铁索传导、转移与溅射，直接伤害和体力流失照常结算',()=>{
  const [g,p,t,q]=table();
  t.linked=p.linked=true;
  run(g.damage(t,q,1,'火'));
  assert.equal(t.hp,3);
  assert.equal(p.linked,true);
  for (const flag of ['transferred','splash']) {
    assert.equal(run(g.damage(p,q,1,'普通',{[flag]:true})),false);
  }
  assert.equal(p.hp,6);
  assert.ok(g.log.some(e=>e.text.includes('【屹立】免受间接伤害')));
  run(g.mass(t,'伏兵',[],[p,q]));
  assert.equal(p.hp,5);
  t.hand=[card()];
  run(g.single(p,t,'单挑'),req=>req.type==='reply' ? req.options[0] : null);
  assert.equal(p.hp,4);
  run(g.resolveDelay(p,card('落雷'))); // 红桃判定，闪电传给下家
  assert.equal(p.hp,4);
  g.pile.push(card('攻','♠'));
  run(g.resolveDelay(p,card('落雷')));
  assert.equal(p.hp,1);
  p.hp=3;
  run(g.loseHp(p,1,'测试'));
  assert.equal(p.hp,2);
});

test('艾斯求援转给白胡子的杀、决斗及群体牌都被屹立免疫，求援按未造成伤害结算',()=>{
  for (const name of ['攻','单挑','箭雨']) {
    const [g,p,ace,a]=table();
    ace.skills=['求援'];
    ace.delays=[card('围城')];
    const action=name==='攻' ? g.attackTargets(a,[ace],name,1,card()) :
      name==='单挑' ? g.single(a,ace,name) : g.mass(a,name,[],[ace]);
    run(action,r=>r.title==='求援' ? p : null);
    assert.equal(ace.appealUsed,true);
    assert.equal(ace.delays.length,0);
    assert.equal(p.hp,6);
    assert.ok(g.log.some(l=>l.text.includes('免受间接伤害')));
  }
});

test('震慑固定弃至三张，屹立再失去体力并摸二，跳过回合不触发',()=>{
  for (const hp of [2,7]) {
    const [g,p]=table('主');
    p.hp=hp;
    p.hand=Array.from({length:4},()=>card());
    run(g.turn(p),req=>{
      if (req.type==='discard') {
        assert.equal(req.count,3);
        return p.hand.slice(0,3);
      }
    });
    assert.deepEqual([p.hp,p.hand.length],[hp-1,5]);
    const before=[p.hp,p.hand.length];
    p.faceDown=true;
    run(g.turn(p));
    assert.deepEqual([p.hp,p.hand.length],before);
  }
});

test('屹立在一点体力时先结算濒死，饮酒自救后才摸两张牌',()=>{
  const [g,p]=table();
  p.hp=1;
  const spade=card('闪','♠');
  p.hand=[spade];
  run(g.turn(p),req=>{
    if (req.need==='药') {
      assert.deepEqual([p.hp,p.hand.length,g.pile.length],[0,3,28]);
      assert.deepEqual(req.options,[spade]);
      return spade;
    }
  });
  assert.deepEqual([p.alive,p.hp,p.hand.length,g.pile.length],[true,1,4,26]);
});

test('屹立导致阵亡时，即使对局继续也不能提前摸到牌堆里的桃',()=>{
  const [g,p]=table();
  p.hp=1;
  const peach=card('药');
  g.pile[g.pile.length-3]=peach;
  run(g.turn(p));
  assert.ok(!g.winner);
  assert.equal(p.alive,false);
  assert.equal(g.pile.length,28);
  assert.equal(g.pile.at(-1),peach);
});

test('白胡子可用黑桃当酒自救，不可当酒打出，其他人类能正常用桃救他',()=>{
  const [g,p,t]=table();
  t.tags=['人类'];
  p.hand=[card('闪','♠')];
  assert.equal(g.canRescue(p,p.hand[0],t),false);
  assert.equal(run(g.reply(p,'酒','测试',t),r=>r.options[0]),false);
  p.hp=0;
  run(g.dying(p,t),r=>r.options[0]);
  assert.deepEqual([p.hp,p.hand.length],[1,0]);
  t.hand=[card('药')];
  run(g.damage(p,t),r=>r.options[0]);
  assert.deepEqual([p.hp,t.hand.length],[1,0]);
});

test('父爱仅船长可用，白胡子自己濒死只能令其他船员回复，仍需自救',()=>{
  for (const role of ['主','忠']) {
    const [g,p,t]=table(role);
    t.tags=['白胡子海贼团'];
    t.hp=2;
    p.hp=0;
    p.hand=[card('酒')];
    run(g.dying(p,t),r=>{
      if (r.title==='父爱') assert.deepEqual(r.options,[t]);
      return r.options[0];
    });
    assert.deepEqual([p.hp,p.hand.length,t.hp],[1,0,role==='主'?3:2]);
  }
});

test('父爱救船员导致自己濒死时，先结算自己的父爱和求桃，再完成原救援',()=>{
  const [g,p,t]=table('主');
  t.tags=['白胡子海贼团'];
  p.hp=1;
  t.hp=0;
  p.hand=[card('酒')];
  const asked=[];
  run(g.dying(t,null),r=>{
    asked.push(r.title || r.need);
    return r.options[0];
  });
  assert.deepEqual(asked,['父爱','父爱','药']);
  assert.deepEqual([p.hp,t.hp,p.hand.length],[1,2,0]);
});

test('人机会救助已表明友好立场的船员，其他标签不触发父爱',()=>{
  const [g,p,t,q]=table('主');
  t.tags=['白胡子海贼团'];
  t.support=3;
  t.hp=0;
  run(g.dying(t,null),r=>bot(g,r));
  assert.deepEqual([p.hp,t.hp],[6,1]);
  q.hp=0;
  q.tags=['白胡子','大涡蜘蛛海贼团'];
  run(g.fatherlyLove(q),()=>assert.fail('无相关标签'));
});

test('斯库亚德属于白胡子海贼团旗下，父爱的两个方向均可生效',()=>{
  const [g,p,t]=table('主');
  t.tags=generals.find(h=>h.name==='斯库亚德').tags.slice();
  assert.ok(t.tags.includes('白胡子海贼团旗下'));
  assert.ok(!t.tags.includes('白胡子海贼团'));
  t.hp=0;
  p.hp=2;
  run(g.dying(t,null),r=>r.options[0]);
  assert.deepEqual([p.hp,t.hp],[1,1]);
  p.hp=0;
  p.hand=[card('酒')];
  run(g.dying(p,null),r=>r.options[0]);
  assert.deepEqual([p.hp,t.hp],[1,2]);
});
