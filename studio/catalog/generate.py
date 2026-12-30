#!/usr/bin/env python3
"""Generate an offline, data-only student catalog. Requires Python 3.9+."""
import argparse
import concurrent.futures
import datetime
import hashlib
import json
import pathlib
import re
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent
LANGS = ('cn', 'zh', 'tw', 'jp', 'en', 'kr')
URL = 'https://schaledb.com/data/{lang}/students.json'
CONFIG_URL = 'https://schaledb.com/data/config.json'
FIELDS = {
    'school': 'School', 'role': 'TacticRole', 'position': 'Position',
    'attack': 'BulletType', 'armor': 'ArmorType', 'regen': 'RegenCost', 'released': 'IsReleased'
}
SLOTS = {'Main': 'striker', 'Support': 'special'}


def download(lang, cache):
    if cache:
        raw = (cache / (lang + '.json')).read_bytes()
    else:
        address = CONFIG_URL if lang == 'config' else URL.format(lang=lang)
        req = urllib.request.Request(address, headers={'User-Agent': 'BA-Timeline-Catalog/1.0'})
        with urllib.request.urlopen(req, timeout=60) as f:
            raw = f.read()
    return hashlib.sha256(raw).hexdigest(), json.loads(raw)


def numeric(row):
    ex = row['Skills']['Ex']
    extra = [skill for skill in ex.get('ExtraSkills', []) if skill.get('Cost') is not None]
    obj = {'id': row['Id'], 'slot': SLOTS[row['SquadType']]}
    obj.update({key: row[name] for key, name in FIELDS.items()})
    obj['cost'] = ex['Cost']
    if 'Duration' in ex:
        obj['durationTicks'] = ex['Duration']
    if ex.get('Selectable'):
        obj['selectable'] = True
    if extra:
        obj['extraCosts'] = [s['Cost'] for s in extra]
        obj['extraDurationTicks'] = [s.get('Duration') for s in extra]
    return obj


def read_online(cache):
    digest, config = download('config', cache)
    regions = [region['Name'] for region in config['Regions']]
    if regions != ['Jp', 'Global', 'Cn']:
        raise ValueError(f'Changed region order: {regions}')
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        downloads = dict(zip(LANGS, pool.map(lambda lang: download(lang, cache), LANGS)))
    data = {lang: pair[1] for lang, pair in downloads.items()}
    for lang, other in data.items():
        if other.keys() != data['en'].keys():
            raise ValueError(f'Snapshot mismatch in {lang}')
    results = []
    for key in sorted(data['en'], key=int):
        obj = numeric(data['en'][key])
        names = {}
        for lang, loc in data.items():
            row = loc[key]
            if row['Id'] != int(key) or numeric(row) != obj:
                raise ValueError(f'{lang} disagrees on {key}')
            names[lang] = [row['Name'].strip(), row['FamilyName'].strip()]
        obj['names'] = names
        results.append(obj)
    return {
        'fetchedUTC': datetime.datetime.now(datetime.timezone.utc).date().isoformat(),
        'config': {'url': CONFIG_URL, 'build': config['build'], 'regions': regions, 'sha256': digest},
        'source': URL, 'sha256': {lang: pair[0] for lang, pair in downloads.items()},
        'rows': results
    }


# Simplified search spellings of common Traditional Chinese regional translations.
TW = str.maketrans(dict("""
    亞亚 陽阳 織织 寧宁 綠绿 潔洁 諾诺 樹树 紗纱 愛爱 禰祢 瑪玛 麗丽 葉叶
    紀纪 禮礼 風风 華华 櫻樱 蓮莲 時时 響响 尋寻 呂吕 憂忧 綾绫 園园 聖圣
    彌弥 繪绘 瀬濑 見见 實实 無无 楓枫 靜静 優优 鈴铃 樂乐 裝装 體体 應应
    團团 賽赛 溫温 誕诞 導导 覽览 龍龙 單单 車车 僕仆 飛飞 鳥鸟 銀银 宮宫
    遙遥 環环 綺绮 羅罗 倉仓 遊游 貴贵 營营 紅红 極极 連连 務务 陸陆 歡欢
    獅狮 鏡镜 調调 詠咏 錠锭 黃黄 関关 鰐鳄 蒼苍 烏乌 鈎钩 劍剑 員员 塗涂
    棗枣 內内 岡冈 絲丝 淵渊 馬马 藥药 來来 顏颜 淺浅 駒驹 狹狭 衛卫 節节
    間间 雲云 類类 鷲鹫 涙泪 塚冢
""".split()))
PREFIX = {
    '泳装': '水 泳装 泳', '正月': '春 新年 正月', '临战': '战 武装 临战',
    '运动服': '体 体操 体操服 运动服', '兔女郎': '兔 兔女郎 邦妮',
    '礼服': '礼 礼服', '露营': '野 露营 露', '女仆': '女仆 仆',
    '温泉': '温 温泉', '圣诞节': '圣 圣诞', '骑行': '骑 骑行 单车',
    '幼女': '小', '便服': '便服 私服', '应援团': '应援 啦啦队',
    '乐队': '乐 乐队', '旗袍': '旗袍', '偶像': '偶 偶像',
    '睡衣': '睡 睡衣', '制服': '制 制服', '打工': '打工',
    '导游': '导游', '赛车': '赛车', '魔法': '魔法 魔法少女'
}
EN_PREFIX = {
    'Swimsuit': 'S', 'New Year': 'NY', 'Armed': 'A', 'Track': 'T',
    'Bunny': 'B', 'Dress': 'D', 'Camp': 'C', 'Maid': 'M', 'Hot Spring': 'O',
    'Christmas': 'Xmas', 'Cycling': 'R', 'Small': 'Small', 'Casual': 'Casual',
    'Cheer Squad': 'Cheer', 'Band': 'Band', 'Qipao': 'Qipao', 'Pop Idol': 'Idol',
    'Pajamas': 'P', 'School': 'School', 'Part-Timer': 'Part', 'Guide': 'Guide',
    'Racing': 'Racing', 'Magical': 'Magical'
}
DISPLAY = {
    10098: '星野（武装·盾）', 10099: '星野（武装·炮）',
}
TEMP_NAMES = {10156: '育美', 20065: '真美'}
NOTES = {
    10062: '2 费切换形态，接下来 3 次 EX 各 5 费。',
    10074: '水位计有余量时原牌会重抽，每次仍需 2 费。',
    10086: '6 费进入 10 秒架势，可再打 3 张 0 费牌。受控可中断。',
    10098: '防御型，与攻击型只能选其一。',
    10099: '攻击型，与防御型只能选其一。',
    10109: '每 2 次常规 EX 后，下一次改为 3 费。',
    10111: '1 费起手并重抽，标记状态下 EX 为 4 费。',
    10122: '2 费进入连射，0 费解除，攻击基础 4 费，连射中可升至 6、10 费。',
    10134: '攻击和充能均 4 费，充能会重抽。',
    10143: '两种 EX 各 3 费，切换后有 9 秒的追击窗口。与泳装雪玲二选一。',
    10144: '与泳装瞬二选一。',
    10145: '2 费起手，接下来 2 次 EX 为 0 费。',
    10149: '两种形态交替，均为 2 费。',
    16011: '基础 3 费，可额外消耗至多 2 费。',
    16014: '通常 3 费，乘坐虎丸时改为 5 费。',
    16018: '攻击 4 费，召唤 2 费。',
    20026: '基础 4 费，可额外消耗至多 3 费。',
    20041: '2 费复制并重抽，复制牌按目标基础费减 1，最低 0 费。',
    20060: '首次 0 费并重抽，本场后续基础 3 费。',
    26017: '载具在场时切换 EX，两种基础费用均为 5。'
}
# Regional nicknames and alternate transcriptions. These are search terms only.
SPECIAL = {
    10000: '阿露 亚瑠 社长 社長 陆八魔阿露', 10002: '美食会长', 10003: '日步美',
    10004: '阳奈 大日奈 风纪委员长', 10005: '大叔 星野大叔 小鸟游星野',
    10006: '一织', 10007: '油漆 画家', 10008: '尼禄 宁瑠 尼露',
    10010: '狼 白狼 砂狼白子', 10011: '大瞬 大旬', 10014: '狐狸 忍狐',
    10015: '阿里斯 阿丽丝 爱莉丝 爱丽丝 天童爱丽丝 Arisu Alice',
    10017: '胡子 小胡子 切里诺 红冬会长', 10019: '阿梓 小梓',
    10021: '水梓 水白洲', 10024: '骑车白子 车白子 车白 單車白子',
    10025: '小瞬 小旬 幼瞬', 10026: '兔尼禄 兔尼露 兔女仆长',
    10027: '兔花凛 兔卡琳', 10028: '兔明日奈 兔明日',
    10031: '春阿露 春社长', 10032: '春月 春睦月 春无月',
    10033: '狐狸面具 狐坂若藻', 10035: '忧酱 古关忧 古関ウイ 小忧 忧忧',
    10037: '玛丽娜 玛利娜', 10038: '兔队长', 10039: '小美游',
    10044: '水野宫 水野乃美', 10045: '水大叔 水星野 泳装大叔 泳装星野 水叔',
    10046: '水狐狸 水狐 水忍', 10048: '沙织', 10049: '和纱 千纱 猫猫',
    10050: '小教官 心菜 椰子', 10052: '诺亚 乃爱', 10053: '體香 體優香 体香 体优香 体操优香 体操服优香',
    10054: '体玛丽 体玛', 10059: '弥香 米卡 公主 圣园弥香 圣园未花 圣园米卡',
    10062: '飞鸟马时 托奇', 10064: '春佳代 春佳 春佳世子',
    10066: '女仆爱 maidArisu 女仆爱丽丝', 10067: '兔时 兔托奇',
    10070: '弥奈 美奈', 10073: '水忧 泳忧 水忧酱', 10074: '水花 水花子',
    10079: '炮姐 美琴', 10080: '食蜂 女王', 10083: '桔梗 桔子',
    10084: '露玉 野玉', 10085: '露晴 野晴 营晴', 10086: '禮奈 禮陽奈 礼奈 礼日奈 礼阳奈 DHina',
    10087: '礼亚 礼亚子', 10089: '礼阿露 礼社长',
    10091: '乐队猫 乐猫', 10092: '乐好美 乐喜美', 10094: '女仆桃井 女仆桃',
    10096: '水狗 水环奈',
    10098: '盾叔 盾星野 盾大叔 星野盾 武装星野盾 临战星野盾 星野防御型 武装星野防御型 临战星野防御型 AHoshinoT',
    10099: '炮叔 炮星野 炮大叔 星野炮 武装星野炮 临战星野炮 星野攻击型 武装星野攻击型 临战星野攻击型 AHoshinoD',
    10100: '黑子 黑白子 白子✱恐怖 大白子 白子恐怖 恐怖白子 白子Terror 黑白狼 Kuroko ShirokoTerror',
    10108: '睡香', 10110: '圣亚 圣娅', 10111: '制尼露 制服尼禄',
    10117: '双子光', 10118: '双子望', 10122: '水弥香 水公主 水米卡 泳装弥香',
    10133: '战莉音 武装莉央', 10134: '战爱 战爱丽丝 武装爱 临战爱 武装阿里斯',
    10135: '凯伊 柯伊 Key Kei', 10144: '水小瞬 水小旬 シュエリン（水着） 水着シュエリン', 10145: '水妃 水妃咲 水妃姬',
    10152: '紬 纺', 10156: '肥田育美 肥田イクミ',
    13000: '朱音', 13004: '野乃美', 13005: '佳代 佳世子',
    13006: '无月 小恶魔', 13008: '黑猫 芹香', 13009: '狗盾 睡盾', 13010: '早濑优香 会计',
    13011: '桃井 小桃', 16000: '遥香', 16011: '体莲见 体莲 体操莲见',
    20000: '猫耳炮', 20001: '卡琳', 20007: '初音 Miku', 20008: '天雨亚子 阿子',
    20016: '168 伊吕波 虎丸', 20019: '兔朱音',
    20020: '轮椅 輪椅 阳葵 向日葵 明星日鞠 明星阳葵 天才美少女',
    20022: '春锅 春风华 春枫香 春风香 新年风华 正月风华 爱清风华（正月） 春鍋',
    20023: '环奈', 20024: '渚大人 茶会炮', 20025: '春遥香 春春香',
    20026: '工头 实里', 20027: '水白 水白子 水狼', 20039: '妃姬 会长妃咲',
    20041: '莉央 调月莉音', 20054: '战轮椅 武装轮椅 临战轮椅',
    20060: '水伊吹', 20065: '真壁真美 真壁マミ',
    23001: '风华 风香 枫香 锅 爱清风华', 23003: '小晴', 26001: '小玉',
    26003: '小护士 小天使 芹奈', 26008: '水静 水静子', 26009: '女仆柚子',
    26011: '佐天 泪子'
}


def split_variant(label):
    parts = re.fullmatch(r'(.+?)\s*[(（]([^）)]+)[)）]', label)
    return parts.groups() if parts else (label, '')


def make_student(obj, releases):
    names = obj['names']
    key = obj['id']
    flags = list(obj['released'])
    if key in releases:
        flags[2] = True
    common = names['cn' if flags[2] else 'zh'][0]
    official = releases.get(key, {}).get('name', common)
    cn = DISPLAY.get(key, official)
    if key in TEMP_NAMES and re.search(r'[ァ-ヿ]', official):
        cn = TEMP_NAMES[key]
    en, jp = names['en'][0], names['jp'][0]
    aliases = [official]
    if common != official and names['cn'][1]:
        aliases.append(names['cn'][1] + official)
    for lang, (name, family) in names.items():
        aliases.append(name)
        full = family + (' ' if lang == 'en' else '') + name
        if family and not name.startswith(family):
            aliases.append(full)
        if lang == 'tw':
            aliases.append(name.translate(TW))
            if family and not name.startswith(family):
                aliases.append(full.translate(TW))
    zh_base, variant = split_variant(names['zh'][0])
    en_base, en_variant = split_variant(en)
    if variant:
        if variant not in PREFIX:
            raise ValueError(f'Add Chinese prefixes for variant {variant!r} ({key})')
        bases = [zh_base, split_variant(names['cn'][0])[0], split_variant(names['tw'][0])[0].translate(TW)]
        for prefix in PREFIX[variant].split():
            aliases.extend(prefix + b for b in dict.fromkeys(bases) if not re.search(r'[ァ-ヿ]', b))
        jp_base, jp_style = split_variant(jp)
        tw_base, tw_style = split_variant(names['tw'][0])
        if jp_style:
            aliases.append(jp_style + jp_base)
        if tw_style and not re.search(r'[ァ-ヿ]', tw_base):
            short_tw = {'运动服': '體', '礼服': '禮', '临战': '戰', '乐队': '樂',
                        '圣诞节': '聖', '温泉': '溫', '骑行': '騎', '女仆': '女僕'}.get(
                            variant, PREFIX[variant].split()[0])
            aliases.extend([tw_style + tw_base, short_tw + tw_base])
        short = EN_PREFIX.get(en_variant, en_variant)
        aliases.extend([short + en_base, short + '.' + en_base, en_variant + ' ' + en_base,
                        PREFIX[variant].split()[0] + en_base])
    aliases.extend(SPECIAL.get(key, '').split())
    seen = {name.casefold() for name in (cn, en, jp)}
    clean = []
    for alias in aliases:
        if alias and alias.casefold() not in seen:
            seen.add(alias.casefold())
            clean.append(alias)
    out = {'id': key, 'cn': cn, 'en': en, 'jp': jp, 'aliases': clean}
    out.update({k:v for k,v in obj.items() if k not in ['id', 'names']})
    out['released'] = flags
    if key in (10143, 10144):
        out['exclusive'] = 'shun-swimsuit'
    if key in (10098, 10099):
        out['exclusive'] = 'hoshino-armed'
    if key in NOTES:
        out['note'] = NOTES[key]
    if key in TEMP_NAMES and cn != official:
        out['unofficialName'] = True
        out['note'] = f'中文名为暂译，日文名为{jp}。'
    return out


def pack(data):
    return json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--refresh', action='store_true', help='Download fresh SchaleDB data into memory')
    group.add_argument('--from-dir', type=pathlib.Path, help='Read local config.json and LANG.json files')
    parser.add_argument('--check', action='store_true', help='Fail if generated catalog differs from checked-in data')
    args = parser.parse_args()
    source_path = ROOT / 'source.json'
    catalog_path = ROOT / 'catalog.json'
    refresh = args.refresh or args.from_dir is not None
    source = read_online(args.from_dir) if refresh else json.loads(source_path.read_text(encoding='utf-8'))
    news = json.loads((ROOT / 'cn-releases.json').read_text(encoding='utf-8'))
    corrections = {v['id']: v for v in news if v['date'] <= source['fetchedUTC']}
    results = [make_student(obj, corrections) for obj in source['rows']]
    content = '[\n' + ',\n'.join(map(pack, results)) + '\n]\n'
    if args.check:
        if content != catalog_path.read_text(encoding='utf-8'):
            raise SystemExit('Generated catalog differs')
    else:
        if refresh:
            header = pack({k:v for k,v in source.items() if k != 'rows'})[:-1]
            source_path.write_text(header + ',"rows":[\n' + ',\n'.join(map(pack, source['rows'])) + '\n]}\n', encoding='utf-8')
        catalog_path.write_text(content, encoding='utf-8')
    print(f"{source['fetchedUTC']} · {len(results)} students · {sum(r['slot']=='striker' for r in results)} strikers")


if __name__ == '__main__':
    main()
