import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isVocabLearned } from "../src/storage.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("Giao diện Vocab Picker modal bố trí 3 cột với bảng Thao tác bên cạnh", () => {
  const htmlPath = path.resolve(__dirname, "../index.html");
  const html = fs.readFileSync(htmlPath, "utf-8");

  // 1. Tiêu đề thu nhỏ
  assert.ok(
    html.includes('class="picker-modal-title">🔍 Chọn Từ Vựng Kiểm Tra</h2>'),
    "Phải có tiêu đề picker-modal-title"
  );

  // 2. Có 3 cột rõ ràng: Dự án - Danh sách từ - Thao tác
  assert.ok(html.includes('class="vocab-picker-left"'), "Phải có cột trái Dự án");
  assert.ok(html.includes('class="vocab-picker-right"'), "Phải có cột giữa danh sách từ");
  assert.ok(html.includes('id="picker-actions-panel"'), "Phải có bảng Thao tác ở cột bên cạnh");

  // 3. Trong #picker-actions-panel chứa đủ thao tác chọn đoạn, thư mục này, toàn bộ và lọc từ
  const panelMatch = html.match(/<aside class="vocab-picker-actions-panel" id="picker-actions-panel"[\s\S]*?<\/aside>/);
  assert.ok(panelMatch, "Phải tìm thấy aside#picker-actions-panel");
  const panelHtml = panelMatch[0];

  assert.ok(panelHtml.includes('id="picker-select-range-btn"'), "Bảng Thao tác phải có Chọn đoạn");
  assert.ok(panelHtml.includes('id="picker-select-all-btn"'), "Bảng Thao tác phải có Chọn hết thư mục này");
  assert.ok(panelHtml.includes('id="picker-select-learned-btn"'), "Bảng Thao tác phải có Chọn từ đã học thư mục này");
  assert.ok(panelHtml.includes('id="picker-select-none-btn"'), "Bảng Thao tác phải có Bỏ chọn thư mục này");
  assert.ok(panelHtml.includes('id="picker-clear-all-global-btn"'), "Bảng Thao tác phải có Bỏ chọn hết toàn bộ");
  assert.ok(panelHtml.includes('id="picker-toggle-filters-btn"'), "Bảng Thao tác phải có nút toggle bộ lọc thông minh");

  // 4. Cột giữa tập trung hiển thị từ vựng, không còn chứa thanh nút bấm chèn bên trên
  const centerWordsMatch = html.match(/<div class="vocab-picker-right">([\s\S]*?)<div id="picker-words-list"/);
  assert.ok(centerWordsMatch, "Phải tìm thấy header cột giữa trước picker-words-list");
  assert.ok(!centerWordsMatch[1].includes('id="picker-select-all-btn"'), "Nút thao tác phải được chuyển ra ngoài cột giữa sang bảng Thao tác");

  // 5. Nhóm nút lọc thông minh nằm trong container có thể ẩn/hiện
  const smartFiltersMatch = panelHtml.match(/<div id="picker-smart-filters-container" class="picker-smart-filters-container">([\s\S]*?)<\/div>\s*<\/section>/);
  assert.ok(smartFiltersMatch, "Phải có picker-smart-filters-container bên trong bảng Thao tác");
  const smartFiltersContent = smartFiltersMatch[1];
  assert.ok(smartFiltersContent.includes('id="picker-select-weak-btn"'), "Phải chứa Chọn từ yếu");
  assert.ok(smartFiltersContent.includes('id="picker-select-due-btn"'), "Phải chứa Đến hạn ôn");
  assert.ok(smartFiltersContent.includes('id="picker-select-overdue-btn"'), "Phải chứa Quá hạn");
  assert.ok(smartFiltersContent.includes('id="picker-select-stale-btn"'), "Phải chứa Lâu chưa học");
  assert.ok(smartFiltersContent.includes('id="picker-select-hard-correct-btn"'), "Phải chứa Khó vừa đúng");
});

test("CSS quy định bố cục 3 cột, font-size tiêu đề và ẩn bộ lọc khi có class is-collapsed", () => {
  const cssPath = path.resolve(__dirname, "../src/style.css");
  const css = fs.readFileSync(cssPath, "utf-8");

  assert.ok(css.includes(".picker-modal-title"), "CSS phải định nghĩa .picker-modal-title");
  assert.ok(css.includes("font-size: 13px !important"), "Font size tiêu đề phải là 13px");
  assert.ok(css.includes(".vocab-picker-actions-panel"), "CSS phải định nghĩa .vocab-picker-actions-panel");
  assert.ok(css.includes("grid-template-columns: 248px minmax(0, 1fr) 312px"), "CSS desktop phải chia layout 3 cột khoa học");
  assert.ok(css.includes("max-width: 1580px"), "CSS popup chọn từ vựng phải mở rộng chiều rộng đủ thoáng trên desktop");

  assert.ok(
    css.includes(".picker-smart-filters-container.is-collapsed"),
    "Phải có rule .picker-smart-filters-container.is-collapsed"
  );
  assert.ok(
    css.includes("display: none !important"),
    "Class is-collapsed phải ẩn display: none !important"
  );
});

test("UI script xử lý bộ lọc thông minh, chọn từ đã học và bỏ chọn thư mục / toàn bộ", () => {
  const uiPath = path.resolve(__dirname, "../src/ui.js");
  const ui = fs.readFileSync(uiPath, "utf-8");

  assert.ok(
    ui.includes('STORAGE_KEY_PICKER_FILTERS_COLLAPSED = "nihongo_picker_filters_collapsed"'),
    "Phải có storage key nihongo_picker_filters_collapsed"
  );
  assert.ok(ui.includes("applyPickerSmartFiltersState"), "Phải có hàm applyPickerSmartFiltersState");
  assert.ok(ui.includes("picker-toggle-filters-btn"), "Phải bắt sự kiện cho picker-toggle-filters-btn");
  assert.ok(ui.includes("picker-select-learned-btn"), "Phải bắt sự kiện cho picker-select-learned-btn");
  assert.ok(ui.includes("picker-clear-all-global-btn"), "Phải bắt sự kiện cho picker-clear-all-global-btn");
  assert.ok(ui.includes("deselectAllGloballyInPicker"), "Phải có hàm deselectAllGloballyInPicker");
  assert.ok(ui.includes("selectLearnedInCurrentPickerProject"), "Phải có hàm selectLearnedInCurrentPickerProject");
  assert.ok(ui.includes("updatePickerActionsState"), "Phải có hàm updatePickerActionsState");
});

test("isVocabLearned phân biệt chính xác từ đã học và từ mới chưa học", () => {
  assert.equal(isVocabLearned(null), false);

  assert.equal(
    isVocabLearned({
      id: "new-1",
      japanese: "さくら",
      correctCount: 0,
      wrongCount: 0,
      timesSeen: 0,
      lastTested: 0,
      nextReviewAt: 0
    }),
    false,
    "Từ mới tinh chưa luyện phải trả về false"
  );

  assert.equal(
    isVocabLearned({
      id: "studied-correct",
      japanese: "ほん",
      correctCount: 2,
      wrongCount: 0,
      lastTested: Date.now()
    }),
    true,
    "Từ đã trả lời đúng phải được tính là đã học"
  );

  assert.equal(
    isVocabLearned({
      id: "studied-wrong",
      japanese: "かぎ",
      correctCount: 0,
      wrongCount: 1,
      lastTested: Date.now()
    }),
    true,
    "Từ đã từng kiểm tra dù sai vẫn được tính là đã học/đã qua luyện tập"
  );

  assert.equal(
    isVocabLearned({
      id: "cloud-fsrs",
      japanese: "ノート",
      correct_count: 0,
      wrong_count: 0,
      fsrs_reps: 3,
      next_review_at: Date.now() + 3600000
    }),
    true,
    "Từ đồng bộ FSRS từ cloud phải nhận diện đúng là đã học"
  );
});
