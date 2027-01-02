import asyncio,base64,subprocess,sys
from playwright.sync_api import sync_playwright
import http.server,threading,functools
import os
AQUI=os.path.dirname(os.path.abspath(__file__));ASSETS=os.path.join(AQUI,'../app/src/main/assets');os.chdir(sys.argv[1])
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=ASSETS));threading.Thread(target=srv.serve_forever,daemon=True).start()
URL=f'http://127.0.0.1:{srv.server_port}/index.html';malos=0
errs=[]
def ok(n,c):
    global malos;malos+=not c;print(('OK  ' if c else 'MAL ')+n,flush=True)
with sync_playwright() as p:
    b=p.chromium.launch();cx=b.new_context(viewport={'width':390,'height':800},device_scale_factor=2,has_touch=True,is_mobile=True)
    g=cx.new_page();g.set_default_timeout(20000);g.on('pageerror',lambda e:errs.append(str(e)));g.on('console',lambda m:m.type in('error','warning') and errs.append(m.text))
    g.goto(URL);sh=lambda n:g.screenshot(path='c'+n+'.png')
    w=lambda ms=400:g.wait_for_timeout(ms)
    sh('01');
    def openf(f):
        with g.expect_file_chooser() as fc:g.click('#quick button:nth-child(1)')
        fc.value.set_files(f)
    def dump(n):
        x=g.evaluate("async()=>{const id=Object.entries(shelf).sort((a,b)=>b[1].t-a[1].t)[0][0];const u=await host.bytes(id);return [shelf[id].name,b64(u)]}")
        open(n+'.pdf','wb').write(base64.b64decode(x[1]));return x[0]
    sheetbtn=lambda t:(g.click(f'#sheet >> text="{t}"'),w(300))
    openf('Contrato de arriendo.pdf');g.wait_for_selector('.page canvas');w(800);sh('02')
    ok('abre 30 pág',g.evaluate('R.pdf.numPages')==30)
    ok('capa de texto',g.evaluate('P[1].tl.textContent.includes("arrendatario")'));ok('enlace',g.evaluate('!!P[1].el.querySelector("a.lk[aria-label*=example]")'))
    g.click('#rsearch');g.fill('#q','condicion');g.click('#go');w(1500);print(g.inner_text('#res')[:60]);ok('búsqueda sin tildes','de 29' in g.inner_text('#res'));ok('resalta',g.evaluate('document.querySelectorAll(".hit").length>0'));sh('03');g.click('#rsearch')
    # pellizco
    cd=cx.new_cdp_session(g);T=lambda t,pts:cd.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[{'x':x,'y':y,'id':i} for i,(x,y) in enumerate(pts)]})
    s0=g.evaluate('R.scale');a=g.evaluate('(()=>{const a=anchorAt(200,300);return[a.p.i,a.fy]})()')
    T('touchStart',[(180,360),(220,360)]);
    for k in range(1,9):T('touchMove',[(180-k*8,360),(220+k*8,360)])
    T('touchEnd',[]);w(900);s1=g.evaluate('R.scale');a2=g.evaluate('(()=>{const a=anchorAt(200,300);return[a.p.i,a.fy]})()')
    ok(f'pellizco {s0:.2f}->{s1:.2f} ancla {a}->{a2}',s1>s0*2 and abs(a[1]-a2[1])<.05);sh('04')
    g.evaluate('setScale(fitScale(),0,0,true)');w(500)
    g.click('#rmark');g.click('#rbot button:nth-child(1)');w(900);sh('05');g.click('#sheet .tab:nth-child(2)');w(400);ok('índice','Sección 6' in g.inner_text('#sheet'));sheetbtn('Sección 6');w(600);ok('salta',g.evaluate('R.cur')==6)
    g.evaluate('goTo(1,false)');w(700)
    # editar pág 1 y pág 2 (girada)
    g.click('#rbot button:nth-child(2)');w(300);ok('edita sin pintar por accidente',g.evaluate('E.tool')=='move');g.click('#etools button:nth-child(2)')
    def drag(pts):
        T('touchStart',[pts[0]]);[T('touchMove',[q]) for q in pts[1:]];T('touchEnd',[]);w(120)
    bx=lambda i:g.evaluate(f'(()=>{{const r=P[{i}].el.getBoundingClientRect();return[r.x,r.y,r.width,r.height]}})()')
    x,y,W,HH=bx(1);drag([(x+40,y+88),(x+140,y+90),(x+250,y+89)])
    ok('resaltado',g.evaluate('E.items.length')==1)
    g.click('#etools button:nth-child(3)');drag([(x+60+i*6,y+300+(i%5)*8) for i in range(25)])
    g.click('#etools button:nth-child(4)');g.touchscreen.tap(x+80,y+200);g.fill('#sheet textarea','Aprobado por Hernán ñ\nsegunda línea');sheetbtn('Añadir texto');w(200);sh('06')
    g.click('#etools button:nth-child(4)');sh('06b');print(g.evaluate('[E.tool,!!cur,sc.scrollTop,R.scale]'),bx(1));g.touchscreen.tap(x+200,y+350);w(200);sh('06c');g.fill('#sheet textarea','Listo ✅ 😀');sheetbtn('Añadir texto')
    g.click('#etools button:nth-child(7)');drag([(x+60,y+140),(x+200,y+170)])
    n=g.evaluate('E.items.length');g.click('#eundo');ok('deshacer',g.evaluate('E.items.length')==n-1);g.click('#eredo');ok('rehacer',g.evaluate('E.items.length')==n)
    # mover y cambiar tamaño
    it=g.evaluate('(()=>{const i=E.items.at(-1);return[i.id,i.x,i.w]})()');drag([(x+100,y+155),(x+110,y+165),(x+130,y+185)]);ok('mover',g.evaluate('E.items.at(-1).x')>it[1]+20)
    r=g.evaluate('(()=>{const r=document.querySelector(".hd").getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]})()');drag([tuple(r),(r[0]+10,r[1]+5),(r[0]+30,r[1]+15)]);ok('tamaño',g.evaluate('E.items.at(-1).w')>it[2]+20)
    g.evaluate('goTo(2,false)');w(800);x,y,W,HH=bx(2);g.click('#etools button:nth-child(5)');w(600)
    q=g.evaluate('(()=>{const r=pad.getBoundingClientRect();return[r.x,r.y]})()');drag([(q[0]+30+i*5,q[1]+90+(-1)**i*30) for i in range(30)]);sh('07');sheetbtn('Usar firma');w(500)
    ok('firma',g.evaluate('E.items.at(-1).type')=='img')
    g.click('#etools button:nth-child(2)');drag([(x+40,y+60),(x+100,y+60),(x+200,y+60)]);g.click('#etools button:nth-child(4)');g.touchscreen.tap(x+60,y+120);g.fill('#sheet textarea','En página girada');sheetbtn('Añadir texto');w(300);sh('08')
    ref=g.evaluate('E.items.map(i=>[i.type,i.p,i.x,i.y])')
    g.click('#esave');sheetbtn('Solo tapar');g.wait_for_selector('#sheet >> text="Seguir leyendo"',timeout=30000);sh('09');print(dump('o_edit'))
    sheetbtn('Seguir leyendo');w(1200);ok('la copia editada queda abierta',g.evaluate("/editado/.test(R.name)"));sh('10')
    # herramientas
    for lab,fill,out in [('Marca de agua','BORRADOR',"o_wm"),('Numerar páginas',None,'o_num')]:
        g.click('#rmore');sheetbtn('Más herramientas');sheetbtn(lab)
        if fill:g.fill('#sheet input',fill);sheetbtn('Aplicar')
        else:sheetbtn('Numerar')
        g.wait_for_selector('#sheet >> text="Abrir"',timeout=30000);print(dump(out));g.evaluate('closeSheet()')
    g.click('#rmore');w(200);sh('11');sheetbtn('Proteger con contraseña');g.fill('#sheet input >> nth=0','clave larga ñ');g.fill('#sheet input >> nth=1','otra');sheetbtn('Proteger');ok('avisa si no coinciden','no coinciden' in g.inner_text('#sheet'));g.fill('#sheet input >> nth=1','clave larga ñ');sheetbtn('Proteger');g.wait_for_selector('#sheet >> text="Abrir"',timeout=30000);print(dump('o_pw'));g.evaluate('closeSheet()')
    g.click('#rmore');sheetbtn('Guardar como imagen');w(300);sh('11b');b_=g.query_selector('#sheet >> text="Crear"');b_ and b_.click();g.wait_for_selector('#sheet >> text="Compartir"',timeout=40000);ok('imagen de página',True);g.evaluate('closeSheet()')
    # organizar
    w(300);g.click('#rmore');g.click('#sheet >> text="Organizar páginas"');w(1200)
    gr=lambda i:g.evaluate(f'(()=>{{const r=document.querySelectorAll("#ogrid .grip")[{i}].getBoundingClientRect();return[r.x+20,r.y+18]}})()')
    s,e=gr(0),gr(2);drag([tuple(s),(s[0]+20,s[1]),((s[0]+e[0])/2,s[1]),tuple(e)]);w(300);ok('arrastrar página',g.evaluate('O.list.slice(0,3).map(x=>x.n).join()')=='2,3,1')
    g.click('#ogrid .cell:nth-child(1) .face');g.click('#oacts >> text="Girar"');w(200);sh('12');g.click('#oacts >> text="Todas"');g.click('#oacts >> text="Ninguna"')
    for i in range(6,30):g.click(f'#ogrid .cell:nth-child({i}) .face')
    g.click('#oacts >> text="Borrar"');w(300);g.click('#osave');sheetbtn('Guardar');g.wait_for_selector('#sheet >> text="Abrir"',timeout=30000);print(dump('o_org'),g.evaluate('screen()'));g.evaluate('closeSheet()')
    g.click('#rback');w(400);sh('13')
    # unir protegido + normal
    with g.expect_file_chooser() as fc:g.click('#quick button:nth-child(4)')
    fc.value.set_files(['prot.pdf','o_org.pdf']);g.wait_for_selector('#sheet input[type=password]');g.fill('#sheet input','mala');sheetbtn('Abrir');w(500);g.fill('#sheet input','clave');sheetbtn('Abrir');g.wait_for_selector('#ogrid .cell');w(800);ok('unir 30+n',g.evaluate('O.list.length')>30)
    g.click('#osave');sheetbtn('Guardar');g.wait_for_selector('#sheet >> text="Abrir"',timeout=30000);print(dump('o_merge'));g.evaluate('closeSheet()')
    openf('restr.pdf');g.wait_for_selector('.page canvas');w(500);g.click('#rbot button:nth-child(2)');w(300);ok('respeta permisos',g.evaluate('!E') );print(g.inner_text('#msg'));g.click('#rback')
    # imágenes
    with g.expect_file_chooser() as fc:g.click('#quick button:nth-child(3)')
    fc.value.set_files('foto1.jpg');w(1500);sh('14');ok('detecta hoja',g.evaluate('!!C.list[0].quad'));ok('ofrece seguir escaneando','Hoja 1 lista' in g.inner_text('#sheet'));sheetbtn('Ajustar');w(600);sh('15')
    p0=g.evaluate('K.c.toDataURL()');g.click('#kacts >> text="Blanco y negro"');w(400);ok('el filtro se ve al elegirlo',g.evaluate('K.c.toDataURL()')!=p0);g.click('#kacts >> text="Girar"');w(300);ok('el giro se ve',g.evaluate('K.c.width>K.c.height'));sh('15b');g.click('#kok');w(900)
    with g.expect_file_chooser() as fc:g.click('#cacts >> text="Galería"')
    fc.value.set_files(['foto2.png','foto1.jpg']);w(1500);g.click('#cmake');sh('16');g.click('#sheet .row >> text="Crear PDF"');g.wait_for_selector('#sheet >> text="Abrir"',timeout=30000);print(dump('o_img'));sh('17');sheetbtn('Abrir');w(900)
    g.click('#rmore');sheetbtn('Reducir tamaño');sheetbtn('Máxima reducción');w(3000);print(g.inner_text('#sheet') or g.inner_text('#msg'));g.evaluate('closeSheet()')
    g.click('#rback');g.evaluate('onTheme(true)');w(400);sh('18');g.evaluate('document.documentElement.dataset.theme="light"')
    g.reload();w(500);ok('estante persiste',g.evaluate('Object.keys(shelf).length')>5);print(g.evaluate('JSON.stringify(shelf).length'))
    b.close()
print('ERRORES',errs);sys.exit(1 if malos or errs else 0)
