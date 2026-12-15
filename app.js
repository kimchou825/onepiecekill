'use strict';

(() => {
  const { Game, bot, cards, roles, identities, range, limit, red } = ZhuLu;
  const $ = id => document.getElementById(id);
  const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
  const badge = r => `<span class="badge" data-role="${r}" title="${roles[r]?.name || '身份未知'}">${r}</span>`;
  const counts = (n, r) => `<span>${badge(r)}<b>${n}</b></span>`;
  const faction = { 魏: 'wei', 蜀: 'shu', 吴: 'wu', 群: 'qun' };
  let game, me, stream, step, selected, targets, marks, timer;
  let auto = false, speed = 1, sound = true, audio;
  let required = false;
  const panel = $('panel');

  function dial() {
    const lines = [];
    for (let i=0; i<8; i++) {
      const strokes = [0,1,2].map(n => {
        const y = 17 + n*6;
        return `<path stroke-width="3.6" d="M-18 ${y} ${i & 1<<n ? 'h14m8 0h14' : 'h36'}"/>`;
      });
      lines.push(`<g transform="rotate(${i*45}) translate(0 -235)">
        <path d="M-78 46 -37 29h10m54 0h10l41 17M-59 50l34-13h50l34 13"/>
        ${strokes.join('')}
        <path d="m0 -8 7 7-7 7-7-7Z M-9 -1h-22m40 0h22"/>
      </g>`);
    }
    for (let i=0; i<96; i++) {
      lines.push(`<path transform="rotate(${i*3.75})" d="M0 247v-${i%3 ? 3 : 7}"/>`);
    }
    $('dial').innerHTML = `<svg viewBox="-255 -255 510 510" stroke="currentColor" fill="none">
      ${[182,186,216,231,248,251].map(r=>`<circle r="${r}"/>`).join('')}
      ${lines.join('')}</svg>`;
  }

  function tone(kind) {
    if (!sound || !window.AudioContext) return;
    audio ||= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    const oscillator = audio.createOscillator(), gain = audio.createGain();
    const t = audio.currentTime;
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(kind === 'select' ? 620 : kind === 'damage' ? 150 : 410,t);
    oscillator.frequency.exponentialRampToValueAtTime(kind === 'damage' ? 42 : 240,t+0.13);
    gain.gain.setValueAtTime(0.07,t);
    gain.gain.exponentialRampToValueAtTime(0.0001,t+0.18);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(t);
    oscillator.stop(t+0.2);
  }

  function start(options) {
    clearTimeout(timer);
    panel.close();
    auto = false;
    game = new Game(options);
    me = game.players[0];
    marks = {};
    stream = game.run();
    // The first draw is already recorded. Start the introductory table
    // on the decision itself so the cards are clickable immediately.
    if (options.tutorial) stream.next();
    advance();
  }
  function advance(answer) {
    clearTimeout(timer);
    hideTip();
    selected = [];
    targets = [];
    let result = stream.next(answer);
    // Wait on human decisions. Action events provide the pacing for bots.
    while (!result.done && result.value.type !== 'event' && result.value.p !== me) {
      result = stream.next(bot(game,result.value));
    }
    step = result.value;
    if (result.done) {
      auto = false;
      render();
      showResult();
      return;
    }
    if (step.type === 'event' && audio) tone(step.text.includes('受到') ? 'damage' : 'play');
    render();
    schedule();
  }
  function schedule() {
    clearTimeout(timer);
    if (game.winner || panel.open) return;
    if (step.type === 'take' && !auto) return showTake();
    if (step.type === 'event' || auto) {
      const delay = step.type === 'event' && step.text.includes('阵亡') ? 1400 : 810;
      timer = setTimeout(() => advance(bot(game,step)), delay / speed);
    }
  }
  function myTurn() {
    return !game.winner && !auto && step.p === me;
  }
  function plan() {
    return myTurn() && step.type === 'play' && selected.length ? game.plan(me,selected[0]) : null;
  }
  function isTarget(p) { return plan()?.targets.includes(p); }
  function ready() {
    if (!myTurn()) return false;
    if (step.type === 'discard') return selected.length === step.count;
    if (step.type === 'reply') return !!selected.length;
    const choice = plan();
    return choice && !choice.reason && targets.length >= choice.min;
  }
  function playSoundAndAdvance(answer) {
    tone('play');
    advance(answer);
  }
  function accept() {
    if (!ready()) return;
    if (step.type === 'discard') playSoundAndAdvance(selected);
    else if (step.type === 'reply') playSoundAndAdvance(selected[0]);
    else playSoundAndAdvance({ card: selected[0], targets });
  }
  function pass() {
    if (!myTurn()) return;
    if (step.type === 'discard') return resetChoice();
    if (['reply','play'].includes(step.type)) playSoundAndAdvance(null);
  }
  function resetChoice() {
    selected = [];
    targets = [];
    render();
  }
  function selectCard(card) {
    if (!myTurn() || (step.type === 'reply' && !step.options.includes(card))) return;
    hideTip();
    tone('select');
    if (selected.includes(card)) selected = selected.filter(c => c !== card);
    else if (step.type === 'discard') {
      if (selected.length < step.count) selected.push(card);
    } else selected = [card];
    targets = [];
    render();
  }
  function selectSeat(p) {
    if (!isTarget(p)) return showPlayer(p);
    hideTip();
    tone('select');
    if (targets.includes(p)) targets = targets.filter(t => t !== p);
    else if (targets.length === plan().max) targets = [...targets.slice(1),p];
    else targets.push(p);
    render();
  }

  function seat(p) {
    const own = p === me;
    const active = !game.winner && game.active === p && p.alive;
    const shown = own || p === game.lord || !p.alive || game.winner;
    const role = shown ? p.role : marks[p.id] || '?';
    const statuses = [...p.gear.map(c=>c.name), ...p.delays.map(c=>c.name), ...(p.linked ? ['连营'] : []),
      ...(active && game.boost ? ['酒'] : [])];
    const tag = statuses.map(s=>`<small class="${cards[s].kind === '装备' ? '' : 'effect'}">${s}</small>`).join('');
    const hearts = Array.from({length:p.max}, (_,i) => `<i class="${i < p.hp ? 'full' : ''}">${icon('heart')}</i>`).join('');
    const classes = ['seat', 'seat'+p.id, faction[p.faction], !p.alive && 'dead',
      active && 'active', isTarget(p) && 'targetable', targets.includes(p) && 'chosen',
      step.focus === p && !game.winner && 'focus'].filter(Boolean).join(' ');
    return `<button class="${classes}" data-seat="${p.id}" aria-label="${p.name}，${shown ? roles[role].name : '身份未知'}，体力 ${p.hp}，手牌 ${p.hand.length}">
      <div class="portrait" aria-hidden="true"></div>
      <i class="corner"></i><i class="corner"></i>
      <span class="flag">${p.faction}</span>
      ${badge(role)}
      <div class="tags">${tag}</div>
      ${!p.alive ? '<strong>阵亡</strong>' : ''}
      ${targets.includes(p) ? '<em>'+icon('check')+'</em>' : ''}
      <div class="seat-name">${p.name}${own ? '<small>我</small>' : ''}</div>
      <div class="stats"><span class="hp">${hearts}</span><span class="held">${icon('cards')}${p.hand.length}</span></div>
    </button>`;
  }
  function face(c) {
    const kind = cards[c.name].kind;
    return `<span class="face ${red(c) ? 'red' : ''}" data-kind="${kind}">
      <span class="rank">${c.rank}<b>${c.suit}</b></span>
      <span class="kind">${kind}</span>
      <span class="illustration" aria-hidden="true"></span>
      <strong class="${c.name.length>2 ? 'long' : ''}">${c.name}</strong>
      <span class="ornament"></span>
    </span>`;
  }
  function handCard(c) {
    const chosen = selected.includes(c);
    const dim = myTurn() && step.type === 'reply' && !step.options.includes(c);
    const glow = myTurn() && step.type === 'reply' && !dim;
    return `<button class="card${chosen ? ' selected' : ''}${dim ? ' dim' : ''}${glow ? ' glow' : ''}"
      data-card="${c.id}" aria-label="${c.name} ${c.suit}${c.rank}" aria-pressed="${chosen}">${face(c)}</button>`;
  }
  function prompt() {
    if (game.winner) return ['对局结束','查看结算'];
    if (step.type === 'event') return [game.phase+'阶段',step.text];
    if (auto) return ['自动托管','电脑正在代你行动'];
    if (step.type === 'reply') {
      const need = [...new Set(step.options.map(c => c.name))].join(' / ');
      return ['请响应',step.reason + ' · ' + need];
    }
    if (step.type === 'take') return [step.name,'请选择目标区域的牌'];
    if (step.type === 'discard') return ['弃牌阶段',`请选择 ${step.count} 张手牌弃置（已选 ${selected.length} 张）`];
    const label = '出牌阶段';
    if (!selected.length) return [label,'请选择要使用的手牌'];
    const choice = plan();
    if (choice.reason) return [selected[0].name,choice.reason];
    if (targets.length) return [selected[0].name,'目标 · ' + targets.map(t => t.name).join('、')];
    if (choice.max === 2) return ['连营','选择一至两名角色，或直接重铸'];
    if (choice.min) return [selected[0].name, '请选择一名高亮角色作为目标'];
    return [selected[0].name,cards[selected[0].name].text];
  }
  function render() {
    $('roles').innerHTML = Object.keys(roles).map(r => counts(
      identities.filter(role => role === r).length - game.players.filter(p => !p.alive && p.role === r).length, r
    )).join('');
    $('round').textContent = '第 ' + game.round + ' 轮';
    $('draw-count').textContent = game.pile.length;
    const top = game.discard.at(-1);
    $('discard').innerHTML = (top ? face(top) : '<div class="empty">'+icon('pile')+'</div>') +
      '<span>弃牌堆 <b>'+game.discard.length+'</b></span>';
    $('opponents').innerHTML = game.players.slice(1).map(seat).join('');
    $('mine').innerHTML = seat(me);
    $('hand').style.setProperty('--count',Math.max(1,me.hand.length));
    $('hand').classList.toggle('crowded',me.hand.length > 7);
    $('hand').innerHTML = me.alive ? me.hand.map(handCard).join('') || '<div class="spectate">暂无手牌</div>'
      : '<div class="spectate">你已阵亡 · 正在观战</div>';
    const [phase,hint] = prompt();
    $('status').innerHTML = `<strong>${phase}</strong><span>${hint}</span>`;
    $('accept').disabled = !ready() && !game.winner;
    $('pass').disabled = (!myTurn() || (step.type === 'discard' && !selected.length)) && !game.winner;
    $('accept').textContent = game.winner ? '查看结算' : step.type === 'discard' ? '确认弃牌' :
      step.type === 'reply' ? '打出' : selected[0]?.name === '连营' && !targets.length ? '重铸' : '出牌';
    $('pass').textContent = game.winner ? '再来一局' : step.type === 'discard' ? '重新选择' :
      step.type === 'reply' ? '放弃' : '结束回合';
    $('auto').innerHTML = icon('bot') + (auto ? '取消托管' : '托管');
    $('auto').setAttribute('aria-pressed',auto);
    $('speed').innerHTML = icon('fast') + speed + '×';
  }

  function modal(name, body, lock = false) {
    clearTimeout(timer);
    hideTip();
    required = lock;
    $('close').hidden = lock;
    $('dialog-name').textContent = name;
    $('content').innerHTML = body;
    if (!panel.open) panel.showModal();
    $('content').scrollTop = 0;
  }
  function close() {
    if (required) return;
    panel.close();
    schedule();
  }
  function showNew() {
    modal('重新开局',`<p>选择你的身份。开局后会重新分配武将与手牌，当前进度将丢失。</p>
      <div class="choices">
        ${Object.entries(roles).map(([r,def])=>`<button data-start="${r}">${badge(r)}<div><b>${def.name}</b><span>${def.goal}</span></div></button>`).join('')}
      </div><button class="primary wide" data-start="随机">随机身份开局</button>`);
  }
  function showResult() {
    const won = game.winner.includes(me.role);
    const team = {主忠:'主公与忠臣',反:'反贼',内:'内奸'}[game.winner];
    modal(won ? '胜利' : '失败',`<p>第 ${game.round} 轮 · ${team}获胜</p>
      <div class="results">${game.players.map(p=>`<div>${badge(p.role)}${p.name}${p===me?'（我）':''}<small>${p.alive?'存活':'阵亡'}</small></div>`).join('')}</div>
      <button class="primary wide" data-new>再来一局</button>`);
  }
  function showTake() {
    const { target, name, visible, hidden } = step;
    modal(name + ' · ' + target.name,`<p>选择要${name === '夺粮' ? '获得' : '弃置'}的牌。</p><div class="choices">
      ${hidden ? '<button data-take="-1">随机一张手牌</button>' : ''}
      ${visible.map((c,i)=>`<button data-take="${i}">${target.gear.includes(c) ? '装备区':'判定区'} · ${c.name} ${c.suit}${c.rank}</button>`).join('')}
    </div>`,true);
  }
  function showPlayer(p) {
    const hidden = p !== me && p !== game.lord && p.alive && !game.winner;
    const effects = [...p.gear,...p.delays];
    const order = (p.id-game.lord.id+8)%8+1;
    modal(p.name+' · '+p.faction,`
      <p>${order} 号位　体力 ${Math.max(0,p.hp)} / ${p.max}　手牌 ${p.hand.length} 张</p>
      ${hidden ? `<h3>推测身份</h3><div class="marks">${['忠','反','内','?'].map(r=>`<button data-mark="${p.id}" data-as="${r}">${badge(r)}${roles[r]?.name || '清除'}</button>`).join('')}</div>`
      : `<h3>${roles[p.role].name}</h3><p>${roles[p.role].goal}</p>`}
      <h3>当前状态</h3>
      <p>攻击范围 ${range(p)}${p.alive && me.alive && p!==me ? '　与你的距离 '+ game.distance(me,p) : ''}${p.linked ? '　连营中' : ''}</p>
      ${p===game.active ? '<p>本回合已攻击 '+game.attacks+' / '+limit(p)+' 次</p>' : ''}
      <h3>装备与判定区</h3>
      ${effects.map(c => `<p><b>${c.name}</b>　${cards[c.name].text}</p>`).join('') || '<p>暂无牌</p>'}
    `);
  }
  function catalog() {
    const total = Object.values(cards).reduce((n,c) => n+c.count,0);
    modal('牌库 · 共 '+total+' 张',Object.entries(cards).map(([name,c])=>
      `<div class="entry"><b>${name}</b><small>${c.kind} × ${c.count}</small><p>${c.text}</p></div>`).join(''));
  }
  function showRules() {
    modal('军争八人场',`
      <p>你与七名电脑玩家同桌。主公身份公开，其余身份在阵亡时揭晓。全员无技能，主公 5 点体力，其余 4 点。</p>
      <h3>身份与胜利条件</h3>
      ${Object.entries(roles).map(([r,def])=>`<div class="goal">${counts(identities.filter(x=>x===r).length,r)}<span>${def.goal}</span></div>`).join('')}
      <h3>回合流程</h3>
      <p>每人起手四张，主公先行，按逆时针顺序行动。每回合依次准备、判定、摸两张牌、出牌、弃牌、结束。弃牌后手牌数不能超过当前体力。</p>
      <p>每回合通常可攻击一次。距离按存活座位间的较短路径计算，基础攻击范围为 1，可通过装备改变。判定时从牌堆顶翻一张牌。牌堆用完后自动洗回弃牌。</p>
      <p>体力降至 0 或以下时依次求救，回复至 1 即可存活。击败反贼摸三张牌，主公击败忠臣须弃掉全部手牌和装备。</p>
      <h3>操作</h3>
      <p>点选手牌，再选高亮目标，最后点出牌。再次点选取消。悬停手牌可查看牌效，点击武将可查看状态或标记身份。打开记录或规则会暂停对局。</p>
      <button class="secondary wide" data-catalog>查看全部牌效</button>
    `);
  }
  function showLog() {
    let last;
    modal('对局记录',game.log.map(e=>{
      const title = e.round !== last ? '<h3>第 '+e.round+' 轮</h3>' : '';
      last = e.round;
      return title + '<p class="line">'+e.text+'</p>';
    }).join(''));
    $('content').scrollTop = $('content').scrollHeight;
  }
  function showTip(el) {
    const c = me.hand.find(c => c.id === Number(el.dataset.card));
    if (!c) return;
    const tip = $('tip');
    const rect = el.getBoundingClientRect();
    tip.innerHTML = `<b>${c.name} · ${cards[c.name].kind}</b><span>${cards[c.name].text}</span>`;
    tip.hidden = false;
    tip.style.left = Math.max(8,Math.min(innerWidth-tip.offsetWidth-8,rect.left+(rect.width-tip.offsetWidth)/2))+'px';
    tip.style.bottom = innerHeight-$('status').getBoundingClientRect().top+14+'px';
  }
  function hideTip() { $('tip').hidden = true; }
  $('hand').addEventListener('pointerover', e=>{
    const button = e.target.closest('[data-card]');
    if (button && e.pointerType === 'mouse' && !button.contains(e.relatedTarget)) showTip(button);
  });
  $('hand').addEventListener('pointerout', e=>{
    if (!e.target.closest('[data-card]')?.contains(e.relatedTarget)) hideTip();
  });
  $('hand').addEventListener('click', e=>{
    const el = e.target.closest('[data-card]');
    if (el) selectCard(me.hand.find(c => c.id === Number(el.dataset.card)));
  });
  document.querySelector('.game').addEventListener('click',e=>{
    const seat = e.target.closest('[data-seat]');
    if (seat) selectSeat(game.players[seat.dataset.seat]);
    else if (e.target.closest('.table') && !e.target.closest('button') && selected.length) resetChoice();
  });
  $('content').addEventListener('click',e=>{
    const btn = e.target.closest('button');
    if (!btn) return;
    const data = btn.dataset;
    if (data.start) start({role:data.start});
    if ('new' in data) showNew();
    if ('catalog' in data) catalog();
    if ('mark' in data) {
      marks[data.mark] = data.as;
      render();
      close();
    }
    if ('take' in data) {
      const choice = step.visible[Number(data.take)] || null;
      panel.close();
      advance(choice);
    }
  });
  $('accept').onclick = () => game.winner ? showResult() : accept();
  $('pass').onclick = () => game.winner ? showNew() : pass();
  $('auto').onclick = () => {
    if (game.winner) return showResult();
    auto = !auto;
    resetChoice();
    schedule();
  };
  $('speed').onclick = () => {
    speed = speed === 1 ? 2 : speed === 2 ? 4 : 1;
    render();
    schedule();
  };
  $('volume').onclick = () => {
    sound = !sound;
    $('volume').innerHTML = icon(sound?'sound':'silent');
    $('volume').setAttribute('aria-label',sound?'关闭音效':'开启音效');
    tone('select');
  };
  $('rules').onclick = showRules;
  $('new').onclick = showNew;
  $('close').onclick = close;
  $('draw').onclick = catalog;
  $('discard').onclick = () => modal('弃牌堆 · '+game.discard.length+' 张',
    game.discard.slice().reverse().map(c=>`<p class="line">${c.suit} ${c.rank}　${c.name}　·　${cards[c.name].kind}</p>`).join('') || '<p>暂无弃牌</p>');
  $('log').onclick = showLog;
  panel.addEventListener('cancel',e=>{ e.preventDefault(); close(); });
  panel.onclick = e=>{
    if (e.target !== panel) return;
    const rect = panel.getBoundingClientRect();
    if (e.clientX<rect.left || e.clientX>rect.right || e.clientY<rect.top || e.clientY>rect.bottom) close();
  };
  document.addEventListener('keydown',e=>{
    if (panel.open) return;
    if (e.key === 'Escape') resetChoice();
    if (e.key === 'Enter' && ready() && !e.target.closest('button')) accept();
  });

  $('volume').innerHTML = icon('sound');
  dial();
  start({ tutorial: true });
})();
