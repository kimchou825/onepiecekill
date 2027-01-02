'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game}=require('../src/js/game');

const card=(name='闪')=>({name,suit:'♠',rank:'7'});
function table() {
  const g=new Game({general:'卡文迪许',role:'主',random:()=>.42});
  for (const t of g.players) {
    t.hand=[];
    if (t.id) t.skills=[];
    t.armor=0;
  }
  g.phase='出牌';
  g.pile=Array.from({length:30},()=>card());
  return [g,...g.players];
}
function cues(stream) {
  const out=[];
  let s=stream.next();
  while (!s.done) {
    if (s.value.cue) out.push(s.value.cue);
    s=stream.next(s.value.suggested);
  }
  return out;
}

test('圆桌只在最远距离确实缩短时引出剑光，公子沿唯一指定的来源落花',()=>{
  const [g,p,q,,,far]=table();
  q.gender='女';
  assert.equal(cues(g.designateCard(q,[p])).find(c=>c.skill==='公子').sender,q.id);
  assert.equal(cues(g.designateCard(q,[p,far])).length,0);
  p.hand=[card('攻'),card('攻')];
  const slash=t=>cues(g.play(p,p.hand[0],[t])).find(c=>c.kind==='attack');
  assert.deepEqual(slash(far).roundTable,[far.id]);
  assert.equal(slash(q).roundTable,undefined);
});

test('白马只给极剑实际转化的牌加透刺，屠戮保留首个目标，返身另播俊美',()=>{
  const [g,p,q,,,,,,other]=table();
  assert.equal(cues(g.switchPersona(p,true)).at(-1).label,'白马');
  p.hand=[card('攻'),card('刺攻')];
  const sharpen=()=>cues(g.sharpBlade(p)).find(c=>c.label==='极剑').count;
  assert.equal(sharpen(),1);
  assert.equal(sharpen(),0);
  const [converted,native]=p.hand;
  const hit=cues(g.play(p,converted,[q]));
  assert.equal(hit.find(c=>c.label==='屠戮').first,q.id);
  const attack=hit.find(c=>c.kind==='attack');
  assert.equal(attack.sharpBlade,true);
  assert.deepEqual(attack.targets,[q.id,other.id]);
  assert.equal(cues(g.play(p,native,[q])).find(c=>c.kind==='attack').sharpBlade,undefined);
  assert.equal(cues(g.switchPersona(p,false)).at(-1).skill,'俊美');
});

test('寂静组外隐藏屠戮首个目标与公子花瓣的飞行来源',()=>{
  const [g,p,q,t]=table();
  g.silence={owner:q,group:[q,t]};
  g.active=q;
  g.phase='出牌';
  q.gender='女';
  assert.ok(g.quietFor());
  assert.equal(cues(g.designateCard(q,[p])).find(c=>c.skill==='公子').sender,undefined);
  q.skills=['屠戮'];
  assert.equal(cues(g.slaughter(q,'攻',p,[t])).find(c=>c.label==='屠戮').first,undefined);
});
