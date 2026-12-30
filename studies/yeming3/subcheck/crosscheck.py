"""Check the independent screen reads, keeping the original material intact."""
from pathlib import Path
import csv
import json

root=Path(__file__).resolve().parent
readings=list(csv.DictReader((root/'frames.csv').open(encoding='utf-8')))
for prev,row in zip(readings,readings[1:]):
    assert float(prev['video']) < float(row['video'])
    assert float(prev['t']) <= float(row['t'])
    assert int(prev['hp']) >= int(row['hp'] or 0)
    assert prev['shield']=='x2'
assert readings[-1]['hp']=='' and readings[-1]['shield']=='无血条'
at={r['video']:r for r in readings}
hits=json.loads((root.parent/'b3.json').read_text(encoding='utf-8'))
assert len(hits)==11
def point(v):
    row=at[v]
    return [float(v),float(row['t']),int(row['hp'] or 0)]
def span(a,b):
    return point(a)[2]-point(b)[2]
def replace(i,a,b,raw,quality,remark):
    hits[i-1]=point(a)+point(b)+[raw,quality,remark]
replace(1,'87.3118','87.3387',85099,'text','v87.4081 t64.567 最下行可读 85,099，窗内其余 4,496。后续独立扣 2,064，v87.4292 小字覆盖主字。')
replace(6,'88.2378','88.2767',61455,'split','新平台 1,025,512，合计 64,939。v88.3327 小字 3,484，后面主字被压住，按两笔拆得 61,455。另扣 2,918 至 1,022,594。')
replace(7,'88.4430','88.4619',None,'mix','合计 63,673。若计入 4,209，上界 59,464。若再计入被遮挡的疑似 2,757，余 56,707。')
replace(8,'88.5609','88.5757',None,'mix','合计 82,247。v88.6213 t65.767 前景 16,501 清晰，若在此窗则主字至多 65,746。另扣 1,666。')
replace(11,'90.4106','90.4558',724715,'kill','同一轮回放中 v90.4106 仍余 720,068，v90.4558 飘字 724,715，蓝盾和血条一起消失，至少溢出 4,647。')
for i,r in enumerate(hits):
    assert r[0]<r[3] and r[1]<r[4] and r[2]>r[5]
    if i>0: assert hits[i-1][3]<=r[0] and hits[i-1][4]<=r[1] and hits[i-1][5]>=r[2]
assert span('87.3118','87.3387')-85099==4496
assert span('87.3387','87.4081')==2064
assert span('88.2378','88.2767')-3484==61455
assert span('88.2767','88.3327')==2918
assert span('88.3589','88.4149')==2745+4239
assert span('88.4430','88.4619')-4209==59464==56707+2757
assert span('88.4619','88.5231')==1704+1668
assert span('88.5609','88.5757')-16501==65746
assert span('88.6213','88.6578')==1666
assert span('88.8986','89.8775')==30770
summary=[]
assumptions=[
    ('按新血量平台和直接主字',64939,63673,82247),
    ('加用第 6 段两笔拆分',61455,63673,82247),
    ('再扣第 7 段 4209、第 8 段 16501',61455,59464,65746),
    ('再试第 7 段 2757',61455,56707,65746)]
for label,h6,h7,h8 in assumptions:
    subtotal=sum((h6 if i==6 else h7 if i==7 else h8 if i==8 else row[6]) for i,row in enumerate(hits[:10],1))
    total=subtotal+hits[10][2]
    summary.append(dict(assumption=label,hit1=hits[0][6],hit6=h6,hit7=h7,hit8=h8,first_ten_cap=subtotal,effective_cap=total))
with (root/'bounds.csv').open('w',newline='',encoding='utf-8') as f:
    out=csv.DictWriter(f,fieldnames=summary[0].keys(),lineterminator='\n')
    out.writeheader()
    out.writerows(summary)
(root/'b3.cross.json').write_text('[\n  '+',\n  '.join(json.dumps(r,ensure_ascii=False) for r in hits)+'\n]\n',encoding='utf-8')
print(len(readings),'readings,',len(hits),'windows')
print('Shield last observed',readings[-2]['t'],'HUD gone by',readings[-1]['t'])
print([r['effective_cap'] for r in summary])
