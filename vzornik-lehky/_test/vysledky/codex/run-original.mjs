import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const out = path.dirname(fileURLToPath(import.meta.url));
const here = path.resolve(out, '../..');
const script = process.argv[2];
process.argv.splice(1, 2, path.join(here, script));
const write = fs.writeFileSync.bind(fs), mkdir = fs.mkdirSync.bind(fs);
fs.writeFileSync = (p, ...args) => {
  const s = String(p);
  if (s.startsWith(path.join(here, 'vysledky') + '/') && /(?:regrese-|zatez-)[^/]+\.json$/.test(s)) return write(path.join(out, path.basename(s)), ...args);
  throw new Error('Zápis mimo povolené výsledky: ' + s);
};
fs.mkdirSync = (p, ...args) => path.resolve(String(p)) === path.join(here, 'vysledky') ? undefined : mkdir(p, ...args);
await import(pathToFileURL(path.join(here, script)));
