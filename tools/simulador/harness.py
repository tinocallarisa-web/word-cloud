# -*- coding: utf-8 -*-
"""Simulador Playwright de Word Cloud 1.2: filtro exacto por comentario en modo Text.

    node build-test.js
    python tools/simulador/harness.py

Comprueba que el clic en una palabra de texto libre filtra TODOS los comentarios que la contienen (antes, 200), el aviso
por encima del tope, Ctrl+clic, quitar el filtro, restaurar desde un marcador, el modo Words con select() y el respaldo
por identidades. Datos sintéticos generados aquí.
"""
import asyncio, io, json, os, random, sys
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FALLOS = []

STUB = r"""
window.__ev = [];
window.powerbi = { visuals: { plugins: {} }, extensibility: {} };
(function(){
 function mkId(k){ return { __k:k, getKey(){return k;}, getSelector(){return {k};}, equals(o){return !!o && o.__k===k;}, includes(o){ return !!o && o.__k===k; } }; }
 window.__calls = []; window.__sel = [];
 window.__host = {
  eventService: { renderingStarted(){ __ev.push('S'); }, renderingFinished(){ __ev.push('F'); }, renderingFailed(o,m){ __ev.push('X'); console.error('FAILED', m); } },
  createSelectionManager(){ return { select(ids, multi){ __calls.push(['select', (ids||[]).length]); window.__sel = multi ? __sel.concat(ids) : ids.slice(); return Promise.resolve(__sel); },
     clear(){ __calls.push(['clear']); window.__sel = []; return Promise.resolve(); }, getSelectionIds(){ return __sel; },
     hasSelection(){ return __sel.length > 0; }, registerOnSelectCallback(){}, showContextMenu(id){ __calls.push(['menu', id && id.getKey ? id.getKey() : null]); return Promise.resolve(); } }; },
  applyJsonFilter(f, o, p, a){ __calls.push(['filter', a, f ? f.values.length : 0, f ? f.target : null]); window.__lastFilter = f; },
  createSelectionIdBuilder(){ const k=[]; return { withCategory(c,i){ k.push(c.source.queryName+'='+c.values[i]); return this; },
     withMeasure(m){ k.push(m); return this; }, withSeries(){ return this; }, createSelectionId(){ return mkId(k.join('|')); } }; },
  createLocalizationManager(){ return { getDisplayName(k){ return k; } }; },
  tooltipService: { enabled(){ return true; }, show(o){ window.__tip = o; }, move(){}, hide(){} },
  subSelectionService: { subSelect(){}, updateRegionOutlines(){} },
  hostCapabilities: { allowInteractions: true }, locale: 'en-US',
  colorPalette: { isHighContrast: false, foreground:{value:'#252423'}, background:{value:'#FFFFFF'}, getColor(k){ return {value:'#118DFF'}; } },
  fetchMoreData(){ return false; }, persistProperties(){}, launchUrl(){}, displayWarningIcon(){}, hideWarningIcon(){},
 };
})();
"""

VOCAB = ("apple banana cherry grape lemon mango melon olive peach pear plum berry kiwi lime fig date guava papaya "
         "quince prune raisin tomato carrot celery garlic ginger onion pepper potato radish spinach squash turnip").split()


def comentarios(n=2500, objetivos=None):
    """Comentarios distintos; objetivos = {palabra: nº exacto de comentarios que la llevan}."""
    rnd = random.Random(7)
    objetivos = objetivos or {}
    vistos, out = set(), []
    i = 0
    while len(out) < n:
        base = rnd.sample(VOCAB, 5)
        extra = [w for w, k in objetivos.items() if len(out) < k]
        txt = " ".join(base + extra)
        if txt in vistos:
            continue
        vistos.add(txt); out.append(txt); i += 1
    return out


def dv_text(textos, query="C.Comment"):
    return {"metadata": {"columns": [], "objects": {}},
            "categorical": {"categories": [{"source": {"displayName": "Comment", "queryName": query, "roles": {"text": True}}, "values": textos}],
                            "values": []}}


def dv_words(words, objects=None):
    return {"metadata": {"columns": [], "objects": objects or {}},
            "categorical": {"categories": [{"source": {"displayName": "Word", "queryName": "W.Word", "roles": {"words": True}}, "values": words}],
                            "values": []}}


def check(name, ok, detail=""):
    print(f"  {'OK   ' if ok else 'FALLO'} {name}{'  — ' + detail if detail else ''}")
    if not ok: FALLOS.append(name)


async def page(browser, data, W=900, H=520, filters=None, view=0):
    drop = os.path.join(ROOT, ".tmp", "drop")
    guid = json.load(io.open(os.path.join(drop, "pbiviz.json"), encoding="utf-8"))["visual"]["guid"]
    pg = await browser.new_page(viewport={"width": W, "height": H})
    errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.set_content(f"<html><body style='margin:0'><div id='host' style='position:relative;width:{W}px;height:{H}px;overflow:hidden'></div></body></html>")
    await pg.add_script_tag(content=STUB)
    await pg.add_script_tag(path=os.path.join(drop, "visual.js"))
    await pg.evaluate("(g) => { window.__v = powerbi.visuals.plugins[g].create({ element: document.getElementById('host'), host: __host }); }", guid)
    await upd(pg, data, W, H, filters, view)
    pg.errs = errs
    return pg


async def upd(pg, data, W=900, H=520, filters=None, view=0):
    await pg.evaluate("([dv, W, H, jf, vm]) => __v.update({ dataViews: [dv], viewport: {width: W, height: H}, type: 2, operationKind: 0, viewMode: vm, jsonFilters: jf || [] })",
                      [data, W, H, filters, view])
    await pg.wait_for_timeout(700)


async def click(pg, word, ctrl=False):
    await pg.evaluate("""([w, ctrl]) => { const el = Array.from(document.querySelectorAll('text[data-word]')).find(t => t.textContent === w);
        if (!el) throw new Error('sin palabra ' + w);
        el.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: ctrl })); }""", [word, ctrl])
    await pg.wait_for_timeout(150)


async def calls(pg):
    c = await pg.evaluate("() => { const c = __calls.slice(); __calls.length = 0; return c; }")
    return c


async def selected(pg):
    return await pg.evaluate("() => Array.from(document.querySelectorAll('text[data-word]:not([data-repeat])')).filter(t => t.getAttribute('aria-selected') === 'true').map(t => t.textContent)")


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # 1) Caso confirmado el 03-12: palabra en 1.500 comentarios (antes filtraba 200)
        textos = comentarios(2500, {"delivery": 1500, "invoice": 300, "refund": 2200})
        esperado = {w: sum(1 for t in textos if w in t.split()) for w in ("delivery", "invoice", "refund")}
        pg = await page(b, dv_text(textos))
        await calls(pg)
        await click(pg, "delivery")
        c = await calls(pg)
        f = [x for x in c if x[0] == "filter"]
        check("Text: 1.500 comentarios → filtro exacto con los 1.500", len(f) == 1 and f[0][1] == 0 and f[0][2] == esperado["delivery"], str(c[:3]))
        check("Text: sin select() junto al filtro", not any(x[0] == "select" for x in c), str(c))
        check("Text: objetivo tabla.columna", f and f[0][3] == {"table": "C", "column": "Comment"}, str(f[:1]))
        vals = await pg.evaluate("() => __lastFilter.values")
        check("Text: todos los valores contienen la palabra", all("delivery" in v.split() for v in vals) and len(set(vals)) == len(vals))
        check("Text: la palabra se pinta seleccionada", await selected(pg) == ["delivery"], str(await selected(pg)))

        # 2) Ctrl+clic: unión
        await click(pg, "invoice", ctrl=True)
        c = await calls(pg); f = [x for x in c if x[0] == "filter"]
        union = sum(1 for t in textos if "delivery" in t.split() or "invoice" in t.split())
        check("Ctrl+clic: unión de comentarios", f and f[-1][2] == union, f"{f} esperado {union}")
        check("Ctrl+clic: dos palabras seleccionadas", sorted(await selected(pg)) == ["delivery", "invoice"])

        # 3) Clic normal en una de las dos: queda solo esa
        await click(pg, "invoice")
        c = await calls(pg); f = [x for x in c if x[0] == "filter"]
        check("Clic normal en una seleccionada de varias: queda sola", f and f[-1][2] == esperado["invoice"] and await selected(pg) == ["invoice"], str(f))

        # 4) Clic otra vez: quita el filtro
        await click(pg, "invoice")
        c = await calls(pg)
        check("Segundo clic: quita el filtro (remove)", any(x[0] == "filter" and x[1] == 1 for x in c) and await selected(pg) == [], str(c))

        # 5) Por encima del tope: aviso y nada filtrado
        await click(pg, "refund")
        c = await calls(pg)
        aviso = await pg.evaluate("() => (document.querySelector('.tcwc-notice') || {}).textContent || ''")
        check("Más de 2.000: no filtra ni selecciona", not any(x[0] in ("filter", "select") for x in c), str(c))
        check("Más de 2.000: aviso con la cifra", "2,200" in aviso and "2,000" in aviso, aviso[:120])

        # 6) Fondo: limpia
        await click(pg, "delivery"); await calls(pg)
        await pg.evaluate("() => document.querySelector('svg').dispatchEvent(new MouseEvent('click', { bubbles: true }))")
        await pg.wait_for_timeout(150)
        c = await calls(pg)
        check("Clic en el fondo: quita el filtro", any(x[0] == "filter" and x[1] == 1 for x in c) and await selected(pg) == [], str(c))

        # 7) Menú contextual en una palabra de varios comentarios: sin identidad
        await pg.evaluate("() => { const el = Array.from(document.querySelectorAll('text[data-word]')).find(t => t.textContent === 'delivery'); el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); }")
        c = await calls(pg)
        check("Menú contextual sin identidad de una sola fila", c and c[-1] == ["menu", None], str(c))
        print("  errores:", pg.errs[:3]) if pg.errs else None
        check("Text: sin errores de consola", not pg.errs, str(pg.errs[:2]))
        ev = await pg.evaluate("() => __ev.join('')")
        check("Eventos de render 1:1", ev.count("S") == ev.count("F") and "X" not in ev, ev)
        await pg.close()

        # 8) Marcador: llega el filtro de 'invoice' desde fuera → se pinta 'invoice'
        vals_inv = [t for t in textos if "invoice" in t.split()]
        jf = [{"$schema": "https://powerbi.com/product/schema#basic", "filterType": 1, "target": {"table": "C", "column": "Comment"}, "operator": "In", "values": vals_inv}]
        pg = await page(b, dv_text(textos), filters=jf)
        check("Marcador: restaura la palabra del filtro", await selected(pg) == ["invoice"], str(await selected(pg)))
        await upd(pg, dv_text(textos), filters=[])
        check("Filtro borrado desde fuera: nada seleccionado", await selected(pg) == [])
        await pg.close()

        # 9) Respaldo sin objetivo tabla.columna: identidades de todas las filas, tope 1.000
        pg = await page(b, dv_text(textos, query="Comment"))
        await calls(pg)
        await click(pg, "invoice")
        c = await calls(pg)
        check("Respaldo: select() con todas las filas (≤1.000)", any(x == ["select", esperado["invoice"]] for x in c) and not any(x[0] == "filter" and x[1] == 0 for x in c), str(c))
        await click(pg, "delivery")
        c = await calls(pg)
        check("Respaldo: más de 1.000 → aviso, sin select()", not any(x[0] == "select" for x in c), str(c))
        await pg.close()

        # 10) Modo Words: select() de siempre, sin filtro
        pg = await page(b, dv_words(["North", "South", "East", "West", "north"]))
        await calls(pg)
        await click(pg, "North")
        c = await calls(pg)
        check("Words: select() con las filas de la palabra, sin filtro", any(x[0] == "select" for x in c) and not any(x[0] == "filter" for x in c), str(c))
        check("Words: sin errores", not pg.errs, str(pg.errs[:2]))
        await pg.close()

        # ── 1.2: estilos, pt, accesibilidad, copiar formato, idiomas ──
        PAL = ["Ventas", "Clientes", "Entrega", "Factura", "Calidad", "Precio", "Servicio", "Soporte", "Pedido", "Almacén",
               "Ruta", "Stock", "Margen", "Bulto", "Camión", "Tienda", "Bar", "Hotel", "Restaurante", "Distribuidor"]
        os.makedirs(os.path.join(ROOT, "tools", "simulador", "capturas"), exist_ok=True)
        for st in ["report", "clean", "boardroom", "ledger", "editorial", "signal", "aurora", "terrace", "bold", "mono", "poster"]:
            pg = await page(b, dv_words(PAL, {"style": {"template": st}}), W=520, H=300)
            await pg.screenshot(path=os.path.join(ROOT, "tools", "simulador", "capturas", f"estilo_{st}.png"))
            fill = await pg.evaluate("() => document.querySelector('rect[data-bg]').getAttribute('fill')")
            if st == "aurora": check("Aurora: fondo degradado", fill == "url(#tcwc-bg)", fill)
            if st == "boardroom": check("Boardroom: fondo #16263D", fill.upper() == "#16263D", fill)
            if st == "report":
                cols = await pg.evaluate("() => Array.from(document.querySelectorAll('text[data-word]')).map(t => t.getAttribute('fill'))")
                check("Report theme por defecto en el estilo report: colores del tema", set(cols) == {"#118DFF"}, str(set(cols)))
            check(f"estilo {st}: sin errores", not pg.errs, str(pg.errs[:2]))
            await pg.close()
        # Por defecto (sin estilo guardado) = Report theme
        pg = await page(b, dv_words(PAL), W=520, H=300)
        cols = await pg.evaluate("() => Array.from(document.querySelectorAll('text[data-word]')).map(t => t.getAttribute('fill'))")
        check("Sin estilo guardado: Report theme", set(cols) == {"#118DFF"}, str(set(cols)))
        await pg.close()
        # pt: 48 pt = 64 px como tope; mínimo de Accesibilidad 12 pt = 16 px
        pg = await page(b, dv_words(PAL, {"style": {"template": "clean"}}), W=1200, H=900)
        sizes = await pg.evaluate("() => Array.from(document.querySelectorAll('text[data-word]')).map(t => +t.getAttribute('font-size'))")
        check("pt: la mayor palabra no pasa de 48 pt (64 px)", max(sizes) <= 64.01 and max(sizes) > 50, str(max(sizes)))
        await pg.close()
        PESOS = PAL + PAL[:3] * 30      # tres palabras pesan 31 y el resto 1: hay palabras pequeñas
        pg = await page(b, dv_words(PESOS, {"style": {"template": "clean"}}), W=1200, H=900)
        sizes = await pg.evaluate("() => Array.from(document.querySelectorAll('text[data-word]:not([data-repeat])')).map(t => +t.getAttribute('font-size'))")
        check("Sin mínimo: hay palabras de menos de 16 px", min(sizes) < 15, str(min(sizes)))
        await pg.close()
        pg = await page(b, dv_words(PESOS, {"style": {"template": "clean"}, "accessibility": {"minTextSize": 12}}), W=1200, H=900)
        sizes = await pg.evaluate("() => Array.from(document.querySelectorAll('text[data-word]:not([data-repeat])')).map(t => +t.getAttribute('font-size'))")
        check("Accesibilidad: ninguna palabra bajo 12 pt (16 px)", min(sizes) >= 15.99, str(min(sizes)))
        await pg.close()
        # Alto contraste forzado
        pg = await page(b, dv_words(PAL, {"accessibility": {"highContrast": "on"}}), W=520, H=300)
        cols = await pg.evaluate("() => Array.from(document.querySelectorAll('text[data-word]')).map(t => t.getAttribute('fill'))")
        check("Alto contraste On: palabras en negro", set(cols) == {"#000000"}, str(set(cols)))
        await pg.close()
        # Panel: tarjeta Accesibilidad e idiomas nuevos
        pg = await page(b, dv_words(PAL), W=520, H=300)
        cards = await pg.evaluate("() => __v.getFormattingModel().cards.map(c => c.uid)")
        check("Panel: tarjeta Accessibility", "accessibility_card" in cards, str(cards))
        sl = await pg.evaluate("() => __v.getFormattingModel().cards.find(c => c.uid === 'freeText_card').groups[0].slices.map(s => s.uid)")
        check("Panel: neerlandés y polaco", "freeText_langNl" in sl and "freeText_langPl" in sl)
        await pg.close()
        # Copiar formato: solo editando y con copyFormat
        pg = await page(b, dv_words(PAL, {"style": {"copyFormat": True}}), W=700, H=420, view=1)
        n = await pg.evaluate("() => document.querySelectorAll('#host textarea').length")
        check("Copiar formato: panel al editar", n >= 1, str(n))
        await pg.screenshot(path=os.path.join(ROOT, "tools", "simulador", "capturas", "copiar_formato.png"))
        await pg.close()
        pg = await page(b, dv_words(PAL, {"style": {"copyFormat": True}}), W=700, H=420, view=0)
        n = await pg.evaluate("() => document.querySelectorAll('#host textarea').length")
        check("Copiar formato: nada en lectura", n == 0, str(n))
        await pg.close()
        # Neerlandés: las palabras vacías no salen
        nl = ["de klant is niet tevreden met de levering van het pakket"] * 3 + ["de levering was te laat en het pakket was kapot"] * 3
        pg = await page(b, dv_text([t + " " + str(i) for i, t in enumerate(nl)], query="C.Comment"), W=520, H=300)
        ws = await pg.evaluate("() => Array.from(document.querySelectorAll('text[data-word]:not([data-repeat])')).map(t => t.textContent.toLowerCase())")
        check("Neerlandés detectado: sin 'het', 'niet', 'was'", not ({"het", "niet", "was", "met"} & set(ws)) and "levering" in ws, str(ws[:12]))
        await pg.close()
        await b.close()
    print("\nFALLOS:", FALLOS if FALLOS else "ninguno")
    sys.exit(1 if FALLOS else 0)


asyncio.run(main())
