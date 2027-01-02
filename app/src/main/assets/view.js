"use strict";
/* Cómo se lee: color, brillo, hoja fija, solo texto y deslizador de páginas */
function setMode(m){mode=m;store.set("mode",m);applyMode();modeLabel($("#rbot").lastChild)}
const setDim=v=>{store.set("dim",v);$("#dim").style.opacity=v/100};
const setLock=v=>{store.set("lockx",v);document.body.classList.toggle("lockx",!!v)};
function viewSheet(){
  const looks=h("div",{class:"looks"}),dr=()=>looks.replaceChildren(...MODES.map(([k,l],i)=>h("button",{class:"look "+k+(mode===i?" on":""),"aria-pressed":mode===i,on:{click:()=>{setMode(i);dr()}}},h("span",{"aria-hidden":"true"},"Aa"),l)));dr();
  sheet(h("h3",null,"Cómo leer"),looks,h("label",null,"Bajar el brillo de la hoja"),h("input",{type:"range",min:0,max:70,step:5,value:store.get("dim",0),"aria-label":"Bajar el brillo de la hoja","data-free":"",on:{input:e=>setDim(+e.target.value)}}),
    check("Fijar la hoja para que no se mueva de lado",store.get("lockx",0),v=>setLock(v?1:0)),
    h("div",{class:"row"},h("button",{class:"b",on:{click:()=>{closeSheet();openPlain()}}},icon("text"),"Solo el texto, en grande"),act("Listo",null,"pri")));
}
/* Solo texto: reúne los renglones en párrafos. Puede desordenar tablas y columnas, por eso es opcional */
let Z=null;
function paras(items){
  const l=[];let s="";for(const[t,eol]of items){s+=t;if(eol){l.push(s.trim());s=""}}l.push(s.trim());const max=Math.max(...l.map(x=>x.length)),out=[];let p="";
  for(const x of l){if(!x){if(p){out.push(p);p=""}continue}p=p.endsWith("-")&&/^[a-záéíóúñ]/.test(x)?p.slice(0,-1)+x:p+(p?" ":"")+x;if(x.length<max*.62||/[.:!?]$/.test(x)&&x.length<max*.9){out.push(p);p=""}}
  if(p)out.push(p);return out;
}
async function openPlain(){const r=R;if(!r)return;Z={n:r.cur};show("plain");bars();drawPlain()}
async function drawPlain(){
  const r=R,z=Z,n=z.n,N=r.pdf.numPages,it=await pageItems(n);if(Z!==z||z.n!==n)return;const l=paras(it),b=$("#ptext");b.style.fontSize=store.get("psize",22)+"px";$("#pname").textContent="Página "+n+" de "+N;
  b.replaceChildren(...(l.length?l.map(x=>h("p",null,x)):[h("p",null,"Esta página no tiene texto. Si es un escaneo, usa «Reconocer texto» en Más opciones.")]));$("#plain .scroll").scrollTop=0;
  const a=ibtn("prev","Anterior",()=>stepPlain(-1)),c=ibtn("next","Siguiente",()=>stepPlain(1));a.disabled=n<=1;c.disabled=n>=N;$("#pacts").replaceChildren(a,ibtn("text","Más pequeña",()=>sizePlain(-3)),ibtn("text","Más grande",()=>sizePlain(3)),c);
}
const stepPlain=k=>{Z.n=Math.min(R.pdf.numPages,Math.max(1,Z.n+k));drawPlain()};
const sizePlain=k=>{const v=Math.min(48,Math.max(16,store.get("psize",22)+k));store.set("psize",v);$("#ptext").style.fontSize=v+"px"};
function closePlain(){const n=Z?Z.n:0;Z=null;show("reader");bars();if(R&&n)goTo(n,false)}
/* Deslizador: aparece al mover la hoja en documentos largos */
const knob=$("#knob");let held=false;
const kTop=()=>76,kLen=()=>Math.max(60,$("#reader").clientHeight-76-150);
function drawKnob(){
  if(!R||R.pdf.numPages<8||E||held)return;const N=R.pdf.numPages;knob.style.transform=`translateY(${kTop()+kLen()*(R.cur-1)/(N-1)}px)`;knob.firstChild.textContent=R.cur;knob.classList.add("open");clearTimeout(drawKnob.t);drawKnob.t=setTimeout(()=>{if(!held)knob.classList.remove("open")},1400);
}
knob.append(h("span"));
knob.addEventListener("pointerdown",e=>{if(!R)return;e.preventDefault();held=true;knob.setPointerCapture(e.pointerId);knob.classList.add("held");const top=$("#reader").getBoundingClientRect().top,N=R.pdf.numPages;let q=0;
  const mv=v=>{const f=Math.min(1,Math.max(0,(v.clientY-top-kTop()-22)/kLen())),n=Math.round(1+f*(N-1));knob.style.transform=`translateY(${kTop()+kLen()*f}px)`;knob.firstChild.textContent=n;if(!q)q=requestAnimationFrame(()=>{q=0;if(R&&held&&+knob.firstChild.textContent!==R.cur)goTo(+knob.firstChild.textContent,false)})};
  const up=()=>{held=false;knob.classList.remove("held");knob.onpointermove=knob.onpointerup=knob.onpointercancel=null;if(R&&+knob.firstChild.textContent!==R.cur)goTo(+knob.firstChild.textContent,false);drawKnob()};
  knob.onpointermove=mv;knob.onpointerup=knob.onpointercancel=up});
setDim(store.get("dim",0));setLock(store.get("lockx",0));
