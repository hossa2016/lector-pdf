"use strict";
/* Imágenes a PDF y escáner. Cada imagen: {file, quad:[4 esquinas 0..1]|null, rot, look} */
let C=null,K=null;
/* Las fotos y sus ajustes quedan como borrador hasta crear el PDF. Cada foto se guarda una sola vez (shot:clave);
   girar, recortar u ordenar solo cambia la lista. El borrador se borra al crear, descartar o quitar la última foto, nunca por estar la pantalla vacía */
const shotKey=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
let shotQ=Promise.resolve();
function draftShots(){clearTimeout(draftShots.t);draftShots.t=setTimeout(()=>{shotQ=shotQ.then(saveShots).catch(e=>console.warn(e))},300)}
async function saveShots(){
  const c=C;if(!c||c.loading)return true;if(!c.list.length){if(c.saved)await clearShots();if(c.saved)c.saved.clear();return true}
  c.saved=c.saved||new Set();for(const it of c.list){if(c.saved.has(it.k))continue;if(await idb.set("drafts","shot:"+it.k,it.file)===undefined)return noRoom();if(C!==c)return clearShots();c.saved.add(it.k)}
  if(!(await putDraft("creator",{later:c.later,scan:c.scan,name:c.name,size:c.size,margin:c.margin,list:c.list.map(({k,quad,rot,look})=>({k,quad,rot,look}))})))return false;if(C!==c)return C?undefined:clearShots();
  for(const k of[...c.saved])if(!c.list.some(x=>x.k===k)){c.saved.delete(k);await idb.del("drafts","shot:"+k)}
  return true;
}
async function clearShots(){for(const k of await idb.keys("drafts")||[])if(k==="creator"||k.startsWith("shot:"))await idb.del("drafts",k)}
function dropShotsDraft(){clearTimeout(draftShots.t);shotQ=shotQ.then(clearShots).catch(()=>{});return shotQ}
async function fileCanvas(file,max){
  let bmp;try{bmp=await createImageBitmap(file,{imageOrientation:"from-image"})}catch(e){
    bmp=await new Promise((ok,no)=>{const i=new Image();const u=i.src=URL.createObjectURL(file);i.onload=()=>{URL.revokeObjectURL(u);ok(i)};i.onerror=()=>no(nice("No se pudo leer «"+file.name+"». Prueba con JPG o PNG."))})}
  const w=bmp.width,hh=bmp.height,k=Math.min(1,max/Math.max(w,hh)),c=h("canvas",{width:Math.max(1,Math.round(w*k)),height:Math.max(1,Math.round(hh*k))});
  const g=c.getContext("2d",{willReadFrequently:true});g.imageSmoothingQuality="high";g.drawImage(bmp,0,0,c.width,c.height);bmp.close&&bmp.close();c._big=Math.max(w,hh);return c;
}
/* Proporción alto/ancho real de una hoja fotografiada en perspectiva (Zhang y He, 2007), con el centro de la foto como eje.
   Devuelve 0 si la foto está casi de frente o el cálculo no es fiable */
function sheetRatio(q,w,hh){
  const p=([x,y])=>[x-w/2,y-hh/2,1],X=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],D=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const m1=p(q[0]),m2=p(q[1]),m4=p(q[2]),m3=p(q[3]),k2=D(X(m1,m4),m3)/D(X(m2,m4),m3),k3=D(X(m1,m4),m2)/D(X(m3,m4),m2),n2=m2.map((v,i)=>k2*v-m1[i]),n3=m3.map((v,i)=>k3*v-m1[i]);
  if(Math.abs(n2[2]*n3[2])<1e-3)return 0;const f2=-(n2[0]*n3[0]+n2[1]*n3[1])/(n2[2]*n3[2]),s=Math.max(w,hh);
  if(!(f2>(s*.4)**2&&f2<(s*4)**2))return 0;const L=n=>Math.sqrt((n[0]*n[0]+n[1]*n[1])/f2+n[2]*n[2]);return L(n3)/L(n2);
}
/* Endereza el cuadrilátero q (en píxeles) a un rectángulo. Con mucha perspectiva los lados medidos engañan:
   si la forma se acerca a la de una hoja, se usa la proporción real (ratio) */
function warp(src,q,ratio){
  const D=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),W=Math.max(8,Math.round(Math.max(D(q[0],q[1]),D(q[3],q[2]))));let H=Math.max(8,Math.round(Math.max(D(q[0],q[3]),D(q[1],q[2]))));
  const far=(a,b)=>Math.min(a,b)/Math.max(a,b)<.9;
  if(ratio&&(far(D(q[0],q[1]),D(q[3],q[2]))||far(D(q[0],q[3]),D(q[1],q[2])))){
    // Si el cálculo reconoce una carta o una A4, manda sobre el tamaño de página elegido
    const r=sheetRatio(q,src.width,src.height),std=[1.4142,1.2941].flatMap(v=>[v,1/v]).find(v=>r&&Math.abs(r/v-1)<.035);
    const t=std||(H>=W?ratio:1/ratio);if(std||Math.abs(H/W/t-1)<.3)H=Math.round(W*t)}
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
  for(let i=0;i<N;i++){if(seen[i]||l[i]<=th)continue;const st=[i];seen[i]=1;let n=0,a=[1e9],b=[-1e9],e=[-1e9],f=[1e9],t=[1e9],r=[-1e9],m=[-1e9],o=[1e9];
    while(st.length){const p=st.pop(),x=p%w,y=p/w|0;n++;if(x+y<a[0])a=[x+y,x,y];if(x-y>b[0])b=[x-y,x,y];if(x+y>e[0])e=[x+y,x,y];if(x-y<f[0])f=[x-y,x,y];if(y<t[0])t=[y,x,y];if(x>r[0])r=[x,x,y];if(y>m[0])m=[y,x,y];if(x<o[0])o=[x,x,y];
      for(const[q,ok]of[[p-1,x>0],[p+1,x<w-1],[p-w,y>0],[p+w,y<hh-1]])if(ok&&!seen[q]&&l[q]>th){seen[q]=1;st.push(q)}}
    if(!top||n>top.n)top={n,q:[a,b,e,f].map(z=>[z[1],z[2]]),r:[t,r,m,o].map(z=>[z[1],z[2]])}}
  if(!top)return null;const area=q=>{let A=0;for(let i=0;i<4;i++){const u=q[i],v=q[(i+1)%4];A+=u[0]*v[1]-v[0]*u[1]}return Math.abs(A/2)};
  // Con la hoja muy girada las esquinas son los puntos más altos, bajos y laterales
  let q=top.q,A=area(q);const A2=area(top.r);if(A2>A*1.04){const s=top.r.reduce((b,p,i)=>p[0]+p[1]<top.r[b][0]+top.r[b][1]?i:b,0);q=[0,1,2,3].map(i=>top.r[(s+i)%4]);A=A2}
  if(A<N*.18||A>N*.96||top.n/A<.72||top.n/A>1.15)return null;return q.map(([x,y])=>[Math.min(1,Math.max(0,x/(w-1))),Math.min(1,Math.max(0,y/(hh-1)))]);
}
async function process(it,max){
  // Se carga la foto tan grande como haga falta para que la hoja ya recortada llegue a max
  let k=1;if(it.quad&&max>800){const[a,b,e,f]=it.quad,D=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);k=Math.max(.2,Math.min(1,Math.max(D(a,b),D(f,e),D(a,f),D(b,e))))}
  let c=await fileCanvas(it.file,Math.min(5200,max/k));if(it.quad)c=warp(c,it.quad.map(([x,y])=>[x*c.width,y*c.height]),C&&C.size==="a4"?1.4142:C&&C.size==="letter"?1.2941:0);c=look(c,it.look);
  if(it.rot){const s=it.rot%180!==0,o=h("canvas",{width:s?c.height:c.width,height:s?c.width:c.height}),g=o.getContext("2d");g.translate(o.width/2,o.height/2);g.rotate(it.rot*Math.PI/180);g.drawImage(c,-c.width/2,-c.height/2);c=o}
  return c;
}
async function startCreator(scan){
  await shotQ;const d=await idb.get("drafts","creator");if(C||E||O||R||jobs.length||sheetOpen())return;
  if(d&&d.list&&d.list.length){const v=await askDraft(d.list.length===1?"1 foto sin convertir en PDF":d.list.length+" fotos sin convertir en PDF");if(!v||C)return;if(v==="yes"){resumeCreator(d);return}dropShotsDraft()}
  newCreator(scan);await addImages(scan);
}
function newCreator(scan){C={list:[],scan,name:"",size:"letter",margin:0};show("creator");bars();drawCreator()}
async function resumeCreator(d){
  C={list:[],scan:d.scan,name:d.name,size:d.size,margin:d.margin,loading:true,saved:new Set()};const c=C;let bad=0;show("creator");bars();drawCreator();
  await guard("Recuperando las fotos…",async say=>{let n=0;for(const x of d.list){await say(`Recuperando foto ${++n} de ${d.list.length}…`);try{const it={...x};if(!it.file)it.file=await idb.get("drafts","shot:"+it.k);if(it.k)c.saved.add(it.k);else it.k=shotKey();it.pv=await process(it,420);if(C!==c)return;C.list.push(it)}catch(e){console.error(e);bad++;if(x.k&&C===c){c.saved.add(x.k);C.list.push({...x,broken:true,pv:brokenFace()})}}}});
  if(C!==c)return;C.loading=false;if(bad)toast((bad===1?"Una foto no se pudo leer":bad+" fotos no se pudieron leer")+". Sigue guardada: tócala para reintentar o quitarla.",6000);
  drawCreator();
}
/* Una foto que no se pudo leer conserva su sitio: quizá fue un fallo pasajero */
function brokenFace(){const c=h("canvas",{width:200,height:280}),g=c.getContext("2d");g.fillStyle="#e9e4da";g.fillRect(0,0,200,280);g.fillStyle="#5c4a1e";g.font="bold 90px sans-serif";g.textAlign="center";g.fillText("!",100,170);return c}
async function fixBroken(it){
  const v=await sheet(h("h3",null,"Esta foto no se pudo leer"),h("p",null,"Puede ser un fallo pasajero del teléfono."),h("div",{class:"row"},act("Quitarla","drop","bad"),act("Reintentar","again","pri")));if(!C||!v)return;if(v==="drop"){dropImage(it);return}
  const ok=await guard("Leyendo la foto…",async()=>{const f=it.file||await idb.get("drafts","shot:"+it.k);if(!f)throw nice("La foto ya no está guardada. Quítala y tómala de nuevo.");it.file=f;it.pv=await process(it,420);delete it.broken;return 1},"Sigue sin poderse leer");if(ok&&C)drawCreator();
}
async function addImages(cam){
  const files=await pickFiles("image/*",{camera:cam,multiple:!cam});if(C&&files.length)await takeImages(files,cam);
}
async function takeImages(files,cam){
  let last=null;
  await guard("Preparando imágenes…",async say=>{let n=0,bad=0;
    for(const file of files){if(files.length>1)await say(`Preparando imagen ${++n} de ${files.length}…`);
      const it={k:shotKey(),file,quad:null,rot:0,look:cam?"doc":"photo"};
      try{if(cam)it.quad=findSheet(await fileCanvas(file,700));it.pv=await process(it,420);C.list.push(it);last=it}catch(e){console.error(e);bad++}}
    if(bad)toast(bad===1?"Una imagen no se pudo leer":bad+" imágenes no se pudieron leer",4000)},"",true);
  drawCreator();
  // Escaneo seguido: otra hoja, ajustar esta o terminar
  if(cam&&last&&C){const n=C.list.length,v=await sheet(h("h3",null,n===1?"Hoja 1 lista":"Hoja "+n+" lista"),h("div",{class:"shotpv"},copyOf(last.pv)),h("p",null,last.quad?"Se detectó y recortó la hoja.":"No se detectó el borde de la hoja: puedes ajustarlo."),h("div",{class:"row"},act("Ajustar","fix"),act("Terminar","end"),act("Otra hoja","more","pri")));
    if(!C)return;if(v==="more")await addImages(true);else if(v==="fix")openCrop(last);else if(v==="end")makeSheet()}
}
const copyOf=c=>{const o=h("canvas",{width:c.width,height:c.height});o.getContext("2d").drawImage(c,0,0);return o};
function dropImage(it){const c=C,old=C.list;C.list=old.filter(x=>x!==it);drawCreator();toast("Imagen quitada",7000,["Deshacer",()=>{if(C!==c)return;if(K){K=null;show("creator")}C.list=putBack(C.list,old);drawCreator()}])}
function drawCreator(){
  $("#cmake").disabled=!C.list.length;$("#ctitle").textContent=C.scan?"Escanear":"PDF con imágenes";
  $("#cgrid").replaceChildren(...C.list.map((it,i)=>{const c=h("div",{class:"cell"},h("button",{class:"face","aria-label":(it.broken?"No se pudo leer la imagen ":"Ajustar imagen ")+(i+1),on:{click:()=>it.broken?fixBroken(it):openCrop(it)}},it.pv),h("div",{class:"cap"},h("span",{class:"n"},i+1),h("span",{class:"grip","aria-label":"Arrastrar para ordenar"},icon("grip"))));c._it=it;return c}));
  $("#ctip").textContent=C.list.length?"Toca una imagen para recortarla, girarla, mejorarla o cambiarla de lugar. También puedes ordenar arrastrando los puntos.":"Añade fotos de tu galería o toma una con la cámara. Cada imagen será una página.";
  $("#cacts").replaceChildren(ibtn("images","Galería",()=>addImages(false)),ibtn("cam","Cámara",()=>addImages(true)));draftShots();
}
sortable($("#cgrid"),$("#creator .scroll"),()=>{C.list=[...$("#cgrid").children].map(c=>c._it);drawCreator()});

/* K.q está en la foto sin girar; en pantalla se ve girada. to/of pasan un punto de una a otra */
const to=(r,[x,y])=>r===90?[1-y,x]:r===180?[1-x,1-y]:r===270?[y,1-x]:[x,y];
const of=(r,p)=>to((360-r)%360,p);
async function openCrop(it){
  $("#msg").classList.remove("show");
  await guard("Abriendo imagen…",async()=>{const c=await fileCanvas(it.file,1400);K={it,src:c,q:(it.quad||[[0,0],[1,0],[1,1],[0,1]]).map(p=>[...p]),look:it.look,rot:it.rot};show("crop");viewCrop()});
}
/* Salir del recorte: si se cambió algo, pregunta */
async function leaveCrop(){
  const k=K;if(!k)return;const q=k.it.quad||[[0,0],[1,0],[1,1],[0,1]],same=k.look===k.it.look&&k.rot===k.it.rot&&k.q.every((p,i)=>Math.abs(p[0]-q[i][0])+Math.abs(p[1]-q[i][1])<.002);
  if(!same&&!(await ask("¿Descartar los ajustes?","Cambiaste el recorte, el giro o el filtro de esta imagen.","Descartar","bad")))return;
  if(K===k){K=null;show("creator");drawCreator()}
}
/* Prepara lo que se ve: la foto con el filtro y el giro elegidos */
function viewCrop(){
  const s=K.src,c=h("canvas",{width:s.width,height:s.height});c.getContext("2d",{willReadFrequently:true}).drawImage(s,0,0);look(c,K.look);
  const t=K.rot%180!==0,v=K.c=h("canvas",{width:t?s.height:s.width,height:t?s.width:s.height}),g=v.getContext("2d");g.translate(v.width/2,v.height/2);g.rotate(K.rot*Math.PI/180);g.drawImage(c,-c.width/2,-c.height/2);drawCrop();
}
function drawCrop(){
  // Los botones se llenan primero: su tamaño decide cuánto espacio queda para la imagen
  $("#kacts").replaceChildren(h("div",{class:"kbox"},chips([["photo","Original"],["doc","Documento"],["bw","Blanco y negro"],["gray","Grises"]],K.look,v=>{K.look=v;viewCrop()}),
    h("div",{class:"krow"},ibtn("crop","Detectar hoja",()=>{const q=findSheet(K.src);if(q){K.q=q;up()}else toast("No se detectó una hoja. Mueve las esquinas a mano.",3500)}),ibtn("full","Imagen completa",()=>{K.q=[[0,0],[1,0],[1,1],[0,1]];up()}),
      ibtn("rotate","Girar",()=>{K.rot=(K.rot+90)%360;viewCrop()}),C.list.length>1&&ibtn("list","Mover a…",async()=>{const n=C.list.length,it=K.it,v=await askText("Mover imagen",`¿En qué posición la quieres? (1 a ${n})`,"","Mover","number",x=>+x>=1&&+x<=n?"":`Escribe un número de 1 a ${n}`);if(v&&C){C.list=C.list.filter(x=>x!==it);C.list.splice(v-1,0,it);toast("Ahora es la "+v);draftShots()}}),
      ibtn("trash","Quitar",()=>{const it=K.it;K=null;show("creator");dropImage(it)}))));
  const st=$("#kstage"),W=Math.max(40,st.clientWidth-48),H=Math.max(40,st.clientHeight-48),k=Math.min(W/K.c.width,H/K.c.height),w=K.c.width*k,hh=K.c.height*k,L=(st.clientWidth-w)/2,T=(st.clientHeight-hh)/2;
  const css=`left:${L}px;top:${T}px;width:${w}px;height:${hh}px`;K.c.style.cssText=css;
  const sv=s$("svg",{viewBox:`0 0 ${w} ${hh}`,style:css}),pl=s$("path",{fill:"rgba(4,20,26,.6)","fill-rule":"evenodd"}),ln=s$("path",{fill:"none",stroke:"#ffd84a","stroke-width":2}),cs=K.q.map(()=>s$("circle",{r:12,fill:"#ffd84a",stroke:"#1a1a1a","stroke-width":2}));
  const up=()=>{const v=K.q.map(p=>to(K.rot,p)),d="M"+v.map(p=>p[0]*w+" "+p[1]*hh).join("L")+"Z";pl.setAttribute("d",`M0 0H${w}V${hh}H0Z`+d);ln.setAttribute("d",d);cs.forEach((c,i)=>{c.setAttribute("cx",v[i][0]*w);c.setAttribute("cy",v[i][1]*hh)})};up();
  sv.append(pl,ln,...cs);st.replaceChildren(K.c,sv);
  st.onpointerdown=e=>{const r=sv.getBoundingClientRect(),X=v=>v.clientX-r.left,Y=v=>v.clientY-r.top;let b=0,bd=1e9;const vq=K.q.map(p=>to(K.rot,p));vq.forEach((p,i)=>{const d=Math.hypot(p[0]*w-X(e),p[1]*hh-Y(e));if(d<bd){bd=d;b=i}});if(bd>60)return;
    const ox=vq[b][0]*w-X(e),oy=vq[b][1]*hh-Y(e);st.setPointerCapture(e.pointerId);
    st.onpointermove=v=>{K.q[b]=of(K.rot,[Math.min(1,Math.max(0,(X(v)+ox)/w)),Math.min(1,Math.max(0,(Y(v)+oy)/hh))]);up()};st.onpointerup=st.onpointercancel=()=>{st.onpointermove=null}};
}
async function applyCrop(){
  const k=K,full=k.q.every((p,i)=>p[0]===[0,1,1,0][i]&&p[1]===[0,0,1,1][i]);
  const cr=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  if(![0,1,2,3].every(i=>cr(k.q[i],k.q[(i+1)%4],k.q[(i+2)%4])>.0005)){toast("Las esquinas están cruzadas. Acomódalas alrededor de la hoja.",3500);return}
  await guard("Aplicando…",async()=>{Object.assign(k.it,{quad:full?null:k.q,look:k.look,rot:k.rot});k.it.pv=await process(k.it,420)});K=null;show("creator");drawCreator();
}
async function makeSheet(){
  if(C.list.some(x=>x.broken)){toast("Hay una foto que no se pudo leer. Tócala para reintentar o quitarla.",4500);return}let ocr=!!AN&&store.get("scanocr",1)&&C.scan;
  const n=h("input",{type:"text",value:C.name||(C.scan?"Escaneo ":"Imágenes ")+new Date().toLocaleDateString("es-CO").replace(/\//g,"-"),"aria-label":"Nombre"});
  const ok=await sheet(h("h3",null,"Crear PDF"),h("label",null,"Nombre"),n,h("label",null,"Tamaño de página"),chips([["letter","Carta"],["a4","A4"],["img","Como la imagen"]],C.size,v=>C.size=v),h("label",null,"Margen"),chips([[0,"Sin margen"],[20,"Pequeño"],[42,"Amplio"]],C.margin,v=>C.margin=v),AN&&check("Reconocer el texto, para buscarlo y copiarlo",ocr,v=>{ocr=v;if(C.scan)store.set("scanocr",v?1:0)}),h("div",{class:"row"},act("Cancelar",null),act("Crear PDF",()=>n.value||"Imágenes","pri")));
  if(ok==null)return;C.name=ok;
  const r=await guard("Creando PDF…",async say=>{
    const {PDFDocument}=await pdfLib(),doc=await PDFDocument.create(),items=[],v={};doc.setProducer("Lector PDF");doc.setCreator("Lector PDF");let i=0,miss=0;
    for(const it of C.list){await say(`Página ${++i} de ${C.list.length}…`);
      const c=await process(it,2200),im=await doc.embedJpg(await blobBytes(await toBlob(c,"image/jpeg",.85)));
      let W,H,m=C.margin;if(C.size==="img"){const k=842/Math.max(im.width,im.height);W=im.width*k+2*m;H=im.height*k+2*m}else{[W,H]=C.size==="a4"?[595.28,841.89]:[612,792];if(im.width>im.height)[W,H]=[H,W]}
      const k=Math.min((W-2*m)/im.width,(H-2*m)/im.height),w=im.width*k,hh=im.height*k;doc.addPage([W,H]).drawImage(im,{x:(W-w)/2,y:(H-hh)/2,width:w,height:hh});
      if(ocr){await say(`Reconociendo el texto, página ${i} de ${C.list.length}…`);try{v[i]={t:[1,0,0,-1,0,H],w:W,h:H};items.push(...ghosts(await ocrCanvas(c,say),i,w/im.width,(W-w)/2,(H-hh)/2))}catch(e){if(e.stop)throw e;miss++}}c.width=0}
    if(items.length)await bake(doc,items,v);
    return deliver(await doc.save(),ok.replace(/\.pdf$/i,"")+".pdf",!ocr?"":miss?"No se pudo reconocer el texto de "+(miss===1?"una página.":miss+" páginas."):items.length?"Ya puedes buscar y copiar su texto.":"No se encontró texto en las fotos.");
  },"No se pudo crear el PDF. Prueba con menos imágenes.",true);
  if(r){dropWork();if(AN)AN.dropShots();goHome();delivered(r)}
}
async function leaveCreator(){const v=await canLeave();if(!v)return;dropWork(v);if(AN)AN.dropShots();goHome()}
