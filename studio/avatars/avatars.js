// Static student badges. Hand-drawn paths in a 120 × 120 local frame.
// Every SVG is self-contained and contains no URL references or element IDs.
;(function (root) {
  'use strict'
  // Hair, irises, fringe, rear silhouette, expression, trim, then optional details.
  const designs = {
    10000: 'peony honey angled half smug cherry hook sidebraid ribbon', // 爱露
    10001: 'candy violet silk braid tired rose headphones', // 艾米
    10002: 'silver ruby angled long pleased wine officer sidebraid', // 晴奈
    10003: 'butter honey sweep low warm rose ahoge peroro', // 日富美
    10004: 'pearl violet part half tired plum demon goldpin', // 日奈
    10005: 'pink goldsea sweep long sleepy sky ahoge fang', // 星野
    10006: 'frost ruby left twin stern navy tan point highbow', // 伊织
    10007: 'berry cyan chop bob happy navy double paint pins', // 真纪
    10008: 'copper ruby wind short angry orange ahoge maid fang sidebraid', // 妮露
    10009: 'stone amber part low happy cherry spike ahoge', // 泉
    10010: 'ash ocean chop flip calm sky wolf crossclips scarf', // 白子
    10011: 'onyx jade angled pony warm jade cat myrtle', // 瞬
    10012: 'graphite violet high pony calm sky leaves shades', // 堇
    10013: 'charcoal ruby shag long grin cherry whisker darkwing', // 鹤城
    10014: 'charcoal honey angled pony sunny orange fox foxmask scarf', // 泉奈
    10015: 'midnight ocean centre half warm cyan whiteband ahoge', // 爱丽丝
    10016: 'butter jade straight bob shy clover catphone', // 绿
    10017: 'frost sky straight bunch stern cherry winter stache', // 切里诺
    10018: 'copper sky high half shy peach sidebraid', // 柚子
    10019: 'pearl lilac shag long calm lavender daisy wing', // 梓
    10020: 'petal rose soft twin angry plum darkwing beret', // 小春
    10021: 'pearl lilac angled twin warm azure daisy sea', // 梓（泳装）
    10022: 'pearl violet part roll sleepy cyan demon daisy sea duck', // 日奈（泳装）
    10023: 'frost ruby left pony angry coral tan point shades sea', // 伊织（泳装）
    10024: 'ash ocean chop tail calm teal wolf crossclips goggles', // 白子（骑行）
    10025: 'charcoal jade sweep twin sunny coral cat daisy', // 瞬（小）
    10026: 'copper ruby wind short smug ruby bunny fang sidebraid', // 妮露（邦妮）
    10027: 'onyx honey straight pony calm azure brown bunny earrings', // 花凛（邦妮）
    10028: 'butter sky left long sunny cyan bunny fang', // 明日奈（邦妮）
    10029: 'blush cherry offset pony kitten navy ahoge', // 夏
    10030: 'peony ruby soft braid pleased coral towel point glasses', // 千夏（温泉）
    10031: 'peony honey smooth roll pleased wine hook camellia pearls', // 爱露（新年）
    10032: 'frost violet offset roll happy rose camellia wink', // 睦月（新年）
    10033: 'cocoa honey straight braid smug cherry fox foxmask accentlock', // 若藻
    10034: 'candy sky high roll warm cherry sidebraid jewel', // 三森
    10035: 'charcoal smoke shag low weary cream wideband inkbook', // 忧
    10036: 'graphite ruby angled cloud shy cream veil', // 日向
    10037: 'wheat honey soft bob stern cobalt blackband earrings', // 真里奈
    10038: 'frost lilac angled half calm cobalt bunny mic', // 宫子
    10039: 'midnight rose bang long shy sky ahoge bunny', // 美游
    10040: 'onyx violet left long shy lavender rabbit accentlock scarf', // 月咏
    10041: 'charcoal sepia shag bob weary slate patch earrings', // 美咲
    10042: 'lavender ruby part plaits warm violet respirator', // 亚津子
    10043: 'cocoa honey smooth pony pleased coral fox daisy sea', // 若藻（泳装）
    10044: 'platinum jade silk cloud sunny mint straw sea', // 野宫（泳装）
    10045: 'pink goldsea sweep low sleepy ocean ahoge shades', // 星野（泳装）
    10046: 'charcoal honey angled tail happy gold fox cap bow sea', // 泉奈（泳装）
    10047: 'powder rose silk pony sleepy azure flower sea', // 千世（泳装）
    10048: 'midnight sky bang long stern black cap respirator', // 纱织
    10049: 'charcoal rose straight bob kitten peony cat dip clip', // 和纱
    10050: 'silver ruby silk low angry cherry cat streak sport', // 心奈
    10051: 'orchid violet sweep pony stern cherry sport ribbon', // 歌原（应援团）
    10052: 'frost violet silk long pleased cobalt whiteband', // 诺亚
    10053: 'iris violet offset twin angry azure sport highbow', // 优香（体操服）
    10054: 'apricot cyan part braid smile sky cat sport', // 玛丽（体操服）
    10055: 'denim lilac straight bob pleased ocean bear winter', // 时雨
    10056: 'candy rose offset half smile cherry santa', // 芹娜（圣诞）
    10057: 'silver ruby angled roll pleased cherry camellia', // 晴奈（新年）
    10058: 'skyblue jade high plaits stern cobalt elf bonnet streak', // 美祢
    10059: 'sakura honey sweep cloud sunny indigo orbit bunR sakura star', // 未花
    10060: 'vermilion sky wind pony happy orange point spike ahoge goggles fang', // 惠
    10061: 'mist violet straight long warm navy bonnet earrings', // 樱子
    10062: 'platinum sky centre roll calm cyan maid accentlock mic', // 时
    10063: 'candy rose part twin happy rose fang sparkle', // 小雪
    10064: 'mist ruby silk half pleased rose blacklock spike camellia', // 佳代子（新年）
    10065: 'flax honey left long warm cherry fox whiteband mini', // 果穗
    10066: 'midnight ocean centre tail warm cobalt maid ahoge', // 爱丽丝（女仆）
    10067: 'platinum sky centre half calm cyan bunny accentlock', // 时（邦妮）
    10068: 'arctic sky wind long sunny lavender accentlock star gem', // 玲纱
    10069: 'chestnut violet part long sunny orange fox ahoge myrtle', // 瑠海
    10070: 'spruce rose left tail stern cherry shades', // 南
    10071: 'frost lilac angled pony shy turquoise headphones sea', // 宫子（泳装）
    10072: 'dusk sky soft bob angry ocean cap sea', // 咲（泳装）
    10073: 'charcoal smoke shag pony weary cherry glasses sea', // 忧（泳装）
    10074: 'petal jade silk cloud warm mint sidebraid flower sea', // 花子（泳装）
    10075: 'turquoise sky shag short happy rose glasses clip quiff', // 芽瑠
    10076: 'flax ruby wind low happy coral glasses ahoge sport', // 琴里（应援团）
    10077: 'midnight slate silk long smile coral pin choker', // 一花
    10078: 'onyx honey part curl kitten gold spike ahoge fang', // 霞
    10079: 'chestnut sepia offset bob angry pink jewel', // 御坂美琴
    10080: 'butter honey smooth long pleased cream sparkle mini', // 食蜂操祈
    10081: 'orchid violet straight long smug rose jewel fang', // 紫
    10082: 'vermilion ruby angled pony smug cherry single quiff', // 莲华
    10083: 'onyx smoke straight bob stern teal cat gem', // 桔梗
    10084: 'butter violet straight pony tired rose glasses earmuffs scarf', // 小玉（露营）
    10085: 'stone jade high pony tired orange cap scarf', // 晴（露营）
    10086: 'pearl lilac part roll calm plum demon dressrose drops', // 日奈（礼服）
    10087: 'powder sky offset curl stern cobalt blackband drops jewel', // 亚子（礼服）
    10088: 'mist ruby wind tail tired rose blacklock spike drops', // 佳代子（礼服）
    10089: 'peony honey angled roll smug plum hook drops dressrose freckle', // 爱露（礼服）
    10090: 'pistachio sepia part twin happy orange dog sparkle', // 海香
    10091: 'charcoal rose angled bob kitten mint cat music dip mic', // 和纱（乐队）
    10092: 'flax sepia sweep low angry rose highbow music', // 好美（乐队）
    10093: 'candy rose offset cloud happy coral double whiteband earrings fang', // 绮罗罗
    10094: 'butter rose straight bunch happy rose catphone maid', // 桃（女仆）
    10095: 'butter jade straight tail shy clover catphone maid', // 绿（女仆）
    10096: 'wheat sky left pony smug azure dog shades sea', // 康娜（泳装）
    10097: 'wheat honey angled low pleased jade glasses sea', // 萌绘（泳装）
    10098: 'pink goldsea sweep pony calm azure ahoge mic shield', // 星野（武装·盾）
    10099: 'pink goldsea wind pony stern coral ahoge mic scope', // 星野（武装·炮）
    10100: 'ice cyan shag tail tired black wolf terror crossclips mask', // 白子＊恐怖
    10101: 'midnight sky straight pony calm sky daisy headphones sea', // 纱织（泳装）
    10102: 'fern slate left tail shy coral shades daisy sea', // 日和（泳装）
    10103: 'wheat honey soft bob pleased cherry camellia slit drops', // 真里奈（旗袍）
    10104: 'magenta ruby wind roll stern cherry ahoge earrings', // 丽情
    10105: 'apricot cyan part low smile azure cat idol mic', // 玛丽（偶像）
    10106: 'mist violet straight half happy lavender idol mic tiara', // 樱子（偶像）
    10107: 'graphite ruby straight long pleased plum spike officer slit point', // 千明
    10108: 'iris violet silk low tired mauve highbow', // 优香（睡衣）
    10109: 'frost violet smooth pony pleased lavender mini', // 诺亚（睡衣）
    10110: 'butter honey high curl sleepy mint wreath', // 圣娅
    10111: 'copper ruby wind short angry teal ahoge sidebraid fang ribbon', // 妮露（制服）
    10112: 'butter sky left long happy cobalt mini ribbon', // 明日奈（制服）
    10113: 'frost honey soft bob calm apricot straw', // 濑名（便服）
    10114: 'petal sky centre roll shy pink point spike wrap', // 朱莉（打工）
    10115: 'copper rose wind flip smug sky cap shades fang', // 莱依
    10116: 'midnight sky silk half warm cherry sidebraid jewel drops', // 纱织（礼服）
    10117: 'aqua honey soft bob sleepy black train point earrings fang', // 光
    10118: 'aqua honey wind twin smug cherry train point earrings fang', // 望
    10119: 'mist slate silk long weary sky sidebraid patch', // 名草
    10120: 'blush ruby offset roll kitten coral ahoge music', // 夏（乐队）
    10121: 'orchid violet straight pony warm rose shades sea', // 紫（泳装）
    10122: 'sakura honey sweep cloud sunny mint orbit flower sea', // 未花（泳装）
    10123: 'butter honey left pony pleased sky straw shades sea', // 圣娅（泳装）
    10124: 'onyx ruby centre pony warm plum darkwing sea', // 莲见（泳装）
    10125: 'frost honey part tail surprise ruby witch sidebraid', // 艾利
    10126: 'stone honey left bunch weary teal bow', // 庚
    10127: 'biscuit honey sweep cloud shy rose sidebraid bow', // 美代
    10128: 'fern jade wind wisp pleased cyan ahoge earrings', // 冬
    10129: 'frost ruby offset half smug rose wing magical', // 铃美（魔法）
    10130: 'graphite violet shag short stern violet streak sidebraid slit', // 昴
    10131: 'autumn honey part curl pleased cherry blackband bow', // 贵音
    10132: 'onyx violet left cloud shy lilac rabbit jewel bow', // 月咏（礼服）
    10133: 'onyx ruby smooth pony stern ruby redclip armour shadeeye', // 莉音（临战）
    10134: 'midnight ocean centre longtwin angry cyan ahoge armour', // 爱丽丝（临战）
    10135: 'frost ruby centre long stern ruby blackband', // 凯伊
    10136: 'candy violet silk long calm coral armour choker', // 艾米（临战）
    10137: 'stone slate wind short angry rose streak ribbon', // 木乃香
    10138: 'chestnut violet offset twin smug gold accentlock clip', // 丽奈
    10139: 'petal sky soft half warm black fox headphones', // 妮可
    10140: 'flax jade wind twin angry clover fox headphones', // 胡桃
    10141: 'orchid violet part tail shy rose flower bow', // 遥香（礼服）
    10142: 'mist slate angled pony sleepy ocean sidebraid sea', // 名草（泳装）
    10143: 'onyx jade angled low warm teal cat sea', // 瞬（泳装）
    10144: 'charcoal jade silk pony smile peach cat sea', // 雪玲（泳装）
    10145: 'onyx slate part braid sleepy turquoise cat shades sea', // 妃咲（泳装）
    10146: 'silver sky left pony smug cherry ox earrings sea', // 真琴（泳装）
    10147: 'candy rose sweep pony pleased plum hook drops sea', // 皋月（泳装）
    10148: 'autumn slate shag cloud weary coral straw sea', // 伊吕波（泳装）
    10149: 'candy rose high roll warm rose ahoge sailor', // 心
    10150: 'stone smoke straight bob stern cobalt glasses headphones', // 琴音
    10151: 'silver sky silk flip calm navy winter', // 安娜
    10152: 'midnight sky straight long shy lavender moon', // 䌷
    10153: 'butter honey sweep long happy orange headphones peroro', // 日富美（赛车）
    10154: 'flax ruby centre long smug honey sparkle tiara', // 真奈美
    10155: 'flax sky offset plaits angry lilac glasses magical', // 志美子（魔法）
    10156: 'wheat amber soft bob happy mint bear flower', // 育美
    13000: 'biscuit slate part curl warm teal maid glasses', // 茜
    13001: 'powder rose soft plaits sleepy cherry jewel', // 千世
    13002: 'butter sky part curl happy navy hook ahoge sidebraid', // 明里
    13003: 'onyx ruby centre long warm cherry darkwing choker', // 莲见
    13004: 'platinum jade silk cloud sunny jade haloBraid', // 野宫
    13005: 'mist ruby angled pony tired cherry blacklock spike earrings', // 佳代子
    13006: 'frost violet offset pony happy cherry heart', // 睦月
    13007: 'vermilion rose smooth twin angry orange redhorn point ribbonpin', // 纯子
    13008: 'midnight ruby sweep twin angry cherry cat mic', // 芹香
    13009: 'charcoal smoke angled short sleepy cherry bear bonnet', // 椿
    13010: 'iris violet offset twin stern navy highbow whiteband', // 优香
    13011: 'butter rose straight bob happy rose catphone', // 桃
    13012: 'ice sky chop plaits surprise navy officer', // 桐乃
    13013: 'fern jade angled bob shy cherry scarf', // 红叶
    13014: 'vermilion ruby angled braid pleased rose single highbow sea', // 莲华（泳装）
    16000: 'orchid violet part bob shy plum bonnet clip', // 春香
    16001: 'butter sky left long sunny teal maid', // 明日奈
    16002: 'flax ruby wind bob happy sky glasses ahoge sidebraid', // 琴里
    16003: 'frost ruby offset half calm sky wing moon accentlock', // 铃美
    16004: 'flax sky high pony smug cobalt accentlock fang', // 菲娜
    16005: 'charcoal ruby shag pony shy rose whisker daisy sea', // 鹤城（泳装）
    16006: 'stone amber part low happy gold spike straw sea', // 泉（泳装）
    16007: 'petal rose smooth plaits smile cherry winter', // 巴
    16008: 'denim ruby sweep twin tired sky streak ahoge officer', // 吹雪
    16009: 'stone honey silk twin smug navy cat dip scarf', // 满
    16010: 'graphite slate angled pony shy coral dog sport', // 响（应援团）
    16011: 'onyx ruby centre roll tired cherry sport', // 莲见（体操服）
    16012: 'vermilion rose sweep bunch angry cherry redhorn point bow', // 纯子（新年）
    16013: 'petal rose soft low angry sky darkwing sea', // 小春（泳装）
    16014: 'butter honey offset pony happy cherry hornlets highbow point', // 伊吹
    16015: 'onyx jade angled pony sunny mint bow music mic wink', // 爱理（乐队）
    16016: 'skyblue jade high plaits sunny cobalt elf idol mic', // 美祢（偶像）
    16017: 'butter ruby soft low tired navy beret', // 青叶
    16018: 'autumn ruby straight long grin cherry helmet', // 兰舞
    16019: 'platinum sky centre tail calm cyan armour accentlock', // 时（临战）
    16020: 'ash jade sweep jelly sleepy navy fox sidebraid headphones ahoge', // 音葵
    20000: 'graphite slate soft low shy orange dog goggles', // 响
    20001: 'onyx honey straight long calm teal brown maid slit', // 花凛
    20002: 'silver ruby high twin smug honey mouse ahoge goggles', // 纱绫
    20003: 'midnight violet bang bob shy navy highbow', // 真白
    20004: 'midnight violet bang bob warm coral highbow sea', // 真白（泳装）
    20005: 'butter honey sweep long smile sky shades peroro sea', // 日富美（泳装）
    20006: 'silver ruby high bunch happy cherry mouse ahoge fang', // 纱绫（便服）
    20007: 'turquoise teal angled longtwin happy magenta headphones mic', // 初音未来
    20008: 'powder sky offset jelly stern navy blackband bluepin choker', // 亚子
    20009: 'frost sky straight bunch smug coral towel stache', // 切里诺（温泉）
    20010: 'candy ruby angled roll surprise orange towel sparkle', // 和香（温泉）
    20011: 'midnight ruby sweep pony angry cherry cat camellia', // 芹香（新年）
    20012: 'frost honey soft bob calm cherry hornlets pin', // 濑名
    20013: 'graphite teal angled short stern cobalt glasses streak pin', // 千寻
    20014: 'dusk sky soft bob angry slate tactical', // 咲
    20015: 'chestnut honey high roll happy cherry bear bonnet fang', // 枫
    20016: 'autumn slate shag cloud weary navy officer', // 伊吕波
    20017: 'fern slate left tail shy black officer clip', // 日和
    20018: 'wheat honey angled low pleased cobalt glasses bunny', // 萌绘
    20019: 'biscuit slate part curl warm sky glasses bunny', // 茜（邦妮）
    20020: 'frost violet silk cloud pleased azure elf whiteband lily', // 日鞠
    20021: 'lavender sky angled low happy cherry santa fang', // 花江（圣诞）
    20022: 'midnight rose straight roll tired coral redhorn camellia', // 风香（新年）
    20023: 'wheat sky left long stern cobalt dog', // 康娜
    20024: 'silver honey soft long warm navy haloBraid daisy', // 渚
    20025: 'orchid violet part roll shy cherry camellia highbow', // 春香（新年）
    20026: 'denim slate wind long angry amber hardhat scarf', // 实梨
    20027: 'ash ocean chop tail calm cyan wolf crossclips sea', // 白子（泳装）
    20028: 'graphite ruby sweep long warm sky straw sea', // 日向（泳装）
    20029: 'candy sky high braid pleased teal flower sea', // 三森（泳装）
    20030: 'silver ruby angled braid smug rose sport shades', // 晴奈（体操服）
    20031: 'denim lilac straight low pleased cream bear towel', // 时雨（温泉）
    20032: 'candy violet silk pony tired sky scarf sea', // 艾米（泳装）
    20033: 'silver sky left cloud smug cherry ox officer', // 真琴
    20034: 'butter sky part low happy ruby hook daisy', // 明里（新年）
    20035: 'charcoal smoke angled short sleepy navy bear officer', // 椿（导游）
    20036: 'midnight ruby sweep tail shy coral cat straw sea', // 芹香（泳装）
    20037: 'denim ruby sweep bob sleepy sky streak double sea', // 吹雪（泳装）
    20038: 'petal rose smooth bob pleased cherry double camellia', // 巴（旗袍）
    20039: 'onyx slate part plaits sleepy azure double butterfly', // 妃咲
    20040: 'candy rose offset curl pleased navy hook', // 皋月
    20041: 'onyx ruby smooth long stern ruby redclip', // 莉音
    20042: 'berry cyan chop plaits happy cream beanie', // 真纪（露营）
    20043: 'stone amber part roll pleased cherry spike camellia', // 泉（新年）
    20044: 'graphite violet high low warm cherry cap', // 堇（打工）
    20045: 'flax sky high pony smug cherry bonnet accentlock', // 菲娜（导游）
    20046: 'charcoal honey angled bob smile cherry hook ribbon', // 尼娅
    20047: 'onyx smoke angled tail sleepy sky cat gem sea', // 桔梗（泳装）
    20048: 'silver honey soft pony pleased mint shades drops sea', // 渚（泳装）
    20049: 'charcoal sepia wind bob tired sky patch sea', // 美咲（泳装）
    20050: 'jade jade wind short kitten cherry ahoge', // 律
    20051: 'arctic sky wind long happy rose magical accentlock', // 玲纱（魔法）
    20052: 'clover jade straight low shy ruby dog beret', // 八云
    20053: 'stone honey silk long pleased violet cat beret', // 满（礼服）
    20054: 'frost violet silk low pleased cyan elf armour', // 日鞠（临战）
    20055: 'copper sky high pony shy orange armour', // 柚子（临战）
    20056: 'candy rose part bob sleepy pink double sparkle', // 小雪（睡衣）
    20057: 'biscuit slate part braid warm navy glasses ribbon', // 茜（制服）
    20058: 'frost sky wind short smile cherry hornlets pin', // 绘里香
    20059: 'frost violet offset curl pleased violet earrings mini', // 睦月（礼服）
    20060: 'butter honey soft plaits happy cherry hornlets point sea', // 伊吹（泳装）
    20061: 'onyx honey part pony kitten gold spike ahoge sea', // 霞（泳装）
    20062: 'platinum violet shag cloud tired candy winter scarf', // 艾莉娜
    20063: 'pearl lilac shag pony calm sky goggles wing', // 梓（赛车）
    20064: 'mist slate angled long pleased lavender highbow', // 乌拉拉
    20065: 'butter sky part long angry jade wing leaves', // 真美
    23000: 'onyx jade silk long smile mint bow', // 爱理
    23001: 'midnight ruby straight twin tired cherry redhorn wrap', // 风香
    23002: 'lavender sky angled twin happy rose nurse fang', // 花江
    23003: 'stone jade high pony tired cyan headphones', // 晴
    23004: 'orchid violet smooth long stern violet cap', // 歌原
    23005: 'onyx honey straight bob warm cherry elf glasses mic', // 绫音
    23006: 'mocha violet sweep twin pleased cherry whiteband mini', // 静子
    23007: 'petal jade sweep long warm lavender sidebraid ribbon', // 花子
    23008: 'apricot cyan part long smile navy cat veil', // 玛丽
    26000: 'peony ruby soft low pleased cherry glasses point highbow', // 千夏
    26001: 'butter violet straight long tired cobalt glasses headphones', // 小玉
    26002: 'petal sky centre long shy white point spike wrap', // 朱莉
    26003: 'candy rose offset roll warm pink nurse', // 芹娜
    26004: 'flax sky offset twin angry cherry glasses wing bow', // 志美子
    26005: 'flax sepia sweep twin angry cherry highbow', // 好美
    26006: 'candy ruby angled tail sunny navy winter sparkle', // 和香
    26007: 'onyx honey straight tail smile sky elf glasses cap sea', // 绫音（泳装）
    26008: 'mocha violet sweep twin happy mint whiteband cat sea', // 静子（泳装）
    26009: 'copper sky high pony shy teal maid', // 柚子（女仆）
    26010: 'midnight rose bang plaits shy cream straw sea', // 美游（泳装）
    26011: 'onyx ocean sweep long happy coral daisy', // 佐天泪子
    26012: 'ice sky chop braid shy azure goggles sea', // 桐乃（泳装）
    26013: 'lavender ruby part tail smile cream straw sea', // 亚津子（泳装）
    26014: 'onyx honey straight tail warm navy brown ribbon', // 花凛（制服）
    26015: 'midnight slate silk tail smile sky shades sea', // 一花（泳装）
    26016: 'graphite ruby straight roll pleased cobalt spike point sea', // 千秋（泳装）
    26017: 'stone honey angled bob happy cherry winter ribbon', // 拉娜
  }
  const colors = {
    peach: '#ee9796',
    copper: '#e88653',
    apricot: '#fcb77b',
    amber: '#d89038',
    flax: '#f5d171',
    butter: '#ffe2ae',
    wheat: '#e9c187',
    platinum: '#fbeacc',
    mocha: '#987369',
    cocoa: '#694f5b',
    chestnut: '#b67b63',
    russet: '#b45043',
    autumn: '#c45b6c',
    vermilion: '#e86448',
    blush: '#f7c1be',
    candy: '#fd96b7',
    magenta: '#d17096',
    cherry: '#b83d5e',
    mauve: '#cb94bd',
    wine: '#884254',
    lavender: '#c8b7e9',
    orchid: '#927abd',
    dusk: '#70649b',
    iris: '#7376bd',
    cobalt: '#3967af',
    denim: '#6579a4',
    skyblue: '#76c0f3',
    arctic: '#b7d9ef',
    ice: '#d8e7f3',
    mist: '#dedbe4',
    silver: '#c6c2d7',
    stone: '#a5a6ba',
    lead: '#838499',
    graphite: '#484960',
    spruce: '#3b7c72',
    aqua: '#86e3d8',
    clover: '#8fc978',
    lagoon: '#38bca5',
    pistachio: '#d2dcb6',
    turquoise: '#48c4c9',
    plumrose: '#8c5674',
    peony: '#ea9ca3',
    russetred: '#a34549',
    sepia: '#986450',
    fern: '#63a17c',
    charcoal: '#524d61',
    onyx: '#373646',
    midnight: '#373a60',
    navy: '#354973',
    smoke: '#777489',
    sakura: '#ffbed2',
    petal: '#f8b0cb',
    pink: '#f69cc0',
    rose: '#da5071',
    berry: '#f05b69',
    powder: '#a4d6fb',
    sky: '#569ddb',
    cyan: '#23bfd4',
    teal: '#46acb6',
    ocean: '#438ece',
    frost: '#f3f5ff',
    pearl: '#ebe5fe',
    ash: '#becbda',
    slate: '#859aaa',
    biscuit: '#d7b187',
    cream: '#f9ead2',
    honey: '#efa738',
    gold: '#f8be50',
    violet: '#916ada',
    lilac: '#b680ea',
    plum: '#5c437b',
    indigo: '#50538a',
    azure: '#519de5',
    ruby: '#c04560',
    jade: '#45b893',
    coral: '#f36669',
    mint: '#6bdabe',
    white: '#fffcf8',
    black: '#302d46',
    orange: '#ee9262',
  }
  const mix = (a, b, k) => {
    const channel = (i) => parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k
    return '#' + [1, 3, 5].map((i) => Math.round(channel(i)).toString(16).padStart(2, '0')).join('')
  }
  const white = '#fffdfa',
    navy = '#312b44'
  const paint = (fill, line, w) =>
    ' fill="' + fill + '"' + (line ? ' stroke="' + line + '" stroke-width="' + w + '"' : '')
  const p = (d, fill = 'none', line = '', w = 2) => '<path d="' + d + '"' + paint(fill, line, w) + '/>'
  const oval = (x, y, a, b, fill, line = '', w = 2) =>
    '<ellipse cx="' + x + '" cy="' + y + '" rx="' + a + '" ry="' + b + '"' + paint(fill, line, w) + '/>'
  const dot = (x, y, r, f, l = '', w = 2) => oval(x, y, r, r, f, l, w)
  const g = (t, shape) => '<g transform="' + t + '">' + shape + '</g>'
  const mirror = (shape) => g('translate(120 0) scale(-1 1)', shape)
  const both = (shape) => shape + mirror(shape)
  const at = (x, y, k, shape, angle = 0) =>
    g('translate(' + x + ' ' + y + ') rotate(' + angle + ') scale(' + k + ')', shape)
  const shine = (x, y, r, f = white, line = '', w = 1.4) =>
    at(x, y, r / 10, p('M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10Z', f, line, w))
  const flower = (x, y, r, petal, heart, angle = 0) => {
    const edge = mix(petal, navy, 0.45)
    const petals = Array.from({ length: 5 }, (_, i) =>
      g('rotate(' + 72 * i + ')', oval(0, -6, 4.5, 5.6, petal, edge, 1.1)),
    ).join('')
    return at(x, y, r / 12, petals + dot(0, 0, 3.7, heart, edge, 1.2), angle)
  }
  const bangs = {
    // From the right temple back to the left. A few distinct silhouettes read
    // more clearly than fine individual strands at 32 pixels.
    angled: 'Q97 56 96 47L90 59Q78 52 77 40Q77 55 61 60L66 48Q54 62 40 63L44 59Q32 64 24 61L31 50Q23 56 18 69',
    bang: 'Q95 56 92 44L92 60L82 60L81 57L78 60L63 60L61 66L58 60L42 60L40 57L38 60L26 60L29 46Q22 60 18 69',
    high: 'Q95 58 94 40Q92 52 96 60Q76 50 70 37L72 46Q64 42 58 30Q53 44 44 49L46 40Q41 54 24 61L28 46Q20 58 18 69',
    centre:
      'Q97 56 94 48L93 61L84 56L81 46Q80 57 72 61L69 49L62 69L58 54L46 60L47 48Q42 57 31 62L33 49L26 56L18 69',
    soft: 'Q96 63 94 47L87 54Q78 57 72 49Q69 55 64 57L62 53Q55 61 44 60L46 54Q36 61 29 56Q22 60 18 69',
    wind: 'Q97 61 94 47L86 58L84 49Q78 58 66 60L73 51Q60 61 56 62L58 55Q52 62 43 64L45 58Q35 63 24 61L31 48Q24 55 18 69',
    left: 'Q93 60 90 43Q86 55 81 57L80 49Q78 61 67 61L73 51Q61 58 58 70Q56 82 33 89L39 79Q23 91 20 87Q29 68 18 69',
    shag: 'Q94 61 87 47L88 62Q78 57 76 48Q76 59 71 63L67 51Q65 63 55 68L57 55Q52 63 44 65L45 53Q40 60 32 62L33 49Q26 58 18 69',
    sweep: 'Q92 58 87 45L87 56Q78 53 74 45Q71 58 57 63L61 55Q47 65 36 62L42 56Q31 61 25 57L28 49Q21 60 18 69',
    part: 'Q94 60 91 49Q91 60 94 65Q80 60 75 49L77 59Q64 54 60 38Q58 56 47 62L48 51Q41 61 28 65L31 54Q22 60 18 69',
    chop: 'Q93 57 91 47L90 60L81 55L79 48L76 57L67 55L64 47L62 57L50 59L53 50L45 59L35 57L33 49L30 57L26 56Q22 62 18 69',
    offset:
      'Q94 60 90 49Q90 61 94 69Q77 65 71 48L71 57Q65 53 61 44Q55 65 35 69L42 59Q31 64 25 61L28 53Q22 59 18 69',
    silk: 'Q93 57 90 44Q90 57 96 62Q82 60 79 49L80 57Q69 55 65 45Q63 56 54 64L54 52Q46 61 33 63L39 54Q28 59 25 55Q21 61 18 69',
    smooth: 'Q96 62 92 43L92 57Q85 53 82 48L83 55Q67 50 62 38Q62 54 47 61L50 52Q39 60 27 60L30 48Q23 56 18 69',
    straight:
      'Q95 58 92 48L92 60L81 58L78 50L77 59L64 59L62 49L61 59L44 59L45 54L41 59L28 61L29 49Q23 56 18 69',
  }
  const backs = {
    short: 'M17 60L10 78L18 75L14 91L24 88L30 96L56 91L87 97L86 91L101 97L100 88L109 86L102 76L107 75L103 60Z',
    wisp: 'M17 58Q17 73 10 84L18 82L8 101L21 99L17 108L35 104L36 113L58 108L80 113L82 104L93 111L94 101L110 104L103 94L111 91L103 77L109 74L103 58Z',
    flip: 'M17 57Q16 86 6 92Q14 98 24 92L19 103L36 98L60 101L89 99L102 104L98 94Q108 100 114 93Q105 85 103 57Z',
    cloud:
      'M17 62Q14 79 7 83Q9 87 15 88Q10 98 15 107Q21 102 25 103Q20 112 32 114Q32 109 39 107Q54 115 67 110Q84 119 94 108L92 103Q101 105 105 110Q111 95 105 89L113 84Q104 79 103 62Z',
    curl: 'M17 61Q9 72 14 82Q21 92 9 95Q12 102 21 101Q12 115 32 112Q29 106 44 108L73 111Q83 108 86 114Q101 115 97 103Q109 103 110 96Q99 95 104 84Q111 75 103 61Z',
    long: 'M17 59Q16 99 10 109L26 106L26 112Q46 108 59 111L90 111L89 105L107 110Q102 91 103 59Z',
    bob: 'M17 57Q9 91 22 96L20 101L34 99Q58 109 86 99L100 102L98 96Q111 89 103 57Z',
    jelly:
      'M17 60Q13 79 10 86L20 85L13 110Q20 112 30 108L27 114Q50 108 78 111L91 102L92 110L99 102L97 86L109 87Q103 75 103 60Z',
  }
  const cache = new Map()
  function svg(id) {
    const key = typeof id === 'number' || typeof id === 'string' ? Number(id) : 0
    const spec = designs[key] || 'ash slate sweep bob warm slate'
    if (!cache.has(spec)) cache.set(spec, draw(spec))
    return cache.get(spec)
  }
  function draw(spec) {
    const [hair, iris, front, rear, mood, trim, ...flags] = spec.split(' ')
    const has = (key) => flags.includes(key)
    const h = colors[hair],
      a = colors[trim],
      outline = mix(h, navy, 0.82),
      shade = mix(h, navy, 0.23)
    const glint = mix(h, white, 0.46),
      edge = mix(h, navy, 0.47),
      deep = mix(h, navy, 0.36)
    const skin = has('tan') ? '#c98d71' : has('brown') ? '#aa715f' : '#ffeadc'
    const peach = mix(skin, '#db656a', 0.44),
      skinLine = mix(skin, '#793f50', 0.75)
    const trimInk = mix(a, navy, 0.45)
    const stroke = (d, l = outline, w = 2.5) => p(d, 'none', l, w)
    const hairline = (d, fill = h, w = 2.6) => p(d, fill, outline, w)
    const accent = mix(a, navy, 0.38)
    // The tilted halo mark deliberately shares a single design language.
    const haloColor = has('orbit') ? '#ee8bb3' : mix(a, '#6e94d6', 0.3)
    let halo = g(
      'rotate(-6 60 13)',
      oval(60, 13, 26, 6, 'none', mix(haloColor, white, 0.5), 4.6) +
        oval(60, 13, 26, 6, 'none', haloColor, 2.3),
    )
    if (has('orbit'))
      halo +=
        g('rotate(10 60 12)', oval(60, 12, 20, 5, 'none', '#99bdec', 2)) + shine(82, 9, 6, white, '#df91ba', 2)
    else halo += shine(81, 9, 4.5, white, haloColor, 2.4)

    function tail(x, y, k, angle) {
      return at(
        x,
        y,
        k,
        hairline('M-4-7Q-20-4-17 19Q-14 31-20 35Q-11 37-7 32Q-8 40-1 47Q-2 38 7 32Q18 22 12 3Z', shade) +
          p('M-12 20Q-17 5-7 0Q-12 7-12 20M-9 30Q3 24 3 12Q9 20-9 30', h) +
          oval(-1, 0, 10, 5, a, outline, 2),
        angle,
      )
    }
    function bun(x, y, r) {
      return at(
        x,
        y,
        r / 16,
        dot(0, 0, 16, shade, outline, 2.7) +
          oval(-1, -3, 14, 12, h) +
          stroke('M-12 3Q-11-9 1-11M7-9Q16-2 10 7', edge, 1.7) +
          stroke('M-8-7L-5-9', glint, 3.5),
      )
    }
    let back = ''
    if (rear === 'low') back += both(tail(24, 76, 0.77, 12))
    if (rear === 'tail') back += tail(91, 66, 0.95, -7)
    if (rear === 'roll') back += bun(91, 44, 19)
    if (has('double')) back += both(bun(25, 33, 18))
    if (has('bunR')) back += bun(92, 35, 18)
    if (rear === 'pony' || rear === 'half') back += tail(94, 42, 1.19, -9) + bun(88, 36, 13)
    if (rear === 'twin')
      back += both(
        hairline('M23 34C7 35 4 48 8 70Q13 89 6 95Q11 99 18 92L20 103L36 75L38 47Z', h) +
          p('M12 52Q9 63 17 79L18 56Z', shade) +
          oval(26, 43, 9, 5, a, outline, 2),
      )
    if (rear === 'longtwin')
      back += both(
        hairline('M23 35Q5 38 7 68Q10 94 5 105Q10 111 20 100L20 113L32 90L39 51Z', h) +
          p('M11 51Q8 76 17 92Q18 60 11 51Z', shade) +
          p('M13 56L14 39L24 33L27 44Z', a, outline, 2),
      )
    if (rear === 'bunch') back += both(tail(24, 65, 0.86, -12))
    if (rear === 'plaits' || rear === 'braid') {
      let plait = ''
      for (let j = 0; j < 6; j++)
        plait += at(
          19 + Math.sin(j * 1.1) * 3,
          70 + j * 7,
          1,
          oval(0, 0, 6, 8, j % 2 ? h : shade, outline, 1.7),
          j % 2 ? 35 : -35,
        )
      plait += p('M19 105L11 111L21 115L25 107Z', a, outline, 2)
      back += rear === 'plaits' ? both(plait) : mirror(plait)
    }
    const shape = backs[rear] || (rear === 'half' ? backs.long : backs.bob)
    back += hairline(shape, deep)
    if (rear === 'long' || rear === 'jelly' || rear === 'cloud' || rear === 'curl')
      back += both(p('M20 66Q19 86 15 101L24 96L26 106L41 104L31 76Z', shade))
    // Shoulder detail doubles as an accent code when a unit has several outfits.
    let collar =
      p('M32 113Q38 101 50 99L70 99Q83 101 88 113Q60 119 32 113Z', a, outline, 2.4) +
      both(p('M59 108L49 101L40 104L50 113Z', white, outline, 1.7)) +
      p('M56 108L60 104L64 108L60 114Z', has('choker') ? '#f8ce72' : accent, outline, 1.2)
    if (has('scarf'))
      collar +=
        p('M33 107Q58 114 87 107L89 113Q60 119 32 113Z', a, trimInk, 2.1) +
        stroke('M46 112L68 113', mix(a, white, 0.4), 1.8)
    if (has('ribbon'))
      collar +=
        p('M60 108L46 104L45 114L60 111L75 114L74 104Z', a, outline, 1.6) +
        dot(60, 110, 3.5, white, outline, 1.6)
    let ears = both(oval(26, 78, 7, 9, skin, outline, 2.3))
    if (has('elf'))
      ears = both(p('M31 74L7 65Q9 84 29 86Z', skin, outline, 2.4) + stroke('M15 73L26 80', skinLine, 1.6))
    if (has('point'))
      ears = both(p('M29 73L11 67Q13 83 28 86Z', skin, outline, 2.2) + stroke('M18 74L24 79', skinLine, 1.5))
    let face = p(
      'M60 31C34 31 23 49 24 73C24 93 38 102 55 105Q60 107 65 105C82 102 96 93 96 73C97 49 86 31 60 31Z',
      skin,
      outline,
      2.6,
    )
    face += both(
      oval(34, 86, 7, 3.9, peach) + stroke('M31 87L33 84M35 88L37 85', mix(peach, skinLine, 0.23), 1.2),
    )
    // Eye components use layered opaque shapes, including a crescent of reflected light.
    function eye(right) {
      const color = iris === 'goldsea' ? (right ? colors.sky : colors.honey) : colors[iris]
      const eyeInk = mix(color, navy, 0.73)
      const bright = mix(color, white, 0.46)
      const x = 42
      const is = (...k) => k.includes(mood)
      const low = is('weary', 'sleepy', 'tired'),
        firm = is('stern', 'calm', 'smug', 'angry')
      let out = stroke(firm ? 'M35 59L47 63' : low ? 'M35 63L46 60' : 'M35 62Q41 59 47 61', edge, 2)
      if (is('smile') || (has('wink') && right)) return out + stroke('M34 77Q42 66 50 77', eyeInk, 3.8)
      const top = low ? 71 : firm ? 68 : 65
      const path = low ? 'M33 71L51 71' : firm ? 'M32 66Q41 66 51 70' : 'M33 69Q39 62 48 66L51 69'
      const y = low ? 76 : firm ? 75 : 74
      const r = low ? 6.8 : firm ? 8.2 : 9.7
      out += oval(x, y, 8.5, r + 1, white)
      out += oval(x, y, 7.1, r, color, eyeInk, 2.1)
      out += oval(x, y - r * 0.3, 6.4, r * 0.7, mix(color, navy, 0.45))
      out += oval(x, y - 0.3, 3.1, r * 0.69, eyeInk)
      out += oval(x, y + r * 0.67, 4.3, r * 0.24, bright)
      out += stroke(path, eyeInk, 3.5) + stroke('M36 ' + (top + 2) + 'l-4-4', eyeInk, 2.5)
      out += dot(right ? 45 : 39, y - r * 0.37, 2.35, white) + dot(right ? 39 : 45, y + 0.8, 1.1, white)
      if (has('sparkle')) out += shine(x, y, 5.2, '#fff5bf')
      if (has('slit')) out += p('M42 67L44 73L42 81L40 73Z', eyeInk)
      if (has('terror') && !right) out += shine(42, 74, 7, white)
      if (mood === 'weary') out += stroke('M37 85Q42 87 49 84', '#a0858f', 1.5)
      return out
    }
    face += eye(false) + mirror(eye(true))
    const mouths = {
      smug: 'M54 91Q59 94 65 89',
      angry: 'M54 93Q60 88 66 93',
      kitten: 'M53 90Q55 95 60 91Q65 95 67 90',
      shy: 'M57 93Q60 91 63 93',
      pout: 'M57 88L62 90L58 93',
      surprise: 'M57 91Q57 87 60 87Q64 87 64 91Q64 95 60 95Q57 95 57 91Z',
      grin: 'M52 88L68 88L65 94L61 92L58 95L55 92L53 93Z',
      sunny: 'M54 89Q60 91 66 89Q65 97 60 97Q55 97 54 89Z',
      happy: 'M54 89Q61 87 66 89Q62 96 60 96Q56 96 54 89Z',
      weary: 'M56 93Q59 90 64 92',
      sleepy: 'M55 90Q60 94 65 90',
      stern: 'M56 92L64 92',
      calm: 'M57 91L63 91',
      tired: 'M56 92Q60 90 64 92',
      pleased: 'M54 90Q58 94 62 91L65 89',
    }
    const lip = mouths[mood] || 'M54 90Q60 95 66 90'
    face += p(lip, lip.endsWith('Z') ? '#ec9088' : 'none', '#8b4e57', 2)
    if (has('freckle')) face += dot(81, 86, 1.3, skinLine)
    if (has('fang')) face += p('M60 90L65 89L63 93Z', white, '#8b4e57', 1.1)
    const lock = 'M21 56Q13 86 31 96Q26 84 30 60L38 41Z'
    const hairSide = both(hairline(lock, shade, 2) + p('M22 59Q18 77 26 87Q23 76 29 55Z', h))
    const cap = 'M18 69C12 30 36 17 59 17C88 17 109 35 102 69' + bangs[front] + 'Z'
    let hairTop = hairline(cap, h)
    hairTop += p('M19 63Q16 36 41 24Q25 35 26 48L23 46Z M95 50Q94 32 77 23Q100 33 101 63Z', shade)
    hairTop += stroke('M31 38Q36 31 45 29M50 28L52 27', glint, 5)
    hairTop += stroke('M76 31Q85 35 88 40', glint, 3)
    if (front === 'part' || front === 'silk')
      hairTop += stroke('M58 31Q56 45 44 52M66 33Q67 42 73 45', shade, 2.5)
    else hairTop += stroke('M70 35Q65 47 54 51M42 43L37 49', shade, 2.3)
    const rightLock = hairline('M90 53Q101 73 89 91Q92 85 87 80L88 57', h, 2)
    if (front === 'offset') hairTop += rightLock
    if (front === 'shag') hairTop += both(hairline('M27 50Q18 67 25 94L30 102Q25 80 32 57', h, 2.2))
    if (front === 'left') hairTop += p('M28 74Q46 67 62 48Q56 67 28 74', shade)
    if (front === 'angled') hairTop += stroke('M72 35Q70 48 56 55', glint, 2)
    if (has('streak')) hairTop += p('M52 23Q57 39 37 58Q57 52 61 24Z', white)
    if (has('blacklock')) hairTop += p('M65 21Q67 41 47 59Q67 54 74 25Z', '#38394d')
    if (has('accentlock')) hairTop += p('M71 25Q74 38 62 55Q78 49 78 29Z', a)
    if (has('dip')) hairTop += both(p('M23 71Q23 81 26 87L25 74L26 68Z', a))
    let behind = '',
      top = '',
      pieces = ''
    const gear = (d, f, w = 2) => p(d, f, outline, w)
    if (has('ahoge')) top += hairline('M52 22Q37 0 25 18Q36 12 48 26', h, 2.1)
    if (has('wideband') || has('blackband') || has('whiteband')) {
      const c = has('whiteband') ? white : has('wideband') ? '#cec7be' : '#373651'
      top += p('M20 51C32 5 87 4 101 54Q88 23 59 23Q32 23 20 51Z', c, outline, 1.7)
    }
    if (has('double')) top += both(gear('M28 36L18 51L12 47L22 32Z', '#394363'))
    if (has('sakura')) {
      pieces += gear('M83 42Q78 34 70 33Q75 45 83 42M83 42Q82 28 90 26Q92 35 83 42Z', '#95be96', 1.5)
      pieces +=
        flower(90, 43, 12, white, '#f3b54b', 16) +
        flower(79, 47, 7, '#ffe9ea', '#f8b85f') +
        flower(96, 53, 6, '#fafaff', '#f1b963')
    }
    if (has('star')) pieces += shine(29, 45, 8, '#fff4bb', '#b97878', 1.8) + dot(34, 39, 2.4, white)
    if (has('bluepin'))
      pieces += gear('M87 43L99 37L97 50L90 53Z', white) + gear('M87 43L92 46L84 58L80 54Z', '#2d3451')
    if (has('inkbook'))
      pieces += gear('M21 45L28 41L31 51L24 53Z', '#fff2d8', 1.6) + stroke('M24 47L28 45', outline, 1)
    if (has('lily'))
      pieces += both(
        gear('M24 44Q9 40 10 31Q21 32 24 44M24 44Q17 33 23 27Q30 34 24 44Z', '#f6f9fe', 1.5) +
          flower(23, 46, 9, white, '#8ac2f8') +
          flower(28, 39, 5, '#f6f9ff', '#66688d'),
      )
    if (has('maid')) {
      const frills = Array.from({ length: 9 }, (_, i) => {
        const t = (i - 4) * 0.33
        return at(
          60 + 40 * Math.sin(t),
          54 - 35 * Math.cos(t),
          1,
          gear('M-8 4L-9-6Q-7-13 0-11Q6-14 9-8L8 4Z', '#fffdfa', 1.7),
          t * 53,
        )
      }).join('')
      top += frills + stroke('M22 49Q32 24 60 24Q89 24 98 49', '#36314e', 4)
    }
    if (has('glasses')) {
      pieces += both(
        oval(42, 76, 14, 12.7, 'none', '#563f43', 2.5) +
          stroke('M29 72L24 70', '#563f43', 2.4) +
          stroke('M31 72L35 68', white, 1.8),
      )
      pieces += stroke('M56 74Q60 71 64 74', '#563f43', 2)
    }
    if (has('paint')) pieces += p('M24 83L35 79L38 82L28 88Z', '#57c6d9') + dot(36, 88, 2, '#ffc54f')
    if (has('pins')) pieces += stroke('M80 37L88 44', '#feeea8', 4) + stroke('M87 34L94 41', white, 3)
    if (has('redclip'))
      pieces += gear('M78 36L84 33L98 45L92 48Z', '#ee6875') + stroke('M81 45L90 51', white, 3)
    if (has('redhorn')) top += both(gear('M24 41Q15 27 20 15L35 30Z', '#bf4752'))
    if (has('demon'))
      top += both(
        gear('M31 40Q13 41 9 16Q15 24 28 24L38 32Z', '#41415b', 2.5) +
          stroke('M21 29L25 25M25 34L30 29', '#bc92e3', 2),
      )
    if (has('dressrose'))
      pieces += flower(91, 45, 11, '#735990', '#dbba7b') + flower(100, 48, 6, '#e2d0f9', '#866699')
    if (has('drops')) pieces += both(gear('M24 84L28 92L24 98L20 92Z', '#ffdf94', 1.5))
    if (has('camellia'))
      pieces += flower(25, 44, 12, '#fff7db', '#b35157') + flower(34, 37, 7, '#df5856', '#ffefab')
    if (has('wolf'))
      behind += both(
        hairline('M17 53Q8 30 13 9Q36 18 46 38Z') +
          p('M20 42L17 19Q32 27 35 41Z', deep) +
          p('M21 38L20 29L29 39Z', white),
      )
    if (has('crossclips'))
      pieces +=
        stroke('M23 44L35 54M34 42L24 55', '#2f5060', 4) + stroke('M23 44L35 54M34 42L24 55', '#70e0e4', 2)
    if (has('shades'))
      pieces += g(
        'rotate(9 60 34)',
        stroke('M27 30L93 30', '#3a3a55', 3) +
          both(oval(43, 31, 13, 10, '#577897', outline, 2.5) + stroke('M37 32L43 25', '#cbfafa', 3)),
      )
    if (has('sidebraid'))
      pieces +=
        Array.from({ length: 6 }, (_, i) =>
          at(94 + Math.sin(i * 0.8) * 4, 48 + 8 * i, 1, oval(0, 0, 4.6, 6, h, edge, 1.7), i % 2 ? 35 : -32),
        ).join('') + dot(92, 97, 4, a, outline, 1.4)
    if (has('flower'))
      pieces += flower(25, 44, 12, white, colors.honey, 9) + flower(36, 37, 6, '#9bf0e4', '#fff3af')
    if (has('sea')) {
      pieces += gear('M99 80Q98 85 94 89Q89 96 97 99Q106 100 105 92Q104 88 99 80Z', '#85e6f4', 1.8)
      pieces +=
        stroke('M96 91L95 94', white, 2.7) +
        shine(107, 81, 6, '#e0fcff', '#5488a9', 2) +
        dot(108, 97, 2.5, white, '#629fb7', 1.5)
    }
    // Ears, horns and a few remaining silhouette marks.
    if (has('fox'))
      behind += both(
        hairline('M19 50Q9 38 9 7Q30 14 42 36Z') +
          p('M18 38L14 17L32 36Z', '#f2af9e') +
          p('M18 39L17 30L23 35L24 29L30 39Z', white),
      )
    if (has('cat'))
      behind += both(
        hairline('M17 52Q9 33 15 14Q35 23 40 38Z') + p('M20 39L19 23L32 37Z', mix(h, '#ffbbca', 0.72)),
      )
    if (has('catphone')) {
      behind += both(gear('M17 54L12 14Q30 19 44 34Z', navy) + gear('M20 39L18 23L34 34Z', a, 1.5))
      top += both(gear('M20 48Q7 46 9 67Q9 80 21 79Z', navy, 2.4) + stroke('M14 58L14 70', a, 4))
    }
    if (has('dog'))
      behind += both(
        hairline('M34 35Q26 9 13 22Q4 33 9 60Q26 58 34 35Z') + p('M12 44Q15 36 20 33L15 49Z', shade),
      )
    if (has('bear')) behind += both(dot(23, 31, 17, h, outline, 2.6) + dot(23, 31, 10, shade))
    if (has('mouse')) behind += both(dot(23, 30, 18, h, outline, 2.6) + dot(23, 29, 11, '#f6c3c4', edge, 1.8))
    if (has('rabbit'))
      behind += both(
        hairline('M23 43C0 25 9 0 19 8Q35 17 39 35Z') + p('M18 14Q26 22 29 37Q16 26 18 14', '#f2aeab'),
      )
    if (has('bunny')) {
      top += both(
        gear('M44 29Q30 34 20 22Q8 14 15 6Q27 2 44 29Z', navy) + p('M20 11Q26 12 35 22Q24 18 20 11', a),
      )
      top += stroke('M21 50C28 10 89 8 99 49', navy, 4.2)
    }
    if (has('hook'))
      top += both(
        gear('M30 43Q12 43 11 25L18 14Q18 30 35 30Z', '#494158', 2.3) + stroke('M20 36L26 30', '#8c7894', 2),
      )
    if (has('spike'))
      top += both(gear('M33 36Q18 33 21 14Q27 19 40 28Z', '#56455d') + stroke('M26 28L31 25', a, 1.8))
    if (has('ox'))
      top += both(
        gear('M34 37Q14 41 7 17Q17 28 29 23Z', '#413d57', 2.5) + stroke('M21 31L20 26M26 33L25 27', a, 1.6),
      )
    if (has('single'))
      top += gear('M67 34L72 8L80 29Z', '#cc4357', 2.4) + stroke('M72 21L76 19', '#ffe6ab', 1.8)
    if (has('hornlets')) top += both(gear('M25 32L26 16L37 26Z', navy))
    if (has('wing') || has('darkwing')) {
      const fill = has('darkwing') ? navy : white
      top += both(
        gear('M25 63Q9 64 12 56Q6 52 8 47Q5 43 8 34Q14 42 25 44Q30 48 25 63Z', fill, 2.3) +
          stroke('M12 47L19 51M16 55L21 57', mix(fill, a, 0.6), 1.7),
      )
    }
    if (has('whisker')) top += both(hairline('M55 22Q42 3 27 17Q42 11 51 27', h, 1.7))
    if (has('quiff')) top += hairline('M48 24Q55 2 71 15L63 20L72 23', h, 1.8)
    if (has('highbow'))
      top += both(
        gear('M54 23Q29 33 27 11Q42 7 60 22Z', a, 2.2) + stroke('M47 21L37 18', mix(a, white, 0.46), 2.8),
      )
    if (has('heart')) pieces += gear('M20 46Q15 37 22 37Q26 36 27 41Q31 34 36 39Q41 43 27 52Z', a, 1.5)
    function bow(x, y, k, fill = a, angle = -20) {
      return at(
        x,
        y,
        k,
        p('M-3 1L-12 12L-4 11L-1 15L3 4L10 13L14 12L9 1Z', mix(fill, navy, 0.23), outline, 1.8) +
          p('M0-2Q-17-16-15-6L-14 5Q-11 9 0 2Q14 10 15 4L15-8Q14-13 0-2Z', fill, outline, 2.1) +
          stroke('M-4 0L-9-2M4 0L10-2', mix(fill, white, 0.48), 1.7) +
          dot(0, 0, 4, fill, outline, 1.7),
        angle,
      )
    }
    if (has('bow')) pieces += bow(27, 40, 0.95)
    if (has('mini')) pieces += bow(94, 47, 0.72, white, 20)
    if (has('idol'))
      pieces += bow(90, 42, 1, a, 15) + shine(89, 42, 9, '#fbed9d', '#a9765e', 1.9) + shine(34, 32, 6)
    if (has('gem')) pieces += gear('M86 34L96 43L88 52L79 44Z', a, 2.1) + shine(88, 42, 5)
    if (has('ribbonpin')) pieces += both(bow(20, 53, 0.55, a))
    if (has('pearls')) pieces += both(dot(22, 53, 4, white, outline, 1.8) + dot(20, 60, 3, a, outline, 1.6))
    if (has('earrings')) pieces += both(oval(24, 87, 2.5, 6, '#f8cb74', outline, 1.5))
    if (has('pin')) pieces += stroke('M26 44L36 34', outline, 5) + stroke('M26 44L36 34', a, 3.3)
    if (has('clip'))
      pieces += g(
        'rotate(-32 31 44)',
        stroke('M24 42L38 42M26 47L39 47', navy, 4.6) + stroke('M24 42L38 42M26 47L39 47', a, 2.6),
      )
    if (has('daisy'))
      pieces += flower(88, 42, 12, '#fffcf5', '#feb95b') + stroke('M94 52L98 60', '#74b493', 2.5)
    if (has('jewel')) pieces += flower(27, 46, 11, a, '#f8d56d') + flower(34, 37, 6, mix(a, white, 0.45), white)
    if (has('wreath'))
      pieces += [0, 1, 2, 3, 4, 5, 6]
        .map((i) =>
          flower(
            22 + i * 12.6,
            40 - 16 * Math.sin((Math.PI * i) / 6),
            8.3,
            i % 2 ? a : white,
            colors.honey,
            i * 33,
          ),
        )
        .join('')
    if (has('myrtle'))
      pieces +=
        gear('M81 44Q72 39 77 30Q85 31 85 40Q87 27 99 30Q98 43 81 44Z', '#8cc799', 1.7) +
        flower(84, 45, 9, white, '#efaa55')
    if (has('moon'))
      pieces +=
        p('M96 34A12 12 0 1 0 102 49Q85 52 96 34Z', '#ffda86', outline, 1.8) +
        shine(99, 40, 6, '#fff0aa', outline, 1.6)
    if (has('magical'))
      pieces +=
        g(
          'rotate(16 91 40)',
          gear('M91 24L96 33L106 34L99 43L101 53L91 47L81 53L83 42L76 34L87 33Z', '#f7ce71', 2) +
            dot(91, 38, 5, a, accent, 1.8) +
            dot(89, 36, 1.8, white),
        ) + shine(23, 50, 8, a, outline, 1.8)
    if (has('music'))
      pieces +=
        stroke('M83 46L83 35L96 30L96 42', outline, 6) +
        stroke('M83 46L83 35L96 30L96 42', a, 3.2) +
        oval(79, 47, 6, 4, a, outline, 1.9) +
        oval(92, 44, 6, 4, a, outline, 1.9)
    // Headwear. Layer brim lines behind school badges and seasonal details.
    if (has('sport'))
      top += gear('M20 50Q57 25 100 50L97 41Q62 16 23 41Z', a) + stroke('M40 36Q59 29 78 36', white, 2.2)
    if (has('wrap'))
      top +=
        gear('M18 52Q21 13 60 15Q99 15 103 55Q63 25 18 52Z', a) +
        stroke('M30 40Q62 24 91 41', mix(a, navy, 0.35), 2.2) +
        bow(23, 45, 0.67, a)
    if (has('headphones') || has('earmuffs') || has('armour')) {
      const shell = has('earmuffs') ? white : navy
      top += stroke('M18 65C12 1 108 1 102 65', outline, 5) + stroke('M18 65C12 1 108 1 102 65', shell, 3)
      top += both(
        oval(18, 67, 10, 16, shell, outline, 2.5) +
          oval(17, 67, 5, 10, a, outline, 1.8) +
          stroke('M16 62L16 68', white, 2),
      )
      if (has('armour'))
        pieces += both(gear('M17 56L12 31L18 26L27 50L26 62Z', navy) + stroke('M17 36L21 52', a, 3.2))
    }
    if (has('mic')) pieces += stroke('M99 66Q111 84 83 95', navy, 3) + oval(82, 94, 6, 4, a, navy, 2)
    if (has('helmet') || has('hardhat') || has('tactical')) {
      const shell = has('tactical') ? '#484a60' : a
      top +=
        gear('M13 62Q9 18 59 16Q109 17 107 61L99 66L97 55Q61 37 23 55L20 65Z', shell, 2.8) +
        stroke('M23 49Q60 33 97 49', mix(shell, navy, 0.4), 3.2) +
        gear('M48 23L71 23L71 36L48 36Z', mix(shell, white, 0.72), 1.8) +
        stroke('M54 30L65 30', accent, 3.1)
      if (has('tactical')) top += stroke('M18 44L11 23M98 47L105 27', navy, 3)
    }
    function peaked(fold, body, angle) {
      return g(
        'rotate(' + angle + ' 60 37)',
        gear('M24 44Q17 37 18 29L42 19L59 16L89 23L103 32L97 42Q60 27 24 44Z', body, 2.5) +
          gear('M25 41Q58 26 96 40L94 47Q60 39 26 48Z', fold, 2) +
          gear('M26 48Q58 35 94 47Q78 57 60 53Q42 56 26 48Z', navy, 2.2) +
          gear('M54 30L60 26L67 30L65 39L60 42L55 39Z', '#f7cd6f', 1.6),
      )
    }
    if (has('officer')) top += peaked(a, '#3b4057', -6)
    if (has('train')) top += peaked(navy, a, 5)
    if (has('cap'))
      top +=
        gear('M18 43Q20 13 61 16Q91 16 100 43Q70 32 18 43Z', a, 2.6) +
        gear('M18 42L91 39Q64 53 15 50Q7 48 18 42Z', mix(a, navy, 0.38), 2.2) +
        stroke('M45 26L55 25', white, 3.4)
    if (has('beret') || has('nurse')) {
      const shell = has('nurse') ? white : a
      top += g(
        'rotate(-13 59 33)',
        gear('M17 43Q8 29 24 24Q50 11 81 20Q105 26 100 40Q58 27 17 43Z', shell, 2.5) +
          gear('M19 41Q58 26 98 39L97 44Q55 31 21 47Z', mix(shell, navy, 0.24), 1.8),
      )
      if (has('nurse')) pieces += stroke('M74 25L74 37M68 31L80 31', '#e4657e', 4)
      else pieces += dot(84, 30, 6, '#f9dc9f', outline, 1.7)
    }
    if (has('sailor'))
      top += g(
        'rotate(13 58 30)',
        gear('M22 32L34 17L86 20L95 35Q63 27 22 32Z', white, 2.4) +
          stroke('M31 30L88 32', a, 4) +
          dot(61, 25, 4.2, colors.gold, outline, 1.5),
      )
    if (has('straw'))
      top +=
        gear('M9 51Q21 45 24 38Q33 14 60 16Q89 15 97 39L109 47Q78 39 51 42Q27 44 9 51Z', '#f8d195', 2.5) +
        stroke('M26 40Q63 24 94 38', a, 6) +
        stroke('M11 51Q58 33 107 47', '#b68053', 1.8)
    if (has('beanie'))
      top +=
        gear('M18 49Q18 15 62 15Q97 14 101 48Q60 26 18 49Z', a, 2.5) +
        gear('M17 43Q60 22 102 42L101 54Q60 33 17 54Z', mix(a, white, 0.3), 2.5) +
        stroke('M31 40L32 48M41 37L42 45M51 35L52 43M61 34L62 43M71 35L72 43M81 37L82 45', accent, 1.7) +
        dot(92, 41, 6, white, outline, 1.5)
    if (has('winter'))
      top +=
        gear('M18 47L20 23Q57 10 96 22L102 49Q61 29 18 47Z', a, 2.5) +
        gear('M19 37Q58 22 100 37L102 51Q56 35 17 51Z', mix(a, navy, 0.32), 2) +
        shine(59, 36, 10, '#ffdc8f', outline, 1.7)
    if (has('santa'))
      top +=
        gear('M21 42Q71-7 109 44L86 36L95 42Z', '#e15258', 2.6) +
        gear('M19 40Q56 24 97 38L100 48Q54 35 17 52Z', white, 2.4) +
        dot(106, 45, 9, white, outline, 2)
    if (has('witch'))
      top +=
        gear('M6 44L28 34L48 12L81 9L67 18L93 33L113 43Q60 34 6 44Z', navy, 2.6) +
        stroke('M31 32Q62 24 87 31', a, 5) +
        shine(85, 29, 8, '#f9dc88', outline, 1.5)
    if (has('towel'))
      top += g(
        'rotate(9 60 24)',
        gear('M37 22Q35 12 46 14L81 16L85 28L38 28Z', white, 2.3) +
          stroke('M45 21L72 22', mix(a, white, 0.46), 2.8),
      )
    if (has('veil')) {
      behind += gear('M18 62Q11 85 6 105L27 109L36 82L92 105L114 108L103 54Z', navy)
      top +=
        gear('M13 82Q5 13 59 14Q114 13 107 86L98 64C92 15 24 15 21 67Z', navy, 2.7) +
        stroke('M21 53C27 15 93 15 99 53', white, 8) +
        stroke('M21 57C27 19 93 19 99 57', colors.honey, 1.7)
    }
    if (has('bonnet'))
      top += g(
        'rotate(8 60 26)',
        gear('M26 36L39 17Q62 12 81 20L93 42Q57 27 26 36Z', navy, 2) + stroke('M37 31L83 33', '#f5d087', 3),
      )
    if (has('tiara'))
      top +=
        gear('M37 29L34 15L50 22L60 11L71 22L86 16L81 31Q58 25 37 29Z', '#f5d57f', 1.9) +
        dot(60, 23, 4, a, outline, 1.6)
    // Small props never depend on a font. They remain readable in image exports.
    if (has('shadeeye'))
      pieces += gear('M26 67L52 66L51 82Q43 95 28 82Z', navy, 2.1) + stroke('M29 71L48 80', a, 2.6)
    if (has('goggles'))
      top += g(
        'rotate(-8 60 36)',
        stroke('M20 35L100 35', navy, 8) +
          both(gear('M28 26L55 27L55 41Q33 53 27 38Z', a, 3.2) + stroke('M34 36L41 30', white, 2.8)),
      )
    if (has('mask'))
      pieces +=
        gear('M28 84Q60 90 92 84Q89 100 60 106Q31 101 28 84Z', '#494861', 2.3) +
        stroke('M40 93L60 98L79 93', mix(a, navy, 0.5), 2.4)
    if (has('respirator'))
      pieces +=
        gear('M34 89L53 82L67 82L86 89L77 101L60 108L42 102Z', '#464458', 2.3) +
        gear('M53 103L51 93L59 89L69 93L67 103Z', a, 1.8) +
        both(dot(38, 93, 7, '#67647e', outline, 2) + dot(38, 93, 3, navy))
    if (has('foxmask'))
      pieces += g(
        'rotate(-26 27 46)',
        gear('M10 32L23 39L33 39L45 32L42 57L27 68L12 56Z', '#fef4dd', 2.2) +
          p('M13 38L20 41L15 46M42 38L36 41L40 46M24 59L30 59L27 64Z', '#e55857') +
          stroke('M16 50L23 53M37 50L31 53', '#983848', 2.8),
      )
    if (has('stache'))
      pieces += p(
        'M60 90Q52 83 46 88Q43 90 42 87Q42 98 60 95Q78 98 78 87Q77 90 74 88Q68 83 60 90Z',
        navy,
        navy,
        1.5,
      )
    if (has('patch'))
      pieces += g(
        'rotate(-19 33 86)',
        gear('M25 83L42 83L42 89L25 89Z', '#ffdaaf', 1.3) + dot(33, 86, 1.5, '#d89568'),
      )
    if (has('peroro'))
      pieces +=
        dot(89, 44, 10, white, outline, 1.7) +
        dot(86, 42, 1.4, navy) +
        dot(92, 42, 1.4, navy) +
        oval(89, 46, 4, 2, colors.gold, outline, 1) +
        stroke('M88 34L86 31M90 34L92 31', outline, 1.8)
    if (has('shield'))
      pieces +=
        gear('M84 87L94 83L107 86L106 101L95 109L85 101Z', navy, 2) + stroke('M90 92L96 96L102 92', a, 3)
    if (has('scope'))
      pieces +=
        dot(97, 95, 11, navy, outline, 2) +
        dot(97, 95, 7, a, white, 1.6) +
        stroke('M97 85L97 105M87 95L107 95', white, 1.8)
    if (has('duck'))
      pieces +=
        dot(98, 93, 9, '#fdd867', outline, 1.8) +
        oval(91, 95, 6, 2.8, '#eb935c', outline, 1.2) +
        dot(96, 91, 1.8, navy)
    if (has('leaves')) pieces += gear('M30 39Q12 36 13 24Q30 23 30 39M30 39Q27 22 43 21Q44 35 30 39', a, 1.8)

    if (has('haloBraid')) {
      pieces += both(
        Array.from({ length: 5 }, (_, i) =>
          at(22 + i * 5, 49 - i * 5, 1, oval(0, 0, 3.5, 5.4, i % 2 ? h : glint, edge, 1.3), i % 2 ? 50 : 0),
        ).join(''),
      )
    }
    if (has('goldpin')) pieces += gear('M78 40L98 47L91 51L83 48Z', '#f8cd77', 1.4) + dot(88, 46, 2.5, white)
    if (has('butterfly')) pieces += at(88, 44, 0.82, bothInsect(), 13)
    function bothInsect() {
      const wing =
        gear('M-1 1Q-21-19-16-4Q-16 2-9 3Q-15 8-10 12Q-3 14-1 1Z', '#78c9e4', 1.7) + dot(-9, -1, 2, white)
      return wing + g('scale(-1 1)', wing) + oval(0, 1, 2.3, 7, navy)
    }
    if (has('scope')) pieces += gear('M87 44L93 28L102 34L96 48Z', navy, 2) + stroke('M96 35L92 43', a, 3)
    if (has('shield'))
      pieces += gear('M29 32L36 37L29 47L21 38Z', a, 2) + stroke('M25 37L29 41L33 37', white, 1.5)
    const art = halo + back + behind + collar + ears + face + hairSide + hairTop + top + pieces
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="100%" height="100%" aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round">' +
      g('translate(2.1 2.1) scale(.965)', art) +
      '</svg>'
    )
  }
  // Inline SVG uses percentages. For Canvas give the source explicit dimensions,
  // as crop rectangles on percentage-sized SVG images may shift in Chromium.
  async function portraits(team) {
    const result = new Map()
    if (!root.Image) return result
    const ids = new Set(team.map((member) => member?.id ?? member).filter((id) => Object.hasOwn(designs, id)))
    await Promise.all(
      Array.from(ids, async (id) => {
        const image = new root.Image()
        const text = svg(id)
          .replace('width="100%" height="100%"', 'width="240" height="240"')
          .replace('viewBox="0 0 120 120"', 'viewBox="-5 -5 130 130"')
        image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text)
        try {
          await image.decode()
          result.set(Number(id), image)
        } catch {
          // An unavailable image should not block the plan export.
        }
      }),
    )
    return result
  }
  const api = {
    svg,
    portraits,
    ids: Object.freeze(Object.keys(designs).map(Number)),
    has: (id) => Object.hasOwn(designs, id),
  }
  root.BAAvatars = api
  if (typeof module === 'object' && module.exports) module.exports = api
})(globalThis)
