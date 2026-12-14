# Měkké stíny ve 3D showroomu

Web při vstupu do místnosti načte jednu datovou texturu z tex/light-*.webp. Červený kanál popisuje dostupnost rozptýleného světla, zelený viditelnost okna a modrý viditelnost svítidla. Shora dolů jsou uložené podlaha s kobercem, zadní stěna a obě boční stěny. Přímé slunce zůstává dynamické. Při změně odstínu nebo intenzity světla lze mapy použít znovu.

Mapy přepočítej po úpravě polohy nábytku nebo svítidla. Při změně rozměrů místnosti, rozměrů okna či velikosti atlasu slaď také souřadnice v bake.cpp a js/osvetleni.js. Vlastní natočení modelů s opts.yaws mapy vypíná. Pro 2D náhled zůstávají samostatné předrenderované obrázky.

## Přepočet

Spusť nad zdrojovou složkou vzornik-three lokální server na portu 8847. Export používá nainstalovaný Playwright s Chromiem. Pokud ho Node nenajde, nastav pro tento příkaz PLAYWRIGHT_MODULE na cestu k balíčku. V čistém pracovním adresáři spusť následující příkazy po nastavení proměnné SRC na absolutní cestu ke zdrojům vzornik-three. Kompilátor potřebuje libwebp a OpenMP. Mezivýsledky .bin i vypočítané soubory vzniknou v pracovním adresáři.

```bash
rtk proxy node "$SRC/_zdroj/osvetleni/export.cjs" 8847
rtk proxy g++ -std=c++17 -O3 -ffast-math -fopenmp "$SRC/_zdroj/osvetleni/bake.cpp" -lwebp -o bake
for room in obyvak loznice kuchyn krb koupelna detsky predsin
do
  rtk proxy env OMP_NUM_THREADS=5 nice -n 12 ./bake "$room.bin" "light-$room.webp"
done
```

Při přepočtu jen některých místností můžeš za číslo portu předat jejich názvy oddělené mezerou. Omez pak stejným způsobem i výpočet v cyklu.

Po kontrole nahraď odpovídající mapy v tex. Překontroluj na světlém i tmavém betonu pohled ve dne, večer a v noci. Adresář _zdroj se na web nekopíruje.

## Nový krb, dětský pokoj a předsíň

Nábytek je v js/krb.js, js/detsky.js a js/predsin.js. Každý modul vytváří vlastní skupinu v metrech a upravuje svítidla přes userData.setLight. Překážky pro výpočet stínů určuje geometrie. Průsvitná stínítka a plameny proto používají userData.noBake. Při změně nábytku nebo polohy svítidla nejdřív přepočítej světelné mapy dle postupu výše.

Po úpravě těchto tří scén vytvoří nástroj nahledy.cjs ze stejných 3D modelů také náhledy pro slabší zařízení. Používá Playwright s Chromiem a Sharp. Pokud nejsou v cestě Node, nastav PLAYWRIGHT_MODULE a SHARP_MODULE na cesty k oběma balíčkům. Po spuštění z pracovního adresáře uloží do preview a thumbs ve zdrojích nové podklady bez stěrky, bezeztrátové masky a miniatury. Kontrolní obrázky se stěrkou zůstanou v pracovním adresáři.

```bash
rtk proxy node "$SRC/_zdroj/osvetleni/nahledy.cjs" krb detsky predsin
```

Upravuješ-li pouze jednu místnost, zadej za příkaz jen její jméno. Při nasazení nové verze již používaných obrázků změň i verzi v odkazech na náhled, masku, miniaturu a světelnou mapu.
