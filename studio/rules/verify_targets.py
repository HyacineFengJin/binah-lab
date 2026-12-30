import urllib.request,urllib.parse,html,sys,re,time
for name in sys.argv[1:]:
 u='https://bluearchive.wikiru.jp/?'+urllib.parse.quote(name)
 try:
  b=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0 (compatible; planner fact check)'}),timeout=9).read().decode()
  print(name,re.search('<title>([^<]+)',b).group(1)[:100])
  b=re.sub(r'<(script|style)\b[^>]*>.*?</\1>','',b,flags=re.S)
  b=b.split('id="body"')[-1]
  lines=html.unescape(re.sub('<[^>]+>','',b)).splitlines()
  for i,line in enumerate(lines):
   if i>620 or (i>420 and 'コメント' in line and 'フォーム' in line):break
   if i>245 and any(x in line for x in ['ターゲット','敵が1','対象','指定','選択','近い敵','自動','離れた敵','召喚位置','優先的','召喚され','召喚する','コストが','軽減']) and 13<len(line)<240:
    print(i,line[:115])
 except Exception as e:print(str(e))
 time.sleep(.5)
