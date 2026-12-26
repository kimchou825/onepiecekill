'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,validTargets}=require('../src/js/game');

const card=(name='闪')=>({name,rank:'8',suit:'♥'});
function table(role='主') {
  const g=new Game({general:'夏洛特·布蕾',role,random:()=>.32});
  for (const t of g.players) {
    t.hand=[];
    if (t.id) {
      t.skills=[];
      t.tags=['人类'];
      t.hp=t.max=4;
    }
  }
  const opening=g.run();
  assert.match(opening.next().value.text,/镜世/);
  g.phase='出牌';
  g.active=g.players[1];
  g.pile=Array.from({length:30},()=>card());
  return g;
}
function resolve(stream,answer=r=>r.title==='反射'?r.options?.[0]:null) {
  const requests=[];
  for (let item=stream.next(); !item.done; item=stream.next(answer(item.value))) {
    if (item.value.type!=='event') requests.push(item.value);
    assert.ok(requests.length<100);
  }
  return requests;
}
const prompts=items=>items.filter(r=>r.title==='反射');

test('布蕾开局全员有镜，双方用牌无视距离，座次、技能范围与防具仍有效',()=>{
  const g=table(),[b,p,,,,q]=g.players;
  assert.deepEqual([b.name,b.alias,b.pack,b.faction,b.ability,b.hp],['夏洛特·布蕾','镜子人','异世之旅','贼','特',4]);
  assert.equal(table('反').players[0].max,3);
  assert.ok(g.players.every(t=>g.hasMirror(t)));
  q.hand=[card()];
  p.skills=['寂静'];
  assert.equal(g.distance(p,q),4);
  assert.ok(!g.inAttackRange(p,q));
  assert.ok(g.silenceGroups(p).every(group=>!group.includes(q)));
  for (const name of ['攻','夺粮','断粮','互市']) assert.ok(g.plan(p,card(name)).targets.includes(q),name);
  q.gear=[card('藤甲')];
  assert.ok(g.plan(p,card('攻')).targets.includes(q));
  assert.equal(g.plan(p,card('攻')).blocked.get(q),'藤甲');
  assert.ok(g.plan(p,card('炎攻')).targets.includes(q));
  g.silence={owner:p,group:[p,b]};
  assert.ok(!g.plan(p,card('炎攻')).targets.includes(q));
  g.silence=null;
  resolve(g.damage(q,p));
  for (const name of ['炎攻','夺粮','断粮','互市']) assert.ok(!g.plan(p,card(name)).targets.includes(q),name);
  assert.ok(!g.plan(q,card('攻')).targets.includes(p));
});

test('流失体力、防止伤害不碎镜，实际伤害与传导分别碎镜，布蕾也会失镜',()=>{
  const g=table(),[b,p,q,r]=g.players;
  resolve(g.loseHp(q,1,'测试'));
  q.skills=['毛皮'];
  resolve(g.damage(q,p));
  assert.ok(g.hasMirror(q));
  assert.equal(b.hand.length,0);
  q.skills=[];
  q.linked=r.linked=b.linked=true;
  resolve(g.damage(q,p,1,'火'));
  assert.ok(!g.hasMirror(q) && !g.hasMirror(r) && !g.hasMirror(b));
  assert.equal(b.hand.length,3,'三人均碎镜');
  assert.ok(g.log.some(e=>e.text.includes('失去「镜」')));
  resolve(g.heal(q));
  assert.ok(!g.hasMirror(q));
});

test('镜镜让无镜的伤害来源重新有镜，恢复用牌距离特权，之后碎镜仍触发镜世',()=>{
  const g=table(),[b,p,q,,,r]=g.players;
  resolve(g.damage(p,q));
  assert.ok(!g.plan(p,card('攻')).targets.includes(r));
  assert.deepEqual(resolve(g.damage(b,p,2)),[]);
  assert.ok(g.hasMirror(p) && g.plan(p,card('攻')).targets.includes(r));
  assert.equal(b.hand.length,2);
  resolve(g.damage(b,p));
  assert.equal(g.log.filter(e=>e.text.includes('【镜镜】')).length,1);
  p.hand=[card('连营')];
  assert.equal(prompts(resolve(g.play(p,p.hand[0],[q,r]),()=>null)).length,1);
  resolve(g.damage(p,q));
  assert.ok(!g.hasMirror(p));
  assert.equal(b.hand.length,3);
});

test('镜镜只在布蕾实际受伤后给伤害来源镜，无来源、流失体力和防止伤害均不触发',()=>{
  const g=table(),[b,p,q]=g.players;
  p.mirror=false;
  resolve(g.damage(b,null));
  resolve(g.loseHp(b,1,'测试'));
  assert.ok(!g.hasMirror(p));
  assert.ok(!g.log.some(e=>e.text.includes('【镜镜】')));
  p.hand=[card('箭雨')];
  assert.equal(prompts(resolve(g.play(p,p.hand[0],[]))).length,1);
  assert.equal(b.hp,1,'布蕾已失镜，反射没有保护自己');
  assert.ok(g.hasMirror(p),'未被保护的布蕾受伤后给来源补镜');
  p.mirror=false;
  resolve(g.heal(b));
  b.linked=q.linked=true;
  resolve(g.damage(q,p,1,'火'));
  assert.ok(g.hasMirror(p) && !g.hasMirror(q));
});

test('镜世每次碎镜各摸一张，布蕾自身受伤也摸牌，无镜不再摸牌',()=>{
  const g=table(),[b,p]=g.players;
  resolve(g.damage(b,p,2));
  resolve(g.damage(b,p));
  assert.ok(!b.mirror && !g.hasMirror(b));
  assert.equal(b.hand.length,1);
  for (const t of g.players.slice(1)) {
    resolve(g.damage(t,b,2));
    resolve(g.damage(t,b));
    assert.equal(b.hand.length,t.id+1);
  }
  assert.equal(g.log.filter(e=>e.text.includes('因【镜世】 摸')).length,8);
});

test('镜世先结算濒死救援，之后摸牌照常触发摸到毒和回合外开国',()=>{
  const g=table(),[b,p,q,r]=g.players;
  const poison=card('毒');
  g.pile.push(poison);
  b.hand=[card('药')];
  q.hp=1;
  r.skills=['开国'];
  const gift=card('闪');
  r.hand=[gift];
  const prompts=resolve(g.damage(q,p),req=>{
    if (req.type==='event') return;
    if (req.type==='reply') {
      assert.equal(b.hand.length,1);
      assert.equal(g.pile.at(-1),poison);
      return req.options[0];
    }
    assert.equal(q.hp,1);
    if (req.title==='开国') {
      assert.equal(req.optional,false);
      return gift;
    }
    return null;
  });
  assert.deepEqual(prompts.map(r=>r.title || r.need),['药','摸到毒','开国']);
  assert.deepEqual(b.hand,[poison,gift]);
  assert.equal(r.cooking.length,1);
});

test('布蕾阵亡后其余角色保留镜世距离效果，反射停止',()=>{
  const g=table('反'),[b,p,q,,,r]=g.players;
  resolve(g.die(b,null));
  assert.ok(!g.winner && !g.hasMirror(b));
  assert.ok(g.plan(p,card('攻')).targets.includes(r));
  resolve(g.damage(p,q));
  assert.ok(!g.plan(p,card('攻')).targets.includes(r));
  assert.equal(b.hand.length,0);
  p.hand=[card('连营')];
  assert.equal(prompts(resolve(g.play(p,p.hand[0],[q,r]))).length,0);
  assert.ok(q.linked && r.linked);
});

test('反射只询问一次，群体手牌仅对有镜者无效，不询问他们响应，其他人正常结算',()=>{
  const g=table(),[b,p,q,r]=g.players;
  p.mirror=r.mirror=false;
  p.hand=[card('箭雨')];
  b.hand=[card()];
  const requests=resolve(g.play(p,p.hand[0],[]));
  assert.equal(requests.length,1);
  assert.equal(requests[0].p,b);
  assert.equal(requests[0].title,'反射');
  assert.deepEqual([b.hp,q.hp,r.hp],[4,4,3]);
  assert.equal(b.hand.length,0);
  assert.deepEqual(g.discard.map(c=>c.name),['闪','箭雨']);
});

test('单目标和持镜者用牌可放弃反射，无镜目标、存牌和自由虚拟牌不触发',()=>{
  for (const mode of ['one','mirror','none','cargo','virtual','decline']) {
    const g=table(),[b,p,q,r]=g.players;
    b.hand=[card()];
    p.mirror=mode==='mirror';
    if (mode==='none') q.mirror=r.mirror=false;
    const c=card('连营');
    if (mode==='virtual') c.freedom=true;
    else if (mode==='cargo') p.cargo=[c];
    else p.hand=[c];
    const targets=mode==='one'?[q]:[q,r];
    const asks=prompts(resolve(g.play(p,c,targets),()=>null));
    assert.equal(asks.length,Number(['one','mirror','decline'].includes(mode)),mode);
    assert.ok(targets.every(t=>t.linked));
  }
});

test('五谷丰登照原目标数亮牌，镜中角色跳过选牌，剩牌进入弃牌堆',()=>{
  const g=table(),[b,p,q]=g.players;
  p.mirror=q.mirror=false;
  b.hand=[card()];
  p.hand=[card('分粮')];
  const pools=[];
  const asks=resolve(g.play(p,p.hand[0],[]),r=>{
    if (r.title==='五谷丰登') pools.push(r.options.length);
    return r.options?.[0];
  });
  assert.equal(prompts(asks).length,1);
  assert.deepEqual(pools,[8,7]);
  assert.deepEqual([p.hand.length,q.hand.length,b.hand.length],[1,1,0]);
  assert.equal(g.discard.length,8);
  assert.equal(g.harvest,null);
});

test('方天画戟多目标杀被反射仍消耗杀次数，未被保护的目标不算唯一目标',()=>{
  const g=table(),[b,p,q]=g.players;
  p.mirror=q.mirror=false;
  b.hand=[card()];
  p.gear=[card('方天画戟')];
  p.hand=[card('攻')];
  q.skills=['藏子'];
  assert.ok(validTargets(g.plan(p,p.hand[0]),[b,q]));
  const asks=resolve(g.play(p,p.hand[0],[b,q]));
  assert.deepEqual(asks.map(r=>r.title),['反射']);
  assert.deepEqual([b.hp,q.hp,g.attacks],[4,3,1]);
});

test('寂静只数主动指定的旁人，自动获得静的自己不计数',()=>{
  for (const n of [1,2]) {
    const g=table(),[b,p,q]=g.players;
    b.hand=[card()];
    p.skills=['寂静'];
    p.mirror=q.mirror=false;
    const asks=resolve(g.offerSilence(p),r=>r.title==='寂静' ? r.options.find(a=>a.includes(b)&&a.length===n) : n===1?null:r.options?.[0]);
    assert.equal(prompts(asks).length,1);
    assert.ok(g.hasSilence(p));
    assert.equal(g.hasSilence(b),n===1);
    assert.equal(g.hasSilence(q),n===2);
  }
});

test('群体技能反射不退还代价，重量只让无镜邻居流失体力',()=>{
  const g=table(),[b,p,q]=g.players;
  p.mirror=q.mirror=false;
  b.hand=[card()];
  p.hand=[card(),card()];
  const asks=resolve(g.useFormSkill(p,'重量'),r=>r.type==='multi'?r.options.slice():r.options?.[0]);
  assert.equal(prompts(asks).length,1);
  assert.deepEqual([b.hp,q.hp,p.hand.length,g.discard.length],[4,3,0,3]);
  assert.ok(g.phaseUsed.has('重量'));
});

test('赎女反射后，被保护者不回血也不收牌，其份额留给发动者，阶段末仍结算',()=>{
  const g=table(),[b,p,q]=g.players;
  p.mirror=q.mirror=false;
  b.hand=[card()];
  b.hp=q.hp=2;
  resolve(g.ransom(p),r=>r.type==='multi' ? (r.count===2?[b,q]:r.options.slice(0,5)) : r.options?.[0]);
  assert.deepEqual([b.hp,q.hp,p.hand.length,b.hand.length,q.hand.length],[2,3,5,0,5]);
  assert.equal(g.ransomDue,true);
});

for (const count of [8,2]) {
  test(`大佛不指定目标，场上剩 ${count} 人时也不触发反射`,()=>{
    const g=table(),[b,p,q]=g.players;
    for (const t of g.players.slice(count)) t.alive=false;
    p.skills=['大佛'];
    q.mirror=false;
    g.pile.push({...card(),rank:'J'});
    b.hand=[card(),{...card(),suit:'♠',rank:'J'},{...card(),suit:'♦',rank:'4'}];
    const asks=resolve(g.offerBuddha(p));
    assert.equal(prompts(asks).length,0);
    assert.notEqual(b.exemptRound,g.round);
    assert.notEqual(b.redirectRound,g.round);
    assert.deepEqual(b.hand.map(c=>g.blockedHand(b,c)),[true,true,false]);
    assert.ok(g.matchesBuddha(p,card()));
    if (q.alive) {
      q.hand=[card()];
      assert.ok(g.blockedHand(q,q.hand[0]));
    }
  });
}

test('人机愿意保护自己免受群攻，且不会向静组外的布蕾泄露暗牌名',()=>{
  const g=table(),[b,p,q,r]=g.players;
  p.mirror=false;
  b.hand=[card()];
  p.hand=[card('伏兵')];
  assert.equal(prompts(resolve(g.play(p,p.hand[0],[]),req=>bot(g,req))).length,1);
  assert.equal(b.hp,4);
  g.round++;
  b.hand=[card()];
  g.silence={owner:p,group:[p,q,r]};
  p.hand=[card('连营')];
  const [ask]=prompts(resolve(g.play(p,p.hand[0],[q,r])));
  assert.match(ask.reason,/暗牌/);
  assert.doesNotMatch(ask.reason,/铁索/);
});

test('共处追加目标后才判断手牌目标数，反射不会撤回已结算的遇害',()=>{
  for (const marked of [true,false]) {
    const g=table(),[b,p]=g.players;
    b.hand=[card()];
    p.tags=['人鱼'];
    p.skills=['共处','遇害'];
    p.mirror=marked;
    p.hand=[card('整军')];
    const asks=resolve(g.play(p,p.hand[0],[]),r=>r.title==='共处'?b:r.options?.[0]);
    assert.equal(p.hp,3);
    assert.equal(p.hand.length,2);
    assert.equal(prompts(asks).length,1);
    assert.equal(b.hand.length,marked?1:0); // 遇害令有镜的乙姬碎镜，布蕾额外摸一张。
  }
});

test('解放复原和摸牌只计入未被反射的目标，限定技仍然消耗',()=>{
  const g=table(),[b,p,q]=g.players;
  b.hand=[card()];
  p.skills=['解放'];
  p.mirror=q.mirror=false;
  b.linked=q.linked=true;
  b.delays=[card('断粮')];
  q.delays=[card('围城')];
  resolve(g.offerLiberation(p),r=>r.title==='解放'?[b,q]:r.options?.[0]);
  assert.ok(p.used.has('解放'));
  assert.deepEqual([b.linked,q.linked,b.delays.length,q.delays.length,p.hand.length],[true,false,1,0,1]);
});

test('反射改指解放后，按新目标是否实际复原摸牌',()=>{
  for (const changed of [true,false]) {
    const g=table(),[b,p,q]=g.players;
    b.hand=[card()];
    p.skills=['解放'];
    q.linked=!changed;
    if (changed) b.delays=[card('断粮')];
    resolve(g.offerLiberation(p),r=>r.title==='解放'?[q]:r.options?.includes(b)?b:r.options?.[0]);
    assert.deepEqual([q.linked,b.delays.length,p.hand.length],[!changed,0,Number(changed)]);
  }
});

test('每轮各限一次，持镜者用牌也能反射，同轮两项须分别弃牌，轮内换人不刷新',()=>{
  const g=table(),[b,p,q,r]=g.players;
  const hand=card(),gear=card('诸葛连弩');
  b.hand=[hand]; b.gear=[gear];
  function cast(actor,targets,answer) {
    actor.hand=[card('连营')];
    return prompts(resolve(g.play(actor,actor.hand[0],targets),answer));
  }
  const redirect=req=>req.options?.[0]?.hand ? q : req.options?.[0];
  assert.equal(cast(p,[b],redirect).length,2);
  assert.ok(!b.linked && q.linked && g.discard.includes(hand));
  assert.equal(cast(p,[b,r]).length,1);
  assert.ok(!b.linked && !r.linked && g.discard.includes(gear));
  g.active=q;
  g.resetTurn();
  b.hand=[card()];
  assert.equal(cast(q,[b]).length,0);
  assert.equal(cast(q,[b,r]).length,0);
  g.round++;
  assert.equal(cast(q,[b],redirect).length,2);
  b.hand=[card()];
  assert.equal(cast(p,[b,r]).length,1);
});

test('无牌或取消弃牌保留反射次数，原目标无镜不触发，改指可反给持镜的出牌者',()=>{
  const g=table(),[b,p,q,r]=g.players;
  r.mirror=false;
  const cast=(target,pay)=>{
    p.hand=[card('攻')];
    return prompts(resolve(g.play(p,p.hand[0],[target]),req=>{
      if (req.title!=='反射') return null;
      if (req.options[0].hand) {
        assert.ok(!req.options.includes(r) && !req.options.includes(target));
        return p;
      }
      return pay ? req.options[0] : null;
    }));
  };
  assert.equal(cast(q,true).length,0);
  b.hand=[card()];
  assert.equal(cast(r,true).length,0);
  q.mirror=true;
  assert.equal(cast(q,false).length,2);
  assert.equal(q.hp,2);
  assert.equal(b.hand.length,2);
  assert.equal(cast(b,true).length,2);
  assert.deepEqual([b.hp,p.hp,b.hand.length],[4,3,2]); // 出牌者碎镜，布蕾摸一张。
});

test('布蕾失镜后仍可改指单目标技能，魅惑交牌与失去体力都改给新目标',()=>{
  const g=table(),[b,p,q,r]=g.players;
  b.mirror=false;
  b.hand=[card()];
  p.skills=['魅惑'];
  q.gender=r.gender='男';
  p.hand=[card()];
  resolve(g.activate(p,'魅惑',q),req=>req.title==='反射' ?
    req.options[0].hand ? r : req.options[0] : req.suggested);
  assert.deepEqual([q.hand.length,q.hp,r.hand.length,r.hp,b.hand.length],[0,4,1,3,0]);
  assert.ok(g.hasMirror(r));
});

test('护兄只在自己的出牌阶段弃置一张牌补镜，取消不计次，下个出牌阶段刷新',()=>{
  const g=table(),[b,p]=g.players;
  const ready=()=>g.skillTargets(b,'护兄').length;
  b.gear=[card('诸葛连弩')];
  b.mirror=false;
  assert.equal(ready(),0);
  g.active=b;
  assert.equal(ready(),1);
  resolve(g.activate(b,'护兄',b),()=>null);
  assert.equal(ready(),1);
  resolve(g.activate(b,'护兄',b),req=>req.options?.[0]);
  assert.ok(g.hasMirror(b) && !b.gear.length);
  resolve(g.damage(b,p));
  assert.ok(!g.hasMirror(b) && b.hand.length===1);
  assert.equal(ready(),0);
  const phase=g.playPhase(b);
  const move=phase.next().value;
  assert.deepEqual(bot(g,move),{skill:'护兄',target:b});
  resolve(g.activate(b,'护兄',b),req=>req.options?.[0]);
  assert.ok(!b.hand.length && g.mirrorReach(b,p));
});
