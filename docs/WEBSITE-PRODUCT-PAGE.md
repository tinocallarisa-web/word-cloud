# Website product page — Word Cloud by TCViz 1.2.0.0

Entry for `C:\tcviz\web\src\data.jsx` (array `PRODUCTS`, replaces the `word-cloud` entry). Copy it **when Microsoft
publishes 1.2** (skill `tcviz-publicada`), then raise `?v=` of the screenshot and the infographic, and
`node scripts/build.js`.

The infographic of the offer (`assets/infographic.png`) is generated from this entry by `tools/gen_infographic.py`:
correct the entry, not the image.

```js
  {
    id: "word-cloud",
    docs: "https://tinocallarisa-web.github.io/word-cloud/support.html",
    certified: false,
    screenshot: "/logos/screenshots/word-cloud.png?v=2",
    infographic: "/logos/screenshots/word-cloud-infographic.png?v=3",
    appSource: "https://marketplace.microsoft.com/en-us/product/tino_callarisa.word-cloud-tcviz?tab=Overview",
    youtube: "https://www.youtube.com/watch?v=CiEDU32DSj4",
    guide: "/guides/word-cloud.html",
    name: "Word Cloud by TCViz",
    icon: "/logos/icons/word-cloud-nord.png",
    tagline: "Free word cloud for survey text and comments: shapes, icons and sentiment colours.",
    category: "Text",
    price: 0,
    version: "1.2.0.0",
    updated: "2026-12-18",
    downloads: 0,
    rating: 0,
    tags: ["Word cloud", "Survey comments", "Text analysis", "Free"],
    summary: "Word Cloud by TCViz shows what people said, in which language, and whether they said it happily. It takes a column of words or raw survey comments, detects the language, removes filler words in eight languages and counts the rest. Shape the cloud as a circle, an icon, your own text or your logo, and colour it by value, by sentiment or with 38 palettes, 17 of them colour-blind safe. Version 1.2 filters every comment that contains the word you click, adds the Report theme and the six TCViz collection styles, copy and paste of the format between clouds, font sizes in points, an Accessibility card, and Dutch and Polish. Free: every feature, no licence, no watermark.",
    freemium: null,
    features: [
      "Words mode: one word or phrase per row, sized by a measure or by how often it appears",
      "Free-text mode: splits comments into words and removes stopwords in English, Spanish, Portuguese, French, German, Italian, Dutch and Polish",
      "Detects which of those languages your text uses; two-word phrases, minimum length and an exclusion list",
      "Sentiment without DAX: each word takes the average score of the comments that mention it",
      "Shapes: rectangle, circle, ellipse, diamond, triangle, hexagon, 42 icons, your own text or your logo",
      "Style templates: Report theme, Classic, Boardroom, Ledger, Editorial, Signal, Aurora, Terrace, Bold, Monochrome, Poster",
      "Copy or paste format from one Word Cloud to another, without the data",
      "38 palettes (17 colour-blind safe), theme colours, gradients and conditional formatting (fx)",
      "Horizontal, vertical, mixed or custom angles; a fixed seed draws the same cloud every time",
      "Click a word to filter the page; in free-text mode it filters every comment that contains it (up to 2,000 different comments)",
      "Bookmarks, drilldown, keyboard navigation, high contrast, focus colour, minimum text size and format on the canvas",
      "Start screen with the three steps, and setup tips while you edit: which wells are filled, the style templates and the shapes in one click",
      "Twelve languages for every text of the visual — tooltip, warnings, start screen and tips — in Power BI Desktop too; dynamic format strings in the tooltip",
      "100% free: no licence, no watermark"
    ],
    dataRoles: [
      { role: "Words", kind: "Grouping", required: "One of the two", desc: "One word or phrase per row." },
      { role: "Text (free text)", kind: "Grouping", required: "One of the two", desc: "Comments, answers or reviews; the visual splits them into words." },
      { role: "Size", kind: "Measure", required: "No", desc: "Word size. Without it, how often the word appears." },
      { role: "Color value", kind: "Measure", required: "No", desc: "A measure that colours each word, such as a satisfaction score." },
      { role: "Shape image", kind: "Measure", required: "No", desc: "A Base64 image from your model, such as your logo." },
      { role: "Tooltips", kind: "Measure", required: "No", desc: "Extra values shown on hover." }
    ],
    quickStart: [
      "Install Word Cloud by TCViz from Microsoft AppSource",
      "Drag a column of words to Words, or survey comments to Text (free text)",
      "Optional: a measure to Size; a score to Color value for sentiment",
      "Pick a style template, a shape and an orientation in the Format pane"
    ],
    formattingPane: [
      { group: "Style template", items: ["Report theme, Classic, six collection styles, Bold, Monochrome, Poster", "Copy or paste format", "Show setup tips"] },
      { group: "Words and free text", items: ["Maximum words, font sizes and scale", "Stopword languages, minimum length, exclusions, two-word phrases"] },
      { group: "Layout and colours", items: ["Shape, icon, text or image", "Orientation and angles", "Palettes, gradients, sentiment and fx colour"] },
      { group: "Accessibility", items: ["High contrast", "Focus color and width", "Minimum text size"] }
    ],
  },
```
