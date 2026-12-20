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
    pro_kicker: 'Pro', pro_title: 'SignLane Pro', pro_badge: 'Planned',
    pro_lead: 'A one-time $9 upgrade for heavier paperwork — coming later. The free tool stays free and unlimited.',
    pro1: 'Batch mode for multiple PDFs with a ZIP download', pro2: 'Certificate-based digital signatures (.p12 / .pfx, processed locally)', pro3: 'Ready-made form templates (W-9, rental agreements and more)', pro4: 'Large-file handling and 300 DPI batch redaction',
    pro_note: 'Pro is not on sale yet. There is no payment link on this page.',
    faq_cta: 'Read the FAQ',
    footer_tagline: '100% in your browser. No uploads, no accounts, no tracking.',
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
  },
  ko: {
    nav_how: '작동 방식', nav_why: 'SignLane인 이유', nav_pro: 'Pro', nav_faq: 'FAQ', nav_about: '소개', nav_privacy: '개인정보', nav_open: 'PDF 열기',
    lang_label: '언어',
    hero_eyebrow: '100% 기기 내 PDF 작성·서명 · 아무것도 업로드되지 않습니다',
    hero_h1: 'PDF <span class="grad">작성·서명·영구 삭제</span>를 브라우저에서',
    hero_lead: '입력 가능한 양식을 채우고, 텍스트·체크·날짜·서명을 넣고, 민감한 내용은 진짜로 지우세요. 모두 브라우저 탭 안에서 처리됩니다. 업로드 없음, 가입 없음, 하루 횟수 제한 없음.',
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
    pro_kicker: 'Pro', pro_title: 'SignLane Pro', pro_badge: '출시 예정',
    pro_lead: '문서가 많은 분을 위한 일회성 $9 업그레이드 — 나중에 출시됩니다. 무료 도구는 계속 무료·무제한입니다.',
    pro1: '여러 PDF 일괄 처리 + ZIP 내보내기', pro2: '인증서 기반 디지털 서명(.p12/.pfx, 로컬 처리)', pro3: '자주 쓰는 양식 템플릿(W-9, 임대차계약서 등)', pro4: '대용량 파일 처리 및 300 DPI 일괄 레닥션',
    pro_note: 'Pro는 아직 판매하지 않습니다. 이 페이지에는 결제 링크가 없습니다.',
    faq_cta: '자주 묻는 질문 보기',
    footer_tagline: '100% 브라우저 안에서. 업로드·계정·추적 없음.',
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
  },
  ja: {
    nav_how: '使い方', nav_why: 'SignLaneの理由', nav_pro: 'Pro', nav_faq: 'FAQ', nav_about: '概要', nav_privacy: 'プライバシー', nav_open: 'PDFを開く',
    lang_label: '言語',
    hero_eyebrow: '100% 端末内でPDF入力・署名 · 何もアップロードされません',
    hero_h1: 'PDFの<span class="grad">入力・署名・完全削除</span>をブラウザで',
    hero_lead: '入力可能なフォームを埋め、テキスト・チェック・日付・署名を追加し、機密情報は本当に消去。すべてブラウザのタブ内で処理されます。アップロードなし、登録なし、回数制限なし。',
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
    pro_kicker: 'Pro', pro_title: 'SignLane Pro', pro_badge: '予定',
    pro_lead: '書類が多い方向けの買い切り$9アップグレード — 後日提供予定。無料ツールは無料・無制限のままです。',
    pro1: '複数PDFの一括処理＋ZIP出力', pro2: '証明書ベースのデジタル署名（.p12/.pfx、ローカル処理）', pro3: '定番フォームテンプレート（W-9、賃貸契約書など）', pro4: '大容量ファイル対応・300 DPI一括赤塗り',
    pro_note: 'Proはまだ販売していません。このページに決済リンクはありません。',
    faq_cta: 'FAQを読む',
    footer_tagline: '100% ブラウザ内。アップロード・アカウント・追跡なし。',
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
  },
  es: {
    nav_how: 'Cómo funciona', nav_why: 'Por qué SignLane', nav_pro: 'Pro', nav_faq: 'FAQ', nav_about: 'Acerca de', nav_privacy: 'Privacidad', nav_open: 'Abrir un PDF',
    lang_label: 'Idioma',
    hero_eyebrow: 'Relleno y firma de PDF 100 % en tu dispositivo · Nada se sube',
    hero_h1: 'Rellena, firma y <span class="grad">redacta para siempre</span> tus PDF',
    hero_lead: 'Completa formularios, añade texto, marcas, fechas y firmas, y borra de verdad la información sensible: todo dentro de tu navegador. Sin subidas, sin registro y sin límite diario.',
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
    pro_kicker: 'Pro', pro_title: 'SignLane Pro', pro_badge: 'Planeado',
    pro_lead: 'Una mejora única de $9 para mucho papeleo, disponible más adelante. La herramienta gratuita sigue siendo gratis y sin límites.',
    pro1: 'Procesamiento por lotes de varios PDF con descarga ZIP', pro2: 'Firmas digitales con certificado (.p12 / .pfx, procesadas localmente)', pro3: 'Plantillas listas (W-9, contratos de alquiler y más)', pro4: 'Archivos grandes y redacción por lotes a 300 DPI',
    pro_note: 'Pro todavía no está a la venta. Esta página no tiene enlace de pago.',
    faq_cta: 'Leer las preguntas frecuentes',
    footer_tagline: '100 % en tu navegador. Sin subidas, cuentas ni rastreo.',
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
  },
  de: {
    nav_how: 'Funktionsweise', nav_why: 'Warum SignLane', nav_pro: 'Pro', nav_faq: 'FAQ', nav_about: 'Über uns', nav_privacy: 'Datenschutz', nav_open: 'PDF öffnen',
    lang_label: 'Sprache',
    hero_eyebrow: '100 % PDF-Ausfüllen & Signieren auf dem Gerät · Nichts wird hochgeladen',
    hero_h1: 'PDFs ausfüllen, signieren & <span class="grad">dauerhaft schwärzen</span>',
    hero_lead: 'Ausfüllbare Formulare ausfüllen, Text, Häkchen, Datum und Unterschriften hinzufügen und sensible Angaben wirklich löschen – alles im Browser-Tab. Kein Upload, keine Anmeldung, kein Tageslimit.',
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
    pro_kicker: 'Pro', pro_title: 'SignLane Pro', pro_badge: 'Geplant',
    pro_lead: 'Ein einmaliges $9-Upgrade für viel Papierkram – kommt später. Das kostenlose Tool bleibt kostenlos und unbegrenzt.',
    pro1: 'Stapelverarbeitung mehrerer PDFs mit ZIP-Download', pro2: 'Zertifikatsbasierte digitale Signaturen (.p12 / .pfx, lokal verarbeitet)', pro3: 'Fertige Formularvorlagen (W-9, Mietverträge u. a.)', pro4: 'Große Dateien und 300-DPI-Schwärzung im Stapel',
    pro_note: 'Pro ist noch nicht erhältlich. Auf dieser Seite gibt es keinen Zahlungslink.',
    faq_cta: 'FAQ lesen',
    footer_tagline: '100 % im Browser. Keine Uploads, kein Konto, kein Tracking.',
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
  },
};

const SUPPORTED_LANGS = ['en', 'ko', 'ja', 'es', 'de'];

/* ====================================================================== */
/*  State & DOM                                                           */
/* ====================================================================== */

const S = {
  lang: 'en',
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
};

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
    'sigTabDraw', 'sigTabType',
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
  if (S.elements.some(e => e.kind === 'date')) {
    // Dates stamped earlier keep their text; only new stamps use the new locale.
  }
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
  if (sig.remember) {
    const exists = S.savedSigs.some(s => s.dataUrl === sig.dataUrl);
    if (!exists) {
      S.savedSigs.push({ dataUrl: sig.dataUrl, aspect: sig.aspect, kind: sig.kind });
      persistSavedSignatures();
    }
  }
  pushHistorySnapshot(snap);
  disarmTool();
  renderAnnotations(); renderAnnList(); updateFlattenUI();
  select(el.id);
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
    if (sig.remember) { S.savedSigs.push({ dataUrl: sig.dataUrl, aspect: sig.aspect, kind: sig.kind }); persistSavedSignatures(); }
    pushHistorySnapshot(snap);
    S.activeTool = null;
    S.pendingSig = null;
    updateToolButtons(); updateHint();
    renderAnnotations(); renderAnnList(); updateFlattenUI();
    select(el.id);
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
      if (els.workspace.hidden === false) return;
      if (!ev.dataTransfer || !Array.from(ev.dataTransfer.types || []).includes('Files')) return;
      prevent(ev);
      dz.classList.add('dragover');
    });
  });
  window.addEventListener('dragleave', (ev) => {
    if (ev.target === document || ev.relatedTarget === null) dz.classList.remove('dragover');
  });
  window.addEventListener('drop', (ev) => {
    if (els.workspace.hidden === false) return;
    if (!ev.dataTransfer) return;
    prevent(ev);
    dz.classList.remove('dragover');
    const f = ev.dataTransfer.files && ev.dataTransfer.files[0];
    if (f) handleFile(f);
  });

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
  els.dpiSelect.addEventListener('change', () => { S.dpi = Number(els.dpiSelect.value) || 200; });
  els.downloadBtn.addEventListener('click', exportPdf);
  els.closeBtn.addEventListener('click', () => {
    if (S.busy) return;
    resetWorkspace();
    els.workspace.hidden = true;
    els.dropzone.hidden = false;
    setLoadError('');
  });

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
  // Warm the body font in the background? No — lazy-load only when Korean text is used.
  window.__signlane = { S, exportPdf, loadPdfBytes };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
