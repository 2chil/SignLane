#!/usr/bin/env python3
"""SignLane end-to-end test (local static server + headless Chromium).

Loads real synthetic PDFs (AcroForm form + flat PDF), drives the real UI:
  * AcroForm auto-detection and filling (text incl. Korean, checkbox, radio, dropdown)
  * free Text / Check / Date placement, editing, resizing, dragging, undo, delete
  * drawn signature, typed cursive signature, auto-generated initials
  * permanent redaction drag on a confidential text block
  * export + download, then RE-PARSES the downloaded PDF with PyMuPDF / pypdf:
      - field values, Korean text and added text are present
      - redacted page contains NO extractable text at all, shows black pixels in
        the redaction area and is a full-page raster image at the chosen DPI
      - non-redacted page keeps its original vector text layer
      - form flattening ON removes widgets; flattening OFF keeps editable fields
  * network audit: every request is a GET to 127.0.0.1, no bodies, no upload
  * zero page errors, console errors and failed requests
  * multilingual UI, error handling, static pages, mobile layout

Run from anywhere:
    FONTCONFIG_FILE=/workspace/work/ocr-tool/tests_dev/fonts.conf \
    LD_LIBRARY_PATH=/workspace/.tmp/sysroot/usr/lib/x86_64-linux-gnu \
    python3 tests/e2e.py
"""
import asyncio
import functools
import http.server
import json
import math
import pathlib
import re
import sys
import threading
import urllib.request
import warnings
import zipfile
import xml.etree.ElementTree as ET
from datetime import datetime
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

warnings.filterwarnings("ignore")
import fitz  # PyMuPDF
import pypdf
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent          # site/
FIX = ROOT / "tests" / "fixtures"
SHOTS = ROOT.parent / "screenshots"
OUT = ROOT.parent / "test-output"
SHOTS.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)

BASE_TZ = ZoneInfo("Asia/Seoul")
TODAY_KO = datetime.now(BASE_TZ)
EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
TODAY_EN = f"{EN_MONTHS[TODAY_KO.month - 1]} {TODAY_KO.day}, {TODAY_KO.year}"
TODAY_KO_STR = f"{TODAY_KO.year}년 {TODAY_KO.month}월 {TODAY_KO.day}일"

ALLOWED_HOSTS = {"127.0.0.1", "localhost"}
GA_SUFFIXES = ("google-analytics.com", "analytics.google.com", "googletagmanager.com")
GUMROAD_VERIFY_URL = "https://api.gumroad.com/v2/licenses/verify"
GUMROAD_PRODUCT_URL = "https://2chil.gumroad.com/l/signlane-pro"
results = []


def is_ga_host(host):
    return any(host == sfx or host.endswith("." + sfx) for sfx in GA_SUFFIXES)


async def stub_ga(context):
    """Serve the GA tag and collect endpoints locally so the audit stays deterministic and offline."""
    async def handler(route):
        url = route.request.url
        if "googletagmanager.com" in url:
            await route.fulfill(status=200, content_type="application/javascript", body="/* GA stub for offline tests: dataLayer is inspected directly */")
        else:
            await route.fulfill(status=204, content_type="text/plain", body="")
    await context.route("https://www.googletagmanager.com/**", handler)
    await context.route("https://*.google-analytics.com/**", handler)
    await context.route("https://*.analytics.google.com/**", handler)


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail else ""), flush=True)
    return ok


def norm(text):
    return re.sub(r"\s+", " ", text or "").strip()


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def start_server():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, port


# --------------------------------------------------------------------------- #
# Browser helpers
# --------------------------------------------------------------------------- #

async def attach_audit(page, bucket):
    def on_request(req):
        bucket["requests"].append({
            "method": req.method, "url": req.url,
            "body": req.post_data, "type": req.resource_type,
        })
    page.on("request", on_request)
    page.on("pageerror", lambda e: bucket["page_errors"].append(str(e)))
    page.on("console", lambda m: bucket["console_errors"].append(m.text) if m.type == "error" else None)
    page.on("requestfailed", lambda r: bucket["failed"].append(f"{r.method} {r.url}"))


def new_bucket():
    return {"requests": [], "page_errors": [], "console_errors": [], "failed": []}


def audit_requests(bucket, label, extra_forbidden=()):
    reqs = bucket["requests"]
    def host_of(r):
        return urlparse(r["url"]).hostname or ""
    verify = [r for r in reqs if host_of(r) == "api.gumroad.com"]
    doc_reqs = [r for r in reqs if not is_ga_host(host_of(r)) and host_of(r) != "api.gumroad.com"]
    methods = sorted(set(r["method"] for r in doc_reqs))
    hosts = sorted(set(host_of(r) for r in doc_reqs))
    bodies = [r["url"] for r in doc_reqs if r["body"]]
    leaked = []
    for r in doc_reqs:
        low = r["url"].lower()
        for token in ("sample-form.pdf", "sample-plain.pdf", *extra_forbidden):
            # GETs for the in-app sample files are fine; nothing else may name a file.
            if token in low and "/assets/samples/" not in low:
                leaked.append(r["url"])
    check(f"{label}: every document request is GET (0 uploads)", methods == ["GET"], str(methods))
    check(f"{label}: no document request carried a body", not bodies, str(bodies[:3]))
    check(f"{label}: only localhost contacted for documents (GA requests stubbed)", set(hosts) <= ALLOWED_HOSTS, str(hosts))
    check(f"{label}: no uploaded file name in any request URL", not leaked, str(leaked[:3]))
    if verify:
        check(f"{label}: Gumroad verify called only via the mocked POST endpoint",
              all(r["method"] == "POST" and r["url"].split("?")[0] == GUMROAD_VERIFY_URL and "license_key=" in (r["body"] or "") for r in verify),
              f"{len(verify)} calls")
    ga = [r for r in reqs if is_ga_host(host_of(r))]
    ga_bodies = [r["url"] for r in ga if r["body"] and "cid=" not in r["url"] and "tid=G-2BGCGD3G3T" not in r["url"]]
    check(f"{label}: analytics traffic goes only to Google Analytics endpoints", not ga_bodies, str(ga_bodies[:2]))


def audit_errors(bucket, label):
    check(f"{label}: zero page errors", not bucket["page_errors"], str(bucket["page_errors"][:2]))
    check(f"{label}: zero console errors", not bucket["console_errors"], str(bucket["console_errors"][:2]))
    check(f"{label}: zero failed requests", not bucket["failed"], str(bucket["failed"][:2]))


async def point_in_page(page, page_index, fx, fy):
    """Scroll both the pages container and the window so the target point is visible, then return its viewport coords."""
    await page.evaluate(
        """([idx, fx, fy]) => {
          const ov = document.querySelector(`.page[data-page="${idx}"] .page-overlay`);
          const container = document.getElementById('pagesViewport');
          if (!ov || !container) return;
          const cr = container.getBoundingClientRect();
          const r = ov.getBoundingClientRect();
          const targetInContainer = (r.top - cr.top) + fy * r.height + container.scrollTop;
          container.scrollTop = Math.max(0, targetInContainer - container.clientHeight * 0.42);
          const r2 = ov.getBoundingClientRect();
          const absTarget = r2.top + fy * r2.height + window.scrollY;
          window.scrollTo({ top: Math.max(0, absTarget - window.innerHeight * 0.5), behavior: 'instant' });
        }""",
        [page_index, fx, fy],
    )
    await page.wait_for_timeout(80)
    box = await page.locator(f'.page[data-page="{page_index}"] .page-overlay').bounding_box()
    return box["x"] + fx * box["width"], box["y"] + fy * box["height"]


async def click_page(page, page_index, fx, fy):
    x, y = await point_in_page(page, page_index, fx, fy)
    await page.mouse.click(x, y)


async def drag_page(page, page_index, fx1, fy1, fx2, fy2, steps=8):
    mid_fy = (fy1 + fy2) / 2
    await point_in_page(page, page_index, fx1, mid_fy)
    box = await page.locator(f'.page[data-page="{page_index}"] .page-overlay').bounding_box()
    x1, y1 = box["x"] + fx1 * box["width"], box["y"] + fy1 * box["height"]
    x2, y2 = box["x"] + fx2 * box["width"], box["y"] + fy2 * box["height"]
    await page.mouse.move(x1, y1)
    await page.mouse.down()
    for i in range(1, steps + 1):
        await page.mouse.move(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps)
    await page.mouse.up()


async def load_fixture(page, name, expect_pages):
    await page.set_input_files("#fileInput", str(FIX / name))
    await page.wait_for_function(
        "n => window.__signlane && window.__signlane.S.bytes && window.__signlane.S.pages.length === n",
        arg=expect_pages, timeout=20000,
    )
    await page.wait_for_selector(".page canvas")
    await page.wait_for_timeout(350)


async def state(page, expr):
    return await page.evaluate(f"() => {{ const S = window.__signlane.S; return ({expr}); }}")


async def wait_download(page, download_path, action):
    async with page.expect_download(timeout=90000) as info:
        await action()
    dl = await info.value
    await dl.save_as(str(download_path))
    return dl.suggested_filename, download_path.stat().st_size


async def set_range(page, selector, value):
    await page.locator(selector).evaluate(
        "(el, v) => { el.value = String(v); el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true})); }",
        value,
    )


# --------------------------------------------------------------------------- #
# PDF verification helpers (PyMuPDF / pypdf)
# --------------------------------------------------------------------------- #

def text_of(pdf_path):
    doc = fitz.open(str(pdf_path))
    texts = [p.get_text() for p in doc]
    doc.close()
    return texts


def dark_pixels_in_rect(page, rect_pt, zoom=200 / 72, lum_threshold=110):
    """Count dark pixels inside a PDF rect (x, y, w, h in PDF points, bottom-left origin)."""
    H = page.rect.height
    pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), alpha=False)
    x0 = int(rect_pt[0] * zoom)
    x1 = int((rect_pt[0] + rect_pt[2]) * zoom)
    y0 = int((H - (rect_pt[1] + rect_pt[3])) * zoom)
    y1 = int((H - rect_pt[1]) * zoom)
    n = 0
    for y in range(max(0, y0), min(pix.height, y1)):
        for x in range(max(0, x0), min(pix.width, x1)):
            r, g, b = pix.pixel(x, y)
            if (r + g + b) / 3 < lum_threshold:
                n += 1
    return n


def pixel_rgb(page, x_pt, y_pt_top, dpi=150):
    zoom = dpi / 72
    pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), alpha=False)
    x = min(pix.width - 1, max(0, int(x_pt * zoom)))
    y = min(pix.height - 1, max(0, int(y_pt_top * zoom)))
    return pix.pixel(x, y)


def image_width_of_page(page):
    imgs = page.get_images(full=True)
    if not imgs:
        return None
    doc = page.parent
    info = doc.extract_image(imgs[0][0])
    return info["width"], info["height"], info["ext"]


# --------------------------------------------------------------------------- #
# Main test flow
# --------------------------------------------------------------------------- #

async def main():
    httpd, port = start_server()
    base = f"http://127.0.0.1:{port}"
    errors_before = len(results)
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--disable-dev-shm-usage"])

        # ================= Static files & HTML metadata =================
        print("\n[static: HTTP status]", flush=True)
        for path in ["/", "/index.html", "/faq.html", "/about.html", "/privacy.html", "/404.html",
                     "/robots.txt", "/sitemap.xml", "/assets/style.css", "/assets/app.js",
                     "/assets/favicon.svg", "/assets/og-image.png",
                     "/assets/vendor/pdf.min.mjs", "/assets/vendor/pdf.worker.min.mjs",
                     "/assets/vendor/pdf-lib.min.js", "/assets/vendor/fontkit.umd.min.js",
                     "/assets/vendor/fonts/GreatVibes-Regular.ttf", "/assets/vendor/fonts/NanumPenScript-Regular.ttf",
                     "/assets/vendor/fonts/NanumGothic-Regular.ttf",
                     "/assets/samples/sample-form.pdf", "/assets/samples/sample-plain.pdf"]:
            resp = urllib.request.urlopen(base + path)
            code = resp.status
            resp.read()
            check(f"GET {path} → 200", code == 200, f"status={code}")

        index_html = (ROOT / "index.html").read_text(encoding="utf-8")
        check("index has canonical URL", 'rel="canonical" href="https://signlane.runlocaltools.com/"' in index_html)
        check("index has OG image", 'og:image' in index_html and "og-image.png" in index_html)
        check("index has WebApplication JSON-LD", '"@type": "WebApplication"' in index_html)
        check("index has FAQPage JSON-LD", '"@type": "FAQPage"' in index_html)
        check("index has no ad/other third-party scripts", not re.search(r"adsbygoogle|pagead|plausible|umami|clarity\.ms", index_html))
        check("index has Consent Mode v2 snippet (analytics denied by default) + GA4 ID",
              "gtag('consent', 'default'" in index_html and "analytics_storage: 'denied'" in index_html
              and "ad_user_data: 'denied'" in index_html and "gtag('config', 'G-2BGCGD3G3T')" in index_html
              and index_html.count("googletagmanager.com/gtag/js?id=G-2BGCGD3G3T") == 1)
        check("index loads consent.js", 'assets/consent.js' in index_html)
        check("index loads no external CDN other than the GA tag",
              not re.search(r'(src|href)="https?://(?!signlane\.runlocaltools\.com|(?:[a-z0-9-]+\.)?runlocaltools\.com|2chil\.github\.io|github\.com|2chil\.gumroad\.com|www\.googletagmanager\.com)', index_html))
        root_xml = ET.fromstring((ROOT / "sitemap.xml").read_text(encoding="utf-8"))
        locs = [el.text for el in root_xml.iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")]
        lastmods = [el.text for el in root_xml.iter("{http://www.sitemaps.org/schemas/sitemap/0.9}lastmod")]
        LONGT_TAIL = ["sign-pdf.html", "fill-pdf-form.html", "redact-pdf.html", "docusign-alternative.html", "free-pdf-signer-no-upload.html",
                      "smallpdf-alternative.html", "merge-pdf.html", "split-pdf.html", "compress-pdf.html"]
        LONGTAIL_CTA = {t: 'index.html#tool' for t in LONGT_TAIL[:5]}
        LONGTAIL_CTA.update({"smallpdf-alternative.html": "index.html#tool", "merge-pdf.html": "index.html?mode=merge#tool", "split-pdf.html": "index.html?mode=split#tool", "compress-pdf.html": "index.html?mode=compress#tool"})
        check("sitemap lists 13 live URLs incl. 9 long-tail pages", len(locs) == 13 and all(u.startswith("https://signlane.runlocaltools.com/") for u in locs)
              and all(f"https://signlane.runlocaltools.com/{t}" in locs for t in LONGT_TAIL), str(locs))
        mod_urls = {"https://signlane.runlocaltools.com/" + t for t in ["", "sign-pdf.html", "fill-pdf-form.html", "redact-pdf.html", "smallpdf-alternative.html", "merge-pdf.html", "split-pdf.html", "compress-pdf.html"]}
        expect_lastmod = ["2026-12-24" if u in mod_urls else "2026-12-22" for u in locs]
        check("sitemap lastmod: 2026-12-24 for new/updated URLs, 2026-12-22 otherwise", len(lastmods) == 13 and lastmods == expect_lastmod, str(list(zip(locs, lastmods))))
        for path in ["/assets/consent.js"] + [f"/{t}" for t in LONGT_TAIL]:
            resp = urllib.request.urlopen(base + path)
            check(f"GET {path} → 200", resp.status == 200, f"status={resp.status}")
            resp.read()
        for t in LONGT_TAIL:
            html = (ROOT / t).read_text(encoding="utf-8")
            url = f"https://signlane.runlocaltools.com/{t}"
            ok = (f'rel="canonical" href="{url}"' in html and f'hreflang="en" href="{url}"' in html and f'hreflang="x-default" href="{url}"' in html
                  and f'property="og:url" content="{url}"' in html and 'assets/consent.js' in html and "G-2BGCGD3G3T" in html
                  and "<title>" in html and "</title>" in html and f'href="{LONGTAIL_CTA[t]}"' in html and "<h1>" in html)
            check(f"pSEO {t}: canonical/hreflang/og/GA/consent/CTA present", ok)
            m = re.search(r'<script type="application/ld\+json">\s*(\{.*?\})\s*</script>', html, re.S)
            types = []
            if m:
                ld = json.loads(m.group(1))
                types = [g.get("@type") for g in ld.get("@graph", [])]
            check(f"pSEO {t}: JSON-LD has BreadcrumbList + FAQPage (on own domain)", "BreadcrumbList" in types and "FAQPage" in types, str(types))
            if t in ("merge-pdf.html", "split-pdf.html", "compress-pdf.html"):
                check(f"pSEO {t}: HowTo + WebPage JSON-LD and tool-mode CTA present", "HowTo" in types and "WebPage" in types and f'href="{LONGTAIL_CTA[t]}"' in html, str(types))
        faq_html = (ROOT / "faq.html").read_text(encoding="utf-8")
        check("faq links to all 9 long-tail guides", all(f'href="{t}"' in faq_html for t in LONGT_TAIL))
        check("index links to all 9 long-tail guides", all(f'href="{t}"' in index_html for t in LONGT_TAIL))
        HTML_PAGES = sorted(p.name for p in ROOT.glob("*.html"))
        ECOSYSTEM_LINKS = ["https://runlocaltools.com/", "https://snipbg.runlocaltools.com/", "https://textorbit.runlocaltools.com/",
                           "https://saveimageas.runlocaltools.com/", "https://gridtosheet.runlocaltools.com/"]
        for name in HTML_PAGES:
            fh = (ROOT / name).read_text(encoding="utf-8")
            check(f"footer {name}: RunLocalTools hub + 4 sister tool links", all(link in fh for link in ECOSYSTEM_LINKS))
        check("index has 4 PDF mode tabs covering Fill & Sign, Merge, Split, Compress",
              all(f'data-mode="{m}"' in index_html for m in ("sign", "merge", "split", "compress"))
              and all(f'id="panel{p.capitalize()}"' in index_html for p in ("sign", "merge", "split", "compress")))
        privacy_html = (ROOT / "privacy.html").read_text(encoding="utf-8")
        check("privacy has cookies section + GA4 + Gumroad + consent key",
              'id="cookies"' in privacy_html and "G-2BGCGD3G3T" in privacy_html and "Gumroad" in privacy_html
              and "signlane_consent" in privacy_html and "signlane_pro_license" in privacy_html and "Consent Mode" in privacy_html)
        robots = (ROOT / "robots.txt").read_text(encoding="utf-8")
        check("robots.txt points to sitemap", "https://signlane.runlocaltools.com/sitemap.xml" in robots)
        check("third-party licenses page exists", (ROOT / "THIRD_PARTY_LICENSES.md").exists())

        # ================= Desktop context =================
        ctx = await browser.new_context(viewport={"width": 1440, "height": 1300}, timezone_id="Asia/Seoul", locale="en-US")
        await stub_ga(ctx)
        page = await ctx.new_page()
        bucket = new_bucket()
        await attach_audit(page, bucket)

        await page.goto(base + "/index.html")
        await page.wait_for_function("() => !!window.__signlane")
        await page.wait_for_timeout(300)

        print("\n[landing]", flush=True)
        check("title mentions SignLane", "SignLane" in (await page.title()))
        check("hero heading visible", "permanently redact" in (await page.locator("h1").inner_text()).lower())
        check("trust chips present", await page.locator(".trust-row .chip").count() == 4)
        check("language picker has 5 languages", await page.locator("#langSelect option").count() == 5)
        check("4 PDF mode tabs visible; default Fill & Sign panel active",
              await page.locator(".pdf-mode-tab").count() == 4 and await page.locator("#modeTabSign").get_attribute("aria-selected") == "true"
              and await page.locator("#panelSign").is_visible() and not await page.locator("#panelMerge").is_visible())
        check("dropzone visible, workspace hidden", await page.locator("#dropzone").is_visible() and not await page.locator("#workspace").is_visible())
        await page.screenshot(path=str(SHOTS / "e2e-initial.png"), full_page=False)

        # ---------- language switch (5 languages) ----------
        print("\n[i18n]", flush=True)
        await page.goto(base + "/index.html?lang=ko")
        await page.wait_for_function("() => !!window.__signlane")
        await page.wait_for_timeout(200)
        check("?lang=ko sets html lang", await page.evaluate("document.documentElement.lang") == "ko")
        check("ko: download button translated", (await page.locator("#downloadBtn").inner_text()).strip() == "PDF 다운로드", await page.locator("#downloadBtn").inner_text())
        check("ko: tool button translated", (await page.locator("#toolText").inner_text()).strip() == "텍스트", await page.locator("#toolText").inner_text())
        check("ko: hero h1 translated", "영구 삭제" in await page.locator("h1").inner_html())
        check("ko: new PDF mode tabs translated", (await page.locator("#modeTabMerge").inner_text()).strip() == "PDF 병합" and (await page.locator("#modeTabCompress").inner_text()).strip() == "PDF 압축")
        await page.select_option("#langSelect", "ja")
        await page.wait_for_timeout(150)
        check("ja: signature button translated", (await page.locator("#toolSignature").inner_text()).strip() == "署名", await page.locator("#toolSignature").inner_text())
        await page.select_option("#langSelect", "es")
        await page.wait_for_timeout(150)
        check("es: redact button translated", (await page.locator("#toolRedact").inner_text()).strip() == "Redactar", await page.locator("#toolRedact").inner_text())
        await page.select_option("#langSelect", "de")
        await page.wait_for_timeout(150)
        check("de: signature button translated", (await page.locator("#toolSignature").inner_text()).strip() == "Unterschrift", await page.locator("#toolSignature").inner_text())
        await page.select_option("#langSelect", "en")
        await page.wait_for_timeout(150)
        check("en: back to English", (await page.locator("#toolSignature").inner_text()).strip() == "Signature")
        await page.goto(base + "/index.html")
        await page.wait_for_function("() => !!window.__signlane")
        await page.wait_for_timeout(200)

        # ================= Flow A: AcroForm PDF =================
        print("\n[form: load AcroForm PDF]", flush=True)
        await load_fixture(page, "sample-form.pdf", 2)
        st = await state(page, "{pages: S.pages.length, fields: S.fieldMeta.length, widgets: S.fields.length, overlays: document.querySelectorAll('.field-el').length, fileMeta: document.getElementById('fileMeta').textContent}")
        check("form: 2 pages rendered", st["pages"] == 2)
        check("form: 7 AcroForm fields detected", st["fields"] == 7, str(st["fields"]))
        check("form: 9 widget overlays built", st["overlays"] == 9, str(st["overlays"]))
        check("form: file meta shows pages/fields", "2 pages" in st["fileMeta"] and "7 form fields" in st["fileMeta"], st["fileMeta"])
        check("form: text field overlay exists", await page.locator('.field-input[data-fid="f0_0"]').count() == 1)
        check("form: dropdown overlay exists", await page.locator('.field-select[data-fid="f3_0"]').count() == 1)
        check("form: radio overlays exist (3)", await page.locator('.field-radio').count() == 3)
        check("form: checkbox overlays exist (2)", await page.locator('.field-check').count() == 2)
        check("form: sidebar lists 7 field rows", await page.locator("#fieldsList input, #fieldsList select, #fieldsList button").count() >= 7)

        # Fill fields through the on-page overlays
        await page.locator('.field-input[data-fid="f0_0"]').fill("Jane Doe")
        await page.locator('.field-input[data-fid="f1_0"]').fill("jane@example.com")
        await page.locator('.field-input[data-fid="f2_0"]').fill("서울특별시 강남구 테헤란로 123")
        await page.locator('.field-input[data-fid="f2_0"]').blur()
        await page.select_option('.field-select[data-fid="f3_0"]', "South Korea")
        await page.locator('.field-radio[data-fid="f4_1"]').click()   # Self-employed
        await page.locator('.field-check[data-fid="f5_0"]').click()   # agree_terms
        await page.wait_for_timeout(120)
        st = await state(page, "({vals: S.fieldValues, dirty: Array.from(S.dirtyFields), radioSel: document.querySelectorAll('.field-radio.selected').length, checkCk: document.querySelectorAll('.field-check.checked').length})")
        check("form: text values stored in state", st["vals"]["0"] == "Jane Doe" and st["vals"]["1"] == "jane@example.com" and st["vals"]["2"].startswith("서울특별시"), str(st["vals"]))
        check("form: dropdown value stored", st["vals"]["3"] == "South Korea", str(st["vals"].get("3")))
        check("form: radio selected", st["vals"]["4"] == "Self-employed" and st["radioSel"] == 1, f"{st['vals'].get('4')} / sel={st['radioSel']}")
        check("form: checkbox checked", st["vals"]["5"] is True and st["checkCk"] == 1)
        check("form: sidebar text synced", await page.locator('#fieldsList [data-field-input="0"]').input_value() == "Jane Doe")
        check("form: sidebar radio synced", await page.locator('#fieldsList [data-field-radio="4"][value="Self-employed"]').is_checked())
        check("form: sidebar checkbox synced", await page.locator('#fieldsList [data-field-check="5"]').is_checked())
        await page.screenshot(path=str(SHOTS / "e2e-form-filled.png"), full_page=False)

        # Place free text
        print("\n[form: free text / check / date]", flush=True)
        await page.locator("#toolText").click()
        check("text tool shows hint", await page.locator("#hintBar").is_visible() and await state(page, "S.activeTool") == "text")
        await click_page(page, 0, 0.10, 0.66)
        await page.wait_for_timeout(100)
        check("text placed and property input focused", await state(page, "S.elements.length") == 1 and await page.evaluate("document.activeElement.id") == "propText")
        await page.keyboard.type("Apt 4B, Gangnam-gu")
        await page.keyboard.press("Tab")
        await page.wait_for_timeout(120)
        check("text element updated via property input", (await page.locator(".ann-text").first.inner_text()) == "Apt 4B, Gangnam-gu", await page.locator(".ann-text").first.inner_text())
        check("prop panel visible with text", await page.locator("#propsPanel").is_visible() and await page.locator("#propText").input_value() == "Apt 4B, Gangnam-gu")

        # Change text size + color through properties
        await page.locator("#propSize").fill("14")
        await page.locator("#propSize").blur()
        await page.locator("#propColor").select_option("blue")
        st = await state(page, "({s: S.elements[0].sizePt, c: S.elements[0].color})")
        check("text size/color edited", st["s"] == 14 and st["c"] == "blue", str(st))

        # Add date
        await page.locator("#toolDate").click()
        await click_page(page, 0, 0.55, 0.66)
        await page.wait_for_timeout(100)
        date_text = (await page.locator(".ann-date").first.inner_text()).strip()
        check("date stamp shows today's date (en)", date_text == TODAY_EN, f"{date_text!r} vs {TODAY_EN!r}")
        check("date tool disarmed after placing", await state(page, "S.activeTool") is None)

        # Add check mark
        await page.locator("#toolCheck").click()
        await click_page(page, 0, 0.12, 0.79)
        await page.wait_for_timeout(100)
        check("check mark overlay added (svg)", await page.locator(".ann-check svg").count() == 1)
        st = await state(page, "({kind: S.elements[S.elements.length-1].kind, page: S.elements[S.elements.length-1].pageIndex})")
        check("check element stored", st["kind"] == "check" and st["page"] == 0)

        # Drag the check mark and resize via handle (smoke test of pointer interactions)
        before = await state(page, "({x: S.elements[2].x, y: S.elements[2].y, size: S.elements[2].sizePt})")
        box = await page.locator(".ann-check.selected").bounding_box()
        if box:
            await page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            await page.mouse.down()
            await page.mouse.move(box["x"] + box["width"] / 2 + 40, box["y"] + box["height"] / 2 + 15, steps=5)
            await page.mouse.up()
        after = await state(page, "({x: S.elements[2].x, y: S.elements[2].y})")
        check("element drag moves it", after["x"] > before["x"] and after["y"] > before["y"], f"{before} -> {after}")

        # Signature: Type tab -> Great Vibes
        print("\n[form: typed signature + resize + drag]", flush=True)
        await page.locator("#toolSignature").click()
        await page.wait_for_selector("#sigModal:not([hidden])")
        await page.locator("#sigTabType").click()
        await page.locator("#sigNameInput").fill("Jane Doe")
        await page.wait_for_timeout(500)
        ink = await page.evaluate(
            """() => {
              const c = document.getElementById('sigTypePreview');
              const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
              let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 80 && d[i + 1] < 80) dark++;
              return dark;
            }"""
        )
        check("typed signature preview renders cursive ink", ink > 200, f"dark px={ink}")
        await page.screenshot(path=str(SHOTS / "e2e-signature-modal.png"), full_page=False)
        await page.locator("#sigUse").click()
        await page.wait_for_timeout(150)
        check("signature modal closed, placement hint shown", not await page.locator("#sigModal").is_visible() and await page.locator("#hintBar").is_visible() and await state(page, "S.activeTool") == "signature")
        await click_page(page, 0, 0.30, 0.64)
        await page.wait_for_timeout(150)
        st = await state(page, "({n: document.querySelectorAll('.ann-sig').length, kind: S.elements[S.elements.length-1].kind, w: S.elements[S.elements.length-1].widthPt, aspect: S.elements[S.elements.length-1].aspect})")
        check("typed signature placed on page", st["n"] == 1 and st["kind"] == "signature", str(st))
        check("signature image has reasonable aspect", 1.0 < st["aspect"] < 8, str(st["aspect"]))
        await set_range(page, "#propWidth", 220)
        st = await state(page, "({w: S.elements[S.elements.length-1].widthPt, slider: document.getElementById('propWidth').value})")
        check("signature resized with width slider", abs(st["w"] - 220) < 0.01 and st["slider"] == "220", str(st))
        sig_box_before = await page.locator(".ann-sig.selected").bounding_box()
        await page.mouse.move(sig_box_before["x"] + sig_box_before["width"] / 2, sig_box_before["y"] + sig_box_before["height"] / 2)
        await page.mouse.down()
        await page.mouse.move(sig_box_before["x"] + sig_box_before["width"] / 2 + 30, sig_box_before["y"] + sig_box_before["height"] / 2 + 10, steps=5)
        await page.mouse.up()
        sig_box_after = await page.locator(".ann-sig.selected").bounding_box()
        check("signature dragged to a new position", abs(sig_box_after["x"] - sig_box_before["x"]) > 10, f"{sig_box_before['x']:.1f} -> {sig_box_after['x']:.1f}")

        # Redaction on page 2 over the secret block (fx 0.085..0.63, fy 0.215..0.335)
        print("\n[form: redaction]", flush=True)
        await page.locator("#toolRedact").click()
        check("redact tool hint visible", await page.locator("#hintBar").is_visible() and "redact" in (await page.locator("#hintBar").get_attribute("class") or ""))
        await drag_page(page, 1, 0.085, 0.215, 0.63, 0.335)
        await page.wait_for_timeout(150)
        st = await state(page, "({reds: S.elements.filter(e=>e.kind==='redact').length, page: S.elements[S.elements.length-1].pageIndex, w: S.elements[S.elements.length-1].w, h: S.elements[S.elements.length-1].h, flattenDisabled: document.getElementById('flattenToggle').disabled, flattenChecked: document.getElementById('flattenToggle').checked, flattenNote: !document.getElementById('flattenNote').hidden})")
        check("redaction rectangle created on page 2", st["reds"] == 1 and st["page"] == 1, str(st))
        check("redaction rectangle has expected size", 0.45 < st["w"] < 0.65 and 0.08 < st["h"] < 0.16, f"w={st['w']:.3f} h={st['h']:.3f}")
        check("flatten forced on with redaction + note shown", st["flattenDisabled"] and st["flattenChecked"] and st["flattenNote"])
        check("redaction overlay rendered with label", await page.locator(".ann-redact").count() == 1 and "REDACTED" in (await page.locator(".ann-redact").get_attribute("data-tag") or ""))
        check("redaction note in property panel", "rebuilt as an image" in (await page.locator("#propNote").inner_text()).lower(), await page.locator("#propNote").inner_text())
        await page.screenshot(path=str(SHOTS / "e2e-form-annotated.png"), full_page=False)

        # Export
        print("\n[form: export + PDF verification]", flush=True)
        out_form = OUT / "form-filled.pdf"
        fname, fsize = await wait_download(page, out_form, lambda: page.locator("#downloadBtn").click())
        await page.wait_for_selector("#exportResult:not([hidden])", timeout=30000)
        export_msg = (await page.locator("#exportResult").inner_text()).strip()
        check("download suggested name ends with -signlane.pdf", fname == "sample-form-signlane.pdf", fname)
        check("export result message mentions 200 DPI rasterized page", "1 page(s) permanently rasterized at 200 DPI" in export_msg, export_msg)
        check("downloaded file is non-empty PDF", out_form.read_bytes()[:5] == b"%PDF-" and fsize > 10000, f"{fsize} bytes")
        await page.screenshot(path=str(SHOTS / "e2e-form-exported.png"), full_page=False)

        # --- Re-parse with PyMuPDF ---
        doc = fitz.open(str(out_form))
        check("output: still 2 pages", len(doc) == 2, str(len(doc)))
        p1 = doc[0]
        p2 = doc[1]
        t1 = norm(p1.get_text())
        t2 = p2.get_text()
        check("output page 1: original heading kept (vector text)", "RENTAL APPLICATION FORM" in t1)
        check("output page 1: full_name value present", "Jane Doe" in t1, t1[:120])
        check("output page 1: email value present", "jane@example.com" in t1)
        check("output page 1: Korean address value present (embedded font)", "서울특별시 강남구 테헤란로 123" in norm(t1), t1[:300])
        check("output page 1: radio value selected in appearance", "Self-employed" in t1, t1[:200])
        check("output page 1: dropdown option drawn", "South Korea" in t1, t1[:200])
        check("output page 1: added free text present", "Apt 4B, Gangnam-gu" in t1)
        check("output page 1: date stamp present", TODAY_EN in t1, f"looking for {TODAY_EN!r}")
        check("output page 1: signature image embedded", len(p1.get_images(full=True)) >= 1, str(len(p1.get_images(full=True))))
        check("output page 2: NO extractable text at all", t2.strip() == "", repr(t2[:80]))
        full_text = norm(p1.get_text()) + "\n" + t2
        for secret in ["123-45-6789", "987-654-3210", "ZEBRA-7731", "SSN"]:
            check(f"output: secret '{secret}' absent from extracted text", secret not in full_text)
        check("output page 2: no text blocks in rawdict", all(len(b.get("lines", [])) == 0 for b in p2.get_text('dict')['blocks'] if b.get('type') == 0))
        imgs2 = p2.get_images(full=True)
        check("output page 2: single full-page image", len(imgs2) == 1, str(len(imgs2)))
        im_w, im_h, im_ext = image_width_of_page(p2)
        check("output page 2: raster image is 200 DPI Letter (1700px wide)", 1695 <= im_w <= 1705 and 2200 <= im_h <= 2210, f"{im_w}x{im_h} {im_ext}")
        rgb_in = pixel_rgb(p2, 0.36 * 612, 0.27 * 792)
        rgb_out = pixel_rgb(p2, 0.85 * 612, 0.90 * 792)
        check("output page 2: redaction area is solid black", max(rgb_in) < 25, str(rgb_in))
        check("output page 2: area outside redaction stays white", min(rgb_out) > 225, str(rgb_out))

        # Radio + checkbox visual change vs original (appearance was generated & flattened)
        orig = fitz.open(str(FIX / "sample-form.pdf"))
        o_doc_fields = pypdf.PdfReader(str(out_form)).get_fields()
        check("output: form fields flattened (none remain)", not o_doc_fields, str(list((o_doc_fields or {}).keys())))
        radio_rect = (418, 474, 12, 12)   # Self-employed widget, PDF points
        check_rect = (72, 420, 14, 14)    # agree_terms widget
        o_radio = dark_pixels_in_rect(orig[0], radio_rect)
        n_radio = dark_pixels_in_rect(p1, radio_rect)
        o_check = dark_pixels_in_rect(orig[0], check_rect)
        n_check = dark_pixels_in_rect(p1, check_rect)
        check("output: radio button shows a selected dot (more ink than original)", n_radio > o_radio + 40, f"{o_radio} -> {n_radio}")
        check("output: checkbox shows a check mark (more ink than original)", n_check > o_check + 40, f"{o_check} -> {n_check}")
        orig.close()
        meta = doc.metadata
        check("output: producer is SignLane", "SignLane" in (meta.get("producer") or ""), str(meta.get("producer")))
        doc.close()
        evs = await page.evaluate("window.dataLayer.filter(a => a[0] === 'event').map(a => ({name: a[1], params: a[2] || {}}))")
        ev_names = [e["name"] for e in evs]
        check("GA4: pdf_loaded, signature_placed, redaction_applied events queued",
              "pdf_loaded" in ev_names and "signature_placed" in ev_names and "redaction_applied" in ev_names, str(ev_names))
        check("GA4: pdf_loaded carries page/form-field counts",
              any(e["name"] == "pdf_loaded" and e["params"].get("pages") == 2 and e["params"].get("form_fields") == 7 for e in evs), str(evs[:2])[:200])
        check("GA4: pdf_exported carries redacted_pages/dpi/pro",
              any(e["name"] == "pdf_exported" and e["params"].get("redacted_pages") == 1 and e["params"].get("dpi") == 200 and e["params"].get("pro") is False for e in evs), str([e for e in evs if e["name"] == "pdf_exported"])[:200])
        check("GA4: no event carries document text or file name",
              not any("sample-form" in json.dumps(e) or "Jane Doe" in json.dumps(e) for e in evs), str(evs)[:200])
        audit_requests(bucket, "form flow")
        audit_errors(bucket, "form flow")

        # ================= Flow B: plain PDF, draw + initials + Korean text =================
        print("\n[plain: load flat PDF]", flush=True)
        await page.goto(base + "/index.html")
        await page.wait_for_function("() => !!window.__signlane")
        await page.wait_for_timeout(200)
        bucket_b = new_bucket()
        await attach_audit(page, bucket_b)
        await load_fixture(page, "sample-plain.pdf", 2)
        st = await state(page, "({fields: S.fieldMeta.length, empty: document.getElementById('fieldsList').innerText, overlays: document.querySelectorAll('.field-el').length})")
        check("plain: 0 form fields detected, message shown", st["fields"] == 0 and st["overlays"] == 0 and "No fillable form fields" in st["empty"], st["empty"][:60])
        check("plain: 2 pages rendered", await state(page, "S.pages.length") == 2)

        # Text (Latin + Korean)
        await page.locator("#toolText").click()
        await click_page(page, 0, 0.10, 0.58)
        await page.keyboard.type("123 Main Street, Apt 4B")
        await page.keyboard.press("Tab")
        await page.wait_for_timeout(100)
        await page.locator("#toolText").click()
        await click_page(page, 0, 0.10, 0.64)
        await page.keyboard.type("서울시 강남구 테헤란로")
        await page.keyboard.press("Tab")
        await page.wait_for_timeout(100)
        check("plain: two text elements (Latin + Korean) added", await page.locator(".ann-text").count() == 2, str(await page.locator(".ann-text").all_inner_texts()))

        # Check + Date
        await page.locator("#toolCheck").click()
        await click_page(page, 0, 0.86, 0.42)
        await page.locator("#toolDate").click()
        await click_page(page, 0, 0.60, 0.42)
        check("plain: check + date added", await page.locator(".ann-check").count() == 1 and await page.locator(".ann-date").count() == 1)

        # Draw signature
        print("\n[plain: drawn signature]", flush=True)
        await page.locator("#toolSignature").click()
        await page.wait_for_selector("#sigModal:not([hidden])")
        pad = await page.locator("#sigPad").bounding_box()
        await page.mouse.move(pad["x"] + pad["width"] * 0.18, pad["y"] + pad["height"] * 0.55)
        await page.mouse.down()
        for i in range(1, 20):
            await page.mouse.move(
                pad["x"] + pad["width"] * (0.18 + 0.03 * i),
                pad["y"] + pad["height"] * (0.55 + 0.18 * math.sin(i / 2.2)),
            )
        await page.mouse.up()
        strokes = await state(page, "S.sigStrokes.map(s => s.points.length)")
        check("draw pad recorded stroke points", len(strokes) >= 1 and strokes[0] >= 10, str(strokes))
        await page.screenshot(path=str(SHOTS / "e2e-draw-signature.png"), full_page=False)
        await page.locator("#sigUse").click()
        await page.wait_for_timeout(120)
        check("drawn signature ready to place", await state(page, "S.activeTool") == "signature")
        await click_page(page, 0, 0.26, 0.455)
        await page.wait_for_timeout(120)
        st = await state(page, "({kinds: S.elements.map(e=>e.kind), aspect: S.elements[S.elements.length-1].aspect})")
        check("drawn signature placed (kind=signature)", st["kinds"].count("signature") == 1, str(st["kinds"]))
        check("drawn signature PNG has non-zero aspect", st["aspect"] > 1.2, str(st["aspect"]))

        # Initials via Type tab auto-generation
        print("\n[plain: initials]", flush=True)
        await page.locator("#toolInitials").click()
        await page.wait_for_selector("#sigModal:not([hidden])")
        check("initials modal title", "initials" in (await page.locator("#sigTitle").inner_text()).lower())
        await page.locator("#sigTabType").click()
        await page.locator("#sigNameInput").fill("Jane Doe")
        await page.wait_for_timeout(200)
        init_val = await page.locator("#sigInitialsInput").input_value()
        check("initials auto-derived from name (Jane Doe → JD)", init_val == "JD", init_val)
        await page.locator("#sigInitialsInput").fill("JD")
        await page.wait_for_timeout(200)
        await page.locator("#sigUse").click()
        await page.wait_for_timeout(120)
        check("initials ready to place", await state(page, "S.activeTool") == "initials")
        await click_page(page, 0, 0.78, 0.455)
        await page.wait_for_timeout(120)
        st = await state(page, "({kinds: S.elements.map(e=>e.kind), sigs: document.querySelectorAll('.ann-sig').length})")
        check("initials placed (kind=initials)", st["kinds"].count("initials") == 1 and st["sigs"] == 2, str(st))

        # Redaction on page 2 (fx 0.085..0.65, fy 0.18..0.33)
        await page.locator("#toolRedact").click()
        await drag_page(page, 1, 0.085, 0.18, 0.65, 0.33)
        await page.wait_for_timeout(120)
        check("plain: redaction rectangle created", await state(page, "S.elements.filter(e=>e.kind==='redact').length") == 1)
        await page.screenshot(path=str(SHOTS / "e2e-plain-annotated.png"), full_page=False)

        print("\n[plain: export + PDF verification]", flush=True)
        out_plain = OUT / "plain-signed.pdf"
        fname2, fsize2 = await wait_download(page, out_plain, lambda: page.locator("#downloadBtn").click())
        await page.wait_for_selector("#exportResult:not([hidden])", timeout=30000)
        check("plain: download name", fname2 == "sample-plain-signlane.pdf", fname2)
        doc = fitz.open(str(out_plain))
        check("plain output: 2 pages", len(doc) == 2)
        q1, q2 = doc[0], doc[1]
        q1t = norm(q1.get_text())
        check("plain output page 1: original vector text kept", "SERVICE AGREEMENT" in q1t and "Acme Studio" in q1t)
        check("plain output page 1: Latin text present", "123 Main Street, Apt 4B" in q1t, q1t[:200])
        check("plain output page 1: Korean text present (embedded NanumGothic)", "서울시 강남구 테헤란로" in q1t, q1t[:400])
        check("plain output page 1: date stamp present", TODAY_EN in q1t)
        check("plain output page 1: two signature/initials images embedded", len(q1.get_images(full=True)) >= 2, str(len(q1.get_images(full=True))))
        draws = q1.get_drawings()
        check("plain output page 1: check mark drawn as vector lines", len(draws) >= 2, f"drawings={len(draws)}")
        check("plain output page 2: no extractable text", q2.get_text().strip() == "", repr(q2.get_text()[:60]))
        all_plain = q1.get_text() + q2.get_text()
        for secret in ["FALCON-9042", "77aa-91bc-44de", "billing@falcon-example.test", "021000021"]:
            check(f"plain output: secret '{secret}' absent from extracted text", secret not in all_plain)
        im_w2, im_h2, _ = image_width_of_page(q2)
        check("plain output page 2: raster image at 200 DPI", 1695 <= im_w2 <= 1705, f"{im_w2}x{im_h2}")
        rgb_in2 = pixel_rgb(q2, 0.36 * 612, 0.25 * 792)
        check("plain output page 2: redaction area black", max(rgb_in2) < 25, str(rgb_in2))
        doc.close()
        f = pypdf.PdfReader(str(out_plain))
        check("plain output: no form fields (was flat)", not f.get_fields())
        audit_requests(bucket_b, "plain flow")
        audit_errors(bucket_b, "plain flow")

        # ================= Flow C: undo, delete, flatten OFF, errors =================
        print("\n[extras: undo / delete / flatten-off / errors]", flush=True)
        await page.goto(base + "/index.html")
        await page.wait_for_function("() => !!window.__signlane")
        await page.wait_for_timeout(200)
        bucket_c = new_bucket()
        await attach_audit(page, bucket_c)
        await load_fixture(page, "sample-form.pdf", 2)
        # undo
        await page.locator("#toolText").click()
        await click_page(page, 0, 0.1, 0.7)
        await page.keyboard.type("Undo me")
        await page.keyboard.press("Tab")
        await page.wait_for_timeout(100)
        check("undo: element added", await state(page, "S.elements.length") == 1)
        await page.locator("#undoBtn").click()
        await page.wait_for_timeout(100)
        check("undo: element removed, undo stack empty", await state(page, "S.elements.length") == 0 and await page.locator("#undoBtn").is_disabled())
        # delete
        await page.locator("#toolText").click()
        await click_page(page, 0, 0.1, 0.7)
        await page.keyboard.type("Delete me")
        await page.keyboard.press("Tab")
        await page.locator("#propDelete").click()
        await page.wait_for_timeout(100)
        check("delete: selected element removed", await state(page, "S.elements.length") == 0)
        # flatten OFF keeps editable fields
        await page.locator('.field-input[data-fid="f0_0"]').fill("No Flatten")
        await page.locator("#flattenToggle").uncheck()
        check("flatten toggle off", await state(page, "S.flatten") is False)
        out_nf = OUT / "form-noflatten.pdf"
        await wait_download(page, out_nf, lambda: page.locator("#downloadBtn").click())
        await page.wait_for_selector("#exportResult:not([hidden])", timeout=30000)
        nf_fields = pypdf.PdfReader(str(out_nf)).get_fields() or {}
        check("flatten OFF: output keeps editable form fields", "full_name" in nf_fields, str(list(nf_fields.keys())))
        check("flatten OFF: full_name field value saved", nf_fields.get("full_name", {}).get("/V") == "No Flatten", str(nf_fields.get("full_name", {}).get("/V")))
        audit_requests(bucket_c, "extras flow")
        audit_errors(bucket_c, "extras flow")

        # error handling: wrong type + corrupt PDF
        await page.goto(base + "/index.html")
        await page.wait_for_function("() => !!window.__signlane")
        bad_txt = OUT / "not-a-pdf.txt"
        bad_txt.write_text("hello, I am not a PDF", encoding="utf-8")
        await page.set_input_files("#fileInput", str(bad_txt))
        await page.wait_for_timeout(200)
        check("error: non-PDF rejected with message", await page.locator("#loadError").is_visible() and "not a PDF" in await page.locator("#loadError").inner_text(), await page.locator("#loadError").inner_text())
        bad_pdf = OUT / "broken.pdf"
        bad_pdf.write_bytes(b"%PDF-1.7\nthis is not really a pdf")
        await page.set_input_files("#fileInput", str(bad_pdf))
        await page.wait_for_timeout(400)
        check("error: corrupt PDF rejected with message", await page.locator("#loadError").is_visible() and ("Could not read" in await page.locator("#loadError").inner_text() or "corrupt" in await page.locator("#loadError").inner_text().lower()), await page.locator("#loadError").inner_text())
        check("error: workspace stays hidden after failures", not await page.locator("#workspace").is_visible())

        # privacy audit on desktop context
        cookies = await ctx.cookies()
        storage = await page.evaluate("() => ({l: Object.keys(localStorage), s: Object.keys(sessionStorage)})")
        check("privacy: no cookies", len(cookies) == 0, str(cookies))
        check("privacy: no localStorage/sessionStorage keys by default", storage == {"l": [], "s": []}, str(storage))

        # ================= Flow D: Korean UI date + Korean export path =================
        print("\n[i18n runtime: Korean date stamp]", flush=True)
        ctx_ko = await browser.new_context(viewport={"width": 1440, "height": 1300}, timezone_id="Asia/Seoul", locale="ko-KR")
        await stub_ga(ctx_ko)
        page_ko = await ctx_ko.new_page()
        bucket_d = new_bucket()
        await attach_audit(page_ko, bucket_d)
        await page_ko.goto(base + "/index.html")
        await page_ko.wait_for_function("() => !!window.__signlane")
        await page_ko.wait_for_timeout(200)
        check("ko-KR browser auto-selects Korean UI", await page_ko.evaluate("window.__signlane.S.lang") == "ko")
        await load_fixture(page_ko, "sample-plain.pdf", 2)
        await page_ko.locator("#toolDate").click()
        await click_page(page_ko, 0, 0.5, 0.55)
        await page_ko.wait_for_timeout(100)
        ko_date = (await page_ko.locator(".ann-date").first.inner_text()).strip()
        check("ko: date stamp uses Korean format", ko_date == TODAY_KO_STR, f"{ko_date!r} vs {TODAY_KO_STR!r}")
        await page_ko.screenshot(path=str(SHOTS / "e2e-result-ko.png"), full_page=False)
        audit_requests(bucket_d, "ko flow")
        audit_errors(bucket_d, "ko flow")
        await ctx_ko.close()

        # ================= Flow E: sample button, rotated page, saved signature =================
        print("\n[sample button + close]", flush=True)
        bucket_e = new_bucket()
        await attach_audit(page, bucket_e)
        await page.goto(base + "/index.html")
        await page.wait_for_function("() => !!window.__signlane")
        await page.locator("#sampleBtn").click()
        await page.wait_for_function("() => window.__signlane.S.bytes && window.__signlane.S.pages.length === 2", timeout=20000)
        await page.wait_for_timeout(300)
        st = await state(page, "({pages: S.pages.length, fields: S.fieldMeta.length, name: S.fileName})")
        check("sample button loads sample-form.pdf (2 pages, 7 fields)", st == {"pages": 2, "fields": 7, "name": "sample-form.pdf"}, str(st))
        check("sample button fetched sample via same-origin GET", any("/assets/samples/sample-form.pdf" in r["url"] and r["method"] == "GET" for r in bucket_e["requests"]))
        await page.locator("#closeBtn").click()
        await page.wait_for_timeout(100)
        check("close file returns to dropzone", await page.locator("#dropzone").is_visible() and not await page.locator("#workspace").is_visible())

        print("\n[rotated page: text placement + redaction]", flush=True)
        await load_fixture(page, "sample-rotated.pdf", 1)
        st = await state(page, "({rot: S.pages[0].rotation, dispW: S.pages[0].dispWpt, dispH: S.pages[0].dispHpt, cssW: S.pages[0].cssW, cssH: S.pages[0].cssH, libW: S.pages[0].libW, libH: S.pages[0].libH})")
        check("rotated: /Rotate 90 page displays landscape 792x612", st["rot"] == 90 and st["dispW"] == 792 and st["dispH"] == 612 and st["cssW"] > st["cssH"] and st["libW"] == 612, str(st))
        await page.locator("#toolText").click()
        await click_page(page, 0, 0.22, 0.40)
        await page.keyboard.type("Rotated Text")
        await page.keyboard.press("Tab")
        await page.wait_for_timeout(120)
        out_rot1 = OUT / "rotated-text.pdf"
        await wait_download(page, out_rot1, lambda: page.locator("#downloadBtn").click())
        await page.wait_for_selector("#exportResult:not([hidden])", timeout=30000)
        d = fitz.open(str(out_rot1))
        pg = d[0]
        check("rotated output: still landscape 792x612 with /Rotate 90", round(pg.rect.width) == 792 and round(pg.rect.height) == 612 and pg.rotation == 90, f"{pg.rect} rot={pg.rotation}")
        check("rotated output: original text kept", "ROTATED PAGE SAMPLE" in pg.get_text())
        hits = pg.search_for("Rotated Text")
        if hits:
            rr = hits[0] * pg.rotation_matrix
            cx, cy = (rr.x0 + rr.x1) / 2, (rr.y0 + rr.y1) / 2
            ex, ey = 0.22 * 792 + 38, 0.40 * 612 + 6
            check("rotated output: text appears where the user clicked (displayed coords)", abs(cx - ex) < 55 and abs(cy - ey) < 25, f"center=({cx:.1f},{cy:.1f}) expected≈({ex:.1f},{ey:.1f})")
        else:
            check("rotated output: placed text is present in page text", "Rotated Text" in pg.get_text(), pg.get_text()[:120])
        d.close()
        await page.locator("#toolRedact").click()
        await drag_page(page, 0, 0.765, 0.08, 0.85, 0.52)
        await page.wait_for_timeout(150)
        check("rotated: redaction rectangle created", await state(page, "S.elements.filter(e=>e.kind==='redact').length") == 1)
        out_rot2 = OUT / "rotated-redacted.pdf"
        await wait_download(page, out_rot2, lambda: page.locator("#downloadBtn").click())
        await page.wait_for_selector("#exportResult:not([hidden])", timeout=30000)
        d = fitz.open(str(out_rot2))
        pg = d[0]
        check("rotated redacted output: displayed landscape 792x612", round(pg.rect.width) == 792 and round(pg.rect.height) == 612, str(pg.rect))
        check("rotated redacted output: no extractable text at all", pg.get_text().strip() == "", repr(pg.get_text()[:60]))
        imw, imh, _ = image_width_of_page(pg)
        check("rotated redacted output: 200 DPI landscape raster 2200x1700", 2195 <= imw <= 2205 and 1695 <= imh <= 1705, f"{imw}x{imh}")
        rgb_rot = pixel_rgb(pg, 0.80 * 792, 0.30 * 612)
        check("rotated redacted output: black box over the rotated secret", max(rgb_rot) < 25, str(rgb_rot))
        d.close()
        audit_requests(bucket_e, "sample/rotated flow")
        audit_errors(bucket_e, "sample/rotated flow")

        print("\n[remember signature on device + reuse]", flush=True)
        ctx_s = await browser.new_context(viewport={"width": 1440, "height": 1300}, timezone_id="Asia/Seoul", locale="en-US")
        await stub_ga(ctx_s)
        page_s = await ctx_s.new_page()
        bucket_s = new_bucket()
        await attach_audit(page_s, bucket_s)
        await page_s.goto(base + "/index.html")
        await page_s.wait_for_function("() => !!window.__signlane")
        await load_fixture(page_s, "sample-plain.pdf", 2)
        await page_s.locator("#toolSignature").click()
        await page_s.wait_for_selector("#sigModal:not([hidden])")
        await page_s.locator("#sigTabType").click()
        await page_s.locator("#sigNameInput").fill("Jane Doe")
        await page_s.wait_for_timeout(250)
        await page_s.locator("#sigRemember").check()
        await page_s.locator("#sigUse").click()
        await page_s.wait_for_timeout(120)
        await click_page(page_s, 0, 0.30, 0.55)
        await page_s.wait_for_timeout(150)
        stored = await page_s.evaluate("() => JSON.parse(localStorage.getItem('signlane_signatures') || '[]').length")
        check("remember: signature saved to localStorage after placing", stored == 1 and await page_s.evaluate("document.querySelectorAll('.ann-sig').length") == 1, str(stored))
        await page_s.goto(base + "/index.html")
        await page_s.wait_for_function("() => !!window.__signlane")
        await load_fixture(page_s, "sample-plain.pdf", 2)
        await page_s.locator("#toolSignature").click()
        await page_s.wait_for_selector("#sigModal:not([hidden])")
        check("remember: saved signature shown in the modal after reload", await page_s.locator("#sigSavedWrap").is_visible() and await page_s.locator(".saved-sig").count() == 1)
        await page_s.locator(".saved-sig").first.click()
        await page_s.wait_for_timeout(120)
        check("remember: clicking a saved signature arms placement", await state(page_s, "S.activeTool") == "signature" and not await page_s.locator("#sigModal").is_visible())
        await click_page(page_s, 0, 0.30, 0.55)
        await page_s.wait_for_timeout(150)
        check("remember: reused signature placed on page", await state(page_s, "S.elements.length") == 1 and await state(page_s, "S.elements[0].kind") == "signature")
        await page_s.locator("#toolSignature").click()
        await page_s.wait_for_selector("#sigModal:not([hidden])")
        await page_s.locator(".saved-sig button").click()
        await page_s.wait_for_timeout(120)
        gone = await page_s.evaluate("() => ({hidden: document.getElementById('sigSavedWrap').hidden, key: localStorage.getItem('signlane_signatures')})")
        check("remember: deleting the saved signature clears localStorage", gone["hidden"] and gone["key"] is None, str(gone))
        await page_s.locator("#sigCancel").click()
        audit_requests(bucket_s, "saved-signature flow")
        audit_errors(bucket_s, "saved-signature flow")
        await ctx_s.close()

        await ctx.close()

        # ================= Flow F: Pro license, gates, 300 DPI, signatures, batch ZIP =================
        print("\n[pro: license modal + gates + 300 DPI + signatures + batch ZIP]", flush=True)
        ctx_pro = await browser.new_context(viewport={"width": 1440, "height": 1300}, timezone_id="Asia/Seoul", locale="en-US")
        await stub_ga(ctx_pro)
        page_p = await ctx_pro.new_page()
        bucket_p = new_bucket()
        await attach_audit(page_p, bucket_p)
        await page_p.goto(base + "/index.html")
        await page_p.wait_for_function("() => !!window.__signlane")
        await page_p.wait_for_timeout(250)

        check("pro: locked by default", await page_p.evaluate("window.__signlane.pro().active") is False)
        buy_href = await page_p.get_attribute("#proBuyBtn", "href")
        buy_text = await page_p.inner_text("#proBuyBtn")
        check("pro: Pro section shows Gumroad buy link and $9", buy_href == GUMROAD_PRODUCT_URL and "$9" in buy_text, f"{buy_text} -> {buy_href}")
        pro_text = (await page_p.inner_text("#pro")).lower()
        check("pro: Planned / not-on-sale wording removed", "planned" not in pro_text and "not on sale" not in pro_text and "coming later" not in pro_text)
        check("pro: inactive state text shown", "not active" in (await page_p.inner_text("#proState")).lower(), await page_p.inner_text("#proState"))
        check("pro: 300 DPI option labelled Pro for free users", "Pro" in (await page_p.locator('#dpiSelect option[value="300"]').inner_text()))

        await page_p.click("#proActivateBtn")
        await page_p.wait_for_selector("#proModal:not([hidden])")
        check("pro: modal shows Gumroad buy link + license input", await page_p.get_attribute("#modalBuyBtn", "href") == GUMROAD_PRODUCT_URL and await page_p.is_visible("#licenseKeyInput"))
        await page_p.screenshot(path=str(SHOTS / "e2e-pro-modal.png"), full_page=False)
        await page_p.click("#proModalClose")
        check("pro: modal closes", not await page_p.is_visible("#proModal"))

        # pro_cta_click fires on the Gumroad buy CTA (product page stubbed so the popup stays local)
        async def stub_gumroad(route):
            await route.fulfill(status=200, content_type="text/html", body="<html><body>SignLane Pro — $9 (stub)</body></html>")
        await ctx_pro.route("https://2chil.gumroad.com/**", stub_gumroad)
        async with ctx_pro.expect_page() as popup_info:
            await page_p.click("#proBuyBtn")
        popup = await popup_info.value
        await popup.wait_for_load_state("domcontentloaded")
        await popup.close()
        cta_ev = await page_p.evaluate("window.dataLayer.filter(a => a[0] === 'event' && a[1] === 'pro_cta_click').map(a => a[2] || {})")
        check("pro: pro_cta_click GA4 event fires on Gumroad buy CTA", any((e or {}).get("placement") == "section" for e in cta_ev), str(cta_ev))

        # Batch gate (free)
        await page_p.click("#dropBatchBtn")
        await page_p.wait_for_selector("#proModal:not([hidden])")
        gate_txt = await page_p.inner_text("#proGateNote")
        check("pro: batch is gated for free users (modal note, panel hidden)",
              not await page_p.is_visible("#batchPanel") and "ZIP" in gate_txt and "Pro" in (await page_p.inner_text("#proModal")), gate_txt)
        await page_p.click("#proModalClose")

        # 300 DPI gate (free)
        await load_fixture(page_p, "sample-form.pdf", 2)
        await page_p.select_option("#dpiSelect", "300")
        await page_p.wait_for_selector("#proModal:not([hidden])")
        dpi_state = await page_p.evaluate("({dpi: window.__signlane.S.dpi, sel: document.getElementById('dpiSelect').value, note: document.getElementById('proGateNote').textContent})")
        check("pro: 300 DPI gated for free users (reverts to 200 + explains)", dpi_state["dpi"] == 200 and dpi_state["sel"] == "200" and "300 DPI redaction is a Pro feature" in dpi_state["note"], str(dpi_state))
        gate_ev = await page_p.evaluate("window.dataLayer.filter(a => a[0] === 'event' && a[1] === 'pro_gate_click').map(a => a[2] || {})")
        check("pro: pro_gate_click events fired for batch + dpi_300", {"feature": "batch"} in gate_ev and {"feature": "dpi_300"} in gate_ev, str(gate_ev))
        await page_p.click("#proModalClose")

        async def add_typed_signature(name, remember=True, click_at=(0.30, 0.55)):
            await page_p.locator("#toolSignature").click()
            await page_p.wait_for_selector("#sigModal:not([hidden])")
            await page_p.locator("#sigTabType").click()
            await page_p.locator("#sigNameInput").fill(name)
            await page_p.wait_for_timeout(350)
            if remember:
                await page_p.locator("#sigRemember").check()
            await page_p.locator("#sigUse").click()
            await page_p.wait_for_timeout(120)
            await click_page(page_p, 0, click_at[0], click_at[1])
            await page_p.wait_for_timeout(150)

        # Free saved-signature limit: 1 slot
        await add_typed_signature("Jane Doe", True, (0.30, 0.55))
        n1 = await page_p.evaluate("JSON.parse(localStorage.getItem('signlane_signatures') || '[]').length")
        check("sig free: first saved signature stored on device", n1 == 1, str(n1))
        await add_typed_signature("John Smith", True, (0.50, 0.55))
        st = await page_p.evaluate("({n: JSON.parse(localStorage.getItem('signlane_signatures') || '[]').length, modal: !document.getElementById('proModal').hidden, note: document.getElementById('proGateNote').textContent})")
        check("sig free: second saved signature gated (1 slot limit)", st["n"] == 1 and st["modal"] and "1 signature" in st["note"], str(st))
        check("sig free: the signature is still placed when saving is gated", await page_p.evaluate("window.__signlane.S.elements.filter(e => e.kind === 'signature').length") == 2)
        await page_p.click("#proModalClose")

        # Gumroad license verification (mocked)
        verify_calls = []
        async def handle_verify(route):
            body = route.request.post_data or ""
            verify_calls.append((route.request.method, body))
            if "TEST-VALID-KEY-1234" in body:
                await route.fulfill(status=200, content_type="application/json", body=json.dumps({
                    "success": True,
                    "purchase": {"product_id": "o0XGDH8KfjUzK1KFhDVjHA==", "license_key": "TEST-VALID-KEY-1234", "email": "buyer@example.com",
                                 "refunded": False, "chargebacked": False, "disputed": False, "product_name": "SignLane Pro — Lifetime License"}}))
            elif "REFUNDED-KEY-1234" in body:
                await route.fulfill(status=200, content_type="application/json", body=json.dumps({
                    "success": True,
                    "purchase": {"product_id": "o0XGDH8KfjUzK1KFhDVjHA==", "license_key": "REFUNDED-KEY-1234", "email": "buyer@example.com",
                                 "refunded": True, "chargebacked": False, "disputed": False}}))
            else:
                await route.fulfill(status=200, content_type="application/json", body=json.dumps(
                    {"success": False, "message": "That license does not exist for the provided product."}))
        await ctx_pro.route(GUMROAD_VERIFY_URL, handle_verify)

        await page_p.click("#proActivateBtn")
        await page_p.wait_for_selector("#proModal:not([hidden])")
        await page_p.fill("#licenseKeyInput", "WRONG-KEY-0000")
        await page_p.click("#btnActivate")
        await page_p.wait_for_function("() => document.getElementById('licenseStatus').classList.contains('is-error')", timeout=10000)
        err_txt = await page_p.inner_text("#licenseStatus")
        check("pro: invalid key shows a clear error and stays locked", "recognized" in err_txt and await page_p.evaluate("window.__signlane.pro().active") is False, err_txt)
        check("pro: verify POST sends product_id + key + increment_uses_count=false",
              bool(verify_calls) and "product_id=o0XGDH8KfjUzK1KFhDVjHA%3D%3D" in verify_calls[-1][1] and "license_key=WRONG-KEY-0000" in verify_calls[-1][1] and "increment_uses_count=false" in verify_calls[-1][1], verify_calls[-1][1][:140])

        await page_p.fill("#licenseKeyInput", "REFUNDED-KEY-1234")
        await page_p.click("#btnActivate")
        await page_p.wait_for_function("() => document.getElementById('licenseStatus').textContent.toLowerCase().includes('refunded')", timeout=10000)
        check("pro: refunded license is rejected", await page_p.evaluate("window.__signlane.pro().active") is False)

        await page_p.fill("#licenseKeyInput", "TEST-VALID-KEY-1234")
        await page_p.click("#btnActivate")
        await page_p.wait_for_function("() => window.__signlane.pro().active === true", timeout=10000)
        ok_txt = await page_p.inner_text("#licenseStatus")
        check("pro: valid Gumroad key activates Pro", "unlocked" in ok_txt.lower(), ok_txt)
        stored = await page_p.evaluate("localStorage.getItem('signlane_pro_license')")
        check("pro: license persisted in localStorage keyed to product ID", bool(stored) and "TEST-VALID-KEY-1234" in stored and "o0XGDH8KfjUzK1KFhDVjHA==" in stored)
        check("pro: body gets pro-active class + active panel shown", await page_p.evaluate("document.body.classList.contains('pro-active')") and await page_p.is_visible("#modalActive"))
        act_ev = await page_p.evaluate("window.dataLayer.filter(a => a[0] === 'event' && a[1] === 'pro_activate').map(a => a[2] || {})")
        check("pro: pro_activate GA4 event sent with result=success", any((e or {}).get("result") == "success" for e in act_ev), str(act_ev))
        await page_p.click("#proModalClose")
        await page_p.wait_for_timeout(100)
        check("pro: Pro section shows active state; 300 DPI option unlocked",
              "active" in (await page_p.inner_text("#proState")).lower() and (await page_p.locator('#dpiSelect option[value="300"]').inner_text()).strip() == "300 DPI",
              await page_p.inner_text("#proState"))

        # Multi saved signatures now allowed
        await add_typed_signature("John Smith", True, (0.50, 0.55))
        await add_typed_signature("Alice Kim", True, (0.70, 0.55))
        n_pro = await page_p.evaluate("JSON.parse(localStorage.getItem('signlane_signatures') || '[]').length")
        check("sig pro: multiple saved signatures allowed after activation", n_pro == 3, str(n_pro))

        # 300 DPI redaction export (Pro)
        await page_p.locator("#toolRedact").click()
        await drag_page(page_p, 1, 0.085, 0.215, 0.63, 0.335)
        await page_p.wait_for_timeout(120)
        await page_p.select_option("#dpiSelect", "300")
        dpi_now = await page_p.evaluate("({dpi: window.__signlane.S.dpi, modal: !document.getElementById('proModal').hidden})")
        check("pro: 300 DPI selectable once licensed", dpi_now["dpi"] == 300 and not dpi_now["modal"], str(dpi_now))
        out_300 = OUT / "form-300dpi.pdf"
        fname300, _ = await wait_download(page_p, out_300, lambda: page_p.locator("#downloadBtn").click())
        await page_p.wait_for_selector("#exportResult:not([hidden])", timeout=60000)
        msg300 = (await page_p.inner_text("#exportResult")).strip()
        check("pro: 300 DPI export message", fname300 == "sample-form-signlane.pdf" and "300 DPI" in msg300, msg300)
        d300 = fitz.open(str(out_300))
        imw300, imh300, _ = image_width_of_page(d300[1])
        check("pro: redacted page rasterized at 300 DPI (2550x3300)", 2545 <= imw300 <= 2555 and 3295 <= imh300 <= 3305, f"{imw300}x{imh300}")
        check("pro: 300 DPI page 2 still has no extractable text", d300[1].get_text().strip() == "", repr(d300[1].get_text()[:40]))
        d300.close()
        exp_ev = await page_p.evaluate("window.dataLayer.filter(a => a[0] === 'event' && a[1] === 'pdf_exported').map(a => a[2] || {})")
        check("pro: pdf_exported event reports dpi=300 and pro=true", any(e.get("dpi") == 300 and e.get("pro") is True for e in exp_ev), str(exp_ev))

        # Batch queue + ZIP
        await page_p.click("#toolBatch")
        await page_p.wait_for_selector("#batchPanel:not([hidden])")
        bst = await page_p.evaluate("({app: !document.getElementById('batchApp').hidden, locked: !document.getElementById('batchLocked').hidden, chips: document.querySelectorAll('#batchSigList .batch-sig-chip').length, title: document.querySelector('#batchPanel .batch-head-title').innerText})")
        check("batch: panel opens for Pro with app view, not locked", bst["app"] and not bst["locked"] and "Batch" in bst["title"], str(bst))
        check("batch: signature chips list none + 3 saved signatures", bst["chips"] == 4, str(bst["chips"]))
        await page_p.set_input_files("#batchInput", [str(FIX / "sample-form.pdf"), str(FIX / "sample-plain.pdf")])
        await page_p.wait_for_function("() => window.__signlane.batch.items.length === 2", timeout=15000)
        await page_p.wait_for_timeout(150)
        bq = await page_p.evaluate("({n: window.__signlane.batch.items.length, sig: !!window.__signlane.batch.sig, rows: document.querySelectorAll('#batchList .batch-item').length, zipDisabled: document.getElementById('batchZip').disabled, procDisabled: document.getElementById('batchProcess').disabled})")
        check("batch: 2 PDFs queued, first saved signature auto-selected, ZIP disabled until processed", bq["n"] == 2 and bq["sig"] and bq["rows"] == 2 and bq["zipDisabled"] and not bq["procDisabled"], str(bq))
        await set_range(page_p, "#batchWidth", 200)
        await page_p.locator("#batchDate").check()
        await page_p.screenshot(path=str(SHOTS / "e2e-batch-queue.png"), full_page=False)
        await page_p.click("#batchProcess")
        await page_p.wait_for_function("() => { const b = window.__signlane.batch; return b.items.length === 2 && !b.processing && b.items.every(i => i.status === 'done'); }", timeout=90000)
        bstate = await page_p.evaluate("({statuses: window.__signlane.batch.items.map(i => i.status), outs: window.__signlane.batch.items.map(i => i.outName), status: document.getElementById('batchStatus').textContent, zipDisabled: document.getElementById('batchZip').disabled})")
        check("batch: both PDFs processed and signed", bstate["statuses"] == ["done", "done"] and bstate["outs"] == ["sample-form-signlane.pdf", "sample-plain-signlane.pdf"] and "2 PDF(s) signed" in bstate["status"] and not bstate["zipDisabled"], str(bstate))
        zip_path = OUT / "signlane-batch.zip"
        _, zsize = await wait_download(page_p, zip_path, lambda: page_p.click("#batchZip"))
        zf = zipfile.ZipFile(zip_path)
        names = sorted(zf.namelist())
        check("batch: ZIP downloaded with both signed PDFs and valid CRCs", names == ["sample-form-signlane.pdf", "sample-plain-signlane.pdf"] and zf.testzip() is None and zsize > 10000, f"{names} {zsize}")
        zdir = OUT / "batch-zip-out"
        zdir.mkdir(exist_ok=True)
        for nm in names:
            (zdir / nm).write_bytes(zf.read(nm))
        zf.close()
        zin_form = fitz.open(str(zdir / "sample-form-signlane.pdf"))
        check("batch ZIP: sample-form keeps 2 pages, fields flattened", len(zin_form) == 2 and not pypdf.PdfReader(str(zdir / "sample-form-signlane.pdf")).get_fields())
        last_form = zin_form[1]
        check("batch ZIP: signature image stamped on the last page", len(last_form.get_images(full=True)) >= 1, str(len(last_form.get_images(full=True))))
        check("batch ZIP: today's date drawn under the signature", TODAY_EN in norm(last_form.get_text()), last_form.get_text()[:120])
        check("batch ZIP: sample-form page 1 text intact", "RENTAL APPLICATION FORM" in norm(zin_form[0].get_text()))
        zin_form.close()
        zin_plain = fitz.open(str(zdir / "sample-plain-signlane.pdf"))
        check("batch ZIP: sample-plain keeps 2 pages + original text", len(zin_plain) == 2 and "SERVICE AGREEMENT" in norm(zin_plain[0].get_text()))
        check("batch ZIP: sample-plain last page has signature image + date", len(zin_plain[1].get_images(full=True)) >= 1 and TODAY_EN in norm(zin_plain[1].get_text()), norm(zin_plain[1].get_text())[:120])
        zin_plain.close()
        bev = await page_p.evaluate("({done: window.dataLayer.filter(a => a[0] === 'event' && a[1] === 'batch_complete').map(a => a[2] || {}), zip: window.dataLayer.filter(a => a[0] === 'event' && a[1] === 'zip_download').map(a => a[2] || {})})")
        check("batch: batch_complete + zip_download GA4 events sent", bool(bev["done"]) and bev["done"][-1].get("processed") == 2 and bool(bev["zip"]) and bev["zip"][-1].get("file_count") == 2, str(bev))
        await page_p.click("#batchClose")
        check("batch: closing the panel returns to the open document", await page_p.is_visible("#workspace") and not await page_p.is_visible("#batchPanel"))

        # New signature created inside the batch panel
        await page_p.click("#toolBatch")
        await page_p.wait_for_selector("#batchPanel:not([hidden])")
        await page_p.click("#batchSigNew")
        await page_p.wait_for_selector("#sigModal:not([hidden])")
        await page_p.locator("#sigTabType").click()
        await page_p.locator("#sigNameInput").fill("Batch User")
        await page_p.wait_for_timeout(350)
        await page_p.locator("#sigUse").click()
        await page_p.wait_for_timeout(200)
        bs = await page_p.evaluate("({modal: !document.getElementById('sigModal').hidden, sig: window.__signlane.batch.sig && window.__signlane.batch.sig.kind, saved: JSON.parse(localStorage.getItem('signlane_signatures') || '[]').length, chips: document.querySelectorAll('#batchSigList .batch-sig-chip.is-selected').length})")
        check("batch: 'New signature…' creates and selects a signature for the batch", not bs["modal"] and bs["sig"] == "signature" and bs["saved"] == 4 and bs["chips"] == 1, str(bs))
        await page_p.click("#batchClose")

        # License persists across reloads (new page in the same context)
        page_p2 = await ctx_pro.new_page()
        await page_p2.goto(base + "/index.html")
        await page_p2.wait_for_function("() => !!window.__signlane")
        await page_p2.wait_for_timeout(250)
        check("pro: license persists in a fresh page", await page_p2.evaluate("window.__signlane.pro().active") is True and await page_p2.evaluate("document.body.classList.contains('pro-active')"))
        await page_p2.close()

        audit_requests(bucket_p, "pro flow")
        audit_errors(bucket_p, "pro flow")
        await ctx_pro.close()

        # ================= Flow H: PDF power tools — Merge, Split / Extract, Compress =================
        print("\n[pdf tools: merge / split / compress — real PDF verification]", flush=True)
        ctx_t = await browser.new_context(viewport={"width": 1440, "height": 1300}, timezone_id="Asia/Seoul", locale="en-US")
        await stub_ga(ctx_t)
        page_t = await ctx_t.new_page()
        bucket_t = new_bucket()
        await attach_audit(page_t, bucket_t)

        # ---- Merge PDF ----
        await page_t.goto(base + "/index.html?mode=merge#tool")
        await page_t.wait_for_function("() => !!window.__signlane", timeout=20000)
        await page_t.wait_for_timeout(250)
        check("mode: ?mode=merge opens Merge tab directly", await state(page_t, "S.toolMode") == "merge"
              and await page_t.locator("#panelMerge").is_visible() and not await page_t.locator("#panelSign").is_visible())
        check("merge: queue empty → dropzone visible and merge button disabled",
              await page_t.locator("#mergeDropzone").is_visible() and await page_t.locator("#mergeDownload").is_disabled())
        await page_t.set_input_files("#mergeInput", [str(FIX / "sample-form.pdf"), str(FIX / "sample-plain.pdf")])
        await page_t.wait_for_function("() => window.__signlane.mergeState.items.length === 2", timeout=20000)
        await page_t.wait_for_timeout(120)
        mst = await page_t.evaluate("() => ({items: window.__signlane.mergeState.items.map(i => ({name: i.name, pages: i.pages})), rows: document.querySelectorAll('#mergeList .merge-item').length, draggable: [...document.querySelectorAll('#mergeList .merge-item')].every(el => el.getAttribute('draggable') === 'true'), disabled: document.getElementById('mergeDownload').disabled, status: document.getElementById('mergeStatus').textContent, count: document.getElementById('mergeCount').textContent})")
        check("merge: 2 PDFs queued (4 pages total), draggable rows, button enabled",
              mst["items"] == [{"name": "sample-form.pdf", "pages": 2}, {"name": "sample-plain.pdf", "pages": 2}]
              and mst["rows"] == 2 and mst["draggable"] and not mst["disabled"] and "4 pages" in mst["count"] and "2 PDFs" in mst["status"], str(mst))
        # reorder: move second item up
        await page_t.locator("#mergeList .merge-item").nth(1).locator('[data-merge-act="up"]').click()
        await page_t.wait_for_timeout(120)
        order = await page_t.evaluate("window.__signlane.mergeState.items.map(i => i.name)")
        check("merge: reordering changes the page order", order == ["sample-plain.pdf", "sample-form.pdf"], str(order))
        await page_t.screenshot(path=str(SHOTS / "e2e-merge-queue.png"), full_page=False)
        out_merge = OUT / "tools-merged.pdf"
        mfname, mbytes = await wait_download(page_t, out_merge, lambda: page_t.click("#mergeDownload"))
        await page_t.wait_for_function("() => !window.__signlane.mergeState.busy && document.getElementById('mergeStatus').classList.contains('is-success')", timeout=60000)
        check("merge: download named after first PDF and status reports 4 pages", mfname == "sample-plain-merged.pdf" and "4 pages" in (await page_t.inner_text("#mergeStatus")), f"{mfname} / {await page_t.inner_text('#mergeStatus')}")
        mdoc = fitz.open(str(out_merge))
        mtexts = [norm(mdoc[i].get_text()) for i in range(len(mdoc))]
        check("merged output: 4 pages in reordered order", len(mdoc) == 4 and "SERVICE AGREEMENT" in mtexts[0] and "CONFIDENTIAL ADDENDUM" in mtexts[1]
              and "RENTAL APPLICATION FORM" in mtexts[2] and "APPLICANT STATEMENT" in mtexts[3], str([t[:32] for t in mtexts]))
        check("merged output: SignLane producer and clean metadata", "SignLane" in (mdoc.metadata.get("producer") or "") and not (mdoc.metadata.get("author") or "").strip(), str(mdoc.metadata))
        mdoc.close()
        mev = await page_t.evaluate("window.dataLayer.filter(a => a[0] === 'event' && a[1] === 'pdf_merged').map(a => a[2] || {})")
        check("merge: GA4 pdf_merged carries files=2/pages=4/bytes", bool(mev) and mev[-1].get("files") == 2 and mev[-1].get("pages") == 4 and mev[-1].get("bytes") == mbytes, str(mev[-1] if mev else None))

        # ---- Split / Extract PDF ----
        await page_t.click("#modeTabSplit")
        await page_t.wait_for_timeout(150)
        check("mode: Split tab switches panels", await state(page_t, "S.toolMode") == "split"
              and await page_t.locator("#panelSplit").is_visible() and not await page_t.locator("#panelMerge").is_visible())
        await page_t.set_input_files("#splitInput", str(FIX / "sample-pages5.pdf"))
        await page_t.wait_for_function("() => window.__signlane.splitState.pages.length === 5", timeout=20000)
        await page_t.wait_for_function("() => document.getElementById('splitGrid').dataset.rendered === '1'", timeout=30000)
        sst = await page_t.evaluate("() => ({thumbs: document.querySelectorAll('#splitGrid .split-thumb').length, canvases: [...document.querySelectorAll('#splitGrid canvas')].filter(c => c.width > 0 && c.height > 0).length, selected: window.__signlane.splitState.selected.size, extractDisabled: document.getElementById('splitExtractBtn').disabled, eachDisabled: document.getElementById('splitEachBtn').disabled, meta: document.getElementById('splitFileMeta').textContent})")
        check("split: 5 page thumbnails rendered and actions disabled until selection",
              sst["thumbs"] == 5 and sst["canvases"] == 5 and sst["selected"] == 0 and sst["extractDisabled"] and sst["eachDisabled"] and "5 pages" in sst["meta"], str(sst))
        # invalid range rejected
        await page_t.fill("#splitRange", "0, 9")
        await page_t.wait_for_timeout(120)
        bad = await page_t.evaluate("() => ({dis: document.getElementById('splitExtractBtn').disabled, msg: document.getElementById('splitStatus').textContent, err: document.getElementById('splitStatus').classList.contains('is-error')})")
        check("split: out-of-range input shows error and disables extract", bad["dis"] and bad["err"] and "1-3, 5" in bad["msg"], str(bad))
        # range input 1-3, 5
        await page_t.fill("#splitRange", "1-3, 5")
        await page_t.wait_for_timeout(150)
        rsel = await page_t.evaluate("() => ({sel: [...window.__signlane.splitState.selected], thumbs: document.querySelectorAll('#splitGrid .split-thumb.is-selected').length, extractDisabled: document.getElementById('splitExtractBtn').disabled, eachDisabled: document.getElementById('splitEachBtn').disabled})")
        check("split: range 1-3, 5 selects pages 1,2,3,5 and syncs thumbnails",
              rsel["sel"] == [0, 1, 2, 4] and rsel["thumbs"] == 4 and not rsel["extractDisabled"] and not rsel["eachDisabled"], str(rsel))
        await page_t.screenshot(path=str(SHOTS / "e2e-split-range.png"), full_page=False)
        out_extract = OUT / "tools-split-extracted.pdf"
        efname, ebytes = await wait_download(page_t, out_extract, lambda: page_t.click("#splitExtractBtn"))
        await page_t.wait_for_function("() => !window.__signlane.splitState.busy && document.getElementById('splitStatus').classList.contains('is-success')", timeout=60000)
        check("split: extracted download named sample-pages5-extracted.pdf", efname == "sample-pages5-extracted.pdf", efname)
        edoc = fitz.open(str(out_extract))
        etexts = [norm(edoc[i].get_text()) for i in range(len(edoc))]
        check("split output: 4 pages = 1,2,3,5 with page 4 omitted", len(edoc) == 4
              and all(f"EXTRACT PAGE {n} OF 5" in etexts[i] and f"PAGE-TOKEN-{n}" in etexts[i] for i, n in enumerate([1, 2, 3, 5]))
              and all("PAGE-TOKEN-4" not in t for t in etexts), str([t[:32] for t in etexts]))
        check("split output: text/vector kept and SignLane producer", "SignLane" in (edoc.metadata.get("producer") or ""), str(edoc.metadata))
        edoc.close()
        # thumbnail click selection → range sync → split each (ZIP)
        await page_t.click("#splitSelectNone")
        await page_t.locator("#splitGrid .split-thumb").nth(1).click()
        await page_t.locator("#splitGrid .split-thumb").nth(3).click()
        await page_t.wait_for_timeout(120)
        tsel = await page_t.evaluate("() => ({sel: [...window.__signlane.splitState.selected], range: document.getElementById('splitRange').value, thumbs: document.querySelectorAll('#splitGrid .split-thumb.is-selected').length, eachDisabled: document.getElementById('splitEachBtn').disabled})")
        check("split: thumbnail clicks toggle pages 2 and 4 and sync the range box",
              tsel["sel"] == [1, 3] and tsel["range"] == "2, 4" and tsel["thumbs"] == 2 and not tsel["eachDisabled"], str(tsel))
        out_zip = OUT / "tools-split-pages.zip"
        zfname, zbytes = await wait_download(page_t, out_zip, lambda: page_t.click("#splitEachBtn"))
        await page_t.wait_for_function("() => !window.__signlane.splitState.busy && document.getElementById('splitStatus').classList.contains('is-success')", timeout=60000)
        zf = zipfile.ZipFile(out_zip)
        znames = sorted(zf.namelist())
        check("split each: ZIP has one PDF per selected page with valid CRCs",
              zfname == "sample-pages5-split.zip" and znames == ["sample-pages5-page-2.pdf", "sample-pages5-page-4.pdf"] and zf.testzip() is None, f"{zfname} {znames}")
        zdir = OUT / "tools-split-zip"
        zdir.mkdir(exist_ok=True)
        for nm in znames:
            (zdir / nm).write_bytes(zf.read(nm))
        zf.close()
        for page_no, nm in [(2, "sample-pages5-page-2.pdf"), (4, "sample-pages5-page-4.pdf")]:
            zdoc = fitz.open(str(zdir / nm))
            ztxt = norm(zdoc[0].get_text())
            check(f"split each: {nm} is 1 page with PAGE-TOKEN-{page_no}", len(zdoc) == 1 and f"PAGE-TOKEN-{page_no}" in ztxt, ztxt[:80])
            zdoc.close()
        sev = await page_t.evaluate("window.dataLayer.filter(a => a[0] === 'event' && a[1] === 'pdf_split').map(a => a[2] || {})")
        check("split: GA4 pdf_split events sent for extract and separate modes",
              any(e.get("mode") == "extract" and e.get("pages") == 4 and e.get("source_pages") == 5 and e.get("bytes") == ebytes for e in sev)
              and any(e.get("mode") == "separate" and e.get("files") == 2 and e.get("bytes") == zbytes for e in sev), str(sev[-2:]))
        await page_t.click("#splitClose")
        await page_t.wait_for_timeout(120)
        check("split: closing returns to the split dropzone", await page_t.locator("#splitDropzone").is_visible() and not await page_t.locator("#splitWorkspace").is_visible())

        # ---- Compress / Optimize PDF ----
        await page_t.click("#modeTabCompress")
        await page_t.wait_for_timeout(150)
        check("mode: Compress tab switches panels", await state(page_t, "S.toolMode") == "compress"
              and await page_t.locator("#panelCompress").is_visible() and not await page_t.locator("#panelSplit").is_visible())
        await page_t.set_input_files("#compressInput", str(FIX / "sample-heavy.pdf"))
        await page_t.wait_for_function("() => window.__signlane.compressState.pages === 2", timeout=20000)
        await page_t.wait_for_timeout(120)
        copt = await page_t.evaluate("() => ({mode: document.getElementById('compressMode').value, dpi: document.getElementById('compressDpi').value, quality: document.getElementById('compressQuality').value, disabled: document.getElementById('compressRun').disabled, meta: document.getElementById('compressFileMeta').textContent})")
        check("compress: image-heavy PDF loaded with balanced defaults",
              copt["mode"] == "raster" and copt["dpi"] == "150" and copt["quality"] == "0.8" and not copt["disabled"] and "2 pages" in copt["meta"], str(copt))
        heavy_orig = (FIX / "sample-heavy.pdf").stat().st_size
        out_comp = OUT / "tools-compressed.pdf"
        cfname, cbytes = await wait_download(page_t, out_comp, lambda: page_t.click("#compressRun"))
        await page_t.wait_for_function("() => !window.__signlane.compressState.busy && document.getElementById('compressStatus').classList.contains('is-success')", timeout=90000)
        cmsg = (await page_t.inner_text("#compressStatus")).strip()
        check("compress: download named sample-heavy-compressed.pdf and status shows smaller",
              cfname == "sample-heavy-compressed.pdf" and "smaller" in cmsg and "downloaded" in cmsg, f"{cfname} / {cmsg}")
        check("compress: output is significantly smaller than original", cbytes < heavy_orig * 0.5 and cbytes > 10000, f"{heavy_orig} -> {cbytes} ({cbytes / heavy_orig:.2%})")
        cdoc = fitz.open(str(out_comp))
        cimgs = [len(cdoc[i].get_images(full=True)) for i in range(len(cdoc))]
        cmeta = cdoc.metadata
        check("compressed output: 2 pages, each a single JPEG page image", len(cdoc) == 2 and cimgs == [1, 1], f"pages={len(cdoc)} imgs={cimgs}")
        check("compressed output: metadata stripped and SignLane producer set",
              not (cmeta.get("title") or "").strip() and not (cmeta.get("author") or "").strip()
              and "SignLane" in (cmeta.get("producer") or "") and "SignLane" in (cmeta.get("creator") or ""), str(cmeta))
        cdoc.close()
        cev = await page_t.evaluate("window.dataLayer.filter(a => a[0] === 'event' && a[1] === 'pdf_compressed').map(a => a[2] || {})")
        check("compress: GA4 pdf_compressed carries sizes, DPI/quality, smaller=true",
              bool(cev) and cev[-1].get("original_bytes") == heavy_orig and cev[-1].get("output_bytes") == cbytes
              and cev[-1].get("smaller") is True and cev[-1].get("dpi") == 150 and cev[-1].get("quality") == 0.8 and cev[-1].get("mode") == "raster", str(cev[-1] if cev else None))
        await page_t.screenshot(path=str(SHOTS / "e2e-compress-result.png"), full_page=False)

        # not-smaller warning on an already-small text PDF
        await page_t.click("#compressClose")
        await page_t.wait_for_timeout(120)
        await page_t.set_input_files("#compressInput", str(FIX / "sample-form.pdf"))
        await page_t.wait_for_function("() => window.__signlane.compressState.pages === 2", timeout=20000)
        await page_t.select_option("#compressDpi", "200")
        await page_t.select_option("#compressQuality", "0.9")
        await page_t.click("#compressRun")
        await page_t.wait_for_function("() => !window.__signlane.compressState.busy && document.getElementById('compressStatus').classList.contains('is-warning')", timeout=90000)
        wst = await page_t.evaluate("() => ({status: document.getElementById('compressStatus').textContent, anyway: !document.getElementById('compressDownloadAnyway').hidden, last: window.__signlaneLastCompress, warn: document.getElementById('compressStatus').classList.contains('is-warning')})")
        check("compress: larger result shows warning, does not auto-download, offers Download anyway",
              wst["warn"] and wst["anyway"] and wst["last"] and wst["last"].get("smaller") is False and wst["last"].get("output") > wst["last"].get("original")
              and "larger" in wst["status"] and "Download anyway" not in wst["status"], str({k: wst[k] for k in ('warn', 'anyway', 'last')}) + f" / {wst['status'][:120]}")
        cev2 = await page_t.evaluate("window.dataLayer.filter(a => a[0] === 'event' && a[1] === 'pdf_compressed').map(a => a[2] || {})")
        check("compress: warning run still reports pdf_compressed with smaller=false", bool(cev2) and cev2[-1].get("smaller") is False and cev2[-1].get("dpi") == 200, str(cev2[-1] if cev2 else None))
        # metadata-only mode disables DPI/quality and updates the explanation
        await page_t.select_option("#compressMode", "clean")
        await page_t.wait_for_timeout(120)
        cln = await page_t.evaluate("() => ({dpiDis: document.getElementById('compressDpi').disabled, qDis: document.getElementById('compressQuality').disabled, hint: document.getElementById('compressHint').textContent})")
        check("compress: metadata-only mode disables DPI/quality and explains it keeps text/vectors",
              cln["dpiDis"] and cln["qDis"] and "text" in cln["hint"].lower() and "metadata" in cln["hint"].lower(), str(cln))
        await page_t.screenshot(path=str(SHOTS / "e2e-compress-warning.png"), full_page=False)

        audit_requests(bucket_t, "pdf tools flow")
        audit_errors(bucket_t, "pdf tools flow")
        await ctx_t.close()

        # ================= Flow G: cookie consent + Consent Mode v2 =================
        print("\n[consent: banner, choices, Consent Mode v2]", flush=True)
        ctx_c = await browser.new_context(viewport={"width": 1440, "height": 1000}, timezone_id="Asia/Seoul", locale="en-US")
        await stub_ga(ctx_c)
        page_c = await ctx_c.new_page()
        bucket_c2 = new_bucket()
        await attach_audit(page_c, bucket_c2)
        await page_c.goto(base + "/index.html")
        await page_c.wait_for_function("() => !!window.__signlane")
        await page_c.wait_for_timeout(300)
        dl = await page_c.evaluate("window.dataLayer.map(a => Array.from(a))")
        check("consent: first dataLayer entry is consent default with all signals denied",
              dl[0][0] == "consent" and dl[0][1] == "default" and dl[0][2].get("analytics_storage") == "denied" and dl[0][2].get("ad_storage") == "denied"
              and dl[0][2].get("ad_user_data") == "denied" and dl[0][2].get("ad_personalization") == "denied", str(dl[:1])[:220])
        idx_js = next((i for i, a in enumerate(dl) if a[0] == "js"), -1)
        idx_cfg = next((i for i, a in enumerate(dl) if a[0] == "config" and len(a) > 1 and a[1] == "G-2BGCGD3G3T"), -1)
        check("consent: default consent precedes js and config(G-2BGCGD3G3T)", 0 < idx_js < idx_cfg, f"js={idx_js} cfg={idx_cfg}")
        check("consent: banner visible on first visit", await page_c.locator("#cookie-banner").is_visible())
        check("consent: footer has Cookie settings button", await page_c.locator(".site-footer [data-cookie-settings]").count() == 1)
        await page_c.screenshot(path=str(SHOTS / "e2e-consent-banner.png"), full_page=False)

        await page_c.click('#cookie-banner [data-consent-choice="denied"]')
        await page_c.wait_for_timeout(400)
        cs = await page_c.evaluate("({choice: localStorage.getItem('signlane_consent'), keys: Object.keys(localStorage), updates: window.dataLayer.filter(a => a[0] === 'consent' && a[1] === 'update').map(a => a[2]), banner: !document.getElementById('cookie-banner').hidden})")
        check("consent: Decline stores 'denied' and sends a consent update", cs["choice"] == "denied" and cs["keys"] == ["signlane_consent"] and any((u or {}).get("analytics_storage") == "denied" for u in cs["updates"]), str(cs))
        check("consent: banner hides after Decline", not cs["banner"])

        await page_c.click(".site-footer [data-cookie-settings]")
        await page_c.wait_for_timeout(350)
        check("consent: Cookie settings reopens the banner", await page_c.locator("#cookie-banner").is_visible())
        await page_c.click('#cookie-banner [data-consent-choice="granted"]')
        await page_c.wait_for_timeout(400)
        cs2 = await page_c.evaluate("({choice: localStorage.getItem('signlane_consent'), updates: window.dataLayer.filter(a => a[0] === 'consent' && a[1] === 'update').map(a => a[2])})")
        check("consent: Accept stores 'granted' and sends consent update granted", cs2["choice"] == "granted" and any((u or {}).get("analytics_storage") == "granted" for u in cs2["updates"]), str(cs2))

        await page_c.reload()
        await page_c.wait_for_function("() => !!window.__signlane")
        await page_c.wait_for_timeout(300)
        dl2 = await page_c.evaluate("window.dataLayer.map(a => Array.from(a))")
        check("consent: saved 'granted' choice is restored before js/config on reload",
              dl2[0][0] == "consent" and dl2[0][1] == "default" and dl2[1][0] == "consent" and dl2[1][1] == "update" and dl2[1][2].get("analytics_storage") == "granted"
              and next(i for i, a in enumerate(dl2) if a[0] == "js") > 1, str(dl2[:3])[:260])
        check("consent: banner stays hidden after reload", not await page_c.locator("#cookie-banner").is_visible())
        await page_c.goto(base + "/sign-pdf.html")
        await page_c.wait_for_timeout(250)
        check("consent: long-tail page also has consent script + footer Cookie settings (hidden once chosen)",
              not await page_c.locator("#cookie-banner").is_visible() and await page_c.locator(".site-footer [data-cookie-settings]").count() == 1)
        audit_requests(bucket_c2, "consent flow")
        audit_errors(bucket_c2, "consent flow")
        await ctx_c.close()

        # ================= Mobile =================
        print("\n[mobile 390px]", flush=True)
        ctx_m = await browser.new_context(viewport={"width": 390, "height": 844}, timezone_id="Asia/Seoul", locale="en-US")
        await stub_ga(ctx_m)
        page_m = await ctx_m.new_page()
        bucket_m = new_bucket()
        await attach_audit(page_m, bucket_m)
        await page_m.goto(base + "/index.html")
        await page_m.wait_for_function("() => !!window.__signlane")
        await page_m.wait_for_timeout(250)
        overflow = await page_m.evaluate("({sw: document.documentElement.scrollWidth, iw: window.innerWidth})")
        check("mobile: no horizontal overflow on landing", overflow["sw"] <= overflow["iw"] + 1, str(overflow))
        await page_m.screenshot(path=str(SHOTS / "e2e-mobile.png"), full_page=False)
        await load_fixture(page_m, "sample-form.pdf", 2)
        cssw = await state(page_m, "S.pages[0].cssW")
        check("mobile: page canvas fits 390px viewport", cssw <= 360, str(cssw))
        overflow2 = await page_m.evaluate("({sw: document.documentElement.scrollWidth, iw: window.innerWidth})")
        check("mobile: no horizontal overflow in workspace", overflow2["sw"] <= overflow2["iw"] + 1, str(overflow2))
        await page_m.screenshot(path=str(SHOTS / "e2e-mobile-workspace.png"), full_page=False)
        audit_requests(bucket_m, "mobile flow")
        audit_errors(bucket_m, "mobile flow")
        await ctx_m.close()

        await browser.close()

    httpd.shutdown()

    # ---------- summary ----------
    passed = sum(1 for _, ok, _ in results if ok)
    total = len(results)
    print("\n" + "=" * 60, flush=True)
    print(f"{passed}/{total} local checks passed", flush=True)
    failed = [(n, d) for n, ok, d in results if not ok]
    if failed:
        print("FAILED:", flush=True)
        for n, d in failed:
            print(f"  - {n} — {d}", flush=True)
    return 0 if passed == total else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
