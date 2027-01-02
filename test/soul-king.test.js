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

test('灵魂之王与鼻歌分列，黄泉死亡时先加上限，再复原、回满并额外摸三张',()=>{
  assert.ok(generals.some(h=>h.name==='布鲁克' && h.skills.includes('乐师')));
  for (const role of ['忠','主']) {
    const [g,p,q]=table(role);
    assert.deepEqual([p.pack,p.alias,p.ability,p.skills,p.derived],['生命游行','灵魂之王','斩',['黄泉','魂汲'],['出窍']]);
    assert.deepEqual([p.hp,p.max],role==='主'?[5,5]:[4,4]);
    const max=p.max+1,delay=card('断粮');
    p.delays=[delay];
    p.linked=p.faceDown=true;
    p.hand=[card(),card()];
    run(g.damage(p,q,p.hp+2),()=>assert.fail('黄泉无需确认'));
    assert.deepEqual([p.hp,p.max,p.hand.length,p.astral,p.used.has('黄泉')],[max,max,5,0,true]);
    assert.ok(p.skills.includes('出窍'));
    assert.ok(!p.linked && !p.faceDown && !p.delays.length && g.discard.includes(delay));
    assert.deepEqual([p.alive,p.deathOrder,p.killedBy,g.winner],[true,undefined,undefined,null]);
    run(g.loseHp(p,p.hp,'测试'));
    assert.equal(p.alive,false);
  }
  assert.deepEqual(generals.find(h=>h.name===general).skills,['黄泉','魂汲']);
});

test('求救成功不消耗黄泉，红桃自救仍获得魄',()=>{
  const [g,p]=table();
  p.hp=0;
  p.hand=[card('药')];
  run(g.dying(p,null),first);
  assert.deepEqual([p.hp,p.max,p.hand.length,p.soulMarks],[1,4,0,1]);
  assert.ok(!p.used.has('黄泉') && !p.skills.includes('出窍'));
});

test('死亡前优先询问永生，获救后保留黄泉，满体力直接死亡时仍可复活',()=>{
  const [g,p,law]=table();
  law.skills=['永生'];
  p.hp=-1;
  run(g.dying(p,null),r=>{
    assert.equal(r.title,'永生');
    return '发动';
  });
  assert.deepEqual([p.hp,p.max,p.hand.length],[4,4,3]);
  assert.ok(law.skills.includes('屠心') && !p.used.has('黄泉') && !p.skills.includes('出窍'));
  run(g.die(p,null));
  assert.deepEqual([p.hp,p.max,p.hand.length],[5,5,6]);
  assert.ok(p.alive && p.used.has('黄泉') && p.skills.includes('出窍'));
});

test('黄泉先加上限再复原，摸牌时已回满，摸完才获得出窍',()=>{
  const [g,p]=table();
  p.hp=0;
  p.faceDown=true;
  const death=g.die(p,null);
  const snapshot=()=>[p.max,p.faceDown,p.hp,p.hand.length,p.skills.includes('出窍')];
  const states=[];
  for (const event of death) {
    assert.equal(event.type,'event');
    states.push(snapshot());
  }
  assert.deepEqual(states,[
    [5,true,0,0,false],
    [5,false,0,0,false],
    [5,false,5,0,false],
    [5,false,5,3,false],
    [5,false,5,3,true]
  ]);
});

test('魂汲使用或打出红色手牌都获得魄，消极的灵独立',()=>{
  const [g,p,q]=table();
  p.hp=3;
  p.spirits=1;
  p.hand=[card('药'),card('药'),card('药')];
  run(g.play(p,p.hand[0],[]));
  g.peachesChanged=true;
  run(g.reply(p,'闪','',q),first);
  run(g.play(p,p.hand[0],[q]));
  assert.deepEqual([p.soulMarks,p.spirits,p.hp,q.hp],[3,1,4,3]);
  assert.equal(g.log.filter(e=>e.text.includes('【魂汲】获得一枚“魄”')).length,3);
});

test('魂汲对杀使用和万箭打出的红色手牌闪都计入，木牛存牌不计',()=>{
  const [g,p,t]=table();
  g.active=t;
  const firstDodge=card('闪','♦'),heart=card('闪');
  p.hand=[firstDodge,heart];
  run(g.strike(t,p,'攻',1,card()),r=>bot(g,r));
  assert.deepEqual(p.hand,[heart]);
  assert.equal(p.soulMarks,1);
  p.cargo=[card('闪')];
  run(g.strike(t,p,'雷攻',1,card('雷攻')),r=>r.options.at(-1));
  p.hand=[card('闪')];
  run(g.mass(t,'箭雨',[],[p]),first);
  assert.deepEqual([p.soulMarks,p.cargo.length,p.hand.length,p.hp],[2,0,0,4]);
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
  assert.deepEqual([p.hp,p.soulMarks,p.inspired,q.hp,q.spirits,t.hp,t.hand.length],[4,0,0,2,0,4,1]);
  assert.ok(q.linked && t.linked);
  assert.equal(g.hurtThisTurn.has(q),false);
});

test('放弃魂汲或判红保留魄且伤害照常结算',()=>{
  const [g,p,q]=table();
  p.soulMarks=1;
  run(g.damage(q,p,1),r=>{
    assert.match(r.reason,/消耗一枚“魄”/);
    return null;
  });
  assert.equal(p.soulMarks,1);
  q.gear=[card('白银狮子')];
  run(g.damage(q,p,2),first);
  assert.deepEqual([p.hp,p.soulMarks,q.hp],[4,1,2]);
  assert.ok(!g.log.some(e=>e.text.includes('【魂汲】，消耗一枚“魄”')));
});

test('出窍时黑杀和红杀均正常命中',()=>{
  const [g,p,q]=table();
  g.gainSkill(p,'出窍');
  p.hand=[card('攻','♠'),card()];
  run(g.play(p,p.hand[0],[q]));
  assert.deepEqual([q.hp,p.astral],[3,1]);
  g.attacks=0;
  assert.ok(g.plan(p,p.hand[0]).targets.includes(q));
  run(g.play(p,p.hand[0],[q]));
  assert.deepEqual([q.hp,p.astral,g.attacks,p.hand.length,g.discard.length],[2,0,1,0,2]);
});

test('出窍可叠加和减到负数，只改变其他角色到自己的距离，最低为一',()=>{
  const [g,p,q,t]=table();
  g.gainSkill(p,'出窍');
  p.hand=['♣','♠','♥','♦','♦','♥'].map(s=>card('攻',s));
  for (const n of [1,2,1,0,-1,-2]) {
    run(g.reply(p,'攻','决斗',q),first);
    assert.deepEqual([p.astral,g.distance(t,p),g.distance(p,t)],[n,Math.max(1,2+n),2]);
    assert.equal(p.soulMarks,Math.max(0,4-p.hand.length));
  }
});

test('出窍不禁止群体牌、借刀、救援，存牌与手牌同样计算距离',()=>{
  const [g,p,q,t]=table();
  g.gainSkill(p,'出窍');
  p.astral=1;
  g.active=q;
  q.hand=[card('攻'),card('药'),card('伏兵')];
  q.cargo=[card('药'),card()];
  for (const [slash,peach] of [[q.hand[0],q.hand[1]],[q.cargo[1],q.cargo[0]]]) {
    assert.ok(!g.plan(q,slash).targets.includes(p));
    assert.ok(g.canRescue(q,peach,p));
  }
  run(g.play(q,q.hand[2],[]));
  assert.deepEqual([p.hp,t.hp],[3,3]);
  q.gear=[card('青釭剑')];
  assert.ok(g.plan(q,q.hand[0]).targets.includes(p));
  run(g.forcedStrike(q,p,'借刀'),first);
  assert.equal(p.hp,2);
});

test('出窍响应、重铸和存牌分开判定，红色手牌自用仍然生效',()=>{
  const [g,p,q]=table();
  g.gainSkill(p,'出窍');
  p.hp=3;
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
  assert.deepEqual([p.hp,p.astral,p.soulMarks],[4,0,2]);
});

test('出窍不影响群体锦囊和铁索目标',()=>{
  const [g,p,q]=table();
  g.gainSkill(p,'出窍');
  p.astral=1;
  p.hand=[card('连营','♠'),card('休整')];
  q.hp=2;
  run(g.play(p,p.hand[0],[q]));
  assert.deepEqual([q.linked,p.hand.length,p.astral],[true,1,2]);
  run(g.play(p,p.hand[0],[]));
  assert.deepEqual([q.hp,p.hp,p.astral],[3,4,1]);
});

test('黄泉兼具限定技与锁定技，坦克压制期间不能触发，获救后仍可发动',()=>{
  const [g,p,,bege]=table();
  bege.skills=['坦克'];
  p.hand=[card('药')];
  run(g.damage(p,bege,4),first);
  assert.deepEqual([p.hp,p.max,p.used.has('黄泉'),p.soulMarks],[1,4,false,0]);
  run(g.loseHp(p,1,'测试'));
  assert.deepEqual([p.hp,p.max,p.used.has('黄泉')],[5,5,true]);
});

test('出窍时用一张红桃即可救人并获得魄',()=>{
  const [g,p,q]=table();
  g.gainSkill(p,'出窍');
  p.astral=1;
  p.hand=[card('药'),card('药')];
  q.hp=0;
  run(g.dying(q,null),first);
  assert.deepEqual([q.hp,p.astral,p.soulMarks,p.hand.length,g.discard.length],[1,0,1,1,1]);
});

test('人机出窍时优先对自己用红色桃，没有桃时正常出杀',()=>{
  const [g,p,q]=table('主');
  p.hp=3;
  g.gainSkill(p,'出窍');
  p.astral=1;
  q.support=-4;
  p.hand=[card('攻','♣')];
  assert.equal(bot(g,{type:'play',p}).card,p.hand[0]);
  const peach=card('药');
  p.hand.push(peach);
  assert.deepEqual(bot(g,{type:'play',p}),{card:peach,targets:[]});
});

test('魂汲判黑选择回复时仍造成正常伤害，白银狮子与传导生效',()=>{
  const [g,p,q,t]=table();
  q.gear=[card('白银狮子')];
  q.linked=t.linked=true;
  p.hp=3;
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

test('魂汲红桃无懈、借刀出杀算使用，方块桃也产生魂，决斗打出也计，重铸、存牌不计',()=>{
  const [g,p,q]=table();
  p.hand=[card('驳令'),card(),card(),card('连营'),card('药','♦')];
  run(g.reply(p,'驳令','',q),first);
  run(g.reply(p,'攻','决斗',q),first);
  assert.equal(p.soulMarks,2);
  run(g.forcedStrike(p,q,'借刀'),r=>r.type==='reply'?first(r):null);
  assert.equal(p.soulMarks,3);
  run(g.play(p,p.hand[0],[]));
  run(g.play(p,p.hand[0],[]));
  p.cargo=[card('整军')];
  run(g.play(p,p.cargo[0],[]));
  assert.equal(p.soulMarks,4);
});

test('出窍人机可连续使用黑酒和黑杀，叠加距离并造成加伤',()=>{
  const [g,p,t]=table('主');
  g.gainSkill(p,'出窍');
  t.support=-4;
  const wine=card('酒','♣'),slash=card('攻','♣');
  p.hand=[wine,slash];
  for (const expected of [wine,slash]) {
    const play=bot(g,{type:'play',p});
    assert.equal(play.card,expected);
    run(g.play(p,play.card,play.targets,play.mode));
  }
  assert.deepEqual([t.hp,p.astral],[2,2]);
});

test('出窍人机优先用黑色牌响应，一张桃也能救船长',()=>{
  const [g,p,t]=table();
  g.gainSkill(p,'出窍');
  g.active=t;
  p.hand=[card(),card('攻','♠')];
  run(g.reply(p,'攻','决斗',t),r=>bot(g,r));
  assert.equal(p.astral,1);
  g.lord.hp=0;
  p.hand=[card('药')];
  run(g.dying(g.lord,t),r=>bot(g,r));
  assert.equal(g.lord.hp,1);
  assert.equal(p.astral,0);
  assert.equal(p.hand.length,0);
});

test('出窍人机能预判红色武器解锁远处目标，装备后正常出杀',()=>{
  const [g,p,,enemy]=table('主');
  g.gainSkill(p,'出窍');
  p.astral=1;
  p.hp=2;
  for (const t of g.players.slice(1)) t.support=t===enemy ? -3 : 3;
  const bow=card('麒麟弓'),slash=card('攻','♠');
  p.hand=[slash,bow];
  assert.ok(!g.inAttackRange(p,enemy));
  const equip=bot(g,{type:'play',p});
  assert.equal(equip.card,bow);
  run(g.play(p,equip.card,equip.targets));
  assert.equal(p.astral,0);
  const attack=bot(g,{type:'play',p});
  assert.equal(attack.card,slash);
  assert.deepEqual(attack.targets,[enemy]);
});

test('魂汲判黑后仍可放弃，不消耗魄且伤害照常结算',()=>{
  const [g,p,q]=table();
  p.soulMarks=1;
  g.pile.push(card('闪','♠'));
  run(g.damage(q,p),r=>r.options[0]==='发动'?'发动':null);
  assert.deepEqual([p.soulMarks,q.hp],[1,3]);
});
