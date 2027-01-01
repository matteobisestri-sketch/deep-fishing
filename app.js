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
const mine=()=>ls.get('spots',[]),allSpots=()=>[...AREAS,...L.SPOTS,...mine()],spotOf=id=>allSpots().find(s=>s.id===id);
// La pescata si porta dietro la zona cercata (geo): l'elenco delle cercate ne tiene solo sei
const tripSpot=o=>spotOf(o.spot)||(o.geo?.id===o.spot&&o.spot?o.geo:null),abroad=s=>!!(s?.cc&&s.cc!=='IT');
const A=(u,t)=>h('a',{href:u,target:'_blank',rel:'noopener'},t),dmy=d=>d.split('-').reverse().join('/');
const prof=()=>ls.get('profile',{}),ready=()=>{const p=prof();return!!(p.name&&spotOf(p.zone))};

Object.assign(AREAS.find(a=>a.id==='laspezia'),{ban:'In questo tratto ci sono due aree protette. Alle Cinque Terre la pesca subacquea è sempre vietata; a Porto Venere, nell’Area di Tutela Marina, è vietata salvo deroghe per i residenti. Scegli il punto preciso qui sopra per i dettagli.'});
const loose=s=>s.custom||(s.area&&s.id!=='laspezia'); // zone per cui non abbiamo raccolto divieti
function homeSpots(){ // zona del profilo, punti precisi che contiene, località cercate
  const z=prof().zone,a=AREAS.find(x=>x.id===z),near=z==='laspezia'?L.SPOTS:z==='a-genova'?L.SPOTS.filter(s=>['sestri','moneglia'].includes(s.id)):[];
  const l=[a,...near,...mine()].filter(Boolean),c=spotOf(st.spot);if(c&&!l.includes(c)&&!l.some(x=>x.id===c.id))l.push(c);return l;
}
const zoneOpts=v=>[...new Set(AREAS.map(a=>a.reg))].map(r=>h('optgroup',{label:r},AREAS.filter(a=>a.reg===r).map(a=>opt(a.id,a.full,v))));
function fixZone(){ // i profili della prima versione avevano una zona piccola: passa a quella grande
  const p=prof(),s=p.zone&&spotOf(p.zone);if(!s||s.area)return;
  const a=L.SPOTS.includes(s)?AREAS.find(x=>x.id==='laspezia'):AREAS.reduce((b,x)=>L.km(s.lat,s.lon,x.lat,x.lon)<L.km(s.lat,s.lon,b.lat,b.lon)?x:b);
  ls.set('profile',{...p,zone:a.id});
}

/* ---------- caricamento: pagina blu con sub che nuota ---------- */
let loads=0;
async function loading(text,job){ // compare solo se l'attesa si nota, e resta abbastanza da non lampeggiare
  const el=$('#load');let at=0;loads++;
  const t=setTimeout(()=>{el.querySelector('p').textContent=text;el.hidden=false;at=Date.now()},120);
  try{return await job}finally{clearTimeout(t);if(at)await new Promise(r=>setTimeout(r,Math.max(0,900-(Date.now()-at))));if(!--loads)el.hidden=true}
}

/* ---------- ricerca zona ---------- */
const CODES=/^(PPL|ISL|CAPE|BCH|PRT|HBR|BAY|PT|ADM4)/,med=x=>x.latitude>30&&x.latitude<47.5&&x.longitude>-7&&x.longitude<37;
function finder(onPick){
  const inp=h('input',{type:'search',placeholder:'Scrivi il paese, es. Calvi','aria-label':'Cerca una località, anche all’estero',autocomplete:'off',enterKeyHint:'search'}),out=h('div',{role:'status'});
  const run=async()=>{const q=inp.value.trim();if(q.length<2)return out.replaceChildren(h('p',{className:'small'},'Scrivi almeno due lettere.'));inp.blur();
    try{
      const j=await loading('Cerco '+q+'…',getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=20&language=it&format=json`));
      // prima il Mediterraneo; via le isole enormi, il cui centro è in montagna
      const r=(j.results||[]).filter(x=>!x.feature_code||CODES.test(x.feature_code)&&!(x.feature_code==='ISL'&&x.population>1e5)).sort((a,b)=>med(b)-med(a)).slice(0,6);
      out.replaceChildren(...(r.length?r.map(x=>h('button',{type:'button',className:'card',onclick:()=>{
        const out_=x.country_code&&x.country_code!=='IT',near=[...L.SPOTS,...AREAS].find(s=>s.n===x.name&&L.km(s.lat,s.lon,x.latitude,x.longitude)<20),s=near||{id:'x'+x.id,n:x.name+(out_&&x.admin1&&x.admin1!==x.name?', '+x.admin1:''),lat:+x.latitude.toFixed(3),lon:+x.longitude.toFixed(3),custom:true,...(out_?{cc:x.country_code,land:x.country||'',tz:x.timezone}:{})};
        if(!near){const old=mine(),keep=[s,...old.filter(o=>o.id!==s.id)].slice(0,6);old.filter(o=>!keep.some(k=>k.id===o.id)).forEach(o=>localStorage.removeItem('fc:'+o.id));ls.set('spots',keep)}
        inp.value='';out.replaceChildren();onPick(s)}},h('b',{},x.name),h('span',{className:'dim'},' '+[x.admin2,x.admin1,x.country_code!=='IT'&&x.country].filter((v,i,a)=>v&&a.indexOf(v)===i).join(', ')))):[]),h('p',{className:'small dim'},(r.length?'Non è quella giusta? ':'Nessuna località trovata. ')+'Scrivi il paese sulla costa più vicino, non la regione: per la Corsica, per esempio, Calvi o Bonifacio.'));
    }catch{out.replaceChildren(h('p',{},'La ricerca non risponde. Controlla la connessione e riprova.'))}};
  inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();run()}});
  return h('div',{className:'finder',role:'search'},h('div',{className:'find'},inp,h('button',{type:'button',onclick:run},'Cerca')),out);
}

/* ---------- restrizioni ---------- */
const FONTI=[['Ordinanze della Guardia Costiera','https://www.guardiacostiera.gov.it/portale/ordinanze/elenco'],['Avvisi urgenti ai naviganti','https://www.guardiacostiera.gov.it/portale/avvisi-urgenti-ai-naviganti'],['Parco delle Cinque Terre','https://www.parconazionale5terre.it/'],['Parco di Porto Venere','https://www.parconaturaleportovenere.it/']];
let avv=null;
async function avvisi(){try{const r=await fetch('avvisi.json',{cache:'no-cache'});if(r.ok){avv=await r.json();dots()}}catch{}return avv}
function askAI(spot,day){
  const q=abroad(spot)?`Sto per andare a pescare in mare (sportiva, in apnea o con la canna) il ${dmy(day)} nella zona di ${spot.n}, ${spot.land} (coordinate ${spot.lat}, ${spot.lon}). Arrivo dall’Italia. Cerca sul web le regole e le restrizioni valide quel giorno.
Controlla le fonti ufficiali del posto: autorità marittima, ministero, comune, aree marine protette e parchi.
Rispondi in italiano semplice e breve. Prima riga: "Restrizioni trovate", "Nessuna restrizione temporanea trovata" oppure "Non sono riuscito a verificare". Poi: 1) divieti temporanei di quel giorno, con orari, area e link; 2) licenze, assicurazioni o registrazioni che servono a un turista; 3) divieti fissi, distanze, taglie e quantità; 4) quali fonti ufficiali non hai potuto leggere. Non scrivere che non ci sono restrizioni se non hai potuto leggere le fonti ufficiali.`:`Sto per andare a pescare in mare (sportiva, in apnea o con la canna) il ${dmy(day)} nella zona di ${spot.n} (coordinate ${spot.lat}, ${spot.lon}). Cerca sul web se ci sono restrizioni valide quel giorno.
Controlla: ordinanze della Capitaneria di porto competente (guardiacostiera.gov.it/portale/ordinanze/elenco), avvisi ai naviganti, sito del comune e dei comuni vicini, eventuali aree marine protette e parchi, notizie locali recenti.
Rispondi in italiano semplice e breve. Prima riga: "Restrizioni trovate", "Nessuna restrizione temporanea trovata" oppure "Non sono riuscito a verificare". Poi: 1) divieti temporanei di quel giorno, con orari, area esatta e link al documento; 2) divieti fissi della zona; 3) quali fonti ufficiali non hai potuto leggere. Se un’ordinanza vecchia potrebbe essere già finita, controllalo. Non scrivere che non ci sono restrizioni se non hai potuto leggere le fonti ufficiali.`;
  ls.set('verif',{spot:spot.id,day,at:Date.now()});
  navigator.clipboard?.writeText(q).then(()=>toast('Domanda copiata. Se la chat si apre vuota, incollala.')).catch(()=>{});
  open('https://claude.ai/new?q='+encodeURIComponent(q),'_blank','noopener');
}
const hits=(x,spot)=>!loose(spot)&&(x.spots.includes(spot.id)||spot.id==='laspezia');
// La verifica la chiede chi va a pescare. avvisi.json serve solo per restrizioni già note, finché non scadono.
function boxVerifica(spot){
  const today=L.day(now()),tom=L.addDays(today,1);if(st.rday!==tom)st.rday=today;
  const box=h('section',{className:'notice'}),known=h('div'),v=ls.get('verif'),d=st.rday,same=v&&v.spot===spot.id&&v.day===d;
  const draw=a=>known.replaceChildren(...(a?a.items.filter(x=>x.to>=today&&hits(x,spot)):[]).map(x=>h('section',{className:'notice no'},h('h2',{},'Già segnalata: '+(x.from===x.to?dmy(x.from):`dal ${dmy(x.from)} al ${dmy(x.to)}`)),h('h3',{},x.title+', '+x.hours),h('p',{},x.text),h('p',{className:'small'},A(x.url,x.source)))));
  box.append(h('h2',{},'Vai a pescare?'),h('p',{},'Le ordinanze possono uscire all’ultimo: verifica la mattina stessa, prima di partire.'),
    h('div',{className:'seg',role:'group','aria-label':'Giorno'},[[today,'Oggi'],[tom,'Domani']].map(([k,n])=>h('button',{'aria-pressed':String(k===d),onclick:()=>{st.rday=k;pageRegole()}},n))),
    h('button',{className:'primary',onclick:()=>{askAI(spot,d);pageRegole()}},'Verifica restrizioni'),
    h('p',{className:'small dim',style:'margin:10px 0 0'},same?`Verifica aperta ${L.day(v.at/1000)===today?'oggi':'ieri'} alle ${L.hm(v.at/1000)} per ${spot.n}. Conta la risposta che hai letto lì.`:`Per ${spot.n}. Si apre Claude con la domanda già scritta: premi invio e leggi la risposta. Serve un account.`),
    abroad(spot)?'':h('p',{style:'margin:10px 0 0'},'Senza account: ',A(FONTI[0][1],'ordinanze ufficiali')));
  draw(avv);avvisi().then(draw);return h('div',{},box,known);
}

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
// Mare di un'uscita: previsioni salvate, altrimenti scaricate; per i giorni più vecchi usa gli archivi
const offs=(tz,t)=>{try{const g=z=>Date.parse(new Date(t).toLocaleString('sv-SE',{timeZone:z}).replace(' ','T')+'Z');return g(tz)-g(L.TZ)}catch{return 0}};
function toRome(sp,o){const t=Date.parse(`${o.date}T${o.start}:00Z`),d=sp.tz?offs(sp.tz,t):0;if(!d)return o;const x=new Date(t-d).toISOString();return{...o,date:x.slice(0,10),start:x.slice(11,16)}}
async function seaAt(sp,o){
  if(!sp||!o.start)return null;o=toRome(sp,o);const H=+o.start.slice(0,2),hit=f=>f&&L.merge(f.wx,f.sea).rows.some(r=>r.day===o.date&&r.h===H),ago=L.daysTo(o.date,L.day(now()));
  let f=ls.get('fc:'+sp.id);
  if(!hit(f)){f=null;try{f=await loading('Cerco il mare di quel giorno…',ago<=2?forecast(sp,true):archive(sp,o.date))}catch{}}
  if(!f)return null;const d=L.merge(f.wx,f.sea),r=d.rows.find(r=>r.day===o.date&&r.h===H);
  return r&&r.t<=now()&&r.wave_height!=null?{fish:L.fish(r,o.type,d.rows,d.sun)?.score??null,wave:r.wave_height,period:r.wave_period,gust:r.wind_gusts_10m,wdir:r.wind_direction_10m,temp:r.sea_surface_temperature,press:r.pressure_msl}:null;
}
async function archive(sp,day){
  const q=`latitude=${sp.lat}&longitude=${sp.lon}&timezone=Europe%2FRome&timeformat=unixtime&start_date=${L.addDays(day,-1)}&end_date=${day}`;
  const[wx,sea]=await Promise.all([getJSON(`https://historical-forecast-api.open-meteo.com/v1/forecast?${q}&wind_speed_unit=kn&hourly=${WX}&daily=sunrise,sunset`),getJSON(`https://marine-api.open-meteo.com/v1/marine?${q}&hourly=${SEA}`)]);return{wx,sea};
}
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
fixZone();
const st={spot:ls.get('spot',prof().zone||'laspezia'),mode:ls.get('mode','sub'),day:null,hour:null};
if(!spotOf(st.spot))st.spot='laspezia';
const NAMES=['Buone condizioni','Con cautela','Sconsigliato'],CLS=['ok','mid','no'];
let ticket=0;
const pickSpot=s=>{st.spot=s.id;ls.set('spot',s.id);cur()==='regole'?pageRegole():pageMare();dots()};
const chips=()=>{const f=finder(pickSpot),b=h('button',{'aria-expanded':'false',onclick:()=>{f.hidden=!f.hidden;b.setAttribute('aria-expanded',String(!f.hidden));if(!f.hidden)f.querySelector('input').focus()}},'Altra zona');f.hidden=true;
  return[h('div',{className:'scroll zones',role:'group','aria-label':'Zona'},homeSpots().map(s=>h('button',{'aria-pressed':String(s.id===st.spot),onclick:()=>pickSpot(s)},s.n)),b),f]};
const SAY=[['Condizioni buone: adesso tocca ai pesci collaborare.','Le scuse per restare sul divano sono finite.','Il mare è di buon umore. Approfittane.'],['Mare permaloso: trattalo con rispetto.','Così così. Come un lunedì, ma bagnato.','Si può fare, ma con la testa sulle spalle.'],['Per il pesce c’è sempre il banco del supermercato.','Il mare ha detto no. Divano.','Giornata perfetta per sistemare l’attrezzatura.']];
const quip=(lv,day)=>SAY[lv]?SAY[lv][+day.slice(8)%3]:'';
function hero(spot,line){
  const f=!spot.custom; // foto/<id>.jpg, vedi README
  return h('div',{className:'hero'+(f?'':' nofoto')},f&&h('img',{src:`foto/${spot.id}.jpg`,alt:'La costa dall’alto: '+spot.n,onerror:e=>{e.target.parentNode.classList.add('nofoto');e.target.parentNode.querySelector('.by')?.remove();e.target.remove()}}),
    h('div',{className:'cap'},h('h1',{},spot.n),line),f&&h('p',{className:'by'},A('https://cloudless.eox.at','EOxCloudless'),', Copernicus Sentinel 2016, ',A('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0'),', modificata'));
}
// Pallino sulle icone: restrizioni attive da qui a due giorni, permessi da sistemare
function dots(){
  const t=L.day(now()),set=(k,on,txt)=>{const a=$(`#bar a[href="#${k}"]`);a.classList.toggle('dot',!!on);on?a.setAttribute('aria-label',txt):a.removeAttribute('aria-label')};if(!ready())return;
  set('regole',avv&&avv.items.some(x=>x.to>=t&&x.from<=L.addDays(t,2)&&hits(x,spotOf(st.spot))),'Regole: ci sono restrizioni in arrivo');set('profilo',badPermits().length,'Profilo: permessi da sistemare');
}
async function pageMare(force){
  const me=++ticket,spot=spotOf(st.spot);
  const line=h('p',{className:'line'}),modes=()=>h('div',{className:'seg',role:'group','aria-label':'Tipo di pesca'},[['sub','Subacquea'],['canna','Canna']].map(([k,n])=>h('button',{'aria-pressed':String(st.mode===k),onclick:()=>{st.mode=k;ls.set('mode',k);pageMare()}},n)));
  const head=()=>[hero(spot,line),...chips()];
  const keep=view.dataset.page==='mare'&&view.querySelector('.scroll')?.scrollLeft||0;
  const show=(...x)=>{view.dataset.page='mare';view.replaceChildren(...[...head(),...x].flat().filter(Boolean));const s=view.querySelector('.scroll');s.scrollLeft=keep;s.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'})};
  if(!ls.get('fc:'+spot.id)&&!force)show();
  let f;try{f=await loading('Carico le previsioni: '+spot.n,forecast(spot,force))}catch{if(me!==ticket||cur()!=='mare')return;return show(h('p',{},'Non riesco a scaricare le previsioni e non ne ho di salvate per questa zona. Controlla la connessione.'),h('button',{onclick:()=>pageMare(true)},'Riprova'))}
  if(me!==ticket||cur()!=='mare')return;
  const{rows,sun}=f.data,today=L.day(now()),days=[...new Set(rows.map(r=>r.day))].filter(d=>d>=today);
  if(!days.length)return show(h('p',{},'Le previsioni salvate sono troppo vecchie. Serve la connessione per aggiornarle.'),h('button',{onclick:()=>pageMare(true)},'Riprova'));
  if(!days.includes(st.day)){st.day=days[0];st.hour=null}
  if(st.hour==null)st.hour=st.day===today?L.hour(now()):9;
  const dr=rows.filter(r=>r.day===st.day),dyn=h('div'),no=st.mode==='sub'&&spot.noSub,b=no?null:L.best(rows,st.day,st.mode,sun,now()),fb=no?null:L.fishHours(rows,st.day,st.mode,sun,now());
  if(rows.every(r=>r.wave_height==null))return show(h('p',{},`Per ${spot.n} non ci sono dati sul mare. Forse è troppo lontana dalla costa: cerca un comune sul mare.`));
  const far=(spot.custom||spot.area)&&f.sea.latitude!=null?L.km(spot.lat,spot.lon,f.sea.latitude,f.sea.longitude):0;
  const at=()=>dr.find(r=>r.h===st.hour)||dr[0];
  const charts=[chart('Altezza onda, metri',dr,'wave_height',1,sun,L.num),chart('Raffiche di vento, nodi',dr,'wind_gusts_10m',10,sun,v=>L.num(v,0)),chart('Pressione, hPa',dr,'pressure_msl',null,sun,v=>L.num(v,0))];
  const out=h('output',{style:'font:400 22px var(--num)'});
  const range=h('input',{type:'range',min:0,max:23,step:1,value:st.hour,'aria-label':'Ora del giorno',oninput:e=>{st.hour=+e.target.value;upd()}});
  function upd(){
    const r=at(),j=no?{lv:2,why:['Nell’Area Marina Protetta la pesca subacquea è sempre vietata.']}:L.judge(r,st.mode,rows,sun),fi=no?null:L.fish(r,st.mode,rows,sun),s=sun[st.day],m=L.moon(r.t);
    line.textContent=no?'Qui il fucile resta a casa.':quip(j.lv,st.day);range.value=st.hour;const lab='Ore '+String(st.hour).padStart(2,'0')+':00';out.textContent=lab;range.setAttribute('aria-valuetext',lab);charts.forEach(c=>c.mark(st.hour));
    const lv=dr.map(x=>x.sea_level_height_msl).filter(x=>x!=null),lo=Math.min(...lv),hi=Math.max(...lv);
    const nx=dr.find(x=>x.h===st.hour+1),trend=nx&&nx.sea_level_height_msl!=null&&r.sea_level_height_msl!=null?(nx.sea_level_height_msl>r.sea_level_height_msl?'in salita':'in discesa'):'';
    const pr=rows.find(x=>x.t===r.t-10800),dp=pr?r.pressure_msl-pr.pressure_msl:null;
    const cx={lig:spot.reg==='Liguria'&&['laspezia','a-genova'].includes(spot.id)||L.SPOTS.includes(spot),range:lv.length?(hi-lo)*100:null,dp,sun:s,moon:m};
    const T=(k,a,b,c)=>h('div',{},h('dt',{},h('button',{className:'tile',onclick:()=>tell(a,b,c,L.explain(k,r,st.mode,cx),`${spot.n}, ${lab.toLowerCase()}`)},a)),h('dd',{},b,c&&h('small',{},c)));
    dyn.replaceChildren(...[
      h('section',{className:'verdict'},h('strong',{className:'v '+(CLS[j.lv]||'dim')},no?'Pesca subacquea vietata':NAMES[j.lv]||'Dati insufficienti'),h('ul',{className:'plain'},j.why.map(x=>h('li',{},x))),no&&h('p',{style:'margin:10px 0 0'},h('a',{href:'#regole'},'Vedi le regole della zona'))),
      !no&&h('section',{className:'verdict'},h('h2',{style:'margin-top:0'},'Pescosità stimata'+(fi?': '+fi.label.toLowerCase():'')),
        fi?[h('div',{className:'meter',role:'img','aria-label':`${fi.score} su 100`},h('i',{style:`width:${fi.score}%`})),
          h('p',{className:'small dim'},`${fi.score} su 100, con ${fi.sea} e ${fi.light}.`),
          j.lv===2&&h('p',{className:'warn'},'I pesci possono esserci, ma con queste condizioni non uscire.'),
          h('ul',{className:'plain'},fi.list.slice(0,3).map(x=>h('li',{},h('b',{},x.n),': '+x.why)))]:h('p',{},st.mode==='sub'?'Di notte la pesca subacquea è vietata.':'Mancano i dati per questa ora.'),
        h('details',{},h('summary',{},'Come nasce questa stima'),h('p',{},'Combina la stagione di sette specie, lo stato del mare e la luce, da articoli di pesca. I punteggi li abbiamo scelti noi: è un’approssimazione, non un conteggio dei pesci. È pensata per la Liguria: altrove, soprattutto in Adriatico, è meno affidabile. Vale per un tratto di costa, non per il singolo scoglio.'),h('p',{},'Registra anche le uscite a vuoto: servono a correggerla.'),h('p',{className:'small'},A('http://www.lapescamoscaespinning.it/images/pdf/articoli-gratuiti/Fabrizio-Cerboni-Calendario-spigolaro.pdf','Spigola'),', ',A('https://apneapassion.com/it/notizie-e-consigli/esperti-e-campioni/la-pesca-al-sarago/','sarago'),', ',A('https://www.globalfishing.it/una-preda-tutta-doro-lorata-tutto-quello-che-ce-da-sapere/','orata'),', ',A('https://www.pescasubonline.com/pescasub-dentice-pesca-subacquea/','dentice'),', ',A('https://www.getsolunar.com/it/blog/pesca-calamari-seppie-luna/','calamari, seppie e polpi'),'.'))),
      h('p',{className:'small dim'},'Tocca un dato per capire come influisce sulla pesca.'),
      h('dl',{className:'tiles'},
        T('wave','Onda',L.num(r.wave_height)+' m',`da ${L.dir(r.wave_direction)}, periodo ${L.num(r.wave_period,0)} s`),
        T('swell','Mare lungo',L.num(r.swell_wave_height)+' m',`da ${L.dir(r.swell_wave_direction)}, periodo ${L.num(r.swell_wave_period,0)} s`),
        T('wind','Vento',L.num(r.wind_speed_10m,0)+' nodi',`da ${L.dir(r.wind_direction_10m)}, raffiche ${L.num(r.wind_gusts_10m,0)}`),
        T('current','Corrente',L.num(r.ocean_current_velocity==null?null:r.ocean_current_velocity/1.852)+' nodi',`verso ${L.dir(r.ocean_current_direction)}, al largo`),
        T('water','Acqua',L.num(r.sea_surface_temperature)+' °C','in superficie'),
        T('air','Aria',L.num(r.temperature_2m,0)+' °C',`nuvole ${L.num(r.cloud_cover,0)}%, pioggia ${L.num(r.precipitation)} mm`),
        T('tide','Livello del mare',r.sea_level_height_msl==null||!lv.length?'–':'+'+L.num((r.sea_level_height_msl-lo)*100,0)+' cm',lv.length?`sul minimo del giorno, ${trend||'–'}; escursione ${L.num((hi-lo)*100,0)} cm`:null),
        T('press','Pressione',L.num(r.pressure_msl,0)+' hPa',dp==null?null:`${dp>0?'+':''}${L.num(dp)} in 3 ore`),
        T('sun','Sole',s?`${L.hm(s.rise)} – ${L.hm(s.set)}`:'–','alba e tramonto'),
        T('moon','Luna',m.light+'%',m.name))].filter(Boolean));
  }
  show(
    f.stale&&h('p',{className:'warn'},'Sei senza connessione o il servizio non risponde. Queste sono previsioni salvate.'),
    h('div',{className:'scroll',role:'group','aria-label':'Giorno'},days.map(d=>{const x=new Date(d+'T12:00:00');return h('button',{className:'day','aria-pressed':String(d===st.day),onclick:()=>{st.day=d;st.hour=null;pageMare()}},d===today?'Oggi':x.toLocaleDateString('it-IT',{weekday:'short'}),h('b',{},x.getDate()))})),
    spot.tz&&offs(spot.tz,Date.now())!==0&&h('p',{className:'small dim'},'Gli orari sono in ora italiana.'),
    far>20&&h('p',{className:'warn'},`Il punto di mare più vicino con dati è a ${L.num(far,0)} km da ${spot.n}.`),
    modes(),
    !no&&h('p',{},b?h('span',{},'Mare migliore: ',h('b',{},`${L.hm(b.a)} – ${L.hm(b.z)}`)):'Nessuna finestra del tutto favorevole nelle ore che restano.',fb&&h('span',{},h('br'),'Pesci più attivi: ',h('b',{},'verso le '+L.hm(fb.t)),` (stima ${fb.label.toLowerCase()})`)),
    h('div',{className:'hour'},out,range),dyn,
    h('h2',{},'Come cambia nella giornata'),h('p',{className:'dim small'},'Tocca un grafico per spostare l’ora. Le fasce scure sono la notte.'),
    charts.map(c=>c.el),
    h('details',{},h('summary',{},'Vedi i dati in tabella'),h('table',{},h('thead',{},h('tr',{},['Ora','Onda m','Periodo s','Raffiche nodi','Pressione'].map(x=>h('th',{scope:'col'},x)))),h('tbody',{},dr.map(r=>h('tr',{},[L.hm(r.t),L.num(r.wave_height),L.num(r.wave_period,0),L.num(r.wind_gusts_10m,0),L.num(r.pressure_msl,0)].map(x=>h('td',{},x))))))),
    h('p',{className:'small dim'},'Il giudizio usa soglie indicative e non sostituisce il bollettino ufficiale né quello che vedi dal posto. I modelli hanno celle di alcuni chilometri: sotto costa, nel golfo e tra gli scogli il mare può essere diverso.'),
    h('p',{className:'small dim'},`Aggiornato il ${L.day(f.at).split('-').reverse().join('/')} alle ${L.hm(f.at)}. Dati `,h('a',{href:'https://open-meteo.com/',rel:'noopener',target:'_blank'},'Open-Meteo'),' (CC BY 4.0), con modelli di Météo-France, ECMWF, DWD e NOAA; contiene informazioni E.U. Copernicus Marine Service.'),
    h('button',{onclick:()=>pageMare(true)},'Aggiorna le previsioni'));
  function set(hh){st.hour=hh;upd()} charts.forEach(c=>c.on=set);upd();
}
function tell(name,val,sub,e,where){
  const d=$('#tell'),ul=x=>h('ul',{className:'plain'},x.map(y=>h('li',{},y)));
  d.replaceChildren(...[h('div',{className:'top'},h('h2',{id:'tellh'},name),h('button',{onclick:()=>d.close(),'aria-label':'Chiudi la spiegazione'},'Chiudi')),
    h('p',{className:'dim small'},where+', '+(st.mode==='sub'?'pesca subacquea':'pesca con la canna')),
    h('p',{className:'big'},val,sub&&h('small',{},sub)),e.t&&h('p',{className:'say v '+(CLS[e.lv]||'')},e.t),
    h('h3',{},'Che cos’è'),...e.why.map(x=>h('p',{},x)),h('h3',{},'Quando aiuta'),ul(e.good),h('h3',{},'A cosa stare attenti'),ul(e.bad),
    h('p',{className:'small dim'},'Indicazioni generali: quello che vedi dal posto conta di più.')].filter(Boolean));
  d.showModal();d.scrollTop=0;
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
const slides=imgs=>h('div',{className:'slides'},imgs);
const LEVELS=[['no','Niente, resta solo mia'],['foto','Solo la foto'],['info','Foto e informazioni'],['tutto','Anche luogo preciso e commenti']],levelOf=o=>o.share===false?'no':o.only?'foto':o.open?'tutto':'info';
const TINTE=[['mare','Mare','#1b6f93'],['corallo','Corallo','#c9432c'],['alga','Alga','#1f7a5c'],['notte','Notte','#2b3a63'],['sole','Sole','#e0a11b'],['polpo','Polpo','#8d2a6b']],tinta=()=>(TINTE.find(t=>t[0]===prof().color)||TINTE[0])[2];
const face=(src,name,cls='')=>h('span',{className:'face '+cls,'aria-hidden':'true'},src?h('img',{src,alt:''}):(name||'?').trim()[0]?.toUpperCase());
async function square(file){ // ritaglio quadrato al centro, leggero
  const u=URL.createObjectURL(file);try{const i=new Image();i.src=u;await i.decode();const m=Math.min(i.naturalWidth,i.naturalHeight),c=document.createElement('canvas');c.width=c.height=320;c.getContext('2d').drawImage(i,(i.naturalWidth-m)/2,(i.naturalHeight-m)/2,m,m,0,0,320,320);return c.toDataURL('image/jpeg',.82)}finally{URL.revokeObjectURL(u)}
}
function meHead(a,tab){
  const p=prof(),T=(x,y)=>h('div',{},h('dt',{},x),h('dd',{},y)),bad=badPermits().length;
  return[h('div',{className:'cover-me',style:'background:'+tinta()},h('a',{className:'btn',href:'#dati'},'Modifica profilo')),
    h('div',{className:'me'},face(ls.get('avatar'),p.name,'big'),h('div',{},h('h1',{},p.name),p.motto&&h('p',{className:'motto'},p.motto),h('p',{className:'dim'},spotOf(p.zone).n))),
    h('dl',{className:'nums'},T('Uscite',a.length),T('Catture',a.reduce((s,o)=>s+count(o),0)),T('Ore di pesca',L.num(a.reduce((s,o)=>s+(mins(o)||0),0)/60,0))),
    h('nav',{className:'tabs','aria-label':'Profilo'},[['profilo','Pescate'],['permessi','Permessi'],['apnea','Consigli']].map(([k,n])=>h('a',{href:'#'+k,'aria-current':k===tab?'page':null},n,k==='permessi'&&bad>0&&h('i',{'aria-label':`${bad} da sistemare`},bad))))];
}
async function pageMe(){
  if(!ready())return pageProfilo();
  const a=await trips.all();if(cur()!=='profilo')return;
  const p=prof();
  const file=h('input',{type:'file',accept:'.uddf,.xml',hidden:true,onchange:e=>importUDDF(e.target)});
  view.replaceChildren(...meHead(a,'profilo'),
    a.length?h('div',{className:'grid'},a.map(o=>{const c=catchText(o),img=o.photos?.[0];
      return h('button',{onclick:()=>location.hash='uscita/'+o.id,'aria-label':`${c}, ${longDay(o.date)}`},img?h('img',{src:img,alt:'',loading:'lazy',decoding:'async'}):h('span',{},h('b',{},c),dmy(o.date)),o.photos?.length>1&&h('i',{},o.photos.length))})):
      h('p',{style:'margin-top:20px'},'Qui compariranno le tue pescate. Tocca Registra per aggiungere la prima, anche se è vecchia.'),
    ...(G.group()?[]:G.on()?[h('div',{className:'notice ok'},h('h2',{},'Pesca con gli amici'),h('p',{},'Crea un gruppo o entra con un codice: le pescate che scegli di condividere si caricano da sole.'),h('a',{className:'btn',href:'#gruppo'},'Vai al gruppo'))]:a.length?[h('div',{className:'notice ok'},h('h2',{},'Aiuta a migliorare le stime'),h('p',{},'Manda le tue uscite a chi ti ha passato l’app. Nel file ci sono date, zona, mare, tuffi e catture. Non ci sono nome, luogo preciso, foto, commenti e permessi.'),h('button',{onclick:()=>shareTrips(a)},'Manda le uscite'))]:[]),
    h('div',{className:'row',style:'margin-top:16px'},h('button',{onclick:()=>file.click()},'Importa da orologio')),file,
    h('details',{},h('summary',{},'Come importo dal mio orologio?'),watchHelp(p.watch)));dots();
}
const WATCHES=['Nessuno','Cressi Nepto','Cressi, altro modello','Garmin','Suunto','Apple Watch','Mares','Altro'];
function watchHelp(w){
  const P=(...x)=>x.map(y=>h('p',{},y)),gen='Qui si importano file in formato UDDF. Guarda se l’app del tuo orologio lo esporta. In alternativa Subsurface, gratuito per computer, legge molti orologi e salva in UDDF.',hand='Se non riesci, scrivi a mano numero di tuffi, profondità e durata quando registri l’uscita.';
  if(/nepto/i.test(w||''))return P('Il Nepto passa i dati alla base Cressi Interface BT, venduta a parte. Un’app come Dive Exporter può creare il file UDDF da importare qui.','Non è ancora stato provato con un Nepto vero. Prima di comprare la base, cerca “Nepto” tra i dispositivi di Dive Exporter.',hand);
  if(w==='Garmin')return P('Garmin Connect salva file FIT, che questa app non legge ancora. '+gen,hand);
  if(w==='Nessuno')return P('Nel profilo hai indicato che non usi un orologio. Puoi comunque scrivere i tuffi a mano quando registri l’uscita.');
  return[...P(gen,hand),!w&&h('p',{},h('a',{href:'#dati'},'Indica il tuo orologio nel profilo'))].filter(Boolean);
}
async function importUDDF(inp){
  const f=inp.files[0];inp.value='';if(!f)return;
  try{
    const d=L.parseUDDF(await f.text());if(!d.length)throw Error('Il file non contiene immersioni con una data.');
    const have=new Set((await trips.all()).map(o=>o.src).filter(Boolean));let n=0,skip=0;
    for(const x of d){const src=`${x.date}T${x.time||''}/${x.secs}/${x.max}`;if(have.has(src)){skip++;continue}have.add(src);
      let end='';if(x.time&&x.secs!=null){const e=+x.time.slice(0,2)*60+ +x.time.slice(3)+Math.round(x.secs/60);end=String(Math.floor(e/60)%24).padStart(2,'0')+':'+String(e%60).padStart(2,'0')}
      await trips.put({id:uid(),src,date:x.date,start:x.time||'',end,type:'sub',spot:'',catches:[],photos:[],notes:'',dips:x.dips,watch:{max:x.max,temp:x.temp}});n++}
    toast(`Sessioni importate: ${n}${skip?`. Già presenti: ${skip}`:''}.`);pageMe();
  }catch(e){toast(e.message||'Non riesco a leggere il file.')}
}
async function shrink(file,max=1280){
  const u=URL.createObjectURL(file);
  try{const i=new Image();i.src=u;await i.decode();const k=Math.min(1,max/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(i.naturalWidth*k);c.height=Math.round(i.naturalHeight*k);c.getContext('2d').drawImage(i,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.8)}finally{URL.revokeObjectURL(u)}
}
const opt=(v,t,sel)=>h('option',{value:v,selected:v===sel},t);
const mapLink=p=>A(`https://maps.apple.com/?ll=${p[0]},${p[1]}&q=${p[0]},${p[1]}`,'Vedi sulla mappa');
// Pesce cercato: nomi di FISH (con «Sarago» unico), poi le altre specie
const ANYFISH='Nessuno in particolare',az=(a,b)=>a.localeCompare(b,'it'),BASE=Object.keys(L.SPECIES);
function species(ts){ // nomi scritti a mano nelle uscite, tue e del gruppo
  const f=ls.get('gfeed'),m=new Map();for(const o of[...ts,...(Array.isArray(f?.trips)?f.trips:[])])for(const n of[...(o.catches||[]).map(c=>c.sp),o.target])if(typeof n==='string'&&n&&n!==ANYFISH&&n!=='Sarago'&&!BASE.includes(n)&&!m.has(n.toLowerCase()))m.set(n.toLowerCase(),n.slice(0,40));
  const own=[...m.values()],sort=l=>[...new Set(l)].filter(x=>x!=='Altro').sort(az).concat('Altro');
  return{all:sort([...BASE,...own]),want:sort([...L.FISH.map(x=>x.n),...BASE.filter(x=>!x.startsWith('Sarago')),...own])};
}
// Ultimi tre valori diversi di un campo, dal più recente
const recent=(ts,k,ok=()=>true)=>{const r=[];for(const o of[...ts].sort((a,b)=>(b.mod||0)-(a.mod||0))){const v=String(o[k]??'').trim();if(v&&ok(o)&&!r.some(x=>x.toLowerCase()===v.toLowerCase()))r.push(v);if(r.length===3)break}return r};
const SEEN=[['','Non saprei'],['no','No, nessuno'],['pochi','Sì, pochi'],['tanti','Sì, tanti']];
const wantText=o=>!o.target?'':o.target===ANYFISH?'Nessun pesce cercato in particolare':`Pesce cercato: ${o.target.toLowerCase()}${{no:', non visto',pochi:', visti pochi',tanti:', visti tanti'}[o.seen]||''}`;
// Nome scritto a mano: maiuscola iniziale, e se è un pesce della lista usa quel nome, così i conti tornano
const fishName=(t,list)=>{t=t.trim().replace(/\s+/g,' ').slice(0,40);const l=t.toLowerCase();return!t?'Altro':l==='branzino'?'Spigola':list.find(x=>x.toLowerCase()===l)||t[0].toUpperCase()+t.slice(1).toLowerCase()};
function other(sel,val,list){ // casella che compare scegliendo «Altro»
  const own=val&&!list.includes(val)&&val!==ANYFISH,inp=h('input',{value:own?val:'',maxLength:40,autocomplete:'off',placeholder:'Es. Tanuta'}),el=h('label',{},'Nome del pesce',inp),show=()=>{el.hidden=sel.value!=='Altro'};
  if(own)sel.value='Altro';sel.addEventListener('change',()=>{show();if(!el.hidden)inp.focus()});show();return{el,get:()=>sel.value==='Altro'?fishName(inp.value,list):sel.value};
}
async function pageForm(id){
  const past=await trips.all(),sps=species(past),old=id?await trips.get(id):null;if(id&&!old){location.hash='profilo';return}
  if(cur()!==(id?'modifica':'nuova'))return;
  const ag=!old&&st.again;st.again=null;
  const o=old||{id:uid(),date:L.day(now()),start:'',end:'',type:st.mode,spot:st.spot,catches:[],photos:[],notes:'',...ag};
  const level=h('select',{},LEVELS.map(([k,t])=>opt(k,t,levelOf(o))));
  const photos=[...(o.photos||[])],F={};let dirty=false,busy=0;
  const I=(k,label,el)=>{F[k]=el;return h('label',{},label,el)};
  const list=h('div'),ph=h('div',{className:'photos'});
  const addCatch=(c={sp:'',n:1,kg:'',cm:''})=>{const all=sps.all,sp=h('select',{name:'sp',required:true},opt('','Scegli',c.sp),all.map(s=>opt(s,s,c.sp))),ot=other(sp,c.sp,all),row=h('fieldset',{className:'catch'},h('legend',{},'Cattura'),
      h('label',{},'Specie',sp),ot.el,
      h('div',{className:'two'},h('label',{},'Quanti',h('input',{name:'n',type:'number',inputMode:'numeric',min:1,step:1,value:c.n})),h('label',{},'Peso totale, kg',h('input',{name:'kg',type:'number',inputMode:'decimal',min:0,step:'any',value:c.kg}))),
      h('label',{},'Lunghezza del più piccolo, cm (facoltativa)',h('input',{name:'cm',type:'number',inputMode:'decimal',min:0,step:'any',value:c.cm})),
      h('button',{type:'button',className:'danger',onclick:()=>{row.remove();dirty=true}},'Togli questa cattura'));row.sp=ot.get;list.append(row)};
  const drawPh=()=>ph.replaceChildren(...photos.map((p,i)=>h('div',{},h('img',{src:p,alt:'Foto '+(i+1)}),h('button',{type:'button',onclick:()=>{photos.splice(i,1);dirty=true;drawPh()}},'Togli'))));
  (o.catches||[]).forEach(addCatch);drawPh();
  let pos=o.pos||null;const gpsTxt=h('span',{role:'status',className:'small'}),drawPos=()=>gpsTxt.replaceChildren(...(pos?[mapLink(pos),' ',h('button',{type:'button',onclick:()=>{pos=null;dirty=true;drawPos()}},'Togli')]:[]));
  const gpsBtn=h('button',{type:'button',onclick:()=>{if(!navigator.geolocation)return toast('Questo telefono non dà la posizione.');gpsTxt.textContent='Cerco la posizione…';
    navigator.geolocation.getCurrentPosition(g=>{pos=[+g.coords.latitude.toFixed(5),+g.coords.longitude.toFixed(5)];dirty=true;drawPos()},()=>{drawPos();toast('Posizione non disponibile. Controlla i permessi di Safari o scrivi il luogo a mano.')},{enableHighAccuracy:true,timeout:15000})}},'Usa la mia posizione');drawPos();
  const showSeen=()=>{seenL.hidden=!target.value||target.value===ANYFISH},target=h('select',{onchange:showSeen},opt('','Scegli',o.target||''),opt(ANYFISH,ANYFISH,o.target),sps.want.map(x=>opt(x,x,o.target))),seenL=I('seen','Ne hai visti in acqua, anche senza prenderli?',h('select',{},SEEN.map(([k,t])=>opt(k,t,o.seen||'')))),tOther=other(target,o.target,sps.want);showSeen();
  // tasti con gli ultimi valori usati: un tocco e il campo è compilato
  const quick=(k,ok,suf='')=>{const box=h('div',{className:'quick',role:'group','aria-label':'Usati di recente'}),draw=()=>{const l=recent(past.filter(x=>x.id!==id),k,ok);box.hidden=!l.length;box.replaceChildren(...l.map(v=>h('button',{type:'button',onclick:()=>{F[k].value=v;dirty=true}},v+suf)))};return{box,draw}};
  const type=h('select',{onchange:()=>onType()},opt('sub','Subacquea',o.type),opt('canna','Canna',o.type)),qGear=quick('gear',x=>x.type===type.value),qVis=quick('vis',x=>x.type==='sub',' m');
  const visL=I('vis','Visibilità in acqua, metri',h('input',{type:'number',inputMode:'decimal',min:0,step:'any',value:o.vis||''})),visBox=h('div',{},visL,qVis.box),onType=()=>{visBox.hidden=type.value==='canna';qGear.draw()};
  // zona: «Altra zona» apre la ricerca, anche all'estero
  let geo=o.geo||null;const have=new Set([...homeSpots(),...AREAS].map(s=>s.id)),spot=h('select',{onchange:()=>onSpot()},opt('','Altra zona, anche all’estero',o.spot),h('optgroup',{label:'Le tue zone'},homeSpots().map(s=>opt(s.id,s.n,o.spot)),o.spot&&!have.has(o.spot)&&tripSpot(o)&&opt(o.spot,tripSpot(o).n,o.spot)),zoneOpts(homeSpots().some(s=>s.id===o.spot)?null:o.spot));
  const find=finder(s=>{if(![...spot.options].some(x=>x.value===s.id))spot.querySelector('optgroup').append(opt(s.id,s.n));spot.value=s.id;geo=s.custom?s:null;dirty=true;onSpot();toast('Zona scelta: '+s.n)}),onSpot=()=>{find.hidden=!!spot.value};onSpot();onType();qVis.draw();
  const form=h('form',{oninput:()=>dirty=true,onsubmit:async e=>{e.preventDefault();if(busy)return toast('Un momento, sto ancora lavorando.');
      if(G.group()&&level.value==='foto'&&!photos.length)return toast('Per condividere solo la foto, aggiungine una.');
      const n={...o,photos,pos};for(const k in F)n[k]=F[k].value.trim();
      n.catches=[...list.querySelectorAll('.catch')].map(r=>({...Object.fromEntries([...r.querySelectorAll('[name]')].map(x=>[x.name,x.value])),sp:r.sp()})).filter(c=>+c.n>0);
      n.target=tOther.get();if(!n.target||n.target===ANYFISH)n.seen='';
      if(!n.spot&&!confirm('Non hai scelto la zona. Vuoi salvare lo stesso? Senza zona l’app non può recuperare il mare.'))return;
      if(n.type==='canna')n.vis='';n.geo=spotOf(n.spot)?.custom?spotOf(n.spot):geo?.id===n.spot?geo:null;
      n.place=n.place||(tripSpot(n)?.custom?tripSpot(n).n:'');
      if(!n.sea||n.date!==o.date||n.spot!==o.spot||n.start!==o.start||n.type!==o.type){busy++;try{n.sea=await seaAt(tripSpot(n),n)}finally{busy--}}
      const ago=L.daysTo(n.date,L.day(now()));if(!old)n.late=ago>2?ago:null;n.mod=Date.now();if(G.group()){const v=level.value;n.share=v!=='no';n.only=v==='foto';n.open=v==='tutto'}
      try{await trips.put(n);dirty=false;leave=null;G.sync();if(e.submitter?.value==='altra'){st.again={spot:n.spot,type:n.type,date:n.date};toast('Uscita salvata. Inserisci la prossima.');location.hash==='#nuova'?go():location.hash='nuova'}else{location.hash='uscita/'+n.id;toast('Uscita salvata.')}}catch{toast('Non riesco a salvare: lo spazio potrebbe essere finito. Togli qualche foto e riprova.')}}},
    I('date','Giorno',h('input',{type:'date',required:true,max:L.day(now()),value:o.date})),
    h('div',{className:'two'},I('start','Inizio',h('input',{type:'time',value:o.start||''})),I('end','Fine',h('input',{type:'time',value:o.end||''}))),
    h('p',{className:'dim small'},'Puoi registrare anche pescate vecchie. Metti almeno l’ora indicativa: serve a recuperare il mare di quel giorno.'),
    I('type','Tipo di pesca',type),
    I('spot','Zona',spot),find,
    I('target','Che pesce cercavi? (facoltativo)',target),tOther.el,seenL,
    I('place','Luogo preciso',h('input',{value:o.place||'',maxLength:80,autocomplete:'off',placeholder:'Es. scogli a destra della spiaggia'})),
    h('div',{className:'row'},gpsBtn,gpsTxt),
    visBox,
    I('gear','Attrezzatura ed esca',h('input',{value:o.gear||'',maxLength:120,autocomplete:'off'})),qGear.box,
    !o.dips&&h('details',{open:!!(o.wn||o.wmax||o.wlong)},h('summary',{},'Dati dell’orologio, a mano'),h('div',{className:'two'},I('wn','Numero di tuffi',h('input',{type:'number',inputMode:'numeric',min:0,value:o.wn||''})),I('wmax','Profondità massima, m',h('input',{type:'number',inputMode:'decimal',min:0,step:'any',value:o.wmax||''}))),I('wlong','Tuffo più lungo, secondi',h('input',{type:'number',inputMode:'numeric',min:0,value:o.wlong||''}))),
    h('h2',{},'Catture'),list,h('button',{type:'button',onclick:()=>{addCatch();dirty=true}},'Aggiungi una cattura'),
    h('h2',{},'Foto'),ph,h('label',{},'Aggiungi foto',h('input',{type:'file',accept:'image/*',multiple:true,onchange:async e=>{const fs=[...e.target.files];e.target.value='';busy++;for(const f of fs){try{photos.push(await shrink(f));dirty=true}catch{toast('Una foto non si può leggere.')}}busy--;drawPh()}})),
    I('notes','Commenti',h('textarea',{value:o.notes||''})),
    ...(G.group()?[h('h2',{},'Gruppo'),h('label',{},'Che cosa vede il gruppo',level),h('p',{className:'dim small'},'Con «Solo la foto» gli altri non vedono giorno, zona, pesci e mare. Per migliorare le stime servono le informazioni.')]:[]),
    h('div',{className:'row'},h('button',{className:'primary'},'Salva l’uscita'),!id&&h('button',{value:'altra'},'Salva e aggiungi un’altra'),h('button',{type:'button',onclick:()=>location.hash=id?'uscita/'+id:'profilo'},'Annulla')));
  leave=()=>!dirty||confirm('Vuoi uscire senza salvare le modifiche?');
  view.replaceChildren(h('h1',{},id?'Modifica l’uscita':'Nuova uscita'),form);
}
async function pageUscita(id){
  const o=await trips.get(id);if(cur()!=='uscita')return;if(!o){location.hash='profilo';return}
  const w=L.checks(o),a=L.analyse(o.dips),T=(x,y,z)=>h('div',{},h('dt',{},x),h('dd',{},y,z&&h('small',{},z)));
  view.replaceChildren(...[h('p',{},h('a',{href:'#profilo'},'Le tue pescate')),o.photos?.length&&slides(o.photos.map((p,i)=>h('img',{src:p,alt:`Foto ${i+1} di ${o.photos.length}`}))),h('h1',{},longDay(o.date)),
    h('p',{},[o.type==='sub'?'Subacquea':'Canna',tripSpot(o)?.n,o.place===tripSpot(o)?.n?null:o.place,o.start&&`${o.start}${o.end?' – '+o.end:''}`,dur(mins(o))].filter(Boolean).join(', ')),
    Array.isArray(o.pos)&&o.pos.every(Number.isFinite)&&h('p',{},mapLink(o.pos)),
    G.group()&&h('p',{className:'dim',id:'gst'},o.share?(o.sent===G.mark(o)?(o.only?'Il gruppo vede solo la foto.':'Condivisa con il gruppo.'):'Si caricherà nel gruppo appena possibile.'):'Non condivisa con il gruppo.'),
    w.length&&h('div',{className:'ban'},h('h3',{},abroad(tripSpot(o))?'Da controllare, secondo le regole italiane':'Da controllare'),h('ul',{className:'plain'},w.map(x=>h('li',{},x)))),
    h('h2',{},'Catture'),o.catches?.length?h('ul',{className:'plain'},o.catches.map(c=>h('li',{},`${c.n} ${c.sp}${+c.kg?`, ${L.num(+c.kg,2)} kg`:''}${+c.cm?`, ${L.num(+c.cm,0)} cm`:''}`))):h('p',{className:'dim'},'Nessuna cattura.'),o.target&&h('p',{},wantText(o)),
    o.sea&&h('section',{},h('h2',{},'Il mare all’inizio'),h('dl',{className:'tiles'},T('Onda',L.num(o.sea.wave)+' m',`periodo ${L.num(o.sea.period,0)} s`),T('Raffiche',L.num(o.sea.gust,0)+' nodi','da '+L.dir(o.sea.wdir)),T('Acqua',o.sea.temp==null?'–':L.num(o.sea.temp)+' °C'),T('Pressione',L.num(o.sea.press,0)+' hPa'),o.sea.fish!=null&&T('Pescosità stimata',o.sea.fish+' su 100'))),
    !a&&(o.wn||o.wmax||o.wlong)&&h('section',{},h('h2',{},'I tuffi'),h('dl',{className:'tiles'},o.wn&&T('Tuffi',o.wn),o.wmax&&T('Più profondo',L.num(+o.wmax)+' m'),o.wlong&&T('Più lungo',L.mmss(+o.wlong)))),
    a&&h('section',{},h('h2',{},'Tuffi dall’orologio'),h('dl',{className:'tiles'},T('Tuffi',a.n,'oltre 1 metro'),T('Più profondo',L.num(a.max)+' m'),T('Più lungo',L.mmss(a.long)),T('Durata media',L.mmss(a.avg))),
      a.withRest>0&&h('p',{className:a.short?'warn':'',style:'margin-top:10px'},a.short?`Recuperi durati meno del doppio del tuffo: ${a.short} su ${a.withRest}. Allunga le pause in superficie.`:'Tutti i recuperi sono durati almeno il doppio del tuffo.'),
      h('details',{},h('summary',{},'Vedi ogni tuffo'),h('table',{},h('thead',{},h('tr',{},['Tuffo','Profondità','Durata','Recupero'].map(x=>h('th',{scope:'col'},x)))),h('tbody',{},o.dips.map((d,i)=>h('tr',{},[i+1,L.num(d.max)+' m',L.mmss(d.dur),d.rest==null?'–':L.mmss(d.rest)].map(x=>h('td',{},x)))))))),
    (o.vis||o.gear||o.notes)&&h('section',{},h('h2',{},'Note'),o.vis&&h('p',{},`Visibilità: ${L.num(+o.vis,0)} m`),o.gear&&h('p',{},'Attrezzatura: '+o.gear),o.notes&&h('p',{style:'white-space:pre-wrap;overflow-wrap:anywhere'},o.notes)),
    h('div',{className:'row',style:'margin-top:24px'},h('button',{onclick:()=>location.hash='modifica/'+o.id},'Modifica'),h('button',{className:'danger',onclick:async()=>{if(confirm('Eliminare questa uscita e le sue foto? Non si può annullare.')){const l=await trips.get(o.id);await trips.del(o.id);G.removed(l||o);G.sync();location.hash='profilo'}}},'Elimina'))].filter(Boolean));
}

/* ---------- APNEA ---------- */
async function pageApnea(){
  const all=await trips.all();if(cur()!=='apnea')return;
  const res=h('p',{style:'font:400 22px var(--num)'}),ul=(...x)=>h('ul',{className:'plain'},x.map(y=>h('li',{},y)));
  const calc=v=>res.textContent=`Tuffo di ${L.mmss(v)}, recupero di almeno ${L.mmss(v*2)}`;calc(60);
  view.replaceChildren(...meHead(all,'apnea'),h('h2',{style:'margin-top:0'},'Migliorare l’apnea'),h('p',{},'Consigli di base scritti da non esperti. Non sostituiscono un corso con istruttore né il parere medico.'),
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
  const ul=(...x)=>h('ul',{className:'plain'},x.map(y=>h('li',{},y))),spot=spotOf(st.spot);
  const y=scrollY,same=view.dataset.page==='regole';
  view.replaceChildren(h('h1',{},'Regole'),
    ...chips(),boxVerifica(spot),abroad(spot)?h('div',{className:'ban'},h('h3',{},'Sei fuori dall’Italia'),h('p',{style:'margin:0'},`Le regole scritte qui sotto sono italiane e qui non valgono. Per ${spot.n} chiedile con la verifica: possono servire licenze o assicurazioni diverse. In tutta l’Unione europea il numero di emergenza è il `,h('a',{href:'tel:112'},'112'),'.')):'',
    spot.ban?h('div',{className:'ban'},h('h3',{},'Zona con divieti fissi'),h('p',{style:'margin:0'},spot.ban)):loose(spot)&&!abroad(spot)?h('p',{},'Per questa zona non ho raccolto i divieti fissi: chiedili con la verifica.'):'',
    h('h2',{},'Dove controllare'),h('ul',{className:'plain'},FONTI.map(([n,u])=>h('li',{},A(u,n)))),h('h2',{},'Regole che valgono sempre'),h('p',{},'Un promemoria raccolto a dicembre 2026. Possono cambiare: in caso di dubbio contano le fonti ufficiali.'),h('h2',{},'Aree protette'),
    h('div',{className:'ban'},h('h3',{},'Cinque Terre'),ul('Pesca subacquea vietata in tutta l’Area Marina Protetta.','Con la canna serve l’autorizzazione. Chi non è residente può pescare solo da terra e solo in zona C.','Limite 2026 con autorizzazione: 2 kg a persona o 3 kg per barca. Per il 2027 controlla il nuovo disciplinare.','Per “residenti” si intende Riomaggiore, Vernazza, Monterosso e Levanto.'),h('p',{style:'margin-top:8px'},A('https://www.parconazionale5terre.it/pagina.php?id=334','Domande frequenti del Parco'))),
    h('div',{className:'ban'},h('h3',{},'Porto Venere, Palmaria, Tino e Tinetto'),ul('Nell’Area di Tutela Marina la pesca subacquea è vietata. Le deroghe sono solo per residenti nel Comune di Porto Venere, con autorizzazione e in un tratto preciso.','Con la canna: da terra solo sulla Palmaria, massimo due attrezzi e 2 kg a persona, con autorizzazione.','Vietati cernie, corvine, musdee e crostacei.'),h('p',{style:'margin-top:8px'},A('http://www.parconaturaleportovenere.it/wp-content/uploads/2016/08/Delibera-Regolamento-2013.pdf','Regolamento del 2013'),': verifica se è stato aggiornato.')),
    h('h2',{},'Pesca subacquea'),ul('Solo in apnea e solo dall’alba al tramonto.','Bandiera rossa con diagonale bianca, e tu entro 50 metri dalla bandiera.','Almeno 500 metri dalle spiagge frequentate da bagnanti.','Almeno 100 metri da navi ancorate, impianti di pesca e reti da posta. Mai nelle zone di transito dei porti.','Fucile carico solo in immersione.','Niente crostacei e molluschi, tranne polpi, seppie e calamari.'),
    h('h2',{},'Quantità e taglie'),ul('5 kg al giorno a testa, salvo un singolo pesce più pesante.','Una sola cernia al giorno a testa.','È vietato vendere il pescato.','Taglie minime di esempio: spigola 25 cm, orata 20, sarago maggiore 23, cernia 45.'),h('p',{},A('https://www.masaf.gov.it/flex/cm/pages/ServeAttachment.php/L/IT/D/f%252F5%252F0%252FD.d677d84858d835447bfd/P/BLOB%3AID%3D190/E/pdf?mode=download','Guida ministeriale'),' (2012).'),
    h('h2',{},'Documenti'),h('p',{},'Tesserino, RecFishing e autorizzazioni sono nel tuo profilo, alla voce ',h('a',{href:'#permessi'},'Permessi'),', con le scadenze.'),ul('Tonno rosso, pesce spada, lampuga e alalunga vanno dichiarati su RecFishing entro le 23:59 del giorno di cattura, anche se rilasciati.','La licenza regionale di pesca è per fiumi e laghi, non per il mare.'),
    h('h2',{},'Emergenza in mare'),h('p',{},'Guardia Costiera: ',h('a',{href:'tel:1530'},'1530'),'. Emergenze: ',h('a',{href:'tel:112'},'112'),'.'));
  view.dataset.page='regole';if(same)scrollTo(0,y);view.querySelector('.zones [aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
}

/* ---------- PERMESSI ---------- */
let dbd; // archivio separato, così le uscite non vengono mai toccate
const docs=async(mode,fn)=>{const d=await(dbd||(dbd=new Promise((ok,no)=>{const r=indexedDB.open('deepfishing-docs',1);r.onupgradeneeded=()=>r.result.createObjectStore('docs',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>{dbd=null;no(r.error)}})));return new Promise((ok,no)=>{const t=d.transaction('docs',mode),q=fn(t.objectStore('docs'));t.oncomplete=()=>ok(q&&q.result);t.onerror=t.onabort=()=>no(t.error)})};
const wanted=()=>{const p=prof(),z=[p.zone,st.spot],v=ls.get('permits',{});return L.PERMITS.filter(d=>d.spot?(v[d.id]?.have||(z.includes(d.spot)&&!(d.id==='cinqueterre'&&st.mode==='sub'))):d.need(p))};
const badPermits=()=>{const v=ls.get('permits',{}),t=L.day(now());return wanted().filter(d=>L.permitState(d,v[d.id],t).lv)};
/* Uscite per tarare le stime: solo i campi elencati, mai nome, luogo preciso, foto, commenti o documenti */
async function shareTrips(a){
  let who=ls.get('who');if(!who){who=uid();ls.set('who',who)}
  const keep=['id','date','start','end','type','spot','vis','gear','catches','sea','dips','wn','wmax','wlong'];
  const list=a.map(o=>({...Object.fromEntries(keep.filter(k=>o[k]!=null&&o[k]!=='').map(k=>[k,o[k]])),at:(z=>z&&[z.lat,z.lon])(tripSpot(o))}));
  await giveFile(new File([JSON.stringify({app:'deepfishing',kind:'uscite',v:1,who,trips:list})],`uscite-${who.slice(-4)}-${L.day(now())}.txt`,{type:'text/plain'}));
}
async function giveFile(f){
  if(navigator.canShare?.({files:[f]})&&matchMedia('(pointer:coarse)').matches){try{await navigator.share({files:[f]});return}catch(e){if(e.name==='AbortError')return}}
  const u=URL.createObjectURL(f);h('a',{href:u,download:f.name}).click();setTimeout(()=>URL.revokeObjectURL(u),60000);
}
const toURL=f=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(f)});
async function pagePermessi(){
  const saved=Object.fromEntries((await docs('readonly',s=>s.getAll())).map(x=>[x.id,x])),all=await trips.all();if(cur()!=='permessi')return;
  const vals=ls.get('permits',{}),today=L.day(now()),want=wanted();
  const set=(id,o)=>{const v=ls.get('permits',{});v[id]={...v[id],...o};if(!ls.set('permits',v))toast('Non riesco a salvare.');pagePermessi()};
  const card=d=>{const v=vals[d.id]||{},s=L.permitState(d,v,today),doc=saved[d.id];
    const up=h('input',{type:'file',accept:'image/*,application/pdf',hidden:true,onchange:async e=>{const f=e.target.files[0];if(!f)return;
      try{if(f.size>15e6)throw Error('Il file supera 15 MB.');const data=await loading('Carico il documento…',f.type==='application/pdf'?toURL(f):shrink(f,2000));await docs('readwrite',x=>x.put({id:d.id,name:f.name,pdf:f.type==='application/pdf',data}));set(d.id,{have:true});toast('Documento salvato su questo telefono.')}catch(x){toast(x.message?.includes('15 MB')?x.message:'Non riesco a leggere il file. Usa una foto o un PDF.')}}});
    return h('section',{className:'verdict'},h('h2',{style:'margin:0'},d.n),h('p',{className:'v '+CLS[s.lv],style:'font-weight:700'},want.includes(d)||v.have?s.t:'Serve solo in quella zona'),h('p',{},d.who),h('p',{className:'dim'},d.info),
      !d.once&&h('label',{},'Scade il',h('input',{type:'date',value:v.exp||'',onchange:e=>set(d.id,e.target.value?{exp:e.target.value,have:true}:{exp:''})})),
      d.id==='tess'&&!v.exp&&h('p',{className:'small'},'Se non trovi la scadenza, conta un anno dal rilascio.'),
      doc&&(doc.pdf?h('p',{},h('button',{onclick:async()=>giveFile(new File([await(await fetch(doc.data)).blob()],doc.name,{type:'application/pdf'}))},'Apri il PDF')):h('img',{src:doc.data,alt:'Documento: '+d.n,style:'width:100%;border-radius:8px;margin-bottom:10px'})),
      h('div',{className:'row'},!(v.have&&s.lv===0)&&h('a',{className:'btn primary',href:d.url,target:'_blank',rel:'noopener'},d.go),
        h('button',{onclick:()=>up.click()},doc?'Cambia documento':'Carica il documento'),
        d.once&&!v.have&&h('button',{onclick:()=>set(d.id,{have:true})},'L’ho già fatta'),
        v.exp&&v.exp>=today&&h('button',{onclick:()=>giveFile(new File([L.ics(d.n,v.exp)],`scadenza-${d.id}.ics`,{type:'text/calendar'}))},'Promemoria nel calendario'),
        (v.have||doc)&&h('button',{className:'danger',onclick:async()=>{if(!confirm(`Togliere “${d.n}” e il documento salvato?`))return;await docs('readwrite',x=>x.delete(d.id));const o=ls.get('permits',{});delete o[d.id];ls.set('permits',o);pagePermessi()}},'Togli')),up,
      d.src&&h('p',{className:'small',style:'margin:10px 0 0'},A(d.src,'Informazioni ufficiali')))};
  const y=scrollY,same=view.dataset.page==='permessi';
  view.replaceChildren(...meHead(all,'permessi'),h('p',{},'Salva qui documenti e scadenze. Dal trentesimo giorno prima della scadenza compare un pallino sull’icona Profilo.'),h('p',{className:'dim small'},'Un avviso ad app chiusa non è ancora possibile. Il promemoria nel calendario suona 30 e 7 giorni prima.'),...[...want,...L.PERMITS.filter(d=>!want.includes(d))].map(card));
  view.dataset.page='permessi';if(same)scrollTo(0,y);dots();
}

/* ---------- PROFILO ---------- */
function pageProfilo(){
  const first=!ready(),p=prof(),F={},lev=['','Mai provato','Principiante','Qualche anno','Esperto'];
  const I=(k,l,el)=>{F[k]=el;return h('label',{},l,el)},pick=(k,a)=>h('select',{},a.map(x=>opt(x,x||'Scegli',p[k]||''))),sel=k=>pick(k,lev);
  const file=h('input',{type:'file',accept:'.json,application/json',hidden:true,onchange:e=>restore(e.target)});
  const zone=h('select',{required:true},opt('','Scegli',p.zone||''),zoneOpts(p.zone));
  let av=ls.get('avatar');const fbox=h('div',{className:'row pick'}),fin=h('input',{type:'file',accept:'image/*',hidden:true,id:'avin',onchange:async e=>{const f=e.target.files[0];e.target.value='';if(f)try{av=await square(f);drawF()}catch{toast('Questa foto non si può leggere.')}}});
  const drawF=()=>fbox.replaceChildren(...[face(av,p.name||'?','big'),h('button',{type:'button',onclick:()=>fin.click()},av?'Cambia foto':'Scegli una foto'),av&&h('button',{type:'button',onclick:()=>{av=null;drawF()}},'Togli')].filter(Boolean));drawF();
  const color=h('input',{type:'hidden',value:p.color||'mare'}),dyes=h('div',{className:'dyes',role:'group','aria-label':'Colore del profilo'},TINTE.map(([k,n,c])=>h('button',{type:'button','aria-label':n,title:n,style:'background:'+c,'aria-pressed':String(color.value===k),onclick:e=>{color.value=k;dyes.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===e.currentTarget)))}})));
  const oldW=p.watch&&!WATCHES.includes(p.watch);
  const watch=h('select',{},['',...WATCHES].map(x=>opt(x,x||'Scegli',oldW?(/nepto/i.test(p.watch)?'Cressi Nepto':'Altro'):p.watch||'')));
  const model=h('input',{value:p.model||(oldW?p.watch:''),maxLength:60,autocomplete:'off'});
  view.replaceChildren(...[h('h1',{},first?'Partiamo da te':'Modifica profilo'),h('p',{},first?'Bastano nome e zona. Il resto puoi completarlo quando vuoi.':'In futuro servirà a dare contesto ai consigli dell’AI.'),h('p',{className:'dim small'},G.on()?'Il profilo resta su questo telefono. Se entri in un gruppo, gli altri vedono solo nome e foto profilo.':'Il profilo resta su questo telefono.'),
    h('form',{onsubmit:e=>{e.preventDefault();const o={};for(const k in F)o[k]=F[k].value.trim();if(!o.name){toast('Scrivi il tuo nome.');return F.name.focus()}
        if(!ls.set('profile',o))return toast('Non riesco a salvare il profilo.');
        if(av!==ls.get('avatar')){if(!ls.set('avatar',av))return toast('Non c’è spazio per la foto profilo.');ls.set('avatarAt',Date.now())}G.sync();
        if(o.zone!==p.zone){st.spot=o.zone;ls.set('spot',o.zone)}if(o.type&&o.type!==p.type&&o.type!=='entrambe'){st.mode=o.type;ls.set('mode',o.type)}
        toast('Profilo salvato.');location.hash=first?'mare':'profilo'}},
      h('div',{className:'style'},h('h2',{style:'margin-top:8px'},'Il tuo stile'),fbox,fin,h('p',{className:'dim small'},'Foto e colore sono facoltativi.'),(F.color=color,color),dyes,I('motto','La tua frase (facoltativa)',h('input',{value:p.motto||'',maxLength:80,autocomplete:'off',placeholder:'Es. Un giorno la prendo, quella spigola'}))),h('h2',{},'I tuoi dati'),
      I('name','Nome',h('input',{required:true,value:p.name||'',autocomplete:'given-name'})),
      I('zone','Zona di pesca',zone),h('p',{className:'dim small'},'Il tratto di costa in cui vai di solito. Il luogo preciso lo scrivi ogni volta che registri un’uscita.'),
      I('type','Che pesca fai',h('select',{},[['','Scegli'],['sub','Subacquea'],['canna','Con la canna'],['entrambe','Tutte e due']].map(([k,n])=>opt(k,n,p.type||'')))),
      I('boat','Peschi anche dalla barca?',pick('boat',['','No','Sì'])),
      I('watch','Orologio subacqueo',watch),I('model','Modello (facoltativo)',model),
      I('age','Età',h('input',{type:'number',inputMode:'numeric',min:1,max:120,value:p.age||''})),
      I('sub','Esperienza nella pesca subacquea',sel('sub')),I('canna','Esperienza con la canna',sel('canna')),
      I('course','Corso di apnea',pick('course',['','No','Sì, base','Sì, avanzato'])),
      I('depth','Profondità in cui stai a tuo agio, metri',h('input',{type:'number',inputMode:'numeric',min:0,max:100,value:p.depth||''})),
      I('habits','Abitudini: quando esci, con chi, quanto spesso',h('textarea',{value:p.habits||''})),I('goals','Passioni e obiettivi',h('textarea',{value:p.goals||''})),h('button',{className:'primary'},first?'Salva e inizia':'Salva il profilo')),
    first?h('p',{style:'margin-top:24px'},'Hai già usato l’app su un altro telefono? ',h('button',{onclick:()=>file.click()},'Ripristina una copia')):[
    h('h2',{},'Copia di sicurezza'),h('p',{},'Se cancelli l’app o i dati di Safari, perdi tutto. Salva ogni tanto una copia su File o iCloud. Contiene anche foto, profilo, permessi e accesso al gruppo: non mandarla ad altri.'),
    h('div',{className:'row'},h('button',{onclick:backup},'Salva una copia'),h('button',{onclick:()=>file.click()},'Ripristina una copia'))],file].flat());
  if(first)view.querySelector('form').lastElementChild.before(view.querySelector('.style')); // prima nome e zona
}
async function backup(){
  const d=JSON.stringify({app:'deepfishing',v:1,profile:prof(),avatar:ls.get('avatar'),spots:mine(),permits:ls.get('permits',{}),group:G.group()?{group:ls.get('group'),gauth:{uid:G.auth().uid,rt:G.auth().rt}}:undefined,docs:await docs('readonly',s=>s.getAll()),trips:await trips.all()});
  await giveFile(new File([d],`deepfishing-${L.day(now())}.json`,{type:'application/json'}));
}
async function restore(inp){
  const f=inp.files[0];inp.value='';if(!f)return;
  try{
    const d=JSON.parse(await f.text());if(d.app!=='deepfishing'||d.kind||!Array.isArray(d.trips))throw 0;
    const good=d.trips.filter(t=>t&&typeof t.id==='string'&&/^[a-z0-9]+$/.test(t.id)&&/^\d{4}-\d\d-\d\d$/.test(t.date));
    if(!confirm(`Ripristinare ${good.length} uscite e il profilo? Le uscite già presenti in entrambe le copie verranno sostituite.`))return;
    for(const t of good)await trips.put({...t,catches:Array.isArray(t.catches)?t.catches:[],dips:Array.isArray(t.dips)?t.dips:undefined,photos:(Array.isArray(t.photos)?t.photos:[]).filter(p=>typeof p==='string'&&p.startsWith('data:image/'))});
    if(Array.isArray(d.spots))ls.set('spots',d.spots.filter(x=>x&&x.id&&isFinite(x.lat)&&isFinite(x.lon)).slice(0,6));
    if(d.permits&&typeof d.permits==='object')ls.set('permits',d.permits);
    for(const x of Array.isArray(d.docs)?d.docs:[])if(x&&x.id&&/^data:(image\/|application\/pdf)/.test(x.data))await docs('readwrite',s=>s.put(x));
    if(d.profile&&typeof d.profile==='object'){ls.set('profile',d.profile);if(typeof d.avatar==='string'&&/^data:image\/jpeg;base64,/.test(d.avatar)){ls.set('avatar',d.avatar);ls.set('avatarAt',Date.now())}}
    if(G.on()&&!G.group()&&/^[A-Z2-9]{10}$/.test(d.group?.group?.id)&&typeof d.group.gauth?.rt==='string'){ls.set('gauth',d.group.gauth);ls.set('group',d.group.group)}
    toast('Copia ripristinata.');G.sync();fixZone();st.spot=spotOf(prof().zone)?prof().zone:st.spot;go();
  }catch{toast('Questo file non è una copia di Deep Fishing valida.')}
}

/* ---------- navigazione ---------- */
let leave=null,last=location.hash;
const parts=()=>(location.hash.slice(1)||'mare').split('/'),cur=()=>parts()[0];
const P={mare:()=>pageMare(),nuova:()=>pageForm(),modifica:pageForm,gruppo:pageGruppo,uscita:pageUscita,permessi:pagePermessi,apnea:pageApnea,regole:pageRegole,profilo:pageMe,dati:pageProfilo};
const bar=$('#bar');
async function go(){dots();
  $('#tell').open&&$('#tell').close();
  if(leave&&location.hash!==last){if(!leave()){history.replaceState(null,'',last||'#mare');return}leave=null}
  if(cur()==='uscite'||!ready()&&cur()!=='profilo')history.replaceState(null,'','#profilo');bar.hidden=!ready();
  last=location.hash;const[k,id]=parts(),tab=['modifica','uscita','dati','permessi','apnea'].includes(k)?'profilo':P[k]?k:'mare';
  document.querySelectorAll('#bar a').forEach(a=>a.hash==='#'+tab?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  view.dataset.page='';scrollTo(0,0);
  try{await (P[k]||P.mare)(id)}catch(e){console.error(e);view.replaceChildren(h('h1',{},'Qualcosa non va'),h('p',{},'Non riesco ad aprire questa pagina. Se stai usando la navigazione privata, prova in una finestra normale.'),h('button',{onclick:go},'Riprova'))}
}
$('#bar a[href="#gruppo"]').hidden=!G.on();
document.addEventListener('gsync',async()=>{const e=$('#gst');if(!e||cur()!=='uscita')return;const o=await trips.get(parts()[1]);if(o?.share&&o.sent===G.mark(o))e.textContent=o.only?'Il gruppo vede solo la foto.':'Condivisa con il gruppo.'});
addEventListener('online',()=>G.sync());
addEventListener('hashchange',go);go();G.sync();avvisi();dots();
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;G.sync();if(cur()==='mare')pageMare()});
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{});
