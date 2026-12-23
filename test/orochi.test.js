'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,generals,skills}=require('../src/js/game');
const {haki,previewPacks}=require('../src/js/hero-profiles');

const name='黑炭大蛇';
const card=(name='攻',rank='7',suit='♠')=>({name,rank,suit});
function table(role='忠') {
  const g=new Game({general:name,role,random:()=>.42});
  const [p]=g.players;
  for (const t of g.players) {
    t.hand=[];
    if (t===p) continue;
    t.skills=[];
    t.gender='男';
    t.hp=t.max=4;
    t.armor=0;
  }
  g.active=p;
  g.phase='出牌';
  g.pile=Array.from({length:20},()=>card());
  return [g,...g.players];
}
function run(gen,answer=()=>null) {
  let s=gen.next();
  while(!s.done) s=gen.next(s.value.type==='event' ? undefined : answer(s.value));
  return s.value;
}
const first=s=>s.options[0];

test('黑炭大蛇按生命游行预告登场，保留大蛇标签和独立的同名技能',()=>{
  const [,p]=table();
  assert.deepEqual([p.alias,p.pack,p.faction,p.hp,p.max,p.gender,p.rarity,p.ability],
    ['黑炭将军','生命游行','民',8,8,'男','稀有','知']);
  assert.deepEqual(p.tags,['和之国','黑炭家','大蛇','人类','能力者']);
  assert.deepEqual(p.skills,['好色','八岐','大蛇','黑炭']);
  assert.equal(skills.八岐,'锁定技，当你使用或打出牌时，进行一次判定，若点数小于你当前体力值的两倍，则令这张牌无效。');
  assert.equal(haki[name],'');
  assert.ok(!previewPacks.some(pack=>pack.heroes.some(t=>t.name===name)));
  assert.equal(table('主')[1].hp,9);
});

test('八岐按判定点数严格小于当前体力的两倍判断，杀无效也消耗酒和次数',()=>{
  for(const [hp,rank,pass] of [[8,'K',false],[7,'K',false],[6,'Q',true],[6,'J',false],[1,'A',false],[1,'2',true]]) {
    const [g,p,t]=table();
    p.hp=hp;
    const slash=card(),judge=card('闪',rank);
    g.wineTargets.add(p);
    p.hand=[slash];g.pile.push(judge);
    run(g.play(p,slash,[t]));
    assert.equal(t.hp,pass ? 2 : 4);
    assert.deepEqual(g.discard,[judge,slash]);
    assert.equal(g.attacks,1);
    assert.ok(!g.hasWine(p));
  }
});

test('八岐令酒、桃、装备、延时和群体锦囊整张无效，重铸与赠予不判定',()=>{
  const [g,p,q]=table();
  p.hp=7;
  for(const type of ['酒','药','青釭剑','围城','分粮','箭雨']) {
    const c=card(type);
    p.hand=[c];
    const n=g.pile.length;
    run(g.play(p,c,type==='围城' ? [q] : []));
    assert.equal(g.pile.length,n-1);
    assert.equal(g.discard.at(-1),c);
  }
  assert.ok(p.drank && !g.hasWine(p));
  assert.equal(p.hp,7);
  assert.deepEqual(p.gear,[]);
  assert.deepEqual(q.delays,[]);
  assert.equal(q.hp,4);
  const gift={...card('青釭剑'),gift:true},chain=card('连营');
  p.hand=[gift,chain];
  const n=g.pile.length;
  run(g.play(p,chain,[]));
  run(g.play(p,gift,[q],'赠予'));
  assert.equal(g.pile.length,n-1);
  assert.ok(p.hand.length===1 && q.gear.includes(gift));
});

test('八岐对打出的杀、闪和使用的无懈可击均生效，响应牌只入堆一次',()=>{
  for(const need of ['攻','闪','驳令']) {
    const [g,p,t]=table();
    const reply=card(need);
    p.hand=[reply];
    assert.equal(run(g.reply(p,need,'',t),first),false);
    assert.equal(p.hand.length,0);
    assert.equal(g.discard.length,2);
    assert.equal(g.discard.at(-1),reply);
    p.hp=3;
    p.hand=[card(need)];
    assert.ok(run(g.reply(p,need,'',t),first));
    assert.equal(g.discard.length,4);
  }
});

test('八岐与救援逐张判定，濒死自救时当前体力为零',()=>{
  const [g,p,t]=table();
  const a=card('药'),b=card('药');
  p.hp=6;t.hp=0;
  p.hand=[a,b];
  g.pile.push(card('攻','Q'),card('攻','J'));
  run(g.dying(t,null),first);
  assert.equal(t.hp,1);
  assert.equal(p.hand.length,0);
  assert.deepEqual(g.discard.filter(c=>c.name==='药'),[a,b]);
  p.hp=0;p.hand=[card('酒')];g.pile.push(card('攻','A'));
  run(g.dying(p,null),first);
  assert.equal(p.hp,1);
});

test('虚拟闪、丈八打出的杀、借刀用杀和技能虚拟杀都要过八岐，不重复判定或弃置',()=>{
  const [g,p,t]=table();
  p.gear=[card('八卦阵')];
  g.pile.push(card('攻','2','♥'));
  assert.equal(run(g.reply(p,'闪','',t),first),false);
  assert.equal(g.discard.length,2);
  p.gear=[card('丈八蛇矛')];
  p.hand=[card('整军'),card('围城')];
  assert.equal(run(g.reply(p,'攻','',t),first),false);
  assert.equal(g.discard.length,5);
  p.hand=[card()];
  assert.equal(run(g.forcedStrike(p,t,'借刀杀人',{borrowed:true}),first),false);
  assert.equal(g.discard.length,7);
  run(g.attackTargets(p,[t],'攻',1,{name:'攻'}));
  assert.equal(g.discard.length,8);
  assert.equal(t.hp,4);
  t.skills=['狂死'];t.hand=[card('整军')];
  p.gear=[];
  assert.equal(run(g.reply(p,'闪','',t),first),false);
  assert.equal(g.discard.length,9);
  assert.equal(p.hand[0].name,'整军');
});

test('好色双向加伤，与大蛇叠加，手牌相等、无来源和体力流失不触发大蛇',()=>{
  const [g,p,t]=table();
  t.gender='女';
  run(g.damage(t,p));
  assert.equal(t.hp,2);
  run(g.damage(p,t));
  assert.equal(p.hp,6);
  p.hand=[card()];
  run(g.damage(p,t));
  assert.equal(p.hp,3);
  run(g.damage(p,null));
  run(g.loseHp(p,1,'测试'));
  assert.equal(p.hp,1);
});

test('大蛇按出牌后真实手牌数判断，白银狮子最后限伤，暗水同时封掉八岐、好色和大蛇',()=>{
  const [g,p,t]=table();
  g.active=t;
  t.gender='女';
  p.hand=[card('闪')];t.hand=[card()];
  run(g.play(t,t.hand[0],[p]));
  assert.equal(p.hp,5);
  p.gear=[card('白银狮子')];
  run(g.damage(p,t));
  assert.equal(p.hp,4);
  p.gear=[];t.skills=['暗水'];
  run(g.attackTargets(t,[p],'攻',1,card()),first);
  assert.equal(p.hp,4);
  assert.equal(g.pile.length,20);
  run(g.damage(p,t));
  assert.equal(p.hp,3);
});

test('船长黑炭随狂死郎觉醒、假投和阵亡动态生效，不修改原始技能或大蛇标签',()=>{
  const [g,p,q,t]=table('主');
  g.active=q;
  q.skills=['附身'];q.hp=1;
  assert.ok(p.skills.includes('大蛇'));
  run(g.playPhase(q));
  assert.ok(!p.skills.includes('大蛇') && p.tags.includes('大蛇'));
  p.hand=[card()];
  run(g.damage(p,q));
  assert.equal(p.hp,8);
  t.skills=['假投'];
  run(g.offerDefection(t,q),first);
  assert.ok(t.tags.includes('黑炭家'));
  run(g.die(q,null));
  assert.ok(!p.skills.includes('大蛇'));
  run(g.offerDefection(t,null),first);
  assert.deepEqual(p.skills,['好色','八岐','大蛇','黑炭']);
  assert.ok(generals.find(h=>h.name===name).skills.includes('大蛇'));
});

test('非船长保留大蛇，八岐必败时人机会保留普通牌并优先重铸铁索',()=>{
  const [g,p,q]=table();
  q.skills=['附身'];q.hp=1;g.active=q;
  run(g.playPhase(q));
  assert.ok(p.skills.includes('大蛇'));
  g.active=p;
  p.hand=[card('整军'),card('闪')];
  assert.equal(bot(g,{type:'play',p}),null);
  assert.equal(bot(g,{type:'reply',p,other:q,need:'闪',options:[p.hand[1]]}),null);
  p.hand.push(card('连营'));
  assert.deepEqual(bot(g,{type:'play',p}),{card:p.hand[2],targets:[]});
});

test('大蛇留闪卖血只吃安全伤害，考虑酒杀、女性、手牌差、藤甲和连环',()=>{
  const [g,p,q]=table();
  const dodge=card('闪');
  p.hand=[dodge];
  q.hand=[card()];
  const reply=(slashPower=1,element='普通')=>bot(g,{type:'reply',need:'闪',options:p.hand,p,other:q,slashPower,element});
  p.hp=4;
  assert.equal(reply(),null);
  assert.equal(reply(2),dodge);
  q.gender='女';
  assert.equal(reply(),dodge);
  p.hp=5;
  assert.equal(reply(),null);
  q.hand=[];
  assert.equal(reply(),dodge);
  p.skills=p.skills.filter(s=>s!=='大蛇');
  assert.equal(reply(),null);
  p.gear=[card('藤甲')];
  assert.equal(reply(1,'火'),dodge);
  p.gear=[];
  p.linked=true;
  assert.equal(reply(1,'雷'),dodge);
  p.hp=3;
  assert.equal(reply(),dodge);
});

test('大蛇对决斗可以留杀，借刀杀人和救援照常决策，被封技能不主动卖血',()=>{
  const [g,p]=table('反');
  p.hp=5;
  const slash=card(),peach=card('药');
  p.hand=[slash,peach];
  p.gear=[card('青釭剑')];
  const response={type:'reply',p,other:g.lord,need:'攻',options:[slash]};
  assert.equal(bot(g,response),null);
  assert.equal(bot(g,{...response,forced:true,borrowed:true}),slash);
  assert.equal(bot(g,{...response,other:p,need:'药',rescue:true,options:[peach]}),peach);
  p.skills=[];
  assert.equal(bot(g,response),slash);
});

test('大蛇高血量攒牌，弃牌保留过牌、群攻和救援，降血后优先爆发',()=>{
  const [g,p]=table('主');
  p.hp=5;
  const draw=card('整军'),mass=card('箭雨'),peach=card('药'),wine=card('酒'),slash=card();
  p.hand=[draw,mass,peach,wine,slash];
  const next=()=>bot(g,{type:'play',p});
  assert.equal(next(),null);
  assert.deepEqual(new Set(bot(g,{type:'discard',p,count:2})),new Set([wine,slash]));
  p.hp=3;
  assert.equal(next().card,draw);
  p.hand=[mass,peach,wine,slash];
  assert.equal(next().card,mass);
  p.hand=[peach];
  assert.equal(next(),null);
  p.hp=1;
  p.hand=[card('解毒')];
  assert.equal(next().card,p.hand[0]);
});

test('大蛇用赠予毒控制血量，考虑引蜂衣，三血不继续主动扣血',()=>{
  const [g,p]=table('反');
  const poison={...card('毒'),gift:true};
  p.hp=5;
  p.hand=[poison];
  run(g.offerPoison(p,p.hand.slice()),r=>bot(g,r));
  assert.deepEqual(p.hand,[poison]);
  const next=()=>bot(g,{type:'play',p});
  assert.deepEqual(next(),{card:poison,mode:'赠予',targets:[g.lord]});
  p.hp=4;
  p.gear=[card('引蜂衣')];
  assert.equal(next(),null);
  p.gear=[];
  const {card:c,mode,targets}=next();
  run(g.play(p,c,targets,mode),r=>bot(g,r));
  assert.equal(p.hp,3);
  p.hand=[{...poison}];
  assert.equal(next(),null);
});

test('大蛇反贼有斩杀机会提前出手，忠臣保留对低血量船长的救援',()=>{
  for (const role of ['反','忠']) {
    const [g,p]=table(role);
    p.hp=5;
    g.lord.hp=2;
    p.hand=[card(role==='反'?'箭雨':'解毒')];
    const action=bot(g,{type:'play',p});
    assert.equal(action.card,p.hand[0]);
    if (role==='忠') assert.deepEqual(action.targets,[g.lord]);
  }
});

test('实际结算会传递杀的伤害量，大蛇四血留闪吃普通杀，遇酒杀尝试过判',()=>{
  for (const power of [1,2]) {
    const [g,p,q]=table();
    p.hp=4;
    p.hand=[card('闪')];
    q.hand=[card()];
    g.active=q;
    g.pile.push(card('攻','K'));
    run(g.strike(q,p,'攻',power,card()),r=>bot(g,r));
    assert.equal(p.hp,power===1 ? 3 : 4);
    assert.equal(p.hand.length,power===1 ? 1 : 0);
  }
});
