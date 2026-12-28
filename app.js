'use strict';
const $=s=>document.querySelector(s), view=$('#view');
function h(tag,props,...kids){
  const e=document.createElement(tag);
  for(const[k,v]of Object.entries(props||{})){
    if(v==null||v===false)continue;
    if(k.startsWith('on'))e.addEventListener(k.slice(2),v);
    else if(k in e&&k!=='list'&&k!=='form'&&!k.includes('-'))e[k]=v; else e.setAttribute(k,v===true?'':v);
  }
  e.append(...kids.flat(9).filter(x=>x!=null&&x!==false));return e;
}
const ls={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}};
let tT;function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tT);tT=setTimeout(()=>t.classList.remove('on'),4500)}
const now=()=>Date.now()/1000;
const longDay=d=>new Date(d+'T12:00:00').toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const spotOf=id=>L.SPOTS.find(s=>s.id===id);

/* ---------- archivio sul telefono ---------- */
let dbp;
const db=()=>dbp||(dbp=new Promise((ok,no)=>{const r=indexedDB.open('deepfishing',1);r.onupgradeneeded=()=>r.result.createObjectStore('trips',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>{dbp=null;no(r.error)}}));
const tx=async(mode,fn)=>{const d=await db();return new Promise((ok,no)=>{const t=d.transaction('trips',mode),q=fn(t.objectStore('trips'));t.oncomplete=()=>ok(q&&q.result);t.onerror=t.onabort=()=>no(t.error)})};
const trips={all:async()=>(await tx('readonly',s=>s.getAll())).sort((a,b)=>(b.date+(b.start||'')).localeCompare(a.date+(a.start||''))),get:id=>tx('readonly',s=>s.get(id)),
  put:async o=>{await tx('readwrite',s=>s.put(o));navigator.storage?.persist?.().catch(()=>{})},del:id=>tx('readwrite',s=>s.delete(id))};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);

/* ---------- previsioni ---------- */
const WX='temperature_2m,precipitation,cloud_cover,pressure_msl,wind_speed_10m,wind_gusts_10m,wind_direction_10m,weather_code';
const SEA='wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_period,swell_wave_direction,ocean_current_velocity,ocean_current_direction,sea_surface_temperature,sea_level_height_msl';
async function getJSON(u){const c=new AbortController(),t=setTimeout(()=>c.abort(),15000);try{const r=await fetch(u,{signal:c.signal});if(!r.ok)throw Error('HTTP '+r.status);return await r.json()}finally{clearTimeout(t)}}
async function forecast(spot,force){
  const key='fc:'+spot.id,old=ls.get(key);
  if(old&&!force&&now()-old.at<3600)return{...old,data:L.merge(old.wx,old.sea)};
  const q=`latitude=${spot.lat}&longitude=${spot.lon}&timezone=Europe%2FRome&timeformat=unixtime&past_days=2&forecast_days=7`;
  try{
    const[wx,sea]=await Promise.all([getJSON(`https://api.open-meteo.com/v1/forecast?${q}&wind_speed_unit=kn&hourly=${WX}&daily=sunrise,sunset`),getJSON(`https://marine-api.open-meteo.com/v1/marine?${q}&hourly=${SEA}`)]);
    const o={at:now(),wx,sea};const data=L.merge(wx,sea);ls.set(key,o);return{...o,data};
  }catch(e){if(old)return{...old,stale:true,data:L.merge(old.wx,old.sea)};throw e}
}

/* ---------- MARE ---------- */
const st={spot:ls.get('spot','sestri'),mode:ls.get('mode','sub'),day:null,hour:null};
if(!spotOf(st.spot))st.spot='sestri';
const NAMES=['Buone condizioni','Con cautela','Sconsigliato'],CLS=['ok','mid','no'];
let ticket=0;
async function pageMare(force){
  const me=++ticket,spot=spotOf(st.spot);
  const head=()=>[h('h1',{},'Mare a '+spot.n),
    h('div',{className:'scroll',role:'group','aria-label':'Zona'},L.SPOTS.map(s=>h('button',{'aria-pressed':String(s.id===st.spot),onclick:()=>{st.spot=s.id;ls.set('spot',s.id);pageMare()}},s.n))),
    h('div',{className:'seg',role:'group','aria-label':'Tipo di pesca'},[['sub','Subacquea'],['canna','Canna']].map(([k,n])=>h('button',{'aria-pressed':String(st.mode===k),onclick:()=>{st.mode=k;ls.set('mode',k);pageMare()}},n))),
    spot.ban&&h('div',{className:'ban'},h('h3',{},'Zona con divieti'),h('p',{style:'margin:0'},spot.ban))];
  const keep=view.dataset.page==='mare'&&view.querySelector('.scroll')?.scrollLeft||0;
  const show=(...x)=>{view.dataset.page='mare';view.replaceChildren(...[...head(),...x].flat().filter(Boolean));const s=view.querySelector('.scroll');s.scrollLeft=keep;s.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'})};
  if(!ls.get('fc:'+spot.id)||force)show(h('p',{className:'dim'},'Carico le previsioni…'));
  let f;try{f=await forecast(spot,force)}catch{if(me!==ticket||cur()!=='mare')return;return show(h('p',{},'Non riesco a scaricare le previsioni e non ne ho di salvate per questa zona. Controlla la connessione.'),h('button',{onclick:()=>pageMare(true)},'Riprova'))}
  if(me!==ticket||cur()!=='mare')return;
  const{rows,sun}=f.data,today=L.day(now()),days=[...new Set(rows.map(r=>r.day))].filter(d=>d>=today);
  if(!days.length)return show(h('p',{},'Le previsioni salvate sono troppo vecchie. Serve la connessione per aggiornarle.'),h('button',{onclick:()=>pageMare(true)},'Riprova'));
  if(!days.includes(st.day)){st.day=days[0];st.hour=null}
  if(st.hour==null)st.hour=st.day===today?L.hour(now()):9;
  const dr=rows.filter(r=>r.day===st.day),dyn=h('div'),b=L.best(rows,st.day,st.mode,sun,now());
  const at=()=>dr.find(r=>r.h===st.hour)||dr[0];
  const charts=[chart('Altezza onda, metri',dr,'wave_height',1,sun,L.num),chart('Raffiche di vento, nodi',dr,'wind_gusts_10m',10,sun,v=>L.num(v,0)),chart('Pressione, hPa',dr,'pressure_msl',null,sun,v=>L.num(v,0))];
  const out=h('output',{style:'font:700 20px var(--num)'});
  const range=h('input',{type:'range',min:0,max:23,step:1,value:st.hour,'aria-label':'Ora del giorno',oninput:e=>{st.hour=+e.target.value;upd()}});
  function upd(){
    const r=at(),j=L.judge(r,st.mode,rows,sun),s=sun[st.day],m=L.moon(r.t);
    range.value=st.hour;const lab='Ore '+String(st.hour).padStart(2,'0')+':00';out.textContent=lab;range.setAttribute('aria-valuetext',lab);charts.forEach(c=>c.mark(st.hour));
    const lv=dr.map(x=>x.sea_level_height_msl).filter(x=>x!=null),lo=Math.min(...lv),hi=Math.max(...lv);
    const nx=dr.find(x=>x.h===st.hour+1),trend=nx&&nx.sea_level_height_msl!=null&&r.sea_level_height_msl!=null?(nx.sea_level_height_msl>r.sea_level_height_msl?'in salita':'in discesa'):'';
    const pr=rows.find(x=>x.t===r.t-10800),dp=pr?r.pressure_msl-pr.pressure_msl:null;
    const T=(a,b,c)=>h('div',{},h('dt',{},a),h('dd',{},b,c&&h('small',{},c)));
    dyn.replaceChildren(
      h('section',{className:'verdict'},h('strong',{className:'v '+(CLS[j.lv]||'dim')},NAMES[j.lv]||'Dati insufficienti'),h('ul',{className:'plain'},j.why.map(x=>h('li',{},x)))),
      h('dl',{className:'tiles'},
        T('Onda',L.num(r.wave_height)+' m',`da ${L.dir(r.wave_direction)}, periodo ${L.num(r.wave_period,0)} s`),
        T('Mare lungo',L.num(r.swell_wave_height)+' m',`da ${L.dir(r.swell_wave_direction)}, periodo ${L.num(r.swell_wave_period,0)} s`),
        T('Vento',L.num(r.wind_speed_10m,0)+' nodi',`da ${L.dir(r.wind_direction_10m)}, raffiche ${L.num(r.wind_gusts_10m,0)}`),
        T('Corrente',L.num(r.ocean_current_velocity==null?null:r.ocean_current_velocity/1.852)+' nodi',`verso ${L.dir(r.ocean_current_direction)}, al largo`),
        T('Acqua',L.num(r.sea_surface_temperature)+' °C','in superficie'),
        T('Aria',L.num(r.temperature_2m,0)+' °C',`nuvole ${L.num(r.cloud_cover,0)}%, pioggia ${L.num(r.precipitation)} mm`),
        T('Livello del mare',r.sea_level_height_msl==null||!lv.length?'–':'+'+L.num((r.sea_level_height_msl-lo)*100,0)+' cm',lv.length?`sul minimo del giorno, ${trend||'–'}; escursione ${L.num((hi-lo)*100,0)} cm`:null),
        T('Pressione',L.num(r.pressure_msl,0)+' hPa',dp==null?null:`${dp>0?'+':''}${L.num(dp)} in 3 ore`),
        T('Sole',s?`${L.hm(s.rise)} – ${L.hm(s.set)}`:'–','alba e tramonto'),
        T('Luna',m.light+'%',m.name)));
  }
  show(
    f.stale&&h('p',{className:'warn'},'Sei senza connessione o il servizio non risponde. Queste sono previsioni salvate.'),
    h('div',{className:'scroll',role:'group','aria-label':'Giorno'},days.map(d=>{const x=new Date(d+'T12:00:00');return h('button',{className:'day','aria-pressed':String(d===st.day),onclick:()=>{st.day=d;st.hour=null;pageMare()}},d===today?'Oggi':x.toLocaleDateString('it-IT',{weekday:'short'}),h('b',{},x.getDate()))})),
    h('p',{},b?h('span',{},'Finestra migliore: ',h('b',{},`${L.hm(b.a)} – ${L.hm(b.z)}`)):'Nessuna finestra del tutto favorevole nelle ore che restano.'),
    h('div',{className:'hour'},out,range),dyn,
    h('h2',{},'Come cambia nella giornata'),h('p',{className:'dim small'},'Tocca un grafico per spostare l’ora. Le fasce scure sono la notte.'),
    charts.map(c=>c.el),
    h('details',{},h('summary',{},'Vedi i dati in tabella'),h('table',{},h('thead',{},h('tr',{},['Ora','Onda m','Periodo s','Raffiche nodi','Pressione'].map(x=>h('th',{scope:'col'},x)))),h('tbody',{},dr.map(r=>h('tr',{},[L.hm(r.t),L.num(r.wave_height),L.num(r.wave_period,0),L.num(r.wind_gusts_10m,0),L.num(r.pressure_msl,0)].map(x=>h('td',{},x))))))),
    h('p',{className:'small dim'},'Il giudizio usa soglie indicative e non sostituisce il bollettino ufficiale né quello che vedi dal posto. I modelli hanno celle di alcuni chilometri: sotto costa, nel golfo e tra gli scogli il mare può essere diverso.'),
    h('p',{className:'small dim'},`Aggiornato il ${L.day(f.at).split('-').reverse().join('/')} alle ${L.hm(f.at)}. Dati `,h('a',{href:'https://open-meteo.com/',rel:'noopener',target:'_blank'},'Open-Meteo'),' (CC BY 4.0), con modelli di Météo-France, ECMWF, DWD e NOAA; contiene informazioni E.U. Copernicus Marine Service.'),
    h('button',{onclick:()=>pageMare(true)},'Aggiorna le previsioni'));
  function set(hh){st.hour=hh;upd()} charts.forEach(c=>c.on=set);upd();
}
function chart(title,dr,key,minMax,sun,fmt){
  const W=600,H=150,l=44,r=12,t=14,b=24,NS='http://www.w3.org/2000/svg';
  const S=(n,a,x)=>{const e=document.createElementNS(NS,n);for(const k in a)e.setAttribute(k,a[k]);if(x!=null)e.textContent=x;return e};
  const v=dr.map(x=>x[key]),ok=v.filter(x=>x!=null),el=h('figure',{className:'chart'},h('figcaption',{},title));
  const api={el,mark(){},on(){}};
  if(!ok.length){el.append(h('p',{className:'dim'},'Dati non disponibili.'));return api}
  let lo=0,hi=Math.max(minMax||0,Math.max(...ok)*1.1);if(minMax==null){lo=Math.floor(Math.min(...ok)-2);hi=Math.ceil(Math.max(...ok)+2)}
  const x=i=>l+i/23*(W-l-r),y=k=>t+(1-(k-lo)/(hi-lo))*(H-t-b);
  const s=S('svg',{viewBox:`0 0 ${W} ${H}`,role:'img','aria-label':`${title}: minimo ${fmt(Math.min(...ok))}, massimo ${fmt(Math.max(...ok))}`});
  const sn=sun[dr[0].day];
  if(sn){const f=u=>x((u-dr[0].t)/3600);s.append(S('rect',{x:l,y:t,width:Math.max(0,f(sn.rise)-l),height:H-t-b,fill:'var(--night)'}),S('rect',{x:f(sn.set),y:t,width:Math.max(0,W-r-f(sn.set)),height:H-t-b,fill:'var(--night)'}))}
  for(const k of[lo,(lo+hi)/2,hi])s.append(S('line',{x1:l,x2:W-r,y1:y(k),y2:y(k),stroke:'var(--line)'}),S('text',{x:l-6,y:y(k)+4,'text-anchor':'end','font-size':15},fmt(k)));
  for(const k of[0,6,12,18,23])s.append(S('text',{x:x(k),y:H-5,'text-anchor':'middle'},k));
  let d='',pen=false;dr.forEach(q=>{const k=q[key];if(k==null){pen=false;return}d+=(pen?'L':'M')+x(q.h).toFixed(1)+' '+y(k).toFixed(1);pen=true});
  s.append(S('path',{d,fill:'none',stroke:'var(--sea)','stroke-width':3,'stroke-linejoin':'round'}));
  const ln=S('line',{y1:t,y2:H-b,stroke:'var(--mag)','stroke-width':2}),dot=S('circle',{r:6,fill:'var(--mag)',stroke:'var(--bg)','stroke-width':2}),tx=S('text',{y:t+12,style:'fill:var(--ink);font-weight:700;font-size:17px'});
  s.append(ln,dot,tx);
  const pick=e=>{const q=s.getBoundingClientRect(),i=Math.round(((e.clientX-q.left)/q.width*W-l)/(W-l-r)*23);api.on(Math.max(0,Math.min(23,i)))};
  s.addEventListener('pointerdown',pick);s.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||e.buttons)pick(e)});
  api.mark=hh=>{const q=dr.find(z=>z.h===hh),k=q&&q[key],X=x(hh);ln.setAttribute('x1',X);ln.setAttribute('x2',X);dot.style.display=k==null?'none':'';if(k!=null){dot.setAttribute('cx',X);dot.setAttribute('cy',y(k))}tx.textContent=k==null?'':fmt(k);const left=hh>19;tx.setAttribute('x',X+(left?-10:10));tx.setAttribute('text-anchor',left?'end':'start')};
  el.append(s);return api;
}

/* ---------- USCITE ---------- */
const mins=o=>{if(!o.start||!o.end)return null;const f=x=>+x.slice(0,2)*60+ +x.slice(3,5);let d=f(o.end)-f(o.start);return d<0?d+1440:d};
const dur=m=>m==null?null:`${Math.floor(m/60)} h ${m%60} min`;
const count=o=>(o.catches||[]).reduce((a,x)=>a+(+x.n||0),0);
async function pageUscite(){
  const a=await trips.all();if(cur()!=='uscite')return;
  const m=a.reduce((s,o)=>s+(mins(o)||0),0),T=(x,y)=>h('div',{},h('dt',{},x),h('dd',{},y));
  const file=h('input',{type:'file',accept:'.uddf,.xml',hidden:true,onchange:e=>importUDDF(e.target)});
  view.replaceChildren(h('h1',{},'Le tue uscite'),
    h('div',{className:'row',style:'margin:14px 0'},h('button',{className:'primary',onclick:()=>location.hash='nuova'},'Registra un’uscita'),h('button',{onclick:()=>file.click()},'Importa da orologio')),file,
    a.length?h('dl',{className:'tiles',style:'margin-bottom:16px'},T('Uscite',a.length),T('Ore di pesca',L.num(m/60)),T('Catture',a.reduce((s,o)=>s+count(o),0)),T('Uscite con catture',a.filter(count).length)):
      h('p',{},'Qui troverai ogni uscita con catture, foto e mare di quel giorno. Più ne registri, più è facile capire quando e dove ti va bene.'),
    ...a.map(o=>h('button',{className:'card',onclick:()=>location.hash='uscita/'+o.id},h('b',{className:'t'},longDay(o.date)),h('div',{},[o.type==='sub'?'Subacquea':'Canna',spotOf(o.spot)?.n||o.place||'Zona da indicare',dur(mins(o))].filter(Boolean).join(', ')),h('div',{className:'dim'},(o.catches||[]).filter(c=>+c.n).map(c=>`${c.n} ${c.sp}`).join(', ')||'Nessuna cattura'))),
    h('details',{},h('summary',{},'Come importo dal Cressi Nepto?'),h('p',{},'Il Nepto passa i dati alla base Cressi Interface BT, venduta a parte. Un’app che legge la base e salva in formato UDDF, come Dive Exporter, può creare il file da importare qui.'),h('p',{className:'dim'},'Funzione sperimentale: non è ancora stata provata con un Nepto vero. Prima di comprare la base, cerca “Nepto” nell’elenco dei dispositivi di Dive Exporter.')));
}
async function importUDDF(inp){
  const f=inp.files[0];inp.value='';if(!f)return;
  try{
    const d=L.parseUDDF(await f.text());if(!d.length)throw Error('Il file non contiene immersioni con una data.');
    const have=new Set((await trips.all()).map(o=>o.src).filter(Boolean));let n=0,skip=0;
    for(const x of d){const src=`${x.date}T${x.time||''}/${x.secs}/${x.max}`;if(have.has(src)){skip++;continue}have.add(src);
      let end='';if(x.time&&x.secs!=null){const e=+x.time.slice(0,2)*60+ +x.time.slice(3)+Math.round(x.secs/60);end=String(Math.floor(e/60)%24).padStart(2,'0')+':'+String(e%60).padStart(2,'0')}
      await trips.put({id:uid(),src,date:x.date,start:x.time||'',end,type:'sub',spot:'',catches:[],photos:[],notes:'',dips:x.dips,watch:{max:x.max,temp:x.temp}});n++}
    toast(`Sessioni importate: ${n}${skip?`. Già presenti: ${skip}`:''}.`);pageUscite();
  }catch(e){toast(e.message||'Non riesco a leggere il file.')}
}
async function shrink(file){
  const u=URL.createObjectURL(file);
  try{const i=new Image();i.src=u;await i.decode();const k=Math.min(1,1280/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(i.naturalWidth*k);c.height=Math.round(i.naturalHeight*k);c.getContext('2d').drawImage(i,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.8)}finally{URL.revokeObjectURL(u)}
}
const opt=(v,t,sel)=>h('option',{value:v,selected:v===sel},t);
async function pageForm(id){
  const old=id?await trips.get(id):null;if(id&&!old){location.hash='uscite';return}
  if(cur()!==(id?'modifica':'nuova'))return;
  const o=old||{id:uid(),date:L.day(now()),start:'',end:'',type:st.mode,spot:st.spot,catches:[],photos:[],notes:''};
  const photos=[...(o.photos||[])],F={};let dirty=false,busy=0;
  const I=(k,label,el)=>{F[k]=el;return h('label',{},label,el)};
  const list=h('div'),ph=h('div',{className:'photos'});
  const addCatch=(c={sp:'Spigola',n:1,kg:'',cm:''})=>{const row=h('fieldset',{className:'catch'},h('legend',{},'Cattura'),
      h('label',{},'Specie',h('select',{name:'sp'},Object.keys(L.SPECIES).map(s=>opt(s,s,c.sp)))),
      h('div',{className:'two'},h('label',{},'Quanti',h('input',{name:'n',type:'number',inputMode:'numeric',min:1,step:1,value:c.n})),h('label',{},'Peso totale, kg',h('input',{name:'kg',type:'number',inputMode:'decimal',min:0,step:'any',value:c.kg}))),
      h('label',{},'Lunghezza del più piccolo, cm',h('input',{name:'cm',type:'number',inputMode:'decimal',min:0,step:'any',value:c.cm})),
      h('button',{type:'button',className:'danger',onclick:()=>{row.remove();dirty=true}},'Togli questa cattura'));list.append(row)};
  const drawPh=()=>ph.replaceChildren(...photos.map((p,i)=>h('div',{},h('img',{src:p,alt:'Foto '+(i+1)}),h('button',{type:'button',onclick:()=>{photos.splice(i,1);dirty=true;drawPh()}},'Togli'))));
  (o.catches||[]).forEach(addCatch);drawPh();
  const form=h('form',{oninput:()=>dirty=true,onsubmit:async e=>{e.preventDefault();if(busy)return toast('Aspetta: sto preparando le foto.');
      const n={...o,photos};for(const k in F)n[k]=F[k].value.trim();
      n.catches=[...list.querySelectorAll('.catch')].map(r=>Object.fromEntries([...r.querySelectorAll('[name]')].map(x=>[x.name,x.value]))).filter(c=>+c.n>0);
      if(!n.sea||n.date!==o.date||n.spot!==o.spot||n.start!==o.start){n.sea=null;const fc=n.spot&&ls.get('fc:'+n.spot);if(fc&&n.start){const r=L.merge(fc.wx,fc.sea).rows.find(r=>r.day===n.date&&r.h===+n.start.slice(0,2));if(r&&r.t<=now()&&r.wave_height!=null)n.sea={wave:r.wave_height,period:r.wave_period,gust:r.wind_gusts_10m,wdir:r.wind_direction_10m,temp:r.sea_surface_temperature,press:r.pressure_msl}}}
      try{await trips.put(n);dirty=false;leave=null;location.hash='uscita/'+n.id;toast('Uscita salvata.')}catch{toast('Non riesco a salvare: lo spazio potrebbe essere finito. Togli qualche foto e riprova.')}}},
    I('date','Giorno',h('input',{type:'date',required:true,max:L.day(now()),value:o.date})),
    h('div',{className:'two'},I('start','Inizio',h('input',{type:'time',value:o.start||''})),I('end','Fine',h('input',{type:'time',value:o.end||''}))),
    I('type','Tipo di pesca',h('select',{},opt('sub','Subacquea',o.type),opt('canna','Canna',o.type))),
    I('spot','Zona',h('select',{},opt('','Altra zona',o.spot),L.SPOTS.map(s=>opt(s.id,s.n,o.spot)))),
    I('place','Punto preciso (facoltativo)',h('input',{value:o.place||'',maxLength:80,autocomplete:'off'})),
    I('vis','Visibilità in acqua, metri',h('input',{type:'number',inputMode:'decimal',min:0,step:'any',value:o.vis||''})),
    I('gear','Attrezzatura ed esca',h('input',{value:o.gear||'',maxLength:120})),
    h('h2',{},'Catture'),list,h('button',{type:'button',onclick:()=>{addCatch();dirty=true}},'Aggiungi una cattura'),
    h('h2',{},'Foto'),ph,h('label',{},'Aggiungi foto',h('input',{type:'file',accept:'image/*',multiple:true,onchange:async e=>{const fs=[...e.target.files];e.target.value='';busy++;for(const f of fs){try{photos.push(await shrink(f));dirty=true}catch{toast('Una foto non si può leggere.')}}busy--;drawPh()}})),
    I('notes','Commenti',h('textarea',{value:o.notes||''})),
    h('div',{className:'row'},h('button',{className:'primary'},'Salva l’uscita'),h('button',{type:'button',onclick:()=>location.hash=id?'uscita/'+id:'uscite'},'Annulla')));
  leave=()=>!dirty||confirm('Vuoi uscire senza salvare le modifiche?');
  view.replaceChildren(h('h1',{},id?'Modifica l’uscita':'Nuova uscita'),form);
}
async function pageUscita(id){
  const o=await trips.get(id);if(cur()!=='uscita')return;if(!o){location.hash='uscite';return}
  const w=L.checks(o),a=L.analyse(o.dips),T=(x,y,z)=>h('div',{},h('dt',{},x),h('dd',{},y,z&&h('small',{},z)));
  view.replaceChildren(...[h('p',{},h('a',{href:'#uscite'},'Tutte le uscite')),h('h1',{},longDay(o.date)),
    h('p',{},[o.type==='sub'?'Subacquea':'Canna',spotOf(o.spot)?.n,o.place,o.start&&`${o.start}${o.end?' – '+o.end:''}`,dur(mins(o))].filter(Boolean).join(', ')),
    w.length&&h('div',{className:'ban'},h('h3',{},'Da controllare'),h('ul',{className:'plain'},w.map(x=>h('li',{},x)))),
    h('h2',{},'Catture'),o.catches?.length?h('ul',{className:'plain'},o.catches.map(c=>h('li',{},`${c.n} ${c.sp}${+c.kg?`, ${L.num(+c.kg,2)} kg`:''}${+c.cm?`, ${L.num(+c.cm,0)} cm`:''}`))):h('p',{className:'dim'},'Nessuna cattura.'),
    o.photos?.length&&h('div',{className:'photos'},o.photos.map((p,i)=>h('a',{href:'#uscita/'+o.id+'/'+i,onclick:e=>{e.preventDefault();const im=e.currentTarget.parentNode.nextSibling;im.replaceChildren(h('img',{src:p,alt:'Foto '+(i+1)+' ingrandita',style:'width:100%;border-radius:8px'}))}},h('img',{src:p,alt:'Foto '+(i+1)})))),o.photos?.length&&h('div'),
    o.sea&&h('section',{},h('h2',{},'Il mare all’inizio'),h('dl',{className:'tiles'},T('Onda',L.num(o.sea.wave)+' m',`periodo ${L.num(o.sea.period,0)} s`),T('Raffiche',L.num(o.sea.gust,0)+' nodi','da '+L.dir(o.sea.wdir)),T('Acqua',L.num(o.sea.temp)+' °C'),T('Pressione',L.num(o.sea.press,0)+' hPa'))),
    a&&h('section',{},h('h2',{},'Tuffi dall’orologio'),h('dl',{className:'tiles'},T('Tuffi',a.n,'oltre 1 metro'),T('Più profondo',L.num(a.max)+' m'),T('Più lungo',L.mmss(a.long)),T('Durata media',L.mmss(a.avg))),
      a.withRest>0&&h('p',{className:a.short?'warn':'',style:'margin-top:10px'},a.short?`Recuperi durati meno del doppio del tuffo: ${a.short} su ${a.withRest}. Allunga le pause in superficie.`:'Tutti i recuperi sono durati almeno il doppio del tuffo.'),
      h('details',{},h('summary',{},'Vedi ogni tuffo'),h('table',{},h('thead',{},h('tr',{},['Tuffo','Profondità','Durata','Recupero'].map(x=>h('th',{scope:'col'},x)))),h('tbody',{},o.dips.map((d,i)=>h('tr',{},[i+1,L.num(d.max)+' m',L.mmss(d.dur),d.rest==null?'–':L.mmss(d.rest)].map(x=>h('td',{},x)))))))),
    (o.vis||o.gear||o.notes)&&h('section',{},h('h2',{},'Note'),o.vis&&h('p',{},`Visibilità: ${L.num(+o.vis,0)} m`),o.gear&&h('p',{},'Attrezzatura: '+o.gear),o.notes&&h('p',{style:'white-space:pre-wrap;overflow-wrap:anywhere'},o.notes)),
    h('div',{className:'row',style:'margin-top:24px'},h('button',{onclick:()=>location.hash='modifica/'+o.id},'Modifica'),h('button',{className:'danger',onclick:async()=>{if(confirm('Eliminare questa uscita e le sue foto? Non si può annullare.')){await trips.del(o.id);location.hash='uscite'}}},'Elimina'))].filter(Boolean));
}

/* ---------- APNEA ---------- */
function pageApnea(){
  const res=h('p',{style:'font:700 22px var(--num)'}),ul=(...x)=>h('ul',{className:'plain'},x.map(y=>h('li',{},y)));
  const calc=v=>res.textContent=`Tuffo di ${L.mmss(v)}, recupero di almeno ${L.mmss(v*2)}`;calc(60);
  view.replaceChildren(h('h1',{},'Migliorare l’apnea'),h('p',{},'Consigli di base scritti da non esperti. Non sostituiscono un corso con istruttore né il parere medico.'),
    h('div',{className:'ban'},h('h3',{},'Prima di tutto'),ul('Mai da soli: uno scende, l’altro resta in superficie e guarda, anche dopo l’emersione.','Mai iperventilare: non aggiunge ossigeno utile e nasconde il segnale che ti dice di respirare.','Recupera almeno il doppio del tempo del tuffo, di più se scendi profondo.','Niente prove di apnea in acqua da soli, nemmeno in piscina o in vasca.','Fermati con freddo, stanchezza, mal d’orecchi, vertigini o formicolii.')),
    h('h2',{},'Quanto recuperare'),h('label',{},'Durata del tuffo',h('input',{type:'range',min:15,max:180,step:5,value:60,oninput:e=>calc(+e.target.value)})),res,h('p',{className:'dim small'},'È il minimo, non un obiettivo. Se senti ancora affanno, aspetta.'),
    h('h2',{},'Una settimana tipo'),ul('Due o tre volte: 30–40 minuti di cardio leggero, a un ritmo in cui riesci a parlare. Nuoto, bici, camminata o corsa.','Una volta: nuoto tranquillo con le pinne, curando la pinneggiata ampia e lenta.','Due volte: 15 minuti di mobilità per torace, spalle, anche e caviglie.','Quasi ogni giorno: 5–10 minuti di respirazione calma con la pancia, seduto o sdraiato, senza trattenere il fiato a lungo.','Almeno un giorno di riposo completo.'),
    h('h2',{},'In acqua conta più la tecnica'),ul('Rilassati prima di scendere: un corpo teso consuma di più.','Cura la capovolta: se riesce bene, i primi metri costano poco.','Compensa presto e spesso, senza forzare. Se l’orecchio non passa, risali.','Regola la zavorra per galleggiare in superficie dopo aver espirato.','Inizia con tuffi brevi e poco profondi per scaldarti.','Risali con margine, non quando senti il limite.'),
    h('h2',{},'Prima dell’uscita'),ul('Dormi bene, bevi acqua e fai un pasto leggero.','Niente alcol. Con raffreddore o sinusite non scendere.','Se prendi farmaci, hai problemi di salute o riprendi dopo tempo, chiedi al medico.'),
    h('h2',{},'Il passo che vale di più'),h('p',{},'Un corso base di apnea insegna a soccorrere un compagno in sincope. Fatelo insieme.'),
    h('p',{className:'small dim'},'Per approfondire: ',h('a',{href:'https://dan.org/alert-diver/article/freediving-safety-awareness/',target:'_blank',rel:'noopener'},'sicurezza in apnea secondo DAN'),' (in inglese).'));
}

/* ---------- REGOLE ---------- */
function pageRegole(){
  const ul=(...x)=>h('ul',{className:'plain'},x.map(y=>h('li',{},y))),A=(u,t)=>h('a',{href:u,target:'_blank',rel:'noopener'},t);
  view.replaceChildren(h('h1',{},'Regole della zona'),h('p',{},'Un promemoria raccolto a dicembre 2026. Le regole cambiano: prima di uscire controlla le fonti e le ordinanze della Capitaneria.'),
    h('div',{className:'ban'},h('h3',{},'Cinque Terre'),ul('Pesca subacquea vietata in tutta l’Area Marina Protetta.','Con la canna serve l’autorizzazione. Chi non è residente può pescare solo da terra e solo in zona C.','Limite 2026 con autorizzazione: 2 kg a persona o 3 kg per barca.','Per “residenti” si intende Riomaggiore, Vernazza, Monterosso e Levanto.'),h('p',{style:'margin-top:8px'},A('https://www.parconazionale5terre.it/pagina.php?id=334','Domande frequenti del Parco'))),
    h('div',{className:'ban'},h('h3',{},'Porto Venere, Palmaria, Tino e Tinetto'),ul('Nell’Area di Tutela Marina la pesca subacquea è vietata. Le deroghe sono solo per residenti nel Comune di Porto Venere, con autorizzazione e in un tratto preciso.','Con la canna: da terra solo sulla Palmaria, massimo due attrezzi e 2 kg a persona, con autorizzazione.','Vietati cernie, corvine, musdee e crostacei.'),h('p',{style:'margin-top:8px'},A('http://www.parconaturaleportovenere.it/wp-content/uploads/2016/08/Delibera-Regolamento-2013.pdf','Regolamento del 2013'),': verifica se è stato aggiornato.')),
    h('h2',{},'Pesca subacquea'),ul('Solo in apnea e solo dall’alba al tramonto.','Bandiera rossa con diagonale bianca, e tu entro 50 metri dalla bandiera.','Almeno 500 metri dalle spiagge frequentate da bagnanti.','Almeno 100 metri da navi ancorate, impianti di pesca e reti da posta. Mai nelle zone di transito dei porti.','Fucile carico solo in immersione.','Niente crostacei e molluschi, tranne polpi, seppie e calamari.'),
    h('h2',{},'Quantità e taglie'),ul('5 kg al giorno a testa, salvo un singolo pesce più pesante.','Una sola cernia al giorno a testa.','È vietato vendere il pescato.','Taglie minime di esempio: spigola 25 cm, orata 20, sarago maggiore 23, cernia 45.'),h('p',{},A('https://www.masaf.gov.it/flex/cm/pages/ServeAttachment.php/L/IT/D/f%252F5%252F0%252FD.d677d84858d835447bfd/P/BLOB%3AID%3D190/E/pdf?mode=download','Guida ministeriale'),' (2012).'),
    h('h2',{},'Documenti'),ul('Per pescare in mare serve la comunicazione al Ministero (tesserino gratuito).','Chi pesca in apnea o da barca, sopra i 16 anni, deve registrarsi all’app europea RecFishing.','Tonno rosso, pesce spada, lampuga e alalunga vanno dichiarati lì, anche se rilasciati. Questa app non lo fa al posto tuo.','La fase transitoria di RecFishing finisce il 31 dicembre 2026: ricontrolla gli obblighi.'),h('p',{},A('https://www.guardiacostiera.gov.it/portale/app-recfishing','Pagina della Guardia Costiera')),
    h('h2',{},'Emergenza in mare'),h('p',{},'Guardia Costiera: ',h('a',{href:'tel:1530'},'1530'),'. Emergenze: ',h('a',{href:'tel:112'},'112'),'.'));
}

/* ---------- PROFILO ---------- */
function pageProfilo(){
  const p=ls.get('profile',{}),F={},lev=['','Mai provato','Principiante','Qualche anno','Esperto'];
  const I=(k,l,el)=>{F[k]=el;return h('label',{},l,el)},sel=k=>h('select',{},lev.map(x=>opt(x,x||'Scegli',p[k]||'')));
  const file=h('input',{type:'file',accept:'.json,application/json',hidden:true,onchange:e=>restore(e.target)});
  view.replaceChildren(h('h1',{},'Il tuo profilo'),h('p',{},'Resta su questo telefono. In futuro servirà a dare contesto ai consigli dell’AI.'),
    h('form',{onsubmit:e=>{e.preventDefault();const o={};for(const k in F)o[k]=F[k].value.trim();toast(ls.set('profile',o)?'Profilo salvato.':'Non riesco a salvare il profilo.')}},
      I('name','Nome',h('input',{value:p.name||'',autocomplete:'given-name'})),I('age','Età',h('input',{type:'number',inputMode:'numeric',min:1,max:120,value:p.age||''})),
      I('sub','Esperienza nella pesca subacquea',sel('sub')),I('canna','Esperienza con la canna',sel('canna')),
      I('course','Corso di apnea',h('select',{},['','No','Sì, base','Sì, avanzato'].map(x=>opt(x,x||'Scegli',p.course||'')))),
      I('depth','Profondità in cui stai a tuo agio, metri',h('input',{type:'number',inputMode:'numeric',min:0,max:100,value:p.depth||''})),
      I('town','Comune di residenza',h('input',{value:p.town||'',autocomplete:'off'})),
      I('watch','Orologio',h('input',{value:p.watch||''})),
      I('habits','Abitudini: quando esci, con chi, quanto spesso',h('textarea',{value:p.habits||''})),I('goals','Passioni e obiettivi',h('textarea',{value:p.goals||''})),h('button',{className:'primary'},'Salva il profilo')),
    h('h2',{},'Copia di sicurezza'),h('p',{},'Se cancelli l’app o i dati di Safari, perdi tutto. Salva ogni tanto una copia su File o iCloud. Contiene anche le foto e il profilo.'),
    h('div',{className:'row'},h('button',{onclick:backup},'Salva una copia'),h('button',{onclick:()=>file.click()},'Ripristina una copia')),file);
}
async function backup(){
  const d=JSON.stringify({app:'deepfishing',v:1,profile:ls.get('profile',{}),trips:await trips.all()}),name=`deepfishing-${L.day(now())}.json`,f=new File([d],name,{type:'application/json'});
  if(navigator.canShare?.({files:[f]})&&matchMedia('(pointer:coarse)').matches){try{await navigator.share({files:[f]});return}catch(e){if(e.name==='AbortError')return}}
  const u=URL.createObjectURL(f);h('a',{href:u,download:name}).click();setTimeout(()=>URL.revokeObjectURL(u),60000);
}
async function restore(inp){
  const f=inp.files[0];inp.value='';if(!f)return;
  try{
    const d=JSON.parse(await f.text());if(d.app!=='deepfishing'||!Array.isArray(d.trips))throw 0;
    const good=d.trips.filter(t=>t&&typeof t.id==='string'&&/^[a-z0-9]+$/.test(t.id)&&/^\d{4}-\d\d-\d\d$/.test(t.date));
    if(!confirm(`Ripristinare ${good.length} uscite e il profilo? Le uscite già presenti in entrambe le copie verranno sostituite.`))return;
    for(const t of good)await trips.put({...t,catches:Array.isArray(t.catches)?t.catches:[],dips:Array.isArray(t.dips)?t.dips:undefined,photos:(Array.isArray(t.photos)?t.photos:[]).filter(p=>typeof p==='string'&&p.startsWith('data:image/'))});
    if(d.profile&&typeof d.profile==='object')ls.set('profile',d.profile);
    toast('Copia ripristinata.');pageProfilo();
  }catch{toast('Questo file non è una copia di Deep Fishing valida.')}
}

/* ---------- navigazione ---------- */
let leave=null,last=location.hash;
const parts=()=>(location.hash.slice(1)||'mare').split('/'),cur=()=>parts()[0];
const P={mare:()=>pageMare(),uscite:pageUscite,nuova:()=>pageForm(),modifica:pageForm,uscita:pageUscita,apnea:pageApnea,regole:pageRegole,profilo:pageProfilo};
async function go(){
  if(leave&&location.hash!==last){if(!leave()){history.replaceState(null,'',last||'#mare');return}leave=null}
  last=location.hash;const[k,id]=parts(),tab=['nuova','modifica','uscita'].includes(k)?'uscite':k;
  document.querySelectorAll('#tabs a').forEach(a=>a.hash==='#'+tab?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  view.dataset.page='';scrollTo(0,0);
  try{await (P[k]||P.mare)(id)}catch(e){console.error(e);view.replaceChildren(h('h1',{},'Qualcosa non va'),h('p',{},'Non riesco ad aprire questa pagina. Se stai usando la navigazione privata, prova in una finestra normale.'),h('button',{onclick:go},'Riprova'))}
}
addEventListener('hashchange',go);go();
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&cur()==='mare')pageMare()});
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
