#!/usr/bin/env python3
"""Check the assumptions used by enemy.js against a local public SchaleDB snapshot."""
import json
import re
from argparse import ArgumentParser
from pathlib import Path


def check(condition, message):
    if not condition:
        raise ValueError(message)


def verify(directory):
    database = json.loads((directory / "raids.json").read_text(encoding="utf-8"))
    enemies = json.loads((directory / "enemies.json").read_text(encoding="utf-8"))["Enemies"]
    raids = {r["PathName"]: r for r in database["Raid"]}
    skills = database["RaidSkills"]
    checks = {
        "BinahExSkill01": ["120%"],
        "BinahExSkill02": ["75%", "375%", "150%", "150%", "75%"],
        "BinahInsaneExSkill02": ["150%", "750%", "300%", "300%", "150%"],
        "BinahInsaneExSkill03": ["300%", "50%", "30s"],
        "BinahTormentExSkill01": ["160%", "50%", "3s", "15s"],
        "BinahLunaticExSkill01": ["200%", "130%", "3s", "120s"],
        "BinahLunaticPassive02": ["600", "10s"],
        "HieronymusEx01": ["350%"],
        "HieronymusEx03": ["90%"],
        "HieronymusEx04": ["10s", "40%", "1000%"],
        "HieronymusInsaneEx04": ["10s", "30%", "10s", "1000%"],
        "HieronymusLunaticPassive01": ["750", "200%"],
        "HODEx01": ["150%"], "HODEx02": ["200%"],
        "HODEx04": ["150%", "50%", "300%"],
        "HODEx05": ["740%", "50%", "99"],
        "HODLunaticEx05": ["740%", "75%", "99"],
        "ShiroEx01": ["400%", "700%"],
        "ShiroEx04": ["600%"],
        "ShiroInsaneEx01": ["900%", "1100%", "80%", "40s"],
        "ShiroInsaneEx04": ["1500%", "600,000"],
        "ShiroTormentEx01": ["1800%", "3000%", "1000%", "1800%", "700%", "4s"],
        "ShiroTormentEx07": ["5000%", "1,000,000"],
        "KuroEx01": ["400%", "700%"],
        "KuroInasneEx01": ["500%", "850%", "600,000"],
        "KuroTormentEx01": ["500%", "1,000,000"],
        "KuroInasneEx10": ["100%", "80%", "40s"],
        "KuroTormentEx10": ["100%", "80%", "40s"],
    }
    for name, expected in checks.items():
        text = re.sub(r"<[^>]*>", "", skills[name]["Desc"])
        for fact in expected:
            before, delim, text = text.partition(fact)
            check(delim and not before[-1:].isdigit(), f"{name} changed, review {fact}")
    count = 0
    for group in ("binah", "hieronymus", "hod", "shirokuro"):
        for rank, ids in enumerate(raids[group]["EnemyList"]):
            for enemy_id in ids:
                enemy = enemies[str(enemy_id)]
                if enemy["Rank"] != "Boss":
                    continue
                count += 1
                hiero = group == "hieronymus"
                expected = {
                    "AccuracyPoint": {"binah": 1300, "hod": 1500, "shirokuro": 1300,
                                      "hieronymus": [1200] * 5 + [1400, 1850, 3000]}[group],
                    "StabilityPoint": 2000 if group == "hod" or (hiero and rank == 7) else 300,
                    "StabilityRate": 7500,
                    "CriticalPoint": 200 if group in ("hieronymus", "binah") and not (hiero and rank == 7) else 0,
                    "DefensePenetration1": 750 if hiero and rank >= 6 else 0,
                }
                for key, value in expected.items():
                    if isinstance(value, list):
                        value = value[rank]
                    check(enemy.get(key, 0) == value, f"Enemy {enemy_id} changed, review {key}")
                if group == "binah":
                    check(enemy["OutdoorBattleAdaptation"] == enemy["StreetBattleAdaptation"] == 0,
                          "Binah terrain affinity changed")
    print(f"Verified {count} enemy profiles and {len(checks)} skill records")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, nargs="?", default=Path(__file__).resolve().parent.parent / "research")
    verify(parser.parse_args().directory)
