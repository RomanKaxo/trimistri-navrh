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
    choice('tech',key,label,'swatches/'+key+'.webp?v=11',()=>set({tech:key}));
  }
  for(const [key,label] of Object.entries(lights)) {
    choice('light',key,label,null,()=>set({light:key}),key||'day');
  }
  $('filter').oninput=filter;
  // A palette can have 165 entries. Keep it a single tab stop.
  $('shades').onkeydown=e=>{
    const grid=$('shades'), items=[...grid.querySelectorAll('button:not([hidden])')].filter(b=>b.offsetParent);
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
  $('more').onclick=()=>openShades($('shades').classList.contains('collapsed'));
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
  $('compare').onclick=async()=>{
    if (!$('cmp').hidden) return stopCompare();
    const shot=await view?.snapshot?.().catch(()=>null);
    if (!shot) return;
    closeBubble();
    const img=$('cmp').querySelector('img');
    img.src=URL.createObjectURL(shot); await img.decode().catch(()=>{});
    const range=$('cmp').querySelector('input');
    range.value=50; range.oninput();
    $('cmp').hidden=false; $('stage').classList.add('comparing'); img.dataset.h=$('stage').clientHeight;
    $('compare').setAttribute('aria-pressed','true'); $('compare').textContent='Ukončit porovnání';
  };
  $('cmp').querySelector('input').oninput=function(){ $('cmp').style.setProperty('--x',this.value+'%'); };
  /* jen když se náhled opravdu změnil; lišta prohlížeče v mobilu jinak porovnání zbytečně zavírá */
  addEventListener('resize',()=>{ const i=$('cmp').querySelector('img'), r=$('stage'); if (!$('cmp').hidden && (i.clientWidth!==r.clientWidth || i.dataset.h!=r.clientHeight)) stopCompare(); });
  $('full').addEventListener('click',stopCompare);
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
  $('share').disabled=$('quote').disabled=$('compare').disabled=false;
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
const SPECIAL=['tmhnsy7','tmrpwlh'];
function openShades(open) {
  $('shades').classList.toggle('collapsed',!open);
  $('more').hidden=selection.list.length<=12;
  $('more').setAttribute('aria-expanded',String(open));
  $('more').textContent=open ? '− Méně odstínů' : '+ Všechny odstíny ('+selection.list.length+')';
}
function makeSwatches() {
  $('filter').value='';
  $('searchbar').hidden=true; /* Jakub 15. 12.: hledání kódu odstínu zákazníkovi nepomůže */
  /* Jakub 15. 12.: ORO 12 a GOLD 07 na vlastním řádku; Honza: zbytek se rozklikne pluskem */
  const special=state.tech==='encanto' ? selection.list.filter(sh=>SPECIAL.includes(sh.value)).sort((x,y)=>SPECIAL.indexOf(x.value)-SPECIAL.indexOf(y.value)) : [];
  const rest=selection.list.filter(sh=>!special.includes(sh));
  const label=text=>Object.assign(document.createElement('span'),{className:'sw-label',textContent:text});
  const swatch=sh=>{
    const b=document.createElement('button'), color=sh['data-color'];
    b.type='button'; b.className=special.includes(sh)?'sw spec':'sw'; b.style.backgroundColor=color; b.dataset.id=sh.value;
    const rgb=parseInt(color.slice(1),16);
    if ((rgb>>16)*.3 + ((rgb>>8)&255)*.59 + (rgb&255)*.11>142) b.style.setProperty('--check','#191a17');
    b.setAttribute('aria-label','Odstín '+sh['data-name']);
    b.onclick=()=>set({shade:sh.value});
    return b;
  };
  function specialLabel() { const s=label('Speciální odstíny'); s.append(helpButton('special','Speciální odstíny')); return s; }
  $('shades').replaceChildren(...(special.length ? [specialLabel(),...special.map(x=>swatch(x)),label('Další odstíny')] : []),
    ...rest.map(x=>swatch(x)));
  openShades(false);
  filter();
}
/* Jakub 15. 12.: u metalické úpravy a kovů malý otazníček s vysvětlením */
const HELP={
  uprava:'Metalická úprava přidá stěrce kovový lesk, který zvýrazní její strukturu. Hodí se na efektní stěnu.',
  kov:'Barva kovového lesku. Podle ní stěna v bočním světle „hraje“.',
  efekt:'Jak výrazný bude kovový lesk: metalický, jemný kov, nebo lesklý.',
  mramor0:'Hlavní barva stěny, na které mramor vznikne.',
  mramor1:'Barva velkých ostrovů a mraků, které se na základu objeví.',
  mramor2:'Barva žilek, které mramorový efekt protínají.',
  special:'Tyto odstíny se lesknou a mění barvu podle toho, z jakého úhlu se díváte.'
};
const openPickers=new Set();
let bubble=null, bubbleFor=null;
function closeBubble() { bubble?.remove(); bubble=null; bubbleFor?.setAttribute('aria-expanded','false'); bubbleFor=null; }
document.addEventListener('click',e=>{ if(bubble && !bubble.contains(e.target) && e.target!==bubbleFor) closeBubble(); });
addEventListener('keydown',e=>{ if(e.key==='Escape') closeBubble(); });
function helpButton(id,title) {
  const b=document.createElement('button');
  b.type='button'; b.className='help'; b.textContent='?'; b.setAttribute('aria-label','Vysvětlení: '+title); b.setAttribute('aria-expanded','false');
  const show=()=>{
    closeBubble();
    bubble=document.createElement('div'); bubble.className='help-bubble'; bubble.setAttribute('role','tooltip'); bubble.textContent=HELP[id];
    document.body.append(bubble); bubbleFor=b; b.setAttribute('aria-expanded','true');
    const r=b.getBoundingClientRect(), w=Math.min(300,innerWidth-24);
    bubble.style.width=w+'px';
    bubble.style.left=Math.max(12,Math.min(innerWidth-w-12,r.right-w))+'px';
    const h=bubble.offsetHeight, below=r.bottom+10+h<innerHeight-12 && !(id==='special' && r.top-10-h>12); /* nezakrývat odstíny, které vysvětluje */
    bubble.style.top=(below?r.bottom+10:r.top-10-h)+'px';
    bubble.style.setProperty('--ax',(r.left+r.width/2-parseFloat(bubble.style.left))+'px');
    bubble.dataset.pos=below?'below':'above';
  };
  /* Jakub 15. 12.: myší se bublina ukáže při najetí a sama zmizí po odjetí; dotykem se přepíná klikem */
  b.onpointerenter=e=>{ if (e.pointerType==='mouse') show(); };
  b.onpointerleave=e=>{ if (e.pointerType==='mouse') closeBubble(); };
  b.onclick=e=>{ e.preventDefault(); e.stopPropagation(); if (bubbleFor===b && e.detail!==0 && matchMedia('(hover:none)').matches===false) return; if (bubbleFor===b) closeBubble(); else show(); };
  return b;
}
function updateOptions() {
  $('skip').hidden=!!selection.marble;
  for (const el of [document.querySelector('.shade-title'),$('shades'),$('more')]) el.hidden=!!selection.marble || (el.id==='more' && selection.list.length<=12); /* Jakub 15. 12.: u vlastních barev mramoru je spodní odstín zbytečný */
  const focus=document.activeElement?.id;
  $('opts').replaceChildren(...selection.inputs.flatMap(({id,title,pairs})=>{
    if (pairs.every(([k])=>/^#[0-9a-f]{6}$/i.test(k))) { /* Jakub 15. 12.: u barev vždy vzorek barvy, ne jen kód */
      const box=document.createElement('div'), head=document.createElement('div'), grid=document.createElement('div');
      box.className='cp'; grid.className='cp-grid'; head.className='cp-head';
      const cur=pairs.find(([k])=>k===state.o[id])||pairs[0];
      head.append(title+': ',Object.assign(document.createElement('b'),{textContent:cur[1]}));
      for(const [key,text] of pairs) {
        const b=document.createElement('button'), rgb=parseInt(key.slice(1),16);
        b.className='cs'; b.type='button'; b.style.backgroundColor=key; b.setAttribute('aria-label',title+': '+text);
        b.setAttribute('aria-pressed',key===cur[0]); b.id=id+'-'+key.slice(1);
        if ((rgb>>16)*.3 + ((rgb>>8)&255)*.59 + (rgb&255)*.11>142) b.style.setProperty('--check','#191a17');
        b.onclick=()=>{ openPickers.delete(id); set({o:{...state.o,[id]:key}}); };
        grid.append(b);
      }
      /* Jakub 15. 12.: dvě velké palety v panelu zachytávaly rolování, proto jsou sbalené za náhledem vybrané barvy */
      const chip=document.createElement('button');
      chip.type='button'; chip.className='cp-chip'; chip.style.backgroundColor=cur[0]; chip.setAttribute('aria-label',title+': změnit barvu');
      chip.setAttribute('aria-expanded',String(openPickers.has(id)));
      grid.hidden=!openPickers.has(id);
      chip.onclick=()=>{ if (openPickers.has(id)) openPickers.delete(id); else openPickers.add(id); grid.hidden=!openPickers.has(id); chip.setAttribute('aria-expanded',String(!grid.hidden)); if (!grid.hidden) grid.scrollIntoView({block:'nearest',behavior:'smooth'}); };
      head.append(chip);
      if (HELP[id]) head.append(helpButton(id,title));
      box.append(head,grid); return [box];
    }
    const label=document.createElement('label'), el=document.createElement('select');
    label.append(title,el); if (HELP[id]) { label.classList.add('has-help'); label.append(helpButton(id,title)); }
    el.id=id;
    for(const [key,text] of pairs) el.add(new Option(text,key));
    el.value=state.o[id];
    el.onchange=()=>set({o:{...state.o,[id]:el.value}});
    return [label];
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
  $('shname').textContent=selection.shade['data-name']; /* Jakub 15. 12.: zákazník vidí kód TM, aby si ho mohl poznačit */
  $('quality').value=state.mode;
  $('mode-label').textContent=state.mode==='auto' ? 'Automaticky' : $('quality').selectedOptions[0].textContent;
}

let opened=0;
const FAIL={'too-fast':'Odesíláte příliš rychle. Počkejte prosím půl minuty a zkuste to znovu.',limit:'Z vašeho připojení přišlo příliš mnoho poptávek. Zkuste to prosím později, nebo zavolejte na +420 774 927 182.',invalid:'Zkontrolujte prosím jméno, telefon a e-mail.','síť':'Nepodařilo se spojit se serverem. Zkontrolujte připojení, nebo zavolejte na +420 774 927 182.'};
$('contact').onsubmit=async e=>{
  e.preventDefault();
  const f=e.target, st=$('formstatus'), btn=$('send');
  const v=f.elements, val=n=>v[n].value.trim();
  const bad=[[val('name').length>1,'jméno'],[/^[0-9+\s()\/.\-]{6,30}$/.test(val('phone')),'telefon (jen číslice)'],[/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val('email')),'e-mail'],[val('city').length>1,'obec'],[val('message').length>1,'poznámku']].filter(x=>!x[0]).map(x=>x[1]);
  if (bad.length) { st.className='err'; st.textContent='Doplňte nebo opravte prosím: '+bad.join(', ')+'.'; return; }
  btn.disabled=true; st.className=''; st.textContent='Odesílám…';
  try {
    const fd=new FormData(f), url=serialize();
    fd.set('tech',techniques[state.tech][0]); fd.set('shade',selection.marble?'':selection.shade['data-name']);
    fd.set('detail',[...selection.inputs.map(v=>v.title+': '+v.label),'Místnost: '+rooms[state.room],'Osvětlení: '+lights[state.light]].join(' · '));
    fd.set('sheen',state.tech==='magictouch' ? ({gold:'zlatý',pearl:'perleťový','':'kovový'})[selection.shade['data-sheen']||'']||'' : ''); fd.set('link',url.href); fd.set('opened',String(opened));
    let shot=null;
    try { shot=await view.snapshot(); } catch { /* bez snímku */ }
    const post=async photo=>{
      if (photo) fd.set('photo',photo,'mistnost.jpg'); else fd.delete('photo');
      const r=await fetch('poptavka.php',{method:'POST',body:fd}).catch(()=>null);
      return {status:r?.status ?? 'síť', j:await r?.json().catch(()=>null)};
    };
    let {status,j}=await post(shot);
    /* Jakub 16. 12.: z mobilu to neprošlo. Poptávka je důležitější než snímek, proto druhý pokus bez něj. */
    if (shot && (!j || j.error==='mail' || j.error==='too-large')) ({status,j}=await post(null));
    if (!j?.ok) throw Error(j?.error || status);
    st.className='ok'; st.textContent='Děkujeme, poptávka je odeslaná. Brzy se vám ozveme.'; f.reset();
  } catch(err) { st.className='err'; st.textContent=(FAIL[err.message]||'Odeslání se nepovedlo. Zavolejte nám prosím na +420 774 927 182.')+' (kód chyby: '+err.message+')'; }
  btn.disabled=false;
};
function share(quote) {
  const url=serialize();
  const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  $('dialog-title').textContent=quote?'Nezávazná poptávka':'Sdílet výběr';
  $('summary').textContent=[techniques[state.tech][0],...(selection.marble?[]:[selection.shade['data-name']]),...selection.inputs.map(v=>v.title+': '+v.label),'Místnost: '+rooms[state.room],'Osvětlení: '+lights[state.light]].join(' · ');
  $('url').value=url.href;
  $('contact').hidden=!quote; $('formstatus').textContent=''; $('formstatus').className=''; opened=Date.now();
  $('link-wrap').hidden=$('copy').hidden=quote && local;
  $('copied').textContent=local && !quote?'Místní odkaz funguje jen na tomto počítači.':'';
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
  $('guidance').textContent=off?'3D showroom se v tomto prohlížeči nepodařilo spustit. Zkuste stránku načíst znovu nebo ji otevřít v jiném prohlížeči.'+' Poradíme vám i po telefonu: +420 774 927 182.':'Tažením otáčíte pohled';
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
/* Jakub 15. 12.: porovnání dvou variant. Vlevo snímek první, vpravo živá místnost s novým výběrem. */
function stopCompare() {
  if ($('cmp').hidden) return;
  $('cmp').hidden=true; $('stage').classList.remove('comparing');
  URL.revokeObjectURL($('cmp').querySelector('img').src);
  $('compare').setAttribute('aria-pressed','false'); $('compare').textContent='Porovnat';
}
function set(changes) {
  if (changes.room!==undefined && changes.room!==state.room) stopCompare();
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
  const result=await fetch('./data/odstiny.json?v=20261225');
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
