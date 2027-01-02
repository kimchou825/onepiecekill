'use strict';

// A turn is a generator. Each yield is either a public event or a decision
// for one seat. The browser and the simulation tests drive the same rules.
const ZhuLu = (() => {
  const roles = {
    主: { name: '船长', goal: '存活并消灭全部反贼和内奸。' },
    忠: { name: '忠臣', goal: '保护船长，协助消灭全部反贼和内奸。' },
    反: { name: '反贼', goal: '击败船长，防止内奸独自取胜。' },
    内: { name: '内奸', goal: '除掉其他人，最后与船长单挑并取胜。' }
  };
  const identities = [...'主忠忠反反反反内'];
  const skillOptions = {
    筹款: ['恢复一个已使用的限定技的一次使用机会','恢复一个已失去的技能','增加一点体力上限并回复一点体力','摸两张牌'],
    魂汲: ['回复一点体力。','将此次伤害改为体力流失。'],
    鼓舞: ['回复一点体力','摸2张牌','本回合下一次造成的伤害+1'],
    感化: ['取消此伤害，然后回复一点体力','取消此伤害，然后摸两张牌','失去一点体力','弃置两张手牌']
  };
  const formTags = {人兽:['动物','人类'],人类:['人类'],兽类:['动物']};
  const forms = Object.keys(formTags);
  const rumbleRanks = {重量:'A/2',跳跃:'3/4',毛皮:'5/6',腕力:'7',头脑:'8/9',鹿角:'10/J',脚力:'Q/K'};
  const rumbleByRank = new Map(Object.entries(rumbleRanks).flatMap(([name,ranks])=>
    ranks.split('/').map(rank=>[rank,name])));
  const rumbleSkill = card => rumbleByRank.get(String(card.rank)==='1' ? 'A' : String(card.rank));
  const phaseSkills = ['镜镜','蓝波','重量','鹿角','炸弹'];
  const autumnBlade = {
    range:3,
    text:'当你使用【杀】时，你可以丢弃一张武器牌或两张手牌，令此【杀】伤害+1。若如此做，响应此【杀】需要两张【闪】。'
  };
  const reviveNote = '\n※复活：复原角色牌，恢复所有体力并摸3张牌。';
  const restNote = '\n※休整状态：在你的下个回合开始前，你无法使用或打出手牌，你不会成为其他角色使用的手牌或技能的目标。';
  const skills = {
    白马:'锁定技，你的回合开始时，若你存在控制效果，复原你的角色牌，并作为白马登场。',
    公子:'锁定技，当女性角色使用牌指定你为唯一目标时，你摸一张牌。',
    圆桌:'锁定技，你计算与距离你最远的角色的距离为1。',
    俊美:'锁定技，回合结束时，你翻面，当你从翻面状态变为正常状态时，复原你的角色牌，并作为卡文迪许登场。',
    屠戮:'锁定技，如果可以，你的所有指定单目标的非装备牌需要选择第二个目标。',
    极剑:'锁定技，你的摸牌阶段开始前，摸牌至体力上限。然后将你手牌中所有的普通【杀】变为刺【杀】。',
    影切:'当你对一名角色造成伤害后，你令其进行判定，你可以弃置一张和判定牌花色相同的牌，若如此做，你夺走该角色的影子，被偷走影子的角色获得“失影”标记和技能“失影”（你无法对拥有“失影”标记的角色发动此技能）。',
    入影:'当有一名角色阵亡后，你可以将一个影子塞入他的身体，作为僵尸登场，僵尸默认携带影子主人的技能。',
    影影:'锁定技，当你受到伤害后，你从三个已经开放角色中选择一个获得他的影子（不会是场上的角色），当你死亡后归还所有影子。',
    颓萎:'领袖技，僵尸不会对场上其他含“恐怖三桅帆船海贼团”标签的角色造成伤害。当僵尸触发恢复体力时，你可以选择令场上其他含“恐怖三桅帆船海贼团”标签的角色恢复一点体力。',
    僵尸:'锁定技：\n①当你加入战场时，莫利亚需选择一名角色，所有僵尸会优先攻击此角色。\n②当你受到火焰伤害后，你死亡。\n③当莫利亚死亡后，你死亡。\n④你无法恢复体力。\n⑤你死亡后，若场上存在你的影子主人，其失去“失影”标记和“失影”技能。',
    失影:'锁定技：\n①当你受到火焰伤害后，你死亡。\n②你的其他锁定技失效。\n③当你对莫利亚造成伤害后，若其拥有你的影子，你失去“失影”标记和“失影”技能，对应僵尸阵亡。',
    百影:'锁定技。\n①你初始拥有1个“影”标记，你的体力上限等于你拥有“影”标记的十分之一（向上取整），当你的体力上限因“影”标记的变化而增加时，你回复一点体力。\n②当有角色弃置手牌时，你获得两倍数量的“影”标记；当有其他角色阵亡后，你获得对应其生命上限数量的“影”标记。\n③若你没有“影”标记，你死亡。',
    念力:'锁定技，你没有判定区。',
    灌体:'觉醒技，当你的“影”标记数首次达到或超过100时，你回复所有体力，失去技能“念力”，获得技能“暴风”“剑师”“暴走”。',
    暴风:'限定技，弃牌阶段结束后，你可以将手牌摸至体力上限，然后获得一个额外回合。此额外回合内，你的“影”标记数不会小于1。',
    剑师:'当一张武器牌置入你的装备区后，你可以移去10枚“影”标记，然后进行一次判定。你可以将此判定牌当作一张不计入使用次数的刺【杀】使用。',
    暴走:'锁定技，每当你使用或打出一张手牌后，你失去等同于此牌点数的“影”标记。',
    梦魇:'锁定技，你造成的非属性伤害改为体力流失；每回合限一次，当有角色失去体力后，你摸一张牌。你对标签为”天龙人”的伤害+1。',
    天洪:'当你使用【杀】指定其他角色时，你可以进行判定，若结果为黑色，令其获得一枚”雨”标记。',
    暴雨:'锁定技，你免疫火焰伤害，当一名角色受到雷属性伤害后，若其有“雨”标记，所有座次与之相连的含“雨”标记的角色失去1点体力。然后这些角色失去一枚“雨”标记。',
    人妖:'锁定技，你的初始性别视为“人妖”。“人妖”免疫所有与性别有关的效果，也无法触发这些效果。当你改变性别时，你摸一张牌。',
    激素:'出牌阶段开始时，你从“人妖”“男”“女”中选择一个作为自己的性别。每回合限一次，当你受到其他角色造成的伤害或对其他角色造成伤害时，你可以进行一次判定。若对方为男性，判定为红色则将其性别改为“女”，为黑色则再判定一次。若第二次判定为红色，将牌堆、弃牌堆或场上的一张【女装】置入其装备区。若为黑色，其获得一枚“炼”标记。若对方为女性且判定为黑色，则将其性别改为“男”。',
    桃色:'锁定技，当其他角色的性别由“男”变为“女”时，其弃置一张牌。由“女”变为“男”时，你摸一张牌。若此时你的性别为“人妖”，则效果翻倍。',
    试炼:'锁定技，当任意一名其他男性角色的”炼”标记等于场上女性角色的数量，其获得技能”月步”以及”见闻色”和”武装色”。并免疫性别转化效果（若不满足则消失）。',
    月步:'锁定技，你计算与其他角色的距离-1，其他角色计算与你的距离+1。',
    契约:'锁定技，当你濒死时，除非伤害来源拥有霸王色霸气，否则你回复所有体力。',
    恶梦:'出牌阶段，你可以弃置一张手牌，令一名有“广播”标记的其他角色失去“广播”标记和技能“广播”。若如此做，其从牌堆或弃牌堆中获得一张【毒】。',
    革职:'锁定技，当你成为其他角色使用牌的唯一目标时，此牌结算后，若当前为其出牌阶段，其结束此阶段。然后其获得“广播”标记和技能“广播”，摸X张牌，本回合手牌上限+X。（X为场上存活的“政”势力角色数+1）当场上除你以外的所有角色均有“广播”标记时，你失去“契约”和“革职”。',
    牛鬼:'锁定技，出牌阶段你可以重铸【毒】，你免疫【毒】的负面效果。你于弃牌阶段外因弃置而失去的牌均视为【毒】（死亡后失效）。',
    广播:'锁定技，当你使用牌指定唯一目标时，若其没有“广播”标记，其摸一张牌，并从牌堆或弃牌堆中获得一张【毒】，然后获得“广播”标记。',
    归还:'锁定技，游戏开始时，将6张【生命归还】洗入牌库。你修改你的【生命归还】，当有角色使用【生命归还】时，你摸一张牌。',
    逃亡:'锁定技，“政”势力的角色计算与你的距离+1。当你在回合外受到伤害后，你获得一张【生命归还】，然后令伤害来源摸X张牌并翻面，其本回合手牌上限+X。（X为你已损失的体力值）',
    筹款:'锁定技，当你死亡时，击杀你的角色失去全部技能，然后你选择一名除击杀者以外的角色，令其从以下合法选项中选择一项：',
    吞食:'锁定技，当你杀死其他角色后，你获得其所有技能。',
    重现:'出牌阶段限一次，你可以弃置一张牌，然后从游戏所有技能中随机获得一个。（不含场上已有技能）',
    暴食:'锁定技，每轮开始时，若你上一轮未发动过“吞食”，则你随机失去一个你获得的技能。',
    交易:'摸牌阶段开始时，你可以多摸X张牌，若如此做，本回合你的手牌上限-X。（X为你当前的体力值）',
    执念:'当你失去一个技能时，你摸一张牌。',
    茂盛:'锁定技，你免疫传导伤害、雷电伤害以及（射）能力的角色使用普通【杀】造成的伤害。（斩）能力的角色使用普通【杀】对你造成的伤害和你受到的火焰伤害+1。',
    蔓生:'出牌阶段开始时，你可以指定X-1名其他角色为目标，并亮出牌堆顶存活人数张牌，这些角色依次获得其中一张（X为全场势力数）。',
    光合:'锁定技，你于摸牌阶段摸到的牌获得“芽”标记，这些牌不计入手牌上限。当牌库完成一次洗牌后，这些牌失去“芽”标记。',
    再生:'当带有“芽”标记的牌不因你的操作进入弃牌堆时，你获得此牌。',
    森森:'限定技，出牌阶段或你进入濒死状态时，你可以将体力回复至上限，然后失去其他所有技能。',
    魅惑:'出牌阶段限一次，你可以将一张手牌交给一名男性角色，然后其可以交给你至少一张牌。若此时你的手牌数不大于体力上限，则其失去一点体力。',
    好色:'锁定技，你对女性角色造成的伤害+1，女性角色对你造成的伤害+1。',
    八岐:'锁定技，当你使用牌时，进行一次判定，若点数小于你当前体力值的两倍，则令这张牌无效，然后你获得此判定牌。',
    大蛇:'锁定技，你的手牌上限等于你的体力上限。',
    假死:'出牌阶段，你可以失去一点体力，若如此做，直到你的下个回合开始时，你失去技能“八岐”，“大蛇”。',
    黑炭:'船长技，若场上存在其他含“黑炭家”标签的角色，你失去技能“八岐”，“大蛇”。',
    仁义:'锁定技，封锁技，其他角色无法对你使用【借刀杀人】，当你使用【万箭齐发】或【南蛮入侵】时，可以选择一名其他角色，取消其成为【万箭齐发】或【南蛮入侵】的目标。',
    龟龟:'锁定技，若你有护甲，你免疫属性伤害。当你受到伤害时，若伤害值大于1，你可以令此伤害值-1，或于此伤害结算后获得等同于此伤害值的护甲。',
    瞭望:'出牌阶段限一次，你可以选择查看一名其他角色的X张手牌。（X为你的剩余体力值）。',
    电气:'锁定技，你的雷【杀】可指定的目标数+1，你使用普通【杀】造成的所有伤害均视为雷电伤害。',
    求药:'游戏开始前，将牌堆顶的第一张牌正面朝上置于你的角色牌上。出牌阶段限一次，你可以翻开牌堆顶的第一张牌并替换角色牌上的牌。每次替换后，若可以，视为你使用一张与新牌同名的虚拟牌，此牌没有次数限制。',
    护主:'限定技，当有其他角色进入濒死状态时，你可以弃置所有手牌并摸X张牌，令其回复一点体力，然后你增加一点体力上限并回复一点体力，获得技能“月神”、“月力”。（X为你角色牌上牌的点数的一半，向下取整）',
    犬斩:'每回合限一次，当你造成伤害后，若该目标在你的攻击范围内，你可以弃置两张牌，视为对其使用一张雷【杀】，此雷【杀】无视目标的防具。',
    猫笑:'出牌阶段限一次，你可以弃置两张牌。若如此做，你可以摸一张牌，然后本回合你使用的【杀】无视防具且没有次数限制。',
    月狮:'觉醒技，回合开始时，你可以进行一次判定，若结果为“♠”或“♣”，则你增加一点体力上限并回复一点体力，获得技能“月神”，“月力”，然后你失去技能“月狮”。',
    月神:'锁定技，出牌阶段开始时，你翻开牌堆顶的4张牌，并使用其中的普通【杀】或雷【杀】，且此【杀】无距离和次数限制且不计入使用次数。',
    月力:'锁定技，每当你使用一次“月神”后，你获得一枚“疲”标记，当“疲”标记数量为3时，你失去一点体力和一点体力上限并翻面，然后失去所有包含“月”字的技能。',
    附身:'觉醒技，出牌阶段开始时，若你的体力值为1，你恢复一点体力减少一点体力上限，获得技能“狂死”和 “黑炭家” 标签并失去技能“卧薪”。',
    卧薪:'锁定技，出牌阶段开始时，你失去一点体力并摸两张牌，然后本回合你的手牌上限+2。',
    狂死:'出牌阶段限一次，你可以将一张手牌交给攻击范围内的一名其他角色，视为对其使用一张普通【杀】，此【杀】无次数限制且不计入使用次数。当其他角色需要使用【闪】时，你可以交给他一张牌视为其使用一张【闪】。',
    花童:'锁定技，你使用♣花色的手牌无距离限制且不计入使用次数。',
    花魁:'锁定技，你使用♣花色的手牌无距离限制且不计入使用次数。你每回合第一次使用或打出♣花色的手牌时摸一张牌，然后你可以弃置一张牌。',
    伪装:'锁定技，当你死亡时，你展示的身份为内奸，并令击杀你的角色弃置三张牌。',
    收容:'其他角色的出牌阶段限一次，其可以交给你至多三张手牌，然后其可以摸等量的牌。你的手牌视为任意点数（拼点时除外）。',
    慈爱:'出牌阶段限一次，你可以将三张手牌分别赠予三名其他角色各一张。若如此做，本回合你的攻击范围变为3。',
    英雄:'锁定技，当你令自己或一名其他角色脱离濒死状态时，你和这名角色各摸一张牌。若其含“海军”标签，则你可以再摸一张牌。',
    托付:'回合开始时，若场上存在其他体力值为1的角色，你可以失去一点体力或弃置两张手牌，令这名角色与另一名角色分别获得“托”与“付”标记。直到你的下个回合开始前，当有“托”标记的角色下次受到伤害时，将此伤害转移给拥有“付”标记的角色，且视为你令拥有“托”标记的角色脱离了一次濒死状态。',
    铁拳:'锁定技，你可以将两张手牌当普通【杀】使用，你使用的普通【杀】伤害+1。',
    蒙士:'其他角色的出牌阶段限一次，其可以交给你一张牌并选择一名在你攻击范围内的角色，然后你弃置一张牌，视为对其选择的角色使用一张普通【杀】。若此【杀】命中，则你与其各摸一张牌。',
    悔意:'回合开始时，若你在本局游戏已经通过【蒙士】造成过伤害，则你可以失去【蒙士】，然后获得【奋起】。',
    奋起:'锁定技，当你造成伤害时，你失去一点体力，然后此伤害+1。',
    震震:'锁定技，当你使用普通【杀】对其他角色造成的伤害值大于1时，你可以对另一名角色造成1点伤害（受伤角色到该角色的距离须为1，且不能选择你自己）。',
    饮酒:'你可以将一张♠手牌当【酒】使用。',
    屹立:'锁定技，当你受到伤害时，若你不是此伤害原本的指定对象，则你免疫此伤害。自己的回合结束时，你失去一点体力并摸两张牌。',
    震慑:'锁定技，你的手牌上限永远为3。',
    父爱:'船长技，当你进入濒死状态时，你可以令一名标签含“白胡子海贼团”的其他角色回复一点体力。当标签含“白胡子海贼团”的其他角色进入濒死状态时，你可以失去一点体力，令其回复一点体力。',
    援兄:'当你于回合外获得手牌后，你于当前回合受到的伤害-1。若此回合你没有受到伤害，回合结束时，你可以将你手牌的一半（向下取整）交给一名其他角色。若此时对方体力值为全场最低，其回复一点体力。若此时你的手牌数为全场最少，你摸一张牌。',
    霸王:'限定技，当场上有其他角色陷入濒死状态时，若你此时正面朝上，你可以弃置两张牌并失去一点体力，然后令其回复一点体力。若如此做，你令场上除该角色和你以外的所有没有“霸王色”的角色翻面。',
    指梦:'出牌阶段开始时，你可以声明一个点数，其他角色可以各弃置一张点数与声明点数相同的手牌，然后摸一张牌。若有人如此做，你视为使用一张【酒】。若恰好有两名角色如此做，你可以弃置一张牌，令你和这两名角色各摸一张牌。',
    存金:'锁定技，你于自己的摸牌阶段外获得的手牌须正面朝上置于角色牌上。每回合限一次，你可以将其中一张牌当作【酒】使用，或如手牌般使用或打出。',
    侠盗:'每回合限一次，当其他角色于其回合外获得手牌时，你可以弃置一张牌，视为对其使用一张无距离限制的【顺手牵羊】。',
    暗水:'锁定技，当你使用【杀】指定目标后，若对方有“能力者”标签，令其所有技能失效直至回合结束，当你受到【杀】的伤害时，若伤害来源的属性为“特”且与你的距离为1，则此【杀】伤害-1。',
    不眠:'锁定技，你无法成为【乐不思蜀】、【兵粮寸断】的目标。',
    背刺:'每轮每名角色的回合限一次，当其他角色于摸牌阶段外获得手牌时，若其在你的攻击范围之内，你可以弃一张牌，然后视为对其使用一张普通【杀】，并获得其区域内的一张牌。',
    义愤:'当有角色对另一名角色造成伤害时，你可以与造成伤害的角色进行一次拼点，若你赢则视为使用一张没有次数和距离限制的火【杀】，若你没赢，则其摸一张牌，然后可以将一张牌置于你的判定区视为【乐不思蜀】，若此时你的判定区已有【乐不思蜀】，则视为其对你使用一张没有次数限制的火【杀】。',
    求援:'每名角色的回合限一次，当你成为其他角色伤害牌的唯一目标时，若你的判定区有【乐不思蜀】，你可以将你的所有手牌交给另一位角色（不能是伤害来源），然后将此效果转移给这名角色并摸一张牌，若此牌没有造成伤害，则你弃置你判定区的【乐不思蜀】，若此牌造成了伤害，则你可以失去一点体力，将你判定区的【乐不思蜀】置入伤害来源的判定区。',
    龙爪:'当你使用【杀】造成伤害后，你可以令该角色摸一张牌。若其装备区里有装备，你可以在其摸牌前弃置其中一张牌。',
    夺果:'出牌阶段限一次，当其他角色于回合外获得牌时，你可以获得其一张牌，然后选择一项：\n①使用此牌（不受距离限制），然后你获得技能“火拳”和“能力者”标签，并修改“夺果”，增加选项③。\n②将此牌和你手牌中的任意张【杀】交给另一名角色。\n※③将此牌视为火【杀】使用（不计入使用次数）。',
    火拳:'锁定技，你的普通【杀】视为火【杀】，你使用非转化的火【杀】时无视对方防具且伤害+1，此火【杀】没有距离限制。',
    橡胶:'锁定技\n① 你使用牌不受距离限制且你免疫雷属性伤害。\n② 其他角色每回合第一次对你使用【杀】时，你获得此【杀】。\n③ 属性为“斩”的角色使用普通【杀】对你造成的伤害+1。\n④ 属性为“射”的角色使用普通【杀】无法对你造成伤害。\n⑤ 你的普通【杀】不占用你的手牌上限。',
    乱打:'当你使用的【杀】未造成伤害时，你可以立即对相同的角色再使用一张【杀】。若此时你的手牌中没有【杀】，你可以失去一点体力或弃置两张牌，然后对该角色造成一点伤害。',
    草帽:'领袖技，每回合每项限一次，当场上存在含有“草帽一伙”标签的角色处于濒死状态时，你可以失去一点体力，令其回复一点体力。若你处于濒死状态时，其他含有“草帽一伙”标签的角色可以失去一点体力，令你回复一点体力。',
    穿越:'锁定技，你的摸牌改为从牌堆底进行，你弃置的牌不会进入弃牌区。',
    时间:'出牌阶段限一次，你可以将一张手牌作为本回合你使用过的上一张手牌使用或打出。',
    托志:'锁定技，你死亡时，可以选择一名角色，其进入休整状态，其结束休整状态时，增加一点体力上限并回复一点体力，然后将手牌摸至体力上限。' + restNote,
    游泳:'锁定技，你使用牌对装备区有装备的角色无距离限制。',
    硬汉:'锁定技，本局游戏每有一名女性角色阵亡时，你加一点体力上限并回复一点体力，然后本局游戏受到的伤害+1，你造成的伤害+1。',
    手术:'游戏开始时，你拥有一枚“Room”标记，回合开始时，你可以将“Room”标记转移给其他任意一名角色。你对拥有“Room”标记的角色使用牌无距离限制且不计入使用次数。当你对其造成伤害时，其防止此伤害并获得等同于伤害值的“屠”标记。你的回合结束时，拥有“屠”标记且不拥有“Room”标记的角色失去一点体力，并弃置一枚“屠”标记。',
    屠宰:'锁定技，每当有角色失去体力时，你摸一张牌。',
    永生:'限定技，当有一名其他角色死亡前，你可以弃置所有手牌，然后令其复活。然后你获得技能【屠心】。' + reviveNote,
    心脏:'领袖技，出牌阶段限一次，你可以弃置一张红桃牌，然后令含有“心脏海贼团”特征的其他一名角色回复一点生命值。',
    屠心:'锁定技，你的回合开始时，所有拥有“屠”标记的角色失去X点体力，然后你死亡（X为其屠标记的数量）。',
    坚城:'出牌阶段限一次，你可以将一张手牌中的非装备牌正面朝上置于角色牌上，你可以将这些牌如手牌般使用或打出。（角色牌上的牌上限为体力值的一半，向上取整）。',
    头目:'锁定技，你的武器区没有装备数量限制，你的武器的攻击范围-1。',
    坦克:'锁定技，你的攻击范围增加X，当你对距离大于Y的角色造成伤害时，令其所有锁定技无效。（X为你角色牌上牌的数量，Y为你原本的攻击距离）。',
    匪帮:'领袖技，若场上存在其他“火焰坦克海贼团”特征的角色，你造成的伤害视为火焰伤害，若场上存在“火焰坦克海贼团”特征的角色大于等于2，则你角色牌上牌的上限+Z。（Z为拥有“火焰坦克海贼团”特征角色的数量-1）',
    黄泉:'限定技，锁定技，当你死亡时，你增加一点体力上限，然后你复活并获得“出窍”。' + reviveNote,
    魂汲:'锁定技，当你使用或打出红色手牌时，你获得一枚“魄”标记。当你造成伤害时，若你有“魄”标记，你可以进行一次判定。若结果为黑色，你可以消耗一枚“魄”标记并选择一项：',
    出窍:'锁定技，当你使用或打出黑色牌时，你获得一枚“出窍”标记。当你使用或打出红色手牌时，你失去一枚“出窍”标记。其他角色计算与你的距离+X。（X为你的“出窍”标记数，可以为负数）',
    灵魂:'锁定技，游戏开始时，你将牌堆最上方一张牌置于你的角色牌上，称为“魂”。当你死亡时，可以进行一次判定，并将判定牌置于你的角色牌上，也称为“魂”。若没有与此“魂”花色相同的其他“魂”，你扣除一点体力上限，并将体力恢复至一点，然后弃置所有手牌，并进入休整状态。当你的休整状态结束时，你摸X张牌。（X为“魂”的数量）' + restNote,
    乐师:'锁定技，每当你进行一次判定后，根据判定牌的花色获得以下效果：\n♥，回复一点体力；\n♦，摸一张牌；\n♣，视为使用一张不计入使用次数的普通【杀】；\n♠，视为使用一张【酒】。',
    门门:'出牌阶段开始时，你可以进行一次判定，若结果为：\n① 黑色，本回合你使用手牌无距离限制。\n② 红色，你可以弃置一张手牌，若如此做，本回合你使用手牌无距离限制。\n每轮限一次，当你成为其他角色使用牌的目标时，你可以进行一次判定，若结果为：\n① 黑色，令此牌对你无效。\n② 红色，你可以弃置一张手牌，令此牌对你无效。',
    酒保:'你可以将一张黑色手牌视为【酒】使用或打出。',
    幽灵:'锁定技，当你造成伤害时，你进行一次判定。若结果为黑色，则此伤害无效。然后，无论判定结果如何，你获得一枚“灵”标记。当你受到伤害后，伤害来源获得一枚“灵”标记。',
    消极:'封锁技，其他拥有“灵”标记的角色出牌阶段开始时，其失去一枚“灵”标记并进行判定。若判定结果为黑色，则其在此出牌阶段无法使用或打出手牌。若为红色，则其视为受到一点来源为佩罗娜的火焰伤害。',
    炸弹:'出牌阶段限一次，你可以将自己的一枚“灵”标记转移给一名其他角色，然后你失去技能“幽灵”直到本回合结束。',
    供金:'你的出牌阶段开始时，你可以选择任意一名你攻击范围内的角色，被选择的角色可以选择是否交给你一张牌。若选择为是，直到本回合结束，你与其不会成为互相使用牌的目标。',
    穿梭:'锁定技，你计算与其他角色的距离-1，且无视其他角色装备区的坐骑特效。',
    羽槛:'锁定技，当你在场时，其他角色手中的【铁索连环】视为普通【杀】或【闪】，你手中的所有♣花色的锦囊牌视为【铁索连环】。',
    黑枪:'锁定技，你普通【杀】造成的伤害视为属性伤害。',
    黒槛:'锁定技，当一名角色被横置后，你摸一张牌。',
    垂击:'每回合限一次，你可以将任意两张手牌当普通【杀】使用，此【杀】没有距离限制。',
    禁锢:'当你使用【杀】造成伤害后，你可以将一张手牌当【乐不思蜀】对该角色使用，若如此做，你将牌堆最上方一张牌置于自己的判定区，视为对自己使用一张【乐不思蜀】。',
    假投:'当你受到伤害后，你可以摸一张牌，然后交给伤害来源一张牌，若如此做，你变更势力与特征与其相同，你对与你势力与特征完全相同的角色造成的伤害+1。',
    愚忠:'锁定技，若你的势力与船长相同，你跳过判定阶段。若你的身份不是船长，弃牌阶段开始前，若本回合你有阶段被跳过，你跳过此弃牌阶段。',
    御庭:'领袖技，锁定技，当你对特征含有“大蛇”，“御庭番众”的角色使用【桃】时，若你的特征中不含此两项，回复的体力+1。',
    卷卷:'每轮限一次，当有牌进入弃牌堆时，若此时不是你的回合，你可以弃一张牌，然后从弃牌堆中获得此牌。',
    缚身:'锁定技，【兵粮寸断】和【乐不思蜀】对你无效，结束阶段，若你本回合造成过伤害，你可以失去一点体力然后将牌堆最上方的一张牌当作【乐不思蜀】对本回合一名受到过伤害的角色使用。',
    忍术:'当判定牌生效时，你亮出牌堆顶最上方一张牌，然后你可以选择是否用此牌替换判定结果；当有角色的任意一个阶段被跳过时，你摸一张牌。',
    书室:'出牌阶段限一次，你可以令一名其他角色摸一张牌，然后翻开牌堆顶的一张牌，用此牌与其拼点。若你赢，你可以令其翻面。若你没赢，将翻开的牌正面朝上置于角色牌上，称为“书”。当你受到火焰伤害时，你弃置角色牌上的一张“书”，所有翻面的角色可以各自复原其角色牌。',
    文书:'出牌阶段限一次，你可以将至多三张手牌背面向上置于角色牌上，称为“书”，每名角色的回合限一次，你可以移去两张“书”，视为使用或打出一张任意牌名的牌。若该牌的牌名已被“文书”记录，你受到一点火焰伤害。',
    镜世: '锁定技，游戏开始时，你令所有的角色获得“镜”标记。拥有“镜”标记的角色对其他拥有“镜”标记的角色使用牌时，没有距离限制。每局游戏每名其他玩家限一次，当拥有“镜”标记的角色受到伤害时，其失去“镜”标记，然后你摸一张牌。当你失去“镜”标记时，你可以弃一张牌以获得一个“镜”标记。',
    反射: '每轮限一次，当场上的角色使用指定多目标的手牌或发动指定多目标的技能时，你可以弃置一张牌，令该牌或该技能对拥有“镜”标记的角色无效。当场上的角色使用指定单目标的手牌或发动指定单目标的技能时，若指定的对象拥有“镜”标记，你可以弃置一张牌，将目标修改为另一名拥有“镜”标记的角色。',
    镜镜: '出牌阶段限一次，你可以弃置一张牌，令一名没有“镜”标记的角色获得“镜”标记。',
    烹刑: '当你使用的牌与角色牌上的“烹”花色或点数相同时，你受到一点火焰伤害，并将该“烹”置入弃牌堆。每回合每名角色限一次，若你因此受到火焰伤害，你可以选择一名其他角色，令其回复一点体力或摸一张牌。若其含“赤鞘九侠”特征，则你也获得相同效果。',
    开国: '锁定技，除你以外，若你的“烹”标记未达到上限，每轮每名角色在回合外首次获得手牌时，你将牌堆最上方的一张牌置于角色牌上作为“烹”标记。若如此做，你摸X+1张牌，并交给该角色一张手牌，若这张牌是装备牌，则改为置入其装备区。（X为“烹”标记的数量，上限为你的剩余体力值-1）',
    愚君: '领袖技，每回合当场上其他有“和之国”特征的角色第一次受到伤害时，你可以将任意张牌按任意顺序置于牌堆底并将此伤害转移给自己，若对方手牌大于你，你可以令此伤害无效。\n当场上有“赤鞘九侠”或“光月家”特征的角色流失体力时，你可以摸一张牌，然后弃两张牌，令其回复一点体力。',
    自由: '每回合限一次，当你失去最后一张手牌时，你可以摸一张牌。若此时为你自己的回合，你可以视为使用一张任意的普通锦囊牌。',
    笑颜: '锁定技，你的出牌阶段开始时，你回复所有体力，并将手牌摸至体力上限。在你的回合内，你免疫所有伤害。出牌阶段结束时，将体力流失至与回合开始前相同。',
    信念: '当你受到大于1的伤害时，若你没有手牌，则此伤害-1，然后你可以弃X张牌令伤害-X。',
    护伴: '领袖技，当其他含“草帽一伙”特征的角色被翻面，横置或成为【乐不思蜀】和【兵粮寸断】的目标时，你可以弃一张牌，取消之。',
    夺刀: '出牌阶段，你可以选择一名装备了武器牌的角色进行拼点。若你赢，你获得其装备区的武器牌。若你没赢，你本回合失去此技能，且若你的装备区有武器牌，其获得该武器牌。',
    秋水: '锁定技，你装备区中装备的武器牌均视为【秋水】。',
    佛陀: '锁定技，你不会被翻面，被横置，你不能成为其他角色使用的非伤害性锦囊的目标。',
    大佛: '锁定技，封锁技，出牌阶段开始时，进行判定，在你的回合内，其他角色无法使用或打出和判定牌点数或花色相同的手牌，当你使用和判定牌花色或点数相同的牌时，令此牌无法被响应并令你摸一张牌。',
    元帅: '领袖技，封锁技，你的回合中，“贼”势力的角色无法使用【桃】。',
    变形: '游戏开始时，你可以选择从“人兽”、“人类”、“兽类”三个技能中获得任意一个，你的回合开始前，你可以随意变换上述三个技能。当你的技能改变时，你对应的种族标签发生变化。',
    蓝波: '出牌阶段限一次，你可以将一张牌放置于牌堆顶，在你的下个回合开始前，失去技能“变形”，然后根据此牌的点数，获得以下七个技能中的任意一个（“重量”，“跳跃”，“毛皮”，“腕力”，“头脑”，“鹿角”，“脚力”），并失去变形获得的衍生技。',
    怪物: '锁定技，当你第三次使用“蓝波”时，你增加一点体力上限，然后翻面并摸牌至体力上限。在你的下个回合开始前，你失去技能“蓝波”、“变形”和“船医”，然后你受到的伤害-1，造成的伤害+1。回合结束时，你失去一点体力，然后将本回合的手牌上限改为0。',
    船医: '每回合限一次，当有角色受到体力流失效果时，你可以弃一张牌，该角色流失的体力值-1。',
    人兽: '锁定技，你计算和别人的距离-1，摸牌阶段你多摸一张牌。出牌阶段开始时，你弃置一张手牌。',
    人类: '锁定技，摸牌阶段多摸一张牌。',
    兽类: '锁定技，你计算和别人的距离-1。别人计算与你的距离+1。',
    重量: '出牌阶段限一次，你可以弃置2张牌，令与你距离为1的所有角色失去一点体力或回复一点体力。',
    跳跃: '锁定技，你使用手牌没有距离限制。',
    毛皮: '锁定技，你受到的伤害-1，在你的回合中，你免疫所有伤害。',
    腕力: '锁定技，你造成的伤害+1。',
    头脑: '锁定技，你造成伤害后，你可以摸一张牌。',
    鹿角: '出牌阶段限一次，你可以弃置一张牌，令与你距离为1的所有角色交给你一张牌。',
    脚力: '锁定技，别人计算与你的距离+1，本回合你手牌上限+3。',
    解放: '限定技，每轮游戏开始时，你可以选择任意数量的角色，将其角色牌复原，然后你摸X张牌。（X为此法成功复原的角色数）',
    不屈: '锁定技，当你濒死时，词条中含“人类”的角色使用的【桃】对你无效。词条中不含“人类”的角色对你使用【桃】回复量+1。',
    失爱: '当你对词条中含“人类”的角色造成伤害时，如果其势力不为民，则你可以失去一点体力，令此伤害+1。',
    除烙: '领袖技，当标签含“天龙人奴隶”或“太阳海贼团”的角色跳过一个阶段时，你可以弃置一张牌，令其在本回合额外执行一个出牌阶段。',
    爆笑: '出牌阶段限一次，你可以失去一点体力并摸三张牌，然后弃置一张牌。',
    失感: '锁定技，你所有的花色均视为♥。',
    隐居: '出牌阶段开始时，你可以选择一张手牌和一名角色，令其猜测该手牌的真实花色是否为♥，若其猜错，你可以弃置一张牌并获得其区域中的一张牌，若其猜对，则你获得一枚“隐”标记，若“隐”标记超过体力上限，则你死亡。',
    寂静: '封锁技，出牌阶段开始前，你可以选择至多X名攻击范围内的连续角色，令你和这些角色获得“静”标记。在你的下个回合开始前，被选择的角色在自己的出牌阶段使用牌时，无法选择没有“静”标记的目标，且所有需明牌的操作均变为暗牌。（X为你的体力值）',
    寻医: '限定技，你可以选择一名体力值为1的角色，从你的下家开始到你结束，每名角色的判定阶段开始前，亮出牌堆顶的一张牌，若为♠，♣，则被选择的角色获得此牌，若为♥，♦，则被选择的角色回复一点体力，若体力值已满，则改为增加一点体力上限。',
    藏孤: '限定技，在你的出牌阶段，你可以选择一名体力值为1或没有手牌的其他角色，直到你死亡前，该角色不会成为除你和其以外的角色使用的牌的目标。',
    鼓舞: '锁定技，你使用的【酒】视为【桃】。其他角色回合内的【桃】和【酒】可以选择你为目标。当你在回合外回复体力时，可以令使你回复体力的角色选择一项：',
    服药: '回合开始时，你可以失去一点体力，然后移动场上的一张延时锦囊。',
    护航: '当场上任意角色装备船只时，你可以选择令其与你各摸一张牌，当有装备船只的角色需要使用【闪】时，你可以替其使用【闪】，若如此做你可以摸两张牌，并将一张手牌放回牌堆顶。',
    自陨: '限定技，出牌阶段，你可以对一名角色使用X张无距离和次数限制的火【杀】，结算完成后，你可以令一名其他角色增加一点体力上限并回复一点体力，然后你受到X点火焰伤害并修改你的体力上限为1，然后你的所有【桃】和【酒】均视为【闪】（X为你剩余体力值-1）。',
    藏子: '当你在回合外成为伤害牌的唯一目标时，你可以防止此伤害，然后弃置伤害来源区域内的一张牌并获得等同于伤害值的“时”标记。\n出牌阶段开始时，你失去X点体力，并移去所有“时”标记。\n当你死亡时，你令一名角色回复一点体力并获得你因死亡弃置的所有手牌。（X为“时”标记的数量）',
    庸医: '锁定技，当你使用【桃】或【刮骨疗毒】时，你失去一枚“毒”标记，若此时为濒死状态，将体力恢复至2。然后进行一次判定，若为♥，此次回复的体力值+1，若为♦️，你获得一枚“毒”标记，若为♣，回复体力的角色需弃置一张手牌，若为♠，回复体力的角色失去一点体力。',
    服毒: '出牌阶段，你可以对自己使用【毒】，当你使用【毒】时，视为对任意一名角色使用【桃】，并复原其角色牌，若如此做你获得一枚“毒”标记。',
    残生: '锁定技，若你有“毒”标记，你造成的伤害+1。弃牌阶段结束时，你失去X点体力，然后失去一枚“毒”标记。（X为“毒”标记的数量）',
    大话: '锁定技，游戏开始时，你声明一个角色，声明完成后，其他角色可选择“相信”或“怀疑”。\n选择“相信”的角色与你选择的角色之间的距离互相视为1。\n每回合摸牌阶段开始前，你摸X+1张牌，并交给每个选择“相信”的角色各一张牌，然后获得一枚护甲。（X为选择“相信”的人数）',
    欺君: '锁定技，若第一个死亡的角色不是你选择的角色，所有选择“怀疑”的角色视为对你使用一张无距离限制的普通【杀】并摸一张牌，所有选择“相信”的角色失去一点体力。\n若第一个死亡的角色是你选择的角色，你增加一点体力上限，获得“故友”。然后你失去“大话”。',
    故友: '摸牌阶段，你可以多摸一张牌。',
    金乡: '领袖技，当你将手牌交给其他词条中含“空岛”，“咚塔塔一族”的角色时，你摸一张牌。',
    感化: '每回合限一次，当你受到伤害时，你可以令伤害来源选择一项：',
    共处: '当你使用非装备牌指定自己为目标时，你可以指定一名不同种族的角色为额外目标。（拥有“人鱼”或“鱼人”标签的角色均视为与你同族）',
    遇害: '锁定技，当你发动【共处】时，被指定的目标视为对你使用一张无距离限制的普通【杀】。',
    橘园: '当你使用【杀】对别人造成伤害后，你可以选择除你以外的至多X名角色（若你的体力值为1，则可以选择自己），令其回复一点体力。（X为此【杀】造成的伤害值）',
    赎女: '限定技，出牌阶段，你可以将手牌摸至十张并展示，然后你可以选择将手牌平均分给其他两个角色，被选择的两名角色回复一点体力。\n当前阶段结束时，你扣除X点体力（X为你的体力值），并摸X张牌。'
  };
  const factions = ['军','贼','民','革','政','幻'];
  const generals = [];
  generals.push({
    name:'唐吉诃德·罗西南迪', alias:'柯拉松', portrait:'assets/generals/rosinante.jpg',
    pack:'燃烧生命', faction:'军', baseHp:4, gender:'男',
    tags:['海军','能力者','人类'], ability:'射', rarity:'史诗', skills:['寂静','寻医','藏孤']
  });
  generals.push({
    name:'文斯莫克·索拉', alias:'杰尔马的希望', portrait:'assets/generals/sora.jpg',
    pack:'燃烧生命', faction:'民', baseHp:4, gender:'女',
    tags:['杰尔马王国','文斯莫克家族','人类'], ability:'知', rarity:'稀有', skills:['鼓舞','服药']
  });
  generals.push({
    name:'佩德洛', alias:'树上的佩德洛', portrait:'assets/generals/pedro.jpg',
    pack:'燃烧生命', faction:'贼', baseHp:4, gender:'男',
    tags:['佐乌','毛茸茸公国','侠客团','毛皮族'], ability:'斩', rarity:'稀有', skills:['护航','自陨']
  });
  generals.push({
    name:'波特卡斯·D·露玖', alias:'温慈母亲', portrait:'assets/generals/rouge.jpg',
    pack:'燃烧生命', faction:'民', baseHp:4, gender:'女',
    tags:['人类','巴特利拉'], ability:'知', rarity:'稀有', skills:['藏子']
  });
  generals.push({
    name:'贝尔梅尔', alias:'橘子守护', portrait:'assets/generals/bellemere.jpg',
    pack:'燃烧生命', faction:'民', baseHp:4, gender:'女',
    tags:['人类','东海','可可亚西村'], ability:'知', rarity:'普通', skills:['橘园','赎女']
  });
  generals.push({
    name:'希鲁鲁克', alias:'庸医', portrait:'assets/generals/hiriluk.jpg',
    pack:'燃烧生命', faction:'民', baseHp:5, gender:'男',
    tags:['磁鼓王国','人类'], ability:'知', rarity:'史诗', skills:['庸医','服毒','残生']
  });
  generals.push({
    name:'乙姬', alias:'慈爱之母', portrait:'assets/generals/otohime.jpg',
    pack:'燃烧生命', faction:'民', baseHp:3, gender:'女',
    tags:['人鱼','龙宫王国','鱼人岛'], ability:'知', rarity:'稀有', skills:['感化','共处','遇害']
  });
  generals.push({
    name:'蒙布朗·诺兰度', alias:'大话王', portrait:'assets/generals/noland.jpg', highPortrait:true,
    pack:'燃烧生命', faction:'民', baseHp:4, gender:'男',
    tags:['卢布尼尔王国','人类'], ability:'知', rarity:'稀有', skills:['大话','欺君','金乡'], derived:['故友']
  });
  generals.push({
    name:'费舍尔·泰格', alias:'英雄泰格', portrait:'assets/generals/tiger.jpg', highPortrait:true,
    pack:'燃烧生命', faction:'贼', baseHp:5, gender:'男',
    tags:['太阳海贼团','鱼人','原天龙人奴隶'], ability:'打', rarity:'稀有', skills:['解放','不屈','失爱','除烙']
  });
  generals.push({
    name:'霜月康家', alias:'白舞大名', portrait:'assets/generals/yasuie.jpg',
    pack:'燃烧生命', faction:'民', baseHp:4, gender:'男',
    tags:['和之国','SMILE','人类'], ability:'知', rarity:'稀有', skills:['爆笑','失感','隐居']
  });
  generals.push({
    name:'托尼·托尼·乔巴', alias:'船医', portrait:'assets/generals/chopper.jpg',
    pack:'人人果实', faction:'贼', baseHp:3, gender:'男',
    tags:['草帽一伙','磁鼓王国','动物','能力者'], ability:'打', rarity:'稀有',
    skills:['变形','蓝波','怪物','船医'], rumbleCount:0, derived:[...forms,...Object.keys(rumbleRanks)]
  });
  generals.push({
    name:'战国', alias:'大佛', portrait:'assets/generals/sengoku.jpg',
    pack:'人人果实', faction:'军', baseHp:3, initialArmor:1, gender:'男',
    tags:['海军','人类','能力者'], ability:'打', rarity:'史诗', skills:['佛陀','大佛','元帅']
  });
  generals.push({
    name:'牛鬼丸', alias:'劫路桥的牛鬼', portrait:'assets/generals/gyukimaru.jpg',
    pack:'人人果实', faction:'民', baseHp:4, gender:'男',
    tags:['和之国','动物','能力者'], ability:'斩', rarity:'稀有', skills:['夺刀','秋水']
  });
  generals.push({
    name:'蒙奇·D·路飞【五档】', alias:'草帽小子', portrait:'assets/generals/luffy_gear5.jpg',
    pack:'人人果实', faction:'贼', baseHp:4, initialHp:3, gender:'男',
    tags:['草帽一伙','超新星','人类','能力者'], ability:'打', rarity:'史诗',
    skills:['自由','笑颜','信念','护伴'], keywords:['五档路飞','路飞五档','五挡','Luffy']
  });
  generals.push({
    name:'光月御田', alias:'千熬百煮', portrait:'assets/generals/oden.jpg', highPortrait:true,
    pack:'幻', faction:'幻', baseHp:4, gender:'男',
    tags:['和之国','光月家','人类'], ability:'斩', rarity:'史诗', skills:['烹刑','开国','愚君']
  });
  generals.push({
    name:'夏洛特·布蕾', alias:'镜子人', portrait:'assets/generals/brulee.jpg',
    pack:'异世之旅', faction:'贼', baseHp:3, gender:'女',
    tags:['BIG MOM海贼团','人类','能力者'], ability:'特', rarity:'稀有', skills:['镜世','反射','镜镜']
  });
  generals.push({
    name:'夏洛特·蒙多尔', alias:'文书官', portrait:'assets/generals/montdor.jpg',
    pack:'异世之旅', faction:'贼', baseHp:3, gender:'男',
    tags:['BIG MOM海贼团','人类','能力者'], ability:'特', rarity:'史诗', skills:['书室','文书']
  });
  generals.push({
    name:'田中先生', alias:'田中教师', portrait:'assets/generals/tanaka.jpg',
    pack:'异世之旅', faction:'民', baseHp:4, gender:'男',
    tags:['黄金城','FILM','人类','能力者'], ability:'特', rarity:'普通', skills:['供金','穿梭']
  });
  generals.push({
    name:'佩罗娜', alias:'幽灵公主', portrait:'assets/generals/perona.jpg',
    pack:'异世之旅', faction:'贼', baseHp:4, gender:'女',
    tags:['恐怖三桅帆船','恐怖三桅帆船海贼团','人类','能力者'], ability:'特', rarity:'史诗', skills:['幽灵','消极','炸弹']
  });
  generals.push({
    name:'布鲁诺', alias:'蠢牛', portrait:'assets/generals/blueno.jpg',
    pack:'异世之旅', faction:'政', baseHp:3, gender:'男',
    tags:['CP','七水之都','司法岛','人类','能力者'], ability:'特', rarity:'稀有', skills:['门门','酒保']
  });
  generals.push({
    name:'布鲁克', alias:'鼻歌', portrait:'assets/generals/brook.jpg',
    pack:'异世之旅', faction:'贼', baseHp:4, initialHp:3, gender:'男',
    tags:['草帽一伙','人类','能力者'], ability:'特', rarity:'史诗', skills:['灵魂','乐师']
  });
  generals.push({
    name:'卡彭·贝基', alias:'匪帮', portrait:'assets/generals/bege.jpg',
    pack:'异世之旅', faction:'贼', baseHp:4, gender:'男',
    tags:['火焰坦克海贼团','BIG MOM海贼团旗下','人类','超新星','能力者'], ability:'射', rarity:'史诗', skills:['坚城','头目','坦克','匪帮']
  });
  generals.push({
    name:'特拉法尔加·罗', alias:'死亡外科医生', portrait:'assets/generals/law.jpg',
    pack:'异世之旅', faction:'贼', baseHp:3, gender:'男',
    tags:['心脏海贼团','超新星','人类','能力者'], ability:'斩', rarity:'史诗',
    skills:['手术','屠宰','永生','心脏'], derived:['屠心']
  });
  generals.push({
    name:'赛尼奥尔·皮克', alias:'粉红先生', portrait:'assets/generals/senor_pink.jpg',
    pack:'异世之旅', faction:'贼', baseHp:4, gender:'男',
    tags:['德雷斯罗萨','堂吉诃德家族','人类','能力者'], ability:'特', rarity:'稀有', skills:['游泳','硬汉']
  });
  generals.push({
    name:'光月时', alias:'时夫人', portrait:'assets/generals/toki.jpg',
    pack:'异世之旅', faction:'民', baseHp:4, gender:'女',
    tags:['和之国','光月家','人类','能力者'], ability:'知', rarity:'史诗', skills:['穿越','时间','托志']
  });
  generals.push({
    name:'雷藏', alias:'雾之雷藏', portrait:'assets/generals/raizo.jpg',
    pack:'囚徒困境', faction:'民', baseHp:3, gender:'男',
    tags:['和之国','人类','赤鞘九侠','能力者'], ability:'特', rarity:'史诗', skills:['卷卷','缚身','忍术']
  });
  generals.push({
    name:'福禄寿', alias:'御庭番众队长', portrait:'assets/generals/fukurokuju.jpg',
    pack:'囚徒困境', faction:'民', baseHp:4, gender:'男',
    tags:['百兽海贼团','御庭番众','和之国','人类'], ability:'打', rarity:'稀有',
    skills:['垂击','禁锢','假投','愚忠','御庭']
  });
  generals.push({
    name:'日奈', alias:'黑槛', portrait:'assets/generals/hina.jpg',
    pack:'囚徒困境', faction:'军', baseHp:4, gender:'女',
    tags:['海军','人类','能力者'], ability:'特', rarity:'稀有',
    skills:['羽槛','黑枪','黒槛']
  });
  generals.push({
    name:'波特卡斯·D·艾斯', alias:'火拳', portrait:'assets/generals/ace.jpg',
    pack:'兄弟团圆', faction:'贼', baseHp:4, gender:'男',
    tags:['白胡子海贼团','人类','能力者'], ability:'特', rarity:'史诗',
    skills:['火拳','义愤','求援']
  });
  generals.push({
    name:'萨博', alias:'炎帝', portrait:'assets/generals/sabo.jpg',
    pack:'兄弟团圆', faction:'革', baseHp:4, gender:'男',
    tags:['革命军','人类'], ability:'特', rarity:'史诗',
    skills:['龙爪','夺果'], derived:['火拳']
  });
  generals.push({
    name:'蒙奇·D·路飞', alias:'草帽小子', portrait:'assets/generals/luffy.jpg',
    pack:'兄弟团圆', faction:'贼', baseHp:3, gender:'男',
    tags:['草帽一伙','超新星','人类','能力者'], ability:'打', rarity:'稀有',
    skills:['橡胶','乱打','草帽']
  });
  generals.push({
    name:'马歇尔·D·蒂奇', alias:'黑胡子', portrait:'assets/generals/teach.jpg',
    pack:'幻', faction:'幻', baseHp:3, gender:'男',
    tags:['黑胡子海贼团','人类','能力者'], ability:'特', rarity:'史诗',
    skills:['暗水','不眠','背刺']
  });
  generals.push({
    name:'艾斯【少年】', alias:'科尔波山的少年', portrait:'assets/generals/young_ace.jpg',
    pack:'答案回答', faction:'民', baseHp:4, gender:'男',
    tags:['人类','哥亚王国'], ability:'打', rarity:'稀有',
    skills:['指梦','存金','侠盗']
  });
  generals.push({
    name:'蒙奇·D·路飞【顶上战争】', alias:'草帽小子', portrait:'assets/generals/marineford_luffy.jpg',
    pack:'答案回答', faction:'贼', baseHp:4, gender:'男',
    tags:['超新星','人类','草帽一伙','能力者'], ability:'打', rarity:'史诗',
    skills:['援兄','霸王']
  });
  generals.push({
    name:'爱德华·纽盖特', alias:'白胡子', portrait:'assets/generals/newgate.jpg',
    pack:'答案回答', faction:'贼', baseHp:6, gender:'男',
    tags:['人类','白胡子海贼团','能力者'], ability:'斩', rarity:'史诗',
    skills:['震震','饮酒','屹立','震慑','父爱']
  });
  generals.push({
    name:'斯库亚德', alias:'大涡蜘蛛', portrait:'assets/generals/squard.jpg',
    pack:'答案回答', faction:'贼', baseHp:4, gender:'男',
    tags:['大涡蜘蛛海贼团','白胡子海贼团旗下','人类'], ability:'斩', rarity:'稀有',
    skills:['蒙士','悔意'], derived:['奋起']
  });
  generals.push({
    name:'蒙奇·D·卡普', alias:'铁拳', portrait:'assets/generals/garp.jpg',
    pack:'答案回答', faction:'军', baseHp:4, gender:'男',
    tags:['人类','海军'], ability:'打', rarity:'史诗',
    skills:['英雄','托付','铁拳']
  });
  generals.push({
    name:'卡利·达旦', alias:'山贼', portrait:'assets/generals/dadan.jpg',
    pack:'答案回答', faction:'民', baseHp:3, gender:'女',
    tags:['人类','哥亚王国'], ability:'打', rarity:'史诗',
    skills:['收容','铁拳','慈爱']
  });
  generals.push({
    name:'布鲁克【灵魂之王】', alias:'灵魂之王', portrait:'assets/generals/soul_king.jpg',
    pack:'生命游行', faction:'贼', baseHp:4, gender:'男',
    tags:['草帽一伙','人类','能力者'], ability:'斩', rarity:'稀有',
    skills:['黄泉','魂汲'], derived:['出窍']
  });
  generals.push({
    name:'小紫', alias:'花魁小紫', portrait:'assets/generals/komurasaki.jpg',
    pack:'生命游行', faction:'民', baseHp:3, gender:'女',
    tags:['和之国','人类'], ability:'知', rarity:'史诗', skills:['魅惑','花魁','伪装']
  });
  generals.push({
    name:'户子', alias:'见习游女', portrait:'assets/generals/toko.jpg',
    pack:'生命游行', faction:'民', baseHp:4, gender:'女',
    tags:['和之国','SMILE','人类'], ability:'知', rarity:'普通', skills:['爆笑','花童']
  });
  generals.push({
    name:'狂死郎', alias:'睡眠狂死郎', portrait:'assets/generals/kyoshiro.jpg',
    pack:'生命游行', faction:'民', baseHp:4, gender:'男',
    tags:['和之国','赤鞘九侠','人类'], ability:'斩', rarity:'史诗',
    skills:['附身','卧薪','伪装'], derived:['狂死']
  });
  generals.push({
    name:'黑炭大蛇', alias:'黑炭将军', portrait:'assets/generals/orochi.jpg',
    pack:'生命游行', faction:'民', baseHp:8, gender:'男',
    tags:['和之国','黑炭家','大蛇','人类','能力者'], ability:'知', rarity:'稀有',
    skills:['好色','八岐','大蛇','假死','黑炭']
  });
  generals.push({
    name:'加洛特【月狮】', alias:'王之鸟', portrait:'assets/generals/carrot_sulong.jpg',
    pack:'生命游行', faction:'民', baseHp:4, gender:'女',
    tags:['佐乌','毛茸茸公国','火枪队','毛皮族'], ability:'特', rarity:'稀有',
    skills:['瞭望','电气','月狮'], derived:['月神','月力']
  });
  generals.push({
    name:'贝克慕斯【月狮】', alias:'神秘慕斯', portrait:'assets/generals/pekoms_sulong.jpg',
    pack:'生命游行', faction:'贼', baseHp:3, gender:'男',
    tags:['毛皮族','能力者'], ability:'打', rarity:'稀有',
    skills:['仁义','龟龟','月狮'], derived:['月神','月力']
  });
  generals.push({
    name:'贝波【月狮】', alias:'贝宝', portrait:'assets/generals/bepo_sulong.jpg',
    pack:'生命游行', faction:'贼', baseHp:3, gender:'男',
    tags:['心脏海贼团','毛皮族'], ability:'打', rarity:'稀有',
    skills:['求药','护主'], derived:['月神','月力']
  });
  generals.push({
    name:'犬岚【月狮】', alias:'白昼之王', portrait:'assets/generals/inuarashi_sulong.jpg',
    pack:'生命游行', faction:'民', baseHp:4, gender:'男',
    tags:['佐乌','毛茸茸公国','赤鞘九侠','毛皮族'], ability:'斩', rarity:'史诗',
    skills:['犬斩','月狮'], derived:['月神','月力']
  });
  generals.push({
    name:'猫蝮蛇【月狮】', alias:'黑夜之王', portrait:'assets/generals/nekomamushi_sulong.jpg',
    pack:'生命游行', faction:'民', baseHp:4, gender:'男',
    tags:['佐乌','毛茸茸公国','赤鞘九侠','毛皮族'], ability:'斩', rarity:'史诗',
    skills:['猫笑','月狮'], derived:['月神','月力']
  });
  generals.push({
    name:'荒牧', alias:'绿牛', portrait:'assets/generals/aramaki.jpg',
    pack:'永恒青绿', faction:'军', baseHp:3, gender:'男',
    tags:['海军','大将','人类','能力者'], ability:'特', rarity:'史诗',
    skills:['光合','再生','森森']
  });
  generals.push({
    name:'宾兹', alias:'茂盛忍者', portrait:'assets/generals/binz.jpg',
    pack:'永恒青绿', faction:'军', baseHp:3, gender:'男',
    tags:['FILM','新生海军','人类','能力者'], ability:'特', keywords:['宾滋'],
    skills:['茂盛','蔓生']
  });
  generals.push({
    name:'巴伦大男爵&莉莉康乃馨', alias:'永恒的狂欢', portrait:'assets/generals/baron_and_lily.jpg',
    pack:'永恒青绿', faction:'贼', baseHp:4, gender:'男',
    tags:['FILM','狂欢岛','原红箭海贼团','人类','植物'], ability:'射/特',
    skills:['吞食','重现','暴食','交易','执念']
  });
  generals.push({
    name:'偎取', alias:'雄狮', portrait:'assets/generals/kumadori.jpg',
    pack:'幻', faction:'幻', baseHp:4, gender:'男', ability:'打',
    tags:['人类','CP'], keywords:['幻·偎取','4.10'], skills:['归还','逃亡','筹款']
  });
  generals.push({
    name:'杰伊戈路西亚·萨坦圣', alias:'科学防卫武神', portrait:'assets/generals/saturn.jpg',
    pack:'噩梦降临', faction:'政', baseHp:3, gender:'男', ability:'特',
    tags:['五老星','天龙人','深深海契约','人类','能力者'],
    skills:['契约','恶梦','革职','牛鬼'], derived:['广播']
  });
  generals.push({
    name:'安普里奥·伊万科夫', alias:'人妖王', portrait:'assets/generals/ivankov.jpg',
    pack:'噩梦降临', faction:'革', baseHp:4, gender:'人妖', ability:'特',
    tags:['革命军','卡玛巴卡王国','人类','原天龙人奴隶','能力者'],
    skills:['人妖','激素','桃色','试炼'], derived:['月步']
  });
  generals.push({
    name:'哗哗【MMA】', alias:'雨之神', portrait:'assets/generals/zaza.jpg',
    pack:'噩梦降临', faction:'政', baseHp:3, gender:'女', ability:'特',
    tags:['MMA'], skills:['梦魇','天洪','暴雨']
  });
  generals.push({
    name:'噩梦路飞', alias:'草帽小子', portrait:'assets/generals/nightmare_luffy.png',
    pack:'噩梦降临', faction:'贼', baseHp:1, initialArmor:1, gender:'男', ability:'特',
    tags:['草帽一伙','恐怖三桅帆船','人类','能力者'],
    keywords:['蒙奇·D·路飞【噩梦】','梦魇路飞','蒙奇·D·路飞【梦魇】','恐怖三诡帆船'],
    skills:['百影','念力','灌体'], derived:['暴风','剑师','暴走']
  });
  generals.push({
    name:'月光·莫利亚', alias:'恐怖三桅帆船船长', portrait:'assets/generals/moria.png',
    pack:'噩梦降临', faction:'贼', baseHp:3, gender:'男', ability:'特',
    tags:['恐怖三桅帆船','恐怖三桅帆船海贼团','王下七武海','人类','能力者'],
    keywords:['月光莫利亚','影影果实','Gecko Moria'],
    skills:['影切','入影','影影','颓萎'], derived:['失影']
  });
  const { hasConquerorHaki, derivedHeroes, cavendish } = typeof module !== 'undefined' ? require('./hero-profiles') : HeroProfiles;
  const prince={
    ...cavendish, name:'卡文迪许', portrait:'assets/generals/cavendish.png', alias:'海贼贵公子',
    pack:'噩梦降临', baseHp:3, keywords:['Cavendish','白马'], skills:['白马','公子','圆桌'],
    derived:['俊美','屠戮','极剑']
  };
  generals.push(prince);
  const skillPool = [...new Set(generals.flatMap(g=>g.skills.concat(g.derived || [])).concat('僵尸'))];
  // A silenced skill is still owned. Temporary changes of form replace skills.
  const isLocked = name => /^((领袖技|限定技)，)?锁定技/.test(skills[name]);
  const ownedSkills = p => {
    const current=p.darkWaterSkills || p.tankSkills || p.skills;
    return p.lockedSeal ? current.concat(p.sealedSkills) : current;
  };
  const courtMember = p => p.tags.some(tag=>tag==='大蛇' || tag==='御庭番众');
  const sameAllegiance = (p,q) => p.faction===q.faction && p.tags.length===q.tags.length &&
    p.tags.every(tag=>q.tags.includes(tag));
  const hasGender = p => p?.gender==='男' || p?.gender==='女';
  const trialCandidate = (t,owners) => t.gender==='男' && owners.some(owner=>owner!==t);
  const oppositeGender = (p,q) => hasGender(p) && hasGender(q) && p.gender!==q.gender;
  const lustBonus = (owner,other) => other?.gender==='女' && hasGender(owner) && owner.skills.includes('好色');
  const roundLiberator = p => p.skills.includes('解放');
  const protectedByRest = (actor,target) => actor!==target && target.resting;
  const needsRestoration = p => p.alive && (p.faceDown || p.linked || p.delays.length>0);
  const { cards, deck, allCards } = typeof module !== 'undefined' ? require('./deck') : ZhuLuDeck;
  const equipmentSlots = Object.freeze(['武器','防具','进攻船','防御船','宝具']);
  const isShip = c => ['进攻船','防御船'].includes(cards[c.name].slot);
  const red = c => c.suit === '♥' || c.suit === '♦';
  const attack = c => cards[c.name].attack;
  // Borrowed Sword requests a separate Slash. The trick itself deals no damage.
  const damageTricks = new Set(['单挑','箭雨','伏兵','火计','索贡','落雷']);
  const beneficialTricks = new Set(['休整','整军','解毒','易装','生命归还']);
  const attackCue = (p,targets,name,context,mode) => ({
    kind: 'attack', source: p.id, targets: targets.map(t => t.id), name,
    ...((name==='炎攻' || name==='攻') && p.skills.includes('火拳') ? {fireFist:'normal'} : {}),
    ...(context?.flurry ? {skill:'乱打'} : mode==='垂击' ? {skill:'垂击'} : {})
  });
  const useCue = (p,targets) => ({ kind:'use', source:p.id, targets:targets.map(t => t.id) });
  const moveCue = (from,to,count = 1) => ({ kind:'move', from:from?.id, to:to?.id, count });
  const area = p => [...p.hand, ...p.gear, ...p.delays];
  // Stored cards can be used or played, but are not hand costs or removable equipment.
  const storedCard = (p,c) => p.cargo.includes(c) || p.fortress.includes(c) || p.gold.includes(c);
  const goldAvailable = p => !p.goldUsed && p.gold.length>0 && p.skills.includes('存金');
  const playable = p => p.cargo.length || p.fortress.length || goldAvailable(p) ?
    p.hand.concat(p.cargo,p.skills.includes('坚城') ? p.fortress : [],goldAvailable(p) ? p.gold : []) : p.hand;
  function spend(p,c) {
    if (p.gold.includes(c)) {
      if (!goldAvailable(p)) throw new Error('本回合无法再使用存金');
      p.goldUsed=true;
      return remove(p.gold,c);
    }
    return remove(p.fortress.includes(c) ? p.fortress : p.cargo.includes(c) ? p.cargo : p.hand,c);
  }
  const black = suit => suit === '♠' || suit === '♣';
  const slot = (p, key) => p.gear.find(c => cards[c.name].slot === key);
  // Keep the physical card intact. Only its equipment effect changes on the wearer.
  const gearName = (p,c) => c && cards[c.name].slot==='武器' && p.skills.includes('秋水') ? '秋水' : c?.name;
  const weapon = p => gearName(p,slot(p,'武器'));
  // Name-only copies may stay in equipment or judgment zones, but vanish on removal.
  const virtualCopy = c => !!(c.writing || c.medicineCopy || c.coexistCopy);
  const point = c => ({A:1,J:11,Q:12,K:13}[c.rank] ?? Number(c.rank));
  // A Dodge against a Slash is used, even for a hidden Slash or via 护航.
  const replyIsUse = (need,context) => !!(context.forced || context.rescue || need==='驳令' ||
    (need==='闪' && context.useDodge));
  const armor = p => slot(p,'防具')?.name;
  const shellImmune = p => p.armor>0 && p.skills.includes('龟龟');
  const normalSlashFrom = (source,slash,ability) => slash==='攻' && !!source?.ability?.includes(ability);
  const rubberImmune = (p,source,element,slash) => p.skills.includes('橡胶') &&
    (element==='雷' || normalSlashFrom(source,slash,'射'));
  const growthImmune = (p,source,element,slash,spreading=false) => p.skills.includes('茂盛') &&
    (spreading || element==='雷' || normalSlashFrom(source,slash,'射'));
  const growthBonus = (source,element,slash) =>
    Number(element==='火') + Number(normalSlashFrom(source,slash,'斩'));
  const blackGun = (p,name) => name==='攻' && p?.skills.includes('黑枪');
  const blocksSlash = (protection,name,suit) =>
    (protection === '藤甲' && name==='攻') || (protection === '仁王盾' && black(suit));
  const pairedMode = mode => mode==='丈八蛇矛' || mode==='垂击' || mode==='铁拳';
  const canFortify = c => !cards[c.name].slot;
  const unlimitedWeapons = p => p.skills.includes('头目');
  const has = (p,name) => p.gear.some(c => gearName(p,c)===name);
  const shipCount = (p,key) => p.gear.filter(c=>cards[c.name].slot===key).length;
  function weaponRange(p,c) {
    const reach=gearName(p,c)==='秋水' ? autumnBlade.range : cards[c.name].range;
    return unlimitedWeapons(p) ? Math.max(0,reach-1) : reach;
  }
  function baseRange(p) {
    let longest;
    for (const c of p.gear) {
      if (cards[c.name].slot!=='武器') continue;
      longest=Math.max(longest ?? 0,weaponRange(p,c));
    }
    return longest ?? 1;
  }
  function range(p) {
    if (p.kindnessRange) return p.kindnessRange;
    return baseRange(p)+(p.skills.includes('坦克') ? p.fortress.length : 0);
  }
  const limit = p => p.catLaugh || has(p,'诸葛连弩') ? Infinity : 1;
  const ignoresSlashArmor = p => p.catLaugh || has(p,'青釭剑');
  const cardName = key => cards[key]?.label || key;
  // In rules and prompts, bare 【杀】 means any Slash. Keep printed card labels unchanged.
  const slashRefs = {攻:'普通【杀】',炎攻:'火【杀】',雷攻:'雷【杀】',刺攻:'刺【杀】'};
  const cardRef = key => slashRefs[key] || '【'+cardName(key)+'】';
  const cardLabel = c => c.suit + c.rank + ' ' + cardName(c.name) + (c.gift ? ' · 赠' : '');
  // Track only the original hand. Removing from a temporary choice list is not a transfer.
  const swordHands=new WeakMap();
  function leaveHand(list,c) {
    const mark=swordHands.get(c);
    if (mark && mark.hand===list) {
      c.name='攻';
      if (mark.label===undefined) delete c.label;
      else c.label=mark.label;
      swordHands.delete(c);
    }
    return c;
  }
  function emptyHand(p) {
    return p.hand.splice(0).map(c=>leaveHand(p.hand,c));
  }
  function remove(list, card) {
    const index = list.indexOf(card);
    if (index < 0) throw new Error('牌不在指定区域');
    return leaveHand(list,list.splice(index,1)[0]);
  }
  function shuffle(list, random) {
    for (let i = list.length - 1; i > 0; --i) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  function regularDraft(random = Math.random) {
    const role = identities[Math.floor(random()*identities.length)];
    return {role, choices:shuffle(generals.slice(),random).slice(0,4)};
  }

  // Setup uses captain-first seat numbers. Internally seat zero is always the human.
  function customLineup(lineup, human, random) {
    if (!Array.isArray(lineup) || lineup.length!==identities.length || lineup[0]?.role!=='主' ||
        !Number.isInteger(human) || human<0 || human>=lineup.length) throw new Error('座次无效');
    const pool = identities.slice();
    const available = generals.slice();
    const names = lineup.map(({role,general})=>{
      if (role!=='随机') {
        if (!pool.includes(role)) throw new Error('身份名额不足');
        remove(pool,role);
      }
      if (general==='随机') return null;
      const hero = available.find(h=>h.name===general);
      if (!hero) throw new Error('角色重复或不存在');
      return remove(available,hero);
    });
    shuffle(pool,random);
    shuffle(available,random);
    const seats = lineup.map(({role})=>role==='随机' ? pool.pop() : role);
    const rotate = list=>list.slice(human).concat(list.slice(0,human));
    return {seats:rotate(seats),names:rotate(names.map(h=>h || available.pop()))};
  }

  function randomLineup(role,general,random) {
    const pool = identities.slice();
    const own = role === '随机' ? pool[Math.floor(random()*pool.length)] : role;
    remove(pool, own);
    const seats = [own, ...shuffle(pool, random)];
    const chosen = generals.find(h => h.name === general);
    if (general !== '随机' && !chosen) throw new Error('未知角色');
    const names = shuffle(generals.filter(h => h !== chosen),random);
    if (chosen) names.unshift(chosen);
    return {seats,names};
  }

  function createPlayer(hero,role,id) {
    return {
      id, role, ...hero, tags:hero.tags.slice(), used: new Set(), toughCount:0, slaughterMarks:0, broadcast:false, spirits:0, soulMarks:0, fatigue:0, astral:0, timeMarks:0, poisonMarks:0, hiddenMarks:0,
      get acquiredSkills() {
        const innate=this.originalName===prince.name && this.personaSkills ? prince.derived : hero.skills;
        return ownedSkills(this).filter(s=>!innate.includes(s));
      },
      hp: (hero.initialHp ?? hero.baseHp) + Number(role === '主'),
      armor: hero.initialArmor ?? 0, trialMarks:0, trialPassed:false, rainMarks:0,
      shadowMarks:hero.skills.includes('百影') ? 1 : 0,
      max: hero.baseHp + Number(role === '主'),
      hand: [], gear: [], delays: [], cargo: [], cooking: [], books: [], souls: [], medicine: [], fortress: [], gold: [], writtenNames: new Set(), linked: false, faceDown:false, resting:false, alive: true,
      // Public evidence of allegiance, positive when helping the lord.
      support: role === '主' ? 5 : 0
    };
  }

  class Game {
    constructor({ role = '随机', general = '随机', lineup, human, random = Math.random, forecastHistory } = {}) {
      this.random = random;
      this.forecastHistory = forecastHistory;
      this.mode = lineup ? 'custom' : 'regular';
      const {seats,names} = lineup ? customLineup(lineup,human,random) : randomLineup(role,general,random);
      // Keep the eight original players for identity, scores and match history.
      this.players = seats.map((role,id)=>createPlayer(names[id],role,id));
      this.seats = this.players;
      this.lord = this.players.find(p => p.role === '主');
      this.room=this.players.find(t=>t.skills.includes('手术')) || null;
      this.active = this.lord;
      // Before the opening events, 求药 and the initial hands use the base deck.
      this.deck = this.players.some(p=>p.skills.includes('归还')) ? allCards : deck;
      // 牛鬼 changes the physical card across zones, never the printed catalogue.
      this.cardsById = this.deck.map(c=>({...c}));
      this.poisoned = new Map();
      this.pile = shuffle(this.cardsById.slice(0,deck.length),random);
      this.peachesChanged = false;
      this.discard = [];
      this.removed = [];
      this.harvest = null;
      this.log = [];
      this.round = 1;
      this.phase = '准备';
      this.winner = null;
      this.declaration = null;
      this.silence = null;
      this.treatments = [];
      this.guards = [];
      this.entrustment = null;
      this.concealed = new Map();
      this.buds = new Set();
      this.pendingCooking = new Set();
      this.unanswerableDelays = new WeakSet();
      this.resetTurn();
      // 求药 reserves the first card before the opening hands are dealt.
      const bepo=this.players.find(p=>p.skills.includes('求药'));
      if (bepo) {
        const c=this.top();
        bepo.medicine.push(c);
        this.record(bepo.name+' 发动【求药】，将 '+cardLabel(c)+' 正面朝上置于角色牌上',c,bepo);
      }
      for (const p of this.players) this.draw(p, 4);
      this.record('八人入座，各摸四张起始手牌。');
      this.record(`${this.lord.name} 亮明船长身份，先行出牌。`);
    }

    gainSkill(p,name) {
      // An inserted attack may have disabled skills while this effect was resolving.
      const key=p.darkWaterSkills ? 'darkWaterSkills' : p.tankSkills ? 'tankSkills' : 'skills';
      if (ownedSkills(p).includes(name)) return false;
      if (this.sealed(p,name)) p.sealedSkills.push(name);
      else if (name==='幽灵' && p.ghostIndex!=null) {
        p[key]=p[key].slice();
        p[key].splice(p.ghostIndex,0,name);
      } else p[key]=p[key].concat(name);
      if (name==='失影' && !p.lockedSeal) this.setSeal(p,'失影');
      if (name==='幽灵') delete p.ghostIndex;
      if (p.normalSkills && !p.normalSkills.includes(name)) p.normalSkills=p.normalSkills.concat(name);
      if (name==='蓝波') p.rumbleCount ??= 0;
      if (name==='百影' && !p.shadowMarks) {
        p.shadowMarks=1;
        p.max=1+Number(p===this.lord);
        p.hp=Math.min(p.hp,p.max);
      }
      return true;
    }

    *afterSkillLoss(p,lost) {
      // Remember actual losses even without 执念. Temporary seals never call this hook.
      for (const name of lost) (p.lostSkills ??= new Set()).add(name);
      if (lost.includes('失影') && p.lockedSeal==='失影') this.setSeal(p,false);
      if (lost.includes('月步') && p.trialGrant) p.trialGrant.skill=false;
      if (lost.includes('试炼')) yield* this.checkTrial();
      if (lost.includes('头目') && p.alive) {
        const extra=p.gear.filter(c=>cards[c.name].slot==='武器').slice(1);
        if (extra.length) yield* this.drop(p,extra,{message:p.name+' 失去【头目】，弃置多余的武器'});
      }
      for (let i=0;i<lost.length;i++) {
        if (!p.alive || this.winner || !p.skills.includes('执念')) break;
        yield* this.drawCards(p,1,'执念');
      }
    }

    *replaceSkills(p,removed,added=[],reason) {
      const lost=ownedSkills(p).filter(name=>removed.includes(name));
      const keep=name=>!lost.includes(name);
      for (const key of ['skills','darkWaterSkills','tankSkills','normalSkills','sealedSkills']) {
        if (p[key]) p[key]=p[key].filter(keep);
      }
      if (p.form && lost.includes(p.form)) {
        delete p.form;
        this.syncFormTags(p);
      }
      if (lost.includes('黑炭') && p.clanProtected) {
        p.clanProtected=false;
        this.syncSerpentSkills(p);
      }
      for (const name of added) this.gainSkill(p,name);
      if (reason && lost.length) {
        const cue={kind:'status',label:reason};
        if (reason==='暴食') cue.lost=lost[0];
        if (reason==='革职' || reason==='恶梦' || reason==='炸弹') cue.lostSkills=lost;
        yield this.event(p.name+' 因【'+reason+'】失去【'+lost.join('】【')+'】',p,null,cue);
      }
      yield* this.afterSkillLoss(p,lost);
    }

    *stripSkills(p,keep=[]) {
      // Clear delayed restorations too. A skill seal still ends at its usual time.
      const all=new Set(ownedSkills(p).concat(p.normalSkills || [],p.serpentSkills || []));
      p.skills=ownedSkills(p).filter(name=>keep.includes(name));
      if (p.lockedSeal) p.sealedSkills=[];
      if (p.darkWaterSkills) p.darkWaterSkills=p.skills;
      if (p.tankSkills) p.tankSkills=p.skills;
      delete p.normalSkills;
      delete p.serpentSkills;
      delete p.feigning;
      delete p.ghostIndex;
      delete p.clanProtected;
      if (p.rumble || p.form) {
        delete p.rumble;
        delete p.form;
        this.syncFormTags(p);
      }
      yield* this.afterSkillLoss(p,[...all].filter(name=>!keep.includes(name)));
    }

    restoreOptions(p) {
      const current=ownedSkills(p);
      // 夺刀 stays on the character card while lost for the active turn.
      return [...(p.lostSkills || [])].filter(name=>!current.includes(name) ||
        (name==='夺刀' && this.active===p && this.disarmLost));
    }

    restoreSkill(p,name) {
      if (!this.restoreOptions(p).includes(name)) return false;
      if (name==='夺刀' && this.active===p) this.disarmLost=false;
      this.gainSkill(p,name);
      return true;
    }

    reproductionPool() {
      // Only skills held now count, including sealed skills and resting characters.
      const inPlay=new Set(this.living.flatMap(ownedSkills));
      return skillPool.filter(s=>!inPlay.has(s));
    }

    *nightmare(p,t) {
      const cost=yield* this.choose(p,'恶梦','弃置一张手牌，令'+t.name+'失去“广播”标记和技能“广播”，从牌堆或弃牌堆中获得一张【毒】。',
        p.hand.slice(),cheap(this,p,p.hand),true);
      if (!cost) return;
      t=yield* this.retarget(p,'恶梦',t,this.skillTargets(p,'恶梦'),false,cost);
      if (this.winner || !p.alive || !p.hand.includes(cost)) return;
      yield* this.drop(p,[cost],{message:p.name+' 发动【恶梦】弃置一张手牌'});
      if (this.winner || !t.alive || t.resting || !t.broadcast) return;
      t.broadcast=false;
      if (ownedSkills(t).includes('广播')) yield* this.replaceSkills(t,['广播'],[],'恶梦');
      yield this.event(t.name+' 因【恶梦】失去“广播”标记',t,null,{kind:'status',label:'恶梦'});
      if (t.alive && !this.winner) yield* this.gainPoison(t,'恶梦');
    }

    // Obtaining a specific card is not a draw. No reshuffle or immediate transfer.
    *gainPoison(t,skill) {
      const found=this.takeNamedCard('毒');
      if (!found) return;
      const {card,fromDiscard}=found;
      this.concealed.delete(card);
      t.hand.push(card);
      yield this.event(t.name+' 因【'+skill+'】获得一张【毒】',t,card,{kind:'status',label:skill+'得毒',fromDiscard});
      yield* this.afterHandGain(t,[card]);
    }

    *checkTrial() {
      if (this.winner) return;
      const living=this.living;
      const owners=living.filter(p=>p.skills.includes('试炼'));
      if (!owners.length && !living.some(p=>p.trialPassed)) return;
      const women=living.filter(p=>p.gender==='女').length;
      for (const t of living) {
        const eligible=t.trialMarks===women && trialCandidate(t,owners);
        if (eligible===t.trialPassed || !t.alive || this.winner) continue;
        t.trialPassed=eligible;
        if (eligible) {
          // Only revoke what this grant actually added. 月步 can also come from 重现.
          const tags=['见闻色','武装色'].filter(tag=>!t.tags.includes(tag));
          t.trialGrant={skill:this.gainSkill(t,'月步'),tags};
          t.tags.push(...tags);
          yield this.event(t.name+' 通过【试炼】，获得【月步】和“见闻色”“武装色”标签，免疫性别转化',t,null,{kind:'status',label:'试炼'});
        } else {
          const grant=t.trialGrant;
          delete t.trialGrant;
          t.tags=t.tags.filter(tag=>!grant.tags.includes(tag));
          if (grant.skill) yield* this.replaceSkills(t,['月步']);
          yield this.event(t.name+' 的【试炼】效果消失',t,null,{kind:'status',label:'试炼失效'});
        }
      }
    }

    *changeGender(p,gender,source=p) {
      const before=p.gender;
      if (!p.alive || this.winner || before===gender) return;
      if (p.trialPassed) {
        yield this.event(p.name+' 因【试炼】免疫性别转化',p,null,{kind:'status',label:'试炼'});
        return;
      }
      p.gender=gender;
      yield this.event(p.name+' 因【激素】从“'+before+'”变为“'+gender+'”',p,null,
        {kind:'status',label:'激素',skill:'激素',injector:source.id,before,gender});
      if ((before==='男' && gender==='女') || (before==='女' && gender==='男')) {
        for (const owner of this.living) {
          if (owner===p || !owner.alive || !owner.skills.includes('桃色') || this.winner) continue;
          const n=owner.gender==='人妖' ? 2 : 1;
          if (gender==='女') yield* this.discardForSkill(p,'桃色',n);
          else yield* this.drawCards(owner,n,'桃色');
        }
      }
      yield* this.checkTrial();
      if (p.alive && !this.winner && p.skills.includes('人妖')) yield* this.drawCards(p,1,'人妖');
    }

    *moveDress(owner,t) {
      if (has(t,'女装')) return;
      const found=this.takeNamedCard('女装');
      let dress=found?.card, from;
      if (dress) {
        this.concealed.delete(dress);
      } else {
        from=this.living.find(p=>has(p,'女装'));
        if (!from) {
          this.record('【激素】未找到可置入装备区的【女装】');
          return;
        }
        dress=from.gear.find(c=>gearName(from,c)==='女装');
        remove(from.gear,dress);
        yield* this.lostGear(from,dress,owner);
      }
      const zone=from ? from.name : found.fromDiscard ? '弃牌堆' : '牌堆';
      yield this.event(owner.name+' 发动【激素】，将'+zone+'的【女装】置入'+t.name+'的装备区',t,dress,
        {...moveCue(from,t),fromDiscard:!!found?.fromDiscard});
      yield* this.equip(t,dress,owner);
    }

    *offerHormones(p,t) {
      if (!p?.alive || !t?.alive || p===t || p.hormoneUsed || !p.skills.includes('激素') ||
          !hasGender(t) || this.winner) return;
      const male=t.gender==='男';
      const recommend=male ? threat(this,p,t)>0 : p.skills.includes('桃色');
      const reason='对方为'+t.name+'（'+t.gender+'），是否进行判定？受到和造成伤害共用本回合一次机会。';
      if (!(yield* this.confirm(p,'激素',reason,recommend))) return;
      // Reserve the use before judgment. 乐师 can inflict damage during the same judgment.
      p.hormoneUsed=true;
      const first=yield* this.judge(p,'激素');
      if (!first || this.winner || !t.alive) return;
      const firstBlack=black(this.suit(p,first));
      if (!male) {
        if (firstBlack) yield* this.changeGender(t,'男',p);
        return;
      }
      if (!firstBlack) {
        yield* this.changeGender(t,'女',p);
        return;
      }
      const next=yield* this.judge(p,'激素');
      if (!next || this.winner || !t.alive) return;
      if (!black(this.suit(p,next))) {
        yield* this.moveDress(p,t);
        return;
      }
      t.trialMarks++;
      yield this.event(t.name+' 因【激素】获得一枚“炼”标记',t,null,{kind:'status',label:'炼 +1',skill:'激素'});
      yield* this.checkTrial();
    }

    *checkBroadcast() {
      for (const t of this.seats) {
        if (this.winner || !t.alive || !t.skills.includes('革职')) continue;
        if (this.seats.some(q=>q!==t && q.alive && !q.broadcast)) continue;
        yield* this.replaceSkills(t,['契约','革职'],[],'革职');
      }
    }

    // Only the final designated set counts. A response, a redirected effect and
    // each individual hit of a multi-target card are not new designations.
    *designateCard(p,targets,material) {
      if (targets.length!==1 || !targets[0]?.alive || this.winner) return;
      const t=targets[0];
      const owner=t!==p && t.skills.includes('革职') ? t : null;
      const draw=p.gender==='女' && t.skills.includes('公子');
      if (!draw && (!p.skills.includes('广播') || t.broadcast)) return owner;
      // On a failed draw run() closes the stack immediately. Until we return,
      // the caller cannot settle a pending Slash, rescue, delay or equipment card.
      try {
        if (draw) yield* this.drawCards(t,1,'公子',{skill:'公子',...(!this.quietFor() && {sender:p.id})});
        if (!p.skills.includes('广播') || t.broadcast || !t.alive || this.winner) {
          material=null;
          return owner;
        }
        yield* this.drawCards(t,1,'广播');
        if (t.alive && !this.winner) yield* this.gainPoison(t,'广播');
        if (t.alive && !this.winner && !t.broadcast) {
          t.broadcast=true;
          yield this.event(t.name+' 获得“广播”标记',t,null,{kind:'status',label:'广播',sender:p.id});
          yield* this.checkBroadcast();
        }
        material=null;
        return owner;
      } finally {
        if (material && this.winner==='平局') yield* this.moveToDiscard([material],p);
      }
    }

    get dismissalAmount() {
      return this.living.filter(t=>t.faction==='政').length+1;
    }

    *dismiss(p,owner) {
      if (!owner || !p.alive || this.winner) return;
      const end=this.active===p && this.phase==='出牌' && (!this.skipPlay || this.extraPlay);
      if (end) this.playEnded=true;
      const effects=[];
      if (end) effects.push('结束出牌阶段');
      if (!p.broadcast) effects.push('获得“广播”标记');
      p.broadcast=true;
      if (this.gainSkill(p,'广播')) effects.push('获得技能【广播】');
      const x=this.dismissalAmount;
      p.dismissBonus+=x;
      effects.push('本回合手牌上限 +'+x);
      yield this.event(owner.name+' 发动【革职】，'+p.name+effects.join('，'),p,null,{kind:'status',label:'革职',amount:x});
      yield* this.drawCards(p,x,'革职');
      yield* this.checkBroadcast();
    }

    *recreate(p) {
      const pool=[...p.hand,...p.gear];
      const cost=yield* this.choose(p,'重现','弃置一张手牌或装备牌，随机获得一个场上没有的技能。',pool,cheap(this,p,pool),true);
      if (!cost) return;
      this.phaseUsed.add('重现');
      yield* this.drop(p,[cost],{message:p.name+' 发动【重现】弃置一张牌'});
      if (!p.alive || this.winner) return;
      const options=this.reproductionPool();
      if (!options.length) return;
      const name=options[Math.floor(this.random()*options.length)];
      const firstShadow=name==='百影' && !p.shadowMarks;
      this.gainSkill(p,name);
      if (p===this.lord) yield* this.afterSkillLoss(p,this.refreshKurozumi());
      yield this.event(p.name+' 因【重现】获得【'+name+'】',p,null,{kind:'status',label:'重现',gained:name,...(firstShadow && {firstShadow})});
      if (name==='契约' || name==='革职') yield* this.checkBroadcast();
      if (name==='试炼') yield* this.checkTrial();
      if (name==='念力') yield* this.clearMind(p);
    }

    *devour(p,dead) {
      p.devourRound=this.round;
      const before=p.shadowMarks;
      const gained=[];
      for (const name of ownedSkills(dead)) {
        if (this.gainSkill(p,name)) gained.push(name);
      }
      if (p===this.lord) yield* this.afterSkillLoss(p,this.refreshKurozumi());
      const text=gained.length ? '获得【'+gained.join('】【')+'】' : '没有新的技能可获得';
      yield this.event(p.name+' 对'+dead.name+'发动【吞食】，'+text,p,null,
        {kind:'status',label:'吞食',from:dead.id,...(!before && gained.includes('百影') && {firstShadow:true})});
      if (gained.includes('念力')) yield* this.clearMind(p);
    }

    *gluttony(p) {
      if (this.round===1 || !p.alive || !p.skills.includes('暴食') || p.devourRound===this.round-1) return;
      const options=p.acquiredSkills;
      if (!options.length) return;
      const name=options[Math.floor(this.random()*options.length)];
      yield* this.replaceSkills(p,[name],[],'暴食');
    }
    // Consume only on a use, before nested actions can spend the same effect.
    takeLifeReturn(p) {
      const buff=p.lifeReturn;
      if (buff) p.lifeReturn=null;
      return buff;
    }
    sealed(p,name) {
      return !!p.lockedSeal && isLocked(name) && !(p.lockedSeal==='失影' && name==='失影');
    }
    // A temporary full seal takes precedence. Rebuild from still-owned skills
    // so neither a real loss nor acquiring a skill during either seal is undone.
    setSeal(p,kind) {
      const owned=ownedSkills(p);
      const all=p.sealOrder ? p.sealOrder.filter(s=>owned.includes(s)).concat(owned.filter(s=>!p.sealOrder.includes(s))) : owned;
      if (kind) {
        p.lockedSeal=kind;
        p.sealOrder=all;
        p.sealedSkills=all.filter(s=>this.sealed(p,s));
      } else {
        delete p.lockedSeal;
        delete p.sealOrder;
        delete p.sealedSkills;
      }
      const active=all.filter(s=>!this.sealed(p,s));
      if (p.darkWaterSkills) p.darkWaterSkills=active;
      if (p.tankSkills) p.tankSkills=active;
      if (!p.darkWaterSkills) p.skills=p.tankSkills ? active.filter(s=>!isLocked(s)) : active;
    }
    *sealLockedSkills(targets) {
      for (const p of targets) {
        if (!p?.alive || p.lockedSeal===true) continue;
        this.setSeal(p,true);
        yield this.event(p.name+' 因【生命归还】锁定技失效，直到本回合结束',p,null,{kind:'status',label:'锁定技失效'});
        if (p.sealedSkills.includes('试炼')) yield* this.checkTrial();
      }
    }
    restoreTurnSkills() {
      for (const p of this.seats) {
        if (p.darkWaterSkills) {
          p.skills=p.darkWaterSkills;
          delete p.darkWaterSkills;
        }
        if (p.lockedSeal===true) this.setSeal(p,ownedSkills(p).includes('失影') ? '失影' : false);
        if (p.ghostIndex!=null) this.gainSkill(p,'幽灵');
      }
    }
    resetActor(p) {
      p.contractPenalty=0;
      p.escapeBonus=0;
      p.dismissBonus=0;
      p.enduringBonus=0;
      p.inspired = 0;
      p.drank = false;
      p.oiranUsed=false;
      p.cookingRecipients=new Set();
      p.kindnessRange=0;
      p.hammerUsed = false;
      p.goldUsed = false;
      p.reformUsed = false;
      p.hormoneUsed = false;
      p.appealUsed = false;
      p.shipDoctorUsed = false;
      p.nightmareDrawn = false;
      p.canineSlashUsed = false;
      p.catLaugh = false;
      p.freedomUsed = false;
      p.writingUsed = false;
      p.lastHandName = null;
    }
    resetTurn() {
      this.restoreTurnSkills();
      this.playEnded=false;
      this.brotherGuards=new Set();
      this.hurtThisTurn=new Set();
      this.dealtThisTurn=new Set();
      this.openDoor=null;
      for (const p of this.seats) this.resetActor(p);
      this.attacks = 0;
      this.wineTargets = new Map();
      this.recastCards = new Set();
      this.yamataSpent = new Set();
      this.tributePartners = new Set();
      this.negative=null;
      this.sent = false;
      this.stored = false;
      this.buddhaSeals = [];
      this.skipDraw = false;
      this.skipPlay = false;
      this.theftUsed=new Set();
      this.fruitTarget = null;
      this.strawHatOut = false;
      this.strawHatIn = false;
      this.rubberSources = new Map();
      this.lookout = null;
      this.disarmLost = false;
      this.wanoHit = false;
      this.smileHp = null;
      this.phaseUsed = new Set();
      this.extraPlay = false;
      this.ransomCount = 0;
    }
    get living() { return this.seats.filter(p => p.alive); }
    ownTurn(p) { return p===this.active && !['开局','轮开始','结算'].includes(this.phase); }
    order(first) {
      return [...this.seats.slice(first.id), ...this.seats.slice(0, first.id)].filter(p => p.alive);
    }
    claimFixesDistance(p,q) {
      const claim = this.activeDeclaration;
      return !!claim && !claim.resolution && p!==q && ((q===claim.target && claim.believers.has(p)) ||
        (p===claim.target && claim.believers.has(q)));
    }
    distance(p, q, sourceSkills=p.skills) {
      const d=this.baseDistance(p,q,sourceSkills);
      if (d<=1 || !sourceSkills.includes('圆桌')) return d;
      return this.living.some(t=>t!==q && this.baseDistance(p,t,sourceSkills)>d) ? d : 1;
    }
    baseDistance(p,q,sourceSkills) {
      if (p === q) return 0;
      if (this.claimFixesDistance(p,q)) return 1;
      const shuttle=sourceSkills.includes('穿梭');
      if (!shuttle && has(q,'驽马')) return 1;
      const alive = this.living;
      const diff = Math.abs(alive.indexOf(p) - alive.indexOf(q));
      return Math.max(1, Math.min(diff, alive.length - diff)
        + (shuttle ? 0 : shipCount(q,'防御船'))
        - (q.skills.includes('穿梭') ? 0 : shipCount(p,'进攻船'))
        - Number(shuttle)
        - Number(sourceSkills.includes('月步')) + Number(q.skills.includes('月步'))
        - Number(sourceSkills.includes('人兽') || sourceSkills.includes('兽类'))
        + (q.skills.includes('出窍') ? q.astral : 0)
        + Number(p.faction==='政' && q.skills.includes('逃亡'))
        + Number(q.skills.includes('兽类')) + Number(q.skills.includes('脚力')));
    }
    swimReach(p,q) {
      return p.skills.includes('游泳') && q.gear.length>0;
    }
    // Card-specific exemptions never change seat distance or skill ranges.
    unlimitedReach(p,q) {
      return !!p.lifeReturn || p.skills.includes('橡胶') || this.swimReach(p,q) || this.mirrorReach(p,q) || this.roomTarget(p,q);
    }
    roomTarget(p,q) {
      return !!q && q===this.room && q.alive && p.alive && p.skills.includes('手术');
    }
    canAttackAgain(p) {
      return this.attacks<limit(p);
    }
    *moveRoom(p) {
      if (!this.room || !p.skills.includes('手术')) return;
      const pool=this.skillRecipients(p).filter(t=>t!==this.room);
      const reason='「Room」当前在'+(this.room===p?'你':this.room.name)+'身上。是否转移「Room」？';
      const target=yield* this.chooseSkillTarget(p,'手术',reason,pool,roomChoice(this,p,pool),true);
      if (!target) return;
      this.room=target;
      yield this.event(p.name+' 将「Room」转移给'+target.name,target,null,{kind:'status',label:'Room',ownerName:p.name});
    }
    *settleSurgery(p) {
      if (!p.skills.includes('手术')) return;
      for (const t of this.order(p)) {
        if (this.winner || !p.alive) break;
        if (!t.alive || !t.slaughterMarks || t===this.room) continue;
        yield* this.loseHp(t,1,'手术');
        if (t.alive && !this.winner) {
          t.slaughterMarks--;
          yield this.event(t.name+' 移去一枚「屠」，剩余 '+t.slaughterMarks+' 枚',t,null,{kind:'status',label:'屠 −1'});
        }
      }
    }
    heartCosts(p) {
      return [...p.hand,...p.gear].filter(c=>this.suit(p,c)==='♥');
    }
    *heart(p,target) {
      const pool=this.heartCosts(p);
      const cost=yield* this.choose(p,'心脏','弃置一张红桃牌，令'+target.name+'回复 1 点体力。',pool,cheap(this,p,pool),true);
      if (!cost) return;
      this.phaseUsed.add('心脏');
      yield* this.drop(p,[cost],{message:p.name+' 发动【心脏】，弃置一张红桃牌'});
      if (!this.winner && target.alive) {
        this.signal(p,target,true);
        yield* this.heal(target,p,target.name+' 因【心脏】回复 1 点体力');
      }
    }
    *offerImmortality(target) {
      if (target.resting) return false;
      for (const p of this.living) {
        if (p!==target && p.skills.includes('永生') && !p.used.has('永生') && (yield* this.grantImmortality(p,target))) return true;
      }
      return false;
    }
    *revive(target,source,skill) {
      yield* this.restore(target,source);
      if (!target.alive || this.winner) return;
      const text=target.name+' 因【'+skill+'】复活，体力恢复至 '+target.max+' 点';
      if (target.hp<target.max) {
        yield* this.heal(target,source,text,null,{kind:'recover',skill},target.max-target.hp);
      } else {
        // 直接死亡时可能仍是满体力。
        yield this.event(text,target,null,{kind:'status',skill,label:'复活'});
      }
      if (target.alive && !this.winner) yield* this.drawCards(target,3,skill);
    }
    *grantImmortality(p,target) {
      const cost=p.hand.length ? '弃置全部 '+p.hand.length+' 张手牌，' : '你没有手牌，可直接发动。';
      const prompt=target.name+'即将死亡。'+cost+'令其复活，复原角色牌、恢复所有体力并摸 3 张牌。你将获得【屠心】，下个回合开始时结算所有「屠」后死亡。';
      const recommend=p.role!=='主' && p.role!=='内' && threat(this,p,target)<0 &&
        (target===this.lord || p.hp<=1 || (p.role==='反' && this.lord.slaughterMarks>=this.lord.hp));
      if (!(yield* this.confirm(p,'永生',prompt,recommend))) return false;
      // Reserve the limited use before discarded poison can start another rescue.
      p.used.add('永生');
      if (p.hand.length) yield* this.drop(p,p.hand.slice(),{message:p.name+' 发动【永生】，弃置所有手牌'});
      else yield this.event(p.name+' 发动【永生】',p);
      if (!target.alive || this.winner) return true;
      yield* this.revive(target,p,'永生');
      if (p.alive && !this.winner) {
        this.signal(p,target,true);
        this.gainSkill(p,'屠心');
        yield this.event(p.name+' 获得【屠心】',p,null,{kind:'status',label:'屠心'});
      }
      return true;
    }
    *heartSlaughter(p) {
      yield this.event(p.name+' 发动【屠心】',p,null,{kind:'status',label:'屠心'});
      // Include Room. Each seat loses its entire count in a single event.
      for (const t of this.order(p)) {
        if (!p.alive || this.winner) return;
        if (t.alive && t.slaughterMarks) yield* this.loseHp(t,t.slaughterMarks,'屠心');
      }
      if (p.alive && !this.winner) yield* this.die(p,null);
    }
    hasMirror(p) { return p.alive && !!p.mirror; }
    mirrorReach(p,q) { return p!==q && this.hasMirror(p) && this.hasMirror(q); }
    // Reserve the round before dropping cards: equipment loss can start a nested effect.
    *payReflection(owner,reason,recommend,pool=[...owner.hand,...owner.gear]) {
      const best=cheap(this,owner,pool);
      if (!best) return false;
      const suggest=recommend && value(this,owner,best)<9 ? best : null;
      const cost=yield* this.choose(owner,'反射',reason,pool,suggest,true);
      if (!cost) return false;
      owner.reflectionRound=this.round;
      yield* this.drop(owner,[cost],{message:owner.name+' 发动【反射】弃置一张牌'});
      return true;
    }
    canReflect(p) {
      return p.alive && p.skills.includes('反射') && p.reflectionRound!==this.round && (p.hand.length || p.gear.length);
    }
    *retarget(actor,name,t,legal,benefit,material) {
      if (!t || this.winner || !this.hasMirror(t)) return t;
      for (const owner of this.living) {
        if (!this.canReflect(owner)) continue;
        const chosen=yield* this.redirect(owner,actor,name,t,legal,benefit,material);
        if (chosen!==t) return chosen;
      }
      return t;
    }
    *redirect(owner,actor,name,t,legal,benefit,material) {
      // A copied 反射 must leave the current skill its comparison card or material.
      const keepHand=owner===actor && ['夺刀','魅惑','狂死'].includes(name) && actor.hand.length===1;
      const costs=(keepHand ? owner.gear : [...owner.hand,...owner.gear]).filter(c=>c!==material);
      if (!costs.length) return t;
      // Redirecting may ignore the original range or return an attack to its source.
      // Preserve required material for comparisons, delayed tricks and 借刀杀人.
      const needsHand=['夺刀','隐居','瞭望','火计','索贡'].includes(name);
      const options=this.living.filter(x=>{
        if (x===t || !this.hasMirror(x) || x.resting) return false;
        if (name==='魅惑' && !hasGender(x)) return false;
        if (cards[name] && !this.canTarget(actor,x,name,true)) return false;
        if (needsHand && (!x.hand.length || (x===owner && x.hand.length===1 && !x.gear.length))) return false;
        if (['借势','服药','缚身','求援','仁义','夺刀','心脏','狂死','书室','烹刑','筹款','恶梦','炸弹'].includes(name) && !legal?.includes(x)) return false;
        if (['围城','断粮','落雷'].includes(name) && x.delays.some(c=>c.name===name)) return false;
        return x!==actor || !['书室','夺刀','隐居','瞭望','互市','夺粮','索贡','魅惑','鹿角','供金','蒙士'].includes(name);
      });
      if (!options.length) return t;
      const hidden=cards[name] && this.quietFor(owner);
      const helpful=benefit ?? ['休整','分粮','药','酒','整军','解毒','易装','生命归还','橘园','赎女','解放','大话','寻医','藏孤','心脏','援兄','托志','烹刑','藏子','服毒','父爱','筹款'].includes(name);
      const score=x=>{
        const hostility=threat(this,owner,x);
        if (hidden) return x===owner ? -10 : hostility;
        if (['药','解毒','橘园','休整','烹刑'].includes(name) && x.hp>=x.max) return 0;
        if (name==='连营') return x.linked ? -hostility : hostility;
        if (['拆营','夺粮','互市'].includes(name) && !area(x).length) return 0;
        return (helpful ? -hostility : hostility)*(x.hp<=1 ? 1.45 : 1);
      };
      const best=options.slice().sort((a,b)=>score(b)-score(a))[0];
      const suggest=hidden ? t===owner : score(best)>score(t)+0.5;
      const label=hidden ? '一张暗牌' : cardRef(name);
      const reason=actor.name+(cards[name]?'使用':'发动')+label+'，目标为'+t.name+'。选择另一名有“镜”的角色，再弃置一张牌改指。';
      const chosen=yield* this.choose(owner,'反射',reason,options,suggest?best:null,true);
      if (!chosen) return t;
      const pool=needsHand && chosen===owner && owner.hand.length===1 ? owner.gear.slice() : costs;
      if (!(yield* this.payReflection(owner,'弃置一张牌，将目标改为'+chosen.name+'。',true,pool))) return t;
      yield this.event(owner.name+' 发动【反射】，将目标由'+t.name+'改为'+chosen.name,owner,null,
        {kind:'status',label:'反射',...(!this.quietFor() && {mirrorFrom:t.id,mirrorTo:chosen.id})});
      return chosen;
    }
    *chooseSkillTarget(actor,skill,reason,options,...args) {
      const target=yield* this.choose(actor,skill,reason,options,...args);
      return yield* this.retarget(actor,skill,target,options,skill==='自陨'?true:skill==='大话'?false:undefined);
    }
    // Single-target effects follow the new target. Multi-target effects keep the
    // original targets and skip only the marked recipients during resolution.
    *reflected(actor,name,targets,benefit,detail='') {
      if (!targets.length || this.winner) return [];
      if (targets.length===1) {
        targets[0]=yield* this.retarget(actor,name,targets[0],undefined,benefit?.(targets[0]));
        return [];
      }
      for (const owner of this.living) {
        if (!this.canReflect(owner)) continue;
        const exempt=yield* this.reflectGroup(owner,actor,name,targets,benefit,detail);
        if (exempt.length) return exempt;
      }
      return [];
    }
    *reflectGroup(owner,actor,name,targets,benefit,detail) {
      const mirrors=targets.filter(t=>this.hasMirror(t));
      if (!mirrors.length) return [];
      const hidden=cards[name] && this.quietFor(owner);
      const label=hidden ? '一张暗牌' : cardRef(name);
      const reason=actor.name+(cards[name]?'使用':'发动')+label+detail+'。弃置一张牌，令其对'+
        mirrors.map(t=>t===owner?'你':t.name).join('、')+'无效。';
      const helpful=benefit ?? (t=>name==='连营' ? t.linked :
        ['休整','分粮','药','酒','整军','解毒','易装','生命归还','橘园','赎女','解放','大话'].includes(name));
      const score=mirrors.reduce((sum,t)=>sum+threat(this,owner,t)*(helpful(t)?1:-1),0);
      const recommend=hidden ? mirrors.includes(owner) : score>0;
      if (!(yield* this.payReflection(owner,reason,recommend))) return [];
      yield this.event(owner.name+' 发动【反射】，对'+mirrors.map(t=>t.name).join('、')+'无效',owner,null,
        {kind:'status',label:'反射',...(!this.quietFor() && {mirrorTargets:mirrors.map(t=>t.id)})});
      return mirrors;
    }
    hasSilence(p) { return !!this.silence?.group.includes(p); }
    // Keep single-effect access for existing callers. 筹款 can grant a second use
    // before the previous 寻医 or 藏孤 has ended.
    get treatment() { return this.treatments[0] || null; }
    set treatment(value) { this.treatments=value ? [value] : []; }
    get guard() { return this.guards[0] || null; }
    set guard(value) { this.guards=value ? [value] : []; }
    protected(p,actor) {
      return !!this.guards.length && this.guards.some(({target,owner})=>target===p && owner.alive && owner!==actor);
    }
    tributeBetween(p,q) {
      return (p===this.active && this.tributePartners.has(q)) ||
        (q===this.active && this.tributePartners.has(p));
    }
    // 休整 leaves the seat in play. Preserve ordinary distances and existing effects.
    skillRecipients(p,seats=this.living) {
      return seats.filter(t=>!protectedByRest(p,t));
    }
    fromHand(p,card,mode) {
      return mode!=='赠予' && mode!=='信鸽' && mode!=='木牛流马' && !pairedMode(mode) &&
        p.hand.includes(card.timeCost || card.delayCost || card);
    }
    canTarget(p,q,name,fromHand=false) {
      if (this.tributeBetween(p,q)) return false;
      return this.canSelect(p,q,name);
    }
    bindingBlocks(q,name) {
      if (q.skills.includes('念力') && cards[name]?.kind==='延时') return true;
      return (name==='围城' || name==='断粮') && (q.skills.includes('缚身') || q.skills.includes('不眠'));
    }
    canSelect(p,q,name) {
      if (this.bindingBlocks(q,name)) return false;
      if (name==='借势' && p!==q && q.skills.includes('仁义')) return false;
      if (!q.alive || protectedByRest(p,q)) return false;
      if (name && p!==q && q.skills.includes('佛陀') &&
          ['锦囊','延时'].includes(cards[name]?.kind) && !damageTricks.has(name)) return false;
      if (p!==q && this.protected(q,p)) return false;
      return p !== this.active || this.phase !== '出牌' || !this.hasSilence(p) || this.hasSilence(q);
    }
    inAttackRange(p,q,reach=range(p)) {
      return p.alive && q.alive && this.distance(p,q) <= reach;
    }
    silenceGroups(p) {
      if (!p.skills.includes('寂静') || !p.alive || p.hp < 1) return [];
      // The owner joins automatically, so the two seats beside them are consecutive.
      const others = this.living.filter(t=>t!==p);
      const groups = [];
      for (const first of others) {
        const group = [];
        for (const q of this.order(first)) {
          if (q===p) continue;
          if (group.length === p.hp || q.resting || !this.inAttackRange(p,q)) break;
          group.push(q);
          // Include the whole circle only once, regardless of the starting seat.
          if (group.length < others.length || first === others[0]) groups.push(group.slice());
        }
      }
      return groups;
    }
    *offerBuddha(p) {
      if (!p.skills.includes('大佛')) return;
      const c = yield* this.judge(p,'大佛');
      if (!c) return;
      // A second play phase can add a seal. A single use still triggers only once.
      // 【大佛】限制手牌，不指定角色，不能触发【反射】。
      const exempt=this.living.filter(t=>t!==p && t.resting);
      this.buddhaSeals.push({suit:this.suit(p,c),rank:c.rank,hidden:this.isHidden(c),exempt});
    }
    matchesBuddha(p,c) {
      // 收容 can choose an unsealed rank, but never changes a suit or the printed card.
      const flexible=p.skills.includes('收容') && p.hand.includes(c);
      return this.buddhaSeals.some(seal=>!seal.exempt.includes(p) &&
        (seal.suit===this.suit(p,c) || (!flexible && seal.rank===c.rank)));
    }
    blockedHand(p,c) {
      return p.hand.includes(c) && (p.resting || this.negative===p || (this.active!==p && this.matchesBuddha(p,c)));
    }
    marshalBlocks(p) {
      return this.active===this.lord && this.lord.alive && this.lord.skills.includes('元帅') && p.faction==='贼';
    }
    *applyBuddha(p,card) {
      if (p!==this.active || !p.skills.includes('大佛') || !this.matchesBuddha(p,card)) return false;
      yield this.event(p.name+' 发动【大佛】，此牌无法被响应，摸一张牌',p,null,{kind:'status',label:'大佛'});
      yield* this.drawCards(p,1,'大佛');
      return true;
    }
    *offerSilence(p) {
      const groups = this.silenceGroups(p);
      if (!groups.length) return;
      const score = group => group.reduce((sum,t) =>
        sum + (this.protected(t) ? -1 : threat(this,p,t)),0);
      const best = groups.slice().sort((a,b) => score(b)-score(a))[0];
      const group = yield* this.choose(p,'寂静',`在攻击范围 ${range(p)} 内选择至多 ${p.hp} 名连续的其他角色。你自动获得“静”，不占名额。你和他们在各自的出牌阶段只能对有“静”的角色用牌。`,
        groups,score(best)>0 ? best : null,true);
      // A pending choice must still be a legal interval at resolution.
      if (!group || !this.silenceGroups(p).some(current =>
        current.length === group.length && current.every((t,i) => t === group[i]))) return;
      const exempt=yield* this.reflected(p,'寂静',group);
      const marked=[p,...group.filter(t=>!exempt.includes(t))];
      this.silence = {owner:p,group:marked};
      yield this.event(`寂静 · ${marked.map(t=>t.name).join('、')}获得「静」`,p,null,
        {kind:'status',label:'静'});
    }
    movableDelays(p) {
      const moves = [];
      for (const from of this.skillRecipients(p)) {
        for (const card of from.delays) {
          const targets = this.living.filter(t => t !== from && this.canSelect(p,t) && !this.bindingBlocks(t,card.name) &&
            !t.delays.some(c=>c.name === card.name));
          if (targets.length) moves.push({from,card,targets});
        }
      }
      return moves;
    }
    *offerMedicine(p) {
      if (!p.skills.includes('服药')) return;
      const initial = this.movableDelays(p);
      if (!initial.length) return;
      const helpful = move => threat(this,p,move.from) < 0 && move.targets.some(t=>threat(this,p,t)>0);
      if (!(yield* this.confirm(p,'服药','失去 1 点体力，再移动场上的一张延时锦囊。是否发动？',
          p.hp > 1 && initial.some(helpful)))) return;
      yield* this.loseHp(p,1,'服药');
      if (!p.alive || this.winner) return;
      // Rescue can change the table. Choose the card only after paying the cost.
      const moves = this.movableDelays(p);
      if (!moves.length) return;
      const best = moves.find(helpful) || moves[0];
      const picked = yield* this.choose(p,'服药','选择要移动的延时锦囊。',moves.map(m=>m.card),best.card);
      const {from,card,targets} = moves.find(m=>m.card===picked);
      const enemy = targets.slice().sort((a,b)=>threat(this,p,b)-threat(this,p,a))[0];
      const to = yield* this.chooseSkillTarget(p,'服药','选择移入谁的判定区。',targets,enemy);
      to.delays.push(remove(from.delays,card));
      const label = this.isHidden(card) ? '暗牌' : cardName(card.name);
      yield this.event(`${p.name} 将${from.name}的${label}移至${to.name}的判定区`,to,
        this.isHidden(card) ? null : card,moveCue(from,to));
    }
    tankCrew(p) {
      if (p!==this.lord || !p.skills.includes('匪帮')) return 0;
      return this.living.filter(t=>t!==p && t.tags.includes('火焰坦克海贼团')).length;
    }
    fortressLimit(p) {
      return Math.ceil(Math.max(0,p.hp)/2)+this.tankCrew(p);
    }
    *fortify(p) {
      const reason=this.quietPlay ? '寂静 · 暗置一张非装备手牌，仅有“静”的角色可见。' :
        '选择一张非装备手牌正面朝上置于角色牌上。'+(this.poisonCost(p) ? '公开放入【毒】会失去体力。' : '');
      const pool=p.hand.filter(canFortify);
      const card=yield* this.choose(p,'坚城',reason,pool,fortressChoice(this,p,pool),true);
      if (!card) return;
      this.phaseUsed.add('坚城');
      p.fortress.push(remove(p.hand,card));
      // Forget earlier concealment. The current play phase determines the audience.
      this.concealed.delete(card);
      const hidden=this.quietPlay;
      const action=hidden ? '暗置' : '公开放置';
      yield this.event(p.name+' 在【坚城】中'+action+'「'+cardLabel(card)+'」',p,card,{kind:'status',label:'坚城'});
      if (card.name==='毒' && !hidden) yield* this.poison(p,1);
      yield* this.offerFreedom(p);
    }
    *trimFortress(p) {
      if (!p.alive || this.winner || !p.fortress.length) return;
      const excess=p.fortress.length-this.fortressLimit(p);
      if (excess<=0) return;
      const pool=p.fortress.slice();
      const suggested=pool.slice().sort((a,b)=>fortressValue(this,p,a)-fortressValue(this,p,b)).slice(0,excess);
      const removed=excess===pool.length ? pool : yield* this.chooseMany(p,'坚城',
        '超过上限，请从角色牌上选择 '+excess+' 张牌弃置。',pool,excess,suggested);
      for (const c of removed) {
        remove(p.fortress,c);
        this.concealed.delete(c);
        if (this.quietPlay || this.hasSilence(p)) this.conceal(c);
      }
      const notice=this.event(p.name+' 弃置了【坚城】中超出上限的 '+excess+' 张牌',p,null,null,removed);
      yield* this.discardCards(removed);
      yield notice;
    }
    skillTargets(p,skill) {
      if (this.playEnded || this.phase !== '出牌' || this.active !== p || (this.skipPlay && !this.extraPlay) || !p.alive || p.used.has(skill)) return [];
      // 文书放书按阶段计次，移去两张书转化牌的次数另计。
      if (skill!=='文书' && this.phaseUsed.has(skill)) return [];
      if (skill==='收容') {
        if (!p.hand.length) return [];
        return this.sharedOwners(p,skill);
      }
      if (skill==='蒙士') {
        if (!this.transferable(p).length) return [];
        return this.sharedOwners(p,skill).filter(owner=>this.misledTargets(owner,p).length);
      }
      if (!p.skills.includes(skill)) return [];
      if (skill==='魅惑') {
        if (!p.hand.length || !hasGender(p)) return [];
        return this.skillRecipients(p).filter(t=>t!==p && t.gender==='男');
      }
      if (skill==='慈爱') {
        if (p.hand.length<3) return [];
        return this.kindnessRecipients(p).length>=3 ? [p] : [];
      }
      if (skill==='心脏') {
        if (p!==this.lord || !this.heartCosts(p).length) return [];
        return this.skillRecipients(p).filter(t=>t!==p && t.hp<t.max && t.tags.includes('心脏海贼团'));
      }
      if (skill==='坚城') return p.hand.some(canFortify) && p.fortress.length<this.fortressLimit(p) ? [p] : [];
      if (skill==='炸弹') return p.spirits ? this.skillRecipients(p).filter(t=>t!==p) : [];
      if (skill === '时间') return this.timeCards(p).length ? [p] : [];
      if (skill === '文书') return this.bookLimit(p) || this.canWrite(p) ? [p] : [];
      if (skill === '书室') {
        if (!this.pile.length && !this.discard.length) return [];
        return this.skillRecipients(p).filter(t=>t!==p && (!this.hasSilence(p) || this.hasSilence(t)));
      }
      if (skill === '夺刀') {
        if (this.disarmLost || !p.hand.length) return [];
        return this.skillRecipients(p).filter(t=>t!==p && t.hand.length && this.claimableWeapons(t,p).length);
      }
      if (skill === '寻医') return this.skillRecipients(p).filter(t => t.hp === 1);
      if (skill === '藏孤') return this.skillRecipients(p).filter(t => t !== p && (t.hp === 1 || !t.hand.length));
      if (skill === '自陨') return this.living.filter(t => t !== p && this.canTarget(p,t));
      if (phaseSkills.includes(skill) && (p.hand.length || p.gear.length)) {
        if (skill==='镜镜') return this.skillRecipients(p).filter(t=>!this.hasMirror(t));
        if (skill==='蓝波' && !p.hand.length && p.gear.every(virtualCopy)) return [];
        if (skill==='重量' && p.hand.length+p.gear.length<2) return [];
        if (skill==='蓝波' || this.neighbors(p).some(t=>skill==='重量' || t.hand.length || t.gear.length)) return [p];
      }
      if (skill==='瞭望' && p.hp>0) return this.skillRecipients(p).filter(t=>t!==p && t.hand.length);
      if (skill==='恶梦' && p.hand.length) return this.skillRecipients(p).filter(t=>t!==p && t.broadcast);
      if (skill==='重现' && (p.hand.length || p.gear.length) && this.reproductionPool().length) return [p];
      if (skill==='求药' && p.medicine.length && (this.pile.length || this.discard.length)) return [p];
      if (skill==='假死') return [p];
      if (skill==='猫笑' && p.hand.length+p.gear.length>=2) return [p];
      if (skill==='爆笑') return [p];
      if (skill==='狂死' && p.hand.length) {
        return this.living.filter(t=>t!==p && this.inAttackRange(p,t) && this.canTarget(p,t,'攻'));
      }
      if (skill==='森森' && p.hp<p.max) return [p];
      if (skill === '赎女') return [p];
      return [];
    }
    *activate(p,skill,target) {
      if (!this.skillTargets(p,skill).includes(target)) throw new Error('技能或目标无效');
      if (skill==='恶梦') return yield* this.nightmare(p,target);
      if (skill==='镜镜') {
        const pool=[...p.hand,...p.gear];
        const cost=yield* this.choose(p,skill,'弃置一张牌，令'+target.name+'获得“镜”标记。',pool,mirrorCost(this,p),true);
        if (!cost) return;
        this.phaseUsed.add(skill);
        yield* this.drop(p,[cost],{message:p.name+' 发动【镜镜】弃置一张牌'});
        if (!p.alive || this.winner || !target.alive || this.hasMirror(target) || protectedByRest(p,target)) return;
        target.mirror=true;
        yield this.event(target.name+' 获得“镜”标记',target,null,{kind:'status',label:skill,sender:p.id});
        return;
      }
      if (['魅惑','心脏','炸弹','瞭望','狂死','夺刀','书室','自陨','寻医','藏孤'].includes(skill)) {
        target=yield* this.retarget(p,skill,target,this.skillTargets(p,skill));
        if (this.winner || !p.alive || !target.alive) return;
        if (skill==='夺刀' && (!p.hand.length || !target.hand.length)) return;
      }
      if (skill==='收容') return yield* this.takeIn(p,target);
      if (skill==='魅惑') return yield* this.charm(p,target);
      if (skill==='慈爱') return yield* this.kindness(p);
      if (skill==='蒙士') return yield* this.incite(p,target);
      if (skill==='心脏') return yield* this.heart(p,target);
      if (skill==='坚城') return yield* this.fortify(p);
      if (skill==='炸弹') {
        this.phaseUsed.add(skill);
        p.spirits--;
        target.spirits++;
        yield this.event(p.name+' 发动【炸弹】，将一枚“灵”转移给'+target.name,target,null,
          {kind:'status',skill,label:'灵 +1',sender:p.id});
        const index=ownedSkills(p).indexOf('幽灵');
        if (index>=0) {
          p.ghostIndex=index;
          yield* this.replaceSkills(p,['幽灵'],[],skill);
        }
        return;
      }
      if (phaseSkills.includes(skill)) return yield* this.useFormSkill(p,skill);
      if (skill==='瞭望') return yield* this.observeHand(p,target);
      if (skill==='重现') return yield* this.recreate(p);
      if (skill==='求药') return yield* this.seekMedicine(p);
      if (skill==='假死') {
        if (!(yield* this.loseHp(p,1,skill)) || !p.alive || this.winner) return;
        p.feigning=true;
        yield* this.afterSkillLoss(p,this.syncSerpentSkills(p));
        yield this.event(p.name+' 发动【假死】，直到下回合开始失去【八岐】【大蛇】',p,null,{kind:'status',label:'假死'});
        return;
      }
      if (skill==='猫笑') return yield* this.catLaugh(p);
      if (skill==='狂死') return yield* this.frenzy(p,target);
      if (skill==='森森') return yield* this.forest(p);
      if (skill === '爆笑') return yield* this.laugh(p);
      if (skill === '夺刀') return yield* this.disarm(p,target);
      if (skill === '书室') return yield* this.study(p,target);
      if (skill === '时间') {
        const options=this.timeCards(p);
        const reason='选择一张手牌当' + cardRef(p.lastHandName) + '使用，保留所选牌的花色和点数。';
        const cost=yield* this.choose(p,skill,reason,options.map(c=>c.timeCost),timeChoice(this,p,options)?.timeCost,true);
        if (cost) yield* this.useVirtual(p,options.find(c=>c.timeCost===cost));
        return;
      }
      if (skill === '文书') return yield* this.writing(p);
      p.used.add(skill);
      if (skill === '赎女') return yield* this.ransom(p);
      if (skill === '自陨') return yield* this.lastStand(p,target);
      if (skill === '寻医') {
        const order = this.order(p);
        this.treatments.push({owner:p,target,pending:[...order.slice(1),p]});
      } else this.guards.push({owner:p,target});
      yield this.event(`${p.name} 对${target.name}发动「${skill}」`,target,null,{kind:'status',label:skill});
    }
    *offerDoor(p) {
      if (!p.skills.includes('门门') || !(yield* this.confirm(p,'门门','是否判定？黑色本回合使用手牌无距离限制，红色可弃一张手牌获得相同效果。',!!doorPlan(this,p,true)))) return;
      const free=yield* this.judge(p,'门门',c=>black(c.suit));
      if (!free) {
        if (!p.alive || this.winner || !p.hand.length) return;
        const cost=yield* this.choose(p,'门门','判定为红色。是否弃置一张手牌，本回合使用手牌无距离限制？',p.hand.slice(),doorPlan(this,p),true);
        if (!cost) return;
        yield* this.drop(p,[cost],{message:p.name+' 发动【门门】弃置一张手牌'});
      }
      if (p.alive && !this.winner) {
        this.openDoor=p;
        yield this.event(p.name+' 本回合使用手牌无距离限制',p,null,{kind:'status',label:'门门'});
      }
    }

    // A target can cancel only its own effect, even on an unanswerable card.
    *avoidCard(p,source,name) {
      if (p===source || !p.alive || !p.skills.includes('门门') ||
          p.doorRound===this.round || this.winner) return false;
      const hidden=this.quietFor(p);
      const label=hidden ? '暗牌' : cardRef(name);
      const recommend=hidden ? threat(this,p,source)>0 :
        !['分粮','休整','整军','解毒','易装','药','酒'].includes(name) &&
        (cards[name].attack || !p.hand.length || shouldCloseDoor(this,p,source,name,doorCost(this,p,p.hand)));
      if (!(yield* this.confirm(p,'门门',source.name+'对你使用了'+label+'。是否判定？黑色直接抵消，红色可弃一张手牌抵消。',!!recommend))) return false;
      p.doorRound=this.round;
      const result=yield* this.judge(p,'门门',c=>black(c.suit));
      if (result) {
        yield this.event(p.name+' 发动【门门】，此牌对其无效',p,null,{kind:'status',label:'门门',skill:'门门'});
        return true;
      }
      if (!p.alive || this.winner || !p.hand.length) return false;
      const cost=doorCost(this,p,p.hand);
      const pay=(cost.name!=='毒' || this.quietPlay || this.hasSilence(p)) &&
        (hidden ? threat(this,p,source)>0 : shouldCloseDoor(this,p,source,name,cost));
      const card=yield* this.choose(p,'门门','判定为红色。是否弃置一张手牌，令'+label+'对你无效？',p.hand.slice(),pay ? cost : null,true);
      if (!card) return false;
      yield* this.drop(p,[card],{message:p.name+' 发动【门门】，此牌对其无效',skill:'门门'});
      return true;
    }

    *compare(p,t,skill,revealed=null) {
      const players=[p,t], picks=revealed ? [revealed] : [];
      // 书室的发起者用已翻开的牌拼点，只有对方从手牌选牌。
      const fromHand=revealed ? [t] : players;
      for (const actor of fromHand) {
        const other=actor===p ? t : p;
        const reason=revealed
          ? other.name+' 已翻开「'+cardLabel(revealed)+'」，请选择一张手牌拼点。平点算对方没赢。'
          : '与'+other.name+'拼点，暗选一张手牌，双方选完后同时亮牌。A 最小，K 最大，平点算发起者没赢。';
        picks.push(yield* this.choose(actor,skill,reason,actor.hand.slice(),duelCard(this,actor)));
      }
      const won=point(picks[0])>point(picks[1]);
      if (!won && skill==='夺刀') this.disarmLost=true;
      const silent=this.quietPlay;
      const poisoned=[];
      for (const [i,c] of picks.entries()) {
        if (i===0 && revealed) continue;
        if (!silent && this.handPoison(players[i],c)) poisoned.push(players[i]);
        remove(players[i].hand,c);
        this.concealed.delete(c);
        if (silent) this.conceal(c);
      }
      const visible=!this.quietFor();
      const summary=players.map((actor,i)=>actor.name+(visible ? '「'+cardLabel(picks[i])+'」' : '（暗牌）')).join(' 对 ');
      yield this.event(skill+' · '+summary+'，'+p.name+(won?'赢':skill==='夺刀'?'没赢，本回合失去【夺刀】':'没赢'),p,null,
        visible ? {kind:'compare',players,cards:picks,won,skill} : null);
      if (!won && skill==='夺刀') yield* this.afterSkillLoss(p,[skill]);
      for (const actor of fromHand) yield* this.offerFreedom(actor);
      for (const actor of poisoned) yield* this.poison(actor,1);
      if (skill==='书室' && !won && p.alive && !this.winner) {
        const [book,other]=picks;
        p.books.push(book);
        yield* this.moveToDiscard([other],t);
        yield this.event(p.name+' 因【书室】将自己的拼点牌「'+cardLabel(book)+'」置为“书”',p,book,{...moveCue(null,p),skill:'书室'});
      } else yield* this.moveToDiscard(picks,players);
      return won;
    }
    *disarm(p,t) {
      const won=yield* this.compare(p,t,'夺刀');
      const silent=this.quietPlay, visible=!this.quietFor();
      if (!p.alive || !t.alive || this.winner) return;
      const from=won ? t : p, to=won ? p : t;
      const blade=won ? (yield* this.chooseWeapon(p,from,'夺刀')) : slot(from,'武器');
      if (!blade) return;
      if (won && !silent && !this.concealed.has(blade)) this.signal(p,t,loss(this,p,t,blade)<0);
      remove(from.gear,blade);
      const received=virtualCopy(blade) ? null : this.physical(blade);
      if (received) to.hand.push(received);
      yield* this.lostGear(from,blade);
      if (virtualCopy(blade)) {
        yield this.event(from.name+' 的虚拟武器被移除',from);
        return;
      }
      const shown=visible && !this.isHidden(blade);
      const label=shown ? '「'+cardName(blade.name)+'」' : '武器牌';
      yield this.event(to.name+' 获得了'+from.name+'的'+label,
        to,shown ? blade : null,moveCue(from,to));
      yield* this.afterHandGain(to,[received]);
    }
    *study(p,t) {
      this.phaseUsed.add('书室');
      yield* this.drawCards(t,1,'书室');
      if (this.winner || !p.alive || !t.alive) return;
      const top=this.top();
      if (!top) return;
      yield this.event(p.name+' 发动【书室】翻开「'+cardLabel(top)+'」',p,top,{kind:'reveal',skill:'书室'});
      // 摸到的毒可能已转交，目标此时未必还有手牌。
      if (!t.hand.length) {
        yield* this.moveToDiscard([top],p);
        yield this.event(t.name+' 没有手牌，无法拼点，翻开的牌置入弃牌堆',p);
        return;
      }
      const won=yield* this.compare(p,t,'书室',top);
      if (!won || !p.alive || !t.alive || this.winner) return;
      const reason='拼点获胜，是否令'+t.name+'翻至'+(t.faceDown?'正面':'背面')+'？';
      if (!(yield* this.confirm(p,'书室',reason,t.faceDown===(threat(this,p,t)<0)))) return;
      yield* this.flipBySkill(t,'书室');
    }
    *removeBooks(p,count,reason) {
      const spent=p.books.splice(0,count);
      for (const c of spent) this.concealed.delete(c);
      yield* this.discardCards(spent);
      yield this.event(p.name+' 因【'+reason+'】移去 '+spent.length+' 张“书”',p,null,{...moveCue(p,null,spent.length),skill:reason},spent);
    }
    *burnBooks(p) {
      if (p.books.length) yield* this.removeBooks(p,1,'书室');
      const targets=this.skillRecipients(p,this.order(this.active)).filter(t=>t.faceDown);
      const exempt=yield* this.reflected(p,'书室',targets,()=>true);
      for (const t of targets) {
        if (exempt.includes(t)) continue;
        if (yield* this.confirm(t,'书室',p.name+'受到火焰伤害。是否复原你的角色牌？')) yield* this.restore(t,t,'书室');
      }
    }
    bookLimit(p) { return this.phaseUsed.has('文书') ? 0 : Math.min(3,p.hand.length); }
    canWrite(p) { return p.alive && p.skills.includes('文书') && !p.writingUsed && p.books.length>=2; }
    // The copy keeps its material under it until it leaves play, including
    // a delayed trick passed to another seat or an equipped weapon.
    physical(c) {
      const original=c.timeCost || c.delayCost || c.swordCost;
      if (!original) return c;
      if (this.concealed.has(c)) this.concealed.set(original,this.concealed.get(c));
      else this.concealed.delete(original);
      return original;
    }
    timeCards(p,need,other) {
      const name=p.lastHandName;
      if (!name || !p.skills.includes('时间') || !p.alive || this.active!==p ||
          this.phase!=='出牌' || (this.skipPlay && !this.extraPlay) || this.phaseUsed.has('时间')) return [];
      return p.hand.filter(c=>!this.blockedHand(p,c))
        .map(timeCost=>({name,id:timeCost.id,suit:timeCost.suit,rank:timeCost.rank,timeCost}))
        .filter(c=>{
          if (need==='药') return this.canRescue(p,c,other);
          if (need) return need==='攻' ? attack(c) : name===need;
          return !this.plan(p,c).reason;
        });
    }
    spendCard(p,card,usedName) {
      const cost=card.timeCost || card;
      if (usedName && p.skills.includes('时间') && p.hand.includes(cost)) p.lastHandName=usedName;
      spend(p,cost);
      if (card.timeCost) this.phaseUsed.add('时间');
    }
    availableNames() {
      return Object.keys(cards).filter(name=>name!=='生命归还' || this.deck===allCards);
    }
    writingCards(p,need,other) {
      if (!this.canWrite(p)) return [];
      const names=need==='攻' ? Object.keys(cards).filter(name=>cards[name].attack) :
        need==='药' ? ['药','酒'] : need ? [need] : this.availableNames();
      return names.map(name=>({name,writing:true,rank:'',suit:'',pack:'文书'})).filter(c=>{
        if (need==='药') return this.canRescue(p,c,other);
        return need || !this.plan(p,c).reason;
      });
    }
    *writeCard(p,card) {
      if (!this.canWrite(p)) throw new Error('文书不可用');
      // Commit both costs before fire, dying or rescue can request another response.
      p.writingUsed=true;
      const repeat=p.writtenNames.has(card.name);
      p.writtenNames.add(card.name);
      if (this.hasSilence(p) && this.quietFor()) {
        if (!repeat) (p.hiddenWriting ??= new Set()).add(card.name);
      } else p.hiddenWriting?.delete(card.name);
      yield* this.removeBooks(p,2,'文书');
      if (repeat) {
        yield this.event(p.name+' 的【文书】重复记录牌名',p,null,{kind:'status',label:'重复',skill:'文书'});
        yield* this.damage(p,null,1,'火');
      }
      return p.alive && !this.winner;
    }
    *writing(p) {
      const limit=this.bookLimit(p), options=this.writingCards(p);
      const actions=[];
      if (limit) actions.push('放置手牌');
      if (options.length) actions.push('移去两张书');
      const best=preferredWriting(this,p,options);
      const action=actions.length>1 ? yield* this.choose(p,'文书','已有 '+p.books.length+' 张“书”。',actions,
        best ? actions[1] : actions[0],true) : actions[0];
      if (action==='放置手牌') {
        const picks=yield* this.chooseMany(p,'文书','本阶段限一次，选 1 至 '+limit+' 张手牌，背面向上置为“书”。',
          p.hand.slice(),limit,booksToPlace(this,p),true,1);
        if (!picks.length) return;
        this.phaseUsed.add('文书');
        yield* this.drop(p,picks,{asBook:true});
      } else if (action==='移去两张书') {
        const card=yield* this.choose(p,'文书','移去两张“书”。选择已记录的牌名会受到 1 点火焰伤害。',options,best,true);
        if (card) yield* this.useVirtual(p,card);
      }
    }
    *orchard(p,amount) {
      const options = this.skillRecipients(p).filter(t => t !== p || p.hp === 1);
      const count = Math.min(amount,options.length);
      if (!count || !options.some(t => t.hp < t.max)) return;
      const allies = options.filter(t => t.hp < t.max && threat(this,p,t)<0)
        .sort((a,b) => a.hp-b.hp || threat(this,p,a)-threat(this,p,b)).slice(0,count);
      const reason = `【杀】造成了 ${amount} 点伤害。可选至多 ${count} 人，各回复 1 点体力。${p.hp===1?'可选择自己。':''}`;
      const targets = yield* this.chooseMany(p,'橘园',reason,options,count,allies.length ? allies : null,true,1);
      const exempt=yield* this.reflected(p,'橘园',targets);
      for (const t of targets) {
        if (exempt.includes(t)) continue;
        if (t.hp < t.max) this.signal(p,t,true);
        yield* this.heal(t,p,`${t.name} 因橘园回复 1 点体力`);
      }
    }

    get ransomDue() { return this.ransomCount>0; }
    *ransom(p) {
      this.ransomCount++;
      yield this.event(p.name+' 发动赎女',p,null,{kind:'status',label:'赎女'});
      if (p.hand.length < 10) yield* this.drawCards(p,10-p.hand.length);
      let hand = p.hand.slice();
      if (this.quietFor()) {
        yield this.event(`${p.name} 展示了 ${hand.length} 张暗牌`,p);
      } else {
        yield this.event(p.name+' 展示手牌 '+hand.map(cardLabel).join('、'),p,null,{kind:'showHand',cards:hand});
      }
      const options = this.skillRecipients(p).filter(t => t !== p);
      if (options.length < 2 || hand.length < 2) return;
      let count = Math.floor(hand.length/2);
      const allies = options.filter(t => threat(this,p,t)<0).sort((a,b)=>b.hp-a.hp);
      const reason = `依次选择两名其他角色。你挑选 ${count} 张给第一人，余下 ${hand.length-count} 张给第二人，两人各回复 1 点体力。放弃分牌仍须在阶段结束时失去全部体力。`;
      const targets = yield* this.chooseMany(p,'赎女',reason,options,2,allies.length>=2 ? allies.slice(-2) : null,true);
      if (!targets.length) return;
      const exempt=yield* this.reflected(p,'赎女',targets);
      if (exempt.length===targets.length || this.winner || !p.alive || p.hand.length<2) return;
      hand=p.hand.slice();
      count=Math.floor(hand.length/2);
      const [first,second] = targets;
      const preference=c=>cards[c.name].slot ? equipGain(this,p,first,c)-equipGain(this,p,second,c) : 0;
      const destination=t=>exempt.includes(t) ? '留在手中' : '交给'+t.name;
      const give = yield* this.chooseMany(p,'赎女',`选择 ${count} 张${destination(first)}，其余 ${hand.length-count} 张${destination(second)}。`,
        hand,count,hand.slice().sort((a,b)=>preference(b)-preference(a)).slice(0,count));
      const rest = hand.filter(c => !give.includes(c));
      const shares=[[first,give],[second,rest]].filter(([t])=>!exempt.includes(t));
      for (const [t,share] of shares) for (const c of share) t.hand.push(remove(p.hand,c));
      for (const [t,share] of shares) {
        const n=share.length;
        this.signal(p,t,true);
        yield this.event(`${p.name} 将 ${n} 张手牌交给${t.name}`,t,null,moveCue(p,t,n));
        if (n) yield* this.afterHandGain(t,share);
        yield* this.goldenLand(p,t);
      }
      for (const [t] of shares) yield* this.heal(t,p,t.name+' 因赎女回复 1 点体力');
    }

    *settleRansom(p) {
      if (this.ransomDue) this.ransomCount--;
      const x = p.hp;
      yield* this.loseHp(p,x,'赎女');
      if (p.alive && !this.winner) yield* this.drawCards(p,x);
    }

    *lastStand(p,target) {
      const x = p.hp-1;
      yield this.event(`${p.name} 发动自陨，X 为 ${x}`,p,null,{kind:'status',label:'自陨'});
      // 无次数限制，按实际使用的火杀逐张计次。
      for (let i=1; i<=x && p.alive && !this.winner && !this.playEnded && this.canTarget(p,target); i++) {
        this.attacks++;
        yield this.event(`${p.name} 对${target.name}使用「火杀」（${i}/${x}）`,target,null,attackCue(p,[target],'炎攻'));
        yield* this.attackTargets(p,[target],'炎攻',this.attackPower(p),{name:'炎攻'});
      }
      if (!p.alive || this.winner) return;
      const others = this.skillRecipients(p).filter(t=>t!==p);
      const best = others.filter(t=>threat(this,p,t)<0).sort((a,b)=>a.hp-b.hp)[0] || null;
      const recipient = yield* this.chooseSkillTarget(p,'自陨','可令一名其他角色增加 1 点体力上限，并回复 1 点体力。',others,best,true);
      if (recipient) {
        const growth=this.raiseMax(recipient);
        yield* this.heal(recipient,p,`${recipient.name} 因自陨${growth}，回复 1 点体力`,
          null,{kind:'recover',label:'+1'});
      }
      if (!p.alive || this.winner) return;
      if (x>0) yield* this.damage(p,null,x,'火');
      if (!p.alive || this.winner) return;
      p.dodgeConversion = true;
      p.max = p.hp = 1;
      yield this.event(`${p.name} 的体力上限变为 1，所有桃、酒均视为闪`,p,null,{kind:'status',label:'上限 1'});
    }
    controlled(p) {
      // Only actual restrictions count. A lone 闪电 can be restored but is not control.
      return p.faceDown || p.linked || p.hypnotized || p.delays.some(c=>['围城','断粮'].includes(c.name)) ||
        this.hasSilence(p) || this.negative===p || (this.active!==p &&
          (this.marshalBlocks(p) || this.buddhaSeals.some(s=>!s.exempt.includes(p)))) ||
        this.living.some(t=>t!==p && t.skills.includes('仁义') && this.claimableWeapons(t,p).length>0);
    }
    *switchPersona(p,white) {
      const previous=p.name;
      const native=p.name===prince.name || p.originalName===prince.name;
      const next=white ? derivedHeroes[prince.name][0] : prince;
      if (native) {
        p.originalName=prince.name;
        p.name=next.name;
        p.alias=next.alias;
        p.portrait=next.portrait;
        p.baseHp=next.baseHp;
      }
      // Only exchange the current personality. Keep outside grants and max-HP modifiers.
      const old=white ? prince.skills : prince.derived;
      const fresh=white ? prince.derived : prince.skills;
      if (white) {
        p.personaSkills=p.skills.filter(s=>old.includes(s));
        p.personaExtra=p.skills.filter(s=>fresh.includes(s));
        p.max++;
      } else if (p.personaSkills) {
        p.max=Math.max(1,p.max-1);
        p.hp=Math.min(p.hp,p.max);
      }
      const add=white ? fresh : (p.personaSkills || fresh).concat(p.personaExtra || []);
      const swap=list=>[...new Set([...add,...list.filter(s=>!old.includes(s))])];
      p.skills=swap(p.skills);
      if (p.normalSkills) p.normalSkills=swap(p.normalSkills);
      if (!white) {
        delete p.personaSkills;
        delete p.personaExtra;
      }
      yield this.event(previous+' 切换为'+next.name+'人格',p,null,{kind:'status',label:next.name,skill:white?'白马':'俊美'});
    }
    *onFaceUp(p) {
      if (!p.alive || this.winner || p.faceDown || !p.skills.includes('俊美')) return;
      yield* this.restore(p,p,'俊美');
      if (p.alive && !this.winner) yield* this.switchPersona(p,false);
    }
    *sharpBlade(p) {
      if (p.hand.length<p.max) yield* this.drawCards(p,p.max-p.hand.length,'极剑');
      if (!this.turnContinues(p)) return;
      let count=0;
      for (const c of p.hand) {
        if (c.name!=='攻') continue;
        swordHands.set(c,{hand:p.hand,label:c.label});
        c.name='刺攻';
        c.label='刺杀';
        count++;
      }
      yield this.event(p.name+' 发动【极剑】，将'+count+'张普通【杀】变为刺【杀】',p,null,{kind:'status',label:'极剑',count});
    }
    *flipBySkill(t,skill) {
      if (!t.alive || this.winner || (yield* this.protectCrew(t,'翻面'))) return;
      const flip=this.turnOver(t);
      yield this.event(t.name+(flip?' 因【'+skill+'】翻面':' 因【佛陀】免于翻面'),t,null,
        {kind:'status',label:flip?'翻面':'佛陀',flip,...(flip && skill==='书室' ? {skill} : {})});
      if (flip && !t.faceDown) yield* this.onFaceUp(t);
    }
    turnOver(p) {
      if (p.skills.includes('佛陀')) return false;
      p.faceDown = !p.faceDown;
      return true;
    }
    *restore(p,actor=p,skill) {
      if (!needsRestoration(p)) return false;
      const flip = p.faceDown;
      p.linked = p.faceDown = false;
      if (p.delays.length) {
        yield* this.drop(p,p.delays.slice(),{actor,message:`复原 · ${p.name}弃置判定区的 ${p.delays.length} 张牌`});
      }
      yield this.event(p.name+' 复原角色牌',p,null,{kind:'status',label:'复原',flip,...(skill ? {skill} : {})});
      if (flip) yield* this.onFaceUp(p);
      return true;
    }

    *enterRest(p) {
      if (!p.alive || this.winner) return false;
      yield* this.restore(p);
      // 弃置判定牌可能触发【卷卷】和后续结算。
      if (!p.alive || this.winner) return false;
      p.resting=true;
      return true;
    }

    liberationCount(targets) {
      return targets.filter(needsRestoration).length;
    }

    *protectCrew(target,effect) {
      const leader=this.lord;
      if (target===leader || target.resting || !leader.alive || !leader.skills.includes('护伴') ||
          !target.alive || !target.tags.includes('草帽一伙') || this.winner) return false;
      const pool=[...leader.hand,...leader.gear];
      if (!pool.length) return false;
      const cost=cheap(this,leader,pool);
      const help=threat(this,leader,target)<0 && value(this,leader,cost)<(effect==='横置' ? 5 : 9);
      const describe=viewer=>cards[effect]?.kind==='延时'
        ? '成为'+(this.quietFor(viewer) ? '暗置延时锦囊' : cardRef(effect))+'的目标' : effect;
      if (!(yield* this.confirm(leader,'护伴',target.name+'即将'+describe(leader)+'。是否弃置一张手牌或装备牌，取消此效果？',help))) return false;
      const pick=yield* this.choose(leader,'护伴','弃置一张手牌或装备牌。',pool,cost);
      yield* this.drop(leader,[pick],{message:leader.name+' 发动【护伴】，取消'+target.name+describe(),
        skill:'护伴',extraCue:{protectedSeat:target.id}});
      return true;
    }

    *offerLiberation(p) {
      if (!p.alive || !roundLiberator(p) || p.used.has('解放')) return;
      const seats = this.skillRecipients(p,this.order(p));
      const helpful = seats.filter(t=>threat(this,p,t)<0 && needsRestoration(t));
      const possible = this.liberationCount(seats);
      const reason = possible ? '选择任意数量的角色，清空其判定区、翻回正面并解除横置。每成功复原一名角色，你摸一张牌。每局限一次。'
        : '当前没有需要复原的角色。此时发动不会摸牌，且会消耗本局唯一一次机会。';
      const targets = yield* this.chooseMany(p,'解放',reason,seats,seats.length,helpful.length ? helpful : null,true,1);
      if (!targets.length) return;
      p.used.add('解放');
      const exempt=yield* this.reflected(p,'解放',targets);
      let restored=0;
      for (const t of seats) {
        if (!targets.includes(t) || exempt.includes(t)) continue;
        if (yield* this.restore(t,p,'解放')) restored++;
      }
      yield this.event(`解放 · 成功复原 ${restored} 人`,p,null,{kind:'status',label:'解放',restored});
      if (restored) yield* this.drawCards(p,restored,'解放');
    }

    *skippedPhase(p) {
      for (const ninja of this.living) {
        if (ninja.skills.includes('忍术') && !this.winner) yield* this.drawCards(ninja,1,'忍术');
      }
      if (!p.alive || this.winner) return false;
      return yield* this.offerExtraPlay(p);
    }

    *offerExtraPlay(p) {
      const leader=this.lord;
      if (!leader.alive || !leader.skills.includes('除烙') ||
          !p.tags.some(tag=>tag.includes('天龙人奴隶') || tag.includes('太阳海贼团'))) return false;
      const pool=[...leader.hand,...leader.gear];
      if (!pool.length) return false;
      const reason=`${p.name}跳过了${this.phase}阶段。弃一张牌，令其在弃牌前额外执行一个出牌阶段。`;
      const suggested=cheap(this,leader,pool);
      if (!(yield* this.confirm(leader,'除烙',reason,threat(this,leader,p)<0 && value(this,leader,suggested)<9))) return false;
      const cost=yield* this.choose(leader,'除烙','弃置一张手牌或装备牌。',pool,suggested);
      yield* this.drop(leader,[cost]);
      if (!p.alive || this.winner) return false;
      yield this.event(`除烙 · ${p.name}获得一个额外出牌阶段`,p,null,{kind:'status',label:'除烙'});
      return true;
    }

    syncFormTags(p) {
      p.originalRace ??= p.tags.filter(tag=>tag==='动物' || tag==='人类');
      const race=p.rumble ? formTags.兽类 : formTags[p.form] || p.originalRace;
      const index=p.tags.findIndex(tag=>tag==='动物' || tag==='人类');
      p.tags=p.tags.filter(tag=>tag!=='动物' && tag!=='人类');
      p.tags.splice(index<0 ? p.tags.length : index,0,...race);
    }

    *changeForm(p,opening=false) {
      if (!p.skills.includes('变形')) return;
      const options=forms.filter(name=>name!==p.form);
      const reach=!opening && p.hand.length>=3 && p.hand.some(attack) &&
        this.living.some(t=>threat(this,p,t)>0 && this.distance(p,t,[])===range(p)+1 && !this.unlimitedReach(p,t));
      // The opening form lasts until our first turn. Take shelter before the first draw.
      const preferred=opening ? (p===this.lord ? '人类' : '兽类') :
        p.hp<=2 ? '兽类' : reach ? '人兽' : '人类';
      const best=options.includes(preferred) ? preferred : null;
      const timing=opening ? '游戏开始' : '你的回合开始前';
      const reason=p.form ? '当前为【'+p.form+'】，可变换形态或保留。' : '可选择获得一种基础形态。';
      const choice=yield* this.choose(p,'变形',timing+' · '+reason,options,best,true);
      if (!choice) return;
      const lost=p.skills.filter(name=>forms.includes(name) && name!==choice);
      p.skills=p.skills.filter(name=>!forms.includes(name)).concat(choice);
      p.form=choice;
      this.syncFormTags(p);
      yield* this.afterSkillLoss(p,lost);
      yield this.event(p.name+' 发动变形，获得【'+choice+'】',p,null,{kind:'status',label:choice});
    }

    rumbleResult(p,card) {
      return p.rumbleCount===2 && p.skills.includes('怪物') ? '怪物' : rumbleSkill(card);
    }

    *takeRumble(p,cost) {
      const result=this.rumbleResult(p,cost);
      const equipped=p.gear.includes(cost);
      this.pile.push(remove(equipped ? p.gear : p.hand,cost));
      yield this.event(p.name+' 发动【蓝波】，将一张牌暗置于牌堆顶',p,null,{...moveCue(p,null),toPile:true});
      if (equipped) yield* this.lostGear(p,cost);
      if (!p.alive || this.winner) return;
      // Snapshot once, even if a second play phase replaces this temporary form.
      const previous=ownedSkills(p);
      p.normalSkills ??= previous;
      p.rumble=result;
      p.rumbleCount=((p.rumbleCount || 0)+1)%3;
      const next=p.normalSkills.filter(name=>name!=='变形' && name!==p.form);
      if (result!=='怪物' && !next.includes(result)) next.push(result);
      if (p.lockedSeal) p.sealedSkills=next.filter(s=>this.sealed(p,s));
      p.skills=next.filter(s=>!this.sealed(p,s));
      this.syncFormTags(p);
      if (result==='怪物') {
        p.skills=p.skills.filter(name=>name!=='蓝波' && name!=='船医');
        p.max++;
        const flip = !(yield* this.protectCrew(p,'翻面')) && this.turnOver(p);
        yield this.event(p.name+' 触发【怪物】，体力上限 +1'+(flip?'，翻面，本回合继续':''),p,null,{kind:'status',label:result,flip});
        if (flip && !p.faceDown) yield* this.onFaceUp(p);
        if (p.hand.length < p.max) yield* this.drawCards(p,p.max-p.hand.length);
      } else {
        yield this.event(p.name+' 暂时获得【'+result+'】',p,null,{kind:'status',label:result});
      }
      const current=ownedSkills(p);
      yield* this.afterSkillLoss(p,previous.filter(s=>!current.includes(s)));
    }

    neighbors(p) {
      return this.skillRecipients(p,this.order(p)).filter(t=>t!==p && this.distance(p,t)===1);
    }

    *useFormSkill(p,skill) {
      const pool=[...p.hand,...p.gear.filter(c=>skill!=='蓝波' || !virtualCopy(c))];
      if (skill==='蓝波') {
        const reason=p.rumbleCount===2 && p.skills.includes('怪物') ? '第三次蓝波，仅触发【怪物】。将一张牌暗置于牌堆顶。' :
          '选择一张牌暗置于牌堆顶，按点数暂时替换原形态。';
        const cost=yield* this.choose(p,skill,reason,pool,rumbleChoice(this,p,pool),true);
        if (!cost) return;
        this.phaseUsed.add(skill);
        return yield* this.takeRumble(p,cost);
      }
      let costs;
      if (skill==='重量') {
        costs=yield* this.chooseMany(p,skill,'请弃置 2 张牌，可选手牌或装备牌。',pool,2,
          pool.slice().sort(byCost(this,p)).slice(0,2),true);
        if (!costs.length) return;
      } else {
        const cost=yield* this.choose(p,skill,'弃置一张手牌或装备牌。',pool,cheap(this,p,pool),true);
        if (!cost) return;
        costs=[cost];
      }
      this.phaseUsed.add(skill);
      yield* this.drop(p,costs,{message:p.name+' 发动【'+skill+'】，弃置 '+costs.length+' 张牌'});
      if (!p.alive || this.winner) return;
      // Pay first: losing an offensive ship can change who is at distance one.
      const targets=this.neighbors(p);
      if (!targets.length) return;
      if (skill==='重量') {
        const actions=['失去一点体力','回复一点体力'];
        const help=preferHealing(this,p,targets);
        const pick=yield* this.choose(p,skill,'令'+targets.map(t=>t.name).join('、')+'统一执行以下效果。',actions,actions[Number(help)]);
        const exempt=yield* this.reflected(p,skill,targets,()=>pick===actions[1],'（'+pick+'）');
        for (const t of targets) {
          if (this.winner) break;
          if (!t.alive || exempt.includes(t)) continue;
          if (pick===actions[0]) yield* this.loseHp(t,1,skill);
          else yield* this.heal(t,p,t.name+' 因重量回复 1 点体力');
        }
        return;
      }
      const exempt=yield* this.reflected(p,skill,targets);
      for (const t of targets) {
        if (!p.alive || this.winner) break;
        if (!t.alive || exempt.includes(t)) continue;
        const cards=this.transferable(t);
        if (!cards.length) continue;
        const given=yield* this.choose(t,'鹿角','交给'+p.name+'一张手牌或装备牌。',cards,cards.slice().sort(byTransfer(this,t,p))[0]);
        yield* this.giveCard(t,p,given,'鹿角');
      }
    }

    transferable(p) {
      return [...p.hand,...p.gear.filter(c=>!virtualCopy(c))];
    }
    *giveCard(from,to,card,skill) {
      const effect=skill==='供金' ? '，本回合双方不能互相用牌' : '';
      yield* this.giveCards(from,to,[card],from.name+' 因'+skill+'交给'+to.name+'一张牌'+effect,skill==='魅惑' ? {skill} : null);
    }
    *giveCards(from,to,give,message,extraCue) {
      // Move the whole batch before any equipment loss or hand-gain triggers.
      const gear=give.filter(c=>from.gear.includes(c));
      const received=give.map(c=>this.physical(remove(from.hand.includes(c) ? from.hand : from.gear,c)));
      to.hand.push(...received);
      yield this.event(message,to,null,{...moveCue(from,to,give.length),...extraCue});
      yield* this.afterHandGain(to,received);
      for (const c of gear) yield* this.lostGear(from,c);
      if (gear.length<give.length) {
        yield* this.offerFreedom(from);
        yield* this.goldenLand(from,to);
      }
    }

    *charm(p,t) {
      const give=yield* this.choose(p,'魅惑','交给'+t.name+'一张手牌。',p.hand.slice(),
        p.hand.slice().sort(byTransfer(this,p,t))[0],true);
      if (!give) return;
      this.phaseUsed.add('魅惑');
      yield* this.giveCard(p,t,give,'魅惑');
      if (!p.alive || !t.alive || this.winner) return;
      const pool=this.transferable(t);
      const need=Math.max(0,p.max+1-p.hand.length);
      if (pool.length) {
        const reason='你可以交给'+p.name+'手牌或装备牌。'+(need ?
          '需交回至少 '+need+' 张使其手牌数超过体力上限，否则你失去 1 点体力。' : '其手牌数已超过体力上限。');
        const back=yield* this.chooseMany(t,'魅惑',reason,pool,pool.length,charmReturn(this,t,p,pool,need),true,1);
        if (back.length) yield* this.giveCards(t,p,back,t.name+' 因【魅惑】交给'+p.name+' '+back.length+' 张牌',
          {skill:'魅惑',returned:true});
      }
      if (p.alive && t.alive && !this.winner && p.hand.length<=p.max) yield* this.loseHp(t,1,'魅惑');
    }

    sharedOwner(giver,skill) { return this.sharedOwners(giver,skill)[0]; }
    sharedOwners(giver,skill) {
      return this.seats.filter(t=>t!==giver && t.alive && !t.resting && t.skills.includes(skill));
    }
    *takeIn(giver,owner) {
      const limit=Math.min(3,giver.hand.length);
      const give=yield* this.chooseMany(giver,'收容','交给'+owner.name+' 1 至 '+limit+' 张手牌，之后你可以摸等量的牌。',
        giver.hand.slice(),limit,takeInCards(this,giver,owner),true,1);
      if (!give.length) return;
      this.phaseUsed.add('收容');
      for (const c of give) owner.hand.push(remove(giver.hand,c));
      this.signal(giver,owner,!give.every(c=>c.name==='毒'));
      yield this.event(giver.name+' 发动【收容】，交给'+owner.name+' '+give.length+' 张手牌',owner,null,moveCue(giver,owner,give.length));
      yield* this.afterHandGain(owner,give);
      yield* this.offerFreedom(giver);
      yield* this.goldenLand(giver,owner);
      if (giver.alive && !this.winner && (yield* this.confirm(giver,'收容','是否摸 '+give.length+' 张牌？'))) {
        yield* this.drawCards(giver,give.length,'收容');
      }
    }

    kindnessRecipients(p) {
      return this.living.filter(t=>t!==p && this.canTarget(p,t));
    }
    *kindness(p) {
      const seats=this.kindnessRecipients(p);
      const plan=kindnessPlan(this,p,seats);
      const targets=yield* this.chooseMany(p,'慈爱','选择三名其他角色，按顺序各赠予一张手牌。',
        seats,3,plan.size ? [...plan.keys()] : null,true);
      if (!targets.length) return;
      // Confirm all assignments before spending the phase use or moving any cards.
      const pool=p.hand.slice(), shares=new Map();
      for (const t of targets) {
        const reason='赠予'+t.name+'一张手牌。装备直接装上。'+(this.poisonCost(p) ? '公开赠予【毒】会令你失去体力。' : '');
        const card=yield* this.choose(p,'慈爱',reason,pool,plan.get(t) || null,true);
        if (!card) return;
        shares.set(t,remove(pool,card));
      }
      this.phaseUsed.add('慈爱');
      const exempt=yield* this.reflected(p,'慈爱',targets,()=>true);
      for (const [t,card] of shares) {
        if (this.winner || !p.alive) return;
        if (exempt.includes(t) || !t.alive || !p.hand.includes(card)) continue;
        this.concealed.delete(card);
        yield* this.send(p,card,t,'赠予');
      }
      if (!p.alive || this.winner) return;
      p.kindnessRange=3;
      yield this.event(p.name+' 因【慈爱】本回合攻击范围变为 3',p,null,{kind:'status',label:'范围 3'});
    }

    misledTargets(owner,giver) {
      // The giver chooses, but range and legality belong to the actual attacker.
      return this.living.filter(t=>t!==owner && this.inAttackRange(owner,t) && this.canTarget(owner,t,'攻'));
    }
    *incite(giver,owner) {
      const pool=this.transferable(giver);
      const best=pool.slice().sort(byTransfer(this,giver,owner))[0];
      const gift=yield* this.choose(giver,'蒙士','交给'+owner.name+'一张手牌或装备牌，再选择其攻击范围内的角色出杀。',pool,best,true);
      if (!gift) return;
      this.phaseUsed.add('蒙士');
      yield* this.giveCard(giver,owner,gift,'蒙士');
      if (!giver.alive || !owner.alive || this.winner) return;
      // 夺果、侠盗等获牌事件可能改变双方的牌和可选目标。
      const targets=this.misledTargets(owner,giver);
      if (!targets.length || !(owner.hand.length || owner.gear.length)) {
        yield this.event('【蒙士】'+(targets.length ? '没有可弃置的牌' : '没有可指定的目标'),owner);
        return;
      }
      const target=yield* this.chooseSkillTarget(giver,'蒙士','选择'+owner.name+'攻击范围内的一名角色，令其对该角色使用普通【杀】。',
        targets,inciteTarget(this,giver,owner,targets) || targets[0]);
      const costs=[...owner.hand,...owner.gear];
      if (!owner.alive || this.winner || !costs.length) return;
      const cost=yield* this.choose(owner,'蒙士','弃置一张手牌或装备牌，视为对'+target.name+'使用普通【杀】。',
        costs,cheap(this,owner,costs));
      yield* this.drop(owner,[cost],{message:owner.name+' 因【蒙士】弃置一张牌'});
      if (!owner.alive || this.winner || !this.canTarget(owner,target,'攻')) return;
      this.signal(giver,target,false);
      yield this.event(owner.name+' 因【蒙士】对'+target.name+'使用「杀」',target,null,attackCue(owner,[target],'攻'));
      yield* this.attackTargets(owner,[target],'攻',this.attackPower(owner),{name:'攻',misledBy:giver});
    }

    *offerEntrust(p) {
      const seats=this.skillRecipients(p);
      const wards=seats.filter(t=>t!==p && t.hp===1);
      if (!wards.length) return;
      const allies=wards.filter(t=>threat(this,p,t)<0);
      const enemies=seats.filter(t=>threat(this,p,t)>0)
        .sort((a,b)=>threat(this,p,b)-threat(this,p,a) || a.hp-b.hp);
      const costs=p.hand.slice().sort(byCost(this,p)).slice(0,2);
      const ready=enemies.length && (p.hp>1 || (costs.length===2 && !costs.some(c=>this.handPoison(p,c))));
      const ward=yield* this.choose(p,'托付','选择一名体力为 1 的其他角色获得「托」',wards,
        ready ? allies.find(t=>t===this.lord) || allies[0] || null : null,true);
      if (!ward) return;
      const proxy=yield* this.choose(p,'托付','选择获得「付」的角色，替'+ward.name+'承受下次伤害',
        seats.filter(t=>t!==ward),enemies.find(t=>t!==ward) || null,true);
      if (!proxy) return;
      const hp='失去 1 点体力', discard='弃置两张手牌';
      const preferCards=costs.length===2 && (p.hp<=2 || costs.every(c=>value(this,p,c)<4 && !this.handPoison(p,c)));
      const pay=yield* this.choose(p,'托付',ward.name+'获得「托」，'+proxy.name+'获得「付」。请选择代价。',
        costs.length===2 ? [hp,discard] : [hp],preferCards ? discard : hp,true);
      if (!pay) return;
      if (pay===discard) {
        const chosen=yield* this.chooseMany(p,'托付','弃置两张手牌。',p.hand,2,costs,true);
        if (!chosen.length) return;
        yield* this.drop(p,chosen,{message:p.name+' 为【托付】弃置两张手牌'});
      } else yield* this.loseHp(p,1,'托付');
      if (this.winner || !p.alive || !ward.alive || !proxy.alive) return;
      if ((yield* this.reflected(p,'托付',[ward,proxy],t=>t===ward)).length) return;
      this.entrustment={owner:p,ward,proxy};
      yield this.event(p.name+' 发动【托付】，'+ward.name+'获得「托」，'+proxy.name+'获得「付」',ward,null,{kind:'status',label:'托付'});
    }

    *offerRemorse(p) {
      if (!p.misledDamage || !p.skills.includes('悔意') || !p.skills.includes('蒙士')) return;
      const reason='本局已通过【蒙士】造成伤害。是否失去【蒙士】并获得【奋起】？此后每次造成伤害时，你失去 1 点体力，伤害 +1。';
      const ready=p.hp>=3 || (p.hp===2 && playable(p).some(c=>this.canSelfRescue(p,c)));
      if (!(yield* this.confirm(p,'悔意',reason,ready))) return;
      yield* this.replaceSkills(p,['蒙士'],['奋起']);
      yield this.event(p.name+' 发动【悔意】，失去【蒙士】，获得【奋起】',p,null,{kind:'status',label:'奋起'});
    }

    *offerTribute(active) {
      if (!active.skills.includes('供金') || active.resting || !active.alive) return;
      const options=this.skillRecipients(active).filter(t=>t!==active && this.inAttackRange(active,t) && this.transferable(t).length);
      if (!options.length) return;
      const priority=t=>threat(this,active,t)-t.hand.length*.2;
      const preferred=options.slice().sort((a,b)=>priority(a)-priority(b))[0];
      const giver=yield* this.chooseSkillTarget(active,'供金','选择攻击范围内的一名其他角色。若其交给你一张牌，本回合双方不能互相用牌。',options,preferred,true);
      if (!giver) return;
      const pool=this.transferable(giver);
      if (!pool.length) return;
      const best=pool.slice().sort(byTransfer(this,giver,active))[0];
      const friendly=threat(this,giver,active)<0;
      const cost=transferCost(this,giver,active,best);
      const danger=giver.hp<=2 || (active.hand.length>=3 && !giver.hand.some(c=>c.name==='闪'));
      const pay=friendly ? cost<4 : cost<=0 || (danger && cost<5);
      const reason='可交给'+active.name+'一张手牌或装备牌。本回合双方不能互相用牌、赠予或通过【信鸽】送牌。';
      const card=yield* this.choose(giver,'供金',reason,pool,pay ? best : null,true);
      if (!card) {
        yield this.event(giver.name+' 拒绝了【供金】',giver);
        return;
      }
      // The restriction applies even to card uses triggered by this transfer.
      this.tributePartners.add(giver);
      yield* this.giveCard(giver,active,card,'供金');
    }

    refreshKurozumi() {
      const p=this.lord;
      // Update the permanent list even inside temporary skill suppression.
      if (!p.alive || !ownedSkills(p).includes('黑炭')) return [];
      const protectedByClan=this.seats.some(t=>t!==p && t.alive && t.tags.includes('黑炭家'));
      if (protectedByClan===!!p.clanProtected && !(protectedByClan && ownedSkills(p).some(s=>s==='八岐' || s==='大蛇'))) return [];
      p.clanProtected=protectedByClan;
      if (p.feigning) return [];
      const restored=p.serpentSkills;
      const lost=this.syncSerpentSkills(p);
      const changed=protectedByClan ? lost : restored;
      if (changed?.length) this.record(p.name+' 因【黑炭】'+(protectedByClan?'失去':'恢复')+'【'+changed.join('】【')+'】');
      return lost;
    }
    syncSerpentSkills(p) {
      // Both companion skills are locked, even if a copied 假死 only affects one of them.
      const key=p.lockedSeal ? 'sealedSkills' : p.darkWaterSkills ? 'darkWaterSkills' : p.tankSkills ? 'tankSkills' : 'skills';
      const lost=[];
      for (const field of [key,'normalSkills']) {
        if (!p[field]) continue;
        const next=p[field].filter(s=>s!=='大蛇' && s!=='八岐');
        if (p.feigning || p.clanProtected) {
          if (field===key) lost.push(...p[field].filter(s=>!next.includes(s)));
        } else {
          const restored=[...new Set(p[field].filter(s=>!next.includes(s)).concat(p.serpentSkills || []))];
          next.splice(next.indexOf('好色')+1,0,...restored);
        }
        p[field]=next;
      }
      if (lost.length) p.serpentSkills=[...new Set((p.serpentSkills || []).concat(lost))];
      if (!p.feigning && !p.clanProtected) delete p.serpentSkills;
      return lost;
    }

    *observeHand(p,target) {
      const count=Math.min(p.hp,target.hand.length);
      const seen=count===target.hand.length ? target.hand.slice() :
        yield* this.chooseTargetCards(p,target,'瞭望',[],'查看',false,count);
      this.phaseUsed.add('瞭望');
      this.lookout={owner:p,target,seen};
      // Never put private card IDs in the public log, even during autoplay.
      const cue=p===this.players[0] ? {kind:'lookout',cards:seen} : null;
      yield this.event(p.name+' 发动【瞭望】，查看了'+target.name+'的 '+count+' 张手牌',target,null,cue);
    }

    *seekMedicine(p) {
      const card=this.top();
      if (!card) return;
      this.phaseUsed.add('求药');
      const old=p.medicine.splice(0,1,card);
      yield this.event(p.name+' 发动【求药】，翻开 '+cardLabel(card)+' 替换角色牌上的牌',p,card);
      yield* this.discardCards(old);
      if (!p.alive || this.winner) return;
      const copy={name:card.name,medicineCopy:true,rank:'',suit:'',pack:'求药'};
      const plan=this.plan(p,copy);
      if (plan.reason || (!plan.victims && plan.targets.length<plan.min)) {
        this.record(p.name+' 的【求药】未使用虚拟牌'+(this.quietFor() ? '' : ' · '+(plan.reason || '没有合法目标')));
        return;
      }
      yield* this.useVirtual(p,copy,plan);
    }

    *catLaugh(p) {
      const pool=[...p.hand,...p.gear];
      const reason='弃置两张手牌或装备牌。本回合使用【杀】无视防具且没有次数限制。';
      const pay=yield* this.chooseMany(p,'猫笑',reason,pool,2,catLaughPlan(this,p),true);
      if (!pay.length) return;
      this.phaseUsed.add('猫笑');
      yield* this.drop(p,pay,{message:p.name+' 发动【猫笑】，弃置两张牌'});
      if (!p.alive || this.winner) return;
      const draw=yield* this.choose(p,'猫笑','是否摸一张牌？两种选择均保留本回合的出杀效果。',['摸一张牌','不摸牌']);
      if (draw==='摸一张牌') yield* this.drawCards(p,1,'猫笑');
      if (!p.alive || this.winner) return;
      p.catLaugh=true;
      yield this.event(p.name+' 本回合使用【杀】无视防具且没有次数限制',p,null,{kind:'status',label:'猫笑'});
    }

    *clearMind(p) {
      if (p.alive && !this.winner && p.skills.includes('念力') && p.delays.length) {
        yield* this.drop(p,p.delays.slice(),{message:p.name+' 因【念力】移除判定区的牌'});
      }
    }
    // 百影 fixes maximum HP even when another character offers an increase.
    raiseMax(p) {
      if (p.skills.includes('百影')) return '受【百影】限制，体力上限不变';
      p.max++;
      return '增加 1 点体力上限';
    }
    *collectShadows(count,from) {
      if (count<=0) return;
      for (const p of this.living) {
        if (p.skills.includes('百影')) yield* this.changeShadows(p,count,'百影',from);
      }
    }
    *changeShadows(p,delta,skill,from) {
      if (!p.alive || this.winner || !delta) return;
      const old=p.shadowMarks;
      p.shadowMarks=Math.max(p.stormTurn ? 1 : 0,old+delta);
      const change=p.shadowMarks-old;
      if (!change) return;
      const label='影 '+(change>0?'+' : '')+change;
      const body=p.skills.includes('百影');
      const prev=p.max;
      // Direct death still needs the last living maximum for death effects and rescues.
      if (body && p.shadowMarks) {
        p.max=Math.ceil(p.shadowMarks/10)+Number(p===this.lord);
        p.hp=Math.min(p.hp,p.max);
      }
      const cue={kind:'status',skill,label,delta:change};
      if (change>0 && from && !this.quietFor()) cue.shadowFrom=from.id;
      yield this.event(p.name+' 因【'+skill+'】'+(change>0?'获得':'失去')+Math.abs(change)+'枚“影”，现有'+p.shadowMarks+'枚',p,null,cue);
      if (body && !p.shadowMarks) {
        yield this.event(p.name+' 的“影”耗尽，因【百影】直接死亡',p,null,{kind:'status',label:'百影'});
        return yield* this.die(p,null);
      }
      if (p.max>prev) yield* this.heal(p,p,p.name+' 因【百影】体力上限增至 '+p.max+'，回复 1 点体力');
      if (p.shadowMarks<100 || !p.skills.includes('灌体') || p.used.has('灌体') || !p.alive || this.winner) return;
      p.used.add('灌体');
      if (p.hp<p.max) yield* this.heal(p,p,p.name+' 因【灌体】回复所有体力',null,{kind:'recover',label:'+'+(p.max-p.hp)},p.max-p.hp);
      yield* this.replaceSkills(p,['念力'],['暴风','剑师','暴走']);
      yield this.event(p.name+' 觉醒【灌体】，获得【暴风】【剑师】【暴走】',p,null,{kind:'status',label:'灌体',skill:'灌体'});
    }
    *rampage(p,card) {
      if (p.skills.includes('暴走') && p.shadowMarks) yield* this.changeShadows(p,-point(card),'暴走');
    }
    *offerSwordMaster(p,pendingRank=0) {
      if (!p.alive || this.winner || p.shadowMarks<10 || !p.skills.includes('剑师')) return;
      const usable=this.active!==p || this.phase!=='出牌' || this.canAttackAgain(p);
      const aim=this.living.some(t=>t!==p && this.canTarget(p,t,'刺攻') && this.inAttackRange(p,t) && threat(this,p,t)>0);
      const risk=p.shadowMarks<=10+pendingRank && !p.stormTurn && p.skills.includes('百影');
      if (!(yield* this.confirm(p,'剑师','移去10枚“影”并判定，可将判定牌当作刺【杀】使用。'+
          (risk?'计入本次消耗后，你的“影”可能耗尽！':''),usable && aim && !risk))) return;
      yield* this.changeShadows(p,-10,'剑师');
      if (!p.alive || this.winner) return;
      const material=yield* this.judge(p,'剑师');
      if (!material) return;
      const slash={name:'刺攻',id:material.id,rank:material.rank,suit:material.suit,swordCost:material};
      const plan=this.plan(p,slash);
      if (!plan.reason && p.alive && !this.winner) {
        const enemies=moonTargets(this,p,plan,'刺攻').filter(t=>threat(this,p,t)>0 && !plan.blocked?.has(t));
        const targets=yield* this.chooseMany(p,'剑师',cardLabel(material)+' · 可当作刺【杀】使用，不计入使用次数。',
          plan.targets,plan.max,enemies.length ? enemies : null,true,1);
        if (targets.length) return yield* this.play(p,slash,targets,null,'剑师');
      }
      yield* this.moveToDiscard([material]);
    }
    *offerStorm(p) {
      if (!p.skills.includes('暴风') || p.used.has('暴风') || !this.turnContinues(p)) return;
      const n=Math.max(0,p.max-p.hand.length);
      if (!(yield* this.confirm(p,'暴风','摸'+n+'张牌，然后在本回合结束后获得一个完整回合。额外回合内至少保留1枚“影”。'))) return;
      p.used.add('暴风');
      p.stormPending=true;
      yield this.event(p.name+' 发动【暴风】，本回合结束后获得一个额外回合',p,null,{kind:'status',label:'暴风'});
      if (n) yield* this.drawCards(p,n,'暴风');
    }

    *moonVolley(p) {
      this.phaseUsed.add('月神');
      // Reserve all four before resolving the first Slash or any nested draws.
      const pool=[];
      while (pool.length<4) {
        const c=this.top();
        if (!c) break;
        if (this.quietPlay) this.conceal(c);
        pool.push(c);
      }
      const shown=this.quietFor() ? pool.length+' 张暗牌' : pool.map(cardLabel).join('、') || '无牌';
      const revealed=pool.slice();
      const cue={kind:'moon',count:pool.length,cards:this.quietFor() ? [] : revealed};
      yield this.event(p.name+' 发动【月神】，翻开'+shown,p,null,cue);
      // Only printed regular and thunder Slashes qualify. Recheck targets after each resolution.
      for (const card of revealed) {
        if (!p.alive || this.winner || this.playEnded) break;
        if (card.name!=='攻' && card.name!=='雷攻') continue;
        const plan=this.plan(p,card,null,{moon:true});
        if (plan.reason) continue;
        const hint=cardLabel(card)+' · 无距离限制，选择'+(plan.max>1?'一至两名':'一名')+'角色。';
        const targets=yield* this.chooseMany(p,'月神',hint,plan.targets,plan.max,moonTargets(this,p,plan,card.name),false,1);
        remove(pool,card);
        yield* this.play(p,card,targets,null,'月神');
      }
      yield* this.discardCards(pool);
      if (!p.alive || this.winner || !p.skills.includes('月力')) return;
      p.fatigue++;
      yield this.event(p.name+' 因【月力】获得一枚“疲”',p,null,{kind:'status',label:'疲 +1'});
      if (p.fatigue!==3) return;
      yield* this.loseHp(p,1,'月力');
      if (!p.alive || this.winner) return;
      p.max--;
      p.hp=Math.min(p.hp,p.max);
      yield this.event(p.name+' 因【月力】失去 1 点体力上限',p,null,{kind:'status',label:'上限 −1'});
      yield* this.flipBySkill(p,'月力');
      yield* this.replaceSkills(p,ownedSkills(p).filter(name=>name.includes('月')));
      yield this.event(p.name+' 因【月力】失去所有包含“月”字的技能',p,null,{kind:'status',label:'月落'});
    }

    *offerCanineSlash(p,target) {
      // Only a Slash in the user's own play phase spends the phase quota.
      const ownPlay=this.active===p && this.phase==='出牌';
      if (p.canineSlashUsed || p.resting || (ownPlay && this.attacks>=limit(p)) ||
          !this.inAttackRange(p,target) || !this.canTarget(p,target,'雷攻')) return;
      const pool=[...p.hand,...p.gear];
      if (pool.length<2) return;
      const costs=pool.slice().sort(byCost(this,p)).slice(0,2);
      const worth=threat(this,p,target)>0 && !immuneToHit(this,p,target,'雷','雷攻') &&
        costs.every(c=>!this.handPoison(p,c)) &&
        costs.reduce((sum,c)=>sum+value(this,p,c),0)<=(target.hp===1 ? 11 : 7);
      const reason='弃置两张手牌或装备牌，视为对'+target.name+'使用一张无视防具的雷【杀】。'+
        (ownPlay ? '计入本出牌阶段的出杀次数。' : '');
      const pay=yield* this.chooseMany(p,'犬斩',reason,pool,2,worth ? costs : null,true);
      if (!pay.length) return;
      // Lock in the range before paying. Losing a weapon may reduce it or trigger other skills.
      p.canineSlashUsed=true;
      yield* this.drop(p,pay,{message:p.name+' 发动【犬斩】，弃置两张牌'});
      if (!p.alive || this.winner || !this.canTarget(p,target,'雷攻')) return;
      if (ownPlay) this.attacks++;
      yield this.event(p.name+' 因【犬斩】对'+target.name+'使用「雷杀」',target,null,attackCue(p,[target],'雷攻'));
      yield* this.attackTargets(p,[target],'雷攻',this.attackPower(p),{name:'雷攻',ignoreDefense:true});
    }

    *offerSulong(p) {
      if (!(yield* this.confirm(p,'月狮','判定为黑色时增加 1 点体力上限，回复 1 点体力并获得【月神】【月力】。'))) return;
      if (!(yield* this.judge(p,'月狮',c=>black(c.suit))) || !p.alive || this.winner) return;
      p.max++;
      yield* this.heal(p,p,p.name+' 因【月狮】增加 1 点体力上限，回复 1 点体力');
      if (!p.alive || this.winner) return;
      yield* this.replaceSkills(p,['月狮'],['月神','月力']);
      yield this.event(p.name+' 失去【月狮】，获得【月神】【月力】',p,null,{kind:'status',label:'月狮'});
    }

    *awakenKyoshiro(p) {
      if (p!==this.active || this.phase!=='出牌' || (this.skipPlay && !this.extraPlay) ||
          !p.alive || this.winner || p.hp!==1 || !p.skills.includes('附身') || p.used.has('附身')) return;
      p.used.add('附身');
      yield* this.heal(p,p,p.name+' 因【附身】回复1点体力');
      p.max--;
      p.hp=Math.min(p.hp,p.max);
      if (!p.tags.includes('黑炭家')) p.tags.push('黑炭家');
      yield* this.replaceSkills(p,['卧薪'],['狂死']);
      yield* this.afterSkillLoss(this.lord,this.refreshKurozumi());
      yield this.event(p.name+' 发动【附身】，体力上限 −1，获得【狂死】和“黑炭家”标签，失去【卧薪】',p,null,{kind:'status',label:'觉醒',skill:'附身'});
    }

    *frenzy(p,t) {
      const gift=yield* this.choose(p,'狂死','交给'+t.name+'一张手牌，视为对其使用一张无次数限制且不计次数的普通【杀】。',
        p.hand.slice(),frenzyGift(this,p,t),true);
      if (!gift) return;
      this.phaseUsed.add('狂死');
      yield* this.giveCard(p,t,gift,'狂死');
      if (!p.alive || this.winner || !this.canTarget(p,t,'攻')) return;
      yield this.event(p.name+' 因【狂死】对'+t.name+'使用「杀」',t,null,{...attackCue(p,[t],'攻'),skill:'狂死'});
      yield* this.attackTargets(p,[t],'攻',this.attackPower(p),{name:'攻'});
    }

    *laugh(p) {
      this.phaseUsed.add('爆笑');
      yield* this.loseHp(p,1,'爆笑');
      if (!p.alive || this.winner) return;
      yield* this.drawCards(p,3);
      const pool=[...p.hand,...p.gear];
      if (!pool.length) return;
      const costs = pool.length===1 ? pool : yield* this.chooseMany(p,'爆笑','弃置一张牌，可选手牌和装备牌。',pool,1,
        pool.slice().sort(byCost(this,p)).slice(0,1));
      yield* this.drop(p,costs,{message:`${p.name}因爆笑弃置 ${costs.length} 张牌`});
    }

    *offerSeclusion(p) {
      if (!p.skills.includes('隐居') || !p.hand.length) return;
      const others=this.skillRecipients(p).filter(t=>t!==p);
      if (!others.length) return;
      const best=removalTarget(this,p,others)?.target;
      if (!(yield* this.confirm(p,'隐居','选择一张手牌，让一名其他角色猜它的真实花色是否为♥。猜对时你获得一枚“隐”。',
          !!best && p.hiddenMarks<p.max))) return;
      const shown=yield* this.choose(p,'隐居','选择一张手牌，仅以牌面印刷的真实花色为准。',p.hand.slice(),
        p.hand[Math.floor(this.random()*p.hand.length)]);
      const target=yield* this.chooseSkillTarget(p,'隐居','选择一名其他角色猜测花色。',others,best || others[0]);
      // The guess must not expose the selected card or use its suit for the bot's suggestion.
      const guess=yield* this.choose(target,'隐居',`${p.name}所选手牌的真实花色是否为♥？【失感】不影响这次猜测。`,
        ['是♥','不是♥'],this.random()<0.25?'是♥':'不是♥');
      const correct=(shown.suit==='♥')===(guess==='是♥');
      const reveal=this.quietFor() ? '' : `真实花色为${shown.suit}，`;
      yield this.event(`隐居 · ${target.name}猜“${guess}”，${reveal}${correct?'猜对':'猜错'}`,target);
      if (correct) {
        p.hiddenMarks++;
        yield this.event(`${p.name}获得一枚“隐”，现有 ${p.hiddenMarks} 个`,p,null,{kind:'status',label:'隐 +1'});
        if (p.hiddenMarks>p.max) yield* this.die(p,null);
        return;
      }
      const pool=[...p.hand,...p.gear];
      if (!pool.length || !area(target).length) return;
      const reason=`${target.name}猜错。弃置一张牌，获得其手牌、装备区或判定区的一张牌。`;
      const benefit=removalTarget(this,p,[target])?.score || 0;
      if (!(yield* this.confirm(p,'隐居',reason,benefit>0 && benefit>=value(this,p,cheap(this,p,pool))))) return;
      const cost=yield* this.choose(p,'隐居','选择要弃置的手牌或装备牌。',pool,cheap(this,p,pool));
      yield* this.drop(p,[cost]);
      if (p.alive && target.alive && !this.winner) yield* this.take(p,target,'隐居');
    }

    *beforeJudgment(p) {
      for (const task of this.treatments.slice()) {
        if (!p.alive || this.winner) return;
        if (task.pending.includes(p) && this.treatments.includes(task)) yield* this.treatBeforeJudgment(p,task);
      }
    }
    *treatBeforeJudgment(p,task) {
      const {target} = task;
      task.pending = task.pending.filter(t => t !== p && t.alive);
      if (!task.pending.length || !target.alive) remove(this.treatments,task);
      if (!target.alive) return;
      const card = this.top();
      if (!card) return;
      let effect;
      if (!red(card)) {
        target.hand.push(card);
        effect = '获得此牌';
      } else {
        yield* this.discardCards([card]);
        if (target.hp === target.max) {
          effect = this.raiseMax(target);
        } else {
          return yield* this.heal(target,task.owner,
            `寻医 · ${p.name} 判定前亮出 ${cardLabel(card)}，${target.name} 体力 +1`,card,moveCue(null,null));
        }
      }
      yield this.event(`寻医 · ${p.name} 判定前亮出 ${cardLabel(card)}，${target.name} ${effect}`,
        target,card,moveCue(null,red(card) ? null : target));
      if (!red(card)) yield* this.afterHandGain(target,[card]);
    }
    removeEffects(p) {
      p.slaughterMarks=0;
      const pair=this.entrustment;
      if (pair && (p===pair.owner || p===pair.ward || p===pair.proxy)) this.entrustment=null;
      if (ownedSkills(p).includes('手术') && !this.living.some(t=>ownedSkills(t).includes('手术'))) {
        this.room=null;
        for (const t of this.seats) t.slaughterMarks=0;
      } else if (this.room===p) {
        this.room=this.living.find(t=>ownedSkills(t).includes('手术')) || null;
        if (this.room) this.record('「Room」回到'+this.room.name+'身上。');
      }
      if (this.silence?.owner === p) this.silence = null;
      this.guards=this.guards.filter(({owner,target})=>owner!==p && target!==p);
      for (const task of this.treatments) task.pending=task.pending.filter(t=>t!==p);
      this.treatments=this.treatments.filter(task=>task.pending.length && task.target!==p);
    }
    get quietPlay() { return this.phase === '出牌' && this.hasSilence(this.active); }
    // Private hands still contain the real card. Public zones remember its back
    // until it is played openly again or leaves the pile after a reshuffle.
    conceal(card) {
      // Remember the audience at the time of play. A later group cannot see
      // earlier discards, and a public discard never flips a hidden equipment.
      if (this.silence && !this.concealed.has(card)) this.concealed.set(card,this.silence.group);
    }
    isHidden(card,viewer = this.players[0]) {
      const audience = this.concealed.get(card);
      return !!audience && !audience.includes(viewer);
    }
    // Targeting uses the actor's view. Equipment effects use the actual slot.
    visibleGears(p,key,viewer = this.players[0]) {
      return p.gear.filter(c=>cards[c.name].slot===key && !this.isHidden(c,viewer));
    }
    visibleGear(p,key,viewer = this.players[0]) {
      return this.visibleGears(p,key,viewer)[0] || null;
    }
    claimableWeapons(from,viewer) {
      const weapons=this.visibleGears(from,'武器',viewer);
      // 头目的暗装即使对同组可见，也不属于可取得的明置武器。
      return unlimitedWeapons(from) ? weapons.filter(c=>!this.concealed.has(c)) : weapons;
    }
    *chooseWeapon(p,from,title) {
      const options=this.claimableWeapons(from,p);
      if (options.length<2) return options[0];
      return yield* this.choose(p,title,'选择要获得的一张武器牌。',options,preferredWeapon(this,p,from,options));
    }
    visibleEffect(p,name,viewer = this.players[0]) {
      return p.gear.some(c=>gearName(p,c)===name && !this.isHidden(c,viewer));
    }
    slashBlocker(p,q,name,suit,visibleOnly=false) {
      if (ignoresSlashArmor(p)) return null;
      return q.gear.find(c=>(!visibleOnly || !this.isHidden(c,p)) && blocksSlash(c.name,name,suit));
    }
    slashTargetLimit(p,name,materials) {
      const last=has(p,'方天画戟') && p.hand.length && p.hand.length===materials.length &&
        p.hand.every(c=>materials.includes(c));
      return (last ? 3 : 1)+Number(name==='雷攻' && p.skills.includes('电气'));
    }
    equipmentName(p,name,viewer = this.players[0]) {
      const gear = p.gear.find(c => c.name===name && !this.isHidden(c,viewer));
      if (gear) return gearName(p,gear);
      return p.gear.some(c=>c.name===name) ? '暗置装备' : name;
    }
    quietFor(viewer = this.players[0]) {
      return this.quietPlay && !this.hasSilence(viewer);
    }
    record(text, card, focus, cue, discarded) {
      // Freeze the public view now. A later shuffle can reveal a previously hidden card.
      const entry = {round:this.round, turn:this.active.name, phase:this.extraPlay && this.phase==='出牌' ? '额外出牌' : this.phase, text};
      if (card && Number.isInteger(card.id) && !this.isHidden(card)) {
        entry.cardId = card.id;
        if (this.poisoned.has(card)) entry.poisoned=true;
        if (card.timeCost) entry.timeName = card.name;
        if (card.delayCost) entry.delaySkill = card.delaySkill;
      }
      if (focus && (cue?.kind==='loss' || cue?.kind==='recover' || cue?.absorbed)) {
        entry.health = focus.hp+' / '+focus.max+(focus.initialArmor || focus.armor || cue.absorbed ? ' · 护甲 '+focus.armor : '');
      }
      if (discarded?.length) {
        // Only keep the faces visible at discard time. Never recheck a reshuffled card.
        const visible = discarded.map(c=>this.isHidden(c) ? null : c);
        entry.summary = text;
        entry.discardIds = visible.map(c=>c?.id ?? null);
        const poisoned=visible.filter(c=>this.poisoned.has(c)).map(c=>c.id);
        if (poisoned.length) entry.poisonedIds=poisoned;
        const names = visible.map(c=>c ? cardLabel(c) : '暗牌');
        entry.text += ' · '+(visible.some(Boolean) ? names.join('、') : '暗牌');
      }
      this.log.push(entry);
    }
    event(text, focus, card, cue, discarded) {
      const source = cue?.source ?? cue?.from ?? focus?.id;
      const quiet = this.quietPlay && (source === this.active.id || cue?.kind === 'move' || cue?.reveal);
      if (card && quiet) this.conceal(card);
      if ((card && this.isHidden(card)) || (quiet && this.quietFor() && cue?.kind === 'attack')) {
        const target = this.seats[cue?.targets?.[0]] || focus;
        const actor = this.seats[source] || this.active;
        text = `${actor.name} · 静 · 暗牌结算` + (target && target !== actor ? ' → '+target.name : '');
        cue = moveCue(actor,target === actor ? null : target);
        card = null;
      }
      this.record(text,card,focus,cue,discarded);
      return { type: 'event', text, focus, card, cue };
    }
    top(fromBottom=false) {
      const reshuffle = !this.pile.length && this.discard.length>0;
      if (reshuffle) {
        this.pile = shuffle(this.discard.splice(0), this.random);
        this.record('弃牌重新洗入牌堆。');
        // Clear old marks in every zone before draw() can mark the next card.
        if (this.buds.size) {
          this.buds.clear();
          this.record('洗牌完成，所有牌失去“芽”标记。');
        }
      }
      const card = fromBottom ? this.pile.shift() : this.pile.pop();
      // Taking the last card changes all physical peaches immediately, even
      // if a skill puts a card back on top before the next draw.
      if (!this.peachesChanged && card && (reshuffle || !this.pile.length)) {
        this.peachesChanged = true;
        this.record('牌堆首次耗尽。本局余下时间，实体【桃】改作普通【杀】或【闪】，不能再回血或救援。');
      }
      this.concealed.delete(card);
      return card;
    }
    hasBud(c) {
      return !!c && this.buds.has(c.timeCost || c.delayCost || c);
    }
    marksDraw(p) {
      return this.active===p && this.phase==='摸牌' && !this.skipDraw && p.skills.includes('光合');
    }
    draw(p, n) {
      const mark=this.marksDraw(p);
      let count = 0;
      while (count < n) {
        const c = this.top(p.skills.includes('穿越'));
        if (!c) {
          if (!this.winner) this.winner='平局';
          break;
        }
        if (mark) this.buds.add(c);
        p.hand.push(c);
        count++;
      }
      return count;
    }
    judgmentCard(destination=this.discard) {
      const c = this.top();
      if (!c) return null;
      destination.push(c);
      if (this.quietPlay) this.conceal(c);
      return c;
    }
    // Effective suit belongs to the actor. Never rewrite the physical card or its printed suit.
    suit(p,c) {
      return c?.suit && p.skills.includes('失感') ? '♥' : c?.suit;
    }
    *judge(p, reason, success, delay, victim) {
      const soul = reason==='灵魂';
      // 剑师 keeps the final judgment outside the discard pile until the optional Slash resolves.
      const reserved=soul || reason==='剑师';
      // Hold both cards outside the discard pile until the result is chosen.
      const revealed=[];
      let c = this.judgmentCard(revealed);
      if (!c) return success ? false : null;
      for (const ninja of this.living) {
        if (!ninja.skills.includes('忍术') || !ninja.alive || this.winner) continue;
        const next=this.judgmentCard(revealed);
        if (next) {
          const reasonName=this.isHidden(delay,ninja) ? '暗牌' : cardName(reason);
          const title=p.name+' 的【'+reasonName+'】判定';
          const known=!this.isHidden(delay,ninja) && !this.isHidden(next,ninja) && !this.isHidden(c,ninja);
          const better=known && preferJudgment(this,ninja,p,reason,c,next,victim);
          const chosen=yield* this.choose(ninja,'忍术',title+'，选择最终生效的判定牌。',[c,next],better ? next : c);
          const replaced=chosen===next;
          const unused=replaced ? c : next;
          c=chosen;
          yield this.event(ninja.name+' 发动【忍术】，'+(replaced?'替换判定牌':'保留原判定牌'),ninja,next,{kind:'judge',label:'忍术'});
          yield* this.discardCards([unused]);
        }
      }
      if (soul) p.souls.push(c);
      const suit = this.suit(p,c);
      const ok = success?.(suit===c.suit ? c : {...c,suit});
      // Reserve the final judgment for 八岐 before 卷卷 can claim discarded cards.
      const refund=reason==='八岐' && !ok && p.alive && !this.winner;
      if (!reserved && !refund) this.discard.push(c);
      const hidden = this.isHidden(c);
      const result = hidden ? '暗牌' : c.suit+c.rank+(suit===c.suit ? '' : '（失感视为♥）');
      const label = hidden || this.isHidden(delay) ? '暗牌' : cardName(this.equipmentName(p,reason));
      const outcome = success && !hidden ? (ok ? '，通过' : '，未通过') : '';
      yield this.event(`${p.name} 的${label}判定为 ${result}${outcome}。`,p,hidden ? null : c,
        {kind:'judge',label,...(!hidden && reason==='消极' ? {passed:!black(suit)} : {})});
      if (refund) {
        yield this.event(p.name+' 因【八岐】令此牌无效',p,null,{kind:'status',label:'无效'});
        this.concealed.delete(c);
        p.hand.push(c);
        yield this.event(p.name+' 因【八岐】获得判定牌',p,null,moveCue(null,p));
        yield* this.afterHandGain(p,[c]);
      } else if (!reserved) yield* this.afterDiscard([c]);
      if (!soul && p.skills.includes('乐师')) yield* this.musician(p,suit);
      return success ? ok : c;
    }

    *yamataFails(p) {
      if (!p.skills.includes('八岐')) return false;
      if (!this.pile.length && !this.discard.length) return false;
      return !(yield* this.judge(p,'八岐',c=>point(c)>=2*p.hp));
    }

    *musician(p,suit) {
      if (!p.alive || this.winner) return;
      if (suit==='♥') {
        yield* this.heal(p,p,p.name+' 因【乐师】回复 1 点体力');
      } else if (suit==='♦') {
        yield* this.drawCards(p,1,'乐师');
      } else if (suit==='♣') {
        const card={name:'攻',musician:true};
        const {targets,blocked}=this.plan(p,card);
        if (!targets.length) {
          yield this.event(p.name+' 的【乐师】没有合法的【杀】目标',p);
          return;
        }
        const priority=t=>threat(this,p,t)-t.hp*.45-t.hand.length*.1-(blocked?.has(t) ? 20 : 0);
        const best=targets.slice().sort((a,b)=>priority(b)-priority(a))[0];
        const q=yield* this.chooseSkillTarget(p,'乐师','选择一名角色使用普通【杀】，不计入使用次数。',targets,best);
        yield this.event(`乐师 · ${p.name}对${q.name}使用「杀」`,q,null,attackCue(p,[q],'攻'));
        yield* this.attackTargets(p,[q],'攻',this.attackPower(p),card);
      } else if (suit==='♠') {
        if (p.drank) {
          yield this.event(p.name+' 本阶段已使用过【酒】，【乐师】无法再使用',p);
          return;
        }
        const extra=yield* this.slaughter(p,'酒',p);
        const targets=extra ? [p,extra] : [p];
        p.drank=true;
        if (this.takeLifeReturn(p)==='改') yield* this.sealLockedSkills(targets);
        for (const t of targets) this.addWine(t);
        const wine={name:'酒',musician:true,rank:'',suit:'',pack:'乐师'};
        yield this.event(p.name+' 因【乐师】对自己使用「酒」',p,wine,useCue(p,targets));
      }
    }

    // A single decision can refer to a card, a seat or a named alternative.
    // The browser only receives legal choices. A null option means decline.
    *choose(p, title, reason, options, suggested = options[0], optional = false, promptCard = null, botContext) {
      if (!options.length) return null;
      // Let players inspect even a sole harvest or point-duel card.
      if (!optional && !promptCard && options.length === 1 && !['分粮','蔓生','夺刀','书室','义愤'].includes(title)) return options[0];
      const labels = options.map(o => {
        if (typeof o === 'string') return o;
        if (Array.isArray(o)) return o.map(t => t.name + (t === p ? '（自己）' : '')).join(' → ');
        if (o.hand) return o.name + (o === p ? '（自己）' : '') + ' · 体力 ' + o.hp + '/' + o.max;
        if (this.isHidden(o,p) && !p.hand.includes(o)) return '暗牌 ' + (options.indexOf(o)+1);
        return (p.gear.includes(o) ? '装备区 · ' : '') + cardLabel(o);
      });
      const pick = yield { type:'pick', p, title:cardName(title), reason, options, labels, suggested, optional, promptCard, ...botContext };
      if (options.includes(pick)) return pick;
      return optional ? null : options[0];
    }

    *confirm(p, title, reason, recommend = true, botContext) {
      return !!(yield* this.choose(p,title,reason,['发动'],recommend ? '发动' : null,true,null,botContext));
    }

    *chooseMany(p,title,reason,options,count,suggested,optional = false,min = count) {
      const picks = yield { type:'multi', p, title, reason, options, count, min, suggested, optional };
      if (!picks && optional) return [];
      if (!Array.isArray(picks) || picks.length < min || picks.length > count || new Set(picks).size !== picks.length ||
          !picks.every(o => options.includes(o))) throw new Error(title+'选择无效');
      return picks;
    }

    // Only call after an actual hand loss. Equipment and stored cards never count.
    *offerFreedom(p) {
      if (p.hand.length || p.freedomUsed || !p.alive || this.winner || !p.skills.includes('自由')) return;
      const own=this.ownTurn(p);
      const reason='你失去了最后一张手牌。是否摸一张牌？'+(own?'摸牌后可再视为使用一张普通锦囊。':'');
      if (!(yield* this.confirm(p,'自由',reason))) return;
      p.freedomUsed=true;
      yield this.event(p.name+' 发动【自由】',p,null,{kind:'status',skill:'自由',label:'自由'});
      yield* this.drawCards(p,1);
      if (own && p.alive && !this.winner) yield* this.freedomTrick(p);
    }

    *freedomTrick(p) {
      const options=this.availableNames().filter(name=>cards[name].kind==='锦囊' && !cards[name].reply)
        .map(name=>({name,freedom:true,rank:'',suit:'',pack:'自由'}))
        .filter(c=>!this.plan(p,c).reason);
      const best=options.find(c=>c.name==='整军');
      const card=yield* this.choose(p,'自由','可视为使用一张普通锦囊，或放弃。',options,best || null,true);
      if (card) yield* this.useVirtual(p,card);
    }
    *chooseUseTargets(p,card,plan,required=false) {
      const title=(card.medicineCopy ? '求药 · ' : '')+cardName(card.name);
      const optional=!required && !!(card.writing || card.timeCost);
      let targets=[];
      if (plan.victims) {
        const holder=yield* this.choose(p,title,'选择持武器的角色',plan.targets,plan.targets[0],optional);
        if (!holder) return;
        const victims=plan.victims.get(holder);
        const victim=yield* this.choose(p,title,'选择'+holder.name+'要攻击的角色',victims,victims[0],optional);
        if (!victim) return;
        targets=[holder,victim];
      } else if (plan.healing!==undefined && plan.max && !plan.min) {
        const target=yield* this.choose(p,title,'选择一名角色',[p,...plan.targets],p,!required);
        if (!target) return;
        if (target!==p) targets=[target];
      } else if (plan.min) {
        const reason=plan.max===3 ? '选择一至三名角色' : plan.max>1 ? '选择一至两名角色，不能重铸' : '选择一名角色';
        const target=(optional || required) && writingTarget(this,p,card,effectiveTargets(plan));
        const suggested=target ? [target] : plan.targets.slice(0,plan.min);
        targets=yield* this.chooseMany(p,title,reason,plan.targets,plan.max,suggested,!required,plan.min);
        if (!targets.length) return;
      }
      if (!validTargets(plan,targets)) throw new Error('用牌目标无效');
      return targets;
    }
    *useVirtual(p,card,plan=this.plan(p,card)) {
      const targets=yield* this.chooseUseTargets(p,card,plan,!!card.medicineCopy);
      if (!targets) return;
      if (card.writing) {
        if (!(yield* this.writeCard(p,card))) return;
        // Repeated names may start a chain or a dying rescue before the card resolves.
        if (!validTargets(this.plan(p,card),targets)) return;
      }
      yield* this.play(p,card,targets);
      if (!p.gear.includes(card) && !this.seats.some(t=>t.delays.includes(card))) this.concealed.delete(card);
    }

    *offerPoison(p, drawn) {
      for (const card of drawn) {
        if (!this.handPoison(p,card)) continue;
        const others = this.living.filter(q => q !== p && this.canTarget(p,q));
        const keep = p.skills.includes('服毒') && !p.poisonMarks && p.hp>this.poisonCost(p)+2 &&
          (p.role==='反' || p.hand.length===1 || playable(p).some(c=>attack(c) || cards[c.name].replyWith || c.name==='单挑')) &&
          !p.hand.some(c=>c!==card && c.name==='毒');
        const bank=p.skills.includes('八岐') && card.gift && p.hp>=5;
        const saveForRecast=p.skills.includes('牛鬼') && !this.recastCards.has(card);
        const enemy = keep || bank || saveForRecast ? null : others.slice().sort((a,b) => threat(this,p,b)-threat(this,p,a))[0];
        const q = yield* this.choose(p,'摸到毒',cardLabel(card)+' · 现在转交不损失体力，或放弃转交并保留此牌。',others,enemy,true,card);
        if (q) {
          q.hand.push(remove(p.hand,card));
          yield this.event(`${p.name} 将刚获得的毒转交给${q.name}`,q,card,moveCue(p,q));
          yield* this.afterHandGain(q,[card]);
          yield* this.offerFreedom(p);
          yield* this.goldenLand(p,q);
        }
      }
    }

    *drawCards(p,n,skill,extraCue) {
      const count = this.draw(p,n);
      const from=p.skills.includes('穿越') ? '从牌堆底' : '';
      const cue={kind:'draw',count,...extraCue};
      // 摸牌来源和牌上的芽可以同时存在。
      if (['执念','花魁','书室','笑颜','梦魇'].includes(skill)) cue.skill=skill;
      if (count && this.marksDraw(p)) {
        if (cue.skill) cue.bud=true;
        else cue.skill='光合';
      }
      yield this.event(`${p.name}${skill?' 因【'+skill+'】':''} ${from}摸了 ${count} 张牌`,p,null,cue);
      if (count<n) return;
      if (count) {
        const drawn=p.hand.slice(-count);
        yield* this.offerPoison(p,drawn);
        yield* this.afterHandGain(p,drawn);
      }
    }

    // 无次数限制只跳过用牌前的检查。不计入使用次数只影响声明用牌时的计数。
    freeClubHand(p,card,fromHand) {
      return fromHand && (p.skills.includes('花魁') || p.skills.includes('花童')) && this.suit(p,card)==='♣';
    }
    skipsUseCount(p,card,fromHand,targets,origin) {
      return origin==='月神' || origin==='剑师' || origin==='fire' ||
        this.freeClubHand(p,card,fromHand) ||
        (targets.length ? targets : [p]).every(t=>this.roomTarget(p,t));
    }

    modes(p,c) {
      const modes = [];
      if (!this.blockedHand(p,c) && this.fanMode(p,c) && this.canAttackAgain(p)) modes.push('朱雀羽扇');
      if (!p.drank && goldAvailable(p) && p.gold.includes(c) && c.name!=='酒') modes.push('存金');
      if (has(p,'丈八蛇矛') && this.canAttackAgain(p) && !this.blockedHand(p,c) &&
          (p.hand.includes(c) || p.cargo.includes(c)) && this.spearPartners(p,c,null,'丈八蛇矛').length) modes.push('丈八蛇矛');
      if (storedCard(p,c)) return modes;
      if (this.canRecastPoison(p,c)) modes.push('牛鬼');
      if (!p.drank && this.canBartend(p,c)) modes.push(this.wineSkill(p));
      if (c.gift) modes.push('赠予');
      if (has(p,'信鸽') && !this.sent) modes.push('信鸽');
      if (has(p,'木牛流马') && !this.stored && p.hand.includes(c)) modes.push('木牛流马');
      if (this.canAttackAgain(p) && p.hand.includes(c) && !this.blockedHand(p,c) &&
          p.hand.some(other=>other!==c && !this.blockedHand(p,other))) {
        if (p.skills.includes('铁拳')) modes.push('铁拳');
        if (p.skills.includes('垂击') && !p.hammerUsed) modes.push('垂击');
      }
      return modes;
    }

    wineSkill(p) {
      return p.skills.includes('饮酒') ? '饮酒' : p.skills.includes('酒保') ? '酒保' : null;
    }
    canBartend(p,c) {
      return !!this.wineSkill(p) && c.name!=='酒' && p.hand.includes(c) &&
        (p.skills.includes('酒保') ? black(this.suit(p,c)) : this.suit(p,c)==='♠') && !this.blockedHand(p,c);
    }
    goldWineReply(p,c,need,other) {
      return p.gold.includes(c) && c.name!=='酒' && (need==='酒' ||
        (need==='药' && other===p && (c.name!=='药' || this.peachesChanged)));
    }
    bartendReply(p,c,need,other) {
      return ((need==='酒' && p.skills.includes('酒保')) || (need==='药' && other===p && (c.name!=='药' || this.peachesChanged))) &&
        this.canBartend(p,c);
    }
    canDose(p,c) {
      return this.phase==='出牌' && this.active===p && p.alive && c.name==='毒' && p.skills.includes('服毒') && !this.blockedHand(p,c);
    }
    poisonCost(p,count=1) { return p.skills.includes('牛鬼') ? 0 : count + Number(count>0 && has(p,'引蜂衣')); }
    doseCost(p,c) { return this.quietPlay || !this.handPoison(p,c) ? 0 : this.poisonCost(p); }
    wineAsPeach(p) { return p.skills.includes('鼓舞'); }
    asDodge(p,c) {
      return !!p.dodgeConversion && (c.name === '药' || c.name === '酒') && (p.hand.includes(c) || storedCard(p,c));
    }
    combatPeach(p,c) {
      return this.peachesChanged && !virtualCopy(c) && !c.timeCost && c.name==='药' && !this.asDodge(p,c);
    }
    // Only actual hand cards change. A transfer or death takes effect immediately.
    cageName(p,c,incoming=false) {
      if (!incoming && !p.hand.includes(c)) return null;
      if (p.skills.includes('羽槛')) {
        const trick=['锦囊','延时'].includes(cards[c.name]?.kind);
        return p.alive && trick && this.suit(p,c)==='♣' ? '连营' : null;
      }
      return c.name==='连营' && this.seats.some(t=>t.alive && t.skills.includes('羽槛')) ? '攻' : null;
    }
    slashOrDodge(p,c) {
      const cage=this.cageName(p,c);
      return cage ? cage==='攻' : this.combatPeach(p,c);
    }
    canRecastPoison(p,c) {
      return this.active===p && this.phase==='出牌' && (!this.skipPlay || this.extraPlay) &&
        this.playContinues(p) && p.skills.includes('牛鬼') && this.handPoison(p,c);
    }
    handPoison(p,c) {
      return c.name==='毒' && p.hand.includes(c);
    }
    // Keep the original card for its suit, moves, discard and replay.
    playName(p,c,mode) {
      if (mode==='酒保' || mode==='饮酒' || mode==='存金') return '酒';
      if (mode==='朱雀羽扇') return '炎攻';
      const name=pairedMode(mode) ? '攻' :
        this.cageName(p,c) || (this.combatPeach(p,c) ? '攻' : c.name);
      return name==='攻' && p.skills.includes('火拳') ? '炎攻' : name;
    }
    // Check the printing, not the effective name. A converted Slash gets fire only.
    nativeFire(p,c) {
      return p.skills.includes('火拳') && c?.name==='炎攻' && !virtualCopy(c) && !c.timeCost;
    }
    fanMode(p,c) {
      return this.playName(p,c)==='攻' && has(p,'朱雀羽扇') ? '朱雀羽扇' : null;
    }
    canRescue(p,c,target) {
      if (protectedByRest(p,target)) return false;
      if (this.cageName(p,c) || this.asDodge(p,c) || this.blockedHand(p,c)) return false;
      if (target===p && (this.canBartend(p,c) || (goldAvailable(p) && p.gold.includes(c)))) return true;
      if (c.name==='酒' && !this.wineAsPeach(p)) return target===p;
      if (this.marshalBlocks(p)) return false;
      return c.name==='酒' || (c.name==='药' && (!this.peachesChanged || virtualCopy(c) || !!c.timeCost));
    }
    canSelfRescue(p,c) { return this.canRescue(p,c,p); }
    hasWine(p) { return this.wineTargets.has(p); }
    wineBonus(p) { return this.wineTargets.get(p) || 0; }
    addWine(p) { this.wineTargets.set(p,this.wineBonus(p)+1); }
    attackPower(p) {
      const power=1+this.wineBonus(p);
      this.wineTargets.delete(p);
      return power;
    }
    plan(p, card, mode, {door=this.openDoor===p,fruit,reach,moon=false}={}) {
      const no = reason => ({ reason, min: 0, max: 0, targets: [] });
      if (p.gold.includes(card) && !goldAvailable(p)) return no('本回合无法再使用存金');
      if (p.fortress.includes(card) && !p.skills.includes('坚城'))
        return no(p.darkWaterSkills ? '暗水 · 坚城本回合失效' : '已失去【坚城】，无法使用存牌');
      if (mode && !this.modes(p,card).includes(mode)) return no('不能进行此操作');
      if (mode === '木牛流马' || mode === '牛鬼') return {min:0,max:0,targets:[]};
      if (mode === '赠予' || mode === '信鸽') {
        const targets = this.living.filter(t => t !== p && this.canTarget(p,t));
        return targets.length ? { min:1, max:1, targets } : no('没有可交牌的目标');
      }
      if (this.blockedHand(p,card)) {
        if ((p.resting || this.negative===p) && this.playName(p,card)==='连营' && !mode) return {min:0,max:0,targets:[],recastOnly:true};
        return no((p.resting?'休整':this.negative===p?'消极':'大佛')+' · 无法使用或打出这张手牌');
      }
      if (!mode && this.asDodge(p,card)) return no('自陨 · 此牌视为闪，只能用于响应');
      const name = fruit==='fire' ? '炎攻' : this.playName(p,card,mode);
      const def = cards[name];
      const stored = storedCard(p,card);
      const fromHand = this.fromHand(p,card,mode);
      const canTarget = t=>this.canTarget(p,t,name,fromHand);
      const freeClub=this.freeClubHand(p,card,fromHand);
      const ignoreQuota=moon || card.medicineCopy;
      const jump = (p.skills.includes('跳跃') || (door && mode!=='丈八蛇矛')) && p.hand.includes(card);
      const enhanced=fruit!=='fire' && !mode && this.nativeFire(p,card);
      const unlimited = q=>moon || freeClub || fruit==='use' || enhanced || mode==='垂击' || jump || this.unlimitedReach(p,q);
      // 毒 always targets its user. Choose the recipient of the virtual 桃 before committing.
      if (!mode && this.canDose(p,card)) {
        return {min:1,max:1,targets:this.living.filter(t=>this.canTarget(p,t))};
      }
      if (name==='生命归还') {
        if (this.deck!==allCards) return no('本局未加入生命归还');
        return canTarget(p) ? {min:0,max:0,targets:[]} : no('不能指定自己');
      }
      if (def.passive) {
        if (!card.gift || stored) return no('毒不能主动使用');
        return no(this.quietPlay ? '寂静 · 可暗中赠予毒，不失去体力' :
          this.poisonCost(p) ? '可点赠予，公开送出毒会失去体力' : '牛鬼 · 可赠予毒，不失去体力');
      }
      if (def.reply) return no(card.gift && !stored ? '响应牌，也可点赠予送给他人' : '这张牌只能在响应时使用');
      if (name === '药' || name === '酒') {
        const healing = name === '药' || this.wineAsPeach(p);
        if (healing && this.marshalBlocks(p)) return no('元帅 · 贼势力无法使用【桃】');
        if (!healing && !ignoreQuota && p.drank) return no('本出牌阶段已用过酒');
        const self = this.canTarget(p,p) && (!healing || p.hp < p.max);
        const targets = this.living.filter(t => t !== p && t !== this.active && t.skills.includes('鼓舞') &&
          (!healing || t.hp < t.max) && canTarget(t));
        if (!self && !targets.length) return no('体力已满，可留作救援');
        return { min:self ? 0 : 1, max:targets.length ? 1 : 0, targets, healing };
      }
      const outsidePlay=(card.musician || card.swordCost) && (this.active!==p || this.phase!=='出牌');
      if (def.attack && !ignoreQuota && !outsidePlay && !this.canAttackAgain(p)) return no('本出牌阶段的【杀】次数已用完');
      if (name === '连营') return { min: (fruit || stored || card.freedom || virtualCopy(card) || card.timeCost) ? 1 : 0, max: 2, targets: this.living.filter(canTarget) };
      if ((def.replyWith || name==='分粮' || name==='休整') && !this.massTargets(p,name,[],fromHand).length)
        return no('没有符合条件的目标');
      if (name==='落雷' && this.bindingBlocks(p,name)) return no('念力 · 没有判定区');
      if (name === '落雷') return p.delays.some(c => c.name === name)
        ? no('判定区已有闪电') : {min:0,max:0,targets:[]};
      if (!def.target && !def.attack) return { min: 0, max: 0, targets: [] };
      if (name === '借势') {
        const victims = new Map();
        for (const holder of this.living) {
          if (holder === p || !this.claimableWeapons(holder,p).length || !canTarget(holder)) continue;
          const inRange = this.inReach(holder,p);
          if (inRange.length) victims.set(holder,inRange);
        }
        return victims.size ? {min:2,max:2,targets:[...victims.keys()],victims} : no('没有符合条件且武器可见的角色');
      }
      const blocked = new Map();
      // Armor is checked on resolution. Only disclose visible defenses for previews and AI.
      const partners=pairedMode(mode) && this.spearPartners(p,card,null,mode);
      const targets = this.living.filter(q => {
        if (!canTarget(q)) return false;
        if (name === '解毒') return q.hp < q.max;
        if (name === '火计') return q.hand.some(c => c !== (card.timeCost || card));
        if (q === p) return false;
        if (def.attack) {
          if (!unlimited(q) && !this.inAttackRange(p,q,reach)) return false;
          const gear=!enhanced && this.slashBlocker(p,q,name,this.suit(p,card),true);
          if (gear && (!partners || !this.spearPartners(p,card,q,mode).length)) blocked.set(q,gear.name);
          return true;
        }
        if (name === '索贡') return q.hand.length;
        if (!unlimited(q) && ['夺粮','断粮','互市'].includes(name) && this.distance(p,q) > 1) return false;
        if (['夺粮','拆营','互市'].includes(name) && !area(q).length) return false;
        return !q.delays.some(c => c.name === name);
      });
      const materials=moon ? [] : partners ? [card,partners[0]] : [card.timeCost || card.delayCost || card];
      const max=def.attack ? this.slashTargetLimit(p,name,materials) : 1;
      const plan = targets.length ? { min:1, max, targets } : no('没有符合条件的目标');
      if (blocked.size) plan.blocked = blocked;
      return plan;
    }

    inReach(p,chooser = p) {
      return this.living.filter(q => q !== p && this.canTarget(chooser,q) && this.canTarget(p,q) &&
        (this.inAttackRange(p,q) || this.unlimitedReach(p,q)));
    }

    massTargets(p,name,targets = [],fromHand=false) {
      return this.living.filter(t => {
        if (!this.canTarget(p,t,name,fromHand)) return false;
        if (name === '连营') return targets.includes(t);
        if (name==='休整' || name==='分粮') return true;
        return t !== p;
      });
    }

    // An action can reveal intent. No bot reads an unrevealed role.
    signal(p, target, helpful) {
      if (p === this.lord || p === target) return;
      const weight = target === this.lord ? 3 : Math.sign(target.support) * 0.8;
      p.support = Math.max(-5, Math.min(5, p.support + (helpful ? weight : -weight)));
    }
    *heroRescue(p,target) {
      if (this.winner || !p?.alive || !target.alive || !p.skills.includes('英雄')) return;
      const navyTag=target.tags.find(tag=>tag.includes('海军'));
      yield* this.drawCards(p,p===target ? 2 : 1,'英雄');
      if (target!==p && target.alive && !this.winner) yield* this.drawCards(target,1,'英雄');
      if (navyTag && p.alive && !this.winner &&
          (yield* this.confirm(p,'英雄',`${p===target?'你':target.name}有“${navyTag}”标签，是否再摸一张牌？`))) {
        yield* this.drawCards(p,1,'英雄');
      }
    }

    *heal(p,source=p,text=p.name+' 回复 1 点体力',card=null,cue={kind:'recover'},amount=1) {
      if (!p.alive || p.hp >= p.max) return;
      if (p.skills.includes('僵尸')) {
        const captain=p.master;
        // 假投 can copy the crew tag. Never route healing back into another
        // blocked recovery (including the same zombie) and recurse into 颓萎.
        const crew=this.living.filter(t=>this.crewProtected(p,t) && t.hp<t.max && !t.skills.includes('僵尸'));
        if (crew.length && (yield* this.confirm(captain,'颓萎','僵尸无法回复体力。是否让'+crew.map(t=>t.name).join('、')+'各回复1点体力？',
            crew.some(t=>threat(this,captain,t)<0)))) {
          for (const t of crew) if (!this.winner) yield* this.heal(t,captain,t.name+' 因【颓萎】回复1点体力',null,
            {kind:'recover',skill:'颓萎',...(!this.quietFor() && {sender:p.id})});
        }
        return;
      }
      const dying=p.hp<=0;
      p.hp = Math.min(p.max,p.hp+amount);
      yield this.event(text,p,card,cue);
      if (dying && p.hp>0) yield* this.heroRescue(source,p);
      if (this.active === p || !p.skills.includes('鼓舞') || !source?.alive || source.resting || this.winner) return;
      const who = source === p ? '自己' : source.name;
      if (!(yield* this.confirm(p,'鼓舞',`是否让${who}选择一项奖励？`,threat(this,p,source)<0))) return;
      const [heal,draw,damage] = skillOptions.鼓舞;
      const choices = source.hp < source.max ? skillOptions.鼓舞 : skillOptions.鼓舞.slice(1);
      const canStrike = this.active === source && this.phase === '出牌' &&
        playable(source).some(c=>cards[this.playName(source,c)].attack && effectiveTargets(this.plan(source,c)).some(t=>threat(this,source,t)>0));
      const best = source.hp < source.max ? heal : canStrike ? damage : draw;
      const pick = yield* this.choose(source,'鼓舞',p.name+' 发动了鼓舞，请选择一项。',choices,best);
      if (pick === heal) yield* this.heal(source,source,source.name+' 因鼓舞回复 1 点体力');
      else if (pick === draw) yield* this.drawCards(source,2);
      else {
        source.inspired++;
        yield this.event(`${source.name} 获得鼓舞，本回合下一次伤害 +${source.inspired}`,source,null,
          {kind:'status',label:'鼓舞'});
      }
    }

    *dose(p,card,target) {
      const cost = this.doseCost(p,card);
      spend(p,card);
      if (this.takeLifeReturn(p)==='改') yield* this.sealLockedSkills([p]);
      yield this.event(`${p.name} 对自己使用「毒」`,p,card,useCue(p,[p]));
      yield* this.designateCard(p,[p],card);
      yield* this.triggerCooking(p,card);
      if (cost) yield* this.loseHp(p,cost,'毒');
      // The physical card stays out of the pile until all nested rescues and judgments finish.
      let dismissal;
      if (p.alive && target.alive && !this.winner) {
        this.signal(p,target,true);
        if (!this.quietFor()) yield this.event(`${p.name} 发动服毒，视为对${target===p?'自己':target.name}使用【桃】`,
          target,null,{kind:'status',label:'桃',skill:'服毒',healer:p.id});
        const extra=yield* this.slaughter(p,'药',target);
        const targets=extra ? [target,extra] : [target];
        dismissal=yield* this.designateCard(p,targets,card);
        for (const t of targets) {
          if (t.alive && !this.winner && !(yield* this.avoidCard(t,p,'药'))) yield* this.usePeach(p,t);
        }
        if (!this.winner) yield* this.restore(target,p);
        yield* this.gainPoisonMark(p,'服毒');
      }
      yield* this.moveToDiscard([card],p);
      yield* this.dismiss(p,dismissal);
    }

    *gainPoisonMark(p,skill) {
      if (!p.alive || this.winner) return;
      p.poisonMarks++;
      yield this.event(`${p.name} 因${skill}获得 1 枚「毒」，现有 ${p.poisonMarks} 枚`,p,null,{kind:'status',label:'毒 +1',skill});
    }

    *removePoisonMark(p,skill) {
      if (!p.alive || this.winner || !p.poisonMarks) return;
      p.poisonMarks--;
      yield this.event(`${p.name} 因${skill}失去 1 枚「毒」，现有 ${p.poisonMarks} 枚`,p,null,{kind:'status',label:'毒 −1',skill});
    }

    *diagnose(p,target) {
      if (!p.skills.includes('庸医')) return null;
      yield* this.removePoisonMark(p,'庸医');
      // Dying targets get the card's base recovery before judgment, only once.
      const rescued = target.alive && target.hp<=0;
      if (rescued) {
        const hp = Math.min(target.max,2);
        const amount = hp-target.hp;
        yield* this.heal(target,p,`${p.name} 发动【庸医】，将${target===p?'自己':target.name}的体力回复至 ${hp} 点`,
          null,{kind:'recover',label:'+'+amount,skill:'庸医',healer:p.id},amount);
        if (this.winner) return;
      }
      const suit = this.suit(p,yield* this.judge(p,'庸医'));
      if (suit==='♦') yield* this.gainPoisonMark(p,'庸医');
      return {suit,rescued};
    }

    *usePeach(p, target) {
      const defiant = target.hp<=0 && target.skills.includes('不屈');
      if (defiant && p.tags.includes('人类')) {
        yield this.event(`不屈 · ${p.name}使用的【桃】对${target.name}无效`,target,null,{kind:'status',label:'无效',skill:'不屈'});
        return;
      }
      const diagnosis = yield* this.diagnose(p,target);
      const court=p===this.lord && p.skills.includes('御庭') && !courtMember(p) && courtMember(target);
      if (court) yield this.event(p.name+' 发动【御庭】，此【桃】回复量 +1',target,null,
        {kind:'status',label:'御庭',...(!this.quietFor() && {sender:p.id})});
      yield* this.recoverFromCard(p,target,diagnosis,Number(defiant)+Number(court),defiant);
    }

    *recoverFromCard(p,target,diagnosis,bonus=0,defiant=false) {
      const {suit,rescued} = diagnosis || {};
      // Finish any nested rescue before resuming the interrupted recovery.
      if (suit==='♠') yield* this.loseHp(target,1,'庸医');
      if (this.winner) return;
      const dying = target.hp <= 0;
      const recovery = (rescued ? 0 : 1) + Number(suit==='♥') + bonus;
      const amount = target.alive ? Math.min(target.max-target.hp,recovery) : 0;
      const message = dying ? `${p.name} 救援${p===target?'自己':target.name}，体力 +${amount}` :
        `${target.name} 回复 ${amount} 点体力`;
      if (amount>0) yield* this.heal(target,p,message,null,
        {kind:'recover',label:'+'+amount,...(defiant && {defiant}),...(diagnosis && !this.quietFor() ? {skill:'庸医',healer:p.id} : {})},amount);
      if (suit==='♣' && (rescued || amount>0) && target.alive && target.hand.length && !this.winner) {
        const cost = yield* this.choose(target,'庸医','♣ 判定，请弃置一张手牌。',target.hand,cheap(this,target,target.hand));
        yield* this.drop(target,[cost],{message:target.name+' 因庸医弃置一张手牌',skill:'庸医'});
      }
    }

    spearSuit(p,first,second) {
      return black(this.suit(p,first)) && black(this.suit(p,second)) ? first.suit : null;
    }
    pairCards(p,mode) {
      const cards=mode==='丈八蛇矛' ? p.hand.concat(p.cargo) : p.hand;
      return cards.filter(c=>!this.blockedHand(p,c));
    }
    // A target is supplied only when predicting whether the combination gets past its armor.
    spearPartners(p,first,q,mode) {
      return this.pairCards(p,mode).filter(c=>c!==first &&
        (!q || !this.slashBlocker(p,q,p.skills.includes('火拳') ? '炎攻' : '攻',this.spearSuit(p,first,c),true)));
    }
    *pairedSlash(p,first,targets,mode,context) {
      const name=this.playName(p,first,mode);
      const partners=this.spearPartners(p,first,null,mode).filter(c=>
        targets.length<=1 || targets.length<=this.slashTargetLimit(p,name,[first,c]));
      const preferred=targets.length ? this.spearPartners(p,first,targets[0],mode).filter(c=>partners.includes(c)) : partners;
      const second=yield* this.choose(p,mode,'再选一张牌合为普通【杀】。',partners,cheap(this,p,preferred.length ? preferred : partners));
      if (!second) return null;
      const materials=[first,second], suit=this.spearSuit(p,first,second);
      if (context?.resolveSlash) {
        context.mode=mode;
        context.fromHand=false;
        context.slashName=name;
        context.slashSuit=suit;
        context.slashLimit=this.slashTargetLimit(p,name,materials);
        context.targets=yield* this.extraSlashTargets(p,targets[0],name,context);
      }
      if (mode==='垂击') p.hammerUsed=true;
      yield* this.drop(p,materials,{asUse:true});
      yield this.event(`${p.name} 用两张牌发动${mode==='丈八蛇矛'?this.equipmentName(p,mode):'【'+mode+'】'}`,p,null,
        context?.forced && p.alive && !this.winner ? attackCue(p,context.targets || targets,name,context,mode) : null);
      return {name:'攻',suit};
    }

    *escort(target) {
      for (const guard of this.order(target)) {
        if (target.resting || guard===target) continue;
        if (guard.skills.includes('狂死')) {
          const pool=this.transferable(guard);
          const best=pool.slice().sort(byTransfer(this,guard,target))[0];
          const help=best && threat(this,guard,target)<0 && !(target.skills.includes('八岐') && target.hp*2>13) &&
            transferCost(this,guard,target,best)<=(target.hp===1 ? 9 : 5);
          const gift=yield* this.choose(guard,'狂死','交给'+target.name+'一张手牌或装备区的牌，视为其使用一张【闪】。',
            pool,help ? best : null,true);
          if (!gift) continue;
          yield* this.giveCard(guard,target,gift,'狂死');
          if (!target.alive || this.winner) return false;
          this.signal(guard,target,true);
          this.takeLifeReturn(target);
          yield this.event(target.name+' 因【狂死】视为使用「闪」',target,null,{kind:'dodge',skill:'狂死',guard:guard.id});
          return !(yield* this.yamataFails(target));
        }
        if (!guard.skills.includes('护航')) continue;
        if (!target.gear.some(c => isShip(c) && !this.isHidden(c,guard))) continue;
        const dodge = yield* this.reply(guard,'闪',`护航 · 可替${target.name}使用【闪】`,target,{escort:true,useDodge:true});
        if (!dodge) continue;
        // 使用【闪】可能触发【烹刑】。已生效的【闪】保留，阵亡者不再摸牌。
        if (!guard.alive || this.winner) return dodge;
        this.signal(guard,target,true);
        if (yield* this.confirm(guard,'护航','是否摸 2 张牌，然后将 1 张手牌放回牌堆顶？')) {
          yield* this.drawCards(guard,2);
          if (!guard.alive || this.winner) return dodge;
          const card = yield* this.choose(guard,'护航','选择 1 张手牌暗置于牌堆顶。',guard.hand,cheap(this,guard,guard.hand));
          if (card) {
            this.pile.push(remove(guard.hand,card));
            yield this.event(guard.name+' 将一张手牌放回牌堆顶',guard,null,{...moveCue(guard,null),toPile:true});
          }
        }
        return dodge;
      }
      return false;
    }
    *discardForSkill(p,skill,n,optional=false) {
      const pool=[...p.hand,...p.gear];
      if (!p.alive || this.winner || !pool.length) return;
      const chosen=!optional && pool.length<=n ? pool : yield* this.chooseMany(p,skill,
        (optional ? '你可以' : '')+'弃置 '+n+' 张牌，可选手牌或装备牌。',pool,n,
        optional ? null : pool.slice().sort(byCost(this,p)).slice(0,n),optional);
      if (!chosen.length) return;
      yield* this.drop(p,chosen,{message:p.name+' 因【'+skill+'】弃置 '+chosen.length+' 张牌',
        skill:skill==='花魁' || skill==='伪装' ? skill : null});
    }

    *cardTraits(p,card,fromHand) {
      if (fromHand && !p.oiranUsed && p.skills.includes('花魁') && this.suit(p,card)==='♣') {
        p.oiranUsed=true;
        yield* this.drawCards(p,1,'花魁');
        yield* this.discardForSkill(p,'花魁',1,true);
      }
      if (fromHand && p.skills.includes('魂汲') && ['♥','♦'].includes(this.suit(p,card))) {
        p.soulMarks++;
        yield this.event(p.name+' 因【魂汲】获得一枚“魄”',p,null,{kind:'status',label:'魄 +1',skill:'魂汲'});
      }
      if (!p.skills.includes('出窍')) return;
      const suit=this.suit(p,card);
      const delta=black(suit) ? 1 : fromHand && (suit==='♥' || suit==='♦') ? -1 : 0;
      if (delta) {
        p.astral+=delta;
        const label='出窍 '+(delta>0?'+1':'−1');
        yield this.event(p.name+' 的“出窍”标记变为 '+p.astral,p,null,{kind:'status',label,skill:'出窍',delta});
      }
    }
    *reply(p, need, reason, other, context = {}) {
      if (this.quietFor(p)) reason = reason.replace(/「[^」]+」/g,'暗牌');
      const use=replyIsUse(need,context);
      if (need === '闪' && !context.escort && !context.ignore) {
        const diagrams=p.gear.filter(c=>c.name==='八卦阵');
        for (const [i,diagram] of diagrams.entries()) {
          if (!p.alive || this.winner) return false;
          const prompt=diagrams.length>1 ? '是否发动第 '+(i+1)+' 张八卦阵判定？' : '是否先尝试判定？';
          const recommend=!(use && p.skills.includes('八岐') && p.hp*2>13);
          if (!(yield* this.confirm(p,'八卦阵',reason+'。'+prompt,recommend,context.coexistHit ? {coexistHit:true,other,slashPower:context.slashPower} : null))) continue;
          const label=this.isHidden(diagram) ? '暗置装备' : '八卦阵';
          if (yield* this.judge(p,label,red)) {
            if (use) this.takeLifeReturn(p);
            yield this.event(p.name+' 借'+label+'视为'+(use?'使用':'打出')+'「闪」',p,null,{kind:'dodge'});
            return !use || !(yield* this.yamataFails(p));
          }
        }
      }
      if (!p.alive || this.winner) return false;
      if (need === '闪' && use && !context.escort) {
        const dodge = yield* this.escort(p);
        if (dodge || !p.alive || this.winner) return dodge;
      }
      const options = playable(p).filter(c => {
        if (context.flurry) return this.canFlurry(p,other,c);
        if (need==='药') return this.canRescue(p,c,other);
        if (need==='酒' && (this.bartendReply(p,c,need,other) || p.gold.includes(c))) return true;
        if (this.blockedHand(p,c)) return false;
        if (this.asDodge(p,c)) return need === '闪';
        const cage=this.cageName(p,c);
        if (cage==='连营') return false;
        if (cage==='攻' || this.combatPeach(p,c)) return need==='攻' || need==='闪';
        if (need === '攻') return attack(c);
        return c.name === need;
      });
      options.push(...this.writingCards(p,need,other),...this.timeCards(p,need,other)
        .sort((a,b)=>byCost(this,p)(a.timeCost,b.timeCost)));
      if (options.length) {
        if (context.escort) {
          const help=threat(this,p,other)<0 && !(p.skills.includes('八岐') && p.hp*2>13) &&
            (!p.cooking.length || options.some(c=>cookingRisk(this,p,c)<p.hp+p.armor));
          if (!(yield* this.confirm(p,'护航',reason+'。',help))) return false;
        }
        const choice = yield { type:'reply', p, options, need, reason, other, ...context };
        if (context.canSkipCounters && choice==='skipCounters') return choice;
        if (options.includes(choice)) {
          this.concealed.delete(choice);
          // A marked responder shares the active player's audience, even for counterspells.
          if (this.quietPlay && this.hasSilence(p)) this.conceal(choice);
          const fromHand=this.fromHand(p,choice);
          const bartend=this.bartendReply(p,choice,need,other);
          const goldWine=this.goldWineReply(p,choice,need,other);
          if (bartend || goldWine) context.asWine=true;
          if (context.rescue) {
            context.fromHand=fromHand;
          }
          // A rescue card stays in resolution and cannot be reshuffled into its own judgment.
          // A card used in response can itself be unanswerable. Merely playing a
          // Slash for Duel or Savage Assault does not count as using a card.
          // Capture the effective name before spending the card, including forced attacks.
          const played=need==='闪' ? '闪' : goldWine || bartend ? '酒' : this.playName(p,choice);
          const edge=played==='刺攻' && swordHands.has(choice);
          const cage=this.cageName(p,choice);
          if (context.forced) {
            context.slashName=played;
            context.fromHand=fromHand;
          }
          if (context.resolveSlash) {
            if (!choice.writing) context.material=this.physical(choice);
            context.slashLimit=this.slashTargetLimit(p,played,[context.material]);
            context.slashSuit=this.suit(p,choice);
            context.targets=yield* this.extraSlashTargets(p,other,played,context);
          }
          if (choice.writing) {
            if (!(yield* this.writeCard(p,choice))) return false;
          } else this.spendCard(p,choice,use && played);
          if (use && p.lifeReturn) {
            context.lifeReturn=this.takeLifeReturn(p);
            context.unanswerable=true;
          }
          // A response to 单挑 or 伏兵 consumes an attack without targeting a seat.
          const cue = context.forced ? attackCue(p,context.targets || [other],played,context)
            : need === '闪' ? { kind:'dodge' } : useCue(p,need === '攻' ? [] : [other]);
          if (edge && context.forced) cue.sharpBlade=true;
          if (need==='攻' && played==='炎攻' && p.skills.includes('火拳'))
            cue.fireFist=context.forced && this.nativeFire(p,context.material) ? 'strong' : 'normal';
          if (bartend && this.wineSkill(p)==='酒保') cue.skill='酒保';
          if (cage==='攻') cue.cage=need;
          const label = need==='攻' && played==='炎攻' && choice.name!=='炎攻' ? cardName(choice.name)+'（火拳，视为火杀）' :
            goldWine ? cardName(choice.name)+'（存金，视为酒）' :
            bartend ? cardName(choice.name)+'（'+this.wineSkill(p)+'，视为酒）' :
            cage==='攻' ? '铁索连环（羽槛，视为'+cardName(need)+'）' :
            need==='攻' && this.combatPeach(p,choice) ? '桃（视为杀）' :
            need === '闪' && choice.name !== '闪' ? cardName(choice.name)+'（视为闪）' :
            need === '药' && choice.name === '酒' && this.wineAsPeach(p)
            ? '酒（视为桃）' : cardName(choice.name);
          const action = context.escort ? '发动护航，替'+other.name+'使用' : use ? '使用' : '打出';
          const pending = use && !choice.writing && p===this.active && this.matchesBuddha(p,choice);
          yield this.event(`${p.name} ${choice.timeCost?'以【时间】':choice.writing?'以【文书】':''}${action}「${label}」`,p,choice,cue);
          // Forced attacks are judged in attackTargets. A mere response is not a use.
          if (use && !context.resolveSlash && (yield* this.yamataFails(p))) {
            if (context.rescue) {
              context.cancelledTargets=true;
              return choice;
            }
            if (!choice.writing) yield* this.moveToDiscard([this.physical(choice)],p);
            if (fromHand) yield* this.rampage(p,choice.timeCost || choice);
            return false;
          }
          yield* this.cardTraits(p,choice,fromHand);
          if (!context.rescue && !context.resolveSlash && !pending && !choice.writing) yield* this.moveToDiscard([this.physical(choice)],p);
          if (use && !choice.writing) yield* this.triggerCooking(p,choice);
          if ((bartend || choice.timeCost) && (choice.timeCost || choice).name==='毒' && !this.concealed.has(choice)) yield* this.poison(p,1);
          if (pending) {
            context.unanswerable = (yield* this.applyBuddha(p,choice)) || context.unanswerable;
            if (!context.rescue && !context.resolveSlash) yield* this.moveToDiscard([this.physical(choice)],p);
          }
          if (fromHand) {
            yield* this.offerFreedom(p);
            if (!context.rescue && !context.resolveSlash) yield* this.rampage(p,choice.timeCost || choice);
          }
          return choice;
        }
      }
      if (need==='攻') {
        // 垂击 and 铁拳 require using a Slash, not merely responding with one.
        const modes=[];
        if (context.forced && p.skills.includes('铁拳')) modes.push('铁拳');
        if (context.forced && p.skills.includes('垂击') && !p.hammerUsed) modes.push('垂击');
        if (has(p,'丈八蛇矛')) modes.push('丈八蛇矛');
        for (const mode of modes) {
          const usable=this.pairCards(p,mode);
          if (usable.length<2) continue;
          const save=p.skills.includes('八岐') && ((p.hp>=7 && context.forced) || orochiTakeHit(p,other,need,context));
          const preferred=context.forced ? usable.filter(c=>this.spearPartners(p,c,other,mode).length) : usable;
          const suggested=save || (context.borrowed && threat(this,p,other)<0) ? null : cheap(this,p,preferred) || null;
          const first=yield* this.choose(p,mode,reason+'。可选两张牌代替杀，先选第一张。',usable,suggested,true);
          if (!first) continue;
          const virtual=yield* this.pairedSlash(p,first,context.forced ? [other] : [],mode,context);
          if (virtual && p.alive && !this.winner) {
            if (context.forced && p.lifeReturn) {
              context.lifeReturn=this.takeLifeReturn(p);
              context.unanswerable=true;
            }
            if (context.forced && !context.resolveSlash && (yield* this.yamataFails(p))) return false;
            yield* this.cardTraits(p,virtual,false);
          }
          return p.alive && !this.winner ? virtual : false;
        }
      }
      return false;
    }

    *cancel(name, target, delay, actor=this.active, skipped=null) {
      const hidden = viewer => this.isHidden(delay,viewer) || this.quietFor(viewer);
      const label = viewer => hidden(viewer) ? '暗牌' : '「'+cardName(name)+'」';
      // 全桌共用的敌友判断只采纳公开且利害明确的锦囊。拆牌可能替人解乐，五谷也可能只剩毒。
      const beneficial = beneficialTricks.has(name);
      const publicIntent = !this.quietPlay && !this.concealed.has(delay) &&
        (beneficial || damageTricks.has(name) || name==='围城' || name==='断粮');
      let cancelled = false;
      // Two 再生 owners can pass the same counter back and forth in one chain.
      const counters=new Map();
      let answered;
      do {
        answered = false;
        for (const p of this.order(this.active)) {
          const self = p===target;
          if (!self && skipped?.has(p)) continue;
          const question = `${cancelled ? '恢复' : '抵消'}${label(p)}对${self ? '你' : target.name}的效果？`;
          const context = {trick:hidden(p) ? null : name, cancelled, actor, canSkipCounters:!!skipped && !self,
            previousCounters:counters.get(p)};
          const answer = yield* this.reply(p,'驳令',question,target,context);
          if (answer==='skipCounters') {
            skipped.add(p);
            continue;
          }
          if (answer) {
            if (!answer.writing) {
              if (!counters.has(p)) counters.set(p,new Set());
              counters.get(p).add(answer.timeCost || answer);
            }
            cancelled = !cancelled;
            // 每张无懈分别表态。恢复有益效果或阻止有害效果，都是在帮原目标。
            if (publicIntent && !this.concealed.has(answer)) this.signal(p,target,beneficial!==cancelled);
            answered = !context.unanswerable;
            break;
          }
        }
      } while (answered);
      if (cancelled) yield this.event(`${label()}对${target.name}无效`,target,null,{kind:'status',label:'无效'});
      return cancelled;
    }

    get activeDeclaration() {
      const claim = this.declaration;
      return claim?.owner.alive && claim.owner.skills.includes('大话') ? claim : null;
    }

    *declare(owner) {
      const seats = this.order(owner);
      const target = yield* this.chooseSkillTarget(owner,'大话','选择一名角色，预测谁会第一个阵亡。',seats);
      const believers = new Set(), doubters = new Set();
      this.declaration = {owner,target,believers,doubters};
      const statement = `${owner.name}声明${target===owner ? '自己' : target.name}将第一个阵亡。`;
      yield this.event(statement,target,null,{kind:'status',label:'大话',source:owner.id});
      for (const voter of seats.slice(1)) {
        const reason = statement+'相信可获得分牌，与声明目标的距离互相视为1。声明者每次分牌结束后获得1点护甲，无人相信时也能获得。猜中时声明者增加1点体力上限并获得【故友】。猜错时相信者失去1点体力，怀疑者视为对声明者使用一张无距离限制的普通【杀】并摸一张牌。首名角色阵亡并结算后，声明者失去【大话】。';
        const chance = voter===target ? 0 : threat(this,voter,owner)<0 ? 0.9 : owner===this.lord ? 0.35 : 0.65;
        const vote = yield* this.choose(voter,'大话',reason,['相信','怀疑'],this.random()<chance?'相信':'怀疑');
        (vote==='相信' ? believers : doubters).add(voter);
        this.record(voter.name+' 选择了'+vote+'。');
      }
      yield this.event(`大话 · ${believers.size} 人相信，${doubters.size} 人怀疑`,owner);
    }

    *distributeClaim(p) {
      const claim = this.activeDeclaration;
      if (p!==claim?.owner) return;
      const {owner,believers} = claim;
      const recipients = this.skillRecipients(owner,this.order(owner)).filter(t=>believers.has(t));
      const count = recipients.length+1;
      const exempt=yield* this.reflected(p,'大话',recipients);
      yield this.event(`大话 · ${recipients.length} 人相信，${owner.name}摸 ${count} 张牌`,owner,null,{kind:'status',label:'大话'});
      yield* this.drawCards(owner,count);
      const effective=recipients.filter(t=>!exempt.includes(t));
      for (const [index,t] of effective.entries()) {
        if (!owner.alive || !owner.hand.length || this.winner) break;
        if (!t.alive) continue;
        const reason = `交给${t.name}一张手牌（${index+1}/${effective.length}）。`;
        const best=owner.hand.slice().sort(byTransfer(this,owner,t))[0];
        const pick = yield* this.choose(owner,'大话',reason,owner.hand.slice(),best);
        t.hand.push(remove(owner.hand,pick));
        yield this.event(`大话 · ${owner.name}交给${t.name}一张手牌`,t,null,{...moveCue(owner,t),skill:'大话'});
        yield* this.afterHandGain(t,[pick]);
        yield* this.goldenLand(owner,t);
      }
      if (owner.alive && !this.winner) {
        owner.armor++;
        yield this.event(owner.name+' 因【大话】获得 1 点护甲',owner,null,{kind:'status',label:'护甲 +1',skill:'大话'});
      }
    }

    *checkClaim(dead) {
      const claim = this.declaration;
      if (!claim || dead.deathOrder!==1 || claim.resolution || !claim.owner.skills.includes('欺君') ||
          (!claim.owner.alive && claim.owner!==dead)) return;
      const {owner,target,doubters,believers} = claim;
      // Lock the result before any attack or HP loss can cause another death.
      const correct = target===dead;
      claim.resolution = {dead,correct};
      if (correct) {
        if (owner.alive) {
          owner.max++;
          this.gainSkill(owner,'故友');
        }
        const reward = owner.alive ? '，'+owner.name+'增加1点体力上限并获得【故友】' : '';
        yield this.event(`欺君 · ${dead.name}第一个阵亡，声明应验${reward}`,owner,null,{kind:'status',label:'欺君',correct});
      } else {
        yield this.event(`欺君 · 预言${target.name}第一个阵亡，实际第一个阵亡的是${dead.name}，声明落空`,owner,null,{kind:'status',label:'欺君',correct});
        const affected=this.skillRecipients(owner,this.order(this.active)).filter(t=>believers.has(t) || doubters.has(t));
        const original=affected[0];
        const exempt=yield* this.reflected(owner,'欺君',affected,t=>doubters.has(t));
        const vote=t=>affected.length===1 ? original : t;
        const seats=affected.filter(t=>!exempt.includes(t));
        for (const t of seats) {
          if (this.winner) break;
          if (!t.alive || !doubters.has(vote(t))) continue;
          if (this.canTarget(t,owner)) {
            yield this.event(`欺君 · ${t.name}对${owner.name}使用「杀」`,owner,null,attackCue(t,[owner],'攻'));
            yield* this.attackTargets(t,[owner],'攻',this.attackPower(t),{name:'攻'});
          }
          if (t.alive && !this.winner) yield* this.drawCards(t,1);
        }
        for (const t of seats) {
          if (this.winner) break;
          if (believers.has(vote(t)) && t.alive) yield* this.loseHp(t,1,'欺君');
        }
      }
      // Keep the general template intact for subsequent matches.
      yield* this.replaceSkills(owner,['大话']);
      if (!this.winner) yield this.event(owner.name+' 失去【大话】',owner);
    }

    *goldenLand(p,t) {
      if (p!==this.lord || p===t || !p.alive || this.winner || !p.skills.includes('金乡') ||
          !t.tags.some(tag=>tag==='空岛' || tag==='咚塔塔一族')) return;
      yield this.event(p.name+' 发动金乡',p,null,{kind:'status',label:'金乡'});
      yield* this.drawCards(p,1);
    }

    // Add a recipient to this use, never a second use. Keep the first target's
    // range and legality checks, except for the self-only targeting restriction.
    *slaughter(p,name,first,options,fromHand=false,rescue=false) {
      if (!p.skills.includes('屠戮') || !first || !p.alive || this.winner) return null;
      const selfCard=['药','酒','整军','易装','生命归还','落雷'].includes(name);
      const helpful=['药','酒','整军','易装','生命归还','解毒'].includes(name);
      const pool=(options || this.living).filter(t=>{
        if (t===first || !this.canTarget(p,t,name,fromHand)) return false;
        if (name==='药' || (rescue && name==='酒')) return t.hp<t.max;
        if (name==='落雷') return !t.delays.some(c=>c.name===name);
        if (selfCard) return true;
        if (cards[name].attack && !options)
          return t!==p && (this.inAttackRange(p,t) || this.unlimitedReach(p,t));
        return true;
      });
      if (!pool.length) return null;
      const score=t=>name==='连营' ? (t.linked ? -1 : 1)*threat(this,p,t) :
        (helpful ? -1 : 1)*threat(this,p,t)-t.hp*.2;
      const best=pool.slice().sort((a,b)=>score(b)-score(a))[0];
      const extra=yield* this.choose(p,'屠戮',cardRef(name)+'已指定'+first.name+'，请选择第二个目标。',pool,best);
      yield this.event(p.name+' 发动【屠戮】，追加目标'+extra.name,extra,null,
        {kind:'status',label:'屠戮',sender:p.id,...(!this.quietFor() && {first:first.id})});
      return extra;
    }

    *coexist(p,name,targets,fromHand=false) {
      if (!p.skills.includes('共处') || !targets.includes(p) || cards[name].kind==='装备') return null;
      // 共处按种族排除混血角色。“鱼人岛”是地域标签。
      const options = this.living.filter(t=>!targets.includes(t) &&
        !t.tags.includes('人鱼') && !t.tags.includes('鱼人') &&
        this.canTarget(p,t,name,fromHand) && (name!=='火计' || t.hand.length>0) &&
        (cards[name].kind!=='延时' || !t.delays.some(c=>c.name===name)));
      if (!options.length) return null;
      const helpful = t=>cards[name].kind!=='延时' && name!=='火计' && (name!=='连营' || t.linked);
      const best = options.filter(t=>helpful(t)===(threat(this,p,t)<0) &&
        (!['药','休整','解毒'].includes(name) || t.hp<t.max)).sort((a,b)=>a.hp-b.hp)[0];
      const reason = `为${cardRef(name)}增加一名不含“人鱼”或“鱼人”标签的目标。${p.skills.includes('遇害')?'触发【遇害】，该角色会先对你使用普通【杀】。':''}`;
      const extra = yield* this.choose(p,'共处',reason,options,p.hp>1 ? best || null : null,true,null,{coexistCard:name});
      if (!extra) return null;
      yield this.event(`${p.name} 发动共处，增加目标${extra.name}`,extra,null,{kind:'status',label:'共处',sender:p.id});
      if (p.skills.includes('遇害') && this.canTarget(extra,p)) {
        // Resolve the virtual attack before the original card takes effect.
        yield this.event(`遇害 · ${extra.name} 对${p.name}使用「杀」`,p,null,{...attackCue(extra,[p],'攻'),skill:'遇害'});
        yield* this.attackTargets(extra,[p],'攻',this.attackPower(extra),{name:'攻',coexistTarget:p});
      }
      return extra;
    }

    *offerReform(p,source,amount) {
      if (!source?.alive || source.resting || !p.skills.includes('感化') || p.reformUsed || amount<=0) return false;
      const reason = `${source.name}将对你造成 ${amount} 点伤害。【感化】每回合限一次。发动后，由其选择取消伤害并回血或摸牌，或付出代价继续造成伤害。`;
      if (!(yield* this.confirm(p,'感化',reason))) return false;
      p.reformUsed = true;

      const [heal,draw,lose,discard] = skillOptions.感化;
      const options = skillOptions.感化.filter(option=>option!==discard || source.hand.length>=2);
      const costs = source.hand.slice().sort(byCost(this,source)).slice(0,2);
      const press = threat(this,source,p)>0 && (amount>=p.hp || amount>1);
      const best = press && costs.length===2 && costs.every(c=>value(this,source,c)<4) ? discard :
        press && source.hp>1 ? lose : source.hp<source.max && source.hp<=2 ? heal : draw;
      const pick = yield* this.choose(source,'感化',
        `${p.name}发动【感化】。前两项由你回复体力或摸牌。选择其他项后，仍对其造成 ${amount} 点伤害。`,options,best);
      if (pick===heal || pick===draw) {
        yield this.event(`${source.name} 选择「${pick}」`,p,null,{kind:'status',label:'感化',beneficiary:source.id,choice:pick===heal?'heal':'draw'});
        if (pick===heal) yield* this.heal(source,source,source.name+' 因感化回复 1 点体力');
        else yield* this.drawCards(source,2);
        return true;
      }
      if (pick===lose) yield* this.loseHp(source,1,'感化');
      else {
        const chosen = yield* this.chooseMany(source,'感化','弃置两张手牌，然后继续结算伤害。',source.hand.slice(),2,costs);
        yield* this.drop(source,chosen,{message:source.name+' 因感化弃置两张手牌',skill:'感化'});
      }
      return false;
    }

    *indignantSlash(p,target,indignantWin=false) {
      if (!p.alive || !target.alive || this.winner) return;
      if (!this.canTarget(p,target,'炎攻') || (!indignantWin && !this.inAttackRange(p,target) && !this.unlimitedReach(p,target))) {
        yield this.event(p.name+' 因【义愤】无法对'+target.name+'使用火【杀】',p);
        return;
      }
      if (this.active===p && this.phase==='出牌' && !this.roomTarget(p,target)) this.attacks++;
      const cue=attackCue(p,[target],'炎攻');
      if (indignantWin && cue.fireFist) cue.fireFist='strong';
      yield this.event(p.name+' 因【义愤】对'+target.name+'使用「火杀」',target,null,cue);
      yield* this.attackTargets(p,[target],'炎攻',this.attackPower(p),{name:'炎攻'},false,[],{indignantWin});
    }

    *indignation(source,victim) {
      if (!source?.alive || source===victim || source.resting || !source.hand.length) return;
      for (const ace of this.living) {
        if (this.winner || !victim.alive || !source.alive || !source.hand.length) break;
        if (ace.alive && ace!==source && ace.skills.includes('义愤') && ace.hand.length)
          yield* this.indignantDuel(ace,source,victim);
      }
    }
    *indignantDuel(ace,source,victim) {
      const who=ace===victim ? '你' : victim.name;
      const reachable=this.canTarget(ace,source,'炎攻');
      const best=duelCard(this,ace);
      const risk=ace.delays.some(c=>c.name==='围城') || ace.hp<=1;
      const worth=reachable && threat(this,ace,source)>0 && point(best)>=(risk?10:8) &&
        (best.name!=='毒' || this.quietPlay);
      const reason=source.name+'将对'+who+'造成伤害。是否与'+source.name+'拼点？'+
        (reachable ? '' : '当前无法对其使用火【杀】。');
      if (!(yield* this.confirm(ace,'义愤',reason,worth))) return;
      const won=yield* this.compare(ace,source,'义愤');
      if (this.winner || !source.alive) return;
      if (won) return yield* this.indignantSlash(ace,source,true);
      yield* this.drawCards(source,1,'义愤');
      if (!source.alive || !ace.alive || this.winner) return;
      if (ace.delays.some(c=>c.name==='围城')) return yield* this.indignantSlash(source,ace);
      // This is a direct placement, not a use. Keep its material and printed suit/rank.
      const pool=this.transferable(source);
      if (!pool.length || ace.resting || ace.skills.includes('念力')) return;
      const cost=c=>source.gear.includes(c) ? loss(this,source,source,c) : value(this,source,c);
      const bestCost=pool.slice().sort((a,b)=>cost(a)-cost(b))[0];
      const suggested=threat(this,source,ace)>0 && cost(bestCost)<6 ? bestCost : null;
      const choice=yield* this.choose(source,'义愤','可将一张手牌或装备牌置于'+ace.name+'的判定区，视为【乐不思蜀】。',pool,suggested,true);
      if (!choice) return;
      const equipped=source.gear.includes(choice);
      const poison=this.handPoison(source,choice) && !this.quietPlay && !this.hasSilence(source);
      remove(equipped ? source.gear : source.hand,choice);
      const card=this.indulgence(this.physical(choice),'义愤');
      if (this.quietPlay || this.hasSilence(source)) this.conceal(card);
      ace.delays.push(card);
      yield this.event(source.name+' 因【义愤】将一张牌作为【乐不思蜀】置于'+ace.name+'的判定区',ace,card,moveCue(source,ace));
      if (equipped) yield* this.lostGear(source,choice);
      else yield* this.offerFreedom(source);
      if (poison) yield* this.poison(source,1);
    }

    *offerAppeal(ace,source,name) {
      if (!ace?.alive || !ace.skills.includes('求援') || ace.appealUsed || ace===source || this.winner) return null;
      const delay=ace.delays.find(c=>c.name==='围城');
      if (!delay) return null;
      const options=this.skillRecipients(ace).filter(t=>t!==ace && t!==source);
      if (!options.length) return null;
      const hidden=this.quietFor(ace);
      const label=hidden ? '暗牌' : cardRef(name);
      const empty=!ace.hand.length;
      const reason=source.name+'对你使用了'+label+'。'+(empty
        ? '将牌的效果转移给另一名角色，然后摸一张牌。'
        : '交出全部 '+ace.hand.length+' 张手牌，将牌的效果转移给收牌者，然后摸一张牌。');
      const canAnswer=!hidden && (cards[name].attack || cards[name].replyWith==='闪') && ace.hand.some(c=>c.name==='闪');
      const allies=options.filter(t=>threat(this,ace,t)<0);
      const best=(!empty && allies.sort((a,b)=>b.hp-a.hp)[0]) ||
        options.slice().sort((a,b)=>threat(this,ace,b)-threat(this,ace,a))[0];
      const worth=ace.hp<=1 || (empty ? threat(this,ace,best)>=0 : ace.hand.length===1 || (allies.length && (canAnswer || best.hp>2)));
      const target=yield* this.chooseSkillTarget(ace,'求援',reason,options,worth ? best : null,true);
      if (!target) return null;
      // Give the entire hand as one event. A nested gain can itself lead to another attack.
      ace.appealUsed=true;
      if (empty) {
        yield this.event(ace.name+' 发动【求援】，将牌的效果转移给'+target.name,target,null,
          {kind:'status',label:'求援',skill:'求援',from:ace.id,to:target.id});
      } else {
        const hand=emptyHand(ace);
        target.hand.push(...hand);
        yield this.event(ace.name+' 发动【求援】，将 '+hand.length+' 张手牌交给'+target.name+'，并将牌的效果转移给该角色',target,null,
          {...moveCue(ace,target,hand.length),skill:'求援'});
        yield* this.afterHandGain(target,hand);
      }
      if (ace.alive && !this.winner) yield* this.drawCards(ace,1,'求援');
      return {ace,source,delay,target};
    }

    *finishAppeal({ace,source,delay},dealt) {
      if (this.winner || !ace.alive || !ace.delays.includes(delay)) return;
      if (!dealt) {
        yield* this.drop(ace,[delay],{message:'【求援】转移的牌未造成伤害，'+ace.name+'弃置【乐不思蜀】'});
        return;
      }
      const canMove=()=>source.alive && !source.resting && !this.bindingBlocks(source,'围城') &&
        !source.delays.some(c=>c.name==='围城');
      if (!canMove()) return;
      const prompt='此牌造成了伤害，是否失去 1 点体力，将【乐不思蜀】移至'+source.name+'的判定区？';
      if (!(yield* this.confirm(ace,'求援',prompt,ace.hp>1 && threat(this,ace,source)>0))) return;
      yield* this.loseHp(ace,1,'求援');
      if (this.winner || !ace.alive || !ace.delays.includes(delay) || !canMove()) return;
      source.delays.push(remove(ace.delays,delay));
      yield this.event(ace.name+' 因【求援】将【乐不思蜀】移至'+source.name+'的判定区',source,delay,moveCue(ace,source));
    }

    *offerShelter(p,source,name,amount) {
      if (!name || p===this.active || !p.skills.includes('藏子') || amount<=0) return false;
      const label = this.quietFor(p) ? '暗牌' : cardRef(name);
      const canDiscard = !source.resting && area(source).length>0;
      const reason = `${source.name}的${label}将对你造成 ${amount} 点伤害。是否防止伤害${canDiscard ? '、弃置其区域内的一张牌' : ''}并获得 ${amount} 枚「时」？当前有 ${p.timeMarks} 枚。`;
      const canHinder=canDiscard && removals(this,p,source,[...source.gear,...source.delays],source.hand.length)[0]?.score>0;
      const recommend = amount>=p.hp || (p.timeMarks+amount<p.hp && (amount>1 || canHinder));
      if (!(yield* this.confirm(p,'藏子',reason,recommend))) return false;
      yield this.event(p.name+' 发动藏子，防止了 '+amount+' 点伤害',p,null,{kind:'status',label:'藏子'});
      if (canDiscard) yield* this.take(p,source,'藏子');
      p.timeMarks+=amount;
      yield this.event(p.name+' 获得 '+amount+' 枚「时」，现有 '+p.timeMarks+' 枚',p,null,{kind:'status',label:'时 +'+amount});
      return true;
    }

    *settleTime(p) {
      const count = p.timeMarks;
      if (!count) return;
      yield* this.loseHp(p,count,'藏子');
      if (!p.alive || this.winner) return;
      p.timeMarks = 0;
      yield this.event(p.name+' 移去所有「时」标记',p,null,{kind:'status',label:'时清零'});
    }

    *entrust(p) {
      const options=this.skillRecipients(p);
      const score=t=>threat(this,p,t)+t.hp*.5+t.hand.length-t.max;
      const ally=options.filter(t=>threat(this,p,t)<0).sort((a,b)=>score(a)-score(b))[0];
      const t=yield* this.chooseSkillTarget(p,'托志','可令一名角色先复原角色牌，再进入休整。其下回合开始前增加 1 点体力上限，回复 1 点体力并摸牌至体力上限。',options,ally || null,true);
      if (!t || !(yield* this.enterRest(t))) return;
      t.entrusted=true;
      yield this.event(p.name+' 发动【托志】，'+t.name+' 进入休整',t,null,{kind:'status',label:'休整'});
    }

    *bequeath(p,hand) {
      const candidates = this.skillRecipients(p);
      const score = t => threat(this,p,t) - Number(t.hp<t.max);
      const best = candidates.slice().sort((a,b)=>score(a)-score(b))[0];
      const recipient = yield* this.chooseSkillTarget(p,'藏子',`令一名角色回复 1 点体力并获得你留下的 ${hand.length} 张手牌。`,candidates,best);
      if (!recipient) return;
      yield* this.heal(recipient,p,recipient.name+' 因藏子回复 1 点体力');
      const left=hand.filter(c=>this.discard.includes(c));
      if (left.length) {
        for (const c of left) recipient.hand.push(remove(this.discard,c));
        yield this.event(`${recipient.name} 获得${p.name}留下的 ${left.length} 张手牌`,recipient,null,moveCue(p,recipient,left.length));
        yield* this.afterHandGain(recipient,left);
      }
    }

    get brotherGuard() { return this.brotherGuards.values().next().value || null; }
    *offerBrotherAid() {
      for (const p of this.brotherGuards) yield* this.brotherAid(p);
    }
    *brotherAid(p) {
      if (!p?.alive || !p.skills.includes('援兄') || this.hurtThisTurn.has(p) || this.winner) return;
      const count=Math.floor(p.hand.length/2);
      if (!count) return;
      const options=this.skillRecipients(p).filter(t=>t!==p);
      const lowest=Math.min(...this.living.map(t=>t.hp));
      const benefit=t=>Number(t.hp===lowest && t.hp<t.max)*5+Number(t===this.lord)*2-t.hp-t.hand.length/2;
      const ally=options.filter(t=>threat(this,p,t)<0).sort((a,b)=>benefit(b)-benefit(a))[0];
      const reason='本回合未受到伤害，可选择一名其他角色，交给其 '+count+' 张手牌。';
      const saveHand=ally===this.lord && ally.hp+ally.armor>=2 && limitCaptainSupport(this,p);
      const t=yield* this.chooseSkillTarget(p,'援兄',reason,options,saveHand ? null : ally || null,true);
      if (!t) return;
      const pool=p.hand.slice();
      const suggested=pool.slice().sort(byTransfer(this,p,t)).slice(0,count);
      const give=yield* this.chooseMany(p,'援兄','选择 '+count+' 张手牌交给'+t.name+'。',pool,count,suggested,true);
      if (!give.length) return;
      this.signal(p,t,true);
      for (const c of give) t.hand.push(remove(p.hand,c));
      yield this.event(p.name+' 发动【援兄】，交给'+t.name+' '+count+' 张手牌',t,null,moveCue(p,t,count));
      yield* this.afterHandGain(t,give);
      if (this.winner) return;
      if (t.alive && this.living.every(q=>q.hp>=t.hp)) {
        yield* this.heal(t,p,t.name+' 因【援兄】回复 1 点体力');
      }
      if (!this.winner && p.alive && this.living.every(q=>q.hand.length>=p.hand.length)) {
        yield* this.drawCards(p,1,'援兄');
      }
    }

    *offerConqueror(target) {
      if (this.winner || target.resting || !target.alive || target.hp>0) return;
      for (const p of this.living) {
        if (this.winner || !target.alive || target.hp>0 || target.resting) break;
        if (p!==target && p.alive && p.skills.includes('霸王') && !p.used.has('霸王') && p.hp>0 && !p.faceDown)
          yield* this.conqueror(p,target);
      }
    }
    *conqueror(p,target) {
      const pool=[...p.hand,...p.gear];
      if (pool.length<2) return;
      const keep=p.hp===1 && playable(p).find(c=>this.canSelfRescue(p,c));
      const suggested=pool.slice().sort((a,b)=>Number(a===keep)-Number(b===keep) || byCost(this,p)(a,b)).slice(0,2);
      const safe=p.hp>1 || (keep && !suggested.includes(keep));
      const worth=threat(this,p,target)<0 && (target.hp===0 || target===this.lord) &&
        (safe || (p.role==='忠' && target===this.lord));
      const prompt=target.name+'濒死。是否发动限定技【霸王】，弃置两张牌并失去 1 点体力，令其回复 1 点体力？除你和该角色外，所有没有“霸王色”的角色将翻面。';
      if (!(yield* this.confirm(p,'霸王',prompt,worth))) return;
      const pay=yield* this.chooseMany(p,'霸王','弃置两张手牌或装备牌，再失去 1 点体力，救援'+target.name+'。',
        pool,2,suggested,true);
      if (pay.length!==2) return;
      p.used.add('霸王');
      yield* this.drop(p,pay,{message:p.name+' 发动【霸王】，弃置两张牌'});
      // Resolve nested dying first. Once paid, the rescue survives the rescuer's death.
      if (p.alive && !this.winner) yield* this.loseHp(p,1,'霸王');
      if (this.winner || !target.alive) return;
      this.signal(p,target,true);
      yield* this.heal(target,p,target.name+' 因【霸王】回复 1 点体力');
      if (this.winner) return;
      const seats=this.skillRecipients(p,this.order(this.active)).filter(t=>t!==p && t!==target && !hasConquerorHaki(t.name));
      const exempt=yield* this.reflected(p,'霸王',seats,t=>t.faceDown);
      for (const t of seats) {
        if (!exempt.includes(t)) yield* this.flipBySkill(t,'霸王');
      }
    }

    *offerStrawHat(target) {
      const captain=this.lord;
      if (!captain.alive || !captain.skills.includes('草帽') || target.resting || this.winner) return;
      const inbound=target===captain;
      if (inbound ? this.strawHatIn : this.strawHatOut) return;
      if (!inbound && !target.tags.includes('草帽一伙')) return;
      const helpers=inbound ? this.order(this.active).filter(t=>t!==captain && t.tags.includes('草帽一伙')) : [captain];
      for (const helper of helpers) {
        if (!helper.alive || helper.hp<=0) continue;
        const save=threat(this,helper,target)<0 && (helper.hp>1 || playable(helper).some(c=>this.canSelfRescue(helper,c)));
        if (!(yield* this.confirm(helper,'草帽',target.name+'濒死，你是否失去 1 点体力，令其回复 1 点体力？',save))) continue;
        // A payment may start another dying sequence. Reserve this direction first.
        if (inbound) this.strawHatIn=true;
        else this.strawHatOut=true;
        this.signal(helper,target,true);
        yield* this.loseHp(helper,1,'草帽');
        if (target.alive && !this.winner) yield* this.heal(target,helper,target.name+' 因【草帽】回复 1 点体力');
        return;
      }
    }

    *fatherlyLove(target) {
      const p=this.lord;
      if (!p.alive || !p.skills.includes('父爱') || this.winner) return;
      const crew=t=>t!==p && !t.resting && t.tags.some(tag=>tag.includes('白胡子海贼团'));
      let recipient=target;
      if (target===p) {
        const options=this.living.filter(t=>crew(t) && t.hp<t.max);
        const ally=options.filter(t=>threat(this,p,t)<0).sort((a,b)=>a.hp-b.hp)[0];
        recipient=yield* this.chooseSkillTarget(p,'父爱','你进入濒死状态，可令一名标签含“白胡子海贼团”的其他角色回复 1 点体力。',
          options,ally || null,true);
        if (!recipient) return;
      } else {
        if (!crew(target) || p.hp<=0) return;
        const safe=p.hp>1 || playable(p).some(c=>this.canSelfRescue(p,c));
        const reason=target.name+'濒死。是否失去 1 点体力，令其回复 1 点体力？';
        if (!(yield* this.confirm(p,'父爱',reason,safe && threat(this,p,target)<0))) return;
        yield* this.loseHp(p,1,'父爱');
      }
      if (this.winner || !recipient.alive) return;
      this.signal(p,recipient,true);
      yield* this.heal(recipient,p,recipient.name+' 因【父爱】回复 1 点体力');
    }

    protectionDraw(p) {
      return Math.floor(point(p.medicine[0])/2);
    }

    *offerProtection(target) {
      const p=this.living.find(t=>t!==target && t.skills.includes('护主') && !t.used.has('护主') && t.hp>0 && t.medicine.length);
      if (!p) return;
      const card=p.medicine[0];
      const count=this.protectionDraw(p);
      const reason=target.name+' 进入濒死状态。弃置全部 '+p.hand.length+' 张手牌，按【求药】的 '+cardLabel(card)+
        ' 摸 '+count+' 张牌，令其回复 1 点体力。你增加 1 点体力上限并回复 1 点体力，获得【月神】【月力】。每局限一次。';
      const save=threat(this,p,target)<0 && (target.hp===0 || target===this.lord || count>=1-target.hp);
      if (!(yield* this.confirm(p,'护主',reason,save))) return;
      // Discarding poison or drawing cards can start a nested dying sequence.
      p.used.add('护主');
      if (p.hand.length) yield* this.drop(p,p.hand.slice(),{message:p.name+' 发动【护主】，弃置所有手牌'});
      else yield this.event(p.name+' 发动【护主】，没有手牌可弃',p);
      if (p.alive && !this.winner && count) yield* this.drawCards(p,count,'护主');
      if (this.winner) return;
      if (target.alive) {
        this.signal(p,target,true);
        yield* this.heal(target,p,target.name+' 因【护主】回复 1 点体力');
      }
      if (!p.alive || this.winner) return;
      p.max++;
      yield* this.heal(p,p,p.name+' 因【护主】增加 1 点体力上限，回复 1 点体力');
      if (!p.alive || this.winner) return;
      this.gainSkill(p,'月神');
      this.gainSkill(p,'月力');
      yield this.event(p.name+' 因【护主】获得【月神】【月力】',p,null,{kind:'status',label:'护主'});
    }

    *forest(p) {
      p.used.add('森森');
      const amount=p.max-p.hp;
      yield* this.heal(p,p,p.name+' 发动【森森】，将体力回复至上限',null,{kind:'recover',label:'+'+amount},amount);
      yield* this.stripSkills(p,['森森']);
      yield this.event(p.name+' 失去除【森森】以外的所有技能',p,null,{kind:'status',label:'森森'});
    }
    *dying(p, source) {
      if (p.hp<=0 && p.skills.includes('僵尸')) return yield* this.die(p,source);
      // 无来源的伤害和体力流失也会触发契约，直接死亡不进入这里。
      if (p.alive && p.hp<=0 && !this.winner && p.skills.includes('契约') && !hasConquerorHaki(source?.name)) {
        yield* this.heal(p,p,p.name+' 发动【契约】，体力回复至上限',null,
          {kind:'recover',skill:'契约',label:'契约'},p.max-p.hp);
        if (!p.alive || p.hp>0 || this.winner) return;
      }
      if (p.alive && p.hp<=0 && !this.winner && p.skills.includes('森森') && !p.used.has('森森') &&
          (yield* this.confirm(p,'森森','你进入濒死状态，可将体力回复至上限，然后失去其他所有技能。是否发动？'))) {
        yield* this.forest(p);
        if (!p.alive || p.hp>0 || this.winner) return;
      }
      yield* this.fatherlyLove(p);
      if (!p.alive || p.hp>0 || this.winner) return;
      yield* this.offerProtection(p);
      if (!p.alive || p.hp>0 || this.winner) return;
      yield* this.offerConqueror(p);
      if (!p.alive || p.hp>0 || this.winner) return;
      yield* this.offerStrawHat(p);
      if (!p.alive || p.hp>0 || this.winner) return;
      for (const rescuer of this.order(this.active)) {
        if (!this.canTarget(rescuer,p)) continue;
        if (p.skills.includes('不屈') && rescuer.tags.includes('人类')) continue;
        while (p.hp <= 0 && rescuer.alive) {
          const reason = `${p.name} 濒死，还需 ${1-p.hp} 点回复`+
            (p.skills.includes('不屈') ? '。不屈 · 非人类使用【桃】回复量 +1' : '');
          const context={rescue:true};
          const aid = yield* this.reply(rescuer,'药',reason,p,context);
          if (!aid) break;
          if (context.cancelledTargets) {
            yield* this.moveToDiscard([this.physical(aid)],rescuer);
            if (context.fromHand) yield* this.rampage(rescuer,aid.timeCost || aid);
            continue;
          }
          this.signal(rescuer,p,true);
          const peach = !context.asWine && (aid.name==='药' || this.wineAsPeach(rescuer));
          const name=peach ? '药' : '酒';
          const extra = (yield* this.slaughter(rescuer,name,p,null,context.fromHand,true)) ||
            (yield* this.coexist(rescuer,name,[p],context.fromHand));
          const targets=extra ? [p,extra] : [p];
          const exempt=context.fromHand ? yield* this.reflected(rescuer,name,targets) : [];
          // 共处和反射决定最终指定的目标。
          if (context.lifeReturn==='改') yield* this.sealLockedSkills(targets);
          const dismissal=yield* this.designateCard(rescuer,targets,aid.writing ? null : this.physical(aid));
          for (const t of targets) {
            if (!t.alive || this.winner || exempt.includes(t)) continue;
            if (yield* this.avoidCard(t,rescuer,name)) continue;
            if (peach) yield* this.usePeach(rescuer,t);
            else yield* this.heal(t,rescuer,t.name+' 因酒回复 1 点体力');
          }
          if (!aid.writing) yield* this.moveToDiscard([this.physical(aid)],rescuer);
          yield* this.dismiss(rescuer,dismissal);
          if (context.fromHand) yield* this.rampage(rescuer,aid.timeCost || aid);
          // Nested dying can already have killed this player or ended the game.
          if (!p.alive || this.winner) return;
        }
        if (p.hp > 0) return;
      }
      yield* this.die(p,source);
    }

    *offerSoul(p) {
      const suits=p.souls.map(c=>c.suit);
      const known=p.souls.map(c=>this.isHidden(c,p)?'暗牌':c.suit).join('、');
      const reason=`已有的“魂”花色为${known || '无'}。是否判定？若花色不同，扣除 1 点体力上限、恢复至 1 点体力，弃置所有手牌，复原角色牌后进入休整。`;
      if (!(yield* this.confirm(p,'灵魂',reason))) return false;
      // Keep the judgment out of the discard pile, even during nested draws.
      const c=yield* this.judge(p,'灵魂');
      if (!c) return false;
      if (suits.includes(c.suit) || p.max<=1) {
        yield this.event(p.name+' 的【灵魂】'+(suits.includes(c.suit)?'花色重复':'体力上限不足')+'，无法复活',p);
        return false;
      }
      p.max--;
      p.hp=1;
      yield this.event(`${p.name} 因【灵魂】扣除 1 点体力上限，恢复至 1 点体力`,p,null,{kind:'recover'});
      if (p.hand.length) yield* this.drop(p,p.hand.slice(),{message:p.name+' 因【灵魂】弃置所有手牌'});
      // Discarded poison can start another dying resolution before rest begins.
      if (yield* this.enterRest(p)) {
        yield this.event(`${p.name} 进入休整，已有 ${p.souls.length} 张“魂”`,p,null,{kind:'status',label:'休整'});
        if (p.skills.includes('乐师')) yield* this.musician(p,this.suit(p,c));
      }
      return true;
    }

    spentLimitedSkills(p) {
      return ownedSkills(p).filter(name=>p.used.has(name) && skills[name]?.startsWith('限定技'));
    }
    charityOptions(p) {
      const [recharge,restore,grow,draw]=skillOptions.筹款;
      const options=[];
      if (this.spentLimitedSkills(p).length) options.push(recharge);
      if (this.restoreOptions(p).length) options.push(restore);
      return options.concat(grow,draw);
    }
    *charity(p,source) {
      // 结算焦点是击杀者或受益人。折扇只在本次筹款的首个事件展开。
      const strip=!!source?.alive && source!==p;
      const charity={label:'筹款',ownerName:p.name};
      if (strip) {
        yield* this.stripSkills(source);
        yield this.event(source.name+' 因【筹款】失去所有技能',source,null,{kind:'status',...charity});
      }
      const seats=this.skillRecipients(p).filter(t=>t!==source && t!==p);
      if (!seats.length || this.winner) return;
      const score=t=>threat(this,p,t)+t.hp*.5+t.hand.length*.15;
      const best=seats.slice().sort((a,b)=>score(a)-score(b))[0];
      const t=yield* this.chooseSkillTarget(p,'筹款','选择一名角色，由其选择一项奖励。不能选择击杀者。',seats,best);
      if (!t?.alive || t.resting || this.winner) return;
      const [recharge,restore,grow,draw]=skillOptions.筹款;
      const options=this.charityOptions(t);
      const benefit={...charity,followUp:strip,reward:true};
      const rescue=this.spentLimitedSkills(t).find(name=>name==='黄泉' || name==='森森');
      const recommended=rescue ? recharge : t.hp<=2 ? grow : !t.hand.length && this.ownTurn(t) ? draw : grow;
      const reward=yield* this.choose(t,'筹款',p.name+'选择了你，请选择一项奖励。',options,recommended);
      if (reward===recharge) {
        const names=this.spentLimitedSkills(t);
        const name=yield* this.choose(t,'筹款','选择一项已使用的限定技，恢复一次使用机会。',names,rescue || names[0]);
        t.used.delete(name);
        yield this.event(t.name+' 因【筹款】可再发动一次【'+name+'】',t,null,{kind:'status',...benefit});
      } else if (reward===restore) {
        const name=yield* this.choose(t,'筹款','选择一个已失去的技能。',this.restoreOptions(t));
        if (name==='百影' && !t.shadowMarks) benefit.firstShadow=true;
        if (!this.restoreSkill(t,name)) return;
        yield this.event(t.name+' 因【筹款】恢复【'+name+'】',t,null,{kind:'status',...benefit});
        if (t===this.lord) yield* this.afterSkillLoss(t,this.refreshKurozumi());
        if (name==='试炼') yield* this.checkTrial();
        if (name==='念力') yield* this.clearMind(t);
      } else if (reward===grow) {
        const growth=this.raiseMax(t);
        yield* this.heal(t,p,t.name+' 因【筹款】'+growth+'并回复 1 点体力',null,{kind:'recover',...benefit});
      } else yield* this.drawCards(t,2,'筹款',benefit);
    }

    crewProtected(z,t) {
      return z?.master===this.lord && this.lord.alive && this.lord.skills.includes('颓萎') &&
        t!==this.lord && t.tags.includes('恐怖三桅帆船海贼团');
    }
    *cutShadow(holder,owner) {
      const card=yield* this.judge(owner,'影切');
      if (!card || !owner.alive || !holder.alive || this.winner || owner.lostShadow) return;
      const suit=this.suit(owner,card);
      const pool=holder.hand.concat(holder.gear).filter(c=>this.suit(holder,c)===suit).sort(byCost(this,holder));
      if (!pool.length) return;
      const cost=yield* this.choose(holder,'影切','可弃置一张'+suit+'牌，夺走'+owner.name+'的影子。',pool,
        threat(this,holder,owner)>0 ? pool[0] : null,true);
      if (!cost) return;
      yield* this.drop(holder,[cost],{message:holder.name+' 发动【影切】，弃置一张牌',skill:'影切'});
      if (!owner.alive || !holder.alive || this.winner || owner.lostShadow) return;
      const shadow={holder,owner,name:owner.name,skills:ownedSkills(owner).filter(s=>s!=='失影' && s!=='僵尸')};
      (holder.shadows ??= []).push(shadow);
      owner.lostShadow=shadow;
      this.gainSkill(owner,'失影');
      yield this.event(holder.name+' 夺走'+owner.name+'的影子，后者获得【失影】',owner,null,
        {kind:'status',label:'失影',...(!this.quietFor() && {sender:holder.id})});
      if (shadow.skills.includes('试炼')) yield* this.checkTrial();
    }
    *pickShadow(holder) {
      const excluded=new Set(this.players.map(p=>p.originalName || p.name));
      const offers=shuffle(generals.filter(h=>!excluded.has(h.name)),this.random).slice(0,3);
      const labels=offers.map(h=>h.name+' · '+h.skills.join('、'));
      const name=yield* this.choose(holder,'影影','选择一名角色，获得其影子。',offers.map(h=>h.name),
        offers[0].name,false,null,{labels});
      const hero=offers.find(h=>h.name===name);
      if (!hero) return;
      (holder.shadows ??= []).push({holder,name,skills:hero.skills.slice()});
      yield this.event(holder.name+' 发动【影影】，获得'+name+'的影子',holder,null,{kind:'status',label:'影影'});
    }
    *giveBack(shadow) {
      const {owner,holder}=shadow;
      const i=holder.shadows.indexOf(shadow);
      if (i<0) return;
      holder.shadows.splice(i,1);
      // Compare the token, not just the seat. Old deaths must not break a newer link.
      if (!owner || owner.lostShadow!==shadow) return;
      delete owner.lostShadow;
      yield* this.replaceSkills(owner,['失影']);
      if (owner.alive) {
        yield this.event(owner.name+' 取回影子，失去“失影”标记和【失影】',owner,null,
          {kind:'status',label:'取回影子',...(!this.quietFor() && {sender:(shadow.zombie || holder).id})});
        if (owner.skills.includes('试炼')) yield* this.checkTrial();
        if (owner.skills.includes('革职')) yield* this.checkBroadcast();
      }
    }
    *offerZombie(dead) {
      for (const master of this.order(this.active)) {
        if (!master.skills.includes('入影') || !master.shadows?.length) continue;
        const pool=master.shadows.filter(s=>!s.zombie);
        if (!pool.length) continue;
        const labels=pool.map((s,i)=>(i+1)+' · '+s.name+' · '+s.skills.join('、'));
        const pick=yield* this.choose(master,'入影',dead.name+'已阵亡。可选择一个影子令僵尸在原座位登场。',
          labels,labels[0],true,null,{shadowPool:pool});
        if (!pick) continue;
        const shadow=pool[labels.indexOf(pick)];
        const hero=derivedHeroes['月光·莫利亚'][0];
        const z=createPlayer({...hero,skills:['僵尸',...shadow.skills]},'尸',dead.id);
        z.master=master;
        z.shadow=shadow;
        shadow.zombie=z;
        (master.zombies ??= []).push(z);
        this.resetActor(z);
        if (this.seats===this.players) this.seats=this.players.slice();
        this.seats[z.id]=z;
        yield this.event(master.name+' 发动【入影】，携带'+shadow.name+'影子的僵尸登场',z,null,
          {kind:'status',label:'入影',...(!this.quietFor() && {sender:master.id})});
        const targets=this.living.filter(t=>t!==z);
        const priority=t=>this.crewProtected(z,t) ? -20 : threat(this,master,t);
        const best=targets.slice().sort((a,b)=>priority(b)-priority(a))[0];
        master.command=yield* this.choose(master,'僵尸','为所有僵尸指定优先攻击的角色。',targets,best);
        yield this.event(master.name+' 指定所有僵尸优先攻击'+master.command.name,master,null,
          {kind:'status',label:'僵尸',targets:[master.command.id],
            ...(!this.quietFor() && {zombies:master.zombies.filter(q=>q.alive).map(q=>q.id)})});
        yield* this.drawCards(z,2,'入影');
        if (!this.winner) yield* this.checkTrial();
        break;
      }
    }

    // Direct death (隐居) and failed rescues share cleanup, death order and victory rules.
    *die(p,source,forced=false) {
      if (!p.alive || this.winner) return;
      if (!forced && !p.skills.includes('僵尸')) {
        if (yield* this.offerImmortality(p)) return;
        if (p.skills.includes('黄泉') && !p.used.has('黄泉')) {
          // 复活摸牌可能引发新的伤害，先消耗限定技。
          p.used.add('黄泉');
          p.max++;
          yield this.event(p.name+' 发动【黄泉】，增加 1 点体力上限',p,null,{kind:'status',label:'上限 +1'});
          yield* this.revive(p,p,'黄泉');
          if (!p.alive || this.winner) return;
          this.gainSkill(p,'出窍');
          yield this.event(p.name+' 获得【出窍】',p,null,{kind:'status',label:'出窍'});
          return;
        }
        if (p.skills.includes('灵魂') && (yield* this.offerSoul(p))) return;
      }
      p.resting = false;
      p.entrusted = false;
      p.alive = false;
      // Only a real death restores the faces.
      for (const [card,original] of this.poisoned) {
        if (original.owner!==p) continue;
        card.name=original.name;
        if (original.label===undefined) delete card.label;
        else card.label=original.label;
        this.poisoned.delete(card);
      }
      if (p.tags.includes('黑炭家')) yield* this.afterSkillLoss(this.lord,this.refreshKurozumi());
      // The disguise only affects the public reveal and the killer's reward.
      if (p.skills.includes('伪装')) p.deathRole='内';
      // Capture the final blow before death effects and victory can end the turn.
      if (source && source !== p && !source.master) p.killedBy = source.id;
      if (!p.master) p.deathOrder = this.players.filter(t=>!t.alive).length;
      p.linked = false;
      p.timeMarks = 0;
      if (this.hasSilence(p)) for (const c of area(p)) this.conceal(c);
      yield* this.unload(p);
      this.removeEffects(p);
      const hand = emptyHand(p);
      for (const c of [...p.books,...p.fortress,...p.gold]) this.concealed.delete(c);
      const discarded = [...hand,...p.gear.splice(0),...p.delays.splice(0),...p.cooking.splice(0),...p.books.splice(0),...p.souls.splice(0),...p.medicine.splice(0),...p.fortress.splice(0),...p.gold.splice(0)].filter(c=>!virtualCopy(c));
      const fallen=discarded.map(c=>this.physical(c));
      this.discard.push(...fallen);
      const cleanup = discarded.length ? `，弃置 ${discarded.length} 张牌` : '';
      yield this.event(p.master ? '僵尸阵亡'+cleanup : `${p.name} 阵亡，身份为${roles[p.deathRole || p.role].name}${cleanup}`,p,null,
        p.deathRole ? {kind:'status',label:'伪装'} : null,discarded);
      // Resolve the victim's skill before checking what the killer still owns.
      if (p.skills.includes('筹款')) yield* this.charity(p,source);
      // Hand cleanup and death are separate 百影 triggers. Equipment and stored cards do not count.
      yield* this.collectShadows(2*hand.length,p);
      yield* this.collectShadows(p.max,p);
      if (source?.alive && source!==p && source.skills.includes('吞食')) yield* this.devour(source,p);
      yield* this.checkTrial();
      yield* this.afterDiscard(fallen);
      if (p.gender==='女') {
        for (const t of this.living) {
          if (!t.skills.includes('硬汉') || !hasGender(t)) continue;
          t.max++;
          yield* this.heal(t,t,t.name+' 发动【硬汉】，体力上限增至 '+t.max+'，回复 1 点体力');
          t.toughCount++;
          yield this.event(t.name+' 本局造成和受到的伤害各 +'+t.toughCount,
            t,null,{kind:'status',label:'硬汉 +'+t.toughCount});
        }
      }
      if (p!==this.lord && p.tags.includes('火焰坦克海贼团')) yield* this.trimFortress(this.lord);
      if (!p.master && p.deathRole && source?.alive) yield* this.discardForSkill(source,'伪装',3);
      if (p.skills.includes('藏子')) yield* this.bequeath(p,hand.filter(c=>this.discard.includes(c)));
      if (p.skills.includes('托志')) yield* this.entrust(p);
      // A captain's own failed prediction must finish even if he dies first
      // or during the virtual attacks. Nested deaths cannot end it early.
      if (p.deathOrder===1 && this.declaration && (this.lord.alive || this.declaration.owner===p)) {
        this.settlingClaim=true;
        try { yield* this.checkClaim(p); }
        finally { this.settlingClaim=false; }
      }
      if (p.master) yield* this.giveBack(p.shadow);
      if (p.shadows?.length) {
        for (const shadow of p.shadows.slice()) yield* this.giveBack(shadow);
      }
      if (p.zombies) {
        for (const z of p.zombies) if (z.alive) yield* this.die(z,null,true);
      }
      // A summoned unit cannot decide the match during its master's death.
      if (p.master && !p.master.alive) return;
      if (!this.settlingClaim) {
        const remaining=this.players.filter(t=>t.alive);
        if (!this.lord.alive) {
          this.winner = remaining.length === 1 && remaining[0].role === '内' ? '内' : '反';
        } else if (!remaining.some(q => q.role === '内' || q.role === '反')) {
          this.winner = '主忠';
        }
      }
      // The last unmarked seat may have left play without ever receiving a mark.
      if (!this.winner) yield* this.checkBroadcast();
      if (this.winner || !this.lord.alive || p.master) return;
      if (source?.alive && !p.deathRole) yield* this.killReward(p,source);
      if (!this.winner) yield* this.offerZombie(p);
    }
    *killReward(p,source) {
      if (p.role === '反') {
        this.record(source.name+' 击败反贼，奖励摸牌。');
        yield* this.drawCards(source,3);
      } else if (p.role === '忠' && source === this.lord) {
        yield this.event(`${source.name} 误伤忠臣，弃掉全部手牌和装备`,source);
        yield* this.drop(source,[...source.hand,...source.gear]);
      }
    }

    cookingMatches(p,card) {
      const suit=this.suit(p,card), rank=point(card);
      return p.cooking.filter(c=>!this.pendingCooking.has(c) &&
        ((suit && c.suit===suit) || point(c)===rank));
    }

    *triggerCooking(p,card) {
      if (!p.alive || !p.cooking.length || this.winner || this.isHidden(card,p)) return;
      // Snapshot the matches once. A rescue can trigger other marks and a reward
      // can add new ones, but neither should change this card's pending effects.
      const matches=this.cookingMatches(p,card).reverse();
      for (const mark of matches) this.pendingCooking.add(mark);
      for (const mark of matches) {
        if (p.alive && !this.winner) yield* this.resolveCooking(p,mark);
        this.pendingCooking.delete(mark);
      }
    }

    *resolveCooking(p,mark) {
      yield this.event(p.name+' 的【烹刑】触发',p,null,{kind:'status',label:'烹刑'});
      // 转移给他人也会返回成功，只有御田本人受到这次火伤才能选人。
      const hit={};
      yield* this.damage(p,null,1,'火',{hit});
      if (!p.alive) return;
      yield* this.discardCards([remove(p.cooking,mark)]);
      yield this.event(p.name+' 将“烹”置入弃牌堆',p,null,null,[mark]);
      if (this.winner || hit.target!==p || hit.element!=='火') return;
      const others=this.skillRecipients(p).filter(t=>t!==p && !p.cookingRecipients.has(t));
      if (!others.length) return;
      const scabbard=t=>t.tags.includes('赤鞘九侠');
      const score=t=>{
        const recovery=t.hp<t.max;
        const inspire=recovery && t!==this.active && t.skills.includes('鼓舞');
        const help=Number(scabbard(t))+Number(recovery)*2+Number(t.hp===1)*2+Number(inspire)*2;
        return help-threat(this,p,t);
      };
      const best=others.filter(t=>threat(this,p,t)<0)
        .sort((a,b)=>score(b)-score(a))[0];
      const t=yield* this.chooseSkillTarget(p,'烹刑','选一名其他角色回复 1 点体力或摸 1 张牌，满体力时只能摸牌。选赤鞘九侠时，你也获得相同效果。',others,best ?? null,true);
      if (!t || !t.alive || t===p || this.winner) return;
      p.cookingRecipients.add(t);
      const bonus=scabbard(t);
      const options=t.hp<t.max ? ['回复体力','摸牌'] : ['摸牌'];
      const pick=yield* this.choose(p,'烹刑','令'+t.name+'回复 1 点体力或摸 1 张牌。'+(bonus?'你也获得相同效果。':''),options,options[0]);
      this.signal(p,t,true);
      for (const q of bonus ? [t,p] : [t]) {
        if (!q.alive || this.winner) continue;
        if (pick==='回复体力') yield* this.heal(q,p,q.name+' 因【烹刑】回复 1 点体力',null,{kind:'recover',skill:'烹刑',healer:p.id});
        else yield* this.drawCards(q,1,'烹刑',{skill:'烹刑'});
      }
    }

    *offerDream(p) {
      if (!p.skills.includes('指梦')) return;
      const ranks=['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
      const rank=yield* this.choose(p,'指梦','声明一个点数，其他角色可以弃置一张该点数的手牌并摸一张牌。',
        ranks,ranks[Math.floor(this.random()*ranks.length)],true);
      if (!rank) return;
      yield this.event(p.name+' 发动【指梦】，声明点数 '+rank,p);
      const number=ranks.indexOf(rank)+1;
      const helpers=[];
      for (const t of this.order(p).slice(1)) {
        if (!p.alive || this.winner) return;
        if (!t.alive || t.resting) continue;
        const matches=t.hand.filter(c=>t.skills.includes('收容') || point(c)===number);
        if (!matches.length) continue;
        const best=cheap(this,t,matches);
        const help=threat(this,t,p)<0;
        const willing=value(this,t,best)<=(help ? 5 : helpers.length>=2 ? 2 : 0);
        const cost=t.skills.includes('收容') ? '因【收容】可弃置任意一张手牌' : '可弃置一张同点数的手牌';
        const reason=p.name+'声明了 '+rank+'，已有 '+helpers.length+' 人响应。'+cost+'，摸一张牌。';
        const card=yield* this.choose(t,'指梦',reason,matches,willing ? best : null,true);
        if (!card) continue;
        yield* this.drop(t,[card],{message:t.name+' 响应【指梦】，弃置一张手牌'});
        if (t.alive && !this.winner) yield* this.drawCards(t,1,'指梦');
        if (!p.alive || this.winner) return;
        helpers.push(t);
      }
      const wine={name:'酒',skillUse:true,rank:'',suit:'',pack:'指梦'};
      if (helpers.length && validTargets(this.plan(p,wine),[])) yield* this.play(p,wine,[]);
      if (helpers.length===2 && p.alive && !this.winner) {
        const pool=[...p.hand,...p.gear];
        if (!pool.length) return;
        const pay=cheap(this,p,pool);
        const names=helpers.map(q=>q.name).join('、');
        const reward=helpers.some(q=>threat(this,p,q)<0) && value(this,p,pay)<6;
        const cost=yield* this.choose(p,'指梦','可弃置一张牌，令你和'+names+'各摸一张牌。',pool,reward ? pay : null,true);
        if (!cost) return;
        yield* this.drop(p,[cost],{message:p.name+' 因【指梦】弃置一张牌'});
        for (const q of [p,...helpers]) {
          if (q.alive && !this.winner) yield* this.drawCards(q,1,'指梦');
        }
      }
    }

    *offerTheft(t) {
      if (this.winner || !t.alive || t===this.active || !this.ownTurn(this.active)) return;
      for (const p of this.living) {
        if (this.winner || !t.alive) break;
        if (p.alive && p!==t && p.skills.includes('侠盗') && !this.theftUsed.has(p)) yield* this.stealOnGain(p,t);
      }
    }
    *stealOnGain(p,t) {
      if (p.resting || !this.canTarget(p,t,'夺粮') || !area(t).length) return;
      const pool=[...p.hand,...p.gear];
      if (!pool.length) return;
      const best=cheap(this,p,pool);
      const [pick]=removals(this,p,t,[...t.gear,...t.delays],t.hand.length);
      const worth=pick.score>0 && value(this,p,best)<=pick.score+2;
      const prompt=t.name+'在回合外获得手牌。可弃置一张牌，视为对其使用无距离限制的【顺手牵羊】。';
      const cost=yield* this.choose(p,'侠盗',prompt,pool,worth ? best : null,true);
      if (!cost) return;
      // Pay before the trick. Losing equipment or a poison can trigger another gain.
      this.theftUsed.add(p);
      yield* this.drop(p,[cost],{message:p.name+' 发动【侠盗】，弃置一张牌'});
      if (this.winner || !p.alive || !this.canTarget(p,t,'夺粮') || !area(t).length) return;
      yield* this.play(p,{name:'夺粮',skillUse:true,rank:'',suit:'',pack:'侠盗'},[t]);
    }

    *afterHandGain(t,received=[]) {
      // Apply before another character can use the gain to attack its recipient.
      if (t.alive && !this.winner && t!==this.active && this.ownTurn(this.active) &&
          t.skills.includes('援兄') && !this.brotherGuards.has(t)) {
        this.brotherGuards.add(t);
        yield this.event(t.name+' 发动【援兄】，本回合受到的伤害 -1',t,null,{kind:'status',label:'援兄'});
      }
      // Keep the exact batch. Poison may have been passed on, or another gain resolved first.
      if (t.alive && !this.winner && t.skills.includes('存金') &&
          !(this.active===t && this.phase==='摸牌' && !this.skipDraw)) {
        const saved=received.filter(c=>t.hand.includes(c));
        for (const card of saved) {
          t.gold.push(remove(t.hand,card));
          this.concealed.delete(card);
          if (this.quietPlay) this.conceal(card);
        }
        for (const card of saved) {
          const label=this.isHidden(card) ? '一张暗牌' : '「'+cardLabel(card)+'」';
          yield this.event(t.name+' 将'+label+'置于角色牌上，称为“金”',t,card,{kind:'status',label:'存金'});
        }
        const poison=saved.filter(c=>c.name==='毒').length;
        if (poison && !this.quietPlay) yield* this.poison(t,poison);
      }
      const p=this.active;
      if (this.phase==='出牌' && (!this.skipPlay || this.extraPlay) && p!==t && p.alive && t.alive && !t.resting && !this.winner &&
          !this.fruitTarget && p.skills.includes('夺果')) yield* this.offerFruit(p,t);
      yield* this.offerOpening(t);
      yield* this.offerBackstab(t);
      yield* this.offerTheft(t);
    }

    *offerBackstab(t) {
      const current=this.active;
      if (!t.alive || t.resting || this.winner || !this.ownTurn(current) ||
          (this.active===t && this.phase==='摸牌' && !this.skipDraw)) return;
      for (const p of this.living) {
        if (!t.alive || this.winner || t.resting) break;
        if (!p.alive || p===t || !p.skills.includes('背刺')) continue;
        if (current.backstabRound===this.round && current.backstabbers.has(p)) continue;
        if (this.inAttackRange(p,t) && this.canTarget(p,t,'攻')) yield* this.backstab(p,t,current);
      }
    }
    *backstab(p,t,current) {
      const ownPlay=current===p && this.phase==='出牌';
      if (ownPlay && !this.canAttackAgain(p)) return;
      const pool=[...p.hand,...p.gear];
      if (!pool.length) return;
      const best=backstabCost(this,p,t,pool);
      const prompt=t.name+'在摸牌阶段外获得手牌。是否弃置一张牌，视为对其使用普通【杀】并在其响应前获得其区域内的一张牌？'+
        (ownPlay?'本次计入出杀次数。':'');
      if (!(yield* this.confirm(p,'背刺',prompt,!!best))) return;
      const cost=yield* this.choose(p,'背刺','弃置一张手牌或装备牌，对'+t.name+'使用普通【杀】。',pool,best,true);
      if (!cost) return;
      // 弃牌可能触发【卷卷】等获牌效果，先记录本轮谁的回合已发动过。
      if (current.backstabRound!==this.round) current.backstabbers=new Set();
      current.backstabRound=this.round;
      current.backstabbers.add(p);
      yield* this.drop(p,[cost],{message:p.name+' 发动【背刺】，弃置一张牌'});
      t=yield* this.retarget(p,'背刺',t);
      if (this.winner || !p.alive || !this.canTarget(p,t,'攻')) return;
      if (ownPlay) this.attacks++;
      yield this.event(p.name+' 因【背刺】对'+t.name+'使用「杀」',t,null,attackCue(p,[t],'攻'));
      yield* this.attackTargets(p,[t],'攻',this.attackPower(p),{name:'攻',backstab:true});
    }

    *offerFruit(p,t) {
      const gear=t.gear.filter(c=>!virtualCopy(c));
      if (!t.hand.length && !gear.length) return;
      const best=removals(this,p,t,gear,t.hand.length)[0];
      if (!(yield* this.confirm(p,'夺果',t.name+'在回合外获得牌，是否获得其一张手牌或装备牌？',best.score>0))) return;
      // 先占用全回合的次数，避免获牌或转交时再次触发。
      this.fruitTarget=t;
      yield this.event(p.name+' 对'+t.name+'发动【夺果】',t);
      const card=yield* this.take(p,t,'夺果');
      if (!p.alive || this.winner || !p.hand.includes(card)) return;

      const awakened=p.skills.includes('火拳');
      const recipients=this.skillRecipients(p).filter(q=>q!==p && q!==t && (!this.hasSilence(p) || this.hasSilence(q)));
      const normal=this.plan(p,card,null,{fruit:'use'});
      const fire=awakened && this.plan(p,card,null,{fruit:'fire'});
      const use=awakened ? '① 使用此牌，无距离限制' : '① 使用此牌，无距离限制，然后获得【火拳】和“能力者”标签';
      const give='② 将此牌和任意张【杀】交给另一名角色';
      const strike='③ 视为火【杀】使用，不计入使用次数';
      const options=[];
      if (!normal.reason && !normal.recastOnly && (!normal.min || normal.targets.length)) options.push(use);
      if (recipients.length) options.push(give);
      if (fire && !fire.reason && !fire.recastOnly) options.push(strike);
      if (!options.length) {
        yield this.event(p.name+' 的【夺果】没有可执行的选项，保留获得的牌',p);
        return;
      }
      const badGear=cards[card.name].slot && equipGain(this,p,p,card)<0;
      const canHit=options.includes(strike) && effectiveTargets(fire).some(q=>threat(this,p,q)>0);
      const wantFire=canHit && (card.name!=='毒' || this.quietPlay) &&
        !this.nativeFire(p,card) && !['药','整军'].includes(card.name);
      const prefer=wantFire ? strike : options.includes(use) && !badGear ? use : options.includes(give) ? give : options[0];
      const choice=yield* this.choose(p,'夺果','获得「'+cardLabel(card)+'」，请选择一项。',options,prefer,false,card);
      if (choice===give) {
        const ally=recipients.slice().sort((a,b)=>threat(this,p,a)-threat(this,p,b));
        const who=card.name==='毒' ? ally.at(-1) : ally[0];
        const to=yield* this.choose(p,'夺果','将「'+cardLabel(card)+'」交给另一名角色。',recipients,who);
        const slashes=p.hand.filter(c=>c!==card && cards[this.playName(p,c)].attack);
        const extra=threat(this,p,to)<0 && this.attacks>=limit(p) ? slashes.slice(0,1) : [];
        const gifts=slashes.length ? yield* this.chooseMany(p,'夺果','可额外交给'+to.name+'任意张【杀】。',slashes,slashes.length,extra,false,0) : [];
        const batch=[card,...gifts];
        for (const c of batch) to.hand.push(remove(p.hand,c));
        yield this.event(p.name+' 因【夺果】交给'+to.name+' '+batch.length+' 张手牌',to,null,moveCue(p,to,batch.length));
        yield* this.afterHandGain(to,batch);
        return;
      }
      const asFire=choice===strike;
      const name=asFire ? '炎攻' : this.playName(p,card);
      const targets=yield* this.chooseUseTargets(p,{name},asFire ? fire : normal,true);
      yield* this.play(p,card,targets,undefined,asFire ? 'fire' : 'use');
      if (!asFire && !ownedSkills(p).includes('火拳') && p.alive && !this.winner) {
        this.gainSkill(p,'火拳');
        if (!p.tags.includes('能力者')) p.tags.push('能力者');
        yield this.event(p.name+' 获得【火拳】和“能力者”标签，解锁【夺果】选项③',p,null,{kind:'status',label:'火拳'});
      }
    }

    *offerOpening(t) {
      if (!t.alive || this.winner || this.ownTurn(t) || this.phase==='开局' || t.openingRound===this.round) return;
      const owners=this.living.filter(p=>p!==t && p.skills.includes('开国'));
      if (!owners.length) return;
      // The first gain counts even if the cap prevents activation.
      t.openingRound=this.round;
      for (const p of owners) {
        if (t.resting || !t.alive || this.winner) break;
        if (!p.alive || p.cooking.length>=p.hp-1) continue;
        yield* this.giveOpening(p,t);
      }
    }

    *giveOpening(p,t) {
      const who=t.name;
      yield this.event(p.name+' 对'+who+'发动【开国】',p,null,{kind:'status',label:'开国',recipient:t.id});
      const mark=this.top();
      if (!mark) return;
      p.cooking.push(mark);
      yield this.event(p.name+' 将牌堆顶的「'+cardLabel(mark)+'」置为“烹”（共 '+p.cooking.length+' 张）',p,mark,{...moveCue(null,p),skill:'开国',marks:p.cooking.length});
      yield* this.drawCards(p,p.cooking.length+1,undefined,{skill:'开国'});
      if (!p.alive || !t.alive || this.winner || !p.hand.length) return;
      const cost=c=>openingCost(this,p,t,c);
      const best=p.hand.slice().sort((a,b)=>cost(a)-cost(b))[0];
      const card=yield* this.choose(p,'开国','交给'+who+'一张手牌，装备牌将直接装备。',p.hand.slice(),best);
      if (cards[card.name].slot) {
        remove(p.hand,card);
        this.concealed.delete(card);
        if (!this.quietPlay) this.signal(p,t,equipGain(this,p,t,card)>0);
        yield this.event(p.name+' 发动【开国】，为'+who+'装备「'+cardName(card.name)+'」',t,card,moveCue(p,t));
        yield* this.equip(t,card,p);
      } else {
        t.hand.push(remove(p.hand,card));
        yield this.event(p.name+' 因【开国】交给'+who+'一张手牌',t,null,moveCue(p,t));
        yield* this.afterHandGain(t,[card]);
      }
    }

    // null leaves the hit on its original target. Otherwise return the result of the redirected hit.
    *offerTransfer(target,source,n,element,options) {
      const p=this.lord;
      if (this.wanoHit || !p.alive || p===target || !p.skills.includes('愚君') || !target.tags.includes('和之国')) return null;
      // The first opportunity is shared by all other Wano characters, including a declined one.
      this.wanoHit=true;
      const pool=[...p.hand,...p.gear.filter(c=>!virtualCopy(c))];
      const needed=Math.max(0,p.hand.length-target.hand.length+1);
      const costs=p.hand.slice().sort(byCost(this,p)).slice(0,needed);
      const prevent=costs.length===needed && (needed<=1 || n>=target.hp);
      const recommend=threat(this,p,target)<0 && (prevent || (target.hp<=n && p.hp>n+1));
      const reason=target.name+'将受到 '+n+' 点'+element+'伤害。可将任意张牌置于牌堆底并转移给自己。对方手牌 '+target.hand.length+' 张，你有 '+p.hand.length+' 张。';
      if (!(yield* this.confirm(p,'愚君',reason,recommend))) return null;
      const chosen=pool.length ? yield* this.chooseMany(p,'愚君','按希望摸到的先后顺序选牌置底，可直接确认零张。',pool,pool.length,prevent ? costs : [],false,0) : [];
      const gear=chosen.filter(c=>p.gear.includes(c));
      for (const c of chosen) remove(p.hand.includes(c) ? p.hand : p.gear,c);
      // top() pops from the end. The first card selected must be drawn first.
      this.pile.unshift(...chosen.slice().reverse());
      yield this.event(p.name+' 发动【愚君】，将 '+chosen.length+' 张牌置底，转移'+target.name+'受到的伤害',p,null,{kind:'status',label:'转移',skill:'愚君',protectedSeat:target.id});
      for (const c of gear) yield* this.lostGear(p,c);
      if (!p.alive || this.winner) return false;
      this.signal(p,target,true);
      if (target.hand.length>p.hand.length &&
          (yield* this.confirm(p,'愚君',target.name+'手牌多于你，是否令此伤害无效？'))) {
        yield this.event(p.name+' 令转移的伤害无效',p,null,{kind:'status',label:'无效',skill:'愚君'});
        return false;
      }
      return yield* this.damage(p,source,n,element,{...options,transferred:true,soleCard:null});
    }

    *offerRestitution(t) {
      const p=this.lord;
      if (!p.alive || !p.skills.includes('愚君') || !t.tags.some(tag=>tag==='赤鞘九侠' || tag==='光月家')) return;
      if (!p.hand.length && !p.gear.length) return;
      const reason=t.name+'流失了体力。摸一张牌，然后弃两张牌，令其回复一点体力。';
      if (!(yield* this.confirm(p,'愚君',reason,threat(this,p,t)<0 && t.hp<t.max))) return;
      yield this.event(p.name+' 为'+t.name+'发动【愚君】',p);
      yield* this.drawCards(p,1);
      const pool=[...p.hand,...p.gear];
      if (!p.alive || !t.alive || this.winner || pool.length<2) return;
      const chosen=yield* this.chooseMany(p,'愚君','弃置两张手牌或装备牌。',pool,2,pool.slice().sort(byCost(this,p)).slice(0,2));
      yield* this.drop(p,chosen,{message:p.name+' 因【愚君】弃置两张牌'});
      if (!this.winner && t.alive) yield* this.heal(t,p,t.name+' 因【愚君】回复 1 点体力',null,{kind:'recover',skill:'愚君',healer:p.id});
    }

    *belief(p,n) {
      if (!p.hand.length) {
        n--;
        yield this.event(p.name+' 因【信念】没有手牌，伤害减至 '+n+' 点',p,null,
          {kind:'status',skill:'信念',label:'减伤 1',amount:1});
      }
      const pool=[...p.hand,...p.gear];
      const max=Math.min(n,pool.length);
      if (!max) return n;
      const safe=pool.filter(c=>c.name!=='毒' || this.hasSilence(p)).sort(byCost(this,p));
      const reason=`你将受到 ${n} 点伤害。可弃置至多 ${max} 张手牌或装备牌，每张令伤害减 1。`;
      if (!(yield* this.confirm(p,'信念',reason,safe.length>0))) return n;
      const costs=yield* this.chooseMany(p,'信念',reason,pool,max,safe.slice(0,max),true,1);
      if (!costs.length) return n;
      n-=costs.length;
      yield* this.drop(p,costs,{message:`${p.name} 发动【信念】，弃置 ${costs.length} 张牌，伤害减至 ${n} 点`,skill:'信念'});
      return n;
    }

    *ghost(owner,victim) {
      const c=yield* this.judge(owner,'幽灵',null,null,victim);
      if (!c) return false;
      const canceled=black(this.suit(owner,c));
      if (canceled) yield this.event(owner.name+' 的【幽灵】令本次伤害无效',owner,null,
        {kind:'status',skill:'幽灵',label:'无效',...(!this.quietFor() ? {protectedSeat:victim.id} : {})});
      owner.spirits++;
      yield this.event(owner.name+' 因【幽灵】获得一枚“灵”',owner,null,{kind:'status',skill:'幽灵',label:'灵 +1'});
      return canceled;
    }

    *iceSword(p,q,n) {
      const w='寒冰剑';
      if (p.alive && (q.gear.length || q.hand.length) &&
          (yield* this.confirm(p,w,'防止这次伤害，改为依次弃置对方两张手牌或装备？',
            n === 1 && q.hp > 1 && !q.linked && removals(this,p,q,q.gear,q.hand.length)[1]?.score>0))) {
        yield this.event(`${p.name} 发动${this.equipmentName(p,w)}，防止了对${q.name}的伤害`,q);
        yield* this.take(p,q,w);
        if (!this.winner) yield* this.take(p,q,w);
        return true;
      }
      return false;
    }

    *quake(source,victim,nearby) {
      const options=this.skillRecipients(source,nearby).filter(t=>t.alive);
      const score=t=>threat(this,source,t)-t.hp*.4;
      const best=options.filter(t=>threat(this,source,t)>0).sort((a,b)=>score(b)-score(a))[0];
      const reason='可对一名角色造成 1 点普通伤害（从'+victim.name+'到该角色的距离为 1）。';
      const target=yield* this.chooseSkillTarget(source,'震震',reason,options,best || null,true);
      if (!target) return;
      this.signal(source,target,false);
      yield this.event(source.name+' 发动【震震】，目标为'+target.name,target);
      yield* this.damage(target,source,1,'普通',{splash:true});
    }

    damageElement(source,element,slash) {
      if (slash==='攻' && source?.skills.includes('电气')) return '雷';
      if (source && this.tankCrew(source)) return '火';
      // Keep the resolved card name separate from its damage type: 攻 and 刺攻 share 普通 damage.
      if (element==='普通' && blackGun(source,slash)) return '属性';
      return element;
    }

    canTakeDamage(p) {
      return p.alive && !p.resting && !this.winner;
    }

    *damage(p, source, n = 1, element = '普通', options = {}) {
      if (!this.canTakeDamage(p)) return false;
      if (this.crewProtected(source,p)) {
        yield this.event('【颓萎】令僵尸无法对'+p.name+'造成伤害',p,null,
          {kind:'status',label:'颓萎',...(!this.quietFor() && {sender:source.id})});
        return false;
      }
      element=this.damageElement(source,element,options.slash);
      // Each link is a new damage event. Restore the previous target before spreading.
      const distant=n>0 && source?.alive && source!==p && source.skills.includes('坦克') &&
        this.distance(source,p)>baseRange(source);
      const prior=p.skills;
      const remaining=distant ? prior.filter(name=>!isLocked(name)) : prior;
      const muted=remaining.length!==prior.length;
      const chain={};
      let dealt;
      try {
        if (muted) {
          p.tankSkills=prior;
          p.skills=remaining;
          p.tankMuted=true;
          yield this.event(source.name+' 发动【坦克】，'+p.name+'的锁定技在本次伤害结算中失效',p,null,{kind:'status',label:'坦克'});
          if (prior.includes('试炼')) yield* this.checkTrial();
        }
        dealt=yield* this.resolveDamage(p,source,n,element,options,chain);
      } finally {
        if (muted) {
          if (!p.darkWaterSkills) p.skills=p.tankSkills;
          delete p.tankSkills;
          p.tankMuted=false;
        }
      }
      if (muted && p.skills.includes('革职')) yield* this.checkBroadcast();
      if (muted && p.skills.includes('试炼')) yield* this.checkTrial();
      if (chain.amount) {
        for (const q of this.order(this.active)) {
          if (q.linked && this.canTakeDamage(q)) yield* this.damage(q,source,chain.amount,element,{spreading:true,trick:options.trick,slash:options.slash});
        }
      }
      return dealt;
    }
    takeNamedCard(name) {
      // Both the draw pile's top and the most recent discard are at the end.
      for (const zone of [this.pile,this.discard]) {
        for (let i=zone.length-1;i>=0;i--) {
          if (zone[i].name!==name) continue;
          const card=zone===this.pile && i===zone.length-1 ? this.top() : zone.splice(i,1)[0];
          return {card,fromDiscard:zone===this.discard};
        }
      }
    }
    *escape(p,source) {
      const x=Math.max(0,p.max-p.hp);
      const found=this.takeNamedCard('生命归还');
      if (found) {
        const {card:c,fromDiscard}=found;
        this.concealed.delete(c);
        p.hand.push(c);
        yield this.event(p.name+' 因【逃亡】获得【生命归还】',p,c,{kind:'status',label:'逃亡得牌',fromDiscard});
        yield* this.afterHandGain(p,[c]);
      }
      if (!source?.alive || this.winner) return;
      if (x) yield* this.drawCards(source,x,'逃亡');
      if (!source.alive || this.winner) return;
      yield* this.flipBySkill(source,'逃亡');
      if (!source.alive || this.winner || !x) return;
      source.escapeBonus+=x;
      yield this.event(source.name+' 因【逃亡】本回合手牌上限 +'+x,source,null,{kind:'status',label:'上限 +'+x});
    }
    // Snapshot the connected seats before a lethal hit changes the living ring.
    rainTargets(center,routes) {
      const seats=this.order(center);
      const group=new Set([center]);
      // 逐层向两侧延伸，汇合时只记录第一条入射路径。结算仍按座次进行。
      for (let i=1;i<seats.length;i++) {
        const size=group.size;
        for (const step of [1,-1]) {
          const from=seats.at((i-1)*step), t=seats.at(i*step);
          if (!group.has(from) || !t.rainMarks || group.has(t)) continue;
          group.add(t);
          routes?.push([from.id,t.id]);
        }
        if (size===group.size) break;
      }
      // 雷击者只作为传导起点，消耗一枚“雨”，不额外失去体力。
      return seats.filter(t=>t!==center && group.has(t));
    }
    *downpour(center,group,routes=[]) {
      for (const owner of this.living) {
        if (!owner.alive || this.winner || !owner.skills.includes('暴雨')) continue;
        const targets=group.filter(t=>t.alive && t.rainMarks);
        if (!center.rainMarks || (!center.alive && !targets.length)) return;
        const cue={kind:'status',label:'暴雨',skill:'暴雨'};
        if (!this.quietFor()) {
          cue.origin=center.id;
          cue.targets=targets.map(t=>t.id);
          // 同次雷击可能有多名暴雨持有者。保留雷击时的雨组，连线跳过已阵亡的中间席。
          cue.routes=[];
          const skipped=new Map();
          for (const [from,to] of routes) {
            const start=skipped.get(from) ?? from;
            if (!this.seats[to].alive) skipped.set(to,start);
            else if (cue.targets.includes(to) && (start===cue.origin || cue.targets.includes(start))) cue.routes.push([start,to]);
          }
        }
        const effect=targets.length ? targets.map(t=>t.name).join('、')+'各失去1点体力' : center.name+'移除一枚“雨”';
        yield this.event(owner.name+' 发动【暴雨】，'+effect,owner,null,cue);
        for (const t of targets) {
          if (t.alive && !this.winner) yield* this.loseHp(t,1,'暴雨');
        }
        if (center.rainMarks) center.rainMarks--;
        for (const t of targets) {
          if (t.rainMarks) t.rainMarks--;
        }
      }
    }
    *resolveDamage(p,source,n,element,options,chain) {
      const original=!options.transferred && !options.spreading;
      if (n>0 && original && options.slash==='攻' && source?.skills.includes('铁拳')) {
        n++;
        this.record(source.name+' 因【铁拳】令普通【杀】伤害 +1');
      }
      if (n>0 && original && source?.alive && source.skills.includes('失爱') &&
          p.tags.includes('人类') && p.faction!=='民') {
        // The finisher heuristic is a bot choice, never a restriction on the player.
        const finish=source.hp>1 && p.hp+p.armor-n===1 && threat(this,source,p)>0 &&
          (options.ignore || !this.visibleEffect(p,'白银狮子',source)) &&
          !immuneToHit(this,source,p,element,options.slash) && !(p===this.active && p.skills.includes('笑颜'));
        if (yield* this.confirm(source,'失爱','失去 1 点体力，令对'+p.name+'的此次伤害 +1。',finish)) {
          yield* this.loseHp(source,1,'失爱',{skill:'失爱'});
          if (!this.canTakeDamage(p)) return false;
          n++;
          yield this.event(source.name+' 因【失爱】令本次伤害 +1',p,null,
            {kind:'status',label:'伤害 +1',skill:'失爱',...(!this.quietFor() && {sender:source.id})});
        }
      }
      if (n>0 && original && source?.alive && source.skills.includes('奋起')) {
        // Finish nested dying before resuming the original damage, even if its source died.
        yield* this.loseHp(source,1,'奋起');
        if (!this.canTakeDamage(p)) return false;
        n++;
        yield this.event(source.name+' 因【奋起】令本次伤害 +1',p,null,{kind:'status',label:'伤害 +1'});
      }
      const bonus = n>0 && !options.transferred ? source?.inspired || 0 : 0;
      // Transferred and propagated damage already include the source's modifiers.
      const poison = n>0 && original && source?.skills.includes('残生') && source.poisonMarks ? 1 : 0;
      const power = n>0 && source && original ?
        Number(source.skills.includes('腕力')) + Number(source.rumble==='怪物' && !source.tankMuted && !source.darkWaterSkills && !source.lockedSeal) : 0;
      if (n>0 && original && lustBonus(source,p)) {
        n++;
        this.record(source.name+' 因【好色】对'+p.name+'造成的伤害 +1');
      }
      const outgoing=n>0 && original && source?.skills.includes('硬汉') ? source.toughCount : 0;
      const allegiance=n>0 && original && source && source!==p && source.skills.includes('假投') &&
        sameAllegiance(source,p);
      n += bonus + poison + power + outgoing + Number(!!allegiance);
      if (allegiance) this.record(source.name+' 因【假投】对'+p.name+'造成的伤害 +1');
      if (n>0 && original && source?.skills.includes('梦魇') && p.tags.includes('天龙人')) {
        n++;
        options={...options,nightmareBonus:true};
        this.record(source.name+' 因【梦魇】对'+p.name+'造成的伤害 +1');
      }
      // 造成伤害时❷ precedes the recipient's modifiers, including 藤甲 and 白银狮子.
      if (n>0 && source?.alive && source.skills.includes('幽灵') &&
          (yield* this.ghost(source,p))) return false;
      if (options.ice && original && (yield* this.iceSword(source,p,n))) return false;
      const commitSourceBonus=()=>{
        if (poison) this.record(`${source.name} 的残生令本次伤害 +${poison}。`);
        if (bonus) {
          this.record(`${source.name} 的鼓舞令本次伤害 +${bonus}。`);
          source.inspired = 0;
        }
      };
      const convertToLoss=n>0 && element==='普通';
      if (convertToLoss && source?.skills.includes('梦魇')) {
        commitSourceBonus();
        yield* this.loseHp(p,n,'梦魇',{nightmareOwner:source.id,...(options.nightmareBonus ? {nightmareBonus:true} : {})});
        return false;
      }
      if (n>0 && !options.transferred && source?.alive && source.soulMarks && source.skills.includes('魂汲')) {
        const reason='是否判定？若为黑色，可消耗一枚“魄”回复 1 点体力，或令'+p.name+'改为失去 '+n+' 点体力。';
        const bypass=p.skills.some(s=>['藏子','幽灵','感化','毛皮'].includes(s)) ||
          rubberImmune(p,source,element,options.slash) ||
          growthImmune(p,source,element,options.slash,options.spreading) ||
          (element!=='普通' && shellImmune(p)) || (n>1 && p.skills.includes('龟龟')) ||
          (p===this.active && p.skills.includes('笑颜')) || (n>1 && this.visibleEffect(p,'白银狮子',source));
        const wounded=source.hp<source.max;
        if (yield* this.confirm(source,'魂汲',reason,wounded || bypass)) {
          const blackSoul=yield* this.judge(source,'魂汲',c=>black(c.suit));
          if (!this.canTakeDamage(p)) return false;
          if (blackSoul) {
            const [recover,loss]=skillOptions.魂汲;
            const preferLoss=source.hp===source.max || (bypass && (source.hp>1 || p.hp<=n));
            const pick=yield* this.choose(source,'魂汲','判定为黑色，可消耗一枚“魄”选择一项。回复体力或取消时，原伤害仍正常结算。',skillOptions.魂汲,preferLoss ? loss : recover,true);
            if (pick) {
              source.soulMarks--;
              yield this.event(source.name+' 发动【魂汲】，消耗一枚“魄”',source,null,{kind:'status',label:'魄 −1',skill:'魂汲',drain:pick===loss ? p.id : null});
              if (pick===loss) {
                commitSourceBonus();
                yield* this.loseHp(p,n,'魂汲');
                return false;
              }
              yield* this.heal(source,source,source.name+' 因【魂汲】回复 1 点体力');
            }
          }
        }
      }
      // 手术在来源端替代伤害，目标尚未进入“受到伤害时”。
      if (n>0 && source && this.roomTarget(source,p)) {
        commitSourceBonus();
        p.slaughterMarks+=n;
        yield this.event(source.name+' 发动【手术】，'+p.name+' 防止了 '+n+' 点伤害，获得 '+n+' 枚「屠」',p,null,{kind:'status',label:'屠 +'+n});
        return false;
      }
      // A transfer continues the same damage. A chained hit is a separate event.
      if (n>0 && !options.transferred) yield* this.indignation(source,p);
      // 【义愤】的反击可能触发【托志】，让原目标在伤害结算中途进入休整。
      if (!this.canTakeDamage(p)) return false;
      if (element==='火' && p.skills.includes('暴雨')) {
        yield this.event(p.name+' 因【暴雨】免疫火焰伤害',p,null,{kind:'status',label:'免疫',skill:'暴雨'});
        return false;
      }
      if (p.skills.includes('屹立') && (!original || options.redirected || options.splash)) {
        yield this.event(p.name+' 因【屹立】免受间接伤害',p,null,{kind:'status',label:'免疫'});
        return false;
      }
      if (element!=='普通' && shellImmune(p)) {
        yield this.event(p.name+' 因【龟龟】免疫属性伤害',p,null,{kind:'status',label:'免疫'});
        return false;
      }
      if (rubberImmune(p,source,element,options.slash)) {
        const reason=element==='雷' ? '雷属性伤害' : '（射）角色的普通【杀】伤害';
        yield this.event(p.name+' 因【橡胶】免疫'+reason,p,null,{kind:'status',label:'免疫'});
        return false;
      }
      if (growthImmune(p,source,element,options.slash,options.spreading)) {
        const reason=options.spreading ? '传导伤害' : element==='雷' ? '雷电伤害' : '（射）角色的普通【杀】伤害';
        yield this.event(p.name+' 因【茂盛】免疫'+reason,p,null,{kind:'status',label:'免疫',growth:'guard'});
        return false;
      }
      if (p.skills.includes('笑颜') && this.ownTurn(p)) {
        yield this.event(p.name+' 因【笑颜】免受伤害',p,null,{kind:'status',skill:'笑颜',label:'免疫'});
        return false;
      }
      if (n>0 && p.skills.includes('橡胶') && normalSlashFrom(source,options.slash,'斩')) {
        n++;
        this.record(p.name+' 因【橡胶】受到的伤害 +1');
      }
      let growth;
      if (n>0 && p.skills.includes('茂盛')) {
        const extra=growthBonus(source,element,options.slash);
        growth=element==='火' ? 'fire' : extra ? 'slash' : 'hit';
        if (extra) {
          n+=extra;
          this.record(p.name+' 因【茂盛】受到的伤害 +'+extra);
        }
      }
      if (n>0 && p.skills.includes('硬汉')) n+=p.toughCount;
      if (n>0 && lustBonus(p,source)) {
        n++;
        this.record(p.name+' 因【好色】受到的伤害 +1');
      }
      const protectedBy=name=>!options.ignore && has(p,name);
      if (protectedBy('引蜂衣') && options.trick) n++;
      if (!options.ignore && element==='火') n+=p.gear.filter(c=>c.name==='藤甲').length;
      let shellArmor=0;
      if (n>1 && p.skills.includes('龟龟')) {
        const effective=protectedBy('白银狮子') ? 1 : n;
        const suggested=p.hp+p.armor>effective ? '护甲' : '减伤';
        const choice=yield* this.choose(p,'龟龟',`本次伤害为 ${n} 点。令伤害值 −1，或照常结算后获得 ${n} 点护甲？`,['减伤','护甲'],suggested,true);
        if (choice==='护甲') {
          shellArmor=n;
        } else if (choice==='减伤') {
          n--;
          yield this.event(p.name+' 因【龟龟】令伤害 −1，剩余 '+n+' 点',p,null,{kind:'status',label:'伤害 −1'});
        }
      }
      if (n>0 && options.slash && p.skills.includes('暗水') && source?.ability?.includes('特') && this.distance(source,p)===1) {
        n--;
        yield this.event(p.name+' 发动【暗水】，【杀】伤害 -1，剩余 '+n+' 点',p,null,{kind:'status',label:'伤害 -1'});
        if (!n) return false;
      }
      if (n>0 && this.brotherGuards.has(p) && p.skills.includes('援兄')) {
        n--;
        yield this.event(p.name+' 因【援兄】伤害 -1，剩余 '+n+' 点',p,null,{kind:'status',label:'伤害 -1'});
        if (!n) return false;
      }
      const fur = p.skills.includes('毛皮');
      const monster=p.rumble==='怪物' && !p.tankMuted && !p.darkWaterSkills && !p.lockedSeal;
      if (fur || monster) {
        n = fur && this.active===p ? 0 : n-Number(fur)-Number(monster);
        if (n<=0) {
          yield this.event(p.name+' 因'+(fur?'【毛皮】':'')+(monster?'【怪物】':'')+'免受伤害',p);
          return false;
        }
      }
      // 受到伤害时❸: general skills precede equipment at the same timing.
      if (protectedBy('白银狮子')) n = Math.min(n,1);
      if (n>1 && p.skills.includes('信念')) {
        n=yield* this.belief(p,n);
        if (!n || !this.canTakeDamage(p)) return false;
      }
      if (yield* this.offerReform(p,source,n)) return false;
      if (!this.canTakeDamage(p)) return false;
      // Only the original sole target qualifies. Chain propagation never carries this flag.
      if (options.soleCard && (yield* this.offerShelter(p,source,options.soleCard,n))) return false;
      commitSourceBonus();
      // 伤害转移沿用本次残生增伤，只在最后的受击者上播放。连环传导不继承这次特效。
      if (poison) options={...options,poisonBonus:poison};
      if (n>0 && this.entrustment?.ward===p) {
        // Consume both marks before nested damage, dying, or card-gain effects.
        const {owner,proxy}=this.entrustment;
        this.entrustment=null;
        yield this.event('【托付】将'+p.name+'的 '+n+' 点伤害转移给'+proxy.name,proxy,null,{kind:'status',label:'转移'});
        const dealt=yield* this.damage(proxy,source,n,element,{...options,transferred:true,soleCard:null});
        yield* this.heroRescue(owner,p);
        return dealt;
      }
      if (n>0 && !options.transferred && p.tags.includes('和之国')) {
        const transferred=yield* this.offerTransfer(p,source,n,element,options);
        if (transferred!==null) return transferred;
      }
      if (options.bow && source?.alive) {
        const ships = p.gear.filter(c => isShip(c) && !this.isHidden(c,source));
        const best=removals(this,source,p,ships,0)[0];
        const pick = yield* this.choose(source,'麒麟弓','可弃置对方一艘船。',ships,best?.score>0 ? best.card : null,true);
        if (pick) yield* this.drop(p,[pick],{by:source});
      }
      if (!this.canTakeDamage(p)) return false;
      // Only the final pair can trigger 激素. Armor absorbs HP loss, not the damage event.
      if (n>0 && source?.alive && source!==p) {
        if (source.skills.includes('激素')) yield* this.offerHormones(source,p);
        if (!this.canTakeDamage(p)) return false;
        if (p.skills.includes('激素')) yield* this.offerHormones(p,source);
        if (!this.canTakeDamage(p)) return false;
      }
      // Save distances at the hit. Death would otherwise remove the victim from the seat ring.
      const nearby=options.slash==='攻' && n>1 && source?.alive && source!==p &&
        source.skills.includes('震震') && this.living.filter(t=>t!==source && t!==p && this.distance(p,t)===1);
      let rain,routes;
      if (n>0 && element==='雷' && p.rainMarks) {
        routes=[];
        rain=this.rainTargets(p,routes);
      }
      const link = p.linked && element !== '普通';
      if (link) p.linked = false;
      // Armor offsets HP loss only. Damage triggers and chain propagation still use n.
      const absorbed = Math.min(p.armor, n);
      p.armor -= absorbed;
      if (options.hit && n>0) Object.assign(options.hit,{target:p,element});
      p.hp -= n - absorbed;
      if (n>0) {
        this.hurtThisTurn.add(p);
        if (source) this.dealtThisTurn.add(source);
        if (options.misled && source) source.misledDamage=true;
      }
      const shattered = n>0 && p.mirror;
      if (shattered) p.mirror = false;
      const cue=absorbed && absorbed===n ? {kind:'status',absorbed,label:'护甲 −'+absorbed} : {kind:'loss',amount:n-absorbed};
      if (shattered) cue.mirrorBreak=true;
      if (element==='属性' && blackGun(source,options.slash) && !options.spreading && !this.quietFor()) cue.gunner=source.id;
      if (growth && n>absorbed) cue.growth=growth;
      if (allegiance && !this.quietFor()) cue.defector=source.id;
      if (options.negative && !this.quietFor()) cue.negativeSource=source.id;
      if (options.nightmareBonus && !this.quietFor()) Object.assign(cue,{nightmareOwner:source.id,nightmareBonus:true});
      if (options.poisonBonus && !this.quietFor()) Object.assign(cue,{poisoner:source.id,poisonBonus:options.poisonBonus});
      yield this.event(`${p.name} 受到 ${n} 点${element === '普通' ? '' : element==='属性' ? '属性' : element + '属性'}伤害${absorbed?'，护甲抵消 '+absorbed+' 点':''}${shattered?'，失去「镜」':''}`,p,null,cue);
      if (n>0 && element==='火' && (p.skills.includes('僵尸') || p.skills.includes('失影'))) {
        yield this.event(p.name+' 因【'+(p.skills.includes('僵尸')?'僵尸':'失影')+'】受到火焰伤害后死亡',p,null,
          {kind:'status',label:'死亡',shadowAsh:true});
        yield* this.die(p,source,!!p.master);
      } else if (p.hp <= 0) yield* this.dying(p,source);
      if (n>0 && !this.winner) {
        if (source?.lostShadow?.holder===p && source.skills.includes('失影')) {
          const shadow=source.lostShadow;
          yield* this.giveBack(shadow);
          if (shadow.zombie?.alive) yield* this.die(shadow.zombie,null,true);
        }
        if (p.alive && p.skills.includes('影影') && !this.winner) yield* this.pickShadow(p);
        if (p.alive && source?.alive && source.skills.includes('影切') && !p.lostShadow && !this.winner) yield* this.cutShadow(source,p);
      }
      if (rain && !this.winner) yield* this.downpour(p,rain,routes);
      if (n>0 && source?.alive && p.alive && !this.winner && p.skills.includes('幽灵')) {
        source.spirits++;
        yield this.event(source.name+' 因'+p.name+'的【幽灵】获得一枚“灵”',source,null,
          {kind:'status',skill:'幽灵',label:'灵 +1',sender:p.id});
      }
      if (n>0 && p.alive && p.hp>0 && !this.winner && !this.ownTurn(p) &&
          p.skills.includes('逃亡')) yield* this.escape(p,source);
      // Only pre-existing armor absorbs this hit. Resolve dying before granting the new armor.
      if (shellArmor && p.alive && p.hp>0 && !this.winner) {
        p.armor+=shellArmor;
        yield this.event(p.name+' 因【龟龟】获得 '+shellArmor+' 点护甲',p,null,{kind:'status',label:'护甲 +'+shellArmor});
      }
      if (nearby && source.alive && !this.winner) yield* this.quake(source,p,nearby);
      if (p.fortress.length) yield* this.trimFortress(p);
      if (shattered && !this.winner) {
        for (const owner of this.living) {
          if (!owner.alive || this.winner || !owner.skills.includes('镜世')) continue;
          if (owner!==p) {
            // 每局按持有者分别记录。再次受伤仍会碎镜。
            owner.mirrorDrawn ??= new Set();
            if (owner.mirrorDrawn.has(p.id)) continue;
            owner.mirrorDrawn.add(p.id);
            yield* this.drawCards(owner,1,'镜世',this.quietFor() ? {} : {mirrorFrom:p.id});
          } else if (!p.mirror) {
            const pool=[...p.hand,...p.gear];
            const cost=yield* this.choose(p,'镜世','你可以弃置一张牌，重新获得“镜”标记。',pool,mirrorCost(this,p),true);
            if (!cost) continue;
            yield* this.drop(p,[cost],{message:p.name+' 因【镜世】弃置一张牌'});
            if (p.alive && !this.winner && !p.mirror) {
              p.mirror=true;
              yield this.event(p.name+' 因【镜世】重新获得“镜”标记',p,null,{kind:'status',label:'镜',skill:'镜世'});
            }
          }
        }
      }
      if (n>0 && p.alive && !this.winner && element==='火' && p.skills.includes('书室')) yield* this.burnBooks(p);
      if (n>0 && p.alive && source?.alive && source!==p && !this.winner && options.slash &&
          source.skills.includes('禁锢')) yield* this.offerConfinement(source,p);
      if (n>0 && p.alive && !p.resting && source?.alive && source!==p && !this.winner &&
          options.slash && source.skills.includes('龙爪')) yield* this.dragonClaw(source,p);
      if (n>0 && p.alive && source?.alive && source!==p && !this.winner &&
          source.skills.includes('犬斩')) yield* this.offerCanineSlash(source,p);
      if (n>0 && p.alive && !this.winner && p.skills.includes('假投')) yield* this.offerDefection(p,source);
      if (options.slash && source !== p && source?.alive && !this.winner && source.skills.includes('橘园')) {
        yield* this.orchard(source,n);
      }
      if (source?.alive && !this.winner && source.skills.includes('头脑') &&
          (yield* this.confirm(source,'头脑','造成伤害后，是否摸一张牌？'))) {
        yield* this.drawCards(source,1);
      }
      if (link && !options.spreading) chain.amount=n;
      return true;
    }

    *loseHp(p,amount,reason,extraCue) {
      if (!(amount>0) || !p.alive || this.winner) return;
      for (const doctor of this.living) {
        if (p.resting || !doctor.alive || doctor.shipDoctorUsed || !doctor.skills.includes('船医') ||
            !(doctor.hand.length || doctor.gear.length)) continue;
        const pool=[...doctor.hand,...doctor.gear];
        const suggested=cheap(this,doctor,pool);
        const who=doctor===p ? '你' : p.name;
        const remaining=amount-1;
        const prompt=`${who}将因【${reason}】失去 ${amount} 点体力。你可以弃一张手牌或装备牌，将本次体力流失减至 ${remaining} 点。`;
        const saveForRansom=this.ransomDue && amount<p.hp && threat(this,doctor,this.active)<0;
        const saveForDuel=reason==='卧薪' && p===this.lord && amount<p.hp && limitCaptainSupport(this,doctor);
        const recommend=(reason!=='假死' || amount>=p.hp) && !saveForRansom && !saveForDuel &&
          threat(this,doctor,p)<0 && value(this,doctor,suggested)<(amount>=p.hp ? 10 : 7);
        if (yield* this.confirm(doctor,'船医',prompt,recommend)) {
          const cost=yield* this.choose(doctor,'船医','弃置一张手牌或装备牌。',pool,suggested);
          // Spend the turn's use before a discarded poison can cause another loss.
          doctor.shipDoctorUsed=true;
          this.signal(doctor,p,true);
          yield* this.drop(doctor,[cost],{
            message:`${doctor.name} 发动【船医】，弃置一张牌，将${p===doctor?'自己':p.name}因【${reason}】的体力流失从 ${amount} 点减至 ${remaining} 点`
          });
          if (!remaining || !p.alive || this.winner) return;
          amount=remaining;
        }
      }
      p.hp -= amount;
      yield this.event(`${p.name} 因${reason}失去 ${amount} 点体力`,p,null,
        {kind:'loss',amount,...(['感化','庸医','残生','魅惑','笑颜','梦魇','暴雨'].includes(reason) ? {skill:reason} : {}),
          ...(extraCue && !this.quietFor() ? extraCue : {})});
      if (p.hp <= 0) yield* this.dying(p,null);
      if (p.fortress.length) yield* this.trimFortress(p);
      if (!this.winner) {
        for (const owner of this.living) {
          if (owner.alive && !this.winner && owner.skills.includes('屠宰')) yield* this.drawCards(owner,1,'屠宰');
          if (owner.alive && !this.winner && !owner.nightmareDrawn && owner.skills.includes('梦魇')) {
            owner.nightmareDrawn=true;
            yield* this.drawCards(owner,1,'梦魇');
          }
        }
      }
      if (p.alive && !this.winner) yield* this.offerRestitution(p);
      return true;
    }

    *poison(p,count) {
      const cost=this.poisonCost(p,count);
      if (count>0 && !cost && p.alive && !this.winner) {
        yield this.event(p.name+' 因【牛鬼】免疫【毒】的体力流失',p,null,{kind:'status',label:'牛鬼',immune:true});
      }
      yield* this.loseHp(p,cost,'毒');
    }

    turnToPoison(list,owner) {
      if (!owner?.alive || this.phase==='弃牌' || !owner.skills.includes('牛鬼')) return;
      let visible=0;
      for (const card of list) {
        if (card.name==='毒') continue;
        this.poisoned.set(card,{owner,name:card.name,label:card.label});
        card.name=card.label='毒';
        // 暗牌仍会转化，但不通过动画暴露原牌是否为毒。
        if (!this.concealed.has(card)) visible++;
      }
      return visible;
    }
    // Only actual arrivals are eligible. A batch gives one choice, never access to older discards.
    *discardCards(list,actor,operator=actor,message) {
      if (!list.length) return;
      const destination=this.discardPileFor(actor);
      const converted=destination===this.discard && this.turnToPoison(list,actor);
      // Snapshot the discarded faces before 再生 or 卷卷 moves them again.
      const notice=converted && this.event(message || actor.name+' 发动【牛鬼】',actor,null,
        {...moveCue(actor,null,list.length),venomOwner:actor.id,venomCount:converted},list);
      if (message && !notice) this.record(message,null,actor,null,list);
      if (destination===this.discard) yield* this.moveToDiscard(list,operator);
      else destination.push(...list);
      if (notice) yield notice;
    }
    // Resolving a used card is not a discard cost for 穿越. Track the operator separately.
    *moveToDiscard(list,operator) {
      this.discard.push(...list);
      yield* this.afterDiscard(list,operator);
    }
    *afterDiscard(list,operator) {
      if (!list.length || this.winner) return;
      if (list.some(c=>this.hasBud(c))) {
        for (const owner of this.living) {
          if (!owner.alive || !owner.skills.includes('再生') || !list.length || this.winner) continue;
          // The two cards in a point duel belong to different operators.
          const gained=list.filter((c,i)=>this.hasBud(c) && owner!==(Array.isArray(operator) ? operator[i] : operator));
          if (gained.length) {
            for (const c of gained) {
              remove(this.discard,c);
              owner.hand.push(c);
              this.concealed.delete(c);
            }
            yield this.event(owner.name+' 发动【再生】，收回 '+gained.length+' 张带“芽”的牌',owner,null,
              {...moveCue(null,owner,gained.length),skill:'再生'});
            yield* this.afterHandGain(owner,gained);
            const remaining=c=>!gained.includes(c) && this.discard.includes(c);
            if (Array.isArray(operator)) operator=operator.filter((_,i)=>remaining(list[i]));
            list=list.filter(remaining);
          }
        }
      }
      yield* this.offerScroll(list);
    }
    *offerScroll(list) {
      if (!list.length || this.winner) return;
      for (const p of this.living) {
        if (!p.alive || !p.skills.includes('卷卷') || this.ownTurn(p) || p.scrollRound===this.round) continue;
        const available=list.filter(c=>this.discard.includes(c));
        if (!available.length || this.winner) return;
        yield* this.pickScroll(p,available);
      }
    }
    *pickScroll(p,list) {
      const costs=[...p.hand,...p.gear];
      if (!costs.length) return;
      const cost=cheap(this,p,costs);
      const score=c=>this.isHidden(c,p) ? 0 : c.name==='毒' ? -1 : value(this,p,c);
      const best=list.slice().sort((a,b)=>score(b)-score(a))[0];
      const suggested=score(best)>value(this,p,cost) ? best : null;
      const pick=yield* this.choose(p,'卷卷','选择刚进入弃牌堆的一张牌，弃一张手牌或装备牌后获得它。每轮限一次。',list,suggested,true);
      if (!pick) return;
      const pay=yield* this.choose(p,'卷卷','弃一张手牌或装备牌，获得所选的牌。',costs,cost,true);
      if (!pay) return;
      // Reserve the round before the cost itself enters the discard pile.
      p.scrollRound=this.round;
      const shown=!this.isHidden(pick);
      yield* this.drop(p,[pay],{message:p.name+' 发动【卷卷】，弃置一张牌'});
      if (!p.alive || this.winner || !this.discard.includes(pick)) return;
      p.hand.push(remove(this.discard,pick));
      yield this.event(p.name+' 因【卷卷】获得'+(shown?'「'+cardLabel(pick)+'」':'一张暗牌'),p,null,moveCue(null,p));
      this.concealed.delete(pick);
      yield* this.afterHandGain(p,[pick]);
    }

    discardPileFor(actor) {
      return actor?.alive && actor.skills.includes('穿越') ? this.removed : this.discard;
    }

    *unload(p,operator=p) {
      if (this.active === p) this.stored = false;
      if (!p.cargo.length) return;
      const cargo = p.cargo.splice(0);
      const hidden = this.quietPlay || this.hasSilence(p);
      for (const c of cargo) {
        if (hidden) this.conceal(c);
        else this.concealed.delete(c);
      }
      yield* this.discardCards(cargo,p,operator,`${p.name} 弃置了 ${cargo.length} 张存牌`);
    }

    *store(p,card) {
      if (!this.modes(p,card).includes('木牛流马')) throw new Error('不能存牌');
      const treasure = p.gear.find(c=>c.name==='木牛流马');
      const label = this.equipmentName(p,treasure.name);
      this.stored = true;
      p.cargo.push(remove(p.hand,card));
      yield this.event(`${p.name} 在${label}下暗存了一张牌`,p);
      yield* this.offerFreedom(p);
      if (this.winner || !p.alive || !p.gear.includes(treasure)) return;
      const others = this.skillRecipients(p).filter(t => t !== p && !slot(t,'宝具'));
      const ally = p.cargo.some(c=>c.name!=='毒') && others.find(t => t === this.lord && p.role === '忠' && t.hp <= 2);
      const q = yield* this.choose(p,'木牛流马','可将宝具和全部存牌移给宝具栏为空且未休整的其他角色，放弃则保留。',others,ally || null,true);
      if (!q) return;
      q.gear.push(remove(p.gear,treasure));
      q.cargo.push(...p.cargo.splice(0));
      this.stored = false;
      yield this.event(`${p.name} 将${label}和存牌移给${q.name}`,q,null,moveCue(p,q));
    }

    *lostGear(p,c,operator=p,name=c.name) {
      if (name === '木牛流马') yield* this.unload(p,operator);
      if (name === '白银狮子' && p.alive && p.hp < p.max) {
        yield* this.heal(p,p,`${p.name} 失去${this.isHidden(c) ? '暗置装备' : name}，体力 +1`);
      }
    }

    // Remove the whole cost before resolving triggers. No card used to
    // pay the cost can be selected again during a dying response.
    *drop(p,list,{message,skill,extraCue,by,asBook=false,actor=by || p,operator=actor,asUse=false} = {}) {
      // 穿越 checks who discarded the cards. 牛鬼 checks who lost them.
      const destination=asUse || asBook ? this.discard : this.discardPileFor(actor);
      const moved=[];
      const lostHand=list.some(c=>p.hand.includes(c));
      const discardedHand=!asUse && !asBook ? list.filter(c=>p.hand.includes(c)).length : 0;
      const equipment = list.filter(c => p.gear.includes(c)).map(c=>[c,c.name]);
      const hidden = this.quietPlay || this.hasSilence(p);
      const poison = hidden || asBook ? 0 : list.filter(c => this.handPoison(p,c)).length;
      for (const c of list) {
        const zone = asUse && p.cargo.includes(c) ? p.cargo : p.hand.includes(c) ? p.hand : p.gear.includes(c) ? p.gear : p.delays;
        if (hidden) this.conceal(c);
        else if (zone === p.hand || zone === p.cargo) this.concealed.delete(c);
        remove(zone,c);
        // Only 文书 stores face-down books. 书室 keeps the revealed comparison card.
        if (virtualCopy(c)) this.concealed.delete(c);
        else if (asBook) {
          this.concealed.set(c,[]);
          p.books.push(this.physical(c));
        } else moved.push(this.physical(c));
      }
      destination.push(...moved);
      const converted=!asUse && !asBook && destination===this.discard && this.turnToPoison(moved,p);
      // Snapshot before equipment loss or poison can start a nested resolution.
      // Keep the original animation timing and avoid a second log row for the same cost.
      let notice;
      if (asBook) {
        notice=this.event(p.name+' 将 '+list.length+' 张手牌背置为“书”',p,null,{...moveCue(p,p,list.length),skill:'文书'});
      } else if (by) {
        const card = list[0];
        notice = this.event(`${by.name} 弃置了${p.name}的「${cardLabel(card)}」`,p,card,moveCue(p,null));
      } else if (message || converted) {
        const cue={...moveCue(p,null,list.length),...extraCue};
        if (skill) cue.skill=skill;
        notice = this.event(message || `${p.name} 弃置了 ${list.length} 张牌`,p,null,cue,list);
      } else if (list.length) {
        this.record(`${p.name} 弃置了 ${list.length} 张牌`,null,p,null,list);
      }
      if (converted) Object.assign(notice.cue,{venomOwner:p.id,venomCount:converted});
      if (destination===this.removed && list.some(c=>!virtualCopy(c))) this.record(actor.name+' 发动【穿越】，将弃置的牌移出本局。');
      if (discardedHand) yield* this.collectShadows(2*discardedHand,p);
      if (destination===this.discard) yield* this.afterDiscard(moved,operator);
      if (lostHand) yield* this.offerFreedom(p);
      for (const [c,name] of equipment) yield* this.lostGear(p,c,operator,name);
      yield* this.poison(p,poison);
      if (notice) yield notice;
    }

    *equip(p,card,operator=p,pendingRank=0) {
      if (this.quietPlay) this.conceal(card);
      const key = cards[card.name].slot;
      if (!equipmentSlots.includes(key)) throw new Error('无效的装备栏');
      const old = key==='武器' && unlimitedWeapons(p) ? null : slot(p,key);
      if (old) {
        yield* this.drop(p,[old],{operator});
        // Finish any nested effects of losing the original equipment first.
        if (!p.alive) {
          if (virtualCopy(card)) return;
          this.record(`${p.name} 已阵亡，待装备的牌进入弃牌堆`,null,p,null,[card]);
          yield* this.moveToDiscard([this.physical(card)],operator);
          return;
        }
      }
      p.gear.push(card);
      if (key==='武器') yield* this.offerSwordMaster(p,pendingRank);
      if (isShip(card) && !p.resting) {
        for (const guard of this.order(p)) {
          if (!guard.skills.includes('护航') || this.isHidden(card,guard)) continue;
          const reason = guard===p ? '你装备了船只，是否摸 2 张牌？' :
            `${p.name} 装备了船只，是否令其与你各摸 1 张牌？`;
          if (!(yield* this.confirm(guard,'护航',reason,threat(this,guard,p)<0))) continue;
          yield this.event(guard.name+' 发动护航',guard,null,{kind:'status',label:'护航'});
          if (guard===p) yield* this.drawCards(p,2);
          else {
            yield* this.drawCards(p,1);
            yield* this.drawCards(guard,1);
          }
        }
      }
      if (gearName(p,card)==='七星宝刀') {
        const rest = [...p.delays,...p.gear.filter(c => c !== card)];
        if (rest.length) {
          yield* this.drop(p,rest,{operator,message:`${p.name} 清除了其余装备和判定牌`});
        }
      }
    }

    *send(p,card,q,mode) {
      // Only poison that leaves the hand face up costs HP.
      const publicPoison = this.handPoison(p,card) && !this.quietPlay;
      remove(p.hand,card);
      if (mode === '信鸽') {
        this.sent = true;
        q.hand.push(card);
        yield this.event(`${p.name} 通过${this.equipmentName(p,'信鸽')}交给${q.name}一张手牌`,q,null,moveCue(p,q));
        yield* this.afterHandGain(q,[card]);
        yield* this.offerFreedom(p);
        yield* this.goldenLand(p,q);
        return;
      }
      if (!p.skills.includes('穿梭') && has(q,'战象')) {
        yield* this.moveToDiscard([card],p);
        yield this.event(`${this.equipmentName(q,'战象')}阻止了赠予，弃置「${cardLabel(card)}」`,q,card,moveCue(p,null));
      } else {
        yield this.event(`${p.name} 向${q.name}赠予「${cardName(card.name)}」`,q,card,moveCue(p,q));
        if (cards[card.name].slot) {
          if (!this.quietPlay && ![...q.gear,...q.delays].some(c=>this.concealed.has(c))) {
            const gain=equipGain(this,p,q,card);
            if (gain) this.signal(p,q,gain>0);
          }
          yield* this.equip(q,card,p);
        } else {
          q.hand.push(card);
          yield* this.afterHandGain(q,[card]);
        }
        yield* this.goldenLand(p,q);
      }
      yield* this.offerFreedom(p);
      if (publicPoison) yield* this.poison(p,1);
    }

    *chooseTargetCards(p, target, name, visible, action, optional = false, count = 1) {
      // Resolve every position against the same hand, before moving any cards.
      const handCount = name==='龙爪' ? 0 : target.hand.length;
      if (!target.alive || (!handCount && !visible.length)) return [];
      const answer = yield { type:'take', p, target, name, action, visible, handCount, optional, count };
      if (optional && answer === false) return [];
      const picks = Array.isArray(answer) ? answer : [answer];
      if (!picks.length || picks.length > count || (name==='瞭望' && picks.length!==count)) throw new Error('选牌数量无效');
      const chosen = picks.map(pick=>{
        if (visible.includes(pick)) return pick;
        const index = pick?.handIndex;
        if (!Number.isInteger(index) || index < 0 || index >= handCount) throw new Error('手牌位置无效');
        return target.hand[index];
      });
      if (new Set(chosen).size !== chosen.length) throw new Error('不能重复选牌');
      return chosen;
    }

    *take(p, target, name, optional = false) {
      const visible = name==='背刺' ? [...target.gear,...target.delays].filter(c=>!virtualCopy(c)) :
        name==='夺果' ? target.gear.filter(c=>!virtualCopy(c)) :
        name==='龙爪' || name==='寒冰剑' ? target.gear.slice() : [...target.gear, ...target.delays];
      const gain = !['拆营','寒冰剑','藏子','龙爪'].includes(name);
      const chosen = yield* this.chooseTargetCards(p,target,name,visible,gain ? '获得' : '弃置',optional,name==='互市' ? 2 : 1);
      if (!chosen.length) return false;
      // Public intent depends on what was actually removed, never on a hidden face.
      if (['拆营','夺粮','互市','隐居','夺果'].includes(name) && !this.quietPlay) {
        const impact=chosen.reduce((sum,c)=>sum+(target.hand.includes(c) ? 2 :
          this.concealed.has(c) ? 0 : loss(this,p,target,c)),0);
        if (impact) this.signal(p,target,impact<0);
      }
      if (!gain) {
        yield* this.drop(target,chosen,{by:p});
        return chosen.length;
      }
      const lostHand=chosen.some(c=>target.hand.includes(c));
      const gear = chosen.filter(c=>target.gear.includes(c));
      const gained=[];
      for (const card of chosen) {
        const zone = target.hand.includes(card) ? target.hand : gear.includes(card) ? target.gear : target.delays;
        remove(zone,card);
        if (!virtualCopy(card)) gained.push(this.physical(card));
      }
      p.hand.push(...gained);
      for (const c of gear) yield* this.lostGear(target,c,p);
      for (const card of chosen) {
        // A visible choice need not be a public transfer. Never put the
        // stolen face into the motion cue, log or replay for 顺手牵羊.
        if (virtualCopy(card)) {
          yield this.event(target.name+' 的虚拟牌被移除',target);
          continue;
        }
        const hand = !visible.includes(card);
        const hidden = hand || name==='夺粮';
        const label = hand ? '一张手牌' : hidden ? '一张牌' : `「${cardName(card.name)}」`;
        yield this.event(`${p.name} 获得了${target.name}的${label}`,target,hidden ? null : card,moveCue(target,p));
      }
      if (gained.length) yield* this.afterHandGain(p,gained);
      if (lostHand) yield* this.offerFreedom(target);
      return name==='夺果' ? gained[0] : gained.length;
    }

    *strike(p,q,name,n,card,soleTarget = true,unanswerable=false,dodges=1,confirmed=false,enhanced=false,redirected=false) {
      if (!confirmed && (yield* this.avoidCard(q,p,name))) return;
      const ignore = card?.ignoreDefense || enhanced || ignoresSlashArmor(p);
      const element = cards[name].attack;
      if (has(p,'雌雄双股剑') && oppositeGender(p,q) &&
          (yield* this.confirm(p,'雌雄双股剑','令对方弃一张手牌或让你摸一张牌？'))) {
        const card = yield* this.choose(q,this.equipmentName(p,'雌雄双股剑',q),'弃一张手牌，否则让对方摸一张。',q.hand,cheap(this,q,q.hand),true);
        if (card) yield* this.drop(q,[card]);
        else yield* this.drawCards(p,1);
      }
      if (!p.alive || !q.alive || this.winner) return;
      const blocker=!ignore && this.slashBlocker(p,q,name,this.suit(p,card));
      if (blocker) {
        yield this.event(`${q.name} 的${this.equipmentName(q,blocker.name)}挡下${this.quietFor() ? '暗牌' : '「'+cardName(name)+'」'}`,q,null,{kind:'status',label:'抵挡'});
        return;
      }
      if (!ignore && has(q,'女装') && q.gender === '男' && (yield* this.judge(q,'女装',c => !red(c)))) n++;
      if (!q.alive || this.winner) return;
      let dodged = !unanswerable;
      for (let i=1; dodged && i<=dodges; i++) {
        const progress=dodges>1 ? '，秋水 · 请使用第 '+i+'/'+dodges+' 张【闪】' : '';
        dodged = yield* this.reply(q,'闪',`${p.name} 对你使用「${cardName(name)}」`+progress,p,
          {ignore,useDodge:true,slashPower:n,coexistHit:card?.coexistTarget===q,...(this.quietFor(q) ? {element:null} : {element,slash:name})});
        if (!q.alive || this.winner) return;
      }
      if (dodged && name === '刺攻' && q.hand.length) {
        const cost = yield* this.choose(q,'刺攻','再弃一张手牌才能闪避，放弃则受到伤害。',q.hand,cheap(this,q,q.hand),true);
        if (cost) yield* this.drop(q,[cost]);
        else dodged = false;
      }
      if (dodged && has(p,'贯石斧') && q.alive && !this.winner) {
        const w='贯石斧';
        const available = [...p.hand,...p.gear.filter(c => c.name !== w)];
        if (available.length >= 2) {
          const costs=available.slice().sort(byCost(this,p)).slice(0,2);
          const worth=costs.reduce((sum,c)=>sum+value(this,p,c),0)<=(q.hp<=n ? 14 : 7);
          const first = yield* this.choose(p,w,'弃两张其他牌使攻击命中，先选第一张。',available,worth ? costs[0] : null,true);
          if (first) {
            remove(available,first);
            const second = yield* this.choose(p,w,'请选择第二张牌。',available,cheap(this,p,available));
            yield* this.drop(p,[first,second]);
            dodged = false;
          }
        }
      }
      if (!q.alive || this.winner) return;
      if (dodged) {
        if (has(p,'青龙偃月刀') && p.alive) {
          // A weapon follow-up resolves its own dodge. Never reopen the original chain.
          if ((yield* this.forcedStrike(p,q,'可再攻击一次'+q.name))!==null) return 'pursued';
        }
        return 'dodged';
      }
      // A hit precedes damage prevention. Dodges and armor nullification returned above.
      if (card?.misledBy) {
        // Hit rewards precede prevention. Only HP damage below unlocks 悔意.
        if (p.alive) yield* this.drawCards(p,1,'蒙士');
        if (card.misledBy.alive && !this.winner) yield* this.drawCards(card.misledBy,1,'蒙士');
        if (!q.alive || this.winner) return;
      }
      if (has(p,'古锭刀') && !q.hand.length) n++;
      const dealt = yield* this.damage(q,p,n,element,{ignore,ice:has(p,'寒冰剑'),bow:has(p,'麒麟弓'),slash:name,redirected,misled:!!card?.misledBy,soleCard:soleTarget && name});
      if (!dealt) return;
      if (has(p,'倚天剑') && p.alive && p.hp < p.max && !this.winner) {
        const cost = yield* this.choose(p,'倚天剑','可弃一张手牌回复 1 点体力。',p.hand,cheap(this,p,p.hand),true);
        if (cost) {
          yield* this.drop(p,[cost]);
          if (p.alive) yield* this.heal(p);
        }
      }
      return true;
    }

    *boostSlash(p,targets,n) {
      const weapons=p.hand.filter(c=>cards[c.name].slot==='武器');
      const options=[];
      if (weapons.length) options.push('弃一张武器牌');
      if (p.hand.length>=2) options.push('弃两张手牌');
      if (!options.length) return false;
      const pair=p.hand.slice().sort(byCost(this,p)).slice(0,2);
      const blade=cheap(this,p,weapons);
      const target=targets[0];
      const budget=target.hp<=n+1 ? 8 : 5;
      const cost=pair.reduce((sum,c)=>sum+value(this,p,c),0);
      const prefer=blade && value(this,p,blade)<=budget ? '弃一张武器牌' :
        pair.length===2 && cost<=budget ? '弃两张手牌' : null;
      const suggested=threat(this,p,target)>0 && !this.visibleEffect(target,'白银狮子',p) ? prefer : null;
      const choice=yield* this.choose(p,'秋水','可令此【杀】伤害+1，需两张【闪】响应。只能弃手牌。',options,suggested,true);
      if (!choice) return false;
      const costs=choice==='弃一张武器牌'
        ? [yield* this.choose(p,'秋水','弃置手牌中的一张武器牌。',weapons,blade)]
        : yield* this.chooseMany(p,'秋水','选择两张手牌一起弃置。',p.hand.slice(),2,pair);
      yield* this.drop(p,costs,{message:p.name+' 发动【秋水】，此【杀】伤害+1，需两张【闪】'});
      return true;
    }

    *offerRubber(p,source,name,card,use) {
      if (!cards[name]?.attack || !p.alive || !p.skills.includes('橡胶') || !source || source===p ||
          this.rubberSources.get(source)?.has(p) || this.winner) return;
      // 各种【杀】共用首次机会。虚拟牌也算使用，但只能获得仍在结算中的实体【杀】。
      if (!this.rubberSources.has(source)) this.rubberSources.set(source,new Set());
      this.rubberSources.get(source).add(p);
      const material=use.material;
      if (!material || !attack(material)) return;
      const label=this.isHidden(card) || this.quietFor() ? '暗牌' : cardRef(material.name);
      p.hand.push(material);
      use.material=null;
      yield this.event(p.name+' 因【橡胶】获得'+label,p,null,moveCue(null,p));
      yield* this.afterHandGain(p,[material]);
    }

    canFlurry(p,q,c) {
      const name=this.playName(p,c);
      return !!cards[name].attack && !this.blockedHand(p,c) && this.canTarget(p,q,name,this.fromHand(p,c));
    }

    *flurry(p,q) {
      while (p.alive && q && this.canTakeDamage(q)) {
        const chase='再使用一张【杀】', lose='失去 1 点体力，造成 1 点伤害', discard='弃置 2 张牌，造成 1 点伤害';
        const options=[];
        const slashes=playable(p).filter(c=>this.canFlurry(p,q,c));
        const spear=has(p,'丈八蛇矛') && this.canTarget(p,q,'攻') && this.pairCards(p,'丈八蛇矛').length>=2;
        if (slashes.length || spear) options.push(chase);
        // Only the effective names in hand matter here, even if the Slash has no legal target.
        const pool=[...p.hand,...p.gear];
        if (!p.hand.some(c=>cards[this.playName(p,c)].attack)) {
          options.push(lose);
          if (pool.length>=2) options.push(discard);
        }
        if (!options.length) return;
        const pair=options.includes(discard) ? pool.slice().sort(byCost(this,p)).slice(0,2) : [];
        const safePair=pair.length===2 && !pair.some(c=>this.handPoison(p,c));
        const canHit=spear || slashes.some(c=>effectiveFollowUp(this,p,q,c,true));
        const suggested=threat(this,p,q)<=0 ? null : canHit ? chase :
          safePair && (p.hp<=2 || value(this,p,pair[1])<=3) ? discard :
          p.hp>1 && options.includes(lose) ? lose : null;
        const action=yield* this.choose(p,'乱打','对'+q.name+'使用的【杀】未造成伤害。',options,suggested,true);
        if (!action) return;
        if (action!==chase) {
          if (action===lose) yield* this.loseHp(p,1,'乱打');
          else {
            const costs=yield* this.chooseMany(p,'乱打','弃置两张牌，可选手牌或装备牌。',pool,2,pair,true);
            if (!costs.length) return;
            yield* this.drop(p,costs,{message:p.name+' 发动【乱打】，弃置两张牌'});
          }
          if (this.canTakeDamage(q)) {
            const cue=this.quietFor() ? undefined : {...useCue(p,[q]),skill:'乱打'};
            yield this.event(p.name+' 发动【乱打】，对'+q.name+'造成 1 点伤害',q,null,cue);
            yield* this.damage(q,p);
          }
          return;
        }
        q=yield* this.forcedStrike(p,q,'【乱打】继续对'+q.name+'使用【杀】',{flurry:true});
      }
    }

    // 借刀、青龙指定的首目标不能替换。额外目标仍须符合这张杀的选人条件。
    *extraSlashTargets(p,primary,name,context) {
      const targets=[primary];
      if (!p.skills.includes('屠戮') && (context.flurry || !(context.slashLimit>1))) return targets;
      const {material,fromHand,mode,slashSuit}=context;
      const enhanced=this.nativeFire(p,material);
      const freeRange=enhanced || mode==='垂击' ||
        (fromHand && (this.openDoor===p || p.skills.includes('跳跃') ||
          (slashSuit==='♣' && (p.skills.includes('花魁') || p.skills.includes('花童')))));
      const options=this.living.filter(t=>t!==p && t!==primary && this.canTarget(p,t,name,fromHand) &&
        (freeRange || this.unlimitedReach(p,t) || this.inAttackRange(p,t)));
      if (!options.length) return targets;
      if (p.skills.includes('屠戮') && (context.flurry || context.slashLimit<=1))
        return targets.concat(yield* this.slaughter(p,name,primary,options,fromHand));
      const count=Math.min(context.slashLimit-1,options.length);
      const best=options.filter(t=>threat(this,p,t)>0 && (enhanced || !this.slashBlocker(p,t,name,slashSuit,true)))
        .sort((a,b)=>threat(this,p,b)-threat(this,p,a) || a.hp-b.hp).slice(0,count);
      const extra=yield* this.chooseMany(p,context.borrowed?'借刀杀人':'青龙偃月刀',
        `已指定${primary.name}，可为此${cardRef(name)}追加至多 ${count} 名目标。`,
        options,count,best.length ? best : null,true,1);
      if (!extra.length && p.skills.includes('屠戮')) return targets.concat(yield* this.slaughter(p,name,primary,options,fromHand));
      return targets.concat(extra);
    }

    // A forced Slash uses the same target and card-movement rules as one played normally.
    *forcedStrike(p,q,reason,options={}) {
      if (protectedByRest(p,q)) return null;
      const context={forced:true,resolveSlash:true,...options};
      const c=yield* this.reply(p,'攻',reason,q,context);
      if (!c) return null;
      if (context.cancelledTargets) {
        this.attackPower(p);
        yield* this.moveToDiscard([context.material],p);
        if (context.fromHand) yield* this.rampage(p,c.timeCost || c);
        return false;
      }
      const name=context.slashName || this.playName(p,c);
      const targets=context.targets || [q];
      const exempt=context.fromHand ? yield* this.reflected(p,name,targets) : [];
      if (context.flurry) this.record(p.name+' 发动【乱打】，追击'+targets[0].name);
      const hit=yield* this.attackTargets(p,targets,name,this.attackPower(p),c,context.unanswerable,exempt,context);
      if (context.fromHand) yield* this.rampage(p,c.timeCost || c);
      return context.flurry ? context.nextFlurry : hit;
    }

    *skyFlood(p,targets) {
      for (const t of targets) {
        if (!p.alive || this.winner || !p.skills.includes('天洪')) break;
        if (t===p || !t.alive || t.resting) continue;
        const prompt='你用【杀】指定了'+t.name+'。是否判定？若为黑色，其获得一枚“雨”标记。';
        if (!(yield* this.confirm(p,'天洪',prompt,threat(this,p,t)>0))) continue;
        if (!(yield* this.judge(p,'天洪',c=>black(c.suit),null,t)) || !t.alive || this.winner) continue;
        t.rainMarks++;
        yield this.event(t.name+' 因【天洪】获得一枚“雨”标记',t,null,
          {kind:'status',label:'雨 +1',skill:'天洪',...(!this.quietFor() ? {sender:p.id} : {})});
      }
    }
    *attackTargets(p,targets,name,n,card,unanswerable=false,exempt=[],use={}) {
      // Forced and skill-generated attacks enter here directly. A normal play was judged before target effects.
      if (!use.fromPlay && !use.resolveSlash && targets.length===1 && p.skills.includes('屠戮')) {
        const extra=yield* this.slaughter(p,name,targets[0]);
        if (extra) targets=targets.concat(extra);
      }
      const life=use.resolveSlash ? use.lifeReturn : !use.fromPlay && this.takeLifeReturn(p);
      if (life) unanswerable=true;
      if (!use.fromPlay && (yield* this.yamataFails(p))) {
        if (use.material) yield* this.moveToDiscard([use.material],p);
        return false;
      }
      if (life==='改') yield* this.sealLockedSkills(targets);
      if (name==='攻' && p.skills.includes('火拳')) name='炎攻';
      // Only the winning 义愤 counterattack gets 火拳. The reverse Slash is unchanged.
      const enhanced=use.indignantWin && p.skills.includes('火拳') ||
        !use.converted && this.nativeFire(p,use.material);
      if (enhanced) {
        n++;
        if (!this.quietFor()) this.record(p.name+' 因【火拳】无视防具，伤害 +1');
      }
      if (name === '攻' && has(p,'朱雀羽扇') &&
          (yield* this.confirm(p,'朱雀羽扇','将本次普通【杀】转为火【杀】？',
            !targets.some(t=>burnsAlly(this,p,t,'炎攻') || (shadowRisk(t) && threat(this,p,t)<=0))))) name = '炎攻';
      // Target designation precedes 求援, defensive skills and all responses, even on a miss.
      if (cards[name]?.attack && p.skills.includes('天洪')) yield* this.skyFlood(p,targets);
      if (p.skills.includes('暗水')) {
        for (const t of targets) {
          if (!t.alive || t.darkWaterSkills || !t.tags.includes('能力者')) continue;
          t.darkWaterSkills=t.tankSkills || t.skills;
          t.skills=[];
          yield this.event(p.name+' 发动【暗水】，'+t.name+'的所有技能失效直到本回合结束',t,null,{kind:'status',label:'暗水',ownerName:p.name});
          if (t.darkWaterSkills.includes('试炼')) yield* this.checkTrial();
        }
      }
      const dismissal=yield* this.designateCard(p,targets,use.material);
      if (this.winner || (targets.length===1 && !targets[0].alive)) {
        if (use.material) yield* this.moveToDiscard([use.material],p);
        yield* this.dismiss(p,dismissal);
        return false;
      }
      if (card?.backstab) {
        const target=targets[0];
        yield* this.take(p,target,'背刺');
        if (!target.alive || this.winner) {
          yield* this.dismiss(p,dismissal);
          return false;
        }
      }
      const appeal=targets.length===1 && !exempt.includes(targets[0]) &&
        (yield* this.offerAppeal(targets[0],p,name));
      if (appeal) targets=[appeal.target];
      let hit=false;
      // Confirm every target before the first hit. A physical Slash can only move once.
      for (const q of targets) {
        yield* this.offerRubber(q,p,name,card,use);
        if (!exempt.includes(q) && q.alive && !this.winner && (yield* this.avoidCard(q,p,name))) exempt.push(q);
      }
      const boosted=!this.winner && targets.some(q=>!exempt.includes(q)) &&
        weapon(p)==='秋水' && (yield* this.boostSlash(p,targets,n));
      const undamaged=[];
      let missed=false;
      for (const q of this.order(p)) {
        if (this.winner || (boosted && !p.alive)) break;
        if (!targets.includes(q) || (appeal ? protectedByRest(p,q) : !this.canTarget(p,q,name))) continue;
        let result;
        if (!exempt.includes(q)) {
          // A mandatory attack ordered by the recipient reveals no hostility.
          if (card?.coexistTarget!==q) this.signal(p,q,false);
          result=yield* this.strike(p,q,name,n+Number(boosted),card,targets.length===1,unanswerable,boosted ? 2 : 1,true,enhanced,!!appeal);
        }
        if (result===true) hit=true;
        else {
          missed=true;
          // 青龙已另行结算追击，不能再用前一张被闪的【杀】开启第二轮。
          if (result!=='pursued') undamaged.push(q);
        }
      }
      if (appeal) yield* this.finishAppeal(appeal,hit);
      if (use.material) yield* this.moveToDiscard([use.material],p);
      yield* this.dismiss(p,dismissal);
      if (p.skills.includes('乱打') && !(this.playEnded && p===this.active)) {
        // 追击只指定一人，遇到反射、求援时跟随最终目标。多目标按结算顺序分别询问。
        if (use.flurry) use.nextFlurry=undamaged[0];
        else for (const q of undamaged) yield* this.flurry(p,q);
      }
      return !missed;
    }

    *benevolence(p,name,targets) {
      const allies=targets.filter(t=>threat(this,p,t)<0);
      const danger=t=>(t===this.lord && t.hp===1 ? 10 : 0)-t.hp-Math.min(3,t.hand.length)*.3;
      const best=allies.sort((a,b)=>danger(b)-danger(a))[0];
      const spared=yield* this.chooseSkillTarget(p,'仁义','选择一名角色，令其不成为' + cardRef(name) + '的目标。',targets,best || null,true);
      if (!spared) return targets;
      yield this.event(p.name+' 发动【仁义】，取消对'+spared.name+'的指定',spared,null,{kind:'status',label:'仁义'});
      return targets.filter(t=>t!==spared);
    }

    *offerVines(p) {
      if (!p.skills.includes('蔓生')) return;
      const seats=this.order(p);
      // A resting seat is still alive. A character who lost their faction adds none.
      const count=Math.max(0,new Set(seats.map(t=>t.faction).filter(Boolean)).size-1);
      const options=this.skillRecipients(p,seats).filter(t=>t!==p);
      if (!count || count>options.length || (!this.pile.length && !this.discard.length)) return;
      const reason='选择 '+count+' 名其他角色，亮出牌堆顶 '+seats.length+' 张牌。从你的下家开始按座次各选一张，剩余牌弃置。';
      const chosen=yield* this.chooseMany(p,'蔓生',reason,options,count,vineTargets(this,p,options,count),true);
      if (!chosen.length) return;
      const targets=seats.filter(t=>chosen.includes(t));
      yield this.event(p.name+' 发动【蔓生】，指定'+targets.map(t=>t.name).join('、'),p,null,{...useCue(p,targets),skill:'蔓生'});
      const exempt=yield* this.reflected(p,'蔓生',targets,()=>true);
      if (this.winner) return;
      const outerHarvest=this.harvest;
      const pool=yield* this.revealHarvest(p,'蔓生',seats.length);
      for (const t of targets) {
        if (this.winner || !pool.length) break;
        if (!t.alive || protectedByRest(p,t) || exempt.includes(t)) continue;
        if (count<options.length && chosen.includes(t)) this.signal(p,t,true);
        yield* this.pickHarvest(t,'蔓生',pool);
      }
      this.harvest=outerHarvest;
      if (pool.length) {
        this.record('【蔓生】剩余 '+pool.length+' 张牌进入弃牌堆',null,p,null,pool);
        yield* this.discardCards(pool);
      }
    }
    *revealHarvest(p,name,count) {
      const pool=[];
      while (pool.length<count) {
        const card=this.top();
        if (!card) break;
        pool.push(card);
      }
      // Keep the reveal order stable while the legal choices shrink.
      this.harvest=new Map(pool.map(c=>[c,null]));
      if (name==='蔓生') this.harvest.title=name;
      if (this.quietPlay) for (const c of pool) this.conceal(c);
      const reveal=this.quietFor() ? '静 · 分配 '+pool.length+' 张暗牌' : cardName(name)+'亮出 '+pool.map(cardLabel).join('、');
      yield this.event(reveal,p);
      return pool;
    }
    *pickHarvest(t,name,pool) {
      if (!pool.length) return;
      const score=c=>harvestValue(this,t,t,c);
      const best=this.quietFor(t) ? pool[0] : pool.slice().sort((a,b)=>score(b)-score(a))[0];
      const choice=yield* this.choose(t,name,'选一张牌加入手牌。',pool,best);
      t.hand.push(remove(pool,choice));
      this.harvest.set(choice,t);
      yield this.event(t.name+' 取得「'+cardName(choice.name)+'」',t,choice,moveCue(null,t));
      yield* this.afterHandGain(t,[choice]);
    }
    *mass(p,name,targets,eligible = this.massTargets(p,name,targets),unanswerable=false,exempt=[]) {
      const def = cards[name];
      eligible=eligible.filter(t=>!protectedByRest(p,t));
      const appeal=def.replyWith && eligible.length===1 && !exempt.includes(eligible[0]) &&
        (yield* this.offerAppeal(eligible[0],p,name));
      if (appeal) eligible=[appeal.target];
      let dealt=false;
      // Confirm targets before revealing the harvest. Preserve the original target count.
      for (const t of eligible) {
        if (!exempt.includes(t) && (yield* this.avoidCard(t,p,name))) exempt.push(t);
        if (this.winner) return;
      }
      const outerHarvest=this.harvest;
      const pool=name==='分粮' ? yield* this.revealHarvest(p,name,eligible.length) : [];
      // Each trick gets its own opt-outs, shared across targets and counterspells only.
      const skipped = eligible.length>1 ? new Set() : null;
      for (const t of this.order(p)) {
        if (this.winner) break;
        if (!t.alive || protectedByRest(p,t) || !eligible.includes(t) || exempt.includes(t)) continue;
        // 桃园结义指定所有合法角色，结算时才跳过未受伤者。
        if (name==='休整' && t.hp>=t.max) continue;
        if (def.replyWith && has(t,'藤甲')) {
          yield this.event(t.name+' 的'+this.equipmentName(t,'藤甲')+'挡下'+(this.quietFor() ? '暗牌' : cardRef(name)),t);
          continue;
        }
        if (!unanswerable && (yield* this.cancel(name,t,null,p,skipped))) continue;
        if (name === '连营') {
          if (!t.linked && t.skills.includes('佛陀')) {
            yield this.event(t.name+' 因【佛陀】不能被横置',t);
            continue;
          }
          if (!t.linked && (yield* this.protectCrew(t,'横置'))) continue;
          t.linked = !t.linked;
          yield this.event(`${t.name} ${t.linked ? '进入' : '解除'}连环状态`,t,null,{kind:'status',label:t.linked ? '连环' : '解除'});
          if (t.linked) {
            for (const owner of this.living) {
              if (owner.alive && !this.winner && owner.skills.includes('黒槛')) yield* this.drawCards(owner,1,'黒槛',{skill:'黒槛',linkedSeat:t.id});
            }
          }
        } else if (name === '休整') {
          yield* this.heal(t,p);
        } else if (name === '分粮') {
          yield* this.pickHarvest(t,name,pool);
        } else if (unanswerable || !(yield* this.reply(t,def.replyWith,`${p.name} 使用「${cardName(name)}」，将造成 1 点伤害`,p))) {
          dealt=yield* this.damage(t,p,1,'普通',{trick:true,redirected:!!appeal,soleCard:eligible.length===1 && name});
        }
      }
      if (appeal) yield* this.finishAppeal(appeal,dealt);
      if (name === '分粮') this.harvest = outerHarvest;
      if (pool.length) this.record(`剩余 ${pool.length} 张牌进入弃牌堆`,null,p,null,pool);
      yield* this.discardCards(pool);
    }

    *single(p,q,name,victim,soleTarget = true,skipped=null,unanswerable=false,modified=false) {
      const appeal=soleTarget && damageTricks.has(name) && (yield* this.offerAppeal(q,p,name));
      const target=appeal ? appeal.target : q;
      const dealt=(!target || target.alive) && !this.winner &&
        (yield* this.resolveSingle(p,target,name,victim,soleTarget,skipped,unanswerable,!!appeal,modified));
      if (appeal) yield* this.finishAppeal(appeal,dealt);
    }

    *resolveSingle(p,q,name,victim,soleTarget,skipped,unanswerable,redirected=false,modified=false) {
      const recipient = q || p;
      if (yield* this.avoidCard(recipient,p,name)) return;
      if (q && !['拆营','夺粮','互市'].includes(name)) this.signal(p,q,['解毒','整军','易装','生命归还'].includes(name));
      // 庸医 triggers on use. 无懈可击 only cancels the trick's effects on the target.
      const diagnosis = name==='解毒' ? yield* this.diagnose(p,recipient) : null;
      if (!unanswerable && (yield* this.cancel(name,recipient,null,p,skipped))) return;
      switch (name) {
        case '生命归还':
          recipient.lifeReturn=modified ? '改' : '普通';
          yield this.event(recipient.name+' 的下一张牌无距离限制且不能被响应'+
            (modified?'，并令目标的锁定技失效至用牌回合结束':''),recipient,null,{kind:'status',label:'生命归还'});
          break;
        case '整军':
          yield* this.drawCards(recipient,2);
          break;
        case '单挑': {
          let [one,two] = [q,p];
          // Two 再生 holders can reclaim the same physical Slash indefinitely.
          const played=new Map([[p,new Set()],[q,new Set()]]);
          while (!unanswerable) {
            const duelHistory=played.get(one);
            const answer=yield* this.reply(one,'攻',`与${two.name}决斗，需打出一张杀`,two,{duelHistory});
            if (!answer) break;
            if (!answer.writing) duelHistory.add(answer.timeCost || answer);
            [one,two] = [two,one];
          }
          return yield* this.damage(one,two,1,'普通',{trick:true,redirected:redirected && one===q,soleCard:soleTarget && one===q && name});
        }
        case '拆营': case '夺粮':
          yield* this.take(p,q,name);
          break;
        case '借势': {
          const hit = unanswerable ? null : yield* this.forcedStrike(q,victim,'攻击'+victim.name+'，或把武器交给'+p.name,{borrowed:true});
          if (hit===null && q.alive && weapon(q)) {
            const c = yield* this.chooseWeapon(p,q,'借势');
            if (!c) break;
            remove(q.gear,c);
            if (virtualCopy(c)) {
              yield this.event(q.name+' 的虚拟武器被移除',q);
              break;
            }
            const received=this.physical(c);
            p.hand.push(received);
            yield this.event(`${q.name} 将「${cardName(c.name)}」交给${p.name}`,p,c,moveCue(q,p));
            yield* this.afterHandGain(p,[received]);
          }
          break;
        }
        case '火计': {
          const shown = yield* this.choose(q,name,'请展示一张手牌。',q.hand);
          if (!shown) return;
          yield this.event(`${q.name} 展示 ${cardLabel(shown)}`,q,shown,{...useCue(q,[]),reveal:true});
          const blind = this.quietPlay && !this.hasSilence(q);
          const suit = this.suit(q,shown);
          const matching = blind ? p.hand : p.hand.filter(c => this.suit(p,c)===suit);
          const cost = yield* this.choose(p,name,blind ? '对方展示暗牌。可弃一张牌，花色相同才造成火伤害。' : '可弃一张 '+suit+' 对'+q.name+'造成火伤害。',matching,cheap(this,p,matching),true);
          if (cost) {
            yield* this.drop(p,[cost]);
            if (this.suit(p,cost)===suit) return yield* this.damage(q,p,1,'火',{trick:true,redirected,soleCard:soleTarget && name});
          }
          break;
        }
        case '解毒': {
          yield* this.recoverFromCard(p,q,diagnosis);
          if (!q.alive || this.winner) break;
          const poisons = q.hand.filter(c => this.handPoison(q,c));
          const c = yield* this.choose(q,name,'可安全弃一张毒。',poisons,poisons[0],true);
          if (c) {
            yield* this.discardCards([remove(q.hand,c)],q);
            yield* this.collectShadows(2,q);
            yield* this.offerFreedom(q);
            yield this.event(`${q.name} 安全弃置「${cardLabel(c)}」`,q,c);
          }
          break;
        }
        case '易装': {
          const pool = [...recipient.hand,...recipient.gear], costs = [];
          while (pool.length && costs.length<2) {
            const optional=costs.length>0;
            const candidates=optional ? pool.filter(c=>canSpareForBloom(this,recipient,c)) : pool;
            const prompt=optional ? '可再弃一张牌，放弃则只弃第一张。' : '弃置一至两张手牌或装备区里的牌。请选第一张。';
            const c=yield* this.choose(recipient,name,prompt,pool,cheap(this,recipient,candidates) || null,optional);
            if (!c) break;
            costs.push(remove(pool,c));
          }
          if (costs.length) {
            yield* this.drop(recipient,costs);
            const extra = costs.some(c => cards[c.name].slot);
            if (recipient.alive && !this.winner) yield* this.drawCards(recipient,costs.length + Number(extra));
          }
          break;
        }
        case '互市': {
          // An inserted 背刺 can take a newly gained card before the return step.
          const taken = yield* this.take(p,q,name);
          const pool = this.transferable(p);
          const count = Math.min(taken,pool.length);
          if (!count || !q.alive || !p.alive || this.winner) break;
          const suggested = pool.slice().sort(byTransfer(this,p,q)).slice(0,count);
          const give = yield* this.chooseMany(p,cardName(name),`选择 ${count} 张手牌或装备区里的牌交给${q.name}。`,pool,count,suggested);
          yield* this.giveCards(p,q,give,`${p.name} 交还了 ${count} 张牌`);
          break;
        }
        case '索贡': {
          const [shown] = yield* this.chooseTargetCards(p,q,name,[],'展示');
          if (!shown) break;
          yield this.event(`${p.name} 展示了${q.name}的 ${cardLabel(shown)}`,q,shown,useCue(p,[q]));
          const valuable=cards[shown.name].slot && transferCost(this,q,p,shown)>=9;
          const choice = yield* this.choose(q,name,'展示的牌为 '+cardLabel(shown),['交出此牌','承受伤害'],
            valuable && q.hp>2 && threat(this,q,p)>0 ? '承受伤害' : '交出此牌');
          if (choice === '交出此牌') {
            // Showing a hand card and then giving it is separate from a face-up 赠予.
            yield* this.giveCard(q,p,shown,cardName(name));
          } else return yield* this.damage(q,p,1,'普通',{trick:true,redirected,soleCard:soleTarget && name});
          break;
        }
        default: throw new Error('缺少牌效 '+name);
      }
    }

    // Resolve one use with two recipients. Only the first receives the original.
    // The second card has no id, material, suit, rank, gift flag, buds or cargo.
    *coexistDelay(p,card,name,extra,reflectable,life,virtual,unanswerable,first=p,skill='共处') {
      const targets=[first,extra];
      let pending=!virtual;
      try {
        const exempt=reflectable ? yield* this.reflected(p,name,targets,()=>false) : [];
        if (life==='改' && !this.winner) yield* this.sealLockedSkills(targets);
        yield* this.designateCard(p,targets);
        for (const t of targets) {
          if (this.winner) return;
          if (!t.alive || exempt.includes(t)) continue;
          if (t!==p && (!this.canTarget(p,t,name,reflectable) || (yield* this.avoidCard(t,p,name)))) continue;
          if (!t.alive || this.winner) continue;
          const copy = t===first ? card : {name,coexistCopy:true,rank:'',suit:'',pack:skill};
          if (t.delays.some(d=>d.name===name)) continue;
          if (t!==p && ['围城','断粮'].includes(name) && (yield* this.protectCrew(t,name))) continue;
          if (!t.alive || this.winner) continue;
          if (t===first) pending=false;
          if (t!==p) this.signal(p,t,false);
          if (this.quietPlay) this.conceal(copy);
          if (unanswerable) this.unanswerableDelays.add(copy);
          else this.unanswerableDelays.delete(copy);
          t.delays.push(copy);
          if (t===extra)
            yield this.event(t.name+' 因【'+skill+'】获得虚拟'+(this.quietPlay?'暗牌':cardRef(name)),t,copy,moveCue(p,t));
        }
      } finally {
        if (pending) yield* this.moveToDiscard([this.physical(card)],p);
      }
    }

    *play(p, card, targets, mode, origin) {
      // A resolved hand card may already have returned to its owner. Track the use, not its final zone.
      const rampage=p.skills.includes('暴走') ? {} : null;
      const result=yield* this.resolveCard(p,card,targets,mode,origin,rampage);
      if (rampage?.card) yield* this.rampage(p,rampage.card);
      return result;
    }
    *resolveCard(p, card, targets, mode, origin, rampage) {
      if (mode==='牛鬼' && (!this.canRecastPoison(p,card) || targets.length)) throw new Error('不能重铸此牌');
      const moon=origin==='月神';
      let q = targets[0];
      if (!mode && this.asDodge(p,card)) throw new Error('自陨后的桃和酒只能视为闪');
      // The second seat of 借刀杀人 is a Slash target, not a trick target.
      const fire=origin==='fire';
      const cage = !fire && !mode && this.cageName(p,card);
      const targeting = fire ? '炎攻' : mode ? null : cage || card.name;
      if (cage && !validTargets(this.plan(p,card,mode,{fruit:origin}),targets)) throw new Error('羽槛转化后的目标无效');
      // 服毒 uses the hand card on its owner. Only its virtual Peach targets the chosen seat.
      const fromHand=this.fromHand(p,card,mode) && targeting!=='毒';
      for (const [i,t] of targets.entries()) {
        const victim=targeting==='借势' && i===1;
        if (!this.canTarget(p,t,victim ? '攻' : targeting,fromHand && !victim)) throw new Error('不能指定该角色');
      }
      if (targeting==='落雷' && !q && this.bindingBlocks(p,targeting)) throw new Error('没有判定区');
      if (targeting === '借势' && !validTargets(this.plan(p,card),targets))
        throw new Error('借刀杀人需要依次指定持武器的其他角色和其能攻击的角色');
      this.concealed.delete(card);
      if (mode === '木牛流马') return yield* this.store(p,card);
      if (mode === '赠予' || mode === '信鸽') {
        yield* this.send(p,card,q,mode);
        return;
      }
      const paired = pairedMode(mode);
      if (paired && !validTargets(this.plan(p,card,mode),targets)) throw new Error('不能用这两张牌发动'+mode);
      const virtual = paired || !!card.skillUse || !!card.freedom || virtualCopy(card);
      const material=card.delayCost || card;
      const reflectable = fromHand || mode==='铁拳' || mode==='垂击' || card.pack==='侠盗';
      let holders;
      if (reflectable && targeting==='借势') {
        const plan=this.plan(p,card);
        holders=plan.targets.filter(t=>plan.victims.get(t)?.includes(targets[1]));
      }
      const bartend = mode==='酒保' || mode==='饮酒';
      if (bartend && (!this.canBartend(p,card) || !validTargets(this.plan(p,card,mode),targets)))
        throw new Error('不能以'+mode+'使用此牌');
      const goldWine = mode==='存金';
      if (goldWine && !validTargets(this.plan(p,card,mode),targets)) throw new Error('不能以存金使用此牌');
      const wine = bartend || goldWine || targeting==='酒';
      if (targeting==='毒') {
        if (!validTargets(this.plan(p,card),targets)) throw new Error('服毒需要一名合法目标');
        q=yield* this.retarget(p,'服毒',q,null,true,card);
        if (!p.alive || !q.alive || this.winner || !playable(p).includes(card)) return;
        if (rampage && p.hand.includes(card)) rampage.card=card;
        return yield* this.dose(p,card,q);
      }
      if (wine && !q && !this.canTarget(p,p)) return;
      const converted = wine && this.wineAsPeach(p);
      const name = fire ? '炎攻' : converted ? '药' : this.playName(p,card,mode);
      const def = cards[name];
      const edge=name==='刺攻' && swordHands.has(card);
      let second,secondVictim;
      const borrowed=name==='借势';
      if (p.skills.includes('屠戮') && !def.slot && !def.replyWith && !['休整','分粮'].includes(name) &&
          mode!=='牛鬼' && (name!=='连营' || q) && (borrowed || targets.length<=1)) {
        const plan=this.plan(p,card,mode,{moon,fruit:origin});
        const pool=['药','酒','整军','易装','生命归还','落雷'].includes(name) ? null : plan.targets;
        second=yield* this.slaughter(p,name,q || p,pool,fromHand);
        if (second && borrowed) {
          const choices=plan.victims.get(second);
          secondVictim=yield* this.choose(p,'屠戮','选择'+second.name+'使用【杀】的目标。',choices,
            choices.slice().sort((a,b)=>threat(this,p,b)-threat(this,p,a))[0]);
        }
      }
      // 按声明时的手牌和目标判断，混选非 Room 目标仍计次。
      const countUse=(def.attack || name==='酒') && !this.skipsUseCount(p,card,fromHand,second ? targets.concat(second) : targets,origin);
      const recast = mode==='牛鬼' || (name==='连营' && !q);
      if ((this.blockedHand(p,material) && !(recast && (p.resting || this.negative===p))) || (name==='药' && this.marshalBlocks(p))) throw new Error('不能使用此牌');
      if (paired) {
        card = yield* this.pairedSlash(p,card,targets,mode);
        if (!card || !p.alive || this.winner) return;
      } else if (!moon && !card.swordCost && !virtual && (!card.delayCost || fromHand)) this.spendCard(p,material,!recast && name);
      if (rampage && fromHand && !recast) rampage.card=card.timeCost || material;
      const modified=name==='生命归还' && p.skills.includes('归还');
      const life=!recast && this.takeLifeReturn(p);
      // 成功用牌就占用次数，后续被取消、转移或防止也不退回。
      if (countUse) {
        if (def.attack) this.attacks++;
        else p.drank=true;
      }
      const named=second ? [q || p,second] : targets;
      const uses = named.length ? `对${named.map(t => t.name).join('、')}` : '';
      const label = fire ? cardName(card.name)+'（夺果，视为火杀）' :
        name==='炎攻' && card.name!=='炎攻' && p.skills.includes('火拳') ? cardName(card.name)+'（火拳，视为火杀）' :
        goldWine ? cardName(card.name)+'（存金，视为酒）' :
        bartend ? cardName(card.name)+'（'+this.wineSkill(p)+'，视为酒）' :
        cage && card.name!==name ? cardName(card.name)+'（羽槛，视为'+cardName(name)+'）' :
        converted ? '酒（视为桃）' : !virtual && this.combatPeach(p,card)
        ? `桃（视为${cardName(name)}）` : cardName(name);
      const announce = recast ? p.name+' 重铸「'+label+'」' : name === '借势' ? `${p.name} 使用「借刀杀人」，令${q.name}对${targets[1].name}使用【杀】` :
        `${p.name} ${uses}使用「${label}」`;
      // Borrowed Sword's victim is the target of the subsequent attack, not the trick.
      let recipients = def.replyWith || ['分粮','休整'].includes(name) ? this.massTargets(p,name,[],fromHand) :
        name==='借势' ? [q] : !q && ['药','酒','整军','易装','生命归还'].includes(name) ? [p] : targets;
      if (second) recipients=recipients.concat(second);
      // 仁义 removes a target before reflection and sole-target checks.
      if (def.replyWith && p.skills.includes('仁义')) recipients=yield* this.benevolence(p,name,recipients);
      const cue=def.attack ? attackCue(p,recipients,name,null,mode) : useCue(p,recipients);
      if (card.delaySkill==='禁锢') cue.skill='禁锢';
      if (edge) cue.sharpBlade=true;
      // 圆桌只在实际出牌时表现被拉近的远席，查询距离、预选目标均不产生事件。
      if (p.skills.includes('圆桌') && !moon && !this.quietFor() && (def.attack || ['夺粮','断粮','互市'].includes(name))) {
        const far=recipients.filter(t=>this.baseDistance(p,t,p.skills)>1 && this.distance(p,t)===1);
        if (far.length) cue.roundTable=far.map(t=>t.id);
      }
      if (cue.fireFist && !fire && !virtual && this.nativeFire(p,card.timeCost || card.delayCost || card.swordCost || card)) cue.fireFist='strong';
      if (moon && def.attack) cue.moon=true;
      if (mode==='牛鬼') cue.skill='牛鬼';
      if (card.freedom) cue.skill='自由';
      if (cage && card.name!==name) cue.cage=name;
      if (bartend && this.wineSkill(p)==='酒保') cue.skill='酒保';
      yield this.event((card.swordCost ? '【剑师】 · ' : moon ? '【月神】 · ' : card.delaySkill ? '【'+card.delaySkill+'】 · ' : card.timeCost ? '【时间】 · ' : card.skillUse || card.freedom || virtualCopy(card) ? card.pack+' · ' : '')+announce,q || p,paired ? null : edge ? {...card,name,label:'刺杀'} : card,cue);
      if (name==='生命归还') {
        for (const owner of this.living) {
          if (owner.alive && !this.winner && owner.skills.includes('归还')) yield* this.drawCards(owner,1,'归还');
        }
      }
      if (!recast) yield* this.cardTraits(p,card,fromHand);
      if (!virtual && !recast) yield* this.triggerCooking(p,card);
      if ((fire || bartend || card.timeCost || (card.delayCost && fromHand)) && (card.timeCost || material).name==='毒' && !this.concealed.has(card)) yield* this.poison(p,1);
      if (fromHand && !p.hand.length) yield* this.offerFreedom(p);
      if (this.winner || !p.alive || (!second && ((q && !q.alive && targets.length===1) || (borrowed && targets.some(t=>!t.alive))))) {
        if (!virtual) yield* this.moveToDiscard([this.physical(card)],p);
        return;
      }
      if (recast) {
        this.recastCards.add(card);
        yield* this.moveToDiscard([this.physical(card)],p);
        if (p.alive && !this.winner) yield* this.drawCards(p,1);
        return;
      }
      if (yield* this.yamataFails(p)) {
        // Don't let the bot loop on the same physical cards after a short reshuffle.
        if (!virtual && p.skills.includes('八岐')) this.yamataSpent.add(this.physical(card));
        if (def.attack) this.attackPower(p);
        if (!virtual) yield* this.moveToDiscard([this.physical(card)],p);
        return;
      }
      const buddha=!virtual && (yield* this.applyBuddha(p,card));
      const unanswerable=!!life || buddha;
      if (def.kind==='延时' && second)
        return yield* this.coexistDelay(p,card,name,second,reflectable,life,virtual,unanswerable,q || p,'屠戮');
      if (def.kind==='延时' && (!q || q===p) && p.skills.includes('共处')) {
        let extra;
        try {
          extra=yield* this.coexist(p,name,[p],fromHand);
        } finally {
          if (this.winner && !virtual) yield* this.moveToDiscard([this.physical(card)],p);
        }
        if (this.winner) return;
        if (extra) return yield* this.coexistDelay(p,card,name,extra,reflectable,life,virtual,unanswerable);
      }
      if (def.slot) {
        if (life==='改') yield* this.sealLockedSkills([p]);
        yield* this.designateCard(p,[p],virtual ? null : this.physical(card));
        if (!p.alive || this.winner) {
          if (!virtual) yield* this.moveToDiscard([this.physical(card)],p);
          return;
        }
        yield* this.equip(p,card,p,rampage?.card ? point(rampage.card) : 0);
        return;
      }
      if (def.kind === '延时') {
        if (reflectable) {
          const next=yield* this.retarget(p,name,q || p);
          if (next!==(q || p)) q=next;
        }
        if (life==='改') yield* this.sealLockedSkills([q || p]);
        const dismissal=yield* this.designateCard(p,[q || p],virtual ? null : this.physical(card));
        if (q) this.signal(p,q,false);
        if (this.winner || !(q || p).alive || (q && ((yield* this.avoidCard(q,p,name)) ||
            (['围城','断粮'].includes(name) && (yield* this.protectCrew(q,name)))))) {
          if (!virtual) yield* this.moveToDiscard([this.physical(card)],p);
        } else {
          if (unanswerable) this.unanswerableDelays.add(card);
          else this.unanswerableDelays.delete(card);
          (q || p).delays.push(card);
        }
        yield* this.dismiss(p,dismissal);
        return;
      }
      const extra = yield* this.coexist(p,name,recipients,fromHand);
      const resolved = extra ? [...recipients,extra] : recipients.slice();
      if (this.winner) {
        if (!virtual) yield* this.moveToDiscard([this.physical(card)],p);
        return;
      }
      let exempt=[];
      if (reflectable && resolved.length===1) {
        const next=yield* this.retarget(p,name,resolved[0],holders);
        if (next!==resolved[0]) {
          resolved[0]=q=next;
          targets=[next,...targets.slice(1)];
        }
      } else if (reflectable) {
        exempt=yield* this.reflected(p,name,resolved);
      }
      if (life==='改') yield* this.sealLockedSkills(resolved);
      if (def.attack) {
        const n = this.attackPower(p);
        const use={fromPlay:true,material:virtual ? null : this.physical(card),converted:fire};
        yield* this.attackTargets(p,resolved,name,n,card,unanswerable,exempt,use);
        return;
      }
      // A failed draw closes the generator immediately. The current non-persistent
      // card must still leave the resolution area, without starting a new prompt.
      let dismissal;
      try {
        dismissal=yield* this.designateCard(p,resolved);
        if (this.winner) return;
        if (name === '药') {
          for (const t of resolved) {
            if (!t.alive || this.winner || exempt.includes(t)) continue;
            if (yield* this.avoidCard(t,p,name)) continue;
            this.signal(p,t,true);
            yield* this.usePeach(p,t);
          }
        } else if (name === '酒') {
          for (const t of resolved) {
            if (t.alive && !this.winner && !exempt.includes(t) && !(yield* this.avoidCard(t,p,name))) this.addWine(t);
          }
        } else if (['连营','休整','分粮'].includes(name) || def.replyWith) {
          yield* this.mass(p,name,targets,resolved,unanswerable,exempt);
        } else if (extra || second) {
          const skipped = new Set();
          for (const t of resolved) {
            const victim=borrowed ? (t===second ? secondVictim : targets[1]) : null;
            if (t.alive && !this.winner && !exempt.includes(t) && (!victim || victim.alive))
              yield* this.single(p,t,name,victim,false,skipped,unanswerable,modified);
          }
        } else {
          yield* this.single(p,q,name,targets[1],true,null,unanswerable,modified);
        }
      } finally {
        if (!virtual) yield* this.moveToDiscard([this.physical(card)],p);
      }
      yield* this.dismiss(p,dismissal);
    }

    // Keep the printed card for transfers and discards, and the converted name for judgments.
    indulgence(cost,skill) {
      return {name:'围城',id:cost.id,suit:cost.suit,rank:cost.rank,delayCost:cost,delaySkill:skill};
    }
    *useIndulgence(p,target,cost,skill) {
      yield* this.play(p,this.indulgence(cost,skill),[target]);
    }

    *dragonClaw(p,target) {
      const canTake=this.active===p && this.phase==='出牌' && (!this.skipPlay || this.extraPlay) &&
        !this.fruitTarget && p.skills.includes('夺果') && !target.skills.includes('存金');
      const [best]=removals(this,p,target,target.gear,0);
      const worth=canTake || threat(this,p,target)<0 || best?.score>2;
      const reason='令'+target.name+'摸一张牌？'+(target.gear.length ? '摸牌前可先弃置其一张装备牌。' : '');
      if (!(yield* this.confirm(p,'龙爪',reason,worth))) return;
      yield this.event(p.name+' 对'+target.name+'发动【龙爪】',target);
      if (target.gear.length) yield* this.take(p,target,'龙爪',true);
      if (target.alive && !this.winner) yield* this.drawCards(target,1,'龙爪');
    }

    handLimit(p) {
      const base=p.rumble==='怪物' && !p.darkWaterSkills && !p.lockedSeal ? 0 : p.skills.includes('大蛇') ? p.max :
        p.skills.includes('震慑') ? 3 : p.hp + (p.skills.includes('脚力') ? 3 : 0);
      const limit=Math.max(0,base+(p.enduringBonus || 0)+(p.escapeBonus || 0)+(p.dismissBonus || 0)-(p.contractPenalty || 0));
      const rubber=p.skills.includes('橡胶'), buds=p.skills.includes('光合');
      if (!rubber && !buds) return limit;
      return limit+p.hand.filter(c=>(rubber && c.name==='攻') || (buds && this.hasBud(c))).length;
    }
    skipsJudgment(p) {
      return p.skills.includes('愚忠') && p.faction===this.lord.faction;
    }
    *offerConfinement(p,target) {
      const legal=t=>this.canTarget(p,t,'围城',true) && !t.delays.some(c=>c.name==='围城');
      if (!legal(target)) return;
      const pool=p.hand.filter(c=>!this.blockedHand(p,c));
      if (!pool.length) return;
      const cost=cheap(this,p,pool);
      const worth=threat(this,p,target)>0 && value(this,p,cost)<6 &&
        (this.skipsJudgment(p) || !legal(p) || target===this.lord || target.hand.length>=p.hand.length || target.hp<=2);
      const reason='将一张手牌当【乐不思蜀】对'+target.name+'使用。'+
        (legal(p) ? '随后将牌堆顶一张牌当【乐不思蜀】对自己使用。' : '你的判定区已有【乐不思蜀】，无需取牌堆顶的牌。');
      const pick=yield* this.choose(p,'禁锢',reason,pool,worth?cost:null,true);
      if (!pick) return;
      yield* this.useIndulgence(p,target,pick,'禁锢');
      if (!p.alive || this.winner || this.playEnded || !legal(p)) return;
      const top=this.top();
      if (top) yield* this.useIndulgence(p,p,top,'禁锢');
    }

    *offerDefection(p,source) {
      if (source && (!source.alive || source===p)) return;
      const reason=source ?
        '摸一张牌，交给'+source.name+'一张手牌或装备牌，然后变为'+source.faction+'势力，特征改为'+source.tags.join('、')+'。' :
        '此次伤害没有来源。摸一张牌，无需交牌，清空你的势力和特征。';
      const keepSkip=this.skipsJudgment(p) && p!==this.lord && p.delays.length && source?.faction!==this.lord.faction;
      if (!(yield* this.confirm(p,'假投',reason,!keepSkip))) return;
      yield* this.drawCards(p,1,'假投');
      if (!p.alive || this.winner) return;
      if (source) {
        const pool=this.transferable(p);
        if (!source.alive || !pool.length) return;
        const give=yield* this.choose(p,'假投','交给'+source.name+'一张手牌或装备牌。',pool,pool.slice().sort(byTransfer(this,p,source))[0]);
        yield* this.giveCard(p,source,give,'假投');
        if (!p.alive || this.winner) return;
      }
      p.faction=source?.faction ?? '';
      p.tags=source ? source.tags.slice() : [];
      if (p.trialGrant) p.trialGrant.tags=[];
      yield* this.afterSkillLoss(this.lord,this.refreshKurozumi());
      const change=source ? '变为'+p.faction+'势力，特征为'+p.tags.join('、') : '失去势力和所有特征';
      yield this.event(p.name+' 因【假投】'+change,p,null,{kind:'status',label:'假投',faction:p.faction});
      if (p!==this.lord && this.lord.skills.includes('匪帮')) yield* this.trimFortress(this.lord);
    }

    *offerBinding(p) {
      if (!p.skills.includes('缚身') || !this.dealtThisTurn.has(p)) return;
      const eligible=t=>this.hurtThisTurn.has(t) && t!==p && this.canTarget(p,t,'围城') &&
        !t.delays.some(c=>c.name==='围城');
      const options=this.living.filter(eligible);
      if (!options.length || (!this.pile.length && !this.discard.length)) return;
      const best=options.slice().sort((a,b)=>threat(this,p,b)-threat(this,p,a))[0];
      const suggest=p.hp>1 && threat(this,p,best)>0 ? best : null;
      const target=yield* this.chooseSkillTarget(p,'缚身','失去 1 点体力，将牌堆顶的牌当作【乐不思蜀】对一名本回合受过伤害的角色使用。',options,suggest,true);
      if (!target) return;
      yield* this.loseHp(p,1,'缚身');
      if (!p.alive || this.winner || !eligible(target)) return;
      const cost=this.top();
      if (cost) yield* this.useIndulgence(p,target,cost,'缚身');
    }

    *resolveDelay(p,c) {
      if (this.bindingBlocks(p,c.name)) {
        yield this.event(p.name+' 因【'+(p.skills.includes('不眠')?'不眠':'缚身')+'】免疫该延时锦囊',p);
        if (!virtualCopy(c)) yield* this.discardCards([this.physical(c)]);
        return;
      }
      const cancelled = !this.unanswerableDelays.delete(c) && (yield* this.cancel(c.name,p,c));
      if (c.name === '落雷') {
        const hit = !cancelled && (yield* this.judge(p,c.name,x => x.suit === '♠' && +x.rank >= 2 && +x.rank <= 9,c));
        if (hit) {
          yield* this.damage(p,null,3,'雷',{trick:true});
        } else {
          const order=this.order(p);
          if (order[0]===p) order.push(order.shift());
          const next=order.find(q=>this.canTarget(p,q,c.name) && !q.delays.some(x=>x.name===c.name));
          if (next) {
            next.delays.push(c);
            yield this.event(next===p ? '闪电绕回'+p.name+'，下次判定阶段再判' : '闪电传给'+next.name,next,c,moveCue(p,next));
            return;
          }
        }
      } else if (!cancelled) {
        const siege = c.name === '围城';
        const pass = yield* this.judge(p,c.name,card => card.suit === (siege ? '♥' : '♣'),c);
        if (siege) this.skipPlay = !pass;
        else this.skipDraw = !pass;
        yield this.event(`${p.name} ${pass ? '通过判定' : '跳过' + (siege ? '出牌' : '摸牌') + '阶段'}`,p,null,{kind:'status',label:pass ? '通过' : '跳过'});
      }
      if (!virtualCopy(c)) yield* this.discardCards([this.physical(c)]);
    }

    *turn(p,storm=false) {
      this.active = p;
      p.stormTurn=storm;
      this.resetTurn();
      try {
        if (storm) yield this.event(p.name+' 开始【暴风】额外回合',p,null,{kind:'status',label:'暴风'});
        yield* this.resolveTurn(p);
        if (this.brotherGuard && !this.winner) {
          this.phase='结束';
          yield* this.offerBrotherAid();
        }
      } finally {
        p.stormTurn=false;
        p.kindnessRange=0;
        p.catLaugh=false;
        p.contractPenalty=0;
        this.brotherGuards.clear();
        this.restoreTurnSkills();
        this.playEnded=false;
        this.buddhaSeals = [];
        this.wineTargets.clear();
        this.tributePartners.clear();
        this.openDoor=null;
        this.smileHp=null;
        for (const t of this.seats) {
          t.inspired=0;
          t.escapeBonus=0;
          t.dismissBonus=0;
          t.enduringBonus=0;
        }
      }
      for (const t of this.living) if (t.delays.length && t.skills.includes('念力')) yield* this.clearMind(t);
      // A suppressed 革职 can become active again with all other seats marked.
      if (!this.winner) yield* this.checkBroadcast();
      yield* this.checkTrial();
      if (p.stormPending) {
        p.stormPending=false;
        if (this.turnContinues(p)) yield* this.turn(p,true);
      }
    }
    turnContinues(p) {
      return p.alive && !this.winner;
    }
    playContinues(p) {
      return !this.playEnded && this.turnContinues(p);
    }
    *resolveTurn(p) {
      this.phase = '准备';
      if (p.feigning) {
        delete p.feigning;
        this.syncSerpentSkills(p);
        this.record(p.name+' 的【假死】结束');
      }
      if (this.entrustment?.owner===p) this.entrustment=null;
      if (this.silence?.owner === p) this.silence = null;
      if (p.resting) {
        p.resting=false;
        yield this.event(p.name+' 结束休整',p,null,{kind:'status',label:'休整结束'});
        if (p.entrusted) {
          p.entrusted=false;
          const growth=this.raiseMax(p);
          yield* this.heal(p,p,p.name+' 因【托志】'+growth+'，回复 1 点体力');
          if (p.hand.length<p.max) yield* this.drawCards(p,p.max-p.hand.length,'托志');
        }
        if (this.turnContinues(p) && p.skills.includes('灵魂')) yield* this.drawCards(p,p.souls.length,'灵魂');
        if (!this.turnContinues(p)) return;
      }
      if (p.rumble) {
        const lost=p.skills.filter(s=>!p.normalSkills.includes(s));
        p.skills=p.normalSkills;
        p.normalSkills=null;
        if (p.lockedSeal) {
          // The restored form already contains every skill, including sealed ones.
          p.sealedSkills=[];
          this.setSeal(p,p.lockedSeal);
        }
        p.rumble=null;
        this.syncFormTags(p);
        yield this.event(p.name+' 的蓝波效果结束',p);
        yield* this.afterSkillLoss(p,lost);
        if (!this.turnContinues(p)) return;
      }
      if (p.skills.includes('白马') && this.controlled(p)) {
        yield* this.restore(p,p,'白马');
        if (!this.turnContinues(p)) return;
        yield* this.switchPersona(p,true);
      }
      if (p.faceDown) {
        p.faceDown=false;
        yield this.event('轮到'+p.name+'，因仍为背面朝上，翻回正面并跳过该回合',p,null,{kind:'status',label:'翻回',flip:true});
        yield* this.onFaceUp(p);
        return;
      }
      if (p.skills.includes('笑颜')) this.smileHp=p.hp;
      yield* this.changeForm(p);
      this.record(`轮到 ${p.name} 行动。`);
      if (p.skills.includes('屠心')) return yield* this.heartSlaughter(p);
      if (p.skills.includes('月狮')) yield* this.offerSulong(p);
      if (!this.turnContinues(p)) return;
      if (p.misledDamage) yield* this.offerRemorse(p);
      if (p.skills.includes('托付')) yield* this.offerEntrust(p);
      if (!this.turnContinues(p)) return;
      yield* this.moveRoom(p);
      yield* this.offerMedicine(p);
      if (!this.turnContinues(p)) return;
      yield* this.beforeJudgment(p);
      if (!this.turnContinues(p)) return;
      this.phase = '判定';
      let extra=0;
      const skippedJudgment=this.skipsJudgment(p);
      if (skippedJudgment) {
        yield this.event(p.name+' 因【愚忠】跳过判定阶段',p,null,{kind:'status',label:'愚忠',skipped:'判定'});
        if (yield* this.skippedPhase(p)) extra++;
      } else {
        // 后放先判，绕回本人的闪电不能在本阶段重复判定。
        for (const delay of p.delays.slice().reverse()) {
          if (!this.turnContinues(p)) break;
          if (p.delays.includes(delay)) yield* this.resolveDelay(p,remove(p.delays,delay));
        }
      }
      if (!this.turnContinues(p)) return;
      if (!this.skipDraw && p.skills.includes('极剑')) yield* this.sharpBlade(p);
      if (!this.turnContinues(p)) return;
      this.phase = '摸牌';
      if (this.skipDraw) {
        if (yield* this.skippedPhase(p)) extra++;
      } else {
        yield* this.distributeClaim(p);
        if (!this.turnContinues(p)) return;
        if (p.skills.includes('交易') && p.hp>0) {
          const x=p.hp;
          const reason='多摸 '+x+' 张牌，本回合手牌上限 −'+x+'。';
          const recommend=(!this.skipPlay || extra>0) && (x>=3 || p.hand.length<x || p.skills.includes('光合'));
          if (yield* this.confirm(p,'交易',reason,recommend)) {
            p.contractPenalty=x;
            yield this.event(p.name+' 发动【交易】，'+reason,p,null,{kind:'status',label:'交易',amount:x});
          }
        }
        const extraDraw=p.skills.includes('故友') && (yield* this.confirm(p,'故友','摸牌阶段是否多摸一张牌？'));
        const count=p.skills.includes('人兽') || p.skills.includes('人类') ? 3 : 2;
        yield* this.drawCards(p,count+Number(extraDraw)+p.contractPenalty,extraDraw ? '故友' : undefined);
      }
      if (!this.turnContinues(p)) return;
      this.phase = '出牌';
      if (this.skipPlay) {
        if (yield* this.skippedPhase(p)) extra++;
      } else yield* this.playPhase(p,extra);
      for (let i=1; i<=extra && this.turnContinues(p); i++) {
        this.extraPlay=true;
        yield this.event(`除烙 · ${p.name}开始额外出牌阶段（${i}/${extra}）`,p,null,{kind:'status',label:'额外出牌',skill:'除烙'});
        yield* this.playPhase(p,extra-i);
        this.extraPlay=false;
      }
      if (!this.turnContinues(p)) return;
      this.phase = '弃牌';
      if (p.role!=='主' && p.skills.includes('愚忠') && (skippedJudgment || this.skipDraw || this.skipPlay)) {
        yield this.event(p.name+' 因【愚忠】跳过弃牌阶段',p,null,{kind:'status',label:'愚忠',skipped:'弃牌'});
        if ((yield* this.skippedPhase(p)) && this.turnContinues(p)) {
          this.phase='出牌';
          this.extraPlay=true;
          yield* this.playPhase(p,0);
          this.extraPlay=false;
        }
      } else {
        yield* this.discardPhase(p);
      }
      if (!this.turnContinues(p)) return;
      this.phase = '结束';
      if (this.turnContinues(p)) yield* this.offerBinding(p);
      if (this.turnContinues(p)) yield* this.settleSurgery(p);
      if (this.turnContinues(p) && p.skills.includes('屹立')) {
        yield* this.loseHp(p,1,'屹立');
        if (this.turnContinues(p)) yield* this.drawCards(p,2,'屹立');
      }
      if (this.turnContinues(p) && p.skills.includes('俊美')) yield* this.flipBySkill(p,'俊美');
    }

    *discardPhase(p) {
      // 怪物 resolves HP loss and any rescue before the turn's single discard check.
      const monster=p.rumble==='怪物' && !p.darkWaterSkills && !p.lockedSeal;
      if (monster) {
        yield* this.loseHp(p,1,'怪物');
        if (!this.turnContinues(p)) return;
      }
      const count = p.hand.length - this.handLimit(p);
      if (count > 0) {
        const chosen = yield { type: 'discard', p, count };
        if (new Set(chosen).size !== count || chosen.length !== count ||
            !chosen.every(c => p.hand.includes(c))) throw new Error('弃牌无效');
        yield* this.drop(p,chosen,{message:`${p.name} 弃置了 ${count} 张牌`});
      }
      if (p.skills.includes('残生') && p.poisonMarks && this.turnContinues(p)) {
        yield* this.loseHp(p,p.poisonMarks,'残生');
        yield* this.removePoisonMark(p,'残生');
      }
      yield* this.offerStorm(p);
    }

    *playPhase(p,remaining=0) {
      try {
        yield* this.resolvePlayPhase(p,remaining);
      } finally {
        this.negative=null;
        this.playEnded=false;
      }
    }

    *resolvePlayPhase(p,remaining) {
      // 每个实际进入的出牌阶段重新计次。卧薪和猫笑的效果持续到回合结束。
      this.attacks=0;
      this.sent=this.stored=false;
      this.phaseUsed.clear();
      this.fruitTarget=null;
      // 只重置主动饮酒次数，已积累的加伤由本回合下一张【杀】消耗。
      p.drank=false;
      yield* this.offerSilence(p);
      if (this.playContinues(p) && p.skills.includes('激素') && !p.trialPassed) {
        const reason=p.skills.includes('人妖') ? '当前为“'+p.gender+'”。改变性别时因【人妖】摸一张牌，保持不变则不摸牌。' : '选择你的性别，可以保持不变。';
        const gender=yield* this.choose(p,'激素',reason,['人妖','男','女'],hormoneForm(this,p));
        yield* this.changeGender(p,gender);
      }
      yield* this.awakenKyoshiro(p);
      if (this.playContinues(p) && p.skills.includes('月神')) yield* this.moonVolley(p);
      if (!this.playContinues(p)) return;
      if (p.skills.includes('卧薪')) {
        yield this.event(p.name+' 发动【卧薪】',p,null,{kind:'status',label:'卧薪'});
        yield* this.loseHp(p,1,'卧薪');
        if (!this.turnContinues(p)) return;
        yield* this.drawCards(p,2,'卧薪');
        if (!this.turnContinues(p)) return;
        p.enduringBonus+=2;
        if (!this.playContinues(p)) return;
      }
      if (p.skills.includes('笑颜')) {
        const amount=p.max-p.hp;
        if (amount>0) yield* this.heal(p,p,p.name+' 发动【笑颜】，回复至体力上限',null,
          {kind:'recover',skill:'笑颜',label:'+'+amount,amount},amount);
        if (p.hand.length<p.max) yield* this.drawCards(p,p.max-p.hand.length,'笑颜');
      }
      if (!this.turnContinues(p)) return;
      const perona=p.spirits && this.living.find(q=>q!==p && q.skills.includes('消极'));
      if (perona) {
        p.spirits--;
        const c=yield* this.judge(p,'消极');
        if (c && black(this.suit(p,c))) {
          this.negative=p;
          yield this.event(p.name+' 因【消极】本阶段无法使用或打出手牌',p,null,{kind:'status',skill:'消极',label:'消极'});
        } else if (c && perona.alive && p.alive && !this.winner) {
          yield* this.damage(p,perona,1,'火',{negative:true});
        }
        if (!this.turnContinues(p)) return;
      }
      yield* this.offerBuddha(p);
      if (this.playContinues(p) && p.skills.includes('人兽') && p.hand.length) {
        const cost=yield* this.choose(p,'人兽','出牌阶段开始，弃置一张手牌。',p.hand.slice(),cheap(this,p,p.hand));
        yield* this.drop(p,[cost],{message:p.name+' 因人兽弃置一张手牌'});
      }
      if (this.playContinues(p)) yield* this.settleTime(p);
      if (this.playContinues(p)) yield* this.offerSeclusion(p);
      if (this.playContinues(p)) yield* this.offerTribute(p);
      if (this.playContinues(p)) yield* this.offerDream(p);
      if (this.playContinues(p)) yield* this.offerVines(p);
      if (this.playContinues(p)) yield* this.offerDoor(p);
      // An empty hand is still a play phase. Only a pass ends it voluntarily.
      let previousPlays;
      while (this.playContinues(p)) {
        const action = yield { type: 'play', p, remaining, previousPlays };
        if (!action) {
          this.record(p.name+' 结束出牌阶段。');
          break;
        }
        if (action.skill) {
          yield* this.activate(p,action.skill,action.target);
          continue;
        }
        const { card, targets, mode } = action;
        const plan = this.plan(p,card,mode);
        if (!playable(p).includes(card) || !validTargets(plan,targets)) throw new Error('出牌无效');
        // Remember actual plays, never previews. Only bots consult this phase's history.
        const state=shortPilePlay(this,p,action);
        if (state) (previousPlays ??= new Set()).add(state);
        yield* this.play(p,card,targets,mode);
      }
      if (!this.turnContinues(p)) return;
      while (this.ransomDue && this.turnContinues(p)) yield* this.settleRansom(p);
      if (this.turnContinues(p)) yield* this.settleSmile(p);
    }

    *settleSmile(p) {
      const hp=this.smileHp;
      if (hp!==null && !p.darkWaterSkills && p.hp>hp) yield* this.loseHp(p,p.hp-hp,'笑颜');
    }

    settleScores() {
      const survivors = role => this.players.filter(p=>p.alive && p.role===role).length;
      const loyal = survivors('忠'), rebels = survivors('反');
      for (const p of this.players) {
        const victims = this.players.filter(t=>t.killedBy===p.id);
        p.kills = victims.length;
        if (this.winner==='平局') {
          p.score=0;
          continue;
        }
        const kills = roles => victims.filter(t=>roles.includes(t.role)).length;
        const won = this.winner.includes(p.role);
        switch (p.role) {
          case '主':
            p.score = (won ? 4+2*loyal : this.winner==='内' ? 1 : 0) + kills('反内');
            break;
          case '忠':
            p.score = (won ? 5+loyal : 0) + kills('反内');
            break;
          case '反':
            p.score = (won ? 3*rebels : 0) + kills('忠内') + 2*kills('主');
            break;
          case '内': {
            const duelLoss = this.winner==='主忠' && p.deathOrder===this.players.length-1;
            const base = won ? 2*this.players.length : duelLoss ? this.players.length :
              this.winner==='反' && p.alive ? 1 : 0;
            p.score = base + kills('忠反');
            break;
          }
        }
      }
    }

    *playMatch() {
      this.phase='开局';
      yield* this.checkTrial();
      const kumadori=this.living.find(t=>t.skills.includes('归还'));
      if (kumadori) {
        this.pile=shuffle(this.pile.concat(this.cardsById.slice(deck.length)),this.random);
        yield this.event(kumadori.name+' 发动【归还】，将 6 张【生命归还】洗入牌堆',kumadori,null,{kind:'status',label:'归还'});
      }
      yield* this.afterSkillLoss(this.lord,this.refreshKurozumi());
      const brook=this.living.find(t=>t.skills.includes('灵魂'));
      if (brook) {
        const c=this.top();
        if (c) {
          brook.souls.push(c);
          yield this.event(`${brook.name} 发动【灵魂】，将 ${cardLabel(c)} 置为“魂”`,brook,c,{kind:'status',label:'魂 +1'});
        }
      }
      const mirror = this.living.find(p=>p.skills.includes('镜世'));
      if (mirror) {
        for (const t of this.living) t.mirror = true;
        yield this.event(mirror.name+' 发动【镜世】，所有角色获得「镜」',mirror,null,
          {kind:'status',label:'镜',mirrorTargets:this.living.map(t=>t.id)});
      }
      if (this.room?.skills.includes('手术')) {
        yield this.event(this.room.name+' 发动【手术】，获得「Room」',this.room,null,{kind:'status',label:'Room'});
      }
      for (const p of this.living) {
        if (p.skills.includes('百影') && p.shadowMarks===1)
          yield this.event(p.name+' 因【百影】初始拥有 1 枚“影”',p,null,{kind:'status',skill:'百影',label:'影 +1',delta:1});
      }
      // Snapshot before any transfer. A received card is not drawn twice.
      const initial = this.order(this.lord).map(p => [p,p.hand.slice()]);
      for (const [p,hand] of initial) yield* this.offerPoison(p,hand);
      const speaker = this.living.find(p=>p.skills.includes('大话'));
      if (speaker) yield* this.declare(speaker);
      for (const p of this.order(this.lord)) yield* this.changeForm(p,true);
      while (!this.winner) {
        this.phase = '轮开始';
        for (const p of this.order(this.lord)) {
          if (p.skills.includes('暴食')) yield* this.gluttony(p);
        }
        for (const liberator of this.living.filter(roundLiberator)) yield* this.offerLiberation(liberator);
        // Fetch each occupant when its seat comes up, including mid-round summons.
        for (let i=0;i<this.seats.length;i++) {
          const p=this.seats[(this.lord.id+i)%this.seats.length];
          if (!p.alive) continue;
          yield* this.turn(p);
          if (this.winner) break;
        }
        if (!this.winner) this.round++;
      }
    }

    *run() {
      // A failed draw can interrupt a nested skill. Close the entire chain
      // before it can request another choice, discard a card or change the outcome.
      const match=this.playMatch();
      try {
        let answer;
        while (true) {
          const step=match.next(answer);
          if (step.done) break;
          if (this.winner==='平局') {
            this.record('摸牌时牌堆和弃牌堆均为空，本局平局。');
            break;
          }
          answer=yield step.value;
        }
      } finally {
        match.return();
      }
      this.phase = '结算';
      this.settleScores();
      this.record('对局结束。');
      return this.winner;
    }
  }

  // Only the current seat's own role and knowledge available at the table
  // enter these scores. Neutral unknown seats may be probed early on.
  function preferJudgment(g,ninja,p,reason,current,next,victim) {
    // For 幽灵, black protects the damage recipient.
    const friend=threat(g,ninja,victim || p)<0;
    const score=c=>{
      const suit=g.suit(p,c);
      const red=suit==='♥' || suit==='♦';
      switch (reason) {
        case '围城': return Number(suit==='♥');
        case '断粮': return Number(suit==='♣');
        case '落雷': return suit==='♠' && +c.rank>=2 && +c.rank<=9 ? -1 : 0;
        case '八岐': return Number(point(c)>=2*p.hp);
        case '门门': case '月狮': case '魂汲': case '幽灵': return Number(!red);
        case '灵魂': return p.souls.some(s=>s.suit===c.suit) ? 0 : 1;
        case '庸医': return ({'♥':3,'♦':2,'♣':1,'♠':0})[suit];
        case '天洪': case '消极': case '女装': case '八卦阵': return Number(red);
        default: return 0;
      }
    };
    return friend ? score(next)>score(current) : score(next)<score(current);
  }

  function hormoneForm(g,p) {
    // 先按人妖形态计算。只有切为女性能阻止对手通过试炼且总体有利时，才放弃双倍桃色。
    const living=g.living;
    const owners=living.filter(t=>t.skills.includes('试炼'));
    const women=living.filter(t=>t!==p && t.gender==='女').length;
    let advantage=0, deniesOpponent=false;
    for (const t of living) {
      if (t===p || !trialCandidate(t,owners)) continue;
      const opponent=threat(g,p,t)>0 ? 1 : -1;
      if (t.trialMarks===women) {
        advantage+=opponent;
        if (opponent>0) deniesOpponent=true;
      }
      if (t.trialMarks===women+1) advantage-=opponent;
    }
    return deniesOpponent && advantage>0 ? '女' : '人妖';
  }

  function balanceSide(g) {
    let pro=3, rebel=4;
    for (const t of g.players) {
      if (t.alive) continue;
      const shown=t.deathRole || t.role;
      if (shown==='反') rebel--;
      if (shown==='忠') pro--;
    }
    if (g.lord.hp+g.lord.armor<=2 && rebel>0) return '反';
    return rebel>pro ? '反' : pro>rebel ? '忠' : null;
  }

  // Only estimate a counterattack from the equipment visible to this bot.
  function threatensNext(g,viewer,t,ally) {
    if (t.faceDown || t.resting || !ally.alive || ally.resting || t===ally) return false;
    if (t.skills.includes('月神') || g.unlimitedReach(t,ally)) return true;
    if (t.gear.some(c=>g.isHidden(c,viewer)) || ally.gear.some(c=>g.isHidden(c,viewer))) return false;
    return g.inAttackRange(t,ally);
  }

  function publicPressure(g,p,t) {
    let score=0;
    for (const c of t.gear) {
      if (g.isHidden(c,p)) continue;
      if (cards[c.name].slot==='武器') score+=Math.max(0,gearPower(t,c))*.09;
      else if (cards[c.name].slot==='进攻船') score+=.2;
    }
    if (t.skills.includes('月神')) score+=t.fatigue===2 ? .85 : 1;
    if (t.skills.includes('百影')) {
      score+=Math.min(1,t.shadowMarks/100);
      if (t.skills.includes('灌体') && !t.used.has('灌体') && t.shadowMarks>=90) score+=.9;
    }
    if (t.skills.includes('炸弹')) score+=Math.min(2,t.spirits)*.25;
    if (t.skills.includes('魂汲') && t.soulMarks) score+=.25;
    return t.faceDown ? score*.25 : score;
  }

  // A low health total is a finishing opportunity only with evidence of hostility.
  // Hidden hands can still supply a response, so this is an estimate.
  function attackValue(g,p,t,name,power,hostile) {
    const slash=cards[name].attack;
    const nature=g.damageElement(p,slash || (name==='火计' ? '火' : '普通'),slash && name);
    const direct=nature==='普通' && p.skills.includes('梦魇');
    const health=t.hp+(direct ? 0 : t.armor);
    const finish=hostile && health<=power && !t.skills.includes('契约');
    let value=threat(g,p,t)+publicPressure(g,p,t);
    if (slash) value+=electricBonus(g,p,t,name)-lookoutPenalty(g,p,t);
    value+=Math.min(3,Math.max(0,4-health))*(hostile ? .35 : .05);
    value-=Math.min(t.hand.length,5)*(hostile ? .10 : .04);
    if (finish) value+=t.hand.length ? 2 : 3;
    if (!direct && !finish) {
      if (t.skills.includes('幽灵')) value-=1;
      if (t.skills.includes('逃亡') && g.active!==t && !p.faceDown) value-=1.25;
      if (t.skills.includes('镜世') && t.mirror) value-=.55;
      if (t.skills.includes('感化')) value-=.65;
    }
    if (hostile) {
      const ally=p.role==='忠' ? g.lord : p;
      if (threatensNext(g,p,t,ally)) value+=ally.hp+ally.armor<=1 ? 2.5 : .45;
    }
    return value;
  }

  // 只看公开的影子归属、存活僵尸与敌友推断。不要把集火加成传给僵尸本身或用于送牌。
  function shadowRisk(t) {
    return (t.master && t.skills.includes('僵尸')) || (t.lostShadow && t.skills.includes('失影'));
  }
  function fireDeath(g,p,t,slash,spread=false) {
    if (!shadowRisk(t) || g.roomTarget(p,t) || g.crewProtected(p,t) ||
        (spread && (t.skills.includes('茂盛') || t.skills.includes('屹立'))) ||
        (slash && p.skills.includes('暗水') && t.tags.includes('能力者')) ||
        (p.skills.includes('坦克') && g.distance(p,t)>baseRange(p))) return false;
    return !immuneToHit(g,p,t,'火',slash);
  }
  function burnsAlly(g,p,t,slash) {
    return t.linked && g.living.some(q=>q!==t && q.linked && fireDeath(g,p,q,slash,true) && threat(g,p,q)<=0);
  }
  function shadowPriority(g,p,t,name) {
    if (!t.zombies && !t.master && !t.lostShadow && !t.linked && p.lostShadow?.holder!==t) return 0;
    const slash=cards[name].attack && name;
    const nature=g.damageElement(p,cards[name].attack || (name==='火计' ? '火' : '普通'),slash);
    if (g.roomTarget(p,t) || (nature==='普通' && p.skills.includes('梦魇'))) return 0;
    // 取回影子能解除火伤死与封技，无需击杀持有者。
    if (p.lostShadow?.holder===t && p.skills.includes('失影')) return 9;
    if (nature==='火' && fireDeath(g,p,t,slash)) return t.master ? 5 : 7;
    if (nature==='火' && t.linked && g.living.some(q=>q!==t && q.linked &&
        fireDeath(g,p,q,slash,true) && threat(g,p,q)>0)) return 4;
    const n=t.zombies?.filter(z=>z.alive).length || 0;
    if (n) return 2+n*2;
    // 攻击不到持有者时，击杀对应僵尸也能救回自己或队友。
    const owner=t.shadow?.owner;
    return owner?.alive && owner.lostShadow?.zombie===t && threat(g,p,owner)<0 ? 3 : 0;
  }

  // Allegiance and fixed seats take precedence. Shuffle close options only within
  // their group, using the match RNG outside the comparator for reproducible play.
  function attackOrder(g,p,targets,name,max,power,bonus) {
    if (targets.length<2) return targets;
    const goal=p.role==='内' ? balanceSide(g) : p.role==='反' ? '忠' : '反';
    const group=t=>{
      if (p.master?.command===t) return 6;
      if (t===g.lord) return p.role==='反' || spyDuel(g,p) ? 5 : -1;
      const inferred=t.support>=2 ? '忠' : t.support<=-1.6 ? '反' : null;
      if (inferred) return !goal || inferred===goal ? 4 : 0;
      const seat=(t.id-g.lord.id+g.players.length)%g.players.length+1;
      if (p===g.lord && (seat===7 || seat===8)) return 3;
      return 2;
    };
    const ranked=targets.map(t=>{
      let rank=group(t);
      const focus=shadowPriority(g,p,t,name);
      // 保留僵尸指令与可致胜的船长补刀，允许失影者优先夺回自己的影子。
      if (focus && rank>0 && rank<5) {
        const captain=targets.includes(g.lord) && (p.role==='反' || spyDuel(g,p));
        const urgent=captain && g.lord.hp+g.lord.armor<=power;
        const own=p.lostShadow?.holder===t;
        if (own && !urgent) rank=5.5;
        else if (rank===4 || focus>=6 || t.master || t.lostShadow) rank=4;
        else rank=Math.max(rank,3);
      }
      const score=attackValue(g,p,t,name,power,rank>=4)+focus+(bonus ? bonus(t) : 0);
      return {t,rank,score};
    }).sort((a,b)=>b.rank-a.rank || b.score-a.score);
    // Only a tie across the last available slot can change who gets hit.
    if (max>0 && max<ranked.length) {
      let start=0;
      while (start<max) {
        let end=start+1;
        while (end<ranked.length && ranked[end].rank===ranked[start].rank &&
          ranked[start].score-ranked[end].score<=.35) end++;
        if (end>max) ranked.splice(start,end-start,...shuffle(ranked.slice(start,end),g.random));
        start=end;
      }
    }
    return ranked.map(entry=>entry.t);
  }

  function threat(g,p,q) {
    if (p === q) return -10;
    if (p.master) {
      if (g.crewProtected(p,q)) return -10;
      if (p.master.command===q) return 20;
      if (p.master===q || q.master===p.master) return -10;
      return threat(g,p.master,q);
    }
    if (q.master) return q.master===p ? -10 : threat(g,p,q.master);
    if (g.guards.length && g.guards.some(({owner,target})=>target===g.lord && q===owner) && ['反','内'].includes(p.role)) return 9;
    if (p.role === '反') return q === g.lord ? 10 : 0.7 + q.support;
    if (p.role === '内') {
      const seats=g.living.length;
      if (q===g.lord) return spyDuel(g,p) ? 10 : -6;
      if (seats===3) return 6;
      const goal=balanceSide(g);
      if (!goal) return 2+Math.abs(q.support)*.3;
      return 2+(goal==='反' ? -1 : 1)*q.support*.35;
    }
    if (q === g.lord) return -10;
    // With only the captain, a loyalist and one opponent left, past support
    // cannot make the opponent an ally. Zombies do not occupy identity seats.
    if (p.role==='忠' && g.players.filter(t=>t.alive).length===3) return 6;
    // Helping the captain once is positive evidence even before an attack is seen.
    if (q.support>=2) return -q.support;
    const suspect = g.living.some(t => t !== p && t.support < -1);
    return suspect ? 0.5 - q.support : 1.5 - q.support / 3;
  }

  // Positive means the wearer benefits. An unknown face only contributes
  // a generic estimate, never its slot, name, or the contents of a treasure.
  function gearPower(t,c) {
    switch (gearName(t,c)) {
      case '秋水': return 7;
      case '折戟': return -7;
      case '引蜂衣': return -5;
      case '女装': return t.gender==='男' ? -4 : 0;
      case '驽马': return -3;
      case '诸葛连弩': return 8;
      case '青釭剑': case '朱雀羽扇': case '贯石斧': return 6;
      case '倚天剑': return t.hp<t.max ? 7 : 4;
      case '八卦阵': case '仁王盾': return 6;
      case '藤甲': return t.linked ? 2 : 5;
      case '白银狮子': return 5;
      case '战象': case '木牛流马': return 5;
      default: return cards[c.name].range ? 3+cards[c.name].range/2 : 3;
    }
  }

  // Net cost of losing a card, including effects that fire on removal.
  function loss(g,viewer,t,c) {
    if (!c) return 0;
    if (g.isHidden(c,viewer)) return 1;
    if (t.delays.includes(c)) return c.name==='落雷' ? -1 : -5;
    if (c.name==='白银狮子' && t.hp<t.max) return t.hp===1 ? -6 : -2;
    if (c.name==='木牛流马') return 5+2*t.cargo.length;
    return equipmentValue(g,viewer,t,c);
  }

  function equipmentValue(g,viewer,t,c) {
    if (unlimitedWeapons(t) && cards[c.name].slot==='武器' && weaponRange(t,c)===0) {
      const supported=g.visibleGears(t,'武器',viewer).some(w=>weaponRange(t,w)>0);
      if (supported && c.name==='折戟') return 0;
      if (!supported && c.name==='诸葛连弩' && !(t.skills.includes('坦克') && t.fortress.length)) return -2;
    }
    return gearPower(t,c);
  }

  function preferredWeapon(g,viewer,t,options=g.claimableWeapons(t,viewer)) {
    const sign=threat(g,viewer,t)<0 ? -1 : 1;
    return options.slice().sort((a,b)=>sign*(loss(g,viewer,t,b)-loss(g,viewer,t,a)))[0];
  }

  function equipGain(g,viewer,t,c) {
    const clears=gearName(t,c)==='七星宝刀';
    let gain=equipmentValue(g,viewer,t,c);
    const key=cards[c.name].slot;
    const append=key==='武器' && unlimitedWeapons(t);
    for (const old of t.gear) {
      if (clears || (!append && !g.isHidden(old,viewer) && cards[old.name].slot===key))
        gain-=loss(g,viewer,t,old);
    }
    if (clears) for (const delay of t.delays) gain-=loss(g,viewer,t,delay);
    return gain;
  }

  function giftGain(g,p,t,c) {
    if (!p.skills.includes('穿梭') && g.visibleEffect(t,'战象',p)) return 0;
    return equipGain(g,p,t,c)*(threat(g,p,t)<0 ? 1 : -1);
  }

  // A gift in hand may be useful even when wearing it would hurt.
  function value(g,p,c) {
    if (c.name==='毒' && p.skills.includes('牛鬼')) return 0;
    if (c.name==='生命归还') return p.lifeReturn ? 3 : 7;
    if (g.cageName(p,c)==='连营') return 2;
    if (g.asDodge(p,c) || g.slashOrDodge(p,c)) return 6;
    if (!cards[c.name].slot) return {毒:12,药:9,闪:6,驳令:4,酒:3}[c.name] || (attack(c) ? 3 : 1);
    if (p.gear.includes(c)) return loss(g,p,p,c);
    let gain=gearPower(p,c)>0 ? equipGain(g,p,p,c) : 0;
    if (c.gift && p.hand.includes(c)) {
      for (const t of g.living) if (t!==p && g.canTarget(p,t)) gain=Math.max(gain,giftGain(g,p,t,c));
    }
    return Math.max(0,Math.min(7,gain*0.75));
  }
  function harvestPoisonValue(g,viewer,t) {
    if (!t.skills.includes('服毒') || t.hp<=2 || t.poisonMarks>=2) return -1;
    // Only the current user's silent play is guaranteed to waive the cost.
    const acting=t===g.active && g.phase==='出牌';
    const cost=acting && g.quietPlay ? 0 : g.visibleEffect(t,'引蜂衣',viewer) ? 2 : 1;
    const reserve=t.hp-cost-t.poisonMarks;
    if (reserve<=1) return -1;

    // A responder can infer cooperation from public actions, never from
    // the recipient's hidden role, hand or stored cards.
    const allies=g.living.filter(q=>{
      if (q===t) return false;
      if (viewer===t) return threat(g,viewer,q)<0;
      if (viewer===q) return threat(g,viewer,t)<0;
      return q.support*t.support>0;
    });
    const support=allies.some(q=>q.skills.includes('船医') && !q.shipDoctorUsed &&
      (q.hand.length || q.gear.length));
    const heal=allies.some(q=>(q.hp<q.max || needsRestoration(q)) && (!acting || g.canTarget(t,q)));
    let score=reserve>=4 ? 6.5 : reserve===3 ? 5 : 2;
    if (support) score+=2;
    if (heal && reserve>=3) score+=1.5;
    if (viewer===t) {
      const own=playable(t);
      if (own.some(c=>c.name==='毒')) return 0;
      if (reserve>=3 && !t.poisonMarks) {
        const attackReady=own.some(c=>cards[g.playName(t,c)].attack && (!acting ||
          effectiveTargets(g.plan(t,c,g.fanMode(t,c))).some(q=>threat(g,t,q)>0)));
        const tricks=own.filter(c=>cards[c.name].replyWith || c.name==='单挑' || c.name==='火计');
        score+=Math.min(3,(attackReady ? 2 : 0)+tricks.length);
      }
    }
    return score-3*t.poisonMarks;
  }

  // Zombies take turns and affect range, but never count toward the spy's victory condition.
  function spyDuel(g,p) {
    return p.role==='内' && g.players.every(t=>!t.alive || t===p || t===g.lord);
  }

  function spyEndgame(g,p) {
    return p.role==='内' && g.living.length<=4;
  }

  // Saving the captain remains necessary until the duel. Once well supplied,
  // the captain can handle the third seat without a new gift every turn.
  function holdCaptainAid(g,p) {
    const lord=g.lord;
    // A public track record of helping the captain buys room to stop helping.
    return spyEndgame(g,p) && g.living.length>2 && lord.hp+lord.armor>=3 &&
      lord.hand.length>=2 && p.support>=4;
  }

  // Preserve some early aid as cover. In the endgame avoid paying for
  // repeated draws and unlimited storage once the captain has a large hand.
  function limitCaptainSupport(g,p) {
    if (!spyEndgame(g,p) || g.living.length<=2) return false;
    const {hand,max}=g.lord;
    return hand.length>=6*max || (p.support>=4 && hand.length>=2*max);
  }

  function vineTargets(g,p,options,count) {
    // Help likely allies. Do not consult hidden roles or the deck.
    if (holdCaptainAid(g,p) && (count>1 || g.lord.hand.length>=p.hand.length)) return null;
    const score=t=>-threat(g,p,t);
    const targets=options.slice().sort((a,b)=>score(b)-score(a)).slice(0,count);
    return targets.reduce((sum,t)=>sum+score(t),0)>0 ? targets : null;
  }

  // Taking tribute locks both directions for the turn. In a duel this can
  // forfeit every attack, even with a full hand of playable cards.
  function wouldBlockOffense(g,p,t) {
    if (threat(g,p,t)<=0) return false;
    return playable(p).some(c=>{
      const mode=g.fanMode(p,c), name=g.playName(p,c,mode);
      if (cards[name].replyWith) return exposedMassTargets(g,p,name,g.fromHand(p,c,mode)).includes(t);
      if (!cards[name].attack && !['单挑','火计','索贡','拆营','夺粮','围城','断粮'].includes(name)) return false;
      return effectiveTargets(g.plan(p,c,mode)).includes(t);
    });
  }

  // Assess another recipient's equipment using only what the responder can see.
  function harvestValue(g,viewer,t,c) {
    const cage=g.cageName(t,c,true);
    if (cage) return cage==='攻' ? 6 : 2;
    if (c.name==='毒') {
      if (viewer===t && t.skills.includes('八岐') && c.gift && t.hp>=5) return 6.5;
      return harvestPoisonValue(g,viewer,t);
    }
    if (c.name==='整军') return 7;
    if (viewer!==t && cards[c.name].slot) {
      return gearPower(t,c)>0 ? Math.max(0,equipGain(g,viewer,t,c)*.75) : 0;
    }
    return value(g,t,c);
  }

  function harvestCounter(g,p,target,friendly,cancelled,counter) {
    let best=-Infinity;
    for (const [card,recipient] of g.harvest || []) {
      if (recipient) continue;
      if (g.isHidden(card,p)) return null;
      best=Math.max(best,harvestValue(g,p,target,card));
    }
    if (best===-Infinity) return null;
    // Only poison remains. Don't spend a counter to spare an opponent or
    // to force the poison back onto someone who already avoided it.
    if (best<0) return friendly && !cancelled ? counter : null;
    if (best<value(g,p,counter)) return null;
    return friendly===cancelled ? counter : null;
  }
  const byCost = (g,p) => (a,b)=>value(g,p,a)-value(g,p,b);
  const cheap = (g,p,list) => list.slice().sort(byCost(g,p))[0];
  const canSpareForBloom = (g,p,c) => value(g,p,c)<(p.hand.includes(c) ? 4 : 1);

  // A hand position is exchangeable with every other face-down position.
  // Compare targets without consuming randomness, then sample only on pick.
  function removals(g,p,t,visible,handCount) {
    const sign=threat(g,p,t)<0 ? -1 : 1;
    const choices=visible.map(card=>({card,score:sign*loss(g,p,t,card)}));
    for (let i=0;i<handCount;i++) choices.push({score:sign*2});
    return choices.sort((a,b)=>b.score-a.score);
  }

  function removalTarget(g,p,targets,count=1) {
    let best=null;
    for (const t of targets) {
      const picks=removals(g,p,t,[...t.gear,...t.delays],t.hand.length);
      if (!picks.length || picks[0].score<=0) continue;
      const benefit=picks[0].score+(count===2 && picks[1]?.score>0 ? picks[1].score/2 : 0);
      const score=benefit+Math.abs(threat(g,p,t))*0.1;
      if (!best || score>best.score) best={target:t,score};
    }
    return best;
  }

  function lookoutPenalty(g,p,t) {
    const view=g.lookout;
    if (view?.owner!==p || view.target!==t) return 0;
    const known=view.seen.filter(c=>t.hand.includes(c));
    if (known.some(c=>c.name==='闪' || g.slashOrDodge(t,c) || g.asDodge(t,c))) return 2;
    // A new card, stored card or Eight Trigrams can still supply a Dodge.
    return known.length===playable(t).length && !g.visibleEffect(t,'八卦阵',p) ? -1 : 0;
  }

  // Plan the actual Slash first. 【电气】 changes its damage after checking armour and range.
  function carrotAttacks(g,p,available) {
    const attacks=[];
    for (const c of available) {
      const mode=g.fanMode(p,c), name=g.playName(p,c,mode), element=cards[name].attack;
      if (!element) continue;
      const vulnerable=t=>!immuneToHit(g,p,t,element,name);
      const targets=effectiveTargets(g.plan(p,c,mode)).filter(t=>threat(g,p,t)>0 && vulnerable(t));
      if (targets.length) attacks.push({targets,vulnerable,nature:g.damageElement(p,element,name)});
    }
    return attacks;
  }

  function lookoutTarget(g,p,targets) {
    if (!targets.length) return;
    const reachable=new Set(carrotAttacks(g,p,playable(p)).flatMap(a=>a.targets));
    const useful=targets.filter(t=>reachable.has(t));
    const score=t=>threat(g,p,t)+Number(t.hand.length<=p.hp)+Math.min(p.hp,t.hand.length)*.3;
    return (useful.length ? useful : targets).sort((a,b)=>score(b)-score(a))[0];
  }

  function electricLinks(g,p,available,candidates) {
    const linked=g.living.filter(t=>t.linked && !t.skills.includes('茂盛'));
    if (linked.some(t=>threat(g,p,t)<=0)) return [];
    const fresh=candidates.filter(t=>!t.linked);
    for (const {targets,vulnerable,nature} of carrotAttacks(g,p,available)) {
      if (nature==='普通') continue;
      const anchor=targets.find(t=>t.linked) || fresh.find(t=>targets.includes(t));
      if (!anchor) continue;
      const spread=t=>t!==anchor && vulnerable(t) && !t.skills.includes('屹立') && !t.skills.includes('茂盛');
      const others=fresh.filter(spread);
      if (!others.length && !linked.some(spread)) continue;
      return anchor.linked ? others.slice(0,2) : [anchor,...others.slice(0,1)];
    }
    return [];
  }

  function immuneToHit(g,p,t,element,slash) {
    if (t.resting) return true;
    if (!element || (!shellImmune(t) && !t.skills.includes('橡胶') && !t.skills.includes('茂盛') && !t.skills.includes('暴雨'))) return false;
    if (g.roomTarget(p,t) || (slash && p.skills.includes('暗水') && t.tags.includes('能力者')) ||
        (p.skills.includes('坦克') && g.distance(p,t)>baseRange(p))) return false;
    const nature=g.damageElement(p,element,slash);
    if (nature==='普通' && p.skills.includes('梦魇')) return false;
    return (nature==='火' && t.skills.includes('暴雨')) || growthImmune(t,p,nature,slash) || (nature!=='普通' && shellImmune(t)) ||
      rubberImmune(t,p,nature,slash);
  }

  function effectiveFollowUp(g,p,target,card,flurry) {
    const name=g.playName(p,card,g.fanMode(p,card));
    if (flurry && immuneToHit(g,p,target,cards[name].attack,name)) return false;
    return g.nativeFire(p,card) || !g.slashBlocker(p,target,name,g.suit(p,card),true);
  }

  function rainBonus(g,p,t,name) {
    if (!t.rainMarks || g.damageElement(p,cards[name].attack,name)!=='雷' ||
        !g.living.some(q=>q.skills.includes('暴雨'))) return 0;
    return g.rainTargets(t).reduce((score,q)=>score+(threat(g,p,q)>0 ? 2 : -3),0);
  }

  function electricBonus(g,p,t,name) {
    const rain=rainBonus(g,p,t,name);
    if (!t.linked) return rain;
    const element=cards[name].attack;
    if (g.damageElement(p,element,name)==='普通') return 0;
    const others=g.living.filter(q=>q!==t && q.linked && !q.skills.includes('屹立') &&
      !q.skills.includes('茂盛') && !immuneToHit(g,p,q,element,name));
    if (others.some(q=>threat(g,p,q)<=0)) return -5;
    return rain+(others.length ? 3 : 0);
  }

  // The rules allow targeting through armor. The bot skips known ineffective hits.
  function effectiveTargets(plan) {
    return plan.blocked ? plan.targets.filter(t=>!plan.blocked.has(t)) : plan.targets;
  }
  function exposedMassTargets(g,p,name,fromHand) {
    return g.massTargets(p,name,[],fromHand).filter(t=>!g.visibleEffect(t,'藤甲',p));
  }
  function moonTargets(g,p,plan,name) {
    const score=t=>threat(g,p,t)-t.hp*.45-lookoutPenalty(g,p,t)+electricBonus(g,p,t,name);
    const sorted=plan.targets.slice().sort((a,b)=>score(b)-score(a));
    const immune=t=>plan.blocked?.has(t) || immuneToHit(g,p,t,cards[name].attack,name);
    const enemies=sorted.filter(t=>threat(g,p,t)>0 && !immune(t));
    // A compulsory Slash with no hostile target can safely hit an immune seat.
    return enemies.length ? attackOrder(g,p,enemies,name,plan.max,1+g.wineBonus(p)).slice(0,plan.max) : [sorted.find(immune) || sorted[0]];
  }

  function takeCards(g,request) {
    const {p,target,visible,handCount,count=1,optional}=request;
    if (request.name==='瞭望') return Array.from({length:count},(_,handIndex)=>({handIndex}));
    const choices=removals(g,p,target,visible,handCount);
    if (optional && !(choices[0]?.score>0)) return false;
    const indices=Array.from({length:handCount},(_,handIndex)=>({handIndex}));
    const picks=[];
    for (const choice of choices.slice(0,count)) {
      if (picks.length && choice.score<=0) break;
      picks.push(choice.card || indices.splice(Math.floor(g.random()*indices.length),1)[0]);
    }
    return count>1 ? picks : picks[0];
  }

  // Hand transfers do not equip the recipient. Returning a useful weapon
  // lets an enemy undo the theft, whereas an ally can use it to upgrade.
  function transferCost(g,p,t,c) {
    const ally=threat(g,p,t)<0;
    if (c.name==='毒') return ally ? 15 : -1;
    const upgrade=cards[c.name].slot ? Math.max(0,equipGain(g,p,t,c)) : 0;
    return value(g,p,c)+(ally ? -1 : 1)*upgrade;
  }

  const byTransfer = (g,p,t) => (a,b)=>transferCost(g,p,t,a)-transferCost(g,p,t,b);

  function frenzyGift(g,p,t) {
    // The recipient can immediately dodge with the gift. Keep rescues for ourselves.
    return p.hand.filter(c=>g.cageName(t,c,true)!=='攻' &&
      !['闪','药','酒'].includes(c.name)).sort(byTransfer(g,p,t))[0] || null;
  }

  function validTargets(plan,targets) {
    if (!plan || plan.reason || targets.length < plan.min || targets.length > plan.max ||
        new Set(targets).size !== targets.length) return false;
    if (plan.victims) return !!plan.victims.get(targets[0])?.includes(targets[1]);
    return targets.every(t=>plan.targets.includes(t));
  }

  // Seat requests retain the original options. In particular, 寂静 expects
  // the actual array supplied by the engine, regardless of selection order.
  function seatSelection(request, chosen) {
    const {type,options} = request;
    if (!['pick','multi'].includes(type) || !options?.length) return null;
    if (Array.isArray(options[0])) {
      const compatible = options.filter(group=>chosen.every(t=>group.includes(t)));
      const answer = compatible.find(group=>group.length===chosen.length && group.every(t=>chosen.includes(t)));
      const next = compatible.filter(group=>group.length===chosen.length+1);
      const targets = [...new Set([...chosen,...next.flat()])];
      return {targets,answer,max:Math.max(...options.map(group=>group.length))};
    }
    if (!options[0].hand) return null;
    const max = request.count ?? 1;
    const valid = chosen.length >= (request.min ?? 1) && chosen.length <= max &&
      new Set(chosen).size === chosen.length && chosen.every(t=>options.includes(t));
    return {
      targets:max>1 && chosen.length===max ? chosen : options,
      answer:valid ? (type==='multi' ? chosen : chosen[0]) : undefined,
      max
    };
  }

  function booksToPlace(g,p) {
    // Reserve up to two activations. Extra books are still legal for players.
    const count=Math.min(g.bookLimit(p),4-p.books.length);
    if (count<=0) return [];
    const cost=c=>c.name==='毒' ? -1 : value(g,p,c);
    const keep=new Set(['整军','驳令','夺粮','拆营','围城','断粮']);
    const pool=p.hand.filter(c=>!keep.has(c.name) && cost(c)<6).sort((a,b)=>cost(a)-cost(b));
    // Once we can respond, play our attacks instead of storing them.
    if (p.books.length>=2) return pool.filter(c=>!attack(c) && cost(c)<3).slice(0,count);
    return pool.slice(0,Math.min(count,2-p.books.length));
  }
  function writingTarget(g,p,c,targets) {
    if (c.name==='拆营' || c.name==='夺粮') return removalTarget(g,p,targets)?.target;
    if (c.name==='解毒') return targets.includes(p) ? p : null;
    const delay=c.name==='围城' || c.name==='断粮';
    const priority=t=>threat(g,p,t)-t.hp*.45-t.hand.length*.1;
    return targets.filter(t=>threat(g,p,t)>0 && !(delay && t.faceDown))
      .sort((a,b)=>priority(b)-priority(a))[0];
  }
  function timeChoice(g,p,options) {
    const usable=options.filter(c=>c.timeCost.name!==c.name && (c.timeCost.name!=='毒' || g.quietPlay))
      .sort((a,b)=>byCost(g,p)(a.timeCost,b.timeCost));
    const best=preferredWriting(g,p,usable);
    return best && value(g,p,best.timeCost)<(best.name==='整军' ? 9 : 6) ? best : null;
  }
  function safeToRepeat(g,p) {
    // The fire precedes the virtual card and may wake every flipped enemy.
    return p.hp>cookingDamage(p) && !g.living.some(t=>t!==p &&
      (t.faceDown && threat(g,p,t)>0 || p.linked && t.linked && threat(g,p,t)<0));
  }
  function preferredWriting(g,p,options) {
    if (!options.length) return null;
    const priorities={药:13,解毒:12,整军:10,夺粮:7,拆营:5,围城:6,断粮:4,索贡:4,单挑:5,
      刺攻:6,炎攻:5,雷攻:5,攻:5,八卦阵:5,仁王盾:4};
    let best=null,high=0;
    for (const c of options) {
      let score=priorities[c.name];
      if (!score || (c.name==='药' && (p.skills.includes('僵尸') || p.hp===p.max || g.plan(p,c).min))) continue;
      if (cards[c.name].slot && armor(p)) continue;
      if (cards[c.name].target || attack(c)) {
        const t=writingTarget(g,p,c,effectiveTargets(g.plan(p,c)));
        if (!t) continue;
        if (c.name==='单挑' && t.hand.length && !p.hand.some(attack)) continue;
        if (attack(c) || c.name==='单挑') {
          if (t.hp===1) score+=6;
          if (!t.hand.length && c.name==='单挑') score+=2;
          if (c.name==='炎攻' && g.visibleEffect(t,'藤甲',p)) score+=4;
          if (t.linked && ['炎攻','雷攻'].includes(c.name) &&
              g.living.some(q=>q.linked && threat(g,p,q)<0)) continue;
        }
      }
      if (p.writtenNames.has(c.name)) {
        if (!safeToRepeat(g,p) || ['药','解毒'].includes(c.name)) continue;
        // Only risk a repeat for a finishing blow or surplus books at high HP.
        if (score<11 && (p.books.length<4 || p.hp<3)) continue;
        score-=6;
      }
      if (score>high) { high=score; best=c; }
    }
    return best;
  }
  function duelCard(g,p) {
    const score=c=>point(c) - value(g,p,c)*0.35 -
      (c.name==='毒' && !g.quietPlay ? 15 : 0);
    return p.hand.slice().sort((a,b)=>score(b)-score(a))[0];
  }

  function preferHealing(g,p,targets) {
    // Compare the signed value of hurting everyone with healing only the wounded.
    return targets.reduce((sum,t)=>sum+threat(g,p,t)*(t.hp<t.max ? 2 : 1),0)<0;
  }

  function rumbleChoice(g,p,pool) {
    // Monster immediately redraws the top card. Keep equipment in play.
    if (p.rumbleCount===2 && p.skills.includes('怪物')) return cheap(g,p,p.hand.length ? p.hand : pool);
    // Evaluate the attack that will still exist AFTER placing the card and losing the base form.
    const attacks=[];
    if (g.canAttackAgain(p)) for (const c of p.hand) {
      const mode=g.fanMode(p,c), name=g.playName(p,c,mode);
      if (!cards[name].attack) continue;
      for (const t of effectiveTargets(g.plan(p,c,mode,{door:true}))) {
        if (threat(g,p,t)<=0 || immuneToHit(g,p,t,cards[name].attack,name)) continue;
        const near=g.unlimitedReach(p,t) || g.distance(p,t,[])<=range(p);
        attacks.push({c,t,near});
      }
    }
    const neighbors=g.neighbors(p).filter(t=>g.distance(p,t,[])===1);
    const attacking=new Set(attacks.map(a=>a.c));
    const spare=pool.filter(x=>value(g,p,x)<6 && !attacking.has(x));
    let best=null, high=0;
    for (const c of pool) {
      const skill=g.rumbleResult(p,c), poison=c.name==='毒';
      const cost=poison ? -3 : value(g,p,c);
      if (cost>=6 || (p.gear.includes(c) && cost>0) ||
          ['整军','解毒','夺粮','拆营'].includes(c.name)) continue;
      if (attacking.size===1 && attacking.has(c)) continue;
      const shots=attacks.filter(a=>a.c!==c && (a.near || skill==='跳跃'));
      // Fire at the captain before surrendering the reach of 兽类 or 人兽.
      if (p.role==='反' && attacks.some(a=>a.t===g.lord && g.inAttackRange(p,g.lord)) &&
          !shots.some(a=>a.t===g.lord)) continue;
      const punch=shots.some(({t})=>!g.visibleEffect(t,'白银狮子',p) || ignoresSlashArmor(p));
      const jump=shots.some(a=>!a.near && (a.t===g.lord || !attacks.some(b=>b.near && b.c!==c)));
      const left=spare.length-Number(spare.includes(c));
      let benefit=0;
      if (skill==='毛皮') benefit=p.hp<=2 ? 9 : 6;
      if (skill==='脚力' && (p.form!=='兽类' || p.hand.length>p.hp+1)) benefit=4;
      if (skill==='跳跃' && jump) benefit=8;
      if (skill==='腕力' && punch) benefit=8;
      if (skill==='头脑' && shots.length) benefit=5;
      if (skill==='鹿角' && left && neighbors.some(t=>threat(g,p,t)>0 && (t.hand.length || t.gear.length))) benefit=6;
      if (skill==='重量' && left>=2 && neighbors.length &&
          (!preferHealing(g,p,neighbors) || neighbors.some(t=>t.hp<t.max && threat(g,p,t)<0))) benefit=5;
      if (benefit-cost>high) { high=benefit-cost; best=c; }
    }
    return best;
  }

  function monsterMassWorthwhile(g,p) {
    let exposed=0;
    for (const t of g.living) {
      if (t===p || !g.canTarget(p,t)) continue;
      if (g.visibleEffect(t,'藤甲',p)) continue;
      if (threat(g,p,t)<0) return false;
      if (t.hand.length<=2 && t.hp>=2 && !g.visibleEffect(t,'白银狮子',p)) exposed++;
    }
    // Once transformed, even a single remaining enemy may be worth hitting.
    return p.rumble==='怪物' || exposed>=2;
  }

  function shouldTransform(g,p,play) {
    // One of the draws is the cost itself. Count only genuinely new cards.
    const fresh=p.max+1-p.hand.length;
    if (!play || !p.hand.length || fresh<1 || p.hp<=1+g.poisonCost(p,p.hand.filter(c=>c.name==='毒').length)) return false;
    const name=g.playName(p,play.card,play.mode), def=cards[name];
    // Play equipment, wine, healing and other preparation before committing.
    if (def.replyWith) return p.hp>=3 && fresh>=2 && monsterMassWorthwhile(g,p);
    if (!def.attack && name!=='单挑') return false;
    const t=play.targets[0];
    // Both the form's distance bonus and Jump disappear on transformation.
    if (def.attack && !g.unlimitedReach(p,t) && g.distance(p,t,[])>range(p)) return false;
    const shields=def.attack && ignoresSlashArmor(p) ? [] : g.visibleGears(t,'防具',p);
    if (shields.some(c=>c.name==='白银狮子')) return false;
    const base=1+p.inspired+(def.attack ? g.wineBonus(p) : 0)+
      shields.filter(c=>def.attack==='火' && c.name==='藤甲' || name==='单挑' && c.name==='引蜂衣').length;
    const health=t.hp+t.armor;
    const finish=health===base+1 && t.hand.length<=2;
    if (finish && (t===g.lord || !t.hand.length)) return true;
    if (p.hp<=2 || health<=base) return false;
    // Cash in a charged attack before the turn ends. Don't wait for another
    // perfect hand when the captain is exposed or the target is threatening ours.
    if (def.attack && t.hand.length<=2 && (g.hasWine(p) || t===g.lord ||
        (p.role==='忠' && t.support<0 && g.lord.hp<=2 && threatensNext(g,p,t,g.lord)))) return true;
    if (fresh<2) return false;
    const repeat=has(p,'诸葛连弩') && playable(p).some(c=>c!==play.card &&
      cards[g.playName(p,c)].attack && effectiveTargets(g.plan(p,c,g.fanMode(p,c))).includes(t));
    return finish || repeat || (t===g.lord && t.hand.length<=1) || (fresh>=3 && !t.hand.length);
  }

  const cookingDamage = p => has(p,'藤甲') ? 2 : 1;

  function cookingRisk(g,p,card) {
    const hits=g.cookingMatches(p,card).filter(c=>!g.isHidden(c,p));
    return hits.length*cookingDamage(p);
  }

  function openingCost(g,p,t,c) {
    const friend=threat(g,p,t)<0;
    if (cards[c.name].slot) {
      const gain=equipGain(g,p,t,c);
      return value(g,p,c)-(friend ? gain : -gain)*2;
    }
    const exposed=p.hp<=p.cooking.length*cookingDamage(p);
    if (exposed && g.canSelfRescue(p,c)) return 20;
    if (friend && t.hp<=2 && p.hp>1) {
      if (c.name==='药' && !g.peachesChanged) return -9;
      if (c.name==='闪' || c.name==='酒' || g.combatPeach(p,c)) return -4;
    }
    return transferCost(g,p,t,c);
  }

  function shouldRansom(g,p) {
    if (p.hand.length>2) return false;
    const allies=g.living.filter(t=>t!==p && threat(g,p,t)<0);
    const rescue=playable(p).some(c=>g.canSelfRescue(p,c));
    if (p.hp===1) return rescue || allies.length>0;
    // A single point prevented leaves Bellemere alive even at higher X.
    // Consider only public skills, card counts and evidence of cooperation.
    const doctor=allies.find(t=>t.skills.includes('船医') && !t.shipDoctorUsed && (t.hand.length || t.gear.length));
    const canSignal=allies.length>=2 && allies.includes(g.lord);
    const trusted=p===g.lord || (p.role==='反' ? p.support<=-1 : p.support>=2 || canSignal);
    if (doctor && trusted) {
      if (p.hp===2) return true;
      // Spending several HP also leaves the captain exposed. Only take that
      // risk to help two wounded allies, one of whom is near death.
      return p!==g.lord && p.role!=='内' && allies.filter(t=>t.hp<t.max).length>=2 &&
        allies.some(t=>t.hp===1);
    }
    // With just one partner the bot keeps the hand and can reserve a rescue.
    return p.hp===2 && allies.length<2 && rescue;
  }

  // P(first death | predicted), measured with 40,000 uniform predictions
  // by scripts/forecast.js. Seat 1 is the public captain, never a device ID.
  const forecastRates = {
    '文斯莫克·索拉':660/3950, '托尼·托尼·乔巴':1553/4085, '霜月康家':475/4050,
    '贝尔梅尔':909/3995, '唐吉诃德·罗西南迪':2271/3962, '波特卡斯·D·露玖':289/3916,
    '费舍尔·泰格':925/3914, '乙姬':1154/4022, '希鲁鲁克':668/4124, '佩德洛':1079/3982
  };
  const seatRates = [1718/5046,1424/4986,1200/4926,1079/5023,1063/4993,1029/4991,1100/4986,1370/5049];
  // Offset 1 is the next player after Noland in turn order.
  const offsetRates = [0,1701/5713,1623/5713,1458/5717,1311/5713,1352/5714,1228/5714,1310/5716];
  function forecastTarget(g,owner,options) {
    const candidates=options.filter(t=>t!==owner);
    const weights=candidates.map(t=>{
      const seat=(t.id-g.lord.id+g.players.length)%g.players.length;
      const offset=(t.id-owner.id+g.players.length)%g.players.length;
      const prior=forecastRates[t.name] ?? .25;
      // Start with 20 equivalent observations so one unlucky game has little influence.
      const history=g.forecastHistory?.get(t.name);
      const rate=history ? (20*prior+history.first)/(20+history.predictions) : prior;
      // Public defensive abilities only. Transformation hasn't been chosen yet.
      const defense=t.skills.includes('藏子') || t.skills.includes('感化') ? 1 :
        t.skills.includes('船医') || t.skills.includes('变形') ? .5 : 0;
      const captain=t===g.lord ? (owner.role==='反' ? 1.3 : .65) : 1;
      const exposure=seatRates[seat]*offsetRates[offset];
      // Each extra effective HP roughly halves risk, without ruling a seat out.
      return (rate * exposure * captain) ** 1.35 * 2 ** (4-t.hp-defense);
    });
    let roll=g.random()*weights.reduce((sum,w)=>sum+w,0);
    for (let i=0;i<candidates.length;i++) {
      roll-=weights[i];
      if (roll<0) return candidates[i];
    }
    return candidates.at(-1);
  }

  function doorCost(g,p,options) {
    // Keep the last safe drink or rescue, and avoid paying with a card needed next turn.
    const score=c=>value(g,p,c)+Number(g.canBartend(p,c))*2+
      Number(p.hp<=2 && lastDoorRescue(g,p,c))*5+Number(['整军','药','闪'].includes(c.name))*2;
    return options.slice().sort((a,b)=>score(a)-score(b))[0];
  }

  function lastDoorRescue(g,p,c,play) {
    return c.name!=='毒' && g.canSelfRescue(p,c) &&
      !playable(p).some(t=>t!==play && t!==c && t.name!=='毒' && g.canSelfRescue(p,t));
  }

  function shouldCloseDoor(g,p,source,name,cost) {
    if (['伏兵','箭雨'].includes(name)) {
      if (has(p,'藤甲')) return false;
      // If the cheapest cost is already a legal response, retain the door for a second threat.
      if (!g.blockedHand(p,cost) && !g.cageName(p,cost) && !g.asDodge(p,cost) &&
          (name==='箭雨' ? cost.name==='闪' : !!cards[g.playName(p,cost)].attack)) return false;
    }
    if (['火计','连营','断粮','落雷'].includes(name) &&
        (cost.name==='药' || p.hp<=2 && lastDoorRescue(g,p,cost))) return false;
    if (['分粮','休整','整军','解毒','易装'].includes(name)) return false;
    if (name==='连营' && (p.linked || p.hand.length===1)) return false;
    if (name==='火计' && !source.hand.length) return false;
    if (['拆营','夺粮','互市'].includes(name)) {
      if (threat(g,p,source)<0 && [...p.gear,...p.delays].some(c=>loss(g,p,p,c)<0)) return false;
      if (name==='拆营' && p.hand.length===1 && !p.gear.length && !p.delays.length) return false;
    }
    if (name==='连营' && (value(g,p,cost)>=6 || (p.hp<=2 && g.canSelfRescue(p,cost)))) return false;
    return true;
  }

  function catLaughPlan(g,p) {
    // Check all Slashes by their current name, even when out of range or over quota.
    const slashes=playable(p).filter(c=>cards[g.playName(p,c)].attack);
    if (slashes.length && !p.skills.includes('月神')) return null;
    // Preserve a Dodge, rescue cards and useful equipment when cycling two cards for one.
    const dodge=p.hand.find(c=>c.name==='闪');
    const costs=[...p.hand,...p.gear].filter(c=>c!==dodge && !slashes.includes(c) &&
      !['药','毒','木牛流马'].includes(c.name) && (!p.gear.includes(c) || loss(g,p,p,c)<=0))
      .sort(byCost(g,p)).slice(0,2);
    if (costs.length<2 || costs.reduce((sum,c)=>sum+value(g,p,c),0)>8) return null;
    return costs;
  }

  // Keep one safe rescue at low HP, excluding the card we are about to play.
  function spareForDoor(g,p,c,play) {
    if (c===play || c.name==='毒' || c.name==='整军' || value(g,p,c)>3) return false;
    return p.hp>2 || !lastDoorRescue(g,p,c,play);
  }

  function spareForWine(g,p,c,play) {
    if (c===play.card || c.name==='毒' || value(g,p,c)>3) return false;
    if (!p.skills.includes('酒保')) return true;
    // At two HP, a finishing attack can justify spending the last rescue.
    const target=play.targets[0];
    if (p.hp===2 && target?.hp<=2 && target.armor===0) return true;
    return spareForDoor(g,p,c,play.card);
  }

  function doorPlan(g,p,free=false) {
    if (g.openDoor===p || !p.hand.length) return null;
    // Keep the card that needs the extra reach, and never pay a public poison.
    for (const card of p.hand) {
      if (!cards[g.playName(p,card)].attack && !['夺粮','断粮','互市'].includes(card.name)) continue;
      const mode=g.fanMode(p,card);
      const normal=effectiveTargets(g.plan(p,card,mode));
      const name=g.playName(p,card,mode), element=cards[name].attack;
      const best=targets=>Math.max(0,...targets.filter(t=>!element || !immuneToHit(g,p,t,element,name)).map(t=>threat(g,p,t)));
      if (best(effectiveTargets(g.plan(p,card,mode,{door:true})))<=best(normal)) continue;
      if (free) return true;
      const cost=doorCost(g,p,p.hand.filter(c=>spareForDoor(g,p,c,card)));
      if (cost) return cost;
    }
    return null;
  }

  function spiritMove(g,p) {
    let target,high=0;
    for (const t of g.skillTargets(p,'炸弹')) {
      const hostility=threat(g,p,t);
      if (!(hostility>0)) continue;
      const score=hostility+t.hand.length*.5-Number(t.spirits>0)*10-Number(t.faceDown)*2;
      if (score>high) { target=t; high=score; }
    }
    return target ? {skill:'炸弹',target} : null;
  }

  function roomChoice(g,p,pool) {
    // Release marked enemies, preferring distant seats to postponing a finishing blow.
    const release=g.room!==p && g.room.slaughterMarks && threat(g,p,g.room)>0;
    const score=t=>threat(g,p,t)+(g.inAttackRange(p,t) ? 0 : 3)
      -t.slaughterMarks*3-(t.hp===1 && g.inAttackRange(p,t) ? 6 : 0);
    const best=pool.filter(t=>threat(g,p,t)>0).sort((a,b)=>score(b)-score(a))[0];
    if (best && score(best)>0 && (release || g.room===p || score(best)>score(g.room))) return best;
    return release ? p : null;
  }

  function fortressValue(g,p,c) {
    if (c.name==='毒') return -1;
    return value(g,p,c);
  }
  function fortressChoice(g,p,pool=p.hand.filter(canFortify)) {
    // Only stow poison when silence prevents the public hand-loss penalty.
    const priority=c=>c.name==='毒' ? (g.quietPlay ? 6 : 0) :
      ['闪','驳令','药','酒'].includes(c.name) ? 3 : 1;
    return pool.filter(c=>priority(c)>0).sort((a,b)=>priority(b)-priority(a))[0] || null;
  }

  // A missed Slash still seals abilities. Evaluate the turn left to disrupt
  // separately from the chance to hit, using only public information.
  function backstabCost(g,p,t,pool) {
    if (threat(g,p,t)<=0) return null;
    const captain=t===g.lord;
    const finishing=t.hp<=(1+g.wineBonus(p));
    const seal=p.skills.includes('暗水') && t.tags.includes('能力者') && !t.darkWaterSkills;
    const acting=t===g.active && ['准备','判定','摸牌','出牌'].includes(g.phase);
    const exposed=t.hand.length<=2;
    const known=captain || Math.abs(t.support)>=1.5 || g.living.length===2;
    if (!known && (p.role!=='内' || g.living.length>4)) return null;
    const valuable=t.gear.some(c=>!virtualCopy(c) && loss(g,p,t,c)>=5);
    const guarded=g.visibleEffect(t,'八卦阵',p) && !ignoresSlashArmor(p);
    // A known threat with an ordinary hand is worth a spare Slash. When an
    // active ability user is drawing up, even 八卦阵 can't undo the seal.
    const hitBudget=3+Number(exposed)+Number(valuable)+Number(captain || finishing)
      -Number(t.hand.length>=4)-2*Number(guarded);
    const sealBudget=seal ? (acting ? 5 : 3) : 0;
    const budget=Math.max(hitBudget,sealBudget);
    const needsWeapon=g.visibleEffect(t,'藤甲',p);
    const price=c=>{
      if (p.gear.includes(c)) {
        // Keep the very weapon needed to pierce armor or cover distant seats.
        if (needsWeapon && ['青釭剑','朱雀羽扇'].includes(c.name)) return Infinity;
        const cost=loss(g,p,p,c);
        if (cost>0 && (cards[c.name].slot==='武器' || cards[c.name].slot==='防御船')) return cost+3;
        return cost;
      }
      if (g.handPoison(p,c)) return g.hasSilence(p) || g.quietPlay ? 0 : Infinity;
      if (c.name==='药' || (c.name==='酒' && p.hp<=2)) return Infinity;
      if (c.name==='闪') return p.hand.some(x=>x!==c && x.name==='闪') ? 3 : Infinity;
      if (c.name==='整军') return 6;
      return value(g,p,c);
    };
    const best=pool.slice().sort((a,b)=>price(a)-price(b))[0];
    return price(best)<=budget ? best : null;
  }

  function takeInCards(g,p,owner) {
    // Infer allies only from public actions. A lone renegade has no permanent allies.
    // A neutral non-captain may receive one low-cost card after normal plays.
    // Use the recipient's public record, equipment and hand count only.
    if (owner!==g.lord && Math.abs(owner.support)<2 && g.living.length>3 &&
        !owner.faceDown && owner.hand.length<4 && p.role!=='内') {
      const evidence=(p.role==='反' ? -1 : 1)*owner.support;
      if (evidence<0) return [];
      const spare=p.hand.length>g.handLimit(p);
      const low=c=>{
        if (g.handPoison(p,c) || ['毒','药','酒','闪','驳令','生命归还','整军','解毒'].includes(c.name)) return false;
        if (g.asDodge(p,c) || g.slashOrDodge(p,c)) return false;
        if (cards[c.name].slot) return value(g,p,c)<=1.5 && equipGain(g,p,owner,c)<=1;
        if (attack(c)) return c.name==='攻' && spare && p.hand.filter(attack).length>=2;
        return value(g,p,c)<=2 && (spare || ['落雷','连营','借势','火计'].includes(c.name));
      };
      return p.hand.filter(low).sort(byCost(g,p)).slice(0,1);
    }
    if (p.role==='内' || threat(g,p,owner)>=0 || (owner!==g.lord && Math.abs(owner.support)<2)) return [];
    // Up to three for 慈爱 plus two for 铁拳. Only send real surplus beyond three.
    const held=owner.hand.length;
    if (held>=5 || owner.faceDown) return [];
    const spare=p.hand.length-g.handLimit(p);
    const budget=Math.min(3,5-held,Math.max(spare,Math.min(2,3-held)));
    if (budget<=0) return [];
    const dodge=p.hand.find(c=>c.name==='闪');
    return p.hand.filter(c=>c!==dodge && !['药','酒','毒','驳令'].includes(c.name) &&
      (c.name==='闪' || transferCost(g,p,owner,c)<=4))
      .sort(byTransfer(g,p,owner)).slice(0,budget);
  }

  // Keep a dodge, but turn excess dodges into an attack or another draw for an ally.
  function dadanSpare(g,p) {
    const dodge=p.hand.find(c=>c.name==='闪');
    return p.hand.filter(c=>c!==dodge && (c.name==='闪' || value(g,p,c)<6)).sort(byCost(g,p));
  }

  // Project the range after 慈爱 without changing the live board. Reserve the
  // actual Slash or both 铁拳 materials before counting cards available to give.
  function kindnessShot(g,p,spare) {
    if (!g.canAttackAgain(p)) return null;
    const pool=spare.filter(c=>!g.blockedHand(p,c));
    let best=null;
    function consider(card,mode) {
      for (const t of effectiveTargets(g.plan(p,card,mode,{reach:Infinity}))) {
        if (threat(g,p,t)<=0 || g.inAttackRange(p,t) || g.unlimitedReach(p,t)) continue;
        const keep=[card];
        if (mode==='铁拳') {
          const second=g.spearPartners(p,card,t).find(c=>pool.includes(c));
          if (!second) continue;
          keep.push(second);
        }
        const distance=g.distance(p,t);
        const score=threat(g,p,t)-distance+(t.hp<=2 ? 2 : 0)-(keep.length-1);
        if ((!best || score>best.score) && distance<=3 && spare.filter(c=>!keep.includes(c)).length>=3) {
          best={distance,keep,score};
        }
      }
    }
    for (const c of playable(p)) {
      if (cards[g.playName(p,c)].attack) consider(c,g.fanMode(p,c));
    }
    if (p.skills.includes('铁拳') && pool.length>=2) {
      for (const c of pool) consider(c,'铁拳');
    }
    return best;
  }

  function kindnessPlan(g,p,seats) {
    const plan=new Map(),spare=dadanSpare(g,p);
    if (seats.length<3 || spare.length<3) return plan;
    const shot=kindnessShot(g,p,spare);
    if (!shot && p.hand.length-p.hp<3) return plan;
    // A gift equips immediately. Match harmful replacements to enemies first.
    const offers=[];
    for (const t of seats) {
      if (g.visibleEffect(t,'战象',p)) continue;
      const ally=threat(g,p,t)<0;
      for (const c of spare) {
        if (shot?.keep.includes(c)) continue;
        const equipment=cards[c.name].slot;
        const gain=equipment ? giftGain(g,p,t,c) : 0;
        if (equipment ? gain<=0 : !ally) continue;
        offers.push({t,c,score:gain+(ally && !t.hand.length ? 1 : 0)-value(g,p,c)*.1});
      }
    }
    const given=new Set();
    for (const {t,c} of offers.sort((a,b)=>b.score-a.score)) {
      if (plan.has(t) || given.has(c)) continue;
      plan.set(t,c);
      given.add(c);
      if (plan.size===3) return plan;
    }
    return new Map();
  }

  function inciteTarget(g,giver,owner,targets) {
    const score=t=>threat(g,giver,t)+(t.hp===1 ? 2 : 0)-t.hand.length*.2;
    return targets.filter(t=>!g.visibleEffect(t,'藤甲',giver) || ignoresSlashArmor(owner) || has(owner,'朱雀羽扇'))
      .sort((a,b)=>score(b)-score(a))[0];
  }

  function oiranDiscard(g,p) {
    const bad=p.gear.filter(c=>loss(g,p,p,c)<0);
    if (bad.length) return [cheap(g,p,bad)];
    // Keep a card to give away and preserve useful attacks and tricks.
    if (g.active!==p || g.phase!=='出牌' || p.hand.length<2 || p.hand.length>p.max+1 ||
        !g.skillTargets(p,'魅惑').some(t=>threat(g,p,t)>0)) return null;
    const keep=['整军','夺粮','拆营','单挑','围城','伏兵'];
    const spare=p.hand.filter(c=>value(g,p,c)<=1 && !cards[c.name].attack && !keep.includes(c.name));
    const cost=cheap(g,p,spare);
    return cost && p.hand.some(c=>c!==cost && value(g,p,c)<=3) ? [cost] : null;
  }

  function charmReturn(g,t,p,pool,need) {
    const sorted=pool.slice().sort(byTransfer(g,t,p));
    const ally=threat(g,t,p)<0;
    const affordable=sorted.filter(c=>transferCost(g,t,p,c)<=(ally ? 3 : 0));
    if (!need || need>pool.length) return affordable.length ? affordable : null;
    const pay=sorted.slice(0,need);
    const cost=pay.reduce((sum,c)=>sum+Math.max(0,transferCost(g,t,p,c)),0);
    if (t.hp<=1 || cost<=(ally ? 10 : t.hp<=2 ? 6 : 3)) return pay;
    return affordable.length ? affordable : null;
  }

  // 优先在普通杀之前利用花童换牌。
  function tokoLaugh(g,p,best) {
    if (p.hp<3 || !g.skillTargets(p,'爆笑').length) return false;
    const heal=playable(p).some(c=>c.name==='药' && g.canSelfRescue(p,c));
    if (best) return heal && p.hp===p.max && best.card.name!=='整军';
    if (heal || p.gear.some(c=>loss(g,p,p,c)<0)) return true;
    if (p.hand.length>=p.hp-1) return false;
    if (p.hp>=4) return true;
    // At three HP only risk a final push against a wounded captain with a fallback.
    return p.role==='反' && g.lord.hp<=2 && g.canTarget(p,g.lord) &&
      p.hand.some(c=>g.asDodge(p,c) || c.name==='闪' || g.canSelfRescue(p,c));
  }

  function tokoDiscard(g,p,options,count) {
    const keep=c=>{
      if (!p.hand.includes(c)) return value(g,p,c);
      const name=g.playName(p,c);
      if (cards[name].attack && effectiveTargets(g.plan(p,c,g.fanMode(p,c))).some(t=>threat(g,p,t)>0))
        return g.suit(p,c)==='♣' ? 8 : 5;
      if (['整军','夺粮','拆营','解毒'].includes(name)) return 6;
      return value(g,p,c);
    };
    const costs=new Map(options.map(c=>[c,keep(c)]));
    return options.slice().sort((a,b)=>costs.get(a)-costs.get(b)).slice(0,count);
  }

  // Only take on 残生 when the next play can exploit the bonus, or a teammate needs urgent help.
  function doctorDose(g,p,available,best) {
    if (p.poisonMarks || p.hp<=2) return null;
    const card=available.filter(c=>g.canDose(p,c)).sort((a,b)=>g.doseCost(p,a)-g.doseCost(p,b))[0];
    if (!card) return null;
    const reserve=p.hp-g.doseCost(p,card);
    if (reserve<=2) return null;
    const targets=g.plan(p,card).targets;
    const urgent=targets.find(t=>t!==p && threat(g,p,t)<0 &&
      (t.faceDown || (t===g.lord && t.hp===1 && t.hp<t.max)));
    if (urgent && reserve>=4) return {card,targets:[urgent]};
    if (!best || !targets.includes(p)) return null;
    const name=g.playName(p,best.card,best.mode);
    const exposed=t=>threat(g,p,t)>0 && !g.visibleEffect(t,'白银狮子',p);
    if (cards[name].replyWith) {
      const group=exposedMassTargets(g,p,name,g.fromHand(p,best.card,best.mode));
      if (group.filter(exposed).length<=group.filter(t=>threat(g,p,t)<0).length) return null;
    } else {
      const [t]=best.targets;
      if (!t || !(cards[name].attack || name==='单挑') || !exposed(t)) return null;
      if (t.hp===1 || (name==='单挑' && t.hand.length && !available.some(attack))) return null;
      if (t.hand.length>1 && !g.hasWine(p) && (reserve===3 || p.role==='主' || p.role==='内')) return null;
    }
    return {card,targets:[p]};
  }

  // Bank draw, area damage and one rescue for the turn 八岐 becomes reliable.
  function orochiDiscard(g,p,count) {
    const rescue=p.hand.find(c=>g.canSelfRescue(p,c));
    const keep=c=>{
      if (c===rescue) return 14;
      if (cards[c.name].replyWith || c.name==='整军') return 10;
      if (['夺粮','单挑','拆营'].includes(c.name)) return 7;
      return value(g,p,c);
    };
    return p.hand.slice().sort((a,b)=>keep(a)-keep(b)).slice(0,count);
  }

  function sourceDamageBonus(p,other,slash) {
    let damage=other.inspired || 0;
    if (other.skills.includes('残生') && other.poisonMarks) damage++;
    if (other.skills.includes('硬汉')) damage+=other.toughCount;
    if (other.skills.includes('腕力') || other.rumble==='怪物') damage++;
    if (other.skills.includes('奋起')) damage++;
    if (other.skills.includes('假投') && sameAllegiance(other,p)) damage++;
    if (other.skills.includes('梦魇') && p.tags.includes('天龙人')) damage++;
    if (slash==='攻' && other.skills.includes('铁拳')) damage++;
    return damage;
  }

  // Only pass on a defensive response when the visible hit leaves at least three HP.
  function orochiTakeHit(p,other,need,{forced,escort,slashPower,slash,element,ignore}) {
    if (p.hp<4 || !other || forced || escort || (need!=='闪' && need!=='攻')) return false;
    if (slashPower && !element) return false;
    if (p.linked && (element==='火' || element==='雷' || blackGun(other,slash))) return false;
    let damage=(slashPower || 1)+sourceDamageBonus(p,other,slash);
    if (lustBonus(p,other)) damage++;
    if (!ignore && element==='火' && has(p,'藤甲')) damage++;
    if (!slashPower && has(p,'引蜂衣')) damage++;
    if (!ignore && has(p,'白银狮子')) damage=1;
    return p.hp-damage>=3;
  }

  // Consider surplus cards after normal plays. Keep rescue, defense, counters and loaded equipment.
  function mirrorCost(g,p) {
    const pool=[...p.hand,...p.gear].filter(c=>{
      if (['毒','药','闪','驳令','酒'].includes(c.name)) return false;
      if (p.gear.includes(c)) return loss(g,p,p,c)<=0;
      return value(g,p,c)<=3;
    });
    return cheap(g,p,pool) || null;
  }
  function mirrorMove(g,p) {
    const targets=g.skillTargets(p,'镜镜');
    if (!targets.length) return null;
    const cost=mirrorCost(g,p);
    if (!cost) return null;
    const spare=p.hand.length+p.gear.length>1;
    const overflow=p.hand.length>g.handLimit(p);
    const cheapLoss=p.gear.includes(cost) || value(g,p,cost)<=0;
    const ready=p.reflectionRound!==g.round && spare;
    if (targets.includes(p) && (ready || p.hp<=2 || overflow || cheapLoss ||
        g.living.some(t=>t!==p && g.hasMirror(t) && threat(g,p,t)>0 && g.distance(p,t)>1)))
      return {skill:'镜镜',target:p};
    const allies=targets.filter(t=>t!==p && threat(g,p,t)<0 && !t.faceDown &&
      ((ready && (t.hp<=2 || t===g.lord)) || ((overflow || cheapLoss) && t.hand.length>0)));
    const score=t=>Number(t===g.lord)*3-t.hp+Math.min(t.hand.length,3);
    const target=allies.sort((a,b)=>score(b)-score(a))[0];
    return target ? {skill:'镜镜',target} : null;
  }

  // With less than a table's worth of cards left, a reshuffle can return
  // exactly the same play. Compare the actor's view, without peeking at the deck.
  function shortPilePlay(g,p,{card,mode,targets}) {
    if (g.pile.length+g.discard.length>g.players.length) return null;
    const id=c=>c.id ?? cardLabel(c);
    const visible=c=>g.isHidden(c,p) ? null : id(c);
    return JSON.stringify([
      id(card),mode,targets.map(t=>t.id),g.pile.length,g.discard.map(visible),
      g.peachesChanged,g.attacks,[...g.phaseUsed],p.drank,p.skills,
      playable(p).map(c=>[id(c),g.hasBud(c)]),
      g.living.map(t=>[t.id,t.hp,t.max,t.armor,t.hand.length,t.linked,t.faceDown,t.resting,
        t.gear.map(visible),t.delays.map(visible)])
    ]);
  }

  // Only rely on the acting player's information. If a hit could be fatal
  // or boosted, a suspected ally could still choose to pay and push it through.
  function canShareReform(g,p,t,power) {
    return p.hp>1 && p.skills.includes('感化') && !p.reformUsed && t.alive && !t.resting &&
      threat(g,p,t)<0 && power===1 && !sourceDamageBonus(p,t,'攻') && !lustBonus(t,p) &&
      !g.roomTarget(t,p) && !(t.skills.includes('火拳') && has(p,'藤甲')) &&
      !(t.skills.includes('坦克') && g.distance(t,p)>baseRange(t)) &&
      !(t.skills.includes('暗水') && p.tags.includes('能力者')) &&
      !(g.visibleEffect(t,'古锭刀',p) && !p.hand.length);
  }
  function coexistPartner(g,p,options,name,fallback) {
    if (cards[name].kind==='延时') {
      if (p.skills.includes('遇害') && (p.hp<=2 || !p.hand.some(c=>c.name==='闪'))) return null;
      return options.filter(t=>threat(g,p,t)>0 && (name!=='落雷' ||
        !t.skills.includes('橡胶') && !t.skills.includes('茂盛') && !shellImmune(t))).sort((a,b)=>threat(g,p,b)-threat(g,p,a))[0] ?? null;
    }
    if (p.hp<=1 || !p.skills.includes('遇害') || !p.skills.includes('感化')) return fallback ?? null;
    if (name==='火计') return null;
    const score=t=>{
      if (threat(g,p,t)>=0 || (name==='连营' && !t.linked)) return -Infinity;
      // 奋起 costs the ally HP before 感化 can prevent any damage.
      if (t.skills.includes('奋起') || g.roomTarget(t,p)) return -Infinity;
      const canReform=canShareReform(g,p,t,1+g.wineBonus(t)) &&
        !g.slashBlocker(t,p,t.skills.includes('火拳') ? '炎攻' : '攻',null,true);
      const healing=['药','休整','解毒'].includes(name);
      const heal=healing && t.hp<t.max;
      if (healing && !heal && !canReform) return -Infinity;
      if (!canReform && p.reformUsed && p.hp<=2 && !heal) return -Infinity;
      return Number(canReform)*5 + Number(heal)*4 + Number(t.hp===1)*3 +
        Number(t.hp<t.max)*2 - Math.min(5,t.hand.length)*0.5 - threat(g,p,t)*0.25;
    };
    return options.map(t=>({t,n:score(t)})).filter(x=>Number.isFinite(x.n)).sort((a,b)=>b.n-a.n)[0]?.t ?? null;
  }

  function exhaustsShadows(p,c) {
    return !p.stormTurn && p.skills.includes('暴走') && p.skills.includes('百影') &&
      p.hand.includes(c.timeCost || c) && point(c.timeCost || c)>=p.shadowMarks;
  }
  // Gold pays for one action per turn. A spent hand card, unlike gold, could
  // have paid for 侠盗. Save the versatile cards for later turns.
  function goldWineCost(g,p,pool) {
    const cost=c=>{
      if (c.name==='毒') return -1;
      if (c.name==='酒') return 0;
      if (['整军','夺粮','拆营','解毒','驳令'].includes(c.name)) return 5;
      return value(g,p,c);
    };
    return pool.slice().sort((a,b)=>cost(a)-cost(b))[0];
  }

  function spareGoldWine(g,p) {
    if (!goldAvailable(p) || g.wineAsPeach(p) || p.drank || g.hasWine(p) || !g.canTarget(p,p)) return null;
    const spare=p.gold.filter(c=>c.name==='毒' || value(g,p,c)<=3);
    const card=goldWineCost(g,p,spare);
    if (!card) return null;
    const mode=card.name==='酒' ? undefined : '存金';
    return g.plan(p,card,mode).reason ? null : {card,targets:[],mode};
  }

  function bot(g, request) {
    const { p, type, other } = request;
    let {options}=request;
    if (type==='pick' && request.title==='共处' && request.coexistCard)
      return coexistPartner(g,p,options,request.coexistCard,request.suggested);
    if (request.coexistHit && ((type==='reply' && request.need==='闪') || (type==='pick' && request.title==='八卦阵')) &&
        canShareReform(g,p,other,request.slashPower)) return null;
    if (type==='pick' && request.title==='供金' && request.suggested?.hand &&
        spyEndgame(g,p) && wouldBlockOffense(g,p,request.suggested)) return null;
    if (type==='pick' && request.title==='大话' && options.includes(p)) return forecastTarget(g,p,options);
    if (type==='multi' && request.title==='爆笑' && p.skills.includes('花童')) return tokoDiscard(g,p,options,request.count);
    if (type==='multi' && request.title==='花魁') return oiranDiscard(g,p);
    if (type === 'pick' || type === 'multi') return request.suggested ?? null;
    if (type === 'reply') {
      if (request.duelHistory?.size) {
        options=options.filter(c=>!request.duelHistory.has(c.timeCost || c));
        if (!options.length) return null;
      }
      if (p.skills.includes('暴走')) {
        options=options.filter(c=>!exhaustsShadows(p,c));
        if (!options.length) return null;
      }
      if (request.need==='闪' && request.slashPower && immuneToHit(g,other,p,request.element,request.slash)) return null;
      if (p.skills.includes('八岐') && p.hp*2>13 && replyIsUse(request.need,request) && !request.borrowed) return null;
      if (p.skills.includes('八岐') && orochiTakeHit(p,other,request.need,request)) return null;
      const friendly = threat(g,p,other) < 0;
      if (goldAvailable(p)) {
        const stored=options.filter(c=>p.gold.includes(c));
        if (stored.length && (request.need==='酒' || (request.need==='药' && other===p)))
          return goldWineCost(g,p,stored);
        // If another hit could force a rescue, answer from hand first and
        // retain the option to turn any gold into wine or save the captain.
        const reserve=p.hp<=2 || (p.role==='忠' && g.lord.hp<=1 &&
          p.gold.some(c=>g.canRescue(p,c,g.lord)));
        if (stored.length && g.active!==p && (!reserve || request.rescue))
          options=stored.concat(options.filter(c=>!p.gold.includes(c)));
      }
      if ((request.escort || request.need === '药') && !friendly) return null;
      if (request.borrowed && (friendly || g.claimableWeapons(p,p).every(c=>loss(g,p,p,c)<0))) return null;
      if (request.forced && request.need==='攻') {
        options=options.filter(c=>effectiveFollowUp(g,p,other,c,request.flurry));
        if (!options.length) return null;
      }
      if (request.need === '驳令') {
        if (!request.trick) return null;
        if (request.previousCounters) {
          options=options.filter(c=>!request.previousCounters.has(c.timeCost || c));
          if (!options.length) return null;
        }
        if (options[0].writing && p.writtenNames.has('驳令') && (p.hp<=2 || !safeToRepeat(g,p))) return null;
        if (spyEndgame(g,p) && other!==p && !damageTricks.has(request.trick)) {
          if (other===g.lord && holdCaptainAid(g,p)) return null;
          if (!friendly && request.trick==='分粮' && options.length===1) return null;
        }
        if (request.trick==='分粮') return harvestCounter(g,p,other,friendly,request.cancelled,options[0]);
        const impact=['拆营','夺粮','互市'].includes(request.trick) ?
          [...other.gear,...other.delays].map(c=>loss(g,p,other,c)) : [];
        const canHelp=impact.some(n=>n<0) && (
          (request.actor && (threat(g,p,request.actor)<0)===friendly) ||
          (!other.hand.length && impact.every(n=>n<=0)));
        const beneficial = canHelp || beneficialTricks.has(request.trick) ||
          (request.trick === '连营' && other.linked);
        const fatalChain=request.trick==='火计' && request.actor && other.linked &&
          !immuneToHit(g,request.actor,other,'火') && g.living.some(q=>q!==other && q.linked &&
            fireDeath(g,request.actor,q,null,true) && threat(g,p,q)<=0);
        const shouldBlock = !!fatalChain || friendly !== beneficial;
        if (shouldBlock === request.cancelled) return null;
      }
      if (p.skills.includes('出窍') && !request.rescue && !request.forced && options.length>1) {
        const dark=options.find(c=>black(g.suit(p,c)));
        if (dark && (g.active!==p || p.hp<=2)) return dark;
      }
      if (request.rescue && other===p && p.skills.includes('庸医')) {
        const peach=options.find(c=>c.name==='药');
        if (peach) return peach;
      }
      if (g.wineSkill(p) && (request.need==='酒' || (request.need==='药' && other===p))) {
        return options.find(c=>c.name==='酒') || cheap(g,p,options.filter(c=>c.name!=='毒' || g.quietPlay && g.hasSilence(p))) || null;
      }
      if (p.cooking.length && options.length>1 && replyIsUse(request.need,request)) {
        const cost=c=>cookingRisk(g,p,c)*2+Number(c.name!=='酒');
        return options.slice().sort((a,b)=>cost(a)-cost(b))[0];
      }
      if (request.useDodge && p.skills.includes('魂汲')) {
        const redDodge=options.find(c=>g.fromHand(p,c) && ['♥','♦'].includes(g.suit(p,c)));
        if (redDodge) return redDodge;
      }
      return options.find(c=>!c.writing && c.name==='酒') || options.find(c=>!c.writing) ||
        options.find(c=>!p.writtenNames.has(c.name)) || (safeToRepeat(g,p) ? options[0] : null);
    }
    if (type === 'discard') {
      if (p.skills.includes('橡胶') || p.skills.includes('光合')) {
        const exempt=c=>(p.skills.includes('橡胶') && c.name==='攻') || (p.skills.includes('光合') && g.hasBud(c));
        const cost=byCost(g,p);
        return p.hand.slice().sort((a,b)=>Number(exempt(a))-Number(exempt(b)) || cost(a,b)).slice(0,request.count);
      }
      if (p.skills.includes('八岐')) return orochiDiscard(g,p,request.count);
      if (p.skills.includes('酒保') && p.hp<=2) {
        const reserve=playable(p).filter(c=>c.name!=='毒' && g.canSelfRescue(p,c)).sort(byCost(g,p)).at(-1);
        if (reserve && p.hand.includes(reserve) && request.count<p.hand.length)
          return p.hand.filter(c=>c!==reserve).sort(byCost(g,p)).slice(0,request.count);
      }
      if (spyEndgame(g,p)) {
        const reserve=p.hand.find(c=>c.name==='酒' && g.canSelfRescue(p,c));
        if (reserve && request.count<p.hand.length && !p.hand.some(c=>c!==reserve && g.canSelfRescue(p,c)))
          return p.hand.filter(c=>c!==reserve).sort(byCost(g,p)).slice(0,request.count);
      }
      return p.hand.slice().sort(byCost(g,p)).slice(0,request.count);
    }
    if (type === 'take') return takeCards(g,request);
    if (type !== 'play') return null;
    const action=spreadBroadcast(g,p,botPlay(g,p));
    if (action?.card && exhaustsShadows(p,action.card) && g.fromHand(p,action.card,action.mode) &&
        action.mode!=='牛鬼' && (action.targets?.length || g.playName(p,action.card,action.mode)!=='连营')) return null;
    if (action?.card && request.previousPlays?.has(shortPilePlay(g,p,action))) return null;
    return action;
  }

  // A rebel can break the lord's revival by reaching the last unmarked opponent.
  // Use only visible support, never hidden identities or illegal extra targets.
  function spreadBroadcast(g,p,action) {
    if (p.role!=='反' || hasConquerorHaki(p.name) || !action?.card || action.mode || action.targets?.length!==1 ||
        action.targets[0]!==g.lord || !p.skills.includes('广播') ||
        !g.lord.skills.includes('契约') || !g.lord.skills.includes('革职') ||
        !['攻','雷攻','炎攻','刺攻','单挑','火计','索贡'].includes(action.card.name)) return action;
    const missing=g.living.filter(t=>t!==g.lord && !t.broadcast);
    if (missing.length!==1 && p.hand.length<10) return action;
    const plan=g.plan(p,action.card);
    if (plan.victims || plan.min!==1 || plan.max!==1) return action;
    const target=plan.targets.filter(t=>t!==p && missing.includes(t) && t.support>=0 && !plan.blocked?.has(t))
      .sort((a,b)=>b.support-a.support || a.hp-b.hp)[0];
    return target ? {...action,targets:[target]} : action;
  }

  function botPlay(g,p) {
    if (p.skills.includes('牛鬼') && (g.pile.length || g.discard.length)) {
      const card=p.hand.find(c=>g.canRecastPoison(p,c) && !g.recastCards.has(c));
      if (card) return {mode:'牛鬼',card,targets:[]};
    }
    const hosts=g.skillTargets(p,'收容');
    for (const owner of g.skillTargets(p,'蒙士')) {
      const target=inciteTarget(g,p,owner,g.misledTargets(owner,p));
      const give=g.transferable(p).sort(byTransfer(g,p,owner))[0];
      const budget=target?.hp===1 || threat(g,p,owner)<0 ? 4 : 2;
      if (target && threat(g,p,target)>0 && transferCost(g,p,owner,give)<=budget) return {skill:'蒙士',target:owner};
    }
    if (p.spirits && p.skills.includes('炸弹')) {
      const move=spiritMove(g,p);
      if (move) return move;
    }
    // 【求药】和【自陨】无次数限制，但会消耗出杀次数。先考虑能命中的手牌。
    const hasAttack=(finish=false)=>playable(p).some(c=>{
      const mode=g.fanMode(p,c), name=g.playName(p,c,mode);
      return cards[name].attack && effectiveTargets(g.plan(p,c,mode)).some(t=>
        (!finish || (t.hp+t.armor<=2 && !t.hand.length)) &&
        threat(g,p,t)>0 && !immuneToHit(g,p,t,cards[name].attack,name));
    });
    let deferredSkill=null;
    for (const skill of p.skills) {
      if (skill==='收容' || skill==='蒙士') continue; // Shared skills are planned separately.
      if (skill==='重现') {
        if (g.skillTargets(p,skill).length) {
          const cost=cheap(g,p,[...p.hand,...p.gear]);
          if (value(g,p,cost)<6 || p.hand.length>g.handLimit(p)) return {skill,target:p};
        }
        continue;
      }
      if (skill==='恶梦') {
        const targets=g.skillTargets(p,skill).filter(t=>threat(g,p,t)>0 && !t.skills.includes('牛鬼'));
        if (!targets.length) continue;
        // Prefer an enemy who needs another player to regain the mark without attacking us.
        const risk=t=>threat(g,p,t)+(t.skills.includes('广播') ? 0 : 4);
        const target=targets.sort((a,b)=>risk(b)-risk(a))[0];
        const urgent=p.skills.includes('契约') && p.skills.includes('革职') &&
          g.living.filter(t=>t!==p && !t.broadcast).length<=2;
        const cost=cheap(g,p,p.hand);
        if (value(g,p,cost)<=(urgent ? 4 : 0)) return {skill,target};
        if (value(g,p,cost)<=2 || (p.hand.length>g.handLimit(p) && value(g,p,cost)<6)) deferredSkill={skill,target};
        continue;
      }
      if (skill==='假死') {
        if (p.hp>=4 && p.skills.includes('八岐') && g.skillTargets(p,skill).length &&
            playable(p).some(c=>!g.plan(p,c).reason && !g.handPoison(p,c) && c.name!=='酒' && c.name!=='连营')) return {skill,target:p};
        continue;
      }
      if (skill==='森森') continue; // Keep the draw and recovery skills until dying.
      if (skill==='魅惑') continue; // Spend useful cards before checking the hand deficit.
      if (skill==='慈爱') continue; // Finish useful plays before fixing the range or distributing surplus.
      if (skill==='心脏') {
        const target=g.skillTargets(p,skill).filter(t=>threat(g,p,t)<0).sort((a,b)=>a.hp-b.hp)[0];
        if (target) return {skill,target};
        continue;
      }
      if (skill==='坚城') {
        if (g.skillTargets(p,skill).length && fortressChoice(g,p)) return {skill,target:p};
        continue;
      }
      if (skill==='炸弹' || skill==='镜镜') continue;
      if (phaseSkills.includes(skill)) {
        if (!g.skillTargets(p,skill).length) continue;
        if (skill==='蓝波') {
          if (p.rumbleCount===2 && p.skills.includes('怪物')) continue; // Evaluate against the actual next play below.
          const cost=rumbleChoice(g,p,[...p.hand,...p.gear.filter(c=>!virtualCopy(c))]);
          if (!cost) continue;
        } else {
          const costs=[...p.hand,...p.gear].sort(byCost(g,p)).slice(0,skill==='重量' ? 2 : 1);
          if (costs.some(c=>c.name==='毒' || value(g,p,c)>=6)) continue;
          const others=g.neighbors(p);
          if (skill==='重量' && preferHealing(g,p,others) && !others.some(t=>t.hp<t.max)) continue;
        }
        return {skill,target:p};
      }
      if (skill==='书室') {
        // 已有足够的书或能存牌时，优先用文书对付空手敌人。
        const targets=g.skillTargets(p,skill).filter(t=>!t.faceDown && !t.skills.includes('佛陀') && threat(g,p,t)>0 &&
          (t.hand.length || (p.books.length<2 && !booksToPlace(g,p).length)));
        if (targets.length) {
          const target=targets.sort((a,b)=>threat(g,p,b)-threat(g,p,a))[0];
          return {skill,target};
        }
        continue;
      }
      if (skill==='时间') {
        if (timeChoice(g,p,g.timeCards(p))) return {skill,target:p};
        continue;
      }
      if (skill==='文书') {
        if (preferredWriting(g,p,g.writingCards(p)) || booksToPlace(g,p).length) return {skill,target:p};
        continue;
      }
      if (skill==='夺刀') {
        const targets=g.skillTargets(p,skill);
        if (!targets.length) continue;
        const stake=duelCard(g,p);
        if (stake.name==='毒' || point(stake)<(weapon(p) ? 10 : 7) || value(g,p,stake)>7) continue;
        const score=t=>loss(g,p,t,preferredWeapon(g,p,t))*(threat(g,p,t)<0 ? -1 : 1);
        const target=targets.filter(t=>score(t)>0).sort((a,b)=>score(b)-score(a))[0];
        if (target) return {skill,target};
        continue;
      }
      if (skill==='瞭望') {
        const target=lookoutTarget(g,p,g.skillTargets(p,skill).filter(t=>threat(g,p,t)>0));
        if (target) return {skill,target};
        continue;
      }
      if (skill==='猫笑') {
        if (!p.catLaugh && g.skillTargets(p,skill).length && catLaughPlan(g,p)) {
          deferredSkill={skill,target:p};
        }
        continue;
      }
      if (skill==='求药') {
        // Keep a high rank for an imminent rescue, otherwise try to use a new copy.
        if (g.skillTargets(p,skill).length) {
          const hold=!p.used.has('护主') && point(p.medicine[0])>=10 &&
            g.living.some(t=>t.hp<=2 && t!==p && threat(g,p,t)<0);
          if (!hold) {
            if (!hasAttack()) return {skill,target:p};
            deferredSkill={skill,target:p};
          }
        }
        continue;
      }
      if (skill==='狂死') {
        const targets=g.skillTargets(p,skill).filter(t=>threat(g,p,t)>0 && frenzyGift(g,p,t) &&
          (!g.slashBlocker(p,t,'攻',null,true) || has(p,'朱雀羽扇')) &&
          !t.skills.includes('援兄') && !t.skills.includes('毛皮'));
        const score=t=>threat(g,p,t)+(t.hp===1 ? 4 : 0)-t.hand.length*.3;
        const target=targets.sort((a,b)=>score(b)-score(a))[0];
        if (target) return {skill,target};
        continue;
      }
      if (skill === '爆笑') {
        if (!p.skills.includes('花童') && p.hp>=3 && g.skillTargets(p,skill).length) return {skill,target:p};
        continue;
      }
      if (skill === '赎女') {
        if (g.skillTargets(p,skill).length && shouldRansom(g,p)) {
          return {skill,target:p};
        }
        continue;
      }
      if (skill === '自陨') {
        const targets = g.skillTargets(p,skill);
        if (p.hp===1) {
          const ally = targets.find(t=>threat(g,p,t)<0 && t.hp<t.max);
          if (ally) return {skill,target:ally};
          continue;
        }
        const target = targets.filter(t=>threat(g,p,t)>0 && t.hp<=p.hp-1)
          .sort((a,b)=>threat(g,p,b)-threat(g,p,a))[0];
        if (target && threat(g,p,target)>=5 && !p.linked && !has(p,'藤甲') && !p.inspired) {
          if (!hasAttack()) return {skill,target};
          deferredSkill={skill,target};
        }
        continue;
      }
      // A permanent protection is safe for the AI only on a known ally.
      const target = g.skillTargets(p,skill).filter(t => skill === '藏孤'
        ? p.role === '忠' && t === g.lord : threat(g,p,t) < 0)
        .sort((a,b)=>a.hp-b.hp)[0];
      if (target) return {skill,target};
    }
    const enemies = t => g.canTarget(p,t) && threat(g,p,t) > 0;
    let best = null, high = 0;
    const enemy = g.living.filter(enemies).sort((a,b) => threat(g,p,b)-threat(g,p,a))[0];
    const available = playable(p);
    const goldWine=spareGoldWine(g,p);
    const endgame=spyEndgame(g,p);
    const holdAid=holdCaptainAid(g,p);
    const orderUses=p.skills.includes('花童') || p.skills.includes('花魁') || p.skills.includes('手术');
    const ordered={};
    const orochi=p.skills.includes('八岐');
    const guaranteedFail=orochi && p.hp*2>13;
    const rush=orochi && p.role==='反' && g.lord.hp<=2;
    // 赠予 bypasses 八岐. A public gift can reach the burst window without waiting for a hit.
    const safeGift=!orochi || g.quietPlay || p.hp-g.poisonCost(p)>=3;
    if (orochi && enemy && safeGift) {
      const poison=p.hand.find(c=>c.gift && g.handPoison(p,c));
      if (poison) return {card:poison,targets:[enemy],mode:'赠予'};
    }
    const rescue = g.ransomDue && available.find(c=>g.canSelfRescue(p,c));
    for (const card of available) {
      if (card === rescue || (orochi && g.yamataSpent.has(card))) continue;
      if (enemy && safeGift && g.handPoison(p,card) && has(p,'信鸽') && !g.sent) {
        return {card,targets:[enemy],mode:'信鸽'};
      }
      // 信鸽 transfers to hand. A teammate can use a spare upgrade even
      // when the card has no 赠 mark or 战象 prevents direct gifts.
      if (cards[card.name].slot && p.hand.includes(card) && has(p,'信鸽') && !g.sent &&
          equipGain(g,p,p,card)<=0) {
        for (const t of g.plan(p,card,'信鸽').targets) {
          if ((t===g.lord && holdAid) || threat(g,p,t)>=0 || gearPower(t,card)<=0) continue;
          const gain=equipGain(g,p,t,card);
          const score=2+gain*0.6;
          if (gain>0 && score>high) {
            best={card,targets:[t],mode:'信鸽'};
            high=score;
          }
        }
      }
      if (card.gift && cards[card.name].slot && p.hand.includes(card)) {
        for (const t of g.plan(p,card,'赠予').targets) {
          if (t===g.lord && holdAid) continue;
          const gain=giftGain(g,p,t,card);
          if (gain<=0) continue;
          const score=4+gain*0.7+Math.abs(threat(g,p,t))*0.05;
          if (score>high) {
            best={card,targets:[t],mode:'赠予'};
            high=score;
          }
        }
      }
      let mode = g.fanMode(p,card);
      if (mode && g.living.some(t=>t.linked && enemies(t) && burnsAlly(g,p,t,'炎攻'))) mode=null;
      const plan = g.plan(p,card,mode);
      if (plan.reason) continue;
      const name = g.playName(p,card,mode);
      const def = cards[name];
      // Recasting an isolated chain redraws itself, as can a short reshuffle.
      const canRecast=name==='连营' && !plan.min && !g.recastCards.has(card) && (g.pile.length || g.discard.length);
      if (exhaustsShadows(p,card)) {
        if (canRecast && high<1) { high=1; best={card,targets:[]}; }
        continue;
      }
      if (guaranteedFail) {
        // Cycle spare equipment, slashes and low priority tricks while failure is guaranteed.
        if ((def.slot || def.attack || ['易装','落雷','围城','断粮','分粮','火计','休整'].includes(name)) &&
          g.pile.length>1 && high<2 && !plan.victims && !plan.healing && plan.targets.length>=plan.min) {
          high=2;
          best={card,targets:plan.targets.slice(0,plan.min)};
        }
        if (canRecast && high<6) {
          best={card,targets:[]};
          high=6;
        }
        continue;
      }
      if (orochi) {
        // Dying self-rescue always passes. Healing first lowers every subsequent pass chance.
        if (name==='药') continue;
        const aidLord=p.role==='忠' && g.lord.hp<=2 && plan.targets.includes(g.lord);
        if (name==='解毒' && aidLord) return {card,targets:[g.lord]};
        if ((name==='休整' || name==='解毒') && (p.hp>1 || available.some(c=>g.canSelfRescue(p,c)))) continue;
        if (!rush && p.hp>=5 && p.hand.length<=p.hp+2 && (def.replyWith || name==='整军')) continue;
      }
      // 烹刑 resolves even before a healing card takes effect. Recast instead if possible.
      if (p.cooking.length && (name==='藤甲' || cookingRisk(g,p,card)>=p.hp)) {
        if (canRecast && high<6) {
          best={card,targets:[]};
          high=6;
        }
        continue;
      }
      if (endgame) {
        if (name==='休整' && (p.hp===p.max || (g.lord.hp<g.lord.max && p.hp>=g.lord.hp))) continue;
        if (name==='落雷' && (p.hp<=3 || g.living.length>2)) continue;
        if (def.replyWith && g.living.length>2 && g.lord.hp+g.lord.armor<=1 &&
            exposedMassTargets(g,p,name,g.fromHand(p,card,mode)).includes(g.lord)) continue;
      }
      const bonusTarget=orochi && (def.attack || name==='单挑' || name==='火计');
      if (name==='易装' && ![...p.hand,...p.gear].some(c=>c!==card && canSpareForBloom(g,p,c))) continue;
      const extra=t=>bonusTarget && lustBonus(p,t) && !g.visibleEffect(t,'白银狮子',p) ? 2 : 0;
      const priority=t=>threat(g,p,t)+(4-t.hp)*.45-t.hand.length*.1+extra(t);
      if (['拆营','夺粮','互市'].includes(name)) {
        const choice=removalTarget(g,p,plan.targets,name==='互市' ? 2 : 1);
        if (choice) {
          const score=(name==='夺粮' ? 6 : 4)+choice.score*0.6;
          if (score>high) {
            high=score;
            best={card,targets:[choice.target]};
          }
        }
        continue;
      }
      const element=def.attack || (name==='火计' ? '火' : name==='单挑' ? '普通' : null);
      const fire=element && g.damageElement(p,element,def.attack && name)==='火';
      const viable=t=>enemies(t) && !plan.blocked?.has(t) && !immuneToHit(g,p,t,element,def.attack && name) &&
        !(fire && burnsAlly(g,p,t,def.attack && name));
      const healing=['解毒','药','酒'].includes(name);
      const candidates=healing
        ? plan.targets.filter(t=>threat(g,p,t)<0 && !(plan.healing && t.skills.includes('僵尸'))).sort((a,b)=>a.hp-b.hp)
        : element
          ? attackOrder(g,p,plan.targets.filter(viable),name,plan.max,
              def.attack ? 1+g.wineBonus(p)+Number(!mode && g.nativeFire(p,card)) : 1,extra)
          : plan.targets.filter(viable).sort((a,b)=>priority(b)-priority(a));
      // 罗有另一张可攻击普通目标的杀时，先单独对 Room 用杀，给后手保留次数。
      if (def.attack && plan.max===1 && g.roomTarget(p,g.room) && candidates.includes(g.room)) {
        const followUp=available.some(c=>{
          if (c===card) return false;
          const nextMode=g.fanMode(p,c), next=g.playName(p,c,nextMode);
          return cards[next].attack && effectiveTargets(g.plan(p,c,nextMode)).some(t=>
            t!==g.room && enemies(t) && !immuneToHit(g,p,t,cards[next].attack,next));
        });
        const direct=candidates.find(t=>t!==g.room);
        if (followUp && (!direct || direct.hp>(1+g.wineBonus(p)))) candidates[0]=g.room;
        else if (direct && g.room.slaughterMarks) candidates[0]=direct;
      }
      // 僵尸不能自疗。按实际用途判断，保留给鼓舞队友的桃和牌堆耗尽后视为杀的桃。
      const noSelfHeal = plan.healing && p.skills.includes('僵尸');
      if (noSelfHeal && !candidates.length) continue;
      const aid = plan.healing && candidates.length && (noSelfHeal || candidates[0].hp < p.hp);
      const targets = !plan.victims && (plan.min || aid) ? candidates.slice(0,plan.max) : [];
      // A delay on a likely immediate kill is wasted. Prepare for the duel instead.
      if (endgame && g.living.length===3 && ['围城','断粮'].includes(name) &&
          targets.length===1 && targets[0].hp+targets[0].armor<=1 && targets[0].hand.length<=1 &&
          g.lord.hp+g.lord.armor>=3 && plan.targets.includes(g.lord) && hasAttack()) targets[0]=g.lord;
      if (plan.victims) {
        const weaponLoss=t=>loss(g,p,t,preferredWeapon(g,p,t));
        for (const holder of candidates.sort((a,b)=>weaponLoss(b)-weaponLoss(a))) {
          if (weaponLoss(holder)<=0) continue;
          const victim = plan.victims.get(holder).filter(enemies).sort((a,b)=>priority(b)-priority(a))[0];
          if (victim) {
            targets.push(holder,victim);
            break;
          }
        }
      }
      if (targets.length < plan.min) continue;
      let score = 0;
      if (def.slot) {
        const gain=equipGain(g,p,p,card);
        if (gain>0 && gearPower(p,card)>0) score=5+gain*0.7;
      } else if (def.attack) {
        const chainHit=g.damageElement(p,def.attack,name)!=='普通' && targets[0].linked;
        score = 4 + rainBonus(g,p,targets[0],name) + (name==='雷攻' && targets.length>1 && p.skills.includes('电气') ? 2 : 0) + (g.nativeFire(p,card) ? 3 : 0) + (chainHit || (def.attack!=='普通' && g.visibleEffect(targets[0],'藤甲',p)) ? 1 : 0);
      } else if (name === '酒' && plan.healing) {
        score = 9;
      } else if (name === '酒') {
        if (endgame && p.hp<=2 && !available.some(c=>c!==card && g.canSelfRescue(p,c)) && !hasAttack(true)) continue;
        if (!g.hasWine(p) && g.canTarget(p,p)) {
          if (p.skills.includes('电气')) score=carrotAttacks(g,p,available).length ? 8 : 0;
          else if (hasAttack()) score=6;
        }
      } else if (name === '连营') {
        const save=plan.targets.filter(t=>t.linked && shadowRisk(t) && threat(g,p,t)<=0);
        if (save.length && !plan.recastOnly) {
          targets.splice(0,targets.length,...save.slice(0,plan.max));
        } else if (!plan.min && !plan.recastOnly && p.skills.includes('电气')) {
          targets.push(...electricLinks(g,p,available,candidates));
        } else if (!plan.min && !plan.recastOnly && p.skills.includes('黑枪')) {
          // Keep one legal point of attack in the chain, even if the captain is out of range.
          const reachable=new Set(available.flatMap(c=>{
            const mode=g.fanMode(p,c), slash=g.playName(p,c,mode);
            const element=cards[slash].attack;
            return element && g.damageElement(p,element,slash)!=='普通' ? effectiveTargets(g.plan(p,c,mode)).filter(enemies) : [];
          }));
          const anchor=candidates.find(t=>reachable.has(t));
          if (p.skills.includes('黒槛') || anchor || [...reachable].some(t=>t.linked)) {
            if (anchor && !anchor.linked) targets.push(anchor);
            targets.push(...candidates.filter(t=>!t.linked && t!==anchor).slice(0,2-targets.length));
          }
        } else if (!plan.min && available.some(c => attack(c) && attack(c) !== '普通')) {
          targets.push(...candidates.filter(t => !t.linked).slice(0,2));
        }
        if (!targets.length && !canRecast) continue;
        score = save.length ? 10 : targets.length && p.skills.includes('电气') ? 8 : 6;
      } else if (name==='分粮' && !g.fruitTarget && p.skills.includes('夺果') &&
          p.skills.includes('火拳') && g.canAttackAgain(p) && plan.min===0) {
        // 提前创造夺果③的机会，普通杀触发龙爪时次数可能已经用完。
        score=6;
      } else if (name==='生命归还') {
        if (p.lifeReturn) continue;
        const offense=available.some(c=>c!==card && !g.blockedHand(p,c) &&
          (cards[g.playName(p,c)].attack && g.canAttackAgain(p) || ['单挑','箭雨','伏兵','夺粮','拆营'].includes(g.playName(p,c))));
        score=offense ? 12 : 2;
      } else if (name === '单挑') {
        const armed=available.some(c=>cards[g.playName(p,c)].attack);
        score = p.hp>1 || armed || !targets[0].hand.length ? 3 : 0;
        // Duel before spending the Slash that can answer it.
        if (endgame && armed && targets[0].hand.length) score=5;
      } else if (name === '休整') {
        if (p.hp < p.max || (threat(g,p,g.lord) < 0 && g.lord.hp < 3)) score = 2;
      } else if (def.replyWith) {
        if (p.rumble==='怪物' && !monsterMassWorthwhile(g,p)) continue;
        if (!exposedMassTargets(g,p,name,g.fromHand(p,card,mode)).some(enemies)) continue;
        if (p.skills.includes('仁义') || enemies(g.lord) || p === g.lord || g.lord.hp > 1) score=3;
      } else {
        score = { 整军: 10, 药: 9, 围城: 2, 断粮: 2,
          解毒: 9, 分粮: 2, 借势: 4, 火计: 5, 索贡: 6, 易装: 1, 落雷: 1 }[name] || 0;
      }
      if (element && score>0 && targets.length) {
        const focus=Math.max(...targets.map(t=>shadowPriority(g,p,t,name)));
        if (focus && name==='火计' && !p.hand.some(c=>c!==card)) continue;
        if (focus) score+=Math.min(focus,6)+(def.attack && fire ? 1 : 0);
      }
      if (p.skills.includes('庸医')) {
        // A dying rescue restores to two. Save the last Peach and avoid clearing
        // a damage bonus with medicine until the offensive play is over.
        if (!p.poisonMarks) {
          if (name==='药' && !targets.length &&
              available.filter(c=>c.name==='药').length<=Math.max(1,g.handLimit(p))) continue;
          if (name==='解毒' && targets[0]===p && p.hp>=3 && !p.hand.some(c=>c.name==='毒')) continue;
        }
        if ((name==='药' || name==='解毒') && p.poisonMarks && p.hp>p.poisonMarks+1) score=1;
        if (name==='酒' && p.hp<=p.poisonMarks+1 && !available.some(c=>c.name==='药' && g.canSelfRescue(p,c))) continue;
      }
      if (orochi) {
        if (def.replyWith && score>0) {
          const group=exposedMassTargets(g,p,name,g.fromHand(p,card,mode));
          if (p.role==='忠' && group.includes(g.lord) && g.lord.hp<=2) continue;
          score=8;
        }
        if (name==='酒' && p.hp<=2 && !available.some(c=>c!==card && g.canSelfRescue(p,c))) continue;
      }
      if (score && goldAvailable(p)) {
        const stored=p.gold.includes(card);
        // A stored wine cannot fund a stored Slash. Pair one hand play with
        // one gold play, then let the usual planner recheck the board.
        if (def.attack && !stored && goldWine && (ignoresSlashArmor(p) ||
            !g.visibleEffect(targets[0],'白银狮子',p))) score+=.5;
        if (stored) {
          if (name==='酒' && !plan.healing) continue; // Chosen only with a specific follow-up below.
          // Drawing in the play phase just creates more gold. Use a stockpile
          // for immediate impact rather than indefinitely reinvesting it.
          if (p.gold.length>=3 && ['整军','分粮'].includes(name)) score=1;
          if (name==='火计' && !p.hand.length) continue;
          if (def.attack && g.hasWine(p)) score+=2;
          if (def.attack || name==='药') score+=.1;
        }
      }
      // 同类牌先用不计次的，再用普通牌。杀与酒之间仍按原有价值比较。
      if (orderUses && score>0 && (def.attack || (name==='酒' && !plan.healing))) {
        const key=def.attack ? 'slash' : 'wine', previous=ordered[key];
        const hand=g.fromHand(p,card,mode);
        const order=Number(g.skipsUseCount(p,card,hand,targets));
        if (!previous || order>previous.order || (order===previous.order && score>previous.score))
          ordered[key]={order,score,action:mode ? {card,targets,mode} : {card,targets}};
      } else if (score > high) {
        best = mode ? { card, targets, mode } : { card, targets };
        high = score;
      }
    }
    for (const {score,action} of Object.values(ordered)) {
      if (score>high) { best=action; high=score; }
    }
    if (p.skills.includes('花童') && tokoLaugh(g,p,best)) return {skill:'爆笑',target:p};
    if (p.skills.includes('服毒')) {
      const dose=doctorDose(g,p,available,best);
      if (dose) return dose;
    }
    if (best && goldWine && !p.gold.includes(best.card) && cards[g.playName(p,best.card,best.mode)].attack &&
        (ignoresSlashArmor(p) || !g.visibleEffect(best.targets[0],'白银狮子',p))) return goldWine;
    if (best && g.wineSkill(p) && !g.wineAsPeach(p) && !p.drank && !g.hasWine(p) && g.canTarget(p,p) &&
        cards[g.playName(p,best.card,best.mode)].attack && (!best.mode || best.mode==='朱雀羽扇')) {
      const spare=p.hand.filter(c=>g.canBartend(p,c) && spareForWine(g,p,c,best));
      const card=cheap(g,p,spare);
      if (card) return {card,targets:[],mode:g.wineSkill(p)};
    }
    if (p.rumbleCount===2 && p.skills.includes('怪物') && g.skillTargets(p,'蓝波').length && shouldTransform(g,p,best)) {
      return {skill:'蓝波',target:p};
    }
    const pairSkill=p.skills.includes('铁拳') ? '铁拳' : p.skills.includes('垂击') && !p.hammerUsed ? '垂击' : null;
    if (!best && pairSkill && g.canAttackAgain(p)) {
      const pool=p.skills.includes('慈爱') ? dadanSpare(g,p).filter(c=>!g.blockedHand(p,c)) :
        p.hand.filter(c=>!g.blockedHand(p,c) && value(g,p,c)<6).sort(byCost(g,p));
      for (const card of pool) {
        if (pool.length<2) break;
        const target=g.plan(p,card,pairSkill).targets.filter(enemies)
          .filter(q=>g.spearPartners(p,card,q).some(c=>pool.includes(c)))
          .sort((a,b)=>threat(g,p,b)-threat(g,p,a) || a.hp-b.hp)[0];
        if (target) return {card,targets:[target],mode:pairSkill};
      }
    }
    if (!best && !guaranteedFail && has(p,'丈八蛇矛') && g.canAttackAgain(p)) {
      const mode='丈八蛇矛';
      const pool=g.pairCards(p,mode).filter(c=>value(g,p,c)<6).sort(byCost(g,p));
      for (const card of pool) {
        if (pool.length<2) break;
        const target=g.plan(p,card,mode).targets.find(t=>enemies(t) &&
          g.spearPartners(p,card,t,mode).some(c=>pool.includes(c)));
        if (target) return {card,targets:[target],mode};
      }
    }
    if (!best && p.skills.includes('镜镜')) {
      const move=mirrorMove(g,p);
      if (move) return move;
    }
    if (!best && deferredSkill) return deferredSkill;
    if (!best && p.skills.includes('魅惑')) {
      const candidates=g.skillTargets(p,'魅惑').filter(t=>threat(g,p,t)>0 && p.hand.length<=p.max+1);
      const deficit=p.max+1-p.hand.length; // The recipient can return the original gift.
      const priority=t=>threat(g,p,t)+(t.hp===1 ? 5 : 0)+(t.hand.length+t.gear.length<deficit ? 3 : 0);
      const target=candidates.sort((a,b)=>priority(b)-priority(a))[0];
      if (target && p.hand.some(c=>transferCost(g,p,target,c)<=(target.hp===1 ? 5 : 3))) return {skill:'魅惑',target};
    }
    if (!best) {
      const host=hosts.find(t=>takeInCards(g,p,t).length);
      if (host) return {skill:'收容',target:host};
    }
    if (!best && p.skills.includes('慈爱') && g.skillTargets(p,'慈爱').length &&
        kindnessPlan(g,p,g.kindnessRecipients(p)).size) return {skill:'慈爱',target:p};
    if (!best && has(p,'木牛流马') && !g.stored && p.hand.length && p.cargo.length<2*p.max) {
      const card = p.hand.find(c=>c.name === '毒') || p.hand.find(c=>cards[c.name].reply || c.name === '药');
      if (card || p.hand.length > p.hp) return {card:card || cheap(g,p,p.hand),targets:[],mode:'木牛流马'};
    }
    return best;
  }
  return { Game, virtualCopy, regularDraft, bot, forms, formTags, rumbleRanks, rumbleSkill, phaseSkills, validTargets, seatSelection, replyIsUse, equipmentSlots, slot, unlimitedWeapons, weaponRange, gearName, autumnBlade, generals, factions, skills, skillOptions, cards, cardName, cardRef, deck, allCards, roles, identities, baseRange, range, limit, red, attack, playable };
})();

if (typeof module !== 'undefined') module.exports = ZhuLu;
