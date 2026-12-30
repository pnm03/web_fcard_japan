import { bindKanaInput } from "./kana-ime.js";

export const SHEETS_STEALTH_TITLE = "Ke_hoach_cong_viec_Q4_2026.xlsx - Google Trang tính";

export const SHEETS_FAVICON_DATA_URI =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">' +
      '<path d="M24 3H10C7.8 3 6 4.8 6 7v26c0 2.2 1.8 4 4 4h20c2.2 0 4-1.8 4-4V13L24 3z" fill="#0f9d58"/>' +
      '<path d="M24 3v10h10L24 3z" fill="#87ceac"/>' +
      '<rect x="11" y="18" width="18" height="12" rx="1" fill="none" stroke="#ffffff" stroke-width="2"/>' +
      '<line x1="11" y1="22" x2="29" y2="22" stroke="#ffffff" stroke-width="1.6"/>' +
      '<line x1="11" y1="26" x2="29" y2="26" stroke="#ffffff" stroke-width="1.6"/>' +
      '<line x1="18" y1="18" x2="18" y2="30" stroke="#ffffff" stroke-width="1.6"/>' +
    "</svg>"
  );

export const FAKE_DATA_STEP = 25;
export const MAX_FAKE_ROWS = 200;
export const LEAD_FAKE_ROW_COUNT = 6;
const FAKE_ROWS_STORAGE_KEY = "nihongo_sheets_fake_row_count";
const STEALTH_STYLE_STORAGE_KEY_V1 = "nihongo_sheets_stealth_style_v1";
const STEALTH_STYLE_STORAGE_KEY = "nihongo_sheets_stealth_style_v2";

export const DEFAULT_STEALTH_STYLE = Object.freeze({
  preset: "default",
  studyOpacity: 100,
  tableOpacity: 100,
  studyBlur: 0,
  fontSize: 12.5,
  studyTextColor: "#1f1f1f",
  gridBgColor: "#ffffff",
  activeOutlineColor: "#1a73e8",
  inputOpacity: 100,
  inputBlur: 0,
  inputFontSize: 12.5,
  inputTextColor: "#1f1f1f",
  inputBgColor: "",
  maskAnsweredColC: true,
  maskTypingChars: false,
  interleaveFake: true,
  hideUpcoming: true,
  maskLabels: true,
  dimInactive: false,
  mutedBadges: false,
  hideAudioPrompt: false
});

export const STEALTH_STYLE_PRESETS = Object.freeze({
  default: Object.freeze({ ...DEFAULT_STEALTH_STYLE }),
  subtle: Object.freeze({
    preset: "subtle",
    studyOpacity: 55,
    tableOpacity: 95,
    studyBlur: 0,
    fontSize: 11.5,
    studyTextColor: "#6b7280",
    gridBgColor: "#f8f9fa",
    activeOutlineColor: "#9aa0a6",
    inputOpacity: 40,
    inputBlur: 0.5,
    inputFontSize: 11,
    inputTextColor: "#80868b",
    inputBgColor: "#f8f9fa",
    maskAnsweredColC: true,
    maskTypingChars: false,
    interleaveFake: true,
    hideUpcoming: true,
    maskLabels: true,
    dimInactive: false,
    mutedBadges: true,
    hideAudioPrompt: false
  }),
  ultra: Object.freeze({
    preset: "ultra",
    studyOpacity: 32,
    tableOpacity: 85,
    studyBlur: 0.5,
    fontSize: 10.5,
    studyTextColor: "#9aa0a6",
    gridBgColor: "#eff1f3",
    activeOutlineColor: "#d2d6dc",
    inputOpacity: 20,
    inputBlur: 1.5,
    inputFontSize: 9.5,
    inputTextColor: "#bfc4cb",
    inputBgColor: "#eceff3",
    maskAnsweredColC: true,
    maskTypingChars: false,
    interleaveFake: true,
    hideUpcoming: true,
    maskLabels: true,
    dimInactive: true,
    mutedBadges: true,
    hideAudioPrompt: false
  }),
  dark: Object.freeze({
    preset: "dark",
    studyOpacity: 60,
    tableOpacity: 92,
    studyBlur: 0,
    fontSize: 12,
    studyTextColor: "#9aa0a6",
    gridBgColor: "#1e1f22",
    activeOutlineColor: "#5f6368",
    inputOpacity: 45,
    inputBlur: 0,
    inputFontSize: 11,
    inputTextColor: "#7c828d",
    inputBgColor: "#1e1f22",
    maskAnsweredColC: true,
    maskTypingChars: false,
    interleaveFake: true,
    hideUpcoming: true,
    maskLabels: true,
    dimInactive: false,
    mutedBadges: true,
    hideAudioPrompt: false
  })
});

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function normalizeHexColor(value, fallback) {
  const raw = String(value || "").trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(raw)) return raw;
  return fallback;
}

export function isDarkHexColor(hex) {
  const clean = normalizeHexColor(hex, "#ffffff");
  const r = parseInt(clean.slice(1, 3), 16);
  const g = parseInt(clean.slice(3, 5), 16);
  const b = parseInt(clean.slice(5, 7), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.45;
}

export function normalizeStealthStyle(raw = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  const preset = Object.prototype.hasOwnProperty.call(STEALTH_STYLE_PRESETS, src.preset)
    ? src.preset
    : "custom";
  const base = STEALTH_STYLE_PRESETS[preset] || DEFAULT_STEALTH_STYLE;
  const rawInputBg = src.inputBgColor === undefined ? base.inputBgColor : String(src.inputBgColor || "").trim().toLowerCase();
  const inputBgColor = rawInputBg === "" ? "" : normalizeHexColor(rawInputBg, "");
  return {
    preset,
    studyOpacity: Math.round(clampNumber(src.studyOpacity, 10, 100, base.studyOpacity)),
    tableOpacity: Math.round(clampNumber(src.tableOpacity, 15, 100, base.tableOpacity)),
    studyBlur: Math.round(clampNumber(src.studyBlur, 0, 4, base.studyBlur) * 2) / 2,
    fontSize: Math.round(clampNumber(src.fontSize, 9.5, 15, base.fontSize) * 2) / 2,
    studyTextColor: normalizeHexColor(src.studyTextColor, base.studyTextColor),
    gridBgColor: normalizeHexColor(src.gridBgColor, base.gridBgColor),
    activeOutlineColor: normalizeHexColor(src.activeOutlineColor, base.activeOutlineColor),
    inputOpacity: Math.round(clampNumber(src.inputOpacity, 5, 100, base.inputOpacity)),
    inputBlur: Math.round(clampNumber(src.inputBlur, 0, 6, base.inputBlur) * 2) / 2,
    inputFontSize: Math.round(clampNumber(src.inputFontSize, 8, 15, base.inputFontSize) * 2) / 2,
    inputTextColor: normalizeHexColor(src.inputTextColor, base.inputTextColor),
    inputBgColor,
    maskAnsweredColC: src.maskAnsweredColC === undefined ? base.maskAnsweredColC : Boolean(src.maskAnsweredColC),
    maskTypingChars: src.maskTypingChars === undefined ? base.maskTypingChars : Boolean(src.maskTypingChars),
    interleaveFake: src.interleaveFake === undefined ? base.interleaveFake : Boolean(src.interleaveFake),
    hideUpcoming: src.hideUpcoming === undefined ? base.hideUpcoming : Boolean(src.hideUpcoming),
    maskLabels: src.maskLabels === undefined ? base.maskLabels : Boolean(src.maskLabels),
    dimInactive: src.dimInactive === undefined ? base.dimInactive : Boolean(src.dimInactive),
    mutedBadges: src.mutedBadges === undefined ? base.mutedBadges : Boolean(src.mutedBadges),
    hideAudioPrompt: src.hideAudioPrompt === undefined ? base.hideAudioPrompt : Boolean(src.hideAudioPrompt)
  };
}

export function disguiseProjectTag(projectName = "", fallbackIndex = 0) {
  const text = String(projectName || "").trim();
  const numMatch = text.match(/(\d+)/);
  if (numMatch) {
    return `KH-${numMatch[1].padStart(2, "0")}`;
  }
  const codes = ["OPS-Q4", "ERP-02", "FIN-12", "LOG-04", "QMS-01"];
  return codes[Math.abs(fallbackIndex) % codes.length];
}

export const BOSS_REPORT_ROWS = [
  { a: "PRJ-201", b: "Rà soát tiến độ triển khai hệ thống ERP giai đoạn 2", c: "145,000,000 ₫", amount: 145000000, d: "Đang chạy", cls: "gs-status-ok", e: "Đúng hạn", f: "23/12" },
  { a: "PRJ-202", b: "Đối chiếu chứng từ thanh toán nhà cung cấp T12", c: "82,450,000 ₫", amount: 82450000, d: "Hoàn thành", cls: "gs-status-ok", e: "Đã duyệt", f: "22/12" },
  { a: "PRJ-203", b: "Cập nhật báo cáo tồn kho chi nhánh miền Bắc", c: "218,300,000 ₫", amount: 218300000, d: "Chờ soát", cls: "gs-status-retry", e: "Kiểm tra số", f: "23/12" },
  { a: "PRJ-204", b: "Tổng hợp KPI nhóm Vận hành quý 4/2026", c: "96.4%", amount: 0, d: "Đạt KPI", cls: "gs-status-ok", e: "+2.1% QoQ", f: "23/12" },
  { a: "PRJ-205", b: "Lập dự trù ngân sách bảo trì hạ tầng Q1/2027", c: "310,000,000 ₫", amount: 310000000, d: "Đang lập", cls: "gs-status-active", e: "Chờ CFO", f: "23/12" },
  { a: "PRJ-206", b: "Kiểm thử quy trình phê duyệt đơn mua sắm nội bộ", c: "18 / 20 mục", amount: 0, d: "Đang chạy", cls: "gs-status-ok", e: "90%", f: "21/12" },
  { a: "PRJ-207", b: "Rà soát hợp đồng gia hạn bản quyền phần mềm", c: "64,800,000 ₫", amount: 64800000, d: "Cần ký", cls: "gs-status-retry", e: "Hạn 28/12", f: "20/12" },
  { a: "PRJ-208", b: "Chuẩn hóa mẫu biên bản họp định kỳ phòng ban", c: "100%", amount: 0, d: "Hoàn thành", cls: "gs-status-ok", e: "Đã gửi", f: "19/12" },
  { a: "PRJ-209", b: "Đào tạo nhân sự mới sử dụng quy trình nội bộ", c: "12 nhân sự", amount: 0, d: "Hoàn thành", cls: "gs-status-ok", e: "Đợt 2", f: "18/12" },
  { a: "PRJ-210", b: "Tổng kết chi phí vận hành văn phòng tháng 12", c: "463,950,000 ₫", amount: 463950000, d: "Đang chốt", cls: "gs-status-pending", e: "Dự kiến", f: "23/12" }
];

const FAKE_PREFIXES = ["PRJ", "FIN", "OPS", "ERP", "KPI", "PUR", "LOG", "ADM", "QMS", "CRM"];
const FAKE_ACTIONS = [
  "Rà soát tiến độ",
  "Đối chiếu chứng từ",
  "Tổng hợp báo cáo",
  "Kiểm thử quy trình",
  "Cập nhật định mức",
  "Phê duyệt đề xuất",
  "Kiểm kê tồn kho",
  "Chuẩn hóa dữ liệu",
  "Đánh giá nhà cung cấp",
  "Lập kế hoạch chi phí",
  "Nghiệm thu hạng mục",
  "Hoàn thiện hồ sơ",
  "Theo dõi công nợ",
  "Tối ưu vận hành"
];
const FAKE_DOMAINS = [
  "hệ thống ERP giai đoạn 2",
  "thanh toán đối tác tháng 12",
  "chi nhánh miền Bắc",
  "nhóm Vận hành quý 4",
  "hạ tầng CNTT Q1/2027",
  "mua sắm nội bộ định kỳ",
  "bản quyền phần mềm doanh nghiệp",
  "quy trình ISO nội bộ",
  "kho vận & giao nhận",
  "ngân sách vận hành Q4",
  "hợp đồng dịch vụ bảo trì",
  "đào tạo nhân sự mới",
  "chi phí hành chính văn phòng",
  "hệ thống báo cáo quản trị"
];
const FAKE_STATUSES = [
  { d: "Hoàn thành", cls: "gs-status-ok", e: "Đã duyệt" },
  { d: "Đang chạy", cls: "gs-status-ok", e: "Đúng hạn" },
  { d: "Đạt KPI", cls: "gs-status-ok", e: "+2.4% QoQ" },
  { d: "Đang lập", cls: "gs-status-active", e: "Chờ soát" },
  { d: "Chờ duyệt", cls: "gs-status-retry", e: "Hạn 29/12" },
  { d: "Cần đối chiếu", cls: "gs-status-retry", e: "Kiểm tra số" },
  { d: "Đang chốt", cls: "gs-status-pending", e: "Dự kiến" }
];

function formatVnd(amount) {
  return `${Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")} ₫`;
}

export function generateFakeBusinessRows(count = 10, offset = 0) {
  const safeCount = Math.max(0, Math.min(1200, Math.trunc(Number(count) || 0)));
  const batchSuffixes = ["", " (Đợt 2)", " - Khối vận hành", " (T12)", " - Chi nhánh HCM"];
  const comboCycle = FAKE_ACTIONS.length * FAKE_DOMAINS.length;
  const rows = [];
  for (let i = 0; i < safeCount; i++) {
    const seq = offset + i;
    if (seq < BOSS_REPORT_ROWS.length) {
      rows.push({ ...BOSS_REPORT_ROWS[seq] });
      continue;
    }
    const extraIdx = seq - BOSS_REPORT_ROWS.length;
    const prefix = FAKE_PREFIXES[extraIdx % FAKE_PREFIXES.length];
    const codeNum = 211 + extraIdx;
    const action = FAKE_ACTIONS[(extraIdx * 5 + 1) % FAKE_ACTIONS.length];
    const domain = FAKE_DOMAINS[(extraIdx * 3 + Math.floor(extraIdx / FAKE_ACTIONS.length)) % FAKE_DOMAINS.length];
    const batchSuffix = batchSuffixes[Math.floor(extraIdx / comboCycle) % batchSuffixes.length];
    const statusObj = FAKE_STATUSES[(extraIdx * 3 + 2) % FAKE_STATUSES.length];
    const day = 4 + ((extraIdx * 7) % 25);
    const dateStr = `${String(day).padStart(2, "0")}/12`;

    const kind = extraIdx % 5;
    let c = "";
    let amount = 0;
    if (kind === 0 || kind === 1 || kind === 3) {
      amount = (18 + ((extraIdx * 29 + 11) % 240)) * 500000;
      c = formatVnd(amount);
    } else if (kind === 2) {
      const pct = (84 + ((extraIdx * 13) % 160) / 10).toFixed(1);
      c = `${pct}%`;
    } else {
      const total = 10 + (extraIdx % 16);
      const done = Math.max(4, total - (extraIdx % 4));
      c = `${done} / ${total} mục`;
    }

    rows.push({
      a: `${prefix}-${codeNum}`,
      b: `${action} ${domain}${batchSuffix}`,
      c,
      amount,
      d: statusObj.d,
      cls: statusObj.cls,
      e: statusObj.e,
      f: dateStr
    });
  }
  return rows;
}

function createSeededRandom(seed = 1) {
  let a = (Math.trunc(Number(seed)) || 1) >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatUnifiedRowCode(slotIdx) {
  const prefix = FAKE_PREFIXES[slotIdx % FAKE_PREFIXES.length];
  return `${prefix}-${201 + slotIdx}`;
}

export function buildInterleavedRowPlan(questionCount = 0, extraFakeRowCount = 0, options = {}) {
  const qCount = Math.max(0, Math.trunc(Number(questionCount) || 0));
  const extraFake = Math.max(0, Math.trunc(Number(extraFakeRowCount) || 0));
  const interleave = options.interleave !== false;

  if (!interleave || qCount === 0) {
    const plan = [];
    for (let i = 0; i < qCount; i++) {
      plan.push({
        type: "question",
        questionIndex: i,
        disguiseFakeIndex: extraFake + i,
        sheetRowNum: i + 2,
        rowCode: formatUnifiedRowCode(i)
      });
    }
    for (let f = 0; f < extraFake; f++) {
      const slotIdx = qCount + f;
      plan.push({
        type: "fake",
        fakeIndex: f,
        sheetRowNum: slotIdx + 2,
        rowCode: formatUnifiedRowCode(slotIdx)
      });
    }
    return plan;
  }

  const rand = createSeededRandom(options.seed || 1);
  const randInt = (min, max) => min + Math.floor(rand() * (max - min + 1));

  const buckets = new Array(qCount + 1).fill(0);
  // 2..5 dòng ERP giả ở đầu bảng
  buckets[0] = randInt(2, 5);
  // 1..4 dòng ERP giả xen kẽ ngẫu nhiên giữa mọi cặp câu hỏi (tối đa 3 nếu bộ câu dài để giữ gọn)
  const maxInnerGap = qCount > 24 ? 3 : 4;
  for (let i = 1; i < qCount; i++) {
    buckets[i] = randInt(1, maxInnerGap);
  }
  // 3..6 dòng ERP giả ở cuối bảng
  buckets[qCount] = randInt(3, 6);

  // Phân bổ thêm các dòng từ nút "+ Dòng / + Fake data" rải đều vào các khoảng xen kẽ
  for (let e = 0; e < extraFake; e++) {
    const targetBucket = randInt(0, qCount);
    buckets[targetBucket] += 1;
  }

  const totalVisibleFake = buckets.reduce((sum, n) => sum + n, 0);
  const plan = [];
  let nextFakeIdx = 0;

  for (let b = 0; b <= qCount; b++) {
    for (let k = 0; k < buckets[b]; k++) {
      const slotIdx = plan.length;
      plan.push({
        type: "fake",
        fakeIndex: nextFakeIdx++,
        sheetRowNum: slotIdx + 2,
        rowCode: formatUnifiedRowCode(slotIdx)
      });
    }
    if (b < qCount) {
      const slotIdx = plan.length;
      plan.push({
        type: "question",
        questionIndex: b,
        disguiseFakeIndex: totalVisibleFake + b,
        sheetRowNum: slotIdx + 2,
        rowCode: formatUnifiedRowCode(slotIdx)
      });
    }
  }

  return plan;
}

function escapeSheetsHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatCode(index, masked = false) {
  if (masked) {
    return `PRJ-${101 + index}`;
  }
  return `TASK-${String(index + 1).padStart(2, "0")}`;
}

function isMeaningMode(mode) {
  return mode === "jp_to_meaning" || mode === "romaji_to_meaning" || mode === "audio_to_meaning";
}

function getImeModeLabel(imeMode, masked = false) {
  if (masked) {
    if (imeMode === "katakana") return "KT";
    if (imeMode === "kana") return "KN";
    if (imeMode === "romaji") return "RM";
    return "VN";
  }
  if (imeMode === "katakana") return "Kata (ア)";
  if (imeMode === "kana") return "Kana (あ)";
  if (imeMode === "romaji") return "Romaji";
  return "Trực tiếp (VN)";
}

export class SheetsStealthController {
  constructor(options = {}) {
    this.document = options.document || (typeof document !== "undefined" ? document : null);
    this.window = options.window || (typeof window !== "undefined" ? window : null);
    this.cleanToKanaOnly = options.cleanToKanaOnly || (text => String(text || "").trim());
    this.prefersKatakanaInput = options.prefersKatakanaInput || (() => false);
    this.getCorrectAnswerForDisplay = options.getCorrectAnswerForDisplay || (q => q?.vocab?.romaji || "");
    this.speakJapanese = options.speakJapanese || (() => {});
    this.onRevealAnswer = options.onRevealAnswer || null;
    this.onCompleteSession = options.onCompleteSession || null;
    this.onRestartSession = options.onRestartSession || null;
    this.onOpenFullReport = options.onOpenFullReport || null;
    this.onExitToApp = options.onExitToApp || null;

    this.active = false;
    this.bossMode = false;
    this.singleRowMode = false;
    this.stylePopoverOpen = false;
    this.extraFakeRowCount = this.loadSavedFakeRowCount();
    this.stealthStyle = this.loadSavedStealthStyle();
    this.customSeed = Number.isInteger(options.randomSeed) ? options.randomSeed : null;
    this.layoutSeed = this.customSeed || 1;
    this.cachedRowPlanKey = "";
    this.cachedRowPlan = [];
    this.session = null;
    this.completedReport = null;
    this.lastEscAt = 0;
    this.imeController = null;
    this.activeImeMode = "raw";
    this.activeInputEl = null;
    this.activeInputOnInput = null;
    this.activeInputOnKeyDown = null;
    this.lastFxText = "";
    this.lastFxTone = "";
    this.savedTitle = "";
    this.savedIcons = [];
    this.boundEvents = false;

    this.handleGlobalKeyDown = this.handleGlobalKeyDown.bind(this);
    this.handleGlobalPointerDown = this.handleGlobalPointerDown.bind(this);
  }

  isActive() {
    return this.active;
  }

  isBossMode() {
    return this.bossMode;
  }

  getExtraFakeRowCount() {
    return this.extraFakeRowCount;
  }

  getStealthStyle() {
    return { ...this.stealthStyle };
  }

  loadSavedStealthStyle() {
    try {
      const storage = this.window?.localStorage || (typeof localStorage !== "undefined" ? localStorage : null);
      const rawV2 = storage?.getItem(STEALTH_STYLE_STORAGE_KEY);
      if (rawV2) {
        return normalizeStealthStyle(JSON.parse(rawV2));
      }
      const rawV1 = storage?.getItem(STEALTH_STYLE_STORAGE_KEY_V1);
      if (rawV1) {
        const parsedV1 = JSON.parse(rawV1);
        return normalizeStealthStyle({
          ...parsedV1,
          interleaveFake: true,
          hideUpcoming: true,
          maskLabels: true
        });
      }
    } catch {}
    return { ...DEFAULT_STEALTH_STYLE };
  }

  saveStealthStyle() {
    try {
      const storage = this.window?.localStorage || (typeof localStorage !== "undefined" ? localStorage : null);
      storage?.setItem(STEALTH_STYLE_STORAGE_KEY, JSON.stringify(this.stealthStyle));
    } catch {}
  }

  isCustomStyleActive() {
    const s = this.stealthStyle;
    const d = DEFAULT_STEALTH_STYLE;
    return (
      s.studyOpacity !== d.studyOpacity ||
      s.tableOpacity !== d.tableOpacity ||
      s.studyBlur !== d.studyBlur ||
      s.fontSize !== d.fontSize ||
      s.studyTextColor !== d.studyTextColor ||
      s.gridBgColor !== d.gridBgColor ||
      s.activeOutlineColor !== d.activeOutlineColor ||
      s.inputOpacity !== d.inputOpacity ||
      s.inputBlur !== d.inputBlur ||
      s.inputFontSize !== d.inputFontSize ||
      s.inputTextColor !== d.inputTextColor ||
      s.inputBgColor !== d.inputBgColor ||
      s.maskAnsweredColC !== d.maskAnsweredColC ||
      s.maskTypingChars !== d.maskTypingChars ||
      s.interleaveFake !== d.interleaveFake ||
      s.hideUpcoming !== d.hideUpcoming ||
      s.maskLabels !== d.maskLabels ||
      s.dimInactive !== d.dimInactive ||
      s.mutedBadges !== d.mutedBadges ||
      s.hideAudioPrompt !== d.hideAudioPrompt
    );
  }

  applyStealthStyle() {
    const shell = this.document?.getElementById("sheets-stealth-shell");
    const s = this.stealthStyle;
    if (shell?.style) {
      const studyOp = (s.studyOpacity / 100).toFixed(2);
      const tableOp = (s.tableOpacity / 100).toFixed(2);
      const inputOp = (s.inputOpacity / 100).toFixed(2);
      const fxOp = (Math.max(25, Math.min(s.studyOpacity, s.tableOpacity, s.inputOpacity)) / 100).toFixed(2);
      const vars = {
        "--gs-study-opacity": studyOp,
        "--gs-table-opacity": tableOp,
        "--gs-fx-opacity": fxOp,
        "--gs-study-blur": `${s.studyBlur}px`,
        "--gs-font-size": `${s.fontSize}px`,
        "--gs-study-text-color": s.studyTextColor,
        "--gs-grid-bg": s.gridBgColor,
        "--gs-active-outline": s.activeOutlineColor,
        "--gs-input-opacity": inputOp,
        "--gs-input-blur": `${s.inputBlur}px`,
        "--gs-input-font-size": `${s.inputFontSize}px`,
        "--gs-input-text-color": s.inputTextColor,
        "--gs-input-bg": s.inputBgColor || s.gridBgColor
      };
      Object.entries(vars).forEach(([key, val]) => {
        if (typeof shell.style.setProperty === "function") {
          shell.style.setProperty(key, val);
        } else {
          shell.style[key] = val;
        }
      });
    }
    if (shell?.classList) {
      shell.classList.toggle("gs-dim-inactive", Boolean(s.dimInactive));
      shell.classList.toggle("gs-muted-badges", Boolean(s.mutedBadges));
      shell.classList.toggle("gs-mask-typing", Boolean(s.maskTypingChars));
      shell.classList.toggle("gs-dark-grid", isDarkHexColor(s.gridBgColor));
    }
    this.syncStyleControlsUI();
  }

  syncStyleControlsUI() {
    if (!this.document) return;
    const s = this.stealthStyle;

    const setVal = (id, val) => {
      const el = this.document.getElementById(id);
      if (el) el.value = String(val);
    };
    const setText = (id, text) => {
      const el = this.document.getElementById(id);
      if (el) el.textContent = text;
    };
    const setChecked = (id, checked) => {
      const el = this.document.getElementById(id);
      if (el) el.checked = Boolean(checked);
    };

    setVal("sheets-opt-input-opacity", s.inputOpacity);
    setText("sheets-val-input-opacity", `${s.inputOpacity}%`);
    setVal("sheets-opt-input-blur", s.inputBlur);
    setText("sheets-val-input-blur", `${s.inputBlur}px`);
    setVal("sheets-opt-input-size", s.inputFontSize);
    setText("sheets-val-input-size", `${s.inputFontSize}px`);
    setVal("sheets-opt-input-color", s.inputTextColor);
    setVal("sheets-opt-input-bg", s.inputBgColor || s.gridBgColor);
    setChecked("sheets-opt-mask-answered-c", s.maskAnsweredColC);
    setChecked("sheets-opt-mask-typing", s.maskTypingChars);

    setVal("sheets-opt-study-opacity", s.studyOpacity);
    setText("sheets-val-study-opacity", `${s.studyOpacity}%`);
    setVal("sheets-opt-table-opacity", s.tableOpacity);
    setText("sheets-val-table-opacity", `${s.tableOpacity}%`);
    setVal("sheets-opt-study-blur", s.studyBlur);
    setText("sheets-val-study-blur", `${s.studyBlur}px`);
    setVal("sheets-opt-font-size", s.fontSize);
    setText("sheets-val-font-size", `${s.fontSize}px`);

    setVal("sheets-opt-text-color", s.studyTextColor);
    setVal("sheets-opt-bg-color", s.gridBgColor);
    setVal("sheets-opt-outline-color", s.activeOutlineColor);

    setChecked("sheets-opt-interleave-fake", s.interleaveFake);
    setChecked("sheets-opt-hide-upcoming", s.hideUpcoming);
    setChecked("sheets-opt-mask-labels", s.maskLabels);
    setChecked("sheets-opt-dim-inactive", s.dimInactive);
    setChecked("sheets-opt-muted-badges", s.mutedBadges);
    setChecked("sheets-opt-hide-audio-prompt", s.hideAudioPrompt);

    const colorBtn = this.document.getElementById("sheets-tb-color-btn");
    if (colorBtn?.style) {
      colorBtn.style.borderBottom = `2px solid ${s.studyTextColor}`;
    }

    const sizeBtn = this.document.getElementById("sheets-tb-size-btn");
    if (sizeBtn) {
      sizeBtn.textContent = Number.isInteger(s.fontSize) ? String(s.fontSize) : s.fontSize.toFixed(1);
    }

    const styleBtn = this.document.getElementById("sheets-tb-style-btn");
    if (styleBtn) {
      styleBtn.textContent = s.maskLabels ? "Định dạng ▾" : "Màu & Mờ ▾";
      styleBtn.classList.toggle("is-active", this.stylePopoverOpen || this.isCustomStyleActive());
    }

    if (typeof this.document.querySelectorAll === "function") {
      const presetBtns = Array.from(this.document.querySelectorAll("[data-gs-preset]") || []);
      presetBtns.forEach(btn => {
        btn.classList?.toggle("is-active", btn.getAttribute?.("data-gs-preset") === s.preset);
      });

      const swatches = Array.from(this.document.querySelectorAll("[data-gs-color-target]") || []);
      swatches.forEach(sw => {
        const target = sw.getAttribute?.("data-gs-color-target");
        const color = String(sw.getAttribute?.("data-gs-color") || "").toLowerCase();
        sw.classList?.toggle("is-selected", Boolean(target && s[target] === color));
      });
    }
  }

  setStylePopoverOpen(open) {
    this.stylePopoverOpen = Boolean(open);
    const pop = this.document?.getElementById("sheets-style-popover");
    if (pop) pop.hidden = !this.stylePopoverOpen;
    this.syncStyleControlsUI();
    if (!this.stylePopoverOpen && this.active && !this.bossMode) {
      this.document?.getElementById("sheets-active-cell-input")?.focus?.();
    }
  }

  toggleStylePopover() {
    if (!this.active) return;
    this.setStylePopoverOpen(!this.stylePopoverOpen);
  }

  updateStealthStyle(partial = {}, { keepPreset = false } = {}) {
    const prev = this.stealthStyle;
    const next = normalizeStealthStyle({
      ...prev,
      ...partial,
      preset: keepPreset ? (partial.preset ?? prev.preset) : "custom"
    });
    const needsRender =
      prev.maskLabels !== next.maskLabels ||
      prev.interleaveFake !== next.interleaveFake ||
      prev.hideUpcoming !== next.hideUpcoming ||
      prev.maskAnsweredColC !== next.maskAnsweredColC ||
      prev.hideAudioPrompt !== next.hideAudioPrompt;

    this.stealthStyle = next;
    this.saveStealthStyle();
    this.applyStealthStyle();

    if (this.active && needsRender) {
      if (this.lastFxText.startsWith("=VLOOKUP(")) {
        this.lastFxText = "";
      }
      const activeInput = this.document?.getElementById("sheets-active-cell-input");
      const draftVal = activeInput?.value || "";
      this.render();
      if (draftVal) {
        const newInput = this.document?.getElementById("sheets-active-cell-input");
        if (newInput) newInput.value = draftVal;
      }
    } else if (this.active) {
      this.updateToolbarControls(this.session?.getCurrentQuestion?.() || null);
    }
    return this.getStealthStyle();
  }

  applyStealthPreset(presetName) {
    const preset = STEALTH_STYLE_PRESETS[presetName];
    if (!preset) return this.getStealthStyle();

    if (presetName !== "default" && this.extraFakeRowCount === 0) {
      this.extraFakeRowCount = FAKE_DATA_STEP;
      this.saveFakeRowCount();
    }

    const prev = this.stealthStyle;
    this.stealthStyle = { ...preset };
    this.saveStealthStyle();
    this.applyStealthStyle();

    if (this.active) {
      const needsRender =
        prev.maskLabels !== this.stealthStyle.maskLabels ||
        prev.interleaveFake !== this.stealthStyle.interleaveFake ||
        prev.hideUpcoming !== this.stealthStyle.hideUpcoming ||
        prev.maskAnsweredColC !== this.stealthStyle.maskAnsweredColC ||
        prev.hideAudioPrompt !== this.stealthStyle.hideAudioPrompt ||
        this.extraFakeRowCount > 0;
      if (needsRender) {
        if (this.lastFxText.startsWith("=VLOOKUP(")) {
          this.lastFxText = "";
        }
        const activeInput = this.document?.getElementById("sheets-active-cell-input");
        const draftVal = activeInput?.value || "";
        this.render();
        if (draftVal) {
          const newInput = this.document?.getElementById("sheets-active-cell-input");
          if (newInput) newInput.value = draftVal;
        }
      } else {
        this.updateToolbarControls(this.session?.getCurrentQuestion?.() || null);
      }
    }
    return this.getStealthStyle();
  }

  cycleQuickFontSize() {
    const sizes = [12.5, 11.5, 10.5, 10, 13.5];
    const current = this.stealthStyle.fontSize;
    const idx = sizes.findIndex(v => Math.abs(v - current) < 0.1);
    const next = sizes[(idx + 1) % sizes.length];
    this.updateStealthStyle({ fontSize: next });
  }

  handleGlobalPointerDown(event) {
    if (!this.active || !this.stylePopoverOpen || !this.document) return;
    const target = event?.target;
    if (!target) return;
    const pop = this.document.getElementById("sheets-style-popover");
    const styleBtn = this.document.getElementById("sheets-tb-style-btn");
    const colorBtn = this.document.getElementById("sheets-tb-color-btn");
    const inside =
      (typeof pop?.contains === "function" && pop.contains(target)) ||
      (typeof styleBtn?.contains === "function" && styleBtn.contains(target)) ||
      (typeof colorBtn?.contains === "function" && colorBtn.contains(target));
    if (!inside) {
      this.setStylePopoverOpen(false);
    }
  }

  loadSavedFakeRowCount() {
    try {
      const storage = this.window?.localStorage || (typeof localStorage !== "undefined" ? localStorage : null);
      const raw = storage?.getItem(FAKE_ROWS_STORAGE_KEY);
      const parsed = parseInt(raw, 10);
      if (Number.isFinite(parsed) && parsed >= 0) {
        return Math.min(MAX_FAKE_ROWS, parsed);
      }
    } catch {}
    return 0;
  }

  saveFakeRowCount() {
    try {
      const storage = this.window?.localStorage || (typeof localStorage !== "undefined" ? localStorage : null);
      storage?.setItem(FAKE_ROWS_STORAGE_KEY, String(this.extraFakeRowCount));
    } catch {}
  }

  addFakeDataRows(step = FAKE_DATA_STEP) {
    if (!this.active) return this.extraFakeRowCount;
    this.extraFakeRowCount = Math.min(MAX_FAKE_ROWS, this.extraFakeRowCount + Math.max(1, step));
    this.saveFakeRowCount();
    this.render();
    return this.extraFakeRowCount;
  }

  resetFakeDataRows() {
    if (!this.active) return 0;
    this.extraFakeRowCount = 0;
    this.saveFakeRowCount();
    this.render();
    return 0;
  }

  ensureShellEvents() {
    if (this.boundEvents || !this.document) return;
    this.boundEvents = true;

    const bindClick = (id, fn) => {
      const el = this.document.getElementById(id);
      if (el) el.addEventListener("click", fn);
    };

    bindClick("sheets-tab-study", () => this.setBossMode(false));
    bindClick("sheets-tab-boss", () => this.setBossMode(true));
    bindClick("sheets-fake-share-btn", () => this.toggleBossMode());
    bindClick("sheets-tb-boss-btn", () => this.toggleBossMode());
    bindClick("sheets-tb-density-btn", () => this.toggleSingleRowMode());
    bindClick("sheets-tb-fake-data-btn", (event) => {
      if (event?.shiftKey) {
        this.resetFakeDataRows();
      } else {
        this.addFakeDataRows(FAKE_DATA_STEP);
      }
    });
    bindClick("sheets-tb-style-btn", () => this.toggleStylePopover());
    bindClick("sheets-tb-color-btn", () => this.toggleStylePopover());
    bindClick("sheets-tb-size-btn", () => this.cycleQuickFontSize());
    bindClick("sheets-style-close-btn", () => this.setStylePopoverOpen(false));
    bindClick("sheets-style-reset-btn", () => this.applyStealthPreset("default"));

    const bindInput = (id, eventName, handler) => {
      const el = this.document.getElementById(id);
      if (el) el.addEventListener(eventName, handler);
    };

    bindInput("sheets-opt-input-opacity", "input", e => {
      this.updateStealthStyle({ inputOpacity: Number(e?.target?.value) });
    });
    bindInput("sheets-opt-input-blur", "input", e => {
      this.updateStealthStyle({ inputBlur: Number(e?.target?.value) });
    });
    bindInput("sheets-opt-input-size", "input", e => {
      this.updateStealthStyle({ inputFontSize: Number(e?.target?.value) });
    });
    bindInput("sheets-opt-input-color", "input", e => {
      this.updateStealthStyle({ inputTextColor: e?.target?.value });
    });
    bindInput("sheets-opt-input-bg", "input", e => {
      this.updateStealthStyle({ inputBgColor: e?.target?.value });
    });
    bindInput("sheets-opt-mask-answered-c", "change", e => {
      this.updateStealthStyle({ maskAnsweredColC: Boolean(e?.target?.checked) });
    });
    bindInput("sheets-opt-mask-typing", "change", e => {
      this.updateStealthStyle({ maskTypingChars: Boolean(e?.target?.checked) });
    });
    bindInput("sheets-opt-study-opacity", "input", e => {
      this.updateStealthStyle({ studyOpacity: Number(e?.target?.value) });
    });
    bindInput("sheets-opt-table-opacity", "input", e => {
      this.updateStealthStyle({ tableOpacity: Number(e?.target?.value) });
    });
    bindInput("sheets-opt-study-blur", "input", e => {
      this.updateStealthStyle({ studyBlur: Number(e?.target?.value) });
    });
    bindInput("sheets-opt-font-size", "input", e => {
      this.updateStealthStyle({ fontSize: Number(e?.target?.value) });
    });
    bindInput("sheets-opt-text-color", "input", e => {
      this.updateStealthStyle({ studyTextColor: e?.target?.value });
    });
    bindInput("sheets-opt-bg-color", "input", e => {
      this.updateStealthStyle({ gridBgColor: e?.target?.value });
    });
    bindInput("sheets-opt-outline-color", "input", e => {
      this.updateStealthStyle({ activeOutlineColor: e?.target?.value });
    });
    bindInput("sheets-opt-interleave-fake", "change", e => {
      this.updateStealthStyle({ interleaveFake: Boolean(e?.target?.checked) });
    });
    bindInput("sheets-opt-hide-upcoming", "change", e => {
      this.updateStealthStyle({ hideUpcoming: Boolean(e?.target?.checked) });
    });
    bindInput("sheets-opt-mask-labels", "change", e => {
      this.updateStealthStyle({ maskLabels: Boolean(e?.target?.checked) });
    });
    bindInput("sheets-opt-dim-inactive", "change", e => {
      this.updateStealthStyle({ dimInactive: Boolean(e?.target?.checked) });
    });
    bindInput("sheets-opt-muted-badges", "change", e => {
      this.updateStealthStyle({ mutedBadges: Boolean(e?.target?.checked) });
    });
    bindInput("sheets-opt-hide-audio-prompt", "change", e => {
      this.updateStealthStyle({ hideAudioPrompt: Boolean(e?.target?.checked) });
    });

    if (typeof this.document.querySelectorAll === "function") {
      const presetBtns = Array.from(this.document.querySelectorAll("[data-gs-preset]") || []);
      presetBtns.forEach(btn => {
        btn.addEventListener("click", () => {
          const presetName = btn.getAttribute?.("data-gs-preset");
          if (presetName) this.applyStealthPreset(presetName);
        });
      });

      const swatches = Array.from(this.document.querySelectorAll("[data-gs-color-target]") || []);
      swatches.forEach(sw => {
        sw.addEventListener("click", () => {
          const target = sw.getAttribute?.("data-gs-color-target");
          const color = sw.getAttribute?.("data-gs-color");
          if (target && color !== null) {
            this.updateStealthStyle({ [target]: color });
          }
        });
      });
    }
    bindClick("sheets-tb-ime-btn", () => this.cycleActiveImeMode());
    bindClick("sheets-tb-reveal-btn", () => this.revealCurrentAnswer());
    bindClick("sheets-tb-restart-btn", () => {
      if (typeof this.onRestartSession === "function") {
        this.onRestartSession();
      }
    });
    bindClick("sheets-tb-report-btn", () => {
      const report = this.completedReport;
      this.deactivate();
      if (typeof this.onOpenFullReport === "function") {
        this.onOpenFullReport(report);
      }
    });
    bindClick("sheets-tb-exit-btn", () => {
      const exitCb = this.onExitToApp;
      this.deactivate();
      if (typeof exitCb === "function") {
        exitCb();
      }
    });
  }

  applyDisguisedDocumentMeta() {
    if (!this.document) return;
    if (!this.savedTitle) {
      this.savedTitle = this.document.title || "";
    }
    this.document.title = SHEETS_STEALTH_TITLE;

    if (this.savedIcons.length === 0) {
      const links = Array.from(this.document.querySelectorAll('link[rel*="icon"]'));
      this.savedIcons = links.map(link => ({ link, href: link.getAttribute("href") || "" }));
    }
    this.savedIcons.forEach(({ link }) => {
      link.setAttribute("href", SHEETS_FAVICON_DATA_URI);
    });
  }

  restoreDocumentMeta() {
    if (!this.document) return;
    if (this.savedTitle) {
      this.document.title = this.savedTitle;
      this.savedTitle = "";
    }
    if (this.savedIcons.length > 0) {
      this.savedIcons.forEach(({ link, href }) => {
        if (href) link.setAttribute("href", href);
      });
      this.savedIcons = [];
    }
  }

  activate(session) {
    if (!session || !this.document) return;
    this.ensureShellEvents();
    this.session = session;
    this.active = true;
    this.bossMode = false;
    this.completedReport = null;
    this.lastFxText = "";
    this.lastFxTone = "";
    this.layoutSeed = this.customSeed ?? (Math.floor(Math.random() * 1000000000) + 1);
    this.cachedRowPlanKey = "";
    this.cachedRowPlan = [];

    this.applyDisguisedDocumentMeta();
    this.document.body.classList.add("sheets-stealth-active");
    const shell = this.document.getElementById("sheets-stealth-shell");
    if (shell) shell.hidden = false;
    this.setStylePopoverOpen(false);
    this.applyStealthStyle();

    this.document.addEventListener("keydown", this.handleGlobalKeyDown);
    this.document.addEventListener("pointerdown", this.handleGlobalPointerDown);
    this.render();
  }

  deactivate() {
    if (!this.active && !this.savedTitle) return;
    this.active = false;
    this.bossMode = false;
    this.stylePopoverOpen = false;
    this.session = null;
    this.completedReport = null;
    this.imeController = null;

    if (this.document) {
      this.document.removeEventListener("keydown", this.handleGlobalKeyDown);
      this.document.removeEventListener("pointerdown", this.handleGlobalPointerDown);
      this.document.body.classList.remove("sheets-stealth-active");
      const shell = this.document.getElementById("sheets-stealth-shell");
      if (shell) shell.hidden = true;
      const pop = this.document.getElementById("sheets-style-popover");
      if (pop) pop.hidden = true;
    }
    this.restoreDocumentMeta();
  }

  toggleBossMode() {
    this.setBossMode(!this.bossMode);
  }

  setBossMode(enabled) {
    if (!this.active) return;
    this.bossMode = Boolean(enabled);
    if (this.bossMode && this.stylePopoverOpen) {
      this.setStylePopoverOpen(false);
    }
    this.render();
  }

  toggleSingleRowMode() {
    if (!this.active) return;
    this.singleRowMode = !this.singleRowMode;
    this.render();
  }

  cycleActiveImeMode() {
    if (!this.active || this.bossMode || !this.imeController) return;
    const question = this.session?.getCurrentQuestion?.();
    if (question?.mode === "meaning_to_japanese") {
      this.imeController.cycleKanaMode();
      this.document.getElementById("sheets-active-cell-input")?.focus();
    }
  }

  getRowPlan(questionCount) {
    const interleave = Boolean(this.stealthStyle.interleaveFake);
    const key = `${questionCount}:${this.extraFakeRowCount}:${interleave ? 1 : 0}:${this.layoutSeed}`;
    if (this.cachedRowPlanKey !== key) {
      this.cachedRowPlan = buildInterleavedRowPlan(questionCount, this.extraFakeRowCount, {
        interleave,
        seed: this.layoutSeed
      });
      this.cachedRowPlanKey = key;
    }
    return this.cachedRowPlan;
  }

  findNextUnansweredIndex(fromIndex, direction = 1) {
    const questions = this.session?.questions || [];
    const len = questions.length;
    if (len === 0) return -1;
    const stepDir = direction < 0 ? -1 : 1;
    for (let step = 1; step <= len; step++) {
      const idx = ((fromIndex + step * stepDir) % len + len) % len;
      if (questions[idx]?.answerState === "unanswered") {
        return idx;
      }
    }
    return -1;
  }

  focusActiveStudyCell() {
    if (!this.active || this.bossMode || !this.document) return false;
    const activeRowEl = this.document.getElementById("sheets-active-row");
    if (activeRowEl && typeof activeRowEl.scrollIntoView === "function") {
      try {
        activeRowEl.scrollIntoView({ block: "center", behavior: "auto" });
      } catch {}
    }
    const inputEl = this.document.getElementById("sheets-active-cell-input");
    if (inputEl && typeof inputEl.focus === "function") {
      try {
        inputEl.focus({ preventScroll: true });
      } catch {
        inputEl.focus();
      }
      return true;
    }
    return false;
  }

  jumpToStudyQuestion(targetIdx) {
    if (!this.active || this.bossMode || !this.session || this.completedReport) return false;
    const questions = this.session.questions || [];
    if (!Number.isInteger(targetIdx) || targetIdx < 0 || targetIdx >= questions.length) return false;
    const currentQ = this.session.getCurrentQuestion?.();
    if (currentQ?.practiceRepeatActive) {
      currentQ.practiceRepeatActive = false;
    }
    if (questions[targetIdx]?.answerState !== "unanswered") {
      return false;
    }
    if (typeof this.session.jumpToQuestion === "function") {
      this.session.jumpToQuestion(targetIdx);
    } else {
      this.session.currentIndex = targetIdx;
      if (typeof this.session.startQuestionTimer === "function") {
        this.session.startQuestionTimer();
      }
    }
    if (this.lastFxText.startsWith("=VLOOKUP(") || !this.lastFxText) {
      this.lastFxText = "";
    }
    this.render();
    return true;
  }

  jumpToNextStudyQuestion(direction = 1) {
    if (!this.active || this.bossMode || !this.session || this.completedReport) return false;
    const currentQ = this.session.getCurrentQuestion?.();
    if (currentQ?.practiceRepeatActive) {
      currentQ.practiceRepeatActive = false;
      this.advanceOrFinish();
      return true;
    }
    const currentIdx = this.session.currentIndex ?? 0;
    const nextIdx = this.findNextUnansweredIndex(currentIdx, direction);
    if (nextIdx === -1) return false;
    if (nextIdx === currentIdx) {
      this.focusActiveStudyCell();
      return true;
    }
    return this.jumpToStudyQuestion(nextIdx);
  }

  handleGlobalKeyDown(event) {
    if (!this.active) return;
    if (event.key === "Escape") {
      const now = Date.now();
      if (this.stylePopoverOpen) {
        this.setStylePopoverOpen(false);
      }
      if (now - this.lastEscAt < 450) {
        event.preventDefault();
        event.stopPropagation();
        this.toggleBossMode();
        this.lastEscAt = 0;
      } else {
        this.lastEscAt = now;
      }
      return;
    }

    if (event.key === "Tab" && !this.bossMode && !this.stylePopoverOpen) {
      if (event.target?.id === "sheets-active-cell-input") return;
      event.preventDefault();
      event.stopPropagation();
      if (this.completedReport) {
        const sumEl = this.document.getElementById("sheets-summary-row");
        sumEl?.scrollIntoView?.({ block: "center", behavior: "auto" });
        return;
      }
      const inputEl = this.document.getElementById("sheets-active-cell-input");
      const activeEl = this.document.activeElement;
      if (inputEl && activeEl && activeEl !== inputEl && !event.shiftKey) {
        this.focusActiveStudyCell();
      } else {
        this.jumpToNextStudyQuestion(event.shiftKey ? -1 : 1);
      }
      return;
    }

    if (event.key === "F4" && !this.bossMode && !this.stylePopoverOpen && !this.completedReport) {
      const q = this.session?.getCurrentQuestion?.();
      if (q) {
        event.preventDefault();
        event.stopPropagation();
        this.speakJapanese(this.cleanToKanaOnly(q.vocab.japanese), true);
      }
    }
  }

  getQuestionPromptText(question, questionIdx = 0) {
    if (!question) return "";
    if (question.mode === "jp_to_meaning") {
      return this.cleanToKanaOnly(question.vocab.japanese);
    }
    if (question.mode === "romaji_to_meaning") {
      return question.vocab.romaji || "";
    }
    if (question.mode === "audio_to_meaning") {
      // Chế độ Google Sheets mặc định im lặng nơi công sở -> hiển thị thẳng chữ Nhật để không bị mù đề khi không có tai nghe
      if (!this.stealthStyle.hideAudioPrompt || question.promptRevealed || question.answerState !== "unanswered") {
        return this.cleanToKanaOnly(question.vocab.japanese);
      }
      if (this.stealthStyle.maskLabels) {
        return `Nghe (F4) · Click hiện chữ · ${disguiseProjectTag(question.vocab?.projectName, questionIdx)}`;
      }
      return `[AUDIO · ${question.vocab.projectName || "Nghe"}] (F4 nghe / Click hiện chữ)`;
    }
    return question.vocab.meaning || "";
  }

  getInputPlaceholder(question) {
    if (!question) return "";
    if (question.practiceRepeatActive) {
      if (this.stealthStyle.maskTypingChars) {
        return "Gõ lại 1 lần (hoặc Tab bỏ qua)...";
      }
      const correctDisplay = this.getCorrectAnswerForDisplay(question);
      return this.stealthStyle.maskLabels
        ? `Gõ lại: ${correctDisplay} (Tab bỏ qua)`
        : `Gõ lại 1 lần để nhớ: ${correctDisplay} (Tab bỏ qua)`;
    }
    if (this.stealthStyle.maskLabels) {
      const reqCount = question.requiredMeaningAnswers?.length || 1;
      const doneCount = question.completedMeaningAnswerIndexes?.length || 0;
      if (reqCount > 1) {
        return `Nhập mục (${doneCount}/${reqCount})...`;
      }
      return "Nhập dữ liệu...";
    }
    if (question.mode === "meaning_to_japanese") {
      return this.prefersKatakanaInput(question.vocab)
        ? "Nhập Katakana (vd: no-to → ノート)..."
        : "Nhập Kana (vd: okimasu → おきます)...";
    }
    if (question.mode === "meaning_to_romaji") {
      return "Nhập Romaji không dấu...";
    }
    const reqCount = question.requiredMeaningAnswers?.length || 1;
    const doneCount = question.completedMeaningAnswerIndexes?.length || 0;
    if (reqCount > 1) {
      return `Nhập đủ ${reqCount} nghĩa (${doneCount}/${reqCount})...`;
    }
    return "Nhập nghĩa tiếng Việt...";
  }

  getTargetImeMode(question) {
    if (!question) return "raw";
    if (question.mode === "meaning_to_japanese") {
      return this.prefersKatakanaInput(question.vocab) ? "katakana" : "kana";
    }
    if (question.mode === "meaning_to_romaji") {
      return "romaji";
    }
    return "raw";
  }

  setFx(text, tone = "", { persist = true } = {}) {
    if (persist) {
      this.lastFxText = text;
      this.lastFxTone = tone;
    }
    const el = this.document?.getElementById("sheets-formula-display");
    if (!el) return;
    el.textContent = text;
    el.className = "gs-formula-display" + (tone ? ` is-${tone}` : "");
  }

  updateToolbarControls(question) {
    if (!this.document) return;
    const masked = Boolean(this.stealthStyle.maskLabels);
    const densityBtn = this.document.getElementById("sheets-tb-density-btn");
    if (densityBtn) {
      const normalLabel = this.stealthStyle.interleaveFake ? "Xen kẽ" : "Dạng bảng";
      densityBtn.textContent = masked
        ? (this.singleRowMode ? "1 dòng" : normalLabel)
        : (this.singleRowMode ? "Hiển thị: 1 dòng" : (this.stealthStyle.interleaveFake ? "Hiển thị: Xen kẽ" : "Hiển thị: Bảng"));
      densityBtn.classList.toggle("is-active", this.singleRowMode);
    }

    const fakeDataBtn = this.document.getElementById("sheets-tb-fake-data-btn");
    if (fakeDataBtn) {
      const isAtMax = this.extraFakeRowCount >= MAX_FAKE_ROWS;
      const prefix = masked ? "+ Dòng" : "+ Fake data";
      fakeDataBtn.textContent = this.extraFakeRowCount > 0
        ? `${prefix} (${this.extraFakeRowCount})`
        : prefix;
      fakeDataBtn.classList.toggle("is-active", this.extraFakeRowCount > 0);
      fakeDataBtn.title = isAtMax
        ? `Đã đạt tối đa ${MAX_FAKE_ROWS} dòng giả (Giữ Shift + nhấp để xóa về 0)`
        : `Thêm +${FAKE_DATA_STEP} dòng dữ liệu công việc giả (Hiện có +${this.extraFakeRowCount} dòng · Giữ Shift + nhấp để đặt lại)`;
    }

    const bossBtn = this.document.getElementById("sheets-tb-boss-btn");
    if (bossBtn) {
      bossBtn.textContent = masked
        ? (this.bossMode ? "↩ Bảng chính" : "KPI (Esc×2)")
        : (this.bossMode ? "↩ Quay lại ôn" : "Ẩn nhanh (Esc×2)");
      bossBtn.classList.toggle("is-active", this.bossMode);
    }

    const imeBtn = this.document.getElementById("sheets-tb-ime-btn");
    if (imeBtn) {
      imeBtn.textContent = masked
        ? `Kiểu: ${getImeModeLabel(this.activeImeMode, true)}`
        : `Input: ${getImeModeLabel(this.activeImeMode, false)}`;
      imeBtn.disabled = this.bossMode || !question || question.mode !== "meaning_to_japanese";
    }

    const revealBtn = this.document.getElementById("sheets-tb-reveal-btn");
    if (revealBtn) {
      const canReveal = Boolean(!this.bossMode && question && question.answerState === "unanswered" && !this.completedReport);
      revealBtn.textContent = masked ? "Gợi ý" : "Xem đáp án";
      revealBtn.style.display = canReveal ? "inline-flex" : "none";
    }

    const reportBtn = this.document.getElementById("sheets-tb-report-btn");
    if (reportBtn) {
      reportBtn.textContent = masked ? "Chi tiết" : "Báo cáo chi tiết";
      reportBtn.style.display = this.completedReport && !this.bossMode ? "inline-flex" : "none";
    }

    const restartBtn = this.document.getElementById("sheets-tb-restart-btn");
    if (restartBtn) {
      restartBtn.style.display = this.completedReport && !this.bossMode ? "inline-flex" : "none";
    }

    const exitBtn = this.document.getElementById("sheets-tb-exit-btn");
    if (exitBtn) {
      exitBtn.textContent = masked ? "Đóng" : "Thoát bảng";
    }

    this.syncStyleControlsUI();
  }

  updateBottomSummary() {
    const summaryEl = this.document?.getElementById("sheets-bottom-summary");
    if (!summaryEl) return;

    if (this.bossMode) {
      const bossRows = generateFakeBusinessRows(BOSS_REPORT_ROWS.length + this.extraFakeRowCount);
      const totalVnd = bossRows.reduce((sum, r) => sum + (r.amount || 0), 0);
      summaryEl.textContent = `Tổng: ${formatVnd(totalVnd)} · Đếm: ${bossRows.length}`;
      return;
    }

    const questions = this.session?.questions || [];
    const answered = questions.filter(q => q.answerState !== "unanswered");
    const passed = questions.filter(q => q.answerState === "correct" || q.answerState === "correct_retry");
    const pct = answered.length ? Math.round((passed.length / answered.length) * 100) : 0;
    summaryEl.textContent = this.stealthStyle.maskLabels
      ? `Tổng mục: ${answered.length}/${questions.length} · ${pct}%`
      : `Đếm: ${answered.length}/${questions.length} · Đạt: ${pct}%`;
    summaryEl.title = "Nhấn Tab để nhảy tới ô nhập tiếp theo · Shift+Tab để lùi · F4 để nghe âm thanh · Esc×2 để mở KPI";
  }

  renderBossGrid(tbody, nameBox) {
    const bossRows = generateFakeBusinessRows(BOSS_REPORT_ROWS.length + this.extraFakeRowCount);
    const totalRowNum = bossRows.length + 2;
    const totalVnd = bossRows.reduce((sum, item) => sum + (item.amount || 0), 0);

    if (nameBox) nameBox.textContent = `C${totalRowNum}`;
    this.setFx(`=SUM(C2:C${bossRows.length + 1})`, "", { persist: false });

    this.document.getElementById("sheets-tab-study")?.classList.remove("active");
    this.document.getElementById("sheets-tab-boss")?.classList.add("active");

    const hdr = this.document.createElement("tr");
    hdr.className = "gs-header-row";
    hdr.innerHTML = `
      <td class="gs-row-num">1</td>
      <td>Mã đầu mục</td>
      <td>Nội dung công việc Q4/2026</td>
      <td>Giá trị / Tiến độ</td>
      <td>Trạng thái</td>
      <td>Ghi chú</td>
      <td>Cập nhật</td>
    `;
    tbody.appendChild(hdr);

    bossRows.forEach((item, idx) => {
      const tr = this.document.createElement("tr");
      tr.innerHTML = `
        <td class="gs-row-num">${idx + 2}</td>
        <td class="gs-muted-cell">${escapeSheetsHtml(item.a)}</td>
        <td>${escapeSheetsHtml(item.b)}</td>
        <td class="gs-num-cell">${escapeSheetsHtml(item.c)}</td>
        <td><span class="gs-status-tag ${item.cls}">${escapeSheetsHtml(item.d)}</span></td>
        <td class="gs-muted-cell">${escapeSheetsHtml(item.e)}</td>
        <td class="gs-center-cell gs-muted-cell">${escapeSheetsHtml(item.f)}</td>
      `;
      tbody.appendChild(tr);
    });

    const totalRow = this.document.createElement("tr");
    totalRow.innerHTML = `
      <td class="gs-row-num active-row-hdr">${totalRowNum}</td>
      <td style="font-weight:700;">TỔNG</td>
      <td style="font-weight:700;">Tổng ngân sách dự kiến Q4 (${bossRows.length} hạng mục)</td>
      <td class="gs-num-cell gs-boss-focus-cell">${escapeSheetsHtml(formatVnd(totalVnd))}</td>
      <td><span class="gs-status-tag gs-status-ok">Ổn định</span></td>
      <td class="gs-muted-cell">Đã rà soát</td>
      <td class="gs-center-cell gs-muted-cell">23/12</td>
    `;
    tbody.appendChild(totalRow);

    const endBlank = Math.max(totalRowNum + 6, 20);
    for (let r = totalRowNum + 1; r <= endBlank; r++) {
      const empty = this.document.createElement("tr");
      empty.innerHTML = `<td class="gs-row-num">${r}</td><td></td><td></td><td></td><td></td><td></td><td></td>`;
      tbody.appendChild(empty);
    }

    this.updateToolbarControls(null);
    this.updateBottomSummary();
  }

  render() {
    if (!this.active || !this.document) return;
    const tbody = this.document.getElementById("sheets-tbody");
    const nameBox = this.document.getElementById("sheets-name-box-cell");
    if (!tbody) return;

    tbody.innerHTML = "";
    this.imeController = null;
    const shell = this.document.getElementById("sheets-stealth-shell");
    if (shell?.classList) {
      shell.classList.toggle("gs-boss-mode", this.bossMode);
    }

    if (this.bossMode) {
      this.renderBossGrid(tbody, nameBox);
      return;
    }

    this.document.getElementById("sheets-tab-study")?.classList.add("active");
    this.document.getElementById("sheets-tab-boss")?.classList.remove("active");

    const questions = this.session?.questions || [];
    const currentIdx = this.completedReport ? -1 : (this.session?.currentIndex ?? 0);
    const currentQuestion = currentIdx >= 0 ? questions[currentIdx] : null;
    const masked = Boolean(this.stealthStyle.maskLabels);
    const interleave = Boolean(this.stealthStyle.interleaveFake);
    const hideUpcoming = Boolean(this.stealthStyle.hideUpcoming);

    const firstMode = currentQuestion?.mode || questions[0]?.mode || "meaning_to_romaji";
    const colTitleB = masked
      ? "Nội dung công việc Q4"
      : (isMeaningMode(firstMode) ? "Mã hạng mục gốc" : "Mô tả đầu mục");
    const colTitleC = masked
      ? "Giá trị / Ghi nhận"
      : firstMode === "meaning_to_japanese"
        ? "Giá trị nhập (JP)"
        : firstMode === "meaning_to_romaji"
          ? "Giá trị nhập (Code)"
          : "Diễn giải (VN)";
    const colTitleE = masked ? "Ghi chú" : "Thời gian";
    const colTitleF = masked ? "Cập nhật" : "Phân loại";

    const hdr = this.document.createElement("tr");
    hdr.className = "gs-header-row";
    hdr.innerHTML = `
      <td class="gs-row-num">1</td>
      <td>Mã mục</td>
      <td>${escapeSheetsHtml(colTitleB)}</td>
      <td>${escapeSheetsHtml(colTitleC)}</td>
      <td>Trạng thái</td>
      <td>${escapeSheetsHtml(colTitleE)}</td>
      <td>${escapeSheetsHtml(colTitleF)}</td>
    `;
    tbody.appendChild(hdr);

    const rowPlan = this.getRowPlan(questions.length);
    const neededFakeCount = rowPlan.reduce((maxVal, slot) => {
      const candidate = slot.type === "fake" ? slot.fakeIndex + 1 : slot.disguiseFakeIndex + 1;
      return Math.max(maxVal, candidate);
    }, BOSS_REPORT_ROWS.length);
    const fakePool = generateFakeBusinessRows(neededFakeCount, 0);

    let activeSheetRowNum = 2;
    let activeRowCode = formatCode(Math.max(0, currentIdx), masked);
    let summaryRowNum = rowPlan.length + 2;

    rowPlan.forEach(slot => {
      if (slot.type === "fake") {
        const fake = fakePool[slot.fakeIndex % fakePool.length];
        const codeText = (interleave || masked) ? slot.rowCode : fake.a;
        const tr = this.document.createElement("tr");
        tr.className = "gs-fake-filler-row";
        tr.innerHTML = `
          <td class="gs-row-num">${slot.sheetRowNum}</td>
          <td class="gs-muted-cell">${escapeSheetsHtml(codeText)}</td>
          <td>${escapeSheetsHtml(fake.b)}</td>
          <td class="gs-num-cell">${escapeSheetsHtml(fake.c)}</td>
          <td><span class="gs-status-tag ${fake.cls}">${escapeSheetsHtml(fake.d)}</span></td>
          <td class="gs-muted-cell">${escapeSheetsHtml(fake.e)}</td>
          <td class="gs-muted-cell">${escapeSheetsHtml(fake.f)}</td>
        `;
        tbody.appendChild(tr);
        return;
      }

      const idx = slot.questionIndex;
      const question = questions[idx];
      if (!question) return;
      const isActiveRow = idx === currentIdx && !this.completedReport;
      const isUnanswered = question.answerState === "unanswered";
      const disguiseFake = fakePool[slot.disguiseFakeIndex % fakePool.length];
      const codeText = (interleave || masked) ? slot.rowCode : formatCode(idx, false);
      const tr = this.document.createElement("tr");

      if (isActiveRow) {
        activeSheetRowNum = slot.sheetRowNum;
        activeRowCode = codeText;
      }

      const shouldDisguiseRow =
        !isActiveRow &&
        !this.completedReport &&
        (this.singleRowMode || (hideUpcoming && isUnanswered));

      if (shouldDisguiseRow) {
        tr.className = isUnanswered ? "gs-study-disguised" : "gs-fake-filler-row";
        tr.setAttribute("data-sheets-jump-idx", String(idx));
        tr.innerHTML = `
          <td class="gs-row-num">${slot.sheetRowNum}</td>
          <td class="gs-muted-cell">${escapeSheetsHtml(codeText)}</td>
          <td>${escapeSheetsHtml(disguiseFake.b)}</td>
          <td class="gs-num-cell">${escapeSheetsHtml(disguiseFake.c)}</td>
          <td><span class="gs-status-tag ${disguiseFake.cls}">${escapeSheetsHtml(disguiseFake.d)}</span></td>
          <td class="gs-muted-cell">${escapeSheetsHtml(disguiseFake.e)}</td>
          <td class="gs-muted-cell">${escapeSheetsHtml(disguiseFake.f)}</td>
        `;
        if (isUnanswered) {
          tr.addEventListener("click", () => {
            this.jumpToStudyQuestion(idx);
          });
        }
        tbody.appendChild(tr);
        return;
      }

      tr.className = isActiveRow ? "gs-study-row gs-study-active" : "gs-study-row gs-study-inactive";

      const promptText = this.getQuestionPromptText(question, idx);
      const lastTyped = question.userAnswers?.length
        ? question.userAnswers[question.userAnswers.length - 1]
        : "";
      const correctDisplay = this.getCorrectAnswerForDisplay(question);
      const rawSecText = question.answerState !== "unanswered" && question.timeSpent > 0
        ? `${question.timeSpent.toFixed(1)}s`
        : "";

      let statusHtml = `<span class="gs-status-tag gs-status-pending">${masked ? "Chờ soát" : "Chờ nhập"}</span>`;
      let noteText = rawSecText;
      if (isActiveRow && question.practiceRepeatActive) {
        statusHtml = masked
          ? `<span class="gs-status-tag gs-status-retry" title="Đáp án: ${escapeSheetsHtml(correctDisplay)}">Đối chiếu lại</span>`
          : `<span class="gs-status-tag gs-status-retry">Gõ lại → ${escapeSheetsHtml(correctDisplay)}</span>`;
        if (masked) noteText = "Kiểm tra lại";
      } else if (isActiveRow) {
        statusHtml = `<span class="gs-status-tag gs-status-active">${masked ? "Đang soát" : "Đang nhập..."}</span>`;
        if (masked) noteText = "Đang xử lý";
      } else if (question.answerState === "correct") {
        statusHtml = `<span class="gs-status-tag gs-status-ok">${masked ? "Hoàn thành" : "OK"}</span>`;
        if (masked) noteText = "Đã duyệt";
      } else if (question.answerState === "correct_retry") {
        statusHtml = `<span class="gs-status-tag gs-status-retry">${masked ? "Đã đối chiếu" : "OK (lần 2)"}</span>`;
        if (masked) noteText = "Đã soát";
      } else if (question.answerState === "wrong") {
        statusHtml = masked
          ? `<span class="gs-status-tag gs-status-wrong" title="Chuẩn: ${escapeSheetsHtml(correctDisplay)}">Chênh lệch</span>`
          : `<span class="gs-status-tag gs-status-wrong" title="Đáp án đúng: ${escapeSheetsHtml(correctDisplay)}">Lệch → ${escapeSheetsHtml(correctDisplay)}</span>`;
        if (masked) noteText = "Kiểm tra số";
      } else if (masked) {
        noteText = "Chờ duyệt";
      }

      const maskAnsweredColC = Boolean(this.stealthStyle.maskAnsweredColC);
      const inputCellHtml = isActiveRow
        ? `<td class="gs-cell-active gs-col-input-cell"><input type="text" id="sheets-active-cell-input" class="gs-cell-input" autocomplete="off" spellcheck="false" placeholder="${escapeSheetsHtml(this.getInputPlaceholder(question))}" /></td>`
        : maskAnsweredColC && question.answerState !== "unanswered"
          ? `<td class="gs-num-cell" title="Đã nhập: ${escapeSheetsHtml(lastTyped)} · Chuẩn: ${escapeSheetsHtml(correctDisplay)}"><span class="gs-cell-val">${escapeSheetsHtml(disguiseFake.c)}</span></td>`
          : `<td class="gs-col-input-cell" title="${escapeSheetsHtml(lastTyped)}"><span class="gs-col-input-val">${escapeSheetsHtml(lastTyped)}</span></td>`;

      const projectCode = disguiseProjectTag(question.vocab?.projectName, idx);
      const colFText = masked ? disguiseFake.f : (question.vocab?.projectName || "N5");
      const colFTitle = masked ? `${projectCode} · ${disguiseFake.f}` : colFText;
      const colETitle = rawSecText ? `${noteText} (${rawSecText})` : noteText;

      tr.innerHTML = `
        <td class="gs-row-num ${isActiveRow ? "active-row-hdr" : ""}">${slot.sheetRowNum}</td>
        <td class="gs-muted-cell"><span class="gs-cell-val">${escapeSheetsHtml(codeText)}</span></td>
        <td title="${escapeSheetsHtml(promptText)}" class="${question.mode === "audio_to_meaning" && isActiveRow ? "gs-clickable-cell" : ""}" data-sheets-prompt-idx="${idx}"><span class="gs-cell-val">${escapeSheetsHtml(promptText)}</span></td>
        ${inputCellHtml}
        <td><span class="gs-cell-val">${statusHtml}</span></td>
        <td class="gs-muted-cell ${masked ? "" : "gs-num-cell"}" title="${escapeSheetsHtml(colETitle)}"><span class="gs-cell-val">${escapeSheetsHtml(noteText)}</span></td>
        <td class="gs-muted-cell" title="${escapeSheetsHtml(colFTitle)}"><span class="gs-cell-val">${escapeSheetsHtml(colFText)}</span></td>
      `;
      if (isActiveRow) tr.id = "sheets-active-row";
      tbody.appendChild(tr);
    });

    let nextRowNum = rowPlan.length + 2;

    if (this.completedReport) {
      const sumRow = this.document.createElement("tr");
      const r = this.completedReport;
      summaryRowNum = nextRowNum++;
      sumRow.id = "sheets-summary-row";
      sumRow.className = "gs-summary-row gs-study-row gs-study-inactive";
      sumRow.innerHTML = masked
        ? `
          <td class="gs-row-num active-row-hdr">${summaryRowNum}</td>
          <td style="font-weight:700;"><span class="gs-cell-val">TỔNG</span></td>
          <td style="font-weight:700;"><span class="gs-cell-val">Tổng hợp ${r.totalQuestions} hạng mục (${r.accuracy}%)</span></td>
          <td style="font-weight:700;"><span class="gs-cell-val">Đạt: ${r.correctCount} · Rà soát: ${r.correctRetryCount} · Lệch: ${r.wrongCount}</span></td>
          <td><span class="gs-cell-val"><span class="gs-status-tag gs-status-ok">Đã đồng bộ</span></span></td>
          <td class="gs-muted-cell"><span class="gs-cell-val">Đã duyệt</span></td>
          <td class="gs-muted-cell"><span class="gs-cell-val">29/12</span></td>
        `
        : `
          <td class="gs-row-num active-row-hdr">${summaryRowNum}</td>
          <td style="font-weight:700;"><span class="gs-cell-val">TỔNG</span></td>
          <td style="font-weight:700;"><span class="gs-cell-val">Hoàn thành ${r.totalQuestions} câu (${r.accuracy}%)</span></td>
          <td style="font-weight:700;"><span class="gs-cell-val">Đúng ngay: ${r.correctCount} · Lần 2: ${r.correctRetryCount} · Sai: ${r.wrongCount}</span></td>
          <td><span class="gs-cell-val"><span class="gs-status-tag gs-status-ok">Đã lưu FSRS</span></span></td>
          <td class="gs-num-cell"><span class="gs-cell-val">${r.averageTime.toFixed(1)}s/câu</span></td>
          <td class="gs-muted-cell"><span class="gs-cell-val">Hoàn tất</span></td>
        `;
      tbody.appendChild(sumRow);
    }

    const totalVisualRows = Math.max(18, nextRowNum + 4);
    for (let r = nextRowNum; r <= totalVisualRows; r++) {
      const empty = this.document.createElement("tr");
      empty.innerHTML = `<td class="gs-row-num">${r}</td><td></td><td></td><td></td><td></td><td></td><td></td>`;
      tbody.appendChild(empty);
    }

    if (currentQuestion && !this.completedReport) {
      if (nameBox) nameBox.textContent = `C${activeSheetRowNum}`;
      if (!this.lastFxText) {
        this.setFx(`=VLOOKUP("${activeRowCode}", Data_Q4!A:D, 3, FALSE)`);
      } else {
        this.setFx(this.lastFxText, this.lastFxTone);
      }
      this.bindActiveCellInput(currentQuestion);

      const promptCell = tbody.querySelector(`[data-sheets-prompt-idx="${currentIdx}"]`);
      if (promptCell && currentQuestion.mode === "audio_to_meaning" && this.stealthStyle.hideAudioPrompt) {
        promptCell.addEventListener("click", () => {
          currentQuestion.promptRevealed = true;
          this.setFx(`#VIEW: ${this.cleanToKanaOnly(currentQuestion.vocab.japanese)}`, "hint");
          this.render();
        });
      }

      const activeRowEl = this.document.getElementById("sheets-active-row");
      if (activeRowEl && typeof activeRowEl.scrollIntoView === "function") {
        try {
          activeRowEl.scrollIntoView({ block: "center", behavior: "auto" });
        } catch {}
      }
    } else if (this.completedReport) {
      if (nameBox) nameBox.textContent = `C${summaryRowNum}`;
      this.setFx(
        masked
          ? `=SUMIF(D2:D${Math.max(2, summaryRowNum - 1)}, "Hoàn thành") // ${this.completedReport.correctCount}/${this.completedReport.totalQuestions} (${this.completedReport.accuracy}%)`
          : `=COMPLETE("Hoàn tất ${this.completedReport.correctCount}/${this.completedReport.totalQuestions} (${this.completedReport.accuracy}%) — Bấm ↻ Làm lại hoặc Báo cáo chi tiết trên thanh công cụ")`,
        "ok"
      );
      const sumEl = this.document.getElementById("sheets-summary-row");
      if (sumEl && typeof sumEl.scrollIntoView === "function") {
        try {
          sumEl.scrollIntoView({ block: "center", behavior: "auto" });
        } catch {}
      }
    }

    this.updateToolbarControls(currentQuestion);
    this.updateBottomSummary();
  }

  bindActiveCellInput(question) {
    const inputEl = this.document?.getElementById("sheets-active-cell-input");
    if (!inputEl) return;

    if (this.activeInputEl && this.activeInputOnInput) {
      this.activeInputEl.removeEventListener?.("input", this.activeInputOnInput);
    }
    if (this.activeInputEl && this.activeInputOnKeyDown) {
      this.activeInputEl.removeEventListener?.("keydown", this.activeInputOnKeyDown);
    }

    const targetMode = this.getTargetImeMode(question);
    this.activeImeMode = targetMode;

    this.imeController = bindKanaInput(inputEl, {
      mode: targetMode,
      onStateChange: ({ isEnabled, mode }) => {
        this.activeImeMode = isEnabled ? mode : "raw";
        this.updateToolbarControls(question);
      }
    });

    try {
      inputEl.focus({ preventScroll: true });
    } catch {
      inputEl.focus();
    }

    const onInput = () => {
      const hideLiveEcho =
        this.stealthStyle.maskTypingChars ||
        this.stealthStyle.inputBlur > 0 ||
        this.stealthStyle.inputOpacity <= 50;
      if (hideLiveEcho) {
        return;
      }
      if (inputEl.value) {
        this.setFx(inputEl.value);
      }
    };

    const onKeyDown = event => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        this.submitActiveCell();
      } else if (event.key === "Tab") {
        event.preventDefault();
        event.stopPropagation();
        if (event.shiftKey) {
          this.jumpToNextStudyQuestion(-1);
        } else if (inputEl.value.trim()) {
          this.submitActiveCell();
        } else {
          this.jumpToNextStudyQuestion(1);
        }
      } else if (event.key === "F4" || (event.altKey && (event.key === "s" || event.key === "S"))) {
        event.preventDefault();
        event.stopPropagation();
        this.speakJapanese(this.cleanToKanaOnly(question.vocab.japanese), true);
      }
    };

    this.activeInputEl = inputEl;
    this.activeInputOnInput = onInput;
    this.activeInputOnKeyDown = onKeyDown;
    inputEl.addEventListener("input", onInput);
    inputEl.addEventListener("keydown", onKeyDown);
  }

  submitActiveCell() {
    if (!this.active || this.bossMode || !this.session || this.completedReport) return;
    const question = this.session.getCurrentQuestion();
    const inputEl = this.document?.getElementById("sheets-active-cell-input");
    if (!question || !inputEl) return;

    let answer = inputEl.value.trim();
    if (this.imeController && typeof this.imeController.finalize === "function") {
      answer = this.imeController.finalize().trim();
    }
    if (!answer) return;

    if (question.practiceRepeatActive) {
      const res = this.session.submitPracticeAnswer(answer);
      if (res.status === "practice_correct") {
        this.setFx(`✓ Đã gõ lại chuẩn: ${this.getCorrectAnswerForDisplay(question)}`, "ok");
        this.advanceOrFinish();
      } else if (res.status === "near_match") {
        question.practiceRepeatActive = true;
        this.setFx(`#TYPO: Gần đúng ("${answer}") — Kiểm tra chính tả rồi gõ lại (hoặc Tab bỏ qua)`, "hint");
        inputEl.focus();
      } else {
        // submitPracticeAnswer() đặt practiceRepeatActive = false nên phải bật lại để không kẹt ô
        question.practiceRepeatActive = true;
        inputEl.value = "";
        this.setFx(`#RETRY: Chưa khớp ("${answer}") · Gõ lại: ${res.correctAnswer || this.getCorrectAnswerForDisplay(question)} (hoặc nhấn Tab bỏ qua)`, "error");
        inputEl.focus();
      }
      return;
    }

    const result = this.session.submitAnswer(answer);

    if (result.status === "error") {
      this.advanceOrFinish();
      return;
    }

    if (result.status === "near_match" || result.status === "meaning_near") {
      this.setFx(`#TYPO: Gần đúng ("${answer}") — Kiểm tra chính tả rồi nhập lại (không trừ lượt)`, "hint");
      inputEl.focus();
      return;
    }

    if (result.status === "meaning_progress") {
      inputEl.value = "";
      inputEl.placeholder = `Nhập nghĩa khác · còn ${result.remaining}...`;
      this.setFx(`✓ Đã đúng ${result.completed}/${result.total} (${result.matchedAnswer}) · Nhập tiếp nghĩa còn lại`, "ok");
      inputEl.focus();
      return;
    }

    if (result.status === "meaning_duplicate") {
      inputEl.value = "";
      const dupMsg = result.wasAlreadyRevealed
        ? `#DONE: Nghĩa "${answer}" đã mở đáp án trước đó · Hãy nhập ${result.remaining} nghĩa còn lại`
        : `#DUP: Nghĩa "${answer}" đã nhập rồi · Còn ${result.remaining} nghĩa`;
      this.setFx(dupMsg, "hint");
      inputEl.focus();
      return;
    }

    if (result.status === "meaning_retry") {
      inputEl.value = "";
      this.setFx(`#CHECK: Chưa khớp ${result.attempt}/${result.maxAttempts} · Gợi ý: ${result.hint}`, "hint");
      inputEl.focus();
      return;
    }

    if (result.status === "meaning_revealed") {
      inputEl.value = "";
      inputEl.placeholder = `Nhập nghĩa tiếp theo · còn ${result.remaining}...`;
      this.setFx(`#DIFF: Đáp án phần đó là "${result.revealedAnswer}" · Còn ${result.remaining} nghĩa`, "error");
      inputEl.focus();
      return;
    }

    if (result.status === "retry_allowed") {
      inputEl.value = "";
      inputEl.placeholder = `Gợi ý: ${result.hint} (nhập lại...)`;
      this.setFx(`#CHECK: Chưa khớp ("${answer}") · Gợi ý: ${result.hint} — Nhập lại lần 2 hoặc bấm "Xem đáp án"`, "hint");
      inputEl.focus();
      return;
    }

    if (result.status === "correct") {
      const jp = this.cleanToKanaOnly(question.vocab.japanese);
      const extra = result.fullAnswerNote ? ` · Đầy đủ: ${result.fullAnswerNote}` : "";
      this.setFx(`✓ OK · ${jp} [${question.vocab.romaji}] — ${question.vocab.meaning}${extra}`, "ok");
      this.advanceOrFinish();
      return;
    }

    if (result.status === "wrong") {
      const correctDisplay = this.getCorrectAnswerForDisplay(question);
      const wrongFx = result.wasLastMeaningCorrect && result.wasRevealed
        ? `#PARTIAL: Đúng "${result.lastMatchedAnswer}" · Chưa thuộc vì trước đó đã mở: ${(result.revealedAnswers || []).join(", ")}`
        : `#DIFF: Bạn nhập "${answer}" | Chuẩn: ${correctDisplay} (${question.vocab.romaji})`;
      this.setFx(wrongFx, "error");
      if (this.session.canPracticeRepeatCurrentQuestion()) {
        this.session.startPracticeRepeat();
        this.render();
      } else {
        this.advanceOrFinish();
      }
    }
  }

  revealCurrentAnswer() {
    if (!this.active || this.bossMode || !this.session || this.completedReport) return;
    const question = this.session.getCurrentQuestion();
    if (!question || question.answerState !== "unanswered") return;

    const correctDisplay = this.getCorrectAnswerForDisplay(question);
    const inputEl = this.document?.getElementById("sheets-active-cell-input");
    const typed = inputEl?.value?.trim() || "(xem đáp án)";

    if (typeof this.onRevealAnswer === "function") {
      this.onRevealAnswer(question);
    }

    question.answerState = "wrong";
    question.answerSignal = "revealed";
    question.attempts = Math.max(question.attempts || 0, 2);
    if (!question.userAnswers.length) {
      question.userAnswers.push(typed);
    }

    this.setFx(`#REVEAL: Đáp án chuẩn là "${correctDisplay}" (${question.vocab.romaji})`, "error");
    if (this.session.canPracticeRepeatCurrentQuestion()) {
      this.session.startPracticeRepeat();
      this.render();
    } else {
      this.advanceOrFinish();
    }
  }

  advanceOrFinish() {
    if (!this.session) return;
    const currentIdx = this.session.currentIndex ?? 0;
    const nextUnanswered = this.findNextUnansweredIndex(currentIdx, 1);

    if (nextUnanswered === currentIdx + 1 && typeof this.session.nextQuestion === "function") {
      if (this.session.nextQuestion()) {
        this.render();
        return;
      }
    } else if (nextUnanswered >= 0) {
      if (typeof this.session.jumpToQuestion === "function") {
        this.session.jumpToQuestion(nextUnanswered);
      } else {
        this.session.currentIndex = nextUnanswered;
        if (typeof this.session.startQuestionTimer === "function") {
          this.session.startQuestionTimer();
        }
      }
      this.render();
      return;
    }

    const report = this.session.complete();
    if (report) {
      this.completedReport = report;
      if (typeof this.onCompleteSession === "function") {
        this.onCompleteSession(report);
      }
    }
    this.render();
  }
}
