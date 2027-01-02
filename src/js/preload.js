'use strict';

// Only public roster and deck data determine the request order.
const MatchPreload = (() => {
  function plan({players,lord}, profiles, portraitSrc, deck, cardArt) {
    const opening = [], firstTurn = [], forms = [], common = [], remaining = [], rumble = [];
    const seen = new Set();
    function add(group,url) {
      if (!url || url.startsWith('data:') || seen.has(url)) return;
      seen.add(url);
      group.push(url);
    }
    for (const p of players) {
      // 受控或阵亡结算就能在原座换人，动画开始前先准备好下一张牌面。
      if (p.name==='月光·莫利亚' || p.name==='卡文迪许') add(firstTurn,portraitSrc(profiles.derivedHeroes[p.name][0]));
      const formURL = form => portraitSrc({...p,form,rumble:null});
      if (profiles.sulongBase[p.name]) {
        if (p === lord && p.skills.includes('月狮')) {
          // The first awakening animates both portraits together.
          add(firstTurn,formURL('常态'));
          add(firstTurn,formURL('月狮'));
        } else add(forms,formURL('月狮'));
      }
      if (p.skills.includes('激素')) {
        for (const form of profiles.formsFor(p.name)) {
          if (form!==p.gender) add(p===lord ? firstTurn : forms,formURL(form));
        }
      }
      if (p.skills.includes('变形')) {
        for (const form of profiles.formsFor(p.name)) {
          if (!profiles.portraitForms[p.name]?.[form]) continue;
          // The opening bot choice is always 人类. A human may pick either variant.
          const early = form==='人类' || (p===players[0] && form==='兽类');
          add(early ? opening : rumble,formURL(form));
        }
      }
    }

    // Several printings (e.g. normal, fire and thunder attacks) share one image.
    const counts = new Map();
    for (const c of deck) {
      const url = cardArt(c.name);
      if (url) counts.set(url,(counts.get(url)||0)+1);
    }
    for (const [url,count] of [...counts].sort((a,b)=>b[1]-a[1])) {
      add(count>=5 ? common : remaining,url);
    }
    return {opening,firstTurn,common,forms:forms.concat(rumble),remaining};
  }

  async function load(url,priority) {
    const img = new Image();
    img.fetchPriority = priority;
    img.decoding = 'async';
    img.src = url;
    // A stalled background download must not hold the rest of the queue.
    const timeout = setTimeout(()=>img.removeAttribute('src'),15000);
    try { await img.decode(); }
    finally { clearTimeout(timeout); }
  }

  function idle() {
    return new Promise(resolve=>{
      if (window.requestIdleCallback) window.requestIdleCallback(resolve,{timeout:1200});
      else setTimeout(resolve,80);
    });
  }

  // Never wait for an image in the game loop. Yield between small batches and
  // recheck the match after each yield, including when a new game replaces it.
  function prepare({opening,firstTurn=[],common,forms,remaining}, active, loadImage=load, waitIdle=idle) {
    const warm = async (url,priority) => {
      try { await loadImage(url,priority); }
      catch { /* The visible image can retry a failed speculative request. */ }
    };
    const ready = Promise.all(opening.map(url=>warm(url,'high')));
    const batches = [];
    for (let i=0;i<common.length;i+=4) batches.push(common.slice(i,i+4));
    const commonBatches = batches.length;
    for (let i=0;i<forms.length || i*2<remaining.length;i++) {
      const batch=remaining.slice(i*2,i*2+2);
      if (forms[i]) batch.unshift(forms[i]);
      batches.push(batch);
    }
    let running = false, firstTurnReady, next = 0;
    async function resume(visibleReady) {
      if (running || !active()) return;
      running = true;
      try {
        firstTurnReady ??= Promise.all(firstTurn.map(url=>warm(url,'high')));
        await Promise.all([ready,firstTurnReady]);
        while (next<batches.length && active()) {
          if (next===commonBatches) await visibleReady;
          await waitIdle();
          if (!active()) break;
          await Promise.all(batches[next++].map(url=>warm(url,'low')));
        }
      } finally { running = false; }
    }
    return {openingReady:opening.length ? ready : null,resume};
  }

  // Keep compressed images as data URLs in this page only. Do not use the
  // browser's HTTP cache, blob storage, IndexedDB or Cache Storage for them.
  function portraitCache(limit=16*1024*1024, request=fetch) {
    const saved=new Map(), pending=new Map();
    let size=0;
    function encode(bytes) {
      if (bytes.toBase64) return bytes.toBase64();
      // Older WebViews: use multiples of 3 so only the last chunk has padding.
      const pieces=[], chunk=3*4096;
      for (let i=0;i<bytes.length;i+=chunk) {
        pieces.push(btoa(String.fromCharCode(...bytes.subarray(i,i+chunk))));
      }
      return pieces.join('');
    }
    async function download(url,signal) {
      const response=await request(url,{signal,cache:'no-store',priority:'low'});
      if (!response.ok) throw new Error('立绘加载失败');
      const bytes=new Uint8Array(await response.arrayBuffer());
      if (signal.aborted) return;
      if (!bytes.length) throw new Error('动图内容为空');
      const src='data:image/webp;base64,'+encode(bytes);
      if (src.length<=limit) {
        while (size+src.length>limit) discard(saved.keys().next().value);
        saved.set(url,src);
        size+=src.length;
      }
      return src;
    }
    function discard(url) {
      if (saved.has(url)) {
        size-=saved.get(url).length;
        saved.delete(url);
      }
    }
    function load(url) {
      if (saved.has(url)) {
        const src=saved.get(url);
        saved.delete(url);
        saved.set(url,src);
        return Promise.resolve(src);
      }
      if (!pending.has(url)) {
        const controller=new AbortController();
        // 不让长时间无响应的下载一直占住这一张立绘。
        const timeout=setTimeout(()=>controller.abort(),30000);
        const promise=download(url,controller.signal).finally(()=>{
          clearTimeout(timeout);
          if (pending.get(url)?.controller===controller) pending.delete(url);
        });
        pending.set(url,{controller,promise});
      }
      return pending.get(url).promise;
    }
    function retain(urls) {
      for (const [url,{controller}] of pending) {
        if (urls.has(url)) continue;
        pending.delete(url);
        controller.abort();
      }
    }
    function clear() {
      retain(new Set());
      saved.clear();
      size=0;
    }
    return {load,retain,discard,clear};
  }

  // Keep existing seats running across renders. Stagger new ones so eight
  // large decodes don't compete with the first paint or the opening deal.
  function portraitPlayer(loops,smallLoops,cache) {
    const active=new Map();
    function source(img) {
      const key=img.dataset.loop;
      return img.hasAttribute('data-small') && smallLoops[key] || loops[key];
    }
    function start(img,delay) {
      const url=source(img);
      const entry={stop,failed:false};
      let stopped=false, retried=false;
      function restore() {
        if (!img.dataset.still) return;
        img.src=img.dataset.still;
        delete img.dataset.still;
      }
      function giveUp() {
        entry.failed=true;
        restore();
      }
      function direct() {
        if (stopped || !img.isConnected) return;
        img.addEventListener('error',giveUp,{once:true});
        img.src=url;
      }
      function decodeFailed() {
        // Some browsers allow the WebP URL but block large data URLs.
        cache.discard(url);
        direct();
      }
      async function play() {
        if (stopped || !img.isConnected) return;
        let src;
        if (cache && !url.startsWith('data:')) {
          try {
            src=await cache.load(url);
          } catch {
            if (stopped || !img.isConnected) return;
            if (!retried) {
              retried=true;
              timer=setTimeout(play,600);
              return;
            }
            // A blocked fetch may still work as a regular image request.
          }
          if (stopped || !img.isConnected) return;
        }
        img.dataset.still=img.src;
        img.fetchPriority='low';
        img.decoding='async';
        if (!src) return direct();
        img.addEventListener('error',decodeFailed,{once:true});
        img.src=src;
      }
      function ready() {
        img.removeEventListener('load',ready);
        img.removeEventListener('error',ready);
        play();
      }
      let timer=setTimeout(()=>{
        if (img.complete) play();
        else {
          img.addEventListener('load',ready);
          img.addEventListener('error',ready);
        }
      },delay);
      function stop() {
        stopped=true;
        clearTimeout(timer);
        img.removeEventListener('load',ready);
        img.removeEventListener('error',ready);
        img.removeEventListener('error',decodeFailed);
        img.removeEventListener('error',giveUp);
        restore();
      }
      return entry;
    }
    return (images,retryFailed=false)=>{
      const visible=new Set(images);
      let removed=false;
      for (const [img,entry] of active) {
        if (visible.has(img) && !(retryFailed && entry.failed)) continue;
        entry.stop();
        active.delete(img);
        removed=true;
      }
      if (removed && cache) cache.retain(new Set(Array.from(visible,source)));
      let delay=160;
      for (const img of visible) {
        if (active.has(img)) continue;
        active.set(img,start(img,delay));
        // 牌桌立绘每帧约 67ms。相邻席位间隔 50ms，在 60Hz 屏幕上
        // 错开一个刷新周期，分散循环解码。详情大图沿用原来的间隔。
        delay+=img.hasAttribute('data-small') ? 50 : 70;
      }
    };
  }
  return {plan,prepare,portraitPlayer,portraitCache};
})();

if (typeof module !== 'undefined') module.exports = MatchPreload;
