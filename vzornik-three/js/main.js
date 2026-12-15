import { catalog, rooms, lights, techniques } from './catalog.js';
import { icon } from './icons.js';
const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const state = {
  tech:query.get('t'), shade:query.get('s'), room:query.get('m'), light:query.get('l'),
  mode:query.get('mode') || (query.has('lite') ? (query.get('lite')==='1'?'lite':'fine') : 'auto'),
  o: Object.fromEntries([...query].filter(([key])=>key.startsWith('o_')).map(([key,v])=>[key.substring(2),v]))
};
if (query.has('v')) state.o.provedeni = query.get('v');
let normalize, selection, view, limited = false, lost = false, lastMs = 0;
const memo = new Map();
const small = matchMedia('(pointer:coarse)').matches || innerWidth<780 || navigator.hardwareConcurrency<=4 || navigator.deviceMemory<=4;
const forced = [768,1024,1536,2048,3072].includes(+query.get('r')) ? +query.get('r') : 0;
// Explicit resolution keeps reproducible reference views. Automatic starts cheap.
let automatic = forced && !small ? 'full' : 'lite';
let probing = !forced && !small;
const level = () => state.mode === 'auto' ? automatic : state.mode === 'fine' ? 'full' : 'lite';
const resolution = () => forced || ({lite:1024, medium:1536, full:2048})[level()];
function adapt(next) {
  if (state.mode !== 'auto' || limited || lost || forced) return;
  probing = false;
  if (automatic === next) return;
  automatic = next;
  state.res = resolution();
  requestPaint();
}
function serialize() {
  const u = new URL(location.pathname, location.origin);
  const p = u.searchParams;
  p.set('m',state.room); p.set('t',state.tech); p.set('s',state.shade);
  if (state.light) p.set('l',state.light);
  for(const [key,val] of Object.entries(state.o)) p.set(key==='provedeni'?'v':'o_'+key,val);
  if (state.mode!=='auto') p.set('mode',state.mode);
  return u;
}

function choice(group,id,text,img,onClick,symbol) {
  const b=document.createElement('button');
  b.dataset.id=id;
  if(img) { const i = new Image(); i.alt=''; i.src=img; b.append(i); }
  if(symbol) b.append(icon(symbol));
  b.append(text); b.onclick=onClick; $(group).append(b);
}
function revealRoom() {
  const strip = $('rooms'), active = strip.querySelector('[aria-pressed=true]');
  if (!active || !strip.clientWidth) return;
  const a = active.getBoundingClientRect(), r = strip.getBoundingClientRect();
  if (a.left < r.left || a.right > r.right) strip.scrollLeft += a.left + a.width / 2 - r.left - r.width / 2;
}
function initControls() {
  for(const [key,label] of Object.entries(rooms)) {
    choice('rooms',key,label,'thumbs/'+key+'.webp?v=9',()=>set({room:key}));
  }
  const strip = $('rooms'), prev = $('prev-rooms'), next = $('next-rooms');
  const arrows = () => {
    prev.disabled = strip.scrollLeft <= 1;
    next.disabled = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 1;
  };
  const page = dir => strip.scrollBy({
    left:dir * Math.max(90, strip.clientWidth - 52),
    behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  });
  prev.onclick = () => page(-1);
  next.onclick = () => page(1);
  strip.addEventListener('scroll', arrows, {passive:true});
  new ResizeObserver(() => { revealRoom(); arrows(); }).observe(strip);
  for(const [key,[label]] of Object.entries(techniques)) {
    choice('tech',key,label,'swatches/'+key+'.webp?v=9',()=>set({tech:key}));
  }
  for(const [key,label] of Object.entries(lights)) {
    choice('light',key,label,null,()=>set({light:key}),key||'day');
  }
  $('filter').oninput=filter;
  // A palette can have 165 entries. Keep it a single tab stop.
  $('shades').onkeydown=e=>{
    const grid=$('shades'), items=[...grid.querySelectorAll('button:not([hidden])')];
    const start=items.indexOf(e.target);
    if(start<0) return;
    const cols=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const next={ArrowLeft:start-1, ArrowRight:start+1, ArrowUp:start-cols,
      ArrowDown:start+cols, Home:0, End:items.length-1}[e.key];
    if(next===undefined) return;
    e.preventDefault();
    const target=items[Math.max(0,Math.min(items.length-1,next))];
    e.target.tabIndex=-1; target.tabIndex=0; target.focus();
  };
  $('skip').onclick=()=>{
    const panel=$('panel'), title=document.querySelector('.shade-title');
    const target=$('searchbar').hidden ? $('shades').querySelector('.sw[aria-pressed=true]') : $('filter');
    panel.scrollTop+=title.getBoundingClientRect().top-panel.getBoundingClientRect().top-15;
    target.focus({preventScroll:true});
  };
  $('quality').onchange=e=>{ limited=false; set({mode:e.target.value}); };
  for(const key of ['minus','plus','home']) $(key).onclick=()=>view?.move(key);
  $('c').onkeydown=e=>{
    const action={ArrowLeft:'left',ArrowRight:'right',Home:'home','+':'plus','=':'plus','-':'minus'}[e.key];
    if(action && !e.ctrlKey && !e.metaKey) {e.preventDefault();view?.move(action);}
  };
  $('full').onclick=()=>{
    const large=document.body.classList.toggle('large');
    const label=large?'Zmenšit náhled':'Zvětšit náhled';
    $('full').setAttribute('aria-pressed',large);
    $('full').setAttribute('aria-label',label);
    $('full').title=label;
    $('full').replaceChildren(icon(large?'shrink':'expand'));
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && document.body.classList.contains('large')) $('full').click();
  });
  document.addEventListener('visibilitychange',()=>view?.invalidate());
  $('c').addEventListener('webglcontextlost',e=>{
    e.preventDefault(); lost=true; fallback(); requestPaint();
  });
  $('c').addEventListener('webglcontextrestored',()=>{
    lost=false; limited=false; requestPaint();
  });
  $('quote').onclick=()=>share(true);
  $('share').onclick=()=>share(false);
  $('close').onclick=()=>$('dialog').close();
  $('copy').onclick=async()=>{
    try {
      await navigator.clipboard.writeText($('url').value);
      $('copied').textContent='Odkaz je ve schránce.';
    } catch {
      $('url').select(); $('copied').textContent='Zkopírujte označený odkaz.';
    }
  };
  $('share').disabled=$('quote').disabled=false;
}

const fold = text=>text.toLowerCase().replace(/[-\s]/g,'');
function filter() {
  const value=fold($('filter').value);
  let count=0;
  for(const b of $('shades').children) {
    b.hidden=!fold(b.title).includes(value);
    if (!b.hidden) count++;
  }
  const tab=$('shades').querySelector('.sw[aria-pressed=true]:not([hidden])') || $('shades').querySelector('.sw:not([hidden])');
  for(const b of $('shades').children) b.tabIndex=b===tab?0:-1;
  $('empty').hidden=count>0;
  $('shades').scrollTop=0;
}
function makeSwatches() {
  $('filter').value='';
  $('searchbar').hidden=selection.list.length<=18;
  $('shades').replaceChildren(...selection.list.map(sh=>{
    const b=document.createElement('button'), color=sh['data-color'];
    b.className='sw'; b.style.backgroundColor=color; b.dataset.id=sh.value;
    const rgb=parseInt(color.slice(1),16);
    if ((rgb>>16)*.3 + ((rgb>>8)&255)*.59 + (rgb&255)*.11>142) b.style.setProperty('--check','#191a17');
    b.title=sh['data-name']; b.setAttribute('aria-label',b.title);
    b.onclick=()=>set({shade:sh.value});
    return b;
  }));
  filter();
}
/* Jakub 15. 12.: u metalické úpravy a kovů malý otazníček s vysvětlením */
const HELP={
  uprava:'Metalická úprava přidá stěrce kovový lesk, který zvýrazní její strukturu. Hodí se na efektní stěnu.',
  kov:'Barva kovového lesku. Podle ní stěna v bočním světle „hraje“.',
  efekt:'Jak silný a jaký kovový lesk bude: metalický, jemný, nebo lesklý.',
  mramor2:'Barva žilek, které mramorový efekt protínají.'
};
function helpButton(id,note) {
  const b=document.createElement('button');
  b.type='button'; b.className='help'; b.textContent='?'; b.setAttribute('aria-label','Vysvětlení: '+HELP[id]); b.title=HELP[id];
  b.setAttribute('aria-expanded','false');
  b.onclick=e=>{ e.preventDefault(); e.stopPropagation(); const open=note.hidden; note.hidden=!open; b.setAttribute('aria-expanded',open); };
  return b;
}
function updateOptions() {
  const focus=document.activeElement?.id;
  $('opts').replaceChildren(...selection.inputs.flatMap(({id,title,pairs})=>{
    if (pairs.every(([k])=>/^#[0-9a-f]{6}$/i.test(k))) { /* Jakub 15. 12.: u barev vždy vzorek barvy, ne jen kód */
      const box=document.createElement('div'), head=document.createElement('div'), grid=document.createElement('div');
      box.className='cp'; grid.className='cp-grid'; head.className='cp-head';
      const cur=pairs.find(([k])=>k===state.o[id])||pairs[0];
      head.append(title+': ',Object.assign(document.createElement('b'),{textContent:cur[1]}));
      for(const [key,text] of pairs) {
        const b=document.createElement('button'), rgb=parseInt(key.slice(1),16);
        b.className='cs'; b.type='button'; b.style.backgroundColor=key; b.title=text; b.setAttribute('aria-label',title+' '+text);
        b.setAttribute('aria-pressed',key===cur[0]); b.id=id+'-'+key.slice(1);
        if ((rgb>>16)*.3 + ((rgb>>8)&255)*.59 + (rgb&255)*.11>142) b.style.setProperty('--check','#191a17');
        b.onclick=()=>set({o:{...state.o,[id]:key}});
        grid.append(b);
      }
      if (HELP[id]) { const note=document.createElement('p'); note.className='help-note'; note.hidden=true; note.textContent=HELP[id]; head.append(helpButton(id,note)); box.append(head,note,grid); return [box]; }
      box.append(head,grid); return [box];
    }
    const label=document.createElement('label'), el=document.createElement('select');
    let extra=null;
    if (HELP[id]) { const note=document.createElement('p'); note.className='help-note'; note.hidden=true; note.textContent=HELP[id]; label.append(title,helpButton(id,note),el); extra=note; } else label.append(title,el);
    el.id=id;
    for(const [key,text] of pairs) el.add(new Option(text,key));
    el.value=state.o[id];
    el.onchange=()=>set({o:{...state.o,[id]:el.value}});
    return extra ? [label,extra] : [label];
  }));
  if (focus && $('opts').contains($(focus))) $(focus).focus({preventScroll:true});
}
function updateUI(techChanged,optsChanged) {
  if(techChanged) makeSwatches();
  if(techChanged || optsChanged) updateOptions();
  for(const [id,value] of Object.entries({rooms:state.room,tech:state.tech,light:state.light,shades:state.shade})) {
    const group=$(id);
    const prev=group.querySelector('[aria-pressed=true]');
    if(prev?.dataset.id===value) continue;
    for(const b of group.children) {
      const active=b.dataset.id===value;
      b.setAttribute('aria-pressed',active);
      if(id==='shades') b.tabIndex=active?0:-1;
    }
    if (id==='rooms') revealRoom();
    if (id==='shades' && techChanged && group.scrollHeight>group.clientHeight) {
      const current=group.querySelector('[aria-pressed=true]');
      group.scrollTop=current.getBoundingClientRect().top-group.getBoundingClientRect().top-group.clientHeight/2;
    }
  }
  const wet=['koupelna','kuchyn'].includes(state.room);
  const [,about,traits=[]]=techniques[state.tech];
  $('desc').textContent=about;
  $('traits').replaceChildren(...['vzhled','kam','voda'].flatMap((name,i)=>{
    if (!traits[i]) return [];
    const item=document.createElement('li');
    item.append(icon(name),traits[i]);
    return [item];
  }));
  $('wet').hidden=!wet;
  $('wet').textContent=['stuk','encanto','seta'].includes(state.tech) ?
    'Pouze ukázka vzhledu. Pro tuto místnost doporučujeme vybrat jinou techniku.' :
    'Vhodnost pro vlhké prostředí a ochranný nátěr ověříme podle podkladu.';
  $('shname').textContent=selection.shade['data-name'];
  $('quality').value=state.mode;
  $('mode-label').textContent=state.mode==='auto' ? 'Automaticky' : $('quality').selectedOptions[0].textContent;
}

function share(quote) {
  const detail = [techniques[state.tech][0],selection.shade['data-name'],
    ...selection.inputs.map(v=>v.label),rooms[state.room],lights[state.light]].join(' · ');
  const url=serialize();
  const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  $('dialog-title').textContent=quote?'Nezávazná poptávka':'Sdílet výběr';
  $('summary').textContent=detail;
  $('url').value=url.href;
  $('contact').hidden=!quote;
  $('link-wrap').hidden=$('copy').hidden=quote && local;
  $('copied').textContent=local && !quote?'Místní odkaz funguje jen na tomto počítači.':'';
  const email=new URL('mailto:info@trimistri.cz');
  const body=['Dobrý den,','','mám zájem o nacenění této stěrky ze showroomu.',detail];
  if (!local) body.push(url.href);
  body.push('','Plocha v m²','Obec','','Děkuji.');
  email.search='subject='+encodeURIComponent('Poptávka stěrky – '+selection.shade['data-name'])+'&body='+encodeURIComponent(body.join('\n'));
  $('email').href=email.href;
  $('dialog').showModal();
}

// Serial scene changes. Rapid clicks collapse to the latest state.
let pending=false, work=null;
let reason='';
function fallback(error) {
  limited=true; if(error) reason=String(error.message||error).slice(0,160);
  view?.dispose(); view=null;
  if(error) console.warn('3D náhled není dostupný.',error);
}
async function render() {
  const lite=level()==='lite';
  const sel={...state, lite, level:level(), probe:probing && state.mode==='auto',
    adapt:state.mode==='auto' && !forced ? adapt : null, obsolete:()=>pending || lost,
    ao:!lite && (state.mode==='fine' || query.get('ao')==='1'),
    color:selection.color, color2:selection.color2,...(selection.marble?{prov:4,mix:2,mixCol:selection.marble}:{}),sheen:selection.sheen,hi:selection.shade['data-hi'],lo:selection.shade['data-lo']};
  const started=performance.now();
  if (!view && !limited && !lost) {
    // Don't transfer Three.js or GLBs to a browser without a WebGL 2 context.
    try {
      $('c').addEventListener('webglcontextcreationerror',e=>{reason='WebGL 2: '+String(e.statusMessage||'nelze vytvořit').slice(0,140);},{once:true});
      limited=!$('c').getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance'});
      if(limited && !reason) reason='WebGL 2 není v prohlížeči dostupné';
    } catch(e) { limited=true; reason='WebGL 2: '+String(e.message||e).slice(0,140); }
  }
  if (!limited && !lost) {
    try {
      if (!view) {
        const {viewer}=await import('./viewer.js');
        if (lost || pending) return;
        view=viewer($('c'), error=>{
          fallback(error);
          // Shader stěrky se nesestavil: jednou zkusíme úspornou scénu (méně map), jinak platí hláška níže. Holou zeď neukazujeme.
          if (error?.shader && level()!=='lite') { limited=false; state.mode='lite'; $('quality').value='lite'; }
          requestPaint();
        });
      }
      await view.update(sel);
    } catch(error) {
      fallback(error);
      // Detailní scéna se nevešla: jednou zkusíme úspornou, žádný plochý obrázek.
      if (level()!=='lite') { limited=false; state.mode='lite'; $('quality').value='lite'; requestPaint(); return; }
    }
  }
  if (pending) return;
  // Showroom je vždy 3D. Když ho prohlížeč nespustí, řekneme to a stěnu nekreslíme.
  const off=limited || lost;
  $('c').hidden=off;
  $('tools').hidden=off;
  $('guidance').classList.toggle('flat',off);
  $('guidance').textContent=off?'3D showroom se v tomto prohlížeči nepodařilo spustit. Zkuste stránku načíst znovu nebo ji otevřít v jiném prohlížeči.'+(lost?' (grafický kontext byl ztracen)':reason?' ('+reason+')':''):'Tažením otáčíte pohled';
  $('mode-label').textContent=$('quality').selectedOptions[0].textContent;
  lastMs=Math.round(performance.now()-started);
}
async function flush() {
  $('busy').textContent='Načítám místnost…';
  const delayed=setTimeout(()=>{$('busy').hidden=false;},220);
  try {
    do {
      pending=false;
      await render();
    } while (pending);
    $('busy').hidden=true;
  } catch(error) {
    $('busy').hidden=false; $('busy').textContent='Náhled se nenačetl. Zkuste jinou místnost.';
    console.warn(error);
  } finally { clearTimeout(delayed); work=null; }
}
function requestPaint() {
  pending=true;
  if (!work) work=Promise.resolve().then(flush);
  return work;
}
/* Honza 15. 12.: v koupelně jen techniky vhodné do vlhka (bez štuku, Encanta a Ottocenta). */
const notForBath=['stuk','encanto','seta'];
function set(changes) {
  /* Jakub + Honza 15. 12.: po kliknutí na Krb se rovnou ukáže Encanto */
  if (changes.room==='krb' && state.room!=='krb' && changes.tech===undefined) changes={...changes,tech:'encanto'};
  if ((changes.room??state.room)==='koupelna' && notForBath.includes(changes.tech??state.tech)) changes={...changes,tech:'beton'};
  const techChanged=changes.tech!==undefined && changes.tech!==state.tech;
  if (techChanged) {
    memo.set(state.tech,{o:state.o,shade:state.shade});
    Object.assign(state,memo.get(changes.tech)||{o:{},shade:null});
  }
  Object.assign(state,changes);
  selection=normalize(state);
  for(const b of $('tech').children) b.hidden=state.room==='koupelna' && notForBath.includes(b.dataset.id);
  state.res=resolution();
  updateUI(techChanged || !$('shades').children.length,!!changes.o);
  const link=serialize();
  for (const key of ['r','ao']) if(query.has(key)) link.searchParams.set(key,query.get(key));
  history.replaceState(null,'',link);
  return requestPaint();
}
try {
  const result=await fetch('./data/odstiny.json');
  if(!result.ok) throw Error('odstiny.json');
  normalize=catalog(await result.json());
  initControls();
  await set({});
  window.__v3={get busy(){return !!work;},get level(){return level();},get S(){return view?.scene;},state,set,rebake:requestPaint,get ms(){return lastMs;}};
} catch(error) {
  $('busy').hidden=false;
  $('busy').textContent='Vzorník se nenačetl. Obnovte prosím stránku.';
  console.error(error);
}
