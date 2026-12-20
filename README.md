# SignLane

**Fill, sign & permanently redact PDFs — 100% in your browser.** No upload, no sign-up, no daily limit.

Live: https://signlane.runlocaltools.com/

## What it does

- **AcroForm auto-detection** — text fields, checkboxes, radio groups, dropdowns and signature fields are detected with pdf-lib and become editable directly on the rendered page.
- **Free placement tools** — Text, Check ✓, Date stamps anywhere on any page (flat PDFs included); move, resize, recolor, edit, undo.
- **Signatures** — Draw with mouse/touch/stylus on a canvas pad, type in a handwriting font (Great Vibes / Nanum Pen Script), or generate initials from a name; place, drag and resize on any page. Optional local-only "remember on this device".
- **True permanent redaction** — drag rectangles over sensitive areas. On export every redacted page is rasterized at 150/200/300 DPI (default 200) into a brand-new PDF containing only that image page, so the original text stream, fonts, links and annotations are not copied into the output and cannot be copied, searched or extracted.
- **Export** — immediate download (`<name>-signlane.pdf`). Form flattening optional (always on when a redaction is applied); non-redacted pages keep vector text and fonts.
- **Multilingual UI** — English (default), 한국어, 日本語, Español, Deutsch (`?lang=ko` also works).
- **Privacy** — zero uploads, zero third-party requests, no cookies, no analytics. All libraries and fonts are served from this site.

## Stack

| Purpose | Library | License |
|---|---|---|
| PDF editing / forms / drawing | pdf-lib 1.17.1 | MIT |
| Custom font embedding | @pdf-lib/fontkit 1.1.1 | MIT |
| PDF rendering & redaction rasterization | pdf.js (pdfjs-dist 5.x) | Apache-2.0 |
| Handwriting & Korean fonts | Great Vibes, Nanum Pen Script, NanumGothic | OFL 1.1 |

See [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

## Structure

```
site/
├── index.html            # landing + full tool UI (5 languages)
├── faq.html / about.html / privacy.html / 404.html
├── assets/
│   ├── app.js            # whole application (ES module)
│   ├── style.css
│   ├── favicon.svg, og-image.png
│   ├── samples/          # sample-form.pdf, sample-plain.pdf, sample-rotated.pdf (in-app sample)
│   └── vendor/           # pdf-lib, fontkit, pdf.js, fonts (+ OFL texts)
└── tests/
    ├── make_fixtures.py  # generates the synthetic sample PDFs
    ├── fixtures/         # sample-form.pdf (AcroForm), sample-plain.pdf (flat), sample-rotated.pdf (/Rotate 90)
    ├── e2e.py            # local headless-Chromium E2E (all features + PDF re-parse)
    └── test_live.py      # live E2E against GitHub Pages
```

## Tests

```bash
cd work/pdf-tool/site
python3 tests/make_fixtures.py        # regenerate fixtures (needs reportlab)
FONTCONFIG_FILE=/workspace/work/ocr-tool/tests_dev/fonts.conf \
LD_LIBRARY_PATH=/workspace/.tmp/sysroot/usr/lib/x86_64-linux-gnu \
python3 tests/e2e.py                  # local E2E
python3 tests/test_live.py            # live E2E (after deploy)
```

The E2E loads real synthetic PDFs in headless Chromium, fills AcroForm fields (including Korean text), adds text/check/date, draws and types signatures, creates initials, draws redaction rectangles, exports, then re-parses the downloaded PDF with PyMuPDF to verify: field values and added text are present, redacted pages contain no extractable text at all and show solid black pixels in the redaction area, non-redacted pages keep their text layer, and no upload request ever occurs.

## Deploy (GitHub Pages)

This folder is a flat static site; the repository root (`main`) is published with GitHub Pages (`/` root). `.nojekyll` disables Jekyll processing.
