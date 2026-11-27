import test from "node:test";
import assert from "node:assert/strict";
import {
  getProjects,
  initializeStorage,
  resolveCloudProjectVocabOrder,
  saveProjects
} from "../src/storage.js";
import { cleanJapaneseForSpeech, speakJapanese } from "../src/ui.js";

function setupMockLocalStorage(initial = {}) {
  const store = { ...initial };
  global.localStorage = {
    getItem: (key) => (Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null),
    setItem: (key, val) => { store[key] = String(val); },
    removeItem: (key) => { delete store[key]; },
    clear: () => { Object.keys(store).forEach(k => delete store[k]); }
  };
  return store;
}

test("Dự án Từ vựng bài 3: Chứa đầy đủ 44 từ vựng Minna no Nihongo Bài 3 theo yêu cầu", () => {
  setupMockLocalStorage();

  const projects = getProjects();
  const lesson3 = projects.find(p => p.id === "proj-lesson-3" || p.name === "Từ vựng bài 3");

  assert.ok(lesson3, "Phải có dự án Từ vựng bài 3");
  assert.equal(lesson3.name, "Từ vựng bài 3");
  assert.equal(lesson3.vocab.length, 44, "Phải có chính xác 44 từ vựng bài 3");

  const findVocab = (jp) => lesson3.vocab.find(v => v.japanese === jp);

  // 1. Bộ chỉ thị Ko-So-A-Do
  assert.ok(findVocab("ここ"), "Có từ ここ");
  assert.ok(findVocab("こちら"), "Có từ こちら");
  assert.ok(findVocab("そこ"), "Có từ そこ");
  assert.ok(findVocab("そちら"), "Có từ そちら");
  assert.ok(findVocab("あそこ"), "Có từ あそこ");
  assert.ok(findVocab("あちら"), "Có từ あちら");
  assert.ok(findVocab("どこ"), "Có từ どこ");
  assert.ok(findVocab("どちら"), "Có từ どちら");

  // 2. Phòng chức năng
  assert.ok(findVocab("きょうしつ"), "Có từ きょうしつ (Lớp học)");
  assert.ok(findVocab("かいぎしつ"), "Có từ かいぎしつ (Phòng họp)");
  assert.ok(findVocab("じむしょ"), "Có từ じむしょ (Văn phòng)");
  assert.ok(findVocab("しょくどう"), "Có từ しょくどう (Nhà ăn)");
  assert.ok(findVocab("へや"), "Có từ へや (Căn phòng)");
  assert.ok(findVocab("うけつけ"), "Có từ うけつけ (Tiếp tân)");
  assert.ok(findVocab("ロビー"), "Có từ ロビー (Sảnh chờ)");

  // 3. Vệ sinh
  assert.ok(findVocab("トイレ"), "Có từ トイレ (Toilet)");
  assert.ok(findVocab("おてあらい"), "Có từ おてあらい (Phòng vệ sinh)");

  // 4. Cầu thang & Thang máy
  assert.ok(findVocab("かいだん"), "Có từ かいだん (Cầu thang)");
  assert.ok(findVocab("エレベーター"), "Có từ エレベーター (Thang máy)");

  // 5. Tầng lầu & Bách hóa
  assert.ok(findVocab("うりば"), "Có từ うりば (Quầy bán)");
  assert.ok(findVocab("ちか"), "Có từ ちか (Tầng hầm)");
  assert.ok(findVocab("～かい（～がい）"), "Có từ ～かい（～がい） (Tầng thứ -)");
  assert.ok(findVocab("なんがい"), "Có từ なんがい (Tầng mấy)");

  // 6. Nơi chốn lớn & Nhà
  assert.ok(findVocab("[お]くに"), "Có từ [お]くに (Đất nước)");
  assert.ok(findVocab("かいしゃ"), "Có từ かいしゃ (Công ty)");
  assert.ok(findVocab("うち"), "Có từ うち (Nhà)");

  // 7. Đồ dùng & Hàng hóa
  assert.ok(findVocab("でんわ"), "Có từ でんわ (Điện thoại)");
  assert.ok(findVocab("くつ"), "Có từ くつ (Giày)");
  assert.ok(findVocab("ネクタイ"), "Có từ ネクタイ (Cà vạt)");
  assert.ok(findVocab("ワイン"), "Có từ ワイン (Rượu vang)");
  assert.ok(findVocab("たばこ"), "Có từ たばこ (Thuốc lá)");

  // 8. Tiền tệ & Số đếm lớn
  assert.ok(findVocab("いくら"), "Có từ いくら (Bao nhiêu tiền)");
  assert.ok(findVocab("～えん"), "Có từ ～えん (- yên)");
  assert.ok(findVocab("ひゃく"), "Có từ ひゃく (Trăm)");
  assert.ok(findVocab("せん"), "Có từ せん (Nghìn)");
  assert.ok(findVocab("まん"), "Có từ まん (Vạn)");

  // 9. Địa danh & Quốc gia
  assert.ok(findVocab("しんおおさか"), "Có từ しんおおさか (Shin-Osaka)");
  assert.ok(findVocab("イタリア"), "Có từ イタリア (Ý)");
  assert.ok(findVocab("スイス"), "Có từ スイス (Thụy Sĩ)");

  // 10. Giao tiếp mua sắm
  assert.ok(findVocab("すみません"), "Có từ すみません (Xin lỗi)");
  assert.ok(findVocab("～でございます"), "Có từ ～でございます");
  assert.ok(findVocab("[～を]みせてください"), "Có từ [～を]みせてください");
  assert.ok(findVocab("じゃ"), "Có từ じゃ (Thế thì, vậy thì)");
  assert.ok(findVocab("[～を]ください"), "Có từ [～を]ください");

  // Kiểm tra sắp xếp theo nhóm liên quan:
  // 1. 8 từ đầu tiên xếp theo cặp Ko-So-A-Do (vị trí + hướng lịch sự)
  assert.deepEqual(
    lesson3.vocab.slice(0, 8).map(v => v.japanese),
    ["ここ", "こちら", "そこ", "そちら", "あそこ", "あちら", "どこ", "どちら"],
    "8 từ đầu phải xếp theo cặp Ko-So-A-Do vị trí và hướng lịch sự"
  );

  // 2. Nhóm phòng chức năng trong trường/công ty
  const roomIdx = lesson3.vocab.findIndex(v => v.japanese === "きょうしつ");
  assert.deepEqual(
    lesson3.vocab.slice(roomIdx, roomIdx + 7).map(v => v.japanese),
    ["きょうしつ", "かいぎしつ", "じむしょ", "しょくどう", "へや", "うけつけ", "ロビー"],
    "Nhóm phòng ốc trường học/cơ quan phải đứng cạnh nhau"
  );

  // 3. Cặp WC
  const wcIdx = lesson3.vocab.findIndex(v => v.japanese === "トイレ");
  assert.deepEqual(
    lesson3.vocab.slice(wcIdx, wcIdx + 2).map(v => v.japanese),
    ["トイレ", "おてあらい"],
    "Cặp nhà vệ sinh thường và lịch sự phải đứng cạnh nhau"
  );

  // 4. Nhóm thang
  const stairIdx = lesson3.vocab.findIndex(v => v.japanese === "かいだん");
  assert.deepEqual(
    lesson3.vocab.slice(stairIdx, stairIdx + 2).map(v => v.japanese),
    ["かいだん", "エレベーター"],
    "Cầu thang và thang máy phải đứng cạnh nhau"
  );

  // 5. Tiền tệ & Số đếm lớn
  const moneyIdx = lesson3.vocab.findIndex(v => v.japanese === "いくら");
  assert.deepEqual(
    lesson3.vocab.slice(moneyIdx, moneyIdx + 5).map(v => v.japanese),
    ["いくら", "～えん", "ひゃく", "せん", "まん"],
    "Tiền tệ và số đếm trăm, nghìn, vạn phải đứng cạnh nhau"
  );
});

test("initializeStorage: Tự động seed dự án Từ vựng bài 3 vào kho localStorage đã tồn tại", () => {
  const store = setupMockLocalStorage({
    nihongo_flashcard_projects: JSON.stringify([
      { id: "proj-custom", name: "Dự án riêng của tôi", vocab: [] },
      { id: "proj-lesson-2", name: "Từ vựng bài 2", vocab: [] }
    ])
  });

  initializeStorage();

  const stored = JSON.parse(store.nihongo_flashcard_projects);
  const hasCustom = stored.some(p => p.name === "Dự án riêng của tôi");
  const hasLesson2 = stored.some(p => p.id === "proj-lesson-2" || p.name === "Từ vựng bài 2");
  const hasLesson3 = stored.some(p => p.id === "proj-lesson-3" || p.name === "Từ vựng bài 3");

  assert.ok(hasCustom, "Dữ liệu dự án cũ của người dùng phải được bảo toàn");
  assert.ok(hasLesson2, "Dự án Từ vựng bài 2 vẫn còn");
  assert.ok(hasLesson3, "Dự án Từ vựng bài 3 phải được tự động bổ sung vào danh sách");
});

test("resolveCloudProjectVocabOrder: Khôi phục chuẩn thứ tự Từ vựng bài 3 khi cloud bị xáo trộn", () => {
  setupMockLocalStorage();

  const rawCloudShuffled = [
    { id: "v3-8", japanese: "どちら", order_index: 0 },
    { id: "v3-1", japanese: "ここ", order_index: 1 },
    { id: "v3-2", japanese: "こちら", order_index: 2 },
    { id: "v3-3", japanese: "そこ", order_index: 3 }
  ];

  const { orderedVocab, needsOrderRepair } = resolveCloudProjectVocabOrder("proj-lesson-3", rawCloudShuffled);
  assert.equal(needsOrderRepair, true);
  assert.deepEqual(
    orderedVocab.map(v => v.id),
    ["v3-1", "v3-2", "v3-3", "v3-8"],
    "Phải khôi phục đúng thứ tự chuẩn theo nhóm của Từ vựng bài 3"
  );
});

test("Phát âm TTS tiếng Nhật cho Từ vựng bài 3", () => {
  assert.equal(cleanJapaneseForSpeech("[お]くに"), "お くに", "Bỏ ngoặc vuông nhưng giữ chữ お");
  assert.equal(cleanJapaneseForSpeech("～でございます"), "でございます", "Bỏ dấu tilde đầu câu");
  assert.equal(cleanJapaneseForSpeech("[～を]みせてください"), "を みせてください", "Bỏ ngoặc và tilde nhưng giữ を");
  assert.equal(cleanJapaneseForSpeech("[～を]ください"), "を ください");
  assert.equal(cleanJapaneseForSpeech("～かい（～がい）"), "かい", "Bỏ ngoặc chú thích Furigana/cách đọc phụ");
  assert.equal(cleanJapaneseForSpeech("～えん"), "えん");
  assert.equal(cleanJapaneseForSpeech("エレベーター"), "エレベーター");

  assert.doesNotThrow(() => {
    speakJapanese("ここ", true);
    speakJapanese("[お]くに", true);
    speakJapanese("～でございます", true);
  });
});
