#!/bin/bash
# Celá sada měření před/po na skutečné grafice (jeden prohlížeč naráz, nízká priorita). Adresy: živá 8842, opravená 8841, lehká 8843.
# Použití: bash mereni-vse.sh [A B C D E F G H]   (bez argumentů všechno); logy ve vysledky/zatez/log-vse-*.txt
cd "$(dirname "$0")" || exit 1
U=http://127.0.0.1:8842; O=http://127.0.0.1:8841; L=http://127.0.0.1:8843
N="nice -n 15"
SEL="${@:-A B C D E F G H}"
has() { [[ " $SEL " == *" $1 "* ]]; }
mkdir -p vysledky/zatez
run() { echo "== $(date +%T) $*"; "$@"; echo "   konec $(date +%T) ($?)"; sleep 4; }
has A && for v in "zive:$U" "opravena:$O" "lehky:$L"; do n=${v%%:*}; u=${v#*:}; run $N node zatez.mjs $u final-A-$n klid,techniky,dlouhy --dpr 1 --long 100; done
has B && for v in "zive:$U" "opravena:$O" "lehky:$L"; do n=${v%%:*}; u=${v#*:}; run $N node zatez.mjs $u final-B-$n techniky --dpr 2 --cold; done
has C && for v in "zive:$U" "opravena:$O" "lehky:$L"; do n=${v%%:*}; u=${v#*:}; run $N node zatez.mjs $u final-C-$n klid-skip,rychle --dpr 2 --n 40 --gap 60 --rep 3; done
has D && for v in "zive:$U" "opravena:$O" "lehky:$L"; do n=${v%%:*}; u=${v#*:}; run $N node zatez.mjs $u final-D-$n klid-skip,rychle --dpr 2 --n 40 --gap 60 --rep 1 --cold; done
has E && for v in "zive:$U" "opravena:$O" "lehky:$L"; do n=${v%%:*}; u=${v#*:}; run $N node zatez.mjs $u final-E-$n lupa --dpr 1; done
has F && { run $N node zatez.mjs $L final-F-lehky stres --dpr 2 --stres 300; run $N node zatez.mjs $U final-F-zive stres --dpr 2 --stres 150; }
has G && { run $N node merit.mjs $U $L final-gpu --runs 2; run $N node merit.mjs $U $L final-gpu-cpu4 --runs 1 --cpu 4 --rychle; run $N node merit.mjs $U $L final-gpu-cpu6 --runs 1 --cpu 6 --rychle; }
has H && run $N node pixely.mjs $U $L final
echo "VSE HOTOVO $(date +%T)"
