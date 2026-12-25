"use strict";
function moreMenu(){
  menu(baseName(R.name),[
    ["pages","Organizar páginas",startOrganize,"Mover, girar, borrar, extraer o unir con otro PDF"],
    ["note","Nota en esta página",()=>editNote(R.cur)],
    ["ocr","Reconocer texto",ocrMenu,"Para PDF escaneados o fotos"],
    ["water","Marca de agua",watermark],["num","Numerar páginas",numbers],
    ["lock",R.pdf._pw?"Quitar contraseña":"Proteger con contraseña",protect],
    ["shrink","Reducir tamaño",shrink],["images","Página como imagen",pageImage],
    AN&&["print","Imprimir",()=>AN.print(R.id)],["share","Compartir",()=>host.share(R.id)],["save","Guardar en el teléfono",()=>host.saveAs(R.id)],
    ["full","Pantalla completa",()=>{if(AN)AN.toggleFull();else document.documentElement.requestFullscreen().catch(()=>{});document.body.classList.add("calm")}]]);
}
const range=n=>Array.from({length:n},(_,i)=>i+1);
async function watermark(){
  const t=await askText("Marca de agua","Se escribe en diagonal sobre todas las páginas de una copia.","","Aplicar");if(!t||!t.trim())return;
  delivered(await remake(" (marca de agua)",async(doc,pdf)=>{
    const v=await views(pdf,range(pdf.numPages)),L=await pdfLib(),f=await doc.embedFont(L.StandardFonts.Helvetica),items=[];
    for(const n in v){const{w,h:hh}=v[n],rot=-Math.atan2(hh,w);let u;try{u=f.widthOfTextAtSize(t,1)}catch(e){u=textBox({size:1,text:t}).w}
      items.push({p:+n,type:"text",text:t.trim(),size:Math.min(110,Math.hypot(w,hh)*.68/u),color:"#5a6b72",op:.22,rot,x:w/2,y:hh/2,center:true})}
    await bake(doc,items,v)}));
}
async function numbers(){
  delivered(await remake(" (numerado)",async(doc,pdf)=>{const N=pdf.numPages,v=await views(pdf,range(N));await bake(doc,range(N).map(n=>({p:n,type:"text",text:n+" / "+N,size:10,color:"#333333",x:v[n].w/2,y:v[n].h-22,center:true,rot:1e-9})),v)}));
}
async function protect(){
  const r=R;
  if(r.pdf._pw){if(!(await ask("Quitar contraseña","Se crea una copia que cualquiera podrá abrir.","Quitar")))return;
    delivered(await guard("Guardando…",async()=>{await mayEdit(r.pdf);const d=await loadForEdit(await host.bytes(r.id),r.pdf._pw),L=await pdfLib(),o=await L.PDFDocument.create();(await o.copyPages(d,d.getPageIndices())).forEach(p=>o.addPage(p));return deliver(await o.save(),baseName(r.name)+" (sin contraseña).pdf")}));return}
  const pw=await askText("Proteger con contraseña","Anótala: si la olvidas, no hay forma de recuperarla. Tu original sigue sin contraseña.","","Continuar","password");if(!pw)return;
  const p2=await askText("Repite la contraseña","","","Proteger","password");if(p2==null)return;if(p2!==pw){toast("Las contraseñas no coinciden. Prueba de nuevo.",3500);return}
  delivered(await remake(" (protegido)",async doc=>doc.encrypt({userPassword:pw,ownerPassword:pw})));
}
async function shrink(){
  const q=await sheet(h("h3",null,"Reducir tamaño"),h("p",null,"Ideal para escaneos y PDF con fotos. Cada página se convierte en imagen, así que en la copia ya no podrás buscar ni copiar texto."),h("div",{class:"row"},act("Buena calidad",[1700,.72],"pri"),act("Más liviano",[1150,.55])));if(!q)return;
  const r=R,o=await guard("Reduciendo…",async say=>{
    await mayEdit(r.pdf);const L=await pdfLib(),d=await L.PDFDocument.create(),N=r.pdf.numPages;
    for(let n=1;n<=N;n++){await say(`Página ${n} de ${N}…`);const c=await drawPage(r.pdf,n,q[0]),v=(await views(r.pdf,[n]))[n],im=await d.embedJpg(await blobBytes(await toBlob(c,"image/jpeg",q[1])));c.width=0;d.addPage([v.w,v.h]).drawImage(im,{x:0,y:0,width:v.w,height:v.h})}
    if(r.pdf._pw)d.encrypt({userPassword:r.pdf._pw,ownerPassword:r.pdf._pw});
    const b=await d.save(),was=shelf[r.id].size;if(b.length>=was)throw nice("Este PDF ya es liviano: la copia pesaría igual o más ("+kb(b.length)+")");
    return deliver(b,baseName(r.name)+" (liviano).pdf",`Pasó de ${kb(was)} a ${kb(b.length)}.`)});
  delivered(o);
}
async function pageImage(){
  const r=R,n=r.cur,id=await guard("Creando imagen…",async()=>host.save(baseName(r.name)+" - pág "+n+".jpg",await blobBytes(await toBlob(await drawPage(r.pdf,n,2200),"image/jpeg",.92))));if(!id)return;
  await sheet(h("h3",null,"Página "+n+" como imagen"),h("div",{class:"row"},act("Compartir",()=>host.share(id),"pri"),act("Guardar en el teléfono",()=>host.saveAs(id))));
}
/* Reconocer texto (ML Kit, dentro del teléfono) */
const ocrWait=new Map();let ocrN=0;
window.onOcr=(id,json)=>{const f=ocrWait.get(id);ocrWait.delete(id);f&&f(json)};
async function ocrPage(pdf,n){
  const c=await drawPage(pdf,n,2200),W=c.width,H=c.height,u=await blobBytes(await toBlob(c,"image/jpeg",.9));c.width=0;const id=++ocrN;
  const j=await new Promise(r=>{ocrWait.set(id,r);AN.ocr(id,b64(u))});if(!j)throw nice("No se pudo reconocer el texto");return{W,H,lines:j};
}
async function ocrMenu(){
  if(!AN){toast("Reconocer texto solo funciona en la app instalada");return}
  const r=R,n=r.cur;
  const m=await sheet(h("h3",null,"Reconocer texto"),h("p",null,"Se hace en tu teléfono, sin internet. Funciona mejor con texto impreso y fotos nítidas."),h("div",{class:"row"},act("Texto de esta página","one","pri"),act("Hacer buscable todo el PDF","all")));
  if(m==="one"){const o=await guard("Leyendo la página…",()=>ocrPage(r.pdf,n));if(!o)return;const t=o.lines.map(l=>l.t).join("\n");if(!t){toast("No se encontró texto en esta página");return}
    const a=h("textarea",{rows:12,value:t,"aria-label":"Texto reconocido"});sheet(h("h3",null,"Texto de la página "+n),h("p",null,"Revísalo: puede tener errores."),a,h("div",{class:"row"},act("Copiar texto",()=>{host.copy(a.value);toast("Texto copiado")},"pri")))}
  if(m==="all")delivered(await remake(" (con texto)",async(doc,pdf,say)=>{const items=[],N=pdf.numPages,v=await views(pdf,range(N));
    for(let k=1;k<=N;k++){await say(`Leyendo página ${k} de ${N}…`);if((await (await pdf.getPage(k)).getTextContent()).items.some(x=>x.str.trim()))continue;const o=await ocrPage(pdf,k),s=v[k].w/o.W;
      for(const l of o.lines)if(l.t.trim())items.push({p:k,type:"text",ghost:true,text:l.t.replace(/\n/g," "),x:l.x*s,y:l.y*s-l.h*s*.1,size:Math.max(3,l.h*s*.9),bw:l.w*s,color:"#000000"})}
    if(!items.length)throw nice("Este PDF ya tiene texto o no se encontró texto nuevo");await bake(doc,items,v)},"Ya puedes buscar y copiar texto."));
}
