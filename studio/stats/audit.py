#!/usr/bin/env python3
"""Compare runtime output to direct rational arithmetic on the two original tables."""
import argparse
from collections import Counter
from fractions import Fraction
import json
from math import ceil, floor
from pathlib import Path
import random
import subprocess

HERE = Path(__file__).resolve().parent
BASE = ["MaxHP", "AttackPower", "DefensePower", "HealPower"]
STARS = [[0, 500, 700, 900, 1400], [0, 1000, 1200, 1400, 1700],
         [0] * 5, [0, 750, 1000, 1200, 1500]]
EXTRA = {"AccuracyPoint": 0, "DodgePoint": 0, "CriticalPoint": 0, "CriticalDamageRate": 0,
         "StabilityPoint": 0, "CriticalChanceResistPoint": 100, "CriticalDamageResistRate": 5000,
         "AttackSpeed": 10000, "HealRate": 10000, "HealEffectivenessRate": 10000}
OUTPUTS = ["hp", "attack", "def", "heal", "accuracy", "evade", "crit", "critDmg",
           "stability", "critRes", "critDmgRes", "attackSpeed", "healRate", "healReceived"]
NODE = """
const fs = require('node:fs')
const api = require('./stats.js'), data = {stats: require('./stats.json')}
const {profiles, keys} = JSON.parse(fs.readFileSync(0, 'utf8'))
const values = profiles.map(m => {
  const p = api.calc(m, data)
  return keys.map(k => p[k])
})
process.stdout.write(JSON.stringify(values))
"""


def nearest(value):
    return floor(value + Fraction(1, 2))


def interpolate(row, key, level):
    if level == 0:
        return 0
    t = Fraction(level - 1, 99)
    if row.get("StatLevelUpType", "Standard") == "Standard":
        t = Fraction(nearest(t * 10000), 10000)
    return row[key + "1"] + nearest(t * (row[key + "100"] - row[key + "1"]))


def bond(row, rank):
    result = Counter()
    for step in range(1, min(rank, 50)):
        bucket = step // 5 if step < 20 else 2 + step // 10
        for name, value in zip(row["FavorStatType"], row["FavorStatValue"][bucket]):
            result[name] += value
    return result


def reference(profile, students, equipment):
    row = students[str(profile["id"])]
    bonuses = Counter()
    for slot, tier in enumerate(profile["gear"]):
        if tier:
            item = equipment[row["Equipment"][slot], tier]
            for key, values in zip(item["StatType"], item["StatValue"]):
                bonuses[key] += values[1]
    if profile["item"]:
        for key, values in zip(row["Gear"]["StatType"], row["Gear"]["StatValue"]):
            bonuses[key] += values[profile["item"] - 1]
    favor = bond(row, profile["bond"])
    for other, rank in profile["altBonds"].items():
        favor.update(bond(students[str(other)], rank))
    values = []
    for i, key in enumerate(BASE):
        raw = interpolate(row, key, profile["level"])
        stat = ceil(raw * Fraction(10000 + sum(STARS[i][:profile["stars"]]), 10000))
        if key != "DefensePower":
            stat += interpolate(row["Weapon"], key, profile["weapon"])
            stat += nearest(Fraction(raw * profile["potential"][[0, 1, 3].index(i)], 500))
        stat += favor[key] + bonuses[key + "_Base"]
        values.append(nearest(stat * Fraction(10000 + bonuses[key + "_Coefficient"], 10000)))
    for key, default in EXTRA.items():
        values.append(row.get(key, default) + bonuses[key + "_Base"])
    return values


def samples(row, rng):
    # The eleven exceptional Lv.60 weapon rows are outside the two raw tables.
    max_weapon = 60 if row["Weapon"]["StatLevelUpType"] == "Standard" else 59
    for attempt in range(12):
        level = rng.randint(1, 90) if attempt < 6 else 90
        stars = rng.randint(row["StarGrade"], 5) if attempt < 6 else 5
        weapon = rng.randint(0, max_weapon) if stars == 5 else 0
        rank = rng.randint(1, [0, 10, 10, 20, 30, 100][stars])
        gear = [rng.randint(0, 10) if level >= unlock else 0 for unlock in [1, 15, 35]]
        item = rng.randint(0, 2 if rank >= 20 else 1) if rank >= 15 and row["Gear"] else 0
        other = {k: rng.randint(1, 100) for k in row["FavorAlts"]}
        talent = [rng.randint(0, 25) for _ in range(3)] if level == 90 and stars == 5 else [0, 0, 0]
        yield dict(id=row["Id"], level=level, stars=stars, weapon=weapon, bond=rank, gear=gear,
                   item=item, altBonds=other, potential=talent)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=HERE.parent / "research")
    parser.add_argument("--seed", type=int, default=20261230)
    args = parser.parse_args()
    rng = random.Random(args.seed)
    students = json.loads((args.source / "students.json").read_text(encoding="utf-8"))
    equipment = json.loads((args.source / "equip.json").read_text(encoding="utf-8"))
    gear = {(v["Category"], v["Tier"]): v for v in equipment.values() if v["StatType"]}
    profiles = [profile for row in students.values() for profile in samples(row, rng)]
    worker = subprocess.run(["node", "-e", NODE], cwd=HERE, check=True, text=True,
                            input=json.dumps(dict(profiles=profiles, keys=OUTPUTS)), stdout=subprocess.PIPE)
    results = json.loads(worker.stdout)
    if len(results) != len(profiles):
        raise ValueError("missing output")
    for profile, observed in zip(profiles, results):
        expected = reference(profile, students, gear)
        if expected != observed:
            diff = {k: (a, b) for k, a, b in zip(OUTPUTS, expected, observed) if a != b}
            raise ValueError(f"reference vs runtime: {profile} {diff}")
    print(f"{len(profiles)} profiles, {len(OUTPUTS)} fields, {len(profiles)*len(OUTPUTS)} checks passed")


if __name__ == "__main__":
    main()
