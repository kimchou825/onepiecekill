'use strict';

// A cue is painted once, after the board has settled. The game never waits
// for animations, and no temporary card or line participates in hit testing.
const TableMotion = (() => {
  const layer = document.getElementById('effects');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const seat = id => document.querySelector(`[data-seat="${id}"]`);
  let speed = 1;
  const turning = new Set();

  function setSpeed(value) {
    speed = value;
    for (const a of turning) a.updatePlaybackRate(speed);
    for (const a of layer.getAnimations({subtree:true})) a.updatePlaybackRate(speed);
  }
  function clear() {
    for (const a of layer.getAnimations({subtree:true})) a.cancel();
    layer.replaceChildren();
    for (const a of turning) a.cancel();
    turning.clear();
    for (const card of document.querySelectorAll('#hand .dealing')) card.classList.remove('dealing');
  }
  reduced.addEventListener('change',clear);

  function animate(node, frames, duration, delay = 0) {
    const a = node.animate(frames,{duration,delay,fill:'both'});
    a.playbackRate = speed;
    return a;
  }
  function point(node, x = .5, y = .5) {
    const box = node.getBoundingClientRect();
    const base = layer.getBoundingClientRect();
    return { x:box.left - base.left + box.width*x, y:box.top - base.top + box.height*y,
      w:box.width, h:box.height };
  }
  function place(className, at) {
    const el = document.createElement('div');
    el.className = className;
    el.style.left = at.x+'px';
    el.style.top = at.y+'px';
    layer.append(el);
    return el;
  }

  // Bend the line away from the hand and the status bar. Trim both ends
  // along the curve's tangents to leave room for the source and target seals.
  function trajectory(a,b,includesSelf) {
    const dx = b.x-a.x, dy = b.y-a.y;
    const horizontal = Math.abs(dx) > Math.abs(dy);
    const midX = (a.x+b.x)/2, midY = (a.y+b.y)/2;
    const side = horizontal ? Math.sign(dx)*(midY < layer.clientHeight*.34 ? 1 : -1)
      : Math.sign(dy)*(midX < layer.clientWidth*.5 ? -1 : 1);
    const bend = side*Math.min(.23,layer.clientHeight*.3/Math.hypot(dx,dy));
    let x = midX-dy*bend, y = midY+dx*bend;
    // In portrait the prompt sits immediately above the bottom-left seat.
    // Route incoming and outgoing lines along its left margin.
    const lower = a.y > b.y ? a : b;
    if (includesSelf && layer.clientWidth < layer.clientHeight) {
      x = lower.x - Math.max(24,Math.abs(dx)*.24);
      y = midY - Math.min(Math.abs(dy)*.7,Math.abs(dx)*.56);
    }
    function inset(p,margin) {
      const k = Math.min(.45,margin/Math.hypot(x-p.x,y-p.y));
      return `${p.x+(x-p.x)*k} ${p.y+(y-p.y)*k}`;
    }
    return `M${inset(a,5)} Q${x} ${y} ${inset(b,b.w*.18)}`;
  }

  function aim(source,targets,name,preview = true) {
    const start = point(seat(source),.6,.38);
    const moving = !preview && !reduced.matches;
    for (const id of targets) {
      const end = point(seat(id),.6,.38);
      const path = trajectory(start,end,source === 0 || id === 0);
      const trace = document.createElement('div');
      trace.className = preview ? 'trace preview' : 'trace';
      trace.dataset.attack = name;
      trace.style.setProperty('--source-x',start.x+'px');
      trace.style.setProperty('--source-y',start.y+'px');
      trace.innerHTML = `<svg>
        <path d="${path}" pathLength="1" class="outline"/>
        <path d="${path}" pathLength="1" class="core"/>
        <path d="${path}" pathLength="1" class="spark"/>
      </svg><i class="tip"></i>`;
      layer.append(trace);
      const tip = trace.querySelector('.tip');
      tip.style.offsetPath = `path("${path}")`;
      if (preview) {
        trace.querySelector('.core').removeAttribute('pathLength');
        continue;
      }

      const mark = place('strike-seal',end);
      mark.style.setProperty('--diameter',Math.max(26,end.w*.36)+'px');
      mark.textContent = ZhuLu.cardName(name);
      mark.dataset.attack = name;
      if (!moving) continue;
      for (const line of trace.querySelectorAll('path')) {
        animate(line,[
          {strokeDashoffset:'1'}, {strokeDashoffset:'0',offset:.43},
          {strokeDashoffset:'0',offset:.68}, {strokeDashoffset:'-1'}
        ],690);
      }
      animate(tip,[{offsetDistance:'0%'},{offsetDistance:'100%'}],297);
      animate(trace,[{opacity:1},{opacity:1,offset:.7},{opacity:0}],690).onfinish = () => trace.remove();
      animate(mark,[
        {opacity:0,transform:'scale(1.7) rotate(-24deg)'},
        {opacity:1,transform:'scale(.92) rotate(-5deg)',offset:.21},
        {opacity:1,transform:'scale(1) rotate(-9deg)',offset:.32},
        {opacity:1,offset:.78},{opacity:0,transform:'scale(1.1) rotate(-9deg)'}
      ],495,245).onfinish = () => mark.remove();
    }
  }

  // Rotate the two faces independently so fading their parent cannot flatten the flip.
  function flip(back,front,duration,delay) {
    animate(back,[{transform:'rotateY(0deg)'},{transform:'rotateY(-180deg)'}],duration,delay);
    return animate(front,[{transform:'rotateY(180deg)'},{transform:'rotateY(0deg)'}],duration,delay);
  }

  function draw(id,count) {
    const pile = document.querySelector('#draw .back');
    const from = point(pile);
    const hand = document.getElementById('hand');
    const own = id === 0;
    if (own && hand.scrollWidth > hand.clientWidth) hand.scrollLeft = hand.scrollWidth;
    const to = point(seat(id),.6,.48);
    const landings = own ? [...hand.querySelectorAll('.card:not(.stored)')].slice(-count) : [];
    for (let i=0; i<count; i++) {
      const card = landings[i];
      const fan = i - (count-1)/2;
      const end = card ? point(card) : {
        x:to.x + to.w*fan*.16, y:to.y, w:to.w*.39, h:to.w*.55
      };
      const flyer = place('flying-card',end);
      flyer.style.width = end.w+'px';
      flyer.style.height = end.h+'px';
      const back = pile.cloneNode(true);
      const delay = Math.min(100,180/Math.max(1,count-1))*i;
      flyer.append(back);
      // Only a face already visible in the local hand may be turned over.
      if (card) {
        const front = card.querySelector('.face').cloneNode(true);
        flyer.append(front);
        card.classList.add('dealing');
        flip(back,front,215,delay+175);
      }
      const dx = from.x-end.x, dy = from.y-end.y;
      const lift = Math.min(46,Math.abs(dx)*.14 + Math.abs(dy)*.08);
      const tilt = fan*13;
      const transform = (x,y,scale,angle) =>
        `translate(${x}px,${y}px) rotate(${angle}deg) scale(${scale})`;
      const flight = animate(flyer,[
        {opacity:0,transform:transform(dx,dy,from.w/end.w,0)},
        {opacity:1,offset:.08},
        {transform:transform(dx*.52+fan*14,dy*.52-lift,card ? .9 : 1.37,tilt),offset:.45},
        {opacity:1,transform:transform(dx*.06,dy*.06,1.04,card ? tilt*.25 : tilt),offset:.82},
        {opacity:card ? 1 : 0,transform:transform(0,0,card ? 1 : .45,card ? 0 : tilt)}
      ],530,delay);
      flight.onfinish = () => {
        card?.classList.remove('dealing');
        flyer.remove();
      };
    }
  }

  function pulse(id,color,delay) {
    const pos = point(seat(id));
    const rim = place('focus-ring',pos);
    rim.style.width = pos.w+'px';
    rim.style.height = pos.h+'px';
    rim.style.color = color;
    animate(rim,[
      {opacity:0,transform:'scale(.92)'},{opacity:1,transform:'scale(1)',offset:.28},
      {opacity:.75,offset:.65},{opacity:0,transform:'scale(1.12)'}
    ],370,delay).onfinish = () => rim.remove();
  }

  function radiate(origin,id,color,delay) {
    const end = point(seat(id));
    const line = place('ripple',origin);
    line.style.color = color;
    line.style.width = Math.hypot(end.y-origin.y,end.x-origin.x)+'px';
    line.style.rotate = Math.atan2(end.y-origin.y,end.x-origin.x)+'rad';
    animate(line,[
      {opacity:0,transform:'scaleX(.05)'},
      {opacity:.85,offset:.6},
      {opacity:0,transform:'scaleX(1)'}
    ],235,delay).onfinish = () => line.remove();
  }

  function tableSpace() {
    const middle = point(document.querySelector('.center'));
    const top = point(seat(4),.5,1).y;
    const bottom = point(document.getElementById('status'),.5,0).y;
    const space = bottom-top;
    middle.y = (top+bottom)/2;
    return {middle,space};
  }

  function judgment(card,face) {
    const pile = document.querySelector('#draw .back');
    const start = point(pile);
    const end = point(document.getElementById('discard'),.5,.4);
    const {middle,space} = tableSpace();
    const tile = place('flying-card judge-card',middle);
    tile.style.maxWidth = Math.max(38,space*.61)+'px';
    const back = pile.cloneNode(true);
    tile.append(back);
    // A concealed judgment never gets a face, even temporarily.
    if (card) {
      tile.insertAdjacentHTML('beforeend',face(card));
      tile.classList.add('turning');
      flip(back,tile.lastElementChild,460,230).onfinish = () => tile.classList.remove('turning');
    }
    const shift = (pos,k,angle=0) =>
      `translate(${pos.x-middle.x}px,${pos.y-middle.y}px) rotate(${angle}deg) scale(${k})`;
    animate(tile,[
      {transform:shift(start,start.w/tile.offsetWidth,-6),easing:'ease-out'},
      {transform:shift(middle,1),offset:.16},
      {transform:shift(middle,1.06),offset:.34},
      {transform:shift(middle,1),offset:.49},
      {opacity:1,transform:shift(middle,1),offset:.83,easing:'ease-in'},
      {opacity:0,transform:shift(end,end.w/tile.offsetWidth)}
    ],1540).onfinish = () => tile.remove();
  }

  // Show the public card before its effect resolves. Group effects spread
  // out from the centre. The pulses announce targets, not successful hits.
  function use(cue,card,face) {
    const source = point(seat(cue.source));
    const {middle,space} = tableSpace();
    const def = ZhuLu.cards[card.name];
    const targets = cue.targets.length ? cue.targets : [cue.source];
    const to = targets.length === 1 ? point(seat(targets[0])) : middle;
    const color = def.replyWith || card.name === '火计' ? '#ff915a'
      : ['药','休整','解毒'].includes(card.name) ? '#73f4b3'
      : def.kind === '装备' ? '#ffd376' : def.kind === '延时' ? '#d3a5fc' : '#87dbff';
    const tile = place('played-card',middle);
    tile.style.maxWidth = Math.max(44,space*.63)+'px';
    tile.style.setProperty('--glow',color);
    tile.innerHTML = face(card);
    const shift = (pos,scale,angle) =>
      `translate(${pos.x-middle.x}px,${pos.y-middle.y}px) rotate(${angle}deg) scale(${scale})`;
    animate(tile,[
      {opacity:0,transform:shift(source,.34,-14),easing:'ease-out'},
      {opacity:1,transform:shift(middle,1.07,3),offset:.34},
      {opacity:1,transform:shift(middle,1,0),offset:.46},
      {opacity:1,transform:shift(middle,1,0),offset:.7,easing:'ease-in'},
      {opacity:0,transform:shift(to,to === middle ? 1.25 : .38,0)}
    ],690).onfinish = () => tile.remove();
    targets.forEach((id,i)=>{
      if (targets.length > 1) radiate(middle,id,color,180+i*19);
      pulse(id,color,targets.length === 1 ? 398 : 286+i*19);
    });
  }

  function transfer({from,to,count,toPile},card,face) {
    const origin = card && document.querySelector(`#harvest [data-inspect="${card.id}"]`);
    const start = point(origin || (from == null ? document.querySelector('.center') : seat(from)));
    const end = point(toPile ? document.querySelector('#draw .back') : to == null ? document.getElementById('discard') : seat(to));
    // Cap the number of visual copies for large discards, never the game count.
    const copies = Math.min(4,count);
    for (let i=0; i<copies; i++) {
      const tile = place('passing-card',start);
      if (card) tile.innerHTML = face(card);
      else tile.append(document.querySelector('#draw .back').cloneNode(true));
      const dx = end.x-start.x, dy = end.y-start.y;
      animate(tile,[
        {opacity:0,transform:'scale(.4)'},
        {opacity:1,offset:.17},
        {opacity:1,transform:`translate(${dx*.5}px,${dy*.5-28}px) rotate(${dx>0 ? 8 : -8}deg)`,offset:.5},
        {opacity:1,offset:.84},
        {opacity:0,transform:`translate(${dx}px,${dy}px) scale(.35)`}
      ],555,i*60).onfinish = () => tile.remove();
    }
    if (to != null) pulse(to,'#ffda8b',390);
  }

  // The cut-in fits in one normal action beat. All parts live on the effects
  // layer so changing speed, leaving play or reducing motion also stops it.
  function transform(id,{theme,title,caption}) {
    const {middle,space}=tableSpace();
    const width=Math.min(690,layer.clientWidth*.97,Math.max(244,space*2.65));
    const burst=place('form-burst '+theme,middle);
    burst.style.width=width+'px';
    burst.innerHTML=`
      <div class="form-ink"></div>
      <div class="form-orbit">
        <div class="form-medallion"><i></i></div>
        <svg viewBox="0 0 200 200">
          <circle cx="100" cy="100" r="97" stroke-dasharray="1 5.35" stroke-width="4"/>
          <circle cx="100" cy="100" r="92" stroke-width="1"/>
          <path d="M0 103A100 100 0 0 1 104 0Q14 13 0 103 M200 97A100 100 0 0 1 96 200Q186 187 200 97" fill="currentColor"/>
          <path d="M100 -5L104 5 100 14 96 5Z M100 205L104 195 100 186 96 195Z" fill="#fffae3"/>
        </svg>
      </div>
      <div class="form-call"><span></span><strong></strong></div>
      <i class="form-streak"></i>`;
    const disc=burst.querySelector('.form-medallion');
    const label=burst.querySelector('.form-call');
    label.firstChild.textContent=caption;
    label.lastChild.textContent=title;
    const art=seat(id).querySelector('.portrait img');
    if (theme!=='moon' && art) disc.prepend(art.cloneNode());
    if (theme==='moon' || theme==='monster') {
      const bolt=document.createElement('div');
      bolt.className='form-bolt';
      burst.append(bolt);
      animate(bolt,[{opacity:0},{opacity:1,offset:.16},{opacity:.72,offset:.54},{opacity:0}],490,95);
    }
    const mask=x=>`polygon(0 0,${x+14}% 0,${x}% 100%,0 100%)`;
    animate(burst.querySelector('.form-ink'),[
      {clipPath:mask(-15)},{clipPath:mask(100),easing:'ease-out'}
    ],165);
    animate(burst.querySelector('.form-orbit svg'),[
      {transform:'rotate(-98deg) scale(.55)'},{transform:'rotate(0) scale(1)',offset:.36},
      {transform:'rotate(28deg) scale(1.05)'}
    ],740);
    animate(disc,[{clipPath:'circle(0%)'},{clipPath:'circle(51%)',easing:'ease-out'}],145);
    animate(disc.querySelector('i'),[{transform:'translateX(-105%)'},{transform:'translateX(105%)'}],295,70);
    animate(label,[{opacity:0,transform:'translateX(26%)',easing:'ease-out'},
      {opacity:1,transform:'translateX(-2%)',offset:.73},{transform:'translateX(0)'}],175,65);
    animate(burst.querySelector('.form-streak'),[
      {opacity:0,transform:'translateX(-28%) scaleX(.1)'},{opacity:1,offset:.3},
      {opacity:0,transform:'translateX(35%) scaleX(1.4)'}
    ],360,92);
    for (let i=0;i<16;i++) {
      const spark=document.createElement('i');
      spark.className='form-spark';
      const angle=i*2.4, distance=width*(.23+.025*(i%5));
      const travel=r=>`translate(${r*distance*Math.cos(angle)}px,${r*distance*Math.sin(angle)*.78}px) rotate(${angle+r*3}rad)`;
      burst.append(spark);
      animate(spark,[{opacity:0,transform:travel(.38),easing:'ease-out'},
        {opacity:1,offset:.24},{opacity:.9,offset:.6},{opacity:0,transform:travel(1)}],460+i%4*48,54+i%5*25);
    }
    pulse(id,getComputedStyle(burst).getPropertyValue('--flare'),35);
    animate(burst,[{opacity:0},{opacity:1,offset:.09},{opacity:1,offset:.79},
      {opacity:0,transform:'translateY(-6%)'}],780).onfinish=()=>burst.remove();
  }

  function result(id,cue) {
    const at = point(seat(id),.6,.37);
    const badge = place('outcome '+cue.kind,at);
    badge.style.fontSize = Math.max(24,at.w*.34)+'px';
    badge.textContent = cue.label || (cue.kind === 'dodge' ? '闪' : cue.kind === 'recover' ? '+1' : '−'+cue.amount);
    if (reduced.matches) return;
    animate(badge,[
      {opacity:0,transform:'scale(.6)'},
      {opacity:1,transform:'scale(1.16)',offset:.17},
      {opacity:1,transform:'scale(1)',offset:.3},
      {opacity:1,transform:'translateY(-.12em)',offset:.7},
      {opacity:0,transform:'translateY(-.55em)'}
    ],700).onfinish = () => badge.remove();
  }

  // Swap faces edge-on. The resting face comes from game state, even after a redraw.
  function flipSeat(p) {
    const panel = seat(p.id).querySelector('.general');
    const back = panel.querySelector('.turn-back');
    if (!back) return;
    const angle = p.faceDown ? 90 : -90;
    const tilt = (degrees,scale)=>`perspective(650px) rotateY(${degrees}deg) scale(${scale})`;
    turning.add(animate(panel,[
      {transform:tilt(0,1),easing:'ease-in'},
      {transform:tilt(angle,1.12),offset:.5},
      {transform:tilt(-angle,1.12),offset:.5,easing:'ease-out'},
      {transform:tilt(0,1)}
    ],700));
    turning.add(animate(back,[
      {opacity:Number(!p.faceDown)},
      {opacity:Number(!p.faceDown),offset:.5},
      {opacity:Number(p.faceDown),offset:.5},
      {opacity:Number(p.faceDown)}
    ],700));
  }

  function play({cue,focus,card},face) {
    if (!cue) return;
    if (cue.kind === 'attack') aim(cue.source,cue.targets,cue.name,false);
    if (cue.kind === 'draw' && cue.count && !reduced.matches) draw(focus.id,cue.count);
    const form=cue.kind==='status' && !reduced.matches && HeroProfiles.transformationFor(focus,cue.label);
    if (form) transform(focus.id,form);
    else if (['loss','dodge','recover','status'].includes(cue.kind)) result(focus.id,cue);
    if (reduced.matches) return;
    if (cue.flip) flipSeat(focus);
    if (cue.kind === 'judge') judgment(card,face);
    if (cue.kind === 'use' && card) use(cue,card,face);
    if (cue.kind === 'move') transfer(cue,card,face);
  }
  return { play, aim, clear, setSpeed };
})();
