'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,skillOptions,allCards}=require('../src/js/game');

const [recharge,restore,grow,draw]=skillOptions.筹款;
const card=(name='闪')=>({name,suit:'♣',rank:'7'});
function table() {
  const g=new Game({general:'偎取',role:'忠',random:()=>.42});
  const p=g.players[0];
  for (const t of g.players) {
    t.hand=[];
    t.armor=0;
    t.max=t.hp=4;
    if (t!==p) t.skills=[];
  }
  g.room=null;
  g.phase='出牌';
  g.pile=Array.from({length:40},()=>card());
  const others=g.players.filter(t=>t!==p && t!==g.lord);
  g.active=others[0];
  return [g,p,...others];
}
function run(gen,answer=()=>null) {
  let step=gen.next();
  while (!step.done) step=gen.next(step.value.type==='event' ? undefined : answer(step.value));
  return step.value;
}

test('逃亡只增加政势力角色到偎取的距离，固定距离仍优先',()=>{
  const [g,p]=table();
  const q=g.players[1];
  q.faction='政';
  assert.equal(g.distance(q,p),2);
  assert.equal(g.distance(p,q),1);
  q.faction='军';
  assert.equal(g.distance(q,p),1);
  q.faction='政';
  p.gear=[card('驽马')];
  assert.equal(g.distance(q,p),1);
});

test('逃亡按每次伤后已损失的体力摸牌，翻面可翻回，手牌上限叠加并在回合结束清零',()=>{
  const [g,p,q,t]=table();
  let played=false;
  run(g.turn(q),r=>{
    if (r.type!=='play' || played) return null;
    played=true;
    run(g.damage(p,q));
    assert.deepEqual([p.hp,q.hand.length,q.faceDown,g.handLimit(q)],[3,3,true,5]);
    run(g.damage(p,q));
    assert.deepEqual([p.hp,q.hand.length,q.faceDown,g.handLimit(q)],[2,5,false,7]);
    run(g.damage(p,t));
    assert.deepEqual([p.hp,t.hand.length,t.faceDown,g.handLimit(t)],[1,3,true,7]);
    return null;
  });
  assert.ok(played);
  assert.deepEqual([q.hand.length,g.handLimit(q),g.handLimit(t)],[5,4,4]);
});

test('逃亡优先取靠近牌顶的一张实体牌，多点伤害只取一次，随后来源摸牌',()=>{
  const [g,p,q]=table();
  const [deep,near,discarded]=allCards.slice(-6);
  const a=card(),b=card(),c=card();
  g.pile=[deep,a,near,b,c];
  g.discard=[discarded];
  run(g.damage(p,q,2));
  assert.deepEqual(p.hand,[near]);
  assert.deepEqual(q.hand,[c,b]);
  assert.deepEqual(g.pile,[deep,a]);
  assert.deepEqual(g.discard,[discarded]);
});

test('逃亡从弃牌堆取最近一张，两处均无牌时仍给来源摸牌并翻面',()=>{
  const [g,p,q]=table();
  const [first,last]=allCards.slice(-6);
  const other=card();
  g.discard=[first,other,last];
  g.concealed.set(last,[]);
  run(g.damage(p,q));
  assert.deepEqual(p.hand,[last]);
  assert.ok(!g.concealed.has(last));
  assert.deepEqual(g.discard,[first,other]);
  run(g.damage(p,q));
  run(g.damage(p,q));
  assert.deepEqual(p.hand,[last,first]);
  assert.deepEqual(g.discard,[other]);
  assert.deepEqual([q.hand.length,q.faceDown,q.escapeBonus],[6,true,6]);
});

test('满体力由护甲抵消伤害时，逃亡取到牌堆最后一张牌，来源只翻面',()=>{
  const [g,p,q]=table();
  const life=allCards.at(-1);
  g.pile=[life];
  p.armor=1;
  run(g.damage(p,q));
  assert.deepEqual(p.hand,[life]);
  assert.ok(g.peachesChanged);
  assert.deepEqual([p.hp,q.hand.length,q.faceDown,q.escapeBonus],[4,0,true,0]);
});

test('逃亡遇无来源伤害时只得牌，自己回合、失去体力或免疫伤害时不触发',()=>{
  const [g,p,q]=table();
  const [first,second]=allCards.slice(-6);
  g.pile.push(first,second);
  g.active=p;
  run(g.damage(p,q));
  assert.deepEqual(p.hand,[]);
  g.active=q;
  run(g.damage(p,null));
  assert.deepEqual(p.hand,[second]);
  run(g.loseHp(p,1,'假死'));
  g.gainSkill(p,'茂盛');
  run(g.damage(p,q,1,'雷'));
  assert.deepEqual(p.hand,[second]);
  assert.deepEqual([p.hp,q.hand.length,q.faceDown,g.handLimit(q)],[1,0,false,4]);
});

test('护甲完全抵消失血仍触发逃亡，佛陀仅防止翻面，手牌上限与交易相加',()=>{
  const [g,p,q]=table();
  p.hp=3;
  p.armor=1;
  q.skills=['佛陀'];
  q.contractPenalty=2;
  run(g.damage(p,q));
  assert.deepEqual([p.hp,p.armor,q.hand.length,q.faceDown,g.handLimit(q)],[3,0,1,false,3]);
});

test('逃亡先处理濒死，被救回按救回后的体力结算，阵亡则直接筹款',()=>{
  for (const rescued of [true,false]) {
    const [g,p,q,t]=table();
    p.hp=1;
    if (rescued) p.hand.push(card('药'));
    run(g.damage(p,q),r=>{
      if (r.type==='reply' && r.p===p) return r.options[0];
      if (r.title==='筹款') return r.p===p ? t : draw;
    });
    assert.equal(p.alive,rescued);
    assert.deepEqual([q.hand.length,q.faceDown,q.escapeBonus,t.hand.length],
      rescued ? [3,true,3,0] : [0,false,0,2]);
  }
});

test('筹款先令击杀者失去全部技能，吞食无法继承，死者选人后由受益人选奖励',()=>{
  const [g,p,q,t,u,v]=table();
  q.skills=['吞食','重现','暴食','交易','执念'];
  u.resting=true;
  v.alive=false;
  const actors=[];
  run(g.die(p,q),r=>{
    assert.equal(r.title,'筹款');
    actors.push(r.p);
    if (r.p===p) {
      assert.deepEqual(q.skills,[]);
      assert.ok(!p.alive);
      assert.deepEqual(r.options,g.living.filter(x=>x!==q && !x.resting));
      return t;
    }
    assert.deepEqual(r.options,[grow,draw]);
    return grow;
  });
  assert.deepEqual(actors,[p,t]);
  assert.deepEqual([q.skills,q.hand.length,q.devourRound,p.killedBy],[[],0,undefined,q.id]);
  assert.deepEqual([t.max,t.hp],[5,5]);
});

test('筹款没有击杀者仍选人，无合法受益人时只移除击杀者技能',()=>{
  const [g,p,q]=table();
  q.skills=['橡胶'];
  run(g.die(p,null),r=>r.p===p ? q : draw);
  assert.deepEqual([q.skills,q.hand.length],[['橡胶'],2]);
  const [h,a,b]=table();
  b.skills=['橡胶'];
  for (const t of h.living) if (t!==a && t!==b) t.resting=true;
  run(h.die(a,b),()=>assert.fail('不应再有受益人可选'));
  assert.deepEqual(b.skills,[]);
});

test('偎取的锁定技失效时不触发逃亡或筹款，受封的击杀者也会永久失去技能',()=>{
  for (const victimSealed of [true,false]) {
    const [g,p,q,t]=table();
    q.skills=['橡胶','重现'];
    run(g.sealLockedSkills([victimSealed ? p : q]));
    run(g.damage(p,q));
    assert.equal(q.hand.length,victimSealed ? 0 : 1);
    run(g.die(p,q),r=>r.p===p ? t : draw);
    g.restoreTurnSkills();
    assert.deepEqual(q.skills,victimSealed ? ['橡胶','重现'] : []);
    assert.equal(t.hand.length,victimSealed ? 0 : 2);
  }
});

test('筹款只能补一个目前拥有且已使用的限定技，其他限定技、觉醒技的记录都保留',()=>{
  const [g,p,q,t]=table();
  t.skills=['黄泉','森森','附身','霸王'];
  t.used=new Set(['附身','护主']);
  assert.deepEqual(g.charityOptions(t),[grow,draw]);
  t.used.add('黄泉');
  t.used.add('森森');
  run(g.die(p,q),r=>{
    if (r.p===p) return t;
    if (r.options.includes(recharge)) return recharge;
    assert.deepEqual(r.options,['黄泉','森森']);
    return '黄泉';
  });
  assert.deepEqual([...t.used],['附身','护主','森森']);
  t.hp=1;
  run(g.damage(t,q));
  assert.ok(t.used.has('黄泉') && t.alive && t.hp===5 && t.max===5);
});

test('筹款恢复失去的限定技时不返还次数，恢复后再按已使用处理',()=>{
  const [g,p,q,t]=table();
  t.skills=['护主','月神'];
  t.used.add('护主');
  run(g.stripSkills(t));
  assert.deepEqual(g.charityOptions(t),[restore,grow,draw]);
  run(g.die(p,q),r=>{
    if (r.p===p) return t;
    if (r.options.includes(restore)) return restore;
    assert.deepEqual(r.options,['护主','月神']);
    return '护主';
  });
  assert.deepEqual(t.skills,['护主']);
  assert.ok(t.used.has('护主'));
  assert.deepEqual(g.charityOptions(t),[recharge,restore,grow,draw]);
});

test('筹款被反射改指后由新目标选择奖励，仍不能改给击杀者',()=>{
  const [g,p,q,t,u]=table();
  q.mirror=t.mirror=u.mirror=true;
  u.skills=['反射'];
  u.hand=[card()];
  run(g.die(p,q),r=>{
    if (r.p===p) return t;
    assert.equal(r.p,u);
    if (r.title==='反射') {
      assert.ok(!r.options.includes(q));
      return r.options[0];
    }
    return draw;
  });
  assert.deepEqual([u.hand.length,t.hand.length,u.reflectionRound],[2,0,g.round]);
});

test('永生阻止死亡时筹款不触发，人机能在实际死亡后选人并选择合法奖励',()=>{
  const [g,p,q,t]=table();
  q.skills=['橡胶'];
  t.skills=['永生'];
  run(g.die(p,q),r=>r.title==='永生' ? '发动' : null);
  assert.ok(p.alive && q.skills.includes('橡胶'));
  const choices=[];
  run(g.die(p,q),r=>{
    const choice=bot(g,r);
    if (r.title==='筹款') {
      assert.ok(r.options.includes(choice));
      choices.push(choice);
    }
    return choice;
  });
  assert.equal(choices.length,2);
  assert.deepEqual(q.skills,[]);
});

test('筹款恢复寻医后两次判定独立进行，目标死亡只清理相关效果',()=>{
  const [g,p,q,t,u,v,w]=table();
  g.active=t;
  t.skills=['寻医'];
  u.hp=v.hp=1;
  run(g.activate(t,'寻医',u));
  run(g.die(p,q),r=>r.p===p ? t : recharge);
  run(g.activate(t,'寻医',v));
  run(g.beforeJudgment(w));
  assert.deepEqual([u.hand.length,v.hand.length],[1,1]);
  assert.ok(g.treatments.every(task=>!task.pending.includes(w) && !task.pending.includes(p)));
  run(g.die(u,null));
  assert.equal(g.treatments.length,1);
  assert.equal(g.treatment.target,v);
  for (const seat of g.living) run(g.beforeJudgment(seat));
  assert.equal(g.treatment,null);
});

test('筹款恢复藏孤后两个目标同时受保护，施术者阵亡后才共同解除',()=>{
  const [g,p,q,t,u,v,w]=table();
  g.active=t;
  t.skills=['藏孤'];
  run(g.activate(t,'藏孤',u));
  run(g.die(p,q),r=>r.p===p ? t : recharge);
  run(g.activate(t,'藏孤',v));
  for (const target of [u,v]) {
    assert.ok(g.protected(target));
    assert.ok(g.canTarget(t,target) && g.canTarget(target,target));
    assert.ok(!g.canTarget(w,target));
  }
  run(g.die(t,null));
  assert.equal(g.guard,null);
  assert.ok(g.canTarget(w,u) && g.canTarget(w,v));
});

test('同一阶段通过筹款再次发动赎女，结束时依次失去体力并分别救援',()=>{
  const [g,p,q,t]=table();
  t.skills=['赎女'];
  t.hp=2;
  t.hand=[card('药'),card('药')];
  let actions=0,rescues=0;
  run(g.turn(t),r=>{
    if (r.type==='play') {
      if (++actions===2) run(g.die(p,q),choice=>choice.p===p ? t : recharge);
      if (actions<=2) return {skill:'赎女',target:t};
      assert.equal(g.ransomCount,2);
      return null;
    }
    if (r.type==='multi') return null;
    if (r.type==='reply' && r.p===t && r.need==='药') {
      rescues++;
      return r.options[0];
    }
    return bot(g,r);
  });
  assert.deepEqual([rescues,t.alive,t.hp,g.ransomDue],[2,true,1,false]);
});
