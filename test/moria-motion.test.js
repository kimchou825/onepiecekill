'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Game}=require('../src/js/game');

const heart=()=>({name:'闪',suit:'♥',rank:'7'});
function table() {
  const game=new Game({role:'主',general:'月光·莫利亚',random:()=>.43});
  game.active=game.lord;
  game.pile=Array.from({length:64},heart);
  for (const p of game.players) {
    p.hand=[];
    p.hp=p.max=4;
    p.armor=0;
    if (p.id) p.skills=[];
  }
  return [game,...game.players];
}
function run(stream,choose=q=>q.suggested) {
  const events=[];
  let next=stream.next();
  while (!next.done) {
    const q=next.value;
    if (q.type==='event') events.push(q);
    next=stream.next(q.type==='event'?null:choose(q));
  }
  return events.filter(e=>e.cue);
}
function steal(g,t) {
  g.lord.hand.push(heart());
  return run(g.damage(t,g.lord),q=>q.options[0]).find(e=>e.cue.label==='失影');
}

test('影切只在同花色弃牌成功后剪断，没入影时影子从持有者归还',()=>{
  const [g,m,t]=table();
  m.hand=[heart()];
  assert.ok(!run(g.damage(t,m),()=>null).some(e=>e.cue.label==='失影'));
  const cut=steal(g,t);
  assert.equal(cut.focus,t);
  assert.equal(cut.cue.sender,m.id);
  const got=run(g.damage(m,t)).filter(e=>['取回影子','影影'].includes(e.cue.label));
  assert.deepEqual(got.map(({focus,cue})=>[focus.id,cue.label,cue.sender]),[[t.id,'取回影子',m.id],[m.id,'影影',undefined]]);
});

test('入影从原座位破土，僵尸优先指令只连存活僵尸，僵尸阵亡后从该座归还影子',()=>{
  const [g,m,t,u,v,w]=table();
  steal(g,t);
  const first=run(g.die(u,null),q=>q.title==='僵尸'?v:q.suggested);
  const z=g.seats[u.id];
  const entry=first.find(e=>e.cue.label==='入影');
  assert.equal(entry.focus,z);
  assert.equal(entry.cue.sender,m.id);
  const command=first.find(e=>e.cue.label==='僵尸').cue;
  assert.deepEqual(command.zombies,[u.id]);
  assert.deepEqual(command.targets,[v.id]);
  const back=run(g.damage(z,v,1,'火'));
  assert.equal(back.filter(e=>e.cue.shadowAsh && e.focus===z).length,1);
  assert.equal(back.find(e=>e.cue.label==='取回影子' && e.focus===t).cue.sender,z.id);
  steal(g,t);
  assert.deepEqual(run(g.die(w,null)).find(e=>e.cue.label==='僵尸').cue.zombies,[w.id]);
});

test('颓萎分别标出防伤和实际转移的回复，寂静时隐去影切连线来源',()=>{
  const [g,m,t,u,v,w]=table();
  steal(g,t);
  run(g.die(u,null));
  const z=g.seats[u.id];
  v.tags=['恐怖三桅帆船海贼团'];
  z.hp=v.hp=2;
  const [guard]=run(g.damage(v,z));
  assert.equal(guard.focus,v);
  assert.deepEqual(guard.cue,{kind:'status',label:'颓萎',sender:z.id});
  const [heal]=run(g.heal(z),q=>q.options[0]);
  assert.equal(heal.focus,v);
  assert.deepEqual(heal.cue,{kind:'recover',skill:'颓萎',sender:z.id});
  g.phase='出牌';
  g.active=v;
  g.silence={owner:v,group:[v,w]};
  assert.ok(!('sender' in steal(g,w).cue));
});
