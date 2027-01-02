"use strict";
/* Edición. Las coordenadas de cada elemento están en puntos de la página vista (origen arriba a la izquierda) */
let E=null,cur=null;
const NS="http://www.w3.org/2000/svg";
const s$=(t,a)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);return e};
const FONT="Helvetica,Arimo,Arial,Roboto,sans-serif";
const TOOLS=[["move","Mover"],["hl","Resaltar"],["pen","Dibujar"],["text","Texto"],["sign","Firmar"],["img","Imagen"],["cover","Tapar"]];
const PENC=["#0b2c8a","#111111","#c4161c","#12823b"],HLC=["#ffe14a","#8df08a","#7fdcff","#ffa6cf"];
const CNAME={"#0b2c8a":"azul","#111111":"negro","#c4161c":"rojo","#12823b":"verde","#ffe14a":"amarillo","#8df08a":"verde claro","#7fdcff":"celeste","#ffa6cf":"rosado"};
const swatch=(c,on,fn)=>h("button",{class:"sw"+(on?" on":""),style:"background:"+c,"aria-label":"Color "+CNAME[c],"aria-pressed":on,on:{click:fn}});
let uid=1;

async function startEdit(tool="move",items){
  const r=R;hidePick();try{await mayEdit(R.pdf)}catch(e){toast(e.nice||"No se puede editar",4000);return}
  if(!R||R!==r||E)return;
  if(!items){const d=await idb.get("drafts","edit:"+r.id);if(R!==r||E)return;
    if(d&&d.items&&d.items.length){const v=await askDraft("cambios sin guardar en este PDF");if(!v||R!==r||E)return;if(v==="yes")items=d.items;else dropDraft("edit:"+r.id)}}
  if(mode===2&&!startEdit.said){startEdit.said=true;toast("Mientras editas, la hoja se ve con sus colores reales",3000)}
  sayStop();$("#find").classList.remove("open");getSelection().removeAllRanges();
  E={items:items||[],hist:[],fut:[],sel:null,dirty:!!items,tool,pen:PENC[0],penw:2,hl:HLC[0],hlw:16,tc:"#111111",ts:14,page:0};
  if(items)uid=Math.max(uid,...items.map(x=>x.id+1));
  calm(false);document.body.classList.add("editing");
  for(let i=1;i<P.length;i++)if(P[i].cv)overlay(P[i]);
  setTool(tool);
}
/* Borrador: si Android cierra la app, los cambios sin guardar se pueden recuperar */
function saveEditDraft(){clearTimeout(draftEdit.t);const k="edit:"+R.id;return E.items.length?putDraft(k,{name:R.name,items:E.items,later:E.later}):dropDraft(k).then(()=>true)}
function draftEdit(){clearTimeout(draftEdit.t);const r=R;draftEdit.t=setTimeout(()=>{if(E&&R===r)saveEditDraft()},500)}
function endEdit(keep){
  clearTimeout(draftEdit.t);if(R&&!keep)dropDraft("edit:"+R.id);
  if(cur){cur.stop();cur=null}E=null;document.body.classList.remove("editing","draws");P.forEach(p=>{if(p&&p.ov){p.ov.remove();p.hl.remove();p.ov=p.hl=null}});
}
async function leaveEdit(){const v=E&&await canLeave();if(v&&E){endEdit(v==="later");if(v==="later")toast("Guardado. Toca «Editar» para seguir cuando quieras.",3500)}}
function setTool(t){
  if(t==="sign"){signSheet();return}
  if(t==="img"){addImage();return}
  E.tool=t;if(t!=="move")select(null);
  document.body.classList.toggle("draws",t==="hl"||t==="pen"||t==="cover");drawTools();
}
/* Herramientas dibujadas como objetos; la punta toma el color elegido */
const ART={
  move:'<circle cx="22" cy="25" r="18" fill="#fff"/><path d="M22 14v22M11 25h22M22 14l-3 3M22 14l3 3M22 36l-3-3M22 36l3-3M11 25l3-3M11 25l3 3M33 25l-3-3M33 25l-3 3" fill="none" class="dl" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/><rect x="16" y="43" width="12" height="21" class="s"/>',
  hl:'<path d="M15 22V11l14-6v17z" class="t"/><path d="M12 32l2-10h16l2 10z" class="d"/><rect x="9" y="31" width="26" height="34" rx="3" fill="#fff"/><rect x="9" y="42" width="26" height="6" class="t"/>',
  pen:'<path d="M22 3l3 9h-6z" class="t"/><path d="M19 12h6l5 16H14z" fill="#f3d3a5"/><rect x="14" y="28" width="16" height="37" class="t"/><path d="M19.500 28v37M24.500 28v37" stroke="#fff" stroke-opacity=".35" stroke-width="1.500"/>',
  text:'<rect x="6" y="10" width="32" height="32" rx="5" fill="#fff"/><path d="M14 22v-4h16v4M22 18v17M18 35h8" fill="none" class="dl" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><rect x="13" y="42" width="18" height="22" class="s"/>',
  sign:'<path d="M22 3l9 20-4 11H17l-4-11z" fill="#ffc23d"/><path d="M22 6v14" class="dl" stroke-width="1.800"/><circle cx="22" cy="22" r="2.600" class="d"/><rect x="13" y="33" width="18" height="32" rx="2" fill="#fff"/><rect x="13" y="39" width="18" height="3" fill="#ffc23d"/>',
  img:'<rect x="5" y="9" width="34" height="42" rx="2" fill="#fff"/><rect x="9" y="13" width="26" height="24" fill="#7fc4f7"/><circle cx="28" cy="20" r="3.500" fill="#ffc23d"/><path d="M9 37l9-12 7 8 4-4 6 8z" fill="#2f9e78"/>',
  cover:'<path d="M7 12h30v26l-9 9H7z" fill="#fff"/><path d="M37 38h-9v9z" class="s"/><path d="M12 20h17M12 27h13" class="sl" stroke-width="3" stroke-linecap="round"/>'};
function paintTools(){
  const box=$("#etools");
  if(!box.childElementCount)box.append(...TOOLS.map(([k,l])=>{const a=s$("svg",{viewBox:"0 0 44 64",class:"art","aria-hidden":"true"});a.innerHTML=ART[k];
    const b=h("button",{on:{click:()=>setTool(k)}},h("span",{class:"well"},a),h("span",{class:"lb"},l));b.dataset.k=k;return b}));
  for(const b of box.children){const on=b.dataset.k===E.tool;b.classList.toggle("on",on);b.setAttribute("aria-pressed",on);b.style.setProperty("--tip",b.dataset.k==="hl"?E.hl:E.pen)}
}
function drawTools(){
  paintTools();
  $("#eundo").disabled=!E.hist.length;$("#eredo").disabled=!E.fut.length;$("#esave").disabled=!E.items.length;
  const o=$("#eopts"),it=E.items.find(x=>x.id===E.sel);
  const sw=(list,key,fn)=>list.map(c=>swatch(c,(fn?it.color:E[key])===c,()=>{if(fn)fn(c);else E[key]=c;drawTools()}));
  const rng=(key,min,max,lbl)=>h("input",{type:"range",min,max,step:.5,value:E[key],"aria-label":lbl,on:{input:e=>{E[key]=+e.target.value}}});
  if(E.tool==="hl")o.replaceChildren(...sw(HLC,"hl"),rng("hlw",6,40,"Grosor"));
  else if(E.tool==="pen")o.replaceChildren(...sw(PENC,"pen"),rng("penw",.5,12,"Grosor"));
  else if(E.tool==="text")o.replaceChildren("Toca la hoja donde quieras escribir.");
  else if(E.tool==="cover")o.replaceChildren("Arrastra sobre lo que quieras tapar. Al guardar podrás elegir si se elimina de verdad.");
  else if(it){
    const kids=[];
    if(it.type==="text")kids.push(h("button",{class:"b",on:{click:()=>textSheet(it)}},"Editar"));
    if(it.type==="text"||it.type==="stroke")kids.push(...sw(it.mul?HLC:PENC,"",c=>edit(()=>{replace(it.id,{color:c})})));
    kids.push(h("button",{class:"b bad",on:{click:()=>edit(()=>{E.items=E.items.filter(x=>x.id!==it.id);E.sel=null})}},"Borrar"));o.replaceChildren(...kids);
  }else o.replaceChildren(E.items.length?"Toca algo que hayas añadido para moverlo, cambiar su tamaño o borrarlo.":"Elige una herramienta para empezar. Mientras dibujas, mueve la hoja con dos dedos.");
}
/* Historial: los elementos nunca se modifican, se reemplazan */
const replace=(id,ch)=>{E.items=E.items.map(x=>x.id===id?{...x,...ch}:x)};
function edit(fn){E.hist.push(E.items);if(E.hist.length>100)E.hist.shift();E.fut=[];E.dirty=true;fn();redraw()}
function undo(){if(!E.hist.length)return;E.fut.push(E.items);E.items=E.hist.pop();E.sel=null;E.dirty=E.items.length>0;redraw()}
function redo(){if(!E.fut.length)return;E.hist.push(E.items);E.items=E.fut.pop();E.sel=null;E.dirty=true;redraw()}
function redraw(){P.forEach(p=>p&&p.ov&&paint(p));drawTools();draftEdit()}
function select(id){if(E.sel===id)return;E.sel=id;redraw()}

function pathOf(q){
  if(q.length===1)return`M${q[0][0]} ${q[0][1]}l.01 0`;
  let d=`M${q[0][0]} ${q[0][1]}`;for(let i=1;i<q.length-1;i++)d+=`Q${q[i][0]} ${q[i][1]} ${(q[i][0]+q[i+1][0])/2} ${(q[i][1]+q[i+1][1])/2}`;
  return d+`L${q[q.length-1][0]} ${q[q.length-1][1]}`;
}
const mctx=h("canvas").getContext("2d");
function textBox(it){mctx.font=it.size+"px "+FONT;const l=it.text.split("\n");return{w:Math.max(8,...l.map(x=>mctx.measureText(x).width)),h:l.length*it.size*1.2}}
function bbox(it){
  if(it.type==="stroke"){const xs=it.pts.map(p=>p[0]),ys=it.pts.map(p=>p[1]),m=it.w/2,x=Math.min(...xs)-m,y=Math.min(...ys)-m;return{x,y,w:Math.max(...xs)+m-x,h:Math.max(...ys)+m-y}}
  if(it.type==="text")return{x:it.x,y:it.y,...textBox(it)};return{x:it.x,y:it.y,w:it.w,h:it.h};
}
function node(it){
  let n;
  if(it.type==="stroke")n=s$("path",{d:pathOf(it.pts),fill:"none",stroke:it.color,"stroke-width":it.w,"stroke-linecap":it.mul?"butt":"round","stroke-linejoin":"round"});
  else if(it.type==="rect")n=s$("rect",{x:it.x,y:it.y,width:it.w,height:it.h,fill:it.color});
  else if(it.type==="img")n=s$("image",{x:it.x,y:it.y,width:it.w,height:it.h,href:it.src,preserveAspectRatio:"none"});
  else{n=s$("text",{"font-size":it.size,fill:it.color,"font-family":FONT,style:"white-space:pre"});it.text.split("\n").forEach((l,i)=>{const t=s$("tspan",{x:it.x,y:it.y+it.size*(.95+1.2*i)});t.textContent=l||" ";n.append(t)})}
  return n;
}
function overlay(p){
  if(p.ov)return;p.hl=s$("svg",{class:"ov mul",viewBox:`0 0 ${p.w} ${p.h}`,preserveAspectRatio:"none"});p.el.append(p.hl);p.ov=s$("svg",{class:"ov",viewBox:`0 0 ${p.w} ${p.h}`,preserveAspectRatio:"none"});p.el.append(p.ov);
  p.ov.addEventListener("pointerdown",e=>down(e,p));paint(p);
}
function paint(p){
  p.ov.replaceChildren();p.hl.replaceChildren();
  for(const it of E.items){
    if(it.p!==p.i)continue;const n=node(it);n.setAttribute("class","it");n.dataset.id=it.id;(it.mul?p.hl:p.ov).append(n);
    if(it.type==="text"||it.type==="stroke"){const b=bbox(it);p.ov.append(s$("rect",{x:b.x-5,y:b.y-5,width:b.w+10,height:b.h+10,fill:"transparent",class:"it","data-id":it.id}))}
    if(it.id===E.sel){const b=bbox(it);p.ov.append(s$("rect",{class:"sel",x:b.x-3,y:b.y-3,width:b.w+6,height:b.h+6}));
      // El círculo va por fuera de la esquina: así nunca tapa un texto corto que se quiere mover
      if(it.type!=="stroke"){const r=11/zoom(p),c=s$("circle",{class:"hd",cx:Math.min(p.w-r,b.x+b.w+3+r*.9),cy:Math.min(p.h-r,b.y+b.h+3+r*.9),r});p.ov.append(c)}}
  }
}
const at=(e,p)=>{const r=p.ov.getBoundingClientRect();return[Math.round((e.clientX-r.left)/r.width*p.w*10)/10,Math.round((e.clientY-r.top)/r.height*p.h*10)/10]};
function cancelStroke(){if(cur){const c=cur;cur=null;c.stop();redraw()}}
function track2(e,move,up){
  const id=e.pointerId,mv=x=>{if(x.pointerId===id&&cur)move(x)};
  const stop=()=>{removeEventListener("pointermove",mv);removeEventListener("pointerup",end);removeEventListener("pointercancel",can)};
  const end=x=>{if(x.pointerId!==id)return;stop();if(cur){cur=null;up()}};
  const can=x=>{if(x.pointerId===id){stop();cur=null;E&&redraw()}};
  cur={stop};addEventListener("pointermove",mv);addEventListener("pointerup",end);addEventListener("pointercancel",can);
}
function down(e,p){
  if(!E||!e.isPrimary||e.button>0||cur)return;E.page=p.i;const [x0,y0]=at(e,p);const t=E.tool;
  if(t==="hl"||t==="pen"){
    const it={id:uid++,p:p.i,type:"stroke",pts:[[x0,y0]],color:t==="hl"?E.hl:E.pen,w:t==="hl"?E.hlw:E.penw,mul:t==="hl"};let n=node(it);(it.mul?p.hl:p.ov).append(n);
    track2(e,ev=>{for(const v of (ev.getCoalescedEvents?ev.getCoalescedEvents():[]).concat(ev)){const q=at(v,p),l=it.pts[it.pts.length-1];if(t==="hl")it.pts[1]=[q[0],Math.abs(q[1]-y0)<Math.abs(q[0]-x0)*.35+4?y0:q[1]];else if(Math.hypot(q[0]-l[0],q[1]-l[1])>.7)it.pts.push(q)}n.setAttribute("d",pathOf(it.pts))},
      ()=>{if(t==="hl"&&(it.pts.length<2||Math.hypot(it.pts[1][0]-x0,it.pts[1][1]-y0)<3)){redraw();return}edit(()=>{E.items=[...E.items,it]})});
  }else if(t==="cover"){
    const it={id:uid++,p:p.i,type:"rect",x:x0,y:y0,w:0,h:0,color:"#ffffff"};const n=node(it);n.setAttribute("stroke","#0f7d99");n.setAttribute("stroke-width",1);p.ov.append(n);
    track2(e,ev=>{const q=at(ev,p);it.x=Math.min(x0,q[0]);it.y=Math.min(y0,q[1]);it.w=Math.abs(q[0]-x0);it.h=Math.abs(q[1]-y0);for(const[k,v]of[["x",it.x],["y",it.y],["width",it.w],["height",it.h]])n.setAttribute(k,v)},
      ()=>{if(it.w<3||it.h<3){redraw();return}edit(()=>{E.items=[...E.items,it];E.sel=it.id;E.tool="move";document.body.classList.remove("draws")})});
  }else if(t==="text"){
    let far=false;track2(e,ev=>{const q=at(ev,p);if(Math.hypot(q[0]-x0,q[1]-y0)>8)far=true},()=>{if(!far)textSheet(null,p.i,x0,y0)});
  }else{
    const hd=e.target.classList.contains("hd"),id=hd?E.sel:+e.target.dataset.id;if(!id){if(E.sel)select(null);return}
    // Se repinta en el siguiente cuadro: quitar ahora el elemento tocado haría que Android desplace la hoja
    if(E.sel!==id){E.sel=id;requestAnimationFrame(()=>E&&redraw())}const o=E.items.find(i=>i.id===id),b=bbox(o);let ch=null,last=null;
    track2(e,ev=>{const q=at(ev,p),dx=q[0]-x0,dy=q[1]-y0;if(!ch&&Math.hypot(dx,dy)<2)return;
      if(hd){const k=Math.max(.08,Math.max((b.w+dx)/b.w,(b.h+dy)/b.h));ch=o.type==="text"?{size:Math.max(4,Math.round(o.size*k*10)/10)}:o.type==="rect"?{w:Math.max(3,b.w+dx),h:Math.max(3,b.h+dy)}:{w:o.w*k,h:o.h*k}}
      else ch=o.type==="stroke"?{pts:o.pts.map(z=>[z[0]+dx,z[1]+dy])}:{x:o.x+dx,y:o.y+dy};
      if(hd){const keep=E.items;replace(id,ch);paint(p);E.items=keep;return}
      // Al mover se desplaza solo ese elemento: con cientos de trazos repintar todo iría a tirones
      p.el.querySelectorAll(`svg.ov [data-id="${id}"],svg.ov .sel,svg.ov .hd`).forEach(n=>n.setAttribute("transform",`translate(${dx} ${dy})`));last=ev},
      ()=>{if(!ch){redraw();return}
        // Si se soltó sobre otra hoja, pasa a esa hoja
        const q=last&&!hd&&document.elementsFromPoint(last.clientX,last.clientY).map(n=>n.closest(".page")).find(Boolean),to=q&&P[+q.dataset.i];
        if(to&&to!==p&&to.ov){const a=at(last,to),b2=at(last,p),mx=a[0]-b2[0],my=a[1]-b2[1];ch=o.type==="stroke"?{p:to.i,pts:ch.pts.map(z=>[z[0]+mx,z[1]+my])}:{p:to.i,x:ch.x+mx,y:ch.y+my}}
        edit(()=>replace(id,ch))});
  }
}
const today=()=>new Date().toLocaleDateString("es-CO",{day:"2-digit",month:"2-digit",year:"numeric"}),SIGNS=8;
async function textSheet(it,pg,x,y){
  const t=h("textarea",{rows:3,value:it?it.text:"","aria-label":"Texto"});let color=it?it.color:E.tc,size=it?it.size:E.ts;
  const sw=h("div",{class:"chips"}),dr=()=>sw.replaceChildren(...PENC.map(c=>swatch(c,c===color,()=>{color=c;dr()})));dr();
  const put=(l,v)=>h("button",{class:"chip","aria-label":l,on:{click:()=>{t.setRangeText(v(),t.selectionStart,t.selectionEnd,"end");sheet.dirty=true;t.focus()}}},l==="Fecha de hoy"?l:v());
  const p=sheet(h("h3",null,it?"Cambiar texto":"Escribir en la hoja"),t,h("div",{class:"chips",style:"margin-top:8px"},put("Visto",()=>"✓"),put("Equis",()=>"✗"),put("Fecha de hoy",today)),h("label",null,"Tamaño"),chips([[9,"Pequeño"],[14,"Normal"],[20,"Grande"],[32,"Título"]],size,v=>size=v),h("label",null,"Color"),sw,h("div",{class:"row"},act("Cancelar",null),act(it?"Cambiar":"Añadir texto",()=>t.value,"pri")));
  setTimeout(()=>t.focus(),60);const v=await p;if(!E||v==null||!v.trim())return;const text=v.replace(/\s+$/,"").replace(/\t/g,"    ");
  if(it){edit(()=>replace(it.id,{text,color,size}));return}
  E.tc=color;E.ts=size;const n={id:uid++,p:pg,type:"text",x,y:y-size*.6,text,color,size};edit(()=>{E.items=[...E.items,n];E.sel=n.id;E.tool="move"});
}
/* Coloca una imagen en el centro de lo que se está viendo */
function place(src,iw,ih,frac,date){
  const v=sc.getBoundingClientRect(),shown=P.slice(1).map(p=>{const r=p.el.getBoundingClientRect();return[p,Math.max(0,Math.min(r.bottom,v.bottom)-Math.max(r.top,v.top))/Math.min(r.height,v.height),Math.abs((r.top+r.bottom-v.top-v.bottom)/2)]}).filter(x=>x[1]>.02);
  // La última hoja tocada si está a la vista, luego la actual si se ve entera, y si no la más centrada
  const pick=shown.find(x=>x[0].i===E.page&&x[1]>.3)||shown.find(x=>x[0].i===R.cur&&x[1]>.9)||shown.sort((a,b)=>b[1]-a[1]||a[2]-b[2])[0];
  const p=pick?pick[0]:P[R.cur],r=p.el.getBoundingClientRect();overlay(p);
  const w=p.w*frac,hh=w*ih/iw,k=Math.min(1,p.h*.8/hh),W=w*k,H=hh*k;
  const cy=((Math.max(r.top,v.top)+Math.min(r.bottom,v.bottom))/2-r.top)/r.height*p.h;
  const cx=((Math.max(r.left,v.left)+Math.min(r.right,v.right))/2-r.left)/r.width*p.w;
  const it={id:uid++,p:p.i,type:"img",x:Math.max(0,Math.min(p.w-W,cx-W/2)),y:Math.max(0,Math.min(p.h-H,cy-H/2)),w:W,h:H,src};
  const add=[it];if(date){const size=Math.max(7,Math.min(12,W*.085)),t={id:uid++,p:p.i,type:"text",text:date,color:"#111111",size,x:it.x,y:0};t.x=Math.max(0,it.x+(W-textBox(t).w)/2);t.y=Math.min(p.h-size*1.3,it.y+H+2);add.push(t)}
  document.body.classList.remove("draws");edit(()=>{E.items=[...E.items,...add];E.sel=it.id;E.tool="move"});if(R.pdf.numPages>1)toast("Quedó en la página "+p.i+". Arrástrala para moverla.",3200);
}
async function addImage(){
  const [f]=await pickFiles("image/*",{multiple:false});if(!f||!E)return;
  await guard("Cargando imagen…",async()=>{const c=await fileCanvas(f,1800);const png=/png|webp|gif/.test(f.type);place(c.toDataURL(png?"image/png":"image/jpeg",.88),c.width,c.height,.5)},"No se pudo leer esa imagen");
}
function signSheet(old){
  const saved=store.get("signs",[]),pad=h("canvas",{id:"pad",role:"img","aria-label":"Recuadro para firmar con el dedo"}),inks=[["#0b2c8a","azul"],["#111111","negra"]];let ink=old?old.ink:0,lines=old?old.lines:[],on=null;
  const ctx=pad.getContext("2d");
  const line=(l,g=ctx)=>{g.strokeStyle=inks[ink][0];g.lineWidth=2.6;g.lineCap=g.lineJoin="round";g.beginPath();l.forEach((q,i)=>{if(!i)g.moveTo(...q);else{const o=l[i-1];g.quadraticCurveTo(o[0],o[1],(o[0]+q[0])/2,(o[1]+q[1])/2)}});g.lineTo(l[l.length-1][0]+.1,l[l.length-1][1]);g.stroke()};
  const all=()=>{ctx.clearRect(0,0,4000,4000);lines.forEach(l=>line(l))};
  // El lienzo sigue el tamaño del recuadro: al girar el teléfono la firma no se deforma
  const fit=()=>{const d=devicePixelRatio||1,r=pad.getBoundingClientRect();if(!r.width)return;pad.width=r.width*d;pad.height=r.height*d;ctx.setTransform(d,0,0,d,0,0);all()};
  pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);on=[[e.offsetX,e.offsetY]];lines.push(on);sheet.dirty=true;all()};
  pad.onpointermove=e=>{if(on){on.push([e.offsetX,e.offsetY]);all()}};pad.onpointerup=pad.onpointercancel=()=>{on=null};
  const use=()=>{
    if(!lines.length){toast("Dibuja tu firma en el recuadro");return}
    const a=lines.flat(),x=Math.min(...a.map(q=>q[0]))-4,y=Math.min(...a.map(q=>q[1]))-4,w=Math.max(...a.map(q=>q[0]))+4-x,hh=Math.max(...a.map(q=>q[1]))+4-y;
    const c=h("canvas",{width:Math.ceil(w*3),height:Math.ceil(hh*3)}),g=c.getContext("2d");g.scale(3,3);g.translate(-x,-y);lines.forEach(l=>line(l,g));
    const u=c.toDataURL("image/png"),ok=!keep.checked||store.set("signs",[{u,w:c.width,h:c.height},...saved].slice(0,SIGNS));closeSheet();place(u,c.width,c.height,.32,stamp());if(!ok)toast("La firma se puso, pero no quedó guardada: no hay espacio",4500);
  };
  const keep=h("input",{type:"checkbox",checked:true}),dated=h("input",{type:"checkbox",checked:!!store.get("signdate",0),on:{change:()=>store.set("signdate",dated.checked?1:0)}}),stamp=()=>dated.checked?today():"";
  const list=h("div",{class:"sigs"});list.replaceChildren(...saved.map((s,i)=>h("div",{style:"flex:none;text-align:center"},h("button",{"aria-label":"Usar firma guardada "+(i+1),on:{click:()=>{const d=stamp();closeSheet();place(s.u,s.w,s.h,.32,d)}}},h("img",{src:s.u,alt:""})),
    h("button",{class:"del","aria-label":"Borrar firma guardada "+(i+1),on:{click:async()=>{if(await ask("¿Borrar esta firma?","Se quita de las firmas guardadas. Los PDF ya firmados no cambian.","Borrar","bad"))store.set("signs",saved.filter(x=>x!==s));if(E)signSheet({ink,lines})}}},"Borrar"))));
  const tint=h("button",{class:"b",on:{click:()=>{ink=1-ink;tint.textContent="Tinta "+inks[ink][1];all()}}},"Tinta "+inks[ink][1]);
  sheet(h("h3",null,"Firmar"),saved.length>0&&h("p",null,"Toca una firma guardada o dibuja otra."),list,pad,h("label",{class:"chk"},keep,"Guardar esta firma en el teléfono"),h("label",{class:"chk"},dated,"Poner la fecha de hoy debajo"),
    h("div",{class:"row"},tint,h("button",{class:"b",on:{click:()=>{lines=[];sheet.dirty=false;all()}}},"Limpiar"),h("button",{class:"b pri",on:{click:use}},"Usar firma")));
  $("#sheet").className="nz";sheet.dirty=lines.length>0;fit();new ResizeObserver(fit).observe(pad);
}

/* Escribe los elementos en el PDF. views[i]={t: transformación de PDF.js a escala 1} */
const inv=([a,b,c,d,e,f])=>{const k=a*d-b*c;return[d/k,-b/k,-c/k,a/k,(c*f-d*e)/k,(b*e-a*f)/k]};
const rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255);
/* Letras que trae la fuente estándar de los PDF; lo demás (emojis, otros alfabetos) se dibuja como imagen */
const LATIN=/[^\x20-\x7e\xa0-\xff€‚„…†‡‰Š‹ŒŽ‘’“”•–—™š›œžŸ]/g;
const latin=t=>t.search(LATIN)<0;
async function bake(doc,items,views){
  const L=await pdfLib(),pages=doc.getPages(),cache=new Map(),by=new Map();let font=null;
  for(const it of items){if(!by.has(it.p))by.set(it.p,[]);by.get(it.p).push(it)}
  const image=async src=>{if(!cache.has(src)){const u=new Uint8Array(await (await fetch(src)).arrayBuffer());cache.set(src,src.startsWith("data:image/png")?await doc.embedPng(u):await doc.embedJpg(u))}return cache.get(src)};
  for(const[n,list]of by){
    const pg=pages[n-1],ops=[...pdfTools(L).close(doc,n-1),L.pushGraphicsState(),L.concatTransformationMatrix(...inv(views[n].t))];
    const gs=(op,mul)=>L.setGraphicsState(pg.node.newExtGState("LpG",doc.context.register(doc.context.obj({Type:"ExtGState",ca:op,CA:op,BM:mul?"Multiply":"Normal"}))));
    const img=async(src,x,y,w,hh)=>{const im=await image(src);ops.push(L.pushGraphicsState(),L.concatTransformationMatrix(w,0,0,-hh,x,y+hh),L.drawObject(pg.node.newXObject("LpI",im.ref)),L.popGraphicsState())};
    for(const it of [...list.filter(x=>x.mul),...list.filter(x=>!x.mul)]){ // los resaltados van debajo, igual que en pantalla
      ops.push(L.pushGraphicsState());if(it.mul||it.op)ops.push(gs(it.op||1,it.mul));
      if(it.type==="stroke"){
        const q=it.pts;ops.push(L.setStrokingRgbColor(...rgb(it.color)),L.setLineWidth(it.w),L.setLineCap(it.mul?0:1),L.setLineJoin(1),L.moveTo(...q[0]));
        for(let i=1;i<q.length-1;i++)ops.push(L.appendQuadraticCurve(q[i][0],q[i][1],(q[i][0]+q[i+1][0])/2,(q[i][1]+q[i+1][1])/2));
        const z=q[q.length-1];ops.push(L.lineTo(z[0]+(q.length<2?.01:0),z[1]),L.stroke());
      }else if(it.type==="rect")ops.push(L.setFillingRgbColor(...rgb(it.color)),L.moveTo(it.x,it.y),L.lineTo(it.x+it.w,it.y),L.lineTo(it.x+it.w,it.y+it.h),L.lineTo(it.x,it.y+it.h),L.closePath(),L.fill());
      else if(it.type==="img")await img(it.src,it.x,it.y,it.w,it.h);
      else{
        font=font||await doc.embedFont(L.StandardFonts.Helvetica);
        if(it.rot)ops.push(L.concatTransformationMatrix(Math.cos(it.rot),Math.sin(it.rot),-Math.sin(it.rot),Math.cos(it.rot),it.x,it.y));
        const X=it.rot?0:it.x,Y=it.rot?0:it.y,lines=(it.ghost?it.text.replace(LATIN,""):it.text).split("\n"),enc=lines.every(latin)?lines.map(l=>font.encodeText(l)):null;
        if(enc){
          const F=pg.node.newFontDictionary("LpF",font.ref);ops.push(L.beginText(),L.setFontAndSize(F,it.size),L.setFillingRgbColor(...rgb(it.color||"#000000")));
          if(it.ghost){const w=font.widthOfTextAtSize(lines[0],it.size);ops.push(L.setTextRenderingMode(3));if(w>0)ops.push(L.setCharacterSqueeze(it.bw/w*100))}
          enc.forEach((t,i)=>{const dx=it.center?-font.widthOfTextAtSize(lines[i],it.size)/2:0;ops.push(L.setTextMatrix(1,0,0,-1,X+dx,Y+it.size*(it.center?.35:.95+1.2*i)),L.showText(t))});ops.push(L.endText());
        }else{ // emojis y otros alfabetos: se dibujan como imagen
          const b=textBox(it),k=4,c=h("canvas",{width:Math.ceil((b.w+4)*k),height:Math.ceil((b.h+4)*k)}),g=c.getContext("2d");g.scale(k,k);g.font=it.size+"px "+FONT;g.fillStyle=it.color;
          lines.forEach((l,i)=>g.fillText(l,0,it.size*(.95+1.2*i)));await img(c.toDataURL("image/png"),X-(it.center?b.w/2:0),Y-(it.center?b.h/2:0),b.w+4,b.h+4);
        }
      }
      ops.push(L.popGraphicsState());
    }
    ops.push(L.popGraphicsState());pg.pushOperators(...ops);
  }
}
async function views(pdf,list){const v={};for(const n of list)if(!v[n]){const q=(await pdf.getPage(n)).getViewport({scale:1});v[n]={t:q.transform,w:q.width,h:q.height}}return v}
/* Abre el PDF actual para cambiarlo, aplica fn y entrega la copia, protegida igual que el original.
   Si trae firma digital, los cambios se añaden al final del archivo para que esa firma siga siendo comprobable */
async function remake(tag,fn,{note="",wipes=false,sealed=true,flag}={}){
  const r=R;if(!r)return null;
  return guard("Preparando…",async say=>{
    await mayEdit(r.pdf,flag);const bytes=await host.bytes(r.id,say),L=await pdfLib(),signed=isSigned(bytes),add=signed&&!wipes&&!(await r.pdf.getPermissions())&&!r.pdf._pw;say.check();
    if(signed&&!add&&!(await unbusy(()=>ask("Este PDF tiene firma digital","La copia perderá la validez de esa firma. El original no cambia.","Seguir"))))throw STOP;
    const doc=await loadForEdit(bytes,r.pdf,add?{forIncrementalUpdate:true}:{});
    const T=pdfTools(L);if(Object.keys(r.fill).length){await T.fill(doc,r.fill);if(tag!=="lleno")note+=(note?" ":"")+"Incluye lo que llenaste en el formulario."}
    await fn(doc,r.pdf,say);if(!add)T.unclaim(doc);await say("Guardando…");let out;
    if(add){out=await doc.commit({useObjectStreams:false});note+=(note?" ":"")+"La firma digital original se conserva; quien la revise verá que hubo cambios después."}
    else{if(sealed)await relock(L,doc,r.pdf);out=await(bytes.length>HEAVY?savePieces(L,doc):saveDoc(doc))}
    return deliver(out,copyName(r.name,tag),note,sealed&&r.pdf._pw||doc._secret);
  },"No se pudo guardar el PDF. Tu original no cambió.",true);
}
/* Zona que ocupa un elemento, en coordenadas del PDF */
function pdfBox(t,b){const m=inv(t),q=[[b.x,b.y],[b.x+b.w,b.y+b.h]].map(([x,y])=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]]);return[Math.min(q[0][0],q[1][0]),Math.min(q[0][1],q[1][1]),Math.max(q[0][0],q[1][0]),Math.max(q[0][1],q[1][1])]}
const cross=(a,b)=>a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3];
/* Lo añadido queda por encima de los campos y cuadros que toca */
async function settleUnder(doc,items,v,hard){
  const T=pdfTools(await pdfLib()),gone=new Set();
  for(const n of new Set(items.map(x=>x.p))){const on=items.filter(x=>x.p===n),all=on.map(x=>pdfBox(v[n].t,bbox(x)));T.settle(doc,n-1,b=>all.some(x=>cross(x,b)),hard&&on.some(x=>x.type==="rect")).forEach(r=>gone.add(r))}
  return gone;
}
/* ¿Se añadió algo encima de un campo o cuadro de otra app? */
async function overFields(pdf,items){
  const v=await views(pdf,items.map(x=>x.p));for(const n of new Set(items.map(x=>x.p))){const an=await(await pdf.getPage(n)).getAnnotations();if(an.some(a=>!["Link","Popup","Text","FileAttachment"].includes(a.subtype)&&items.some(x=>x.p===n&&cross(pdfBox(v[n].t,bbox(x)),a.rect))))return true}return false;
}
/* Cambia páginas enteras por su imagen: lo que había debajo deja de existir en el archivo */
async function flatten(doc,list,say,gone=new Set()){
  const L=await pdfLib(),tmp=await lib.getDocument({data:await saveDoc(doc),isEvalSupported:false,cMapUrl:new URL("cmaps/",location.href).href,cMapPacked:true}).promise;
  try{
    const v=await views(tmp,list),items=[];let k=0;
    for(const n of list){await say(`Eliminando lo tapado, ${++k} de ${list.length}…`);const c=await drawPage(tmp,n,2400);items.push({p:n,type:"img",x:0,y:0,w:v[n].w,h:v[n].h,src:c.toDataURL("image/jpeg",.88)});c.width=0}
    const T=pdfTools(L),dead=T.wipe(doc,list);gone.forEach(r=>dead.add(r));await bake(doc,items,v);await doc.flush();T.sweep(doc,dead);
  }finally{tmp.destroy()}
}
async function saveEdit(){
  if(!E||!E.items.length)return;const items=E.items,covers=[...new Set(items.filter(x=>x.type==="rect").map(x=>x.p))].sort((a,b)=>a-b);let hard=false;select(null);
  if(covers.length){hard=await sheet(h("h3",null,"¿Qué hacer con lo tapado?"),h("p",null,"«Solo tapar» deja el contenido debajo: otra persona podría recuperarlo. «Eliminar de verdad» convierte en imagen "+(covers.length===1?"la página "+covers[0]:"las páginas "+covers.join(", "))+", y ahí ya no se podrá buscar ni copiar texto."),
      h("div",{class:"row"},act("Solo tapar","no"),act("Eliminar de verdad","yes","pri")));if(!hard)return;hard=hard==="yes"}
  const r=R,page=r.cur,over=await overFields(r.pdf,items).catch(()=>true);if(R!==r||!E)return;
  const res=await remake("editado",async(doc,pdf,say)=>{const v=await views(pdf,items.map(x=>x.p)),gone=await settleUnder(doc,items,v,hard);await bake(doc,items,v);if(hard)await flatten(doc,covers,say,gone);else if(gone.size)pdfTools(await pdfLib()).sweep(doc,gone)},{note:(hard?"Lo tapado ya no está en esta copia.":"Tu original quedó igual.")+(items.some(x=>x.type==="text"&&!latin(x.text.replace(/[✓✗]/g,"")))?" Los textos con emojis u otros alfabetos quedaron como imagen: se ven igual, pero no se pueden buscar.":""),wipes:hard||over});
  if(res){if(E)endEdit();if(R===r&&filled())clearFill(r);openCopy(res,page)}
}
