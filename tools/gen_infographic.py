# -*- coding: utf-8 -*-
"""Infografías y capturas de la ficha de Word Cloud by TCViz (1366x768 y 1280x720, assets/) con la plantilla común de la web.

El contenido sale de docs/WEBSITE-PRODUCT-PAGE.md (la entrada de data.jsx): se corrige la ficha, no la imagen.
Las imágenes del visual son del simulador (tools/simulador/imagenes.py), que pinta el bundle real de la build de prueba
con los comentarios de la encuesta de Begudes Nord (empresa ficticia).

    node build-test.js && python tools/simulador/imagenes.py && python tools/gen_infographic.py
Salida: assets/infographic.png, infographic-pro.png (en un visual gratuito: "todo es gratis"), Screenshot_1..5.png,
y la misma serie a 1280x720 en assets/1280x720/. Los HTML intermedios van a una carpeta temporal.

Rechazo Treemap 25-11 (100.3.2.2): ninguna letra del visual por debajo de ~12 px a 1366x768 y nunca rejillas de
miniaturas. Las capturas son de 240-760 px lógicos a dpr 3 y se colocan a escala >= 1.
"""
import html, json, os, re, shutil, subprocess, sys, tempfile, time
sys.path.insert(0, r"C:\tcviz\datos\demo_rtm")
import infografias as I
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAP = os.path.join(ROOT, "tools", "simulador", "capturas")
ASSETS = os.path.join(ROOT, "assets")
md = open(os.path.join(ROOT, "docs", "WEBSITE-PRODUCT-PAGE.md"), encoding="utf-8").read()
js = re.search(r"```js\n(.*?)\n```", md, re.S).group(1).strip().rstrip(",")
r = subprocess.run(["node", "-e", "process.stdout.write(JSON.stringify(eval('(' + require('fs').readFileSync(0,'utf8') + ')')))"],
                   input=js, capture_output=True, text=True, encoding="utf-8", check=True)
P = json.loads(r.stdout)
FILTRO = json.load(open(os.path.join(CAP, "ficha_filtro.json"), encoding="utf-8"))
e = html.escape
CSS = I.CSS % {"pop": I.uri(os.path.join(I.BASE, "tema", "Poppins"))}
LOGO = I.uri(os.path.join(I.WEB, "logos", "tcviz-logo-light.svg"))
cap = lambda n: I.uri(os.path.join(CAP, n + ".png"))
TMP = tempfile.mkdtemp()
I.OUT = TMP


def render(h_html, png1x):
    """Edge puede volver antes de escribir el PNG (04-12-2026): se borra antes y se espera a que esté entero."""
    png2x = os.path.join(TMP, os.path.basename(png1x).replace(".png", "@2x.png"))
    if os.path.exists(png2x): os.remove(png2x)
    subprocess.run([I.EDGE, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=2",
                    "--allow-file-access-from-files", f"--screenshot={png2x}", "--window-size=1366,768", I.uri(h_html)],
                   capture_output=True, timeout=90)
    for _ in range(50):
        try:
            im = Image.open(png2x); im.load()
            if im.size == (2732, 1536): break
        except Exception:
            pass
        time.sleep(0.2)
    else:
        sys.exit("Edge no escribió " + png2x)
    im = im.convert("RGB")
    im.resize((1366, 768), Image.LANCZOS).save(png1x, optimize=True)
    d1280 = os.path.join(ASSETS, "1280x720"); os.makedirs(d1280, exist_ok=True)
    im.resize((1280, 720), Image.LANCZOS).save(os.path.join(d1280, os.path.basename(png1x)), optimize=True)
    print("  ", os.path.relpath(png1x, ROOT))


FREE = '<span class="pill free">Free · every feature</span>'


def cabecera(titulo, sub):
    return (f'<div class="cab"><img class="logo" src="{LOGO}"><div class="sep"></div>'
            f'<div><h1>{e(titulo)}</h1><p>{e(sub)}</p></div><div class="tier">{FREE}</div></div><div class="raya"></div>')


PIE = (f'<div class="fin"><span>tcviz.com · Power BI custom visual · {e(P["name"])}</span>'
       f'<span>Sample data: survey comments of Begudes Nord, a fictitious drinks company</span></div>')

CSS2 = """.una{position:absolute;left:24px;right:24px;top:112px;bottom:40px;display:flex;gap:16px}
.una .card{padding:14px;display:flex;align-items:center;justify-content:center;flex:1;min-width:0}
.una img{max-width:100%;max-height:100%;display:block}
.una .lado{flex:0 0 300px;flex-direction:column;align-items:flex-start;justify-content:flex-start}
.lado h2{font-size:17px;margin-bottom:8px} .lado p{font-size:13.5px;line-height:1.45;color:#444;margin-bottom:10px}
.par{position:absolute;left:24px;right:24px;top:112px;bottom:40px;display:grid;grid-template-columns:1fr 1fr;gap:16px}
.par .card{padding:12px;display:flex;flex-direction:column;min-height:0;align-items:center}
.par img{max-width:100%;max-height:520px;display:block} .par b{font-size:14px;color:#444;margin-bottom:6px;align-self:flex-start}
.par p{font-size:13px;color:#555;margin-top:8px;line-height:1.4;align-self:flex-start}
.est{position:absolute;left:24px;right:24px;top:112px;bottom:40px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px}
.est .card{padding:10px;display:flex;flex-direction:column;min-height:0}
.est img{width:100%;display:block;border-radius:3px} .est b{font-size:15px;margin-bottom:6px;color:#333}
.est p{font-size:13px;color:#555;margin-top:10px;line-height:1.4}
.tres{position:absolute;left:24px;right:24px;top:112px;bottom:40px;display:grid;grid-template-columns:1.3fr 1fr;grid-template-rows:1fr 1fr;gap:14px}
.tres .card{padding:10px;display:flex;flex-direction:column;align-items:flex-start;min-height:0;overflow:hidden}
.tres .l{grid-row:1 / span 2}
.tres b{font-size:12.5px;margin-bottom:6px;color:#555}
.com{list-style:none;align-self:stretch;margin-top:6px}.com li{font-size:15px;padding:9px 12px;border-bottom:1px solid #E6E2D8;color:#333}
.dos{position:absolute;left:24px;right:24px;top:112px;bottom:40px;display:grid;grid-template-columns:0.9fr 1.1fr;gap:16px}
.dos .card{padding:14px 16px;display:flex;flex-direction:column;min-height:0}
.dos img{max-width:100%;max-height:540px;display:block;align-self:center}
.dos h2{font-size:17px;color:#3E9C5B;margin-bottom:14px}
.dos ul{list-style:none;columns:1}
.dos li{font-size:16px;line-height:1.4;padding-left:22px;position:relative;margin-bottom:16px}
.dos li:before{content:'✓';color:#3E9C5B;position:absolute;left:0;font-weight:700}"""


def pagina(nombre, cuerpo):
    h = os.path.join(TMP, nombre + ".html")
    open(h, "w", encoding="utf-8").write(f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}{CSS2}</style></head><body>{cuerpo}</body></html>')
    return h


def una(n, titulo, sub, img, lado_h, lado_p):
    ps = "".join(f"<p>{e(x)}</p>" for x in lado_p)
    h = pagina(f"word-cloud-shot-{n}", cabecera(titulo, sub) + f"""<div class="una"><div class="card"><img src="{cap(img)}"></div>
<div class="card lado"><h2>{e(lado_h)}</h2>{ps}</div></div>""" + PIE)
    render(h, os.path.join(ASSETS, f"Screenshot_{n}.png"))


try:
    # 1. Plantilla común de la web, con la nube de sentimiento como imagen central
    shutil.copy(os.path.join(CAP, "ficha_central.png"), os.path.join(TMP, "central_99.png"))
    exp, I.EXP = I.EXP, TMP
    ficha = I.ficha(P, 99, "What do customers say?")
    I.EXP = exp
    assert "Power BI Desktop, TCViz theme" in ficha
    h1 = os.path.join(TMP, "word-cloud-infographic.html")
    open(h1, "w", encoding="utf-8").write(ficha.replace("Power BI Desktop, TCViz theme", "drawn by the visual, sentiment colours"))
    render(h1, os.path.join(ASSETS, "infographic.png"))

    # 2. Visual gratuito: la segunda infografía dice qué incluye, sin reparto Free/Pro
    todo = ["Words or free-text comments, stopwords in 8 languages detected automatically",
            "Sentiment without DAX: each word takes the average score of its comments",
            "Shapes: 6 basic shapes, 42 icons, your own text or your logo",
            "Report theme and the six TCViz collection styles, plus Bold, Monochrome and Poster",
            "38 palettes, 17 colour-blind safe; fx colour; gradients",
            "Click a word to filter every comment that contains it; bookmarks, drilldown",
            "Copy or paste format between clouds",
            "Keyboard, screen reader labels, high contrast, minimum text size",
            "Format pane and every text of the visual in 12 languages"]
    h2 = pagina("word-cloud-infographic-pro", cabecera("Every feature, no licence", "No Pro version, no watermark, no trial: the whole visual is free.") + f"""
<div class="dos"><div class="card"><h2>Aurora style, circle shape</h2><img src="{cap('ficha_libre')}"></div>
<div class="card"><h2>What you get, free</h2><ul>{"".join(f"<li>{e(x)}</li>" for x in todo)}</ul></div></div>""" + PIE)
    render(h2, os.path.join(ASSETS, "infographic-pro.png"))

    # 3. Capturas: una idea por imagen
    una(1, "What do customers say?", "Survey comments in free text, each word coloured by the average score of the comments that mention it.",
        "ficha_sentimiento", "Sentiment without DAX",
        ["Drag the comments to Text and the score to Color value, set it to Average and Color by to Sentiment.",
         "Neutral value 3.5 on a 1–5 score: green words come with praise, red ones with complaints.",
         "Stopwords are removed in the languages the visual detects: English, Spanish, Portuguese, French, German, Italian, Dutch and Polish.",
         "Size is the number of responses, so a comment repeated by many outlets weighs more."])
    h = pagina("word-cloud-shot-2", cabecera("Give the cloud a shape", "An icon or your own text as the outline, with a silhouette, a border and small repeats that fill the gaps.") + f"""
<div class="par"><div class="card"><b>A heart icon with a border — Terrace style</b><img src="{cap('ficha_icono')}">
<p>42 icons, six basic shapes, or an image from your model (Base64).</p></div>
<div class="card"><b>A speech bubble for survey comments — Classic style</b><img src="{cap('ficha_mensaje')}">
<p>Or type your own text and the words fill the letters. The small repeats are decoration: never counted or announced twice.</p></div></div>""" + PIE)
    render(h, os.path.join(ASSETS, "Screenshot_2.png"))
    h = pagina("word-cloud-shot-3", cabecera("The look of your report, in one click",
                                             "Report theme by default, and the six collection styles: Boardroom, Ledger, Editorial, Signal, Aurora and Terrace.") + f"""
<div class="est">
<div class="card"><b>Report theme</b><img src="{cap('ficha_estilo_report')}"><p>The colours of your report theme. The default.</p></div>
<div class="card"><b>Boardroom</b><img src="{cap('ficha_estilo_boardroom')}"><p>Dark navy with warm accents, for board packs.</p></div>
<div class="card"><b>Aurora</b><img src="{cap('ficha_estilo_aurora')}"><p>A deep gradient background.</p></div>
</div>""" + PIE)
    render(h, os.path.join(ASSETS, "Screenshot_3.png"))
    filas = "".join(f"<li>{e(v)}</li>" for v in FILTRO["valores"])
    h = pagina("word-cloud-shot-4", cabecera("Which comments say “late”?", "Click a word: the rest of the page shows every comment that contains it — not a sample.") + f"""
<div class="par"><div class="card"><b>Click “late”: the other words dim</b><img src="{cap('ficha_filtro')}">
<p>Ctrl+click adds words; clicking the same word again clears it; bookmarks keep the selection.</p></div>
<div class="card"><b>The filter the visual sends: the {FILTRO['comentarios']} comments that contain “late”</b><ul class="com">{filas}</ul>
<p>Up to 2,000 different comments per selection. Past that, the visual filters nothing, says so and asks you to narrow them with a slicer.</p></div></div>""" + PIE)
    render(h, os.path.join(ASSETS, "Screenshot_4.png"))
    h = pagina("word-cloud-shot-5", cabecera("Readable at any size", "The same cloud in a large, medium and small slot, the small one enlarged to read it.") + f"""
<div class="tres"><div class="card l"><b>Large · 560 × 330</b><img src="{cap('ficha_size_l')}" style="width:672px;display:block"></div>
<div class="card"><b>Medium · 360 × 215</b><img src="{cap('ficha_size_m')}" style="width:470px;display:block"></div>
<div class="card"><b>Small · 240 × 140</b><img src="{cap('ficha_size_s')}" style="width:432px;display:block"></div></div>""" + PIE)
    render(h, os.path.join(ASSETS, "Screenshot_5.png"))
finally:
    shutil.rmtree(TMP, ignore_errors=True)
print("ok")
