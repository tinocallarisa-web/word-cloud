# -*- coding: utf-8 -*-
"""Capturas del visual para las imágenes de la ficha (AppSource y web), con el bundle real de la build de prueba.

    node build-test.js && python tools/simulador/imagenes.py  →  tools/simulador/capturas/ficha_*.png
    python tools/gen_infographic.py                            →  assets/infographic*.png, Screenshot_1..5.png

Datos: la encuesta a puntos de venta de Begudes Nord (empresa ficticia), datos/demo_rtm/csv_en/fact_survey.csv: los
comentarios abiertos, agrupados como los entrega Power BI (un comentario distinto por fila), con Size = número de
respuestas y Color value = media de la puntuación del punto de venta en esa oleada (1 a 5; neutro 3,5, la mediana).
Paleta del tema: dataColors del tema TCViz, como en el resto de capturas de la cartera.
Rechazo Treemap 25-11 (100.3.2.2): se captura a tamaño de informe con dpr 3 y se coloca ampliado en la plantilla.
"""
import asyncio, collections, csv, io, json, os, sys
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(HERE, "capturas")
DROP = os.path.join(ROOT, ".tmp", "drop")
SURVEY = r"C:\tcviz\datos\demo_rtm\csv_en\fact_survey.csv"
PAL = ['#2B6CB0', '#3E9C5B', '#D9A21B', '#C0392B', '#7A5FA8', '#5B9BD5', '#8BBF6A', '#E3B85A', '#6B6A63', '#A9C4E2', '#B5DABE', '#F0D9A0']

# Stub del harness (selección, filtro, servicios) con la paleta del tema TCViz en lugar de un color fijo
_src = io.open(os.path.join(HERE, "harness.py"), encoding="utf-8").read()
STUB = _src.split('STUB = r"""', 1)[1].split('"""', 1)[0]
STUB = STUB.replace("getColor(k){ return {value:'#118DFF'}; }",
                    "getColor(k){ window.__pk = window.__pk || {}; if (!(k in __pk)) __pk[k] = Object.keys(__pk).length; return {value: window.__PAL[__pk[k] % window.__PAL.length]}; }")
assert "__PAL" in STUB


def encuesta():
    rows = list(csv.DictReader(open(SURVEY, encoding="utf-8-sig")))
    nota = collections.defaultdict(list)
    for r in rows:
        if r["question"] != "Comment" and r["score"]:
            nota[(r["outlet_id"], r["wave"])].append(float(r["score"]))
    n, s = collections.Counter(), collections.defaultdict(list)
    for r in rows:
        if r["question"] == "Comment" and r["response"].strip():
            t = r["response"].strip()
            n[t] += 1
            k = (r["outlet_id"], r["wave"])
            if nota[k]: s[t].append(sum(nota[k]) / len(nota[k]))
    textos = sorted(n)
    return textos, [n[t] for t in textos], [round(sum(s[t]) / len(s[t]), 2) if s[t] else 3 for t in textos]


TEXTOS, CUENTA, NOTA = encuesta()


def dv(objects=None, color=True):
    vals = [{"source": {"displayName": "Responses", "queryName": "Count(S.outlet_id)", "roles": {"size": True}}, "values": CUENTA}]
    if color:
        vals.append({"source": {"displayName": "Score", "queryName": "Avg(S.score)", "roles": {"colorBy": True}}, "values": NOTA})
    return {"metadata": {"columns": [], "objects": objects or {}},
            "categorical": {"categories": [{"source": {"displayName": "Comment", "queryName": "S.Comment", "roles": {"text": True}}, "values": TEXTOS}],
                            "values": vals}}


SENT = {"colors": {"mode": "sentiment", "neutral": 3.5}, "words": {"maxFont": 72}}


async def shot(b, name, d, W, H, dpr=3, click=None):
    guid = json.load(io.open(os.path.join(DROP, "pbiviz.json"), encoding="utf-8"))["visual"]["guid"]
    pg = await b.new_page(viewport={"width": W, "height": H}, device_scale_factor=dpr)
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.set_content(f"<html><body style='margin:0;background:#FFFFFF'><div id='host' style='position:relative;width:{W}px;height:{H}px;overflow:hidden'></div></body></html>")
    await pg.add_script_tag(content=f"window.__PAL = {json.dumps(PAL)};" + STUB)
    await pg.add_script_tag(path=os.path.join(DROP, "visual.js"))
    await pg.evaluate("(g) => { window.__v = powerbi.visuals.plugins[g].create({ element: document.getElementById('host'), host: __host }); }", guid)
    await pg.evaluate("([dv, W, H]) => __v.update({ dataViews: [dv], viewport: {width: W, height: H}, type: 2, operationKind: 0, viewMode: 0, jsonFilters: [] })", [d, W, H])
    await pg.wait_for_timeout(900)
    nfil = None
    if click:
        await pg.evaluate("(w) => { const el = Array.from(document.querySelectorAll('text[data-word]')).find(t => t.textContent === w); el.dispatchEvent(new MouseEvent('click', { bubbles: true })); }", click)
        await pg.wait_for_timeout(300)
        nfil = await pg.evaluate("() => window.__lastFilter ? window.__lastFilter.values : []")
    path = os.path.join(OUT, name + ".png")
    if os.path.exists(path): os.remove(path)
    await pg.screenshot(path=path)
    info = await pg.evaluate("() => { const t = Array.from(document.querySelectorAll('text[data-word]:not([data-repeat])')); return [t.length, Math.min(...t.map(x => +x.getAttribute('font-size')))]; }")
    ev = await pg.evaluate("() => __ev.join('')")
    await pg.close()
    print(f"  {name}.png {W}x{H}  palabras {info[0]}, letra mínima {info[1]:.1f}px, eventos {ev}" + (f", filtro {len(nfil)} comentarios" if click else "") + (f"  ERRORES {errs[:2]}" if errs else ""))
    if errs or "X" in ev: sys.exit("fallo en " + name)
    return nfil


async def main():
    os.makedirs(OUT, exist_ok=True)
    print(f"  {len(TEXTOS)} comentarios distintos, {sum(CUENTA)} respuestas")
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await shot(b, "ficha_central", dv(SENT), 640, 300)
        await shot(b, "ficha_sentimiento", dv(SENT), 700, 430)
        await shot(b, "ficha_icono", dv({"style": {"template": "terrace"}, "layout": {"shape": "icon", "icon": "heart", "outline": True}}, color=False), 440, 400)
        await shot(b, "ficha_mensaje", dv({"style": {"template": "clean"}, "layout": {"shape": "icon", "icon": "message", "outline": True}}, color=False), 440, 400)
        for st in ["report", "boardroom", "aurora"]:
            await shot(b, "ficha_estilo_" + st, dv({"style": {"template": st}}, color=False), 400, 440)
        n = await shot(b, "ficha_filtro", dv({"style": {"template": "clean"}, "words": {"maxFont": 72, "minFont": 16}}, color=False), 600, 440, click="late")
        io.open(os.path.join(OUT, "ficha_filtro.json"), "w", encoding="utf-8").write(json.dumps({"palabra": "late", "comentarios": len(n), "valores": sorted(n)}, ensure_ascii=False))
        for nm, (w, h) in {"l": (560, 330), "m": (360, 215), "s": (240, 140)}.items():
            await shot(b, "ficha_size_" + nm, dv(SENT), w, h)
        await shot(b, "ficha_libre", dv({"style": {"template": "aurora"}, "layout": {"shape": "circle"}}, color=False), 520, 400)
        await b.close()

asyncio.run(main())
