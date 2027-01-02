'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,generals,bot}=require('../src/js/game');

const card=(name='闪',suit='♦',rank='7')=>({name,suit,rank});
function setup(role='忠') {
  const g=new Game({general:'福禄寿',role,random:()=>.32});
  for (const p of g.players) {
    if (p.id) { p.skills=[]; p.hp=p.max=4; }
    p.hand=[];
  }
  g.active=g.players[0];
  g.phase='出牌';
  g.pile=Array.from({length:20},()=>card());
  return [g,...g.players];
}
function run(stream,answer=()=>null) {
  let step=stream.next();
  while (!step.done) step=stream.next(step.value.type==='event' ? null : answer(step.value));
  return step.value;
}

test('福禄寿进入囚徒困境，船长体力上限加一',()=>{
  for (const role of ['主','忠','反','内']) {
    const [,p]=setup(role);
    assert.deepEqual([p.alias,p.pack,p.faction,p.baseHp,p.gender,p.ability,p.rarity],
      ['御庭番众队长','囚徒困境','民',4,'男','打','稀有']);
    assert.deepEqual([p.hp,p.max],role==='主' ? [5,5] : [4,4]);
    assert.deepEqual(p.tags,['百兽海贼团','御庭番众','和之国','人类']);
    assert.deepEqual(p.skills,['垂击','禁锢','假投','愚忠','御庭']);
  }
});

test('忠臣福禄寿在三人残局会攻击曾持续帮助船长的对手',()=>{
  const [g,p]=setup();
  const opponent=g.players.find(t=>t.role==='内');
  const ally=g.players.find(t=>t!==p && t.role==='忠');
  for (const t of g.players) t.alive=[g.lord,p,opponent,ally].includes(t);
  opponent.support=ally.support=5;
  p.hand=[card('炎攻')];
  const play=()=>bot(g,{type:'play',p});
  assert.equal(play(),null);
  ally.alive=false;
  assert.equal(play()?.targets[0],opponent);
  opponent.role='反';
  assert.equal(play()?.targets[0],opponent);
});

test('禁锢只在杀确实造成伤害后发动，普通伤害、闪避、受保护的目标均不询问',()=>{
  const [g,p,q]=setup();
  const cost=card('酒');
  p.hand=[cost];
  run(g.damage(q,p),()=>assert.fail('非杀伤害'));
  q.hand=[card()];
  run(g.strike(p,q,'攻',1,card('攻')),req=>{
    assert.equal(req.type,'reply');
    return req.options[0];
  });
  q.skills=['缚身'];
  run(g.strike(p,q,'攻',1,card('攻')),()=>assert.fail('不能成为乐不思蜀目标'));
  assert.equal(q.hp,2);
  assert.deepEqual(p.hand,[cost]);
  assert.deepEqual(p.delays,[]);
});

test('禁锢两张牌各自保留花色点数，离场后恢复原牌，牌堆顶的毒不扣血',()=>{
  const [g,p,q,r]=setup();
  const cost=card('闪','♣','Q'),top=card('毒','♠','2');
  p.hand=[cost];
  g.pile.push(top);
  run(g.damage(q,p,1,'普通',{slash:'攻'}),req=>req.options[0]);
  assert.equal(p.hp,4);
  assert.deepEqual(p.hand,[]);
  assert.deepEqual([q,p].map(t=>t.delays.map(c=>[c.name,c.suit,c.rank])),
    [[['围城','♣','Q']],[['围城','♠','2']]]);
  run(g.take(r,q,'夺粮'),()=>q.delays[0]);
  assert.equal(r.hand[0],cost);
  run(g.drop(p,[p.delays[0]]));
  assert.equal(g.discard.at(-1),top);
});

test('假投摸牌并交牌，更新当前势力和完整特征，不改变身份、性别、技能及图鉴',()=>{
  const [g,p,q]=setup();
  const original=generals.find(h=>h.name==='福禄寿');
  const printed=original.tags.slice();
  const armor=card('仁王盾');
  p.gear=[armor];
  q.faction='军'; q.tags=['海军','人类']; q.gender='女';
  g.active=q;
  run(g.damage(p,q),req=>req.options.includes(armor)?armor:req.options[0]);
  assert.deepEqual([p.hp,p.hand.length,p.gear.length],[3,1,0]);
  assert.deepEqual(q.hand,[armor]);
  assert.deepEqual([p.faction,p.tags,p.role,p.gender,p.skills],['军',['海军','人类'],'忠','男',original.skills]);
  assert.notEqual(p.tags,q.tags);
  assert.equal(original.faction,'民');
  assert.deepEqual(original.tags,printed);
});

test('垂击消耗两张手牌，无距离限制，占用正常次数，即使连弩也每回合限一次',()=>{
  const [g,p,,,far]=setup();
  p.hand=[card(),card('酒')];
  assert.ok(!g.inAttackRange(p,far));
  assert.ok(g.plan(p,p.hand[0],'垂击').targets.includes(far));
  run(g.play(p,p.hand[0],[far],'垂击'));
  assert.deepEqual([p.hand.length,far.hp,g.attacks,p.hammerUsed],[0,3,1,true]);
  p.hand=[card('攻'),card()];
  assert.ok(g.plan(p,p.hand[0]).reason);
  p.gear=[card('诸葛连弩')];
  assert.ok(g.canAttackAgain(p));
  assert.ok(!g.modes(p,p.hand[0]).includes('垂击'));
  g.resetTurn();
  assert.ok(g.modes(p,p.hand[0]).includes('垂击'));
  g.attacks=1;
  p.gear=[];
  assert.ok(!g.modes(p,p.hand[0]).includes('垂击'));
});

test('垂击不能当作打出，借刀要求使用杀时可用，消极仍禁用',()=>{
  const [g,p,q]=setup();
  g.active=q;
  p.hand=[card(),card()];
  for(const reason of ['南蛮入侵','决斗']) {
    assert.equal(run(g.reply(p,'攻',reason,q),()=>assert.fail('不能当杀打出')),false);
  }
  g.negative=p;
  assert.equal(run(g.reply(p,'攻','借刀杀人',q,{forced:true}),()=>assert.fail('消极')),false);
  g.negative=null;
  const used=run(g.reply(p,'攻','借刀杀人',q,{forced:true}),req=>req.options[0]);
  assert.equal(used.name,'攻');
  assert.equal(p.hammerUsed,true);
  assert.equal(p.hand.length,0);
});

test('垂击按两张手牌的颜色判断仁王盾，不能越过藤甲',()=>{
  const [g,p,q]=setup();
  p.hand=[card('闪','♠'),card('酒','♣')];
  q.gear=[card('仁王盾')];
  const plan=()=>g.plan(p,p.hand[0],'垂击');
  assert.ok(plan().targets.includes(q));
  assert.equal(plan().blocked.get(q),'仁王盾');
  p.hand.push(card('闪','♥'));
  assert.equal(plan().blocked,undefined);
  q.gear=[card('藤甲')];
  assert.ok(plan().targets.includes(q));
  assert.equal(plan().blocked.get(q),'藤甲');
});

test('禁锢先检查受伤角色，自己已有乐仍可用，不动牌堆顶',()=>{
  const [g,p,q]=setup();
  const existing=card('围城'),top=g.pile.at(-1);
  p.delays.push(existing);
  p.hand=[card('酒'),card()];
  run(g.damage(q,p,1,'普通',{slash:'攻'}),req=>req.options[0]);
  assert.deepEqual(p.delays,[existing]);
  assert.equal(q.delays[0].name,'围城');
  assert.equal(g.pile.at(-1),top);
  run(g.damage(q,p,1,'普通',{slash:'攻'}),()=>assert.fail('不能重复指定已有乐的目标'));
  assert.equal(p.hand.length,1);
});

test('假投只给势力与全部特征相同的角色加伤，不看顺序，再次发动覆盖',()=>{
  const [g,p,q,r,s,t]=setup();
  q.faction=r.faction=s.faction='军';
  q.tags=['人类','海军']; r.tags=['海军','人类']; s.tags=['海军'];
  t.faction='政'; t.tags=q.tags.slice();
  run(g.damage(p,q),req=>req.options[0]);
  g.resetTurn();
  for (const target of [q,r,s,t]) run(g.damage(target,p));
  assert.deepEqual([q.hp,r.hp,s.hp,t.hp],[2,2,3,3]);
  run(g.damage(p,s),req=>req.options[0]);
  assert.deepEqual(p.tags,['海军']);
  run(g.damage(q,p)); run(g.damage(s,p));
  assert.deepEqual([q.hp,s.hp],[1,1]);
});

test('无来源闪电命中后假投可摸牌，清空势力和特征，仍可再次假投',()=>{
  const [g,p,q]=setup('主');
  g.pile.push(card('闪','♠','3'));
  run(g.resolveDelay(p,card('落雷')),req=>{
    assert.equal(req.title,'假投');
    return req.options[0];
  });
  assert.deepEqual([p.hp,p.hand.length,p.faction,p.tags,p.role],[2,1,'',[],'主']);
  p.hp=3;
  run(g.loseHp(p,1,'测试'),()=>assert.fail('流失不触发假投'));
  run(g.damage(p,q),req=>req.options[0]);
  assert.deepEqual([p.faction,p.tags],[q.faction,q.tags]);
});

test('御庭仅船长对有任一指定特征的角色使用桃，自己须两项都没有',()=>{
  for (const role of ['主','忠']) {
    const [g,p,q]=setup(role);
    for (const own of [[],['大蛇'],['御庭番众'],['大蛇','御庭番众']]) {
      p.tags=own;
      for (const tags of [[],['大蛇'],['御庭番众'],['大蛇','御庭番众']]) {
        q.tags=tags; q.hp=1;
        run(g.usePeach(p,q));
        assert.equal(q.hp,role==='主' && !own.length && tags.length ? 3 : 2);
      }
    }
  }
});

test('黑炭大蛇的图鉴标签可触发御庭，假投复制大蛇后福禄寿不再满足自身条件',()=>{
  const lineup=['福禄寿','黑炭大蛇','户子','随机','随机','随机','随机','随机']
    .map((general,i)=>({general,role:i===0 ? '主' : '随机'}));
  const g=new Game({lineup,human:0,random:()=>.32});
  const [p,orochi,toko]=g.players;
  for (const other of g.players.slice(3)) other.skills=[]; // 其他角色的得牌触发不参与假投测试。
  g.active=p;
  g.phase='出牌';
  g.pile=[card(),card()];
  const copy=source=>run(g.offerDefection(p,source),req=>req.options[0]);
  copy(toko);
  orochi.hp=0;
  run(g.usePeach(p,orochi));
  assert.equal(orochi.hp,2);
  copy(orochi);
  assert.ok(p.tags.includes('大蛇'));
  run(g.usePeach(p,orochi));
  assert.equal(orochi.hp,3);
});

test('黑炭大蛇担任船长时，福禄寿开局即可因愚忠跳过判定',()=>{
  const lineup=['黑炭大蛇','福禄寿',...Array(6).fill('随机')]
    .map((general,i)=>({general,role:i===0 ? '主' : '随机'}));
  const g=new Game({lineup,human:1,random:()=>.32});
  const p=g.players[0];
  assert.equal(p.name,'福禄寿');
  assert.equal(g.lord.name,'黑炭大蛇');
  assert.equal(g.skipsJudgment(p),true);
});

test('愚忠按当前势力比较，保留判定牌并触发忍术，假投改势力后再判定',()=>{
  const [g,p,ninja,t]=setup();
  ninja.skills=['忍术'];
  g.lord.faction='民';
  const delayed=card('围城');
  p.delays=[delayed];
  run(g.turn(p));
  assert.deepEqual(p.delays,[delayed]);
  assert.equal(ninja.hand.length,2);
  assert.ok(!g.skipPlay);
  const source=[ninja,t].find(x=>x!==g.lord);
  source.faction='军';
  run(g.offerDefection(p,source),r=>r.options[0]);
  assert.equal(p.faction,'军');
  const before=ninja.hand.length;
  run(g.turn(p));
  assert.equal(p.delays.length,0);
  assert.ok(g.skipPlay);
  assert.equal(ninja.hand.length,before+2);
});

test('福禄寿自己是船长也跳过判定，空判定区照常触发忍术，翻面跳过回合不触发',()=>{
  const [g,p,q]=setup('主');
  q.skills=['忍术'];
  run(g.turn(p));
  assert.equal(q.hand.length,1);
  p.faceDown=true;
  run(g.turn(p));
  assert.equal(q.hand.length,1);
});

test('愚忠只让非船长跳过弃牌，保留超限手牌，后续正常回合仍需弃牌',()=>{
  for (const role of ['主','忠','反','内']) {
    const [g,p]=setup(role);
    g.lord.faction=p.faction;
    p.hand=Array.from({length:6},()=>card());
    const answer=r=>r.type==='discard'?r.p.hand.slice(0,r.count):null;
    run(g.turn(p),answer);
    assert.equal(p.hand.length,role==='主'?p.max:8);
    if (role==='主') continue;
    g.lord.faction='军';
    run(g.turn(p),answer);
    assert.equal(p.hand.length,p.max);
  }
});

test('愚忠在异势力跳摸牌或出牌时跳过弃牌，多个阶段被跳过也只跳一次弃牌',()=>{
  for (const delays of [['围城'],['断粮'],['围城','断粮']]) {
    const [g,p,ninja]=setup();
    g.lord.faction='军';
    ninja.skills=['忍术'];
    p.delays=delays.map(name=>card(name));
    p.hand=Array.from({length:6},()=>card());
    run(g.turn(p));
    assert.equal(ninja.hand.length,delays.length+1);
    assert.equal(p.hand.length,delays.includes('断粮')?6:8);
  }
});
