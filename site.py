"""Compile an allow-listed site for Cloudflare Pages. No run-time services."""
import base64
from hashlib import sha256
import re
import zipfile
from build import ROOT, build as build_legacy
from studio.bundle import build


def digest(text):
    return base64.b64encode(sha256(text.encode("utf-8")).digest()).decode("ascii")


def main():
    html = build()
    old = build_legacy().replace(
        '<div class="toptools">',
        '<div class="toptools"><a href="/" style="color:#1861bc;font-weight:700;font-size:14px">← 通用排轴器</a>'
    )
    scripts=re.findall(r"<script(?: [^>]*)?>(.*?)</script>",html+old,flags=re.S)
    if len(scripts) != 4:
        raise ValueError("Unexpected number of scripts")
    allowed=" ".join("'sha256-"+digest(s)+"'" for s in scripts)
    policy=(
        "default-src 'none'; script-src "+allowed+
        "; style-src 'unsafe-inline'; img-src 'self' data: blob:; worker-src blob:;"
        " base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'"
    )
    headers=[
        "/*",
        "  Content-Security-Policy: "+policy,
        "  X-Content-Type-Options: nosniff",
        "  Referrer-Policy: no-referrer",
        "  X-Frame-Options: DENY",
        "  Permissions-Policy: camera=(), microphone=(), geolocation=()",
        "  Cache-Control: public, max-age=0, must-revalidate, no-transform",
    ]
    files={
        "index.html":html,
        "binah/index.html":old,
        "_headers":"\n".join(headers)+"\n",
        "404.html":(
          '<!doctype html><html lang="zh-CN"><meta charset="utf-8">'
          '<meta name="viewport" content="width=device-width, initial-scale=1">'
          '<title>找不到页面 · BA 排轴器</title>'
          '<style>body{font:16px/1.7 system-ui,sans-serif;color:#112d45;background:#f1f5f9;'
          'margin:18vh auto;padding:1rem;max-width:36rem}a{color:#135ccd}</style>'
          '<main>BA TIMELINE · 404<h1>这个页面不存在</h1>'
          '<a href="/">回到排轴器</a></main></html>'
        ),
    }
    output=ROOT/"public"
    output.mkdir(exist_ok=True)
    for file,content in files.items():
        target=output/file
        target.parent.mkdir(exist_ok=True,parents=True)
        target.write_bytes(content.encode("utf-8"))
    extra=[p for p in output.rglob("*") if p.is_file() and p.relative_to(output).as_posix() not in files]
    if extra:
        raise ValueError(f"Unexpected public files {extra}")
    print("Pages",[(f,len(c.encode("utf-8"))) for f,c in files.items()])
    return files


if __name__ == "__main__":
    import sys
    result=main()
    if "--zip" in sys.argv:
        with zipfile.ZipFile(ROOT/'pages.zip','w',compression=zipfile.ZIP_DEFLATED) as z:
            for name,content in result.items():
                z.writestr(name,content.encode("utf-8"))
