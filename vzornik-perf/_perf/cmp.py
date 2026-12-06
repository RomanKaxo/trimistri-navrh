import json,sys,re,statistics as st
R='/tmp/claude-1000/s/229748347649/scratchpad/perf-results/'
def load(n):
    try: return json.load(open(R+n+'.json'))
    except Exception as e: return None
def grp(name):
    if name.startswith('tech:'): return 'první výběr techniky (6 technik, cold)'
    if name.startswith('toTech:'): return 'přepnutí techniky (už použité)'
    if name.startswith('shade:'): return 'změna odstínu'
    if name.startswith('room:'): return 'změna místnosti'
    if name.startswith('light:'): return 'změna světla'
    if name.startswith('view:'): return 'změna pohledu'
    if name.startswith('zoom:'): return 'přiblížení zap/vyp'
    return name
def table(base,opt,title):
    b,o=load(base),load(opt)
    if not b or not o: print('chybí',base,opt); return
    print('\n##',title,'|',base,'vs',opt)
    print('první pohled: wall %s -> %s ms, nejdelší úloha %s -> %s ms'%(b['firstView']['wallMs'],o['firstView']['wallMs'],b['firstView']['longMaxMs'],o['firstView']['longMaxMs']))
    gb,go={},{}
    for d,g in ((b,gb),(o,go)):
        for a in d['actions']:
            g.setdefault(grp(a['name']),[]).append(a)
    print('%-42s %26s %26s %26s'%('akce','nejdelší úloha ms (med/max)','součet úloh ms (med)','max snímek ms (med/max)'))
    for k in gb:
        if k not in go: continue
        def s(g,key): v=[x[key] for x in g]; return v
        row=[]
        for key in ('longMaxMs','longSumMs','frameMax'):
            vb,vo=s(gb[k],key),s(go[k],key)
            if key=='longSumMs': row.append('%7.0f -> %7.0f'%(st.median(vb),st.median(vo)))
            else: row.append('%5.0f/%5.0f -> %5.0f/%5.0f'%(st.median(vb),max(vb),st.median(vo),max(vo)))
        print('%-42s %26s %26s %26s'%(k+' (n=%d)'%len(gb[k]),*row))
    for key in ('moves','scroll'):
        if key in b and key in o:
            for mb in b[key]:
                mo=[x for x in o[key] if (x.get('tech') or x.get('name'))==(mb.get('tech') or mb.get('name'))]
                if mo: mo=mo[0]; print('%s %-18s p50 %s->%s p95 %s->%s max %s->%s přes50 %s->%s dlouhé úlohy %s->%s ms'%(key,mb.get('tech') or mb.get('name'),mb['frameP50'],mo['frameP50'],mb['frameP95'],mo['frameP95'],mb['frameMax'],mo['frameMax'],mb['over50'],mo['over50'],mb.get('longSumMs'),mo.get('longSumMs')))
    print('final', b.get('final',{}).get('net',{}).get('bytes'),'->',o.get('final',{}).get('net',{}).get('bytes'),'B; heap',b.get('final',{}).get('heapMB'),'->',o.get('final',{}).get('heapMB'))
if __name__=='__main__':
    for a in sys.argv[1:]:
        b,o,t=a.split(',',2); table(b,o,t)
