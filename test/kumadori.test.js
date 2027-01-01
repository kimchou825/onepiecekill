'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,deck,allCards,bot}=require('../src/js/game');

test('游戏开始时加入六张生命归还，起手不发，原有牌号不变，其他对局不增牌',()=>{
  const g=new Game({general:'偎取',role:'忠',random:()=>.51});
  assert.equal(deck.length,213);
  assert.equal(allCards.length,219);
  assert.equal(g.deck,allCards);
  assert.ok(deck.every(c=>allCards[c.id]===c));
  assert.ok(g.players.every(p=>p.hand.length===4 && p.hand.every(c=>c.id<deck.length && g.cardsById[c.id]===c)));
  assert.ok(g.pile.every(c=>c.id<deck.length && g.cardsById[c.id]===c));
  const stream=g.run();
  assert.equal(stream.next().value.cue.label,'归还');
  assert.equal(g.pile.filter(c=>c.name==='生命归还').length,6);
  const all=[...g.pile,...g.players.flatMap(t=>[...t.hand,...t.medicine])];
  assert.deepEqual(all.sort((a,b)=>a.id-b.id),allCards);
  stream.return();
  for (let i=1;i<30;i++) {
    const other=new Game({role:'主',random:()=>i/30});
    if (other.players.some(t=>t.skills.includes('归还'))) continue;
    assert.equal(other.deck,deck);
    assert.ok(!other.availableNames().includes('生命归还'));
    other.gainSkill(other.lord,'归还');
    assert.equal(other.deck,deck);
    assert.ok(!other.availableNames().includes('生命归还'));
    return;
  }
  assert.fail('未找到无偎取的常规对局');
});

const card=name=>({name,suit:'♣',rank:'7'});
const life=allCards.at(-1);
function table() {
  const g=new Game({general:'偎取',role:'忠',random:()=>.51});
  const [p]=g.players;
  for (const t of g.players) {
    t.hand=[];
    t.hp=t.max=4;
    t.armor=0;
    if (t!==p) t.skills=[];
  }
  g.room=null;
  g.active=p;
  g.phase='出牌';
  g.pile=Array.from({length:50},()=>card('闪'));
  return [g,...g.players];
}
function run(gen,answer=()=>null) {
  let step=gen.next();
  while (!step.done) step=gen.next(step.value.type==='event' ? undefined : answer(step.value));
  return step.value;
}
const reply=r=>r.type==='reply' ? r.options[0] : null;
function use(g,p,c,targets=[],answer) {
  p.hand.push(c);
  run(g.play(p,c,targets),answer);
}

test('生命归还六张印刷牌为三红三黑，使用者只指定自己，偎取本人和他人用牌都令其摸一张',()=>{
  const copies=allCards.slice(deck.length);
  assert.deepEqual(copies.map(c=>c.suit+c.rank),['♠4','♣6','♠10','♥4','♦6','♥10']);
  assert.ok(copies.every(c=>c.name==='生命归还'));
  const [g,p,q]=table();
  for (const t of [p,q]) {
    g.active=t;
    assert.deepEqual(g.plan(t,life),{min:0,max:0,targets:[]});
    use(g,t,copies.shift());
  }
  assert.deepEqual([p.lifeReturn,q.lifeReturn,p.hand.length,q.hand.length],['改','普通',2,0]);
});

test('生命归还本身可被无懈可击抵消，使用时已触发的归还摸牌保留',()=>{
  const [g,p,q,t]=table();
  t.hand=[card('驳令')];
  use(g,q,life,[],reply);
  assert.ok(!q.lifeReturn);
  assert.deepEqual([p.hand.length,t.hand.length],[1,0]);
  assert.ok(g.discard.includes(life));
});

test('两版均可超距离用杀且对方无法使用闪，仍计入出杀次数，只有改版封锁茂盛',()=>{
  for (const modified of [false,true]) {
    const [g,p,q,,,far]=table();
    const actor=modified ? p : q;
    g.active=actor;
    far.skills=['茂盛','蔓生'];
    far.hand=[card('闪')];
    const slash=card('雷攻');
    assert.ok(!g.plan(actor,slash).targets.includes(far));
    use(g,actor,life);
    assert.ok(g.plan(actor,slash).targets.includes(far));
    assert.ok(!g.inAttackRange(actor,far));
    use(g,actor,slash,[far],reply);
    assert.equal(far.hp,modified ? 3 : 4);
    assert.deepEqual(far.skills,modified ? ['蔓生'] : ['茂盛','蔓生']);
    assert.equal(far.hand.length,1);
    assert.ok(!actor.lifeReturn);
    assert.equal(g.attacks,1);
    assert.ok(!g.canAttackAgain(actor));
    g.resetTurn();
    assert.deepEqual(far.skills,['茂盛','蔓生']);
    assert.ok(!g.plan(actor,slash).targets.includes(far));
  }
});

test('生命归还跨回合保留，打出、弃置和重铸均不消耗，使用闪会消耗',()=>{
  const [g,p,q]=table();
  use(g,p,life);
  use(g,p,card('连营'));
  run(g.drop(p,[p.hand[0]]));
  g.resetTurn();
  g.active=q;
  assert.ok(run(g.reply(p,'闪','万箭齐发',q),reply));
  p.hand=[card('攻'),card('闪')];
  assert.ok(run(g.reply(p,'攻','决斗',q),reply));
  assert.equal(p.lifeReturn,'改');
  assert.ok(run(g.reply(p,'闪','杀',q,{useDodge:true}),reply));
  assert.ok(!p.lifeReturn);
  assert.ok(!q.lockedSeal);
});

test('封锁技只说明限制效果，生命归还仍只令其中的锁定技失效',()=>{
  const [g,,q]=table();
  const {skills}=require('../src/js/game');
  q.skills=['寂静','元帅','消极','大佛','仁义','不眠'];
  assert.match(skills.寂静,/^封锁技，出牌阶段开始前，你可以/);
  assert.match(skills.元帅,/^领袖技，封锁技，/);
  assert.match(skills.消极,/^封锁技，/);
  for (const name of ['大佛','仁义']) assert.match(skills[name],/^锁定技，封锁技，/);
  assert.match(skills.不眠,/^锁定技，你无法成为/);
  run(g.sealLockedSkills([q]));
  assert.deepEqual(q.skills,['寂静','元帅','消极']);
  assert.deepEqual(q.sealedSkills,['大佛','仁义','不眠']);
});

test('修改版令万箭齐发的各目标锁定技失效，即使手持无懈可击或闪也不能响应，回合结束即恢复',()=>{
  const [g,p,...others]=table();
  use(g,p,life);
  for (const t of others) {
    t.skills=['茂盛','蔓生'];
    t.hand=[card('驳令'),card('闪')];
  }
  let played=false;
  run(g.turn(p),r=>{
    if (r.type!=='play' || played) return null;
    played=true;
    use(g,p,card('箭雨'),[],reply);
    for (const t of others) {
      assert.deepEqual(t.skills,['蔓生']);
      assert.deepEqual([t.hand.length,t.hp],[2,3]);
    }
    assert.ok(!p.lockedSeal);
    return null;
  });
  assert.ok(played);
  for (const t of others) assert.deepEqual(t.skills,['茂盛','蔓生']);
});

test('强化的无懈可击不能被再次响应，使用后不再保留强化',()=>{
  const [g,p,q,t]=table();
  p.lifeReturn='改';
  p.hand=[card('驳令')];
  t.hand=[card('驳令')];
  g.active=p;
  assert.ok(run(g.cancel('单挑',q,null,t),reply));
  assert.deepEqual([p.hand.length,t.hand.length],[0,1]);
  assert.ok(!p.lifeReturn && !q.lockedSeal);
});

test('延时锦囊在指定时封锁，结算时仍无法被无懈可击抵消',()=>{
  const [g,p,,,,far]=table();
  far.skills=['茂盛'];
  const c=card('断粮');
  assert.ok(!g.plan(p,c).targets.includes(far));
  use(g,p,life);
  assert.ok(g.plan(p,c).targets.includes(far));
  use(g,p,c,[far]);
  assert.equal(far.delays[0],c);
  assert.deepEqual(far.skills,[]);
  g.resetTurn();
  assert.deepEqual(far.skills,['茂盛']);
  far.hand=[card('驳令')];
  run(g.resolveDelay(far,far.delays.pop()),reply);
  assert.equal(far.hand.length,1);
  assert.ok(!g.unanswerableDelays.has(c));
});

test('借刀使用杀和技能直接视为使用杀均能触发修改版',()=>{
  for (const forced of [true,false]) {
    const [g,p,q]=table();
    use(g,p,life);
    q.hand=[card('闪')];
    q.skills=['茂盛'];
    if (forced) {
      p.hand=[card('雷攻')];
      run(g.forcedStrike(p,q,'借刀杀人'),reply);
    } else run(g.attackTargets(p,[q],'雷攻',1,card('雷攻')),reply);
    assert.ok(!p.lifeReturn && q.lockedSeal);
    assert.deepEqual([q.hp,q.hand.length],[3,1]);
  }
});

test('暗水与锁定技失效叠加时仍拥有原技能，失效不触发执念，也不能让重现抽到',()=>{
  const [g,p,q]=table();
  q.skills=['茂盛','执念','蔓生'];
  run(g.sealLockedSkills([q]));
  assert.deepEqual(q.skills,['执念','蔓生']);
  assert.equal(q.hand.length,0);
  assert.ok(!g.reproductionPool().includes('茂盛'));
  assert.deepEqual(g.restoreOptions(q),[]);
  q.darkWaterSkills=q.skills;
  q.skills=[];
  g.gainSkill(q,'橡胶');
  assert.deepEqual(q.skills,[]);
  run(g.replaceSkills(q,['茂盛']));
  g.restoreTurnSkills();
  assert.deepEqual(q.skills,['执念','蔓生','橡胶']);
  assert.deepEqual(g.restoreOptions(q),['茂盛']);
  run(g.sealLockedSkills([q]));
  run(g.stripSkills(q));
  g.restoreTurnSkills();
  assert.deepEqual(q.skills,[]);
});

test('人机会先于杀使用生命归还，已有强化时不再重复使用',()=>{
  const [g,p]=table();
  p.hand=[life,card('攻')];
  assert.equal(bot(g,{type:'play',p})?.card,life);
  p.lifeReturn='改';
  assert.notEqual(bot(g,{type:'play',p})?.card,life);
});

test('修改版生命归还后的装备指定自己，仅封本人的锁定技，到本回合结束恢复',()=>{
  for (const name of ['八卦阵','仁王盾','诸葛连弩','木牛流马']) {
    const [g,p,q]=table();
    q.skills=['茂盛'];
    p.skills=[...p.skills,'共处'];
    const before=p.skills.slice();
    use(g,p,life);
    const gear=card(name);
    use(g,p,gear,[],r=>assert.notEqual(r.title,'共处'));
    assert.ok(!p.lifeReturn && p.lockedSeal);
    assert.deepEqual(p.skills,['共处']);
    assert.deepEqual(q.skills,['茂盛']);
    assert.ok(p.gear.includes(gear));
    g.restoreTurnSkills();
    assert.deepEqual(p.skills,before);
    assert.ok(!p.lockedSeal);
  }
});

test('普通版生命归还后的装备照常消耗效果，不封锁技能',()=>{
  const [g,p]=table();
  p.skills=['茂盛'];
  use(g,p,life);
  assert.equal(p.lifeReturn,'普通');
  use(g,p,card('八卦阵'));
  assert.ok(!p.lifeReturn && !p.lockedSeal);
  assert.deepEqual(p.skills,['茂盛']);
});

test('修改版生命归还用于自救时，封锁共处增加的目标和自己',()=>{
  const [g,p,q]=table();
  p.skills=[...p.skills,'共处'];
  q.skills=['茂盛'];
  q.tags=['人类'];
  use(g,p,life);
  p.hand=[card('药')];
  p.hp=0;
  q.hp=2;
  run(g.dying(p,null),r=>r.title==='共处' ? q : reply(r));
  assert.equal(p.hp,1);
  assert.equal(q.hp,3);
  assert.ok(p.lockedSeal && q.lockedSeal);
  assert.deepEqual(q.skills,[]);
  g.restoreTurnSkills();
  assert.deepEqual(q.skills,['茂盛']);
});

test('修改版生命归还强化共处的闪电，封锁自己和额外目标的锁定技',()=>{
  const [g,p,q]=table();
  p.skills=[...p.skills,'共处'];
  q.skills=['茂盛'];
  q.tags=['人类'];
  use(g,p,life);
  const lightning=card('落雷');
  use(g,p,lightning,[],r=>r.title==='共处' ? q : null);
  assert.equal(p.delays[0],lightning);
  assert.equal(q.delays[0].name,lightning.name);
  assert.ok(p.lockedSeal && q.lockedSeal);
  assert.deepEqual(q.skills,[]);
  g.restoreTurnSkills();
  assert.deepEqual(q.skills,['茂盛']);
});

test('改版在乐师使用酒时消耗并令自己本回合的锁定技失效，使用下一张生命归还可重新获得普通效果',()=>{
  const [g,p]=table();
  use(g,p,life);
  run(g.musician(p,'♠'));
  assert.ok(!p.lifeReturn && p.lockedSeal);
  assert.deepEqual(p.skills,[]);
  use(g,p,allCards.at(-2));
  assert.equal(p.lifeReturn,'普通');
  assert.equal(p.hand.length,1);
  g.resetTurn();
  assert.deepEqual(p.skills,['归还','逃亡','筹款']);
  assert.equal(p.lifeReturn,'普通');
});

test('锁定技失效期间蓝波切换形态，原技能不会丢失，新获得的锁定技等到回合结束才生效',()=>{
  const [g,p,q]=table();
  const cost=card('攻');
  q.hand=[cost];
  q.skills=['蓝波','变形','怪物','人类'];
  q.form='人类';
  run(g.sealLockedSkills([q]));
  run(g.takeRumble(q,cost));
  assert.deepEqual(q.skills,['蓝波']);
  assert.deepEqual(q.sealedSkills,['怪物','腕力']);
  g.restoreTurnSkills();
  assert.deepEqual(q.skills,['蓝波','怪物','腕力']);
  assert.deepEqual(q.normalSkills,['蓝波','变形','怪物','人类']);
});

test('锁定技失效期间因假死而失去的八岐、大蛇不会在回合结束时提前恢复',()=>{
  const [g,p,q]=table();
  q.skills=['八岐','大蛇','假死'];
  run(g.sealLockedSkills([q]));
  q.feigning=true;
  assert.deepEqual(g.syncSerpentSkills(q),['八岐','大蛇']);
  g.restoreTurnSkills();
  assert.deepEqual(q.skills,['假死']);
  q.feigning=false;
  g.syncSerpentSkills(q);
  assert.deepEqual(q.skills,['八岐','大蛇','假死']);
});
