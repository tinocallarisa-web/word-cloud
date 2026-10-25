# Changelog

## 1.1.0.0 — October 2026

- **Start screen** of the TCViz series when the visual has no fields: the three steps and links to the guide, the product page and the video, in three sizes. Links open only on a click, through Power BI.
- **Setup tips while you edit:** which field wells are filled, the style templates and the shapes in one click. Close them with ✕; they come back from Format → Style template → Show setup tips. Never shown in reading view.
- **Dynamic format strings:** when the Size measure (or a tooltip measure) has a dynamic format string, the tooltip and the screen-reader label use the format of each row.
- **Every text of the visual in 12 languages in Power BI Desktop too:** the tooltip, warnings, start screen and tips travel inside the visual (Desktop only translates the Format pane by itself).
- Interactions follow `hostCapabilities.allowInteractions`.

## 1.0.0.0 — October 2026

First release.

- Words or free text (stopwords in en, es, pt, fr, de, it; automatic language detection; minimum length; exclusion list; two-word phrases). In free text, Color value is averaged over the rows that contain each word.
- Shapes: rectangle, circle, ellipse, diamond, triangle, hexagon, 42 icons, text, image from the model; silhouette, outline and dense fill.
- 32 palettes (17 colour-blind safe), theme colours, single colour with fx, gradients by size or measure, sentiment.
- Style templates: Clean, Bold, Editorial, Monochrome, Poster.
- Orientation: horizontal, vertical, mixed, custom angles; jitter and fixed seed.
- Cross-filtering, multi-select, highlighting, bookmarks, drilldown, tooltips and report page tooltips, context menu, on-object formatting, fetchMoreData past 30,000 rows, warning icon.
- Keyboard navigation, ARIA labels, high contrast. Format pane in 12 languages.
