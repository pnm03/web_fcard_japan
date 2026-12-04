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
