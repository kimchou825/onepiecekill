'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,limit,skills}=require('../src/js/game');
const {haki,previewPacks}=require('../src/js/hero-profiles');
const name='猫蝮蛇【月狮】';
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
}
function laugh(g,p,draw=false) {
  run(g.activate(p,'猫笑',p),r=>{
    if (r.type==='multi') return r.options.slice(0,2);
    if (r.type==='pick') return draw?'摸一张牌':'不摸牌';
  });
}

test('猫蝮蛇基础体力为四，船长加一点体力',()=>{
  const [,p]=setup();
  assert.deepEqual([p.pack,p.alias,p.gender,p.faction,p.rarity,p.ability,p.hp,p.max],
    ['生命游行','黑夜之王','男','民','史诗','斩',4,4]);
  assert.deepEqual(p.tags,['佐乌','毛茸茸公国','赤鞘九侠','毛皮族']);
  assert.equal(haki[name],'见武');
  assert.ok(!previewPacks.some(pack=>pack.heroes.some(h=>h.name===name)));
  assert.deepEqual(p.skills,['猫笑','月狮']);
  assert.deepEqual(p.derived,['月神','月力']);
  assert.match(skills.猫笑,/出牌阶段限一次/);
  const [g,lord]=setup('主');
  assert.deepEqual([lord.hp,lord.max],[5,5]);
  run(g.offerSulong(lord),r=>r.suggested);
  assert.deepEqual([lord.hp,lord.max],[6,6]);
});

test('猫笑仅自己出牌阶段可用，可取消，手牌与装备合计须有两张，弃置后可选是否摸牌',()=>{
  for (const draw of [true,false]) {
    const [g,p,q]=setup();
    p.hand=[card()];
    p.delays=[card('围城')];
    assert.deepEqual(g.skillTargets(p,'猫笑'),[]);
    p.gear=[card('仁王盾')];
    g.active=q;
    assert.deepEqual(g.skillTargets(p,'猫笑'),[]);
    g.active=p;
    g.phase='准备';
    assert.deepEqual(g.skillTargets(p,'猫笑'),[]);
    g.phase='出牌';
    run(g.activate(p,'猫笑',p),r=>{
      assert.deepEqual([r.optional,r.min,r.count],[true,2,2]);
      assert.deepEqual(r.options,[...p.hand,...p.gear]);
    });
    assert.equal(p.catLaugh,false);
    const cost=[...p.hand,...p.gear];
    laugh(g,p,draw);
    assert.ok(cost.every(c=>g.discard.includes(c)));
    assert.deepEqual([p.hand.length,p.gear.length,p.catLaugh,limit(p)],[Number(draw),0,true,Infinity]);
    p.hand.push(card(),card());
    assert.deepEqual(g.skillTargets(p,'猫笑'),[]);
    g.extraPlay=true;
    run(g.playPhase(p));
    assert.deepEqual(g.skillTargets(p,'猫笑'),[p]);
    assert.equal(limit(p),Infinity);
    g.resetTurn();
    assert.equal(limit(p),1);
    assert.deepEqual(g.skillTargets(p,'猫笑'),[p]);
  }
});

test('猫笑在出杀次数用完后仍可发动，四种杀无视防具并逐张计次，不能越过距离',()=>{
  for (const key of ['攻','雷攻','炎攻','刺攻']) {
    const [g,p,q,far]=setup();
    const slash=card(key);
    p.hand=[card(),card(),slash,card('攻')];
    q.gear=[card('仁王盾')];
    assert.ok(g.plan(p,slash).targets.includes(q));
    assert.equal(g.plan(p,slash).blocked.get(q),'仁王盾');
    g.attacks=1;
    laugh(g,p);
    assert.ok(!g.plan(p,slash).targets.includes(far));
    for (const c of p.hand.slice()) {
      assert.ok(g.plan(p,c).targets.includes(q));
      assert.equal(g.plan(p,c).blocked,undefined);
      run(g.play(p,c,[q]));
    }
    assert.deepEqual([q.hp,g.attacks],[2,3]);
    g.resetTurn();
    assert.equal(g.plan(p,slash).blocked.get(q),'仁王盾');
  }
});

test('猫笑无视八卦阵、白银狮子和藤甲，不影响手牌闪、护甲或雷伤免疫',()=>{
  for (const [gear,kind,hp] of [['八卦阵','无闪',3],['八卦阵','闪',4],['白银狮子','酒',2],
    ['藤甲','火',3],['藤甲','护甲',4],['仁王盾','橡胶',4]]) {
    const [g,p,q]=setup();
    const slash=card(kind==='火'?'炎攻':kind==='橡胶'?'雷攻':'攻');
    p.hand=[card(),card(),slash];
    q.gear=[card(gear)];
    if (kind==='闪') q.hand=[card()];
    if (kind==='护甲') q.armor=1;
    if (kind==='橡胶') q.skills=['橡胶'];
    if (kind==='酒') g.addWine(p);
    laugh(g,p);
    run(g.play(p,slash,[q]),r=>{
      assert.notEqual(r.title,'八卦阵');
      if (r.type==='reply') return r.options[0];
    });
    assert.deepEqual([q.hp,q.armor,q.hand],[hp,0,kind==='橡胶' ? [slash] : []],kind);
  }
});

test('月神先于猫笑，额外出牌阶段沿用猫笑无视防具，月神不计次，三疲后保留猫笑',()=>{
  const [g,p,,far]=setup();
  run(g.offerSulong(p));
  assert.equal(g.pile.length,20);
  run(g.offerSulong(p),r=>r.suggested);
  assert.deepEqual([p.hp,p.max,p.skills],[5,5,['猫笑','月神','月力']]);
  far.gear=[card('仁王盾')];
  p.hand=[card(),card()];
  p.hp=2;
  p.fatigue=1;
  g.pile.push(card('攻'));
  run(g.playPhase(p),r=>{
    if (r.title==='月神') {
      assert.equal(p.catLaugh,false);
      return [far];
    }
    if (r.type==='play' && !p.catLaugh) {
      assert.deepEqual([p.fatigue,far.hp],[2,4]);
      return {skill:'猫笑',target:p};
    }
    if (r.type==='multi') return r.options.slice(0,2);
    if (r.type==='pick') return '不摸牌';
  });
  assert.equal(p.catLaugh,true);
  g.extraPlay=true;
  g.pile.push(...['雷攻','刺攻','炎攻','攻','闪'].map(n=>card(n)));
  run(g.playPhase(p),r=>r.type==='multi'?[far]:null);
  assert.deepEqual([far.hp,g.attacks,p.hp,p.max,p.faceDown,p.skills],[2,0,1,4,true,['猫笑']]);
  assert.equal(p.catLaugh,true);
});

test('猫笑弃毒阵亡时停止结算',()=>{
  const [g,p]=setup();
  p.hp=1;
  p.hand=[card('毒'),card()];
  laugh(g,p,true);
  assert.deepEqual([p.alive,p.catLaugh,p.hand.length],[false,false,0]);
});

test('未获得或已经失去月神时，只要有杀就不发动猫笑，手动仍可发动',()=>{
  for (const kind of ['攻','炎攻','雷攻','刺攻']) {
    for (const moonState of ['未觉醒','已失去']) {
      const [g,p,q]=setup('反');
      q.support=5;
      q.gear=[card('八卦阵')];
      if (moonState==='已失去') {
        p.skills=['猫笑'];
        p.fatigue=3;
        g.attacks=1;
      }
      p.hand=[card(kind),card('拆营'),card('夺粮')];
      assert.notEqual(bot(g,{type:'play',p})?.skill,'猫笑');
      const request=g.activate(p,'猫笑',p).next().value;
      assert.equal(request.type,'multi');
      assert.equal(bot(g,request),null);
      laugh(g,p,true);
      assert.ok(p.catLaugh);
    }
  }
});

test('猫笑按实际牌名检查木牛存牌和视为杀的手牌，不受次数或有无目标影响',()=>{
  for (const kind of ['木牛流马','羽槛','桃变杀']) {
    const [g,p,q]=setup('反');
    p.hand=[card('拆营'),card('夺粮')];
    if (kind==='木牛流马') {
      p.gear=[card('木牛流马')];
      p.cargo=[card('刺攻')];
    } else if (kind==='羽槛') {
      q.skills=['羽槛'];
      p.hand.push(card('连营'));
    } else {
      g.peachesChanged=true;
      p.hand.push(card('药'));
    }
    g.attacks=1;
    for (const t of g.players.slice(1)) t.resting=true;
    assert.notEqual(bot(g,{p,type:'play'})?.skill,'猫笑');
    assert.equal(bot(g,g.activate(p,'猫笑',p).next().value),null);
  }
});

test('没有杀和月神时，人机用闲牌发动猫笑，保留闪、桃和防具',()=>{
  const [g,p]=setup('反');
  p.hand=['闪','药','拆营','夺粮'].map(n=>card(n));
  p.gear=[card('仁王盾')];
  g.pile.push(card('攻'));
  const action=bot(g,{p,type:'play'});
  assert.equal(action.skill,'猫笑');
  run(g.activate(p,'猫笑',p),r=>bot(g,r));
  assert.deepEqual(p.hand.map(c=>c.name),['闪','药','攻']);
  assert.equal(p.gear[0].name,'仁王盾');
  assert.equal(p.catLaugh,true);
});

test('没有杀时猫笑人机先用有价值的牌，代价不足时不拆最后一张闪',()=>{
  const [g,p]=setup('反');
  p.hand=[card('整军'),card('拆营'),card('夺粮')];
  assert.equal(bot(g,{p,type:'play'}).card.name,'整军');
  p.hand=[card('闪'),card('药'),card('毒'),card('拆营')];
  assert.equal(bot(g,g.activate(p,'猫笑',p).next().value),null);
});

test('月神先翻牌，有月神时人机可带杀发动猫笑，保留杀和救命牌',()=>{
  const [g,p,q]=setup('反');
  q.support=5;
  q.gear=[card('仁王盾')];
  p.skills=['猫笑','月神','月力'];
  p.hand=['攻','雷攻','药','拆营','夺粮'].map(n=>card(n));
  run(g.playPhase(p));
  assert.equal(p.fatigue,1);
  run(g.activate(p,'猫笑',p),r=>bot(g,r));
  assert.deepEqual(p.hand.map(c=>c.name),['攻','雷攻','药','闪']);
  assert.equal(p.catLaugh,true);
  assert.notEqual(bot(g,{type:'play',p})?.skill,'月神');
});

test('月神本阶段已发动仍算拥有，猫笑人机能在次数用完后继续出杀',()=>{
  const [g,p,q]=setup('反');
  q.support=5;
  p.skills=['猫笑','月神','月力'];
  p.hand=['攻','拆营','夺粮'].map(n=>card(n));
  run(g.playPhase(p));
  g.attacks=1;
  const action=bot(g,{p,type:'play'});
  assert.equal(action.skill,'猫笑');
  run(g.activate(p,action.skill,action.target),r=>bot(g,r));
  assert.equal(bot(g,{p,type:'play'}).card.name,'攻');
});
