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
