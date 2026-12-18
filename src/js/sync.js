'use strict';

// Sync only completed records to a separate, private repository belonging
// to the authenticated account. Never send authorization to another origin.
const MatchSync = (()=>{
  const stats = typeof module!=='undefined' ? require('./stats') : MatchStats;
  const repo = 'onepiecekill-stats';
  const format = 'canghai-matches-v1';
  const file = '/contents/matches-v1.json';
  const invalid = '云端战绩格式有误，已停止合并，未覆盖原文件。';

  function encode(data) {
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    let binary = '';
    for (let i=0;i<bytes.length;i+=8192) binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(binary);
  }
  function decode(text) {
    const data = JSON.parse(text);
    if (data?.format!==format || !Array.isArray(data.matches)) throw new Error(invalid);
    const records=new Map();
    for (const row of data.matches) {
      if (!stats.valid(row) || !/^[\w.-]{1,80}$/.test(row.id) || typeof row.id!=='string' ||
          typeof row.version!=='string' || records.has(row.id)) throw new Error(invalid);
      records.set(row.id,row);
    }
    return records;
  }
  async function connect(token,{request=fetch,signal}={}) {
    if (!/^github_pat_[a-zA-Z0-9_]+$/.test(token)) throw new Error('请使用细粒度令牌，仅授权私有战绩仓库。');
    async function api(path,body,raw=false) {
      const headers = {
        Authorization:'Bearer '+token,
        Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json'
      };
      if (body) headers['Content-Type']='application/json';
      const response = await request('https://api.github.com'+path,{
        method:body?'PUT':'GET',headers,body:body&&JSON.stringify(body),
        credentials:'omit', cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal
      });
      if (response.status===401) throw new Error('令牌无效或已过期，请重新连接。');
      if (response.status===403) throw new Error('GitHub 拒绝访问。请检查 Contents 读写权限或稍后重试。');
      if (response.status===404 && !body && (path.endsWith(file) || path.endsWith('/contents/community-v1'))) return null;
      if (!response.ok) {
        const error = new Error(response.status===404 ? '找不到私有战绩仓库，请核对仓库名和令牌授权。' :
          'GitHub 暂时无法同步（'+response.status+'），请稍后重试。');
        error.status=response.status;
        throw error;
      }
      return raw ? response.text() : response.json();
    }

    const account=await api('/user');
    if (!/^[\w-]+$/.test(account.login) || !account.id) throw new Error('无法确认 GitHub 账号。');
    const base='/repos/'+account.login+'/'+repo;
    const meta=await api(base);
    if (meta.private!==true || meta.owner?.id!==account.id || meta.name!==repo)
      throw new Error('仅支持本人名下的私有战绩仓库，请检查仓库可见性。');
    if (meta.permissions?.push===false) throw new Error('请为战绩仓库开启 Contents 读写权限。');

    return {account,meta,api,base};
  }

  async function community(token,options) {
    const {meta,api,base}=await connect(token,options);
    if (meta.id!==1498673725) throw new Error('仅战绩仓库所有者可查看玩家汇总。');
    const path=base+'/contents/community-v1';
    const files=await api(path);
    if (files===null) return [];
    if (!Array.isArray(files)) throw new Error(invalid);
    const records=new Map();
    for (const entry of files) {
      if (!/^[a-f0-9]\.json$/.test(entry.name) || entry.type!=='file') continue;
      const raw=await api(path+'/'+entry.name,undefined,true);
      const data=JSON.parse(raw);
      if (data.format!=='canghai-community-v1' || !Array.isArray(data.matches)) throw new Error(invalid);
      for (const row of data.matches) {
        if (!stats.valid(row) || typeof row.id!=='string' || row.id[0]!==entry.name[0] ||
            records.has(row.id)) throw new Error(invalid);
        records.set(row.id,row);
      }
    }
    return [...records.values()].filter(row=>stats.scored(row) && row.tutorial!==true).sort((a,b)=>b.time-a.time);
  }

  // Keep the summary in the same commit as the matches. Clients always merge
  // the original matches by ID and never add percentages from other devices.
  function customWinRates(matches) {
    const data=stats.totals(matches.filter(row=>row.mode==='custom' && stats.scored(row)));
    const summary=Object.create(null);
    for (const [name,roles] of data) {
      summary[name]={};
      for (const [role,{games,wins}] of Object.entries(roles)) {
        if (games) summary[name][role]={games,wins,rate:(100*wins/games).toFixed(1)+'%'};
      }
    }
    return summary;
  }

  async function sync(journal,token,options) {
    const {account,meta,api,base}=await connect(token,options);
    const owner=meta.id===1498673725;
    for (let attempt=0;attempt<3;attempt++) {
      const info=await api(base+file);
      let remote=new Map();
      if (info) {
        if (info.type!=='file' || !info.sha) throw new Error(invalid);
        const raw=info.encoding==='base64' ? new TextDecoder().decode(Uint8Array.from(atob(info.content),c=>c.charCodeAt(0))) :
          await api(base+file,undefined,true);
        try { remote=decode(raw); } catch { throw new Error(invalid); }
      }
      // Stale tabs can restore retired rows. Only migrate the game owner's repository.
      const {records:all,warning}=journal.read({includeLegacy:true});
      const records=owner ? all.filter(stats.scored) : all;
      const originalSize=remote.size;
      if (owner) for (const [id,row] of remote) if (!stats.scored(row)) remote.delete(id);
      if (warning) throw new Error('本机存储异常，请检查浏览器存储权限和容量。');
      const local=new Map(records.map(r=>[r.id,r]));
      const missing=[...remote.values()].filter(r=>!local.has(r.id));
      const additions=records.filter(r=>!remote.has(r.id));
      for (const row of records) {
        const other=remote.get(row.id);
        if (other && (row.time!==other.time || row.winner!==other.winner || row.version!==other.version || row.mode!==other.mode ||
            JSON.stringify(row.seats)!==JSON.stringify(other.seats))) throw new Error('发现冲突的对局编号，已停止同步。');
      }
      if (additions.length || !info || remote.size!==originalSize) {
        const matches=[...remote.values(),...additions];
        const content=encode({format,matches,customWinRates:customWinRates(matches)});
        try {
          await api(base+file,{message:'同步沧海争锋战绩',content,sha:info?.sha});
        } catch (e) {
          // A second device updated the same file. Refetch and merge against
          // its new SHA instead of overwriting the newer match history.
          if (attempt<2 && [409,422].includes(e.status)) continue;
          throw e;
        }
      }
      try { journal.merge(missing); } catch { throw new Error('战绩已上传，本机存储不足，无法完整下载。'); }
      if (owner && all.length!==records.length) journal.removeLegacy(all);
      return {login:account.login,owner,count:remote.size+additions.length,added:additions.length,received:missing.length};
    }
  }

  // Explicit opt-in on a trusted device. The wrapping key cannot be exported.
  async function credential(action,token) {
    const db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('canghai-sync',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('settings');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    try {
      let value;
      if (action==='save') {
        const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
        const iv=crypto.getRandomValues(new Uint8Array(12));
        const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(token));
        value={key,iv,encrypted};
      }
      const saved=await new Promise((resolve,reject)=>{
        const tx=db.transaction('settings',action==='read'?'readonly':'readwrite');
        const store=tx.objectStore('settings');
        const req=action==='read'?store.get(repo):action==='save'?store.put(value,repo):store.delete(repo);
        tx.oncomplete=()=>resolve(req.result);
        tx.onabort=()=>reject(tx.error);
      });
      if (action==='read' && saved) {
        const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:saved.iv},saved.key,saved.encrypted);
        return new TextDecoder().decode(plain);
      }
    } finally { db.close(); }
  }
  return {sync,credential,community};
})();
if (typeof module!=='undefined') module.exports=MatchSync;
