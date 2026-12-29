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
  const [g,p,t,far]=table();
  assert.deepEqual([p.name,p.alias,p.pack,p.faction,p.hp,p.max,p.gender,p.ability,p.rarity],
    [general,'山贼','答案回答','民',3,3,'女','打','史诗']);
  assert.deepEqual(p.tags,['人类','哥亚王国']);
  assert.deepEqual(p.skills,['收容','铁拳','慈爱']);
  assert.equal(g.distance(p,t),1);
  p.hand=[card(),card('酒')];
  assert.equal(g.distance(p,far),2);
  assert.ok(!g.plan(p,p.hand[0],'铁拳').targets.includes(far));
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

test('慈爱须有三张手牌和三名不同的合法目标，取消不消耗次数',()=>{
  const [g,p,a,b,c]=table();
  p.hand=[card(),card('酒')];
  assert.deepEqual(g.skillTargets(p,'慈爱'),[]);
  p.hand.push(card('攻'));
  for (const t of g.players.slice(3)) t.resting=true;
  assert.deepEqual(g.skillTargets(p,'慈爱'),[]);
  c.resting=false;
  assert.deepEqual(g.skillTargets(p,'慈爱'),[p]);
  const hand=p.hand.slice(),answers=[[a,b,c],hand[0],hand[1],null];
  run(g.activate(p,'慈爱',p),r=>{
    if (r.type==='multi') {
      assert.deepEqual([r.min,r.count],[3,3]);
      assert.deepEqual(r.options,[a,b,c]);
    }
    return answers.shift();
  });
  assert.deepEqual(p.hand,hand);
  assert.ok(!g.phaseUsed.has('慈爱'));
  assert.throws(()=>run(g.activate(p,'慈爱',p),()=>[a,b,a]),/选择无效/);
});

test('慈爱各赠予一张，战象拦截、装备替换和公开毒都按赠予结算，范围固定为3',()=>{
  const [g,p,a,b,c,far]=table();
  p.gear=[card('麒麟弓')];
  a.gear=[card('战象')];
  b.gear=[card('藤甲')];
  const blocked=card(),armor=card('八卦阵'),poison=card('毒');
  p.hand=[blocked,armor,poison];
  const answers=[[a,b,c],blocked,armor,poison];
  run(g.activate(p,'慈爱',p),()=>answers.shift());
  assert.ok(g.discard.includes(blocked));
  assert.deepEqual([p.hand,a.hand,b.gear,c.hand],[[],[],[armor],[poison]]);
  assert.equal(p.hp,2);
  assert.equal(range(p),3);
  assert.equal(g.distance(p,far),4);
  assert.ok(!g.inAttackRange(p,far));
  p.hand=[card(),card(),card()];
  assert.deepEqual(g.skillTargets(p,'慈爱'),[]);
  g.resetTurn();
  assert.equal(range(p),5);
});

test('慈爱被反射的牌留在手中，即使全部被挡也固定范围为3',()=>{
  for (const all of [false,true]) {
    const [g,p,a,b,c]=table();
    c.skills=['镜世','反射'];
    c.mirror=true;
    c.hand=[card()];
    a.mirror=true;
    b.mirror=all;
    const hand=[card(),card('酒'),card('攻')];
    p.hand=hand.slice();
    const choices=[[a,b,c],...hand,c.hand[0]];
    run(g.activate(p,'慈爱',p),()=>choices.shift());
    assert.deepEqual(p.hand,all ? hand : [hand[0],hand[2]]);
    assert.deepEqual(b.hand,all ? [] : [hand[1]]);
    assert.equal(range(p),3);
  }
});

test('人机不给敌方达旦送毒，阵营不明时保留唯一的杀，不给翻面或手牌充足的达旦补牌',()=>{
  const [g,p,q]=table();
  g.active=q;
  q.role='忠';
  g.attacks=1;
  q.hand=[card('攻'),card('毒'),card('闪'),card('药')];
  const act=()=>bot(g,{type:'play',p:q})?.skill;
  for (const signal of [-4,0,1]) {
    p.support=signal;
    assert.notEqual(act(),'收容');
  }
  p.support=4;
  p.faceDown=true;
  assert.notEqual(act(),'收容');
  p.faceDown=false;
  p.hand=Array.from({length:5},()=>card());
  assert.notEqual(act(),'收容');
  p.hand=[];
  assert.equal(act(),'收容');
  run(g.activate(q,'收容',p),r=>bot(g,r));
  assert.deepEqual(p.hand,[card('攻')]);
  assert.equal(q.hand.length,4);
});

test('收容对身份不明的达旦只给一张低价值牌，按公开行动判断敌友',()=>{
  const [g,p,q]=table();
  g.active=q;
  q.role='忠';
  g.attacks=1;
  q.hand=[card('攻'),card('攻'),card('闪'),card('药'),card('毒')];
  const help=()=>bot(g,{type:'play',p:q})?.skill;
  p.support=-1;
  assert.notEqual(help(),'收容');
  p.support=0;
  p.role='反';
  assert.equal(help(),'收容');
  p.role='忠';
  assert.equal(help(),'收容');
  run(g.activate(q,'收容',p),r=>bot(g,r));
  assert.deepEqual(p.hand,[card('攻')]);
  assert.equal(q.hand.length,5);
});

test('队友可循环溢出牌，达旦已有三张时只给余牌，最多补到五张',()=>{
  const [g,p,q]=table();
  g.active=q;
  p.support=4;
  p.hand=[card(),card(),card()];
  q.role='忠';
  g.attacks=1;
  q.hand=Array.from({length:q.hp},()=>card('攻'));
  assert.notEqual(bot(g,{type:'play',p:q})?.skill,'收容');
  q.hand.push(card('攻'),card('攻'),card('攻'));
  assert.equal(bot(g,{type:'play',p:q}).skill,'收容');
  run(g.activate(q,'收容',p),r=>bot(g,r));
  assert.equal(p.hand.length,5);
  assert.equal(q.hand.length,7);
});

test('达旦人机能用慈爱补足射程，留住最后一张杀或两张铁拳素材',()=>{
  for (const fist of [false,true]) {
    const [g,p,,,enemy]=table();
    for (const q of g.players.slice(1)) q.support=q===enemy ? -4 : 3;
    p.hand=[card('驳令'),card('驳令'),card('驳令'),...(fist ? [card('驳令'),card('驳令')] : [card('攻')])];
    assert.equal(g.distance(p,enemy),3);
    assert.equal(bot(g,{type:'play',p}).skill,'慈爱');
    run(g.activate(p,'慈爱',p),r=>bot(g,r));
    assert.equal(range(p),3);
    assert.deepEqual(enemy.hand,[]);
    assert.equal(g.players.slice(1).filter(t=>t.hand.length===1).length,3);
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
