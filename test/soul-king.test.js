'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,generals,skillOptions}=require('../src/js/game');

const general='布鲁克【灵魂之王】';
const card=(name='攻',suit='♥')=>({name,suit,rank:'7'});
function table(role='忠') {
  const g=new Game({general,role,random:()=>.42});
  for (const p of g.players) {
    p.hand=[];
    if (!p.id) continue;
    p.skills=[];
    p.tags=[];
    p.max=p.hp=4;
  }
  g.active=g.players[0];
  g.phase='出牌';
  g.pile=Array.from({length:30},()=>card());
  return [g,...g.players];
}
function run(stream,answer=()=>null) {
  let step=stream.next(),n=0;
  while (!step.done) {
    assert.ok(++n<300);
    step=stream.next(step.value.type==='event' ? null : answer(step.value));
  }
  return step.value;
}
const first=r=>r.options[0];

test('灵魂之王与鼻歌分列，黄泉首次濒死自动发动，只补到三张',()=>{
  assert.ok(generals.some(h=>h.name==='布鲁克' && h.skills.includes('乐师')));
  for (const role of ['忠','主']) {
    const [g,p,q]=table(role);
    assert.deepEqual([p.pack,p.alias,p.ability,p.skills,p.derived],['生命游行','灵魂之王','斩',['黄泉','魂汲'],['出窍']]);
    assert.deepEqual([p.hp,p.max],role==='主'?[4,5]:[3,4]);
    p.hand=[card(),card()];
    run(g.damage(p,q,p.hp),()=>assert.fail('黄泉无需确认'));
    assert.deepEqual([p.hp,p.max,p.hand.length,p.astral,p.used.has('黄泉')],[1,role==='主'?6:5,3,false,true]);
    assert.ok(p.skills.includes('出窍'));
    run(g.loseHp(p,1,'测试'));
    assert.equal(p.alive,false);
  }
  assert.deepEqual(generals.find(h=>h.name===general).skills,['黄泉','魂汲']);
});

test('黄泉在负体力只回一点，保留超过三张的手牌，再用桃自救获得魄',()=>{
  const [g,p]=table();
  p.hp=-1;
  p.hand=[card(),card(),card(),card(),card('药')];
  run(g.dying(p,null),r=>{
    assert.deepEqual([r.need,p.hp,p.max,p.hand.length,p.skills.includes('出窍')],['药',0,5,5,true]);
    return first(r);
  });
  assert.deepEqual([p.hp,p.hand.length,p.soulMarks,p.spirits],[1,4,1,0]);
});

test('魂汲只统计使用的红桃手牌，红桃当杀算使用，当闪打出不算，消极的灵独立',()=>{
  const [g,p,q]=table();
  p.spirits=1;
  p.hand=[card('药'),card('药'),card('药')];
  run(g.play(p,p.hand[0],[]));
  g.peachesChanged=true;
  run(g.reply(p,'闪','',q),first);
  run(g.play(p,p.hand[0],[q]));
  assert.deepEqual([p.soulMarks,p.spirits,p.hp,q.hp],[2,1,4,3]);
  assert.equal(g.log.filter(e=>e.text.includes('【魂汲】获得一枚“魄”')).length,2);
});

test('魂汲只计对杀使用的红桃手牌闪，人机优先使用红桃，木牛存牌与万箭打出不计',()=>{
  const [g,p,t]=table();
  g.active=t;
  const firstDodge=card('闪','♦'),heart=card('闪');
  p.hand=[firstDodge,heart];
  run(g.strike(t,p,'攻',1,card()),r=>bot(g,r));
  assert.deepEqual(p.hand,[firstDodge]);
  assert.equal(p.soulMarks,1);
  p.cargo=[card('闪')];
  run(g.strike(t,p,'雷攻',1,card('雷攻')),r=>r.options.at(-1));
  p.hand=[card('闪')];
  run(g.mass(t,'箭雨',[],[p]),first);
  assert.deepEqual([p.soulMarks,p.cargo.length,p.hand.length,p.hp],[1,0,0,3]);
});

test('魂汲判黑按来源加成后的数值失去体力，跳过幽灵、白银狮子和连环，触发屠宰',()=>{
  const [g,p,q,t]=table();
  q.skills=['幽灵'];
  q.gear=[card('白银狮子')];
  q.linked=t.linked=true;
  t.skills=['屠宰'];
  p.soulMarks=1;
  p.inspired=1;
  g.pile.push(card('闪','♣'));
  const dealt=run(g.damage(q,p,1,'火'),r=>bot(g,r));
  assert.equal(dealt,false);
  assert.deepEqual([p.hp,p.soulMarks,p.inspired,q.hp,q.spirits,t.hp,t.hand.length],[3,0,0,2,0,4,1]);
  assert.ok(q.linked && t.linked);
  assert.equal(g.hurtThisTurn.has(q),false);
});

test('放弃魂汲保留魄，判红消耗魄且伤害照常结算',()=>{
  const [g,p,q]=table();
  p.soulMarks=1;
  run(g.damage(q,p,1),r=>{
    assert.match(r.reason,/消耗一枚“魄”/);
    return null;
  });
  assert.equal(p.soulMarks,1);
  q.gear=[card('白银狮子')];
  run(g.damage(q,p,2),first);
  assert.deepEqual([p.hp,p.soulMarks,q.hp],[3,0,2]);
  assert.ok(g.log.some(e=>e.text.includes('【魂汲】，消耗一枚“魄”')));
});

test('出窍先指定后改标记，首张黑杀正常命中，之后红杀消耗次数但取消目标',()=>{
  const [g,p,q]=table();
  g.gainSkill(p,'出窍');
  p.hand=[card('攻','♠'),card()];
  run(g.play(p,p.hand[0],[q]));
  assert.deepEqual([q.hp,p.astral],[3,true]);
  g.attacks=0;
  assert.ok(g.plan(p,p.hand[0]).targets.includes(q));
  run(g.play(p,p.hand[0],[q]));
  assert.deepEqual([q.hp,p.astral,g.attacks,p.hand.length,g.discard.length],[3,false,1,0,2]);
});

test('出窍挡住对方手牌和群体牌、手牌救援和借刀出杀，存牌和技能仍可生效',()=>{
  const [g,p,q,t]=table();
  g.gainSkill(p,'出窍');
  p.astral=true;
  g.active=q;
  q.hand=[card('攻'),card('药'),card('伏兵')];
  assert.ok(!g.plan(q,q.hand[0]).targets.includes(p));
  assert.throws(()=>run(g.play(q,q.hand[0],[p])),/不能指定/);
  assert.equal(g.canRescue(q,q.hand[1],p),false);
  assert.equal(run(g.forcedStrike(q,p,'借刀'),first),null);
  run(g.play(q,q.hand[2],[]));
  assert.deepEqual([p.hp,t.hp],[3,3]);
  q.cargo=[card('药'),card()];
  assert.ok(g.canRescue(q,q.cargo[0],p));
  assert.ok(g.plan(q,q.cargo[1]).targets.includes(p));
  run(g.play(q,q.cargo[1],[p]));
  assert.equal(p.hp,2);
  q.skills=['服毒'];
  q.hand=[card('毒','♣')];
  assert.ok(g.plan(q,q.hand[0]).targets.includes(p));
  run(g.play(q,q.hand[0],[p]));
  assert.equal(p.hp,3);
});

test('出窍响应、重铸和存牌分开判定，红色手牌自用仍然生效',()=>{
  const [g,p,q]=table();
  g.gainSkill(p,'出窍');
  p.hand=[card('攻','♣'),card('闪'),card('连营','♣'),card('药')];
  run(g.reply(p,'攻','决斗',q),first);
  assert.ok(p.astral);
  p.cargo=[card('闪')];
  run(g.reply(p,'闪','',q),r=>r.options.at(-1));
  assert.ok(p.astral);
  run(g.reply(p,'闪','',q),first);
  assert.ok(!p.astral);
  run(g.play(p,p.hand[0],[]));
  assert.ok(!p.astral);
  p.cargo=[card('攻','♠')];
  run(g.play(p,p.cargo[0],[q]));
  assert.ok(p.astral);
  run(g.play(p,p.hand[0],[]));
  assert.deepEqual([p.hp,p.astral,p.soulMarks],[4,false,1]);
});

test('出窍时群体锦囊只保留自身，铁索连环取消其他目标但不变成重铸',()=>{
  const [g,p,q]=table();
  g.gainSkill(p,'出窍');
  p.astral=true;
  p.hand=[card('连营','♠'),card('休整')];
  q.hp=2;
  run(g.play(p,p.hand[0],[q]));
  assert.deepEqual([q.linked,p.hand.length,p.astral],[false,1,true]);
  run(g.play(p,p.hand[0],[]));
  assert.deepEqual([q.hp,p.hp,p.astral],[2,4,false]);
});

test('黄泉兼具限定技与锁定技，坦克压制期间不能触发，获救后仍可发动',()=>{
  const [g,p,,bege]=table();
  bege.skills=['坦克'];
  p.hand=[card('药')];
  run(g.damage(p,bege,3),first);
  assert.deepEqual([p.hp,p.max,p.used.has('黄泉'),p.soulMarks],[1,4,false,0]);
  run(g.loseHp(p,1,'测试'));
  assert.deepEqual([p.hp,p.max,p.used.has('黄泉')],[1,5,true]);
});

test('出窍时用红桃救别人先取消目标并解除出窍，第二张桃才能救回，两张都获得魄',()=>{
  const [g,p,q]=table();
  g.gainSkill(p,'出窍');
  p.astral=true;
  p.hand=[card('药'),card('药')];
  q.hp=0;
  run(g.dying(q,null),first);
  assert.deepEqual([q.hp,p.astral,p.soulMarks,p.hand.length,g.discard.length],[1,false,2,0,2]);
});

test('人机出窍时优先对自己用红色桃，避免把手牌杀浪费在取消的目标上',()=>{
  const [g,p,q]=table('主');
  g.gainSkill(p,'出窍');
  p.astral=true;
  q.support=-4;
  p.hand=[card('攻','♣')];
  assert.equal(bot(g,{type:'play',p}),null);
  const peach=card('药');
  p.hand.push(peach);
  assert.deepEqual(bot(g,{type:'play',p}),{card:peach,targets:[]});
});

test('魂汲判黑选择回复时仍造成正常伤害，白银狮子与传导生效',()=>{
  const [g,p,q,t]=table();
  q.gear=[card('白银狮子')];
  q.linked=t.linked=true;
  p.soulMarks=1;
  g.pile.push(card('闪','♠'));
  const prompts=[];
  run(g.damage(q,p,2,'火'),r=>{
    prompts.push(r.options);
    return first(r);
  });
  assert.deepEqual(prompts,[['发动'],skillOptions.魂汲]);
  assert.deepEqual([p.hp,p.soulMarks,q.hp,t.hp],[4,0,3,3]);
  assert.ok(g.hurtThisTurn.has(q));
});

test('魂汲红桃无懈、借刀出杀算使用，决斗打出、重铸、存牌和方块桃不产生魄',()=>{
  const [g,p,q]=table();
  p.hand=[card('驳令'),card(),card(),card('连营'),card('药','♦')];
  run(g.reply(p,'驳令','',q),first);
  run(g.reply(p,'攻','决斗',q),first);
  assert.equal(p.soulMarks,1);
  run(g.forcedStrike(p,q,'借刀'),r=>r.type==='reply'?first(r):null);
  assert.equal(p.soulMarks,2);
  run(g.play(p,p.hand[0],[]));
  run(g.play(p,p.hand[0],[]));
  p.cargo=[card('整军')];
  run(g.play(p,p.cargo[0],[]));
  assert.equal(p.soulMarks,2);
});

test('出窍人机先用红色锦囊再用黑杀，避免先喝黑酒或装备黑牌锁住输出',()=>{
  const [g,p,t]=table('主');
  g.gainSkill(p,'出窍');
  t.support=-4;
  const weapon=card('青釭剑','♠'),wine=card('酒','♣'),slash=card('攻','♣'),delay=card('围城');
  p.hand=[weapon,wine,slash,delay];
  for (const expected of [delay,slash,weapon]) {
    const play=bot(g,{type:'play',p});
    assert.equal(play.card,expected);
    run(g.play(p,play.card,play.targets,play.mode));
  }
  assert.equal(t.hp,3);
  assert.ok(p.astral);
  assert.deepEqual(p.hand,[wine]);
});

test('出窍人机无需进攻时保留保护，有合法黑杀时先用红装备再进攻',()=>{
  const [g,p,t]=table('主');
  g.gainSkill(p,'出窍');
  t.support=-4;
  p.astral=true;
  p.hp=2;
  const bow=card('麒麟弓'),slash=card('攻','♣');
  p.hand=[bow];
  assert.equal(bot(g,{type:'play',p}),null);
  p.hand.push(slash);
  for (const expected of [bow,slash]) {
    const play=bot(g,{type:'play',p});
    assert.equal(play.card,expected);
    run(g.play(p,play.card,play.targets,play.mode));
  }
  assert.equal(t.hp,3);
  assert.ok(p.astral);
});

test('出窍人机优先用黑色牌响应，救船长时有足够的桃才先解除出窍',()=>{
  const [g,p,t]=table();
  g.gainSkill(p,'出窍');
  g.active=t;
  p.hand=[card(),card('攻','♠')];
  run(g.reply(p,'攻','决斗',t),r=>bot(g,r));
  assert.equal(p.astral,true);
  g.lord.hp=0;
  p.hand=[card('药')];
  assert.equal(bot(g,{type:'reply',p,other:g.lord,options:p.hand,need:'药',rescue:true}),null);
  p.hand.push(card('药'));
  run(g.dying(g.lord,t),r=>bot(g,r));
  assert.equal(g.lord.hp,1);
  assert.equal(p.astral,false);
  assert.equal(p.hand.length,0);
});

test('出窍人机能预判红色武器解锁远处目标，未解除前不向他人浪费手牌',()=>{
  const [g,p,,enemy]=table('主');
  g.gainSkill(p,'出窍');
  p.astral=true;
  p.hp=2;
  for (const t of g.players.slice(1)) t.support=t===enemy ? -3 : 3;
  const bow=card('麒麟弓'),slash=card('攻','♠');
  p.hand=[slash,bow];
  assert.ok(!g.inAttackRange(p,enemy));
  const equip=bot(g,{type:'play',p});
  assert.equal(equip.card,bow);
  run(g.play(p,equip.card,equip.targets));
  assert.equal(p.astral,false);
  const attack=bot(g,{type:'play',p});
  assert.equal(attack.card,slash);
  assert.deepEqual(attack.targets,[enemy]);
});
