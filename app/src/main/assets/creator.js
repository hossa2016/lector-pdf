"use strict";
/* Imágenes a PDF y escáner. Cada imagen: {file, quad:[4 esquinas 0..1]|null, rot, look} */
let C=null,K=null;
async function fileCanvas(file,max){
  let bmp;try{bmp=await createImageBitmap(file,{imageOrientation:"from-image"})}catch(e){
    bmp=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(nice("No se pudo leer «"+file.name+"». Prueba con JPG o PNG."));i.src=URL.createObjectURL(file)})}
  const w=bmp.width,hh=bmp.height,k=Math.min(1,max/Math.max(w,hh)),c=h("canvas",{width:Math.max(1,Math.round(w*k)),height:Math.max(1,Math.round(hh*k))});
  const g=c.getContext("2d",{willReadFrequently:true});g.imageSmoothingQuality="high";g.drawImage(bmp,0,0,c.width,c.height);bmp.close&&bmp.close();return c;
}
/* Endereza el cuadrilátero q (en píxeles) a un rectángulo */
function warp(src,q){
  const D=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),W=Math.max(8,Math.round(Math.max(D(q[0],q[1]),D(q[3],q[2])))),H=Math.max(8,Math.round(Math.max(D(q[0],q[3]),D(q[1],q[2]))));
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q,dx1=x1-x2,dx2=x3-x2,sx=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,sy=y0-y1+y2-y3,z=dx1*dy2-dx2*dy1;
  const g=(sx*dy2-dx2*sy)/z,k=(dx1*sy-sx*dy1)/z,a=x1-x0+g*x1,b=x3-x0+k*x3,d=y1-y0+g*y1,e=y3-y0+k*y3;
  const sw=src.width,sh=src.height,s=src.getContext("2d").getImageData(0,0,sw,sh).data,out=h("canvas",{width:W,height:H}),oc=out.getContext("2d",{willReadFrequently:true}),im=oc.createImageData(W,H),o=im.data;
  for(let y=0,p=0;y<H;y++){const v=(y+.5)/H;for(let x=0;x<W;x++,p+=4){const u=(x+.5)/W,n=1/(g*u+k*v+1);
    let fx=(a*u+b*v+x0)*n-.5,fy=(d*u+e*v+y0)*n-.5;fx=fx<0?0:fx>sw-1.001?sw-1.001:fx;fy=fy<0?0:fy>sh-1.001?sh-1.001:fy;
    const ix=fx|0,iy=fy|0,tx=fx-ix,ty=fy-iy,i=(iy*sw+ix)*4,j=i+(iy+1<sh?sw*4:0),r=ix+1<sw?4:0;
    for(let c=0;c<3;c++)o[p+c]=(s[i+c]*(1-tx)+s[i+r+c]*tx)*(1-ty)+(s[j+c]*(1-tx)+s[j+r+c]*tx)*ty;o[p+3]=255}}
  oc.putImageData(im,0,0);return out;
}
/* Quita sombras dividiendo cada punto por el brillo del papel a su alrededor */
function look(c,kind){
  if(kind==="photo")return c;const w=c.width,hh=c.height,g=c.getContext("2d",{willReadFrequently:true}),im=g.getImageData(0,0,w,hh),d=im.data;
  if(kind==="gray"){for(let i=0;i<d.length;i+=4)d[i]=d[i+1]=d[i+2]=d[i]*.3+d[i+1]*.59+d[i+2]*.11;g.putImageData(im,0,0);return c}
  const S=24,gw=Math.ceil(w/S)+1,gh=Math.ceil(hh/S)+1;let bg=new Float32Array(gw*gh);
  for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){let m=0;for(let yy=Math.max(0,(y-1)*S);yy<Math.min(hh,(y+1)*S);yy+=3)for(let xx=Math.max(0,(x-1)*S);xx<Math.min(w,(x+1)*S);xx+=3){const i=(yy*w+xx)*4,l=d[i]*.3+d[i+1]*.59+d[i+2]*.11;if(l>m)m=l}bg[y*gw+x]=Math.max(40,m)}
  for(let n=0;n<2;n++){const t=new Float32Array(bg);for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){let a=0,q=0;for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const X=x+i,Y=y+j;if(X>=0&&Y>=0&&X<gw&&Y<gh){a+=t[Y*gw+X];q++}}bg[y*gw+x]=a/q}}
  for(let y=0,p=0;y<hh;y++){const fy=y/S,iy=fy|0,ty=fy-iy;for(let x=0;x<w;x++,p+=4){const fx=x/S,ix=fx|0,tx=fx-ix,i=iy*gw+ix,b=(bg[i]*(1-tx)+bg[i+1]*tx)*(1-ty)+(bg[i+gw]*(1-tx)+bg[i+gw+1]*tx)*ty,k=1.08/b;
    if(kind==="bw"){const l=(d[p]*.3+d[p+1]*.59+d[p+2]*.11)*k,v=(l-.62)*5+.5;d[p]=d[p+1]=d[p+2]=v<0?0:v>1?255:v*255}
    else for(let c2=0;c2<3;c2++){let v=d[p+c2]*k;v=v>=1?1:v*v*(1.35-.35*v);d[p+c2]=v*255}}}
  g.putImageData(im,0,0);return c;
}
/* Busca la hoja clara más grande de la foto; devuelve null si no es convincente */
function findSheet(c){
  const k=200/Math.max(c.width,c.height),w=Math.max(2,Math.round(c.width*k)),hh=Math.max(2,Math.round(c.height*k)),s=h("canvas",{width:w,height:hh}),g=s.getContext("2d");g.filter="blur(1.5px)";g.drawImage(c,0,0,w,hh);
  const d=g.getImageData(0,0,w,hh).data,N=w*hh,l=new Uint8Array(N),H=new Uint32Array(256);let sum=0;
  for(let i=0;i<N;i++){l[i]=d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11;H[l[i]]++;sum+=l[i]}
  let wb=0,sb=0,best=0,th=128;for(let t=0;t<256;t++){wb+=H[t];if(!wb||wb===N)continue;sb+=t*H[t];const q=wb*(N-wb)*(sb/wb-(sum-sb)/(N-wb))**2;if(q>best){best=q;th=t}}
  const seen=new Uint8Array(N);let top=null;
  for(let i=0;i<N;i++){if(seen[i]||l[i]<=th)continue;const st=[i];seen[i]=1;let n=0,a=[1e9],b=[-1e9],e=[-1e9],f=[1e9];
    while(st.length){const p=st.pop(),x=p%w,y=p/w|0;n++;if(x+y<a[0])a=[x+y,x,y];if(x-y>b[0])b=[x-y,x,y];if(x+y>e[0])e=[x+y,x,y];if(x-y<f[0])f=[x-y,x,y];
      for(const[q,ok]of[[p-1,x>0],[p+1,x<w-1],[p-w,y>0],[p+w,y<hh-1]])if(ok&&!seen[q]&&l[q]>th){seen[q]=1;st.push(q)}}
    if(!top||n>top.n)top={n,q:[a,b,e,f].map(z=>[z[1],z[2]])}}
  if(!top)return null;const q=top.q;let A=0;for(let i=0;i<4;i++){const u=q[i],v=q[(i+1)%4];A+=u[0]*v[1]-v[0]*u[1]}A=Math.abs(A/2);
  if(A<N*.18||A>N*.96||top.n/A<.72||top.n/A>1.15)return null;return q.map(([x,y])=>[Math.min(1,Math.max(0,x/(w-1))),Math.min(1,Math.max(0,y/(hh-1)))]);
}
async function process(it,max){
  let c=await fileCanvas(it.file,max);if(it.quad)c=warp(c,it.quad.map(([x,y])=>[x*c.width,y*c.height]));c=look(c,it.look);
  if(it.rot){const s=it.rot%180!==0,o=h("canvas",{width:s?c.height:c.width,height:s?c.width:c.height}),g=o.getContext("2d");g.translate(o.width/2,o.height/2);g.rotate(it.rot*Math.PI/180);g.drawImage(c,-c.width/2,-c.height/2);c=o}
  return c;
}
async function startCreator(scan){
  C={list:[],scan,name:"",size:"letter",margin:0};show("creator");bars();drawCreator();await addImages(scan);
}
async function addImages(cam){
  const files=await pickFiles("image/*",{camera:cam,multiple:!cam});if(!C||!files.length)return;
  await guard("Preparando imágenes…",async say=>{let n=0,bad=0;
    for(const file of files){if(files.length>1)await say(`Preparando imagen ${++n} de ${files.length}…`);
      const it={file,quad:null,rot:0,look:cam?"doc":"photo"};
      try{if(cam)it.quad=findSheet(await fileCanvas(file,700));it.pv=await process(it,420);C.list.push(it)}catch(e){console.error(e);bad++}}
    if(bad)toast(bad===1?"Una imagen no se pudo leer":bad+" imágenes no se pudieron leer",4000)});
  drawCreator();
  if(cam&&files.length)toast(C.list.at(-1)?.quad?"Hoja detectada y recortada. Tócala para ajustarla.":"No se detectó el borde de la hoja. Toca la foto para recortarla.",4000);
}
function drawCreator(){
  $("#cmake").disabled=!C.list.length;
  $("#cgrid").replaceChildren(...C.list.map((it,i)=>{const c=h("div",{class:"cell"},h("button",{class:"face","aria-label":"Ajustar imagen "+(i+1),on:{click:()=>openCrop(it)}},it.pv),h("div",{class:"cap"},h("span",{class:"n"},i+1),h("span",{class:"grip","aria-label":"Arrastrar para ordenar"},icon("grip"))));c._it=it;return c}));
  $("#ctip").textContent=C.list.length?"Toca una imagen para recortarla, girarla o mejorarla. Arrastra los puntos para cambiar el orden.":"Añade fotos de tu galería o toma una con la cámara. Cada imagen será una página.";
  $("#cacts").replaceChildren(ibtn("images","Galería",()=>addImages(false)),ibtn("cam","Cámara",()=>addImages(true)));
}
sortable($("#cgrid"),$("#creator .scroll"),()=>{C.list=[...$("#cgrid").children].map(c=>c._it);drawCreator()});

async function openCrop(it){
  $("#msg").classList.remove("show");
  await guard("Abriendo imagen…",async()=>{const c=await fileCanvas(it.file,1400);K={it,c,q:(it.quad||[[0,0],[1,0],[1,1],[0,1]]).map(p=>[...p]),look:it.look,rot:it.rot};show("crop");drawCrop()});
}
function drawCrop(){
  // La barra de abajo se llena primero: su altura decide cuánto espacio queda para la imagen
  $("#kacts").replaceChildren(h("div",{style:"width:100%;padding:6px 8px"},chips([["photo","Original"],["doc","Documento"],["bw","Blanco y negro"],["gray","Grises"]],K.look,v=>{K.look=v}),
    h("div",{style:"display:flex;gap:4px;margin-top:6px"},ibtn("crop","Detectar hoja",()=>{const q=findSheet(K.c);if(q){K.q=q;up()}else toast("No se detectó una hoja. Mueve las esquinas a mano.",3500)}),ibtn("full","Imagen completa",()=>{K.q=[[0,0],[1,0],[1,1],[0,1]];up()}),
      ibtn("rotate","Girar "+K.rot+"°",e=>{K.rot=(K.rot+90)%360;e.currentTarget.lastChild.textContent="Girar "+K.rot+"°"}),ibtn("trash","Quitar",()=>{C.list=C.list.filter(x=>x!==K.it);K=null;show("creator");drawCreator()}))));
  const st=$("#kstage"),W=st.clientWidth-48,H=st.clientHeight-48,k=Math.min(W/K.c.width,H/K.c.height),w=K.c.width*k,hh=K.c.height*k,L=(st.clientWidth-w)/2,T=(st.clientHeight-hh)/2;
  const css=`left:${L}px;top:${T}px;width:${w}px;height:${hh}px`;K.c.style.cssText=css;
  const sv=s$("svg",{viewBox:`0 0 ${w} ${hh}`,style:css}),pl=s$("path",{fill:"rgba(4,20,26,.6)","fill-rule":"evenodd"}),ln=s$("path",{fill:"none",stroke:"#ffd84a","stroke-width":2}),cs=K.q.map(()=>s$("circle",{r:13,fill:"#ffd84a",stroke:"#1a1a1a","stroke-width":2}));
  const up=()=>{const d="M"+K.q.map(p=>p[0]*w+" "+p[1]*hh).join("L")+"Z";pl.setAttribute("d",`M0 0H${w}V${hh}H0Z`+d);ln.setAttribute("d",d);cs.forEach((c,i)=>{c.setAttribute("cx",K.q[i][0]*w);c.setAttribute("cy",K.q[i][1]*hh)})};up();
  sv.append(pl,ln,...cs);st.replaceChildren(K.c,sv);
  st.onpointerdown=e=>{const r=sv.getBoundingClientRect(),X=v=>v.clientX-r.left,Y=v=>v.clientY-r.top;let b=0,bd=1e9;K.q.forEach((p,i)=>{const d=Math.hypot(p[0]*w-X(e),p[1]*hh-Y(e));if(d<bd){bd=d;b=i}});if(bd>60)return;
    const ox=K.q[b][0]*w-X(e),oy=K.q[b][1]*hh-Y(e);st.setPointerCapture(e.pointerId);
    st.onpointermove=v=>{K.q[b]=[Math.min(1,Math.max(0,(X(v)+ox)/w)),Math.min(1,Math.max(0,(Y(v)+oy)/hh))];up()};st.onpointerup=st.onpointercancel=()=>{st.onpointermove=null}};
}
async function applyCrop(){
  const k=K,full=k.q.every((p,i)=>p[0]===[0,1,1,0][i]&&p[1]===[0,0,1,1][i]);
  const cr=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  if(![0,1,2,3].every(i=>cr(k.q[i],k.q[(i+1)%4],k.q[(i+2)%4])>.0005)){toast("Las esquinas están cruzadas. Acomódalas alrededor de la hoja.",3500);return}
  await guard("Aplicando…",async()=>{Object.assign(k.it,{quad:full?null:k.q,look:k.look,rot:k.rot});k.it.pv=await process(k.it,420)});K=null;show("creator");drawCreator();
}
async function makeSheet(){
  const n=h("input",{type:"text",value:C.name||(C.scan?"Escaneo ":"Imágenes ")+new Date().toLocaleDateString("es-CO").replace(/\//g,"-"),"aria-label":"Nombre"});
  const ok=await sheet(h("h3",null,"Crear PDF"),h("label",null,"Nombre"),n,h("label",null,"Tamaño de página"),chips([["letter","Carta"],["a4","A4"],["img","Como la imagen"]],C.size,v=>C.size=v),h("label",null,"Margen"),chips([[0,"Sin margen"],[20,"Pequeño"],[42,"Amplio"]],C.margin,v=>C.margin=v),h("div",{class:"row"},act("Cancelar",null),act("Crear PDF",()=>n.value||"Imágenes","pri")));
  if(ok==null)return;C.name=ok;
  const r=await guard("Creando PDF…",async say=>{
    const {PDFDocument}=await pdfLib(),doc=await PDFDocument.create();let i=0;
    for(const it of C.list){await say(`Página ${++i} de ${C.list.length}…`);
      const c=await process(it,2200),im=await doc.embedJpg(await blobBytes(await toBlob(c,"image/jpeg",.85)));c.width=0;
      let W,H,m=C.margin;if(C.size==="img"){const k=842/Math.max(im.width,im.height);W=im.width*k+2*m;H=im.height*k+2*m}else{[W,H]=C.size==="a4"?[595.28,841.89]:[612,792];if(im.width>im.height)[W,H]=[H,W]}
      const k=Math.min((W-2*m)/im.width,(H-2*m)/im.height),w=im.width*k,hh=im.height*k;doc.addPage([W,H]).drawImage(im,{x:(W-w)/2,y:(H-hh)/2,width:w,height:hh})}
    return deliver(await doc.save(),ok.replace(/\.pdf$/i,"")+".pdf");
  },"No se pudo crear el PDF. Prueba con menos imágenes.");
  if(r){C=null;goHome();delivered(r)}
}
async function leaveCreator(){if(C&&C.list.length&&!(await ask("¿Descartar las imágenes?","Todavía no has creado el PDF.","Descartar","bad")))return;C=null;goHome()}
