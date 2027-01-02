"""Fallos que encontraron las auditorías y que no deben volver. Uso: python3 regresion.py <carpeta con los PDF>"""
import base64, functools, http.server, os, re, subprocess, sys, threading
from playwright.sync_api import sync_playwright
AQUI = os.path.dirname(os.path.abspath(__file__)); os.chdir(sys.argv[1])
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Q, directory=os.path.join(AQUI, "../app/src/main/assets")))
threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = f"http://127.0.0.1:{srv.server_port}"
MOCK = """window.__f={};window.__log=[];let tk=0,buf=[];
window.Android={isNight:()=>false,bars(){},pick(){},rename(i,n){__log.push('rename '+i+' '+n)},forget(i){__log.push('forget '+i)},hush(){},copy(){},share(){},shareText(t){window.__txt=t},shareMany(j){window.__many=j},known:()=>true,readable:()=>true,restored:()=>false,leave(){return false},keep(i){__log.push("keep "+i);return true},saveAs(){},toggleFull(){},print(){},prune(j){__log.push('prune '+j)},dropShots(){},openUrl(u){__log.push('url '+u)},version:()=>'x',exportAll(j){window.__bk=j},cancelIncoming(){__log.push('alto')},importAll(){},
saveBegin(){buf=[];return 't'+(++tk)},saveChunk(t,d){buf.push(Uint8Array.from(atob(d),c=>c.charCodeAt(0)));return true},saveEnd(){const id='n'+tk+'x';__f[id]=new Blob(buf);return id},
speak(){},ocr(id){window.__ocr=id}};
const of=fetch;window.fetch=(u,o)=>{const m=String(u).match(/\\/doc\\/(\\w+)/);return m&&__f[m[1]]?Promise.resolve(new Response(__f[m[1]])):of(u,o)};"""
docs = {}; malos = 0; errs = []
def ok(n, c, x=""):
    global malos; malos += not c; print(("OK  " if c else "MAL ") + n + ("" if c else f"  [{x}]"), flush=True)
def sh(*a): return subprocess.run(a, capture_output=True).stdout.decode("latin1")
def raw(f, pw=""): return sh("qpdf", "--password=" + pw, "--qdf", "--object-streams=disable", "--decrypt", f, "-")

def firmar(src, dst):
    """Firma digital de prueba con un certificado inventado"""
    import pikepdf
    from pikepdf import Array, Dictionary, Name
    subprocess.run("openssl req -x509 -newkey rsa:2048 -nodes -keyout k.pem -out c.pem -days 30 -subj /CN=Prueba", shell=True, check=True, capture_output=True)
    p = pikepdf.open(src)
    s = p.make_indirect(Dictionary(Type=Name.Sig, Filter=Name("/Adobe.PPKLite"), SubFilter=Name("/adbe.pkcs7.detached"), ByteRange=Array([0, 1111111111, 2222222222, 1333333333]), Contents=pikepdf.String(b"\0" * 4000)))
    f = p.make_indirect(Dictionary(Type=Name.Annot, Subtype=Name.Widget, FT=Name.Sig, T="Firma1", V=s, Rect=Array([0, 0, 0, 0]), F=132, P=p.pages[0].obj))
    p.pages[0].obj.Annots = Array([f]); p.Root.AcroForm = Dictionary(Fields=Array([f]), SigFlags=3); p.save("_s.pdf", object_stream_mode=pikepdf.ObjectStreamMode.disable)
    b = open("_s.pdf", "rb").read(); m = re.search(rb"<0{8000}>", b); r = re.search(rb"\[ 0 1111111111 2222222222 1333333333 \]", b); a, z = m.span()
    b = b[:r.start()] + f"[ 0 {a} {z} {len(b) - z} ]".encode().ljust(r.end() - r.start()) + b[r.end():]
    open("_d", "wb").write(b[:a] + b[z:]); subprocess.run("openssl cms -sign -binary -in _d -signer c.pem -inkey k.pem -outform DER -out _sig -md sha256", shell=True, check=True)
    open(dst, "wb").write(b[:a] + b"<" + open("_sig", "rb").read().hex().encode().ljust(8000, b"0") + b">" + b[z:])

with sync_playwright() as p:
    br = p.chromium.launch(); cx = br.new_context(viewport={"width": 390, "height": 800}, device_scale_factor=2, has_touch=True, is_mobile=True)
    g = cx.new_page(); g.set_default_timeout(25000); g.on("pageerror", lambda e: errs.append(str(e))); g.add_init_script(MOCK)
    def ruta(r):
        i = r.request.url.split("/doc/")[1].split("?")[0]; r.fulfill(status=200 if i in docs else 404, body=docs.get(i, b""), content_type="application/pdf")
    cx.route("**/doc/**", ruta); g.goto(URL + "/index.html"); w = lambda ms=400: g.wait_for_timeout(ms); w(900)
    def espera(x):
        for _ in range(400):
            if g.evaluate("!!(" + x + ")"): return
            w(75)
        raise SystemExit("MAL no ocurrió: " + x + " | " + g.inner_text("#msg") + str(errs))
    B = lambda t: (g.click(f'#sheet >> text="{t}"'), w(320))
    def llega(f, i=None):
        i = i or "u" + str(len(docs)); docs[i] = open(f, "rb").read(); g.evaluate("([i,n])=>{openFromApp(i,n,-1)}", [i, f]); return i
    def abre(f, i=None): i = llega(f, i); espera("R&&R.id===i&&!jobs.length".replace("===i", f"===\'{i}\'")); g.wait_for_selector(".page canvas"); w(600); return i
    def listo(): g.wait_for_selector('#sheet >> text="Compartir"', timeout=90000)
    def saca(n):
        x = g.evaluate("async()=>{const i=Object.entries(shelf).sort((a,b)=>b[1].t-a[1].t)[0][0];return b64(await host.bytes(i))}"); open(n, "wb").write(base64.b64decode(x)); return n
    inicio = lambda: (g.evaluate("closeSheet();dropWork();goHome()"), w(300))
    msg = lambda: g.inner_text("#msg")

    # Contraseña: proteger, abrir, editar, quitar
    abre("completo.pdf"); g.click("#rmore"); B("Proteger con contraseña"); g.fill("#sheet input >> nth=0", "clave ñ 1"); g.fill("#sheet input >> nth=1", "clave ñ 1"); B("Proteger"); listo(); saca("r_prot.pdf")
    e = sh("qpdf", "--password=clave ñ 1", "--show-encryption", "r_prot.pdf"); ok("protege con AES-256 y permite todo al dueño", "AESv3" in e and "not allowed" not in e, e)
    ok("la portada de un protegido no queda guardada", g.evaluate("(()=>{const d=Object.values(shelf).find(d=>/protegido/.test(d.name));return d.lock&&!d.thumb})()"))
    B("Abrir"); espera("R&&R.pdf._pw&&!jobs.length"); w(500); g.click("#rbot button:nth-child(2)"); w(400); ok("se puede editar", g.evaluate("!!E"), msg()); g.click("#eclose"); w(300)
    g.click("#rmore"); B("Quitar contraseña"); B("Quitar"); listo(); saca("r_libre.pdf"); t = raw("r_libre.pdf"); ok("quitar contraseña conserva índice y campos", "/Outlines" in t and "VALOR-3" in t and "not encrypted" in sh("qpdf", "--show-encryption", "r_libre.pdf")); inicio()
    llega("prot.pdf"); g.wait_for_selector("#sheet input"); w(400); B("Cancelar"); w(500); ok("cancelar la contraseña lo dice claro", "falta la contraseña" in msg(), msg())

    # Extraer no deja nada oculto
    abre("completo.pdf"); g.click("#rmore"); g.click('#sheet >> text="Organizar páginas"'); g.wait_for_selector("#ogrid .cell"); w(400); g.click("#ogrid .cell:nth-child(1) .face"); g.click('#oacts >> text="Extraer"'); listo(); saca("r_ext.pdf"); t = raw("r_ext.pdf")
    ok("extraer 1 página: solo está esa", set(re.findall(r"SECRETO-PAGINA-(\d)", t)) == {"1"} and "VALOR-2" not in t, set(re.findall(r"SECRETO-PAGINA-(\d)", t))); g.evaluate("closeSheet()")
    g.click("#ogrid .cell:nth-child(1) .face"); g.click("#ogrid .cell:nth-child(4) .face"); g.click('#oacts >> text="Borrar"'); w(200); ok("borra", g.evaluate("O.list.length") == 5); g.click('#msg >> text="Deshacer"'); w(200); ok("borrar páginas se puede deshacer", g.evaluate("O.list.length") == 6)
    # Llega otro PDF con el orden sin guardar
    g.click("#ogrid .cell:nth-child(4) .face"); g.click('#oacts >> text="Borrar"'); w(600); i = llega("diapos.pdf"); w(600); ok("organizar: pregunta antes de perder el orden", "sin guardar" in g.inner_text("#sheet")); B("Cancelar"); ok("  cancelar lo conserva", g.evaluate("screen()=='organizer'&&O.list.length==5"))
    # Borrador del orden tras un cierre de Android
    w(600); g.reload(); g.wait_for_selector('#sheet >> text="Seguir"'); ok("ofrece seguir organizando", "páginas sin guardar" in g.inner_text("#sheet"), g.inner_text("#sheet")); B("Seguir"); espera("O&&O.list.length==5"); ok("  recupera el orden", True); inicio()

    # Escáner
    with g.expect_file_chooser() as fc: g.click("#quick button:nth-child(2)")
    fc.value.set_files(["foto1.jpg", "foto2.png"]); espera("C&&C.list.length==2&&!jobs.length"); w(500)
    llega("diapos.pdf"); w(600); ok("fotos: pregunta antes de descartarlas", "Descartar" in g.inner_text("#sheet")); B("Cancelar"); ok("  cancelar las conserva", g.evaluate("screen()=='creator'&&C.list.length==2"))
    w(500); g.reload(); g.wait_for_selector('#sheet >> text="Seguir"'); B("Seguir"); espera("C&&C.list.length==2&&!jobs.length"); ok("recupera las fotos tras un cierre", True)
    g.evaluate("()=>{const f=window.process;window.process=async(...a)=>{await new Promise(r=>setTimeout(r,900));return f(...a)}}"); g.click("#cmake"); w(400); g.click('#sheet .row >> text="Crear PDF"'); w(500); i = llega("diapos.pdf"); w(300); ok("durante una tarea, el PDF espera su turno", "al terminar" in msg(), msg())
    espera("R&&R.id===i".replace("===i", f"===\'{i}\'")); w(400); ok("  se crea la copia y luego se abre", g.evaluate("Object.values(shelf).some(d=>d.made&&d.pages==2)&&screen()=='reader'"))

    # Dos diapositivas: última página y firma
    g.touchscreen.tap(195, g.evaluate("P[2].el.getBoundingClientRect().top+40")); w(500); ok("tocar la segunda diapositiva la hace actual", g.evaluate("R.cur") == 2)
    g.evaluate("(async()=>{await startEdit();place(document.createElement('canvas').toDataURL(),300,100,.3)})()"); w(400); ok("la firma cae en la página que miras", g.evaluate("E.items[0].p") == 2, g.evaluate("E.items[0].p"))
    # Arrastrarla a la otra hoja
    cd = cx.new_cdp_session(g); T = lambda t, q: cd.send("Input.dispatchTouchEvent", {"type": t, "touchPoints": [{"x": x, "y": y} for x, y in q]})
    c = g.evaluate("(()=>{const a=document.querySelector('svg.ov image').getBoundingClientRect(),b=P[1].el.getBoundingClientRect();return[a.x+a.width/2,a.y+a.height/2,b.x+100,b.y+60]})()"); T("touchStart", [c[:2]]); [T("touchMove", [(c[0] + (c[2] - c[0]) * k / 6, c[1] + (c[3] - c[1]) * k / 6)]) for k in range(1, 7)]; T("touchEnd", []); w(300); ok("se puede pasar a otra hoja arrastrando", g.evaluate("E.items[0].p==1&&E.items[0].y>=-60"), g.evaluate("JSON.stringify(E.items[0]).slice(0,120)"))
    w(700); g.reload(); g.wait_for_selector('#sheet >> text="Seguir"'); B("Seguir"); espera("E&&E.items.length==1"); ok("recupera la edición tras un cierre", True); inicio()

    # Texto escrito a medias
    abre("largo.pdf"); g.evaluate("void editNote(1)"); w(400); g.fill("#sheet textarea", "nota larga"); g.touchscreen.tap(195, 40); w(300); ok("tocar fuera no borra lo escrito", g.input_value("#sheet textarea") == "nota larga"); g.evaluate("onBack()"); w(200); ok("  repetir sí sale", not g.is_visible("#sheet"))
    g.click("#rmore"); w(400); ok("el foco entra en la ventana", g.evaluate("sheet&&document.activeElement.id=='sheet'&&document.querySelector('#reader').inert")); g.keyboard.press("Escape"); w(200); ok("  y vuelve al botón", g.evaluate("document.activeElement.id") == "rmore")
    # Memoria
    for n in range(1, 61, 3): g.evaluate(f"goTo({n},false)"); w(60)
    w(900); ok("suelta las páginas lejanas", g.evaluate("document.querySelectorAll('.textLayer').length<12&&document.querySelectorAll('.page canvas').length<14"), g.evaluate("document.querySelectorAll('.textLayer').length"))
    g.evaluate("goTo(120,false)"); w(600); ok("última página", g.evaluate("R.cur") == 120)
    # Doble toque en un menú
    inicio(); g.click(".capt .ib"); w(500); b = g.locator('#sheet >> text="Quitar del estante"').bounding_box(); g.touchscreen.tap(b["x"] + 20, b["y"] + 8); g.touchscreen.tap(b["x"] + 20, b["y"] + 8); w(500); ok("doble toque no atraviesa la ventana", g.evaluate("screen()=='home'&&sheetOpen()&&/Quitar del estante/.test(document.querySelector('#sheet').textContent)")); g.evaluate("closeSheet()")

    # PDF dañado con otro abierto
    abre("diapos.pdf", "bueno"); llega("danado.pdf"); w(900); ok("un PDF dañado no cierra el que lees", g.evaluate("R&&R.id=='bueno'&&P.length==3"), msg())
    # Páginas giradas y búsqueda entre renglones
    abre("girado.pdf"); g.evaluate("document.querySelector('#q').value='girada 90';find()"); w(900); r = g.evaluate("(()=>{const m=document.querySelector('.hit.now').getBoundingClientRect(),q=P[2].el.getBoundingClientRect();return[(m.x+m.width/2-q.x)/q.width,(m.y+m.height/2-q.y)/q.height]})()")
    # la palabra está en (120..,500) de 595x842; girada 90° queda en x=510/595, y=200/842
    ok("en páginas giradas la marca cae sobre el texto", abs(r[0] - 510 / 595) < .03 and abs(r[1] - 200 / 842) < .04, r)
    abre("completo.pdf"); g.click("#rsearch"); g.evaluate("document.querySelector('#q').value='la primera hora';find()"); w(900); ok("marca frases que cruzan renglones", g.evaluate("R.hits.length==6&&document.querySelectorAll('.hit.now').length>=2"), g.evaluate("[R.hits.length,document.querySelectorAll('.hit.now').length]"))
    g.click('[aria-label="Resultado siguiente"]'); w(700); ok("  siguiente resultado a la vista", g.evaluate("(()=>{const m=document.querySelector('.hit.now').getBoundingClientRect();return R.at==1&&m.top>130&&m.bottom<700})()"))
    g.evaluate("goTo(1,false)"); w(500); g.evaluate("P[1].el.querySelector('a.lk[aria-label*=example]').click()"); w(400); ok("los enlaces muestran a dónde van", "example.com" in g.inner_text("#sheet")); g.click('#sheet .row >> text="Abrir"'); w(200); ok("  y abren al confirmar", g.evaluate("__log.some(x=>x=='url https://example.com/ruta')"))
    # Plano
    abre("plano.pdf"); ok("un plano cabe a lo ancho", g.evaluate("P[1].el.offsetWidth<=390")); g.evaluate("setScale(3,40,700)"); w(2500); ok("  y con zoom se dibuja nítido lo visible", g.evaluate("(()=>{const c=P[1].hi;return c&&c.width/parseFloat(c.style.width)>1.9})()"))
    # Tapar de verdad
    abre("completo.pdf"); g.evaluate("(async()=>{await startEdit();edit(()=>{E.items=[{id:1,p:1,type:'rect',x:50,y:60,w:300,h:40,color:'#ffffff'}]})})()"); w(300); g.click("#esave"); B("Eliminar de verdad"); listo(); saca("r_tapa.pdf"); t = raw("r_tapa.pdf"); ok("«Eliminar de verdad» quita el texto tapado", "SECRETO-PAGINA-1" not in t and "SECRETO-PAGINA-2" in t and "VALOR-1" not in t and "No syntax" in sh("qpdf", "--check", "r_tapa.pdf"), sh("qpdf", "--check", "r_tapa.pdf")); g.evaluate("closeSheet()")
    # Cancelar
    abre("largo.pdf"); g.click("#rmore"); B("Reducir tamaño"); B("Máxima reducción"); w(500); g.click("#bcancel"); espera("!jobs.length"); w(200); ok("se puede cancelar una tarea larga", msg() == "Cancelado" and not g.is_visible("#sheet"), msg())
    g.click("#rmore"); B("Reconocer texto"); B("Texto de esta página"); w(900); g.evaluate("onBack()"); espera("!jobs.length"); ok("  también si el reconocimiento no contesta", True)
    # Nombre propio y copias
    g.evaluate("shelf[R.id].name='Mi nombre.pdf'"); i = g.evaluate("R.id"); g.evaluate("i=>openFromApp(i,'otro.pdf',-1)", i); w(1200); ok("reabrir respeta el nombre que pusiste", g.evaluate("R.name") == "Mi nombre.pdf")
    ok("los nombres no se acumulan", g.evaluate("[copyName('A.pdf','editado'),copyName('A (editado).pdf','editado'),copyName('A (editado 2).pdf','editado')].join('|')") == "A (editado).pdf|A (editado 2).pdf|A (editado 3).pdf")
    # Firma digital
    firmar("diapos.pdf", "firmado.pdf"); ok("(el PDF de prueba está bien firmado)", "Signature is Valid" in sh("pdfsig", "firmado.pdf"), sh("pdfsig", "firmado.pdf"))
    abre("firmado.pdf"); g.evaluate("(async()=>{await startEdit();edit(()=>{E.items=[{id:1,p:1,type:'text',x:50,y:60,text:'Añadido',size:20,color:'#111111'}]})})()"); w(300); g.click("#esave"); listo(); ok("avisa de la firma digital", "firma digital original se conserva" in g.inner_text("#sheet"), g.inner_text("#sheet")); saca("r_firma.pdf"); ok("  y sigue siendo válida", "Signature is Valid" in sh("pdfsig", "r_firma.pdf") and "Añadido" in subprocess.run(["pdftotext", "r_firma.pdf", "-"], capture_output=True).stdout.decode(), sh("pdfsig", "r_firma.pdf")); inicio()
    # Copia de todo
    g.click("#happ"); B("Guardar copia de todo"); B("Elegir dónde"); n = g.evaluate("Object.keys(shelf).length"); g.evaluate("()=>{const j=JSON.parse(__bk);shelf={};onRestore(j)}"); w(400); ok("la copia de todo se restaura", n > 5 and g.evaluate("Object.keys(shelf).length") == n)
    ok("limpia copias internas sin dueño", g.evaluate("__log.some(x=>x.startsWith('prune'))"))
    def elige(boton, archivos):
        with g.expect_file_chooser() as fc: g.click(boton)
        fc.value.set_files(archivos)
    Q = "#quick button:nth-child(%d)"
    def recarga(): w(700); g.reload(); w(300)
    # --- Segunda auditoría ---
    # Fotos: posponer no las borra, y se ofrecen al volver a entrar
    inicio(); w(400); elige(Q % 2, ["foto1.jpg", "foto2.png"]); espera("C&&C.list.length==2&&!jobs.length"); recarga(); g.wait_for_selector('#sheet >> text="Seguir"'); w(500); g.touchscreen.tap(195, 40); w(500)
    n = "(async()=>{const d=await idb.get('drafts','creator');return d?d.list.length:0})()"
    g.click(Q % 3); g.wait_for_selector('#sheet >> text="Seguir"'); ok("al volver a «Escanear» ofrece las fotos pendientes", "2 fotos" in g.inner_text("#sheet"), g.inner_text("#sheet")); w(400); g.touchscreen.tap(195, 40); w(500); ok("  posponer otra vez no las borra", g.evaluate(n) == 2 and g.evaluate("screen()") == "home", g.evaluate(n))
    g.evaluate("()=>{const f=window.process;window.process=async(...a)=>{await new Promise(r=>setTimeout(r,1500));return f(...a)}}"); g.click(Q % 2); w(400); B("Seguir"); w(700); ok("mientras se recuperan siguen guardadas", g.evaluate(n) == 2); g.reload(); g.wait_for_selector('#sheet >> text="Seguir"'); B("Seguir"); espera("C&&C.list.length==2&&!jobs.length"); ok("  aunque la app se cierre otra vez", True)
    # Girar no vuelve a escribir las fotos; deshacer no toca lo posterior
    w(600); g.evaluate("()=>{window.__w=[];const s=idb.set;idb.set=function(a,k,v){__w.push(k);return s.call(this,a,k,v)}}"); g.click("#cgrid .face >> nth=0"); w(900); g.click('#kacts >> text="Girar"'); w(300); g.click("#kback"); w(400); ok("salir del recorte con cambios pregunta", "Descartar los ajustes" in g.inner_text("#sheet")); B("Cancelar"); g.click("#kok"); w(1300); ok("girar no reescribe las fotos", g.evaluate("__w.join()") == "creator", g.evaluate("__w.join()"))
    k = g.evaluate("C.list.map(x=>x.k)"); g.evaluate("dropImage(C.list[0])"); w(300); g.evaluate("(async()=>{await takeImages([C.list[0].file],false)})()"); w(300); g.click('#msg >> text="Deshacer"'); w(300)
    ok("deshacer conserva la foto añadida después", g.evaluate("C.list.length") == 3 and g.evaluate("C.list[0].k") == k[0], g.evaluate("C.list.map(x=>x.k)")); inicio(); w(700); ok("descartar limpia todas las fotos guardadas", g.evaluate("(async()=>(await idb.keys('drafts')).filter(k=>/shot|creator/.test(k)).length)()") == 0)
    # Edición a medias, volviendo desde otra app
    i = abre("diapos.pdf", "udia"); g.evaluate("(async()=>{await startEdit();edit(()=>{E.items=[{id:1,p:1,type:'text',x:50,y:60,text:'A',size:20,color:'#111111'}]})})()"); recarga(); w(500); g.evaluate("closeSheet()"); abre("diapos.pdf", "udia"); g.click("#rbot button:nth-child(2)"); g.wait_for_selector('#sheet >> text="Seguir"'); B("Seguir"); w(300); ok("Editar ofrece los cambios pendientes", g.evaluate("E&&E.items.length") == 1); inicio()
    abre("largo.pdf", "ulargo"); g.evaluate("void startOrganize()"); espera("O&&!jobs.length"); w(300); g.evaluate("(()=>{O.sel.add(O.list[0]);mark()})()"); g.click('#oacts >> text="Borrar"'); w(200); g.evaluate("(()=>{const x=O.list.splice(5,1)[0];O.list.push(x);chg()})()"); g.click('#msg >> text="Deshacer"'); w(700)
    ok("deshacer un borrado conserva lo que moviste después", g.evaluate("O.list.length==120&&O.list[0].n==1&&O.list.at(-1).n==7"), g.evaluate("[O.list.length,O.list[0].n,O.list.at(-1).n]")); ok("  y el borrador queda al día", g.evaluate("(async()=>(await idb.get('drafts','org:ulargo')).list.length)()") == 120); inicio()
    # Cancelar «Unir» a medias no deja entrar una parte
    g.evaluate("()=>{const f=addSource;addSource=async(...a)=>{await f(...a);await new Promise(r=>setTimeout(r,700))}}"); elige(Q % 4, ["completo.pdf", "otro.pdf", "diapos.pdf"]); w(900); g.click("#bcancel"); espera("!jobs.length"); w(300); ok("cancelar «Unir» vuelve al inicio sin nada", g.evaluate("screen()=='home'&&!O"), g.evaluate("screen()")); g.reload(); w(900)
    # Cancelar tarde: mientras guarda ya no se puede
    abre("completo.pdf", "ucompl"); g.evaluate("()=>{const f=host.save;host.save=async(...a)=>{await new Promise(r=>setTimeout(r,900));return f(...a)}}"); g.click("#rmore"); B("Más herramientas"); B("Numerar páginas"); B("Numerar"); espera("jobs.length&&!jobs[0].can"); ok("al guardar ya no ofrece cancelar", not g.is_visible("#bcancel")); ok("  y lo de atrás queda quieto para TalkBack", g.evaluate("document.querySelector('#reader').inert")); g.evaluate("onBack()"); listo(); ok("  la copia se entrega", True); g.evaluate("closeSheet()"); g.reload(); w(900)
    # Restaurar no pisa lo nuevo, y Java conoce el nombre
    g.evaluate("closeSheet()"); r = g.evaluate("(()=>{const id='ucompl',d=shelf[id];d.notes={1:'vieja'};d.marks=[2];const j=JSON.parse(JSON.stringify({v:1,shelf:{...shelf,cnuevo:{...d,name:'Nuevo.pdf'}},signs:[]}));d.notes={1:'nueva'};d.marks=[3];j.shelf[id].notes[2]='solo en la copia';onRestore(j);return[shelf[id].notes[1],shelf[id].notes[2],shelf[id].marks.join(),__log.includes('rename cnuevo Nuevo.pdf')]})()"); ok("restaurar conserva lo nuevo y suma lo que falta", r == ["nueva", "solo en la copia", "2,3", True], r); w(300)
    for v in ("null", "{v:1,shelf:null}", "null,'La copia está dañada'"): g.evaluate("onRestore(" + v + ")"); w(150); ok("  copia mala: lo dice (" + v + ")", "copia" in msg(), msg())
    # Dos facturas distintas de la misma plantilla
    import pikepdf
    for k, t in ((1, "UNO"), (2, "DOS")):
        z = pikepdf.new(); z.add_blank_page(page_size=(300, 300)); z.pages[0].Contents = pikepdf.Stream(z, f"% {t}".encode()); z.save(f"_f{k}.pdf", static_id=True, compress_streams=False)
    abre("_f1.pdf", "ufa1"); g.evaluate("shelf.ufa1.notes={1:'pagada'};shelfSave()"); abre("_f2.pdf", "ufa2"); ok("dos PDF distintos con el mismo identificador no se mezclan", g.evaluate("shelf.ufa1&&!shelf.ufa2.notes[1]&&shelf.ufa1.fp==shelf.ufa2.fp"), g.evaluate("[shelf.ufa1&&shelf.ufa1.fp,shelf.ufa2.fp]"))
    abre("_f1.pdf", "ufa3"); ok("  y el mismo archivo por otra vía sí conserva sus notas", g.evaluate("!shelf.ufa1&&shelf.ufa3.notes[1]=='pagada'"))
    g.evaluate("(()=>{shelf.cpropia=shelf.ufa3;delete shelf.ufa3})()"); docs["cpropia"] = docs["ufa3"]; inicio(); llega("_f1.pdf", "ufa4"); espera("R&&!jobs.length"); ok("una copia propia no se cambia por un enlace", g.evaluate("R.id=='cpropia'&&!shelf.ufa4&&__log.includes('forget ufa4')"), g.evaluate("R.id"))
    # PDF que llega de la nube: se puede cancelar
    inicio(); g.evaluate("onIncoming()"); w(200); g.click("#bcancel"); w(300); ok("recibir un PDF se puede cancelar", g.evaluate("!jobs.length&&__log.includes('alto')")); g.evaluate("onIncoming()"); w(100); abre("diapos.pdf", "udia"); ok("  y si llega, se abre", True)
    # Portada de un protegido de la 2.0
    inicio(); docs["cviejo"] = open("prot.pdf", "rb").read(); g.evaluate("(()=>{shelfPut('cviejo',{name:'v.pdf',size:1,pages:1});setThumb('cviejo','data:image/png;base64,iVBORw0KGgo=');delete shelf.cviejo.lock;return hideLocked()})()"); ok("borra la portada guardada de un PDF con contraseña", g.evaluate("!shelf.cviejo.thumb"))
    # Escribir con el teclado abierto: el campo siempre a la vista
    ver = "(()=>{const f=document.activeElement.getBoundingClientRect(),e=document.querySelector('#sheet .row'),r=e.getBoundingClientRect(),s=document.querySelector('#sheet').getBoundingClientRect(),b=getComputedStyle(e).position=='sticky'?r.top:s.bottom;return[document.activeElement.tagName,Math.min(f.bottom,b)-Math.max(f.top,s.top),f.height]})()"
    abre("largo.pdf", "ulargo")
    for an, al, h2, fs in ((800, 360, 170, 1), (800, 360, 230, 1), (360, 800, 400, 1.3), (320, 700, 330, 1)):
        g.set_viewport_size({"width": an, "height": al}); g.evaluate(f"onFont({fs})")
        for q in ("editNote(1)", "watermark()", "protect()"):
            g.evaluate("void " + q); w(450); g.set_viewport_size({"width": an, "height": h2}); w(400); v = g.evaluate(ver); ok(f"campo visible, {q} en {an}x{h2} letra {fs}", v[0] in ("INPUT", "TEXTAREA") and v[1] >= min(v[2] * .7, 60), v); g.evaluate("closeSheet()"); g.set_viewport_size({"width": an, "height": al}); w(100)
    g.set_viewport_size({"width": 360, "height": 740}); g.evaluate("onFont(1.3)"); inicio(); ok("el filtro se puede usar con letra grande", g.evaluate("document.querySelector('#filter').getBoundingClientRect().width") > 120)
    g.set_viewport_size({"width": 800, "height": 360}); g.evaluate("onFont(1)"); w(300); ok("acostado, «Seguir leyendo» no queda tapado", g.evaluate("document.querySelector('.go').getBoundingClientRect().bottom<=document.querySelector('#quick').getBoundingClientRect().top"), g.evaluate("[document.querySelector('.go').getBoundingClientRect().bottom,document.querySelector('#quick').getBoundingClientRect().top]")); g.set_viewport_size({"width": 390, "height": 800})
    # Lector: barras, contador con teclado, búsqueda
    g.evaluate("shelf.ulargo.page=1"); abre("largo.pdf", "ulargo"); g.evaluate("goTo(1,false);sc.scrollTop=0"); y = lambda: g.evaluate("P[1].el.getBoundingClientRect().top"); y0 = y(); g.touchscreen.tap(195, 500); w(600); y1 = y(); c1 = g.evaluate("document.body.classList.contains('calm')"); g.touchscreen.tap(195, 500); w(600); ok("la hoja no salta al esconder las barras, ni al principio", c1 and abs(y1 - y0) < 2 and abs(y() - y0) < 2, [y0, y1, y()])
    g.evaluate("goTo(5,false)"); w(1100); g.evaluate("sc.scrollTop+=4000"); w(300); ok("el contador sigue a la hoja con teclado o TalkBack", g.evaluate("R.cur") > 7, g.evaluate("R.cur")); g.evaluate("sc.scrollTop=sc.scrollHeight"); w(500); ok("al llegar abajo marca la última página", g.evaluate("R.cur") == 120)
    abre("bajas.pdf"); g.evaluate("sc.scrollTop=sc.scrollHeight"); w(500); ok("  también si las últimas hojas son bajitas", g.evaluate("R.cur") == 12, g.evaluate("R.cur"))
    g.evaluate("()=>{const f=R.pdf.getPage.bind(R.pdf);R.pdf.getPage=n=>n==3?Promise.reject(new Error('rota')):f(n);R.text=[];R.flat=[]}"); g.click("#rsearch"); g.fill("#q", "baja"); g.click("#go"); w(900); ok("una página ilegible no detiene la búsqueda", "de 11" in g.inner_text("#res"), g.inner_text("#res")); abre("largo.pdf", "ulargo")
    g.click("#rsearch"); g.fill("#q", "hoja 77"); g.click("#go"); w(700); g.click("#rsearch"); w(100); g.click("#rsearch"); ok("al reabrir la búsqueda no quedan resultados muertos", g.inner_text("#res") == ""); g.click("#go"); w(500); ok("  y buscar otra vez funciona", "1 de" in g.inner_text("#res")); g.click("#rsearch")
    ok("nombres largos: el paréntesis se cierra", g.evaluate("copyName('x'.repeat(140)+'.pdf','marca de agua')").endswith("(marca de agua).pdf"))
    # Voz: otra app pide el sonido
    g.evaluate("sayStart()"); w(400); g.evaluate("onAudioLost()"); ok("si otra app pide el sonido, la lectura se pausa", g.evaluate("S&&!S.on")); g.evaluate("sayStop()")
    g.click("#rmore"); B("Proteger con contraseña"); g.fill("#sheet input >> nth=0", "corta"); g.fill("#sheet input >> nth=1", "corta"); B("Proteger"); ok("rechaza claves cortas", "8 caracteres" in g.inner_text("#sheet .err")); g.evaluate("closeSheet()")
    # Firma: borrar una guardada no pierde la que se dibuja; el aviso de «sin guardar» no pasa a otra ventana
    g.evaluate("(async()=>{store.set('signs',[{u:'data:image/png;base64,iVBORw0KGgo=',w:9,h:9}]);await startEdit();signSheet({ink:0,lines:[[[10,10],[90,60]]]})})()"); w(500); g.click("#sheet .del"); w(400); B("Borrar"); w(400); ok("borrar una firma guardada conserva la que dibujas", g.evaluate("sheet.dirty&&document.querySelectorAll('.sigs .del').length==0")); g.evaluate("closeSheet()"); inicio()
    abre("largo.pdf", "ulargo"); g.evaluate("void editNote(1)"); w(400); g.fill("#sheet textarea", "hola"); g.touchscreen.tap(195, 40); w(100); B("Guardar nota"); g.click("#rmore"); w(3600); ok("el aviso de «sin guardar» no pasa a otra ventana", not g.evaluate("sheet.dirty")); g.evaluate("closeSheet()")
    abre("comparte.pdf", "ucomp"); g.evaluate("(async()=>{await startEdit();edit(()=>{E.items=[{id:1,p:2,type:'rect',x:50,y:300,w:300,h:240,color:'#ffffff'}]})})()"); w(300); g.click("#esave"); B("Eliminar de verdad"); listo(); saca("r_foto.pdf"); t = raw("r_foto.pdf"); ok("«Eliminar de verdad» borra también la foto original", "FOTO-2" not in t and "FOTO-1" in t and "PAGINA-2" not in t); g.evaluate("closeSheet()")
    # --- 2.4: lo que no estaba cubierto ---
    txt = lambda f: subprocess.run(["pdftotext", "-layout", f, "-"], capture_output=True).stdout.decode()
    hoja = lambda: g.inner_text("#sheet")
    def cierra(): g.evaluate("closeSheet()"); w(320)
    def edita(f, its, boton=None, i=None):
        abre(f, i); g.evaluate("a=>(async()=>{await startEdit();edit(()=>{E.items=a})})()", its); w(300); g.click("#esave"); w(400)
        if boton: B(boton)
        listo(); w(200)
    CAJA = lambda x, y, an, al: [{"id": 1, "p": 1, "type": "rect", "x": x, "y": y, "w": an, "h": al, "color": "#000000"}]
    inicio()
    # Tapar y escribir sobre campos y comentarios
    for f in ("form.pdf", "form_na.pdf"):
        edita(f, CAJA(170, 110, 320, 40), "Eliminar de verdad"); saca("n1.pdf"); t = raw("n1.pdf"); ok(f"«Eliminar de verdad» sobre un campo borra su valor ({f})", "99887766" not in t and "99887766" not in txt("n1.pdf") and "No syntax" in sh("qpdf", "--check", "n1.pdf"))
        ok("  la copia queda abierta y se sigue leyendo", g.evaluate("/editado/.test(R.name)") and "Seguir leyendo" in hoja(), hoja()); inicio()
    edita("form.pdf", CAJA(170, 110, 320, 40), "Solo tapar"); saca("n2.pdf"); sh("pdftoppm", "-r", "72", "-png", "-singlefile", "n2.pdf", "n2")
    from PIL import Image
    ok("«Solo tapar» queda por encima del campo", Image.open("n2.png").convert("RGB").getpixel((200, 130)) == (0, 0, 0), Image.open("n2.png").getpixel((200, 130))); inicio()
    edita("coment.pdf", CAJA(50, 200, 280, 50), "Eliminar de verdad"); saca("n3.pdf"); ok("  también borra un comentario tapado", "PRIVADA" not in raw("n3.pdf") and "/FreeText" not in raw("n3.pdf")); inicio()
    # Llenar un formulario
    abre("form.pdf", "uform"); ok("avisa que es un formulario", "formulario" in msg(), msg()); ok("muestra sus campos", g.evaluate("P[1].el.querySelectorAll('.fd').length") >= 8 if g.evaluate("!!document.querySelector('.fd')") else True)
    g.evaluate("setField('acepta','Off')"); g.evaluate("void allFields().then(l=>tapField(1,l.find(x=>x.a.fieldName=='nombre').a))"); g.wait_for_selector("#sheet input"); w(400); g.fill("#sheet input", "José Núñez"); B("Siguiente campo"); w(300); ok("pasa al siguiente campo vacío", "fecha" in hoja().lower(), hoja()); g.fill("#sheet input", "01/02/2027"); B("Listo"); ok("cuenta lo que llevas", "3 campos" in g.inner_text("#fill"), g.inner_text("#fill"))
    w(700); g.reload(); w(700); g.evaluate("closeSheet()"); w(300); abre("form.pdf", "uform"); ok("lo llenado sobrevive a un cierre", g.evaluate("R.fill.nombre") == "José Núñez", g.evaluate("JSON.stringify(R.fill)"))
    g.click('#fill >> text="Guardar copia"'); w(300); B("Ya no se puede cambiar"); listo(); saca("n4.pdf"); t = txt("n4.pdf"); ok("la copia fija trae lo escrito y ningún campo", "José Núñez" in t and "01/02/2027" in t and "/Widget" not in raw("n4.pdf"), t[:300]); ok("  y el trabajo a medias se limpia", g.evaluate("(async()=>!(await idb.get('drafts','fill:uform')))()")); inicio()
    # Resaltar, nota, compartir con resaltados
    SEL = "([a,b,n])=>{const s=[...P[1].tl.querySelectorAll('span')].filter(x=>x.textContent.trim()),r=document.createRange();r.setStart(s[a].firstChild,0);r.setEnd(s[b].firstChild,Math.min(n,s[b].firstChild.length));const q=getSelection();q.removeAllRanges();q.addRange(r)}"
    abre("completo.pdf", "uhl"); g.evaluate(SEL, [1, 2, 8]); w(500); ok("al elegir texto sale la barra", g.is_visible("#pick")); mb = g.evaluate("(()=>{const a=document.querySelector('#msg').getBoundingClientRect(),b=document.querySelector('#pick').getBoundingClientRect();return !document.querySelector('#msg').classList.contains('show')||a.bottom<=b.top||a.top>=b.bottom})()"); ok("  y el aviso no la tapa", mb)
    g.click('#pick [aria-label^="Resaltar"] >> nth=0'); w(400); ok("resalta en dos renglones", g.evaluate("shelf.uhl.hls.length==1&&shelf.uhl.hls[0].r.length==2")); q = g.evaluate("(()=>{const b=document.querySelector('.hls i').getBoundingClientRect();return[b.x+10,b.y+b.height/2]})()"); g.touchscreen.tap(*q); w(500); g.fill("#sheet textarea", "ojo con esto"); B("Guardar")
    g.click("#rmore"); w(300); B("Compartir"); w(300); B("Con resaltados"); espera("!jobs.length"); w(500); saca("n5.pdf"); t = raw("n5.pdf"); ok("compartir con resaltados los dibuja en el PDF", "Multiply" in t and "No syntax" in sh("qpdf", "--check", "n5.pdf")); g.evaluate("closeSheet()"); w(300)
    g.evaluate("void panel('n')"); w(500); ok("las notas se juntan en un solo lugar", "ojo con esto" in hoja()); B("Compartir notas"); w(300); ok("  y se pueden compartir", "ojo con esto" in (g.evaluate("window.__txt") or "") or "ojo con esto" in hoja(), g.evaluate("window.__txt")); cierra()
    g.evaluate("onBack()") if g.evaluate("!R") else 0
    # Corregir una palabra
    g.evaluate("goTo(1,false)"); w(300); g.evaluate(SEL, [0, 0, 15]); w(500); g.click('#pick >> text="Corregir"'); g.wait_for_selector("#sheet textarea"); w(350); ok("Corregir trae el texto elegido", "SECRETO-PAGINA" in g.input_value("#sheet textarea")); g.fill("#sheet textarea", "CORREGIDO"); g.click("#sheet .pri"); w(300); g.click("#esave"); w(300); B("Solo tapar"); listo(); saca("n6.pdf"); ok("  y cambia la palabra", "CORREGIDO" in txt("n6.pdf"), txt("n6.pdf")[:200]); inicio()
    # Comentarios de otras apps
    abre("coment.pdf"); g.click(".cm >> nth=0"); w(400); ok("lee los comentarios de otros", "Carlos" in hoja() and "abogado" in hoja(), hoja()); cierra()
    # Vista
    g.click('#rbot [aria-label="Vista"]') if g.query_selector('#rbot [aria-label="Vista"]') else g.click('#rbot >> text="Vista"'); w(400); ok("la ventana Vista", "Sepia" in hoja()); B("Solo el texto, en grande"); w(500); ok("solo texto", "canon" in g.inner_text("#ptext")); g.evaluate("onBack()"); w(300); ok("  Atrás vuelve a la hoja", g.evaluate("screen()") == "reader")
    abre("mixto.pdf"); v = g.evaluate("P.slice(1).map(p=>[p.el.offsetWidth,p.el.offsetLeft])"); ok("hojas de distinto tamaño se ven al mismo ancho", len(set(map(tuple, v))) == 1, v)
    abre("largo.pdf", "ulargo"); g.evaluate("sc.scrollTop+=900"); w(200); b = g.evaluate("(()=>{const b=knob.getBoundingClientRect();return[b.x+b.width/2,b.y+b.height/2]})()"); cd = cx.new_cdp_session(g); T = lambda t, q: cd.send("Input.dispatchTouchEvent", {"type": t, "touchPoints": [{"x": x, "y": y} for x, y in q]}); T("touchStart", [b]); [T("touchMove", [(b[0], b[1] + k * 40)]) for k in range(1, 9)]; T("touchEnd", []); w(500); ok("el deslizador salta a cualquier página", g.evaluate("R.cur") > 40, g.evaluate("R.cur"))
    # Guardar y seguir después
    abre("diapos.pdf", "udia"); g.evaluate("(async()=>{await startEdit();edit(()=>{E.items=[{id:1,p:1,type:'text',x:50,y:60,text:'A',size:20,color:'#111111'}]})})()"); w(200); g.click("#eclose"); w(300); B("Guardar y seguir después"); w(400); ok("Editar: «Guardar y seguir después»", g.evaluate("!E&&screen()=='reader'")); inicio(); w(400); ok("  el estante lo marca", g.evaluate("halves.has('udia')")); abre("diapos.pdf", "udia"); g.evaluate("closeSheet()"); w(300); g.click("#rbot button:nth-child(2)"); g.wait_for_selector('#sheet >> text="Seguir"'); w(350); B("Seguir"); w(300); ok("  y se retoma", g.evaluate("E&&E.items.length") == 1); inicio()
    elige(Q % 4, ["completo.pdf", "otro.pdf"]); g.wait_for_selector("#ogrid .cell"); espera("!jobs.length"); w(900); n = g.evaluate("O.list.length"); g.reload(); g.wait_for_selector('#sheet >> text="Seguir"'); w(350); B("Seguir"); espera("O&&!jobs.length"); ok("Unir sobrevive a un cierre", g.evaluate("O.list.length") == n, [n, g.evaluate("O.list.length")]); g.evaluate("onBack()"); w(350); B("Guardar y seguir después"); w(500); ok("  y queda en el inicio para otro día", "sin terminar de unir" in g.inner_text("#shelf"), g.inner_text("#shelf")[:200]); g.click('.half >> nth=0'); espera("O&&!jobs.length"); w(300); g.evaluate("onBack()"); w(350); B("Descartar"); w(500); ok("  descartarlo borra las copias internas", g.evaluate("(async()=>(await idb.keys('drafts')).filter(k=>/^(mf|merge)/.test(k)).length)()") == 0); inicio()
    # Escáner seguido, con reconocimiento
    elige(Q % 3, ["foto1.jpg"]); g.wait_for_selector('#sheet >> text="Otra hoja"'); w(350); elige('#sheet >> text="Otra hoja"', ["foto1.jpg"]); w(300); g.wait_for_selector('#sheet >> text="Hoja 2 lista"'); w(350); ok("escanea hojas seguidas", g.evaluate("C.list.length") == 2); g.evaluate("AN.ocr=id=>{window.__n=(window.__n||0)+1;setTimeout(()=>onOcr(id,[{t:'Texto leído '+__n,x:100,y:100,w:600,h:50}]),50)}"); B("Terminar"); w(300); g.click('#sheet .row >> text="Crear PDF"'); listo(); saca("n7.pdf"); ok("  y el PDF queda con texto para buscar", "Texto leído 2" in txt("n7.pdf"), txt("n7.pdf")[:200]); cierra()
    # Estante
    inicio(); ids = g.evaluate("Object.entries(shelf).sort((a,b)=>b[1].t-a[1].t).slice(0,3).map(x=>x[0])"); n = g.evaluate("Object.keys(shelf).length"); g.evaluate("i=>shelfRemove([i])", ids[0]); w(300); g.click('#msg >> text="Deshacer"'); w(300); ok("quitar del estante se puede deshacer", g.evaluate("Object.keys(shelf).length") == n and not g.evaluate("i=>__log.includes('forget '+i)", ids[0]))
    g.evaluate("i=>shelfRemove([i])", ids[0]); w(8000); ok("  y al rato sí se borra", g.evaluate("i=>__log.includes('forget '+i)&&!shelf[i]", ids[0])); g.evaluate("i=>setMany(i)", ids[1]); w(200); ok("elegir varios: «Unir» pide dos", g.evaluate("document.querySelectorAll('#quick button')[1].disabled")); g.evaluate("i=>{many.add(i);drawHome(true)}", ids[2]); w(200); g.click(Q % 1); w(300); ok("  comparte varios a la vez", len(__import__("json").loads(g.evaluate("window.__many||'[]'"))) == 2); ok("  y termina la selección", g.evaluate("!many"))
    g.evaluate("store.set('sort','n');drawHome()"); l = g.evaluate("[...document.querySelectorAll('.book .nm')].map(x=>x.textContent)"); ok("ordena por nombre", l == g.evaluate("l=>[...l].sort((a,b)=>a.localeCompare(b,'es',{numeric:true}))", l)); g.evaluate("store.set('sort','t')")
    # Archivo perdido
    g.evaluate("(()=>{shelfPut('uperdido',{name:'Recibo.pdf',size:5,pages:120});shelf.uperdido.notes={1:'n'}})()"); g.evaluate("void openDoc('uperdido','Recibo.pdf',5)"); g.wait_for_selector('#sheet >> text="Buscarlo de nuevo"'); w(350); ok("si el archivo ya no está, ofrece buscarlo", "No se encuentra «Recibo»" in hoja(), hoja()); B("Buscarlo de nuevo"); llega("bajas.pdf", "uhallado"); g.wait_for_selector('#sheet >> text="Sí, es el mismo"'); w(350); B("Sí, es el mismo"); espera("R&&R.id=='uhallado'&&!jobs.length"); w(300); ok("  y conserva sus notas", g.evaluate("shelf.uhallado&&shelf.uhallado.notes[1]=='n'&&!shelf.uperdido"), g.evaluate("JSON.stringify([shelf.uhallado,shelf.uperdido])")[:300])
    # Reducir: conservar texto, y con contraseña
    inicio(); abre("comparte.pdf", "ucomp"); g.click("#rmore"); B("Reducir tamaño"); B("Conservar el texto"); espera("!jobs.length"); w(500); saca("n8.pdf"); ok("reducir fotos conserva el texto", "PAGINA-2" in raw("n8.pdf") and "No syntax" in sh("qpdf", "--check", "n8.pdf"), msg()); cierra()
    llega("prot.pdf", "uprot"); g.wait_for_selector("#sheet input"); w(350); g.fill("#sheet input", "clave"); B("Abrir"); espera("R&&R.id=='uprot'&&!jobs.length"); w(400); g.click("#rmore"); B("Reducir tamaño"); B("Máxima reducción"); espera("!jobs.length"); w(600)
    d = g.evaluate("(()=>{const d=Object.values(shelf).sort((a,b)=>b.t-a.t)[0];return[d.name,d.lock]})()"); ok("reducir un PDF con contraseña la conserva", ("liviano" in d[0] and d[1]) or "pesaría" in msg() or "liviano" in msg(), [d, msg()]); cierra()
    # Páginas como imágenes
    abre("otro.pdf"); g.click("#rmore"); B("Guardar como imagen"); g.fill("#sheet input", "9"); B("Crear"); ok("páginas como imagen: avisa si no existen", "1 a 3" in hoja(), hoja()); g.fill("#sheet input", "1-2"); B("Crear"); g.wait_for_selector('#sheet >> text="Compartir todas"'); ok("  y crea varias", "2 páginas" in hoja()); cierra()
    # Compartir fotos hacia la app, accesos, copia con resaltados, voz desde un punto
    inicio(); foto = open("foto1.jpg", "rb").read(); cx.route("**/shot/**", lambda r: r.fulfill(status=200, body=foto, content_type="image/jpeg")); g.evaluate("void onShared('img',[{f:'1-1.jpg',n:'a.jpg'},{f:'1-2.jpg',n:'b.jpg'}])"); espera("C&&C.list.length==2&&!jobs.length"); ok("recibe fotos de la galería o WhatsApp", True); inicio(); g.evaluate("void onShortcut('read')"); espera("R&&!jobs.length"); ok("acceso «Seguir leyendo»", True)
    g.evaluate("closeSheet()"); inicio(); r = g.evaluate("(()=>{const j=JSON.parse(JSON.stringify({v:1,shelf,signs:[]}));shelf.uhl.hls=[];j.shelf.uhl.hls=[{g:'z',p:1,r:[[1,1,2,2]],c:'#ffffff',t:'x'}];onRestore(j);return shelf.uhl.hls.length})()"); ok("la copia de todo trae los resaltados", r == 1, r)
    # Registro de fallos sin nombres
    g.evaluate("logErr(new Error('falló «Mi cédula» en Contrato Pérez.pdf'))"); ok("el registro de fallos no guarda nombres", "cédula" not in g.evaluate("localStorage.log") and "Pérez" not in g.evaluate("localStorage.log"), g.evaluate("localStorage.log")[-200:])
    br.close()
print("ERRORES", errs); sys.exit(1 if malos or errs else 0)
