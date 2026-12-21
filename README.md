# SignLane

**Fill, sign & permanently redact PDFs — 100% in your browser.** No upload, no sign-up, no daily limit.

Live: https://signlane.runlocaltools.com/

## What it does

- **AcroForm auto-detection** — text fields, checkboxes, radio groups, dropdowns and signature fields are detected with pdf-lib and become editable directly on the rendered page.
- **Free placement tools** — Text, Check ✓, Date stamps anywhere on any page (flat PDFs included); move, resize, recolor, edit, undo.
- **Signatures** — Draw with mouse/touch/stylus on a canvas pad, type in a handwriting font (Great Vibes / Nanum Pen Script), or generate initials from a name; place, drag and resize on any page. Optional local-only "remember on this device".
- **True permanent redaction** — drag rectangles over sensitive areas. On export every redacted page is rasterized at 150/200/300 DPI (default 200) into a brand-new PDF containing only that image page, so the original text stream, fonts, links and annotations are not copied into the output and cannot be copied, searched or extracted.
- **Export** — immediate download (`<name>-signlane.pdf`). Form flattening optional (always on when a redaction is applied); non-redacted pages keep vector text and fonts.
- **SignLane Pro ($9 one-time, Gumroad)** — batch queue for multiple PDFs with one ZIP download, 300 DPI redaction, unlimited saved signatures on the device, Gumroad license key verification (`api.gumroad.com/v2/licenses/verify`, key verified in the browser and kept in `localStorage.signlane_pro_license`). Free tool stays free and unlimited (150/200 DPI redaction, 1 saved signature).
- **Multilingual UI** — English (default), 한국어, 日本語, Español, Deutsch (`?lang=ko` also works).
- **Privacy** — documents never leave the browser. No accounts, no cookies of our own. Google Analytics 4 (`G-2BGCGD3G3T`) loads with Google Consent Mode v2 (all signals denied by default) and runs only after the visitor accepts analytics cookies in the bottom banner (`assets/consent.js`, `localStorage.signlane_consent`, footer "Cookie settings"). The only other optional third-party call is the Gumroad license check when a Pro key is activated.
- **Long-tail pages** — `sign-pdf.html`, `fill-pdf-form.html`, `redact-pdf.html`, `docusign-alternative.html`, `free-pdf-signer-no-upload.html` (canonical/OG/hreflang/JSON-LD on `https://signlane.runlocaltools.com/`).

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
├── sign-pdf.html, fill-pdf-form.html, redact-pdf.html, docusign-alternative.html, free-pdf-signer-no-upload.html
├── faq.html / about.html / privacy.html / 404.html
├── assets/
│   ├── app.js            # whole application (ES module): tool + Pro license + batch/ZIP
│   ├── consent.js        # cookie consent banner (Consent Mode v2)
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

This folder is a flat static site; the repository root (`main`) is published with GitHub Pages (`/` root) at the custom domain `signlane.runlocaltools.com` (`CNAME`). `.nojekyll` disables Jekyll processing.

## GA4 / consent notes

- GA4 property **SignLane** (ID 571191299, account Save Image As 421456312) → web stream `SignLane` (ID 16600063329), measurement ID **G-2BGCGD3G3T**, stream URL `https://signlane.runlocaltools.com`.
- Key events registered in GA4: `pdf_loaded`, `signature_placed`, `redaction_applied`, `pdf_exported`, `pro_cta_click` (no default value). Additional events: `pro_gate_click`, `pro_activate`, `pro_deactivate`, `signature_saved`, `batch_open`, `batch_add_files`, `batch_start`, `batch_complete`, `zip_download`.
- Every HTML `<head>` carries the Consent Mode v2 default-deny snippet + gtag.js (`G-2BGCGD3G3T`); `assets/consent.js` draws the banner, stores the choice in `localStorage.signlane_consent` and injects the footer **Cookie settings** button. Policy details: `privacy.html#cookies`.
