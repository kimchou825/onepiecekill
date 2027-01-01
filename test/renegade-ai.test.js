'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,deck}=require('../src/js/game');

const card=name=>({...deck.find(c=>c.name===name && !c.gift)});
function table(seats=3) {
  const g=new Game({general:'宾兹',role:'内',random:()=>.42});
  const [p]=g.players, lord=g.lord;
  const rest=g.players.filter(t=>t!==p && t!==lord);
  g.active=p;
  g.phase='出牌';
  for (const t of g.players) {
    t.alive=t===p || t===lord || rest.indexOf(t)<seats-2;
    t.hp=t.max=4;
    t.hand=[];
    t.skills=[];
    t.faction=t===lord?'民':'军';
  }
  const play=(...names)=>{
    p.hand=names.map(card);
    return bot(g,{type:'play',p});
  };
  return {g,p,lord,a:rest[0],b:rest[1],play};
}

test('内奸四人局看护甲、公开行动和收尾机会，不依赖隐藏身份',()=>{
  const {g,lord,a,b,play}=table(4);
  // 明置三反一忠阵亡。主忠仍有两人，船长脱险后优先压制忠臣。
  g.players.filter(t=>!t.alive).forEach((t,i)=>{ t.role=i===0?'忠':'反'; });
  a.role='忠';b.role='反';
  a.support=4;
  b.support=-4;
  lord.hp=2;
  assert.equal(play('单挑').targets[0],b);
  [a.role,b.role]=[b.role,a.role];
  assert.equal(play('单挑').targets[0],b);
  lord.armor=1;
  assert.equal(play('单挑').targets[0],a);
  b.hp=1;
  assert.equal(play('单挑').targets[0],a);
  // 同样倾向于忠臣时，优先收掉残血目标。
  b.support=4;
  assert.equal(play('单挑').targets[0],b);
});

test('内奸宾兹在船长资源充足时停发蔓生，危险时仍支援和救援，单挑时转攻',()=>{
  const {g,p,lord,a,play}=table();
  p.skills=['蔓生'];
  p.support=5;
  lord.hand=[card('攻'),card('闪')];
  const vines=()=>bot(g,g.offerVines(p).next().value);
  assert.equal(vines(),null);
  assert.equal(play('攻').targets[0],a);
  lord.hp=1;
  assert.deepEqual(vines(),[lord]);
  const peach=card('药');
  p.hand=[peach];
  const save=()=>bot(g,{type:'reply',need:'药',rescue:true,p,other:lord,options:[peach]});
  lord.hp=0;
  assert.equal(save(),peach);
  a.alive=false;
  assert.equal(save(),null);
  lord.hp=1;
  assert.equal(vines(),null);
  assert.equal(play('攻').targets[0],lord);
});

test('内奸不会在三人局浪费无懈帮强势船长过牌，仍会挡伤害',()=>{
  const {g,p,lord}=table();
  p.support=5;
  lord.hand=[card('攻'),card('闪')];
  const counter=card('驳令');
  p.hand=[counter];
  const answer=(trick,cancelled=false)=>bot(g,{type:'reply',p,need:'驳令',other:lord,options:[counter],trick,cancelled});
  assert.equal(answer('整军',true),null);
  assert.equal(answer('单挑'),counter);
  lord.hp=1;
  assert.equal(answer('单挑'),counter);
});

test('内奸残局防止群攻误杀船长，单挑时正常使用群攻',()=>{
  const {lord,a,play}=table();
  lord.hp=1;
  assert.equal(play('箭雨'),null);
  a.alive=false;
  assert.equal(play('箭雨').card.name,'箭雨');
});

test('内奸单挑保留最后的自救酒，有把握收尾时才用于进攻',()=>{
  const {g,p,lord,play}=table(2);
  p.hp=1;
  lord.hand=[card('闪')];
  assert.equal(play('攻','酒').card.name,'攻');
  p.hand=[card('闪'),card('酒')];
  assert.equal(bot(g,{type:'discard',p,count:1})[0].name,'闪');
  lord.hp=2;
  lord.hand=[];
  assert.equal(play('攻','酒').card.name,'酒');
});

test('内奸不会忽略空手残血的船长，仍会在需要时发动蔓生',()=>{
  const {g,p,lord}=table();
  p.skills=['蔓生'];
  p.support=5;
  lord.hp=2;
  assert.deepEqual(bot(g,g.offerVines(p).next().value),[lord]);
});

test('内奸在单挑前留好应对决斗的杀，不让桃园结义先给船长抬血',()=>{
  const {p,lord,play}=table(2);
  p.hp=3;
  lord.hp=2;
  lord.hand=[card('闪')];
  assert.equal(play('单挑','攻').card.name,'单挑');
  assert.equal(play('休整'),null);
  p.hp=1;
  assert.equal(play('休整').card.name,'休整');
});

test('五人场保留前期内奸策略，其他身份仍然支援船长',()=>{
  const {g,p,lord,play}=table(5);
  p.hp=1;
  p.support=5;
  lord.hand=[card('攻'),card('闪')];
  assert.equal(play('攻','酒').card.name,'酒');
  p.role='忠';
  p.skills=['蔓生'];
  g.living.find(q=>q!==p && q!==lord).alive=false;
  assert.deepEqual(bot(g,g.offerVines(p).next().value),[lord]);
});

test('田中内奸单挑有可用攻击时不以供金封住自己，缺进攻牌仍可索取',()=>{
  const {g,p,lord}=table(2);
  p.skills=['供金','穿梭'];
  lord.hand=[card('闪')];
  const offer=()=>bot(g,g.offerTribute(p).next().value);
  for (const name of ['攻','单挑','箭雨','夺粮']) {
    p.hand=[card(name)];
    assert.equal(offer(),null);
  }
  p.hand=[card('闪')];
  assert.equal(offer(),lord);
});

test('内奸船医在船长已囤牌时不再承担卧薪代价，仍救致命失血且允许真人自主发动',()=>{
  const {g,p,lord}=table(4);
  p.skills=['船医'];
  p.hand=[card('攻')];
  p.support=4;
  g.active=lord;
  lord.hand=Array.from({length:lord.max*2},()=>card('闪'));
  const offer=(reason='卧薪')=>g.loseHp(lord,1,reason).next().value;
  const decision=reason=>bot(g,offer(reason));
  assert.deepEqual(offer().options,['发动']);
  assert.equal(decision(),null);
  assert.equal(decision('毒'),'发动');
  lord.hp=1;
  assert.equal(decision(),'发动');
  lord.hp=2;
  p.support=0;
  assert.equal(decision(),'发动');
  lord.hand=Array.from({length:lord.max*6},()=>card('闪'));
  assert.equal(decision(),null);
  p.role='忠';
  assert.equal(decision(),'发动');
});

test('内奸援兄在残局为单挑留牌，船长危急时仍能支援，开局和忠臣不受影响',()=>{
  for (const seats of [3,4,5]) {
    const {g,p,lord}=table(seats);
    p.skills=['援兄'];
    p.hand=[card('攻'),card('闪')];
    p.support=4;
    lord.hand=Array.from({length:lord.max*2},()=>card('闪'));
    const give=()=>bot(g,g.brotherAid(p).next().value);
    assert.equal(give(),seats<=4 ? null : lord);
    lord.hp=1;
    assert.equal(give(),lord);
    lord.hp=3;
    p.role='忠';
    assert.equal(give(),lord);
  }
});
