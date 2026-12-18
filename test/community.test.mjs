import {test} from 'node:test';
import assert from 'node:assert/strict';
import handler from '../netlify/functions/matches.mjs';
import leaderboard from '../netlify/functions/leaderboard.mjs';
import Community from '../src/js/community.js';
import MatchSync from '../src/js/sync.js';
import game from '../src/js/game.js';
import {parseRoster,rosterCache} from '../netlify/roster.mjs';

const publicRoster='https://raw.githubusercontent.com/kimchou825/onepiecekill/main/src/data/generals.json';
const manifest={active:[...game.generals.map(h=>h.name),'新武将'],retired:['旧武将']};

const url='https://example.netlify.app/api/matches';
const root='https://api.github.com/repos/kimchou825/onepiecekill-stats';
const origin='https://kimchou825.github.io';
const row={id:'a0000000-0000-4000-8000-000000000001',version:'abcde1234567',winner:'反',
  seats:game.identities.map((r,i)=>[game.generals[i].name,r,0,0])};
function submit(data=row,method='POST',site=origin) {
  return handler(new Request(url,{method,headers:{origin:site,'content-type':'application/json'},
    body:method==='POST'?JSON.stringify(data):undefined}));
}
function repo(t,{privateRepo=true}={}) {
  const secret='github_pat_test';
  process.env.CANGHAI_STATS_TOKEN=secret;
  const owner={id:1,login:'kimchou825'};
  const meta={owner,id:1498673725,full_name:'kimchou825/onepiecekill-stats',name:'onepiecekill-stats',private:privateRepo};
  const files=new Map();
  let conflicts=0,writes=0;
  t.mock.method(globalThis,'fetch',async(path,opts)=>{
    assert.equal(opts.redirect,'error');
    if (path.startsWith(publicRoster+'?t=')) {
      assert.equal(opts.credentials,'omit');
      assert.equal(new Headers(opts.headers).has('authorization'),false);
      assert.match(new URL(path).search,/^\?t=\d+$/);
      return Response.json(manifest);
    }
    assert.equal(opts.headers.Authorization,'Bearer '+secret);
    if (path==='https://api.github.com/user') return Response.json(owner);
    if (path===root) return Response.json(meta);
    if (path===root+'/contents/community-v1') return Response.json([...files.keys()].map(name=>({name,type:'file'})));
    assert.ok(path.startsWith(root+'/contents/community-v1/'));
    const name=path.split('/').pop();
    assert.match(name,/^[a-f0-9]\.json$/);
    const info=files.get(name);
    if (opts.method==='GET') {
      if (!info) return new Response(null,{status:404});
      if (opts.headers.Accept.includes('raw')) return new Response(Buffer.from(info.content,'base64'));
      return Response.json(info);
    }
    assert.equal(opts.method,'PUT');
    const {sha,content}=JSON.parse(opts.body);
    if (info?.sha!==sha) {conflicts++;return new Response(null,{status:409});}
    files.set(name,{type:'file',content,encoding:'base64',sha:String(++writes)});
    return Response.json({content:'private'});
  });
  return {files,secret,counts:()=>({writes,conflicts})};
}

test('校验来源、方法、字段、长度、身份和武将，非法请求不访问仓库',async t=>{
  const mock=t.mock.method(globalThis,'fetch',()=>assert.fail());
  assert.equal((await submit(row,'GET')).status,405);
  assert.equal((await submit(row,'OPTIONS')).headers.get('Access-Control-Allow-Origin'),origin);
  assert.equal((await submit(row,'POST','https://example.org')).status,403);
  for (const data of [{...row,id:'../'}, {...row,version:'x'}, {...row,winner:'主'},
    {...row,token:'abc'}, {...row,time:1}, {...row,seats:row.seats.slice(1)},
    {...row,seats:row.seats.map(([h])=>[h,'反'])},
    {...row,seats:row.seats.map(([,r])=>[row.seats[0][0],r])}]) {
    assert.equal((await submit(data)).status,400);
  }
  assert.equal((await submit({...row,extra:'x'.repeat(2049)})).status,413);
  delete process.env.CANGHAI_STATS_TOKEN;
  assert.equal((await submit()).status,503);
  assert.equal((await submit(row,'HEAD')).status,503);
  assert.equal(mock.mock.callCount(),0);
});

test('拒绝写入公开仓库，不透传 GitHub 响应',async t=>{
  const db=repo(t,{privateRepo:false});
  const result=await submit();
  assert.equal(result.status,503);
  assert.equal(await result.text(),'');
  assert.equal(db.files.size,0);
});

test('并发提交自动合并，重复提交去重，只有仓库拥有者能单独读取原始战绩',async t=>{
  const db=repo(t);
  const other={...row,id:row.id.slice(0,-1)+'2'};
  const responses=await Promise.all([submit(),submit(other)]);
  for (const res of responses) {
    assert.equal(res.status,204);
    assert.equal(await res.text(),'');
  }
  assert.deepEqual(db.counts(),{writes:2,conflicts:1});
  assert.equal((await submit()).status,204);
  assert.equal((await submit({...row,winner:'内'})).status,409);
  assert.equal(db.counts().writes,2);
  assert.equal((await submit({...row,id:'b'+row.id.slice(1)})).status,204);
  const records=await MatchSync.community(db.secret);
  assert.equal(records.length,3);
  assert.ok(records.every(r=>r.time>0 && r.winner==='反'));
  assert.deepEqual(records[0].seats,row.seats);
  await assert.rejects(MatchSync.community(db.secret,{request:async path=>Response.json(
    path.endsWith('/user') ? {id:7,login:'other'} : {private:true,owner:{id:7},id:9,name:'onepiecekill-stats'}
  )}),/所有者/);
  db.files.get('a.json').content='e30=';
  assert.equal((await submit(other)).status,503);
  assert.equal(db.counts().writes,3);
});

test('默认提交新结算，离线重试沿用同一编号，关闭上传清空队列且不动个人战绩',async()=>{
  const data=new Map([['zhulu:match:1:old','private']]);
  const store={get length(){return data.size;},key:i=>[...data.keys()][i],getItem:k=>data.get(k),
    setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const requests=[];
  let offline=true;
  const request=async(endpoint,opts)=>{
    requests.push({endpoint,opts});
    if (offline) throw new Error();
    return new Response(null,{status:204});
  };
  const connect=()=>Community.reporter(url,()=>store,()=>{},{uuid:()=>row.id,request});
  const client=connect();
  const match={phase:'结算',winner:row.winner,players:row.seats.map(([name,role,score,kills])=>({name,role,score,kills,hand:['private']}))};
  assert.equal(client.enabled(),true);
  await client.submit({...match,phase:'出牌'},row.version);
  assert.equal(requests.length,0);
  await client.submit(match,row.version);
  assert.equal(requests.length,1);
  assert.equal(requests[0].endpoint,url);
  assert.deepEqual(JSON.parse(requests[0].opts.body),row);
  assert.equal(requests[0].opts.credentials,'omit');
  assert.deepEqual(requests[0].opts.headers,{'Content-Type':'application/json'});
  offline=false;
  await connect().flush();
  assert.equal(requests[1].opts.body,requests[0].opts.body);
  await client.submit(match,row.version);
  assert.equal(requests.length,2);
  offline=true;
  await client.submit({...match},row.version);
  assert.equal(data.size,2);
  client.toggle(false);
  await connect().flush();
  assert.equal(data.get('zhulu:match:1:old'),'private');
  assert.equal([...data.keys()].some(key=>key.includes('pending:')),false);
  const reloaded=connect();
  assert.equal(reloaded.enabled(),false);
  const skipped={...match};
  await reloaded.submit(skipped,row.version);
  reloaded.toggle(true);
  await reloaded.submit(skipped,row.version);
  assert.equal(requests.length,3);
  offline=false;
  await reloaded.submit({...match},row.version);
  assert.deepEqual(JSON.parse(requests[3].opts.body),row);
  assert.equal(requests[3].opts.keepalive,true);
});

test('战绩服务就绪检查核对名单和私有仓库，不会添加对局或返回仓库数据',async t=>{
  const db=repo(t);
  const res=await submit(row,'HEAD');
  assert.equal(res.status,204);
  assert.equal(await res.text(),'');
  assert.equal(db.files.size,0);
  assert.equal(globalThis.fetch.mock.calls.filter(c=>c.arguments[0]===root).length,1);
});

test('服务检查不发送战绩或凭据，不接受错误页面',async()=>{
  for (const status of [200,204,404,503]) {
    let probe;
    const ready=await Community.ready(url,async(_,options)=>{
      probe=options;
      return new Response(null,{status});
    });
    assert.equal(ready,status===204);
    assert.equal(probe.method,'HEAD');
    assert.equal(probe.credentials,'omit');
    assert.equal(probe.referrerPolicy,'no-referrer');
    assert.equal(probe.body,undefined);
  }
  assert.equal(await Community.ready(url,async()=>{throw new Error();}),false);
});

test('兼容旧客户端的固定开局记录，保留原始数据并从玩家汇总排除',async t=>{
  const db=repo(t);
  assert.equal((await submit()).status,204);
  const demo={...row,id:row.id.slice(0,-1)+'3',tutorial:true};
  assert.equal((await submit(demo)).status,204);
  assert.equal((await submit(demo)).status,204);
  assert.equal((await submit({...row,tutorial:'yes'})).status,400);
  assert.equal((await submit({...row,tutorial:true})).status,409);
  assert.equal(db.counts().writes,2);
  const records=await MatchSync.community(db.secret);
  const archived=JSON.parse(Buffer.from(db.files.get('a.json').content,'base64')).matches;
  assert.equal(archived.length,2);
  assert.deepEqual(records.map(r=>r.id),[row.id]);
});

test('损坏与被拒绝的旧记录不会阻塞新对局，未配置后台时不发送请求',async()=>{
  const prefix='canghai:reports:'+url+':pending:';
  const data=new Map([[prefix+'broken','{'],[prefix+'old',JSON.stringify({...row,id:'old'})]]);
  const store={get length(){return data.size;},key:i=>[...data.keys()][i],getItem:k=>data.get(k)??null,
    setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const requests=[];
  const request=async(_,opts)=>{
    const entry=JSON.parse(opts.body);
    requests.push(entry.id);
    return new Response(null,{status:entry.id==='old'?400:204});
  };
  const client=endpoint=>Community.reporter(endpoint,()=>store,()=>{},{uuid:()=>row.id,request});
  const match={phase:'结算',winner:row.winner,players:row.seats.map(([name,role,score,kills])=>({name,role,score,kills}))};
  const before=new Map(data);
  const paused=client('');
  await paused.flush();
  await paused.submit(match,row.version);
  assert.equal(requests.length,0);
  assert.deepEqual(data,before,'暂停时保留原队列，不为新对局增加待上传记录');
  await client(url).submit(match,row.version);
  assert.deepEqual(requests,['old',row.id]);
  assert.equal(data.has(prefix+row.id),false);
});

test('旧客户端重试不再写入，保留新战绩的零分、得分与击杀并拒绝异常数据',async t=>{
  const db=repo(t);
  const old={...row,seats:row.seats.map(s=>s.slice(0,2))};
  assert.equal((await submit(old)).status,204);
  assert.equal(db.counts().writes,0);
  const next={...row,id:row.id.slice(0,-1)+'4',seats:row.seats.map(([name,role],i)=>[name,role,i,i===3?2:0])};
  assert.equal((await submit()).status,204);
  const queue=new Map();
  const store={get length(){return queue.size;},key:i=>[...queue.keys()][i],getItem:k=>queue.get(k),
    setItem:(k,v)=>queue.set(k,v),removeItem:k=>queue.delete(k)};
  const client=Community.reporter(url,()=>store,()=>{},{uuid:()=>next.id,request:(_,opts)=>submit(JSON.parse(opts.body))});
  await client.submit({winner:row.winner,phase:'结算',players:next.seats.map(([name,role,score,kills])=>
    ({name,role,score,kills,hand:['private']}))},next.version);
  assert.equal(queue.size,0);
  assert.equal((await submit(next)).status,204);
  const rows=await MatchSync.community(db.secret);
  assert.equal(rows.length,2);
  assert.deepEqual(rows.find(r=>r.id===next.id).seats,next.seats);
  assert.deepEqual(rows.find(r=>r.id===row.id).seats,row.seats);
  for(const stats of [[2,-1],[3,6],[1.5,1],[23,1],[0,0,1],[],[1,'2']]){
    const seats=next.seats.slice();
    seats[0]=[...old.seats[0],...stats];
    assert.equal((await submit({...next,seats})).status,400);
  }
});

const boardURL='https://example.netlify.app/api/leaderboard?version='+row.version;
test('无需玩家授权即可查看汇总，只返回武将统计，不读写个人战绩',async t=>{
  const db=repo(t);
  const publicRead=()=>leaderboard(new Request(boardURL));
  assert.equal((await (await publicRead()).json()).periods[0].count,0);
  const seats=row.seats.map(([name,role],i)=>[name,role,i+1,i===0?2:0]);
  for (const item of [{...row,seats},{...row,id:'b'+row.id.slice(1),version:'ffffffffffff'},
    {...row,id:'c'+row.id.slice(1),tutorial:true}]) {
    assert.equal((await submit(item)).status,204);
  }
  const request=async (path,opts)=>{
    assert.equal(String(path),boardURL);
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.headers,undefined);
    const res=await publicRead();
    assert.equal(res.status,200);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'),origin);
    assert.match(res.headers.get('Netlify-CDN-Cache-Control'),/durable, max-age=60/);
    assert.equal(res.headers.get('Netlify-Vary'),'query=version');
    const body=await res.clone().text();
    for (const key of [db.secret,row.id,'seats','winner','time','tutorial','private','ffffffffffff']) {
      assert.ok(!body.includes(key),key);
    }
    return res;
  };
  const stats=await Community.leaderboard(url,row.version,undefined,request);
  assert.equal(stats[0].count,2);
  assert.equal(stats[30].count,2);
  assert.equal(stats[100].count,2);
  assert.equal(stats.current.count,1);
  const [name,role]=row.seats[0];
  assert.deepEqual(stats[0].mine.get(name)[role],{games:2,wins:0,samples:2,score:1,kills:2});
  assert.equal(stats[0].bots.has(name),false);
  assert.equal(stats[0].bots.size,7);
  assert.equal(stats[0].all.size,8);
  assert.equal(stats.current.all.get(row.seats[3][0]).all.wins,1);
  assert.equal(db.counts().writes,3);
  db.files.get('a.json').content='e30=';
  const failure=await publicRead();
  assert.equal(failure.status,503);
  assert.equal(await failure.text(),'');
  assert.equal(failure.headers.get('Cache-Control'),'no-store');
});

test('汇总按服务端接收时间截取最近30局和100局，旧记录不计入',async t=>{
  const db=repo(t);
  const matches=Array.from({length:102},(_,i)=>({...row,time:i,id:row.id.slice(0,-5)+String(i).padStart(5,'0'),
    seats:row.seats.map(([h,r])=>i===101?[h,r]:[h,r,i<71?1:2,0])}));
  db.files.set('a.json',{type:'file',encoding:'base64',content:Buffer.from(JSON.stringify({
    format:'canghai-community-v1',matches})).toString('base64')});
  const data=await Community.leaderboard(url,row.version,undefined,path=>leaderboard(new Request(path)));
  for (const [period,count,score] of [[0,101,131],[30,30,60],[100,100,130]]) {
    assert.equal(data[period].count,count);
    assert.equal(data[period].mine.get(row.seats[0][0]).all.score,score);
  }
});

test('公开榜单拒绝无效参数、写请求、非私有仓库，网络错误不冒充空榜',async t=>{
  repo(t,{privateRepo:false});
  assert.equal((await leaderboard(new Request(boardURL,{method:'POST'}))).status,405);
  assert.equal((await leaderboard(new Request(boardURL+'X'))).status,400);
  assert.equal((await leaderboard(new Request(boardURL))).status,503);
  await assert.rejects(Community.leaderboard(url,row.version,undefined,async()=>new Response(null,{status:503})));
  await assert.rejects(Community.leaderboard(url,row.version,undefined,async()=>Response.json({periods:{}})));
});

test('GitHub 新武将无需打包进函数即可上报和排行，旧名仅兼容历史战绩',async t=>{
  const db=repo(t);
  const replace=name=>({...row,version:'123456781234',
    seats:[[name,...row.seats[0].slice(1)],...row.seats.slice(1)]});
  const old={...replace('旧武将'),time:1,id:row.id.slice(0,-1)+'5'};
  db.files.set('a.json',{type:'file',sha:'old',encoding:'base64',content:Buffer.from(JSON.stringify({
    format:'canghai-community-v1',matches:[old]})).toString('base64')});
  assert.equal((await submit(replace('未知武将'))).status,400);
  assert.equal((await submit(replace('旧武将'))).status,400);
  assert.ok(globalThis.fetch.mock.calls.every(c=>c.arguments[0].startsWith(publicRoster)));
  assert.equal((await submit(replace('新武将'))).status,204);
  const stats=await Community.leaderboard(url,old.version,undefined,path=>leaderboard(new Request(path)));
  assert.equal(stats[0].count,2);
  for (const name of ['新武将','旧武将']) assert.equal(stats[0].all.get(name).all.games,1);
  assert.equal(db.counts().writes,1);
  assert.equal(globalThis.fetch.mock.calls.filter(c=>c.arguments[0].startsWith(publicRoster)).length,1);
});

test('名单并发读取合并，新版本立即刷新，短暂断网沿用上次有效名单，过期后拒绝',async()=>{
  let now=0, calls=0;
  const read=rosterCache(async()=>{
    calls++;
    if (calls>2) throw Error('offline');
    return parseRoster(calls===1 ? {...manifest,active:manifest.active.slice(0,-1)} : manifest);
  },()=>now);
  const [a,b]=await Promise.all([read('v1'),read('v1')]);
  assert.equal(a,b);
  assert.equal(a.active.has('新武将'),false);
  now+=5000;
  assert.equal(await read('v1'),a);
  assert.equal(calls,1);
  assert.ok((await read('v2')).active.has('新武将'));
  assert.equal(calls,2);
  now+=61000;
  const cached=await read('v2');
  assert.ok(cached.stale && cached.active.has('新武将'));
  now+=900000;
  await assert.rejects(read('v2'),/offline/);
  await assert.rejects(rosterCache(async()=>{throw Error('offline');})(),/offline/);
});

test('拒绝损坏的名单，未能核对的新名字返回可重试错误，不写入战绩',async t=>{
  for (const active of [[],manifest.active.slice(0,7),...['','重复',null,'旧武将','<p>'].map(name=>
    [...manifest.active,name,name==='重复'?name:'其他'])]) {
    assert.throws(()=>parseRoster({...manifest,active}));
  }
  process.env.CANGHAI_STATS_TOKEN='github_pat_test';
  const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({active:[]}));
  const res=await submit({...row,version:'012300000000',seats:[['待发布',...row.seats[0].slice(1)],...row.seats.slice(1)]});
  assert.equal(res.status,503);
  assert.equal(mock.mock.callCount(),1);
  assert.ok(mock.mock.calls[0].arguments[0].startsWith(publicRoster));
});
