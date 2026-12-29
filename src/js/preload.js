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
      const formURL = form => portraitSrc({...p,form,rumble:null});
      if (profiles.sulongBase[p.name]) {
        if (p === lord && p.skills.includes('月狮')) {
          // The first awakening animates both portraits together.
          add(firstTurn,formURL('常态'));
          add(firstTurn,formURL('月狮'));
        } else add(forms,formURL('月狮'));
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

  // Keep existing seats running across renders. Stagger new ones so eight
  // large decodes don't compete with the first paint or the opening deal.
  function portraitPlayer(loops,smallLoops) {
    const active=new Map();
    function start(img,delay) {
      const key=img.dataset.loop;
      const url=img.hasAttribute('data-small') && smallLoops[key] || loops[key];
      function restore() {
        if (!img.dataset.still) return;
        img.src=img.dataset.still;
        delete img.dataset.still;
      }
      function play() {
        if (!img.isConnected || !img.naturalWidth) return;
        img.dataset.still=img.src;
        img.fetchPriority='low';
        img.decoding='async';
        img.addEventListener('error',restore,{once:true});
        img.src=url;
      }
      const timer=setTimeout(()=>{
        if (img.complete) play();
        else img.addEventListener('load',play,{once:true});
      },delay);
      return ()=>{
        clearTimeout(timer);
        img.removeEventListener('load',play);
        img.removeEventListener('error',restore);
        restore();
      };
    }
    return images=>{
      const visible=new Set(images);
      for (const [img,stop] of active) {
        if (visible.has(img)) continue;
        stop();
        active.delete(img);
      }
      let delay=160;
      for (const img of visible) {
        if (active.has(img)) continue;
        active.set(img,start(img,delay));
        delay+=70;
      }
    };
  }
  return {plan,prepare,portraitPlayer};
})();

if (typeof module !== 'undefined') module.exports = MatchPreload;
