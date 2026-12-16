'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {Game,bot,generals,identities} = require('../game');
const {journal,totals,rank,csv} = require('../stats');

function storage() {
  const data = new Map();
  return {
    get length(){return data.size;},
    key:i=>[...data.keys()][i], setItem:(key,value)=>data.set(key,value), getItem:key=>data.get(key)
  };
}
function match(winner) {
  return {winner,phase:'结算',players:identities.map((role,id)=>({name:generals[id].name,role,alive:id===0}))};
}

test('未结束的对局不计入，结算后反复查看只记一次，重新加载后保留全部八个座位',()=>{
  const store = storage(), log = journal(()=>store,'v1');
  let seed = 31;
  const game = new Game({random:()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)});
  assert.equal(log.save(game),false);
  assert.equal(store.length,0);
  const stream = game.run();
  let step = stream.next(), count=0;
  while (!step.done) {
    assert.ok(++count<30000);
    step=stream.next(bot(game,step.value));
  }
  assert.equal(log.save(game),true);
  assert.equal(log.save(game),true);
  const {records,warning} = journal(()=>store,'v1').read();
  assert.equal(warning,'');
  assert.equal(records.length,1);
  assert.equal(records[0].winner,step.value);
  assert.deepEqual(records[0].seats,game.players.map(p=>[p.name,p.role]));
});

test('胜负依身份而非存活计算，忠臣随船长获胜，内奸单独获胜，玩家和人机可分开查看',()=>{
  for (const winner of ['主忠','反','内']) {
    const store = storage(), log = journal(()=>store,'v1');
    const game = match(winner);
    log.save(game);
    const {records} = log.read(), all = totals(records);
    for (const {name,role} of game.players) {
      const result = {games:1,wins:Number(winner.includes(role))};
      assert.deepEqual(all.get(name).all,result);
      assert.deepEqual(all.get(name)[role],result);
    }
    assert.deepEqual([...totals(records,'mine').keys()],[game.players[0].name]);
    assert.deepEqual([...totals(records,'bots').keys()],game.players.slice(1).map(p=>p.name));
  }
});

test('身份榜按胜率和出场数降序，过滤未出场与未达最低场次的角色，导出各身份明细',()=>{
  const heroes = ['甲','乙','丙','丁'].map(name=>({name}));
  const records = [
    {winner:'主忠',seats:[['甲','主'],['乙','忠'],['丙','忠']]},
    {winner:'主忠',seats:[['乙','主'],['甲','忠']]},
    {winner:'反',seats:[['甲','主'],['丙','反']]}
  ];
  const data=totals(records);
  assert.deepEqual(data.get('甲').all,{games:3,wins:2});
  const captain=rank(heroes,data,'主');
  assert.deepEqual(captain.map(r=>r.hero.name),['乙','甲']);
  assert.deepEqual(rank(heroes,data,'主',2).map(r=>r.hero.name),['甲']);
  assert.deepEqual(rank(heroes,data,'反').map(r=>r.hero.name),['丙']);
  assert.deepEqual(rank(heroes,data).map(r=>r.wins),[2,2,2]);
  assert.deepEqual(rank(heroes,data).map(r=>r.games),[2,2,3]);
  const text=csv(captain,data,{主:'船长',忠:'忠臣',内:'内奸'});
  assert.match(text,/"2","甲","2","1","50.00%","1","1","100.00%","0","0",""/);
});

test('同一浏览器中的不同规则版本独立筛选，最近对局按结算时间取样',()=>{
  const store = storage(), current = journal(()=>store,'b');
  journal(()=>store,'a').save(match('内'));
  current.save(match('反'));
  const {records}=current.read();
  assert.equal(records.length,2);
  assert.deepEqual(current.select(records,'current').map(m=>m.winner),['反']);
  assert.equal(current.select(records,1).length,1);
  assert.ok(records[0].time>=records[1].time);
});

test('禁用存储仍可查看当前页面内战绩，损坏记录不影响其他统计',()=>{
  const blocked=journal(()=>{throw new Error('denied');},'v1');
  const g=match('反');
  assert.equal(blocked.save(g),false);
  blocked.save(g);
  assert.equal(blocked.read().records.length,1);
  assert.match(blocked.read().warning,/本页/);
  const store=storage(), log=journal(()=>store,'v1');
  log.save(g);
  store.setItem(store.key(0)+'broken','{');
  store.setItem('other','foo');
  assert.match(log.read().warning,/跳过/);
  assert.equal(log.read().records.length,1);
});
