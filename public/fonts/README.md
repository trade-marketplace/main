# Fonts (self-hosted)

The full design reference files are in `docs/design/fonts/`. The served paths match the `@font-face` rules in `src/styles/tokens.css`,
so don't move or rename them without updating that file (Matt reviews both).

| File | Used as | Licence |
|---|---|---|
| `roboto-flex/RobotoFlex.woff2` | `Trade Display` (wght 900, wdth 151, opsz 28) and `Trade UI` (wdth 100, opsz 14). Reference file for the web build, email, payment fields and share images. | SIL Open Font License 1.1, see `roboto-flex/OFL.txt`. Copyright 2017 The Roboto Flex Project Authors. |
| `roboto-flex/RobotoFlex-Web.woff2` | Browser font for Trade Display and Trade UI. Full glyph set and the weight, width and optical size axes. | Same SIL Open Font License 1.1. |
| `material-symbols/MaterialSymbolsRounded.woff2` | `Material Symbols Rounded` icons, subset from the design reference (ligatures, e.g. `search`). | Apache License 2.0, see `material-symbols/LICENSE`. Copyright Google LLC. |

| `roboto-flex/RobotoFlex-Display.ttf`, `roboto-flex/RobotoFlex-UI.ttf` | Only for the share images (`src/server/share-image.tsx`). Static instances of the same font at the Display (wght 900, wdth 151, opsz 28) and UI (wght 400, wdth 100, opsz 14) settings, because next/og can't read WOFF2 or variable fonts. Made by `scripts/brand/og-fonts.py`; not used by any web page. | Same OFL 1.1 licence (a modified version, which the OFL allows; Roboto Flex has no Reserved Font Name). |

- The web font and icons are preloaded from the root layout (`src/lib/fonts.ts`). Text fonts use `font-display: swap`; the icon font
  keeps `block` from the tokens file so raw icon names don't flash while it loads.
- The OFL lets us bundle and serve the font with the app. It must keep its licence file and must not be sold on its
  own. Apache 2.0 needs the licence and copyright notice kept with the file.

## Regenerating the web fonts

Run `python3 scripts/brand/web-font.py` with `fonttools[woff]` installed to pin the unused Roboto Flex axes
at their original defaults. The web font regression test compares sample text against the original in Chromium.


Run `python3 scripts/brand/subset-symbols.py` with Node 22, the repo's npm dependencies and Python's
`fonttools[woff]` installed. The script selects ligatures from the original design font by checking string
values throughout the app, including names chosen from status tables and service-job tuples. It retains
recognised names even where a string has other uses, along with both FILL values. The remaining axes use the values from `Icon.module.css`. Keep icon names as complete string literals in the app's source so future changes are picked up.
The Chromium font-coverage test compares the subset with the reference for the current source inventory.
