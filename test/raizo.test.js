'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game}=require('../src/js/game');

const card=(name='闪',suit='♦',rank='7')=>({name,suit,rank});
function setup() {
  const g=new Game({general:'雷藏',role:'忠',random:()=>.32});
  for (const p of g.players) {
    if (p.id) { p.skills=[]; p.hp=p.max=4; }
    p.hand=[];
  }
  g.active=g.players[1];
  g.phase='出牌';
  g.pile=Array.from({length:15},()=>card());
  return [g,...g.players];
}
function run(stream,answer=()=>null) {
  let step=stream.next();
  while (!step.done) step=stream.next(step.value.type==='event' ? null : answer(step.value));
  return step.value;
}

test('雷藏开放选用，缚身禁止乐、兵粮指定和移入，不妨碍闪电',()=>{
  const [g,p,q,t]=setup();
  assert.deepEqual([p.alias,p.pack,p.faction,p.hp,p.gender,p.ability,p.rarity],
    ['雾之雷藏','囚徒困境','民',3,'男','特','史诗']);
  assert.deepEqual(p.tags,['和之国','佐乌','人类','赤鞘九侠','能力者']);
  assert.deepEqual(p.skills,['卷卷','缚身','忍术']);
  for (const name of ['围城','断粮']) {
    const c=card(name);
    q.hand=[c];
    assert.ok(!g.plan(q,c).targets.includes(p));
    assert.throws(()=>run(g.play(q,c,[p])),/不能指定/);
    assert.deepEqual(q.hand,[c]);
    t.delays=[c];
    assert.ok(!g.movableDelays(q).some(m=>m.targets.includes(p)));
  }
  assert.ok(g.canTarget(q,p,'落雷'));
});

test('卷卷限刚入堆的这一批，弃装备取一张，跨回合不重置，下一轮可再发动',()=>{
  const [g,p,q,t]=setup();
  const old=card(),a=card('攻'),b=card('药'),cost=card('青釭剑');
  g.discard.push(old);
  q.hand=[a,b]; p.gear=[cost];
  run(g.drop(q,[a,b]),req=>{
    assert.equal(req.title,'卷卷');
    if (req.options.includes(cost)) return cost;
    assert.deepEqual(req.options,[a,b]);
    return b;
  });
  assert.deepEqual(p.hand,[b]);
  assert.deepEqual(p.gear,[]);
  assert.deepEqual(g.discard,[old,a,cost]);
  g.active=t; g.resetTurn();
  const c=card('闪');
  t.hand=[c];
  run(g.reply(t,'闪','响应',q),req=>{
    assert.equal(req.type,'reply');
    return c;
  });
  g.round++;
  const d=card('整军');
  t.hand=[d];
  run(g.play(t,d,[]),req=>req.options[0]);
  assert.deepEqual(p.hand,[d]);
  assert.deepEqual(g.discard,[old,a,cost,c,b]);
});

test('卷卷不取本人回合、穿越移除或虚拟牌，放弃不消耗次数',()=>{
  const [g,p,q]=setup();
  p.hand=[card()];
  const skip=()=>assert.fail('不应询问');
  g.active=p;
  run(g.discardCards([card()]),skip);
  g.active=q;
  q.skills=['穿越'];
  q.hand=[card()];
  run(g.drop(q,q.hand.slice()),skip);
  assert.equal(g.removed.length,1);
  q.gear=[{name:'藤甲',writing:true}];
  run(g.drop(q,q.gear.slice()),skip);
  run(g.discardCards([card()]));
  const c=card('酒');
  run(g.discardCards([c]),r=>r.options[0]);
  assert.deepEqual(p.hand,[c]);
});

test('卷卷可盲取寂静暗牌，选择和回放不泄露，入手后牌面可见',()=>{
  const [g,p,q]=setup();
  const poison=card('毒'),cost=card('攻');
  g.silence={owner:q,group:[q]};
  p.hand=[cost]; q.hand=[poison];
  run(g.drop(q,[poison]),r=>{
    if (r.options.includes(poison)) {
      assert.deepEqual(r.labels,['暗牌 1']);
      assert.ok(g.isHidden(poison,p));
    }
    return r.options[0];
  });
  assert.deepEqual(p.hand,[poison]);
  assert.ok(!g.isHidden(poison,p));
  assert.ok(g.log.every(e=>!e.text.includes('毒')));
  assert.deepEqual([p.hp,q.hp],[3,4]);
});

test('卷卷取走死亡弃牌后，藏子仅交付仍在弃牌堆里的手牌',()=>{
  const [g,p,q,t]=setup();
  const a=card('药'),b=card('攻');
  p.hand=[card()];
  q.skills=['藏子']; q.hand=[a,b];
  run(g.die(q,null),r=>r.title==='卷卷'?r.options[0]:t);
  assert.deepEqual(p.hand,[a]);
  assert.deepEqual(t.hand,[b]);
});

test('缚身先检查本回合造成的实际伤害，然后能选其他来源造成伤害的角色，牌离场恢复印刷牌',()=>{
  const [g,p,q,r,t,u,v]=setup();
  g.active=p;
  run(g.damage(q,r));
  run(g.loseHp(t,1,'毒'));
  run(g.offerBinding(p),()=>assert.fail('未造成伤害'));
  run(g.damage(r,p));
  u.skills=['佛陀'];
  v.delays=[card('围城')];
  run(g.damage(u,p));
  run(g.damage(v,p));
  const top=card('毒','♠','3');
  g.pile.push(top);
  g.phase='结束';
  run(g.offerBinding(p),req=>{
    assert.equal(req.title,'缚身');
    assert.deepEqual(req.options,[q,r]);
    return q;
  });
  assert.equal(p.hp,2);
  assert.equal(q.delays.length,1);
  assert.deepEqual([q.delays[0].name,q.delays[0].suit,q.delays[0].rank],['围城','♠','3']);
  run(g.take(p,q,'夺粮'),()=>q.delays[0]);
  assert.equal(p.hand[0],top);
  assert.equal(q.delays.length,0);
  g.resetTurn();
  run(g.offerBinding(p),()=>assert.fail('跨回合不可用'));
});

test('缚身在结束阶段发动，体力流失至濒死未救活就不取牌堆顶',()=>{
  for (const hp of [1,3]) {
    const [g,p,q]=setup();
    p.hp=hp;
    const slash=card('攻');
    p.hand=[slash];
    let offered=false;
    run(g.turn(p),req=>{
      if (req.type==='play' && p.hand.includes(slash)) return {card:slash,targets:[q]};
      if (req.type==='discard') return p.hand.slice(0,req.count);
      if (req.title==='缚身') {
        assert.equal(g.phase,'结束');
        offered=true;
        return q;
      }
      return null;
    });
    assert.ok(offered);
    assert.equal(p.alive,hp>1);
    assert.equal(g.pile.length,hp===1?13:12);
    assert.equal(q.delays.length,hp===1?0:1);
  }
});

test('忍术强制亮第二张，改判与保留只结算一次乐师，未采用的牌先入堆',()=>{
  for (const replace of [true,false]) {
    const [g,p,q]=setup();
    const a=card('攻','♥'),b=card('药','♦');
    q.skills=['乐师'];q.hp=2;
    g.pile.push(b,a);
    let asked=0;
    const result=run(g.judge(q,'八卦阵'),req=>{
      assert.equal(req.p,p);
      assert.equal(req.title,'忍术');
      assert.deepEqual(req.options,[a,b]);
      assert.ok(!g.discard.length);
      asked++;
      return replace?b:a;
    });
    assert.equal(asked,1);
    assert.equal(result,replace?b:a);
    assert.deepEqual(g.discard,replace?[a,b]:[b,a]);
    assert.deepEqual([q.hp,q.hand.length],replace?[2,1]:[3,0]);
  }
});

test('忍术改判灵魂时只有生效牌成为魂，另一张可被卷卷取得',()=>{
  const [g,p,q]=setup();
  const a=card('攻','♥'),b=card('药','♦'),cost=card();
  q.skills=['灵魂','乐师']; q.hp=0; q.souls=[card('攻','♥')];
  p.hand=[cost]; g.pile.push(b,a);
  run(g.die(q,p),req=>req.title==='忍术'?b:req.options[0]);
  assert.ok(q.alive && q.resting);
  assert.equal(q.souls.at(-1),b);
  assert.deepEqual(q.hand.length,1);
  assert.deepEqual(p.hand,[a]);
  assert.deepEqual(g.discard,[cost]);
});

test('忍术每跳过一个阶段摸一张，翻面跳过整个回合不按多个阶段计算',()=>{
  const [g,p,q]=setup();
  q.faceDown=true;
  run(g.turn(q));
  assert.equal(p.hand.length,0);
  q.delays=[card('围城'),card('断粮')];
  run(g.turn(q),r=>r.title==='忍术'?r.options[1]:null);
  assert.ok(g.skipDraw && g.skipPlay);
  assert.equal(p.hand.length,2);
  assert.equal(q.hand.length,0);
});

test('判定只剩最后一张牌时不把原判定洗回，正常按原牌结算',()=>{
  const [g,p,q]=setup();
  const last=card('药','♥');
  g.pile=[last];
  const actual=run(g.judge(q,'八卦阵'),()=>assert.fail('没有第二张'));
  assert.equal(actual,last);
  assert.deepEqual(g.discard,[last]);
  assert.ok(g.peachesChanged && !g.winner && p.alive);
});

test('忍术替换闪电判定只结算一次，按最终点数触发雷电伤害',()=>{
  const [g,p,q]=setup();
  const miss=card('闪','♥','4'),hit=card('攻','♠','2'),delay=card('落雷');
  g.pile.push(hit,miss);
  g.phase='判定';
  run(g.resolveDelay(q,delay),r=>r.title==='忍术'?hit:null);
  assert.equal(q.hp,1);
  assert.deepEqual(g.discard,[miss,hit,delay]);
  assert.deepEqual(p.hand,[]);
});

test('缚身的牌仍可被无懈可击，结算后弃置原牌，牌堆顶是毒也不流失额外体力',()=>{
  const [g,p,q]=setup();
  g.active=p;
  run(g.damage(q,p));
  const top=card('毒'),counter=card('驳令');
  g.pile.push(top);
  g.phase='结束';
  run(g.offerBinding(p),()=>q);
  g.active=q;
  g.phase='判定';
  q.hand=[counter];
  run(g.resolveDelay(q,q.delays.pop()),r=>r.type==='reply'?counter:null);
  assert.equal(p.hp,2);
  assert.equal(g.skipPlay,false);
  assert.deepEqual(g.discard,[counter,top]);
});
