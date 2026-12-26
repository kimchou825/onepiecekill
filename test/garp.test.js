'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,range}=require('../src/js/game');
const general='蒙奇·D·卡普';
const card=(name='闪',suit='♥')=>({name,suit,rank:'7'});

function table() {
  const g=new Game({general,role:'忠',random:()=>.42});
  for (const t of g.players) {
    t.hand=[];
    if (t.id) {
      t.skills=[];
      t.tags=[];
      t.hp=t.max=4;
    }
  }
  g.active=g.players[0];
  g.phase='出牌';
  g.pile=Array.from({length:40},()=>card('攻'));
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
const first=req=>req.options[0];

test('卡普属于答案回答，铁拳不再修正距离，坐骑仍正常生效',()=>{
  const [g,p,a,b,c]=table();
  assert.deepEqual([p.name,p.alias,p.pack,p.faction,p.hp,p.max,p.ability,p.rarity],
    [general,'铁拳','答案回答','军',4,4,'打','史诗']);
  assert.deepEqual(p.tags,['人类','海军']);
  assert.deepEqual(p.skills,['英雄','托付','铁拳']);
  assert.deepEqual([range(p),g.distance(p,a),g.distance(p,b),g.distance(b,p),g.distance(p,c)],[1,1,2,2,3]);
  assert.ok(!g.inAttackRange(p,b));
  assert.ok(!g.inAttackRange(p,c));
  assert.ok(!g.inAttackRange(b,p));
  p.gear.push(card('赤兔'));
  assert.ok(g.inAttackRange(p,b));
  b.gear.push(card('爪黄飞电'));
  assert.equal(g.distance(p,b),2);
});

test('英雄只在卡普将体力从濒死救至正数时触发，海军可多摸一张',()=>{
  const [g,p,t,q]=table();
  t.hp=-1;
  run(g.usePeach(p,t));
  assert.deepEqual([t.hp,t.hand.length,p.hand.length],[0,0,0]);
  run(g.usePeach(p,t),()=>assert.fail('非海军没有额外摸牌'));
  run(g.usePeach(p,t));
  assert.deepEqual([t.hp,t.hand.length,p.hand.length],[2,1,1]);
  t.tags=['海军'];
  t.hp=0;
  run(g.heal(t,q));
  assert.deepEqual([t.hand.length,p.hand.length],[1,1]);
  t.hp=0;
  run(g.usePeach(p,t),first);
  assert.deepEqual([t.hand.length,p.hand.length],[2,3]);
});

test('英雄按标签中是否含海军判断，多项匹配也只可额外摸一张',()=>{
  for (const tags of [['FILM','新生海军'],['海军','新生海军'],['人类']]) {
    const [g,p,t]=table();
    t.tags=tags;
    t.faction='军';
    t.hp=0;
    let offered=0;
    run(g.usePeach(p,t),req=>{
      assert.equal(req.title,'英雄');
      offered++;
      return first(req);
    });
    const extra=tags.includes('新生海军') ? 1 : 0;
    assert.deepEqual([offered,p.hand.length,t.hand.length],[extra,1+extra,1]);
  }
});

test('英雄以桃或酒自救先摸两张，再可选摸一张',()=>{
  for (const name of ['药','酒']) {
    const [g,p]=table();
    p.hand=[card(name)];
    p.hp=1;
    let offered=0;
    run(g.loseHp(p,1,'测试'),req=>{
      if (req.type==='reply') return first(req);
      assert.equal(req.title,'英雄');
      assert.equal(p.hand.length,2);
      offered++;
      return name==='酒' ? first(req) : null;
    });
    assert.deepEqual([p.alive,p.hp,p.hand.length,offered],[true,1,name==='酒'?3:2,1]);
  }
});

test('托付只可保护其他一血角色，卡普可接付，只弃手牌，转移后触发英雄',()=>{
  const [g,p,t,q]=table();
  p.hp=1;
  run(g.offerEntrust(p),()=>assert.fail('自己不能获得托'));
  t.hp=1;
  t.tags=['新生海军'];
  p.hand=[card(),card()];
  p.gear=[card('诸葛连弩')];
  const choices=[t,p,'弃置两张手牌'];
  run(g.offerEntrust(p),req=>{
    if (req.type==='multi') {
      assert.deepEqual(req.options,p.hand);
      return req.options.slice();
    }
    const next=choices.shift();
    if (next===t) assert.deepEqual(req.options,[t]);
    if (next===p) assert.ok(!req.options.includes(t));
    return next;
  });
  assert.deepEqual([p.hand.length,p.gear.length,p.hp],[0,1,1]);
  assert.equal(g.entrustment.proxy,p);
  p.hp=4;
  run(g.damage(t,q,2,'火'),first);
  assert.equal(g.entrustment,null);
  assert.deepEqual([p.hp,t.hp,p.hand.length,t.hand.length],[2,1,2,1]);
  assert.ok(g.hurtThisTurn.has(p) && !g.hurtThisTurn.has(t));
  t.hp=3;
  run(g.damage(t,q));
  assert.deepEqual([p.hp,t.hp,p.hand.length,t.hand.length],[2,2,2,1]);
});

test('托付在准备时可以失去体力，体力流失不转移，伤害转移不重复加铁拳',()=>{
  const [g,p,t,q]=table();
  t.hp=1;
  const picks=[t,q,'失去 1 点体力'];
  const stream=g.turn(p);
  let step=stream.next();
  while (!step.done && !g.entrustment) {
    if (step.value.type!=='event') assert.equal(step.value.title,'托付');
    step=stream.next(step.value.type==='event' ? null : picks.shift());
  }
  stream.return();
  assert.equal(p.hp,3);
  assert.equal(g.entrustment.ward,t);
  t.hp=2;
  run(g.loseHp(t,1,'测试'));
  assert.ok(g.entrustment);
  run(g.damage(t,p,1,'普通',{slash:'攻'}));
  assert.deepEqual([t.hp,q.hp,t.hand.length,p.hand.length],[1,2,1,1]);
});

test('托付不因免疫而消耗，付的屹立可免疫转移，仍结算英雄',()=>{
  const [g,p,t,q,a]=table();
  t.hp=1;
  g.entrustment={owner:p,ward:t,proxy:q};
  t.skills=['橡胶'];
  q.skills=['屹立'];
  run(g.damage(t,a,2,'雷'));
  assert.ok(g.entrustment);
  run(g.damage(t,a));
  assert.equal(g.entrustment,null);
  assert.deepEqual([q.hp,t.hp,t.hand.length,p.hand.length],[4,1,1,1]);
});

test('托付在卡普下回合开始时清除，翻面跳过也会清除，阵亡不留孤立标记',()=>{
  const [g,p,t,q]=table();
  g.entrustment={owner:p,ward:t,proxy:q};
  q.faceDown=p.faceDown=true;
  run(g.turn(q));
  assert.ok(g.entrustment);
  run(g.turn(p));
  assert.equal(g.entrustment,null);
  for (const dead of [p,t,q]) {
    g.entrustment={owner:p,ward:t,proxy:q};
    g.removeEffects(dead);
    assert.equal(g.entrustment,null);
  }
});

test('铁拳可以用任意两张手牌出杀，受次数、距离和防具限制',()=>{
  const [g,p,t,far]=table();
  const a=card('闪','♠'),b=card('酒','♣'),c=card('闪');
  p.hand=[a,b,c];
  t.gear=[card('仁王盾')];
  assert.deepEqual(g.spearPartners(p,a,t),[c]);
  assert.ok(!g.plan(p,a,'铁拳').targets.includes(far));
  assert.ok(g.plan(p,a,'铁拳').targets.includes(t));
  run(g.play(p,a,[t],'铁拳'),r=>r.suggested);
  assert.deepEqual([p.hand.length,p.hand[0],g.attacks,t.hp],[1,b,1,2]);
  assert.ok(g.discard.includes(a) && g.discard.includes(c));
  p.hand.push(card());
  assert.ok(!g.modes(p,b).includes('铁拳'));
  p.gear=[card('诸葛连弩')];
  assert.ok(g.modes(p,b).includes('铁拳'));
  t.gear=[card('藤甲')];
  assert.ok(g.plan(p,b,'铁拳').targets.includes(t));
  assert.equal(g.plan(p,b,'铁拳').blocked.get(t),'藤甲');
});

test('铁拳只加成普通杀，转为火杀不再加伤，借刀可使用而决斗不能打出',()=>{
  for (const [name,amount] of [['攻',2],['刺攻',1],['炎攻',1],['雷攻',1]]) {
    const [g,p,t]=table();
    p.hand=[card(name)];
    run(g.play(p,p.hand[0],[t]));
    assert.equal(t.hp,4-amount);
  }
  const [g,p,t]=table();
  p.gear=[card('朱雀羽扇')];
  p.hand=[card(),card()];
  assert.equal(run(g.reply(p,'攻','决斗',t),()=>assert.fail('只可使用')),false);
  run(g.forcedStrike(p,t,'借刀杀人'),first);
  assert.deepEqual([p.hand.length,t.hp],[0,3]);
});

test('卡普人机可为一血船长托付给敌人',()=>{
  const [g,p]=table();
  g.lord.hp=1;
  run(g.offerEntrust(p),req=>bot(g,req));
  assert.equal(g.entrustment.ward,g.lord);
  assert.notEqual(g.entrustment.proxy,p);
});
