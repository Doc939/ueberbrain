// Ordo Vista – Landschaft, Kopfleiste und Home (aus der Webvorschau, 17.12.2026).
function landscape(canvas, night) {
  const w=2200,h=1200,ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true}); // Zeichnen im Hauptspeicher: in WebView2 kommt die GPU-Fläche beim Start sonst schwarz zurück.
  canvas.width=w;canvas.height=h;
  let seed=127;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const ramp=(y,z,colors)=>{let g=ctx.createLinearGradient(0,y,0,z);colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g};
  const light=(x,y,r,c)=>{
    const glow=ctx.createRadialGradient(x,y,0,x,y,r);glow.addColorStop(0,c);glow.addColorStop(1,c.slice(0,7)+'00');ctx.fillStyle=glow;ctx.fillRect(x-r,y-r,r*2,r*2)
  };
  ctx.fillStyle=ramp(0,550,night?['#09101e','#25334e','#9e8381']:['#7195a0','#f3c5a5','#ffdfb4']);ctx.fillRect(0,0,w,h);
  light(1660,315,750,night?'#ffdabc30':'#ffaf6fa8');
  light(1700,310,360,night?'#fffade32':'#fff1c8cc');
  if(night)for(let i=0;i<580;i++){ctx.fillStyle='rgba(255,255,255,'+rand()*.75+')';ctx.fillRect(rand()*w,rand()*430,rand()*2,1.3)}
  const noise=Array.from({length:8192},()=>rand()-.5);
  function n(x){let i=Math.floor(x),k=x-i;return noise[i&8191]+(noise[(i+1)&8191]-noise[i&8191])*k}
  function fractal(i){let z=0;for(let j=1;j<=256;j*=2)z+=n(i*j)/Math.pow(j,.73);return z}
  for(let i=0;i<65;i++){
    const x=rand()*w,y=60+rand()*285,r=40+rand()*350;
    ctx.fillStyle=night?'#ffd8d205':'#ffefd111';ctx.beginPath();
    for(let j=0;j<=r;j+=3)ctx.lineTo(x+j,y+fractal(j/80+i*20)*12-j*.05);
    ctx.lineTo(x,y);ctx.fill()
  }
  ctx.beginPath();ctx.ellipse(1680,249,night?39:0,night?39*canvas.clientWidth*1200/(2200*canvas.clientHeight):0,0,0,Math.PI*2);ctx.fillStyle=night?'#fff7e2':'#fffbe6';ctx.fill();
  light(1680,249,138,'#fff5b653');
  const ridges=[
    [275,266,280,305,276,320,290,362,288,350,380,360,328,365,293],
    [292,268,306,330,358,303,361,401,395,366,423,452,405,337,317],
    [298,334,315,387,350,395,408,444,493,458,518,480,425,377,373],
    [223,293,315,335,404,445,468,513,470,527,548,543,505,470,446],
    [336,366,411,434,488,517,549,538,591,617,572,528,466,405,379],
    [256,320,420,469,482,556,543,582,629,667,674,621,571,526,497],
    [463,496,518,558,585,602,638,706,716,678,626,592,575,527,424],
    [380,489,516,586,639,684,702,716,775,801,735,696,637,613,507],
    [490,536,576,650,697,724,778,812,841,815,802,716,667,600,501]
  ];
  const palette=night?['#746776','#655d70','#52556a','#3e475d','#323d50','#242f44','#122536','#102030','#081622']:['#d59b83','#c08a78','#a17569','#7b6a62','#56615a','#385050','#233f40','#183436','#0d272c'];
  function tree(x,y,size){
    ctx.beginPath();ctx.moveTo(x,y-size);
    for(let k=0;k<2;k++){
      for(let j=1;j<16;j++){
        const a=k?16-j:j,wide=(k?-1:1)*size*(.025+a*(.004+rand()*.008));
        const v=y-size+size*a/14;
        ctx.lineTo(x+wide*.3,v-size*.08);ctx.lineTo(x+wide,v);ctx.lineTo(x+wide*.36,v-size*.02);
      }
    }ctx.closePath();ctx.fill()
  }
  ridges.forEach((r,i)=>{
    const ridge=x=>{let u=x/w*(r.length-1),j=Math.floor(u);return r[j]+((r[j+1]??r[j])-r[j])*(u-j)+fractal(x/153+100*i)*(i<3?55:33)};
    ctx.fillStyle=ramp(370+i*46,620+i*43,[palette[i],night?'#415068':i<5?'#dfb590':'#365655']);
    ctx.beginPath();ctx.moveTo(0,h);for(let x=0;x<=w;x++)ctx.lineTo(x,ridge(x));ctx.lineTo(w,h);ctx.fill();
    if(i>2){
      ctx.fillStyle=palette[i];
      for(let x=0;x<w;x+=.6+rand()*i*.6){const y=ridge(x);tree(x,y+3,(4+(i-3)**2*1.6)*(.35+rand()))}
    }
    if(i<6)light(1650,360,720-i*40,night?'#ecbc9921':'#ffd89c61');
    if(i>3)light(i%2?1240:870,500+i*35,290,night?'#95b8cd1c':'#ffe6c62c')
  });
  for(let i=0;i<170;i++){
    let x=rand()**1.5*295;if(i%2)x=w-x;
    ctx.fillStyle=night?'#091420':'#0a2427';
    const ht=(218+rand()*145)*(1-Math.min(x,w-x)/470);
    ctx.fillRect(x-1,860-ht,2,ht);
    for(let k=1;k<80;k++){
      const y=860-ht+k*ht/81;
      for(let d of [-1,1]){
        const v=d*(1.3+ht*(.014+.0012*k)*(.24+rand()));
        ctx.beginPath();ctx.moveTo(x,y-7);
        for(let l=1;l<20;l++)ctx.lineTo(x+v*l/20,y+(l/26)*Math.abs(v)+rand()*8-5);
        ctx.lineTo(x,y+5);ctx.fill()
      }
    }
  }
  if(!night){
    light(1680,248,144,'#ffecacb5');
    ctx.fillStyle='#fffae1';ctx.beginPath();ctx.ellipse(1680,248,42,42*canvas.clientWidth*1200/(2200*canvas.clientHeight),0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#4b3b3380';
    for (const [x,y,z] of [[1430,212,9],[1480,188,12],[1540,175,6],[1400,193,5],[1510,225,7]]){
      ctx.beginPath();ctx.lineWidth=z/5;ctx.moveTo(x-z,y-z*.24);ctx.quadraticCurveTo(x-z*.25,y-z*.3,x,y+z*.32);ctx.quadraticCurveTo(x+z*.4,y-z*.4,x+z,y-z*.52);ctx.stroke()
    }
  }
  const shade=ctx.createLinearGradient(0,0,w*.71,0);
  shade.addColorStop(0,'#061b27b0');shade.addColorStop(.52,'#11263770');shade.addColorStop(1,'#12263700');ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
  ctx.fillStyle=ramp(560,1060,['#0d252600',night?'#080f17':'#10292d']);ctx.fillRect(0,560,w,h-560);
  let img=ctx.getImageData(0,0,w,h);
  for(let i=0;i<img.data.length;i+=4){const g=(rand()+rand()-1)*8;for(let c=0;c<3;c++)img.data[i+c]+=g}
  ctx.putImageData(img,0,0)
}
(async function(){
'use strict';
const one=(s,r=document)=>r.querySelector(s),all=(s,r=document)=>[...r.querySelectorAll(s)];
const node=(tag,c,txt)=>{const a=document.createElement(tag);a.className=c;if(txt)a.textContent=txt;return a};
const glyph=(path,size=19)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
const arrow='M4 12h16M14 6l6 6-6 6',chev='M9 6l6 6-6 6';
const marks=[
 ['#17262b','#041618','M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M3 16C-2 7 28 2 21 9S4 22 3 16'],
 ['#678be7','#273d83','M3 17l6-7 4 4 8-10m-6 0h6v6M4 21h16'],
 ['#9a70e6','#4a3394','M8 6l-6 6 6 6m8-12 6 6-6 6m-2-15-4 18'],
 ['#ff9369','#cf3951','M12 20S2 14 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 6-10 12-10 12Z'],
 ['#efb056','#cc5424','M3 8l9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 18l9 5 9-5'],
 ['#43b9a2','#09665f','M2 12h5l3-9 4 18 3-9h5']
];
const names=['Ordo','MT5-Scalper','Open-Source','Date-Pot','Product-Hunt-Daily','Trade-Watch'];
const mark=name=>{if(window.OrdoMeta)return window.OrdoMeta.mark(name);let i=names.indexOf(name);let [a,b,path]=marks[i<0?1+name.length%5:i];const el=node('span','crest');el.style.background='linear-gradient(145deg,'+a+','+b+')';el.innerHTML=i===0?one('.ordomark').outerHTML:glyph(path,21);return el};
// Die Landschaft wird auf eine unsichtbare Zeichenfläche gemalt und als Bild gezeigt: WebView2 verwirft Zeichenflächen, sobald das Fenster verdeckt ist.
const canvas=node('canvas','mountainSource');canvas.setAttribute('aria-hidden','true');canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;visibility:hidden;pointer-events:none;z-index:-4';document.body.prepend(canvas);
const scenery=node('img','mountains');scenery.alt='';scenery.setAttribute('aria-hidden','true');document.body.prepend(scenery);
// Erst zeichnen, wenn das Fenster sichtbar ist und eine Größe hat (Tauri zeigt es nach dem Start).
const repaint=()=>{const sc=document.documentElement.dataset.scene;if(sc&&sc!=='berge')return;if(!canvas.clientHeight||document.hidden)return requestAnimationFrame(repaint);landscape(canvas,document.documentElement.dataset.mode==='dunkel');scenery.src=canvas.toDataURL('image/jpeg',.92);canvas.width=canvas.height=1};
// ---------- Aussehen: Hintergrund, Oberfläche, Farbpalette (für alle verständlich, ein Dialog) ----------
const LOOK='ordo.vista.look',CUSTOM='ordo.vista.scene.custom';
const SCENES={berge:['Berge',''],daemmerung:['Dämmerung','linear-gradient(160deg,#2b2f5a 0%,#8a4f7d 48%,#f2a07b 100%)'],ozean:['Ozean','linear-gradient(170deg,#0b2a43 0%,#14607a 55%,#5fb3b3 100%)'],wald:['Wald','linear-gradient(165deg,#0f241c 0%,#24513b 55%,#8fb37d 100%)'],wueste:['Wüste','linear-gradient(170deg,#5b3a29 0%,#c47e4f 50%,#f3d3a3 100%)'],aurora:['Polarlicht','radial-gradient(120% 80% at 20% 10%,#3fd3a3aa,transparent 60%),radial-gradient(90% 70% at 85% 20%,#7a5cf0aa,transparent 60%),linear-gradient(#071521,#0c2233)'],graphit:['Graphit','linear-gradient(160deg,#1c2125,#3a4248)'],hell:['Hell','linear-gradient(160deg,#eef1ee,#d9e2df)'],eigen:['Eigenes Bild','']};
const SURFACES={glas:['Glas','Durchscheinend, weich','linear-gradient(135deg,#ffffffb0,#ffffff55)'],matt:['Matt','Ruhig, ohne Spiegelung','linear-gradient(#f4f5f2,#f4f5f2)'],glanz:['Glänzend','Klar, mit Lichtkante','linear-gradient(160deg,#ffffff 0%,#ffffff70 45%,#dfe9e6 100%)']};
const PALETTES={salbei:['Salbei','#10644f'],ozean:['Ozean','#1c5e8a'],lavendel:['Lavendel','#5a49b0'],koralle:['Koralle','#b0453a'],graphit:['Graphit','#2e393f'],sand:['Sand','#8a5a1c']};
const look=()=>{const d={scene:'berge',surface:'glas',palette:'salbei'};try{return Object.assign(d,JSON.parse(localStorage.getItem(LOOK)||'{}'))}catch{return d}};
function applyLook(){
 const l=look(),root=document.documentElement.dataset;let scene=SCENES[l.scene]?l.scene:'berge';
 const custom=scene==='eigen'&&localStorage.getItem(CUSTOM);if(scene==='eigen'&&!custom)scene='berge';
 root.scene=scene;root.surface=SURFACES[l.surface]?l.surface:'glas';root.palette=PALETTES[l.palette]?l.palette:'salbei';
 document.body.style.background=SCENES[scene][1]?SCENES[scene][1]+' fixed':'';
 if(scene==='eigen')scenery.src=custom;else if(scene==='berge')repaint();
}
function setLook(part){localStorage.setItem(LOOK,JSON.stringify({...look(),...part}));applyLook()}
function shrink(file){return new Promise((ok,fail)=>{const img=new Image();img.onload=()=>{const s=Math.min(1,2400/img.width),c=document.createElement('canvas');c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(img.src);ok(c.toDataURL('image/jpeg',.86))};img.onerror=()=>fail(new Error('Bild nicht lesbar'));img.src=URL.createObjectURL(file)})}
function openLook(){
 const d=document.createElement('dialog');d.className='vd vlook';const inner=node('div','vdin');
 const head=node('div','vrow');const close=node('button','vi','×');close.title='Schließen';close.setAttribute('aria-label','Schließen');close.onclick=()=>d.close();
 const help=window.OrdoHelp?.button(()=>({title:'Aussehen',place:'Aussehen (Hintergrund, Oberfläche, Farbpalette, hell/dunkel)',
  about:'Wählbar: scene = '+Object.entries(SCENES).filter(([k])=>k!=='eigen'||localStorage.getItem(CUSTOM)).map(([k,[l]])=>k+' ('+l+')').join(', ')+'; surface = '+Object.entries(SURFACES).map(([k,[l,dsc]])=>k+' ('+l+': '+dsc+')').join(', ')+'; palette = '+Object.entries(PALETTES).map(([k,[l]])=>k+' ('+l+')').join(', ')+'; mode = auto (wie Gerät), hell, dunkel.',
  context:JSON.stringify({...look(),mode:window.UBHome?.getMode?.()||'auto'}),
  format:'Nur ein JSON-Objekt, z. B. {"scene":"ozean","surface":"glas","palette":"ozean","mode":"dunkel"}. Nur die Werte aus der Liste.',
  apply:t=>{const v=JSON.parse(t.replace(/^[^{]*/,'').replace(/[^}]*$/,''));const part={};if(SCENES[v.scene])part.scene=v.scene;if(SURFACES[v.surface])part.surface=v.surface;if(PALETTES[v.palette])part.palette=v.palette;if(!Object.keys(part).length&&!v.mode)throw new Error('Kein gültiger Vorschlag');setLook(part);if(['auto','hell','dunkel'].includes(v.mode))window.UBHome?.setMode?.(v.mode);if(d.open)draw();return 'Aussehen übernommen'}}),'vb');
 head.append(node('h2','','Aussehen'),...(help?[help]:[]),close);d.append(head,inner);
 const tile=(label,bg,on,pick)=>{const b=node('button','vltile');b.type='button';b.setAttribute('aria-pressed',String(on));const i=node('i','');i.style.background=bg;b.append(i,document.createTextNode(label));b.onclick=pick;return b};
 const draw=()=>{
  inner.replaceChildren();const l=look();
  inner.append(node('h3','','Hintergrund'),node('p','','Wähle ein Motiv oder lade ein eigenes Bild.'));
  const scenes=node('div','vlrow');
  for(const [id,[label,css]] of Object.entries(SCENES)){
   if(id==='eigen')continue;
   scenes.append(tile(label,id==='berge'?'linear-gradient(170deg,#7195a0,#f3c5a5 45%,#385050 75%,#0d272c)':css,l.scene===id,()=>{setLook({scene:id});draw()}))
  }
  const custom=localStorage.getItem(CUSTOM),file=document.createElement('input');file.type='file';file.accept='image/*';file.hidden=true;
  file.onchange=async()=>{const f=file.files[0];if(!f)return;try{const url=await shrink(f);localStorage.setItem(CUSTOM,url);setLook({scene:'eigen'});draw()}catch(e){window.UBPanels.toast(e.name==='QuotaExceededError'?'Bild zu groß zum Speichern':String(e.message||e),true)}};
  scenes.append(tile(custom?'Eigenes Bild':'＋ Eigenes Bild',custom?'center/cover url("'+custom+'")':'repeating-linear-gradient(45deg,#ffffff18 0 6px,#00000010 6px 12px)',l.scene==='eigen'&&!!custom,()=>custom&&l.scene!=='eigen'?(setLook({scene:'eigen'}),draw()):file.click()),file);
  inner.append(scenes);
  if(custom){const swap=node('button','vb','Anderes Bild wählen');swap.type='button';swap.onclick=()=>file.click();inner.append(swap)}
  inner.append(node('h3','','Oberfläche'),node('p','','Wie Karten und Leisten wirken.'));
  const surf=node('div','vlrow');for(const [id,[label,desc,bg]] of Object.entries(SURFACES)){const t=tile(label,bg,l.surface===id,()=>{setLook({surface:id});draw()});t.title=desc;surf.append(t)}inner.append(surf);
  inner.append(node('h3','','Farbpalette'),node('p','','Akzentfarbe für Knöpfe, Balken und Markierungen.'));
  const pal=node('div','vlrow');for(const [id,[label,c]] of Object.entries(PALETTES))pal.append(tile(label,c,l.palette===id,()=>{setLook({palette:id});draw()}));inner.append(pal);
  const more=node('button','vb','Zentrale und weitere Einstellungen …');more.type='button';more.onclick=()=>{d.close();window.UBHome?.design()};
  const reset=node('button','vb','Zurücksetzen');reset.type='button';reset.onclick=()=>{localStorage.removeItem(LOOK);applyLook();draw()};
  const row=node('div','vrow');row.append(reset,more);inner.append(row,node('p','','Hell oder Dunkel schaltest du mit dem Mond-Knopf in der linken Leiste.'));
 };
 draw();document.body.append(d);d.onclose=()=>d.remove();d.onclick=e=>{if(e.target===d)d.close()};d.showModal();
}
document.getElementById('designBtn')?.addEventListener('click',e=>{e.stopImmediatePropagation();e.preventDefault();openLook()},true);
window.VistaLook={open:openLook,apply:applyLook};
applyLook();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)repaint()});let resize;window.addEventListener("resize",()=>{clearTimeout(resize);resize=setTimeout(repaint,240)});
new MutationObserver(repaint).observe(document.documentElement,{attributes:true,attributeFilter:['data-mode']});
const bar=one('#bar'),rail=one('#rail'),note=one('#note');
const brand=node('button','vistaBrand');brand.innerHTML=one('.ordomark').outerHTML+'Ordo';brand.onclick=()=>window.UBPanels.home();bar.prepend(brand);
const homeInfo=await window.__TAURI__.core.invoke('home').catch(()=>({}));const owner=homeInfo.owner||'';const profile=node('button','vistaProfile',(owner.match(/\b\p{L}/gu)||['⚙']).slice(0,2).join('').toUpperCase());profile.title='Einstellungen';profile.onclick=()=>one('#settingsBtn').click();profile.hidden=true; // W10 (Rami 21.12.): Profil-Knopf oben gestrichen (doppelt zum Zahnrad)
const narrow=matchMedia('(max-width:1190px)');
const labelSearch=()=>{one('#q').placeholder=narrow.matches?'Suchen':'Suchen …'};
narrow.addEventListener('change',labelSearch);labelSearch();
for(const b of all('.rl',rail))b.setAttribute('aria-label',b.title);
const allProjects=await window.__TAURI__.core.invoke('projects');
const invoke=window.__TAURI__.core.invoke;
let selected=localStorage.getItem('ordo.vista.selected')||'';
const data=n=>allProjects.find(x=>x.name===n);
const number=p=>Math.round(100*p.done/Math.max(1,p.done+p.open));
const open=n=>{window.UBPanels.api.setProjects(allProjects);window.UBPanels.api.showProject(n)};
const FOCUS='ordo.vista.focus';
// W17/W20: Workflow als Schrittliste (Datei bleibt WORKFLOW.md); W21: ✦ Mit KI anpassen
const WF_TPL=n=>'# Workflow · '+n+'\n\nWas soll passieren, wenn du in Ordo auf ▶ Workflow drückst? Schreib den Ablauf in Schritten.\n\nKI: Claude\n\n## Ablauf\n1. \n\n## Ergebnis\n- Wohin kommt das Ergebnis, was soll am Ende gemeldet werden?\n\n## Regeln\n- Vor dem Löschen, Veröffentlichen oder Bezahlen immer nachfragen.\n';
const WF_HINT='- Wohin kommt das Ergebnis, was soll am Ende gemeldet werden?';
function wfParse(src){
 const o={intro:'',ki:'Claude',steps:[],result:'',rules:[],extra:''};
 const parts=String(src).replace(/\r/g,'').split(/^##\s+/m);
 const top=parts.shift().replace(/^#[^\n]*\n?/,'');
 o.ki=(top.match(/^KI:\s*(Claude|Codex|Gemini)\b/im)||[])[1]||'Claude';
 o.intro=top.replace(/^KI:.*$/im,'').trim();
 for(const p of parts){
  const nl=p.indexOf('\n'),head=(nl<0?p:p.slice(0,nl)).trim(),body=nl<0?'':p.slice(nl+1).trim();
  if(/^ablauf/i.test(head))o.steps=body.split('\n').map(l=>l.replace(/^\s*(\d+[.)]|[-*])\s*/,'').trim()).filter(Boolean);
  else if(/^ergebnis/i.test(head))o.result=body===WF_HINT?'':body.replace(/^\s*[-*]\s*/gm,'').trim();
  else if(/^regeln/i.test(head))o.rules=body.split('\n').map(l=>l.replace(/^\s*[-*]\s*/,'').trim()).filter(Boolean);
  else o.extra+='## '+p.trimEnd()+'\n\n';
 }
 return o;
}
function wfText(name,o){
 const steps=o.steps.map(s=>s.trim()).filter(Boolean);
 return '# Workflow · '+name+'\n\n'+(o.intro?o.intro+'\n\n':'')+'KI: '+o.ki+'\n\n## Ablauf\n'+(steps.length?steps.map((s,i)=>(i+1)+'. '+s.replace(/\n+/g,' ')).join('\n'):'1. ')+'\n\n## Ergebnis\n'+(o.result.trim()?o.result.trim().split('\n').map(l=>'- '+l.trim()).filter(l=>l!=='- ').join('\n'):WF_HINT)+'\n\n## Regeln\n'+o.rules.map(r=>'- '+r).join('\n')+'\n'+(o.extra?'\n'+o.extra.trimEnd()+'\n':'');
}
async function workflow(name,start){
 const invoke=window.__TAURI__.core.invoke;
 try{
  const rel=await invoke('hub_note',{name,file:'WORKFLOW.md',tpl:WF_TPL(name)});
  const [src,stamp]=await invoke('note_source',{rel});
  const o=wfParse(src);
  if(start&&o.steps.some(s=>s.trim())){await window.UBTerminal?.runIn?.(name,'Workflow für das Projekt „'+name+'“ (Ordo-Knopf ▶): Lies WORKFLOW.md in diesem Ordner und führe den Ablauf Schritt für Schritt aus. Halte dich an die Regeln dort. Wenn du etwas brauchst oder unsicher bist, frag mich und warte. Am Ende: kurzes Ergebnis in 2–3 Sätzen.',o.ki);return o.ki}
  const d=document.createElement('dialog');d.className='vd vwf';
  const inner=node('div','vdin'),mk=(t,fn,cls)=>{const b=document.createElement('button');b.type='button';b.className='vb'+(cls?' '+cls:'');b.textContent=t;b.onclick=fn;return b};
  const area=(v,ph,rows=2)=>{const t=document.createElement('textarea');t.value=v;t.placeholder=ph;t.rows=rows;const fit=()=>{t.style.height='auto';t.style.height=t.scrollHeight+2+'px'};t.addEventListener('input',fit);requestAnimationFrame(fit);return t};
  const head=node('div','vrow wfhead');head.append(node('h2','','Workflow · '+name));
  const ki=document.createElement('select');ki.className='wfki';ki.title='Welche KI den Workflow ausführt';for(const k of ['Claude','Codex','Gemini'])ki.add(new Option(k,k));ki.value=o.ki;ki.onchange=()=>o.ki=ki.value;
  const help=window.OrdoHelp?.button(()=>({title:'Workflow · '+name,place:'Workflow-Editor für das Projekt „'+name+'“',about:'Ein Workflow ist eine Schrittliste, die eine KI auf Knopfdruck (▶ Workflow) im Projektordner abarbeitet. Hilf mir, den Ablauf zu beschreiben oder zu ändern: was die KI tun soll, wohin das Ergebnis kommt, welche Regeln gelten.',context:wfText(name,o),format:'Markdown wie im aktuellen Stand: „# Workflow · '+name+'“, eine Zeile „KI: Claude|Codex|Gemini“, dann „## Ablauf“ mit nummerierten Schritten (je ein Satz), „## Ergebnis“ mit Stichpunkten, „## Regeln“ mit Stichpunkten.',apply:t=>{const n=wfParse(t);if(!n.steps.length)throw new Error('Im Vorschlag fehlen die Schritte');Object.assign(o,{ki:n.ki,steps:n.steps,result:n.result,rules:n.rules.length?n.rules:o.rules});ki.value=o.ki;res.value=o.result;rules.value=o.rules.join('\n');draw();return 'Vorschlag eingesetzt – prüfen und speichern'}}),'vb okbtn');
  const x=mk('×',()=>d.close(),'vi');x.title='Schließen';
  head.append(node('span','spacer'),...(help?[help]:[]),ki,x);
  const intro=node('p','wfintro','Schreib in Schritten, was die KI tun soll, wenn du auf ▶ Workflow drückst. Ein Schritt pro Feld, mit ⋮⋮ verschieben.');
  const list=node('div','wfsteps'),res=area(o.result,'Wohin kommt das Ergebnis, was soll am Ende gemeldet werden?'),rules=area(o.rules.join('\n'),'Eine Regel pro Zeile, z. B. Vor dem Löschen immer nachfragen',3);
  res.oninput=()=>o.result=res.value;rules.oninput=()=>o.rules=rules.value.split('\n').map(s=>s.trim()).filter(Boolean);
  let drag=null;
  const draw=()=>{
   if(!o.steps.length)o.steps=[''];
   list.replaceChildren();
   o.steps.forEach((s,i)=>{
    const r=node('div','wfstep'),h=node('span','wfgrip','⋮⋮'),n=node('b','',String(i+1)),t=area(s,i?'Nächster Schritt …':'Erster Schritt, z. B. Neue Videos im Ordner Rohmaterial sichten'),del=mk('×',()=>{o.steps.splice(i,1);draw()},'vi');
    h.title='Ziehen zum Verschieben';del.title='Schritt entfernen';
    t.oninput=()=>{o.steps[i]=t.value};t.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();o.steps.splice(i+1,0,'');draw();list.children[i+1]?.querySelector('textarea').focus()}};
    h.onpointerdown=()=>{r.draggable=true};r.ondragstart=e=>{drag=i;e.dataTransfer.effectAllowed='move';r.classList.add('drag')};r.ondragend=()=>{r.draggable=false;r.classList.remove('drag');drag=null};
    r.ondragover=e=>{if(drag===null||drag===i)return;e.preventDefault();const [m]=o.steps.splice(drag,1);o.steps.splice(i,0,m);drag=i;draw();list.children[i]?.classList.add('drag')};
    r.append(h,n,t,del);list.append(r);
   });
  };
  draw();
  const add=mk('+ Schritt',()=>{o.steps.push('');draw();list.lastChild?.querySelector('textarea').focus()});
  const saveIt=async go=>{try{await invoke('note_save',{rel,text:wfText(name,o),stamp});d.close();if(go)workflow(name,true)}catch(e){window.UBPanels.toast(String(e),true)}};
  const row=node('div','vrow wffoot');row.append(mk('Abbrechen',()=>d.close()),node('span','spacer'),mk('Speichern',()=>saveIt(false)),mk('Speichern & starten',()=>saveIt(true),'solid'));
  inner.append(intro,node('h3','','Ablauf'),list,add,node('h3','','Ergebnis'),res,node('h3','','Regeln'),rules);
  d.append(head,inner,row);
  document.body.append(d);d.onclose=()=>d.remove();d.showModal();list.querySelector('textarea')?.focus();
 }catch(e){window.UBPanels.toast(String(e),true)}
 return null;
}
const KINDS={arbeiten:['Arbeiten','Woran du gerade arbeitest'],ueberwachen:['Überwachen','KI-Workflow beobachten'],ziel:['Ziel','Ein Ziel, das du verfolgst']};
const squashName=s=>(s||'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const ordersOf=(o,n)=>{const k=squashName(n);return{open:(o?.orders||[]).filter(x=>!x.done&&squashName(x.text).includes(k)),runs:(o?.runs||[]).filter(r=>r.status==='läuft'&&squashName(r.order).includes(k))}};
let orders=null;const loadOrders=()=>invoke('orders').then(o=>orders=o).catch(()=>orders={orders:[],runs:[]});
const guessKind=p=>{const k=window.OrdoKinds?.get(p.name)?.art;if(k==='ziel')return'ziel';const m=ordersOf(orders,p.name);return m.runs.length||m.open.length?'ueberwachen':k==='dauerhaft'?'arbeiten':p.stage?.goal&&!p.stage.finished?'ziel':'arbeiten'};
function readFocus(){try{const f=JSON.parse(localStorage.getItem(FOCUS));if(Array.isArray(f))return f.filter(x=>data(x.name))}catch{}return null}
function saveFocus(f){const s=JSON.stringify(f);localStorage.setItem(FOCUS,s);invoke('vista_layout_save',{scope:'fokus',data:s}).catch(e=>window.UBPanels.toast('Fokus nicht im Vault gespeichert: '+e,true))}
try{const v=await invoke('vista_layout_load',{scope:'fokus'});if(v)localStorage.setItem(FOCUS,v)}catch{}
// R12: ☆ für den Fokus auch in der Projektbibliothek und im Projektkopf
window.OrdoFocus={has:n=>(readFocus()||[]).some(x=>x.name===n),toggle:n=>{const f=readFocus()||[];const on=f.some(x=>x.name===n);const p=data(n);saveFocus(on?f.filter(x=>x.name!==n):[...f,{name:n,kind:p?guessKind(p):'arbeiten'}]);document.dispatchEvent(new CustomEvent('ordo-focus',{detail:{name:n,on:!on}}));return !on}};
await loadOrders();await window.OrdoKinds?.ready;
// Projektart geändert (Projektkopf): Fokus-Karten folgen – Ziel → Ziel-Karte, dauerhaft → Arbeiten
document.addEventListener('ordo-kinds',e=>{const f=readFocus();if(!f)return;const x=f.find(v=>v.name===e.detail.name);if(!x)return;const art=e.detail.entry?.art;const want=art==='ziel'?'ziel':art==='dauerhaft'&&x.kind==='ziel'?'arbeiten':x.kind;if(want===x.kind)return;x.kind=want;saveFocus(f);const box=one('.focusMany');if(box){focus(box);syncStars()}});
function startFocus(){
 const norm=s=>(s||'').replace(/\.md$/,'').toLowerCase();
 let names=(homeInfo.focus||[]).map(x=>allProjects.find(p=>norm(p.roadmap)===norm(x))?.name).filter(Boolean);
 if(!names.length&&data(selected))names=[selected];
 if(!names.length)names=[...allProjects].sort((a,b)=>b.open-a.open).slice(0,2).map(p=>p.name);
 return [...new Set(names)].slice(0,4).map(name=>({name,kind:guessKind(data(name))}));
}
const agoText=s=>s<90?'gerade eben':s<3600?'vor '+Math.round(s/60)+' Min.':s<86400?'vor '+Math.round(s/3600)+' Std.':'vor '+Math.round(s/86400)+' Tagen';
const fbar=v=>{const t=node('span','fBar'),f=node('i','');f.style.width=Math.max(0,Math.min(100,v))+'%';t.append(f);return t};
function pickProject(after){
 const f=readFocus()||[],d=document.createElement('dialog');d.className='vd';const inner=node('div','vdin');
 const head=node('div','vrow'),close=node('button','vi','×');close.title='Schließen';close.onclick=()=>d.close();head.append(node('h2','','Projekt in den Fokus'),close);
 const q=node('input','vin');q.placeholder='Projekt suchen';const list=node('div','fPick');
 const draw=()=>{list.replaceChildren();for(const p of allProjects){if(f.some(x=>x.name===p.name)||!p.name.toLowerCase().includes(q.value.toLowerCase()))continue;const b=node('button','fPickRow');b.type='button';b.append(mark(p.name),node('span','',p.name),node('small','',p.open+' offen'));b.onclick=()=>{f.push({name:p.name,kind:guessKind(p)});saveFocus(f);d.close();after()};list.append(b)}if(!list.childElementCount)list.append(node('p','','Kein weiteres Projekt gefunden.'))};
 q.oninput=draw;draw();inner.append(q,list);d.append(head,inner);document.body.append(d);d.onclose=()=>d.remove();d.onclick=e=>{if(e.target===d)d.close()};d.showModal();q.focus();
}
function focusCard(entry,redraw){
 const p=data(entry.name),c=node('article','fCard');c.dataset.kind=entry.kind;
 const top=node('div','fTop'),name=node('button','fTitle');name.type='button';name.append(mark(p.name),node('span','',p.name));name.title='Projekt öffnen';name.onclick=()=>open(p.name);
 const kind=document.createElement('select');kind.className='fKind';kind.title='Art: wie Ordo dieses Projekt zeigt';
 for(const [id,[label,desc]] of Object.entries(KINDS)){const o=new Option(label,id);o.title=desc;kind.add(o)}kind.value=entry.kind;
 kind.onchange=()=>{const f=readFocus()||[];const e=f.find(x=>x.name===p.name);if(e)e.kind=kind.value;saveFocus(f);const K=window.OrdoKinds,k=K?.get(p.name);if(K&&kind.value==='ziel'&&k?.art!=='ziel')K.set(p.name,{...(k||{}),art:'ziel'});else if(K&&kind.value==='arbeiten'&&k?.art==='ziel')K.set(p.name,{art:'dauerhaft'});redraw()};
 const drop=node('button','fDrop','×');drop.type='button';drop.title='Aus dem Fokus nehmen';drop.setAttribute('aria-label',drop.title);
 drop.onclick=()=>{saveFocus((readFocus()||[]).filter(x=>x.name!==p.name));redraw()};
 top.append(name,kind,drop);c.append(top);
 const body=node('div','fBody'),foot=node('div','fFoot');
 const go=node('button','fGo');go.type='button';go.innerHTML='Öffnen '+glyph(arrow,15);go.onclick=()=>open(p.name);
 const nextText=(p.next||'').replace(/^▶\s*Jetzt:\s*/,'').replace(/\[\[([^\]|]+?)(?:\|([^\]]+))?\]\]/g,(m,a,b)=>b||a.split('/').pop());
 if(entry.kind==='ueberwachen'){
  const m=ordersOf(orders,p.name),wait=m.open.find(x=>x.waiting);
  const state=m.runs.length?['laeuft',m.runs.length+' KI '+(m.runs.length>1?'arbeiten':'arbeitet')+' gerade']:wait?['wartet','Wartet auf dich: '+(wait.waiting||'')]:m.open.length?['offen',m.open.length+' KI-Auftrag'+(m.open.length>1?'e':'')+' offen']:['ruhig','Keine KI aktiv'];
  const st=node('div','fState');st.dataset.state=state[0];st.append(node('i',''),node('span','',state[1]));
  const last=node('div','fMeta','Letzte Änderung wird geladen …');
  invoke('project_last_change',{name:p.name}).then(r=>{last.textContent=r?'Letzte Änderung '+agoText(r.ago)+' · '+r.path.split('/').pop():'Noch keine Dateien'}).catch(()=>{last.textContent=''});
  body.append(st,last);
  const term=node('button','fGo fPlain fIcon','›_');term.type='button';term.title='Terminal (Chat zu diesem Projekt)';term.setAttribute('aria-label','Terminal');term.onclick=()=>window.UBTerminal?.openProject?window.UBTerminal.openProject(p.name):window.UBTerminal?.toggle(true);
  // W17 (Rami 21.12.): Workflow-Projekt – WORKFLOW.md beschreibt den Ablauf, ▶ startet ihn (nur auf Klick)
  const run=node('button','fGo fRun','▶ Workflow');run.type='button';run.title='Workflow starten: die KI arbeitet WORKFLOW.md in diesem Projekt ab';
  const edit=node('button','fGo fPlain fEditWf','✎');edit.type='button';edit.title='Ablauf bearbeiten (WORKFLOW.md)';edit.setAttribute('aria-label',edit.title);
  let wfKi='Claude';
  run.onclick=()=>workflow(p.name,true).then(k=>{if(k)wfKi=k});
  edit.onclick=()=>workflow(p.name,false);
  const paint=()=>{
   if(!c.isConnected)return clearInterval(tick);
   const w=window.UBTerminal?.state?.(p.name,wfKi);if(!w)return;
   const v=w.busy?['laeuft','Workflow läuft …']:w.waiting?['wartet','Workflow wartet auf dich: '+w.last]:w.ran?['fertig','Workflow fertig: '+w.last]:null;
   if(!v)return;st.dataset.state=v[0];st.lastChild.textContent=v[1];st.title='Zum Workflow-Chat';st.style.cursor='pointer';st.onclick=w.open;run.disabled=w.busy;
  };
  const tick=setInterval(paint,2500);setTimeout(paint,300);
  go.innerHTML=glyph(arrow,15);go.title='Öffnen';go.classList.add('fIcon');go.setAttribute('aria-label','Öffnen');
  foot.append(run,edit,term,go);
 }else if(entry.kind==='ziel'){
  const s=p.stage,own=window.OrdoKinds?.get(p.name);
  const goalEl=node('div','fGoal',own?.ziel||s?.goal||nextText||'Noch kein Ziel festgelegt');
  const lab=node('div','fLabel','Ziel');if(own?.bis)lab.append(node('span','fUntil',' · '+window.OrdoKinds.untilText(own.bis)));
  if(!own?.ziel&&!s?.goal){goalEl.classList.add('fGoalSet');goalEl.title='Ziel festlegen';goalEl.onclick=()=>window.OrdoKinds?.edit(p.name,{goal:''})}
  goalEl.title=goalEl.textContent;
  const gcol=node('div','fCol');gcol.append(lab,goalEl);
  // Roadmap ohne Etappen (z. B. Vorlage mit „Meilensteine“): Ziel aus dem Frontmatter `ziel:` holen
  if(!own?.ziel&&!s?.goal&&p.roadmap)window.__TAURI__.core.invoke('roadmap',{rel:p.roadmap}).then(r=>{if(r?.goal)goalEl.textContent=r.goal}).catch(()=>{});
  const gpct=s?(s.finished?100:100*Math.max(0,s.cur-1)/Math.max(1,s.total)):number(p);
  if(s)gcol.append(node('div','fMeta','Etappe '+s.cur+' von '+s.total+(s.name?' · '+s.name:'')));
  else gcol.append(node('div','fMeta',p.open+' offen'));
  const grow=node('div','fRow');grow.append(window.OrdoRing(gpct,{size:68,title:s?'Etappe '+s.cur+' von '+s.total:number(p)+' % erledigt'}),gcol);body.append(grow);
  foot.append(go);
 }else{
  const nx=node('div','fNext',nextText||(p.open?p.open+' offene Aufgaben':'Alles erledigt'));nx.title=nx.textContent;
  const col=node('div','fCol');col.append(node('div','fLabel','Nächster Schritt'),nx);
  const row=node('div','fRow');row.append(window.OrdoRing(number(p),{size:68,title:number(p)+' % erledigt'}),col);body.append(row);
  foot.append(node('span','fMeta',p.open+' offen · '+p.done+' erledigt'),go);
 }
 c.append(body,foot);return c;
}
function focus(box){
 const pop=one('.vpoptop',box);box.replaceChildren();box.classList.add('focusMany');
 const head=node('div','fHead');const label=node('div','focusHead');label.innerHTML=glyph('M8 3H4Q3 3 3 4V8M16 3H20Q21 3 21 4V8M3 16V20Q3 21 4 21H8M21 16V20Q21 21 20 21H16M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',17)+'Projekte im Fokus';
 const add=node('button','fAdd','＋ Projekt');add.type='button';add.title='Weiteres Projekt in den Fokus nehmen';add.onclick=()=>pickProject(redraw);
 head.append(label,add);
 let f=readFocus();if(!f){f=startFocus();saveFocus(f)}
 const grid=node('div','fGrid');
 const redraw=()=>{focus(box);syncStars()};
 const rank=n=>{const p=window.OrdoMeta?.prio(n);return p?window.OrdoMeta.PRIO.indexOf(p):1.5}; // R10: hoch zuerst
 for(const e of [...f].sort((a,b)=>rank(a.name)-rank(b.name)))grid.append(focusCard(e,redraw));
 if(!f.length){const empty=node('button','fEmpty');empty.type='button';empty.append(node('b','','Noch kein Projekt im Fokus'),node('span','','Wähle Projekte, an denen du arbeitest, die eine KI für dich erledigt oder die ein Ziel verfolgen.'));empty.onclick=add.onclick;grid.append(empty)}
 if(pop)box.append(pop);box.append(head,grid);
 // R12: statt „Aktive Projekte“ eine Zeile zur Bibliothek
 invoke('board').then(b=>{const act=(b.projects||[]).filter(x=>x.column==='Aktiv'&&!f.some(e=>e.name===x.name)).length;if(!act||!box.isConnected)return;
  const more=node('button','fMore','+ '+act+' weitere aktive →');more.type='button';more.onclick=()=>window.UBPanels.api.showProjects();const fh=head.querySelector('.focusHead');if(fh)fh.after(more);else box.append(more)}).catch(()=>{});
}
let deskList=null;
function syncStars(){if(!deskList)return;const f=readFocus()||[];for(const s of all('.lineStar',deskList)){const on=f.some(x=>x.name===s.dataset.name);s.setAttribute('aria-pressed',String(on));s.title=on?'Aus dem Fokus nehmen':'In den Fokus nehmen';s.textContent=on?'★':'☆'}}
function home(today){
 const right=one('.tright',today);if(!right||today.dataset.ready||today.dataset.vhome)return;today.dataset.vhome='1'; // R12: Liste wird nicht mehr angehängt → eigener Merker gegen Endlosschleife
 let rows=all('.prow2',right).map(r=>data(one('b',r)?.textContent)).filter(Boolean);
 if(!rows.length)rows=allProjects.slice(0,6);
 const list=node('section','deskList'),card=node('section','focusPane');deskList=list;
 const head=node('div','listHead'),title=node('div','listTitle','Aktive Projekte'),link=node('button','allLink');
 link.innerHTML='Alle '+allProjects.length+' '+glyph(chev,15);
 link.onclick=()=>window.UBPanels.api.showProjects();
 head.append(title,link);list.append(head);const tiles=node('div','tileGrid');list.append(tiles);
 for(const p of rows){
  const row=node('button','projectTile');row.type='button';
  const star=node('span','lineStar','☆');star.dataset.name=p.name;star.setAttribute('role','button');
  const k=window.OrdoKinds?.get(p.name);const kind=node('span','tileKind',k?window.OrdoKinds.ICON[k.art]:'');
  row.append(window.OrdoRing(number(p),{size:64,center:mark(p.name),title:p.done+' von '+(p.open+p.done)+' erledigt'}),node('span','lineName',p.name),node('span','tileSub',p.open?p.open+' offen':p.done?'fertig':'keine Aufgaben'),star,kind);
  row.title=p.name+' · '+p.open+' offene Aufgaben';
  row.onclick=e=>{
   if(star.contains(e.target)){const f=readFocus()||[];const on=f.some(x=>x.name===p.name);saveFocus(on?f.filter(x=>x.name!==p.name):[...f,{name:p.name,kind:guessKind(p)}]);focus(card);syncStars();return}
   open(p.name)};
  tiles.append(row)
 }
 focus(card);syncStars();
 // W13 (Rami 21.12.): Pending und Todos im Fokus werden eigene Bausteine (Inhalt kommt weiter aus home.js)
 const left=one('.tleft',today),extra={};
 if(left){
  const pend=node('section','homeBox pendBox'),wait=one('.twait',left);
  pend.append(node('div','homeBoxHead','Pending'));if(wait)pend.append(wait);extra.pending=pend;
  const todo=node('section','homeBox todoBox'),lab=[...left.children].find(c=>c.matches('.rlabel'));
  todo.append(node('div','homeBoxHead',lab?.textContent||'Todos im Fokus'));lab?.remove();
  for(const c of [...left.children])if(!c.matches('.pflege'))todo.append(c);
  extra.fokustodos=todo;
 }
 right.hidden=true;today.append(card);window.Vista.home(today,list,card,extra) // R12: list bleibt unangehängt
 clock(today);
}
// W3 (Rami 21.12.): schmale Zeile mit Datum + Uhrzeit oben auf Start, läuft live mit
function clock(today){
 const c=node('div','vclock');c.setAttribute('aria-live','off');
 const en=window.UBLang?.lang==='en',loc=en?'en-US':'de-DE';
 const tick=()=>{if(!c.isConnected&&c.dataset.on)return clearInterval(timer);c.dataset.on=1;const d=new Date();
  c.replaceChildren(node('span','vcday',d.toLocaleDateString(loc,{weekday:'long',day:'numeric',month:'long'})),node('span','vcsep','·'),node('b','vctime',d.toLocaleTimeString(loc,{hour:'2-digit',minute:'2-digit'})))};
 const timer=setInterval(tick,10000);const top=today.closest('#note')?.querySelector('.jv');(top||today).prepend(c);tick(); // über dem Leitsatz, sonst oben in Start
}
function decorate(){
 const wrap=one('.dashwrap:not(.editing)',note);
 document.body.classList.toggle('vistaHome',!!wrap);
 if(wrap){
 const t=one('.today',wrap);if(t)home(t);
 const date=one('.jvdate',wrap);if(date&&!date.dataset.changed){date.dataset.changed=1;date.textContent=new Date().toLocaleDateString(window.UBLang?.lang==='en'?'en-US':'de-DE',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}
 }
 for(const h of all('.phead .phrow h1,.bcard h4',note)){
 if(h.querySelector('.crest'))continue;const n=h.textContent;if(data(n))h.prepend(mark(n))
 }
 for(const el of all('.deskList,.focusPane,.phead,.hb,.bcard',note)){
 if(el.dataset.lit)continue;el.dataset.lit=1;
 let frame,px,py;el.addEventListener('pointermove',ev=>{
 px=ev.clientX;py=ev.clientY;if(frame)return;
 frame=requestAnimationFrame(()=>{frame=0;const r=el.getBoundingClientRect();el.style.setProperty('--beam-x',px-r.left+'px');el.style.setProperty('--beam-y',py-r.top+'px')});
 },{passive:true})
 }
}
new MutationObserver(decorate).observe(note,{childList:true,subtree:true});decorate();
})();

// Ohne verbundenen Ordner: statt roher Fehlermeldung eine verständliche Karte mit Weg zur Einrichtung.
(function(){
 const host=document.getElementById('note');if(!host)return;
 const node=(t,c,x)=>{const a=document.createElement(t);a.className=c;if(x)a.textContent=x;return a};
 const fix=()=>{for(const p of host.querySelectorAll('p.err')){if(!/Vault nicht gefunden|Vault not found/.test(p.textContent)||p.dataset.nv)continue;p.dataset.nv=1;
  const c=node('div','noVault');p.replaceWith(c);
  const path=(p.textContent.match(/\(([^)]+)\)/)||[])[1]||'';
  window.__TAURI__.core.invoke('setup_info').then(info=>{
   const known=!!(info&&info.name);// schon eingerichtet → Ordner ist nur gerade nicht erreichbar (z. B. Laufwerk getrennt, umbenannt)
   if(known){
    c.append(node('h2','','Ordner nicht erreichbar'),node('p','','Ordo findet deinen Ordner gerade nicht. Vielleicht ist das Laufwerk getrennt oder der Ordner wurde verschoben. Deine Dateien sind nicht verändert.'));
    if(path)c.append(node('code','nvPath',path));
    const row=node('div','nvRow');const r=node('button','vb solid','Erneut versuchen');r.onclick=()=>{const P=window.UBPanels,k=document.querySelector('#rail .panelBtn.on')?.dataset.panel;const m={projects:'showProjects',todos:'showTodos',ideas:'showIdeas',orders:'showOrders'};if(P&&m[k])P.api[m[k]]();else if(P)P.home();else location.reload()};
    const o=node('button','vb','Anderen Ordner wählen');o.onclick=()=>window.UBSetup?.show(info);row.append(r,o);c.append(row);
   }else{
    c.append(node('h2','','Noch kein Ordner verbunden'),node('p','','Ordo braucht einen Ordner für deine Notizen, Projekte und Todos. Die Einrichtung dauert zwei Minuten.'));
    const b=node('button','vb solid','Einrichtung fortsetzen');b.onclick=()=>window.UBSetup?.show(info);c.append(b);
   }
  })}};
 new MutationObserver(fix).observe(host,{childList:true,subtree:true});
})();

// Seitenwechsel: sofort sichtbare Rückmeldung (leicht abblenden + Ladebalken), bis der neue Inhalt steht.
(function(){
 const host=document.getElementById('note');if(!host)return;let timer=0,armed=false;
 const done=()=>{if(!armed)return;armed=false;clearTimeout(timer);requestAnimationFrame(()=>document.body.classList.remove('navLoading'))};
 const start=()=>{armed=true;document.body.classList.add('navLoading');clearTimeout(timer);timer=setTimeout(done,1500)};
 document.addEventListener('click',e=>{const b=e.target.closest?.('#rail .panelBtn');if(b&&!b.classList.contains('on'))start()},true);
 new MutationObserver(()=>{if(armed)setTimeout(done,60)}).observe(host,{childList:true,subtree:true});
})();
