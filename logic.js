'use strict';
/* Regole e calcoli, senza interfaccia: così si possono provare da soli. */
const L=(()=>{
const TZ='Europe/Rome';
const SPOTS=[
 {id:'lerici',n:'Lerici e Tellaro',lat:44.05,lon:9.90},
 {id:'portovenere',n:'Porto Venere',lat:44.03,lon:9.80,ban:'Nell’Area di Tutela Marina (Palmaria sud-ovest, Tino, Tinetto) la pesca subacquea è vietata, salvo deroghe con autorizzazione per i residenti nel Comune di Porto Venere. Anche per la canna ci sono limiti: controlla la pagina Regole.'},
 {id:'cinqueterre',n:'Cinque Terre',noSub:true,lat:44.11,lon:9.69,ban:'La pesca subacquea è vietata in tutta l’Area Marina Protetta. Con la canna serve l’autorizzazione del Parco e cambia in base a zona e residenza.'},
 {id:'levanto',n:'Levanto e Bonassola',lat:44.15,lon:9.57,ban:'Una parte del mare di Levanto, verso Punta Mesco, è dentro l’Area Marina Protetta: lì la pesca subacquea è vietata. Controlla i confini sulla mappa del Parco.'},
 {id:'moneglia',n:'Deiva e Moneglia',lat:44.21,lon:9.48},
 {id:'sestri',n:'Sestri Levante',lat:44.25,lon:9.37}];
// Taglie minime in cm dalla guida ministeriale (2012)
const SPECIES={'Spigola':25,'Orata':20,'Sarago maggiore':23,'Sarago fasciato':18,'Sarago pizzuto':18,'Cefalo':20,'Mormora':20,'Pagello fragolino':15,'Pagro':18,'Cernia':45,'Triglia':11,'Sgombro':18,'Palamita':25,'Sugarello':15,'Alletterato':30,'Dentice':0,'Ricciola':0,'Barracuda':0,'Occhiata':0,'Salpa':0,'Corvina':0,'Polpo':0,'Seppia':0,'Calamaro':0,'Lampuga':0,'Alalunga':40,'Tonno rosso':115,'Pesce spada':140,'Altro':0};
const RECF=['Tonno rosso','Pesce spada','Lampuga','Alalunga'];
const DIR=['N','NE','E','SE','S','SO','O','NO'];
const dir=d=>d==null?'–':DIR[Math.round(d/45)%8];
const p2=n=>String(n).padStart(2,'0');
const fmtD=new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'});
const fmtH=new Intl.DateTimeFormat('en-GB',{timeZone:TZ,hour:'2-digit',minute:'2-digit',hour12:false});
const day=t=>fmtD.format(t*1000), hm=t=>fmtH.format(t*1000), hour=t=>+hm(t).slice(0,2);
const num=(v,d=1)=>v==null||!isFinite(v)?'–':v.toLocaleString('it-IT',{minimumFractionDigits:d,maximumFractionDigits:d});

function merge(wx,sea){
  const s=new Map(sea.hourly.time.map((t,i)=>[t,i]));
  const rows=wx.hourly.time.map((t,i)=>{const r={t,day:day(t),h:hour(t)};
    for(const k in wx.hourly)if(k!=='time')r[k]=wx.hourly[k][i];
    const j=s.get(t);for(const k in sea.hourly)if(k!=='time')r[k]=j==null?null:sea.hourly[k][j];
    return r});
  const sun={};wx.daily.sunrise.forEach((x,i)=>sun[day(x)]={rise:x,set:wx.daily.sunset[i]});
  return {rows,sun};
}
function moon(t){ // età della luna in giorni, precisione di circa mezza giornata
  const S=29.530588853,a=(((t-947182440)/86400)%S+S)%S;
  const N=['Luna nuova','Luna crescente','Primo quarto','Gibbosa crescente','Luna piena','Gibbosa calante','Ultimo quarto','Luna calante'];
  return {name:N[Math.round(a/S*8)%8],light:Math.round((1-Math.cos(2*Math.PI*a/S))/2*100)};
}
/* Soglie prudenti scelte da noi: vanno tarate con le uscite reali. */
const LIM={sub:{wave:[.5,1],gust:[12,18]},canna:{wave:[1,1.5],gust:[17,25]}};
function judge(r,mode,rows,sun){
  const l=LIM[mode],why=[];let lv=0;const up=(n,s)=>{lv=Math.max(lv,n);why.push(s)};
  if(!r||r.wave_height==null||r.wind_gusts_10m==null)return{lv:-1,why:['Mancano i dati su onde o vento per quest’ora.']};
  const w=r.wave_height,g=r.wind_gusts_10m;
  if(w>l.wave[1])up(2,`Onda di ${num(w)} m: troppo mare`);else if(w>l.wave[0])up(1,`Onda di ${num(w)} m`);else why.push(`Onda bassa, ${num(w)} m`);
  if(g>l.gust[1])up(2,`Raffiche a ${num(g,0)} nodi`);else if(g>l.gust[0])up(1,`Raffiche a ${num(g,0)} nodi`);else why.push(`Raffiche fino a ${num(g,0)} nodi`);
  if(w>.4&&r.wave_period>=8)up(1,`Periodo lungo (${num(r.wave_period,0)} s): risacca forte vicino agli scogli`);
  if(r.weather_code>=95)up(2,'Temporali: resta a terra');
  else if(r.weather_code===45||r.weather_code===48)up(1,'Nebbia: le barche ti vedono poco');
  const prev=rows.filter(x=>x.t<r.t&&x.t>=r.t-86400);
  const pw=Math.max(...prev.map(x=>x.wave_height??0),0);
  if(pw>w+.4)up(Math.max(lv,1),`Nelle 24 ore prima l’onda era arrivata a ${num(pw)} m: possibile acqua torbida`);
  const rain=rows.filter(x=>x.t<=r.t&&x.t>r.t-172800).reduce((a,x)=>a+(x.precipitation||0),0);
  if(rain>10)up(Math.max(lv,1),`${num(rain,0)} mm di pioggia in 48 ore: acqua sporca vicino alle foci`);
  const s=sun[r.day];
  if(mode==='sub'&&s&&(r.t<s.rise||r.t+3600>s.set))up(2,'La pesca subacquea è vietata dal tramonto all’alba');
  return{lv,why};
}
function best(rows,d,mode,sun,from=0){ // finestra più lunga di ore favorevoli
  let b=null,c=null;
  for(const r of rows.filter(x=>x.day===d&&x.t+3600>from)){
    if((mode==='sub'||(r.h>=5&&r.h<=22))&&judge(r,mode,rows,sun).lv===0){c=c?{a:c.a,z:r.t+3600}:{a:r.t,z:r.t+3600};if(!b||c.z-c.a>b.z-b.a)b=c}else c=null;
  }
  return b;
}
function checks(o){
  const w=[],c=o.catches||[],kg=c.reduce((a,x)=>a+(+x.kg||0),0),n=c.reduce((a,x)=>a+(+x.n||0),0);
  if(kg>5&&n>1)w.push(`${num(kg)} kg in totale: il limite generale è 5 kg al giorno a testa, salvo un singolo pesce più pesante.`);
  if(c.filter(x=>x.sp==='Cernia').reduce((a,x)=>a+(+x.n||0),0)>1)w.push('Più di una cernia: il limite è una al giorno a testa.');
  for(const x of c)if(SPECIES[x.sp]&&+x.cm&&+x.cm<SPECIES[x.sp])w.push(`${x.sp} di ${x.cm} cm: la taglia minima indicata è ${SPECIES[x.sp]} cm.`);
  if(c.some(x=>RECF.includes(x.sp)))w.push('Questa specie va dichiarata nell’app ufficiale RecFishing entro le 23:59 del giorno di cattura.');
  if(o.type==='sub'&&(o.spot==='cinqueterre'||o.spot==='portovenere'))w.push('In questa zona ci sono aree dove la pesca subacquea è vietata.');
  return w;
}
/* Pescosità: stima per specie. Stagione, stato del mare e luce vengono dalle fonti citate nell'app;
   i numeri che li traducono sono nostri e vanno corretti con le uscite registrate. */
const FISH=[
 {n:'Spigola',md:'sub canna',m:[.85,.75,.7,.7,.6,.4,.3,.3,.7,.95,1,.9],sea:[.2,.45,.9,1],lt:[1,.45,.8],lowP:1},
 {n:'Sarago',md:'sub canna',m:[.8,.8,.8,.75,.7,.65,.6,.6,.75,.85,.85,.8],sea:[.4,.6,1,1],lt:[1,.65,.6],lowP:1},
 {n:'Orata',md:'sub canna',m:[.25,.25,.5,.8,.9,.9,.8,.75,.8,.85,1,.5],sea:[.9,.9,.4,.6],lt:[1,.65,.7]},
 {n:'Dentice',md:'sub',m:[.2,.25,.7,.9,.95,.85,.6,.6,.75,.7,.5,.25],sea:[.5,.8,.9,.7],lt:[1,.6,.2]},
 {n:'Calamaro',eye:1,md:'canna',m:[1,.8,.6,.3,.1,.1,.1,.1,.4,.75,1,1],sea:[1,.8,.2,.15],lt:[1,.15,.85]},
 {n:'Seppia',eye:1,md:'sub canna',m:[.3,.5,.9,1,.95,.7,.3,.25,.5,.65,.6,.4],sea:[1,.8,.2,.15],lt:[.9,.75,.8]},
 {n:'Polpo',eye:1,md:'sub canna',m:[.35,.3,.3,.4,.5,.7,.85,.9,.95,.85,.6,.45],sea:[1,.8,.3,.3],lt:[.9,.75,.8]}];
const SEAS=['mare calmo','mare poco mosso','mare mosso','mare in scaduta'],LIGHT=['cambio di luce','pieno giorno','notte'];
function fish(r,mode,rows,sun){
  const s=sun[r.day];if(r.wave_height==null||!s)return null;
  const w=r.wave_height,pw=Math.max(0,...rows.filter(x=>x.t<r.t&&x.t>=r.t-129600).map(x=>x.wave_height??0));
  const sea=pw>=.8&&pw>w+.4?3:w>.6?2:w>.3?1:0;
  const c=r.t+1800,lt=Math.min(Math.abs(c-s.rise),Math.abs(c-s.set))<=5400?0:c>s.rise&&c<s.set?1:2;
  if(mode==='sub'&&(r.t<s.rise||r.t+3600>s.set))return null;
  const old=rows.find(x=>x.t===r.t-21600),fall=old&&r.pressure_msl!=null&&old.pressure_msl!=null&&r.pressure_msl-old.pressure_msl<=-3;
  const mo=+r.day.slice(5,7)-1;
  const list=FISH.filter(f=>f.md.includes(mode)).map(f=>{
    const q=Math.min(1,f.sea[sea]+(fall&&f.lowP?.15:0)),a=f.m[mo],why=[a>=.8?'è la sua stagione':a>=.5?'stagione discreta':'fuori stagione'];
    if(q>=.8)why.push(SEAS[sea]+' favorevole');else if(q<=.45)why.push(SEAS[sea]+' poco adatto');
    if(f.lt[lt]>=.8)why.push(lt?'attivo di notte':'attivo al cambio di luce');
    const cut=f.eye&&(q<=.3||f.lt[lt]<=.3)?.5:1; // cacciano a vista: con acqua torbida, o alla luce sbagliata, la stima si dimezza
    return{n:f.n,score:Math.round(100*a*cut*(.3+.7*(.6*q+.4*f.lt[lt]))),why:why.join(', ')}}).sort((a,b)=>b.score-a.score);
  const score=Math.round(list[0].score*.5+list[1].score*.3+list[2].score*.2);
  return{score,label:score>=65?'Alta':score>=45?'Buona':score>=30?'Media':'Bassa',sea:SEAS[sea],light:LIGHT[lt],list};
}
function fishHours(rows,d,mode,sun,from=0){ // ora con la stima più alta tra quelle che restano
  let b=null;for(const r of rows.filter(x=>x.day===d&&x.t+3600>from)){const f=fish(r,mode,rows,sun);if(f&&(!b||f.score>b.score))b={t:r.t,score:f.score,label:f.label}}return b;
}
const addDays=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*864e5).toISOString().slice(0,10);
const daysTo=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/864e5);
function km(a,b,c,d){const R=Math.PI/180,x=(d-b)*R*Math.cos((a+c)/2*R),y=(c-a)*R;return 6371*Math.hypot(x,y)}
/* Permessi. years=1: vale un anno dal rilascio */
const PERMITS=[
 {id:'rec',n:'Registrazione RecFishing',who:'Obbligatoria sopra i 16 anni se peschi in apnea o dalla barca.',info:'Gratuita e immediata. L’app ti dà un codice: serve per chiedere il tesserino, quindi parti da qui.',go:'Scarica RecFishing',url:'https://apps.apple.com/it/app/recfishing/id6746253374',src:'https://www.guardiacostiera.gov.it/portale/app-recfishing',once:true,need:p=>p.type!=='canna'||p.boat==='Sì'},
 {id:'tess',n:'Tesserino di pesca in mare',who:'Serve a chiunque peschi in mare, con la canna o in apnea.',info:'Gratuito e immediato. Si fa online sul portale SIAN con SPID, CIE o CNS. Vale un anno, poi si rifà.',go:'Vai al portale SIAN',url:'https://www.sian.it/portale/servizi/comunicazione-pesca-sportiva-1',src:'https://www.guardiacostiera.gov.it/portale/comunicazione-di-pesca-sportiva-e-ricreativa',need:()=>true},
 {id:'cinqueterre',n:'Autorizzazione Cinque Terre',who:'Solo se peschi con la canna nell’Area Marina Protetta. La pesca subacquea lì è vietata.',info:'Annuale, si chiede online al Parco. Informazioni: 0187 762643, da lunedì a venerdì, ore 9–12.',go:'Chiedi l’autorizzazione',url:'https://cinqueterre.macisteweb.com/autorizzazioni',spot:'cinqueterre'},
 {id:'portovenere',n:'Autorizzazione Porto Venere',who:'Solo se peschi nell’Area di Tutela Marina: Palmaria, Tino e Tinetto.',info:'Vale per l’anno richiesto. Nel modulo 2026: 75 € più due marche da bollo da 16 €.',go:'Apri i moduli del Parco',url:'https://www.parconaturaleportovenere.it/modulistica-2/',spot:'portovenere'}];
function permitState(def,v,today){ // v: {have,exp}
  if(!v||!v.have)return{lv:2,t:'Non inserito'};
  if(def.once)return{lv:0,t:'Fatta'};
  if(!v.exp)return{lv:1,t:'Manca la scadenza'};
  const n=daysTo(today,v.exp),d=v.exp.split('-').reverse().join('/');
  return n<0?{lv:2,t:'Scaduto il '+d}:n<=30?{lv:1,t:n?`Scade tra ${n} ${n===1?'giorno':'giorni'}, il ${d}`:'Scade oggi'}:{lv:0,t:'Valido fino al '+d};
}
function ics(name,exp){
  const c=d=>d.replaceAll('-',''),e=x=>x.replace(/([,;\\])/g,'\\$1');
  return['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Deep Fishing//IT','BEGIN:VEVENT',`UID:${c(exp)}-${name.replace(/\W/g,'')}@deepfishing`,'DTSTAMP:'+new Date().toISOString().replace(/[-:]|\.\d+/g,''),'DTSTART;VALUE=DATE:'+c(exp),'DTEND;VALUE=DATE:'+c(addDays(exp,1)),'SUMMARY:'+e('Scade: '+name),
   ...[30,7].flatMap(n=>['BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+e(`${name}: scade tra ${n} giorni`),`TRIGGER:-P${n}D`,'END:VALARM']),'END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
/* UDDF: formato standard dei computer subacquei. Profondità in metri, tempo in secondi, temperatura in kelvin. */
function dips(s,min=1){
  const out=[];let c=null;
  s.forEach((p,i)=>{
    if(p.d>=min){if(!c)c={a:i?s[i-1].t:p.t,max:0};c.max=Math.max(c.max,p.d);c.z=p.t}
    else if(c){c.z=p.t;out.push(c);c=null}});
  if(c)out.push(c);
  return out.map((x,i)=>({start:x.a,dur:x.z-x.a,max:x.max,rest:out[i+1]?out[i+1].a-x.z:null}));
}
function parseUDDF(txt){
  const doc=new DOMParser().parseFromString(txt,'application/xml');
  if(doc.getElementsByTagName('parsererror').length||doc.documentElement.localName.toLowerCase()!=='uddf')throw Error('Questo file non è in formato UDDF.');
  const all=(e,n)=>[...e.getElementsByTagName('*')].filter(x=>x.localName===n);
  const val=(e,n)=>{const x=all(e,n)[0];return x?x.textContent.trim():null};
  const f=v=>v==null||v===''||!isFinite(v)?null:+v;
  return all(doc,'dive').map(d=>{
    const m=/^(\d{4}-\d\d-\d\d)(?:T(\d\d:\d\d))?/.exec(val(d,'datetime')||'');
    const s=all(d,'waypoint').map(w=>({t:f(val(w,'divetime')),d:f(val(w,'depth')),k:f(val(w,'temperature'))})).filter(x=>x.t!=null&&x.d!=null).sort((a,b)=>a.t-b.t);
    const ks=s.map(x=>x.k).filter(x=>x!=null);let lk=f(val(d,'lowesttemperature'));if(ks.length)lk=ks.reduce((a,b)=>Math.min(a,b));
    const dp=dips(s);
    return{date:m?m[1]:null,time:m&&m[2]||null,secs:s.length?s[s.length-1].t:f(val(d,'diveduration')),max:s.length?s.reduce((a,x)=>Math.max(a,x.d),0):f(val(d,'greatestdepth')),temp:lk==null?null:lk-273.15,dips:dp};
  }).filter(x=>x.date);
}
function analyse(dp){
  if(!dp||!dp.length)return null;
  const r=dp.filter(x=>x.rest!=null);
  return{n:dp.length,max:Math.max(...dp.map(x=>x.max)),long:Math.max(...dp.map(x=>x.dur)),avg:dp.reduce((a,x)=>a+x.dur,0)/dp.length,short:r.filter(x=>x.rest<2*x.dur).length,withRest:r.length};
}
const mmss=s=>`${Math.floor(Math.round(s)/60)}:${p2(Math.round(s)%60)}`;
return{fish,fishHours,daysTo,addDays,km,PERMITS,permitState,ics,SPOTS,SPECIES,RECF,dir,day,hm,hour,num,merge,moon,judge,best,checks,dips,parseUDDF,analyse,mmss,TZ};
})();
