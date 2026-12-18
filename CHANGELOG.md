# Changelog

## 1.2.0.0 — December 2026

- **Clicking a word in Text mode filters every comment that contains it.** Before, the filter stopped at the first 200 rows without saying so. The visual now filters on the comment text itself, so the rest of the page shows exactly those comments. Ctrl+click adds words; clicking the same word again clears it. If a selection covers more than 2,000 different comments, nothing is filtered and the visual says why and how to narrow it.
- **Style templates of the TCViz collection:** Report theme (new default: the report's theme colours), Classic, Boardroom, Ledger, Editorial, Signal, Aurora and Terrace, the same six styles as the other TCViz visuals, plus Bold, Monochrome and Poster. *Clean* is now called *Classic*, and *Editorial* is the collection's style (white, serif). A report that never chose a template now opens with Report theme.
- **Six new palettes** from the collection styles (Boardroom, Ledger, Editorial, Signal, Aurora, Terrace): 38 palettes, 17 colour-blind safe.
- **Copy or paste format** (Format → Style template): copies this cloud's format to another Word Cloud, without the data or the field wells.
- **Font sizes in points**, like the rest of Power BI: Smallest and Largest font size (8 and 48 pt by default) and Smallest fill size. Sizes you typed yourself in 1.1 were pixels and are now read as points, so they look about a third larger: lower them if needed.
- **Accessibility card:** High contrast (Auto or On), Focus color, Focus width and Minimum text size, which also raises the smallest words and the fill words.
- **Dutch and Polish stopwords**, also found by the automatic language detection.
- The start screen shows the new icon and says eight languages.
- If the Text column's name cannot be read as Table.Column, a click selects the rows of the word (up to 1,000) instead of filtering by text.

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
