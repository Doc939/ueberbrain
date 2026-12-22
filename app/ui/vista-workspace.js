// Ordo Vista – Arbeitsfläche: Home- und Projekt-Raster, Bausteine, Seitenköpfe (aus der Webvorschau, 17.12.2026).
(()=>{
'use strict';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const el=(tag,c='',t='')=>{const e=document.createElement(tag);e.className=c;e.textContent=t;return e};
const btn=(text,fn,c='vb',label=text)=>{const b=el('button',c,text);b.type='button';b.title=label;b.setAttribute('aria-label',label);b.onclick=fn;return b};
const icon=(d,fn,label,c='vi')=>{const b=btn('',fn,c,label);b.innerHTML='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>';return b};
const editIcon='M3 6h7m4 0h7M3 18h3m4 0h11M12 3v6M8 15v6';
const popIcon='M13 4h7v7m0-7L10 14m-1-9H4v15h15v-5';
const field=(label,value='',tag='input')=>{const f=el(tag,'vf');f.value=value;f.placeholder=label;f.setAttribute('aria-label',label);return f};
const pick=(label,items,val,change)=>{const f=field(label,'','select');for(const opt of items){const [v,l]=Array.isArray(opt)?opt:[opt,opt];f.add(new Option(l,v))}f.value=val;f.onchange=()=>change(f.value);return f};
const row=(...els)=>{const d=el('div','vrow');d.append(...els);return d};
const sub=t=>el('div','vsub',t);
// randomUUID is unavailable on plain HTTP when opening the preview over Wi-Fi.
function uid(){
 if(typeof crypto.randomUUID==='function')return crypto.randomUUID();
 const bytes=crypto.getRandomValues(new Uint8Array(16));
 bytes[6]=(bytes[6]&15)|64;
 bytes[8]=(bytes[8]&63)|128;
 return Array.from(bytes,(n,i)=>([4,6,8,10].includes(i)?'-':'')+n.toString(16).padStart(2,'0')).join('');
}
const api=UBPanels.api, call=window.__TAURI__.core.invoke, toast=UBPanels.toast;
const today=()=>new Date().toLocaleDateString('sv');
const read=(k,def)=>{try{return JSON.parse(localStorage.getItem('ordo.vista.'+k)??'null')??def}catch{return def}};
const save=(k,v)=>{try{localStorage.setItem('ordo.vista.'+k,JSON.stringify(v))}catch{toast('Speicher voll · Änderung nicht gesichert',true)}};
const openProject=async n=>{api.setProjects(await call('projects'));api.showProject(n)};
function dialog(title){
 const d=el('dialog','vd');const inner=el('div','vdin');
 d.append(row(el('h2','',title),btn('×',()=>d.close(),'vi','Schließen')),inner);
 document.body.append(d);d.onclose=()=>d.remove();d.onclick=e=>{if(e.target===d&&e.offsetX<0)d.close()};
 d.showModal();return {d,inner};
}
function ask(title,placeholder,done,initial=''){
 const {d,inner}=dialog(title),f=field(placeholder,initial);
 const accept=async()=>{if(!f.value.trim())return f.focus();try{await done(f.value.trim());d.close()}catch(e){hint.textContent=e.message}};
 const hint=sub('');inner.append(f,hint,btn('Übernehmen',accept,'vb solid'));f.onkeydown=e=>{if(e.key==='Enter')accept()};f.focus()
}
let projects=[],current=read('activeProject','Ordo'),active,solo=null;
if(location.hash.startsWith('#block='))try{solo=JSON.parse(decodeURIComponent(location.hash.slice(7)))}catch{}
if(window.__ordoBlock)try{solo=JSON.parse(window.__ordoBlock)}catch{} // Fix 22.12.: echtes App-Fenster (open_block_window)
const make=(t,w=6,extra={})=>({t,w,id:uid(),...extra});
const typeOf=n=>{const t=read('type.'+n,'Projekt');return t==='Werkstatt'?'Projekt':t};
const layouts={
 Home:[['pending',8,{x:0,y:0,rows:5}],['focus',4,{x:8,y:0,rows:15}],['fokustodos',8,{x:0,y:5,rows:10}]], // W13
 Projekt:[['next',7],['tasks',5],['stand',7],['notepad',5]], // W28: schlanker Standard
 Produkt:[['next',7],['tasks',5],['stand',6],['resources',6],['skills',6],['commands',6],['notepad',6]]
};
// W2 (Rami 21.12.): doppelte Bausteine fallen weg; „Aufgaben nach Etappen“ (weg) wird zu „Aufgaben“ (tasks)
const DROP=new Set(['goals','affirm','handover','ki','home_focus','home_agents','home_warnings','home_pulse','home_important']);
const tidy=list=>{const out=[];for(const i of list){const t=i.t==='weg'?'tasks':i.t;if(DROP.has(t)||(t==='tasks'&&out.some(x=>x.t==='tasks')))continue;out.push(t===i.t?i:{...i,t})}return out};
const makeLayout=type=>placeAll(tidy((layouts[type]||UBHub.PRESETS[type].map(b=>[b.t,b.w,{x:b.x,y:b.y,rows:b.h}])).map(([t,w,extra])=>make(t,w,extra))));
// W14 (Rami 21.12.): freies Raster mit Lücken – 12 Spalten, Zeilen à ROW px; jeder Baustein hat x, y, w (Spalten) und rows (Zeilen)
const ROW=40,BASIC=['list','focus','pending','fokustodos'];
const ROWDEF={focus:15,pending:5,fokustodos:10,next:5,progress:5,tasks:9,stand:7,notepad:8,dateien:7};
const hits=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.rows&&b.y<a.y+a.rows;
function placeAll(list){ // fehlende Positionen der Reihe nach vergeben (alte Anordnungen), Überlappung nach unten schieben
 const out=[];let cx=0,cy=0,rh=0;
 for(const i of list){
  i.w=Math.max(2,Math.min(12,Math.round(+i.w||6)));
  if(!(i.rows>=2))i.rows=i.h?Math.max(3,Math.round((i.h+16)/56)):(ROWDEF[i.t]||7);
  delete i.h;
  if(!(Number.isInteger(i.x)&&Number.isInteger(i.y))){if(cx+i.w>12){cx=0;cy+=rh;rh=0}i.x=cx;i.y=cy;cx+=i.w;rh=Math.max(rh,i.rows)}
  i.x=Math.max(0,Math.min(12-i.w,i.x));i.y=Math.max(0,i.y);
  while(out.some(o=>hits(o,i)))i.y++;
  out.push(i)
 }
 return out;
}
// W28 (Rami 22.12.): Projektseite aufräumen – „Fortschritt“ weg, „Dateien“ → „Links & Dateien“, Lücken schließen
function w28(list){
 const had=list.length,hasRes=list.some(i=>i.t==='resources');let res=hasRes;
 const out=[];for(const i of list){if(i.t==='progress')continue;if(i.t==='dateien'){if(res)continue;res=true;out.push({...i,t:'resources'});continue}out.push(i)}
 if(out.length===had&&!out.some(i=>i.t==='resources'&&!hasRes))return out;
 const placed=[];for(const i of [...out].filter(i=>i.y!=null).sort((a,b)=>a.y-b.y||a.x-b.x)){while(i.y>0&&!placed.some(p=>hits(p,{...i,y:i.y-1})))i.y--;placed.push(i)}
 return out;
}
// Nur verschieben, was im Weg ist: andere rutschen gerade so weit nach unten, dass nichts überlappt
function resolve(list,moved){const others=list.filter(o=>o!==moved).sort((a,b)=>a.y-b.y||a.x-b.x),placed=[moved];for(const o of others){let h;while((h=placed.filter(p=>hits(p,o))).length)o.y=Math.max(...h.map(p=>p.y+p.rows));placed.push(o)}}
function freeSpot(list,w,rows){for(let y=0;y<500;y++)for(let x=0;x+w<=12;x++){const t={x,y,w,rows};if(!list.some(o=>hits(o,t)))return t}return {x:0,y:0,w,rows}}
const catalog={list:'Aktive Projekte',focus:'Projekte im Fokus',progress:'Fortschritt',notepad:'Notiz',resources:'Links & Dateien',skills:'Skills',commands:'Befehle',sessions:'Chats & Terminal',prompts:'Prompts',schedule:'Tagesplan',links:'Webseiten',photos:'Bilder',monitor:'Ordo Mobil'};
function mount({host,p,fill,list,card,extra}){
 const home=!!list,scope=home?'home':'project:'+p.name,k='layout.'+scope;
 if(solo&&solo.scope!==scope){if(home)openProject(solo.scope.slice(8));return}
 if(!home){current=p.name;if(!solo)save('activeProject',current)}
 host.dataset.ready='1';
 const names={...catalog};
 if(home){
  delete names.list;names.pending='Pending';names.fokustodos='Todos im Fokus'; // W13
  for(const [t,b] of Object.entries(UBHome.types))if(!['today','greet','note','jarvis'].includes(t)&&!DROP.has('home_'+t))names['home_'+t]=b.name;
 }else{
  delete names.list;delete names.focus;
  for(const [t,b] of Object.entries(UBHub.B))if(t!=='datei'&&t!=='weg'&&!DROP.has(t))names[t]=b.name;
 }
 const source=()=>home?projects.find(x=>x.name===current)||projects[0]:p;
 const preset=()=>home?'Home':typeOf(p.name);
 const raw=read(k,null)??makeLayout(preset());
 let items=tidy(structuredClone(raw).filter(i=>i.t!=='home_jarvis'&&!(home&&i.t==='list'))),editing=false,stack=[]; // R12: „Aktive Projekte“ nicht mehr auf Start
 if(!home)items=items.filter(i=>!['pending','fokustodos'].includes(i.t));
 if(!home)items=w28(items); // W28: Fortschritt doppelt zur Etappenleiste, Dateien stecken in „Links & Dateien“
 // W13: alte Start-Anordnung (ohne Positionen) → Pending + Todos im Fokus kommen als Bausteine dazu
 if(home&&extra&&!read('w13home',false)&&!items.some(i=>['pending','fokustodos'].includes(i.t))){save('w13home',true);
  const base=makeLayout('Home'),f=items.find(i=>i.t==='focus');
  if(f)Object.assign(base.find(i=>i.t==='focus'),{id:f.id,title:f.title,color:f.color});
  items=[...base,...items.filter(i=>!BASIC.includes(i.t))];
 }
 items=placeAll(items);
 // Jede Änderung zusätzlich als Datei im Vault (<Hub>/Vista/…json), damit sie Neuinstallation und andere Geräte übersteht.
 const store=()=>{save(k,items);call("vista_layout_save",{scope,data:JSON.stringify(items)}).catch(e=>toast("Anordnung nicht im Vault gespeichert: "+e,true))};
 if(!read(k,null))save(k,items);else if(JSON.stringify(items)!==JSON.stringify(raw))store(); // W2: gestrichene Kacheln still entfernen
 const grid=el('div','vgrid'),tool=el('div','vtools'),shelf=el('div','vshelf'),trash=el('div','vtrash','Hier ablegen zum Ausblenden');
 host.append(tool,shelf,grid);
 if(home)window.OrdoChecklist?.mount(host,tool); // Loop 3 F2: Erste Schritte (R16: nach Abschluss nie mehr)
 const title=i=>i.title||names[i.t]||i.t;
 const change=(fn,scroll)=>{stack.push(structuredClone(items));if(stack.length>40)stack.shift();fn();store();render();if(scroll)requestAnimationFrame(()=>$('#'+scroll,grid)?.scrollIntoView({block:'nearest'}))};
 const remove=i=>change(()=>items.splice(items.indexOf(i),1));
 const nudge=(i,dx,dy)=>change(()=>{i.x=Math.max(0,Math.min(12-i.w,i.x+dx));i.y=Math.max(0,i.y+dy);resolve(items,i)},'b'+i.id);
 const sizeOf=t=>({w:t==='focus'?4:BASIC.includes(t)?8:6,rows:ROWDEF[t]||7});
 const add=(t,pos=null,settings={})=>{
 const i=Object.assign(make(t),settings);if(home&&catalog[t]&&!BASIC.includes(t))i.src=source().name;if(t==='notepad'&&items.some(x=>x.t===t))i.copy=true;if(BASIC.includes(t)&&items.some(x=>x.t===t))return;
 const z=sizeOf(t);Object.assign(i,z,pos?{x:Math.max(0,Math.min(pos.x,12-z.w)),y:pos.y}:freeSpot(items,z.w,z.rows));
 change(()=>{items.push(i);resolve(items,i)},'b'+i.id)};
 // W21: ✦ Mit KI anpassen – die KI ordnet die Bausteine nach deinen Worten neu an
 function aiLayout(){
  const cat=Object.entries(names).map(([t,n])=>t+' – '+n).join('\n');
  const now=JSON.stringify(items.map(i=>({t:i.t,name:title(i),x:i.x,y:i.y,w:i.w,h:i.rows})));
  return {title:home?'Startseite anordnen':'Projektseite · '+p.name,place:home?'Startseite (Bausteine anordnen)':'Projektseite von „'+p.name+'“ (Bausteine anordnen)',
   about:'Die Seite ist ein Raster: 12 Spalten breit, jede Zeile 40 px hoch. Bausteine liegen frei darin, Lücken sind erlaubt. Verfügbare Bausteine (id – Name):\n'+cat,
   context:now,
   format:'Nur ein JSON-Array, z. B. [{"t":"focus","x":0,"y":0,"w":12,"h":6}]. t = id aus der Liste (jede höchstens einmal, außer notepad), x 0–11, w 2–12, x+w höchstens 12, y ab 0, h 3–15, keine Überlappung.',
   apply:text=>{
    const arr=JSON.parse(text.replace(/^[^\[]*/,'').replace(/[^\]]*$/,''));
    if(!Array.isArray(arr)||!arr.length)throw new Error('Kein gültiger Vorschlag');
    const pool=[...items],next=[];
    for(const e of arr){
     if(!e||!names[e.t])continue;
     const k=pool.findIndex(x=>x.t===e.t),i=k>=0?pool.splice(k,1)[0]:Object.assign(make(e.t),home&&catalog[e.t]&&!BASIC.includes(e.t)?{src:source().name}:{});
     const w=Math.max(2,Math.min(12,+e.w||6));
     next.push(Object.assign(i,{w,x:Math.max(0,Math.min(12-w,+e.x||0)),y:Math.max(0,+e.y||0),rows:Math.max(3,Math.min(15,+e.h||7))}));
    }
    if(!next.length)throw new Error('Keine bekannten Bausteine im Vorschlag');
    change(()=>items.splice(0,items.length,...placeAll(next)));
    return 'Neue Anordnung übernommen (Rückgängig im Anpassen-Modus möglich)';
   }};
 }
 function suggest(){
   const {inner,d}=dialog('Was möchtest du erreichen?'),goal=field('Zum Beispiel fünf Videos aus einer Quelle schneiden','','textarea'),out=el('div','vstack');
   inner.append(sub(source().name+' · Lokaler Vorschlag anhand von Ziel und Projekttyp'),goal,btn('Vorschlag anzeigen',()=>{
    const s=goal.value.trim();if(!s)return goal.focus();
    const t=/skill/i.test(s)?'skills':/webseite|link/i.test(s)?'links':/bild|foto/i.test(s)?'photos':/chat|terminal/i.test(s)?'sessions':/aufgab|todo|plan/i.test(s)?(home?'home_todos':'tasks'):/status|fortschritt/i.test(s)?'progress':/datei|ergebnis/i.test(s)?'resources':'notepad';
    const count=Math.max(1,Math.min(20,Number(s.match(/\d+/)?.[0]||5)));
    out.replaceChildren(el('strong','','Meinst du „'+title({t})+'“?'),sub(source().path+' · '+s),btn('Baustein hinzufügen',()=>{add(t,null,{goal:s,count});d.close()},'vb solid'));
   }),out);
 }
 function options(i){
  const {d,inner}=dialog('Baustein anpassen'),f=field('Titel',title(i)),color=field('Farbe');color.type='color';color.value=i.color||'#329b80';
  const swatch=row(color);let col=i.color;
  color.oninput=()=>col=color.value;
  for(const c of ['#329b80','#fbad65','#6999df','#e68494','#9781cf','']){
    const b=btn(c?'':'×',()=>{col=c;if(c)color.value=c;$$('button',swatch).forEach(x=>x.classList.toggle('chosen',b===x))},'vi',c||'Standard');b.style.background=c;swatch.append(b)
  }
  let w=i.w,rows=i.rows,src=i.src||'';
  const ws=[[3,'Viertel'],[4,'Drittel'],[5,'Schmal'],[6,'Halb'],[7,'Breit'],[8,'Zwei Drittel'],[9,'Drei Viertel'],[12,'Ganze Zeile']],hs=[[4,'Klein'],[6,'Kompakt'],[8,'Mittel'],[11,'Groß'],[15,'Sehr groß']];
  if(!ws.some(x=>x[0]===w))ws.push([w,w+' Spalten']);if(!hs.some(x=>x[0]===rows))hs.push([rows,rows+' Zeilen']);
  inner.append(sub('Titel'),f,sub('Breite und Höhe (oder im Anpassen-Modus an der Ecke ziehen)'),row(pick('Breite',ws.sort((a,b)=>a[0]-b[0]),w,v=>w=+v),pick('Höhe',hs.sort((a,b)=>a[0]-b[0]),rows,v=>rows=+v)),sub('Akzentfarbe'),swatch);
  if(home&&!i.t.startsWith('home_')&&!BASIC.includes(i.t))inner.append(sub('Projekt'),pick('Projekt',[['','Aktuelles Projekt'],...projects.map(p=>p.name)],src,v=>src=v));
  if(!BASIC.includes(i.t))inner.append(btn('Baustein duplizieren',()=>{
   const clone={...i,id:uid(),title:title(i)+' · Kopie',copy:true,...freeSpot(items,i.w,i.rows)};
   if(i.t==='notepad')save('notepad.'+clone.id,$('#b'+i.id+' textarea',grid)?.value||'');
   change(()=>items.push(clone),'b'+clone.id);d.close()
  }));
  inner.append(row(btn('Speichern',()=>{change(()=>{Object.assign(i,{w,rows,color:col,title:f.value.trim()||names[i.t],src});i.x=Math.min(i.x,12-w);resolve(items,i)});d.close()},'vb solid'),btn('Ausblenden',()=>{remove(i);d.close()})));
 }
 function pop(i){
   // Fix 22.12.: in der App ist window.open durch app.js open(path) belegt → eigenes App-Fenster über Rust
   if(window.__TAURI__){call('open_block_window',{id:i.id,block:JSON.stringify({scope,id:i.id}),title:title(i)}).catch(e=>toast('Eigenes Fenster ließ sich nicht öffnen: '+e,true));return}
   const url=location.href.split('#')[0]+'#block='+encodeURIComponent(JSON.stringify({scope,id:i.id}));
   const win=Window.prototype.open?Window.prototype.open.call(window,url,'vista'+i.id.replaceAll('-',''),'popup,width=660,height=720'):null;
   if(!win)toast('Eigenes Fenster ließ sich nicht öffnen.',true);
 }
 const cellOf=ev=>{const r=grid.getBoundingClientRect(),g=parseFloat(getComputedStyle(grid).columnGap)||16,cw=(r.width-11*g)/12;return {cx:(ev.clientX-r.left)/(cw+g),cy:(ev.clientY-r.top)/(ROW+g),r,g,cw}};
 function drag(e,item,origin,kind){
  if(e.button!==0)return;e.preventDefault();
  const x0=e.clientX,y0=e.clientY,view=$('#view'),z=item?{w:item.w,rows:item.rows}:sizeOf(kind);
  let ghost,ph,pos=null,drop=false,frame=0,lastY=y0,gx=0,gy=0;
  if(item){const c=cellOf(e);gx=Math.max(0,Math.floor(c.cx)-item.x);gy=Math.max(0,Math.floor(c.cy)-item.y)}
  const scroll=()=>{if(lastY>innerHeight-65)view.scrollTop+=14;if(lastY<120)view.scrollTop-=14;frame=requestAnimationFrame(scroll)};
  const track=ev=>{
   if(!ghost&&Math.hypot(ev.clientX-x0,ev.clientY-y0)<5)return;
   if(!ghost){ghost=el('div','vghost',kind?names[kind]:title(item));document.body.append(ghost);origin.classList.add('moving');document.body.classList.add('vdrag');ph=el('div','vph');grid.append(ph);scroll()}
   lastY=ev.clientY;ghost.style.transform='translate3d('+(ev.clientX+10)+'px,'+(lastY+9)+'px,0)';
   const hit=document.elementFromPoint(ev.clientX,lastY);drop=!!hit?.closest('.vtrash,.vcatalog');trash.classList.toggle('over',drop&&!kind);
   const c=cellOf(ev),inside=ev.clientX>=c.r.left-20&&ev.clientX<=c.r.right+20&&ev.clientY>=c.r.top-60;
   pos=!drop&&inside?{x:Math.max(0,Math.min(12-z.w,Math.floor(c.cx)-gx)),y:Math.max(0,Math.floor(c.cy)-gy)}:null;
   ph.hidden=!pos;if(pos){ph.style.gridColumn=(pos.x+1)+'/span '+z.w;ph.style.gridRow=(pos.y+1)+'/span '+z.rows}
  };
  const end=ev=>{
   window.removeEventListener('pointermove',track);window.removeEventListener('pointerup',end);window.removeEventListener('pointercancel',end);
   if(!ghost)return;
   origin.classList.remove('moving');trash.classList.remove('over');ghost.remove();ph?.remove();document.body.classList.remove('vdrag');cancelAnimationFrame(frame);
   window.addEventListener('click',e=>{e.stopPropagation();e.preventDefault()},{capture:true,once:true,signal:AbortSignal.timeout(200)});
   if(ev.type==='pointercancel')return;
   if(drop&&!kind)remove(item);else if(pos){if(kind)add(kind,pos);else if(pos.x!==item.x||pos.y!==item.y)change(()=>{item.x=pos.x;item.y=pos.y;resolve(items,item)},'b'+item.id)}
  };
  window.addEventListener('pointermove',track);window.addEventListener('pointerup',end);window.addEventListener('pointercancel',end);
 }
 // Größe an der Ecke unten rechts ziehen (in ganzen Spalten und Zeilen)
 function resize(e,i,slot){
  if(e.button!==0)return;e.preventDefault();e.stopPropagation();
  const r0=slot.getBoundingClientRect(),{g,cw}=cellOf(e);let w=i.w,rows=i.rows;
  document.body.classList.add('vdrag','vsizing');
  const mv=ev=>{w=Math.max(2,Math.min(12-i.x,Math.round((ev.clientX-r0.left+g)/(cw+g))));rows=Math.max(3,Math.round((ev.clientY-r0.top+g)/(ROW+g)));slot.style.gridColumn=(i.x+1)+'/span '+w;slot.style.gridRow=(i.y+1)+'/span '+rows};
  const up=()=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);document.body.classList.remove('vdrag','vsizing');if(w!==i.w||rows!==i.rows)change(()=>{i.w=w;i.rows=rows;resolve(items,i)},'b'+i.id);else render()};
  window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);
 }
 function library(){
  const q=field('Bausteine suchen'),cat=el('div','vcatalog');
  const filter=()=>{cat.replaceChildren();for(const [t,label] of Object.entries(names)){
   if(!label.toLowerCase().includes(q.value.toLowerCase())||(BASIC.includes(t)&&items.some(i=>i.t===t)))continue;
   const b=btn('＋ '+label,()=>add(t));b.onpointerdown=e=>drag(e,null,b,t);cat.append(b)
  }if(!cat.children.length)cat.append(sub('Kein Treffer. Beschreibe dein Ziel.'))};
  q.oninput=filter;filter();
  const undo=btn('Rückgängig',()=>{items=stack.pop();store();render()});undo.disabled=!stack.length;
  const templates=pick('Vorlage',['Vorlage …',...(home?['Home','Leer']:['Projekt','Produkt',...Object.keys(UBHub.PRESETS)])],'Vorlage …',v=>{if(v!=='Vorlage …')change(()=>items=makeLayout(v))});
  shelf.append(row(q,Object.assign(btn('Vorschlag aus dem Ziel',suggest),{title:'Ordo schlägt passende Bausteine für dieses Projekt vor'}),templates,undo),sub('Baustein anklicken oder an eine freie Stelle ins Raster ziehen. Am Griff ⠿ frei verschieben (Lücken erlaubt), Ecke unten rechts = Größe. Über die Regler Farbe und Titel ändern.'),cat,trash);
 }
 function render(){
  grid.replaceChildren();tool.replaceChildren();shelf.replaceChildren();shelf.hidden=!editing;
  // Rami 21.12.: Baukasten beim Anpassen als feste Seitenleiste rechts – beim Scrollen weiter ziehbar
  shelf.classList.toggle('vside',editing&&!solo);document.body.classList.toggle('vSideOn',editing&&!solo);
  if(editing&&!solo){document.body.append(shelf);const t=setInterval(()=>{if(!host.isConnected||!editing){clearInterval(t);if(!host.isConnected){shelf.remove();document.body.classList.remove('vSideOn')}}},700)}
  else if(shelf.parentNode!==host)host.insertBefore(shelf,grid);
  host.classList.toggle('vEdit',editing);
  if(solo){
    document.body.classList.add('vsolo');
    if(!window.__ordoBlock)tool.append(el('strong','',home?'Home':p.name),btn('Zurück zur Zentrale',()=>{location.hash='';location.reload()})); // App-Fenster: schließen über die Titelleiste
  }else{
   if(!home){
    const folder=icon('M3 7V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 3h18',()=>{
      const {d,inner}=dialog('Projektordner');
      inner.append(el('strong','',p.name),sub(p.path),btn('Pfad kopieren',()=>copyText(p.path)));
      for(const path of p.files||[]){
        const link=api.fileLink(path,path.split('/').pop());
        link.addEventListener('click',()=>d.close());
        inner.append(link)
      }
    },'Projektordner anzeigen','vb vfolder');
    tool.append(pick('Projekttyp',['Projekt','Produkt'],typeOf(p.name),v=>{save('type.'+p.name,v);toast('Typ gespeichert · Vorlage unter Anpassen wählen')}),folder,btn('Chat & Terminal',()=>chat(p.name)),Object.assign(btn('Vorschlag aus dem Ziel',suggest),{title:'Ordo schlägt passende Bausteine für dieses Projekt vor'}));
   }
   if(editing&&!home)tool.append(sub('Am Griff frei ziehen · Ecke = Größe · Pfeiltasten verschieben'));
   const edit=btn(editing?'Fertig':'Anpassen',()=>{editing=!editing;render()},'vb vedit');
   edit.prepend(icon(editIcon,null,'Layout').firstChild);tool.append(edit)
  }
  if(editing){library();if(!solo){const h=row(el('strong','','Bausteine'),...(window.OrdoHelp?[window.OrdoHelp.button(aiLayout,'vb')]:[]),btn('Fertig',()=>{editing=false;render()},'vb solid'));h.classList.add('vsidehead');shelf.prepend(h)}}
  host.querySelector('.vend')?.remove();
  if(editing){
    const end=row(btn('Zum Baukasten',()=>tool.scrollIntoView({block:'start'})),btn('Fertig',()=>{editing=false;render()},'vb solid'));
    end.classList.add('vend');host.append(end)
  }
  const basicBox={list,focus:card,pending:extra?.pending,fokustodos:extra?.fokustodos};
  const bottom=items.reduce((m,i)=>Math.max(m,i.y+i.rows),0);
  grid.style.minHeight=editing&&!solo?((bottom+6)*(ROW+16))+'px':'';
  for(const i of [...items].sort((a,b)=>a.y-b.y||a.x-b.x)){
    if(solo&&i.id!==solo.id)continue;
    if(solo&&window.OrdoDeep?.replaces(i.t)){ // W34: vertiefte Ansicht im eigenen Fenster
     const slot=el('section','vslot vdeep');slot.id='b'+i.id;slot.style.gridColumn='1/-1';
     const body=el('div','dbody');slot.append(OrdoDeep.head(title(i),home?'':p.name),body);grid.append(slot);
     OrdoDeep.render(i.t,body,{i,p:home?null:p}).catch(e=>{body.append(sub(String(e)));console.error(e)});continue
    }
    const basic=BASIC.includes(i.t);
    if(basic&&!basicBox[i.t])continue;
    const slot=el('section','vslot');
    slot.id='b'+i.id;
    const rowsNow=i.fold&&!basic?2:i.rows;
    if(solo)slot.style.gridColumn='1/-1';else{slot.style.gridColumn=(i.x+1)+'/span '+i.w;slot.style.gridRow=(i.y+1)+'/span '+rowsNow}
    slot.style.setProperty('--rows',rowsNow);slot.style.setProperty('--nw',i.w>=10?12:6);
    if(i.color)slot.style.setProperty('--tint',i.color);
    if(editing){
     const handle=btn('⠿  '+title(i),()=>{},'vhandle','Ziehen · '+title(i));
     handle.onpointerdown=e=>drag(e,i,slot);
     const keys={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
     handle.onkeydown=e=>{if(keys[e.key]){e.preventDefault();nudge(i,...keys[e.key]);requestAnimationFrame(()=>$('#b'+i.id+' .vhandle')?.focus())}};
     const strip=row(handle,icon(editIcon,()=>options(i),'Größe, Farbe und Titel'),btn('×',()=>remove(i),'vi','Ausblenden'));
     strip.classList.add('vstrip');strip.onpointerdown=e=>{if(!e.target.closest('button'))drag(e,i,slot)};slot.append(strip);
     const rz=el('div','vresize');rz.title='Größe ziehen';rz.onpointerdown=e=>resize(e,i,slot);slot.append(rz)
    }
    const box=basic?basicBox[i.t]:el('div','vbox'),body=el('div','vbody');
    box.classList.add('vpanel');box.classList.toggle('tinted',!!i.color);
    if(basic){
      const h=$('.listTitle,.focusHead,.homeBoxHead',box);if(i.title&&h)h.textContent=i.title;
      $('.vpoptop',box)?.remove();
      if(!solo)box.append(icon(popIcon,()=>pop(i),'Eigenes Fenster','vi vpoptop'))
    }else{
     const head=row(el('h3','',title(i)));head.classList.add('vhead');
     if(!solo){
       const fold=icon(i.fold?'M9 5l7 7-7 7':'M5 9l7 7 7-7',()=>{
         change(()=>i.fold=!i.fold);
         $('#b'+i.id+' .vfold',grid)?.focus({preventScroll:true});
       },i.fold?'Ausklappen':'Einklappen','vi vfold');
       fold.setAttribute('aria-expanded',String(!i.fold));
       head.append(icon(popIcon,()=>pop(i),'Eigenes Fenster','vi vdetach'),fold)
     }
     box.append(head);
     if(!i.fold||solo)box.append(body)
    }
    slot.append(box);grid.append(slot);
    if(!basic&&(!i.fold||solo)){
      const src=projects.find(x=>x.name===i.src)||source();
      if(home&&i.src)body.append(sub(src.name));if(i.goal)body.append(sub(i.goal));
      let done;
      if(i.t==='home_sources')UBSources.render(body,6,()=>{body.replaceChildren();UBSources.render(body,6,render)});else if(i.t.startsWith('home_'))done=UBHome.types[i.t.slice(5)].r(body,{v:0,t:i.t.slice(5)},6,slot);
      else if(fill&&UBHub.B[i.t]&&!UBHub.B[i.t].f&&!['tasks','weg','dateien'].includes(i.t))done=fill(body,i,UBHub.B[i.t]);
      else done=content(body,i,src,render).catch(e=>{body.append(sub(e.message));console.error(e)});
      if(solo){slot.prepend(OrdoDeep.head(title(i),home?'':src?.name));Promise.resolve(done).then(()=>window.OrdoDeep?.after(i.t,body,{i,p:src,home})).catch(console.error)} // W34
    }
  }
  if(!grid.children.length)grid.append(btn(solo?'Dieser Baustein wurde ausgeblendet.':'＋ Bausteine hinzufügen',()=>{if(!solo){editing=true;render()}}));
 }
 active={scope,host,render,suggest,refresh:()=>{items=placeAll(tidy(read(k,items)));render()}};render();
}

const examples={
 skills:[['Designregeln · Vista','Projects/Ordo/Decisions.md','Projekt · Referenz'],['Projektkontext','START-HERE.md','Workspace · Referenz']],
 commands:[['HTML erstellen','node vista/build.cjs','Studio/app']],
  resources:[['Webvorschau','Projects/Ordo/.local-dev/Ordo-Vista.html','HTML']]
};
const groupName={resources:'Link',skills:'Skill',commands:'Befehl',links:'Webseite',photos:'Bild'};
// W1 (Rami 21.12.): Ergebnisse, Skills, Befehle, Webseiten, Bilder stehen in LINKS.md im Projektordner (für KI + andere Geräte lesbar)
const linkHead={resources:'Ergebnisse',skills:'Skills',commands:'Befehle',links:'Webseiten',photos:'Bilder'};
const clean1=s=>String(s||'').replace(/[\r\n]+/g,' ').replace(/\s*\|\s*/g,' / ').trim();
async function linksLoad(name){
 const rel=await call('hub_note',{name,file:'LINKS.md',tpl:null});
 if(!rel)return [];
 const [src]=await call('note_source',{rel});
 const out=[];let kind=null;
 for(const line of src.split('\n')){
  const h=line.match(/^##\s+(.+?)\s*$/);if(h){kind=Object.keys(linkHead).find(k=>linkHead[k]===h[1])||null;continue}
  const m=kind&&line.match(/^- (.+)$/);if(!m)continue;
  const [n,value='',scope='']=m[1].split(' | ');
  out.push({id:kind+':'+out.length,kind,name:n.trim(),value:value.trim(),scope:scope.trim(),project:name});
 }
 return out;
}
async function linksSave(name,list){
 let text='# Links · '+name+'\n\nVon Ordo gepflegt. Format: - Bezeichnung | Pfad, URL oder Befehl | Zweck\n';
 for(const [k,h] of Object.entries(linkHead)){const xs=list.filter(a=>a.kind===k);if(xs.length)text+='\n## '+h+'\n'+xs.map(a=>'- '+[clean1(a.name),clean1(a.value),clean1(a.scope)].join(' | ').replace(/( \| )+$/,'')).join('\n')+'\n'}
 const rel=await call('hub_note',{name,file:'LINKS.md',tpl:'# Links · '+name+'\n'});
 const [,stamp]=await call('note_source',{rel});
 await call('note_save',{rel,text,stamp});
}
async function resources(body,t,p){
 let all;
 try{all=await linksLoad(p.name)}catch(e){body.append(sub(String(e)));return}
 function edit(entry){
  const {d,inner}=dialog(groupName[t]+' zuordnen'),name=field('Bezeichnung',entry?.name),value=field(t==='commands'?'Befehl':'Pfad oder URL',entry?.value),scope=field(t==='skills'?'Workspace, Projekt oder Sitzung':'Herkunft oder Zweck',entry?.scope);
  const target=pick('Projekt',projects.map(p=>p.name),entry?.project||p.name,()=>{});
  const hint=sub('');
  const run=fn=>async()=>{try{await fn();d.close();active.render()}catch(e){hint.textContent=String(e)}};
  const actions=row(btn('Speichern',run(async()=>{
    if(!name.value.trim())throw new Error('Bitte eine Bezeichnung eingeben');
    const item={kind:entry?.kind||t,name:name.value.trim(),value:value.value,scope:scope.value};
    const rest=all.filter(a=>a.id!==entry?.id);
    if(target.value===p.name)await linksSave(p.name,entry?all.map(a=>a.id===entry.id?item:a):[...all,item]);
    else{await linksSave(target.value,[...await linksLoad(target.value),item]);if(entry)await linksSave(p.name,rest)}
  }),'vb solid'));
  if(entry)actions.append(btn('Zuordnung entfernen',run(()=>linksSave(p.name,all.filter(a=>a.id!==entry.id)))));
  inner.append(name,value,scope,sub('Zugeordnetes Projekt'),target,actions,hint)
 }
 const items=all.filter(a=>a.kind===t||t==='resources'&&['links','photos'].includes(a.kind));
 if(t==='skills')body.append(sub('Manuell zugeordnet.'));
 const images=[];
 if(images.length){
   const film=el('div','vfilm');
   for(const a of images){
    const src=gallery[a.value.split('/').pop()];
    const b=btn('',()=>{const {inner}=dialog(a.name),img=el('img','vpreview');img.src=src;img.alt=a.name;inner.append(img,sub(a.value),btn('Zuordnung ändern',()=>edit(a)))},'vshot',a.name);
    const img=el('img');img.src=src;img.alt=a.name;b.append(img,el('span','',a.name));film.append(b)
   }
   body.append(film)
 }
 if(!items.length)body.append(sub('Noch keine Einträge für '+p.name+'.'));
 for(const item of items.filter(x=>!images.includes(x))){
   const b=btn(item.name,()=>edit(item),'vasset');b.append(sub([item.scope,item.value].filter(Boolean).join(' · ')));
   const r=row(b);
   if(/^https?:\/\//i.test(item.value)){const a=el('a','vb','Öffnen ↗');a.href=item.value;a.rel='noopener noreferrer';a.target='_blank';r.append(a)}
   else if(item.kind==='commands')r.append(btn('Kopieren',()=>copyText(item.value)));
   body.append(r)
 }
 body.append(btn('＋ '+groupName[t],()=>edit()))
 // W28: „Links & Dateien“ zeigt darunter die Dateien des Projekts (früher eigener Baustein „Dateien“)
 if(t==='resources'&&p.files?.length){body.append(el('div','vlabel','Dateien'));for(const f of p.files)body.append(api.fileLink(f,f.split('/').pop()))}
}
function progress(pct){const tr=el('div','vtrack'),fill=el('i');fill.style.width=pct+'%';tr.append(fill);return tr}
async function content(body,i,p,render){
 const t=i.t;
 if(!p)return;
 if(groupName[t])return resources(body,t,p);
  if(t==='progress'){
  const n=p.open+p.done,pct=n?Math.round(p.done*100/n):0;
  const rw=el('div','vringrow');rw.append(window.OrdoRing(pct,{size:128,stroke:11,title:pct+' % erledigt'}),sub(p.done+' erledigt · '+p.open+' offen'));body.append(rw,btn('Aufgaben ansehen',()=>{const {inner}=dialog(p.name+' · Aufgaben');content(inner,{t:'tasks'},p,render)}));return
 }
 if(['weg','tasks'].includes(t)){
   const box=el('div','vstack'),done=field('Erledigte zeigen');done.type='checkbox';
   const refresh=async()=>{
     if(!p.tasks){box.replaceChildren(sub('Noch keine Aufgabendatei.'));return}const ts=await call('tasks',{rel:p.tasks});box.replaceChildren();
     for(const task of ts.filter(x=>done.checked||!x.done)){
       const r=api.taskRow(p.tasks,task);$('input',r)?.addEventListener('change',()=>setTimeout(()=>{if(body.closest('dialog')){refresh();render()}else render()},80));box.append(r)
     }
     if(!box.children.length)box.append(sub('Keine offenen Aufgaben.'));
   };
   done.onchange=refresh;
   body.append(row(done,sub('Erledigte zeigen'),btn('＋ Aufgabe',()=>ask('Neue Aufgabe','Was steht an?',async text=>{
    await call('new_task',{rel:p.tasks||p.path+'/TASKS.md',text,date:today()});await call('projects');refresh();render()
   }))),box);await refresh();return
 }
 if(t==='dateien'){body.append(sub(p.path));for(const f of p.files||[])body.append(api.fileLink(f,f.split('/').pop()));return}
 if(t==='sessions'||t==='handover'){body.append(sub(p.path),btn(t==='sessions'?'Chat & Terminal öffnen':'Übergabe im Terminal',()=>chat(p.name),'vb solid'));return}
 if(t==='monitor'){body.append(btn('Ordo Mobil öffnen',()=>window.UBMobil?.open()));return}
 if(t==='notepad'&&!i.copy){await vaultFile(body,p,'NOTIZEN.md','Notizen','note.'+p.name);return}
 if(memoFiles[t]){const [file,label]=memoFiles[t];await vaultFile(body,p,file,label,'memo.'+p.name+'.'+t);return} // W1: Prompts, Tagesplan im Vault
 const key=i.copy?'notepad.'+i.id:'memo.'+p.name+'.'+t;
 const f=field('Hier schreiben …',read(key,i.goal||''),'textarea');
 f.oninput=()=>save(key,f.value);body.append(f,sub('Automatisch gespeichert'));
}
const memoFiles={prompts:['PROMPTS.md','Prompts'],schedule:['TAGESPLAN.md','Tagesplan'],goals:['NOTIZEN.md','Notizen'],affirm:['NOTIZEN.md','Notizen']};
/** Notiz-Bausteine liegen als Datei im Projektordner (NOTIZEN.md, PROMPTS.md, TAGESPLAN.md) – für dich, andere Geräte und die KI lesbar. */
async function vaultFile(body,p,file,label,oldKey){
 const old=read(oldKey,'');
 const tpl='# '+label+' · '+p.name+'\n\n'+(old?old+'\n':'');
 const f=field('Hier schreiben …','','textarea'),info=sub('Wird geladen …');
 body.append(f,info);
 let rel,stamp,head='',timer;
 try{
  rel=await call('hub_note',{name:p.name,file,tpl});
  let [src,st]=await call('note_source',{rel});stamp=st;
  // Alten Text aus dem App-Speicher nur löschen, wenn er sicher in der Datei steht (sonst anhängen)
  if(old&&!src.includes(old.trim())){src=src.replace(/\n*$/,'\n\n')+old.trim()+'\n';stamp=await call('note_save',{rel,text:src,stamp})}
  const m=src.match(/^# [^\n]*\n\n?/);head=m?m[0]:'';f.value=src.slice(head.length).replace(/\n$/,'');
  if(old)try{localStorage.removeItem('ordo.vista.'+oldKey)}catch{}
  info.textContent='Gespeichert in '+rel;
 }catch(e){info.textContent=String(e);f.disabled=true;return}
 f.oninput=()=>{info.textContent='Wird gespeichert …';clearTimeout(timer);timer=setTimeout(async()=>{
  try{stamp=await call('note_save',{rel,text:(head||'# '+label+' · '+p.name+'\n\n')+f.value+'\n',stamp});info.textContent='Gespeichert in '+rel}
  catch(e){info.textContent=String(e)}
 },700)};
}
/** W1: einmalig alles aus dem App-Speicher in den Vault holen (Zuordnungen → LINKS.md, Textfelder → Dateien). Bleibt nur liegen, was nicht klappt. */
async function migrateToVault(){
 const assets=read('assets',[]);
 if(assets.length){
  const by={},left=[];for(const a of assets)(by[a.project]??=[]).push(a);
  for(const [name,list] of Object.entries(by)){
   try{
    const cur=await linksLoad(name);
    for(const a of list)if(groupName[a.kind]&&!cur.some(x=>x.kind===a.kind&&x.name===a.name&&x.value===(a.value||'')))cur.push({kind:a.kind,name:a.name,value:a.value||'',scope:a.scope||''});
    await linksSave(name,cur);
   }catch(e){console.warn('LINKS.md',name,e);left.push(...list)}
  }
  try{left.length?save('assets',left):localStorage.removeItem('ordo.vista.assets')}catch{}
 }
 for(const key of Object.keys(localStorage)){
  if(!key.startsWith('ordo.vista.memo.'))continue;
  const rest=key.slice(16),dot=rest.lastIndexOf('.'),name=rest.slice(0,dot),t=rest.slice(dot+1),text=String(read(key.slice(11),'')||'').trim();
  if(!memoFiles[t])continue;
  if(!text){localStorage.removeItem(key);continue}
  try{
   const [file,label]=memoFiles[t];
   const rel=await call('hub_note',{name,file,tpl:'# '+label+' · '+name+'\n'});
   const [src,stamp]=await call('note_source',{rel});
   const block=(t==='goals'?'## Ziele (aus dem Baustein)\n':t==='affirm'?'## Affirmationen (aus dem Baustein)\n':'')+text;
   if(!src.includes(text))await call('note_save',{rel,text:src.replace(/\n*$/,'\n\n')+block+'\n',stamp});
   localStorage.removeItem(key);
  }catch(e){console.warn('Umzug',key,e)}
 }
}
async function copyText(s){
 try{await navigator.clipboard.writeText(s);toast('Kopiert')}catch{const {inner}=dialog('Text kopieren');const v=field('Text',s,'textarea');inner.append(v);v.select()}
}
function chat(name=current){if(!window.UBTerminal)return toast('Terminal nicht verfügbar',true);const p=projects.find(x=>x.name===name);p?window.UBTerminal.openProject(p.name):window.UBTerminal.toggle(true)}

// Gespeicherte Anordnung aus dem Vault holen (falls vorhanden) und in den Zwischenspeicher legen.
const loadLayout=scope=>call("vista_layout_load",{scope}).then(raw=>{const v=raw.trim()?JSON.parse(raw):null;if(Array.isArray(v)&&v.length)save("layout."+scope,v.filter(i=>i&&typeof i.t==="string").map(i=>({...i,id:i.id||uid()})))}).catch(()=>{});
window.Vista={
 open:openProject,taskBrowser,
home:(host,list,card,extra)=>loadLayout("home").then(()=>mount({host,list,card,extra})),
 project:(host,p,ctx,B,templates,fill)=>loadLayout("project:"+p.name).then(()=>mount({host,p,fill}))
};
call('projects').then(ps=>{projects=ps;return migrateToVault()}).catch(e=>console.warn(e));
const intercept=(id,fn)=>document.getElementById(id).addEventListener('click',e=>{e.stopImmediatePropagation();fn()},true);
// W9 (Rami 21.12.): Knopf „Chats & Terminal“ oben entfällt – Terminal-Kreis in der Leiste reicht
function localAdd(kind){
 const todo=kind==='todos';
 ask(todo?'Neues Todo':'Neue Idee',todo?'Was möchtest du erledigen?':'Was möchtest du festhalten?',async text=>{
  await call(todo?'new_task':'new_idea',{text,rel:UBPath.todo,date:today()});todo?api.showTodos():api.showIdeas()
 })
}
function decoratePage(){
 const panel=$('#note>.panel'),view=panel?.dataset.route;
 if(!panel||!view||view==='home'||panel.matches('.mmwrap')||$('.phead,.vpage',panel))return;
 const h=$('h1',panel);if(!h)return;
 const header=el('div','vpage'),title=el('div','');
 const labels={projects:'Projektbibliothek',todos:'Todos',ideas:'Ideensammlung',orders:'KI-Arbeit'};
 if(!labels[view])return;
 title.append(el('h2','',labels[view]));header.append(title);
 if(view==='projects'){
   if(!$('.bhead',panel))return;
   header.append(btn('＋ Projekt',()=>ask('Projekt anlegen','Projektname',async name=>{await call('new_project',{name,date:today()});openProject(name)}),'vb solid'));
   // W21: Projekt mit KI anlegen – sie fragt, worum es geht, und schlägt Name + erste Schritte vor
   if(window.OrdoHelp)header.append(window.OrdoHelp.button(()=>({title:'Neues Projekt',place:'Neues Projekt anlegen',
    about:'Hilf mir, ein neues Projekt in Ordo anzulegen: einen kurzen Namen, optional ein Ziel und 1–5 erste Schritte. Bestehende Projekte (Namen nicht doppelt vergeben): '+projects.map(x=>x.name).join(', '),
    context:'(noch nichts)',
    format:'Nur ein JSON-Objekt, z. B. {"name":"Video Editing Pierre","ziel":"Jede Woche 5 fertige Clips","schritte":["Rohmaterial sammeln","Schnittvorlage bauen"]}. name: nur Buchstaben, Zahlen, Leerzeichen, - _ . (max. 60); schritte: 1–5 kurze Sätze; ziel darf leer sein.',
    apply:async t=>{const v=JSON.parse(t.replace(/^[^{]*/,'').replace(/[^}]*$/,''));const name=String(v.name||'').trim(),steps=(v.schritte||[]).map(String).filter(x=>x.trim()).slice(0,5);if(!name||!steps.length)throw new Error('Name oder Schritte fehlen');
     await call('first_project',{name,steps,date:today()});if(v.ziel&&window.OrdoKinds)await window.OrdoKinds.set(name,{art:'ziel',ziel:String(v.ziel)});openProject(name);return 'Projekt „'+name+'“ angelegt'}}),'vb','✦ Mit KI anlegen'));
 }else if(view==='orders'){
   header.append(btn('Chats & Terminal',()=>chat(),'vb solid'));
 } // R18: kein „＋ Todo/＋ Idee“ mehr – beide Seiten haben das Schnellfeld „Festhalten“
 h.hidden=true;panel.prepend(header);
 if(view==='ideas'){
   const quick=el('div','vcomposer'),f=field('Was möchtest du ausprobieren?');
   // W7: beim Festhalten optional gleich einem bestehenden Projekt zuordnen
   const forP=pick('Für Projekt (optional)',[['','Neues Projekt / offen'],...projects.map(p=>p.name)],'',()=>{});forP.classList.add('vforp');forP.title='Idee gehört zu einem bestehenden Projekt (Funktion, Ergänzung)';
   const submit=async()=>{if(!f.value.trim())return f.focus();const text=f.value.trim();try{
    await call('new_idea',{text,date:today()});
    if(forP.value){const hit=(await call('ideas')).filter(x=>!x.for_project&&x.text.startsWith(text)).pop();if(hit)await call('idea_for',{line:hit.line,raw:hit.raw,project:forP.value,done:false,date:today()})}
    api.showIdeas()}catch(e){toast(String(e),true)}};
   f.onkeydown=e=>{if(e.key==='Enter')submit()};quick.append(f,forP,btn('Festhalten',submit,'vb solid'));header.after(quick)
 }
}
new MutationObserver(decoratePage).observe($('#note'),{childList:true,subtree:true});
window.addEventListener('storage',e=>{
 if(!active?.host.isConnected||!e.key?.startsWith('ordo.vista.'))return;
 if(e.key.includes('layout.')||e.key.includes('note.')||e.key.includes('memo.')||e.key.includes('assets')||e.key.includes('list.')){
  if(!active.host.contains(document.activeElement)||!document.activeElement.matches('textarea,input'))call('projects').then(active.refresh)
 }
});
document.addEventListener('keydown',e=>{
 if(e.target.closest?.('dialog')&&e.key==='Escape')e.stopPropagation()
},true);
async function taskBrowser(panel){
 if(!projects.length)projects=await call('projects').catch(()=>[]); // Loop 3: Auswahl war leer, solange die Projekte-Seite nie offen war
 if(!projects.length){panel.append(el('p','muted','Projektaufgaben erscheinen hier, sobald du ein Projekt angelegt hast.'));return}
 if(!projects.some(p=>p.name===current))current=projects.find(p=>p.name!=='Beispiel')?.name||projects[0].name;
 const section=el('div','vtasks'),title=row(el('h3','','Projekte')),list=el('div','vstack');
 function draw(n){
   list.replaceChildren();const project=projects.find(p=>p.name===n);
   content(list,{t:'tasks'},project,()=>draw(n));
 }
 title.append(pick('Projekt',projects.map(p=>p.name),current,draw));
 section.append(title,list);panel.append(section);draw(current)
}
const tip=el('div','vtip');tip.hidden=true;document.body.append(tip);
for(const button of $$('#rail .rl')){
 const show=()=>{if(innerWidth<781||!button.title)return;
   tip.textContent=button.title.split(' (')[0];tip.hidden=false;
   const box=button.getBoundingClientRect();tip.style.top=box.top+4+'px';tip.style.left=box.right+19+'px'};
 button.onpointerenter=show;button.onfocus=show;
 button.addEventListener('click',()=>tip.hidden=true,true);button.onpointerleave=button.onblur=()=>tip.hidden=true;
}

})();
