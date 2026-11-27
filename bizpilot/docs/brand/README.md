# BizPilot brand

Source: `logo-source.jpg` (supplied by the owner). Every in-app asset is generated from it by
`app/tool/make_brand_assets.py`: flat brand colours, colour-to-alpha edges, 2x resolution.

| Token | Hex | Use |
|---|---|---|
| Mint | `#00ECBB` | Top bowl of the B; brand gradient start, highlights |
| Sky | `#00A5FF` | Stem; secondary blue |
| Blue | `#015AFF` | Lower bowl; primary actions |
| Navy | `#000026` | Logo background; splash, welcome, brand headers |

- **Brand gradient** (mint → sky → blue): centre "+" button, Commercial Partner, success check, charts.
- **Logo on light backgrounds:** use the mark as is (transparent PNG).
- **Logo on blue:** avoid; put it on navy instead (contrast).
- **Generated:** `app/assets/brand/logo_mark.png`, `logo_part_{mint,sky,blue}.png` (intro animation),
  Android/iOS launcher icons, Android/iOS launch screens, web icons and favicon.
