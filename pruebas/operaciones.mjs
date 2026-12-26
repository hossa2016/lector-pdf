// Pruebas de pdfops.js sin navegador: node pruebas/operaciones.mjs <carpeta con los PDF>
import fs from "node:fs";import vm from "node:vm";import path from "node:path";import {execFileSync} from "node:child_process";
const dir=process.argv[2],A=path.join(import.meta.dirname,"../app/src/main/assets/");
const g=globalThis;g.self=g;vm.runInThisContext(fs.readFileSync(A+"pdf-lib.min.js","utf8"));
const L=g.PDFLib;process.on("uncaughtException",e=>{console.log("MAL",String(e.message).slice(0,200),String(e.stack).split("\n").filter(x=>/^\s+at/.test(x)).slice(0,8).join("\n"));process.exit(1)});const ops=vm.runInThisContext(fs.readFileSync(A+"pdfops.js","utf8")+";({pdfTools,lockDoc,saveDoc,isSigned})");
const T=ops.pdfTools(L);let bad=0;
const ok=(n,c,x="")=>{console.log((c?"OK  ":"MAL ")+n,c?"":x);if(!c)bad++};
const load=(f,pw)=>L.PDFDocument.load(fs.readFileSync(path.join(dir,f)),{password:pw||"",updateMetadata:false});
const put=async(n,d)=>{const f=path.join(dir,n);fs.writeFileSync(f,await ops.saveDoc(d));return f};
const run=(c,...a)=>{try{return execFileSync(c,a,{encoding:"latin1",maxBuffer:1e9,stdio:["ignore","pipe","pipe"]})}catch(e){return "ERROR "+(e.stdout||"")+(e.stderr||"")}};
const raw=(f,...pw)=>run("qpdf",...pw,"--qdf","--object-streams=disable","--decrypt",f,"-");
const pages=(t)=>[...new Set(t.match(/SECRETO-PAGINA-\d/g)||[])].map(x=>x.at(-1)).sort().join("");
const check=(f,...pw)=>{const r=run("qpdf",...pw,"--check",f);return /No syntax or stream/.test(r)&&!/WARNING/.test(r)?"":r};
const hexed=(t,s)=>t.includes(s)||t.toLowerCase().includes(Buffer.from("\ufeff"+s,"utf16le").swap16().toString("hex"));

for(const f of["completo.pdf","comprimido.pdf"]){
  let d=await load(f),tr=T.keepPages(d,[0]);T.sweep(d,tr.dead);let o=await put("x1.pdf",d),t=raw(o);
  ok(f+": extraer 1 no lleva las demás",pages(t)==="1",pages(t));ok("  ni valores de sus campos",!/VALOR-[2-6]/.test(t)&&/VALOR-1/.test(t));ok("  ni sus títulos del índice",!hexed(t,"Capítulo 4")&&!t.includes("Cap\\355tulo 4"));
  ok("  una sola imagen",(t.match(/\/Subtype \/Image/g)||[]).length===1,(t.match(/\/Subtype \/Image/g)||[]).length);ok("  conserva el enlace web",t.includes("example.com"));ok("  válido",!check(o),check(o));
  d=await load(f);tr=T.keepPages(d,[2,0,1,4,5]);T.blank(d,tr,1,[300,400]);T.sweep(d,tr.dead);o=await put("x2.pdf",d);t=raw(o);
  ok(f+": borrar la 4 y mover",pages(t)==="12356"&&/Pages:\s+6/.test(run("pdfinfo",o)),pages(t));ok("  orden",run("pdftotext",o,"-").match(/PAGINA-\d/g).join()==="PAGINA-3,PAGINA-1,PAGINA-2,PAGINA-5,PAGINA-6");ok("  válido",!check(o),check(o));
  ok("  índice conservado",(t.match(/\/Title/g)||[]).length>=10,(t.match(/\/Title/g)||[]).length);
}
{ // solo reordenar conserva todo
  const d=await load("completo.pdf"),tr=T.keepPages(d,[5,4,3,2,1,0]);T.sweep(d,tr.dead);const o=await put("x3.pdf",d),t=raw(o);
  ok("reordenar: índice, campos y título",(t.match(/VALOR-\d/g)||[]).length>=6&&/Outlines/.test(t)&&/Manual de prueba/.test(run("pdfinfo",o)));ok("  válido",!check(o),check(o));
}
{ // unir
  const a=await load("completo.pdf"),b=await load("otro.pdf");const p1={doc:a,name:"Uno",keep:[0,2]},p2={doc:b,name:"Dós",keep:[0,1,2]};
  const m=await T.merge([p1,p2],[{part:p2,i:0},{part:p1,i:0},{blank:true},{part:p1,i:1},{part:p2,i:1},{part:p2,i:2}],()=>[200,200]);const o=await put("x4.pdf",m),t=raw(o);
  ok("unir: 6 páginas y nada oculto",/Pages:\s+6/.test(run("pdfinfo",o))&&!t.includes("SECRETO-PAGINA-4"),run("pdfinfo",o));ok("  orden",run("pdftotext",o,"-").match(/PAGINA-\d/g).join()==="PAGINA-1,PAGINA-1,PAGINA-3,PAGINA-2,PAGINA-3");
  ok("  enlaces internos vivos",(t.match(/\/Subtype \/Link/g)||[]).length===5,(t.match(/\/Subtype \/Link/g)||[]).length);ok("  campos sin repetir nombre",hexed(t,"campo1 (2)"));ok("  válido",!check(o),check(o));
}
for(const f of["v13.pdf","completo.pdf"]){
  const d=await load(f);ops.lockDoc(L,d,"clave");const o=await put("x5.pdf",d),e=run("qpdf","--password=clave","--show-encryption",o);
  ok(f+": AES-256 y todo permitido",/file encryption method: AESv3/.test(e)&&!/not allowed/.test(e),e);ok("  título legible",/Manual de prueba/.test(run("pdfinfo","-upw","clave",o)));ok("  nada en claro",!/Autora Ficticia|VALOR-1|SECRETO/.test(fs.readFileSync(o,"latin1")));ok("  válido",!check(o,"--password=clave"),check(o,"--password=clave"));
  const q=await load("x5.pdf","clave");const o2=await put("x6.pdf",q),t=raw(o2);ok("  quitar: abre sin clave y conserva índice y campos",/not encrypted/.test(run("qpdf","--show-encryption",o2))&&/Outlines/.test(t)&&/AcroForm/.test(t)&&/VALOR-1/.test(t));ok("  válido",!check(o2),check(o2));
}
{const d=await load("completo.pdf");ops.lockDoc(L,d,"",{...ops.ALLOW,modifying:true,copying:false,printing:false});const o=await put("x7.pdf",d);const e=run("qpdf","--show-encryption",o);ok("restricciones del autor sin contraseña",/extract for any purpose: not allowed/.test(e)&&/modify other: allowed/.test(e),e)}
{const d=await load("completo.pdf"),dead=T.wipe(d,[4]);T.sweep(d,dead);const o=await put("x8.pdf",d),t=raw(o);ok("vaciar la 4",pages(t)==="12356"&&!t.includes("VALOR-4"),pages(t));ok("  válido",!check(o),check(o))}
{const d=await load("completo.pdf");T.anonymize(d);const o=await put("x9.pdf",d);ok("quitar datos del autor",!/Autora Ficticia|Manual de prueba/.test(raw(o)));ok("  válido",!check(o),check(o))}
process.exit(bad?1:0);
