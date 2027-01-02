'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot}=require('../src/js/game');

const general='哗哗【MMA】';
const card=(name='闪',suit='♠')=>({name,suit,rank:'7'});
function table() {
  const g=new Game({general,role:'主',random:()=>.42});
  for (const p of g.players) {
    if (p.id) {
      p.skills=[];
      p.tags=[];
    }
    p.hp=p.max=4;
    p.hand=[];
    p.armor=0;
  }
  g.phase='出牌';
  g.room=null;
  g.pile=Array.from({length:32},()=>card());
  return [g,...g.players];
}
function run(stream,answer=()=>null) {
  const prompts=[];
  let step=stream.next();
  while (!step.done) {
    const r=step.value;
    if (r.type!=='event') prompts.push(r);
    step=stream.next(r.type==='event' ? undefined : answer(r));
  }
  return prompts;
}

test('梦魇只转化造成的非属性伤害，受到伤害时护甲有效，天龙人只精确匹配',()=>{
  const [g,p,a,b]=table();
  a.tags=['天龙人'];
  a.hp=a.max=6;
  b.tags=['原天龙人奴隶'];
  p.armor=a.armor=2;
  a.gear=[card('白银狮子')];
  run(g.damage(a,p));
  assert.deepEqual([a.hp,a.armor,p.hand.length],[4,2,1]);
  run(g.damage(a,p));
  assert.deepEqual([a.hp,a.armor,p.hand.length],[2,2,1]);
  run(g.damage(b,p,1,'普通',{slash:'刺攻'}));
  assert.equal(g.hurtThisTurn.size,0);
  assert.equal(g.dealtThisTurn.size,0);
  run(g.damage(p,b,2));
  assert.deepEqual([b.hp,p.hp,p.armor,p.hand.length],[3,4,0,1]);
  assert.ok(g.hurtThisTurn.has(p) && g.dealtThisTurn.has(b));
  g.resetTurn();
  run(g.damage(p,b));
  assert.deepEqual([p.hp,p.hand.length,p.nightmareDrawn],[3,1,false]);
});

test('梦魇每回合只摸一次，自己和他人失去体力共用次数，进入他人回合刷新',()=>{
  const [g,p,a,b]=table();
  run(g.loseHp(p,1,'毒'));
  assert.equal(p.hand.length,1);
  run(g.loseHp(a,1,'毒'));
  assert.equal(p.hand.length,1);
  g.active=b;
  g.resetTurn();
  run(g.loseHp(b,2,'假死'));
  assert.equal(p.hand.length,2);
  run(g.damage(p,b));
  assert.equal(p.hand.length,2);
});

test('天龙人属性伤害也加一，雷电和黑枪保留属性，哗哗免疫火焰',()=>{
  const [g,p,a,b]=table();
  a.tags=['天龙人'];
  a.hp=a.max=5;
  run(g.damage(a,p,1,'火'));
  run(g.damage(a,p,1,'雷'));
  assert.equal(a.hp,1);
  assert.equal(p.hand.length,0);
  b.skills=['黑枪'];
  p.armor=2;
  run(g.damage(p,b,1,'普通',{slash:'攻'}));
  run(g.damage(p,null,2,'火'));
  assert.deepEqual([p.hp,p.armor,p.hand.length],[4,1,0]);
  run(g.damage(p,null,1,'雷'));
  assert.deepEqual([p.hp,p.armor,p.hand.length],[4,0,0]);
});

test('天洪逐目标选择，在闪避前判定，可叠加，红色和放弃都不加雨',()=>{
  const [g,p,a,b,c]=table();
  a.hand=[card()];
  a.rainMarks=1;
  g.pile.push(card('攻','♥'),card());
  let count=0;
  const prompts=run(g.attackTargets(p,[a,b,c],'攻',1,card('攻')),r=>{
    if (r.title==='天洪') return ++count<=2 ? '发动' : null;
    if (r.type==='reply') return r.options[0];
  });
  assert.equal(prompts[0].title,'天洪');
  assert.equal(count,3);
  assert.deepEqual([a.rainMarks,b.rainMarks,c.rainMarks],[2,0,0]);
  assert.equal(a.hp,4);
  assert.equal(a.hand.length,0);
});

test('天洪响应火杀、雷杀、刺杀及朱雀羽扇转化的火杀，雷杀当次即触发暴雨',()=>{
  for (const name of ['炎攻','雷攻','刺攻','攻']) {
    const [g,p,t,neighbor]=table();
    neighbor.rainMarks=1;
    if (name==='攻') p.gear=[card('朱雀羽扇')];
    const prompts=run(g.attackTargets(p,[t],name,1,card(name)),r=>['朱雀羽扇','天洪'].includes(r.title) ? '发动' : null);
    assert.equal(prompts.filter(r=>r.title==='天洪').length,1);
    assert.deepEqual([t.hp,t.rainMarks],[3,Number(name!=='雷攻')]);
    assert.deepEqual([neighbor.hp,neighbor.rainMarks],name==='雷攻'?[3,0]:[4,1]);
    assert.equal(p.hand.length,Number(name==='刺攻'||name==='雷攻'));
  }
});

test('只有受击者带雨时，雷杀只扣原本的1点体力，不触发梦魇摸牌',()=>{
  const [g,p,t]=table();
  t.rainMarks=1;
  run(g.attackTargets(p,[t],'雷攻',1,card('雷攻')));
  assert.deepEqual([t.hp,t.rainMarks,p.hand.length],[3,0,0]);
});

test('受雷击者只移除一枚雨，伤害值不变，传导给其他角色的流失仍是1点',()=>{
  const [g,p,a,b]=table();
  a.rainMarks=b.rainMarks=2;
  const events=[...g.damage(a,p,2,'雷')];
  assert.deepEqual([a.hp,b.hp,a.rainMarks,b.rainMarks],[2,3,1,1]);
  assert.deepEqual(events.filter(e=>e.cue?.skill==='暴雨' && e.cue.kind==='loss').map(e=>e.focus.id),[b.id]);
});

test('暴雨从雷击座位向两边连续扩展，只让相连的其他角色失去体力',()=>{
  const [g,p,a,b,c,d,e,f]=table();
  for (const t of [a,b,c,d,f]) t.rainMarks=2;
  run(g.damage(b,p,1,'雷'));
  assert.deepEqual([a,b,c,d,e,f].map(t=>t.hp),[3,3,3,3,4,4]);
  assert.deepEqual([a,b,c,d,e,f].map(t=>t.rainMarks),[1,1,1,1,0,2]);
  assert.equal(p.hand.length,1);
  run(g.damage(e,p,1,'雷'));
  assert.equal(p.hand.length,1);
});

test('暴雨按存活座次越过空位、连接首尾，全桌有雨不重复，哗哗作为邻座也失去体力',()=>{
  const [g,p,a,b,c,d,e,f,h]=table();
  a.alive=false;
  for (const t of [b,p,h,d]) t.rainMarks=1;
  run(g.damage(h,null,1,'雷'));
  assert.deepEqual([b,p,h,d].map(t=>t.hp),[3,3,3,4]);
  for (const t of g.living) t.rainMarks=1;
  run(g.damage(e,null,1,'雷'));
  assert.ok(g.living.every(t=>t.rainMarks===0));
  assert.deepEqual([p,b,c,d,e,f,h].map(t=>t.hp),[2,2,3,3,3,3,2]);
  assert.equal(p.hand.length,1);
});

test('暴雨在护甲全挡时仍传给邻座，免疫雷电不触发，封锁后不触发',()=>{
  const [g,p,t,b]=table();
  t.rainMarks=b.rainMarks=2;
  t.skills=['橡胶'];
  run(g.damage(t,p,1,'雷'));
  assert.equal(t.rainMarks,2);
  t.skills=[];
  t.armor=3;
  run(g.damage(t,p,1,'雷'));
  assert.deepEqual([t.hp,t.armor,t.rainMarks,b.hp,b.rainMarks,p.hand.length],[4,2,1,3,1,1]);
  run(g.sealLockedSkills([p]));
  assert.deepEqual(p.skills,['天洪']);
  run(g.damage(t,p,1,'雷'));
  run(g.damage(p,null,1,'火'));
  assert.deepEqual([t.hp,t.armor,t.rainMarks,b.hp,b.rainMarks,p.hand.length,p.hp],[4,1,1,3,1,1,3]);
});

test('暴雨的流失被船医减至零，仍移除雨，不消耗梦魇的摸牌次数',()=>{
  const [g,p,t,b,doctor]=table();
  t.rainMarks=b.rainMarks=1;
  doctor.skills=['船医'];
  doctor.hand=[card()];
  run(g.damage(t,p,1,'雷'),r=>r.options[0]);
  assert.deepEqual([t.hp,t.rainMarks,b.hp,b.rainMarks,doctor.hand.length,p.hand.length],[3,0,4,0,0,0]);
  run(g.loseHp(t,1,'毒'));
  assert.equal(p.hand.length,1);
});

test('雷电连环逐次触发暴雨，已用完的雨不再触发，失去体力不会传导',()=>{
  const [g,p,a,b,c]=table();
  a.linked=b.linked=true;
  a.rainMarks=c.rainMarks=1;
  b.rainMarks=2;
  run(g.damage(a,p,1,'雷'));
  assert.deepEqual([a.hp,b.hp,c.hp],[3,2,3]);
  assert.deepEqual([a.rainMarks,b.rainMarks,c.rainMarks],[0,0,0]);
  assert.equal(p.hand.length,1);
});

test('人机知道暴雨免火，留闪防雷',()=>{
  const [g,p,t]=table();
  const dodge=card();
  p.hand=[dodge];
  const answer=(slash,element)=>bot(g,{type:'reply',p,other:t,need:'闪',options:[dodge],slashPower:1,slash,element});
  assert.equal(answer('炎攻','火'),null);
  assert.equal(answer('雷攻','雷'),dodge);
});

test('梦魇特效使用转化者座位，天龙人增伤只给实际命中的伤害，不传给连环',()=>{
  const [g,p,a,b]=table();
  a.tags=['天龙人'];
  const hit=[...g.damage(a,p)];
  assert.deepEqual(hit.map(e=>e.cue),[
    {kind:'loss',amount:2,skill:'梦魇',nightmareOwner:p.id,nightmareBonus:true},
    {kind:'draw',count:1,skill:'梦魇'}
  ]);
  assert.deepEqual([...g.damage(p,b)].map(e=>e.cue),[
    {kind:'loss',amount:1}
  ]);
  a.linked=b.linked=true;
  a.armor=2;
  const chain=[...g.damage(a,p,1,'雷')];
  assert.deepEqual(chain.filter(e=>e.cue?.nightmareBonus).map(e=>e.focus.id),[a.id]);
  assert.equal(chain[0].cue.absorbed,2);
  assert.deepEqual(chain.find(e=>e.focus===b).cue,{kind:'loss',amount:2});
});

test('天洪只在判黑后飞向目标，寂静组外看不到判定牌和特效路径',()=>{
  const [g,p,a,b]=table();
  const flood=(owner,t)=>{
    const seq=g.skyFlood(owner,[t]);
    assert.equal(seq.next().value.title,'天洪');
    return [seq.next('发动').value,...seq];
  };
  const [judge,mark]=flood(p,a);
  assert.deepEqual(judge.cue,{kind:'judge',label:'天洪'});
  assert.equal(mark.focus,a);
  assert.deepEqual(mark.cue,{kind:'status',label:'雨 +1',skill:'天洪',sender:p.id});
  p.skills.push('失感');
  assert.equal(flood(p,a).length,1);

  g.active=a;
  g.silence={group:[a,b]};
  a.skills=['天洪','梦魇'];
  b.tags=['天龙人'];
  const [hidden,rain]=flood(a,b);
  assert.equal(hidden.card,null);
  assert.deepEqual(hidden.cue,{kind:'judge',label:'暗牌'});
  assert.deepEqual(rain.cue,{kind:'status',label:'雨 +1',skill:'天洪'});
  a.rainMarks=1;
  b.hp=b.max=8;
  const events=[...g.damage(b,a),...g.damage(b,a,1,'雷')];
  assert.deepEqual(events.find(e=>e.cue?.label==='暴雨').cue,{kind:'status',label:'暴雨',skill:'暴雨'});
  assert.ok(events.every(e=>e.cue?.nightmareOwner==null && !e.cue?.nightmareBonus));
});

test('暴雨特效从雷击者双向逐层扩散，跳过空位，在断雨处停下，全桌不重击',()=>{
  const [g,p,a,b,c,d,e,f,h]=table();
  a.alive=false;
  for (const t of [p,b,c,e,h]) t.rainMarks=1;
  const wave=()=>[...g.damage(p,null,1,'雷')].find(e=>e.cue?.label==='暴雨').cue;
  const first=wave();
  assert.equal(first.origin,p.id);
  assert.deepEqual(first.targets,[b.id,c.id,h.id]);
  assert.deepEqual(first.routes,[[p.id,b.id],[p.id,h.id],[b.id,c.id]]);
  for (const t of g.living) t.rainMarks=1;
  p.hp=4;
  const all=wave();
  assert.deepEqual(all.routes,[[p.id,b.id],[p.id,h.id],[b.id,c.id],[h.id,f.id],[c.id,d.id],[f.id,e.id]]);
});

test('暴雨雷击者阵亡仍保留原点，不在其身上播放后续流失',()=>{
  const [g,p,a,b,c]=table();
  a.rainMarks=b.rainMarks=c.rainMarks=1;
  b.hp=1;
  const events=[...g.damage(b,null,1,'雷')];
  const wave=events.find(e=>e.cue?.label==='暴雨');
  assert.equal(wave.focus,p);
  assert.equal(wave.cue.origin,b.id);
  assert.deepEqual(wave.cue.targets,[c.id,a.id]);
  assert.deepEqual(wave.cue.routes,[[b.id,c.id],[b.id,a.id]]);
  assert.deepEqual(events.filter(e=>e.cue?.skill==='暴雨' && e.cue.kind==='loss').map(e=>e.focus.id),[c.id,a.id]);
});

test('多名角色接连发动暴雨，后一次的路径跳过前一次中阵亡的席位',()=>{
  const [g,p,a,b,c,d]=table();
  d.skills=['暴雨'];
  a.rainMarks=b.rainMarks=c.rainMarks=2;
  b.hp=1;
  const waves=[...g.damage(a,null,1,'雷')].filter(e=>e.cue?.label==='暴雨');
  assert.deepEqual(waves.map(e=>e.focus.id),[p.id,d.id]);
  assert.deepEqual(waves.map(e=>e.cue.routes),[[[a.id,b.id],[b.id,c.id]],[[a.id,c.id]]]);
});
