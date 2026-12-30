"""Compile only public files for Cloudflare Pages. Python 3.9+, no dependencies."""
import base64
from hashlib import sha256
import re
from build import ROOT, build


def digest(text):
    return base64.b64encode(sha256(text.encode('utf-8')).digest()).decode('ascii')


def main():
    html = build()
    output = ROOT / 'public'
    output.mkdir(exist_ok=True)
    scripts = re.findall(r'<script(?: [^>]*)?>(.*?)</script>', html, flags=re.S)
    if len(scripts) != 2:
        raise ValueError('Expected two self-contained scripts')
    allowed = ' '.join("'sha256-" + digest(s) + "'" for s in scripts)
    policy = (
        "default-src 'none'; script-src " + allowed +
        "; style-src 'unsafe-inline'; img-src 'self' data: blob:; worker-src blob:;"
        " base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'"
    )
    headers = [
        "/*",
        "  Content-Security-Policy: " + policy,
        "  X-Content-Type-Options: nosniff",
        "  Referrer-Policy: no-referrer",
        "  X-Frame-Options: DENY",
        "  Permissions-Policy: camera=(), microphone=(), geolocation=()",
        "  Cache-Control: public, max-age=0, must-revalidate, no-transform",
    ]
    (output / '_headers').write_bytes(('\n'.join(headers) + '\n').encode('utf-8'))
    (output / 'index.html').write_bytes(html.encode('utf-8'))
    (output / '404.html').write_bytes((
        '<!doctype html><html lang="zh-CN"><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        '<title>找不到页面 · Binah Lab</title>'
        '<style>body{font:16px/1.7 system-ui,sans-serif;color:#112d45;background:#f1f5f9;'
        'margin:18vh auto;padding:1rem;max-width:36rem}a{color:#135ccd}</style>'
        '<main>BINAH LAB · 404<h1>这个页面不存在</h1>'
        '<a href="/">回到六人排轴与逐段复核</a></main></html>'
    ).encode('utf-8'))
    print('Cloudflare Pages • public/index.html •', len(html.encode('utf-8')), 'bytes')


if __name__ == '__main__':
    main()
