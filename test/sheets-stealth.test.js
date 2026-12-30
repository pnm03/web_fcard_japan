import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  BOSS_REPORT_ROWS,
  DEFAULT_STEALTH_STYLE,
  FAKE_DATA_STEP,
  SHEETS_FAVICON_DATA_URI,
  SHEETS_STEALTH_TITLE,
  STEALTH_STYLE_PRESETS,
  SheetsStealthController,
  buildInterleavedRowPlan,
  disguiseProjectTag,
  generateFakeBusinessRows,
  isDarkHexColor,
  normalizeStealthStyle
} from "../src/sheets-stealth.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function createMockElement(tagName = "div", id = "") {
  const attrs = new Map();
  const listeners = new Map();
  const classes = new Set();
  let innerHtmlVal = "";
  const el = {
    tagName: tagName.toUpperCase(),
    id,
    hidden: false,
    value: "",
    textContent: "",
    get innerHTML() {
      return innerHtmlVal;
    },
    set innerHTML(val) {
      innerHtmlVal = String(val ?? "");
      if (innerHtmlVal === "") {
        el.children.length = 0;
      }
    },
    placeholder: "",
    disabled: false,
    style: {
      vars: {},
      setProperty(k, v) {
        this.vars[k] = String(v);
      },
      getPropertyValue(k) {
        return this.vars[k] || "";
      }
    },
    checked: false,
    children: [],
    classList: {
      add: (...names) => names.forEach(n => classes.add(n)),
      remove: (...names) => names.forEach(n => classes.delete(n)),
      toggle: (name, force) => {
        if (force === undefined) {
          if (classes.has(name)) classes.delete(name);
          else classes.add(name);
        } else if (force) classes.add(name);
        else classes.delete(name);
      },
      contains: name => classes.has(name)
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: k => attrs.get(k) ?? null,
    addEventListener: (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener: (type, fn) => {
      const list = listeners.get(type) || [];
      listeners.set(type, list.filter(item => item !== fn));
    },
    dispatch: (type, event = {}) => {
      const list = listeners.get(type) || [];
      list.forEach(fn => fn({ preventDefault() {}, stopPropagation() {}, ...event }));
    },
    appendChild: child => {
      el.children.push(child);
      return child;
    },
    querySelector: () => null,
    focus: () => {},
    scrollIntoView: () => {}
  };
  return el;
}

function createMockDocument() {
  const byId = new Map();
  const ids = [
    "sheets-stealth-shell",
    "sheets-tbody",
    "sheets-name-box-cell",
    "sheets-formula-display",
    "sheets-bottom-summary",
    "sheets-tab-study",
    "sheets-tab-boss",
    "sheets-fake-share-btn",
    "sheets-tb-boss-btn",
    "sheets-tb-density-btn",
    "sheets-tb-fake-data-btn",
    "sheets-tb-style-btn",
    "sheets-tb-color-btn",
    "sheets-tb-size-btn",
    "sheets-tb-ime-btn",
    "sheets-tb-reveal-btn",
    "sheets-tb-restart-btn",
    "sheets-tb-report-btn",
    "sheets-tb-exit-btn",
    "sheets-style-popover",
    "sheets-style-reset-btn",
    "sheets-style-close-btn",
    "sheets-opt-input-opacity",
    "sheets-val-input-opacity",
    "sheets-opt-input-blur",
    "sheets-val-input-blur",
    "sheets-opt-input-size",
    "sheets-val-input-size",
    "sheets-opt-input-color",
    "sheets-opt-input-bg",
    "sheets-opt-mask-answered-c",
    "sheets-opt-mask-typing",
    "sheets-opt-study-opacity",
    "sheets-val-study-opacity",
    "sheets-opt-table-opacity",
    "sheets-val-table-opacity",
    "sheets-opt-study-blur",
    "sheets-val-study-blur",
    "sheets-opt-font-size",
    "sheets-val-font-size",
    "sheets-opt-text-color",
    "sheets-opt-bg-color",
    "sheets-opt-outline-color",
    "sheets-opt-interleave-fake",
    "sheets-opt-hide-upcoming",
    "sheets-opt-mask-labels",
    "sheets-opt-dim-inactive",
    "sheets-opt-muted-badges",
    "sheets-opt-hide-audio-prompt",
    "sheets-summary-row",
    "sheets-active-cell-input"
  ];
  ids.forEach(id => byId.set(id, createMockElement(id.includes("input") || id.startsWith("sheets-opt-") ? "input" : "div", id)));
  byId.get("sheets-stealth-shell").hidden = true;
  byId.get("sheets-style-popover").hidden = true;

  const iconLink = createMockElement("link");
  iconLink.setAttribute("rel", "icon");
  iconLink.setAttribute("href", "/favicon.ico");

  const docListeners = new Map();
  return {
    title: "MIW Nihongo - Sổ Tay Luyện Tập Tiếng Nhật",
    body: createMockElement("body"),
    iconLink,
    byId,
    getElementById: id => byId.get(id) || null,
    querySelectorAll: selector => (selector === 'link[rel*="icon"]' ? [iconLink] : []),
    createElement: tag => createMockElement(tag),
    addEventListener: (type, fn) => {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    removeEventListener: (type, fn) => {
      const list = docListeners.get(type) || [];
      docListeners.set(type, list.filter(item => item !== fn));
    },
    dispatch: (type, event = {}) => {
      const list = docListeners.get(type) || [];
      list.forEach(fn => fn({ preventDefault() {}, stopPropagation() {}, ...event }));
    }
  };
}

test("index.html, style.css & ui.js: tích hợp đầy đủ cấu trúc Google Sheets Stealth", () => {
  const html = fs.readFileSync(path.resolve(__dirname, "../index.html"), "utf-8");
  const css = fs.readFileSync(path.resolve(__dirname, "../src/style.css"), "utf-8");
  const ui = fs.readFileSync(path.resolve(__dirname, "../src/ui.js"), "utf-8");

  assert.ok(html.includes('id="quiz-setup-sheets-stealth"'), "Phải có checkbox bật Google Sheets ở trang thiết lập");
  assert.ok(html.includes('id="quiz-switch-sheets-btn"'), "Phải có nút chuyển sang Google Sheets ngay trong phiên kiểm tra");
  assert.ok(html.includes('id="sheets-stealth-shell"'), "Phải có container #sheets-stealth-shell");
  assert.ok(html.includes('id="sheets-tab-boss"'), "Phải có sheet tab Tổng hợp KPI cho Boss Key");
  assert.ok(html.includes('id="sheets-tb-fake-data-btn"'), "Phải có nút + Fake data trên thanh công cụ Google Sheets");
  assert.ok(html.includes('id="sheets-tb-style-btn"'), "Phải có nút Màu & Mờ trên thanh công cụ Google Sheets");
  assert.ok(html.includes('id="sheets-style-popover"'), "Phải có bảng tùy chỉnh #sheets-style-popover");
  assert.ok(html.includes('id="sheets-opt-study-opacity"'), "Phải có thanh trượt chỉnh độ mờ dòng học");
  assert.ok(html.includes('id="sheets-opt-input-opacity"'), "Phải có thanh trượt chỉnh độ mờ riêng cột gõ (Cột C)");
  assert.ok(html.includes('id="sheets-opt-input-blur"'), "Phải có thanh trượt chỉnh độ nhòe riêng cột gõ");
  assert.ok(html.includes('id="sheets-opt-input-color"'), "Phải có bộ chọn màu chữ riêng cột gõ");
  assert.ok(html.includes('id="sheets-opt-mask-answered-c"'), "Phải có công tắc đổi ô cột C đã gõ thành số liệu ERP");
  assert.ok(html.includes('id="sheets-opt-mask-typing"'), "Phải có công tắc che chữ đang gõ kiểu dấu chấm");
  assert.ok(html.includes('id="sheets-opt-interleave-fake"'), "Phải có tùy chọn xen kẽ dữ liệu giả ngẫu nhiên");
  assert.ok(html.includes('id="sheets-opt-hide-upcoming"'), "Phải có tùy chọn ngụy trang câu chưa tới");
  assert.ok(html.includes('id="sheets-opt-mask-labels"'), "Phải có tùy chọn ẩn từ khóa nhạy cảm");
  assert.ok(html.includes('id="sheets-opt-hide-audio-prompt"'), "Phải có tùy chọn ẩn chữ ở câu Nghe khi dùng tai nghe");

  assert.ok(css.includes("body.sheets-stealth-active"), "CSS phải có trạng thái body.sheets-stealth-active");
  assert.ok(css.includes(".sheets-stealth-shell"), "CSS phải định nghĩa .sheets-stealth-shell");
  assert.ok(css.includes(".gs-style-popover"), "CSS phải định nghĩa .gs-style-popover");
  assert.ok(css.includes(".gs-dark-grid"), "CSS phải hỗ trợ chế độ nền tối dịu .gs-dark-grid");
  assert.ok(css.includes(".gs-muted-badges"), "CSS phải hỗ trợ hạ màu nhãn .gs-muted-badges");
  assert.ok(css.includes(".gs-col-input-cell"), "CSS phải định nghĩa kiểu riêng cho cột gõ .gs-col-input-cell");
  assert.ok(css.includes(".gs-mask-typing"), "CSS phải hỗ trợ che ký tự đang gõ .gs-mask-typing");

  assert.ok(ui.includes("SheetsStealthController"), "ui.js phải import và khởi tạo SheetsStealthController");
  assert.ok(ui.includes("quiz-setup-sheets-stealth"), "ui.js phải đọc và lưu tùy chọn quiz-setup-sheets-stealth");
  assert.ok(ui.includes("if (sheetsStealth?.isActive()) return;"), "ui.js phải chặn âm thanh và phím nóng arena khi đang ở chế độ Google Sheets");
});

test("SheetsStealthController: đổi & khôi phục title/favicon, bật Boss Key bằng Esc x2 và hoàn thành phiên kiểm tra", () => {
  const doc = createMockDocument();
  let completedReport = null;

  const questions = [
    {
      vocab: { id: "v1", japanese: "おきます", romaji: "okimasu", meaning: "Dậy", projectName: "Bài 4" },
      mode: "meaning_to_romaji",
      answerState: "unanswered",
      userAnswers: [],
      timeSpent: 0,
      practiceRepeatActive: false
    }
  ];
  const mockSession = {
    questions,
    currentIndex: 0,
    completed: false,
    getCurrentQuestion() {
      return this.questions[this.currentIndex] || null;
    },
    submitAnswer(val) {
      const q = this.getCurrentQuestion();
      q.userAnswers.push(val);
      if (val === "okimasu") {
        q.answerState = "correct";
        q.timeSpent = 1.4;
        return { status: "correct", isCorrect: true, correctAnswer: "okimasu" };
      }
      return { status: "retry_allowed", hint: "o******" };
    },
    canPracticeRepeatCurrentQuestion: () => false,
    nextQuestion() {
      if (this.currentIndex < this.questions.length - 1) {
        this.currentIndex += 1;
        return true;
      }
      return false;
    },
    complete() {
      this.completed = true;
      return { totalQuestions: 1, correctCount: 1, correctRetryCount: 0, wrongCount: 0, accuracy: 100, averageTime: 1.4 };
    }
  };

  const controller = new SheetsStealthController({
    document: doc,
    onCompleteSession: report => { completedReport = report; }
  });

  controller.activate(mockSession);
  assert.equal(controller.isActive(), true);
  assert.equal(doc.title, SHEETS_STEALTH_TITLE, "Tiêu đề tab phải đổi sang Google Trang tính");
  assert.equal(doc.iconLink.getAttribute("href"), SHEETS_FAVICON_DATA_URI, "Favicon phải đổi sang icon xanh Google Sheets");
  assert.equal(doc.body.classList.contains("sheets-stealth-active"), true);
  assert.equal(doc.byId.get("sheets-stealth-shell").hidden, false);

  // Double-Esc kích hoạt Boss Key
  doc.dispatch("keydown", { key: "Escape" });
  doc.dispatch("keydown", { key: "Escape" });
  assert.equal(controller.isBossMode(), true, "Nhấn Esc 2 lần phải bật Boss Mode");
  assert.equal(doc.byId.get("sheets-formula-display").textContent, "=SUM(C2:C11)");
  assert.ok(BOSS_REPORT_ROWS.length >= 10);

  // Nhấn Esc 2 lần nữa quay lại ôn tập
  doc.dispatch("keydown", { key: "Escape" });
  doc.dispatch("keydown", { key: "Escape" });
  assert.equal(controller.isBossMode(), false);
  assert.notEqual(
    doc.byId.get("sheets-formula-display").textContent,
    "=SUM(C2:C11)",
    "Quay lại từ Boss Mode phải khôi phục thanh fx của phiên ôn, không giữ =SUM(C2:C11)"
  );

  // Gõ sai lần 1 -> hiện gợi ý trong thanh fx
  const input = doc.byId.get("sheets-active-cell-input");
  input.value = "wrong";
  controller.submitActiveCell();
  assert.ok(doc.byId.get("sheets-formula-display").textContent.includes("Gợi ý: o******"));

  // Gõ đúng -> hoàn tất phiên ngay trong giao diện Sheets mà không tự thoát
  input.value = "okimasu";
  controller.submitActiveCell();
  assert.equal(completedReport?.accuracy, 100);
  assert.equal(controller.isActive(), true, "Hoàn thành bài vẫn giữ trong giao diện Google Sheets để không lộ màn hình");
  assert.equal(doc.byId.get("sheets-tb-report-btn").style.display, "inline-flex");

  // Thoát chế độ -> khôi phục nguyên trạng tiêu đề và favicon
  controller.deactivate();
  assert.equal(controller.isActive(), false);
  assert.equal(doc.title, "MIW Nihongo - Sổ Tay Luyện Tập Tiếng Nhật");
  assert.equal(doc.iconLink.getAttribute("href"), "/favicon.ico");
  assert.equal(doc.body.classList.contains("sheets-stealth-active"), false);
  assert.equal(doc.byId.get("sheets-stealth-shell").hidden, true);
});

test("Nút + Fake data sinh nhiều dòng dữ liệu giả đa dạng cho cả bảng ôn tập và Boss Mode", () => {
  const generated = generateFakeBusinessRows(60);
  assert.equal(generated.length, 60);
  assert.equal(new Set(generated.map(r => r.a)).size, 60, "Mỗi dòng dữ liệu giả phải có mã mục duy nhất");

  const doc = createMockDocument();
  const mockSession = {
    questions: [
      {
        vocab: { id: "v1", japanese: "おきます", romaji: "okimasu", meaning: "Dậy", projectName: "Bài 4" },
        mode: "meaning_to_japanese",
        answerState: "unanswered",
        userAnswers: [],
        timeSpent: 0,
        practiceRepeatActive: false
      }
    ],
    currentIndex: 0,
    completed: false,
    getCurrentQuestion() { return this.questions[0]; }
  };

  const controller = new SheetsStealthController({ document: doc, randomSeed: 42 });
  controller.activate(mockSession);

  const fakeBtn = doc.byId.get("sheets-tb-fake-data-btn");
  const initialFillerCount = doc.byId.get("sheets-tbody").children.filter(tr => tr.className === "gs-fake-filler-row").length;
  assert.ok(initialFillerCount >= 5, "Mặc định xen kẽ phải tự sinh sẵn các dòng ERP giả xung quanh câu hỏi");

  fakeBtn.dispatch("click");
  assert.equal(controller.getExtraFakeRowCount(), FAKE_DATA_STEP);
  assert.equal(fakeBtn.textContent, `+ Dòng (${FAKE_DATA_STEP})`);
  const fillerCount1 = doc.byId.get("sheets-tbody").children.filter(tr => tr.className === "gs-fake-filler-row").length;
  assert.equal(fillerCount1, initialFillerCount + FAKE_DATA_STEP, "Bấm + Dòng phải cộng thêm đúng 25 dòng dữ liệu giả");

  fakeBtn.dispatch("click");
  assert.equal(controller.getExtraFakeRowCount(), FAKE_DATA_STEP * 2);
  assert.equal(fakeBtn.textContent, `+ Dòng (${FAKE_DATA_STEP * 2})`);

  // Chuyển sang Boss Mode -> số dòng báo cáo KPI tăng tương ứng và công thức SUM tự cập nhật
  controller.setBossMode(true);
  const expectedBossCount = BOSS_REPORT_ROWS.length + FAKE_DATA_STEP * 2;
  assert.equal(doc.byId.get("sheets-formula-display").textContent, `=SUM(C2:C${expectedBossCount + 1})`);
  assert.ok(doc.byId.get("sheets-bottom-summary").textContent.includes(`Đếm: ${expectedBossCount}`));

  // Shift+Click đặt lại về 0
  fakeBtn.dispatch("click", { shiftKey: true });
  assert.equal(controller.getExtraFakeRowCount(), 0);
  assert.equal(fakeBtn.textContent, "+ Dòng");

  controller.deactivate();
});

test("Tùy chỉnh màu sắc, độ mờ, blur, cỡ chữ và chống lộ hoạt động đồng bộ và an toàn", () => {
  assert.equal(isDarkHexColor("#1e1f22"), true);
  assert.equal(isDarkHexColor("#ffffff"), false);
  assert.equal(disguiseProjectTag("Từ vựng bài 4", 0), "KH-04");
  assert.equal(normalizeStealthStyle({ studyOpacity: 2, studyBlur: 9, gridBgColor: "invalid" }).studyOpacity, 10);
  assert.equal(normalizeStealthStyle({ studyBlur: 9 }).studyBlur, 4);
  assert.equal(normalizeStealthStyle({ gridBgColor: "invalid" }).gridBgColor, DEFAULT_STEALTH_STYLE.gridBgColor);

  const doc = createMockDocument();
  const mockSession = {
    questions: [
      {
        vocab: { id: "v1", japanese: "としょかん", romaji: "toshokan", meaning: "Thư viện", projectName: "Từ vựng bài 4" },
        mode: "meaning_to_japanese",
        answerState: "unanswered",
        userAnswers: [],
        timeSpent: 0,
        practiceRepeatActive: false
      }
    ],
    currentIndex: 0,
    completed: false,
    getCurrentQuestion() { return this.questions[0]; }
  };

  const controller = new SheetsStealthController({ document: doc, randomSeed: 77 });
  controller.activate(mockSession);

  // Mở popover qua nút Định dạng / Màu & Mờ
  doc.byId.get("sheets-tb-style-btn").dispatch("click");
  assert.equal(doc.byId.get("sheets-style-popover").hidden, false);

  // Áp dụng preset Siêu kín -> giảm opacity, bật blur, ẩn nhãn lộ, xen kẽ dòng giả và tự thêm dòng fake nền
  controller.applyStealthPreset("ultra");
  const shell = doc.byId.get("sheets-stealth-shell");
  assert.equal(shell.style.getPropertyValue("--gs-study-opacity"), "0.32");
  assert.equal(shell.style.getPropertyValue("--gs-table-opacity"), "0.85");
  assert.equal(shell.style.getPropertyValue("--gs-study-blur"), "0.5px");
  assert.equal(shell.classList.contains("gs-dim-inactive"), true);
  assert.equal(shell.classList.contains("gs-muted-badges"), true);
  assert.equal(controller.getExtraFakeRowCount(), FAKE_DATA_STEP, "Preset kín tự bổ sung dòng giả nếu đang ở 0");

  // Kiểm tra ẩn từ khóa nhạy cảm (JP, Từ vựng, Fake data) và dòng đầu là ERP giả
  const tbodyRows = doc.byId.get("sheets-tbody").children;
  assert.equal(tbodyRows[1].className, "gs-fake-filler-row", "Dòng đầu ngay dưới tiêu đề phải là dữ liệu ERP giả");
  const activeCoord = doc.byId.get("sheets-name-box-cell").textContent;
  assert.ok(parseInt(activeCoord.slice(1), 10) >= 4, "Dòng đang nhập phải nằm xen kẽ sau ít nhất 2 dòng ERP giả");

  const fullTableHtml = tbodyRows.map(tr => tr.innerHTML).join("\n");
  assert.equal(fullTableHtml.includes("Giá trị nhập (JP)"), false, "Không được lộ nhãn (JP) khi bật ẩn chữ lộ");
  assert.equal(fullTableHtml.includes("Từ vựng bài 4"), false, "Không được lộ tên 'Từ vựng bài 4' khi bật ẩn chữ lộ");
  assert.equal(fullTableHtml.includes("TASK-01"), false, "Không được lộ mã TASK-01 khi xen kẽ ngụy trang");
  assert.equal(doc.byId.get("sheets-tb-fake-data-btn").textContent, `+ Dòng (${FAKE_DATA_STEP})`);
  assert.equal(doc.byId.get("sheets-tb-style-btn").textContent, "Định dạng ▾");

  // Áp dụng preset Tối dịu -> bật .gs-dark-grid
  controller.applyStealthPreset("dark");
  assert.equal(shell.classList.contains("gs-dark-grid"), true);
  assert.equal(shell.style.getPropertyValue("--gs-grid-bg"), STEALTH_STYLE_PRESETS.dark.gridBgColor);

  // Chỉnh trực tiếp thanh trượt độ mờ dòng học và màu chữ
  const opSlider = doc.byId.get("sheets-opt-study-opacity");
  opSlider.value = "25";
  opSlider.dispatch("input", { target: opSlider });
  assert.equal(shell.style.getPropertyValue("--gs-study-opacity"), "0.25");
  assert.equal(doc.byId.get("sheets-val-study-opacity").textContent, "25%");

  const colorInput = doc.byId.get("sheets-opt-text-color");
  colorInput.value = "#bdc1c6";
  colorInput.dispatch("input", { target: colorInput });
  assert.equal(shell.style.getPropertyValue("--gs-study-text-color"), "#bdc1c6");

  // Nhấn Esc đóng popover mà không làm treo
  doc.dispatch("keydown", { key: "Escape" });
  assert.equal(doc.byId.get("sheets-style-popover").hidden, true);

  // Đặt lại mặc định
  controller.applyStealthPreset("default");
  assert.equal(shell.classList.contains("gs-dark-grid"), false);
  assert.equal(shell.style.getPropertyValue("--gs-study-opacity"), "1.00");

  controller.deactivate();
});

test("Xen kẽ ngẫu nhiên data fake không để 2 câu hỏi dính liền nhau, ẩn câu chưa tới và nhấn Tab nhảy tới ngay vị trí tiếp theo", () => {
  // 1. Kiểm tra thuật toán xen kẽ trên 32 câu hỏi (như ảnh thực tế)
  const plan32 = buildInterleavedRowPlan(32, 25, { interleave: true, seed: 2026 });
  const qSlots = plan32.filter(s => s.type === "question");
  const fakeSlots = plan32.filter(s => s.type === "fake");
  assert.equal(qSlots.length, 32);
  assert.ok(fakeSlots.length >= 60, "Phải có đủ dòng ERP giả xen giữa và bao quanh 32 câu");
  assert.ok(qSlots[0].sheetRowNum >= 4, "Câu đầu tiên không được dính ở dòng 2");
  for (let i = 1; i < qSlots.length; i++) {
    assert.ok(
      qSlots[i].sheetRowNum - qSlots[i - 1].sheetRowNum >= 2,
      `Câu ${i} và ${i + 1} không được nằm kề nhau (${qSlots[i - 1].sheetRowNum} vs ${qSlots[i].sheetRowNum})`
    );
  }
  const codeNumbers = plan32.map(s => parseInt(s.rowCode.split("-")[1], 10));
  for (let i = 1; i < codeNumbers.length; i++) {
    assert.equal(codeNumbers[i], codeNumbers[i - 1] + 1, "Mã dòng PRJ/FIN/OPS phải đánh số tăng liên tục không đứt đoạn");
  }

  // 2. Kiểm tra trên SheetsStealthController: ngụy trang mặc định + Tab / Shift+Tab / Click / F4 + hoàn thành vòng tròn
  const doc = createMockDocument();
  const spoken = [];
  let completedReport = null;
  const questions = [
    {
      vocab: { id: "v1", japanese: "としょかん", romaji: "toshokan", meaning: "Thư viện", projectName: "Từ vựng bài 4" },
      mode: "meaning_to_romaji",
      answerState: "unanswered",
      userAnswers: [],
      timeSpent: 0,
      practiceRepeatActive: false
    },
    {
      vocab: { id: "v2", japanese: "エレベーター", romaji: "erebe-ta-", meaning: "Thang máy", projectName: "Từ vựng bài 3" },
      mode: "audio_to_meaning",
      answerState: "unanswered",
      userAnswers: [],
      timeSpent: 0,
      practiceRepeatActive: false
    },
    {
      vocab: { id: "v3", japanese: "コーヒー", romaji: "ko-hi-", meaning: "Cafe", projectName: "Từ vựng bài 2" },
      mode: "meaning_to_romaji",
      answerState: "unanswered",
      userAnswers: [],
      timeSpent: 0,
      practiceRepeatActive: false
    }
  ];

  const mockSession = {
    questions,
    currentIndex: 0,
    completed: false,
    getCurrentQuestion() { return this.questions[this.currentIndex] || null; },
    jumpToQuestion(idx) {
      this.currentIndex = idx;
      return true;
    },
    nextQuestion() {
      if (this.currentIndex < this.questions.length - 1) {
        this.currentIndex += 1;
        return true;
      }
      return false;
    },
    submitAnswer(val) {
      const q = this.getCurrentQuestion();
      q.userAnswers.push(val);
      q.answerState = "correct";
      q.timeSpent = 1.5;
      return { status: "correct", isCorrect: true, correctAnswer: val };
    },
    canPracticeRepeatCurrentQuestion: () => false,
    complete() {
      this.completed = true;
      return { totalQuestions: 3, correctCount: 3, correctRetryCount: 0, wrongCount: 0, accuracy: 100, averageTime: 1.5 };
    }
  };

  const controller = new SheetsStealthController({
    document: doc,
    randomSeed: 999,
    speakJapanese: text => spoken.push(text),
    onCompleteSession: r => { completedReport = r; }
  });
  controller.activate(mockSession);

  // Ngay khi mở mặc định: 2 câu chưa tới (Q1, Q2) phải được ngụy trang thành dòng ERP (.gs-study-disguised)
  const initialRows = doc.byId.get("sheets-tbody").children;
  const disguisedInit = initialRows.filter(tr => tr.className === "gs-study-disguised");
  assert.equal(disguisedInit.length, 2, "2 câu hỏi chưa làm phải được ngụy trang thành dòng ERP");
  const initialHtml = initialRows.map(tr => tr.innerHTML).join("\n");
  assert.equal(initialHtml.includes("Từ vựng bài"), false, "Mặc định không được lộ chữ 'Từ vựng bài'");
  assert.equal(initialHtml.includes("[AUDIO"), false, "Mặc định không được lộ nhãn [AUDIO");
  assert.equal(initialHtml.includes("Chờ nhập"), false, "Mặc định không được lộ nhãn 'Chờ nhập'");
  const rowNumQ0 = doc.byId.get("sheets-name-box-cell").textContent;

  // Ấn Tab khi ô trống -> nhảy ngay tới câu tiếp theo (Q1) ở vị trí xen kẽ khác
  const input = doc.byId.get("sheets-active-cell-input");
  input.value = "";
  input.dispatch("keydown", { key: "Tab" });
  assert.equal(mockSession.currentIndex, 1, "Nhấn Tab trên ô trống phải nhảy ngay sang câu chưa làm kế tiếp");
  const rowNumQ1 = doc.byId.get("sheets-name-box-cell").textContent;
  assert.notEqual(rowNumQ1, rowNumQ0, "Tọa độ ô đang chọn phải đổi sang dòng xen kẽ của câu 2");

  // Ấn F4 phát âm câu hiện tại (thay cho Tab)
  input.dispatch("keydown", { key: "F4" });
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0], "エレベーター");

  // Ấn Shift+Tab -> lùi ngay lại câu trước (Q0)
  input.dispatch("keydown", { key: "Tab", shiftKey: true });
  assert.equal(mockSession.currentIndex, 0, "Nhấn Shift+Tab phải lùi về câu chưa làm trước đó");

  // Click thẳng vào dòng câu 3 đang ngụy trang -> nhảy thẳng tới câu 3 (Q2)
  const disguisedQ2 = doc.byId.get("sheets-tbody").children.find(tr => tr.getAttribute("data-sheets-jump-idx") === "2");
  assert.ok(disguisedQ2, "Phải tìm thấy dòng ngụy trang của câu 3");
  disguisedQ2.dispatch("click");
  assert.equal(mockSession.currentIndex, 2, "Click vào dòng câu chưa tới phải nhảy thẳng tới câu đó");

  // Nhập đáp án câu 3 và bấm Tab -> nộp bài và tự vòng lại câu chưa làm đầu tiên (Q0)
  input.value = "ko-hi-";
  input.dispatch("keydown", { key: "Tab" });
  assert.equal(questions[2].answerState, "correct");
  assert.equal(mockSession.currentIndex, 0, "Trả lời xong câu cuối phải tự vòng về câu Q0 đã bỏ qua");

  // Trả lời nốt Q0 và Q1 -> hoàn tất phiên học
  input.value = "toshokan";
  input.dispatch("keydown", { key: "Enter" });
  assert.equal(mockSession.currentIndex, 1);
  input.value = "Thang máy";
  input.dispatch("keydown", { key: "Enter" });
  assert.equal(completedReport?.accuracy, 100);
  assert.equal(mockSession.completed, true);

  controller.deactivate();
});

test("Điều khiển riêng cột gõ (Cột C): chỉnh màu, độ mờ, blur, che dấu chấm, chặn lộ fx và ẩn chữ Nhật sau khi gõ", () => {
  const doc = createMockDocument();
  const questions = [
    {
      vocab: { id: "v1", japanese: "としょかん", romaji: "toshokan", meaning: "Thư viện", projectName: "Từ vựng bài 4" },
      mode: "meaning_to_japanese",
      answerState: "unanswered",
      userAnswers: [],
      timeSpent: 0,
      practiceRepeatActive: false
    },
    {
      vocab: { id: "v2", japanese: "いま", romaji: "ima", meaning: "Bây giờ", projectName: "Từ vựng bài 4" },
      mode: "meaning_to_japanese",
      answerState: "unanswered",
      userAnswers: [],
      timeSpent: 0,
      practiceRepeatActive: false
    }
  ];
  const mockSession = {
    questions,
    currentIndex: 0,
    completed: false,
    getCurrentQuestion() { return this.questions[this.currentIndex] || null; },
    nextQuestion() {
      if (this.currentIndex < this.questions.length - 1) {
        this.currentIndex += 1;
        return true;
      }
      return false;
    },
    submitAnswer(val) {
      const q = this.getCurrentQuestion();
      q.userAnswers.push(val);
      q.answerState = "correct";
      q.timeSpent = 1.2;
      return { status: "correct", isCorrect: true, correctAnswer: q.vocab.japanese };
    },
    canPracticeRepeatCurrentQuestion: () => false,
    complete() {
      this.completed = true;
      return { totalQuestions: 2, correctCount: 2, correctRetryCount: 0, wrongCount: 0, accuracy: 100, averageTime: 1.2 };
    }
  };

  const controller = new SheetsStealthController({ document: doc, randomSeed: 321 });
  controller.activate(mockSession);

  const shell = doc.byId.get("sheets-stealth-shell");
  const inputOp = doc.byId.get("sheets-opt-input-opacity");
  const inputBlur = doc.byId.get("sheets-opt-input-blur");
  const inputSize = doc.byId.get("sheets-opt-input-size");
  const inputColor = doc.byId.get("sheets-opt-input-color");
  const inputBg = doc.byId.get("sheets-opt-input-bg");
  const maskTyping = doc.byId.get("sheets-opt-mask-typing");
  const maskAnswered = doc.byId.get("sheets-opt-mask-answered-c");

  // Chỉnh riêng cột C: mờ 20%, nhòe 2px, cỡ chữ 9.5px, màu xám siêu nhạt, nền xám kín
  inputOp.value = "20";
  inputOp.dispatch("input", { target: inputOp });
  inputBlur.value = "2";
  inputBlur.dispatch("input", { target: inputBlur });
  inputSize.value = "9.5";
  inputSize.dispatch("input", { target: inputSize });
  inputColor.value = "#dadde2";
  inputColor.dispatch("input", { target: inputColor });
  inputBg.value = "#eceff3";
  inputBg.dispatch("input", { target: inputBg });

  assert.equal(shell.style.getPropertyValue("--gs-input-opacity"), "0.20");
  assert.equal(shell.style.getPropertyValue("--gs-input-blur"), "2px");
  assert.equal(shell.style.getPropertyValue("--gs-input-font-size"), "9.5px");
  assert.equal(shell.style.getPropertyValue("--gs-input-text-color"), "#dadde2");
  assert.equal(shell.style.getPropertyValue("--gs-input-bg"), "#eceff3");
  // Toàn bảng vẫn giữ độ mờ 100% độc lập với cột C
  assert.equal(shell.style.getPropertyValue("--gs-table-opacity"), "1.00");

  // Khi cột C đang làm mờ/nhòe, gõ chữ Nhật KHÔNG được phát trực tiếp lên thanh fx
  const activeInput = doc.byId.get("sheets-active-cell-input");
  const fxBeforeTyping = doc.byId.get("sheets-formula-display").textContent;
  activeInput.value = "としょかん";
  activeInput.dispatch("input", { target: activeInput });
  assert.equal(
    doc.byId.get("sheets-formula-display").textContent,
    fxBeforeTyping,
    "Khi cột gõ đang làm mờ/nhòe không được echo chữ Nhật trực tiếp lên thanh fx"
  );

  // Bật che dấu chấm ••••
  maskTyping.checked = true;
  maskTyping.dispatch("change", { target: maskTyping });
  assert.equal(shell.classList.contains("gs-mask-typing"), true);

  // Nộp đáp án câu 1 -> mặc định maskAnsweredColC = true nên chữ 'としょかん' không nằm lộ ở cột C mà biến thành số liệu ERP
  activeInput.dispatch("keydown", { key: "Enter" });
  const answeredRowHtml = doc.byId.get("sheets-tbody").children
    .filter(tr => tr.className === "gs-study-row gs-study-inactive")
    .map(tr => tr.innerHTML)
    .join("\n");
  assert.equal(answeredRowHtml.includes('class="gs-col-input-val"'), false, "Khi bật đổi số ERP không hiển thị chữ Nhật trực tiếp ở ô cột C");
  assert.ok(answeredRowHtml.includes("Đã nhập: としょかん"), "Vẫn giữ đáp án đã gõ trong tooltip khi rê chuột");

  // Tắt maskAnsweredColC -> hiện chữ Nhật đã gõ bên trong .gs-col-input-cell để áp màu/mờ/blur riêng của cột C
  maskAnswered.checked = false;
  maskAnswered.dispatch("change", { target: maskAnswered });
  const unmaskedRowHtml = doc.byId.get("sheets-tbody").children
    .filter(tr => tr.className === "gs-study-row gs-study-inactive")
    .map(tr => tr.innerHTML)
    .join("\n");
  assert.ok(unmaskedRowHtml.includes('class="gs-col-input-cell"'), "Ô cột C phải mang class .gs-col-input-cell");
  assert.ok(unmaskedRowHtml.includes('<span class="gs-col-input-val">としょかん</span>'), "Chữ Nhật đã gõ phải bọc trong .gs-col-input-val");

  controller.deactivate();
});

test("Bước gõ lại sau khi sai (practiceRepeat) không bị kẹt ô khi gõ nhầm, hỗ trợ meaning_near và nhấn Tab để bỏ qua", () => {
  const doc = createMockDocument();
  const questions = [
    {
      vocab: { id: "v4-18", japanese: "ごぜん", romaji: "gozen", meaning: "Sáng, trước 12 giờ trưa", projectName: "Từ vựng bài 4" },
      mode: "jp_to_meaning",
      answerState: "unanswered",
      userAnswers: [],
      timeSpent: 0,
      practiceRepeatUsed: false,
      practiceRepeatActive: false
    },
    {
      vocab: { id: "v4-19", japanese: "ごご", romaji: "gogo", meaning: "Chiều, sau 12 giờ trưa", projectName: "Từ vựng bài 4" },
      mode: "jp_to_meaning",
      answerState: "unanswered",
      userAnswers: [],
      timeSpent: 0,
      practiceRepeatUsed: false,
      practiceRepeatActive: false
    }
  ];

  const mockSession = {
    questions,
    currentIndex: 0,
    completed: false,
    getCurrentQuestion() { return this.questions[this.currentIndex] || null; },
    nextQuestion() {
      if (this.currentIndex < this.questions.length - 1) {
        this.currentIndex += 1;
        return true;
      }
      return false;
    },
    canPracticeRepeatCurrentQuestion() {
      const q = this.getCurrentQuestion();
      return Boolean(q && q.answerState === "wrong" && !q.practiceRepeatUsed);
    },
    startPracticeRepeat() {
      const q = this.getCurrentQuestion();
      q.practiceRepeatUsed = true;
      q.practiceRepeatActive = true;
      return true;
    },
    submitPracticeAnswer(val) {
      const q = this.getCurrentQuestion();
      const ok = val === "Sáng";
      // Giả lập đúng hành vi QuizSession.submitPracticeAnswer() đặt practiceRepeatActive = false
      q.practiceRepeatActive = false;
      return {
        status: ok ? "practice_correct" : "practice_wrong",
        isCorrect: ok,
        correctAnswer: q.vocab.meaning
      };
    },
    submitAnswer(val) {
      const q = this.getCurrentQuestion();
      if (q.answerState !== "unanswered") return { status: "error" };
      if (val === "Snag") return { status: "meaning_near", isCorrect: false };
      q.answerState = "wrong";
      q.userAnswers.push(val);
      return { status: "wrong", isCorrect: false, correctAnswer: q.vocab.meaning };
    },
    complete() {
      this.completed = true;
      return { totalQuestions: 2, correctCount: 0, correctRetryCount: 0, wrongCount: 2, accuracy: 0, averageTime: 1 };
    }
  };

  const controller = new SheetsStealthController({
    document: doc,
    randomSeed: 55,
    getCorrectAnswerForDisplay: q => q.vocab.meaning
  });
  controller.activate(mockSession);

  const input = doc.byId.get("sheets-active-cell-input");

  // 1. Gõ gần đúng từ nhiều nghĩa -> báo #TYPO chứ không đứng im
  input.value = "Snag";
  input.dispatch("keydown", { key: "Enter" });
  assert.ok(doc.byId.get("sheets-formula-display").textContent.includes("#TYPO"));
  assert.equal(questions[0].answerState, "unanswered");

  // 2. Gõ sai hẳn -> vào bước gõ lại practiceRepeatActive
  input.value = "chiều";
  input.dispatch("keydown", { key: "Enter" });
  assert.equal(questions[0].practiceRepeatActive, true);

  // 3. Gõ nhầm ở bước gõ lại -> KHÔNG bị kẹt ô (practiceRepeatActive được bật lại để gõ tiếp)
  input.value = "sai tiep";
  input.dispatch("keydown", { key: "Enter" });
  assert.equal(questions[0].practiceRepeatActive, true, "Sau practice_wrong phải giữ practiceRepeatActive = true để không kẹt ô");
  assert.ok(doc.byId.get("sheets-formula-display").textContent.includes("#RETRY"));

  // 4. Gõ lại đúng -> vượt qua và chuyển sang câu 2
  input.value = "Sáng";
  input.dispatch("keydown", { key: "Enter" });
  assert.equal(mockSession.currentIndex, 1, "Gõ lại đúng sau practice_wrong phải chuyển sang câu tiếp theo");

  // 5. Câu 2 sai -> vào practiceRepeatActive -> nhấn Tab trên ô trống để bỏ qua và kết thúc phiên gọn gàng
  input.value = "sai";
  input.dispatch("keydown", { key: "Enter" });
  assert.equal(questions[1].practiceRepeatActive, true);
  input.value = "";
  input.dispatch("keydown", { key: "Tab" });
  assert.equal(questions[1].practiceRepeatActive, false);
  assert.equal(mockSession.completed, true, "Nhấn Tab khi ô trống ở bước gõ lại phải bỏ qua sạch sẽ");

  controller.deactivate();
});

test("Câu dạng Nghe (audio_to_meaning) trong Google Sheets mặc định hiện thẳng chữ Nhật để không mù đề khi tắt loa, bật hideAudioPrompt mới ẩn", () => {
  const doc = createMockDocument();
  const mockSession = {
    questions: [
      {
        vocab: { id: "v3-2", japanese: "こちら", romaji: "kochira", meaning: "Phía này, đằng này, chỗ này, đây", projectName: "Từ vựng bài 3" },
        mode: "audio_to_meaning",
        answerState: "unanswered",
        promptRevealed: false,
        userAnswers: [],
        timeSpent: 0,
        practiceRepeatActive: false
      }
    ],
    currentIndex: 0,
    completed: false,
    getCurrentQuestion() { return this.questions[0]; }
  };

  const controller = new SheetsStealthController({ document: doc, randomSeed: 12 });
  controller.activate(mockSession);

  const activeHtmlDefault = doc.byId.get("sheets-tbody").children
    .find(tr => tr.id === "sheets-active-row")?.innerHTML || "";
  assert.ok(activeHtmlDefault.includes("こちら"), "Mặc định tắt loa công sở phải hiện thẳng chữ Nhật 'こちら' ở cột B");
  assert.equal(mockSession.questions[0].promptRevealed, false, "Hiện chữ mặc định không được trừ điểm promptRevealed");

  // Bật tùy chọn ẩn chữ câu Nghe (dùng khi đeo tai nghe) -> hiện nhãn F4 / Click hiện chữ
  const hideAudioOpt = doc.byId.get("sheets-opt-hide-audio-prompt");
  hideAudioOpt.checked = true;
  hideAudioOpt.dispatch("change", { target: hideAudioOpt });
  const activeHtmlHidden = doc.byId.get("sheets-tbody").children
    .find(tr => tr.id === "sheets-active-row")?.innerHTML || "";
  assert.equal(activeHtmlHidden.includes("こちら"), false, "Khi bật hideAudioPrompt phải ẩn chữ Nhật");
  assert.ok(activeHtmlHidden.includes("F4") && activeHtmlHidden.includes("Click hiện chữ"));

  controller.deactivate();
});
