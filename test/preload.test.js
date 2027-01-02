'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const profiles = require('../src/js/hero-profiles');
const {generals,deck} = require('../src/js/game');
const {plan,prepare} = require('../src/js/preload');

function portraits(...names) {
  const players = names.map(name=>generals.find(h=>h.name===name));
  return plan({players,lord:players[0]},profiles,h=>profiles.portraitFor(h)+'?v=1',[],()=>null);
}

test('只为本局角色准备变身插画，优先船长月狮，护主的贝波排在后台',()=>{
  const empty = portraits('荒牧','宾兹');
  assert.deepEqual(empty.opening,[]);
  assert.deepEqual(empty.forms,[]);
  const {firstTurn,forms} = portraits('犬岚【月狮】','加洛特【月狮】','贝波【月狮】');
  assert.deepEqual(firstTurn,['assets/generals/inuarashi.jpg?v=1','assets/generals/inuarashi_sulong.jpg?v=1']);
  assert.deepEqual(forms,['assets/generals/carrot_sulong.jpg?v=1','assets/generals/bepo_sulong.jpg?v=1']);
  assert.deepEqual(portraits('贝波【月狮】').firstTurn,[]);
});

test('伊万科夫仅在场时预载男女两张备用立绘，船长优先且不阻塞开局',()=>{
  const hero='安普里奥·伊万科夫';
  const alternates=['assets/generals/ivankov_male.jpg?v=1','assets/generals/ivankov_female.jpg?v=1'];
  const captain=portraits(hero,'荒牧'), other=portraits('荒牧',hero);
  assert.deepEqual(captain.opening,[]);
  assert.deepEqual(captain.firstTurn,alternates);
  assert.deepEqual(captain.forms,[]);
  assert.deepEqual(other.opening,[]);
  assert.deepEqual(other.firstTurn,[]);
  assert.deepEqual(other.forms,alternates);
});

test('白马与僵尸只为当局卡文迪许和莫利亚提前准备，不阻塞开局',()=>{
  const {opening,firstTurn,forms}=portraits('宾兹','卡文迪许','月光·莫利亚');
  assert.deepEqual(opening,[]);
  assert.deepEqual(firstTurn,['assets/generals/hakuba.png?v=1','assets/generals/zombie.png?v=1']);
  assert.deepEqual(forms,[]);
  assert.deepEqual(portraits('宾兹').firstTurn,[]);
});

test('乔巴优先准备开局变形，蓝波、怪物和备用形态稍后载入',()=>{
  const chopper='托尼·托尼·乔巴';
  const human=portraits(chopper);
  const bot=portraits('荒牧',chopper);
  assert.deepEqual(human.opening,['assets/generals/chopper_human.jpg?v=1','assets/generals/chopper_beast.jpg?v=1']);
  assert.deepEqual(bot.opening,[human.opening[0]]);
  const expected=Object.values(profiles.portraitForms[chopper]).filter(Boolean).map(url=>url+'?v=1');
  for (const {opening,forms} of [human,bot]) assert.deepEqual([...opening,...forms],expected);
});

test('根据公开牌堆合并同图卡牌，忽略自定义和离线内嵌图片',()=>{
  const art = name=>['攻','雷攻','炎攻'].includes(name) ? 'sha.png'
    : name==='拆营' ? 'guohe.png' : name==='闪' ? null : name==='麒麟弓' ? 'qilin.png' : 'data:image/png;base64,abc';
  const {common,remaining}=plan({players:[]},profiles,profiles.portraitFor,deck,art);
  assert.deepEqual(common,['sha.png','guohe.png']);
  assert.deepEqual(remaining,['qilin.png']);
});

test('开局特效完成后等待空闲，低优先级分批加载，失败不影响后续图片',async()=>{
  const calls=[];
  let finish;
  const load=(url,priority)=>{
    calls.push(priority+' '+url);
    if (url==='开局') return new Promise(resolve=>{ finish=resolve; });
    if (url==='失败') throw Error('加载失败');
  };
  const {resume}=prepare({
    opening:['开局'],common:['失败','甲','乙','丙','丁'],forms:['月狮','怪物'],remaining:['戊','己','庚']
  },()=>true,load,async()=>{calls.push('空闲');});
  const work=resume();
  await resume();
  assert.deepEqual(calls,['high 开局']);
  finish();
  await work;
  assert.deepEqual(calls,['high 开局','空闲','low 失败','low 甲','low 乙','low 丙','空闲','low 丁',
    '空闲','low 月狮','low 戊','low 己','空闲','low 怪物','low 庚']);
});

test('等待空闲时退出牌桌会暂停队列，继续对局不重复加载，重开后旧队列不再发请求',async()=>{
  let current=true;
  const seen=[];
  const {resume}=prepare({opening:[],common:['第一批'],forms:['第二批','第三批'],remaining:[]},
    ()=>current,async url=>{seen.push(url);current=false;},async()=>{});
  await resume();
  assert.deepEqual(seen,['第一批']);
  await resume();
  assert.deepEqual(seen,['第一批']);
  current=true;
  await resume();
  assert.deepEqual(seen,['第一批','第二批']);
  current=true;
  const {resume:old}=prepare({opening:[],common:['旧对局'],forms:[],remaining:[]},
    ()=>current,async url=>seen.push(url),async()=>{current=false;});
  await old();
  assert.deepEqual(seen,['第一批','第二批']);
});

test('船长变身图优先，首屏立绘就绪后再补备用形态和剩余卡图',async()=>{
  const seen=[];
  const {resume,openingReady}=prepare({
    opening:[],firstTurn:['常态','月狮'],common:['常用'],forms:['备用'],remaining:['其余']
  },()=>true,async url=>seen.push(url),async()=>{});
  assert.equal(openingReady,null);
  let ready;
  const visible=new Promise(resolve=>{ready=resolve;});
  const work=resume(visible);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(seen,['常态','月狮','常用']);
  ready();
  await work;
  await resume(visible);
  assert.deepEqual(seen,['常态','月狮','常用','备用','其余']);
});

test('八席错开加载并同时循环，重绘不重播，离开牌桌还原静态图',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {portraitPlayer}=require('../src/js/preload');
  const sync=portraitPlayer({a:'full'},{a:'small'});
  const seat=()=>Object.assign(new EventTarget(),{
    src:'still',dataset:{loop:'a'},hasAttribute:name=>name==='data-small',
    complete:true,naturalWidth:360,isConnected:true
  });
  const seats=Array.from({length:8},seat);
  sync(seats);
  t.mock.timers.tick(180);
  assert.equal(seats.filter(img=>img.src==='small').length,1);
  sync(seats);
  // 第二席在首帧循环（约 67ms）前启播，重绘不重排已有的启动计时。
  t.mock.timers.tick(40);
  assert.equal(seats.filter(img=>img.src==='small').length,2);
  t.mock.timers.tick(560);
  assert.ok(seats.every(img=>img.src==='small' && img.dataset.still==='still'));
  sync(seats);
  assert.ok(seats.every(img=>img.src==='small'));
  const detail=Object.assign(seat(),{hasAttribute:()=>false});
  sync([detail]);
  assert.ok(seats.every(img=>img.src==='still' && !img.dataset.still));
  t.mock.timers.tick(200);
  assert.equal(detail.src,'full');
  detail.dispatchEvent(new Event('error'));
  assert.equal(detail.src,'still');
  sync(seats);
  sync([]);
  t.mock.timers.tick(1000);
  assert.ok(seats.every(img=>img.src==='still'));
});

test('翻到背面的角色即使静态图刚加载完也不会启动动图',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {portraitPlayer}=require('../src/js/preload');
  const sync=portraitPlayer({a:'full'},{});
  const img=Object.assign(new EventTarget(),{
    src:'still',dataset:{loop:'a'},hasAttribute:()=>false,complete:false,isConnected:true
  });
  sync([img]);
  t.mock.timers.tick(300);
  sync([]);
  img.naturalWidth=360;
  img.dispatchEvent(new Event('load'));
  assert.equal(img.src,'still');
});

test('动图仅在页面内复用，按最近使用淘汰，版本更新或清空后重新请求',async()=>{
  const calls=[];
  const cache=require('../src/js/preload').portraitCache(54,async(url,options)=>{
    calls.push(url);
    assert.equal(options.cache,'no-store');
    return new Response(new Uint8Array([1,2,3]));
  });
  const a=cache.load('a');
  assert.equal(cache.load('a'),a);
  assert.equal(await a,'data:image/webp;base64,AQID');
  for (const key of ['b','a','c','a','b','b?v=2']) await cache.load(key);
  assert.deepEqual(calls,['a','b','c','b','b?v=2']);
  cache.clear();
  await cache.load('b?v=2');
  assert.equal(calls.length,6);
});

test('翻牌会取消过期请求，晚到的结果不会覆盖重新打开的动图',async()=>{
  const requests=[];
  const cache=require('../src/js/preload').portraitCache(1024,(url,{signal})=>
    new Promise(resolve=>requests.push({signal,resolve})));
  const slow=cache.load('a');
  cache.retain(new Set(['a']));
  assert.equal(requests[0].signal.aborted,false);
  cache.retain(new Set());
  assert.equal(requests[0].signal.aborted,true);
  const current=cache.load('a');
  requests[0].resolve(new Response('old'));
  assert.equal(await slow,undefined);
  assert.equal(cache.load('a'),current);
  requests[1].resolve(new Response('new'));
  assert.equal(await current,'data:image/webp;base64,bmV3');
  assert.equal(await cache.load('a'),await current);
});

test('失败和超出缓存上限的动图不留存，大文件分块编码后可还原',async()=>{
  const bytes=Buffer.alloc(30001,146);
  let count=0;
  const cache=require('../src/js/preload').portraitCache(64,async()=>
    ++count===1 ? new Response(null,{status:404}) : new Response(bytes));
  await assert.rejects(cache.load('a'));
  assert.equal(await cache.load('a'),'data:image/webp;base64,'+bytes.toString('base64'));
  await cache.load('a');
  assert.equal(count,3);
});

function portraitFixture(t,request) {
  t.mock.timers.enable({apis:['setTimeout']});
  const {portraitCache,portraitPlayer}=require('../src/js/preload');
  const cache=portraitCache(1024,request);
  const sync=portraitPlayer({a:'full?v=1'},{a:'small?v=1'},cache);
  const image=small=>Object.assign(new EventTarget(),{
    src:'still',dataset:{loop:'a'},hasAttribute:key=>small && key==='data-small',
    complete:true,naturalWidth:360,isConnected:true
  });
  const tick=async ms=>{
    t.mock.timers.tick(ms);
    await new Promise(resolve=>setImmediate(resolve));
  };
  return {sync,seat:image(true),detail:image(false),tick};
}

test('动图下载短暂失败时保留静态图，重试成功仍使用内存缓存',async t=>{
  let calls=0;
  const {sync,detail,tick}=portraitFixture(t,async()=>++calls===1 ? new Response('') : new Response('ok'));
  sync([detail]);
  await tick(200);
  assert.equal(detail.src,'still');
  await tick(600);
  assert.equal(detail.src,'data:image/webp;base64,b2s=');
  sync([]);
  sync([detail]);
  await tick(200);
  assert.equal(calls,2);
  assert.equal(detail.src,'data:image/webp;base64,b2s=');
});

test('下载持续被拦时仅重试一次再直连，联网后仅补载失败立绘',async t=>{
  const calls=[];
  let blocked=true;
  const {sync,seat,detail,tick}=portraitFixture(t,async url=>{
    calls.push(url);
    if (blocked) throw new TypeError('blocked');
    return new Response('ok');
  });
  sync([seat,detail]);
  await tick(300);
  await tick(600);
  assert.deepEqual([seat.src,detail.src],['small?v=1','full?v=1']);
  detail.dispatchEvent(new Event('error'));
  assert.equal(detail.src,'still');
  sync([seat,detail]);
  await tick(5000);
  assert.deepEqual(calls,['small?v=1','full?v=1','small?v=1','full?v=1']);
  blocked=false;
  sync([seat,detail],true);
  await tick(250);
  assert.equal(calls.length,5);
  assert.equal(calls[4],'full?v=1');
  assert.equal(seat.src,'small?v=1');
  assert.equal(detail.src,'data:image/webp;base64,b2s=');
  sync([]);
  assert.deepEqual([seat.src,detail.src],['still','still']);
});

test('内存动图解码失败时直接用原链接，原链接失败后恢复静态图',async t=>{
  let calls=0;
  const {sync,seat,tick}=portraitFixture(t,async()=>{calls++;return new Response('bad');});
  sync([seat]);
  await tick(200);
  seat.dispatchEvent(new Event('error'));
  assert.equal(seat.src,'small?v=1');
  assert.equal(seat.dataset.still,'still');
  seat.dispatchEvent(new Event('error'));
  assert.equal(seat.src,'still');
  sync([seat],true);
  await tick(200);
  assert.equal(calls,2);
});

test('离开牌桌后取消等待中的重试和下载，迟到的失败不触发直连',async t=>{
  let calls=0;
  const {sync,seat,detail,tick}=portraitFixture(t,(url,{signal})=>{
    calls++;
    if (url.startsWith('small')) throw new Error('offline');
    return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)));
  });
  sync([seat,detail]);
  await tick(300);
  sync([]);
  await tick(1000);
  assert.equal(calls,2);
  assert.deepEqual([seat.src,detail.src],['still','still']);
});

test('动图请求长时间无响应会超时，第二次超时后走直连',async t=>{
  const {sync,seat,tick}=portraitFixture(t,(_, {signal})=>
    new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason))));
  sync([seat]);
  await tick(200);
  await tick(30000);
  await tick(600);
  await tick(30000);
  assert.equal(seat.src,'small?v=1');
});
