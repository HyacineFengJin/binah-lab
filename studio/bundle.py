"""Assemble a single offline document from reviewed modules. No package manager."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def read(name):
    return (ROOT / name).read_text(encoding="utf-8")


def build():
    spec = json.loads(read("manifest.json"))
    data = {field: json.loads(read(name)) for field, name in spec["data"].items()}
    encoded = json.dumps(data, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    encoded = encoded.replace("<", r"\u003c").replace("\u2028",r"\u2028").replace("\u2029",r"\u2029")

    def scripts(key):
        source = "\n;\n".join(read(file) for file in spec[key])
        if re.search(r"</script|<!--", source, re.I):
            raise ValueError(f"Unexpected script delimiter in {key}")
        return source

    html = read("template.html")
    # Keep measurements out of the simulation and optimizer worker.
    samples = json.loads(read("combat/fixtures.json"))
    notes = json.loads(read("../observations.json"))
    notes.update(json.loads(read("../holdout.json"))["observations"])
    for item in samples:
        src = notes[item["name"]]
        item.update({k:src.get(k) for k in ("label","note","hand")})
    observations = json.dumps(samples, separators=(",",":"), ensure_ascii=False, allow_nan=False)
    observations = observations.replace("<", r"\u003c").replace("\u2028",r"\u2028").replace("\u2029",r"\u2029")
    payloads = {
        "STYLE": read("base.css") + "\n" + read("dialogs.css") + "\n" + read("mobile.css"),
        "CORE": "globalThis.BAData=" + encoded + ";\n" + scripts("core"),
        "ADDONS": "globalThis.BAReadings=" + observations + ";\n" + scripts("addons"),
        "UI": "\n".join(read("ui/"+name) for name in spec["ui"]),
    }
    for key, src in payloads.items():
        marker = "/*" + key + "*/"
        if html.count(marker) != 1:
            raise ValueError(f"Missing or duplicated marker {key}")
        html = html.replace(marker, src)
    return html


if __name__ == "__main__":
    import sys
    target = Path(sys.argv[1]) if len(sys.argv)>1 else ROOT.parent / "BATimeline.html"
    target.write_bytes(build().encode("utf-8"))
    print(target)
