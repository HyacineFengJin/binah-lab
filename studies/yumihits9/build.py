"""Repackage the human readings. No inference from model predictions."""
from pathlib import Path
import csv,json
base=Path(__file__).resolve().parent
film='https://www.bilibili.com/video/BV1qk4y1F7G4/'
clips=[]
rows=[['轮','段','扣费前定位秒','扣费前经过秒','扣费后定位秒','扣费后经过秒','原画面秒','原经过秒','原HP','新画面秒','新经过秒','现HP','区间掉血','可读大字或独立掉血','质量','说明','原片']]
for idx in range(1,4):
 p=base/f'round{idx}.txt'
 if not p.exists(): continue
 lines=[x for x in p.read_text().splitlines() if x and not x.startswith('#')]
 cast=[float(v) if v!='-' else None for v in lines[0].split()]
 assert len(cast)==4
 hits=[]
 for j,row in enumerate(lines[1:],start=1):
  s=row.split(maxsplit=8)
  if len(s)==8:s+=['']
  assert len(s)==9,(j,s)
  v0,t0,h0,v1,t1,h1,val,k,note=[(float(x) if i in [0,1,3,4] else int(x)) if i<7 and x!='-' else None if i<7 else x for i,x in enumerate(s)]
  assert k in ['both','hp','mix','text','kill','split','bound','overlap','missing'],(j,s)
  d=h0-h1 if h0!=None and h1!=None else None
  if d!=None:
   assert d>=0 and t0<t1, (j,s)
   assert k!='both' or d==val,(j,d,val)
   assert k!='hp' or d==val,(j,d,val)
   assert val is None or d>=val or k=='kill',(j,d,val)
   assert k!='kill' or h1==0 and val>=h0,(j,s)
  if hits and hits[-1][5]!=None and h0!=None and k!='overlap':
   assert hits[-1][5]>=h0 and hits[-1][4]<=t0,(j,d,s,hits[-1])
  hits.append([v0,t0,h0,v1,t1,h1,val,k,note])
  rows.append([idx,j,*cast,v0,t0,h0,v1,t1,h1,d,val,k,note,film+'?t='+str(max(0,int(v0 or 0)-1))])
 assert len(hits)==11
 clips.append(dict(run='yumi',serial=idx,cast=cast,hits=hits))
 print(idx,'known',sum(1 for q in hits if q[6]!=None),'exact',sum(1 for q in hits if q[7]=='both'),'amount',sum(q[6] or 0 for q in hits),'cap excluding unknown overkill',sum(min(q[6] if q[6]!=None else q[2],q[2]-q[5]) for q in hits if q[2]!=None))
with open(base/'hits.csv','w',encoding='utf-8-sig',newline='') as f:
 csv.writer(f).writerows(rows)
(base/'bursts.json').write_text(json.dumps(clips,ensure_ascii=False,indent=1)+'\n')

# 手选各事件两侧的样本，均指向同一份 cast.csv 中的视频定位秒。
# 不以淡影或手指触摸认定引擎可接受指令。
windows = [
 # 槽位 出牌 补入 扣前 扣后 空槽最后样本 补牌可辨样本 补牌有无更早淡影
 (2,'忧','茜','28.745','28.896','29.288','29.330',None),
 (3,'亚子','日鞠','41.660','41.730','42.024','42.161','42.100'),
 (1,'未花','真纪','45.467','45.553','46.035','46.139','46.080'),
 (3,'日鞠','忧','45.959','46.021','46.340','46.459','46.400'),
 (2,'茜','亚子','46.459','46.486','46.786','46.915','46.850'),
 (3,'忧','未花','60.609','60.653','61.036','61.164','61.092'),
 (3,'未花','日鞠','70.499','70.541','71.380','71.459','71.427'),
 (2,'亚子','茜','71.315','71.380','71.896','71.956',None),
 (3,'日鞠','忧','71.832','71.896','72.444','72.505',None),
 (2,'茜','未花','75.652','75.711','75.983','76.110','76.054'),
 (2,'未花','亚子','81.688','81.763','82.103','82.168',None),
]
with open(base/'cast.csv',encoding='utf-8-sig') as f:
 rows = list(csv.DictReader(f))
assert all(None not in d and len(d)==7 for d in rows)
read={d['video_s']:d for d in rows}
assert len(read)==len(rows)
out = [['次','槽','使用','补入','扣前视频秒','扣后视频秒','扣前费用','扣后费用','扣前经过秒','扣后经过秒','空槽视频秒','淡影视频秒','可辨卡面视频秒','空槽经过秒','淡影经过秒','可辨卡面经过秒','补牌延时下界','补牌延时上界','视频']]
for i,(slot,who,draw,a,b,c,d,faint) in enumerate(windows,1):
 av,bv,cv,dv=[read[x] for x in [a,b,c,d]]
 assert av['card']==bv['card']==who
 assert int(av['slot'])==slot and int(bv['slot'])==slot
 assert int(av['cost'])-int(bv['cost'])==(2 if who=='茜' else 3)
 assert not cv['card'] and cv['stage']=='空槽' or '空' in cv['note']
 assert dv['card']==draw or draw in dv['note']
 lo,hi,empty,new=[float(item['battle_s']) for item in (av,bv,cv,dv)]
 assert lo<hi<empty<new
 fade = float(read[faint]['battle_s']) if faint else None
 assert fade is None or empty<=fade<=new and read[faint]['card']==draw
 if who=='未花':
  cast=clips[sum(w[1]=='未花' for w in windows[:i-1])]['cast']
  assert [float(a),lo,float(b),hi]==cast
 url=film+'?t='+str(int(float(a))-1)
 out.append([i,slot,who,draw,a,b,av['cost'],bv['cost'],lo,hi,c,faint,d,empty,fade,new,round(empty-hi,3),round(new-lo,3),url])
 print(i,who,'→',draw,*out[-1][8:10],*out[-1][13:18])
with open(base/'draws.csv','w',encoding='utf-8-sig',newline='') as f:
 csv.writer(f).writerows(out)

flat=[item for c in clips for item in c["hits"]]
assert len(clips)==3 and len(flat)==33
from collections import Counter
print(Counter(q[7] for q in flat))
known=sum(q[6] or 0 for q in flat if q[7]!='kill')
missing=sum(q[2]-q[5] for q in flat if q[6] is None)
terminal=flat[-1][2]
report=6079876
assert report+148643+50382+694095+27004==7000000
print('已读非击杀主字',known,'未知上限',missing,'末击上限',terminal,'EX有效总量上限',known+missing+terminal)
print('个人结算减EX范围',report-known-missing-terminal,report-known,'末击无并发时上限',report-known-terminal)
# 1-2 之后的血条末位模糊，合并两窗后只减去 1-3 的主字。
p,q=clips[0]['hits'][1:3]
missing += p[2]-q[5]-q[6]-(p[2]-p[5])
print('合并首轮二、三段窗口后的保守估计',missing,'有效EX上限',known+missing+terminal,'EX外贡献下限',report-known-missing-terminal)
