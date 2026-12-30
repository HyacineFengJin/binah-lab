"""Check the archived inputs and the two seventh-run readings without writing files."""
from hashlib import sha256
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def read(name):
    return json.loads((HERE / name).read_text(encoding='utf-8'))


def verify(base, hashes):
    for name, expected in hashes.items():
        path = (HERE / base / name).resolve()
        if not path.is_relative_to(HERE) or sha256(path.read_bytes()).hexdigest() != expected:
            raise ValueError(f'输入校验失败 {base}/{name}')


def manifest(name):
    file = HERE / name
    pairs = [line.split(None, 1) for line in file.read_text(encoding='utf-8').splitlines()]
    verify(file.parent, {path: digest for digest, path in pairs})


for name in ('fit6/sha256.txt', 'yeming1/frozen.txt', 'extraPanel9/tested.txt'):
    manifest(name)
verify('fit6/frozen', read('sense9/sample.json')['sourceSHA256'])
verify('fit6/frozen', read('roll9/snapshot.json')['inputs'])
verify('refill9', {'engine.cjs': read('refill9/data.json')['source']['model.js']})
trial = read('bonus9/version.json')['source']
verify('bonus9/frozen', {'model.js': trial['model.js']})
verify('late9/frozen', {'evidence.js': trial['evidence.js']})
windows = read('panel7/constraints/windows.json')
verify('panel7/constraints', windows['sha256'])

old = read('holdout7/initial/ref-before-cross.json')
new = read('holdout7/holdout.json')
if (HERE / 'holdout7/holdout.json').read_bytes() != (HERE.parent / 'holdout.json').read_bytes():
    raise ValueError('第七局网页输入与复算结果不一致')
bursts = new['records']['bursts']
for b, source in zip(bursts, ('firstcross7/b1.cross.json', 'yeming2/b2.json', 'yeming3/subcheck/b3.cross.json'), strict=True):
    if b['hits'] != read(source):
        raise ValueError(f'逐段结果与读数不一致 {source}')
if bursts[0]['possibleOther'] != read('firstcross7/conditions.json')['clearCandidates']:
    raise ValueError('首发小字的条件上界不一致')
if not all(row in new['records']['extra']['yeming'] for row in read('firstcross7/icons.json')):
    raise ValueError('降防图标记录缺失')

# The original panel test used the older windows. The reread narrowed two
# intervals without altering any HP or assigned damage values.
changed = []
if len(windows['rows']) != 33:
    raise ValueError('面板检验需要 33 个观测窗')
for i, row in enumerate(windows['rows']):
    volley, hit = divmod(i, 11)
    before = old['records']['bursts'][volley]['hits'][hit]
    after = bursts[volley]['hits'][hit]
    if row[1:9] != before[:8] or row[0] != f'{volley+1}-{hit+1}':
        raise ValueError(f'面板检验与原始窗口不一致 {row[0]}')
    if (before[2], before[5]) != (after[2], after[5]):
        raise ValueError(f'首发复读改变了段前或段后血量 {row[0]}')
    if before[6:8] != after[6:8] or not before[1] <= after[1] < after[4] <= before[4]:
        raise ValueError(f'复读改变了归属或扩大了观测窗 {row[0]}')
    if before[1:5:3] != after[1:5:3]:
        changed.append(row[0])
if changed != ['1-7', '1-8']:
    raise ValueError(f'复读窗口变化与记录不一致 {changed}')
print('快照校验通过。第七局 33 个窗口中仅首发第 7、8 段收窄，血量及已归属金额一致。')
