'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,generals,skills,replyIsUse}=require('../src/js/game');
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

test('黑炭大蛇的五项技能、标签和初始体力',()=>{
  const [,p]=table();
  assert.deepEqual([p.alias,p.pack,p.faction,p.hp,p.max,p.gender,p.rarity,p.ability],
    ['黑炭将军','生命游行','民',8,8,'男','稀有','知']);
  assert.deepEqual(p.tags,['和之国','黑炭家','大蛇','人类','能力者']);
  assert.deepEqual(p.skills,['好色','八岐','大蛇','假死','黑炭']);
  assert.equal(skills.八岐,'锁定技，当你使用牌时，进行一次判定，若点数小于你当前体力值的两倍，则令这张牌无效，然后你获得此判定牌。');
  assert.equal(haki[name],'');
  assert.ok(!previewPacks.some(pack=>pack.heroes.some(t=>t.name===name)));
  assert.equal(table('主')[1].hp,9);
});

test('八岐按判定点数严格小于当前体力的两倍判断，杀无效也消耗酒和次数',()=>{
  for(const [hp,rank,pass] of [[8,'K',false],[7,'K',false],[6,'Q',true],[6,'J',false],[1,'A',false],[1,'2',true]]) {
    const [g,p,t]=table();
    p.hp=hp;
    const slash=card(),judge=card('闪',rank);
    g.addWine(p);
    p.hand=[slash];g.pile.push(judge);
    run(g.play(p,slash,[t]));
    assert.equal(t.hp,pass ? 2 : 4);
    assert.deepEqual(g.discard,pass ? [judge,slash] : [slash]);
    assert.deepEqual(p.hand,pass ? [] : [judge]);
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

test('八岐只获得忍术改判后的最终判定牌，卷卷不能从弃牌堆拿走它',()=>{
  const [g,p,t]=table();
  t.skills=['忍术','卷卷'];
  t.hand=[card()];
  p.hp=6;
  const initial=card('整军','K'),final=card('药','4'),slash=card();
  g.pile.push(final,initial);
  p.hand=[slash];
  const offered=[];
  run(g.play(p,slash,[t]),r=>{
    if (r.title==='忍术') return final;
    if (r.title==='卷卷') offered.push(...r.options);
    return null;
  });
  assert.deepEqual(p.hand,[final]);
  assert.deepEqual(g.discard,[initial,slash]);
  assert.deepEqual(offered,[initial,slash]);
});

test('打出杀、闪不判定，使用无懈可击判定失败时拿回判定牌',()=>{
  for(const need of ['攻','闪','驳令']) {
    const [g,p,t]=table();
    const reply=card(need),judge=g.pile.at(-1);
    p.hand=[reply];
    assert.equal(!!run(g.reply(p,need,'',t),first),need!=='驳令');
    assert.deepEqual(p.hand,need==='驳令' ? [judge] : []);
    assert.equal(g.pile.length,need==='驳令' ? 19 : 20);
    assert.deepEqual(g.discard,[reply]);
    p.hp=3;
    p.hand=[card(need)];
    assert.ok(run(g.reply(p,need,'',t),first));
    assert.equal(g.discard.length,need==='驳令' ? 3 : 2);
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
  assert.deepEqual(p.hand,[card('攻','J')]);
  assert.deepEqual(g.discard.filter(c=>c.name==='药'),[a,b]);
  p.hp=0;p.hand=[card('酒')];g.pile.push(card('攻','A'));
  run(g.dying(p,null),first);
  assert.equal(p.hp,1);
});

test('四种杀包括暗牌均要求使用闪并过八岐，万箭齐发只打出闪',()=>{
  for (const name of ['攻','炎攻','雷攻','刺攻']) for (const hidden of [true,false]) {
    const [g,p,t]=table();
    g.active=t;
    if (hidden) g.silence={owner:t,group:[t]};
    const dodge=card('闪'),judge=g.pile.at(-1);
    p.hand=[dodge];
    run(g.strike(t,p,name,1,card(name)),r=>{
      assert.equal(r.useDodge,true);
      assert.equal(replyIsUse(r.need,r),true);
      assert.equal(r.slash,hidden ? undefined : name);
      assert.equal(bot(g,r),null);
      return dodge;
    });
    assert.deepEqual([p.hp,p.hand,g.discard],[7,[judge],[dodge]]);
    const response=card('闪');
    p.hand=[response];
    run(g.mass(t,'箭雨',[],[p]),r=>{
      assert.equal(replyIsUse(r.need,r),false);
      return first(r);
    });
    assert.deepEqual([p.hp,p.hand.length,g.pile.length],[7,0,19]);
    assert.ok(g.log.some(e=>e.text.includes('使用「闪」')));
    assert.ok(g.log.some(e=>e.text.includes('打出「闪」')));
  }
});

test('八卦阵判红应对杀时视为使用闪，仍可能被八岐判无效，万箭只过一次判定',()=>{
  for (const [attack,rank,loss] of [[true,'5',1],[true,'K',0],[false,'5',0]]) {
    const [g,p,t]=table();
    p.hp=4;
    g.active=t;
    p.gear=[card('八卦阵')];
    const diagram=card('闪','3','♥'),yamata=card('攻',rank);
    g.pile=[yamata,diagram];
    run(attack ? g.strike(t,p,'攻',1,card()) : g.mass(t,'箭雨',[],[p]),first);
    assert.equal(p.hp,4-loss);
    assert.equal(p.hand.includes(yamata),!!loss);
    assert.equal(g.pile.length,Number(!attack));
    assert.ok(g.log.some(e=>e.text.includes(attack ? '八卦阵视为使用「闪」' : '八卦阵视为打出「闪」')));
  }
});

test('护航代用的闪被代用者的八岐判无效，受保护角色仍可自己使用闪',()=>{
  for (const spare of [false,true]) {
    const [g,p,t,attacker]=table();
    g.active=attacker;
    p.skills=[...p.skills,'护航'];
    const dodge=card('闪'),judge=g.pile.at(-1);
    p.hand=[dodge];
    t.gear=[card('绝影')];
    if (spare) t.hand=[card('闪')];
    run(g.strike(attacker,t,'攻',1,card()),s=>{
      if (s.type==='reply') {
        assert.equal(replyIsUse(s.need,s),true);
        assert.equal(!!s.escort,s.p===p);
      }
      return first(s);
    });
    assert.deepEqual([p.hand,t.hp,t.hand,g.pile.length],[[judge],spare ? 4 : 3,[],19]);
    assert.ok(g.discard.includes(dodge));
  }
});

test('八卦阵和丈八打出牌无需过八岐，借刀、技能杀和狂死视为使用的闪仍判定',()=>{
  const [g,p,t]=table();
  p.gear=[card('八卦阵')];
  g.pile.push(card('攻','2','♥'));
  assert.ok(run(g.reply(p,'闪','',t),first));
  assert.equal(g.discard.length,1);
  p.gear=[card('丈八蛇矛')];
  p.hand=[card('整军'),card('围城')];
  assert.ok(run(g.reply(p,'攻','',t),first));
  assert.equal(g.discard.length,3);
  p.hand=[card()];
  assert.equal(run(g.forcedStrike(p,t,'借刀杀人',{borrowed:true}),first),false);
  assert.equal(g.discard.length,4);
  assert.equal(p.hand.length,1);
  run(g.attackTargets(p,[t],'攻',1,{name:'攻'}));
  assert.equal(p.hand.length,2);
  assert.equal(t.hp,4);
  t.skills=['狂死'];t.hand=[card('整军')];
  p.gear=[];
  assert.equal(run(g.reply(p,'闪','',t,{useDodge:true}),first),false);
  assert.equal(g.discard.length,4);
  assert.deepEqual(p.hand.map(c=>c.name),['攻','攻','整军','攻']);
});

test('大蛇手牌上限跟随体力上限，手牌差不再加伤，好色仍双向生效',()=>{
  const [g,p,t]=table();
  p.hand=[card()];
  run(g.damage(p,t));
  assert.equal(p.hp,7);
  t.gender='女';
  run(g.damage(t,p));
  assert.equal(t.hp,2);
  run(g.damage(p,t));
  assert.equal(p.hp,5);
  assert.equal(g.handLimit(p),8);
  p.max++;
  assert.equal(g.handLimit(p),9);
});

test('白银狮子限伤，暗水同时封掉八岐、好色和大蛇',()=>{
  const [g,p,t]=table();
  g.active=t;
  t.gender='女';
  p.hand=[card('闪')];t.hand=[card()];
  run(g.play(t,t.hand[0],[p]));
  assert.equal(p.hp,6);
  p.gear=[card('白银狮子')];
  run(g.damage(p,t));
  assert.equal(p.hp,5);
  p.gear=[];t.skills=['暗水'];
  run(g.attackTargets(t,[p],'攻',1,card()),first);
  assert.equal(p.hp,5);
  assert.equal(g.pile.length,20);
  run(g.damage(p,t));
  assert.equal(p.hp,4);
  assert.equal(g.handLimit(p),4);
});

test('船长黑炭随狂死郎觉醒、假投和阵亡动态生效，同时失去和恢复八岐与大蛇',()=>{
  const [g,p,q,t]=table('主');
  g.active=q;
  q.skills=['附身'];q.hp=1;
  assert.ok(p.skills.includes('大蛇'));
  run(g.playPhase(q));
  assert.deepEqual(p.skills,['好色','假死','黑炭']);
  assert.equal(run(g.yamataFails(p)),false);
  p.hand=[card()];
  run(g.damage(p,q));
  assert.equal(p.hp,8);
  assert.equal(g.handLimit(p),8);
  t.skills=['假投'];
  run(g.offerDefection(t,q),first);
  assert.ok(t.tags.includes('黑炭家'));
  run(g.die(q,null));
  assert.ok(!p.skills.includes('大蛇'));
  run(g.offerDefection(t,null),first);
  assert.deepEqual(p.skills,['好色','八岐','大蛇','假死','黑炭']);
  assert.equal(g.handLimit(p),9);
  assert.ok(generals.find(h=>h.name===name).skills.includes('大蛇'));
});

test('技能被暂时封锁时黑炭更新待恢复的技能列表',()=>{
  for (const field of ['darkWaterSkills','tankSkills']) {
    const [g,p,q]=table('主');
    p[field]=p.skills;
    p.skills=[];
    q.tags=['黑炭家'];
    g.refreshKurozumi();
    assert.deepEqual(p.skills,[]);
    assert.deepEqual(p[field],['好色','假死','黑炭']);
    q.alive=false;
    g.refreshKurozumi();
    assert.deepEqual(p[field],['好色','八岐','大蛇','假死','黑炭']);
  }
});

test('假死可重复发动，人机只发动一次，护甲不抵体力流失，下回合翻面也恢复两技能',()=>{
  const [g,p,q]=table();
  p.hand=[card()];
  p.armor=1;
  const next=()=>bot(g,{type:'play',p});
  assert.deepEqual(next(),{skill:'假死',target:p});
  run(g.activate(p,'假死',p));
  assert.deepEqual([p.hp,p.armor,g.handLimit(p),p.skills],[7,1,7,['好色','假死','黑炭']]);
  assert.equal(next().card,p.hand[0]);
  assert.deepEqual(g.skillTargets(p,'假死'),[p]);
  run(g.activate(p,'假死',p));
  assert.deepEqual([p.hp,g.handLimit(p),p.skills],[6,6,['好色','假死','黑炭']]);
  run(g.play(p,p.hand[0],[q]));
  assert.deepEqual([q.hp,g.pile.length],[3,20]);
  q.faceDown=true;
  run(g.turn(q));
  assert.equal(g.handLimit(p),6);
  assert.deepEqual(g.skillTargets(p,'假死'),[]);
  p.faceDown=true;
  run(g.turn(p));
  assert.deepEqual(p.skills,['好色','八岐','大蛇','假死','黑炭']);
  assert.equal(g.handLimit(p),8);
});

test('船医抵消假死的流失时，不失去技能',()=>{
  const [g,p,q]=table();
  q.skills=['船医'];
  q.hand=[card()];
  run(g.activate(p,'假死',p),first);
  assert.equal(q.shipDoctorUsed,true);
  assert.deepEqual([p.hp,p.skills],[8,['好色','八岐','大蛇','假死','黑炭']]);
  assert.ok(!p.feigning);
});

test('黑炭家变化和暂时封技不提前结束假死，假死结束后仍看黑炭的条件',()=>{
  for (const field of ['darkWaterSkills','tankSkills']) {
    const [g,p,q]=table('主');
    for (const t of g.players.slice(1)) t.tags=[];
    g.refreshKurozumi();
    run(g.activate(p,'假死',p));
    p[field]=p.skills;
    p.skills=[];
    q.tags=['黑炭家'];
    g.refreshKurozumi();
    q.tags=[];
    g.refreshKurozumi();
    assert.deepEqual(p[field],['好色','假死','黑炭']);
    p.skills=p[field];
    p[field]=null;
    q.tags=['黑炭家'];
    g.refreshKurozumi();
    p.faceDown=true;
    run(g.turn(p));
    assert.deepEqual(p.skills,['好色','假死','黑炭']);
    assert.ok(!p.feigning);
    q.tags=[];
    g.refreshKurozumi();
    assert.deepEqual(p.skills,['好色','八岐','大蛇','假死','黑炭']);
  }
});

test('只剩闪或三血时人机不假死，手动一血仍可发动并进入濒死',()=>{
  const [g,p]=table();
  p.hand=[card('闪')];
  assert.notEqual(bot(g,{type:'play',p})?.skill,'假死');
  p.hp=3;
  p.hand=[card()];
  assert.notEqual(bot(g,{type:'play',p})?.skill,'假死');
  p.hp=1;
  run(g.activate(p,'假死',p));
  assert.ok(!p.alive && !p.feigning);
});

test('没有假死时人机用高血量必定失败的装备换牌，同回合不反复使用洗回的同一张牌',()=>{
  const [g,p]=table();
  p.skills=p.skills.filter(s=>s!=='假死');
  const equip=card('青釭剑'),draw=card('整军');
  p.hand=[draw,equip];
  const next=()=>bot(g,{type:'play',p});
  assert.equal(next().card,equip);
  g.pile.push(card('闪'));
  run(g.play(p,equip,[]));
  assert.equal(p.hand.at(-1).name,'闪');
  p.hand.push(g.discard.pop());
  assert.equal(next(),null);
  g.resetTurn();
  assert.equal(next().card,equip);
});

test('非船长保留大蛇，八岐必败时优先假死，没有假死时保留普通牌并重铸铁索',()=>{
  const [g,p,q]=table();
  q.skills=['附身'];q.hp=1;g.active=q;
  run(g.playPhase(q));
  assert.ok(p.skills.includes('大蛇'));
  g.active=p;
  p.hand=[card('整军'),card('闪')];
  assert.equal(bot(g,{type:'play',p}).skill,'假死');
  p.skills=p.skills.filter(s=>s!=='假死');
  assert.equal(bot(g,{type:'play',p}),null);
  assert.equal(bot(g,{type:'reply',p,other:q,need:'闪',options:[p.hand[1]]}),null);
  p.hand.push(card('连营'));
  assert.deepEqual(bot(g,{type:'play',p}),{card:p.hand[2],targets:[]});
});

test('大蛇留闪卖血只吃安全伤害，考虑酒杀、女性、藤甲和连环',()=>{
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

test('高血量可主动假死，没有假死时攒牌，弃牌保留过牌、群攻和救援，降血后优先爆发',()=>{
  const [g,p]=table('主');
  p.hp=7;
  const draw=card('整军'),mass=card('箭雨'),peach=card('药'),wine=card('酒'),slash=card();
  p.hand=[draw,mass,peach,wine,slash];
  const next=()=>bot(g,{type:'play',p});
  assert.equal(next().skill,'假死');
  p.skills=p.skills.filter(s=>s!=='假死');
  assert.equal(next().card,slash);
  assert.deepEqual(new Set(bot(g,{type:'discard',p,count:2})),new Set([wine,slash]));
  p.hp=4;
  assert.equal(next().card,draw);
  p.hp=3;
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
    const start=bot(g,{type:'play',p});
    assert.equal(start.skill,'假死');
    run(g.activate(p,start.skill,start.target));
    const action=bot(g,{type:'play',p});
    assert.equal(action.card,p.hand[0]);
    if (role==='忠') assert.deepEqual(action.targets,[g.lord]);
  }
});

test('实际结算会传递杀的伤害量，大蛇四血留闪吃普通杀，遇酒杀直接出闪',()=>{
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
