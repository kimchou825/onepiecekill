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

  function aim(source,targets,name,preview = true,moon = false) {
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
      if (moon) {
        trace.classList.add('moon-strike');
        mark.classList.add('moon-strike');
        if (moving) {
          const arc=place('moon-arc',end);
          arc.style.width=end.w+'px';
          arc.dataset.attack=name;
          arc.innerHTML=`<svg viewBox="0 0 100 100">
            <path d="M10 89Q100 48 74 4Q88 44 10 89Z M0 74Q67 38 60 8Q72 39 0 74Z"/>
            ${name==='雷攻' ? '<path d="M88 0L48 39 61 35 23 78 46 68 14 100 65 56 45 63 83 22 65 28Z"/>' : ''}
          </svg>`;
          animate(arc,[{opacity:0,transform:'scale(.56) rotate(-64deg)'},
            {opacity:1,transform:'scale(1) rotate(0deg)',offset:.32},
            {opacity:0,transform:'scale(1.24) rotate(23deg)'}],370,220).onfinish=()=>arc.remove();
        }
      }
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

  // Human and automatic reveals use the same public snapshot. A concealed slot
  // has only a back, no face, tooltip id, or indication that it could attack.
  function moonRow({cards,count},face) {
    const slots=Array.from({length:count},(_,i)=>{
      const card=cards[i];
      const slash=card && (card.name==='攻' || card.name==='雷攻');
      return `<span class="moon-slot">
        <span class="back" ${card?'aria-hidden="true"':'aria-label="暗牌"'}><svg><use href="#crest"/></svg></span>
        ${card ? face(card) : ''}${slash ? '<i aria-hidden="true"></i>' : ''}
      </span>`;
    });
    return `<div class="share-cards moon-row" style="--slots:${count}">${slots.join('')}</div>`;
  }

  function turnMoonCards(row) {
    if (reduced.matches) return;
    for (const [i,slot] of [...row.children].entries()) {
      const delay=i*66;
      const front=slot.querySelector('.face');
      const edge=slot.querySelector('i');
      const offset=(row.children.length-1)/2-i;
      animate(slot,[{opacity:0,transform:`translate(${offset*68}%,19%) rotate(${-offset*13}deg)`,easing:'ease-out'},
        {opacity:1,transform:'none'}],220,delay);
      if (front) flip(slot.firstElementChild,front,300,delay+96);
      if (edge) {
        animate(edge,[{opacity:0},{opacity:1,offset:.5},{opacity:.86}],310,delay+338);
        animate(front,[{translate:'0 0'},{translate:'0 -10%',offset:.44},
          {translate:'0 -5%'}],220,delay+400);
      }
    }
    // The interactive dialog lives outside the effects layer.
    if (!layer.contains(row)) for (const a of row.getAnimations({subtree:true})) turning.add(a);
  }

  function moonVolley(cue,face,id) {
    const {middle,space}=tableSpace();
    const el=place('moon-volley',middle);
    el.style.width=Math.min(490,layer.clientWidth*.88,Math.max(190,space*2.26))+'px';
    el.innerHTML='<div class="moon-title">月神</div>'+moonRow(cue,face);
    if (reduced.matches) return;
    pulse(id,'#a3e9ff',40);
    turnMoonCards(el.querySelector('.moon-row'));
    animate(el,[{opacity:0,transform:'translateY(7%)'},{opacity:1,transform:'none',offset:.1},
      {opacity:1,offset:.84},{opacity:0,transform:'translateY(-6%)'}],1650).onfinish=()=>el.remove();
  }

  // 摸牌和再生都把新牌追加到手牌末尾，后面的木牛存牌等不参与入手动画。
  function handArrivals(count) {
    const hand = document.getElementById('hand');
    if (hand.scrollWidth > hand.clientWidth) hand.scrollLeft = hand.scrollWidth;
    return [...hand.querySelectorAll('.card:not(.stored)')].slice(-count);
  }

  function draw(id,count) {
    const pile = document.querySelector('#draw .back');
    const from = point(pile);
    const to = point(seat(id),.6,.48);
    const landings = id===0 ? handArrivals(count) : [];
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

  function transfer({from,to,count,toPile,skill},card,face) {
    const regrow=skill==='再生';
    const origin = card && document.querySelector(`#harvest [data-inspect="${card.id}"]`);
    const pile = document.getElementById('discard');
    const start = point(regrow ? pile : origin || (from == null ? document.querySelector('.center') : seat(from)));
    const end = point(toPile ? document.querySelector('#draw .back') : to == null ? pile : seat(to));
    if (regrow) rootTrail(end,start);
    // Cap the number of visual copies for large discards, never the game count.
    const copies = Math.min(4,count);
    for (let i=0; i<copies; i++) {
      const tile = place('passing-card',start);
      if (regrow) tile.classList.add('regrowing');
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
    if (regrow) {
      // 飞牌最多显示四张，芽展开后按实际收回的数量一起亮牌。
      const received=to===0 ? handArrivals(count) : [];
      for (const tile of received) tile.classList.add('dealing');
      sprout(to,380,()=>{
        for (const tile of received) tile.classList.remove('dealing');
      });
    } else if (to != null) pulse(to,'#ffda8b',390);
  }

  // 再生：根从荒牧伸向弃牌堆，金光随牌沿根返回，最后在座位上发芽。
  function rootTrail(owner,pile) {
    const dx=pile.x-owner.x, dy=pile.y-owner.y;
    const length=Math.hypot(dx,dy);
    if (!length) return;
    const root=place('root-trail',owner);
    root.style.width=length+'px';
    root.style.height=Math.min(106,Math.max(56,length*.24))+'px';
    root.style.rotate=Math.atan2(dy,dx)+'rad';
    root.innerHTML=`<svg viewBox="0 -50 400 100" preserveAspectRatio="none">
      <g fill="#965028" stroke="#edb86a" stroke-width=".8">
        <path d="M39 7Q69 8 90 24C115 31 133 23 159 45Q142 33 122 34T83 30L99 38 109 47 77 33Q59 23 39 21Z"/>
        <path d="M119 6Q146 -5 164 -26Q202 -29 213 -43Q198 -33 172 -33L188 -47 160 -35Q145 -18 102 1Z"/>
        <path d="M206 0Q221 24 263 34L281 45 265 30 244 22Q275 20 299 31Q279 16 239 16L222 -5Z"/>
        <path d="M293 1Q316 -23 338 -24L370 -40 354 -28 381 -28 340 -20Q320 -19 304 3Z"/>
        <path d="M0 0Q20 3 38 -7Q33 4 67 -2T128 -7L165 2Q180 5 199 -7T249 -13Q299 2 332 -9L369 -2 400 0 368 2 332 -3 297 4Q310 13 344 14L366 26 341 18Q310 19 280 3L244 -5Q225 -8 204 4T163 13L126 5Q98 1 69 15T14 29L27 18Q10 15 0 0Z"/>
      </g>
      <path stroke="#552c1d" stroke-width="2" d="M22 24Q32 19 76 5T139 4M160 9Q183 16 211 -5M35 14L77 25 88 26M133 -4L164 -28"/>
      <path stroke="#ffb453" stroke-width="1.35" d="M14 7Q39 10 79 -2L111 -5M64 19L84 28 119 31M229 -9L286 1 330 -6"/>
      <path stroke="#edc179" stroke-width="1" d="M53 3Q69 -19 94 -17L118 -30M79 -16L88 -28 101 -31M118 32Q129 42 141 43M224 16L231 37 244 46M326 -21Q350 -43 357 -44M347 17L366 15 382 23"/>
      <path class="sap" pathLength="1" stroke="#fffbc2" stroke-width="2.6" stroke-dasharray=".14 1"
        d="M400 0L332 -6 292 1 245 -9Q220 -14 202 -2T164 8L126 0Q98 -5 68 6T0 0"/>
    </svg>`;
    animate(root.querySelector('.sap'),[{strokeDashoffset:.14},{strokeDashoffset:-1}],330,190);
    const open='inset(0 0% 0 0)', closed='inset(0 100% 0 0)';
    animate(root,[{clipPath:closed,easing:'ease-out'},{clipPath:open,offset:.32},
      {clipPath:open,opacity:1,offset:.64},{clipPath:closed,opacity:0}],620).onfinish=()=>root.remove();
  }

  function leaf(x,y,angle,size) {
    return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${size})">
      <g class="leaf" stroke="none">
        <path fill="currentColor" d="M0 0Q-3 -15 21 -11Q18 4 0 0Z"/>
        <path fill="#155533" opacity=".55" d="M0 0Q15 -5 21 -11Q18 4 0 0Z"/>
        <path stroke="#fff8b1" stroke-width="1.2" d="M0 0Q8 -3 15 -8"/>
      </g></g>`;
  }

  // 蔓生：藤须沿着主藤依次卷起，目标只亮边框。
  function tendril(start,end,delay) {
    const dx=end.x-start.x, dy=end.y-start.y;
    const length=Math.hypot(dx,dy);
    if (!length) return;
    const vine=place('vine-trail',start);
    vine.style.rotate=Math.atan2(dy,dx)+'rad';
    const bend=Math.min(84,length*.32);
    // 同侧上下座位之间的藤蔓向桌内弯，避开中间的角色。
    const vertical=Math.abs(dx)<start.w && length>start.w*2;
    const arc=Math.sign((start.x-layer.clientWidth/2)*dy)*Math.min(start.w*1.4,length*.32);
    const reach=length-Math.min(end.w*.35,length*.24);
    const d=`M0 0C${length*.35} ${vertical?arc:-bend} ${length*.65} ${vertical?arc:bend} ${reach} 0`;
    vine.innerHTML=`<svg>
      <path d="${d}" pathLength="1" stroke="#064537" stroke-width="7"/>
      <path d="${d}" pathLength="1" stroke="#89dc64" stroke-width="4"/>
      <path d="${d}" pathLength="1" stroke="#ffffbc" stroke-width="1.4"/>
    </svg>`;
    const svg=vine.firstElementChild;
    const stem=svg.firstElementChild;
    const trace=[{strokeDashoffset:1},{strokeDashoffset:0}];
    for (const path of svg.children) animate(path,trace,350,delay);
    const count=Math.min(7,Math.floor(reach/68));
    const total=stem.getTotalLength();
    for (let i=1;i<=count;i++) {
      const t=i/(count+1);
      const {x,y}=stem.getPointAtLength(total*t);
      const tip=stem.getPointAtLength(total*t+1);
      const angle=Math.atan2(tip.y-y,tip.x-x)*180/Math.PI;
      const scale=[.85,1,.65][i%3];
      svg.insertAdjacentHTML('beforeend',`<path pathLength="1" stroke="#9df17b" stroke-width="2.8"
        transform="translate(${x} ${y}) rotate(${angle}) scale(${scale} ${i%2?scale:-scale})"
        d="M0 0C18 0 10 -22 27 -22C41 -22 39 -4 29 -7C22 -9 26 -17 31 -14"/>`);
      animate(svg.lastElementChild,trace,165,delay+t*350);
    }
    animate(vine,[{opacity:1,offset:.7},{opacity:0}],640,delay).onfinish=()=>vine.remove();
  }

  function sprout(id,delay,onFinish) {
    const at=point(seat(id),.5,.44);
    const bud=place('leaf-burst',at);
    bud.style.width=at.w*.84+'px';
    bud.innerHTML=`<svg viewBox="0 0 100 100">
      <ellipse cx="50" cy="76" rx="39" ry="9" stroke="#e6ffa4" stroke-width="1.6"/>
      <path stroke="#efffb1" stroke-width="3.5" d="M50 76Q46 58 54 41"/>
      ${leaf(50,60,226,1.9)}${leaf(51,51,-9,2.15)}
      <path fill="#fff6a0" stroke="none" d="M35 9L37 19 46 21 37 24 35 33 32 24 24 21 32 19Z"/>
    </svg>`;
    animate(bud,[{opacity:0,transform:'scale(.3) translateY(30%)'},
      {opacity:1,transform:'scale(1.08)',offset:.4},{opacity:1,transform:'scale(1)',offset:.66},
      {opacity:0,transform:'translateY(-22%)'}],370,delay).onfinish=()=>{
      bud.remove();
      onFinish?.();
    };
    pulse(id,'#bcff808c',delay);
  }

  // The shield sits behind the real immunity / HP result. Only the vines break.
  function growthImpact(id,kind) {
    const at=point(seat(id),.5,.4);
    const el=place('leaf-burst '+kind,at);
    el.style.width=at.w*1.18+'px';
    const shield=kind==='guard';
    const fire=kind==='fire';
    const slash=kind==='slash';
    const branches=[1,-1].map(sign=>`<g transform="translate(60 0) scale(${sign} 1)">
      <g class="branch">
        <path d="M0 110Q-41 90 -39 62T-46 25Q-20 30 0 10" fill="#073e32da" stroke="#e4ff9e" stroke-width="3"/>
        <path d="M0 102Q-30 85 -33 65T-38 32Q-17 34 0 18" fill="#228353" stroke="#7ac55f" stroke-width="2"/>
        <path d="M1 108Q-44 97 -45 61Q-45 39 -54 36" stroke="#ecce69" stroke-width="3"/>
        ${leaf(-29,89,219,1.25)}${leaf(-40,72,228,1.13)}${leaf(-43,52,248,.92)}
      </g></g>`).join('');
    el.innerHTML=`<svg viewBox="0 0 120 120">
      ${kind==='hit' ? '' : branches}
      ${shield ? '<path fill="#e6ff92" stroke="none" d="M60 6L65 15 60 24 55 15Z M60 90L66 102 60 114 54 102Z"/>' : ''}
      ${slash ? '<path class="blade" fill="#fffbea" stroke="#ff9f53" d="M-6 109Q58 46 128 7Q47 70 -6 109Z M9 117Q61 61 113 37Z"/>' : ''}
      ${fire ? '<g class="scorch" stroke="none"><path fill="#fd5719" d="M15 83Q3 65 22 35Q22 52 33 58Q25 37 60 0Q53 28 78 40Q94 50 90 26Q124 68 92 95Q48 121 15 83Z"/><path fill="#ffdc58" d="M33 93Q13 73 34 58L49 73Q39 53 66 30Q60 58 83 65L90 56Q101 103 58 102Z"/></g>' : ''}
      ${Array.from({length:9},(_,i)=>leaf(60,60,i*40,.72)).join('')}
    </svg>`;
    const timing=kind==='hit' ? 480 : 720;
    for (const branch of el.querySelectorAll('.branch')) {
      animate(branch,shield ? [{transform:'translateY(24px) scale(.72)'},{transform:'scale(1.05)'},{transform:'none'}] :
        [{transform:'none'},{transform:'translate(-20px,15px) rotate(-13deg)',opacity:0}],shield?230:285,shield?0:135);
    }
    if (slash) animate(el.querySelector('.blade'),[{transform:'translate(66%,-55%) scale(.3)'},
      {transform:'none',opacity:1,offset:.42},{transform:'translate(-35%,25%)',opacity:0}],340,75);
    if (fire) animate(el.querySelector('.scorch'),[{transform:'scaleY(.12)'},{transform:'scaleY(1.12) skewX(-6deg)'},
      {transform:'scaleY(.88) skewX(9deg)',opacity:1},{transform:'translateY(-25%)',opacity:0}],490,65);
    for (const [i,part] of el.querySelectorAll('svg > g > .leaf').entries()) {
      const d=55+(i%3)*12;
      animate(part,[{opacity:0,transform:'translateX(24px)'},{opacity:1,offset:.22},
        {opacity:0,transform:`translateX(${d}px) rotate(${i*75}deg)`}],360+i%4*36,kind==='hit'?0:145);
    }
    pulse(id,shield?'#96ff9b':fire?'#ff7126':'#ffbaa1',110);
    animate(el,[{opacity:0},{opacity:1,offset:.13},{opacity:1,offset:.72},{opacity:0}],timing).onfinish=()=>el.remove();
  }

  // These emblems use only the public cue, never the art of a targeted player.
  function emblem(disc,shapes) {
    disc.insertAdjacentHTML('afterbegin',`<svg viewBox="0 0 200 200">${shapes}</svg>`);
  }
  const skillEmblems = {
    room(disc) {
      emblem(disc,`
        <g opacity=".55">
          <circle cx="100" cy="100" r="92"/><ellipse cx="100" cy="100" rx="45" ry="92"/>
          <ellipse cx="100" cy="100" rx="92" ry="42"/><path d="M100 8V192M8 100H192"/>
        </g>
        <path class="heart" fill="#f14a65" stroke="white" stroke-width="4"
          d="M100 150C84 136 48 113 48 84C48 56 82 47 100 72C118 47 152 56 152 84C152 113 116 136 100 150Z"/>
        <path d="M13 105H66L78 93L89 116L100 81L114 123L125 105H187" stroke="#fff" stroke-width="5"/>
        <ellipse class="scan" cx="100" cy="100" rx="94" ry="23" fill="#9cffff39" stroke="#99ffff" stroke-width="4"/>`);
      animate(disc.querySelector('.heart'),[
        {transform:'scale(.65)'},{transform:'scale(1.08)'},{transform:'scale(.94)'},{transform:'scale(1.04)'},{transform:'scale(1)'}
      ],460,85);
      animate(disc.querySelector('.scan'),[
        {transform:'translateY(-41%) scaleX(.33)'},{transform:'none'},{transform:'translateY(41%) scaleX(.33)'}
      ],590,100);
    },
    door(disc) {
      emblem(disc,`
        <g stroke="#baffc2">
          <circle cx="100" cy="100" r="90" stroke-dasharray="2 16.85" stroke-width="6"/>
          <circle cx="100" cy="100" r="78" stroke-width="4"/>
          <path class="star" fill="#f7ffd1" d="M100 24L109 87L161 63L119 100L166 136L109 114L100 176L91 113L39 137L81 100L34 64L91 86Z"/>
        </g>
        <g class="hatch" stroke="#ffe299" stroke-width="4" fill="#115459">
          <circle cx="100" cy="100" r="77"/><circle cx="100" cy="100" r="64" fill="#0b393d"/>
          <path d="M64 49V151M100 36V164M136 49V151" opacity=".42"/>
          <path d="M29 63H81L91 70 81 77H29Z M29 123H81L91 130 81 137H29Z" fill="#dd9937"/>
          <circle cx="136" cy="100" r="11" fill="#ffb041"/>
        </g>`);
      animate(disc.querySelector('.hatch'),[
        {transform:'scaleX(1)',easing:'ease-in-out'},{transform:'scaleX(.14) skewY(-14deg)'}
      ],350,145);
      animate(disc.querySelector('.star'),[{transform:'rotate(-68deg) scale(.2)'},{transform:'rotate(30deg) scale(1.12)'}],400,240);
    },
    vortex(disc) {
      const streams=Array.from({length:5},(_,i)=>`
        <g transform="rotate(${i*72} 100 100)">
          <path fill="#9657f8" d="M87 65Q131 31 193 69Q137 10 87 65Z"/>
          <path d="M62 80Q113 11 188 48" stroke="#fff3fd" stroke-width="3"/>
          <path d="M67 61L56 69L59 57 75 48Z" fill="currentColor"/>
        </g>`).join('');
      emblem(disc,`<g class="whorl">${streams}</g>
        <circle cx="100" cy="100" r="36" fill="#100822" stroke="#fff4ff" stroke-width="4"/>`);
      animate(disc.querySelector('.whorl'),[{transform:'rotate(-210deg) scale(1.55)'},{transform:'rotate(60deg) scale(.9)'}],710);
      animate(disc.querySelector('circle'),[{transform:'scale(.2)'},{transform:'scale(1.16)'},{transform:'scale(1)'}],390,55);
    },
    forest(disc) {
      const crown=[[44,94,33],[157,90,33],[66,62,34],[130,56,37],[98,37,33],[100,82,43]];
      emblem(disc,`
        <circle cx="100" cy="83" r="68" stroke="#f4c969" stroke-width="3" stroke-dasharray="2 9"/>
        ${crown.map(([x,y,r],i)=>`<g transform="translate(${x} ${y})">
          <g class="crown">
            <circle r="${r}" fill="${i%2?'#34944a':'#178262'}" stroke="#dbff91" stroke-width="2"/>
            <path d="M-24 3Q-19 -29 9 -24Q-12 -15 -24 3" fill="#b9f468" stroke="none"/>
          </g></g>`).join('')}
        <path class="trunk" d="M42 171Q98 147 88 113L47 76Q82 88 96 97L103 43L111 98L158 66Q135 97 114 117Q108 151 160 171L112 161L100 182L89 161Z" fill="#ffd775" stroke="#fffabc" stroke-width="3"/>
        ${leaf(37,146,218,1.3)}${leaf(153,144,-4,1.2)}`);
      animate(disc.querySelector('.trunk'),[{transform:'scaleY(0)'},{transform:'none'}],260,44);
      for (const [i,part] of disc.querySelectorAll('.crown').entries()) {
        animate(part,[{transform:'scale(0)'},{transform:'scale(1.1)'},{transform:'none'}],220,130+i*34);
      }
    },
    pyre(disc) {
      emblem(disc,`
        <path class="fire" fill="#ff691b" d="M34 143Q1 107 38 45Q40 75 63 79C59 48 102 43 96 0Q142 36 132 76Q153 65 154 35Q200 96 164 143Z"/>
        <path class="flame" fill="#ffdc49" d="M54 142Q36 117 53 84Q74 109 88 92Q78 76 110 45Q105 75 124 99L151 78Q172 114 142 142Z"/>
        <path stroke-width="6" d="M42 119H15Q15 141 43 141M158 119H185Q185 141 157 141"/>
        <path fill="#241526" stroke-width="4" d="M34 100Q26 166 100 166T166 100Z"/>
        <ellipse cx="100" cy="100" rx="72" ry="10" stroke-width="5" fill="#ff9a16"/>
        <path stroke="white" stroke-width="5" d="M84 99Q95 89 82 85T79 66M114 102Q98 94 112 86T110 57"/>
        <path d="M48 120Q100 134 152 120" stroke-width="6" stroke-dasharray="1 14"/>
        <path d="M59 170L141 188M59 188L141 170" stroke-width="7"/>`);
      for (const [i,fire] of disc.querySelectorAll('.fire,.flame').entries()) {
        animate(fire,[{transform:'scaleY(.2)'},{transform:'scaleY(1.05) skewX(-6deg)'},
          {transform:'scaleY(.81) skewX(7deg)'},{transform:'scaleY(1.08) skewX(-8deg)'}],590,70+i*65);
      }
    }
  };

  // The cut-in fits in one normal action beat. All parts live on the effects
  // layer so changing speed, leaving play or reducing motion also stops it.
  function cutIn(focus,{theme,title,caption,waning},portraitSrc) {
    const id=focus.id;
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
    if (skillEmblems[theme]) {
      burst.classList.add('skill-cut');
      skillEmblems[theme](disc);
    } else {
      const art=seat(id).querySelector('.portrait img');
      if (art && theme==='moon') {
        // The seat is already showing the new form. Sweep the lunar rim
        // across the previous portrait, revealing the actual new one below it.
        burst.classList.toggle('waning',!!waning);
        const before=new Image();
        before.alt='';
        before.src=portraitSrc({...focus,form:waning ? '月狮' : '常态'});
        const after=art.cloneNode();
        disc.prepend(after,before);
        const x=waning ? 100 : 0;
        animate(before,[{clipPath:`circle(146% at ${x}% 100%)`},
          {clipPath:`circle(0% at ${x}% 100%)`}],275,183);
        animate(after,[{opacity:0},{opacity:1}],155,248);
        animate(disc,[{filter:'brightness(1)'},{filter:'brightness(1.65)',offset:.5},
          {filter:'brightness(1)'}],310,175);
      } else if (art) disc.prepend(art.cloneNode());
    }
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
    animate(burst.querySelector('.form-orbit > svg'),[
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
      const travel=r=>{
        if (theme==='vortex' || waning) r=1.38-r;
        const x=r*distance*Math.cos(angle),y=r*distance*Math.sin(angle)*.78;
        return `translate(${x}px,${theme==='pyre'?-Math.abs(y):y}px) rotate(${angle+r*3}rad)`;
      };
      burst.append(spark);
      animate(spark,[{opacity:0,transform:travel(.38),easing:'ease-out'},
        {opacity:1,offset:.24},{opacity:.9,offset:.6},{opacity:0,transform:travel(1)}],460+i%4*48,54+i%5*25);
    }
    pulse(id,getComputedStyle(burst).getPropertyValue('--flare'),35);
    animate(burst,[{opacity:0},{opacity:1,offset:.09},{opacity:1,offset:.79},
      {opacity:0,transform:'translateY(-6%)'}],780).onfinish=()=>burst.remove();
  }

  function result(focus,cue) {
    const at = point(seat(focus.id),cue.growth ? .5 : .6,.37);
    const badge = place('outcome '+cue.kind,at);
    if (cue.growth==='guard') badge.classList.add('guard');
    if (cue.label!=='疲 +1') badge.style.fontSize = Math.max(24,at.w*.34)+'px';
    badge.textContent = cue.label || (cue.kind === 'dodge' ? '闪' : cue.kind === 'recover' ? '+1' : '−'+cue.amount);
    if (cue.label==='疲 +1') {
      badge.classList.add('moon-fatigue');
      badge.textContent='疲 '+focus.fatigue+'/3';
      const meter=document.createElement('span');
      for (let i=0;i<3;i++) {
        const mark=document.createElement('i');
        if (i<focus.fatigue) mark.className='filled';
        meter.append(mark);
        if (!reduced.matches && i===focus.fatigue-1) {
          animate(mark,[{transform:'scale(.2)'},{transform:'scale(1.6)'},{transform:'scale(1)'}],310,130);
        }
      }
      badge.append(meter);
    }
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

  function play({cue,focus,card},face,portraitSrc,auto) {
    if (!cue) return;
    if (cue.kind === 'moon' && (auto || focus.id!==0)) moonVolley(cue,face,focus.id);
    if (cue.kind === 'attack') aim(cue.source,cue.targets,cue.name,false,cue.moon);
    if (!reduced.matches && cue.growth) growthImpact(focus.id,cue.growth);
    if (cue.kind === 'draw' && cue.count && !reduced.matches) {
      draw(focus.id,cue.count);
      if (cue.skill==='光合') sprout(focus.id,105);
    }
    const cut=cue.kind==='status' && !reduced.matches &&
      (HeroProfiles.transformationFor(focus,cue.label) || HeroProfiles.skillEffectFor(cue.label));
    if (cut) cutIn(focus,cut,portraitSrc);
    else if (['loss','dodge','recover','status'].includes(cue.kind)) result(focus,cue);
    if (reduced.matches) return;
    if (cue.kind==='use' && cue.skill==='蔓生') {
      const start=point(seat(cue.source));
      cue.targets.forEach((id,i)=>{
        const delay=i*15;
        tendril(start,point(seat(id)),delay);
        pulse(id,'#82f6a5',310+delay);
      });
    }
    if (cue.flip) flipSeat(focus);
    if (cue.kind === 'judge') judgment(card,face);
    if (cue.kind === 'use' && card) use(cue,card,face);
    if (cue.kind === 'move') transfer(cue,card,face);
  }
  return { play, aim, clear, setSpeed, moonRow, turnMoonCards };
})();
