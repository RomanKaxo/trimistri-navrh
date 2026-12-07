# Kontrola vzorníku a plynulá varianta

Kontrola 7. 12. 2026. Implementace: commit `9ef8de7aeae3581355e4d5341c4099d2588efb7f`. Referenční HEAD `fc7cb811326892c2ce40b755dd888641c654cf35`, strom původní složky `e7cd82846975db47405f97a66f1ec974096f1735`. Původní zdroj `vzornik-lehky` zůstal nezměněný. Nová aplikace, testy a důkazy jsou pouze ve `vzornik-plynuly`. Bez pushnutí, FTP, nasazení nebo odesílání poptávky. Čísla řádků u nálezů níže patří původním souborům ve `vzornik-lehky/assets/js/`.

## Co skutečně způsobovalo sekání

1. **Synchronní upload obrázků na hlavním vlákně.** `vzornik-sterky.js:435`, volání ze `setImages:572` a `run:1062`. `Image.decoding='async'` samo nezaručuje dokončené dekódování ani levnou konverzi při `texImage2D(RGB, HTMLImageElement)`. Při CPU 4× trval samotný upload místnosti přibližně **29–33 ms**, navíc k obsluze události, layoutu a vykreslení. Změna místnosti/pohledu nahrává dva obrázky 1280 × 900, světlo jeden. V opakovaných bězích vznikaly snímky **59–60 ms** a Long Tasks. CPU profil ukazuje nativní `texImage2D`, nikoli dlouhý JavaScriptový výpočet barev.
2. **Studený překlad a první skutečné vykreslení shaderu.** `vzornik-sterky.js:386–420`, zejména `getProgramParameter(LINK_STATUS):402`; první kreslení `legacy:494`, `bake:517`. Na tomto Chromiu **není KHR_parallel_shader_compile**. Studený běh zachytil `getProgramParameter` dlouhý **743,6 ms**, snímek **784,1 ms** a Long Task. Samotné přesunutí JS do workeru nestačí: ovladač také odkládá sestavení GPU pipeline až na první draw. Meziverze s workerem bez zahřátí měla první volby kolem **240–638 ms**, přestože hlavní vlákno nemělo Long Task. Tato meziverze není výsledná oprava.
3. **Pouze jedna přepisovaná sada map.** `vzornik-sterky.js:431–436,517–542`, klíč `matState:870`. Jakmile se přepne technika/odstín, předchozí mapy se přepíšou. Návrat tudíž znovu peče. Barva je součástí výpočtu map, nejen uniform světla. Pečení místnosti a detailu se opakuje zvlášť. Změna fyzické velikosti stěny také mění mapy. Původní GPU dotazy měřily u nových technik přibližně **12–41 ms** za pečení a světlo místnosti; JS čas kolem 0–2 ms je jen odeslání příkazů a není cenou GPU práce.
4. **Velká nepřerušovaná GPU dávka a neúplná ochrana fronty.** `bake:517`, `draw:574`, `gpuIdle:448`. MRT šetří výpočty, ale celá mapa pořád vzniká jedním draw. Při velkém náhledu jde o 2 097 152 texelů a tři vyhodnocení procedurálního povrchu na texel. Původní časovač sleduje místnost, nikoli celý detail, export a průběh pečení. Po 3 s navíc `gpuIdle:453–459` zahodí dotaz a vrátí „volno“, přestože GPU nemusí být hotová. To je skutečná chyba bezpečnostního řízení, ne potvrzení konkrétního pádu ovladače na tomto PC.
5. **Neomezená retence načtených obrázků.** `vzornik-sterky.js:334–339`. Dvě cache drží dokončené obrázky podle URL/kombinace místnosti. Všech 45 světelných snímků a 15 masek představuje až **263,7 MiB dekódovaných RGBA pixelů**, pokud je prohlížeč ponechá dekódované. Toto je výpočet kapacity, nikoli naměřené RSS procesu. GPU má jen právě připojené obrázky; nejde o 60 současných GPU textur místností.
6. **Neplatné pořadí hran smoothstep v travertinu.** `vzornik-travertino.js:56,74`: `.42,.22` a `.43,.3`. Výsledek při `edge0 >= edge1` není definovaný; viz [specifikace GLSL ES, společné funkce](https://registry.khronos.org/OpenGL/specs/es/3.2/GLSL_ES_Specification_3.20.html). Nahrazeno `1 - smoothstep` se vzestupnými hranami. Na jiném ovladači mohl vznikat odlišný vzhled. Netvrdím, že tato chyba způsobovala časové záseky.
7. **Zbytečně držené objekty shaderů a trvale odmítnutá cache programu po chybě.** `vzornik-sterky.js:399–415`. Po linkování se neodpojovaly/neodstraňovaly VS/FS; odmítnutý Promise programu zůstával v cache. Po návštěvě všech technik jde v obou kontextech o 17 programů / 34 objektů shaderů. Jde o omezenou zbytečnou retenci, nikoli prokázaný nekonečný únik.

Dřívější chyby s opožděnou lupou a rušením hoveru už původní zadaná verze opravovala. Neuvádím je jako nové nálezy. Třetí kontext se v původním kódu vytváří při explicitním exportu textury (`961–979`), ne při každé volbě.

## Celý řetězec změny v původní verzi

| Krok | Co běží / co se vytváří | Cena a vlákno |
|---|---|---|
| Událost `change` / barva `input` | `read → syncTech → FormData → updateText`; filtrování 7 technik a **531 odstínů**, souhrn, stav poptávky | Hlavní JS vlákno. Profil ukazuje jednotky ms, nikoli stovky ms. Rozložení se může dopočítat v `sizeDetail/getBoundingClientRect`. |
| `apply → schedule → go → run` | Poslední volba, seq; mezistavy se slučují. Odstup 50/110 až 450 ms, předběhnutí čekající přípravy po 400 ms. | Čekání časovačů není Long Task, ale přidává odezvu. |
| `prepare` | Líný překlad programu techniky, společného světla a blitu, po jednom přes `compileGate`; KHR polling pouze pokud rozšíření existuje. | JS odeslání a ovladač; teplá cache jednotky ms, studený naměřený dotaz 743,6 ms. Dvě samostatné WebGL instance pro místnost/detail. |
| Obrázky | `loadRoom`: snímek pro místnost+pohled+světlo a maska pro místnost+pohled. Beton/travertino po jedné fotografii 512², sdílené načtení, upload zvlášť do každého kontextu. | Síť/dekodér asynchronní, lokální měření není odhadem internetu. Samotný následný GPU upload je synchronní API na hlavním vlákně, kolem 29–33 ms při CPU 4× pro místnost. |
| Materiál | **Beton a travertino nepečou mapy**; `legacy` počítá povrch z procedur a fotografie přímo při každém novém snímku. Betonový detail vyhodnocuje povrch třikrát pro normálu; travertino má pevné světlo. | GPU. Při změně místnosti/světla se povrch opět počítá. Pohyb světla betonu opakuje dražší detail. |
| Pečení ostatních 5 technik | Tři **RGBA8 / UNSIGNED_BYTE** mapy: barva+drsnost, sklon+výška+dutiny, kov+anizotropie+lak. Místnost **1024×512**, při plátně nad 1150 px **2048×1024**. Detail **512×512**. Export map **1024×1024**, výstupní plátno 2048². | MRT: 1 draw / 3 přílohy FBO, povrch 3×. Bez MRT: 3 draw, dohromady povrch 5×. Není float FBO ani MSAA. GPU práce vzniká i když JS `bake` vykáže 0 ms. |
| Mipmapy | Po pečení místnosti `generateMipmap` pro všechny 3 mapy, trilineární minifikace, bias −0,5. Detail bez mipmap. | GPU; samostatnou fyzickou cenu generování mipů jsem neizoloval. Nelze ji vydávat za JS čas volání. Mipy přidají zhruba třetinu paměti. |
| Světlo místnosti | Jeden průchod do RGBA8 snímku: mapy, 6 vzorků stínu reliéfu, 3×3 body okna, slunce a 4 lampy, GGX/Smith/Fresnel, složení s maskou. Detail má 8 stínových vzorků a softbox. | GPU; ve starém měření je cena zahrnuta s pečením. Samotný submit na CPU bývá pod jednotkami ms. |
| Prezentace | Dvě RGBA8 textury snímků pro starou/novou volbu. `BLIT` na plátno, případně 1150 ms přejezd v rAF. Pečení se při animaci neopakuje. | GPU v každém snímku animace; rAF řídí hlavní vlákno. |
| Lupa / poptávka | Druhý kontext samostatně připraví materiál a kreslí detail. Při otevřené poptávce `drawCard → 2D drawImage → toBlob`. Srovnání používá synchronní `toDataURL`. | Exporty mohou vyžádat GPU readback, ale běží až na výslovnou akci; zavřený panel poptávky běžné změny neexportuje. |

Paměť jen tří map místnosti: **8 MiB** v 1024×512 včetně mipů nebo **32 MiB** v 2048×1024. Detail 512²: **3 MiB**. Dva snímky 1280×900: **8,79 MiB**; při 876×616 z měření DPR 1 **4,12 MiB**. K tomu obrázky, kreslicí buffery a interní objekty ovladače. RGB obraz může ovladač fyzicky zarovnat na RGBA; přesné VRAM účtování těmito testy nezjišťuji.

## Implementovaná oprava

- **Jeden worker, dva stálé OffscreenCanvas/WebGL kontexty.** Hlavní vlákno obsluhuje formulář a krátký 2D `drawImage` přijatého ImageBitmap. Žádný nový WebGL kontext při běžné změně. Stejné shadery a výpočty jsou sdílené s přímou náhradní cestou; `_test/build-worker.py --check` kontroluje shodu generovaných bloků.
- **Skutečné zahřátí před odkrytím vzorníku.** Programy všech 7 technik v místnosti i detailu se po jednom připraví a opravdu vykreslí na 4×4. Dokončení zajišťuje i malý **asynchronní** `convertToBlob`, aby se sestavení pipeline neodložilo na první klik. Nenačítají se plné mapy všech technik. Během přípravy je vidět „Načítám vzorník…“, volby se mohou dál sloučit na poslední. KHR se využije, kde existuje; v naměřeném Chromiu jeho nepřítomnost neblokuje hlavní JS vlákno.
- **Cache hotových map s limitem** 32 MiB pro místnost a 8 MiB pro detail. Klíč zahrnuje techniku, všechny barvy a efekty, fyzický výřez a rozlišení. LRU vyřadí staré GPU textury. Jednorázový export 1024² potřebuje jednu 12MiB sadu místo běžného 8MiB limitu detailu.
- **Nové mapy vznikají po 16 řádcích**, při původní velikosti viewportu a stejných souřadnicích šumu. MRT zachová tři původní mapy; bez MRT jsou tři sady pruhů. Mezi pruhy se uvolní worker a tam, kde existuje timer query, se čeká na skutečné dokončení předchozího pruhu. Při GPU timeoutu se další dávky neposílají. Dokončené mapy se teprve potom použijí pro světlo; zrušené se zahodí.
- **Obrázky se dekódují v workeru**, nahrávají přes RGBA/ImageBitmap a upload snímku a masky je oddělen. Cache dekódovaných obrázků má 64MiB limit, odstraněna je druhá cache hotových kombinací držící stejné obrázky. Přímá náhradní cesta má omezenou cache také, ale může držet vedle obrázku jeho bitmapovou kopii.
- **Pohyb světla i prezentace mají nejvýš jednu rozpracovanou a jednu poslední čekající hodnotu.** Zastaralé bitmapy neprojdou kontrolou generace. Zavřený panel nic neexportuje.
- Zrušeno diagnostické synchronní `readPixels` i při `?vzperf=1`. Ponechané snapshoty pro uživatelský export a malý asynchronní snapshot při startu nejsou synchronní čtení přes WebGL API.
- Opravené obrácené `smoothstep`, odstraňování pomocných shaderů a chyba cache po neúspěšném linkování.

**Barvu nelze bezpečně změnit jen uniformem v původním světelném průchodu:** `tint` obsahuje mocninu barvy s proměnným exponentem, saturace, Shabby, směsi i perleť jsou součástí pečení. Prosté násobení hotové mapy novým odstínem by změnilo vzhled. Proto zůstává přesné první pečení nové barvy po pruzích a opakovaná barva používá cache. Velké předpečené PNG sady všech 531 barev × místností × variant nebyly zavedeny.

## Měření před / po

<!-- RESULTS -->

Měřeno na **RTX 4060 Ti / ANGLE Vulkan**, viewport 1440×900, DPR 1, plátno místnosti 876×616, CPU **4×**. Každý sloupec shrnuje **3 běhy, dohromady 33 změn**. Maximum je nejhorší interval ze všech tří běhů; počty jsou součty. Jednorázová příprava před odkrytím se uvádí zvlášť.

| Volba | Před: max ms | Po: max ms | Před / po snímky >33 ms | Před / po Long Tasks |
|---|---:|---:|---:|---:|
| První volby technik | 41.7 | 19.7 | 3 / 0 | 0 / 0 |
| Návrat k technice | 17.4 | 17.3 | 0 / 0 | 0 / 0 |
| Nový odstín | 17.3 | 17.5 | 0 / 0 | 0 / 0 |
| Místnost | 60.3 | 18.7 | 3 / 0 | 3 / 0 |
| Světlo | 40.2 | 19.9 | 3 / 0 | 0 / 0 |
| Pohled | 59.2 | 19.6 | 3 / 0 | 1 / 0 |
| Celkem | 60.3 | 19.9 | 12 / 0 | 4 / 0 |

Soubory: `hitches-final-before-4x-1.json`, `hitches-final-before-4x-2.json`, `hitches-final-before-4x-3.json`; po opravě `hitches-final-guard-4x-2.json`, `hitches-final-guard-4x-3.json`, `hitches-final-guard-4x-4.json`.

- **CPU bez zpomalení:** max 17.5 ms, >33 ms 0, Long Tasks 0.
- **DPR 2 / plátno 1280×900 / mapy 2048×1024:** max 19.7 ms, >33 ms 0, Long Tasks 0.
- **Studená cache, první štuk po zahřátí:** max 19.3 ms, >33 ms 0, Long Tasks 0.

**Cena za plynulé volby je start:** běžná příprava 1714–1762 ms, odkrytí vzorníku 1772–1821 ms od inicializace. Originál při teplé cache v těchto bězích odkryl plátno za 139–142 ms. Při vypnuté shader disk cache nová příprava trvala 5153 ms a odkrytí 5212 ms; během této přípravy byl nejdelší interval **743.4 ms**. Tento zásek při načítání se tedy neukrývá v tvrzení o plynulých změnách. Po odkrytí měl první štuk 19.3 ms.

Přesné ceny uploadů a překladů jsou výše u nálezů a v syrových profilech. `perf.bake` v nové verzi zahrnuje úmyslná asynchronní čekání, není to CPU blokace. Nové timer dotazy zapisují také součet GPU časů pruhů do `perf.bakeGpu`. Samostatná fyzická cena mipmap ani přesná maximální VRAM nebyly izolovaně změřené.

## Vizuální shoda a regrese

<!-- VALIDATION -->

**Původní sada 22/22, rozšířená sada 28/28, skutečný worker 6/6.** Nové testy d1–d6 hlídají cache bez nového pečení, světlo/pohled bez pečení/readPixels, zrušení nedokončených map, uvolňování cache, čekání každého pruhu na GPU a zastavení po timeoutu pruhu. Maketa nyní zachytí dobu GPU při ukončení dotazu, aby pozdější změna konfigurace zpětně neměnila starší dotaz.

| Pixelová sada | Počet stavů | Max RGB rozdíl / 255 |
|---|---:|---:|
| 1440x900@1 | 17 | 1 |
| 1440x900@2 | 7 | 0 |
| 390x844@2 | 7 | 0 |

**Všech 7 základních technik má ve všech třech rozměrech max rozdíl 0/255 v místnosti i detailu.** Rozšířená sada má u vodorovného/svislého travertina nejvýše 1/255 v přibližně 0,001 % pixelů detailu po opravě obrácených hran smoothstep. Ostatní rozšířené stavy mají 0. Porovnávané rozměry jsou shodné.

Skutečný worker smoke ověřil rychlé přepnutí na poslední volbu, pohyb světla, zoom, stažení textury 2048², sestavení obrázku poptávky a další změnu po exportu. Po exportu zůstaly **dva** aktivní renderery; dočasný kontext i hlavní bitmapové plátno exportu se uvolnily. Nebyl odeslán e-mail ani formulář.

Logy a JSON: `_test/vysledky/regrese-original-batch-*.json`, `regrese-final-batch-*.json`, `worker-smoke.json`, `pixely-final-*.json`; souhrn `_test/vysledky/SOUHRN-GPT.json`. `_test/build-worker.py --check` a syntaktické kontroly JS prošly.

## Metodika a reprodukce

- Playwright z `/home/roman/Projects/trimistri-app/node_modules/playwright`, headless Chromium, argumenty `--enable-gpu --ignore-gpu-blocklist --use-angle=vulkan --enable-features=Vulkan`.
- Jediný prohlížeč najednou, bez ovládání fyzické myši/klávesnice. Běhy byly krátké, oddělené; maketové regrese se spouštějí v dávkách s limitem 90 s. Cizí síťové požadavky jsou v testech blokované, místní obrázky se opravdu načítají.
- Originál: `rtk proxy python3 vzornik-lehky/_test/serve.py vzornik-lehky 8850`. Nová verze: stejný server se složkou `vzornik-plynuly` a portem `8851`.
- Měření: `rtk proxy node vzornik-plynuly/_test/hitches.mjs http://127.0.0.1:8851 vlastni-beh 4`. Každá akce běží uvnitř rAF, měří následující 1 s callbackových intervalů přes `performance.now`, počet >33 / >50 ms a PerformanceObserver Long Tasks hlavního vlákna. Následuje čekání na dokončení. U některých prvních pečení může detail doběhnout až za hranicí 1 s; profil běží i během čekání a nejde o důkaz okamžitého dokončení map.
- `--cold` navíc zakazuje shader disk cache Chromia a nastavuje `__GL_SHADER_DISK_CACHE=0`; záměrně zkouší jen první štuk. Není to univerzální důkaz vymazání všech interních cache ovladače. JSON rozlišuje start přípravy od voleb po odkrytí.
- CPU profily `_test/vysledky/profile-*.json` (meziběhy v `meziverze/`) lze načíst v Chrome DevTools Performance/JavaScript profileru. Soubory `hitches-*.json` obsahují syrové intervaly a pomalá nativní volání. `stage-*`, `worker-*`, `cold-*`, `before4` a podobné štítky dokumentují mezikroky; výsledné srovnání jmenuje konkrétní finální soubory.
- Pixely: `_test/pixely.mjs <originál> <nová> <štítek> --cfg 1440x900@2 --7`. Výchozí dlouhá sada má 17 stavů včetně všech technik, travertinových směrů, kovu, mramorové směsi a změn prostředí. Test kontroluje shodné rozměry a nejvyšší RGB rozdíl, selže při rozdílu nad 2/255. Alfa neprůhledných výstupů se nemění.
- Regrese: `rtk proxy python3 vzornik-plynuly/_test/run-regressions.py`. Původní testy čte pomocný runner beze změny ze `vzornik-lehky/_test`, pouze přesměruje nové výsledky do nové složky. Rozšířená kopie používá maketu přímého rendereru; samostatný `_test/worker-smoke.mjs` ověřuje skutečnou worker cestu.
- Starší zkopírované pomůcky `merit.mjs` / `zatez*.mjs` používají hooky WebGL na hlavním vlákně; pro worker neber jejich počty draw jako měření. Autoritativní nové příkazy jsou `hitches.mjs`, `pixely.mjs`, `worker-smoke.mjs` a dávkové regrese popsané výše.
- Strukturální dovednost `codebase-memory` byla načtena a provedena kontrola indexu i pokrytí. Index tohoto repozitáře vynechává `vzornik-lehky/assets`; závěry tedy stojí na přímém čtení aktuálních JS/HTML/CSS a profilech, nikoli na tvrzení o úplnosti grafu.

## Omezení, která zůstávají

1. **Náklad studených shaderů nezmizel z ovladače.** Je přesunut do viditelné jednorázové přípravy. Při tomto startu jsou možné dlouhé intervaly snímků GPU; neuvádím start jako plynulý. Běžný limit cache není měření maximální špičky VRAM; přechodné buffery a interní objekty ovladače jsou navíc. Bez fyzické zkoušky slabého PC nelze slíbit, že vadný ovladač nikdy nezamrzne. Jedna GPU dávka a timeout významně omezují hromadění práce, neumožňují přerušit již běžící nativní kompilaci ovladače.
2. První nový odstín/efekt po zahřátí stále potřebuje přesné pečení. Výsledný obraz se může objevit později, i když stránka dál přijímá vstup. Záměrně se nesnižuje rozlišení ani nepředstírá dokončená volba nekvalitním přebarvením.
3. Skutečné měření je na RTX 4060 Ti, nikoli na fyzickém slabém notebooku. CPU throttling 4× nezpomaluje GPU ani přesně nenapodobuje jiný ovladač. Firefox, Safari/WebKit, skutečné mobily, 15minutový tepelný test a skutečný reset zamrzlé GPU nebyly ověřeny.
4. Přímá náhradní cesta bez Worker/OffscreenCanvas zůstává funkční a pokrytá maketou. Pokud API existují, ale samotný worker/WebGL v něm selže, aplikace přejde na statickou náhradu; automatický návrat na hlavní WebGL kontext po této chybě není implementovaný. Přímá cesta nemá stejnou záruku oddělení kompilací od UI. Bez timer query nelze stejným způsobem přesně časovat GPU; worker používá asynchronní snapshot jako dodatečný odstup. Nejde o změřené chování starého nepodporovaného zařízení.
5. Export 2048² je výslovná náročnější akce s dočasným třetím kontextem, stejně jako v originálu. Je oddělený od běžného výběru a ověřený funkčně; jeho dlouhodobý stres na slabé GPU nebyl měřen.
6. Tato kontrola neposuzuje věrnost reálnému fyzickému vzorku, katalogové správnosti 531 odstínů, fotorealismu nebo bezpečnost cizích analytických služeb. Vzhled je porovnávaný s původním vzorníkem.

Změny se commitují pouze z této složky. Commity zůstávají lokální podle výslovného zadání.
