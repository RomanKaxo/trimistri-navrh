#!/usr/bin/env python3
"""One headless browser at a time; each batch has a 90 s wall-clock ceiling."""
import subprocess
from pathlib import Path
out=Path(__file__).parent/'vysledky'
groups=['b1a,b1b,b1c,b1d,b2a,b2b,b2c','b3,b4a,b4b,b4c,b5','c1,c2,c3,c4','c5','c6,c7,c8,c9,c10']
for version,runner,port in [('original','original-regrese.mjs',8850),('final','regrese.mjs',8851)]:
    batches=groups+(['d1,d2,d3,d4,d5,d6'] if version=='final' else [])
    for i,group in enumerate(batches,1):
        label=f'{version}-batch-{i}'
        with (out/(label+'.txt')).open('w') as log:
            r=subprocess.run(['rtk','proxy','node',str(Path(__file__).parent/runner),f'http://127.0.0.1:{port}',label,'--jen',group],stdout=log,stderr=subprocess.STDOUT,timeout=90)
        print(label,'PASS' if not r.returncode else 'FAIL',flush=True)
        if r.returncode:raise SystemExit(r.returncode)
