import test from "node:test";
import assert from "node:assert/strict";
import { QuizSession } from "../src/quiz.js";
import { getProjectById, saveProjects, setCloudUser, updateVocabStats } from "../src/storage.js";
import { supabase } from "../src/supabase.js";

function setup(t, vocab = {}) {
  const data = new Map();
  globalThis.localStorage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key)
  };
  let now = Date.UTC(2026, 11, 4, 3);
  t.mock.method(Date, "now", () => now);
  const cloudCalls = t.mock.method(supabase, "from", () => ({ upsert: async () => ({ error: null }) }));
  setCloudUser(null);
  saveProjects([{ id: "p", name: "Test", vocab: [{ id: "v", japanese: "猫", romaji: "neko", meaning: "mèo", ...vocab }] }]);
  t.after(() => { setCloudUser(null); delete globalThis.localStorage; });
  return {
    cloudCalls,
    saved: () => getProjectById("p").vocab[0],
    session: config => new QuizSession({ vocabIds: ["v"], questionCount: 1, quizMode: "meaning_to_romaji", ...config }),
    answer(session, answer) { session.startQuestionTimer(); now += 2000; return session.submitAnswer(answer); }
  };
}

for (const [mode, answer] of [
  ["meaning_to_romaji", "neko"], ["jp_to_meaning", "mèo"], ["romaji_to_meaning", "meo"],
  ["meaning_to_japanese", "ねこ"], ["audio_to_meaning", "mèo"]
]) {
  test(`quiz ${mode} chấm đúng và lưu đúng dạng trí nhớ`, t => {
    const ctx = setup(t);
    const session = ctx.session({ quizMode: mode });
    assert.equal(ctx.answer(session, answer).status, "correct");
    assert.equal(ctx.saved().timesSeen, 1);
    assert.equal(ctx.saved().lastAnswerState, "correct");
    assert.equal(ctx.saved().modeMemoryStates[mode].reps, 1);
  });
}

test("đúng sau gợi ý chỉ ghi một lượt học và không tính điểm đúng ngay", t => {
  const ctx = setup(t);
  const session = ctx.session({ allowRetry: true });
  assert.equal(ctx.answer(session, "chigau").status, "retry_allowed");
  assert.equal(ctx.saved().timesSeen, 0);
  assert.equal(ctx.answer(session, "neko").status, "correct");
  assert.equal(ctx.saved().timesSeen, 1);
  assert.equal(ctx.saved().lastAnswerState, "correct_retry");
  assert.equal(session.getReport().correctRetryCount, 1);
  assert.equal(session.getReport().correctCount, 0);
});

test("lỗi gõ gần đúng không trừ lượt và không ghi nhầm thành sai", t => {
  const ctx = setup(t, { japanese: "学生", romaji: "gakusei", meaning: "học sinh" });
  const session = ctx.session();
  assert.equal(ctx.answer(session, "gakuse").status, "near_match");
  assert.equal(ctx.saved().timesSeen, 0);
  assert.equal(ctx.answer(session, "gakusei").status, "correct");
  assert.equal(session.getReport().correctCount, 1);
  assert.equal(ctx.saved().wrongCount, 0);
});

test("luyện lại câu sai không ghi thêm lượt học hay đổi điểm bài", t => {
  const ctx = setup(t);
  const session = ctx.session({ allowRetry: false, repeatWrongPractice: true });
  assert.equal(ctx.answer(session, "chigau").status, "wrong");
  const before = ctx.saved();
  assert.equal(session.startPracticeRepeat(), true);
  assert.equal(session.submitPracticeAnswer("neko").status, "practice_correct");
  assert.deepEqual(ctx.saved(), before);
  assert.equal(session.getReport().wrongCount, 1);
  assert.equal(session.startPracticeRepeat(), false);
});

test("xem chữ ở câu nghe nhiều nghĩa vẫn được ghi nhận là có trợ giúp", t => {
  const ctx = setup(t, { meaning: "mèo; thú cưng" });
  const session = ctx.session({ quizMode: "audio_to_meaning" });
  session.getCurrentQuestion().promptRevealed = true;
  assert.equal(ctx.answer(session, "mèo").status, "meaning_progress");
  assert.equal(ctx.answer(session, "thú cưng").status, "correct");
  assert.equal(session.getReport().details[0].answerSignal, "revealed");
  assert.equal(ctx.saved().lastAnswerState, "correct_retry");
  assert.equal(ctx.saved().modeMemoryStates.audio_to_meaning.lastAnswerSignal, "revealed");
});

test("hoàn tất bài chỉ phát sinh một báo cáo dù được gọi lặp", t => {
  const ctx = setup(t);
  const session = ctx.session();
  ctx.answer(session, "neko");
  const first = session.complete();
  assert.equal(first.correctCount, 1);
  assert.equal(session.complete(), null);
  assert.equal(session.completed, true);
});

test("chế độ Local lưu câu trả lời mà không gửi lên Supabase", t => {
  const ctx = setup(t);
  updateVocabStats("p", "v", true, 2);
  assert.equal(ctx.saved().timesSeen, 1);
  assert.equal(ctx.cloudCalls.mock.callCount(), 0);
});

test("N > M (ví dụ 3 từ x 6 câu) phân bổ cân bằng các vòng cho cả sequential và random", t => {
  setup(t);
  saveProjects([{
    id: "p3",
    name: "Three Words",
    vocab: [
      { id: "w1", japanese: "あさ", romaji: "asa", meaning: "sáng", wrongCount: 50, difficultyScore: 100, lastAnswerState: "wrong" },
      { id: "w2", japanese: "ひる", romaji: "hiru", meaning: "trưa", correctCount: 10, streakCorrect: 5, masteryScore: 95 },
      { id: "w3", japanese: "よる", romaji: "yoru", meaning: "tối", correctCount: 10, streakCorrect: 5, masteryScore: 95 }
    ]
  }]);

  // 1. Sequential 3 từ x 6 câu -> đúng 2 vòng lặp lần lượt [w1, w2, w3, w1, w2, w3]
  const seqSession = new QuizSession({
    vocabIds: ["w1", "w2", "w3"],
    questionCount: 6,
    quizMode: "meaning_to_japanese",
    order: "sequential"
  });
  assert.deepEqual(
    seqSession.questions.map(q => q.vocab.id),
    ["w1", "w2", "w3", "w1", "w2", "w3"],
    "Lần lượt 6 câu cho 3 từ phải đi đủ 2 vòng [w1, w2, w3, w1, w2, w3]"
  );

  // 2. Sequential với phần dư (3 từ, 5 câu) -> đủ 3 từ vòng 1 + 2 từ khác nhau theo thứ tự ở vòng 2
  const seqRemainderSession = new QuizSession({
    vocabIds: ["w1", "w2", "w3"],
    questionCount: 5,
    quizMode: "meaning_to_japanese",
    order: "sequential"
  });
  const seqRemIds = seqRemainderSession.questions.map(q => q.vocab.id);
  assert.deepEqual(seqRemIds.slice(0, 3), ["w1", "w2", "w3"]);
  assert.equal(new Set(seqRemIds.slice(3)).size, 2, "Phần dư 2 câu phải là 2 từ khác nhau, không lặp lại 1 từ");

  // 3. Random 3 từ x 6 câu -> mỗi từ xuất hiện đúng 2 lần và không đứng cạnh nhau (kể cả khi w1 cực yếu)
  for (let run = 0; run < 10; run++) {
    const randSession = new QuizSession({
      vocabIds: ["w1", "w2", "w3"],
      questionCount: 6,
      quizMode: "meaning_to_japanese",
      order: "random"
    });
    const ids = randSession.questions.map(q => q.vocab.id);
    const counts = ids.reduce((acc, id) => ({ ...acc, [id]: (acc[id] || 0) + 1 }), {});
    assert.deepEqual(counts, { w1: 2, w2: 2, w3: 2 }, "Mỗi từ phải xuất hiện đúng 2 lần trong 6 câu");
    for (let i = 1; i < ids.length; i++) {
      assert.notEqual(ids[i], ids[i - 1], "Không được lặp 2 câu liên tiếp cùng từ");
    }
  }

  // 4. Random với phần dư (3 từ, 8 câu) -> mỗi từ xuất hiện 2 hoặc 3 lần (chênh tối đa 1)
  const randEight = new QuizSession({
    vocabIds: ["w1", "w2", "w3"],
    questionCount: 8,
    quizMode: "meaning_to_japanese",
    order: "random"
  });
  const eightCounts = randEight.questions.reduce((acc, q) => ({
    ...acc,
    [q.vocab.id]: (acc[q.vocab.id] || 0) + 1
  }), {});
  assert.deepEqual(Object.keys(eightCounts).sort(), ["w1", "w2", "w3"]);
  Object.values(eightCounts).forEach(count => {
    assert.ok(count >= 2 && count <= 3, `Mỗi từ trong 8 câu phải xuất hiện 2 hoặc 3 lần, thực tế: ${count}`);
  });
});

test("từ nhiều nghĩa (uketsuke): sai lần 1 vẫn chấp nhận nghĩa thứ 2 ở lần 2, hỗ trợ typo và nhập gộp cả 2 nghĩa", t => {
  const ctx = setup(t, {
    japanese: "うけつけ",
    romaji: "uketsuke",
    meaning: "Bộ phận tiếp tân, phòng thường trực"
  });

  // 1. Kịch bản đúng như người dùng báo lỗi:
  // Lần 1 sai -> gợi ý nghĩa 1 ("Bộ phận tiếp tân")
  // Lần 2 nhập "phong thuong truc" (nghĩa 2) -> phải được chấp nhận ngay (meaning_progress), không khóa cứng vào nghĩa 1
  // Lần 3 nhập "bo phan tiep tan" (nghĩa 1) -> hoàn tất correct (correct_retry)
  const session1 = ctx.session({ quizMode: "romaji_to_meaning", allowRetry: true });
  const r1 = ctx.answer(session1, "quay le tan");
  assert.equal(r1.status, "meaning_retry");

  const r2 = ctx.answer(session1, "phong thuong truc");
  assert.equal(r2.status, "meaning_progress", "Lần 2 nhập đúng nghĩa còn lại phải được chấp nhận ngay");
  assert.equal(r2.remaining, 1);

  const r3 = ctx.answer(session1, "bo phan tiep tan");
  assert.equal(r3.status, "correct", "Lần 3 nhập nốt nghĩa đầu phải hoàn thành đúng (correct_retry)");
  assert.equal(session1.questions[0].answerState, "correct_retry");

  // 2. Sau khi sai lần 1, gõ gần đúng nghĩa còn lại ("phong thuogn truc") -> báo meaning_near không trừ lượt
  const session2 = ctx.session({ quizMode: "romaji_to_meaning", allowRetry: true });
  assert.equal(ctx.answer(session2, "quay le tan").status, "meaning_retry");
  assert.equal(ctx.answer(session2, "phong thuogn truc").status, "meaning_near");
  assert.equal(ctx.answer(session2, "phong thuong truc").status, "meaning_progress");
  assert.equal(ctx.answer(session2, "bo phan tiep tan").status, "correct");

  // 3. Nhập gộp cả 2 nghĩa trong 1 lần -> đúng luôn 1 bước
  const session3 = ctx.session({ quizMode: "romaji_to_meaning", allowRetry: true });
  const rCombo = ctx.answer(session3, "phong thuong truc, bo phan tiep tan");
  assert.equal(rCombo.status, "correct");
  assert.equal(session3.questions[0].answerState, "correct");

  // 4. Nếu thực sự sai 2 lần 1 nghĩa bị mở đáp án: nhập lại nghĩa đã mở có wasAlreadyRevealed = true, nhập đúng nghĩa cuối có wasLastMeaningCorrect = true
  const session4 = ctx.session({ quizMode: "romaji_to_meaning", allowRetry: true });
  assert.equal(ctx.answer(session4, "sai 1").status, "meaning_retry");
  const rRev = ctx.answer(session4, "sai 2");
  assert.equal(rRev.status, "meaning_revealed");
  const rDupRevealed = ctx.answer(session4, rRev.revealedAnswer);
  assert.equal(rDupRevealed.status, "meaning_duplicate");
  assert.equal(rDupRevealed.wasAlreadyRevealed, true);
  const remainingMeaning = rRev.revealedAnswer === "Bộ phận tiếp tân" ? "phong thuong truc" : "bo phan tiep tan";
  const rFinal = ctx.answer(session4, remainingMeaning);
  assert.equal(rFinal.status, "wrong");
  assert.equal(rFinal.wasLastMeaningCorrect, true);
  assert.ok(rFinal.revealedAnswers.includes(rRev.revealedAnswer));
});
