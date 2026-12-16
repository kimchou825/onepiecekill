'use strict';

// Separate opt-in queue. Personal sync records and credentials never enter it.
const Community = (()=>{
  // Check deployment without submitting a match, cookies, or a player identity.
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
    const consent=prefix+'enabled';
    const queue=prefix+'pending:';
    const ids=new WeakMap();
    let retry;
    let controller, message='';
    function enabled() {
      try { return !!endpoint && getStorage().getItem(consent)==='yes'; }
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
    function toggle(on) {
      if (!endpoint) return;
      try {
        const store=getStorage();
        if (on) store.setItem(consent,'yes');
        else {
          clearTimeout(retry);
          controller?.abort();
          store.removeItem(consent);
          for (const key of keys()) store.removeItem(key);
        }
        notify(on?'已开启，等待新对局结算。':'已关闭分享。');
      } catch { notify('浏览器存储不可用，请检查设置。'); }
    }
    function submit(game,version) {
      if (!enabled() || game.phase!=='结算' || !game.winner || ids.has(game)) return;
      try {
        const id=uuid();
        const row={id,version,winner:game.winner,seats:game.players.map(p=>[p.name,p.role])};
        getStorage().setItem(queue+id,JSON.stringify(row));
        ids.set(game,id);
      } catch { notify('无法保存待分享的对局。'); return; }
      return flush();
    }
    async function flush() {
      if (!enabled() || controller) return;
      clearTimeout(retry);
      const run=controller=new AbortController();
      let sent=false;
      try {
        while (enabled() && !run.signal.aborted) {
          const key=keys()[0];
          if (!key) {
            if (sent) notify('已分享，感谢参与平衡测试。');
            return;
          }
          notify('正在分享战绩…');
          const {id,version,winner,seats}=JSON.parse(getStorage().getItem(key));
          const timer=setTimeout(()=>run.abort(),18000);
          let response;
          try {
            response=await request(endpoint,{
              method:'POST',headers:{'Content-Type':'application/json'},
              body:JSON.stringify({id,version,winner,seats}),signal:run.signal,
              credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store'
            });
          } finally { clearTimeout(timer); }
          if (response.status===429) retry=setTimeout(flush,65000);
          if (response.status!==204) throw new Error();
          getStorage().removeItem(key);
          sent=true;
        }
      } catch {
        if (enabled()) notify('分享未完成，已保留待重试的对局。');
      } finally { controller=null; }
    }
    return {enabled,toggle,submit,flush,status:()=>message};
  }
  return {reporter,ready};
})();
if (typeof module!=='undefined') module.exports=Community;
