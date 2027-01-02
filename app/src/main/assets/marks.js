"use strict";
/* Texto seleccionado, resaltados propios y comentarios de otras personas.
   Los resaltados viven en la app (shelf[id].hls) y solo se escriben en un PDF cuando se crea una copia con ellos */
let pick=null;
const inText=n=>{const e=n&&(n.nodeType===1?n:n.parentElement);return e&&e.closest&&e.closest(".textLayer")};
/* Renglones seleccionados, en puntos de cada página. Se recorre letra a letra porque una selección larga abarca capas enteras */
function readPick(){
  const s=getSelection();if(!R||E||screen()!=="reader"||!s.rangeCount||s.isCollapsed||!inText(s.anchorNode)&&!inText(s.focusNode))return null;const r=s.getRangeAt(0),out=[];
  for(const p of P){if(!p||!p.tl||!r.intersectsNode(p.tl))continue;const b=p.el.getBoundingClientRect(),l=[],w=document.createTreeWalker(p.tl,NodeFilter.SHOW_TEXT);let t="",n;
    while(n=w.nextNode()){if(!r.intersectsNode(n))continue;const q=document.createRange();q.setStart(n,n===r.startContainer?r.startOffset:0);q.setEnd(n,n===r.endContainer?r.endOffset:n.length);const x=q.toString();if(!x)continue;
      if(x.trim())for(const c of q.getClientRects()){if(c.width<1||c.height<1)continue;const o={x:(c.left-b.left)/b.width*p.w,y:(c.top-b.top)/b.height*p.h,w:c.width/b.width*p.w,h:c.height/b.height*p.h},m=l.find(z=>Math.abs(z.y+z.h/2-o.y-o.h/2)<Math.min(z.h,o.h)*.5&&o.x<z.x+z.w+o.h*2&&z.x<o.x+o.w+o.h*2);
        if(m){const X=Math.max(m.x+m.w,o.x+o.w),Y=Math.max(m.y+m.h,o.y+o.h);m.x=Math.min(m.x,o.x);m.y=Math.min(m.y,o.y);m.w=X-m.x;m.h=Y-m.y}else l.push(o)}
      const e=n.parentElement.closest(".textLayer>*")||n.parentElement,k=p.divs?p.divs.indexOf(e):-1;t+=x+(k>=0&&p.items[k]&&p.items[k][1]&&q.endOffset===n.length?"\n":"")}
    if(l.length)out.push({p:p.i,r:l.map(o=>[o.x,o.y,o.w,o.h].map(v=>Math.round(v*10)/10)),t:t.replace(/-\n/g,"").replace(/\s+/g," ").trim()})}
  return out.length?out:null;
}
document.addEventListener("selectionchange",()=>{clearTimeout(readPick.t);readPick.t=setTimeout(()=>{const k=readPick();if(k)showPick(k);else if(pick&&!sheetOpen())hidePick()},180)});
function hidePick(){pick=null;$("#pick").classList.remove("open")}
const endPick=()=>{getSelection().removeAllRanges();hidePick()};
const pickText=()=>pick.map(x=>x.t).join(" ");
function showPick(k){
  pick=k;const b=$("#pick");if(b.classList.contains("open"))return;b.classList.add("open");$("#msg").classList.contains("show")&&$("#msg").classList.add("up");
  b.replaceChildren(h("span",null,HLC.map(c=>h("button",{class:"sw","aria-label":"Resaltar en "+CNAME[c],style:"background:"+c,on:{click:()=>addHl(c)}}))),h("span",null,
    ibtn("lines","Copiar",()=>{host.copy(pickText());endPick();toast("Texto copiado")}),
    ibtn("note","Nota",()=>{const x=addHl(HLC[0],true);x&&editHl(...x)}),
    ibtn("sound","Leer",()=>{const x=pick[0];endPick();sayStart({page:x.p,text:x.t})}),
    ibtn("text","Corregir",fixText)));
}
// Tocar la barra no debe deshacer la selección
$("#pick").addEventListener("pointerdown",e=>e.preventDefault());$("#pick").addEventListener("mousedown",e=>e.preventDefault());
const hlsOf=d=>d.hls||(d.hls=[]);
function addHl(c,quiet){
  if(!pick)return null;const r=R,d=shelf[r.id],l=hlsOf(d),g=Date.now().toString(36)+Math.random().toString(36).slice(2,5),add=pick.map((x,i)=>({g,p:x.p,r:x.r,c,t:x.t.slice(0,600)})),key=x=>x.p+":"+x.r;
  // Resaltar lo mismo otra vez solo cambia el color
  const same=l.find(x=>add.some(a=>key(a)===key(x)));if(same){l.filter(x=>x.g===same.g).forEach(x=>x.c=c);endPick();hlSaved();return[P[same.p],same]}
  l.push(...add);endPick();hlSaved();
  if(!quiet)toast("Resaltado. Tócalo para cambiarlo o añadir una nota.",7000,["Deshacer",()=>{d.hls=hlsOf(d).filter(x=>x.g!==g);hlSaved()}]);return[P[add[0].p],add[0]];
}
function hlSaved(){shelfSave();P.forEach(p=>p&&paintHl(p))}
function paintHl(p){
  p.el.querySelectorAll(".hls").forEach(x=>x.remove());const d=R&&shelf[R.id],l=d&&d.hls?d.hls.filter(x=>x.p===p.i):[];if(!l.length)return;
  p.el.append(h("div",{class:"hls","aria-hidden":"true"},l.flatMap(x=>x.r.map(([a,b,w,hh],i)=>h("i",{class:x.n&&!i?"n":"",style:`left:${a/p.w*100}%;top:${b/p.h*100}%;width:${w/p.w*100}%;height:${hh/p.h*100}%;background-color:${x.c}`})))));
}
function hlAt(x,y){
  const d=R&&shelf[R.id];if(!d||!d.hls||!d.hls.length)return null;
  for(const p of P){if(!p||!p.near)continue;const b=p.el.getBoundingClientRect();if(x<b.left||x>b.right||y<b.top||y>b.bottom)continue;const X=(x-b.left)/b.width*p.w,Y=(y-b.top)/b.height*p.h,o=d.hls.find(z=>z.p===p.i&&z.r.some(([a,c,w,hh])=>X>=a-2&&X<=a+w+2&&Y>=c-3&&Y<=c+hh+3));if(o)return[p,o]}
  return null;
}
async function editHl(p,o){
  const d=shelf[R.id],mates=()=>hlsOf(d).filter(x=>x.g===o.g);let c=o.c;const text=mates().map(x=>x.t).join(" "),t=h("textarea",{rows:3,value:mates()[0].n||"",placeholder:"Escribe una nota (opcional)","aria-label":"Nota del resaltado"}),sw=h("div",{class:"chips"}),dr=()=>sw.replaceChildren(...HLC.map(k=>swatch(k,k===c,()=>{c=k;dr()})));dr();
  const v=await sheet(h("h3",null,"Resaltado en la página "+o.p),h("p",{class:"quote"},text.length>240?text.slice(0,240)+"…":text),sw,t,h("div",{class:"row"},act("Quitar","drop","bad"),act("Copiar","copy"),act("Guardar",()=>({n:t.value}),"pri")));
  if(!v)return;if(v==="copy"){host.copy(text);toast("Texto copiado");return}
  if(v==="drop"){const old=d.hls;d.hls=d.hls.filter(x=>x.g!==o.g);hlSaved();toast("Resaltado quitado",7000,["Deshacer",()=>{d.hls=putBack(d.hls,old);hlSaved()}]);return}
  mates().forEach((x,i)=>{x.c=c;if(!i)x.n=v.n.trim()||undefined});hlSaved();
}
/* Corregir una palabra: tapa lo elegido con el color del papel y escribe encima */
async function fixText(){
  const k=pick;if(!k)return;if(k.length>1||k[0].r.length>1){toast("Elige palabras de un solo renglón para corregirlas",3500);return}
  const x=k[0],p=P[x.p],[a,b,w,hh]=x.r[0];let col="#ffffff",ink="#111111";endPick();
  try{const g=p.cv.getContext("2d",{willReadFrequently:true}),s=p.cv.width/p.w,d=g.getImageData(Math.max(0,Math.round((a-3)*s)),Math.round(b*s),Math.round((w+6)*s),Math.round(hh*s)).data,hx=(r,q,t)=>"#"+[r,q,t].map(v=>v.toString(16).padStart(2,"0")).join("");col=hx(d[0],d[1],d[2]);
    let far=0;for(let i=0;i<d.length;i+=4){const f=Math.abs(d[i]-d[0])+Math.abs(d[i+1]-d[1])+Math.abs(d[i+2]-d[2]);if(f>far){far=f;ink=hx(d[i],d[i+1],d[i+2])}}}catch(e){}
  await startEdit();if(!E)return;const size=Math.round(hh*.86*10)/10,it={id:uid++,p:x.p,type:"text",x:a,y:b+(hh-size*1.2)/2,text:x.t,color:ink,size};
  edit(()=>{E.items=[...E.items,{id:uid++,p:x.p,type:"rect",x:a-.5,y:b,w:w+1,h:hh,color:col},it];E.sel=it.id;E.tool="move"});textSheet(it);
}

/* Comentarios que trae el PDF, escritos por otras personas en otros programas */
const talks=a=>a.contentsObj&&a.contentsObj.str&&a.contentsObj.str.trim()&&!["Link","Widget","Popup"].includes(a.subtype);
const talk=(a,i)=>({p:i,who:a.titleObj&&a.titleObj.str||"",t:a.contentsObj.str.trim()});
const readTalk=x=>sheet(h("h3",null,x.who||"Comentario"),h("p",null,"Página "+x.p),h("p",{class:"quote"},x.t),h("div",{class:"row"},act("Copiar",()=>{host.copy(x.t);toast("Texto copiado")}),act("Cerrar",null,"pri")));
function drawComments(p,an,vp){
  p.el.querySelectorAll(".cm").forEach(x=>x.remove());
  for(const a of an.filter(talks)){const b=viewBox(vp,a.rect),x=talk(a,p.i),e=h("button",{class:"cm",style:`left:${Math.min(96,(b.x+(a.subtype==="Text"?b.w/2:b.w))/p.w*100)}%;top:${(b.y+(a.subtype==="Text"?b.h/2:0))/p.h*100}%`,on:{click:()=>readTalk(x)}},icon("note"));e.setAttribute("aria-label","Comentario"+(x.who?" de "+x.who:""));p.el.append(e)}
}
async function allTalks(){const r=R;if(r.talks)return r.talks;const l=[];for(let i=1;i<=Math.min(r.pdf.numPages,400);i++){try{l.push(...(await(await r.pdf.getPage(i)).getAnnotations()).filter(talks).map(a=>talk(a,i)))}catch(e){}if(R!==r)return[]}return r.talks=l}
async function notesTab(body,live){
  const r=R,d=shelf[r.id],own=Object.keys(d.notes).map(n=>({p:+n,t:d.notes[n],go:()=>editNote(+n)})),seen=new Set(),hl=(d.hls||[]).filter(x=>!seen.has(x.g)&&seen.add(x.g)).map(x=>({p:x.p,c:x.c,t:x.t,n:x.n,go:()=>editHl(P[x.p],x)})),mine=[...own,...hl].sort((a,b)=>a.p-b.p);
  const row=x=>h("button",{on:{click:()=>{closeSheet();goTo(x.p,false);setTimeout(x.go,60)}}},x.c?h("i",{class:"dot",style:"background:"+x.c}):icon("note"),h("span",null,"Página "+x.p+(x.who?", "+x.who:""),h("small",null,(x.n?x.n+" — ":"")+x.t.slice(0,140))));
  const more=h("div",{role:"status"});
  body.append(mine.length?h("div",{class:"menu"},mine.map(row)):h("p",null,"Aún no hay notas tuyas. Mantén el dedo sobre una palabra para elegir texto y resaltarlo."),more,
    h("div",{class:"row"},mine.length>0&&h("button",{class:"b",on:{click:()=>shareNotes(r,mine)}},icon("share"),"Compartir notas"),h("button",{class:"b pri",on:{click:()=>{closeSheet();editNote(r.cur)}}},"Nota en la página "+r.cur)));
  const l=await allTalks();if(live()&&l.length)more.replaceChildren(h("h4",null,"Comentarios de otras personas"),h("div",{class:"menu"},l.slice(0,300).map(x=>row({...x,go:()=>readTalk(x)}))));
}
function shareNotes(r,l){const t="Notas de «"+title(r.name)+"»\n\n"+l.map(x=>"Página "+x.p+(x.c?": «"+x.t+"»"+(x.n?"\n"+x.n:""):": "+x.t)).join("\n\n");if(AN&&AN.shareText)AN.shareText(t);else{host.copy(t);toast("Notas copiadas")}}

/* Compartir, guardar o imprimir: antes se aclara qué va en el archivo */
async function sendDoc(how){
  const r=R,d=shelf[r.id],hl=d.hls||[],go=id=>how==="save"?host.saveAs(id):how==="print"?AN.print(id):host.share(id);
  if(filled()){const v=await sheet(h("h3",null,"Falta guardar el formulario"),h("p",null,"Lo que llenaste todavía no está en el archivo."),h("div",{class:"row"},act("Seguir con el original","old"),act("Guardar copia llena","new","pri")));if(!v)return;if(v==="new"){saveForm();return}}
  if(hl.length){const v=await sheet(h("h3",null,"¿Incluir tus resaltados?"),h("p",null,"Están solo en esta app. Si los incluyes, se crea una copia con ellos y quien la abra podrá verlos y quitarlos."),h("div",{class:"row"},act("Sin resaltados","old"),act("Con resaltados","new","pri")));if(!v||R!==r)return;
    if(v==="new"){const o=await withHl(r);if(o)go(o.id);return}}
  if(how==="print"&&r.pdf._pw){printLocked(r);return}
  go(r.id);
}
const withHl=r=>remake("resaltado",async(doc,pdf)=>{const hl=shelf[r.id].hls,v=await views(pdf,hl.map(x=>x.p));pdfTools(await pdfLib()).highlight(doc,hl.filter(x=>v[x.p]).map(x=>({p:x.p,color:rgb(x.c),text:x.n||"",rects:x.r.map(([a,b,w,hh])=>pdfBox(v[x.p].t,{x:a,y:b,w,h:hh}))})))},{flag:lib.PermissionFlag.MODIFY_ANNOTATIONS});
/* Android no imprime archivos con contraseña: se usa una copia temporal sin ella */
async function printLocked(r){
  const p=await r.pdf.getPermissions();if(p&&!r.pdf._made&&!p.includes(lib.PermissionFlag.PRINT)){toast("El autor de este PDF no permite imprimirlo",4000);return}
  if(!(await ask("Imprimir un PDF con contraseña","Android necesita una copia temporal sin contraseña para imprimirlo. La app la borra después.","Imprimir"))||R!==r)return;dropShot();
  const id=await guard("Preparando la impresión…",async say=>{const d=await loadForEdit(await host.bytes(r.id,say),r.pdf);return host.save(r.name,await saveDoc(d))});if(id){looseFile(id);AN.print(id)}
}
