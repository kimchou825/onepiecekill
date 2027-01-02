'use strict';

// 图鉴与对局共用同一份霸气资料，【霸王】按完整角色名判断翻面范围。
const HeroProfiles = (() => {
  // 按剧情时期和形态核对角色拥有的霸气，无须在该形态下实际使用。空串表示暂未确认。
  const haki = {
    '光月御田':'见武霸', '马歇尔·D·蒂奇':'见武', '偎取':'见武', '利莫西弗·麒麟戈姆圣':'见', 'XXX的MMA':'', '蛋蛋男爵':'见武',

    '唐吉诃德·罗西南迪':'', '文斯莫克·索拉':'', '佩德洛':'见武',
    '波特卡斯·D·露玖':'', '贝尔梅尔':'', '希鲁鲁克':'', '乙姬':'见',
    '蒙布朗·诺兰度':'', '费舍尔·泰格':'', '霜月康家':'',

    '夏洛特·布蕾':'', '夏洛特·蒙多尔':'', '田中先生':'', '佩罗娜':'',
    '布鲁诺':'见武', '布鲁克':'', '卡彭·贝基':'', '特拉法尔加·罗':'见武',
    '赛尼奥尔·皮克':'', '光月时':'',

    '布鲁克【灵魂之王】':'', '小紫':'', '户子':'', '狂死郎':'见武', '黑炭大蛇':'',
    '加洛特【月狮】':'', '贝克慕斯【月狮】':'见武', '贝波【月狮】':'',
    '犬岚【月狮】':'见武', '猫蝮蛇【月狮】':'见武',

    '杰伊戈路西亚·萨坦圣':'见霸', '安普里奥·伊万科夫':'', '哗哗【MMA】':'', '噩梦路飞':'霸', '月光·莫利亚':'', '僵尸':'',
    // 《生命卡》0849 将两个人格记在同一张卡上，图鉴共用其霸气资料。
    '卡文迪许':'见武', '白马':'见武',
    '托特姆吉卡':'', '乌塔':'', '拉斐特':'', '赞高':'',

    '乌索普【东海】':'', '龙爷':'', '娜美【新世界】':'', '宙斯':'', '河松':'见武',
    'X·德雷克':'见武', '夏洛特·克力架':'见武', '夏洛特·斯特隆':'', '马尔科':'见武', '贝尔':'',

    '托尼·托尼·乔巴':'', '战国':'见武霸', '牛鬼丸':'', '蒙奇·D·路飞【五档】':'见武霸',

    '雷藏':'见武', '福禄寿':'', '日奈':'',

    // 成年艾斯计入《episode A》中的见闻色。兄弟团圆路飞按两年前展示。
    '波特卡斯·D·艾斯':'见武霸', '萨博':'见武', '蒙奇·D·路飞':'霸',

    '艾斯【少年】':'霸', '蒙奇·D·路飞【顶上战争】':'霸', '爱德华·纽盖特':'见武霸',
    '斯库亚德':'', '蒙奇·D·卡普':'见武霸', '卡利·达旦':'',

    '荒牧':'见武', '宾兹':'', '巴伦大男爵&莉莉康乃馨':'',

    '摩根斯':'', '斯潘达姆':'', '山治【阿拉巴斯坦】':'',

    '小玉':'', '香克斯【风车村】':'霸', '巴索罗缪·大熊':'见武',

    '夏莉夫人':'', '巴兹尔·霍金斯':'见武', '夏洛特·卡塔库栗':'见武霸',

    '贝加庞克':'', '加林圣':'', '艾尼路【月球】':'见', '普罗米修斯':'', '藤虎':'见武', '帕帕古':'',

    // 索隆的霸王色留到艾尔巴夫篇再标注。
    '索隆':'见武', '释迦':'', '乌尔基':'',

    '乔艾莉·波妮':'武', '砂糖':'', '艾恩':''
  };

  const cavendish = {
    faction:'贼', gender:'男', ability:'斩', tags:['德雷斯罗萨','俊美海贼团','超新星','草帽大船团','人类']
  };

  // A partially released pack lists its playable heroes first, then its previews.
  const previewPacks = [
    {name:'幻',heroes:[
      {name:'利莫西弗·麒麟戈姆圣', alias:'梦境具现人', faction:'幻', baseHp:3, gender:'男', ability:'特',
        tags:['神之骑士团','天龙人','人类','深海契约','能力者'], keywords:['幻·利莫西弗·麒麟戈姆圣']},
      {name:'蛋蛋男爵', faction:'幻', gender:'男', tags:['长腿族'], keywords:['幻·蛋蛋男爵']}
    ]},
    {name:'噩梦降临',after:'生命游行',heroes:[
      {name:'托特姆吉卡', portrait:'assets/generals/tot_musica.png', formUnit:'阶段', alias:'禁断之歌', faction:'民', baseHp:1, gender:'无性别', ability:'特',
        tags:['FILM','艾蕾吉亚王国','魔王'], keywords:['Tot Musica']},
      {name:'乌塔', portrait:'assets/generals/uta.png', alias:'红发歌姬', faction:'民', baseHp:4, gender:'女', ability:'特',
        tags:['FILM','原红发海贼团','艾蕾吉亚王国','音乐岛','能力者','人类'], keywords:['Uta']},
      {name:'拉斐特', portrait:'assets/generals/laffitte.jpg', alias:'魔鬼保安官', faction:'贼', baseHp:4, gender:'男', ability:'打',
        tags:['黑胡子海贼团','能力者','人类']},
      {name:'赞高', portrait:'assets/generals/jango.png', alias:'催眠师', faction:'贼', baseHp:4, gender:'男', ability:'特',
        tags:['东海','黑猫海贼团','西罗布村','人类'], keywords:['强高','Jango']}
    ]},
    {name:'破壳新生',after:'噩梦降临',heroes:[
      {name:'乌索普【东海】', alias:'乌索普船长', faction:'民', baseHp:3, gender:'男', ability:'射',
        tags:['西罗布村','乌索普海贼团','人类','东海']},
      {name:'龙爷', alias:'千年龙', faction:'民', baseHp:4, gender:'男', ability:'知',
        tags:['动物','东海','军舰岛']},
      {name:'娜美【新世界】', faction:'贼', gender:'女', tags:['人类']},
      {name:'宙斯', faction:'贼', gender:'男', tags:['霍米兹']},
      {name:'河松', faction:'民', gender:'男', tags:['鱼人']},
      {name:'X·德雷克', faction:'军', gender:'男', tags:['人类']},
      {name:'夏洛特·克力架', faction:'贼', gender:'男', tags:['人类']},
      {name:'夏洛特·斯特隆', faction:'贼', gender:'女', tags:['人类','长腿族']},
      {name:'马尔科', faction:'贼', gender:'男', tags:['人类']},
      {name:'贝尔', faction:'民', gender:'男', tags:['人类']}
    ]},
    {name:'电波讯号',after:'永恒青绿',heroes:[
      {name:'摩根斯', portrait:'assets/generals/morgans.png', alias:'大新闻', faction:'民', baseHp:3, gender:'男', ability:'知',
        tags:['世界经济新闻社','记者','人类','能力者']},
      {name:'斯潘达姆', alias:'CP9司令长官', faction:'政', baseHp:4, gender:'男', ability:'斩', tags:['CP','人类']},
      {name:'山治【阿拉巴斯坦】', alias:'黑足', faction:'贼', baseHp:4, gender:'男', ability:'打',
        tags:['草帽一伙','阿拉巴斯坦','人类']}
    ]},
    {name:'天赐礼物',after:'电波讯号',heroes:[
      {name:'小玉', faction:'民', gender:'女', tags:['人类']},
      {name:'香克斯【风车村】', faction:'贼', gender:'男', tags:['人类']},
      {name:'巴索罗缪·大熊', faction:'革', gender:'男', tags:['人类','巴卡尼亚族']}
    ]},
    {name:'人生之问',after:'天赐礼物',heroes:[
      {name:'夏莉夫人', faction:'民', gender:'女', tags:['人鱼']},
      {name:'巴兹尔·霍金斯', faction:'贼', gender:'男', tags:['人类']},
      {name:'夏洛特·卡塔库栗', faction:'贼', gender:'男', tags:['人类']}
    ]},
    {name:'宛如星辰',after:'人生之问',heroes:[
      {name:'贝加庞克', faction:'政', gender:'男', tags:['人类']},
      {name:'加林圣', faction:'政', gender:'男', tags:['人类']},
      {name:'艾尼路【月球】', faction:'民', gender:'男', tags:['空岛人']},
      {name:'普罗米修斯', faction:'贼', gender:'男', tags:['霍米兹']},
      {name:'藤虎', faction:'军', gender:'男', tags:['人类']},
      {name:'帕帕古', faction:'民', gender:'男', tags:['动物']}
    ]},
    {name:'娑婆世界',after:'宛如星辰',heroes:[
      {name:'索隆', faction:'贼', gender:'男', tags:['人类'], keywords:['罗罗诺亚·索隆']},
      {name:'释迦', faction:'政', gender:'男', tags:['机器人']},
      {name:'乌尔基', faction:'贼', gender:'男', tags:['空岛人']}
    ]},
    {name:'永恒青春',after:'娑婆世界',heroes:[
      {name:'乔艾莉·波妮', faction:'贼', gender:'女', tags:['人类']},
      {name:'砂糖', faction:'贼', gender:'女', tags:['人类']},
      {name:'艾恩', faction:'军', gender:'女', tags:['人类']}
    ]}
  ];

  // 图鉴允许连续预告，选将和战绩仍沿用已开放的包序。
  function libraryPackNames(packs) {
    const names=[...packs];
    for (const {name,after} of previewPacks) {
      if (!after || names.includes(name)) continue;
      const index=names.indexOf(after);
      if (index!==-1) names.splice(index+1,0,name);
    }
    return names;
  }

  // 衍生角色仅供所属角色的图鉴详情使用，不进入扩展包或选将名单。
  const derivedHeroes = {
    '利莫西弗·麒麟戈姆圣': [
      {name:'XXX的MMA', faction:'政', baseHp:1, ability:'特', tags:['怪物']}
    ],
    '月光·莫利亚': [
      {name:'僵尸', portrait:'assets/generals/zombie.png', faction:'贼', baseHp:3, gender:'无性别', ability:'特', tags:['僵尸']}
    ],
    '卡文迪许': [
      {...cavendish, name:'白马', portrait:'assets/generals/hakuba.png', alias:'隆美尔的镰鼬', baseHp:4, isForm:true}
    ]
  };

  // 衍生牌只在详情中叠放，不计入角色形态。
  const derivedCards = {
    '偎取': {name:'生命归还',source:'归还'}
  };

  // 键的顺序即图鉴翻牌顺序。null 沿用角色原图，不重复内嵌离线资源。
  const portraitForms = {
    '托特姆吉卡': {
      第一阶段:null,
      第二阶段:'assets/generals/tot_musica_2.png',
      第三阶段:'assets/generals/tot_musica_3.png'
    },
    '安普里奥·伊万科夫': {
      人妖:null,
      男:'assets/generals/ivankov_male.jpg',
      女:'assets/generals/ivankov_female.jpg'
    },
    '托尼·托尼·乔巴': {
      人兽:null,
      人类:'assets/generals/chopper_human.jpg',
      兽类:'assets/generals/chopper_beast.jpg',
      重量:'assets/generals/chopper_heavy.jpg',
      跳跃:'assets/generals/chopper_jump.jpg',
      毛皮:'assets/generals/chopper_guard.jpg',
      腕力:'assets/generals/chopper_arm.jpg',
      头脑:'assets/generals/chopper_brain.jpg',
      鹿角:'assets/generals/chopper_horn.jpg',
      脚力:'assets/generals/chopper_walk.jpg',
      怪物:'assets/generals/chopper_monster.jpg'
    }
  };
  const sulongBase = {
    '加洛特【月狮】':'assets/generals/carrot.jpg',
    '贝克慕斯【月狮】':'assets/generals/pekoms.jpg',
    '贝波【月狮】':'assets/generals/bepo.jpg',
    '犬岚【月狮】':'assets/generals/inuarashi.jpg',
    '猫蝮蛇【月狮】':'assets/generals/nekomamushi.jpg'
  };
  function formsFor(name) {
    if (sulongBase[name]) return ['常态','月狮'];
    // 白马是卡文迪许的另一人格，既是衍生角色也算自身形态。莫利亚的僵尸仅算衍生角色。
    const forms = derivedHeroes[name]?.filter(h=>h.isForm);
    if (forms?.length) return [name,...forms.map(h=>h.name)];
    return Object.keys(portraitForms[name] || {});
  }
  const initialHpFor = h => h.initialHp ?? h.baseHp;

  function matchesHaki(marks,power) {
    if (power==='any') return !!marks;
    if (power==='none') return !marks;
    return !power || marks.includes(power);
  }

  // 只拆分图鉴选项，技能判定和多种族角色仍共用原始标签。
  const raceTags = ['人类','鱼人','人鱼','毛皮族','巴卡尼亚族','长腿族','空岛人','机器人','动物','植物','霍米兹','MMA','魔王','怪物','僵尸'];
  function libraryTagGroups(heroes) {
    const all = new Set(heroes.flatMap(h=>h.tags));
    const races = raceTags.filter(race=>all.has(race));
    const tags = [...all].filter(tag=>!raceTags.includes(tag)).sort((a,b)=>a.localeCompare(b,'zh-CN'));
    return {races,tags};
  }

  function matchesLibraryProfile(h,{faction,ability,race,tag,excludeTag,haki:power,gender,hp,form}={}) {
    if (faction && h.faction!==faction) return false;
    if (ability && !h.ability?.split('/').includes(ability)) return false;
    if (race && !h.tags.includes(race)) return false;
    if (tag && !h.tags.includes(tag)) return false;
    // 空标签表示预告资料待补，无法确认是否排除了指定标签。
    if (excludeTag && (!h.tags.length || h.tags.includes(excludeTag))) return false;
    if (!matchesHaki(haki[h.name] || '',power)) return false;
    if (gender && gender!==(h.gender || 'unknown')) return false;
    if (hp?.startsWith('max:')) {
      if (h.baseHp!==Number(hp.slice(4))) return false;
    } else if (hp && hp!==String(initialHpFor(h) ?? 'unknown')) return false;
    if (form && form!==(formsFor(h.name).length>1 ? 'multi' : 'single')) return false;
    return true;
  }

  // 对局获得的霸气只补充当前角色的显示，不改动图鉴资料。
  function hakiFor({name,tags}) {
    const base=haki[name] || '';
    return [['见','见闻色'],['武','武装色'],['霸','霸王色']]
      .filter(([mark,tag])=>base.includes(mark) || tags?.includes(tag)).map(([mark])=>mark).join('');
  }

  function portraitForm({name,form,rumble,gender}) {
    // 图鉴与预载可指定形态，牌桌上的伊万科夫随当前性别换图。
    return name==='安普里奥·伊万科夫' ? form || gender : rumble || form;
  }

  // 静图按卡面实际可见区域保留 512 像素宽，补偿 CSS 取景和动图对齐的缩放。
  const previewScale = {
    nightmare_luffy:1, jango:1, moria:1, zombie:1, cavendish:1, hakuba:1,
    tot_musica:1.62, tot_musica_2:1.2, tot_musica_3:1.16, uta:1.08, laffitte:1.65, morgans:1
  };
  function previewSpec(file,version) {
    const scale = previewScale[file.replace(/\.[^.]+$/,'')];
    if (!scale) return {width:360,quality:84,version};
    const width = Math.ceil(512*scale), quality = 90;
    // 取景或编码参数变化时只刷新预览，原画和动图仍可用原缓存。
    return {width,quality,version:version+'-'+width+'-'+quality};
  }

  function portraitFor(hero) {
    const {name,portrait,form,skills,darkWaterSkills,tankSkills}=hero;
    if (sulongBase[name]) {
      // 图鉴指定形态。对局里临时封技不改变外形，失去月神后恢复常态。
      const awakened = form ? form==='月狮' : (darkWaterSkills || tankSkills || skills)?.includes('月神');
      return awakened ? portrait : sulongBase[name];
    }
    // 蓝波期间保留了基础形态，临时形态没有专属立绘时仍使用原图。
    return portraitForms[name]?.[portraitForm(hero)] || portrait;
  }

  // 离线包将立绘路径替换为 data URL，按形态区分动图，不依赖文件名。
  function portraitLoopKey(hero) {
    if (portraitFor(hero)===hero.portrait) return hero.name;
    const form = sulongBase[hero.name] ? '常态' : portraitForm(hero);
    return hero.name+'·'+form;
  }

  // 只响应获得形态的公开事件。普通技能同名或判定未成功时不播放。
  function transformationFor(p,label) {
    if (p.name==='托尼·托尼·乔巴' && label && label===(p.rumble || p.form)) {
      if (label==='怪物') return {theme:'monster',title:label,caption:'乔巴'};
      return {theme:p.rumble?'rumble':'blossom',title:label,caption:'乔巴'};
    }
    if (sulongBase[p.name]) {
      const name=p.name.split('【')[0];
      if (label==='月落' && !p.skills.includes('月神')) {
        return {theme:'moon',title:'月落',caption:name,waning:true};
      }
      if ((label==='月狮' || label==='护主') && p.skills.includes('月神')) {
        return {theme:'moon',title:'月狮',caption:name};
      }
    }
  }

  // Room 和暗水的焦点是标记持有者和被封技者，不能按焦点角色的技能判断。
  function skillEffectFor(label,ownerName) {
    const who=ownerName?.split('&')[0].split('·').at(-1);
    switch (label) {
      case 'Room': return {theme:'room',title:'手术',caption:who || '罗'};
      case '门门': return {theme:'door',title:label,caption:who || '布鲁诺'};
      case '暗水': return {theme:'vortex',title:label,caption:who || '蒂奇'};
      case '烹刑': return {theme:'pyre',title:label,caption:who || '光月御田'};
      case '森森': return {theme:'forest',title:label,caption:who || '荒牧'};
    }
  }

  const hasConquerorHaki = name => !!haki[name]?.includes('霸');
  return {haki,cavendish,previewPacks,libraryPackNames,derivedHeroes,derivedCards,hasConquerorHaki,portraitFor,previewSpec,portraitForms,sulongBase,transformationFor,skillEffectFor,
    hakiFor,portraitForm,portraitLoopKey,formsFor,initialHpFor,libraryTagGroups,matchesLibraryProfile};
})();

if (typeof module !== 'undefined') module.exports = HeroProfiles;
