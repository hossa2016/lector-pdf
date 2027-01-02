"""PDF de prueba con datos ficticios: enlaces, índice, campos, imágenes compartidas, páginas giradas..."""
import os, subprocess, sys
from io import BytesIO
from PIL import Image, ImageDraw, ImageFont
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader

out = sys.argv[1] if len(sys.argv) > 1 else "."
os.makedirs(out, exist_ok=True)
os.chdir(out)

def imagen(rgb):
    b = BytesIO(); Image.new("RGB", (300, 300), rgb).save(b, "PNG"); b.seek(0); return ImageReader(b)

def completo(nombre, n=6, comp=0, version=(1, 4)):
    c = canvas.Canvas(nombre, pagesize=(595, 842), pageCompression=comp, pdfVersion=version)
    c.setTitle("Manual de prueba"); c.setAuthor("Autora Ficticia")
    for i in range(1, n + 1):
        c.bookmarkPage(f"p{i}")
        c.addOutlineEntry(f"Capítulo {i}", f"p{i}", 0)
        c.addOutlineEntry(f"Detalle {i}", f"p{i}", 1)
        c.drawString(60, 760, f"SECRETO-PAGINA-{i}")
        c.drawString(60, 740, "El arrendatario pagará el canon en la")
        c.drawString(60, 724, "primera hora del día señalado.")
        c.drawImage(imagen((i * 30 % 255, 90, 200 - i * 20)), 60, 400, 100, 100)
        c.acroForm.textfield(name=f"campo{i}", value=f"VALOR-{i}", x=60, y=300, width=200, height=24)
        if i == 1:
            for k in range(2, n + 1):
                c.linkAbsolute("ir", f"p{k}", (60, 640 - k * 20, 200, 655 - k * 20))
            c.linkURL("https://example.com/ruta", (300, 600, 400, 620))
        c.showPage()
    c.save()

completo("completo.pdf")
completo("comprimido.pdf", comp=1)
completo("v13.pdf", version=(1, 3))
completo("otro.pdf", n=3)

c = canvas.Canvas("diapos.pdf", pagesize=(960, 540))
for i in (1, 2): c.drawString(60, 400, f"Diapositiva {i}"); c.showPage()
c.save()

c = canvas.Canvas("girado.pdf", pagesize=(595, 842))
for r in (0, 90, 180, 270):
    c.setPageRotation(r); c.setFont("Helvetica", 30); c.drawString(120, 500, f"Girada {r}"); c.showPage()
c.save()

c = canvas.Canvas("plano.pdf", pagesize=(3370, 2384))
c.setFont("Helvetica", 9); c.drawString(200, 200, "Cota menuda 12,5"); c.setLineWidth(1); c.rect(50, 50, 3270, 2284); c.showPage(); c.save()

c = canvas.Canvas("largo.pdf")
for i in range(1, 121): c.drawString(60, 760, f"Hoja {i}"); c.drawString(60, 700, "texto de relleno " * 4); c.showPage()
c.save()
c = canvas.Canvas("bajas.pdf", pagesize=(600, 150))
for i in range(1, 13): c.drawString(40, 80, f"Baja {i}"); c.showPage()
c.save()
c = canvas.Canvas("Contrato de arriendo.pdf", pagesize=(595, 842))
for i in range(1, 31):
    c.setPageRotation(90 if i == 2 else 0); c.bookmarkPage(f"p{i}")
    if i % 5 == 1: c.addOutlineEntry(f"Sección {i}", f"p{i}")
    c.setFont("Helvetica-Bold", 22); c.drawString(60, 760, f"Cláusula {i}. Condición"); c.setFont("Helvetica", 12)
    for k in range(30): c.drawString(60, 720 - k * 20, f"El arrendatario se compromete a pagar el canon número {k + 1} dentro de los plazos.")
    if i == 1: c.linkURL("https://example.com", (60, 30, 200, 60)); c.drawString(60, 40, "example.com")
    c.showPage()
c.save()

# Una hoja fotografiada sobre una mesa oscura, con sombra
im = Image.new("RGB", (1200, 1600), (70, 60, 52)); p = Image.new("RGB", (800, 1100), (235, 232, 225)); q = ImageDraw.Draw(p); f = ImageFont.load_default(size=30)
for k in range(20): q.text((60, 60 + k * 48), f"Factura linea {k + 1}: valor $ {k * 1200}", fill=(30, 30, 40), font=f)
im.paste(p.rotate(7, expand=True, fillcolor=(70, 60, 52)), (140, 180))
im = Image.composite(im, Image.new("RGB", im.size, (0, 0, 0)), Image.linear_gradient("L").resize((1200, 1600)).point(lambda v: 255 - v // 2)); im.save("foto1.jpg")
Image.effect_noise((900, 600), 60).convert("RGB").save("foto2.png")
subprocess.run(["qpdf", "--encrypt", "clave", "clave", "256", "--", "Contrato de arriendo.pdf", "prot.pdf"], check=True)
subprocess.run(["qpdf", "--encrypt", "", "dueno", "256", "--modify=none", "--", "Contrato de arriendo.pdf", "restr.pdf"], check=True)
open("danado.pdf", "wb").write(b"%PDF-1.4\nesto no es un pdf")

# Casos raros pero válidos: listas compartidas, páginas en ramas o repetidas, capas, adjuntos, fuentes con dibujos...
import pikepdf
from pikepdf import Array, Dictionary, Name, Stream, String
def jpg(rgb, exif=None):
    b = BytesIO(); Image.new("RGB", (300, 200), rgb).save(b, "JPEG", **({"exif": exif} if exif else {})); return b.getvalue()
def fotos(n=4, marca="FOTO"):
    p = pikepdf.new(); f = p.make_indirect(Dictionary(Type=Name.Font, Subtype=Name.Type1, BaseFont=Name.Helvetica))
    for i in range(1, n + 1):
        ex = Image.Exif(); ex[0x010E] = f"{marca}-{i}"; ex[0x013B] = "Autora Ficticia"
        im = Stream(p, jpg((i * 50, 90, 200 - i * 30), ex)); im.Type = Name.XObject; im.Subtype = Name.Image; im.Width = 300; im.Height = 200; im.ColorSpace = Name.DeviceRGB; im.BitsPerComponent = 8; im.Filter = Name.DCTDecode
        p.add_blank_page(page_size=(595, 842)); g = p.pages[-1]
        g.Resources = Dictionary(Font=Dictionary(F1=f), XObject=Dictionary({f"/Im{i}": p.make_indirect(im)}))
        g.Contents = Stream(p, f"BT /F1 20 Tf 60 700 Td (SECRETO-PAGINA-{i}) Tj ET q 300 0 0 200 50 300 cm /Im{i} % nota\nDo Q".encode())
    return p
p = fotos(); todo = Dictionary()
for g in p.pages:
    for k, v in g.Resources.XObject.items(): todo[k] = v
todo = p.make_indirect(todo); lista = p.make_indirect(Dictionary(Font=p.pages[0].Resources.Font, XObject=todo))
for g in p.pages: del g.Resources
p.Root.Pages.Resources = lista; p.save("comparte.pdf")
p = fotos(); hojas = [g.obj for g in p.pages]; raiz = p.Root.Pages
def rama(l):
    n = p.make_indirect(Dictionary(Type=Name.Pages, Parent=raiz, Count=len(l), Kids=Array(l)))
    for x in l: x.Parent = n
    return n
raiz.Kids = Array([rama(hojas[:2]), rama([hojas[2]]), hojas[3]]); p.save("ramas.pdf")
# la página 1 sale dos veces y hay una plantilla que no se ve
p = fotos(); q = p.make_indirect(Dictionary(Type=Name.Page, MediaBox=Array([0, 0, 99, 99]), Contents=Stream(p, b"% PLANTILLA-OCULTA")))
p.Root.Names = Dictionary(Templates=Dictionary(Names=Array([String("t"), q]))); p.Root.Pages.Kids.append(p.pages[0].obj); p.Root.Pages.Count = 5; p.save("repite.pdf")
# capas (una apagada), adjunto, comentario con autor, etiquetas y numeración romana
p = fotos(3); capas = [p.make_indirect(Dictionary(Type=Name.OCG, Name=String(n), Usage=Dictionary(CreatorInfo=Dictionary(Creator=String("Programa Ficticio"), Subtype=Name.Artwork)))) for n in ("Visible", "Borrador viejo", "Solo de la 3")]
for i, cs in ((0, capas[:2]), (2, capas[2:])):
    g = p.pages[i]; g.Resources.Properties = Dictionary({f"/C{k}": c for k, c in enumerate(cs)})
    g.contents_add(Stream(p, "".join(f"/OC /C{k} BDC {'1 0 0' if k else '0 0 1'} rg {60 + 200 * k} 100 150 100 re f EMC " for k in range(len(cs))).encode()))
p.Root.OCProperties = Dictionary(OCGs=Array(capas), D=Dictionary(ON=Array([capas[0], capas[2]]), OFF=Array([capas[1]]), Order=Array(capas), Creator=String("Autora Ficticia")))
p.attachments["datos.csv"] = pikepdf.AttachedFileSpec(p, b"ADJUNTO-SECRETO", filename="datos.csv")
p.pages[0].Annots = Array([p.make_indirect(Dictionary(Type=Name.Annot, Subtype=Name.Text, Rect=Array([400, 700, 420, 720]), Contents=String("Revisar"), T=String("Autora Ficticia")))])
p.Root.StructTreeRoot = p.make_indirect(Dictionary(Type=Name.StructTreeRoot)); p.Root.PageLabels = Dictionary(Nums=Array([0, Dictionary(S=Name.r), 2, Dictionary(S=Name.D)]))
p.docinfo[Name.Title] = String("Manual de prueba"); p.save("capas.pdf")
# imagen dibujada desde una letra de una fuente Type3, y nombre interno con tilde en minúscula (#c3)
p = fotos(3); g = p.pages[0]; im = g.Resources.XObject.Im1; q = p.pages[1]
g.Resources.Font.T3 = Dictionary(Type=Name.Font, Subtype=Name.Type3, FontBBox=Array([0, 0, 300, 200]), FontMatrix=Array([1, 0, 0, 1, 0, 0]), FirstChar=65, LastChar=65, Widths=Array([300]), Encoding=Dictionary(Differences=Array([65, Name.a])), CharProcs=Dictionary(a=p.make_indirect(Stream(p, b"300 0 d0 q 300 0 0 200 0 0 cm /Im1 Do Q"))))
g.Contents = Stream(p, b"BT /T3 1 Tf 50 300 Td (A) Tj ET"); im2 = q.Resources.XObject.Im2; q.Resources.XObject = Dictionary({"/\u00d1u": im2}); q.Contents = Stream(p, b"q 300 0 0 200 50 300 cm /#c3#91u Do Q"); p.save("raro.pdf")

# Formulario con casillas, listas y opciones; otro igual sin dibujar sus valores, como los de muchos sistemas; comentarios de otra app; hojas de distinto ancho
from reportlab.lib import colors
from pikepdf import Array as A, Dictionary as D, Name as N, String as S
c = canvas.Canvas("form.pdf", pagesize=(595, 842)); f = c.acroForm; c.setFont("Helvetica", 12)
for i, t in enumerate(["Nombre", "Cedula", "Fecha", "Ciudad", "Idiomas", "Acepta", "Estado civil", "Observaciones"]): c.drawString(50, 760 - i * 50, t)
f.textfield(name="nombre", x=180, y=750, width=300, height=24, fillColor=colors.Color(.9, .95, 1), value="")
f.textfield(name="cedula", x=180, y=700, width=300, height=24, fillColor=colors.Color(.9, .95, 1), value="CC-99887766")
f.textfield(name="fecha", x=180, y=650, width=120, height=24, value="")
f.choice(name="ciudad", x=180, y=600, width=160, height=24, options=["Bogota", "Medellin", "Cali"], value="Cali")
f.listbox(name="idiomas", x=180, y=535, width=160, height=50, options=["Espanol", "Ingles", "Frances"], value="Ingles")
f.checkbox(name="acepta", x=180, y=505, size=20, checked=True)
f.radio(name="estado", value="soltero", x=180, y=455, size=20, selected=True); f.radio(name="estado", value="casado", x=230, y=455, size=20)
f.textfield(name="obs", x=180, y=360, width=300, height=70, value="", fieldFlags="multiline"); c.showPage(); c.save()
p = pikepdf.open("form.pdf")
for w in p.pages[0].Annots:
    if "/AP" in w and w.get("/FT") != N.Btn and "/Parent" not in w: del w.AP
    if w.get("/T") == "nombre": w.V = S("Ana Pérez")
p.Root.AcroForm.NeedAppearances = True; p.save("form_na.pdf")
c = canvas.Canvas("_t.pdf", pagesize=(595, 842)); c.setFont("Helvetica", 14); c.drawString(60, 700, "Clausula primera: el canon es de 900000 pesos."); c.drawString(60, 660, "Cuenta 12345678"); c.save()
p = pikepdf.open("_t.pdf"); fu = p.make_indirect(D(Type=N.Font, Subtype=N.Type1, BaseFont=N.Helvetica))
x = Stream(p, b"1 1 .8 rg 0 0 240 30 re f BT 0 g /F 14 Tf 6 10 Td (NOTA PRIVADA 555) Tj ET"); x.Type = N.XObject; x.Subtype = N.Form; x.BBox = A([0, 0, 240, 30]); x.Resources = D(Font=D(F=fu))
p.pages[0].Annots = A([p.make_indirect(D(Type=N.Annot, Subtype=N.Text, Rect=A([400, 695, 420, 715]), Contents=S("Revisar este valor con el abogado"), T=S("Carlos"), Name=N.Comment, F=4)),
    p.make_indirect(D(Type=N.Annot, Subtype=N.FreeText, Rect=A([60, 600, 300, 630]), Contents=S("NOTA PRIVADA 555"), DA=S("/F 14 Tf 0 g"), F=4, AP=D(N=p.make_indirect(x))))]); p.save("coment.pdf")
c = canvas.Canvas("mixto.pdf")
for i, m in enumerate([(595, 842), (842, 595), (420, 595)]): c.setPageSize(m); c.setFont("Helvetica", 12); c.drawString(60, 400, f"Hoja {i + 1}"); c.showPage()
c.save()
