import test from "node:test";
import assert from "node:assert/strict";
import { default_w } from "ts-fsrs";
import { QuizSession } from "../src/quiz.js";
import { getModeReviewSchedule, scheduleVocabWithFsrs } from "../src/fsrs-scheduler.js";
import {
  fetchAndSyncFromSupabase, getProjectById, getReviewStatus,
  initializeStorage, saveProjects, setCloudUser, updateVocabStats
} from "../src/storage.js";
import { supabase } from "../src/supabase.js";

const MINUTE = 60_000;
const START = Date.UTC(2026, 11, 4, 2);
const WORD = { id: "v", japanese: "猫", romaji: "neko", meaning: "mèo" };

function setup(t) {
  const store = new Map();
  const clock = { now: START };
  globalThis.localStorage = {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: key => store.delete(key)
  };
  t.mock.method(Date, "now", () => clock.now);
  t.mock.method(supabase, "from", () => ({ upsert: async () => ({ error: null }) }));
  setCloudUser(null);
  saveProjects([{ id: "p", name: "Test", vocab: [WORD] }]);
  t.after(() => { setCloudUser(null); delete globalThis.localStorage; });
  const answer = (mode = "meaning_to_romaji", state = "correct", seconds = 5, profile = null) => (
    updateVocabStats("p", "v", state === "correct", seconds, state, 0.9, mode, "", profile)
  );
  return { clock, answer };
}

test("lần ôn thứ hai và các lần sau cập nhật lịch, lưu được khi đọc lại", t => {
  const { clock, answer } = setup(t);
  let previousDue = 0;
  for (let count = 1; count <= 5; count++) {
    const result = answer();
    assert.ok(result.nextReviewAt > previousDue);
    assert.equal(result.modeMemoryStates.meaning_to_romaji.reps, count);
    assert.equal(getProjectById("p").vocab[0].nextReviewAt, result.nextReviewAt);
    previousDue = result.nextReviewAt;
    clock.now = previousDue + MINUTE;
  }
});

test("dạng mới không kế thừa số lần ôn và trí nhớ của dạng đã học", t => {
  const { clock, answer } = setup(t);
  const first = answer();
  clock.now = first.nextReviewAt + MINUTE;
  const second = answer();
  clock.now += MINUTE;
  const changedMode = answer("jp_to_meaning");
  assert.equal(changedMode.modeMemoryStates.jp_to_meaning.reps, 1);
  assert.deepEqual(changedMode.modeMemoryStates.meaning_to_romaji, second.modeMemoryStates.meaning_to_romaji);
  assert.equal(changedMode.modeMemoryStates.jp_to_meaning.dueAt, clock.now + 30 * MINUTE);
});

test("caller cũ thiếu mode vẫn cập nhật card thay vì bị lịch cũ ghi đè", () => {
  const first = scheduleVocabWithFsrs({}, "correct", 5, START, 0.9, { mode: "meaning_to_romaji" });
  const second = scheduleVocabWithFsrs(first, "correct", 5, first.nextReviewAt + MINUTE);
  assert.ok(second.nextReviewAt > first.nextReviewAt);
  assert.equal(second.modeMemoryStates.meaning_to_romaji.reps, 2);
});

test("ôn dạng khác giữ lịch đang chờ và khoảng ôn của dạng đó", t => {
  const { clock, answer } = setup(t);
  const first = answer();
  clock.now += 10 * MINUTE;
  const second = answer("jp_to_meaning");
  const status = getReviewStatus(second, clock.now);
  assert.equal(second.nextReviewAt, first.nextReviewAt);
  assert.equal(second.reviewIntervalHours, first.reviewIntervalHours);
  assert.equal(status.modeReviewSchedule[0].mode, "meaning_to_romaji");
  assert.ok(status.modeReviewSchedule[1].dueAt > clock.now);
});

test("kiểm tra lại từ quá hạn 5 ngày ở dạng khác (sai hoặc đúng) không bị kẹt quá hạn cũ", t => {
  const { clock, answer } = setup(t);
  const first = answer("jp_to_meaning");
  clock.now = first.nextReviewAt + MINUTE;
  const scheduled = answer("jp_to_meaning");
  clock.now = scheduled.nextReviewAt + 5 * 24 * 60 * MINUTE;

  assert.equal(getReviewStatus(scheduled, clock.now).isOverdue, true);
  assert.match(getReviewStatus(scheduled, clock.now).label, /^Quá hạn 5 ngày$/);

  const failedOtherMode = answer("meaning_to_romaji", "wrong");
  const afterWrongStatus = getReviewStatus(failedOtherMode, clock.now);
  assert.equal(failedOtherMode.nextReviewAt, clock.now + 10 * MINUTE);
  assert.equal(afterWrongStatus.isOverdue, false);
  assert.equal(afterWrongStatus.isDueSoon, true);
  assert.equal(afterWrongStatus.label, "Sắp đến hạn trong 10 phút");
  assert.equal(afterWrongStatus.reviewIntervalHours, 0.17);

  clock.now += 11 * MINUTE;
  const passedSession = new QuizSession({ vocabIds: ["v"], questionCount: 1, quizMode: "meaning_to_japanese", order: "sequential" });
  passedSession.startQuestionTimer();
  clock.now += 2_000;
  assert.equal(passedSession.submitAnswer("ねこ").status, "correct");
  const savedAfterPass = getProjectById("p").vocab[0];
  const afterPassStatus = getReviewStatus(savedAfterPass, clock.now);
  assert.equal(afterPassStatus.isOverdue, false);
  assert.ok(savedAfterPass.nextReviewAt > clock.now);
});

test("sửa dữ liệu đã bị kẹt quá hạn cũ khi đã kiểm tra lại ở dạng khác trên local và cloud", async t => {
  const { clock } = setup(t);
  const overdueAt = clock.now - 5 * 24 * 60 * MINUTE;
  const reviewedAt = clock.now - 5 * MINUTE;
  const wrongDueAt = reviewedAt + 10 * MINUTE;

  const frozenVocab = {
    ...WORD,
    correctCount: 1,
    wrongCount: 1,
    timesSeen: 2,
    lastTested: reviewedAt,
    nextReviewAt: overdueAt,
    fsrsDueAt: overdueAt,
    fsrsLastReviewAt: reviewedAt,
    modeMemoryStates: {
      jp_to_meaning: { state: 2, reps: 1, lapses: 0, dueAt: overdueAt, lastReviewAt: overdueAt - 24 * 60 * MINUTE, stability: 1, difficulty: 5 },
      meaning_to_romaji: { state: 1, reps: 1, lapses: 1, dueAt: wrongDueAt, lastReviewAt: reviewedAt, stability: 0.2, difficulty: 6 }
    }
  };
  saveProjects([{ id: "p", name: "Test", vocab: [frozenVocab] }]);
  initializeStorage();

  const repairedLocal = getProjectById("p").vocab[0];
  assert.equal(repairedLocal.nextReviewAt, wrongDueAt);
  assert.equal(getReviewStatus(repairedLocal, clock.now).isOverdue, false);
  assert.equal(getReviewStatus(repairedLocal, clock.now).label, "Sắp đến hạn trong 5 phút");

  setCloudUser({ id: "test-user" });
  const writes = [];
  t.mock.method(supabase, "from", table => ({
    select: async () => ({
      data: table === "projects"
        ? [{ id: "p", name: "Test", user_id: "test-user" }]
        : [{
          id: "v", project_id: "p", user_id: "test-user", japanese: "猫", romaji: "neko", meaning: "mèo",
          order_index: 0, correct_count: 1, wrong_count: 1, times_seen: 2,
          last_tested_at: new Date(reviewedAt).toISOString(),
          next_review_at: new Date(overdueAt).toISOString(),
          fsrs_due_at: new Date(overdueAt).toISOString(),
          fsrs_last_review_at: new Date(reviewedAt).toISOString(),
          mode_memory_states: frozenVocab.modeMemoryStates
        }],
      error: null
    }),
    upsert: async payload => { writes.push(structuredClone(payload)); return { error: null }; }
  }));

  await fetchAndSyncFromSupabase();
  const repairedCloud = getProjectById("p").vocab[0];
  assert.equal(repairedCloud.nextReviewAt, wrongDueAt);
  assert.ok(writes.flat().some(payload => (
    payload.id === "v"
    && payload.next_review_at === new Date(wrongDueAt).toISOString()
  )));
});

test("ôn theo lịch chọn đúng 1 dạng ưu tiên mỗi từ và đưa cả từ ra khỏi hàng quá hạn", t => {
  const { clock, answer } = setup(t);
  answer();
  clock.now += MINUTE;
  answer("jp_to_meaning");
  clock.now += 60 * MINUTE;

  // Mặc định: 1 từ chỉ ra 1 câu (dạng trễ hạn sớm nhất), không lặp 1 từ nhiều lần
  const session = new QuizSession({ vocabIds: ["v"], questionCount: 1, quizMode: "scheduled", order: "random" });
  assert.equal(session.questions.length, 1);
  assert.equal(session.questions[0].mode, "meaning_to_romaji");

  session.startQuestionTimer();
  clock.now += 5_000;
  const result = session.submitAnswer("neko");
  assert.equal(result.status, "correct");

  const saved = getProjectById("p").vocab[0];
  assert.equal(getReviewStatus(saved, clock.now).isOverdue, false);
  assert.ok(getModeReviewSchedule(saved).every(state => state.dueAt > clock.now));
});

test("ôn tập 50 từ quá hạn (mỗi từ có 3 dạng quá hạn) chỉ tạo đúng 50 câu hỏi, không nhân thành 150 câu", t => {
  const { clock } = setup(t);
  const overdueAt = clock.now - 2 * 24 * 60 * MINUTE;
  const lastRev = overdueAt - 24 * 60 * MINUTE;
  const fiftyWords = Array.from({ length: 50 }, (_, idx) => ({
    id: `w-${idx + 1}`,
    japanese: `ことば${idx + 1}`,
    romaji: `kotoba${idx + 1}`,
    meaning: `từ ${idx + 1}`,
    correctCount: 3,
    wrongCount: 0,
    timesSeen: 3,
    lastTested: lastRev,
    nextReviewAt: overdueAt,
    fsrsDueAt: overdueAt,
    fsrsLastReviewAt: lastRev,
    modeMemoryStates: {
      meaning_to_romaji: { state: 2, reps: 1, lapses: 0, dueAt: overdueAt, lastReviewAt: lastRev, stability: 1, difficulty: 5 },
      jp_to_meaning: { state: 2, reps: 1, lapses: 0, dueAt: overdueAt + MINUTE, lastReviewAt: lastRev, stability: 1, difficulty: 5 },
      meaning_to_japanese: { state: 2, reps: 1, lapses: 0, dueAt: overdueAt + 2 * MINUTE, lastReviewAt: lastRev, stability: 1, difficulty: 5 }
    }
  }));

  saveProjects([{ id: "p50", name: "Fifty Overdue", vocab: fiftyWords }]);

  const session = new QuizSession({
    vocabIds: fiftyWords.map(w => w.id),
    questionCount: 50,
    quizMode: "scheduled",
    order: "random"
  });

  assert.equal(session.questions.length, 50, "50 từ quá hạn phải tạo đúng 50 câu hỏi");
  assert.equal(new Set(session.questions.map(q => q.vocab.id)).size, 50, "Mỗi từ chỉ xuất hiện đúng 1 lần");
});

test("expandDueModes: true vẫn hỗ trợ ôn tất cả dạng quá hạn khi được bật tường minh", t => {
  const { clock, answer } = setup(t);
  answer();
  clock.now += MINUTE;
  answer("jp_to_meaning");
  clock.now += 60 * MINUTE;
  const session = new QuizSession({ vocabIds: ["v"], questionCount: 1, quizMode: "scheduled", expandDueModes: true, order: "random" });
  assert.deepEqual(new Set(session.questions.map(q => q.mode)), new Set(["meaning_to_romaji", "jp_to_meaning"]));
  for (const question of session.questions) {
    session.startQuestionTimer();
    clock.now += 5_000;
    const result = session.submitAnswer(question.mode === "meaning_to_romaji" ? "neko" : "mèo");
    assert.equal(result.status, "correct");
    session.nextQuestion();
  }
  const saved = getProjectById("p").vocab[0];
  assert.equal(getReviewStatus(saved, clock.now).isOverdue, false);
  assert.ok(getModeReviewSchedule(saved).every(state => state.reps === 2 && state.dueAt > clock.now));
});

test("chưa đến hạn chọn dạng có lịch gần nhất; từ mới có dạng mặc định", t => {
  const { clock, answer } = setup(t);
  const freshSession = new QuizSession({ vocabIds: ["v"], quizMode: "scheduled", questionCount: 1 });
  assert.equal(freshSession.questions[0].mode, "meaning_to_romaji");
  answer("jp_to_meaning");
  clock.now += MINUTE;
  answer();
  const session = new QuizSession({ vocabIds: ["v"], quizMode: "scheduled", questionCount: 1 });
  assert.equal(session.questions.length, 1);
  assert.equal(session.questions[0].mode, "jp_to_meaning");
});

test("sai sau nhiều lần đúng đưa đúng dạng học về lịch ôn ngắn", t => {
  const { clock, answer } = setup(t);
  const first = answer();
  clock.now = first.nextReviewAt + MINUTE;
  const second = answer();
  clock.now = second.nextReviewAt + MINUTE;
  const failed = answer("meaning_to_romaji", "wrong");
  assert.equal(failed.nextReviewAt, clock.now + 10 * MINUTE);
  assert.equal(failed.modeMemoryStates.meaning_to_romaji.reps, 3);
});

test("profile FSRS cá nhân được chuyển tới bộ lập lịch", t => {
  const { answer } = setup(t);
  const weights = [...default_w];
  weights[2] *= 2;
  const result = answer("meaning_to_romaji", "correct", 5, { active: true, w: weights });
  assert.equal(result.modeMemoryStates.meaning_to_romaji.stability, Number(weights[2].toFixed(4)));
});

function cloudRow() {
  return {
    id: "v", project_id: "p", user_id: "test-user", japanese: "猫", romaji: "neko", meaning: "mèo",
    order_index: 0, correct_count: 1, wrong_count: 0, difficulty_score: 0,
    history_times: [5], answer_history: [], last_tested_at: new Date(START).toISOString(),
    last_time_spent_sec: 5, last_answer_state: "correct", times_seen: 1, streak_correct: 1,
    mastery_score: 55, next_review_at: new Date(START + 30 * MINUTE).toISOString(),
    review_interval_hours: 0.5, fsrs_reps: 1, fsrs_state: 1, fsrs_stability: 2,
    fsrs_last_review_at: new Date(START).toISOString(), mode_memory_states: {}
  };
}

test("đồng bộ trả về dữ liệu cũ không xóa kết quả vừa học trên web", async t => {
  const { clock, answer } = setup(t);
  setCloudUser({ id: "test-user" });
  let row = cloudRow();
  let releaseRead;
  let blockRead = false;
  const writes = [];
  t.mock.method(supabase, "from", table => ({
    select: async () => {
      const snapshot = structuredClone(row);
      if (table === "vocab" && blockRead) await new Promise(resolve => { releaseRead = resolve; });
      return { data: table === "projects" ? [{ id: "p", name: "Test", user_id: "test-user" }] : [snapshot], error: null };
    },
    upsert: async payload => { writes.push(structuredClone(payload)); return { error: null }; }
  }));
  await fetchAndSyncFromSupabase();
  row.meaning = "mèo (đã sửa từ thiết bị khác)";
  blockRead = true;
  const sync = fetchAndSyncFromSupabase();
  await Promise.resolve();
  clock.now += 60 * MINUTE;
  const reviewed = answer();
  releaseRead();
  await sync;
  const saved = getProjectById("p").vocab[0];
  assert.equal(saved.lastTested, reviewed.lastTested);
  assert.equal(saved.nextReviewAt, reviewed.nextReviewAt);
  assert.equal(saved.correctCount, reviewed.correctCount);
  assert.deepEqual(saved.modeMemoryStates, reviewed.modeMemoryStates);
  assert.equal(saved.meaning, row.meaning);
  assert.ok(writes.flat().some(payload => (
    payload.id === "v" && payload.meaning === row.meaning
    && payload.next_review_at === new Date(reviewed.nextReviewAt).toISOString()
    && payload.correct_count === reviewed.correctCount
  )), "Đồng bộ lại lịch mới, giữ nội dung từ đã được sửa trên cloud");

  // A more recent review from another device still takes precedence.
  blockRead = false;
  row = { ...row, correct_count: 3, last_tested_at: new Date(clock.now + 60 * MINUTE).toISOString(), next_review_at: new Date(clock.now + 24 * 60 * MINUTE).toISOString() };
  await fetchAndSyncFromSupabase();
  assert.equal(getProjectById("p").vocab[0].correctCount, 3);
  assert.equal(getProjectById("p").vocab[0].nextReviewAt, Date.parse(row.next_review_at));
});
