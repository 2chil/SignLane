# Third-party licenses — SignLane

SignLane is a static, client-side web tool. All third-party code and fonts are bundled with the site (no CDN requests). Commercial use is permitted by every license listed below.

| Component | Version | License | Copyright / Source |
|---|---|---|---|
| pdf-lib (`assets/vendor/pdf-lib.min.js`) | 1.17.1 | MIT | Copyright (c) 2019 Andrew Dillon — https://github.com/Hopding/pdf-lib |
| @pdf-lib/fontkit (`assets/vendor/fontkit.umd.min.js`) | 1.1.1 | MIT | Copyright (c) 2017 Devon Govett — https://github.com/Hopding/fontkit |
| pdf.js (`assets/vendor/pdf.min.mjs`, `pdf.worker.min.mjs`) | 5.x (pdfjs-dist) | Apache-2.0 | Copyright 2024 Mozilla Foundation — https://github.com/mozilla/pdf.js |
| Great Vibes (`assets/vendor/fonts/GreatVibes-Regular.ttf`) | Google Fonts | SIL Open Font License 1.1 | Copyright 2011 The Great Vibes Project Authors — https://fonts.google.com/specimen/Great+Vibes |
| Nanum Pen Script (`assets/vendor/fonts/NanumPenScript-Regular.ttf`) | Google Fonts (subset: Latin + Hangul syllables) | SIL Open Font License 1.1 | Copyright 2010 NAVER Corp. — https://fonts.google.com/specimen/Nanum+Pen+Script |
| NanumGothic (`assets/vendor/fonts/NanumGothic-Regular.ttf`) | Google Fonts | SIL Open Font License 1.1 | Copyright 2010 NAVER Corp. — https://fonts.google.com/specimen/Nanum+Gothic |

The full license texts for the OFL fonts are included next to the font files:

- `assets/vendor/fonts/GreatVibes-OFL.txt`
- `assets/vendor/fonts/NanumPenScript-OFL.txt`
- `assets/vendor/fonts/NanumGothic-OFL.txt`

pdf-lib and fontkit are distributed under the MIT License; pdf.js is distributed under the Apache License, Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0). Their license headers are retained in the bundled files.

`NanumPenScript-Regular.ttf` was subset (Latin, punctuation, Hangul Jamo and Hangul syllables) with fontTools for web delivery; the OFL permits modification and redistribution under the same license.
