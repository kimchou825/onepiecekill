'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,seatSelection}=require('../src/js/game');

const card=(name='闪',rank='7')=>({name,suit:'♣',rank});
function table(factions='军贼民军贼民军贼') {
  const g=new Game({general:'宾兹',role:'忠',random:()=>.42});
  const [p]=g.players;
  g.active=p;
  g.phase='出牌';
  g.pile=Array.from({length:13},(_,i)=>card('闪',String(i+1)));
  g.room=null;
  for (const t of g.players) {
    t.alive=t.id<factions.length;
    t.faction=factions[t.id];
    t.hand=[];
    if (t!==p) t.skills=[];
  }
  return [g,...g.players];
}
function run(gen,answer=()=>null) {
  let step=gen.next();
  while (!step.done) step=gen.next(step.value.type==='event' ? undefined : answer(step.value));
  return step.value;
}

test('宾兹为军势力三体力、船长四体力，蔓生只在出牌阶段开始时询问，放弃不亮牌，额外阶段重新询问',()=>{
  const [g,p]=table();
  assert.deepEqual([p.name,p.alias,p.pack,p.gender,p.faction,p.hp,p.max,p.ability],
    ['宾兹','茂盛忍者','永恒青绿','男','军',3,3,'特']);
  const lord=new Game({general:'宾兹',role:'主',random:()=>.42}).lord;
  assert.deepEqual([lord.name,lord.baseHp,lord.hp,lord.max],['宾兹',3,4,4]);
  assert.deepEqual(p.tags,['FILM','新生海军','人类','能力者']);
  assert.deepEqual(p.skills,['茂盛','蔓生']);
  const before=g.pile.slice(), seen=[];
  for (const extra of [false,true]) {
    g.extraPlay=extra;
    run(g.playPhase(p),r=>{
      seen.push(r.title || r.type);
      if (r.title==='蔓生') assert.ok(r.optional);
      assert.deepEqual(g.skillTargets(p,'蔓生'),[]);
      return null;
    });
  }
  assert.deepEqual(seen,['蔓生','play','蔓生','play']);
  assert.deepEqual(g.pile,before);
  assert.equal(g.harvest,null);
  p.delays.push(card('围城'));
  run(g.turn(p),r=>assert.notEqual(r.title,'蔓生'));
  assert.ok(g.skipPlay);
});

test('蔓生先选满势力数减一名其他角色，再亮出存活人数张牌，按座次各自选一张',()=>{
  const [g,p,q,r,s,t]=table('军贼民军革民军贼');
  const pool=g.pile.slice(-8).reverse(), order=[];
  const gen=g.playPhase(p), selected=[s,q,t];
  run(gen,rq=>{
    if (rq.type==='multi') {
      assert.equal(g.pile.length,13);
      assert.deepEqual([rq.title,rq.min,rq.count],['蔓生',3,3]);
      assert.ok(!rq.options.includes(p));
      assert.equal(seatSelection(rq,[s,q]).answer,undefined);
      assert.deepEqual(seatSelection(rq,selected).answer,selected);
      return selected;
    }
    if (rq.type==='play') return null;
    assert.equal(rq.type,'pick');
    assert.equal(rq.title,'蔓生');
    assert.equal(rq.optional,false);
    assert.equal(g.harvest.title,'蔓生');
    assert.deepEqual([...g.harvest.keys()],pool);
    assert.equal(rq.options.length,8-order.length);
    if (order.length) assert.equal(g.harvest.get(pool[7]),q);
    order.push(rq.p);
    return rq.options.at(-1);
  });
  assert.deepEqual(order,[q,s,t]);
  assert.deepEqual([p.hand,q.hand,r.hand,s.hand,t.hand],[[],[pool[7]],[],[pool[6]],[pool[5]]]);
  assert.deepEqual(g.discard,pool.slice(0,5));
  assert.equal(g.harvest,null);
  assert.equal(g.pile.length,5);
});

test('蔓生特效在选定后按座次指向目标，放弃不触发',()=>{
  const [g,p,q,r]=table('军贼民');
  const skip=g.offerVines(p);
  skip.next();
  assert.ok(skip.next(null).done);
  const vines=g.offerVines(p);
  vines.next();
  const {cue}=vines.next([r,q]).value;
  assert.deepEqual([cue.kind,cue.skill,cue.source,cue.targets],['use','蔓生',p.id,[q.id,r.id]]);
});

test('蔓生不能少选、多选、重复选或指定自己、阵亡者，非法选择不动牌堆',()=>{
  for (const ids of [[1],[1,2,3],[1,1],[0,1],[1,4]]) {
    const [g,p]=table('军贼民军');
    const gen=g.offerVines(p);
    assert.equal(gen.next().value.count,2);
    assert.throws(()=>gen.next(ids.map(i=>g.players[i])),/蔓生选择无效/);
    assert.equal(g.pile.length,13);
  }
});

test('蔓生按当前势力去重，无势力不计，休整者计入人数与势力但不可选',()=>{
  const [g,p,q,r,s,t]=table('军贼民军革');
  r.resting=true;
  s.faction='';
  t.faction='贼';
  run(g.offerVines(p),req=>{
    if (req.type==='multi') {
      assert.equal(req.count,2);
      assert.deepEqual(req.options,[q,s,t]);
      return [t,s];
    }
    assert.equal(g.harvest.size,5);
    return req.options[0];
  });
  assert.deepEqual([p,q,r,s,t].map(x=>x.hand.length),[0,0,0,1,1]);
  assert.equal(g.discard.length,3);
  s.resting=t.resting=true;
  assert.ok(g.offerVines(p).next().done);
});

test('两人两势力仅可选对方，单势力跳过，牌堆用尽按正常规则洗牌',()=>{
  const [g,p,q]=table('军贼');
  const last=g.pile.pop(),other=g.pile.pop();
  g.pile=[last];
  g.discard=[other];
  run(g.offerVines(p),req=>{
    if (req.type!=='multi') return req.options[0];
    assert.deepEqual([req.min,req.count,req.options],[1,1,[q]]);
    return [q];
  });
  assert.deepEqual([p.hand,q.hand,g.discard],[[],[last],[other]]);
  assert.ok(g.peachesChanged);
  q.faction='军';
  g.pile=[card(),card()];
  assert.ok(g.offerVines(p).next().done);
  assert.equal(g.pile.length,2);
  assert.deepEqual([p.hand,q.hand,g.discard],[[],[last],[other]]);
});

test('单目标蔓生可被反射改指，多目标仅使有镜目标无效，均不改变亮牌数',()=>{
  for (const single of [true,false]) {
    const [g,p,q,r,s]=table(single?'军贼军贼':'军贼民贼');
    p.mirror=q.mirror=true;
    s.skills=['反射'];
    const fee=card('攻');
    s.hand=[fee];
    run(g.offerVines(p),req=>{
      if (req.title==='反射') return req.options.includes(p) ? p : fee;
      if (req.type==='multi') return single ? [q] : [q,r];
      assert.equal(g.harvest.size,4);
      return req.options[0];
    });
    assert.deepEqual([p,q,r,s].map(t=>t.hand.length),single?[1,0,0,0]:[0,0,1,0]);
    assert.equal(s.reflectionRound,g.round);
    assert.equal(g.discard.length,4);
  }
});

test('蔓生获得牌触发援兄和存金，剩牌进入弃牌堆触发再生',()=>{
  const [g,p,q,r,s]=table('军贼民贼');
  q.skills=['援兄'];
  r.skills=['存金'];
  s.skills=['再生'];
  const bud=g.pile.at(-3);
  g.buds.add(bud);
  run(g.offerVines(p),req=>req.type==='multi' ? [q,r] : req.options[0]);
  assert.equal(g.brotherGuard,q);
  assert.deepEqual([q.hand.length,r.hand.length,r.gold.length],[1,0,1]);
  assert.deepEqual(s.hand,[bud]);
  assert.equal(g.discard.length,1);
  assert.ok(!g.discard.includes(bud));
});

test('蔓生可指定静标记外的角色，组外仅见暗牌，记录不泄露所选或弃置牌面',()=>{
  const [g,me,q,p]=table('军贼军民');
  p.skills=me.skills;
  me.skills=[];
  g.active=p;
  g.silence={owner:q,group:[q,p]};
  run(g.offerVines(p),req=>{
    if (req.type==='multi') return [me,q];
    assert.equal(g.harvest.size,4);
    if (req.p===me) assert.ok(req.labels.every(x=>x.startsWith('暗牌')));
    else assert.ok(req.labels.every(x=>x.includes('闪')));
    return req.options[0];
  });
  assert.deepEqual([me.hand.length,q.hand.length,p.hand.length],[1,1,0]);
  assert.ok(g.discard.every(c=>g.isHidden(c,me)));
  assert.ok(g.log.every(e=>!e.text.includes('闪')));
});

test('人机蔓生不选自己，忠臣帮船长，反贼无合适目标时放弃、有队友迹象时支援',()=>{
  for (const role of ['忠','反']) {
    const [g,p]=table('军贼军贼军贼军贼');
    p.role=role;
    const ally=g.players.find(t=>t!==p && t!==g.lord);
    if (role==='反') {
      run(g.offerVines(p),req=>bot(g,req));
      assert.equal(g.pile.length,13);
      ally.support=-3;
    }
    run(g.offerVines(p),req=>bot(g,req));
    assert.equal(p.hand.length,0);
    assert.equal(g.lord.hand.length,Number(role==='忠'));
    assert.equal(ally.hand.length,Number(role==='反'));
    assert.equal(g.discard.length,7);
  }
});
