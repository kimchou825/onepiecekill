'use strict';

// Only new settlements enter this queue. A random ID identifies a single
// result across retries, never a device, account or personal journal entry.
const Community = (()=>{
  const stats = typeof module!=='undefined' ? require('./stats') : MatchStats;
  async function ready(endpoint,request=fetch) {
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),8000);
    try {
      const response=await request(endpoint,{
        method:'HEAD',credentials:'omit',referrerPolicy:'no-referrer',
        redirect:'error',cache:'no-store',signal:controller.signal
      });
      return response.status===204;
    } catch { return false; }
    finally { clearTimeout(timer); }
  }
  function reporter(endpoint,getStorage,onChange,{request=fetch,uuid=()=>crypto.randomUUID()}={}) {
    const prefix='canghai:reports:'+endpoint+':';
    const preference=prefix+'enabled';
    const queue=prefix+'pending:';
    const seen=new WeakSet();
    let retry, controller, message='', disabled=false;
    function enabled() {
      try { return !!endpoint && !disabled && getStorage().getItem(preference)!=='no'; }
      catch { return false; }
    }
    function keys() {
      const store=getStorage(), result=[];
      for (let i=0;i<store.length;i++) {
        const k=store.key(i);
        if (k?.startsWith(queue)) result.push(k);
      }
      return result;
    }
    function notify(text) { message=text; onChange(); }
    function stop() {
      clearTimeout(retry);
      controller?.abort();
    }
    function toggle(on) {
      if (!endpoint) return;
      disabled=!on;
      if (!on) stop();
      try {
        const store=getStorage();
        store.setItem(preference,on?'yes':'no');
        if (!on) for (const key of keys()) store.removeItem(key);
        disabled=false;
        notify(on?'已开启，从下一次结算起生效。':'已关闭，已清空待上传战绩。');
      } catch { notify('无法保存设置，请检查浏览器存储权限。'); }
    }
    function submit(game,version) {
      if (game.phase!=='结算' || !game.winner || seen.has(game)) return;
      seen.add(game);
      if (!enabled()) return;
      try {
        const id=uuid();
        const row={id,version,winner:game.winner,seats:stats.seatsFor(game)};
        getStorage().setItem(queue+id,JSON.stringify(row));
      } catch { notify('无法在本机暂存本局战绩。'); return; }
      return flush();
    }
    function later(delay) {
      retry=setTimeout(flush,delay);
      retry.unref?.();
    }
    async function flush() {
      if (!enabled() || controller) return;
      clearTimeout(retry);
      const run=controller=new AbortController();
      let sent=false, failed=false;
      try {
        // A malformed or permanently rejected record must not block later games.
        const skipped=new Set();
        while (enabled() && !run.signal.aborted) {
          const key=keys().find(k=>!skipped.has(k));
          if (!key) {
            if (failed) notify('部分战绩未能上传，已保留在本机。');
            else if (sent) notify('战绩已上传。');
            return;
          }
          let row;
          try { row=JSON.parse(getStorage().getItem(key)); } catch { /* damaged local entry */ }
          if (!row || key!==queue+row.id) { skipped.add(key); failed=true; continue; }
          const {id,version,winner,seats}=row;
          const payload={id,version,winner,seats};
          // Preserve the label on queued results from older clients.
          if (row.tutorial===true) payload.tutorial=true;
          const timer=setTimeout(()=>run.abort(),18000);
          let response;
          try {
            response=await request(endpoint,{
              method:'POST',headers:{'Content-Type':'application/json'},
              body:JSON.stringify(payload),signal:run.signal,keepalive:true,
              credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store'
            });
          } finally { clearTimeout(timer); }
          if (!enabled()) return;
          if ([400,409,413].includes(response.status)) { skipped.add(key); failed=true; continue; }
          if (response.status!==204) throw new Error();
          getStorage().removeItem(key);
          sent=true;
        }
      } catch {
        if (enabled()) {
          notify('战绩已暂存，稍后自动重试。');
          later(65000);
        }
      } finally { controller=null; }
    }
    return {enabled,toggle,submit,flush,stop,status:()=>message};
  }
  async function leaderboard(endpoint,version,signal,request=fetch) {
    const url=new URL('/api/leaderboard',endpoint);
    url.searchParams.set('version',version);
    const response=await request(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal});
    if (!response.ok) throw new Error();
    const result=await response.json();
    if (result.version!==version) throw new Error();
    const periods=result.periods;
    for (const key of [0,'current',30,100]) {
      // A recent window covering every match shares the all-time totals.
      if ((key===30 || key===100) && periods[0].count<=key) {
        periods[key]=periods[0];
        continue;
      }
      const period=periods[key];
      if (!Number.isSafeInteger(period.count) || period.count<0) throw new Error();
      for (const scope of ['all','mine','bots']) {
        if (!Array.isArray(period[scope])) throw new Error();
        for (const [name,entries] of period[scope]) {
          if (typeof name!=='string') throw new Error();
          for (const role of ['all',...'主忠反内']) {
            const {games,wins,samples=0,score=0,kills=0}=entries[role];
            if (![games,wins,samples,score,kills].every(n=>Number.isSafeInteger(n) && n>=0) ||
                games>period.count || wins>games || samples!==games) throw new Error();
          }
        }
        period[scope]=new Map(period[scope]);
      }
    }
    return periods;
  }
  return {reporter,ready,leaderboard};
})();
if (typeof module!=='undefined') module.exports=Community;
