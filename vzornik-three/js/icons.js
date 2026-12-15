const paths = {
  share:'M8.5 10 16 6m-7.5 8L16 18M9 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0m0 14a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  settings:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0m7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  down:'M6 9l6 6 6-6', close:'M6 6l12 12M6 18 18 6',
  arrow:'M5 19 19 5M6 5h13v13',
  expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  shrink:'M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6',
  minus:'M5 12h14', plus:'M5 12h14M12 5v14',
  reset:'M3 4v6h6M3.3 10a9 9 0 1 1 .8 7',
  copy:'M9 9h12v12H9zM5 15H3V3h12v2',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0m-2.2 5.3L21 21',
  day:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  vecer:'M2 17h20M6 21h12m-12-7a6 6 0 0 1 12 0M12 2v3M3 7l2 2m14 0 2-2',
  noc:'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z',
  vzhled:'M11 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 16v5m-2.5-2.5h5',
  kam:'M3 11 12 4l9 7M5.5 9.5V20h13V9.5M10 20v-6h4v6',
  voda:'M12 3c3.5 4.2 6 7.3 6 10.5a6 6 0 0 1-12 0C6 10.3 8.5 7.2 12 3Z'
};
export function icon(name) {
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg'), path=document.createElementNS(ns,'path');
  for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.75,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true})) svg.setAttribute(k,v);
  path.setAttribute('d',paths[name]);
  svg.append(path);
  return svg;
}
document.querySelectorAll('[data-icon]').forEach(el=>el.append(icon(el.dataset.icon)));
