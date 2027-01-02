'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,generals}=require('../src/js/game');
const {tierFor}=require('../src/js/hero-history');

const card=(name='闪',suit='♥')=>({name,suit,rank:'7'});
function table() {
  const g=new Game({role:'主',general:'月光·莫利亚',random:()=>.43});
  for (const p of g.players) {
    p.hand=[];
    p.hp=p.max=4;
    p.armor=0;
    if (p.id) p.skills=[];
  }
  g.active=g.lord;
  g.phase='出牌';
  g.pile=Array.from({length:64},()=>card());
  return [g,...g.players];
}
function run(stream,answer=r=>r.suggested) {
  let s=stream.next();
  const events=[];
  while (!s.done) {
    const e=s.value;
    events.push(e);
    assert.ok(events.length<300);
    s=stream.next(e.type==='event'?null:answer(e));
  }
  return events;
}
function cut(g,t) {
  g.lord.hand.push(card());
  run(g.damage(t,g.lord),r=>r.title==='影切'?r.options[0]:null);
  assert.ok(t.lostShadow);
}
function summon(g,dead,target) {
  run(g.die(dead,null),r=>r.title==='僵尸'?target:r.suggested);
  const z=g.seats[dead.id];
  assert.equal(z.master,g.lord);
  return z;
}
test('莫利亚已上榜，僵尸只在对局中登场',()=>{
  const [g,m]=table();
  assert.deepEqual(m.skills,['影切','入影','影影','颓萎']);
  assert.equal(m.baseHp,3);
  assert.notEqual(tierFor(m.name),'待评');
  assert.equal(tierFor('僵尸'),'待评');
  assert.ok(!generals.some(h=>h.name==='僵尸'));
  assert.equal(g.players.length,8);
});
test('影切由受伤者判定，限同花色手牌或装备，放弃和不匹配均不取影',()=>{
  const [g,m,t]=table();
  m.hand=[card('闪','♠')];
  m.gear=[card('青釭剑')];
  const events=run(g.damage(t,m),r=>{
    assert.deepEqual(r.options,m.gear);
    return null;
  });
  assert.ok(events.some(e=>e.focus===t && e.cue?.kind==='judge'));
  assert.ok(!t.lostShadow);
  run(g.damage(t,m),r=>r.options[0]);
  assert.ok(t.lostShadow);
  assert.equal(m.gear.length,0);
  const count=g.pile.length;
  run(g.damage(t,m));
  assert.equal(g.pile.length,count);
  assert.equal(m.shadows.length,1);
});
test('影切弃牌在战报中只显示一次，寂静组外的战报和回放均不透露牌面',()=>{
  for (const view of ['公开','组内','组外']) {
    const [g,viewer,t,other]=table();
    const m=view==='组外'?other:viewer;
    g.active=m;
    m.skills=['影切'];
    if (view!=='公开') g.silence={owner:t,group:[m,t]};
    const poison={id:39,name:'毒',suit:'♠',rank:'10',gift:true};
    m.hand=[poison];
    g.pile.push({...card('拆营','♠'),rank:'Q'});
    const events=run(g.cutShadow(m,t),r=>r.options[0]);
    const rows=g.log.filter(e=>e.text.includes('发动【影切】'));
    assert.equal(rows.length,1);
    const [row]=rows;
    const hidden=view==='组外';
    assert.equal(row.text,row.summary+' · '+(hidden?'暗牌':'♠10 毒 · 赠'));
    assert.doesNotMatch(row.summary,/♠|毒|赠/);
    assert.deepEqual(row.discardIds,[hidden?null:poison.id]);
    assert.equal(events.find(e=>e.cue?.skill==='影切').text,row.summary);
    assert.equal(m.hp,view==='公开'?3:4);
    assert.equal(g.discard.filter(c=>c===poison).length,1);
  }
});
test('失影跨回合封锁其他锁定技，保留主动技，打伤莫利亚时收回未使用的影子',()=>{
  const [g,m,t]=table();
  t.skills=['橡胶','重现'];
  cut(g,t);
  g.gainSkill(t,'黑枪');
  g.resetTurn();
  assert.deepEqual(t.skills,['重现','失影']);
  run(g.replaceSkills(t,['黑枪']));
  run(g.damage(m,t));
  assert.deepEqual(t.skills,['橡胶','重现']);
  assert.ok(!t.lostShadow);
  assert.equal(m.shadows.length,1);
  assert.ok(!m.shadows[0].owner);
});
test('改版生命归还与失影先后叠加，回合结束只解除临时封锁',()=>{
  for (const first of [true,false]) {
    const [g,m,t]=table();
    t.skills=['橡胶','重现'];
    if (first) run(g.sealLockedSkills([t]));
    cut(g,t);
    if (!first) run(g.sealLockedSkills([t]));
    assert.deepEqual(t.skills,['重现']);
    g.resetTurn();
    assert.ok(t.skills.includes('失影') && !t.skills.includes('橡胶'));
    run(g.damage(m,t));
    assert.deepEqual(t.skills,['橡胶','重现']);
  }
});
test('影影每次伤害三选一，候选不重复且排除本局八名角色',()=>{
  const [g,m,t]=table();
  let choices=0;
  run(g.damage(m,t,2),r=>{
    assert.equal(r.title,'影影');
    assert.equal(new Set(r.options).size,3);
    assert.ok(r.options.every(n=>!g.players.some(p=>p.name===n)));
    choices++;
    return r.options[2];
  });
  assert.equal(choices,1);
  assert.deepEqual(m.shadows[0].skills,generals.find(h=>h.name===m.shadows[0].name).skills);
});
test('入影保留原反贼的死亡与奖惩，僵尸独立摸两张、继承技能，阵亡不重复入影和发奖',()=>{
  const [g,m,t]=table();
  const dead=g.players.find(p=>p.role==='反' && p!==t);
  t.skills=['黑枪'];
  cut(g,t);
  run(g.die(dead,m));
  const z=g.seats[dead.id];
  assert.equal(g.players[dead.id],dead);
  assert.ok(!dead.alive && z.alive);
  assert.equal(m.hand.length,3);
  assert.deepEqual([z.name,z.hp,z.max,z.hand.length,z.role],['僵尸',3,3,2,'尸']);
  assert.equal(z.gender,'无性别');
  assert.deepEqual(z.skills,['僵尸','黑枪']);
  assert.ok(g.order(m).includes(z) && !g.order(m).includes(dead));
  cut(g,g.players.find(p=>p.alive && p!==m && p!==t));
  run(g.die(z,m));
  assert.equal(m.hand.length,3);
  assert.equal(m.zombies.length,1);
  assert.deepEqual(t.skills,['黑枪']);
  g.winner='主忠';
  g.settleScores();
  assert.equal(m.kills,1);
});
test('取影只令对应僵尸阵亡，其他僵尸保留最新攻击指令，莫利亚死亡后全部清理',()=>{
  const [g,m,t,u,v,a,b,c]=table();
  cut(g,t);
  const z=summon(g,a,t);
  cut(g,u);
  const y=summon(g,b,v);
  cut(g,v);
  const x=summon(g,c,u);
  assert.equal(z.master.command,u);
  run(g.damage(m,t));
  assert.ok(!z.alive && y.alive && x.alive);
  assert.ok(!t.lostShadow && u.lostShadow && v.lostShadow);
  run(g.die(m,null));
  assert.ok(!y.alive && !x.alive && !u.lostShadow && !v.lostShadow);
  assert.equal(m.shadows.length,0);
  assert.equal(g.winner,'反');
});
test('失影或僵尸受到火焰伤害直接死亡，护甲不抵消伤害后事件，免疫则不触发',()=>{
  const [g,m,t,u,v]=table();
  t.skills=['暴雨'];
  cut(g,t);
  const z=summon(g,u,t);
  run(g.damage(z,v,1,'火'));
  assert.ok(z.alive);
  t.armor=1;
  run(g.damage(t,v,1,'火'),()=>null);
  assert.ok(!t.alive);
  z.skills=['僵尸'];
  run(g.damage(z,v,1,'火'));
  assert.ok(!z.alive && !t.lostShadow);
});
test('颓萎仅船长生效，按完整标签防伤，僵尸触发回复时可令其他同团角色各回复一点',()=>{
  const [g,m,t,u,v,w]=table();
  cut(g,t);
  const z=summon(g,u,v);
  v.tags=w.tags=['恐怖三桅帆船海贼团'];
  t.tags=['恐怖三桅帆船'];
  z.hp=v.hp=w.hp=2;
  run(g.damage(v,z));
  run(g.damage(t,z));
  assert.equal(t.hp,2);
  assert.equal(v.hp,2);
  run(g.heal(z),()=>null);
  assert.equal(v.hp,2);
  run(g.heal(z),r=>r.options[0]);
  assert.deepEqual([z.hp,v.hp,w.hp,t.hp],[2,3,3,2]);
  g.lord=w;
  run(g.damage(v,z));
  run(g.heal(z));
  assert.deepEqual([z.hp,v.hp],[2,2]);
});
test('僵尸优先攻击莫利亚指定的合法目标，最后一名反贼阵亡立即结束',()=>{
  const [g,m,t,u,v]=table();
  cut(g,t);
  const z=summon(g,u,v);
  z.hand=[card('攻')];
  g.active=z;
  g.resetTurn();
  g.phase='出牌';
  const action=bot(g,{type:'play',p:z});
  assert.equal(action?.targets?.[0],v);
  for (const p of g.players) p.alive=p===m || p===t;
  t.role='反';
  cut(g,t);
  run(g.die(t,z));
  assert.equal(g.winner,'主忠');
  assert.equal(g.seats[t.id],t);
});
test('入影立绘只列可用影子，同名影子按选中位置继承各自的技能',()=>{
  const [g,m,t,u,v]=table();
  cut(g,t);
  const existing=summon(g,u,t);
  const first={holder:m,name:'户子',skills:['爆笑','花童']};
  const second={holder:m,name:'户子',skills:['花童']};
  m.shadows.unshift(first);
  m.shadows.push(second);
  run(g.die(v,null),r=>{
    if (r.title!=='入影') return r.suggested;
    assert.equal(r.optional,true);
    assert.equal(r.shadowPool.length,2);
    assert.equal(r.shadowPool[0],first);
    assert.equal(r.shadowPool[1],second);
    return r.options[1];
  });
  assert.equal(g.seats[u.id],existing);
  assert.equal(g.seats[v.id].shadow,second);
  assert.deepEqual(g.seats[v.id].skills,['僵尸','花童']);
  assert.ok(!first.zombie);
});
test('放弃入影保留影子，复用玩家原座位时原身份和胜负不变',()=>{
  const [g,m,t,u,v]=table();
  cut(g,t);
  run(g.die(u,null),()=>null);
  assert.equal(g.seats[u.id],u);
  assert.ok(!m.shadows[0].zombie);
  const z=summon(g,v,t);
  assert.equal(z.shadow,m.shadows[0]);
  assert.equal(g.seats.filter(p=>p.master).length,1);
  assert.equal(g.players.filter(p=>p.master).length,0);
});
test('僵尸先阵亡立即归还影子，再次影切不受旧僵尸影响',()=>{
  const [g,m,t,u,v]=table();
  cut(g,t);
  const z=summon(g,u,v);
  run(g.damage(z,v,1,'火'));
  assert.ok(!t.lostShadow && !t.skills.includes('失影'));
  cut(g,t);
  run(g.giveBack(z.shadow));
  assert.ok(t.lostShadow && t.skills.includes('失影'));
  assert.equal(m.shadows.length,1);
});
test('僵尸通过假投获得海贼团标签，颓萎不会向自己或其他禁疗僵尸重复传递',()=>{
  const [g,m,t,u,v,w,a]=table();
  cut(g,t);
  const z=summon(g,u,v);
  cut(g,w);
  const y=summon(g,a,v);
  z.tags=y.tags=v.tags=['恐怖三桅帆船海贼团'];
  z.hp=y.hp=v.hp=2;
  const steps=run(g.heal(z),r=>r.options[0]);
  assert.equal(steps.filter(e=>e.title==='颓萎').length,1);
  assert.deepEqual([z.hp,y.hp,v.hp],[2,2,3]);
});

test('内奸和船长单挑时仍攻击船长，僵尸只影响实际座次和距离',()=>{
  const [g,m,spy,dead,other]=table();
  m.shadows=[{holder:m,name:'测试',skills:[]}];
  const z=summon(g,dead,spy);
  spy.role='内';
  spy.hand=[card('攻')];
  g.active=spy;
  g.resetTurn();
  g.phase='出牌';
  for (const t of g.players) t.alive=t===spy || t===m || t===other;
  const act=()=>bot(g,{type:'play',p:spy});
  assert.notEqual(act()?.targets?.[0],m);
  other.alive=false;
  assert.equal(g.living.length,3);
  assert.ok(z.alive);
  assert.equal(act()?.targets?.[0],m);
});

function act(g,p,...cards) {
  g.active=p;
  g.resetTurn();
  g.phase='出牌';
  p.hand=cards.map(c=>card(c));
  return bot(g,{type:'play',p});
}
function add(g,dead,target,skills=[]) {
  (g.lord.shadows??=[]).push({holder:g.lord,name:'测试',skills});
  return summon(g,dead,target);
}
test('僵尸人机不对自己用桃，保留救援和桃改作杀的选择',()=>{
  const [g,m,dead,enemy]=table();
  const z=add(g,dead,enemy);
  z.hp=1;
  assert.equal(act(g,z,'药'),null);
  assert.equal(act(g,z,'药','攻')?.card.name,'攻');
  m.hp=0;
  run(g.dying(m,enemy),r=>bot(g,r));
  assert.equal(m.hp,1);
  assert.deepEqual(z.hand.map(c=>c.name),['攻']);
  g.peachesChanged=true;
  const action=act(g,z,'药');
  assert.equal(action?.card.name,'药');
  assert.equal(action.targets[0],enemy);
});
test('僵尸人机不喝视为桃的酒，仍可用桃帮助受伤的鼓舞队友',()=>{
  const [g,m,dead,enemy]=table();
  const z=add(g,dead,enemy,['鼓舞']);
  z.hp=1;
  assert.equal(act(g,z,'酒'),null);
  m.hp=2;
  assert.equal(act(g,m,'药')?.card.name,'药');
  m.skills.push('鼓舞');
  assert.deepEqual(act(g,z,'药')?.targets.map(t=>t.id),[m.id]);
});
test('船长的僵尸在场不影响忠臣识别最后一名对手',()=>{
  const [g,m,p,dead,enemy]=table();
  add(g,dead,enemy);
  p.role='忠';
  enemy.role='内';
  enemy.support=5;
  for (const t of g.players) t.alive=[m,p,enemy].includes(t);
  assert.equal(g.living.length,4);
  assert.equal(act(g,p,'单挑')?.targets[0],enemy);
});
test('失影时优先对夺影者造成伤害，取回已投入僵尸的影子',()=>{
  const [g,m,p,dead,enemy,captain]=table();
  cut(g,p);
  const z=summon(g,dead,p);
  g.lord=captain;
  p.role='反';
  m.support=2;
  enemy.support=5;
  p.gear=[card('方天画戟')];
  const a=act(g,p,'攻');
  assert.equal(a.targets[0].id,m.id);
  run(g.damage(m,p));
  assert.ok(!p.lostShadow && !z.alive);
});
test('僵尸数增加抬高莫利亚的优先级，阵亡则撤回加成',()=>{
  const [g,m,p,t,dead,other,captain]=table();
  add(g,dead,p);
  g.lord=captain;
  p.role='忠';
  t.support=-3.6;
  t.hp=1; t.hand=[card()];
  m.support=-2;
  assert.equal(act(g,p,'攻').targets[0].id,t.id);
  g.lord=m;
  const z=add(g,other,p);
  g.lord=captain;
  assert.equal(act(g,p,'攻').targets[0].id,m.id);
  run(g.die(z,null,true));
  assert.equal(act(g,p,'攻').targets[0].id,t.id);
});
test('火杀可直接消灭有护甲的敌方僵尸，火免则选普通杀',()=>{
  const [g,m,t,dead,p,q]=table();
  const z=add(g,dead,p);
  p.role='反';
  q.support=-5;
  z.armor=4;
  const a=act(g,p,'攻','炎攻');
  assert.equal(a.card.name,'炎攻');
  assert.equal(a.targets[0].id,z.id);
  z.skills.push('暴雨');
  assert.equal(act(g,p,'攻','炎攻').card.name,'攻');
});
test('优先以火杀击杀失影的敌人',()=>{
  const [g,m,p,t]=table();
  cut(g,t);
  p.role='忠'; t.support=-4;
  const a=act(g,p,'攻','炎攻');
  assert.equal(a.card.name,'炎攻');
  assert.equal(a.targets[0].id,t.id);
});
test('失影者避免引火自焚，用连营解除自身横置',()=>{
  const [g,m,p,t]=table();
  cut(g,p);
  p.role='反'; t.support=-3.6;
  p.linked=m.linked=true;
  assert.equal(act(g,p,'炎攻'),null);
  const a=act(g,p,'炎攻','连营');
  assert.equal(a.targets[0].id,p.id);
});
test('不传导烧死己方僵尸。若受威胁，使用无懈可击拦截火攻',()=>{
  const [g,m,p,t,dead]=table();
  const z=add(g,dead,t);
  p.role='忠'; t.support=-4;
  t.linked=z.linked=true;
  assert.equal(act(g,p,'炎攻'),null);
  const counter=card('驳令');
  const req={p,type:'reply',need:'驳令',actor:t,other:t,trick:'火计',options:[counter],cancelled:false};
  assert.equal(bot(g,req),counter);
  z.linked=false;
  assert.equal(bot(g,req),null);
  assert.equal(act(g,p,'炎攻').targets[0].id,t.id);
});
test('保护失影队友，优先将其解横',()=>{
  const [g,m,p,t,q]=table();
  cut(g,t);
  p.role='反';t.support=-4;
  t.linked=m.linked=true;
  q.support=-4;
  assert.equal(act(g,p,'连营').targets[0].id,t.id);
});
