'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game}=require('../src/js/game');

const card=()=>({name:'闪',suit:'♠',rank:'7'});
function table(general) {
  const g=new Game({general,role:'主',random:()=>.42});
  g.phase='出牌';
  g.pile=Array.from({length:30},card);
  for (const p of g.players) {
    p.hand=[card(),card()];
    if (p.id) {
      p.skills=[];
      p.tags=['人类'];
    }
  }
  return [g,...g.players];
}

function cues(stream,answer=()=>null) {
  const events=[];
  for (let r=stream.next();!r.done;) {
    const e=r.value;
    if (e.cue) events.push({id:e.focus.id,...e.cue});
    r=stream.next(e.type==='event'?undefined:answer(e));
  }
  return events;
}

test('开国先显示烹标记再按实际数量摸牌，烹刑的两次奖励分别落在赤鞘和御田身上',()=>{
  const [g,p,t]=table('光月御田');
  const [gate,mark,draw]=cues(g.giveOpening(p,t),r=>r.options[0]);
  assert.deepEqual([gate.label,gate.recipient,mark.marks,draw.count],['开国',t.id,1,2]);
  t.tags.push('赤鞘九侠');
  for (const kind of ['recover','draw']) {
    g.resetTurn();
    t.hp=t.max-1;
    if (!p.cooking.length) p.cooking.push(card());
    const events=cues(g.resolveCooking(p,p.cooking[0]),r=>{
      if (r.title==='烹刑') return r.options.includes(t)?t:kind==='recover'?'回复体力':'摸牌';
    });
    assert.deepEqual(events.filter(e=>e.skill==='烹刑').map(e=>[e.id,e.kind]),[[t.id,kind],[p.id,kind]]);
  }
});

test('狂死只在交牌后出杀或代闪时播放对应动作，伪装只显示公开身份',()=>{
  const [g,p,t]=table('狂死郎');
  p.hp=1;
  assert.equal(cues(g.awakenKyoshiro(p)).at(-1).skill,'附身');
  const pick=r=>r.title==='狂死'?r.options[0]:null;
  let given=false;
  const slash=cues(g.frenzy(p,t),r=>{
    if (given) return null;
    given=true;
    return pick(r);
  }).find(e=>e.skill==='狂死');
  assert.deepEqual([slash.kind,slash.source,slash.id],['attack',p.id,t.id]);
  const dodge=cues(g.escort(t),pick).find(e=>e.skill==='狂死');
  assert.deepEqual([dodge.kind,dodge.guard,dodge.id],['dodge',p.id,t.id]);
  const mask=cues(g.die(p,t),r=>r.options.slice(0,r.count)).find(e=>e.label==='伪装');
  assert.deepEqual(mask,{id:p.id,kind:'status',label:'伪装'});
});

test('共处和遇害方向相反，感化的四个选择区分受益与代价',()=>{
  const [g,p,t]=table('乙姬');
  const [out,back]=cues(g.coexist(p,'连营',[p]),r=>r.title==='共处'?t:null);
  assert.deepEqual([out.sender,out.id,back.source,back.id,back.skill],[p.id,t.id,t.id,p.id,'遇害']);
  for (const [i,kind] of ['heal','draw','loss','move'].entries()) {
    const [game,queen,source]=table('乙姬');
    const [cue]=cues(game.offerReform(queen,source,1),r=>
      r.type==='multi'?r.options.slice(0,2):r.options.length===1?'发动':r.options[i]);
    if (i<2) assert.deepEqual([cue.choice,cue.id,cue.beneficiary],[kind,queen.id,source.id]);
    else assert.deepEqual([cue.kind,cue.id,cue.skill],[kind,source.id,'感化']);
  }
});
