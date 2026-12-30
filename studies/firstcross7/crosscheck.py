"""Cross-read the first EX using HP equality. No simulator or damage prior."""
from __future__ import annotations
import csv
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent

def read(path):
    return json.loads(path.read_text(encoding='utf-8'))

def save(name, data):
    (HERE/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

def rows(name, records):
    with (HERE/name).open('w',encoding='utf-8-sig',newline='') as out:
        w = csv.writer(out)
        w.writerows(records)

with (HERE/'frames.csv').open(encoding='utf-8-sig', newline='') as f:
    frames = list(csv.DictReader(f))
assert len(frames)==90
timed = [[float(d['video']),float(d['t']),int(d['hp']),d['shield']] for d in frames if d['t']]
assert all(x[0]<y[0] and x[1]<=y[1] and x[2]>=y[2] for x,y in zip(timed,timed[1:]))
assert all(x[1]!=y[1] or x[2]==y[2] for x,y in zip(timed,timed[1:]))
first = read(HERE.parent/'yeming1'/'b1.json')
assert len(first)==11
tight, endpoints = [], [['段','原前秒','原后秒','复看前秒','复看后秒','交集前秒','交集后秒','前HP','后HP','全队掉血','主字或拆字','证据','复看前定位','复看后定位']]
for i,hit in enumerate(first,1):
    v0,t0,h0,v1,t1,h1,n,k,note = hit
    old = [x for x in timed if x[2]==h0]
    new = [x for x in timed if x[2]==h1]
    if i==11:
        assert not old and not new
        tight.append(hit)
        continue
    assert old and new
    a,z = old[-1],new[0]
    left,right = max(a[1],t0),min(z[1],t1)
    assert left < right
    endpoints.append([i,t0,t1,a[1],z[1],left,right,h0,h1,h0-h1,n,k,a[0],z[0]])
    if left!=t0 or right!=t1:
        note += ' 复看同一 HP，第 7 段后 6,114,428 保持到 t31.534。按两次记录交集收窄。'
    tight.append([v0 if left==t0 else a[0],left,h0,v1 if right==t1 else z[0],right,h1,n,k,note])
assert [i for i,(x,y) in enumerate(zip(first,tight),1) if x!=y]==[7,8]
assert all(a[4]<=b[1] and a[5]>=b[2] for a,b in zip(tight,tight[1:]))
save('b1.cross.json', tight)
rows('windows.csv', endpoints)
# One or more small words clearly read in both passes, followed by less
# certain candidates in pass one. Contemporaneity remains an assumption.
candidates = {
    2: ((1237,),(804,),'旧 800 与 22 开头的小字可能属于此前独立减 3,071。新 1,237 可辨，804 只见于首读。'),
    3: ((814,),(1184,),'新 814 可辨。另一笔像 1,184，首位与邻字重叠。'),
    9: ((1264,4112),(),'新 1,264 和 4,112 可辨。1,619 在跳血前已单扣。'),
    10: ((2100,),(2138,),'新 2,100 可辨。前景疑为 2,138。2,534 与 1,738 对应此前独立减 4,272。')
}
uncertain = [['段','战斗前秒','战斗后秒','前HP','后HP','原上界','较清楚的小字候选','若同窗主击至多','新增弱候选','全候选之和','若全同窗主击至多','主字','备注']]
high, low = {},{}
for i,(clear,extra,note) in candidates.items():
    v0,t0,h0,v1,t1,h1,n,k,_ = tight[i-1]
    assert n is None and k=='mix'
    high[i] = sum(clear)
    low[i] = sum(clear+extra)
    drop = h0-h1
    uncertain.append([i,t0,t1,h0,h1,drop,' + '.join(map(str,clear)),drop-high[i],' + '.join(map(str,extra)),low[i],drop-low[i],None,note])
rows('mixed.csv',uncertain)
assert sum(x[2]-x[5] for x in tight if x[6] is None)==327506
assert sum(x[6] or 0 for x in tight)==1698520
assert sum(x[6] if x[6] is not None else x[2]-x[5] for x in tight)==2026026
assert sum(high.values())==9527 and sum(low.values())==13653
save('conditions.json',{'clearCandidates':high,'allCandidates':low,'raw':{i:None for i in candidates}})
def point(t):
    return next(x[:3] for x in timed if x[1]==t)
icons=[
    ['mark',1,*point(28.600),*point(28.634),None,'瞄准框遮住图标，首次露出短蓝边。t29.167 才清楚看到完整单盾。蓝边出现时刻仅用作候选，不等于效果开始。'],
    ['akane',1,*point(31.034),*point(31.067),17754,'蓝盾从单层变为 ×2，同窗独立减 17,754。归于茜仅按出手先后推测。']
]
assert icons[1][4]-icons[1][7]==icons[1][8]
save('icons.json',icons)
print(len(frames),'frames,',len(timed),'timed rows, 10 HP pairs matched. 7 and 8 tightened. 4 amounts left blank.')
print('Original and conditional first-volley ceilings:',2026026,2026026-sum(high.values()),2026026-sum(low.values()))
