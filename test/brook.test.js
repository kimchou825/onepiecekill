'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot}=require('../src/js/game');

const card=(suit,name='闪')=>({name,suit,rank:'7'});
function table(role='反',first='♠') {
  const g=new Game({general:'布鲁克',role,random:()=>.32});
  for (const t of g.players) {
    if (t.id) t.skills=[];
    t.hand=[];
  }
  const c=card(first);
  g.pile=Array.from({length:30},()=>card('♥'));
  g.pile.push(c);
  const opening=g.run();
  assert.match(opening.next().value.text,/灵魂/);
  assert.deepEqual(g.players[0].souls,[c]);
  opening.return();
  g.active=g.players[1];
  g.phase='出牌';
  return g;
}
function run(g,stream,choose=req=>bot(g,req)) {
  let step=stream.next();
  while (!step.done) step=stream.next(step.value.type==='event' ? undefined : choose(step.value));
  return step.value;
}

test('布鲁克起始 3/4，船长 4/5，首张魂来自牌堆且不触发乐师',()=>{
  for (const role of ['主','忠','反','内']) {
    const g=table(role,'♥'),p=g.players[0];
    assert.deepEqual([p.alias,p.pack,p.faction,p.ability,p.skills],['鼻歌','异世之旅','贼','特',['灵魂','乐师']]);
    assert.deepEqual([p.hp,p.max],role==='主'?[4,5]:[3,4]);
    assert.equal(g.pile.length,30);
    assert.equal(g.discard.length,0);
    assert.ok(!g.log.some(e=>e.text.includes('乐师')));
  }
});

test('乐师在八卦阵判定后按红色花色分别回复或摸牌，不改变判定结果和魂数',()=>{
  const g=table(),[p,q]=g.players;
  p.gear=[card('♠','八卦阵')];
  for (const suit of ['♥','♦']) {
    const c=card(suit);
    g.pile.push(c);
    assert.ok(run(g,g.reply(p,'闪','测试',q)));
    assert.equal(g.discard.at(-1),c);
  }
  assert.deepEqual([p.hp,p.hand.length,p.souls.length],[4,1,1]);
});

test('八卦阵判出黑桃时，乐师提供虚拟酒的动画牌面，之后仍可正常出闪',()=>{
  const g=table('主'),[p,q]=g.players;
  const judgment={name:'刺攻',suit:'♠',rank:'6'},dodge=card('♥');
  g.pile.push(judgment);
  p.gear=[card('♣','八卦阵')];
  p.hand=[dodge];
  const stream=g.reply(p,'闪','测试',q);
  assert.equal(stream.next().value.title,'八卦阵');
  assert.equal(stream.next('发动').value.card,judgment);
  const wine=stream.next().value;
  assert.equal(wine.cue.kind,'use');
  assert.deepEqual(wine.cue.targets,[p.id]);
  assert.equal(wine.card.name,'酒');
  assert.ok(wine.card.musician && wine.card.id==null);
  assert.deepEqual([wine.card.rank,wine.card.suit],['','']);
  assert.ok(g.hasWine(p));
  assert.deepEqual(g.discard,[judgment]);
  assert.equal(stream.next().value.need,'闪');
  assert.equal(stream.next(dodge).value.cue.kind,'dodge');
  assert.equal(run(g,stream),dodge);
  assert.deepEqual(g.discard,[judgment,dodge]);
});

test('灵魂在救援失败后才询问，红桃复活后回复至两点，保留场上区域，不结算击杀和首死',()=>{
  const g=table('主'),[p,q]=g.players;
  const old=card('♣'),armor=card('♣','仁王盾'),delay=card('♥','围城'),heart=card('♥');
  p.hp=1;
  p.hand=[old];
  p.gear=[armor];
  p.delays=[delay];
  g.pile.push(heart);
  const prompts=[];
  run(g,g.damage(p,q,3),r=>{
    prompts.push(r.title);
    return bot(g,r);
  });
  assert.deepEqual(prompts,['灵魂']);
  assert.deepEqual([p.alive,p.resting,p.hp,p.max,p.deathOrder,p.killedBy,g.winner],[true,true,2,4,undefined,undefined,null]);
  assert.deepEqual(p.gear,[armor]);
  assert.deepEqual(p.delays,[delay]);
  assert.deepEqual(p.hand,[]);
  assert.deepEqual(g.discard,[old]);
  assert.equal(p.souls.at(-1),heart);
  assert.equal(g.living.length,8);
  run(g,g.die(q,null));
  assert.equal(q.deathOrder,1);
});

test('灵魂可以放弃，若已被救活则不判定',()=>{
  for (const rescue of [true,false]) {
    const g=table('忠'),[p,q]=g.players;
    const peach=card('♥','药');
    q.hand=[peach];
    const prompts=[];
    run(g,g.damage(p,q,3),r=>{
      prompts.push(r.need || r.title);
      return rescue ? peach : null;
    });
    assert.deepEqual(prompts,rescue ? ['药']:['药','灵魂']);
    assert.equal(p.alive,rescue);
    assert.equal(p.souls.length,Number(rescue));
    assert.equal(g.pile.length,30);
  }
});

test('方块复活后留一张新手牌，休整结束在翻面跳过之前按魂数补牌',()=>{
  const g=table(),[p,q]=g.players;
  const old=card('♦'),next=card('♠'),diamond=card('♦');
  p.hand=[old];
  p.faceDown=true;
  g.pile.push(next,diamond);
  run(g,g.damage(p,q,3));
  assert.deepEqual(p.hand,[next]);
  assert.deepEqual([p.hp,p.max,p.resting,p.souls.length],[1,3,true,2]);
  assert.equal(p.souls[1],diamond);
  assert.deepEqual(g.discard,[old]);
  run(g,g.turn(p));
  assert.deepEqual([p.resting,p.hand.length,p.faceDown],[false,3,false]);
  assert.ok(!g.blockedHand(p,next));
});

test('花色重复正常阵亡，所有魂只弃一次，不发动乐师，照常结算击杀奖励',()=>{
  const g=table('反','♥'),[p,q]=g.players;
  const first=p.souls[0],second=card('♥');
  g.pile.push(second);
  run(g,g.damage(p,q,3));
  assert.deepEqual([p.alive,p.resting,p.hp,p.deathOrder,p.killedBy,q.hand.length],[false,false,0,1,q.id,3]);
  assert.deepEqual(g.discard,[first,second]);
  assert.equal(p.souls.length,0);
  assert.ok(!g.log.some(e=>e.text.includes('乐师')));
});

test('休整状态保留距离、连环、存牌和弃牌操作，禁用手牌和其他角色指定的手牌及技能',()=>{
  const g=table(),[p,q,t]=g.players;
  q.skills=['寻医','寂静','藏孤','消极','炸弹','书室','夺刀'];
  q.spirits=1;
  p.resting=true;
  p.hp=1;
  const slash=card('♥','攻'),dodge=card('♥'),aid=card('♥','药');
  const gear=card('♠','诸葛连弩');
  p.gear=[gear];
  p.hand=[slash,dodge,aid];
  q.hand=[card('♣','攻'),card('♦','药')];
  assert.equal(g.distance(q,g.players[7]),2);
  assert.ok(!g.plan(q,q.hand[0]).targets.includes(p));
  assert.ok(!g.massTargets(q,'分粮').includes(p));
  assert.ok(!g.massTargets(q,'箭雨').includes(p));
  assert.ok(!g.silenceGroups(q).some(group=>group.includes(p)));
  for(const skill of q.skills) assert.ok(!g.skillTargets(q,skill).includes(p),skill);
  assert.ok(!g.canRescue(q,q.hand[1],p));
  assert.ok(!g.canSelfRescue(p,aid));
  assert.match(g.plan(p,slash).reason,/休整/);
  assert.equal(run(g,g.reply(p,'闪','测试',q),()=>assert.fail('休整不能打出手牌')),false);
  const stored=card('♥','攻');
  q.cargo=[stored];
  assert.ok(g.plan(q,stored).targets.includes(p));
  run(g,g.drop(p,[slash]));
  assert.ok(g.discard.includes(slash));
  p.hp=3;
  p.linked=t.linked=true;
  run(g,g.damage(t,q,1,'火'));
  assert.equal(p.hp,2);
  run(g,g.play(q,stored,[p]));
  assert.equal(p.hp,1);
  assert.ok(p.hand.includes(dodge));
});

test('乐师梅花须有出杀次数，回合外不受当前角色次数影响，黑桃占用酒次数',()=>{
  const g=table('反','♦'),[p,q]=g.players;
  g.active=p;
  g.attacks=1;
  g.pile.push(card('♠'));
  run(g,g.damage(p,q,3));
  assert.ok(p.resting && p.drank && g.hasWine(p));
  const hp=q.hp;
  g.pile.push(card('♣'));
  run(g,g.judge(p,'消极'),()=>assert.fail('本阶段已无出杀次数'));
  assert.equal(q.hp,hp);
  assert.ok(g.hasWine(p));
  g.active=q;
  g.pile.push(card('♣'));
  run(g,g.judge(p,'消极'),r=>{
    assert.equal(r.title,'乐师');
    assert.equal(r.optional,false);
    assert.deepEqual(r.options.map(x=>x.id),[1,7]);
    return q;
  });
  assert.deepEqual([q.hp,g.attacks,g.hasWine(p)],[hp-2,1,false]);
  g.pile.push(card('♠'));
  run(g,g.judge(p,'消极'));
  assert.ok(!g.hasWine(p));
  g.resetTurn();
  assert.ok(!g.hasWine(p) && !p.drank);
});

test('梅花复活可以在休整中使用虚拟杀，明藤甲和距离仍能阻止选取',()=>{
  for (const blocked of [true,false]) {
    const g=table(),[p,q]=g.players;
    g.players[7].gear=[card('♥','藤甲')];
    if (blocked) q.gear=[card('♠','藤甲')];
    const hp=q.hp;
    g.pile.push(card('♣'));
    run(g,g.damage(p,q,3));
    assert.equal(q.hp,hp-Number(!blocked));
    assert.ok(p.resting);
    assert.equal(g.attacks,0);
    assert.equal(g.discard.length,0);
  }
});

test('连续不同花色最多复活三次，休整结束时照常摸魂数和摸牌阶段的牌',()=>{
  const g=table(),[p,q]=g.players;
  for (const [i,suit] of ['♥','♦','♣'].entries()) {
    g.pile.push(card(suit));
    run(g,g.damage(p,q,p.hp));
    assert.deepEqual([p.hp,p.max,p.resting,p.souls.length],[i===0?2:1,3-i,true,2+i]);
    const before=p.hand.length;
    const turn=g.turn(p);
    let step=turn.next();
    while (step.value?.type==='event') step=turn.next();
    assert.equal(step.value.type,'play');
    assert.equal(p.hand.length,before+p.souls.length+2);
    assert.equal(p.resting,false);
    turn.return();
  }
  run(g,g.damage(p,q,1));
  assert.ok(!p.alive && !p.resting);
  assert.equal(p.deathOrder,1);
});

test('灵魂公开弃毒引发插入濒死，若第二次判定重复，正常死亡且不重复计算击杀',()=>{
  const g=table(),[p,q]=g.players;
  p.hand=[card('♣','毒')];
  g.pile.push(card('♥'),card('♥'));
  run(g,g.damage(p,q,p.hp));
  assert.ok(!p.alive && !p.resting);
  assert.equal(p.deathOrder,1);
  assert.equal(p.killedBy,undefined);
  assert.equal(g.discard.length,4);
  assert.equal(g.log.filter(e=>e.text.includes('阵亡，身份为')).length,1);
});

test('休整期间的乐师杀不能让其他角色以布鲁克为技能目标',()=>{
  const g=table(),[p,q]=g.players;
  q.skills=['感化','镜镜'];
  g.pile.push(card('♣'));
  run(g,g.damage(p,q,p.hp),r=>{
    assert.notEqual(r.title,'感化');
    return r.title==='乐师'?q:bot(g,r);
  });
  assert.ok(p.resting && !g.hasMirror(p));
});
