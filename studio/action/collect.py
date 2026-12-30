"""Extract tick windows from the existing video ledger. No damage data is used."""
from pathlib import Path
import csv,json,re

HERE=Path(__file__).parent
SOURCE=HERE.parent.parent
def ticks(t): return round(float(t)*30)
def rows(name):
    with (SOURCE / (name+'.csv')).open(encoding='utf-8-sig') as f:
        yield from csv.DictReader(f)

cases={}
for src in ['扣费与补牌','新片扣费与补牌']:
    for row in rows(src):
        if row['原牌']!='未花': continue
        case=cases.setdefault(row['样例'],dict(casts=[],ex=[],other=[]))
        case['casts'].append(ticks(row['模型支付秒']))

for src in ['逐段实测','新片独立核对']:
    for row in rows(src):
        case=cases[row['样例']]
        case['video']=row['原片'].split('?')[0]
        case['ex'].append([int(row['轮']),int(row['段']),ticks(row['跳血前战斗秒'])+1,ticks(row['跳血后战斗秒'])])

for case_id,observations in json.loads((SOURCE/'records.json').read_text())['extra'].items():
    for row in observations:
        if re.fullmatch(r'aa[1-5]|ns[1-3]|banner|meteor|flat|flatNS',row[0]):
            cases[case_id]['other'].append([row[0],row[1],ticks(row[3])+1,ticks(row[6])])

(HERE/'windows.json').write_text(json.dumps(cases,separators=(',',':'))+'\n')
