'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,generals,validTargets}=require('../src/js/game');
const {haki,previewPacks}=require('../src/js/hero-profiles');

const name='加洛特【月狮】';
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
function transformed() {
  const [g,p]=setup();
  run(g.offerSulong(p),r=>r.suggested);
  return [g,...g.players];
}

test('加洛特基础四体力、船长五体力，月狮判红可下回合再试，判黑只变身一次',()=>{
  const [,ordinary]=setup();
  assert.deepEqual([ordinary.hp,ordinary.max],[4,4]);
  const [g,p]=setup('主');
  assert.deepEqual([p.pack,p.alias,p.gender,p.faction,p.rarity,p.ability,p.hp,p.max],['生命游行','王之鸟','女','民','稀有','特',5,5]);
  assert.deepEqual(p.tags,['佐乌','毛茸茸公国','火枪队','毛皮族']);
  assert.deepEqual(p.derived,['月神','月力']);
  assert.equal(haki[name],'');
  assert.ok(!previewPacks.some(pack=>pack.heroes.some(t=>t.name===name)));
  const start=()=>{
    const turn=g.turn(p);
    const ask=turn.next().value;
    assert.equal(ask.title,'月狮');
    const judgment=turn.next('发动').value;
    assert.equal(judgment.cue.kind,'judge');
    run(turn);
  };
  g.pile.push(card('闪','♥'));
  start();
  assert.deepEqual(p.skills,['瞭望','电气','月狮']);
  start();
  assert.deepEqual([p.hp,p.max,p.skills],[6,6,['瞭望','电气','月神','月力']]);
  assert.deepEqual(generals.find(h=>h.name===name).skills,['瞭望','电气','月狮']);
  run(g.turn(p),r=>{assert.notEqual(r.title,'月狮');return r.type==='discard' ? p.hand.slice(0,r.count) : null;});
  assert.equal(p.max,6);
});

test('瞭望按当前位置私看恰好体力值张，不改变手牌，额外出牌阶段刷新',()=>{
  const [g,p,q,r]=setup();
  p.hp=2;
  q.hand=[card('酒'),card(),card('毒')];
  r.hand=[card('攻')]; r.resting=true;
  assert.deepEqual(g.skillTargets(p,'瞭望'),[q]);
  const before=q.hand.slice();
  const stream=g.activate(p,'瞭望',q);
  const ask=stream.next().value;
  assert.deepEqual([ask.type,ask.count,ask.handCount,ask.visible],['take',2,3,[]]);
  const result=stream.next([{handIndex:2},{handIndex:0}]).value;
  assert.deepEqual(result.cue.cards,[before[2],before[0]]);
  assert.deepEqual(q.hand,before);
  assert.doesNotMatch(JSON.stringify(g.log),/毒|酒|♠/);
  assert.deepEqual(g.skillTargets(p,'瞭望'),[]);
  g.extraPlay=true;
  run(g.playPhase(p));
  assert.deepEqual(g.skillTargets(p,'瞭望'),[q]);
  q.hand=[card()];
  assert.deepEqual(g.activate(p,'瞭望',q).next().value.cue.cards,q.hand);
});

test('瞭望不能少看或重复选牌，人机查看不向其他角色公开',()=>{
  const [g,p,q]=setup();
  p.hp=2; q.hand=[card(),card(),card()];
  for (const picks of [[0],[1,1]]) {
    assert.throws(()=>run(g.activate(p,'瞭望',q),()=>picks.map(handIndex=>({handIndex}))),/无效|重复/);
  }
  q.skills=['瞭望']; g.active=q;
  p.hand=[card('雷攻')];
  const event=g.activate(q,'瞭望',p).next().value;
  assert.equal(event.cue,null);
  assert.doesNotMatch(event.text,/雷杀/);
});

test('电气只给雷杀加目标，方天画戟叠加，普通杀仍受藤甲阻挡',()=>{
  assert.equal(require('../src/js/game').skills.电气,'锁定技，你的雷【杀】可指定的目标数+1，你使用普通【杀】造成的所有伤害均视为雷电伤害。');
  const [g,p,q,r,s,t]=setup();
  const thunder=card('雷攻');
  p.hand=[thunder,card('攻'),card('炎攻'),card('刺攻')];
  assert.deepEqual(p.hand.map(c=>g.plan(p,c).max),[2,1,1,1]);
  q.gear=[card('藤甲')];
  assert.ok(g.plan(p,p.hand[1]).targets.includes(q));
  assert.equal(g.plan(p,p.hand[1]).blocked.get(q),'藤甲');
  p.hand=[thunder]; p.gear=[card('方天画戟')];
  assert.ok(validTargets(g.plan(p,thunder),[q,r,s,t]));
  run(g.play(p,thunder,[q,r,s,t]));
  assert.deepEqual([q.hp,r.hp,s.hp,t.hp,g.attacks],[3,3,3,3,1]);
});

test('电气仅将普通杀转雷，刺杀、火杀、决斗保留原属性',()=>{
  for (const [name,loss] of [['攻',0],['刺攻',1],['炎攻',1],['雷攻',0],['单挑',1]]) {
    const [g,p,q]=setup();
    q.skills=['橡胶'];
    p.hand=[card(name)];
    run(g.play(p,p.hand[0],[q]));
    assert.equal(q.hp,4-loss,name);
  }
});

test('加洛特的火杀仍受藤甲加伤并传导火伤，橡胶不免疫',()=>{
  const [g,p,q,r]=setup();
  q.gear=[card('藤甲')];
  r.skills=['橡胶'];
  q.linked=r.linked=true;
  p.hand=[card('炎攻')];
  run(g.play(p,p.hand[0],[q]));
  assert.deepEqual([q.hp,r.hp],[2,2]);
});

test('月神连续命中同一目标，有护甲时龟龟全部免疫，普通杀由电气转雷',()=>{
  const [g,p,q]=transformed();
  q.skills=['龟龟'];
  q.armor=1;
  g.pile=['闪','闪','攻','雷攻','攻'].map(n=>card(n));
  run(g.playPhase(p),r=>r.type==='multi' ? [q] : null);
  assert.deepEqual([q.hp,q.armor],[4,1]);
});

test('月神依序强制使用普通杀、雷杀，各自选目标，不计次数、距离、手牌或方天画戟',()=>{
  const [g,p,q,r,s,t]=transformed();
  const top=['炎攻','攻','刺攻','雷攻','攻'].map(n=>card(n));
  g.pile=top.slice().reverse();
  g.negative=p;
  p.hand=[card('药')];
  p.gear=[card('方天画戟')];
  const used=[];
  let reveals=0;
  run(g.playPhase(p),req=>{
    if (req.cue?.kind==='moon') {
      reveals++;
      assert.deepEqual(req.cue,{kind:'moon',count:4,cards:top.slice(0,4)});
      g.attacks=1; // 即使次数已满，翻出的杀也须依次使用。
    }
    if (req.type==='multi') {
      assert.equal(req.optional,false);
      assert.equal(req.min,1);
      assert.equal(req.count,used.length+1);
      assert.ok(req.options.includes(t));
      return used.length ? [s,t] : [r];
    }
    if (req.cue?.kind==='attack') {
      assert.equal(req.cue.moon,true);
      used.push(req.card);
    }
  });
  assert.equal(reveals,1);
  assert.deepEqual(used,[top[1],top[3]]);
  assert.deepEqual([q.hp,r.hp,s.hp,t.hp,p.fatigue,p.hand.length,g.attacks],[4,3,3,3,1,1,1]);
  assert.equal(g.discard.length,5);
  assert.ok(top.slice(0,4).every(c=>g.discard.includes(c)));
  assert.equal(g.pile.at(-1),top[4]);
  assert.deepEqual(g.skillTargets(p,'月神'),[]);
  g.extraPlay=true;
  g.pile=Array.from({length:6},()=>card());
  run(g.playPhase(p),r=>{if (r.cue?.kind==='moon') reveals++;});
  assert.deepEqual([reveals,p.fatigue,g.pile.length],[2,2,2]);
  assert.deepEqual(g.skillTargets(p,'月神'),[]);
  p.hand=[card('攻')];
  const attack=g.play(p,p.hand[0],[q]).next().value.cue;
  assert.deepEqual(attack,{kind:'attack',source:p.id,targets:[q.id],name:'攻'});
});

test('月神有合法目标时必须选择，不能指定自己或休整中的角色',()=>{
  for (const invalid of ['放弃','自己','休整']) {
    const [g,p,q,t]=transformed();
    q.resting=true;
    g.pile.push(card('攻'));
    assert.throws(()=>run(g.playPhase(p),r=>{
      if (r.type!=='multi') return;
      assert.equal(r.title,'月神');
      assert.ok(r.options.includes(t) && !r.options.includes(p) && !r.options.includes(q));
      return invalid==='放弃' ? null : [invalid==='自己' ? p : q];
    }),/月神选择无效/);
  }
});

test('月神无目标或无杀也加疲，第三次先结算杀，再减体力和体力上限、翻面并失去含月字的技能',()=>{
  const [g,p,q]=transformed();
  p.skills=[...p.skills,'明月'];
  g.pile.push(card('攻'));
  for (const t of g.players.slice(1)) t.resting=true;
  run(g.playPhase(p));
  assert.deepEqual([p.fatigue,p.hp,p.max],[1,5,5]);
  g.resetTurn();
  run(g.playPhase(p));
  assert.deepEqual([p.fatigue,p.hp,p.max],[2,5,5]);
  g.resetTurn();
  q.resting=false;
  g.pile.push(card('攻'));
  const steps=[];
  run(g.playPhase(p),r=>{
    if (r.type==='multi') return [q];
    if (r.cue?.kind==='attack') assert.deepEqual([p.fatigue,p.faceDown,p.hp,p.max],[2,false,5,5]);
    if (r.focus===p && r.cue?.kind==='loss') steps.push(['流失',p.hp,p.max]);
    if (r.cue?.kind==='status') {
      assert.deepEqual([q.hp,p.fatigue],[3,3]);
      if (r.cue.label==='翻面') assert.equal(r.cue.flip,true);
      steps.push([r.cue.label,p.hp,p.max,p.faceDown,p.skills.filter(s=>s.includes('月'))]);
    }
  });
  assert.deepEqual(steps,[
    ['疲 +1',5,5,false,['月神','月力','明月']],
    ['流失',4,5],
    ['上限 −1',4,4,false,['月神','月力','明月']],
    ['翻面',4,4,true,['月神','月力','明月']],
    ['月落',4,4,true,[]]
  ]);
  assert.deepEqual(p.skills,['瞭望','电气']);
  const count=g.pile.length;
  run(g.turn(p));
  assert.deepEqual([p.faceDown,g.pile.length],[false,count]);
});

test('寂静外月神只公开翻牌张数，出杀动画仅显示暗牌流向',()=>{
  const [g,,p,q]=setup();
  g.active=p;
  p.skills=['月神','月力'];
  g.silence={owner:q,group:[p,q]};
  g.pile=[card(),card('雷攻')];
  const cues=[];
  run(g.playPhase(p),req=>{
    if (req.type==='multi') return [q];
    if (req.type==='event') {
      assert.ok(!req.card);
      cues.push(req.cue);
    }
  });
  assert.deepEqual(cues[0],{kind:'moon',count:2,cards:[]});
  assert.deepEqual(cues[1],{kind:'move',from:p.id,to:q.id,count:1});
});

test('月神人机只剩友方时优先指定免疫雷伤者，寂静不公开翻开的牌',()=>{
  const [g,p,q,r]=transformed();
  p.role='忠';q.support=r.support=5;
  q.skills=['橡胶'];
  g.silence={owner:r,group:[p,q,r]};
  const thunder=card('雷攻');
  g.pile.push(thunder);
  const revealed=g.pile.slice(-4);
  run(g.playPhase(p),req=>{
    if (req.type==='multi') assert.deepEqual(req.suggested,[q]);
    return req.type==='play' ? null : bot(g,req);
  });
  assert.deepEqual([q.hp,r.hp,p.fatigue],[4,4,1]);
  assert.deepEqual(q.hand,[thunder]);
  assert.ok(!g.discard.includes(thunder));
  assert.ok(revealed.slice(0,3).every(c=>g.discard.includes(c)));
  assert.ok(revealed.every(c=>g.isHidden(c,g.players[4])));
});

test('加洛特人机先连近处可命中的目标和远处船长，再用普通杀传雷伤',()=>{
  const [g,p,q]=setup('反');
  const chain=card('连营'), slash=card('攻');
  p.hand=[slash,chain];
  q.support=3;
  assert.ok(!g.inAttackRange(p,g.lord));
  const next=()=>bot(g,{type:'play',p});
  const link=next();
  assert.equal(link.card,chain);
  assert.deepEqual(link.targets,[q,g.lord]);
  run(g.play(p,chain,link.targets));
  const hit=next();
  assert.deepEqual([hit.card,hit.targets],[slash,[q]]);
  run(g.play(p,slash,hit.targets));
  assert.deepEqual([q.hp,g.lord.hp],[3,3]);
});

test('加洛特人机不把刺杀、出杀次数用完、雷免、藤甲挡杀或友方被横置当成传伤机会',()=>{
  for (const reason of ['刺攻','次数','橡胶','藤甲','友方']) {
    const [g,p,q]=setup('反');
    const chain=card('连营');
    p.hand=[card(reason==='刺攻' ? '刺攻' : '攻'),chain];
    const near=g.living.filter(t=>t!==p && g.inAttackRange(p,t));
    if (reason==='次数') g.attacks=1;
    if (reason==='橡胶') for (const t of near) t.skills=['橡胶'];
    if (reason==='藤甲') for (const t of near) t.gear=[card('藤甲')];
    if (reason==='友方') {q.support=-5;q.linked=true;}
    const action=bot(g,{type:'play',p});
    assert.equal(action.card,chain,reason);
    assert.deepEqual(action.targets,[],reason);
  }
});

test('加洛特人机不会解开已有的敌方连环，雷杀双目标前能先用酒',()=>{
  const [g,p,q]=setup('反');
  const chain=card('连营'), slash=card('雷攻');
  q.linked=true;
  p.hand=[slash,chain];
  const action=bot(g,{type:'play',p});
  assert.equal(action.card,chain);
  assert.ok(action.targets.includes(g.lord) && !action.targets.includes(q));
  const wine=card('酒');
  p.hand=[slash,wine];
  assert.equal(bot(g,{type:'play',p}).card,wine);
});

test('瞭望人机优先查看能打到的敌人，只依据看过且仍在手中的牌判断闪',()=>{
  const [g,p,q]=setup('反');
  const other=g.players.at(-1);
  p.hand=[card('攻')];
  q.hand=[card('攻')];
  g.lord.hand=[card('闪')];
  const peek=bot(g,{type:'play',p});
  assert.equal(peek.skill,'瞭望');
  assert.equal(peek.target,q);
  run(g.activate(p,peek.skill,peek.target));
  // 两人均已显露忠臣倾向，不走身份未知时的胜率比较。
  q.support=2;other.support=2.4;
  const attack=()=>bot(g,{type:'play',p}).targets[0];
  assert.equal(attack(),q);
  q.hand.push(card('攻'));
  assert.equal(attack(),other);
  q.hand[1]=card('闪');
  assert.equal(attack(),other);
});

test('月神没有主动入口，两疲也必须先结算月神，再允许瞭望，继续出牌不会重复翻牌',()=>{
  const [g,p,q]=transformed();
  p.fatigue=2;
  q.hand=[card()];
  assert.deepEqual(g.skillTargets(p,'月神'),[]);
  assert.throws(()=>run(g.activate(p,'月神',p)),/技能或目标无效/);
  const order=[];
  run(g.playPhase(p),r=>{
    if (r.cue?.kind==='moon') order.push('月神');
    if (r.type==='play') {
      assert.equal(p.fatigue,3);
      assert.ok(!p.skills.includes('月神'));
      order.push('出牌');
      if (g.skillTargets(p,'瞭望').includes(q)) return {skill:'瞭望',target:q};
    }
  });
  assert.deepEqual(order,['月神','出牌','出牌']);
});

test('跳过出牌阶段或锁定技失效时月神不翻牌、不加疲，恢复后下一阶段照常发动',()=>{
  const [g,p]=transformed();
  p.delays.push(card('围城'));
  run(g.turn(p),r=>assert.notEqual(r.cue?.kind,'moon'));
  assert.ok(g.skipPlay);
  assert.equal(p.fatigue,0);
  g.resetTurn();
  g.phase='出牌';
  run(g.sealLockedSkills([p]));
  assert.ok(!p.skills.includes('月神'));
  const before=g.pile.length;
  run(g.playPhase(p));
  assert.deepEqual([g.pile.length,p.fatigue],[before,0]);
  g.restoreTurnSkills();
  run(g.playPhase(p));
  assert.deepEqual([g.pile.length,p.fatigue],[before-4,1]);
});
