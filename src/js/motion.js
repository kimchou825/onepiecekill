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
    if (layer.hasChildNodes()) {
      for (const a of layer.getAnimations({subtree:true})) a.cancel();
      layer.replaceChildren();
    }
    for (const a of turning) a.cancel();
    turning.clear();
    for (const card of document.querySelectorAll('#hand .dealing')) card.classList.remove('dealing');
  }
  reduced.addEventListener('change',clear);

  function animate(node, frames, duration, delay = 0) {
    const a = node.animate(frames,{duration,delay,fill:'both'});
    if (speed !== 1) a.playbackRate = speed;
    return a;
  }

  // 只在一次同步的预览或结算中复用测量值。下一条事件、滚动和转屏后重新取值。
  let snapshot;
  function perCue(paint) {
    return (...args)=>{
      try { return paint(...args); }
      finally { snapshot=null; }
    };
  }
  function layout() {
    return snapshot ??= {base:layer.getBoundingClientRect(), width:layer.clientWidth,
      height:layer.clientHeight, boxes:new Map()};
  }
  function boxOf(node) {
    const {boxes}=layout();
    if (!boxes.has(node)) boxes.set(node,node.getBoundingClientRect());
    return boxes.get(node);
  }
  function point(node, x = .5, y = .5) {
    const box = boxOf(node);
    const {base} = layout();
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
  function trajectory(a,b,includesSelf,trail) {
    const dx = b.x-a.x, dy = b.y-a.y;
    const horizontal = Math.abs(dx) > Math.abs(dy);
    const midX = (a.x+b.x)/2, midY = (a.y+b.y)/2;
    const side = horizontal ? Math.sign(dx)*(midY < layout().height*.34 ? 1 : -1)
      : Math.sign(dy)*(midX < layout().width*.5 ? -1 : 1);
    const bend = side*Math.min(.23,layout().height*.3/Math.hypot(dx,dy));
    let x = midX-dy*bend, y = midY+dx*bend;
    // In portrait the prompt sits immediately above the bottom-left seat.
    // Route incoming and outgoing lines along its left margin.
    const lower = a.y > b.y ? a : b;
    if (includesSelf && layout().width < layout().height) {
      x = lower.x - Math.max(24,Math.abs(dx)*.24);
      y = midY - Math.min(Math.abs(dy)*.7,Math.abs(dx)*.56);
    }
    // 二次曲线在起点、控制点和终点的包围盒内。按局部坐标画线，
    // 让逐帧变化的虚线只重绘经过的区域，飞行物使用同一条路径。
    let left=0, top=0;
    if (trail) {
      left=Math.floor(Math.min(a.x,b.x,x))-5;
      top=Math.floor(Math.min(a.y,b.y,y))-5;
      trail.style.left=left+'px';
      trail.style.top=top+'px';
      trail.style.width=Math.ceil(Math.max(a.x,b.x,x)-left+5)+'px';
      trail.style.height=Math.ceil(Math.max(a.y,b.y,y)-top+5)+'px';
    }
    function inset(p,margin) {
      const k = Math.min(.45,margin/Math.hypot(x-p.x,y-p.y));
      return `${p.x+(x-p.x)*k-left} ${p.y+(y-p.y)*k-top}`;
    }
    return `M${inset(a,5)} Q${x-left} ${y-top} ${inset(b,b.w*.18)}`;
  }

  function aim(source,targets,name,preview = true,moon = false) {
    const start = point(seat(source));
    const moving = !preview && !reduced.matches;
    const ends = targets.map(id=>point(seat(id)));
    for (const [i,id] of targets.entries()) {
      const end = ends[i];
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
    el.style.width=Math.min(490,layout().width*.88,Math.max(190,space*2.26))+'px';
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
    const to = point(seat(id));
    const landings = id===0 ? handArrivals(count) : [];
    for (const card of landings) boxOf(card);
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

  // 飞牌与牌面共用毒印，牌背只提示公开的转化数量。
  const venomMark=`<svg class="venom-mark" viewBox="0 0 100 140" aria-hidden="true">
    <path fill="#742291" stroke="#e3a0ff" stroke-width="1.5"
      d="M98 31Q89 39 74 34Q66 32 67 45L68 64Q71 71 73 64L74 56Q78 51 80 63Q84 75 89 61Q94 50 95 78Q98 85 99 73Z"/>
    <path fill="url(#abyss-venom)" stroke="#58105e" stroke-width="2"
      d="M83 26C78 35 68 37 68 47A15 15 0 1 0 98 47C98 38 89 36 83 26Z"/>
    <path fill="#fff5e7" fill-rule="evenodd"
      d="M77 55V52C69 47 74 38 83 38S97 47 89 52V55H86V52H84V55H82V52H80V55Z M76 44Q76 51 82 48L81 45Z M90 44Q90 51 84 48L85 45Z"/>
    <g class="bead"><use href="#abyss-drop" transform="translate(84 70) scale(.24)"/></g>
    <ellipse class="pool" cx="84" cy="114" rx="11" ry="3.5" stroke="#9737c5" stroke-width="2" fill="#c55afa73"/>
  </svg>`;

  function transfer({from,to,count,toPile,skill,venomCount=0},card,face) {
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
      if (skill==='大话') tile.classList.add('gift-flight');
      if (card) tile.innerHTML = face(card);
      else {
        tile.append(document.querySelector('#draw .back').cloneNode(true));
        if (i>=copies-venomCount) tile.insertAdjacentHTML('beforeend',venomMark);
      }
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
    const arc=Math.sign((start.x-layout().width/2)*dy)*Math.min(start.w*1.4,length*.32);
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
    // 先量完整条主藤，避免每加一根卷须都让 SVG 重新布局。
    const total=count ? stem.getTotalLength() : 0;
    const curls=[];
    for (let i=1;i<=count;i++) {
      const t=i/(count+1);
      const {x,y}=stem.getPointAtLength(total*t);
      const tip=stem.getPointAtLength(total*t+1);
      const angle=Math.atan2(tip.y-y,tip.x-x)*180/Math.PI;
      const scale=[.85,1,.65][i%3];
      curls.push(`<path pathLength="1" stroke="#9df17b" stroke-width="2.8"
        transform="translate(${x} ${y}) rotate(${angle}) scale(${scale} ${i%2?scale:-scale})"
        d="M0 0C18 0 10 -22 27 -22C41 -22 39 -4 29 -7C22 -9 26 -17 31 -14"/>`);
    }
    if (count) {
      const offset=svg.children.length;
      svg.insertAdjacentHTML('beforeend',curls.join(''));
      for (let i=0;i<count;i++) animate(svg.children[offset+i],trace,165,delay+(i+1)/(count+1)*350);
    }
    animate(vine,[{opacity:1,offset:.7},{opacity:0}],640,delay).onfinish=()=>vine.remove();
  }

  function sprout(id,delay,onFinish) {
    const at=point(seat(id));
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

  // 同一面藤盾，免疫时收紧，斩伤时沿刀口错开，火伤时从两侧烧穿。
  function bindVines(el) {
    const coil='M100 181C69 140 21 155 40 78C46 51 21 42 16 63C13 79 34 82 29 65';
    el.innerHTML=`<svg viewBox="0 0 200 200">
      <ellipse class="wake" cx="100" cy="98" rx="83" ry="77" stroke="#caff94" stroke-width="4"
        stroke-dasharray="90 12 18 36 3 8"/>
      <use class="buckler" href="#vine-shield"/>
      ${[1,-1].map(side=>`<g transform="translate(${side===1 ? 0 : 200} 0) scale(${side} 1)">
        <path class="coil" d="${coil}" pathLength="1" stroke="#fbffd0" stroke-width="5"/>
        <path class="curl" d="M99 168C78 151 11 161 10 116C10 92 37 92 34 109C32 119 20 114 24 107"
          pathLength="1" stroke="url(#vine-silk)" stroke-width="5"/>
      </g>`).join('')}
    </svg>`;
    animate(el.querySelector('.buckler'),[
      {transform:'scale(.45,.68) translateY(20%)'},{transform:'scale(1.07)',offset:.49},
      {transform:'scale(.92)',offset:.66},{transform:'scale(1.03)',offset:.83},{transform:'none'}
    ],390);
    for (const path of el.querySelectorAll('.coil,.curl')) {
      const curl=path.classList.contains('curl');
      animate(path,[{strokeDashoffset:1},{strokeDashoffset:0,opacity:1,offset:.65},
        {strokeDashoffset:0,opacity:curl ? 1 : 0}],curl?325:252,curl?118:50);
    }
    animate(el.querySelector('.wake'),[{opacity:0,transform:'scale(.6)'},{opacity:.9,offset:.23},
      {opacity:0,transform:'scale(1.36) rotate(42deg)'}],320,190);
    glints(el,[[100,34,1.45],[37,58,.76],[166,82,.96],[62,147,.6],[100,164,.8]],181);
  }

  function cleaveVines(el) {
    el.innerHTML=`<svg viewBox="0 0 200 200">
      ${['upper','lower'].map(side=>`<g class="cut-half">
        <g clip-path="url(#vine-${side})">
          <use href="#vine-shield"/>
          <path class="cut-edge" d="M38 146L168 49" stroke="#ecffff" stroke-width="6"/>
        </g>
      </g>`).join('')}
      <g transform="translate(100 100) rotate(-36.87)">
        <g class="blade">
          <path fill="#4dbbff" d="M-135 3Q-35-20 139-4Q14 15-135 3Z"/>
          <path fill="#faffff" d="M-146 4Q-24-11 144-4Q-7 5-146 4Z"/>
          <path fill="#b2eeff" d="M-95-10Q-53-21 70-12L5-12ZM113 8Q50 18-60 10L-17 9Z"/>
        </g>
        <path class="flash" fill="#fff8b9" d="M-71 1L-22-7-42-47-6-14 16-90 11-10 54-26 23-3 72 1 12 11 26 55-4 14-40 77-16 9Z"/>
      </g>
    </svg>`;
    for (const [i,half] of el.querySelectorAll('.cut-half').entries()) {
      const sign=i===0?-1:1;
      animate(half,[{transform:'none',easing:'ease-out'},
        {transform:`translate(${sign*10}px,${sign*16}px) rotate(${sign*6}deg)`,offset:.34},
        {opacity:1,offset:.64},
        {opacity:0,transform:`translate(${sign*21}px,${sign*33+11}px) rotate(${sign*14}deg)`}],468,163);
      animate(half.querySelector('.cut-edge'),[{opacity:0},{opacity:1,offset:.16},{opacity:0}],345,145);
    }
    animate(el.querySelector('.blade'),[
      {transform:'translateX(116px) scale(.12,.45)',opacity:0},
      {transform:'none',opacity:1,offset:.26},
      {transform:'translateX(-10px) scale(1.04,.68)',opacity:1,offset:.6},
      {transform:'translateX(-105px) scale(.68,.06)',opacity:0}
    ],380,79);
    animate(el.querySelector('.flash'),[{opacity:0,transform:'scale(.2)'},
      {opacity:1,transform:'scale(1.07)',offset:.32},{opacity:0,transform:'scale(1.38)'}],176,118);
    glints(el,[[159,55,1.1],[63,128,.85],[28,155,1.4],[180,40,.62]],126);
  }

  function burnVines(el) {
    el.innerHTML=`<svg viewBox="0 0 200 200">
      <use class="buckler" href="#vine-shield"/>
      ${['translate(8 22) scale(.94 .87)','translate(200 0) scale(-1 1)'].map(transform=>`<g transform="${transform}">
        <g class="wildfire">
          <path fill="url(#vine-flame)" d="M107 182C55 184-6 147 15 85Q20 112 35 111C2 57 59 40 44 6Q77 30 59 63C51 80 71 88 70 62Q103 102 107 182Z"/>
          <path fill="#ff9420" d="M104 177C48 170 23 142 18 111Q31 131 46 126C29 107 22 79 48 53Q37 85 63 93Q60 82 68 73C66 105 103 122 104 177Z"/>
          <path fill="#fff3a1" d="M103 170Q71 169 46 139Q55 142 64 138Q32 102 44 86C47 111 87 107 103 170Z"/>
          <path fill="#ffe475" d="M33 63Q14 53 21 27Q36 43 33 63M75 44Q68 32 82 16Q85 36 75 44"/>
        </g>
      </g>`).join('')}
      <g class="coal">
        <path fill="url(#vine-flame)" d="M100 175C56 159 30 114 61 74Q62 91 74 91C60 52 106 50 91 7C128 31 126 53 111 80Q124 74 130 58C145 83 138 104 132 113Q148 108 156 88Q162 147 100 175Z"/>
        <path fill="#991334" d="M102 168C66 148 51 113 67 100L84 110Q75 85 109 52Q101 77 118 101L128 86Q141 147 102 168Z"/>
        <path fill="#ffe99d" d="M93 13Q111 32 92 57Q106 35 93 13M123 83L131 64Q135 73 123 83"/>
      </g>
      <g class="flare">
        <path fill="#ff9815" d="M99 184Q54 163 46 121L81 141Q73 116 93 86Q91 113 107 126Q122 112 127 95Q148 146 99 184Z"/>
        <path fill="#ffef77" d="M99 178Q82 171 63 144Q77 151 84 147Q80 137 90 114Q89 138 108 143L122 128Q124 159 99 178Z"/>
        <path fill="#fffce4" d="M98 174Q88 160 94 137Q99 152 110 151Z"/>
      </g>
      ${Array.from({length:10},(_,i)=>`<g transform="translate(${15+(i*49)%174} ${144-i%4*20})">
        <path class="ember" fill="#fff491" d="M0 0Q-7-7 4-20Q8-5 0 0Z"/>
      </g>`).join('')}
    </svg>`;
    animate(el.querySelector('.buckler'),[{opacity:1},{opacity:.84,offset:.55},
      {opacity:0,transform:'scale(.79)'}],483,104);
    const ignition=[56,127,95,185];
    for (const [i,flame] of el.querySelectorAll('.wildfire,.coal,.flare').entries()) {
      animate(flame,[{transform:'scale(.62,.04)',opacity:0},
        {transform:'scale(.91,.84) skewX(5deg)',opacity:1,offset:.28},
        {transform:'scale(1,1.07) skewX(-4deg)',offset:.48},
        {transform:'scale(.96,.86) skewX(6deg)',opacity:1,offset:.68},
        {transform:'translateY(-29%) scale(.66,1.12)',opacity:0}],514,ignition[i]);
    }
    for (const [i,ember] of el.querySelectorAll('.ember').entries()) {
      animate(ember,[{opacity:0},{opacity:1,offset:.19},
        {opacity:0,transform:`translate(${i%2 ? 26 : -18}px,-${90+i%4*14}px) scale(.4)`}],379,173+i*13);
    }
  }

  function growthImpact(id,kind) {
    const guard=kind==='guard',fire=kind==='fire',hit=kind==='hit';
    const el=seatProp(id,'leaf-burst '+kind,hit ? 1.18 : 1.28);
    if (guard) bindVines(el);
    else if (fire) burnVines(el);
    else if (!hit) cleaveVines(el);
    else el.innerHTML='<svg viewBox="0 0 200 200"></svg>';
    if (!guard && !fire) {
      const svg=el.firstElementChild;
      svg.insertAdjacentHTML('beforeend',Array.from({length:9},(_,i)=>leaf(100,100,i*40,1.2)).join(''));
      for (const [i,part] of svg.querySelectorAll('.leaf').entries()) {
        const d=91+i%3*20;
        animate(part,[{opacity:0,transform:'translateX(40px)'},{opacity:1,offset:.22},
          {opacity:0,transform:`translateX(${d}px) rotate(${i*75}deg)`}],360+i%4*36,hit?0:173);
      }
    }
    pulse(id,guard?'#96ff9b':fire?'#ff7126':hit?'#ffbaa1':'#a5efff',hit?110:175);
    animate(el,[{opacity:0},{opacity:1,offset:.13},{opacity:1,offset:.72},{opacity:0}],hit?480:744).onfinish=()=>el.remove();
    return el;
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
    door(disc) { portalDoor(disc,true); },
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
      // 油滴越过锅沿再落回锅中，火焰与沸油错开节拍。
      const pot=disc.querySelector('svg');
      for (let i=0;i<8;i++) {
        const x=51+(i*41)%96;
        pot.insertAdjacentHTML('beforeend',`<circle cx="${x}" cy="98" r="${3+i%4}" fill="#ffbf20" stroke="#fff5b1" stroke-width="2"/>`);
        animate(pot.lastElementChild,[{opacity:0,transform:'none',easing:'ease-out'},
          {opacity:1,transform:`translate(${(x-100)*.23}px,-${20+i%3*13}px)`,offset:.46,easing:'ease-in'},
          {opacity:0,transform:`translateX(${(x-100)*.42}px)`}],275,98+i*42);
      }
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
    const width=Math.min(690,layout().width*.97,Math.max(244,space*2.65));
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

  // 减少动态效果时仍保留居中的结算文字。
  function forecastResult(id,cue) {
    const verdict=cue.label==='欺君' && typeof cue.correct==='boolean';
    const effect=verdict ? forecastVerdict : cue.label==='大话' && cue.source!=null ? forecastMark :
      cue.skill==='大话' && cue.label==='护甲 +1' ? goldGuard : null;
    if (!effect) return false;
    if (!reduced.matches) {
      effect(id,cue.correct);
      if (effect===forecastMark) return true;
    }
    const at=point(seat(id));
    const width=Math.min(160,at.w*1.14,centeredWidth(at.x)-4);
    if (!reduced.matches) at.y+=Math.min(at.h*.36,width*.46);
    const badge=place('outcome status legend',at);
    badge.style.width=width+'px';
    badge.style.fontSize=width*(verdict ? .167 : .216)+'px';
    badge.textContent=verdict ? (cue.correct ? '应验' : '落空') : cue.label;
    badge.classList.toggle('failed',verdict && !cue.correct);
    if (!reduced.matches) {
      animate(badge,[{opacity:0,transform:'translateY(24%) scaleX(.6)'},{opacity:1,transform:'none',offset:.19},
        {opacity:1,offset:.82},{opacity:0,transform:'translateY(-12%)'}],652,104).onfinish=()=>badge.remove();
    }
    return true;
  }

  // 以牌心为轴，按两侧较小的余量等比缩放。独立的 scale 不覆盖入场动画。
  function centeredWidth(x) {
    return 2*Math.min(x,layout().width-x);
  }

  function fitLabel(node,x,peak) {
    const room = centeredWidth(x)-6;
    // 空间充裕时无需同步布局。为全角字、字距和标签边框留足余量，
    // 边缘席位和长文案仍按实际宽度缩放。
    const font=parseFloat(node.style.fontSize);
    if ((node.textContent.length*font*1.2+18)*peak<=room) return;
    const width = node.offsetWidth*peak;
    if (width>room) node.style.scale = String(room/width);
  }

  function result(focus,cue) {
    if (cue.kind==='status' && forecastResult(focus.id,cue)) return;
    const cut=!reduced.matches && cue.kind==='loss' && focus.name==='黑炭大蛇' && cue.amount>0;
    if (cut) serpentCut(focus,cue.amount);
    const vines=!reduced.matches && cue.growth && growthImpact(focus.id,cue.growth);
    if (vines && cue.growth==='guard') return;
    const shield=vines && cue.growth!=='hit';
    const at = shield ? point(vines) : point(seat(focus.id));
    const surf=cue.defiant || cue.skill==='失爱';
    if (cut || (cue.mirrorBreak || surf) && !reduced.matches) at.y += at.h*.28;
    const badge = place('outcome '+cue.kind,at);
    badge.textContent = cue.lostSkills ? cue.lostSkills.join('、')+'失效' : cue.label || (cue.kind === 'dodge' ? '闪' : cue.kind === 'recover' ? '+1' : '−'+cue.amount);
    if (shield) {
      // 先露出盾面的变化，再显示护甲结算后的实际扣血。
      badge.style.fontSize=at.w*.32+'px';
      animate(badge,[{opacity:0,transform:'scale(.55)'},{opacity:1,transform:'scale(1.1)',offset:.16},
        {transform:'none',offset:.28},{opacity:1,transform:'none',offset:.72},
        {opacity:0,transform:'translateY(-.36em)'}],550,190).onfinish=()=>badge.remove();
      return;
    }
    const blast=cue.negativeSource!=null;
    if (blast || cue.mirrorBreak || surf) badge.style.zIndex=3;
    if (cue.label!=='疲 +1') badge.style.fontSize = Math.max(24,at.w*.34)+'px';
    if (cue.kind==='status' && badge.textContent.length>=3 && cue.label!=='疲 +1') {
      badge.style.width='max-content';
      fitLabel(badge,at.x,1.16);
    }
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
      {opacity:1,transform:'none',offset:.7},
      {opacity:0,transform:'translateY(-.55em)'}
    ],blast?466:cue.mirrorBreak?552:700,blast?300:cue.mirrorBreak?215:0).onfinish = () => badge.remove();
  }

  // 以整张角色牌的中心为落点。边缘座位只缩小画布，不移动图案。
  function seatProp(id,name,scale=1.3,aspect=1) {
    const at=point(seat(id));
    const h=layout().height;
    const height=Math.min(h*.65,2*Math.min(at.y,h-at.y));
    // 留出门扉回弹、花环旋转时的放大空间。
    const size=Math.min(centeredWidth(at.x)*.94,height*aspect*.94,Math.min(140,at.w)*scale);
    const el=place('seat-prop '+name,at);
    el.style.width=size+'px';
    return el;
  }

  // 在金属边缘依次掠过的高光。单独缩放星芒，不移动图案本身。
  function glints(el,points,delay) {
    const svg=el.querySelector('svg');
    svg.insertAdjacentHTML('beforeend',points.map(([x,y,s])=>
      `<g transform="translate(${x} ${y}) scale(${s})"><use class="glint" href="#fx-gleam"/></g>`).join(''));
    for (const [i,star] of svg.querySelectorAll('.glint').entries()) {
      animate(star,[{opacity:0,transform:'scale(.2) rotate(-45deg)'},{opacity:1,transform:'none',offset:.35},
        {opacity:0,transform:'scale(.25) rotate(40deg)'}],240,delay+i*47);
    }
  }

  // 声明时转动罗盘。结算时沿用同一枚外圈，里面换成黄金乡。
  function compassDial(broken=false) {
    return `
      <circle cx="100" cy="100" r="73" fill="#5f290e" stroke="url(#fx-gold)" stroke-width="8"/>
      <circle cx="100" cy="100" r="66" fill="${broken?'#621527':'url(#fx-jade)'}" stroke="#ffe7a0" stroke-width="2"/>
      <g class="bezel">
        <circle cx="100" cy="100" r="60" stroke="#ffe9a4" stroke-width="6" stroke-dasharray="1.3 6.55" stroke-linecap="butt"/>
        ${[0,90,180,270].map(angle=>`<g transform="rotate(${angle} 100 100)">
          <path d="M100 7L112 26 100 42 88 26Z" fill="url(#fx-brass)" stroke="#fff1a2"/>
          <path d="M100 16L105 26 100 33 95 26Z" fill="${broken?'#a81d26':'#076052'}"/>
        </g>`).join('')}
      </g>`;
  }

  function forecastMark(id) {
    const el=seatProp(id,'forecast-mark');
    el.innerHTML=`<svg viewBox="0 0 200 200">
      ${compassDial()}
      <path fill="#eec978" opacity=".7" d="M59 59L100 86 141 59 114 100 141 141 100 114 59 141 86 100Z"/>
      <path d="M100 47V153M47 100H153" stroke="#fff1b1" stroke-width="2"/>
      <g class="needle">
        <path d="M100 21L114 100 100 178 86 100Z" fill="url(#fx-brass)" stroke="#fff9c4" stroke-width="2"/>
        <path d="M100 21V100H86Z M100 178V100H114Z" fill="#e24b27"/>
        <circle cx="100" cy="100" r="13" fill="url(#fx-jade)" stroke="url(#fx-gold)" stroke-width="5"/>
      </g>
    </svg>`;
    animate(el.querySelector('.needle'),[{transform:'rotate(-250deg)'},{transform:'rotate(44deg)',offset:.78},
      {transform:'rotate(31deg)'}],465);
    animate(el,[{opacity:0,transform:'scale(1.22)'},{opacity:1,transform:'none',offset:.26},
      {opacity:1,offset:.8},{opacity:0,transform:'scale(.83)'}],760).onfinish=()=>el.remove();
    glints(el,[[45,51,1],[100,20,.65],[142,59,.95],[174,100,.75]],222);
    pulse(id,'#f4cf73',376);
  }

  function forecastVerdict(id,correct) {
    const el=seatProp(id,'verdict '+(correct?'fulfilled':'broken'));
    // 同一座阶梯神庙，应验时从地平线升起，落空时从裂口向两边坍塌。
    const half=`
      <path fill="url(#fx-gold)" stroke="#8a471c" d="M100 69H81V88H73V98H64V109H54V121H47V133H100Z"/>
      <path fill="#9d461a" d="M100 85H82V81H100ZM100 97H74V93H100ZM100 108H65V104H100ZM100 120H55V116H100Z"/>
      <path d="M100 81H94L79 132H100Z" fill="#fff5a6"/>
      <path d="M100 84H97L85 132H100Z" fill="#bc6921"/>
      <path d="M100 96H94M100 105H92M100 115H89M100 125H87" stroke="#ffec99" stroke-width="3"/>
      <path fill="url(#fx-brass)" d="M100 60H74L81 70H100Z"/>
      <path d="M100 81H94V72H100Z" fill="#543023"/>
      <path d="M100 133H48L56 139H100Z" fill="url(#fx-brass)"/>`;
    el.innerHTML=`<svg viewBox="0 0 200 200">
      ${compassDial(!correct)}
      <g class="sun" fill="${correct?'#ffe292':'#ff8446'}">
        ${Array.from({length:13},(_,i)=>`<path transform="rotate(${i*15-90} 100 97)" d="M95 86L100 44 105 86Z"/>`).join('')}
        <circle cx="100" cy="83" r="29" fill="#fffac9"/>
      </g>
      <g class="temple">${half}</g>
      <g class="temple"><g transform="translate(200 0) scale(-1 1)">${half}</g></g>
      ${correct ? '<path d="M47 141Q69 160 100 153T153 141Q103 151 76 143T47 141" fill="#8bfbe2"/>' :
        '<path class="fissure" d="M119 26L88 79 112 84 78 123 100 119 82 168" stroke="#fffbdd" stroke-width="6" pathLength="1" stroke-dasharray="1"/>'}
    </svg>`;
    animate(el.querySelector('.bezel'),[{transform:'rotate(-48deg)'},{transform:'none'}],269);
    animate(el.querySelector('.sun'),[{transform:'scale(.1)'},{transform:'scale(1.08)',opacity:1,offset:.48},
      {transform:'scale(1)',opacity:correct ? .92 : .22}],442,65);
    for (const [i,side] of el.querySelectorAll('.temple').entries()) {
      const k=i?1:-1;
      animate(side,correct ? [{transform:'translateY(25px)',opacity:0},{transform:'translateY(-5px)',opacity:1,offset:.73},
        {transform:'none'}] : [{transform:'none'},{transform:`translate(${k*11}px,7px) rotate(${k*14}deg)`,offset:.42},
        {transform:`translate(${k*9}px,11px) rotate(${k*10}deg)`}],260,correct?75:231);
    }
    if (!correct) animate(el.querySelector('.fissure'),[{strokeDashoffset:1},{strokeDashoffset:0}],149,170);
    glints(el,correct ? [[45,67,.8],[78,62,1.1],[132,89,.67],[157,52,1.2],[111,136,.65]] :
      [[108,54,.85],[92,92,1.2],[122,117,.75],[65,141,.6]],189);
    pulse(id,correct?'#ffda64':'#ff6f49',277);
    animate(el,[{opacity:0,transform:'scale(1.28)'},{opacity:1,transform:'scale(.92)',offset:.19},
      {transform:'none',offset:.31},{opacity:1,transform:'none',offset:.81},{opacity:0,transform:'translateY(-6%)'}],760).onfinish=()=>el.remove();
  }

  function goldGuard(id) {
    const el=seatProp(id,'gold-guard');
    const wing=`
      <path fill="url(#fx-gold)" stroke="#fff1ad" d="M60 72Q31 71 5 40Q6 64 25 79L10 72Q14 92 34 100L21 99Q29 117 56 121Z"/>
      <path fill="#9b5017" d="M52 84Q25 73 12 56Q21 75 52 91ZM52 99L19 83Q32 98 52 105ZM52 111L31 105L55 117Z"/>`;
    el.innerHTML=`<svg viewBox="0 0 200 200">
      <g class="wings">${wing}<g transform="translate(200 0) scale(-1 1)">${wing}</g></g>
      <path fill="url(#fx-gold)" stroke="#ffe9a8" stroke-width="2" d="M100 12Q125 34 161 34L156 102Q151 145 100 175Q49 145 44 102L39 34Q75 34 100 12Z"/>
      <path fill="#793616" d="M100 18L100 168Q148 138 151 101L157 40Z"/>
      <path fill="url(#fx-jade)" stroke="#fff8b8" stroke-width="2" d="M100 26Q122 43 150 43L145 100Q142 136 100 162Q58 136 55 100L50 43Q78 43 100 26Z"/>
      <path d="M56 49L61 98Q63 133 100 155Q137 133 139 98L144 49" stroke="#75e4bd" opacity=".68"/>
      <path d="M100 18L111 29 100 43 89 29Z M100 135L108 143 100 153 92 143Z" fill="url(#fx-brass)" stroke="#fff0a5"/>
      <g class="bell">
        <circle cx="100" cy="56" r="9" stroke="url(#fx-gold)" stroke-width="5"/>
        <circle class="clapper" cx="100" cy="119" r="10" fill="url(#fx-brass)" stroke="#ffec9c"/>
        <path fill="url(#fx-brass)" stroke="#ffec9c" d="M63 113Q72 104 74 86Q76 59 100 59Q124 59 126 86Q128 104 137 113Q100 130 63 113Z"/>
        <path d="M65 113Q100 101 135 113Q100 124 65 113Z" fill="#703115" stroke="#fff2af" stroke-width="3"/>
        <path d="M74 94Q100 86 126 94M76 83Q100 74 124 83" stroke="#974616" stroke-width="3"/>
        <path d="M74 96Q100 88 126 96M78 85Q100 77 122 85M86 75Q88 68 95 67" stroke="#fff8c1" stroke-width="3"/>
        <path d="M100 77L109 87 100 98 91 87Z" fill="url(#fx-jade)" stroke="#fffaa2" stroke-width="2"/>
      </g>
      <g class="chime" stroke="#fff4a1" stroke-width="3">
        <path d="M58 53Q34 75 52 108M142 53Q166 75 148 108"/>
        <path d="M48 44Q14 74 40 120M152 44Q186 74 160 120"/>
      </g>
    </svg>`;
    animate(el.querySelector('.wings'),[{transform:'scale(.22,.7)'},{transform:'scale(1.06)',offset:.77},{transform:'none'}],260,62);
    animate(el.querySelector('.bell'),[{transform:'rotate(-12deg)'},{transform:'rotate(10deg)'},{transform:'rotate(-4deg)'},{transform:'none'}],297,51);
    animate(el.querySelector('.clapper'),[{transform:'translateX(8px)'},{transform:'translateX(-8px)'},{transform:'none'}],255,125);
    animate(el.querySelector('.chime'),[{opacity:0,transform:'scale(.8)'},{opacity:1,offset:.27},{opacity:0,transform:'scale(1.28)'}],380,175);
    glints(el,[[46,36,1.2],[88,70,.82],[100,24,1],[131,104,.66],[153,38,1.2]],199);
    pulse(id,'#ffe585',243);
    animate(el,[{opacity:0,transform:'translateY(16%) scale(.63)'},{opacity:1,transform:'scale(1.04)',offset:.25},
      {transform:'none',offset:.36},{opacity:1,transform:'none',offset:.79},{opacity:0,transform:'translateY(-7%)'}],760).onfinish=()=>el.remove();
  }

  // 主动开门和弃牌防御是同一扇门。门轴固定在左边，合闸时门环受惯性回摆。
  function portalDoor(el,opening) {
    const arch='M48 174V78A52 52 0 0 1 152 78V174Z';
    const jamb=`<path fill="url(#fx-brass)" d="M30 86H44V171H30Z"/>
      <path fill="url(#fx-gold)" stroke="#fff3aa" d="M26 76H48V90H26ZM26 159H48V174H26Z"/>
      <path d="M37 97L43 124 37 151 31 124Z" fill="url(#fx-jade)"/>`;
    emblem(el,`<g stroke="none">
      <path d="${arch}" fill="#03292d" stroke="#432c14" stroke-width="22"/>
      <path d="${arch}" fill="url(#fx-jade)" stroke="url(#fx-gold)" stroke-width="16"/>
      <path d="M39 75A61 61 0 0 1 161 75" stroke="#622f1e" stroke-width="5" stroke-dasharray="1 12.5"/>
      ${jamb}<g transform="translate(200 0) scale(-1 1)">${jamb}</g>
      <path fill="url(#fx-gold)" stroke="#fff4b8" d="M100 3L116 18 100 36 84 18Z M27 172H173L182 183H18Z"/>
      <path fill="#017265" d="M100 9L108 18 100 29 92 18Z"/>
      <g class="portal" stroke="#84ffdb" stroke-width="3">
        <path d="${arch}" stroke="#eaffc9" stroke-width="4"/>
        <path d="${arch}" transform="translate(21 24) scale(.79)"/>
        <path d="${arch}" transform="translate(41 47) scale(.59)"/>
        <path d="M50 171L100 115 150 171M55 60L100 115 145 60" opacity=".56"/>
        <path class="rift" fill="#fcffe0" stroke="none" d="M100 41L106 96 140 73 114 108 150 116 111 120 127 150 103 129 100 165 94 129 67 148 86 120 50 113 87 107 65 75 95 97Z"/>
      </g>
      <g class="hatch">
        <path d="${arch}" fill="url(#fx-jade)" stroke="#ffda73" stroke-width="4"/>
        <path d="M57 164V79A43 43 0 0 1 143 79V164Z" fill="#082936" stroke="url(#fx-gold)" stroke-width="3"/>
        <path d="M62 79A38 38 0 0 1 138 79ZM62 85H138V157H62Z" fill="url(#fx-jade)"/>
        <path d="M100 43V79M70 54L100 79 130 54M64 89H136M67 149H133" stroke="#64dcca" opacity=".7"/>
        <path fill="url(#fx-brass)" stroke="#ffda86" d="M43 63H60L66 69 60 75H43Z M43 139H60L66 145 60 151H43Z"/>
        <path fill="url(#fx-gold)" stroke="#ffe39a" d="M89 95Q68 91 66 68Q81 85 92 81H108Q120 85 134 68Q132 91 111 95L110 112 100 119 90 112Z"/>
        <path d="M89 90L98 97 92 98ZM111 90L102 97 108 98Z" fill="#622814"/>
        <circle class="knocker" cx="100" cy="123" r="15" stroke="url(#fx-gold)" stroke-width="7"/>
        <circle cx="100" cy="109" r="7" fill="url(#fx-brass)" stroke="#fff7c4"/>
      </g>
      <g class="seam" stroke="#eeffce">
        <path d="${arch}" stroke-width="4"/>
        <path fill="#e4ffcf" stroke="none" d="M44 95L4 69 35 102 10 107 39 116 4 145 46 125ZM156 95L196 69 165 102 190 107 161 116 196 145 154 125Z"/>
      </g>
      <circle class="shock" cx="100" cy="104" r="77" stroke="#80ffe0" stroke-width="3" stroke-dasharray="83 5 7 26"/>
    </g>`);
    const swing='skewY(-22deg) scaleX(.13)';
    const impact=opening ? 320 : 293;
    animate(el.querySelector('.hatch'),opening ?
      [{transform:'none',easing:'ease-in-out'},{transform:swing}] :
      [{transform:swing,easing:'ease-in'},{transform:'none'}],opening?324:194,opening?133:99);
    animate(el.querySelector('.knocker'),[{transform:'none'},{transform:'scaleY(.5)'},{transform:'none'}],212,opening?100:impact);
    animate(el.querySelector('.rift'),[{transform:'scale(.35) rotate(-52deg)'},{transform:'scale(1.1) rotate(12deg)'}],opening?386:242,opening?246:20);
    animate(el.querySelector('.seam'),[{opacity:0},{opacity:1,offset:.2},{opacity:0}],209,impact-36);
    animate(el.querySelector('.shock'),[{opacity:1,transform:'scale(.74)'},{opacity:0,transform:'scale(1.44) rotate(45deg)'}],271,impact);
    glints(el,[[42,70,.9],[104,16,.83],[128,79,1.2],[155,148,.93]],impact-45);
  }

  function shutDoor(id) {
    const door=seatProp(id,'door-shut',1.38);
    portalDoor(door,false);
    pulse(id,'#91ffce',293);
    animate(door,[{opacity:0,transform:'scale(.64)'},{opacity:1,transform:'scale(1)',offset:.19},
      {transform:'scale(1)',offset:.39},{transform:'scale(.93)',offset:.43},
      {transform:'scale(1.06)',offset:.51},{transform:'none',offset:.62},
      {opacity:1,offset:.81},{opacity:0,transform:'scale(.82)'}],746).onfinish=()=>door.remove();
  }

  function serveWine(id,suit) {
    const el=seatProp(id,'tavern',1.35);
    const pip=suit==='♣' ? 'M-10 34L-3 12C-37 39-42-17-13-7C-33-46 33-46 13-7C42-17 37 39 3 12L10 34Z'
      : 'M0-39C-9-24-31-13-31 4C-31 23-10 24-3 12L-10 34H10L3 12C10 24 31 23 31 4C31-13 9-24 0-39Z';
    const ice=(x,y,a)=>`<g transform="translate(${x} ${y}) rotate(${a})" stroke="#fcffff" stroke-width="2">
      <path d="M-20-13L8-19 21-9 18 16-9 21-21 10Z" fill="#92edef"/>
      <path d="M-20-13L-8-4 21-9 8-19Z" fill="#f3ffff"/>
      <path d="M-8-4L21-9 18 16-9 21Z" fill="#89bfc7"/>
      <path d="M-6-1L18-6 4 3-6 16Z" fill="#dcffff" stroke="none"/>
      <path d="M-7 17L17 1 16 14Z" fill="#ffe5a3" stroke="none"/></g>`;
    el.innerHTML=`<svg viewBox="0 0 200 200">
      <defs>
        <linearGradient id="crystal-${id}"><stop stop-color="#dcffff"/><stop offset=".18" stop-color="#457485"/><stop offset=".44" stop-color="#e7ffff"/>
          <stop offset=".68" stop-color="#5399aa"/><stop offset=".87" stop-color="#16384e"/><stop offset="1" stop-color="#bdffff"/></linearGradient>
        <linearGradient id="amber-${id}" x2="0" y2="1"><stop stop-color="#ffca31"/><stop offset=".4" stop-color="#ff8206"/>
          <stop offset=".8" stop-color="#a8370b"/><stop offset="1" stop-color="#ffb01a"/></linearGradient>
      </defs>
      <g class="black-card" stroke="url(#fx-gold)" stroke-width="3">
        <rect x="48" y="26" width="104" height="148" rx="9" fill="#090f1b"/>
        <rect x="54" y="32" width="92" height="136" rx="5" fill="#233040" stroke-width="1.5"/>
        <path d="M55 103L145 42V60L55 121Z" fill="#3d4857" stroke="none"/>
        <path d="${pip}" transform="translate(100 100)" fill="#070d15"/>
        <path d="${pip}" transform="translate(67 48) scale(.27)" fill="url(#fx-gold)"/>
        <path d="${pip}" transform="translate(133 152) scale(-.27)" fill="url(#fx-gold)"/>
      </g>
      <g class="glass">
        <path fill="url(#crystal-${id})" stroke="#e4ffff" stroke-width="3" d="M31 76Q100 49 169 76L159 169Q100 194 41 169Z"/>
        <ellipse cx="100" cy="76" rx="69" ry="15" fill="#153e47" stroke="#d9fbff" stroke-width="3"/>
        <g transform="translate(145 57) rotate(18)">
          <circle r="31" fill="#ff6d09" stroke="#ffbd2f" stroke-width="5"/><circle r="27" fill="#ff9910" stroke="#fff2ad" stroke-width="4"/>
          <path d="M-26 0H26M0-26V26M-18-18L18 18M-18 18L18-18" stroke="#fff3b7" stroke-width="3"/>
        </g>
        <path fill="url(#amber-${id})" d="M38 94Q100 77 162 94L155 154Q100 175 45 154Z"/>
        <ellipse cx="100" cy="95" rx="62" ry="13" fill="#ffb814" stroke="#fff398" stroke-width="2"/>
        <g class="splash" fill="url(#amber-${id})" stroke="#ffe48a" stroke-width="2">
          <path d="M50 96Q57 72 30 54Q53 57 63 77C62 39 91 15 119 24Q75 28 84 74Q96 53 112 56Q93 76 109 96Z"/>
          <path d="M69 64Q70 40 92 30" stroke="#fffccc" stroke-width="4"/>
          <circle cx="47" cy="36" r="6"/><circle cx="69" cy="20" r="4"/><circle cx="28" cy="40" r="3"/>
        </g>
        <g class="cube">${ice(118,78,-12)}</g><g class="cube">${ice(78,88,21)}</g>
        <path d="M39 94C73 81 96 121 161 91L155 153Q100 174 45 153Z" fill="url(#amber-${id})" fill-opacity=".78" stroke="#ffdf65" stroke-width="2"/>
        <path fill="#802209" opacity=".64" d="M46 107L63 132 53 154Z M73 112L95 141 79 159Z M151 109L133 132 142 156Z M125 109L104 142 120 160Z"/>
        <path fill="url(#fx-brass)" d="M52 153L67 121 71 158Z M84 160L100 132 116 160Z M130 158L132 121 147 153Z"/>
        <path fill="#e8ffff" d="M44 160L66 166 57 172Z M79 168L100 178 119 168Z M132 166L157 159 145 172Z"/>
        <path d="M31 76Q91 106 169 76M41 80L48 129M55 95L57 112M157 88L151 140M56 159Q100 174 144 159" stroke="white" stroke-width="3.5"/>
        <path class="glint" fill="#fff" d="M48 54L52 76 70 80 52 84 48 106 44 84 26 80 44 76Z M151 116L154 129 166 132 154 135 151 148 148 135 136 132 148 129Z"/>
      </g>
    </svg>`;
    animate(el.querySelector('.black-card'),[{transform:'rotate(-23deg) scale(.6)'},
      {transform:'rotate(-8deg)',opacity:1,offset:.55},{transform:'rotate(6deg) scaleX(0)',opacity:0}],230);
    animate(el.querySelector('.glass'),[{transform:'scaleX(.04) rotate(10deg)',opacity:0},
      {transform:'scale(1.04) rotate(-4deg)',opacity:1,offset:.6},{transform:'none'}],254,196);
    for (const [i,cube] of el.querySelectorAll('.cube').entries()) {
      animate(cube,[{transform:'translateY(-66px)',opacity:0,easing:'ease-in'},{opacity:1,offset:.28},
        {transform:'translateY(9px)',offset:.56},{transform:'translateY(-4px)',offset:.79},{transform:'none'}],243,221+39*i);
    }
    animate(el.querySelector('.splash'),[{transform:'scaleY(.05)',easing:'ease-out'},
      {transform:'scaleY(1)',offset:.42,easing:'ease-in'},{transform:'scaleY(.05)'}],340,286);
    animate(el.querySelector('.glint'),[{opacity:0},{opacity:1},{opacity:.18},{opacity:1}],302,280);
    pulse(id,'#ffd077',330);
    animate(el,[{opacity:0},{opacity:1,offset:.09},{opacity:1,offset:.82},
      {opacity:0,transform:'translateY(-6%)'}],730).onfinish=()=>el.remove();
  }

  // 八岐以当前体力还原受创前的蛇群。每个损失点独立落刀，仍只结算一次伤害。
  function serpentCut(focus,amount) {
    const el=seatProp(focus.id,'serpent-cut',2.4,1.5);
    // 头部朝外，远近两层错开。金冠放在中央一首。
    const slots=[[149,105,1.12],[91,90,-.87],[210,86,.9],[57,142,-.84],
      [242,143,.83],[146,54,-.8],[44,84,-.66],[256,81,.68]];
    const heads=Math.min(slots.length,Math.max(1,focus.hp+amount));
    const jaw=`
      <path fill="#762a86" stroke="#d882d0" d="M-8 2L-35 -3 -25 -8 -42 -19 -26 -18 -37 -35 -18 -29 -20 -47 4 -33Z"/>
      <path fill="#ffda79" d="M-18 -21Q-27 -30 -30 -48Q-19 -34 -6 -30Z"/>
      <path fill="#521638" d="M-10 -17L36 -21 36 -14 13 -10 31 1 25 9 -10 2Z"/>
      <path fill="#f87a78" stroke="none" d="M5 -5Q15 -10 27 0L20 3Z"/>
      <path fill="#fff4bf" d="M6 -19L11 -9 14 -20 20 -21 24 -7 30 -22 M17 3L20 -5 23 4 25 4 29 -4 31 6Z"/>
      <path fill="#76bd52" d="M-16 5Q-22 -15 -17 -31L-4 -39 13 -34 24 -29 36 -30Q44 -24 38 -17L13 -15Q1 -16 1 -7Q6 1 30 3L37 0Q34 12 21 11L3 15Z"/>
      <path fill="#337350" stroke="none" d="M-16 -28L-5 -22 -13 -21 -2 -16 -8 -9 -2 3 -16 6Z"/>
      <path fill="#fff09a" d="M-4 -31L16 -26Q9 -12 -4 -31Z"/><path fill="#42142b" d="M6 -28L9 -21 11 -27Z"/>
      <path stroke="#cafa6d" stroke-width="3" d="M-8 -36L15 -29 M29 -25L34 -26"/>
      <path stroke="#40203a" d="M30 -22L32 -23 M-7 -3Q3 10 23 8"/>
    `;
    const group=(i)=>{
      const [x,y,s]=slots[i%8], size=Math.abs(s), side=Math.sign(s);
      const d=`M150 182Q${x+side*32} 177 ${x} ${y}`;
      const crown=i%8===0 ? '<path stroke="#ffe586" fill="#d67f19" d="M-13 -34L-17 -51 -8 -44 -2 -57 5 -44 15 -51 11 -33Z"/><circle cy="-42" r="3.6" fill="#bc233b"/>' : '';
      return `<g class="serpent" opacity="${i<amount?1:.72}">
        <g class="neck" stroke-dasharray="1">
          <path pathLength="1" d="${d}" stroke="#32143b" stroke-width="${32*size}"/>
          <path pathLength="1" d="${d}" stroke="#458648" stroke-width="${29*size}"/>
          <path pathLength="1" d="${d}" transform="translate(${side*7*size} 0)" stroke="#debf63" stroke-width="${10*size}"/>
        </g>
        <g transform="translate(${x} ${y}) scale(${s} ${size})" stroke="#331738" stroke-width="1.5">
          <g class="${i<amount?'severed':'watching'}">${jaw}${crown}</g>
          ${i<amount?`<g class="cut-flash" stroke="none">
            <path fill="#ffc960" d="M-86 52Q-11 19 83 -34Q17 22 -86 52Z"/>
            <path fill="#fffbe3" d="M-84 49L84 -31Q35 4 -84 49Z M-19 -7L-3 1 6 -16 7 1 26 7 9 13 14 28 -2 15 -24 24 -11 9Z"/>
          </g>`:''}
        </g>
      </g>`;
    };
    el.innerHTML=`<svg viewBox="0 0 300 200">
      <path fill="#54235a" d="M28 147Q41 171 59 147T111 143L152 138 235 148 272 134Q275 173 226 185T97 190Q39 186 28 147"/>
      ${Array.from({length:Math.max(amount,heads)},(_,i)=>group(i)).reverse().join('')}
    </svg>`;
    const gap=Math.min(112,288/Math.max(1,amount-1));
    const snakes=[...el.querySelectorAll('.serpent')].reverse();
    snakes.forEach((snake,i)=>{
      const head=snake.querySelector('.severed');
      if (!head) return;
      const when=204+gap*i;
      if (i>=8) animate(snake,[{opacity:0},{opacity:1}],75,when-80);
      animate(snake.querySelector('.cut-flash'),[
        {opacity:0,transform:'translate(-52px,28px) scaleX(.4)'},{opacity:1,transform:'none',offset:.38},
        {opacity:0,transform:'translate(55px,-26px) scaleY(.35)'}],176,when-66);
      animate(snake.querySelector('.neck'),[{strokeDashoffset:0},{strokeDashoffset:1,opacity:0}],205,when);
      animate(head,[{transform:'none'},{transform:'translate(13px,-18px) rotate(18deg)',offset:.34},
        {transform:'translate(28px,-11px) rotate(42deg)',opacity:1,offset:.56},
        {transform:'translate(51px,46px) rotate(92deg) scale(.58)',opacity:0}],257,when);
    });
    animate(el,[{opacity:0,transform:'translateY(15%) scale(.55)'},{opacity:1,transform:'scale(1.03)',offset:.18},
      {transform:'none',offset:.26},{opacity:1,transform:'none',offset:.8},{opacity:0,transform:'translateY(7%) scale(.94)'}],776).onfinish=()=>el.remove();
  }

  // 局部坐标的正向为出拳方向。手腕和肘弯分别运动，回收时弯曲从手腕传回肩头。
  function elasticArm(arm,distance,rise,heavy,mirror,at) {
    const skin=arm.querySelector('.skin'), light=arm.querySelector('.light'), shade=arm.querySelector('.shade');
    const streak=arm.querySelector('.streak'), fist=arm.querySelector('.fist');
    const wind=heavy ? 136 : 100, hold=heavy ? 54 : 24, recoil=heavy ? 150 : 124;
    animate(arm,[{opacity:0},{opacity:1,offset:.2},{opacity:1,offset:.57},
      {opacity:0}],wind+hold+recoil,at-wind);
    animate(streak,[{opacity:0,strokeDashoffset:.4},
      {opacity:.96,offset:.35},{opacity:0,strokeDashoffset:-.28}],wind+54,at-wind+20);
    const clamp=v=>Math.min(1,Math.max(0,v));
    const shoulder=rise*.24;
    const bow=Math.min(1.75,distance/310);
    return time=>{
      const t=time-at;
      if (t < -wind || t > hold+recoil) return;
      // t=0 时指节接触目标，拳面受压后恢复，收尾的重拳多停 30 毫秒。
      const launch=clamp(1+t/wind), back=clamp((t-hold)/recoil);
      const reach=launch**2.3*(1-back)**1.65;
      const flex=Math.sin(reach*Math.PI), squash=Math.sin(clamp(t/hold)*Math.PI);
      const size=(heavy ? 1.38 : .94)*(.63+.37*reach);
      const sx=size*(1+.16*flex-.17*squash), sy=size*(1-.1*flex+.17*squash);
      const x=(distance-47*sx)*reach-13*Math.sin(launch*Math.PI);
      const swing=flex*(heavy ? 39 : rise);
      const y=shoulder+rise*.19*reach+swing*(t<0 ? .5 : -.46);
      // 重拳受阻时先屈腕，再把弯曲传到靠肩的一侧。近距离时收窄摆幅。
      const wave=heavy ? 38*bow : 0;
      const arch=(rise*(.81+bow*.24-.23*squash)+swing*.34)*clamp((x+12)/112);
      const c1=shoulder+arch*(.87-back)-wave*Math.sin(Math.PI*clamp((t-16)/103));
      const c2=y+arch*(.54-1.67*back)+wave*Math.sin(Math.PI*clamp(t/71));
      const angle=Math.atan2(y-c2,Math.max(45,x*.4))*(1-reach);
      // 手臂伸长时变细，受力后腕部先回弹。上下边、反光和风线沿同一条曲线。
      const width=(heavy?9:7)*(.83+.43*(1-reach)+.24*squash);
      const wrist=8*sy;
      const start=k=>`0 ${shoulder+width*k}`, end=k=>`${x} ${y+wrist*k}`;
      const first=k=>`${x*.31} ${c1+width*.58*k}`, last=k=>`${x*.68} ${c2+wrist*.91*k}`;
      const curve=k=>`M${start(k)}C${first(k)} ${last(k)} ${end(k)}`;
      skin.setAttribute('d',curve(-1)+`L${end(1)}C${last(1)} ${first(1)} ${start(1)}Q${-width*2} ${shoulder} ${start(-1)}Z`);
      shade.setAttribute('d',curve(.93)+`L${end(.38)}C${last(.36)} ${first(.82)} ${start(.93)}Z`);
      light.setAttribute('d',curve(-.54));
      streak.setAttribute('d',curve(-2.4)+' '+curve(2.2));
      fist.setAttribute('transform',`translate(${x} ${y}) rotate(${angle*180/Math.PI}) scale(${sx} ${mirror*sy})`);
    };
  }

  function punchFlash(node,delay,heavy) {
    const flash=node.querySelector('.impact'), ring=node.querySelector('.shock');
    animate(flash,[{opacity:0,transform:'scale(.24)'},{opacity:1,transform:'scale(1.06)',offset:.23},
      {opacity:.87,transform:'scale(.92)',offset:.42},{opacity:0,transform:'scale(1.33)'}],heavy?183:112,delay-12);
    animate(ring,[{transform:'scale(.18)',opacity:1},{transform:'scale(1.32)',opacity:0}],heavy?198:136,delay);
    animate(node.querySelector('.sparks'),[{transform:'scale(.38)',opacity:0},
      {opacity:1,offset:.21},{transform:'scale(1.6)',opacity:0}],heavy?197:135,delay);
  }

  // 只在实际换人时保留上一张牌。借来的技能不换立绘，翻面也另有动作。
  function entryTime({cue,focus}) {
    if (reduced.matches || cue?.kind!=='status') return 0;
    if (cue.label==='入影' && focus?.name==='僵尸') return 1450;
    if (focus?.name===cue.label && ((cue.label==='白马' && cue.skill==='白马') ||
        (cue.label==='卡文迪许' && cue.skill==='俊美'))) return 1200;
    return 0;
  }

  function entryLayer(kind,at) {
    const scene=place('entry-layer '+kind,at);
    scene.style.width=at.w+'px';
    scene.style.height=at.h+'px';
    return scene;
  }

  // 剑锋划开旧牌面的两半，切口里先看见另一双眼睛，再露出整张新牌。
  function splitPersona(id,previous,white) {
    const panel=seat(id).querySelector('.general'),at=point(panel);
    const el=entryLayer('persona-split',at);
    const strip=document.createElement('div');
    strip.className='persona-glimpse';
    strip.style.width=Math.min(at.w*1.56,centeredWidth(at.x)*.98)+'px';
    strip.style.setProperty('--edge',white?'#73eaff':'#ffc771');
    const face=panel.querySelector('.portrait img').cloneNode();
    face.style.translate=white?'-49% -36%':'-62% -25%';
    strip.append(face);
    el.append(previous,previous.cloneNode(true),strip);
    for (const [i,half] of el.querySelectorAll('.general').entries()) {
      const d=i?1:-1;
      half.style.clipPath=i?'polygon(0 60%,100% 39%,100% 100%,0 100%)':'polygon(0 0,100% 0,100% 40%,0 61%)';
      animate(half,[
        {opacity:1,transform:'none'},
        {opacity:1,transform:'scale(1.045)',offset:.37,easing:'ease-out'},
        {opacity:1,transform:`translate(${d*5}%,${d*14}%) scale(1.06)`,offset:.67},
        {opacity:0,transform:`translate(${d*14}%,${d*41}%) rotate(${d*14}deg) scale(.88)`}
      ],582);
    }
    animate(strip,[
      {clipPath:'inset(49% 100% 49% 0)',background:'#fff'},
      {clipPath:'inset(48% 0 48% 0)',background:'#fff',offset:.14,easing:'ease-out'},
      {clipPath:'inset(0 0 0 0)',background:'#211835',offset:.37},
      {clipPath:'inset(0 0 0 0)',background:'#211835',offset:.76,easing:'ease-in'},
      {clipPath:'inset(49% 0 49% 0)',background:'#fff',offset:.94},
      {clipPath:'inset(50% 0 50% 100%)',background:'#fff'}
    ],554,124);
    animate(face,[{opacity:0,transform:'translateX(7%) scale(1.16)'},
      {opacity:1,transform:'translateX(1%) scale(1.04)',offset:.22},
      {opacity:1,transform:'translateX(-1%)',offset:.81},
      {opacity:0,transform:'translateX(-6%) scale(.91)'}],445,203);
    turning.add(animate(seat(id),[{opacity:0},{opacity:1}],116,492));
    turning.add(animate(panel,[
      {transform:'scale(.77)'},
      {transform:'scale(.95)',offset:.29,easing:'ease-out'},
      {transform:'scale(1.09)',offset:.56,easing:'ease-in-out'},
      {transform:'none'}
    ],530,485));
    animate(el,[{opacity:1},{opacity:1,offset:.96},{opacity:0}],720).onfinish=()=>el.remove();
    if (white) swordWind(id,'白马',1,488);
    else roseFlourish(id,true,375);
  }

  // 玫瑰花瓣从背面绕到前景，边翻卷边散开。切到白马时花瓣让位给向上的剑风。
  const rosePetal=`<path d="M-15-4Q-2-17 13-10Q10-4 16-2Q8 12-10 9Z" fill="#cb163e" stroke="#761239" stroke-width="1.6"/>
    <path d="M-15-4Q-2-17 13-10Q5-10 4-4Q2 3-10 9Z" fill="#ff4462"/>
    <path d="M-14-4Q-4-10 5-10Q-5-8-11 0Z" fill="#ffb7a1"/>`;
  function roseFlourish(id,returning=false,delay=0) {
    const el=seatArt(id,'rose-flourish',`
      <g class="ribbon">
        <path d="M30 151C-47 81 184 10 184 83S-20 175 20 84" stroke="url(#fx-gold)" stroke-width="3.4"/>
        <path d="M12 112C43 166 189 94 175 64Q165 22 74 62C161 15 194 53 181 80Q169 111 89 136Q34 151 12 112Z" fill="#ffea9c"/>
      </g>
      ${Array.from({length:returning?10:7},()=>`<g class="petal">${rosePetal}</g>`).join('')}`,1.42,delay);
    animate(el.querySelector('.ribbon'),[{transform:'translateY(54px) scale(.24)',opacity:0},
      {transform:'none',opacity:1,offset:.42},{transform:'translateY(-49px) scale(1.14)',opacity:0}],530,delay);
    for (const [i,node] of el.querySelectorAll('.petal').entries()) {
      const t=i*2.4;
      const poses=[0,.28,.52,.77,1].map(u=>{
        const angle=t+u*4.6, radius=26+u*72,depth=Math.sin(angle);
        const x=radius*Math.cos(angle), y=69-u*142+depth*36-x*.28;
        return {transform:`translate(${x}px,${y}px) rotate(${t+u*5}rad) scale(${.76+depth*.46},${Math.cos(t+u*7)})`,
          opacity:u===0||u===1?0:1,offset:u};
      });
      animate(node,poses,575,delay+i*20);
    }
    glints(el,[[155,52,1.2],[36,126,1],[110,107,.8]],delay+184);
  }

  // 金色护手始终跟着剑柄，剑尖掠过牌心时才出现余光。
  const rapier=`<path fill="#477293" stroke="#1d264d" stroke-width="1.8" d="M-41-7L86-3 111 0 86 3-41 7Z"/>
    <path fill="#ecffff" d="M-41-6L86-2 111 0H-41Z"/><path d="M-41 5L99 0H-41Z" fill="#7ee8f9"/>
    <path stroke="url(#fx-gold)" stroke-width="5" d="M-86 0H-46M-41-22V21M-43 17Q-74 34-84 0" fill="none"/>
    <path d="M-44-19Q-16 0-44 19Q-58 0-44-19Z" fill="url(#fx-gold)" stroke="#733b33" stroke-width="2"/>
    <path stroke="#262053" stroke-width="8" d="M-81 0H-54"/><path stroke="#ffce68" stroke-dasharray="3 4" stroke-width="6" d="M-81 0H-54"/>
    <circle cx="-85" r="6" fill="url(#fx-gold)"/><circle cx="-40" r="6" fill="#295a84" stroke="#ffe9a8" stroke-width="2"/>`;
  function swordWind(id,mode,count=1,delay=0) {
    const rose=mode==='圆桌',draw=mode==='极剑',change=mode==='白马',thrust=mode==='刺攻';
    const strokes=draw?Math.min(3,count):change?3:thrust?2:1;
    const shade=rose?'#bb2c51':'#166ca5',light=rose?'#ffcf62':'#62ecff';
    const el=seatProp(id,'sword-wind',change?1.56:1.43);
    el.innerHTML=`<svg viewBox="0 0 200 200" fill="none">
      <g transform="translate(100 100)">
        ${change?[1,-1].map(d=>`<g transform="rotate(${d>0?0:180})"><g class="squall">
          <path fill="#221c46" opacity=".83" d="M-90 83C47 21 107-60 55-85C134-69 68 41-90 83"/>
          <path fill="#54ddff" d="M-96 86C60 34 110-49 78-76C115-52 65 43-96 86"/>
          <path fill="#ecffff" d="M-36 54Q41 7 65-47Q50 0-36 54M38 27Q70-4 85-45Q78-7 38 27"/>
        </g></g>`).join(''):''}
        ${Array.from({length:strokes},(_,i)=>`
          <g transform="rotate(${(i===1?32:-36)+i*8}) scale(${i%2?-1:1} 1)">
            <g class="gust">
              <path d="M-108 32Q-40-51 110-12Q21-22-108 32" fill="${shade}" opacity=".74"/>
              <path d="M-108 32Q-23-45 110-12Q32-32-108 32M-106 19Q-52-31 74-26Q-54-39-106 19" fill="${light}"/>
              <path d="M-108 32Q-21-41 110-12Q-16-30-108 32M-56 11Q11-16 91-13Q18-21-56 11" fill="#f5ffff"/>
            </g>
          </g>`).join('')}
        ${draw? `<g class="rapier">${rapier}</g>`:''}
        <g class="foil">${[0,38,111,145,203,284,319].map((k,i)=>`<path transform="rotate(${k})" d="M29 0L${69+i%3*13} -7L43 4Z" fill="${i%2?light:'#fffee2'}"/>`).join('')}</g>
      </g></svg>`;
    for (const wave of el.querySelectorAll('.squall')) animate(wave,[
      {transform:'scale(.23) rotate(-116deg)',opacity:0},{transform:'scale(1) rotate(-16deg)',opacity:1,offset:.32},
      {transform:'scale(1.06) rotate(18deg)',opacity:.93,offset:.58},{transform:'scale(1.17) rotate(74deg)',opacity:0}
    ],574,delay);
    for (const [i,gust] of el.querySelectorAll('.gust').entries()) {
      animate(gust,[{transform:'translate(-62px,30px) rotate(-32deg) scale(.18)',opacity:0},
        {transform:'translate(-22px,14px) rotate(-9deg) scale(.79)',opacity:.98,offset:.25},
        {transform:'translateY(12px)',opacity:1,offset:.42},
        {transform:'translate(38px,8px) rotate(31deg) scale(.85,.46)',opacity:0}],
        change?399:320,delay+i*96+(draw?133:0));
    }
    if (draw) animate(el.querySelector('.rapier'),[
      {transform:'translate(-63px,46px) rotate(-100deg) scale(.56)',opacity:0},
      {transform:'translate(-19px,12px) rotate(-85deg)',opacity:1,offset:.24},
      {transform:'rotate(-34deg)',offset:.45},{transform:'rotate(-17deg)',opacity:1,offset:.72},
      {transform:'translate(38px,-10px) rotate(-11deg)',opacity:0}],624,delay);
    const strike=delay+(draw?278:change?240:119);
    animate(el.querySelector('.foil'),[{transform:'scale(.18)',opacity:0},
      {transform:'scale(.73) rotate(6deg)',opacity:1,offset:.25},{transform:'scale(1.12) rotate(13deg)',opacity:0}],256,strike);
    glints(el,[[99,100,1.5],[156,63,.78]],strike);
    animate(el,[{opacity:1},{opacity:1,offset:.86},{opacity:0}],draw?660:change?600:424,delay).onfinish=()=>el.remove();
  }

  // 两次折返共用一条时间线。屠戮也能追加桃等非伤害牌，追风只指向新目标。
  function duelistPass(from,to,mode,delay=0) {
    const rose=mode==='圆桌',thrust=mode==='刺攻';
    if (from!=null && from!==to) {
      const a=point(seat(from)), b=point(seat(to));
      const trail=place('skill-flight duelist-pass',{x:0,y:0});
      const path=trajectory(a,b,from===0 || to===0,trail);
      const tone=rose?'#ffb862':'#4ce7ff';
      trail.innerHTML=`<svg><path d="${path}" pathLength="1" stroke="${tone}" stroke-width="8" opacity=".6"/>
        <path d="${path}" pathLength="1" stroke="#fffee8" stroke-width="2"/></svg>
        <svg class="projectile" viewBox="-104 -32 224 64">${thrust?rapier:`
          <path d="M-132 30Q-7 14 112-19Q70 22-132 30" fill="${tone}" stroke="#ffffea" stroke-width="3"/>
          <path d="M-96 9L52-14 109-13-13 4" fill="#fff9df"/>${rose?rosePetal:''}`}</svg>`;
      for (const line of trail.querySelectorAll('path[pathLength]')) {
        line.style.strokeDasharray='1 1';
        animate(line,[{strokeDashoffset:1},{strokeDashoffset:0,offset:.57},{strokeDashoffset:-1}],365,delay);
      }
      const tip=trail.lastElementChild;
      tip.style.offsetPath=`path("${path}")`;
      animate(tip,[{offsetDistance:'0%',opacity:0},{opacity:1,offset:.18},{opacity:1,offset:.78},
        {offsetDistance:'100%',opacity:0}],250,delay);
      animate(trail,[{opacity:1},{opacity:0}],70,295+delay).onfinish=()=>trail.remove();
      delay+=142;
    }
    if (mode==='屠戮') pulse(to,'#7de9ff',delay);
    else {
      swordWind(to,mode,1,delay);
      if (rose) roseFlourish(to);
    }
  }

  function rubberBarrage(source,target) {
    const a=point(seat(source)), b=point(seat(target));
    const x=b.x-a.x,y=b.y-a.y,length=Math.hypot(x,y);
    if (!length) return;
    const el=place('rubber-barrage',a);
    const scale=Math.min(1.18,Math.max(.64,b.w/110),length/112);
    const distance=length/scale;
    el.style.transform=`rotate(${Math.atan2(y,x)}rad) scale(${scale})`;
    // 前六拳左右交错、逐渐加快。收尾的重拳多留一拍蓄力。
    const hits=[[124,-.92],[198,.72],[262,-.45],[318,1],[367,-.78],[411,.4],[565,-.08]];
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    el.append(svg);
    const draw=hits.map(([at,bend],i)=>{
      const heavy=i===hits.length-1;
      const rise=bend*Math.min(72,distance*.25);
      svg.insertAdjacentHTML('beforeend',`
        <g transform="translate(${distance} ${rise*.43}) rotate(${bend*26}) scale(${heavy?1.16:.69})">
          <use class="impact" href="#flurry-hit"/>
          <g class="shock" stroke="#fff7b4" stroke-width="3">
            <ellipse rx="29" ry="52" stroke-dasharray="56 7 8 13"/>
            <ellipse rx="25" ry="46" stroke-width="1" stroke-dasharray="35 31"/>
          </g>
          <path class="sparks" fill="#ffc548" d="M21-34L54-59 32-32ZM39-15L78-21 42-9ZM42 11L75 26 40 17ZM20 32L41 64 26 49ZM-10 34L-6 62-16 48ZM-17-36L-31-68-25-41Z"/>
        </g>
        <g class="punch">
          <path class="streak" stroke="#fff1bf" stroke-width="1.8" pathLength="1" stroke-dasharray=".12 .06 .24 .08"/>
          <path class="skin" stroke="#852e21" stroke-width="1.4" fill="#f58a54"/>
          <path class="shade" fill="#bc4028"/>
          <path class="light" stroke="#ffda9c" stroke-width="${heavy?3.7:2.6}"/>
          <use class="fist" href="#flurry-fist"/>
        </g>`);
      const arm=svg.lastElementChild;
      punchFlash(arm.previousElementSibling,at,heavy);
      const mirror=(i%2===0)!==(x<0) ? -1 : 1;
      return elasticArm(arm,distance,rise,heavy,mirror,at);
    });
    pulse(target,'#ffb14e9c',400);
    // 与其他牌桌动画共用变速和取消机制。逐帧更新曲线，避免依赖 SVG d 的 CSS 插值。
    const clock=animate(el,[{opacity:1,offset:.92},{opacity:0}],776);
    clock.onfinish=()=>el.remove();
    function frame() {
      if (!el.isConnected || clock.playState==='idle') return;
      const t=clock.currentTime;
      for (const paint of draw) paint(t);
      if (t<776) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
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

  function shuffleLifeCards(face) {
    const pile = document.querySelector('#draw .back');
    if (!pile) return;
    const deck = point(pile);
    const {space} = tableSpace();
    const w = Math.max(deck.w * 1.18, Math.min(72, space * 0.42));
    const h = w / 0.71;
    const fit = deck.w / w;
    const lift = Math.max(44, deck.h * 0.72);
    // 展开时以桌面中线为轴，预留外侧两张牌旋转 24° 后的半宽。
    const angle = Math.PI * 24 / 180;
    const half = (w * Math.cos(angle) + h * Math.sin(angle)) / 2;
    const spread = Math.min(layout().width / 2 - half - 8, Math.max(76, w * 1.65));
    const cutX = Math.max(deck.w * 0.78, w * 0.62);
    const prints = [['♠','4'],['♥','4'],['♣','6'],['♦','6'],['♠','10'],['♥','10']];

    prints.forEach(([suit,rank], i) => {
      const tile = place('flying-card life-shuffle', deck);
      tile.style.width = w + 'px';
      tile.style.height = h + 'px';
      const back = pile.cloneNode(true);
      tile.innerHTML = face({ id: -1 - i, name: '生命归还', suit, rank, pack: '专属' });
      const front = tile.firstElementChild;
      tile.append(back);

      // 1) Fan out above the draw pile face-up
      const t = (i - 2.5) / 2.5;
      const fx = layout().width / 2 - deck.x + t * spread;
      const fy = -lift + Math.abs(t) * Math.abs(t) * 16;
      const frot = t * 24;

      // 2) Split into left/right halves like a real riffle shuffle
      const right = i >= 3;
      const rankInHalf = right ? i - 3 : i;
      const sx = (right ? 1 : -1) * cutX;
      const sy = -10 - rankInHalf * 4;
      const srot = (right ? 1 : -1) * (10 + rankInHalf * 2);

      // Interleave order: L0, R0, L1, R1, L2, R2
      const interleaveIdx = rankInHalf * 2 + (right ? 1 : 0);
      tile.style.zIndex = String(10 + interleaveIdx);

      // Flip face-up -> face-down as the cards gather into the two shuffle halves
      const flipDelay = 420 + i * 24;
      animate(front, [
        { transform: 'rotateY(0deg)' },
        { transform: 'rotateY(180deg)' }
      ], 280, flipDelay);
      animate(back, [
        { transform: 'rotateY(-180deg)' },
        { transform: 'rotateY(0deg)' }
      ], 280, flipDelay);

      const enterOffset = 0.72 + interleaveIdx * 0.035;
      const endOffset = Math.min(0.98, enterOffset + 0.14);
      animate(tile, [
        { transform: `translate(0,0) rotate(0deg) scale(${fit * 0.85})`, opacity: 0 },
        { transform: `translate(${fx}px,${fy}px) rotate(${frot}deg) scale(1)`, opacity: 1, offset: 0.2, easing: 'ease-out' },
        { transform: `translate(${fx}px,${fy}px) rotate(${frot}deg) scale(1)`, opacity: 1, offset: 0.42 },
        { transform: `translate(${sx}px,${sy}px) rotate(${srot}deg) scale(${fit * 1.04})`, opacity: 1, offset: 0.64, easing: 'ease-in-out' },
        { transform: `translate(${sx}px,${sy}px) rotate(${srot}deg) scale(${fit * 1.04})`, opacity: 1, offset: enterOffset },
        { transform: `translate(0,${-rankInHalf * 1.5}px) rotate(0deg) scale(${fit})`, opacity: 1, offset: endOffset, easing: 'ease-in' },
        { transform: `translate(0,0) rotate(0deg) scale(${fit})`, opacity: 0 }
      ], 1320).onfinish = () => tile.remove();
    });

    // Deck riffle-cut bounce on top of the real draw pile as cards finish interleaving
    for (let k = 0; k < 2; k++) {
      const cut = place('flying-card life-shuffle-cut', deck);
      cut.style.width = deck.w + 'px';
      cut.style.height = deck.h + 'px';
      cut.append(pile.cloneNode(true));
      const dir = k === 0 ? -1 : 1;
      animate(cut, [
        { transform: 'translate(0,0) rotate(0deg)', opacity: 0 },
        { transform: `translate(${dir * deck.w * 0.46}px,-4px) rotate(${dir * 7}deg)`, opacity: 0.95, offset: 0.35, easing: 'ease-out' },
        { transform: 'translate(0,0) rotate(0deg)', opacity: 0.95, offset: 0.75, easing: 'ease-in' },
        { transform: 'translate(0,0) rotate(0deg)', opacity: 0 }
      ], 340, 1020 + k * 70).onfinish = () => cut.remove();
    }

    const ring = place('life-shuffle-ring', deck);
    ring.style.width = deck.w * 1.8 + 'px';
    animate(ring, [
      { transform: 'scale(.55)', opacity: 0 },
      { transform: 'scale(1.05)', opacity: 0.9, offset: 0.4 },
      { transform: 'scale(1.45)', opacity: 0 }
    ], 480, 1060).onfinish = () => ring.remove();
  }

  // 两束发丝从两侧卷入，随后收向用牌角色。
  function lifeLocks(id) {
    const {middle,space}=tableSpace();
    const target=point(seat(id));
    const el=place('life-locks',middle);
    const width=Math.min(layout().width*.94,Math.max(260,space*2),520);
    el.style.width=width+'px';
    const trails=[
      'M6 112C78 109 38 6 122 24S338 158 411 91C436 68 414 45 399 60C386 75 406 82 409 71',
      'M18 126C101 118 62 16 136 35S344 178 446 85',
      'M35 138C93 117 80 40 141 47S365 184 469 99'
    ];
    const locks=trails.map((d,i)=>`<g transform="translate(${i*3} 0)">
      ${[[14,'#750e46'],[11,'url(#lock-silk)'],[2,'#fff0ce']].map(([w,c])=>
        `<path d="${d}" pathLength="1" stroke="${c}" stroke-width="${w}" ${w===2?'transform="translate(0 -3)"':''}/>`).join('')}
    </g>`).join('');
    el.innerHTML=`<svg viewBox="0 0 480 200">
      <defs><linearGradient id="lock-silk">
        <stop stop-color="#ab1150"/><stop offset=".17" stop-color="#ffa4bc"/>
        <stop offset=".47" stop-color="#e53479"/><stop offset=".8" stop-color="#ff9db2"/><stop offset="1" stop-color="#c02b74"/>
      </linearGradient></defs>
      <g fill="none" stroke-linecap="round">${locks}<g transform="rotate(180 240 100)">${locks}</g></g>
      <g class="lock-script">
        <path fill="#350b25" d="M87 97L161 63L144 74L375 56L355 70L418 77L378 90L400 95L304 132L327 121L86 147L121 130L60 127L109 106Z"/>
        <path fill="#ffdfa2" d="M100 149L320 120L285 128ZM143 72L370 48L310 58Z"/>
        <text x="240" y="121" text-anchor="middle" fill="#fff4da">生命归还</text>
      </g>
    </svg>`;
    for (const [i,path] of el.querySelectorAll('path[pathLength]').entries()) {
      animate(path,[{strokeDashoffset:1},{strokeDashoffset:0,offset:.48,easing:'ease-in'},
        {strokeDashoffset:0,offset:.73},{strokeDashoffset:-1}],670,Math.floor(i%9/3)*34);
    }
    animate(el.querySelector('.lock-script'),[
      {transform:'scaleX(.1)',opacity:0},{transform:'scaleX(1.04)',opacity:1,offset:.75},{transform:'none'}
    ],195,80);
    glints(el,[[110,81,1.4],[364,65,1.6],[297,133,1.1],[132,140,1]],255);
    animate(el,[{opacity:0},{opacity:1,offset:.14},{transform:'none',opacity:1,offset:.73,easing:'ease-in'},
      {transform:`translate(${target.x-middle.x}px,${target.y-middle.y}px) scale(.12)`,opacity:0}
    ],780).onfinish=()=>el.remove();
    pulse(id,'#ff88b9',415);
  }

  function gainCard(id,card,face,{fromDiscard,label}) {
    const poison=label!=='逃亡得牌';
    const from=point(document.querySelector(fromDiscard ? '#discard > :first-child' : '#draw .back'));
    const landing=id===0 ? handArrivals(1)[0] : null;
    const to=point(landing || seat(id));
    if (landing) landing.classList.add('dealing');
    const tile=place('flying-card '+(poison?'venom-card':'escape-card'),from);
    tile.style.width=Math.min(74,to.w*.77)+'px';
    tile.innerHTML=face(card);
    const dx=to.x-from.x,dy=to.y-from.y;
    const arc=`translate(${dx*.48}px,${dy*.48-38}px) rotate(-9deg)`;
    animate(tile,[
      {opacity:0,transform:'rotate(19deg) scale(.35)',easing:'ease-out'},
      {opacity:1,transform:arc,offset:.37},{transform:arc,offset:.6,easing:'ease-in'},
      {transform:`translate(${dx}px,${dy}px) rotate(8deg) scale(.44)`,opacity:0}
    ],580).onfinish=()=>{
      if (landing) landing.classList.remove('dealing');
      tile.remove();
    };
    pulse(id,poison?'#db82ff':'#ff9ac7',325);
  }

  // 每个扇面绕同一颗扇钉打开。后续奖励只收金，不重播整把扇子。
  function charityFan(id,{ownerName,followUp,reward}) {
    const {middle,space}=tableSpace();
    const to=point(seat(id));
    const width=Math.min(layout().width*.74,Math.max(184,space*1.2),358);
    const pin={x:middle.x,y:middle.y+width*.19};
    if (!followUp) {
      const el=place('charity-fan',middle);
      el.style.width=width+'px';
      const folds=Array.from({length:12},(_,i)=>`<g class="fold">
        <path fill="url(#fan-red)" stroke="#94212a" d="M0 -165L35 -161L13 -62L0 -63Z"/>
        <path fill="#ffb757" opacity=".35" d="M0 -165L17 -163L7 -63L0 -63Z"/>
        <path fill="#ffe5a1" d="M0 -166L35 -162L33 -155L0 -159ZM0 -150L32 -147L31 -145L0 -148ZM0 -75L16 -73L13 -62L0 -63Z"/>
        <path d="M0 -85Q10 -106 19 -83M0 -90Q10 -111 20 -88" stroke="#ffcb65" fill="none" stroke-width="2"/>
        <path d="M0 4L-3 -68L0 -165L3 -68L4 4Z" fill="#efb457" stroke="#713013" stroke-width=".85"/>
        <circle cx="13" cy="-126" r="3" fill="#fff2a9"/>
      </g>`).join('');
      el.innerHTML=`<svg viewBox="0 0 360 230">
        <defs><linearGradient id="fan-red" x2="0" y2="1">
          <stop stop-color="#a31028"/><stop offset=".45" stop-color="#fa3841"/><stop offset="1" stop-color="#8d091e"/>
        </linearGradient></defs>
        <g transform="translate(180 184)">${folds}
          <circle r="11" fill="#ffe9a3" stroke="#793415" stroke-width="3"/>
          <circle r="5" fill="#c62b29"/>
        </g>
        <text x="180" y="117" text-anchor="middle">筹款</text>
      </svg><span></span>`;
      el.querySelector('span').textContent=ownerName;
      for (const [i,fold] of el.querySelectorAll('.fold').entries()) {
        const angle=i*12-72;
        animate(fold,[{transform:'rotate(-6deg)'},{transform:`rotate(${angle*1.04}deg)`,offset:.4},
          {transform:`rotate(${angle}deg)`,offset:.52},{transform:`rotate(${angle}deg)`,offset:.79},
          {transform:'rotate(-6deg)'}],765);
      }
      for (const part of el.querySelectorAll('text,span')) {
        animate(part,[{opacity:0},{opacity:1,offset:.18},{opacity:1,offset:.8},{opacity:0}],510,155);
      }
      glints(el,[[46,98,1.6],[159,29,1.5],[289,68,2],[181,183,1.5]],210);
      animate(el,[{opacity:0,transform:'translateY(25%) scale(.55)'},{opacity:1,transform:'none',offset:.24},
        {opacity:1,offset:.8},{opacity:0,transform:'translateY(9%) scale(.85)'}],780).onfinish=()=>el.remove();
    }
    const end=reward ? to : pin;
    const n=followUp ? 5 : 9;
    for(let i=0;i<n;i++) {
      const side=i-(n-1)/2;
      const coin=place('fan-coin',pin);
      coin.style.width=width*(i%2 ? .072 : .089)+'px';
      const x=side*width*.133, y=-width*(.65-.021*side*side);
      animate(coin,[
        {transform:'scale(.3)',opacity:0,easing:'ease-out'},
        {transform:`translate(${x}px,${y}px) rotate(${side*28}deg) rotateY(180deg)`,opacity:1,offset:.42,easing:'ease-in'},
        {transform:`translate(${end.x-pin.x}px,${end.y-pin.y}px) rotate(${side*60}deg) rotateY(360deg) scale(.4)`,opacity:0}
      ],490,(followUp ? 0 : 130)+i*20).onfinish=()=>coin.remove();
    }
    pulse(id,'#ffcf5b',followUp ? 305 : 420);
  }

  // 花沿藤蔓扑向阵亡座位，咬合后缩回。光球沿同一条曲线逆向流动。
  function devourFlower(from,to) {
    const el=place('devour-flower',from);
    const width=Math.min(188,Math.max(84,from.w*1.55),layout().width*.34);
    el.style.width=width+'px';
    const dx=to.x-from.x,dy=to.y-from.y;
    const inset=Math.max(width/2+4-from.x,Math.min(layout().width-width/2-4-from.x,0));
    const petal=`<path d="M0 -35Q-41 -55 -29 -86L-18 -80L-13 -97L-3 -89L7 -99L13 -83L27 -88Q37 -57 0 -35Z" fill="url(#lily-blood)" stroke="#ff91a9" stroke-width="1.6"/>
      <path d="M0 -42Q-4 -66 -22 -78Q-8 -74 0 -59L6 -91L6 -64L21 -79Q11 -57 0 -42Z" fill="#ffd3ad" opacity=".57"/>`;
    const wreath=(n,shape)=>Array.from({length:n},(_,i)=>`<g transform="rotate(${360*i/n})">${shape}</g>`).join('');
    el.innerHTML=`<svg viewBox="-106 -106 212 212">
      <defs>
        <radialGradient id="lily-blood" cy="96%" r="98%">
          <stop stop-color="#310821"/><stop offset=".48" stop-color="#a10748"/>
          <stop offset=".9" stop-color="#fb3264"/><stop offset="1" stop-color="#ffb090"/>
        </radialGradient>
      </defs>
      <g class="corolla">${wreath(10,petal)}</g>
      <g transform="rotate(18) scale(.79)">${wreath(10,petal)}</g>
      <circle r="53" fill="#230518" stroke="#ff7b86" stroke-width="4"/>
      <circle r="44" fill="#100213" stroke="#780838" stroke-width="9"/>
      <g class="pupil"><ellipse rx="20" ry="17" fill="#ffb32e"/>
        <ellipse rx="13" ry="15" fill="#fff59e"/><path d="M0 -15Q10 0 0 15Q-10 0 0 -15" fill="#3c0716"/>
        <circle cx="-6" cy="-7" r="4" fill="white"/></g>
      ${wreath(12,'<path class="tooth" d="M-9 -51Q-10 -31 6 -21Q1 -34 10 -50Q3 -54 -9 -51" fill="#fff5d4" stroke="#620d2c" stroke-width="1.8"/>')}
    </svg>`;
    const travel=`translate(${dx}px,${dy}px)`;
    const bite=`translateX(${inset}px)`;
    animate(el,[
      {opacity:0,transform:travel+' scale(.1) rotate(-130deg)',easing:'ease-out'},
      {opacity:1,transform:bite+' scale(.65) rotate(-36deg)',offset:.23},
      {transform:bite+' scale(1.02) rotate(7deg)',offset:.36},
      {transform:bite+' scale(.79) rotate(18deg)',offset:.48},
      {transform:bite+' scale(.93) rotate(22deg)',offset:.56,easing:'ease-in'},
      {opacity:1,transform:travel+' scale(.34) rotate(115deg)',offset:.92},
      {opacity:0,transform:travel+' scale(0) rotate(140deg)'}
    ],980).onfinish=()=>el.remove();
    animate(el.querySelector('.corolla'),[{transform:'rotate(-55deg)'},{transform:'rotate(56deg)'}],940);
    animate(el.querySelector('.pupil'),[{transform:'scale(.2)'},{transform:'scale(1.2)',offset:.55},
      {transform:'scale(.04)',offset:.77},{transform:'scale(.66)'}],500,100);
    for (const tooth of el.querySelectorAll('.tooth')) {
      animate(tooth,[{transform:'scaleY(.3)'},{transform:'scaleY(.62)',offset:.35,easing:'ease-in'},
        {transform:'scaleY(1.68)',offset:.61},{transform:'scaleY(1.2)'}],465,165);
    }
    glints(el,[[-47,-32,1.2],[42,36,1],[6,-45,1.1]],387);
  }

  function devourDrain(fromId, toId) {
    if (fromId == null || !seat(fromId) || !seat(toId)) return;
    const from = point(seat(fromId));
    const to = point(seat(toId));
    const dx = to.x - from.x, dy = to.y - from.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / len, ny = dx / len;
    const vineWrap = document.createElement('div');
    vineWrap.className = 'baron-vine';
    const curves = [-1, 0, 1].map(side => {
      const bend = side * Math.min(48, len * 0.18);
      const cx = (from.x + to.x) / 2 + nx * bend;
      const cy = (from.y + to.y) / 2 + ny * bend;
      return `M${to.x} ${to.y} Q${cx} ${cy} ${from.x} ${from.y}`;
    });
    vineWrap.innerHTML = `<svg>${curves.map((d,i)=>
      `<path d="${d}" pathLength="1" class="${i===1?'core':'strand'}"/>`
    ).join('')}</svg>`;
    layer.append(vineWrap);
    for (const [i,p] of vineWrap.querySelectorAll('path').entries()) {
      animate(p,[
        {strokeDashoffset:'1',opacity:0},
        {strokeDashoffset:'0',opacity:1,offset:.38},
        {strokeDashoffset:'0',opacity:.95,offset:.68},
        {strokeDashoffset:'1',opacity:0}
      ],875,i*35).onfinish = i===2 ? ()=>vineWrap.remove() : null;
    }
    for (let i=0;i<6;i++) {
      const orb = place('baron-orb', from);
      const spread = ((i%3)-1) * Math.min(34, len * 0.14);
      const mx = (from.x + to.x)/2 + nx * spread - from.x;
      const my = (from.y + to.y)/2 + ny * spread - from.y;
      orb.style.width = (8 + (i%2)*4) + 'px';
      animate(orb,[
        {transform:'translate(0,0) scale(.3)',opacity:0},
        {transform:`translate(${mx}px,${my}px) scale(1.15)`,opacity:1,offset:.48},
        {transform:`translate(${dx}px,${dy}px) scale(.4)`,opacity:0}
      ],490,370+i*40).onfinish = () => orb.remove();
    }
    devourFlower(from,to);
    pulse(fromId,'#9d1e57',190);
    pulse(toId,'#ff5c93',710);
  }

  // 只在实际扣血或回复时显示一次，避免将免疫、增伤或消耗标记误读为体力变化。
  function seatHealth(id,delta) {
    if (!delta) return;
    seatTag(id,delta>0?'heal':'hurt',(delta>0?'+':'−')+Math.abs(delta),155,true,590);
  }

  function seatTag(id, kind, text, delay = 60, rise = true, duration = 940) {
    const at = point(seat(id));
    const width = Math.min(164, at.w * 1.16);
    const tag = place('baron-tag ' + kind, { x: at.x, y: at.y + Math.min(at.h * .36, width * .44) });
    const health=kind==='heal' || kind==='hurt';
    tag.style.fontSize=(health?Math.max(18,Math.min(32,width*.23)):Math.max(11,Math.min(15,width*.135)))+'px';
    tag.textContent = text;
    fitLabel(tag, at.x, 1.04);
    animate(tag, rise ? [
      {transform:'translateY(1px) scale(.88)',opacity:0},
      {transform:'translateY(0) scale(1.04)',opacity:1,offset:.26,easing:'ease-out'},
      {transform:'translateY(-4px) scale(1)',opacity:1,offset:.76},
      {transform:'translateY(-14px) scale(.94)',opacity:0}
    ] : [
      {transform:'translateY(-6px) scale(.88)',opacity:0},
      {transform:'translateY(0) scale(1.04)',opacity:1,offset:.25},
      {transform:'translateY(4px) scale(1)',opacity:1,offset:.72},
      {transform:'translateY(16px) scale(.92)',opacity:0}
    ], duration, delay).onfinish = () => tag.remove();
  }

  function bloomRecreate(id, gained) {
    const node = seat(id);
    if (!node) return;
    const bloom = seatProp(id, 'baron-bloom', 1.18);
    const size = parseFloat(bloom.style.width);
    const center = { x: parseFloat(bloom.style.left), y: parseFloat(bloom.style.top) };
    const outer = Array.from({length:10},(_,i)=>`
      <path d="M50 8L56 22L63 17L60 40L50 50L40 40L37 17L44 22Z"
        transform="rotate(${i*36} 50 50)" fill="${i%2?'#d9326b':'#9c184c'}" stroke="#ffc4d9" stroke-width="1.4"/>`).join('');
    const inner = Array.from({length:6},(_,i)=>`
      <path d="M50 22L55 34L50 48L45 34Z"
        transform="rotate(${i*60+18} 50 50)" fill="#ff8db5" stroke="#fff0f6" stroke-width="1"/>`).join('');
    bloom.innerHTML = `<svg viewBox="0 0 100 100">
      <g class="outer">${outer}</g>
      <g class="inner">${inner}</g>
      <circle cx="50" cy="50" r="9" fill="#ffe68c" stroke="#610c2f" stroke-width="2.5"/>
    </svg>`;
    animate(bloom,[
      {transform:'scale(.18) rotate(-55deg)',opacity:0},
      {transform:'scale(1.04) rotate(8deg)',opacity:.95,offset:.38,easing:'ease-out'},
      {transform:'scale(1.12) rotate(18deg)',opacity:.88,offset:.72},
      {transform:'scale(1.24) rotate(28deg)',opacity:0}
    ],840).onfinish = () => bloom.remove();
    for (let i=0;i<6;i++) {
      const a = (i*60 + 20) * Math.PI / 180;
      const dist = size * 0.56;
      const petal = place('baron-petal', center);
      animate(petal,[
        {transform:'translate(0,0) rotate(0deg) scale(.4)',opacity:0},
        {transform:`translate(${Math.cos(a)*dist*.65}px,${Math.sin(a)*dist*.65}px) rotate(${i*50+90}deg) scale(1)`,opacity:.95,offset:.45},
        {transform:`translate(${Math.cos(a)*dist}px,${Math.sin(a)*dist+12}px) rotate(${i*50+180}deg) scale(.5)`,opacity:0}
      ],760,90+i*35).onfinish = () => petal.remove();
    }
    if (gained) seatTag(id,'gain','＋'+gained,80,true);
    pulse(id,'#ff7aa8',80);
  }

  function witherGluttony(id, lost) {
    const node = seat(id);
    if (!node) return;
    const ring = seatProp(id, 'baron-wither', 1.12);
    const size = parseFloat(ring.style.width);
    const center = { x: parseFloat(ring.style.left), y: parseFloat(ring.style.top) };
    animate(ring,[
      {transform:'scale(1.25)',opacity:0},
      {transform:'scale(.92)',opacity:.88,offset:.38},
      {transform:'scale(.45)',opacity:0}
    ],740).onfinish = () => ring.remove();
    for (let i=0;i<7;i++) {
      const petal = place('baron-petal dead', center);
      const sx = (i - 3) * (size * 0.13);
      const sy = -14 + (i % 3) * 7;
      animate(petal,[
        {transform:`translate(${sx}px,${sy}px) rotate(${i*25}deg) scale(1)`,opacity:0},
        {transform:`translate(${sx*1.12}px,${sy+8}px) rotate(${i*25+40}deg) scale(1)`,opacity:.95,offset:.22},
        {transform:`translate(${sx*1.28 + (i%2?8:-8)}px,${sy+48}px) rotate(${i*25+190}deg) scale(.45)`,opacity:0}
      ],820,i*40).onfinish = () => petal.remove();
    }
    if (lost) seatTag(id,'loss','−'+lost,50,false);
  }

  function tradeRing(id, amount) {
    const node = seat(id);
    if (!node) return;
    const seal = seatProp(id, 'baron-trade', 1.2);
    const thorns = Array.from({length:12},(_,i)=>`
      <polygon points="48,6 50,0 52,6" transform="rotate(${i*30} 50 50)" fill="#ff5e8a"/>`).join('');
    seal.innerHTML = `<svg viewBox="0 0 100 100">
      <circle class="outer" cx="50" cy="50" r="43" fill="none" stroke="#ff5e8a" stroke-width="2.6"/>
      <circle class="inner" cx="50" cy="50" r="35" fill="none" stroke="#ffd978" stroke-width="2" stroke-dasharray="5 5"/>
      ${thorns}
    </svg>`;
    animate(seal,[
      {transform:'scale(.55) rotate(-40deg)',opacity:0},
      {transform:'scale(1.04) rotate(10deg)',opacity:1,offset:.35,easing:'ease-out'},
      {transform:'scale(1.14) rotate(35deg)',opacity:0}
    ],760).onfinish = () => seal.remove();
    if (amount) seatTag(id,'trade','交易 +'+amount,40,true);
    pulse(id,'#e03e6f',50);
  }

  function obsessionPetals(id) {
    const pile = document.querySelector('#draw .back');
    const node = seat(id);
    if (!pile || !node) return;
    const from = point(pile);
    const landing=id===0 ? handArrivals(1)[0] : null;
    const to = landing ? point(landing) : point(node);
    const dx = to.x - from.x, dy = to.y - from.y;
    const length = Math.max(1,Math.hypot(dx,dy));
    for (let i=0;i<5;i++) {
      const petal = place('baron-petal ghost', from);
      // 沿飞牌的法线散开，上下座位也能看到两侧花瓣。
      const spread = (i - 2) * Math.min(21,length*.14) / length;
      animate(petal,[
        {transform:'translate(0,0) rotate(0deg) scale(.5)',opacity:0},
        {transform:`translate(${dx*.48 - dy*spread}px,${dy*.48 + dx*spread}px) rotate(${110+i*35}deg) scale(1.05)`,opacity:.95,offset:.48},
        {transform:`translate(${dx}px,${dy}px) rotate(${240+i*40}deg) scale(.4)`,opacity:0}
      ],430,10+i*29).onfinish = () => petal.remove();
    }
  }

  // 羽槛只表现用牌时的转化，真正横置后才在目标处落锁。
  function ironCage(id,conversion) {
    const el=seatProp(id,'iron-cage',1.25);
    const ribs=Array.from({length:7},(_,i)=>`<g transform="translate(${100+(i-3)*(conversion ? 6 : 26)} 0)">
      <g class="iron-rib">
        ${conversion ? `<path d="M0 6Q-30 55 -14 81L-3 91L-14 88Q-20 122 0 151Q18 126 14 103L5 105L15 95Q23 51 0 6Z" fill="url(#gunmetal)" stroke="#ff9abc" stroke-width="2"/>
        <path d="M0 28L0 170M0 89L10 66M0 117L-10 101" stroke="#ffd4ac" stroke-width="2"/>` : `
        <path d="M0 7L10 37L5 34V163L0 185L-5 163V34L-10 37Z" fill="url(#gunmetal)" stroke="#ffadca" stroke-width="1.6"/>
        <path d="M-3 40H4M-4 46H4M-3 154H3" stroke="#ffcf8f" stroke-width="4"/>`}
      </g></g>`).join('');
    el.innerHTML=`<svg viewBox="0 0 200 200">
      <defs><linearGradient id="gunmetal"><stop stop-color="#080e20"/><stop offset=".35" stop-color="#735073"/>
      <stop offset=".52" stop-color="#222435"/><stop offset="1" stop-color="#030a16"/></linearGradient></defs>
      ${ribs}
      ${conversion ? '' : `<g class="clasp">
        <path d="M10 78L192 121M8 121L190 78" stroke="#1f1024" stroke-width="16"/>
        <path d="M10 78L192 121M8 121L190 78" stroke="#ffc2d4" stroke-width="8" stroke-dasharray="13 4"/>
        <path d="M80 96V79A20 20 0 0 1 120 79V96" stroke="#ffdf9c" stroke-width="9" fill="none"/>
        <path d="M67 90H133V125L100 147L67 125Z" fill="#8a204d" stroke="#ffdeab" stroke-width="5"/>
        <path fill="#ffe9b5" d="M96 114A9 9 0 1 1 104 114L108 128H92Z"/>
      </g>`}</svg>`;
    for (const [i,rib] of el.querySelectorAll('.iron-rib').entries()) {
      const start=conversion ? 'translateY(65px) scale(.3)' : 'translateY(-125px)';
      const open=conversion ? `translateY(${Math.abs(i-3)*12}px) rotate(${(i-3)*9}deg)` : 'none';
      animate(rib,[{transform:start,opacity:0},{transform:open,opacity:1,offset:.4},
        {transform:open,opacity:1,offset:.72},{transform:'translateY(45px)',opacity:0}],610,Math.abs(i-3)*24);
    }
    if (!conversion) animate(el.querySelector('.clasp'),[{opacity:0,transform:'scale(1.65)'},{opacity:1,transform:'scale(.88)',offset:.3},
      {transform:'none',opacity:1,offset:.72},{opacity:0}],390,178);
    glints(el,[[74,90,1],[135,125,1.2],[43,45,.9]],260);
    animate(el,[{opacity:0},{opacity:1,offset:.16},{opacity:1,offset:.8},{opacity:0}],690).onfinish=()=>el.remove();
    if (conversion) seatTag(id,'iron',ZhuLu.cardName(conversion),135,true,600);
  }

  function blackLances(source,target) {
    const from=point(seat(source)), to=point(seat(target));
    const dx=to.x-from.x, dy=to.y-from.y;
    const length=Math.max(1,Math.hypot(dx,dy));
    const size=Math.min(length*.92,210);
    for (let i=-1;i<=1;i++) {
      const dart=place('black-lance',from);
      dart.style.width=size+'px';
      dart.style.rotate=Math.atan2(dy,dx)+'rad';
      dart.innerHTML=`<svg viewBox="0 0 260 40">
        <path d="M0 20L182 12L158 1L258 20L158 39L182 28Z" fill="#101123" stroke="#ffaacb" stroke-width="2"/>
        <path d="M8 20L189 16L175 8L252 20Z" fill="#b079ab"/>
        <path d="M145 12L137 27M155 12L147 27" stroke="#ffdc9e" stroke-width="5"/>
      </svg>`;
      const fly=(x,y,s)=>`translate(${x}px,${y*i}px) scaleX(${s})`;
      animate(dart,[{transform:fly(0,7,.1),opacity:0},{transform:fly(length*.55,22,.75),opacity:1,offset:.32},
        {transform:fly(length,9,1),opacity:1,offset:.54},{transform:fly(length,9,.1),opacity:0}],410,Math.abs(i)*64);
    }
    pulse(target,'#ff80b8',190);
  }

  // 消耗魄时复用牌桌的体力勾玉。回复聚向自己，流失只在受术者处碎裂。
  function soulMend(id) {
    const el=seatProp(id,'soul-mend',1.38);
    const wisps=[0,120,240].map(angle=>`<g transform="rotate(${angle} 100 100)">
      <path d="M13 108Q7 30 89 20Q56 27 54 41L72 34Q26 61 24 106Z" fill="#217e74"/>
      <path d="M19 107Q11 47 75 31Q28 52 27 106Z" fill="#a9ffdc"/>
      <path d="M8 102Q5 40 78 17" fill="none" stroke="#ffe5a0" stroke-width="2"/>
      <path d="M20 70C17 90 42 102 27 116C13 129 3 102 10 91Q11 100 15 99Q10 87 20 70Z"
        fill="#5decc4" stroke="#ffffcb" stroke-width="2"/>
      <ellipse cx="20" cy="106" rx="5" ry="8" fill="#ffffe6"/>
    </g>`).join('');
    el.innerHTML=`<svg viewBox="0 0 200 200" fill="none">
      <g class="halo" stroke="#ffdf92">
        <circle cx="100" cy="100" r="70" stroke-width="2"/>
        <circle cx="100" cy="100" r="64" stroke-dasharray="21 4 2 4" stroke-width="3"/>
        <circle cx="100" cy="100" r="58" fill="#083931" opacity=".82" stroke="#8afac9"/>
      </g>
      <g class="orbit">${wisps}</g>
      <use class="jade" href="#vitality" x="59" y="52" width="82" height="96"/>
    </svg>`;
    for (const node of el.querySelectorAll('.halo,.orbit,.jade')) node.style.transformOrigin='100px 100px';
    animate(el.querySelector('.orbit'),[
      {transform:'rotate(-160deg) scale(1.15)',opacity:0},
      {transform:'rotate(-55deg) scale(.95)',opacity:1,offset:.45,easing:'ease-in'},
      {transform:'rotate(135deg) scale(.18)',opacity:0}
    ],510);
    animate(el.querySelector('.halo'),[
      {transform:'scale(.3)',opacity:0},{transform:'scale(1.04)',opacity:1,offset:.42},
      {transform:'scale(1.12)',opacity:0}
    ],460,230);
    animate(el.querySelector('.jade'),[
      {transform:'translateY(35px) rotate(-40deg) scale(.15)',opacity:0},
      {transform:'translateY(-4px) rotate(6deg) scale(1.12)',opacity:1,offset:.4},
      {transform:'none',opacity:1,offset:.7},
      {transform:'translateY(-40px) scale(.54)',opacity:0}
    ],540,210).onfinish=()=>el.remove();
    glints(el,[[55,114,.9],[124,61,1.3],[150,97,.85],[86,42,1.1]],310);
    pulse(id,'#a2efbc',360);
  }

  function soulSever(id,target) {
    const el=seatProp(target,'soul-sever',1.42);
    const halves=['M0 0H200V43L0 157Z','M0 157L200 43V200H0Z'].map((d,i)=>`
      <clipPath id="soul-half-${i}"><path d="${d}"/></clipPath>
      <g class="fragment" clip-path="url(#soul-half-${i})">
        <use href="#vitality" x="56" y="49" width="88" height="102"/>
        <path d="M55 126L141 77" stroke="#fff9cc" stroke-width="5"/>
      </g>`).join('');
    const shards=Array.from({length:10},(_,i)=>`<g transform="rotate(${i*36+9} 100 100)">
      <path class="shard" d="M95 70L101 ${i%2 ? 46 : 57}L105 67L100 80Z" fill="${i%2 ? '#a9e8fc' : '#ffdf9c'}"/>
    </g>`).join('');
    el.innerHTML=`<svg viewBox="0 0 200 200" fill="none">
      ${halves}${shards}
      <g transform="rotate(-29 100 100)">
        <g class="blade">
          <path d="M-13 113L50 94L32 92Q118 72 211 98L138 105L167 108L45 112L64 106Z" fill="#211532"/>
          <path d="M-11 110Q91 70 215 97Q117 105 -11 110Z" fill="#ac9ef5"/>
          <path d="M-16 111Q96 84 222 96Q123 95 -16 111Z" fill="#ffffe4"/>
          <path d="M43 84L134 78L77 84ZM74 117L193 104L120 115Z" fill="#ffe7b6"/>
        </g>
      </g></svg>`;
    if (id!==target) radiate(point(seat(id)),target,'#d7bafc',0);
    for (const [i,half] of el.querySelectorAll('.fragment').entries()) {
      half.style.transformOrigin='100px 100px';
      const sign=i ? 1 : -1;
      animate(half,[{opacity:0,transform:'scale(.5)'},{opacity:1,transform:'none',offset:.19},
        {transform:'none',offset:.34,easing:'ease-out'},
        {transform:`translate(${sign*12}px,${sign*18}px) rotate(${sign*13}deg)`,opacity:1,offset:.57},
        {transform:`translate(${sign*26}px,${sign*40}px) rotate(${sign*32}deg)`,opacity:0}
      ],610,100);
    }
    const blade=el.querySelector('.blade');
    blade.style.transformOrigin='100px 100px';
    animate(blade,[{transform:'translateX(-75px) scaleX(.05)',opacity:0},
      {transform:'scaleX(1.04)',opacity:1,offset:.29},{opacity:1,offset:.53},
      {transform:'translateX(38px) scaleY(.02)',opacity:0}],300,221);
    for (const [i,shard] of el.querySelectorAll('.shard').entries()) {
      animate(shard,[{opacity:0},{opacity:1,offset:.2},
        {transform:`translateY(-${i%2 ? 58 : 46}px)`,opacity:0}],315,316+i*8);
    }
    glints(el,[[68,116,1.4],[134,78,1],[161,60,.8]],264);
    animate(el,[{opacity:1,offset:.93},{opacity:0}],740).onfinish=()=>el.remove();
    pulse(target,'#bea9ff',300);
  }

  // 取自灵魂之王立绘背后的魂影。两侧镜像，黄泉时再展开骨爪。
  function brookSpirit(arms=false) {
    const sides=[1,-1].map(side=>`<g transform="translate(${side===1?0:200} 0) scale(${side} 1)">
      <path d="M101 96C52 94 83 68 55 64Q75 79 56 83C39 83 51 57 32 62C50 70 20 88 53 94Q34 96 29 87Q26 107 58 105C87 103 69 136 102 155Z"
        fill="#96dfbd" fill-opacity=".88"/>
      <path d="M100 114C68 84 52 110 39 74C38 103 69 89 66 104Q85 103 100 139Z" fill="#e3ffcf"/>
      ${arms ? `<g class="claw" fill="#a1dcbc" stroke="#e0ffcf" stroke-width="2" stroke-linejoin="round">
        <path d="M88 98Q75 76 46 108L30 71L19 75Q33 97 38 123Q42 129 52 119Q70 99 87 110"/>
        <path d="M25 76Q20 65 9 71L6 78Q-1 69 8 64L15 62Q10 55 3 57Q0 47 9 44L8 51L19 54L11 35Q12 22 25 23L17 33L26 49L28 33Q34 22 43 34L34 35L33 53Q41 62 46 44Q56 58 40 63L31 76Z"/>
        <path d="M12 54Q23 54 27 68Q28 59 40 58L27 73ZM30 81L45 116L72 99L43 122Z" fill="#eeffdc" stroke="none"/>
      </g>` : ''}
      <path d="M101 6L88 28L78 13L77 36L58 22L68 48L46 39L66 66L54 65Q78 78 85 102L101 119"
        fill="#9dd8b7" stroke="#ecffd5" stroke-width="3"/>
      <path d="M100 18L87 42L83 29L80 51L69 36L77 60L60 51L85 81L100 70Z" fill="#c7efc7"/>
    </g>`).join('');
    const teeth=Array.from({length:6},(_,i)=>`<path d="M${85+i*5} 72v-5q2.5-6 5 0v5Z M${85+i*5} 103v-5q2.5-5 5 0v5Z"
      fill="#f6ffe0" stroke="#89b69e" stroke-width=".8"/>`).join('');
    return `<g style="filter:drop-shadow(0 0 5px #81ffc0)">
      ${sides}
      <path d="M77 53Q80 32 100 32Q120 32 123 53L121 59Q132 65 119 68L115 106Q100 116 85 106L81 68Q68 65 79 59Z"
        fill="#e1f9d7" stroke="#89bfaa" stroke-width="2"/>
      <path d="M97 54Q78 37 82 54Q86 66 97 54M103 54Q122 37 118 54Q114 66 103 54M96 63L100 56L104 63L100 61Z
        M84 69Q100 57 116 69L112 102Q100 108 88 102Z" fill="#173e44"/>
      <path d="M93 99Q92 73 100 86Q108 73 107 99Z" fill="#89aab2"/>
      ${teeth}
    </g>`;
  }

  function soulRise(id) {
    const el=seatProp(id,'soul-rise',1.52);
    el.innerHTML=`<svg viewBox="0 0 200 200" fill="none">
      <g class="seal" stroke="#ffe4a0" stroke-width="2">
        <ellipse cx="100" cy="159" rx="94" ry="25" fill="#083931" fill-opacity=".85"/>
        <ellipse cx="100" cy="159" rx="84" ry="20" stroke-dasharray="16 4 2 4"/>
        <ellipse cx="100" cy="159" rx="68" ry="12" stroke="#9cffdb" stroke-width="4"/>
      </g>
      <g class="spirit">${brookSpirit(true)}</g>
      <g class="heart">
        <circle cx="100" cy="138" r="27" fill="#093c37" stroke="url(#fx-gold)" stroke-width="4"/>
        <use href="#vitality" x="81" y="116" width="38" height="44"/>
      </g></svg>`;
    const seal=el.querySelector('.seal'),spirit=el.querySelector('.spirit'),heart=el.querySelector('.heart');
    seal.style.transformOrigin=spirit.style.transformOrigin='100px 159px';
    heart.style.transformOrigin='100px 138px';
    animate(seal,[{transform:'scale(.1)',opacity:0},{transform:'none',opacity:1,offset:.28},
      {transform:'scale(1.06)',opacity:0}],780).onfinish=()=>el.remove();
    animate(spirit,[{transform:'scale(.25,.06)',opacity:0},
      {transform:'scale(1.03)',opacity:1,offset:.4},{transform:'none',opacity:1,offset:.74},
      {transform:'translateY(-25px)',opacity:0}],720,60);
    for (const claw of el.querySelectorAll('.claw')) {
      claw.style.transformOrigin='80px 100px';
      animate(claw,[{transform:'rotate(-58deg)',opacity:0},{transform:'rotate(5deg)',opacity:1,offset:.78},
        {transform:'none'}],325,110);
    }
    animate(heart,[{transform:'translateY(24px) scale(.1)',opacity:0},
      {transform:'scale(1.14)',opacity:1,offset:.35},{transform:'none',opacity:1,offset:.72},
      {transform:'translateY(-12px) scale(.6)',opacity:0}],500,280);
    glints(el,[[28,53,1],[100,121,1.2],[171,49,1],[127,135,.8]],330);
    pulse(id,'#c8ffcb',420);
    seatHealth(id,1);
  }

  function soulAstral(id,cue) {
    const el=seatProp(id,'soul-astral',1.24);
    const inward=cue.delta<0;
    el.innerHTML=`<svg viewBox="0 0 200 200" fill="none">
      <g class="seal" stroke="#ffdf92" stroke-width="3">
        <ellipse cx="100" cy="151" rx="76" ry="24" fill="#093b37" fill-opacity=".9"/>
        <ellipse cx="100" cy="151" rx="65" ry="18" stroke-dasharray="16 5 2 5"/>
        <path d="M49 151L100 139L151 151L100 163Z" fill="url(#fx-jade)" stroke-width="2"/>
      </g>
      <g class="trail">
        <path d="M100 152C31 117 159 119 100 67Q145 95 112 122Q87 138 100 152Z" fill="#86ffda"/>
        <path d="M94 155C9 107 150 114 97 73" stroke="#ffdf92" stroke-width="2"/>
      </g>
      <g class="spirit"><g transform="translate(0 27)">${brookSpirit()}</g></g></svg>`;
    const seal=el.querySelector('.seal'),trail=el.querySelector('.trail'),spirit=el.querySelector('.spirit');
    seal.style.transformOrigin=trail.style.transformOrigin='100px 151px';
    spirit.style.transformOrigin='100px 100px';
    animate(seal,[{transform:'scale(.25)',opacity:0},{transform:'none',opacity:1,offset:.22},
      {transform:'none',opacity:1,offset:.73},{transform:'scale(1.14)',opacity:0}],630).onfinish=()=>el.remove();
    const path=cue.delta ? ['translateY(51px) scale(.12)','translate(-16px,24px) scale(.52)',
      'translate(9px,-12px) scale(.86)','translateY(-32px) scale(.92)'] :
      ['translateY(48px) scale(.2)','translateY(16px) scale(.72)','translateY(1px) scale(.88)'];
    if (inward) path.reverse();
    animate(spirit,[{transform:path[0],opacity:0},...path.map(transform=>({transform,opacity:1})),
      {transform:path.at(-1),opacity:0}],590);
    const ribbon=[{transform:'scaleY(.05)',opacity:0},{transform:'scaleY(.8)',opacity:1},
      {transform:'none',opacity:1},{transform:'none',opacity:0}];
    if (cue.delta) animate(trail,inward?ribbon.reverse():ribbon,420,90);
    else trail.remove();
    glints(el,inward?[[62,151,.8],[100,148,1.3],[141,151,.8]]:[[64,86,.8],[131,53,1],[96,40,.7]],inward?317:208);
    pulse(id,'#89efce',inward?425:180);
  }

  function soulKing(id,cue) {
    if (cue.skill==='黄泉') return soulRise(id);
    if (cue.skill==='出窍' || cue.label==='出窍') return soulAstral(id,cue);
    if ('drain' in cue) return cue.drain==null ? soulMend(id) : soulSever(id,cue.drain);
    const color='#ff496c';
    const el=seatProp(id,'soul-king',1);
    el.style.color=color;
    el.innerHTML=`<svg viewBox="0 0 200 200">
      <g class="wisp">
        <path d="M98 181C7 161 73 91 45 65Q78 69 73 100C115 67 67 46 124 9C106 65 165 67 141 116Q163 111 166 81C185 133 149 179 98 181Z"
          fill="currentColor" opacity=".83" stroke="#e6fff5" stroke-width="3"/>
        <path d="M104 170Q43 150 89 96Q90 111 104 114Q124 90 114 66Q171 137 104 170" fill="#ebffde"/>
        <path d="M102 149C94 140 56 111 85 102Q96 99 102 111Q113 91 129 107Q139 121 102 149Z" fill="currentColor"/>
      </g></svg>`;
    const inward=cue.delta<0;
    const start=inward ? -24 : 24;
    animate(el.querySelector('.wisp'),[{transform:`translateY(${start}px) scale(.34) rotate(-17deg)`,opacity:0},
      {transform:'scale(1.06) rotate(5deg)',opacity:1,offset:.36},{transform:'none',opacity:1,offset:.67},
      {transform:`translateY(${-start}px) scale(${inward ? .18 : .86})`,opacity:0}],720);
    glints(el,[[42,114,1],[139,45,1.2],[125,144,.85]],185);
    animate(el,[{opacity:1,offset:.92},{opacity:0}],735).onfinish=()=>el.remove();
    pulse(id,color,210);
  }


  // 座位插画只演动作。体力数值和会影响后续选择的结果由结算处单独显示。
  function seatArt(id,kind,body,scale=1.25,delay=0) {
    const el=seatProp(id,'seat-art '+kind,scale);
    el.innerHTML=`<svg viewBox="0 0 200 200" fill="none" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
    animate(el,[{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.77},{opacity:0}],770,delay).onfinish=()=>el.remove();
    return el;
  }

  // 中指的针尖对准目标牌心。手套保持原比例，尾迹随两席间距变化。
  function injectHormone(start,end,color) {
    const x=end.x-start.x, y=end.y-start.y, distance=Math.hypot(x,y);
    const width=Math.min(distance*.95,260,end.w*2.25);
    const shot=place('hormone-shot',{x:start.x,y:start.y-width*.12});
    shot.style.width=distance+'px';
    shot.style.height=width*.24+'px';
    shot.style.rotate=Math.atan2(y,x)+'rad';
    shot.innerHTML=`<svg class="hormone-trail" viewBox="0 0 500 80" preserveAspectRatio="none">
      <path d="M0 30L364 20L475 40L319 65Z" fill="#9f166f" opacity=".67"/>
      <path d="M0 11L405 27L161 25Z M18 70L129 55L417 44Z" fill="#ffb5e3"/>
      <path d="M0 40L354 30L494 40L360 50Z" fill="${color}"/>
      <path d="M80 40L380 36L500 40L380 44Z" fill="#fffcec"/>
    </svg><svg class="hormone-claw" style="width:${width}px" viewBox="0 0 320 174">
      <g transform="translate(0 87) scale(1 ${x<0?-1:1}) translate(0 -87)">
        <use href="#hormone-glove"/>
        <g class="dose">
          <path d="M-64 1Q-24-7-4-5L0 5Z" fill="${color}"/>
          <circle r="10" fill="${color}" stroke="#fff7cd" stroke-width="3"/>
        </g>
        <use class="glint" x="313" y="86" href="#fx-gleam"/>
      </g>
    </svg>`;
    const pose=(reach,angle,size)=>`translateX(${(reach-1)*distance}px) rotate(${angle}deg) scale(${size})`;
    animate(shot.querySelector('.hormone-claw'),[
      {opacity:0,transform:pose(.09,21,.26),easing:'ease-out'},
      {opacity:1,transform:pose(.23,9,.68),offset:.2,easing:'ease-in'},
      {opacity:1,transform:pose(1,0,1),offset:.54},
      {opacity:1,transform:pose(.984,0,.97),offset:.69,easing:'ease-in'},
      {opacity:0,transform:pose(.47,-14,.44)}
    ],510);
    animate(shot.querySelector('.dose'),[
      {opacity:0,transform:'translate(58px,91px) rotate(-20deg)'},
      {opacity:1,transform:'translate(209px,44px) rotate(20deg)',offset:.56},
      {opacity:1,transform:'translate(317px,87px) rotate(20deg)',offset:.9},
      {opacity:0,transform:'translate(317px,87px) scale(.3)'}
    ],184,154);
    animate(shot.querySelector('.glint'),[{opacity:0},{opacity:1},{opacity:0}],228,177);
    animate(shot.firstElementChild,[{opacity:0,transform:'scaleX(.05)',easing:'ease-in'},
      {opacity:1,transform:'scaleX(.93)',offset:.56},{opacity:0,transform:'scaleX(1)'}],350,73);
    animate(shot,[{opacity:1,offset:.94},{opacity:0}],515).onfinish=()=>shot.remove();
  }

  const hormoneColors={男:'#59dfff',女:'#ff619e',人妖:'#cb8eff'};
  function hormoneFace(gender,portrait) {
    const color=hormoneColors[gender];
    const symbol=gender==='男'?'male':gender==='女'?'female':'combined-gender';
    return `<svg class="hormone-face" viewBox="0 0 200 200">
      ${portrait?`<rect x="34" y="14" width="132" height="172" rx="10" fill="#270e30" stroke="url(#fx-gold)" stroke-width="5"/>
        <image x="40" y="20" width="120" height="160" preserveAspectRatio="xMidYMid slice"/>
        <path d="M35 45V15H65M135 15H165V45M35 155V185H65M135 185H165V155" fill="none" stroke="${color}" stroke-width="4"/>`:''}
      <g transform="${portrait?'translate(150 150) scale(.62)':'translate(100 100)'}">
        <circle r="57" fill="#1e0b31" stroke="url(#fx-gold)" stroke-width="6"/>
        <circle r="51" fill="${gender==='人妖'?'#fff2d8':color}" fill-opacity="${gender==='人妖'?1:.25}" stroke="${color}" stroke-width="3"/>
        <use href="#${symbol}" x="-45" y="-45" width="90" height="90" stroke="#fffbea" stroke-width="2.8"/>
        <use href="#${symbol}" x="-45" y="-45" width="90" height="90" stroke="${color}" stroke-width="1.6"/>
        <path d="M-30-75L-11-63L0-83L11-63L30-75L21-48H-21Z" fill="url(#fx-gold)" stroke="#ffe2a0" stroke-width="2"/>
        <path d="M0-53C-24-70-3-72 0-64C3-72 24-70 0-53Z" fill="#b41548"/>
      </g>
    </svg>`;
  }

  // 有专属形态的角色翻出前后立绘，其他角色只翻转徽章，保留原动图。
  function hormoneChange(focus,{injector,before,gender},portraitSrc) {
    const id=focus.id, self=injector===id, color=hormoneColors[gender];
    const portrait=focus.portrait && HeroProfiles.portraitFor({...focus,gender:before})!==HeroProfiles.portraitFor(focus);
    const female=gender==='女', direction=female?-1:1;
    if (!self) {
      injectHormone(point(seat(injector)),point(seat(id)),color);
      pulse(injector,'#ff77c3',0);
    }
    const stage=seatProp(id,'hormone-flip',portrait?1.64:1.32);
    const streams=Array.from({length:6},(_,i)=>`<g transform="rotate(${i*60} 100 100)">
      ${female?`<path d="M100 35C65 11 95 1 100 15C105 1 135 11 100 35Z" fill="url(#abyss-ruby)" stroke="#fff7d1" stroke-width="2"/>`
        :`<path d="M88 37L100 1L112 37L100 28Z" fill="${color}" stroke="#fffbe6" stroke-width="2"/>`}
      <path d="M119 14Q155 21 174 57Q158 35 119 28Z" fill="${color}"/></g>`).join('');
    stage.innerHTML=`<svg viewBox="0 0 200 200"><g class="orbit">${streams}</g></svg>
      ${hormoneFace(before,portrait)}${hormoneFace(gender,portrait)}
      <svg class="impact" viewBox="0 0 200 200">
        <circle cx="100" cy="100" r="65" stroke="#ffecaf" stroke-width="3"/>
        <path d="M100 0L112 82L165 35L120 88L200 100L119 111L165 165L112 119L100 200L89 119L35 165L81 111L0 100L81 88L35 35L89 82Z" fill="#fffde2"/>
      </svg>`;
    const [oldForm,newForm]=stage.querySelectorAll('.hormone-face');
    if (portrait) {
      oldForm.querySelector('image').setAttribute('href',portraitSrc({...focus,gender:before}));
      newForm.querySelector('image').setAttribute('href',portraitSrc(focus));
    }
    const hit=self?277:330;
    const flip=(deg,s)=>`perspective(510px) rotateY(${direction*deg}deg) scale(${s})`;
    animate(oldForm,[{transform:flip(0,.88),opacity:self?1:0},
      {transform:flip(-13,1.03),opacity:1,offset:self ? .53 : .75,easing:'ease-in'},
      {transform:flip(90,1),opacity:0}],hit);
    animate(newForm,[{transform:flip(-90,1),opacity:0,easing:'ease-out'},
      {transform:flip(0,1.06),opacity:1,offset:.38},{transform:flip(0,1),opacity:1}],255,hit);
    animate(stage.querySelector('.orbit'),female?[
      {opacity:0,transform:'rotate(-100deg) scale(.25)'},{opacity:1,transform:'rotate(-25deg) scale(1)',offset:.46},
      {opacity:0,transform:'rotate(16deg) scale(1.27)'}
    ]:[
      {opacity:0,transform:'scale(.37)'},{opacity:1,transform:'scale(1.12)',offset:.38},
      {opacity:0,transform:'scale(1.04)'}
    ],443,hit-42);
    animate(stage.querySelector('.impact'),[{opacity:0,transform:'scale(.14)'},
      {opacity:1,transform:'scale(.68)',offset:.31},{opacity:0,transform:'scale(1.23)'}],210,hit-58);
    glints(stage,[[51,33,1.1],[160,134,.96],[61,159,.8]],hit+61);
    pulse(id,color,hit);
    animate(stage,[{opacity:1,transform:'none',offset:.8},{opacity:0,transform:'scale(.9)'}],790).onfinish=()=>stage.remove();
    if (!portrait) seatTag(id,'fox',before+' → '+gender,hit,true,785-hit);
  }

  // 两个半阵共用投影与旋转。远半阵和光柱在座位后，近半阵在牌脚前。
  function oathReturn(id) {
    const card=seat(id), at=point(card);
    const origin=point(card.offsetParent,0,0);
    const base=getComputedStyle(card).transform;
    const front=seatProp(id,'oath-return',1.53);
    const floor=Math.round(at.h*.405);
    front.innerHTML=`<div class="oath-plane"><svg viewBox="0 0 200 200"><use href="#oath-seal"/></svg></div>`;
    const rear=front.cloneNode(true);
    rear.className='seat-prop oath-rear';
    rear.setAttribute('aria-hidden','true');
    rear.style.left=at.x-origin.x+'px';
    rear.style.top=at.y-origin.y+'px';
    rear.insertAdjacentHTML('beforeend',`<svg class="oath-rays" viewBox="0 0 200 200">
      ${Array.from({length:12},(_,i)=>`<path transform="rotate(${30*i} 100 100)"
        d="M97 23L100 ${i%2?-5:-22} 103 23 100 16Z" fill="${i%2?'#ae72ff':'#93eeff'}"/>`).join('')}
    </svg><div class="oath-beam"></div>`);
    card.before(rear);

    // 保留上排座位原有的水平平移，旋转不会改变布局或重新加载动图。
    const pose=(angle,y,scale)=>
      `${base==='none'?'':base} perspective(620px) translateY(${y}px) rotateY(${angle}deg) scale(${scale})`;
    const spin=animate(card,[
      {transform:pose(0,0,1),opacity:1,easing:'ease-in'},
      {transform:pose(90,0,.85),opacity:1,offset:.25},
      {transform:pose(90,0,.85),opacity:0,offset:.26},
      {transform:pose(270,floor,.16),opacity:0,offset:.57},
      {transform:pose(293,floor*.54,.45),opacity:1,boxShadow:'0 0 24px 4px #77cdff',offset:.65,easing:'ease-out'},
      {transform:pose(360,-5,1.04),opacity:1,boxShadow:'0 0 18px 3px #907eff',offset:.9},
      {transform:pose(360,0,1),opacity:1}
    ],760);
    const disc=(y,x,turn,k)=>
      `perspective(600px) translateY(${y}px) rotateX(${x}deg) rotateY(${turn}deg) scale(${k})`;
    const project=half=>{
      const plane=animate(half.querySelector('.oath-plane'),[
        {opacity:0,transform:disc(0,0,-90,.72)},
        {opacity:1,transform:disc(0,0,0,1.02),offset:.17,easing:'ease-out'},
        {opacity:1,transform:disc(0,0,0,.96),offset:.34,easing:'ease-in-out'},
        {opacity:1,transform:disc(floor,65,0,1),offset:.54},
        {opacity:1,transform:disc(floor,69,0,1.03),offset:.82},
        {opacity:0,transform:disc(floor,72,0,.48)}
      ],610,165);
      const wheel=animate(half.querySelector('.oath-plane svg'),[
        {transform:'rotate(-31deg)'},{transform:'rotate(0deg)',offset:.27,easing:'ease-in'},
        {transform:'rotate(128deg)'}
      ],610,165);
      return [plane,wheel];
    };
    const rearSpin=project(rear);
    const [portal]=project(front);
    const rays=animate(rear.querySelector('.oath-rays'),[
      {transform:'rotate(-23deg) scale(.35)',opacity:0},
      {transform:'rotate(-8deg) scale(.92)',opacity:1,offset:.35},
      {transform:'rotate(17deg) scale(1.32)',opacity:0}
    ],300,162);
    const beam=rear.querySelector('.oath-beam');
    beam.style.bottom=`calc(50% - ${floor}px)`;
    beam.style.height=at.h*1.12+'px';
    const lift=animate(beam,[{transform:'scale(.15,0)',opacity:0},{transform:'scale(.55,1.1)',opacity:1,offset:.37},
      {transform:'scale(1,.9)',opacity:.86,offset:.62},{transform:'scale(1.2,.08)',opacity:0}],350,389);
    // 后半阵随座位渲染，和翻牌一样纳入调速与中断清理。
    const outside=[spin,...rearSpin,rays,lift];
    for (const a of outside) turning.add(a);
    portal.onfinish=portal.oncancel=()=>{
      front.remove();
      rear.remove();
      for (const a of outside) {
        turning.delete(a);
        a.cancel();
      }
    };
  }

  function oathShards(el) {
    for (const [i,shard] of el.querySelectorAll('.shard').entries()) {
      const angle=i*Math.PI/5;
      const x=Math.sin(angle), y=-Math.cos(angle);
      const move=(r,spin)=>`translate(${x*r}px,${y*r}px) rotate(${36*i+spin}deg)`;
      const frames=[
        {transform:move(26,0),opacity:0},
        {transform:move(70,65),opacity:1,offset:.38},
        {transform:move(i%2?111:129,145),opacity:0}
      ];
      animate(shard,frames,410,255);
    }
  }

  function breakOath(id,lost) {
    const el=seatArt(id,'deep-oath',`
      <g class="flare" color="#825cff">
        <circle cx="100" cy="100" r="90" stroke="#ac96ff" stroke-width="2"/>
        ${Array.from({length:5},(_,i)=>`<path transform="rotate(${i*72} 100 100)" d="M100 0L109 18 100 33 91 18Z" fill="#c4eeff"/>`).join('')}
      </g>
      ${['west','east'].map(side=>`<g class="half"><use href="#oath-seal" clip-path="url(#oath-${side})"/></g>`).join('')}
      ${Array.from({length:10},(_,i)=>`<g class="shard"><path d="M94 82L107 95 97 114Z" fill="${i%2?'#985aff':'#65cbff'}" stroke="#fff5cc" stroke-width="2"/></g>`).join('')}
      <path class="crack flare" color="#704aff" stroke="#fff4cc" stroke-width="5" pathLength="1" stroke-dasharray="1"
        d="M108 0L87 74 113 87 86 127 100 136 88 200"/>`);
    seatTag(id,'abyss',lost.join('、')+'失效',95,true,670);
    animate(el.querySelector('g'),[
      {transform:'rotate(-95deg) scale(.45)'},{transform:'rotate(0deg) scale(1)',opacity:1,offset:.45},
      {transform:'rotate(26deg) scale(1.12)',opacity:0}
    ],680);
    for (const [i,half] of el.querySelectorAll('.half').entries()) {
      const side=i?1:-1;
      const split=`translate(${side*43}px,${side*23}px) rotate(${side*32}deg)`;
      animate(half,[
        {transform:'none'},{transform:'none',opacity:1,offset:.38,easing:'ease-out'},
        {transform:split,opacity:0}
      ],670);
    }
    animate(el.querySelector('.crack'),[
      {strokeDashoffset:1,opacity:1},{strokeDashoffset:0,opacity:1,offset:.49},
      {strokeDashoffset:0,opacity:0}
    ],300,120);
    oathShards(el);
    glints(el,[[100,36,1.3],[53,113,.76],[147,92,1],[99,144,.86]],245);
  }

  // 卷轴展开，朱印砸下。上限增量取自结算时的 X，不依赖之后实际摸到的数量。
  function dismissal(id,amount) {
    const el=seatArt(id,'dismissal',`
      <g>
        <path d="M44 26H156V160H44Z" fill="#ffedbf" stroke="#7e3922" stroke-width="4"/>
        <path d="M52 34H148V153H52Z" stroke="#c57732" stroke-width="2"/>
        <path d="M68 58H132M68 74H132M68 90H116M68 106H94M68 122H82" stroke="#98602e" stroke-width="5"/>
        ${[29,159].map(y=>`<g transform="translate(100 ${y})">
          <rect x="-79" y="-6" width="158" height="12" rx="5" fill="url(#fx-gold)"/>
          <rect x="-63" y="-10" width="126" height="20" rx="5" fill="url(#abyss-ruby)" stroke="#66233a" stroke-width="2"/>
          <path d="M-54-9V9M54-9V9" stroke="#ffdf85" stroke-width="6"/></g>`).join('')}
      </g>
      <g class="stamp">
        <path d="M102 137L84 186 110 174 125 188 136 135" fill="#a31236" stroke="#ffbc57" stroke-width="3"/>
        <circle cx="116" cy="115" r="43" fill="url(#abyss-ruby)" stroke="url(#fx-gold)" stroke-width="6"/>
        <circle cx="116" cy="115" r="34" stroke="#ffab77" stroke-width="2"/>
        <path d="M93 115H139M116 92V138" stroke="#fff5bb" stroke-width="5"/>
        <path d="M93 115H139M116 92V138" stroke="#fff5bb" stroke-width="15" stroke-dasharray=".01 22.99"/>
      </g>
      <circle class="shock" cx="116" cy="115" r="46" stroke="#ffe299" stroke-width="5"/>`,1.2);
    seatTag(id,'abyss','手牌上限 +'+amount,95,true,670);
    animate(el.querySelector('g'),[{transform:'rotate(-12deg) scaleY(.04)'},{transform:'rotate(-6deg)'}],190);
    animate(el.querySelector('.stamp'),[
      {opacity:0,transform:'translateY(-40px) scale(2.2)',easing:'ease-in'},
      {opacity:1,transform:'scale(.88)',offset:.64},{transform:'scale(1.09)',offset:.82},{transform:'none'}
    ],250,123);
    animate(el.querySelector('.shock'),[{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(1.94)'}],255,278);
    glints(el,[[142,85,1],[80,138,.8]],310);
  }

  // 广播发射端可以就是接收端。恶梦收拢同一组声波并用眼睑切断它。
  function airwaves(id,sender) {
    const cancel=sender==null;
    if (!cancel && sender!==id) radiate(point(seat(sender)),id,'#66ffe9',0);
    const waves=[40,58,77].map(r=>`<path class="wave flare" color="#22f8fc" stroke="#b4ffff" stroke-width="7"
      d="M${100-r*.74} ${79-r*.67}a${r} ${r} 0 0 0 0 ${r*1.34}M${100+r*.74} ${79-r*.67}a${r} ${r} 0 0 1 0 ${r*1.34}"/>`).join('');
    const eye=`<g class="eye">
      ${[1,-1].map(s=>`<g transform="translate(100 100) scale(${s} 1)">
        <path d="M9-20L48-74 84-83 61-64 45-21 77-45 101-26 78-30 63-4 94 17 99 49 82 25 44 15 69 61 51 77 51 59 20 29Z"
          fill="#210922" stroke="#e54783" stroke-width="3"/></g>`).join('')}
      <path d="M14 100Q100 3 186 100Q100 197 14 100Z" fill="#240724" stroke="#ff6c8b" stroke-width="4"/>
      <path d="M28 100Q100 32 172 100Q100 168 28 100" fill="#ffedca"/>
      <circle cx="100" cy="100" r="34" fill="url(#abyss-ruby)" stroke="#72163c" stroke-width="4"/>
      <path d="M100 66Q79 100 100 134Q121 100 100 66" fill="#15091f"/>
      <circle cx="85" cy="85" r="7" fill="white"/></g>`;
    const tower=`<g>
      <path d="M61 167L100 76 139 167Z" fill="#073a4a" stroke="url(#fx-gold)" stroke-width="9"/>
      <path d="M73 151L113 118H87L127 151M52 168H148" stroke="url(#fx-gold)" stroke-width="8"/>
      <circle class="flare" color="#4fffdc" cx="100" cy="79" r="23" fill="url(#fx-jade)" stroke="url(#fx-gold)" stroke-width="6"/>
      <circle cx="94" cy="72" r="6" fill="#fffbe0"/></g>`;
    const el=seatArt(id,cancel?'nightmare':'broadcast',waves+(cancel?eye:tower),1.23);
    for (const [i,wave] of el.querySelectorAll('.wave').entries()) {
      animate(wave,cancel ? [{opacity:1},{opacity:0,transform:'scale(.3)'}] :
        [{opacity:0,transform:'scale(.5)'},{opacity:1,offset:.35},{opacity:1,offset:.7},{opacity:0,transform:'scale(1.1)'}],
        cancel?240:380,cancel?40*i:160+75*i);
    }
    animate(el.querySelector('svg > g'),cancel ? [
      {transform:'scale(.12,0)'},{transform:'scale(1,.08)',offset:.19},{transform:'scale(1,1.14)',offset:.4},
      {transform:'none',offset:.53},{transform:'none',offset:.8},{transform:'scale(1,0)'}
    ] : [{transform:'translateY(30px) scale(.3)',opacity:0},{transform:'scale(1.1)',opacity:1,offset:.7},{transform:'none'}],
    cancel?700:230,cancel?0:85);
    if (cancel) glints(el,[[85,85,1.6],[154,101,.8]],260);
    pulse(id,cancel?'#fc5075':'#69ffde',245);
  }

  // 角托毒珠。转毒时滴落到弃牌堆，免疫时弹开，重铸则沿双箭头回旋。
  function oxVenom(id,mode) {
    const drip=mode==='convert', guard=mode==='immune';
    const horns=[1,-1].map(s=>`<g transform="translate(100 100) scale(${s} 1)">
      <path d="M0 18C58 30 66-17 75-55Q102 38 16 57L0 71Z" fill="#35113f" stroke="#fa97ff" stroke-width="4"/>
      <path d="M4 34Q66 32 75-42Q76 30 5 50Z" fill="url(#fx-gold)"/>
      <path d="M44 10L56 36M55-1L67 20" stroke="#ffc182" stroke-width="4"/></g>`).join('');
    const arrows=[0,180].map(a=>`<path transform="rotate(${a} 100 100)" d="M19 114A82 82 0 0 1 123 21L127 9 155 40 112 47 118 34A68 68 0 0 0 32 111Z"
      fill="url(#fx-gold)" stroke="#843350" stroke-width="2"/>`).join('');
    const el=seatArt(id,'ox-'+mode,`
      <g>${guard||drip?horns:arrows}
        ${guard?'<path d="M55 69L100 50 145 69Q140 114 100 136Q60 114 55 69Z" fill="#481657b8" stroke="url(#fx-gold)" stroke-width="6"/>':''}
      </g>
      <g class="venom flare" color="#c047ff"><use href="#abyss-drop" x="100" y="101"/></g>`,1.15);
    animate(el.querySelector('g'),drip||guard ? [
      {transform:'translateY(32px) scaleX(.3)'},{transform:'scale(1.12)',offset:.54},{transform:'none'}
    ] : [{transform:'scale(.45) rotate(-160deg)'},{transform:'scale(1) rotate(210deg)',opacity:1,easing:'ease-out',offset:.8},
      {transform:'scale(.5) rotate(250deg)',opacity:0}],drip||guard?330:710);
    const drop=el.querySelector('.venom');
    if (drip) {
      const to=point(document.getElementById('discard'),.5,.4);
      const from=point(el), k=200/from.w;
      animate(drop,[{transform:'scale(0)'},{transform:'scale(1.3)',offset:.32},
        {transform:'scale(.87,1.3)',offset:.47,easing:'ease-in'},
        {transform:`translate(${(to.x-from.x)*k}px,${(to.y-from.y)*k}px) scale(.58)`}],510);
      animate(el.querySelector('g'),[{opacity:1},{opacity:0}],200,360);
      animate(drop,[{opacity:1},{opacity:0}],120,510);
      const splash=place('seat-prop seat-art',to);
      splash.style.width=Math.min(to.w*1.45,120)+'px';
      splash.innerHTML=`<svg viewBox="0 0 200 200">
        <path fill="url(#abyss-venom)" stroke="#ffcaff" stroke-width="3"
          d="M99 132Q75 97 17 100Q72 84 46 30Q88 79 110 39Q109 90 174 42Q126 101 185 112Q122 99 128 155Z"/>
        <circle cx="27" cy="62" r="8" fill="#ff9dff"/><circle cx="147" cy="24" r="6" fill="#ffe2ff"/></svg>`;
      animate(splash,[{opacity:0,transform:'scale(.15)'},{opacity:1,transform:'scale(.85)',offset:.35},
        {opacity:0,transform:'scale(1.16)'}],260,490).onfinish=()=>splash.remove();
    } else if (guard) {
      animate(drop,[{transform:'translateY(-68px)',easing:'ease-in'},{transform:'scale(1.2,.63)',opacity:1,offset:.46},
        {transform:'translate(40px,-80px) rotate(42deg)',opacity:0}],545);
      glints(el,[[101,119,1.6],[63,104,.9],[144,86,1]],245);
    } else {
      animate(drop,[{transform:'scale(0)'},{transform:'scale(1.45)',offset:.49},{transform:'scale(0)'}],645);
      glints(el,[[88,82,1],[151,42,1]],230);
    }
  }

  // 传递与反击共用牌桌曲线，方向由结算事件决定。自己救自己时只播落点。
  function skillFlight(from,to,color,shape) {
    if (from===to) return;
    const a=point(seat(from)),b=point(seat(to));
    const trail=place('skill-flight',{x:0,y:0});
    const path=trajectory(a,b,from===0 || to===0,trail);
    trail.style.color=color;
    trail.innerHTML=`<svg><path d="${path}" stroke="currentColor" stroke-width="7" opacity=".6" pathLength="1"/>
      <path d="${path}" stroke="#fff9cb" stroke-width="2" pathLength="1"/></svg>
      <svg class="projectile" viewBox="-64 -32 128 64">${shape}</svg>`;
    for (const line of trail.querySelectorAll('path[pathLength]')) {
      line.style.strokeDasharray='1 1';
      animate(line,[{strokeDashoffset:1},{strokeDashoffset:0,offset:.64},{strokeDashoffset:-1}],475);
    }
    const tip=trail.lastElementChild;
    tip.style.offsetPath=`path("${path}")`;
    animate(tip,[{offsetDistance:'0%',opacity:0},{opacity:1,offset:.14},{opacity:1,offset:.84},
      {offsetDistance:'100%',opacity:0}],335).onfinish=()=>tip.remove();
    animate(trail,[{opacity:1},{opacity:1,offset:.78},{opacity:0}],485).onfinish=()=>trail.remove();
    return tip;
  }

  // 磁鼓王国。判定时只打开药箱，翻牌和判定结果仍由原来的公开事件决定。
  const medicalCross='<path d="M-7-21H7V-7H21V7H7V21H-7V7H-21V-7H-7Z" fill="#fff8dd" stroke="#ffe6ae" stroke-width="2"/>';
  function doctorsCase(id) {
    const el=seatArt(id,'doctor-case',`
      <g class="case">
        <path d="M72 75V54Q72 39 87 39H113Q128 39 128 54V75" stroke="#422332" stroke-width="17"/>
        <path d="M72 75V54Q72 39 87 39H113Q128 39 128 54V75" stroke="url(#fx-gold)" stroke-width="9"/>
        <rect x="27" y="64" width="146" height="85" rx="19" fill="#4a1d31" stroke="#faaf62" stroke-width="5"/>
        <path d="M29 103L44 63H156L171 103Q100 124 29 103Z" fill="#aa3b30" stroke="#ffc577" stroke-width="3"/>
        <path d="M52 66V146M148 66V146" stroke="#29122a" stroke-width="12"/>
        <path d="M52 92V108M148 92V108" stroke="url(#fx-gold)" stroke-width="15"/>
        <circle cx="100" cy="105" r="31" fill="url(#abyss-ruby)" stroke="url(#fx-gold)" stroke-width="5"/>
        <g transform="translate(100 105)">${medicalCross}</g>
      </g>
      <path class="heartbeat" pathLength="1" d="M12 123H42L56 96L68 133L88 57L107 139L129 83L147 113H188" stroke="#afffea" stroke-width="5" stroke-dasharray=".42 1.1"/>`,1.19);
    animate(el.querySelector('.case'),[{transform:'translateY(23px) rotate(-13deg) scale(.55)'},
      {transform:'translateY(-6px) rotate(6deg) scale(1.05)',offset:.51},{transform:'none'}],330);
    animate(el.querySelector('.heartbeat'),[{strokeDashoffset:.44},{strokeDashoffset:-1}],525,172);
    glints(el,[[55,81,.8],[129,43,1.3]],208);
  }

  function medicine(id,cue) {
    const peach=cue.label==='桃', gain=cue.label==='毒 +1';
    if (peach) skillFlight(cue.healer,id,'#ff9db0',`<g transform="scale(.88)">${medicalCross}</g>`);
    const el=seatArt(id,'drum-vial',`
      <g class="flask">
        <path d="M79 49V70C25 95 41 156 100 156S175 95 121 70V49Z" fill="#143849" stroke="#befff8" stroke-width="5"/>
        <path d="M53 106Q76 85 101 103T147 100Q151 147 100 149Q53 147 53 106Z" fill="${peach?'url(#abyss-ruby)':'url(#vine-heart)'}" stroke="${peach?'#ffc6ce':'#dfff74'}" stroke-width="3"/>
        <path d="M63 104Q63 89 86 78M72 120L78 129" stroke="#fffced" stroke-width="5"/>
        <path d="M133 87H121M140 96H129" stroke="#fff5d8" stroke-width="3"/>
        <rect x="71" y="41" width="58" height="17" rx="7" fill="url(#fx-brass)" stroke="#ffffdd" stroke-width="3"/>
        <g transform="translate(100 120) scale(.84)">${peach?medicalCross:`
          <path d="M-9-4L-13 15Q0 24 13 15L9-4" fill="#fff8c7" stroke="#532535" stroke-width="3"/>
          <path d="M-25-4C-20-38 20-38 25-4Q1 5-25-4Z" fill="#da2950" stroke="#fff0ac" stroke-width="3"/>
          <path d="M-13-12L-11-14M6-17L8-15" stroke="#fff" stroke-width="6"/>`}</g>
      </g>
      <g class="stopper"><path d="M79 16L84 41H116L121 16Z" fill="#ce7740" stroke="#562130" stroke-width="3"/>
        <ellipse cx="100" cy="16" rx="21" ry="6" fill="#ffc47c" stroke="#ffffd8" stroke-width="2"/></g>
      <g class="dose-drop"><path d="M100 5C96 16 85 24 85 32A15 15 0 0 0 115 32C115 24 104 16 100 5Z" fill="${peach?'url(#abyss-ruby)':'url(#vine-heart)'}" stroke="#fffbd9" stroke-width="3"/></g>`,1.22);
    const drop=el.querySelector('.dose-drop');
    drop.style.transformOrigin='100px 26px';
    animate(el.querySelector('.flask'),gain?[
      {transform:'translateY(16px) scale(.73)'},{transform:'none',offset:.42},{transform:'scale(1.09,.93)',offset:.7},{transform:'none'}
    ]:[{transform:'rotate(0deg)'},{transform:'rotate(-17deg)',offset:.35},{transform:'rotate(11deg)',offset:.58},{transform:'none'}],560);
    animate(el.querySelector('.stopper'),gain?[
      {opacity:0,transform:'translate(48px,-28px) rotate(42deg)'},{opacity:1,transform:'none'}
    ]:[{opacity:1},{opacity:0,transform:'translate(-42px,-23px) rotate(-58deg)'}],235,gain?370:25);
    animate(drop,gain?[
      {opacity:0,transform:'translateY(-18px)'},{opacity:1,transform:'none',offset:.27,easing:'ease-in'},
      {opacity:1,transform:'translateY(60px)',offset:.8},{opacity:0,transform:'translateY(85px) scale(.2)'}
    ]:[{opacity:0,transform:'translateY(69px) scale(.35)'},{opacity:1,transform:'translateY(14px) scale(1.17)',offset:.62},
      {opacity:0,transform:'translateY(-30px) scale(.4)'}],404,gain?0:143);
    glints(el,[[61,98,.9],[125,56,1]],317);
  }

  // 樱花从雪峰上空依次绽开，同时显示实际回复量。
  function drumBloom(id,cue) {
    const flowers=[[37,75,.57],[163,77,.54],[64,45,.78],[138,42,.75],[103,65,.83],[101,23,.51]];
    const el=seatArt(id,'drum-bloom',`
      <path d="M46 162L54 118H72L79 83H118L128 124H145L153 162Z" fill="#3c4368" stroke="#9ee2fe" stroke-width="3"/>
      <path d="M40 138L54 112L74 120L72 94L88 81L110 82L127 98L124 125L147 119L156 142L133 133L115 144L85 121L61 141Z" fill="#edfffd"/>
      <path d="M100 115C89 71 62 98 25 65Q57 80 79 74L60 46Q80 70 98 76L103 31L111 68L147 45L129 71L178 61C152 89 119 73 105 115Z" fill="#56273e" stroke="#ffc79d" stroke-width="3"/>
      ${flowers.map(([x,y,s])=>`<g transform="translate(${x} ${y}) scale(${s})"><use class="bloom" href="#drum-sakura"/></g>`).join('')}
      <g class="remedy"><circle cx="100" cy="117" r="27" fill="url(#abyss-ruby)" stroke="#fff9db" stroke-width="4"/>
        <g transform="translate(100 117) scale(.8)">${medicalCross}</g></g>`,1.33);
    seatHealth(id,Number(cue.label));
    for (const [i,flower] of el.querySelectorAll('.bloom').entries()) {
      animate(flower,[{transform:'scale(0) rotate(-42deg)'},{transform:'scale(1.12) rotate(9deg)',offset:.57},
        {transform:'scale(1)'}],302,55+i*46);
    }
    animate(el.querySelector('.remedy'),[{opacity:0,transform:'translateY(33px)'},{opacity:1,transform:'none'}],245,216);
    pulse(id,'#ffacc6',290);
    glints(el,[[37,55,.9],[149,40,1],[111,88,.7]],316);
  }

  // 同一只沙漏。增伤时翻转点火，反噬时玻璃碎落；扣血只取最终结算量。
  function lastSands(id,count,debt) {
    const el=seatArt(id,'last-sands',`
      <g class="glass">
        ${[0,180].map(turn=>`<g transform="rotate(${turn} 100 93)">
          <path d="M51 28H149V45Q143 69 100 96Q57 69 51 45Z" fill="#261534" stroke="#ffd69c" stroke-width="4"/>
          <path d="M42 28H158M47 39H153" stroke="url(#fx-gold)" stroke-width="10"/>
          <path d="M64 51Q67 62 81 68" stroke="#fff3e4" stroke-width="4"/>
          <path d="M47 43V97M153 43V97" stroke="#b87542" stroke-width="5"/>
        </g>`).join('')}
        <path class="sand" d="M68 54Q92 62 132 54L100 90Z" fill="#ff5573"/>
        <path d="M100 87V141M72 144L100 131 128 144Z" stroke="#ff9261" stroke-width="4" fill="#ff5b45"/>
        ${debt?'<path d="M136 25L97 74L115 74L82 111L97 112L64 157" stroke="#fff1cd" stroke-width="5"/>':''}
      </g>
      ${[-1,1].map(s=>`<g transform="translate(100 85) scale(${s} 1)"><path class="shard" d="${debt?'M40 3L76-24L68 7ZM57 19L83 31L69 49Z':'M26 22Q56 14 58-36L68-10L91-48Q88 28 26 41Z'}" fill="${debt?'#ffcbab':'#ff5744'}" stroke="#ffec9e" stroke-width="3"/></g>`).join('')}`,1.22);
    if (debt) seatHealth(id,-count);
    animate(el.querySelector('.glass'),debt?[
      {transform:'rotate(6deg)'},{transform:'rotate(-8deg)',offset:.3},{transform:'rotate(6deg)',opacity:1,offset:.59},
      {opacity:0,transform:'translateY(39px) rotate(-22deg) scale(.69)'}
    ]:[{transform:'rotate(-165deg) scale(.35)'},{transform:'rotate(9deg) scale(1.04)',offset:.54},{transform:'none'}],603);
    animate(el.querySelector('.sand'),[{transform:'none'},{transform:'translateY(28px) scaleY(.3)',opacity:0}],380,150);
    for (const part of el.querySelectorAll('.shard')) animate(part,[{opacity:0,transform:'scale(.25)'},
      {opacity:1,transform:'none',offset:.44},{opacity:0,transform:debt?'translate(36px,43px) rotate(28deg)':'translate(12px,-29px)'}],410,197);
    glints(el,[[110,93,1.48],[56,38,1]],261);
  }

  function sideEffect(id,cue) {
    const wound=cue.kind==='loss';
    const el=seatArt(id,'case-effect',`
      <g class="report">
        <path d="M55 24H146V146L135 138L121 148L110 141L95 149L82 138L67 147L55 140Z" fill="#ffeab8" stroke="#a86133" stroke-width="5"/>
        <path d="M72 48H127M73 117H121M73 128H108" stroke="#9e543a" stroke-width="4"/>
        <path fill="#182634" d="${wound?'M100 55C53 88 77 107 96 91L89 106H111L104 91C125 107 146 88 100 55':'M94 79C66 46 134 46 106 79C140 65 124 120 103 90L110 106H90L97 90C76 120 60 65 94 79'}"/>
      </g>
      ${wound?'<g class="bleed"><path d="M132 64Q76 142 132 143Q182 142 132 64" fill="url(#abyss-ruby)" stroke="#ffdbbd" stroke-width="4"/><path d="M119 121Q118 110 129 99" stroke="#fff" stroke-width="4"/></g>':''}`,1.18);
    if (wound) seatHealth(id,-cue.amount);
    animate(el.querySelector('.report'),wound?[
      {transform:'translateY(-29px)'},{transform:'rotate(-12deg)',offset:.46},{transform:'translateY(13px) rotate(-9deg)'}
    ]:[{transform:'rotate(-25deg)'},{transform:'rotate(11deg)',offset:.53},{transform:'translateY(56px) rotate(29deg)',opacity:0}],608);
    if (wound) animate(el.querySelector('.bleed'),[{opacity:0,transform:'translateY(-37px)'},
      {opacity:1,transform:'none',offset:.54},{opacity:0,transform:'translateY(21px)'}],460,204);
  }

  // 书室先翻牌堆顶，再对照双方的公开牌；参与拼点的人已在弹窗里看牌。
  function readBook(cue,card,face,auto) {
    const reveal=cue.kind==='reveal', cards=reveal?[card]:cue.cards;
    if (!cards?.every(Boolean) || (!reveal && !auto && cue.players.some(p=>p.id===0))) return;
    const {middle,space}=tableSpace();
    const pile=document.querySelector('#draw .back');
    const width=Math.min(120,Math.max(44,space*.57),layout().width*.22);
    const starts=reveal?[point(pile)]:[middle,point(seat(cue.players[1].id))];
    for (const [i,c] of cards.entries()) {
      const offset=reveal?0:(i?1:-1)*width*.63, win=reveal || (i===0)===cue.won;
      const tile=place(reveal?'played-card flying-card':'played-card',{x:middle.x+offset,y:middle.y});
      tile.style.width=width+'px';
      tile.style.setProperty('--glow',win?'#ffd362':'#836c84');
      if (reveal) {
        tile.style.aspectRatio='.71';
        tile.append(pile.cloneNode(true));
      }
      tile.insertAdjacentHTML('beforeend',face(c));
      if (reveal) flip(tile.firstElementChild,tile.lastElementChild,260,30);
      const start=starts[i];
      animate(tile,[
        {opacity:0,transform:`translate(${start.x-middle.x-offset}px,${start.y-middle.y}px) scale(.65)`,easing:'ease-out'},
        {opacity:1,transform:'none',offset:.29},
        {opacity:win?1:.72,transform:win?'scale(1.06)':'translateY(6px) scale(.92)',offset:.5},
        {opacity:win?1:.72,offset:.85},{opacity:0,transform:'scale(.95)'}
      ],790).onfinish=()=>tile.remove();
    }
  }

  // 书室和文书共用一册精装书。书脊固定在牌心，书页以它为轴向左翻。
  function bookMagic(focus,cue) {
    const {id}=focus, study=cue.skill==='书室';
    const moving=cue.kind==='move', filing=moving && cue.to!=null;
    const turning=study && cue.kind==='status' && cue.flip;
    const repeat=!study && cue.kind==='status' && cue.label==='重复';
    if (!moving && !turning && !repeat) return false;
    const locked=turning && focus.faceDown;
    const burning=repeat || (study && moving && !filing);
    const writing=!study && moving && !filing;
    const hidden=filing && !study;
    const paper=burning?'#ffc979':'#fff1bc';
    const page=`<path d="M0 65Q26 39 77 48L80 129Q30 121 0 143Z" fill="${paper}" stroke="#91512c" stroke-width="2"/>
      <path d="M2 68Q21 49 45 52Q11 56 6 136L1 142Z" fill="#ca8036" opacity=".46"/>
      <path d="M15 73Q31 59 66 60M16 116Q35 107 68 110" stroke="#bd7938" stroke-width="2.6"/>
      <path d="M17 85Q35 74 59 75M17 95Q35 84 65 85M17 105Q34 95 48 96" stroke="#875439" stroke-width="3"/>`;
    const spread=[-1,1].map(side=>`<g transform="translate(100 0) scale(${side} 1)">
      <path d="M0 76Q29 47 85 54L90 145Q37 139 6 154H0" fill="#591629" stroke="url(#fx-gold)" stroke-width="4"/>
      <path d="M0 73Q32 49 80 52L84 139Q36 132 0 149Z" fill="#b96a35" stroke="#592030" stroke-width="2"/>
      <path d="M0 146Q34 128 82 135" stroke="#ffe299" stroke-width="3"/>${page}
      <path d="M83 116L85 141L61 139Q79 134 83 116Z" fill="url(#fx-gold)"/>
    </g>`).join('');
    // 暗置只使用公开的张数。每张牌都画统一的书封，不读取手牌。
    const backs=hidden?Array.from({length:cue.count},()=>`<g class="binding">
      <rect x="77" y="42" width="46" height="65" rx="4" fill="#211b39" stroke="url(#fx-gold)" stroke-width="4"/>
      <path d="M84 48H116V101H84Z M100 55L113 74L100 94L87 74Z" stroke="#ffde91" stroke-width="2"/>
      <path d="M100 64L106 74L100 84L94 74Z" fill="#ebb575"/></g>`).join(''):'';
    const lock=turning?`<g class="clasp">
      <path d="M82 92V76a18 18 0 0 1 36 0V92" stroke="#472433" stroke-width="15"/>
      <path d="M82 92V76a18 18 0 0 1 36 0V92" stroke="url(#fx-brass)" stroke-width="9"/>
      <path d="M62 86Q100 79 138 86V116Q132 136 100 144Q68 136 62 116Z" fill="#6f1624" stroke="url(#fx-gold)" stroke-width="6"/>
      <circle cx="100" cy="109" r="20" stroke="#6f2b1b" fill="url(#fx-gold)" stroke-width="3"/>
      <path d="M96 111a7 7 0 1 1 8 0L107 121H93Z" fill="#341531"/></g>`:'';
    const quill=writing?`<path class="signature" d="M46 105Q89 53 69 104T119 91L107 110L151 99" pathLength="1" stroke="#311553" stroke-width="6"/>
      <g class="quill">
        <path d="M51 90Q48 43 118 13L111 36L101 43L112 42Q99 69 78 73L84 77L51 90Z" fill="url(#fx-pearl)" stroke="#412568" stroke-width="3"/>
        <path d="M43 109Q68 57 107 26" stroke="#693780" stroke-width="4"/>
        <path d="M43 109L46 85L61 91Z" fill="url(#fx-gold)" stroke="#49214f" stroke-width="2"/></g>`:'';
    const seal=repeat?`<g class="wax">
      <circle cx="100" cy="98" r="40" fill="url(#abyss-ruby)" stroke="#581420" stroke-width="8" stroke-dasharray="7 6"/>
      <circle cx="100" cy="98" r="31" stroke="#ffd15f" stroke-width="3"/>
      <path d="M83 80L117 116M117 80L83 116" stroke="#ffe8a3" stroke-width="10"/></g>`:'';
    const flames=burning?[-1,1,0].map(side=>`<g transform="translate(${100+side*50} 136) scale(${side||1} ${side ? .87 : 1.22})">
      <g class="blaze"><path d="M0 5C-34 1-38-27-29-56Q-23-40-16-41Q-17-67 12-103Q6-68 24-55L30-69C41-24 31 2 0 5Z" fill="#e52f17" stroke="#ff9930" stroke-width="3"/>
      <path d="M0 1Q-27-10-15-38L-8-24Q-5-60 8-68C8-38 39-29 0 1" fill="#ffcf43"/>
      <path d="M0-2Q-12-10 4-34Q4-27 10-16Z" fill="#fffad2"/></g></g>`).join(''):'';
    const el=seatArt(id,'tome',`
      <g class="volume">${spread}
        <path d="M62 53Q68 99 63 156L53 145L42 152Q49 112 46 48Z" fill="#b92938" stroke="#811831" stroke-width="2"/>
        <path d="M52 50Q57 75 54 129" stroke="#f77746" stroke-width="3"/>
        <g class="folio"><g transform="translate(100 0)">${page}</g></g>
        <path d="M94 141H106V154H94Z" fill="url(#fx-gold)"/>
      </g>
      ${backs}${lock}${quill}${seal}<g>${flames}</g>`,1.3);
    const volume=el.querySelector('.volume');
    animate(volume,[
      {opacity:0,transform:'translateY(24px) scale(.17,.75)',easing:'ease-out'},
      {opacity:1,transform:'scale(1.04,1)',offset:.32},
      {opacity:1,transform:'none',offset:.74,easing:'ease-in'},
      {opacity:0,transform:burning?'translateY(-22px) scale(.83)':'scale(.36,.76)'}
    ],730);
    animate(el.querySelector('.folio'),[
      {transform:'scaleX(1)'},{transform:'scaleX(.14) skewY(-14deg)',offset:.47},
      {transform:'scaleX(-1)',opacity:1,offset:.86},{transform:'scaleX(-1)',opacity:0}
    ],285,filing?311:70);
    if (hidden) {
      for (const [i,back] of el.querySelectorAll('.binding').entries()) {
        const side=i-(cue.count-1)/2;
        animate(back,[{opacity:0,transform:'translateY(-42px) scale(.3)'},
          {opacity:1,transform:`translate(${side*39}px,-26px) rotate(${side*22}deg)`,offset:.37},
          {opacity:1,transform:'translateY(4px) scale(.82)',offset:.74},
          {opacity:0,transform:'translateY(35px) scale(.14)'}],402,17+i*61);
      }
    } else if (turning) {
      flipSeat(focus);
      animate(el.querySelector('.clasp'),locked?[
        {opacity:0,transform:'translateY(-47px) scale(1.5)',easing:'ease-in'},
        {opacity:1,transform:'scale(1.12,.76)',offset:.35},{transform:'none',offset:.58},{transform:'none'}
      ]:[
        {transform:'none'},{opacity:1,transform:'rotate(-14deg)',offset:.49,easing:'ease-in'},
        {transform:'translateY(-51px) rotate(28deg)',opacity:0}
      ],426,locked?187:91);
      pulse(id,locked?'#ffb642':'#80ecff',331);
    } else if (writing) {
      animate(el.querySelector('.quill'),[{opacity:0,transform:'translate(-12px,-19px)'},
        {opacity:1,transform:'none',offset:.16},{transform:'translate(30px,-21px) rotate(-11deg)',offset:.35},
        {opacity:1,transform:'translate(58px,6px)',offset:.58},{transform:'translate(93px,-8px)',offset:.82},
        {opacity:0,transform:'translate(97px,-36px)'}],533,87);
      animate(el.querySelector('.signature'),[{strokeDashoffset:1},{strokeDashoffset:0}],356,179);
    }
    if (burning) {
      if (repeat) animate(el.querySelector('.wax'),[
        {opacity:0,transform:'scale(1.72) rotate(30deg)'},{opacity:1,transform:'scale(.91)',offset:.42},{transform:'none'}
      ],251,49);
      for (const [i,fire] of el.querySelectorAll('.blaze').entries()) {
        animate(fire,[{transform:'scale(.18,0)'},{transform:'scale(1.06,.89) skewX(-8deg)',offset:.34},
          {transform:'scale(.9,1.06) skewX(4deg)',offset:.63},{opacity:0,transform:'translateY(-48px) scale(.28,1.15)'}],
          repeat?368:484,(repeat?234:117)+i*56);
      }
      pulse(id,'#ff6423',332);
    } else glints(el,[[42,56,.9],[122,85,1.24],[164,115,.76]],355);
    // 保留明书入位和消耗时的飞牌。背置的起点、终点相同，改在书页上合拢。
    return !moving || hidden;
  }

  // 小紫的折扇沿扇钉展开。去程抛出红心，回礼时金钱落入合起的扇面。
  function charmFan({from,to,returned}) {
    const id=returned?to:from;
    const leaves=Array.from({length:9},(_,i)=>`<g class="rib">
      <path d="M100 145L84 35Q100 27 116 35L100 145" fill="${i%2?'#017a77':'#104155'}" stroke="#ffce84" stroke-width="2"/>
      <path d="M85 40Q100 33 115 40L113 53Q100 46 87 53Z" fill="url(#fx-gold)"/>
      <path d="M89 73Q99 66 111 73L108 92Q100 84 92 92Z" fill="#dd4560" stroke="#ffc582" stroke-width="2"/>
      <path d="M100 145V89" stroke="url(#fx-brass)" stroke-width="5"/>
      <path d="M95 63L100 54L105 63L100 69Z" fill="#fcefae"/></g>`).join('');
    const token=returned?`<circle r="17" fill="url(#fx-brass)" stroke="#fff7bd" stroke-width="3"/>
      <path d="M-5-5H5V5H-5Z" fill="#6e201e" stroke="#ac511f" stroke-width="3"/>`:
      '<path d="M0 18C-47-10-10-29 0-10C11-29 46-10 0 18Z" fill="url(#abyss-ruby)" stroke="#ffe4ca" stroke-width="3"/>';
    const el=seatArt(id,'oiran-fan',`
      ${leaves}
      <g class="pin"><use href="#oiran-peony" transform="translate(100 128) scale(.63)"/></g>
      ${[-1,0,1].map(side=>`<g transform="translate(${100+side*43} ${side?60:33})"><g class="token">${token}</g></g>`).join('')}`,1.24);
    for (const [i,rib] of el.querySelectorAll('.rib').entries()) {
      const spread=`rotate(${(i-4)*14}deg)`;
      animate(rib,returned?[
        {opacity:1,transform:spread,offset:.55},{transform:'none',opacity:.3}
      ]:[{transform:'none',easing:'ease-out'},{transform:spread,offset:.52},{transform:spread}],658);
    }
    for (const [i,coin] of el.querySelectorAll('.token').entries()) {
      const reach=`translate(${(1-i)*40}px,65px) scale(.15)`;
      animate(coin,returned?[
        {transform:'translateY(-45px) scaleX(.3)',opacity:0},{opacity:1,transform:'none',offset:.38,easing:'ease-in'},
        {transform:reach,opacity:0}
      ]:[{transform:reach,opacity:0},{opacity:1,transform:'none',offset:.48},
        {opacity:0,transform:'translateY(-32px) rotate(20deg)'}],380,118+i*48);
    }
    glints(el,[[101,126,.8],[41,76,.95]],238);
  }

  function brokenCharm(id,amount) {
    const el=seatArt(id,'broken-charm',`
      ${[-1,1].map(side=>`<g class="heart-piece">
        <path d="M100 53 ${side<0?'C54-10-22 76 100 153':'C146-10 222 76 100 153'}L94 123L107 97L91 86Z"
          fill="url(#abyss-ruby)" stroke="#ffe298" stroke-width="5"/>
        <path d="M${100+side*28} 55Q${100+side*49} 52 ${100+side*47} 75" stroke="#ffcacc" stroke-width="6"/>
      </g>`).join('')}
      <path class="cut" d="M157 4L108 90L129 88L46 166L91 101L70 100Z" fill="#fff6c9" stroke="#f46877" stroke-width="3"/>`,1.2);
    seatHealth(id,-amount);
    for (const [i,half] of el.querySelectorAll('.heart-piece').entries()) {
      const s=i?1:-1;
      animate(half,[{transform:'scale(.75)'},{transform:'scale(1.07)',offset:.29},
        {opacity:1,transform:'none',offset:.47},{opacity:0,transform:`translate(${s*32}px,39px) rotate(${s*25}deg)`}],653);
    }
    animate(el.querySelector('.cut'),[{opacity:0,transform:'translate(28px,-45px)'},
      {opacity:1,transform:'none',offset:.48},{opacity:0,transform:'translate(-14px,34px)'}],268,125);
    glints(el,[[100,94,1.6],[55,65,.7]],192);
  }

  // 花魁只响应首张梅花的实际摸牌，以及确认后的可选弃牌。
  function flowerComb(id,drawn) {
    const el=seatArt(id,'flower-comb',`
      <g class="comb">
        ${Array.from({length:10},(_,i)=>`<path d="M${46+i*12} 74l-2 65 6-6 3-59" fill="url(#fx-gold)" stroke="#652b28" stroke-width="1.5"/>`).join('')}
        <path d="M32 89Q10 19 100 24Q187 17 168 89Q100 69 32 89Z" fill="url(#fx-jade)" stroke="url(#fx-gold)" stroke-width="6"/>
        <path d="M38 73Q95 56 162 73" stroke="#e68a54" stroke-width="3"/>
        <path d="M33 116L167 36L181 40L176 53Z" fill="url(#fx-brass)" stroke="#ffe59a" stroke-width="2"/>
        <use href="#oiran-peony" transform="translate(149 53) scale(.9)"/>
        <use href="#oiran-peony" transform="translate(45 71) scale(.56)"/>
      </g>
      <g class="club"><circle cx="96" cy="87" r="38" fill="#15223a" stroke="url(#fx-gold)" stroke-width="6"/>
        <path d="M90 86C56 48 135 48 102 86C141 64 124 126 99 97L107 113H85L93 97C70 126 50 64 90 86" fill="#fff2cf"/></g>
      <g class="tassel"><path d="M155 76V125M169 69V105" stroke="#ffe1a6" stroke-width="5" stroke-dasharray="1 8"/>
        <path d="M155 120L163 144L147 142ZM169 104L176 121L161 119Z" fill="#ea3353" stroke="#ffb77b" stroke-width="2"/></g>`,1.21);
    animate(el.querySelector('.comb'),drawn?[
      {transform:'translateY(42px) rotate(-17deg)'},{transform:'translateY(-5px) rotate(4deg)',offset:.48},{transform:'none'}
    ]:[{opacity:1,transform:'none',offset:.62},{transform:'translateY(50px) rotate(17deg)',opacity:0}],613);
    animate(el.querySelector('.club'),drawn?[
      {transform:'scale(.2) rotateY(90deg)'},{transform:'scale(1.13)',offset:.68},{transform:'none'}
    ]:[{opacity:1,transform:'none',offset:.31},{transform:'translateY(-25px) rotateY(85deg)',opacity:0}],390,127);
    animate(el.querySelector('.tassel'),[{transform:'rotate(-24deg)'},{transform:'rotate(13deg)',offset:.36},
      {opacity:1,transform:'rotate(-7deg)',offset:.6},{transform:'none',opacity:drawn?1:0}],540,100);
    glints(el,[[129,35,.87],[65,111,1]],153);
  }

  // 伪装的代价落在击杀者身上，簪子划断牌背，不展示弃牌花色。
  function veilCost(id,count) {
    const el=seatArt(id,'veil-cost',`
      ${Array.from({length:Math.min(count,3)},(_,i)=>`<g transform="rotate(${(i-(count-1)/2)*26} 100 145)">
        <g class="sealed-card"><rect x="67" y="31" width="66" height="102" rx="6" fill="#352348" stroke="url(#fx-gold)" stroke-width="5"/>
        <path d="M100 45L122 80L100 112L78 80Z" fill="#1e5b67" stroke="#ffdf90" stroke-width="3"/>
        <use href="#oiran-peony" transform="translate(100 80) scale(.42)"/></g></g>`).join('')}
      <g class="strike"><path d="M24 144L146 36L155 54Z" fill="url(#fx-gold)" stroke="#fff3b4" stroke-width="2"/>
        <use href="#oiran-peony" transform="translate(154 41) scale(.72)"/></g>`,1.23);
    animate(el.querySelector('.strike'),[{opacity:0,transform:'translate(44px,-45px)'},{opacity:1,transform:'none',offset:.41},
      {opacity:0,transform:'translate(-63px,55px)'}],369,123);
    for (const [i,card] of el.querySelectorAll('.sealed-card').entries()) {
      animate(card,[{opacity:1,transform:'none',offset:.33},{opacity:0,transform:'translateY(63px) rotate(18deg)'}],309,254+i*48);
    }
    glints(el,[[123,72,.85],[71,102,1.25]],210);
  }

  function openingGate(id,to) {
    const el=seatArt(id,'opening-gate',`
      <g class="sun">
        <circle cx="100" cy="94" r="56" fill="url(#abyss-ruby)" stroke="#ffcd6b" stroke-width="4"/>
        <path d="M43 117H157M24 128H176M19 140H181" stroke="#ffd38a" stroke-width="5"/>
        <path d="M54 113L99 64 150 113Z" fill="#29416a"/><path d="M82 82L99 64 119 84 103 80 95 88Z" fill="#fff7d6"/>
      </g>
      ${[1,-1].map(side=>`<g class="gate"><g transform="translate(100 0) scale(${side} 1)">
        <path d="M-60 49H0V152H-60Z" fill="#781c27" stroke="#ffb256" stroke-width="4"/>
        <path d="M-50 56V147M-37 56V147M-24 56V147M-11 56V147" stroke="#d74524" stroke-width="6"/>
        <circle cx="-13" cy="100" r="6" fill="url(#fx-gold)"/></g></g>`).join('')}
      <g>
        <path d="M46 155L51 37H149L154 155M23 61H177" stroke="#491a2b" stroke-width="21"/>
        <path d="M46 155L51 37H149L154 155M23 61H177" stroke="#fa4f26" stroke-width="13"/>
        <path d="M8 16Q100 39 192 16L179 39Q100 49 21 39Z" fill="#24182e" stroke="url(#fx-gold)" stroke-width="4"/>
        <path d="M88 39H112V70H88ZM33 143H60V160H33ZM140 143H167V160H140Z" fill="#24192c" stroke="#ffc25d" stroke-width="3"/>
        <path d="M100 44L106 55 100 65 94 55Z" fill="#ffeaaa"/>
      </g>`,1.23);
    animate(el.querySelector('.sun'),[{transform:'translateY(33px) scale(.35)'},{transform:'none'}],340,95);
    for (const [i,gate] of el.querySelectorAll('.gate').entries()) {
      animate(gate,[{transform:'none',opacity:1,easing:'ease-in-out'},
        {transform:`translateX(${i?58:-58}px) scaleX(.08)`,opacity:0}],295,80);
    }
    glints(el,[[100,51,1.3],[44,67,.9],[151,67,.9]],310);
    pulse(to,'#ffbe56',360);
  }

  function blossom(id,cue) {
    const petal='<use href="#fx-sakura"/>';
    skillFlight(cue.healer,id,'#ff9b7e',`<g transform="rotate(90) scale(.7)">${petal}</g>`);
    const el=seatArt(id,'blossom',`
      ${Array.from({length:5},(_,i)=>`<g class="petal"><g transform="translate(100 100) rotate(${72*i}) scale(1.55)">${petal}</g></g>`).join('')}
      <path class="cross" d="M100 75V125M75 100H125" stroke="#962c3d" stroke-width="19"/>
      <path class="cross" d="M100 75V125M75 100H125" stroke="#fff9bd" stroke-width="12"/>`,1.07);
    seatHealth(id,1);
    for (const [i,part] of el.querySelectorAll('.petal').entries()) {
      animate(part,[{opacity:0,transform:'rotate(-75deg) scale(.05)'},{opacity:1,transform:'scale(1.12)',offset:.72},
        {transform:'none'}],270,175+i*30);
    }
    for (const line of el.querySelectorAll('.cross')) animate(line,[{opacity:0},{opacity:1}],100,265);
    glints(el,[[100,70,1],[132,98,.75]],390);
  }

  function bearHit(id,cue) {
    if (cue.label==='无效') {
      const crest=seatArt(id,'sun-crest',`
        <g class="rays">
          <circle cx="100" cy="100" r="71" fill="#731e22" stroke="url(#fx-brass)" stroke-width="6"/>
          ${Array.from({length:12},(_,i)=>`<path transform="rotate(${30*i} 100 100)" d="M100 77Q73 38 100 14Q127 38 100 77"
            fill="url(#fx-gold)" stroke="#7c3925" stroke-width="2"/>`).join('')}
          <circle cx="100" cy="100" r="37" fill="url(#abyss-ruby)" stroke="#fff3b4" stroke-width="5"/>
          <path d="M78 86Q100 106 122 86Q100 138 78 86" fill="#ffeb91"/>
        </g>
        <g class="halo"><circle cx="100" cy="100" r="68" stroke="#fff4ca" stroke-width="6"/></g>`,1.18);
      animate(crest.querySelector('.rays'),[{transform:'rotate(-120deg) scale(0)',easing:'ease-out'},
        {transform:'rotate(0deg) scale(1.07)',offset:.46},{transform:'rotate(18deg) scale(.93)'}],635);
      animate(crest.querySelector('.halo'),[{transform:'scale(.5)',opacity:1},{transform:'scale(1.6)',opacity:0}],330,223);
      glints(crest,[[92,26,1.2],[160,88,1],[47,130,1]],256);
      return;
    }
    skillFlight(cue.protectedSeat,id,'#ff7b35','<path fill="#ffbb46" stroke="#fff5a9" stroke-width="3" d="M-57-14L2-8 42 0 2 12-56 19-29 3Z"/>');
    const el=seatArt(id,'bear-hit',`
      <g class="halo"><circle cx="100" cy="100" r="67" fill="#480c31c9" stroke="url(#fx-gold)" stroke-width="7"/>
        <path d="M62 85Q100 108 138 85Q101 151 62 85" fill="#ffbe46"/></g>
      <g class="blade"><use href="#fx-katana"/></g><g class="blade"><use href="#fx-katana"/></g>
      <g class="hit"><use href="#flurry-hit" transform="translate(100 100) scale(.85)"/></g>`,1.28);
    animate(el.querySelector('.halo'),[{opacity:0,transform:'scale(.35)'},{opacity:1,transform:'none',offset:.38},
      {opacity:0,transform:'scale(.45)'}],480,145);
    for (const [i,blade] of el.querySelectorAll('.blade').entries()) {
      const side=i?1:-1;
      animate(blade,[{opacity:0,transform:`translateX(${side*80}px) rotate(${side*110}deg)`},
        {opacity:1,transform:`rotate(${side*44+5}deg)`,offset:.42},
        {transform:`rotate(${side*38+5}deg)`,offset:.7},
        {transform:`rotate(${side*33+5}deg)`}],550,65);
    }
    animate(el.querySelector('.hit'),[{opacity:0,transform:'scale(.1)'},{opacity:1,transform:'scale(1)',offset:.3},
      {opacity:0,transform:'scale(1.55)'}],230,264);
    glints(el,[[63,60,1],[133,62,1]],365);
  }

  // 伏在柴堆上的刀只露一段刃。觉醒后，同一把刀出鞘斜斩或横架格挡。
  function endure(id) {
    const el=seatArt(id,'endure',`
      <g><path d="M23 141L162 104M39 98L178 138M54 151L145 97" stroke="#431933" stroke-width="23"/>
        <path d="M23 141L162 104M39 98L178 138M54 151L145 97" stroke="#bc6335" stroke-width="14"/>
        <path d="M23 141L162 104M39 98L178 138M54 151L145 97" stroke="#ffbe6b" stroke-width="3"/></g>
      ${[60,100,140].map(x=>`<g class="ember"><path transform="translate(${x} 130)" d="M0 8Q-34-9-15-57L-6-39Q13-51 8-91Q52-8 0 8" fill="#ff5231" stroke="#ffba55" stroke-width="4"/>
        <path transform="translate(${x} 130)" d="M0 4Q-19-6 9-47Q24-8 0 4" fill="#ffe784"/></g>`).join('')}
      <g class="sheathed"><use href="#fx-katana"/><path d="M88 99Q146 94 190 81" stroke="#ffbb63" stroke-width="20"/>
        <path d="M88 99Q146 94 190 81" stroke="#371534" stroke-width="14"/></g>`,1.2);
    for (const [i,fire] of el.querySelectorAll('.ember').entries()) {
      animate(fire,[{transform:'scaleY(.15)'},{transform:'skewX(-6deg)'},{transform:'scaleY(.63) skewX(6deg)'},
        {transform:'scaleY(1.12)'},{transform:'scaleY(.45)'}],565,i*58);
    }
    animate(el.querySelector('.sheathed'),[{transform:'translateY(-45px) rotate(-24deg)'},{transform:'rotate(-9deg)',offset:.47},
      {transform:'rotate(-16deg)'}],480);
    glints(el,[[57,111,.7],[83,98,1.25]],230);
  }

  function foxMask(id,disguise,oiran=false) {
    const el=seatArt(id,'fox-mask',`
      <g class="smoke">
        ${[1,-1].map(s=>`<path transform="translate(100 100) scale(${s} 1)" d="M4 60Q92 62 71-8Q66-27 94-45Q85-28 96-2Q113 54 4 60" fill="#b261fb" stroke="#fbc3ff" stroke-width="3"/>`).join('')}
      </g>
      <g class="mask">
        <path d="M36 88L27 18Q55 21 75 44Q100 35 125 44Q145 21 173 18L164 88Q161 125 113 155L100 161 87 155Q39 125 36 88Z" fill="#fff4d9" stroke="#571a43" stroke-width="6"/>
        ${[1,-1].map(s=>`<g transform="translate(100 0) scale(${s} 1)">
          <path d="M40 51L65 29 57 70ZM18 73L52 60 38 74ZM19 126Q56 112 61 86L55 115Z" fill="#c41841"/>
          <path d="M8 107Q12 83 50 81Q35 108 8 107" fill="#2c1536"/>
          <path d="M17 99L32 88 26 101Z" fill="#fbd06d"/>
          <path d="M0 135L15 131 0 144" fill="#7d1733"/></g>`).join('')}
        <path d="M100 47L112 71 100 91 88 71Z" fill="url(#abyss-ruby)"/>
      </g>
      ${oiran?'<g class="headpiece"><path d="M21 102L149 39L170 44Z" fill="url(#fx-gold)"/><use href="#oiran-peony" transform="translate(143 50) scale(.7)"/></g>':''}
      ${disguise?'<g class="reveal"><circle cx="100" cy="94" r="57" fill="#522361" stroke="url(#fx-gold)" stroke-width="7"/><text x="100" y="120" text-anchor="middle" font-size="78" font-weight="bold" fill="#fff4d7">内</text></g>':''}`,1.23);
    animate(el.querySelector('.smoke'),[{transform:'scale(.45) rotate(-30deg)'},{transform:'scale(1.05)',opacity:1,offset:.6},
      {transform:'translateY(-34px)',opacity:0}],690);
    animate(el.querySelector('.mask'),disguise ? [
      {transform:'none'},{transform:'none',offset:.47},{transform:'scaleX(0)',opacity:1,offset:.9},{opacity:0,transform:'scaleX(0)'}
    ] : [{transform:'translateY(-38px) scale(1.35)',opacity:0},{transform:'scale(.93)',opacity:1,offset:.62},{transform:'none'}],380);
    if (oiran) animate(el.querySelector('.headpiece'),[{transform:'rotate(13deg)'},{opacity:1,transform:'none',offset:.45},
      {transform:'translateY(63px) rotate(-34deg)',opacity:0}],473);
    if (disguise) animate(el.querySelector('.reveal'),[{transform:'scaleX(0)'},{transform:'scaleX(1.12)'},{transform:'none'}],210,340);
    glints(el,disguise?[[62,55,.8],[149,110,1]]:[[77,94,1.2],[123,94,1.2]],disguise?475:275);
  }

  function frenzyCut(id,cue) {
    const block=cue.kind==='dodge';
    const color=block?'#72efff':'#ff629f';
    skillFlight(block?cue.guard:cue.source,id,color,
      '<path d="M-60 11Q-2 6 48-16Q14 12-60 11" fill="currentColor" stroke="#fff6c6" stroke-width="3"/>');
    const el=seatArt(id,'frenzy-cut',`
      <g class="arc flare" color="${color}">
        <path d="M10 165Q134 98 180 9Q150 113 10 165" fill="currentColor" stroke="#fff6cc" stroke-width="3"/>
        <path d="M39 162Q157 97 174 49" stroke="currentColor" stroke-width="4"/>
      </g>
      <g class="blade"><use href="#fx-katana"/></g>
      <g class="hit"><use href="#flurry-hit" transform="translate(100 100) scale(.78)"/></g>`,1.28);
    animate(el.querySelector('.blade'),block ? [
      {opacity:0,transform:'translateY(64px) rotate(63deg)'},{opacity:1,transform:'rotate(-8deg)',offset:.39},
      {transform:'translateY(10px) rotate(12deg)',offset:.56},{transform:'rotate(4deg)'}
    ] : [
      {opacity:0,transform:'translate(48px,-46px) rotate(-87deg)'},{opacity:1,transform:'rotate(-38deg)',offset:.46},
      {transform:'translate(-33px,35px) rotate(9deg)',opacity:0}
    ],475,130);
    animate(el.querySelector('.arc'),block ? [
      {opacity:0,transform:'rotate(36deg) scale(.3)'},{opacity:1,transform:'rotate(36deg)',offset:.4},
      {opacity:0,transform:'translateY(-56px) rotate(36deg)'}
    ] : [
      {opacity:0,clipPath:'inset(0 0 100% 0)'},{opacity:1,clipPath:'inset(0 0 0 0)',offset:.43},
      {opacity:0,clipPath:'inset(100% 0 0 0)'}
    ],410,245);
    animate(el.querySelector('.hit'),[{opacity:0,transform:'scale(.2)'},{opacity:1,transform:'scale(1.3)',offset:.3},
      {opacity:0,transform:'scale(.7) rotate(30deg)'}],210,307);
    glints(el,[[65,101,1],[143,83,.8]],352);
  }

  const pearl='<circle r="21" fill="url(#fx-pearl)" stroke="#f7fffc" stroke-width="2"/>';
  function tideBubbles(el) {
    const svg=el.querySelector('svg');
    for (let i=0;i<8;i++) {
      const x=[28,164,44,187,16,151,35,176][i];
      svg.insertAdjacentHTML('beforeend',`<circle cx="${x}" cy="${154-(i*31)%78}" r="${4+i%4}"
        fill="#87eeff66" stroke="#e2ffff" stroke-width="2"/>`);
      animate(svg.lastElementChild,[{opacity:0,transform:'none'},
        {opacity:1,offset:.35},{opacity:0,transform:`translate(${i%2?16:-12}px,-${62+i*3}px)`}],515,41+i*26);
    }
  }

  function coexistTide(id,from) {
    skillFlight(from,id,'#47f5ea','<use href="#fx-koi"/>');
    const el=seatArt(id,'coexist-tide',`
      <g class="fish">
        ${['#ff986c','#2fcbeb'].map((color,i)=>`<g color="${color}" transform="rotate(${180*i} 100 100)">
          <path d="M30 129Q8 32 107 40Q21 55 30 129" fill="currentColor" stroke="#efffff" stroke-width="2"/>
          <use href="#fx-koi" transform="translate(123 46) rotate(24)"/></g>`).join('')}
      </g>
      <g class="gem"><g transform="translate(100 100)">${pearl}</g></g>`,1.22);
    animate(el.querySelector('.fish'),[{opacity:0,transform:'rotate(-235deg) scale(.38)',easing:'ease-out'},
      {opacity:1,transform:'rotate(-18deg)',offset:.55},{transform:'rotate(62deg)'}],635,105);
    animate(el.querySelector('.gem'),[{transform:'scale(0)'},{transform:'scale(1.45)'},{transform:'none'}],270,234);
    glints(el,[[95,90,1.15],[131,134,.7]],315);
    tideBubbles(el);
  }

  function ambush(id,from) {
    // 反方向的黑箭从新增目标射回，落点只表示出杀，不预判是否命中。
    skillFlight(from,id,'#ed4469',
      '<path d="M-62 0H16" stroke="#39213e" stroke-width="9"/><path d="M-51 0H17" stroke="#ffcd81" stroke-width="3"/><path d="M54 0L3-18 14 0 3 18Z" fill="#27152f" stroke="#ffbd83" stroke-width="3"/>');
    const el=seatArt(id,'ambush',`
      <g class="sight" stroke="#ff6a88" stroke-width="5">
        <circle cx="100" cy="100" r="54" fill="#3d0e32aa"/>
        <path d="M100 24V61M100 139V176M24 100H61M139 100H176" stroke="#ffe0b1"/>
      </g>
      <g class="arrow" stroke="#ffbf88" stroke-width="3">
        <path d="M86 112L156 42" stroke="#261137" stroke-width="12"/><path d="M86 112L157 41" stroke-width="4"/>
        <path d="M53 145L73 81 91 106 118 125Z M124 70L130 36 165 10 156 41 188 34 160 66Z" fill="#46183c"/>
        <path d="M53 145L91 106 118 125Z" fill="#ff3361"/></g>`,1.19);
    animate(el.querySelector('.sight'),[{transform:'rotate(-50deg) scale(1.45)',opacity:0},
      {transform:'none',opacity:1,offset:.54},{opacity:0,transform:'scale(.75)'}],565,70);
    animate(el.querySelector('.arrow'),[{transform:'translate(53px,-53px)',opacity:0,easing:'ease-in'},
      {transform:'translate(-6px,6px)',opacity:1,offset:.53},{transform:'none'}],360,172);
    glints(el,[[67,129,1.3],[146,57,.65]],358);
  }

  function reform(id,cue) {
    const peace=cue.kind==='status', heal=cue.choice==='heal';
    const gift=heal ? '<path d="M100 98C31 58 83 30 100 57C117 30 169 58 100 98" fill="url(#abyss-ruby)" stroke="#fff9d2" stroke-width="4"/>' :
      [-18,18].map(a=>`<g transform="rotate(${a} 100 100)"><rect x="81" y="39" width="38" height="54" rx="4" fill="#fff0c8" stroke="#673975" stroke-width="3"/><path d="M100 48L113 65 100 82 87 65Z" fill="#cb3c69"/></g>`).join('');
    if (peace && id!==cue.beneficiary) skillFlight(id,cue.beneficiary,'#66fff0',pearl);
    const el=seatArt(id,'reform',`
      ${[1,-1].map(s=>`<g class="shell"><g transform="translate(100 145) scale(${s} 1)">
        <path d="M0 0L-78-61Q-93-85-64-91Q-64-117-33-112Q-23-132 0-120Z"
          fill="url(#fx-pearl)" stroke="#fff1cb" stroke-width="4"/>
        <path d="M0-3L-64-91M0-3L-33-112" stroke="#a16cbd" stroke-width="4"/></g></g>`).join('')}
      <g class="gift">${peace?gift:'<path d="M97 24L81 81 112 70 98 131" stroke="#952046" stroke-width="10"/>'}</g>
      <g class="gem"><g transform="translate(100 117)">${pearl}</g></g>
      ${cue.kind==='loss'?'<g class="cost"><path d="M100 39C94 62 66 80 70 105A31 31 0 0 0 130 105C134 80 106 62 100 39" fill="url(#abyss-ruby)" stroke="#fff7c4" stroke-width="4"/><path d="M84 107Q79 97 95 79" stroke="#fff" stroke-width="5"/></g>':''}
      ${cue.kind==='move'?[-1,1].map(side=>`<g class="cost"><g transform="rotate(${side*16} 100 94)">
        <rect x="78" y="47" width="44" height="65" rx="6" stroke="#ffd695" stroke-width="4" fill="#102932"/>
        <path d="M100 59L115 78 100 97 85 78Z" stroke="#ffcf80" stroke-width="3"/></g></g>`).join(''):''}
      <path d="M23 114Q100 149 177 114Q101 204 23 114Z" fill="url(#fx-jade)" stroke="#fff3d0" stroke-width="4"/>`,1.21);
    if (cue.kind==='loss') seatHealth(id,-cue.amount);
    for (const [i,half] of el.querySelectorAll('.shell').entries()) {
      const dir=i?1:-1;
      animate(half,peace ? [
        {transform:'translateY(40px) scaleY(.12)'},{transform:'none',offset:.67},{transform:'scaleY(.96)'}
      ] : [{transform:'none',opacity:1},{transform:'none',opacity:1,offset:.48},
        {transform:`translate(${dir*44}px,24px) rotate(${dir*35}deg)`,opacity:0}],540);
    }
    animate(el.querySelector('.gift'),peace ? [
      {opacity:0,transform:'translateY(55px) scale(.3)'},{opacity:1,transform:'none',offset:.62},{transform:'translateY(-16px)'}
    ] : [{opacity:0},{opacity:1},{opacity:0}],380,165);
    animate(el.querySelector('.gem'),peace?[{transform:'scale(.1)'},{transform:'none'}]:
      [{transform:'none'},{transform:'translateY(48px)',opacity:0}],255,peace?104:245);
    for (const [i,part] of el.querySelectorAll('.cost').entries()) {
      const x=cue.kind==='loss'?0:i?1:-1;
      animate(part,[{opacity:0,transform:'scale(.35) translateY(-58px)'},{opacity:1,transform:'none',offset:.37},
        {opacity:1,transform:`translate(${x*37}px,${x?-10:24}px) rotate(${x*25}deg)`,offset:.75},
        {opacity:0,transform:`translate(${x*68}px,45px) rotate(${x*42}deg)`}],420,261);
    }
    if (peace) {
      pulse(cue.beneficiary,'#8ffff4',295);
      glints(el,[[89,107,.9],[140,49,.8]],273);
    }
    tideBubbles(el);
  }

  // 五档。云从牌心向两边卷开，闪电只在发力的一刻出现。
  const cloudWings=`<g class="wisps"><use href="#dawn-curl"/><use href="#dawn-curl" transform="translate(200 0) scale(-1 1)"/></g>`;
  const hakiFlash=`<g class="haki"><use href="#dawn-spark"/><use href="#dawn-spark" transform="rotate(180 100 100)"/></g>`;
  function uncoil(el,delay=0) {
    animate(el.querySelector('.wisps'),[
      {transform:'translateY(33px) scale(.25,.18)',opacity:0},
      {transform:'translateY(15px) scale(1,.65)',opacity:1,offset:.32,easing:'ease-out'},
      {transform:'rotate(9deg)',opacity:1,offset:.7},
      {transform:'translateY(-22px) rotate(18deg) scale(.97,1.2)',opacity:0}
    ],610,delay);
    const bolt=el.querySelector('.haki');
    if (bolt) animate(bolt,[{opacity:0,transform:'scale(.35)'},{opacity:1,transform:'scale(1)',offset:.23},
      {opacity:1,transform:'rotate(12deg) scale(.95)',offset:.46},{opacity:0,transform:'rotate(18deg)'}],305,delay+140);
  }

  // 只让牌背挣断锁链。选定锦囊后再从云中打出公开的牌面。
  function breakChains(id) {
    const chains=[0,1].map(i=>`<g class="chain"><g transform="${i?'translate(200 0) scale(-1 1)':''}">
      <g stroke="#342343" stroke-width="12">
        <path d="M94 106H78A10 10 0 0 1 78 86H94M68 96H45M54 96Q54 106 44 106H27A10 10 0 0 1 27 86H44Q54 86 54 96Z M36 96H13"/>
        <path d="M94 106H78A10 10 0 0 1 78 86H94M54 96Q54 106 44 106H27A10 10 0 0 1 27 86H44Q54 86 54 96Z" stroke="url(#fx-steel)" stroke-width="7"/>
        <path d="M68 96H45M36 96H13" stroke="#e8ebff" stroke-width="6"/>
      </g></g></g>`).join('');
    const el=seatArt(id,'free-card',`
      <g class="leap">
        <rect x="63" y="43" width="74" height="103" rx="8" fill="#3d2055" stroke="url(#fx-gold)" stroke-width="5"/>
        <rect x="70" y="50" width="60" height="89" rx="4" stroke="#ffdc83" stroke-width="2"/>
        <circle cx="100" cy="94" r="24" stroke="#fff5af" stroke-width="8" stroke-dasharray="3.14 6.28"/>
        <circle cx="100" cy="94" r="17" fill="url(#dawn-gold)" stroke="#fff0a2" stroke-width="2"/>
      </g>${cloudWings}${chains}
      <g class="snap"><use href="#fx-gleam" transform="translate(100 96) scale(3.6)"/></g>`,1.34);
    animate(el.querySelector('.leap'),[{transform:'scale(.85,1.1)'},{transform:'translateY(17px) scale(1.1,.64)',offset:.22},
      {transform:'translateY(-19px) rotate(13deg) scale(.9,1.12)',offset:.49,easing:'ease-out'},
      {transform:'rotate(-8deg)',offset:.8},{transform:'translateY(-12px) rotate(-4deg)'}],676);
    for (const [i,chain] of el.querySelectorAll('.chain').entries()) {
      const sign=i?1:-1;
      animate(chain,[{transform:'scale(.85,1)'},{transform:'scale(1.04,1)',offset:.25},
        {transform:'none',offset:.44,opacity:1},{transform:`translate(${sign*53}px,34px) rotate(${sign*25}deg)`,opacity:0}],402);
    }
    animate(el.querySelector('.snap'),[{opacity:0,transform:'scale(.1)'},{opacity:1,transform:'none',offset:.29},
      {opacity:0,transform:'rotate(35deg) scale(.3)'}],234,140);
    uncoil(el,125);
    glints(el,[[66,54,1.2],[138,88,.86],[55,121,.7]],310);
  }

  // 免疫只在本席消解冲击。橡胶两端固定，凹陷最深时散开电光。
  function rubberRebound(id) {
    const el=seatArt(id,'sun-bounce',`
      ${cloudWings}${hakiFlash}
      <g class="rubber">
        <path d="M19 78Q100 206 181 78Q100 242 19 78Z" fill="url(#dawn-vapor)" stroke="#fff3de" stroke-width="5"/>
        <path d="M41 113Q100 191 159 113" stroke="#bf9edc" stroke-width="5"/>
        <path d="M54 142Q100 185 146 142" stroke="#ffe69e" stroke-width="3"/>
      </g>
      <g class="impact">
        <path d="M63 51L69 75M100 21V49M137 51L131 75" stroke="#ffeda1" stroke-width="5"/>
        <path d="M100 142L87 119L55 127L65 98L45 82L80 83L92 56L109 81L144 65L135 94L155 118L119 117Z" fill="#ae1731" stroke="#421536" stroke-width="4"/>
        <path d="M100 137L91 110L68 117L76 98L60 88L86 91L93 69L106 90L136 77L125 98L141 113L114 111Z" fill="url(#dawn-gold)"/>
        <path d="M98 82L104 99L124 95L107 105L101 123L96 107L80 101L96 99Z" fill="#fff"/>
      </g>`,1.37);
    const band=el.querySelector('.rubber');
    band.style.transformOrigin='100px 78px';
    animate(band,[{transform:'scale(.4,.09)'},{transform:'scaleY(.16)',offset:.26},
      {transform:'none',offset:.48,easing:'ease-out'},{transform:'scaleY(-.26)',offset:.7},
      {transform:'scaleY(.26)',offset:.84,opacity:1},{transform:'scaleY(.1)',opacity:0}],660);
    animate(el.querySelector('.impact'),[{transform:'translateY(-78px) scale(.47)',opacity:0},
      {transform:'translateY(-45px) scale(.78)',opacity:1,offset:.29},
      {transform:'scale(1.04,1)',offset:.48},{transform:'translateY(-31px) scale(1.16,.73)',offset:.62,opacity:1},
      {transform:'translateY(-87px) rotate(-15deg) scale(.46)',opacity:0}],660);
    uncoil(el,48);
    glints(el,[[38,67,1.22],[155,61,1.3],[104,36,.95]],359);
  }

  // 收势时鼓声向内收束，体力流失沿用实际结算值。
  function liberationDrum(id,cue) {
    const spent=cue.kind==='loss';
    const el=seatArt(id,'sun-drum',`
      <g class="echo" stroke="${spent?'#ded4ff':'#ffcf62'}" stroke-width="4">
        <circle cx="100" cy="96" r="90"/><circle cx="100" cy="96" r="79" stroke-width="7" stroke-dasharray="5 11"/>
      </g>
      ${cloudWings}
      <g class="drum">
        <path d="M45 81V112C45 164 155 164 155 112V81" fill="${spent?'#462552':'#b22132'}" stroke="#431832" stroke-width="6"/>
        <path d="M47 98L56 134L70 113L85 146L100 116L116 146L131 113L145 132L154 98M48 122C64 158 136 158 152 122" stroke="url(#fx-gold)" stroke-width="5"/>
        <ellipse cx="100" cy="83" rx="58" ry="46" fill="#512136" stroke="url(#fx-gold)" stroke-width="5"/>
        <ellipse cx="100" cy="83" rx="52" ry="40" stroke="#ffeac0" stroke-dasharray="1 10" stroke-width="4"/>
        <ellipse cx="100" cy="83" rx="47" ry="35" fill="${spent?'url(#dawn-vapor)':'url(#dawn-gold)'}"/>
        <path d="M74 77Q79 66 88 74M112 74Q121 66 126 77" stroke="#52162e" stroke-width="4"/>
        <path d="M68 84Q100 97 132 84C122 118 78 118 68 84Z" fill="#fffaf0" stroke="#6f2032" stroke-width="3"/>
        <path d="M84 90L87 104M100 91V107M116 90L113 104" stroke="#c28073" stroke-width="2"/>
      </g>`,1.35);
    seatHealth(id,spent?-cue.amount:cue.amount);
    uncoil(el,spent?110:0);
    const echo=el.querySelector('.echo'),drum=el.querySelector('.drum');
    if (spent) {
      animate(drum,[{transform:'scale(1.08)'},{transform:'translateY(-8px) scale(.88,1.06)',offset:.42,opacity:1},
        {transform:'translateY(32px) scale(1.04,.39)',offset:.76},{transform:'translateY(52px) scale(.4,.1)',opacity:0}],646);
      animate(echo,[{transform:'scale(1)',opacity:1},{transform:'scale(.35)',opacity:0}],520);
    } else {
      animate(drum,[{transform:'scale(.4)'},{transform:'scale(1)',offset:.19},
        {transform:'translateY(14px) scale(1.18,.56)',offset:.33},
        {transform:'translateY(-9px) scale(.92,1.2)',offset:.45,easing:'ease-out'},
        {transform:'scale(1.09,.87)',offset:.62},{transform:'scale(.97,1.07)',offset:.75},{transform:'none'}],650);
      animate(echo,[{transform:'scale(.4)',opacity:1},{transform:'rotate(25deg)',opacity:.84,offset:.68},
        {transform:'rotate(35deg) scale(1.05)',opacity:0}],245,176).effect.updateTiming({iterations:2});
      glints(el,[[39,69,1],[153,100,1.3],[119,41,.9]],286);
    }
  }

  function conviction(id,cue) {
    const el=seatArt(id,'iron-fist',`
      ${cloudWings}${hakiFlash}
      <g class="knuckles">
        <path d="M64 131L48 95Q41 77 54 72L57 62Q61 51 75 55Q82 37 98 45Q110 34 122 49Q137 45 142 62L152 91Q156 99 144 111L128 132V142L74 151Z"
          fill="#221527" stroke="#ff5446" stroke-width="5"/>
        <path d="M56 77L63 60Q68 53 77 62L84 79Q76 87 67 85L63 80ZM80 57Q88 42 99 53L104 74Q93 85 86 75ZM102 50Q111 40 120 53L126 71Q117 81 108 74ZM125 56Q136 49 140 70L141 82L130 72Z" fill="url(#hormone-satin)"/>
        <path d="M52 90Q51 78 63 80L81 88Q108 73 119 85Q125 96 101 108L111 123Q93 113 84 130Q75 138 66 128Z" fill="#35132c" stroke="#d92a42" stroke-width="3"/>
        <path d="M58 87L79 94L100 85L86 100L67 102ZM130 89L145 85L125 118L114 111ZM88 138L120 130L125 138L80 146Z" fill="#bb2439"/>
        <path d="M63 68L68 60L74 65M86 56L92 50L97 54M109 51L115 48L120 54M93 87L108 83" stroke="#ffc2a1" stroke-width="4"/>
      </g>`,1.32);
    seatTag(id,'dawn','减伤 '+(cue.count??cue.amount),95,true,670);
    const empty=cue.kind==='status';
    animate(el.querySelector('.knuckles'),[
      {transform:empty?'translateY(55px) rotate(-24deg) scale(.52)':'translate(42px,-42px) rotate(38deg) scale(.45)'},
      {transform:'translateY(-6px) rotate(-6deg) scale(1.17)',offset:.34,easing:'ease-out'},
      {transform:'scale(.96)',offset:.54},{transform:'translateY(-5px) rotate(-3deg) scale(1.04)'}
    ],630);
    uncoil(el,42);
    glints(el,[[87,43,.96],[138,72,1.12]],193);
  }

  function protectCrew({from,protectedSeat}) {
    if (protectedSeat==null || protectedSeat===from) return;
    const hat=`<g class="hat" stroke="#853c26" stroke-width="3">
        <ellipse cx="100" cy="108" rx="81" ry="23" fill="url(#fx-gold)" stroke="#fff4bf" stroke-width="5"/>
        <ellipse cx="100" cy="108" rx="73" ry="18" stroke-dasharray="2 6"/>
        <path d="M52 100C51 24 149 24 148 100Q100 123 52 100Z" fill="url(#dawn-gold)"/>
        <path d="M63 76Q104 87 138 74M72 63Q98 69 128 61" stroke-dasharray="4 5" stroke="#d4872c"/>
        <path d="M73 59Q57 88 87 96Q58 96 57 87Q58 72 73 59M116 50Q148 65 141 93L121 95Q136 76 116 50Z" fill="#df792a" stroke="none"/>
        <path d="M70 73L79 61M78 75L84 64M118 76L123 68M125 78L130 71" stroke="#fff2bb" stroke-width="2"/>
        <path d="M53 82Q100 97 147 82L149 102Q100 118 51 102Z" fill="url(#hormone-satin)"/>
      </g>`;
    const tip=skillFlight(from,protectedSeat,'#ffc04b',`<g transform="translate(-61 -54) scale(.61)">${hat}</g>`);
    tip.style.offsetRotate='0deg';
    animate(tip,[{transform:'rotate(-21deg)'},{transform:'rotate(19deg)'},{transform:'rotate(-12deg)'}],326);
    const el=seatArt(protectedSeat,'crew-hat',`
      <g class="cover">
        <path d="M30 123A70 70 0 0 1 170 123Q166 161 100 173Q34 161 30 123Z" fill="#ffcc572f" stroke="#ffec92" stroke-width="3"/>
        <path d="M44 134Q57 154 100 161Q143 154 156 134" stroke="#fff5d7" stroke-width="4"/>
      </g>
      ${cloudWings}
      ${hat}`,1.31);
    animate(el.querySelector('.hat'),[{opacity:0,transform:'translateY(-68px) rotate(-32deg) scale(.45)'},
      {opacity:1,transform:'translateY(8px) rotate(5deg) scale(1.08,.87)',offset:.51},
      {transform:'translateY(-5px) rotate(-6deg)'},{transform:'none'}],392,174);
    animate(el.querySelector('.cover'),[{transform:'scale(.24,.1)',opacity:0},{transform:'none',opacity:1,offset:.44},
      {transform:'scale(1.1)',opacity:0}],395,338);
    uncoil(el,156);
    glints(el,[[43,94,.95],[128,54,1],[151,118,1.24]],356);
  }

  // 体尾藏在脸后，双臂各绕自己的肩向上或向下摆，吐舌只用于飞行和炸弹。
  function hollow(tongue=false) {
    return `<g class="hollow">
      <g class="tail" opacity=".77">
        <path d="M66 94C72 168 149 116 119 173C178 136 113 135 135 91Z" fill="url(#hollow-mist)" stroke="#eeffff" stroke-width="3"/>
        <path d="M80 119C98 140 134 122 136 148C141 122 99 135 80 119" fill="#fff"/>
      </g>
      <g opacity=".82">
        <g class="wing"><use href="#hollow-arm"/></g>
        <g class="wing"><use href="#hollow-arm" transform="translate(200 0) scale(-1 1)"/></g>
      </g>
      <use href="#hollow-face"/>
      ${tongue?`<path class="tongue" d="M94 100Q101 110 98 121C96 139 117 135 114 119Q112 107 106 100Q100 102 94 100Z" fill="#f881a8" stroke="#7a244d" stroke-width="2"/>
        <path d="M101 103Q106 110 106 121" stroke="#bd4274" stroke-width="1.8"/>`:''}
    </g>`;
  }

  function flutter(el,delay=0) {
    for (const [i,arm] of el.querySelectorAll('.wing').entries()) {
      arm.style.transformOrigin=(i?117:83)+'px 109px';
      animate(arm,[28,-14,12,-11,21].map(deg=>({transform:`rotate(${i?deg:-deg}deg)`})),637,delay);
    }
    animate(el.querySelector('.tail'),[{transform:'rotate(-16deg)'},{transform:'rotate(27deg) scale(.81,1.12)'},
      {transform:'rotate(-10deg)'}],650,delay);
  }

  function sendHollow(from,to,lit=false) {
    if (from===to) return;
    const tip=skillFlight(from,to,lit?'#ff623e':'#ed9cfb',`
      <g transform="translate(-50 -46) scale(.5)" stroke-linejoin="round">
        ${lit?'<circle cx="100" cy="88" r="72" fill="url(#dawn-gold)"/>':''}
        ${hollow(true)}
      </g>`);
    // 幽灵不沿轨迹倒转，向左飞时同样正脸朝向玩家。
    tip.style.offsetRotate='0deg';
    flutter(tip);
  }

  function ghostVerdict(owner,{protectedSeat,label}) {
    const id=protectedSeat??owner, block=label==='无效', flying=id!==owner;
    if (flying) sendHollow(owner,id);
    const effect=block?`<g class="sever" stroke="#b3ecff" stroke-width="2">
        <path d="M23 163L85 96L92 109Z" fill="#191337"/>
        <path d="M177 20L115 94L108 81Z" fill="#191337"/>
      </g>`:`<g class="gem">
        <circle cx="100" cy="99" r="22" fill="url(#abyss-ruby)" stroke="#ffede3" stroke-width="3"/>
        <path d="M100 112Q77 94 91 91Q97 90 100 96Q103 90 109 91Q123 94 100 112Z" fill="#fff6d6"/>
      </g>`;
    const el=seatArt(id,'ghost-verdict',`
      <g class="orbit" stroke="${block?'#9eeaff':'#ffb1d8'}">
        <circle cx="100" cy="95" r="62" fill="${block?'#2a146eb5':'#c7247970'}" stroke-width="4"/>
        <circle cx="100" cy="95" r="73" stroke-dasharray="2 10" stroke-width="5"/>
      </g>
      ${block ? effect+hollow() : hollow()+effect}`,1.35);
    const start=flying?228:0;
    flutter(el,start);
    animate(el.querySelector('.orbit'),[{transform:'scale(.4)',opacity:0},{transform:'rotate(29deg)',opacity:1,offset:.37},
      {transform:'rotate(105deg) scale(1.21)',opacity:0}],676-start,start);
    const spirit=el.querySelector('.hollow');
    if (block) {
      animate(spirit,[{transform:'rotate(-23deg) scale(.38)',opacity:0},
        {transform:'rotate(10deg) scale(1.06)',opacity:1,offset:.39},
        {transform:'rotate(-6deg) scale(1,.87)',offset:.6},{transform:'translateY(-23px) rotate(9deg)'}],702-start,start);
      for (const [i,half] of el.querySelectorAll('.sever path').entries()) {
        const d=i?1:-1;
        animate(half,[{transform:`translate(${d*35}px,${-d*36}px)`,opacity:0},
          {transform:'none',opacity:1,offset:.28},{transform:'none',opacity:1,offset:.32},
          {transform:`translate(${d*36}px,${d*15}px)`,opacity:0}],332,start+72);
      }
    } else {
      animate(spirit,[{transform:'translateY(44px) rotate(-26deg) scale(.36)'},
        {transform:'translateY(-9px) rotate(9deg) scale(1.08)',offset:.39},
        {transform:'rotate(-9deg)',offset:.68,opacity:1},{transform:'rotate(27deg) scale(.13)',opacity:0}],624);
      animate(el.querySelector('.gem'),[{transform:'scale(.1)',opacity:0},{transform:'scale(1.39)',opacity:1,offset:.54},
        {transform:'scale(.84)'}],326,400);
    }
    glints(el,[[47,62,1.1],[141,126,.7],[157,66,1.3]],start+195);
  }

  // 受伤后灵附在伤害来源上。与主动转移不同，不出现引线，也不失去技能。
  function hauntAttacker(id,sender) {
    sendHollow(sender,id);
    const el=seatArt(id,'spirit-gift',hollow(true),1.33);
    flutter(el,210);
    animate(el.querySelector('.hollow'),[{opacity:0,transform:'scale(.34)'},
      {opacity:1,transform:'rotate(-13deg) scale(1.04)',offset:.37},
      {transform:'rotate(11deg)',offset:.68},{transform:'translateY(21px) scale(.56,.26)',opacity:0}],504,225);
    pulse(id,'#e2aaff',307);
  }

  function loseGhost(id) {
    const el=seatArt(id,'ghost-departure',`
      <g class="seal" stroke="#ee98ff">
        <ellipse cx="100" cy="136" rx="68" ry="21" fill="#240a42ac" stroke-width="3"/>
        <ellipse cx="100" cy="136" rx="56" ry="14" stroke-dasharray="5 7" stroke-width="4"/>
      </g>${hollow()}`,1.25);
    flutter(el);
    animate(el.querySelector('.hollow'),[{transform:'translateY(24px) scale(.53)'},{transform:'rotate(14deg)',offset:.36},
      {transform:'translate(-21px,-20px) rotate(-15deg) scale(.87)',offset:.65,opacity:1},
      {transform:'translate(16px,-73px) rotate(17deg) scale(.23)',opacity:0}],632);
    animate(el.querySelector('.seal'),[{transform:'scale(.35)'},{transform:'none',offset:.42,opacity:1},
      {transform:'translateY(25px) scale(1.1,.35)',opacity:0}],668);
    glints(el,[[53,85,1],[137,64,1.1],[90,33,.85]],314);
  }

  function negativeSpirit(id) {
    const el=seatArt(id,'negative-spirit',`
      <g class="gloom" stroke="#c29dff" stroke-width="5">
        <path d="M41 31V77M64 13V53M143 22V66M164 37V100M26 54V95M181 53V76" stroke-dasharray="13 8"/>
      </g>
      <g class="fallen">
        ${[-22,0,22].map(deg=>`<g transform="rotate(${deg} 100 153)"><rect x="78" y="96" width="44" height="62" rx="6" fill="#2e1c4b" stroke="#debeff" stroke-width="3"/>
          <path d="M100 107L113 127L100 147L87 127Z" stroke="#bf91fa" stroke-width="3"/></g>`).join('')}
        <path d="M54 121H146" stroke="#461446" stroke-width="17"/>
        <path d="M54 121H146" stroke="#ff6c90" stroke-width="9"/>
      </g>${hollow()}`,1.33);
    flutter(el);
    const spirit=el.querySelector('.hollow');
    animate(spirit,[{transform:'translateY(-58px) scale(.48)'},{transform:'translateY(-26px) rotate(-8deg) scale(.82)',offset:.41},
      {transform:'translateY(26px) rotate(8deg) scale(1.03,.68)',offset:.78,opacity:1},{transform:'translateY(47px) scale(.78,.25)',opacity:0}],676);
    animate(el.querySelector('.gloom'),[{transform:'translateY(-25px)',opacity:0},{opacity:1,offset:.35},
      {transform:'translateY(41px)',opacity:.48}],626);
    animate(el.querySelector('.fallen'),[{transform:'translateY(-22px)'},{transform:'translateY(-8px)',offset:.4},
      {transform:'translateY(13px) scale(1.15,.75)',offset:.69},{transform:'translateY(6px) scale(.94)'}],615);
  }

  // 炸弹只把一枚灵送到目标。消极红判翻正才点火，幽灵仍可抵消接下来的伤害。
  function ghostFuse(id,sender) {
    const ignite=sender==null;
    const delay=ignite?694:0;
    if (!ignite) sendHollow(sender,id);
    const el=seatArt(id,'ghost-fuse',`
      <g class="shell">
        <path d="M100 49C103 4 145 52 151 20" stroke="#572041" stroke-width="10"/>
        <path d="M100 49C103 4 145 52 151 20" stroke="url(#fx-gold)" stroke-dasharray="3 4" stroke-width="7"/>
        <rect x="83" y="40" width="34" height="24" rx="6" fill="#321434" stroke="url(#fx-gold)" stroke-width="4"/>
        <circle cx="100" cy="102" r="53" fill="${ignite?'url(#vine-flame)':'url(#abyss-venom)'}" stroke="#ffe4d1" stroke-width="4"/>
        <circle cx="100" cy="102" r="46" stroke="#ffb6ce" stroke-width="4" stroke-dasharray="1 9"/>
        <use href="#hollow-face" y="21"/>
        <g transform="translate(151 20)"><g class="wick">
          <path d="M-24 -6L-9 -12L-4 -26L6 -11L21 -14L14 1L21 17L6 13L-3 25L-9 9L-25 13L-12 2Z" fill="#ff7533" stroke="#ffcd66" stroke-width="3"/>
          <use href="#fx-gleam"/>
        </g></g>
      </g>`,1.26,delay);
    const wick=el.querySelector('.wick'),shell=el.querySelector('.shell');
    if (ignite) {
      animate(wick,[{transform:'scale(.32)'},{transform:'rotate(40deg) scale(1.04)'},{transform:'rotate(90deg) scale(.6)'}],225,delay).effect.updateTiming({iterations:3});
      animate(shell,[{transform:'scale(.81)'},{transform:'scale(1.07) rotate(7deg)',offset:.3},
        {transform:'rotate(-9deg) scale(.94)',offset:.55},{transform:'scale(1.04)'},{transform:'rotate(5deg) scale(.94)'}],669,delay);
    } else {
      wick.remove();
      animate(shell,[{transform:'rotate(-24deg) scale(.28)',opacity:0},
        {transform:'translateY(7px) rotate(9deg) scale(1.08,.9)',offset:.37,opacity:1},
        {transform:'translateY(-6px) rotate(-5deg)',offset:.64},{transform:'none'}],459,222);
      glints(el,[[56,72,.97],[131,125,.75]],375);
    }
  }

  function ghostBlast(id,from) {
    sendHollow(from,id,true);
    const clouds=[-4,53,116,166,228,288].map((angle,i)=>`<g transform="rotate(${angle} 100 100) translate(0 ${i%2?8:0})">
      <g class="puff">
        <path d="M84 62Q63 51 75 37Q70 51 86 49C75 30 104 32 91 13Q109 20 104 36Q117 25 114 18C141 45 121 62 104 63L103 77Z"
          fill="url(#vine-flame)" stroke="#ff5740" stroke-width="2"/>
        <path d="M80 54Q98 59 96 37Q105 43 103 53Q119 48 119 30Q131 47 113 58L108 67L101 62L96 73Z" fill="#ffc545"/>
        <path d="M87 60L100 54L106 58L119 50L105 73L100 63L97 78Z M76 23L69 12L81 18Z" fill="#fffac4"/>
      </g></g>`).join('');
    const el=seatArt(id,'ghost-blast',`
      <g class="fire"><path d="M98 4L117 55L171 21L149 81L198 98L143 117L182 171L117 149L94 191L76 140L17 165L53 114L3 92L54 74L26 16L79 55Z" fill="#ff8135" stroke="#ffdf7d" stroke-width="4"/>
        <path d="M103 34L117 73L150 48L136 90L177 102L126 111L149 146L108 128L92 158L82 125L44 144L68 106L29 91L71 83L54 44L89 74Z" fill="#fffab9"/>
      </g><g class="plume">${clouds}</g>`,1.45);
    animate(el.querySelector('.plume'),[{transform:'scale(.1)',opacity:0},
      {transform:'rotate(8deg)',opacity:1,offset:.28},{transform:'rotate(20deg) scale(1.09)',opacity:.9}],453,272);
    for (const [i,puff] of el.querySelectorAll('.puff').entries()) {
      animate(puff,[{transform:'none'},{transform:'translateY(-12px) scale(.44)',opacity:0}],205,453+(i*31)%83);
    }
    animate(el.querySelector('.fire'),[{transform:'scale(.1)',opacity:0},
      {transform:'scale(1)',opacity:1,offset:.3},{transform:'scale(.73) rotate(18deg)',opacity:0}],316,271);
    glints(el,[[37,48,1],[171,64,1.2],[49,139,.96],[159,141,.76]],395);
  }

  // 哗哗。帽檐落下后才睁眼。这里只表现判定，发放雨珠要等黑色判定生效。
  function summonRain(id) {
    const sides=['','translate(200 0) scale(-1 1)'];
    const el=seatArt(id,'rain-oracle',`
      <use class="shower" href="#rain-streaks"/>
      <g class="veil">
        <path d="M36 74Q100 11 164 74L158 146Q115 170 100 158Q85 170 42 146Z" fill="#132e51" stroke="#6dcbec" stroke-width="3"/>
        <g class="gaze">
          ${sides.map(t=>`<g transform="${t}">
            <path d="M48 79Q71 94 94 76Q77 118 48 79" fill="#efffff" stroke="#f7dc9c" stroke-width="3"/>
            <circle cx="73" cy="88" r="10" fill="url(#rain-water)"/><circle cx="73" cy="87" r="5" fill="#071938"/>
            <circle cx="77" cy="85" r="3" fill="white"/>
            <path d="M44 72Q73 89 95 74Q70 100 44 72" fill="#f6f3e8"/>
          </g>`).join('')}
        </g>
        <path d="M39 97Q65 124 100 97Q135 124 161 97L157 145Q99 186 43 145Z" fill="url(#fx-pearl)" opacity=".88"/>
        <path d="M52 110L58 150M80 112L81 157M120 112L119 157M148 110L142 150" stroke="#7391bd" stroke-width="4"/>
        <path d="M39 97Q65 124 100 97Q135 124 161 97" stroke="url(#fx-gold)" stroke-width="9" stroke-dasharray=".1 11"/>
      </g>
      <g class="brim">
        <path d="M9 82Q100-19 191 82Q100 47 9 82Z" fill="url(#fx-pearl)" stroke="url(#fx-gold)" stroke-width="5"/>
        <path d="M18 77Q45 94 58 57Q80 74 100 45Q120 74 142 57Q155 94 182 77" stroke="#b07a42" stroke-width="4"/>
        <path d="M18 77Q45 94 58 57Q80 74 100 45Q120 74 142 57Q155 94 182 77" stroke="#fff5cd" stroke-width="7" stroke-dasharray=".1 9"/>
        <circle cx="100" cy="23" r="13" fill="url(#fx-pearl)" stroke="url(#fx-gold)" stroke-width="4"/>
        ${sides.map(t=>`<g transform="${t}">
          <path d="M25 82L23 118M41 79L40 142" stroke="url(#fx-gold)" stroke-width="8" stroke-dasharray=".1 11"/>
          <circle cx="23" cy="125" r="8" fill="url(#fx-pearl)"/><use href="#rain-drop" transform="translate(40 145) scale(.27)"/>
        </g>`).join('')}
      </g>`,1.45);
    animate(el.querySelector('.brim'),[{transform:'translateY(-29px) scale(.7)'},{transform:'translateY(6px)',offset:.34},
      {transform:'none',offset:.6},{transform:'translateY(-9px)'}],695);
    animate(el.querySelector('.veil'),[{transform:'translateY(-22px) scaleY(.3)'},{transform:'none',offset:.46},{transform:'translateY(6px)'}],680);
    animate(el.querySelector('.gaze'),[{transform:'scaleY(.03)'},{transform:'none',offset:.33},{transform:'none',offset:.83},
      {transform:'scaleY(.08)'}],490,180);
    fallingRain(el,75);
    glints(el,[[99,20,1.05],[38,140,.76],[162,140,.74]],276);
  }

  function fallingRain(el,delay) {
    animate(el.querySelector('.shower'),[{transform:'translate(13px,-32px)',opacity:0},
      {opacity:1,offset:.3},{opacity:.82,offset:.68},{transform:'translate(-9px,23px)',opacity:0}],405,delay);
  }

  function waterImpact(el,delay) {
    animate(el.querySelector('.pool'),[{opacity:0,transform:'scale(.3,.06)'},{opacity:1,transform:'scale(1,1.13)',offset:.27},
      {opacity:.92,transform:'scale(1,.83)',offset:.67},{opacity:0,transform:'scale(1.1,.24)'}],375,delay);
  }

  function rainMark(id,sender) {
    if (sender!=null && sender!==id) {
      const tip=skillFlight(sender,id,'#48dfff','<use href="#rain-drop" transform="scale(.67)"/>');
      tip.style.offsetRotate='0deg';
    }
    const el=seatArt(id,'rain-marked',`
      <g class="pool"><use href="#rain-pool"/></g>
      <g class="jewel"><use href="#rain-drop" x="100" y="87"/></g>`,1.33);
    animate(el.querySelector('.jewel'),[{transform:'translateY(-54px) scale(.3,.65)',opacity:0},
      {opacity:1,transform:'translateY(-18px) scale(.82,1.16)',offset:.18},
      {transform:'translateY(21px) scale(1.2,.7)',offset:.32},{transform:'translateY(-9px)',offset:.6},
      {transform:'none',offset:.84},{transform:'scale(.66)'}],525,211);
    waterImpact(el,344);
    glints(el,[[80,64,.89],[116,100,.55],[146,76,.7]],417);
  }

  // 免火的 48 帧按行排列。只平移一张图，浪头、火焰和蒸汽共用牌桌的倍速与取消逻辑。
  function quenchFire(id) {
    const el=seatProp(id,'seat-art rain-quench',1.53);
    const sheet=document.importNode(document.getElementById('quench-sprite').content.firstElementChild,true);
    sheet.onerror=()=>{ if (el.isConnected) pulse(id,'#7ceaff',0); };
    el.append(sheet);
    const frames=Array.from({length:48},(_,i)=>({
      offset:i/48,easing:'steps(1,end)',
      transform:`translate(${-(i%8)*100/8}%,${-Math.floor(i/8)*100/6}%)`
    }));
    frames.push({transform:frames.at(-1).transform,offset:1});
    animate(sheet,frames,784);
    animate(el,[{opacity:0},{opacity:1,offset:.08},{opacity:1,offset:.82},{opacity:0}],784).onfinish=()=>el.remove();
  }

  // 暴雨只沿引擎给出的两条路径传递，不跨过无雨的存活角色。
  function rainArc(a,b,delay,step) {
    const dx=b.x-a.x, dy=b.y-a.y;
    const arc=place('rain-arc',a);
    arc.style.width=Math.hypot(dx,dy)+'px';
    arc.style.rotate=Math.atan2(dy,dx)+'rad';
    const d='M0 20L27 14L38 22L73 4L67 20L106 14L92 31L131 16L151 27L159 12L171 21L200 20';
    arc.innerHTML=`<svg viewBox="0 0 200 40" preserveAspectRatio="none" fill="none" stroke-linejoin="round">
      <path d="${d}" stroke="#0e448c" stroke-width="13"/><path d="${d}" stroke="#62edff" stroke-width="8"/>
      <path d="${d}" stroke="#fffdd8" stroke-width="3.5"/></svg>`;
    animate(arc,[{opacity:0,transform:'scaleX(.01)'},{opacity:1,transform:'none',offset:step/355},
      {opacity:.9,transform:'scaleY(-1)',offset:.56},{opacity:.8,transform:'scaleY(-1)',offset:.78},{opacity:0,transform:'scaleY(-.25)'}],355,delay).onfinish=()=>arc.remove();
  }

  function rainStorm({origin,targets,routes}) {
    const depths=new Map([[origin,0]]);
    for (const [from,to] of routes) depths.set(to,depths.get(from)+1);
    const step=Math.min(95,300/Math.max(1,...depths.values()));
    const spots=new Map([...new Set([origin,...targets])].map(id=>[id,point(seat(id))]));
    for (const [from,to] of routes) rainArc(spots.get(from),spots.get(to),depths.get(from)*step+45,step);
    for (const id of spots.keys()) {
      const delay=(depths.get(id)??0)*step;
      const el=seatProp(id,'rain-strike',id===origin?1.42:1.13);
      el.innerHTML=`<svg viewBox="0 0 200 200" fill="none" stroke-linejoin="round">
        <use class="shower" href="#rain-streaks"/>
        <g class="pool"><use href="#rain-pool"/></g>
        <g class="bolt"><use href="#rain-bolt"/></g></svg>`;
      fallingRain(el,delay);
      waterImpact(el,delay+85);
      animate(el.querySelector('.bolt'),[{opacity:0,transform:'translateY(-27px) scaleY(.14)'},
        {opacity:1,transform:'scale(1.04)',offset:.2},{opacity:.53,offset:.39},
        {opacity:1,transform:'none',offset:.48},{opacity:.94,offset:.72},{opacity:0,transform:'scale(.72,1)'}],460,delay)
        .onfinish=()=>el.remove();
    }
  }

  function rainLoss(id,amount) {
    const el=seatArt(id,'rain-loss',`
      <g class="pool"><use href="#rain-pool"/></g>
      <use class="shower" href="#rain-streaks"/>
      <g class="jewel"><use href="#rain-drop" x="100" y="82"/>
        <path d="M104 51L89 82L106 78L96 109" stroke="#142879" stroke-width="9"/>
        <path d="M104 51L89 82L106 78L96 109" stroke="#fffcc4" stroke-width="4"/>
      </g>
      <g class="spray">
        <use href="#rain-drop" transform="translate(51 62) rotate(-42) scale(.32)"/>
        <use href="#rain-drop" transform="translate(155 74) rotate(34) scale(.25)"/>
        <use href="#rain-drop" transform="translate(93 42) rotate(-10) scale(.21)"/>
      </g>`,1.24);
    seatHealth(id,-amount);
    fallingRain(el,0);
    animate(el.querySelector('.jewel'),[{transform:'translateY(-30px) scale(.6)'},{transform:'none',offset:.35},
      {transform:'none',opacity:1,offset:.72},{transform:'translateY(56px) scale(1.2,.08)',opacity:0}],390);
    waterImpact(el,302);
    animate(el.querySelector('.spray'),[{transform:'translateY(32px) scale(.15)',opacity:0},
      {transform:'none',opacity:1,offset:.47},{transform:'translateY(60px) scale(1.21)',opacity:0}],349,355);
  }

  // 梦魇。对外射出紫泪，受击时珠帘向内合拢，摸牌时泪珠逆流回到瞳孔。
  const dreamEye=`<g class="dream-eye">
    <path d="M6 56Q30 74 54 58L37 36L76 52L100 36L124 52L163 36L146 58Q170 74 194 56L175 87L191 108L166 103Q100 169 34 103L9 108L25 87Z" fill="#161739" stroke="#c5a4ff" stroke-width="3"/>
    <path d="M23 86Q100 18 177 86Q100 164 23 86" fill="url(#fx-pearl)" stroke="url(#fx-gold)" stroke-width="4"/>
    <circle cx="100" cy="87" r="36" fill="url(#rain-iris)" stroke="#39245e" stroke-width="4"/>
    <circle cx="100" cy="87" r="26" stroke="#9bfaff" stroke-width="3" stroke-dasharray="1 7"/>
    <path d="M100 57Q127 88 100 117Q73 88 100 57" fill="#110d36" stroke="#d8adff" stroke-width="2"/>
    <circle cx="87" cy="73" r="8" fill="white"/>
    <path d="M23 86Q100 9 177 86Q100 27 23 86" fill="#ffefb1"/>
    <path d="M32 107Q100 171 168 107" stroke="url(#fx-pearl)" stroke-width="8" stroke-dasharray=".1 11"/>
  </g>`;

  function brokenCrown(id) {
    const el=seatArt(id,'rain-crown',['','translate(200 0) scale(-1 1)'].map((flip,i)=>`
      <g class="shard"><g transform="${flip}">
        <path d="M100 9L73 37L44 18L56 61H100L${i?105:95} 47L${i?95:105} 33Z" fill="url(#fx-gold)" stroke="#fff3ac" stroke-width="4"/>
        <path d="M57 52H88" stroke="#b55316" stroke-width="4"/>
        <circle cx="45" cy="17" r="6" fill="#fff8c4"/>
        <path d="M70 43L76 35L82 43L76 51Z" fill="#b6275a"/>
      </g></g>`).join(''),1.36);
    for (const [i,half] of el.querySelectorAll('.shard').entries()) {
      const dir=i?1:-1;
      animate(half,[{transform:'translateY(-10px) scale(.9)'},{transform:'none',offset:.3},
        {transform:`translate(${dir*20}px,-5px) rotate(${dir*10}deg)`,opacity:1,offset:.59},
        {transform:`translate(${dir*25}px,27px) rotate(${dir*29}deg)`,opacity:0}],630,50);
    }
    glints(el,[[100,32,1.5],[51,15,.8],[138,18,.67]],210);
  }

  function nightmareLoss(id,cue) {
    const incoming=id===cue.nightmareOwner;
    if (!incoming) {
      skillFlight(cue.nightmareOwner,id,'#b997ff',`
        <path d="M-56 0Q40-58 40 0Q40 58-56 0" fill="url(#rain-iris)" stroke="#fdfaff" stroke-width="3"/>
        <circle cx="17" cy="-7" r="8" fill="#fffbff"/>`);
    }
    const curtains=incoming?['','translate(200 0) scale(-1 1)'].map(t=>`
      <g class="curtain"><g transform="${t}">
        <path d="M19 39Q63 84 24 150L11 126Q29 86 19 39" fill="url(#fx-pearl)" stroke="#9addff" stroke-width="3"/>
        <path d="M18 35Q72 86 32 149" stroke="url(#fx-gold)" stroke-width="8" stroke-dasharray=".1 10"/>
        <circle cx="33" cy="148" r="9" fill="url(#fx-pearl)"/>
      </g></g>`).join(''):'';
    const el=seatArt(id,'dream-loss',dreamEye+curtains+`
      <g class="tear">
        <path d="M100 99C93 116 80 122 80 135A20 20 0 1 0 120 135C120 122 107 116 100 99" fill="url(#abyss-ruby)" stroke="#ffc5e7" stroke-width="3"/>
        <path d="M89 135L94 126" stroke="#fff" stroke-width="5"/>
      </g>`,1.36);
    seatHealth(id,-cue.amount);
    if (cue.nightmareBonus) brokenCrown(id);
    const delay=incoming?0:185;
    animate(el.querySelector('.dream-eye'),[{transform:incoming?'scale(1.1,.09)':'scale(.1) rotate(-32deg)',opacity:0},
      {transform:'scale(1.03)',opacity:1,offset:.28},{transform:'none',opacity:1,offset:.58},
      {transform:incoming?'scale(.68,.04)':'scale(1.15,.62)',opacity:0}],560,delay);
    for (const [i,part] of el.querySelectorAll('.curtain').entries()) {
      const dir=i?-1:1;
      animate(part,[{transform:`translateX(${dir*-17}px)`},{transform:'none',opacity:1,offset:.46},
        {transform:`translateX(${dir*64}px)`,opacity:.12}],595);
    }
    animate(el.querySelector('.tear'),[{opacity:0,transform:'translateY(-41px) scale(.21)'},
      {opacity:1,transform:'none',offset:.46},{opacity:1,offset:.74},{opacity:0,transform:'translateY(32px) scale(.74)'}],370,delay+153);
  }

  function nightmareDraw(id) {
    const el=seatArt(id,'dream-draw',`
      <g class="halo"><circle cx="100" cy="87" r="65" stroke="#abefff" stroke-width="3"/>
        <circle cx="100" cy="87" r="74" stroke="url(#fx-gold)" stroke-width="5" stroke-dasharray="15 12 2 12"/>
      </g>${dreamEye}
      <g class="pearl"><circle cx="100" cy="87" r="16" fill="url(#fx-pearl)" stroke="#fff" stroke-width="3"/></g>`,1.28);
    animate(el.querySelector('.dream-eye'),[{transform:'scaleY(.03)'},{transform:'none',offset:.27},
      {transform:'none',opacity:1,offset:.64},{transform:'scaleY(.02)',opacity:0}],663);
    animate(el.querySelector('.pearl'),[{transform:'translateY(70px) scale(.42)'},{transform:'none',offset:.6},
      {transform:'scale(1.35)',opacity:1,offset:.79},{transform:'scale(.1)',opacity:0}],530);
    animate(el.querySelector('.halo'),[{transform:'scale(.24)',opacity:0},{opacity:1,offset:.5},
      {transform:'scale(1.26) rotate(83deg)',opacity:0}],610,100);
    glints(el,[[100,87,1.44],[67,37,.8],[138,57,.67]],325);
  }


  // 拳的轴向为 +x，前臂在火尾中，近侧火舌从指节前掠过。
  const blazingKnuckles=`
    <g transform="rotate(15) scale(.69) translate(-248 -532)">
      <use href="#ember-knuckles"/>
      <path d="M87 527Q120 546 116 603L142 593Q143 553 114 521Z" fill="#58242b" stroke="#6b2520" stroke-width="3"/>
      <path d="M93 527Q127 546 122 599M109 521Q134 541 138 593" fill="none" stroke="#cba77e" stroke-width="3"/>
      <path d="M102 528Q121 536 122 557" fill="none" stroke="#ffdf8b" stroke-width="4"/>
    </g>
    <path d="M-58-55C-110-80-101-33-150-58Q-131-36-121-38Q-137-15-154-29
      C-135 0-112-9-96-20Q-89 4-136 9Q-91 19-85-11C-74-41-99-46-58-55Z" fill="#ff760c"/>
    <path d="M-62-54Q-99-65-107-37Q-119-23-134-29Q-118-15-107-24Q-95-35-102-15
      C-80-12-102-49-62-54Z" fill="#ffdc45"/>
    <path d="M-66-53Q-93-55-101-37Q-90-47-66-53ZM-105-18Q-119-10-133-15Q-122-7-105-18Z" fill="#fffbb5"/>`;

  const firePlume=`
    <ellipse cx="-45" rx="142" ry="83" fill="url(#ember-light)"/>
    <path fill="url(#ember-stream)" d="M45-22C7-81-39-34-94-85Q-93-67-69-56C-106-61-120-104-168-75
      C-136-83-132-50-111-43C-170-74-188-14-251-60Q-234-24-162-25C-185-13-210-20-239 6
      Q-188-10-164 7C-192 26-217 14-245 27Q-197 21-170 44C-133 82-97 44-118 33Q-113 54-152 38
      C-66 22-45 107 8 62Q-29 72-41 41C-1 53 51 49 45-22Z"/>
    <path fill="#ff6b0b" d="M-4-29C-58-68-77-23-132-68Q-111-41-83-43
      Q-130-19-172-45Q-167-29-139-22Q-185-29-202-17Q-143-9-136 19Q-175 12-191 35
      C-141 7-113 76-65 48Q-84 55-93 34C-40 75-13 49 2 27Z"/>
    <path fill="#ffbd27" d="M-54-21C-87-55-126 7-175-25C-166-13-141-3-122-6Q-136 11-169 6
      C-129 40-110 12-84 42Q-91 27-77 29L-7 45L27-22Z"/>
    <path fill="#fff5a1" d="M-37-17Q-111-30-147-12Q-110-6-111 10Q-135 7-139 17Q-97 6-72 36L0 12Z"/>
    <path fill="#ffcc53" d="M-157-43Q-191-45-187-62Q-181-49-157-43M-129 47Q-153 70-183 55Q-161 63-129 47
      M-238-9Q-210-2-204-9Q-208 4-238-9M-186 9L-223 17L-211 11Z"/>`;

  // 两股焰舌以相反的相位卷起，碎火独自拖慢消散。
  const fireLick=`
    <path fill="url(#ember-stream)" d="M56-18C44-69-9-82-13-50Q-1-65 11-50
      C-44-15-48-96-114-50Q-98-53-94-39Q-129-5-156-46Q-160-6-112-4Q-128 7-159-4
      C-122 23-93 4-79-18C-31-61 16-13 29-41Q50-33 56-18Z"/>
    <path fill="#ffaa17" d="M36-33C23-61-15-26-46-48Q-76-65-105-40Q-75-48-63-32Q-90-43-106-26
      Q-135-6-147-24Q-139-4-111-9C-57-45-24-22 11-38Q24-45 36-33"/>
    <path fill="#fff8b2" d="M-129-12C-92-15-101-41-57-38Q-32-45-11-27Q-44-44-80-31Q-120-5-129-12M11-43Q29-56 44-32Q30-48 11-43Z"/>`;

  // 垂击。两条耳垂先向外蓄势，错拍抽到牌心。鞭身先拉直，余波再传回根部。
  function earWhips(from,id) {
    const a=point(seat(from)),b=point(seat(id)),dx=b.x-a.x,dy=b.y-a.y;
    const distance=Math.hypot(dx,dy);
    if (!distance) return;
    const scale=Math.min(1.24,b.w/112,distance/116),length=distance/scale;
    const el=place('ear-whips',a);
    el.style.transform=`rotate(${Math.atan2(dy,dx)}rad) scale(${scale})`;
    el.innerHTML='<svg fill="none" stroke-linecap="round" stroke-linejoin="round"></svg>';
    const draw=[-1,1].map((side,i)=>{
      const at=254+119*i;
      el.firstChild.insertAdjacentHTML('beforeend',`
        <g transform="translate(${length} 0) scale(1 ${side})">
          <g class="crack">
            <path d="M-48 44L-5-6 44-32 13 1 59-10 4 9 9 41-6 15Z" fill="#ff862b"/>
            <path d="M-62 49Q-4-7 56-33Q9-4-5 12L-2 26-12 15Z" fill="#fff5c5"/>
            <path d="M-43 14L-8-7 25-41 6-13 23-18 2 4Z" fill="#ffdf67"/>
          </g>
        </g>
        <g transform="scale(1 ${side})">
          <g class="lash">
            <path stroke="#fff2af" stroke-width="2" stroke-dasharray="33 11 9 7"/>
            <path stroke="#552735" stroke-width="14"/>
            <path stroke="#bb5c3e" stroke-width="10"/>
            <path stroke="#ffa96a" stroke-width="8"/>
            <path stroke="#ffe5a2" stroke-width="2"/>
            <g><path d="M-22-5Q-11-5-5-10C17-23 23 19 0 14L-22 5" fill="#ffe1a1" stroke="#552735" stroke-width="2"/>
              <path fill="#ee905b" d="M-22-3Q-7-6 5-9Q19-8 13 7Q8 19-10 8L-22 4Z"/>
              <path fill="#b14e3a" d="M-22 2Q7 16 13 1Q13 18-6 11L-22 4Z"/>
              <path fill="#fff9db" d="M-7-6Q6-14 11-4Q4-9-7-6Z"/></g>
          </g>
        </g>`);
      const whip=el.firstChild.lastChild.firstElementChild;
      const paths=whip.children;
      animate(whip,[{opacity:0},{opacity:1,offset:.18},{opacity:1,offset:.78},{opacity:0}],509,at-222);
      animate(el.firstChild.lastChild.previousElementSibling.firstElementChild,
        [{opacity:0,transform:'scale(.2)'},{opacity:1,transform:'scale(1)',offset:.23},
         {opacity:0,transform:'scale(1.54)'}],189,at-12);
      return t=>{
        const u=(t-at)/222;
        if (u < -1 || u > 1.3) return;
        const reach=u<0 ? (1+u)**2 : Math.max(0,1-Math.max(0,u-.21))**1.7;
        const bow=Math.min(65,length*.31),wave=Math.sin(Math.PI*reach);
        const x=(length-8)*reach,y=(1-reach)*44-20*wave*(u>0?1:-1);
        const hinge=bow*(wave*(u>0?-1:1)+.38);
        const x1=x*.26-24*(1-reach),x2=x*.8+reach*9;
        const y1=28+hinge,y2=y+hinge+26*reach;
        for(const [j,d] of [16,0,0,-1,-4].entries())
          paths[j].setAttribute('d',`M0 ${13+d}C${x1} ${y1+d} ${x2} ${y2+d} ${x} ${y+d}`);
        paths[5].setAttribute('transform',`translate(${x} ${y}) rotate(${Math.atan2(y-y2,x-x2)*180/Math.PI})`);
      };
    });
    const clock=animate(el,[{opacity:1},{opacity:1,offset:.77},{opacity:0}],675);
    clock.onfinish=()=>el.remove();
    pulse(id,'#ffbf60',306);
    function frame() {
      if (!el.isConnected || clock.playState==='idle') return;
      for (const paint of draw) paint(clock.currentTime);
      if (clock.currentTime<675) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // 禁锢的两道编绳绕过牌背，再从两侧错开勒紧。取牌堆顶自缚时反向收绳。
  function ninjaBind(id,self) {
    const el=seatArt(id,'ninja-bind',[-1,1].map(d=>`
      <g style="transform-origin:0 0" transform="translate(100 100) rotate(${d*27}) scale(${d*(self?-1:1)} 1)">
        <g class="loops" stroke-dasharray="1">
          ${['#30122c','#bb4130','#ffd069','#fff4b8'].map((color,i)=>`
            <path d="M-56-32C-87-12-71 3-50 1Q0-5 55 0Q80 2 59-26"
              pathLength="1" stroke="${color}" stroke-width="${[19,15,10,2][i]}"
              ${i===2?'stroke-linecap="butt" stroke-dasharray=".018 .018"':''}/>`).join('')}
        </g>
      </g>`).join('')+`
      <g class="cinch"><path d="M42 99Q100 129 158 99Q100 144 42 99M54 79Q100 59 146 79Q100 69 54 79" fill="#fff6ce"/>
        <path d="M58 45L79 69 65 62ZM123 67L141 41 137 52ZM33 98L55 92 48 97ZM171 112L143 107 156 115Z" fill="#ffd36f"/></g>`,1.38);
    for (const [i,loop] of el.querySelectorAll('.loops').entries()) {
      for (const line of loop.children) {
        const start=line===loop.children[2] ? .18 : 1;
        animate(line,[{strokeDashoffset:start,opacity:0},{opacity:1,offset:.22},{strokeDashoffset:0}],270,100+99*i);
      }
      animate(loop,[{transform:'scale(1.38,1.8) translateY(-10px)'},{transform:'scale(.89,.6)',offset:.8},
        {transform:'none'}],426,110+68*i);
    }
    animate(el.querySelector('.cinch'),[{opacity:0,transform:'scale(.48)'},{opacity:1,offset:.3},
      {opacity:0,transform:'scale(1.34)'}],215,461);
  }

  // 假投时烟幕从脚下冒出，散开露出新阵营的旗色；对同势力、同特征者的加伤用暗器落点表示。
  function ninjaSmoke(id,faction) {
    const tint=({军:'#83beff',贼:'#ff7961',革:'#65edbb',民:'#ffd173',政:'#cabbee',幻:'#f797ff'})[faction] || '#c1ccd8';
    const el=seatArt(id,'ninja-smoke',[-1,1,-1,1,-1,1].map((d,i)=>`
      <g class="plume"><g transform="translate(100 100) scale(${d} 1)">
        <path d="M-7 16Q-39 20-30-10Q-46-28-23-40Q-9-66 14-43C42-51 53-24 43-11Q67 18 35 23C20 41-8 33-5 10Q-4-6 12-4"
          fill="${i>2?tint:'#573375'}" stroke="#ffeebb" stroke-width="2"/>
        <path d="M-21-39Q-4-62 11-41Q40-46 41-20Q29-38 10-29Q-2-42-21-39M-8 27Q-14 3 8 0Q30 2 13 14Q22 6 7 5Q-6 6-8 27"
          fill="#faf5fa" opacity=".73"/>
        <path d="M-22-13Q-14-1-19 9Q-8 27 23 21Q44 24 47 9Q51 29 34 26Q-6 38-33 10Z" fill="#45294b" opacity=".43"/>
      </g></g>`).join(''),1.43);
    for (const [i,cloud] of el.querySelectorAll('.plume').entries()) {
      const side=i%2?1:-1;
      animate(cloud,[{transform:'translateY(66px) scale(.12)',opacity:0},
        {opacity:.95,transform:`translate(${side*24}px,${18-i*9}px) rotate(${side*20}deg)`,offset:.45},
        {opacity:0,transform:`translate(${side*(72-i*6)}px,${-23-i*13}px) scale(1.25) rotate(${side*88}deg)`}],522,i*42);
    }
    glints(el,[[61,32,.91],[29,22,1.34]],436);
    pulse(id,tint,396);
  }

  function ninjaDart(from,id) {
    skillFlight(from,id,'#c3a0ff',`<g stroke="#251b40" stroke-width="2" stroke-linejoin="round">
      <circle cx="-45" r="8" stroke="#e9d5ff" stroke-width="4" fill="none"/>
      <path d="M-36-5H-6V5H-36Z" fill="#fdb448"/><path d="M-30-5L-25 5M-21-5L-16 5" stroke="#a44947"/>
      <path d="M-13 0L4-17 58 0 4 17Z" fill="#75628a"/><path d="M-10 0L4-14 54 0Z" fill="#ffffe4" stroke="none"/>
    </g>`);
    const el=seatArt(id,'ninja-cut',`<g class="nick"><path d="M22 155Q90 82 177 33Q101 101 22 155" fill="#c499ff"/>
      <path d="M45 133Q97 84 154 51Q107 87 45 133" fill="#fffcd4"/></g>`);
    el.style.zIndex=0;
    animate(el.firstChild.firstElementChild,[{transform:'scale(.04)',opacity:0},
      {transform:'none',opacity:1,offset:.4},{transform:'scale(1.12)',opacity:0}],285,252);
    glints(el,[[65,115,.7],[139,69,.96]],296);
  }

  // 愚忠。判定牌翻到一半被风按回，弃牌阶段则是将散开的手牌重新收拢。
  function loyalGuard(id,discard) {
    const at=point(seat(id)),back=document.querySelector('#draw .back');
    const width=Math.min(140,at.w);
    for (const side of (discard ? [-1,1,0] : [0])) {
      const tile=place('flying-card',at);
      tile.style.width=width*.43+'px';
      tile.style.height=width*.61+'px';
      tile.append(back.cloneNode(true));
      const motion=discard ?
        ['translateY(59%) scale(.65)',`translate(${side*86}%,${side?0:-19}%) rotate(${side*34}deg)`,'translateY(49%) scale(.6)'] :
        ['translateY(-53%) scale(.58)','perspective(180px) rotateY(77deg) rotateZ(-27deg)','translateY(-48%) scale(.54)'];
      animate(tile,[{transform:motion[0],opacity:0},{opacity:1,offset:.17},
        {transform:motion[1],offset:.5},{opacity:1,offset:.68},{opacity:0,transform:motion[2]}],670).onfinish=()=>tile.remove();
    }
    const wind=seatArt(id,'loyal-wind',`<g class="wind">
        <path d="M27 53C-8 139 147 145 189 75C157 165-40 144 27 53" fill="#fca43a"/>
        <path d="M8 83Q30 137 145 118Q56 149 8 83M62 147Q133 169 177 119Q147 174 62 147" fill="#fffbcd"/>
      </g>`,1.23);
    animate(wind.firstChild.firstElementChild,[{opacity:0,transform:'scale(.46) rotate(-110deg)'},
      {opacity:1,transform:discard?'rotate(-11deg)':'rotate(169deg)',offset:.49},
      {opacity:0,transform:`scale(.82) rotate(${discard?80:250}deg)`}],481,103);
  }

  // 御庭只负责递桃与落花，实际回复量交给随后的回复事件。
  function courtBloom(id,sender) {
    if (sender!=null) skillFlight(sender,id,'#ffb275','<use href="#fx-sakura" transform="rotate(75) scale(.9)"/>');
    const el=seatArt(id,'court-bloom',[-1,1].map(d=>`<g class="bough"><g transform="translate(100 100) scale(${d} 1)">
      <path d="M-14 68Q71 64 58-50Q83 66-14 68" fill="url(#fx-gold)"/>
      <path d="M54 21Q43 4 28 0Q34 19 54 21M57 9Q80-1 80-29Q56-13 57 9M39 46Q70 52 83 27Q68 40 39 46"
        fill="#8de3a2" stroke="#fff2b6" stroke-width="2"/>
      ${[[60,-42,.53],[31,10,.34],[37,48,.29]].map(([x,y,k])=>`<g transform="translate(${x} ${y}) scale(${k})"><g class="bloom">
        ${[0,72,144,216,288].map(deg=>`<use href="#fx-sakura" transform="rotate(${deg})"/>`).join('')}
        <circle r="12" fill="#ffe37b" stroke="#fff" stroke-width="3"/></g></g>`).join('')}
    </g></g>`).join(''),1.38);
    for(const [i,part] of el.querySelectorAll('.bough').entries()) {
      animate(part,[{opacity:0,transform:`scale(.25) rotate(${i?-80:80}deg)`},{opacity:1,transform:'none'}],306,177);
      for(const [j,flower] of part.querySelectorAll('.bloom').entries())
        animate(flower,[{transform:'scale(0) rotate(-72deg)'},{transform:'scale(1.18)',offset:.76},{transform:'none'}],176,411-j*42);
    }
    glints(el,[[40,56,.84],[159,63,1.08]],452);
  }

  function fireFist(source,targets,strong) {
    if (!targets.length) return kindleFire(source);
    const a=point(seat(source));
    for (const id of targets) {
      const b=point(seat(id)),dx=b.x-a.x,dy=b.y-a.y;
      const distance=Math.hypot(dx,dy);
      fireBurst(id,strong);
      const fist=seatProp(id,'fire-fist',strong?1.54:1.27);
      fist.style.rotate=Math.atan2(dy,dx)+'rad';
      const width=parseFloat(fist.style.width);
      // 邻座缩短火尾，拳头保持原比例。
      const stretch=Math.min(1.28,Math.max(.36,distance/width*.75));
      fist.innerHTML=`<svg viewBox="0 0 200 200" fill="none" stroke-linejoin="round" stroke-linecap="round">
        <g transform="translate(100 100)">
          <g transform="scale(${stretch} 1)">
            <g class="wake">${firePlume}</g>
            ${strong?'<g class="spiral"><ellipse cx="-18" rx="105" ry="81" fill="url(#ember-light)"/></g>':''}
          </g>
          <g transform="scale(1 ${dx<0?-1:1})"><g class="hand">${blazingKnuckles}</g></g>
          ${[-1,1].map(d=>`<g transform="scale(1 ${d})"><g class="curl">${fireLick}</g></g>`).join('')}
          <g class="ash" fill="#ffdc65">
            <path d="M-11-70L-36-83L-27-75ZM-71 64L-107 68L-81 69ZM-36 60L-60 88L-52 74ZM-110-43L-162-58L-156-53Z"/>
            <circle cx="4" cy="-74" r="3"/><circle cx="-97" cy="-71" r="2"/><circle cx="-41" cy="75" r="3"/>
          </g>
        </g></svg>`;
      const windup=Math.min(16,distance*.12);
      animate(fist,[
        {opacity:0,transform:`translateX(${-distance}px) scale(.18)`},
        {opacity:1,transform:`translateX(${-distance-windup}px) scale(.62)`,offset:.2,easing:'cubic-bezier(.47,0,.9,.62)'},
        {transform:'scale(1.14,.92)',offset:.51},
        {opacity:1,transform:'scale(.94,1.11)',offset:.59},
        {opacity:1,transform:'scale(1.05)',offset:.78},
        {opacity:0,transform:'translateX(8px) scale(.74)'}
      ],696).onfinish=()=>fist.remove();
      animate(fist.querySelector('.wake'),[
        {transform:'scale(.08,.5)'},{transform:'scale(.43,.83)',offset:.24},
        {transform:'scale(1.13,.8)',offset:.48},{transform:'scale(.75,1.12)',opacity:1,offset:.64},
        {transform:'scale(.11,.78)',opacity:0}
      ],604);
      animate(fist.querySelector('.hand'),[
        {transform:'rotate(-37deg)'},{transform:'rotate(7deg)',offset:.5},{transform:'rotate(-4deg)'}
      ],620);
      if (strong) animate(fist.querySelector('.spiral'),[
        {transform:'scale(.08,.47)',opacity:0},{transform:'scale(.6,1.09)',opacity:1,offset:.31},
        {transform:'scale(1.1,.84)',opacity:1,offset:.59},{transform:'scale(.21,1.3)',opacity:0}
      ],413,76);
      for (const [i,tongue] of fist.querySelectorAll('.curl').entries()) {
        animate(tongue,[
          {transform:'translateX(18px) scale(.41,.56)',opacity:0},
          {transform:'translateX(-18px) scale(.78,1.07)',opacity:1,offset:.28},
          {transform:'rotate(-6deg) scale(1.1,.89)',offset:.46},
          {transform:'translateX(-12px) rotate(10deg) scale(.93,1.02)',offset:.61},
          {transform:'translateX(14px) scale(.76,1.23)',opacity:.94,offset:.81},
          {transform:'translateX(-62px) scale(1.12,.84)',opacity:0}
        ],575,28+i*51);
      }
      animate(fist.querySelector('.ash'),[{opacity:0,transform:'scale(.3)'},{opacity:1,offset:.35},
        {opacity:0,transform:'translateX(-63px) scale(1.33)'}],483,132);
    }
  }

  function fireBurst(id,strong) {
    const hit=seatProp(id,'fire-burst',strong?1.6:1.24);
    // 强化时六股旋焰从拳头背后反卷，内层冲击波先于火星散去。
    const corona=strong ? Array.from({length:6},(_,i)=>`
      <g transform="rotate(${i*60})">
        <path fill="url(#vine-flame)" d="M-48-29Q-49-66 1-93L-12-75Q20-89 34-80Q-4-78-7-38Z"/>
        <path fill="#ffbf18" d="M-44-32Q-44-58-12-78L-26-59Q-11-74 8-75L-20-44Z"/>
        <path fill="#fffed1" d="M-37-46Q-37-56-27-63L-33-51-17-62Z"/>
      </g>`).join(''):'';
    const sparks=Array.from({length:strong?8:5},(_,i)=>`
      <path transform="rotate(${i*(strong?45:72)}) scale(${i%2?.84:1})"
        d="M-9-42L-4-98 0-60ZM5-78L8-95 13-82 8-71ZM22-58L34-78 29-60Z"
        fill="${i%2?'#ffd940':'#fff8b3'}" stroke="#ff5309" stroke-width="1.7"/>`).join('');
    hit.innerHTML=`<svg viewBox="0 0 200 200" fill="none"><g transform="translate(100 100)">
      ${strong?`<g class="corona">${corona}</g>`:''}
      <g class="blast"><use href="#flurry-hit" transform="scale(1.4)"/>
        <circle r="72" stroke="#ff6709" stroke-width="8"/>
        <circle r="72" stroke="#fff9a4" stroke-width="4" stroke-dasharray="86 9 6 13"/>
      </g>
      <g class="cinders">${sparks}</g>
    </g></svg>`;
    if (strong) animate(hit.querySelector('.corona'),[
      {transform:'rotate(-85deg) scale(.22)'},{transform:'rotate(5deg) scale(1)',opacity:1,offset:.56},
      {transform:'rotate(48deg) scale(.84)',opacity:0}
    ],375,340);
    animate(hit.querySelector('.blast'),[
      {transform:'scale(.14)'},{transform:'scale(.9)',opacity:1,offset:.46},{transform:'scale(1.16)',opacity:0}
    ],208,349);
    animate(hit.querySelector('.cinders'),[
      {transform:'scale(.25)'},{transform:'scale(.91)',opacity:1,offset:.48},{transform:'scale(1.28) rotate(13deg)',opacity:0}
    ],342,376);
    animate(hit,[{opacity:0},{opacity:1,offset:.05},{opacity:1,offset:.89},{opacity:0}],393,340).onfinish=()=>hit.remove();
  }

  const emberHeart=`
    <path fill="url(#vine-flame)" stroke="#ffda6d" stroke-width="2.8"
      d="M0 47C-29 47-54 22-33-17Q-33-2-21 4C-24-26 5-28-7-60
        Q20-44 18-10Q26-14 28-30C33-12 48 0 39 23Q30 46 0 47Z"/>
    <path fill="#ffb915" d="M1 43Q-35 35-30 8L-16 21Q-17-4 4-30L5 3Q27 1 29-9Q39 37 1 43Z"/>
    <path fill="#fffccd" d="M-3 42Q-22 28-5 8L2 18 16-2Q30 30-3 42Z"/>`;

  // 响应打出的牌没有指定攻击目标，只在原座骤燃。
  function kindleFire(id) {
    const el=seatProp(id,'fire-kindling',1.18);
    el.innerHTML=`<svg viewBox="0 0 200 200" fill="none">
      <g transform="translate(100 107)">
        <g class="torch">${emberHeart}</g>
        <g class="gust" fill="#ffbc24"><path d="M-27-24Q-40-44-21-57Q-17-39-27-24ZM35-46L20-68Q18-50 35-46ZM-58 24L-46 5Q-57 6-58 24ZM56-6L68-24Q58-22 56-6Z"/></g>
      </g>
      <path d="M27 140Q47 177 132 145Q60 160 27 140Z M59 161Q151 158 179 114Q166 157 59 161Z" fill="url(#fx-gold)"/>
    </svg>`;
    animate(el.querySelector('.torch'),[
      {transform:'translateY(41px) scale(.3,.16)'},{transform:'skewX(8deg) scale(1,1.31)',offset:.26},
      {transform:'skewX(-9deg) scale(1.12,.84)',offset:.41},{transform:'skewX(6deg) scale(.93,1.19)',offset:.66},
      {transform:'translateY(-18px) scale(.38,.89)'}
    ],568);
    animate(el.querySelector('.gust'),[{transform:'translateY(22px) scale(.65)'},
      {transform:'translateY(-39px) scale(1.26)',opacity:0}],420,94);
    animate(el,[{opacity:0},{opacity:1,offset:.15},{opacity:1,offset:.7},{opacity:0}],570).onfinish=()=>el.remove();
  }

  // 拼点只用交锋和弹开表示胜负，牌面与点数由原来的拼点界面展示。
  function furyClash(id,target,won) {
    pulse(id,'#ff7d29',36);
    const el=seatProp(target,'fury-clash',1.32);
    el.innerHTML=`<svg viewBox="0 0 200 200" fill="none" stroke-linejoin="round">
      <g transform="translate(100 100)">
        <g class="saber">
          <path d="M-81-19Q-32-17-25-37C0-6 50-55 95-21L72-3-82 16Z" fill="url(#vine-flame)"/>
          <path d="M-75-4Q-46-20-10-17T85-21L56 3H-63Z" fill="#ffec4f"/>
          <use href="#fx-katana" x="-100" y="-100"/>
        </g>
        <g class="saber">
          <path d="M-73-13Q-59-31-20-15C23 1 50-44 97-29L56 2H-75Z" fill="#4dceff"/>
          <use href="#fx-katana" x="-100" y="-100"/>
        </g>
        <g class="spark"><use href="#flurry-hit"/></g>
      </g>
    </svg>`;
    for (const [i,saber] of el.querySelectorAll('.saber').entries()) {
      const d=i?-1:1;
      const loss=i?won:!won;
      animate(saber,[
        {transform:`translateX(${-d*101}px) scale(${d},1) rotate(-89deg)`},
        {transform:`scale(${d},1) rotate(-36deg)`,offset:.36,easing:'ease-out'},
        {transform:`scale(${d},1) rotate(-43deg)`,opacity:1,offset:.49},
        {transform:`translateX(${d*(loss?-73:24)}px) scale(${d},1) rotate(${loss?-146:-24}deg)`,opacity:loss?0:1}
      ],583);
    }
    animate(el.querySelector('.spark'),[{transform:'scale(.15)',opacity:0},
      {transform:'scale(1.13)',opacity:1,offset:.35},{transform:'scale(1.45)',opacity:0}],225,168);
    animate(el,[{opacity:0},{opacity:1,offset:.22},{opacity:1,offset:.78},{opacity:0}],675).onfinish=()=>el.remove();
  }

  // 求援。火种沿交牌方向飞行，落点的珠链由两侧合拢，围成护印。
  function fireAppeal(source,target) {
    const beacon=skillFlight(source,target,'#ff9931',`<g transform="scale(.72)">${emberHeart}</g>`);
    if (beacon) beacon.style.offsetRotate='0deg';
    const el=seatProp(target,'fire-appeal',1.19);
    const beads=Array.from({length:8},(_,i)=>`<circle transform="rotate(${i*22.5+11.25})" cy="-62" r="10.8"
      fill="url(#abyss-ruby)" stroke="#ffca65" stroke-width="2"/>`).join('');
    el.innerHTML=`<svg viewBox="0 0 200 200" fill="none">
      <g transform="translate(100 100)">
        <circle r="58" fill="#641133bd" stroke="url(#fx-gold)" stroke-width="6"/>
        <g class="strand">${beads}</g><g class="strand">${beads}</g>
        <g class="heart">${emberHeart}</g>
      </g></svg>`;
    for (const [i,strand] of el.querySelectorAll('.strand').entries()) {
      const d=i?-1:1;
      animate(strand,[
        {transform:`translateX(${d*50}px) rotate(${i*180+90}deg)`,opacity:0},
        {transform:`rotate(${i*180-12}deg)`,opacity:1,offset:.61},
        {transform:`rotate(${i*180}deg)`}
      ],285,193);
    }
    animate(el.querySelector('.heart'),[{transform:'translateY(32px) scale(.15)'},
      {transform:'scale(.9,1.1)',offset:.68},{transform:'scale(.85)'}],246,273);
    glints(el,[[58,58,1.4],[114,40,.77],[148,143,1]],382);
    animate(el,[{opacity:0,transform:'scale(.42)'},{opacity:1,transform:'scale(1.09)',offset:.38},
      {opacity:1,transform:'none',offset:.76},{opacity:0,transform:'scale(.9)'}],548,190).onfinish=()=>el.remove();
  }

  // 泰格的铁索横跨整张牌，拉直后从中央迸裂，两侧各自回弹坠落。
  function snapIrons(id) {
    const half='<path d="M93 91H77A9 9 0 0 0 77 109H93L99 105M57 100A9 9 0 0 1 48 109H29A9 9 0 0 1 29 91H48A9 9 0 0 1 57 100Z"/>';
    const links=[-1,1].map(side=>`<g class="links"><g transform="translate(100 0) scale(${side} 1) translate(-100 0)">
      <g stroke="#26182b" stroke-width="13">${half}<path d="M45 100H79M9 100H34"/></g>
      <g stroke="url(#fx-steel)" stroke-width="8">${half}</g>
      <path d="M45 100H79M9 100H34" stroke="#756078" stroke-width="8"/>
      <path d="M45 98H79M9 98H34M86 89H78M44 89H32" stroke="#ffe5b5" stroke-width="2.4"/>
    </g></g>`).join('');
    const el=seatArt(id,'tiger-irons',`
      <g transform="rotate(-24 100 100)">${links}</g><g transform="rotate(24 100 100)">${links}</g>
      <g class="fracture">
        <path fill="#ff6626" d="M100 8L110 74 151 42 120 85 192 88 121 108 158 154 106 124 88 186 85 126 18 153 76 108 3 90 83 83 55 43 96 73Z"/>
        <path fill="#fffaaf" d="M105 27L110 88 166 68 116 102 130 137 96 113 44 161 84 100 27 75 93 87Z"/>
        <use href="#fx-gleam" transform="translate(100 100) scale(3.7)"/>
      </g>
      <g class="embers" fill="#ffcf61" stroke="#fff6d9">
        <path d="M52 76L16 59 46 77ZM21 118L64 108 48 116ZM60 38L69 65 61 53ZM128 58L147 26 138 53ZM152 80L182 64 162 79ZM150 120L188 135 157 128ZM127 152L139 183 126 166ZM78 148L58 178 76 160Z"/>
      </g>`,1.42);
    el.querySelectorAll('.links').forEach((part,i)=>{
      const side=i%2?-1:1;
      part.style.transformOrigin=`${100+83*side}px 100px`;
      animate(part,[
        {transform:`rotate(${side*20}deg) scaleX(.87)`},{transform:'rotate(0deg)',offset:.28},
        {transform:'scaleX(.97)',offset:.34},{opacity:1,transform:`translateX(${side*31}px) rotate(${side*12}deg) scaleX(.61)`,offset:.53},
        {opacity:0,transform:`translate(${side*17}px,46px) rotate(${side*-63}deg) scaleX(.7)`}
      ],635,i<2?65:0);
    });
    animate(el.querySelector('.fracture'),[{opacity:0,transform:'scale(.09)'},{opacity:1,transform:'scale(.9)',offset:.28},
      {opacity:0,transform:'rotate(25deg) scale(1.15,.47)'}],262,184);
    animate(el.querySelector('.embers'),[{opacity:0,transform:'scale(.1)'},{opacity:1,offset:.3},
      {opacity:0,transform:'scale(1.24) rotate(12deg)'}],384,217);
    glints(el,[[67,83,1.1],[123,85,.91],[100,100,2.6]],131);
    pulse(id,'#ffc24b',280);
  }

  // 按胸口的太阳烙印逐笔烧出火舌，烙铁离开后只剩余烬。
  function sunBrand(id) {
    const el=seatArt(id,'tiger-brand',`
      <g class="scorch" stroke="#ffd899">
        <circle cx="100" cy="100" r="49" pathLength="1" stroke="#9b241b" stroke-width="16"/>
        <circle cx="100" cy="100" r="46" pathLength="1" stroke-width="4"/>
        ${Array.from({length:12},(_,i)=>`<g transform="rotate(${i*30} 100 100)">
          <path fill="#d03818" stroke-width="1.5" d="M88 47Q99 44 94 32Q91 19 107 14C94 29 116 27 112 47"/>
          <path fill="#ffcd58" stroke="none" d="M96 49Q104 42 98 32Q111 41 105 51Z"/>
        </g>`).join('')}
      </g>
      <g class="iron">
        <path d="M56 81L109 108 148 83M102 144L109 108" stroke="#54233c" stroke-width="9"/>
        <path d="M56 79L109 106 148 81M102 142L109 106" stroke="#ffcd79" stroke-width="4"/>
        <path d="M98 99L111 95 169 149 151 161 95 112Z" fill="url(#fx-steel)" stroke="#471724" stroke-width="3"/>
        <path d="M123 139L142 119 190 156 166 183Z" fill="#5f2430" stroke="#35182c" stroke-width="3"/>
        <path d="M126 137L143 120 152 127 133 146Z" fill="url(#fx-brass)"/>
        <path d="M149 134L178 157" stroke="#cf6e47" stroke-width="5"/>
      </g>
      <g class="sear" fill="#ffed9c"><path d="M6 96L87 92 111 27 106 92 194 102 107 105 93 171 91 105Z"/></g>
      <g class="cindering" fill="#fff0a5">
        <path d="M66 64L42 25 58 46ZM121 60L139 22 135 47ZM127 131L155 164 140 137ZM79 134L36 173 53 146Z"/>
        <circle cx="41" cy="99" r="3"/><circle cx="162" cy="70" r="3"/><circle cx="88" cy="33" r="2"/>
      </g>`,1.16);
    for (const ring of el.querySelectorAll('.scorch circle')) {
      ring.style.strokeDasharray='1';
      animate(ring,[{strokeDashoffset:1},{strokeDashoffset:0}],175,145);
    }
    el.querySelectorAll('.scorch > g').forEach((flame,i)=>{
      animate(flame,[{opacity:0},{opacity:1,offset:.2},{opacity:1,offset:.65},{opacity:0}],383,166+i*16);
      animate(flame.firstElementChild,[{transform:'translateY(17px)'},{transform:'none',offset:.53},
        {transform:'translateY(-18px)'}],383,166+i*16);
    });
    animate(el.querySelector('.iron'),[{transform:'translate(51px,54px) scale(1.18)',opacity:0},
      {transform:'none',opacity:1,offset:.36},{transform:'translate(-3px,-5px)',offset:.61},
      {transform:'translate(56px,61px) scale(1.2)',opacity:0}],430);
    animate(el.querySelector('.cindering'),[{opacity:0,transform:'scale(.41)'},{opacity:1,offset:.23},
      {opacity:0,transform:'scale(1.3) translateY(-20px)'}],359,204);
    animate(el.querySelector('.scorch'),[{opacity:1},{opacity:1,offset:.61},
      {opacity:0,transform:'scale(1.14) translateY(-16px)'}],535,164);
    animate(el.querySelector('.sear'),[{opacity:0,transform:'scale(.1)'},{opacity:1,offset:.21},
      {opacity:0,transform:'scale(1.15,.33)'}],308,250);
    pulse(id,'#ff8738',290);
  }

  // 水流分别从卡面两侧翻卷。救援向上托起，拒绝时撞散，支付失爱的体力时向内蓄力。
  function tigerSurf(id,mode) {
    const lift=mode==='heal', inward=mode==='cost';
    const [deep,mid,light]=inward?['#741631','#dd352c','#ffac4b']:['#123971','#128bc0','#6ee4ec'];
    const crest=`<path fill="${deep}" d="M100 167C39 173 17 123 34 80Q22 86 18 111C5 68 40 36 63 33L51 43Q84 22 100 54Q85 46 80 62Q79 52 69 57C46 80 58 133 100 137Z"/>
      <path fill="${mid}" d="M100 163C53 156 23 128 42 72Q28 78 23 90C27 56 62 35 78 42Q55 45 51 77C43 126 82 138 100 142Z"/>
      <path fill="${light}" d="M88 162Q31 148 42 86Q39 134 88 162ZM19 104C9 60 46 31 65 32L54 42Q86 19 100 54Q84 46 80 62Q77 48 63 64L64 52Q32 57 19 104Z"/>
      <path stroke="#fff5d6" stroke-width="3" d="M23 77Q28 49 57 41M58 53Q79 31 95 47M55 87Q56 119 80 129"/>
      <path fill="#fff9d6" d="M40 33Q39 21 26 21Q23 29 40 33M68 24Q70 10 82 14Q82 21 68 24M14 61Q2 55 11 48Q17 48 14 61"/>
      <circle cx="50" cy="17" r="3" fill="${light}"/><circle cx="90" cy="27" r="4" fill="#fff7dc"/>`;
    const el=seatArt(id,'tiger-surf',`
      <g class="tide">${crest}</g><g class="tide"><g transform="translate(200 0) scale(-1 1)">${crest}</g></g>
      <g class="foam" fill="none" stroke="${light}" stroke-width="5">
        <path d="M15 112C-3 155 165 168 182 108Q185 95 160 93"/>
        <path stroke="#fffbe7" stroke-width="2.5" d="M54 148C87 161 183 150 192 118M8 104Q9 135 73 136"/>
      </g>`,1.25);
    for (const [i,wave] of el.querySelectorAll('.tide').entries()) {
      const sign=i?1:-1;
      const near=`translate(${sign*-24}px,36px) rotate(${sign*-96}deg) scale(.47)`;
      const far=`translate(${sign*25}px,${lift?-63:20}px) rotate(${sign*43}deg) scale(1.03,.81)`;
      animate(wave,[{opacity:0,transform:inward?far:near},
        {opacity:1,offset:.22},{transform:lift?`translateY(${i?-7:20}px) rotate(-12deg)`:`rotate(${sign*-12}deg)`,offset:.5},
        {opacity:1,offset:.62},{opacity:0,transform:inward?near:far}],640,i*84);
    }
    animate(el.querySelector('.foam'),[{opacity:0,transform:'scale(.25)'},{opacity:1,offset:.28},
      {opacity:0,transform:`translateY(${lift?-82:13}px) scale(1.17,.8)`}],403,103);
    glints(el,[[46,74,.8],[148,49,1.15],[108,135,.94]],154);
  }

  function tigerStrike(from,to) {
    const end=point(seat(to)),start=from==null?null:point(seat(from));
    if (from!=null && from!==to) skillFlight(from,to,'#f44433',`
      <path fill="#a4152d" d="M-63-12Q-27-1 5-16L-3-10Q23-11 46 0Q18 18-26 9L-17 6Q-48 7-63-12Z"/>
      <path fill="#ff8435" d="M-62 2Q-8-12 46 0Q19 13-30 5L-16 2Z"/>
      <path fill="#fff2b4" d="M-18-1Q20-10 46 0Q31 6 15 4L21 1Z"/>`);
    // 赤潮穿过目标后才分叉，喷流与攻击方向相同；细浪与水珠晚半拍追上。
    const el=seatArt(to,'tiger-jet',`
      <g class="torrent">
        <path fill="#9e1f36" d="M4 92Q58 98 104 74L89 84Q123 72 185 84L142 92 197 92 120 123 50 109 91 107Z"/>
        <path fill="#ff602e" d="M12 95L90 90Q121 78 170 88L136 96 196 92Q142 108 121 117L103 107 60 103Z"/>
        <path fill="#fffaac" d="M34 98Q114 83 143 93L119 99 198 93 131 104Z"/>
      </g>
      ${[-1,1].map(d=>`<g transform="translate(100 100) scale(1 ${d})"><g class="spray">
        <path fill="#ce2830" d="M-48 1Q-11 0 6-36L3-20Q23-58 66-68Q37-48 32-34L61-50Q33-9 0 3Z"/>
        <path fill="#ff882f" d="M-37 1Q-1-6 6-28L4-15Q27-52 56-63Q32-45 24-24L49-39Q9-3-15 0Z"/>
        <path fill="#fff7b0" d="M-16-4Q13-12 36-50Q24-20-16-4M66-39Q87-62 88-45Q85-39 66-39M32-69Q41-92 50-86Q55-78 32-69"/>
        <path fill="#ffaf65" d="M53-25Q82-42 81-31Q79-20 53-25M4-48Q2-70 11-70Q22-69 4-48"/>
      </g></g>`).join('')}
      <g class="burst"><use href="#fx-gleam" transform="translate(100 100) scale(4.8)"/></g>`,1.54);
    if (start) el.style.rotate=Math.atan2(end.y-start.y,end.x-start.x)+'rad';
    animate(el.querySelector('.torrent'),[{opacity:0,transform:'translateX(-45px) scale(.5,.15)'},
      {opacity:1,transform:'scale(.91,1.12)',offset:.34},{opacity:0,transform:'translateX(52px) scale(1,.16)'}],322,245);
    el.querySelectorAll('.spray').forEach((g,i)=>animate(g,[
      {opacity:0,transform:'scale(.15)'},{opacity:1,transform:'scale(.95) rotate(-8deg)',offset:.44},
      {opacity:0,transform:'translate(36px,-12px) scale(.86,1.1) rotate(28deg)'}],362,315+i*41));
    animate(el.querySelector('.burst'),[{opacity:0,transform:'scale(.1)'},{opacity:1,offset:.31},
      {opacity:0,transform:'scale(.85,1.24) rotate(34deg)'}],244,280);
    pulse(to,'#ff6a44',355);
  }

  // 镜框随座位转动，镜内有独立的扫光与同心波纹。
  function lookingGlass(id,kind,delay,duration,scale=1.33) {
    const el=seatProp(id,'looking-glass '+kind,scale);
    el.innerHTML=`<svg viewBox="0 0 200 200" fill="none">
      <use href="#mirror-frame"/>
      <g clip-path="url(#mirror-pane)">
        <circle cx="100" cy="100" r="73" fill="url(#mirror-glass)"/>
        <path d="M9 106L114 13H135L16 127ZM12 147L158 14H173L25 157ZM26 174L179 34 190 56 48 185ZM86 190L192 90V97L101 190Z"
          fill="url(#mirror-light)"/>
        <path d="M13 146L165 8M42 190L192 51M14 176L177 29" stroke="#fff6fc" stroke-width="1.3" opacity=".45"/>
        <path class="sheen" d="M-20 188L165 12H210L24 188ZM35 188L220 12H229L45 188Z" fill="url(#mirror-light)"/>
        ${[0,1].map(()=>`<g class="ripples">
          <ellipse cx="100" cy="100" rx="65" ry="54" stroke="#694870" stroke-width="5"/>
          <ellipse cx="100" cy="98" rx="64" ry="54" stroke="#fff2ff" stroke-width="3"/>
          <path d="M45 99A55 43 0 0 1 141 71M155 110A58 37 0 0 1 67 131" stroke="white" stroke-width="2"/>
        </g>`).join('')}
        <circle cx="100" cy="100" r="73" fill="url(#mirror-bevel)"/>
      </g>
    </svg>`;
    animate(el.querySelector('.sheen'),[{transform:'translateX(-145px)',opacity:0},
      {opacity:.86,offset:.51},{transform:'translateX(142px)',opacity:0}],duration*.76,delay+duration*.09);
    for (const [i,ripple] of el.querySelectorAll('.ripples').entries()) {
      ripple.style.transformOrigin='100px 100px';
      animate(ripple,[{opacity:0,transform:'scale(.06)'},{opacity:.74,offset:.34},
        {opacity:0,transform:'scale(1.18) rotate(24deg)'}],duration*.64,delay+duration*(.08+i*.2));
    }
    return el;
  }

  function unfoldMirror(id,delay,group) {
    const length=770-delay;
    const el=lookingGlass(id,group?'mirror-world':'mirror-set',delay,length,group?1.05:1.25);
    animate(el,[
      {opacity:0,transform:'perspective(420px) rotateY(-105deg) scale(.38)'},
      {opacity:1,transform:'perspective(420px) rotateY(18deg) scale(1.04)',offset:.37,easing:'ease-out'},
      {transform:'none',offset:.56},{opacity:1,transform:'none',offset:.72},
      {opacity:0,transform:'perspective(420px) rotateY(73deg) scale(.47)'}
    ],length,delay).onfinish=()=>el.remove();
    glints(el,group?[[72,62,1.13]]:[[76,61,1.28],[149,94,.7],[96,169,.86]],delay+length*.34);
  }

  function mirrorWorld(ids) {
    for (const id of ids) boxOf(seat(id));
    ids.forEach((id,i)=>unfoldMirror(id,Math.min(7,i)*22,true));
  }

  function mirrorSet(id,sender) {
    const flying=sender!=null && sender!==id;
    if (flying) skillFlight(sender,id,'#dda4dc',
      '<path d="M-49 0L-10-14L30 0L-10 14Z" fill="url(#fx-pearl)" stroke="#ffda7a" stroke-width="3"/><use href="#fx-gleam"/>');
    unfoldMirror(id,flying?200:0,false);
    pulse(id,'#efcbff',335);
  }

  // 碎镜和补镜使用同一组切口，拼回时接缝先发亮再消失。
  function mirrorPieces(el) {
    const rim=[[94,27],[151,48],[172,88],[164,135],[113,172],[58,160],[28,113],[48,49]];
    const joints=[[100,62],[122,78],[126,86],[112,114],[95,135],[85,121],[70,95],[81,72]];
    el.innerHTML=`<svg viewBox="0 0 200 200" fill="none">
      <g class="splinters" stroke="#fff3fc" stroke-width="2" fill="url(#mirror-glass)">
        ${rim.map((point,i)=>{
          const next=(i+1)%rim.length;
          return `<path d="M95 94L${joints[i]} ${point}A73 73 0 0 1 ${rim[next]}L${joints[next]}Z"/>`;
        }).join('')}
      </g>
      <g class="chips" fill="url(#fx-pearl)" stroke="#e2ffff" stroke-width="1">
        <path d="M77 56L67 38L75 40ZM122 79L137 38L139 52ZM134 87L156 69L148 84ZM125 112L131 123L146 126Z"/>
        <path d="M101 128L111 161L100 149ZM77 119L65 155L61 149ZM84 111L48 120L52 130ZM68 87L32 65L57 91Z"/>
      </g>
      <use class="frame" href="#mirror-frame"/>
      <path class="impact" d="M96 8L101 75 151 39 109 89 186 97 110 103 141 152 99 108 95 185 87 109 50 147 80 101 12 96 80 87 51 42 90 79Z" fill="#fff8d3"/>
    </svg>`;
    const pieces=el.querySelectorAll('.splinters path');
    pieces.forEach((piece,i)=>piece.style.transformOrigin=joints[i].join('px ')+'px');
    return pieces;
  }

  function mirrorBreak(id) {
    const el=seatProp(id,'looking-glass mirror-break',1.25);
    const pieces=mirrorPieces(el);
    animate(el,[{opacity:0,transform:'scale(.68)'},{opacity:1,transform:'none',offset:.16},
      {transform:'rotate(-6deg)',offset:.24},{transform:'none',offset:.31},{opacity:1,offset:.68},{opacity:0}],750)
      .onfinish=()=>el.remove();
    animate(el.querySelector('.frame'),[{opacity:1,transform:'none'},
      {opacity:0,transform:'scale(1.14,1.04)'}],205,209);
    animate(el.querySelector('.impact'),[{opacity:0,transform:'scale(.05)'},
      {opacity:1,transform:'scale(.95)',offset:.29},{opacity:0,transform:'scale(1.24)'}],216,122);
    const glass=el.querySelector('.splinters');
    animate(glass,[{strokeOpacity:0},{strokeOpacity:1}],77,112);
    animate(el.querySelector('.chips'),[{opacity:0,transform:'scale(.12) rotate(-42deg)'},
      {opacity:1,transform:'scale(.88) rotate(-15deg)',offset:.28},{opacity:0,transform:'scale(1.75) rotate(33deg)'}],397,201);
    const scatter=[[7,-23,14],[28,-19,-32],[19,1,41],[13,21,-17],[-7,7,48],[-27,16,-13],[-19,-4,33],[-21,-24,-7]];
    for (const [i,piece] of pieces.entries()) {
      const [x,y,spin]=scatter[i];
      animate(piece,[{transform:'none',easing:'ease-out'},
        {transform:`translate(${x}px,${y-8}px) rotate(${spin}deg)`,offset:.41,easing:'ease-in'},
        {transform:`translate(${x*1.5}px,${y+45}px) rotate(${spin*3}deg) scale(.28,.63)`}],480,213+i*5);
    }
    glints(el,[[92,97,1.3],[56,55,.87],[163,128,.92],[73,157,.62]],221);
  }

  function mendMirror(id) {
    const el=seatProp(id,'looking-glass mirror-mend',1.25);
    const pieces=mirrorPieces(el);
    for (const [i,piece] of pieces.entries()) {
      const side=i<4?1:-1;
      animate(piece,[
        {opacity:0,transform:`translate(${side*28}px,58px) rotate(${side*105}deg) scale(.23,.65)`},
        {opacity:1,transform:`translate(${side*12}px,-7px) rotate(${side*-19}deg)`,offset:.62,easing:'ease-in'},
        {transform:'none'}
      ],315,(i*3%8)*16);
    }
    animate(el.querySelector('.frame'),[{opacity:0,transform:'scale(1.1)'},{opacity:1,transform:'none'}],180,245);
    animate(el.querySelector('.chips'),[{opacity:0,transform:'scale(1.3)'},{opacity:1,offset:.5},{opacity:0,transform:'scale(.1)'}],310,65);
    animate(el.querySelector('.impact'),[{opacity:0,transform:'scale(.14)'},{opacity:1,offset:.22},
      {opacity:0,transform:'scale(.97,.36)'}],180,386);
    animate(el.querySelector('.splinters'),[{strokeOpacity:1},{strokeOpacity:0}],100,402);
    animate(el,[{opacity:1},{opacity:0}],130,442).onfinish=()=>el.remove();
    const mirror=lookingGlass(id,'mirror-sealed',405,355,1.25);
    animate(mirror,[{opacity:0},{opacity:1,offset:.26},{opacity:1,offset:.58},
      {opacity:0,transform:'perspective(380px) rotateY(-65deg) scale(.84)'}],355,405).onfinish=()=>mirror.remove();
    glints(mirror,[[145,60,1.2],[66,123,.75]],448);
  }

  // 只随真正发生的镜世摸牌回流，牌背仍从牌堆起飞。
  function mirrorRebate(from,to) {
    const tip=skillFlight(from,to,'#c898ef',`
      <g fill="url(#mirror-glass)" stroke="#ffefff" stroke-width="2">
        <path d="M-13-10L24-3L-4 14Z"/><path d="M-31-13L-16-3L-27 4Z"/><path d="M-26 9L-20 17L-9 8Z"/>
      </g><use href="#fx-gleam"/>`);
    if (tip) animate(tip.firstElementChild,[{transform:'rotate(-66deg)'},{transform:'rotate(112deg)'}],330);
    pulse(to,'#e2bcff',282);
  }

  // 单目标折射沿两面镜子的连线传递，折射光先接触原镜，随后在新镜里显现。
  function mirrorReflect(from,to) {
    const a=point(seat(from)),b=point(seat(to));
    const dx=b.x-a.x,dy=b.y-a.y,side=dx<0?-1:1;
    const source=lookingGlass(from,'mirror-source',0,515,1.19);
    const target=lookingGlass(to,'mirror-target',280,490,1.19);
    const ray=place('mirror-ray',a);
    ray.style.width=Math.hypot(dx,dy)+'px';
    ray.style.rotate=Math.atan2(dy,dx)+'rad';
    ray.innerHTML=`<svg viewBox="0 0 200 48" preserveAspectRatio="none">
      <path d="M0 24L92 7 73 17 184 13 200 24 118 39 127 30 20 36Z" fill="#ad72bd" opacity=".75"/>
      <path d="M0 24L160 15 200 24 39 33Z" fill="#f7cde8"/>
      <path d="M0 24L161 19 200 24 43 29Z" fill="#fff"/>
    </svg>`;
    animate(ray,[{transform:'scaleX(0)',opacity:0},{opacity:1,offset:.21},
      {transform:'scaleX(1)',offset:.62},{opacity:.94,offset:.8},{opacity:0,transform:'scaleY(.1)'}],413,156)
      .onfinish=()=>ray.remove();
    animate(source,[{opacity:0,transform:'scale(.45)'},{opacity:1,transform:'none',offset:.26},
      {opacity:1,transform:`perspective(360px) rotateY(${side*47}deg)`,offset:.61},
      {opacity:0,transform:`perspective(360px) rotateY(${side*90}deg) scale(.77)`}],515).onfinish=()=>source.remove();
    animate(target,[{opacity:0,transform:`perspective(360px) rotateY(${side*-90}deg) scale(.65)`},
      {opacity:1,transform:'scale(1.06)',offset:.33},{opacity:1,transform:'none',offset:.7},
      {opacity:0,transform:'scale(.73)'}],490,280).onfinish=()=>target.remove();
    glints(source,[[98,96,1.8]],99);
    glints(target,[[95,104,1.9],[123,68,.83]],365);
    pulse(to,'#efc5ff',388);
  }

  function mirrorGuard(ids) {
    for (const id of ids) boxOf(seat(id));
    for (const id of ids) {
      const el=lookingGlass(id,'mirror-guard',0,755,1.16);
      el.querySelector('svg').insertAdjacentHTML('beforeend',`
        <g class="ward">
          <circle cx="100" cy="100" r="84" stroke="#ffe5fb" stroke-width="2" stroke-dasharray="70 16 4 12"/>
          <path d="M11 64Q-6 122 44 160Q7 122 11 64M189 135Q206 78 156 40Q196 83 189 135" fill="#fce9fc"/>
          <path d="M37 90Q100 15 163 90Q100 162 37 90Z" fill="#925bb6" fill-opacity=".16" stroke="#fff0fc" stroke-width="2"/>
          <circle cx="100" cy="90" r="21" fill="url(#mirror-light)" stroke="#fff3ff" stroke-width="2"/>
        </g>`);
      animate(el,[{opacity:0,transform:'scale(.58) translateY(20px)'},
        {opacity:1,transform:'none',offset:.26},{transform:'scale(.93,.81)',offset:.36},
        {transform:'scale(1.03)',offset:.53},{opacity:1,offset:.68},{opacity:0,transform:'scale(.95)'}],755)
        .onfinish=()=>el.remove();
      animate(el.querySelector('.ward'),[{opacity:0,transform:'scale(.52)'},
        {opacity:1,transform:'scale(.94)',offset:.34},{opacity:.88,offset:.61},{opacity:0,transform:'scale(1.17)'}],412,194);
      glints(el,[[100,87,1.82]],223);
    }
  }

  // 以公开的弃牌者或阵亡者为起点。自己弃牌、开局和暗置时，影从牌边卷入。
  // 每次结算独立播放，单次同时飞行的影不超过四条。
  function absorbShadows(id,from,amount) {
    const b=point(seat(id)), source=from!=null && from!==id && seat(from);
    const start=source && point(source);
    const remote=start && Math.hypot(b.x-start.x,b.y-start.y)>b.w*.5;
    const count=Math.min(4,amount), radius=Math.min(b.w,138);
    const {width,height}=layout();
    const inward=b.x<width/2 ? 1 : -1;
    const edge=Math.min(b.x,width-b.x)<radius*1.15;
    const vortex=shadowWell(id,'shadow-well');
    animate(vortex,[{opacity:0,transform:'scale(.08)'},{opacity:1,transform:'scale(.8)',offset:.29},
      {transform:'scale(.94)',offset:.68},{transform:'scale(.24)',opacity:1,offset:.84},{transform:'scale(.04)',opacity:0}],665,78)
      .onfinish=()=>vortex.remove();
    animate(vortex.querySelector('.vortex'),[{transform:'rotate(-12deg)'},{transform:'rotate(283deg)'}],642,78);
    pulse(id,'#ba96ff',400);
    for (let i=0;i<count;i++) {
      const side=i%2 ? -1 : 1;
      // 靠边的牌只在朝向桌内的一侧展开，避免影的面部越出屏幕。
      const approach=inward*side;
      const a=remote ? start : edge ?
        {x:b.x+radius*inward*(i<2 ? .33 : .71),y:b.y+radius*side*(i<2 ? .53 : .18)} :
        {x:b.x+radius*.42*approach,y:b.y+radius*(i<2 ? .46 : -.46)};
      const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
      const lane=count===1 ? .55 : side*(Math.floor(i/2)+.5);
      let bend=remote ? lane*Math.min(len*.32,radius*.77) : radius*approach*(edge ? .4 : .68);
      // 收窄同侧相邻座位之间的弧线，保留起点、终点和切线方向。
      const margin=radius*.46;
      for (const [center,limit,shift] of [[(a.x+b.x)/2,width,-dy/len],[(a.y+b.y)/2,height,dx/len]]) {
        if (!shift) continue;
        const room=(shift*bend>0 ? limit-center : center)-margin;
        if (Math.abs(shift*bend)>room) bend=Math.sign(bend)*Math.max(0,room)/Math.abs(shift);
      }
      const midX=(a.x+b.x)/2-dy/len*bend,midY=(a.y+b.y)/2+dx/len*bend;
      const node=place('seat-prop shadow-wisp',a);
      node.style.width=radius*(i ? .64 : .79)*(remote ? 1 : .8)+'px';
      node.innerHTML='<svg viewBox="-60 -60 120 120"><use href="#shade-wisp"/></svg>';
      const angle=Math.atan2(dy,dx);
      // 用切线转向，跨过 ±π 时角度连续，尾部始终指向影的来路。
      const frames=Array.from({length:13},(_,j)=>{
        const t=j/12,u=1-t;
        const x=u*u*a.x+2*t*u*midX+t*t*b.x-a.x,y=u*u*a.y+2*t*u*midY+t*t*b.y-a.y;
        const turn=angle+Math.atan2((1-2*t)*2*bend,len);
        const scale=Math.min(1,.16+t*5,u*4);
        return {opacity:Math.min(1,t*7,u*9),transform:`translate(${x}px,${y}px) rotate(${turn}rad) scale(${scale},${scale*(dx<0?-1:1)})`};
      });
      animate(node,frames,485,i*51).onfinish=()=>node.remove();
    }
  }

  // 两片刃共用铆钉为轴，先张口再剪合。判定、弃牌都完成才会剪断影子。
  function shearShade(id) {
    const steel=`
      <path d="M-3 2L-13-4L-27 1L-29-8L-18-13L-6-9L4-13Q65-14 112-4Q50 2 0 6Z"
        fill="url(#fx-steel)" stroke="#241832" stroke-width="2.6"/>
      <path d="M4-6L95-5L15 3Z" fill="#ffffff"/>
      <path d="M8-9L75-6L16-5Z" fill="#545780"/>
      <ellipse cx="-41" cy="-6" rx="17" ry="13" stroke="#22162c" stroke-width="12"/>
      <ellipse cx="-41" cy="-6" rx="17" ry="13" stroke="url(#fx-brass)" stroke-width="7"/>
      <path d="M-55-12Q-50-20-41-19L-47-17Z" fill="white"/>`;
    const el=seatArt(id,'shade-shears',`
      <g class="jaws">
        <g transform="translate(74 100) rotate(-19)">
          <g class="blade">${steel}</g><g class="blade"><g transform="scale(1 -1)">${steel}</g></g>
          <circle r="9" fill="url(#fx-gold)" stroke="#3e224a" stroke-width="2"/>
          <circle r="5" fill="#42253c"/><path d="M-3 2L3-2" stroke="#ffd787" stroke-width="2"/>
          <path class="snip" d="M0 1L57-4L65-25L69-5L123 1L71 4L61 25L62 4Z" fill="#fffcde"/>
        </g>
      </g>`,1.65);
    animate(el.querySelector('.jaws'),[{opacity:0,transform:'translate(-28px,18px) scale(.32) rotate(18deg)'},
      {opacity:1,transform:'scale(.88)',offset:.29},{transform:'scale(1.03)',offset:.53},
      {opacity:1,transform:'translate(6px,-2px) rotate(-6deg)',offset:.67},
      {opacity:0,transform:'translate(-16px,19px) rotate(-17deg) scale(.77)'}],480);
    el.querySelectorAll('.blade').forEach((blade,i)=>{
      const d=i?-1:1;
      animate(blade,[{transform:'rotate(0deg)'},{transform:`rotate(${d*35}deg)`,offset:.48,easing:'ease-in'},
        {transform:`rotate(${d*-4}deg)`,offset:.66},{transform:`rotate(${d*6}deg)`,offset:.8},
        {transform:`rotate(${d*2}deg)`}],412);
    });
    animate(el.querySelector('.snip'),[{opacity:0,transform:'scale(0)'},{opacity:1,transform:'scale(1)',offset:.22},
      {opacity:0,transform:'translateX(29px) scale(1,.1)'}],157,239);
    glints(el,[[135,79,1.3],[171,61,.68]],219);
  }

  // 同一个剪影从脚下揭起、拉长、再收进落点。场外影和寂静中不可见的起点只在本席旁显现。
  function ferryShade(id,cue,previous) {
    const cut=cue.label==='失影', entry=cue.label==='入影', back=cue.label==='取回影子';
    const home=point(seat(id)), peer=cue.sender!=null && cue.sender!==id && seat(cue.sender);
    const {width,height}=layout();
    const radius=Math.min(home.w,126);
    const other=peer ? point(peer) : {x:home.x+(home.x<width/2?1:-1)*radius*.8,
      y:home.y+(home.y<height/2?1:-1)*radius*.62};
    const a=cut?home:other,b=cut?other:entry?point(seat(id),.5,.86):home;
    if (entry) riseFromGrave(id,previous);
    const dx=b.x-a.x,dy=b.y-a.y,side=dx<0?-1:1;
    const bend=Math.hypot(dx,dy)*.27;
    const mx=Math.max(radius*.46,Math.min(width-radius*.46,(a.x+b.x)/2-dy*.16*side));
    const my=Math.max(radius*.52,Math.min(height-radius*.52,(a.y+b.y)*.5+((a.y+b.y)<height?1:-1)*bend));
    const shade=place('seat-prop stolen-shade',a);
    shade.style.width=radius+'px';
    shade.style.filter='none';
    shade.innerHTML=`<svg viewBox="-86 -86 172 172">
      <g fill="#100d20" stroke="${back?'#ffdb95':'#c29ddf'}" stroke-width="2.4" stroke-linejoin="round">
        <g class="train">
          <path d="M-21 3Q-22 24-60 45L-39 40Q-59 63-86 61Q-37 80 7 44L-5 61Q41 31 16-2Z"/>
          <path d="M-15 4Q-17 36-64 55L-38 44L-59 62Q-10 40 6 15L1 34Q20 21 12 2Z" fill="#3f2e61" stroke="none"/>
          <path d="M-28 31L-47 45M-10 43L-26 53M-35 62L-34 62" fill="none" stroke="#8776ac"/>
        </g>
        <path d="M-18-41Q-28-45-21-59L-25-56L-15-70L-11-67L-8-74L-6-69
          Q14-77 17-57L23-48L18-47L15-37L7-37L8-31L26-28L47-6L71-17L65-11
          L75-14L70-7L43 5L26-5L24 10L34 29L11 16L-5 24L-34 21L-23-8
          L-39 7L-60-4L-72-4L-60-9L-69-17L-42-6L-22-30L-10-32L-10-38Z"/>
        <path d="M-34 12L-9-18L-14 3L5-4Q-12 24-43 37L-17 12Z" fill="#59406e" stroke="none"/>
        <path d="M-14-61L-11-66L8-63M12-27L24-23L33-13" stroke="#977bb4" fill="none"/>
      </g></svg>`;
    // 先在空中停一拍，再加速收身。皮影的下摆反向甩出，取回时重新立起。
    const duration=cut?739:entry?347:648, lift=cut ? .34 : .13;
    const frames=Array.from({length:17},(_,i)=>{
      const t=i/16,u=Math.max(0,(t-lift)/(1-lift)),v=1-u;
      const x=2*u*v*(mx-a.x)+u*u*dx,y=2*u*v*(my-a.y)+u*u*dy;
      const k=Math.sin(Math.PI*u);
      const scale=t<lift ? .35+.63*t/lift : 1-.94*u**(back?16:6);
      return {opacity:Math.min(1,t*8,(1-t)*9),transform:`translate(${x}px,${y}px) rotate(${side*(k*31-9)}deg)
        scale(${side*scale*(1-.4*k)},${scale*(1+.17*k)}) skewX(${-23*k}deg)`};
    });
    animate(shade,frames,duration).onfinish=()=>shade.remove();
    animate(shade.querySelector('.train'),[{transform:'skewX(42deg)'},{transform:'skewX(0deg)',offset:lift},
      {transform:'skewX(-25deg) scaleY(1.3)',offset:.7},{transform:'skewX(15deg) scaleY(.2)'}],duration);
    if (cut) shearShade(id);
    if (!entry && (!cut || peer)) pulse(cut?cue.sender:id,back?'#ffdf98':'#c999ed',410);
  }

  // 手背朝向观众。前臂从土里伸出，腕部先压低，再让五指依次翻过土沿扣住。
  function graveHand() {
    const fingers=[[-24,-41,-28,.73],[-11,-50,-11,.94],[5,-53,5,1.06],[20,-47,18,.97],[29,-20,48,.78]];
    return `<g class="wrist" stroke="#251d32" stroke-width="2.5" stroke-linejoin="round">
      <g class="forearm">
        <path d="M-18-6L-12 38 -14 76 -8 107H39L31 54 18 1Z" fill="#746472"/>
        <path d="M-18 9L19 0 22 18 -12 32ZM-12 38L23 14 33 47 -14 70ZM-14 74L32 46 36 63 -11 91Z" fill="#c6b89e"/>
        <path d="M-11 16L7 9 11 15 -9 24ZM-6 39L16 27 19 39 -7 51ZM-10 58L14 45 5 54ZM-3 72L24 56 3 74Z" fill="#f8eaca" stroke="none"/>
        <path d="M-12 28L26 24M-12 54L29 34M-9 82L22 65M-4 91L33 74" fill="none" stroke-width="1.7"/>
        <path d="M7 6L16 35 12 45 25 87 38 101 31 50 19 0Z" fill="#44334e" opacity=".55" stroke="none"/>
        <path d="M-10 85L35 59 36 76 -10 94Z" fill="#a6928d"/>
        <path d="M-14 66L-3 85 6 78 8 94 23 72 24 84 37 70 42 109H-12Z" fill="#21182f" stroke="none"/>
      </g>
      <g class="palm">
        <path d="M-18 4L-33-27 -31-45 -23-49 -17-46 -15-57 -5-59 1-52 9-59 17-51 27-53 30-31 39-17 18 6Z" fill="#a7aa8b"/>
        <path d="M-30-39L-18-17 -6-1 -17 4 -30-27ZM4-7L18-42 14-15 31-30 36-17 16 6Z" fill="#555266" stroke="none"/>
        <path d="M-19-34L-12-15 -26-39 -17-46ZM-10-48L1-46 -1-16ZM8-48L13-42 5-24Z" fill="#eee6bd" stroke="none"/>
        <path d="M-26-25Q-6-13 28-36L33-21Q6-4-20-9Z" fill="#d7c8ad"/>
        <path d="M-25-20Q-1-12 30-30M-17-4L20 2" fill="none" stroke-width="1.6"/>
        ${fingers.map(([x,y,r,k])=>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})">
          <g class="finger">
            <path d="M-8 3L-10-17 -6-23 -6-40 -2-49 7-56 12-52 8-39 9-22 6-15 8 2" fill="#a9ad8c"/>
            <path d="M-5-21L-2-39 3-42 0-20 -5-9ZM-5-4L-6-15 -2-17Z" fill="#ede5bf" stroke="none"/>
            <path d="M3-14L6-35 10-24 6-14 8 3 2 5Z" fill="#555367" stroke="none"/>
            <path d="M-2-47Q2-54 12-57L9-43 2-41Z" fill="#504652" stroke-width="1.8"/>
            <path d="M-6-28L8-31M-7-18L6-20M-3-15L3-16" fill="none" stroke-width="1.7"/>
          </g></g>`).join('')}
      </g>
    </g>`;
  }

  function clawThrough(wrist,index) {
    const delay=308+index*146;
    const stretch=index ? .84 : 1;
    animate(wrist,[
      {transform:'translate(86px,243px) rotate(14deg) scale(.44,.05)',opacity:0},
      {transform:'translate(75px,204px) rotate(6deg) scale(.81,.72)',opacity:1,offset:.12,easing:'ease-out'},
      {transform:`translate(55px,${index?171:153}px) rotate(-6deg) scale(${stretch})`,offset:.29},
      {transform:'translate(47px,182px) rotate(-13deg) scale(.98)',offset:.44,easing:'ease-in'},
      {transform:'translate(40px,226px) rotate(-9deg) scale(.94)',opacity:1,offset:.58},
      {transform:'translate(40px,222px) rotate(-7deg) scale(.98)',opacity:1,offset:.82,easing:'ease-in'},
      {transform:'translate(10px,230px) rotate(-28deg) scale(.75)',opacity:0}
    ],849,delay);
    animate(wrist.querySelector('.forearm'),[
      {transform:'scaleY(.25)'},{transform:'scaleY(.89)',offset:.29},{transform:'scaleY(.58)',offset:.44},
      {transform:'scaleY(.1)',offset:.58},{transform:'scaleY(.12)',offset:.82},{transform:'scaleY(.08)'}
    ],849,delay);
    animate(wrist.querySelector('.palm'),[
      {transform:'scaleY(1)'},{transform:'scaleY(1)',offset:.42},
      {transform:'scaleY(.58)',offset:.59},{transform:'scaleY(.62)'}
    ],849,delay);
    for (const [i,finger] of wrist.querySelectorAll('.finger').entries()) {
      const flex=2-i;
      animate(finger,[
        {transform:`rotate(${flex*13}deg) scaleY(.4)`},
        {transform:`rotate(${-flex*5}deg) scaleY(1)`,offset:.24},
        {transform:'rotate(0deg) scaleY(.85)',offset:.42},
        {transform:`rotate(${flex*12}deg) scaleY(-1.86)`,offset:.58},
        {transform:`rotate(${flex*14}deg) scaleY(-1.55)`,offset:.78},
        {transform:'rotate(0deg) scaleY(-.45)'}
      ],795,delay+9*i);
    }
  }

  // 裂缝压住正在升起的牌底，手指和碎土在前景。旧牌留在特效层，
  // 直接用新座位做上升动作，因此中断、改速时也不会残留假牌。
  function riseFromGrave(id,previous) {
    const button=seat(id),at=point(button);
    const el=entryLayer('grave-rise',at);
    el.innerHTML=`<svg viewBox="0 0 200 270" preserveAspectRatio="none">
      <g transform="translate(100 232)">
        <g class="rift">
          <path d="M-128-10L-88-6 -102-15 -67-11 -59-23 -30-17 -4-27 19-17 58-23 75-9 126-19 98-4 154 2 94 9 110 17 69 13 24 25 2 18 -42 23 -81 12 -146 11 -104 4Z" fill="#0e0d19" stroke="#aa91ba" stroke-width="2"/>
          <path d="M-114 0L-87-5 -63 0 -43-10 -22-5 6-18 16-7 58-13 46-8 104-2 54 9 -22 15 -17 10 -71 11 -45 6Z" fill="#573e83"/>
          <path d="M-88 5L-45-1 -51-5 -11-2 20-6 13 0 66-4 90 5 29 11 15 17 -25 11Z" fill="#131022"/>
          <path d="M-119-8L-102-38 -68-26 -49-17 -82-11ZM68-13L89-31 101-29 117-14 89-9ZM-113 12L-68 4 -35 17 13 9 25 17 55 8 85 8 105-1 113 15 49 25 -13 30 -70 25Z" fill="#534557" stroke="#22172b" stroke-width="3"/>
          <path d="M-120-8L-103-38 -69-26 -99-29ZM80-18L89-31 102-29 112-18 94-25ZM-112 13L-68 4 -51 11 -67 9ZM-32 18L14 9 -1 17 19 24ZM66 14L102 0 94 10Z" fill="#c6a490"/>
          <path d="M-61-12L-24-18 -2-28 17-19 62-21 17-15 1-23 -21-12ZM-87 4L-48 9 -61 3 -14 14 -38 13ZM40 13L66 2 100 1 71 5Z" fill="#99fded"/>
        </g>
      </g>
      ${[1,-1].map(d=>`<g transform="translate(${100-d*89} 232) scale(${d} 1)">
        <g class="grave-smoke">
          <path d="M12 1C-56-32 14-70 -22-113C16-94-6-55 9-48Q21-39 14-67C54-26-10-27 39 1Z" fill="#60ecf1" opacity=".32"/>
          <path d="M17-3C-39-14-2-56-13-88C13-51-20-32 17-3M19-16Q21-47 43-53Q27-36 19-16" fill="#b6fbf9" opacity=".7"/>
        </g>
      </g>`).join('')}
      <g transform="translate(200 0) scale(-1 1)">${graveHand()}</g>
      ${graveHand()}
      <g class="earth-lip">
        <path d="M-2 235L26 231 38 234 61 222 77 230 91 224 103 230 129 221 137 229 165 224 176 235 198 232 183 247 106 253 65 247 35 246Z" fill="#342739" stroke="#170e23" stroke-width="2"/>
        <path d="M22 235L60 223 49 234 73 232 43 241ZM77 234L92 226 103 232 129 223 116 241 97 242ZM145 230L166 225 181 238 142 239Z" fill="#736070"/>
        <path d="M22 235L60 223 49 231ZM77 234L91 225 98 230ZM96 235L129 223 121 230ZM138 232L166 225 172 231 165 228Z" fill="#dfbda3"/>
      </g>
      ${Array.from({length:14},(_,i)=>`<g transform="translate(${i%2?142:58} 226)"><g class="clod">
        <path d="M-8-4L-1-10 10-6 6 7 -4 9Z" fill="#665265" stroke="#20162b" stroke-width="2"/>
        <path d="M-8-4L-1-10 10-6 4 0Z" fill="#cba996"/>
        <path d="M-4 9L4 0 10-6 6 7Z" fill="#332c3f"/>
      </g></g>`).join('')}
    </svg>`;
    if (previous && !previous.isConnected) {
      el.prepend(previous);
      animate(previous,[
        {opacity:.66,transform:'none',clipPath:'inset(0 0 0 0)',offset:.24,easing:'ease-in'},
        {opacity:.46,transform:'translateY(16%) rotate(5deg) scale(.91)',clipPath:'inset(0 0 26% 0)',offset:.59},
        {opacity:0,transform:'translateY(73%) rotate(-9deg) scale(.47)',clipPath:'inset(0 0 100% 0)'}
      ],420);
    }
    animate(el.querySelector('.rift'),[
      {transform:'scale(.01,0)',opacity:0},{transform:'scale(.76,.19)',opacity:1,offset:.14},
      {transform:'scale(1.08,1.18)',offset:.26},{transform:'scale(.98,.94)',offset:.42},
      {transform:'scale(1,1)',offset:.72,opacity:1},{transform:'scale(1.14,.54)',offset:.89},
      {transform:'scale(.18,0)',opacity:0}
    ],1250,78);
    for (const [i,smoke] of el.querySelectorAll('.grave-smoke').entries()) {
      animate(smoke,[{opacity:0,transform:'scale(.2,0)'},
        {opacity:1,transform:'scale(1,.9)',offset:.44},
        {opacity:.67,transform:'translate(-9px,-23px) skewX(12deg)',offset:.63},
        {opacity:0,transform:'translate(4px,-98px) scale(.45,.82)'}
      ],704,306+i*143);
    }
    // 前沿先遮住小臂，手指扣住地面后露出指尖。
    animate(el.querySelector('.earth-lip'),[{opacity:0},{opacity:1,offset:.2},
      {opacity:1,offset:.78},{opacity:0}],564,292);
    // 左手先伸出来，右手稍后跟上。
    const [right,left]=el.querySelectorAll('.wrist');
    clawThrough(left,0);
    clawThrough(right,1);
    for (const [i,dirt] of el.querySelectorAll('.clod').entries()) {
      const dx=(i%2?1:-1)*(25+i*7),height=57+i*25%93;
      animate(dirt,Array.from({length:9},(_,j)=>{
        const t=j/8;
        return {transform:`translate(${dx*t}px,${-4*t*(1-t)*height+t*21}px) rotate(${i*31+dx*t*4}deg) scale(${.4+i%4*.21})`,
          opacity:Math.min(1,t*5,(1-t)*3)};
      }),356+i%4*51,(i<10?296:681)+(i%2)*146+(i%5)*19);
    }
    // 整个过程中点击区域固定不动，牌框的投影和座位标记最后再恢复。
    turning.add(animate(button,[{boxShadow:'none',offset:0}],160,1190));
    for (const mark of button.querySelectorAll('.seat-overlays > *')) {
      turning.add(animate(mark,[{opacity:0},{opacity:1}],127,1220));
    }
    turning.add(animate(button.querySelector('.general'),[
      {transform:'translateY(88%) rotate(-6deg)',clipPath:'inset(0 0 100% 0)',opacity:0,easing:'ease-out'},
      {transform:'translateY(49%) rotate(4deg)',clipPath:'inset(0 0 62% 0)',opacity:1,offset:.28},
      {transform:'translateY(46%) rotate(3deg)',clipPath:'inset(0 0 59% 0)',offset:.39,easing:'ease-out'},
      {transform:'translateY(-4%) rotate(-2deg)',clipPath:'inset(0)',offset:.77,easing:'ease-in-out'},
      {transform:'none',clipPath:'inset(0)'}
    ],650,710));
    animate(el,[{opacity:1},{opacity:1,offset:.93},{opacity:0}],1380).onfinish=()=>el.remove();
  }

  // 僵尸的指令汇向优先目标，颓萎则在受保护的席位拉起绷带，或送出回复。
  function crewThread(id,cue) {
    const heal=cue.kind==='recover',command=cue.label==='僵尸',target=command?cue.targets[0]:id;
    const origins=command?cue.zombies:[cue.sender],color=heal?'#73ffd7':command?'#ff798b':'#efd7b4';
    for (const from of origins || []) {
      if (from==null || from===target) continue;
      const a=point(seat(from)),b=point(seat(target)),trail=place('skill-flight',{x:0,y:0});
      const path=trajectory(a,b,from===0 || target===0,trail);
      trail.innerHTML=`<svg stroke-linecap="round"><path d="${path}" stroke="#240f39" stroke-width="7" pathLength="1"/>
        <path d="${path}" stroke="${color}" stroke-width="2" pathLength="1"/></svg>`;
      for (const p of trail.querySelectorAll('path')) {
        p.style.strokeDasharray='1 1';
        animate(p,[{strokeDashoffset:1},{strokeDashoffset:0,offset:.54},{strokeDashoffset:-1}],510);
      }
      animate(trail,[{opacity:1},{opacity:1,offset:.65},{opacity:0}],520).onfinish=()=>trail.remove();
    }
    pulse(target,color,218);
    if (heal) return seatHealth(id,1);
    const el=seatArt(target,'crew-threads',[0,1,2].map(i=>`
      <g><g transform="rotate(${command?-40:i===1?37:-28} 100 100)">
        <g transform="translate(100 ${command?83+i*19:78+i*22})"><g class="wrap">
          ${command?'<path d="M-81-1Q-27-6 79 1Q-31 9-81-1" fill="#311230" stroke="#ff7880" stroke-width="3"/>':
          '<path d="M-77-11Q-16-4 77-13V10Q0 18-77 9Z" fill="#f4e4c3" stroke="#4d3544" stroke-width="3"/><path d="M-75 2L31 6M-37-3L74-7" stroke="#ae8d76" stroke-width="2"/>'}
        </g></g>
      </g></g>`).join(''),1.36);
    el.querySelectorAll('.wrap').forEach((wrap,i)=>{
      animate(wrap,[{opacity:0,transform:'scaleX(0)'},{opacity:1,transform:'scaleX(1.15)',offset:.4},
        {opacity:1,transform:'scaleX(.93)',offset:.73},{opacity:0,transform:'translateY(9px) scale(1,.13)'}],371,204+i*71);
    });
  }

  function shadeAsh(id) {
    const el=seatArt(id,'shade-ash',[-2,-1,0,1,2].map(i=>`
      <g><g transform="translate(${100+i*26} ${147-Math.abs(i)*9}) rotate(${i*9}) scale(${i%2?-.8:1} ${[.72,1.1,1.33,.76,.93][i+2]})">
        <g class="cinder"><path d="M0 15Q-35-9-8-46L-10-28Q14-48-6-85Q16-73 18-38L22-49Q36-6 0 15"
          fill="${i%2?'#fe932d':'#c63c36'}" stroke="#ea7133" stroke-width="2"/>
          <path d="M0 10Q-17-4 4-23L8-43Q28-4 0 10" fill="#ffec93"/>
          <path d="M-4-83L-13-94L-14-81ZM16-63L20-76L22-68Z" fill="#21172c" stroke="#ffbd65"/></g>
      </g></g>`).join(''),1.33);
    el.querySelectorAll('.cinder').forEach((fire,i)=>animate(fire,[
      {opacity:0,transform:'scale(.24)'},{opacity:1,transform:'scale(1,1.28)',offset:.36},
      {opacity:.88,transform:'translate(7px,-26px) skewX(-9deg)',offset:.67},
      {opacity:0,transform:'translate(-3px,-65px) scale(.3)'}],534,[58,155,0,91,183][i]));
  }

  function shadowWell(id,kind,extra='') {
    const el=seatProp(id,kind,1.44);
    el.innerHTML=`<svg viewBox="0 0 200 200" fill="none">
      <g class="vortex">
        <g transform="translate(100 100)">
          ${[0,90,180,270].map(angle=>`<use href="#shade-hook" transform="rotate(${angle})"/>`).join('')}
          <circle r="36" fill="url(#shade-core)"/>
          <path d="M-12-28Q25-38 29 3Q24-25-12-28ZM-30-2Q-18 39 20 20Q-17 45-30-2Z" fill="#a090ff"/>
        </g>
      </g>${extra}</svg>`;
    return el;
  }

  // 灌体由内向外炸开；暴风以横向风带升起，避免和逐次吸影混淆。
  function shadowSurge(id,awaken) {
    const face=`<path d="M21 53L59 68 47 43 84 67 88 49 102 69 136 42 129 64 181 42 157 91 173 84
      141 129 116 137 98 157 62 127 26 118 43 100 19 81 38 83Z" fill="#0a0822" stroke="#aa85ff" stroke-width="3"/>
      ${[-1,1].map(s=>`<g transform="translate(100 101) scale(${s} 1)">
        <path d="M5-1L63-26Q49 24 5-1Z" fill="#7856ff"/>
        <path d="M9 0L55-18Q45 11 9 0Z" fill="#efffff"/>
        <path d="M27-6L35-9 32 0Z" fill="#372270"/>
        <path d="M6-5L34-32 28-20 63-34Z" fill="#6542ce"/>
        <path d="M4 17L35 11 20 17 28 16 10 24Z" fill="#96ecff"/>
      </g>`).join('')}`;
    const winds=[0,1,2].map(i=>`<g transform="translate(100 ${54+i*44}) scale(${1-i*.22} .35) rotate(-13)">
      <path d="M-99 1C-105-66 84-86 100-14C76-55-59-58-80-10C-100 35 75 59 99-14C94 43 7 86-65 48Z"
        fill="#311677" stroke="#85dfff" stroke-width="5"/>
      <path d="M-74 17Q25 58 83 0Q43 65-74 17Z" fill="#fff"/>
    </g>`).join('');
    const el=shadowWell(id,'shadow-storm',`<g class="surge">${awaken?face:winds}</g>`);
    const surge=el.querySelector('.surge');
    surge.style.transformOrigin='100px 100px';
    animate(el.querySelector('.vortex'),[{transform:'scale(.05)'},{transform:'scale(1.13) rotate(-182deg)',offset:.52},
      {transform:'scale(1.26) rotate(-240deg)',opacity:0}],754);
    animate(surge,awaken ? [{transform:'scale(.17,.02)',opacity:0},{opacity:1,transform:'scale(.91,.08)',offset:.27},
      {transform:'scale(1.14)',offset:.43},{transform:'scale(.98)',offset:.59},{transform:'scale(1.03)',offset:.82},
      {transform:'scale(1.3,.06)',opacity:0}] :
      [{transform:'translateY(58px) scale(.3)',opacity:0},{transform:'translateY(19px) scale(1.07)',opacity:1,offset:.33},
        {transform:'translateY(-10px) scale(.91)',offset:.72},{transform:'translateY(-60px) scale(.55)',opacity:0}],750);
    animate(el,[{opacity:0},{opacity:1,offset:.11},{opacity:1,offset:.81},{opacity:0}],770).onfinish=()=>el.remove();
    glints(el,[[40,75,1.14],[154,78,.95],[131,159,.77]],310);
    pulse(id,'#aedaff',238);
  }

  function spendShadows(id,sword) {
    const el=seatArt(id,'shadow-split',`
      <g class="slash">
        <path d="M10 171Q50 93 176 23L103 89 136 70 72 126 92 99Z" fill="#2d155c" stroke="#b39eff" stroke-width="4"/>
        <path d="M11 171L94 90 67 104 181 18 91 106 112 93Z" fill="#c1faff"/>
      </g>
      ${sword?'<g class="steel"><use href="#fx-katana"/></g>':''}
      ${[-1,1].map(d=>`<g class="smoke"><use href="#shade-wisp" transform="translate(100 100) rotate(${d===1?30:210}) scale(.54)"/></g>`).join('')}`,1.26);
    for (const [i,smoke] of el.querySelectorAll('.smoke').entries()) {
      const d=i?1:-1;
      animate(smoke,[{opacity:0,transform:'scale(.05)'},{opacity:1,transform:`translate(${d*32}px,${d*16}px)`,offset:.46},
        {opacity:0,transform:`translate(${d*81}px,${d*60}px) scale(.2)`}],530,108);
    }
    animate(el.querySelector('.slash'),[{transform:'scale(.05)'},{transform:'scale(1.1)',offset:.37},{transform:'scale(.85)',opacity:0}],484);
    if (sword) animate(el.querySelector('.steel'),[{transform:'rotate(-110deg) scale(.2)'},{transform:'rotate(-37deg)',offset:.49},
      {transform:'rotate(-32deg)',offset:.76},{transform:'rotate(-18deg) translateX(46px)',opacity:0}],650);
    glints(el,[[113,86,.84],[151,54,.6]],225);
  }

  function play({cue,focus,card},face,portraitSrc,auto,previous) {
    if (!cue) return;
    if (!reduced.matches) {
      if (cue.kind==='status') {
        if (previous && !previous.isConnected && cue.label!=='入影' && entryTime({cue,focus})) {
          return splitPersona(focus.id,previous,cue.label==='白马');
        }
        if (cue.label==='白马' && cue.skill==='白马') return swordWind(focus.id,'白马');
        if (cue.label==='卡文迪许' && cue.skill==='俊美') return roseFlourish(focus.id,true);
        if (cue.label==='极剑') {
          if (cue.count) swordWind(focus.id,'极剑',cue.count);
          return;
        }
        if (cue.label==='屠戮') {
          const two=cue.first!=null && cue.sender!==cue.first;
          if (two) duelistPass(cue.sender,cue.first,'屠戮');
          return duelistPass(cue.first ?? cue.sender,focus.id,'屠戮',two?194:0);
        }
      }
      if (cue.kind==='draw' && cue.skill==='公子' && cue.count) {
        if (cue.sender!=null) skillFlight(cue.sender,focus.id,'#ff8386',rosePetal);
        roseFlourish(focus.id);
      }
      // 切回卡文迪许后手中仍可保留刺杀。同一目标只飞一次剑，圆桌保留落花。
      if (cue.roundTable) for (const id of cue.roundTable) {
        if (cue.sharpBlade || cue.fireFist || cue.skill) roseFlourish(id);
        else duelistPass(cue.source,id,'圆桌');
      }
      if (cue.kind==='attack' && (cue.roundTable || cue.sharpBlade) && !cue.fireFist && !cue.skill && !cue.moon) {
        if (cue.sharpBlade) cue.targets.forEach((id,i)=>duelistPass(cue.source,id,'刺攻',Math.min(i,2)*72));
        else for (const id of cue.targets) if (!cue.roundTable.includes(id)) aim(cue.source,[id],cue.name,false);
        return;
      }
    }
    if (cue.kind === 'moon' && (auto || focus.id!==0)) moonVolley(cue,face,focus.id);
    if (!reduced.matches && cue.kind==='attack') {
      if (cue.skill==='狂死') return frenzyCut(focus.id,cue);
      if (cue.skill==='遇害') return ambush(focus.id,cue.source);
    }
    // 多目标出牌及连击先读完所有落点，再创建飞牌、连线和光圈。
    if (!reduced.matches && (cue.kind==='use' || cue.skill==='乱打' || cue.skill==='垂击') && cue.targets?.length>1) {
      for (const id of cue.targets) boxOf(seat(id));
    }
    if (!reduced.matches && cue.skill==='乱打' && (cue.kind==='attack' || cue.kind==='use')) {
      for (const id of cue.targets) rubberBarrage(cue.source,id);
    } else if (!reduced.matches && cue.skill==='垂击') {
      for (const id of cue.targets) earWhips(cue.source,id);
    } else if (!reduced.matches && cue.fireFist) {
      fireFist(cue.source,cue.targets,cue.fireFist==='strong');
    } else if (cue.kind === 'attack') aim(cue.source,cue.targets,cue.name,false,cue.moon);
    if (cue.kind === 'draw' && cue.count && !reduced.matches) {
      if (cue.mirrorFrom!=null) mirrorRebate(cue.mirrorFrom,focus.id);
      draw(focus.id,cue.count);
      if (cue.skill==='光合' || cue.bud) sprout(focus.id,105);
      if (cue.skill==='梦魇') nightmareDraw(focus.id);
      if (cue.skill==='执念') obsessionPetals(focus.id);
    }
    if (!reduced.matches) {
      if (cue.kind==='compare' && cue.skill==='义愤') return furyClash(focus.id,cue.players[1].id,cue.won);
      if (cue.skill==='禁锢') for (const id of cue.targets) ninjaBind(id,id===cue.source);
      if (cue.defector!=null) ninjaDart(cue.defector,focus.id);
      if (cue.kind==='status') {
        if (cue.label==='假投') return ninjaSmoke(focus.id,cue.faction);
        if (cue.label==='愚忠') return loyalGuard(focus.id,cue.skipped==='弃牌');
        if (cue.label==='御庭') return courtBloom(focus.id,cue.sender);
      }
      if (cue.skill==='求援') {
        fireAppeal(cue.from,cue.to);
        if (cue.kind==='status') return;
      }
      if (cue.skill==='解放' && cue.kind==='status') {
        if (cue.flip) flipSeat(focus);
        return snapIrons(focus.id);
      }
      if (cue.label==='解放') return pulse(focus.id,cue.restored?'#ffbb54':'#bc9d80',45);
      if (cue.label==='除烙') return sunBrand(focus.id);
      if (cue.skill==='除烙') return pulse(focus.id,'#ffc04e',35);
      if (cue.skill==='不屈') return tigerSurf(focus.id,'repel');
      if (cue.defiant) tigerSurf(focus.id,'heal');
      if (cue.skill==='失爱') {
        if (cue.kind==='status') return tigerStrike(cue.sender,focus.id);
        tigerSurf(focus.id,'cost');
      }
      // 碎镜附在同一次伤害上，保留护甲或扣血结算。失去体力不会碎镜。
      if (cue.mirrorBreak) mirrorBreak(focus.id);
      if (cue.kind==='status') {
        if (cue.shadowAsh) return shadeAsh(focus.id);
        if (['失影','影影','入影','取回影子'].includes(cue.label)) return ferryShade(focus.id,cue,previous);
        if (cue.label==='颓萎' || (cue.label==='僵尸' && cue.targets?.length)) return crewThread(focus.id,cue);
      }
      if (cue.kind==='recover' && cue.skill==='颓萎') return crewThread(focus.id,cue);
      if (cue.firstShadow) absorbShadows(focus.id,cue.from,1);
      if (cue.kind==='status') {
        if (cue.label==='镜') {
          if (cue.skill==='镜世') return mendMirror(focus.id);
          return cue.mirrorTargets ? mirrorWorld(cue.mirrorTargets) : mirrorSet(focus.id);
        }
        if (cue.label==='镜镜') return mirrorSet(focus.id,cue.sender);
        if (cue.label==='反射') {
          if (cue.mirrorTo!=null) return mirrorReflect(cue.mirrorFrom,cue.mirrorTo);
          return mirrorGuard(cue.mirrorTargets || [focus.id]);
        }
        if (cue.skill==='百影' && cue.delta>0) return absorbShadows(focus.id,cue.shadowFrom,cue.delta);
        if ((cue.skill==='剑师' || cue.skill==='暴走') && cue.delta<0) return spendShadows(focus.id,cue.skill==='剑师');
        if (cue.label==='灌体' || cue.label==='暴风') return shadowSurge(focus.id,cue.label==='灌体');
      }
      if (cue.kind==='judge' && cue.label==='天洪') summonRain(focus.id);
      if (cue.kind==='status' && cue.skill==='天洪') return rainMark(focus.id,cue.sender);
      if (cue.skill==='暴雨' && cue.kind==='status') {
        if (cue.label==='免疫') return quenchFire(focus.id);
        if (cue.origin!=null && cue.routes && cue.targets) return rainStorm(cue);
      }
      if (cue.kind==='loss' && (cue.skill==='暴雨' || (cue.skill==='梦魇' && cue.nightmareOwner!=null))) {
        // 大蛇逐点断首的演出仍交给通用结算，避免重叠两套流失数字。
        if (focus.name==='黑炭大蛇') {
          pulse(focus.id,cue.skill==='暴雨'?'#7ceaff':'#bf9aff',0);
          return result(focus,cue);
        }
        if (cue.skill==='暴雨') return rainLoss(focus.id,cue.amount);
        return nightmareLoss(focus.id,cue);
      }
      // 属性增伤保留原有伤害、护甲及连环表现。
      if (cue.nightmareBonus) brokenCrown(focus.id);
      if (cue.skill==='自由' && cue.kind==='status') return breakChains(focus.id);
      if ((cue.skill==='自由' && cue.kind==='use') || (cue.skill==='笑颜' && cue.kind==='draw' && cue.count)) {
        const trick=cue.kind==='use';
        const clouds=seatArt(cue.source??focus.id,'cloud-flight',cloudWings,1.3);
        uncoil(clouds,trick?0:96);
      }
      if (cue.skill==='笑颜' && cue.kind==='status') return rubberRebound(focus.id);
      if (cue.skill==='笑颜' && (cue.kind==='recover' || cue.kind==='loss')) return liberationDrum(focus.id,cue);
      if (cue.skill==='信念') {
        conviction(focus.id,cue);
        if (cue.kind==='status') return;
      }
      if (cue.skill==='护伴') protectCrew(cue);
      if (cue.skill==='幽灵') {
        if (cue.sender!=null) return hauntAttacker(focus.id,cue.sender);
        return ghostVerdict(focus.id,cue);
      }
      if (cue.skill==='消极') return negativeSpirit(focus.id);
      if (cue.skill==='炸弹' && cue.sender!=null) return ghostFuse(focus.id,cue.sender);
      if (cue.label==='炸弹' && cue.lostSkills) return loseGhost(focus.id);
      if (cue.kind==='judge' && cue.label==='消极' && cue.passed) ghostFuse(focus.id);
      if (cue.negativeSource!=null) ghostBlast(focus.id,cue.negativeSource);
      if (cue.skill==='书室' && (cue.kind==='reveal' || cue.kind==='compare')) return readBook(cue,card,face,auto);
      if ((cue.skill==='书室' || cue.skill==='文书') && bookMagic(focus,cue)) return;
      if (cue.kind==='judge' && cue.label==='庸医') doctorsCase(focus.id);
      if (cue.kind==='status' && cue.skill==='残生' && cue.label==='毒 −1') return medicine(focus.id,cue);
      if (cue.skill==='庸医' || cue.skill==='服毒') {
        if (cue.kind==='recover') return drumBloom(focus.id,cue);
        if (cue.kind==='status') return medicine(focus.id,cue);
        if (cue.kind==='loss' || cue.kind==='move') {
          sideEffect(focus.id,cue);
          if (cue.kind==='loss') return;
        }
      }
      if (cue.poisonBonus) {
        lastSands(cue.poisoner,cue.poisonBonus,false);
        pulse(focus.id,'#ff9b55',215);
      }
      if (cue.kind==='loss' && cue.skill==='残生') return lastSands(focus.id,cue.amount,true);
      if (cue.skill==='魅惑') {
        if (cue.kind==='loss') return brokenCharm(focus.id,cue.amount);
        if (cue.kind==='move') charmFan(cue);
      }
      if (cue.skill==='花魁' && (cue.kind==='draw' || cue.kind==='move')) flowerComb(focus.id,cue.kind==='draw');
      if (cue.skill==='伪装' && cue.kind==='move') veilCost(focus.id,cue.count);
      if (cue.kind==='recover' && ['愚君','烹刑'].includes(cue.skill)) return blossom(focus.id,cue);
      if (cue.kind==='dodge' && cue.skill==='狂死') return frenzyCut(focus.id,cue);
      if (cue.skill==='感化') {
        reform(focus.id,cue);
        if (cue.kind==='loss') return;
      }
      if (cue.kind==='recover' && cue.skill==='契约') return oathReturn(focus.id);
      if (cue.kind==='status') {
        if (cue.label==='激素' && cue.gender && cue.injector!=null) return hormoneChange(focus,cue,portraitSrc);
        if (cue.label==='开国') return openingGate(focus.id,cue.recipient);
        if (cue.skill==='愚君') return bearHit(focus.id,cue);
        if (cue.label==='卧薪') return endure(focus.id);
        if (cue.skill==='附身' || cue.label==='伪装') return foxMask(focus.id,cue.label==='伪装',focus.name==='小紫');
        if (cue.label==='共处') return coexistTide(focus.id,cue.sender);
        if (cue.label==='感化') return reform(focus.id,cue);
        if (cue.label==='革职') return cue.lostSkills ? breakOath(focus.id,cue.lostSkills) : dismissal(focus.id,cue.amount);
        if (cue.label==='广播') return airwaves(focus.id,cue.sender);
        if (cue.label==='恶梦') {
          if (cue.lostSkills) return seatTag(focus.id,'abyss',cue.lostSkills.join('、')+'失效',40,false,620);
          return airwaves(focus.id);
        }
        if (cue.label==='牛鬼' && cue.immune) return oxVenom(focus.id,'immune');
      }
      if (cue.kind==='move' && cue.venomOwner!=null) oxVenom(cue.venomOwner,'convert');
      if (cue.kind==='use' && cue.skill==='牛鬼') oxVenom(cue.source,'recast');
      if (cue.cage) ironCage(cue.source ?? focus.id,cue.cage);
      if (cue.skill==='黒槛') ironCage(cue.linkedSeat);
      if (cue.gunner!=null) blackLances(cue.gunner,focus.id);
      if (cue.skill==='黄泉' || (cue.kind==='status' && (cue.skill==='魂汲' || cue.skill==='出窍' || cue.label==='出窍'))) {
        soulKing(focus.id,cue);
        return;
      }
      // 判黑直接防御与判红弃牌防御都只关门，后者还要保留弃牌移动。
      if (cue.skill==='门门') {
        shutDoor(cue.from ?? focus.id);
        if (cue.kind==='status') return;
      }
    }
    const cut=cue.kind==='status' && !reduced.matches &&
      (HeroProfiles.transformationFor(focus,cue.label) || HeroProfiles.skillEffectFor(cue.label,cue.ownerName || focus.name));
    if (cue.label==='筹款') {
      if (!reduced.matches) charityFan(focus.id,cue);
      else if (cue.kind==='status') result(focus,cue);
      if (cue.kind==='recover') result(focus,{kind:'recover'});
    } else if (cue.kind==='status' && cue.label==='生命归还' && !reduced.matches) {
      lifeLocks(focus.id);
    } else if (cue.kind==='status' && ['逃亡得牌','广播得毒','恶梦得毒'].includes(cue.label) && card && !reduced.matches) {
      gainCard(focus.id,card,face,cue);
    } else if (cue.kind==='status' && cue.label==='吞食' && !reduced.matches) {
      devourDrain(cue.from,focus.id);
    } else if (cue.kind==='status' && cue.label==='归还' && !reduced.matches) {
      shuffleLifeCards(face);
    } else if (cue.kind==='status' && cue.label==='重现' && !reduced.matches) {
      bloomRecreate(focus.id,cue.gained);
    } else if (cue.kind==='status' && cue.label==='暴食' && !reduced.matches) {
      witherGluttony(focus.id,cue.lost);
    } else if (cue.kind==='status' && cue.label==='交易' && !reduced.matches) {
      tradeRing(focus.id,cue.amount);
    } else if (cut) {
      cutIn(focus,cut,portraitSrc);
    } else if (['loss','dodge','recover','status'].includes(cue.kind)) result(focus,cue);
    if (reduced.matches) return;
    if (cue.kind==='use' && cue.skill==='酒保') serveWine(cue.source,card?.suit);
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
  return { play:perCue(play), aim:perCue(aim), clear, setSpeed, entryTime, moonRow, turnMoonCards, venomMark };
})();
