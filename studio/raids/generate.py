#!/usr/bin/env python3
"""Build offline Total Assault presets using numeric data and localized names."""

from argparse import ArgumentParser
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
from urllib.request import Request, urlopen

HERE = Path(__file__).resolve().parent
BUILD = 1798048359  # SchaleDB config.json build, 2026-12-23 UTC
BASE = "https://schaledb.com/data/"
HISTORY = "https://raw.githubusercontent.com/SchaleDB/SchaleDB/98fc5f8a15e20e90a3ceec33aeb23195e3d6dcb9/data/en/enemies.json"
# Raw file hashes guard against unintentionally mixing rolling data versions.
FILES = {
    "en-raids": "297190c1b2127c352e70a0f870df33528a1a781f9843070db71954f324e7fb35",
    "en-enemies": "16f0e462c6650808585a9dd4753a74f3e737d1d02139a9d0dbf1cd8c0e47f3ba",
    "cn-raids": "bb2052e5fbc349dbaf49a45fbe6ae44b58cab1f9d49746477f48116b218e8962",
    "zh-raids": "400c64b7bd535128f148fdff9fead5add286fd035b27e33c2f593bec3b7487a6",
    "jp-raids": "4ce27342ca62143be951ad093f49cf8d1ee77173773b07399e9b1b84cea69224",
    "old-enemies": "c533663f70e29109fc0b34e1effcac5e7dfa22f2951d72058ef575a3965611e1",
}
TERRAIN = {"Street": "urban", "Outdoor": "outdoor", "Indoor": "indoor"}
DIFFICULTY = ("NORMAL", "HARD", "VERYHARD", "HARDCORE", "EXTREME", "INSANE", "TORMENT", "LUNATIC")
LEVEL = (17, 25, 35, 50, 70, 80, 90, 90)
# Short titles for the selector, additional player terminology, and scope notes.
LABELS = {
    "binah": ("比纳", ["大蛇", "蛇", "比娜"], "血量触发点已列出。转场耗时与打断需按录像校准。"),
    "chesed": ("切赛德", ["球", "大球", "赫赛德"], "仅计核心血量。前置波次、清怪和开壳窗口需另设。"),
    "shirokuro": ("白黑", ["白黑双子", "小白小黑", "白与黑"], "按白、黑两段血量合计。未单独计算滚球、反弹与场地伤害。"),
    "hieronymus": ("希罗尼穆斯", ["主教", "教父"], "仅计本体。圣遗物单独受治疗，激活时点会改变输出。"),
    "kaiten": ("回转战队", ["寿司", "寿司战队", "KAITEN", "カイテンジャー"], "前半用绿战士代表五人共享血条，后半为机甲。多目标命中、护盾和部位破坏需另算。"),
    "perorodzilla": ("佩洛洛斯拉", ["大鸡", "鸡", "佩洛洛哥斯拉"], "仅计本体。小佩洛洛的倒地、伤害传递与召唤窗口需另算。"),
    "hod": ("霍德", ["大钟", "时钟", "豪德"], "仅计本体。前置塔与控制累积影响可输出窗口。"),
    "goz": ("格兹", ["大猫", "猫", "高兹"], "仅计真身。分身、列车与护盾判定需另算。"),
    "gregorius": ("格里高利", ["管风琴", "教皇", "格列高利"], "仅计本体。唱诗班传伤、管风琴和减益数量会改变输出。"),
    "hovercraft": ("气垫船", ["若藻", "泳装若藻", "水狐", "ワカモ"], "按若藻、气垫船两段血量合计。控制、导弹与引导装置需另算。"),
    "kurokage": ("黑影", ["猫鬼", "黑猫", "黑影猫鬼"], "仅计本体。分身传伤、威压与治疗影响需另算。"),
    "geburah": ("格武拉", ["雪地", "雪原", "盖布拉"], "仅计本体。加热器、冰块与温度机制需另算。"),
    "yesod": ("Yesod", ["耶索德", "耶瑟德", "耶索多"], "按本体和两轮右手合计。灯柱、分析层数与控制窗口需另算。"),
    "drumbarka": ("油桶蟹", ["螃蟹", "桶蟹", "铁桶蟹"], "总血条只计一次，换形态后更新本体防御。部位、属性伤害修正与破坏增益需另算。"),
    "nightmare": ("噩梦快车", ["噩梦列车", "恶梦急行", "列车"], "仅计核心。制动杆、车厢与杂兵机制需另算。"),
}


def check(condition, message):
    if not condition:
        raise ValueError(message)


def read_source(key, cache, research, download):
    """Read a pinned local file, or fetch it once on explicit request."""
    language, dataset = key.split("-")
    path = cache / (key + ".json")
    candidates = [path]
    if language == "en":
        candidates.insert(0, research / (dataset + ".json"))
    for candidate in candidates:
        if candidate.is_file():
            raw = candidate.read_bytes()
            if sha256(raw).hexdigest() == FILES[key]:
                return json.loads(raw)
    if not download:
        raise ValueError(f"{key} 缺少匹配快照，请检查数据目录或使用 --download")
    url = HISTORY if language == "old" else f"{BASE}{language}/{dataset}.json"
    request = Request(url, headers={"User-Agent": "BA-Raid-Preset-Builder/1.0", "Accept": "application/json"})
    with urlopen(request, timeout=45) as response:
        raw = response.read()
    digest = sha256(raw).hexdigest()
    check(digest == FILES[key], f"{url} 数据已更新为 {digest}，请先核对差异再更新快照")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(raw)
    return json.loads(raw)


def aliases_by_raid(raids, localizations):
    aliases = {}
    for raid in raids:
        key = raid["PathName"]
        names = [LABELS[key][0]]
        for localized in localizations:
            variant = localized[key]
            for field in ("Id", "PathName", "Terrain", "MaxDifficulty", "EnemyList", "BattleDuration"):
                check(variant[field] == raid[field], f"{key} 语言包数据不同步 {field}")
            names.append(variant["Name"])
        names.extend([raid["Name"], *LABELS[key][1]])
        aliases[key] = list(dict.fromkeys(names))
    return aliases


def select_targets(key, terrain, entities):
    """Return serial HP pools and an optional replacement for the same HP bar."""
    bosses = [unit for unit in entities if unit["Rank"] == "Boss"]

    def unique(prefix, group):
        found = [u for u in group if u["DevName"].startswith(prefix)]
        check(len(found) == 1, f"{key} 目标不唯一 {prefix}")
        return found[0]

    if key == "perorodzilla" and len(bosses) > 1:
        # INSANE lists two alternative maps. Never sum both bosses.
        tag = "Outdoor" if terrain == "Outdoor" else "default"
        return [unique("Perorozilla_" + tag + "_", bosses)], None
    if key == "kaiten":
        # All five Rangers share one HP pool. Take Green as single target.
        rangers = [u for u in entities if u["DevName"].startswith("Kaitenranger_")]
        check(len(rangers) == 5 and len({u["MaxHP1"] for u in rangers}) == 1,
              "战队血量结构发生变化")
        return [unique("Kaitenranger_Green_", rangers), unique("KaitenFxMk0_", bosses)], None
    if key == "drumbarka":
        return [unique("EN0022_TotalHP_", bosses)], unique("EN0022_Original_02_Street_", entities)
    serial = {
        "shirokuro": ("Shiro_", "Kuro_"),
        "hovercraft": ("Wakamo_", "HoverCraft_"),
        "yesod": ("EN0013_Street_", "EN0013_Original_RightHand01_", "EN0013_Original_RightHand02_"),
    }
    if key in serial:
        check(len(bosses) == len(serial[key]), f"{key} 分段数量变化")
        return [unique(prefix, bosses) for prefix in serial[key]], None
    check(len(bosses) == 1, f"{key} 需要核对多目标处理方式")
    return bosses, None


def scaled(unit, field, level):
    low, high = unit[field + "1"], unit[field + "100"]
    if low == high:
        return low
    # Only KAITEN's representative has level-dependent attack in this snapshot.
    check(unit.get("StatLevelUpType", "Standard") == "Standard", "非标准成长")
    factor = ((level - 1) * 10000 + 49) // 99
    return low + ((high - low) * factor + 5000) // 10000


def properties(unit, level):
    milliseconds = unit.get("GroggyTime", 0)
    return {
        "def": scaled(unit, "DefensePower", level),
        "attack": scaled(unit, "AttackPower", level),
        "evade": unit["DodgePoint"],
        "critRes": unit.get("CriticalResistPoint", 100),
        "critDmgRes": unit.get("CriticalDamageResistRate", 5000),
        "damagedRatio": unit.get("DamagedRatio", 10000),
        "groggy": unit.get("GroggyGauge", 0),
        "groggyTime": milliseconds / 1000 if milliseconds % 1000 else milliseconds // 1000,
    }


def legacy_binah(unit, historical):
    # The historical snapshot has no PhaseChange. Use season 67 INSANE
    # thresholds only. EXTREME lacks comparable evidence.
    old = historical[unit["Id"]]
    china = unit["ServerData"]["Cn"]
    check(all(old[k] == v for k, v in china.items()), "旧比纳数值与国服覆盖值不符")
    result = deepcopy(unit)
    result.update(old)
    result["PhaseChange"] = (
        [{"Trigger": "HPUnder", "Argument": x} for x in (4_000_000, 1_500_000)]
        if unit["Id"] == 7300600 else []
    )
    return result


def make_row(raid, idx, terrain, units, aliases, historical=None):
    key = raid["PathName"]
    title, _, note = LABELS[key]
    mode = "legacy" if historical is not None else "jp"
    difficulty, level = DIFFICULTY[idx], LEVEL[idx]
    slug = f"{key}-{difficulty.lower()}-{TERRAIN[terrain]}"
    targets, replacement = select_targets(key, terrain, units)
    if historical is not None:
        check(key == "binah" and idx in (4, 5), "未支持的历史版本")
        targets = [legacy_binah(targets[0], historical)]
        slug += "-legacy"
        note = "旧版 600 万血。缺少转场阈值，需手动补充。"
        if idx == 5:
            note = "旧版 700 万血。转场按日服第 67 期的 400 万和 150 万，耗时需按录像校准。"
            if terrain == "Street":
                note += "市街战沿用室外战阈值。"
    elif key in ("goz", "gregorius", "kaiten") and idx < 7:
        note += {"goz": "国服表中暴击抵抗为 500。", "gregorius": "国服回避值有差异。",
                 "kaiten": "国服红、黑战士回避值有差异。"}[key]
    elif key == "nightmare" and terrain == "Street":
        note += "市街地为数据表可选场地，未在该快照总力战赛季记录中找到。"
    if key == "kaiten" and idx == 4:
        # Wiki TA 70 and Grand Assault 29 record the shared HP as 5 M. The
        # selected enemy's own 4 M in Enemies cannot describe this shared bar.
        check(targets[0]["MaxHP1"] == 4_000_000, "请复核回转战队 EX 前半血量")
        targets[0] = {**targets[0], "MaxHP1": 5_000_000, "MaxHP100": 5_000_000}
        note += "前半按第 70 期共享血条 500 万，敌人个体表为 400 万。"
    bullet = raid["BulletTypeInsane"] if idx >= 5 else raid["BulletType"]
    selected = [*targets] + ([replacement] if replacement else [])
    for target in selected:
        check(target["BulletType"] == bullet and target["ArmorType"] == raid["ArmorType"],
              f"{slug} 目标属性不同，需单独处理")
        check(target["MaxHP1"] == target["MaxHP100"], f"{slug} 血量随等级变化")
    hp = sum(u["MaxHP1"] for u in targets)
    boss = {
        "id": slug, "name": title, "level": level, "hp": hp,
        "armor": raid["ArmorType"], "bullet": bullet,
        **properties(targets[0], level), "mechanic": key, "note": note,
    }
    phases = []
    remaining = hp
    for index, target in enumerate(targets):
        if index:
            phases.append({"hp": remaining, "warn": 0, "move": 0, **properties(target, level)})
        remaining -= target["MaxHP1"]
        for entry in target.get("PhaseChange", []):
            check(entry["Trigger"] == "HPUnder", f"{slug} 出现非血量触发")
            threshold = entry["Argument"]
            check(0 < threshold < target["MaxHP1"], f"{slug} 触发血量错误")
            phase = {"hp": remaining + threshold, "warn": 0, "move": 0}
            if replacement:
                # A form switch shares the same total HP & groggy bar.
                second = properties(replacement, level)
                phase.update({k: v for k, v in second.items() if k not in ("groggy", "groggyTime")})
            phases.append(phase)
    if replacement:
        check(len(phases) == 1 and replacement["MaxHP1"] == hp, "油桶蟹形态变化")
    if phases:
        boss["phases"] = phases
    return {
        "stage": title, "difficulty": difficulty, "terrain": TERRAIN[terrain],
        "duration": raid["BattleDuration"][idx], "version": mode, "boss": boss,
        "aliases": aliases, "source": [u["Id"] for u in selected],
    }


def generate(source):
    raids = source("en-raids")["Raid"]
    check(set(r["PathName"] for r in raids) == set(LABELS), "新增或缺少总力战")
    enemies = source("en-enemies")["Enemies"]
    historical = {v["Id"]: v for v in source("old-enemies") if v["Id"] in (7300500, 7300600)}
    localization = [{r["PathName"]: r for r in source(lang + "-raids")["Raid"]}
                    for lang in ("cn", "zh", "jp")]
    aliases = aliases_by_raid(raids, localization)
    result = []
    for raid in raids:
        key = raid["PathName"]
        check(raid["IsReleased"][0] and len(raid["EnemyList"]) == raid["MaxDifficulty"][0] + 1,
              f"{key} 日版难度索引有变动")
        for idx, ids in enumerate(raid["EnemyList"]):
            units = [enemies[str(i)] for i in ids]
            for terrain in raid["Terrain"]:
                result.append(make_row(raid, idx, terrain, units, aliases[key]))
                if key == "binah" and idx in (4, 5):
                    result.append(make_row(raid, idx, terrain, units, aliases[key], historical))
    return result


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=HERE / ".cache")
    parser.add_argument("--research", type=Path, default=HERE.parent / "research")
    parser.add_argument("--out", type=Path, default=HERE / "raids.json")
    parser.add_argument("--download", action="store_true", help="下载缺失的公开快照并核验校验和")
    parser.add_argument("--verify", action="store_true", help="重新构建并比对文件，不写入")
    args = parser.parse_args()
    result = generate(lambda key: read_source(key, args.cache, args.research, args.download))
    # One record per line keeps review diffs small and the site payload compact.
    payload = "[\n" + ",\n".join(json.dumps(x, ensure_ascii=False, separators=(",", ":"))
                              for x in result) + "\n]\n"
    if args.verify:
        check(payload.encode() == args.out.read_bytes(), "预设与原始快照重建结果不符")
    else:
        args.out.write_bytes(payload.encode())
    print(f"{len(LABELS)} groups, {len(result)} presets, sha256 {sha256(payload.encode()).hexdigest()}")


if __name__ == "__main__":
    main()
