'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,deck,validTargets}=require('../src/js/game');

const card=name=>({...deck.find(c=>c.name===name)});
function table(role='主') {
  const g=new Game({role,random:()=>0.35});
  for (const t of g.players) {
    t.hand=[];
    t.skills=[];
    t.hp=t.max=4;
  }
  const [p,q,r,s]=g.players;
  g.active=p;
  g.phase='出牌';
  const play=()=>{
    const choice=bot(g,{type:'play',p});
    if (choice) assert.ok(validTargets(g.plan(p,choice.card,choice.mode),choice.targets));
    return choice;
  };
  const run=stream=>{
    let result=stream.next();
    while (!result.done) result=stream.next(bot(g,result.value));
    return result.value;
  };
  const use=()=>{
    const {card,targets,mode}=play();
    run(g.play(p,card,targets,mode));
  };
  return {g,p,q,r,s,play,run,use};
}

test('人机不浪费杀、酒或群攻打已知免疫目标，刺杀可打藤甲，暗置防具不泄漏',()=>{
  const {g,p,q,play}=table();
  for (const t of g.players.slice(2)) t.alive=false;
  q.support=-4;
  const armor=card('藤甲'),slash=card('攻');
  q.gear=[armor];
  p.hand=[slash,card('酒'),card('伏兵'),card('箭雨')];
  assert.equal(play(),null);
  p.hand=[slash,card('刺攻')];
  assert.equal(play().card.name,'刺攻');
  p.hand=[slash];
  g.concealed.set(armor,[q]);
  assert.equal(play().card,slash);
  q.gear=[card('仁王盾')];
  p.hand=[{...card('雷攻'),suit:'♣'}];
  assert.equal(play(),null);
  p.hand.push({...card('攻'),suit:'♥'});
  assert.equal(play().card,p.hand[1]);
});

test('赠折戟比较原武器，跳过队友、战象和不可选目标，能换掉敌方连弩',()=>{
  const {g,p,q,r,s,play,use}=table();
  p.hand=[card('折戟')];
  q.support=-4;
  q.gear=[card('寒冰剑')];
  r.gear=[card('诸葛连弩')];
  s.gear=[card('诸葛连弩')];
  s.support=3;
  assert.equal(play().targets[0],r);
  r.gear.push(card('战象'));
  assert.equal(play().targets[0],q);
  r.gear.pop();
  g.guard={owner:s,target:r};
  assert.equal(play().targets[0],q);
  g.guard=null;
  g.silence={owner:p,group:[p,q]};
  assert.equal(play().targets[0],q);
  g.silence=null;
  use();
  assert.equal(r.gear[0].name,'折戟');
  assert.equal(g.discard[0].name,'诸葛连弩');
});

test('拆牌取牌可替队友解除折戟，保留其手牌、防具和无懈，识别帮助船长的行为',()=>{
  for (const name of ['拆营','夺粮','互市']) {
    const {g,p,q,use}=table();
    q.role='忠'; q.support=3;
    q.hand=[card('闪'),card('驳令')];
    q.gear=[card('八卦阵'),card('折戟')];
    p.hand=[card(name),card('攻')];
    use();
    assert.deepEqual(q.gear.map(c=>c.name),['八卦阵']);
    assert.ok(q.hand.some(c=>c.name==='驳令'));
    if (name==='夺粮') assert.ok(p.hand.some(c=>c.name==='折戟'));
    assert.ok(!g.discard.some(c=>c.name==='驳令'));
  }
  const {g,p,use}=table('忠');
  p.hand=[card('拆营')];
  g.lord.gear=[card('折戟')];
  use();
  assert.equal(p.support,3);
});

test('避免帮敌人卸下负面装备，推心置腹只取有收益的牌，不交还强力装备',()=>{
  for (const name of ['拆营','夺粮','互市']) {
    const {p,q,play,use}=table();
    p.hand=[card(name)];
    q.gear=[card('折戟'),card('引蜂衣'),card('驽马')];
    assert.equal(play(),null);
    p.hand.push(card('攻'));
    q.gear.push(card('木牛流马'));
    use();
    assert.deepEqual(q.gear.map(c=>c.name),['折戟','引蜂衣','驽马']);
    if (name==='互市') assert.equal(q.hand[0].name,'攻');
  }
});

test('推心置腹人机可交还自己的负面装备，留下有价值的手牌',()=>{
  const {g,p,q,run}=table();
  const [bad]=p.gear=[card('引蜂衣')];
  const [peach]=q.hand=[card('药')];
  run(g.single(p,q,'互市'));
  assert.deepEqual(p.gear,[]);
  assert.deepEqual(p.hand,[peach]);
  assert.deepEqual(q.hand,[bad]);
  assert.deepEqual(q.gear,[]);
});

test('取牌只看公开牌，未知手牌按位置抽取，暗置折戟与暗置连弩同等处理',()=>{
  for (const name of ['折戟','诸葛连弩']) {
    const {g,p,q,r,play}=table();
    p.hand=[card('折戟')];
    q.gear=[card(name)];
    r.gear=[card('寒冰剑')];
    g.concealed.set(q.gear[0],[q]);
    assert.equal(play().targets[0],r);
    q.hand=[card('闪'),card('药')];
    const ask=()=>bot(g,{p,target:q,type:'take',visible:q.gear,handCount:2,count:1});
    assert.deepEqual(ask(),{handIndex:0});
    q.hand.reverse();
    assert.deepEqual(ask(),{handIndex:0});
    g.concealed.delete(q.gear[0]);
    if (name==='诸葛连弩') assert.equal(ask(),q.gear[0]);
    else assert.deepEqual(ask(),{handIndex:0});
  }
});

test('白银狮子失去时回血，木牛流马失去时丢存牌，七星宝刀同时计算清场收益',()=>{
  const {p,q,play,use}=table();
  q.gear=[card('白银狮子')];
  q.hp=2;
  p.hand=[card('拆营')];
  assert.equal(play(),null);
  q.hp=q.max;
  assert.equal(play().targets[0],q);
  q.gear=[];
  p.gear=[card('木牛流马'),card('八卦阵')];
  p.cargo=[card('毒')];
  p.hand=[card('七星宝刀')];
  assert.equal(play(),null);
  p.gear=[card('白银狮子'),card('折戟')];
  p.cargo=[];
  p.hp=2;
  p.delays=[card('围城')];
  use();
  assert.equal(p.hp,3);
  assert.deepEqual(p.gear.map(c=>c.name),['七星宝刀']);
  assert.equal(p.delays.length,0);
});

test('七星宝刀优先清掉敌方优质装备，避免帮敌人清判定区',()=>{
  const {p,q,r,play}=table();
  p.hand=[card('七星宝刀')];
  q.gear=[card('诸葛连弩'),card('仁王盾')];
  q.delays=[card('围城'),card('断粮')];
  r.gear=[card('诸葛连弩'),card('八卦阵')];
  assert.equal(play().targets[0],r);
  assert.equal(play().mode,'赠予');
});

test('女装评价随性别变化，战象能帮助队友替换普通防御船',()=>{
  const {p,q,r,play}=table();
  p.hand=[card('女装')];
  q.gender='女';
  r.gender='男';
  r.support=-3;
  assert.equal(play().targets[0],r);
  p.gear=[card('战象')];
  q.gear=[card('绝影')];
  q.support=3;
  p.hand=[card('战象')];
  assert.equal(play().targets[0],q);
});

test('信鸽可暗送多余武器给队友，借刀优先选择敌方强武器',()=>{
  const {p,q,r,s,play,use}=table();
  p.gear=[card('诸葛连弩'),card('信鸽')];
  p.hand=[card('青釭剑')];
  q.gear=[card('折戟')];
  q.support=3;
  assert.equal(play().mode,'信鸽');
  use();
  assert.equal(q.hand[0].name,'青釭剑');
  p.hand=[card('借势')];
  r.gear=[card('寒冰剑')];
  s.gear=[card('诸葛连弩')];
  assert.equal(play().targets[0],s);
});

test('树上开花和爆笑优先弃置负面装备，保留有益装备',()=>{
  for (const action of ['易装','爆笑']) {
    const {g,p,run}=table();
    p.gear=['木牛流马','引蜂衣','折戟'].map(card);
    p.hand=[card('药')];
    g.pile=[card('药'),card('闪'),card('酒')];
    run(action==='易装' ? g.single(p,null,action) : g.laugh(p));
    assert.deepEqual(p.gear.map(c=>c.name),action==='易装' ? ['木牛流马'] : ['木牛流马','引蜂衣']);
    assert.equal(p.hand.length,4);
  }
});

test('人机不主动使用会被迫弃毒的树上开花，有负面装备可弃时只弃装备',()=>{
  const {p,play,use}=table();
  const [bloom,poison]=p.hand=[card('易装'),{...card('毒'),gift:false}];
  p.hp=1;
  assert.equal(play(),null);
  p.gear=[card('引蜂衣')];
  assert.equal(play().card,bloom);
  use();
  assert.equal(p.hp,1);
  assert.ok(p.hand.includes(poison));
  assert.equal(p.gear.length,0);
});

test('麒麟弓保留敌方驽马，寒冰剑不为拆除敌方负面装备而放弃伤害',()=>{
  const {g,p,q,run}=table();
  q.gear=[card('驽马'),card('绝影')];
  run(g.damage(q,p,1,'普通',{bow:true}));
  assert.deepEqual(q.gear.map(c=>c.name),['驽马']);
  run(g.damage(q,p,1,'普通',{bow:true}));
  assert.equal(q.gear.length,1);
  p.gear=[card('寒冰剑')];
  q.gear.push(card('折戟'));
  run(g.strike(p,q,'攻',1,card('攻')));
  assert.equal(q.hp,1);
  assert.equal(q.gear.length,2);
});

test('反贼优先用折戟顶掉敌方强武器，不盲目送给空武器栏的船长',()=>{
  const {g,p,play}=table('反');
  const enemy=g.living.find(t=>t!==p && t!==g.lord);
  enemy.gear=[card('诸葛连弩')];
  p.hand=[card('折戟')];
  assert.equal(play().targets[0],enemy);
  enemy.support=-3;
  assert.equal(play().targets[0],g.lord);
  p.gear=[card('折戟')];
  p.hand=[card('青釭剑')];
  assert.equal(play().mode,undefined);
  assert.deepEqual(play().targets,[]);
});

test('贯石斧优先消耗负面装备，避免为了普通一击弃掉装有毒的木牛',()=>{
  for (const bad of [true,false]) {
    const {g,p,q,run}=table();
    p.hand=[card('攻')];
    p.gear=[card('贯石斧'),card('木牛流马')];
    p.cargo=[card('毒')];
    if (bad) p.gear.push(card('引蜂衣'));
    q.hand=[card('闪')];
    run(g.strike(p,q,'攻',1,card('攻')));
    assert.deepEqual(p.gear.map(c=>c.name),['贯石斧','木牛流马']);
    assert.equal(q.hp,bad?3:4);
    assert.equal(p.hp,4);
  }
});

test('无法利用的负面装备优先弃，装备区有折戟时保留可替换的武器',()=>{
  const {g,p}=table();
  p.gear=[card('折戟')];
  const bad=card('引蜂衣');
  bad.gift=false;
  p.hand=[card('寒冰剑'),card('攻'),bad];
  assert.deepEqual(bot(g,{p,type:'discard',count:2}),[bad,p.hand[1]]);
});
