'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot}=require('../src/js/game');
function setup(role) {
  const g=new Game({role,random:()=>.42});
  const [p]=g.players;
  g.phase='出牌';
  g.active=p;
  g.room=null;
  for (const t of g.players) {
    t.skills=[];t.hand=[];t.gear=[];t.tags=[];
    t.hp=t.max=4;t.support=t===g.lord?5:0;
    if (t!==p && t!==g.lord) Object.defineProperty(t,'role',{
      configurable:true,get(){throw Error('选敌读取了未公开的身份');}
    });
  }
  p.hand=[{name:'攻',suit:'♠',rank:'5'}];
  p.gear=[{name:'青龙偃月刀',suit:'♠',rank:'5'}];
  return {g,p,target:()=>bot(g,{type:'play',p}).targets[0]};
}
test('船长优先看线索、距离和固定座次，交换七八号位的名字不影响选择',()=>{
  const {g,p,target}=setup('主');
  const [,second,third,,,,seven,eight]=g.players;
  second.name='夏洛特·布蕾';
  seven.name='日奈';eight.name='噩梦路飞';
  g.random=()=>.9;
  assert.equal(target(),seven);
  [seven.name,eight.name]=[eight.name,seven.name];
  assert.equal(target(),seven);
  g.random=()=>.1;
  assert.equal(target(),eight);
  eight.support=3;
  assert.equal(target(),seven);
  third.support=-3;
  assert.equal(target(),third);
  third.support=0;
  p.gear=[];
  assert.equal(target(),second);
  eight.support=0;
  assert.equal(target(),eight);
  second.alive=false;
  assert.equal(target(),eight);
});

test('反贼在能攻击船长时优先攻击船长，忠臣优先进攻疑似反贼',()=>{
  for (const role of ['反','忠']) {
    const {g,p,target}=setup(role);
    p.skills=['橡胶'];
    const [a,b]=g.living.filter(t=>t!==p && t!==g.lord);
    a.support=-3;b.support=3;
    assert.equal(target(),role==='反'?g.lord:a);
  }
});

test('内奸按公开阵亡身份平衡两方人数，伪装和残血船长影响判断',()=>{
  const {g,p,target}=setup('内');
  p.skills=['橡胶'];
  const [a,b,c,d]=g.living.filter(t=>t!==p && t!==g.lord);
  a.support=-3;b.support=3;
  assert.equal(target(),a);
  for (const t of [c,d]) {
    t.alive=false;
    Object.defineProperty(t,'role',{value:'反'});
  }
  assert.equal(target(),b);
  g.lord.hp=1;
  assert.equal(target(),a);
  g.lord.hp=4;
  c.deathRole=d.deathRole='内';
  assert.equal(target(),a);
});

test('未知身份时不会只因残血而集火，已知敌对时优先争取击杀并计入护甲',()=>{
  const {g,target}=setup('主');
  const [a,b]=g.players.slice(6);
  a.hp=1;
  g.random=()=>.1;
  assert.equal(target(),b);
  a.support=b.support=-3;
  assert.equal(target(),a);
  a.armor=3;
  b.hp=2;
  assert.equal(target(),b);
});

test('公开的影、月神与受伤反制影响选敌，不翻看其他角色的手牌',()=>{
  const {g,target}=setup('主');
  const [a,b]=g.players.slice(6);
  g.random=()=>.9;
  const unknown=new Proxy({}, {get(){throw Error('选敌查看暗手牌');}});
  a.hand=[unknown];b.hand=[unknown];
  a.skills=['月神'];b.skills=['百影','灌体'];
  b.shadowMarks=1;
  assert.equal(target(),a);
  b.shadowMarks=95;
  assert.equal(target(),b);
  b.shadowMarks=1;
  a.skills=['幽灵'];
  assert.equal(target(),b);
  a.skills=[];b.skills=['逃亡'];
  assert.equal(target(),a);
});

test('忠臣优先拦截能攻击濒危船长的反贼，翻面后降低威胁',()=>{
  const {g,p,target}=setup('忠');
  p.skills=['橡胶'];
  g.lord.hp=1;
  const options=g.living.filter(t=>t!==p && t!==g.lord);
  const near=options.find(t=>g.inAttackRange(t,g.lord));
  const far=options.find(t=>!g.inAttackRange(t,g.lord));
  near.support=far.support=-3;
  far.hp=2;
  assert.equal(target(),near);
  near.faceDown=true;
  assert.equal(target(),far);
});

test('只评估可见武器，明确免疫的目标优先排除',()=>{
  const {g,p,target}=setup('主');
  const [a,b]=g.players.slice(6);
  g.random=()=>.9;
  const gear={name:'诸葛连弩',suit:'♣',rank:'A'};
  b.gear=[gear];
  assert.equal(target(),b);
  g.concealed.set(gear,[b]);
  assert.equal(target(),a);
  g.concealed.clear();
  p.hand[0].name='雷攻';
  b.skills=['龟龟'];b.armor=1;
  assert.equal(target(),a);
});
