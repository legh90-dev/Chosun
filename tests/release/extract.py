"""읽기 전용 조회의 결과에서 표를 꺼내 md5를 확인하고 한 파일로 적는다. 사용법: python3 -I extract.py <조회 결과> <저장할 파일>"""
import json,sys,hashlib,re
raw=open(sys.argv[1]).read()
o=json.loads(raw[raw.index('{'):])
r=o['result']; m=re.search(r'<untrusted-data-([0-9a-f-]+)>\n(.*)\n</untrusted-data-\1>',r,re.S)
rows=json.loads(m[2]); bad=0
for x in rows:
    ok=hashlib.md5(x['data'].encode()).hexdigest()==x['md5']; bad+=not ok
    print(x['t'],x['n'],len(x['data'].encode()),'md5 같음' if ok else 'md5 다름')
json.dump({'at':rows[0]['at'],'read_only':rows[0]['read_only'],'tables':[{k:x[k] for k in('t','n','md5')}|{'rows':json.loads(x['data'])} for x in rows]},open(sys.argv[2],'w'),ensure_ascii=False)
print(rows[0]['at'],rows[0]['read_only'],'bad',bad)
