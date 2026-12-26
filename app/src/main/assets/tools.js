"use strict";
function moreMenu(){
  menu(title(R.name),[
    ["pages","Organizar páginas",()=>startOrganize(),"Mover, girar, borrar, extraer o unir con otro PDF"],
    ["note","Nota en esta página",()=>editNote(R.cur)],
    ["ocr","Reconocer texto",ocrMenu,"Para PDF escaneados o fotos"],
    ["water","Marca de agua",watermark],["num","Numerar páginas",numbers],
    ["lock",R.pdf._pw?"Quitar contraseña":"Proteger con contraseña",protect],
    ["shrink","Reducir tamaño",shrink],["images","Página como imagen",pageImage],["info","Quitar datos del autor",cleanMeta,"Nombre, programa y fechas guardados dentro del PDF"],
    AN&&["print","Imprimir",()=>AN.print(R.id)],["share","Compartir",()=>host.share(R.id)],["save","Guardar en el teléfono",()=>host.saveAs(R.id)],
    ["full","Pantalla completa",()=>{if(AN)AN.toggleFull();else document.documentElement.requestFullscreen().catch(()=>{});calm(true)}]]);
}
const range=n=>Array.from({length:n},(_,i)=>i+1);
async function watermark(){
  const t=await askText("Marca de agua","Se escribe en diagonal sobre todas las páginas de una copia.","","Aplicar","text",v=>v.trim()?"":"Escribe el texto de la marca");if(!t)return;const text=t.trim();
  delivered(await remake("marca de agua",async(doc,pdf)=>{
    const v=await views(pdf,range(pdf.numPages)),L=await pdfLib(),f=await doc.embedFont(L.StandardFonts.Helvetica),items=[],u=latin(text)?f.widthOfTextAtSize(text,1):textBox({size:100,text}).w/100;
    for(const n in v){const{w,h:hh}=v[n];items.push({p:+n,type:"text",text,size:Math.min(Math.hypot(w,hh)*.11,Math.hypot(w,hh)*.68/u),color:"#5a6b72",op:.22,rot:-Math.atan2(hh,w),x:w/2,y:hh/2,center:true})}
    await bake(doc,items,v)}));
}
async function numbers(){
  const N=R.pdf.numPages;if(!(await ask("Numerar páginas",`Se crea una copia con «1 / ${N}», «2 / ${N}»… centrado al pie de cada página.`,"Numerar")))return;
  delivered(await remake("numerado",async(doc,pdf)=>{const v=await views(pdf,range(N));await bake(doc,range(N).map(n=>({p:n,type:"text",text:n+" / "+N,size:10,color:"#333333",x:v[n].w/2,y:v[n].h-22,center:true,rot:1e-9})),v)}));
}
async function protect(){
  const r=R;
  if(r.pdf._pw){if(!(await ask("Quitar contraseña","Se crea una copia que cualquiera podrá abrir.","Quitar")))return;
    delivered(await remake("sin contraseña",async()=>{},{sealed:false,wipes:true}));return}
  const inp=l=>h("input",{type:"password",autocomplete:"new-password","aria-label":l}),a=inp("Contraseña"),b=inp("Repite la contraseña"),err=h("p",{class:"err",role:"alert"});
  const go=()=>{const v=a.value,m=!v?"Escribe una contraseña":v.length<8?"Usa al menos 8 caracteres; una frase corta es más fácil de recordar":v!==b.value?"Las dos contraseñas no coinciden":"";if(m){err.textContent=m;return}closeSheet(v)};
  b.onkeydown=e=>{if(e.key==="Enter")go()};setTimeout(()=>a.focus(),60);
  const pw=await sheet(h("h3",null,"Proteger con contraseña"),h("p",null,"Usa 8 caracteres o más. Anótala: si la olvidas, no hay forma de recuperarla. Tu original sigue sin contraseña."),h("label",null,"Contraseña"),a,h("label",null,"Repítela"),b,err,h("div",{class:"row"},act("Cancelar",null),h("button",{class:"b pri",on:{click:go}},"Proteger")));if(!pw)return;
  const rules=await authorRules(r.pdf);
  delivered(await remake("protegido",async doc=>{await lockDoc(await pdfLib(),doc,pw,rules||undefined);doc._secret=true},{sealed:false,wipes:true,note:rules?"Se conservan los límites que puso su autor.":"Quien tenga la contraseña podrá leerlo, imprimirlo y editarlo."}));
}
async function cleanMeta(){
  if(!(await ask("Quitar datos del autor","Se crea una copia sin autor, título interno, programa ni fechas, y sin el nombre de quien escribió cada comentario. No revisa los archivos adjuntos ni lo que se lee en las páginas.","Quitar datos")))return;
  delivered(await remake("sin datos",async doc=>pdfTools(await pdfLib()).anonymize(doc),{wipes:true}));
}
async function shrink(){
  const q=await sheet(h("h3",null,"Reducir tamaño"),h("p",null,"Ideal para escaneos y PDF con fotos. Cada página se convierte en imagen: en la copia ya no habrá texto para buscar o copiar, ni enlaces, tabla de contenido, formularios, comentarios o adjuntos."),h("div",{class:"row"},act("Más liviano",[1150,.55]),act("Buena calidad",[1700,.72],"pri")));if(!q)return;
  const r=R,o=await guard("Reduciendo…",async say=>{
    await mayEdit(r.pdf);const L=await pdfLib(),d=await L.PDFDocument.create(),N=r.pdf.numPages;d.setProducer("Lector PDF");d.setCreator("Lector PDF");
    for(let n=1;n<=N;n++){await say(`Página ${n} de ${N}…`);const pg=await r.pdf.getPage(n),v=pg.getViewport({scale:1}),c=await drawPage(r.pdf,n,q[0]*Math.min(2.6,Math.max(1,Math.max(v.width,v.height)/1000))),im=await d.embedJpg(await blobBytes(await toBlob(c,"image/jpeg",q[1])));c.width=0;
      const p=d.addPage([v.width,v.height]);p.drawImage(im,{x:0,y:0,width:v.width,height:v.height});if(pg.userUnit>1)p.node.set(L.PDFName.of("UserUnit"),L.PDFNumber.of(pg.userUnit));await im.embed()}
    await relock(L,d,r.pdf);
    const b=await saveDoc(d),was=shelf[r.id].size;if(b.length>=was)throw nice("Este PDF ya es liviano: la copia pesaría igual o más ("+kb(b.length)+")");
    return deliver(b,copyName(r.name,"liviano"),`Pasó de ${kb(was)} a ${kb(b.length)}.`,!!r.pdf._pw)},"",true);
  delivered(o);
}
async function pageImage(){
  const r=R,n=r.cur;dropShot();
  const id=await guard("Creando imagen…",async()=>host.save(baseName(r.name).slice(0,90)+" - pág "+n+".jpg",await blobBytes(await toBlob(await drawPage(r.pdf,n,2200),"image/jpeg",.92))));if(!id)return;store.set("lastimg",id);store.set("lastimgt",Date.now());
  await sheet(h("h3",null,"Página "+n+" como imagen"),h("div",{class:"row"},act("Guardar en el teléfono",()=>host.saveAs(id)),act("Compartir",()=>host.share(id),"pri")));
}
/* Reconocer texto (ML Kit, dentro del teléfono) */
const ocrWait=new Map();let ocrN=0;
window.onOcr=(id,json)=>{const f=ocrWait.get(id);ocrWait.delete(id);f&&f(json)};
async function ocrPage(pdf,n,say){
  const c=await drawPage(pdf,n,2200),W=c.width,H=c.height,u=await blobBytes(await toBlob(c,"image/jpeg",.9));c.width=0;const id=++ocrN;
  const j=await new Promise((r,no)=>{ocrWait.set(id,r);say&&say.onStop(()=>no(STOP));setTimeout(()=>{if(ocrWait.delete(id))no(nice("El reconocimiento tardó demasiado. Inténtalo de nuevo."))},45000);AN.ocr(id,b64(u))});if(!j)throw nice("No se pudo reconocer el texto");return{W,H,lines:j};
}
async function ocrMenu(){
  if(!AN){toast("Reconocer texto solo funciona en la app instalada");return}
  const r=R,n=r.cur;
  const m=await sheet(h("h3",null,"Reconocer texto"),h("p",null,"Se hace en tu teléfono, sin internet. Funciona mejor con texto impreso y fotos nítidas."),h("div",{class:"row"},act("Texto de esta página","one","pri"),act("Hacer buscable todo el PDF","all")));
  if(m==="one"){const o=await guard("Leyendo la página…",say=>ocrPage(r.pdf,n,say),"",true);if(!o)return;const t=o.lines.map(l=>l.t).join("\n");if(!t){toast("No se encontró texto en esta página");return}
    const a=h("textarea",{rows:12,value:t,"aria-label":"Texto reconocido","data-free":""});sheet(h("h3",null,"Texto de la página "+n),h("p",null,"Revísalo: puede tener errores."),a,h("div",{class:"row"},act("Copiar texto",()=>{host.copy(a.value);toast("Texto copiado")},"pri")))}
  if(m==="all")delivered(await remake("con texto",async(doc,pdf,say)=>{const items=[],N=pdf.numPages,v=await views(pdf,range(N));
    for(let k=1;k<=N;k++){await say(`Leyendo página ${k} de ${N}…`);if((await (await pdf.getPage(k)).getTextContent()).items.reduce((a,x)=>a+x.str.replace(/\s/g,"").length,0)>80)continue;const o=await ocrPage(pdf,k,say),s=v[k].w/o.W;
      for(const l of o.lines)if(l.t.trim())items.push({p:k,type:"text",ghost:true,text:l.t.replace(/\n/g," "),x:l.x*s,y:l.y*s-l.h*s*.1,size:Math.max(3,l.h*s*.9),bw:l.w*s,color:"#000000"})}
    if(!items.length)throw nice("Este PDF ya tiene texto o no se encontró texto nuevo");await bake(doc,items,v)},{note:"Ya puedes buscar y copiar texto."}));
}

/* Copia completa de la app, para cambiar de teléfono o reinstalar */
function appMenu(){
  menu("Tu app",[AN&&["save","Guardar copia de todo",backup,"Documentos, notas, marcas y firmas en un archivo"],AN&&["open","Restaurar una copia",()=>AN.importAll(),"Desde un archivo guardado antes"],["info","Acerca de y licencias",about]]);
}
async function backup(){
  if(!(await ask("Guardar copia de todo","Se crea un archivo ZIP con tus documentos, notas, marcas y firmas. No lleva contraseña: guárdalo en un lugar seguro.","Elegir dónde")))return;
  AN.exportAll(JSON.stringify({v:1,shelf,signs:store.get("signs",[])}),JSON.stringify(Object.keys(shelf)),"Lector PDF copia "+new Date().toLocaleDateString("sv-SE")+".zip");
}
/* Mientras se escribe la copia no se debe cerrar la app: se dice en grande hasta que termina */
let bkDone=null;
window.onBackup=(on,text)=>{if(on){guard(text||"Guardando la copia… No cierres la app.",()=>new Promise(r=>bkDone=r))}else{bkDone&&bkDone();bkDone=null;if(text)setTimeout(()=>toast(text,5000),60)}};
/* Java ya dejó los documentos en su sitio; aquí se suman los datos */
window.onRestore=async(d,why)=>{
  onBackup(false);
  if(why||!d||d.v!==1||!d.shelf||typeof d.shelf!=="object"){setTimeout(()=>toast(why||"Ese archivo no es una copia de Lector PDF",5000),60);return}
  let n=0,had=0;for(const[id,x]of Object.entries(d.shelf)){if(!/^[a-z0-9]{1,64}$/.test(id)||typeof x!=="object"||!x)continue;
    const nums=a=>(Array.isArray(a)?a:[]).filter(Number.isInteger),notes={};for(const k in x.notes||{})if(+k>0)notes[+k]=String(x.notes[k]);
    // Lo que ya está en la app manda: de la copia solo se suman las marcas y notas que falten
    const now=shelf[id];if(now){now.marks=[...new Set([...now.marks,...nums(x.marks)])].sort((a,b)=>a-b);now.notes={...notes,...now.notes};if(AN)AN.rename(id,now.name);had++;continue}
    shelf[id]={name:cleanName(String(x.name||"documento.pdf")),size:+x.size||0,pages:+x.pages||0,page:+x.page||1,scale:+x.scale||0,marks:nums(x.marks),notes,fav:!!x.fav,made:!!x.made,read:!!x.read,lock:!!x.lock,fp:String(x.fp||""),t:+x.t||Date.now(),h:Array.isArray(x.h)&&x.h.length===2?x.h.map(Number):undefined};
    if(typeof x.thumb==="string"&&/^data:image\/(jpeg|png);base64,/.test(x.thumb))setThumb(id,x.thumb);if(AN)AN.rename(id,shelf[id].name);n++}
  const ok=(Array.isArray(d.signs)?d.signs:[]).filter(s=>s&&/^data:image\/png;base64,/.test(s.u)),have=store.get("signs",[]);store.set("signs",[...have,...ok.filter(s=>!have.some(x=>x.u===s.u)).map(s=>({u:s.u,w:+s.w,h:+s.h}))].slice(0,6));
  shelfSave();drawHome();setTimeout(()=>toast((n===1?"Se restauró 1 documento":`Se restauraron ${n} documentos`)+(had?`. ${had===1?"1 ya estaba y conserva":had+" ya estaban y conservan"} tus notas actuales`:""),5000),60);
};
async function about(){
  const t=await fetch("licencias.txt").then(r=>r.text()).catch(()=>"");
  sheet(h("h3",null,"Lector PDF "+(AN?AN.version():"")),h("p",null,"La app no tiene acceso a internet. Lo que abras o compartas con otras apps, y la voz del teléfono, dependen de ellas."),h("label",null,"Licencias de lo que usa la app"),h("pre",{class:"lic",tabIndex:0},t),h("div",{class:"row"},act("Cerrar",null,"pri")));
}
