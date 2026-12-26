"""Cada fallo que encontró la auditoría tiene aquí su prueba. Uso: python3 regresion.py <carpeta con los PDF>"""
import base64, functools, http.server, os, re, subprocess, sys, threading
from playwright.sync_api import sync_playwright
AQUI = os.path.dirname(os.path.abspath(__file__)); os.chdir(sys.argv[1])
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Q, directory=os.path.join(AQUI, "../app/src/main/assets")))
threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = f"http://127.0.0.1:{srv.server_port}"
MOCK = """window.__f={};window.__log=[];let tk=0,buf=[];
window.Android={isNight:()=>false,bars(){},pick(){},rename(){},forget(i){__log.push('forget '+i)},hush(){},copy(){},share(){},saveAs(){},toggleFull(){},print(){},prune(j){__log.push('prune '+j)},dropShots(){},openUrl(u){__log.push('url '+u)},version:()=>'x',exportAll(j){window.__bk=j},importAll(){},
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
    abre("completo.pdf"); g.click("#rmore"); B("Proteger con contraseña"); g.fill("#sheet input >> nth=0", "clave"); g.fill("#sheet input >> nth=1", "clave"); B("Proteger"); listo(); saca("r_prot.pdf")
    e = sh("qpdf", "--password=clave", "--show-encryption", "r_prot.pdf"); ok("protege con AES-256 y permite todo al dueño", "AESv3" in e and "not allowed" not in e, e)
    ok("la portada de un protegido no queda guardada", g.evaluate("(()=>{const d=Object.values(shelf).find(d=>/protegido/.test(d.name));return d.lock&&!d.thumb})()"))
    B("Abrir"); g.fill("#sheet input", "clave"); B("Abrir"); espera("R&&R.pdf._pw&&!jobs.length"); w(500); g.click("#rbot button:nth-child(2)"); w(400); ok("se puede editar", g.evaluate("!!E"), msg()); g.click("#eclose"); w(300)
    g.click("#rmore"); B("Quitar contraseña"); B("Quitar"); listo(); saca("r_libre.pdf"); t = raw("r_libre.pdf"); ok("quitar contraseña conserva índice y campos", "/Outlines" in t and "VALOR-3" in t and "not encrypted" in sh("qpdf", "--show-encryption", "r_libre.pdf")); inicio()
    llega("prot.pdf"); g.wait_for_selector("#sheet input"); B("Cancelar"); w(500); ok("cancelar la contraseña lo dice claro", "falta la contraseña" in msg(), msg())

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
    abre("largo.pdf"); g.click("#rmore"); B("Reducir tamaño"); B("Más liviano"); w(500); g.click("#bcancel"); espera("!jobs.length"); w(200); ok("se puede cancelar una tarea larga", msg() == "Cancelado" and not g.is_visible("#sheet"), msg())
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
    br.close()
print("ERRORES", errs); sys.exit(1 if malos or errs else 0)
