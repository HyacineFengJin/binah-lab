#!/usr/bin/env python3
"""Consistency, replay, search and optional public announcement checks."""
import argparse
from collections import Counter, defaultdict
from datetime import date
from html import unescape
import json
from pathlib import Path
import re
import subprocess
import sys
import time
import unicodedata
import urllib.request

ROOT = Path(__file__).resolve().parent
REQUIRED = set('id cn en jp aliases slot school role position attack armor regen released cost'.split())
OPTIONAL = set('durationTicks extraCosts extraDurationTicks selectable exclusive note unofficialName'.split())
SOURCE_KEYS = set('id names slot school role position attack armor regen released cost durationTicks extraCosts extraDurationTicks selectable'.split())
GROUPS = {'hoshino-armed': {10098, 10099}, 'shun-swimsuit': {10143, 10144}}


def require(ok, *reason):
    if not ok:
        raise ValueError(reason)


def key(name):
    return re.sub(r'[\W_]', '', unicodedata.normalize('NFKC', name).casefold())


def read(name):
    return json.loads((ROOT / name).read_text(encoding='utf-8'))


def costs(values):
    return isinstance(values, list) and len(values) == 5 and all(type(n) is int and 0 <= n <= 10 for n in values)


def verify_news(news):
    # Links in cn-releases.json point to the official human-readable article.
    # The site's own public, read-only JSON is more stable for text checks.
    articles = {}
    for v in news:
        news_id = int(v['source'].rsplit('/', 1)[-1])
        if news_id not in articles:
            url = f'https://bluearchive-cn.com/api/news/detail?id={news_id}'
            with urllib.request.urlopen(url, timeout=20) as handle:
                article = json.load(handle)['data']['news']
            require(article['id'] == news_id, news_id, 'unexpected article id')
            content = unescape(re.sub('<[^>]*>', '', article['content']))
            articles[news_id] = re.sub(r'\s+', '', content)
            time.sleep(.15)
        body = articles[news_id]
        date_str = date.fromisoformat(v['date']).strftime('%m月%d日')
        require(v['name'] in body and date_str in body, v['source'], v['name'], date_str)
        if v['id'] == 10099:
            require('坦克/突击' in body and '可进行切换' in body, 'missing form-change confirmation')
    print(f"Verified {len(news)} server flags in {len(articles)} official CN announcements")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--news', action='store_true', help='Also check Chinese news against the official website')
    args = parser.parse_args()
    subprocess.run([sys.executable, '-B', str(ROOT / 'generate.py'), '--check'], check=True)
    source = read('source.json')
    rows = read('catalog.json')
    news = read('cn-releases.json')
    corrections = {row['id']: row for row in news}
    require(len(news) == len(corrections), 'duplicate CN news correction')
    require(all(re.fullmatch(r'https://bluearchive-cn\.com/news/\d+', v['source']) and
                date.fromisoformat(v['date']) <= date.fromisoformat(source['fetchedUTC'])
                for v in news), 'unexpected article address or release in the future')
    require(source['source'] == 'https://schaledb.com/data/{lang}/students.json', 'upstream URL')
    config = source['config']
    require(config['url'] == 'https://schaledb.com/data/config.json'
            and config['regions'] == ['Jp', 'Global', 'Cn'] and type(config['build']) is int
            and re.fullmatch(r'[a-f0-9]{64}', config['sha256']), 'upstream region metadata')
    require(set(source['sha256']) == set('cn zh tw en jp kr'.split()), 'unexpected locales')
    require(all(re.fullmatch(r'[a-f0-9]{64}', h) for h in source['sha256'].values()), 'source digest')
    original = {obj['id']: obj for obj in source['rows']}
    people = {obj['id']: obj for obj in rows}
    require(len(original) == len(source['rows']) == len(people) == len(rows), 'duplicate IDs')
    require(original.keys() == people.keys() and corrections.keys() <= people.keys(), 'ID mismatch')
    require(list(people) == sorted(people), 'unstable ordering')
    search, groups = defaultdict(set), defaultdict(set)
    for row in rows:
        i = row['id']
        raw = original[i]
        require(type(i) is int and i > 0, i, 'ID')
        require(REQUIRED <= set(row) <= REQUIRED | OPTIONAL, i, set(row))
        require(set(raw) <= SOURCE_KEYS and set(raw['names']) == set(source['sha256']), i, 'raw fields')
        require(all(len(v) == 2 and all(isinstance(n, str) and len(n) <= 60 for n in v)
                    for v in raw['names'].values()), i, 'raw student name')
        for attr in set(raw) - {'released', 'names'}:
            require(raw[attr] == row[attr], i, attr)
        flags = row['released']
        require(len(flags) == 3 and all(type(f) is bool for f in flags), i, 'server flags')
        require(flags[:2] == raw['released'][:2] and flags[2] == (i in corrections or raw['released'][2]), i, 'release')
        require(row['slot'] in {'striker', 'special'}, i, 'slot')
        require(row['position'] in {'Front', 'Middle', 'Back'}, i, 'position')
        require(row['role'] in {'Tanker', 'DamageDealer', 'Healer', 'Supporter', 'Vehicle'}, i, 'role')
        require(row['attack'] in {'Explosion', 'Pierce', 'Mystic', 'Sonic'}, i, 'attack')
        require(row['armor'] in {'LightArmor', 'HeavyArmor', 'Unarmed', 'ElasticArmor', 'CompositeArmor'}, i, 'armor')
        require(type(row['regen']) is int and row['regen'] >= 0, i, 'regen')
        require(costs(row['cost']) and all(costs(c) for c in row.get('extraCosts', [])), i, 'cost arrays')
        require(len(row.get('extraCosts', [])) == len(row.get('extraDurationTicks', [])), i, 'duration alignment')
        require(all((type(t) is int and t > 0) or t is None
                    for t in [row.get('durationTicks'), *row.get('extraDurationTicks', [])]), i, 'ticks')
        if row.get('selectable'):
            require(len(row['extraCosts']) >= 2, i, 'options')
        if 'exclusive' in row:
            groups[row['exclusive']].add(i)
        labels = [row['cn'], row['en'], row['jp'], *row['aliases']]
        require(len(set(map(str.casefold, row['aliases']))) == len(row['aliases']), i, 'duplicate alias')
        for label in labels:
            require(label == label.strip() and len(label) <= 80 and key(label), i, 'blank/invalid label', label)
            require(not re.search(r'[<>\r\n]|https?://', label), i, 'invalid label', label)
            search[key(label)].add(i)
    require(dict(groups) == GROUPS, groups)
    for token, ids in search.items():
        require(len(ids) == 1 or ids in GROUPS.values(), 'ambiguous name', token, ids)
    for query, i in {
        '日鞠': 20020, '阳葵': 20020, '轮椅': 20020, '輪椅': 20020, '古关忧': 10035, '忧': 10035,
        '未花': 10059, '弥香': 10059, '彌香': 10059, '圣园弥香': 10059, 'Misono Mika': 10059, 'ミカ': 10059,
        '爱丽丝': 10015, 'Arisu': 10015, '春风华': 20022, '春枫香': 20022, '春风香': 20022, '春風華': 20022,
        '风香(新年)': 20022, 'NY.FUUKA': 20022, '水星野': 10045, '水大叔': 10045,
        '盾叔': 10098, '炮星野': 10099, '礼奈': 10086, '水弥香': 10122, '水着ミカ': 10122, '水彌香': 10122, '水小瞬': 10144,
        '水伊吹': 20060, '体香': 10053, '艾利': 10125, '绘里': 10125, '莱依': 10115
    }.items():
        require(search[key(query)] == {i}, query, search[key(query)])
    for i, vector in {10035:[5,5,4,4,3], 20022:[3,3,3,3,2], 10059:[6]*5, 10045:[6,6,6,6,5],
                      10098:[4]*5, 10099:[6]*5, 20060:[0]*5}.items():
        require(people[i]['cost'] == vector, i, 'sample costs')
    for i, vector in {10086:[0,0,0], 20060:[3], 10122:[2,0,4], 10062:[5], 16018:[4,2]}.items():
        require([c[4] for c in people[i]['extraCosts']] == vector, i, 'sample additional costs')
    roles = Counter(row['slot'] for row in rows)
    totals = [sum(row['released'][region] for row in rows) for region in range(3)]
    if source['fetchedUTC'] == '2026-12-30':
        require(roles == {'striker': 193, 'special': 93} and totals == [286, 275, 241], 'snapshot totals')
        require(sum(bool(v.get('extraCosts')) for v in rows) == 13, 'alternate costs')
        require({v['id'] for v in rows if v.get('selectable')} == {10122,10134,16018}, 'selectables')
        require({v['regen'] for v in rows} == {700}, 'regen snapshot')
        require(people[10130]['released'][2] is False, 'future release')
    print(f"{len(search)} search keys · {len(groups)} exclusive pairs · JP/Global/CN {totals}")
    if args.news:
        verify_news(news)


if __name__ == '__main__':
    main()
