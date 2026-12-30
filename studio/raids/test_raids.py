"""Offline checks for the published preset file. No downloads or raw data needed."""
from collections import Counter
import json
from pathlib import Path
import unittest


HERE = Path(__file__).resolve().parent
ROWS = json.loads((HERE / "raids.json").read_text(encoding="utf-8"))
LEVELS = {"NORMAL": 17, "HARD": 25, "VERYHARD": 35, "HARDCORE": 50,
          "EXTREME": 70, "INSANE": 80, "TORMENT": 90, "LUNATIC": 90}
# Independent review fixture: total HP, DEF at pull, duration, supported terrain.
INSANE = {
    "binah": (7_700_000, 5000, 180, "outdoor urban"),
    "chesed": (6_400_000, 100, 240, "indoor outdoor"),
    "shirokuro": (20_000_000, 700, 240, "urban indoor"),
    "hieronymus": (24_000_000, 2900, 240, "indoor urban"),
    "kaiten": (16_000_000, 333, 180, "outdoor urban"),
    "perorodzilla": (22_000_000, 6000, 240, "indoor outdoor"),
    "hod": (2_800_000, 100, 240, "urban indoor"),
    "goz": (30_000_000, 100, 240, "indoor outdoor"),
    "gregorius": (140_000_000, 1000, 240, "indoor"),
    "hovercraft": (30_500_000, 420, 240, "outdoor"),
    "kurokage": (46_000_000, 6000, 240, "urban"),
    "geburah": (87_000_000, 2500, 240, "outdoor"),
    "yesod": (14_700_000, 100, 270, "urban"),
    "drumbarka": (100_000_000, 1200, 270, "urban"),
    "nightmare": (50_000_000, 700, 240, "indoor urban"),
}
INDEX = {row["boss"]["id"]: row for row in ROWS}


def boss(key):
    return INDEX[key]["boss"]


def thresholds(key):
    return [phase["hp"] for phase in boss(key).get("phases", [])]


class RaidTests(unittest.TestCase):
    def test_coverage(self):
        expected = set()
        for name, (_, _, _, maps) in INSANE.items():
            for terrain in maps.split():
                for difficulty in LEVELS:
                    if name in ("chesed", "shirokuro") and difficulty == "LUNATIC":
                        continue
                    slug = f"{name}-{difficulty.lower()}-{terrain}"
                    expected.add(slug)
                    if name == "binah" and difficulty in ("EXTREME", "INSANE"):
                        expected.add(slug + "-legacy")
        self.assertEqual(set(INDEX), expected)
        self.assertEqual(len(ROWS), len(INDEX))
        self.assertEqual(Counter(row["version"] for row in ROWS), {"jp": 188, "legacy": 4})

    def test_schema_and_bounds(self):
        for row in ROWS:
            b = row["boss"]
            with self.subTest(b["id"]):
                self.assertEqual(row["stage"], b["name"])
                self.assertIn(row["stage"], row["aliases"])
                self.assertEqual(len(row["aliases"]), len(set(row["aliases"])))
                self.assertTrue(all(type(a) is str and a.strip() for a in row["aliases"]))
                self.assertTrue(row["source"])
                self.assertTrue(all(type(x) is int and x > 0 for x in row["source"]))
                self.assertEqual(LEVELS[row["difficulty"]], b["level"])
                self.assertIn(b["armor"], {"HeavyArmor", "LightArmor", "Unarmed", "ElasticArmor"})
                self.assertIn(b["bullet"], {"Normal", "Explosion", "Pierce", "Mystic", "Sonic"})
                self.assertEqual(b["bullet"] == "Normal", b["level"] < 80)
                self.assertEqual(row["duration"], INSANE[b["mechanic"]][2])
                self.assertLessEqual(len(b.get("phases", [])), 10)
                self.assertGreater(b["hp"], 0)
                previous = b["hp"]
                for p in b.get("phases", []):
                    self.assertGreater(p["hp"], 0)
                    self.assertLess(p["hp"], previous)
                    self.assertEqual((p["warn"], p["move"]), (0, 0))
                    previous = p["hp"]
                for target in [b] + b.get("phases", []):
                    for k in ("hp", "def", "attack", "evade", "critRes", "critDmgRes",
                              "damagedRatio", "groggy", "groggyTime"):
                        if target is not b and k not in target:
                            continue
                        if k != "groggyTime":
                            self.assertIs(type(target[k]), int)
                        self.assertGreaterEqual(target[k], 0)
                        self.assertLessEqual(target[k], {"critDmgRes": 30000, "groggyTime": 1800}
                                             .get(k, 2_000_000_000))

    def test_insane_matrix(self):
        for name, (hp, defense, duration, maps) in INSANE.items():
            for terrain in maps.split():
                key = name + "-insane-" + terrain
                with self.subTest(key):
                    self.assertEqual((boss(key)["hp"], boss(key)["def"], INDEX[key]["duration"]),
                                     (hp, defense, duration))

    def test_version_separation(self):
        for terrain in ("outdoor", "urban"):
            key = "binah-insane-" + terrain
            self.assertEqual(thresholds(key), [4_620_000, 1_925_000])
            self.assertEqual(boss(key)["groggy"], 2_310_000)
            self.assertEqual(boss(key)["groggyTime"], 10)
            old = key + "-legacy"
            self.assertEqual(thresholds(old), [4_000_000, 1_500_000])
            self.assertEqual(boss(old)["hp"], 7_000_000)
            self.assertEqual(boss(old)["groggy"], 2_100_000)
            self.assertIn("旧版", boss(old)["note"])
            ex = "binah-extreme-" + terrain
            self.assertEqual((boss(ex)["hp"], boss(ex + "-legacy")["hp"]), (4_500_000, 6_000_000))
            self.assertEqual(thresholds(ex + "-legacy"), [])

    def test_serial_targets(self):
        cases = {
            "shirokuro-insane-urban": ([7302600, 7302601], [10_000_000], [700]),
            "hovercraft-insane-outdoor": ([610220601, 610220602], [18_000_000], [420]),
            "kaiten-insane-urban": ([7404604, 7404600], [10_000_000], [420]),
            "yesod-insane-urban": ([613140601, 613140604, 613140605],
                                    [7_200_000, 3_600_000], [5000, 5000]),
            "drumbarka-insane-urban": ([614130601, 614130609], [45_000_000], [2000]),
        }
        for key, (source, phases, defense) in cases.items():
            self.assertEqual(INDEX[key]["source"], source)
            self.assertEqual(thresholds(key), phases)
            self.assertEqual([p["def"] for p in boss(key)["phases"]], defense)
        self.assertEqual(boss("shirokuro-insane-urban")["phases"][0]["attack"], 13000)
        self.assertEqual(boss("hovercraft-insane-outdoor")["phases"][0]["groggyTime"], 32)
        self.assertEqual(boss("kaiten-extreme-urban")["hp"], 12_500_000)
        self.assertEqual(thresholds("kaiten-extreme-urban"), [7_500_000])
        self.assertEqual(thresholds("kaiten-lunatic-urban"), [120_000_000, 60_000_000])

    def test_map_selection(self):
        for terrain, entity, phases in [
            ("outdoor", 7405600, [15_000_000, 7_500_000]),
            ("indoor", 7305600, [5_500_000, 3_000_000]),
        ]:
            key = "perorodzilla-insane-" + terrain
            self.assertEqual(INDEX[key]["source"], [entity])
            self.assertEqual(thresholds(key), phases)
        self.assertIn("未在", boss("nightmare-insane-urban")["note"])

    def test_scale_and_defaults(self):
        self.assertEqual(boss("yesod-torment-urban")["critDmgRes"], 30000)
        self.assertEqual(boss("yesod-insane-urban")["critDmgRes"], 5000)
        self.assertEqual(boss("shirokuro-insane-urban")["critRes"], 100)
        self.assertEqual(boss("geburah-insane-outdoor")["groggyTime"], 11.3)
        self.assertEqual(boss("hod-insane-indoor")["critRes"], 500)
        self.assertEqual(boss("hod-insane-indoor")["damagedRatio"], 19000)
        self.assertEqual(boss("binah-insane-outdoor")["damagedRatio"], 10000)
        self.assertEqual(boss("gregorius-lunatic-indoor")["hp"], 1_250_000_000)
        self.assertEqual(boss("nightmare-insane-indoor")["groggy"], 2_000_000_000)


if __name__ == "__main__":
    unittest.main()
