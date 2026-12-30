"""Pack the app into a self-contained HTML file. Python 3.9+, no dependencies."""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent

def read(name):
    return (ROOT / name).read_text(encoding='utf-8')

def build():
    html = read('index.html')
    # Keep executable JavaScript separate from read-only observations.
    source = json.loads(read('observations.json'))
    other = json.loads(read('holdout.json'))
    source.update(other['observations'])
    obs=json.dumps(source, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
    book=json.loads(read('records.json'))
    book['factors']=json.loads(read('factors.json'))
    book['holdout']=other['summary']
    for key, value in other['records'].items():
        if isinstance(value,list):
            book[key].extend(value)
        else:
            book[key].update(value)
    records=json.dumps(book, ensure_ascii=False,separators=(',',':')).replace('<', r'\u003c')
    pieces = dict(READINGS=records,STYLE=read('style.css'), ENGINE=read('model.js'), OBS=obs, APP='\n'.join(read(n+'.js') for n in ['evidence','microscope','variants','inspections','overview','holdout','toggles','scope','app']))
    for label, src in pieces.items():
        token = '/*' + label + '*/'
        if html.count(token) != 1:
            raise ValueError('Template marker invalid: ' + token)
        html = html.replace(token, src)
    return html

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('output', nargs='?', type=Path, default=ROOT / 'BinahLab09.html')
    target = parser.parse_args().output.resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(build(), encoding='utf-8')
    print(target)
