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
const FAKE_ROWS_STORAGE_KEY = "nihongo_sheets_fake_row_count";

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
  const safeCount = Math.max(0, Math.min(MAX_FAKE_ROWS + BOSS_REPORT_ROWS.length, Math.trunc(Number(count) || 0)));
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
    const statusObj = FAKE_STATUSES[(extraIdx * 3 + 2) % FAKE_STATUSES.length];
    const day = 4 + ((extraIdx * 7) % 20);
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
      b: `${action} ${domain}`,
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

function escapeSheetsHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatCode(index) {
  return `TASK-${String(index + 1).padStart(2, "0")}`;
}

function isMeaningMode(mode) {
  return mode === "jp_to_meaning" || mode === "romaji_to_meaning" || mode === "audio_to_meaning";
}

function getImeModeLabel(imeMode) {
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
    this.extraFakeRowCount = this.loadSavedFakeRowCount();
    this.session = null;
    this.completedReport = null;
    this.lastEscAt = 0;
    this.imeController = null;
    this.activeImeMode = "raw";
    this.lastFxText = "";
    this.lastFxTone = "";
    this.savedTitle = "";
    this.savedIcons = [];
    this.boundEvents = false;

    this.handleGlobalKeyDown = this.handleGlobalKeyDown.bind(this);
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

    this.applyDisguisedDocumentMeta();
    this.document.body.classList.add("sheets-stealth-active");
    const shell = this.document.getElementById("sheets-stealth-shell");
    if (shell) shell.hidden = false;

    this.document.addEventListener("keydown", this.handleGlobalKeyDown);
    this.render();
  }

  deactivate() {
    if (!this.active && !this.savedTitle) return;
    this.active = false;
    this.bossMode = false;
    this.session = null;
    this.completedReport = null;
    this.imeController = null;

    if (this.document) {
      this.document.removeEventListener("keydown", this.handleGlobalKeyDown);
      this.document.body.classList.remove("sheets-stealth-active");
      const shell = this.document.getElementById("sheets-stealth-shell");
      if (shell) shell.hidden = true;
    }
    this.restoreDocumentMeta();
  }

  toggleBossMode() {
    this.setBossMode(!this.bossMode);
  }

  setBossMode(enabled) {
    if (!this.active) return;
    this.bossMode = Boolean(enabled);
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

  handleGlobalKeyDown(event) {
    if (!this.active) return;
    if (event.key === "Escape") {
      const now = Date.now();
      if (now - this.lastEscAt < 450) {
        event.preventDefault();
        event.stopPropagation();
        this.toggleBossMode();
        this.lastEscAt = 0;
      } else {
        this.lastEscAt = now;
      }
    }
  }

  getQuestionPromptText(question) {
    if (!question) return "";
    if (question.mode === "jp_to_meaning") {
      return this.cleanToKanaOnly(question.vocab.japanese);
    }
    if (question.mode === "romaji_to_meaning") {
      return question.vocab.romaji || "";
    }
    if (question.mode === "audio_to_meaning") {
      if (question.promptRevealed || question.answerState !== "unanswered") {
        return this.cleanToKanaOnly(question.vocab.japanese);
      }
      return `[AUDIO · ${question.vocab.projectName || "Nghe"}] (Tab để nghe)`;
    }
    return question.vocab.meaning || "";
  }

  getInputPlaceholder(question) {
    if (!question) return "";
    if (question.practiceRepeatActive) {
      return `Gõ lại 1 lần để nhớ: ${this.getCorrectAnswerForDisplay(question)}`;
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
    const densityBtn = this.document.getElementById("sheets-tb-density-btn");
    if (densityBtn) {
      densityBtn.textContent = this.singleRowMode ? "Hiển thị: 1 dòng" : "Hiển thị: Bảng";
      densityBtn.classList.toggle("is-active", this.singleRowMode);
    }

    const fakeDataBtn = this.document.getElementById("sheets-tb-fake-data-btn");
    if (fakeDataBtn) {
      const isAtMax = this.extraFakeRowCount >= MAX_FAKE_ROWS;
      fakeDataBtn.textContent = this.extraFakeRowCount > 0
        ? `+ Fake data (${this.extraFakeRowCount})`
        : "+ Fake data";
      fakeDataBtn.classList.toggle("is-active", this.extraFakeRowCount > 0);
      fakeDataBtn.title = isAtMax
        ? `Đã đạt tối đa ${MAX_FAKE_ROWS} dòng giả (Giữ Shift + nhấp để xóa về 0)`
        : `Thêm +${FAKE_DATA_STEP} dòng dữ liệu công việc giả (Hiện có +${this.extraFakeRowCount} dòng · Giữ Shift + nhấp để đặt lại)`;
    }

    const bossBtn = this.document.getElementById("sheets-tb-boss-btn");
    if (bossBtn) {
      bossBtn.textContent = this.bossMode ? "↩ Quay lại ôn" : "Ẩn nhanh (Esc×2)";
      bossBtn.classList.toggle("is-active", this.bossMode);
    }

    const imeBtn = this.document.getElementById("sheets-tb-ime-btn");
    if (imeBtn) {
      imeBtn.textContent = `Input: ${getImeModeLabel(this.activeImeMode)}`;
      imeBtn.disabled = this.bossMode || !question || question.mode !== "meaning_to_japanese";
    }

    const revealBtn = this.document.getElementById("sheets-tb-reveal-btn");
    if (revealBtn) {
      const canReveal = Boolean(!this.bossMode && question && question.answerState === "unanswered" && !this.completedReport);
      revealBtn.style.display = canReveal ? "inline-flex" : "none";
    }

    const reportBtn = this.document.getElementById("sheets-tb-report-btn");
    if (reportBtn) {
      reportBtn.style.display = this.completedReport && !this.bossMode ? "inline-flex" : "none";
    }

    const restartBtn = this.document.getElementById("sheets-tb-restart-btn");
    if (restartBtn) {
      restartBtn.style.display = this.completedReport && !this.bossMode ? "inline-flex" : "none";
    }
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
    summaryEl.textContent = `Đếm: ${answered.length}/${questions.length} · Đạt: ${pct}%`;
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

    if (this.bossMode) {
      this.renderBossGrid(tbody, nameBox);
      return;
    }

    this.document.getElementById("sheets-tab-study")?.classList.add("active");
    this.document.getElementById("sheets-tab-boss")?.classList.remove("active");

    const questions = this.session?.questions || [];
    const currentIdx = this.completedReport ? -1 : (this.session?.currentIndex ?? 0);
    const currentQuestion = currentIdx >= 0 ? questions[currentIdx] : null;

    const firstMode = currentQuestion?.mode || questions[0]?.mode || "meaning_to_romaji";
    const colTitleB = isMeaningMode(firstMode) ? "Mã hạng mục gốc" : "Mô tả đầu mục";
    const colTitleC = firstMode === "meaning_to_japanese"
      ? "Giá trị nhập (JP)"
      : firstMode === "meaning_to_romaji"
        ? "Giá trị nhập (Code)"
        : "Diễn giải (VN)";

    const hdr = this.document.createElement("tr");
    hdr.className = "gs-header-row";
    hdr.innerHTML = `
      <td class="gs-row-num">1</td>
      <td>Mã mục</td>
      <td>${escapeSheetsHtml(colTitleB)}</td>
      <td>${escapeSheetsHtml(colTitleC)}</td>
      <td>Trạng thái</td>
      <td>Thời gian</td>
      <td>Phân loại</td>
    `;
    tbody.appendChild(hdr);

    const singleRowFakePool = this.singleRowMode
      ? generateFakeBusinessRows(Math.max(questions.length, BOSS_REPORT_ROWS.length))
      : [];

    questions.forEach((question, idx) => {
      const sheetRowNum = idx + 2;
      const isActiveRow = idx === currentIdx && !this.completedReport;
      const tr = this.document.createElement("tr");

      if (this.singleRowMode && !isActiveRow && !this.completedReport) {
        const fake = singleRowFakePool[idx % singleRowFakePool.length];
        tr.innerHTML = `
          <td class="gs-row-num">${sheetRowNum}</td>
          <td class="gs-muted-cell">${escapeSheetsHtml(fake.a)}</td>
          <td>${escapeSheetsHtml(fake.b)}</td>
          <td class="gs-num-cell">${escapeSheetsHtml(fake.c)}</td>
          <td><span class="gs-status-tag ${fake.cls}">${escapeSheetsHtml(fake.d)}</span></td>
          <td class="gs-muted-cell">${escapeSheetsHtml(fake.e)}</td>
          <td class="gs-muted-cell">${escapeSheetsHtml(fake.f)}</td>
        `;
        tbody.appendChild(tr);
        return;
      }

      const promptText = this.getQuestionPromptText(question);
      const lastTyped = question.userAnswers?.length
        ? question.userAnswers[question.userAnswers.length - 1]
        : "";
      const correctDisplay = this.getCorrectAnswerForDisplay(question);
      const secText = question.answerState !== "unanswered" && question.timeSpent > 0
        ? `${question.timeSpent.toFixed(1)}s`
        : "";

      let statusHtml = `<span class="gs-status-tag gs-status-pending">Chờ nhập</span>`;
      if (isActiveRow && question.practiceRepeatActive) {
        statusHtml = `<span class="gs-status-tag gs-status-retry">Gõ lại → ${escapeSheetsHtml(correctDisplay)}</span>`;
      } else if (isActiveRow) {
        statusHtml = `<span class="gs-status-tag gs-status-active">Đang nhập...</span>`;
      } else if (question.answerState === "correct") {
        statusHtml = `<span class="gs-status-tag gs-status-ok">OK</span>`;
      } else if (question.answerState === "correct_retry") {
        statusHtml = `<span class="gs-status-tag gs-status-retry">OK (lần 2)</span>`;
      } else if (question.answerState === "wrong") {
        statusHtml = `<span class="gs-status-tag gs-status-wrong" title="Đáp án đúng: ${escapeSheetsHtml(correctDisplay)}">Lệch → ${escapeSheetsHtml(correctDisplay)}</span>`;
      }

      const inputCellHtml = isActiveRow
        ? `<td class="gs-cell-active"><input type="text" id="sheets-active-cell-input" class="gs-cell-input" autocomplete="off" spellcheck="false" placeholder="${escapeSheetsHtml(this.getInputPlaceholder(question))}" /></td>`
        : `<td title="${escapeSheetsHtml(lastTyped)}">${escapeSheetsHtml(lastTyped)}</td>`;

      const tagText = question.vocab?.projectName || "N5";
      tr.innerHTML = `
        <td class="gs-row-num ${isActiveRow ? "active-row-hdr" : ""}">${sheetRowNum}</td>
        <td class="gs-muted-cell">${formatCode(idx)}</td>
        <td title="${escapeSheetsHtml(promptText)}" class="${question.mode === "audio_to_meaning" && isActiveRow ? "gs-clickable-cell" : ""}" data-sheets-prompt-idx="${idx}">${escapeSheetsHtml(promptText)}</td>
        ${inputCellHtml}
        <td>${statusHtml}</td>
        <td class="gs-muted-cell gs-num-cell">${escapeSheetsHtml(secText)}</td>
        <td class="gs-muted-cell" title="${escapeSheetsHtml(tagText)}">${escapeSheetsHtml(tagText)}</td>
      `;
      if (isActiveRow) tr.id = "sheets-active-row";
      tbody.appendChild(tr);
    });

    if (this.completedReport) {
      const sumRow = this.document.createElement("tr");
      const r = this.completedReport;
      sumRow.className = "gs-summary-row";
      sumRow.innerHTML = `
        <td class="gs-row-num active-row-hdr">${questions.length + 2}</td>
        <td style="font-weight:700;">TỔNG</td>
        <td style="font-weight:700;">Hoàn thành ${r.totalQuestions} câu (${r.accuracy}%)</td>
        <td style="font-weight:700;">Đúng ngay: ${r.correctCount} · Lần 2: ${r.correctRetryCount} · Sai: ${r.wrongCount}</td>
        <td><span class="gs-status-tag gs-status-ok">Đã lưu FSRS</span></td>
        <td class="gs-num-cell">${r.averageTime.toFixed(1)}s/câu</td>
        <td class="gs-muted-cell">Hoàn tất</td>
      `;
      tbody.appendChild(sumRow);
    }

    let nextRowNum = questions.length + (this.completedReport ? 3 : 2);

    if (this.extraFakeRowCount > 0) {
      const fillerOffset = this.singleRowMode ? questions.length : 0;
      const fillerRows = generateFakeBusinessRows(this.extraFakeRowCount, fillerOffset);
      fillerRows.forEach(fake => {
        const tr = this.document.createElement("tr");
        tr.className = "gs-fake-filler-row";
        tr.innerHTML = `
          <td class="gs-row-num">${nextRowNum++}</td>
          <td class="gs-muted-cell">${escapeSheetsHtml(fake.a)}</td>
          <td>${escapeSheetsHtml(fake.b)}</td>
          <td class="gs-num-cell">${escapeSheetsHtml(fake.c)}</td>
          <td><span class="gs-status-tag ${fake.cls}">${escapeSheetsHtml(fake.d)}</span></td>
          <td class="gs-muted-cell">${escapeSheetsHtml(fake.e)}</td>
          <td class="gs-muted-cell">${escapeSheetsHtml(fake.f)}</td>
        `;
        tbody.appendChild(tr);
      });
    }

    const totalVisualRows = Math.max(18, nextRowNum + 4);
    for (let r = nextRowNum; r <= totalVisualRows; r++) {
      const empty = this.document.createElement("tr");
      empty.innerHTML = `<td class="gs-row-num">${r}</td><td></td><td></td><td></td><td></td><td></td><td></td>`;
      tbody.appendChild(empty);
    }

    if (currentQuestion && !this.completedReport) {
      if (nameBox) nameBox.textContent = `C${currentIdx + 2}`;
      if (!this.lastFxText) {
        this.setFx(`=VLOOKUP("${formatCode(currentIdx)}", MasterData!A:D, 3, FALSE)`);
      } else {
        this.setFx(this.lastFxText, this.lastFxTone);
      }
      this.bindActiveCellInput(currentQuestion);

      const promptCell = tbody.querySelector(`[data-sheets-prompt-idx="${currentIdx}"]`);
      if (promptCell && currentQuestion.mode === "audio_to_meaning") {
        promptCell.addEventListener("click", () => {
          currentQuestion.promptRevealed = true;
          this.setFx(`#VIEW: ${this.cleanToKanaOnly(currentQuestion.vocab.japanese)}`, "hint");
          this.render();
        });
      }

      const activeRowEl = this.document.getElementById("sheets-active-row");
      if (activeRowEl && typeof activeRowEl.scrollIntoView === "function") {
        try {
          activeRowEl.scrollIntoView({ block: "nearest", behavior: "auto" });
        } catch {}
      }
    } else if (this.completedReport) {
      if (nameBox) nameBox.textContent = `C${questions.length + 2}`;
      this.setFx(
        `=COMPLETE("Hoàn tất ${this.completedReport.correctCount}/${this.completedReport.totalQuestions} (${this.completedReport.accuracy}%) — Bấm ↻ Làm lại hoặc Báo cáo chi tiết trên thanh công cụ")`,
        "ok"
      );
    }

    this.updateToolbarControls(currentQuestion);
    this.updateBottomSummary();
  }

  bindActiveCellInput(question) {
    const inputEl = this.document?.getElementById("sheets-active-cell-input");
    if (!inputEl) return;

    const targetMode = this.getTargetImeMode(question);
    this.activeImeMode = targetMode;

    this.imeController = bindKanaInput(inputEl, {
      mode: targetMode,
      onStateChange: ({ isEnabled, mode }) => {
        this.activeImeMode = isEnabled ? mode : "raw";
        this.updateToolbarControls(question);
      }
    });

    inputEl.focus();

    inputEl.addEventListener("input", () => {
      if (inputEl.value) {
        this.setFx(inputEl.value);
      }
    });

    inputEl.addEventListener("keydown", event => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        this.submitActiveCell();
      } else if (event.key === "Tab") {
        event.preventDefault();
        event.stopPropagation();
        this.speakJapanese(this.cleanToKanaOnly(question.vocab.japanese), true);
      }
    });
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
        this.setFx(`#TYPO: Gần đúng ("${answer}") — Kiểm tra chính tả rồi gõ lại`, "hint");
        inputEl.focus();
      } else {
        inputEl.value = "";
        this.setFx(`#RETRY: Chưa khớp ("${answer}") · Hãy gõ lại: ${res.correctAnswer}`, "error");
        inputEl.focus();
      }
      return;
    }

    const result = this.session.submitAnswer(answer);

    if (result.status === "near_match") {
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
      this.setFx(`#DUP: Nghĩa "${answer}" đã nhập rồi · Còn ${result.remaining} nghĩa`, "hint");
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
      this.setFx(
        `#DIFF: Bạn nhập "${answer}" | Chuẩn: ${correctDisplay} (${question.vocab.romaji})`,
        "error"
      );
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
    const hasNext = this.session.nextQuestion();
    if (hasNext) {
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
