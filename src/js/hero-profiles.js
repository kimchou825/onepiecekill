'use strict';

// 图鉴与对局共用同一份霸气资料，【霸王】按完整武将名判断翻面范围。
const HeroProfiles = (() => {
  // 按武将版本核对。空串表示暂未确认，新增武将须逐名登记。
  const haki = {
    '光月御田':'见武霸', '马歇尔·D·蒂奇':'见武', '偎取':'见武',

    '唐吉诃德·罗西南迪':'', '文斯莫克·索拉':'', '佩德洛':'见武',
    '波特卡斯·D·露玖':'', '贝尔梅尔':'', '希鲁鲁克':'', '乙姬':'见',
    '蒙布朗·诺兰度':'', '费舍尔·泰格':'', '霜月康家':'',

    '夏洛特·布蕾':'', '夏洛特·蒙多尔':'', '田中先生':'', '佩罗娜':'',
    '布鲁诺':'见武', '布鲁克':'', '卡彭·贝基':'', '特拉法尔加·罗':'见武',
    '赛尼奥尔·皮克':'', '光月时':'',

    '布鲁克【灵魂之王】':'', '小紫':'', '南子':'', '狂死郎':'见武', '黑炭大蛇':'',
    '加洛特【月狮】':'', '贝克慕斯【月狮】':'见武', '贝波【月狮】':'',
    '犬岚【月狮】':'见武', '猫蝮蛇【月狮】':'见武',

    '杰伊戈路西亚·萨坦圣':'见霸',

    '托尼·托尼·乔巴':'', '战国':'见武霸', '牛鬼丸':'', '蒙奇·D·路飞【五档】':'见武霸',

    '雷藏':'见武', '福禄寿':'', '缇娜':'',

    // 成年艾斯计入《episode A》中的见闻色。兄弟团圆路飞按两年前展示。
    '波特卡斯·D·艾斯':'见武霸', '萨博':'见武', '蒙奇·D·路飞':'霸',

    '艾斯【少年】':'霸', '蒙奇·D·路飞【顶上战争】':'霸', '爱德华·纽盖特':'见武霸',
    '斯库亚德':'', '蒙奇·D·卡普':'见武霸', '卡利·达旦':'',

    '荒牧':'见武', '宾兹':'', '巴伦大男爵&莉莉康乃馨':''
  };

  // A partially released pack lists its playable heroes first, then its previews.
  const previewPacks = [
    {name:'幻',heroes:[
      {name:'偎取', alias:'雄狮', faction:'幻', baseHp:4, gender:'男', ability:'打',
        tags:['人类','CP'], keywords:['幻·偎取','4.10']}
    ]},
    {name:'生命游行',heroes:[
      {name:'南子', portrait:'assets/generals/toko.jpg', alias:'见习游女', faction:'民', baseHp:4, gender:'女', rarity:'普通', ability:'知',
        tags:['和之国','人类','SMILE']},
      {name:'狂死郎', portrait:'assets/generals/kyoshiro.jpg', alias:'睡眠狂死郎', faction:'民', baseHp:4, gender:'男', rarity:'史诗', ability:'斩',
        tags:['和之国','人类']},
      {name:'黑炭大蛇', portrait:'assets/generals/orochi.jpg', alias:'黑炭将军', faction:'民', baseHp:8, gender:'男', rarity:'稀有', ability:'知',
        tags:['和之国','黑炭家','大蛇','人类','能力者']},
      {name:'加洛特【月狮】', portrait:'assets/generals/carrot_sulong.jpg', alias:'王之鸟', faction:'民', baseHp:3, gender:'女', rarity:'稀有', ability:'特',
        tags:['毛茸茸公国','火枪队','毛皮族']},
      {name:'贝克慕斯【月狮】', portrait:'assets/generals/pekoms_sulong.jpg', alias:'神秘慕斯', faction:'贼', baseHp:4, gender:'男', rarity:'稀有', ability:'打',
        tags:['毛皮族','能力者']},
      {name:'贝波【月狮】', portrait:'assets/generals/bepo_sulong.jpg', alias:'贝宝', faction:'贼', baseHp:4, gender:'男', rarity:'稀有', ability:'打',
        tags:['心脏海贼团','毛皮族']},
      {name:'犬岚【月狮】', portrait:'assets/generals/inuarashi_sulong.jpg', alias:'白昼之王', faction:'民', baseHp:3, gender:'男', rarity:'史诗', ability:'斩',
        tags:['毛茸茸公国','赤鞘九侠','毛皮族']},
      {name:'猫蝮蛇【月狮】', portrait:'assets/generals/nekomamushi_sulong.jpg', alias:'黑夜之王', faction:'民', baseHp:3, gender:'男', rarity:'史诗', ability:'斩',
        tags:['毛茸茸公国','赤鞘九侠','毛皮族']}
    ]},
    {name:'噩梦降临',after:'生命游行',heroes:[
      {name:'杰伊戈路西亚·萨坦圣', alias:'科学防卫武神', faction:'政', baseHp:3, gender:'男',
        tags:['五老星','天龙人','深深海契约','人类','能力者']}
    ]},
    {name:'永恒青绿',after:'答案回答',heroes:[
      {name:'荒牧', portrait:'assets/generals/aramaki.jpg', alias:'绿牛', faction:'军', baseHp:3, gender:'男', rarity:'史诗', ability:'特',
        tags:['海军','大将','人类','能力者']},
      {name:'宾兹', portrait:'assets/generals/binz.jpg', alias:'茂盛忍者', faction:'军', baseHp:4, gender:'男', ability:'特',
        tags:['FILM','新生海军','人类','能力者'], keywords:['宾滋']},
      {name:'巴伦大男爵&莉莉康乃馨', alias:'永恒的狂欢', faction:'贼', baseHp:4, ability:'射/特',
        tags:['FILM','狂欢岛','原红箭海贼团','人类','植物']}
    ]}
  ];

  const hasConquerorHaki = name => !!haki[name]?.includes('霸');
  return {haki,previewPacks,hasConquerorHaki};
})();

if (typeof module !== 'undefined') module.exports = HeroProfiles;
