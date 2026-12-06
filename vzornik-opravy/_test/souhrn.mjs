// Souhrn měření: node souhrn.mjs <štítek> [--akce]
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const label = process.argv[2], detail = process.argv.includes('--akce');
const d = JSON.parse(fs.readFileSync(path.join(HERE, 'vysledky', `merit-${label}.json`), 'utf8'));
const pct = (a, p) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const med = a => pct(a, .5), f = v => (Number.isFinite(v) ? v.toFixed(v < 2 ? 2 : v < 10 ? 1 : 0) : '-');
const ok = d.data.filter(x => !x.error);
console.log(`# ${label}: ${d.mode}${d.cpu > 1 ? ' CPU ' + d.cpu + 'x' : ''}${d.vzperf ? ' vzperf=1' : ''}, ${d.W}x${d.H}@${d.DPR}, běhů ${d.runs} (chyb ${d.data.length - ok.length})`);
const rv = r => ok.filter(x => x.rev === r);
const L = rv('zive'), F = rv('opravena');
const row = (n, a, b, unit = 'ms') => console.log(n.padEnd(46), `${a}`.padStart(22), `${b}`.padStart(22));
console.log('\n' + 'metrika'.padEnd(46), 'živá (med / p95 / max)'.padStart(22), 'opravená'.padStart(22));
const trip = a => (a.length ? `${f(med(a))} / ${f(pct(a, .95))} / ${f(Math.max(...a))}` : '-');
row('start: sekce -> první present() [ms]', trip(L.map(x => x.start.toPresent)), trip(F.map(x => x.start.toPresent)));
row('start: volání draw při startu (celkem)', trip(L.map(x => x.start.drawsTotal)), trip(F.map(x => x.start.drawsTotal)));
row('start: volání present při startu (celkem)', trip(L.map(x => x.start.presentsTotal)), trip(F.map(x => x.start.presentsTotal)));
const groups = [...new Set(ok.flatMap(x => x.actions.map(a => a.group)))];
for (const g of groups) {
  const v = r => r.flatMap(x => x.actions.filter(a => a.group === g && a.toPresent != null).map(a => a.toPresent));
  row(`${g}: klik -> present() [ms]`, trip(v(L)), trip(v(F)));
}
for (const t of ['beton', 'marmorino', 'travertino']) {
  const gg = r => r.flatMap(x => x.gestures.filter(g => g.tech === t));
  const a = gg(L), b = gg(F);
  row(`gesto ${t}: p95 intervalu snímku [ms]`, trip(a.map(x => x.p95)), trip(b.map(x => x.p95)));
  row(`gesto ${t}: snímky > 33 ms (z ~${a[0] ? a[0].n : '?'})`, trip(a.map(x => x.over33)), trip(b.map(x => x.over33)));
  row(`gesto ${t}: vykreslení lupy na snímek`, trip(a.map(x => x.drawsDet / x.n)), trip(b.map(x => x.drawsDet / x.n)));
}
const dim = r => [...new Set(r.map(x => JSON.stringify(x.dims)))].join(' | ');
console.log('\nrozměry živá  :', dim(L)); console.log('rozměry opravená:', dim(F));
console.log('lupa při gestech (živá/opravená):', [...new Set(L.flatMap(x => x.gestures.map(g => g.loupe)))].join(), '/', [...new Set(F.flatMap(x => x.gestures.map(g => g.loupe)))].join());
console.log('chyby v konzoli:', ok.flatMap(x => x.errors).length, ' chybějící soubory:', ok.flatMap(x => x.miss).length);
if (detail) {
  console.log('\nakce'.padEnd(34), 'živá med'.padStart(10), 'opr. med'.padStart(10), 'živá p95'.padStart(10), 'opr. p95'.padStart(10), 'draw/pres/bake živá', 'opr.');
  const names = [...new Set(ok.flatMap(x => x.actions.map(a => a.name)))];
  for (const n of names) {
    const v = r => r.flatMap(x => x.actions.filter(a => a.name === n && a.toPresent != null));
    const a = v(L), b = v(F); const c = z => z.length ? `${z[0].drawsRoom}/${z[0].presents}/${z[0].bakesRoom}+${z[0].bakesDet}` : '-';
    console.log(n.padEnd(34), f(med(a.map(x => x.toPresent))).padStart(10), f(med(b.map(x => x.toPresent))).padStart(10), f(pct(a.map(x => x.toPresent), .95)).padStart(10), f(pct(b.map(x => x.toPresent), .95)).padStart(10), c(a).padStart(14), c(b).padStart(12));
  }
}
