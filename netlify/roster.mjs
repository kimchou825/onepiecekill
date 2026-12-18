// Public data from the game repository. Do not reuse the private stats client.
const source='https://raw.githubusercontent.com/kimchou825/onepiecekill/main/src/data/generals.json';
const minute=60_000;

export function parseRoster({active,retired}) {
  if (!Array.isArray(active) || active.length<8 || !Array.isArray(retired)) throw new Error('Invalid roster');
  const all=new Set([...active,...retired]);
  if (all.size!==active.length+retired.length) throw new Error('Duplicate name');
  for (const name of all) {
    if (typeof name!=='string' || !name || name!==name.trim() || name.length>128 || /[<>\u0000-\u001f]/u.test(name))
      throw new Error('Invalid name');
  }
  return {active:new Set(active),all};
}

async function download() {
  // Bucket the public URL by time so GitHub's CDN cannot pin a previous release.
  const response=await fetch(source+'?t='+Math.floor(Date.now()/1000),{
    redirect:'error',credentials:'omit',signal:AbortSignal.timeout(3000)
  });
  if (!response.ok) throw new Error('Roster unavailable');
  return parseRoster(await response.json());
}

export function rosterCache(load=download,now=Date.now) {
  let cached, refreshed=0, pending, lastVersion;
  return async function roster(version) {
    // An updated game.js also changes the rules version. Refresh immediately
    // on that first request, even when the function instance is still warm.
    if (cached && (!version || version===lastVersion) && now()-refreshed<minute) return cached;
    if (!pending) {
      pending=load().then(data=>{
        lastVersion=version;
        refreshed=now();
        cached={...data,stale:false};
        return cached;
      }).catch(error=>{
        if (cached && now()-refreshed<15*minute) return {...cached,stale:true};
        throw error;
      }).finally(()=>{pending=null;});
    }
    return pending;
  };
}

export const roster=rosterCache();
