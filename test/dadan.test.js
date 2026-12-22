'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,range}=require('../src/js/game');
const general='卡利·达旦';
const card=(name='闪',rank='7',suit='♠')=>({name,rank,suit});

function table() {
  const g=new Game({general,role:'忠',random:()=>.42});
  for (const t of g.players) {
    t.hand=[];
    if (t.id) {
      t.skills=[];
      t.tags=[];
      t.hp=t.max=4;
    }
  }
  g.active=g.players[0];
  g.phase='出牌';
  g.pile=Array.from({length:40},()=>card('攻'));
  return [g,...g.players];
}

function run(stream,answer=()=>null) {
  let s=stream.next(),n=0;
  while (!s.done) {
    assert.ok(++n<300,'结算未结束');
    s=stream.next(s.value.type==='event' ? null : answer(s.value));
  }
  return s.value;
}

test('达旦加入答案回答，和卡普共用铁拳',()=>{
  const [g,p,,t]=table();
  assert.deepEqual([p.name,p.alias,p.pack,p.faction,p.hp,p.max,p.gender,p.ability,p.rarity],
    [general,'山贼','答案回答','民',3,3,'女','打','史诗']);
  assert.deepEqual(p.tags,['人类','哥亚王国']);
  assert.deepEqual(p.skills,['收容','铁拳','慈爱']);
  assert.equal(g.distance(p,t),1);
  p.hand=[card(),card('酒')];
  run(g.play(p,p.hand[0],[t],'铁拳'));
  assert.deepEqual([p.hand.length,t.hp,g.attacks],[0,2,1]);
});

test('收容仅其他角色可用，不接受装备或木牛存牌，取消不耗次数',()=>{
  const [g,p,q]=table();
  p.hand=[card()];
  assert.deepEqual(g.skillTargets(p,'收容'),[]);
  g.active=q;
  q.gear=[card('木牛流马')];
  q.cargo=[card()];
  assert.deepEqual(g.skillTargets(q,'收容'),[]);
  q.hand=[card()];
  assert.deepEqual(g.skillTargets(q,'收容'),[p]);
  run(g.activate(q,'收容',p),r=>{
    assert.deepEqual(r.options,q.hand);
    return null;
  });
  assert.equal(g.phaseUsed.has('收容'),false);
  assert.equal(q.hand.length,1);
  p.resting=true;
  assert.deepEqual(g.skillTargets(q,'收容'),[]);
  p.resting=false;
  p.skills=[];
  assert.deepEqual(g.skillTargets(q,'收容'),[]);
});

test('指梦允许达旦任选手牌，拼点仍比较原点数，交出后点数不变',()=>{
  const [g,p,q]=table();
  g.active=q;
  q.skills=['指梦'];
  const two=card('闪','2'),three=card('闪','3');
  p.hand=[two,three];
  run(g.offerDream(q),r=>{
    if (r.p===q) return 'K';
    assert.deepEqual(r.options,[two,three]);
    return two;
  });
  assert.ok(g.discard.includes(two));
  assert.equal(two.rank,'2');
  assert.ok(g.hasWine(q));
  q.hand=[card('闪','4')];
  assert.equal(run(g.compare(p,q,'夺刀'),r=>r.options[0]),false);
  assert.equal(three.rank,'3');
});

test('大佛只封达旦同花色的手牌，失去收容后按原点数封锁',()=>{
  const [g,p,q]=table();
  g.active=q;
  const seven=card(),heart=card('闪','6','♥');
  p.hand=[seven,heart];
  g.buddhaSeals=[{rank:'7',suit:'♥',exempt:[]}];
  assert.equal(g.blockedHand(p,seven),false);
  assert.equal(g.blockedHand(p,heart),true);
  p.skills=[];
  assert.equal(g.blockedHand(p,seven),true);
  assert.equal(seven.rank,'7');
});

test('收容以一批交给达旦，交牌者可摸等量或不摸，不与蒙士共用次数',()=>{
  for (const draw of [true,false]) {
    const [g,p,q,t]=table();
    g.active=q;
    t.skills=['蒙士'];
    const batch=[card('毒'),card('酒'),card()];
    const rest=card('药');
    q.hand=[...batch,rest];
    const received=[];
    g.afterHandGain=function*(target,cards) { received.push([target,cards]); };
    run(g.activate(q,'收容',p),r=>{
      assert.equal(r.p,q);
      if (r.type==='multi') {
        assert.deepEqual([r.min,r.count],[1,3]);
        return batch;
      }
      assert.deepEqual(p.hand,batch);
      return draw ? '发动' : null;
    });
    assert.deepEqual(p.hand,batch);
    assert.deepEqual([q.hp,p.hp,q.hand.length,q.hand[0]],[4,3,draw?4:1,rest]);
    assert.equal(received.length,draw?2:1);
    assert.equal(received[0][0],p);
    assert.deepEqual(received[0][1],batch);
    assert.deepEqual(g.skillTargets(q,'收容'),[]);
    assert.deepEqual(g.skillTargets(q,'蒙士'),[t]);
    run(g.playPhase(q));
    assert.deepEqual(g.skillTargets(q,'收容'),[p]);
  }
});

test('收容交出最后一张手牌，先结算自由，再决定是否摸牌',()=>{
  const [g,p,q]=table();
  g.active=q;
  q.skills=['自由'];
  q.hand=[card()];
  const prompts=[];
  run(g.activate(q,'收容',p),r=>{
    prompts.push(r.title);
    return r.type==='multi' ? r.options : null;
  });
  assert.deepEqual(prompts,['收容','自由','收容']);
  assert.equal(q.hand.length,0);
  assert.equal(p.hand.length,1);
});

test('慈爱任意分给一至三人，覆盖武器范围，铁拳照常生效，到回合结束才恢复',()=>{
  const [g,p,a,b,c,far]=table();
  p.gear=[card('麒麟弓')];
  const hand=[card(),card('酒'),card('药'),card('攻'),card()];
  p.hand=hand.slice();
  assert.equal(range(p),5);
  const choices=[[a,b,c],[hand[0],hand[1]],[hand[2]],[hand[3]]];
  const limits=[];
  run(g.activate(p,'慈爱',p),r=>{
    assert.ok(!r.options.includes(p));
    limits.push(r.count);
    return choices.shift();
  });
  assert.deepEqual(limits,[3,3,2,2]);
  assert.deepEqual([a.hand,b.hand,c.hand,p.hand],[hand.slice(0,2),[hand[2]],[hand[3]],[hand[4]]]);
  assert.equal(range(p),4);
  assert.equal(g.distance(p,far),3);
  assert.deepEqual(g.skillTargets(p,'慈爱'),[]);
  run(g.playPhase(p));
  assert.equal(range(p),4);
  assert.deepEqual(g.skillTargets(p,'慈爱'),[p]);
  run(g.activate(p,'慈爱',p),r=>r.options[0].hand ? [a] : r.options);
  assert.equal(range(p),1);
  assert.ok(g.inAttackRange(p,b) && !g.inAttackRange(p,c));
  p.gear=[card('方天画戟')];
  assert.equal(range(p),1);
  g.resetTurn();
  assert.equal(range(p),4);
});

test('慈爱可中途取消，不提前移动手牌，不消耗次数，回合结束清除范围',()=>{
  const [g,p,a,b]=table();
  const hand=[card(),card('酒')];
  p.hand=hand.slice();
  const answers=[[a,b],[hand[0]],null];
  run(g.activate(p,'慈爱',p),()=>answers.shift());
  assert.deepEqual(p.hand,hand);
  assert.equal(a.hand.length+b.hand.length,0);
  assert.ok(!g.phaseUsed.has('慈爱'));
  g.resolveTurn=function*() {
    run(g.activate(p,'慈爱',p),r=>r.options[0].hand ? [a] : r.options);
    assert.equal(range(p),2);
  };
  run(g.turn(p));
  assert.equal(range(p),1);
});

test('慈爱被反射的份额留在手中，范围只计算实际交出的张数',()=>{
  const [g,p,a,b,c]=table();
  c.skills=['镜世','反射'];
  a.mirror=true;
  const hand=[card(),card('酒'),card('攻')];
  p.hand=hand.slice();
  const choices=[[a,b],[hand[0]],hand.slice(1),'发动'];
  run(g.activate(p,'慈爱',p),()=>choices.shift());
  assert.deepEqual([p.hand,a.hand,b.hand],[[hand[0]],[],hand.slice(1)]);
  assert.equal(range(p),2);
});

test('人机能使用收容换牌，达旦能把多余手牌分给队友',()=>{
  const [g,p,q]=table();
  p.hand=Array.from({length:5},()=>card('攻'));
  g.attacks=1;
  const action=bot(g,{type:'play',p});
  assert.equal(action.skill,'慈爱');
  run(g.activate(p,action.skill,action.target),r=>bot(g,r));
  assert.equal(g.lord.hand.length,2);
  g.active=q;
  p.support=4;
  q.role='忠';
  q.hand=[card('攻'),card('酒')];
  const loan=bot(g,{type:'play',p:q});
  assert.equal(loan.skill,'收容');
  run(g.activate(q,loan.skill,loan.target),r=>bot(g,r));
  assert.deepEqual([p.hand.length,q.hand.length],[5,2]);
});

test('达旦人机先用现有射程打出杀，再将毒交给敌人、余牌交给队友',()=>{
  const [g,p,t]=table();
  t.support=-4;
  const poison=card('毒'),peach=card('药'),dodge=card();
  p.hand=[card('攻'),poison,peach,dodge,card('驳令'),card('驳令')];
  const first=bot(g,{type:'play',p});
  assert.equal(first.card.name,'攻');
  run(g.play(p,first.card,first.targets),r=>bot(g,r));
  assert.equal(t.hp,2);
  assert.equal(bot(g,{type:'play',p}).skill,'慈爱');
  run(g.activate(p,'慈爱',p),r=>bot(g,r));
  assert.deepEqual(t.hand,[poison]);
  assert.deepEqual(g.lord.hand,[card('驳令')]);
  assert.ok(p.hand.includes(peach) && p.hand.includes(dodge));
  assert.equal(p.hp,3);
});

test('达旦人机能用慈爱补足射程，留住最后一张杀或两张铁拳素材',()=>{
  for (const fist of [false,true]) {
    const [g,p,,,enemy]=table();
    for (const q of g.players.slice(1)) q.support=q===enemy ? -4 : 3;
    const poison=card('毒');
    p.hand=[poison,card('驳令'),...(fist ? [card('驳令'),card('驳令')] : [card('攻')])];
    assert.equal(g.distance(p,enemy),2);
    assert.equal(bot(g,{type:'play',p}).skill,'慈爱');
    run(g.activate(p,'慈爱',p),r=>bot(g,r));
    assert.equal(range(p),2);
    assert.deepEqual(enemy.hand,[poison]);
    const attack=bot(g,{type:'play',p});
    assert.equal(attack.mode,fist ? '铁拳' : undefined);
    assert.deepEqual(attack.targets,[enemy]);
    run(g.play(p,attack.card,attack.targets,attack.mode),r=>bot(g,r));
    assert.equal(enemy.hp,2);
  }
});

test('达旦人机用多余的闪打铁拳，保留一张闪，不给敌人可用的牌',()=>{
  const [g,p,t]=table();
  p.hand=[card(),card(),card()];
  const action=bot(g,{type:'play',p});
  assert.equal(action.mode,'铁拳');
  run(g.play(p,action.card,action.targets,action.mode),r=>bot(g,r));
  assert.deepEqual(p.hand,[card()]);
  assert.equal(t.hand.length,0);
});

test('达旦人机不会为藤甲挡住的杀强行交牌，队友能用收容循环余牌',()=>{
  const [g,p,,,enemy]=table();
  for (const q of g.players.slice(1)) q.support=q===enemy ? -4 : 3;
  enemy.gear=[card('藤甲')];
  p.hand=[card('攻'),card('驳令'),card('驳令')];
  assert.equal(bot(g,{type:'play',p}),null);
  p.hand.push(card('攻'),card('攻'),card('攻'));
  run(g.activate(p,'慈爱',p),r=>bot(g,r));
  const recipient=g.players.slice(1).find(q=>q.hand.length);
  assert.equal(recipient.hand.length,3);
  assert.notEqual(recipient,enemy);
  g.active=recipient;
  recipient.role='忠';
  p.support=4;
  g.attacks=1;
  const returned=recipient.hand.slice();
  assert.equal(bot(g,{type:'play',p:recipient}).skill,'收容');
  run(g.activate(recipient,'收容',p),r=>bot(g,r));
  assert.ok(returned.every(c=>p.hand.includes(c)));
  assert.equal(recipient.hand.length,3);
});
