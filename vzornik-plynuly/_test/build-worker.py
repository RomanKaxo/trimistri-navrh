#!/usr/bin/env python3
"""Keep the worker's shader and renderer blocks identical to the direct fallback."""
from pathlib import Path
import sys
root=Path(__file__).resolve().parents[1]
main=(root/'assets/js/vzornik-sterky.js').read_text()
path=root/'assets/js/vzornik-render-worker.js'
worker=path.read_text()
header=worker[:worker.index('  const VERT =')]
footer=worker[worker.index('const renderers = new Map();'):]
shaders=main[main.index('  const VERT ='):main.index('  /* homografie:')]
renderer=main[main.index('  function makeMainGL('):main.index('  /* porovnání:')].replace('function makeMainGL(', 'function makeGL(')
expected=header+shaders+renderer+footer
if '--check' in sys.argv:
    if expected!=worker:raise SystemExit('Worker renderer is stale: run _test/build-worker.py')
    print('Worker renderer matches main source')
else:path.write_text(expected)
