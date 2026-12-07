# Nezávislá revize lehkého vzorníku

Revize 7. 12. 2026, HEAD `22ebd6e3c5cfd17ff54228c2dce3adaff217b5e6`. Porovnání s `vzornik-opravy` / 4cf4a54 a historie `c753d9e..HEAD`. Produkční soubory nebyly upraveny. Všechny vlastní výstupy jsou v této složce. Bez nasazení, pushů, FTP, zpráv a zastavování existujících serverů. Prohlížeče běžely postupně, všechny testovací příkazy pod `nice -n 15`, každý s limitem 85 s (+ nejvýše 2 s na ukončení).

## Nálezy podle závažnosti

Kritickou chybu jsem nepotvrdil. Čtyři střední nálezy mají reprodukci v `repro.mjs` a výsledek v `repro.json`; pátý nízký nález je ze zdroje. Čísla řádků níže patří souboru `vzornik-lehky/assets/js/vzornik-sterky.js` v uvedeném HEAD.

1. **Střední — zrušená starší příprava trvale vypne lupu, ř. 1058.**
   `build()` správně odmítne nepotřebný čekající shader jako `err.stale`, ale obecný `det.prepare(...).catch(...)` každou chybu vyhodnotí jako poruchu detailu a provede `det = null`. Nehlídá seq ani identitu vykreslovače; starý callback může zasáhnout také nový detail po obnově kontextu.
   Důkaz: po počátečním betonu nastavit maketě překlad 350 ms, zvolit štuk a ihned po vykreslení místnosti setu. Konečný stav je seta, ale `detail.hidden = true`, kreslení detailu 0. Test používá reduced motion, problém tedy není v animaci.
   Oprava: ignorovat stale, před úspěchem i chybou ověřit seq a zachycený objekt detailu. Konkrétní diff: [01-zastarala-lupa.diff](01-zastarala-lupa.diff).

2. **Střední — ochranný časovač otevírá bránu nedokončeného překladu, ř. 392–395 a 413.**
   `setTimeout(free, GATE_MAX)` po 20 s spustí další překlad, přestože předchozí ještě běží. Původní Promise se tím nevyřeší a jeho polling po 4 ms pokračuje. Při skutečně zaseknutém ovladači se tak mohou opakovaně přidávat kompilace. I úspěšné překlady drží nezrušený časovač a uzávěr až 20 s.
   Důkaz: maketa s dobou překladu 21 000 ms spustila druhý program po 20 001,5 ms; první neměl dokončený span. Nejde o potvrzení zaseknutí skutečného ovladače, ale o deterministický průkaz porušení serializace.
   Oprava: timeout přepne do statické náhrady a vyžádá ztrátu postiženého kontextu; samotný timeout bránu neuvolňuje. Uvolnit až po dokončení / zjištěné ztrátě kontextu, rušit deadline a zmírnit polling. Konkrétní diff: [02-brana-prekladu.diff](02-brana-prekladu.diff). Bez KHR nelze časovačem přerušit synchronně blokující volání ovladače.

3. **Střední — timeout GPU zamění nedokončenou práci za volnou grafiku, ř. 452 a 1012.**
   Po 3 s `gpuIdle()` zahodí `tqq` bez `deleteQueryEXT` a vrátí true. Další nezávislá výjimka v `schedule()` dovolí pokračovat po 3 s stáří požadavku. Přetížené GPU tak dostane další práci; při opakování se navíc ztrácejí nedokončené dotazy.
   Důkaz: maketa s GPU 4 000 ms zaznamenala dvě kreslení místnosti po **3031.7 ms**, tedy před dokončením prvního. Běžný c2 simuluje jen 400 ms a tento stav nezachytí.
   Oprava: nedokončený dotaz nepovažovat za hotový a nezahazovat; po bezpečnostním limitu zastavit nové práce a zobrazit statickou náhradu. Čekání ověřovat časovačem místo každého rAF. Konkrétní diff: [03-limit-gpu.diff](03-limit-gpu.diff).

4. **Střední — zoom, resize a přechod do lehkého režimu obcházejí plán, ř. 977 a 992–995 (volající např. 1081, 1157, 1187).**
   `redraw()` kreslí přímo, bez odstupu a bez `gpuIdle()`. Existující dotaz přitom nové kreslení nepokryje (`gpuBegin()` s neprázdným tqq vrací false). Nový plán tedy nechrání všechny drahé vstupy.
   Důkaz: při GPU 4 000 ms spustilo přiblížení druhý světelný průchod už za **7.1 ms** od prvního.
   Oprava: také překreslení vést přes sloučený požadavek a plán. Konkrétní diff: [04-prekresleni-pres-plan.diff](04-prekresleni-pres-plan.diff). Tento malý návrh řeší redraw; nezahrnuje nové oplocení práce lupy a exportu, viz další doporučení.

5. **Nízká — předběžně zařazený překlad přežije opuštění položky, ř. 1106–1109.**
   Kontrola `armed`, `want` a `running` probíhá pouze před `room.prepare(m)`. Do `prepare` se nepředá stale; build si proto uloží trvale platného čekatele `() => false`. Když je compileGate obsazený např. přípravou lupy, opuštění položky nebo nový výběr již zařazený předpřeklad nezruší. Navíc se neuchovává ani neruší handle requestIdleCallback; starý callback může doběhnout po novém najetí na tentýž prvek.
   Scénář ze zdroje: běží překlad lupy; 350 ms hover nad jinou technikou zařadí její překlad; uživatel přejde jinam a klikne. Čekající nepotřebný program se přesto přeloží před vybraným. Tuto konkrétní kombinaci jsem samostatně dynamicky neměřil.
   Oprava: generace hoveru/fokusu, rušení idle callbacku a stale podle generace, seq a identity room. Konkrétní diff: [05-zruseni-predprekladu.diff](05-zruseni-predprekladu.diff).

Diffy jsou návrhy, nebyly aplikovány na projekt ani odzkoušeny jako výsledná oprava. U všech pěti prošlo pouze read-only `git apply --check` proti původnímu zdroji; viz `kontrola-diffu.json`. Před případnou implementací je nutné společně ověřit zejména timeouty, obnovu kontextů a stav statické náhrady.

## Testy

- **8843: všech 18 různých regresních testů úspěšně ověřeno.** Původní nepřerušený běh narazil na limit 85 s během c5: b1a–b5 a c1–c4 prošly (16 testů), c5 a c6 jsou v tomto souboru označeny jako neúspěšné následkem zavřeného prohlížeče. Samostatný dokončený běh c5/c6 prošel 2/2 (30,3 s + 6,8 s). Nejde o jeden dokončený běh 18/18. Podrobnosti: `regrese-codex.json`, `regrese-codex-c5-c6.json`, jejich logy; souhrn s původem jednotlivých výsledků v `regrese-souhrn.json`.
- **8841: 0/6, c1–c6 selhaly podle očekávání.** c1/c2 potvrzují práci mezistavů a chybějící GPU čekání, c3 předpřeklady při přejetí, c4 chybějící konstanty, c5 chybějící lehký režim, c6 souběžné překlady. c5 navíc končí na chybějícím `perf.gpuLog.slice`; jeho závěrečné kontroly tak na staré verzi neproběhly. `regrese-codex-opravena.json` a `regrese-opravena.log`.
- **Doplňkové reprodukce: 4/4 scénářů prokázaly nálezy 1–4.** Vše s maketou, žádná simulovaná čekací doba není skutečná GPU zátěž. `repro.json`, `repro.log`, spustitelný `repro.mjs`.
- **Skutečná grafika, klid, DPR 1: bez chyb a zásahu hlídače.** Ve všech třech oknech rAF request/run = 0/0, draw = 0 a longtask = 0. V 10 s s viditelným vzorníkem GPU medián 0 %, průměr 4,7 %, maximum 24 %. Po použití mimo okno za 8 s medián 0 %, průměr 8,2 %, maximum 27 %. Před otevřením stránky baseline průměr 0,2 %. Měření tedy potvrzuje klid vykreslovače, **nepotvrzuje trvale téměř nulovou celkovou GPU zátěž**. nvidia-smi měří celou kartu a špičky nelze tímto během připsat konkrétní příčině. `zatez-codex-klid.json`.

Skripty byly importovány beze změny přes `run-original.mjs`. Ten pouze přesměroval finální JSON zápisy do této složky, aby neporušily omezení zápisu. Text „OK …/vysledky/zatez/…“ v logu je původní hláška skriptu; skutečný JSON je zde a mimo povolenou složku nebyl vytvářen ani přesouván.

## Rychlé klikání 5–8× za sekundu a další zjednodušení

Běžná cesta výrazně omezí počet pečení, ale absolutní ochranu CPU/GPU zatím nezaručuje. Překlad již spuštěný ovladačem nelze změnou seq zrušit; po 400 ms mohou vznikat další čekající run/prepare, které se zruší až na bráně nebo po dokončení. Warmup nemá stale a po 20 s se brána otevře i pro další skutečný překlad. Bez EXT plán používá čas CPU, nikoli délku práce GPU: rychlé odeslání draw může trvat jednotky ms, zatímco grafika může pracovat mnohem déle než minimální odstup 50/110 ms. Samočinné odlehčení bez EXT nemá měření, z něhož by se zapnulo.

Časovací dotaz navíc pokrývá jen room.draw; nezahrnuje následující room.present, přípravu/pečení a pohyb světla v lupě ani export v třetím kontextu. Při pohybu myši se lupa stále může kreslit v každém rAF. To je další zbytkové riziko fronty i po odstranění potvrzených čtyř chyb.

Doporučené další zjednodušení, pouze návrh:

1. Zrušit automatický předpřeklad na hover/fokus, nebo jej povolit výhradně při prázdné frontě obou kontextů s platným stale a nižší prioritou než výběr.
2. Sjednotit plán místnosti, zoomu, lupy a exportu; držet jen poslední požadavek pro každý druh práce. Časovací dotaz/fence musí sledovat poslední odeslanou práci každého kontextu, nikoli jen začátek room.draw.
3. Na slabých a neměřitelných zařízeních začít konzervativním rozlišením, statickým světlem lupy a bez přejezdové animace. Neodvozovat dostupnost GPU z délky asynchronního JS volání.
4. Nejspolehlivější omezení studených kompilací: předpečené mapy technik a jeden malý společný světelný shader, případně statické vzorky na slabých zařízeních. Menší počet shaderů pomůže víc než další polling/časovače.

## Co je a není ověřeno

- Zkontrolovány změněné řídicí cesty, gate/stale, scheduler, časovače, ztráta/obnova kontextu, obě příznakové větve first/quick a zjednodušení travertina. `vzornik-materialy.js` je proti opravené variantě beze změny. U přenosu first v pending volbě ani u quick poslední volby jsem samostatnou chybu nepotvrdil.
- Regresní sada pokrývá maketou i variantu bez timer query (výchozí), fallback pečení bez MRT, odmítnutí MRT, běžnou ztrátu a obnovu kontextu a rychlou/pomalou grafiku. C4 kontroluje zdroj shaderu a konstanty, nikoli shodu obrazových pixelů.
- Nebyl spuštěn Firefox, Safari/WebKit, fyzické dotykové zařízení ani samostatná dynamická simulace chybějícího KHR a requestIdleCallback. Zdroj má fallback bez idle callbacku, ale bez KHR může dotaz na LINK_STATUS blokovat hlavní vlákno. Reduced motion byl aktivní v doplňkových reprodukcích; úplnou změnu této preference za běhu jsem netestoval.
- Nebyl proveden další skutečný GPU stres, studená NVIDIA shader cache, dlouhodobý test paměti, opakovaný export ani reálné zamrznutí ovladače. Skutečné měření klidu používá výchozí beton, ne všechny techniky. Neověřena pixelová shoda všech variant travertina a chování při ztrátě kontextu během exportu či opožděného nahrání fotografie.
- Codebase-memory skill byl přečten, provedena kontrola indexu a coverage pro všechny tři JS soubory. Dostupný index `trimistri-navrh` patří starému jinému umístění a coverage hlásí tyto soubory jako missing. Revize se proto opírá o aktuální přímé čtení zdrojů a diffů; žádná reindexace ani zápis indexu nebyly provedeny.
