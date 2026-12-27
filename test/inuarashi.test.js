'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,skills}=require('../src/js/game');
const {haki,previewPacks}=require('../src/js/hero-profiles');

const name='犬岚【月狮】';
const card=(name='闪',suit='♠')=>({name,suit,rank:'7'});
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
  g.pile=Array.from({length:20},()=>card());
  return [g,...g.players];
}
function run(gen,answer=()=>null) {
  let step=gen.next();
  while (!step.done) step=gen.next(answer(step.value));
  return step.value;
}
const pay=r=>r.title==='犬斩' ? r.options.slice(0,2) : null;
const noOffer=r=>{assert.notEqual(r.title,'犬斩');};

test('犬岚沿用预告资料，月狮是可选觉醒技，判红可重试，判黑只变身一次',()=>{
  const [g,p]=setup();
  assert.deepEqual([p.pack,p.alias,p.gender,p.faction,p.rarity,p.ability,p.hp,p.max],['生命游行','白昼之王','男','民','史诗','斩',4,4]);
  assert.deepEqual(p.tags,['佐乌','毛茸茸公国','赤鞘九侠','毛皮族']);
  assert.equal(haki[name],'见武');
  assert.ok(!previewPacks.some(pack=>pack.heroes.some(h=>h.name===name)));
  assert.deepEqual(p.derived,['月神','月力']);
  assert.match(skills.月狮,/^觉醒技，回合开始时，你可以/);
  assert.match(skills.月力,/失去一点体力和一点体力上限并翻面，然后失去所有包含“月”字的技能/);
  assert.match(skills.犬斩,/此雷【杀】无视目标的防具/);
  run(g.offerSulong(p));
  assert.equal(g.pile.length,20);
  g.pile.push(card('闪','♥'));
  run(g.offerSulong(p),r=>r.suggested);
  assert.deepEqual(p.skills,['犬斩','月狮']);
  run(g.offerSulong(p),r=>r.suggested);
  assert.deepEqual([p.hp,p.max,p.skills],[5,5,['犬斩','月神','月力']]);
  p.fatigue=2;
  run(g.activate(p,'月神',p));
  assert.deepEqual([p.hp,p.max,p.faceDown,p.skills],[4,4,true,['犬斩']]);
});

test('犬岚三疲先流失体力，船医可阻止流失但不阻止降上限、翻面和失去技能',()=>{
  for (const prevent of [false,true]) {
    const [g,p]=setup();
    run(g.offerSulong(p),r=>r.suggested);
    const [doctor,law]=g.players.filter(t=>t!==p && t!==g.lord);
    doctor.skills=['船医'];
    doctor.hand=[card()];
    law.skills=['屠宰'];
    g.lord.skills=['愚君'];
    g.lord.hand=[card()];
    p.hp=2;
    p.armor=1;
    p.fatigue=2;
    let offered=false;
    run(g.activate(p,'月神',p),r=>{
      if (r.title==='船医' && prevent) return r.options.includes('发动') ? '发动' : r.options[0];
      if (r.title==='愚君') offered=true;
      return null;
    });
    assert.deepEqual([p.hp,p.max,p.armor,p.faceDown,p.skills],[prevent?2:1,4,1,true,['犬斩']]);
    assert.deepEqual([offered,law.hand.length],[!prevent,prevent?0:1]);
  }
});

test('三疲时若濒死，先求救，救回才继续降上限、翻面和移除月字技能',()=>{
  for (const rescued of [true,false]) {
    const [g,p]=setup();
    run(g.offerSulong(p),r=>r.suggested);
    p.hp=1;
    if (rescued) p.hand=[card('药')];
    p.fatigue=2;
    run(g.activate(p,'月神',p),r=>bot(g,r));
    assert.equal(p.alive,rescued);
    if (rescued) assert.deepEqual([p.hp,p.max,p.faceDown,p.skills],[1,4,true,['犬斩']]);
    else assert.deepEqual([p.max,p.faceDown],[5,false]);
  }
});

test('犬岚担任船长时五点体力开局，月狮觉醒后提升至六点',()=>{
  const [g,p]=setup('主');
  assert.deepEqual([p.baseHp,p.hp,p.max],[4,5,5]);
  run(g.offerSulong(p),r=>r.suggested);
  assert.deepEqual([p.hp,p.max],[6,6]);
});

test('只有犬斩的雷杀无视八卦阵，不影响其他雷杀或打出手牌闪',()=>{
  const [g,p,q]=setup();
  p.hand=[card(),card()];
  q.gear=[card('八卦阵')];
  run(g.damage(q,p),r=>{
    assert.notEqual(r.title,'八卦阵');
    return pay(r);
  });
  assert.deepEqual([q.hp,g.attacks],[2,1]);
  let asked=false;
  g.pile.push(card('闪','♥'));
  run(g.attackTargets(p,[q],'雷攻',1,card('雷攻')),r=>{
    if (r.title==='八卦阵') {
      asked=true;
      return '发动';
    }
  });
  assert.deepEqual([asked,q.hp],[true,2]);
});

test('犬斩无视白银狮子，但不穿透护甲或龟龟的属性免疫',()=>{
  for (const [armor,shell,hp,left] of [[0,false,2,0],[1,false,3,0],[1,true,4,1]]) {
    const [g,p,q]=setup();
    p.hand=[card(),card()];
    g.addWine(p);
    q.gear=[card('白银狮子')];
    q.armor=armor;
    if (shell) q.skills=['龟龟'];
    run(g.offerCanineSlash(p,q),pay);
    assert.deepEqual([q.hp,q.armor,g.attacks],[hp,left,1]);
  }
});

test('普通杀命中且用完次数时不询问，诸葛连弩允许追击，犬斩仍只能发动一次',()=>{
  for (const crossbow of [false,true]) {
    const [g,p,q]=setup();
    if (crossbow) p.gear=[card('诸葛连弩')];
    const slash=card('攻');
    p.hand=[slash,card(),card(),card(),card()];
    let asked=0;
    run(g.play(p,slash,[q]),r=>{
      if (r.title==='犬斩') asked++;
      return pay(r);
    });
    assert.deepEqual([asked,p.hand.length,g.attacks,q.hp],crossbow?[1,2,2,2]:[0,4,1,3]);
    assert.equal(p.canineSlashUsed,crossbow);
    if (crossbow) {
      g.extraPlay=true;
      g.attacks=0;
      run(g.damage(q,p),noOffer);
    }
  }
});

test('犬斩不限伤害来源，弃手牌或装备，按发动前的攻击范围追击，传导雷伤并占出杀次数',()=>{
  const [g,p,q,t]=setup();
  const weapon=card('麒麟弓'),cost=card('闪'),slash=card('攻');
  p.gear=[weapon];
  p.hand=[cost,slash];
  q.linked=t.linked=true;
  run(g.damage(t,p,1,'普通',{trick:true}),r=>{
    if (r.title==='犬斩') {
      assert.deepEqual([r.type,r.optional,r.min,r.count],['multi',true,2,2]);
      assert.deepEqual(r.options,[cost,slash,weapon]);
      return [cost,weapon];
    }
  });
  assert.ok(!g.inAttackRange(p,t));
  assert.deepEqual([q.hp,t.hp,g.attacks,q.linked,t.linked],[3,2,1,false,false]);
  assert.ok(g.plan(p,slash).reason);
  assert.ok(g.discard.includes(cost) && g.discard.includes(weapon));
  assert.ok(!g.discard.some(c=>c.name==='雷攻'));
});

test('犬斩放弃不扣次数，被闪避仍计次，回合外发动不占用他人次数',()=>{
  const [g,p,q,r]=setup();
  g.active=r;
  g.attacks=1;
  p.hand=[card(),card(),card(),card()];
  q.hand=[card()];
  let asked=0;
  run(g.damage(q,p),req=>{if (req.title==='犬斩') asked++;});
  assert.deepEqual([asked,p.hand.length,p.canineSlashUsed],[1,4,false]);
  run(g.damage(q,p),req=>req.type==='reply'?req.options[0]:pay(req));
  assert.deepEqual([q.hp,q.hand.length,p.hand.length,p.canineSlashUsed,g.attacks],[2,0,2,true,1]);
  run(g.damage(q,p),noOffer);
  g.active=q;
  g.resetTurn();
  run(g.damage(g.players[7],p),pay);
  assert.deepEqual([p.hand.length,g.attacks],[0,0]);
});

test('月神忽略距离和次数，犬斩只追击范围内的目标且消耗正常出杀次数',()=>{
  const [g,p,q,far]=setup();
  run(g.offerSulong(p),r=>r.suggested);
  p.hand=[card(),card()];
  g.pile.push(card('攻'),card('雷攻'));
  const targets=[far,q];
  run(g.activate(p,'月神',p),r=>{
    if (r.title==='月神') return [targets.shift()];
    if (r.title==='犬斩') assert.equal(targets.length,0);
    return pay(r);
  });
  assert.deepEqual([far.hp,q.hp,g.attacks,p.fatigue],[3,2,1,1]);
});

test('犬斩不因体力流失、免疫、阵亡、攻击自身或牌数不足而触发，护甲抵消体力损失仍算伤害',()=>{
  const [g,p,q]=setup();
  p.hand=[card()];
  p.delays=[card('围城')];
  run(g.damage(q,p),noOffer);
  p.hand.push(card());
  run(g.loseHp(q,1,'测试'),noOffer);
  run(g.damage(p,p),noOffer);
  q.skills=['橡胶'];
  run(g.damage(q,p,1,'雷'),noOffer);
  run(g.damage(q,p,2),noOffer);
  assert.ok(!q.alive);
  p.hand=[card(),card()]; // 排除击杀反贼的三张奖励牌。
  const t=g.players[7];
  t.armor=1;
  run(g.damage(t,p),pay);
  assert.deepEqual([t.armor,t.hp,p.hand.length],[0,3,0]);
});

test('犬斩弃毒导致自己阵亡时不再出杀',()=>{
  const [g,p,q]=setup();
  p.hp=1;
  p.hand=[card('毒'),card()];
  run(g.damage(q,p),pay);
  assert.deepEqual([p.alive,q.hp,g.attacks],[false,3,0]);
});

test('人机用低价值牌追击敌方，不追击友方或免疫雷伤的角色',()=>{
  for (const mode of ['敌方','友方','免疫']) {
    const [g,p,q]=setup('反');
    q.support=mode==='友方'?-4:4;
    if (mode==='免疫') q.skills=['橡胶'];
    p.hand=[card('攻'),card('拆营'),card('药')];
    run(g.damage(q,p),r=>bot(g,r));
    assert.equal(p.canineSlashUsed,mode==='敌方');
    assert.ok(p.hand.some(c=>c.name==='药'));
  }
});
