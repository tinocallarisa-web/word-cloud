"use strict";

import powerbi from "powerbi-visuals-api";
import { valueFormatter } from "powerbi-visuals-utils-formattingutils";
import { dataViewWildcard } from "powerbi-visuals-utils-dataviewutils";
import {
    HtmlSubSelectableClass, HtmlSubSelectionHelper, SubSelectableDisplayNameAttribute,
    SubSelectableObjectNameAttribute, SubSelectableTypeAttribute,
} from "powerbi-visuals-utils-onobjectutils";
import { CloudLayout, LayoutWord, PlacedWord, ShapeMask, ShapeSpec } from "./layout";
import { tokenize, detectLanguages } from "./text";
import { ICONS } from "./icons";
import { PALETTES, paletteById, ramp, hashIndex } from "./palettes";
import { STRINGS } from "./strings";
import { LANDING_ICON } from "./landingIcon";
import { FONT_STACK, fontStack, ptToPx, TEXT_DEFAULTS } from "./comun/tipografia";
import { EspecificacionFormato, PanelFormato, PropiedadFormato, cambiosFormato, crearPanelFormato } from "./comun/plantilla";

const URL_GUIDE = "https://tinocallarisa-web.github.io/word-cloud/support.html";
const URL_PRODUCT = "https://tcviz.com/product/word-cloud/?ref=visual-wordcloud";
const URL_VIDEO = "https://www.youtube.com/watch?v=CiEDU32DSj4";

import VisualConstructorOptions = powerbi.extensibility.visual.VisualConstructorOptions;
import VisualUpdateOptions = powerbi.extensibility.visual.VisualUpdateOptions;
import IVisual = powerbi.extensibility.visual.IVisual;
import IVisualHost = powerbi.extensibility.visual.IVisualHost;
import ISelectionId = powerbi.visuals.ISelectionId;
import ISelectionManager = powerbi.extensibility.ISelectionManager;
import DataView = powerbi.DataView;

const SVG = "http://www.w3.org/2000/svg";
// 1.2: en modo Text una palabra cubre muchos comentarios. Antes se pasaban por select() las primeras 200 filas y el
// resto del informe quedaba filtrado a medias sin avisar (confirmado 03-12: palabra en 1.500 comentarios, pasaban 200).
// Ahora un BasicFilter con el texto exacto de esos comentarios: escalares, el mismo mecanismo que un segmentador, y
// exacto. Histogram/Pareto miden 10.000 valores con claves enteras; un comentario pesa mucho más por valor, así que el
// tope es prudente. Por encima no se filtra una parte: se avisa y no se hace nada (una respuesta parcial sería falsa).
const MAX_FILTER_VALUES = 2000;
// Respaldo por identidades (columna sin objetivo tabla.columna): select() se cuelga con miles (Donut, 25-11).
const MAX_SELECT_IDS = 1000;

// ─── Ajustes ──────────────────────────────────────────────────────────────────

interface Settings {
    template: string; guide: boolean;
    maxWords: number; minFont: number; maxFont: number; scale: string;
    fontFamily: string; bold: boolean; italic: boolean; underline: boolean; padding: number; lowerCase: boolean; fit: boolean;
    autoLang: boolean; langEn: boolean; langEs: boolean; langPt: boolean; langFr: boolean; langDe: boolean; langIt: boolean;
    langNl: boolean; langPl: boolean;
    minLength: number; exclude: string; bigrams: boolean;
    orientation: string; verticalShare: number; fromAngle: number; toAngle: number; steps: number;
    shape: string; icon: string; shapeText: string;
    silhouette: boolean; silhouetteColor: string; silhouetteOpacity: number;
    outline: boolean; outlineColor: string; outlineWidth: number;
    fillShape: boolean; fillMinFont: number; stretch: boolean;
    jitter: number; seed: number; animate: boolean;
    colorMode: string; palette: string; wordColor: string; lowColor: string; highColor: string; background: string; neutral: number;
    /** 1.2: fondo degradado del estilo Aurora (solo si el usuario no ha puesto fondo). */
    bgGrad: [string, string, string] | null;
    /** 1.2: tarjeta Accesibilidad. minTextSize en pt. */
    hcMode: string; focusColor: string; focusWidth: number; minTextSize: number;
}

const DEFAULTS: Settings = {
    // 1.2: Report theme por defecto (norma de la cartera, 04-11-2026). Tamaños en pt, como los nativos: 8 pt y 48 pt
    // son los 10 px y 64 px de la 1.1 (48 pt = 64 px exactos; 8 pt ≈ 10,7 px).
    template: "report", guide: true,
    maxWords: 150, minFont: 8, maxFont: 48, scale: "sqrt",
    fontFamily: FONT_STACK, bold: false, italic: false, underline: false, padding: 2, lowerCase: false, fit: true,
    autoLang: true, langEn: true, langEs: false, langPt: false, langFr: false, langDe: false, langIt: false, langNl: false, langPl: false,
    minLength: 3, exclude: "", bigrams: false,
    orientation: "horizontal", verticalShare: 30, fromAngle: -45, toAngle: 45, steps: 3,
    shape: "rectangle", icon: "heart", shapeText: "TCViz",
    silhouette: true, silhouetteColor: "", silhouetteOpacity: 12,
    outline: false, outlineColor: "", outlineWidth: 2,
    fillShape: true, fillMinFont: 5, stretch: false,
    jitter: 15, seed: 7, animate: true,
    colorMode: "palette", palette: "tcviz", wordColor: "#2B6CB0", lowColor: "#9DB8D9", highColor: "#1F4E80", background: "", neutral: 0,
    bgGrad: null,
    hcMode: "auto", focusColor: "#1A73E8", focusWidth: 2, minTextSize: TEXT_DEFAULTS.minText,
};

/**
 * Plantillas: un punto de partida. Solo rellenan lo que el usuario no ha tocado: cualquier
 * ajuste escrito a mano (presente en metadata.objects) gana a la plantilla.
 */
const TEMPLATES: Record<string, Partial<Settings>> = {
    none: {},
    // 1.2: los estilos de la colección. Report theme toma los colores del tema del informe; Classic es el aspecto de
    // siempre de Word Cloud (antes "Clean"); los seis estilos, los mismos que en el resto de visuales TCViz, gratis.
    report: { colorMode: "theme" },
    clean: {},
    boardroom: { colorMode: "palette", palette: "boardroom", background: "#16263D" },
    ledger: { colorMode: "palette", palette: "ledger", background: "#FBF8EF", fontFamily: "Georgia, serif" },
    // Editorial pasa al de la colección (antes: Georgia con degradado de grises por tamaño).
    editorial: { colorMode: "palette", palette: "editorial", background: "#FFFFFF", fontFamily: "Georgia, serif" },
    signal: { colorMode: "palette", palette: "signal", background: "#FFFFFF" },
    aurora: { colorMode: "palette", palette: "aurora", background: "#10395E", bgGrad: ["#1B1147", "#10395E", "#0B5A5E"] },
    terrace: { colorMode: "palette", palette: "terrace", background: "#FBF5EC" },
    // Propias de Word Cloud.
    bold: { bold: true, orientation: "mixed", verticalShare: 25, padding: 1, maxFont: 60, scale: "linear", jitter: 25, palette: "vivid" },
    mono: { colorMode: "single", wordColor: "#3D3929", bold: true, padding: 2 },
    poster: { bold: true, shape: "icon", icon: "heart", outline: true, outlineWidth: 3, orientation: "mixed", verticalShare: 25, padding: 1, maxFont: 72, scale: "linear", palette: "sunset", fontFamily: "'Segoe UI Black', wf_segoe-ui_bold, helvetica, arial, sans-serif" },
};

type Objects = powerbi.DataViewObjects | undefined;

function readSettings(objects: Objects): Settings {
    const tplName = (objects?.["style"]?.["template"] as string) || DEFAULTS.template;
    const tpl = TEMPLATES[tplName] || {};
    const pick = <K extends keyof Settings>(obj: string, prop: string, key: K): Settings[K] => {
        const raw = objects?.[obj]?.[prop];
        if (raw !== undefined && raw !== null) {
            if (typeof raw === "object" && (raw as any).solid) return (raw as any).solid.color as Settings[K];
            return raw as Settings[K];
        }
        return (tpl[key] !== undefined ? tpl[key] : DEFAULTS[key]) as Settings[K];
    };
    return {
        template: tplName,
        guide: objects?.["style"]?.["guide"] !== false,
        maxWords: pick("words", "maxWords", "maxWords"), minFont: pick("words", "minFont", "minFont"),
        maxFont: pick("words", "maxFont", "maxFont"), scale: pick("words", "scale", "scale"),
        fontFamily: pick("words", "fontFamily", "fontFamily"), bold: pick("words", "bold", "bold"),
        italic: pick("words", "italic", "italic"), underline: pick("words", "underline", "underline"),
        padding: pick("words", "padding", "padding"), lowerCase: pick("words", "lowerCase", "lowerCase"), fit: pick("words", "fit", "fit"),
        autoLang: pick("freeText", "autoLang", "autoLang"), langEn: pick("freeText", "langEn", "langEn"), langEs: pick("freeText", "langEs", "langEs"), langPt: pick("freeText", "langPt", "langPt"),
        langFr: pick("freeText", "langFr", "langFr"), langDe: pick("freeText", "langDe", "langDe"), langIt: pick("freeText", "langIt", "langIt"),
        minLength: pick("freeText", "minLength", "minLength"), exclude: pick("freeText", "exclude", "exclude"), bigrams: pick("freeText", "bigrams", "bigrams"),
        orientation: pick("orientation", "mode", "orientation"), verticalShare: pick("orientation", "verticalShare", "verticalShare"),
        fromAngle: pick("orientation", "fromAngle", "fromAngle"), toAngle: pick("orientation", "toAngle", "toAngle"), steps: pick("orientation", "steps", "steps"),
        shape: pick("layout", "shape", "shape"), icon: pick("layout", "icon", "icon"), shapeText: pick("layout", "shapeText", "shapeText"),
        silhouette: pick("layout", "silhouette", "silhouette"), silhouetteColor: pick("layout", "silhouetteColor", "silhouetteColor"),
        silhouetteOpacity: pick("layout", "silhouetteOpacity", "silhouetteOpacity"),
        outline: pick("layout", "outline", "outline"), outlineColor: pick("layout", "outlineColor", "outlineColor"),
        outlineWidth: pick("layout", "outlineWidth", "outlineWidth"),
        fillShape: pick("layout", "fillShape", "fillShape"), fillMinFont: pick("layout", "fillMinFont", "fillMinFont"),
        stretch: pick("layout", "stretch", "stretch"),
        jitter: pick("layout", "jitter", "jitter"), seed: pick("layout", "seed", "seed"), animate: pick("layout", "animate", "animate"),
        langNl: pick("freeText", "langNl", "langNl"), langPl: pick("freeText", "langPl", "langPl"),
        bgGrad: (objects?.["colors"]?.["background"] ? null : (tpl.bgGrad ?? null)) as Settings["bgGrad"],
        hcMode: pick("accessibility", "highContrast", "hcMode") === "on" ? "on" : "auto",
        focusColor: pick("accessibility", "focusColor", "focusColor"),
        focusWidth: clamp(Number(pick("accessibility", "focusWidth", "focusWidth")), 1, 6),
        minTextSize: clamp(Number(pick("accessibility", "minTextSize", "minTextSize")), 5, 24),
        colorMode: pick("colors", "mode", "colorMode"), palette: pick("colors", "palette", "palette"), wordColor: pick("colors", "wordColor", "wordColor"),
        lowColor: pick("colors", "lowColor", "lowColor"), highColor: pick("colors", "highColor", "highColor"), background: pick("colors", "background", "background"), neutral: pick("colors", "neutral", "neutral"),
    };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));

// ─── Modelo de datos ──────────────────────────────────────────────────────────

interface WordDatum {
    key: string;
    text: string;
    weight: number;
    colorValue: number | null;
    rows: number[];                    // filas de la categoría (1 en modo palabras; n en texto libre)
    fmt?: string;                      // formato dinámico del peso (general.formatString de la fila)
    ids: ISelectionId[];
    highlighted: boolean;              // false = otro visual lo ha dejado fuera del resaltado
    ruleColor: string | null;          // color de la regla fx, si la hay
    tooltipExtras: { name: string; value: string }[];
}

// ─── Visual ───────────────────────────────────────────────────────────────────

export class Visual implements IVisual {
    private host: IVisualHost;
    private root: HTMLDivElement;
    private svg: SVGSVGElement;
    private layout: CloudLayout;
    private selectionManager: ISelectionManager;
    private events: powerbi.extensibility.IVisualEventService;
    private loc: powerbi.extensibility.ILocalizationManager;
    private settings: Settings = DEFAULTS;
    private words: WordDatum[] = [];
    private placed: PlacedWord[] = [];
    private lastKey = "";                 // datos + ajustes de la última nube: si no cambia, no se re-anima
    private focusIndex = 0;
    private keyboardNav = false;
    private updateToken = 0;
    private images = new Map<string, Promise<HTMLImageElement | null>>();
    private maskCache: { key: string; mask: ShapeMask | null; hi: ShapeMask | null } | null = null;
    private dropped = 0;
    /** Formato desde el lienzo (on-object): el clic selecciona qué formatear, no filtra datos. */
    public visualOnObjectFormatting: powerbi.extensibility.visual.VisualOnObjectFormatting;
    private subSelectionHelper: HtmlSubSelectionHelper;
    private formatMode = false;
    /** Filas por bloques: Power BI entrega 30.000 cada vez; el visual pide las siguientes. */
    private lastFetchCount = 0;
    private fetchRounds = 0;
    private truncatedAt = 0;
    private readonly MAX_FETCH_ROUNDS = 60;
    private hasHighlights = false;
    /** 1.2, modo Text: palabras que forman el filtro propio y su firma, para no esperar a Power BI al repintar. */
    private selKeys = new Set<string>();
    private filterApplied = false;
    private ownFilter: { sig: string; at: number } | null = null;
    private textTarget: any = null;
    private textCat: powerbi.DataViewCategoryColumn | null = null;
    private idOfRow: ((i: number) => ISelectionId) | null = null;
    private isTextMode = false;
    private lastOptions: VisualUpdateOptions | null = null;
    private editing = false;
    /** Pozos con campo, para los consejos de configuración. */
    private fields = { words: false, text: false, size: false, color: false, tips: false };

    constructor(options: VisualConstructorOptions) {
        this.host = options.host;
        this.events = options.host.eventService;
        this.loc = options.host.createLocalizationManager();
        this.selectionManager = options.host.createSelectionManager();
        this.root = document.createElement("div");
        this.root.className = "tcwc";
        this.root.style.cssText = "position:absolute;inset:0;overflow:hidden;";
        options.element.appendChild(this.root);
        this.svg = document.createElementNS(SVG, "svg") as SVGSVGElement;
        this.svg.setAttribute("role", "listbox");
        this.svg.setAttribute("aria-multiselectable", "true");
        this.root.appendChild(this.svg);
        this.layout = new CloudLayout(document);
        this.injectStyles();

        this.subSelectionHelper = HtmlSubSelectionHelper.createHtmlSubselectionHelper({
            hostElement: options.element,
            subSelectionService: options.host.subSelectionService,
            selectionIdCallback: () => undefined,
        });
        this.visualOnObjectFormatting = {
            getSubSelectionStyles: (subs) => this.getSubSelectionStyles(subs),
            getSubSelectionShortcuts: (subs) => this.getSubSelectionShortcuts(subs),
            getSubSelectables: (filter) => this.subSelectionHelper.getAllSubSelectables(filter),
        };

        // Clic en el fondo: limpiar selección. Menú contextual también en vacío.
        this.svg.addEventListener("click", (e) => {
            // Cualquier sitio que no sea una palabra (fondo, silueta, borde) limpia, como en los visuales nativos.
            if (!(e.target as Element).closest?.("[data-word]")) {
                if (!this.canInteract || this.formatMode) return;
                this.clearAll();
            }
        });
        this.svg.addEventListener("contextmenu", (e) => {
            if ((e.target as Element).closest?.("[data-word]")) return;
            e.preventDefault();
            if (!this.canInteract) return;
            this.selectionManager.showContextMenu({} as ISelectionId, { x: e.clientX, y: e.clientY });
        });
        // Marcadores y selección hecha desde fuera (sync de selección): repintar.
        this.selectionManager.registerOnSelectCallback(() => this.paintSelection());
    }

    /** Paleta del host; con Accesibilidad → Alto contraste "On", una de alto contraste aunque Windows no la tenga. */
    private pal(): any {
        const p: any = this.host.colorPalette;
        if (p?.isHighContrast || this.settings.hcMode !== "on") return p;
        return Object.assign(Object.create(p), {
            isHighContrast: true, foreground: { value: "#000000" }, background: { value: "#FFFFFF" },
            foregroundSelected: { value: "#000000" }, foregroundNeutralSecondary: { value: "#000000" }, hyperlink: { value: "#000000" },
        });
    }

    private get canInteract(): boolean {
        const h = this.host as any;
        return (h?.hostCapabilities?.allowInteractions ?? h?.allowInteractions) !== false;
    }

    /** Texto por clave: primero la tabla del bundle (Desktop solo traduce con getDisplayName las claves de capabilities). */
    private t(key: string, fallback: string): string {
        const loc = String(this.host?.locale || "");
        const tabla = STRINGS[loc] || STRINGS[Object.keys(STRINGS).find(l => l.slice(0, 2) === loc.slice(0, 2)) || ""];
        if (tabla && tabla[key]) return tabla[key];
        try { const v = this.loc.getDisplayName(key); return v && v !== key ? v : fallback; } catch { return fallback; }
    }

    private injectStyles(): void {
        const ID = "tcwc-styles";
        if (document.getElementById(ID)) return;
        const st = document.createElement("style");
        st.id = ID;
        st.textContent = [
            ".tcwc text[data-word]{cursor:pointer;outline:none}",
            ".tcwc text[data-word]:focus-visible{paint-order:stroke;stroke:var(--tcwc-focus,#1A73E8);stroke-width:calc(var(--tcwc-focus-w,2px) + 1px);stroke-linejoin:round}",
            ".tcwc .tcwc-in{transition:opacity .45s ease, transform .45s cubic-bezier(.2,.8,.2,1)}",
            "@media (prefers-reduced-motion: reduce){.tcwc .tcwc-in{transition:none!important}}",
            // Pantalla de inicio de la serie (1.1)
            ".tcwc-landing{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;gap:16px;padding:22px 28px;box-sizing:border-box;overflow:hidden;color:#605E5C;font-family:'Segoe UI',wf_segoe-ui_normal,helvetica,arial,sans-serif}",
            ".tcwc-landing .cl-head{display:flex;gap:12px;align-items:center}",
            ".tcwc-landing .cl-icon{width:44px;height:44px;border-radius:9px;flex-shrink:0}",
            ".tcwc-landing .cl-title{font-size:20px;font-weight:600;color:#252423}",
            ".tcwc-landing .cl-tag{font-size:14px;margin-top:2px}",
            ".tcwc-landing .cl-cols{display:grid;grid-template-columns:1.2fr 1fr;gap:26px}",
            ".tcwc-landing .cl-lbl{font-size:10.5px;font-weight:600;letter-spacing:1.3px;text-transform:uppercase;color:#8A8886;margin-bottom:7px}",
            ".tcwc-landing .cl-steps{list-style:none;margin:0;padding:0;display:grid;gap:7px;font-size:13.5px}",
            ".tcwc-landing .cl-steps li{display:grid;grid-template-columns:22px 1fr;gap:8px;align-items:start}",
            ".tcwc-landing .cl-n{display:flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;background:#2B6CB0;color:#FFFFFF;font-size:10.5px}",
            ".tcwc-landing .cl-well{color:#252423}",
            ".tcwc-landing .cl-pro{display:flex;gap:8px;align-items:center;margin-top:12px;font-size:12.5px}",
            ".tcwc-landing .cl-chip{font-size:10px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;padding:3px 8px;border-radius:999px;background:#E3F2E8;color:#2F7A47;flex-shrink:0}",
            ".tcwc-landing .cl-links{display:grid;gap:7px}",
            ".tcwc-landing .cl-card{display:flex;align-items:center;gap:9px;padding:7px 10px;border:1px solid #E1DFDD;border-radius:6px;background:#F7F6F3;color:#252423;text-decoration:none;font-size:13.5px;cursor:pointer}",
            ".tcwc-landing .cl-card:hover{border-color:#2B6CB0}",
            ".tcwc-landing .cl-card:focus-visible{border-color:#2B6CB0;outline:2px solid #005A9E;outline-offset:1px}",
            ".tcwc-landing .cl-sub{margin-left:auto;color:#8A8886;font-size:11px}",
            ".tcwc-landing .cl-a{color:#2B6CB0;font-weight:600;text-decoration:none;cursor:pointer;font-size:12px}",
            ".tcwc-landing .cl-a:hover,.tcwc-landing .cl-a:focus-visible{text-decoration:underline}",
            ".tcwc-landing .cl-do{margin:0;font-size:12px;line-height:1.45}",
            ".tcwc-landing-m{gap:11px;padding:14px 18px}",
            ".tcwc-landing-m .cl-icon{width:34px;height:34px}",
            ".tcwc-landing-m .cl-title{font-size:16px}",
            ".tcwc-landing-m .cl-tag,.tcwc-landing-m .cl-steps,.tcwc-landing-m .cl-card{font-size:12.5px}",
            ".tcwc-landing-m .cl-cols{grid-template-columns:1fr;gap:10px}",
            ".tcwc-landing-m .cl-links{grid-template-columns:1fr 1fr}",
            ".tcwc-landing-s{gap:8px;padding:10px 12px}",
            ".tcwc-landing-s .cl-icon{width:26px;height:26px;border-radius:6px}",
            ".tcwc-landing-s .cl-title{font-size:14px}",
            // Consejos de configuración (solo editando)
            ".tcwc-guide{position:absolute;left:8px;right:8px;bottom:8px;z-index:40;display:flex;flex-direction:column;gap:4px;padding:6px 30px 6px 8px;border:1px solid #2B6CB0;border-radius:8px;background:#FFFFFF;color:#252423;box-shadow:0 4px 14px rgba(0,0,0,.16);font:11.5px " + FONT_STACK + ";cursor:default}",
            ".tcwc-guide .tcwc-g-row{display:flex;flex-wrap:wrap;align-items:center;gap:5px}",
            ".tcwc-guide .tcwc-g-lbl{font-weight:600;margin-right:2px}",
            ".tcwc-guide .tcwc-g-field{color:#605E5C;margin-right:6px}",
            ".tcwc-guide .tcwc-g-field.ok{color:#107C10}",
            ".tcwc-guide .tcwc-g-btn{border:1px solid;border-radius:999px;background:transparent;padding:2px 9px;font:inherit;cursor:pointer}",
            ".tcwc-guide .tcwc-g-close{position:absolute;top:4px;right:6px;border:none;background:transparent;cursor:pointer;color:#605E5C;font-size:12px}",
            ".tcwc-guide button:focus-visible{outline:2px solid #005A9E;outline-offset:1px}",
            ".tcwc-link{border:1px solid #2B6CB0;background:transparent;color:#2B6CB0;border-radius:4px;padding:2px 8px;font:11px " + FONT_STACK + ";cursor:pointer;margin-left:4px}",
            ".tcwc-link:focus-visible{outline:2px solid #1F4E80;outline-offset:2px}",
        ].join("\n");
        (document.head || this.root).appendChild(st);
    }

    // ── Update ────────────────────────────────────────────────────────────────

    public update(options: VisualUpdateOptions): void {
        this.events.renderingStarted(options);
        const token = ++this.updateToken;
        this.lastOptions = options;
        try {
            const dv = options.dataViews?.[0];
            this.settings = readSettings(dv?.metadata?.objects);
            this.formatMode = !!(options as any).formatMode;
            const vm = (options as any).viewMode;
            this.editing = typeof vm === "number" && vm !== 0;
            this.subSelectionHelper.setFormatMode(this.formatMode);
            if (dv && this.streamSegments(options, dv)) {
                // Se ha pedido el siguiente bloque: Power BI volverá a llamar a update() con
                // todo junto. Dibujar ahora sería una nube parcial que se reemplaza enseguida.
                this.events.renderingFinished(options);
                return;
            }
            const ok = this.readData(dv);
            if (ok) this.syncFilter(options);
            if (!ok) {
                this.landing();
                this.events.renderingFinished(options);
                return;
            }
            // La forma por imagen se carga una vez y se cachea por contenido.
            const src = this.settings.shape === "image" ? this.maskSource(dv) : null;
            if (src) {
                let p = this.images.get(src);
                if (!p) { p = CloudLayout.loadImage(document, src); this.images.set(src, p); }
                p.then(img => {
                    if (token === this.updateToken) { this.render(options, img); this.warnings(dv); this.renderGuide(); this.renderFormatPanel(); this.updateOutlines(options); }
                    this.events.renderingFinished(options);
                }).catch(err => this.events.renderingFailed(options, String(err)));
                return;
            }
            this.render(options, null);
            this.warnings(dv);
            this.renderGuide();
            this.renderFormatPanel();
            this.updateOutlines(options);
            this.events.renderingFinished(options);
        } catch (e) {
            this.events.renderingFailed(options, String(e));
            console.error("[WordCloud]", e);
        }
    }

    /**
     * Icono de aviso de Power BI (el triángulo de la cabecera) cuando la nube no cuenta toda la
     * historia: palabras que no caben, o filas que Power BI no ha entregado.
     */
    private warnings(dv: DataView | undefined): void {
        const msgs: string[] = [];
        if (this.dropped > 0) msgs.push(this.t("UI_WarnDropped", "Some words do not fit: enlarge the visual, lower Maximum words or the font sizes.") + " (" + this.dropped + ")");
        // Sentimiento con Valor de color sumado: comentarios repetidos suman sus notas y todo cae de un lado.
        const cq = String((this as any).colorQuery || "");
        if (this.settings.colorMode === "sentiment" && /^sum\(/i.test(cq))
            msgs.push(this.t("UI_WarnColorSum", "Color value is a Sum: for a score, choose Average in the field menu."));
        if (this.truncatedAt) msgs.push((this.isDesktop
            ? this.t("UI_WarnRowsDesktop", "Power BI Desktop sends a visual only the first rows: publish to the Service to count them all.")
            : this.t("UI_WarnRows", "Power BI sent only part of the rows: the cloud reflects the rows received.")) + " (" + this.truncatedAt + ")");
        const host: any = this.host;
        if (typeof host.displayWarningIcon === "function") {
            if (msgs.length) host.displayWarningIcon(this.t("UI_WarnTitle", "Word Cloud"), msgs.join(" "));
            else if (typeof host.hideWarningIcon === "function") host.hideWarningIcon();
        }
    }

    private get isDesktop(): boolean {
        const env = Number((this.host as any)?.hostEnv);
        return isFinite(env) && env > 0 ? (env & 4) !== 0 : false;
    }

    /**
     * Pide a Power BI los bloques de filas que faltan (más de 30.000: encuestas grandes en
     * texto libre). Desktop no entrega bloques a los visuales: ahí se dibuja lo que llega y
     * el icono de aviso lo dice.
     */
    private streamSegments(options: VisualUpdateOptions, dv: DataView): boolean {
        // operationKind 1 = Append (continuación de un bloque). Otra cosa es una consulta nueva.
        if ((options as any).operationKind !== 1) { this.lastFetchCount = 0; this.fetchRounds = 0; }
        this.truncatedAt = 0;
        if (!dv.metadata?.segment) return false;
        const loaded = dv.categorical?.categories?.[0]?.values?.length ?? 0;
        // Tres frenos: Desktop no puede; si no crece, Power BI está devolviendo lo mismo; y un tope de rondas.
        if (!this.isDesktop && loaded > this.lastFetchCount && this.fetchRounds < this.MAX_FETCH_ROUNDS) {
            this.lastFetchCount = loaded;
            this.fetchRounds++;
            if (this.host.fetchMoreData(true)) return true;
        }
        this.truncatedAt = loaded;
        return false;
    }

    // ── Formato desde el lienzo (on-object) ───────────────────────────────────

    private subSelectable(el: Element, objectName: string, displayName: string, type: powerbi.visuals.SubSelectionStylesType): void {
        if (!this.formatMode) return;
        el.classList.add(HtmlSubSelectableClass);
        el.setAttribute(SubSelectableObjectNameAttribute, objectName);
        el.setAttribute(SubSelectableDisplayNameAttribute, displayName);
        el.setAttribute(SubSelectableTypeAttribute, String(type));
    }

    private updateOutlines(options: VisualUpdateOptions): void {
        if (!this.formatMode) return;
        const subs = (options as any).subSelections as powerbi.visuals.CustomVisualSubSelection[] | undefined;
        this.subSelectionHelper.updateOutlinesFromSubSelections(subs ?? [], true);
    }

    private getSubSelectionStyles(subs: powerbi.visuals.CustomVisualSubSelection[]): powerbi.visuals.SubSelectionStyles | undefined {
        const name = subs[0]?.customVisualObjects[0]?.objectName;
        const ref = (objectName: string, propertyName: string, label: string) => ({ reference: { objectName, propertyName }, label });
        switch (name) {
            case "words":
                return {
                    type: powerbi.visuals.SubSelectionStylesType.Text,
                    fontFamily: ref("words", "fontFamily", this.t("Prop_words_fontFamily", "Font")),
                    fontSize: ref("words", "maxFont", this.t("Prop_words_maxFont", "Largest font size")),
                    bold: ref("words", "bold", this.t("Prop_words_bold", "Bold")),
                    italic: ref("words", "italic", this.t("Prop_words_italic", "Italic")),
                    underline: ref("words", "underline", this.t("Prop_words_underline", "Underline")),
                    fontColor: ref("colors", "wordColor", this.t("Prop_colors_wordColor", "Word color")),
                } as any;
            case "layout":
                return {
                    type: powerbi.visuals.SubSelectionStylesType.Shape,
                    fill: ref("layout", "silhouetteColor", this.t("Prop_layout_silhouetteColor", "Shape color")),
                    stroke: ref("layout", "outlineColor", this.t("Prop_layout_outlineColor", "Border color")),
                } as any;
            case "background":
                return {
                    type: powerbi.visuals.SubSelectionStylesType.Shape,
                    fill: ref("colors", "background", this.t("Prop_colors_background", "Background")),
                } as any;
        }
        return undefined;
    }

    private getSubSelectionShortcuts(subs: powerbi.visuals.CustomVisualSubSelection[]): powerbi.visuals.VisualSubSelectionShortcuts | undefined {
        const name = subs[0]?.customVisualObjects[0]?.objectName;
        const id = (objectName: string, propertyName: string) => ({ objectName, propertyName });
        const nav = (card: string, label: string) => ({ type: powerbi.visuals.VisualShortcutType.Navigate, destinationInfo: { cardUid: "Visual-" + card + "_card" }, label });
        switch (name) {
            case "words":
                return [
                    { type: powerbi.visuals.VisualShortcutType.Picker, ...id("orientation", "mode"), label: this.t("Obj_orientation", "Orientation") },
                    { type: powerbi.visuals.VisualShortcutType.Picker, ...id("colors", "palette"), label: this.t("Prop_colors_palette", "Palette") },
                    { type: powerbi.visuals.VisualShortcutType.Divider },
                    { type: powerbi.visuals.VisualShortcutType.Reset, relatedResetFormattingIds: [id("words", "fontFamily"), id("words", "maxFont"), id("words", "bold"),
                        id("words", "italic"), id("words", "underline"), id("colors", "wordColor"), id("orientation", "mode"), id("colors", "palette")] },
                    nav("words", this.t("Obj_words", "Words")),
                ] as any;
            case "layout":
                return [
                    { type: powerbi.visuals.VisualShortcutType.Picker, ...id("layout", "shape"), label: this.t("Prop_layout_shape", "Shape") },
                    { type: powerbi.visuals.VisualShortcutType.Toggle, ...id("layout", "silhouette"), relatedToggledFormattingIds: [id("layout", "silhouette")],
                        disabledLabel: this.t("UI_HideShape", "Hide shape"), enabledLabel: this.t("UI_ShowShape", "Show shape") },
                    { type: powerbi.visuals.VisualShortcutType.Divider },
                    { type: powerbi.visuals.VisualShortcutType.Reset, relatedResetFormattingIds: [id("layout", "silhouetteColor"), id("layout", "silhouetteOpacity"),
                        id("layout", "outline"), id("layout", "outlineColor"), id("layout", "outlineWidth")] },
                    nav("layout", this.t("Obj_layout", "Layout")),
                ] as any;
            case "background":
                return [
                    { type: powerbi.visuals.VisualShortcutType.Reset, relatedResetFormattingIds: [id("colors", "background")] },
                    nav("colors", this.t("Obj_colors", "Colors")),
                ] as any;
        }
        return undefined;
    }

    private maskSource(dv: DataView | undefined): string | null {
        const col = dv?.categorical?.values?.find(v => v.source.roles?.["maskImage"]);
        const v = col?.values?.find(x => typeof x === "string" && /^data:image\//i.test(x as string));
        return (v as string) || null;
    }

    /** Palabras con su peso, color de regla, resaltado e identidades. false = no hay datos. */
    private readData(dv: DataView | undefined): boolean {
        this.words = [];
        const cat = dv?.categorical?.categories?.[0];
        if (!cat || !cat.values?.length) return false;
        const vals = dv.categorical.values || ([] as any);
        const sizeCol = vals.find?.(v => v.source.roles?.["size"]);
        const colorCol = vals.find?.(v => v.source.roles?.["colorBy"]);
        const tipCols = (vals.filter?.(v => v.source.roles?.["tooltips"]) || []) as powerbi.DataViewValueColumn[];
        this.hasHighlights = !!sizeCol?.highlights;
        const isText = !!cat.source.roles?.["text"];
        this.isTextMode = isText;
        this.textCat = isText ? cat : null;
        this.textTarget = isText ? Visual.filterTarget(cat.source?.queryName) : null;
        const s = this.settings;
        const fmtSize = this.formatter(sizeCol?.source?.format, sizeCol);
        this.fields = { words: !isText, text: isText, size: !!sizeCol, color: !!colorCol, tips: tipCols.length > 0 };
        // Cadena de formato dinámica de la fila (general.formatString), cuando el DAX la decide por fila.
        const dyn = (col: powerbi.DataViewValueColumn | undefined, i: number): string | undefined => {
            const f = (col as any)?.objects?.[i]?.general?.formatString;
            return typeof f === "string" && f ? f : undefined;
        };
        const idOf = (i: number) => this.host.createSelectionIdBuilder().withCategory(cat, i).createSelectionId();
        this.idOfRow = idOf;
        const ruleColorOf = (i: number): string | null => {
            const o = cat.objects?.[i]?.["colors"]?.["wordColor"] as any;
            return o?.solid?.color ?? null;
        };
        const num = (x: any) => (typeof x === "number" && Number.isFinite(x) ? x : null);

        if (!isText) {
            const seen = new Map<string, WordDatum>();
            cat.values.forEach((raw, i) => {
                if (raw === null || raw === undefined || raw === "") return;
                const text0 = String(raw);
                const text = s.lowerCase ? text0.toLowerCase() : text0;
                const w = sizeCol ? num(sizeCol.values[i]) : 1;
                if (w === null || w <= 0) return;
                const key = text.toLowerCase();
                let d = seen.get(key);
                if (!d) {
                    d = { key, text, weight: 0, colorValue: null, rows: [], ids: [], highlighted: !this.hasHighlights, ruleColor: ruleColorOf(i), tooltipExtras: [] };
                    seen.set(key, d);
                }
                d.weight += w;
                d.rows.push(i); d.ids.push(idOf(i));
                if (colorCol) d.colorValue = (d.colorValue ?? 0) + (num(colorCol.values[i]) ?? 0);
                if (this.hasHighlights && num(sizeCol.highlights[i])) d.highlighted = true;
                d.tooltipExtras = tipCols.map(c => ({ name: c.source.displayName, value: this.formatter(dyn(c, i) || c.source.format, c)(c.values[i]) }));
                if (sizeCol && !d.fmt) d.fmt = dyn(sizeCol, i);
            });
            this.words = Array.from(seen.values());
        } else {
            const langs = [["en", s.langEn], ["es", s.langEs], ["pt", s.langPt], ["fr", s.langFr], ["de", s.langDe], ["it", s.langIt], ["nl", s.langNl], ["pl", s.langPl]]
                .filter(x => x[1]).map(x => x[0] as string);
            if (s.autoLang) {
                for (const lg of detectLanguages(cat.values.map(v => (v === null || v === undefined ? "" : String(v))))) {
                    if (!langs.includes(lg)) langs.push(lg);
                }
            }
            const rows = cat.values.map((raw, i) => ({
                text: raw === null || raw === undefined ? "" : String(raw),
                weight: sizeCol ? (num(sizeCol.values[i]) ?? 0) : 1, row: i,
            })).filter(r => r.weight > 0);
            const toks = tokenize(rows, {
                languages: langs, minLength: clamp(s.minLength, 1, 30),
                exclude: (s.exclude || "").split(/[,;\n]/), lowerCase: !!s.lowerCase, bigrams: !!s.bigrams,
            });
            toks.forEach((v, key) => {
                const hl = !this.hasHighlights || v.rows.some(r => num(sizeCol.highlights[r]));
                // Valor de color en texto libre: la media de las filas que contienen la palabra
                // (p. ej. el sentimiento medio de los comentarios que la mencionan).
                let colorValue: number | null = null;
                if (colorCol) {
                    let sw = 0, sv = 0;
                    for (const r of v.rows) {
                        const c = num(colorCol.values[r]);
                        if (c === null) continue;
                        const wt = sizeCol ? (num(sizeCol.values[r]) ?? 0) : 1;
                        sw += wt; sv += c * wt;
                    }
                    if (sw > 0) colorValue = sv / sw;
                }
                this.words.push({
                    key, text: v.display, weight: v.weight, colorValue, rows: v.rows,
                    // Solo la primera, para el tooltip: el clic filtra por el texto de todas (selectText).
                    ids: v.rows.length ? [idOf(v.rows[0])] : [], highlighted: hl, ruleColor: ruleColorOf(v.rows[0]), tooltipExtras: [],
                });
            });
        }
        this.words.sort((a, b) => b.weight - a.weight || a.text.localeCompare(b.text));
        this.words = this.words.slice(0, clamp(s.maxWords, 1, 1000));
        (this as any).fmtSize = fmtSize;
        (this as any).sizeCol = sizeCol;
        // Valor de color en el tooltip: con el nombre de la medida y su formato (en texto libre es la media).
        (this as any).colorName = colorCol?.source?.displayName ?? null;
        (this as any).colorQuery = colorCol?.source?.queryName ?? "";
        (this as any).fmtColor = colorCol ? this.formatter(colorCol.source?.format, colorCol) : null;
        return this.words.length > 0;
    }

    private formatter(format: string | undefined, col?: powerbi.DataViewValueColumn): (v: any) => string {
        const values = (col?.values || []).filter(v => typeof v === "number") as number[];
        const max = values.length ? Math.max(...values.map(Math.abs)) : 0;
        try {
            const f = valueFormatter.create({ format: format || "", value: max >= 1000 ? max : 0, cultureSelector: this.host.locale, displayUnitSystemType: 2 } as any);
            return (v: any) => (v === null || v === undefined ? "" : typeof v === "number" ? f.format(v) : String(v));
        } catch {
            return (v: any) => (v === null || v === undefined ? "" : String(v));
        }
    }

    // ── Render ────────────────────────────────────────────────────────────────

    /** Máscara de la forma elegida, cacheada por forma y tamaño. null = rectángulo. */
    private shapeMask(W: number, H: number, img: HTMLImageElement | null): ShapeMask | null {
        const s = this.settings;
        const family = s.fontFamily || DEFAULTS.fontFamily;
        let spec: ShapeSpec | null = null, key = "";
        switch (s.shape) {
            case "icon": if (ICONS[s.icon]) { spec = { kind: "icon", paths: ICONS[s.icon] }; key = "icon:" + s.icon; } break;
            case "text": if ((s.shapeText || "").trim()) { spec = { kind: "text", text: s.shapeText, family }; key = "text:" + s.shapeText + family; } break;
            case "image": if (img) { spec = { kind: "image", img }; key = "image:" + img.src.length + ":" + img.src.slice(-64); } break;
            case "rectangle": break;
            default: spec = { kind: "basic", name: s.shape }; key = "basic:" + s.shape;
        }
        if (!spec) return null;
        key += "@" + W + "x" + H + (s.stretch ? ":stretch" : "");
        if (this.maskCache?.key === key) return this.maskCache.mask;
        const mask = this.layout.buildMask(spec, W, H, s.shape === "circle", !!s.stretch);
        // La misma forma a más resolución, solo para lo que se ve (silueta y borde): en una
        // pantalla con escalado al 150-200 % la imagen a 1x se veía borrosa.
        const k = Math.min(2, Math.max(1, (window.devicePixelRatio || 1)));
        const hi = mask && k > 1 ? this.layout.buildMask(spec, Math.round(W * k), Math.round(H * k), s.shape === "circle", !!s.stretch) : null;
        this.maskCache = { key, mask, hi };
        return mask;
    }

    private addSilhouette(mask: ShapeMask, color: string, opacity: number, W: number, H: number): void {
        const url = CloudLayout.silhouette(document, this.maskCache?.hi || mask, color);
        if (!url) return;
        const im = document.createElementNS(SVG, "image");
        im.setAttribute("href", url); im.setAttribute("width", String(W)); im.setAttribute("height", String(H));
        im.setAttribute("opacity", String(opacity));
        im.setAttribute("pointer-events", "none"); im.setAttribute("aria-hidden", "true");
        // En el menú de selección del modo de formato (no recibe clics: taparía las palabras).
        this.subSelectable(im, "layout", this.t("Prop_layout_shape", "Shape"), powerbi.visuals.SubSelectionStylesType.Shape);
        this.svg.appendChild(im);
    }

    private render(options: VisualUpdateOptions, img: HTMLImageElement | null): void {
        const s = this.settings;
        const W = Math.floor(options.viewport.width), H = Math.floor(options.viewport.height);
        const svg = this.svg;
        while (svg.firstChild) svg.removeChild(svg.firstChild);
        this.root.querySelector(".tcwc-landing")?.remove();
        svg.style.display = "";
        svg.setAttribute("width", String(W)); svg.setAttribute("height", String(H));
        svg.setAttribute("aria-label", this.t("UI_AriaCloud", "Word cloud") + ", " + this.words.length + " " + this.t("UI_AriaWords", "words"));

        const pal = this.pal();
        const hc = !!pal.isHighContrast;
        const bg = hc ? pal.background?.value : s.background;
        // Foco del teclado: color y grosor de Accesibilidad (en alto contraste, el del tema).
        this.root.style.setProperty("--tcwc-focus", hc ? (pal.foregroundSelected?.value || pal.foreground?.value || "#000") : (s.focusColor || "#1A73E8"));
        this.root.style.setProperty("--tcwc-focus-w", s.focusWidth + "px");
        const bgRect = document.createElementNS(SVG, "rect");
        bgRect.setAttribute("width", String(W)); bgRect.setAttribute("height", String(H));
        bgRect.setAttribute("fill", bg || "transparent"); bgRect.setAttribute("data-bg", "1");
        if (!hc && s.bgGrad) {
            const defs = document.createElementNS(SVG, "defs");
            const lg = document.createElementNS(SVG, "linearGradient");
            lg.setAttribute("id", "tcwc-bg"); lg.setAttribute("x1", "0"); lg.setAttribute("y1", "0"); lg.setAttribute("x2", "1"); lg.setAttribute("y2", "1");
            s.bgGrad.forEach((c, i) => {
                const st = document.createElementNS(SVG, "stop");
                st.setAttribute("offset", String(i / (s.bgGrad!.length - 1))); st.setAttribute("stop-color", c);
                lg.appendChild(st);
            });
            defs.appendChild(lg); svg.appendChild(defs);
            bgRect.setAttribute("fill", "url(#tcwc-bg)");
        }
        this.subSelectable(bgRect, "background", this.t("Prop_colors_background", "Background"), powerbi.visuals.SubSelectionStylesType.Shape);
        svg.appendChild(bgRect);

        const palette = paletteById(s.palette);
        // Degradados: una paleta de categorías no es una escala; ahí mandan Color bajo y Color alto.
        // Sentimiento: necesita una divergente; si la elegida no lo es, la de sentimiento.
        const stops = palette.id === "custom" || !palette.colors.length ? [s.lowColor, s.highColor]
            : s.colorMode === "sentiment" && palette.type !== "div" ? (paletteById("sentiment")?.colors ?? palette.colors)
            : palette.type === "cat" ? [s.lowColor, s.highColor] : palette.colors;

        // Forma y silueta de fondo. En alto contraste, la silueta en el color del tema.
        const mask = W > 20 && H > 20 ? this.shapeMask(W, H, img) : null;
        let coverage = 1;
        if (mask) {
            let n = 0;
            for (let i = 0; i < mask.data.length; i++) n += mask.data[i];
            coverage = n / mask.data.length;
            const auto = s.colorMode === "single" ? s.wordColor
                : s.colorMode === "theme" ? pal.getColor("__shape__").value
                : (stops[Math.floor(stops.length / 2)] || stops[0]);
            if (hc) {
                this.addSilhouette(mask, pal.foreground?.value ?? "#000", 0.15, W, H);
            } else if (s.silhouette) {
                this.addSilhouette(mask, s.silhouetteColor || auto, clamp(s.silhouetteOpacity, 0, 100) / 100, W, H);
            }
            // Borde: en alto contraste, del color del tema y siempre visible si está activado.
            if (s.outline) {
                const hiM = this.maskCache?.hi || mask, kk = hiM.width / mask.width;
                const url = CloudLayout.outline(document, hiM, hc ? (pal.foreground?.value ?? "#000") : (s.outlineColor || s.silhouetteColor || auto), clamp(s.outlineWidth, 0, 20) * kk);
                if (url) {
                    const im = document.createElementNS(SVG, "image");
                    im.setAttribute("href", url); im.setAttribute("width", String(W)); im.setAttribute("height", String(H));
                    im.setAttribute("pointer-events", "none"); im.setAttribute("aria-hidden", "true");
                    this.svg.appendChild(im);
                }
            }
        }

        // Escala de tamaño: el mayor peso -> maxFont, el menor -> minFont.
        const ws = this.words.map(w => w.weight);
        const wMax = Math.max(...ws), wMin = Math.min(...ws);
        const f = s.scale === "log" ? Math.log1p : s.scale === "sqrt" ? Math.sqrt : (x: number) => x;
        const lo = f(Math.max(0, wMin)), hi = f(Math.max(0, wMax));
        // El tamaño máximo se acota al visual y, con forma, a lo que la forma deja libre.
        const shapeK = mask ? clamp(Math.sqrt(coverage) * 1.15, 0.4, 1) : 1;
        // 1.2: el panel está en pt (como los nativos); el motor trabaja en px. Ninguna palabra baja del texto mínimo
        // de Accesibilidad, salvo que el visual no tenga sitio ni para eso.
        const minText = ptToPx(s.minTextSize);
        const maxFont0 = Math.min(ptToPx(clamp(s.maxFont, 5, 225)), H * 0.35, W * 0.2) * shapeK;
        const minFont0 = Math.min(Math.max(ptToPx(clamp(s.minFont, 3, 150)), minText), maxFont0);
        const angles = this.angles();
        const family = fontStack(s.fontFamily);
        const weight = s.bold ? "700" : "400";
        const fillOn = !!mask && s.fillShape;
        const fillMin = Math.max(ptToPx(clamp(s.fillMinFont, 3, 22)), minText);

        let factor = 1;
        let result = null as ReturnType<CloudLayout["run"]>;
        for (let attempt = 0; attempt < (s.fit ? 5 : 1); attempt++) {
            const lw: LayoutWord[] = this.words.map((w, i) => ({
                text: w.text, index: i,
                size: Math.max(4, (minFont0 + (hi > lo ? (f(Math.max(0, w.weight)) - lo) / (hi - lo) : 1) * (maxFont0 - minFont0)) * factor),
            }));
            result = this.layout.run(lw, {
                // La cursiva cambia el ancho: el motor mide con la misma fuente que se dibuja.
                width: W, height: H, fontFamily: family, fontWeight: (s.italic ? "italic " : "") + weight, padding: clamp(s.padding, 0, 20),
                angles, jitter: clamp(s.jitter, 0, 100) / 100, seed: Math.round(s.seed) || 0,
                mask, timeBudgetMs: 900,
                // El relleno va del tamaño de la palabra más pequeña hacia abajo, sin bajar del mínimo legible.
                fill: fillOn ? { minSize: fillMin, maxSize: Math.max(fillMin + 3, minFont0 * factor * 0.95), budgetMs: 700, maxCount: 1200 } : null,
            });
            // Ajustar: si se quedan fuera palabras de las primeras (las más importantes),
            // encoger todo y repetir. Unas pocas pequeñas fuera no justifican encoger.
            const lostTop = result.dropped.some(d => d.index < Math.ceil(this.words.length * 0.6));
            if (!s.fit || !lostTop) break;
            factor *= 0.82;
        }
        this.placed = result.placed;
        this.dropped = result.dropped.length;

        // Colores
        const cvs = this.words.map(w => w.colorValue).filter(v => v !== null) as number[];
        const cMin = cvs.length ? Math.min(...cvs) : 0, cMax = cvs.length ? Math.max(...cvs) : 1;
        const neutral = Number(s.neutral) || 0;
        const absMax = cvs.length ? Math.max(...cvs.map(v => Math.abs(v - neutral))) : 1;
        const catColors = palette.colors.length ? palette.colors : [s.lowColor, s.highColor];
        const colorOf = (w: WordDatum): string => {
            if (hc) return pal.foreground?.value ?? "#000";
            switch (s.colorMode) {
                case "single": return w.ruleColor || s.wordColor;
                case "size": return ramp(stops, hi > lo ? (f(Math.max(0, w.weight)) - lo) / (hi - lo) : 1);
                case "measure": return w.colorValue === null ? stops[0] : ramp(stops, cMax > cMin ? (w.colorValue - cMin) / (cMax - cMin) : 1);
                // Sentimiento: divergente centrado en cero; el signo decide el lado.
                case "sentiment": return w.colorValue === null ? ramp(stops, 0.5) : ramp(stops, 0.5 + (absMax ? (w.colorValue - neutral) / (2 * absMax) : 0));
                case "palette": return w.ruleColor || catColors[hashIndex(w.key, catColors.length)];
                default: return w.ruleColor || pal.getColor(w.key).value;
            }
        };

        // Animar solo cuando cambian los datos o el aspecto, no al seleccionar ni al redimensionar.
        const key = JSON.stringify([this.words.map(w => w.key + ":" + w.weight), s]);
        const animate = s.animate && key !== this.lastKey;
        this.lastKey = key;

        const g = document.createElementNS(SVG, "g");
        // Todas las palabras son un único objeto de texto para el formato desde el lienzo.
        this.subSelectable(g, "words", this.t("Obj_words", "Words"), powerbi.visuals.SubSelectionStylesType.Text);
        svg.appendChild(g);
        // Primero el relleno (debajo); luego las palabras de los datos, de la más importante a la menos.
        const repeats = this.placed.filter(p => p.repeat);
        const main = this.placed.filter(p => !p.repeat).sort((a, b) => a.index - b.index);
        const mk = (p: PlacedWord, rank: number) => {
            const w = this.words[p.index];
            const el = document.createElementNS(SVG, "text");
            el.textContent = p.text;
            el.setAttribute("data-word", String(p.index));
            el.setAttribute("x", String(p.x)); el.setAttribute("y", String(p.y));
            el.setAttribute("text-anchor", "middle");
            el.setAttribute("font-size", String(p.size)); // tipografia: px
            el.setAttribute("font-family", family);
            el.setAttribute("font-weight", weight);
            if (s.italic) el.setAttribute("font-style", "italic");
            if (s.underline) el.setAttribute("text-decoration", "underline");
            el.setAttribute("fill", colorOf(w));
            if (p.rotate) el.setAttribute("transform", "rotate(" + p.rotate + " " + p.x + " " + p.y + ")");
            if (p.repeat) {
                // Decorativo: se puede pulsar (selecciona su palabra), pero no entra en el
                // teclado ni en el lector de pantalla.
                el.setAttribute("data-repeat", "1");
                el.setAttribute("aria-hidden", "true");
            } else {
                el.setAttribute("role", "option");
                el.setAttribute("tabindex", rank === this.focusIndex ? "0" : "-1");
                el.setAttribute("aria-label", w.text + ", " + this.fmtWord(w));
            }
            if (animate) {
                el.setAttribute("class", "tcwc-in");
                el.style.opacity = "0";
                el.style.transitionDelay = Math.min((p.repeat ? 300 : 0) + rank * 10, 700) + "ms";
            }
            this.wire(el, w, rank, main.length, p.repeat);
            g.appendChild(el);
        };
        repeats.forEach((p, i) => mk(p, i));
        main.forEach((p, rank) => mk(p, rank));
        if (animate) {
            // Doble frame: el navegador pinta el estado inicial antes de la transición.
            requestAnimationFrame(() => requestAnimationFrame(() => {
                g.querySelectorAll<SVGTextElement>("text.tcwc-in").forEach(el => { el.style.opacity = ""; });
            }));
        }
        this.paintSelection();
    }

    private angles(): number[] {
        const s = this.settings;
        switch (s.orientation) {
            case "vertical": return [-90];
            case "mixed": {
                const share = clamp(s.verticalShare, 0, 100) / 100;
                // 20 huecos: la proporción de verticales sale de la elección con semilla.
                const n = Math.round(share * 20);
                return Array.from({ length: 20 }, (_, i) => (i < n ? -90 : 0));
            }
            case "custom": {
                const a = clamp(s.fromAngle, -90, 90), b = clamp(s.toAngle, -90, 90), n = clamp(Math.round(s.steps), 1, 12);
                return n === 1 ? [a] : Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
            }
            default: return [0];
        }
    }

    // ── Interacción ───────────────────────────────────────────────────────────

    private wire(el: SVGTextElement, w: WordDatum, rank: number, total: number, repeat = false): void {
        el.addEventListener("click", (e) => {
            if (this.formatMode) return;           // el clic es para el formato desde el lienzo
            e.stopPropagation();
            this.keyboardNav = false;
            this.select(w, e.ctrlKey || e.metaKey);
        });
        el.addEventListener("contextmenu", (e) => {
            e.preventDefault(); e.stopPropagation();
            if (!this.canInteract) return;
            this.selectionManager.showContextMenu(this.menuId(w), { x: e.clientX, y: e.clientY });
        });
        el.addEventListener("mousemove", (e) => this.showTooltip(w, e.clientX, e.clientY));
        el.addEventListener("mouseleave", () => this.host.tooltipService.hide({ immediately: false, isTouchEvent: false }));
        if (repeat) return;
        el.addEventListener("keydown", (e: KeyboardEvent) => {
            this.keyboardNav = true;
            const go = (i: number) => {
                const all = Array.from(this.svg.querySelectorAll<SVGTextElement>("text[data-word]:not([data-repeat])"));
                const j = (i + all.length) % all.length;
                all.forEach((t, k) => t.setAttribute("tabindex", k === j ? "0" : "-1"));
                this.focusIndex = j;
                all[j]?.focus();
            };
            let handled = true;
            switch (e.key) {
                case "ArrowRight": case "ArrowDown": go(rank + 1); break;
                case "ArrowLeft": case "ArrowUp": go(rank - 1); break;
                case "Home": go(0); break;
                case "End": go(total - 1); break;
                case "Enter": case " ": this.select(w, e.ctrlKey || e.metaKey); break;
                case "Escape": if (this.canInteract) this.clearAll(); break;
                case "ContextMenu": {
                    const r = el.getBoundingClientRect();
                    if (this.canInteract) this.selectionManager.showContextMenu(this.menuId(w), { x: r.left + r.width / 2, y: r.top });
                    break;
                }
                case "F10":
                    if (e.shiftKey && this.canInteract) {
                        const r = el.getBoundingClientRect();
                        this.selectionManager.showContextMenu(this.menuId(w), { x: r.left + r.width / 2, y: r.top });
                    } else handled = false;
                    break;
                default: handled = false;
            }
            if (handled) { e.preventDefault(); e.stopPropagation(); }
        });
    }

    /** Menú contextual: la identidad de una fila solo si la palabra es esa fila; si cubre varias, sin identidad. */
    private menuId(w: WordDatum): ISelectionId {
        return (w.rows.length === 1 && w.ids[0]) || ({} as ISelectionId);
    }

    /** Solo "Tabla.Columna". Con tres partes no se distingue una jerarquía de un nombre con punto ("Encuesta.v2.Comentario"):
     *  un objetivo mal leído filtraría en silencio otra cosa, así que va al respaldo por identidades (null). */
    private static filterTarget(queryName: string | undefined): any {
        const p = String(queryName || "").split(".");
        if (p.length !== 2 || p.some(x => !x)) return null;
        return { table: p[0], column: p[1] };
    }

    private static sigOf(values: any[]): string {
        return values.map(String).sort().join("\u0001");
    }

    /** Textos distintos de los comentarios de las palabras elegidas; corta en cap+1 (para el aviso). */
    private textValues(keys: Set<string>, cap: number): { values: powerbi.PrimitiveValue[]; over: number } {
        const cat = this.textCat, seen = new Set<string>(), values: powerbi.PrimitiveValue[] = [];
        if (!cat) return { values, over: 0 };
        for (const w of this.words) {
            if (!keys.has(w.key)) continue;
            for (const r of w.rows) {
                const v = cat.values[r];
                if (v === null || v === undefined) continue;
                const k = String(v);
                if (seen.has(k)) continue;
                seen.add(k); values.push(v);
            }
        }
        return { values, over: values.length > cap ? values.length : 0 };
    }

    private setOwnFilter(values: powerbi.PrimitiveValue[] | null): void {
        const filter = values && values.length && this.textTarget ? {
            $schema: "https://powerbi.com/product/schema#basic",
            filterType: 1,                    // FilterType.Basic
            target: this.textTarget,
            operator: "In",
            values,
        } : null;
        this.filterApplied = !!filter;
        this.ownFilter = { sig: filter ? Visual.sigOf(values!) : "", at: Date.now() };
        // FilterAction es const enum: 0 = merge, 1 = remove.
        this.host.applyJsonFilter(filter as any, "general", "filter", filter ? 0 : 1);
    }

    /** Limpia el mecanismo que esté en uso (filtro propio o selección). */
    private clearAll(): void {
        if (this.filterApplied || this.selKeys.size) this.setOwnFilter(null);
        this.selKeys.clear();
        this.hideNotice();
        this.selectionManager.clear().then(() => this.paintSelection());
    }

    /** Modo Text: filtra el informe por el texto exacto de TODOS los comentarios que contienen la palabra. */
    private selectText(w: WordDatum, multi: boolean): void {
        const was = this.selKeys.has(w.key);
        const keys = new Set<string>(multi ? this.selKeys : []);
        if (was && (multi || this.selKeys.size === 1)) keys.delete(w.key); else keys.add(w.key);
        if (!keys.size) { this.clearAll(); return; }

        if (!this.textTarget) {
            // Respaldo: sin objetivo tabla.columna, identidades de todas las filas, hasta MAX_SELECT_IDS.
            const rows = new Set<number>();
            for (const x of this.words) if (keys.has(x.key)) x.rows.forEach(r => rows.add(r));
            if (rows.size > MAX_SELECT_IDS) { this.showNotice(rows.size, MAX_SELECT_IDS); return; }
            this.hideNotice();
            this.selKeys = keys;
            const ids = Array.from(rows).map(r => this.idOfRow!(r));
            this.selectionManager.select(ids, false).then(() => this.paintSelection());
            return;
        }
        const { values, over } = this.textValues(keys, MAX_FILTER_VALUES);
        if (over) { this.showNotice(over, MAX_FILTER_VALUES); return; }
        this.hideNotice();
        // Un solo mecanismo a la vez: filtro y select() juntos dejaron la selección rota en el Donut (25-11).
        if (this.selectionManager.hasSelection()) this.selectionManager.clear();
        this.selKeys = keys;
        this.setOwnFilter(values);
        this.paintSelection();
    }

    /**
     * Sincroniza el estado con el filtro que trae Power BI (marcadores, página recargada, filtro borrado desde fuera).
     * Lo recién aplicado manda durante un momento: el update que llega justo después puede traer aún el anterior.
     */
    private syncFilter(options: VisualUpdateOptions): void {
        const jf = ((options as any).jsonFilters || []) as any[];
        const values: any[] = (jf.find(f => Array.isArray(f?.values))?.values) || [];
        const sig = Visual.sigOf(values);
        if (this.ownFilter && Date.now() - this.ownFilter.at < 1500 && sig !== this.ownFilter.sig) return;
        this.filterApplied = values.length > 0;
        if (!values.length) { this.selKeys.clear(); return; }
        if (!this.isTextMode) { this.selKeys.clear(); return; }
        if (this.ownFilter && sig === this.ownFilter.sig && this.selKeys.size) return;
        // Restaurado desde fuera (marcador): palabras que explican el filtro, de mayor a menor cobertura.
        const set = new Set(values.map(String));
        const cat = this.textCat;
        const keys = new Set<string>();
        const covered = new Set<string>();
        if (cat) {
            const cands = this.words.filter(w => w.rows.length && w.rows.every(r => set.has(String(cat.values[r]))))
                .sort((a, b) => b.rows.length - a.rows.length);
            for (const w of cands) {
                if (covered.size >= set.size) break;
                const nuevos = w.rows.map(r => String(cat.values[r])).filter(t => !covered.has(t));
                if (!nuevos.length) continue;
                keys.add(w.key); nuevos.forEach(t => covered.add(t));
            }
        }
        this.selKeys = keys;
        this.ownFilter = { sig, at: 0 };
    }

    /** Aviso en el visual cuando el clic no puede filtrar entero: dice por qué y qué hacer. */
    private showNotice(n: number, cap: number): void {
        this.hideNotice();
        const pal: any = this.pal();
        const hc = !!pal?.isHighContrast;
        const fmt = (x: number) => { try { return x.toLocaleString(this.host.locale || undefined); } catch { return String(x); } };
        const el = document.createElement("div");
        el.className = "tcwc-notice";
        el.setAttribute("role", "status");
        el.style.cssText = "position:absolute;left:0;right:0;bottom:0;z-index:30;padding:7px 12px;line-height:1.4;font:11.5px " + FONT_STACK + ";"
            + (hc ? `background:${pal.background?.value || "#000"};color:${pal.foreground?.value || "#FFF"};border-top:1px solid ${pal.foreground?.value || "#FFF"};`
                  : "background:#FDF3E7;color:#7A4E12;border-top:1px solid #E8A020;");
        const a = document.createElement("div");
        a.textContent = this.t("UI_Oversized", "This selection covers {0} comments: more than the {1} Power BI can cross-filter at once, so nothing was filtered.")
            .replace("{0}", fmt(n)).replace("{1}", fmt(cap));
        const b = document.createElement("div");
        b.textContent = this.t("UI_OversizedHow", "Narrow the comments with a slicer or filter, then click the word again.");
        el.appendChild(a); el.appendChild(b);
        this.root.appendChild(el);
        this.noticeTimer = window.setTimeout(() => this.hideNotice(), 7000);
    }

    private noticeTimer = 0;
    private hideNotice(): void {
        if (this.noticeTimer) { window.clearTimeout(this.noticeTimer); this.noticeTimer = 0; }
        this.root.querySelectorAll(".tcwc-notice").forEach(n => n.remove());
    }

    private select(w: WordDatum, multi: boolean): void {
        if (!this.canInteract) return;
        if (this.isTextMode) { this.selectText(w, multi); return; }
        if (!w.ids.length) return;
        // Modo Words: una fila por palabra, select() exacto. Si quedaba un filtro propio (cambio de campo), fuera.
        if (this.filterApplied) { this.setOwnFilter(null); this.selKeys.clear(); }
        // Clic normal sobre la palabra que ya es toda la selección: se deselecciona (como una barra nativa).
        const sel = this.selectionManager.getSelectionIds() as ISelectionId[];
        const same = !multi && sel.length === w.ids.length && w.ids.every(id => sel.some(s => (s as any).equals?.(id)));
        (same ? this.selectionManager.clear() : this.selectionManager.select(w.ids, multi)).then(() => this.paintSelection());
    }

    /** Peso de la palabra con el formato dinámico de su fila, si lo hay; si no, el de la columna. */
    private fmtWord(w: WordDatum): string {
        if (!w.fmt) return (this as any).fmtSize(w.weight);
        // Sin unidades automáticas: una cadena dinámica ya decide su propia escala (K, M, %…).
        try { return valueFormatter.create({ format: w.fmt, cultureSelector: this.host.locale } as any).format(w.weight); }
        catch { return (this as any).fmtSize(w.weight); }
    }

    private showTooltip(w: WordDatum, x: number, y: number): void {
        const items: powerbi.extensibility.VisualTooltipDataItem[] = [
            { displayName: this.t("UI_TipWord", "Word"), value: w.text },
            { displayName: this.t("UI_TipSize", "Size"), value: this.fmtWord(w) },
        ];
        const cName = (this as any).colorName, fmtColor = (this as any).fmtColor;
        if (cName && fmtColor && w.colorValue !== null) items.push({ displayName: cName, value: fmtColor(w.colorValue) });
        if (w.rows.length > 1) items.push({ displayName: this.t("UI_TipRows", "Rows"), value: String(w.rows.length) });
        for (const t of w.tooltipExtras) items.push({ displayName: t.name, value: t.value });
        this.host.tooltipService.show({ dataItems: items as any, identities: w.ids.slice(0, 1), coordinates: [x, y], isTouchEvent: false });
    }

    /** Opacidad según selección propia y resaltado que llega de otros visuales. */
    private paintSelection(): void {
        const sel = this.selectionManager.getSelectionIds() as ISelectionId[];
        const own = this.isTextMode && this.selKeys.size > 0;
        const has = own || sel.length > 0;
        const isSel = (w: WordDatum) => own ? this.selKeys.has(w.key) : w.ids.some(id => sel.some(s => (s as any).equals?.(id)));
        this.svg.querySelectorAll<SVGTextElement>("text[data-word]").forEach(el => {
            const w = this.words[Number(el.getAttribute("data-word"))];
            if (!w) return;
            const on = has ? isSel(w) : w.highlighted;
            el.setAttribute("opacity", on ? "1" : "0.25");
            el.setAttribute("aria-selected", has && on ? "true" : "false");
        });
        if (this.keyboardNav) {
            const f = this.svg.querySelector<SVGTextElement>(`text[data-word][tabindex="0"]`);
            f?.focus();
        }
    }

    // ── Página de inicio (asistente de configuración) ─────────────────────────

    /** Pantalla de inicio de la serie TCViz, en tres tamaños. Los enlaces solo se abren con un clic (host.launchUrl). */
    private landing(): void {
        while (this.svg.firstChild) this.svg.removeChild(this.svg.firstChild);
        this.svg.style.display = "none";
        this.root.querySelectorAll(".tcwc-landing, .tcwc-guide").forEach(n => n.remove());
        const w = this.lastOptions?.viewport?.width || this.root.clientWidth || 0, h = this.lastOptions?.viewport?.height || this.root.clientHeight || 0;
        const size = (w >= 560 && h >= 300) ? "l" : (w >= 320 && h >= 200) ? "m" : "s";
        const pal: any = this.pal();
        const hc = !!pal?.isHighContrast;
        const fg = hc ? (pal.foreground?.value || "#FFFFFF") : "";
        const el = document.createElement("div");
        el.className = "tcwc-landing tcwc-landing-" + size;
        el.setAttribute("role", "status");
        if (hc) el.style.background = pal.background?.value || "#000000";
        const mk = (tag: string, cls?: string, text?: string): HTMLElement => {
            const n = document.createElement(tag);
            if (cls) n.className = cls;
            if (text !== undefined) n.textContent = text;
            if (fg) n.style.color = fg;
            return n;
        };
        const head = mk("div", "cl-head");
        const img = document.createElement("img");
        img.src = LANDING_ICON; img.alt = ""; img.className = "cl-icon";
        head.appendChild(img);
        const titles = mk("div");
        titles.appendChild(mk("div", "cl-title", this.t("UI_LandingTitle", "Word Cloud by TCViz")));
        if (size !== "s") titles.appendChild(mk("div", "cl-tag", this.t("UI_LandingTagline", "The words that matter, sized by how often they appear or by your measure.")));
        head.appendChild(titles);
        el.appendChild(head);
        const link = (txt: string, url: string, cls: string, sub?: string): HTMLElement => {
            // Sin href: ni el clic central ni "abrir en pestaña" se saltan host.launchUrl.
            const a = mk("a", cls) as HTMLAnchorElement;
            a.setAttribute("role", "link"); a.tabIndex = 0;
            a.appendChild(document.createTextNode(txt));
            if (sub) a.appendChild(mk("span", "cl-sub", sub));
            if (hc) { a.style.background = "transparent"; a.style.borderColor = fg; }
            const open = (e: Event): void => { e.preventDefault(); e.stopPropagation(); if (this.canInteract) this.host.launchUrl(url); };
            a.addEventListener("click", open);
            a.addEventListener("keydown", (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") open(e); });
            return a;
        };
        if (size === "s") {
            el.appendChild(mk("p", "cl-do", this.t("UI_Step1", "Drag a column of words to Words — or comments and answers to Text (free text).")));
            el.appendChild(link(this.t("UI_LandingGuide", "Guide"), URL_GUIDE, "cl-a"));
            this.root.appendChild(el);
            return;
        }
        const cols = mk("div", "cl-cols");
        const pasos = mk("div");
        pasos.appendChild(mk("div", "cl-lbl", this.t("UI_LandingSteps", "Get started")));
        const ol = mk("ol", "cl-steps");
        const paso = (n: string, bold: string, txt: string) => {
            const li = mk("li");
            const num = mk("span", "cl-n", n);
            if (hc) Object.assign(num.style, { background: "transparent", border: "1px solid " + fg });
            li.appendChild(num);
            const sp = mk("span");
            sp.appendChild(mk("b", "cl-well", bold));
            sp.appendChild(document.createTextNode(" \u2014 " + txt));
            li.appendChild(sp);
            ol.appendChild(li);
        };
        paso("1", this.t("Role_words", "Words") + " \u00B7 " + this.t("Role_text", "Text"), this.t("UI_LandingStep1", "a column of words, or comments and answers as free text"));
        paso("2", this.t("Role_size", "Size"), this.t("UI_LandingStep2", "optional: without it, each word counts how often it appears"));
        paso("3", this.t("Obj_style", "Style template"), this.t("UI_LandingStep3", "then a shape, an orientation and a palette"));
        pasos.appendChild(ol);
        if (size === "l") {
            const free = mk("div", "cl-pro");
            const chip = mk("span", "cl-chip", this.t("UI_LandingFreeChip", "Free"));
            if (hc) { chip.style.background = "transparent"; chip.style.border = "1px solid " + fg; }
            free.appendChild(chip);
            free.appendChild(mk("span", "", this.t("UI_LandingFree", "Every feature, no licence: shapes, icons, free text in six languages and sentiment colours.")));
            pasos.appendChild(free);
        }
        cols.appendChild(pasos);
        const links = mk("div");
        links.appendChild(mk("div", "cl-lbl", this.t("UI_LandingHelpTitle", "Help")));
        const ll = mk("div", "cl-links");
        ll.appendChild(link(this.t("UI_LandingGuide", "Guide"), URL_GUIDE, "cl-card", this.t("UI_LandingGuideSub", "support page")));
        ll.appendChild(link(this.t("UI_LandingProduct", "Product page"), URL_PRODUCT, "cl-card", "tcviz.com"));
        if (size === "l") ll.appendChild(link(this.t("UI_LandingVideo", "Video"), URL_VIDEO, "cl-card", "YouTube"));
        links.appendChild(ll);
        cols.appendChild(links);
        el.appendChild(cols);
        this.root.appendChild(el);
    }

    /**
     * Consejos de configuración (S18): abajo, solo editando, con datos y si cabe. Qué pozos faltan, estilos y formas
     * en un clic. persistProperties solo desde un clic. ✕ los cierra (style.guide = false; se reabren en el panel).
     */
    private renderGuide(): void {
        this.root.querySelectorAll(".tcwc-guide").forEach(n => n.remove());
        const vp = this.lastOptions?.viewport;
        if (!this.editing || this.formatMode || !this.settings.guide || !this.canInteract || !vp || vp.width < 360 || vp.height < 220) return;
        const pal: any = this.pal();
        const hc = !!pal?.isHighContrast;
        const azul = hc ? (pal.foregroundSelected?.value || "#FFFF00") : "#2B6CB0";
        const fg = hc ? (pal.foreground?.value || "#FFF") : "";
        const g = document.createElement("div");
        g.className = "tcwc-guide";
        g.setAttribute("role", "region");
        g.setAttribute("aria-label", this.t("UI_GuideTitle", "Setup tips"));
        if (hc) Object.assign(g.style, { background: pal.background?.value || "#000", color: fg, borderColor: azul });
        g.addEventListener("click", e => e.stopPropagation());
        g.addEventListener("keydown", e => e.stopPropagation());
        const fila = (titulo: string) => {
            const f = document.createElement("div");
            f.className = "tcwc-g-row";
            const l = document.createElement("span");
            l.className = "tcwc-g-lbl";
            l.textContent = titulo;
            f.appendChild(l);
            g.appendChild(f);
            return f;
        };
        const guardar = (obj: string, props: any) =>
            this.host.persistProperties({ merge: [{ objectName: obj, selector: null as any, properties: props }] });
        const boton = (f: HTMLElement, texto: string, on: boolean, accion: () => void) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "tcwc-g-btn";
            b.textContent = texto;
            b.setAttribute("aria-pressed", String(on));
            b.style.borderColor = azul;
            if (on) { b.style.background = azul; b.style.color = hc ? (pal.background?.value || "#000") : "#FFFFFF"; } else b.style.color = azul;
            b.addEventListener("click", accion);
            f.appendChild(b);
        };
        // Qué pozos hay y cuáles faltan: lo que cambia la nube, no un tutorial.
        const p = this.fields;
        const f0 = fila(this.t("UI_GuideFields", "Fields:"));
        const marca = (ok: boolean, texto: string) => {
            const s = document.createElement("span");
            s.className = "tcwc-g-field" + (ok ? " ok" : "");
            s.textContent = (ok ? "\u2713 " : "\u25CB ") + texto;
            f0.appendChild(s);
        };
        marca(p.words || p.text, p.text ? this.t("Role_text", "Text") : this.t("Role_words", "Words"));
        marca(p.size, this.t("Role_size", "Size"));
        marca(p.color, this.t("Role_colorBy", "Color value"));
        marca(p.tips, this.t("Role_tooltips", "Tooltips"));
        const f1 = fila(this.t("UI_GuideStyle", "Try a style:"));
        ([["report", "Enum_tpl_report", "Report theme"], ["clean", "Enum_tpl_clean", "Classic"], ["boardroom", "Enum_tpl_boardroom", "Boardroom"],
          ["aurora", "Enum_tpl_aurora", "Aurora"], ["terrace", "Enum_tpl_terrace", "Terrace"], ["poster", "Enum_tpl_poster", "Poster"]] as [string, string, string][])
            .forEach(([v, k, d]) => boton(f1, this.t(k, d), this.settings.template === v, () => guardar("style", { template: v })));
        const f2 = fila(this.t("UI_GuideShape", "Shape:"));
        ([["rectangle", "Enum_sh_rectangle", "Rectangle"], ["ellipse", "Enum_sh_ellipse", "Ellipse"], ["circle", "Enum_sh_circle", "Circle"],
          ["diamond", "Enum_sh_diamond", "Diamond"]] as [string, string, string][])
            .forEach(([v, k, d]) => boton(f2, this.t(k, d), this.settings.shape === v, () => guardar("layout", { shape: v })));
        const icono = this.settings.shape === "icon";
        boton(f2, this.t("UI_GuideIcon", "Icon"), icono, () => guardar("layout", { shape: icono ? "rectangle" : "icon" }));
        const x = document.createElement("button");
        x.type = "button";
        x.className = "tcwc-g-close";
        x.textContent = "\u2715";
        x.title = this.t("UI_GuideClose", "Hide tips (Format \u2192 Style template)");
        x.setAttribute("aria-label", x.title);
        if (hc) x.style.color = fg;
        x.addEventListener("click", () => guardar("style", { guide: false }));
        g.appendChild(x);
        this.root.appendChild(g);
    }

    // ── Panel de formato ──────────────────────────────────────────────────────

    // ── Copiar y pegar formato (pieza común plantilla.ts, 1.2) ───────────────

    /** No viaja lo que cambia qué palabras salen o cómo se leen (idiomas, minúsculas, valor neutro), ni la guía. */
    private static readonly FORMATO_FUERA = ["style.guide", "style.copyFormat", "freeText", "words.lowerCase", "colors.neutral", "accessibility"];
    private static readonly FORMATO_RANGO: Record<string, [number, number]> = {
        "words.maxWords": [1, 1000], "words.minFont": [3, 150], "words.maxFont": [5, 225], "words.padding": [0, 20],
        "orientation.verticalShare": [0, 100], "orientation.fromAngle": [-90, 90], "orientation.toAngle": [-90, 90], "orientation.steps": [1, 12],
        "layout.silhouetteOpacity": [0, 100], "layout.outlineWidth": [0, 20], "layout.fillMinFont": [3, 22], "layout.jitter": [0, 100], "layout.seed": [0, 99999],
    };
    private panelFormato: PanelFormato | null = null;

    /** Lista blanca sacada del propio panel (hecho a mano, como el de Histogram): tipo por control y rango. */
    private formatSpec(): EspecificacionFormato {
        const out: EspecificacionFormato = {};
        const fuera = Visual.FORMATO_FUERA;
        const put = (d: any, pr: PropiedadFormato) => {
            if (!d || d.selector || fuera.indexOf(d.objectName) >= 0 || fuera.indexOf(d.objectName + "." + d.propertyName) >= 0) return;
            const r = Visual.FORMATO_RANGO[d.objectName + "." + d.propertyName];
            if (r && pr.tipo === "numero") { pr.min = r[0]; pr.max = r[1]; }
            (out[d.objectName] = out[d.objectName] || {})[d.propertyName] = pr;
        };
        for (const c of (this.getFormattingModel() as any).cards || []) for (const g of c.groups || []) for (const sl of g.slices || []) {
            const t = sl.control?.type, pr = sl.control?.properties || {};
            if (t === powerbi.visuals.FormattingComponent.FontPicker) put(pr.descriptor, { tipo: "fuente" });
            else if (t === powerbi.visuals.FormattingComponent.ColorPicker) put(pr.descriptor, { tipo: "color" });
            else if (t === powerbi.visuals.FormattingComponent.ToggleSwitch) put(pr.descriptor, { tipo: "si" });
            else if (t === powerbi.visuals.FormattingComponent.NumUpDown) put(pr.descriptor, { tipo: "numero" });
            else if (t === powerbi.visuals.FormattingComponent.Dropdown) put(pr.descriptor, { tipo: "lista", valores: (pr.items || []).map((i: any) => String(i.value)) });
        }
        return out;
    }

    /** Panel de copiar/pegar formato: solo editando, fuera del modo formato y con interacciones. El clic persiste. */
    private renderFormatPanel(): void {
        const objs: any = this.lastOptions?.dataViews?.[0]?.metadata?.objects ?? {};
        const pedido = this.editing && !this.formatMode && this.canInteract && objs?.style?.copyFormat === true;
        if (!pedido) { this.panelFormato?.el.remove(); this.panelFormato = null; return; }   // al cerrarlo se olvida lo pegado
        const objetos = () => this.lastOptions?.dataViews?.[0]?.metadata?.objects as any;
        const spec = () => this.formatSpec();
        this.panelFormato = this.panelFormato || crearPanelFormato({
            visual: "word-cloud", nombre: "Word Cloud", locale: String((this.host as any).locale || "en-US"), spec, objetos,
            aplicar: nuevo => this.host.persistProperties(cambiosFormato(nuevo, objetos(), spec(), { style: { copyFormat: false } }) as any),
            cerrar: () => this.host.persistProperties({ merge: [{ objectName: "style", selector: null as any, properties: { copyFormat: false } }] }),
        });
        const p = this.pal();
        this.panelFormato.colores(p.isHighContrast ? { fondo: p.background?.value ?? "#000000", texto: p.foreground?.value ?? "#FFFFFF",
            borde: p.foregroundSelected?.value ?? "#FFFF00" } : null);
        if (this.panelFormato.el.parentNode !== this.root) this.root.appendChild(this.panelFormato.el);
    }

    public getFormattingModel(): powerbi.visuals.FormattingModel {
        const s = this.settings;
        const T = (k: string, fb: string) => this.t(k, fb);
        const d = (obj: string, prop: string) => ({ objectName: obj, propertyName: prop });
        const num = (obj: string, prop: string, name: string, v: number) => ({ uid: `${obj}_${prop}`, displayName: T(`Prop_${obj}_${prop}`, name), control: { type: powerbi.visuals.FormattingComponent.NumUpDown, properties: { descriptor: d(obj, prop), value: v } } });
        const tog = (obj: string, prop: string, name: string, v: boolean) => ({ uid: `${obj}_${prop}`, displayName: T(`Prop_${obj}_${prop}`, name), control: { type: powerbi.visuals.FormattingComponent.ToggleSwitch, properties: { descriptor: d(obj, prop), value: v } } });
        const txt = (obj: string, prop: string, name: string, v: string) => ({ uid: `${obj}_${prop}`, displayName: T(`Prop_${obj}_${prop}`, name), control: { type: powerbi.visuals.FormattingComponent.TextInput, properties: { descriptor: d(obj, prop), value: v, placeholder: "" } } });
        const font = (obj: string, prop: string, name: string, v: string) => ({ uid: `${obj}_${prop}`, displayName: T(`Prop_${obj}_${prop}`, name), control: { type: powerbi.visuals.FormattingComponent.FontPicker, properties: { descriptor: d(obj, prop), value: v } } });
        const col = (obj: string, prop: string, name: string, v: string, cf = false) => ({
            uid: `${obj}_${prop}`, displayName: T(`Prop_${obj}_${prop}`, name),
            control: { type: powerbi.visuals.FormattingComponent.ColorPicker, properties: {
                descriptor: { ...d(obj, prop), ...(cf ? {
                    // ConstantOrRule muestra el botón fx; pbiviz lo busca por este nombre.
                    instanceKind: powerbi.VisualEnumerationInstanceKinds.ConstantOrRule,
                    // El selector comodín da a Power BI dónde escribir el color que resuelve la regla.
                    selector: dataViewWildcard.createDataViewWildcardSelector(dataViewWildcard.DataViewWildcardMatchingOption.InstancesAndTotals) as any,
                } : {}) },
                value: { value: v || "" },
            } },
        });
        const dd = (obj: string, prop: string, name: string, v: string, items: [string, string, string][]) => {
            const list = items.map(([value, key, fb]) => ({ value, displayName: T(key, fb) }));
            return { uid: `${obj}_${prop}`, displayName: T(`Prop_${obj}_${prop}`, name),
                control: { type: powerbi.visuals.FormattingComponent.Dropdown, properties: { descriptor: d(obj, prop), value: list.find(x => x.value === v) ?? list[0], items: list } as any } };
        };
        const card = (obj: string, name: string, slices: any[]) => ({ uid: `${obj}_card`, displayName: T(`Obj_${obj}`, name), groups: [{ uid: `${obj}_g`, displayName: "", slices }] });

        return {
            cards: [
                card("style", "Style template", [
                    tog("style", "guide", "Show setup tips", s.guide),
                    dd("style", "template", "Template", s.template, [
                        ["report", "Enum_tpl_report", "Report theme"], ["clean", "Enum_tpl_clean", "Classic"],
                        ["boardroom", "Enum_tpl_boardroom", "Boardroom"], ["ledger", "Enum_tpl_ledger", "Ledger"], ["editorial", "Enum_tpl_editorial", "Editorial"],
                        ["signal", "Enum_tpl_signal", "Signal"], ["aurora", "Enum_tpl_aurora", "Aurora"], ["terrace", "Enum_tpl_terrace", "Terrace"],
                        ["bold", "Enum_tpl_bold", "Bold"], ["mono", "Enum_tpl_mono", "Monochrome"], ["poster", "Enum_tpl_poster", "Poster"], ["none", "Enum_tpl_none", "None"]]),
                    tog("style", "copyFormat", "Copy or paste format", this.lastOptions?.dataViews?.[0]?.metadata?.objects?.["style"]?.["copyFormat"] === true),
                ]),
                card("words", "Words", [
                    num("words", "maxWords", "Maximum words", s.maxWords),
                    num("words", "minFont", "Smallest font size", s.minFont),
                    num("words", "maxFont", "Largest font size", s.maxFont),
                    dd("words", "scale", "Size scale", s.scale, [["linear", "Enum_scale_linear", "Linear"], ["sqrt", "Enum_scale_sqrt", "Square root"], ["log", "Enum_scale_log", "Logarithmic"]]),
                    font("words", "fontFamily", "Font", s.fontFamily),
                    tog("words", "bold", "Bold", s.bold),
                    tog("words", "italic", "Italic", s.italic),
                    tog("words", "underline", "Underline", s.underline),
                    num("words", "padding", "Spacing", s.padding),
                    tog("words", "lowerCase", "Lower case", s.lowerCase),
                    tog("words", "fit", "Shrink to fit all words", s.fit),
                ]),
                card("freeText", "Free text", [
                    tog("freeText", "autoLang", "Detect languages automatically", s.autoLang),
                    tog("freeText", "langEn", "English stopwords", s.langEn),
                    tog("freeText", "langEs", "Spanish stopwords", s.langEs),
                    tog("freeText", "langPt", "Portuguese stopwords", s.langPt),
                    tog("freeText", "langFr", "French stopwords", s.langFr),
                    tog("freeText", "langDe", "German stopwords", s.langDe),
                    tog("freeText", "langIt", "Italian stopwords", s.langIt),
                    tog("freeText", "langNl", "Dutch stopwords", s.langNl),
                    tog("freeText", "langPl", "Polish stopwords", s.langPl),
                    num("freeText", "minLength", "Minimum word length", s.minLength),
                    txt("freeText", "exclude", "Exclude words (comma separated)", s.exclude),
                    tog("freeText", "bigrams", "Include two-word phrases", s.bigrams),
                ]),
                card("orientation", "Orientation", [
                    dd("orientation", "mode", "Words", s.orientation, [["horizontal", "Enum_or_horizontal", "Horizontal"], ["mixed", "Enum_or_mixed", "Horizontal and vertical"], ["vertical", "Enum_or_vertical", "Vertical"], ["custom", "Enum_or_custom", "Custom angles"]]),
                    num("orientation", "verticalShare", "Vertical words %", s.verticalShare),
                    num("orientation", "fromAngle", "From angle", s.fromAngle),
                    num("orientation", "toAngle", "To angle", s.toAngle),
                    num("orientation", "steps", "Number of angles", s.steps),
                ]),
                card("layout", "Layout", [
                    dd("layout", "shape", "Shape", s.shape, [["rectangle", "Enum_sh_rectangle", "Rectangle"], ["ellipse", "Enum_sh_ellipse", "Ellipse"],
                        ["circle", "Enum_sh_circle", "Circle"], ["diamond", "Enum_sh_diamond", "Diamond"], ["triangle", "Enum_sh_triangle", "Triangle"],
                        ["hexagon", "Enum_sh_hexagon", "Hexagon"], ["icon", "Enum_sh_icon", "Icon"], ["text", "Enum_sh_text", "Text"],
                        ["image", "Enum_sh_image", "Image (Shape image field)"]]),
                    dd("layout", "icon", "Icon", s.icon, Object.keys(ICONS).map(k => [k, "Enum_icon_" + k, k.replace(/-/g, " ").replace(/^./, c => c.toUpperCase())] as [string, string, string])),
                    txt("layout", "shapeText", "Shape text", s.shapeText),
                    tog("layout", "stretch", "Stretch shape to fill", s.stretch),
                    tog("layout", "silhouette", "Show shape", s.silhouette),
                    col("layout", "silhouetteColor", "Shape color", s.silhouetteColor),
                    num("layout", "silhouetteOpacity", "Shape opacity %", s.silhouetteOpacity),
                    tog("layout", "outline", "Shape border", s.outline),
                    col("layout", "outlineColor", "Border color", s.outlineColor),
                    num("layout", "outlineWidth", "Border width", s.outlineWidth),
                    tog("layout", "fillShape", "Fill the shape", s.fillShape),
                    num("layout", "fillMinFont", "Smallest fill size", s.fillMinFont),
                    num("layout", "jitter", "Jitter %", s.jitter),
                    num("layout", "seed", "Seed", s.seed),
                    tog("layout", "animate", "Animate", s.animate),
                ]),
                card("colors", "Colors", [
                    dd("colors", "mode", "Color by", s.colorMode, [["palette", "Enum_col_palette", "Palette"], ["theme", "Enum_col_theme", "Theme colors"],
                        ["single", "Enum_col_single", "Single color"], ["size", "Enum_col_size", "Gradient by size"],
                        ["measure", "Enum_col_measure", "Gradient by Color value"], ["sentiment", "Enum_col_sentiment", "Sentiment (Color value, centred on zero)"]]),
                    dd("colors", "palette", "Palette", s.palette, PALETTES.map(pp => [pp.id, "Enum_pal_" + pp.id, pp.name + (pp.cb ? " (cb)" : "")] as [string, string, string])),
                    col("colors", "wordColor", "Word color", s.wordColor, true),
                    col("colors", "lowColor", "Low color", s.lowColor),
                    col("colors", "highColor", "High color", s.highColor),
                    num("colors", "neutral", "Neutral value", s.neutral),
                    col("colors", "background", "Background", s.background),
                ]),
                card("accessibility", "Accessibility", [
                    dd("accessibility", "highContrast", "High contrast", s.hcMode, [["auto", "Enum_hc_auto", "Automatic (Windows setting)"], ["on", "Enum_hc_on", "On"]]),
                    col("accessibility", "focusColor", "Focus color", s.focusColor),
                    num("accessibility", "focusWidth", "Focus width", s.focusWidth),
                    num("accessibility", "minTextSize", "Minimum text size", s.minTextSize),
                ]),
            ],
        } as any;
    }
}
