"""Read the seventh video's panel and slot log. No hit or timing fit input."""
import json, csv
from pathlib import Path
here = Path(__file__).resolve().parent
source = here.parent / 'extraPanel9'
def rows(name):
    with (source/name).open(encoding='utf-8-sig',newline='') as f:
        return list(csv.DictReader(f))
def as_num(x):
    return int(x) if x else None
slots=rows('slots.csv')
people={r['学生']:r for r in rows('panels.csv')}
panel=[]
totals=[]
for zh,en in zip(['忧','未花','茜','真纪','亚子','日鞠'],['Ui','Mika','Akane','Maki','Ako','Himari']):
    r=people[zh]
    panel.append([en,int(r['等级']),as_num(r['星级']),as_num(r['专武等级']),as_num(r['羁绊']),r['装备阶'].lstrip('T') or None,as_num(r['攻击']),r['技能EX普通强化子技能'] or None,None if en=='Mika' else float(r['播放器秒'])])
    totals.append(int(r['结算伤害']))
assert sum(totals)==7_000_000
fees=[]
for r in slots:
    faces=[r[k] for k in ['left','middle','right']]
    fees.append([float(r['video']),float(r['t']),as_num(r['cost']),*faces,int(r['step']),r['stable'] or None,as_num(r['blank']),r['note']])
assert all(a[1] < b[1] for a,b in zip(fees,fees[1:]))
(here/'entry.json').write_text(json.dumps(dict(panels=panel,totals=totals,slots=fees),ensure_ascii=False,indent=1)+'\n')
print('记录',len(fees),'手牌',sum(r[7]!=None for r in fees))
