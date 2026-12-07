// Run unchanged source tests; redirect only the output directory into this copy.
import fs from 'node:fs';
import path from 'node:path';
const original=path.resolve('vzornik-lehky/_test');
let source=fs.readFileSync(path.join(original,'regrese.mjs'),'utf8');
source=source.replace("const HERE = path.dirname(fileURLToPath(import.meta.url));",'const HERE = '+JSON.stringify(original)+';');
source=source.replace("const outDir = path.join(HERE, 'vysledky');",'const outDir = '+JSON.stringify(path.resolve('vzornik-plynuly/_test/vysledky'))+';');
await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
