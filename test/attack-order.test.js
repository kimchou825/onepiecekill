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
test('船长优先比较七八号位反贼胜率，仍先看阵营线索、距离和固定座次',()=>{
  const {g,p,target}=setup('主');
  const [,second,third,,,,seven,eight]=g.players;
  second.name='夏洛特·布蕾';
  seven.name='日奈';eight.name='噩梦路飞';
  assert.equal(target(),seven);
  [seven.name,eight.name]=[eight.name,seven.name];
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
