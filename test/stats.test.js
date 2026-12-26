'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {Game,bot,generals,identities} = require('../src/js/game');
const {journal,totals,rank,csv,average} = require('../src/js/stats');

function storage() {
  const data = new Map();
  return {
    get length(){return data.size;},
    key:i=>[...data.keys()][i], removeItem:key=>data.delete(key), setItem:(key,value)=>data.set(key,value), getItem:key=>data.get(key)??null
  };
}
function match(winner) {
  return {winner,phase:'结算',players:identities.map((role,id)=>({name:generals[id].name,role,alive:id===0,score:0,kills:0}))};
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
  assert.deepEqual(records[0].seats,game.players.map(p=>[p.name,p.role,p.score,p.kills]));
  assert.ok(records[0].seats.every(([, ,score,kills])=>Number.isInteger(score) && Number.isInteger(kills)));
});

test('大话只按本机已结算的有效预言学习，旧战绩、自选和重复保存不计入，导出不带预言',()=>{
  const store=storage(),log=journal(()=>store,'v1');
  log.save(match('反'));
  for (const [id,correct] of [[0,true],[1,true],[1,false],[2,false]]) {
    const game=match('反');
    game.declaration={owner:game.players[0],target:game.players[id]};
    game.players[correct ? id : 0].deathOrder=1;
    log.save(game);
    log.save(game);
  }
  const {forecasts,records}=journal(()=>store,'v2').read();
  assert.equal(forecasts.size,2);
  assert.deepEqual(forecasts.get(generals[1].name),{predictions:2,first:1});
  assert.deepEqual(forecasts.get(generals[2].name),{predictions:1,first:0});
  assert.equal(records.length,5);
  assert.ok(records.every(record=>!('forecast' in record)));
});

test('胜负依身份而非存活计算，忠臣随船长获胜，内奸单独获胜，玩家和人机可分开查看',()=>{
  for (const winner of ['主忠','反','内']) {
    const store = storage(), log = journal(()=>store,'v1');
    const game = match(winner);
    log.save(game);
    const {records} = log.read(), all = totals(records);
    for (const {name,role} of game.players) {
      const result = {games:1,wins:Number(winner.includes(role)),samples:1,score:0,kills:0};
      assert.deepEqual(all.get(name).all,result);
      assert.deepEqual(all.get(name)[role],result);
    }
    assert.deepEqual([...totals(records,'mine').keys()],[game.players[0].name]);
    assert.deepEqual([...totals(records,'bots').keys()],game.players.slice(1).map(p=>p.name));
  }
});

test('身份榜在缺少场均数据时按胜率和出场数降序，过滤未出场与未达最低场次的角色，导出各身份明细',()=>{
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

test('默认依次比较胜率、场均得分、场均击杀，三项相同才比较出场次数',()=>{
  const heroes=['甲','乙','丙','丁','戊'].map(name=>({name}));
  const data=totals([
    {winner:'主忠',seats:[['甲','忠',6,0],['乙','忠',7,1],['丙','忠',7,2],['丁','忠',5,0],['戊','忠',7,2]]},
    {winner:'反',seats:[['甲','忠',0,0],['乙','忠',1,1],['丙','忠',1,1],['戊','忠',1,1]]},
    {winner:'主忠',seats:[['甲','忠',6,1],['乙','忠',7,0],['戊','忠',7,2]]},
    {winner:'反',seats:[['甲','忠',0,0],['乙','忠',1,0],['戊','忠',1,1]]},
    {winner:'主忠',seats:[['甲','忠',6,0]]},
    {winner:'反',seats:[['甲','忠',0,0]]}
  ]);
  for (const role of ['all','忠']) {
    assert.deepEqual(rank(heroes,data,role).map(r=>r.hero.name),['丁','戊','丙','乙','甲']);
  }
  const order=[{key:'score',asc:true},{key:'kills',asc:true},{key:'rate',asc:false}];
  const custom=rank(heroes,data,'忠',1,order);
  assert.deepEqual(custom.map(r=>r.hero.name),['甲','乙','戊','丙','丁']);
  assert.match(csv(custom,data,{忠:'忠臣'}),/"1","甲".*\r\n"2","乙"/);
});

test('自定义排序使用未取整的场均值，升序时缺失数据仍排在零分之后',()=>{
  const heroes=['甲','乙','丙','丁'].map(name=>({name}));
  const data=new Map(heroes.map(({name},i)=>[name,{all:{
    games:300,wins:100,samples:i===3?0:300,score:[301,300,0,0][i],kills:i
  }}]));
  assert.equal(average(data.get('甲').all,'score'),average(data.get('乙').all,'score'));
  assert.deepEqual(rank(heroes,data).map(r=>r.hero.name),['甲','乙','丙','丁']);
  const order=[{key:'score',asc:true},{key:'kills',asc:false},{key:'rate',asc:false}];
  assert.deepEqual(rank(heroes,data,'all',1,order).map(r=>r.hero.name),['丙','乙','甲','丁']);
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

const {sync} = require('../src/js/sync');

function cloud(metadata={},initial) {
  const user={login:'captain',id:17};
  const root='https://api.github.com/repos/captain/onepiecekill-stats';
  let state=initial,revision=0,conflicts=0,access=0;
  async function request(url,options) {
    assert.equal(options.redirect,'error');
    assert.equal(options.credentials,'omit');
    assert.equal(options.headers.Authorization,'Bearer github_pat_mock');
    if (url==='https://api.github.com/user') return Response.json(user);
    if (url===root) return Response.json({private:true,owner:user,name:'onepiecekill-stats',...metadata});
    assert.equal(url,root+'/contents/matches-v1.json');
    access++;
    if (options.method==='GET') return state ? Response.json(state) : Response.json({},{status:404});
    assert.equal(options.method,'PUT');
    const {sha,content}=JSON.parse(options.body);
    if (sha!==state?.sha) {
      conflicts++;
      return Response.json({},{status:409});
    }
    state={type:'file',sha:String(++revision),content,encoding:'base64'};
    return Response.json({});
  }
  return {run:log=>sync(log,'github_pat_mock',{request}),counts:()=>({revision,conflicts,access}),
    file:()=>JSON.parse(Buffer.from(state.content,'base64').toString('utf8'))};
}

test('常规和自定义按开局方式记录，旧局计入综合，最近对局先筛模式再取样',()=>{
  const store=storage(), log=journal(()=>store,'version');
  const game=new Game({lineup:identities.map(role=>({role,general:'随机'})),human:2,random:()=>0.4});
  assert.equal(game.mode,'custom');
  assert.equal(new Game().mode,'regular');
  assert.equal(log.save(game),false);
  const stream=game.run();
  let step=stream.next();
  while (!step.done) step=stream.next(bot(game,step.value));
  assert.equal(log.save(game),true);
  const custom=log.read().records[0];
  assert.equal(custom.mode,'custom');
  const regular={...custom,mode:'regular'},old={...custom};
  delete old.mode;
  const records=[regular,old,custom];
  assert.equal(log.select(records,0).length,3);
  assert.deepEqual(log.select(records,1,'custom'),[custom]);
  assert.deepEqual(log.select(records,0,'legacy'),[old]);
  assert.deepEqual(log.select(records,'current','regular'),[regular]);
});

test('GitHub 在两台设备之间同步自定义对局，按角色和身份合并胜率，不重复统计旧局或常规局',async()=>{
  const a=storage(),b=storage(),phone=journal(()=>a,'v1'),pc=journal(()=>b,'v1');
  const remote=cloud();
  phone.save({...match('主忠'),mode:'custom'});
  pc.save({...match('反'),mode:'custom'});
  pc.save({...match('主忠'),mode:'regular'});
  phone.save(match('主忠'));
  await Promise.all([remote.run(phone),remote.run(pc)]);
  for (const device of [phone,pc]) {
    assert.equal((await remote.run(device)).count,4);
    const rows=device.select(device.read().records,0,'custom');
    assert.equal(rows.length,2);
    assert.equal(totals(rows,'mine').get(generals[0].name).主.wins,1);
  }
  const {matches,customWinRates}=remote.file();
  assert.equal(matches.filter(m=>m.mode==='custom').length,2);
  assert.deepEqual(customWinRates[generals[0].name].主,{games:2,wins:1,rate:'50.0%'});
  assert.deepEqual(customWinRates[generals[7].name].all,{games:2,wins:0,rate:'0.0%'});
  assert.equal(remote.counts().revision,2);
});

test('手机和电脑同时上传遇到版本冲突后重新合并，旧版战绩根据本机键名去重',async()=>{
  const a=storage(), b=storage(), remote=cloud();
  const phone=journal(()=>a,'v1'), pc=journal(()=>b,'v2');
  phone.save(match('主忠'));
  const key=a.key(0), old=JSON.parse(a.getItem(key));
  delete old.id;
  a.setItem(key,JSON.stringify(old));
  pc.save(match('反'));
  await Promise.all([remote.run(phone),remote.run(pc)]);
  assert.equal(remote.counts().conflicts,1);
  for (const device of [phone,pc]) {
    assert.equal((await remote.run(device)).count,2);
    const {records}=device.read();
    assert.deepEqual(records.map(r=>r.version).sort(),['v1','v2']);
    assert.equal(records.find(r=>r.version==='v1').winner,'主忠');
    assert.equal(device.select(records,'current').length,1);
    assert.equal((await remote.run(device)).added,0);
  }
  assert.equal(remote.counts().revision,2);
  pc.save(match('内'));
  assert.equal((await remote.run(pc)).added,1);
  assert.equal((await remote.run(phone)).received,1);
  assert.equal(a.length,3);
});

test('不读写公开、非本人或无写权限仓库的战绩，也不向网络发送不合规格的授权',async()=>{
  const store=storage(), log=journal(()=>store,'v1');
  log.save(match('反'));
  for (const attrs of [{private:false},{owner:{id:22}},{permissions:{push:false}}]) {
    const remote=cloud(attrs);
    await assert.rejects(remote.run(log),/私有战绩仓库|读写权限/);
    assert.equal(remote.counts().access,0);
  }
  await assert.rejects(sync(log,'invalid',{request:()=>assert.fail()}),/细粒度/);
  await assert.rejects(sync(log,'github_pat_mock',{request:async()=>Response.json({},{status:401})}),/过期/);
  assert.equal(store.length,1);
});

test('云端文件损坏、同编号战绩内容不同或本机存储不可用时不覆盖任何战绩',async()=>{
  const store=storage(), log=journal(()=>store,'v1');
  log.save(match('反'));
  const record=log.read().records[0];
  for (const data of [{},{format:'canghai-matches-v1',matches:[{...record,winner:'内'}]}]) {
    const remote=cloud({},{
      type:'file',sha:'a',encoding:'base64',content:Buffer.from(JSON.stringify(data)).toString('base64')
    });
    await assert.rejects(remote.run(log),/格式有误|冲突/);
    assert.equal(remote.counts().revision,0);
    assert.deepEqual(log.read().records,[record]);
  }
  const remote=cloud();
  await assert.rejects(remote.run(journal(()=>{throw new Error();},'v1')),/本机存储异常/);
  assert.equal(remote.counts().revision,0);
});

test('场均只使用有记录的场次，保留真实零分，按身份、座位统计并可排序导出',()=>{
  const heroes=['甲','乙','丙'].map(name=>({name}));
  const records=[
    {winner:'主忠',seats:[['甲','主'],['丙','忠']]},
    {winner:'主忠',seats:[['甲','主',8,1],['乙','忠',7,0]]},
    {winner:'反',seats:[['乙','反',6,0],['甲','忠',0,0]]}
  ];
  const data=totals(records),a=data.get('甲');
  assert.equal(a.all.games,3);
  assert.equal(a.all.samples,2);
  assert.equal(average(a.all,'score'),'4.00');
  assert.equal(average(a.all,'kills'),'0.50');
  assert.equal(average(a.忠,'score'),'0.00');
  assert.equal(average(data.get('丙').all,'score'),'');
  assert.equal(average(totals(records,'mine').get('甲').all,'score'),'8.00');
  assert.equal(average(totals(records,'bots').get('甲').all,'score'),'0.00');
  const board=metric=>rank(heroes,data,'all',1,metric).map(r=>r.hero.name);
  assert.deepEqual(board('kills'),['甲','乙','丙']);
  assert.deepEqual(board('score'),['乙','甲','丙']);
  const text=csv(rank(heroes,data),data,{all:'综合'});
  assert.match(text,/综合场均得分.*综合场均击杀/);
  assert.match(text,/"4.00","0.50","2"/);
});

test('旧战绩不再入榜，只有在所有者验证和同步成功后才清理旧记录，保留零分局及其他设置',async()=>{
  const store=storage(),log=journal(()=>store,'v2');
  log.save(match('反'));
  const current=log.read().records[0];
  const old={...current,id:'older',seats:current.seats.map(s=>s.slice(0,2))};
  const key='zhulu:match:1:'+old.id;
  store.setItem(key,JSON.stringify(old));
  store.setItem('settings','keep');
  assert.deepEqual(log.read().records,[current]);
  const remote=cloud({id:1498673725},{
    type:'file',sha:'0',encoding:'base64',
    content:Buffer.from(JSON.stringify({format:'canghai-matches-v1',matches:[old,current]})).toString('base64')
  });
  await assert.rejects(cloud({id:1498673725,private:false}).run(log));
  assert.ok(store.getItem(key));
  assert.equal((await cloud({id:10}).run(log)).count,2);
  assert.ok(store.getItem(key));
  assert.equal((await remote.run(log)).count,1);
  assert.equal(remote.counts().revision,1);
  assert.equal(store.getItem(key),null);
  assert.equal(store.getItem('settings'),'keep');
  assert.deepEqual(log.read().records,[current]);
  store.setItem(key,JSON.stringify(old));
  assert.equal((await remote.run(log)).added,0);
  assert.equal(remote.counts().revision,1);
  assert.equal(store.getItem(key),null);
});

for (const [old,current] of [
  ['蒙奇·D·路飞（五档）','蒙奇·D·路飞【五档】'],
  ['幻·光月御田','光月御田'],
  ['幻·马歇尔·D·蒂奇','马歇尔·D·蒂奇'],
  ['南子','户子'],
  ['缇娜','日奈']
]) test(current+'改名后合并新旧战绩且保留原始记录',()=>{
  const records=[old,current].map(name=>({winner:'反',seats:[[name,'反',3,1]]}));
  const data=totals(records);
  assert.deepEqual([...data.keys()],[current]);
  assert.deepEqual(data.get(current).反,{games:2,wins:2,samples:2,score:6,kills:2});
  assert.equal(records[0].seats[0][0],old);
});

test('平局在本机和 GitHub 合并后均计入场次，不计胜场或得分，保留击杀',async()=>{
  const a=storage(),b=storage(),phone=journal(()=>a,'v1'),pc=journal(()=>b,'v1');
  const game=match('平局'),remote=cloud();
  game.mode='custom';
  game.players[0].kills=2;
  assert.equal(phone.save(game),true);
  await remote.run(phone);
  await remote.run(pc);
  for (const device of [phone,pc]) {
    const {records}=device.read();
    assert.equal(records.length,1);
    const all=totals(records);
    for (const {name,role,kills} of game.players) {
      const result={games:1,wins:0,samples:1,score:0,kills};
      assert.deepEqual(all.get(name).all,result);
      assert.deepEqual(all.get(name)[role],result);
    }
  }
  assert.deepEqual(remote.file().customWinRates[generals[0].name].主,{games:1,wins:0,rate:'0.0%'});
});
