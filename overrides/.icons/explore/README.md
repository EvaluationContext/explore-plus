The Explore+ mark: a plus sign inside square brackets, `[+]`. DAX writes a column or a measure in square brackets, so the mark reads as a field reference whose name is the plus in Explore+. It is three strokes in `currentColor` on a 24-unit box (two brackets and a plus), so it scales with the text like the other icons and follows the colour scheme. It is this project's own drawing and is not derived from any other mark. It is not a Microsoft, Power BI or Fabric logo.

- `:explore-logo:` in the docs, where Explore+ itself is the subject.
- `[project.theme.icon] logo` in `zensical.toml`, the site header.
- `overrides/assets/images/favicon.svg` is the same drawing in white on a rounded square of the app's green (`--xp-brand`, `#117865`), since a favicon has no text colour to inherit.
- `docs/assets/images/social-card.svg` uses the same drawing on the link preview image, and `social-card.png` is that file rendered at 1200 by 630 (open the SVG in a browser at that size and save a screenshot over the PNG).

Zensical caches inlined icons in `.cache/` at the repo root. Delete it, or build with `--clean`, after changing anything here.
