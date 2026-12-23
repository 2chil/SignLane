#!/usr/bin/env python3
"""Live E2E test for SignLane on GitHub Pages.

Runs the real UI against https://signlane.runlocaltools.com/ in headless Chromium:
  * static pages/assets return HTTP 200 and carry the expected metadata
  * "Try a sample form" loads the live AcroForm sample, fields are filled
    (incl. Korean text), free text + date + check are placed, a typed cursive
    signature is created/placed/resized, page 2 is redacted
  * the downloaded PDF is re-parsed: values + Korean text present, the redacted
    page has no extractable text at all, black pixels in the redaction area,
    200 DPI full-page raster, form fields flattened
  * flat PDF flow: drawn signature + auto initials + Korean text + redaction
  * network audit: only GET requests to signlane.runlocaltools.com, no bodies, no uploads
  * zero page errors / console errors / failed requests; no cookies or storage
  * Korean UI via ?lang=ko

Run:
    FONTCONFIG_FILE=/workspace/work/ocr-tool/tests_dev/fonts.conf \
    LD_LIBRARY_PATH=/workspace/.tmp/sysroot/usr/lib/x86_64-linux-gnu \
    python3 tests/test_live.py
"""
import asyncio
import json
import math
import pathlib
import re
import sys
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

BASE = "https://signlane.runlocaltools.com/"
SITE = pathlib.Path(__file__).resolve().parent.parent
FIX = SITE / "tests" / "fixtures"
SHOTS = SITE.parent / "screenshots"
OUT = SITE.parent / "test-output"
SHOTS.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)

BASE_TZ = ZoneInfo("Asia/Seoul")
NOW = datetime.now(BASE_TZ)
EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
TODAY_EN = f"{EN_MONTHS[NOW.month - 1]} {NOW.day}, {NOW.year}"

ALLOWED_HOSTS = {"signlane.runlocaltools.com"}
GA_SUFFIXES = ("google-analytics.com", "analytics.google.com", "googletagmanager.com")
GUMROAD_VERIFY_URL = "https://api.gumroad.com/v2/licenses/verify"
GUMROAD_PRODUCT_URL = "https://2chil.gumroad.com/l/signlane-pro"
LONGT_TAIL = ["sign-pdf.html", "fill-pdf-form.html", "redact-pdf.html", "docusign-alternative.html", "free-pdf-signer-no-upload.html",
              "smallpdf-alternative.html", "merge-pdf.html", "split-pdf.html", "compress-pdf.html"]
LONGTAIL_CTA = {t: "index.html#tool" for t in LONGT_TAIL[:5]}
LONGTAIL_CTA.update({"smallpdf-alternative.html": "index.html#tool", "merge-pdf.html": "index.html?mode=merge#tool", "split-pdf.html": "index.html?mode=split#tool", "compress-pdf.html": "index.html?mode=compress#tool"})
HTML_PAGES = ["index.html", "faq.html", "about.html", "privacy.html", "404.html", *LONGT_TAIL]
results = []


def is_ga_host(host):
    return any(host == sfx or host.endswith("." + sfx) for sfx in GA_SUFFIXES)


async def stub_ga(context):
    async def handler(route):
        if "googletagmanager.com" in route.request.url:
            await route.fulfill(status=200, content_type="application/javascript", body="/* GA stub for live test audit */")
        else:
            await route.fulfill(status=204, content_type="text/plain", body="")
    await context.route("https://www.googletagmanager.com/**", handler)
    await context.route("https://*.google-analytics.com/**", handler)
    await context.route("https://*.analytics.google.com/**", handler)


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail else ""), flush=True)
    return ok


def norm(s):
    return re.sub(r"\s+", " ", s or "").strip()


def fetch(path):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "SignLane-live-e2e"})
    with urllib.request.urlopen(req, timeout=30) as r:
        status = r.status
        body = r.read()
    return status, body


async def attach_audit(page, bucket):
    page.on("request", lambda req: bucket["requests"].append({
        "method": req.method, "url": req.url, "body": req.post_data, "type": req.resource_type,
    }))
    page.on("pageerror", lambda e: bucket["page_errors"].append(str(e)))
    page.on("console", lambda m: bucket["console_errors"].append(m.text) if m.type == "error" else None)
    page.on("requestfailed", lambda r: bucket["failed"].append(f"{r.method} {r.url}"))


def new_bucket():
    return {"requests": [], "page_errors": [], "console_errors": [], "failed": []}


def audit_network(bucket, label):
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
        for token in ("sample-form.pdf", "sample-plain.pdf"):
            if token in low and "/assets/samples/" not in low:
                leaked.append(r["url"])
    check(f"live {label}: every document request is GET (0 uploads)", methods == ["GET"], str(methods))
    check(f"live {label}: no document request carried a body", not bodies, str(bodies[:3]))
    check(f"live {label}: only signlane.runlocaltools.com contacted for documents", set(hosts) <= ALLOWED_HOSTS, str(hosts))
    check(f"live {label}: no uploaded file name in request URLs", not leaked, str(leaked[:3]))
    if verify:
        check(f"live {label}: Gumroad verify called only via the mocked POST endpoint",
              all(r["method"] == "POST" and r["url"].split("?")[0] == GUMROAD_VERIFY_URL and "license_key=" in (r["body"] or "") for r in verify),
              f"{len(verify)} calls")
    check(f"live {label}: zero page errors", not bucket["page_errors"], str(bucket["page_errors"][:2]))
    check(f"live {label}: zero console errors", not bucket["console_errors"], str(bucket["console_errors"][:2]))
    check(f"live {label}: zero failed requests", not bucket["failed"], str(bucket["failed"][:2]))


async def point_in_page(page, page_index, fx, fy):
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
    await point_in_page(page, page_index, fx1, (fy1 + fy2) / 2)
    box = await page.locator(f'.page[data-page="{page_index}"] .page-overlay').bounding_box()
    x1, y1 = box["x"] + fx1 * box["width"], box["y"] + fy1 * box["height"]
    x2, y2 = box["x"] + fx2 * box["width"], box["y"] + fy2 * box["height"]
    await page.mouse.move(x1, y1)
    await page.mouse.down()
    for i in range(1, steps + 1):
        await page.mouse.move(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps)
    await page.mouse.up()


async def state(page, expr):
    return await page.evaluate(f"() => {{ const S = window.__signlane.S; return ({expr}); }}")


async def wait_download(page, path, action):
    async with page.expect_download(timeout=90000) as info:
        await action()
    dl = await info.value
    await dl.save_as(str(path))
    return dl.suggested_filename


async def clean_shot(page, path, scroll_sel=None, extra=None):
    await page.evaluate(
        """([sel]) => {
          const t = document.getElementById('toast'); if (t) t.classList.remove('show');
          if (sel) { const el = document.querySelector(sel); if (el) window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 76), behavior: 'instant' }); }
        }""",
        [scroll_sel],
    )
    if extra:
        await page.evaluate(extra)
    await page.wait_for_timeout(260)
    await page.screenshot(path=str(path))


async def set_range(page, selector, value):
    await page.locator(selector).evaluate(
        "(el, v) => { el.value = String(v); el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true})); }",
        value,
    )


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
    info = page.parent.extract_image(imgs[0][0])
    return info["width"], info["height"], info["ext"]


async def main():
    print(f"\n[live: HTTP status] {BASE}", flush=True)
    for path in ["", "index.html", "faq.html", "about.html", "privacy.html", "404.html", "robots.txt", "sitemap.xml",
                 "assets/style.css", "assets/app.js", "assets/favicon.svg", "assets/og-image.png",
                 "assets/vendor/pdf.min.mjs", "assets/vendor/pdf.worker.min.mjs",
                 "assets/vendor/pdf-lib.min.js", "assets/vendor/fontkit.umd.min.js",
                 "assets/vendor/fonts/GreatVibes-Regular.ttf", "assets/vendor/fonts/NanumPenScript-Regular.ttf",
                 "assets/vendor/fonts/NanumGothic-Regular.ttf",
                 "assets/samples/sample-form.pdf", "assets/samples/sample-plain.pdf", "assets/samples/sample-rotated.pdf",
                 "assets/consent.js", "sign-pdf.html", "fill-pdf-form.html", "redact-pdf.html", "docusign-alternative.html",
                 "free-pdf-signer-no-upload.html", "smallpdf-alternative.html", "merge-pdf.html", "split-pdf.html", "compress-pdf.html"]:
        try:
            code, body = fetch(path)
        except Exception as e:  # noqa
            code, body = 0, b""
        check(f"live GET /{path} → 200", code == 200 and len(body) > 0, f"status={code} bytes={len(body)}")

    idx = fetch("index.html")[1].decode("utf-8", "ignore")
    check("live HTML: canonical URL", 'rel="canonical" href="https://signlane.runlocaltools.com/"' in idx)
    check("live HTML: OG image points to live", "https://signlane.runlocaltools.com/assets/og-image.png" in idx)
    check("live HTML: WebApplication + FAQPage JSON-LD", '"@type": "WebApplication"' in idx and '"@type": "FAQPage"' in idx)
    check("live HTML: Consent Mode v2 snippet (default denied) + GA4 ID + consent.js",
          "gtag('consent', 'default'" in idx and "analytics_storage: 'denied'" in idx and "gtag('config', 'G-2BGCGD3G3T')" in idx
          and 'assets/consent.js' in idx and idx.count("googletagmanager.com/gtag/js?id=G-2BGCGD3G3T") == 1)
    check("live HTML: no ad/other third-party scripts", not re.search(r"adsbygoogle|pagead|plausible|umami", idx))
    check("live HTML: no external CDN other than the GA tag",
          not re.search(r'(src|href)="https?://(?!signlane\.runlocaltools\.com|(?:[a-z0-9-]+\.)?runlocaltools\.com|2chil\.github\.io|github\.com|2chil\.gumroad\.com|www\.googletagmanager\.com)', idx))
    root = ET.fromstring(fetch("sitemap.xml")[1].decode("utf-8"))
    locs = [el.text for el in root.iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")]
    lastmods = [el.text for el in root.iter("{http://www.sitemaps.org/schemas/sitemap/0.9}lastmod")]
    mod_urls = {"https://signlane.runlocaltools.com/" + t for t in ["", "sign-pdf.html", "fill-pdf-form.html", "redact-pdf.html", "smallpdf-alternative.html", "merge-pdf.html", "split-pdf.html", "compress-pdf.html"]}
    expect_lastmod = ["2026-12-24" if u in mod_urls else "2026-12-22" for u in locs]
    check("live sitemap has 13 URLs incl. 9 long-tail pages with 2026-12-24 lastmod for new/updated URLs", len(locs) == 13 and len(lastmods) == 13
          and lastmods == expect_lastmod and all(u.startswith("https://signlane.runlocaltools.com/") for u in locs)
          and all(f"https://signlane.runlocaltools.com/{t}" in locs for t in LONGT_TAIL), str(locs))
    for t in LONGT_TAIL:
        html = fetch(t)[1].decode("utf-8", "ignore")
        url = f"https://signlane.runlocaltools.com/{t}"
        ok = (f'rel="canonical" href="{url}"' in html and f'hreflang="en" href="{url}"' in html and f'property="og:url" content="{url}"' in html
              and "G-2BGCGD3G3T" in html and 'assets/consent.js' in html and "<title>" in html and "</title>" in html and f'href="{LONGTAIL_CTA[t]}"' in html)
        check(f"live pSEO {t}: canonical/hreflang/og/GA/consent/CTA", ok)
        m = re.search(r'<script type="application/ld\+json">\s*(\{.*?\})\s*</script>', html, re.S)
        types = [g.get("@type") for g in json.loads(m.group(1)).get("@graph", [])] if m else []
        check(f"live pSEO {t}: JSON-LD BreadcrumbList + FAQPage", "BreadcrumbList" in types and "FAQPage" in types, str(types))
        if t in ("merge-pdf.html", "split-pdf.html", "compress-pdf.html"):
            check(f"live pSEO {t}: HowTo + WebPage JSON-LD and tool-mode CTA", "HowTo" in types and "WebPage" in types and f'href="{LONGTAIL_CTA[t]}"' in html, str(types))
    ECOSYSTEM_LINKS = ["https://runlocaltools.com/", "https://snipbg.runlocaltools.com/", "https://textorbit.runlocaltools.com/",
                       "https://saveimageas.runlocaltools.com/", "https://gridtosheet.runlocaltools.com/"]
    for name in HTML_PAGES:
        fh = fetch(name)[1].decode("utf-8", "ignore")
        check(f"live footer {name}: RunLocalTools hub + 4 sister tool links", all(link in fh for link in ECOSYSTEM_LINKS))
    priv = fetch("privacy.html")[1].decode("utf-8", "ignore")
    check("live privacy has #cookies + GA4 + Gumroad + storage keys", 'id="cookies"' in priv and "G-2BGCGD3G3T" in priv and "Gumroad" in priv and "signlane_consent" in priv)
    check("live robots.txt points to sitemap", "https://signlane.runlocaltools.com/sitemap.xml" in fetch("robots.txt")[1].decode("utf-8"))
    faq = fetch("faq.html")[1].decode("utf-8", "ignore")
    check("live FAQ explains permanent redaction", "permanent redaction" in faq or "permanently" in faq.lower())
    check("live FAQ links to all 9 long-tail guides", all(f'href="{t}"' in faq for t in LONGT_TAIL))
    about = fetch("about.html")[1].decode("utf-8", "ignore")
    check("live About names pdf-lib and pdf.js", "pdf-lib" in about and "pdf.js" in about)
    privacy = fetch("privacy.html")[1].decode("utf-8", "ignore")
    check("live Privacy says documents never leave the browser", "never" in privacy and "browser" in privacy)

    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--disable-dev-shm-usage"])
        ctx = await browser.new_context(viewport={"width": 1440, "height": 1300}, timezone_id="Asia/Seoul", locale="en-US")
        await stub_ga(ctx)
        page = await ctx.new_page()
        bucket = new_bucket()
        await attach_audit(page, bucket)

        # ================= Landing =================
        print("\n[live: landing]", flush=True)
        await page.goto(BASE, wait_until="load")
        await page.wait_for_function("() => !!window.__signlane", timeout=30000)
        await page.wait_for_timeout(300)
        check("live: title mentions SignLane", "SignLane" in await page.title())
        check("live: hero heading visible", "permanently redact" in (await page.locator("h1").inner_text()).lower())
        check("live: 4 trust chips", await page.locator(".trust-row .chip").count() == 4)
        check("live: app.js module loaded (window.__signlane)", await page.evaluate("!!window.__signlane"))
        check("live: dropzone visible", await page.locator("#dropzone").is_visible())
        check("live: 4 PDF mode tabs present and Fill & Sign is default",
              await page.locator(".pdf-mode-tab").count() == 4 and await page.locator("#panelSign").is_visible() and not await page.locator("#panelMerge").is_visible())
        check("live: consent banner visible on first visit + footer Cookie settings injected",
              await page.locator("#cookie-banner").is_visible() and await page.locator(".site-footer [data-cookie-settings]").count() == 1)
        dl = await page.evaluate("window.dataLayer.map(a => Array.from(a))")
        check("live: GA dataLayer starts with consent default (all denied), then js/config G-2BGCGD3G3T",
              dl[0][0] == "consent" and dl[0][1] == "default" and dl[0][2].get("analytics_storage") == "denied" and dl[0][2].get("ad_storage") == "denied"
              and any(a[0] == "config" and len(a) > 1 and a[1] == "G-2BGCGD3G3T" for a in dl), str(dl[:2])[:200])
        check("live: Pro section shows Gumroad buy link ($9) and activate button",
              await page.get_attribute("#proBuyBtn", "href") == GUMROAD_PRODUCT_URL and "$9" in (await page.inner_text("#proBuyBtn"))
              and await page.locator("#proActivateBtn").is_visible())
        check("live: 300 DPI option is labelled Pro for unlicensed visitors", "Pro" in (await page.locator('#dpiSelect option[value="300"]').inner_text()))
        await page.click("#dropBatchBtn")
        await page.wait_for_selector("#proModal:not([hidden])")
        check("live: batch button gated for free visitors (Pro modal, batch panel hidden)",
              not await page.is_visible("#batchPanel") and "ZIP" in (await page.inner_text("#proGateNote")))
        await page.click("#proModalClose")
        await clean_shot(page, SHOTS / "live-landing.png")

        # ================= Live AcroForm flow =================
        print("\n[live: sample form → fill → sign → redact → export]", flush=True)
        await page.locator("#sampleBtn").click()
        await page.wait_for_function("() => window.__signlane.S.bytes && window.__signlane.S.pages.length === 2", timeout=30000)
        await page.wait_for_timeout(350)
        st = await state(page, "({pages: S.pages.length, fields: S.fieldMeta.length, overlays: document.querySelectorAll('.field-el').length, name: S.fileName})")
        check("live: sample form loaded from live site (2 pages, 7 fields, 9 overlays)",
              st == {"pages": 2, "fields": 7, "overlays": 9, "name": "sample-form.pdf"}, str(st))

        await page.locator('.field-input[data-fid="f0_0"]').fill("Jane Doe")
        await page.locator('.field-input[data-fid="f1_0"]').fill("jane@example.com")
        await page.locator('.field-input[data-fid="f2_0"]').fill("서울특별시 강남구 테헤란로 123")
        await page.locator('.field-input[data-fid="f2_0"]').blur()
        await page.select_option('.field-select[data-fid="f3_0"]', "South Korea")
        await page.locator('.field-radio[data-fid="f4_1"]').click()
        await page.locator('.field-check[data-fid="f5_0"]').click()
        await page.wait_for_timeout(120)
        st = await state(page, "({v: S.fieldValues, radio: document.querySelectorAll('.field-radio.selected').length, check: document.querySelectorAll('.field-check.checked').length})")
        check("live: text fields filled (incl. Korean address)", st["v"]["0"] == "Jane Doe" and st["v"]["1"] == "jane@example.com" and st["v"]["2"].startswith("서울특별시"), str(st["v"]))
        check("live: dropdown/radio/checkbox set", st["v"]["3"] == "South Korea" and st["v"]["4"] == "Self-employed" and st["v"]["5"] is True and st["radio"] == 1 and st["check"] == 1)

        # free text, date, check
        await page.locator("#toolText").click()
        await click_page(page, 0, 0.10, 0.72)
        await page.keyboard.type("Apt 4B, Gangnam-gu")
        await page.keyboard.press("Tab")
        await page.wait_for_timeout(100)
        await page.locator("#toolDate").click()
        await click_page(page, 0, 0.55, 0.72)
        await page.wait_for_timeout(100)
        await page.locator("#toolCheck").click()
        await click_page(page, 0, 0.12, 0.82)
        await page.wait_for_timeout(100)
        date_text = (await page.locator(".ann-date").first.inner_text()).strip()
        check("live: free text + date + check placed", await page.locator(".ann-text:not(.ann-date)").count() == 1 and await page.locator(".ann-check").count() == 1 and date_text == TODAY_EN, f"date={date_text!r}")

        # typed signature
        await page.locator("#toolSignature").click()
        await page.wait_for_selector("#sigModal:not([hidden])")
        await page.locator("#sigTabType").click()
        await page.locator("#sigNameInput").fill("Jane Doe")
        await page.wait_for_timeout(550)
        ink = await page.evaluate(
            """() => { const c = document.getElementById('sigTypePreview'); const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for (let i=0;i<d.length;i+=4) if (d[i]<80 && d[i+1]<80) n++; return n; }"""
        )
        check("live: typed signature preview renders cursive ink", ink > 200, f"dark px={ink}")
        await clean_shot(page, SHOTS / "live-signature-modal.png")
        await page.locator("#sigUse").click()
        await page.wait_for_timeout(150)
        await click_page(page, 0, 0.30, 0.615)
        await page.wait_for_timeout(150)
        await set_range(page, "#propWidth", 230)
        st = await state(page, "({sig: document.querySelectorAll('.ann-sig').length, w: S.elements[S.elements.length-1].widthPt})")
        check("live: typed signature placed and resized to 230 pt", st["sig"] == 1 and abs(st["w"] - 230) < 0.01, str(st))
        await clean_shot(page, SHOTS / "live-form-filled.png", "#tool", "() => { const S=window.__signlane.S; S.selectedId=null; window.scrollTo({top: document.querySelector('#tool').getBoundingClientRect().top + window.scrollY - 76, behavior:'instant'}); }")

        # redaction on page 2
        await page.locator("#toolRedact").click()
        await drag_page(page, 1, 0.085, 0.215, 0.63, 0.335)
        await page.wait_for_timeout(150)
        st = await state(page, "({reds: S.elements.filter(e=>e.kind==='redact').length, dis: document.getElementById('flattenToggle').disabled})")
        check("live: redaction rectangle created on page 2 (flatten forced)", st["reds"] == 1 and st["dis"])
        await clean_shot(page, SHOTS / "live-form-annotated.png", "#tool")

        out_form = OUT / "live-form-filled.pdf"
        fname = await wait_download(page, out_form, lambda: page.locator("#downloadBtn").click())
        await page.wait_for_selector("#exportResult:not([hidden])", timeout=40000)
        export_msg = (await page.locator("#exportResult").inner_text()).strip()
        check("live: download name sample-form-signlane.pdf", fname == "sample-form-signlane.pdf", fname)
        check("live: export message reports 200 DPI redaction", "1 page(s) permanently rasterized at 200 DPI" in export_msg, export_msg)
        await clean_shot(page, SHOTS / "live-result.png", "#exportResult", "() => window.scrollBy(0, 360)")
        await page.screenshot(path=str(SHOTS / "live-result.png"))

        d = fitz.open(str(out_form))
        t1 = norm(d[0].get_text())
        t2 = d[1].get_text()
        check("live output: 2 pages", len(d) == 2)
        check("live output: page 1 keeps vector heading", "RENTAL APPLICATION FORM" in t1)
        check("live output: values present (name, email, Korean address)", "Jane Doe" in t1 and "jane@example.com" in t1 and "서울특별시 강남구 테헤란로 123" in t1, t1[:200])
        check("live output: radio + dropdown + free text + date present", "Self-employed" in t1 and "South Korea" in t1 and "Apt 4B, Gangnam-gu" in t1 and TODAY_EN in t1)
        check("live output: signature image embedded", len(d[0].get_images(full=True)) >= 1)
        check("live output: page 2 has NO extractable text", t2.strip() == "", repr(t2[:70]))
        check("live output: secrets absent", all(s not in (t1 + t2) for s in ["123-45-6789", "987-654-3210", "ZEBRA-7731"]))
        imw, imh, _ = image_width_of_page(d[1])
        check("live output: redacted page rasterized at 200 DPI (1700x2200)", 1695 <= imw <= 1705 and 2200 <= imh <= 2210, f"{imw}x{imh}")
        rgb_in = pixel_rgb(d[1], 0.36 * 612, 0.27 * 792)
        rgb_out = pixel_rgb(d[1], 0.85 * 612, 0.90 * 792)
        check("live output: redaction black box", max(rgb_in) < 25, str(rgb_in))
        check("live output: outside redaction stays white", min(rgb_out) > 225, str(rgb_out))
        check("live output: form flattened (no fields left)", not pypdf.PdfReader(str(out_form)).get_fields())
        d.close()
        evs = await page.evaluate("window.dataLayer.filter(a => a[0] === 'event').map(a => ({name: a[1], params: a[2] || {}}))")
        ev_names = [e["name"] for e in evs]
        check("live GA4: pdf_loaded / signature_placed / redaction_applied / pdf_exported events sent",
              all(n in ev_names for n in ("pdf_loaded", "signature_placed", "redaction_applied", "pdf_exported")), str(ev_names))
        check("live GA4: pdf_exported carries pages/redacted_pages/dpi",
              any(e["name"] == "pdf_exported" and e["params"].get("redacted_pages") == 1 and e["params"].get("dpi") == 200 for e in evs), str([e for e in evs if e["name"] == "pdf_exported"])[:200])

        # ================= Live plain PDF flow =================
        print("\n[live: plain PDF → draw signature + initials + Korean text + redact]", flush=True)
        await page.locator("#closeBtn").click()
        await page.wait_for_timeout(120)
        await page.set_input_files("#fileInput", str(FIX / "sample-plain.pdf"))
        await page.wait_for_function("() => window.__signlane.S.bytes && window.__signlane.S.pages.length === 2", timeout=30000)
        await page.wait_for_timeout(350)
        check("live: plain PDF loaded with 0 form fields", await state(page, "S.fieldMeta.length") == 0)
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
        await page.locator("#toolCheck").click()
        await click_page(page, 0, 0.86, 0.42)
        await page.locator("#toolDate").click()
        await click_page(page, 0, 0.60, 0.42)
        await page.wait_for_timeout(100)

        await page.locator("#toolSignature").click()
        await page.wait_for_selector("#sigModal:not([hidden])")
        pad = await page.locator("#sigPad").bounding_box()
        await page.mouse.move(pad["x"] + pad["width"] * 0.18, pad["y"] + pad["height"] * 0.55)
        await page.mouse.down()
        for i in range(1, 20):
            await page.mouse.move(pad["x"] + pad["width"] * (0.18 + 0.03 * i), pad["y"] + pad["height"] * (0.55 + 0.18 * math.sin(i / 2.2)))
        await page.mouse.up()
        check("live: draw pad captured a stroke", len(await state(page, "S.sigStrokes")) >= 1)
        await page.locator("#sigUse").click()
        await page.wait_for_timeout(120)
        await click_page(page, 0, 0.26, 0.455)
        await page.wait_for_timeout(120)
        await page.locator("#toolInitials").click()
        await page.wait_for_selector("#sigModal:not([hidden])")
        await page.locator("#sigTabType").click()
        await page.locator("#sigNameInput").fill("Jane Doe")
        await page.wait_for_timeout(200)
        init_val = await page.locator("#sigInitialsInput").input_value()
        check("live: initials auto-derived (Jane Doe → JD)", init_val == "JD", init_val)
        await page.locator("#sigUse").click()
        await page.wait_for_timeout(120)
        await click_page(page, 0, 0.78, 0.455)
        await page.wait_for_timeout(120)
        check("live: drawn signature + initials placed", await state(page, "document.querySelectorAll('.ann-sig').length") == 2)
        await page.locator("#toolRedact").click()
        await drag_page(page, 1, 0.085, 0.18, 0.65, 0.33)
        await page.wait_for_timeout(150)
        await clean_shot(page, SHOTS / "live-plain-annotated.png", "#tool")

        out_plain = OUT / "live-plain-signed.pdf"
        fname2 = await wait_download(page, out_plain, lambda: page.locator("#downloadBtn").click())
        await page.wait_for_selector("#exportResult:not([hidden])", timeout=40000)
        check("live: plain download name sample-plain-signlane.pdf", fname2 == "sample-plain-signlane.pdf", fname2)
        d = fitz.open(str(out_plain))
        q1t = norm(d[0].get_text())
        q2t = d[1].get_text()
        check("live plain output: original vector text kept", "SERVICE AGREEMENT" in q1t and "Acme Studio" in q1t)
        check("live plain output: Latin + Korean text + date present", "123 Main Street, Apt 4B" in q1t and "서울시 강남구 테헤란로" in q1t and TODAY_EN in q1t, q1t[:260])
        check("live plain output: 2 signature/initials images on page 1", len(d[0].get_images(full=True)) >= 2)
        check("live plain output: check mark drawn as vector lines", len(d[0].get_drawings()) >= 2, f"drawings={len(d[0].get_drawings())}")
        check("live plain output: page 2 has NO extractable text", q2t.strip() == "", repr(q2t[:60]))
        check("live plain output: secrets absent", all(s not in (q1t + q2t) for s in ["FALCON-9042", "77aa-91bc-44de", "billing@falcon-example.test", "021000021"]))
        imw2, imh2, _ = image_width_of_page(d[1])
        check("live plain output: page 2 raster at 200 DPI", 1695 <= imw2 <= 1705, f"{imw2}x{imh2}")
        rgb2 = pixel_rgb(d[1], 0.36 * 612, 0.25 * 792)
        check("live plain output: black redaction box", max(rgb2) < 25, str(rgb2))
        d.close()

        # ================= Network / privacy audit =================
        print("\n[live: network & privacy audit]", flush=True)
        reqs = bucket["requests"]
        hosts = sorted(set(urlparse(r["url"]).hostname or "" for r in reqs))
        doc_hosts = sorted(h for h in hosts if not is_ga_host(h))
        check("live: only signlane.runlocaltools.com contacted for documents (GA tag stubbed locally)", set(doc_hosts) <= ALLOWED_HOSTS, str(hosts))
        check("live: the only third-party host requested is Google Analytics (gtag.js)", all(is_ga_host(h) for h in hosts if h not in ALLOWED_HOSTS), str(hosts))
        check("live: app assets came from signlane.runlocaltools.com", any("/assets/app.js" in r["url"] for r in reqs))
        check("live: sample PDF fetched from live site via GET", any("/assets/samples/sample-form.pdf" in r["url"] and r["method"] == "GET" for r in reqs))
        audit_network(bucket, "main flow")
        cookies = await ctx.cookies()
        storage = await page.evaluate("() => ({l: Object.keys(localStorage), s: Object.keys(sessionStorage)})")
        check("live: no cookies", len(cookies) == 0, str(cookies))
        check("live: no localStorage/sessionStorage keys before any choice", storage == {"l": [], "s": []}, str(storage))

        # ================= Live Pro activation (Gumroad verify mocked) =================
        print("\n[live: Pro activation, 300 DPI unlock, batch panel, deactivate]", flush=True)
        async def handle_verify(route):
            body = route.request.post_data or ""
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({
                "success": "TEST-VALID-KEY-1234" in body,
                "purchase": {"product_id": "o0XGDH8KfjUzK1KFhDVjHA==", "license_key": "TEST-VALID-KEY-1234", "email": "buyer@example.com",
                             "refunded": False, "chargebacked": False, "disputed": False},
                "message": "That license does not exist for the provided product."}))
        await ctx.route(GUMROAD_VERIFY_URL, handle_verify)
        page_pro = await ctx.new_page()
        bucket_pro = new_bucket()
        await attach_audit(page_pro, bucket_pro)
        await page_pro.goto(BASE, wait_until="load")
        await page_pro.wait_for_function("() => !!window.__signlane", timeout=30000)
        await page_pro.wait_for_timeout(250)
        await page_pro.click("#proActivateBtn")
        await page_pro.wait_for_selector("#proModal:not([hidden])")
        await page_pro.fill("#licenseKeyInput", "TEST-VALID-KEY-1234")
        await page_pro.click("#btnActivate")
        await page_pro.wait_for_function("() => window.__signlane.pro().active === true", timeout=15000)
        check("live: valid Gumroad key activates Pro on live site", await page_pro.evaluate("window.__signlane.pro().active") is True)
        stored = await page_pro.evaluate("localStorage.getItem('signlane_pro_license')")
        check("live: license stored in localStorage under signlane_pro_license", bool(stored) and "TEST-VALID-KEY-1234" in stored and "o0XGDH8KfjUzK1KFhDVjHA==" in stored)
        await page_pro.click("#proModalClose")
        check("live: Pro section active + 300 DPI option unlocked", "active" in (await page_pro.inner_text("#proState")).lower()
              and (await page_pro.locator('#dpiSelect option[value="300"]').inner_text()).strip() == "300 DPI")
        await page_pro.click("#dropBatchBtn")
        await page_pro.wait_for_selector("#batchPanel:not([hidden])")
        check("live: batch panel unlocked for Pro (app visible, locked hidden)",
              await page_pro.evaluate("!document.getElementById('batchApp').hidden && document.getElementById('batchLocked').hidden"))
        # deactivate clears the stored license again
        await page_pro.click("#batchClose")
        await page_pro.click("#proActivateBtn")
        await page_pro.wait_for_selector("#proModal:not([hidden])")
        await page_pro.click("#btnDeactivate")
        check("live: deactivate removes the stored license and locks Pro again",
              await page_pro.evaluate("window.__signlane.pro().active === false && localStorage.getItem('signlane_pro_license') === null && !document.body.classList.contains('pro-active')"))
        await page_pro.click("#proModalClose")
        audit_network(bucket_pro, "pro flow")
        await page_pro.close()
        await ctx.unroute(GUMROAD_VERIFY_URL)

        # ================= Live PDF power tools: Merge / Split / Compress =================
        print("\n[live: long-tail CTA pages + Merge / Split / Compress real PDFs]", flush=True)
        ctx_t = await browser.new_context(viewport={"width": 1440, "height": 1300}, timezone_id="Asia/Seoul", locale="en-US")
        await stub_ga(ctx_t)
        page_t = await ctx_t.new_page()
        bucket_t = new_bucket()
        await attach_audit(page_t, bucket_t)

        for hname, mode, cta in [("merge-pdf.html", "merge", "index.html?mode=merge#tool"),
                                 ("split-pdf.html", "split", "index.html?mode=split#tool"),
                                 ("compress-pdf.html", "compress", "index.html?mode=compress#tool")]:
            await page_t.goto(BASE + hname, wait_until="load")
            await page_t.wait_for_timeout(180)
            href = await page_t.locator(".guide-cta .btn-primary").get_attribute("href")
            check(f"live pSEO {hname}: primary CTA targets its tool tab", href == cta, str(href))
            await page_t.locator(".guide-cta .btn-primary").click()
            await page_t.wait_for_function("m => window.__signlane && window.__signlane.S.toolMode === m", arg=mode, timeout=30000)
            check(f"live pSEO {hname}: CTA opens SignLane {mode} tab", f"mode={mode}" in page_t.url and await page_t.locator(f"#panel{mode.capitalize()}").is_visible())

        # ---- Merge PDF on live ----
        await page_t.goto(BASE + "index.html?mode=merge#tool", wait_until="load")
        await page_t.wait_for_function("() => !!window.__signlane", timeout=30000)
        await page_t.set_input_files("#mergeInput", [str(FIX / "sample-form.pdf"), str(FIX / "sample-plain.pdf")])
        await page_t.wait_for_function("() => window.__signlane.mergeState.items.length === 2", timeout=30000)
        await page_t.locator("#mergeList .merge-item").nth(1).locator('[data-merge-act="up"]').click()
        await page_t.wait_for_timeout(120)
        check("live merge: reordered queue is plain then form", await page_t.evaluate("window.__signlane.mergeState.items.map(i => i.name)") == ["sample-plain.pdf", "sample-form.pdf"])
        out_live_merge = OUT / "live-merged.pdf"
        mfn = await wait_download(page_t, out_live_merge, lambda: page_t.click("#mergeDownload"))
        await page_t.wait_for_function("() => !window.__signlane.mergeState.busy && document.getElementById('mergeStatus').classList.contains('is-success')", timeout=60000)
        d = fitz.open(str(out_live_merge))
        mt = [norm(d[i].get_text()) for i in range(len(d))]
        check("live merged PDF: 4 pages in order (plain → form)", mfn == "sample-plain-merged.pdf" and len(d) == 4
              and "SERVICE AGREEMENT" in mt[0] and "CONFIDENTIAL ADDENDUM" in mt[1] and "RENTAL APPLICATION FORM" in mt[2] and "APPLICANT STATEMENT" in mt[3], str([x[:26] for x in mt]))
        check("live merged PDF: producer is SignLane", "SignLane" in (d.metadata.get("producer") or ""), str(d.metadata))
        d.close()
        mev = await page_t.evaluate("window.dataLayer.filter(a => a[0] === 'event' && a[1] === 'pdf_merged').map(a => a[2] || {})")
        check("live merge: GA4 pdf_merged event sent (files=2, pages=4)", bool(mev) and mev[-1].get("files") == 2 and mev[-1].get("pages") == 4, str(mev[-1] if mev else None))

        # ---- Split / Extract PDF on live ----
        await page_t.goto(BASE + "index.html?mode=split#tool", wait_until="load")
        await page_t.wait_for_function("() => !!window.__signlane", timeout=30000)
        await page_t.set_input_files("#splitInput", str(FIX / "sample-pages5.pdf"))
        await page_t.wait_for_function("() => window.__signlane.splitState.pages.length === 5", timeout=30000)
        await page_t.wait_for_function("() => document.getElementById('splitGrid').dataset.rendered === '1'", timeout=30000)
        await page_t.fill("#splitRange", "1-3, 5")
        await page_t.wait_for_timeout(150)
        check("live split: range 1-3, 5 selects 4 pages and 4 thumbnails",
              await page_t.evaluate("[...window.__signlane.splitState.selected]") == [0, 1, 2, 4]
              and await page_t.locator("#splitGrid .split-thumb.is-selected").count() == 4)
        out_live_extract = OUT / "live-split-extracted.pdf"
        efn = await wait_download(page_t, out_live_extract, lambda: page_t.click("#splitExtractBtn"))
        await page_t.wait_for_function("() => !window.__signlane.splitState.busy", timeout=60000)
        d = fitz.open(str(out_live_extract))
        et = [norm(d[i].get_text()) for i in range(len(d))]
        check("live split extract: 4 pages = 1,2,3,5 (page 4 omitted)", efn == "sample-pages5-extracted.pdf" and len(d) == 4
              and all(f"PAGE-TOKEN-{n}" in et[i] for i, n in enumerate([1, 2, 3, 5])) and all("PAGE-TOKEN-4" not in x for x in et), str([x[:26] for x in et]))
        d.close()
        await page_t.click("#splitSelectNone")
        await page_t.locator("#splitGrid .split-thumb").nth(1).click()
        await page_t.locator("#splitGrid .split-thumb").nth(3).click()
        await page_t.wait_for_timeout(120)
        check("live split: thumbnail clicks sync range to 2, 4", await page_t.input_value("#splitRange") == "2, 4")
        out_live_zip = OUT / "live-split-pages.zip"
        zfn = await wait_download(page_t, out_live_zip, lambda: page_t.click("#splitEachBtn"))
        await page_t.wait_for_function("() => !window.__signlane.splitState.busy", timeout=60000)
        zf = zipfile.ZipFile(out_live_zip)
        znames = sorted(zf.namelist())
        zdir = OUT / "live-split-zip"
        zdir.mkdir(exist_ok=True)
        for nm in znames:
            (zdir / nm).write_bytes(zf.read(nm))
        zf.close()
        zp1 = fitz.open(str(zdir / "sample-pages5-page-2.pdf"))
        zp2 = fitz.open(str(zdir / "sample-pages5-page-4.pdf"))
        check("live split each: ZIP holds one 1-page PDF per selected page", zfn == "sample-pages5-split.zip"
              and znames == ["sample-pages5-page-2.pdf", "sample-pages5-page-4.pdf"]
              and len(zp1) == 1 and "PAGE-TOKEN-2" in zp1[0].get_text() and len(zp2) == 1 and "PAGE-TOKEN-4" in zp2[0].get_text(), str(znames))
        zp1.close(); zp2.close()
        sev = await page_t.evaluate("window.dataLayer.filter(a => a[0] === 'event' && a[1] === 'pdf_split').map(a => a[2] || {})")
        check("live split: GA4 pdf_split events sent for extract + separate",
              any(e.get("mode") == "extract" and e.get("pages") == 4 for e in sev) and any(e.get("mode") == "separate" and e.get("files") == 2 for e in sev), str(sev[-2:]))

        # ---- Compress PDF on live ----
        await page_t.goto(BASE + "index.html?mode=compress#tool", wait_until="load")
        await page_t.wait_for_function("() => !!window.__signlane", timeout=30000)
        await page_t.set_input_files("#compressInput", str(FIX / "sample-heavy.pdf"))
        await page_t.wait_for_function("() => window.__signlane.compressState.pages === 2", timeout=30000)
        heavy_orig = (FIX / "sample-heavy.pdf").stat().st_size
        out_live_comp = OUT / "live-compressed.pdf"
        cfn = await wait_download(page_t, out_live_comp, lambda: page_t.click("#compressRun"))
        await page_t.wait_for_function("() => !window.__signlane.compressState.busy && document.getElementById('compressStatus').classList.contains('is-success')", timeout=90000)
        c_out_size = out_live_comp.stat().st_size
        cmsg = (await page_t.inner_text("#compressStatus")).strip()
        check("live compress: output much smaller than original", cfn == "sample-heavy-compressed.pdf" and c_out_size < heavy_orig * 0.5 and "smaller" in cmsg,
              f"{heavy_orig} -> {c_out_size} / {cmsg}")
        d = fitz.open(str(out_live_comp))
        cimgs = [len(d[i].get_images(full=True)) for i in range(len(d))]
        check("live compressed PDF: 2 pages, one JPEG image each, metadata stripped", len(d) == 2 and cimgs == [1, 1]
              and not (d.metadata.get("title") or "").strip() and not (d.metadata.get("author") or "").strip()
              and "SignLane" in (d.metadata.get("producer") or ""), str(d.metadata))
        d.close()
        cev = await page_t.evaluate("window.dataLayer.filter(a => a[0] === 'event' && a[1] === 'pdf_compressed').map(a => a[2] || {})")
        check("live compress: GA4 pdf_compressed event carries original/output bytes and smaller=true",
              bool(cev) and cev[-1].get("original_bytes") == heavy_orig and cev[-1].get("output_bytes") == c_out_size and cev[-1].get("smaller") is True, str(cev[-1] if cev else None))
        await page_t.screenshot(path=str(SHOTS / "live-compress-result.png"), full_page=False)

        audit_network(bucket_t, "pdf tools flow")
        await ctx_t.close()

        # ================= Live consent choice (Accept -> granted, restored on reload) =================
        print("\n[live: consent Accept / persistence]", flush=True)
        ctx_c = await browser.new_context(viewport={"width": 1440, "height": 1000}, timezone_id="Asia/Seoul", locale="en-US")
        await stub_ga(ctx_c)
        page_c = await ctx_c.new_page()
        bucket_c = new_bucket()
        await attach_audit(page_c, bucket_c)
        await page_c.goto(BASE, wait_until="load")
        await page_c.wait_for_function("() => !!window.__signlane", timeout=30000)
        await page_c.wait_for_timeout(250)
        await page_c.click('#cookie-banner [data-consent-choice="granted"]')
        await page_c.wait_for_timeout(400)
        cs = await page_c.evaluate("({choice: localStorage.getItem('signlane_consent'), updates: window.dataLayer.filter(a => a[0] === 'consent' && a[1] === 'update').map(a => a[2])})")
        check("live: Accept stores signlane_consent=granted and updates Consent Mode", cs["choice"] == "granted" and any((u or {}).get("analytics_storage") == "granted" for u in cs["updates"]), str(cs))
        await page_c.reload(wait_until="load")
        await page_c.wait_for_function("() => !!window.__signlane", timeout=30000)
        await page_c.wait_for_timeout(250)
        dl2 = await page_c.evaluate("window.dataLayer.map(a => Array.from(a))")
        check("live: choice persists on reload (banner hidden, consent update granted before config)",
              not await page_c.locator("#cookie-banner").is_visible() and dl2[1][0] == "consent" and dl2[1][1] == "update" and dl2[1][2].get("analytics_storage") == "granted")
        audit_network(bucket_c, "consent flow")
        await ctx_c.close()

        # ================= Korean UI on live =================
        print("\n[live: Korean UI]", flush=True)
        page_ko = await ctx.new_page()
        bucket_ko = new_bucket()
        await attach_audit(page_ko, bucket_ko)
        await page_ko.goto(BASE + "?lang=ko", wait_until="load")
        await page_ko.wait_for_function("() => !!window.__signlane", timeout=30000)
        await page_ko.wait_for_timeout(250)
        check("live ko: html lang=ko", await page_ko.evaluate("document.documentElement.lang") == "ko")
        check("live ko: download button translated", (await page_ko.locator("#downloadBtn").inner_text()).strip() == "PDF 다운로드")
        check("live ko: tool button translated", (await page_ko.locator("#toolText").inner_text()).strip() == "텍스트")
        check("live ko: hero translated", "영구 삭제" in await page_ko.locator("h1").inner_html())
        await clean_shot(page_ko, SHOTS / "live-landing-ko.png")
        audit_network(bucket_ko, "ko page")

        await ctx.close()
        await browser.close()

    passed = sum(1 for _, ok, _ in results if ok)
    total = len(results)
    print("\n" + "=" * 60, flush=True)
    print(f"{passed}/{total} live checks passed", flush=True)
    failed = [(n, dd) for n, ok, dd in results if not ok]
    if failed:
        print("FAILED:", flush=True)
        for n, dd in failed:
            print(f"  - {n} — {dd}", flush=True)
    return 0 if passed == total else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
