export const rooms = { obyvak:'Obývák', loznice:'Ložnice', kuchyn:'Kuchyň', krb:'Krb', koupelna:'Koupelna', detsky:'Dětský pokoj', predsin:'Předsíň' };
export const lights = { '':'Den', vecer:'Večer', noc:'Noc' };
export const techniques = {
  beton:['Betonová stěrka','Stěrka s jemnou kresbou pohledového betonu pro moderní stěny.',['Vzhled betonu', 'Obývák, kuchyň, chodba', 'Do koupelny po posouzení']],
  stuk:['Benátský štuk','Hladký vápenný povrch s jemným leskem pro elegantní stěny.',['Leštěný povrch', 'Obývák, jídelna, hala', '']],
  marmorino:['Marmorino','Vápenná stěrka s mramorovým zrnem pro hladké i strukturované stěny.',['Vzhled mramoru', 'Obývák, ložnice, kuchyň', 'Do koupelny s ochranným nátěrem']],
  travertino:['Travertino','Stěrka s póry a žilkami jako přírodní kámen pro stěny s kamenným vzhledem.',['Kámen s póry', 'Obývák, krb, schodiště', 'Do koupelny s ochranným nátěrem']],
  seta:['Ottocento','Sametový povrch s lesklými a matnými místy podle světla pro luxusní dojem.',['Sametový lesk', 'Ložnice, jídelna', '']],
  encanto:['Encanto','Dekorativní barva s kovovými odlesky pro stěny, které hrají ve světle.',['Kovové odlesky', 'Obývák, ložnice', '']],
  magictouch:['Magictouch','Sametová stěrka s jemným třpytem pro měkký a živý vzhled stěny.',['Kov nebo perleť', 'Výrazná stěna, kuchyň', 'Do koupelny s ochranným nátěrem']]
};
const metal = [
  ['#c8963a','Zlatá'],['#d8c39a','Šampaňská'],['#c4c6c9','Stříbrná'],['#ece6da','Perleťová'],
  ['#b8704c','Měděná'],['#94764e','Bronzová'],['#6e4a32','Antická hnědá'],['#6f9484','Měděnka'],
  ['#6c7075','Grafitová'],['#3d3a38','Černá']
];
/* Jakub 15. 12.: výchozí odstíny technik (Encanto ORO 12, růžové Ottocento, šedý beton, štuk v lesku) */
const defaults = { encanto:'tmhnsy7', seta:'tmjtyms', beton:'tm25rah', stuk:'tm6val9' };
export function catalog(data) {
  /* Shabby: druhý odstín musí být vidět, proto výchozí volíme výrazně světlejší (u světlých tmavší) z téže karty. */
  const rgb = c => [1,3,5].map(i => parseInt(c.slice(i,i+2),16));
  function contrast(shade) {
    const c = rgb(shade['data-color']), light = c[0]*.3+c[1]*.59+c[2]*.11 < 165;
    const goal = c.map(v => light ? v+(255-v)*.55 : v*.6);
    const dist = s => rgb(s['data-color']).reduce((n,v,i) => n+(v-goal[i])**2, 0);
    return data.sw.marmorino.reduce((a,b) => dist(b) < dist(a) ? b : a).value;
  }
  function options(tech, previous, shade) {
    const values = {}, inputs = [];
    function add(id, title, list) {
      const pairs = list || data.ex[id].map(s => [s.value,s['data-name'].replace(/^(efekt|povrch) /i,'')]);
      const choice = pairs.find(([v]) => v === previous[id]) || pairs[0];
      values[id] = choice[0];
      inputs.push({id,title,pairs,label:choice[1]});
    }
    if (tech === 'stuk') add('stukpovrch','Povrch',[...data.ex.stukpovrch].sort((x,y)=>(y.value==='2')-(x.value==='2')).map(x=>[x.value,{0:'Matný',2:'Lesklý s voskem'}[x.value]||x['data-name']])); /* Honza: jen dvě provedení, mat a lesk; kresba Venezia */
    if (tech === 'seta') add('setaefekt','Efekt');
    if (tech === 'travertino') add('provedeni','Provedení', [
      ['2','Hrubší'],['4','Jemnější'],['3','Hladké'],['1','Kartáčované svisle'],['0','Kartáčované vodorovně']
    ]);
    if (tech === 'marmorino') {
      add('provedenim','Provedení',[...data.ex.provedenim].sort((x,y)=>(y.value==='7')-(x.value==='7')).map(x=>[x.value,x['data-name']]));
      if (values.provedenim === '7') { /* Honza 15. 12.: mramorový efekt, barvy základu, ostrovů a žilek volí zákazník */
        const pal = def => [...data.sw.marmorino].sort((a,b)=>(b['data-color']===def)-(a['data-color']===def)).map(x=>[x['data-color'],x['data-name']]);
        add('mramor0','Barva základu',pal('#5f6161'));
        add('mramor1','Barva ostrovů',pal('#f4f3ee'));
        add('mramor2','Barva žilek',metal);
      }
      if (values.provedenim === '6') {
        if (!previous.druhy || previous.druhy === shade.value) previous = {...previous, druhy: contrast(shade)};
        add('druhy','Druhý odstín', data.sw.marmorino.map(s=>[s.value,s['data-name']]));
      }
    }
    if (tech === 'travertino' || (tech === 'marmorino' && values.provedenim !== '7')) {
      add('uprava','Povrchová úprava',[['0','Bez úpravy'],['1','Metalická']]);
      if (values.uprava === '1') {
        add('kov','Barva kovu',metal);
        add('efekt','Efekt',[['metal','Metalický'],['jemny','Jemný kov'],['lesk','Lesklý']]);
      }
    }
    return {values,inputs};
  }
  function normalize(s) {
    if (!Object.hasOwn(rooms,s.room)) s.room = 'obyvak';
    if (!Object.hasOwn(techniques,s.tech)) s.tech = 'beton';
    if (!Object.hasOwn(lights,s.light)) s.light = '';
    if (!['auto','lite','fine'].includes(s.mode)) s.mode='auto';
    const list = data.sw[s.tech];
    const shade = list.find(sh=>sh.value === s.shade) || list.find(sh=>sh.value === defaults[s.tech]) || list[0];
    s.shade=shade.value;
    const {inputs,values} = options(s.tech,s.o||{},shade);
    s.o=values;
    const second = list.find(sh=>sh.value === values.druhy);
    return {inputs,list,shade,color:shade['data-color'],color2:second?.['data-color'],sheen:shade['data-sheen'],marble:s.tech==='marmorino' && values.provedenim==='7' ? [values.mramor0,values.mramor1,values.mramor2] : null};
  }
  return normalize;
}
