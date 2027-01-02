'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot}=require('../src/js/game');

const card=(name,suit='♦')=>({name,suit,rank:'7'});
function table() {
  const g=new Game({general:'赛尼奥尔·皮克',role:'主',random:()=>.32});
  for (const t of g.players) {
    if (t.id) {
      t.skills=[];
      t.hp=t.max=4;
      t.gender='男';
    }
    t.hand=[];
  }
  g.active=g.players[0];
  g.phase='出牌';
  g.pile=Array.from({length:30},()=>card('闪'));
  return [g,...g.players];
}
function run(g,stream,answer=req=>bot(g,req)) {
  let step=stream.next();
  while (!step.done) step=stream.next(step.value.type==='event' ? undefined : answer(step.value));
  return step.value;
}

test('赛尼奥尔·皮克的德雷斯罗萨地区和堂吉诃德家族归属同时保留',()=>{
  const [,p]=table();
  assert.deepEqual(p.tags,['德雷斯罗萨','堂吉诃德家族','人类','能力者']);
});

test('游泳只放宽用牌距离，不改实际距离、攻击范围和杀的次数',()=>{
  const [g,p,,,far]=table();
  far.hand=[card('闪')];
  const limited=['攻','炎攻','夺粮','断粮','互市'].map(name=>card(name));
  for (const c of limited) assert.ok(!g.plan(p,c).targets.includes(far),c.name);
  far.gear=[card('绝影')];
  assert.equal(g.distance(p,far),4);
  assert.equal(g.inAttackRange(p,far),false);
  for (const c of limited) assert.ok(g.plan(p,c).targets.includes(far),c.name);
  g.attacks=1;
  assert.ok(g.plan(p,limited[0]).reason);
  assert.ok(g.plan(p,limited[2]).targets.includes(far));
  run(g,g.drop(far,far.gear.slice()));
  assert.ok(!g.plan(p,limited[2]).targets.includes(far));
});

test('游泳认可暗装，保留防具效果，不计坚城牌、判定牌和木牛存牌',()=>{
  const [g,p,,,far]=table();
  const armor=card('藤甲');
  far.fortress=[card('闪')];
  far.delays=[card('围城')];
  far.cargo=[card('闪')];
  assert.equal(g.swimReach(p,far),false);
  far.gear=[armor];
  const slash=card('攻');
  p.hand=[slash];
  assert.ok(g.plan(p,slash).targets.includes(far));
  assert.equal(g.plan(p,slash).blocked.get(far),'藤甲');
  g.concealed.set(armor,[far]);
  assert.equal(g.plan(p,slash).blocked,undefined);
  run(g,g.play(p,slash,[far]));
  assert.equal(far.hp,4);
  assert.ok(g.isHidden(armor,p));
  assert.ok(!g.log.some(e=>e.text.includes('藤甲')));
});

test('借刀杀人按持刀者的游泳判断距离，不绕过藏孤和寂静',()=>{
  const [g,p,q,,far]=table();
  p.gear=[card('青釭剑')];
  far.gear=[card('八卦阵')];
  assert.ok(g.plan(q,card('借势')).victims.get(p).includes(far));
  g.guard={owner:q,target:far};
  assert.ok(!g.plan(p,card('攻')).targets.includes(far));
  g.guard=null;
  g.silence={owner:q,group:[p,q]};
  assert.ok(!g.plan(p,card('断粮')).targets.includes(far));
});

test('硬汉每名女性正式阵亡时各触发一次，增加上限并回复，不影响体力流失',()=>{
  const [g,p,q,r,s,t]=table();
  q.gender=r.gender='女';
  run(g,g.die(s,null));
  assert.equal(p.toughCount,0);
  run(g,g.die(q,null));
  run(g,g.die(q,null));
  assert.equal(p.toughCount,1);
  assert.deepEqual([p.hp,p.max],[6,6]);
  run(g,g.die(r,null));
  assert.deepEqual([p.hp,p.max,p.toughCount],[7,7,2]);
  run(g,g.damage(t,p,1));
  assert.equal(t.hp,1);
  run(g,g.damage(p,t,1));
  assert.equal(p.hp,4);
  run(g,g.loseHp(p,1,'毒'));
  assert.equal(p.hp,3);
  assert.equal(table()[1].toughCount,0);
});

test('女性被桃或永生救回均不触发硬汉，后续阵亡才触发',()=>{
  const [g,p,q,r]=table();
  q.gender='女';
  q.hp=1;
  q.hand=[card('药')];
  run(g,g.damage(q,p,1),req=>req.options[0]);
  assert.equal(q.hp,1);
  assert.equal(p.toughCount,0);
  r.skills=['永生'];
  run(g,g.damage(q,p,1),req=>req.options[0]);
  assert.equal(q.hp,q.max);
  assert.equal(p.toughCount,0);
  run(g,g.damage(q,p,q.hp));
  assert.equal(q.alive,false);
  assert.equal(p.toughCount,1);
});

test('硬汉自伤时两端独立加成，连环传导不重复计算来源加成',()=>{
  const [g,p,q,r,s]=table();
  q.gender='女';
  run(g,g.die(q,null));
  p.linked=r.linked=s.linked=true;
  run(g,g.damage(r,p,1,'火'));
  assert.equal(r.hp,2);
  assert.equal(s.hp,2);
  assert.equal(p.hp,3);
  p.hp=p.max;
  run(g,g.damage(p,p,1));
  assert.equal(p.hp,3);
});

test('硬汉受伤加成受白银狮子和坦克约束，结算后层数保留',()=>{
  const [g,p,q,,far]=table();
  q.gender='女';
  run(g,g.die(q,null));
  p.gear=[card('白银狮子')];
  run(g,g.damage(p,null,1,'雷'));
  assert.equal(p.hp,5);
  p.gear=[];
  far.skills=['坦克'];
  run(g,g.damage(p,far,1));
  assert.equal(p.hp,4);
  assert.equal(p.toughCount,1);
  run(g,g.damage(p,null,1));
  assert.equal(p.hp,2);
});

test('硬汉残血时每次只回一点，上限和回复完成后再叠加伤害',()=>{
  const [g,p,q]=table();
  p.hp=1;
  q.gender='女';
  const death=g.die(q,null);
  let step=death.next();
  while (!step.done && step.value.cue?.kind!=='recover') step=death.next();
  assert.ok(!step.done);
  assert.deepEqual([p.hp,p.max,p.toughCount],[2,6,0]);
  run(g,death);
  assert.equal(p.toughCount,1);
});
