"""Construct planning facts from a Schale DB English students.json export."""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT = HERE.parent / "research" / "students.json"
SOURCE = "https://schaledb.com/student/"
TEAM = {20020, 20025, 20027, 20039, 20046, 20053, 20054, 20060}
OPENING = {20027, 20053}
HALF = {10035, 10110, 20022, 20055}
PASSIVE = {10017: "redWinter", 10126: "heavyStriker", 10140: None}
TEMP = {10003: "ss", 10045: "ss", 10104: "ss", 10110: "ex", 10129: "ss", 10145: "ex", 20063: "ex"}
FIXED_WINDOWS = {
    10041: ("持续伤害区", "other", 48),
    10042: ("范围持续治疗", "other", 30),
    10051: ("炮台强化", "other", 90),
    10120: ("范围持续治疗", "other", 24),
    10131: ("自身追击状态", "other", 30),
    10132: ("掩护状态上限", "other", 40),
    10136: ("精确瞄准上限", "other", 30),
    10148: ("个人伤害蓄积", "damage", 15),
    10154: ("振动伤害蓄积", "damage", 10),
    13001: ("持续伤害区", "other", 10),
    20002: ("持续伤害区", "other", 8),
    20006: ("持续伤害区", "other", 20),
    20010: ("召唤上限时长", "other", 32),
    20019: ("地雷上限时长", "other", 90),
    20031: ("范围持续治疗", "other", 30),
    23007: ("范围持续治疗", "other", 8),
    10033: ("神秘伤害蓄积", "damage", 10),
    10086: ("集中射击", "other", 10),
    10104: ("寒冷中毒强化", "damage", 15),
    10111: ("锁定对手", "other", 70),
    10143: ("换牌状态", "other", 9),
    20023: ("贯穿伤害蓄积", "damage", 15),
}

def lag(item):
    return {"lag": item["ApplyFrame"] / 30} if "ApplyFrame" in item else {}

def one(skill, key, value):
    found = [e for e in skill["Effects"] if e.get(key) == value]
    assert len(found) == 1, (key, value, skill["Name"])
    return found[0]

def fees(index, skills):
    ss, ns, ex = (skills[name] for name in ("ExtraPassive", "Public", "Ex"))
    out = {}

    def put(name, values):
        out[name] = values[-1]
        out[name + "ByLevel"] = values

    if index in TEAM:
        e = one(ss, "Stat", "RegenCost_Coefficient")
        assert e["Channel"] == 330 and set(e["Target"]) == {"Self", "AllyMain", "AllySupport"}
        put("teamRegen", [v / 10000 for v in e["Value"][0]])
    if index in OPENING:
        e = one(ns, "Type", "CostChange")
        assert e["Scale"] == [-1] * 10 and e["Uses"] == 1
        out.update(firstOthers=1, firstLag=e["ApplyFrame"] / 30)
    if index in (10011, 10144):
        key = "initial" if index == 10011 else "initialPerMember"
        values = [float(v) for v in ns["Parameters"][0]]
        scale = one(ns, "Type", "AddCost")["Scale"]
        assert len(scale) == len(values) == 10
        assert all(abs(a - b / 10000) < 0.1 for a, b in zip(values, scale))
        put(key, values)
        # Preserve the unrounded source units for comparison without silently
        # replacing the displayed-value convention used by the planner.
        put(key + "Scale", scale)
        if index == 10144:
            out.update(initialLimit=6, initialExclusive=True)
    if index in HALF:
        e = one(ex, "Type", "CostChange")
        assert e["ValueType"] == "Coefficient" and e["Scale"] == [-5000] * 5
        uses = [e["Uses"]] * 5
        if index == 10110:
            uses = [{"one": 1, "two": 2}[v] for v in ex["Parameters"][0]]
        assert e["Uses"] == uses[-1]
        put("half", uses)
        out.update(lag(e))
    if index in PASSIVE:
        e = next(e for e in ss["Effects"] if e.get("Stat") == "RegenCost_Base" and "Duration" not in e)
        rows = e["Value"]
        put("passive", rows[0])
        field = PASSIVE[index]
        if field:
            step = [v - u for v, u in zip(rows[1], rows[0])]
            assert all(row[-1] == rows[0][-1] + n * step[-1] for n, row in enumerate(rows))
            out["passiveByCount"] = rows
            out["passiveLimit"] = len(rows) - 1
            put(field, step)
    if index in TEMP:
        source = TEMP[index]
        e = one(ss if source == "ss" else ex, "Stat", "RegenCost_Base")
        assert e["Target"] == ["Self"]
        put("bonus", e["Value"][0])
        # Hoshino's SS follows her EX. The aura frame is a proxy for onset.
        anchor = one(ex, "Stat", "AttackPower_Coefficient") if index == 10045 else e
        assert "lag" not in out or out["lag"] == lag(anchor)["lag"]
        out.update(bonusSkill=source, duration=anchor["Duration"] / 1000, **lag(anchor))
        if index in (10110, 10129, 10145, 20063):
            out["extendBonus"] = True
    if index == 10145:
        reduction = one(ex, "Type", "CostChange")
        assert reduction["Target"] == ["AllyMain"] and reduction["Scale"] == [-1] * 5
        assert reduction["Uses"] == 1 and "3 nearest" in ex["Desc"]
        out.update(nearestOthers=1, nearestLimit=3, nearestLag=reduction["ApplyFrame"] / 30)
        second = ex["ExtraSkills"][0]
        assert second["Cost"] == [0] * 5
        pulse = one(second, "Stat", "RegenCost_Base")
        values = pulse["Value"][0]
        # ExtraSkills has no ApplyFrame. The 37F estimate comes from a separate
        # JP player's 30 Hz timings for both forms, linked in README.md.
        out["form1"] = dict(bonus=values[-1], bonusByLevel=values, bonusSkill="ex",
                            duration=pulse["Duration"] / 1000, extendBonus=True, lag=37 / 30)
    if index == 10109:
        pulse = one(ns, "Stat", "RegenCost_Base")
        assert "twice" in ns["Desc"] and pulse["Target"] == ["Self"]
        assert ex["Cost"] == [5] * 5 and ex["ExtraSkills"][0]["Cost"] == [3] * 5
        values = pulse["Value"][0]
        # NS frame 92 is relative to NS start. Do not use it as EX-relative lag.
        out["onSecondBase"] = dict(bonus=values[-1], bonusByLevel=values, bonusSkill="ns",
                                   duration=pulse["Duration"] / 1000, nsLag=pulse["ApplyFrame"] / 30)
    return out

# One choice per card form, starting with zero (base EX). Cards with several
# possible forms chosen by target also expose targetOptions. Secondary effects
# must not change the primary targeting mode.
FORMS = {
    10062: ("self", "enemy"),
    10086: ("self", "area", "area", "area"),
    10109: ("enemy", "enemy"),
    10111: ("enemy", "enemy"),
    10122: ("enemy", "self", "self", "enemy"),
    10134: ("enemy", "enemy", "self"),
    10143: ("enemy", "enemy"),
    10145: ("team", "self"),
    10149: ("other", "other"),
    16014: ("area", "area"),
    16018: ("enemy", "enemy", "self"),
    20060: ("ally", "team"),
    26017: ("enemy", "none"),
}
HEAL = {10050, 10069, 10105, 10131, 10147, 20053, 20058, 23002, 26000, 26013}
CLEANSE = {10138, 10139, 20056, 23008}
# Movement recipient is distinct from the point a player chooses.
MOVE = {
    "self": {10014, 10026, 10058, 10098, 10132, 16001, 16017},
    "allies": {10034, 10053, 10073, 16002, 16016, 20030, 20032, 23001, 26008},
    "enemies": {20052, 26002},
    "both": {20038},
    "nearest": {26003},
}
# Exact EX effect rows only. The note explains conditions that depend on the
# encounter, hit order or another skill. No direct damage timing is inferred.
CC_LABELS = {"Confusion": "混乱", "Stunned": "眩晕", "Fear": "恐惧", "Provoke": "嘲讽"}
LABELS = {"burn": "Burn", "chill": "Chill", "poison": "Poison", "cheer": "Cheerleading", "mark": "DamageByHit_Damaged"}


def targeting(index, ex, rule):
    target = rule["target"]
    if target in ("ally", "other"):
        rule["priority"] = ("heal" if index in HEAL else "cleanse" if index in CLEANSE
                            else "copy" if index == 20041 else "attack")
    if index == 20060:
        rule["targetCount"] = 2
    if index in (10122, 10134, 16018, 16019):
        rule["targetOptions"] = ["enemy", "other" if index == 16019 else "self"]
    for mode, members in MOVE.items():
        if index in members:
            rule["movement"] = mode
    if index == 26003:
        rule["priority"] = "heal"
    extras = [e for e in ex.get("ExtraSkills", []) if "Cost" in e]
    assert bool(extras) == (index in FORMS), ("Check new EX form", index)
    if extras:
        assert FORMS[index][0] == target and len(FORMS[index]) == 1 + len(extras)
        rule["formTargets"] = list(FORMS[index])
        if index == 10086:
            assert "10s" in ex["Desc"] and "Ends concentrated firing" in extras[2]["Desc"]
            rule["stance"] = dict(startForm=0, duration=10, refreshForms=[1, 2], endForms=[3], cancelOnCC=True)
            rule["effects"][0]["recipient"] = "self"
        elif index == 10122:
            rule["stance"] = dict(startForm=1, duration=30, refreshForms=[], endForms=[2])
        elif index == 10143:
            rule["stance"] = dict(startForm=0, duration=9, refreshForms=[], endForms=[1])
        extra_windows = {}
        for n, variant in enumerate(extras, start=1):
            item = []
            spec = {(10109, 1): "1:mark", (10149, 1): "0:basic", (16018, 1): "1:cc",
                    (16018, 2): "0:summon", (20060, 1): "0:cd"}.get((index, n))
            if spec:
                item.append(select_window(variant, spec))
            if index == 10122 and n == 1:
                assert "30s" in variant["Desc"]
                item.append(dict(label="速射姿态", kind="other", duration=30, recipient="self"))
            if index == 10086 and n in (1, 2):
                assert "duration of concentrated firing stance to 10s" in variant["Desc"]
                item.append(dict(**rule["effects"][0], refresh=True))
            extra_windows[str(n)] = item
        rule["formEffects"] = extra_windows


def select_window(ex, spec):
    index, tag = spec.split(":")
    e = ex["Effects"][int(index)]
    label, kind, key = TYPES[tag]
    assert key == e.get("Stat") or key == e["Type"], (spec, ex["Name"])
    if tag in LABELS:
        assert e["Icon"] == LABELS[tag]
    levels = None
    if tag in ("focus", "debt"):
        assert len(set(e["Scale"])) == 1
        ms = e["Scale"][0]
    elif tag == "cc":
        assert 0 < e["Chance"] <= 10000 and len(e["Scale"]) == 5
        ms = e["Scale"][-1]
        levels = [x/1000 for x in e["Scale"]]
        label = CC_LABELS[e["Icon"]]
    elif e.get("BuffType") == "Aura" and not e.get("Duration"):
        assert "20s" in ex["Desc"]
        ms = 20000
    else:
        ms = e["Duration"]
    out = dict(label=label, kind=kind, duration=ms / 1000, **lag(e))
    if e.get("Period"):
        out["period"] = e["Period"] / 1000
    if levels:
        out["durationByLevel"] = levels
    if e.get("Target") == ["Self"]:
        out["recipient"] = "self"
    elif e.get("Target") == ["Enemy"] or e["Type"] in ("DamageDebuff", "CrowdControl", "ConcentratedTarget"):
        out["recipient"] = "enemy"
    elif e.get("Target") == ["AllySupport"]:
        out["recipient"] = "back"
    if e["Type"] == "Buff":
        out["group"] = f'ex{e["Channel"]}'
        # Status polarity is independent of the target selected on the card.
        harmful = out.get("recipient") == "enemy" or tag in ("spddown", "rangedown", "atkdown")
        out["extensionKind"] = "debuff" if harmful else "buff"
        rows = e.get("Value", [])
        if len(rows) == 1 and len(rows[0]) == 5 and not e.get("Restrictions"):
            if tag == "pen":
                out["flatByLevel"] = rows[0]
            else:
                out["pctByLevel"] = [v / 100 for v in rows[0]]
            if 0 in rows[0]:
                out["durationByLevel"] = [out["duration"] if val else 0 for val in rows[0]]
        if e.get("BuffType") == "Aura":
            out["areaOnly"] = True
    elif tag in ("shield", "debt"):
        out["extensionKind"] = "buff"
    if tag == "cc":
        out["control"] = True
    if e.get("Condition", {}).get("Parameter") == "ArmorType":
        out["armor"] = e["Condition"]["Value"]
    if tag == "weak" or (tag == "def" and len(e.get("Restrictions", [])) == 1
                         and e["Restrictions"][0]["Operand"] == "Equal"):
        out["armor"] = e["Restrictions"][0]["Value"]
    if "durationByLevel" in out and out["durationByLevel"][0] == 0:
        out["minEx"] = next(i + 1 for i, t in enumerate(out["durationByLevel"]) if t)
    return out


# These facts do not constitute unconditional fee changes. A separate simulator
# must first prove that the trigger occurred (NS, gear, hit count, etc.).
SELF_REDUCTIONS = {
    10048: ("GearPublic", "ns", {"interval": 25, "limit": 3}),
    10063: ("GearPublic", "nsDefeats", {"interval": 30, "count": 6}),
    10090: ("ExtraPassive", "attacks", {"count": 55}),
    10115: ("ExtraPassive", "nsStacks", {"count": 3, "killsPerStack": 4, "cooldown": 10}),
    10137: ("ExtraPassive", "healedDuringEx", {"count": 25}),
    13007: ("GearPublic", "hpBelow", {"threshold": 0.2, "limit": 1}),
    20015: ("GearPublic", "ns", {"interval": 40, "limit": 3, "byActivation": [1, 2, 3]}),
    26004: ("GearPublic", "ns", {"interval": 35}),
}
TEAM_REDUCTIONS = {
    10050: ("stamps", {"count": 5, "perEx": 1, "perNs": 1, "critsToTriggerNs": 100}),
    10083: ("exWithStacks", {"count": 3, "interval": 30}),
    10105: ("exStacks", {"count": 3, "perEx": 1}),
}
EXTRA_SPEND = {10118: (2, 25), 16011: (2, 30), 20026: (3, 35), 20040: (3, 35)}
MEASURED = {
    10108: {"defenseDown": 59},
    10135: {"manualField": 73, "autoField": 60},
    10139: {"cleanse": 63, "areaBuff": 89},
    10145: {"form0Regen": 37, "form1Regen": 37},
    10149: {"form0Buff": 48, "form1Buff": 60},
    20027: {"defenseDown": 46, "attackHit": 51},
    20039: {"exBuff": 50},
    20041: {"attackUp": 114, "copyReady": 115, "autoReady": 116},
    20048: {"exBuff": 81},
    20051: {"summon": 85},
    20053: {"heal": 63},
    20054: {"summon": 30},
    20060: {"form1Buff": 60, "form1FlowerBuff": 54},
    20064: {"exBuff": 102},
}


def conditional_fee(index, skills):
    ss, ns, ex = (skills[name] for name in ("ExtraPassive", "Public", "Ex"))
    if index in SELF_REDUCTIONS or index in TEAM_REDUCTIONS:
        if index in SELF_REDUCTIONS:
            slot, when, conditions = SELF_REDUCTIONS[index]
            scope = "self"
        else:
            when, conditions = TEAM_REDUCTIONS[index]
            slot, scope = "ExtraPassive", "otherMembers"
        skill = skills[slot]
        event = dict(kind="flat", target=scope, skill="ns" if slot == "GearPublic" else "ss",
                     when=when, uses=1, **conditions)
        if slot == "GearPublic":
            event["requiresItem"] = 2
        if index == 20015:
            assert "4 or more" in skill["Desc"]
        elif index == 10090:
            assert "55 normal attacks" in skill["Desc"] and "<b>3</b>" in skill["Desc"]
            event["value"] = 3
        else:
            effect = one(skill, "Type", "CostChange")
            event["uses"] = effect["Uses"]
            values = [-n for n in effect["Scale"]]
            if index in (10048, 10115):
                # The exported Scale is a constant -1 for these two. The skill's
                # level table and separate Japanese descriptions agree on 2/3.
                values = [int(v) for v in skill["Parameters"][1]]
            event["value"] = values[-1]
            if len(set(values)) > 1:
                event["byLevel"] = values
            if "ApplyFrame" in effect:
                # Relative to this NS, not the trigger or the preceding EX.
                assert slot == "GearPublic"
                event["nsLag"] = effect["ApplyFrame"] / 30
        return event
    if index in (10028, 10031, 10116):
        if index == 10028:
            skill = skills["GearPublic"]
            event = dict(kind="gain", skill="ns", when="ns", interval=35, requiresItem=2)
            param = 1
        elif index == 10031:
            skill = ex
            event = dict(kind="gain", skill="ex", when="consumeStacks", killsPerStack=6,
                         maxStacksBySs=[int(v) for v in ss["Parameters"][1]])
            param = 0
        else:
            skill = ns
            event = dict(kind="gain", skill="ns", when="defeats", count=8, limit=3)
            param = 0
        values = [float(v) for v in skill["Parameters"][param]]
        raw = one(skill, "Type", "AddCost")["Scale"]
        assert all(abs(a - b / 10000) < 0.1 for a, b in zip(values, raw))
        return dict(**event, value=values[-1], byLevel=values, scaleByLevel=raw)
    if index in (10071, 10121, 10140):
        when, condition = {
            10071: ("evades", {"count": 50}),
            10121: ("everyEx", {"count": 2}),
            10140: ("tacticalShield", {"endOnBreak": True}),
        }[index]
        effect, = [e for e in ss["Effects"] if e.get("Stat") == "RegenCost_Base" and "Duration" in e]
        values = effect["Value"][-1]
        return dict(kind="regen", when=when, skill="ss", target="self", duration=effect["Duration"]/1000,
                    value=values[-1], byLevel=values, **condition)
    if index == 10117:
        effect = one(ex, "Type", "ExtraCostChange")
        values = [-v for v in effect["Scale"]]
        return dict(kind="extraCut", when="ex", skill="ex", target="other", value=values[-1],
                    byLevel=values, uses=effect["Uses"], **lag(effect))
    if index in EXTRA_SPEND:
        cap, pct = EXTRA_SPEND[index]
        assert f"<b>{cap}</b> additional" in ex["Desc"] and f"{pct}%" in ex["Desc"]
        return dict(kind="extraSpend", when="ex", skill="ex", limit=cap, pctPerUnit=pct)
    if index in (20048, 20064):
        effect = one(ex, "Type", "CostOverload")
        assert len(set(effect["Scale"])) == 1
        return dict(kind="overdraft", when="fullTeamAlive", skill="ex", target="ally",
                    floor=-5, duration=effect["Scale"][-1]/1000, extend=True)
    return None


def classify(index, skills, rule):
    ex = skills["Ex"]
    tags = []
    if len(set(ex["Cost"])) > 1:
        tags.append("exLevel")
    fields = {
        "teamRegen": "teamRegen", "initial": "openingGain", "initialPerMember": "openingGain",
        "firstOthers": "openingCut", "passive": "passiveRegen", "half": "half",
        "bonus": "timedRegen", "onSecondBase": "timedRegen", "nearestOthers": "frontCut",
    }
    tags.extend(tag for key, tag in fields.items() if key in rule.get("fee", {}))
    event = conditional_fee(index, skills)
    if event:
        rule["conditionalFee"] = event
        if event["kind"] == "flat":
            tags.append("selfCut" if event["target"] == "self" else "teamCut")
        else:
            tags.append({"gain": "triggerGain", "regen": "triggerRegen"}.get(event["kind"], event["kind"]))
    if index == 20041:
        tags.append("copy")
        rule["copyCost"] = dict(baseReduction=1, floor=0, uses=1)
    if index in (10081, 16016, 20060):
        tags.append("spentStacks")
        if index == 20060:
            assert "3 <s:CH0347_Ex_02>" in ex["Desc"] and "gaining 12" in ex["Desc"]
            rule["spentStacks"] = dict(fromMembers="buddies", perPaidEx=3, cap=12, permanentAtCap=True)
        else:
            cap = 50 if index == 10081 else 30
            desc = skills["ExtraPassive"]["Desc"]
            assert "each unit of skill cost consumed by allies except self" in desc and f"{cap} stacks" in desc
            rule["spentStacks"] = dict(fromMembers="otherMembers", perCost=1, cap=cap, consumeMultiple=10)
            if index == 10081:
                rule["spentStacks"].update(consumeOn="ex", nsInterval=40,
                                           nsStacksByLevel=list(map(int, skills["Public"]["Parameters"][0])))
            else:
                rule["spentStacks"].update(consumeOn="ns", nsInterval=30, onSelfEx=5)
    forms = [ex] + [s for s in ex.get("ExtraSkills", []) if "Cost" in s]
    if any(s["Cost"] != ex["Cost"] for s in forms[1:]) or index == 10122:
        tags.append("formCost")
    if any("redraw" in s.get("Desc", "").lower() for s in [*forms, skills.get("GearPublic", {})]):
        tags.append("redraw")
    rule["costTags"] = tags or ["standard"]
    if index in MEASURED:
        rule["observedFrames"] = MEASURED[index]
        rule["timingSource"] = "https://note.com/takoyakiak47/n/nfe0f914f730d"
    heal_frames = []
    for e in ex["Effects"]:
        if e["Type"] == "Heal" and "ApplyFrame" in e:
            target = "self" if e.get("Target") == ["Self"] else "area" if e["TargetCount"] == "MultiTarget" else "ally"
            # First bounce may return to the caster only on a later recipient.
            if index == 10069:
                target = "ally"
            heal_frames.append(dict(recipient=target, **lag(e)))
    if heal_frames:
        if index == 10054:
            for item in heal_frames:
                item["excludeSelf"] = True
        rule["healTimings"] = heal_frames


# Windows below have independently checkable durations but require a combat event.
# They must never appear in the unconditional list just because EX was played.
def conditional_windows(index, ex):
    def branch(when, specs, **test):
        return dict(when=when, effects=[select_window(ex, spec) for spec in specs.split()], **test)
    if index == 10016:
        return [branch("teammate", "1:poison", character="Momoi")]
    if index == 13011:
        return [branch("teammate", "1:burn", character="Midori")]
    if index == 10047:
        return [branch("controlAbsent", "1:cc"), branch("controlPresent", "3:cc")]
    if index == 16019:
        return [branch("enemyAtCharge", f"{level + 1}:cc", charge=level) for level in range(3)]
    if index == 20038:
        return [branch("allyInRange", "0:shield"), branch("enemyInRange", "1:def")]
    if index == 20052:
        chance = [float(p.removesuffix("%")) / 100 for p in ex["Parameters"][1]]
        assert round(10000 * chance[-1]) == ex["Effects"][1]["Chance"]
        return [branch("chance", "1:cc", chanceByLevel=[round(c, 6) for c in chance])]
    if index == 20055:
        return [branch("recipientUsesDiscount", "1:atk")]
    if index == 20062:
        return [branch("recipientShielded", "1:atk", afterShield=10)]
    if index == 26014:
        return [branch("enemyHpBelowAtCast", "1:cd 2:self 3:pen", threshold=0.20)]
    return []


def build(data):
    assert set(map(str, PLAN)) == set(data), "Student roster changed. Review targets before export."
    records = {}
    for index, (target, specs, note) in sorted(PLAN.items()):
        skills = data[str(index)]["Skills"]
        ex = skills["Ex"]
        effects = [select_window(ex, spec) for spec in specs.split()]
        if index == 16005:
            levels = [int(v.removesuffix("s")) for v in ex["Parameters"][1]]
            effects.append(dict(label="普攻强化", kind="other", recipient="self", duration=levels[-1],
                                durationByLevel=levels, **lag(ex["Effects"][0])))
        if index in (20007, 20043):
            # Attack aura belongs to a summoned skill, with its own 10-level scale.
            aura = select_window(ex["ExtraSkills"][0], "0:field")
            assert "pctByLevel" not in aura
            aura["group"] = "summon" + aura["group"][2:]
            effects.append(aura)
        if index == 13010:
            levels = [int(v.removesuffix("s")) for v in ex["Parameters"][1]]
            assert levels[-1] == effects[0]["duration"]
            effects[0]["durationByLevel"] = levels
        if index == 10139:
            # Likely local to a sub-action. External measurements do not support elapsed 5F.
            effects[0].pop("lag", None)
        if index in FIXED_WINDOWS:
            label, kind, duration = FIXED_WINDOWS[index]
            assert f"{duration}s" in ex["Desc"]
            effects.append(dict(label=label, kind=kind, duration=duration))
        if index in (10131, 10132, 10136, 10143):
            effects[-1]["recipient"] = "self"
        if index == 10139:
            effects[0]["recipient"] = "area"
        if index == 10061:
            bullet = one(ex, "Icon", "Special_SilverBullet")
            assert "30s" in ex["Desc"]
            effects.append(dict(label="普攻追加伤害", kind="damage", duration=30, recipient="self", **lag(bullet)))
        if index == 20056:
            effects[0]["recipient"] = "team"
        if index in (10056, 10127, 16014, 16016):
            for item in effects:
                if item.get("recipient") != "self":
                    item["excludeSelf"] = True
                    if index in (10127, 16016):
                        item["maxTargets"] = 3
        if index == 10043:
            effects[0]["label"] = "末段眩晕"
        if index == 10101:
            # Nominal frame 2 belongs to the internal attack, not a reliable EX onset.
            effects[0].pop("lag", None)
        rule = dict(target=target, effects=effects)
        targeting(index, ex, rule)
        cases = conditional_windows(index, ex)
        if cases:
            rule["conditionalEffects"] = cases
        fee = fees(index, skills)
        if fee:
            rule["fee"] = fee
        for item in skills.get("WeaponPassive", {}).get("Effects", []):
            stat = item.get("Stat", "")
            if stat in ("ExtendBuffDuration_Base", "ExtendDebuffDuration_Base"):
                kind = "buff" if stat == "ExtendBuffDuration_Base" else "debuff"
                values = [v / 10000 for v in item["Value"][0]]
                rule["weaponExtend"] = dict(kind=kind, rate=values[-1], byLevel=values)
        classify(index, skills, rule)
        if note:
            rule["note"] = note
        rule["source"] = SOURCE + str(index)
        records[str(index)] = rule
    return records

# Effect tags refer to a field or type in EX.Effects.
TYPES = {
    "cc": ("控制", "other", "CrowdControl"),
    "chill": ("寒冷", "other", "DamageDebuff"),
    "burn": ("灼烧", "other", "DamageDebuff"),
    "poison": ("中毒", "other", "DamageDebuff"),
    "cheer": ("应援持续伤害", "other", "DamageDebuff"),
    "healdown": ("受治疗量降低", "other", "HealEffectivenessRate_Coefficient"),
    "cdminus": ("敌方暴伤降低", "other", "CriticalDamageRate_Coefficient"),
    "slow": ("移速降低", "other", "MoveSpeed_Coefficient"),
    "spddown": ("攻速降低", "other", "AttackSpeed_Coefficient"),
    "accuracy": ("命中提升", "other", "AccuracyPoint_Coefficient"),
    "accuracydown": ("命中降低", "other", "AccuracyPoint_Coefficient"),
    "range": ("射程提升", "other", "Range_Coefficient"),
    "rangedown": ("射程降低", "other", "Range_Coefficient"),
    "speedup": ("移速提升", "other", "MoveSpeed_Coefficient"),
    "weak": ("特效易伤", "special", "ReduceWeakDamagedRate_Base"),
    "pen": ("防御穿透提升", "other", "DefensePenetration_Base"),
    "atk": ("攻击提升", "atk", "AttackPower_Coefficient"),
    "field": ("范围加攻", "atk", "AttackPower_Coefficient"),
    "self": ("自身加攻", "atk", "AttackPower_Coefficient"),
    "crit": ("暴击值提升", "crit", "CriticalPoint_Coefficient"),
    "cd": ("暴伤提升", "crit", "CriticalDamageRate_Coefficient"),
    "def": ("防御降低", "def", "DefensePower_Coefficient"),
    "defup": ("防御提升", "other", "DefensePower_Coefficient"),
    "atkdown": ("攻击降低", "other", "AttackPower_Coefficient"),
    "crdown": ("暴击抵抗降低", "crit", "CriticalChanceResistPoint_Coefficient"),
    "cddown": ("暴伤抵抗降低", "crit", "CriticalDamageResistRate_Coefficient"),
    "evdown": ("闪避降低", "other", "DodgePoint_Coefficient"),
    "ex": ("EX增伤", "damage", "EnhanceExDamageRate_Base"),
    "basic": ("普攻增伤", "damage", "EnhanceBasicsDamageRate_Base"),
    "red": ("爆发特效", "special", "EnhanceExplosionRate_Base"),
    "blue": ("神秘特效", "special", "EnhanceMysticRate_Base"),
    "yellow": ("贯穿特效", "special", "EnhancePierceRate_Base"),
    "purple": ("振动特效", "special", "EnhanceSonicRate_Base"),
    "spd": ("攻速提升", "other", "AttackSpeed_Coefficient"),
    "tactical": ("战术盾上限时长", "other", "TacticalShield"),
    "shield": ("护盾上限时长", "other", "Shield"),
    "focus": ("集火", "other", "ConcentratedTarget"),
    "hot": ("持续治疗", "other", "Regen"),
    "summon": ("召唤上限时长", "other", "Summon"),
    "debt": ("费用透支", "other", "CostOverload"),
    "mark": ("弱点打击", "damage", "DamageDebuff"),
}

# id: (primary target, 'EX effect index:tag ...', note)
PLAN = {
    10000: ("enemy", "", "指定一名敌人，爆炸还会波及其周围。"),
    10001: ("self", "0:hot", ""),
    10002: ("area", "", "直线穿透。后续目标的伤害递减。"),
    10003: ("area", "1:summon", "施放后自己回费加快 5 秒。触发帧未确认，佩洛洛可提前退场。"),
    10004: ("area", "", "扇形范围。"),
    10005: ("area", "", "扇形逐段击退，EX 3 级起每次命中可眩晕。单段时长不等于全程控制时间。"),
    10006: ("enemy", "", "锁定一名敌人射击 3 次，还会波及目标后方。"),
    10007: ("enemy", "1:self", "EX 加攻只给自己。每 25 秒的普通技能另有 15 秒减防，不随 EX 触发。"),
    10008: ("enemy", "", ""),
    10009: ("self", "1:spd", "治疗自己。EX 3 级起提高攻速。"),
    10010: ("enemy", "", ""),
    10011: ("self", "3:crit 1:range 2:spddown", "入场只回费一次。EX 另有射程提升和攻速降低。"),
    10012: ("area", "", "扇形范围。"),
    10013: ("self", "", "立即换弹并强化普攻，持续到指定换弹次数。"),
    10014: ("area", "0:spd", "指定落点位移，攻速只提高本人。"),
    10015: ("area", "", "直线范围，结算时消耗充能。"),
    10016: ("none", "", "自动分配 5 次射击，至多 5 名敌人。桃井同队才附加 20 秒中毒。"),
    10017: ("area", "", "本人常驻回费。另按其他红冬队员数加成，最多算 3 名。"),
    10018: ("enemy", "", "指定一名敌人，以其为圆心。"),
    10019: ("enemy", "", ""),
    10020: ("area", "", "同一圆内治疗友方并伤害敌方。"),
    10021: ("enemy", "1:chill", ""),
    10022: ("area", "", "扇形内至多 5 名敌人。"),
    10023: ("area", "", ""),
    10024: ("area", "1:atkdown", "圆内敌人。"),
    10025: ("enemy", "", ""),
    10026: ("area", "1:shield 2:cc", "跳至指定位置，自身获得护盾。EX 3 级起另有范围嘲讽。"),
    10027: ("area", "", ""),
    10028: ("area", "0:def", "爱用品强化后，普通技能每 35 秒回费，满级约 1.35。需手动核对触发。"),
    10029: ("self", "", "治疗自己并解除一个弱化状态。"),
    10030: ("other", "0:spd", "单体，不能指定自己。"),
    10031: ("enemy", "", "消耗所有层数，满级每层回费约 0.7。请按实际层数手动记录。"),
    10032: ("area", "", "环形扇区，近身有盲区。"),
    10033: ("enemy", "", "蓄积结束后追加一次伤害，有攻击力上限且无法暴击。起点需核对命中。"),
    10034: ("area", "0:spd", "至多 5 名队友位移并提升攻速。"),
    10035: ("other", "1:atk", "给其他一名前排下两次 EX 半费。后来的减费覆盖剩余次数，加攻单独计算。"),
    10036: ("area", "", "5 个圆形区域，命中数受敌人位置和体型影响。"),
    10037: ("area", "1:healdown", "环形扇区，附带击退。"),
    10038: ("enemy", "1:cc", ""),
    10039: ("enemy", "0:mark", "至多触发 120 次额外伤害，无法暴击。"),
    10040: ("self", "1:atkdown", "自身攻击下降，受击时恢复生命，最多触发 100 次。"),
    10041: ("area", "", "7 个区域每 4 秒结算一次。重放将移除旧区域。"),
    10042: ("area", "", "以本人为中心，每 5 秒治疗一次。"),
    10043: ("enemy", "3:cc", "仅标末段眩晕。此前各段另有较短眩晕，不能简单加总。"),
    10044: ("enemy", "", "立即装填。普攻强化持续到消耗 100 发弹药。"),
    10045: ("area", "0:field 1:red", "队友须留在星野身边。额外回费只算星野本人，重放不叠层。"),
    10046: ("enemy", "1:focus", "集火和普通技能的暴伤抵抗降低分别计算。"),
    10047: ("none", "", "自动选择至多 3 名敌人。已处于控制状态时的眩晕时长另算。"),
    10048: ("enemy", "", "爱用品强化后，普通技能可降低本人下次 EX 费用，每场最多 3 次，需手动核对。"),
    10049: ("enemy", "", "立即装填后射击。"),
    10050: ("other", "", "EX 或队友累计 100 次暴击触发普通技能可获印章。满 5 枚后其他队员下次 EX 减 1，需手动核对。"),
    10051: ("self", "", "强化雷酱，普通技能触发条件随之改变。"),
    10052: ("enemy", "0:focus 1:def", "普通技能触发后的弱化延长另算。"),
    10053: ("area", "0:shield", "本人和至多 3 名队友位移，护盾会提前破裂。"),
    10054: ("area", "", "治疗自身周围的其他友方，不能治疗自己。"),
    10055: ("area", "1:burn", ""),
    10056: ("area", "0:cd 2:yellow", "以自己为中心，不含本人。贯穿特效强度随圣诞层数变化。"),
    10057: ("none", "", "自动分配 5 次爆炸，至多 5 名敌人，波及各自周围。"),
    10058: ("area", "2:evdown 4:def", "圆内敌人。中型敌人的闪避及防御降幅更高。"),
    10059: ("enemy", "", "EX 共 11 段，前 10 段各占 5%，尾段占 50%。倍率随目标当前血量变化。"),
    10060: ("area", "1:self", "扇形伤害，随后强化本人的普通攻击。"),
    10061: ("enemy", "1:focus", "另有 30 秒普攻追加伤害，起点与集火不同。"),
    10062: ("self", "", "2 费变身，接下来 3 次为 5 费攻击。爱用品强化后另有补牌条件。"),
    10063: ("area", "", "爱用品强化后，普通技能累计击败 6 名敌人才使本人下次 EX 减 3。"),
    10064: ("other", "0:blue", "单体，不能指定自己。护身符后续触发另算。"),
    10065: ("enemy", "", ""),
    10066: ("enemy", "", ""),
    10067: ("enemy", "", ""),
    10068: ("area", "", "对扇形内敌人造成伤害，并解除自身一个弱化状态。"),
    10069: ("other", "", "首个治疗目标不能选本人。后续按站位弹射，可回到本人，不能重复治疗同一目标。"),
    10070: ("enemy", "1:atkdown 2:evdown 3:accuracydown", "EX 3 级起额外降低闪避，5 级再降低命中。"),
    10071: ("enemy", "1:cddown", "每成功闪避 50 次，自身回费力提高 630，持续 10 秒，需手动确认。"),
    10072: ("enemy", "1:def 2:atkdown 3:crdown", ""),
    10073: ("area", "0:yellow", "圆内至多 4 名队友移向忧，按实际选中目标计算。"),
    10074: ("area", "", "水量至少 1 格时消耗 1 格，立即补回自己的 EX。需核对水量。"),
    10075: ("enemy", "1:burn 2:mark", "灼烧和弱点打击分别生效。弱点打击至多触发 480 次，无法暴击。"),
    10076: ("area", "", "扇形伤害，近处敌人会被击退。"),
    10077: ("area", "", ""),
    10078: ("area", "1:def", "圆内敌人。"),
    10079: ("area", "", "直线范围。"),
    10080: ("enemy", "1:cc", "指定一名敌人，另影响其附近至多 2 名敌人。"),
    10081: ("area", "", "其他队员花费会为本人叠层，最多 50 层。施放时按每 10 层结算一次额外伤害。"),
    10082: ("area", "1:burn", ""),
    10083: ("area", "1:def", "十字范围。每 30 秒叠一层，满 3 层后施放 EX 才使其他队员下次 EX 减 1。"),
    10084: ("enemy", "1:cc", ""),
    10085: ("other", "0:atk", "同一目标的日鞠、忧、莉音等 EX 加攻会互相覆盖。"),
    10086: ("self", "", "首牌开启 10 秒姿态，随后 3 次零费直线射击。前两枪各将剩余时间重置为 10 秒，第三枪结束。受控可提前结束。"),
    10087: ("area", "0:crit 1:cd", "圆内友方。暴击值和暴伤分别判断覆盖。"),
    10088: ("enemy", "", ""),
    10089: ("other", "0:cd", "单体，不能指定自己。"),
    10090: ("area", "0:summon", "最多同时存在 5 台发射器。每 55 次普攻使本人下次 EX 减 3，需手动核对。"),
    10091: ("area", "0:spd", "自身周围友方。"),
    10092: ("self", "0:self 1:spd", ""),
    10093: ("self", "1:self", "立即装填并强化普通攻击。"),
    10094: ("self", "", "立即装填并强化普攻，下一次换弹后结束。"),
    10095: ("enemy", "", ""),
    10096: ("enemy", "1:def", "按单体减防记录，弹道受站位影响。"),
    10097: ("enemy", "", "指定一名敌人，并波及周围。"),
    10098: ("area", "1:self", "防守形态，位移后以盾为掩体。加攻只给自己，与进攻形态择一编入。"),
    10099: ("enemy", "", "进攻形态，主目标及周围伤害。请与防守形态择一编入。"),
    10100: ("self", "1:crit 2:cd", "无人机存在时生效。"),
    10101: ("enemy", "2:chill", "锁定一名敌人并附加寒冷，另有扇形伤害。"),
    10102: ("area", "", "指定射击方向。有充能时消耗 1 格并立即补回。五发命中同一目标才有追加伤害。"),
    10103: ("enemy", "1:poison", ""),
    10104: ("enemy", "", "寒冷和中毒强化 15 秒。自身回费加快 5 秒，触发帧未确认。"),
    10105: ("other", "", "每次 EX 获一层，满 3 层后其他队员下次 EX 减 1。触发时点需核对。"),
    10106: ("team", "0:crit 1:cd 2:crit 3:cd", "仅本人和后排生效，按各自的覆盖组处理。"),
    10107: ("enemy", "", "本次 EX 无法暴击。"),
    10108: ("enemy", "1:def", "对轻装甲的防御降幅更高，飞行时间受站位影响。"),
    10109: ("enemy", "1:mark", "常规 EX 两次后，由普通技能提升自身回费 30 秒，并将下一张换为 3 费。需核对普通技能是否触发。"),
    10110: ("other", "", "EX 5 级半费 2 次，较低等级仅 1 次。回费提升只给圣娅本人。"),
    10111: ("enemy", "", "首牌 1 费，立即补回一次。锁定时改用 4 费攻击，换目标需核对。"),
    10112: ("team", "0:atk 1:self", "仅本人和后排生效。本人和后排的起效相差一帧。"),
    10113: ("area", "0:hot", "圆内友方。"),
    10114: ("enemy", "1:chill 2:cc", ""),
    10115: ("area", "", "击败敌人触发普通技能可叠层。满 3 层后本人下次 EX 减 3，需手动核对。"),
    10116: ("area", "", "每击败 8 名敌人回费约 2.17，每场至多 3 次，按实际击败数记录。"),
    10117: ("other", "0:purple", "只减一次额外费用，EX 5 级减 2，较低等级减 1。基础费用不变。"),
    10118: ("enemy", "", "最多额外消耗 2 费。常规减费仅改基础费，额外部分需另算。"),
    10119: ("enemy", "", "目标当前生命越高，倍率越高。"),
    10120: ("area", "", "自身周围每 2 秒治疗一次，持续 24 秒。另有 25 秒叠层状态。"),
    10121: ("area", "", "每第 2 次 EX 自身回费力提高 1259，持续 10 秒，需核对次数。"),
    10122: ("enemy", "", "2 费进入 30 秒速射并补牌。速射时攻击依次为 4、4、6、6、10 费，之后维持 10。0 费退出重置。"),
    10123: ("other", "0:ex", "只强化另一名队友。数据的范围标记与单体描述不一致，按单体处理。"),
    10124: ("area", "", ""),
    10125: ("enemy", "", ""),
    10126: ("self", "0:hot", "按其他重装甲前排人数提高本人回费，最多算 3 名。"),
    10127: ("team", "1:spd 0:spd", "本人及最近 3 名其他友方，提升比例不同。消耗 2 层可额外强化。"),
    10128: ("enemy", "1:def", "按单体减防记录，弹道受站位影响。"),
    10129: ("team", "0:atk 1:basic", "提升前排和召唤物。本人回费基础 35 秒，专二满级 41.65 秒。触发帧未确认。"),
    10130: ("self", "1:self", "立即装填并切换全自动射击。"),
    10131: ("other", "", "首选其他队友，另行治疗自己。本人获得 30 秒追加伤害状态。"),
    10132: ("area", "1:spd", "位移至指定位置，自身掩护状态 40 秒，攻速提升 30 秒。"),
    10133: ("enemy", "", ""),
    10134: ("enemy", "", "攻击与充能都是 4 费。充能后立即补回，最多 2 层，攻击清空。"),
    10135: ("area", "0:field 1:blue", "以装置为中心，仅在范围内生效。"),
    10136: ("enemy", "", "指定优先攻击的敌人。自身姿态最多 30 秒，普通技能触发后结束。"),
    10137: ("area", "", "维持 EX 时受治疗 25 次才使本人下次 EX 减 2。"),
    10138: ("other", "3:defup 0:cd 1:atk", "前排单体解弱化并加防。后排另加攻击及暴伤 18 秒。"),
    10139: ("ally", "1:ex", "选一名前排解除弱化，可选本人。随后强化本人周围。资料帧偏差较大，起点需复核。"),
    10140: ("self", "0:tactical", "只计常驻回费。战术盾存在时额外提高 854，持续至多 10 秒，需核对破盾时刻。"),
    10141: ("enemy", "", "攻击消耗本人部分生命。"),
    10142: ("team", "0:red 1:red", "仅本人和后排生效，按各自的覆盖组处理。"),
    10143: ("enemy", "", "施放后立即补回。9 秒内变为另一张 3 费牌，和另一形态择一编入。"),
    10144: ("enemy", "", "开场按出战人数回费，含本人，最多 6 名。有其他开场回费角色时不触发。"),
    10145: ("team", "", "首牌使最近 3 名其他前排下次减 1，后两张 0 费。自身加速每次 5 秒，专二满级 5.95 秒。"),
    10146: ("enemy", "", "指定一名敌人，周围伤害视范围内敌人数变化。"),
    10147: ("other", "", "先治疗另一名前排，再治疗本人。"),
    10148: ("enemy", "", "只蓄积本人特定副技能造成的伤害，不能套用全队蓄积。"),
    10149: ("other", "0:ex", "轮换强化 EX 和普攻，基础各 15 秒。同目标的另一形态增益会被移除。选中未持专属标记的输出时持续 3 倍。"),
    10150: ("self", "", "治疗自己并装填，普通攻击强化到下次换弹。"),
    10151: ("enemy", "", ""),
    10152: ("area", "2:cc", ""),
    10153: ("enemy", "", ""),
    10154: ("enemy", "2:defup", "消耗全部剩余弹药。敌方蓄积伤害，自身提高防御。"),
    10155: ("area", "", ""),
    10156: ("self", "0:pen 1:basic 2:spd", "穿透提升为固定数值。"),
    13000: ("enemy", "1:def", "单体减防。同目标的 EX 减防以较晚生效的一次为准。"),
    13001: ("area", "", "区域内每秒结算一次。"),
    13002: ("area", "", ""),
    13003: ("enemy", "", ""),
    13004: ("area", "", ""),
    13005: ("area", "1:cc", "自身周围敌方。"),
    13006: ("area", "", "3 个圆形区域，实际命中数受位置影响。"),
    13007: ("area", "", "爱用品强化后，首次低于 20% 血量时本人下两次 EX 各减 4。"),
    13008: ("self", "0:self", "立即装填。"),
    13009: ("self", "0:defup 1:cc", "自身提高防御，周围敌人受到嘲讽。"),
    13010: ("self", "0:shield", "EX 1 至 2 级至多 15 秒，3 至 4 级 20 秒，5 级 25 秒。"),
    13011: ("area", "", "扇形范围。绿同队才附加 20 秒灼烧。"),
    13012: ("area", "1:accuracydown", "烟幕内的敌人降低命中，离开后不再生效。"),
    13013: ("area", "", ""),
    13014: ("enemy", "", ""),
    16000: ("area", "", ""),
    16001: ("area", "1:spd", "指定方向突进，攻速提升只给本人。"),
    16002: ("area", "0:shield", "至多 4 名队友位移后获得护盾。"),
    16003: ("area", "1:cc", "EX 3 级起附加眩晕。"),
    16004: ("self", "1:self", "立即装填并强化普通攻击。"),
    16005: ("self", "", "普通攻击变为两段并附加伤害。"),
    16006: ("enemy", "1:cc", "从指定敌人开始弹射，后续目标的眩晕时间可能错开。"),
    16007: ("area", "0:cd 1:crit 2:rangedown 3:speedup", "本人周围友方。同时提高移速，缩短射程。"),
    16008: ("self", "0:self", ""),
    16009: ("enemy", "1:burn", "直线上首名命中的敌人。"),
    16010: ("area", "1:cheer", "每 4 秒结算一次持续伤害。"),
    16011: ("enemy", "", "最多额外消耗 2 费。常规减费仅改基础费。"),
    16012: ("area", "", ""),
    16013: ("area", "", ""),
    16014: ("area", "0:atk", "不含本人。搭乘虎丸期间换为 5 费攻击。"),
    16015: ("self", "0:red", ""),
    16016: ("area", "1:spd 0:spd", "本人和至多 3 名其他队友位移并提升攻速。其他队员花费会为本人叠层，最多 30 层。"),
    16017: ("area", "0:self 1:spd", "位移路径上的敌人会被击退，位移结束后强化本人。"),
    16018: ("enemy", "", "选敌人是 4 费弹射攻击，选自己是 2 费召唤，召唤物最多存在 40 秒。"),
    16019: ("enemy", "", "选敌人时造成伤害和眩晕，选其他前排时治疗并净化。充能影响眩晕时长和净化数量。"),
    16020: ("enemy", "0:self 1:spd 3:range", "只改变本人的优先攻击目标，并提高自身能力。"),
    20000: ("area", "", "5 个圆形区域，实际命中数受站位影响。"),
    20001: ("enemy", "", "对超大型敌人附加伤害。"),
    20002: ("area", "", "区域内每秒结算一次。"),
    20003: ("enemy", "", ""),
    20004: ("enemy", "1:evdown", ""),
    20005: ("none", "0:summon", "战术支援载具，同场限一辆。"),
    20006: ("area", "", "矩形区域内每秒结算一次。"),
    20007: ("area", "", "在指定圆内治疗，并在中心召唤。友方要留在范围内才能持续获得攻击提升。"),
    20008: ("ally", "0:crit 1:cd", "两个效果分别计算。正月风华只覆盖其中的暴伤。"),
    20009: ("none", "0:summon", "战术支援载具，同场限一辆。"),
    20010: ("area", "", "指定位置召唤，范围内分次治疗。"),
    20011: ("area", "1:cdminus", "环形扇区，降低敌人造成的暴击伤害。"),
    20012: ("area", "0:summon", "同一时间限一辆战术支援载具。"),
    20013: ("enemy", "1:cc", "仅重装甲敌人受眩晕影响。"),
    20014: ("area", "1:cc", ""),
    20015: ("area", "0:shield", "爱用品强化后，普通技能每 40 秒触发。前三次分别使自己下次 EX 减 1、2、3 费。"),
    20016: ("none", "0:summon", "同一时间限一辆战术支援载具。"),
    20017: ("enemy", "1:def", "直线上首个命中目标。队伍中至少 3 名阿里乌斯学生时降幅更高。"),
    20018: ("area", "1:burn", ""),
    20019: ("area", "", "敌人进入范围后引爆。地雷最多存在 90 秒。"),
    20020: ("ally", "0:atk", "基础 13 秒，专二被动满级 15.47 秒。与其他同类全队回费副技能不叠加。"),
    20021: ("area", "0:hot", "圆内友方。治疗量与圣诞层数有关。"),
    20022: ("ally", "1:cd", "目标下次 EX 半费。减费和暴伤分别覆盖，未消耗的旧减费会被替换。"),
    20023: ("enemy", "", "蓄积结束后追加伤害，受攻击力上限限制，无法暴击。"),
    20024: ("area", "1:def", "仅轻装甲敌人受到减防。"),
    20025: ("enemy", "1:crdown 2:cddown", "全队回费副技能与同类不叠加。"),
    20026: ("area", "", "最多额外消耗 3 费。常规减费仅改基础费。"),
    20027: ("enemy", "1:def", "开场其他队员下次 EX 减 1，同时提高暴击值 60 秒。减防与伤害分开生效。"),
    20028: ("area", "", ""),
    20029: ("area", "1:spd", "掩体附近的友方。"),
    20030: ("area", "", "至多 4 名友方位移并回复生命。"),
    20031: ("area", "", "圆内每 4 秒治疗一次。"),
    20032: ("area", "0:shield 1:atk", "至多 6 名队友位移。EX 3 级起另加攻 30 秒。"),
    20033: ("area", "", "伤害按区域内敌人数变化。"),
    20034: ("area", "0:summon", "同一时间限一辆战术支援载具。载具自身技能另算。"),
    20035: ("area", "0:field", "在圆内才生效，和普通单体加攻属于不同组。"),
    20036: ("area", "", ""),
    20037: ("area", "", "三个同心区域的伤害不同。"),
    20038: ("area", "", "至多 5 名目标。友方护盾或敌方减防，各 25 秒，需按实际选中目标设置。"),
    20039: ("ally", "0:ex", "基础 15 秒，专二被动满级 17.85 秒。全队回费副技能与同类不叠加。"),
    20040: ("enemy", "1:pen", "本人穿透提高 7 秒。最多额外消耗 3 费，常规减费只改基础费。"),
    20041: ("ally", "1:atk", "补入目标 EX 的一次性复制牌。先将基础费减 1，最低为 0，再算减费。复制完成和加攻时刻不同。"),
    20042: ("enemy", "", ""),
    20043: ("area", "", "在指定圆内治疗并召唤，友方要留在范围内才能持续获得攻击提升。"),
    20044: ("enemy", "1:mark", ""),
    20045: ("enemy", "", ""),
    20046: ("area", "0:def", "圆内敌人。全队回费副技能与同类不叠加。"),
    20047: ("area", "0:summon", "吊床提前损毁会缩短持续时间。"),
    20048: ("ally", "0:cd 1:debt", "满编且无人退场时，目标最低可透支到负 5 费。手动核对余额。"),
    20049: ("area", "", "各目标伤害随其弱化状态数量变化。"),
    20050: ("ally", "0:spd", ""),
    20051: ("area", "0:summon", "在指定位置变身登场，存在时间上限 22 秒。"),
    20052: ("area", "0:slow", "至多 5 名敌人位移并减速。概率眩晕需额外判断。"),
    20053: ("ally", "", "开场其他队员下次 EX 减 1，同时加攻 60 秒。与泳装白子同队时互相减费，其他人只减 1。"),
    20054: ("ally", "0:summon", "指定一名前排，3 秒内治疗其周围 5 次。普通技能优先给该目标加暴伤。载具最多存在 30 秒。"),
    20055: ("ally", "", "目标下 3 次 EX 半费。目标每次使用受减费影响的 EX 才加攻 9 秒，需手动对齐。"),
    20056: ("ally", "1:cd", "选中目标解除弱化，暴伤提升覆盖所有前排。成功解除时提高幅度为 3 倍。"),
    20057: ("enemy", "1:weak 0:basic", "仅轻装甲敌人的被特效伤害增加。普攻强化给本人。"),
    20058: ("ally", "", "净化并治疗一名前排。"),
    20059: ("enemy", "", ""),
    20060: ("ally", "", "首次 0 费指定 1 至 2 名前排后立即补牌。后续 3 费，只给好友加暴伤 28 秒。好友累计 4 次非零消耗后强化。"),
    20061: ("enemy", "1:weak", "仅重装甲主目标的被特效伤害增加，另有圆形伤害。"),
    20062: ("area", "0:shield", "护盾消失后 10 秒，随附的加攻也会消失。"),
    20063: ("area", "", "召唤支援 45 秒，自身回费基础持续 25 秒。召唤物技能需单独核对。"),
    20064: ("ally", "0:atk 1:debt", "满编且无人退场时，目标最低可透支到负 5 费。手动核对余额。"),
    20065: ("enemy", "", ""),
    23000: ("area", "0:slow 1:spddown", "圆内敌人减速。EX 3 级起另降攻速，离开范围后失效。"),
    23001: ("area", "", "至多 4 名友方位移并回复生命。"),
    23002: ("ally", "0:hot", ""),
    23003: ("area", "1:cc", ""),
    23004: ("area", "0:summon", "在选定位置放置炮台。"),
    23005: ("area", "", "治疗圆形范围内的友方。"),
    23006: ("area", "0:accuracy", "部署掩体并提升附近队友命中。"),
    23007: ("area", "", "区域内每 1.8 秒治疗一次。"),
    23008: ("ally", "0:shield", "同时解除一个弱化状态。"),
    26000: ("ally", "", "单体治疗。EX 3 级起还可解除一个弱化状态。"),
    26001: ("area", "0:atk", "圆内友方，与日鞠等普通 EX 加攻同组。"),
    26002: ("area", "0:poison", "让至多 4 名敌人位移并中毒。"),
    26003: ("area", "", "选落点，距落点最近的友方移动并获得治疗。须按站位确认受益者。"),
    26004: ("area", "0:defup", "爱用品强化后，每 35 秒普通技能可使本人下次 EX 减 1。"),
    26005: ("area", "2:cc", "范围击退并眩晕。"),
    26006: ("area", "0:accuracy", ""),
    26007: ("none", "0:summon", "战术支援载具，同场限一辆。"),
    26008: ("area", "0:shield", "至多 4 名队友位移后获得护盾。"),
    26009: ("area", "", "先攻击内圈，再攻击外围环形区域。"),
    26010: ("area", "", "矩形范围，必定暴击。"),
    26011: ("area", "", ""),
    26012: ("area", "1:field", "在掩体周围的区域内生效。"),
    26013: ("ally", "", "治疗一名前排。"),
    26014: ("enemy", "", "施放时目标生命低于 20% 才强化本人 30 秒，不默认套用。"),
    26015: ("enemy", "1:focus 2:cddown", ""),
    26016: ("none", "", "自动攻击最近的敌人，不能自由切换目标。"),
    26017: ("enemy", "", "搭档在场时换为至多 8 名敌人的多段攻击，重复命中伤害降低。"),
}

if __name__ == "__main__":
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT
    records = build(json.loads(source.read_text(encoding="utf-8")))
    dest = HERE / "rules.json"
    tmp = dest.with_suffix(".tmp")
    tmp.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(dest)
    print(f"Wrote {dest.name} ({len(records)} students)")
