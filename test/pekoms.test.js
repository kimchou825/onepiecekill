'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,validTargets}=require('../src/js/game');
const {haki,previewPacks}=require('../src/js/hero-profiles');

const name='贝克慕斯【月狮】';
const card=(name,suit='♣')=>({name,suit,rank:'7'});
function setup(role='忠') {
  const g=new Game({general:name,role,random:()=>.42});
  for (const t of g.players) {
    t.hand=[];
    if (!t.id) continue;
    t.hp=t.max=4;
    t.armor=0;
    t.skills=[];
  }
  g.active=g.players[0];
  g.phase='出牌';
  return [g,...g.players];
}
function run(gen,answer=()=>null) {
  let step=gen.next();
  while (!step.done) step=gen.next(answer(step.value));
  return step.value;
}

test('贝克慕斯沿用预告资料，判黑后与加洛特共用月狮规则，疲劳不移除仁义和龟龟',()=>{
  const [g,p,q]=setup('主');
  assert.deepEqual([p.pack,p.alias,p.gender,p.faction,p.rarity,p.ability,p.hp,p.max],['生命游行','神秘慕斯','男','贼','稀有','打',4,4]);
  assert.deepEqual(p.tags,['毛皮族','能力者']);
  assert.equal(haki[name],'见武');
  assert.ok(!previewPacks.some(pack=>pack.heroes.some(h=>h.name===name)));
  assert.deepEqual(p.skills,['仁义','龟龟','月狮']);
  g.pile=[card('炎攻'),card('刺攻'),card('闪'),card('攻'),card('雷攻'),card('闪')];
  run(g.offerSulong(p),r=>r.suggested);
  assert.deepEqual([p.hp,p.max,p.skills],[5,5,['仁义','龟龟','月神','月力']]);
  p.fatigue=2;
  let slashes=0;
  run(g.activate(p,'月神',p),r=>{
    if (r.type==='multi') {
      assert.equal(r.count,1);
      slashes++;
      return [q];
    }
  });
  assert.deepEqual([slashes,q.hp,p.fatigue,p.hp,p.faceDown,p.skills],[2,2,3,4,true,['仁义','龟龟']]);
});

test('仁义禁止成为借刀的持刀者，仍可成为后续杀的目标',()=>{
  const [g,p,q,r]=setup();
  g.active=q;
  p.gear=[card('青龙偃月刀')];
  r.gear=[card('麒麟弓')];
  q.hand=[card('借势')];
  const plan=g.plan(q,q.hand[0]);
  assert.ok(!plan.targets.includes(p));
  assert.throws(()=>g.play(q,q.hand[0],[p,r]).next(),/不能指定/);
  assert.ok(validTargets(plan,[r,p]));
  r.hand=[card('攻')];
  run(g.play(q,q.hand[0],[r,p]),req=>req.type==='reply' ? req.options[0] : null);
  assert.equal(p.hp,2);
});

for (const key of ['箭雨','伏兵']) test('仁义可取消一名'+key+'目标，取消后再判断反射、响应与伤害',()=>{
  const [g,p,q,r,...others]=setup();
  for (const t of others) t.gear=[card('藤甲')];
  q.hand=[card('闪'),card('攻')];
  r.skills=['反射','镜世'];
  p.hand=[card(key)];
  let picks=0;
  run(g.play(p,p.hand[0],[]),req=>{
    assert.notEqual(req.title,'反射');
    assert.notEqual(req.type,'reply');
    if (req.title==='仁义') {
      assert.equal(req.optional,true);
      assert.deepEqual(req.options,[q,r]);
      picks++;
      return q;
    }
    if (req.cue?.kind==='use') assert.deepEqual(req.cue.targets,[r.id]);
  });
  assert.deepEqual([picks,q.hp,r.hp,q.hand.length,g.discard.length],[1,4,3,2,1]);
});

test('仁义可以放弃，不能取消其他角色的群攻，不能干预五谷丰登',()=>{
  const [g,p,q]=setup();
  let asks=0;
  for (const [actor,key] of [[p,'箭雨'],[q,'伏兵'],[p,'分粮']]) {
    g.active=actor;
    actor.hand=[card(key)];
    run(g.play(actor,actor.hand[0],[]),r=>{
      if (r.title==='仁义') asks++;
      return null;
    });
  }
  assert.deepEqual([asks,p.hp,q.hp],[1,2,3]);
});

test('龟龟每回合免疫一次，雷、火、黑枪和电气共用次数，免疫不传导',()=>{
  for (const [nature,skill] of [['雷'],['火'],['普通','黑枪'],['普通','电气']]) {
    const [g,p,q,r]=setup();
    assert.deepEqual([p.hp,p.max],[3,3]);
    p.linked=r.linked=true;
    if (skill) q.skills=[skill];
    run(g.damage(p,q,3,nature,{slash:skill ? '攻' : null,ignore:true}));
    assert.deepEqual([p.hp,r.hp,p.linked,r.linked],[3,4,true,true]);
    run(g.damage(p,null,2,'火'));
    assert.deepEqual([p.hp,r.hp,p.linked,r.linked],[2,3,false,false]);
  }
});

test('龟龟两项独立计次，每名角色的回合刷新，体力流失和一点普通伤害均不消耗次数',()=>{
  const [g,p,q,r]=setup();
  p.hp=p.max=15;
  run(g.loseHp(p,1,'毒'));
  run(g.damage(p,q,1));
  run(g.damage(p,q,2));
  run(g.damage(p,r,3,'雷'));
  assert.equal(p.hp,12);
  run(g.damage(p,r,2,'火'));
  run(g.damage(p,q,2));
  assert.equal(p.hp,8);
  g.active=q;
  g.resetTurn();
  run(g.damage(p,null,3,'雷'));
  run(g.damage(p,q,1,'火'));
  run(g.damage(p,r,3));
  assert.equal(p.hp,5);
});

test('人机在龟龟免疫耗尽后会用雷杀攻击贝克慕斯',()=>{
  const [g,p,q]=setup('主');
  g.active=q;
  q.role='反';
  for (const t of g.players.slice(2)) t.alive=false;
  q.hand=[card('雷攻')];
  assert.ok(!bot(g,{type:'play',p:q}));
  run(g.damage(p,null,1,'火'));
  assert.deepEqual(bot(g,{type:'play',p:q}).targets,[p]);
});

test('龟龟只对超过一点的普通伤害减一，计入增伤后计算',()=>{
  for (const [n,bonus,loss] of [[1,0,1],[2,0,1],[3,0,2],[1,1,1]]) {
    const [g,p,q]=setup();
    q.skills=['铁拳'];
    run(g.damage(p,q,n,'普通',{slash:bonus ? '攻' : null}));
    assert.equal(p.hp,3-loss);
  }
});

test('坦克令龟龟在远距离伤害内失效，暗水能封锁能力者贝克慕斯',()=>{
  const [g,p,q,r]=setup();
  p.hp=p.max=4;
  r.skills=['坦克'];
  run(g.damage(p,r,2,'火'));
  assert.equal(p.hp,2);
  run(g.damage(p,q,1,'火'));
  assert.equal(p.hp,2);
  q.skills=['暗水'];
  g.active=q;
  q.hand=[card('雷攻')];
  run(g.play(q,q.hand[0],[p]));
  assert.deepEqual([p.hp,p.skills],[1,[]]);
});

test('人机仁义保护残血船长，月神普通杀能打橡胶，雷杀可避开雷伤免疫者',()=>{
  const [g,p]=setup();
  const ally=g.lord;
  ally.hp=1;
  p.hand=[card('箭雨')];
  const action=bot(g,{p,type:'play'});
  assert.equal(action.card,p.hand[0]);
  run(g.play(p,action.card,action.targets),req=>bot(g,req));
  assert.equal(ally.hp,1);
  const [a,b]=g.players.filter(t=>t!==p && t!==ally);
  a.skills=['橡胶']; a.support=-5; b.support=-2;
  p.skills=['月神','月力'];
  g.pile=['闪','闪','闪','雷攻','攻'].map(n=>card(n));
  const picks=[];
  run(g.activate(p,'月神',p),req=>{
    if (req.type==='multi') picks.push(req.suggested[0]);
    return bot(g,req);
  });
  assert.deepEqual(picks.map(t=>t.id),[a.id,b.id]);
});
