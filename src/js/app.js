'use strict';

(() => {
  const { Game, bot, virtualCopy, replyIsUse, phaseSkills, formTags, rumbleRanks, validTargets, seatSelection, equipmentSlots, slot, unlimitedWeapons, weaponRange, gearName, autumnBlade, generals, skills, skillOptions, cards, cardName, cardRef, deck, allCards, roles, identities, baseRange, range, limit, red, playable } = ZhuLu;
  const {haki,previewPacks,derivedHeroes,derivedCards,portraitFor,sulongBase,formsFor,initialHpFor,matchesLibraryProfile} = HeroProfiles;
  const $ = id => document.getElementById(id);
  const portraitVersions = JSON.parse($('portrait-versions').textContent);
  const portraitLoops = JSON.parse($('portrait-loops').textContent);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  // Offline packages already carry either embedded data or local file paths.
  const loopCache=/^https?:$/.test(location.protocol) ? MatchPreload.portraitCache() : null;
  const playPortraits=MatchPreload.portraitPlayer(portraitLoops,JSON.parse($('table-loops').textContent),loopCache);
  const motionSwitch=$('portrait-motion');
  const motionKey='onepiecekill.portraitMotion';
  let motionEnabled=true;
  try { motionEnabled=localStorage.getItem(motionKey)!=='off'; } catch { /* Private browsing. */ }
  function loopAttr(hero,small=false) {
    const key=HeroProfiles.portraitLoopKey(hero);
    return portraitLoops[key] ? ' data-loop="'+key+'"'+(small?' data-small':'') : '';
  }
  function syncPortraits(event) {
    if (document.hidden || !motionEnabled || reducedMotion.matches) return playPortraits([]);
    const images=[];
    if (!gameBoard.hidden) images.push(...gameBoard.querySelectorAll('.seat .portrait img[data-loop]'));
    if (panel.open && !artView.open && !changesView.open) {
      const front=panel.querySelector('.stack-card[data-front=true]') || panel;
      images.push(...front.querySelectorAll('img[data-loop]'));
    }
    playPortraits(images,event?.type==='online');
  }
  function updateMotionSwitch() {
    motionSwitch.disabled=reducedMotion.matches;
    motionSwitch.title=reducedMotion.matches ? '系统已开启减少动态效果' : '切换动态立绘';
    motionSwitch.setAttribute('aria-checked',String(motionEnabled && !reducedMotion.matches));
    syncPortraits();
    if (!motionEnabled || reducedMotion.matches) loopCache?.clear();
  }
  motionSwitch.onclick=()=>{
    motionEnabled=!motionEnabled;
    try { localStorage.setItem(motionKey,motionEnabled?'on':'off'); } catch { /* Session only. */ }
    updateMotionSwitch();
  };
  reducedMotion.addEventListener('change',updateMotionSwitch);
  document.addEventListener('close',syncPortraits,true);
  function portraitSrc(hero,full=false) {
    const portrait = portraitFor(hero);
    if (portrait.startsWith('data:')) return portrait;
    const file = portrait.split('/').pop();
    const version = portraitVersions[file];
    if (!version) return portrait;
    const preview = 'assets/previews/'+file.replace(/\.[^.]+$/,'.webp');
    return full ? portrait+'?v='+version : preview+'?v='+HeroProfiles.previewSpec(file,version).version;
  }
  const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
  const badge = (r,editable=false) => `<span class="badge" data-role="${r}" ${editable?'data-guess':''} title="${editable?'点击标记身份':r==='尸' ? '僵尸' : roles[r]?.name || '身份未知'}">${roles[r]?.name[0] || r}</span>`;
  const counts = (n, r) => `<span>${badge(r)}<b>${n}</b></span>`;
  const faction = { 军:'navy', 贼:'raider', 民:'civil', 革:'rebel', 政:'state', 幻:'phantom' };
  let game, me, stream, step, selected, mode, targets, marks, timer;
  let auto = false, speed = 1, sound = true, audio;
  let matchSaved = false;
  const speeds = [1, 2, 4, 0.5];
  let required = false, minimized = false;
  let seatRequest = null, cardPicks = [], pendingCard = null;
  const panel = $('panel');
  const quickMark = $('quick-mark');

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

  let resumePreload;
  function prepareImages(match) {
    if (typeof MatchPreload==='undefined' || defaultArt.攻.startsWith('data:')) return {};
    const plan = MatchPreload.plan(match,HeroProfiles,portraitSrc,match.deck,
      name=>art.has(name) ? null : defaultArt[name]);
    if (!reducedMotion.matches && match.players.some(p=>p.skills.includes('暴雨'))) {
      plan.firstTurn.push($('quench-sprite').content.firstElementChild.getAttribute('src'));
    }
    const active = ()=>game===match && !match.winner && !gameBoard.hidden && !document.hidden;
    return MatchPreload.prepare(plan,active);
  }

  async function start(options,button) {
    const match = new Game(options);
    const {openingReady,resume} = prepareImages(match);
    // Chopper can transform on the very first event. Let the player skip
    // preparation and never hold the match open for a stalled connection.
    if (openingReady) {
      for (const row of $('content').children) {
        if (!row.contains(button)) row.inert = true;
      }
      button.textContent = '准备特效 · 跳过';
      let limit;
      const skip = new Promise(resolve=>{
        button.onclick = resolve;
        limit = setTimeout(resolve,1800);
      });
      await Promise.race([openingReady,skip]);
      clearTimeout(limit);
      if (!panel.open || !button.isConnected) return;
    }
    draft = null;
    clearTimeout(timer);
    panel.close();
    auto = false;
    enterBoard();
    matchSaved = false;
    $('mine').replaceChildren();
    $('opponents').replaceChildren();
    if (game) loopCache?.clear();
    game = match;
    if (game.players.some(p=>p.skills.includes('大话'))) game.forecastHistory=journal.read().forecasts;
    me = game.players[0];
    marks = {};
    stream = game.run();
    advance();
    resumePreload = null;
    if (resume) {
      // Finish the table's visible portraits before downloading large reserve forms.
      const portraits = gameBoard.querySelectorAll('.portrait img');
      const visibleReady = Promise.allSettled(Array.from(portraits,img=>img.decode?.()));
      resumePreload = ()=>resume(visibleReady);
      resumePreload();
    }
  }
  function advance(answer) {
    clearTimeout(timer);
    mode = null;
    selected = [];
    targets = [];
    minimized = false;
    seatRequest = null;
    cardPicks = [];
    pendingCard = null;
    let result = stream.next(answer);
    // Wait on human decisions. Action events provide the pacing for bots.
    while (!result.done && result.value.type !== 'event' && result.value.p !== me) {
      result = stream.next(bot(game,result.value));
    }
    step = result.value;
    if (result.done) {
      matchSaved = journal.save(game);
      sharing.submit(game,rulesVersion);
      if (syncToken) syncNow();
      auto = false;
      render();
      showResult();
      return;
    }
    if (step.type === 'event' && audio) tone(step.cue?.kind === 'loss' ? 'damage' : 'play');
    // A failed visual effect must not strand the current decision or event.
    try { render(true); }
    finally { schedule(); }
  }
  function schedule() {
    clearTimeout(timer);
    if (gameBoard.hidden || panel.open || quickMark.open || (game.winner && step.type !== 'event')) return;
    if (!auto && (minimized || seatRequest)) return;
    if (!auto && seatSelection(step,[])) {
      if (['寂静','橘园','共处','解放','供金','手术','托志','缚身','求援','蔓生'].includes(step.title)) return askSkill();
      return beginSeats(step);
    }
    if (step.type === 'multi' && !auto) return showMulti();
    if (step.cue?.kind === 'compare' && !auto && step.cue.players.includes(me)) {
      const {players,cards,won}=step.cue;
      const result=tableText(players[0].name)+(won ? '拼点获胜' : '拼点未赢');
      const faces=cards.map((c,i)=>cardOption(null,i,c,tableText(players[i].name)));
      modal(step.cue.skill+' · 拼点',cardHeading(result)+
        `<div class="choice-grid" style="--columns:2;--wide-columns:2">${faces.join('')}</div>
        <button class="primary wide" data-continue>继续</button>`,true);
      return;
    }
    const reveal=step.cue?.kind;
    if (!auto && reveal==='moon' && step.focus===me) {
      const hint=step.cue.count ? cardHeading('依次使用亮起的普通【杀】和雷【杀】。没有合法目标时跳过，剩余牌弃置。') : '<p>没有可翻开的牌。</p>';
      modal('月神',hint+TableMotion.moonRow(step.cue,face)+
        '<button class="primary wide" data-continue>继续</button>',true);
      TableMotion.turnMoonCards(panel.querySelector('.moon-row'));
      return;
    }
    if (!auto && (reveal==='lookout' || reveal==='showHand')) {
      const [title,hint]=reveal==='lookout' ? ['瞭望 · '+tableText(step.focus.name),'仅你可见，手牌仍由对方持有。'] :
        ['赎女 · 展示手牌',step.focus.name+' 的手牌共 '+step.cue.cards.length+' 张'];
      modal(title,cardHeading(hint)+
        `<div class="share-cards">${step.cue.cards.map(c=>face(c)).join('')}</div>
        <button class="primary wide" data-continue>继续</button>`,true);
      return;
    }
    if (step.type === 'pick' && !auto && !pickingHarvest()) return showPick();
    if (step.type === 'take' && !auto) return showTake();
    if (step.type === 'event' || auto) {
      // Bot responses during the human turn need the same reading time.
      const actor = step.cue?.source ?? step.cue?.from ?? step.focus?.id;
      const automated = auto || game.active !== me || (actor!=null && actor!==me.id);
      const delay = step.type === 'event' && step.text.includes('阵亡') ? 2400 :
        automated ? (step.text?.length > 24 ? 2300 : 1800) :
        step.cue?.kind==='judge' ? 1650 : ['归还','吞食'].includes(step.cue?.label) ? 1550 :
        ['重现','暴食','交易'].includes(step.cue?.label) ? 1070 : TableMotion.entryTime(step) || 810;
      // A null play ends the phase, just like pressing the pass button.
      timer = setTimeout(() => advance(bot(game,step)), delay / speed);
    }
  }
  function myTurn() {
    return !game.winner && !auto && step.p === me;
  }
  function beginSeats(request) {
    seatRequest = request;
    resetChoice();
  }
  function plan() {
    if (seatRequest) return seatSelection(seatRequest,targets);
    return myTurn() && step.type === 'play' && selected.length ? game.plan(me,selected[0],mode) : null;
  }
  function isTarget(p,choice) {
    if (choice?.victims && targets.length) {
      return p === targets[0] || choice.victims.get(targets[0]).includes(p);
    }
    return choice?.targets.includes(p);
  }
  function ready(choice=plan()) {
    if (minimized) return true;
    if (!myTurn()) return false;
    if (pickingHarvest()) return pendingCard !== null;
    if (seatRequest) return !!choice.answer;
    if (step.type === 'discard') return selected.length === step.count;
    if (step.type === 'reply') return !!selected.length;
    return validTargets(choice,targets);
  }
  function playSoundAndAdvance(answer) {
    tone('play');
    advance(answer);
  }
  function accept() {
    const choice=plan();
    if (!ready(choice)) return;
    if (minimized) {
      minimized = false;
      render();
      return schedule();
    }
    if (pickingHarvest()) return playSoundAndAdvance(step.options[pendingCard]);
    if (seatRequest) {
      const answer = choice.answer;
      return playSoundAndAdvance(seatRequest.skill ? {skill:seatRequest.skill,target:answer} : answer);
    }
    if (step.type === 'discard') playSoundAndAdvance(selected);
    else if (step.type === 'reply') playSoundAndAdvance(selected[0]);
    else playSoundAndAdvance({ card: selected[0], targets, mode });
  }
  function pass() {
    if (!myTurn()) return;
    if (seatRequest?.skill) {
      seatRequest = null;
      return resetChoice();
    }
    if (seatRequest) return seatRequest.optional ? playSoundAndAdvance(null) : resetChoice();
    if (step.type === 'discard') return resetChoice();
    if (['reply','play'].includes(step.type)) playSoundAndAdvance(null);
  }
  function resetChoice() {
    mode = null;
    selected = [];
    targets = [];
    render();
  }
  function selectCard(card) {
    if (!myTurn() || minimized || seatRequest || pickingHarvest() || (step.type === 'reply' && !step.options.includes(card)) ||
        (step.type === 'discard' && !me.hand.includes(card))) return;
    hideTip();
    tone('select');
    mode = null;
    if (selected.includes(card)) selected = selected.filter(c => c !== card);
    else if (step.type === 'discard') {
      if (selected.length < step.count) selected.push(card);
    } else selected = [card];
    targets = [];
    renderSelection();
  }
  function selectSeat(p) {
    const choice=plan();
    if (!isTarget(p,choice)) return showPlayer(p);
    hideTip();
    tone('select');
    if (choice.victims && p === targets[0]) targets = [];
    else if (choice.victims && targets.length) targets = p === targets[1] ? [targets[0]] : [targets[0],p];
    else if (targets.includes(p)) targets = targets.filter(t => t !== p);
    else if (targets.length === choice.max) targets = [...targets.slice(1),p];
    else targets.push(p);
    renderSelection();
  }

  const seatNumber = p => (p.id - game.lord.id + game.players.length) % game.players.length + 1;
  const seatRole = p => p.master ? {name:'僵尸',goal:'听命于'+p.master.name+'，不参与身份胜负。'} : roles[shownRole(p)];
  const shownRole = p => p.master ? '尸' : game.winner ? p.role : p.deathRole || p.role;
  const revealed = p => !!p.master || p === me || p === game.lord || !p.alive || !!game.winner;

  // Keep both ends of a long name distinguishable even on a small seat.
  const separator = ch => ['·','・',' '].includes(ch);
  function nameRows(chars, width) {
    const n = chars.length;
    if (n > width * 2) {
      const head = chars.slice(0,width-1);
      const tail = chars.slice(-width);
      if (separator(head.at(-1))) head.pop();
      if (separator(tail[0])) tail.shift();
      return [head.join('')+'…',tail.join('')];
    }
    let cut = Math.ceil(n/2);
    // Prefer a nearby word boundary without putting a separator on its own.
    for (let i = 1; i < n-1; i++) {
      if (separator(chars[i]) && Math.abs(i+1-n/2) <= 1.5 &&
          Math.max(i+1,n-i-1) <= width) {
        cut = i+1;
        break;
      }
    }
    if (separator(chars[cut]) && cut < width) cut++;
    return [chars.slice(0,cut).join(''),chars.slice(cut).join('')];
  }
  const slotMarks = {武器:'武',防具:'防',进攻船:'−1',防御船:'+1',宝具:'宝'};
  const slotLabel = key => key==='进攻船' || key==='防御船' ? key+' '+slotMarks[key] : key;

  // Concealed equipment contributes to the total without disclosing its slot.
  function gearStrip(p) {
    if (!p.gear.length) return '';
    return '<span class="gear-strip" aria-hidden="true">'+equipmentSlots.map(key=>{
      const count = game.visibleGears(p,key).length;
      if (!count) return '<i>·</i>';
      const mark = count===1 ? slotMarks[key] : slotMarks[key].replace('1','')+count;
      return `<i class="filled${count>1 ? ' stacked' : ''}">${mark}</i>`;
    }).join('')+'</span>';
  }
  function gearSummary(p) {
    return p.gear.map(c=>game.isHidden(c) ? '暗置装备' :
      slotLabel(cards[c.name].slot)+' '+cardName(gearName(p,c))).join(' · ');
  }
  function gearPanel(p) {
    const hidden = p.gear.filter(c=>game.isHidden(c)).length;
    const cells = equipmentSlots.flatMap(key=>{
      const visible = game.visibleGears(p,key);
      return visible.length ? visible.map(c=>[key,c]) : [[key,null]];
    }).map(([key,c])=>{
      const label = `<span>${slotLabel(key)}</span>`;
      if (!c) return `<div>${label}<small>${hidden ? '—' : '空'}</small></div>`;
      const name = gearName(p,c);
      const desc = (game.concealed.has(c) ? '暗置 · ' : '')+(c.timeCost ? '时间 · ' : virtualCopy(c) ? c.pack+' · ' : '')+cardName(name)+(game.hasBud(c) ? ' · 芽' : '');
      const effect = name==='秋水' ? autumnBlade.text : equipmentText(p,c);
      return `<button data-slot="${key}" data-inspect="${virtualCopy(c) || c.timeCost ? c.name : c.id}" data-virtual="${c.timeCost ? '时间' : virtualCopy(c) ? c.pack : ''}" aria-label="${slotLabel(key)} ${desc} ${c.suit}${c.rank} ${effect}">
        ${label}<strong>${desc}</strong><small class="${red(c) ? 'red' : ''}">${c.suit}${c.rank}</small>
      </button>`;
    }).join('');
    return `<section class="gear-panel">
      <header>装备区 · ${p.gear.length}${unlimitedWeapons(p) ? ' 件 · 武器不限' : '/'+equipmentSlots.length}${hidden ? '　暗置 '+hidden+' 件' : ''}
      <small>${p.gear.length>hidden ? '点装备查看牌效' : unlimitedWeapons(p) ? '仅武器可叠加' : '每栏限一件'}</small></header>
      <div class="gear-slots">${cells}</div>
    </section>`;
  }
  function equipmentText(p,c) {
    const text=cards[c.name].text;
    if (!p || cards[c.name].slot!=='武器' || !unlimitedWeapons(p)) return text;
    return text.replace(/^攻击范围 [0-9]+/, '攻击范围 '+weaponRange(p,c)+'（头目修正后）');
  }
  function equipHint(p,c) {
    const key = cards[c.name].slot;
    if (gearName(p,c)==='秋水') return '装备后视为【秋水】 · 攻击距离 '+autumnBlade.range;
    if (c.name==='七星宝刀') return '武器 · 将清空其余装备和判定区';
    if (key==='武器' && unlimitedWeapons(p)) return '追加武器 · 此武器范围 '+weaponRange(p,c);
    const old = game.visibleGear(p,key);
    return slotLabel(key)+(old ? ' · 替换' + cardRef(old.name) : ' · 装备到此栏');
  }
  // 仅在牌桌文案中缩写已知角色名，保留技能、卡牌的【】和战绩中的完整名称。
  const tableNames = generals.filter(h=>h.name.endsWith('】'))
    .map(({name})=>[name,name.replace(/【[^【】]+】$/u,'')]);
  function tableText(text) {
    for (const [full,short] of tableNames) text = text.replaceAll(full,short);
    return text;
  }
  function nameplate(name) {
    const line = [...name].map(ch=>{
      const style = separator(ch) ? 'separator' : '【】'.includes(ch) ? 'bracket' : '';
      return `<i${style ? ' class="'+style+'"' : ''}>${ch}</i>`;
    }).join('');
    return `<span class="seat-name" aria-label="${name}"><span class="name-lines">${line}</span></span>`;
  }
  // The engine resolves delays with pop(). Only reverse a copy for display.
  const judgmentOrder = p=>p.delays.slice().reverse();
  const delayNames = p=>judgmentOrder(p).map(c=>game.isHidden(c) ? '暗牌' : cardName(c.name));
  const delaySymbols = {'闪电':'雷','兵粮寸断':'兵','乐不思蜀':'乐','暗牌':'暗'};
  function delayStrip(names) {
    if (!names.length) return '';
    return `<span class="delay-strip" aria-hidden="true">${names.map(name=>
      `<b title="${name}">${delaySymbols[name]}</b>`).join('')}</span>`;
  }
  const pileMarks = {gold:'金',fortress:'城',souls:'魂',medicine:'求药',books:'书',cooking:'烹'};
  const initialGenders = new Map(generals.map(h=>[h.name,h.gender]));
  function pileCards(p,key) {
    // Keep the same visibility and order in both the hover preview and the profile.
    const visible=p[key].map(c=>game.isHidden(c) ? null : c);
    return key==='cooking' ? visible.reverse() : visible;
  }
  function pileReview(p,key) {
    return pileCards(p,key).map(c=>reviewCard(c)).join('');
  }
  function seatMarks(p,detail=false) {
    const statuses = detail ? delayNames(p).map(text=>({text,kind:'status'})) : [];
    const hiddenGear = p.gear.filter(c=>game.isHidden(c)).length;
    if (hiddenGear) statuses.push({text:'暗装×'+hiddenGear,kind:'status',attached:true});
    const effects = [game.brotherGuards.has(p) && p.skills.includes('援兄') && '援兄', game.room===p && 'Room', p.slaughterMarks && '屠'+p.slaughterMarks, p.skills.includes('屠心') && '屠心',
      p.toughCount && '硬汉'+p.toughCount, p.darkWaterSkills && '暗水', p.tankMuted && '锁定技失效', p.resting && (p.entrusted ? '托志·休整' : '休整'), game.openDoor===p && '门门', p.skills.includes('门门') && p.doorRound===game.round && '门门防御已用', p.spirits && '灵'+p.spirits,
      p.alive && p.feigning && '假死', p.fatigue && '疲'+p.fatigue, p.soulMarks && '魄'+p.soulMarks, p.astral && '出窍'+(p.astral>0?'+':'')+p.astral, game.negative===p && '消极', p.ghostIndex!=null && '暂失幽灵',
      game.hasMirror(p) && '镜', p.broadcast && '广播', p.hiddenMarks && '隐'+p.hiddenMarks, p.poisonMarks && '毒'+p.poisonMarks, p.timeMarks && '时'+p.timeMarks, game.hasSilence(p) && '静', game.protected(p) && '藏',
      p.kindnessRange && '慈爱'+p.kindnessRange, game.entrustment?.ward===p && '托', game.entrustment?.proxy===p && '付',
      game.treatments.some(t=>t.target===p) && '医', p.contractPenalty && '交易−'+p.contractPenalty].filter(Boolean);
    if (p.hypnotized) effects.unshift('催眠');
    if (p.lifeReturn) effects.unshift('生命归还');
    if (p.lockedSeal===true) effects.unshift('封锁');
    if (p.lostShadow) effects.unshift('失影');
    if (p.master?.command?.alive) effects.push('攻'+seatNumber(p.master.command)+'号');
    if (p.enduringBonus) effects.push('卧薪+'+p.enduringBonus);
    if (p.escapeBonus) effects.push('逃亡+'+p.escapeBonus);
    if (p.dismissBonus) effects.push('革职+'+p.dismissBonus);
    if (p.trialMarks || (detail && p.trialPassed)) effects.push('炼'+p.trialMarks);
    if (p.trialPassed) effects.push(detail ? '试炼生效 · 免疫性别转化' : '试炼');
    if (game.tributePartners.size && p.alive && game.living.some(t=>game.tributeBetween(p,t))) effects.push('供金');
    if (seatRequest?.title==='解放' && !detail && seatRequest.options.includes(p)) {
      const count = game.liberationCount([p]);
      if (count) effects.unshift('摸+'+count);
    }
    const claim = game.activeDeclaration;
    if (claim && p.alive) {
      if (claim.target===p && !claim.resolution) effects.push('预言');
      if (claim.believers.has(p)) effects.push('信');
      if (claim.doubters.has(p)) effects.push('疑');
    }
    if (p.rumble || p.form) effects.unshift(p.rumble || p.form);
    const original=initialGenders.get(p.name);
    if (p.gender && p.gender!=='无性别' && (original==='人妖' || original!==p.gender)) effects.unshift(p.gender);
    if (p===game.active && game.buddhaSeals.length) effects.unshift(...game.buddhaSeals.map(s=>s.hidden?'大佛':s.suit+s.rank));
    const items=effects.map(text=>({text,kind:'skill'}));
    if (p.shadows?.length) items.push({text:'影子×'+p.shadows.length,kind:'skill shadow-mark'});
    if (p.shadowMarks) items.push({text:'影'+p.shadowMarks,kind:'skill'});
    if (p.stormTurn) items.push({text:'暴风',kind:'skill'});
    if (p.rainMarks) items.push({text:'雨'+p.rainMarks,kind:'skill rain-mark'});
    for (const [pile,label] of Object.entries(pileMarks)) {
      const count=p[pile].length;
      if (!count) continue;
      if (pile==='cooking' || pile==='medicine') {
        if (detail) continue;
        const top=p[pile].at(-1);
        const text=label+(count>1 ? '×'+count : '')+(game.isHidden(top) ? '' : top.suit+top.rank);
        items.unshift({text,kind:'skill',attached:true,pile});
      } else items.push({text:label+count,kind:'skill',pile});
    }
    if (detail && p.linked) statuses.push({text:'连环',kind:'status'});
    if (game.hasWine(p)) statuses.unshift({text:game.wineBonus(p)>1 ? '酒+'+game.wineBonus(p) : '酒',kind:'status'});
    if (p.inspired) statuses.unshift({text:'鼓舞+'+p.inspired,kind:'status'});
    return [...items,...statuses];
  }

  function markRail(items) {
    if (!items.length) return '';
    const badges = items.map(({kind,text,attached,pile})=>{
      // Digits take less room than full-width characters in the badge font.
      const chars = text.length - .35 * (text.match(/\d/g)?.length || 0);
      return `<b${pile ? ` data-pile="${pile}"` : ''} class="${kind}${attached?' attached':''}" style="--chars:${chars}">${text}</b>`;
    });
    return `<span class="mark-rail" style="--marks:${items.length}" aria-hidden="true">${badges.join('')}</span>`;
  }

  const armorLabel = n => n ? '，护甲 '+n+' 点' : '';
  const hpTitle = p => '体力 '+Math.max(0,p.hp)+' / '+p.max+armorLabel(p.armor);
  function healthIcons(p) {
    const hp = p.max > 5 ? icon('vitality')+'<b>'+Math.max(0,p.hp)+'/'+p.max+'</b>' : Array.from({length:p.max}, (_,i) =>
      `<i class="${i < p.hp ? 'full' : ''}">${icon('vitality')}</i>`).join('');
    return hp+('<i class="full">'+icon('armor')+'</i>').repeat(p.armor);
  }
  const abilityIcons = {打:'strike',斩:'slash',射:'shoot',特:'special',知:'knowledge'};
  // 图案作底纹，字嵌在圆章内。双能力沿对角线平分同一枚圆章。
  const abilitySeals = new Map();
  function abilitySeal(ability) {
    if (abilitySeals.has(ability)) return abilitySeals.get(ability);
    const types=ability.split('/');
    const [first,second]=types.map(type=>abilityIcons[type]);
    if (!first) return '';
    const imprint=(icon,center,size)=>{
      const box=`x="${center-size/2}" y="${center-size/2}" width="${size}" height="${size}"`;
      return `<use href="#ability-${icon}" class="${icon}" ${box}/>
        <use href="#glyph-${icon}" class="glyph" ${box}/>`;
    };
    const face=second ? `
      <path class="${first}" d="M7 33A18.385 18.385 0 0 1 33 7Z"/>
      <path d="M7 33 33 7" stroke="#ffdf92" stroke-width="1.4"/>
      ${imprint(first,13.5,16)}${imprint(second,26.5,16)}` : imprint(first,20,27);
    const seal=`<svg class="ability-seal" viewBox="0 0 40 40" role="img" aria-label="能力 · ${ability}">
      <title>${ability}</title>
      <circle class="${second || first}" cx="20" cy="20" r="18.5"/>${face}
      <circle cx="20" cy="20" r="18.5" fill="none" stroke="url(#gold)" stroke-width="2.5"/>
    </svg>`;
    abilitySeals.set(ability,seal);
    return seal;
  }
  function generalInfo(p, detail) {
    const role = revealed(p) ? shownRole(p) : marks[p.id] || '?';
    const order = '一二三四五六七八'[seatNumber(p)-1];
    return `${!detail && p.alive && (p.faceDown || (step.focus===p && step.cue?.flip)) ?
        `<span class="turn-back${p.faceDown?' down':''}" aria-hidden="true">${icon('crest')}<span>翻面</span></span>` : ''}
      ${p.linked ? '<svg class="chain-mark" aria-hidden="true"><use href="#chain-mark"/></svg>' : ''}
      <span class="corners" aria-hidden="true">${icon('fret')}${icon('fret')}</span>
      ${detail ? `<span class="hp" title="${hpTitle(p)}">${healthIcons(p)}</span>` : '<span class="hp"></span>'}
      <span class="flag">${icon('seal-rim')}<span>${p.faction || '无'}</span></span>
      ${nameplate(detail ? p.name : tableText(p.name))}
      ${detail ? '' : gearStrip(p)}
      ${p.ability ? `<span class="ability" title="能力 · ${p.ability}">${abilitySeal(p.ability)}</span>` : p === me ? '<span class="self-stamp">我</span>' : ''}
      ${!p.alive ? '<strong class="fallen">阵亡</strong>' : ''}
      <span class="stats">
        ${badge(role,!detail && !revealed(p))}
        <span class="order">${order}号位</span>
        <span class="held"${detail ? ` title="手牌 ${p.hand.length} 张"` : ''}>${icon('cards')}<span>${detail ? p.hand.length : ''}</span></span>
      </span>`;
  }

  const generalClass = p => 'general '+(faction[p.faction] || 'unaffiliated')+(p.portrait ? ' has-portrait' : '');
  // 仅用于牌桌中由渲染器独占的区域。比较模板输出，避免反复解析 SVG，
  // 也不把发牌动画临时加上的 class 当成牌面变化。换形后新节点自然失效。
  const boardMarkup = new WeakMap();
  function updateBlock(node,html) {
    if (boardMarkup.get(node) === html) return;
    node.innerHTML = html;
    boardMarkup.set(node,html);
  }

  function updateText(node,value) {
    const text = String(value);
    if (node.textContent === text) return;
    const child = node.firstChild;
    if (child?.nodeType===Node.TEXT_NODE && !child.nextSibling) child.data = text;
    else node.textContent = text;
  }

  function general(p, detail = false) {
    return `<span class="${generalClass(p)}">
      <span class="portrait${p.portrait ? ' illustrated' : ''}${p.highPortrait ? ' high-portrait' : ''}" aria-hidden="true">
        ${p.portrait ? `<img alt="" draggable="false" src="${portraitSrc(p)}"${loopAttr(p,!detail)}>` : icon('cloud-border')}
      </span>
      <span class="seat-info">${detail ? generalInfo(p,true) : ''}</span>
    </span>`;
  }

  function updateAttribute(node,name,value) {
    if (node.getAttribute(name)===value) return;
    if (value===null) node.removeAttribute(name);
    else node.setAttribute(name,value);
  }

  // 每次牌局推进或身份标记改变时刷新。选牌期间只重算距离、防具和目标。
  const seatDetails = new WeakMap();
  function renderSeat(p,choice = plan(),selectionOnly = false) {
    const active = !game.winner && game.active === p && p.alive;
    const measuring = ['寂静','供金'].includes(seatRequest?.title) && p.alive && p!==me;
    const distance = measuring ? game.distance(me,p) : null;
    const fixed = measuring && game.claimFixesDistance(me,p);
    const outside = measuring && !game.inAttackRange(me,p);
    const targetable = isTarget(p,choice);
    const blocked = choice?.blocked?.get(p);
    const order = ['赎女','慈爱'].includes(seatRequest?.title) || choice?.victims ? targets.indexOf(p)+1 : 0;
    const classes = ['seat', 'seat'+p.id, !p.alive && 'dead', active && 'active',
      targetable && 'targetable', targets.includes(p) && 'chosen',
      step.focus === p && !game.winner && 'focus'].filter(Boolean).join(' ');
    const parent = p.id===me.id ? $('mine') : $('opponents');
    let button = parent.querySelector(`[data-seat="${p.id}"]`);
    if (!button) {
      button = document.createElement('button');
      button.dataset.seat = p.id;
      parent.append(button);
    }
    let info=selectionOnly && seatDetails.get(button);
    if (!info) {
      info=renderSeatInfo(button,p);
      seatDetails.set(button,info);
    }
    const label = [info.label,blocked && blocked+'可抵挡此【杀】，仍可指定',
      measuring && (fixed?'大话固定':'')+'距离 '+distance+(outside?'，超出攻击范围':'')].filter(Boolean).join('，');
    updateAttribute(button,'class',classes);
    updateAttribute(button,'aria-label',label);
    updateAttribute(button,'aria-pressed',targetable ? String(targets.includes(p)) : null);
    updateBlock(info.overlays,info.marks+`
      ${blocked ? `<span class="reach">${blocked}挡</span>` : ''}
      ${measuring && !targets.includes(p) ? `<span class="reach${outside?' outside':''}">${fixed?'大话<br>':''}距离 ${distance}${outside?' ×':''}</span>` : ''}
      ${targets.includes(p) ? '<em>'+(order || icon('check'))+'</em>' : ''}`);
    return targetable;
  }
  function renderSeatInfo(button,p) {
    // 保留正在播放或下载中的 img。选牌、扣血和标记身份只更新牌面信息。
    const key = HeroProfiles.portraitLoopKey(p);
    if (button.dataset.portraitKey !== key) {
      button.dataset.portraitKey = key;
      button.innerHTML = general(p)+'<span class="seat-overlays"></span>';
    } else {
      // 【假投】改变势力和牌框颜色，立绘继续播放。
      const frame = button.querySelector('.general');
      const frameClass = generalClass(p);
      if (frame.className !== frameClass) frame.className = frameClass;
    }
    // 摸牌、出牌和扣血时只更新数值，保留其余牌框及 SVG 节点。
    const info=button.querySelector('.seat-info');
    updateBlock(info,generalInfo(p,false));
    const hp=info.querySelector('.hp'), held=info.querySelector('.held');
    const title=hpTitle(p);
    if (hp.title!==title) {
      hp.title=title;
      updateBlock(hp,healthIcons(p));
    }
    updateAttribute(held,'title','手牌 '+p.hand.length+' 张');
    updateText(held.lastElementChild,p.hand.length);
    updateAttribute(button,'aria-keyshortcuts',revealed(p) ? null : 'M');
    const indicators=seatMarks(p), delays=delayNames(p);
    const label = [p.name,p.faction || '无势力',p.ability && '能力'+p.ability,seatNumber(p)+'号位',revealed(p) ? seatRole(p).name : (marks[p.id]?'推测为'+roles[marks[p.id]].name:'身份未知')+'，按 M 标记身份',
      p.alive ? '体力 '+p.hp+' / '+p.max+armorLabel(p.armor) : '阵亡','手牌 '+p.hand.length,gearSummary(p),
      p.faceDown && '背面朝上',p.linked && '连环',prediction(p),
      ...indicators.map(m=>m.text),...delays].filter(Boolean).join('，');
    return {label:tableText(label),marks:markRail(indicators)+delayStrip(delays),overlays:button.querySelector('.seat-overlays')};
  }
  // Built-in card illustrations from noname; user-selected illustrations override them.
  const defaultArt = {
    攻: 'assets/cards/sha.png',
    炎攻: 'assets/cards/sha.png',
    雷攻: 'assets/cards/sha.png',
    刺攻: 'assets/cards/cisha.png',
    闪: 'assets/cards/shan.png',
    药: 'assets/cards/tao.png',
    酒: 'assets/cards/jiu.png',
    毒: 'assets/cards/du.png',
    整军: 'assets/cards/wuzhong.png',
    拆营: 'assets/cards/guohe.png',
    夺粮: 'assets/cards/shunshou.png',
    单挑: 'assets/cards/juedou.png',
    箭雨: 'assets/cards/wanjian.png',
    伏兵: 'assets/cards/nanman.png',
    休整: 'assets/cards/taoyuan.png',
    分粮: 'assets/cards/wugu.png',
    借势: 'assets/cards/jiedao.png',
    驳令: 'assets/cards/wuxie.png',
    连营: 'assets/cards/tiesuo.png',
    火计: 'assets/cards/huogong.png',
    易装: 'assets/cards/kaihua.png',
    解毒: 'assets/cards/guaguliaodu.png',
    互市: 'assets/cards/tuixinzhifu.png',
    索贡: 'assets/cards/chenghuodajie.png',
    围城: 'assets/cards/lebu.png',
    断粮: 'assets/cards/bingliang.png',
    落雷: 'assets/cards/shandian.png',
    诸葛连弩: 'assets/cards/zhuge.png',
    雌雄双股剑: 'assets/cards/cixiong.png',
    青釭剑: 'assets/cards/qinggang.png',
    青龙偃月刀: 'assets/cards/qinglong.png',
    丈八蛇矛: 'assets/cards/zhangba.png',
    贯石斧: 'assets/cards/guanshi.png',
    方天画戟: 'assets/cards/fangtian.png',
    麒麟弓: 'assets/cards/qilin.png',
    古锭刀: 'assets/cards/guding.png',
    朱雀羽扇: 'assets/cards/zhuque.png',
    折戟: 'assets/cards/zheji.png',
    七星宝刀: 'assets/cards/qixingbaodao.png',
    倚天剑: 'assets/cards/yitianjian.png',
    寒冰剑: 'assets/cards/hanbing.png',
    八卦阵: 'assets/cards/bagua.png',
    仁王盾: 'assets/cards/renwang.png',
    藤甲: 'assets/cards/tengjia.png',
    白银狮子: 'assets/cards/baiyin.png',
    女装: 'assets/cards/nvzhuang.png',
    引蜂衣: 'assets/cards/yinfengyi.png',
    赤兔: 'assets/cards/chitu.png',
    大宛: 'assets/cards/dawan.png',
    紫骍: 'assets/cards/zixin.png',
    绝影: 'assets/cards/jueying.png',
    的卢: 'assets/cards/dilu.png',
    爪黄飞电: 'assets/cards/zhuahuang.png',
    骅骝: 'assets/cards/hualiu.png',
    战象: 'assets/cards/zhanxiang.png',
    驽马: 'assets/cards/numa.png',
    信鸽: 'assets/cards/xinge.png',
    木牛流马: 'assets/cards/muniu.png',
    生命归还: 'assets/cards/shengmingguihuan.png'
  };
  const art = new Map();
  function clearArt() {
    for (const url of art.values()) URL.revokeObjectURL(url);
    art.clear();
    if (!gameBoard.hidden) render();
  }
  async function importArt(input) {
    const files = Array.from(input.files);
    if (!files.length) return;
    const status = $('art-status');
    status.textContent = '正在读取图片…';
    input.disabled = true;
    $('art-clear').disabled = true;
    let accepted = 0;
    for (const file of files) {
      const match = file.name.match(/^(.+)\.(?:png|webp|jpe?g)$/i);
      const name = match && allCards.find(c => c.name === match[1] || c.label === match[1])?.name;
      if (!name || !['image/png','image/webp','image/jpeg'].includes(file.type)) continue;
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.src = url;
      try {
        await img.decode();
      } catch {
        URL.revokeObjectURL(url);
        continue;
      }
      if (!input.isConnected) {
        URL.revokeObjectURL(url);
        break;
      }
      if (art.has(name)) URL.revokeObjectURL(art.get(name));
      art.set(name,url);
      accepted++;
    }
    if (!gameBoard.hidden) render();
    status.textContent = `本次读取 ${accepted} 张，跳过 ${files.length-accepted} 张。已配置 ${art.size} 种牌图。`;
    input.value = '';
    input.disabled = false;
    if (input.isConnected) $('art-clear').disabled = !art.size;
  }

  const lifeHint = seals => '下一张牌无距离限制且不能被响应'+
    (seals ? '，其指定目标的锁定技在该回合失效' : '');
  function cardEffect(name,seals) {
    if (name==='生命归还' && seals) return cards[name].modifiedText;
    if (name==='药' && game?.peachesChanged && !gameBoard.hidden) {
      return '牌堆已首次耗尽。此牌只能当普通【杀】或【闪】使用或打出，不能回血或救援。';
    }
    return cards[name].text;
  }
  // 只在芽牌进入自己的手牌时生长一次，选牌重绘时保留静态叶饰。
  function budFrame(c) {
    const fresh = !$('hand').querySelector(`[data-card="${c.id}"] .bud-frame`);
    const timing = fresh ? `style="--grow:${(step.cue?.kind==='draw' ? 260 : 480)/speed}ms"` : '';
    return `<svg class="bud-frame${fresh ? ' sprouting' : ''}" ${timing} viewBox="0 0 100 142" preserveAspectRatio="none" aria-hidden="true">
      <path pathLength="1" d="M50 134H9Q4 134 4 129V9Q4 4 9 4H50 M50 134H91Q96 134 96 129V9Q96 4 91 4H50"/>
      <g>
        <path fill="#81c954" d="M50 134Q49 123 64 122Q62 134 50 134Z"/>
        <path fill="#46aa63" d="M50 134Q48 125 36 126Q38 136 50 134Z"/>
        <path stroke="#fff4a4" stroke-width="1" d="m42 129 8 5 9-8"/>
      </g>
    </svg>`;
  }
  // Only live, visible cards carry marks. The catalog and historical snapshots use the printed face.
  function face(c, conversion = '', bud = game?.hasBud(c), ornament = '', holder) {
    const seals = c.name==='生命归还' && holder?.skills.includes('归还');
    const kind = cards[c.name].kind;
    const img = art.get(c.name) || defaultArt[c.name];
    const label = cardName(c.name);
    const emblem = {寒冰剑:'frost',仁王盾:'guardian',木牛流马:'cart',生命归还:'life-return'}[c.name];
    const title = c.name === '炎攻' ? 'ember' : c.name === '雷攻' ? 'thunder' :
      label.length === 5 ? 'long five' : label.length > 2 ? 'long' : '';
    const virtual = c.delaySkill || (c.timeCost ? '时间' : c.musician ? '乐师' : virtualCopy(c) ? c.pack : c.freedom ? '自由' : '');
    const poisoned = !virtual && c.name==='毒' && allCards[c.id]?.name!=='毒';
    return `<span class="face ${red(c) ? 'red' : ''}" data-kind="${kind}"${seals ? ' data-life-seal' : ''}${poisoned ? ' data-poisoned' : ''} data-inspect="${virtual ? c.name : c.id}" data-virtual="${virtual}">
      <span class="rank">${c.rank}<b>${c.suit}</b></span>
      <span class="face-meta"><span class="kind">${virtual || conversion || kind}</span>
        ${c.gift ? '<svg class="gift-seal" role="img" aria-label="赠"><use href="#gift-stamp"/></svg>' : ''}</span>
      ${bud ? '<span class="bud-seal">芽</span>' : ''}
      ${poisoned ? TableMotion.venomMark : ''}
      ${img ? `<img class="illustration" alt="" src="${img}">` : emblem ? `<svg class="illustration emblem ${emblem}" aria-hidden="true"><use href="#${emblem}"/></svg>` : ''}
      <strong class="${title}" style="--chars:${label.length}">${label}</strong>
      ${ornament || '<span class="ornament"></span>'}
    </span>`;
  }
  function buddhaHint(c) {
    if (!game.buddhaSeals.length || !game.matchesBuddha(me,c)) return '';
    if (game.active===me) return '大佛';
    return !game.buddhaSeals.some(s=>s.hidden) && game.blockedHand(me,c) ? '禁用' : '';
  }
  function wineReply(c) {
    return step.type==='reply' && step.p===me && step.options.includes(c) &&
      (game.goldWineReply(me,c,step.need,step.other) ? '存金' : game.bartendReply(me,c,step.need,step.other) ? game.wineSkill(me) : '');
  }
  function updateHandCard(button,c) {
    const chosen = selected.includes(c);
    const fort=me.fortress.includes(c);
    const gold=me.gold.includes(c);
    const stored = gold || fort || me.cargo.includes(c);
    const bud = game.hasBud(c);
    const cage=game.cageName(me,c);
    const conversion = wineReply(c) ? '视为酒' :
      game.nativeFire(me,c) ? '火拳+1' :
      me.skills.includes('火拳') && c.name==='攻' ? '火杀' :
      cage==='连营' ? '铁索' : cage==='攻' ? '杀/闪' :
      step.type==='play' && myTurn() && !me.drank && game.canBartend(me,c) ? game.wineSkill(me) :
      game.asDodge(me,c) ? '视为闪' : game.combatPeach(me,c) ? '杀/闪' :
      step.type==='play' && game.canDose(me,c) ? '服毒' : c.name === '酒' && game.wineAsPeach(me) ? '视为桃' :
      game.suit(me,c)!==c.suit ? '视为♥' : '';
    const recastPoison = c.name==='毒' && step.type==='play' && myTurn() && game.canRecastPoison(me,c);
    const hint = recastPoison ? '重铸' :
      (me.resting || game.negative===me) && !stored ? (game.playName(me,c)==='连营' ? '重铸' : '禁用') : buddhaHint(c);
    const convertedClass = conversion === '视为闪' ? ' as-dodge' : conversion==='视为桃' ? ' as-peach' : '';
    const dim = myTurn() && (pickingHarvest() || (step.type === 'reply' && !step.options.includes(c)) ||
      (step.type === 'discard' && stored));
    const glow = myTurn() && (step.promptCard === c || (step.type === 'reply' && !dim));
    updateAttribute(button,'class',`card${convertedClass}${gold ? ' stored gold-card' : fort ? ' stored fortress' : stored ? ' stored' : ''}${chosen ? ' selected' : ''}${dim ? ' dim' : ''}${glow ? ' glow' : ''}`);
    updateAttribute(button,'aria-label',`${gold ? '存金 ' : fort ? '坚城 ' : stored ? '木牛存牌 ' : ''}${cardName(c.name)}${conversion}${hint} ${c.suit}${c.rank} ${c.pack}${c.gift && !stored ? ' 可赠予' : ''}${bud ? ' 芽' : ''}`);
    updateAttribute(button,'aria-pressed',String(chosen));
    updateBlock(button,face(c,hint || conversion,bud,bud && !stored ? budFrame(c) : '',me));
  }

  function renderHand() {
    const hand=$('hand'), cards=me.alive ? playable(me) : [];
    hand.style.setProperty('--count',Math.max(1,cards.length));
    hand.classList.toggle('crowded',cards.length>7);
    if (!cards.length) {
      const text=me.alive ? '暂无手牌' : '你已阵亡 · 正在观战';
      if (hand.textContent!==text) hand.innerHTML='<div class="spectate">'+text+'</div>';
      return;
    }
    // 以实体牌编号复用按钮。丢牌、补牌或存牌位置改变时仍按 playable 的顺序展示。
    const previous=new Map(Array.from(hand.children,node=>[node.dataset.card,node]));
    const buttons=cards.map(card=>{
      const id=String(card.id);
      let button=previous.get(id);
      if (button) previous.delete(id);
      else {
        button=document.createElement('button');
        button.dataset.card=id;
      }
      updateHandCard(button,card);
      return button;
    });
    for (const node of previous.values()) node.remove();
    buttons.forEach((button,i)=>{
      if (hand.children[i]!==button) hand.insertBefore(button,hand.children[i] || null);
    });
  }
  function seatPrompt(choice) {
    const {title,reason,promptCard} = seatRequest;
    const {max,answer} = choice;
    const count = targets.length;
    const half = Math.floor(me.hand.length/2);
    const hints = {
      托志:'令一人休整至其下回合，体力上限 +1、回复 1 点并补足手牌',
      手术:'选择「Room」的新持有者，放弃则保留原标记',
      心脏:'选择一名受伤的其他心脏海贼团角色，再弃置一张红桃牌',
      解放:`已选 ${count} 人 · 预计摸 ${game.liberationCount(targets)} 张牌`,
      镜镜:'选择一名没有“镜”标记的角色（可选自己），再弃置一张牌',
      恶梦:'选择一名有“广播”标记的其他角色，再弃置一张手牌',
      炸弹:'将自己的一枚“灵”转移给一名其他角色，本回合失去【幽灵】',
      魅惑:'选择一名男性角色，交给他一张手牌',
      瞭望:`选择一名有手牌的其他角色，查看其 ${me.hp} 张手牌`,
      狂死:'选择攻击范围内的一名其他角色，交给其一张手牌并对其出杀',
      供金:'选择攻击范围内一名有牌的其他角色',
      缚身:'失去 1 点体力，对本回合受过伤害的一人使用【乐不思蜀】',
      书室:'选择一名其他角色摸一张牌，再用牌堆顶的牌与其拼点',
      夺刀:'选择有手牌且武器对你可见的其他角色拼点',
      隐居:'选择一名其他角色猜测真实花色',
      寂静:`范围 ${range(me)} · ${count && !answer ? '请补齐连续座位' : '连续选 '+count+'/'+max+' 人 · 自己不计'}`,
      慈爱:`按顺序各赠予一张 · 已选 ${count}/${max} 人`,
      蔓生:`按座次选牌 · 已选其他角色 ${count}/${max} 人`,
      橘园:`各回复 1 点体力 · 已选 ${count}/${max} 人`,
      共处:'人鱼、鱼人不能选'+(me.skills.includes('遇害')?'，所选角色先对你使用普通【杀】':''),
      寻医:'选择体力值为 1 的角色',
      藏孤:'选择体力值为 1 或没有手牌的其他角色',
      赎女:`先给 ${half} 张，再给 ${me.hand.length-half} 张 · 已选 ${count}/2 人`,
      藏子:'选择一人回复体力并获得遗留手牌',
      自陨:seatRequest.skill ? `火杀 ${me.hp-1} 次，可支援一人，再受 ${me.hp-1} 点火伤，上限变为 1` : '可选一名其他角色增加体力上限并回复体力'
    };
    if (promptCard) {
      const action = count ? '转交给'+targets[0].name : me.skills.includes('牛鬼') ? '保留可在出牌阶段重铸，或点角色转交' :
        me.skills.includes('服毒') ? '保留可用于服毒，或点角色转交' : '点高亮角色安全转交，或保留';
      return [title,`${promptCard.suit}${promptCard.rank} · ${action}`];
    }
    return [title,hints[title] || reason];
  }
  function prompt(choice) {
    if (game.winner) return ['对局结束','查看结算'];
    if (minimized) return [step.title || cardName(step.name) || '展示手牌','选择已保留，点「继续」返回'];
    if (seatRequest) return seatPrompt(choice);
    if (step.type === 'event') return [game.phase+'阶段',step.text];
    if (auto) return ['自动托管','电脑正在代你行动'];
    if (step.type === 'reply') {
      const need = [...new Set(step.options.map(c => wineReply(c) ? wineReply(c)+'·酒' : game.asDodge(me,c) ? '闪' : game.slashOrDodge(me,c) ? cardName(step.need) : cardName(c.name)))].join(' / ');
      return ['请响应',step.reason + ' · ' + need + (step.options.some(c=>c.writing) ? '（可点文书）' : step.options.some(c=>c.timeCost) ? '（可点时间）' : '')];
    }
    if (step.type === 'pick' || step.type === 'multi') return [step.title,step.reason];
    if (step.type === 'take') return [cardName(step.name),'请选择目标区域的牌'];
    if (step.type === 'discard') return ['弃牌阶段',`请选择 ${step.count} 张手牌弃置（已选 ${selected.length} 张）`];
    const label = game.extraPlay ? '额外出牌' : '出牌阶段';
    if (!selected.length && me.resting) return ['休整','下回合开始前无法使用或打出手牌'];
    if (!selected.length && game.negative===me) return ['消极','此阶段无法使用或打出手牌'];
    if (!selected.length && me.rumble==='怪物') return ['怪物','回合结束时先失去 1 点体力，再按上限 0 弃牌'];
    if (!selected.length && me.poisonMarks && me.skills.includes('残生')) return [label,`毒 × ${me.poisonMarks} · 伤害 +1，弃牌阶段结束失去 ${me.poisonMarks} 点体力，再移去一枚“毒”`];
    if (!selected.length && game.ransomDue && game.ransomCount>1) return ['赎女 ×'+game.ransomCount,
      '出牌阶段结束时逐次结算，每次失去全部当前体力，获救后摸等量的牌'];
    if (!selected.length && game.ransomDue) return ['赎女',`出牌阶段结束时失去 ${me.hp} 点体力，获救后摸 ${me.hp} 张牌`];
    if (!playable(me).length) {
      const end = step.remaining ? '结束阶段' : '结束回合';
      return [label,game.skillTargets(me,'蒙士').length || game.skillTargets(me,'收容').length || me.skills.some(name=>game.skillTargets(me,name).length)
        ? `可发动技能或点「${end}」` : `暂无手牌，请点「${end}」`];
    }
    if (!selected.length && me.lifeReturn) return ['生命归还',lifeHint(me.lifeReturn==='改')];
    if (!selected.length && step.remaining) return [label,`本阶段结束后还有 ${step.remaining} 个额外出牌阶段`];
    if (!selected.length) {
      if (me.skills.includes('八岐')) return ['八岐',me.hp*2>13
        ? '使用牌必定无效，获得判定牌' : '判定点数低于 '+(me.hp*2)+'，牌无效并获得判定牌'];
      const pigeon = me.hand.length && game.visibleEffect(me,'信鸽',me) && !game.sent;
      return [label,pigeon ? '选手牌后点「信鸽」可暗送一张' : '请选择要使用的手牌'];
    }
    const c = selected[0];
    if (mode==='牛鬼') return ['牛鬼 · 重铸','将这张【毒】置入弃牌堆，摸 1 张牌，不失去体力'];
    if (mode==='存金') return ['存金','将此牌当【酒】使用，本回合不能再使用或打出其他「金」。'];
    if (mode==='酒保' || mode==='饮酒') {
      const target=targets[0] || me;
      const cost=game.doseCost(me,c) ? '公开移出毒，将失去体力 · ' : '';
      return [mode,cost+(target===me ? '自己' : target.name)+'本回合下一张【杀】伤害 +1'];
    }
    if (!mode && !targets.length && choice.blocked && [...choice.blocked.values()].includes('藤甲') &&
        game.modes(me,c).includes('朱雀羽扇')) return ['朱雀羽扇','点「转火杀」可穿透【藤甲】'];
    if (!mode && !choice.reason && !choice.min && me.skills.includes('黒槛') && game.playName(me,c)==='连营') {
      const title=game.cageName(me,c)==='连营' ? '羽槛 · 铁索连环' : '铁索连环';
      return [title,choice.recastOnly ? '仅可重铸，摸 2 张牌' :
        targets.length ? '目标 · '+targets.map(t=>t.name).join('、')+'，结算后摸 1 张' : '选择一至两名角色，或重铸摸 2 张牌'];
    }
    if (choice.recastOnly) return ['铁索连环',(me.resting ? '休整' : '消极')+' · 此阶段仅可重铸'];
    if (!mode && game.cageName(me,c)==='连营') {
      return ['羽槛 · 铁索连环',choice.reason || (targets.length ? '目标 · '+targets.map(t=>t.name).join('、') : '选择一至两名角色，不选目标可重铸')];
    }
    if (!mode && game.canDose(me,c)) {
      const loss = game.doseCost(me,c);
      const cost = loss ? '自己先失去 '+loss+' 体力' : !me.hand.includes(c) ? '存牌不扣体力' :
        me.skills.includes('牛鬼') ? '牛鬼 · 不失去体力' : '暗用不扣体力';
      return ['服毒',cost+' · '+(targets.length ? '桃 → '+targets[0].name : '选择【桃】的目标')];
    }
    if (!mode && me.hand.includes(c)) {
      if (c.name==='信鸽' && !slot(me,'宝具') && !choice.reason) return ['信鸽','点「装备」留给自己，点「赠予」送给别人'];
      const pigeon = game.visibleEffect(me,'信鸽',me);
      if (c.name==='毒') {
        const options = [];
        if (game.canRecastPoison(me,c)) options.push('点「重铸」摸 1 张牌');
        if (c.gift) options.push(game.doseCost(me,c) ? '赠予会失去体力' : '赠予不失去体力');
        if (pigeon) options.push(game.sent ? '信鸽本阶段已用' : '信鸽暗送不失去体力');
        else if (!options.length) options.push('无「赠」标记，可装备信鸽后暗送');
        return ['毒',options.join(' · ')];
      }
      if (choice.reason && pigeon && !game.sent) return [cardName(c.name),choice.reason+'，可用信鸽暗送'];
    }
    if (choice.reason) return [cardName(selected[0].name),choice.reason];
    if (!mode && c.name==='生命归还') return ['生命归还','对自己使用，'+lifeHint(me.skills.includes('归还'))];
    const targetHint=choice.max>1 ? `选择 1 至 ${choice.max} 名目标` : '选择目标';
    if (mode==='朱雀羽扇') return ['朱雀羽扇',targets.length ? '火杀 · '+targets.map(t=>t.name).join('、') : '火杀 · '+targetHint];
    if (choice.victims) {
      const [holder,victim] = targets;
      return ['借刀杀人',!holder ? '① 选择武器可见的其他角色' :
        !victim ? '② 选择'+holder.name+'能攻击的角色' : holder.name+' 对'+victim.name+'使用【杀】'];
    }
    const selectedGear = cards[selected[0].name].slot;
    if (mode==='赠予' && targets.length && selectedGear) {
      const t = targets[0];
      const blocked = game.visibleEffect(t,'战象');
      return ['赠予',t.name+' · '+(blocked ? '战象会弃置赠牌' : equipHint(t,selected[0]))];
    }
    if (!mode && selectedGear) return [cardName(selected[0].name),equipHint(me,selected[0])];
    if (mode === '赠予' && game.handPoison(me,c)) {
      const effect = game.quietPlay ? '寂静 · 暗中赠予，不失去体力' :
        game.poisonCost(me) ? '公开赠予会失去体力' : '牛鬼 · 公开赠予不失去体力';
      return ['赠予',effect+' · '+(targets[0]?.name || '请选择接受者')];
    }
    if (mode === '信鸽') {
      const effect = c.name==='毒' ? '暗送毒，不失去体力' : '暗送' + cardRef(c.name);
      return [mode,effect+' · '+(targets[0]?.name || '请选择接受者')];
    }
    if (targets.length===1 && game.roomTarget(me,targets[0]) && (!mode || mode==='朱雀羽扇' || mode==='丈八蛇矛' || mode==='垂击' || mode==='铁拳')) {
      return [mode || cardName(c.name),'Room · 无距离限制且不计次，伤害转为「屠」'];
    }
    if ((!mode || mode==='丈八蛇矛') && me.skills.includes('火拳') && game.playName(me,c,mode)==='炎攻') {
      const native=!mode && game.nativeFire(me,c);
      const effect=native ? '无视防具 · 伤害 +1 · 无距离限制' : targetHint+(mode ? '，再选一张牌' : '');
      return [native ? '火拳 · 火杀' : '火拳 · 视为火杀',targets.length ? '目标 · '+targets.map(t=>t.name).join('、') : effect];
    }
    if (!mode && game.slashOrDodge(me,c)) {
      const hint = targets.length ? '目标 · '+targets.map(t=>t.name).join('、') : targetHint;
      return [c.name==='连营' ? '羽槛 · 铁索作杀' : '桃作杀',hint];
    }
    if (!mode && me.skills.includes('庸医') && (choice.healing || c.name==='解毒')) {
      const action = me.poisonMarks ? '先移去1枚“毒”再判定' : '使用时进行「庸医」判定';
      const target = targets[0]?.name || (choice.min ? '选择目标' : '');
      return [cardName(c.name),action+(target ? ' · '+target : '')];
    }
    if (targets.length) return [mode || cardName(selected[0].name),'目标 · ' + targets.map(t => t.name).join('、')];
    if (mode === '赠予') return ['赠予','请选择接受者，装备会直接穿戴'];
    if (mode === '木牛流马') return [mode,'暗存后可转移宝具和存牌，不能交给休整中的角色'];
    if (mode === '铁拳') return [mode,'普通【杀】伤害 +1，'+targetHint+'后再选第二张手牌'];
    if (mode === '垂击') return [mode,'无距离限制，'+targetHint+'后再选第二张手牌'];
    if (mode === '丈八蛇矛') return [mode,targetHint+'，确认后再选第二张牌'];
    if (choice.healing !== undefined) {
      const converted = choice.healing && selected[0].name === '酒';
      const title = converted ? '鼓舞 · 酒视为桃' : cardName(selected[0].name);
      if (!choice.targets.length) return [title,choice.healing ? '回复 1 点体力' : cards.酒.text];
      const hint = choice.healing ? '回复 1 点体力' : '本回合下一次杀伤害 +1';
      return [title,(choice.min ? '选择高亮角色' : '直接使用给自己，或选择高亮角色')+' · '+hint];
    }
    if (c.name==='雷攻' && me.skills.includes('电气') && choice.max>1) return ['雷杀 · 电气',`请选择 1 至 ${choice.max} 名角色作为目标`];
    if (choice.max === 3) return [cardName(selected[0].name),'请选择一至三名角色作为目标'];
    if (choice.max === 2) return ['铁索连环',choice.min ? '存牌不能重铸，请选择一至两名角色' : '选择一至两名角色，或直接重铸'];
    if (choice.min) return [cardName(selected[0].name), '请选择一名高亮角色作为目标'];
    return [cardName(selected[0].name),cards[selected[0].name].text];
  }
  function previewAttack() {
    if (seatRequest || !targets.length || (mode && !['丈八蛇矛','朱雀羽扇','垂击','铁拳'].includes(mode))) return;
    const name = game.playName(me,selected[0],mode);
    if (cards[name].attack) TableMotion.aim(me.id,targets.map(p => p.id),name);
  }
  function renderPrompt(choice=plan()) {
    const [phase,hint] = prompt(choice).map(tableText);
    const status=$('status'), message=status.lastElementChild;
    updateText(status.firstElementChild,phase);
    updateText(message,hint);
    message.removeAttribute('title');
    if (step.cue?.kind==='judge') $('status').dataset.judging = step.cue.label+' · 判定中';
    // Keep the action visible when several long names compete for space.
    const named = game.players.filter(p => [...p.name].length > 4 && hint.includes(tableText(p.name)));
    if (named.length && message.scrollHeight > message.clientHeight + 1) {
      message.title = hint;
      for (const p of named.sort((a,b)=>b.name.length-a.name.length)) {
        message.textContent = message.textContent.replaceAll(tableText(p.name),seatNumber(p)+'号位');
      }
    }
  }
  // 只为可主动发动的技能提供入口，濒死等时机的限定技由引擎询问。
  const playSkills=new Set([...phaseSkills,'慈爱','魅惑','坚城','夺刀','爆笑','狂死','假死',
    '瞭望','求药','猫笑','书室','文书','时间','重现','恶梦','森森','寻医','藏孤','自陨','赎女']);
  function render(animate = false) {
    const top = game.discard.at(-1);
    // Keep the preview and its touch target stable across unrelated bot actions.
    if (previewName && (topPreview || previewCard)?.name!==previewName) hideTip();
    const inspectingTop = top && !game.isHidden(top) && top===topPreview;
    const inspectingHarvest = game.harvest?.has(previewCard) && !game.isHidden(previewCard);
    if (!inspectingTop && !inspectingHarvest && !hoverTarget && !cardPress?.pileTarget && !playable(me).includes(previewCard)) hideTip();
    TableMotion.clear();
    updateBlock($('roles'),Object.keys(roles).map(r => counts(
      Math.max(0,identities.filter(role => role === r).length - game.players.filter(p => !p.alive && shownRole(p) === r).length), r
    )).join(''));
    updateText($('round'),'第 ' + game.round + ' 轮');
    updateText($('draw-count'),game.pile.length);
    $('peach-rule').hidden = !game.peachesChanged;
    $('draw').setAttribute('aria-label',game.peachesChanged ? '查看牌堆构成，桃已改为杀或闪' : '查看牌堆构成');
    const discard = $('discard');
    if (!inspectingTop) {
      const card = top ? game.isHidden(top) ? '<div class="back" aria-label="暗牌">'+icon('crest')+'</div>' : face(top)
        : '<div class="empty">'+icon('pile')+'</div>';
      updateBlock(discard,card+'<span>弃牌堆 <b></b></span>');
    }
    updateText(discard.lastElementChild.querySelector('b'),game.discard.length);
    const shared=step.type==='play' && myTurn() ? ['蒙士','收容'].filter(name=>game.sharedOwner(me,name)) : [];
    const abilities=me.skills.filter(name=>playSkills.has(name) || (name==='心脏' && me===game.lord));
    updateBlock($('skills'),me.alive ? [...new Set([...abilities,...shared])].map(name => {
      const reply = step.type==='reply' && step.options.some(c=>name==='文书' ? c.writing : name==='时间' && c.timeCost);
      const ready = myTurn() && !seatRequest && (reply || (step.type==='play' && game.skillTargets(me,name).length));
      const used = game.active===me && game.phase==='出牌' && game.phaseUsed.has(name);
      const tag = name==='文书' ? (reply ? '响应' : '书×'+me.books.length) :
        used ? '已用' :
        shared.includes(name) || name==='魅惑' || name==='狂死' ? '交牌' :
        name==='慈爱' ? '赠予' :
        name==='炸弹' ? '灵 '+me.spirits :
        name==='蓝波' && me.skills.includes('怪物') ? (me.rumbleCount===2 ? '怪物' : me.rumbleCount+'/3') :
        phaseSkills.includes(name) || name==='爆笑' ? (ready ? '可用' : '每阶段') :
        name==='心脏' ? '弃红桃' :
        name==='坚城' ? me.fortress.length+'/'+game.fortressLimit(me) :
        name==='书室' ? '拼点' :
        name==='时间' ? cardName(me.lastHandName) || '待用牌' :
        name==='夺刀' ? (game.disarmLost ? '已失去' : ready ? '可用' : '拼点') :
        name==='假死' ? '体力 −1' :
        name==='瞭望' ? '看牌' :
        name==='求药' ? '换牌' :
        name==='猫笑' ? '弃两张' :
        name==='重现' || name==='恶梦' ? '弃一张' :
        me.used.has(name) ? '已用' : ready ? '可用' : '限定';
      return `<button data-ability="${name}" ${ready ? 'class="available"' : 'disabled'}>${name}
        <small>${tag}</small></button>`;
    }).join('') : '');
    renderHand();
    updateBlock($('auto'),icon('bot') + (auto ? '取消托管' : '托管'));
    $('auto').setAttribute('aria-pressed',auto);
    updateBlock($('speed'),icon('fast') + speed + '×');
    // 换人时 renderSeatInfo 会替换整张牌。只暂存离场的牌面，不动座位和其他七席。
    const previous=animate && TableMotion.entryTime(step) ?
      gameBoard.querySelector(`[data-seat="${step.focus.id}"] .general`) : null;
    renderChoice(false);
    syncPortraits();
    if (hoverTarget && !$('tip').hidden) showSeatTip();
    // 飞牌先读取亮牌区的原位置，最后一张被取走时也能立即收起窗口。
    try { if (animate) TableMotion.play(step,face,portraitSrc,auto,previous); }
    finally { renderHarvest(); }
  }

  // 只改变选择时，手牌顺序、牌面、技能和立绘都没有变化。
  function renderSelection() {
    TableMotion.clear();
    const ids=new Set(selected.map(c=>String(c.id)));
    for (const button of $('hand').querySelectorAll('[data-card]')) {
      const chosen=ids.has(button.dataset.card);
      button.classList.toggle('selected',chosen);
      updateAttribute(button,'aria-pressed',String(chosen));
    }
    renderChoice(true);
  }

  function renderChoice(selectionOnly) {
    const choice = plan();
    gameBoard.classList.toggle('selecting-seats',!!seatRequest || !!choice?.victims);
    let aiming=false;
    for (const p of game.seats) {
      if (renderSeat(p,choice,selectionOnly) && p!==me) aiming=true;
    }
    $('opponents').classList.toggle('aiming',aiming);
    const modes = myTurn() && step.type === 'play' && selected.length ? game.modes(me,selected[0]) : [];
    const canSkipCounters = myTurn() && step.canSkipCounters;
    const showModes=!!(canSkipCounters || mode || modes.length);
    $('controls').classList.toggle('has-modes',showModes);
    if (showModes) updateBlock($('modes'),canSkipCounters ? '<button class="secondary" data-skip-counters>跳过其他人</button>' :
      mode ? '<button class="secondary" data-mode="">取消</button>' :
      modes.map(m=>`<button class="secondary" data-mode="${m}">${m==='朱雀羽扇'?'转火杀':m==='存金'?'存金·酒':m==='牛鬼'?'重铸':m}</button>`).join(''));
    $('accept').toggleAttribute('hidden',!!(modes.length && !mode && choice?.reason));
    $('accept').toggleAttribute('disabled',!ready(choice) && !game.winner);
    $('pass').toggleAttribute('disabled',(!myTurn() || (step.type === 'discard' && !selected.length)) && !game.winner);
    const replyAction=step.type==='reply' && replyIsUse(step.need,step) ? '使用' : '打出';
    let acceptText = game.winner ? '查看结算' : step.type === 'discard' ? '确认弃牌' :
      step.type === 'reply' ? replyAction : mode ? '确认' : selected.length && game.playName(me,selected[0])==='连营' && !choice?.min && !targets.length ? '重铸' : '出牌';
    let passText = game.winner ? '再来一局' : step.type === 'discard' ? '重新选择' :
      step.type === 'reply' ? '放弃' : step.remaining ? '结束阶段' : '结束回合';
    if (canSkipCounters) passText = '本次放弃';
    if (myTurn() && selected.length && !mode && game.slashOrDodge(me,selected[0])) {
      if (step.type==='play') acceptText = '当杀使用';
      if (step.type==='reply') acceptText = '当'+cardName(step.need)+replyAction;
    }
    if (!mode && myTurn() && step.type==='play' && selected.length && game.canDose(me,selected[0])) {
      acceptText = '服毒';
    }
    if (mode==='酒保' || mode==='饮酒' || mode==='存金' || (selected.length && wineReply(selected[0]))) acceptText = step.need==='酒' ? '当酒打出' : '当酒使用';
    else if (mode==='信鸽') acceptText = '确认暗送';
    else if (mode==='朱雀羽扇') acceptText = '使用火杀';
    else if (mode==='赠予') acceptText = '确认赠予';
    else if (mode==='牛鬼') acceptText = '确认重铸';
    else if (!mode && myTurn() && step.type==='play' && selected.length && cards[game.playName(me,selected[0])].slot) {
      acceptText = '装备';
    }
    // Keep the confirmation and cancellation controls distinct from ending the turn.
    $('pass').toggleAttribute('hidden',minimized || !!mode || (modes.length>=3 && !$('accept').hidden));
    if (pickingHarvest()) {
      $('pass').hidden = true;
      $('accept').hidden = pendingCard===null && matchMedia('(hover:hover)').matches;
      acceptText = '确认选牌';
    }
    if (minimized) acceptText = '继续';
    if (seatRequest) {
      const poison = !!seatRequest.promptCard;
      acceptText = poison ? '转交' : seatRequest.skill ? '确认发动' : '确认';
      passText = poison ? '保留' : seatRequest.skill ? '取消' : seatRequest.optional ? '放弃' : '重选';
      $('pass').disabled = !seatRequest.optional && !seatRequest.skill && !targets.length;
    }
    updateText($('accept'),acceptText);
    updateText($('pass'),passText);
    renderPrompt(choice);
    previewAttack();
  }

  function modal(name, body, lock = false) {
    clearTimeout(timer);
    hideTip();
    required = lock;
    $('close').setAttribute('aria-label',lock ? '暂时收起，查看牌桌' : '关闭');
    $('close').title = lock ? '暂时收起，查看牌桌' : '关闭';
    $('dialog-name').textContent = name;
    $('content').innerHTML = body;
    if (!panel.open) panel.showModal();
    syncPortraits();
    $('content').scrollTop = 0;
  }
  function close() {
    const edit = panel.querySelector('[data-back-seats]');
    if (edit) return showSetup(true,edit.dataset.backSeats);
    hideTip();
    panel.close();
    if (required) {
      minimized = true;
      render();
    }
    schedule();
  }
  function heroTags(h,library=false) {
    return `<div class="traits">${library || !h.pack ? '' : `<span class="pack-name">【${h.pack}】</span>`}
      ${h.ability ? '<strong>能力 · '+h.ability+'</strong>' : ''}
      ${h.tags.map(tag=>'<span>'+tag+'</span>').join('')}</div>`;
  }
  function skillInline(text) {
    return text.replace(/(?:普通|属性|火|雷|刺)【杀】|【[^【】\n]+】|限定技|锁定技|封锁技|觉醒技|领袖技|船长技|转换技|隐匿技|使命技/g,
      token => `<strong class="${token.includes('【') ? 'skill-card' : 'skill-type'}">${token}</strong>`);
  }
  function skillText(name,hero) {
    let text=skills[name];
    if (name==='夺果' && hero?.skills.includes('火拳')) {
      text=text.replace('，然后你获得技能“火拳”和“能力者”标签，并修改“夺果”，增加选项③','').replace('※③','③');
    }
    const paragraphs = text.split('\n').map(line=>`<p>${skillInline(line)}</p>`).join('');
    if (name==='秋水') return paragraphs+
      `<p><strong class="skill-card">【秋水】</strong>武器牌 · 攻击距离 ${autumnBlade.range}</p><p>${skillInline(autumnBlade.text)}</p>`;
    const options = skillOptions[name];
    if (!options) return paragraphs;
    return paragraphs + '<ol class="skill-options">' +
      options.map(option=>`<li>${skillInline(option)}</li>`).join('') + '</ol>';
  }
  function skillSheet(h,compact=false) {
    const seals = h===game?.active && game.buddhaSeals.length ?
      `<p class="form-state">大佛 · ${game.buddhaSeals.map(s=>s.hidden?'暗牌':s.suit+s.rank).join('、')} · 本回合有效</p>` : '';
    const visible=h.darkWaterSkills || h.tankSkills || h.skills;
    const listed=h.sealedSkills?.length ? [...new Set([...visible,...h.sealedSkills])] : visible;
    const life=h.lifeReturn ? `<p class="form-state">生命归还　${lifeHint(h.lifeReturn==='改')}。效果可跨回合保留。</p>` : '';
    const lock=h.lockedSeal===true ? '<p class="form-state">生命归还 · 本回合锁定技失效</p>' : '';
    const acquired=h.acquiredSkills || [];
    const rumble=listed.includes('蓝波') && listed.includes('怪物') ? '　蓝波 '+h.rumbleCount+'/3' : '';
    const state=h.id!==undefined && (h.rumble || h.form || listed.includes('变形')) ? `<p class="form-state">当前形态 · ${h.rumble || h.form || '未选择'}${rumble}${h.faceDown?' · 背面朝上':''}</p>` : '';
    const summary=compact && listed.length>6 && acquired.length ? `<p class="form-state">已获得 · ${acquired.join('、')}</p>` : '';
    const current=listed.map(name => `<section class="skill-copy"><b>${name}</b>
      ${!summary && acquired.includes(name) ? '<small>已获得</small>' : ''}
      ${h.darkWaterSkills ? '<small>暗水 · 本回合失效</small>' : h.sealedSkills?.includes(name) ?
        (h.lockedSeal==='失影' ? '<small>失影 · 锁定技失效</small>' : '<small>生命归还 · 本回合失效</small>') :
        !h.skills.includes(name) ? '<small>坦克 · 本次伤害结算中失效</small>' : ''}
      ${h.used?.has(name) ? '<small>已发动</small>' : ''}
      ${(name === '求援' && h.appealUsed) || (name === '垂击' && h.hammerUsed) || (name === '自由' && h.freedomUsed) || (name === '感化' && h.reformUsed) || (name === '船医' && h.shipDoctorUsed) || (name === '犬斩' && h.canineSlashUsed) ? '<small>本回合已发动</small>' : ''}
      ${name==='猫笑' && h.catLaugh ? '<small>效果持续至回合结束</small>' : ''}
      ${name==='重现' && h===game?.active && game.phase==='出牌' && game.phaseUsed.has(name) ? '<small>本阶段已发动</small>' : ''}
      ${name==='革职' && h.alive ? `<small>X = ${game.dismissalAmount} · 其他角色持有“广播”标记 · ${game.living.filter(t=>t!==h && t.broadcast).length}/${game.living.length-1}</small>` : ''}
      ${name==='激素' && h.hormoneUsed ? '<small>本回合已发动伤害判定</small>' : ''}
      ${name==='试炼' && h.alive ? `<small>场上女性角色 · ${game.living.filter(t=>t.gender==='女').length} 名</small>` : ''}
      ${name==='黑炭' && h.clanProtected ? '<small>已失去【八岐】【大蛇】</small>' : ''}
      ${name==='悔意' && h.misledDamage && h.skills.includes('蒙士') ? '<small>已通过【蒙士】造成伤害</small>' : ''}
      ${name==='硬汉' && h.toughCount ? `<small>体力上限 +${h.toughCount} · 造成和受到的伤害各 +${h.toughCount}</small>` : ''}
      ${name==='手术' && h.id!==undefined && game.room ? '<small>Room · '+(game.room===h?'自己':tableText(game.room.name))+'</small>' : ''}
      ${name==='坚城' && h.id!==undefined ? `<small>${h.fortress.length} / ${game.fortressLimit(h)}${h===game.active && game.phase==='出牌' && game.phaseUsed.has(name) ? ' · 本阶段已用' : ''}</small>` : ''}
      ${name==='坦克' && h.id!==undefined ? `<small>X = ${h.fortress.length} · Y = ${baseRange(h)} · 攻击范围 ${range(h)}</small>` : ''}
      ${name==='匪帮' && h===game?.lord ? '<small>'+(game.tankCrew(h) ? '火焰伤害 · 坚城上限 +'+game.tankCrew(h) : '场上没有其他同团角色')+'</small>' : ''}
      ${name==='文书' && h.writingUsed ? '<small>本回合已转化</small>' : ''}
      ${name==='文书' && h===game?.active && game.phaseUsed.has(name) ? '<small>本阶段已放书</small>' : ''}
      ${name === '残生' && h.poisonMarks ? `<small>「毒」× ${h.poisonMarks} · 伤害 +1 · 弃牌阶段结束失去 ${h.poisonMarks} 点体力，再移去一枚“毒”</small>` : ''}
      ${name==='百影' && h.id!==undefined ? '<small>「影」× '+h.shadowMarks+' · 体力上限 '+h.max+(h.stormTurn?' · 暴风保护中':'')+'</small>' : ''}
      ${name === '隐居' && h.id!==undefined ? `<small>「隐」× ${h.hiddenMarks} · 超过 ${h.max} 个时直接死亡</small>` : ''}
      ${name === '藏子' && h.timeMarks ? `<small>「时」× ${h.timeMarks}</small>` : ''}
      ${name==='夺果' && h===game?.active && game.phase==='出牌' && game.fruitTarget ? '<small>本阶段已对'+tableText(game.fruitTarget.name)+'发动</small>' : ''}
      ${name==='夺刀' && h===game?.active && game.disarmLost ? '<small>本回合已失去</small>' : ''}
      ${skillText(name,h)}</section>`).join('');
    const body=seals+life+lock+state+summary+current;
    if (compact || (!h.derived && !acquired.length)) return body;
    // 获得的技能可来自多个角色，按当前拥有的来源展示尚未获得的衍生技。
    const sources={夺果:'火拳',永生:'屠心',欺君:'故友',悔意:'奋起',黄泉:'出窍',附身:'狂死',革职:'广播',试炼:'月步',影切:'失影'};
    const groups=listed.filter(name=>sources[name]).map(name=>[name,[sources[name]]]);
    if (listed.includes('白马')) groups.push(['白马',['俊美','屠戮','极剑']]);
    if (listed.includes('灌体') && !h.used?.has('灌体')) groups.push(['灌体',['暴风','剑师','暴走']]);
    const moon=listed.filter(name=>(name==='护主' || name==='月狮') && !h.used?.has(name));
    if (moon.length) groups.push([moon.join('与'),['月神','月力']]);
    const forms=listed.filter(name=>name==='变形' || name==='蓝波');
    if (forms.length) groups.push([forms.join('与'),forms.flatMap(name=>Object.keys(name==='变形' ? formTags : rumbleRanks))]);
    return body+groups.map(([origin,names])=>{
      const rows=names.filter(name=>!listed.includes(name)).map(name=>{
        const label=rumbleRanks[name] ? '蓝波 · '+rumbleRanks[name]+' 点' : formTags[name] ? '变形' : '';
        return `<section class="skill-copy"><b>${name}</b>${label ? '<small>'+label+'</small>' : ''}${skillText(name,h)}</section>`;
      }).join('');
      return rows ? `<details class="derived-skills" ${h.id===undefined?'open':''}><summary>衍生技 · ${origin}</summary>${rows}</details>` : '';
    }).join('');
  }

  // Changing a selection must never mutate or restart the running match.
  let selectedHero, selectedRole;
  function heroLife(h, captain=false) {
    const hp = initialHpFor(h);
    const label = `初始体力 ${hp} 点，体力上限 ${h.baseHp} 点`+(captain ? '，船长各增加 1 点' : '')+armorLabel(h.initialArmor);
    const jade = icon('vitality');
    const missing = hp<h.baseHp ? `<span class="unfilled">${jade.repeat(h.baseHp-hp)}</span>` : '';
    return `<span class="hero-life" role="img" aria-label="${label}" title="${label}">${jade.repeat(hp)}${missing}${captain ? '+'+jade : ''}${icon('armor').repeat(h.initialArmor || 0)}</span>`;
  }
  function portraitButton(h,small) {
    const form=HeroProfiles.portraitForm(h);
    const title=h.name+(form ? ' · '+form : '');
    if (!h.portrait) return '';
    const preview = portraitSrc(h), full = portraitSrc(h,true);
    return `<button class="zoom-art" aria-label="放大${title}卡图">
        <img class="hero-art"${loopAttr(h,small)} draggable="false" src="${preview}" ${full!==preview ? `data-full="${full}"` : ''} alt="${title}插画">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg></button>`;
  }
  const genderSymbols = {男:'male', 女:'female', 人妖:'combined-gender', 无性别:'genderless'};
  function heroGender(gender) {
    const symbol = genderSymbols[gender];
    return symbol ? `<span class="hero-gender ${symbol}" role="img" aria-label="${gender}" title="${gender}">${icon(symbol)}</span>` : '';
  }
  function heroTiers(name) {
    const ranks = Object.entries(roleNames).map(([role,label])=>[label,HeroHistory.tierFor(name,role)]);
    const body = ranks.every(([,rank])=>rank==='待评') ? '<small>待评</small>' :
      `<dl>${ranks.map(([label,rank])=>
        `<div><dt>${label}</dt><dd data-tier="${rank}">${rank}</dd></div>`).join('')}</dl>`;
    return `<section class="hero-tiers"><b>参考梯度</b>${body}</section>`;
  }
  const hakiTypes = {
    见: {name:'见闻色',symbol:'haki-sight'},
    武: {name:'武装色',symbol:'haki-armor'},
    霸: {name:'霸王色',symbol:'haki-king'}
  };
  function hakiBadges(h) {
    const marks=HeroProfiles.hakiFor(h);
    if (!marks) return '';
    return `<span class="haki-badges">${[...marks].map(mark=>{
      const type=hakiTypes[mark];
      return `<span class="haki-seal" role="img" aria-label="${type.name}霸气" title="${type.name}霸气">${icon(type.symbol)}${mark}</span>`;
    }).join('')}</span>`;
  }
  function missingArt() {
    return `<small class="missing-art">${icon('crest')}立绘暂无</small>`;
  }
  function factionBadge(h) {
    return h.faction ? `<i>${h.faction}</i>` : '';
  }
  function heroHeader(h,library=false,{derived=false,placeholder=false}={}) {
    const badges=hakiBadges(h);
    const life = h.baseHp == null ? '' : heroLife(h,!library && selectedRole==='主');
    const meta = factionBadge(h)+(h.alias || '')+life;
    return `<header class="hero-title ${faction[h.faction] || 'unaffiliated'}">
      ${portraitButton(h,!library) || (placeholder ? `<div class="portrait-slot">${missingArt()}</div>` : '')}
      <div class="hero-heading">${!library && h.name !== selectedHero ? '<small>预览 · 点击角色选用</small>' : ''}
        <div class="hero-name"><b>${h.name.replaceAll('·','·<wbr>')}</b>${library ? heroGender(h.gender) : ''}</div>
        ${meta ? `<div class="hero-meta">${meta}</div>` : ''}
        ${badges ? '<div class="hero-haki">霸气'+badges+'</div>' : ''}
      </div></header>
      ${!library || h.ability || h.tags.length ? heroTags(h,library) : ''}
      ${library && h.preview && !derived && meta ? heroTiers(h.name) : ''}`;
  }
  function previewHero(name) {
    const h = generals.find(h=>h.name === name);
    $('brief').innerHTML = h ? heroHeader(h)+(skillSheet(h) || '<p>这名角色没有个人技能。</p>') :
      '<div class="random-brief"><h3>随机角色</h3><p>开局时分配，角色不重复。</p></div>';
    $('brief').scrollTop = 0;
    syncPortraits();
  }
  // Native lazy loading may queue several screens of the gallery at once.
  const galleryImages = typeof IntersectionObserver === 'undefined' ? null :
    new IntersectionObserver(entries=>{
      for (const {target,isIntersecting} of entries) {
        if (!isIntersecting) continue;
        galleryImages.unobserve(target);
        target.src = target.dataset.previewSrc;
        delete target.dataset.previewSrc;
      }
    },{rootMargin:'90px 0px'});

  function heroChoice(h,{library=false,role}={}) {
    const chars = [...h.name];
    const lines = library && (chars.length>11 || h.name.includes('&')) ? h.name.split(/(?=【|&)/) : [h.name];
    const titleWidth = Math.max(...lines.map(line=>[...line].length));
    const title = library ? lines.join('<br>').replaceAll('·','·<wbr>') :
      chars.length > 5 ? nameRows(chars,chars.length>10 ? 6 : 5).join('<br>') : h.name;
    const rank = role && HeroHistory.tierFor(h.name,role);
    const hint = role ? `${roleNames[role]}参考梯度 ${rank}` : '';
    const showFrame = h.preview || h.portrait || h.skills.length;
    const defer = library && galleryImages;
    const imageAttr = defer ? 'data-preview-src' : 'src';
    const attrs = h.preview
      ? `data-preview="${h.name}" aria-label="${h.name}，即将推出${h.portrait ? '' : '，立绘暂无'}" aria-haspopup="dialog"`
      : `data-hero="${h.name}" aria-label="${h.name}${hint ? '，'+hint : ''}"`;
    return `<button class="${faction[h.faction] || 'unaffiliated'}${showFrame ? ' art-choice' : ''}" ${attrs}>
      ${h.portrait ? `<img ${imageAttr}="${portraitSrc(h)}"${role ? loopAttr(h,true) : ''} alt="" draggable="false" ${role || defer ? '' : 'loading="lazy"'}>` : ''}
      ${h.preview && !h.portrait ? missingArt() : ''}
      ${factionBadge(h)}${h.preview ? '<strong>即将推出</strong>' : ''}
      <span style="--chars:${titleWidth}">${title}</span>
      ${rank ? `<strong class="draft-tier" data-tier="${rank}" title="${hint}">${rank}</strong>` : ''}
      ${showFrame && !library ? icon('check') : ''}</button>`;
  }
  const {packs} = HeroHistory;
  // Keep the same four cards and identity until a match actually starts.
  let draft, lineup, human, playerGeneral;
  const seatLabel = i=>'一二三四五六七八'[i]+'号位';
  const emptyLineup = ()=>identities.map((_,i)=>({role:i?'随机':'主',general:'随机'}));

  // A personal pick follows the player to a free seat. Explicit seat picks stay put.
  const freeSeats = ()=>lineup.flatMap((s,i)=>s.general==='随机' ? [i] : []);
  const seatGeneral = i=>i===human && lineup[i].general==='随机' ? playerGeneral : lineup[i].general;

  function customOptions() {
    if (human!==null && lineup[human].general!=='随机') return {lineup,human};
    const choices = playerGeneral==='随机' ? lineup.map((_,i)=>i) : freeSeats();
    const seat = human ?? choices[Math.floor(Math.random()*choices.length)];
    if (playerGeneral==='随机') return {lineup,human:seat};
    const seats = lineup.map((s,i)=>i===seat ? {...s,general:playerGeneral} : s);
    return {lineup:seats,human:seat};
  }

  function showNew(hero) {
    draft ??= ZhuLu.regularDraft();
    lineup = emptyLineup();
    human = null;
    playerGeneral = hero || '随机';
    showSetup(!!hero);
  }

  function showSetup(custom, focusSeat) {
    const roster = custom ? '<div class="seat-list"></div>' : `
      <div class="roster">
        <div class="draft-role">${badge(draft.role)}<b>你的身份 · ${roles[draft.role].name}</b><small>随机分配</small></div>
        <p id="role-goal">${roles[draft.role].goal}</p>
        <div class="pack-bar"><b>选择角色</b><small>随机四选一 · ${roleNames[draft.role]}参考梯度</small></div>
        <div class="hero-picker">${draft.choices.map(h=>heroChoice(h,{role:draft.role})).join('')}</div>
      </div>
      <div id="brief"></div>`;
    modal('开始游戏',`<div class="mode-picker" role="group" aria-label="对局模式">
        <button data-mode="regular" aria-pressed="${!custom}">常规模式</button>
        <button data-mode="custom" aria-pressed="${custom}">自定义模式</button>
      </div>
      <div class="setup ${custom?'custom-setup':'regular-setup'}">${roster}</div>
      ${ongoing()?'<p class="replace-tip">开始新对局将结束当前对局，未完成的对局不计战绩。</p>':''}
      ${reportSettings()}
      <div class="launch">${gameBoard.hidden?'':'<button data-home>返回首页</button>'}
      <button class="primary" data-start>开始对局</button></div>`);
    for (const button of panel.querySelectorAll('[data-mode]')) button.onclick = ()=>{
      if (button.getAttribute('aria-pressed')==='false') showSetup(!custom);
    };
    if (custom) {
      showSeats();
      if (focusSeat!==undefined) panel.querySelector(`[data-edit-seat="${focusSeat}"]`).focus();
    } else {
      setupPicker(draft.general || draft.choices[0].name,draft.role,name=>draft.general=name);
    }
    panel.querySelector('[data-start]').onclick = event=>{
      const options = custom
        ? customOptions()
        : {role:draft.role,general:draft.general};
      start(options,event.currentTarget);
    };
  }

  function pickButton(key,general,label,disabled=false) {
    const hero = generals.find(h=>h.name===general);
    return `<button data-edit-seat="${key}" aria-label="${label}，${general}" ${disabled?'disabled':''}>
      ${hero?.portrait ? `<img src="${portraitSrc(hero)}" alt="">` : '<i>?</i>'}
      <span>${hero?.name || '随机角色'}</span>${disabled?'':icon('chevron')}
    </button>`;
  }

  function showSeats() {
    const list = panel.querySelector('.seat-list');
    const free = freeSeats();
    const reserved = human===null && playerGeneral!=='随机';
    const last = reserved && free.length===1 ? free[0] : null;
    const controlled = human ?? last;
    const hint = !free.length ? '八席已选满。将一席改为「随机角色」后即可单独选择。'
      : !reserved ? '可先选择角色，开局再抽座位。'
      : last!==null ? `仅剩${seatLabel(last)}，已为你保留。` : `开局从未指定角色的 ${free.length} 个座位中随机入座。`;
    const seatOptions = lineup.map(({role},i)=>
      `<option value="${i}" ${i===human?'selected':''}>${seatLabel(i)} · ${roles[role]?.name || '随机'}</option>`).join('');
    const remaining = identities.slice();
    for (const {role} of lineup) if (role!=='随机') remaining.splice(remaining.indexOf(role),1);
    list.innerHTML = `<div class="seat-tools">
      <label>我的座位 <select id="human-seat">
        <option value="random" ${human===null?'selected':''}>随机座位</option>${seatOptions}
      </select></label>
      <button id="reset-seats">重置阵容</button>
      </div>
      ${human===null ? `<div class="seat-row player-pick">
        <strong>我的角色</strong>${pickButton('player',playerGeneral,'我的角色',!free.length)}
        <small>${hint}</small>
      </div>` : ''}
      <div class="seat-grid seat-labels"><span>座位</span><span>身份</span><span>角色 · 点击选择</span></div>
      ${lineup.map(({role},i)=>{
        const options = ['随机','忠','反','内'].map(r=>
          `<option value="${r}" ${r===role?'selected':r!=='随机' && !remaining.includes(r)?'disabled':''}>${roles[r]?.name || '随机'}</option>`).join('');
        return `<div class="seat-grid seat-row ${i===controlled?'my-seat':''}">
          <span>${seatLabel(i)}${controlled===null?'':`<small>${i===controlled?'我':'人机'}</small>`}</span>
          ${i ? `<select data-seat-role="${i}" aria-label="${seatLabel(i)}身份">${options}</select>`
              : `<strong>${badge('主')}船长</strong>`}
          ${pickButton(i,i===last ? playerGeneral : seatGeneral(i),seatLabel(i)+'选择角色',i===last)}
        </div>`;
      }).join('')}
      <small>一号位固定为船长。${human===null && !reserved?'开局时从八席中等概率抽取你的座位。':''}未指定的身份和角色随机分配，角色不重复。</small>`;
    $('human-seat').onchange = e=>{
      human = e.target.value==='random' ? null : Number(e.target.value);
      showSeats();
      $('human-seat').focus({preventScroll:true});
      list.querySelector(human===null ? '.player-pick' : '.my-seat')?.scrollIntoView({block:'nearest'});
    };
    $('reset-seats').onclick = ()=>{ lineup = emptyLineup(); human = null; playerGeneral = '随机'; showSeats(); };
    for (const select of list.querySelectorAll('[data-seat-role]')) select.onchange = ()=>{
      const i = Number(select.dataset.seatRole);
      lineup[i].role = select.value;
      showSeats();
      list.querySelector(`[data-seat-role="${i}"]`).focus({preventScroll:true});
    };
    for (const button of list.querySelectorAll('[data-edit-seat]')) button.onclick = ()=>editSeat(button.dataset.editSeat);
  }

  function editSeat(key) {
    const personal = key==='player';
    const i = personal ? null : Number(key);
    const general = personal ? playerGeneral : seatGeneral(i);
    const role = personal ? '随机' : lineup[i].role;
    const taken = new Set(lineup.flatMap((_,j)=>j===i ? [] : [seatGeneral(j)]));
    if (!personal && human===null) taken.add(playerGeneral);
    const title = personal ? '我的角色 · 随机座位' : seatLabel(i)+' · '+(human===null?'选择角色':i===human?'我的角色':'人机角色');
    modal(title,`<div class="setup seat-picker">
      <div class="roster">
        <div class="pack-bar"><b>${roles[role]?.name || '随机身份'}</b><button data-hero="随机">随机角色</button></div>
        ${packs.map(pack => {
          const heroes = generals.filter(h => h.pack === pack && !taken.has(h.name));
          if (!heroes.length) return '';
          return `<details class="hero-pack" open>
            <summary>${pack}<small>${heroes.length} 名可选</small></summary>
            <div class="hero-picker">${heroes.map(h=>heroChoice(h)).join('')}</div>
          </details>`;
        }).join('')}
      </div>
      <div id="brief"></div>
    </div>
    <div class="launch"><button data-back-seats="${key}">返回阵容</button>
      <button class="primary" data-confirm-seat>确认选择</button></div>`);
    setupPicker(general,role);
    panel.querySelector('[data-back-seats]').onclick = close;
    panel.querySelector('[data-confirm-seat]').onclick = ()=>{
      if (personal) playerGeneral = selectedHero;
      else {
        lineup[i].general = selectedHero;
        if (i===human || selectedHero===playerGeneral || !freeSeats().length) playerGeneral = '随机';
      }
      showSetup(true,key);
    };
  }

  function setupPicker(general,role,onChoose) {
    selectedRole = role;
    const buttons = panel.querySelectorAll('.roster [data-hero]');
    const choose = name=>{
      selectedHero = name;
      onChoose?.(name);
      for (const btn of buttons) btn.setAttribute('aria-pressed',btn.dataset.hero===name);
      previewHero(name);
    };
    choose(general);
    for (const btn of buttons) {
      btn.onclick = ()=>{
        choose(btn.dataset.hero);
        // Expanding the skill sheet can put the selected card below the fold.
        if (btn.closest('.seat-picker')) btn.scrollIntoView({block:'nearest'});
      };
      btn.onpointerenter = e => {
        if (e.pointerType === 'mouse' && btn.dataset.hero !== selectedHero) previewHero(btn.dataset.hero);
      };
      btn.onpointerleave = e => {
        if (e.pointerType === 'mouse' && btn.dataset.hero !== selectedHero) previewHero(selectedHero);
      };
    }
  }

  function writingCaption(c) {
    return me.writtenNames.has(c.name) ? '已记录 · 火伤 1' : '未记录';
  }
  function chooseSkillTarget(name) {
    if (name==='时间' && myTurn() && step.type==='reply') {
      const choices=step.options.filter(c=>c.timeCost).map(c=>cardOption('write',step.options.indexOf(c),c.timeCost,'当'+cardName(c.name)));
      if (choices.length) {
        pendingCard=null;
        return cardDialog('时间','选择一张手牌当' + cardRef(me.lastHandName) + '响应。',choices,
          '<button data-cancel-skill>返回</button>',false,null,false);
      }
    }
    if (name==='文书' && myTurn() && step.type==='reply') {
      const choices=step.options.filter(c=>c.writing).map(c=>cardOption('write',step.options.indexOf(c),c,writingCaption(c)));
      if (choices.length) {
        pendingCard=null;
        return cardDialog('文书','移去两张“书”响应。选择已记录的牌名会受到 1 点火焰伤害。',choices,
          '<button data-cancel-skill>返回</button>',false,null,false);
      }
    }
    const options = myTurn() && step.type === 'play' ? game.skillTargets(me,name) : [];
    if (!options.length) return;
    if (options.length===1 && ['蒙士','收容','慈爱'].includes(name)) return playSoundAndAdvance({skill:name,target:options[0]});
    if (['赎女','爆笑','假死','求药','森森'].includes(name)) {
      modal('是否发动「'+name+'」？',skillText(name)+
        `<div class="decision"><button data-cancel-skill>取消</button><button data-skill="${name}" data-recipient="${me.id}">发动</button></div>`);
      return;
    }
    if ((phaseSkills.includes(name) && options.length===1 && options[0]===me) || ['文书','时间','猫笑','坚城','重现'].includes(name)) return playSoundAndAdvance({skill:name,target:me});
    beginSeats({type:'pick',title:name,skill:name,options});
  }
  function askSkill(action = 'data-begin') {
    const reason = step.reason.replace(/。是否发动？$/,'。');
    modal('是否发动「'+step.title+'」？',`<p>${skillInline(tableText(reason))}</p>
      <div class="decision"><button data-decline>放弃</button><button ${action}>发动</button></div>`,true);
  }
  function showResult() {
    const draw = game.winner==='平局';
    const won = game.winner.includes(me.role);
    const team = {主忠:'船长与忠臣',反:'反贼',内:'内奸'}[game.winner];
    const result = draw ? '摸牌时牌堆和弃牌堆均为空，全员 0 分，保留击杀数。' : team+'获胜';
    modal(draw ? '平局' : won ? '胜利' : '失败',`<p>第 ${game.round} 轮 · ${result}</p>
      <div class="results">${game.players.map(p=>`<div>${badge(p.role)}<span>${tableText(p.name)}${p===me?'（我）':''}<small>${p.alive?'存活':'阵亡'}</small></span><strong>${p.score} 分<small>击杀 ${p.kills}</small></strong></div>`).join('')}</div>
      ${matchSaved?'':'<p class="report-saved">本局战绩无法保存在本机，刷新后将丢失。</p>'}
      <div class="result-links"><button data-home>返回首页</button><button data-replay>对局回放</button><button data-report>对局数据</button></div>
      <button class="primary wide" data-new>再来一局</button>`);
  }
  function cardHeading(reason) {
    const hint = matchMedia('(hover:none)').matches ? '长按明牌查看牌效' : '悬停明牌查看牌效';
    return `<div class="choice-head"><p>${skillInline(tableText(reason))}</p><small>${hint}</small></div>`;
  }
  function showMulti() {
    const choices = step.options.map((c,i) => cardOption('option',i,c,me.gear.includes(c) ? '装备区' : me.fortress.includes(c) ? '坚城' : me.cargo.includes(c) ? '木牛存牌' : ''));
    const decline=step.title==='花魁' ? '不弃牌' : '取消';
    modal(step.title,`${cardHeading(step.reason)}
      <div class="share-cards">${choices.join('')}</div>
      <div class="share-actions">${step.optional ? `<button data-decline>${decline}</button>` : ''}<button data-confirm></button></div>`,true);
    bindMulti(step.options,step.min,step.count);
  }
  // Keep indices across a minimized dialog, including anonymous hand backs.
  function bindMulti(options,min,count) {
    const confirm = panel.querySelector('[data-confirm]');
    const buttons = panel.querySelectorAll('[data-option]');
    const update = () => {
      buttons.forEach((btn,i)=>{
        const order=cardPicks.indexOf(i);
        btn.setAttribute('aria-pressed',order>=0);
        if (step.title==='愚君' && min===0) btn.dataset.order=order+1;
      });
      confirm.disabled = cardPicks.length < min;
      confirm.textContent = `确认（${cardPicks.length} / ${count}）`;
    };
    update();
    buttons.forEach((button,i)=>{
      button.onclick = () => {
        const index = cardPicks.indexOf(i);
        if (index >= 0) cardPicks.splice(index,1);
        else if (cardPicks.length < count) cardPicks.push(i);
        update();
      };
    });
    confirm.onclick = () => { panel.close(); advance(cardPicks.map(i=>options[i])); };
  }
  function equippedCaption(c) {
    if (game.isHidden(c)) return '装备区';
    const owner=game.seats.find(t=>t.gear.includes(c));
    return owner && gearName(owner,c)==='秋水' ? '武器 · 秋水' : slotLabel(cards[c.name].slot);
  }
  function cardOption(action,index,card,caption = '') {
    const ownHand = (action==='pick' || action==='option' || action==='write') && me.hand.includes(card);
    const hidden = !card || (game.isHidden(card,me) && !ownHand);
    const label = !card ? '' : hidden ? '暗牌 '+(index+1) : cardName(card.name)+' '+card.suit+card.rank+(game.hasBud(card) ? ' 芽' : '');
    const holder = !hidden && card.name==='生命归还' && (ownHand || me.cargo.includes(card) || card.freedom || card.timeCost || virtualCopy(card)) ? me : null;
    const art = hidden ? '<span class="back"><span class="filigree"></span>'+icon('crest')+'</span>' : face(card,'',game.hasBud(card),'',holder);
    if (action==='pick' && step.title==='蓝波') {
      const name=game.rumbleResult(me,card);
      return `<div class="rumble-choice">
        <button data-pick="${index}" aria-label="${caption} ${label} · ${name}">${art}${me.gear.includes(card)?'<small>装备区</small>':''}</button>
        <button data-rumble-info="${name}" aria-controls="rumble-preview" aria-expanded="false" aria-label="查看${name}效果">${icon('book')}${name}</button>
      </div>`;
    }
    const body = art+(caption ? '<small>'+caption+'</small>' : '');
    if (!action) return `<div role="img" aria-label="${caption} ${label}">${body}</div>`;
    return `<button data-${action}="${index}" aria-label="${[caption,label].filter(Boolean).join(' ')}">${body}</button>`;
  }
  function rumbleHeading() {
    return `<p>${skillInline(tableText(step.reason))}</p><small>点技能名查看效果，点牌面选牌</small>`;
  }
  function previewRumble(button) {
    hideTip();
    const name=button.dataset.rumbleInfo;
    const open=button.getAttribute('aria-expanded')!=='true';
    for (const btn of panel.querySelectorAll('[data-rumble-info]')) {
      btn.setAttribute('aria-expanded',open && btn===button);
    }
    const label=rumbleRanks[name] ? rumbleRanks[name]+' 点' : '第三次蓝波';
    $('rumble-preview').innerHTML=open
      ? `<p><b>【${name}】${label}</b>　${skillInline(skills[name])}</p>`
      : rumbleHeading();
  }
  function cardDialog(title,reason,choices,skip = '',browse = false,multi = null,lock = !browse) {
    const touch = matchMedia('(hover:none)').matches;
    const columns = Math.min(choices.length,4);
    const confirm = multi ? '<button data-confirm></button>' :
      `<button data-confirm-card disabled ${touch ? '' : 'hidden'}>确认选择</button>`;
    const actions = browse ? '' : `<div class="share-actions">${skip}${confirm}</div>`;
    const heading=title==='蓝波' ? `<div id="rumble-preview" aria-live="polite">${rumbleHeading()}</div>` : cardHeading(reason);
    modal(title,`${heading}
      <div class="choice-grid${browse ? ' discard-grid' : title==='蓝波' ? ' rumble-grid' : ''}" style="--columns:${columns};--wide-columns:${Math.min(choices.length,8)}">${choices.join('')}</div>${actions}`,lock);
    if (multi) return bindMulti(multi,step.name==='瞭望' ? step.count : 1,Math.min(step.count,multi.length));
    if (!browse && pendingCard !== null) {
      markCard(pendingCard);
      panel.querySelector('.choice-grid [aria-pressed=true]').scrollIntoView({block:'nearest'});
    }
  }
  function markCard(index) {
    pendingCard = index;
    const options = panel.querySelectorAll('.choice-grid button:not([data-rumble-info])');
    options.forEach((button,i)=>button.setAttribute('aria-pressed',i===index));
    const confirm = panel.querySelector('[data-confirm-card]');
    confirm.hidden = false;
    confirm.disabled = false;
    confirm.textContent = '确认选择 · '+options[index].getAttribute('aria-label').trim();
  }
  function pickingHarvest() {
    return step?.type==='pick' && game.harvest?.get(step.options[0])===null && myTurn();
  }
  function renderHarvest() {
    const view = $('harvest'), pool = game.harvest;
    const remaining = pool ? [...pool.values()].filter(owner=>!owner).length : 0;
    view.hidden = !remaining || !!seatRequest;
    if (view.hidden) {
      if (pool?.has(previewCard)) hideTip();
      view.replaceChildren();
      return;
    }
    view.style.setProperty('--wide-columns',pool.size);
    const picking = pickingHarvest();
    const slots = Array.from(pool,([card,owner],i)=>{
      const index = picking ? step.options.indexOf(card) : -1;
      const label = !owner ? '' : owner===me ? '我' : seatNumber(owner)+'号位';
      return cardOption(index<0 ? null : 'harvest',index<0 ? i : index,card,label);
    });
    const title = game.quietFor() ? '静 · 暗牌' : pool.title || '五谷丰登';
    const hint = picking ? '轮到你选牌' : step.type==='reply' && step.need==='驳令' ? '等待无懈可击' : '依次选牌';
    view.innerHTML = `<div class="harvest-head"><strong>${title}</strong><span>${hint}</span>
      <small>剩余 ${remaining} / ${pool.size}</small></div>
      <div class="choice-grid" style="--columns:${Math.min(pool.size,4)}">${slots.join('')}</div>`;
    if (picking && pendingCard!==null) view.querySelector(`[data-harvest="${pendingCard}"]`).setAttribute('aria-pressed',true);
  }
  $('harvest').onclick = e=>{
    e.stopPropagation();
    const button = e.target.closest('[data-harvest]');
    if (button && pickingHarvest()) {
      pendingCard = Number(button.dataset.harvest);
      if (!isTap(e)) return accept();
      $('harvest').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b===button));
      $('accept').hidden = false;
      $('accept').disabled = false;
    }
    if (isTap(e)) showTip(inspectFace(e.target));
  };
  function showDiscard() {
    const title = '弃牌堆 · '+game.discard.length+' 张';
    if (!game.discard.length) return modal(title,'<p>暂无弃牌</p>');
    const items = game.discard.slice().reverse().map((c,i)=>{
      const caption = game.isHidden(c) ? '暗牌' : (game.concealed.has(c) ? '暗置 · ' : '')+c.pack;
      return cardOption(null,i,c,caption);
    });
    cardDialog(title,'最近弃置的牌排在前面。',items,'',true);
  }
  function filterWriting(kind) {
    hideTip();
    for (const tab of panel.querySelectorAll('[data-writing-kind]')) {
      tab.setAttribute('aria-pressed',tab.dataset.writingKind===kind);
    }
    for (const button of panel.querySelectorAll('.choice-grid [data-pick]')) {
      button.hidden=cards[step.options[button.dataset.pick].name].kind!==kind;
      button.setAttribute('aria-pressed',false);
    }
    pendingCard=null;
    const confirm=panel.querySelector('[data-confirm-card]');
    confirm.disabled=true;
    confirm.hidden=matchMedia('(hover:hover)').matches;
    confirm.textContent='确认选择';
    $('content').scrollTop=0;
  }
  function showPick() {
    if (step.shadowPool) return shadowGallery(step.shadowPool,step.title,step);
    if (step.title==='影影') {
      return shadowGallery(step.options.map(name=>libraryHeroes.get(name)),'影影 · 选择一名角色',step);
    }
    if (step.optional && step.options.length===1 && step.options[0]==='发动') {
      if (skills[step.title]) return askSkill('data-pick="0"');
      return modal(step.title,`<p>${skillInline(tableText(step.reason))}</p>
        <div class="decision"><button data-decline>放弃</button><button data-pick="0">发动</button></div>`,true);
    }
    if (step.title==='变形') {
      const buttons=step.options.map((name,i)=>`<button data-pick="${i}"><b>${name}</b><span>种族 · ${formTags[name].join('、')}<br>${skillInline(skills[name])}</span></button>`);
      return modal('变形',`<p>${step.reason}</p><div class="choices form-options">${buttons.join('')}
        <button data-decline>${me.form ? '保留当前形态' : '暂不变形'}</button></div>`,true);
    }
    if (step.options[0]?.name && cards[step.options[0].name]) {
      const choices = step.options.map((c,i)=>{
        const owner = game.seats.find(t=>t.delays.includes(c));
        const caption = step.title==='忍术' ? (i ? '替换判定' : '保留原判定') : c.writing ? writingCaption(c) : owner ? tableText(owner.name) : game.seats.some(t=>t.gear.includes(c)) ? equippedCaption(c) : me.hand.includes(c) ? '手牌' : me.cargo.includes(c) ? '木牛存牌' : '';
        return cardOption('pick',i,c,caption);
      });
      cardDialog(step.title,step.reason,choices,step.optional ? '<button class="skip-card" data-pick="-1">放弃</button>' : '');
      if (step.options[0].writing) {
        const kinds=[...new Set(step.options.map(c=>cards[c.name].kind))];
        const kind=cards[step.options[pendingCard ?? 0].name].kind;
        const tabs=kinds.map(k=>`<button data-writing-kind="${k}">${k}</button>`).join('');
        panel.querySelector('.choice-grid').insertAdjacentHTML('beforebegin',`<div class="writing-tabs">${tabs}</div>`);
        const index=pendingCard;
        filterWriting(kind);
        if (index!==null) {
          markCard(index);
          panel.querySelector('.choice-grid [aria-pressed=true]').scrollIntoView({block:'nearest'});
        }
      }
      return;
    }
    const layout = step.title==='指梦' ? ' dream-ranks' : ['大话','隐居'].includes(step.title) && step.options.length===2 ? ' votes' : '';
    const preview=step.title==='夺果' && step.promptCard ? '<div class="review-discards">'+reviewCard(step.promptCard)+'</div>' : '';
    modal(step.title,preview+'<p>'+skillInline(tableText(step.reason))+'</p><div class="choices'+layout+'">'+
      step.labels.map((label,i)=>`<button data-pick="${i}"><span>${skillInline(tableText(label))}</span></button>`).join('')+
      (step.optional ? '<button data-pick="-1">放弃</button>' : '')+'</div>',true);
  }
  function showTake() {
    const { target, name, visible, handCount, action } = step;
    const multi = step.count > 1;
    const backs = Array.from({length:handCount},(_,handIndex)=>({handIndex}));
    const choices = backs.map((_,i)=>cardOption(multi ? 'option' : 'hand-index',i,null,'手牌 '+(i+1)));
    choices.push(...visible.map((c,i)=>cardOption(multi ? 'option' : 'take',multi ? handCount+i : i,c,
      target.gear.includes(c) ? equippedCaption(c) : '判定区')));
    const hint = (handCount ? '手牌按原顺序编号。' : '') + (name==='夺粮' ? '取牌时不公开牌面。' : '');
    const reason = name==='瞭望' ? `选择 ${step.count} 张手牌查看，仅你可见。` : name==='龙爪' ? '可先弃置一张装备牌。无论是否弃置，对方均摸一张牌。' :
      name==='互市' ? '选取一至两张牌，再交还等量的手牌或装备区里的牌。' : `选择要${action}的牌。`;
    cardDialog(cardName(name)+' · '+tableText(target.name),reason+hint,choices,
      step.optional ? '<button class="skip-card" data-take="stop">'+(name==='龙爪' ? '不弃装备' : '不取牌')+'</button>' : '',false,
      multi ? [...backs,...visible] : null);
  }
  function prediction(p) {
    const claim = game.activeDeclaration;
    if (!p.alive || claim?.target!==p || claim.resolution) return '';
    const who = claim.owner===p ? '自己' : p.name;
    return `预言 · ${claim.owner.name}发动【大话】，预测${who}会第一个阵亡。`;
  }
  function declarationInfo(p) {
    const claim = game.declaration;
    if (!claim) return '';
    const {owner,target,believers,doubters,resolution} = claim;
    const result = resolution ? `实际第一个阵亡的是${resolution.dead.name}，${resolution.correct ? '声明应验' : '声明落空'}。` : '';
    const vote = believers.has(p) ? '相信' : doubters.has(p) ? '怀疑' : '';
    const names = group => [...group].map(t=>t.name+(t.alive?'':'（阵亡）')).join('、') || '无';
    const status = !owner.skills.includes('大话') ? '已失去【大话】。' : !owner.alive ? '大话已失效。' : '';
    const statement = prediction(p) || `${owner.name}声明${target===owner ? '自己' : target.name}将第一个阵亡。`;
    return `<section class="skill-copy"><b>大话 · 开局声明${vote ? ' · '+vote : ''}</b>
      <p>${statement}${result}${status}</p>
      ${p===owner ? '<p>相信 · '+names(believers)+'</p><p>怀疑 · '+names(doubters)+'</p>' : ''}
    </section>`;
  }
  function markChoices(p) {
    return `<div class="marks">${['忠','反','内','?'].map(r=>
      `<button data-mark="${p.id}" data-as="${r}" aria-pressed="${marks[p.id]===r}">${badge(r)}${roles[r]?.name || '清除'}</button>`).join('')}</div>`;
  }
  function setMark({mark,as}) {
    const p=game.seats[mark];
    if (!p || revealed(p)) return;
    if (as==='?') delete marks[p.id];
    else marks[p.id]=as;
    // Only refresh this seat. In-progress targets, hand and effects stay intact.
    renderSeat(p);
  }
  function openMark(anchor) {
    const p=game.seats[anchor.closest('[data-seat]').dataset.seat];
    if (revealed(p)) return;
    clearTimeout(timer);
    hideTip();
    const rect=anchor.getBoundingClientRect();
    quickMark.innerHTML=`<div class="mark-heading"><strong id="mark-title">${seatNumber(p)}号位 · 推测身份</strong>
      <button data-details="${p.id}">查看角色</button></div>${markChoices(p)}`;
    quickMark.showModal();
    const w=quickMark.offsetWidth, h=quickMark.offsetHeight;
    const left=Math.min(innerWidth-w-10,Math.max(10,rect.left+rect.width/2-w/2));
    const top=rect.bottom+h+18<=innerHeight ? rect.bottom+8 : rect.top-h-8;
    quickMark.style.left=left+'px';
    quickMark.style.top=Math.max(10,top)+'px';
  }
  quickMark.onclick=e=>{
    const btn=e.target.closest('button');
    if (!btn && e.target!==quickMark) return;
    quickMark.close();
    if (btn?.hasAttribute('data-mark')) setMark(btn.dataset);
    if (btn?.hasAttribute('data-details')) showPlayer(game.seats[btn.dataset.details]);
  };
  quickMark.onclose=()=>schedule();

  function showShadows(holder) {
    if (!holder.shadows?.length) return;
    // 同名影子可以重复取得，按影子逐个展示，优先列出仍可入影的。
    const shadows=holder.shadows.slice().sort((a,b)=>Number(!!a.zombie)-Number(!!b.zombie));
    shadowGallery(shadows,holder.name+' · 影子');
  }

  function shadowGallery(shadows,title,request) {
    const picking=!!request, deploying=!!request?.shadowPool;
    const available=shadows.filter(s=>!s.zombie).length;
    const portraits=shadows.map(s=>{
      const hero=libraryHeroes.get(s.name) || Object.values(derivedHeroes).flat().find(h=>h.name===s.name);
      const status=picking ? s.skills.map(name=>'<span>'+name+'</span>').join('、') || '无个人技能'
        : s.zombie ? '已入影 · '+seatNumber(s.zombie)+'号位' : '可用';
      return `<div>${heroChoice({...hero,name:s.name,skills:s.skills})}<small>${status}</small></div>`;
    });
    modal(title,`
      <div class="shadow-gallery${picking ? ' shadow-offers' : ''}${deploying ? ' shadow-deploy' : ''}">
        <div class="shadow-library">
          ${deploying ? `<div class="shadow-reason">${tableText(request.reason)}</div>` : ''}
          ${picking ? '' : `<div class="shadow-count">可用 ${available}　已入影 ${shadows.length-available}</div>`}
          <div class="hero-picker shadow-list">${portraits.join('')}</div>
          ${picking ? `<div class="shadow-actions">
            ${request.optional ? '<button class="secondary" data-decline>放弃</button>' : ''}
            <button class="primary shadow-confirm" disabled>${deploying ? '请选择影子' : '点选立绘，获得影子'}</button>
          </div>` : ''}
        </div>
        <div class="shadow-skills" aria-live="polite" tabindex="0"></div>
      </div>`,picking);
    const details=panel.querySelector('.shadow-skills');
    const buttons=panel.querySelectorAll('.shadow-list button');
    const confirm=panel.querySelector('.shadow-confirm');
    // 只有点选才能改变待确认的角色，鼠标经过其他立绘仅预览。
    const select=i=>{
      buttons.forEach((button,j)=>button.setAttribute('aria-pressed',String(i===j)));
      if (!picking) return;
      pendingCard=i;
      confirm.dataset.pick=i;
      confirm.textContent=deploying ? '「'+shadows[i].name+'」入影' : '获得「'+shadows[i].name+'」的影子';
      confirm.disabled=false;
    };
    let current;
    const preview=i=>{
      if (current===i) return;
      current=i;
      if (!picking) select(i);
      const s=shadows[i];
      const source=s.owner ? '影切 · '+seatNumber(s.owner)+'号位' : '影影 · 场外';
      // 技能以取得时保存的副本为准，原主此后可能换形态或失去技能。
      details.innerHTML=`<h3>${s.name}</h3><small>${source}</small>${skillSheet(s,true) || '<p>无个人技能</p>'}`;
      details.scrollTop=0;
    };
    buttons.forEach((button,i)=>{
      button.setAttribute('aria-pressed','false');
      button.onpointerenter=e=>{ if (e.pointerType==='mouse') preview(i); };
      button.onfocus=()=>preview(i);
      button.onclick=()=>{
        preview(i);
        if (picking) select(i);
      };
    });
    if (picking && pendingCard!==null) {
      select(pendingCard);
      buttons[pendingCard].scrollIntoView({block:'nearest'});
    }
    preview(picking ? pendingCard ?? 0 : 0);
  }

  function showPlayer(p) {
    const badges=hakiBadges(p);
    const protectors=[...new Set(game.guards.filter(g=>g.target===p && g.owner.alive).map(g=>g.owner))];
    const visits=game.treatments.reduce((sum,t)=>sum+(t.target===p ? t.pending.length : 0),0);
    const keep=p===me ? game.handLimit(p) : 0;
    const allowance=keep===Infinity ? '不限' : '可留 '+keep+' 张';
    const indicators=seatMarks(p,true).map(m=>m.text).join('、');
    const partners=game.living.filter(t=>game.tributeBetween(p,t)).map(t=>tableText(t.name));
    const hidden = !revealed(p);
    const reach = game.roomTarget(me,p) ? '（手术 · 无距离限制且不计入使用次数）' :
      me.lifeReturn ? '（生命归还 · 下一张牌无距离限制）' :
      me.skills.includes('橡胶') ? '（橡胶 · 用牌无距离限制）' :
      game.swimReach(me,p) ? '（游泳 · 用牌无距离限制）' :
      game.mirrorReach(me,p) ? '（镜世 · 用牌无距离限制）' : '';
    const distance = p.alive && me.alive && p!==me ? `<dt>距离</dt><dd>${game.distance(me,p)}${game.claimFixesDistance(me,p)?'（大话）':''}${reach}</dd>` : '';
    modal(p.name+' · '+(p.faction || '无势力')+' · '+p.gender,`
      <div class="profile">
        ${general(p,true)}
        <div class="bio">
          <h3>${hidden ? '身份未明' : seatRole(p).name}</h3>
          <dl>
            ${p.shadow ? `<dt>影子</dt><dd>${p.shadow.name}</dd><dt>攻击指令</dt><dd>${p.master.command?.alive ? seatNumber(p.master.command)+'号位 · '+p.master.command.name : '目标已离场'}</dd>` : ''}
            ${p.shadows?.length ? `<dt>影子</dt><dd><button class="shadow-link" data-shadows="${p.id}" aria-haspopup="dialog">${p.shadows.map(s=>s.name+(s.zombie?'（'+seatNumber(s.zombie)+'号位）':'')).join('、')}${icon('chevron')}</button></dd>` : ''}
            ${p.lostShadow ? `<dt>失影</dt><dd>影子由${p.lostShadow.holder.name}持有</dd>` : ''}
            ${p.alias ? `<dt>别名</dt><dd>${p.alias}</dd>` : ''}
            ${badges ? '<dt class="haki-label">霸气</dt><dd>'+badges+'</dd>' : ''}
            <dt>体力</dt><dd>${Math.max(0,p.hp)} / ${p.max}</dd>
            ${p.initialArmor || p.armor ? '<dt>护甲</dt><dd>'+p.armor+' 点</dd>' : ''}
            <dt>手牌</dt><dd>${p.hand.length} 张</dd>
            ${p.escapeBonus ? `<dt>逃亡</dt><dd>本回合手牌上限 +${p.escapeBonus}${p===me ? ' · '+allowance : ''}</dd>` : ''}
            ${p.dismissBonus ? `<dt>革职</dt><dd>本回合手牌上限 +${p.dismissBonus}${p===me ? ' · '+allowance : ''}</dd>` : ''}
            ${p===me && p.contractPenalty ? `<dt>交易</dt><dd>手牌上限 −${p.contractPenalty} · ${allowance}</dd>` : ''}
            ${p===me && p.skills.includes('橡胶') ? `<dt>橡胶</dt><dd>${p.hand.filter(c=>c.name==='攻').length} 张普通【杀】 · ${allowance}</dd>` : ''}
            ${p===me && p.skills.includes('光合') ? `<dt>光合</dt><dd>${p.hand.filter(c=>game.hasBud(c)).length} 张有“芽” · ${allowance}</dd>` : ''}
            ${p.cargo.length && !game.isHidden(p.gear.find(c=>c.name==='木牛流马')) ? '<dt>木牛存牌</dt><dd>'+p.cargo.length+' 张</dd>' : ''}
            <dt>攻击范围</dt><dd>${range(p)}</dd>
            ${distance}
          </dl>
        </div>
      </div>
      ${indicators ? '<p class="current-marks"><b>当前标记</b>　'+indicators+'</p>' : ''}
      ${p.gold.length ? `<h3>存金 · ${p.gold.length} 张${p.goldUsed ? ' · 本回合已用' : ''}</h3>
        <div class="review-discards" aria-label="存金">${pileReview(p,'gold')}</div>` : ''}
      ${p.fortress.length ? `<h3>坚城 · ${p.fortress.length} / ${game.fortressLimit(p)}</h3>
        <div class="review-discards" aria-label="坚城存牌">${pileReview(p,'fortress')}</div>` : ''}
      ${p.medicine.length ? `<h3>求药${p.used.has('护主') || game.isHidden(p.medicine[0]) ? '' : ' · 护主可摸 '+game.protectionDraw(p)+' 张'}</h3>
        <div class="review-discards" aria-label="求药存牌">${pileReview(p,'medicine')}</div>` : ''}
      ${p.souls.length ? `<h3>魂 × ${p.souls.length}</h3>
        <div class="review-discards" aria-label="魂标记">${pileReview(p,'souls')}</div>` : ''}
      ${p.books.length ? `<h3>书 × ${p.books.length} · 按放入顺序消耗</h3>
        <div class="review-discards" aria-label="书标记">${pileReview(p,'books')}</div>` : ''}
      ${p.writtenNames.size ? `<h3>文书记录</h3><p>${[...p.writtenNames].map(name=>p.hiddenWriting?.has(name) ? '暗牌' : cardName(name)).join('、')}</p>` : ''}
      ${p.cooking.length ? `<h3>烹 × ${p.cooking.length} · 最新放置的在左侧</h3>
        <div class="review-discards" aria-label="烹标记">${pileReview(p,'cooking')}</div>` : ''}
      ${heroTags(p)}
      ${p.faceDown ? '<p><b>背面朝上</b> · 若轮到该角色时仍为背面，翻回正面并跳过该回合。</p>' : ''}
      ${declarationInfo(p)}
      ${gearPanel(p)}
      ${p.darkWaterSkills ? '<p>暗水 · 所有角色技能失效，直到本回合结束。</p>' : ''}
      ${p.dodgeConversion ? '<p>'+skillInline('自陨 · 所有【桃】和【酒】均视为【闪】，包括木牛流马存牌。')+'</p>' : ''}
      ${game.hasSilence(p) ? '<p>静 · 出牌阶段只能指定带「静」的角色。暗置的牌仅同组可见，装备和弃牌也保留暗置。</p>' : ''}
      ${game.negative===p ? '<p>消极 · 此出牌阶段无法使用或打出手牌。</p>' : ''}
      ${p.ghostIndex!=null ? '<p>炸弹 · 本回合暂时失去【幽灵】。</p>' : ''}
      ${partners.length ? '<p>供金 · 本回合不能与'+partners.join('、')+'互相用牌、赠予或通过【信鸽】送牌。</p>' : ''}
      ${protectors.length ? '<p>藏孤 · 只有该角色本人'+(protectors.length===1 ? '和'+protectors[0].name : '')+'使用的牌能以该角色为目标。</p>' : ''}
      ${visits ? '<p>寻医 · 还剩 '+visits+' 次。</p>' : ''}
      ${skillSheet(p)}
      ${hidden ? `<h3>推测身份</h3>${markChoices(p)}`
      : `<p>${seatRole(p).goal}</p>`}
      ${p===game.active && !game.winner ? '<p>本回合已攻击 '+game.attacks+' / '+(limit(p) === Infinity ? '不限' : limit(p))+' 次</p>' : ''}
      ${game.openDoor===p ? '<p>门门 · 本回合使用手牌无距离限制。</p>' : ''}
      ${game.hasWine(p) ? '<p>'+skillInline('【酒】令本回合下一张【杀】伤害 +'+game.wineBonus(p))+'</p>' : ''}
      ${p.inspired ? '<p>鼓舞 · 本回合下一次造成的伤害 +'+p.inspired+'</p>' : ''}
      <h3>判定区${p.delays.length>1?' · 按判定顺序':''}</h3>
      ${p.skills.includes('念力') ? '<p>念力 · 无判定区</p>' : judgmentOrder(p).map(c => game.isHidden(c) ? '<p>暗牌</p>' : `<p data-inspect="${virtualCopy(c) || c.timeCost || c.delayCost ? c.name : c.id}" data-virtual="${c.delaySkill ? c.delaySkill : c.timeCost ? '时间' : virtualCopy(c) ? c.pack : ''}"><b>${game.concealed.has(c) ? '暗置 · ' : ''}${cardName(c.name)}　${c.suit}${c.rank}${game.hasBud(c) ? ' · 芽' : ''}</b>　${cards[c.name].text}</p>`).join('') || '<p>暂无牌</p>'}
    `);
  }
  function cardPrints(prints) {
    return `<div class="prints">${prints.map(c =>
      `<span class="print${red(c) ? ' red' : ''}" data-inspect="${c.id}">${c.suit}${c.rank}${c.gift ? '<i>赠</i>' : ''}</span>`).join('')}</div>`;
  }

  function catalog(pack = '',backToRules) {
    // 首页可查所有印刷牌，桌上只列出本局实际加入的牌包。
    const catalogCards = gameBoard.hidden ? allCards : game.deck;
    const byPack = key => catalogCards.filter(c => !key || c.pack === key);
    const subset = byPack(pack);
    const tabs = ['', ...new Set(catalogCards.map(c=>c.pack))].map(key =>
      `<button data-pack="${key}" aria-pressed="${pack === key}">${key || '全部'} ${byPack(key).length}</button>`).join('');
    const rows = Object.keys(cards).map(name => {
      const prints = subset.filter(c => c.name === name);
      if (!prints.length) return '';
      const first = prints[0];
      return `<article class="entry">
        <div class="sample" aria-hidden="true">${face(first,'',false)}</div>
        <div><b class="entry-name">${cardName(first.name)}</b><small>${slotLabel(cards[name].slot) || cards[name].kind} × ${prints.length}</small>
        <p class="entry-effect">${cards[name].modifiedText ? '<b>普通版</b>　'+cardEffect(name)+'<br><b>修改版（拥有【归还】时）</b>　'+cards[name].modifiedText : cardEffect(name)}</p>
        ${cardPrints(prints)}</div></article>`;
    }).join('');
    const title = gameBoard.hidden ? '牌库 · 基础 '+deck.length+' 张 · 专属 '+(allCards.length-deck.length)+' 张'
      : '本局牌库 · 共 '+catalogCards.length+' 张';
    modal(title,`
      <div class="library-head">
        ${backToRules ? '<button id="back-rules">‹ 返回规则</button>' : ''}
        <div class="packs">${tabs}</div>
        <input id="filter" type="search" placeholder="搜索牌名或牌效，如桃园、回复" aria-label="搜索牌名或牌效">
      </div>
      <div class="entries">${rows}</div>
      <p id="empty-search" hidden>没有匹配的牌，请换个关键词或牌包。</p>`);
    if (backToRules) $('back-rules').onclick=backToRules;
    for (const button of panel.querySelectorAll('[data-pack]')) {
      button.onclick=()=>catalog(button.dataset.pack,backToRules);
    }
    const entries = [...panel.querySelectorAll('.entry')].map(row => ({
      row,
      name: row.querySelector('.entry-name').textContent,
      effect: row.querySelector('.entry-effect').textContent
    }));
    $('filter').oninput = () => {
      const query = $('filter').value.trim();
      for (const {row,name,effect} of entries) row.hidden = !name.includes(query) && !effect.includes(query);
      $('empty-search').hidden = entries.some(({row}) => !row.hidden);
    };
  }
  function showRules(chapter=0, query='', scroll=0) {
    const topic = (title,...lines) => `<article><h3>${title}</h3>${lines.map(line=>`<p>${skillInline(line)}</p>`).join('')}</article>`;
    const chapters = [
      ['身份胜负', `
        <article><h3>身份与胜利条件</h3>
          <p>你与 7 名人机同桌。船长开局亮明身份，其他角色阵亡时公开身份。</p>
          ${Object.entries(roles).map(([r,def])=>`<div class="goal">
            <span>${badge(r)}<b>${def.name}</b>${identities.filter(x=>x===r).length} 人</span><span>${def.goal}</span>
          </div>`).join('')}
        </article>
        ${topic('选择角色与入座',
          '<b>常规模式</b>　先随机分配身份，再从四名候选角色中选一名。卡下的梯度对应你本局的身份。',
          '<b>自定义模式</b>　一号位固定为船长。可逐席指定身份与角色。想带着喜欢的角色随机入座，先选「我的角色」，系统会从尚未指定角色的座位中抽取一席。')}
        ${topic('击杀奖惩与平局',
          '击败反贼摸 3 张牌。船长击败忠臣，须弃掉全部手牌和装备。',
          '小紫或狂死郎的【伪装】生效时，阵亡亮明内奸，击杀者改为弃置 3 张牌。胜负、计分和胜率仍按真实身份结算。',
          '需要摸牌时，牌堆和弃牌堆都已空才判平局。刚好摸完最后一张仍能继续游戏。')}
      `],
      ['回合流程', `
        ${topic('起手与顺序',
          '每人起手 4 张牌。角色牌上的 3/4 表示初始体力 3、上限 4。船长的初始体力和上限各加 1。船长先行动，之后按逆时针顺序轮流行动。')}
        <article><h3>一个回合的六个阶段</h3>
          <ol class="rule-phases">
            <li><b>准备</b>按提示处理回合开始时的技能。</li>
            <li><b>判定</b>从左到右结算角色牌下方的延时锦囊。</li>
            <li><b>摸牌</b>通常从牌堆顶摸 2 张牌。</li>
            <li><b>出牌</b>使用手牌或发动技能。每个出牌阶段通常限用一张【杀】。</li>
            <li><b>弃牌</b>出牌阶段结束后，按提示弃至手牌上限。若仍在出牌阶段，即使无牌可出也要点「结束回合」。托管时由电脑完成。</li>
            <li><b>结束</b>结算结束阶段的技能与回合结束时的效果。</li>
          </ol>
        </article>
        ${topic('手牌上限',
          '通常等于当前体力。【震慑】固定为 3，【脚力】令本回合上限 +3。【怪物】先失去 1 点体力，若濒死先求救，存活后按上限 0 弃牌。')}
        ${topic('革职与广播',
          '若其他角色用牌只指定拥有【革职】的角色为目标，牌照常结算，然后结束使用者当前的出牌阶段，仍正常进行弃牌阶段。回合外使用牌不会结束其他角色的出牌阶段。',
          '使用者获得“广播”标记和技能【广播】，摸 X 张牌，本回合手牌上限 +X。X 为场上存活的“政”势力角色数 + 1。其他存活角色都有“广播”标记时，【革职】的拥有者失去【契约】和【革职】。',
          '拥有【广播】的角色用牌指定唯一目标时，若目标没有“广播”标记，其摸 1 张牌，再从牌堆或弃牌堆获得 1 张【毒】，然后获得“广播”标记。仅有标记不会获得技能【广播】。')}
      `],
      ['出牌响应', `
        ${topic('选牌与目标',
          '点手牌，选择高亮目标，再点「出牌」。再次点已选的牌或目标可取消。需要响应时，选亮起的牌点「使用」或「打出」，也可点「放弃」。',
          '【借刀杀人】先选武器对你可见的角色，再选其攻击范围内的目标。重选第一人会清空第二人。借刀或【青龙偃月刀】追击时，若有多选目标的效果，可在原目标之外追加目标。')}
        ${topic('杀、闪与酒',
          '技能中的【杀】包括普通【杀】、火【杀】、雷【杀】和刺【杀】。属性【杀】指火【杀】和雷【杀】。',
          '抵消【杀】要使用【闪】，响应【万箭齐发】要打出【闪】。只有前者会触发「使用牌时」的技能。未被抵消的【杀】通常造成 1 点伤害。普通【杀】和刺【杀】通常造成非属性伤害。闪避刺【杀】后若还有手牌，须再弃一张手牌，否则仍会被命中。',
          '每个出牌阶段通常可主动使用一次【酒】。额外出牌阶段可以再喝，累积的加伤用于本回合下一张【杀】。濒死时用【酒】自救只回复体力。')}
        ${topic('用牌次数与顺序',
          '<b>不计入使用次数</b>　须有剩余次数，使用后保留次数。小紫和户子通常先用♣【杀】，再用其他花色的【杀】。',
          '<b>无次数限制</b>　次数用完仍能使用，用后照常计次。贝波和佩德洛可以先正常出杀，再分别发动【求药】和【自陨】。',
          '<b>两者兼有</b>　【月神】在出牌阶段开始时发动，其中的【杀】不占次数，也不受剩余次数限制。')}
        ${topic('濒死与救援',
          '体力降至 0 或以下时进入濒死。结算濒死技能后，若仍濒死，依次求救。可用【桃】救人，回复到至少 1 点体力才脱离濒死。例如体力为 −1 时还需回复 2 点。',
          '【契约】在求救前回满体力，包括因【闪电】或体力流失而濒死。若伤害来源带有「霸」徽章，则照常求救。直接死亡不触发【契约】。')}
        ${topic('复活',
          '复原角色牌，恢复所有体力并摸 3 张牌。保留原有手牌和装备，不计阵亡或击杀。',
          '濒死时先求救。若求救失败或角色直接死亡，先在死亡前询问【永生】。若未获救，死亡时才发动【黄泉】，先增加 1 点体力上限，再复活并获得【出窍】。')}
        ${topic('多目标锦囊与无懈可击',
          '多目标锦囊逐人结算。【无懈可击】只抵消锦囊对当前目标的效果，也可抵消上一张【无懈可击】。',
          '「本次放弃」只跳过本次询问。「跳过其他人」不消耗手牌，跳过这张锦囊对其他人的无懈和反无懈询问。轮到你时仍会询问。')}
      `],
      ['判定状态', `
        <article><h3>判定区 · 后放先判</h3>
          <p>判定区放置尚未结算的延时锦囊，同名牌最多一张。角色牌下方的标记从左到右依次结算，最左边的牌先判。看不到牌面的暗牌标为「暗」。</p>
          <p>需要判定时，从牌堆顶翻开一张牌作为判定牌，按其颜色、花色或点数决定结果。【闪电】若绕回原角色，等其下个判定阶段再判。</p>
          ${['落雷','断粮','围城'].map((key,i)=>`<div class="rule-delay"><span>${['雷','兵','乐'][i]}</span>
            <div><b>${cardName(key)}</b>　${cards[key].text}</div></div>`).join('')}
        </article>
        ${topic('控制效果',
          '翻面、判定区有【乐不思蜀】或【兵粮寸断】、横置、进入催眠状态、被封锁技影响，均属于控制效果。单独休整或判定区只有【闪电】不算控制。',
          '卡文迪许回合开始时若受控制，先复原并切换为白马，本回合正常行动。白马自然翻回正面时切回卡文迪许，仍跳过该回合。')}
        ${topic('复原角色牌',
          '弃置判定区里的所有牌，将背面朝上的角色牌翻回正面，并解除横置。复原不能结束休整。',
          '例如，一名角色正面朝上、未横置，判定区有一张【闪电】。泰格对其发动【解放】，直接弃置【闪电】，无需判定，也不传给下家。该角色算成功复原，泰格摸 1 张牌。')}
        ${topic('翻面',
          '翻面使角色牌从正面翻到背面，或从背面翻回正面。翻面不会中断当前回合。',
          '下次轮到该角色时，若仍背面朝上，就翻回正面并跳过该回合。单独翻回正面会保留判定区的牌和横置状态。')}
        ${topic('横置与连环',
          '横置的角色处于连环状态，角色牌上显示交叉铁链。【铁索连环】可切换一至两名角色的连环状态，也可不选目标，重铸换一张牌。',
          '横置角色受到属性伤害时解除横置，伤害传导给其他横置角色。火焰伤害、雷电伤害和【黑枪】转化的伤害都能传导，普通伤害和体力流失不会传导。')}
        ${topic('护甲与体力流失',
          '每点护甲能抵消 1 点伤害造成的体力扣减。即使全部抵消，仍算受到伤害，属性伤害仍能传导。直接失去体力时不消耗护甲，也不触发受伤效果。')}
        ${topic('影与灌体',
          '噩梦路飞初始有1点护甲和1枚“影”。任何角色弃置手牌时，每张给他2枚“影”，包括他自己弃置的手牌。其他角色阵亡后，再按其体力上限获得“影”。体力上限等于“影”数除以10向上取整，船长额外加1。',
          '【念力】令他没有判定区。首次达到或超过100枚“影”时，【灌体】令他回满体力，失去【念力】，获得【暴风】【剑师】【暴走】。“影”无上限，耗尽时直接死亡。',
          '【暴走】按使用或打出的手牌点数扣除“影”。【剑师】消耗10枚“影”，使用判定牌不再扣“影”。【暴风】提供一个完整的额外回合，仅在这个额外回合里至少保留1枚“影”。')}
        ${topic('雨与暴雨',
          '哗哗使用任意一种【杀】指定其他角色时，均可发动【天洪】判定。带“雨”的角色受到雷电伤害后，【暴雨】从其座位沿两侧扩展，遇到没有“雨”的存活角色就停下。首尾相连，每人只算一次。',
          '受雷击者只受到原本的雷电伤害，其他相连的带“雨”角色各失去 1 点体力。随后，受雷击者和这些角色各移除一枚“雨”。【梦魇】只转化哗哗造成的非属性伤害。每回合首次有角色实际失去体力后，哗哗摸一张牌。同一回合内多人失去体力也只摸一张。')}
        ${topic('休整',
          '【灵魂】【托志】可令角色进入休整。进入休整时先复原角色牌，弃置判定区里的所有牌、翻回正面并解除横置。',
          '在你的下个回合开始前，你无法使用或打出手牌，也不会成为其他角色使用的手牌或技能的目标。',
          '休整期间，你仍算存活，保留装备，照常计算距离。你不受任何伤害，包括连环伤害。',
          '其他角色也无法用其他区域的牌（包括【木牛流马】的存牌）指定你为目标，或将【木牛流马】转交给你。',
          '下次轮到你时，先结束休整并结算相应技能。若此时角色牌仍背面朝上，再翻回正面并跳过该回合。')}
      `],
      ['距离装备', `
        ${topic('距离与攻击范围',
          '沿两个方向数存活座位，取较短的距离。相邻为 1，中间隔一名存活角色为 2。基础攻击范围为 1。',
          '武器改变攻击范围，船只改变距离。距离为 2 时，范围为 2 的武器能让【杀】够到目标，但【兵粮寸断】仍要求距离为 1。')}
        ${topic('五个装备栏',
          '武器、防具、进攻船、防御船、宝具通常各限一件。进攻船使你到别人的距离 −1，防御船使别人到你的距离 +1。两艘船可以同时生效。',
          '通常只替换同栏装备。【七星宝刀】还会清空其余装备和判定区。点角色可查各栏牌效。')}
        ${topic('防具何时生效？',
          '可以指定装备防具的角色。先处理指定目标时的技能，再结算防具效果。选人时只提示可见防具，暗置防具在结算时仍会生效。',
          '【仁王盾】挡黑色的【杀】，包括黑色刺【杀】。【藤甲】挡普通【杀】、【南蛮入侵】和【万箭齐发】，挡不住刺【杀】。【黑枪】和【电气】只改变普通【杀】的伤害属性，仍会被【藤甲】挡住。【青釭剑】忽略防具。装备【朱雀羽扇】后可先点「转火杀」再选人。')}
        ${topic('头目与多把武器',
          '【头目】只允许武器叠加。各武器范围减 1 后取最大值，最低为 0，空手时为 1。【坦克】再按每张【坚城】存牌增加 1 点攻击范围。',
          '失去【头目】时，只保留装备区中的第一把武器，弃置其余武器。【头目】暂时失效时不弃置。')}
      `],
      ['技能标签', `
        ${topic('势力、身份与标签',
          '军、贼、民、革、政、幻是角色势力，胜负由本局身份决定。点角色牌查看当前标签，图鉴展示初始标签。',
          '技能写“标签含”时按关键词判断。斯库亚德的“白胡子海贼团旗下”符合【父爱】，“原天龙人奴隶”符合【除烙】。')}
        ${topic('角色能力',
          '<span class="ability-key">'+[...Object.keys(abilityIcons),'射/特'].map(abilitySeal).join('')+'</span>',
          '角色牌顶部，势力与体力之间的圆章内写着能力字。双能力共用一枚双色圆章。例如，巴伦大男爵&莉莉康乃馨的圆章一半是“射”，一半是“特”，两类能力的效果都适用。',
          '“特”是能力类别，“能力者”是角色标签。结算时按技能写明的条件判断。')}
        ${topic('无性别',
          '图鉴中用斜线圆环表示无性别。无性别角色不参与性别判定，不视为男性或女性，与任何角色都不构成同性或异性。',
          '例如，无性别角色使用【杀】或成为【杀】的目标时，均不触发【雌雄双股剑】。')}
        ${topic('人妖',
          '性别为“人妖”的角色不计入男性或女性人数。伊万科夫的【激素】【桃色】【试炼】照常结算。“人妖”免疫其他与性别有关的效果，也无法触发这些效果。',
          '伊万科夫每次改变自己的性别时，因【人妖】摸一张牌。开局确定初始性别、保持原性别或改变其他角色的性别都不触发这次摸牌。')}
        ${topic('试炼与“炼”标记',
          '【试炼】只对技能持有者以外的男性生效。若其“炼”标记数等于场上存活的女性角色数，该角色获得【月步】和“见闻色”“武装色”标签，并免疫性别转化。两数同为 0 时也满足条件。伊万科夫选择“女”时计入女性人数。',
          '条件不再满足时，撤回【试炼】提供的技能、标签和免疫效果。角色原有的技能和标签保留。再次满足条件时，重新获得这些效果。')}
        ${topic('技能何时发动',
          '<b>领袖技、船长技</b>　只有本局船长能发动。出牌阶段可点发光的技能，再按提示选择目标。',
          '<b>限定技</b>　每个限定技通常每局只能发动一次。偎取的【筹款】可以恢复一个已用限定技的一次使用机会。',
          '<b>锁定技</b>　系统自动处理触发条件，写有“可以”的部分仍由你选择。',
          '封锁技　限制其他角色使用牌、打出牌、选择目标或响应的技能。是否自动发动、是否仅船长可用，仍按技能的其他标注和原文判断。',
          '技能时机中的“出牌阶段”默认指自己的出牌阶段。“出牌阶段限一次”在每个出牌阶段各有一次机会，额外出牌阶段也能再用。“每回合限一次”在同一回合内不重置。')}
        ${topic('哪些牌可以选',
          '“手牌”只指手牌区。“一名角色的牌”包括手牌和装备。“一名角色区域内的牌”还包括判定区的牌。',
          '【木牛流马】【坚城】【存金】中的存牌不计入手牌数，不能代替要求弃置的手牌。【丈八蛇矛】可用手牌或木牛存牌凑足两张。')}
        ${topic('对局中会变化的标签',
          '乔巴未变形时按动物结算，【人兽】兼有人类和动物标签。萨博首次通过【夺果】选项①获得【火拳】后才有“能力者”标签。')}
      `],
      ['牌库赠予', `
        ${topic('基础牌库 · 共 '+deck.length+' 张',
          '标准 108 张（含 4 张 EX）、军争 53 张（含【木牛流马】）、用间 52 张。点牌堆可按牌包筛选，用牌名或牌效搜索，查看花色和点数。点弃牌堆可查看弃牌。')}
        ${topic('专属牌 · 生命归还',
          '偎取参战时，发完起手牌后发动【归还】，将 6 张【生命归还】洗入牌堆，本局共 '+allCards.length+' 张牌。',
          '普通版　'+cards.生命归还.text,
          '修改版（拥有【归还】时）　'+cards.生命归还.modifiedText,
          '效果保留至你使用下一张牌，跨回合仍有效。')}
        ${topic('牌堆耗尽后，桃还能救人吗？',
          '首次取走牌堆最后一张牌时，所有实体【桃】立即改作普通【杀】或【闪】，不能再回血或救人。轮次旁会显示「桃→杀/闪」。继续摸牌时会洗回弃牌，【桃】的原效果本局不再恢复。',
          '【鼓舞】和【服毒】转化的【桃】仍可回血。发动【自陨】后，手牌和存牌中的【桃】仍只能当【闪】。')}
        ${topic('赠予与信鸽',
          '选带「赠」的手牌，点「赠予」，选人并确认。装备直接进入对方装备区。',
          '装备【信鸽】后，选一张手牌，点「信鸽」再选人确认。每个出牌阶段可暗送一次，无需「赠」标记。')}
        ${topic('毒与转交',
          '起手或摸到【毒】时，可点亮起的角色再点「转交」，也可「保留」。立即转交不失去体力。公开移出手牌中的【毒】时（含从手牌拼出），每张失去 1 点体力。【引蜂衣】每次额外加 1 点，同时移出两张共失去 3 点。',
          '用【信鸽】暗送、因【趁火打劫】交出、在【寂静】下暗中赠予或弃置【毒】，均不失去体力。希鲁鲁克出牌阶段可对自己使用【毒】发动【服毒】，视为对一名角色使用【桃】。公开使用手牌中的【毒】先失去体力，使用存牌中的【毒】不扣体力。',
          '【牛鬼】令你免疫【毒】的负面效果。出牌阶段，选手牌中的【毒】点「重铸」，将其置入弃牌堆并摸 1 张牌。你于弃牌阶段外因弃置而失去的牌均视为【毒】（死亡后失效）。',
          '【恶梦】移除目标的“广播”标记和技能【广播】。【恶梦】与【广播】令目标从牌堆或弃牌堆获得的【毒】不能立即转交。')}
        ${topic('木牛流马与存牌',
          '装备后选手牌，点「木牛流马」暗存，再决定是否将宝具连同存牌移给宝具栏为空且未休整的其他角色。存牌可使用或打出。失去宝具后重置存牌次数。若宝具未转移至其他角色的装备区，弃置所有存牌，其中的【毒】不会令你失去体力。')}
      `],
      ['操作设置', `
        ${topic('查看牌效与角色',
          '电脑悬停，手机长按明牌可查牌效，松手不会选牌。手机轻点手牌会同时选中并显示牌效。选牌弹窗中点牌预览，点「确认选择」提交。',
          '点角色立绘查看技能、标签和状态。「见」「武」「霸」分别代表见闻色、武装色和霸王色霸气。带「霸」的角色不会因【霸王】翻面。点「？」或已标记的身份可修改、清除推测，仅自己可见。技能选人时，点「？」再选「查看角色」可查详情。')}
        ${topic('取牌与暗牌',
          '他人手牌按原顺序显示牌背，点第几张就选第几张。装备和判定牌通常公开，【寂静】等技能暗置的牌按技能规则显示。')}
        ${topic('托管、暂停与回放',
          '右下角可切换 '+speeds.map(n=>n+'×').join('、')+' 倍速。开启托管后，电脑会代你出牌、响应、弃牌并结束回合。电脑会根据局势决定是否发动技能，并代你选牌和选目标。托管会持续到你点「取消托管」或对局结束。',
          '点弹窗外空白处暂收操作提示，点「继续」恢复。打开记录、回放或规则会暂停对局。回放可逐步查看，也可点记录或拖动进度条跳转。刷新或新开一局会清空当前对局和回放。')}
        <article><h3>自备牌图</h3>
          <p>用牌名命名图片，如「顺手牵羊.png」。可多选 PNG、JPG、WebP，仅在本页生效，刷新后清空。</p>
          <input hidden id="art-files" type="file" accept="image/png,image/jpeg,image/webp" multiple>
          <div class="art-actions">
            <button class="secondary wide" data-art>导入牌图</button>
            <button class="secondary wide" id="art-clear" ${art.size ? '' : 'disabled'}>清空牌图</button>
          </div>
          <p id="art-status" role="status">已配置 ${art.size} 种牌图。</p>
        </article>
        ${reportSettings()}
      `]
    ];
    modal('八人身份场 · 规则',`
      <div class="rulebook">
        <div class="rule-tools">
          <input type="search" id="rule-search" aria-label="搜索全部规则" placeholder="搜索规则，如濒死">
          <button data-catalog>${icon('cards')}查看全部牌效</button>
        </div>
        <div class="rule-index" role="group" aria-label="规则目录">
          ${chapters.map(([label],i)=>`<button aria-controls="rule-pages"><span aria-hidden="true">${'一二三四五六七八'[i]}</span>${label}</button>`).join('')}
        </div>
        <div id="rule-pages" tabindex="0" role="region" aria-label="规则正文">
          <div id="rule-result" role="status"></div>
          ${chapters.map(([label,body])=>`<section aria-label="${label}">${body}</section>`).join('')}
        </div>
      </div>`);
    const search=$('rule-search'), pages=$('rule-pages');
    const buttons=panel.querySelectorAll('.rule-index button');
    const sections=pages.querySelectorAll(':scope > section');
    function filterRules() {
      const term=search.value.trim().toLowerCase();
      let matches=0;
      sections.forEach((section,i)=>{
        const active=!term && chapter===i;
        buttons[i].setAttribute('aria-pressed',active);
        const whole=term && chapters[i][0].includes(term);
        let visible=false;
        for (const item of section.children) {
          item.hidden=!!term && !whole && !item.textContent.toLowerCase().includes(term);
          if (!item.hidden) { visible=true; matches++; }
        }
        section.hidden=term ? !visible : !active;
      });
      $('rule-result').textContent=!term ? '' : matches ? '找到 '+matches+' 条相关规则' : '没有找到相关规则。查找单张牌请点「查看全部牌效」。';
      pages.scrollTop=0;
    }
    buttons.forEach((button,i)=>button.onclick=()=>{
      chapter=i;
      search.value='';
      filterRules();
    });
    search.oninput=filterRules;
    search.value=query;
    filterRules();
    pages.scrollTop=scroll;
    panel.querySelector('[data-catalog]').onclick=()=>{
      const top=pages.scrollTop;
      catalog('',()=>showRules(chapter,search.value,top));
    };
  }
  function printedCard(id,poisoned) {
    return poisoned ? {...allCards[id],name:'毒',label:'毒'} : allCards[id];
  }
  function replayCard(id,{timeName,delaySkill,poisoned} = {}) {
    const printed = printedCard(id,poisoned);
    const c = delaySkill ? {...printed,name:'围城',gift:false,delaySkill,delayCost:printed} : timeName ? {...printed,name:timeName,gift:false,timeCost:printed} : printed;
    return reviewCard(c,false);
  }
  function reviewCard(c,bud = c && game.hasBud(c)) {
    if (!c) return `<span class="back" role="img" aria-label="暗牌">${icon('crest')}</span>`;
    return `<button class="review-card" aria-label="查看${cardName(c.name)} ${c.suit}${c.rank}${bud ? ' 芽' : ''}牌效">${face(c,'',bud)}</button>`;
  }
  function showReplay() {
    const entries = game.log, last = entries.length-1;
    const rows = entries.map((e,i)=>`<button data-step="${i}">
      <small>${i+1}</small><span>${tableText(e.text)}</span>
    </button>`).reverse();
    modal('对局回放',`<section class="replay">
      <div id="review-focus" aria-live="polite"></div>
      <div class="transport">
        <input id="seek" type="range" min="0" max="${last}" value="${last}" aria-label="回放进度">
        <button id="previous">上一步</button><button id="next">下一步</button>
        <button id="latest">最新</button><button id="resume">${game.winner ? '返回结算' : '回到对局'}</button>
      </div>
      <div id="timeline" aria-label="本局操作，最新在前">${rows.join('')}</div>
    </section>`);
    const timeline = $('timeline'), seek = $('seek');
    let current;
    function jump(index) {
      hideTip();
      const i = Math.max(0,Math.min(last,index)), entry = entries[i];
      const discarded = entry.discardIds;
      current?.removeAttribute('aria-current');
      current = timeline.children[last-i];
      current.setAttribute('aria-current','step');
      seek.value = i;
      $('previous').disabled = i===0;
      $('next').disabled = $('latest').disabled = i===last;
      $('review-focus').innerHTML = `
        ${entry.cardId!==undefined ? replayCard(entry.cardId,entry) : ''}
        <div><div class="review-meta"><b>第 ${entry.round} 轮 · ${entry.phase}</b><span>${i+1} / ${entries.length}</span></div>
        <small>${tableText(entry.turn)} 的回合</small>
        <p>${tableText(entry.summary || entry.text)}</p>
        ${discarded ? `<div class="review-discards" aria-label="本次弃牌">${discarded.map(id=>replayCard(id,{poisoned:entry.poisonedIds?.includes(id)})).join('')}</div>` : ''}
        ${entry.health ? '<strong>体力 '+entry.health+'</strong>' : ''}</div>`;
      current.scrollIntoView({block:'nearest'});
    }
    seek.oninput = () => jump(seek.valueAsNumber);
    $('previous').onclick = () => jump(seek.valueAsNumber-1);
    $('next').onclick = () => jump(seek.valueAsNumber+1);
    $('latest').onclick = () => jump(last);
    $('resume').onclick = () => game.winner ? showResult() : close();
    timeline.onclick = e => {
      const row = e.target.closest('[data-step]');
      if (row) jump(Number(row.dataset.step));
    };
    jump(last);
    seek.focus({preventScroll:true});
  }
  function showLog() {
    let last;
    modal('对局记录',game.log.map(e=>{
      const title = e.round !== last ? '<h3>第 '+e.round+' 轮</h3>' : '';
      last = e.round;
      return title + '<p class="line">'+tableText(e.text)+'</p>';
    }).join(''));
    $('content').scrollTop = $('content').scrollHeight;
  }
  function inspectedCard(el) {
    const id = el.dataset.inspect;
    // 回放按记录当时的牌名，图鉴按印刷牌，桌面按本局实体牌。
    if (el.closest('#review-focus,.entries')) {
      return printedCard(id,el.hasAttribute('data-poisoned'));
    }
    return game?.cardsById[id] || allCards[id];
  }
  function showTip(el) {
    if (!el) return;
    const key=el.dataset.inspect;
    const seals=el.hasAttribute('data-life-seal');
    if (cards[key]) {
      const source=el.dataset.virtual || '文书';
      return placeTip(el,`<b>${cardName(key)} · ${source}</b><span>${skillInline(key==='生命归还' ? cardEffect(key,seals) : cards[key].text)}</span>`);
    }
    const c = inspectedCard(el);
    if (!c) return;
    if (c===topPreview || c===previewCard) previewName=c.name;
    const wearer = el.closest('.gear-slots,.choice-grid,.share-cards') && game?.players.find(p=>p.gear.includes(c));
    if (wearer && gearName(wearer,c)==='秋水') {
      return placeTip(el,`<b>秋水 · 武器 · 攻击距离 ${autumnBlade.range}</b><span>${skillInline(autumnBlade.text)}</span><span>原牌 · ${cardName(c.name)} ${c.suit}${c.rank}</span>`);
    }
    const inHand = me?.hand.includes(c) && el.closest('#hand,.choice-grid,.share-cards');
    const dose = c.name==='毒' && me?.skills.includes('服毒') && (inHand || me.cargo.includes(c) && el.closest('#hand'));
    const cage=inHand && game.cageName(me,c);
    const chain=inHand && (cage==='连营' || c.name==='连营') && me.skills.includes('黒槛');
    const info = chain ? skillInline((cage==='连营' ? '羽槛 · 此牌视为【铁索连环】。' : '')+
      '切换一至两名角色的连环状态。使用后摸一张牌，或不选目标重铸摸两张牌。') :
      cage==='连营' ? skillInline('羽槛 · 此牌视为【铁索连环】。'+cards.连营.text) :
      cage==='攻' ? skillInline('羽槛 · 此牌只能当普通【杀】或【闪】，不能重铸。') :
      (inHand || me?.cargo.includes(c)) && game.asDodge(me,c)
      ? skillInline(`自陨 · 此牌视为【闪】。${cards.闪.text}`)
      : inHand && c.name === '酒' && game.wineAsPeach(me)
        ? skillInline('鼓舞 · 你使用的【酒】视为【桃】，可回复 1 点体力或救援濒死角色。')
        : dose
          ? skillInline('【服毒】出牌阶段对自己用【毒】，'+(game.doseCost(me,c) ? '先失去体力。' : '不失去体力。')+'选择【桃】的目标，先移去一枚已有的“毒”并进行【庸医】判定，判出♦获得一枚“毒”。结算后复原其角色牌，再获得一枚“毒”。')
          : inHand && c.name==='毒' && me.skills.includes('牛鬼')
            ? skillInline('【牛鬼】你免疫【毒】的负面效果，出牌阶段可重铸此牌摸 1 张牌。起手或摸到此牌时，可立即将其交给一名其他角色。')
            : skillInline(cards[c.name].slot ? equipmentText(wearer || (inHand && me),c) : cardEffect(c.name,seals));
    const wineHint=inHand && game.canBartend(me,c) ? '<span>'+game.wineSkill(me)+' · 可将此牌当【酒】使用'+(me.skills.includes('酒保')?'或打出':'')+'。</span>' : '';
    const budHint = el.querySelector('.bud-seal') && inHand && me.skills.includes('光合') ? '<span>光合 · 这张“芽”牌不计入手牌上限。洗牌完成后失去“芽”。</span>' : '';
    const rubberHint = inHand && c.name==='攻' && me.skills.includes('橡胶') ? '<span>橡胶 · 这张普通【杀】不计入手牌上限。</span>' : '';
    const poisonHint = el.hasAttribute('data-poisoned') ? '<span>牛鬼 · 此牌视为【毒】，发动者阵亡后恢复原牌。</span>' : '';
    const hint = el.closest('#hand') && buddhaHint(c);
    const restriction = inHand && me.resting && me.hand.includes(c) ? '<span>休整 · 下回合开始前无法使用或打出此手牌。</span>' :
      hint==='大佛' ? '<span>大佛 · 使用此牌时，此牌无法被响应并令你摸一张牌。</span>' :
      hint==='禁用' ? '<span>大佛 · 本回合无法使用或打出此手牌，可以弃置。</span>' : '';
    const suitHint = inHand && game.suit(me,c)!==c.suit ? ' · 失感视为♥' : '';
    const gear = cards[c.name].slot;
    const label = gear ? ' · '+slotLabel(gear) : '';
    const result = el.closest('.rumble-grid') && game.rumbleResult(me,c);
    const form = result ? `<b>蓝波 · ${result}</b><span>${skillInline(skills[result])}</span>` : '';
    placeTip(el,`${form}<b>${cardName(c.name)}${label} · ${c.pack} ${c.suit}${c.rank}${suitHint}</b>${budHint}${rubberHint}${poisonHint}${restriction}${wineHint}<span>${info}${el.closest('.gold-card') ? ' 存金 · 每回合可用一张，按原牌使用或打出，也可当酒使用。' : el.closest('.fortress') ? ' 坚城存牌，可使用或打出，不计入手牌。' : el.closest('.stored') ? ' 木牛存牌，可使用或打出，不计作手牌。' : c.gift ? ' 此牌可赠予。' : ''}</span>`);
  }
  function seatTipTarget(node) {
    const seat=node?.closest?.('[data-seat]');
    if (!seat || node.closest('.shadow-mark')) return null;
    const pile=node.closest('[data-pile]')?.dataset.pile;
    return `[data-seat="${seat.dataset.seat}"]`+(pile ? ` [data-pile="${pile}"]` : '');
  }
  function pilePreview(p,key) {
    const list=pileCards(p,key);
    const label=key==='fortress' ? '坚城' : pileMarks[key];
    const cols=Math.min(4,list.length);
    const rows=Math.ceil(list.length/cols);
    const cards=list.map(c=>c ? face(c) : `<span class="back" aria-label="暗牌">${icon('crest')}</span>`);
    return `<b class="tip-heading">${label} · ${list.length} 张</b>
      <div class="pile-cards" style="--cols:${cols};--rows:${rows}">${cards.join('')}</div>`;
  }
  function showSeatTip() {
    const el = gameBoard.querySelector(hoverTarget);
    if (panel.open || !el) return hideTip();
    const p = game.seats[el.closest('[data-seat]').dataset.seat];
    if (el.dataset.pile) return placeTip(el,pilePreview(p,el.dataset.pile),true);
    const gear = gearSummary(p);
    const mark = prediction(p);
    const body = (mark ? '<p>'+mark+'</p>' : '')+
      (gear ? '<div class="gear-hover">'+gear+'</div>' : '')+skillSheet(p,true);
    placeTip(el,`<b class="tip-heading">${p.name}</b>${body || '<span>无个人技能</span>'}`,true);
  }
  function placeTip(el,html,skill = false) {
    const tip = $('tip');
    const handPreview = touchInput && el.closest('#hand');
    tip.classList.toggle('hand-preview',!!handPreview);
    tip.classList.toggle('skill-tip',skill);
    tip.classList.toggle('pile-preview',!!el.dataset.pile);
    updateBlock(tip,html);
    if (panel.open) panel.append(tip);
    tip.hidden = false;
    if (handPreview) {
      // 手牌说明由 CSS 定位，避免在选牌改变布局后立即同步测量。
      tip.style.left = tip.style.top = '';
      return;
    }
    const rect = el.getBoundingClientRect();
    const w = tip.offsetWidth, h = tip.offsetHeight;
    if (skill && el.closest('.dock')) {
      const bottom = $('status').getBoundingClientRect().top - 8;
      if (bottom > h + 6) {
        tip.style.left = Math.min(innerWidth-w-8,rect.right+10)+'px';
        tip.style.top = bottom-h+'px';
        return;
      }
    }
    if (skill && (rect.right+w+18 <= innerWidth || rect.left >= w+18)) {
      const right = rect.left < innerWidth/2;
      tip.style.left = (right ? rect.right+10 : rect.left-w-10)+'px';
      tip.style.top = Math.max(6,Math.min(innerHeight-h-6,rect.top+(rect.height-h)/2))+'px';
      return;
    }
    const center = rect.left + rect.width/2;
    tip.style.left = Math.max(8,Math.min(innerWidth-w-8,center-w/2))+'px';
    if (el.closest('.choice-grid,.share-cards')) {
      const box = (el.closest('#harvest') || panel).getBoundingClientRect();
      if (box.top >= h+14) {
        tip.style.top = box.top-h-8+'px';
        return;
      }
      // Use the empty side of a short row before covering the selection instructions.
      const row=el.closest('.share-cards');
      if (row?.nextElementSibling?.matches('.share-actions')) {
        const bounds=[...row.children].map(option=>option.getBoundingClientRect());
        const bottom=row.nextElementSibling.getBoundingClientRect().top;
        const left=Math.min(...bounds.map(b=>b.left)), right=Math.max(...bounds.map(b=>b.right));
        if (bottom-h>box.top+50 && (right+w+20<=innerWidth || left>=w+20)) {
          tip.style.left=(right+w+20<=innerWidth ? innerWidth-w-8 : 8)+'px';
          tip.style.top=bottom-h-4+'px';
          return;
        }
      }
      // Leave the confirmation button clear on short landscape displays.
      if (rect.top < h+18 && innerWidth >= 2*w+32) {
        tip.style.left = (center < innerWidth/2 ? innerWidth-w-8 : 8)+'px';
        tip.style.top = '8px';
        return;
      }
    }
    const top = el.closest('#hand') ? Math.min(rect.top,$('status').getBoundingClientRect().top) : rect.top;
    const above = top - h - 12;
    const y = above >= 6 ? above : Math.min(rect.bottom+10,innerHeight-h-6);
    tip.style.top = Math.max(6,y)+'px';
  }
  let hoverTimer, hoverTarget, previewCard, previewName, touchInput = false;
  function isTap(e) {
    // Some touch browsers send a MouseEvent for the synthesized click.
    return e.pointerType ? e.pointerType !== 'mouse' : e.detail > 0 && touchInput;
  }
  // A card's caption and selection badge belong to the same hit area.
  // Backs never carry a data-inspect identifier.
  function inspectFace(target) {
    const slot = target?.closest?.('[data-inspect], #discard, .choice-grid > :not(.rumble-choice), .rumble-choice [data-pick], .share-cards > *, .review-card, [data-card]');
    return slot?.matches('[data-inspect]') ? slot : slot?.querySelector('[data-inspect]');
  }
  let cardPress, topPreview, heldCard = false;
  function cancelCardPress() {
    clearTimeout(cardPress?.timer);
    cardPress = null;
  }
  function hideTip() {
    cancelCardPress();
    clearTimeout(hoverTimer);
    hoverTarget = null;
    topPreview = previewCard = previewName = null;
    const tip = $('tip');
    tip.hidden = true;
    if (tip.parentElement === panel) document.body.append(tip);
  }
  document.addEventListener('pointerdown',e=>{
    touchInput = e.pointerType !== 'mouse';
    heldCard = false;
    const face = inspectFace(e.target);
    if (!touchInput && face) return;
    hideTip();
    if (!touchInput || !e.isPrimary || e.target.closest('[data-rumble-info]')) return;
    // Holding an anonymous choice must neither reveal it nor select it.
    const pileTarget=e.target.closest('[data-pile]') && seatTipTarget(e.target);
    if (!face && !pileTarget && !e.target.closest('.choice-grid button, .share-cards button')) return;
    if (face?.closest('#discard')) topPreview = inspectedCard(face);
    if (face?.closest('#hand,#harvest')) previewCard = inspectedCard(face);
    const {clientX:x,clientY:y,pointerId:id} = e;
    const timer = setTimeout(()=>{
      heldCard = true;
      if (pileTarget) {
        if (seatTipTarget(document.elementFromPoint(x,y))!==pileTarget) return;
        hoverTarget=pileTarget;
        return showSeatTip();
      }
      if (!face) return;
      // A bot action may have re-rendered the hand or the harvest while held.
      const current = inspectFace(document.elementFromPoint(x,y));
      if (!current || current.dataset.inspect !== face.dataset.inspect) return;
      showTip(current);
    },420);
    cardPress = {timer,id,x,y,pileTarget};
  });
  document.addEventListener('pointermove',e=>{
    const press = cardPress;
    if (press?.id===e.pointerId && Math.hypot(e.clientX-press.x,e.clientY-press.y)>10) hideTip();
  });
  document.addEventListener('pointerup',cancelCardPress);
  document.addEventListener('pointercancel',hideTip);
  // Intercept the synthetic click before even a multi-select button's onclick.
  document.addEventListener('click',e=>{
    if (!heldCard || !isTap(e)) return;
    heldCard = false;
    e.preventDefault();
    e.stopPropagation();
  },true);
  document.addEventListener('contextmenu',e=>{
    if (inspectFace(e.target) || e.target.closest('[data-seat], #discard, .discard-grid')) e.preventDefault();
  });
  document.addEventListener('scroll',hideTip,true);
  const gameBoard = document.querySelector('.game');
  gameBoard.addEventListener('pointerover',e=>{
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const target = seatTipTarget(e.target);
    if (!target || hoverTarget === target) return;
    hideTip();
    hoverTarget = target;
    hoverTimer = setTimeout(showSeatTip,220);
  });
  gameBoard.addEventListener('pointerout',e=>{
    if (e.pointerType === 'mouse' && hoverTarget && seatTipTarget(e.relatedTarget)!==hoverTarget) hideTip();
  });
  window.addEventListener('blur',hideTip);
  document.addEventListener('pointerover',e=>{
    if (e.pointerType!=='mouse' || e.buttons) return;
    const el = inspectFace(e.target);
    if (!el || el===inspectFace(e.relatedTarget)) return;
    touchInput = false;
    if (el.closest('#discard')) topPreview = inspectedCard(el);
    showTip(el);
  });
  document.addEventListener('pointerout',e=>{
    if (e.pointerType!=='mouse') return;
    const el = inspectFace(e.target);
    if (el && el!==inspectFace(e.relatedTarget)) hideTip();
  });
  $('hand').addEventListener('click', e=>{
    const el = e.target.closest('[data-card]');
    if (!el) return;
    const card = playable(me).find(c => c.id === Number(el.dataset.card));
    const wasSelected = selected.includes(card);
    selectCard(card);
    // 点选后用最新的牌面定位预览。
    if (isTap(e) && !wasSelected) {
      previewCard = card;
      showTip($('hand').querySelector(`[data-inspect="${card.id}"]`));
    }
  });
  gameBoard.addEventListener('click',e=>{
    const seat = e.target.closest('[data-seat]');
    const guess=e.target.closest('[data-guess]');
    if (seat && e.target.closest('.shadow-mark')) return showShadows(game.seats[seat.dataset.seat]);
    if (seat && guess) return openMark(guess);
    if (seat && seatRequest && e.target.closest('.badge')) showPlayer(game.seats[seat.dataset.seat]);
    else if (seat) selectSeat(game.seats[seat.dataset.seat]);
    else if (e.target.closest('.table') && !e.target.closest('button') && selected.length) resetChoice();
  });
  const artView = $('art-view');
  artView.onclick = () => artView.close();
  $('content').addEventListener('click',e=>{
    const btn = e.target.closest('button');
    if (btn?.matches('[data-shadows]')) return showShadows(game.seats[btn.dataset.shadows]);
    if (btn?.matches('[data-writing-kind]')) return filterWriting(btn.dataset.writingKind);
    if (btn?.matches('[data-rumble-info]')) return previewRumble(btn);
    if (btn?.matches('.review-card, .gear-slots button')) return showTip(inspectFace(btn));
    if (isTap(e)) {
      const choice = btn?.matches('.choice-grid button:not([data-option])');
      if (choice) markCard(btn.hasAttribute('data-pick') ? Number(btn.dataset.pick) : [...btn.parentElement.children].indexOf(btn));
      showTip(inspectFace(e.target));
      if (choice) return;
    }
    if (!btn) return;
    const data = btn.hasAttribute('data-confirm-card')
      ? panel.querySelector('.choice-grid [aria-pressed=true]').dataset : btn.dataset;
    if (btn.classList.contains('zoom-art')) {
      const img = btn.querySelector('img');
      const view = new Image();
      artView.dataset.portrait=img.dataset.loop || '';
      view.alt = img.alt;
      view.src = img.dataset.still || img.src;
      artView.querySelector('img').replaceWith(view);
      artView.showModal();
      syncPortraits();
      if (img.dataset.full) {
        const full = new Image();
        full.alt = img.alt;
        full.onload = ()=>view.replaceWith(full);
        full.src = img.dataset.full;
      }
      return;
    }
    if ('syncRun' in data) return syncNow(!!$('sync-secret'));
    if ('disconnect' in data) return disconnect();
    if ('home' in data) return openLobby();
    if ('report' in data) return openLobby('stats');
    if (data.selectHero) {
      tierView.close();
      return showNew(data.selectHero);
    }
    if ('cancelSkill' in data) { pendingCard=null; return close(); }
    if (data.skill) {
      panel.close();
      advance({skill:data.skill,target:game.seats[data.recipient]});
    }
    if ('replay' in data) return showReplay();
    if ('new' in data) showNew();
    if ('art' in data) {
      const input = $('art-files');
      input.onchange = () => importArt(input);
      input.click();
    }
    if (btn.id === 'art-clear') {
      clearArt();
      btn.disabled = true;
      $('art-status').textContent = '已清空自备牌图。';
    }
    if ('mark' in data) {
      setMark(data);
      close();
    }
    if ('begin' in data) {
      panel.close();
      beginSeats(step);
    }
    if ('continue' in data || 'decline' in data) {
      panel.close();
      advance(null);
    }
    if ('pick' in data || 'write' in data) {
      const choice = step.options[Number(data.pick ?? data.write)] ?? null;
      panel.close();
      advance(choice);
    }
    if ('handIndex' in data || 'take' in data) {
      const choice = 'handIndex' in data ? {handIndex:Number(data.handIndex)}
        : data.take === 'stop' ? false : step.visible[Number(data.take)];
      panel.close();
      advance(choice);
    }
  });
  $('skills').onclick = e => {
    const button = e.target.closest('[data-ability]');
    if (button && !button.disabled) chooseSkillTarget(button.dataset.ability);
  };
  $('modes').onclick = e=>{
    if (e.target.closest('[data-skip-counters]') && myTurn() && step.canSkipCounters) {
      hideTip();
      return playSoundAndAdvance('skipCounters');
    }
    const button = e.target.closest('[data-mode]');
    if (!button || !myTurn() || step.type!=='play' || !selected.length) return;
    hideTip();
    tone('select');
    mode = button.dataset.mode || null;
    targets = [];
    renderSelection();
  };
  $('accept').onclick = () => game.winner ? showResult() : accept();
  $('pass').onclick = () => game.winner ? showNew() : pass();
  $('auto').onclick = () => {
    if (game.winner) return showResult();
    auto = !auto;
    seatRequest = null;
    minimized = false;
    resetChoice();
    schedule();
  };
  $('speed').onclick = () => {
    speed = speeds[(speeds.indexOf(speed)+1) % speeds.length];
    updateBlock($('speed'),icon('fast') + speed + '×');
    TableMotion.setSpeed(speed);
    schedule();
  };
  function renderAudio() {
    for (const button of [$('volume'),$('home-audio')]) {
      button.innerHTML = icon(sound?'sound':'silent');
      button.setAttribute('aria-label',sound?'关闭音效':'开启音效');
    }
  }
  $('home-audio').onclick = $('volume').onclick = () => {
    sound = !sound;
    renderAudio();
    tone('select');
  };
  $('rules').onclick = ()=>showRules();
  $('new').onclick = ()=>showNew();
  $('close').onclick = close;
  $('draw').onclick = () => catalog();
  $('discard').onclick = showDiscard;
  $('log').onclick = showLog;
  $('replay').onclick = showReplay;
  panel.addEventListener('cancel',e=>{ e.preventDefault(); close(); });
  function onBackdrop(e) {
    if (e.target !== panel) return false;
    const rect = panel.getBoundingClientRect();
    return e.clientX<rect.left || e.clientX>rect.right || e.clientY<rect.top || e.clientY>rect.bottom;
  }
  // 滑出的牌归位后，触屏补发的 click 可能落在背景。只认从空白处开始的轻点。
  let backdropPress;
  panel.onpointerdown = e=>{
    backdropPress = e.isPrimary && e.button===0 && onBackdrop(e) && panel.querySelector('.hero-stack')
      ? {id:e.pointerId,x:e.clientX,y:e.clientY} : null;
  };
  panel.onpointermove = panel.onpointerup = e=>{
    if (!backdropPress) return;
    const {id,x,y}=backdropPress;
    if (e.pointerId!==id || Math.hypot(e.clientX-x,e.clientY-y)>=8 || !onBackdrop(e)) backdropPress=null;
    else if (e.type==='pointerup') backdropPress.released=true;
  };
  panel.onpointercancel = ()=>{ backdropPress=null; };
  panel.onclick = e=>{
    if (!onBackdrop(e)) return;
    if (panel.querySelector('.hero-stack') && !backdropPress?.released) return;
    backdropPress=null;
    close();
  };
  document.addEventListener('keydown',e=>{
    if (e.key === 'Escape') hideTip();
    if (document.querySelector('dialog[open]')) return;
    if (gameBoard.hidden) {
      if (e.key==='Escape' && page!=='home') openLobby();
      return;
    }
    if (e.key.toLowerCase()==='m' && !e.ctrlKey && !e.altKey && !e.metaKey) {
      const guess=e.target.closest('[data-seat]')?.querySelector('[data-guess]');
      if (guess) return openMark(guess);
    }
    if (e.key === 'Escape') seatRequest?.skill ? pass() : resetChoice();
    if (e.key === 'Enter' && ready() && !e.target.closest('button')) accept();
  });

  window.addEventListener('resize',() => {
    if (quickMark.open) quickMark.close();
    hideTip();
    if (gameBoard.hidden) return;
    TableMotion.clear();
    renderPrompt();
    previewAttack();
  });
  const rulesVersion = document.querySelector('meta[name=rules-version]').content;
  const journal = MatchStats.journal(()=>window.localStorage,rulesVersion);
  const ranges = {0:'全部对局',30:'最近 30 局',100:'最近 100 局',current:'当前规则版'};
  const roleNames = {all:'综合',...Object.fromEntries(Object.entries(roles).map(([r,def])=>[r,def.name]))};
  const sortNames = {rate:'胜率',score:'场均得分',kills:'场均击杀'};
  const matchModes = {all:'全部模式',regular:'常规模式',custom:'自定义模式',legacy:'旧版未标注'};
  const filters = {role:'all',mode:'all',scope:'all',minimum:1,limit:0,order:MatchStats.rankingOrder()};
  const mean = (entry,key) => MatchStats.average(entry,key) || '—';
  const percent = entry => entry?.games ? (100*entry.wins/entry.games).toFixed(1)+'%' : '—';
  const ongoing = () => game && !game.winner;
  const archive = $('archive-content');
  let page = 'home';
  const libraryView = document.createDocumentFragment();
  function leaveArchive() {
    if (archive.querySelector('#hero-packs')) libraryView.append(...archive.children);
    archive.replaceChildren();
  }

  function openLobby(next='home') {
    clearTimeout(timer);
    panel.close();
    hideTip();
    TableMotion.clear();
    gameBoard.hidden = true;
    syncPortraits();
    $('lobby').hidden = false;
    clearShared();
    page = next;
    $('home').hidden = next!=='home';
    $('archive').hidden = next==='home';
    $('play-game').querySelector('span').textContent = ongoing() ? '继续游戏' : '开始游戏';
    $('fresh').hidden = !ongoing();
    $('open-tiers').hidden = next!=='library';
    $('archive-name').textContent = next==='library' ? '角色图鉴' : '对局数据分析';
    $('switch-page').textContent = next==='library' ? '对局数据' : '角色图鉴';
    leaveArchive();
    if (next==='library') showLibrary();
    if (next==='stats') {
      showStats();
      if (syncToken && !syncing) syncNow();
    }
    window.scrollTo(0,0);
  }

  function enterBoard() {
    clearShared();
    $('lobby').hidden = true;
    gameBoard.hidden = false;
    leaveArchive();
    window.scrollTo(0,0);
  }

  const changesView = $('changes-view');
  const tierView = $('tier-view');
  $('close-changes').onclick = ()=>changesView.close();
  $('close-tiers').onclick = ()=>tierView.close();
  for (const view of [changesView,tierView]) {
    view.onclick = e=>{
      if (e.target!==view) return;
      const rect = view.getBoundingClientRect();
      if (e.clientX<rect.left || e.clientX>rect.right || e.clientY<rect.top || e.clientY>rect.bottom) view.close();
    };
  }

  function rankButtons() {
    return Object.entries(roleNames).map(([role,name])=>
      `<button data-rank="${role}" aria-label="${name}">${role==='all'?'':badge(role)}${name}</button>`).join('');
  }

  function showTiers() {
    const tabs = $('tier-roles');
    tabs.innerHTML = rankButtons();
    const list = $('tier-list');
    $('tier-count').textContent = HeroHistory.tiers.reduce((count,tier)=>count+tier.all.length,0);
    function tile(name) {
      const h = generals.find(hero=>hero.name===name);
      return `<button data-hero="${name}" aria-label="${name}" title="${name}" aria-haspopup="dialog">
        <img src="${portraitSrc(h)}" alt=""${h.highPortrait ? ' class="high-portrait"' : ''}>
      </button>`;
    }
    function render(role) {
      for (const button of tabs.children) button.setAttribute('aria-pressed',button.dataset.rank===role);
      const scope = role==='all' ? '四身份等权' : roleNames[role];
      $('tier-summary').textContent = `${scope} · 胜率占 60%，场均得分占 40%，同档不分先后。`;
      list.innerHTML = HeroHistory.tiers.map(tier=>`
        <section class="tier-row" data-tier="${tier.rank}">
          <h3><b>${tier.rank}</b>${role==='all' ? tier.label : tier.roleLabel ?? tier.label}</h3>
          <div class="tier-heroes">${tier[role].map(tile).join('')}</div>
        </section>`).join('');
      tierView.querySelector('.tier-body').scrollTop = 0;
    }
    for (const button of tabs.children) button.onclick = ()=>render(button.dataset.rank);
    list.onclick = e=>{
      const button = e.target.closest('[data-hero]');
      if (button) browseHeroes(button,list);
    };
    tierView.showModal();
    render('all');
  }

  function comparison({name,before,after}) {
    const effect = text=>skillInline(text).replace(/\*\*(.+?)\*\*/g,'<mark>$1</mark>');
    if (name==='人物标签') {
      const tags = value=>value.replaceAll('**','').split('/').map(s=>s.trim()).filter(Boolean);
      const oldTags = tags(before), newTags = tags(after);
      const changes = [
        ...newTags.filter(t=>!oldTags.includes(t)).map(t=>`新增<mark>「${t}」</mark>标签`),
        ...oldTags.filter(t=>!newTags.includes(t)).map(t=>`移除<mark>「${t}」</mark>标签`)
      ];
      return changes.map(line=>`<p class="tag-change">${line}</p>`).join('');
    }
    if (name==='体力上限' || name==='初始体力') {
      const life = value=>{
        const [initialHp,baseHp=initialHp] = value.split('/').map(Number);
        return heroLife({baseHp,initialHp});
      };
      return `<section class="comparison attribute-change"><h4>${name}</h4>
        ${life(before)} → ${life(after)}</section>`;
    }
    // Skill headings start with 【技能名】 and may include a subtitle.
    if (!name.startsWith('【')) {
      return `<section class="comparison attribute-change"><h4>${name}</h4>
        <span>${effect(before)} → ${effect(after)}</span></section>`;
    }
    return `<section class="comparison"><h4>${name}</h4>
      <div><b>调整前</b><p>${effect(before)}</p></div>
      <div><b>调整后</b><p>${effect(after)}</p></div>
    </section>`;
  }

  function changeList(changes, showNames) {
    if (!changes.length) return '<p class="no-changes">暂无符合条件的调整记录。</p>';
    const days = new Map();
    for (const change of changes) {
      if (!days.has(change.date)) days.set(change.date,[]);
      days.get(change.date).push(change);
    }
    return [...days].map(([date,entries])=>`<section class="change-day">
      <h3><time datetime="${date}">${date.replaceAll('-','.')}</time></h3>
      ${entries.map(({hero,type,items})=>`<article class="hero-change">
        <div class="change-title">
          ${showNames ? `<h4 class="change-heading">${hero}</h4>` : ''}
          <span class="change-kind" data-kind="${type}">${type}</span>
        </div>
        ${items.map(({comparison:entry,text})=>`
          ${entry ? comparison(entry) : ''}
          ${text ? `<p class="${entry ? 'change-note' : 'fix-note'}">${skillInline(text)}</p>` : ''}
        `).join('')}
      </article>`).join('')}
    </section>`).join('');
  }

  function showHeroInfo(hero,label,html,filterable=false) {
    hideTip();
    $('changes-title').textContent = (hero ? hero+' · ' : '角色')+label;
    $('close-changes').setAttribute('aria-label','关闭'+label);
    changesView.style.minHeight = '';
    changesView.querySelector('.change-filters').hidden = !filterable;
    const list = $('change-list');
    list.setAttribute('aria-label',label);
    list.innerHTML = html;
    changesView.showModal();
    syncPortraits();
    list.scrollTop = 0;
    // Keep the filter row in place when switching to a short or empty list.
    if (filterable) changesView.style.minHeight = 'min('+changesView.offsetHeight+'px, 84dvh)';
  }

  function showChanges(hero) {
    const filters = changesView.querySelector('.change-filters');
    filters.innerHTML = ['全部',...HeroHistory.types].map(type=>`<button aria-pressed="${type==='全部'}">${type}</button>`).join('');
    const render = type=>changeList(HeroHistory.select(hero,type),!hero);
    for (const button of filters.children) button.onclick = ()=>{
      for (const tab of filters.children) tab.setAttribute('aria-pressed',tab===button);
      $('change-list').innerHTML = render(button.textContent);
      $('change-list').scrollTop = 0;
    };
    showHeroInfo(hero,'调整记录',render('全部'),true);
  }

  function showQuestions(hero) {
    const html = Object.entries(HeroQA[hero]).map(([skill,items])=>`
      <section class="change-day hero-qa"><h3>${skill}</h3>
        ${items.map(({q,a})=>`<article class="hero-change">
          <h4><b>Q</b><span>${skillInline(q)}</span></h4>
          <p><b>A</b><span>${skillInline(a)}</span></p>
        </article>`).join('')}
      </section>`).join('');
    showHeroInfo(hero,'Q&A',html);
  }

  const libraryPacks = HeroProfiles.libraryPackNames(packs).map(name=>{
    const pack = previewPacks.find(p=>p.name===name);
    const active = generals.filter(h=>h.pack===name);
    const upcoming = (pack?.heroes || []).map(h=>({
      ...h,pack:name,preview:true,skills:[],keywords:[...(h.keywords || []),pack.type,h.portrait ? '' : '立绘暂无']
    }));
    return {name,type:pack?.type,preview:!active.length,heroes:active.concat(upcoming)};
  });
  const libraryHeroes = new Map(libraryPacks.flatMap(p=>p.heroes.map(h=>[h.name,h])));

  function showTagPicker(control,{tags,races},filter) {
    const exclude = control.name==='excludeTag';
    const prompt = exclude ? '搜索种族或标签' : '搜索标签';
    const group = (title,values)=>`<section><h3>${title}</h3><div class="tag-options">
      ${values.map(value=>`<button aria-pressed="${value===control.value}">${value}</button>`).join('')}
    </div></section>`;
    modal(exclude ? '排除种族或标签' : '选择标签',`
      <div class="tag-search">
        <input id="tag-search" type="search" autofocus placeholder="${prompt}" aria-label="${prompt}">
        <button id="tag-clear" ${control.value?'':'disabled'}>清除</button>
      </div>
      <div id="tag-groups">
        ${exclude ? group('种族',races) : ''}${group('标签',tags)}
        <p role="status" hidden>未找到匹配项</p>
      </div>`);
    const input=$('tag-search'), list=$('tag-groups');
    const choose = value=>{
      control.value=value;
      close();
      filter();
      control.focus({preventScroll:true});
    };
    $('tag-clear').onclick=()=>choose('');
    list.onclick=e=>{
      const button=e.target.closest('button');
      if (button) choose(button.textContent);
    };
    input.oninput=()=>{
      const query=input.value.trim().toLowerCase();
      for (const section of list.querySelectorAll('section')) {
        for (const button of section.querySelectorAll('button')) {
          button.hidden=!button.textContent.toLowerCase().includes(query);
        }
        section.hidden=!section.querySelector('button:not([hidden])');
      }
      list.querySelector('[role="status"]').hidden=!!list.querySelector('section:not([hidden])');
      list.scrollTop=0;
    };
    input.onkeydown=e=>{
      if (e.key!=='Enter' || e.isComposing) return;
      // 选中后焦点回到筛选按钮，避免同一次回车再次打开弹窗。
      e.preventDefault();
      const matches=list.querySelectorAll('button:not([hidden])');
      const exact=[...matches].find(b=>b.textContent.toLowerCase()===input.value.trim().toLowerCase());
      if (exact || matches.length===1) choose((exact || matches[0]).textContent);
    };
  }

  function showLibrary() {
    if (libraryView.childElementCount) {
      archive.append(libraryView);
      return;
    }
    const heroes = [...libraryHeroes.values()];
    const tagGroups = HeroProfiles.libraryTagGroups(heroes);
    const selector = (id,label,options)=>`
      <div class="shelf-filter">
        ${options ? `<select id="${id}-filter" name="${id}" aria-label="${label}"><option value="">全部${label}</option>${options}</select>`
          : `<button id="${id}-filter" name="${id}" aria-label="${id==='excludeTag'?'不含种族或标签':label}" aria-haspopup="dialog"></button>`}
        <span aria-hidden="true">${label}${icon('chevron')}</span>
      </div>`;
    const options = values=>values.map(value=>`<option>${value}</option>`).join('');
    const hpOptions = (label,getHp,prefix='')=>{
      const values = [...new Set(heroes.map(getHp).filter(Number.isFinite))].sort((a,b)=>a-b);
      return `<optgroup label="${label}">${values.map(n=>`<option value="${prefix}${n}">${n} 点</option>`).join('')}</optgroup>`;
    };
    archive.innerHTML = `<div class="shelf-tools">
      <div class="shelf-search">
        <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        <input id="hero-search" type="search" placeholder="搜索角色、技能或标签" aria-label="搜索角色、技能或标签">
      </div>
      ${selector('faction','势力',options(Object.keys(faction)))}
      ${selector('ability','能力',options(Object.keys(abilityIcons)))}
      ${selector('race','种族',options(tagGroups.races))}
      ${selector('tag','标签')}
      ${selector('excludeTag','不含')}
      ${selector('haki','霸气',`
        ${Object.entries(hakiTypes).map(([mark,type])=>`<option value="${mark}">${type.name}</option>`).join('')}
        <option value="见武霸">三色齐全</option>
        <option value="any">已标霸气</option><option value="none">未标霸气</option>`)}
      ${selector('gender','性别',options(Object.keys(genderSymbols))+'<option value="unknown">未标性别</option>')}
      ${selector('hp','体力',`
        ${hpOptions('初始体力',initialHpFor)}
        ${hpOptions('体力上限',h=>h.baseHp,'max:')}
        <option value="unknown">未标体力</option>`)}
      ${selector('form','形态','<option value="multi">多形态</option><option value="single">单形态</option>')}
      </div>
      <div class="active-filters"></div>
      <button id="open-changes">${icon('history')}角色调整记录
        <small>最近更新 ${HeroHistory.changes[0]?.date.replaceAll('-','.') || '—'}</small>${icon('chevron')}</button>
      <div id="hero-packs">
      ${libraryPacks.map(({name,heroes,preview,type})=>`<details open class="hero-pack${heroes.some(h=>h.preview) ? ' pack-preview' : ''}">
        <summary>${name}${type ? `<small>${type}</small>` : ''}<small class="pack-count">${heroes.length} 名</small>${preview ? '<strong>即将推出</strong>' : ''}</summary>
        <div class="hero-picker">${heroes.map(h=>heroChoice(h,{library:true})).join('')}</div>
      </details>`).join('')}
      </div>
      <div id="hero-results" hidden>
        <div class="result-tools"><span role="status"></span><button id="clear-filters">清空条件</button></div>
        <div class="hero-picker pack-preview"></div>
        <p id="no-heroes" hidden>未找到匹配的角色，请调整关键词或筛选条件。</p>
      </div>`;
    for (const img of archive.querySelectorAll('img[data-preview-src]')) galleryImages.observe(img);
    const search = $('hero-search'), filters = [...archive.querySelectorAll('.shelf-filter [name]')];
    const groups = $('hero-packs'), results = $('hero-results');
    const activeFilters = archive.querySelector('.active-filters');
    const clearButtons = filters.map(select=>{
      const button = document.createElement('button');
      button.hidden = true;
      button.onclick = ()=>{
        select.value = '';
        filter();
        select.focus();
      };
      activeFilters.append(button);
      return button;
    });
    // Reuse cards across views and keep each pack's expanded state.
    const cards = Array.from(groups.querySelectorAll('button'),button=>{
      const h = libraryHeroes.get(button.dataset.hero || button.dataset.preview);
      const status = h.preview ? '即将推出 可选角色预告' : '';
      const marks = haki[h.name] || '';
      const powers = [...marks].map(mark=>hakiTypes[mark].name+'霸气');
      const keywords = [h.name,h.alias,h.pack,h.ability,status,...powers,...(h.keywords || []),...h.skills,...(h.derived || []),...h.tags];
      return {button,grid:button.parentElement,h,text:keywords.join(' ').toLowerCase()};
    });
    const filter = ()=>{
      const query = search.value.trim().toLowerCase();
      const criteria = {};
      filters.forEach((select,i)=>{
        const button = clearButtons[i];
        button.hidden = !select.value;
        select.parentElement.classList.toggle('filtered',!!select.value);
        if (!button.hidden) {
          criteria[select.name] = select.value;
          const option = select.selectedOptions?.[0];
          const prefix = select.name==='excludeTag' ? '不含' : option?.closest('optgroup')?.label;
          const value = (prefix ? prefix+' ' : '')+(option?.text ?? select.value);
          button.textContent = value;
          button.setAttribute('aria-label','清除'+select.getAttribute('aria-label')+'筛选「'+value+'」');
        }
      });
      groups.hidden = !!query || Object.keys(criteria).length>0;
      results.hidden = !groups.hidden;
      if (results.hidden) {
        for (const {grid,button} of cards) grid.append(button);
        return;
      }
      const matches = cards.filter(({h,text})=>text.includes(query) && matchesLibraryProfile(h,criteria));
      results.querySelector('.hero-picker').replaceChildren(...matches.map(c=>c.button));
      results.querySelector('[role="status"]').textContent = `共 ${matches.length} 名角色`;
      $('no-heroes').hidden = matches.length>0;
    };
    $('open-changes').onclick = ()=>showChanges();
    search.oninput = filter;
    for (const control of filters) {
      if (control.matches('button')) control.onclick = ()=>showTagPicker(control,tagGroups,filter);
      else control.onchange = filter;
    }
    $('clear-filters').onclick = ()=>{
      search.value = '';
      for (const select of filters) select.value = '';
      filter();
    };
  }

  function roleBreakdown(h,entries,scope) {
    const row = role=>{
      const entry = entries?.[role];
      return `<tr><th>${role==='all'?'综合':roles[role].name}</th><td>${entry?.games || 0}</td>
        <td>${entry?.wins || 0}</td><td>${percent(entry)}</td>
        <td>${mean(entry,'score')}</td><td>${mean(entry,'kills')}</td></tr>`;
    };
    return `<h3>${scope}</h3>
      <table class="breakdown" aria-label="${h.name}各身份战绩"><thead><tr><th>身份</th><th>出场</th><th>胜场</th><th>胜率</th><th>场均得分</th><th>场均击杀</th></tr></thead>
      <tbody>${['all',...Object.keys(roles)].map(row).join('')}</tbody></table>
      <small>场均统计覆盖 ${entries?.all.samples || 0} 局。</small>`;
  }

  const scopeNames = {all:'全部座位',mine:'我的座位',bots:'人机座位'};
  function showRates(h) {
    const stats = page==='stats';
    const scope = stats ? filters.scope : 'all';
    const mode = stats && !shared ? filters.mode : 'all';
    const limit = stats ? filters.limit : 0;
    const {records,warning} = stats && shared ? {} : journal.read();
    const data = stats && shared ? summary[limit][scope] : MatchStats.totals(journal.select(records,limit,mode),scope);
    const rates = roleBreakdown(h,data.get(h.name),(stats && shared?'玩家汇总 · ':'个人战绩 · ')+(mode==='all'?'':matchModes[mode]+' · ')+scopes()[scope]+(limit?' · '+ranges[limit]:''))+
      (warning ? `<p>${warning}</p>` : '');
    showHeroInfo(h.name,'胜率',rates);
  }

  // 所有详情共用同一张前卡，额外的形态和衍生牌只作为后牌加入。
  function heroCard(h,copy,{owner,nav=''}={}) {
    const preview=h.preview || (!!owner && !copy);
    const note=owner ? owner.name+'的衍生角色。' : h.pack+' · 即将推出';
    return {
      label:h.form || h.name,
      style:(preview ? 'preview-detail ' : '')+(faction[h.faction] || 'unaffiliated'),
      body:heroHeader(h,true,{derived:!!owner,placeholder:true})+nav+
        (preview ? `<p class="preview-note">${icon('crest')}${note}</p>` : copy)
    };
  }

  function showCardStack(title,entries,shared='') {
    const multiple=entries.length>1;
    const card=({label,style,body},i)=>`
      <article class="stack-card ${style}" aria-label="${label}" aria-hidden="${i!==0}" data-front="${i===0}" ${i>1?'hidden':''}>
        <div class="stack-text" ${i?'inert':''}>
          <button data-close-stack aria-label="关闭">${icon('close-icon')}</button>
          ${body}
        </div>
        ${multiple ? `<span class="stack-edge" aria-hidden="true">${label}</span>` : ''}
      </article>`;
    modal(title,`
      <section class="hero-stack" ${multiple ? 'tabindex="0" aria-live="polite" aria-label="左右滑动或按方向键切换卡片"' : ''}>
        ${entries.map(card).join('')}
      </section>`);
    const stack=panel.querySelector('.hero-stack');
    if (!multiple) {
      stack.querySelector('[data-close-stack]').onclick=close;
      return;
    }
    const cards=[...stack.children];
    const reduced=matchMedia('(prefers-reduced-motion:reduce)');
    let front=cards[0], back=cards[1], drag, turned=false;
    // 各形态共用一份完整角色资料，翻牌时保留展开状态和按钮事件。
    const details=document.createElement('div');
    details.innerHTML=shared;
    const adjacent=step=>cards[(cards.indexOf(front)+step+cards.length)%cards.length];
    function prepare(step) {
      const target=adjacent(step);
      if (target===back) return;
      back.hidden=true;
      back=target;
      back.hidden=false;
      back.querySelector('.stack-edge').textContent=adjacent(1).getAttribute('aria-label');
    }
    function finishSlide() {
      cards.forEach(c=>c.getAnimations().forEach(a=>a.finish()));
    }
    function update() {
      if (shared) front.querySelector('.stack-text').append(details);
      front.scrollTop=back.scrollTop=0;
      for (const card of [front,back]) {
        card.dataset.front=card===front;
        card.setAttribute('aria-hidden',card!==front);
        card.querySelector('.stack-text').inert=card!==front;
      }
      back.querySelector('.stack-edge').textContent=adjacent(1).getAttribute('aria-label');
      syncPortraits();
    }
    function slide(sign) {
      finishSlide();
      prepare(-sign);
      const focused=document.activeElement.dataset.turn;
      stack.focus({preventScroll:true});
      const start=front.style.transform || 'none';
      front.style.transform='';
      [front,back]=[back,front];
      update();
      if (focused) front.querySelector(`[data-turn="${focused}"]`)?.focus({preventScroll:true});
      if (reduced.matches) return prepare(1);
      const rear=getComputedStyle(back).transform;
      const away=`translateX(${sign*92}%) rotate(${sign*10}deg)`;
      const timing={duration:380,easing:'ease-in-out'};
      // 前牌先从叠牌中抽出，再从另一张牌下方归位。
      back.animate([{transform:start,zIndex:3},{transform:away,zIndex:3,offset:.48},
        {transform:away,zIndex:1,offset:.49},{transform:rear,zIndex:1}],timing);
      front.animate([{transform:rear},{transform:'none'}],timing).onfinish=()=>{
        if (!drag && !front.getAnimations().length) prepare(1);
      };
    }
    stack.onclick=e=>{
      // 触屏翻牌后补发的点击可能命中移到指下的关闭或放大按钮。
      if (turned && e.detail) return e.stopPropagation();
      const btn=e.target.closest('button');
      if (btn?.dataset.turn && !drag) slide(Number(btn.dataset.turn));
      if (btn?.hasAttribute('data-close-stack')) close();
    };
    stack.onpointerdown=e=>{
      turned=false;
      if (!e.isPrimary || e.button!==0 || e.target.closest('button:not(.zoom-art),summary')) return;
      finishSlide();
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,edge:back.contains(e.target)};
      // 在立绘上轻点仍可放大，横拖才由牌叠接管。
      (e.target.closest('.zoom-art') || stack).setPointerCapture(e.pointerId);
    };
    stack.onpointermove=e=>{
      if (drag?.id!==e.pointerId) return;
      const dx=e.clientX-drag.x;
      if (Math.abs(dx)>5) {
        if (!stack.hasPointerCapture(e.pointerId)) stack.setPointerCapture(e.pointerId);
        prepare(-Math.sign(dx));
      }
      stack.classList.toggle('swiping',Math.abs(dx)>16);
      front.style.transform=Math.abs(dx)>5 ? `translateX(${dx}px) rotate(${dx/30}deg)` : '';
    };
    stack.onpointerup=e=>{
      if (drag?.id!==e.pointerId) return;
      const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
      const swipe=Math.abs(dx)>Math.max(28,Math.abs(dy),front.offsetWidth*.12);
      turned=swipe || (drag.edge && Math.hypot(dx,dy)<8);
      if (turned) slide(swipe ? Math.sign(dx) : -1);
      else { front.style.transform=''; prepare(1); }
      drag=null;
    };
    stack.onpointercancel=stack.onlostpointercapture=e=>{
      if (e.target!==stack && stack.hasPointerCapture(e.pointerId)) return;
      stack.classList.remove('swiping');
      if (drag?.id===e.pointerId) { front.style.transform=''; prepare(1); drag=null; }
    };
    stack.onkeydown=e=>{
      if (!['ArrowLeft','ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      if (!e.repeat && !drag) slide(e.key==='ArrowRight' ? -1 : 1);
    };
    update();
    stack.focus({preventScroll:true});
  }

  function stackNav(label,source,i,total,unit) {
    return `<div class="form-nav">
      <button data-turn="1" aria-label="上一${unit}">${icon('chevron')}</button>
      <strong>${label}</strong><span>${source}</span><small>${i+1} / ${total}</small>
      <button data-turn="-1" aria-label="下一${unit}">${icon('chevron')}</button>
    </div>`;
  }

  function formCard(h,copy,i,total,source) {
    return heroCard(h,copy,{nav:stackNav(h.form,source,i,total,h.formUnit || '形态')});
  }

  function showDerivedCard(h,{name,source},footer) {
    const prints=allCards.filter(c=>c.name===name);
    const owner=heroCard(h,skillSheet(h)+footer);
    const derived={label:name,style:'derived-card '+faction[h.faction],body:`
      <header class="hero-title">
        <div class="sample" aria-hidden="true">${face(prints[0],'',false)}</div>
        <div class="hero-heading">
          <div class="hero-name"><b>${cardName(name)}</b></div>
          <div class="hero-meta">${cards[name].kind} × ${prints.length}</div>
        </div>
      </header>
      ${stackNav('衍生牌','源自【'+source+'】',1,2,'张牌')}
      ${cardPrints(prints)}
      <section class="skill-copy"><b>普通版</b><p>${skillInline(cardEffect(name))}</p></section>
      <section class="skill-copy"><b>修改版（拥有【${source}】时）</b><p>${skillInline(cardEffect(name,true))}</p></section>`};
    showCardStack(h.name+' · 衍生牌',[owner,derived]);
  }

  function browseHeroes(button,list) {
    // 以打开详情时可见的列表为准，保留筛选、折叠和排行顺序。
    const buttons=[...list.querySelectorAll('button[data-hero],button[data-preview]')]
      .filter(b=>!b.closest('[hidden],details:not([open])'));
    const heroes=buttons.map(b=>libraryHeroes.get(b.dataset.hero || b.dataset.preview));
    let index=buttons.indexOf(button);
    const pager=document.createElement('div');
    pager.className='hero-pager';
    pager.innerHTML=`
      <button aria-label="上一个角色">${icon('chevron')}<span>上一个角色</span></button>
      <button aria-label="下一个角色"><span>下一个角色</span>${icon('chevron')}</button>`;
    const [prev,next]=pager.children;
    const adjacent=step=>(index+step+heroes.length)%heroes.length;
    function show(step) {
      index=adjacent(step);
      showHero(heroes[index]);
      if (heroes.length<2) return;
      prev.title=heroes[adjacent(-1)].name;
      next.title=heroes[adjacent(1)].name;
      $('content').append(pager);
      if (step) (step<0 ? prev : next).focus({preventScroll:true});
    }
    prev.onclick=()=>show(-1);
    next.onclick=()=>show(1);
    show(0);
  }

  function showPreview(h) {
    const derived=derivedHeroes[h.name];
    const forms=formsFor(h.name);
    const cards=!derived && forms.length>1
      ? forms.map((form,i)=>formCard({...h,form,gender:genderSymbols[form] ? form : h.gender},'',i,forms.length,h.pack))
      : [heroCard(h),...(derived || []).map(other=>heroCard(other,'',{owner:h}))];
    showCardStack(h.name+' · 即将推出',cards);
  }

  function showHero(h) {
    if (h.preview) return showPreview(h);
    const changes = HeroHistory.select(h.name);
    const count = Object.values(HeroQA[h.name]).flat().length;
    const row = (id,symbol,label,hint)=>`
      <button class="hero-info ${id}" aria-haspopup="dialog" aria-controls="changes-view">
        ${icon(symbol)}${label}<small>${hint}</small>${icon('chevron')}
      </button>`;
    const footer=heroTiers(h.name)+
      row('hero-history','history','调整记录',changes.length ? changes.length+' 条' : '暂无调整')+
      row('hero-questions','book','Q&A',count+' 问')+
      row('hero-rates','chart','胜率','综合与各身份')+
      `<div class="launch hero-launch"><button class="primary" data-select-hero="${h.name}">自定义模式选用</button></div>`;
    const forms=formsFor(h.name);
    if (h.name==='卡文迪许') {
      const hakuba={...derivedHeroes[h.name][0],skills:h.derived};
      showCardStack(h.name+' · 双人格',[
        heroCard(h,stackNav(h.name,'初始人格',0,2,'张牌')+skillSheet(h,true)+footer),
        heroCard(hakuba,stackNav(hakuba.name,'另一人格',1,2,'张牌')+skillSheet(hakuba),{owner:h})
      ]);
    } else if (h.name==='月光·莫利亚') {
      const zombie={...derivedHeroes[h.name][0],skills:['僵尸']};
      showCardStack(h.name+' · 衍生角色',[
        heroCard(h,stackNav(h.name,'角色',0,2,'张牌')+skillSheet(h)+footer),
        heroCard(zombie,stackNav('衍生角色','源自【入影】',1,2,'张牌')+skillSheet(zombie),{owner:h})
      ]);
    } else if (derivedCards[h.name]) {
      showDerivedCard(h,derivedCards[h.name],footer);
    } else if (h.name==='安普里奥·伊万科夫') {
      const cards=forms.map((form,i)=>formCard({...h,form,gender:form},'',i,forms.length,'激素'));
      showCardStack(h.name+' · 形态',cards,skillSheet(h)+footer);
    } else if (forms.length>1) {
      const sulong=!!sulongBase[h.name];
      const protection=sulong && h.skills.includes('护主');
      const transformed=sulong && {...h,
        skills:h.skills.filter(s=>s!=='月狮').concat(h.derived),
        used:protection ? new Set(['护主']) : undefined
      };
      const cards=forms.map((form,i)=>{
        const source=sulong ? (protection ? '护主' : '觉醒')+(form==='常态' ? '前' : '后') :
          rumbleRanks[form] ? '蓝波 · '+rumbleRanks[form]+' 点' : form==='怪物' ? '第三次蓝波' : '变形';
        const tags=sulong ? h.tags : h.tags.flatMap(tag=>tag==='动物' ? formTags[form] || [tag] : [tag]);
        const copy=sulong
          ? skillSheet(form==='常态' ? h : transformed,true)
          : `<section class="skill-copy">${skillText(form)}</section>`;
        return formCard({...h,form,tags},copy,i,forms.length,source);
      });
      const allSkills=sulong ? '' : `<details class="derived-skills"><summary>全部技能</summary>${skillSheet(h)}</details>`;
      showCardStack(h.name+' · 形态',cards,allSkills+footer);
    } else {
      showCardStack(h.name,[heroCard(h,skillSheet(h)+footer)]);
    }
    panel.querySelector('.hero-history').onclick = ()=>showChanges(h.name);
    panel.querySelector('.hero-questions').onclick = ()=>showQuestions(h.name);
    panel.querySelector('.hero-rates').onclick = ()=>showRates(h);
  }

  const service=document.querySelector('meta[name=community-endpoint]').content;
  const endpoint=location.origin==='https://kimchou825.github.io' && /^https:\/\/[a-z0-9-]+\.netlify\.app\/api\/matches$/.test(service) ? service : '';
  const sharing=Community.reporter(endpoint,()=>localStorage,updateSharing);
  function reportLabel() {
    return sharing.enabled()?'结算后自动上传匿名战绩':'已关闭匿名战绩上传';
  }
  function reportSettings() {
    if (!endpoint) return '';
    return `<details class="report-settings">
      <summary><span data-report-label>${reportLabel()}</span> · 设置</summary>
      <label><input type="checkbox" data-report-enabled ${sharing.enabled()?'checked':''}>参与角色平衡统计</label>
      <small>结算后，通过 Netlify 将随机对局编号、规则版本、胜方和每席的角色、身份、得分和击杀数发送到开发者的私有仓库。公开榜单仅展示汇总统计。关闭后清空待上传记录，已上传的保留。个人战绩照常记录。</small>
      <span role="status" data-report-status></span>
    </details>`;
  }
  function updateSharing() {
    for (const el of document.querySelectorAll('[data-report-label]')) el.textContent=reportLabel();
    for (const input of document.querySelectorAll('[data-report-enabled]')) input.checked=sharing.enabled();
    for (const el of document.querySelectorAll('[data-report-status]')) el.textContent=sharing.status();
  }
  document.addEventListener('change',e=>{
    if (e.target.matches('[data-report-enabled]')) sharing.toggle(e.target.checked);
  });
  window.addEventListener('online',()=>sharing.flush());
  window.addEventListener('storage',()=>{
    if (!sharing.enabled()) sharing.stop();
    updateSharing();
  });
  sharing.flush();

  // A public snapshot never enters the personal journal.
  let isOwner=false, shared=false, summary=null, reportRequest=null, reportError=false;
  const scopes=()=>shared ? {...scopeNames,mine:'玩家座位'} : scopeNames;
  function clearShared() {
    reportRequest?.abort();
    reportRequest=null;
    shared=false;
    summary=null;
    reportError=false;
  }
  async function loadShared() {
    if (!endpoint || reportRequest) return;
    shared=true;
    reportError=false;
    const request=reportRequest=new AbortController();
    const timer=setTimeout(()=>request.abort(),15000);
    showStats();
    try {
      const result=await Community.leaderboard(endpoint,rulesVersion,request.signal);
      if (request===reportRequest) summary=result;
    } catch {
      if (request===reportRequest) reportError=true;
    } finally {
      clearTimeout(timer);
      if (request===reportRequest) {
        reportRequest=null;
        showStats();
      }
    }
  }

  // Only the private sync controls live behind the management URL.
  const manageSync = new URLSearchParams(location.search).get('sync') === '1';

  // Keep the token in this page only unless the user opts in on a trusted device.
  let syncToken='', syncMessage='个人战绩仅存本机', syncing=false, lastSync=0;
  let syncController, syncAgain=false, remembering=false;
  function updateSync() {
    for (const el of document.querySelectorAll('[data-sync-status]')) el.textContent=syncMessage;
    for (const el of document.querySelectorAll('[data-sync-run]')) el.disabled=syncing;
  }
  function syncDialog() {
    modal('GitHub 战绩同步',`<div class="sync-box">
      <p data-sync-status></p>
      ${syncToken ? `<p>进入数据页和对局结算时自动合并。离线时先在本机保存，联网后补传。</p>
        <p>${remembering?'已在此设备记住连接。':'仅本次打开页面期间有效。'}</p>
        <div class="result-links"><button data-disconnect>断开并忘记</button><button data-sync-run>立即同步</button></div>` :
        `<p>手机和电脑使用同一个 GitHub 账号。连接后会把本机全部已结算战绩与该账号的私有仓库双向合并，包含时间、版本、胜方和各座位的角色、身份、得分和击杀数。</p>
        <ol>
          <li>首次使用时<a href="https://github.com/new?name=onepiecekill-stats&amp;visibility=private" target="_blank" rel="noopener noreferrer">创建仓库</a>，取名 <b>onepiecekill-stats</b>，选 Private 并添加 README。</li>
          <li>为本设备<a href="https://github.com/settings/personal-access-tokens/new?name=Canghai-Sync&amp;contents=write" rel="noopener noreferrer" target="_blank">创建细粒度令牌</a>。选 Only select repositories，只选该战绩仓库，将 Contents 设为 Read and write。</li>
        </ol>
        <label for="sync-secret">GitHub 细粒度令牌</label>
        <input id="sync-secret" type="password" autocapitalize="off" spellcheck="false" autocomplete="off" placeholder="github_pat_…">
        <label class="remember"><input id="remember-sync" type="checkbox">在这台私人设备上记住连接</label>
        <p>令牌仅发往 GitHub API。勾选后本机将加密保存，使用此浏览器的人可继续同步。请勿在公共设备上勾选。</p>
        <button class="primary wide" data-sync-run>连接并合并战绩</button>`}
    </div>`);
    updateSync();
    if (endpoint && isOwner) {
      const status=document.createElement('p');
      status.textContent='检查玩家统计服务…';
      panel.querySelector('.sync-box').append(status);
      Community.ready(endpoint).then(ok=>{
        status.textContent=ok?'玩家统计服务已连接。':'玩家统计服务暂不可用。';
      });
    }
  }

  async function syncNow(connect=false) {
    if (syncing) { syncAgain=true; return; }
    const token=connect ? $('sync-secret').value.trim() : syncToken;
    if (!token) {
      if (connect) $('sync-secret').focus();
      return;
    }
    const remember=connect && $('remember-sync').checked;
    if (connect) $('sync-secret').value='';
    syncing=true;
    syncMessage='正在与 GitHub 同步…';
    updateSync();
    const controller=syncController=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),30000);
    try {
      const result=await MatchSync.sync(journal,token,{signal:controller.signal});
      if (syncController!==controller) return;
      lastSync=Date.now();
      syncMessage=`${result.login} · 已同步 ${result.count} 局`;
      if (remember) {
        try { await MatchSync.credential('save',token); remembering=true; }
        catch { syncMessage+='，此设备无法记住连接'; }
      }
      syncToken=token;
      const changed=isOwner!==result.owner;
      isOwner=result.owner;
      if (connect && panel.open && $('sync-secret')) syncDialog();
      if ((changed || result.received) && !shared && gameBoard.hidden && page==='stats') showStats();
    } catch (error) {
      if (syncController!==controller) return;
      syncMessage=error.name==='AbortError' || error instanceof TypeError ?
        '暂时无法连接 GitHub，战绩仍保留在本机。' : error.message;
      if (panel.open && panel.querySelector('[data-sync-run]')) $('content').scrollTop=0;
    } finally {
      clearTimeout(timeout);
      if (syncController===controller) {
        syncing=false;
        syncController=null;
        updateSync();
        if (syncAgain) { syncAgain=false; syncNow(); }
      }
    }
  }
  async function disconnect() {
    syncController?.abort();
    syncController=null;
    syncing=syncAgain=false;
    syncToken='';
    isOwner=false;
    syncMessage='已断开，保留本机和云端战绩。';
    if (gameBoard.hidden && page==='stats') showStats();
    try { await MatchSync.credential('forget'); }
    catch { if (remembering) syncMessage='未能清除设备授权，请在 GitHub 撤销此令牌。'; }
    remembering=false;
    if (panel.open && panel.querySelector('[data-disconnect]')) syncDialog();
    updateSync();
  }
  function refreshCloud() {
    if (syncToken && !syncing && Date.now()-lastSync>15000) syncNow();
  }
  window.addEventListener('online',()=>{ if (syncToken) syncNow(); });
  window.addEventListener('pagehide',()=>{
    playPortraits([]);
    loopCache?.clear();
  });
  window.addEventListener('pageshow',syncPortraits);
  window.addEventListener('online',syncPortraits);
  document.addEventListener('visibilitychange',()=>{
    syncPortraits();
    if (document.visibilityState==='visible') {
      refreshCloud();
      resumePreload?.();
    }
  });
  MatchSync.credential('read').then(token=>{
    if (!token || syncToken || syncing) return;
    syncToken=token;
    remembering=true;
    syncNow();
  }).catch(()=>{ /* Storage may be unavailable in private browsing. */ });

  function showStats() {
    const {records,warning} = shared ? {} : journal.read();
    const options = (key,items)=>Object.entries(items).map(([value,label])=>
      `<option value="${value}" ${String(filters[key])===value?'selected':''}>${label}</option>`).join('');
    archive.innerHTML = `<div class="report-top">
      <strong>${endpoint ? '角色排行榜' : '个人战绩'}</strong><span>已选 <b id="match-count"></b> 局</span>
      <button id="save-report">导出 CSV</button></div>
      ${endpoint?`<div class="report-source" role="group" aria-label="战绩来源">
        <button id="personal" aria-pressed="${!shared}">个人战绩</button>
        <button id="open-shared" aria-pressed="${shared}" ${reportRequest?'disabled':''}>玩家汇总${shared?' ↻':''}</button></div>
        <small id="share-feedback" role="status">${shared && summary ? (reportError?'刷新失败，仍显示上次汇总。点击「玩家汇总」重试。':reportRequest?'正在刷新…':'汇总约每分钟更新，点击「玩家汇总」刷新。'):''}</small>`:''}
      <div class="report-tools">
      ${shared?'':`<select data-filter="mode" aria-label="对局模式">${options('mode',matchModes)}</select>`}
      <select data-filter="scope" aria-label="统计座位">${options('scope',scopes())}</select>
      <select data-filter="limit" aria-label="对局范围">${options('limit',ranges)}</select>
      <select data-filter="minimum" aria-label="最低出场次数">${options('minimum',{1:'出场 ≥ 1 次',5:'出场 ≥ 5 次',10:'出场 ≥ 10 次',30:'出场 ≥ 30 次'})}</select>
      </div>
      <details class="rank-order">
        <summary>调整排序 <span id="order-label"></span></summary>
        <div class="order-options">
          ${filters.order.map((_,i)=>`<label>第 ${i+1} 项
            <select data-priority="${i}">${Object.entries(sortNames).map(([key,name])=>`<option value="${key}">${name}</option>`).join('')}</select>
            </label><button data-direction="${i}"></button>`).join('')}
          <small>上一项相同时，再比较下一项。</small><button id="reset-order">恢复默认</button>
        </div>
      </details>
      <div class="rank-tabs">${rankButtons()}</div>
      <div class="rank-head"><span>排名</span><span>角色</span><span class="stat-count">出场</span><span class="stat-count">胜场</span>
        <button data-sort="rate">胜率</button><button data-sort="score">场均<wbr>得分</button><button data-sort="kills">场均<wbr>击杀</button></div>
      <div id="leaders" aria-live="polite"></div>
      ${warning?`<p class="save-warning">${warning}</p>`:''}
      <p class="report-note">点击指标表头可优先按该项排序，再次点击切换升降序。三项相同时，出场多的排在前面。阵亡队友也计胜。仅统计已记录得分和击杀的对局。</p>
      <details class="report-note scoring"><summary>八人身份局计分规则</summary>
        <p>船长胜利得 4 分，每名存活忠臣再加 2 分。单挑输给内奸得 1 分。</p>
        <p>忠臣胜利得 5 分，每名存活忠臣再加 1 分。船长和忠臣每击杀一名反贼或内奸加 1 分。</p>
        <p>反贼胜利时每人得 3 × 存活反贼数。击杀船长加 2 分，每击杀一名忠臣或内奸加 1 分。</p>
        <p>内奸胜利得 16 分，与船长单挑落败得 8 分，反贼获胜且自己存活得 1 分。每击杀一名忠臣或反贼加 1 分。</p>
        <p>平局计入场次，所有人均不计胜，得 0 分，保留实际击杀数。</p>
        <p>其余情况基础分为 0。分出胜负时，落败方也有击杀加分。击杀数包括误杀其他角色，自身死亡和无来源死亡不计击杀。</p>
      </details>
      <p class="report-note">导出包含榜上角色的四种身份战绩。选择「当前规则版」可排除规则或牌库文件更新前的对局。</p>
      ${shared?'<p class="report-note">最近对局按接收时间选取，含托管对局。数据由客户端提交，供平衡调整参考。</p>':
        '<p class="report-note">「全部模式」包含常规、自定义和旧版未标注的对局。托管对局归入我的座位。清除站点数据会清空本机记录。</p>'}
      ${manageSync ? `<div class="sync-bar"><button id="open-sync"><svg viewBox="0 0 24 24"><path d="M6 18a5 5 0 0 1-1-10 7 7 0 0 1 13 1 4.5 4.5 0 0 1 0 9M9 14l3-3 3 3m-3-3v10"/></svg>GitHub 同步</button>
        <span data-sync-status aria-live="polite"></span></div>` : ''}`;
    if (endpoint) {
      $('personal').onclick=()=>{clearShared(); showStats();};
      $('open-shared').onclick=loadShared;
    }
    if (manageSync) {
      $('open-sync').onclick=syncDialog;
      updateSync();
    }
    const update = ()=>{
      const {role,limit,minimum,scope,order,mode} = filters;
      $('order-label').textContent = order.map(({key,asc})=>sortNames[key]+(asc?'↑':'↓')).join(' › ');
      order.forEach(({key,asc},i)=>{
        archive.querySelector(`[data-priority="${i}"]`).value = key;
        const btn = archive.querySelector(`[data-direction="${i}"]`);
        btn.textContent = asc ? '升序 ↑' : '降序 ↓';
        btn.setAttribute('aria-label',sortNames[key]+(asc?'升序，切换为降序':'降序，切换为升序'));
      });
      for (const btn of archive.querySelectorAll('[data-sort]')) {
        const key = btn.dataset.sort, active = key===order[0].key;
        btn.setAttribute('aria-pressed',active);
        btn.dataset.arrow = active ? (order[0].asc?'↑':'↓') : '';
        btn.setAttribute('aria-label',active ? sortNames[key]+(order[0].asc?'升序，切换为降序':'降序，切换为升序') : '优先按'+sortNames[key]+'排序');
      }
      for (const btn of archive.querySelectorAll('[data-rank]')) btn.setAttribute('aria-pressed',btn.dataset.rank===role);
      if (shared && !summary) {
        $('match-count').textContent='—';
        $('save-report').disabled=true;
        $('leaders').innerHTML=reportError ?
          '<div class="no-games"><strong>暂时无法读取玩家汇总</strong><p>可切换到个人战绩查看本机记录。</p><button class="secondary" id="retry-report">重新加载</button></div>' :
          '<div class="no-games"><strong>正在读取玩家汇总…</strong></div>';
        if (reportError) $('retry-report').onclick=loadShared;
        return;
      }
      const sample = shared ? summary[limit] : journal.select(records,limit,mode);
      $('match-count').textContent = shared ? sample.count : sample.length;
      const data = shared ? sample[scope] : MatchStats.totals(sample,scope);
      const hasRecords = shared ? summary[0].count : records.length;
      const ranking = MatchStats.rank(generals,data,role,minimum,order);
      $('save-report').disabled = !ranking.length;
      $('save-report').onclick = ()=>{
        const file = new Blob(['\uFEFF',MatchStats.csv(ranking,data,roleNames)],{type:'text/csv;charset=utf-8'});
        const link = document.createElement('a');
        link.href = URL.createObjectURL(file);
        const period = limit==='current' ? '规则版'+rulesVersion : ranges[limit];
        link.download = `沧海争锋-${shared?"玩家汇总-":matchModes[mode]+"-"}${roleNames[role]}榜-${scopes()[scope]}-${period}-至少${minimum}次.csv`;
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      };
      $('leaders').innerHTML = ranking.length ? ranking.map(({hero:h,games,wins,...entry},i)=>
        `<button class="rank-row" data-hero="${h.name}">
        <span class="place">${i+1}</span>
        <span class="rank-hero">${h.portrait?`<img src="${portraitSrc(h)}" alt="" loading="lazy">`:''}<span>${h.name}<small>${games} 场 · ${wins} 胜</small></span></span>
        <span class="stat-count">${games}</span><span class="stat-count">${wins}</span>
        <span class="rate">${percent({games,wins})}<i style="--rate:${100*wins/games}%"></i></span>
        <span>${mean(entry,'score')}</span><span>${mean(entry,'kills')}</span>
        </button>`).join('') :
        `<div class="no-games">${icon('history')}<strong>${hasRecords?'暂无符合条件的角色':'还没有已结算的对局'}</strong>
          <p>${hasRecords?'可切换身份或调整筛选条件。':shared?'还没有收到玩家战绩。':'完成第一局后，八名角色的战绩将在这里显示。'}</p>
          <button class="secondary" data-play>${ongoing()?'继续游戏':'开始游戏'}</button></div>`;
    };
    for (const btn of archive.querySelectorAll('[data-sort]')) btn.onclick = ()=>{
      const order = filters.order;
      const i = order.findIndex(item=>item.key===btn.dataset.sort);
      if (i===0) order[0].asc = !order[0].asc;
      else order.unshift(...order.splice(i,1));
      update();
    };
    for (const select of archive.querySelectorAll('[data-priority]')) select.onchange = ()=>{
      const order = filters.order, i = Number(select.dataset.priority);
      const j = order.findIndex(item=>item.key===select.value);
      [order[i],order[j]] = [order[j],order[i]];
      update();
    };
    for (const btn of archive.querySelectorAll('[data-direction]')) btn.onclick = ()=>{
      const item = filters.order[btn.dataset.direction];
      item.asc = !item.asc;
      update();
    };
    $('reset-order').onclick = ()=>{
      filters.order = MatchStats.rankingOrder();
      update();
    };
    for (const btn of archive.querySelectorAll('[data-rank]')) btn.onclick = ()=>{
      filters.role = btn.dataset.rank;
      update();
    };
    for (const select of archive.querySelectorAll('[data-filter]')) select.onchange = ()=>{
      const key = select.dataset.filter;
      filters[key] = key==='scope' || isNaN(Number(select.value)) ? select.value : Number(select.value);
      update();
    };
    update();
  }
  function playFromLobby() {
    if (!ongoing()) return showNew();
    enterBoard();
    render();
    schedule();
    resumePreload?.();
  }
  $('play-game').onclick = playFromLobby;
  $('fresh').onclick = ()=>showNew();
  $('open-tiers').onclick = showTiers;
  $('open-library').onclick = ()=>openLobby('library');
  $('open-stats').onclick = ()=>openLobby('stats');
  $('back-home').onclick = $('go-home').onclick = ()=>openLobby();
  $('switch-page').onclick = ()=>openLobby(page==='library'?'stats':'library');
  $('home-rules').onclick = ()=>showRules();
  archive.onclick = e=>{
    const btn = e.target.closest('button');
    if (btn?.dataset.preview || btn?.dataset.hero) return browseHeroes(btn,archive);
    if (btn?.hasAttribute('data-play')) playFromLobby();
  };
  renderAudio();
  updateMotionSwitch();
  dial();
  openLobby(manageSync ? 'stats' : 'home');
})();
