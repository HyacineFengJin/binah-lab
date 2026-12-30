#!/usr/bin/env python3
"""Build the stat facts used by the offline BA planner. Python 3.9+, stdlib."""
import argparse
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_SOURCES = HERE.parent / "research"
SOURCE_HASH = {
    "students.json": "d3160cfd2bd6689a81190729d39cb423bf02f48684f0756048ea91f562d48ad3",
    "equip.json": "7f38b7c1d3e08e8e54685efa284ee859c27d71ce952aac2aa3f110c11ac39f8f",
}
TERRAINS = {"Street": "urban", "Outdoor": "outdoor", "Indoor": "indoor"}
# Public Lv.60 weapon rows for the two non-standard growth classes.
# Order matches the weapon tuple below (HP, ATK, healing). See README.
NONSTANDARD_60 = {
    10004: [5221, 1031, 0],
    10006: [2329, 492, 0],
    10009: [5309, 790, 1488],
    10011: [1954, 496, 0],
    10018: [5829, 1446, 0],
    13003: [4697, 1251, 0],
    13009: [4547, 238, 510],
    16000: [10607, 377, 0],
    20000: [1704, 379, 666],
    20005: [4346, 1122, 1812],
    26005: [3583, 872, 1408],
}
MAIN = {"MaxHP": "hp", "AttackPower": "attack", "DefensePower": "def", "HealPower": "heal"}
FLAT = {
    **MAIN, "CriticalPoint": "crit", "CriticalDamageRate": "critDmg",
    "CriticalChanceResistPoint": "critRes", "CriticalDamageResistRate": "critDmgRes",
    "DodgePoint": "evade", "AccuracyPoint": "accuracy", "AttackSpeed": "attackSpeed",
    "DefensePenetration": "pen", "HealRate": "healRate",
    "HealEffectivenessRate": "healReceived", "OppressionPower": "ccPower",
    "OppressionResist": "ccRes",
}
BONUS = {
    "MaxHP": "hpRate", "AttackPower": "attackRate", "DefensePower": "defRate",
    "HealPower": "healPowerRate", "OppressionPower": "ccPowerRate", "OppressionResist": "ccResRate",
}
POINTS = {
    "AccuracyPoint": "accuracy", "DodgePoint": "evade", "CriticalPoint": "crit",
    "CriticalDamageRate": "critDmg", "StabilityPoint": "stability", "Range": "range",
    "SightPoint": "sight", "AmmoCount": "ammo", "AmmoCost": "ammoCost",
    "RegenCost": "regen",
}
START = "  // BEGIN GENERATED EQUIPMENT\n"
END = "  // END GENERATED EQUIPMENT\n"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def numeric(val):
    require(type(val) is int, f"expected an integer, got {val!r}")
    return val


def read(path, allow_update):
    raw = path.read_bytes()
    sha = hashlib.sha256(raw).hexdigest()
    print(path.name, sha)
    if not allow_update:
        require(sha == SOURCE_HASH[path.name], f"{path.name} changed, review before --allow-update")
    return json.loads(raw)


def effects(record, bullet=None):
    """Ordinary equipment uses the top level. Both unique-item tiers have identical stats in this snapshot."""
    require(len(record["StatType"]) == len(record["StatValue"]), "mismatched equipment fields")
    out = {}
    for key, values in zip(record["StatType"], record["StatValue"]):
        require(len(values) == 2, f"{key}: unexpected equipment value layout")
        if bullet is not None:
            require(values[0] == values[1], f"{key}: implement tier-specific unique item stats first")
        name, kind = key.rsplit("_", 1)
        if bullet and name == f"Enhance{bullet}Rate" and kind == "Base":
            target = "enhance"
        else:
            target = {"Base": FLAT, "Coefficient": BONUS}[kind][name]
        require(target not in out, f"duplicate {target}")
        out[target] = numeric(values[-1])
    return out


def build_gear(rows):
    gear = {}
    for row in rows.values():
        if not row["StatType"]:
            continue
        category = row["Category"]
        tiers = gear.setdefault(category, {})
        tier = numeric(row["Tier"])
        require(0 < tier <= 12 and tier not in tiers, f"invalid equipment {category} T{tier}")
        tiers[tier] = effects(row)
    require(len(gear) == 9, "check new equipment categories")
    return {key: [None] + [values[t] for t in range(1, max(values) + 1)]
            for key, values in sorted(gear.items())}


def bounds(row, stat):
    return [numeric(row[stat + "1"]), numeric(row[stat + "100"])]


def build_student(row, gear):
    student = {
        "stars": numeric(row["StarGrade"]),
        "slot": {"Main": "striker", "Support": "special"}[row["SquadType"]],
        "bullet": row["BulletType"], "armor": row["ArmorType"],
        "weaponType": row["WeaponType"], "cover": bool(row["Cover"]),
        "position": row["Position"], "size": row["Size"],
        "gear": row["Equipment"],
        "base": [bounds(row, name) for name in MAIN],
        "weapon": [bounds(row["Weapon"], name) for name in MAIN if name != "DefensePower"],
        "grade": [numeric(row[t + "BattleAdaptation"]) for t in TERRAINS],
        "upgrade": [TERRAINS[row["Weapon"]["AdaptationType"]], numeric(row["Weapon"]["AdaptationValue"])],
        **{target: numeric(row[source]) for source, target in POINTS.items()},
        "favor": {}, "alts": list(map(numeric, row["FavorAlts"])),
    }
    require(len(student["gear"]) == 3 and all(c in gear for c in student["gear"]), "unknown equipment")
    require(student["ammo"] > 0 and student["ammoCost"] > 0, "check ammunition")
    require(len(row["FavorStatType"]) == 2 and len(row["FavorStatValue"]) == 7, "check favor layout")
    for j, name in enumerate(row["FavorStatType"]):
        student["favor"][MAIN[name]] = [numeric(pair[j]) for pair in row["FavorStatValue"]]
    growth = row["Weapon"]["StatLevelUpType"]
    if growth != "Standard":
        require(growth in ("Premature", "LateBloom"), f"unknown growth {growth}")
        student["growth"] = growth
        student["weapon60"] = NONSTANDARD_60[row["Id"]]
        for pair, lv60 in zip(student["weapon"], student["weapon60"]):
            estimate = pair[0] + ((pair[1] - pair[0]) * 59 + 49) // 99
            require(abs(estimate - lv60) <= 1, "changed special weapon. Recheck Lv.60 data")
    if row.get("Gear"):
        student["item"] = effects(row["Gear"], row["BulletType"])
        student["itemReleased"] = row["Gear"]["Released"]
    if row.get("LinkedCharacterId"):
        student["linked"] = numeric(row["LinkedCharacterId"])
    if "DefensePenetration1" in row:
        student["penetration"] = bounds(row, "DefensePenetration")
    return student


def compact(value):
    return json.dumps(value, separators=(",", ":"), ensure_ascii=True, allow_nan=False)


def write(path, content, check):
    if check:
        require(path.is_file() and path.read_text(encoding="utf-8") == content, f"{path.name} stale")
    else:
        path.write_text(content, encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCES,
                        help="directory containing students.json and equip.json")
    parser.add_argument("--allow-update", action="store_true", help="process a reviewed new snapshot")
    parser.add_argument("--check", action="store_true", help="compare generated files without writing")
    args = parser.parse_args()
    raw = read(args.source / "students.json", args.allow_update)
    gear = build_gear(read(args.source / "equip.json", args.allow_update))
    students = {}
    for key in sorted(raw, key=int):
        row = raw[key]
        require(key == str(numeric(row["Id"])) and int(key) > 0, f"check id {key}")
        student = build_student(row, gear)
        require(all(str(x) in raw and str(x) != key for x in student["alts"]), f"bad alternate of {key}")
        students[key] = student
    if not args.allow_update:
        require(len(students) == 286, "expected 286 students")
    # One row per ID, so that changes stay readable in a source-control diff.
    lines = [f"{compact(k)}:{compact(v)}" for k, v in students.items()]
    table = "{\n" + ",\n".join(lines) + "\n}\n"
    source_path = HERE / "stats.js"
    js = source_path.read_text(encoding="utf-8")
    require(js.count(START) == js.count(END) == 1, "missing equipment markers")
    before = js.split(START, 1)[0]
    after = js.split(END, 1)[1]
    items = ",\n".join(f"    {k}: {compact(v)}" for k, v in gear.items())
    code = before + START + "  const EQUIPMENT = {\n" + items + "\n  }\n" + END + after
    write(HERE / "stats.json", table, args.check)
    write(source_path, code, args.check)
    print(f"{len(students)} students, {sum('item' in s for s in students.values())} unique items, "
          f"{sum(len(t)-1 for t in gear.values())} equipment tiers")


if __name__ == "__main__":
    main()
