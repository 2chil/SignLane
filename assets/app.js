/* SignLane — Fill, sign & permanently redact PDFs — 100% in the browser.
 * pdf-lib (MIT) + pdf.js (Apache-2.0) + fontkit (MIT) + OFL fonts. No network uploads. */

import * as pdfjsLib from './vendor/pdf.min.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.mjs', import.meta.url).href;

const PDFLib = window.PDFLib;
const fontkit = window.fontkit;
const {
  PDFDocument, StandardFonts, degrees, rgb, LineCapStyle, PDFName,
  PDFTextField, PDFCheckBox, PDFRadioGroup, PDFDropdown, PDFSignature,
} = PDFLib;

const MAX_FILE_BYTES = 100 * 1024 * 1024;
const FONT_URLS = {
  greatvibes: { family: 'SL Great Vibes', url: 'assets/vendor/fonts/GreatVibes-Regular.ttf' },
  nanumpen: { family: 'SL Nanum Pen', url: 'assets/vendor/fonts/NanumPenScript-Regular.ttf' },
  body: { family: 'SL NanumGothic', url: 'assets/vendor/fonts/NanumGothic-Regular.ttf' },
};
const KOREAN_FONT_URL = 'assets/vendor/fonts/NanumGothic-Regular.ttf';
const SIGNATURE_COLORS = { black: '#0b1220', blue: '#1d4ed8', red: '#b91c1c' };
const PDF_COLORS = { black: [0, 0, 0], blue: [0.113, 0.306, 0.847], red: [0.725, 0.11, 0.11] };

/* ---------- SignLane Pro (Gumroad lifetime license) ---------- */
const GUMROAD_PRODUCT_URL = 'https://2chil.gumroad.com/l/signlane-pro';
const GUMROAD_PRODUCT_ID = 'o0XGDH8KfjUzK1KFhDVjHA==';
const GUMROAD_VERIFY_URL = 'https://api.gumroad.com/v2/licenses/verify';
const PRO_STORAGE_KEY = 'signlane_pro_license';
const PRO_RECHECK_MS = 7 * 24 * 60 * 60 * 1000;
const FREE_SAVED_SIG_LIMIT = 1;
const BATCH_MAX_FILES = 20;

/* GA4 event helper: no-op when gtag is unavailable (and respects Consent Mode v2). */
function track(name, params) {
  try {
    if (typeof window.gtag === 'function') window.gtag('event', name, params || {});
  } catch (_) { /* analytics must never break the tool */ }
}

/* ====================================================================== */
/*  i18n                                                                  */
/* ====================================================================== */

const I18N = {
  en: {
    nav_how: 'How it works', nav_why: 'Why SignLane', nav_pro: 'Pro', nav_faq: 'FAQ', nav_about: 'About', nav_privacy: 'Privacy', nav_open: 'Open a PDF',
    lang_label: 'Language',
    hero_eyebrow: '100% On-Device PDF Filling & Signing · Nothing is uploaded',
    hero_h1: 'Fill, sign & <span class="grad">permanently redact</span> PDFs',
    hero_lead: 'Complete fillable forms, add text, checkmarks, dates and signatures, and truly erase sensitive details — all inside your browser tab. No upload, no sign-up, no daily limit.',
    hero_cta_primary: 'Open a PDF — free', hero_cta_secondary: 'See Pro — $9 once',
    hero_answer: '<strong>Free plan:</strong> fill, sign, permanently redact, merge, split and compress PDFs — unlimited, no account, no watermark. <strong>Pro is $9 once</strong> (not a subscription): batch up to 20 PDFs + one ZIP, 300 DPI redaction and unlimited saved signatures. 100% on-device — your PDFs never leave your browser. <a href="#pro">Compare Free vs Pro →</a>',
    chip_no_upload: 'No Uploads', chip_on_device: '100% On-Device', chip_unlimited: 'Free & Unlimited', chip_redaction: 'True Redaction',
    drop_title: 'Drop your PDF here',
    drop_sub: 'or choose a file from your device — it never leaves your browser.',
    drop_choose: 'Choose PDF', drop_sample: 'Try a sample form',
    drop_note: '100% processed on your device · No upload · No account',
    drop_limit: 'Up to 100 MB. Encrypted PDFs must be unlocked first.',
    how_kicker: 'How it works', how_title: 'Filled, signed and redacted in three steps',
    how_lead: 'No account, no upload, no watermark. Your file is opened, edited and saved entirely inside this browser tab.',
    how1_t: 'Open your PDF', how1_d: 'Drop a file or pick it from your device. It is parsed right here — never sent to a server.',
    how2_t: 'Fill & sign', how2_d: 'Type into auto-detected AcroForm fields, place text, checks and dates, then draw or type a signature or initials and drop it anywhere.',
    how3_t: 'Redact & download', how3_d: 'Mark sensitive areas for permanent redaction. Those pages are rebuilt as high-resolution images so the original text cannot be copied or searched. Download instantly.',
    why_kicker: 'Why SignLane', why_title: 'The private alternative to Adobe, Smallpdf & iLovePDF',
    why_lead: 'No sign-in wall, no daily cap, no server upload, no 5-year storage of your signed documents.',
    why1_t: 'AcroForm auto-detection', why1_d: 'Text fields, checkboxes, radio groups and dropdowns are detected automatically and become editable right on the page. Flat PDFs get free text, checks and date stamps anywhere.',
    why2_t: 'Draw, type or initials', why2_d: 'Draw a signature with mouse, touch or stylus, or type one in a handwriting style. Generate initials automatically and resize them to fit any line.',
    why3_t: 'Real permanent redaction', why3_d: 'Not a black box laid on top. Redacted pages are rasterized at high DPI into a brand-new document — the original text stream is gone, so nothing can be copied, searched or extracted.',
    why4_t: '100% local & unlimited', why4_d: 'Zero uploads, no sign-up, no watermark, no limits. Pages without redactions keep their vector text and sharpness, and form flattening is optional.',
    pro_kicker: 'Pro', pro_title: 'SignLane Pro', pro_badge: '$9 one-time',
    pro_lead: 'One-time $9 lifetime license for heavier paperwork. The free tool stays free and unlimited.',
    pro_cmp_head: 'What you get', pro_cmp_free: 'Free', pro_cmp_pro: 'Pro — $9 once',
    pro_cmp_r1: 'Fill, sign, redact, merge, split & compress PDFs', pro_cmp_r1f: 'Unlimited · no account · no watermark', pro_cmp_r1p: 'Same — stays free',
    pro_cmp_r2: 'Batch queue + one ZIP download', pro_cmp_r2f: 'Not included', pro_cmp_r2p: 'Up to 20 PDFs per batch, one ZIP',
    pro_cmp_r3: 'Redaction resolution', pro_cmp_r3f: '150 / 200 DPI', pro_cmp_r3p: '300 DPI for print-quality output',
    pro_cmp_r4: 'Saved signatures on this device', pro_cmp_r4f: '1', pro_cmp_r4p: 'Unlimited',
    pro_cmp_r5: 'License key', pro_cmp_r5f: '—', pro_cmp_r5p: 'One key on every browser and device you use',
    pro_cmp_r6: 'Price', pro_cmp_r6f: 'Free forever', pro_cmp_r6p: '$9 one time · no subscription',
    pro1: 'Batch queue for multiple PDFs with one ZIP download', pro2: '300 DPI redaction for print-quality output (free: 150 / 200 DPI)', pro3: 'Unlimited saved signatures on this device (free: 1)', pro4: 'One license key works on every browser and device you use',
    pro_note: 'One-time payment · No subscription · The free tool stays free and unlimited.',
    pro_get: 'Get SignLane Pro — $9',
    pro_activate_btn: 'Already bought? Activate license',
    pro_btn_manage: 'Manage license',
    pro_state_free: 'Pro is not active on this browser yet.',
    pro_state_active: 'Pro is active on this browser · license {key}',
    pro_modal_title: 'Unlock SignLane Pro — $9 lifetime',
    pro_modal_lead: 'One-time $9, no subscription. One license key works on every browser and device you use.',
    pro_close: 'Close dialog',
    pro_modal_buy: 'Buy on Gumroad — $9',
    pro_modal_buy_note: 'One-time $9, no subscription. Opens Gumroad checkout in a new tab — your key appears on the receipt and by email; your PDFs never leave your browser.',
    pro_modal_divider: 'Already bought? Activate your license',
    pro_license_label: 'License key',
    pro_license_ph: 'Paste your Gumroad license key',
    pro_btn_activate: 'Activate license',
    pro_btn_deactivate: 'Deactivate this browser',
    pro_active_title: 'Pro is active on this browser.',
    pro_err_empty: 'Paste your Gumroad license key first.',
    pro_err_short: 'That doesn’t look like a Gumroad license key. Paste the full key from your receipt.',
    pro_verifying: 'Verifying your license with Gumroad…',
    pro_err_invalid: 'That license key wasn’t recognized for SignLane Pro. Check for typos and paste the key from your Gumroad receipt.',
    pro_err_network: 'Couldn’t reach Gumroad to verify the key. Check your connection and try again.',
    pro_err_refunded: 'This license was refunded and is no longer active.',
    pro_err_chargeback: 'This license was charged back and is no longer active.',
    pro_err_disputed: 'This license is under a payment dispute and is not active.',
    pro_err_other_product: 'This key belongs to a different product.',
    pro_ok_activated: 'Pro unlocked on this browser. Batch signing, 300 DPI redaction and unlimited saved signatures are ready.',
    pro_toast_activated: 'Pro unlocked on this browser.',
    pro_toast_deactivated: 'Pro deactivated on this browser.',
    pro_revalidate_invalid: 'This Pro license is no longer valid. Please check your Gumroad receipt.',
    pro_gate_dpi: '300 DPI redaction is a Pro feature — the free tool rasterizes at 150 or 200 DPI.',
    pro_gate_sig: 'The free tool saves 1 signature on this device. Pro unlocks unlimited saved signatures.',
    sig_limit_free: 'Free: 1 saved signature on this device · Pro: unlimited',
    sig_limit_pro: 'Pro: unlimited saved signatures',
    dpi_300_pro: '300 DPI (Pro)',
    batch_btn: 'Batch',
    batch_title: 'Batch sign PDFs',
    batch_badge: 'Pro',
    batch_lead: 'Queue several PDFs, stamp one signature on each and download them together as a single ZIP. Everything happens in your browser.',
    batch_locked_t: 'Batch signing is a Pro feature',
    batch_locked_d: 'Add many PDFs to one queue, place the same signature on each, flatten and download everything as a single ZIP.',
    batch_add: 'Add PDFs',
    batch_add_hint: 'Choose one or more PDFs (up to 20). Nothing is uploaded.',
    batch_queue_title: 'Queue',
    batch_empty: 'No PDFs in the queue yet.',
    batch_remove: 'Remove',
    batch_signature: 'Signature',
    batch_sig_none: 'No signature (flatten only)',
    batch_sig_new: 'New signature…',
    batch_sig_no_saved: 'No saved signature yet — create one with “New signature…”, or save one from the Signature tool.',
    batch_sig_for_batch: 'Choose the signature to stamp on every PDF in the queue.',
    batch_sig_selected: 'Signature selected for the batch.',
    batch_page: 'Page',
    batch_page_last: 'Last page',
    batch_page_first: 'First page',
    batch_pos: 'Position',
    batch_pos_br: 'Bottom right',
    batch_pos_bc: 'Bottom center',
    batch_pos_bl: 'Bottom left',
    batch_pos_tr: 'Top right',
    batch_width: 'Signature width',
    batch_date: 'Add today’s date under the signature',
    batch_flatten: 'Flatten form fields',
    batch_process: 'Sign & process all',
    batch_zip: 'Download ZIP',
    batch_clear: 'Clear queue',
    batch_status_queued: 'Queued',
    batch_status_done: 'Signed',
    batch_status_error: 'Failed',
    batch_processing: 'Processing {i}/{n}: {name}…',
    batch_done: '{n} PDF(s) signed — download the ZIP.',
    batch_zip_done: 'Downloaded {name} · {n} PDFs · {size}',
    batch_toast_added: '{n} PDF(s) added to the batch queue.',
    batch_toast_need: 'Select a signature first, or choose “No signature” to flatten only.',
    batch_need_files: 'Add at least one PDF to the queue first.',
    batch_toast_max: 'Up to {n} PDFs fit in one batch.',
    faq_cta: 'Read the FAQ',
    footer_tagline: '100% in your browser. No uploads, no accounts. Analytics only with your consent.',
    footer_faq: 'FAQ', footer_about: 'About', footer_privacy: 'Privacy',
    // --- tool ---
    error_not_pdf: 'That file is not a PDF. Please choose a PDF document.',
    error_empty: 'The file is empty. Please choose another PDF.',
    error_too_big: 'This file is larger than 100 MB.',
    error_encrypted: 'This PDF is password-protected or encrypted. Unlock it first, then try again.',
    error_broken: 'Could not read this PDF. It may be corrupted.',
    file_meta: '{pages} pages · {fields} form fields · {size}',
    tool_text: 'Text', tool_check: 'Check', tool_date: 'Date', tool_signature: 'Signature', tool_initials: 'Initials', tool_redact: 'Redact', tool_undo: 'Undo',
    download: 'Download PDF', download_busy: 'Preparing PDF…', close_file: 'Close file',
    ws_flatten: 'Flatten form fields', ws_dpi: 'Raster', ws_flatten_forced: 'Form fields are always flattened when a redaction is applied.',
    ws_export_title: 'Redaction & export', ws_export_note: 'Redacted pages are flattened to a high-resolution image on export, so the original text cannot be copied or searched.',
    ws_dpi_note: 'DPI used to rasterize redacted pages.',
    hint_text: 'Click on the page where you want to add text.',
    hint_check: 'Click on the page where you want to place a checkmark.',
    hint_date: 'Click on the page where you want to stamp today’s date.',
    hint_signature: 'Click on the page to place your signature.',
    hint_initials: 'Click on the page to place your initials.',
    hint_redact: 'Drag across the sensitive area to mark it for permanent redaction.',
    hint_escape: 'Press Esc to cancel.', hint_cancel: 'Cancel',
    panel_fields: 'Form fields', panel_annotations: 'Annotations', panel_export: 'Redaction & export',
    fields_count: '{n} fields', fields_none: 'No fillable form fields detected in this PDF. Use the tools above to place text, checkmarks, dates and signatures anywhere on the page.',
    fields_text: 'Text', fields_checkbox: 'Checkbox', fields_radio: 'Radio', fields_dropdown: 'Dropdown', fields_signature: 'Signature field',
    fields_ph_text: 'Type here…', fields_ph_select: 'Select…', fields_sign_here: 'Sign here',
    ann_none: 'Nothing added yet. Choose a tool above and click on a page.',
    ann_remove: 'Remove', ann_page: 'Page {n}',
    ann_text_default: 'Text',
    ann_type_text: 'Text', ann_type_check: 'Check', ann_type_date: 'Date', ann_type_signature: 'Signature', ann_type_initials: 'Initials', ann_type_redact: 'Redacted area',
    ann_redact_tag: 'REDACTED',
    prop_selected: 'Selected', prop_delete: 'Delete', prop_content: 'Content', prop_size: 'Size (pt)', prop_width: 'Width (pt)', prop_color: 'Color',
    color_black: 'Black', color_blue: 'Blue', color_red: 'Red',
    prop_redact_note: 'On export this area is covered by a solid black box and the whole page is rebuilt as an image — the original text underneath is removed.',
    prop_text_note: 'Drag to move. Drag the corner handle to resize.',
    prop_sign_note: 'Drag to move. Drag the corner handle or use the width slider to resize.',
    sig_title_signature: 'Create signature', sig_title_initials: 'Create initials',
    sig_tab_draw: 'Draw', sig_tab_type: 'Type',
    sig_draw_hint: 'Draw your signature with your mouse, finger or stylus.',
    sig_draw_hint_initials: 'Draw your initials with your mouse, finger or stylus.',
    sig_clear: 'Clear', sig_name_label: 'Your name', sig_name_ph: 'Jane Doe',
    sig_initials_label: 'Initials', sig_initials_ph: 'JD', sig_style_label: 'Style',
    sig_style_cursive: 'Elegant cursive', sig_style_pen: 'Handwritten pen (Korean OK)',
    sig_remember: 'Remember this signature on this device', sig_saved: 'Saved on this device',
    sig_cancel: 'Cancel', sig_use_signature: 'Use signature', sig_use_initials: 'Use initials',
    sig_draw_error: 'Draw something first, then press Use.', sig_type_error: 'Enter a name first.',
    sig_close: 'Close dialog',
    toast_loading: 'Opening PDF…', toast_loaded: 'Loaded {name} — {pages} pages, {fields} form fields.',
    toast_undo_empty: 'Nothing to undo.', toast_deleted: 'Element removed.', toast_redact_added: 'Area marked for permanent redaction.',
    toast_sig_ready: 'Now click on the page to place your {what}.',
    export_busy: 'Building your PDF…', export_raster_busy: 'Rasterizing page {n} at {dpi} DPI…',
    export_done: 'Downloaded {name} · {pages} pages · {size}',
    export_done_redact: 'Downloaded {name} · {pages} pages · {redacted} page(s) permanently rasterized at {dpi} DPI · {size}',
    export_failed: 'Export failed: {msg}',
    // --- PDF power tools: merge / split / compress ---
    mode_sign: 'Fill & Sign', mode_merge: 'Merge PDF', mode_split: 'Split / Extract', mode_compress: 'Compress PDF', mode_free: 'Free · Local',
    page_count: '{n} pages', move_up: 'Move up', move_down: 'Move down', remove_item: 'Remove',
    merge_title: 'Merge PDF files',
    merge_lead: 'Combine multiple PDFs into one document. Drag to reorder or use the arrows, then download a single merged PDF — 100% in your browser.',
    merge_drop_t: 'Drop PDFs here to merge',
    merge_drop_s: 'or choose two or more PDF files from your device — nothing is uploaded.',
    merge_choose: 'Choose PDF files', merge_add_more: 'Add more PDFs', merge_list_title: 'Files to merge', merge_clear: 'Clear list',
    merge_download: 'Merge & download PDF', merge_busy: 'Merging…',
    merge_hint_min: 'Add at least 2 PDFs to merge.',
    merge_max: 'Up to {n} PDFs can be merged at once.',
    merge_ready: '{n} PDFs · {pages} pages total — ready to merge.',
    merge_merging: 'Merging {n} PDFs…',
    merge_done: 'Merged {n} PDFs into {name} · {pages} pages · {size}',
    merge_skipped: 'Some files were skipped: {msg}',
    split_title: 'Split or extract PDF pages',
    split_lead: 'Pick pages by clicking thumbnails or by typing a range like 1-3, 5. Extract them into one new PDF, or split each selected page into its own file (ZIP).',
    split_drop_t: 'Drop a PDF here to split',
    split_drop_s: 'or choose a PDF from your device — pages stay in your browser.',
    split_choose: 'Choose PDF', split_range_label: 'Pages to extract', split_range_ph: 'e.g. 1-3, 5',
    split_range_invalid: 'Enter page numbers like 1-3, 5 (this PDF has {total} pages).',
    split_select_all: 'Select all', split_select_none: 'Clear selection',
    split_tip: 'Click page thumbnails to toggle pages. The range box and thumbnails stay in sync.',
    split_extract: 'Extract selected pages to PDF', split_each: 'Split each selected page (ZIP)',
    split_selected: '{n} of {total} pages selected', split_none: 'Select at least one page.',
    split_each_need_two: 'Select at least 2 pages to split into separate PDFs.',
    split_extracting: 'Building PDF from {n} page(s)…', split_done: 'Downloaded {name} · {pages} page(s) · {size}',
    split_each_busy: 'Splitting {n} pages into separate PDFs…', split_each_done: 'Downloaded {name} · {n} separate PDFs · {size}',
    split_file_meta: '{pages} pages · {size}',
    compress_title: 'Compress & optimize PDF',
    compress_lead: 'Reduce PDF size in your browser. Resample pages as JPEG at the DPI and quality you choose, or strip metadata only. If the result is not smaller, SignLane tells you instead of handing you a larger file.',
    compress_drop_t: 'Drop a PDF here to compress', compress_drop_s: 'or choose a PDF from your device — nothing is uploaded.',
    compress_choose: 'Choose PDF', compress_file_meta: '{pages} pages · {size} original',
    compress_mode_label: 'Method', compress_mode_raster: 'Resample pages as JPEG + remove metadata', compress_mode_clean: 'Remove metadata only (keep text & vectors)',
    compress_dpi_label: 'Image DPI', compress_quality_label: 'JPEG quality',
    compress_raster_note: 'Pages become images, so text will no longer be selectable. Lower DPI and quality make the file smaller; check the result before sending it.',
    compress_clean_note: 'Keeps text, links and vector graphics intact. Only document metadata (title, author, subject, keywords) is removed and the file is rebuilt.',
    compress_run: 'Compress & download PDF', compress_working: 'Compressing page {i}/{n}…', compress_working_clean: 'Cleaning metadata and rebuilding PDF…',
    compress_done: 'Compressed: {from} → {to} ({percent}% smaller) · {pages} pages · downloaded {name}',
    compress_clean_done: 'Metadata removed: {from} → {to} ({percent}% smaller) · {pages} pages · downloaded {name}',
    compress_not_smaller: 'This PDF is already well optimized — the result would be larger ({from} → {to}). Try a lower DPI/JPEG quality, choose “Remove metadata only”, or keep your original.',
    compress_anyway: 'Download anyway', compress_anyway_done: 'Downloaded the larger version: {name} · {size}',
  },
  ko: {
    nav_how: '작동 방식', nav_why: 'SignLane인 이유', nav_pro: 'Pro', nav_faq: 'FAQ', nav_about: '소개', nav_privacy: '개인정보', nav_open: 'PDF 열기',
    lang_label: '언어',
    hero_eyebrow: '100% 기기 내 PDF 작성·서명 · 아무것도 업로드되지 않습니다',
    hero_h1: 'PDF <span class="grad">작성·서명·영구 삭제</span>를 브라우저에서',
    hero_lead: '입력 가능한 양식을 채우고, 텍스트·체크·날짜·서명을 넣고, 민감한 내용은 진짜로 지우세요. 모두 브라우저 탭 안에서 처리됩니다. 업로드 없음, 가입 없음, 하루 횟수 제한 없음.',
    hero_cta_primary: 'PDF 열기 — 무료', hero_cta_secondary: 'Pro 보기 — $9 1회',
    hero_answer: '<strong>무료 플랜:</strong> PDF 작성·서명·영구 삭제·병합·분할·압축 — 무제한, 계정 없음, 워터마크 없음. <strong>Pro는 $9 1회</strong>(구독 아님): 최대 20개 PDF 일괄 서명 + ZIP 하나, 300 DPI 삭제, 저장 서명 무제한. 100% 기기 내 처리 — PDF가 브라우저 밖으로 나가지 않습니다. <a href="#pro">무료 vs Pro 비교 →</a>',
    chip_no_upload: '업로드 없음', chip_on_device: '100% 기기 내 처리', chip_unlimited: '무료·무제한', chip_redaction: '진짜 영구 삭제',
    drop_title: 'PDF를 여기에 놓으세요',
    drop_sub: '또는 기기에서 파일을 선택하세요 — 파일은 브라우저를 떠나지 않습니다.',
    drop_choose: 'PDF 선택', drop_sample: '샘플 양식 체험',
    drop_note: '100% 기기에서 처리 · 업로드 없음 · 계정 불필요',
    drop_limit: '최대 100MB. 암호가 걸린 PDF는 먼저 잠금을 해제하세요.',
    how_kicker: '작동 방식', how_title: '세 단계면 충분합니다',
    how_lead: '계정도, 업로드도, 워터마크도 없습니다. 파일은 이 브라우저 탭 안에서 열고, 편집하고, 저장됩니다.',
    how1_t: 'PDF 불러오기', how1_d: '파일을 끌어다 놓거나 기기에서 선택하세요. 서버로 보내지 않고 이 자리에서 바로 엽니다.',
    how2_t: '양식 작성·서명', how2_d: '자동으로 찾은 AcroForm 필드에 입력하고, 텍스트·체크·날짜를 배치한 뒤, 그리거나 타이핑한 서명·이니셜을 원하는 곳에 놓으세요.',
    how3_t: '영구 삭제 후 다운로드', how3_d: '민감한 영역을 지정하면 해당 페이지가 고해상도 이미지로 다시 만들어져 원본 텍스트가 복사·검색되지 않습니다. 완성된 PDF는 바로 저장됩니다.',
    why_kicker: '왜 SignLane인가', why_title: 'Adobe·Smallpdf·iLovePDF의 번거로움 없는 대안',
    why_lead: '로그인 벽도, 하루 한도도, 서버 업로드도, 서명 문서 5년 보관도 없습니다.',
    why1_t: 'AcroForm 자동 감지', why1_d: '텍스트·체크박스·라디오·드롭다운 필드를 자동으로 찾아 페이지 위에서 바로 입력합니다. 평면 PDF에는 자유 텍스트·체크·날짜를 어디든 놓을 수 있습니다.',
    why2_t: '그리기·타이핑·이니셜 서명', why2_d: '마우스·터치·펜으로 서명을 그리고, 필기체 타이핑 서명이나 이니셜을 만들어 원하는 위치에 크기를 조절해 배치하세요.',
    why3_t: '검은 박스가 아닌 진짜 영구 삭제', why3_d: '레닥션한 페이지는 고해상도로 래스터화해 문서를 새로 만듭니다. 덮는 수준이 아니라 원본 텍스트 스트림 자체가 사라져 복사·검색·추출이 불가능합니다.',
    why4_t: '100% 로컬, 무제한, 벡터 품질 유지', why4_d: '서버 업로드 0건, 가입 없음, 워터마크 없음, 횟수 제한 없음. 레닥션하지 않은 페이지의 입력·서명은 벡터·텍스트 품질 그대로 유지됩니다.',
    pro_kicker: 'Pro', pro_title: 'SignLane Pro', pro_badge: '$9 일회성',
    pro_lead: '문서가 많은 분을 위한 $9 일회성 평생 라이선스. 무료 도구는 계속 무료·무제한입니다.',
    pro_cmp_head: '제공 내용', pro_cmp_free: '무료', pro_cmp_pro: 'Pro — $9 1회',
    pro_cmp_r1: 'PDF 작성·서명·삭제·병합·분할·압축', pro_cmp_r1f: '무제한 · 계정 없음 · 워터마크 없음', pro_cmp_r1p: '동일 — 계속 무료',
    pro_cmp_r2: '배치 대기열 + ZIP 다운로드', pro_cmp_r2f: '미포함', pro_cmp_r2p: '배치당 최대 20개 PDF, ZIP 하나',
    pro_cmp_r3: '삭제(레닥션) 해상도', pro_cmp_r3f: '150 / 200 DPI', pro_cmp_r3p: '인쇄 품질 300 DPI',
    pro_cmp_r4: '이 기기에 저장된 서명', pro_cmp_r4f: '1개', pro_cmp_r4p: '무제한',
    pro_cmp_r5: '라이선스 키', pro_cmp_r5f: '—', pro_cmp_r5p: '키 하나로 모든 브라우저·기기에서 사용',
    pro_cmp_r6: '가격', pro_cmp_r6f: '영구 무료', pro_cmp_r6p: '$9 1회 · 구독 없음',
    pro1: '여러 PDF를 한 큐에 담고 ZIP 하나로 내려받기', pro2: '인쇄 품질의 300 DPI 레닥션(무료: 150/200 DPI)', pro3: '이 기기에 서명 무제한 저장(무료: 1개)', pro4: '라이선스 키 하나로 사용하는 모든 브라우저·기기에서 사용',
    pro_note: '일회성 결제 · 구독 없음 · 무료 도구는 계속 무료·무제한.',
    pro_get: 'SignLane Pro 구매 — $9',
    pro_activate_btn: '이미 구매하셨나요? 라이선스 활성화',
    pro_btn_manage: '라이선스 관리',
    pro_state_free: '이 브라우저에서는 아직 Pro가 활성화되지 않았습니다.',
    pro_state_active: '이 브라우저에서 Pro 활성화됨 · 라이선스 {key}',
    pro_modal_title: 'SignLane Pro 잠금 해제 — $9 평생 라이선스',
    pro_modal_lead: '$9 1회 결제, 구독 없음. 라이선스 키 하나로 사용하는 모든 브라우저와 기기에서 쓸 수 있습니다.',
    pro_close: '대화상자 닫기',
    pro_modal_buy: 'Gumroad에서 구매 — $9',
    pro_modal_buy_note: '$9 1회 결제, 구독 없음. 새 탭에서 Gumroad 결제가 열리며 라이선스 키는 영수증과 이메일로 발급됩니다. PDF는 브라우저 밖으로 나가지 않습니다.',
    pro_modal_divider: '이미 구매하셨나요? 라이선스 활성화',
    pro_license_label: '라이선스 키',
    pro_license_ph: 'Gumroad 라이선스 키를 붙여넣으세요',
    pro_btn_activate: '라이선스 활성화',
    pro_btn_deactivate: '이 브라우저에서 비활성화',
    pro_active_title: '이 브라우저에서 Pro가 활성화되어 있습니다.',
    pro_err_empty: '먼저 Gumroad 라이선스 키를 붙여넣으세요.',
    pro_err_short: 'Gumroad 라이선스 키 형식이 아닙니다. 영수증에 있는 전체 키를 붙여넣으세요.',
    pro_verifying: 'Gumroad에서 라이선스를 확인하는 중…',
    pro_err_invalid: 'SignLane Pro 라이선스 키로 인식되지 않았습니다. 오타를 확인하고 Gumroad 영수증의 키를 붙여넣으세요.',
    pro_err_network: 'Gumroad에 연결해 키를 확인하지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.',
    pro_err_refunded: '환불 처리된 라이선스라 더 이상 활성 상태가 아닙니다.',
    pro_err_chargeback: '지불 거절(차지백)된 라이선스라 더 이상 활성 상태가 아닙니다.',
    pro_err_disputed: '결제 분쟁 중인 라이선스라 활성 상태가 아닙니다.',
    pro_err_other_product: '다른 상품의 키입니다.',
    pro_ok_activated: '이 브라우저에서 Pro가 활성화되었습니다. 배치 서명, 300 DPI 레닥션, 무제한 서명 저장을 사용할 수 있습니다.',
    pro_toast_activated: '이 브라우저에서 Pro가 활성화되었습니다.',
    pro_toast_deactivated: '이 브라우저에서 Pro가 비활성화되었습니다.',
    pro_revalidate_invalid: '이 Pro 라이선스가 더 이상 유효하지 않습니다. Gumroad 영수증을 확인하세요.',
    pro_gate_dpi: '300 DPI 레닥션은 Pro 기능입니다 — 무료 도구는 150/200 DPI로 래스터화합니다.',
    pro_gate_sig: '무료 도구는 이 기기에 서명을 1개까지 저장합니다. Pro에서 무제한으로 저장할 수 있습니다.',
    sig_limit_free: '무료: 이 기기에 서명 1개 저장 · Pro: 무제한',
    sig_limit_pro: 'Pro: 서명 무제한 저장',
    dpi_300_pro: '300 DPI (Pro)',
    batch_btn: '배치',
    batch_title: 'PDF 배치 서명',
    batch_badge: 'Pro',
    batch_lead: '여러 PDF를 큐에 담고, 같은 서명을 하나씩 찍어 한 번에 ZIP으로 내려받으세요. 모든 처리는 브라우저 안에서 이루어집니다.',
    batch_locked_t: '배치 서명은 Pro 기능입니다',
    batch_locked_d: '여러 PDF를 한 큐에 담고, 같은 서명을 찍고, 플래튼해서 ZIP 하나로 내려받으세요.',
    batch_add: 'PDF 추가',
    batch_add_hint: 'PDF를 하나 이상 선택하세요(최대 20개). 아무것도 업로드되지 않습니다.',
    batch_queue_title: '큐',
    batch_empty: '아직 큐에 담긴 PDF가 없습니다.',
    batch_remove: '빼기',
    batch_signature: '서명',
    batch_sig_none: '서명 없음 (플래튼만)',
    batch_sig_new: '새 서명 만들기…',
    batch_sig_no_saved: '저장된 서명이 아직 없습니다 — “새 서명 만들기…”로 만들거나 서명 도구에서 기기에 저장하세요.',
    batch_sig_for_batch: '큐에 있는 모든 PDF에 찍을 서명을 선택하세요.',
    batch_sig_selected: '배치에 사용할 서명을 선택했습니다.',
    batch_page: '페이지',
    batch_page_last: '마지막 페이지',
    batch_page_first: '첫 페이지',
    batch_pos: '위치',
    batch_pos_br: '오른쪽 아래',
    batch_pos_bc: '가운데 아래',
    batch_pos_bl: '왼쪽 아래',
    batch_pos_tr: '오른쪽 위',
    batch_width: '서명 너비',
    batch_date: '서명 아래에 오늘 날짜 넣기',
    batch_flatten: '양식 필드 플래튼',
    batch_process: '서명하고 모두 처리',
    batch_zip: 'ZIP 다운로드',
    batch_clear: '큐 비우기',
    batch_status_queued: '대기',
    batch_status_done: '서명됨',
    batch_status_error: '실패',
    batch_processing: '처리 중 {i}/{n}: {name}…',
    batch_done: 'PDF {n}개에 서명했습니다 — ZIP을 내려받으세요.',
    batch_zip_done: '{name} 다운로드 완료 · PDF {n}개 · {size}',
    batch_toast_added: '배치 큐에 PDF {n}개를 추가했습니다.',
    batch_toast_need: '먼저 서명을 선택하거나, 플래튼만 하려면 “서명 없음”을 선택하세요.',
    batch_need_files: '먼저 큐에 PDF를 하나 이상 추가하세요.',
    batch_toast_max: '한 배치에는 PDF를 최대 {n}개까지 담을 수 있습니다.',
    faq_cta: '자주 묻는 질문 보기',
    footer_tagline: '100% 브라우저 안에서. 업로드·계정 없음. 분석은 동의한 경우에만.',
    footer_faq: 'FAQ', footer_about: '소개', footer_privacy: '개인정보',
    error_not_pdf: 'PDF 파일이 아닙니다. PDF 문서를 선택해 주세요.',
    error_empty: '빈 파일입니다. 다른 PDF를 선택해 주세요.',
    error_too_big: '파일이 100MB를 넘습니다.',
    error_encrypted: '암호가 걸리거나 암호화된 PDF입니다. 먼저 잠금을 해제한 뒤 다시 시도해 주세요.',
    error_broken: 'PDF를 읽을 수 없습니다. 파일이 손상되었을 수 있습니다.',
    file_meta: '{pages}페이지 · 양식 필드 {fields}개 · {size}',
    tool_text: '텍스트', tool_check: '체크', tool_date: '날짜', tool_signature: '서명', tool_initials: '이니셜', tool_redact: '영구 삭제', tool_undo: '실행 취소',
    download: 'PDF 다운로드', download_busy: 'PDF 만드는 중…', close_file: '파일 닫기',
    ws_flatten: '양식 필드 플래튼', ws_dpi: '래스터', ws_flatten_forced: '영구 삭제를 적용하면 양식 필드는 항상 플래튼됩니다.',
    ws_export_title: '영구 삭제 및 내보내기', ws_export_note: '영구 삭제한 페이지는 내보낼 때 고해상도 이미지로 평탄화되어 원본 텍스트를 복사하거나 검색할 수 없습니다.',
    ws_dpi_note: '영구 삭제한 페이지를 래스터화하는 해상도입니다.',
    hint_text: '텍스트를 추가할 페이지 위치를 클릭하세요.',
    hint_check: '체크 표시를 놓을 페이지 위치를 클릭하세요.',
    hint_date: '오늘 날짜를 찍을 페이지 위치를 클릭하세요.',
    hint_signature: '서명을 배치할 페이지 위치를 클릭하세요.',
    hint_initials: '이니셜을 배치할 페이지 위치를 클릭하세요.',
    hint_redact: '영구 삭제할 민감한 영역 위로 드래그하세요.',
    hint_escape: 'Esc 키로 취소할 수 있습니다.', hint_cancel: '취소',
    panel_fields: '양식 필드', panel_annotations: '추가한 요소', panel_export: '영구 삭제 및 내보내기',
    fields_count: '필드 {n}개', fields_none: '이 PDF에서 입력 가능한 양식 필드를 찾지 못했습니다. 위 도구로 페이지 어디든 텍스트·체크·날짜·서명을 배치하세요.',
    fields_text: '텍스트', fields_checkbox: '체크박스', fields_radio: '라디오', fields_dropdown: '드롭다운', fields_signature: '서명 필드',
    fields_ph_text: '여기에 입력…', fields_ph_select: '선택…', fields_sign_here: '여기에 서명',
    ann_none: '아직 아무것도 추가하지 않았습니다. 위 도구를 고른 뒤 페이지를 클릭하세요.',
    ann_remove: '삭제', ann_page: '{n}페이지',
    ann_text_default: '텍스트',
    ann_type_text: '텍스트', ann_type_check: '체크', ann_type_date: '날짜', ann_type_signature: '서명', ann_type_initials: '이니셜', ann_type_redact: '영구 삭제 영역',
    ann_redact_tag: '영구 삭제',
    prop_selected: '선택한 요소', prop_delete: '삭제', prop_content: '내용', prop_size: '크기 (pt)', prop_width: '너비 (pt)', prop_color: '색상',
    color_black: '검정', color_blue: '파랑', color_red: '빨강',
    prop_redact_note: '내보낼 때 이 영역을 단단한 검은 박스로 덮고 페이지 전체를 이미지로 다시 만듭니다 — 아래의 원본 텍스트가 제거됩니다.',
    prop_text_note: '끌어서 옮기세요. 모서리 손잡이를 끌어 크기를 조절하세요.',
    prop_sign_note: '끌어서 옮기세요. 모서리 손잡이나 너비 슬라이더로 크기를 조절하세요.',
    sig_title_signature: '서명 만들기', sig_title_initials: '이니셜 만들기',
    sig_tab_draw: '그리기', sig_tab_type: '타이핑',
    sig_draw_hint: '마우스·손가락·펜으로 서명을 그리세요.',
    sig_draw_hint_initials: '마우스·손가락·펜으로 이니셜을 그리세요.',
    sig_clear: '지우기', sig_name_label: '이름', sig_name_ph: '홍길동',
    sig_initials_label: '이니셜', sig_initials_ph: '길동', sig_style_label: '글꼴',
    sig_style_cursive: '우아한 필기체', sig_style_pen: '손글씨 펜 (한글 가능)',
    sig_remember: '이 기기에 서명 저장하기', sig_saved: '이 기기에 저장됨',
    sig_cancel: '취소', sig_use_signature: '서명 사용', sig_use_initials: '이니셜 사용',
    sig_draw_error: '먼저 서명을 그린 뒤 사용 버튼을 누르세요.', sig_type_error: '먼저 이름을 입력하세요.',
    sig_close: '창 닫기',
    toast_loading: 'PDF 여는 중…', toast_loaded: '{name} 불러옴 — {pages}페이지, 양식 필드 {fields}개.',
    toast_undo_empty: '되돌릴 작업이 없습니다.', toast_deleted: '요소를 삭제했습니다.', toast_redact_added: '영구 삭제 영역으로 표시했습니다.',
    toast_sig_ready: '이제 페이지를 클릭해 {what}을(를) 배치하세요.',
    export_busy: 'PDF 만드는 중…', export_raster_busy: '{n}페이지를 {dpi} DPI로 래스터화하는 중…',
    export_done: '{name} 다운로드 완료 · {pages}페이지 · {size}',
    export_done_redact: '{name} 다운로드 완료 · {pages}페이지 · {redacted}페이지 영구 래스터화({dpi} DPI) · {size}',
    export_failed: '내보내기 실패: {msg}',
    // --- PDF power tools: merge / split / compress ---
    mode_sign: '작성·서명', mode_merge: 'PDF 병합', mode_split: '분할·추출', mode_compress: 'PDF 압축', mode_free: '무료 · 로컬',
    page_count: '{n}페이지', move_up: '위로 이동', move_down: '아래로 이동', remove_item: '삭제',
    merge_title: 'PDF 파일 병합',
    merge_lead: '여러 PDF를 하나의 문서로 합칩니다. 드래그하거나 화살표로 순서를 바꾼 뒤 병합된 PDF 하나로 내려받으세요. 100% 브라우저 안에서 처리됩니다.',
    merge_drop_t: '병합할 PDF를 여기에 놓으세요',
    merge_drop_s: '또는 기기에서 PDF 파일을 두 개 이상 선택하세요 — 아무것도 업로드되지 않습니다.',
    merge_choose: 'PDF 파일 선택', merge_add_more: 'PDF 더 추가', merge_list_title: '병합할 파일', merge_clear: '목록 비우기',
    merge_download: '병합해 PDF 다운로드', merge_busy: '병합 중…',
    merge_hint_min: '병합하려면 PDF를 2개 이상 추가하세요.',
    merge_max: '한 번에 PDF를 최대 {n}개까지 병합할 수 있습니다.',
    merge_ready: 'PDF {n}개 · 총 {pages}페이지 — 병합할 준비가 되었습니다.',
    merge_merging: 'PDF {n}개 병합 중…',
    merge_done: 'PDF {n}개를 {name}(으)로 병합 · {pages}페이지 · {size}',
    merge_skipped: '일부 파일을 건너뛰었습니다: {msg}',
    split_title: 'PDF 페이지 분할·추출',
    split_lead: '썸네일을 클릭하거나 1-3, 5처럼 범위를 입력해 페이지를 고르세요. 선택한 페이지를 하나의 새 PDF로 추출하거나, 각 페이지를 별도 PDF로 나눠 ZIP으로 내려받을 수 있습니다.',
    split_drop_t: '분할할 PDF를 여기에 놓으세요',
    split_drop_s: '또는 기기에서 PDF를 선택하세요 — 페이지는 브라우저 안에만 머뭅니다.',
    split_choose: 'PDF 선택', split_range_label: '추출할 페이지', split_range_ph: '예: 1-3, 5',
    split_range_invalid: '1-3, 5 형식으로 페이지 번호를 입력하세요(이 PDF는 {total}페이지).',
    split_select_all: '전체 선택', split_select_none: '선택 해제',
    split_tip: '페이지 썸네일을 클릭해 선택하세요. 범위 입력칸과 썸네일 선택이 서로 동기화됩니다.',
    split_extract: '선택 페이지를 PDF로 추출', split_each: '선택 페이지 각각 분할(ZIP)',
    split_selected: '{total}페이지 중 {n}페이지 선택됨', split_none: '페이지를 하나 이상 선택하세요.',
    split_each_need_two: '각각 분할하려면 페이지를 2개 이상 선택하세요.',
    split_extracting: '{n}페이지로 PDF 만드는 중…', split_done: '{name} 다운로드 완료 · {pages}페이지 · {size}',
    split_each_busy: '{n}페이지를 별도 PDF로 분할 중…', split_each_done: '{name} 다운로드 완료 · PDF {n}개 · {size}',
    split_file_meta: '{pages}페이지 · {size}',
    compress_title: 'PDF 압축·최적화',
    compress_lead: '브라우저에서 PDF 용량을 줄입니다. 원하는 DPI와 품질로 페이지를 JPEG 이미지로 리샘플링하거나 메타데이터만 제거하세요. 결과가 원본보다 커지면 더 큰 파일을 주는 대신 안내해 드립니다.',
    compress_drop_t: '압축할 PDF를 여기에 놓으세요', compress_drop_s: '또는 기기에서 PDF를 선택하세요 — 아무것도 업로드되지 않습니다.',
    compress_choose: 'PDF 선택', compress_file_meta: '{pages}페이지 · 원본 {size}',
    compress_mode_label: '방식', compress_mode_raster: '페이지를 JPEG로 리샘플링 + 메타데이터 제거', compress_mode_clean: '메타데이터만 제거(텍스트·벡터 유지)',
    compress_dpi_label: '이미지 DPI', compress_quality_label: 'JPEG 품질',
    compress_raster_note: '페이지가 이미지로 바뀌어 텍스트를 선택할 수 없게 됩니다. DPI와 품질이 낮을수록 파일이 작아집니다. 보내기 전에 결과를 확인하세요.',
    compress_clean_note: '텍스트·링크·벡터 그래픽은 그대로 유지합니다. 문서 메타데이터(제목·작성자·주제·키워드)만 제거하고 파일을 다시 저장합니다.',
    compress_run: '압축해 PDF 다운로드', compress_working: '{n}페이지 중 {i}페이지 압축 중…', compress_working_clean: '메타데이터를 정리하고 PDF를 다시 만드는 중…',
    compress_done: '압축 완료: {from} → {to} ({percent}% 감소) · {pages}페이지 · {name} 다운로드됨',
    compress_clean_done: '메타데이터 제거 완료: {from} → {to} ({percent}% 감소) · {pages}페이지 · {name} 다운로드됨',
    compress_not_smaller: '이 PDF는 이미 최적화되어 있어 결과가 더 커집니다({from} → {to}). DPI/JPEG 품질을 낮추거나 “메타데이터만 제거”를 선택하거나 원본을 그대로 쓰세요.',
    compress_anyway: '그대로 다운로드', compress_anyway_done: '더 큰 버전을 다운로드했습니다: {name} · {size}',
  },
  ja: {
    nav_how: '使い方', nav_why: 'SignLaneの理由', nav_pro: 'Pro', nav_faq: 'FAQ', nav_about: '概要', nav_privacy: 'プライバシー', nav_open: 'PDFを開く',
    lang_label: '言語',
    hero_eyebrow: '100% 端末内でPDF入力・署名 · 何もアップロードされません',
    hero_h1: 'PDFの<span class="grad">入力・署名・完全削除</span>をブラウザで',
    hero_lead: '入力可能なフォームを埋め、テキスト・チェック・日付・署名を追加し、機密情報は本当に消去。すべてブラウザのタブ内で処理されます。アップロードなし、登録なし、回数制限なし。',
    hero_cta_primary: 'PDFを開く — 無料', hero_cta_secondary: 'Pro を見る — $9 一回',
    hero_answer: '<strong>無料プラン：</strong>PDF の入力・署名・完全削除・結合・分割・圧縮 — 無制限、アカウント不要、透かしなし。<strong>Pro は $9 の一回払い</strong>（サブスクではありません）：最大 20 ファイルの一括署名 + ZIP 1 つ、300 DPI の削除、保存署名が無制限。100% 端末内で処理 — PDF はブラウザの外へ出ません。<a href="#pro">無料 vs Pro を比較 →</a>',
    chip_no_upload: 'アップロードなし', chip_on_device: '100% 端末内', chip_unlimited: '無料・無制限', chip_redaction: '本物の完全削除',
    drop_title: 'PDFをここにドロップ',
    drop_sub: 'または端末からファイルを選択 — ファイルはブラウザの外へ出ません。',
    drop_choose: 'PDFを選択', drop_sample: 'サンプルフォームを試す',
    drop_note: '100% 端末内で処理 · アップロードなし · アカウント不要',
    drop_limit: '最大100MB。暗号化されたPDFは先にロックを解除してください。',
    how_kicker: '使い方', how_title: '3ステップで完了',
    how_lead: 'アカウントもアップロードも透かしも不要。ファイルはこのブラウザタブ内だけで開き、編集し、保存されます。',
    how1_t: 'PDFを開く', how1_d: 'ドラッグ＆ドロップするか選択。サーバーに送らず、その場で解析します。',
    how2_t: '入力・署名', how2_d: '自動検出されたAcroFormフィールドに入力し、テキスト・チェック・日付を配置。描くか入力した署名・イニシャルを好きな場所に置きます。',
    how3_t: '完全削除してダウンロード', how3_d: '機密領域を指定すると、そのページは高解像度画像として再構築され、元のテキストはコピーも検索もできません。完成したPDFはすぐ保存できます。',
    why_kicker: 'SignLaneの理由', why_title: 'Adobe・Smallpdf・iLovePDFの面倒をなくす代替ツール',
    why_lead: 'ログインの壁も1日の上限もサーバー送信も、署名文書の5年間保存もありません。',
    why1_t: 'AcroFormを自動検出', why1_d: 'テキスト・チェックボックス・ラジオ・ドロップダウンを自動で見つけ、ページ上で直接入力。フラットなPDFにはテキスト・チェック・日付をどこにでも配置できます。',
    why2_t: '手書き・入力・イニシャル署名', why2_d: 'マウス・タッチ・ペンで署名を描くか、手書き風フォントで入力。イニシャルは自動生成し、サイズを合わせて配置できます。',
    why3_t: '黒い箱ではない、本物の完全削除', why3_d: '赤塗りページは高DPIでラスタライズし新しい文書を作成。元のテキストストリーム自体が消えるため、コピー・検索・抽出はできません。',
    why4_t: '100% ローカル・無制限・ベクター品質', why4_d: 'アップロード0件、登録なし、透かしなし、制限なし。赤塗りしていないページの入力・署名はベクター／テキスト品質のままです。',
    pro_kicker: 'Pro', pro_title: 'SignLane Pro', pro_badge: '$9 買い切り',
    pro_lead: '書類が多い方向けの$9買い切りライセンス。無料ツールは無料・無制限のままです。',
    pro_cmp_head: '内容', pro_cmp_free: '無料', pro_cmp_pro: 'Pro — $9 一回',
    pro_cmp_r1: 'PDF の入力・署名・削除・結合・分割・圧縮', pro_cmp_r1f: '無制限 · アカウント不要 · 透かしなし', pro_cmp_r1p: '同じ — 無料のまま',
    pro_cmp_r2: 'バッチキュー + ZIP ダウンロード', pro_cmp_r2f: '含まれない', pro_cmp_r2p: '1 回最大 20 ファイル、ZIP 1 つ',
    pro_cmp_r3: '削除（レダクション）解像度', pro_cmp_r3f: '150 / 200 DPI', pro_cmp_r3p: '印刷品質の 300 DPI',
    pro_cmp_r4: 'この端末に保存できる署名', pro_cmp_r4f: '1 つ', pro_cmp_r4p: '無制限',
    pro_cmp_r5: 'ライセンスキー', pro_cmp_r5f: '—', pro_cmp_r5p: '1 つのキーでお使いのすべてのブラウザ・端末で利用可能',
    pro_cmp_r6: '価格', pro_cmp_r6f: 'ずっと無料', pro_cmp_r6p: '$9 一回払い · サブスクなし',
    pro1: '複数PDFをキューに入れ、1つのZIPでまとめてダウンロード', pro2: '印刷品質の300 DPI赤塗り（無料：150 / 200 DPI）', pro3: 'この端末に署名を無制限に保存（無料：1件）', pro4: 'ライセンスキー1つで、使うすべてのブラウザと端末に対応',
    pro_note: '買い切り · サブスクなし · 無料ツールは無料・無制限のまま。',
    pro_get: 'SignLane Pro を購入 — $9',
    pro_activate_btn: '購入済み? ライセンスを有効化',
    pro_btn_manage: 'ライセンス管理',
    pro_state_free: 'このブラウザではまだProが有効になっていません。',
    pro_state_active: 'このブラウザでProが有効です · ライセンス {key}',
    pro_modal_title: 'SignLane Pro を解除 — $9 買い切り',
    pro_modal_lead: '$9 の一回払い（サブスクなし）。ライセンスキー 1 つで、お使いのすべてのブラウザ・端末で利用できます。',
    pro_close: 'ダイアログを閉じる',
    pro_modal_buy: 'Gumroadで購入 — $9',
    pro_modal_buy_note: '$9 の一回払い（サブスクなし）。新しいタブで Gumroad の決済が開き、キーは領収書とメールで届きます。PDF はブラウザの外へ出ません。',
    pro_modal_divider: '購入済み? ライセンスを有効化',
    pro_license_label: 'ライセンスキー',
    pro_license_ph: 'Gumroadのライセンスキーを貼り付け',
    pro_btn_activate: 'ライセンスを有効化',
    pro_btn_deactivate: 'このブラウザで無効化',
    pro_active_title: 'このブラウザでProが有効です。',
    pro_err_empty: 'まずGumroadのライセンスキーを貼り付けてください。',
    pro_err_short: 'Gumroadのライセンスキーの形式ではありません。領収書のキー全体を貼り付けてください。',
    pro_verifying: 'Gumroadでライセンスを確認中…',
    pro_err_invalid: 'SignLane Proのライセンスキーとして認識されませんでした。誤入力を確認し、Gumroadの領収書のキーを貼り付けてください。',
    pro_err_network: 'Gumroadに接続してキーを確認できませんでした。接続を確認して再試行してください。',
    pro_err_refunded: '返金済みのライセンスのため、現在有効ではありません。',
    pro_err_chargeback: 'チャージバック済みのライセンスのため、現在有効ではありません。',
    pro_err_disputed: '決済係争中のライセンスのため有効ではありません。',
    pro_err_other_product: '別の商品のキーです。',
    pro_ok_activated: 'このブラウザでProが有効になりました。バッチ署名、300 DPI赤塗り、署名の無制限保存が使えます。',
    pro_toast_activated: 'このブラウザでProを有効にしました。',
    pro_toast_deactivated: 'このブラウザでProを無効にしました。',
    pro_revalidate_invalid: 'このProライセンスは無効になりました。Gumroadの領収書をご確認ください。',
    pro_gate_dpi: '300 DPI赤塗りはPro機能です — 無料版は150 / 200 DPIでラスタライズします。',
    pro_gate_sig: '無料版はこの端末に署名を1件保存できます。Proでは無制限に保存できます。',
    sig_limit_free: '無料：この端末に署名1件 · Pro：無制限',
    sig_limit_pro: 'Pro：署名を無制限に保存',
    dpi_300_pro: '300 DPI（Pro）',
    batch_btn: 'バッチ',
    batch_title: 'PDFを一括署名',
    batch_badge: 'Pro',
    batch_lead: '複数のPDFをキューに入れ、同じ署名を1つずつ押して、1つのZIPでまとめてダウンロードします。処理はすべてブラウザ内で行われます。',
    batch_locked_t: 'バッチ署名はPro機能です',
    batch_locked_d: '複数のPDFを1つのキューに入れ、同じ署名を押して平坦化し、1つのZIPでダウンロードします。',
    batch_add: 'PDFを追加',
    batch_add_hint: 'PDFを1つ以上選んでください（最大20件）。何もアップロードされません。',
    batch_queue_title: 'キュー',
    batch_empty: 'キューにPDFがまだありません。',
    batch_remove: '削除',
    batch_signature: '署名',
    batch_sig_none: '署名なし（平坦化のみ）',
    batch_sig_new: '新しい署名…',
    batch_sig_no_saved: '保存された署名がまだありません — 「新しい署名…」で作成するか、署名ツールから端末に保存してください。',
    batch_sig_for_batch: 'キュー内のすべてのPDFに押す署名を選んでください。',
    batch_sig_selected: 'バッチで使う署名を選択しました。',
    batch_page: 'ページ',
    batch_page_last: '最終ページ',
    batch_page_first: '最初のページ',
    batch_pos: '位置',
    batch_pos_br: '右下',
    batch_pos_bc: '中央下',
    batch_pos_bl: '左下',
    batch_pos_tr: '右上',
    batch_width: '署名の幅',
    batch_date: '署名の下に今日の日付を入れる',
    batch_flatten: 'フォームフィールドを平坦化',
    batch_process: '署名してすべて処理',
    batch_zip: 'ZIPをダウンロード',
    batch_clear: 'キューを空にする',
    batch_status_queued: '待機',
    batch_status_done: '署名済み',
    batch_status_error: '失敗',
    batch_processing: '処理中 {i}/{n}: {name}…',
    batch_done: 'PDF {n}件に署名しました — ZIPをダウンロードしてください。',
    batch_zip_done: '{name} をダウンロードしました · PDF {n}件 · {size}',
    batch_toast_added: 'バッチキューにPDF {n}件を追加しました。',
    batch_toast_need: '先に署名を選ぶか、平坦化のみにする場合は「署名なし」を選んでください。',
    batch_need_files: '先にキューにPDFを1つ以上追加してください。',
    batch_toast_max: '1回のバッチに追加できるPDFは最大{n}件です。',
    faq_cta: 'FAQを読む',
    footer_tagline: '100% ブラウザ内。アップロード・アカウントなし。分析は同意した場合のみ。',
    footer_faq: 'FAQ', footer_about: '概要', footer_privacy: 'プライバシー',
    error_not_pdf: 'PDFファイルではありません。PDFを選択してください。',
    error_empty: '空のファイルです。別のPDFを選択してください。',
    error_too_big: 'ファイルが100MBを超えています。',
    error_encrypted: 'パスワード保護または暗号化されたPDFです。先にロックを解除してから再度お試しください。',
    error_broken: 'PDFを読み込めません。ファイルが破損している可能性があります。',
    file_meta: '{pages}ページ · フォーム項目{fields}個 · {size}',
    tool_text: 'テキスト', tool_check: 'チェック', tool_date: '日付', tool_signature: '署名', tool_initials: 'イニシャル', tool_redact: '完全削除', tool_undo: '元に戻す',
    download: 'PDFをダウンロード', download_busy: 'PDFを作成中…', close_file: 'ファイルを閉じる',
    ws_flatten: 'フォーム項目をフラット化', ws_dpi: 'ラスター', ws_flatten_forced: '完全削除を適用するとフォーム項目は常にフラット化されます。',
    ws_export_title: '完全削除と書き出し', ws_export_note: '完全削除したページは書き出し時に高解像度画像へ変換され、元のテキストはコピーも検索もできません。',
    ws_dpi_note: '完全削除ページをラスタライズする解像度です。',
    hint_text: 'テキストを追加するページ上の位置をクリックしてください。',
    hint_check: 'チェックを置くページ上の位置をクリックしてください。',
    hint_date: '今日の日付を押すページ上の位置をクリックしてください。',
    hint_signature: '署名を置くページ上の位置をクリックしてください。',
    hint_initials: 'イニシャルを置くページ上の位置をクリックしてください。',
    hint_redact: '完全削除する機密領域をドラッグで囲んでください。',
    hint_escape: 'Escキーでキャンセルできます。', hint_cancel: 'キャンセル',
    panel_fields: 'フォーム項目', panel_annotations: '追加した要素', panel_export: '完全削除と書き出し',
    fields_count: '{n}件', fields_none: '入力可能なフォーム項目は見つかりませんでした。上のツールでページ上にテキスト・チェック・日付・署名を配置してください。',
    fields_text: 'テキスト', fields_checkbox: 'チェックボックス', fields_radio: 'ラジオ', fields_dropdown: 'ドロップダウン', fields_signature: '署名欄',
    fields_ph_text: 'ここに入力…', fields_ph_select: '選択…', fields_sign_here: 'ここに署名',
    ann_none: 'まだ何も追加されていません。上のツールを選んでページをクリックしてください。',
    ann_remove: '削除', ann_page: '{n}ページ',
    ann_text_default: 'テキスト',
    ann_type_text: 'テキスト', ann_type_check: 'チェック', ann_type_date: '日付', ann_type_signature: '署名', ann_type_initials: 'イニシャル', ann_type_redact: '完全削除領域',
    ann_redact_tag: '削除済み',
    prop_selected: '選択中の要素', prop_delete: '削除', prop_content: '内容', prop_size: 'サイズ (pt)', prop_width: '幅 (pt)', prop_color: '色',
    color_black: '黒', color_blue: '青', color_red: '赤',
    prop_redact_note: '書き出し時にこの領域を黒く塗り、ページ全体を画像として再構築します — 下の元のテキストは削除されます。',
    prop_text_note: 'ドラッグで移動。角のハンドルでサイズ変更。',
    prop_sign_note: 'ドラッグで移動。角のハンドルか幅スライダーでサイズ変更。',
    sig_title_signature: '署名を作成', sig_title_initials: 'イニシャルを作成',
    sig_tab_draw: '描く', sig_tab_type: '入力',
    sig_draw_hint: 'マウス・指・スタイラスで署名を描いてください。',
    sig_draw_hint_initials: 'マウス・指・スタイラスでイニシャルを描いてください。',
    sig_clear: 'クリア', sig_name_label: '名前', sig_name_ph: '山田 太郎',
    sig_initials_label: 'イニシャル', sig_initials_ph: 'TY', sig_style_label: 'スタイル',
    sig_style_cursive: '優雅な筆記体', sig_style_pen: '手書きペン（韓国語対応）',
    sig_remember: 'この端末に署名を保存する', sig_saved: 'この端末に保存済み',
    sig_cancel: 'キャンセル', sig_use_signature: '署名を使う', sig_use_initials: 'イニシャルを使う',
    sig_draw_error: '先に署名を描いてから使用を押してください。', sig_type_error: '先に名前を入力してください。',
    sig_close: 'ダイアログを閉じる',
    toast_loading: 'PDFを開いています…', toast_loaded: '{name} を読み込み — {pages}ページ、フォーム項目{fields}件。',
    toast_undo_empty: '元に戻す操作がありません。', toast_deleted: '要素を削除しました。', toast_redact_added: '完全削除領域としてマークしました。',
    toast_sig_ready: 'ページをクリックして{what}を配置してください。',
    export_busy: 'PDFを作成中…', export_raster_busy: '{n}ページを{dpi} DPIでラスタライズ中…',
    export_done: '{name} をダウンロード · {pages}ページ · {size}',
    export_done_redact: '{name} をダウンロード · {pages}ページ · {redacted}ページを{dpi} DPIで完全ラスタライズ · {size}',
    export_failed: '書き出し失敗: {msg}',
    // --- PDF power tools: merge / split / compress ---
    mode_sign: '記入・署名', mode_merge: 'PDF結合', mode_split: '分割・抽出', mode_compress: 'PDF圧縮', mode_free: '無料・ローカル',
    page_count: '{n}ページ', move_up: '上へ移動', move_down: '下へ移動', remove_item: '削除',
    merge_title: 'PDFファイルを結合',
    merge_lead: '複数のPDFを1つの文書にまとめます。ドラッグまたは矢印で順番を並べ替えて、結合したPDFを1つダウンロード。すべてブラウザ内で処理されます。',
    merge_drop_t: '結合するPDFをここにドロップ',
    merge_drop_s: 'または端末からPDFファイルを2つ以上選択 — 何もアップロードされません。',
    merge_choose: 'PDFファイルを選択', merge_add_more: 'PDFを追加', merge_list_title: '結合するファイル', merge_clear: 'リストをクリア',
    merge_download: '結合してPDFをダウンロード', merge_busy: '結合中…',
    merge_hint_min: '結合するにはPDFを2つ以上追加してください。',
    merge_max: '一度に結合できるPDFは最大{n}件です。',
    merge_ready: 'PDF {n}件・合計{pages}ページ — 結合できます。',
    merge_merging: 'PDF {n}件を結合中…',
    merge_done: 'PDF {n}件を{name}に結合 · {pages}ページ · {size}',
    merge_skipped: '一部のファイルをスキップしました: {msg}',
    split_title: 'PDFのページを分割・抽出',
    split_lead: 'サムネイルをクリックするか「1-3, 5」のような範囲を入力してページを選びます。選んだページを1つの新しいPDFに抽出するか、ページごとのPDFに分割してZIPでダウンロードできます。',
    split_drop_t: '分割するPDFをここにドロップ',
    split_drop_s: 'または端末からPDFを選択 — ページはブラウザ内に残ります。',
    split_choose: 'PDFを選択', split_range_label: '抽出するページ', split_range_ph: '例: 1-3, 5',
    split_range_invalid: '「1-3, 5」のような形式でページ番号を入力してください(このPDFは{total}ページ)。',
    split_select_all: 'すべて選択', split_select_none: '選択を解除',
    split_tip: 'ページのサムネイルをクリックして選択できます。範囲入力とサムネイルは連動します。',
    split_extract: '選択ページをPDFとして抽出', split_each: '選択ページを個別に分割(ZIP)',
    split_selected: '{total}ページ中{n}ページ選択', split_none: 'ページを1つ以上選択してください。',
    split_each_need_two: '個別に分割するには2ページ以上選択してください。',
    split_extracting: '{n}ページからPDFを作成中…', split_done: '{name}をダウンロード · {pages}ページ · {size}',
    split_each_busy: '{n}ページを別々のPDFに分割中…', split_each_done: '{name}をダウンロード · PDF {n}件 · {size}',
    split_file_meta: '{pages}ページ · {size}',
    compress_title: 'PDFを圧縮・最適化',
    compress_lead: 'ブラウザ内でPDFの容量を減らします。選んだDPIと画質でページをJPEGとして再サンプリングするか、メタデータだけを削除します。結果が元より大きくなる場合は、大きいファイルを渡さずにお知らせします。',
    compress_drop_t: '圧縮するPDFをここにドロップ', compress_drop_s: 'または端末からPDFを選択 — 何もアップロードされません。',
    compress_choose: 'PDFを選択', compress_file_meta: '{pages}ページ · 元サイズ {size}',
    compress_mode_label: '方法', compress_mode_raster: 'ページをJPEGに再サンプリング + メタデータ削除', compress_mode_clean: 'メタデータのみ削除(テキスト・ベクター維持)',
    compress_dpi_label: '画像DPI', compress_quality_label: 'JPEG画質',
    compress_raster_note: 'ページは画像になるため、テキストは選択できなくなります。DPIと画質を下げるほど小さくなります。送信前に結果を確認してください。',
    compress_clean_note: 'テキスト・リンク・ベクターグラフィックはそのまま残します。文書メタデータ(タイトル・作成者・件名・キーワード)だけを削除して再保存します。',
    compress_run: '圧縮してPDFをダウンロード', compress_working: '{n}ページ中{i}ページを圧縮中…', compress_working_clean: 'メタデータを整理してPDFを再作成中…',
    compress_done: '圧縮完了: {from} → {to} ({percent}%削減) · {pages}ページ · {name}をダウンロード',
    compress_clean_done: 'メタデータ削除完了: {from} → {to} ({percent}%削減) · {pages}ページ · {name}をダウンロード',
    compress_not_smaller: 'このPDFはすでに最適化されています — 結果は元より大きくなります({from} → {to})。DPI/JPEG画質を下げるか、「メタデータのみ削除」を選ぶか、元のファイルをお使いください。',
    compress_anyway: 'そのままダウンロード', compress_anyway_done: '大きいバージョンをダウンロードしました: {name} · {size}',
  },
  es: {
    nav_how: 'Cómo funciona', nav_why: 'Por qué SignLane', nav_pro: 'Pro', nav_faq: 'FAQ', nav_about: 'Acerca de', nav_privacy: 'Privacidad', nav_open: 'Abrir un PDF',
    lang_label: 'Idioma',
    hero_eyebrow: 'Relleno y firma de PDF 100 % en tu dispositivo · Nada se sube',
    hero_h1: 'Rellena, firma y <span class="grad">redacta para siempre</span> tus PDF',
    hero_lead: 'Completa formularios, añade texto, marcas, fechas y firmas, y borra de verdad la información sensible: todo dentro de tu navegador. Sin subidas, sin registro y sin límite diario.',
    hero_cta_primary: 'Abrir un PDF — gratis', hero_cta_secondary: 'Ver Pro — $9 una vez',
    hero_answer: '<strong>Plan gratuito:</strong> rellena, firma, redacta de forma permanente, combina, divide y comprime PDF — ilimitado, sin cuenta, sin marca de agua. <strong>Pro cuesta $9 una vez</strong> (no es suscripción): firma por lotes de hasta 20 PDF + un ZIP, redacción a 300 DPI y firmas guardadas ilimitadas. 100 % en tu dispositivo — tus PDF nunca salen del navegador. <a href="#pro">Compara gratis vs Pro →</a>',
    chip_no_upload: 'Sin subidas', chip_on_device: '100 % en tu dispositivo', chip_unlimited: 'Gratis y sin límites', chip_redaction: 'Redacción real',
    drop_title: 'Suelta tu PDF aquí',
    drop_sub: 'o elige un archivo de tu dispositivo: nunca sale de tu navegador.',
    drop_choose: 'Elegir PDF', drop_sample: 'Probar un formulario de ejemplo',
    drop_note: '100 % procesado en tu dispositivo · Sin subidas · Sin cuenta',
    drop_limit: 'Hasta 100 MB. Los PDF cifrados deben desbloquearse primero.',
    how_kicker: 'Cómo funciona', how_title: 'Relleno, firma y redacción en tres pasos',
    how_lead: 'Sin cuenta, sin subidas y sin marcas de agua. Tu archivo se abre, edita y guarda dentro de esta pestaña.',
    how1_t: 'Abre tu PDF', how1_d: 'Arrastra un archivo o elígelo en tu dispositivo. Se analiza aquí mismo, nunca en un servidor.',
    how2_t: 'Rellena y firma', how2_d: 'Escribe en los campos AcroForm detectados, coloca texto, marcas y fechas, y dibuja o escribe una firma o iniciales donde quieras.',
    how3_t: 'Redacta y descarga', how3_d: 'Marca las zonas sensibles para redacción permanente. Esas páginas se reconstruyen como imágenes de alta resolución y el texto original no se puede copiar ni buscar. Descarga al instante.',
    why_kicker: 'Por qué SignLane', why_title: 'La alternativa privada a Adobe, Smallpdf e iLovePDF',
    why_lead: 'Sin muro de inicio de sesión, sin cuota diaria, sin subida a servidores y sin guardar tus documentos firmados durante 5 años.',
    why1_t: 'Detección automática de AcroForm', why1_d: 'Campos de texto, casillas, botones de opción y listas se detectan solos y se editan directamente en la página. En PDF planos puedes colocar texto, marcas y fechas donde quieras.',
    why2_t: 'Firma dibujada, escrita o iniciales', why2_d: 'Dibuja una firma con ratón, dedo o lápiz, o escríbela con estilo manuscrito. Genera iniciales automáticamente y ajusta su tamaño.',
    why3_t: 'Redacción permanente de verdad', why3_d: 'No es un recuadro negro encima. Las páginas redactadas se rasterizan a alta resolución en un documento nuevo: el texto original desaparece y no se puede copiar, buscar ni extraer.',
    why4_t: '100 % local y sin límites', why4_d: 'Cero subidas, sin registro, sin marca de agua y sin límites. Las páginas sin redacción conservan texto vectorial y nitidez, y aplanar el formulario es opcional.',
    pro_kicker: 'Pro', pro_title: 'SignLane Pro', pro_badge: '$9 pago único',
    pro_lead: 'Licencia vitalicia de pago único de $9 para mucho papeleo. La herramienta gratuita sigue siendo gratis y sin límites.',
    pro_cmp_head: 'Qué incluye', pro_cmp_free: 'Gratis', pro_cmp_pro: 'Pro — $9 una vez',
    pro_cmp_r1: 'Rellenar, firmar, redactar, combinar, dividir y comprimir PDF', pro_cmp_r1f: 'Ilimitado · sin cuenta · sin marca de agua', pro_cmp_r1p: 'Igual — sigue gratis',
    pro_cmp_r2: 'Cola por lotes + descarga ZIP', pro_cmp_r2f: 'No incluido', pro_cmp_r2p: 'Hasta 20 PDF por lote, un ZIP',
    pro_cmp_r3: 'Resolución de redacción', pro_cmp_r3f: '150 / 200 DPI', pro_cmp_r3p: '300 DPI para calidad de impresión',
    pro_cmp_r4: 'Firmas guardadas en este dispositivo', pro_cmp_r4f: '1', pro_cmp_r4p: 'Ilimitadas',
    pro_cmp_r5: 'Clave de licencia', pro_cmp_r5f: '—', pro_cmp_r5p: 'Una clave en todos tus navegadores y dispositivos',
    pro_cmp_r6: 'Precio', pro_cmp_r6f: 'Gratis para siempre', pro_cmp_r6p: '$9 una vez · sin suscripción',
    pro1: 'Cola por lotes de varios PDF con una sola descarga ZIP', pro2: 'Redacción a 300 DPI para calidad de impresión (gratis: 150 / 200 DPI)', pro3: 'Firmas guardadas ilimitadas en este dispositivo (gratis: 1)', pro4: 'Una clave de licencia funciona en todos los navegadores y dispositivos que uses',
    pro_note: 'Pago único · Sin suscripción · La herramienta gratuita sigue siendo gratis y sin límites.',
    pro_get: 'Comprar SignLane Pro — $9',
    pro_activate_btn: '¿Ya lo compraste? Activar licencia',
    pro_btn_manage: 'Gestionar licencia',
    pro_state_free: 'Pro aún no está activo en este navegador.',
    pro_state_active: 'Pro activo en este navegador · licencia {key}',
    pro_modal_title: 'Desbloquea SignLane Pro — $9 para siempre',
    pro_modal_lead: 'Pago único de $9, sin suscripción. Una clave de licencia funciona en todos los navegadores y dispositivos que uses.',
    pro_close: 'Cerrar diálogo',
    pro_modal_buy: 'Comprar en Gumroad — $9',
    pro_modal_buy_note: 'Pago único de $9, sin suscripción. Abre el pago de Gumroad en una pestaña nueva: tu clave aparece en el recibo y por correo; tus PDF nunca salen del navegador.',
    pro_modal_divider: '¿Ya lo compraste? Activa tu licencia',
    pro_license_label: 'Clave de licencia',
    pro_license_ph: 'Pega tu clave de licencia de Gumroad',
    pro_btn_activate: 'Activar licencia',
    pro_btn_deactivate: 'Desactivar este navegador',
    pro_active_title: 'Pro está activo en este navegador.',
    pro_err_empty: 'Primero pega tu clave de licencia de Gumroad.',
    pro_err_short: 'Eso no parece una clave de licencia de Gumroad. Pega la clave completa del recibo.',
    pro_verifying: 'Verificando tu licencia con Gumroad…',
    pro_err_invalid: 'Esa clave no se reconoció para SignLane Pro. Revisa los errores de escritura y pega la clave del recibo de Gumroad.',
    pro_err_network: 'No se pudo conectar con Gumroad para verificar la clave. Revisa tu conexión e inténtalo de nuevo.',
    pro_err_refunded: 'Esta licencia fue reembolsada y ya no está activa.',
    pro_err_chargeback: 'Esta licencia fue revertida (contracargo) y ya no está activa.',
    pro_err_disputed: 'Esta licencia está en disputa de pago y no está activa.',
    pro_err_other_product: 'Esta clave pertenece a otro producto.',
    pro_ok_activated: 'Pro desbloqueado en este navegador. Ya puedes usar firma por lotes, redacción a 300 DPI y firmas guardadas ilimitadas.',
    pro_toast_activated: 'Pro desbloqueado en este navegador.',
    pro_toast_deactivated: 'Pro desactivado en este navegador.',
    pro_revalidate_invalid: 'Esta licencia Pro ya no es válida. Revisa tu recibo de Gumroad.',
    pro_gate_dpi: 'La redacción a 300 DPI es una función Pro: la herramienta gratuita convierte a 150 o 200 DPI.',
    pro_gate_sig: 'La herramienta gratuita guarda 1 firma en este dispositivo. Pro desbloquea firmas guardadas ilimitadas.',
    sig_limit_free: 'Gratis: 1 firma guardada en este dispositivo · Pro: ilimitadas',
    sig_limit_pro: 'Pro: firmas guardadas ilimitadas',
    dpi_300_pro: '300 DPI (Pro)',
    batch_btn: 'Lote',
    batch_title: 'Firmar PDF por lotes',
    batch_badge: 'Pro',
    batch_lead: 'Pon varios PDF en una cola, estampa la misma firma en cada uno y descárgalos juntos en un solo ZIP. Todo ocurre en tu navegador.',
    batch_locked_t: 'La firma por lotes es una función Pro',
    batch_locked_d: 'Añade muchos PDF a una cola, coloca la misma firma en cada uno, aplánalos y descárgalo todo en un solo ZIP.',
    batch_add: 'Añadir PDF',
    batch_add_hint: 'Elige uno o más PDF (hasta 20). No se sube nada.',
    batch_queue_title: 'Cola',
    batch_empty: 'Todavía no hay PDF en la cola.',
    batch_remove: 'Quitar',
    batch_signature: 'Firma',
    batch_sig_none: 'Sin firma (solo aplanar)',
    batch_sig_new: 'Nueva firma…',
    batch_sig_no_saved: 'Aún no hay firmas guardadas: crea una con «Nueva firma…» o guarda una desde la herramienta de firma.',
    batch_sig_for_batch: 'Elige la firma que se estampará en cada PDF de la cola.',
    batch_sig_selected: 'Firma seleccionada para el lote.',
    batch_page: 'Página',
    batch_page_last: 'Última página',
    batch_page_first: 'Primera página',
    batch_pos: 'Posición',
    batch_pos_br: 'Abajo a la derecha',
    batch_pos_bc: 'Abajo al centro',
    batch_pos_bl: 'Abajo a la izquierda',
    batch_pos_tr: 'Arriba a la derecha',
    batch_width: 'Ancho de la firma',
    batch_date: 'Añadir la fecha de hoy bajo la firma',
    batch_flatten: 'Aplanar campos del formulario',
    batch_process: 'Firmar y procesar todos',
    batch_zip: 'Descargar ZIP',
    batch_clear: 'Vaciar cola',
    batch_status_queued: 'En cola',
    batch_status_done: 'Firmado',
    batch_status_error: 'Error',
    batch_processing: 'Procesando {i}/{n}: {name}…',
    batch_done: '{n} PDF firmados: descarga el ZIP.',
    batch_zip_done: 'Descargado {name} · {n} PDF · {size}',
    batch_toast_added: '{n} PDF añadidos a la cola por lotes.',
    batch_toast_need: 'Selecciona una firma primero, o elige «Sin firma» para solo aplanar.',
    batch_need_files: 'Añade primero al menos un PDF a la cola.',
    batch_toast_max: 'Caben hasta {n} PDF en un lote.',
    faq_cta: 'Leer las preguntas frecuentes',
    footer_tagline: '100 % en tu navegador. Sin subidas ni cuentas. Analítica solo con tu consentimiento.',
    footer_faq: 'FAQ', footer_about: 'Acerca de', footer_privacy: 'Privacidad',
    error_not_pdf: 'Ese archivo no es un PDF. Elige un documento PDF.',
    error_empty: 'El archivo está vacío. Elige otro PDF.',
    error_too_big: 'Este archivo supera los 100 MB.',
    error_encrypted: 'Este PDF está protegido con contraseña o cifrado. Desbloquéalo primero e inténtalo de nuevo.',
    error_broken: 'No se pudo leer este PDF. Puede estar dañado.',
    file_meta: '{pages} páginas · {fields} campos · {size}',
    tool_text: 'Texto', tool_check: 'Marca', tool_date: 'Fecha', tool_signature: 'Firma', tool_initials: 'Iniciales', tool_redact: 'Redactar', tool_undo: 'Deshacer',
    download: 'Descargar PDF', download_busy: 'Preparando PDF…', close_file: 'Cerrar archivo',
    ws_flatten: 'Aplanar campos del formulario', ws_dpi: 'Ráster', ws_flatten_forced: 'Los campos siempre se aplanan cuando se aplica una redacción.',
    ws_export_title: 'Redacción y exportación', ws_export_note: 'Las páginas redactadas se convierten en una imagen de alta resolución al exportar, así el texto original no se puede copiar ni buscar.',
    ws_dpi_note: 'DPI usados para rasterizar las páginas redactadas.',
    hint_text: 'Haz clic en la página donde quieras añadir texto.',
    hint_check: 'Haz clic en la página donde quieras colocar una marca.',
    hint_date: 'Haz clic en la página donde quieras estampar la fecha de hoy.',
    hint_signature: 'Haz clic en la página para colocar tu firma.',
    hint_initials: 'Haz clic en la página para colocar tus iniciales.',
    hint_redact: 'Arrastra sobre la zona sensible para marcarla para redacción permanente.',
    hint_escape: 'Pulsa Esc para cancelar.', hint_cancel: 'Cancelar',
    panel_fields: 'Campos del formulario', panel_annotations: 'Anotaciones', panel_export: 'Redacción y exportación',
    fields_count: '{n} campos', fields_none: 'No se detectaron campos rellenables en este PDF. Usa las herramientas de arriba para colocar texto, marcas, fechas y firmas en cualquier página.',
    fields_text: 'Texto', fields_checkbox: 'Casilla', fields_radio: 'Opción', fields_dropdown: 'Lista', fields_signature: 'Campo de firma',
    fields_ph_text: 'Escribe aquí…', fields_ph_select: 'Selecciona…', fields_sign_here: 'Firmar aquí',
    ann_none: 'Aún no has añadido nada. Elige una herramienta arriba y haz clic en una página.',
    ann_remove: 'Quitar', ann_page: 'Página {n}',
    ann_text_default: 'Texto',
    ann_type_text: 'Texto', ann_type_check: 'Marca', ann_type_date: 'Fecha', ann_type_signature: 'Firma', ann_type_initials: 'Iniciales', ann_type_redact: 'Zona redactada',
    ann_redact_tag: 'REDACTADO',
    prop_selected: 'Seleccionado', prop_delete: 'Eliminar', prop_content: 'Contenido', prop_size: 'Tamaño (pt)', prop_width: 'Ancho (pt)', prop_color: 'Color',
    color_black: 'Negro', color_blue: 'Azul', color_red: 'Rojo',
    prop_redact_note: 'Al exportar, esta zona se cubre con un recuadro negro y toda la página se reconstruye como imagen: el texto original de debajo se elimina.',
    prop_text_note: 'Arrastra para mover. Arrastra el tirador de la esquina para cambiar el tamaño.',
    prop_sign_note: 'Arrastra para mover. Usa el tirador de la esquina o el deslizador de ancho para cambiar el tamaño.',
    sig_title_signature: 'Crear firma', sig_title_initials: 'Crear iniciales',
    sig_tab_draw: 'Dibujar', sig_tab_type: 'Escribir',
    sig_draw_hint: 'Dibuja tu firma con ratón, dedo o lápiz.',
    sig_draw_hint_initials: 'Dibuja tus iniciales con ratón, dedo o lápiz.',
    sig_clear: 'Borrar', sig_name_label: 'Tu nombre', sig_name_ph: 'Ana García',
    sig_initials_label: 'Iniciales', sig_initials_ph: 'AG', sig_style_label: 'Estilo',
    sig_style_cursive: 'Cursiva elegante', sig_style_pen: 'Pluma manuscrita (coreano OK)',
    sig_remember: 'Recordar esta firma en este dispositivo', sig_saved: 'Guardadas en este dispositivo',
    sig_cancel: 'Cancelar', sig_use_signature: 'Usar firma', sig_use_initials: 'Usar iniciales',
    sig_draw_error: 'Dibuja algo primero y pulsa Usar.', sig_type_error: 'Escribe un nombre primero.',
    sig_close: 'Cerrar diálogo',
    toast_loading: 'Abriendo PDF…', toast_loaded: 'Cargado {name} — {pages} páginas, {fields} campos.',
    toast_undo_empty: 'Nada que deshacer.', toast_deleted: 'Elemento eliminado.', toast_redact_added: 'Zona marcada para redacción permanente.',
    toast_sig_ready: 'Ahora haz clic en la página para colocar tu {what}.',
    export_busy: 'Creando tu PDF…', export_raster_busy: 'Rasterizando la página {n} a {dpi} DPI…',
    export_done: 'Descargado {name} · {pages} páginas · {size}',
    export_done_redact: 'Descargado {name} · {pages} páginas · {redacted} página(s) rasterizada(s) permanentemente a {dpi} DPI · {size}',
    export_failed: 'Error al exportar: {msg}',
    // --- PDF power tools: merge / split / compress ---
    mode_sign: 'Rellenar y firmar', mode_merge: 'Unir PDF', mode_split: 'Dividir / Extraer', mode_compress: 'Comprimir PDF', mode_free: 'Gratis · Local',
    page_count: '{n} páginas', move_up: 'Subir', move_down: 'Bajar', remove_item: 'Quitar',
    merge_title: 'Unir archivos PDF',
    merge_lead: 'Combina varios PDF en un solo documento. Arrastra o usa las flechas para reordenar y descarga un único PDF unido: 100 % en tu navegador.',
    merge_drop_t: 'Suelta PDF aquí para unirlos',
    merge_drop_s: 'o elige dos o más archivos PDF de tu dispositivo; nada se sube a un servidor.',
    merge_choose: 'Elegir archivos PDF', merge_add_more: 'Añadir más PDF', merge_list_title: 'Archivos para unir', merge_clear: 'Vaciar lista',
    merge_download: 'Unir y descargar PDF', merge_busy: 'Uniendo…',
    merge_hint_min: 'Añade al menos 2 PDF para unir.',
    merge_max: 'Se pueden unir hasta {n} PDF a la vez.',
    merge_ready: '{n} PDF · {pages} páginas en total — listo para unir.',
    merge_merging: 'Uniendo {n} PDF…',
    merge_done: 'Unidos {n} PDF en {name} · {pages} páginas · {size}',
    merge_skipped: 'Se omitieron algunos archivos: {msg}',
    split_title: 'Dividir o extraer páginas de PDF',
    split_lead: 'Elige páginas haciendo clic en las miniaturas o escribiendo un rango como 1-3, 5. Extráelas a un nuevo PDF o divide cada página seleccionada en su propio archivo (ZIP).',
    split_drop_t: 'Suelta un PDF aquí para dividirlo',
    split_drop_s: 'o elige un PDF de tu dispositivo; las páginas se quedan en tu navegador.',
    split_choose: 'Elegir PDF', split_range_label: 'Páginas a extraer', split_range_ph: 'p. ej. 1-3, 5',
    split_range_invalid: 'Introduce números de página como 1-3, 5 (este PDF tiene {total} páginas).',
    split_select_all: 'Seleccionar todo', split_select_none: 'Quitar selección',
    split_tip: 'Haz clic en las miniaturas para activar o desactivar páginas. El cuadro de rango y las miniaturas se mantienen sincronizados.',
    split_extract: 'Extraer páginas seleccionadas a PDF', split_each: 'Dividir cada página seleccionada (ZIP)',
    split_selected: '{n} de {total} páginas seleccionadas', split_none: 'Selecciona al menos una página.',
    split_each_need_two: 'Selecciona al menos 2 páginas para dividirlas en PDF separados.',
    split_extracting: 'Creando PDF con {n} página(s)…', split_done: 'Descargado {name} · {pages} página(s) · {size}',
    split_each_busy: 'Dividiendo {n} páginas en PDF separados…', split_each_done: 'Descargado {name} · {n} PDF separados · {size}',
    split_file_meta: '{pages} páginas · {size}',
    compress_title: 'Comprimir y optimizar PDF',
    compress_lead: 'Reduce el tamaño del PDF en tu navegador. Vuelve a muestrear páginas como JPEG con la resolución y calidad que elijas, o elimina solo los metadatos. Si el resultado no es más pequeño, SignLane te lo indica en lugar de darte un archivo más grande.',
    compress_drop_t: 'Suelta un PDF aquí para comprimirlo', compress_drop_s: 'o elige un PDF de tu dispositivo; nada se sube a un servidor.',
    compress_choose: 'Elegir PDF', compress_file_meta: '{pages} páginas · {size} original',
    compress_mode_label: 'Método', compress_mode_raster: 'Volver a muestrear páginas como JPEG + quitar metadatos', compress_mode_clean: 'Quitar solo metadatos (conservar texto y vectores)',
    compress_dpi_label: 'DPI de imagen', compress_quality_label: 'Calidad JPEG',
    compress_raster_note: 'Las páginas se convierten en imágenes, así que el texto ya no se podrá seleccionar. Menos DPI y calidad reducen más el tamaño; revisa el resultado antes de enviarlo.',
    compress_clean_note: 'Conserva texto, enlaces y gráficos vectoriales. Solo se eliminan los metadatos del documento (título, autor, asunto, palabras clave) y se reconstruye el archivo.',
    compress_run: 'Comprimir y descargar PDF', compress_working: 'Comprimiendo página {i}/{n}…', compress_working_clean: 'Limpiando metadatos y reconstruyendo el PDF…',
    compress_done: 'Comprimido: {from} → {to} ({percent}% menos) · {pages} páginas · descargado {name}',
    compress_clean_done: 'Metadatos eliminados: {from} → {to} ({percent}% menos) · {pages} páginas · descargado {name}',
    compress_not_smaller: 'Este PDF ya está bien optimizado: el resultado sería más grande ({from} → {to}). Prueba una DPI/calidad JPEG más baja, elige «Quitar solo metadatos» o conserva tu original.',
    compress_anyway: 'Descargar de todos modos', compress_anyway_done: 'Descargada la versión más grande: {name} · {size}',
  },
  de: {
    nav_how: 'Funktionsweise', nav_why: 'Warum SignLane', nav_pro: 'Pro', nav_faq: 'FAQ', nav_about: 'Über uns', nav_privacy: 'Datenschutz', nav_open: 'PDF öffnen',
    lang_label: 'Sprache',
    hero_eyebrow: '100 % PDF-Ausfüllen & Signieren auf dem Gerät · Nichts wird hochgeladen',
    hero_h1: 'PDFs ausfüllen, signieren & <span class="grad">dauerhaft schwärzen</span>',
    hero_lead: 'Ausfüllbare Formulare ausfüllen, Text, Häkchen, Datum und Unterschriften hinzufügen und sensible Angaben wirklich löschen – alles im Browser-Tab. Kein Upload, keine Anmeldung, kein Tageslimit.',
    hero_cta_primary: 'PDF öffnen — kostenlos', hero_cta_secondary: 'Pro ansehen — $9 einmalig',
    hero_answer: '<strong>Kostenloser Plan:</strong> PDFs ausfüllen, signieren, dauerhaft schwärzen, zusammenführen, teilen und komprimieren — unbegrenzt, kein Konto, kein Wasserzeichen. <strong>Pro kostet einmalig $9</strong> (kein Abo): Stapel-Signatur für bis zu 20 PDFs + ein ZIP, 300-DPI-Schwärzung und unbegrenzt gespeicherte Unterschriften. 100 % auf deinem Gerät — deine PDFs verlassen den Browser nie. <a href="#pro">Gratis vs. Pro vergleichen →</a>',
    chip_no_upload: 'Kein Upload', chip_on_device: '100 % auf dem Gerät', chip_unlimited: 'Kostenlos & unbegrenzt', chip_redaction: 'Echte Schwärzung',
    drop_title: 'PDF hier ablegen',
    drop_sub: 'oder eine Datei vom Gerät wählen – sie verlässt den Browser nie.',
    drop_choose: 'PDF wählen', drop_sample: 'Beispielformular testen',
    drop_note: '100 % auf dem Gerät verarbeitet · Kein Upload · Kein Konto',
    drop_limit: 'Bis 100 MB. Verschlüsselte PDFs müssen zuerst entsperrt werden.',
    how_kicker: 'Funktionsweise', how_title: 'Ausfüllen, signieren und schwärzen in drei Schritten',
    how_lead: 'Kein Konto, kein Upload, kein Wasserzeichen. Die Datei wird ausschließlich in diesem Browser-Tab geöffnet, bearbeitet und gespeichert.',
    how1_t: 'PDF öffnen', how1_d: 'Datei ablegen oder auswählen. Sie wird hier verarbeitet – nie an einen Server gesendet.',
    how2_t: 'Ausfüllen & signieren', how2_d: 'In automatisch erkannte AcroForm-Felder tippen, Text, Häkchen und Datum setzen und eine gezeichnete oder getippte Unterschrift bzw. Initialen beliebig platzieren.',
    how3_t: 'Schwärzen & herunterladen', how3_d: 'Sensible Bereiche zur dauerhaften Schwärzung markieren. Diese Seiten werden als hochauflösende Bilder neu aufgebaut, sodass der Originaltext weder kopiert noch gesucht werden kann. Sofort herunterladen.',
    why_kicker: 'Warum SignLane', why_title: 'Die private Alternative zu Adobe, Smallpdf & iLovePDF',
    why_lead: 'Keine Anmeldeschranke, kein Tageslimit, kein Server-Upload und keine 5 Jahre Speicherung unterschriebener Dokumente.',
    why1_t: 'AcroForm-Erkennung', why1_d: 'Textfelder, Checkboxen, Optionsfelder und Dropdowns werden automatisch erkannt und direkt auf der Seite bearbeitbar. In flachen PDFs lassen sich Text, Häkchen und Datum überall setzen.',
    why2_t: 'Zeichnen, tippen oder Initialen', why2_d: 'Unterschrift mit Maus, Finger oder Stift zeichnen oder in Handschrift-Art tippen. Initialen automatisch erzeugen und in der Größe anpassen.',
    why3_t: 'Echte dauerhafte Schwärzung', why3_d: 'Kein schwarzer Kasten darüber. Geschwärzte Seiten werden hochauflösend in ein neues Dokument gerastert – der Originaltext verschwindet und kann nicht kopiert, gesucht oder extrahiert werden.',
    why4_t: '100 % lokal & unbegrenzt', why4_d: 'Null Uploads, keine Anmeldung, kein Wasserzeichen, keine Limits. Nicht geschwärzte Seiten behalten Vektor-Text und Schärfe; das Flatten des Formulars ist optional.',
    pro_kicker: 'Pro', pro_title: 'SignLane Pro', pro_badge: '$9 Einmalzahlung',
    pro_lead: 'Einmalige $9-Lifetime-Lizenz für viel Papierkram. Das kostenlose Tool bleibt kostenlos und unbegrenzt.',
    pro_cmp_head: 'Was du bekommst', pro_cmp_free: 'Kostenlos', pro_cmp_pro: 'Pro — einmalig $9',
    pro_cmp_r1: 'PDF ausfüllen, signieren, schwärzen, zusammenführen, teilen & komprimieren', pro_cmp_r1f: 'Unbegrenzt · kein Konto · kein Wasserzeichen', pro_cmp_r1p: 'Gleich — bleibt kostenlos',
    pro_cmp_r2: 'Stapel-Warteschlange + ein ZIP-Download', pro_cmp_r2f: 'Nicht enthalten', pro_cmp_r2p: 'Bis zu 20 PDFs pro Stapel, ein ZIP',
    pro_cmp_r3: 'Auflösung der Schwärzung', pro_cmp_r3f: '150 / 200 DPI', pro_cmp_r3p: '300 DPI für Druckqualität',
    pro_cmp_r4: 'Gespeicherte Unterschriften auf diesem Gerät', pro_cmp_r4f: '1', pro_cmp_r4p: 'Unbegrenzt',
    pro_cmp_r5: 'Lizenzschlüssel', pro_cmp_r5f: '—', pro_cmp_r5p: 'Ein Schlüssel für alle Browser und Geräte',
    pro_cmp_r6: 'Preis', pro_cmp_r6f: 'Für immer kostenlos', pro_cmp_r6p: '$9 einmalig · kein Abo',
    pro1: 'Stapel-Warteschlange für mehrere PDFs mit einem ZIP-Download', pro2: '300-DPI-Schwärzung in Druckqualität (kostenlos: 150 / 200 DPI)', pro3: 'Unbegrenzt gespeicherte Signaturen auf diesem Gerät (kostenlos: 1)', pro4: 'Ein Lizenzschlüssel gilt für alle Browser und Geräte, die du nutzt',
    pro_note: 'Einmalzahlung · Kein Abo · Das kostenlose Tool bleibt kostenlos und unbegrenzt.',
    pro_get: 'SignLane Pro holen — $9',
    pro_activate_btn: 'Schon gekauft? Lizenz aktivieren',
    pro_btn_manage: 'Lizenz verwalten',
    pro_state_free: 'Pro ist in diesem Browser noch nicht aktiv.',
    pro_state_active: 'Pro ist in diesem Browser aktiv · Lizenz {key}',
    pro_modal_title: 'SignLane Pro freischalten — $9 für immer',
    pro_modal_lead: 'Einmalig $9, kein Abo. Ein Lizenzschlüssel gilt für alle Browser und Geräte, die du nutzt.',
    pro_close: 'Dialog schließen',
    pro_modal_buy: 'Auf Gumroad kaufen — $9',
    pro_modal_buy_note: 'Einmalig $9, kein Abo. Öffnet die Gumroad-Kasse in einem neuen Tab — dein Schlüssel steht auf der Rechnung und kommt per E-Mail; deine PDFs verlassen den Browser nie.',
    pro_modal_divider: 'Schon gekauft? Lizenz aktivieren',
    pro_license_label: 'Lizenzschlüssel',
    pro_license_ph: 'Gumroad-Lizenzschlüssel einfügen',
    pro_btn_activate: 'Lizenz aktivieren',
    pro_btn_deactivate: 'Diesen Browser deaktivieren',
    pro_active_title: 'Pro ist in diesem Browser aktiv.',
    pro_err_empty: 'Füge zuerst deinen Gumroad-Lizenzschlüssel ein.',
    pro_err_short: 'Das sieht nicht nach einem Gumroad-Lizenzschlüssel aus. Füge den vollständigen Schlüssel aus der Rechnung ein.',
    pro_verifying: 'Lizenz wird bei Gumroad geprüft…',
    pro_err_invalid: 'Dieser Schlüssel wurde für SignLane Pro nicht erkannt. Prüfe auf Tippfehler und füge den Schlüssel aus deiner Gumroad-Rechnung ein.',
    pro_err_network: 'Gumroad konnte zur Prüfung nicht erreicht werden. Prüfe deine Verbindung und versuche es erneut.',
    pro_err_refunded: 'Diese Lizenz wurde erstattet und ist nicht mehr aktiv.',
    pro_err_chargeback: 'Diese Lizenz wurde zurückgebucht (Chargeback) und ist nicht mehr aktiv.',
    pro_err_disputed: 'Diese Lizenz ist in einem Zahlungsstreit und nicht aktiv.',
    pro_err_other_product: 'Dieser Schlüssel gehört zu einem anderen Produkt.',
    pro_ok_activated: 'Pro in diesem Browser freigeschaltet. Stapel-Signieren, 300-DPI-Schwärzung und unbegrenzte Signaturen sind bereit.',
    pro_toast_activated: 'Pro in diesem Browser freigeschaltet.',
    pro_toast_deactivated: 'Pro in diesem Browser deaktiviert.',
    pro_revalidate_invalid: 'Diese Pro-Lizenz ist nicht mehr gültig. Bitte prüfe deine Gumroad-Rechnung.',
    pro_gate_dpi: '300-DPI-Schwärzung ist eine Pro-Funktion — das kostenlose Tool rastert mit 150 oder 200 DPI.',
    pro_gate_sig: 'Das kostenlose Tool speichert 1 Signatur auf diesem Gerät. Pro schaltet unbegrenzte gespeicherte Signaturen frei.',
    sig_limit_free: 'Kostenlos: 1 gespeicherte Signatur auf diesem Gerät · Pro: unbegrenzt',
    sig_limit_pro: 'Pro: unbegrenzt gespeicherte Signaturen',
    dpi_300_pro: '300 DPI (Pro)',
    batch_btn: 'Stapel',
    batch_title: 'PDFs im Stapel signieren',
    batch_badge: 'Pro',
    batch_lead: 'Mehrere PDFs in eine Warteschlange legen, dieselbe Signatur auf jedes stempeln und alle als ein ZIP herunterladen. Alles passiert in deinem Browser.',
    batch_locked_t: 'Stapel-Signieren ist eine Pro-Funktion',
    batch_locked_d: 'Viele PDFs in eine Warteschlange legen, dieselbe Signatur auf jedes setzen, reduzieren und alles als ein ZIP herunterladen.',
    batch_add: 'PDFs hinzufügen',
    batch_add_hint: 'Wähle eine oder mehrere PDFs (bis 20). Nichts wird hochgeladen.',
    batch_queue_title: 'Warteschlange',
    batch_empty: 'Noch keine PDFs in der Warteschlange.',
    batch_remove: 'Entfernen',
    batch_signature: 'Signatur',
    batch_sig_none: 'Keine Signatur (nur reduzieren)',
    batch_sig_new: 'Neue Signatur…',
    batch_sig_no_saved: 'Noch keine gespeicherte Signatur — erstelle eine über „Neue Signatur…“ oder speichere eine im Signatur-Tool.',
    batch_sig_for_batch: 'Wähle die Signatur, die auf jedes PDF in der Warteschlange gestempelt wird.',
    batch_sig_selected: 'Signatur für den Stapel ausgewählt.',
    batch_page: 'Seite',
    batch_page_last: 'Letzte Seite',
    batch_page_first: 'Erste Seite',
    batch_pos: 'Position',
    batch_pos_br: 'Unten rechts',
    batch_pos_bc: 'Unten mittig',
    batch_pos_bl: 'Unten links',
    batch_pos_tr: 'Oben rechts',
    batch_width: 'Signaturbreite',
    batch_date: 'Heutiges Datum unter die Signatur setzen',
    batch_flatten: 'Formularfelder reduzieren',
    batch_process: 'Alle signieren und verarbeiten',
    batch_zip: 'ZIP herunterladen',
    batch_clear: 'Warteschlange leeren',
    batch_status_queued: 'Wartet',
    batch_status_done: 'Signiert',
    batch_status_error: 'Fehlgeschlagen',
    batch_processing: 'Verarbeite {i}/{n}: {name}…',
    batch_done: '{n} PDF(s) signiert — lade das ZIP herunter.',
    batch_zip_done: '{name} heruntergeladen · {n} PDFs · {size}',
    batch_toast_added: '{n} PDF(s) zur Stapel-Warteschlange hinzugefügt.',
    batch_toast_need: 'Wähle zuerst eine Signatur oder „Keine Signatur“, um nur zu reduzieren.',
    batch_need_files: 'Füge zuerst mindestens ein PDF zur Warteschlange hinzu.',
    batch_toast_max: 'In einen Stapel passen bis zu {n} PDFs.',
    faq_cta: 'FAQ lesen',
    footer_tagline: '100 % im Browser. Keine Uploads, kein Konto. Analyse nur mit deiner Zustimmung.',
    footer_faq: 'FAQ', footer_about: 'Über uns', footer_privacy: 'Datenschutz',
    error_not_pdf: 'Diese Datei ist kein PDF. Bitte ein PDF-Dokument wählen.',
    error_empty: 'Die Datei ist leer. Bitte ein anderes PDF wählen.',
    error_too_big: 'Diese Datei ist größer als 100 MB.',
    error_encrypted: 'Dieses PDF ist passwortgeschützt oder verschlüsselt. Bitte zuerst entsperren und erneut versuchen.',
    error_broken: 'Dieses PDF konnte nicht gelesen werden. Es ist möglicherweise beschädigt.',
    file_meta: '{pages} Seiten · {fields} Formularfelder · {size}',
    tool_text: 'Text', tool_check: 'Häkchen', tool_date: 'Datum', tool_signature: 'Unterschrift', tool_initials: 'Initialen', tool_redact: 'Schwärzen', tool_undo: 'Rückgängig',
    download: 'PDF herunterladen', download_busy: 'PDF wird erstellt…', close_file: 'Datei schließen',
    ws_flatten: 'Formularfelder flatten', ws_dpi: 'Raster', ws_flatten_forced: 'Formularfelder werden bei einer Schwärzung immer geflattet.',
    ws_export_title: 'Schwärzung & Export', ws_export_note: 'Geschwärzte Seiten werden beim Export zu einem hochauflösenden Bild umgewandelt, sodass der Originaltext weder kopiert noch gesucht werden kann.',
    ws_dpi_note: 'DPI zum Rastern geschwärzter Seiten.',
    hint_text: 'Auf die Seite klicken, wo Text hinzugefügt werden soll.',
    hint_check: 'Auf die Seite klicken, wo ein Häkchen platziert werden soll.',
    hint_date: 'Auf die Seite klicken, wo das heutige Datum gestempelt werden soll.',
    hint_signature: 'Auf die Seite klicken, um die Unterschrift zu platzieren.',
    hint_initials: 'Auf die Seite klicken, um die Initialen zu platzieren.',
    hint_redact: 'Über den sensiblen Bereich ziehen, um ihn zur dauerhaften Schwärzung zu markieren.',
    hint_escape: 'Esc zum Abbrechen.', hint_cancel: 'Abbrechen',
    panel_fields: 'Formularfelder', panel_annotations: 'Hinzugefügt', panel_export: 'Schwärzung & Export',
    fields_count: '{n} Felder', fields_none: 'Keine ausfüllbaren Formularfelder erkannt. Mit den Werkzeugen oben Text, Häkchen, Datum und Unterschrift überall platzieren.',
    fields_text: 'Text', fields_checkbox: 'Checkbox', fields_radio: 'Optionsfeld', fields_dropdown: 'Dropdown', fields_signature: 'Signaturfeld',
    fields_ph_text: 'Hier eingeben…', fields_ph_select: 'Auswählen…', fields_sign_here: 'Hier signieren',
    ann_none: 'Noch nichts hinzugefügt. Werkzeug oben wählen und auf eine Seite klicken.',
    ann_remove: 'Entfernen', ann_page: 'Seite {n}',
    ann_text_default: 'Text',
    ann_type_text: 'Text', ann_type_check: 'Häkchen', ann_type_date: 'Datum', ann_type_signature: 'Unterschrift', ann_type_initials: 'Initialen', ann_type_redact: 'Geschwärzter Bereich',
    ann_redact_tag: 'GESCHWÄRZT',
    prop_selected: 'Ausgewählt', prop_delete: 'Löschen', prop_content: 'Inhalt', prop_size: 'Größe (pt)', prop_width: 'Breite (pt)', prop_color: 'Farbe',
    color_black: 'Schwarz', color_blue: 'Blau', color_red: 'Rot',
    prop_redact_note: 'Beim Export wird dieser Bereich mit einem schwarzen Kasten bedeckt und die ganze Seite als Bild neu aufgebaut – der Originaltext darunter wird entfernt.',
    prop_text_note: 'Zum Verschieben ziehen. Eckgriff zum Ändern der Größe ziehen.',
    prop_sign_note: 'Zum Verschieben ziehen. Eckgriff oder Breitenregler zum Ändern der Größe.',
    sig_title_signature: 'Unterschrift erstellen', sig_title_initials: 'Initialen erstellen',
    sig_tab_draw: 'Zeichnen', sig_tab_type: 'Tippen',
    sig_draw_hint: 'Unterschrift mit Maus, Finger oder Stift zeichnen.',
    sig_draw_hint_initials: 'Initialen mit Maus, Finger oder Stift zeichnen.',
    sig_clear: 'Leeren', sig_name_label: 'Ihr Name', sig_name_ph: 'Max Mustermann',
    sig_initials_label: 'Initialen', sig_initials_ph: 'MM', sig_style_label: 'Stil',
    sig_style_cursive: 'Elegante Schreibschrift', sig_style_pen: 'Handschriftstift (Koreanisch OK)',
    sig_remember: 'Diese Unterschrift auf diesem Gerät merken', sig_saved: 'Auf diesem Gerät gespeichert',
    sig_cancel: 'Abbrechen', sig_use_signature: 'Unterschrift verwenden', sig_use_initials: 'Initialen verwenden',
    sig_draw_error: 'Zuerst etwas zeichnen und dann Verwenden drücken.', sig_type_error: 'Zuerst einen Namen eingeben.',
    sig_close: 'Dialog schließen',
    toast_loading: 'PDF wird geöffnet…', toast_loaded: '{name} geladen — {pages} Seiten, {fields} Formularfelder.',
    toast_undo_empty: 'Nichts rückgängig zu machen.', toast_deleted: 'Element entfernt.', toast_redact_added: 'Bereich zur dauerhaften Schwärzung markiert.',
    toast_sig_ready: 'Jetzt auf die Seite klicken, um {what} zu platzieren.',
    export_busy: 'PDF wird erstellt…', export_raster_busy: 'Seite {n} wird mit {dpi} DPI gerastert…',
    export_done: '{name} heruntergeladen · {pages} Seiten · {size}',
    export_done_redact: '{name} heruntergeladen · {pages} Seiten · {redacted} Seite(n) dauerhaft mit {dpi} DPI gerastert · {size}',
    export_failed: 'Export fehlgeschlagen: {msg}',
    // --- PDF power tools: merge / split / compress ---
    mode_sign: 'Ausfüllen & signieren', mode_merge: 'PDF zusammenführen', mode_split: 'Teilen / Extrahieren', mode_compress: 'PDF komprimieren', mode_free: 'Kostenlos · Lokal',
    page_count: '{n} Seiten', move_up: 'Nach oben', move_down: 'Nach unten', remove_item: 'Entfernen',
    merge_title: 'PDF-Dateien zusammenführen',
    merge_lead: 'Mehrere PDFs zu einem Dokument verbinden. Per Drag & Drop oder mit den Pfeilen sortieren und ein zusammengeführtes PDF herunterladen — zu 100 % im Browser.',
    merge_drop_t: 'PDFs hier ablegen, um sie zusammenzuführen',
    merge_drop_s: 'oder zwei oder mehr PDF-Dateien vom Gerät wählen — nichts wird hochgeladen.',
    merge_choose: 'PDF-Dateien wählen', merge_add_more: 'Weitere PDFs hinzufügen', merge_list_title: 'Dateien zum Zusammenführen', merge_clear: 'Liste leeren',
    merge_download: 'Zusammenführen & PDF herunterladen', merge_busy: 'Wird zusammengeführt…',
    merge_hint_min: 'Füge mindestens 2 PDFs hinzu.',
    merge_max: 'Es können bis zu {n} PDFs auf einmal zusammengeführt werden.',
    merge_ready: '{n} PDFs · {pages} Seiten insgesamt — bereit zum Zusammenführen.',
    merge_merging: '{n} PDFs werden zusammengeführt…',
    merge_done: '{n} PDFs in {name} zusammengeführt · {pages} Seiten · {size}',
    merge_skipped: 'Einige Dateien wurden übersprungen: {msg}',
    split_title: 'PDF-Seiten teilen oder extrahieren',
    split_lead: 'Seiten per Klick auf Miniaturen oder durch Eingabe eines Bereichs wie 1-3, 5 wählen. Als ein neues PDF extrahieren oder jede gewählte Seite in eine eigene Datei teilen (ZIP).',
    split_drop_t: 'PDF hier ablegen, um sie zu teilen',
    split_drop_s: 'oder ein PDF vom Gerät wählen — die Seiten bleiben im Browser.',
    split_choose: 'PDF wählen', split_range_label: 'Zu extrahierende Seiten', split_range_ph: 'z. B. 1-3, 5',
    split_range_invalid: 'Seitenzahlen wie 1-3, 5 eingeben (dieses PDF hat {total} Seiten).',
    split_select_all: 'Alle auswählen', split_select_none: 'Auswahl aufheben',
    split_tip: 'Seitenminiaturen anklicken, um Seiten umzuschalten. Bereichsfeld und Miniaturen bleiben synchron.',
    split_extract: 'Gewählte Seiten als PDF extrahieren', split_each: 'Jede gewählte Seite einzeln teilen (ZIP)',
    split_selected: '{n} von {total} Seiten ausgewählt', split_none: 'Mindestens eine Seite auswählen.',
    split_each_need_two: 'Mindestens 2 Seiten auswählen, um sie in separate PDFs zu teilen.',
    split_extracting: 'PDF aus {n} Seite(n) wird erstellt…', split_done: '{name} heruntergeladen · {pages} Seite(n) · {size}',
    split_each_busy: '{n} Seiten werden in separate PDFs geteilt…', split_each_done: '{name} heruntergeladen · {n} separate PDFs · {size}',
    split_file_meta: '{pages} Seiten · {size}',
    compress_title: 'PDF komprimieren & optimieren',
    compress_lead: 'PDF-Größe im Browser reduzieren. Seiten mit gewähltem DPI und gewählter Qualität als JPEG neu abtasten oder nur Metadaten entfernen. Ist das Ergebnis nicht kleiner, sagt SignLane es Ihnen, statt eine größere Datei zu liefern.',
    compress_drop_t: 'PDF hier ablegen, um sie zu komprimieren', compress_drop_s: 'oder ein PDF vom Gerät wählen — nichts wird hochgeladen.',
    compress_choose: 'PDF wählen', compress_file_meta: '{pages} Seiten · {size} Original',
    compress_mode_label: 'Methode', compress_mode_raster: 'Seiten als JPEG neu abtasten + Metadaten entfernen', compress_mode_clean: 'Nur Metadaten entfernen (Text & Vektoren behalten)',
    compress_dpi_label: 'Bild-DPI', compress_quality_label: 'JPEG-Qualität',
    compress_raster_note: 'Seiten werden zu Bildern, Text ist danach nicht mehr auswählbar. Niedrigere DPI und Qualität machen die Datei kleiner; Ergebnis vor dem Versenden prüfen.',
    compress_clean_note: 'Text, Links und Vektorgrafiken bleiben erhalten. Nur Dokument-Metadaten (Titel, Autor, Betreff, Schlagwörter) werden entfernt und die Datei neu geschrieben.',
    compress_run: 'Komprimieren & PDF herunterladen', compress_working: 'Seite {i}/{n} wird komprimiert…', compress_working_clean: 'Metadaten werden bereinigt und PDF neu erstellt…',
    compress_done: 'Komprimiert: {from} → {to} ({percent}% kleiner) · {pages} Seiten · {name} heruntergeladen',
    compress_clean_done: 'Metadaten entfernt: {from} → {to} ({percent}% kleiner) · {pages} Seiten · {name} heruntergeladen',
    compress_not_smaller: 'Dieses PDF ist bereits gut optimiert — das Ergebnis wäre größer ({from} → {to}). Niedrigere DPI/JPEG-Qualität versuchen, „Nur Metadaten entfernen“ wählen oder das Original behalten.',
    compress_anyway: 'Trotzdem herunterladen', compress_anyway_done: 'Größere Version heruntergeladen: {name} · {size}',
  },
};

const SUPPORTED_LANGS = ['en', 'ko', 'ja', 'es', 'de'];

/* ====================================================================== */
/*  State & DOM                                                           */
/* ====================================================================== */

const S = {
  lang: 'en',
  toolMode: 'sign',
  bytes: null,
  fileName: '',
  fileSize: 0,
  pdfjsDoc: null,
  libDoc: null,
  pages: [],            // { index, libW, libH, rotation, dispWpt, dispHpt, cssW, cssH, pageProxy, wrap, canvas, overlay, label }
  fields: [],           // widget entries
  fieldMeta: [],        // per fieldIndex { fieldIndex, name, type, options, pageIndex, widgetRect }
  fieldValues: {},
  dirtyFields: new Set(),
  elements: [],
  selectedId: null,
  activeTool: null,
  pendingSig: null,     // { dataUrl, aspect, kind }
  pendingSigField: null,
  flatten: true,
  dpi: 200,
  nextId: 1,
  history: [],
  busy: false,
  editSnapshot: null,
  fieldSnapshots: {},
  webfonts: {},
  koreanFontBytes: null,
  savedSigs: [],
  sigMode: 'signature',
  sigTab: 'draw',
  sigStrokes: [],
  sigDrawing: null,
  sigInitialsTouched: false,
  skipEditSnapshot: false,
  sigForBatch: false,
};

let pro = { active: false, key: '', email: '', activatedAt: 0, checkedAt: 0 };
let revalidatedThisLoad = false;
const batch = {
  items: [],            // { id, name, size, bytes, status: 'queued' | 'done' | 'error', error, outBytes, outName }
  sig: null,            // { dataUrl, aspect, kind } placed on each queued PDF
  sigChosen: false,
  page: 'last',         // 'last' | 'first'
  pos: 'br',            // 'br' | 'bc' | 'bl' | 'tr'
  widthPt: 160,
  addDate: false,
  flatten: true,
  processing: false,
  seq: 1,
};

/* PDF power tools: Merge, Split / Extract, Compress. Everything stays in the browser. */
const TOOL_MODES = ['sign', 'merge', 'split', 'compress'];
const MERGE_MAX_FILES = 30;
const mergeState = { items: [], seq: 1, busy: false, dragId: null };
const splitState = {
  bytes: null, fileName: '', fileSize: 0, pages: [], total: 0, selected: new Set(),
  pdfjsDoc: null, libDoc: null, busy: false, gen: 0,
};
const compressState = { bytes: null, fileName: '', fileSize: 0, pages: 0, busy: false, lastResult: null };

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const els = {};
function cacheEls() {
  const ids = [
    'dropzone', 'fileInput', 'chooseFileBtn', 'sampleBtn', 'loadError', 'workspace', 'fileName', 'fileMeta',
    'toolText', 'toolCheck', 'toolDate', 'toolSignature', 'toolInitials', 'toolRedact', 'undoBtn',
    'flattenToggle', 'dpiSelect', 'downloadBtn', 'closeBtn', 'hintBar', 'hintText', 'hintCancel',
    'pages', 'pagesViewport', 'propsPanel', 'propDelete', 'propText', 'propSize', 'propWidth', 'propWidthVal',
    'propColor', 'propNote', 'propTextRow', 'propSizeRow', 'propWidthRow', 'propColorRow',
    'fieldsList', 'fieldsCount', 'annList', 'annCount', 'panelFieldsTitle', 'panelAnnTitle', 'panelExportTitle', 'panelExportNote', 'dpiNote', 'flattenNote',
    'exportResult', 'toast', 'langSelect', 'navToggle', 'siteNav',
    'sigModal', 'sigTitle', 'sigClose', 'sigCancel', 'sigUse', 'sigPad', 'sigClear', 'sigDrawError',
    'sigPaneDraw', 'sigPaneType', 'sigTypePreview', 'sigNameInput', 'sigInitialsRow', 'sigInitialsInput',
    'sigFontSelect', 'sigRemember', 'sigSavedWrap', 'sigSavedList', 'sigDrawHint',
    'sigTabDraw', 'sigTabType', 'sigLimitNote',
    'toolBatch', 'dropBatchBtn', 'batchPanel', 'batchClose', 'batchLocked', 'batchApp', 'batchActivate',
    'batchInput', 'batchAddBtn', 'batchSigList', 'batchSigHint', 'batchSigNew', 'batchPage', 'batchPos',
    'batchWidth', 'batchWidthVal', 'batchDate', 'batchFlatten', 'batchList', 'batchCount',
    'batchProcess', 'batchZip', 'batchClear', 'batchStatus',
    'proModal', 'proModalClose', 'proModalTitle', 'proGateNote', 'modalBuyBtn', 'modalActivate',
    'licenseKeyInput', 'btnActivate', 'licenseStatus', 'modalActive', 'modalActiveKey', 'btnDeactivate',
    'proState', 'proBuyBtn', 'proActivateBtn',
    'pdfModeTabs', 'modeTabSign', 'modeTabMerge', 'modeTabSplit', 'modeTabCompress',
    'panelSign', 'panelMerge', 'panelSplit', 'panelCompress',
    'mergeDropzone', 'mergeChooseBtn', 'mergeInput', 'mergeError', 'mergeQueueWrap', 'mergeCount',
    'mergeAddMore', 'mergeClear', 'mergeList', 'mergeDownload', 'mergeStatus',
    'splitDropzone', 'splitChooseBtn', 'splitInput', 'splitError', 'splitWorkspace', 'splitFileName',
    'splitFileMeta', 'splitClose', 'splitRange', 'splitSelectAll', 'splitSelectNone', 'splitExtractBtn',
    'splitEachBtn', 'splitStatus', 'splitGrid',
    'compressDropzone', 'compressChooseBtn', 'compressInput', 'compressError', 'compressWorkspace',
    'compressFileName', 'compressFileMeta', 'compressClose', 'compressMode', 'compressDpi',
    'compressQuality', 'compressHint', 'compressRun', 'compressDownloadAnyway', 'compressStatus',
  ];
  ids.forEach(id => { els[id] = document.getElementById(id); });
}

/* ====================================================================== */
/*  Small helpers                                                         */
/* ====================================================================== */

function t(key, params) {
  const dict = I18N[S.lang] || I18N.en;
  let str = dict[key] ?? I18N.en[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) str = str.replaceAll(`{${k}}`, String(v));
  }
  return str;
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

let toastTimer = null;
function showToast(msg) {
  if (!els.toast) return;
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 3200);
}

function setLoadError(msg) {
  if (!els.loadError) return;
  if (msg) { els.loadError.textContent = msg; els.loadError.hidden = false; }
  else { els.loadError.hidden = true; els.loadError.textContent = ''; }
}

function humanize(name) {
  const s = String(name || '').replace(/[_-]+/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Field';
}

function formatBytes(n) {
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

function formatToday(lang) {
  const d = new Date();
  const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
  const mm = String(m).padStart(2, '0'), dd = String(day).padStart(2, '0');
  if (lang === 'ko') return `${y}년 ${m}월 ${day}일`;
  if (lang === 'ja') return `${y}年${m}月${day}日`;
  if (lang === 'de') return `${dd}.${mm}.${y}`;
  if (lang === 'es') return `${dd}/${mm}/${y}`;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[m - 1]} ${day}, ${y}`;
}

function hasNonLatin(s) {
  return /[^\u0000-\u024F\u2000-\u206F]/.test(String(s || ''));
}

/* ====================================================================== */
/*  i18n application                                                      */
/* ====================================================================== */

function detectLang() {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (q && SUPPORTED_LANGS.includes(q)) return q;
  } catch (_) { /* ignore */ }
  const nav = (navigator.language || 'en').slice(0, 2).toLowerCase();
  return SUPPORTED_LANGS.includes(nav) ? nav : 'en';
}

function applyStaticI18n() {
  document.documentElement.lang = S.lang;
  $$('[data-i18n]').forEach(node => { node.textContent = t(node.dataset.i18n); });
  $$('[data-i18n-html]').forEach(node => { node.innerHTML = t(node.dataset.i18nHtml); });
  $$('[data-i18n-placeholder]').forEach(node => { node.placeholder = t(node.dataset.i18nPlaceholder); });
  $$('[data-i18n-title]').forEach(node => { node.title = t(node.dataset.i18nTitle); });
  $$('[data-i18n-aria]').forEach(node => { node.setAttribute('aria-label', t(node.dataset.i18nAria)); });
  if (els.langSelect) els.langSelect.value = S.lang;
}

function setLang(lang) {
  if (!SUPPORTED_LANGS.includes(lang)) lang = 'en';
  S.lang = lang;
  applyStaticI18n();
  // Re-render dynamic UI strings
  updateHint();
  renderFieldsList();
  renderAnnList();
  renderAnnotations();
  updatePropsPanel();
  updateFileMeta();
  updateFlattenUI();
  applySigModalI18n();
  applyProState();
  if (S.elements.some(e => e.kind === 'date')) {
    // Dates stamped earlier keep their text; only new stamps use the new locale.
  }
  // Re-render dynamic labels in the merge / split / compress tools.
  if (els.mergeList && mergeState.items.length) renderMergeList();
  if (els.splitGrid && splitState.pages.length) {
    updateSplitUI();
    if (splitState.selected.size && els.splitStatus && !els.splitStatus.classList.contains('is-success') && !els.splitStatus.classList.contains('is-error')) {
      setModeStatus(els.splitStatus, t('split_selected', { n: splitState.selected.size, total: splitState.total }));
    }
  }
  if (els.compressHint) updateCompressUI(false);
}

/* ====================================================================== */
/*  History (undo)                                                        */
/* ====================================================================== */

function snapshotJSON() {
  return JSON.stringify({
    elements: S.elements,
    fieldValues: S.fieldValues,
    dirty: Array.from(S.dirtyFields),
  });
}

function pushHistorySnapshot(snap) {
  if (!snap) return;
  const cur = snapshotJSON();
  if (snap === cur) return;
  S.history.push(snap);
  if (S.history.length > 60) S.history.shift();
  updateUndoBtn();
}

function pushHistory() { pushHistorySnapshot(snapshotJSON()); }

function updateUndoBtn() {
  if (els.undoBtn) els.undoBtn.disabled = S.history.length === 0;
}

function undo() {
  const snap = S.history.pop();
  updateUndoBtn();
  if (!snap) { showToast(t('toast_undo_empty')); return; }
  try {
    const data = JSON.parse(snap);
    S.elements = data.elements || [];
    S.fieldValues = data.fieldValues || {};
    S.dirtyFields = new Set(data.dirty || []);
    if (!S.elements.some(e => e.id === S.selectedId)) S.selectedId = null;
    renderAnnotations();
    renderAnnList();
    syncFieldUI();
    updatePropsPanel();
    updateFlattenUI();
  } catch (err) { console.warn(err); }
}

/* ====================================================================== */
/*  File loading                                                          */
/* ====================================================================== */

async function handleFile(file) {
  if (!file) return;
  setLoadError('');
  if (file.size === 0) { setLoadError(t('error_empty')); return; }
  if (file.size > MAX_FILE_BYTES) { setLoadError(t('error_too_big')); return; }
  const isPdf = (file.type === 'application/pdf') || /\.pdf$/i.test(file.name || '');
  if (!isPdf) { setLoadError(t('error_not_pdf')); return; }
  try {
    const buf = await file.arrayBuffer();
    await loadPdfBytes(new Uint8Array(buf), file.name || 'document.pdf');
  } catch (err) {
    console.warn(err);
    setLoadError(t('error_broken'));
  }
}

async function handleSample(name) {
  setLoadError('');
  try {
    const res = await fetch(`assets/samples/${name}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    await loadPdfBytes(new Uint8Array(buf), name);
  } catch (err) {
    console.warn(err);
    setLoadError(t('error_broken'));
  }
}

function resetWorkspace() {
  S.bytes = null; S.fileName = ''; S.fileSize = 0;
  S.pdfjsDoc = null; S.libDoc = null;
  S.pages = []; S.fields = []; S.fieldMeta = [];
  S.fieldValues = {}; S.dirtyFields = new Set();
  S.elements = []; S.selectedId = null; S.activeTool = null;
  S.pendingSig = null; S.pendingSigField = null;
  S.history = []; S.nextId = 1; S.editSnapshot = null; S.fieldSnapshots = {};
  els.pages.innerHTML = '';
  els.fieldsList.innerHTML = '';
  els.annList.innerHTML = '';
  els.exportResult.hidden = true;
  els.exportResult.textContent = '';
  updateHint();
  updateUndoBtn();
  updatePropsPanel();
  updateFlattenUI();
}

async function loadPdfBytes(bytes, name) {
  showToast(t('toast_loading'));
  // 1) Parse with pdf-lib (fields + page sizes). Throws on encrypted/broken files.
  let libDoc;
  try {
    libDoc = await PDFDocument.load(bytes.slice(), { updateMetadata: false });
  } catch (err) {
    const msg = String(err && err.message || err);
    console.warn('pdf-lib load failed', err);
    if (/encrypt|password/i.test(msg)) throw new Error('encrypted');
    throw new Error('broken');
  }
  // 2) Parse with pdf.js
  let pdfjsDoc;
  try {
    pdfjsDoc = await pdfjsLib.getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
  } catch (err) {
    console.warn('pdf.js load failed', err);
    throw new Error('broken');
  }
  if (pdfjsDoc.numPages < 1) { await pdfjsDoc.destroy(); throw new Error('broken'); }

  // 3) Reset state and commit new document
  resetWorkspace();
  S.bytes = bytes;
  S.fileName = name;
  S.fileSize = bytes.length;
  S.libDoc = libDoc;
  S.pdfjsDoc = pdfjsDoc;

  detectFields();

  // 4) Show workspace before measuring available width
  els.dropzone.hidden = true;
  els.workspace.hidden = false;
  await buildPages();
  buildFieldOverlays();
  renderFieldsList();
  renderAnnotations();
  renderAnnList();
  updateFileMeta();
  updateFlattenUI();
  updateUndoBtn();
  showToast(t('toast_loaded', { name: S.fileName, pages: S.pages.length, fields: S.fieldMeta.length }));
  track('pdf_loaded', { pages: S.pages.length, form_fields: S.fieldMeta.length });
}

function updateFileMeta() {
  if (!els.fileMeta) return;
  if (!S.bytes) { els.fileName.textContent = ''; els.fileMeta.textContent = ''; return; }
  els.fileName.textContent = S.fileName;
  els.fileMeta.textContent = t('file_meta', { pages: S.pages.length, fields: S.fieldMeta.length, size: formatBytes(S.fileSize) });
}

/* ====================================================================== */
/*  Field detection (pdf-lib)                                             */
/* ====================================================================== */

function detectFields() {
  S.fields = [];
  S.fieldMeta = [];
  S.fieldValues = {};
  S.dirtyFields = new Set();
  const doc = S.libDoc;
  let form;
  try { form = doc.getForm(); } catch (err) { console.warn('getForm failed', err); return; }
  let fields;
  try { fields = form.getFields(); } catch (err) { console.warn('getFields failed', err); return; }
  const pages = doc.getPages();

  fields.forEach((field, fieldIndex) => {
    let type = null;
    let options = [];
    let initial = '';
    try {
      if (field instanceof PDFTextField) { type = 'text'; initial = field.getText() ?? ''; }
      else if (field instanceof PDFCheckBox) { type = 'checkbox'; initial = field.isChecked(); }
      else if (field instanceof PDFRadioGroup) { type = 'radio'; options = field.getOptions(); initial = field.getSelected() ?? ''; }
      else if (field instanceof PDFDropdown) {
        type = 'dropdown';
        options = field.getOptions();
        const sel = field.getSelected();
        initial = (sel && sel.length) ? sel[0] : (options[0] ?? '');
      } else if (field instanceof PDFSignature) { type = 'signature'; initial = null; }
      else { return; }
    } catch (err) { console.warn('field inspect failed', err); return; }

    let widgets = [];
    try { widgets = field.acroField.getWidgets(); } catch (err) { return; }
    const name = field.getName();
    let meta = null;
    widgets.forEach((widget, widgetIndex) => {
      let rect = null, pageIndex = -1;
      try {
        const r = widget.getRectangle();
        rect = { x: r.x, y: r.y, width: r.width, height: r.height };
        const pageRef = String(widget.P());
        pageIndex = pages.findIndex(p => String(p.ref) === pageRef);
      } catch (err) { return; }
      if (pageIndex < 0) return;
      let onValue = null;
      if (type === 'radio') {
        try { onValue = widget.getOnValue()?.decodeText?.() ?? null; } catch (_) { onValue = null; }
        if (!onValue && options[widgetIndex] != null) onValue = options[widgetIndex];
      }
      const entry = {
        id: `f${fieldIndex}_${widgetIndex}`, fieldIndex, widgetIndex, name, type, pageIndex, rect, option: onValue,
      };
      S.fields.push(entry);
      if (!meta && type !== 'radio') {
        meta = { fieldIndex, name, type, options, pageIndex, widgetRect: rect };
      } else if (!meta && type === 'radio') {
        meta = { fieldIndex, name, type, options, pageIndex, widgetRect: rect };
      }
    });
    if (meta) {
      S.fieldMeta[fieldIndex] = meta;
      S.fieldValues[fieldIndex] = initial;
    }
  });
  // Compact meta list (skip holes)
  S.fieldMeta = S.fieldMeta.filter(Boolean);
  S.fieldMeta.forEach(m => { m.widgetRect = m.widgetRect || { x: 0, y: 0, width: 0, height: 0 }; });
}

function pdfRectToDisplayFrac(pi, r) {
  const W = pi.libW, H = pi.libH, R = pi.rotation;
  let dx, dy, dw, dh;
  if (R === 0) { dx = r.x; dy = H - (r.y + r.height); dw = r.width; dh = r.height; }
  else if (R === 90) { dx = r.y; dy = r.x; dw = r.height; dh = r.width; }
  else if (R === 180) { dx = W - r.x - r.width; dy = r.y; dw = r.width; dh = r.height; }
  else { dx = W - r.y - r.height; dy = H - r.x - r.width; dw = r.height; dh = r.width; }
  return {
    fx: dx / pi.dispWpt, fy: dy / pi.dispHpt,
    fw: dw / pi.dispWpt, fh: dh / pi.dispHpt,
  };
}

// Display top-left fraction → PDF point (bottom-left origin) for rotated pages.
function fracToPdfPoint(pi, fx, fy) {
  const W = pi.libW, H = pi.libH, R = pi.rotation;
  const dx = fx * pi.dispWpt, dy = fy * pi.dispHpt;
  switch (R) {
    case 90: return { x: dy, y: dx };
    case 180: return { x: W - dx, y: dy };
    case 270: return { x: W - dy, y: H - dx };
    default: return { x: dx, y: H - dy };
  }
}

/* ====================================================================== */
/*  Page rendering                                                        */
/* ====================================================================== */

async function buildPages() {
  els.pages.innerHTML = '';
  S.pages = [];
  const viewport = els.pagesViewport;
  const availW = Math.max(240, Math.min((viewport.clientWidth || 820) - 44, 860));
  const doc = S.pdfjsDoc;
  for (let i = 0; i < doc.numPages; i++) {
    const proxy = await doc.getPage(i + 1);
    const vp1 = proxy.getViewport({ scale: 1 });
    const libPage = S.libDoc.getPage(i);
    const { width: W, height: H } = libPage.getSize();
    const rotation = ((libPage.getRotation().angle % 360) + 360) % 360;

    const pageEl = document.createElement('div');
    pageEl.className = 'page';
    pageEl.dataset.page = String(i);
    const label = document.createElement('div');
    label.className = 'page-label';
    label.textContent = `${i + 1} / ${doc.numPages}`;
    const wrap = document.createElement('div');
    wrap.className = 'page-wrap';
    const canvas = document.createElement('canvas');
    canvas.className = 'page-canvas';
    const overlay = document.createElement('div');
    overlay.className = 'page-overlay';
    wrap.appendChild(canvas);
    wrap.appendChild(overlay);
    pageEl.appendChild(label);
    pageEl.appendChild(wrap);
    els.pages.appendChild(pageEl);

    const pi = {
      index: i, libW: W, libH: H, rotation,
      dispWpt: vp1.width, dispHpt: vp1.height,
      cssW: 0, cssH: 0, pageProxy: proxy, wrap, canvas, overlay, pageEl,
    };
    S.pages.push(pi);
    await renderPageCanvas(pi, availW);

    overlay.addEventListener('pointerdown', (ev) => onOverlayPointerDown(ev, pi));
  }
  updateOverlayMetrics();
}

async function renderPageCanvas(pi, cssW) {
  const vp1 = pi.pageProxy.getViewport({ scale: 1 });
  pi.cssW = Math.max(220, Math.min(cssW, pi.dispWpt * 1.5));
  const scale = pi.cssW / vp1.width;
  pi.cssH = vp1.height * scale;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const vp = pi.pageProxy.getViewport({ scale: scale * dpr });
  pi.canvas.width = Math.max(1, Math.floor(vp.width));
  pi.canvas.height = Math.max(1, Math.floor(vp.height));
  pi.canvas.style.width = `${pi.cssW}px`;
  pi.canvas.style.height = `${pi.cssH}px`;
  pi.wrap.style.width = `${pi.cssW}px`;
  pi.wrap.style.height = `${pi.cssH}px`;
  const ctx = pi.canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, pi.canvas.width, pi.canvas.height);
  await pi.pageProxy.render({ canvasContext: ctx, viewport: vp }).promise;
}

let resizeTimer = null;
function onWindowResize() {
  if (!S.pdfjsDoc || !S.workspace || els.workspace.hidden) return;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(async () => {
    try {
      const availW = Math.max(240, Math.min((els.pagesViewport.clientWidth || 820) - 44, 860));
      for (const pi of S.pages) await renderPageCanvas(pi, availW);
      updateOverlayMetrics();
      renderAnnotations();
    } catch (err) { console.warn(err); }
  }, 260);
}

function cssPxPerPt(pi) { return pi.cssW / pi.dispWpt; }

function updateOverlayMetrics() {
  // Form-field overlay inputs & selects: scale font size with the rendered page.
  for (const f of S.fields) {
    const pi = S.pages[f.pageIndex];
    if (!pi) continue;
    const node = pi.overlay.querySelector(`[data-fid="${f.id}"]`);
    if (!node) continue;
    const pxPerPt = cssPxPerPt(pi);
    if (f.type === 'text') {
      const size = Math.max(6, Math.min(14, Math.round((f.rect.height - 4) * 0.62)));
      node.style.fontSize = `${size * pxPerPt}px`;
    } else if (f.type === 'dropdown') {
      node.style.fontSize = `${Math.max(8, Math.min(13, f.rect.height * 0.45)) * pxPerPt}px`;
    } else if (f.type === 'signature') {
      node.style.fontSize = `${Math.max(7, Math.min(12, f.rect.height * 0.45)) * pxPerPt}px`;
    }
  }
}

/* ====================================================================== */
/*  Form field overlays & side panel                                      */
/* ====================================================================== */

function buildFieldOverlays() {
  for (const f of S.fields) {
    const pi = S.pages[f.pageIndex];
    if (!pi) continue;
    const d = pdfRectToDisplayFrac(pi, f.rect);
    const posStyle = `left:${d.fx * 100}%;top:${d.fy * 100}%;width:${d.fw * 100}%;height:${d.fh * 100}%;`;
    let node;
    if (f.type === 'text') {
      node = document.createElement('input');
      node.type = 'text';
      node.className = 'field-input field-el';
      node.dataset.fid = f.id;
      node.dataset.fi = String(f.fieldIndex);
      node.style.cssText = posStyle;
      node.value = S.fieldValues[f.fieldIndex] ?? '';
      if (node.value) node.classList.add('has-value');
      node.addEventListener('focus', () => { S.fieldSnapshots[f.fieldIndex] = snapshotJSON(); });
      node.addEventListener('input', () => {
        S.fieldValues[f.fieldIndex] = node.value;
        S.dirtyFields.add(f.fieldIndex);
        node.classList.toggle('has-value', node.value.length > 0);
        syncFieldUI(f.fieldIndex, ['sidebar', 'fields']);
      });
      node.addEventListener('change', () => {
        if (S.fieldSnapshots[f.fieldIndex]) { pushHistorySnapshot(S.fieldSnapshots[f.fieldIndex]); delete S.fieldSnapshots[f.fieldIndex]; }
      });
      node.addEventListener('pointerdown', ev => ev.stopPropagation());
      node.addEventListener('click', ev => ev.stopPropagation());
    } else if (f.type === 'checkbox') {
      node = document.createElement('button');
      node.type = 'button';
      node.className = 'field-check field-el';
      node.dataset.fid = f.id;
      node.dataset.fi = String(f.fieldIndex);
      node.setAttribute('role', 'checkbox');
      node.style.cssText = posStyle;
      node.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const snap = snapshotJSON();
        S.fieldValues[f.fieldIndex] = !S.fieldValues[f.fieldIndex];
        S.dirtyFields.add(f.fieldIndex);
        pushHistorySnapshot(snap);
        syncFieldUI(f.fieldIndex);
      });
    } else if (f.type === 'radio') {
      node = document.createElement('button');
      node.type = 'button';
      node.className = 'field-radio field-el';
      node.dataset.fid = f.id;
      node.dataset.fi = String(f.fieldIndex);
      node.dataset.opt = f.option ?? '';
      node.setAttribute('role', 'radio');
      node.style.cssText = posStyle;
      node.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const snap = snapshotJSON();
        S.fieldValues[f.fieldIndex] = f.option ?? '';
        S.dirtyFields.add(f.fieldIndex);
        pushHistorySnapshot(snap);
        syncFieldUI(f.fieldIndex);
      });
    } else if (f.type === 'dropdown') {
      node = document.createElement('select');
      node.className = 'field-select field-el';
      node.dataset.fid = f.id;
      node.dataset.fi = String(f.fieldIndex);
      node.style.cssText = posStyle;
      const meta = S.fieldMeta.find(m => m.fieldIndex === f.fieldIndex);
      const opts = (meta && meta.options) || [];
      if (!opts.includes(S.fieldValues[f.fieldIndex])) {
        const ph = document.createElement('option'); ph.value = ''; ph.textContent = t('fields_ph_select'); node.appendChild(ph);
      }
      opts.forEach(opt => {
        const o = document.createElement('option'); o.value = opt; o.textContent = opt; node.appendChild(o);
      });
      node.value = S.fieldValues[f.fieldIndex] ?? '';
      node.addEventListener('pointerdown', ev => ev.stopPropagation());
      node.addEventListener('click', ev => ev.stopPropagation());
      node.addEventListener('focus', () => { S.fieldSnapshots[f.fieldIndex] = snapshotJSON(); });
      node.addEventListener('change', () => {
        S.fieldValues[f.fieldIndex] = node.value;
        S.dirtyFields.add(f.fieldIndex);
        if (S.fieldSnapshots[f.fieldIndex]) { pushHistorySnapshot(S.fieldSnapshots[f.fieldIndex]); delete S.fieldSnapshots[f.fieldIndex]; }
        syncFieldUI(f.fieldIndex);
      });
    } else if (f.type === 'signature') {
      node = document.createElement('button');
      node.type = 'button';
      node.className = 'field-sig field-el';
      node.dataset.fid = f.id;
      node.dataset.fi = String(f.fieldIndex);
      node.style.cssText = posStyle;
      node.textContent = t('fields_sign_here');
      node.addEventListener('click', (ev) => {
        ev.stopPropagation();
        S.pendingSigField = f;
        openSigModal('signature');
      });
    }
    if (node) pi.overlay.appendChild(node);
  }
  syncFieldUI();
  updateOverlayMetrics();
}

function renderFieldsList() {
  if (!els.fieldsList) return;
  if (!S.bytes) return;
  els.fieldsCount.textContent = S.fieldMeta.length ? t('fields_count', { n: S.fieldMeta.length }) : '';
  if (!S.fieldMeta.length) {
    els.fieldsList.innerHTML = `<p class="panel-empty">${escapeHtml(t('fields_none'))}</p>`;
    return;
  }
  let html = '';
  for (const meta of S.fieldMeta) {
    const fi = meta.fieldIndex;
    const label = escapeHtml(humanize(meta.name));
    if (meta.type === 'text') {
      html += `<div class="field-row"><label>${label}<span class="tag">${escapeHtml(t('fields_text'))}</span></label>
        <input type="text" data-field-input="${fi}" placeholder="${escapeHtml(t('fields_ph_text'))}" value="${escapeHtml(S.fieldValues[fi] ?? '')}"></div>`;
    } else if (meta.type === 'checkbox') {
      const checked = S.fieldValues[fi] ? ' checked' : '';
      html += `<div class="check-row"><label class="check-line"><input type="checkbox" data-field-check="${fi}"${checked}> ${label}</label></div>`;
    } else if (meta.type === 'radio') {
      html += `<div class="field-row"><label>${label}<span class="tag">${escapeHtml(t('fields_radio'))}</span></label>`;
      for (const opt of meta.options || []) {
        const checked = (S.fieldValues[fi] === opt) ? ' checked' : '';
        html += `<label class="check-line"><input type="radio" name="sl-radio-${fi}" data-field-radio="${fi}" value="${escapeHtml(opt)}"${checked}> ${escapeHtml(opt)}</label>`;
      }
      html += `</div>`;
    } else if (meta.type === 'dropdown') {
      html += `<div class="field-row"><label>${label}<span class="tag">${escapeHtml(t('fields_dropdown'))}</span></label><select data-field-select="${fi}">`;
      html += `<option value="">${escapeHtml(t('fields_ph_select'))}</option>`;
      for (const opt of meta.options || []) {
        const sel = (S.fieldValues[fi] === opt) ? ' selected' : '';
        html += `<option value="${escapeHtml(opt)}"${sel}>${escapeHtml(opt)}</option>`;
      }
      html += `</select></div>`;
    } else if (meta.type === 'signature') {
      html += `<div class="field-row"><label>${label}<span class="tag">${escapeHtml(t('fields_signature'))}</span></label>
        <button type="button" class="btn-secondary" data-field-sign="${fi}">${escapeHtml(t('fields_sign_here'))}</button></div>`;
    }
  }
  els.fieldsList.innerHTML = html;
}

function syncFieldUI(onlyFieldIndex = null, parts = ['sidebar', 'overlay']) {
  for (const meta of S.fieldMeta) {
    const fi = meta.fieldIndex;
    if (onlyFieldIndex !== null && fi !== onlyFieldIndex) continue;
    const val = S.fieldValues[fi];
    if (parts.includes('sidebar')) {
      const inp = els.fieldsList.querySelector(`[data-field-input="${fi}"]`);
      if (inp && inp.value !== (val ?? '')) inp.value = val ?? '';
      const chk = els.fieldsList.querySelector(`[data-field-check="${fi}"]`);
      if (chk) chk.checked = !!val;
      $$(`[data-field-radio="${fi}"]`, els.fieldsList).forEach(r => { r.checked = (r.value === val); });
      const sel = els.fieldsList.querySelector(`[data-field-select="${fi}"]`);
      if (sel && sel.value !== (val ?? '')) sel.value = val ?? '';
    }
    if (parts.includes('overlay')) {
      for (const f of S.fields) {
        if (f.fieldIndex !== fi) continue;
        const pi = S.pages[f.pageIndex];
        if (!pi) continue;
        const node = pi.overlay.querySelector(`[data-fid="${f.id}"]`);
        if (!node) continue;
        if (f.type === 'text') {
          if (document.activeElement !== node && node.value !== (val ?? '')) node.value = val ?? '';
          node.classList.toggle('has-value', !!(val && String(val).length));
        } else if (f.type === 'checkbox') {
          node.classList.toggle('checked', !!val);
          node.setAttribute('aria-checked', val ? 'true' : 'false');
        } else if (f.type === 'radio') {
          node.classList.toggle('selected', val === f.option);
          node.setAttribute('aria-checked', val === f.option ? 'true' : 'false');
        } else if (f.type === 'dropdown') {
          if (document.activeElement !== node && node.value !== (val ?? '')) node.value = val ?? '';
        }
      }
    }
  }
}

function onFieldsListInput(ev) {
  const target = ev.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.dataset.fieldInput != null && target.tagName === 'INPUT') {
    const fi = Number(target.dataset.fieldInput);
    S.fieldValues[fi] = target.value;
    S.dirtyFields.add(fi);
    syncFieldUI(fi, ['overlay']);
  } else if (target.dataset.fieldCheck != null) {
    const fi = Number(target.dataset.fieldCheck);
    const snap = snapshotJSON();
    S.fieldValues[fi] = target.checked;
    S.dirtyFields.add(fi);
    pushHistorySnapshot(snap);
    syncFieldUI(fi, ['overlay']);
  } else if (target.dataset.fieldRadio != null) {
    const fi = Number(target.dataset.fieldRadio);
    const snap = snapshotJSON();
    S.fieldValues[fi] = target.value;
    S.dirtyFields.add(fi);
    pushHistorySnapshot(snap);
    syncFieldUI(fi, ['overlay']);
  } else if (target.dataset.fieldSelect != null) {
    const fi = Number(target.dataset.fieldSelect);
    const snap = snapshotJSON();
    S.fieldValues[fi] = target.value;
    S.dirtyFields.add(fi);
    pushHistorySnapshot(snap);
    syncFieldUI(fi, ['overlay']);
  }
}

function onFieldsListClick(ev) {
  const btn = ev.target.closest ? ev.target.closest('[data-field-sign]') : null;
  if (!btn) return;
  const fi = Number(btn.dataset.fieldSign);
  const meta = S.fieldMeta.find(m => m.fieldIndex === fi);
  if (!meta) return;
  const widget = S.fields.find(f => f.fieldIndex === fi && f.type === 'signature');
  if (widget) { S.pendingSigField = widget; openSigModal('signature'); }
}

/* ====================================================================== */
/*  Added elements (text / check / date / signature / initials / redact)  */
/* ====================================================================== */

function newId() { return S.nextId++; }

function getElement(id) {
  return S.elements.find(e => String(e.id) === String(id)) || null;
}

function elementShortText(e) {
  if (e.kind === 'text' || e.kind === 'date') return e.text || t(e.kind === 'date' ? 'ann_type_date' : 'ann_text_default');
  if (e.kind === 'check') return '✓';
  if (e.kind === 'signature') return t('ann_type_signature');
  if (e.kind === 'initials') return t('ann_type_initials');
  if (e.kind === 'redact') return t('ann_type_redact');
  return '';
}

function elementTypeLabel(e) {
  return t({ text: 'ann_type_text', date: 'ann_type_date', check: 'ann_type_check', signature: 'ann_type_signature', initials: 'ann_type_initials', redact: 'ann_type_redact' }[e.kind] || 'ann_type_text');
}

function signatureHeightFrac(e, pi) {
  const widthFrac = e.widthPt / pi.dispWpt;
  const widthCss = widthFrac * pi.cssW;
  const heightCss = widthCss / (e.aspect || 2.5);
  return heightCss / pi.cssH;
}

function renderAnnotations() {
  for (const pi of S.pages) {
    $$('.ann', pi.overlay).forEach(n => n.remove());
  }
  for (const e of S.elements) {
    const pi = S.pages[e.pageIndex];
    if (!pi) continue;
    const node = document.createElement('div');
    node.className = 'ann';
    node.dataset.id = String(e.id);
    node.dataset.kind = e.kind;
    if (String(e.id) === String(S.selectedId)) node.classList.add('selected');
    const pxPerPt = cssPxPerPt(pi);

    if (e.kind === 'text' || e.kind === 'date') {
      node.classList.add('ann-text');
      if (e.kind === 'date') node.classList.add('ann-date');
      node.textContent = e.text || '';
      node.style.left = `${e.x * 100}%`;
      node.style.top = `${e.y * 100}%`;
      node.style.fontSize = `${e.sizePt * pxPerPt}px`;
      node.style.color = SIGNATURE_COLORS[e.color || 'black'] || SIGNATURE_COLORS.black;
      if (hasNonLatin(e.text)) node.style.fontFamily = '"SL NanumGothic", "NanumGothic", sans-serif';
    } else if (e.kind === 'check') {
      node.classList.add('ann-check');
      const sizeCss = e.sizePt * pxPerPt;
      node.style.left = `${e.x * 100}%`;
      node.style.top = `${e.y * 100}%`;
      node.style.width = `${sizeCss}px`;
      node.style.height = `${sizeCss}px`;
      const color = SIGNATURE_COLORS[e.color || 'black'] || SIGNATURE_COLORS.black;
      node.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M12 55 L38 82 L88 14" fill="none" stroke="${color}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    } else if (e.kind === 'signature' || e.kind === 'initials') {
      node.classList.add('ann-sig');
      const widthFrac = e.widthPt / pi.dispWpt;
      const heightFrac = signatureHeightFrac(e, pi);
      node.style.left = `${e.x * 100}%`;
      node.style.top = `${e.y * 100}%`;
      node.style.width = `${widthFrac * 100}%`;
      node.style.height = `${heightFrac * 100}%`;
      const img = document.createElement('img');
      img.className = 'ann-img';
      img.alt = e.kind === 'signature' ? 'Signature' : 'Initials';
      img.src = e.dataUrl;
      img.draggable = false;
      node.appendChild(img);
    } else if (e.kind === 'redact') {
      node.classList.add('ann-redact');
      node.dataset.tag = t('ann_redact_tag');
      node.style.left = `${e.x * 100}%`;
      node.style.top = `${e.y * 100}%`;
      node.style.width = `${e.w * 100}%`;
      node.style.height = `${e.h * 100}%`;
    }

    const handle = document.createElement('div');
    handle.className = 'ann-handle';
    handle.dataset.handle = '1';
    node.appendChild(handle);

    node.addEventListener('pointerdown', onAnnPointerDown);
    handle.addEventListener('pointerdown', onHandlePointerDown);
    pi.overlay.appendChild(node);
  }
}

function renderAnnList() {
  if (!els.annList) return;
  if (!S.bytes) return;
  els.annCount.textContent = S.elements.length ? `${S.elements.length}` : '';
  if (!S.elements.length) {
    els.annList.innerHTML = `<p class="panel-empty">${escapeHtml(t('ann_none'))}</p>`;
    return;
  }
  let html = '';
  for (const e of S.elements) {
    const sel = String(e.id) === String(S.selectedId) ? ' selected' : '';
    html += `<div class="ann-list-item${sel}" data-ann-item="${e.id}">
      <span class="ann-sum" data-select-ann="${e.id}" title="${escapeHtml(elementShortText(e))}">${escapeHtml(elementTypeLabel(e))}${(e.kind === 'text' || e.kind === 'date') ? ': ' + escapeHtml(elementShortText(e)) : ''}</span>
      <span class="ann-meta">${escapeHtml(t('ann_page', { n: e.pageIndex + 1 }))}</span>
      <button type="button" data-del-ann="${e.id}" aria-label="${escapeHtml(t('ann_remove'))}">✕</button>
    </div>`;
  }
  els.annList.innerHTML = html;
}

function onAnnListClick(ev) {
  const delBtn = ev.target.closest('[data-del-ann]');
  if (delBtn) {
    deleteElement(Number(delBtn.dataset.delAnn));
    return;
  }
  const sel = ev.target.closest('[data-select-ann]');
  if (sel) select(Number(sel.dataset.selectAnn));
}

function select(id) {
  S.selectedId = (id === null || id === undefined) ? null : Number(id);
  renderAnnotations();
  renderAnnList();
  updatePropsPanel();
}

function deleteElement(id) {
  const el = getElement(id);
  if (!el) return;
  pushHistory();
  S.elements = S.elements.filter(e => e.id !== el.id);
  if (String(S.selectedId) === String(id)) S.selectedId = null;
  renderAnnotations();
  renderAnnList();
  updatePropsPanel();
  updateFlattenUI();
  showToast(t('toast_deleted'));
}

function updatePropsPanel() {
  const el = S.selectedId != null ? getElement(S.selectedId) : null;
  if (!el) {
    els.propsPanel.hidden = true;
    return;
  }
  els.propsPanel.hidden = false;
  const showText = el.kind === 'text' || el.kind === 'date';
  const showSize = el.kind === 'text' || el.kind === 'date' || el.kind === 'check';
  const showWidth = el.kind === 'signature' || el.kind === 'initials';
  const showColor = el.kind === 'text' || el.kind === 'date' || el.kind === 'check';
  els.propTextRow.hidden = !showText;
  els.propSizeRow.hidden = !showSize;
  els.propWidthRow.hidden = !showWidth;
  els.propColorRow.hidden = !showColor;
  if (showText) els.propText.value = el.text || '';
  if (showSize) els.propSize.value = el.sizePt || (el.kind === 'check' ? 18 : 12);
  if (showWidth) {
    els.propWidth.min = '24';
    els.propWidth.max = String(Math.round(S.pages[el.pageIndex]?.dispWpt || 600));
    els.propWidth.value = String(Math.round(el.widthPt || 160));
    els.propWidthVal.textContent = `${Math.round(el.widthPt || 160)} pt`;
  }
  if (showColor) els.propColor.value = el.color || 'black';
  els.propNote.textContent = el.kind === 'redact' ? t('prop_redact_note') : ((el.kind === 'signature' || el.kind === 'initials') ? t('prop_sign_note') : t('prop_text_note'));
}

/* ---------------- Pointer interactions: dragging, resizing, placement ---------------- */

let dragState = null;

function onAnnPointerDown(ev) {
  if (S.activeTool) return;
  if (ev.target && ev.target.dataset && ev.target.dataset.handle) return;
  ev.stopPropagation();
  ev.preventDefault();
  const node = ev.currentTarget;
  const id = Number(node.dataset.id);
  const el = getElement(id);
  if (!el) return;
  select(id);
  const pi = S.pages[el.pageIndex];
  dragState = {
    mode: 'move', id, pi, node,
    startX: ev.clientX, startY: ev.clientY,
    origX: el.x, origY: el.y, origW: el.w, origH: el.h,
    snapshotBefore: snapshotJSON(), moved: false,
  };
  window.addEventListener('pointermove', onDragMove);
  window.addEventListener('pointerup', onDragEnd);
}

function onHandlePointerDown(ev) {
  if (S.activeTool) return;
  ev.stopPropagation();
  ev.preventDefault();
  const node = ev.currentTarget.closest('.ann');
  if (!node) return;
  const id = Number(node.dataset.id);
  const el = getElement(id);
  if (!el) return;
  select(id);
  const pi = S.pages[el.pageIndex];
  dragState = {
    mode: 'resize', id, pi,
    startX: ev.clientX, startY: ev.clientY,
    origX: el.x, origY: el.y, origW: el.w, origH: el.h,
    origSize: el.sizePt, origWidthPt: el.widthPt,
    snapshotBefore: snapshotJSON(), moved: false,
  };
  window.addEventListener('pointermove', onResizeMove);
  window.addEventListener('pointerup', onResizeEnd);
}

function onDragMove(ev) {
  if (!dragState || dragState.mode !== 'move') return;
  const el = getElement(dragState.id);
  if (!el) return;
  const pi = dragState.pi;
  const dx = (ev.clientX - dragState.startX) / pi.cssW;
  const dy = (ev.clientY - dragState.startY) / pi.cssH;
  if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001) dragState.moved = true;
  let wFrac = 0, hFrac = 0;
  if (el.kind === 'redact') { wFrac = el.w; hFrac = el.h; }
  else if (el.kind === 'signature' || el.kind === 'initials') { wFrac = el.widthPt / pi.dispWpt; hFrac = signatureHeightFrac(el, pi); }
  const nx = clamp(dragState.origX + dx, -0.02, Math.max(0.02, 1 - Math.max(wFrac, 0.02)));
  const ny = clamp(dragState.origY + dy, -0.02, Math.max(0.02, 1 - Math.max(hFrac, 0.02)));
  el.x = nx; el.y = ny;
  renderAnnotations();
}

function onDragEnd() {
  window.removeEventListener('pointermove', onDragMove);
  window.removeEventListener('pointerup', onDragEnd);
  if (!dragState) return;
  if (dragState.moved) pushHistorySnapshot(dragState.snapshotBefore);
  dragState = null;
}

function onResizeMove(ev) {
  if (!dragState || dragState.mode !== 'resize') return;
  const el = getElement(dragState.id);
  if (!el) return;
  const pi = dragState.pi;
  const dxFrac = (ev.clientX - dragState.startX) / pi.cssW;
  const dyFrac = (ev.clientY - dragState.startY) / pi.cssH;
  if (Math.abs(dxFrac) > 0.0005 || Math.abs(dyFrac) > 0.0005) dragState.moved = true;
  if (el.kind === 'text' || el.kind === 'date') {
    el.sizePt = Math.round(clamp(dragState.origSize + (dxFrac * pi.dispWpt) * 0.45 + (dyFrac * pi.dispHpt) * 0.2, 5, 96) * 10) / 10;
  } else if (el.kind === 'check') {
    el.sizePt = Math.round(clamp(dragState.origSize + ((dxFrac * pi.dispWpt) + (dyFrac * pi.dispHpt)) * 0.35, 8, 140) * 10) / 10;
  } else if (el.kind === 'signature' || el.kind === 'initials') {
    el.widthPt = Math.round(clamp(dragState.origWidthPt + dxFrac * pi.dispWpt, 24, pi.dispWpt * 0.95) * 10) / 10;
  } else if (el.kind === 'redact') {
    el.w = clamp(dragState.origW + dxFrac, 0.02, 1 - el.x);
    el.h = clamp(dragState.origH + dyFrac, 0.015, 1 - el.y);
  }
  renderAnnotations();
  updatePropsPanel();
}

function onResizeEnd() {
  window.removeEventListener('pointermove', onResizeMove);
  window.removeEventListener('pointerup', onResizeEnd);
  if (!dragState) return;
  if (dragState.moved) pushHistorySnapshot(dragState.snapshotBefore);
  dragState = null;
  updatePropsPanel();
}

/* ---------------- Page overlay: placing elements / redaction drag ---------------- */

let redactDraft = null;

function onOverlayPointerDown(ev, pi) {
  if (S.busy) return;
  if (!S.activeTool) { select(null); return; }
  ev.preventDefault();
  const rect = pi.overlay.getBoundingClientRect();
  const fx = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
  const fy = clamp((ev.clientY - rect.top) / rect.height, 0, 1);

  if (S.activeTool === 'redact') {
    redactDraft = {
      pi, rect, startX: ev.clientX, startY: ev.clientY, startFx: fx, startFy: fy, node: null,
      snapshotBefore: snapshotJSON(),
    };
    redactDraft.node = document.createElement('div');
    redactDraft.node.className = 'ann ann-redact';
    redactDraft.node.dataset.tag = t('ann_redact_tag');
    redactDraft.node.style.left = `${fx * 100}%`;
    redactDraft.node.style.top = `${fy * 100}%`;
    redactDraft.node.style.width = '0%';
    redactDraft.node.style.height = '0%';
    pi.overlay.appendChild(redactDraft.node);
    window.addEventListener('pointermove', onRedactMove);
    window.addEventListener('pointerup', onRedactEnd);
    return;
  }

  if (S.activeTool === 'signature' || S.activeTool === 'initials') {
    if (!S.pendingSig) { openSigModal(S.activeTool); return; }
    placeSignature(S.pendingSig, pi.index, fx, fy);
    return;
  }

  if (S.activeTool === 'text' || S.activeTool === 'date') {
    const snap = snapshotJSON();
    const isDate = S.activeTool === 'date';
    const el = {
      id: newId(), kind: isDate ? 'date' : 'text', pageIndex: pi.index,
      x: clamp(fx, 0, 0.9), y: clamp(fy, 0, 0.94),
      text: isDate ? formatToday(S.lang) : t('ann_text_default'),
      sizePt: 12, color: 'black',
    };
    S.elements.push(el);
    pushHistorySnapshot(snap);
    disarmTool();
    renderAnnotations(); renderAnnList(); updateFlattenUI();
    select(el.id);
    if (!isDate) {
      // The element was just placed with a default label; typing its content right away
      // belongs to the same undo step as placing it.
      S.skipEditSnapshot = true;
      els.propText.focus();
      els.propText.select();
    }
    return;
  }

  if (S.activeTool === 'check') {
    const snap = snapshotJSON();
    const piX = pi.dispWpt, piY = pi.dispHpt;
    const sizePt = 20;
    const el = {
      id: newId(), kind: 'check', pageIndex: pi.index,
      x: clamp(fx - (sizePt * 0.5) / piX, 0, 0.98), y: clamp(fy - (sizePt * 0.5) / piY, 0, 0.98),
      sizePt, color: 'black',
    };
    S.elements.push(el);
    pushHistorySnapshot(snap);
    disarmTool();
    renderAnnotations(); renderAnnList(); updateFlattenUI();
    select(el.id);
    return;
  }
}

function onRedactMove(ev) {
  if (!redactDraft) return;
  const { rect } = redactDraft;
  const fx = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
  const fy = clamp((ev.clientY - rect.top) / rect.height, 0, 1);
  const x = Math.min(redactDraft.startFx, fx);
  const y = Math.min(redactDraft.startFy, fy);
  const w = Math.abs(fx - redactDraft.startFx);
  const h = Math.abs(fy - redactDraft.startFy);
  redactDraft.last = { x, y, w, h };
  redactDraft.node.style.left = `${x * 100}%`;
  redactDraft.node.style.top = `${y * 100}%`;
  redactDraft.node.style.width = `${w * 100}%`;
  redactDraft.node.style.height = `${h * 100}%`;
}

function onRedactEnd() {
  window.removeEventListener('pointermove', onRedactMove);
  window.removeEventListener('pointerup', onRedactEnd);
  if (!redactDraft) return;
  const d = redactDraft; redactDraft = null;
  if (d.node && d.node.parentNode) d.node.remove();
  const last = d.last;
  if (!last || last.w < 0.015 || last.h < 0.008) return; // ignore tiny accidental drags
  const el = {
    id: newId(), kind: 'redact', pageIndex: d.pi.index,
    x: last.x, y: last.y, w: last.w, h: last.h,
  };
  S.elements.push(el);
  pushHistorySnapshot(d.snapshotBefore);
  disarmTool();
  renderAnnotations(); renderAnnList(); updateFlattenUI();
  select(el.id);
  showToast(t('toast_redact_added'));
  track('redaction_applied', { page: el.pageIndex + 1, dpi: S.dpi });
}

function placeSignature(sig, pageIndex, fx, fy) {
  const pi = S.pages[pageIndex];
  if (!pi) return;
  const snap = snapshotJSON();
  const defaultWidth = sig.kind === 'initials' ? 70 : 170;
  const widthPt = clamp(defaultWidth, 24, pi.dispWpt * 0.9);
  const widthFrac = widthPt / pi.dispWpt;
  const heightFrac = (widthFrac * pi.cssW / (sig.aspect || 2.5)) / pi.cssH;
  const el = {
    id: newId(), kind: sig.kind === 'initials' ? 'initials' : 'signature', pageIndex,
    x: clamp(fx - widthFrac / 2, 0, Math.max(0, 1 - widthFrac)),
    y: clamp(fy - heightFrac / 2, 0, Math.max(0, 1 - heightFrac)),
    widthPt, aspect: sig.aspect || 2.5, dataUrl: sig.dataUrl,
  };
  S.elements.push(el);
  if (sig.remember) saveSignatureIfAllowed(sig);
  pushHistorySnapshot(snap);
  disarmTool();
  renderAnnotations(); renderAnnList(); updateFlattenUI();
  select(el.id);
  track('signature_placed', { kind: el.kind, page: pageIndex + 1, pro: !!pro.active });
}

/* ====================================================================== */
/*  Toolbar / tools                                                       */
/* ====================================================================== */

const TOOLS = ['text', 'check', 'date', 'signature', 'initials', 'redact'];

function disarmTool() {
  S.activeTool = null;
  S.pendingSig = null;
  updateToolButtons();
  updateHint();
}

function setTool(tool) {
  if (!S.pdfjsDoc || S.busy) return;
  if (S.activeTool === tool) { disarmTool(); return; }
  if (tool === 'signature' || tool === 'initials') {
    S.activeTool = tool;
    S.sigForBatch = false;
    updateToolButtons();
    openSigModal(tool === 'initials' ? 'initials' : 'signature');
    return;
  }
  S.activeTool = tool;
  S.pendingSig = null;
  S.pendingSigField = null;
  updateToolButtons();
  updateHint();
}

function updateToolButtons() {
  const map = { text: 'toolText', check: 'toolCheck', date: 'toolDate', signature: 'toolSignature', initials: 'toolInitials', redact: 'toolRedact' };
  for (const [tool, id] of Object.entries(map)) {
    const btn = els[id];
    if (!btn) continue;
    btn.classList.toggle('active', S.activeTool === tool);
    btn.setAttribute('aria-pressed', S.activeTool === tool ? 'true' : 'false');
  }
  const toolActive = !!S.activeTool;
  for (const pi of S.pages) pi.overlay.classList.toggle('tool-active', toolActive);
}

function updateHint() {
  if (!els.hintBar) return;
  const tool = S.activeTool;
  if (!tool) { els.hintBar.hidden = true; return; }
  const key = tool === 'text' ? 'hint_text' : tool === 'check' ? 'hint_check' : tool === 'date' ? 'hint_date'
    : tool === 'signature' ? 'hint_signature' : tool === 'initials' ? 'hint_initials' : 'hint_redact';
  els.hintText.textContent = `${t(key)} ${t('hint_escape')}`;
  els.hintBar.classList.toggle('redact', tool === 'redact');
  els.hintBar.hidden = false;
}

function updateFlattenUI() {
  if (!els.flattenToggle) return;
  const hasRedactions = S.elements.some(e => e.kind === 'redact');
  els.flattenToggle.disabled = hasRedactions;
  els.flattenToggle.checked = S.flatten || hasRedactions;
  if (els.flattenNote) els.flattenNote.hidden = !hasRedactions;
}

/* ====================================================================== */
/*  Property panel events                                                 */
/* ====================================================================== */

function captureEditSnapshot() {
  if (S.skipEditSnapshot) { S.skipEditSnapshot = false; return; }
  if (!S.editSnapshot) S.editSnapshot = snapshotJSON();
}

function commitEditSnapshot() {
  if (S.editSnapshot) {
    pushHistorySnapshot(S.editSnapshot);
    S.editSnapshot = null;
  }
}

function onPropTextInput() {
  const el = S.selectedId != null ? getElement(S.selectedId) : null;
  if (!el || (el.kind !== 'text' && el.kind !== 'date')) return;
  el.text = els.propText.value;
  renderAnnotations();
  renderAnnList();
}

function onPropSizeInput() {
  const el = S.selectedId != null ? getElement(S.selectedId) : null;
  if (!el) return;
  const v = clamp(Number(els.propSize.value) || 12, 5, 140);
  el.sizePt = v;
  renderAnnotations();
}

function onPropWidthInput() {
  const el = S.selectedId != null ? getElement(S.selectedId) : null;
  if (!el || (el.kind !== 'signature' && el.kind !== 'initials')) return;
  const v = clamp(Number(els.propWidth.value) || 100, 24, S.pages[el.pageIndex]?.dispWpt || 600);
  el.widthPt = v;
  els.propWidthVal.textContent = `${Math.round(v)} pt`;
  renderAnnotations();
}

function onPropColorInput() {
  const el = S.selectedId != null ? getElement(S.selectedId) : null;
  if (!el) return;
  el.color = els.propColor.value;
  renderAnnotations();
}

/* ====================================================================== */
/*  Web fonts & signature modal                                           */
/* ====================================================================== */

async function ensureWebFont(kind) {
  const def = FONT_URLS[kind];
  if (!def) return null;
  if (S.webfonts[kind]) return S.webfonts[kind];
  try {
    const face = new FontFace(def.family, `url("${def.url}")`);
    await face.load();
    document.fonts.add(face);
    S.webfonts[kind] = def.family;
    return def.family;
  } catch (err) {
    console.warn('webfont load failed', kind, err);
    return null;
  }
}

function applySigModalI18n() {
  if (!els.sigModal) return;
  const isInitials = S.sigMode === 'initials';
  els.sigTitle.textContent = t(isInitials ? 'sig_title_initials' : 'sig_title_signature');
  els.sigTabDraw.textContent = t('sig_tab_draw');
  els.sigTabType.textContent = t('sig_tab_type');
  els.sigClear.textContent = t('sig_clear');
  els.sigCancel.textContent = t('sig_cancel');
  els.sigUse.textContent = t(isInitials ? 'sig_use_initials' : 'sig_use_signature');
  els.sigDrawHint.textContent = t(isInitials ? 'sig_draw_hint_initials' : 'sig_draw_hint');
  if (els.sigNameInput) els.sigNameInput.placeholder = t('sig_name_ph');
  if (els.sigInitialsInput) els.sigInitialsInput.placeholder = t('sig_initials_ph');
  const labels = $$('[data-sig-label]', els.sigModal);
  labels.forEach(l => {
    const k = l.dataset.sigLabel;
    if (k === 'name') l.textContent = t('sig_name_label');
    if (k === 'initials') l.textContent = t('sig_initials_label');
    if (k === 'style') l.textContent = t('sig_style_label');
  });
  const sel = els.sigFontSelect;
  if (sel && sel.options.length >= 2) {
    sel.options[0].textContent = t('sig_style_cursive');
    sel.options[1].textContent = t('sig_style_pen');
  }
  const remLabel = $('[data-sig-remember-label]', els.sigModal);
  if (remLabel) remLabel.textContent = t('sig_remember');
  const savedTitle = $('[data-sig-saved-label]', els.sigModal);
  if (savedTitle) savedTitle.textContent = t('sig_saved');
  els.sigInitialsRow.hidden = !isInitials;
}

function openSigModal(mode) {
  S.sigMode = mode === 'initials' ? 'initials' : 'signature';
  S.sigTab = 'draw';
  S.sigInitialsTouched = false;
  S.sigStrokes = [];
  S.sigDrawing = null;
  els.sigModal.hidden = false;
  els.sigDrawError.hidden = true;
  els.sigNameInput.value = '';
  els.sigInitialsInput.value = '';
  els.sigRemember.checked = false;
  els.sigFontSelect.value = 'greatvibes';
  applySigModalI18n();
  setSigTab('draw');
  renderSavedSignatures();
  requestAnimationFrame(() => setupSigPad());
  applySigModalI18n();
}

function closeSigModal() {
  if (els.sigModal) els.sigModal.hidden = true;
  S.sigForBatch = false;
  S.pendingSigField = null;
  if (S.activeTool === 'signature' || S.activeTool === 'initials') {
    // toolbar armed but modal canceled → disarm
    if (!S.pendingSig) disarmTool();
  }
  updateToolButtons();
}

function setSigTab(tab) {
  S.sigTab = tab === 'type' ? 'type' : 'draw';
  els.sigTabDraw.classList.toggle('active', S.sigTab === 'draw');
  els.sigTabType.classList.toggle('active', S.sigTab === 'type');
  els.sigPaneDraw.hidden = S.sigTab !== 'draw';
  els.sigPaneType.hidden = S.sigTab !== 'type';
  els.sigDrawError.hidden = true;
  if (S.sigTab === 'type') {
    refreshTypePreview();
    setTimeout(() => { if (S.sigMode !== 'initials') els.sigNameInput.focus(); }, 30);
  } else {
    requestAnimationFrame(() => setupSigPad());
  }
}

function sigPadSize() {
  const cssW = els.sigPad.clientWidth || 520;
  const cssH = els.sigPad.clientHeight || 190;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  return { cssW, cssH, dpr };
}

function setupSigPad() {
  if (S.sigTab !== 'draw' || els.sigModal.hidden) return;
  const { cssW, cssH, dpr } = sigPadSize();
  const canvas = els.sigPad;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  redrawSigPad(canvas);
}

function redrawSigPad(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // baseline guide
  ctx.strokeStyle = 'rgba(99,102,241,0.28)';
  ctx.lineWidth = Math.max(1, canvas.height * 0.006);
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(canvas.width * 0.06, canvas.height * 0.74);
  ctx.lineTo(canvas.width * 0.94, canvas.height * 0.74);
  ctx.stroke();
  ctx.setLineDash([]);
  // strokes
  for (const stroke of S.sigStrokes) {
    drawStroke(ctx, stroke.points, stroke.width, '#0b1220');
  }
}

function drawStroke(ctx, points, width, color) {
  if (!points.length) return;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, width / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i++) {
    const mx = (points[i].x + points[i + 1].x) / 2;
    const my = (points[i].y + points[i + 1].y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, mx, my);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

function sigPadPointerPos(ev) {
  const canvas = els.sigPad;
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((ev.clientX - rect.left) / rect.width) * canvas.width,
    y: ((ev.clientY - rect.top) / rect.height) * canvas.height,
  };
}

function onSigPadDown(ev) {
  if (S.sigTab !== 'draw') return;
  ev.preventDefault();
  const canvas = els.sigPad;
  try { canvas.setPointerCapture(ev.pointerId); } catch (_) { /* ignore */ }
  const p = sigPadPointerPos(ev);
  const lineWidth = Math.max(2.5, canvas.height * 0.016);
  const stroke = { points: [p], width: lineWidth };
  S.sigStrokes.push(stroke);
  S.sigDrawing = stroke;
  redrawSigPad(canvas);
}

function onSigPadMove(ev) {
  if (!S.sigDrawing) return;
  ev.preventDefault();
  const p = sigPadPointerPos(ev);
  S.sigDrawing.points.push(p);
  redrawSigPad(els.sigPad);
}

function onSigPadUp(ev) {
  if (!S.sigDrawing) return;
  S.sigDrawing = null;
  try { els.sigPad.releasePointerCapture(ev.pointerId); } catch (_) { /* ignore */ }
}

function clearSigPad() {
  S.sigStrokes = [];
  S.sigDrawing = null;
  els.sigDrawError.hidden = true;
  redrawSigPad(els.sigPad);
}

function deriveInitials(name) {
  const s = String(name || '').trim();
  if (!s) return '';
  const parts = s.split(/\s+/).filter(Boolean);
  if (parts.length > 1) return parts.map(p => Array.from(p)[0]).join('').toUpperCase().slice(0, 4);
  const chars = Array.from(s);
  if (/^[A-Za-z]+$/.test(s)) return (chars.length <= 3 ? s : chars[0]).toUpperCase();
  if (/^[\uAC00-\uD7A3]+$/.test(s)) return chars.length <= 2 ? s : chars[0] + chars[chars.length - 1];
  return chars.slice(0, 2).join('').toUpperCase();
}

function sigFontFor(text) {
  const chosen = els.sigFontSelect.value === 'nanumpen' ? 'nanumpen' : 'greatvibes';
  if (chosen === 'greatvibes' && hasNonLatin(text)) return 'nanumpen';
  return chosen;
}

async function refreshTypePreview() {
  const canvas = els.sigTypePreview;
  if (!canvas || els.sigPaneType.hidden) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = canvas.clientWidth || 480, cssH = canvas.clientHeight || 110;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let text = S.sigMode === 'initials' ? els.sigInitialsInput.value : els.sigNameInput.value;
  text = (text || '').trim();
  if (!text) {
    if (S.sigMode === 'initials') text = '';
  }
  if (!text) return;
  const kind = sigFontFor(text);
  const family = await ensureWebFont(kind);
  if (!family) return;
  try { await document.fonts.load(`${Math.round(canvas.height * 0.5)}px "${family}"`, text); } catch (_) { /* ignore */ }
  ctx.fillStyle = '#0b1220';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = Math.min(canvas.height * 0.62, (canvas.width * 0.86) / Math.max(1, text.length * 0.52));
  ctx.font = `${fontSize}px "${family}", cursive`;
  ctx.fillText(text, canvas.width / 2, canvas.height * 0.52);
}

function onSigNameInput() {
  const name = els.sigNameInput.value;
  if (S.sigMode === 'initials' && !S.sigInitialsTouched) {
    els.sigInitialsInput.value = deriveInitials(name);
  }
  if (hasNonLatin(name)) els.sigFontSelect.value = 'nanumpen';
  refreshTypePreview();
}

async function renderTypedSignaturePNG(text, kind) {
  const family = await ensureWebFont(kind);
  if (!family) throw new Error('font');
  const fontSize = 150;
  try { await document.fonts.load(`${fontSize}px "${family}"`, text); } catch (_) { /* ignore */ }
  const probe = document.createElement('canvas');
  const pctx = probe.getContext('2d');
  pctx.font = `${fontSize}px "${family}", cursive`;
  const metrics = pctx.measureText(text);
  const textW = Math.max(1, metrics.width);
  const pad = Math.round(fontSize * 0.22);
  const w = Math.ceil(textW + pad * 2);
  const h = Math.ceil(fontSize * 1.5 + pad * 2);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.font = `${fontSize}px "${family}", cursive`;
  ctx.fillStyle = '#0b1220';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, pad, pad + fontSize * 1.05);
  return trimCanvasToPNG(canvas);
}

function trimCanvasToPNG(canvas, alphaThreshold = 12) {
  const ctx = canvas.getContext('2d');
  const { width: W, height: H } = canvas;
  const data = ctx.getImageData(0, 0, W, H).data;
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * 4 + 3] > alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  const pad = Math.round(Math.min(W, H) * 0.02) + 4;
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(W - 1, maxX + pad); maxY = Math.min(H - 1, maxY + pad);
  const cw = maxX - minX + 1, ch = maxY - minY + 1;
  const out = document.createElement('canvas');
  out.width = cw; out.height = ch;
  const octx = out.getContext('2d');
  octx.drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch);
  return { dataUrl: out.toDataURL('image/png'), aspect: cw / ch };
}

function sigFromDrawPad() {
  const canvas = els.sigPad;
  // find ink bbox from strokes
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let total = 0;
  for (const s of S.sigStrokes) {
    const r = s.width / 2;
    if (s.points.length === 1) total += 1;
    for (const p of s.points) {
      minX = Math.min(minX, p.x - r); minY = Math.min(minY, p.y - r);
      maxX = Math.max(maxX, p.x + r); maxY = Math.max(maxY, p.y + r);
      total += 1;
    }
  }
  if (!isFinite(minX) || total < 3 || (maxX - minX) < 6 || (maxY - minY) < 4) return null;
  const pad = Math.round(canvas.height * 0.05) + 6;
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(canvas.width - 1, maxX + pad); maxY = Math.min(canvas.height - 1, maxY + pad);
  const cw = Math.max(1, Math.ceil(maxX - minX + 1)), ch = Math.max(1, Math.ceil(maxY - minY + 1));
  const out = document.createElement('canvas');
  out.width = cw; out.height = ch;
  const ctx = out.getContext('2d');
  for (const s of S.sigStrokes) {
    const pts = s.points.map(p => ({ x: p.x - minX, y: p.y - minY }));
    drawStroke(ctx, pts, s.width, '#0b1220');
  }
  return { dataUrl: out.toDataURL('image/png'), aspect: cw / ch };
}

async function onSigUse() {
  els.sigDrawError.hidden = true;
  let sig = null;
  if (S.sigTab === 'draw') {
    sig = sigFromDrawPad();
    if (!sig) { els.sigDrawError.textContent = t('sig_draw_error'); els.sigDrawError.hidden = false; return; }
  } else {
    const text = (S.sigMode === 'initials' ? els.sigInitialsInput.value : els.sigNameInput.value).trim();
    if (!text) { els.sigDrawError.textContent = t('sig_type_error'); els.sigDrawError.hidden = false; return; }
    try {
      sig = await renderTypedSignaturePNG(text, sigFontFor(text));
    } catch (err) {
      console.warn(err);
      els.sigDrawError.textContent = t('sig_type_error');
      els.sigDrawError.hidden = false;
      return;
    }
    if (!sig) { els.sigDrawError.textContent = t('sig_type_error'); els.sigDrawError.hidden = false; return; }
  }
  sig.kind = S.sigMode;
  sig.remember = !!els.sigRemember.checked;
  if (S.sigForBatch) {
    // Signature created from the Batch panel: keep it in the device slots and select it for the queue.
    S.sigForBatch = false;
    if (!S.savedSigs.some(s => s.dataUrl === sig.dataUrl)) {
      S.savedSigs.push({ dataUrl: sig.dataUrl, aspect: sig.aspect, kind: sig.kind });
      persistSavedSignatures();
    }
    batch.sig = { dataUrl: sig.dataUrl, aspect: sig.aspect, kind: sig.kind };
    batch.sigChosen = true;
    els.sigModal.hidden = true;
    if (S.sigTab === 'draw') clearSigPad();
    els.sigNameInput.value = '';
    els.sigInitialsInput.value = '';
    renderBatchUI();
    showToast(t('batch_sig_selected'));
    return;
  }
  S.pendingSig = sig;
  const sigField = S.pendingSigField;
  els.sigModal.hidden = true;
  if (sigField) {
    S.pendingSigField = null;
    const pi = S.pages[sigField.pageIndex];
    const d = pdfRectToDisplayFrac(pi, sigField.rect);
    // place inside the signature widget rect (use full widget width, clamped)
    const snap = snapshotJSON();
    const widthPt = Math.max(24, d.fw * pi.dispWpt);
    const el = {
      id: newId(), kind: S.sigMode === 'initials' ? 'initials' : 'signature', pageIndex: sigField.pageIndex,
      x: d.fx, y: clamp(d.fy + d.fh - (widthPt / sig.aspect) / pi.dispHpt, d.fy - 0.05, d.fy + d.fh),
      widthPt, aspect: sig.aspect, dataUrl: sig.dataUrl,
    };
    // vertically centre within the field when it fits
    const hFrac = ((widthPt / pi.dispWpt) * pi.cssW / sig.aspect) / pi.cssH;
    if (hFrac <= d.fh) el.y = clamp(d.fy + (d.fh - hFrac) / 2, 0, 1);
    S.elements.push(el);
    if (sig.remember) saveSignatureIfAllowed(sig);
    pushHistorySnapshot(snap);
    S.activeTool = null;
    S.pendingSig = null;
    updateToolButtons(); updateHint();
    renderAnnotations(); renderAnnList(); updateFlattenUI();
    select(el.id);
    track('signature_placed', { kind: el.kind, page: sigField.pageIndex + 1, pro: !!pro.active });
    return;
  }
  // arm placement tool
  S.activeTool = S.sigMode;
  updateToolButtons();
  updateHint();
  showToast(t('toast_sig_ready', { what: t(S.sigMode === 'initials' ? 'ann_type_initials' : 'ann_type_signature') }));
  if (S.sigTab === 'draw') clearSigPad();
  els.sigNameInput.value = '';
  els.sigInitialsInput.value = '';
}

function useSavedSignature(sig) {
  S.pendingSig = { dataUrl: sig.dataUrl, aspect: sig.aspect, kind: S.sigMode, remember: false };
  els.sigModal.hidden = true;
  const sigField = S.pendingSigField;
  if (sigField) {
    S.pendingSigField = null;
    const pi = S.pages[sigField.pageIndex];
    const d = pdfRectToDisplayFrac(pi, sigField.rect);
    const snap = snapshotJSON();
    const widthPt = Math.max(24, d.fw * pi.dispWpt);
    const hFrac = ((widthPt / pi.dispWpt) * pi.cssW / sig.aspect) / pi.cssH;
    const el = {
      id: newId(), kind: S.sigMode === 'initials' ? 'initials' : 'signature', pageIndex: sigField.pageIndex,
      x: d.fx, y: clamp(d.fy + (d.fh - hFrac) / 2, 0, 1), widthPt, aspect: sig.aspect, dataUrl: sig.dataUrl,
    };
    S.elements.push(el);
    pushHistorySnapshot(snap);
    S.activeTool = null;
    S.pendingSig = null;
    updateToolButtons(); updateHint();
    renderAnnotations(); renderAnnList(); updateFlattenUI();
    select(el.id);
    return;
  }
  S.activeTool = S.sigMode;
  updateToolButtons();
  updateHint();
  showToast(t('toast_sig_ready', { what: t(S.sigMode === 'initials' ? 'ann_type_initials' : 'ann_type_signature') }));
}

function persistSavedSignatures() {
  try { localStorage.setItem('signlane_signatures', JSON.stringify(S.savedSigs)); } catch (_) { /* ignore */ }
}

function loadSavedSignatures() {
  try {
    const raw = localStorage.getItem('signlane_signatures');
    if (!raw) return;
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) S.savedSigs = arr.filter(x => x && typeof x.dataUrl === 'string');
  } catch (_) { S.savedSigs = []; }
}

function renderSavedSignatures() {
  if (!els.sigSavedWrap) return;
  if (!S.savedSigs.length) { els.sigSavedWrap.hidden = true; els.sigSavedList.innerHTML = ''; return; }
  els.sigSavedWrap.hidden = false;
  els.sigSavedList.innerHTML = '';
  S.savedSigs.forEach((sig, idx) => {
    const wrap = document.createElement('div');
    wrap.className = 'saved-sig';
    const img = document.createElement('img');
    img.src = sig.dataUrl; img.alt = 'Saved signature';
    wrap.appendChild(img);
    wrap.addEventListener('click', (ev) => {
      if (ev.target.tagName === 'BUTTON') return;
      useSavedSignature(sig);
    });
    const del = document.createElement('button');
    del.type = 'button'; del.textContent = '✕'; del.setAttribute('aria-label', t('ann_remove'));
    del.addEventListener('click', (ev) => {
      ev.stopPropagation();
      S.savedSigs.splice(idx, 1);
      if (S.savedSigs.length) persistSavedSignatures();
      else { try { localStorage.removeItem('signlane_signatures'); } catch (_) { /* ignore */ } }
      renderSavedSignatures();
    });
    wrap.appendChild(del);
    els.sigSavedList.appendChild(wrap);
  });
}

/* ====================================================================== */
/*  Pro license (Gumroad) + feature gates                                 */
/* ====================================================================== */

function maskKey(key) {
  const k = String(key || '');
  if (k.length <= 8) return '••••';
  return `${k.slice(0, 4)}…${k.slice(-4)}`;
}

function saveSignatureIfAllowed(sig) {
  if (!sig || !sig.remember) return { saved: false, gated: false };
  const exists = S.savedSigs.some(s => s.dataUrl === sig.dataUrl);
  if (exists) return { saved: true, gated: false };
  if (!pro.active && S.savedSigs.length >= FREE_SAVED_SIG_LIMIT) {
    track('pro_gate_click', { feature: 'saved_signatures' });
    showToast(t('pro_gate_sig'));
    openProModal('saved_signatures', t('pro_gate_sig'));
    return { saved: false, gated: true };
  }
  S.savedSigs.push({ dataUrl: sig.dataUrl, aspect: sig.aspect, kind: sig.kind });
  persistSavedSignatures();
  track('signature_saved', { count: S.savedSigs.length, pro: !!pro.active });
  return { saved: true, gated: false };
}

function readStoredLicense() {
  try {
    const raw = localStorage.getItem(PRO_STORAGE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (d && typeof d.key === 'string' && d.key && d.productId === GUMROAD_PRODUCT_ID) return d;
  } catch (_) { /* corrupt or blocked storage */ }
  return null;
}

function persistLicense() {
  try {
    localStorage.setItem(PRO_STORAGE_KEY, JSON.stringify({
      key: pro.key, productId: GUMROAD_PRODUCT_ID, email: pro.email || '',
      activatedAt: pro.activatedAt, checkedAt: pro.checkedAt,
    }));
  } catch (_) { /* private mode — Pro stays active for this tab only */ }
}

async function verifyLicenseWithGumroad(key) {
  const body = new URLSearchParams();
  body.set('product_id', GUMROAD_PRODUCT_ID);
  body.set('license_key', key);
  body.set('increment_uses_count', 'false');
  const res = await fetch(GUMROAD_VERIFY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  let data = null;
  try { data = await res.json(); } catch (_) { data = null; }
  return { status: res.status, data };
}

function licensePurchaseProblem(p) {
  if (!p) return null;
  if (p.refunded) return t('pro_err_refunded');
  if (p.chargebacked) return t('pro_err_chargeback');
  if (p.disputed) return t('pro_err_disputed');
  if (p.product_id && p.product_id !== GUMROAD_PRODUCT_ID) return t('pro_err_other_product');
  return null;
}

function setLicenseStatus(message, kind) {
  if (!els.licenseStatus) return;
  els.licenseStatus.textContent = message || '';
  els.licenseStatus.className = 'license-status' + (kind ? ' is-' + kind : '');
}

function applyProState() {
  const on = !!pro.active;
  document.body.classList.toggle('pro-active', on);
  const opt300 = els.dpiSelect ? els.dpiSelect.querySelector('option[value="300"]') : null;
  if (opt300) opt300.textContent = on ? '300 DPI' : t('dpi_300_pro');
  if (!on && S.dpi === 300) {
    S.dpi = 200;
    if (els.dpiSelect) els.dpiSelect.value = '200';
  }
  if (els.proState) {
    els.proState.textContent = on ? t('pro_state_active', { key: maskKey(pro.key) }) : t('pro_state_free');
    els.proState.classList.toggle('is-active', on);
  }
  if (els.proActivateBtn) els.proActivateBtn.textContent = on ? t('pro_btn_manage') : t('pro_activate_btn');
  if (els.modalActivate) els.modalActivate.hidden = on;
  if (els.modalActive) els.modalActive.hidden = !on;
  if (els.modalActiveKey) {
    els.modalActiveKey.textContent = on
      ? `License: ${maskKey(pro.key)}${pro.email ? ' · ' + pro.email : ''}${pro.activatedAt ? ' · activated ' + new Date(pro.activatedAt).toLocaleDateString() : ''}`
      : '';
  }
  if (els.sigLimitNote) els.sigLimitNote.textContent = on ? t('sig_limit_pro') : t('sig_limit_free');
  renderBatchUI();
}

async function activateLicense(rawKey) {
  const key = String(rawKey || '').trim();
  if (!key) { setLicenseStatus(t('pro_err_empty'), 'error'); return; }
  if (key.length < 8) { setLicenseStatus(t('pro_err_short'), 'error'); return; }
  setLicenseStatus(t('pro_verifying'), 'pending');
  if (els.btnActivate) els.btnActivate.disabled = true;
  try {
    const { data } = await verifyLicenseWithGumroad(key);
    if (data && data.success === true) {
      const p = data.purchase || {};
      const problem = licensePurchaseProblem(p);
      if (problem) {
        setLicenseStatus(problem, 'error');
        track('pro_activate', { result: 'inactive' });
        return;
      }
      const now = Date.now();
      pro = { active: true, key, email: p.email || '', activatedAt: now, checkedAt: now };
      persistLicense();
      applyProState();
      setLicenseStatus(t('pro_ok_activated'), 'success');
      showToast(t('pro_toast_activated'));
      track('pro_activate', { result: 'success' });
      if (els.licenseKeyInput) els.licenseKeyInput.value = '';
    } else {
      setLicenseStatus(t('pro_err_invalid'), 'error');
      track('pro_activate', { result: 'invalid' });
    }
  } catch (_) {
    setLicenseStatus(t('pro_err_network'), 'error');
    track('pro_activate', { result: 'error' });
  } finally {
    if (els.btnActivate) els.btnActivate.disabled = false;
  }
}

function deactivatePro(silent) {
  pro = { active: false, key: '', email: '', activatedAt: 0, checkedAt: 0 };
  try { localStorage.removeItem(PRO_STORAGE_KEY); } catch (_) { /* ignore */ }
  applyProState();
  setLicenseStatus('', '');
  if (!silent) {
    showToast(t('pro_toast_deactivated'));
    track('pro_deactivate', {});
  }
}

async function revalidateLicense() {
  if (!pro.active || revalidatedThisLoad) return;
  revalidatedThisLoad = true;
  try {
    const { data } = await verifyLicenseWithGumroad(pro.key);
    if (data && data.success === true) {
      const problem = licensePurchaseProblem(data.purchase || {});
      if (problem) { deactivatePro(true); showToast(problem); return; }
      pro.checkedAt = Date.now();
      persistLicense();
    } else if (data && data.success === false) {
      deactivatePro(true);
      showToast(t('pro_revalidate_invalid'));
    }
  } catch (_) { /* offline — keep the locally verified license */ }
}

function initPro() {
  const stored = readStoredLicense();
  if (stored) {
    pro = { active: true, key: stored.key, email: stored.email || '', activatedAt: stored.activatedAt || 0, checkedAt: stored.checkedAt || 0 };
  }
  applyProState();
  if (pro.active && Date.now() - (pro.checkedAt || 0) > PRO_RECHECK_MS) revalidateLicense();
}

function openProModal(source, gateMsg) {
  if (!els.proModal) return;
  els.proModal.hidden = false;
  if (els.proGateNote) {
    if (gateMsg) { els.proGateNote.textContent = gateMsg; els.proGateNote.hidden = false; }
    else { els.proGateNote.textContent = ''; els.proGateNote.hidden = true; }
  }
  setLicenseStatus('', '');
  applyProState();
  if (!pro.active && els.licenseKeyInput) setTimeout(() => { try { els.licenseKeyInput.focus(); } catch (_) { /* noop */ } }, 60);
}

function closeProModal() {
  if (els.proModal) els.proModal.hidden = true;
}

/* ====================================================================== */
/*  Pro: batch queue (multiple PDFs → one ZIP)                            */
/* ====================================================================== */

function openBatchPanel(source) {
  if (!els.batchPanel) return;
  if (!pro.active) {
    track('pro_gate_click', { feature: 'batch' });
    openProModal(source || 'batch', t('batch_locked_d'));
    return;
  }
  if (!batch.sigChosen && S.savedSigs.length) { batch.sig = S.savedSigs[0]; batch.sigChosen = true; }
  els.batchPanel.hidden = false;
  els.dropzone.hidden = true;
  els.workspace.hidden = true;
  renderBatchUI();
  track('batch_open', { files: batch.items.length });
}

function closeBatchPanel() {
  if (!els.batchPanel) return;
  els.batchPanel.hidden = true;
  if (S.bytes) els.workspace.hidden = false;
  else els.dropzone.hidden = false;
}

function renderBatchSigs() {
  const list = els.batchSigList;
  if (!list) return;
  list.innerHTML = '';
  const makeChip = (label, sig, selected) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'batch-sig-chip' + (selected ? ' is-selected' : '');
    btn.dataset.batchSig = sig ? 'saved' : 'none';
    btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
    if (sig) {
      const img = document.createElement('img');
      img.src = sig.dataUrl; img.alt = label;
      btn.appendChild(img);
    } else {
      const span = document.createElement('span');
      span.textContent = label;
      btn.appendChild(span);
    }
    btn.addEventListener('click', () => {
      batch.sig = sig ? { dataUrl: sig.dataUrl, aspect: sig.aspect, kind: sig.kind } : null;
      batch.sigChosen = true;
      renderBatchUI();
    });
    return btn;
  };
  const noneSelected = batch.sigChosen && !batch.sig;
  list.appendChild(makeChip(t('batch_sig_none'), null, noneSelected));
  S.savedSigs.forEach((sig, idx) => {
    const selected = !!batch.sig && batch.sig.dataUrl === sig.dataUrl;
    list.appendChild(makeChip(`Signature ${idx + 1}`, sig, selected));
  });
  if (els.batchSigHint) {
    els.batchSigHint.textContent = (!S.savedSigs.length && !batch.sig) ? t('batch_sig_no_saved') : t('batch_sig_for_batch');
  }
}

function renderBatchList() {
  const list = els.batchList;
  if (!list) return;
  list.innerHTML = '';
  if (els.batchCount) els.batchCount.textContent = batch.items.length ? `${batch.items.length}` : '';
  if (!batch.items.length) {
    const p = document.createElement('p');
    p.className = 'panel-empty';
    p.textContent = t('batch_empty');
    list.appendChild(p);
    return;
  }
  batch.items.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'batch-item' + (item.status === 'done' ? ' is-done' : item.status === 'error' ? ' is-error' : '');
    row.dataset.batchId = String(item.id);
    const name = document.createElement('span');
    name.className = 'batch-item-name';
    name.textContent = item.name;
    const size = document.createElement('span');
    size.className = 'batch-item-size';
    size.textContent = formatBytes(item.size);
    const status = document.createElement('span');
    status.className = 'batch-item-status is-' + item.status;
    status.textContent = item.status === 'done' ? t('batch_status_done') : item.status === 'error' ? t('batch_status_error') : t('batch_status_queued');
    if (item.status === 'error' && item.error) status.title = item.error;
    const rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'btn-ghost batch-item-remove';
    rm.textContent = '✕';
    rm.setAttribute('aria-label', t('batch_remove'));
    rm.disabled = batch.processing;
    rm.addEventListener('click', () => {
      if (batch.processing) return;
      const idx = batch.items.findIndex(it => it.id === item.id);
      if (idx >= 0) batch.items.splice(idx, 1);
      renderBatchUI();
    });
    row.appendChild(name);
    row.appendChild(size);
    row.appendChild(status);
    row.appendChild(rm);
    list.appendChild(row);
  });
}

function updateBatchButtons() {
  if (!els.batchPanel) return;
  const doneCount = batch.items.filter(it => it.status === 'done' && it.outBytes).length;
  if (els.batchProcess) els.batchProcess.disabled = batch.processing || batch.items.length === 0;
  if (els.batchZip) els.batchZip.disabled = batch.processing || doneCount === 0;
  if (els.batchClear) els.batchClear.disabled = batch.processing || batch.items.length === 0;
  if (els.batchAddBtn) els.batchAddBtn.disabled = batch.processing;
}

function renderBatchUI() {
  if (!els.batchPanel) return;
  const on = !!pro.active;
  if (els.batchLocked) els.batchLocked.hidden = on;
  if (els.batchApp) els.batchApp.hidden = !on;
  if (!on) return;
  renderBatchSigs();
  renderBatchList();
  updateBatchButtons();
}

async function addBatchFiles(fileList) {
  if (!pro.active) { track('pro_gate_click', { feature: 'batch' }); openProModal('batch', t('batch_locked_d')); return; }
  const files = Array.from(fileList || []);
  if (!files.length) return;
  const accepted = [];
  for (const f of files) {
    if (batch.items.length + accepted.length >= BATCH_MAX_FILES) { showToast(t('batch_toast_max', { n: BATCH_MAX_FILES })); break; }
    if (!f || f.size === 0 || f.size > MAX_FILE_BYTES) continue;
    const isPdf = (f.type === 'application/pdf') || /\.pdf$/i.test(f.name || '');
    if (!isPdf) continue;
    try {
      const buf = new Uint8Array(await f.arrayBuffer());
      accepted.push({ id: batch.seq++, name: f.name || 'document.pdf', size: f.size, bytes: buf, status: 'queued', error: '', outBytes: null, outName: '' });
    } catch (_) { /* skip unreadable file */ }
  }
  if (accepted.length) {
    batch.items.push(...accepted);
    if (!batch.sigChosen && S.savedSigs.length) { batch.sig = S.savedSigs[0]; batch.sigChosen = true; }
    track('batch_add_files', { count: accepted.length, total: batch.items.length });
    showToast(t('batch_toast_added', { n: accepted.length }));
  }
  renderBatchUI();
}

function clearBatch() {
  if (batch.processing) return;
  batch.items = [];
  if (els.batchStatus) els.batchStatus.textContent = '';
  renderBatchUI();
}

// Display top-left fraction → PDF point (bottom-left origin) for a page of any rotation.
function fracToPdfPointRaw(dispW, dispH, W, H, R, fx, fy) {
  const dx = fx * dispW, dy = fy * dispH;
  switch (R) {
    case 90: return { x: dy, y: dx };
    case 180: return { x: W - dx, y: dy };
    case 270: return { x: W - dy, y: H - dx };
    default: return { x: dx, y: H - dy };
  }
}

async function processBatchItem(item) {
  const doc = await PDFDocument.load(item.bytes.slice());
  if (batch.flatten) {
    try {
      const form = doc.getForm();
      if (form.getFields().length > 0) {
        const maybePromise = form.flatten();
        if (maybePromise && typeof maybePromise.then === 'function') await maybePromise;
      }
    } catch (err) { console.warn('batch flatten failed', err); }
    sanitizeAnnots(doc);
  }
  const helv = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const pageIdx = batch.page === 'first' ? 0 : pages.length - 1;
  const page = pages[pageIdx];
  const { width: W, height: H } = page.getSize();
  const rotation = ((page.getRotation().angle % 360) + 360) % 360;
  const rotated = rotation % 180 === 90;
  const dispW = rotated ? H : W;
  const dispH = rotated ? W : H;
  const margin = 36;

  const drawDate = (baselineFracY, align) => {
    const dateStr = formatToday(S.lang);
    const size = 11;
    const textW = helv.widthOfTextAtSize(dateStr, size);
    let fx;
    if (align === 'center') fx = 0.5 - (textW / 2) / dispW;
    else if (align === 'left') fx = margin / dispW;
    else fx = 1 - (margin + textW) / dispW;
    const anchor = fracToPdfPointRaw(dispW, dispH, W, H, rotation, clamp(fx, 0, 1), baselineFracY);
    page.drawText(dateStr, { x: anchor.x, y: anchor.y, size, font: helv, color: rgb(0, 0, 0), rotate: degrees(rotation) });
  };

  if (batch.sig && batch.sig.dataUrl) {
    const img = await embedDataUrlPng(doc, batch.sig.dataUrl, new Map());
    const widthPt = Math.min(Math.max(batch.widthPt, 40), Math.max(60, dispW - margin * 2));
    const heightPt = widthPt / (batch.sig.aspect || 2.5);
    let fx;
    let align;
    if (batch.pos === 'bl') { fx = margin / dispW; align = 'left'; }
    else if (batch.pos === 'bc') { fx = clamp(0.5 - (widthPt / 2) / dispW, 0, 1); align = 'center'; }
    else { fx = Math.max(0, 1 - (margin + widthPt) / dispW); align = 'right'; }
    const dateGap = batch.addDate ? 20 : 0;
    const fy = batch.pos === 'tr'
      ? Math.max(0, 1 - (margin + heightPt) / dispH)
      : (margin + dateGap) / dispH;
    const heightFrac = heightPt / dispH;
    const anchor = fracToPdfPointRaw(dispW, dispH, W, H, rotation, fx, fy + heightFrac);
    page.drawImage(img, { x: anchor.x, y: anchor.y, width: widthPt, height: heightPt, rotate: degrees(rotation) });
    if (batch.addDate) {
      if (batch.pos === 'tr') drawDate(Math.max(0, 1 - (margin + heightPt + 16) / dispH), align);
      else drawDate((margin + 9) / dispH, align);
    }
  } else if (batch.addDate) {
    const align = batch.pos === 'bl' ? 'left' : (batch.pos === 'bc' ? 'center' : 'right');
    drawDate(batch.pos === 'tr' ? Math.max(0, 1 - (margin + 9) / dispH) : (margin + 9) / dispH, align);
  }

  doc.setProducer('SignLane (browser-local)');
  doc.setCreator('SignLane — local PDF filler, signer & redactor');
  doc.setCreationDate(new Date());
  doc.setModificationDate(new Date());
  return await doc.save();
}

async function processBatchAll() {
  if (!pro.active) { track('pro_gate_click', { feature: 'batch' }); openProModal('batch', t('batch_locked_d')); return; }
  if (batch.processing) return;
  if (!batch.items.length) { showToast(t('batch_need_files')); return; }
  if (!batch.sig && !batch.sigChosen) { showToast(t('batch_toast_need')); return; }
  batch.processing = true;
  updateBatchButtons();
  track('batch_start', { files: batch.items.length, signature: !!batch.sig, date: !!batch.addDate, flatten: !!batch.flatten });
  let okCount = 0;
  try {
    for (let i = 0; i < batch.items.length; i++) {
      const item = batch.items[i];
      if (els.batchStatus) els.batchStatus.textContent = t('batch_processing', { i: i + 1, n: batch.items.length, name: item.name });
      await new Promise(r => setTimeout(r, 15));
      try {
        const out = await processBatchItem(item);
        item.outBytes = out;
        item.outName = (item.name || 'document.pdf').replace(/\.pdf$/i, '') + '-signlane.pdf';
        item.status = 'done';
        item.error = '';
        okCount++;
      } catch (err) {
        console.warn('batch item failed', item.name, err);
        item.status = 'error';
        item.error = (err && err.message) ? err.message : String(err);
      }
      renderBatchList();
    }
  } finally {
    batch.processing = false;
  }
  if (els.batchStatus) els.batchStatus.textContent = okCount ? t('batch_done', { n: okCount }) : t('export_failed', { msg: '' });
  track('batch_complete', { files: batch.items.length, processed: okCount, signature: !!batch.sig });
  updateBatchButtons();
  if (okCount) showToast(t('batch_done', { n: okCount }));
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => { try { URL.revokeObjectURL(url); } catch (_) { /* ignore */ } }, 60000);
}

async function downloadBatchZip() {
  const done = batch.items.filter(it => it.status === 'done' && it.outBytes);
  if (!done.length || batch.processing) return;
  if (els.batchZip) els.batchZip.disabled = true;
  try {
    const used = new Set();
    const entries = done.map(it => {
      let name = it.outName || 'document-signlane.pdf';
      const base = name.replace(/\.pdf$/i, '');
      let n = 2;
      while (used.has(name.toLowerCase())) { name = `${base}-${n++}.pdf`; }
      used.add(name.toLowerCase());
      return { name, data: it.outBytes };
    });
    const zipBytes = await buildZip(entries);
    triggerDownload(new Blob([zipBytes], { type: 'application/zip' }), 'signlane-batch.zip');
    const msg = t('batch_zip_done', { name: 'signlane-batch.zip', n: entries.length, size: formatBytes(zipBytes.length) });
    if (els.batchStatus) els.batchStatus.textContent = msg;
    showToast(msg);
    track('zip_download', { file_count: entries.length, bytes: zipBytes.length, pro: true });
  } catch (err) {
    console.warn('batch zip failed', err);
    if (els.batchStatus) els.batchStatus.textContent = t('export_failed', { msg: (err && err.message) || String(err) });
    track('zip_download', { result: 'error' });
  } finally {
    updateBatchButtons();
  }
}

/* ---------- local ZIP writer (Store/Deflate, no dependencies) ---------- */
let CRC_TABLE = null;
function crcTable() {
  if (CRC_TABLE) return CRC_TABLE;
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  CRC_TABLE = table;
  return table;
}

function crc32(bytes) {
  const table = crcTable();
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ table[(crc ^ bytes[i]) & 0xFF];
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function dosDateTime(d) {
  const time = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((Math.floor(d.getSeconds() / 2)) & 31);
  const date = (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
  return { time, date };
}

async function deflateRaw(bytes) {
  if (typeof CompressionStream === 'undefined' || typeof Response === 'undefined') return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch (_) { return null; }
}

async function buildZip(entries) {
  const encoder = new TextEncoder();
  const stamp = dosDateTime(new Date());
  const parts = [];
  const central = [];
  let offset = 0;
  for (let i = 0; i < entries.length; i++) {
    const nameBytes = encoder.encode(entries[i].name);
    const raw = entries[i].data;
    const crc = crc32(raw);
    let method = 0;
    let payload = raw;
    if (raw.length > 512) {
      const deflated = await deflateRaw(raw);
      if (deflated && deflated.length < raw.length) { method = 8; payload = deflated; }
    }
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, method, true);
    lv.setUint16(10, stamp.time, true);
    lv.setUint16(12, stamp.date, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, payload.length, true);
    lv.setUint32(22, raw.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);
    parts.push(local, payload);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, method, true);
    cv.setUint16(12, stamp.time, true);
    cv.setUint16(14, stamp.date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, payload.length, true);
    cv.setUint32(24, raw.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);
    central.push(cd);
    offset += local.length + payload.length;
  }
  let centralSize = 0;
  for (let j = 0; j < central.length; j++) centralSize += central[j].length;
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);
  const total = offset + centralSize + eocd.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (let p = 0; p < parts.length; p++) { out.set(parts[p], pos); pos += parts[p].length; }
  for (let q = 0; q < central.length; q++) { out.set(central[q], pos); pos += central[q].length; }
  out.set(eocd, pos);
  return out;
}

/* ====================================================================== */
/*  Export pipeline                                                       */
/* ====================================================================== */

let exportSeq = 0;

function setExportResult(msg, isError) {
  if (!els.exportResult) return;
  if (!msg) { els.exportResult.hidden = true; return; }
  els.exportResult.hidden = false;
  els.exportResult.textContent = msg;
  els.exportResult.classList.toggle('error', !!isError);
}

function isEncodable(font, text) {
  try { font.widthOfTextAtSize(String(text), 12); return true; } catch (_) { return false; }
}

async function getKoreanFontBytes() {
  if (S.koreanFontBytes) return S.koreanFontBytes;
  const buf = await fetch(KOREAN_FONT_URL).then(r => {
    if (!r.ok) throw new Error('font fetch failed');
    return r.arrayBuffer();
  });
  S.koreanFontBytes = new Uint8Array(buf);
  return S.koreanFontBytes;
}

async function embedKoreanFont(doc) {
  if (!doc.__slKoreanFont) {
    doc.registerFontkit(fontkit);
    const bytes = await getKoreanFontBytes();
    // Full embed (not subsetted): pdf-lib's subsetter mis-maps CID glyphs for CJK fonts,
    // which made Korean glyphs stack on one another in viewers.
    const font = await doc.embedFont(bytes.slice(), { subset: false });
    doc.__slKoreanFont = font;
  }
  return doc.__slKoreanFont;
}

function drawManualFieldDraws(doc, kfont, manualDraws) {
  if (!manualDraws.length || !kfont) return;
  for (const md of manualDraws) {
    const pi = S.pages[md.pageIndex];
    if (!pi) continue;
    const page = pageByIndex(doc, md.pageIndex);
    const d = pdfRectToDisplayFrac(pi, md.rect);
    const fieldWpt = d.fw * pi.dispWpt, fieldHpt = d.fh * pi.dispHpt;
    let size = Math.max(6, Math.min(14, (md.rect.height - 4) * 0.62));
    while (size > 5 && kfont.widthOfTextAtSize(md.text, size) > Math.max(10, fieldWpt - 8)) size -= 0.5;
    const fx = d.fx + 3 / pi.dispWpt;
    const fy = d.fy + Math.max(0, (fieldHpt - size) / 2 - size * 0.08) / pi.dispHpt;
    drawTextOnPage(page, pi, md.text, fx, fy, size, 'black', kfont);
  }
}

function sanitizeAnnots(doc) {
  // pdf-lib's flatten() can leave stale /Annots references to widget annotations it deleted.
  // Drop entries that no longer resolve so the saved PDF has a clean cross-reference table.
  let changed = false;
  const ctx = doc.context;
  for (const pg of doc.getPages()) {
    const annots = pg.node.Annots();
    if (!annots) continue;
    const keep = [];
    for (let i = 0; i < annots.size(); i++) {
      const entry = annots.get(i);
      let resolved = null;
      try { resolved = ctx.lookup(entry); } catch (_) { resolved = null; }
      if (resolved) keep.push(entry);
    }
    if (keep.length === annots.size()) continue;
    changed = true;
    if (keep.length === 0) pg.node.delete(PDFName.of('Annots'));
    else pg.node.set(PDFName.of('Annots'), ctx.obj(keep));
  }
  return changed;
}

function pageByIndex(doc, idx) { return doc.getPages()[idx]; }

function drawTextOnPage(page, pi, text, fx, fy, sizePt, colorKey, font) {
  const color = PDF_COLORS[colorKey] || PDF_COLORS.black;
  const lines = String(text).split('\n');
  // Rotate the item by +R (counter-clockwise) so that, after the viewer applies the page's
  // clockwise /Rotate R, text and images appear upright on the displayed page.
  const rotateDeg = pi.rotation;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const baselineFracY = fy + ((i * sizePt * 1.22) + sizePt * 0.8) / pi.dispHpt;
    const anchor = fracToPdfPoint(pi, fx, baselineFracY);
    page.drawText(line, {
      x: anchor.x, y: anchor.y, size: sizePt,
      font, color: rgb(color[0], color[1], color[2]),
      rotate: degrees(rotateDeg),
    });
  }
}

function drawCheckOnPage(page, pi, el) {
  const color = PDF_COLORS[el.color] || PDF_COLORS.black;
  const fw = el.sizePt / pi.dispWpt, fh = el.sizePt / pi.dispHpt;
  const pts = [
    [el.x + 0.12 * fw, el.y + 0.55 * fh],
    [el.x + 0.38 * fw, el.y + 0.82 * fh],
    [el.x + 0.88 * fw, el.y + 0.14 * fh],
  ].map(([fx, fy]) => fracToPdfPoint(pi, fx, fy));
  const thickness = Math.max(1, el.sizePt * 0.14);
  const cap = (LineCapStyle && LineCapStyle.Round) ? LineCapStyle.Round : undefined;
  page.drawLine({ start: pts[0], end: pts[1], thickness, color: rgb(color[0], color[1], color[2]), lineCap: cap });
  page.drawLine({ start: pts[1], end: pts[2], thickness, color: rgb(color[0], color[1], color[2]), lineCap: cap });
}

async function embedDataUrlPng(doc, dataUrl, cache) {
  if (cache.has(dataUrl)) return cache.get(dataUrl);
  const b64 = dataUrl.split(',')[1];
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const img = await doc.embedPng(bytes);
  cache.set(dataUrl, img);
  return img;
}

async function applyFieldsToDoc(modDoc, helv, manualDraws) {
  const form = modDoc.getForm();
  const libFields = form.getFields();
  for (const fi of Array.from(S.dirtyFields)) {
    const meta = S.fieldMeta.find(m => m.fieldIndex === fi);
    if (!meta) continue;
    let field = libFields[fi];
    if (!field || field.getName() !== meta.name) field = libFields.find(f => f.getName() === meta.name) || field;
    if (!field) continue;
    const val = S.fieldValues[fi];
    if (meta.type === 'text') {
      const text = String(val ?? '');
      if (text && !isEncodable(helv, text)) {
        try { field.setText(''); } catch (_) { /* ignore */ }
        manualDraws.push({ pageIndex: meta.pageIndex, rect: meta.widgetRect, text });
      } else {
        try {
          field.setText(text);
          field.setFontSize(Math.max(6, Math.min(14, Math.round((meta.widgetRect.height - 4) * 0.62))));
        } catch (err) { console.warn('setText failed', err); }
      }
    } else if (meta.type === 'checkbox') {
      try { if (val) field.check(); else field.uncheck(); } catch (err) { console.warn('checkbox failed', err); }
    } else if (meta.type === 'radio') {
      if (val) { try { field.select(String(val)); } catch (err) { console.warn('radio select failed', err); } }
    } else if (meta.type === 'dropdown') {
      if (val && isEncodable(helv, String(val))) {
        try { field.select(String(val)); } catch (err) { console.warn('dropdown select failed', err); }
      }
    }
  }
}

async function drawAnnotationsOnDoc(doc, helv, kfont) {
  const imgCache = new Map();
  for (const e of S.elements) {
    if (e.kind === 'redact') continue;
    const pi = S.pages[e.pageIndex];
    if (!pi) continue;
    const page = pageByIndex(doc, e.pageIndex);
    if (e.kind === 'text' || e.kind === 'date') {
      const text = e.text || '';
      if (!text) continue;
      const font = isEncodable(helv, text) ? helv : kfont;
      if (!font) continue;
      drawTextOnPage(page, pi, text, e.x, e.y, e.sizePt || 12, e.color || 'black', font);
    } else if (e.kind === 'check') {
      drawCheckOnPage(page, pi, e);
    } else if (e.kind === 'signature' || e.kind === 'initials') {
      const img = await embedDataUrlPng(doc, e.dataUrl, imgCache);
      const widthPt = e.widthPt;
      const heightPt = widthPt / (e.aspect || 2.5);
      const widthFrac = widthPt / pi.dispWpt;
      const heightFrac = heightPt / pi.dispHpt;
      const anchor = fracToPdfPoint(pi, e.x, e.y + heightFrac);
      page.drawImage(img, {
        x: anchor.x, y: anchor.y, width: widthPt, height: heightPt,
        rotate: degrees(pi.rotation),
      });
    }
  }
}

async function exportPdf() {
  if (S.busy || !S.bytes) return;
  S.busy = true;
  const seq = ++exportSeq;
  els.downloadBtn.disabled = true;
  els.downloadBtn.textContent = t('download_busy');
  setExportResult('');
  showToast(t('export_busy'));

  try {
    const modDoc = await PDFDocument.load(S.bytes.slice());
    const helv = await modDoc.embedFont(StandardFonts.Helvetica);
    const manualDraws = [];

    await applyFieldsToDoc(modDoc, helv, manualDraws);
    const redactions = S.elements.filter(e => e.kind === 'redact');
    const hasRedactions = redactions.length > 0;
    const needFlat = S.flatten || hasRedactions;

    // Determine if the Korean font is needed anywhere (field manual draws or text/date elements)
    let needKorean = manualDraws.length > 0;
    if (!needKorean) {
      for (const e of S.elements) {
        if ((e.kind === 'text' || e.kind === 'date') && e.text && !isEncodable(helv, e.text)) { needKorean = true; break; }
      }
    }

    let bytesWithFields;
    if (!needFlat) {
      // No flattening: fields stay editable; manual field text and annotations go on the page itself.
      let kfont = null;
      if (needKorean) kfont = await embedKoreanFont(modDoc);
      drawManualFieldDraws(modDoc, kfont, manualDraws);
      await drawAnnotationsOnDoc(modDoc, helv, kfont);
      bytesWithFields = await modDoc.save();
    } else {
      // Flatten: bake form field appearances into page content first, then draw manual text and
      // annotations ON TOP of the flattened fields so nothing ever covers them.
      const flatDoc = await PDFDocument.load(await modDoc.save());
      const f2 = flatDoc.getForm();
      if (f2.getFields().length > 0) {
        try {
          const maybePromise = f2.flatten();
          if (maybePromise && typeof maybePromise.then === 'function') await maybePromise;
        } catch (err) {
          console.warn('flatten failed', err);
          throw new Error(`flatten: ${err.message || err}`);
        }
      }
      sanitizeAnnots(flatDoc);
      const helv2 = await flatDoc.embedFont(StandardFonts.Helvetica);
      let kfont = null;
      if (needKorean) kfont = await embedKoreanFont(flatDoc);
      drawManualFieldDraws(flatDoc, kfont, manualDraws);
      await drawAnnotationsOnDoc(flatDoc, helv2, kfont);
      bytesWithFields = await flatDoc.save();
    }

    let finalBytes;
    let redactedCount = 0;
    if (hasRedactions) {
      // Group redaction rects per page
      const byPage = new Map();
      for (const r of redactions) {
        if (!byPage.has(r.pageIndex)) byPage.set(r.pageIndex, []);
        byPage.get(r.pageIndex).push(r);
      }
      const pageIndices = Array.from(byPage.keys()).sort((a, b) => a - b);
      redactedCount = pageIndices.length;

      // Rasterize each redacted page from the flattened bytes at the chosen DPI
      const renderDoc = await pdfjsLib.getDocument({ data: bytesWithFields.slice(), verbosity: 0 }).promise;
      const rasters = new Map();
      try {
        for (const idx of pageIndices) {
          showToast(t('export_raster_busy', { n: idx + 1, dpi: S.dpi }));
          // let the UI paint the progress message
          await new Promise(r => setTimeout(r, 20));
          const proxy = await renderDoc.getPage(idx + 1);
          const vp1 = proxy.getViewport({ scale: 1 });
          const scale = S.dpi / 72;
          const vp = proxy.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(vp.width);
          canvas.height = Math.ceil(vp.height);
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await proxy.render({ canvasContext: ctx, viewport: vp }).promise;
          ctx.fillStyle = '#000000';
          for (const r of byPage.get(idx)) {
            const rx = Math.floor(r.x * canvas.width);
            const ry = Math.floor(r.y * canvas.height);
            const rw = Math.ceil(r.w * canvas.width);
            const rh = Math.ceil(r.h * canvas.height);
            ctx.fillRect(rx, ry, rw, rh);
          }
          const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
          const pngBytes = new Uint8Array(await blob.arrayBuffer());
          rasters.set(idx, { pngBytes, widthPt: vp1.width, heightPt: vp1.height });
        }
      } finally {
        try { await renderDoc.destroy(); } catch (_) { /* ignore */ }
      }

      // Build a brand-new document: raster images for redacted pages, flattened vector pages elsewhere
      const srcDoc = await PDFDocument.load(bytesWithFields.slice());
      const outDoc = await PDFDocument.create();
      const n = srcDoc.getPageCount();
      for (let i = 0; i < n; i++) {
        if (rasters.has(i)) {
          const ras = rasters.get(i);
          const img = await outDoc.embedPng(ras.pngBytes);
          const p = outDoc.addPage([ras.widthPt, ras.heightPt]);
          p.drawImage(img, { x: 0, y: 0, width: ras.widthPt, height: ras.heightPt });
        } else {
          const [copied] = await outDoc.copyPages(srcDoc, [i]);
          outDoc.addPage(copied);
        }
      }
      outDoc.setProducer('SignLane (browser-local)');
      outDoc.setCreator('SignLane — local PDF filler, signer & redactor');
      outDoc.setCreationDate(new Date());
      outDoc.setModificationDate(new Date());
      finalBytes = await outDoc.save();
    } else {
      finalBytes = bytesWithFields;
    }

    if (seq !== exportSeq) return;
    const base = (S.fileName || 'document').replace(/\.pdf$/i, '');
    const outName = `${base}-signlane.pdf`;
    const blob = new Blob([finalBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = outName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (_) { /* ignore */ } }, 60000);

    const sizeStr = formatBytes(finalBytes.length);
    const msg = hasRedactions
      ? t('export_done_redact', { name: outName, pages: S.pages.length, redacted: redactedCount, dpi: S.dpi, size: sizeStr })
      : t('export_done', { name: outName, pages: S.pages.length, size: sizeStr });
    setExportResult(msg, false);
    showToast(t('download') + ' ✓');
    track('pdf_exported', {
      pages: S.pages.length,
      redacted_pages: redactedCount,
      dpi: S.dpi,
      pro: !!pro.active,
      with_signature: S.elements.some(e => e.kind === 'signature' || e.kind === 'initials'),
    });
  } catch (err) {
    console.error('export failed', err);
    const msg = t('export_failed', { msg: (err && err.message) ? err.message : String(err) });
    setExportResult(msg, true);
    showToast(msg);
  } finally {
    if (seq === exportSeq) {
      S.busy = false;
      els.downloadBtn.disabled = false;
      els.downloadBtn.textContent = t('download');
    }
  }
}

/* ====================================================================== */
/*  PDF power tools: mode tabs, Merge, Split / Extract, Compress          */
/* ====================================================================== */

function getInitialToolMode() {
  try {
    const params = new URLSearchParams(location.search);
    const q = (params.get('mode') || params.get('tool') || '').toLowerCase();
    if (q === 'merge' || q === 'split' || q === 'compress') return q;
    if (q === 'sign' || q === 'fill' || q === 'fill-sign') return 'sign';
    const hash = String(location.hash || '').replace(/^#/, '').toLowerCase();
    if (hash === 'merge' || hash === 'split' || hash === 'compress') return hash;
  } catch (_) { /* ignore */ }
  return 'sign';
}

function setToolMode(mode, opts = {}) {
  if (!TOOL_MODES.includes(mode)) mode = 'sign';
  S.toolMode = mode;
  $$('.pdf-mode-tab').forEach(btn => {
    const on = btn.dataset.mode === mode;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
    btn.tabIndex = on ? 0 : -1;
  });
  $$('.mode-panel').forEach(panel => {
    panel.hidden = panel.dataset.modePanel !== mode;
  });
  if (mode !== 'sign') {
    if (S.activeTool) disarmTool();
    if (els.batchPanel && !els.batchPanel.hidden) closeBatchPanel();
  }
  if (!opts.initial) track('tool_mode_switch', { mode });
}

function isPdfFile(file) {
  if (!file) return false;
  return (file.type === 'application/pdf') || /\.pdf$/i.test(file.name || '');
}

function pdfErrorMessage(err) {
  const msg = String((err && err.message) || err || '');
  return /encrypt|password/i.test(msg) ? t('error_encrypted') : t('error_broken');
}

function showInlineError(el, msg) {
  if (!el) return;
  if (msg) { el.textContent = msg; el.hidden = false; }
  else { el.textContent = ''; el.hidden = true; }
}

function setModeStatus(el, msg, kind) {
  if (!el) return;
  el.textContent = msg || '';
  el.classList.toggle('is-error', kind === 'error');
  el.classList.toggle('is-warning', kind === 'warning');
  el.classList.toggle('is-success', kind === 'success');
}

function safeFileBase(name, fallback = 'document') {
  const base = String(name || '').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, '-').trim();
  return base || fallback;
}

function clearPdfMetadata(doc, creator) {
  const now = new Date();
  const safe = (fn) => { try { fn(); } catch (_) { /* ignore */ } };
  safe(() => doc.setTitle(''));
  safe(() => doc.setAuthor(''));
  safe(() => doc.setSubject(''));
  safe(() => doc.setKeywords([]));
  safe(() => doc.setCreator(creator || 'SignLane — local PDF tools'));
  safe(() => doc.setProducer('SignLane (browser-local)'));
  safe(() => doc.setCreationDate(now));
  safe(() => doc.setModificationDate(now));
  safe(() => doc.catalog.delete(PDFName.of('Metadata')));
}

/* ---------- Merge PDF ---------- */

function updateMergeUI() {
  if (!els.mergeQueueWrap) return;
  const n = mergeState.items.length;
  if (!n) {
    els.mergeQueueWrap.hidden = true;
    els.mergeDropzone.hidden = false;
    if (els.mergeDownload) els.mergeDownload.disabled = true;
    return;
  }
  els.mergeDropzone.hidden = true;
  els.mergeQueueWrap.hidden = false;
  const totalPages = mergeState.items.reduce((sum, it) => sum + it.pages, 0);
  if (els.mergeCount) els.mergeCount.textContent = `${n} · ${t('page_count', { n: totalPages })}`;
  if (els.mergeDownload) {
    els.mergeDownload.disabled = mergeState.busy || n < 2;
    els.mergeDownload.textContent = mergeState.busy ? t('merge_busy') : t('merge_download');
  }
  if (els.mergeAddMore) els.mergeAddMore.disabled = mergeState.busy;
  if (els.mergeClear) els.mergeClear.disabled = mergeState.busy;
  if (!mergeState.busy && n < 2) setModeStatus(els.mergeStatus, t('merge_hint_min'));
}

function renderMergeList() {
  if (!els.mergeList) return;
  const busy = mergeState.busy;
  els.mergeList.innerHTML = mergeState.items.map((it, idx) => {
    const id = Number(it.id);
    return `<div class="merge-item" data-id="${id}" draggable="${busy ? 'false' : 'true'}">
      <span class="merge-handle" aria-hidden="true">⋮⋮</span>
      <span class="merge-index">${idx + 1}</span>
      <div class="merge-info"><strong title="${escapeHtml(it.name)}">${escapeHtml(it.name)}</strong><span>${escapeHtml(t('page_count', { n: it.pages }))} · ${escapeHtml(formatBytes(it.size))}</span></div>
      <div class="merge-item-actions">
        <button type="button" class="icon-btn" data-merge-act="up" data-id="${id}" title="${escapeHtml(t('move_up'))}" aria-label="${escapeHtml(t('move_up'))}" ${idx === 0 || busy ? 'disabled' : ''}>↑</button>
        <button type="button" class="icon-btn" data-merge-act="down" data-id="${id}" title="${escapeHtml(t('move_down'))}" aria-label="${escapeHtml(t('move_down'))}" ${idx === mergeState.items.length - 1 || busy ? 'disabled' : ''}>↓</button>
        <button type="button" class="icon-btn" data-merge-act="remove" data-id="${id}" title="${escapeHtml(t('remove_item'))}" aria-label="${escapeHtml(t('remove_item'))}" ${busy ? 'disabled' : ''}>✕</button>
      </div>
    </div>`;
  }).join('');
  updateMergeUI();
}

function setMergeReadyStatus() {
  const n = mergeState.items.length;
  const pages = mergeState.items.reduce((sum, it) => sum + it.pages, 0);
  if (n >= 2) setModeStatus(els.mergeStatus, t('merge_ready', { n, pages }));
  else if (n === 1) setModeStatus(els.mergeStatus, t('merge_hint_min'));
  else setModeStatus(els.mergeStatus, '');
}

async function addMergeFiles(fileList) {
  let files = Array.from(fileList || []);
  if (!files.length) return;
  showInlineError(els.mergeError, '');
  const room = MERGE_MAX_FILES - mergeState.items.length;
  if (files.length > room) {
    showInlineError(els.mergeError, t('merge_max', { n: MERGE_MAX_FILES }));
    files = files.slice(0, Math.max(0, room));
  }
  const skipped = [];
  for (const file of files) {
    if (!file) continue;
    if (file.size === 0) { skipped.push(`${file.name}: ${t('error_empty')}`); continue; }
    if (file.size > MAX_FILE_BYTES) { skipped.push(`${file.name}: ${t('error_too_big')}`); continue; }
    if (!isPdfFile(file)) { skipped.push(`${file.name}: ${t('error_not_pdf')}`); continue; }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const doc = await PDFDocument.load(bytes.slice(), { updateMetadata: false });
      const pages = doc.getPageCount();
      if (!pages) throw new Error('broken');
      mergeState.items.push({ id: mergeState.seq++, name: file.name || 'document.pdf', size: bytes.length, bytes, pages });
    } catch (err) {
      skipped.push(`${file.name}: ${pdfErrorMessage(err)}`);
    }
  }
  if (skipped.length) showInlineError(els.mergeError, t('merge_skipped', { msg: skipped.join(' · ') }));
  renderMergeList();
  setMergeReadyStatus();
}

function moveMergeItem(id, dir) {
  if (mergeState.busy) return;
  const idx = mergeState.items.findIndex(it => it.id === id);
  const to = idx + dir;
  if (idx < 0 || to < 0 || to >= mergeState.items.length) return;
  [mergeState.items[idx], mergeState.items[to]] = [mergeState.items[to], mergeState.items[idx]];
  renderMergeList();
  setMergeReadyStatus();
}

function removeMergeItem(id) {
  if (mergeState.busy) return;
  mergeState.items = mergeState.items.filter(it => it.id !== id);
  showInlineError(els.mergeError, '');
  renderMergeList();
  setMergeReadyStatus();
}

function clearMergeList() {
  if (mergeState.busy) return;
  mergeState.items = [];
  showInlineError(els.mergeError, '');
  setModeStatus(els.mergeStatus, '');
  renderMergeList();
}

function moveMergeIdTo(targetId) {
  const fromId = mergeState.dragId;
  mergeState.dragId = null;
  if (fromId == null || fromId === targetId) return;
  const from = mergeState.items.findIndex(it => it.id === fromId);
  const to = mergeState.items.findIndex(it => it.id === targetId);
  if (from < 0 || to < 0) return;
  const [it] = mergeState.items.splice(from, 1);
  mergeState.items.splice(to, 0, it);
  renderMergeList();
  setMergeReadyStatus();
}

async function mergeAndDownload() {
  if (mergeState.busy) return;
  if (mergeState.items.length < 2) { showInlineError(els.mergeError, t('merge_hint_min')); return; }
  mergeState.busy = true;
  showInlineError(els.mergeError, '');
  setModeStatus(els.mergeStatus, t('merge_merging', { n: mergeState.items.length }));
  renderMergeList();
  try {
    const outDoc = await PDFDocument.create();
    let totalPages = 0;
    for (const it of mergeState.items) {
      const src = await PDFDocument.load(it.bytes.slice(), { updateMetadata: false });
      const copied = await outDoc.copyPages(src, src.getPageIndices());
      for (const page of copied) outDoc.addPage(page);
      totalPages += copied.length;
    }
    clearPdfMetadata(outDoc, 'SignLane — local PDF merger');
    outDoc.setTitle('Merged PDF');
    const outBytes = await outDoc.save({ useObjectStreams: true });
    const outName = `${safeFileBase(mergeState.items[0].name, 'merged')}-merged.pdf`;
    triggerDownload(new Blob([outBytes], { type: 'application/pdf' }), outName);
    const msg = t('merge_done', { n: mergeState.items.length, name: outName, pages: totalPages, size: formatBytes(outBytes.length) });
    setModeStatus(els.mergeStatus, msg, 'success');
    showToast(msg);
    track('pdf_merged', { files: mergeState.items.length, pages: totalPages, bytes: outBytes.length });
    window.__signlaneLastMerge = { name: outName, bytes: outBytes.length, pages: totalPages };
  } catch (err) {
    console.warn('merge failed', err);
    const msg = t('export_failed', { msg: (err && err.message) ? err.message : String(err) });
    showInlineError(els.mergeError, msg);
    setModeStatus(els.mergeStatus, msg, 'error');
    track('pdf_merged', { result: 'error' });
  } finally {
    mergeState.busy = false;
    renderMergeList();
  }
}

/* ---------- Split / Extract PDF ---------- */

function pageRangesString(zeroBased) {
  const nums = Array.from(zeroBased).map(i => i + 1).sort((a, b) => a - b);
  if (!nums.length) return '';
  const parts = [];
  let start = nums[0], prev = nums[0];
  for (let k = 1; k <= nums.length; k++) {
    const cur = nums[k];
    if (k < nums.length && cur === prev + 1) { prev = cur; continue; }
    parts.push(start === prev ? String(start) : `${start}-${prev}`);
    if (k < nums.length) { start = cur; prev = cur; }
  }
  return parts.join(', ');
}

function parseSplitRange(str, total) {
  const raw = String(str || '').trim();
  if (!raw) return { indices: [], error: '' };
  const tokens = raw.split(/[,\s]+/).filter(Boolean);
  const set = new Set();
  for (const tok of tokens) {
    let m = tok.match(/^(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (n < 1 || n > total) return { indices: [], error: 'range' };
      set.add(n - 1);
      continue;
    }
    m = tok.match(/^(\d+)\s*[-–—]\s*(\d+)$/);
    if (m) {
      let a = Number(m[1]), b = Number(m[2]);
      if (a > b) [a, b] = [b, a];
      if (a < 1 || b > total) return { indices: [], error: 'range' };
      for (let n = a; n <= b; n++) set.add(n - 1);
      continue;
    }
    return { indices: [], error: 'range' };
  }
  return { indices: Array.from(set).sort((a, b) => a - b), error: '' };
}

function updateSplitUI() {
  if (!els.splitExtractBtn) return;
  const n = splitState.selected.size;
  els.splitExtractBtn.disabled = splitState.busy || n < 1;
  els.splitEachBtn.disabled = splitState.busy || n < 2;
  els.splitSelectAll.disabled = splitState.busy || splitState.total < 1;
  els.splitSelectNone.disabled = splitState.busy || n < 1;
  if (els.splitRange) els.splitRange.disabled = splitState.busy;
  $$('.split-thumb', els.splitGrid).forEach(btn => {
    const i = Number(btn.dataset.splitPage);
    const on = splitState.selected.has(i);
    btn.classList.toggle('is-selected', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', `${t('ann_page', { n: i + 1 })}${on ? ' ✓' : ''}`);
  });
}

function setSplitSelection(indices, opts = {}) {
  const clean = Array.from(new Set(indices))
    .filter(i => Number.isInteger(i) && i >= 0 && i < splitState.total)
    .sort((a, b) => a - b);
  splitState.selected = new Set(clean);
  if (opts.syncInput !== false && els.splitRange) els.splitRange.value = pageRangesString(clean);
  if (!opts.keepStatus) {
    setModeStatus(els.splitStatus, clean.length ? t('split_selected', { n: clean.length, total: splitState.total }) : '');
  }
  updateSplitUI();
}

function buildSplitGrid() {
  if (!els.splitGrid) return;
  els.splitGrid.dataset.rendered = '';
  els.splitGrid.innerHTML = splitState.pages.map((_, i) => `
    <button type="button" class="split-thumb" data-split-page="${i}" aria-pressed="false" aria-label="${escapeHtml(t('ann_page', { n: i + 1 }))}">
      <canvas data-split-canvas="${i}"></canvas>
      <span class="split-thumb-foot"><span>${i + 1}</span><span class="split-check" aria-hidden="true">✓</span></span>
    </button>`).join('');
}

async function renderSplitThumbnails(gen) {
  const doc = splitState.pdfjsDoc;
  if (!doc) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  for (let i = 0; i < splitState.pages.length; i++) {
    if (gen !== splitState.gen) return;
    try {
      const proxy = await doc.getPage(i + 1);
      const vp1 = proxy.getViewport({ scale: 1 });
      const scale = (168 * dpr) / vp1.width;
      const vp = proxy.getViewport({ scale });
      const canvas = els.splitGrid.querySelector(`canvas[data-split-canvas="${i}"]`);
      if (!canvas) continue;
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      canvas.style.aspectRatio = `${vp1.width} / ${vp1.height}`;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await proxy.render({ canvasContext: ctx, viewport: vp }).promise;
      await new Promise(r => setTimeout(r, 0));
    } catch (err) {
      console.warn('split thumbnail failed', i, err);
    }
  }
  if (gen === splitState.gen) els.splitGrid.dataset.rendered = '1';
}

async function closeSplitFile() {
  splitState.gen++;
  const oldDoc = splitState.pdfjsDoc;
  splitState.bytes = null; splitState.fileName = ''; splitState.fileSize = 0;
  splitState.pages = []; splitState.total = 0; splitState.selected = new Set();
  splitState.pdfjsDoc = null; splitState.libDoc = null; splitState.busy = false;
  if (els.splitGrid) { els.splitGrid.innerHTML = ''; els.splitGrid.dataset.rendered = ''; }
  if (els.splitRange) els.splitRange.value = '';
  if (els.splitWorkspace) els.splitWorkspace.hidden = true;
  if (els.splitDropzone) els.splitDropzone.hidden = false;
  if (els.splitError) showInlineError(els.splitError, '');
  if (els.splitStatus) setModeStatus(els.splitStatus, '');
  if (oldDoc) { try { await oldDoc.destroy(); } catch (_) { /* ignore */ } }
}

async function loadSplitFile(file) {
  showInlineError(els.splitError, '');
  if (!file) return;
  if (file.size === 0) { showInlineError(els.splitError, t('error_empty')); return; }
  if (file.size > MAX_FILE_BYTES) { showInlineError(els.splitError, t('error_too_big')); return; }
  if (!isPdfFile(file)) { showInlineError(els.splitError, t('error_not_pdf')); return; }
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let libDoc;
    try {
      libDoc = await PDFDocument.load(bytes.slice(), { updateMetadata: false });
    } catch (err) {
      throw new Error(/encrypt|password/i.test(String((err && err.message) || err)) ? 'encrypted' : 'broken');
    }
    let pdfjsDoc;
    try {
      pdfjsDoc = await pdfjsLib.getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
    } catch (_) {
      throw new Error('broken');
    }
    const total = pdfjsDoc.numPages;
    if (!total) { try { await pdfjsDoc.destroy(); } catch (_) { /* ignore */ } throw new Error('broken'); }
    const oldDoc = splitState.pdfjsDoc;
    splitState.gen++;
    const gen = splitState.gen;
    splitState.bytes = bytes;
    splitState.fileName = file.name || 'document.pdf';
    splitState.fileSize = bytes.length;
    splitState.libDoc = libDoc;
    splitState.pdfjsDoc = pdfjsDoc;
    splitState.total = total;
    splitState.pages = Array.from({ length: total }, (_, i) => ({ index: i }));
    splitState.selected = new Set();
    splitState.busy = false;
    if (oldDoc) { try { await oldDoc.destroy(); } catch (_) { /* ignore */ } }
    els.splitDropzone.hidden = true;
    els.splitWorkspace.hidden = false;
    if (els.splitFileName) els.splitFileName.textContent = splitState.fileName;
    if (els.splitFileMeta) els.splitFileMeta.textContent = t('split_file_meta', { pages: total, size: formatBytes(bytes.length) });
    if (els.splitRange) els.splitRange.value = '';
    setModeStatus(els.splitStatus, '');
    buildSplitGrid();
    updateSplitUI();
    await renderSplitThumbnails(gen);
  } catch (err) {
    const key = (err && err.message === 'encrypted') ? 'error_encrypted' : 'error_broken';
    showInlineError(els.splitError, t(key));
  }
}

async function makeSubsetPdf(srcDoc, indices) {
  const out = await PDFDocument.create();
  const copied = await out.copyPages(srcDoc, indices);
  for (const page of copied) out.addPage(page);
  clearPdfMetadata(out, 'SignLane — local PDF split & extract');
  out.setTitle('Extracted PDF');
  return out.save({ useObjectStreams: true });
}

async function extractSplitPdf() {
  if (splitState.busy || !splitState.bytes) return;
  const indices = Array.from(splitState.selected).sort((a, b) => a - b);
  if (!indices.length) { setModeStatus(els.splitStatus, t('split_none'), 'error'); return; }
  splitState.busy = true;
  updateSplitUI();
  setModeStatus(els.splitStatus, t('split_extracting', { n: indices.length }));
  try {
    const src = await PDFDocument.load(splitState.bytes.slice(), { updateMetadata: false });
    const outBytes = await makeSubsetPdf(src, indices);
    const outName = `${safeFileBase(splitState.fileName)}-extracted.pdf`;
    triggerDownload(new Blob([outBytes], { type: 'application/pdf' }), outName);
    const msg = t('split_done', { name: outName, pages: indices.length, size: formatBytes(outBytes.length) });
    setModeStatus(els.splitStatus, msg, 'success');
    showToast(msg);
    track('pdf_split', { mode: 'extract', source_pages: splitState.total, pages: indices.length, bytes: outBytes.length });
    window.__signlaneLastSplit = { name: outName, pages: indices.length, bytes: outBytes.length, mode: 'extract' };
  } catch (err) {
    console.warn('split extract failed', err);
    const msg = t('export_failed', { msg: (err && err.message) ? err.message : String(err) });
    setModeStatus(els.splitStatus, msg, 'error');
    track('pdf_split', { mode: 'extract', result: 'error' });
  } finally {
    splitState.busy = false;
    updateSplitUI();
  }
}

async function splitEachSelected() {
  if (splitState.busy || !splitState.bytes) return;
  const indices = Array.from(splitState.selected).sort((a, b) => a - b);
  if (indices.length < 2) { setModeStatus(els.splitStatus, t('split_each_need_two'), 'error'); return; }
  splitState.busy = true;
  updateSplitUI();
  setModeStatus(els.splitStatus, t('split_each_busy', { n: indices.length }));
  try {
    const src = await PDFDocument.load(splitState.bytes.slice(), { updateMetadata: false });
    const base = safeFileBase(splitState.fileName);
    const entries = [];
    for (const idx of indices) {
      const data = await makeSubsetPdf(src, [idx]);
      entries.push({ name: `${base}-page-${idx + 1}.pdf`, data });
    }
    const zipBytes = await buildZip(entries);
    const zipName = `${base}-split.zip`;
    triggerDownload(new Blob([zipBytes], { type: 'application/zip' }), zipName);
    const msg = t('split_each_done', { name: zipName, n: entries.length, size: formatBytes(zipBytes.length) });
    setModeStatus(els.splitStatus, msg, 'success');
    showToast(msg);
    track('pdf_split', { mode: 'separate', source_pages: splitState.total, pages: entries.length, files: entries.length, bytes: zipBytes.length });
    window.__signlaneLastSplit = { name: zipName, pages: entries.length, bytes: zipBytes.length, mode: 'separate', files: entries.map(e => e.name) };
  } catch (err) {
    console.warn('split each failed', err);
    const msg = t('export_failed', { msg: (err && err.message) ? err.message : String(err) });
    setModeStatus(els.splitStatus, msg, 'error');
    track('pdf_split', { mode: 'separate', result: 'error' });
  } finally {
    splitState.busy = false;
    updateSplitUI();
  }
}

/* ---------- Compress / Optimize PDF ---------- */

function updateCompressUI(invalidate) {
  if (!els.compressRun) return;
  const raster = !els.compressMode || els.compressMode.value !== 'clean';
  if (els.compressDpi) els.compressDpi.disabled = !raster || compressState.busy;
  if (els.compressQuality) els.compressQuality.disabled = !raster || compressState.busy;
  if (els.compressHint) els.compressHint.textContent = t(raster ? 'compress_raster_note' : 'compress_clean_note');
  els.compressRun.disabled = compressState.busy || !compressState.bytes;
  els.compressRun.textContent = compressState.busy ? t('download_busy') : t('compress_run');
  if (els.compressMode) els.compressMode.disabled = compressState.busy;
  if (invalidate) invalidateCompressResult(true);
}

function invalidateCompressResult(keepModeState) {
  compressState.lastResult = null;
  if (els.compressDownloadAnyway) els.compressDownloadAnyway.hidden = true;
  if (els.compressStatus) setModeStatus(els.compressStatus, '');
  if (!keepModeState && els.compressRun) updateCompressUI(false);
}

async function closeCompressFile() {
  compressState.bytes = null; compressState.fileName = ''; compressState.fileSize = 0;
  compressState.pages = 0; compressState.busy = false; compressState.lastResult = null;
  if (els.compressWorkspace) els.compressWorkspace.hidden = true;
  if (els.compressDropzone) els.compressDropzone.hidden = false;
  if (els.compressError) showInlineError(els.compressError, '');
  if (els.compressStatus) setModeStatus(els.compressStatus, '');
  if (els.compressDownloadAnyway) els.compressDownloadAnyway.hidden = true;
  if (els.compressMode) els.compressMode.value = 'raster';
  if (els.compressDpi) els.compressDpi.value = '150';
  if (els.compressQuality) els.compressQuality.value = '0.8';
  updateCompressUI(false);
}

async function loadCompressFile(file) {
  showInlineError(els.compressError, '');
  if (!file) return;
  if (file.size === 0) { showInlineError(els.compressError, t('error_empty')); return; }
  if (file.size > MAX_FILE_BYTES) { showInlineError(els.compressError, t('error_too_big')); return; }
  if (!isPdfFile(file)) { showInlineError(els.compressError, t('error_not_pdf')); return; }
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let libDoc;
    try {
      libDoc = await PDFDocument.load(bytes.slice(), { updateMetadata: false });
    } catch (err) {
      throw new Error(/encrypt|password/i.test(String((err && err.message) || err)) ? 'encrypted' : 'broken');
    }
    const pages = libDoc.getPageCount();
    if (!pages) throw new Error('broken');
    compressState.bytes = bytes;
    compressState.fileName = file.name || 'document.pdf';
    compressState.fileSize = bytes.length;
    compressState.pages = pages;
    compressState.busy = false;
    compressState.lastResult = null;
    els.compressDropzone.hidden = true;
    els.compressWorkspace.hidden = false;
    if (els.compressFileName) els.compressFileName.textContent = compressState.fileName;
    if (els.compressFileMeta) els.compressFileMeta.textContent = t('compress_file_meta', { pages, size: formatBytes(bytes.length) });
    if (els.compressMode) els.compressMode.value = 'raster';
    if (els.compressDpi) els.compressDpi.value = '150';
    if (els.compressQuality) els.compressQuality.value = '0.8';
    if (els.compressDownloadAnyway) els.compressDownloadAnyway.hidden = true;
    setModeStatus(els.compressStatus, '');
    updateCompressUI(false);
  } catch (err) {
    const key = (err && err.message === 'encrypted') ? 'error_encrypted' : 'error_broken';
    showInlineError(els.compressError, t(key));
  }
}

async function compressMetadataOnly(bytes) {
  const doc = await PDFDocument.load(bytes.slice(), { updateMetadata: false });
  clearPdfMetadata(doc, 'SignLane — local PDF compressor');
  return doc.save({ useObjectStreams: true });
}

async function compressRasterize(bytes, dpi, quality, onProgress) {
  const doc = await pdfjsLib.getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
  const outDoc = await PDFDocument.create();
  try {
    const n = doc.numPages;
    const maxDim = 4200;
    for (let i = 0; i < n; i++) {
      if (typeof onProgress === 'function') onProgress(i + 1, n);
      await new Promise(r => setTimeout(r, 10));
      const proxy = await doc.getPage(i + 1);
      const vp1 = proxy.getViewport({ scale: 1 });
      const scale = Math.min(dpi / 72, maxDim / Math.max(vp1.width, vp1.height));
      const vp = proxy.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await proxy.render({ canvasContext: ctx, viewport: vp }).promise;
      const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', quality));
      if (!blob) throw new Error('JPEG encoding failed');
      const jpg = new Uint8Array(await blob.arrayBuffer());
      const img = await outDoc.embedJpg(jpg);
      const page = outDoc.addPage([vp1.width, vp1.height]);
      page.drawImage(img, { x: 0, y: 0, width: vp1.width, height: vp1.height });
      canvas.width = 0;
      canvas.height = 0;
    }
    clearPdfMetadata(outDoc, 'SignLane — local PDF compressor');
    return await outDoc.save({ useObjectStreams: true });
  } finally {
    try { await doc.destroy(); } catch (_) { /* ignore */ }
  }
}

async function runCompressDownload() {
  if (compressState.busy || !compressState.bytes) return;
  const mode = els.compressMode ? els.compressMode.value : 'raster';
  const dpi = Number(els.compressDpi ? els.compressDpi.value : 150) || 150;
  const quality = Number(els.compressQuality ? els.compressQuality.value : 0.8) || 0.8;
  compressState.busy = true;
  compressState.lastResult = null;
  if (els.compressDownloadAnyway) els.compressDownloadAnyway.hidden = true;
  updateCompressUI(false);
  setModeStatus(els.compressStatus, mode === 'clean' ? t('compress_working_clean') : t('compress_working', { i: 0, n: compressState.pages }));
  try {
    let outBytes;
    if (mode === 'clean') {
      outBytes = await compressMetadataOnly(compressState.bytes);
    } else {
      outBytes = await compressRasterize(compressState.bytes, dpi, quality, (i, n) => {
        setModeStatus(els.compressStatus, t('compress_working', { i, n }));
      });
    }
    const original = compressState.bytes.length;
    const output = outBytes.length;
    const smaller = output < original;
    const percent = original > 0 ? Math.max(0, Math.round((1 - output / original) * 100)) : 0;
    const outName = `${safeFileBase(compressState.fileName)}-compressed.pdf`;
    compressState.lastResult = { bytes: outBytes, name: outName, original, output, smaller, percent, mode, dpi, quality };
    if (smaller) {
      triggerDownload(new Blob([outBytes], { type: 'application/pdf' }), outName);
      const msg = t(mode === 'clean' ? 'compress_clean_done' : 'compress_done', {
        from: formatBytes(original), to: formatBytes(output), percent, pages: compressState.pages, name: outName,
      });
      setModeStatus(els.compressStatus, msg, 'success');
      showToast(msg);
    } else {
      const msg = t('compress_not_smaller', { from: formatBytes(original), to: formatBytes(output) });
      setModeStatus(els.compressStatus, msg, 'warning');
      if (els.compressDownloadAnyway) els.compressDownloadAnyway.hidden = false;
    }
    track('pdf_compressed', {
      pages: compressState.pages, mode,
      dpi: mode === 'raster' ? dpi : null,
      quality: mode === 'raster' ? quality : null,
      original_bytes: original, output_bytes: output, smaller, saved_percent: percent,
    });
    window.__signlaneLastCompress = { name: outName, original, output, smaller, pages: compressState.pages, bytes: output };
  } catch (err) {
    console.warn('compress failed', err);
    const msg = t('export_failed', { msg: (err && err.message) ? err.message : String(err) });
    setModeStatus(els.compressStatus, msg, 'error');
    track('pdf_compressed', { result: 'error', mode });
  } finally {
    compressState.busy = false;
    updateCompressUI(false);
  }
}

function downloadCompressAnyway() {
  const r = compressState.lastResult;
  if (!r || !r.bytes) return;
  triggerDownload(new Blob([r.bytes], { type: 'application/pdf' }), r.name);
  setModeStatus(els.compressStatus, t('compress_anyway_done', { name: r.name, size: formatBytes(r.output) }), 'warning');
}

/* ====================================================================== */
/*  Events & initialization                                               */
/* ====================================================================== */

function bindEvents() {
  // Mobile nav
  if (els.navToggle) {
    els.navToggle.addEventListener('click', () => {
      const open = els.siteNav.classList.toggle('open');
      els.navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  // Language
  els.langSelect.addEventListener('change', () => setLang(els.langSelect.value));

  // File input / sample
  els.chooseFileBtn.addEventListener('click', () => els.fileInput.click());
  els.fileInput.addEventListener('change', () => {
    const f = els.fileInput.files && els.fileInput.files[0];
    els.fileInput.value = '';
    handleFile(f);
  });
  els.sampleBtn.addEventListener('click', (ev) => {
    const which = (ev.currentTarget.dataset.sample === 'plain') ? 'sample-plain.pdf' : 'sample-form.pdf';
    handleSample(which);
  });

  // Drag & drop
  const dz = els.dropzone;
  const prevent = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
  ['dragenter', 'dragover'].forEach(evName => {
    window.addEventListener(evName, (ev) => {
      if (S.toolMode !== 'sign' || els.workspace.hidden === false) return;
      if (!ev.dataTransfer || !Array.from(ev.dataTransfer.types || []).includes('Files')) return;
      prevent(ev);
      dz.classList.add('dragover');
    });
  });
  window.addEventListener('dragleave', (ev) => {
    if (ev.target === document || ev.relatedTarget === null) dz.classList.remove('dragover');
  });
  window.addEventListener('drop', (ev) => {
    if (S.toolMode !== 'sign' || els.workspace.hidden === false) return;
    if (!ev.dataTransfer) return;
    prevent(ev);
    dz.classList.remove('dragover');
    const f = ev.dataTransfer.files && ev.dataTransfer.files[0];
    if (f) handleFile(f);
  });

  // PDF mode tabs: Fill & Sign / Merge / Split / Compress
  $$('.pdf-mode-tab').forEach(btn => {
    btn.addEventListener('click', () => setToolMode(btn.dataset.mode));
  });
  if (els.pdfModeTabs) {
    els.pdfModeTabs.addEventListener('keydown', (ev) => {
      if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft' && ev.key !== 'Home' && ev.key !== 'End') return;
      ev.preventDefault();
      const order = TOOL_MODES;
      const cur = order.indexOf(S.toolMode);
      let next = cur;
      if (ev.key === 'ArrowRight') next = (cur + 1) % order.length;
      if (ev.key === 'ArrowLeft') next = (cur - 1 + order.length) % order.length;
      if (ev.key === 'Home') next = 0;
      if (ev.key === 'End') next = order.length - 1;
      setToolMode(order[next]);
      const tab = $(`.pdf-mode-tab[data-mode="${order[next]}"]`);
      if (tab) tab.focus();
    });
  }

  const bindLocalDrop = (zone, onFiles) => {
    if (!zone) return;
    ['dragenter', 'dragover'].forEach(evName => zone.addEventListener(evName, (ev) => {
      if (!ev.dataTransfer || !Array.from(ev.dataTransfer.types || []).includes('Files')) return;
      ev.preventDefault(); ev.stopPropagation(); zone.classList.add('dragover');
    }));
    zone.addEventListener('dragleave', (ev) => {
      if (!ev.relatedTarget || !zone.contains(ev.relatedTarget)) zone.classList.remove('dragover');
    });
    zone.addEventListener('drop', (ev) => {
      ev.preventDefault(); ev.stopPropagation(); zone.classList.remove('dragover');
      const files = ev.dataTransfer && ev.dataTransfer.files ? Array.from(ev.dataTransfer.files) : [];
      if (files.length) onFiles(files);
    });
  };
  bindLocalDrop(els.mergeDropzone, (files) => addMergeFiles(files));
  bindLocalDrop(els.splitDropzone, (files) => { if (files[0]) loadSplitFile(files[0]); });
  bindLocalDrop(els.compressDropzone, (files) => { if (files[0]) loadCompressFile(files[0]); });

  // Merge PDF
  if (els.mergeChooseBtn) els.mergeChooseBtn.addEventListener('click', () => els.mergeInput.click());
  if (els.mergeAddMore) els.mergeAddMore.addEventListener('click', () => els.mergeInput.click());
  if (els.mergeInput) els.mergeInput.addEventListener('change', async () => {
    const files = Array.from(els.mergeInput.files || []);
    els.mergeInput.value = '';
    await addMergeFiles(files);
  });
  if (els.mergeClear) els.mergeClear.addEventListener('click', clearMergeList);
  if (els.mergeDownload) els.mergeDownload.addEventListener('click', mergeAndDownload);
  if (els.mergeList) {
    els.mergeList.addEventListener('click', (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest('[data-merge-act]') : null;
      if (!btn) return;
      const id = Number(btn.dataset.id);
      if (btn.dataset.mergeAct === 'up') moveMergeItem(id, -1);
      else if (btn.dataset.mergeAct === 'down') moveMergeItem(id, 1);
      else if (btn.dataset.mergeAct === 'remove') removeMergeItem(id);
    });
    els.mergeList.addEventListener('dragstart', (ev) => {
      if (mergeState.busy) { ev.preventDefault(); return; }
      const item = ev.target && ev.target.closest ? ev.target.closest('.merge-item') : null;
      if (!item) return;
      mergeState.dragId = Number(item.dataset.id);
      item.classList.add('dragging');
      try { ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', String(mergeState.dragId)); } catch (_) { /* ignore */ }
    });
    els.mergeList.addEventListener('dragover', (ev) => {
      if (mergeState.dragId == null) return;
      const item = ev.target && ev.target.closest ? ev.target.closest('.merge-item') : null;
      if (!item) return;
      ev.preventDefault();
      try { ev.dataTransfer.dropEffect = 'move'; } catch (_) { /* ignore */ }
      $$('.merge-item', els.mergeList).forEach(el => el.classList.toggle('drag-over', el === item && el.dataset.id !== String(mergeState.dragId)));
    });
    els.mergeList.addEventListener('drop', (ev) => {
      if (mergeState.dragId == null) return;
      const item = ev.target && ev.target.closest ? ev.target.closest('.merge-item') : null;
      if (!item) return;
      ev.preventDefault(); ev.stopPropagation();
      moveMergeIdTo(Number(item.dataset.id));
    });
    els.mergeList.addEventListener('dragend', () => {
      mergeState.dragId = null;
      $$('.merge-item', els.mergeList).forEach(el => el.classList.remove('dragging', 'drag-over'));
    });
  }

  // Split / Extract PDF
  if (els.splitChooseBtn) els.splitChooseBtn.addEventListener('click', () => els.splitInput.click());
  if (els.splitInput) els.splitInput.addEventListener('change', () => {
    const f = els.splitInput.files && els.splitInput.files[0];
    els.splitInput.value = '';
    if (f) loadSplitFile(f);
  });
  if (els.splitClose) els.splitClose.addEventListener('click', closeSplitFile);
  if (els.splitRange) {
    els.splitRange.addEventListener('input', () => {
      if (!splitState.bytes) return;
      const parsed = parseSplitRange(els.splitRange.value, splitState.total);
      if (parsed.error) {
        splitState.selected = new Set();
        updateSplitUI();
        setModeStatus(els.splitStatus, t('split_range_invalid', { total: splitState.total }), 'error');
        return;
      }
      setSplitSelection(parsed.indices, { syncInput: false });
    });
    els.splitRange.addEventListener('change', () => {
      if (!splitState.bytes) return;
      const parsed = parseSplitRange(els.splitRange.value, splitState.total);
      if (!parsed.error) els.splitRange.value = pageRangesString(parsed.indices);
    });
  }
  if (els.splitGrid) els.splitGrid.addEventListener('click', (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest('.split-thumb') : null;
    if (!btn) return;
    const i = Number(btn.dataset.splitPage);
    if (!Number.isInteger(i)) return;
    const next = new Set(splitState.selected);
    if (next.has(i)) next.delete(i); else next.add(i);
    setSplitSelection(Array.from(next), { syncInput: true });
  });
  if (els.splitSelectAll) els.splitSelectAll.addEventListener('click', () => setSplitSelection(splitState.pages.map((_, i) => i), { syncInput: true }));
  if (els.splitSelectNone) els.splitSelectNone.addEventListener('click', () => setSplitSelection([], { syncInput: true }));
  if (els.splitExtractBtn) els.splitExtractBtn.addEventListener('click', extractSplitPdf);
  if (els.splitEachBtn) els.splitEachBtn.addEventListener('click', splitEachSelected);

  // Compress / Optimize PDF
  if (els.compressChooseBtn) els.compressChooseBtn.addEventListener('click', () => els.compressInput.click());
  if (els.compressInput) els.compressInput.addEventListener('change', () => {
    const f = els.compressInput.files && els.compressInput.files[0];
    els.compressInput.value = '';
    if (f) loadCompressFile(f);
  });
  if (els.compressClose) els.compressClose.addEventListener('click', closeCompressFile);
  if (els.compressMode) els.compressMode.addEventListener('change', () => updateCompressUI(true));
  if (els.compressDpi) els.compressDpi.addEventListener('change', () => invalidateCompressResult(false));
  if (els.compressQuality) els.compressQuality.addEventListener('change', () => invalidateCompressResult(false));
  if (els.compressRun) els.compressRun.addEventListener('click', runCompressDownload);
  if (els.compressDownloadAnyway) els.compressDownloadAnyway.addEventListener('click', downloadCompressAnyway);

  // Toolbar tools
  els.toolText.addEventListener('click', () => setTool('text'));
  els.toolCheck.addEventListener('click', () => setTool('check'));
  els.toolDate.addEventListener('click', () => setTool('date'));
  els.toolSignature.addEventListener('click', () => setTool('signature'));
  els.toolInitials.addEventListener('click', () => setTool('initials'));
  els.toolRedact.addEventListener('click', () => setTool('redact'));
  els.undoBtn.addEventListener('click', undo);
  els.hintCancel.addEventListener('click', () => { disarmTool(); });

  els.flattenToggle.addEventListener('change', () => { S.flatten = els.flattenToggle.checked; updateFlattenUI(); });
  els.dpiSelect.addEventListener('change', () => {
    const want = Number(els.dpiSelect.value) || 200;
    if (want === 300 && !pro.active) {
      // 300 DPI redaction is a Pro feature: revert the select and open the license modal.
      const back = S.dpi === 300 ? 200 : S.dpi;
      els.dpiSelect.value = String(back);
      S.dpi = back;
      track('pro_gate_click', { feature: 'dpi_300' });
      openProModal('dpi_300', t('pro_gate_dpi'));
      return;
    }
    S.dpi = want;
  });
  els.downloadBtn.addEventListener('click', exportPdf);
  els.closeBtn.addEventListener('click', () => {
    if (S.busy) return;
    resetWorkspace();
    els.workspace.hidden = true;
    els.dropzone.hidden = false;
    setLoadError('');
  });

  // Pro license modal & CTA tracking
  if (els.proActivateBtn) els.proActivateBtn.addEventListener('click', () => openProModal('section_activate'));
  if (els.proModalClose) els.proModalClose.addEventListener('click', closeProModal);
  if (els.proModal) els.proModal.addEventListener('pointerdown', (ev) => { if (ev.target === els.proModal) closeProModal(); });
  if (els.btnActivate) els.btnActivate.addEventListener('click', () => activateLicense(els.licenseKeyInput ? els.licenseKeyInput.value : ''));
  if (els.licenseKeyInput) els.licenseKeyInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') { ev.preventDefault(); activateLicense(els.licenseKeyInput.value); }
  });
  if (els.btnDeactivate) els.btnDeactivate.addEventListener('click', () => deactivatePro(false));
  document.addEventListener('click', (ev) => {
    const buy = ev.target && ev.target.closest ? ev.target.closest('[data-pro-buy]') : null;
    if (buy) track('pro_cta_click', { placement: buy.getAttribute('data-pro-buy') || 'unknown' });
  });

  // Batch queue (Pro)
  if (els.toolBatch) els.toolBatch.addEventListener('click', () => openBatchPanel('toolbar'));
  if (els.dropBatchBtn) els.dropBatchBtn.addEventListener('click', () => openBatchPanel('dropzone'));
  if (els.batchClose) els.batchClose.addEventListener('click', closeBatchPanel);
  if (els.batchActivate) els.batchActivate.addEventListener('click', () => openProModal('batch_activate'));
  if (els.batchAddBtn) els.batchAddBtn.addEventListener('click', () => { if (els.batchInput) els.batchInput.click(); });
  if (els.batchInput) els.batchInput.addEventListener('change', async () => {
    await addBatchFiles(els.batchInput.files);
    els.batchInput.value = '';
  });
  if (els.batchSigNew) els.batchSigNew.addEventListener('click', () => {
    if (!pro.active) { openProModal('batch', t('batch_locked_d')); return; }
    S.sigForBatch = true;
    openSigModal('signature');
  });
  if (els.batchPage) els.batchPage.addEventListener('change', () => { batch.page = els.batchPage.value === 'first' ? 'first' : 'last'; });
  if (els.batchPos) els.batchPos.addEventListener('change', () => { batch.pos = els.batchPos.value || 'br'; });
  if (els.batchWidth) els.batchWidth.addEventListener('input', () => {
    batch.widthPt = Number(els.batchWidth.value) || 160;
    if (els.batchWidthVal) els.batchWidthVal.textContent = `${batch.widthPt} pt`;
  });
  if (els.batchDate) els.batchDate.addEventListener('change', () => { batch.addDate = !!els.batchDate.checked; });
  if (els.batchFlatten) els.batchFlatten.addEventListener('change', () => { batch.flatten = !!els.batchFlatten.checked; });
  if (els.batchProcess) els.batchProcess.addEventListener('click', processBatchAll);
  if (els.batchZip) els.batchZip.addEventListener('click', downloadBatchZip);
  if (els.batchClear) els.batchClear.addEventListener('click', clearBatch);

  // Sidebar fields & annotations
  els.fieldsList.addEventListener('input', onFieldsListInput);
  els.fieldsList.addEventListener('change', onFieldsListInput);
  els.fieldsList.addEventListener('click', onFieldsListClick);
  els.fieldsList.addEventListener('focusin', (ev) => {
    const tgt = ev.target;
    if (tgt && tgt.dataset && tgt.dataset.fieldInput != null) {
      const fi = Number(tgt.dataset.fieldInput);
      if (!S.fieldSnapshots[fi]) S.fieldSnapshots[fi] = snapshotJSON();
    }
  });
  els.fieldsList.addEventListener('focusout', (ev) => {
    const tgt = ev.target;
    if (tgt && tgt.dataset && tgt.dataset.fieldInput != null) {
      const fi = Number(tgt.dataset.fieldInput);
      if (S.fieldSnapshots[fi]) { pushHistorySnapshot(S.fieldSnapshots[fi]); delete S.fieldSnapshots[fi]; }
    }
  });
  els.annList.addEventListener('click', onAnnListClick);

  // Property panel
  els.propText.addEventListener('focus', captureEditSnapshot);
  els.propSize.addEventListener('focus', captureEditSnapshot);
  els.propWidth.addEventListener('focus', captureEditSnapshot);
  els.propColor.addEventListener('focus', captureEditSnapshot);
  els.propText.addEventListener('input', onPropTextInput);
  els.propSize.addEventListener('input', onPropSizeInput);
  els.propWidth.addEventListener('input', onPropWidthInput);
  els.propColor.addEventListener('input', onPropColorInput);
  els.propText.addEventListener('change', commitEditSnapshot);
  els.propSize.addEventListener('change', commitEditSnapshot);
  els.propWidth.addEventListener('change', commitEditSnapshot);
  els.propColor.addEventListener('change', commitEditSnapshot);
  els.propText.addEventListener('blur', commitEditSnapshot);
  els.propSize.addEventListener('blur', commitEditSnapshot);
  els.propWidth.addEventListener('blur', commitEditSnapshot);
  els.propColor.addEventListener('blur', commitEditSnapshot);
  els.propDelete.addEventListener('click', () => { if (S.selectedId != null) deleteElement(S.selectedId); });

  // Keyboard
  window.addEventListener('keydown', (ev) => {
    const tag = (ev.target && ev.target.tagName) || '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (ev.target && ev.target.isContentEditable);
    if (ev.key === 'Escape') {
      if (els.proModal && !els.proModal.hidden) { closeProModal(); return; }
      if (!els.sigModal.hidden) { closeSigModal(); return; }
      if (S.activeTool) { disarmTool(); return; }
      if (S.selectedId != null) select(null);
      return;
    }
    if (!typing && (ev.key === 'Delete' || ev.key === 'Backspace') && S.selectedId != null && els.sigModal.hidden) {
      ev.preventDefault();
      deleteElement(S.selectedId);
      return;
    }
    if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && ev.key.toLowerCase() === 'z' && !typing && els.sigModal.hidden) {
      ev.preventDefault();
      undo();
    }
  });

  // Signature modal
  els.sigTabDraw.addEventListener('click', () => setSigTab('draw'));
  els.sigTabType.addEventListener('click', () => setSigTab('type'));
  els.sigClear.addEventListener('click', clearSigPad);
  els.sigCancel.addEventListener('click', closeSigModal);
  els.sigClose.addEventListener('click', closeSigModal);
  els.sigUse.addEventListener('click', onSigUse);
  els.sigNameInput.addEventListener('input', onSigNameInput);
  els.sigInitialsInput.addEventListener('input', () => {
    S.sigInitialsTouched = true;
    refreshTypePreview();
  });
  els.sigFontSelect.addEventListener('change', refreshTypePreview);
  els.sigModal.addEventListener('pointerdown', (ev) => { if (ev.target === els.sigModal) closeSigModal(); });
  els.sigPad.addEventListener('pointerdown', onSigPadDown);
  els.sigPad.addEventListener('pointermove', onSigPadMove);
  els.sigPad.addEventListener('pointerup', onSigPadUp);
  els.sigPad.addEventListener('pointercancel', onSigPadUp);

  window.addEventListener('resize', onWindowResize);
}

function init() {
  cacheEls();
  loadSavedSignatures();
  S.lang = detectLang();
  bindEvents();
  setLang(S.lang);
  updateFileMeta();
  updateUndoBtn();
  updateFlattenUI();
  S.dpi = Number(els.dpiSelect?.value) || 200;
  setToolMode(getInitialToolMode(), { initial: true });
  updateMergeUI();
  updateCompressUI(false);
  initPro();
  // Warm the body font in the background? No — lazy-load only when Korean text is used.
  window.__signlane = {
    S, exportPdf, loadPdfBytes, pro: () => pro, batch,
    activateLicense, openProModal, closeProModal, processBatchAll, downloadBatchZip,
    setToolMode, mergeState, splitState, compressState,
    addMergeFiles, mergeAndDownload, loadSplitFile, extractSplitPdf, splitEachSelected,
    loadCompressFile, runCompressDownload, parseSplitRange, pageRangesString,
  };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
