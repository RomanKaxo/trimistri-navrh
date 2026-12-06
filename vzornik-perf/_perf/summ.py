import json,sys
R='/tmp/claude-1000/s/229748347649/scratchpad/perf-results/'
def load(n): return json.load(open(R+n+'.json'))
a=load(sys.argv[1]); b=load(sys.argv[2])
def acts(d): return {x['name']:x for x in d.get('actions',[])}
A,B=acts(a),acts(b)
print('%-20s | %8s %8s %6s | %8s %8s %6s'%('akce','dlouhá úloha max [ms]','', '', '', '', ''))
print('%-20s | %-27s | %-27s'%('', sys.argv[1], sys.argv[2]))
print('%-20s | %8s %8s %6s | %8s %8s %6s'%('akce','úloha max','úloh součet','rámec max','úloha max','úloh součet','rámec max'))
for k in A:
    if k in B:
        x,y=A[k],B[k]
        print('%-20s | %8.0f %8.0f %6.0f | %8.0f %8.0f %6.0f'%(k,x['longMaxMs'],x['longSumMs'],x['frameMax'],y['longMaxMs'],y['longSumMs'],y['frameMax']))
for key in ['firstView','idle','move','moves','scroll']:
    if key in a or key in b: print(key, json.dumps(a.get(key))[:300],'\n   ->', json.dumps(b.get(key))[:300])
