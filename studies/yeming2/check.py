"""Offline checks of the transcription. No game or model inputs needed."""
import csv, json
from pathlib import Path
from fractions import Fraction as F
directory=Path(__file__).resolve().parent
with (directory/'frames.csv').open(encoding='utf-8-sig') as f:
    frames=list(csv.DictReader(f))
lookup={}
for row in frames:
    a,b=row['timer'].split(':')
    assert 180-int(a)*60-F(b)==F(row['t']),row
    key=round(float(row['v']),3),float(row['t'])
    assert key not in lookup and None not in row
    lookup[key]=row
v0,t0,v1,t1=json.loads((directory/'cast.json').read_text())
assert lookup[v0,t0]['cost']=='8' and lookup[v1,t1]['cost']=='5'
hits=json.loads((directory/'b2.json').read_text())
assert len(hits)==11
parts={4:[3849,1259],11:[2083]}
last_v,last_t,last_hp=v1,t1,4015529
other=0
qty=0
for i,(v,t,h,V,T,H,n,k,c) in enumerate(hits,1):
    assert last_v<=v<V and last_t<=t<T and last_hp>=h>H
    assert int(lookup[v,t]['hp'])==h and int(lookup[V,T]['hp'])==H
    assert k==('split' if i in parts else 'both')
    assert h-H==n+sum(parts.get(i,[]))
    qty+=n
    other+=last_hp-h+h-H-n
    last_v,last_t,last_hp=V,T,H
assert 2936+2267==3174331-3169128
assert 4015529-last_hp==qty+other
print(len(frames),'frame reads, 9 both, 2 split')
print('Mika candidate',qty,'other HP loss',other,'total',qty+other)
