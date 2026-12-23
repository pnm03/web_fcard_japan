import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  BOSS_REPORT_ROWS,
  DEFAULT_STEALTH_STYLE,
  FAKE_DATA_STEP,
  LEAD_FAKE_ROW_COUNT,
  SHEETS_FAVICON_DATA_URI,
  SHEETS_STEALTH_TITLE,
  STEALTH_STYLE_PRESETS,
  SheetsStealthController,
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
    "sheets-opt-mask-labels",
    "sheets-opt-lead-fake",
    "sheets-opt-dim-inactive",
    "sheets-opt-muted-badges",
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
  assert.ok(html.includes('id="sheets-opt-mask-labels"'), "Phải có tùy chọn ẩn từ khóa nhạy cảm");

  assert.ok(css.includes("body.sheets-stealth-active"), "CSS phải có trạng thái body.sheets-stealth-active");
  assert.ok(css.includes(".sheets-stealth-shell"), "CSS phải định nghĩa .sheets-stealth-shell");
  assert.ok(css.includes(".gs-style-popover"), "CSS phải định nghĩa .gs-style-popover");
  assert.ok(css.includes(".gs-dark-grid"), "CSS phải hỗ trợ chế độ nền tối dịu .gs-dark-grid");
  assert.ok(css.includes(".gs-muted-badges"), "CSS phải hỗ trợ hạ màu nhãn .gs-muted-badges");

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

  const controller = new SheetsStealthController({ document: doc });
  controller.activate(mockSession);

  const fakeBtn = doc.byId.get("sheets-tb-fake-data-btn");
  fakeBtn.dispatch("click");
  assert.equal(controller.getExtraFakeRowCount(), FAKE_DATA_STEP);
  assert.equal(fakeBtn.textContent, `+ Fake data (${FAKE_DATA_STEP})`);
  const fillerCount1 = doc.byId.get("sheets-tbody").children.filter(tr => tr.className === "gs-fake-filler-row").length;
  assert.equal(fillerCount1, FAKE_DATA_STEP, "Bảng ôn tập phải chèn đúng 25 dòng dữ liệu giả");

  fakeBtn.dispatch("click");
  assert.equal(controller.getExtraFakeRowCount(), FAKE_DATA_STEP * 2);
  assert.equal(fakeBtn.textContent, `+ Fake data (${FAKE_DATA_STEP * 2})`);

  // Chuyển sang Boss Mode -> số dòng báo cáo KPI tăng tương ứng và công thức SUM tự cập nhật
  controller.setBossMode(true);
  const expectedBossCount = BOSS_REPORT_ROWS.length + FAKE_DATA_STEP * 2;
  assert.equal(doc.byId.get("sheets-formula-display").textContent, `=SUM(C2:C${expectedBossCount + 1})`);
  assert.ok(doc.byId.get("sheets-bottom-summary").textContent.includes(`Đếm: ${expectedBossCount}`));

  // Shift+Click đặt lại về 0
  fakeBtn.dispatch("click", { shiftKey: true });
  assert.equal(controller.getExtraFakeRowCount(), 0);
  assert.equal(fakeBtn.textContent, "+ Fake data");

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

  const controller = new SheetsStealthController({ document: doc });
  controller.activate(mockSession);

  // Mở popover qua nút Màu & Mờ
  doc.byId.get("sheets-tb-style-btn").dispatch("click");
  assert.equal(doc.byId.get("sheets-style-popover").hidden, false);

  // Áp dụng preset Siêu kín -> giảm opacity, bật blur, ẩn nhãn lộ, chèn dòng giả lên đầu và tự thêm dòng fake nền
  controller.applyStealthPreset("ultra");
  const shell = doc.byId.get("sheets-stealth-shell");
  assert.equal(shell.style.getPropertyValue("--gs-study-opacity"), "0.32");
  assert.equal(shell.style.getPropertyValue("--gs-table-opacity"), "0.85");
  assert.equal(shell.style.getPropertyValue("--gs-study-blur"), "0.5px");
  assert.equal(shell.classList.contains("gs-dim-inactive"), true);
  assert.equal(shell.classList.contains("gs-muted-badges"), true);
  assert.equal(controller.getExtraFakeRowCount(), FAKE_DATA_STEP, "Preset kín tự bổ sung dòng giả nếu đang ở 0");

  // Kiểm tra dòng giả ở đầu bảng và ẩn từ khóa nhạy cảm (JP, Từ vựng, Fake data)
  const tbodyRows = doc.byId.get("sheets-tbody").children;
  const leadCount = tbodyRows.filter(tr => tr.className === "gs-fake-lead-row").length;
  assert.equal(leadCount, LEAD_FAKE_ROW_COUNT, "Phải chèn đúng 6 dòng ERP giả lên đầu bảng");
  assert.equal(doc.byId.get("sheets-name-box-cell").textContent, `C${LEAD_FAKE_ROW_COUNT + 2}`);

  const fullTableHtml = tbodyRows.map(tr => tr.innerHTML).join("\n");
  assert.equal(fullTableHtml.includes("Giá trị nhập (JP)"), false, "Không được lộ nhãn (JP) khi bật ẩn chữ lộ");
  assert.equal(fullTableHtml.includes("Từ vựng bài 4"), false, "Không được lộ tên 'Từ vựng bài 4' khi bật ẩn chữ lộ");
  assert.ok(fullTableHtml.includes("KH-04"), "Tên nhóm phải được ngụy trang thành mã KH-04");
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
