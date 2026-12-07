#!/usr/bin/env python3
import json, statistics
from pathlib import Path
root=Path(__file__).resolve().parents[1]
d=root/'_test/vysledky'
read=lambda name:json.loads((d/name).read_text())
before=[read(f'hitches-final-before-4x-{n}.json') for n in (1,2,3)]
after=[read(f'hitches-final-guard-4x-{n}.json') for n in (2,3,4)]
groups=[('První volby technik',list(range(6))),('Návrat k technice',[6]),('Nový odstín',[7]),('Místnost',[8]),('Světlo',[9]),('Pohled',[10]),('Celkem',list(range(11)))]
def stats(runs,indexes):
    actions=[r['actions'][i] for r in runs for i in indexes]
    return {'max':round(max(a['max'] for a in actions),1),'over33':sum(a['over33'] for a in actions),'over50':sum(a['over50'] for a in actions),'longTasks':sum(len(a['longTasks']) for a in actions)}
rows=[{'group':name,'before':stats(before,idx),'after':stats(after,idx)} for name,idx in groups]
result={'runs':3,'cpu':4,'rows':rows,'beforeFiles':[f'hitches-final-before-4x-{n}.json' for n in (1,2,3)],'afterFiles':[f'hitches-final-guard-4x-{n}.json' for n in (2,3,4)]}
for label,file in [('cpu1','hitches-final-current-1x.json'),('cold','hitches-final-current-cold4.json'),('dpr2','hitches-final-current-dpr2.json')]:
    r=read(file);result[label]={'actions':stats([r],range(len(r['actions']))),'startup':r.get('startup'),'perf':r.get('perf')}
result['originalTests']=[t for n in range(1,6) for t in read(f'regrese-original-batch-{n}.json')['results']]
result['finalTests']=[t for n in range(1,7) for t in read(f'regrese-final-batch-{n}.json')['results']]
assert len(result['originalTests'])==22 and all(t['ok'] for t in result['originalTests'])
assert len(result['finalTests'])==28 and all(t['ok'] for t in result['finalTests'])
smoke=read('worker-smoke.json');assert len(smoke['checks'])==6 and all(c['ok'] for c in smoke['checks']) and not smoke['errors']
result['pixelFiles']={f:read(f) for f in ['pixely-final-dpr1.json','pixely-final-dpr2.json','pixely-final-mobile.json']}
assert max(p['worstMax'] for p in result['pixelFiles'].values())<=1
result['smoke']=smoke
(d/'SOUHRN-GPT.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
lines=['Měřeno na **RTX 4060 Ti / ANGLE Vulkan**, viewport 1440×900, DPR 1, plátno místnosti 876×616, CPU **4×**. Každý sloupec shrnuje **3 běhy, dohromady 33 změn**. Maximum je nejhorší interval ze všech tří běhů; počty jsou součty. Jednorázová příprava před odkrytím se uvádí zvlášť.','', '| Volba | Před: max ms | Po: max ms | Před / po snímky >33 ms | Před / po Long Tasks |','|---|---:|---:|---:|---:|']
for row in rows:
    a,b=row['before'],row['after'];lines.append(f"| {row['group']} | {a['max']:.1f} | {b['max']:.1f} | {a['over33']} / {b['over33']} | {a['longTasks']} / {b['longTasks']} |")
lines+=['', 'Soubory: `'+ '`, `'.join(result['beforeFiles'])+'`; po opravě `'+ '`, `'.join(result['afterFiles'])+'`.','']
for label,title in [('cpu1','CPU bez zpomalení'),('dpr2','DPR 2 / plátno 1280×900 / mapy 2048×1024'),('cold','Studená cache, první štuk po zahřátí')]:
    r=result[label];a=r['actions'];lines.append(f"- **{title}:** max {a['max']:.1f} ms, >33 ms {a['over33']}, Long Tasks {a['longTasks']}.")
cold=result['cold']['startup'];warm=[r['perf']['warmMs'] for r in after];first=[r['perf']['first'] for r in after]
lines+=['',f"**Cena za plynulé volby je start:** běžná příprava {min(warm)}–{max(warm)} ms, odkrytí vzorníku {min(first)}–{max(first)} ms od inicializace. Originál při teplé cache v těchto bězích odkryl plátno za {min(r['perf']['first'] for r in before)}–{max(r['perf']['first'] for r in before)} ms. Při vypnuté shader disk cache nová příprava trvala {cold['warmMs']} ms a odkrytí {cold['first']} ms; během této přípravy byl nejdelší interval **{cold['max']:.1f} ms**. Tento zásek při načítání se tedy neukrývá v tvrzení o plynulých změnách. Po odkrytí měl první štuk {result['cold']['actions']['max']:.1f} ms.", '', 'Přesné ceny uploadů a překladů jsou výše u nálezů a v syrových profilech. `perf.bake` v nové verzi zahrnuje úmyslná asynchronní čekání, není to CPU blokace. Nové timer dotazy zapisují také součet GPU časů pruhů do `perf.bakeGpu`. Samostatná fyzická cena mipmap ani přesná maximální VRAM nebyly izolovaně změřené.']
validation=['**Původní sada 22/22, rozšířená sada 28/28, skutečný worker 6/6.** Nové testy d1–d6 hlídají cache bez nového pečení, světlo/pohled bez pečení/readPixels, zrušení nedokončených map, uvolňování cache, čekání každého pruhu na GPU a zastavení po timeoutu pruhu. Maketa nyní zachytí dobu GPU při ukončení dotazu, aby pozdější změna konfigurace zpětně neměnila starší dotaz.', '', '| Pixelová sada | Počet stavů | Max RGB rozdíl / 255 |','|---|---:|---:|']
for f,r in result['pixelFiles'].items():
    for cfg,c in r['cfgs'].items():validation.append(f"| {cfg} | {len(c['rows'])} | {r['worstMax']} |")
validation+=['', '**Všech 7 základních technik má ve všech třech rozměrech max rozdíl 0/255 v místnosti i detailu.** Rozšířená sada má u vodorovného/svislého travertina nejvýše 1/255 v přibližně 0,001 % pixelů detailu po opravě obrácených hran smoothstep. Ostatní rozšířené stavy mají 0. Porovnávané rozměry jsou shodné.','', 'Skutečný worker smoke ověřil rychlé přepnutí na poslední volbu, pohyb světla, zoom, stažení textury 2048², sestavení obrázku poptávky a další změnu po exportu. Po exportu zůstaly **dva** aktivní renderery; dočasný kontext i hlavní bitmapové plátno exportu se uvolnily. Nebyl odeslán e-mail ani formulář.', '', 'Logy a JSON: `_test/vysledky/regrese-original-batch-*.json`, `regrese-final-batch-*.json`, `worker-smoke.json`, `pixely-final-*.json`; souhrn `_test/vysledky/SOUHRN-GPT.json`. `_test/build-worker.py --check` a syntaktické kontroly JS prošly.']
path=root/'KONTROLA-GPT.md';doc=path.read_text()
a=doc.index('<!-- RESULTS -->');b=doc.index('## Vizuální shoda a regrese',a);doc=doc[:a]+'<!-- RESULTS -->\n\n'+'\n'.join(lines)+'\n\n'+doc[b:]
a=doc.index('<!-- VALIDATION -->');b=doc.index('## Metodika a reprodukce',a);doc=doc[:a]+'<!-- VALIDATION -->\n\n'+'\n'.join(validation)+'\n\n'+doc[b:]
path.write_text(doc)
print(json.dumps({'rows':rows,'pixelMax':max(p['worstMax'] for p in result['pixelFiles'].values()),'tests':[22,28,6]},ensure_ascii=False,indent=2))
