'use strict';
/* Gruppo pesca: le uscite restano sul telefono, quelle condivise vengono copiate nel gruppo appena c'è rete.
   Si parla con Firebase via REST, senza librerie. */
const G=(()=>{
  const LOCAL=FB.local, // solo per le prove: indirizzi dell'emulatore
    IDT=LOCAL?`http://${LOCAL.auth}/identitytoolkit.googleapis.com/v1`:'https://identitytoolkit.googleapis.com/v1',
    TOK=LOCAL?`http://${LOCAL.auth}/securetoken.googleapis.com/v1/token`:'https://securetoken.googleapis.com/v1/token',
    ROOT=`projects/${FB.project}/databases/(default)/documents`,DB=(LOCAL?`http://${LOCAL.db}/v1/`:'https://firestore.googleapis.com/v1/')+ROOT;
  const on=()=>!!FB.key,group=()=>on()?ls.get('group'):null,auth=()=>ls.get('gauth');
  const fail=(code,msg)=>Object.assign(Error(msg||code),{code});
  async function call(url,opt){
    let r;const c=new AbortController(),t=setTimeout(()=>c.abort(),30000);
    try{r=await fetch(url,{...opt,signal:c.signal})}catch{throw fail('offline')}finally{clearTimeout(t)}
    const j=await r.json().catch(()=>({}));if(!r.ok)throw fail(r.status,(j.error||j[0]?.error)?.message);return j;
  }
  let pend=null;
  function token(){
    return pend||(pend=(async()=>{
      const a=auth();if(a&&a.tok&&a.exp>now()+120)return a.tok;
      if(a){const j=await call(`${TOK}?key=${FB.key}`,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:a.rt})});
        ls.set('gauth',{uid:j.user_id,rt:j.refresh_token,tok:j.id_token,exp:now()+ +j.expires_in});return j.id_token}
      const j=await call(`${IDT}/accounts:signUp?key=${FB.key}`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{"returnSecureToken":true}'});
      if(!ls.set('gauth',{uid:j.localId,rt:j.refreshToken,tok:j.idToken,exp:now()+ +j.expiresIn}))throw fail('spazio');return j.idToken;
    })().finally(()=>pend=null));
  }
  const api=async(path,body)=>call(DB+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+await token(),...(body&&{'Content-Type':'application/json'})},body:body&&JSON.stringify(body)});
  const put=(path,o)=>({update:{name:ROOT+path,fields:Object.fromEntries(Object.entries(o).map(([k,v])=>[k,{stringValue:v}]))}}),del=path=>({delete:ROOT+path});
  const commit=writes=>api(':commit',{writes});
  const val=d=>Object.fromEntries(Object.entries(d.fields||{}).map(([k,v])=>[k,v.stringValue])),last=n=>n.split('/').pop();
  async function list(path){const out=[];let p='';do{const j=await api(`${path}?pageSize=300${p&&'&pageToken='+encodeURIComponent(p)}`);out.push(...(j.documents||[]).map(d=>({id:last(d.name),...val(d)})));p=j.nextPageToken||''}while(p);return out}

  /* ---- entrare e uscire ---- */
  const AB='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const clean=s=>s.toUpperCase().replace(/[^A-Z0-9]/g,''),pretty=c=>c.replace(/(.{5})(.{5})/,'$1-$2');
  const myName=()=>(prof().name||'Senza nome').slice(0,40);
  async function create(name){
    const id=[...crypto.getRandomValues(new Uint8Array(10))].map(x=>AB[x%32]).join('');await token();
    await commit([put('/groups/'+id,{name,owner:auth().uid}),put(`/groups/${id}/members/${auth().uid}`,{name:myName()})]);
    ls.set('group',{id,name,me:myName()});
  }
  async function join(code){
    const id=clean(code);if(!/^[A-Z2-9]{10}$/.test(id))throw fail(404);
    const g=val(await api('/groups/'+id));await commit([put(`/groups/${id}/members/${auth().uid}`,{name:myName()})]);
    ls.set('group',{id,name:g.name,me:myName()});
  }
  async function leaveGroup(){ // toglie dal gruppo anche tutto quello che ho condiviso
    while(running)await running.catch(()=>{});
    const g=group(),me=auth().uid,w=(await list(`/groups/${g.id}/trips`)).filter(t=>t.id.startsWith(me+'_')).flatMap(t=>gone(g.id,t.id));
    for(let i=0;i<w.length;i+=200)await commit(w.slice(i,i+200));
    await commit([del(`/groups/${g.id}/photos/${me}_avatar`),del(`/groups/${g.id}/members/${me}`)]);
    for(const o of await trips.all())if(o.sent||o.share){delete o.sent;delete o.share;await trips.put(o)}
    ['group','gfeed','gdel'].forEach(k=>localStorage.removeItem(k));
  }

  /* ---- invio delle uscite ---- */
  const MAXP=4,gone=(g,key)=>[del(`/groups/${g}/trips/${key}`),...[...Array(MAXP)].map((_,i)=>del(`/groups/${g}/photos/${key}_${i}`))];
  const KEEP=['date','start','end','type','target','seen','vis','gear','catches','sea','dips','wn','wmax','wlong','late'];
  const mark=o=>`${group()?.id}:${auth()?.uid}:${o.mod||0}`;
  function pack(o){ // luogo preciso e commenti solo se chi pesca lo ha scelto
    const np=Math.min(MAXP,(o.photos||[]).length);if(o.only)return{only:true,np};
    const s=spotOf(o.spot),p=Object.fromEntries([...KEEP,...(o.open?['place','pos','notes']:[])].filter(k=>o[k]!=null&&o[k]!==''&&o[k]!==false).map(k=>[k,o[k]]));
    if(s)Object.assign(p,{spot:s.id,zone:s.n,at:[s.lat,s.lon]});
    if(s?.custom&&!o.open&&p.place===s.n)delete p.place;
    return{...p,np};
  }
  async function small(p){
    for(const m of[1280,900,600]){if(p.length<900000)return p;p=await shrink(await(await fetch(p)).blob(),m)}return p;
  }
  let running=null,again=false,state='';
  function sync(){
    if(!group()||!ready())return Promise.resolve();
    if(running){again=true;return running}
    return running=(async()=>{
      try{do{again=false;await work()}while(again);state=''}catch(e){state=e.code==='offline'?'offline':'errore';if(state==='errore')console.warn('gruppo',e.code,e.message)}
    })().finally(()=>{running=null;document.dispatchEvent(new Event('gsync'))});
  }
  async function work(){
    const g=group();if(!g)return;await token();const me=auth().uid;
    if(g.me!==myName()){await commit([put(`/groups/${g.id}/members/${me}`,{name:myName()})]);ls.set('group',{...g,me:myName()})}
    const av=ls.get('avatar'),at=ls.get('avatarAt',0);if((g.av||0)!==at){await commit([av?put(`/groups/${g.id}/photos/${me}_avatar`,{img:av}):del(`/groups/${g.id}/photos/${me}_avatar`)]);ls.set('group',{...ls.get('group'),av:at})}
    for(const id of ls.get('gdel',[])){await commit(gone(g.id,`${me}_${id}`));ls.set('gdel',ls.get('gdel',[]).filter(x=>x!==id))}
    for(const o of await trips.all()){
      const key=`${me}_${o.id}`,m=mark(o);
      if(o.share&&o.sent!==m){
        const j=pack(o),ph=[];for(const p of o.photos.slice(0,MAXP))ph.push(await small(p));
        await commit([...ph.map((img,i)=>put(`/groups/${g.id}/photos/${key}_${i}`,{img})),...[...Array(MAXP-ph.length)].map((_,i)=>del(`/groups/${g.id}/photos/${key}_${ph.length+i}`)),put(`/groups/${g.id}/trips/${key}`,{date:o.only?L.day((o.mod||Date.now())/1000):o.date,json:JSON.stringify(j)})]);
        await setSent(o,m);
      }else if(!o.share&&o.sent){await commit(gone(g.id,key));await setSent(o,null)}
    }
  }
  async function setSent(o,m){ // se nel frattempo è stata modificata o eliminata, non la tocco
    const n=await trips.get(o.id);if(!n||n.mod!==o.mod||n.share!==o.share){again=true;return}
    if(m)n.sent=m;else delete n.sent;await trips.put(n);
  }
  const removed=o=>{if(o.sent)ls.set('gdel',[...ls.get('gdel',[]),o.id])};

  /* ---- lettura ---- */
  const obj=x=>x&&typeof x==='object'&&!Array.isArray(x),str=(x,n=200)=>typeof x==='string'||typeof x==='number'?String(x).slice(0,n):'';
  function read(t){ // dati scritti da altri telefoni: tengo solo quello che riconosco
    try{const o=JSON.parse(t.json);if(!obj(o)||!/^\d{4}-\d\d-\d\d$/.test(t.date))return null;
      return{...o,only:o.only===true,id:t.id,uid:t.id.split('_')[0],date:t.date,start:str(o.start,5),end:str(o.end,5),zone:str(o.zone,60),place:str(o.place),gear:str(o.gear),notes:str(o.notes,5000),vis:str(o.vis,6),target:str(o.target,40),seen:str(o.seen,6),
        catches:(Array.isArray(o.catches)?o.catches:[]).filter(obj).slice(0,50).map(c=>({sp:str(c.sp,40),n:str(c.n,5),kg:str(c.kg,8),cm:str(c.cm,8)})),
        sea:obj(o.sea)?o.sea:null,pos:Array.isArray(o.pos)&&o.pos.length===2&&o.pos.every(Number.isFinite)?o.pos:null,np:Math.min(MAXP,+o.np||0)}}catch{return null}
  }
  async function feed(){
    const g=group();
    try{const[m,t]=await Promise.all([list(`/groups/${g.id}/members`),list(`/groups/${g.id}/trips`)]);
      const f={id:g.id,at:now(),members:m,trips:t.map(read).filter(Boolean).sort((a,b)=>(b.date+b.start).localeCompare(a.date+a.start))};
      if(group()?.id===g.id)ls.set('gfeed',f);return f}
    catch(e){const f=ls.get('gfeed');if(e.code==='offline'&&f&&f.id===g.id)return{...f,stale:true};throw e}
  }
  const pics=new Map(),photo=(t,i)=>{const k=t+'_'+i;if(!pics.has(k))pics.set(k,api(`/groups/${group().id}/photos/${k}`).then(d=>{const p=val(d).img;return/^data:image\/(jpeg|png|webp);base64,/.test(p)?p:null}).catch(e=>{if(e.code!==404)pics.delete(k);return null}));return pics.get(k)};
  return{on,group,auth,create,join,leaveGroup,sync,removed,feed,photo,pretty,mark,clean,state:()=>state};
})();

/* ---------- pagina Gruppo ---------- */
const catchText=o=>(o.catches||[]).filter(c=>+c.n).map(c=>`${c.n} ${c.sp}`).join(', ')||'Nessuna cattura';
const gErr=e=>e.code==='offline'?'Serve la connessione. Riprova quando c’è segnale.':e.code===404?'Non trovo questo gruppo. Controlla il codice.':e.code===403?'Non hai accesso a questo gruppo. Entra di nuovo con il codice.':e.code===429?'Troppe richieste per oggi. Riprova più tardi.':'Il gruppo non risponde. Riprova tra poco.';
function gFace(u,name){const e=face(u===G.auth()?.uid?ls.get('avatar'):null,name,'mini');if(u!==G.auth()?.uid)G.photo(u,'avatar').then(p=>p&&e.replaceChildren(h('img',{src:p,alt:''})));return e}
async function pageGruppo(sub){
  if(!G.on()){location.hash='mare';return}
  const g=G.group();if(!g)return gStart(sub);
  G.sync();let f;
  try{f=await loading('Cerco le pescate del gruppo…',G.feed())}catch(e){if(cur()!=='gruppo')return;
    return view.replaceChildren(h('h1',{},g.name),h('p',{},gErr(e)),h('div',{className:'row'},h('button',{onclick:go},'Riprova'),e.code===403&&h('button',{onclick:()=>{['group','gfeed','gdel'].forEach(k=>localStorage.removeItem(k));go()}},'Entra con un codice')))}
  if(cur()!=='gruppo')return;
  if(sub){const o=f.trips.find(t=>t.id===sub);if(o)return gTrip(o,f);location.hash='gruppo';return}
  const local=await trips.all();if(cur()!=='gruppo')return;
  const full=f.trips.filter(o=>!o.only),who=u=>f.members.find(m=>m.id===u)?.name||'Chi è uscito dal gruppo',me=G.auth()?.uid,rest=local.filter(o=>o.share==null),T=(x,y)=>h('div',{},h('dt',{},x),h('dd',{},y)),wait=local.filter(o=>o.share&&o.sent!==G.mark(o)).length;
  view.replaceChildren(...[h('h1',{},g.name),h('p',{},`${f.members.length===1?'Per ora ci sei solo tu':f.members.length+' pescatori'}: ${f.members.map(m=>m.id===me?'tu':m.name).join(', ')}.`),
    f.stale&&h('p',{className:'dim'},'Sei senza rete: vedi le ultime pescate scaricate.'),
    wait>0&&h('p',{className:'dim'},wait===1?'Una tua uscita sta partendo.':`${wait} tue uscite stanno partendo.`),
    h('div',{className:'row',style:'margin:14px 0'},h('button',{className:'primary',onclick:()=>location.hash='nuova'},'Registra una pescata'),h('button',{onclick:gInvite},'Invita un amico')),
    rest.length>0&&h('div',{className:'notice ok'},h('h2',{},rest.length===1?'Hai un’uscita non condivisa':`Hai ${rest.length} uscite non condivise`),h('p',{},'Il gruppo vedrà tutto tranne luogo preciso e commenti.'),h('button',{onclick:async()=>{for(const o of rest){o.share=true;await trips.put(o)}await loading('Carico le uscite…',G.sync());if(G.state())toast(G.state()==='offline'?'Partiranno appena c’è rete.':'Non riesco a caricarle ora. Riprovo più tardi.');go()}},rest.length===1?'Condividila':'Condividile tutte')),
    f.trips.length>0?h('dl',{className:'tiles',style:'margin-bottom:16px'},T('Uscite',full.length),T('Con catture',full.filter(count).length),T('A vuoto',full.filter(o=>!count(o)).length),T('Con dati del mare',full.filter(o=>o.sea).length)):h('p',{},'Ancora nessuna pescata. Registrate anche quelle passate e quelle a vuoto: servono tutte.'),
    ...f.trips.map((o,i)=>{const box=h('span');if(o.np&&i<12)G.photo(o.id,0).then(p=>p&&box.append(h('img',{src:p,alt:'',className:'cover'})));
      return h('button',{className:'card post',onclick:()=>location.hash='gruppo/'+o.id},h('b',{className:'t who'},gFace(o.uid,o.uid===me?prof().name:who(o.uid)),o.uid===me?'Tu':who(o.uid)),box,o.only?h('div',{className:'dim'},'Condivisa '+dmy(o.date)):[h('div',{},h('b',{},catchText(o))),h('div',{},[longDay(o.date),o.zone].filter(Boolean).join(', ')),h('div',{className:'dim'},[o.type==='sub'?'Subacquea':'Canna',o.sea&&`onda ${L.num(o.sea.wave)} m`,o.np>0&&(o.np===1?'1 foto':o.np+' foto')].filter(Boolean).join(', '))])}),
    h('details',{},h('summary',{},'Gestisci il gruppo'),h('p',{},'Il file per le analisi serve a migliorare le stime. Non contiene nomi, foto, luoghi precisi e commenti.'),
      h('div',{className:'row'},h('button',{onclick:()=>gExport(f)},'Prepara il file per le analisi'),h('button',{className:'danger',onclick:async()=>{if(!confirm('Uscire dal gruppo? Le tue pescate verranno tolte dal gruppo, ma resteranno su questo telefono.'))return;try{await loading('Esco dal gruppo…',G.leaveGroup());toast('Hai lasciato il gruppo.');go()}catch(e){toast(gErr(e))}}},'Lascia il gruppo')))].filter(Boolean));
}
function gStart(code){
  const inp=h('input',{autocomplete:'off',autocapitalize:'characters',spellcheck:false,required:true,maxLength:14,placeholder:'ABCDE-FGHJK',value:code||''}),name=h('input',{autocomplete:'off',required:true,maxLength:40,placeholder:'Es. Pescatori della Spezia'});
  const run=(job,msg)=>async e=>{e.preventDefault();try{await loading('Preparo il gruppo…',job());toast(msg);history.replaceState(null,'','#gruppo');last=location.hash;go()}catch(x){toast(gErr(x))}};
  view.replaceChildren(h('h1',{},'Gruppo pesca'),h('p',{},'Condividi le pescate con i tuoi amici. Partono da sole quando le salvi, o appena torna il segnale.'),
    h('h2',{},'Hai un codice?'),h('form',{onsubmit:run(()=>G.join(inp.value),'Ora fai parte del gruppo.')},h('label',{},'Codice del gruppo',inp),h('button',{className:'primary'},'Entra nel gruppo')),
    h('h2',{},'Oppure creane uno'),h('form',{onsubmit:run(()=>G.create(name.value.trim()||'Gruppo pesca'),'Gruppo creato. Ora invita gli amici.')},h('label',{},'Nome del gruppo',name),h('button',{},'Crea il gruppo')),
    h('div',{className:'verdict'},h('h3',{style:'margin-top:0'},'Che cosa vede il gruppo'),h('p',{},'Nome, foto profilo, giorno, orari, zona, mare, tuffi, pesce cercato, catture, attrezzatura e fino a 4 foto per uscita.'),h('p',{},'Per ogni uscita puoi scegliere: niente, solo la foto, foto e informazioni, oppure anche luogo preciso e commenti. Se non scegli, luogo preciso e commenti restano nascosti. Il resto del profilo e i permessi non vengono mai condivisi.'),h('p',{className:'small dim'},'Le pescate condivise vengono salvate online su Firebase, un servizio di Google. Chi ha il codice può entrare: mandalo solo agli amici.')));
}
async function gInvite(){
  const g=G.group(),c=G.pretty(g.id),text=`Entra nel mio gruppo pesca su Deep Fishing. Apri l’app, vai su Gruppo e scrivi il codice ${c}\n${location.origin+location.pathname}`;
  if(navigator.share&&matchMedia('(pointer:coarse)').matches){try{await navigator.share({text});return}catch(e){if(e.name==='AbortError')return}}
  const d=$('#tell');d.replaceChildren(h('div',{className:'top'},h('h2',{id:'tellh'},'Invita un amico'),h('button',{onclick:()=>d.close()},'Chiudi')),h('p',{},'Il tuo amico apre l’app, va su Gruppo e scrive questo codice:'),h('p',{className:'big',style:'user-select:all;-webkit-user-select:all'},c));d.showModal();
}
function gTrip(o,f){
  const me=G.auth()?.uid,T=(x,y,z)=>h('div',{},h('dt',{},x),h('dd',{},y,z&&h('small',{},z))),ph=slides([]),N=(v,d)=>Number.isFinite(v)?L.num(v,d):'–',s=o.sea;
  for(let i=0;i<o.np;i++){const im=h('img',{alt:`Foto ${i+1} di ${o.np}`,hidden:true});ph.append(im);G.photo(o.id,i).then(p=>{if(p){im.src=p;im.hidden=false}else im.remove()})}
  view.replaceChildren(...[h('p',{},h('a',{href:'#gruppo'},'Tutte le pescate')),o.np>0&&ph,h('h1',{},o.uid===me?'La tua pescata':'Pescata di '+(f.members.find(m=>m.id===o.uid)?.name||'chi è uscito dal gruppo')),
    ...(o.only?[h('p',{className:'dim'},`Foto condivisa il ${dmy(o.date)}, senza altre informazioni.`)]:[h('p',{},[longDay(o.date),o.start&&o.start+(o.end?' – '+o.end:''),o.type==='sub'?'subacquea':'con la canna',o.zone].filter(Boolean).join(', ')),
    o.place&&h('p',{},o.place),o.pos&&h('p',{},mapLink(o.pos)),
    h('h2',{},'Catture'),count(o)?h('ul',{className:'plain'},o.catches.filter(c=>+c.n).map(c=>h('li',{},`${c.n} ${c.sp}${+c.kg?`, ${L.num(+c.kg,2)} kg`:''}${+c.cm?`, ${L.num(+c.cm,0)} cm`:''}`))):h('p',{className:'dim'},'Nessuna cattura.'),o.target&&h('p',{},wantText(o)),
    s&&h('section',{},h('h2',{},'Il mare all’inizio'),h('dl',{className:'tiles'},T('Onda',N(s.wave)+' m',`periodo ${N(s.period,0)} s`),T('Raffiche',N(s.gust,0)+' nodi',Number.isFinite(s.wdir)&&'da '+L.dir(s.wdir)),T('Acqua',s.temp==null?'–':N(s.temp)+' °C'),T('Pescosità stimata',N(s.fish,0)+' su 100'))),
    (o.vis||o.gear||o.notes)&&h('section',{},h('h2',{},'Note'),o.vis&&h('p',{},`Visibilità: ${o.vis} m`),o.gear&&h('p',{},'Attrezzatura: '+o.gear),o.notes&&h('p',{style:'white-space:pre-wrap;overflow-wrap:anywhere'},o.notes))]),
    o.uid===me&&h('p',{},h('a',{href:'#uscita/'+o.id.split('_')[1]},'Apri per modificarla'))].filter(Boolean));
}
async function gExport(f){
  const ids=[...new Set(f.trips.map(t=>t.uid))],list=f.trips.filter(o=>!o.only).map(({place,pos,notes,np,uid,id,...o})=>({...o,who:ids.indexOf(uid)+1}));
  await giveFile(new File([JSON.stringify({app:'deepfishing',kind:'uscite',v:2,trips:list})],`gruppo-${L.day(now())}.txt`,{type:'text/plain'}));
}
