#!/bin/sh
# Compila el código Android real contra dobles sencillos y comprueba abrir, cancelar, copia, restauración y voz. No necesita el SDK
set -e
cd "$(dirname "$0")"; T=$(mktemp -d); python3 - "$T" <<'P'
import re, os, sys
I = "".join(f"import {x};" for x in "java.io.* java.util.* android.content.* android.net.Uri android.os.* android.database.Cursor android.view.* android.app.* android.webkit.* android.graphics.* android.content.res.*".split())
for m in re.finditer(r"^=== (\S+)\n(.*?)(?=^=== |\Z)", open("dobles.txt").read(), re.S | re.M):
    pk, cl = m[1].rsplit(".", 1); d = sys.argv[1] + "/src/" + pk.replace(".", "/"); os.makedirs(d, exist_ok=True); open(f"{d}/{cl}.java", "w").write(f"package {pk};{I}\n{m[2]}")
P
rm -rf /tmp/dobles; mkdir -p /tmp/dobles
javac -encoding UTF-8 -nowarn -d "$T/out" $(find "$T/src" ../../app/src/main/java -name '*.java') Pruebas.java 2>&1 | grep -v "^Note\|Picked" || true
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$T/out" co.hernan.lectorpdf.Pruebas
