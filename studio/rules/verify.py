"""Offline checks for the table. Optionally cross-check against an English export."""
import ast
from hashlib import sha256
import json
from math import isfinite
from pathlib import Path
import re
import sys
import unittest

import build

HERE = Path(__file__).resolve().parent
SOURCE = Path(sys.argv.pop(1)) if len(sys.argv) > 1 and not sys.argv[1].startswith("-") else build.DEFAULT
RAW = json.loads(SOURCE.read_text(encoding="utf-8")) if SOURCE.is_file() else None
if SOURCE != build.DEFAULT and not RAW:
    raise FileNotFoundError(SOURCE)


def unique(items):
    result = dict(items)
    if len(items) != len(result):
        raise ValueError("Duplicate JSON key")
    return result


R = json.loads((HERE / "rules.json").read_text(encoding="utf-8"), object_pairs_hook=unique)
TARGETS = {"ally", "other", "self", "team", "enemy", "area", "none"}
KINDS = {"atk", "crit", "def", "damage", "special", "other"}
PRIORITY = {"10035", "20022", "20020", "10045", "20027", "10011", "20008", "13000",
            "10064", "20039", "10098", "10099", "10073", "20041", "10086", "10050",
            "10059", "10109", "10110", "10145", "20055", "20053", "10144"}


def fee(key):
    return R[str(key)]["fee"]


def window(key, pos=0):
    return R[str(key)]["effects"][pos]


class RuleChecks(unittest.TestCase):
    def test_shape(self):
        self.assertTrue(PRIORITY.issubset(R))
        self.assertEqual(set(map(str, build.PLAN)), set(R))
        for key, rule in R.items():
            with self.subTest(key=key):
                self.assertRegex(key, r"^[1-9][0-9]{4}$")
                self.assertIn(rule["target"], TARGETS)
                self.assertEqual(rule["source"], build.SOURCE + key)
                self.assertIsInstance(rule["effects"], list)
                windows = list(rule["effects"])
                for group in rule.get("formEffects", {}).values():
                    windows.extend(group)
                for case in rule.get("conditionalEffects", []):
                    self.assertTrue(case["when"])
                    windows.extend(case["effects"])
                for e in windows:
                    self.assertIn(e["kind"], KINDS)
                    self.assertTrue(0 < len(e["label"]) <= 10)
                    self.assertTrue(0 < e["duration"] <= 600)
                    if "lag" in e:
                        self.check_frames(e["lag"])
                    if "group" in e:
                        self.assertRegex(e["group"], r"^(?:ex|summon)\d+$")
                    if "period" in e:
                        self.assertTrue(0 < e["period"] <= e["duration"])
                    if "extensionKind" in e:
                        self.assertIn(e["extensionKind"], {"buff", "debuff"})
                    if "recipient" in e:
                        self.assertIn(e["recipient"], {"self", "back", "enemy", "area", "team"})
                    if "minEx" in e:
                        self.assertEqual(e["minEx"], 1 + e["durationByLevel"].count(0))
                    for field in ("pctByLevel", "durationByLevel", "flatByLevel"):
                        if field in e:
                            self.assertEqual(len(e[field]), 5)
                            self.assertTrue(all(map(isfinite, e[field])))
                    if "durationByLevel" in e:
                        self.assertEqual(e["durationByLevel"][-1], e["duration"])
                if "weaponExtend" in rule:
                    w = rule["weaponExtend"]
                    self.assertIn(w["kind"], {"buff", "debuff"})
                    self.assertEqual(len(w["byLevel"]), 10)
                    self.assertEqual(w["rate"], w["byLevel"][-1])
                    self.assertEqual(w["rate"], 0.19)
                if "fee" in rule:
                    self.check_fee(rule["fee"], rule.get("weaponExtend"))

    def check_frames(self, lag):
        self.assertTrue(0 <= lag < 60)
        self.assertAlmostEqual(lag * 30, round(lag * 30), places=9)

    def check_fee(self, f, extend):
        for name, value in f.items():
            if name in {"form1", "onSecondBase"}:
                self.check_fee(value, extend)
            elif name == "lag" or name.endswith("Lag"):
                self.check_frames(value)
            elif name.endswith("ByLevel"):
                field = name[:-7]
                expected = 5 if field == "half" or (field == "bonus" and f["bonusSkill"] == "ex") else 10
                self.assertEqual(len(value), expected, name)
                self.assertEqual(f[field], value[-1], name)
                self.assertTrue(all(map(isfinite, value)))
            elif name == "passiveByCount":
                self.assertEqual(len(value), 4)
                self.assertEqual(value[0], f["passiveByLevel"])
                self.assertTrue(all(len(row) == 10 for row in value))
        if "bonus" in f:
            self.assertIn(f["bonusSkill"], {"ex", "ss", "ns"})
            self.assertGreater(f["duration"], 0)
            self.assertIn("bonusByLevel", f)
        if f.get("extendBonus"):
            self.assertEqual(extend["kind"], "buff")
        if "teamRegen" in f:
            self.assertEqual(f["teamRegen"], 0.2029)

    def test_skill_channels(self):
        self.assertEqual(window(10035)["group"], window(20020)["group"])
        self.assertNotEqual(window(10045)["group"], window(20020)["group"])
        self.assertEqual(window(20022)["group"], window(20008, 1)["group"])
        self.assertNotEqual(window(20008)["group"], window(20008, 1)["group"])
        self.assertEqual(window(20027)["group"], window(13000)["group"])
        self.assertEqual(window(10064)["duration"], 40)
        self.assertEqual(window(10073)["duration"], 45)
        self.assertEqual(window(10086)["duration"], 10)
        self.assertEqual(window(10098)["label"], "自身加攻")
        self.assertFalse(R["10099"]["effects"])
        self.assertFalse(R["20055"]["effects"])
        self.assertNotIn("lag", window(10139))

    def test_cost_values(self):
        self.assertEqual(fee(10011)["initial"], 3.8)
        self.assertAlmostEqual(6 * fee(10144)["initialPerMember"], 4.26)
        self.assertEqual(fee(20053)["firstOthers"], 1)
        self.assertEqual(fee(20027)["firstOthers"], 1)
        self.assertEqual(fee(20027)["firstLag"], 1)
        for key, uses in [(10035, 2), (20022, 1), (10110, 2), (20055, 3)]:
            self.assertEqual(fee(key)["half"], uses)
        self.assertEqual(fee(10110)["halfByLevel"], [1, 1, 1, 1, 2])
        self.assertEqual(fee(10017)["passiveByCount"][3][1], 525)
        self.assertEqual(fee(10017)["passiveByCount"][3][9], 949)
        self.assertEqual(fee(10126)["passiveByCount"][3][9], 597)
        self.assertEqual(fee(10140)["passive"], 183)
        self.assertEqual(fee(10045)["bonus"], 684)
        self.assertEqual(fee(10045)["duration"], 50)
        self.assertAlmostEqual(fee(10045)["lag"], 20 / 30)
        self.assertEqual(fee(10110)["bonusByLevel"], [378, 435, 548, 604, 718])
        self.assertEqual(fee(10110)["duration"], 15)
        self.assertNotIn("duration", fee(10035))
        self.assertNotIn("duration", fee(20022))
        for key in ("10050", "10083", "10105", "10117", "20041"):
            self.assertNotIn("fee", R[key])

    def test_form_changes(self):
        p = fee(10109)
        self.assertNotIn("bonus", p)
        n = p["onSecondBase"]
        self.assertEqual(n["bonusSkill"], "ns")
        self.assertNotIn("lag", n)
        self.assertAlmostEqual(n["nsLag"], 92 / 30)
        self.assertAlmostEqual(n["bonus"] * n["duration"] / 10000, 2.409)
        p = fee(10145)
        self.assertEqual(p["nearestLimit"], 3)
        self.assertEqual(p["nearestOthers"], 1)
        self.assertAlmostEqual(p["nearestLag"], 57 / 30)
        self.assertAlmostEqual(p["lag"], 37 / 30)
        self.assertGreater(p["nearestLag"], p["lag"])
        self.assertNotIn("nearestOthers", p["form1"])
        self.assertEqual(p["form1"]["bonusByLevel"], [1316, 1513, 1908, 2105, 2500])
        cycle = [p, p["form1"], p["form1"]]
        gain = sum(v["bonus"] * v["duration"] / 10000 for v in cycle)
        self.assertAlmostEqual(gain, 3.3125)
        self.assertAlmostEqual(gain * (1 + R["10145"]["weaponExtend"]["rate"]), 3.941875)

    def test_weapon_durations(self):
        for key, duration in [(20020, 15.47), (20039, 17.85), (10064, 47.6),
                              (10096, 23.8), (10129, 48.79)]:
            ext = R[str(key)]["weaponExtend"]
            self.assertAlmostEqual(window(key)["duration"] * (1 + ext["rate"]), duration)
        for key, duration in [(10110, 17.85), (10129, 41.65), (10145, 5.95), (20063, 29.75)]:
            self.assertTrue(fee(key)["extendBonus"])
            self.assertAlmostEqual(fee(key)["duration"] * (1 + R[str(key)]["weaponExtend"]["rate"]), duration)

    def test_selection_contract(self):
        self.assertEqual(len(R), 286)
        self.assertEqual({v["target"] for v in R.values()}, TARGETS)
        for student in (10035, 10050, 10069, 10105, 10110, 10123, 10131, 10147, 10149):
            self.assertEqual(R[str(student)]["target"], "other")
        for student in (10139, 20041, 20054, 20060, 26000, 26013):
            self.assertEqual(R[str(student)]["target"], "ally")
        for student in (10050, 10069, 10105, 10131, 10147, 20053, 26000, 26013):
            self.assertEqual(R[str(student)]["priority"], "heal")
        self.assertEqual(R["20041"]["priority"], "copy")
        self.assertEqual(R["20060"]["targetCount"], 2)
        self.assertEqual(R["26003"]["target"], "area")
        self.assertEqual(R["26003"]["movement"], "nearest")
        self.assertEqual(R["10102"]["target"], "area")
        self.assertEqual(R["10098"]["movement"], "self")
        self.assertEqual(R["20038"]["movement"], "both")
        self.assertEqual(R["16019"]["targetOptions"], ["enemy", "other"])
        for key, v in R.items():
            if v["target"] in ("ally", "other"):
                self.assertIn(v["priority"], {"attack", "heal", "cleanse", "copy"}, key)
            if "movement" in v:
                self.assertEqual(v["target"], "area", key)
            if "targetOptions" in v:
                self.assertEqual(v["targetOptions"][0], v["target"], key)
                self.assertTrue(set(v["targetOptions"]) <= TARGETS, key)
            if "formTargets" in v:
                self.assertEqual(v["target"], v["formTargets"][0], key)
                self.assertTrue(set(v["formTargets"]) <= TARGETS)
                self.assertEqual(set(map(int, v["formEffects"])), set(range(1, len(v["formTargets"]))))

    def test_alternate_windows(self):
        self.assertEqual(R["10086"]["formTargets"], ["self", "area", "area", "area"])
        self.assertEqual(R["10086"]["formEffects"]["3"], [])
        self.assertEqual(R["10086"]["stance"]["refreshForms"], [1, 2])
        for form in ("1", "2"):
            refreshed, = R["10086"]["formEffects"][form]
            self.assertEqual(refreshed["duration"], 10)
            self.assertEqual(refreshed["recipient"], "self")
            self.assertTrue(refreshed["refresh"])
        self.assertFalse(R["10122"]["stance"]["refreshForms"])
        self.assertEqual(R["10122"]["formTargets"], ["enemy", "self", "self", "enemy"])
        self.assertEqual(R["10122"]["formEffects"]["1"][0]["duration"], 30)
        self.assertEqual(R["10134"]["formTargets"], ["enemy", "enemy", "self"])
        self.assertEqual(R["16018"]["formEffects"]["2"][0]["duration"], 40)
        self.assertEqual(R["20060"]["formTargets"], ["ally", "team"])
        self.assertEqual(R["20060"]["formEffects"]["1"][0]["duration"], 28)
        self.assertEqual(R["10149"]["effects"][0]["group"], "ex141")
        self.assertEqual(R["10149"]["formEffects"]["1"][0]["group"], "ex143")
        self.assertEqual(window(13010)["durationByLevel"], [15, 15, 20, 20, 25])
        self.assertEqual(window(16003)["durationByLevel"], [0, 0, 3.6, 3.6, 4.1])
        self.assertEqual(window(16003)["minEx"], 3)
        self.assertEqual(window(20032, 1)["minEx"], 3)
        self.assertEqual(window(10154)["recipient"], "self")
        self.assertEqual(window(10098)["recipient"], "self")
        self.assertEqual(window(20061)["armor"], "HeavyArmor")
        self.assertEqual(window(20057)["armor"], "LightArmor")
        self.assertEqual(window(20013)["armor"], "HeavyArmor")
        self.assertEqual(R["20055"]["conditionalEffects"][0]["effects"][0]["duration"], 9)
        self.assertEqual(R["20052"]["conditionalEffects"][0]["chanceByLevel"], [0.122, 0.244, 0.366, 0.488, 0.61])
        self.assertNotIn("pctByLevel", window(10156))
        self.assertEqual(window(10156)["flatByLevel"][-1], 1001)

    def test_fee_classification(self):
        for key, row in R.items():
            tags = row["costTags"]
            self.assertTrue(tags, key)
            self.assertEqual(len(set(tags)), len(tags), key)
            if "standard" in tags:
                self.assertEqual(tags, ["standard"])
                self.assertNotIn("fee", row)
                self.assertNotIn("conditionalFee", row)
            if "conditionalFee" not in row:
                continue
            evt = row["conditionalFee"]
            self.assertIn(evt["skill"], ("ns", "ex", "ss"))
            self.assertIn(evt["kind"], {"flat", "extraCut", "extraSpend", "overdraft", "gain", "regen"})
            if "byLevel" in evt:
                self.assertEqual(len(evt["byLevel"]), 5 if evt["skill"] == "ex" else 10)
                self.assertEqual(evt["value"], evt["byLevel"][-1])
            if "nsLag" in evt:
                self.assertEqual(evt["skill"], "ns")
                self.check_frames(evt["nsLag"])
            if "lag" in evt:
                self.assertEqual(evt["skill"], "ex")
                self.check_frames(evt["lag"])
        self.assertEqual([k for k,v in R.items() if "half" in v["costTags"]], ["10035", "10110", "20022", "20055"])
        self.assertEqual(R["10117"]["conditionalFee"]["byLevel"], [1, 1, 1, 1, 2])
        self.assertEqual(R["10117"]["conditionalFee"]["lag"], 3.2)
        self.assertEqual(R["10121"]["conditionalFee"]["count"], 2)
        self.assertEqual(R["10121"]["conditionalFee"]["value"], 1259)
        self.assertEqual(R["10140"]["conditionalFee"]["value"], 854)
        self.assertEqual(R["10048"]["conditionalFee"]["value"], 2)
        self.assertEqual(R["10115"]["conditionalFee"]["byLevel"], [1]*6 + [2]*3 + [3])
        self.assertEqual(R["20015"]["conditionalFee"]["byActivation"], [1, 2, 3])
        self.assertEqual(R["10031"]["conditionalFee"]["maxStacksBySs"][-1], 6)
        self.assertEqual(R["10031"]["conditionalFee"]["value"], 0.7)
        self.assertEqual(R["13007"]["conditionalFee"]["uses"], 2)
        self.assertEqual(R["20064"]["conditionalFee"]["floor"], -5)
        self.assertEqual(R["20048"]["conditionalFee"]["duration"], 26)
        self.assertEqual(R["20026"]["conditionalFee"]["limit"], 3)

    def test_scope_and_extension(self):
        self.assertEqual([e["recipient"] for e in R["10106"]["effects"]], ["back", "back", "self", "self"])
        self.assertEqual([e["group"] for e in R["10106"]["effects"]], ["ex109", "ex111", "ex9", "ex11"])
        self.assertAlmostEqual(window(10112)["lag"] - window(10112, 1)["lag"], 1/30)
        self.assertEqual(window(10138, 1)["recipient"], "back")
        self.assertTrue(window(16014)["excludeSelf"])
        self.assertEqual(window(10127)["maxTargets"], 3)
        self.assertEqual(window(10127, 1)["recipient"], "self")
        self.assertEqual(window(10061, 1)["recipient"], "self")
        self.assertAlmostEqual(window(10061, 1)["lag"] - window(10061)["lag"], 40/30)
        self.assertEqual(window(10070, 1)["minEx"], 3)
        self.assertEqual(window(10070, 2)["minEx"], 5)
        self.assertEqual(window(20032)["extensionKind"], "buff")
        self.assertEqual(window(20052)["extensionKind"], "debuff")
        self.assertEqual(window(10040)["extensionKind"], "debuff")
        self.assertEqual(window(10156)["extensionKind"], "buff")
        self.assertNotEqual(window(10156)["extensionKind"], R["10156"]["weaponExtend"]["kind"])
        self.assertEqual(R["20062"]["conditionalEffects"][0]["afterShield"], 10)

    def test_spending_and_amount_units(self):
        self.assertEqual(fee(10011)["initialScale"], 38344)
        self.assertEqual(fee(10144)["initialPerMemberScale"], 7138)
        self.assertTrue(fee(10144)["initialExclusive"])
        self.assertEqual(fee(10144)["initialLimit"], 6)
        self.assertEqual(fee(10017)["passiveLimit"], 3)
        self.assertEqual(R["20041"]["copyCost"], dict(baseReduction=1, floor=0, uses=1))
        self.assertEqual(R["10081"]["spentStacks"]["nsStacksByLevel"], [10]*6+[20]*4)
        self.assertEqual(R["16016"]["spentStacks"]["onSelfEx"], 5)
        buddies = R["20060"]["spentStacks"]
        self.assertEqual(buddies["cap"] / buddies["perPaidEx"], 4)
        self.assertNotIn("perCost", buddies)
        for k, row in R.items():
            self.assertEqual("spentStacks" in row["costTags"], "spentStacks" in row, k)
            if row.get("conditionalFee", {}).get("kind") == "gain":
                event = row["conditionalFee"]
                self.assertEqual(len(event["scaleByLevel"]), len(event["byLevel"]))
                for raw, display in zip(event["scaleByLevel"], event["byLevel"]):
                    self.assertLess(abs(raw / 10000 - display), 0.1)

    def test_frame_provenance(self):
        for k,v in R.items():
            for f in v.get("healTimings", []):
                self.check_frames(f["lag"])
                self.assertIn(f["recipient"], {"self", "area", "ally"})
            if v.get("observedFrames"):
                self.assertTrue(v["timingSource"].startswith("https://"))
                self.assertTrue(all(type(n) is int and n > 0 for n in v["observedFrames"].values()))
        self.assertEqual([x["recipient"] for x in R["10147"]["healTimings"]], ["ally", "self"])
        self.assertGreater(R["10147"]["healTimings"][1]["lag"], R["10147"]["healTimings"][0]["lag"])
        self.assertEqual(R["20027"]["observedFrames"]["attackHit"] - R["20027"]["observedFrames"]["defenseDown"], 5)
        self.assertGreater(R["20041"]["observedFrames"]["copyReady"], R["20041"]["observedFrames"]["attackUp"])
        self.assertEqual(R["10135"]["observedFrames"], {"manualField": 73, "autoField": 60})
        self.assertEqual(R["20060"]["observedFrames"], {"form1Buff": 60, "form1FlowerBuff": 54})
        self.assertEqual(R["20054"]["observedFrames"]["summon"], 30)
        self.assertEqual(R["20054"]["healTimings"][0]["lag"]*30, 45)

    def test_no_duplicate_plan_ids(self):
        tree = ast.parse(Path(build.__file__).read_text(encoding="utf-8"))
        assignments = [n for n in tree.body if isinstance(n, ast.Assign) and
                       isinstance(n.targets[0], ast.Name) and n.targets[0].id == "PLAN"]
        ids = [n.value for n in assignments[0].value.keys]
        self.assertEqual(ids, sorted(set(ids)))

    @unittest.skipUnless(RAW, "No Schale DB source file available")
    def test_source(self):
        self.assertEqual(build.build(RAW), R)
        self.assertEqual(set(R), set(RAW))
        with_cost = set()
        missing_lag = []
        for key, student in RAW.items():
            for base in student["Skills"].values():
                for skill in [base] + base.get("ExtraSkills", []):
                    if re.search(r"cost|redraw", skill.get("Desc", ""), re.I):
                        with_cost.add(key)
                    for e in skill.get("Effects", []):
                        if "Cost" in e["Type"] or "RegenCost" in e.get("Stat", ""):
                            with_cost.add(key)
                        if e["Type"] == "Damage" and "ApplyFrame" in e:
                            missing_lag.append(key)
        classified = {key for key, r in R.items() if r["costTags"] != ["standard"]}
        self.assertFalse(with_cost - classified, "Review new cost and redraw mechanics")
        self.assertFalse(missing_lag, "Review newly supplied damage timing fields")
        self.assertEqual(RAW["10059"]["Skills"]["Ex"]["Effects"][0]["Hits"], [500] * 10 + [5000])
        self.assertEqual([s["Cost"][-1] for s in RAW["10086"]["Skills"]["Ex"]["ExtraSkills"]], [0] * 3)
        for key, rule in R.items():
            ex = RAW[key]["Skills"]["Ex"]
            self.assertEqual(len(set(ex["Cost"])) > 1, "exLevel" in rule["costTags"], key)
            extras = [s for s in ex.get("ExtraSkills", []) if "Cost" in s]
            self.assertEqual(len(extras), len(rule.get("formEffects", {})), key)
            if rule["target"] == "other":
                self.assertTrue(any("AllyMain" in e.get("Target", []) for e in ex["Effects"]), key)
            if "one ally except self" in ex["Desc"]:
                self.assertIn(rule["target"], ("ally", "other"), key)
            text = ex["Desc"] + str(ex.get("Parameters", []))
            for e in rule["effects"]:
                if key != "10003":  # Peroro's lifetime only appears on its Summon effect.
                    self.assertIn(f'{e["duration"]:g}s', text, key)
        print("Source", len(RAW), "students, SHA-256", sha256(SOURCE.read_bytes()).hexdigest())
        print(len(with_cost), "students with a cost or redraw mention reviewed")


if __name__ == "__main__":
    print(len(R), "rules,", sum(len(r["effects"]) for r in R.values()), "windows,",
          sum("fee" in r for r in R.values()), "fee rules,",
          sum("conditionalFee" in r for r in R.values()), "conditional fee rules,",
          sum("weaponExtend" in r for r in R.values()), "duration modifiers")
    unittest.main()
