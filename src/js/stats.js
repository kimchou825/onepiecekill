'use strict';

// Keep one small entry per completed match. Separate keys let two tabs finish
// independently without a read/modify/write race on a shared leaderboard.
const MatchStats = (() => {
  const prefix = 'zhulu:match:1:';
  const outcomes = ['主忠','反','内','平局'];
  const roles = [...'主忠反内'];

  // Merge former names without rewriting synced match records.
  const renamed = new Map([
    ['蒙奇·D·路飞（五档）','蒙奇·D·路飞【五档】'],
    ['幻·光月御田','光月御田'],
    ['幻·马歇尔·D·蒂奇','马歇尔·D·蒂奇'],
    ['南子','户子'],
    ['缇娜','日奈']
  ]);
  const currentName = name => renamed.get(name) ?? name;

  function completed(game) {
    return outcomes.includes(game?.winner) && game.phase==='结算';
  }
  // Old matches only recorded names and roles. Never infer zeroes for them.
  function seatsFor(game) {
    return game.players.map(({name:current,originalName:name=current,role,score,kills})=>
      score===undefined && kills===undefined ? [name,role] : [name,role,score,kills]);
  }
  function validSeats(seats) {
    if (!Array.isArray(seats) || seats.length!==8) return false;
    const size=seats[0]?.length;
    if (size!==2 && size!==4) return false;
    return seats.every(s=>Array.isArray(s) && s.length===size && typeof s[0]==='string' && roles.includes(s[1]) &&
      (size===2 || (Number.isInteger(s[2]) && s[2]>=0 && s[2]<=22 &&
        Number.isInteger(s[3]) && s[3]>=0 && s[3]<=7))) &&
      (size===2 || seats.reduce((n,s)=>n+s[3],0)<=7);
  }
  // Only call on validated rows. Zero scores and kills are real data.
  const scored = record => record.seats[0].length===4;
  function valid(record) {
    return Number.isFinite(record?.time) && outcomes.includes(record.winner) &&
      validSeats(record.seats) && (record.winner!=='平局' || record.seats.every(s=>s[2]===0));
  }

  function journal(getStorage,version) {
    const seen = new WeakMap();
    const pending = new Map();
    function save(game) {
      if (!completed(game)) return false;
      if (seen.has(game)) return seen.get(game);
      const id = globalThis.crypto?.randomUUID?.() || Date.now()+'-'+Math.random();
      const record = {id,time:Date.now(), version, winner:game.winner, seats:seatsFor(game)};
      if (game.mode) record.mode=game.mode;
      const claim=game.declaration;
      if (claim && claim.owner!==claim.target && game.players.some(p=>p.deathOrder===1)) {
        record.forecast=[game.players.indexOf(claim.target),claim.target.deathOrder===1];
      }
      const key = prefix + id;
      try {
        getStorage().setItem(key,JSON.stringify(record));
      } catch {
        pending.set(key,record);
      }
      const saved = !pending.has(key);
      seen.set(game,saved);
      return saved;
    }
    function read({includeLegacy=false}={}) {
      const records = [], forecasts=new Map();
      // Keep forecast outcomes local. Old records have no death order and
      // must not be counted as misses. Only aggregate the predicted hero.
      function add({forecast,...record}) {
        records.push(record);
        if (!Array.isArray(forecast)) return;
        const [id,hit]=forecast;
        if (!Number.isInteger(id) || !record.seats[id] || typeof hit!=='boolean') return;
        const name=currentName(record.seats[id][0]);
        const sample=forecasts.get(name) || {predictions:0,first:0};
        sample.predictions++;
        if (hit) sample.first++;
        forecasts.set(name,sample);
      }
      for (const record of pending.values()) add(record);
      let warning = pending.size ? '部分战绩只保存在本页，刷新后将丢失。' : '';
      try {
        const storage = getStorage();
        for (let i=0; i<storage.length; i++) {
          const key = storage.key(i);
          if (!key?.startsWith(prefix)) continue;
          let record;
          try { record = JSON.parse(storage.getItem(key)); } catch { /* skip damaged entries */ }
          if (valid(record)) add({...record,id:key.slice(prefix.length)});
          else warning = '部分战绩无法读取，已跳过。';
        }
      } catch {
        warning = '浏览器未开放本地存储，战绩只在本页有效。';
      }
      const visible = includeLegacy ? records : records.filter(scored);
      return {records:visible.sort((a,b)=>b.time-a.time),warning,forecasts};
    }
    function removeLegacy(records) {
      const storage = getStorage();
      for (const record of records) {
        if (scored(record)) continue;
        const key = prefix+record.id;
        const current = JSON.parse(storage.getItem(key));
        if (valid(current) && !scored(current)) storage.removeItem(key);
      }
    }
    function select(records,limit,mode='all') {
      // Apply the mode first so "recent 30" means the last 30 games in that mode.
      if (mode!=='all') records=records.filter(row=>(row.mode ?? 'legacy')===mode);
      if (limit==='current') return records.filter(record=>record.version===version);
      return limit ? records.slice(0,limit) : records;
    }
    function merge(records) {
      const storage = getStorage();
      for (const record of records) {
        const key = prefix+record.id;
        if (storage.getItem(key)===null) storage.setItem(key,JSON.stringify(record));
      }
    }
    return {save,read,select,merge,removeLegacy};
  }

  // The first seat always belongs to the local player, even during auto-play.
  function totals(records,scope='all') {
    const byHero = new Map();
    for (const {winner,seats} of records) {
      seats.forEach(([recorded,role,score,kills],index)=>{
        const name=currentName(recorded);
        if ((scope==='mine' && index!==0) || (scope==='bots' && index===0)) return;
        if (!byHero.has(name)) byHero.set(name,Object.fromEntries(['all',...roles].map(r=>[r,{games:0,wins:0}])));
        for (const category of ['all',role]) {
          const entry = byHero.get(name)[category];
          entry.games++;
          if (winner.includes(role)) entry.wins++;
          if (Number.isInteger(score) && Number.isInteger(kills)) {
            entry.samples = (entry.samples || 0)+1;
            entry.score = (entry.score || 0)+score;
            entry.kills = (entry.kills || 0)+kills;
          }
        }
      });
    }
    return byHero;
  }
  function average(entry,metric) {
    return entry?.samples ? (entry[metric]/entry.samples).toFixed(2) : '';
  }
  function rankingOrder(first='rate') {
    return [first,...['rate','score','kills'].filter(key=>key!==first)].map(key=>({key,asc:false}));
  }
  function rank(heroes,byHero,role='all',minimum=1,order=rankingOrder()) {
    if (typeof order==='string') order=rankingOrder(order);
    // Compare raw ratios, not the rounded labels. Missing averages always sort last.
    const value = (row,key) => key==='rate' ? row.wins/row.games : row.samples ? row[key]/row.samples : null;
    return heroes.map(hero=>({hero,...byHero.get(hero.name)?.[role]}))
      .filter(row=>row.games>=minimum)
      .sort((a,b)=>{
        for (const {key,asc} of order) {
          const x=value(a,key), y=value(b,key);
          if (x===y) continue;
          if (x===null) return 1;
          if (y===null) return -1;
          return asc ? x-y : y-x;
        }
        return b.games-a.games || a.hero.name.localeCompare(b.hero.name,'zh');
      });
  }
  function csv(ranking,byHero,roleNames) {
    const categories = Object.keys(roleNames);
    const columns = labels => categories.flatMap(r=>labels.map(col=>roleNames[r]+col));
    const header = ['排名','角色',...columns(['出场','胜场','胜率']),...columns(['场均得分','场均击杀','场均样本'])];
    const rows = ranking.map(({hero},i)=>[i+1,hero.name,...categories.flatMap(r=>{
      const {games,wins} = byHero.get(hero.name)[r];
      return [games,wins,games ? (wins/games*100).toFixed(2)+'%' : ''];
    }),...categories.flatMap(r=>{
      const entry = byHero.get(hero.name)[r];
      return [average(entry,'score'),average(entry,'kills'),entry.samples || 0];
    })]);
    return [header,...rows].map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
  }
  return {journal,totals,rank,rankingOrder,csv,valid,validSeats,seatsFor,average,scored};
})();
if (typeof module!=='undefined') module.exports = MatchStats;
