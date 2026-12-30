"""Rebuild the event windows from hand-read frames. No network, standard library."""
from pathlib import Path
import csv
import json
import sys

ROOT = Path(__file__).resolve().parent
URL = 'https://www.bilibili.com/video/BV1pF411S7v1/'
# key, first/last display locator, main numeral, numeral locator, read quality, caution
events = [
 ('NS1-banner','26.970','27.023',None,None,'banner','未花上方出现星之呼唤'),
 ('NS1-1','27.935','28.002',5810,'28.024','both','显示数字时另掉1948'),
 ('NS1-2','28.024','28.056',7163,'28.143','both','后续飘字吻合'),
 ('NS1-3','28.143','28.167',None,None,'mixed','多字重叠，7455仅为上限'),
 ('NS2-banner','51.320','51.405',None,None,'banner','星之呼唤与忧的传授知识均出现'),
 ('NS2-1','53.071','53.092',35192,'53.111','both','显示数字时另掉4913'),
 ('NS2-2','53.185','53.213',28366,'53.213','both','真纪亦在开火'),
 ('NS2-3','53.312','53.333',26725,'53.454','both','收枪后数字仍清楚'),
 ('AA-1','74.722','74.734',15670,'74.813','both','与真纪同时开火，显示数字时另掉2621'),
 ('AA-2','74.813','74.890',17483,'74.890','text','余3347未分解'),
 ('AA-3','74.890','74.961',14014,'75.028','text','其余3406和1652可核，数字滞后'),
 ('AA-4','75.028','75.042',None,None,'mixed','多字重叠，20674仅为上限'),
 ('AA-5','75.080','75.119',12254,'75.152','text','另见1767，后续血条稳定'),
]

def write(name,rows):
    with (ROOT/name).open('w',encoding='utf8',newline='') as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator='\n')
        w.writeheader()
        w.writerows(rows)

def timer(t):
    ms=180000-round(float(t)*1000)
    return f'{ms//60000:02d}:{ms//1000%60:02d}.{ms%1000:03d}'

def tick(t):
    return round(float(t)*30)

with (ROOT/'frames.csv').open(encoding='utf8') as f:
    readings=list(csv.DictReader(f))
frames={x['video']:x for x in readings}
assert len(frames)==len(readings)==59
assert all(float(a['video'])<float(b['video']) and float(a['t'])<=float(b['t'])
           and int(a['hp'])>=int(b['hp']) for a,b in zip(readings,readings[1:]))
model=json.loads((Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'candidate.json').read_text(encoding='utf8'))
assert model['run']=='otogi'
windows=[]
comparison=[]
for key,v0,v1,damage,v_text,quality,note in events:
    a,b=frames[v0],frames[v1]
    assert a['phase']==b['phase']==key.split('-')[0]
    left,right=tick(a['t']),tick(b['t'])
    assert left<right
    hp0,hp1=int(a['hp']),int(b['hp'])
    diff=hp0-hp1
    assert (diff==0)==(quality=='banner')
    t_text=None
    if damage is not None:
        assert str(damage) in frames[v_text]['readable'].split('+')
        t_text=frames[v_text]['t']
        assert tick(t_text)>=right and damage<=diff
        assert (damage==diff)==(quality=='both')
    windows.append(dict(event=key,video0=v0,video1=v1,clock0=timer(a['t']),clock1=timer(b['t']),
        t0=a['t'],t1=b['t'],tick0=left,tick1=right,hp0=hp0,hp1=hp1,drop=diff,
        main=damage,other=(diff-damage if damage else None),text_video=v_text,text_t=t_text,
        quality=quality,attribution='可见技能名' if quality=='banner' else ('普攻候选' if key.startswith('AA') else '技能射击候选'),
        note=note,source=URL+'?t='+str(int(float(v0)))))
    pred=model['rows'][key]
    predicted=pred['tick']
    comparison.append(dict(event=key,first_tick=left+1,last_tick=right,predicted_tick=predicted,
        predicted_t=f'{predicted/30:.5f}',in_window=int(left<predicted<=right),
        shift_min=left+1-predicted,shift_max=right-predicted,
        observed=damage,on_hit_floor=pred.get('lo'),on_hit_ceiling=pred.get('hi'),
        in_damage_range=(int(pred['lo']<=damage<=pred['hi']) if damage else None),model_tags=pred.get('tags')))
assert {r['event']:r['other'] for r in windows if r['quality']=='text'}=={
    'AA-2':3347,'AA-3':3406+1652,'AA-5':1767}
for label in ['NS1','NS2','AA']:
    section=[r for r in comparison if r['event'].startswith(label)]
    narrowest=(max(r['shift_min'] for r in section),min(r['shift_max'] for r in section))
    shots=[r for r in windows if r['event'].startswith(label) and r['quality']!='banner']
    subtotal=sum(r['main'] or 0 for r in shots)
    upper=sum(r['main'] or r['drop'] for r in shots)
    print(f"{label} 预报在窗 {sum(r['in_window'] for r in section)}/{len(section)}，共同整数修正区间 {narrowest}，"
          f"可读主字合计 {subtotal}，未读以窗口补上限 {upper}，期间总掉血 {shots[0]['hp0']-shots[-1]['hp1']}")
print('若各枪均为未花，则命中伤害不符的事件', [r['event'] for r in comparison if r['in_damage_range']==0])
write('windows.csv',windows)
write('comparison.csv',comparison)
