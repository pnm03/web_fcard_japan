import test from "node:test";
import assert from "node:assert/strict";
import {
  getProjects,
  initializeStorage,
  resolveCloudProjectVocabOrder
} from "../src/storage.js";
import { QuizSession, getRomajiAnswerMatch } from "../src/quiz.js";
import { cleanJapaneseForSpeech, cleanToKanaOnly, speakJapanese } from "../src/ui.js";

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

test("Dự án Từ vựng bài 4: Chứa đầy đủ 59 từ vựng Minna no Nihongo Bài 4 theo nhóm khoa học", () => {
  setupMockLocalStorage();

  const projects = getProjects();
  const lesson4 = projects.find(p => p.id === "proj-lesson-4" || p.name === "Từ vựng bài 4");

  assert.ok(lesson4, "Phải có dự án Từ vựng bài 4");
  assert.equal(lesson4.name, "Từ vựng bài 4");
  assert.equal(lesson4.vocab.length, 59, "Phải có chính xác 59 từ vựng bài 4");

  const expectedWords = [
    "おきます", "はたらきます", "べんきょうします", "やすみます", "おわります", "ねます",
    "デパート", "ぎんこう", "ゆうびんきょく", "としょかん", "びじゅつかん",
    "いま", "～じ", "なんじ", "～ふん（～ぷん）", "なんぷん", "はん", "ごぜん", "ごご",
    "あさ", "ひる", "ばん（よる）", "やすみ", "ひるやすみ",
    "おととい", "きのう", "きょう", "あした", "あさって", "けさ", "こんばん",
    "まいあさ", "まいばん", "まいにち",
    "げつようび", "かようび", "すいようび", "もくようび", "きんようび", "どようび", "にちようび", "なんようび",
    "～から", "～まで", "～と～", "ばんごう", "なんばん",
    "そちら", "たいへんですね", "えーと", "おねがいします", "かしこまりました", "おといあわせのばんごう", "[どうも] ありがとうございました",
    "ニューヨーク", "ペキン", "ロンドン", "バンコク", "ロサンゼルス"
  ];

  assert.deepEqual(
    lesson4.vocab.map(v => v.japanese),
    expectedWords,
    "Thứ tự 59 từ Bài 4 phải đúng chuẩn từng nhóm liên quan"
  );
});

test("initializeStorage: Tự động seed dự án Từ vựng bài 4 vào localStorage hiện có mà không mất dự án cũ", () => {
  const store = setupMockLocalStorage({
    nihongo_flashcard_projects: JSON.stringify([
      { id: "proj-custom", name: "Dự án riêng của tôi", vocab: [] },
      { id: "proj-lesson-2", name: "Từ vựng bài 2", vocab: [] },
      { id: "proj-lesson-3", name: "Từ vựng bài 3", vocab: [] }
    ])
  });

  initializeStorage();

  const stored = JSON.parse(store.nihongo_flashcard_projects);
  assert.ok(stored.some(p => p.name === "Dự án riêng của tôi"), "Giữ nguyên dự án cũ");
  assert.ok(stored.some(p => p.id === "proj-lesson-2"), "Giữ nguyên Bài 2");
  assert.ok(stored.some(p => p.id === "proj-lesson-3"), "Giữ nguyên Bài 3");

  const lesson4 = stored.find(p => p.id === "proj-lesson-4");
  assert.ok(lesson4, "Tự động thêm Từ vựng bài 4");
  assert.equal(lesson4.vocab.length, 59);
});

test("resolveCloudProjectVocabOrder: Khôi phục chuẩn thứ tự Từ vựng bài 4 khi dữ liệu cloud bị xáo trộn", () => {
  setupMockLocalStorage();

  const rawCloudShuffled = [
    { id: "v4-6", japanese: "ねます", order_index: 0 },
    { id: "v4-1", japanese: "おきます", order_index: 1 },
    { id: "v4-3", japanese: "べんきょうします", order_index: 2 },
    { id: "v4-2", japanese: "はたらきます", order_index: 3 }
  ];

  const { orderedVocab, needsOrderRepair } = resolveCloudProjectVocabOrder("proj-lesson-4", rawCloudShuffled);
  assert.equal(needsOrderRepair, true);
  assert.deepEqual(
    orderedVocab.map(v => v.id),
    ["v4-1", "v4-2", "v4-3", "v4-6"],
    "Phải khôi phục đúng thứ tự của Từ vựng bài 4"
  );
});

test("Quiz Matching & Hiển thị Kana/TTS cho các từ đặc biệt Bài 4", () => {
  setupMockLocalStorage();

  // 1. Giữ nguyên biến thể song song trong ngoặc tròn khi không có Kanji bên ngoài
  assert.equal(cleanToKanaOnly("～ふん（～ぷん）"), "～ふん（～ぷん）");
  assert.equal(cleanToKanaOnly("ばん（よる）"), "ばん（よる）");
  assert.equal(cleanToKanaOnly("いち (一)"), "いち");
  assert.equal(cleanToKanaOnly("私 (わたし)"), "わたし");

  // 2. TTS đọc sạch dấu nối, ngoặc và tilde
  assert.equal(cleanJapaneseForSpeech("～じ"), "じ");
  assert.equal(cleanJapaneseForSpeech("－じ"), "じ");
  assert.equal(cleanJapaneseForSpeech("～ふん（～ぷん）"), "ふん");
  assert.equal(cleanJapaneseForSpeech("ばん（よる）"), "ばん");
  assert.equal(cleanJapaneseForSpeech("～と～"), "と");
  assert.equal(cleanJapaneseForSpeech("[どうも] ありがとうございました"), "どうも ありがとうございました");

  assert.doesNotThrow(() => {
    speakJapanese("おきます", true);
    speakJapanese("えーと", true);
    speakJapanese("ニューヨーク", true);
  });

  // 3. Kiểm tra khớp Romaji với dấu nháy đơn n'y / nny và ngoặc ( )
  assert.notEqual(getRomajiAnswerMatch("kin'youbi", "kin'youbi"), "wrong");
  assert.notEqual(getRomajiAnswerMatch("kinyoubi", "kin'youbi"), "wrong");
  assert.notEqual(getRomajiAnswerMatch("kinnyoubi", "kin'youbi"), "wrong");
  assert.notEqual(getRomajiAnswerMatch("nan'youbi", "nan'youbi"), "wrong");
  assert.notEqual(getRomajiAnswerMatch("nanyoubi", "nan'youbi"), "wrong");
  assert.notEqual(getRomajiAnswerMatch("nannyoubi", "nan'youbi"), "wrong");

  assert.equal(getRomajiAnswerMatch("fun", "~fun (~pun)"), "correct");
  assert.equal(getRomajiAnswerMatch("pun", "~fun (~pun)"), "correct");
  assert.equal(getRomajiAnswerMatch("ban", "ban (yoru)"), "correct");
  assert.equal(getRomajiAnswerMatch("yoru", "ban (yoru)"), "correct");
  assert.equal(getRomajiAnswerMatch("doumo", "[doumo] arigatou gozaimashita"), "correct");
  assert.equal(getRomajiAnswerMatch("arigatou gozaimashita", "[doumo] arigatou gozaimashita"), "correct");

  // 4. Kiểm tra QuizSession thực tế trên Bài 4
  const checkJp = (vocabId, answer) => {
    const session = new QuizSession({ quizMode: "meaning_to_japanese", vocabIds: [vocabId], questionCount: 1 });
    return session.submitAnswer(answer).status;
  };
  const checkVi = (vocabId, answer) => {
    const session = new QuizSession({ quizMode: "jp_to_meaning", vocabIds: [vocabId], questionCount: 1 });
    return session.submitAnswer(answer).status;
  };

  assert.equal(checkJp("v4-13", "じ"), "correct");
  assert.equal(checkJp("v4-13", "-じ"), "correct");
  assert.equal(checkJp("v4-15", "ふん"), "correct");
  assert.equal(checkJp("v4-15", "ぷん"), "correct");
  assert.equal(checkJp("v4-22", "ばん"), "correct");
  assert.equal(checkJp("v4-22", "よる"), "correct");
  assert.equal(checkJp("v4-39", "きんようび"), "correct");
  assert.equal(checkJp("v4-39", "kinnyoubi"), "correct");
  assert.equal(checkJp("v4-42", "なんようび"), "correct");
  assert.equal(checkJp("v4-42", "nannyoubi"), "correct");
  assert.equal(checkJp("v4-55", "ニューヨーク"), "correct");
  assert.equal(checkJp("v4-55", "nyu-yo-ku"), "correct");
  assert.equal(checkJp("v4-54", "ありがとうございました"), "correct");
  assert.equal(checkJp("v4-54", "どうも"), "correct");

  assert.equal(checkVi("v4-13", "gio"), "correct");
  assert.equal(checkVi("v4-43", "tu"), "correct");
  assert.equal(checkVi("v4-45", "va"), "correct");
  assert.equal(checkVi("v4-54", "cảm ơn"), "correct");
  assert.equal(checkVi("v4-54", "xin cám ơn ông bà"), "correct");
  assert.equal(checkVi("v4-57", "london"), "correct");
  assert.equal(checkVi("v4-58", "bangkok"), "correct");
});
