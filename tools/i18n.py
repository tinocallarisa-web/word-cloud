# -*- coding: utf-8 -*-
"""Word Cloud by TCViz — idiomas (desde 1.1.0.0, dentro del repo).

Parte de los 12 stringResources/*/resources.resjson ya publicados (la fuente de verdad de lo traducido hasta 1.2.0.0)
y añade las claves nuevas de NUEVAS. Regenera src/strings.ts con lo que Power BI Desktop no resuelve (las claves que no
están en capabilities.json: Desktop solo traduce esas con getDisplayName). Ejecutar desde la raíz del repo:
    python tools/i18n.py
Una clave nueva del código sin traducir aquí sale en inglés y el script la lista.
"""
import io, json, os, re

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LANGS = ["es-ES", "fr-FR", "de-DE", "it-IT", "pt-BR", "nl-NL", "pl-PL", "ja-JP", "zh-CN", "ko-KR"]   # orden de columnas
PT_PT = [("Usuário", "Utilizador"), ("Dicas de ferramenta", "Descrições"), ("em um", "num"), ("Rótulos", "Etiquetas"),
         ("rótulos", "etiquetas"), ("Rótulo", "Etiqueta"), ("rótulo", "etiqueta"), ("controles", "controlos"),
         ("Controles", "Controlos"), ("Plano de fundo", "Fundo"), ("exibição", "apresentação"), ("Exibição", "Apresentação")]

# clave: [inglés, es, fr, de, it, pt-BR, nl, pl, ja, zh, ko]
NUEVAS = {
    "Enum_pal_boardroom": ["Boardroom", "Boardroom", "Boardroom", "Boardroom", "Boardroom", "Boardroom", "Boardroom", "Boardroom", "Boardroom", "Boardroom", "Boardroom"],
    "Enum_pal_ledger": ["Ledger", "Ledger", "Ledger", "Ledger", "Ledger", "Ledger", "Ledger", "Ledger", "Ledger", "Ledger", "Ledger"],
    "Enum_pal_editorial": ["Editorial", "Editorial", "Editorial", "Editorial", "Editorial", "Editorial", "Editorial", "Editorial", "Editorial", "Editorial", "Editorial"],
    "Enum_pal_signal": ["Signal", "Signal", "Signal", "Signal", "Signal", "Signal", "Signal", "Signal", "Signal", "Signal", "Signal"],
    "Enum_pal_aurora": ["Aurora", "Aurora", "Aurora", "Aurora", "Aurora", "Aurora", "Aurora", "Aurora", "Aurora", "Aurora", "Aurora"],
    "Enum_pal_terrace": ["Terrace", "Terrace", "Terrace", "Terrace", "Terrace", "Terrace", "Terrace", "Terrace", "Terrace", "Terrace", "Terrace"],
    "Enum_tpl_report": ["Report theme", "Tema del informe", "Thème du rapport", "Berichtsdesign", "Tema del report", "Tema do relatório", "Rapportthema", "Motyw raportu", "レポートのテーマ", "报表主题", "보고서 테마"],
    "Enum_tpl_clean": ["Classic", "Clásico", "Classic", "Classic", "Classic", "Classic", "Classic", "Classic", "Classic", "Classic", "Classic"],
    "Enum_tpl_boardroom": ["Boardroom", "Boardroom", "Boardroom", "Boardroom", "Boardroom", "Boardroom", "Boardroom", "Boardroom", "Boardroom", "Boardroom", "Boardroom"],
    "Enum_tpl_ledger": ["Ledger", "Ledger", "Ledger", "Ledger", "Ledger", "Ledger", "Ledger", "Ledger", "Ledger", "Ledger", "Ledger"],
    "Enum_tpl_signal": ["Signal", "Signal", "Signal", "Signal", "Signal", "Signal", "Signal", "Signal", "Signal", "Signal", "Signal"],
    "Enum_tpl_aurora": ["Aurora", "Aurora", "Aurora", "Aurora", "Aurora", "Aurora", "Aurora", "Aurora", "Aurora", "Aurora", "Aurora"],
    "Enum_tpl_terrace": ["Terrace", "Terrace", "Terrace", "Terrace", "Terrace", "Terrace", "Terrace", "Terrace", "Terrace", "Terrace", "Terrace"],
    "Obj_accessibility": ["Accessibility", "Accesibilidad", "Accessibilité", "Barrierefreiheit", "Accessibilità", "Acessibilidade", "Toegankelijkheid", "Ułatwienia dostępu", "アクセシビリティ", "辅助功能", "접근성"],
    "Prop_accessibility_highContrast": ["High contrast", "Alto contraste", "Contraste élevé", "Hoher Kontrast", "Contrasto elevato", "Alto contraste", "Hoog contrast", "Wysoki kontrast", "ハイ コントラスト", "高对比度", "고대비"],
    "Enum_hc_auto": ["Automatic (Windows setting)", "Automático (ajuste de Windows)", "Automatique (paramètre Windows)", "Automatisch (Windows-Einstellung)", "Automatico (impostazione di Windows)", "Automático (configuração do Windows)", "Automatisch (Windows-instelling)", "Automatycznie (ustawienie systemu Windows)", "自動 (Windows の設定)", "自动 (Windows 设置)", "자동(Windows 설정)"],
    "Enum_hc_on": ["On", "Activado", "Activé", "Ein", "Attivato", "Ativado", "Aan", "Włączone", "オン", "开", "켜기"],
    "Prop_accessibility_focusColor": ["Focus color", "Color del foco", "Couleur du focus", "Fokusfarbe", "Colore del focus", "Cor do foco", "Kleur focus", "Kolor fokusu", "フォーカスの色", "焦点颜色", "포커스 색"],
    "Prop_accessibility_focusWidth": ["Focus width", "Grosor del foco", "Épaisseur du focus", "Fokusbreite", "Spessore del focus", "Largura do foco", "Breedte focus", "Grubość fokusu", "フォーカスの幅", "焦点宽度", "포커스 두께"],
    "Prop_accessibility_minTextSize": ["Minimum text size", "Tamaño mínimo del texto", "Taille de texte minimale", "Minimale Textgröße", "Dimensione minima del testo", "Tamanho mínimo do texto", "Minimale tekstgrootte", "Minimalny rozmiar tekstu", "最小のテキスト サイズ", "最小文本大小", "최소 텍스트 크기"],
    "Prop_style_copyFormat": ["Copy or paste format", "Copiar o pegar formato", "Copier ou coller la mise en forme", "Format kopieren oder einfügen", "Copia o incolla il formato", "Copiar ou colar formatação", "Opmaak kopiëren of plakken", "Kopiuj lub wklej formatowanie", "書式のコピーまたは貼り付け", "复制或粘贴格式", "서식 복사 또는 붙여넣기"],
    "Prop_freeText_langNl": ["Dutch stopwords", "Palabras vacías en neerlandés", "Mots vides néerlandais", "Niederländische Stoppwörter", "Stopword olandesi", "Palavras vazias em neerlandês", "Nederlandse stopwoorden", "Niderlandzkie słowa pomijane", "オランダ語のストップワード", "荷兰语停用词", "네덜란드어 불용어"],
    "Prop_freeText_langPl": ["Polish stopwords", "Palabras vacías en polaco", "Mots vides polonais", "Polnische Stoppwörter", "Stopword polacche", "Palavras vazias em polonês", "Poolse stopwoorden", "Polskie słowa pomijane", "ポーランド語のストップワード", "波兰语停用词", "폴란드어 불용어"],
    "UI_Oversized": ["This selection covers {0} comments: more than the {1} this visual filters at once, so nothing was filtered.",
        "Esta selección abarca {0} comentarios: más de los {1} que este visual filtra de una vez, así que no se ha filtrado nada.",
        "Cette sélection couvre {0} commentaires : plus que les {1} que ce visuel filtre en une fois, donc rien n'a été filtré.",
        "Diese Auswahl umfasst {0} Kommentare – mehr als die {1}, die dieses Visual auf einmal filtert. Es wurde nichts gefiltert.",
        "Questa selezione comprende {0} commenti: più dei {1} che questo visual filtra in una volta, quindi non è stato filtrato nulla.",
        "Esta seleção abrange {0} comentários: mais do que os {1} que este visual filtra de uma vez, por isso nada foi filtrado.",
        "Deze selectie omvat {0} opmerkingen: meer dan de {1} die deze visual in één keer filtert, dus er is niets gefilterd.",
        "Ten wybór obejmuje {0} komentarzy: więcej niż {1}, które ten wizual filtruje naraz, więc nic nie zostało przefiltrowane.",
        "この選択は {0} 件のコメントにまたがります。このビジュアルが一度にフィルターできる {1} 件を超えるため、何もフィルターしていません。",
        "此选择涵盖 {0} 条评论，超过此视觉对象一次可筛选的 {1} 条，因此未进行任何筛选。",
        "이 선택은 댓글 {0}개에 해당합니다. 이 시각적 개체가 한 번에 필터링할 수 있는 {1}개를 넘어서 아무것도 필터링하지 않았습니다."],
    "UI_OversizedHow": ["Narrow the comments with a slicer or filter, then click the word again.",
        "Acota los comentarios con un segmentador o un filtro y vuelve a pulsar la palabra.",
        "Réduisez les commentaires avec un segment ou un filtre, puis cliquez à nouveau sur le mot.",
        "Grenzen Sie die Kommentare mit einem Datenschnitt oder Filter ein und klicken Sie erneut auf das Wort.",
        "Restringi i commenti con un filtro dati o un filtro, poi fai di nuovo clic sulla parola.",
        "Restrinja os comentários com uma segmentação ou um filtro e clique de novo na palavra.",
        "Beperk de opmerkingen met een slicer of filter en klik opnieuw op het woord.",
        "Zawęź komentarze fragmentatorem lub filtrem, a potem kliknij słowo ponownie.",
        "スライサーやフィルターでコメントを絞り込んでから、もう一度単語をクリックしてください。",
        "用切片器或筛选器缩小评论范围，然后再次单击该词。",
        "슬라이서나 필터로 댓글 범위를 좁힌 뒤 단어를 다시 클릭하세요."],
    "UI_LandingTagline": ["The words that matter, sized by how often they appear or by your measure.",
        "Las palabras que importan, con su tamaño según cuántas veces aparecen o según tu medida.",
        "Les mots qui comptent, dimensionnés selon leur fréquence ou selon votre mesure.",
        "Die Wörter, die zählen – nach Häufigkeit oder nach Ihrem Measure skaliert.",
        "Le parole che contano, dimensionate per frequenza o per la tua misura.",
        "As palavras que importam, dimensionadas pela frequência ou pela sua medida.",
        "De woorden die ertoe doen, geschaald naar hoe vaak ze voorkomen of naar je meting.",
        "Słowa, które mają znaczenie, w rozmiarze zależnym od częstości lub od miary.",
        "大切な言葉を、出現回数またはメジャーに応じた大きさで表示します。",
        "重要的词语，按出现次数或你的度量调整大小。",
        "중요한 단어를 등장 빈도나 측정값에 따라 크기를 정해 보여 줍니다."],
    "UI_LandingSteps": ["Get started", "Primeros pasos", "Pour commencer", "Erste Schritte", "Per iniziare", "Primeiros passos", "Aan de slag", "Pierwsze kroki", "はじめに", "入门", "시작하기"],
    "UI_LandingStep1": ["a column of words, or comments and answers as free text",
        "una columna de palabras, o comentarios y respuestas como texto libre",
        "une colonne de mots, ou des commentaires et réponses en texte libre",
        "eine Wortspalte oder Kommentare und Antworten als Freitext",
        "una colonna di parole, o commenti e risposte come testo libero",
        "uma coluna de palavras, ou comentários e respostas como texto livre",
        "een kolom met woorden, of opmerkingen en antwoorden als vrije tekst",
        "kolumna słów albo komentarze i odpowiedzi jako tekst swobodny",
        "単語の列、またはコメントや回答の自由記述テキスト",
        "一列词语，或作为自由文本的评论和回答",
        "단어 열 또는 자유 텍스트로 된 댓글과 응답"],
    "UI_LandingStep2": ["optional: without it, each word counts how often it appears",
        "opcional: sin ella, cada palabra cuenta cuántas veces aparece",
        "facultatif : sans elle, chaque mot compte ses occurrences",
        "optional: ohne Measure zählt jedes Wort, wie oft es vorkommt",
        "facoltativo: senza, ogni parola conta quante volte compare",
        "opcional: sem ela, cada palavra conta quantas vezes aparece",
        "optioneel: zonder meting telt elk woord hoe vaak het voorkomt",
        "opcjonalnie: bez niej każde słowo liczy swoje wystąpienia",
        "省略可: ない場合は各単語の出現回数を数えます",
        "可选：不设置时，每个词按出现次数计数",
        "선택 사항: 없으면 각 단어의 등장 횟수를 셉니다"],
    "UI_LandingStep3": ["then a shape, an orientation and a palette", "luego una forma, una orientación y una paleta",
        "puis une forme, une orientation et une palette", "dann eine Form, eine Ausrichtung und eine Palette",
        "poi una forma, un orientamento e una tavolozza", "depois uma forma, uma orientação e uma paleta",
        "daarna een vorm, een richting en een palet", "potem kształt, orientacja i paleta",
        "次に形、向き、パレットを選びます", "然后选择形状、方向和调色板", "그다음 모양, 방향, 팔레트를 고르세요"],
    "UI_LandingFreeChip": ["Free", "Gratis", "Gratuit", "Kostenlos", "Gratis", "Grátis", "Gratis", "Bezpłatny", "無料", "免费", "무료"],
    "UI_LandingFree": ["Every feature, no licence: shapes, icons, free text in eight languages and sentiment colours.",
        "Todas las funciones, sin licencia: formas, iconos, texto libre en ocho idiomas y colores de sentimiento.",
        "Toutes les fonctions, sans licence : formes, icônes, texte libre en huit langues et couleurs de sentiment.",
        "Alle Funktionen ohne Lizenz: Formen, Symbole, Freitext in acht Sprachen und Stimmungsfarben.",
        "Tutte le funzioni, senza licenza: forme, icone, testo libero in otto lingue e colori del sentiment.",
        "Todas as funções, sem licença: formas, ícones, texto livre em oito idiomas e cores de sentimento.",
        "Alle functies, zonder licentie: vormen, pictogrammen, vrije tekst in acht talen en sentimentkleuren.",
        "Wszystkie funkcje bez licencji: kształty, ikony, tekst swobodny w ośmiu językach i kolory nastroju.",
        "すべての機能をライセンスなしで: 形、アイコン、8 言語の自由記述、感情の色分け。",
        "全部功能，无需许可证：形状、图标、八种语言的自由文本和情绪配色。",
        "모든 기능을 라이선스 없이: 모양, 아이콘, 8개 언어 자유 텍스트, 감성 색상."],
    "UI_LandingHelpTitle": ["Help", "Ayuda", "Aide", "Hilfe", "Guida", "Ajuda", "Help", "Pomoc", "ヘルプ", "帮助", "도움말"],
    "UI_LandingGuide": ["Guide", "Guía", "Guide", "Anleitung", "Guida", "Guia", "Handleiding", "Przewodnik", "ガイド", "指南", "가이드"],
    "UI_LandingGuideSub": ["support page", "página de soporte", "page d'assistance", "Supportseite", "pagina di supporto", "página de suporte", "ondersteuningspagina", "strona pomocy", "サポート ページ", "支持页面", "지원 페이지"],
    "UI_LandingProduct": ["Product page", "Página del producto", "Page produit", "Produktseite", "Pagina del prodotto", "Página do produto", "Productpagina", "Strona produktu", "製品ページ", "产品页面", "제품 페이지"],
    "UI_LandingVideo": ["Video", "Vídeo", "Vidéo", "Video", "Video", "Vídeo", "Video", "Wideo", "動画", "视频", "동영상"],
    "UI_GuideTitle": ["Setup tips", "Consejos de configuración", "Conseils de configuration", "Einrichtungstipps", "Suggerimenti", "Dicas de configuração", "Instellingstips", "Wskazówki", "設定のヒント", "设置提示", "설정 팁"],
    "UI_GuideFields": ["Fields:", "Campos:", "Champs :", "Felder:", "Campi:", "Campos:", "Velden:", "Pola:", "フィールド:", "字段:", "필드:"],
    "UI_GuideStyle": ["Try a style:", "Prueba un estilo:", "Essayez un style :", "Stil ausprobieren:", "Prova uno stile:", "Experimente um estilo:", "Probeer een stijl:", "Wypróbuj styl:", "スタイルを試す:", "试用样式:", "스타일 사용해 보기:"],
    "UI_GuideShape": ["Shape:", "Forma:", "Forme :", "Form:", "Forma:", "Forma:", "Vorm:", "Kształt:", "形:", "形状:", "모양:"],
    "UI_GuideIcon": ["Icon", "Icono", "Icône", "Symbol", "Icona", "Ícone", "Pictogram", "Ikona", "アイコン", "图标", "아이콘"],
    "UI_GuideClose": ["Hide tips (Format → Style template)", "Ocultar consejos (Formato → Plantilla de estilo)", "Masquer les conseils (Format → Modèle de style)", "Tipps ausblenden (Format → Stilvorlage)", "Nascondi suggerimenti (Formato → Modello di stile)", "Ocultar dicas (Formatar → Modelo de estilo)", "Tips verbergen (Opmaak → Stijlsjabloon)", "Ukryj wskazówki (Format → Szablon stylu)", "ヒントを非表示 (書式 → スタイル テンプレート)", "隐藏提示(格式 → 样式模板)", "팁 숨기기(서식 → 스타일 템플릿)"],
    "Prop_style_guide": ["Show setup tips", "Mostrar consejos de configuración", "Afficher les conseils de configuration", "Einrichtungstipps anzeigen", "Mostra i suggerimenti", "Mostrar dicas de configuração", "Instellingstips weergeven", "Pokaż wskazówki", "設定のヒントを表示", "显示设置提示", "설정 팁 표시"],
}


def leer(lang):
    p = os.path.join(R, "stringResources", lang, "resources.resjson")
    return json.load(io.open(p, encoding="utf-8-sig")) if os.path.exists(p) else {}


def escribir(lang, d):
    p = os.path.join(R, "stringResources", lang, "resources.resjson")
    os.makedirs(os.path.dirname(p), exist_ok=True)
    io.open(p, "w", encoding="utf-8", newline="\n").write(json.dumps(dict(sorted(d.items())), ensure_ascii=False, indent=2) + "\n")


def main():
    en = leer("en-US")
    for k, v in NUEVAS.items():
        en[k] = v[0]
    src = io.open(os.path.join(R, "src", "visual.ts"), encoding="utf-8").read()
    codigo = dict(re.findall(r'(?:this|self)\.t\(\s*"([A-Za-z0-9_]+)"\s*,\s*"((?:[^"\\]|\\.)*)"', src))
    for k, v in codigo.items():
        en.setdefault(k, json.loads('"' + v + '"'))
    escribir("en-US", en)
    todas = {}
    sin = set()
    for i, lang in enumerate(LANGS):
        d = leer(lang)
        for k, e in en.items():
            if k in NUEVAS:
                d[k] = NUEVAS[k][i + 1]
            elif k not in d:
                d[k] = e
                sin.add(k)
        escribir(lang, d)
        todas[lang] = d
    pt = dict(todas["pt-BR"])
    for k in NUEVAS:
        s = pt[k]
        for a, b in PT_PT:
            s = re.sub(r"\b" + re.escape(a) + r"\b", b, s)
        pt[k] = s
    viejo_pt = leer("pt-PT")
    viejo_pt.update({k: pt[k] for k in pt if k not in viejo_pt or k in NUEVAS})
    escribir("pt-PT", viejo_pt)
    todas["pt-PT"] = viejo_pt
    caps = io.open(os.path.join(R, "capabilities.json"), encoding="utf-8").read()
    runtime = sorted(k for k in en if f'"{k}"' not in caps)
    tabla = {l: {k: d[k] for k in runtime if d.get(k) and d[k] != en[k]} for l, d in todas.items()}
    io.open(os.path.join(R, "src", "strings.ts"), "w", encoding="utf-8", newline="\n").write(
        "/**\n * Traducciones de los textos que escribe el propio visual (botones, asistente, avisos, ayudas).\n"
        " * Power BI Desktop solo resuelve con getDisplayName las claves declaradas en capabilities.json, así\n"
        " * que estas viajan en el bundle. Generado por tools/i18n.py: no editar a mano.\n */\n"
        "export const STRINGS: Record<string, Record<string, string>> = " + json.dumps(tabla, ensure_ascii=False, indent=2) + ";\n")
    print("claves", len(en), "| en el bundle", len(runtime), "| sin traducir (en inglés):", sorted(sin))


if __name__ == "__main__":
    main()
