"""Build an offline skill mechanics table from a local SchaleDB student export."""

import argparse
import json
import re
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent


def numeric(value):
    return int(value) if str(value).isdigit() else float(value)


def params(values):
    """Keep level-indexed numbers (including numbers absent from Effects).
    p = percentage points, s = seconds, x = multiplier, n = count, v = mixed.
    Repeated singletons are losslessly compressed. Null means absent at that level.
    """

    def tokenize(text):
        text = str(text).replace(",", "").replace("&times;", "×").strip()
        text = {"once": "1", "twice": "2", "one": "1", "two": "2"}.get(text, text)
        groups = re.findall(r"([-+]?\d+(?:\.\d+)?)([%s×]?)", text)
        return [[{"%": "p", "s": "s", "×": "x", "": "n"}[suffix], numeric(number)] for number, suffix in groups]

    values = [tokenize(i) for i in values]
    units = {unit for row in values for unit, _ in row}
    if len(units) == 1 and all(len(row) <= 1 for row in values):
        unit = next(iter(units))
        numbers = [row[0][1] if row else None for row in values]
        return [unit] + (numbers[:1] if numbers and all(a == numbers[0] for a in numbers) else numbers)
    if not units:
        return ["n", None]
    return ["v", *values]


def condition_choice(src):
    raw = src.get("Label", src.get("LabelTranslated", ""))
    info = {}
    key = src.get("Icon", "")
    if m := re.search(r"student/icon/(\d+)", key):
        info["member"] = int(m.group(1))
    elif m := re.search(r"buff/([\w]+)\.webp", key):
        info["status"] = m.group(1)
    if "Disabled" in src:
        info["disabled"] = src["Disabled"]
    if raw in ("setting_on", "setting_off"):
        info["enabled"] = raw == "setting_on" and not info.get("disabled")
    else:
        fields = re.findall(r"\d+(?:\.\d+)?", raw)
        if fields:
            info["min"] = numeric(fields[0])
            if not raw.endswith("+"):
                info["max"] = numeric(fields[-1])
    return info


def trigger(kind, **extra):
    return dict(kind=kind, **extra)


def with_timing(t, desc):
    if m := re.search(r"(\d+(?:\.\d+)?)s cooldown between activations", desc, re.IGNORECASE):
        t["cooldown"] = numeric(m.group(1))
    if t["kind"] in ("chance", "damaged") and (m := re.search(r"(\d+(?:\.\d+)?)% chance", desc)):
        t["chance"] = numeric(m.group(1)) / 100
    if t["kind"] == "interval":
        return t
    if re.search(r"once per battle", desc, re.IGNORECASE):
        t["limit"] = 1
    elif m := re.search(r"(?:up to|only) (\d+) times per battle", desc, re.IGNORECASE):
        t["limit"] = int(m.group(1))
    return t


def public_trigger(i, k, desc, child):
    gear = k == "GearPublic"
    if child:
        if i == 20063:
            return trigger("interval", every=12, first=0, anchor="summon")
        if i == 10100:
            return trigger("ex", scope="self", every=1, form=1)
        if i == 10062:
            return trigger("interval", every=35, first=0 if gear else 35, anchor="form")
    if i == 20060:
        return trigger("interval", every=30, anchor="ex")
    if m := re.match(r"Every (\d+)s\b", desc):
        return trigger("interval", every=int(m.group(1)))
    if m := re.match(r"Every (\d+) normal attacks", desc):
        return trigger("attacks", every=int(m.group(1)))
    if m := re.match(r"At the start of battle and every (\d+)s", desc):
        return trigger("interval", every=int(m.group(1)), first=0)
    if i in (10011, 20027, 10086, 20053, 10144):
        return trigger("start", first=0, limit=1)
    if i in (10004, 10134, 10154):
        return trigger("ammo", threshold=0, reload=True)
    if i == 16008:
        return trigger("ammo", threshold=3, consume=True)
    if i == 10099:
        return trigger("ammo", threshold=0, pool="fast")
    if i == 16020:
        return trigger("ammo", threshold=0, form=1)
    if i == 10136:
        return trigger("attacks", every=4, form=1, consume=True)
    if i in (10005, 13007, 13009, 16004, 10037, 10132):
        return trigger(
            "hp", scope="self", threshold=int(re.search(r"below (\d+)%", desc).group(1)) / 100, op="<"
        )
    if i in (10020, 10131):
        return trigger("hp", scope="ally", threshold=0.5, op="<")
    if i in (10009, 13002):
        return trigger("chance", event="attack", scope="self")
    if i in (10013, 13003):
        return trigger("kill", every=1, scope="self")
    if i in (10115, 10116, 10151):
        return trigger("kill", every=4 if i == 10115 else 8, scope="team")
    if i in (10050, 20044, 20050):
        return trigger("critical", every=200 if i == 20050 else 100, scope="team")
    if i in (10076, 20045):
        return trigger("ex", every=5 if i == 10076 else 7, scope="ally")
    if i in (10109, 20054, 20057, 10156):
        return trigger("ex", every=2 if i == 10109 else 1, scope="self")
    if i == 20051:
        return trigger("ex", every=1, scope="self", stack="CH0326_Public", min=5, consume=True)
    if i in (10073, 10117, 20052, 20058):
        return trigger(
            "stack", key=re.search(r"<s:([\w]+)", desc).group(1), every=4 if i == 20052 else 3, consume=True
        )
    if i in (10058, 10135, 10140, 10130):
        return trigger(
            "expire",
            key={10058: "AidAttitude", 10135: "SignalAugmenter", 10140: "TacticalShield", 10130: "AutoMode"}[i],
        )
    if i == 20047:
        return trigger("summon", after=24, requires="alive")
    if i == 20001 and gear:
        return trigger("interval", every=40)
    if i == 10015 and gear:
        return trigger("interval", every=25)
    if i == 10062 and gear:
        return trigger("interval", every=35, also="formEnd")
    raise ValueError(("Missing public trigger", i, k, child))


def sub_trigger(i, desc):
    if i >= 20000:
        return trigger("always", scope="team")
    if i in (
        10059,
        10072,
        10096,
        10099,
        10100,
        10105,
        10106,
        10111,
        10112,
        10115,
        10118,
        10121,
        10122,
        10125,
        10134,
        10138,
        10140,
        10142,
        10146,
        10148,
        10149,
        10152,
        10154,
        13013,
        16020,
    ):
        return trigger("always")
    if i in (10016, 13011, 10017, 16009, 10048, 10126):
        return trigger("team", **({"member": 13011 if i == 10016 else 10016} if i in (10016, 13011) else {}))
    if i in (10000, 10005, 10037, 10045, 10119, 10137, 10144):
        return trigger("ex", scope="self", every=1, window="action" if i != 10045 else "field")
    if i in (
        10003,
        13008,
        16001,
        10014,
        10015,
        10022,
        10025,
        10027,
        10028,
        10029,
        10030,
        10035,
        10038,
        10047,
        10058,
        10063,
        10067,
        10068,
        10069,
        10070,
        10094,
        10095,
        10104,
        10107,
        13014,
        10123,
        10127,
        10129,
        16018,
        10135,
        10139,
        16014,
    ):
        return trigger("ex", scope="self", every=1)
    if i in (10018, 16012, 10054):
        return trigger("skill", on=["ex", "ns"], scope="self", **({"hpBelow": 0.3} if i == 10054 else {}))
    if i in (16005, 10052, 10076, 10079, 10092):
        return trigger("ns", every=3 if i == 10092 else 1)
    if i in (10039, 10049, 10056, 13003):
        return trigger("reload", every=1)
    if i in (10013, 16002):
        return trigger("kill", every=1, scope="self")
    if i == 10031:
        return trigger("kill", every=6, scope="team")
    if i in (10010, 13001, 13002, 13006, 16006, 13012, 10101):
        return trigger("chance", event="attack", scope="self")
    if i in (10021, 10023, 10057, 10089, 10098, 13000, 10120, 10150, 10156, 10133, 16015):
        return trigger(
            "chance",
            event="hit",
            scope="self",
            **({10133: {"armor": "LightArmor"}, 16015: {"requires": "CH0220_Public"}}.get(i, {})),
        )
    if i in (10001, 10042):
        return trigger("hp", threshold=0.5 if i == 10001 else 0.3, op="<", scope="self")
    if i in (10002, 16004):
        return trigger("stationary", after=10 if i == 16004 else 0)
    if i in (
        10004,
        10006,
        10007,
        10009,
        10011,
        13004,
        13005,
        13007,
        16003,
        10019,
        10024,
        10026,
        16007,
        10033,
        10036,
        10041,
        10043,
        10044,
        10051,
        16010,
        16011,
        10061,
        10062,
        10065,
        10066,
        10077,
        10082,
        10084,
        10085,
        10091,
        10097,
        10103,
        10128,
        10131,
        16013,
        16019,
        10155,
    ):
        conditions = {
            10004: "targetUncovered",
            10006: "selfUncovered",
            10007: "marked",
            10009: "hpSelf",
            10011: "medium",
            13004: "large",
            13005: "cc",
            13007: "hpMissing",
            16003: "cc",
            10019: "debuff",
            10024: "debuff",
            10026: "medium",
            16007: "shielded",
            10033: "boss",
            10036: "medium",
            10041: "debuffCount",
            10043: "hpBelow30",
            10044: "form",
            10051: "debuff",
            16010: "distance",
            16011: "large",
            10061: "Unarmed",
            10062: "form",
            10065: "Dado",
            10077: "targetUncovered",
            10082: "CH0224_Public",
            10085: "CH0233_ExtraPassive",
            10091: "CH0220_Public",
            10097: "largeOrXL",
            10103: "Poison",
            10128: "debuff",
            10131: "CH0229_Ex",
            16013: "medium",
            16019: "HeavyArmor",
            10155: "medium",
        }
        return trigger(
            "hit",
            **({"requires": conditions[i]} if i in conditions else {}),
            **({"on": ["aa"]} if i in (10044, 10066, 10103) else {"on": ["ex"]} if i == 10062 else {}),
        )
    if i in (10086, 10093, 10130, 10136):
        return trigger("form", form=1)
    if i in (10032, 10124):
        return trigger("hit", every=3 if i == 10032 else 4, on=["ex"])
    if i in (10046, 10064, 10145):
        return trigger("critical", every=25 if i == 10046 else 200, scope="self" if i == 10046 else "team")
    if i in (10020, 10034, 10083, 10151):
        return trigger("interval", every={10020: 30, 10034: 35, 10083: 30, 10151: 50}[i])
    if i == 10102:
        return trigger("interval", every=4.5, charge=0.1, threshold=1, max=1)
    if i in (10075, 10090, 10109, 16017):
        return trigger("attacks", every={10075: 3, 10090: 55, 10109: 10, 16017: 12}[i])
    if i in (10078, 10110):
        return trigger("ex", scope="self", every=3)
    if i == 16008:
        return trigger("ex", scope="team", every=1)
    if i == 10073:
        return trigger("ex", scope="ally", every=2)
    if i == 10117:
        return trigger("ex", scope="ally", everyByLevel=[4] * 6 + [3] * 3 + [2])
    if i == 10153:
        return trigger("ex", scope="ally", every=1, role="DamageDealer", slot="striker")
    if i == 10074:
        return trigger("ex", scope="ally", every=1, charge=0.4, threshold=1, max=2)
    if i in (10081, 16016):
        return trigger("cost", scope="ally", every=1, max=50 if i == 10081 else 30)
    if i == 10050:
        return trigger("stack", key="Stamp", every=5, consume=True)
    if i == 10060:
        return trigger("hit", every=50)
    if i == 10071:
        return trigger("evade", every=50)
    if i == 10108:
        return trigger("healed", every=1, max=7)
    if i == 10088:
        return trigger("start", until="hit", restoreAfter=10)
    if i in (10055, 10113):
        return trigger("attack", replace=True)
    if i in (10141, 16000):
        return trigger("damaged")
    return trigger(
        "special",
        key={
            10008: "Fury",
            10012: "noCC",
            13009: "reloading",
            13010: "cover",
            10040: "cc",
            10053: "moveEnd",
            10080: "confusion",
            10087: "CH0231_ExtraPassive",
            10114: "cc",
            10116: "CH0259_ExtraPassive_01",
            10132: "shielded",
            10143: "CH0355_01_03_ExtraPassive",
            10147: "CH0345_ExtraPassive_01",
        }[i],
    )


def skill_trigger(i, k, desc, child):
    if k == "Normal":
        return trigger("attack")
    if k == "Ex":
        return trigger("manual")
    if k in ("Public", "GearPublic"):
        return with_timing(public_trigger(i, k, desc, child), desc)
    if child:
        return trigger("summon" if i != 10140 else "form")
    if k == "ExtraPassive":
        t = sub_trigger(i, desc)
        return t if i in (10131, 10100) else with_timing(t, desc)
    if k in ("Passive", "WeaponPassive"):
        return trigger("always")
    raise ValueError(("Unhandled skill", i, k))


# Only secondary effects with different timing from the parent skill are listed.
EFFECT_TRIGGERS = {
    (10059, "Public", 1): trigger("ns", every=3),
    (20001, "GearPublic", 2): trigger("start", first=0, limit=1),
    (10055, "GearPublic", 0): trigger("interval", every=60, first=60),
    (10055, "GearPublic", 1): trigger("interval", every=60, first=60),
    (23005, "GearPublic", 1): trigger(
        "hp", scope="ally", threshold=0.45, op="<=", limit=1, requires="Ayane_Original_GearPublic"
    ),
    (10048, "GearPublic", 2): trigger("ns", limit=3),
    (10063, "GearPublic", 1): trigger("kill", on=["ns"], scope="self", every=6),
    (10099, "ExtraPassive", 1): trigger("skill", on=["ex", "ns"], scope="self", nextAttack=True),
    (10105, "ExtraPassive", 0): trigger("stack", every=3, key="CH0273_ExtraPassive"),
    (10115, "ExtraPassive", 1): trigger("stack", every=3, key="CH0245_Public"),
    (10121, "ExtraPassive", 1): trigger("ex", every=2, scope="self"),
    (10137, "ExtraPassive", 2): trigger("healed", every=25),
    (10140, "ExtraPassive", 1): trigger("form", form=1),
    (10140, "ExtraPassive", 2): trigger("expire", key="TacticalShield", after=5),
    (10131, "ExtraPassive", 1): trigger("chance", event="hit", chance=0.3, cooldown=5, requires="CH0229_Ex"),
    (10150, "ExtraPassive", 1): trigger("attacks", every=1, form=1),
    (10146, "ExtraPassive", 1): trigger("ex", every=1, scope="self", armor="Unarmed"),
    (10149, "ExtraPassive", 2): trigger("ex", every=1, scope="self", role="DamageDealer"),
    (10152, "ExtraPassive", 0): trigger("ex", every=1, scope="self"),
    (10154, "ExtraPassive", 1): trigger("hp", threshold=0.5, scope="self", op=">="),
}

# Several source Duration fields hold only the last level. Store a separate vector
# when a skill parameter supplies the earlier durations. Indices below are 1-based.
DURATION_PARAM = {
    (13010, "Ex"): 2,
    (13007, "Public"): 1,
    (13007, "GearPublic"): 1,
    (10037, "Public"): 1,
    (16005, "Ex"): 2,
    (10065, "Public"): 2,
    (10065, "GearPublic"): 2,
    (10066, "Public"): 3,
    (10066, "GearPublic"): 4,
    (10077, "Public"): 2,
    (10079, "Public"): 3,
    (10079, "ExtraPassive"): 2,
    (10094, "ExtraPassive"): 1,
    (10107, "Public"): 2,
    (10117, "Public"): 2,
}

# Duration in seconds for conditions whose numeric effects alone omit it.
WINDOWS = {
    (10008, "Public", 1): 20,
    (10008, "GearPublic", 1): 20,
    (10011, "Ex", 0): 30,
    (23000, "Ex", 0): 20,
    (23000, "Ex", 1): 20,
    (13012, "Ex", 1): 20,
    (20004, "GearPublic", 1): 25,
    (10033, "Ex", 1): 10,
    (10040, "Ex", 0): 30,
    (10042, "Public", 0): 20,
    (10045, "Ex", 2): 50,
    (10051, "Ex", 0): 90,
    (10061, "Ex", 2): 30,
    (10082, "GearPublic", 0): 22,
    (20023, "Ex", 1): 15,
    (10086, "Ex", 0): 10,
    (10091, "Ex", 1): 40,
    (10092, "Ex", 2): 50,
    (16015, "Ex", 1): 30,
    (10093, "Ex", 0): 40,
    (10100, "Ex", 0): 40,
    (10101, "ExtraPassive", 0): 20,
    (10104, "Ex", 1): 15,
    (10104, "Ex", 2): 15,
    (10111, "Ex", 0): 70,
    (10120, "Ex", 1): 25,
    (10130, "Ex", 0): 10,
    (10136, "Ex", 0): 30,
    (10140, "Ex", 1): 10,
    (16020, "Ex", 2): 35,
    (10154, "Ex", 1): 10,
}

# Each group is an alternative. Values on a single effect are also alternatives,
# unlike repeated hit weights. Rules list lower thresholds in ascending order.
GROUPS = {
    (10015, "Ex"): ("energy", 0, 1, 2),
    (10041, "ExtraPassive"): ("debuffs", 1, 2, 3, 4, 5),
    (10047, "Ex"): ("cc", 0, 1),
    (20021, "Ex"): ("Holiday", *range(1, 16)),
    (10062, "ExtraPassive"): ("formCasts", 1, 2, 3),
    (10070, "Public"): ("debuffs", 3, 4, 5),
    (10081, "Ex"): ("Pray", 10, 20, 30, 40, 50),
    (20033, "Ex"): ("enemies", 1, 5, 10),
    (10091, "ExtraPassive"): ("CH0220_Public", 1, 2),
    (10092, "Public"): ("melodyTeam", *range(9)),
    (16016, "Public"): ("CH0275_Public", 0, 10, 20, 30),
    (10111, "Ex"): ("CH0280_Ex_02", 1, 2, 3, 4, 5),
    (20045, "Ex"): ("CH0257_Public", 0, 1),
    (20046, "Ex"): ("enemies", 1, 4, 7),
    (10125, "Ex"): ("CH0304_ExtraPassive", 0, 2),
    (20049, "Ex"): ("debuffs", 0, 2, 4),
    (16019, "Ex"): ("energy", 0, 1, 2),
    (10134, "Ex"): ("energy", 0, 1, 2),
    (10144, "Ex"): ("exCasts", 1, 2, 3, 4),
    (10153, "Ex"): ("CH0379_ExtraPassive", 0, 1, 2, 3, 4),
}

VALUE_KEYS = {
    (10015, "ExtraPassive"): ("energy", 0, 1, 2),
    (10016, "ExtraPassive"): ("member13011", 0, 1),
    (13011, "ExtraPassive"): ("member10016", 0, 1),
    (10017, "ExtraPassive"): ("redWinterOthers", 0, 1, 2, 3),
    (10025, "ExtraPassive"): ("sinceEx", 0, 20),
    (20017, "Ex"): ("arius", 0, 3),
    (16009, "GearPublic"): ("ninjutsuOthers", 0, 1, 2, 3),
    (16009, "ExtraPassive"): ("ninjutsuOthers", 0, 1, 2, 3),
    (10043, "Public"): ("nsCasts", 1, 2, 3),
    (10043, "GearPublic"): ("nsCasts", 1, 2, 3),
    (10048, "ExtraPassive"): ("ariusSquad", 2, 3, 4),
    (10056, "Ex"): ("Holiday", *range(1, 16)),
    (10056, "Public"): ("gift", 0, 1, 2),
    (10063, "ExtraPassive"): ("bomb", 0, 1, 2),
    (10083, "Public"): ("alliesHit", 1, 2, 3),
    (10091, "GearPublic"): ("targetMelody", 0, 1),
    (20038, "Public"): ("CH0271_Ex", 0, 1, 2, 3, 4),
    (16016, "Public"): ("CH0275_Public", 0, 10, 20, 30),
    (10116, "ExtraPassive"): ("CH0259_ExtraPassive_01", 1, 2, 3),
    (10120, "ExtraPassive"): ("CH0221_ExtraPassive", 0, 1, 2, 3, 4),
    (10124, "Public"): ("CH0291_ExtraPassive", 0, 1, 2, 3, 4),
    (10126, "ExtraPassive"): ("heavyStrikerOthers", 0, 1, 2, 3),
    (10127, "Ex"): ("CH0317_ExtraPassive", 0, 2),
    (16018, "ExtraPassive"): ("helmetSummons", 0, 2, 3),
    (20056, "Ex"): ("cleansed", 0, 1),
    (10139, "ExtraPassive"): ("CH0172_Ex", 1, 2, 3, 4, 5, 6),
    (10140, "ExtraPassive"): ("tacticalShield", 0, 1),
    (10143, "ExtraPassive"): ("growth", 1, 2, 3),
    (20060, "Public"): ("buddySameRole", 0, 1),
    (20060, "Ex"): ("CH0347_Ex_01", 0, 1),
    (10149, "ExtraPassive"): ("dealer", 0, 1),
}

# Form indices follow [base Ex, ...ExtraSkills of type Ex]. A transformed AA/NS
# can exist even if the EX card does not change. Durations are seconds.
FORM_RULES = {
    10011: {"aa": 1, "seconds": 30},
    10013: {"aa": 1, "reloadsByLevel": [1, 1, 1, 1, 2]},
    16005: {"aa": 1, "secondsByLevel": [20, 20, 25, 25, 30]},
    10044: {"aa": 1, "ammo": 100},
    10051: {"aa": 1, "ns": 1, "seconds": 90},
    10062: {"aa": 1, "ns": 1, "sequence": [1, 1, 1]},
    16014: {"mounted": 1},
    10086: {"sequence": [1, 2, 3], "seconds": 10, "refresh": True, "noAttack": True, "cancelOnCC": True},
    10093: {"aa": 1, "seconds": 40},
    10094: {"aa": 1, "reloads": 1},
    10100: {"aa": 1, "ns": 1, "seconds": 40},
    10109: {"cycle": [0, 0, 1]},
    10111: {"held": 1, "seconds": 70},
    10122: {"enemy": 3, "self": 1, "cancel": 2, "seconds": 30, "costs": [4, 4, 6, 6, 10]},
    16018: {"enemy": 1, "self": 2},
    10130: {"aa": 1, "seconds": 10},
    10134: {"enemy": 1, "self": 2},
    10136: {"aa": 1, "seconds": 30, "cancelOnNS": True},
    10140: {"noAttack": True, "seconds": 10, "requires": "tacticalShield"},
    16020: {"aa": 1, "seconds": 35},
    10143: {"sequence": [1], "seconds": 9},
    10145: {"sequence": [1, 1]},
    20060: {"held": 1},
    10149: {"aa": 1, "cycle": [0, 1]},
    10150: {"aa": 1, "reloads": 1},
    26017: {"summon": 1},
}


def convert_effect(i, k, j, raw, skill, desc, child):
    e = {key: v for key, v in raw.items() if key not in ("Icon", "StackLabel")}
    # Keep every original effect index, even when the lower skill levels have
    # neither a magnitude nor a dispel. A zero buff must not replace a live one.
    if k == "Ex":
        magnitude = e.get("Scale")
        if not magnitude and len(e.get("Value", [])) == 1:
            magnitude = e["Value"][0]
        if magnitude and magnitude[0] == 0 and any(magnitude):
            e["MinLevel"] = next(n for n, amount in enumerate(magnitude, 1) if amount)
        if e["Type"] == "Dispel" and i in (26000, 10069):
            e["MinLevel"] = 3 if i == 26000 else 5
        if i == 10069:
            e["Gate"] = {"targetIndices": [1, 2] if j == 1 else [0, 3]}
        if e["Type"] == "Damage" and i in (10002, 16006):
            e["Falloff"] = {"perTarget": 0.1}
            if i == 10002:
                e["Falloff"]["min"] = 0.3
    if i == 10034 and k == "GearPublic" and e["Type"] == "Regen":
        e["Gate"] = {"targetIndices": [0]}
    if (i, k, j) == (10036, "GearPublic", 0):
        e["Gate"] = {"targetIndices": [0]}
    if raw.get("Icon"):
        e["Status"] = raw["Icon"]
    if "StackLabel" in raw:
        e["StackLabel"] = [condition_choice(x) for x in raw["StackLabel"]]
    if not child and (i, k, j) in EFFECT_TRIGGERS:
        e["Trigger"] = EFFECT_TRIGGERS[i, k, j]
    if not child and (i, k, j) in WINDOWS:
        e["WindowMs"] = 1000 * WINDOWS[i, k, j]
    if (
        not child
        and (i, k) in DURATION_PARAM
        and e["Type"] in ("Regen", "Buff", "Special", "DamageDebuff", "Shield")
    ):
        p = skill["Parameters"][DURATION_PARAM[i, k] - 1]
        e["DurationByLevel"] = [round(float(v.removesuffix("s")) * 1000) for v in p]
    if e["Type"] == "Accumulation":
        e["CriticalCheck"] = "Never"
        e["RateByLevel"] = (
            [round(float(v.removesuffix("%")) * 100) for v in skill["Parameters"][1]] if i == 20023 else [10000]
        )
        e["BulletType"] = {10033: "Mystic", 20023: "Pierce", 10154: "Sonic"}[i]
    if e.get("Status") == "DamageByHit_Damaged" or e["Type"] in ("HealByHit", "TacticalShieldHealByHit"):
        if m := re.search(r"maximum of (\d+) times", desc):
            e["MaxHits"] = int(m.group(1))
        if e.get("Status") == "DamageByHit_Damaged":
            e["CriticalCheck"] = "Never"
    if i == 10140 and e["Type"] == "TacticalShield":
        # The Japanese profile specifies the two conversions omitted in English.
        e["HealOnEndByRemainingShield"] = 0.5
        e["ReplaceIncomingShieldByOwnHeal"] = 1
    if i == 10000 and k in ("Public", "GearPublic") and j == 1:
        e["Chance"] = 5000 if k == "Public" else 10000
    if i == 20003 and k == "Ex" and j == 1:
        e["ChanceByLevel"] = [round(float(v.removesuffix("%")) * 100) for v in skill["Parameters"][1]]
        e["ChanceBoost"] = {"key": "Mashiro_default_GearPublic", "perStack": 1250, "max": 2}
    if (i, k, j) == (10098, "Public", 0):
        e["MaxHits"] = 25
    if (i, k, j) == (13003, "ExtraPassive", 0):
        e["Uses"] = 1
    if (i, k, j) == (10053, "Public", 0):
        e["Gate"] = {"absent": "shielded"}
    if (i, k, j) == (10053, "Public", 1):
        e["Gate"] = {"present": "shielded"}
    if k == "Ex" and j == 1 and i in (10016, 13011):
        e["Gate"] = {"present": "member13011" if i == 10016 else "member10016"}
    if i == 20060 and k == "Public" and j in (2, 3):
        e["Gate"] = {"role": "Supporter", "buddySameRole": j == 3}
    if (i, k, j) == (16018, "Public", 1):
        e["Gate"] = {"minHelmetSummons": 2}
    if i == 16019 and k == "Ex":
        e["Gate"] = {"ally": e["Type"] in ("Dispel", "Heal")}
    if (i, k, j) == (20014, "GearPublic", 2):
        e["Gate"] = {"nonBoss": True}
    if (i, k, j) == (10058, "ExtraPassive", 0):
        e["Gate"] = {"absent": "AidAttitude"}
    if (i, k, j) == (10058, "ExtraPassive", 1):
        e["Gate"] = {"present": "AidAttitude"}
    if (i, k, j) == (10093, "GearPublic", 1):
        e["Gate"] = {"form": 1}
    if (i, k, j) == (10103, "Public", 1):
        e["Gate"] = {"present": "Poison"}
    if (i, k, j) == (10102, "Ex", 1):
        e["Gate"] = {"sameTargetHits": 5}
    if (i, k) == (26014, "Ex") and j >= 1:
        e["Gate"] = {"targetHpBelow": 0.2}
    if (i, k) == (10063, "Ex"):
        e["Gate"] = {"bomb": j}
    if (i, k, j) == (13014, "Ex", 1):
        e["Gate"] = {"present": "CH0302_Public"}
    if (i, k, j) == (10146, "ExtraPassive", 1):
        e["Gate"] = {"present": "CH0344_ExtraPassive"}
    if (i, k, j) == (20005, "GearPublic", 1):
        e["Gate"] = {"overlap": True}
    if (
        (k == "Ex" and i in (10097, 10101, 10118) and j == 1)
        or (child and i == 10062 and k == "Ex" and j == 2)
        or (i, k, j) == (10036, "GearPublic", 1)
    ):
        e["Gate"] = {"secondary": True}
    if (i, k, j) == (10083, "ExtraPassive", 1):
        e["Trigger"] = trigger("ex", every=1, scope="self", stack="CH0225_ExtraPassive", min=3, consume=True)
    if (i, k, j) == (10146, "Ex", 1):
        e["Gate"] = {"enemiesMax": 2}
    if (i, k, j) == (10146, "Ex", 2):
        e["Gate"] = {"enemiesMin": 3}
    return e


def annotate(i, k, raw, desc, out, child):
    """Facts that are explicit in the character sheet but absent from Effects."""
    if m := re.search(r"(highest|lowest) (Max HP|HP|Crit DMG|DEF|ATK)\b", desc):
        out["TargetRule"] = {"priority": m.group(1), "stat": m.group(2).replace(" ", "")}
    elif m := re.search(r"\b(nearest|furthest|closest)\b", desc):
        out["TargetRule"] = {"priority": m.group(1)}
    if "TargetRule" in out and (
        m := re.search(r"\b(\d+|two|three|four) (?:nearest |closest )?(?:allies|ally Strikers|enemies)\b", desc)
    ):
        word = m.group(1)
        out["TargetRule"]["count"] = int(word) if word.isdigit() else {"two": 2, "three": 3, "four": 4}[word]
    if "ignores enemy <b:Shield>" in desc:
        out["IgnoreShield"] = True
    if "consumes all remaining ammo" in desc.lower():
        out["SpendAmmo"] = "all"
    if re.search(r"reduced by 45% (?:per enemy hit|for each subsequent hit)", desc):
        out["Falloff"] = {"perTarget": 0.45, "min": 0.1, "includedInHits": True}
    if i == 10069 and k == "Ex":
        out["Bounce"] = {"targets": 4, "distinct": True, "excludeSelfFirst": True}
    if i == 26011 and k == "Public":
        out["TargetsByCast"] = [1, 2, 3]
    if i == 13013 and k == "ExtraPassive":
        out["AreaRadius"] = {"level": 7, "multiplier": 1.5, "source": "aa"}
    if (i, k) in {(13012, "GearPublic"), (10036, "GearPublic")}:
        out["Bounce"] = {"additional": 1}
    if i == 10063 and k in ("Public", "GearPublic"):
        out["Bounce"] = {"additional": 2}
    if i == 10034 and k == "GearPublic":
        out["Bounce"] = {"additional": 2, "excludeSelf": True}
    if k == "Ex" and i in (13007, 10100, 10141):
        out["HpCost"] = {
            "basis": "current" if i == 13007 else "max",
            "fraction": {13007: 0.257, 10100: 0.2, 10141: 0.068}[i],
        }
        if i != 13007:
            out["HpCost"]["nonlethal"] = True
    if i == 10105 and k == "Ex":
        out["Overheal"] = {"rate": 1, "maxHpCap": 0.5, "decayByHeal": 0.05, "period": 1}
    if i == 10148 and k == "Ex":
        out["LinkedDamage"] = {
            "source": "CH0346_ExtraPassive",
            "seconds": 15,
            "rate": 1.5,
            "capByHit": 1.2,
            "releaseOnRecast": True,
        }
    if i == 10148 and k == "ExtraPassive":
        out["TargetRule"].update(prefer="DamageDealer", slot="striker")
    if i == 10007 and k in ("Public", "GearPublic"):
        out["Mark"] = {"seconds": 15}
    if i == 20060 and k == "Public":
        out["Extended"] = {"status": "CH0347_Ex_01", "seconds": 25}
    if i == 10076 and k == "ExtraPassive":
        out["Trigger"]["perTarget"] = True
    if i == 10091 and k == "Ex":
        out["Stacks"] = {
            "key": "CH0220_Public",
            "max": 2,
            "byLevel": [int(re.search(r"\d+", v)[0]) for v in raw["Parameters"][1]],
        }
    if i == 10092 and k == "Ex":
        out["Stacks"] = {"key": "CH0220_Public", "max": 5, "gain": 5, "decayEvery": 10}
    if i == 10120 and k == "Ex":
        out["Stacks"] = {"key": "CH0220_Public", "max": 2, "gain": 2}
    if i == 10153 and k == "ExtraPassive":
        out["Stacks"] = {"key": "CH0379_ExtraPassive", "max": 4, "gain": 1}
    if i == 10050 and k in ("Public", "Ex"):
        out["Stacks"] = {"key": "Stamp", "max": 5, "gain": 1}
    if i == 10073 and k == "ExtraPassive":
        out["Stacks"] = {"key": "OldBook", "max": 3, "gain": 1}
    if i == 10117 and k == "ExtraPassive":
        out["Stacks"] = {"key": "CH0242_ExtraPassive_01", "max": 3, "gain": 1}
    if i == 10083 and k == "ExtraPassive":
        out["Stacks"] = {"key": "CH0225_ExtraPassive", "max": 3, "gain": 1}
    if i == 10031 and k == "ExtraPassive":
        out["Stacks"] = {"key": "Misdeed", "gain": 1, "capByLevel": [int(v) for v in raw["Parameters"][1]]}
    if i == 10105 and k in ("Public", "Ex") and "CH0273_ExtraPassive" in desc:
        out["Stacks"] = {"key": "CH0273_ExtraPassive", "gain": 1, "max": 3}
    if (i, k) == (20003, "GearPublic"):
        out["Stacks"] = {"key": "Mashiro_default_GearPublic", "gain": 1, "max": 2}
    if i == 10122 and k == "Ex" and child and raw.get("Selection") == "Enemy":
        out["RedrawIf"] = "form"


def convert_skill(i, k, raw, child=False):
    skip = {"Icon", "Name", "Desc", "Parameters", "ExtraSkills", "FormChange", "GroupLabel", "Effects"}
    out = {key: v for key, v in raw.items() if key not in skip}
    desc = re.sub("</?b>", "", raw.get("Desc", ""))
    out["Trigger"] = skill_trigger(i, k, desc, child)
    annotate(i, k, raw, desc, out, child)
    if k == "Ex" and not child and i in FORM_RULES:
        out["FormRule"] = FORM_RULES[i]
    if i == 10013 and k == "ExtraPassive":
        out["Trigger"]["chanceByLevel"] = [float(v.removesuffix("%")) / 100 for v in raw["Parameters"][0]]
        out["AmmoGain"] = 1
    if i == 10094 and k == "ExtraPassive":
        out["AmmoRefundSeconds"] = [float(v.removesuffix("s")) for v in raw["Parameters"][0]]
    if i == 10100 and k == "ExtraPassive":
        out["Survive"] = {"hpBelow": 0.01, "duration": 15, "cooldown": 90, "healTo": 1}
    if i == 10120 and k == "ExtraPassive":
        out["Counter"] = {
            "key": "CH0220_Public",
            "scope": "team",
            "every": 6,
            "gain": "CH0221_ExtraPassive",
            "max": 4,
        }
    if i in (10059, 10118, 10122) and k == "ExtraPassive":
        out["AlwaysCritical"] = True
    if i in (10074, 10102) and k == "Ex":
        out["RedrawCharges"] = 1
    if (i, k) == (10015, "GearPublic"):
        out["StartEnergy"] = 1
    if i in (10015, 16019) and k in ("Public", "GearPublic") and "EnergyBattery" in desc:
        out["Energy"] = {"gain": 1, "max": 2}
    if re.search("immediately reload|reloads immediately|immediately after.*reload", desc, re.IGNORECASE):
        out["Reload"] = True
    if re.search(r"immediately redraw|redraws the EX Skill immediately", desc, re.IGNORECASE):
        out["Redraw"] = True
    if raw.get("Parameters"):
        out["Params"] = [params(a) for a in raw["Parameters"]]
    if "GroupLabel" in raw:
        out["GroupLabel"] = {g: condition_choice(v) for g, v in raw["GroupLabel"].items()}
        out["GroupRule"] = list(GROUPS[(i, k)])
    if any(len(e.get("Value", [])) > 1 for e in raw["Effects"]):
        out["ValueRule"] = list(VALUE_KEYS[i, k])
    out["Effects"] = [convert_effect(i, k, j, e, raw, desc, child) for j, e in enumerate(raw["Effects"])]
    if "FormChange" in raw:
        out["FormChange"] = convert_skill(i, k, raw["FormChange"], True)
    if "ExtraSkills" in raw:
        out["ExtraSkills"] = [convert_skill(i, a["Type"], a, True) for a in raw["ExtraSkills"]]
    return out


def convert(source):
    data = {
        str(i): {k: convert_skill(int(i), k, v) for k, v in row["Skills"].items()} for i, row in source.items()
    }
    # Hiyori counts current Arius Squad members. Saori counts alumni too.
    # Use the source's alt mapping to identify Azusa in each costume.
    azusa = {10019, *source.get("10019", {}).get("FavorAlts", [])}
    filters = {
        "redWinterOthers": lambda r: r["School"] == "RedWinter",
        "ninjutsuOthers": lambda r: r["Club"] == "NinpoKenkyubu",
        "heavyStrikerOthers": lambda r: r["ArmorType"] == "HeavyArmor" and r["SquadType"] == "Main",
        "arius": lambda r: r["Club"] == "AriusSqud",
        "ariusSquad": lambda r: r["Club"] == "AriusSqud" or r["Id"] in azusa,
    }
    for i, row in data.items():
        for skill in row.values():
            key = skill.get("ValueRule", [None])[0]
            if key not in filters:
                continue
            skip = int(i) if key.endswith("Others") else None
            skill["TeamIds"] = sorted(r["Id"] for r in source.values() if r["Id"] != skip and filters[key](r))
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, nargs="?", default=HERE.parent / "research" / "students.json")
    parser.add_argument("-o", "--output", type=Path, default=HERE / "skills.json")
    args = parser.parse_args()
    data = convert(json.loads(args.source.read_text(encoding="utf-8")))
    text = json.dumps(data, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    text = text.replace("<", "\\u003c").replace(">", "\\u003e")
    for token in ["<", ">", ".webp", '"Icon"', '"Name"', '"Desc"', "&times;", "http://", "https://"]:
        if token in text:
            raise ValueError("Unexpected value: " + token)
    args.output.write_text(text + "\n", encoding="utf-8")
    print(len(data), "students,", len(text.encode("utf-8")), "bytes")
    for k in ("Public", "GearPublic", "ExtraPassive"):
        print(k, dict(Counter(s[k]["Trigger"]["kind"] for s in data.values() if k in s)))


if __name__ == "__main__":
    main()
