import { 
  getProjects, 
  saveProjects,
  getProjectById, 
  addProject, 
  deleteProject, 
  updateProjectInfo,
  addVocabToProject, 
  updateVocabInProject, 
  deleteVocabFromProject,
  reorderVocabInProject,
  getWeakVocab,
  getReviewDueVocab,
  getReviewOverview,
  getReviewStatus,
  getWeakAnalysis,
  isVocabWeak,
  isVocabLearned,
  removeVietnameseTones,
  searchDictionary,
  saveToDictionaryCache,
  fetchAndSyncFromSupabase,
  setOnSyncStateChange,
  setCloudUser,
  markVocabAsMaxDifficulty,
  updateVocabRescueCard,
  setAttendanceUser,
  clearCurrentUserLocalData,
  getAttendanceStats,
  buyStreakFreeze,
  ATTENDANCE_FREEZE_COST,
  ATTENDANCE_FREEZE_MAX
} from "./storage.js";
import { buildRescueCardModel, shouldShowRescueCard } from "./adaptive-learning.js";
import { supabase } from "./supabase.js";
import {
  ACCOUNT_THEMES,
  applyAccountTheme,
  deleteOwnAccount,
  getAccountProfile,
  removeAccountAvatar,
  restoreSavedAccountTheme,
  updateAccountProfile,
  uploadAccountAvatar
} from "./account.js";
import { QuizSession } from "./quiz.js";
import { QuizFocusMode } from "./quiz-focus.js";
import { SheetsStealthController } from "./sheets-stealth.js";
import { MEMORY_MODE_LABELS, getModeReviewSchedule } from "./fsrs-scheduler.js";
import {
  recordGoalQuizReport,
  renderDashboardGoalWidget,
  renderLearningGoalsView,
  setupLearningGoalsUI
} from "./goal-ui.js";
import { clearLearningGoalsForUser, syncLearningGoalsFromCloud } from "./goals.js";
import { 
  HIRAGANA_LIST, 
  KATAKANA_LIST, 
  generateKanaDistractors, 
  evaluateDrawing,
  getKanaAnswerLabels,
  getKanaKey,
  isKanaRomajiMatch
} from "./kana.js";
import { bindKanaInput, romajiToHiragana } from "./kana-ime.js";
import { setupSpokenNotesUI, renderSpokenNotesList } from "./spoken-notes.js";
import { setupGrammarUI, renderGrammarView } from "./grammar.js";
import { setupJlptExamUI, renderJlptExamView } from "./jlpt-exam.js";
import { setupGameCenterUI, renderGameCenterView } from "./game-center.js";
import { setupAquariumUI, addAquariumCoins } from "./aquarium.js";
import { setupOmeNihongoUI, stopOmeNihongoMedia } from "./omenihongo.js";


// Khai báo các biến trạng thái giao diện toàn cục
let currentProjectId = null;
let activeQuizSession = null;
let quizKanaImeController = null;
let quizTimerInterval = null;
let quizAutoNextTimeout = null;
let quizFocusMode = null;
let sheetsStealth = null;

function stopQuizSession() {
  if (quizTimerInterval) clearInterval(quizTimerInterval);
  clearQuizAutoNext();
  activeQuizSession = null;
  quizFocusMode?.stop();
  sheetsStealth?.deactivate();
}

function leaveFocusedQuiz() {
  if (!quizFocusMode?.active) return true;
  if (!quizFocusMode.confirmLeave()) return false;
  stopQuizSession();
  return true;
}

function clearQuizAutoNext() {
  if (quizAutoNextTimeout !== null) {
    clearTimeout(quizAutoNextTimeout);
    quizAutoNextTimeout = null;
  }
}
let currentQuestionTime = 0;
let quizConfigBackup = null; // Dùng để làm lại bài kiểm tra
let quizSelectedVocabIds = [];
let tempSelectedVocabIds = [];
let isQuizTransitioning = false;
let answerJustSubmitted = false;
let quizMultiplier = "custom";
let isScanningMeanings = false;
let currentSmartReviewFilter = "due";
let currentSmartReviewSelectedId = null;
let attendanceSession = null;
let cleanupProjectVocabDragSort = null;
let currentAuthSession = null;
let currentAccountProfile = null;
let modalPageScrollY = 0;
const modalScrollLockOwners = new Set();
let hasCheckedReloadReview = false;
let overdueReviewItems = [];
let overdueReviewCheckedIds = new Set();
let hasRestoredAfterAuth = false;
let isPasswordRecoveryMode = false;
let lastReportWrongVocabIds = [];
let activeGoalQuizContext = null;
let lastCompletedGoalContext = null;
let lastGoalQuizResult = null;
const MS_PER_HOUR = 60 * 60 * 1000;
const MS_PER_DAY = 24 * MS_PER_HOUR;
let quizActiveSettings = {
  hideTimer: false,
  muteSounds: false,
  disableTts: false,
  disableConfetti: false,
  autoNext: true,
  autoNextDelay: 1.0
};

// Lọc bỏ Kanji, chỉ lấy phần chữ mềm Hiragana/Katakana
export function cleanToKanaOnly(japaneseText) {
  if (!japaneseText) return "";
  
  const match = japaneseText.match(/\(([^)]+)\)/) || japaneseText.match(/（([^）]+)）/);
  if (match) {
    const content = match[1].trim();
    const hasKanji = /[\u4E00-\u9FAF]/.test(content);
    if (!hasKanji) {
      const outside = japaneseText.replace(/\([^)]+\)/g, "").replace(/（[^）]+）/g, "").trim();
      if (/[\u4E00-\u9FAF]/.test(outside)) {
        return content;
      }
      return japaneseText.trim();
    } else {
      return japaneseText.replace(/\([^)]+\)/g, "").replace(/（[^）]+）/g, "").trim();
    }
  }
  
  return japaneseText.trim();
}

// Chuẩn hóa và làm sạch văn bản tiếng Nhật trước khi đọc (TTS)
// - Bỏ ngoặc vuông [ ], tilde ～, các ký tự không được đọc to
// - Tự động phát hiện phiên âm Romaji để đổi thành Kana phát âm
// - Giữ nguyên trường âm Katakana ー và khử lỗi đọc dấu gạch ngang
export function cleanJapaneseForSpeech(japaneseText) {
  if (!japaneseText) return "";

  let text = String(japaneseText).trim();

  // 1. Xử lý ngoặc đơn: nếu bên trong là Furigana (chữ Kana) cho chữ Hán bên ngoài
  const parenMatch = text.match(/\(([^)]+)\)/) || text.match(/（([^）]+)）/);
  if (parenMatch) {
    const inside = parenMatch[1].trim();
    const hasKanjiInside = /[\u4E00-\u9FAF]/.test(inside);
    const hasKanaInside = /[\u3040-\u309F\u30A0-\u30FF]/.test(inside);
    if (hasKanaInside && !hasKanjiInside) {
      const outside = text.replace(/\([^)]+\)/g, "").replace(/（[^）]+）/g, "").trim();
      text = /[\u4E00-\u9FAF]/.test(outside) ? inside : outside;
    } else {
      text = text.replace(/\([^)]+\)/g, "").replace(/（[^）]+）/g, "").trim();
    }
  }

  // 2. Xóa các dấu ngoặc vuông nhưng GIỮ chữ bên trong: "[カセット] テープ" -> "カセット テープ"
  text = text.replace(/[[\]［］]/g, " ").trim();

  // 3. Xóa dấu sóng / tilde và gạch nối đầu/cuối biểu thị từ nối: "この～" -> "この", "－じ" -> "じ"
  text = text.replace(/[~～〜]/g, " ").replace(/^[-－–—\s]+|[-－–—\s]+$/g, "").trim();

  // 4. Chuẩn hóa dấu gạch ngang ASCII '-' ở giữa hoặc sau chữ Kana thành trường âm 'ー'
  text = text.replace(/([\u3040-\u30FF])-([\u3040-\u30FF])/g, "$1ー$2");
  text = text.replace(/([\u3040-\u30FF])-(?=\s|$)/g, "$1ー");

  // 5. Nếu chuỗi hoàn toàn không có Kana hay Kanji (chỉ có Romaji / Latin):
  // Chuyển sang Hiragana để TTS tiếng Nhật phát âm chuẩn
  if (!/[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/.test(text) && /[a-zA-Z]/.test(text)) {
    try {
      text = romajiToHiragana(text);
    } catch {}
  }

  // 6. Chuẩn hóa khoảng trắng
  text = text.replace(/\s+/g, " ").trim();

  return text;
}

// Quản lý phát âm tiếng Nhật:
// Kết hợp Google Translate TTS (giọng bản xứ chuẩn 100%, rõ trường âm, không bị ảnh hưởng bởi OS)
// cùng SpeechSynthesis làm fallback offline.
let cachedJaVoice = null;
let voicesCached = false;
let speechRequestId = 0;
let speechRetryTimer = null;
let currentTtsAudio = null;

function findBestJapaneseVoice(voices = []) {
  const jaVoices = voices.filter(voice => {
    const lang = String(voice.lang || "").toLowerCase().replace("_", "-");
    return lang === "ja" || lang.startsWith("ja-");
  });

  return jaVoices.find(voice => /google|kyoko|nanami|haruka|ichiro|japan|日本/i.test(voice.name))
    || jaVoices.find(voice => voice.localService)
    || jaVoices[0]
    || null;
}

function ensureJaVoiceCached(forceRefresh = false) {
  if (typeof window === "undefined" || !('speechSynthesis' in window)) return [];

  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) {
    voicesCached = false;
    return voices;
  }

  const bestVoice = findBestJapaneseVoice(voices);
  if (bestVoice || forceRefresh || !cachedJaVoice) {
    cachedJaVoice = bestVoice;
  }

  voicesCached = Boolean(cachedJaVoice);
  return voices;
}

function warmSpeechVoices() {
  if (typeof window === "undefined" || !('speechSynthesis' in window)) return;
  ensureJaVoiceCached(true);
  [80, 300, 900].forEach(delay => {
    setTimeout(() => ensureJaVoiceCached(true), delay);
  });
}

function speakJapaneseViaSpeechSynthesis(cleanText, isManual = false, retryCount = 0) {
  if (typeof window === "undefined" || !('speechSynthesis' in window) || !cleanText) return;
  const synth = window.speechSynthesis;

  const voices = ensureJaVoiceCached(retryCount > 0);
  if (!voicesCached && voices.length === 0 && retryCount < 2) {
    clearTimeout(speechRetryTimer);
    speechRetryTimer = setTimeout(() => {
      speakJapaneseViaSpeechSynthesis(cleanText, isManual, retryCount + 1);
    }, retryCount === 0 ? 160 : 420);
    return;
  }

  const requestId = ++speechRequestId;
  synth.cancel();
  synth.resume?.();

  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.lang = 'ja-JP';
  utterance.rate = 0.88;

  if (cachedJaVoice) {
    utterance.voice = cachedJaVoice;
  }

  utterance.onerror = (event) => {
    const errorCode = String(event.error || "");
    const shouldRetry = retryCount < 2 && (
      errorCode === "not-allowed"
      || errorCode === "synthesis-failed"
      || errorCode === "audio-busy"
      || errorCode === "language-unavailable"
      || errorCode === "voice-unavailable"
    );

    if (shouldRetry) {
      setTimeout(() => speakJapaneseViaSpeechSynthesis(cleanText, isManual, retryCount + 1), 280);
    }
  };

  setTimeout(() => {
    if (requestId !== speechRequestId) return;
    synth.resume?.();
    synth.speak(utterance);
    setTimeout(() => synth.resume?.(), 80);
  }, retryCount > 0 ? 80 : 20);
}

export function speakJapanese(text, isManual = false, retryCount = 0) {
  const isQuizActive = typeof document !== "undefined" && document.getElementById("quiz-active-view")?.classList.contains("active");
  if (!isManual && sheetsStealth?.isActive()) {
    return;
  }
  if (!isManual && isQuizActive && typeof quizActiveSettings !== "undefined" && quizActiveSettings.disableTts) {
    return;
  }

  const cleanText = cleanJapaneseForSpeech(text);
  if (!cleanText) return;

  // Dừng âm thanh đang phát trước đó
  if (currentTtsAudio) {
    try {
      currentTtsAudio.pause();
      currentTtsAudio.currentTime = 0;
    } catch {}
  }
  if (typeof window !== "undefined" && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }

  // 1. Ưu tiên Google Translate TTS studio voice (phát âm cực chuẩn, rõ trường âm ー, không bị phụ thuộc gói ngôn ngữ OS)
  if (typeof Audio !== "undefined") {
    try {
      const encoded = encodeURIComponent(cleanText);
      const audioUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=ja&client=tw-ob&q=${encoded}`;
      const audio = new Audio(audioUrl);
      currentTtsAudio = audio;
      audio.playbackRate = 0.92;

      let fallbackTriggered = false;
      const triggerFallback = () => {
        if (!fallbackTriggered) {
          fallbackTriggered = true;
          speakJapaneseViaSpeechSynthesis(cleanText, isManual, retryCount);
        }
      };

      audio.onerror = () => triggerFallback();

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => triggerFallback());
      }
      return;
    } catch {
      // Rơi xuống SpeechSynthesis nếu trình duyệt chặn khởi tạo Audio
    }
  }

  // 2. Fallback offline: Dùng SpeechSynthesis của hệ điều hành
  speakJapaneseViaSpeechSynthesis(cleanText, isManual, retryCount);
}

function getReviewBadgeHtml(vocab) {
  const status = getReviewStatus(vocab);
  const styles = {
    overdue: "background: var(--error-soft, #ffe8e8); color: var(--error); border-color: var(--error);",
    soon: "background: var(--accent-soft); color: var(--accent); border-color: var(--accent);",
    stale: "background: var(--warning-soft, #fff3d6); color: var(--warning-strong, #8a5a00); border-color: var(--warning, #d49b00);",
    hard_correct: "background: var(--field); color: var(--ink); border-color: var(--line-strong);",
    scheduled: "background: var(--good-soft); color: var(--good); border-color: var(--good);",
    new: "background: var(--field); color: var(--ink-soft); border-color: var(--line);",
    none: "background: var(--field); color: var(--ink-faint); border-color: var(--line);"
  };
  let tooltip = status.reason || status.label;
  if (Array.isArray(status.modeReviewSchedule) && status.modeReviewSchedule.length > 1) {
    const modeSummary = status.modeReviewSchedule
      .map(entry => `${MEMORY_MODE_LABELS[entry.mode] || entry.mode}: ${formatSmartRelativeTime(entry.dueAt)}`)
      .join(" | ");
    tooltip = `${tooltip} (${modeSummary})`;
  }
  return `<span class="vocab-badge" title="${escapeHtml(tooltip)}" style="${styles[status.urgency] || styles.none}">${escapeHtml(status.label)}</span>`;
}

function getWeakLevelBadgeHtml(analysis) {
  const level = analysis?.weakLevel || { id: "stable", label: "Ổn" };
  const styles = {
    very_weak: "background: var(--error-soft); color: var(--error); border-color: var(--error);",
    weak: "background: var(--warning-soft); color: var(--warning); border-color: var(--warning);",
    watch: "background: var(--accent-soft); color: var(--accent); border-color: var(--accent);",
    stable: "background: var(--good-soft); color: var(--good); border-color: var(--good);",
    new: "background: var(--field); color: var(--ink-soft); border-color: var(--line);"
  };
  return `<span class="vocab-badge weak-level-badge" style="${styles[level.id] || styles.stable}">${level.label} · ${analysis?.weaknessScore ?? 0}</span>`;
}

function getWeakReasonSummary(analysis, maxItems = 2) {
  const positiveReasons = (analysis?.reasons || []).filter(reason => reason.points > 0);
  if (!positiveReasons.length) return analysis?.primaryReason || "Ổn định";
  return positiveReasons.slice(0, maxItems).map(reason => reason.label).join(", ");
}

function startQuizWithVocabIds(vocabIds, message = "", startImmediately = false, reviewScheduled = false) {
  if (!leaveFocusedQuiz()) return;
  if (!vocabIds || vocabIds.length === 0) {
    alert("Chưa có từ phù hợp để kiểm tra.");
    return;
  }

  const savedConfigStr = localStorage.getItem("nihongo_quiz_config");
  let savedConfig = {};
  if (savedConfigStr) {
    try {
      savedConfig = JSON.parse(savedConfigStr) || {};
    } catch (e) {
      savedConfig = {};
    }
  }

  const targetConfig = {
    ...savedConfig,
    vocabIds,
    questionCount: vocabIds.length,
    quizMode: reviewScheduled ? "scheduled" : (savedConfig.quizMode || "meaning_to_romaji"),
    order: savedConfig.order || "random",
    allowRetry: savedConfig.allowRetry !== undefined ? savedConfig.allowRetry : true,
    multiplier: "custom",
    answerSource: savedConfig.answerSource || "all"
  };

  if (startImmediately) {
    quizConfigBackup = targetConfig;
    startQuiz(targetConfig);
    return;
  }

  localStorage.setItem("nihongo_quiz_config", JSON.stringify(targetConfig));
  switchView("quiz-setup-view");
  if (message) {
    setTimeout(() => alert(message), 100);
  }
}

export function isDesktopApp() {
  if (typeof window === "undefined") return false;
  return Boolean(
    window.electronAPI?.isElectron ||
    (typeof navigator !== "undefined" && navigator.userAgent && navigator.userAgent.includes("Electron")) ||
    "__TAURI_INTERNALS__" in window ||
    "__TAURI__" in window
  );
}

export function isLocalMode() {
  if (isDesktopApp()) return true;
  try {
    return localStorage.getItem("nihongo_local_mode") === "true";
  } catch (e) {
    return true;
  }
}

export function hasStoredAuthToken() {
  const storage = (typeof window !== "undefined" && window.localStorage) || (typeof localStorage !== "undefined" && localStorage);
  if (!storage) return false;
  try {
    const len = storage.length || 0;
    for (let i = 0; i < len; i++) {
      const key = typeof storage.key === "function" ? storage.key(i) : null;
      if (key && key.startsWith("sb-") && key.endsWith("-auth-token")) {
        const val = storage.getItem(key);
        if (val && (val.includes("access_token") || val.includes("user"))) {
          return true;
        }
      }
    }
  } catch (e) {}
  return false;
}

export function openAuthModal(mode = "login") {
  setAuthMode(mode);
  document.body.classList.add("auth-modal-open");
}

export function closeAuthModal() {
  document.body.classList.remove("auth-modal-open");
}

// Khởi tạo các sự kiện giao diện
export function initUI() {
  if (!window.electronAPI?.startStealthQuiz) {
    document.querySelectorAll('[data-electron-only]').forEach(element => {
      element.hidden = true;
      element.style.display = "none";
    });
  }
  // 1. Khôi phục ngay view mục tiêu từ URL hoặc lưu trữ để kích hoạt đúng DOM view trước khi render
  restoreActiveView();

  // 2. Kiểm tra nếu đã có phiên đăng nhập lưu trong trình duyệt hoặc đang ở chế độ Local
  if (isLocalMode() || hasStoredAuthToken()) {
    document.body.classList.remove("auth-loading");
    document.body.classList.remove("auth-required");
    document.body.classList.add("auth-ready");
    if (isLocalMode()) {
      setAttendanceUser({ id: "local-user", email: "local@device" });
      updateAuthShell(null);
    }
  } else {
    document.body.classList.add("auth-loading");
  }
  restoreSavedAccountTheme();
  setupAuthUI();
  setupAccountCenterUI();
  setupReloadReviewReminder();
  setupDesktopReviewEvents();
  setupNavigation();
  setupDashboardActions();
  setupLearningGoalsUI({
    startQuiz,
    switchView,
    speakJapanese
  });
  setupProjectActions();
  setupVocabActions();
  setupQuizConfigEvents();
  setupQuizActiveEvents();
  setupQuizActiveSettingsEvents();
  setupReportEvents();
  setupJsonImportExport();
  setupDictionaryEvents();
  setupKanaEvents();
  setupSpokenNotesUI();
  setupGrammarUI();
  setupJlptExamUI();
  setupGameCenterUI();
  setupAquariumUI();
  
  // Tải danh sách giọng nói speechSynthesis một cách chủ động (khắc phục lỗi Chrome trả về mảng rỗng lần đầu)
  if ('speechSynthesis' in window) {
    warmSpeechVoices();
    const refreshVoices = () => {
      ensureJaVoiceCached(true);
    };
    if (typeof window.speechSynthesis.addEventListener === "function") {
      window.speechSynthesis.addEventListener("voiceschanged", refreshVoices);
    } else {
      window.speechSynthesis.onvoiceschanged = refreshVoices;
    }
  }
  
  // Khởi tạo hiển thị trạng thái đồng bộ đám mây và chạy đồng bộ ngầm lần đầu
  setupCloudSyncUI();
  setupAppAuth();
}

function lockPageScroll(owner) {
  if (!owner || modalScrollLockOwners.has(owner)) return;
  if (modalScrollLockOwners.size === 0) {
    modalPageScrollY = window.scrollY;
    const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    document.body.style.top = `-${modalPageScrollY}px`;
    document.body.style.paddingRight = scrollbarWidth ? `${scrollbarWidth}px` : "";
    document.body.classList.add("modal-scroll-locked");
  }
  modalScrollLockOwners.add(owner);
  document.body.classList.add(owner);
}

function unlockPageScroll(owner) {
  if (!owner || !modalScrollLockOwners.has(owner)) return;
  modalScrollLockOwners.delete(owner);
  document.body.classList.remove(owner);
  if (modalScrollLockOwners.size === 0) {
    document.body.classList.remove("modal-scroll-locked");
    document.body.style.top = "";
    document.body.style.paddingRight = "";
    window.scrollTo(0, modalPageScrollY);
  }
}

function setAuthMode(mode) {
  document.querySelectorAll(".auth-panel").forEach(panel => {
    panel.classList.toggle("active", panel.getAttribute("data-auth-panel") === mode);
  });
  document.querySelectorAll(".auth-message").forEach(message => {
    message.textContent = "";
    message.className = "auth-message";
  });
}

function setAuthMessage(mode, text, type = "info") {
  const message = document.querySelector(`[data-auth-message="${mode}"]`);
  if (!message) return;
  message.textContent = text;
  message.className = `auth-message ${type}`;
}

function getFriendlyAuthError(error, fallback) {
  const code = error?.code || "";
  const message = error?.message || "";
  const text = `${code} ${message}`.toLowerCase();

  if (code === "over_email_send_rate_limit" || text.includes("email rate limit")) {
    return "Supabase đang giới hạn gửi email vì vừa gửi quá nhiều lần. Đợi khoảng 1 giờ rồi thử lại, hoặc cấu hình SMTP riêng để gửi ổn định hơn.";
  }

  if (code === "email_address_not_authorized") {
    return "Email này chưa được phép nhận mail từ SMTP mặc định của Supabase. Thêm email vào team Supabase hoặc cấu hình SMTP riêng nhé.";
  }

  return message || fallback;
}

function getAuthRedirectUrl() {
  if ("__TAURI_INTERNALS__" in window) {
    return "https://web-fcard-japan.vercel.app/";
  }
  return `${window.location.origin}${window.location.pathname}`;
}

function getAuthUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash.startsWith("#")
    ? window.location.hash.slice(1)
    : window.location.hash;
  const hashParams = new URLSearchParams(hash);
  return { params, hashParams };
}

function getAuthUrlError() {
  const { params, hashParams } = getAuthUrlParams();
  const error = params.get("error") || hashParams.get("error");
  if (!error) return null;
  return {
    error,
    code: params.get("error_code") || hashParams.get("error_code") || "",
    description: params.get("error_description") || hashParams.get("error_description") || ""
  };
}

function isExpiredAuthLinkError(authError) {
  const text = `${authError?.code || ""} ${authError?.description || ""}`.toLowerCase();
  return text.includes("otp_expired")
    || text.includes("expired")
    || text.includes("invalid");
}

function hasPendingPasswordRecovery() {
  return localStorage.getItem("nihongo_password_recovery_pending") === "1";
}

function clearPendingPasswordRecovery() {
  localStorage.removeItem("nihongo_password_recovery_pending");
}

function isPasswordRecoveryUrl({ includePendingCode = true } = {}) {
  const hash = window.location.hash || "";
  const search = window.location.search || "";
  const { params, hashParams } = getAuthUrlParams();
  return hash.includes("type=recovery")
    || search.includes("type=recovery")
    || params.get("auth") === "recovery"
    || hashParams.get("auth") === "recovery"
    || (includePendingCode && hasPendingPasswordRecovery() && params.has("code"));
}

function enterPasswordRecoveryMode(session) {
  isPasswordRecoveryMode = true;
  currentAuthSession = session || currentAuthSession;
  attendanceSession = null;
  setCloudUser(null);
  setAttendanceUser(null);
  document.body.classList.remove("auth-loading");
  document.body.classList.add("auth-required");
  document.body.classList.remove("auth-ready");
  setAuthMode("update-password");
  setAuthMessage("update-password", "Nhập mật khẩu mới cho tài khoản của bạn.", "success");
  setTimeout(() => document.getElementById("auth-update-password")?.focus(), 80);
}

async function getPasswordRecoverySessionFromUrl() {
  const { params, hashParams } = getAuthUrlParams();
  const code = params.get("code");

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return data?.session || null;
  }

  const accessToken = hashParams.get("access_token");
  const refreshToken = hashParams.get("refresh_token");
  if (accessToken && refreshToken) {
    const { data, error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken
    });
    if (error) throw error;
    return data?.session || null;
  }

  const { data } = await supabase.auth.getSession();
  return data?.session || null;
}

function setupAuthUI() {
  document.querySelectorAll("[data-auth-switch]").forEach(button => {
    button.addEventListener("click", () => {
      setAuthMode(button.getAttribute("data-auth-switch"));
    });
  });

  const loginForm = document.getElementById("auth-login-form");
  loginForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = document.getElementById("auth-login-email")?.value.trim();
    const password = document.getElementById("auth-login-password")?.value;
    if (!email || !password) return;

    setAuthMessage("login", "Đang đăng nhập...");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setAuthMessage("login", "Email hoặc mật khẩu chưa đúng. Kiểm tra lại giúp mình nhé.", "error");
    } else {
      setAuthMessage("login", "Đăng nhập thành công. Đang đồng bộ dữ liệu...", "success");
      closeAuthModal();
    }
  });

  const registerForm = document.getElementById("auth-register-form");
  registerForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = document.getElementById("auth-register-email")?.value.trim();
    const password = document.getElementById("auth-register-password")?.value || "";
    const confirmPassword = document.getElementById("auth-register-confirm")?.value || "";
    if (!email || !password) return;
    if (password.length < 6) {
      setAuthMessage("register", "Mật khẩu nên có ít nhất 6 ký tự.", "error");
      return;
    }
    if (password !== confirmPassword) {
      setAuthMessage("register", "Xác nhận mật khẩu chưa khớp.", "error");
      return;
    }

    setAuthMessage("register", "Đang tạo tài khoản...");
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: getAuthRedirectUrl()
      }
    });

    if (error) {
      setAuthMessage("register", getFriendlyAuthError(error, "Chưa tạo được tài khoản."), "error");
    } else if (data.session) {
      setAuthMessage("register", "Tạo tài khoản thành công. Đang mở app...", "success");
      closeAuthModal();
    } else {
      setAuthMessage("register", "Đã gửi email xác nhận. Mở email rồi quay lại đăng nhập nhé.", "success");
    }
  });

  const resetForm = document.getElementById("auth-reset-form");
  resetForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = document.getElementById("auth-reset-email")?.value.trim();
    if (!email) return;

    setAuthMessage("reset", "Đang gửi yêu cầu...");
    localStorage.setItem("nihongo_password_recovery_pending", "1");
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${getAuthRedirectUrl()}?auth=recovery`
    });
    if (error) {
      clearPendingPasswordRecovery();
      setAuthMessage("reset", getFriendlyAuthError(error, "Chưa gửi được email khôi phục."), "error");
    } else {
      setAuthMessage("reset", "Đã gửi email đặt lại mật khẩu. Kiểm tra hộp thư của bạn nhé.", "success");
    }
  });

  const updatePasswordForm = document.getElementById("auth-update-password-form");
  updatePasswordForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = document.getElementById("auth-update-password")?.value || "";
    const confirmPassword = document.getElementById("auth-update-confirm")?.value || "";
    if (password.length < 6) {
      setAuthMessage("update-password", "Mật khẩu nên có ít nhất 6 ký tự.", "error");
      return;
    }
    if (password !== confirmPassword) {
      setAuthMessage("update-password", "Xác nhận mật khẩu chưa khớp.", "error");
      return;
    }

    setAuthMessage("update-password", "Đang cập nhật mật khẩu...");
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setAuthMessage("update-password", getFriendlyAuthError(error, "Chưa đổi được mật khẩu."), "error");
      return;
    }

    isPasswordRecoveryMode = false;
    clearPendingPasswordRecovery();
    window.history.replaceState({}, document.title, getAuthRedirectUrl());
    setAuthMessage("update-password", "Đã đổi mật khẩu. Đang mở app...", "success");
    closeAuthModal();
    const { data } = await supabase.auth.getSession();
    await applyAuthSession(data?.session || currentAuthSession, { restore: true });
  });

  const accountMenu = document.getElementById("app-user-menu");
  const accountTrigger = document.getElementById("app-user-trigger");
  accountTrigger?.addEventListener("click", () => {
    setAppUserMenuOpen(!accountMenu.classList.contains("is-open"));
  });
  document.addEventListener("pointerdown", (event) => {
    if (accountMenu && !accountMenu.contains(event.target)) {
      setAppUserMenuOpen(false);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && accountMenu?.classList.contains("is-open")) {
      setAppUserMenuOpen(false);
      accountTrigger?.focus();
    }
  });

  document.getElementById("app-signout-btn")?.addEventListener("click", async () => {
    setAppUserMenuOpen(false);
    await supabase.auth.signOut();
  });

  // Nút mở modal đăng nhập từ menu
  document.getElementById("app-login-btn")?.addEventListener("click", () => {
    setAppUserMenuOpen(false);
    openAuthModal("login");
  });

  // Nút đóng modal Auth để quay lại chế độ Local
  document.getElementById("auth-modal-close-btn")?.addEventListener("click", () => {
    closeAuthModal();
  });

  // Nút bỏ qua đăng nhập và dùng chế độ Local ngay
  document.getElementById("auth-skip-local-btn")?.addEventListener("click", () => {
    localStorage.setItem("nihongo_local_mode", "true");
    closeAuthModal();
    applyAuthSession(null, { restore: true });
  });

  // Click vào logo / back ở màn hình đăng nhập chính
  document.querySelector('.auth-panel[data-auth-panel="login"] .auth-back-btn')?.addEventListener("click", () => {
    if (isLocalMode() || document.body.classList.contains("auth-modal-open")) {
      closeAuthModal();
      if (!hasRestoredAfterAuth) {
        applyAuthSession(null, { restore: true });
      }
    }
  });
}

function updateUserDropdownState(isLoggedIn) {
  const loginBtn = document.getElementById("app-login-btn");
  const signoutBtn = document.getElementById("app-signout-btn");
  const personalBtn = document.querySelector('[data-account-panel="personal"]');
  const securityBtn = document.querySelector('[data-account-panel="security"]');
  const divider = document.querySelector(".app-user-dropdown-divider");

  if (loginBtn) loginBtn.style.display = isLoggedIn ? "none" : "block";
  if (signoutBtn) signoutBtn.style.display = isLoggedIn ? "block" : "none";
  if (personalBtn) personalBtn.style.display = isLoggedIn ? "block" : "none";
  if (securityBtn) securityBtn.style.display = isLoggedIn ? "block" : "none";
  if (divider) divider.style.display = isLoggedIn ? "block" : "none";
}

function setAppUserMenuOpen(isOpen) {
  const accountMenu = document.getElementById("app-user-menu");
  const accountTrigger = document.getElementById("app-user-trigger");
  const accountDropdown = document.getElementById("app-user-dropdown");
  if (!accountMenu || !accountTrigger || !accountDropdown) return;

  accountMenu.classList.toggle("is-open", isOpen);
  accountTrigger.setAttribute("aria-expanded", String(isOpen));
  accountDropdown.setAttribute("aria-hidden", String(!isOpen));
}

function setAccountAvatar(imageEl, fallbackEl, avatarUrl, displayName) {
  if (!imageEl || !fallbackEl) return;
  const initial = (Array.from(String(displayName || "H").trim())[0] || "H").toUpperCase();
  fallbackEl.textContent = initial;
  imageEl.onerror = () => {
    imageEl.removeAttribute("src");
    imageEl.hidden = true;
    fallbackEl.hidden = false;
  };

  if (avatarUrl) {
    imageEl.src = avatarUrl;
    imageEl.hidden = false;
    fallbackEl.hidden = true;
  } else {
    imageEl.removeAttribute("src");
    imageEl.hidden = true;
    fallbackEl.hidden = false;
  }
}

export function updateWelcomeGreeting(displayName = "") {
  const welcomeEl = document.getElementById("welcome-text");
  if (!welcomeEl) return;
  const name = (displayName || "").trim();
  if (name && name !== "Chế độ Local (Offline)" && name !== "Chế độ Local" && name !== "local@device") {
    welcomeEl.textContent = `Kính chào Học viên ${name}!`;
  } else {
    welcomeEl.textContent = "Kính chào Học viên!";
  }
}

function updateAuthShell(user) {
  const isLoggedIn = !!user;
  document.body.classList.remove("auth-loading");

  if (isLoggedIn) {
    document.body.classList.remove("auth-required");
    document.body.classList.add("auth-ready");

    currentAccountProfile = getAccountProfile(user);
    if (currentAccountProfile) applyAccountTheme(currentAccountProfile.theme);

    const email = user?.email || "";
    const emailEl = document.getElementById("app-user-email");
    if (emailEl) {
      emailEl.textContent = currentAccountProfile?.displayName || email;
      emailEl.title = email;
    }

    setAccountAvatar(
      document.getElementById("app-user-avatar-image"),
      document.getElementById("app-user-avatar-fallback"),
      currentAccountProfile?.avatarUrl || "",
      currentAccountProfile?.displayName || email
    );

    updateWelcomeGreeting(currentAccountProfile?.displayName || email);
    updateUserDropdownState(true);
  } else if (isLocalMode()) {
    document.body.classList.remove("auth-required");
    document.body.classList.add("auth-ready");

    currentAccountProfile = {
      displayName: "Chế độ Local (Offline)",
      email: "local@device",
      avatarUrl: ""
    };
    restoreSavedAccountTheme();

    const emailEl = document.getElementById("app-user-email");
    if (emailEl) {
      emailEl.textContent = "Chế độ Local";
      emailEl.title = "Dữ liệu lưu trữ offline trên máy tính";
    }

    setAccountAvatar(
      document.getElementById("app-user-avatar-image"),
      document.getElementById("app-user-avatar-fallback"),
      "",
      "💻"
    );

    updateWelcomeGreeting("");
    updateUserDropdownState(false);
  } else {
    document.body.classList.add("auth-required");
    document.body.classList.remove("auth-ready");
    currentAccountProfile = null;
    updateWelcomeGreeting("");
    updateUserDropdownState(false);
  }
}

function setAccountMessage(id, message = "", type = "") {
  const element = document.getElementById(id);
  if (!element) return;
  element.textContent = message;
  element.className = `account-message${type ? ` ${type}` : ""}`;
}

function getFriendlyAccountError(error, fallback) {
  const text = `${error?.message || ""} ${error?.code || ""}`.toLowerCase();
  if (text.includes("bucket not found") || text.includes("row-level security")) {
    return "Chức năng này cần migration tài khoản mới trên Supabase.";
  }
  if (text.includes("new password should be different")) {
    return "Mật khẩu mới cần khác mật khẩu hiện tại.";
  }
  if (text.includes("password should be at least")) {
    return "Mật khẩu cần có ít nhất 8 ký tự.";
  }
  if (text.includes("authentication required") || text.includes("jwt")) {
    return "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.";
  }
  return error?.message || fallback;
}

function setAccountPanel(panelName) {
  const validPanel = ["personal", "security", "settings"].includes(panelName)
    ? panelName
    : "personal";
  document.querySelectorAll("[data-account-tab]").forEach(button => {
    const isActive = button.dataset.accountTab === validPanel;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-selected", String(isActive));
  });
  document.querySelectorAll("[data-account-panel-content]").forEach(panel => {
    panel.classList.toggle("active", panel.dataset.accountPanelContent === validPanel);
  });
}

function renderAccountThemeOptions(selectedTheme) {
  const container = document.getElementById("account-theme-grid");
  if (!container) return;

  container.innerHTML = ACCOUNT_THEMES.map(theme => `
    <label class="account-theme-option">
      <input type="radio" name="account-theme" value="${escapeHtml(theme.id)}" ${theme.id === selectedTheme ? "checked" : ""}>
      <span class="account-theme-preview" aria-hidden="true">
        ${theme.colors.map(color => `<i style="--theme-swatch: ${escapeHtml(color)}"></i>`).join("")}
      </span>
      <span>
        <strong>${escapeHtml(theme.name)}</strong>
        <small>${escapeHtml(theme.description)}</small>
      </span>
    </label>
  `).join("");

  container.querySelectorAll('input[name="account-theme"]').forEach(input => {
    input.addEventListener("change", () => {
      if (input.checked) applyAccountTheme(input.value);
    });
  });
}

function populateAccountModal() {
  const user = currentAuthSession?.user;
  if (!user) {
    const currentTheme = localStorage.getItem("nihongo_account_theme") || "paper";
    renderAccountThemeOptions(currentTheme);
    return;
  }
  currentAccountProfile = getAccountProfile(user);

  const displayNameInput = document.getElementById("account-display-name");
  const emailInput = document.getElementById("account-email");
  const emailNotificationsInput = document.getElementById("account-email-notifications");
  const projectAnalyticsInput = document.getElementById("account-project-analytics");
  const deleteEmailHint = document.getElementById("account-delete-email-hint");
  const deleteConfirmInput = document.getElementById("account-delete-confirm");

  if (displayNameInput) displayNameInput.value = currentAccountProfile.displayName;
  if (emailInput) emailInput.value = user.email || "";
  if (emailNotificationsInput) emailNotificationsInput.checked = currentAccountProfile.emailNotifications;
  if (projectAnalyticsInput) projectAnalyticsInput.checked = currentAccountProfile.allowProjectAnalytics;
  if (deleteEmailHint) deleteEmailHint.textContent = user.email || "";
  if (deleteConfirmInput) {
    deleteConfirmInput.value = "";
    deleteConfirmInput.placeholder = user.email || "email@example.com";
  }

  setAccountAvatar(
    document.getElementById("account-avatar-preview-image"),
    document.getElementById("account-avatar-preview-fallback"),
    currentAccountProfile.avatarUrl,
    currentAccountProfile.displayName
  );
  renderAccountThemeOptions(currentAccountProfile.theme);
  ["account-profile-message", "account-password-message", "account-delete-message", "account-settings-message"]
    .forEach(id => setAccountMessage(id));
}

function openAccountModal(panelName = "personal") {
  if (!currentAuthSession?.user && panelName !== "settings") {
    openAuthModal("login");
    return;
  }
  populateAccountModal();
  setAccountPanel(panelName);
  setAppUserMenuOpen(false);
  const modal = document.getElementById("account-modal");
  lockPageScroll("account-modal-open");
  modal?.classList.add("active");
  window.setTimeout(() => modal?.querySelector("[data-account-tab].active")?.focus(), 80);
}

function closeAccountModal() {
  document.getElementById("account-modal")?.classList.remove("active");
  unlockPageScroll("account-modal-open");
  if (currentAccountProfile) applyAccountTheme(currentAccountProfile.theme);
}

function setupAccountCenterUI() {
  const modal = document.getElementById("account-modal");
  const closeButton = document.getElementById("close-account-modal-btn");

  document.querySelectorAll("[data-account-panel]").forEach(button => {
    button.addEventListener("click", () => openAccountModal(button.dataset.accountPanel));
  });
  document.querySelectorAll("[data-account-tab]").forEach(button => {
    button.addEventListener("click", () => setAccountPanel(button.dataset.accountTab));
  });

  closeButton?.addEventListener("click", closeAccountModal);
  modal?.addEventListener("pointerdown", event => {
    if (event.target === modal) closeAccountModal();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && modal?.classList.contains("active")) {
      closeAccountModal();
    }
  });

  document.getElementById("account-profile-form")?.addEventListener("submit", async event => {
    event.preventDefault();
    const button = event.submitter;
    const displayName = document.getElementById("account-display-name")?.value || "";
    setAccountMessage("account-profile-message", "Đang lưu...");
    if (button) button.disabled = true;

    try {
      const user = await updateAccountProfile({ displayName });
      if (user && currentAuthSession) currentAuthSession.user = user;
      updateAuthShell(user || currentAuthSession?.user);
      populateAccountModal();
      setAccountMessage("account-profile-message", "Đã lưu tên hiển thị.", "success");
    } catch (error) {
      setAccountMessage(
        "account-profile-message",
        getFriendlyAccountError(error, "Chưa lưu được thông tin."),
        "error"
      );
    } finally {
      if (button) button.disabled = false;
    }
  });

  document.getElementById("account-avatar-input")?.addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file || !currentAuthSession?.user) return;
    setAccountMessage("account-profile-message", "Đang tối ưu và tải ảnh lên...");
    event.target.disabled = true;

    try {
      const result = await uploadAccountAvatar(currentAuthSession.user, file);
      if (result.user && currentAuthSession) currentAuthSession.user = result.user;
      updateAuthShell(result.user || currentAuthSession.user);
      populateAccountModal();
      setAccountMessage("account-profile-message", "Đã cập nhật ảnh đại diện.", "success");
    } catch (error) {
      setAccountMessage(
        "account-profile-message",
        getFriendlyAccountError(error, "Chưa đổi được ảnh đại diện."),
        "error"
      );
    } finally {
      event.target.disabled = false;
      event.target.value = "";
    }
  });

  document.getElementById("remove-account-avatar-btn")?.addEventListener("click", async event => {
    if (!currentAuthSession?.user) return;
    event.currentTarget.disabled = true;
    setAccountMessage("account-profile-message", "Đang gỡ ảnh...");

    try {
      const user = await removeAccountAvatar(currentAuthSession.user);
      if (user && currentAuthSession) currentAuthSession.user = user;
      updateAuthShell(user || currentAuthSession.user);
      populateAccountModal();
      setAccountMessage("account-profile-message", "Đã gỡ ảnh đại diện.", "success");
    } catch (error) {
      setAccountMessage(
        "account-profile-message",
        getFriendlyAccountError(error, "Chưa gỡ được ảnh đại diện."),
        "error"
      );
    } finally {
      event.currentTarget.disabled = false;
    }
  });

  document.getElementById("account-password-form")?.addEventListener("submit", async event => {
    event.preventDefault();
    const button = event.submitter;
    const password = document.getElementById("account-new-password")?.value || "";
    const confirmPassword = document.getElementById("account-confirm-password")?.value || "";

    if (password.length < 8) {
      setAccountMessage("account-password-message", "Mật khẩu cần có ít nhất 8 ký tự.", "error");
      return;
    }
    if (password !== confirmPassword) {
      setAccountMessage("account-password-message", "Hai mật khẩu chưa khớp.", "error");
      return;
    }

    if (button) button.disabled = true;
    setAccountMessage("account-password-message", "Đang đổi mật khẩu...");
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      event.currentTarget.reset();
      setAccountMessage("account-password-message", "Đổi mật khẩu thành công.", "success");
    } catch (error) {
      setAccountMessage(
        "account-password-message",
        getFriendlyAccountError(error, "Chưa đổi được mật khẩu."),
        "error"
      );
    } finally {
      if (button) button.disabled = false;
    }
  });

  document.getElementById("account-settings-form")?.addEventListener("submit", async event => {
    event.preventDefault();
    const button = event.submitter;
    const selectedTheme = document.querySelector('input[name="account-theme"]:checked')?.value || "paper";
    const emailNotifications = document.getElementById("account-email-notifications")?.checked === true;
    const allowProjectAnalytics = document.getElementById("account-project-analytics")?.checked === true;

    if (button) button.disabled = true;
    setAccountMessage("account-settings-message", "Đang lưu...");

    if (!currentAuthSession?.user) {
      applyAccountTheme(selectedTheme);
      setAccountMessage("account-settings-message", "Đã lưu cài đặt giao diện.", "success");
      if (button) button.disabled = false;
      return;
    }

    try {
      const user = await updateAccountProfile({
        theme: selectedTheme,
        emailNotifications,
        allowProjectAnalytics
      });
      if (user && currentAuthSession) currentAuthSession.user = user;
      updateAuthShell(user || currentAuthSession?.user);
      populateAccountModal();
      setAccountPanel("settings");
      setAccountMessage("account-settings-message", "Đã lưu cài đặt.", "success");
    } catch (error) {
      setAccountMessage(
        "account-settings-message",
        getFriendlyAccountError(error, "Chưa lưu được cài đặt."),
        "error"
      );
    } finally {
      if (button) button.disabled = false;
    }
  });

  document.getElementById("account-delete-form")?.addEventListener("submit", async event => {
    event.preventDefault();
    const confirmation = document.getElementById("account-delete-confirm")?.value.trim().toLowerCase();
    const accountEmail = currentAuthSession?.user?.email?.trim().toLowerCase() || "";
    if (!accountEmail || confirmation !== accountEmail) {
      setAccountMessage("account-delete-message", "Email xác nhận chưa đúng.", "error");
      return;
    }

    const shouldDelete = window.confirm(
      "Xóa vĩnh viễn tài khoản cùng toàn bộ dự án và tiến độ trên cloud?"
    );
    if (!shouldDelete) return;

    const button = event.submitter;
    const userId = currentAuthSession?.user?.id;
    if (button) button.disabled = true;
    setAccountMessage("account-delete-message", "Đang xóa tài khoản...");

    try {
      await deleteOwnAccount();
      clearCurrentUserLocalData(userId);
      clearLearningGoalsForUser(userId);
      localStorage.removeItem("nihongo_account_theme");
      applyAccountTheme("paper");
      await supabase.auth.signOut({ scope: "local" });
      window.location.reload();
    } catch (error) {
      setAccountMessage(
        "account-delete-message",
        getFriendlyAccountError(error, "Chưa xóa được tài khoản."),
        "error"
      );
      if (button) button.disabled = false;
    }
  });
}

function updateOverdueReviewSelectionUI() {
  const selectedCount = overdueReviewCheckedIds.size;
  const totalCount = overdueReviewItems.length;
  const countElement = document.getElementById("review-reminder-selected-count");
  const selectAll = document.getElementById("review-reminder-select-all");
  const startButton = document.getElementById("review-reminder-start-btn");

  if (countElement) countElement.textContent = `${selectedCount}/${totalCount} từ được chọn`;
  if (selectAll) {
    selectAll.checked = totalCount > 0 && selectedCount === totalCount;
    selectAll.indeterminate = selectedCount > 0 && selectedCount < totalCount;
  }
  if (startButton) {
    startButton.disabled = selectedCount === 0;
    startButton.textContent = selectedCount > 0 ? `Kiểm tra ${selectedCount} từ` : "Chọn từ để kiểm tra";
  }
}

function renderOverdueReviewReminder() {
  const list = document.getElementById("review-reminder-list");
  const summary = document.getElementById("review-reminder-summary");
  if (!list || !summary) return;

  summary.textContent = `${overdueReviewItems.length} từ đã quá hạn ôn tập.`;
  list.innerHTML = overdueReviewItems.map(vocab => {
    const masteryScore = Math.max(0, Math.min(100, Math.round(Number(vocab.masteryScore) || 0)));
    const scoreTone = masteryScore >= 70 ? "good" : masteryScore >= 40 ? "warning" : "danger";
    const overdueText = formatSmartRelativeTime(vocab.nextReviewAt);
    return `
      <label class="review-reminder-row">
        <input type="checkbox" data-review-reminder-id="${escapeHtml(vocab.id)}" checked>
        <span class="review-reminder-meaning">${escapeHtml(vocab.meaning || "Chưa có nghĩa")}</span>
        <span class="review-reminder-meta">
          <span class="review-reminder-overdue">${escapeHtml(overdueText)}</span>
          <span class="review-reminder-score ${scoreTone}">Điểm ${masteryScore}</span>
        </span>
      </label>
    `;
  }).join("");
  updateOverdueReviewSelectionUI();
}

function closeOverdueReviewReminder() {
  document.getElementById("review-reminder-modal")?.classList.remove("active");
  unlockPageScroll("review-reminder-open");
}

function checkOverdueReviewOnReload() {
  if (hasCheckedReloadReview || (!currentAuthSession?.user && !isLocalMode())) return;
  hasCheckedReloadReview = true;
  overdueReviewItems = getReviewDueVocab(1000, "overdue");
  if (overdueReviewItems.length === 0) return;

  overdueReviewCheckedIds = new Set(overdueReviewItems.map(vocab => vocab.id));
  renderOverdueReviewReminder();
  lockPageScroll("review-reminder-open");
  const modal = document.getElementById("review-reminder-modal");
  modal?.classList.add("active");
  window.setTimeout(() => document.getElementById("review-reminder-start-btn")?.focus(), 100);
}

function setupReloadReviewReminder() {
  const modal = document.getElementById("review-reminder-modal");
  const closeButtons = [
    document.getElementById("close-review-reminder-btn"),
    document.getElementById("review-reminder-later-btn")
  ];
  closeButtons.forEach(button => button?.addEventListener("click", closeOverdueReviewReminder));

  modal?.addEventListener("pointerdown", event => {
    if (event.target === modal) closeOverdueReviewReminder();
  });

  document.getElementById("review-reminder-select-all")?.addEventListener("change", event => {
    overdueReviewCheckedIds = event.target.checked
      ? new Set(overdueReviewItems.map(vocab => vocab.id))
      : new Set();
    document.querySelectorAll("[data-review-reminder-id]").forEach(input => {
      input.checked = event.target.checked;
    });
    updateOverdueReviewSelectionUI();
  });

  document.getElementById("review-reminder-list")?.addEventListener("change", event => {
    const vocabId = event.target?.dataset?.reviewReminderId;
    if (!vocabId) return;
    if (event.target.checked) overdueReviewCheckedIds.add(vocabId);
    else overdueReviewCheckedIds.delete(vocabId);
    updateOverdueReviewSelectionUI();
  });

  document.getElementById("review-reminder-start-btn")?.addEventListener("click", () => {
    const selectedIds = overdueReviewItems
      .filter(vocab => overdueReviewCheckedIds.has(vocab.id))
      .map(vocab => vocab.id);
    if (selectedIds.length === 0) return;
    closeOverdueReviewReminder();
    startQuizWithVocabIds(selectedIds, "", true, true);
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && modal?.classList.contains("active")) {
      closeOverdueReviewReminder();
    }
  });
}

function setupDesktopReviewEvents() {
  window.addEventListener("nihongo:desktop-review-requested", () => {
    if (!currentAuthSession?.user && !isLocalMode()) return;

    overdueReviewItems = getReviewDueVocab(1000, "overdue");
    if (overdueReviewItems.length === 0) {
      switchView("smart-review-view");
      renderSmartReviewView();
      return;
    }

    overdueReviewCheckedIds = new Set(overdueReviewItems.map(vocab => vocab.id));
    renderOverdueReviewReminder();
    lockPageScroll("review-reminder-open");
    document.getElementById("review-reminder-modal")?.classList.add("active");
    window.setTimeout(() => document.getElementById("review-reminder-start-btn")?.focus(), 100);
  });
}

function rerenderActiveViewAfterSync() {
  const activeView = localStorage.getItem("web_fcard_active_view") || "dashboard-view";
  if (activeView === "dashboard-view") {
    renderDashboard();
  } else if (activeView === "projects-view") {
    renderProjectList();
  } else if (activeView === "project-detail-view") {
    renderProjectDetail();
  } else if (activeView === "weak-vocab-view") {
    renderWeakVocabView();
  } else if (activeView === "smart-review-view") {
    renderSmartReviewView();
  } else if (activeView === "learning-goals-view") {
    renderLearningGoalsView();
  } else if (activeView === "quiz-setup-view") {
    setupQuizConfig();
  }
}

async function applyAuthSession(session, { restore = false } = {}) {
  if (isPasswordRecoveryMode) {
    currentAuthSession = session || currentAuthSession;
    enterPasswordRecoveryMode(currentAuthSession);
    return;
  }

  currentAuthSession = session || null;
  attendanceSession = currentAuthSession;
  setCloudUser(currentAuthSession?.user || null);

  if (currentAuthSession?.user) {
    setAttendanceUser(currentAuthSession.user);
    updateAuthShell(currentAuthSession.user);
  } else if (isLocalMode()) {
    setAttendanceUser({ id: "local-user", email: "local@device" });
    updateAuthShell(null);
  } else {
    setAttendanceUser(null);
    updateAuthShell(null);
    closeOverdueReviewReminder();
    hasCheckedReloadReview = false;
    hasRestoredAfterAuth = false;
    setAuthMode("login");
    return;
  }

  const shouldCheckOverdueAfterSync = !hasRestoredAfterAuth;

  // Khôi phục ngay lập tức view mục tiêu trước khi chờ các tác vụ đồng bộ đám mây
  if (restore || !hasRestoredAfterAuth) {
    restoreActiveView();
    hasRestoredAfterAuth = true;
  } else {
    rerenderActiveViewAfterSync();
  }

  if (currentAuthSession?.user) {
    const syncRes = await fetchAndSyncFromSupabase({ manual: false });
    await syncLearningGoalsFromCloud();
    if (syncRes?.changed) {
      rerenderActiveViewAfterSync();
    }
  } else {
    updateSyncStatusForLocal();
  }

  if (shouldCheckOverdueAfterSync) {
    window.setTimeout(checkOverdueReviewOnReload, 250);
  }
}

async function setupAppAuth() {
  try {
    const authUrlError = getAuthUrlError();
    if (authUrlError) {
      clearPendingPasswordRecovery();
      window.history.replaceState({}, document.title, getAuthRedirectUrl());
      updateAuthShell(null);
      if (isExpiredAuthLinkError(authUrlError)) {
        setAuthMode("reset");
        setAuthMessage("reset", "Link khôi phục đã hết hạn hoặc đã được dùng. Gửi lại email reset mới nhé.", "error");
      } else {
        setAuthMode("login");
        setAuthMessage("login", authUrlError.description || "Link đăng nhập không hợp lệ. Thử lại giúp mình nhé.", "error");
      }
      return;
    }

    if (isPasswordRecoveryUrl()) {
      try {
        const recoverySession = await getPasswordRecoverySessionFromUrl();
        if (recoverySession) {
          enterPasswordRecoveryMode(recoverySession);
        } else {
          updateAuthShell(null);
          setAuthMode("reset");
          setAuthMessage("reset", "Link khôi phục chưa tạo được phiên đổi mật khẩu. Gửi lại email reset giúp mình nhé.", "error");
        }
      } catch (error) {
        console.error("Không xử lý được link khôi phục:", error);
        updateAuthShell(null);
        setAuthMode("reset");
        setAuthMessage("reset", "Link khôi phục hết hạn hoặc không hợp lệ. Gửi lại email reset giúp mình nhé.", "error");
      }
    } else {
      const { data } = await supabase.auth.getSession();
      await applyAuthSession(data?.session || null, { restore: true });
    }

    supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        enterPasswordRecoveryMode(session || currentAuthSession);
        return;
      }
      if (event === "TOKEN_REFRESHED") {
        currentAuthSession = session;
        return;
      }
      // Khi người dùng chuyển tab / đổi app và quay lại, session không đổi: đồng bộ ngầm
      if (session?.user?.id && session.user.id === currentAuthSession?.user?.id && hasRestoredAfterAuth) {
        currentAuthSession = session;
        fetchAndSyncFromSupabase({ manual: false }).then(res => {
          if (res?.changed) {
            rerenderActiveViewAfterSync();
          }
        }).catch(console.error);
        return;
      }

      applyAuthSession(session || null, {
        restore: !hasRestoredAfterAuth
      }).catch(error => {
        console.error("Lỗi cập nhật phiên đăng nhập:", error);
        setAuthMessage("login", "Phiên đăng nhập có lỗi. Thử tải lại trang giúp mình nhé.", "error");
      });
    });
  } catch (error) {
    console.warn("Không kết nối được Supabase Auth (hoặc đang offline):", error);
    setCloudUser(null);
    if (isLocalMode()) {
      setAttendanceUser({ id: "local-user", email: "local@device" });
      updateAuthShell(null);
      if (!hasRestoredAfterAuth) {
        restoreActiveView();
        hasRestoredAfterAuth = true;
      }
    } else {
      setAttendanceUser(null);
      updateAuthShell(null);
      setAuthMessage("login", "Chưa kết nối được Supabase Auth. Bạn có thể chọn 'Dùng ngay chế độ Local' để học offline.", "error");
    }
  }
}

let syncToastTimeoutId = null;

export function triggerSyncToast(icon, text, statusType, duration = 2000) {
  const toastEl = document.getElementById("cloud-sync-status");
  if (!toastEl) return;

  const iconEl = toastEl.querySelector(".sync-icon");
  const textEl = toastEl.querySelector(".sync-text");

  if (syncToastTimeoutId) {
    clearTimeout(syncToastTimeoutId);
    syncToastTimeoutId = null;
  }

  if (iconEl) iconEl.textContent = icon;
  if (textEl) textEl.textContent = text;

  // Cập nhật class trạng thái
  toastEl.className = `sync-status sync-toast status-${statusType}`;

  // Force reflow để trigger hiệu ứng animation mượt mà
  void toastEl.offsetWidth;

  // Kích hoạt trượt hiển thị từ bên phải sang
  toastEl.classList.add("is-visible");

  // Tự động ẩn đi sau thời gian chỉ định (khoảng 2s)
  syncToastTimeoutId = setTimeout(() => {
    toastEl.classList.remove("is-visible");
    syncToastTimeoutId = null;
  }, duration);
}

function updateSyncStatusForLocal() {
  const syncStatusEl = document.getElementById("cloud-sync-status");
  if (!syncStatusEl) return;
  const iconEl = syncStatusEl.querySelector(".sync-icon");
  const textEl = syncStatusEl.querySelector(".sync-text");
  if (iconEl) iconEl.textContent = "💻";
  if (textEl) textEl.textContent = "Chế độ Local";
  syncStatusEl.title = "Đang chạy chế độ Local offline. Bấm để đăng nhập đồng bộ dữ liệu.";
}

function setupCloudSyncUI() {
  const syncStatusEl = document.getElementById("cloud-sync-status");
  if (!syncStatusEl) return;

  syncStatusEl.addEventListener("click", () => {
    if (!currentAuthSession?.user) {
      openAuthModal("login");
    } else {
      fetchAndSyncFromSupabase({ manual: true }).catch(console.error);
    }
  });

  // Tạm dừng ẩn toast khi người dùng hover vào
  syncStatusEl.addEventListener("mouseenter", () => {
    if (syncToastTimeoutId) {
      clearTimeout(syncToastTimeoutId);
      syncToastTimeoutId = null;
    }
  });
  syncStatusEl.addEventListener("mouseleave", () => {
    if (syncStatusEl.classList.contains("is-visible") && !syncToastTimeoutId) {
      syncToastTimeoutId = setTimeout(() => {
        syncStatusEl.classList.remove("is-visible");
        syncToastTimeoutId = null;
      }, 1500);
    }
  });

  setOnSyncStateChange((state, options = {}) => {
    const notify = options?.notify !== false;
    if (!notify) return;

    if (state === "syncing") {
      triggerSyncToast("🔄", "Đang đồng bộ...", "syncing", 2000);
    } else if (state === "synced") {
      triggerSyncToast("☁️", options?.message || "Đã đồng bộ", "synced", 2000);
    } else if (state === "error") {
      triggerSyncToast("⚠️", "Lỗi đồng bộ", "error", 2500);
    } else if (state === "auth") {
      if (!isLocalMode() && currentAuthSession?.user) {
        triggerSyncToast("🔒", "Cần đăng nhập", "error", 2500);
      }
    }
  });
}

async function setupAttendanceAuth() {
  try {
    const { data } = await supabase.auth.getSession();
    attendanceSession = data?.session || null;
    if (attendanceSession?.user) {
      setAttendanceUser(attendanceSession.user);
    } else if (isLocalMode()) {
      setAttendanceUser({ id: "local-user", email: "local@device" });
    } else {
      setAttendanceUser(null);
    }
    if (document.getElementById("attendance-view")?.classList.contains("active")) {
      renderAttendanceView();
    }

    supabase.auth.onAuthStateChange((_event, session) => {
      attendanceSession = session || null;
      if (attendanceSession?.user) {
        setAttendanceUser(attendanceSession.user);
      } else if (isLocalMode()) {
        setAttendanceUser({ id: "local-user", email: "local@device" });
      } else {
        setAttendanceUser(null);
      }
      if (document.getElementById("attendance-view")?.classList.contains("active")) {
        renderAttendanceView();
      }
    });
  } catch (e) {
    console.warn("Không thể kiểm tra trạng thái đăng nhập Supabase:", e);
    attendanceSession = null;
    if (isLocalMode()) {
      setAttendanceUser({ id: "local-user", email: "local@device" });
    } else {
      setAttendanceUser(null);
    }
  }

  window.addEventListener("attendance:updated", () => {
    if (document.getElementById("attendance-view")?.classList.contains("active")) {
      renderAttendanceView();
    }
  });
}

// 1. Quản lý Điều hướng (Navigation)
function setupNavigation() {
  const navTargets = document.querySelectorAll(".nav-btn[data-target], .nav-dropdown-item[data-target]");
  navTargets.forEach(btn => {
    btn.addEventListener("click", () => {
      const targetView = btn.getAttribute("data-target");
      if (targetView) {
        // Đóng dropdown nếu đang mở
        document.querySelectorAll(".nav-dropdown.is-open").forEach(d => d.classList.remove("is-open"));
        const extraTab = btn.getAttribute("data-explore-tab");
        if (extraTab) window.__targetExploreTab = extraTab;
        switchView(targetView, { updateUrl: true, extraTab: extraTab || null });
      }
    });
  });

  // Hỗ trợ click toggle cho các dropdown trên mobile/touch
  document.querySelectorAll(".nav-dropdown-trigger").forEach(trigger => {
    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      const parent = trigger.closest(".nav-dropdown");
      const wasOpen = parent?.classList.contains("is-open");
      document.querySelectorAll(".nav-dropdown.is-open").forEach(d => d.classList.remove("is-open"));
      if (!wasOpen && parent) {
        parent.classList.add("is-open");
      }
    });
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".nav-dropdown")) {
      document.querySelectorAll(".nav-dropdown.is-open").forEach(d => d.classList.remove("is-open"));
    }
  });

  const stealthNavBtn = document.getElementById("open-stealth-widget-btn");
  if (stealthNavBtn) {
    stealthNavBtn.addEventListener("click", () => {
      switchView("quiz-setup-view");
      const stealthBtn = document.getElementById("start-stealth-quiz-btn");
      if (stealthBtn) {
        stealthBtn.scrollIntoView({ behavior: "smooth", block: "center" });
        stealthBtn.classList.add("highlight-pulse");
        setTimeout(() => stealthBtn.classList.remove("highlight-pulse"), 2500);
      }
    });
  }

  // Lắng nghe sự kiện Back/Forward của trình duyệt để điều hướng view chuẩn SPA
  if (typeof window !== "undefined") {
    window.addEventListener("popstate", () => restoreActiveView());
    window.addEventListener("hashchange", () => restoreActiveView());
  }

  setupLogoMorphTransition();
}

export function setupDashboardActions() {
  // Nút Luyện tập ngay ở hero banner
  const resumeBtn = document.getElementById("dash-quick-resume-btn");
  if (resumeBtn) {
    resumeBtn.onclick = () => {
      const dueVocab = getReviewDueVocab(30, "due");
      if (dueVocab.length > 0) {
        startQuizWithVocabIds(dueVocab.map(v => v.id), `Bắt đầu ôn tập ${dueVocab.length} từ đến hạn.`, false, true);
        return;
      }
      const projects = getProjects();
      if (projects.length > 0 && projects.some(p => p.vocab.length > 0)) {
        switchView("quiz-setup-view");
      } else {
        switchView("projects-view");
      }
    };
  }

  // Nút Học ngữ pháp N5
  const grammarBtn = document.getElementById("dash-goto-grammar-btn");
  if (grammarBtn) grammarBtn.onclick = () => switchView("grammar-view");

  // Nút Góc Game
  const gamesBtn = document.getElementById("dash-goto-games-btn");
  if (gamesBtn) gamesBtn.onclick = () => switchView("game-center-view");

  // Streak hero badge -> Điểm danh
  const heroStreak = document.getElementById("dash-hero-streak-badge");
  if (heroStreak) heroStreak.onclick = () => switchView("attendance-view");

  // Bento stat cards clicks
  const cardProjects = document.getElementById("dash-stat-card-projects");
  if (cardProjects) cardProjects.onclick = () => switchView("projects-view");

  const cardWords = document.getElementById("dash-stat-card-words");
  if (cardWords) cardWords.onclick = () => switchView("projects-view");

  const cardAccuracy = document.getElementById("dash-stat-card-accuracy");
  if (cardAccuracy) cardAccuracy.onclick = () => switchView("smart-review-view");

  const cardStreak = document.getElementById("dash-stat-card-streak");
  if (cardStreak) cardStreak.onclick = () => switchView("attendance-view");

  // Feature Hub cards
  const featGrammar = document.getElementById("dash-feature-grammar");
  if (featGrammar) featGrammar.onclick = () => switchView("grammar-view");

  const featGames = document.getElementById("dash-feature-games");
  if (featGames) featGames.onclick = () => switchView("game-center-view");

  const featGoals = document.getElementById("dash-feature-goals");
  if (featGoals) featGoals.onclick = () => switchView("learning-goals-view");

  const featJlpt = document.getElementById("dash-feature-jlpt");
  if (featJlpt) featJlpt.onclick = () => switchView("jlpt-exam-view");
}

let logoMorphIntervalId = null;
let currentLogoMode = "text"; // "text" | "image"

export function toggleLogoMode(targetMode = null) {
  const textVariant = document.getElementById("logo-variant-text");
  const imageVariant = document.getElementById("logo-variant-image");
  if (!textVariant || !imageVariant) return;

  const nextMode = targetMode || (currentLogoMode === "text" ? "image" : "text");
  if (nextMode === currentLogoMode) return;

  currentLogoMode = nextMode;

  if (nextMode === "image") {
    imageVariant.style.display = "";
    // 1. Text trượt và lật lên trên
    textVariant.classList.remove("is-active", "is-hidden-bottom");
    textVariant.classList.add("is-hidden-top");

    // 2. Image trượt và lật từ dưới lên vị trí chính
    imageVariant.classList.remove("is-hidden-bottom", "is-hidden-top");
    imageVariant.classList.add("is-active");

    // 3. Sau khi hoàn thành hoạt ảnh, đưa text xuống đáy để sẵn sàng cho lần lật tiếp theo
    setTimeout(() => {
      if (currentLogoMode === "image") {
        textVariant.classList.remove("is-hidden-top");
        textVariant.classList.add("is-hidden-bottom");
      }
    }, 650);
  } else {
    // 1. Image trượt và lật lên trên
    imageVariant.classList.remove("is-active", "is-hidden-bottom");
    imageVariant.classList.add("is-hidden-top");

    // 2. Text trượt và lật từ dưới lên vị trí chính
    textVariant.classList.remove("is-hidden-bottom", "is-hidden-top");
    textVariant.classList.add("is-active");

    // 3. Sau khi hoàn thành hoạt ảnh, đưa image xuống đáy để sẵn sàng cho lần lật tiếp theo
    setTimeout(() => {
      if (currentLogoMode === "text") {
        imageVariant.classList.remove("is-hidden-top");
        imageVariant.classList.add("is-hidden-bottom");
        imageVariant.style.display = "none";
      }
    }, 650);
  }
}

export function setupLogoMorphTransition(intervalMs = 4500) {
  const logoBtn = document.getElementById("logo-btn");
  if (!logoBtn) return;

  // Dừng mọi interval tự động luân phiên (theo yêu cầu giữ dạng chữ cố định làm mặc định)
  if (logoMorphIntervalId) {
    clearInterval(logoMorphIntervalId);
    logoMorphIntervalId = null;
  }

  // Đảm bảo dạng chữ có icon 3D luôn là mặc định
  toggleLogoMode("text");

  // Khi click vào Logo: Luôn điều hướng người dùng về Trang chủ (Dashboard)
  logoBtn.addEventListener("click", (e) => {
    e.preventDefault();
    switchView("dashboard-view");
  });
}

// Bảng ánh xạ URL Routes sang View IDs phục vụ định tuyến và phân trang SPA
export const ROUTE_VIEW_MAP = {
  "/": "dashboard-view",
  "/dashboard": "dashboard-view",
  "/projects": "projects-view",
  "/grammar": "grammar-view",
  "/games": "game-center-view",
  "/quiz": "quiz-setup-view",
  "/kana": "kana-setup-view",
  "/jlpt": "jlpt-exam-view",
  "/attendance": "attendance-view",
  "/smart-review": "smart-review-view",
  "/goals": "learning-goals-view",
  "/spoken-notes": "spoken-notes-view",
  "/weak-vocab": "weak-vocab-view",
  "/dictionary": "dictionary-view",
  "/explore": "explore-view",
  "/omenihongo": "explore-view"
};

export const VIEW_ROUTE_MAP = {
  "dashboard-view": "/",
  "projects-view": "/projects",
  "project-detail-view": "/projects",
  "grammar-view": "/grammar",
  "game-center-view": "/games",
  "quiz-setup-view": "/quiz",
  "kana-setup-view": "/kana",
  "jlpt-exam-view": "/jlpt",
  "attendance-view": "/attendance",
  "smart-review-view": "/smart-review",
  "learning-goals-view": "/goals",
  "spoken-notes-view": "/spoken-notes",
  "weak-vocab-view": "/weak-vocab",
  "dictionary-view": "/dictionary",
  "explore-view": "/explore"
};

export function updateRouteUrl(viewId) {
  if (typeof window === "undefined" || !window.history || !window.location) return;
  let targetRoute = VIEW_ROUTE_MAP[viewId];
  if (targetRoute === undefined) return;
  if (viewId === "project-detail-view" && currentProjectId) {
    targetRoute += `?project=${encodeURIComponent(currentProjectId)}`;
  }

  const currentPath = window.location.pathname + (window.location.search || "");
  const currentHash = window.location.hash;

  if (currentHash && currentHash.startsWith("#/")) {
    const targetHash = targetRoute === "/" ? "#/" : `#${targetRoute}`;
    if (currentHash !== targetHash) {
      window.history.pushState({ viewId }, "", targetHash);
    }
  } else {
    if (currentPath !== targetRoute) {
      try {
        window.history.pushState({ viewId }, "", targetRoute);
      } catch (e) {
        window.location.hash = `#${targetRoute}`;
      }
    }
  }
}

export function restoreActiveView() {
  if (quizFocusMode?.active) {
    // Auth refreshes should not interrupt a running quiz at the same URL.
    if (window.location.href === quizFocusMode.url) return;
    if (!leaveFocusedQuiz()) {
      quizFocusMode.restoreLocation();
      return;
    }
  }
  let activeView = null;

  // 1. Kiểm tra Hash URL trước (ví dụ: #/grammar hoặc #/explore?room=xyz)
  if (typeof window !== "undefined" && window.location && window.location.hash) {
    const rawHash = window.location.hash.replace(/^#\/?/, "/").toLowerCase();
    const cleanHash = rawHash.split("?")[0].split("&")[0];
    if (ROUTE_VIEW_MAP[cleanHash]) {
      activeView = ROUTE_VIEW_MAP[cleanHash];
    }
  }

  // 2. Kiểm tra Pathname URL (ví dụ: /grammar hoặc /explore?room=xyz)
  if (!activeView && typeof window !== "undefined" && window.location && window.location.pathname) {
    const rawPath = (window.location.pathname.replace(/\/$/, "") || "/").toLowerCase();
    const cleanPath = rawPath.split("?")[0].split("&")[0];
    if (ROUTE_VIEW_MAP[cleanPath]) {
      activeView = ROUTE_VIEW_MAP[cleanPath];
    }
  }

  // 3. Fallback về localStorage hoặc dashboard
  if (!activeView) {
    activeView = localStorage.getItem("web_fcard_active_view") || "dashboard-view";
  }

  const location = typeof window !== "undefined" ? window.location : null;
  const routeSearch = location?.hash?.startsWith("#/")
    ? location.hash.split("?").slice(1).join("?")
    : location?.search || "";
  const routeProjectId = activeView === "projects-view"
    ? new URLSearchParams(routeSearch).get("project")
    : null;
  if (routeProjectId) activeView = "project-detail-view";
  const activeProjectId = routeProjectId || localStorage.getItem("web_fcard_active_project_id");

  // Đưa các màn hình thực hành động về màn hình cài đặt tương ứng để tránh rỗng dữ liệu
  if (activeView === "quiz-active-view" || activeView === "quiz-report-view") {
    activeView = "quiz-setup-view";
  } else if (activeView === "kana-practice-view") {
    activeView = "kana-setup-view";
  }

  if (activeView === "project-detail-view" && activeProjectId) {
    showProjectDetail(activeProjectId, { updateUrl: false });
  } else {
    switchView(activeView, { updateUrl: false });
  }
}

export function switchView(viewId, options = {}) {
  if (viewId !== "quiz-active-view" && !leaveFocusedQuiz()) return false;
  let updateUrl = true;
  let extraTab = null;

  if (typeof options === "boolean") {
    updateUrl = options;
  } else if (typeof options === "string") {
    extraTab = options;
  } else if (options && typeof options === "object") {
    if (options.updateUrl !== undefined) updateUrl = !!options.updateUrl;
    if (options.extraTab !== undefined) extraTab = options.extraTab;
    if (options.extraData !== undefined) extraTab = options.extraData;
  }

  // Luôn gỡ bỏ class view-explore-initial trên <html> ngay khi switchView được gọi
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.classList.remove("view-explore-initial");
  }

  // Dừng timer của quiz nếu đang chạy mà người dùng thoát ra ngoài
  if (viewId !== "quiz-active-view") {
    if (quizTimerInterval) clearInterval(quizTimerInterval);
    clearQuizAutoNext();
    sheetsStealth?.deactivate();
  }

  // Tắt camera và microphone phần cứng của OmeNihongo khi chuyển sang view khác
  if (viewId !== "explore-view") {
    try {
      stopOmeNihongoMedia();
    } catch (e) {}
  }

  // Cập nhật URL trên thanh địa chỉ trình duyệt
  if (updateUrl) {
    updateRouteUrl(viewId);
  }

  // Lưu trạng thái view hiện tại vào localStorage
  localStorage.setItem("web_fcard_active_view", viewId);
  if (viewId === "project-detail-view" && currentProjectId) {
    localStorage.setItem("web_fcard_active_project_id", currentProjectId);
  } else if (viewId !== "project-detail-view" && viewId !== "quiz-active-view" && viewId !== "quiz-report-view" && viewId !== "kana-practice-view") {
    localStorage.removeItem("web_fcard_active_project_id");
  }

  // Cập nhật trạng thái active trên các nút nav và mục dropdown con
  const navTargets = document.querySelectorAll(".nav-btn[data-target], .nav-dropdown-item[data-target]");
  navTargets.forEach(btn => {
    if (btn.getAttribute("data-target") === viewId) {
      btn.classList.add("active");
    } else {
      btn.classList.remove("active");
    }
  });

  // Highlight dropdown trigger cha tương ứng với nhóm view đang hiển thị
  document.querySelectorAll(".nav-dropdown").forEach(dropdown => {
    const trigger = dropdown.querySelector(".nav-dropdown-trigger");
    const group = dropdown.getAttribute("data-nav-group");
    let isGroupActive = false;

    if (group === "projects") {
      isGroupActive = viewId === "projects-view" || viewId === "project-detail-view" || viewId === "dictionary-view";
    } else if (group === "review") {
      isGroupActive = viewId === "smart-review-view" || viewId === "learning-goals-view" || viewId === "weak-vocab-view" || viewId === "attendance-view";
    } else if (group === "quiz") {
      isGroupActive = viewId === "quiz-setup-view" || viewId === "quiz-active-view" || viewId === "quiz-report-view" || viewId === "kana-setup-view" || viewId === "kana-practice-view";
    } else if (group === "learn") {
      isGroupActive = viewId === "grammar-view" || viewId === "spoken-notes-view" || viewId === "jlpt-exam-view";
    } else if (group === "explore") {
      isGroupActive = viewId === "explore-view";
    }

    if (trigger) {
      if (isGroupActive) {
        trigger.classList.add("active");
      } else {
        trigger.classList.remove("active");
      }
    }
  });

  // Ẩn tất cả các view, hiển thị view mục tiêu
  const views = document.querySelectorAll(".view-section");
  views.forEach(view => {
    if (view.id === viewId) {
      view.classList.add("active");
    } else {
      view.classList.remove("active");
    }
  });

  // Tải dữ liệu động tương ứng với view được hiển thị
  if (viewId === "dashboard-view") {
    renderDashboard();
  } else if (viewId === "projects-view") {
    renderProjectList();
  } else if (viewId === "weak-vocab-view") {
    renderWeakVocabView();
  } else if (viewId === "smart-review-view") {
    renderSmartReviewView();
  } else if (viewId === "learning-goals-view") {
    renderLearningGoalsView();
  } else if (viewId === "quiz-setup-view") {
    setupQuizConfig();
  } else if (viewId === "dictionary-view") {
    const input = document.getElementById("dict-search-input");
    if (input) {
      input.value = "";
      document.getElementById("dict-welcome-panel").style.display = "block";
      document.getElementById("dict-results-panel").style.display = "none";
      setTimeout(() => input.focus(), 150);
    }
  } else if (viewId === "kana-setup-view") {
    renderKanaSetup();
  } else if (viewId === "grammar-view") {
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.add("view-grammar-active");
    }
    renderGrammarView();
  } else if (viewId === "spoken-notes-view") {
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.remove("view-grammar-active");
    }
    renderSpokenNotesList();
  } else if (viewId === "jlpt-exam-view") {
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.remove("view-grammar-active");
    }
    renderJlptExamView();
  } else if (viewId === "game-center-view") {
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.remove("view-grammar-active");
    }
    renderGameCenterView();
  } else if (viewId === "attendance-view") {
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.remove("view-grammar-active");
    }
    renderAttendanceView();
  } else if (viewId === "explore-view") {
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.remove("view-grammar-active");
    }
    const targetTab = (typeof extraTab === "string" ? extraTab : null) || window.__targetExploreTab || "omenihongo";
    setupOmeNihongoUI(targetTab);
  } else {
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.remove("view-grammar-active");
    }
  }
}

// 2. Render Dashboard (Bảng điều khiển chính)
function renderDashboard() {
  const projects = getProjects();
  let totalWords = 0;
  let totalCorrect = 0;
  let totalWrong = 0;

  projects.forEach(p => {
    totalWords += p.vocab.length;
    p.vocab.forEach(v => {
      totalCorrect += v.correctCount || 0;
      totalWrong += v.wrongCount || 0;
    });
  });

  // Hiển thị số liệu thống kê
  const pCountEl = document.getElementById("stat-projects-count");
  if (pCountEl) pCountEl.textContent = projects.length;

  const wCountEl = document.getElementById("stat-words-count");
  if (wCountEl) wCountEl.textContent = totalWords;

  const totalTests = totalCorrect + totalWrong;
  const accuracy = totalTests > 0 ? Math.round((totalCorrect / totalTests) * 100) : 0;
  const accEl = document.getElementById("stat-accuracy");
  if (accEl) accEl.textContent = accuracy + "%";

  // Thêm hiển thị Báo cáo học tập, Sơ đồ trực quan, Streak và XP trên Dashboard
  try {
    const attStats = getAttendanceStats();
    const streakCount = attStats ? (attStats.streak || 0) : 0;
    const xpCount = attStats ? (attStats.xp || 0) : 0;
    
    // 1. Tính toán ngày tham gia & ngày thực học
    let joinDateStr = localStorage.getItem("web_fcard_join_date");
    if (!joinDateStr) {
      const dayKeys = Object.keys(attStats?.days || {}).sort();
      joinDateStr = dayKeys[0] || attStats?.todayKey || new Date().toISOString().slice(0, 10);
      localStorage.setItem("web_fcard_join_date", joinDateStr);
    }
    const joinDate = new Date(joinDateStr);
    const now = new Date(attStats?.todayKey || new Date());
    const daysJoined = Math.max(1, Math.round((now - joinDate) / (1000 * 60 * 60 * 24)) + 1);

    const activeStudyDays = Object.values(attStats?.days || {}).filter(d => (d.words || 0) > 0).length || (streakCount > 0 ? 1 : 0);
    const consistencyPct = Math.min(100, Math.round((activeStudyDays / daysJoined) * 100));

    // Cập nhật DOM các chỉ số báo cáo
    const joinedEl = document.getElementById("dash-joined-days");
    if (joinedEl) joinedEl.textContent = `${daysJoined} ngày`;

    const studyDaysEl = document.getElementById("dash-study-days");
    if (studyDaysEl) studyDaysEl.textContent = `${activeStudyDays} ngày`;

    const consistencyEl = document.getElementById("dash-consistency-pct");
    if (consistencyEl) consistencyEl.textContent = `${consistencyPct}%`;

    // 2. Render Biểu đồ Hoạt động 7 ngày gần nhất
    const recent7 = getRecentAttendanceDays(attStats, 7);
    const weeklyWords = recent7.reduce((sum, d) => sum + (d.data?.words || 0), 0);
    const weekWordsEl = document.getElementById("dash-week-words");
    if (weekWordsEl) weekWordsEl.textContent = `${weeklyWords} từ`;

    const maxWordsInWeek = Math.max(15, ...recent7.map(d => d.data?.words || 0));
    const chartContainer = document.getElementById("dash-weekly-chart");
    if (chartContainer) {
      const dayNames = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
      chartContainer.innerHTML = recent7.map(d => {
        const words = d.data?.words || 0;
        const heightPct = Math.min(100, Math.max(6, Math.round((words / maxWordsInWeek) * 100)));
        const dateObj = new Date(d.key + "T00:00:00");
        const dayLabel = dayNames[dateObj.getDay()] || d.label.slice(0, 2);
        const isTodayClass = d.isToday ? "is-today" : "";
        const flameTag = (d.isToday && words > 0) ? "🔥" : "";

        return `
          <div class="bar-col ${isTodayClass}" title="${d.key}: ${words} từ đã rèn luyện">
            <span class="bar-val">${words > 0 ? words : ""}</span>
            <div class="bar-track">
              <div class="bar-fill" style="height: ${heightPct}%;"></div>
            </div>
            <span class="bar-label">${dayLabel}${flameTag}</span>
          </div>
        `;
      }).join("");
    }

    // 3. Render Phân bổ Trí nhớ (FSRS Mastery Breakdown) & Tiến độ N5
    let masteredCount = 0;   // >= 80%
    let reviewingCount = 0;  // 40% - 79%
    let learningCount = 0;   // 1% - 39% hoặc chưa test
    let weakCount = 0;       // sai nhiều / yếu

    projects.forEach(p => {
      p.vocab.forEach(v => {
        const score = v.masteryScore || 0;
        if ((v.wrongCount || 0) > (v.correctCount || 0) && (v.wrongCount || 0) > 0) {
          weakCount++;
        } else if (score >= 80) {
          masteredCount++;
        } else if (score >= 40) {
          reviewingCount++;
        } else {
          learningCount++;
        }
      });
    });

    const mPct = totalWords > 0 ? Math.round((masteredCount / totalWords) * 100) : 0;
    const rPct = totalWords > 0 ? Math.round((reviewingCount / totalWords) * 100) : 0;
    const lPct = totalWords > 0 ? Math.round((learningCount / totalWords) * 100) : 0;
    const wPct = totalWords > 0 ? Math.round((weakCount / totalWords) * 100) : 0;

    const segM = document.getElementById("seg-mastered");
    if (segM) segM.style.width = `${mPct}%`;
    const segR = document.getElementById("seg-reviewing");
    if (segR) segR.style.width = `${rPct}%`;
    const segL = document.getElementById("seg-learning");
    if (segL) segL.style.width = `${lPct}%`;
    const segW = document.getElementById("seg-weak");
    if (segW) segW.style.width = `${wPct}%`;

    const memM = document.getElementById("mem-val-mastered");
    if (memM) memM.textContent = `${masteredCount} từ (${mPct}%)`;
    const memR = document.getElementById("mem-val-reviewing");
    if (memR) memR.textContent = `${reviewingCount} từ (${rPct}%)`;
    const memL = document.getElementById("mem-val-learning");
    if (memL) memL.textContent = `${learningCount} từ (${lPct}%)`;
    const memW = document.getElementById("mem-val-weak");
    if (memW) memW.textContent = `${weakCount} từ (${wPct}%)`;

    // Tiến độ N5 Minna (Mục tiêu chuẩn 100 từ N5 đầu tiên)
    const n5Target = 100;
    const n5Learned = Math.min(masteredCount, n5Target);
    const n5Pct = Math.round((n5Learned / n5Target) * 100);
    const n5TextEl = document.getElementById("dash-n5-progress-text");
    if (n5TextEl) n5TextEl.textContent = `${n5Learned} / ${n5Target} từ thành thạo (${n5Pct}%)`;
    const n5FillEl = document.getElementById("dash-n5-progress-fill");
    if (n5FillEl) n5FillEl.style.width = `${n5Pct}%`;

    // Streak & XP
    const heroStreakEl = document.getElementById("dash-streak-count");
    if (heroStreakEl) heroStreakEl.textContent = streakCount;

    const heroXpEl = document.getElementById("dash-xp-count");
    if (heroXpEl) heroXpEl.textContent = xpCount;

    const streakDispEl = document.getElementById("stat-streak-display");
    if (streakDispEl) streakDispEl.innerHTML = `${streakCount} <span class="unit" style="font-size: 1rem; font-weight: 500; color: var(--ink-faint);">ngày</span>`;

    const streakDescEl = document.getElementById("stat-streak-desc");
    if (streakDescEl) {
      const today = attStats?.days?.[attStats.todayKey];
      const doneToday = (today?.words || 0) > 0;
      streakDescEl.textContent = doneToday ? "Đã điểm danh hôm nay 🎉" : "Chưa điểm danh hôm nay";
    }

    const accLabelEl = document.getElementById("dash-accuracy-label");
    if (accLabelEl) {
      if (totalTests === 0) {
        accLabelEl.textContent = "Chưa có dữ liệu";
        accLabelEl.className = "bento-tag";
      } else if (accuracy >= 85) {
        accLabelEl.textContent = "Xuất sắc 🌟";
        accLabelEl.className = "bento-tag badge-green";
      } else if (accuracy >= 70) {
        accLabelEl.textContent = "Khá tốt ✨";
        accLabelEl.className = "bento-tag badge-blue";
      } else {
        accLabelEl.textContent = "Cần cố gắng ⚡";
        accLabelEl.className = "bento-tag badge-amber";
      }
    }
  } catch (err) {
    console.warn("Lỗi tính attendance stats cho dashboard:", err);
  }

  updateWelcomeGreeting(currentAccountProfile?.displayName || currentAuthSession?.user?.email);

  renderDashboardReviewSchedule();
  renderDashboardGoalWidget();

  // Hiển thị danh sách từ yếu xem trước (Weak Vocab Preview)
  const weakVocab = getWeakVocab(null, 5); // Lấy tối đa 5 từ yếu nhất
  const previewContainer = document.getElementById("dashboard-weak-vocab-preview");
  const weakBtn = document.getElementById("dashboard-start-weak-btn");

  if (weakVocab.length === 0) {
    if (previewContainer) {
      previewContainer.innerHTML = `
        <div class="dash-empty-state">
          <div class="dash-empty-icon">🎉</div>
          <div class="dash-empty-title">Trí nhớ xuất sắc!</div>
          <div class="dash-empty-desc">Không có từ vựng nào nằm trong nhóm yếu. Hãy tiếp tục duy trì phong độ hoặc thử thách bản thân trong Đấu Trường Game!</div>
        </div>
      `;
    }
    if (weakBtn) weakBtn.style.display = "none";
  } else {
    if (weakBtn) weakBtn.style.display = "inline-flex";
    
    let tableHtml = `
      <div class="vocab-table-container">
        <table class="vocab-table dash-vocab-table">
          <thead>
            <tr>
              <th>Tiếng Nhật</th>
              <th>Romaji</th>
              <th>Nghĩa</th>
              <th>Dự án</th>
              <th style="text-align: center;">Mức yếu</th>
              <th>Lý do</th>
            </tr>
          </thead>
          <tbody>
    `;

    weakVocab.forEach(v => {
      const analysis = v.weakAnalysis || getWeakAnalysis(v);

      tableHtml += `
        <tr>
          <td data-label="Tiếng Nhật" class="vocab-jp-cell">
            <span class="vocab-jp-text">${escapeHtml(cleanToKanaOnly(v.japanese))}</span>
            <button class="btn btn-secondary speak-row-btn" data-text="${escapeHtml(cleanToKanaOnly(v.japanese))}" style="width:26px; height:26px; font-size:0.75rem; vertical-align:middle; padding:0; border:none; background:var(--bg); border-radius:50%; box-shadow:none; cursor:pointer;" title="Nghe phát âm">🔊</button>
          </td>
          <td data-label="Romaji" style="font-family: var(--font-mono); font-size: 0.95rem; color: var(--ink-soft);">${escapeHtml(v.romaji)}</td>
          <td data-label="Ý nghĩa" style="font-weight: 500;">${escapeHtml(v.meaning)}</td>
          <td data-label="Dự án" style="color: var(--ink-faint); font-family: var(--font-mono); font-size: 11px;">${escapeHtml(v.projectName)}</td>
          <td data-label="Mức yếu" style="text-align: center;">${getWeakLevelBadgeHtml(analysis)}</td>
          <td data-label="Lý do" style="color: var(--ink-soft); font-size: 13px;">${getWeakReasonSummary(analysis)}</td>
        </tr>
      `;
    });

    tableHtml += `
          </tbody>
        </table>
      </div>
    `;
    if (previewContainer) previewContainer.innerHTML = tableHtml;

    // Đăng ký phát âm cho dòng
    document.querySelectorAll("#dashboard-weak-vocab-preview .speak-row-btn").forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        speakJapanese(btn.getAttribute("data-text"));
      };
    });
  }

  // Đăng ký sự kiện nút Ôn tập từ yếu nhanh từ dashboard
  if (weakBtn) {
    weakBtn.onclick = () => {
      switchView("weak-vocab-view");
    };
  }

  // Đăng ký sự kiện nút Stealth 2 Ô Mini từ dashboard
  const quickStealthBtn = document.getElementById("dashboard-quick-stealth-btn");
  if (quickStealthBtn) {
    quickStealthBtn.onclick = () => {
      launchQuickStealthQuiz(10);
    };
  }

  const setupStealthBtn = document.getElementById("dashboard-setup-stealth-btn");
  if (setupStealthBtn) {
    setupStealthBtn.onclick = () => {
      switchView("quiz-setup-view");
      const stealthBtn = document.getElementById("start-stealth-quiz-btn");
      if (stealthBtn) {
        stealthBtn.scrollIntoView({ behavior: "smooth", block: "center" });
        stealthBtn.classList.add("highlight-pulse");
        setTimeout(() => stealthBtn.classList.remove("highlight-pulse"), 2500);
      }
    };
  }

  // Khởi tạo Bể Cá Zen & MMO Community Pond trên Dashboard
  try {
    setupAquariumUI();
  } catch (err) {
    console.warn("Lỗi khởi tạo Bể cá Zen:", err);
  }
}

function renderDashboardReviewSchedule() {
  const container = document.getElementById("dashboard-review-overview");
  if (!container) return;

  const overview = getReviewOverview();
  const dueVocab = getReviewDueVocab(5, "due");
  const dueBtn = document.getElementById("dashboard-start-due-btn");
  const staleBtn = document.getElementById("dashboard-start-stale-btn");

  if (dueBtn) {
    dueBtn.style.display = dueVocab.length > 0 ? "inline-flex" : "none";
    dueBtn.onclick = () => {
      const vocab = getReviewDueVocab(30, "due");
      startQuizWithVocabIds(vocab.map(v => v.id), `Đã chọn ${vocab.length} từ đến hạn ôn.`, false, true);
    };
  }

  if (staleBtn) {
    staleBtn.style.display = overview.stale > 0 ? "inline-flex" : "none";
    staleBtn.onclick = () => {
      const vocab = getReviewDueVocab(30, "stale");
      startQuizWithVocabIds(vocab.map(v => v.id), `Đã chọn ${vocab.length} từ lâu chưa học.`);
    };
  }

  const cardsHtml = `
    <div class="bento-4-grid dash-review-stats-grid" style="margin-bottom: 1.5rem;">
      <div class="stats-card dash-review-pill-card stat-pill-due">
        <div class="dash-review-card-header">
          <span class="dash-review-dot dot-due"></span>
          <span class="dash-review-label">Đến hạn</span>
        </div>
        <div class="stats-info">
          <h3>Đến hạn</h3>
          <p class="dash-review-num">${overview.due}</p>
          <span class="dash-review-sub">Cần ôn trong ngày</span>
        </div>
      </div>
      <div class="stats-card dash-review-pill-card stat-pill-overdue">
        <div class="dash-review-card-header">
          <span class="dash-review-dot dot-overdue"></span>
          <span class="dash-review-label">Quá hạn</span>
        </div>
        <div class="stats-info">
          <h3>Quá hạn</h3>
          <p class="dash-review-num">${overview.overdue}</p>
          <span class="dash-review-sub">Trễ chu kỳ lặp lại</span>
        </div>
      </div>
      <div class="stats-card dash-review-pill-card stat-pill-stale">
        <div class="dash-review-card-header">
          <span class="dash-review-dot dot-stale"></span>
          <span class="dash-review-label">Lâu chưa học</span>
        </div>
        <div class="stats-info">
          <h3>Lâu chưa học</h3>
          <p class="dash-review-num">${overview.stale}</p>
          <span class="dash-review-sub">Cần kích hoạt trí nhớ</span>
        </div>
      </div>
      <div class="stats-card dash-review-pill-card stat-pill-mastered">
        <div class="dash-review-card-header">
          <span class="dash-review-dot dot-mastered"></span>
          <span class="dash-review-label">Khó vừa đúng</span>
        </div>
        <div class="stats-info">
          <h3>Khó vừa đúng</h3>
          <p class="dash-review-num">${overview.hardCorrect}</p>
          <span class="dash-review-sub">FSRS đang giữ nhịp</span>
        </div>
      </div>
    </div>
  `;

  if (dueVocab.length === 0) {
    container.innerHTML = cardsHtml + `
      <div class="dash-empty-state">
        <div class="dash-empty-icon">✨</div>
        <div class="dash-empty-title">Chưa có từ nào đến hạn ôn</div>
        <div class="dash-empty-desc">Sau khi bạn làm bài kiểm tra hoặc luyện từ mới, thuật toán Spaced Repetition (FSRS) sẽ tự động phân bổ lịch ôn tối ưu tại đây.</div>
      </div>
    `;
    return;
  }

  let tableHtml = `
    <div class="vocab-table-container">
      <table class="vocab-table dash-vocab-table">
        <thead>
          <tr>
            <th>Tiếng Nhật</th>
            <th>Romaji</th>
            <th>Nghĩa</th>
            <th>Dự án</th>
            <th style="text-align: center;">Mastery</th>
            <th style="text-align: center;">Lịch ôn</th>
          </tr>
        </thead>
        <tbody>
  `;

  dueVocab.forEach(v => {
    tableHtml += `
      <tr>
        <td data-label="Tiếng Nhật" class="vocab-jp-cell">
          <span class="vocab-jp-text">${escapeHtml(cleanToKanaOnly(v.japanese))}</span>
          <button class="btn btn-secondary speak-row-btn" data-text="${escapeHtml(cleanToKanaOnly(v.japanese))}" style="width:26px; height:26px; font-size:0.75rem; vertical-align:middle; padding:0; border:none; background:var(--bg); border-radius:50%; box-shadow:none; cursor:pointer;" title="Nghe phát âm">🔊</button>
        </td>
        <td data-label="Romaji" style="font-family: var(--font-mono); font-size: 0.95rem; color: var(--ink-soft);">${escapeHtml(v.romaji)}</td>
        <td data-label="Ý nghĩa" style="font-weight: 500;">${escapeHtml(v.meaning)}</td>
        <td data-label="Dự án" style="color: var(--ink-faint); font-family: var(--font-mono); font-size: 11px;">${escapeHtml(v.projectName)}</td>
        <td data-label="Mastery" style="text-align: center; font-family: var(--font-mono); font-weight: 600;">${v.masteryScore || 0}%</td>
        <td data-label="Lịch ôn" style="text-align: center;">${getReviewBadgeHtml(v)}</td>
      </tr>
    `;
  });

  tableHtml += `
        </tbody>
      </table>
    </div>
  `;

  container.innerHTML = cardsHtml + tableHtml;
  container.querySelectorAll("#dashboard-review-overview .speak-row-btn").forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      speakJapanese(btn.getAttribute("data-text"));
    };
  });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function clampUiNumber(value, min, max) {
  return Math.min(max, Math.max(min, Number(value) || 0));
}

function getUiDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatAttendanceDayLabel(dateKey) {
  const [year, month, day] = String(dateKey).split("-").map(Number);
  if (!year || !month || !day) return dateKey;
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit"
  }).format(new Date(year, month - 1, day));
}

function getRecentAttendanceDays(stats, count = 14) {
  const days = [];
  const today = new Date();
  for (let i = count - 1; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(today.getDate() - i);
    const key = getUiDateKey(date);
    days.push({
      key,
      label: formatAttendanceDayLabel(key),
      data: stats.days?.[key] || null,
      isToday: key === stats.todayKey
    });
  }
  return days;
}

function renderAttendanceLocked(root) {
  root.innerHTML = `
    <div class="attendance-lock-card">
      <div class="attendance-lock-icon">✦</div>
      <div>
        <p class="attendance-kicker">Khu vực riêng tư</p>
        <h1>Điểm danh học tập</h1>
        <p class="attendance-lock-copy">
          Đăng nhập để bật streak, tích XP và đổi đóng băng streak. Dữ liệu điểm danh sẽ được lưu theo tài khoản trên máy này.
        </p>
      </div>
      <form id="attendance-login-form" class="attendance-login-form">
        <input type="email" id="attendance-login-email" class="form-control" placeholder="email@example.com" required>
        <button type="submit" class="btn btn-primary">Gửi link đăng nhập</button>
      </form>
      <p id="attendance-login-message" class="attendance-login-message"></p>
    </div>
  `;

  const form = document.getElementById("attendance-login-form");
  const message = document.getElementById("attendance-login-message");
  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("attendance-login-email")?.value.trim();
    if (!email) return;

    message.textContent = "Đang gửi link đăng nhập...";
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${window.location.origin}${window.location.pathname}`
        }
      });
      if (error) throw error;
      message.textContent = "Đã gửi link rồi. Mở email và bấm xác nhận để mở khóa Điểm danh.";
    } catch (error) {
      console.error("Lỗi đăng nhập điểm danh:", error);
      message.textContent = "Chưa gửi được link đăng nhập. Kiểm tra Supabase Auth hoặc email rồi thử lại nhé.";
    }
  });
}

function renderAttendanceView() {
  const root = document.getElementById("attendance-root");
  if (!root) return;

  const stats = getAttendanceStats();
  if (stats.isLocked) {
    renderAttendanceLocked(root);
    return;
  }

  const today = stats.days?.[stats.todayKey] || { words: 0, xp: 0, projects: [] };
  const todayDone = today.words > 0;
  const todayProgress = Math.min(100, today.words * 100);
  const recentDays = getRecentAttendanceDays(stats);
  const userEmail = stats.user?.email || attendanceSession?.user?.email || "Tài khoản đã đăng nhập";
  const canBuyFreeze = stats.xp >= ATTENDANCE_FREEZE_COST && stats.freezeCount < ATTENDANCE_FREEZE_MAX;

  root.innerHTML = `
    <div class="attendance-hero">
      <div class="attendance-hero-main">
        <p class="attendance-kicker">Daily check-in</p>
        <h1>Điểm danh học tập</h1>
        <p>Chỉ cần làm ít nhất 1 từ trong ngày là streak sáng lên. Nghỉ một ngày thì dùng đóng băng để cứu nhịp học.</p>
      </div>
      <div class="attendance-user-pill">
        <span>Đã đăng nhập</span>
        <strong>${escapeHtml(userEmail)}</strong>
        <button type="button" class="btn btn-secondary" id="attendance-signout-btn">Đăng xuất</button>
      </div>
    </div>

    <div class="attendance-stats-grid">
      <div class="attendance-stat-card attendance-streak-card">
        <span class="attendance-stat-label">Streak hiện tại</span>
        <strong>${stats.streak}</strong>
        <small>ngày liên tiếp</small>
      </div>
      <div class="attendance-stat-card">
        <span class="attendance-stat-label">XP hiện có</span>
        <strong>${stats.xp}</strong>
        <small>điểm luyện tập</small>
      </div>
      <div class="attendance-stat-card">
        <span class="attendance-stat-label">Đóng băng</span>
        <strong>${stats.freezeCount}/${ATTENDANCE_FREEZE_MAX}</strong>
        <small>lượt bảo vệ streak</small>
      </div>
      <div class="attendance-stat-card">
        <span class="attendance-stat-label">Kỷ lục</span>
        <strong>${stats.longestStreak}</strong>
        <small>ngày dài nhất</small>
      </div>
    </div>

    <div class="attendance-main-grid">
      <section class="attendance-panel attendance-today-panel">
        <div class="attendance-panel-head">
          <div>
            <p class="attendance-kicker">Hôm nay</p>
            <h2>${todayDone ? "Đã điểm danh" : "Chưa học từ nào"}</h2>
          </div>
          <span class="attendance-day-badge ${todayDone ? "done" : ""}">${todayDone ? "Hoàn thành" : "Cần 1 từ"}</span>
        </div>
        <div class="attendance-progress">
          <div style="width: ${todayProgress}%;"></div>
        </div>
        <p class="attendance-today-copy">
          Hôm nay bạn đã làm <strong>${today.words}</strong> từ và nhận <strong>${today.xp}</strong> XP.
        </p>
        <div class="attendance-mini-rules">
          <span>+20 XP khi mở streak ngày mới</span>
          <span>+10 XP nếu streak được freeze cứu</span>
          <span>+30 XP mỗi mốc 7 ngày</span>
        </div>
      </section>

      <section class="attendance-panel attendance-shop-panel">
        <div class="attendance-panel-head">
          <div>
            <p class="attendance-kicker">Cửa hàng nhỏ</p>
            <h2>Đổi đóng băng streak</h2>
          </div>
          <span class="attendance-freeze-icon">❄</span>
        </div>
        <p>Mỗi đóng băng bảo vệ 1 ngày nghỉ. Nếu bỏ qua nhiều ngày hơn số đóng băng đang có, streak sẽ reset.</p>
        <button type="button" class="btn btn-primary" id="attendance-buy-freeze-btn" ${canBuyFreeze ? "" : "disabled"}>
          Đổi ${ATTENDANCE_FREEZE_COST} XP
        </button>
        <p id="attendance-shop-message" class="attendance-shop-message">
          ${stats.freezeCount >= ATTENDANCE_FREEZE_MAX ? "Kho đóng băng đã đầy." : `Cần ${Math.max(0, ATTENDANCE_FREEZE_COST - stats.xp)} XP nữa để đổi.`}
        </p>
      </section>
    </div>

    <section class="attendance-panel">
      <div class="attendance-panel-head">
        <div>
          <p class="attendance-kicker">14 ngày gần nhất</p>
          <h2>Lịch điểm danh</h2>
        </div>
        <span class="attendance-total">${stats.totalWords} từ đã luyện</span>
      </div>
      <div class="attendance-calendar">
        ${recentDays.map(day => `
          <div class="attendance-day ${day.data ? "studied" : ""} ${day.isToday ? "today" : ""}">
            <span>${escapeHtml(day.label)}</span>
            <strong>${day.data?.words || 0}</strong>
            <small>${day.data?.xp || 0} XP</small>
          </div>
        `).join("")}
      </div>
    </section>
  `;

  document.getElementById("attendance-signout-btn")?.addEventListener("click", async () => {
    await supabase.auth.signOut();
  });

  document.getElementById("attendance-buy-freeze-btn")?.addEventListener("click", () => {
    const result = buyStreakFreeze();
    const message = document.getElementById("attendance-shop-message");
    if (!message) return;

    if (result.ok) {
      message.textContent = "Đã đổi 1 đóng băng streak.";
      renderAttendanceView();
    } else if (result.reason === "max") {
      message.textContent = "Kho đóng băng đã đầy.";
    } else if (result.reason === "not_enough_xp") {
      message.textContent = "Chưa đủ XP để đổi đóng băng.";
    }
  });
}

function formatSmartDateTime(timestamp) {
  if (!timestamp) return "Chưa có";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(timestamp));
}

function formatSmartRelativeTime(timestamp, now = Date.now(), mode = "due") {
  if (!timestamp) return "Chưa có dữ liệu";

  const diffMs = timestamp - now;
  const absHours = Math.abs(diffMs) / MS_PER_HOUR;
  let text = "";

  if (absHours < 1) {
    text = `${Math.max(1, Math.round(absHours * 60))} phút`;
  } else if (absHours < 24) {
    text = `${Math.round(absHours)} giờ`;
  } else if (absHours < 24 * 7) {
    text = `${Math.round(absHours / 24)} ngày`;
  } else if (absHours < 24 * 60) {
    text = `${Math.round(absHours / (24 * 7))} tuần`;
  } else {
    text = `${Math.round(absHours / (24 * 30))} tháng`;
  }

  if (Math.abs(diffMs) < 60 * 1000) return "ngay bây giờ";
  if (mode === "since") {
    return diffMs < 0 ? `cách đây ${text}` : `sau ${text}`;
  }
  return diffMs < 0 ? `trễ ${text}` : `còn ${text}`;
}

function formatReviewInterval(hours) {
  if (!hours || hours <= 0) return "Chưa có";
  if (hours < 1) return `${Math.round(hours * 60)} phút`;
  if (hours < 24) return `${Number(hours.toFixed(1))} giờ`;
  if (hours < 24 * 14) return `${Number((hours / 24).toFixed(1))} ngày`;
  return `${Number((hours / (24 * 7)).toFixed(1))} tuần`;
}

function getAllSmartReviewItems() {
  const projects = getProjects();
  const items = [];

  projects.forEach(project => {
    (project.vocab || []).forEach(vocab => {
      items.push(getReviewStatus({
        ...vocab,
        projectId: project.id,
        projectName: project.name
      }));
    });
  });

  return items.sort(compareSmartReviewItems);
}

function compareSmartReviewItems(a, b) {
  const urgencyRank = {
    overdue: 0,
    hard_correct: 1,
    stale: 2,
    soon: 3,
    scheduled: 4,
    new: 5,
    none: 6
  };

  const rankDiff = (urgencyRank[a.urgency] ?? 9) - (urgencyRank[b.urgency] ?? 9);
  if (rankDiff !== 0) return rankDiff;

  const aDue = a.nextReviewAt || Number.MAX_SAFE_INTEGER;
  const bDue = b.nextReviewAt || Number.MAX_SAFE_INTEGER;
  if (aDue !== bDue) return aDue - bDue;

  const masteryDiff = (a.masteryScore || 0) - (b.masteryScore || 0);
  if (masteryDiff !== 0) return masteryDiff;

  return (b.difficultyScore || 0) - (a.difficultyScore || 0);
}

function getSmartReviewCounts(items) {
  return {
    all: items.length,
    due: items.filter(item => item.needsReview).length,
    overdue: items.filter(item => item.isOverdue).length,
    soon: items.filter(item => item.isDueSoon).length,
    stale: items.filter(item => item.isStale).length,
    hard_correct: items.filter(item => item.isHardRecentCorrect).length,
    scheduled: items.filter(item => item.nextReviewAt > 0 && !item.needsReview).length,
    new: items.filter(item => (item.correctCount + item.wrongCount) === 0).length
  };
}

function getSmartFilterDefs(counts) {
  return [
    { id: "due", label: "Cần ôn", count: counts.due },
    { id: "overdue", label: "Quá hạn", count: counts.overdue },
    { id: "soon", label: "12h tới", count: counts.soon },
    { id: "stale", label: "Lâu chưa học", count: counts.stale },
    { id: "hard_correct", label: "Khó vừa đúng", count: counts.hard_correct },
    { id: "scheduled", label: "Đang chờ", count: counts.scheduled },
    { id: "all", label: "Tất cả", count: counts.all },
    { id: "new", label: "Từ mới", count: counts.new }
  ];
}

function filterSmartReviewItems(items, filterId) {
  const filtered = items.filter(item => {
    if (filterId === "overdue") return item.isOverdue;
    if (filterId === "soon") return item.isDueSoon;
    if (filterId === "stale") return item.isStale;
    if (filterId === "hard_correct") return item.isHardRecentCorrect;
    if (filterId === "scheduled") return item.nextReviewAt > 0 && !item.needsReview;
    if (filterId === "new") return (item.correctCount + item.wrongCount) === 0;
    if (filterId === "all") return true;
    return item.needsReview;
  });

  return filtered.sort(compareSmartReviewItems);
}

function getSmartFilterLabel(filterId) {
  const labels = {
    due: "từ cần ôn",
    overdue: "từ quá hạn",
    soon: "từ đến hạn trong 12h",
    stale: "từ lâu chưa học",
    hard_correct: "từ khó vừa trả lời đúng",
    scheduled: "từ đang chờ lịch",
    all: "toàn bộ từ",
    new: "từ mới"
  };
  return labels[filterId] || "từ cần ôn";
}

function getMemoryStabilityDays(item) {
  if (item.memoryStability > 0) return Math.max(0.1, item.memoryStability);
  if (item.reviewIntervalHours > 0) return Math.max(0.1, item.reviewIntervalHours / 24);
  if (item.masteryScore > 0) return Math.max(0.15, item.masteryScore / 28);
  return 0.2;
}

function getRetentionPercentAt(item, timestamp) {
  const totalTests = (item.correctCount || 0) + (item.wrongCount || 0);
  if (!item.lastTested || totalTests === 0) return 0;

  const elapsedDays = Math.max(0, (timestamp - item.lastTested) / MS_PER_DAY);
  const stabilityDays = getMemoryStabilityDays(item);
  const baseRetention = Math.exp(-elapsedDays / stabilityDays);
  const masteryFactor = clampUiNumber(item.masteryScore || 50, 20, 100) / 100;
  const difficultyPenalty = clampUiNumber((item.memoryDifficulty || 5) / 100, 0.02, 0.14);
  const calibratedRetention = baseRetention * (0.72 + masteryFactor * 0.28) - difficultyPenalty;

  return Math.round(clampUiNumber(calibratedRetention * 100, 0, 100));
}

function averageSmartRetention(items, timestamp) {
  const learnedItems = items.filter(item => item.lastTested && ((item.correctCount || 0) + (item.wrongCount || 0)) > 0);
  if (!learnedItems.length) return 0;

  const total = learnedItems.reduce((sum, item) => sum + getRetentionPercentAt(item, timestamp), 0);
  return Math.round(total / learnedItems.length);
}

function buildForgettingCurveSvg(items, selectedItem) {
  const now = Date.now();
  const chartItems = selectedItem ? [selectedItem] : items.filter(item => item.lastTested).slice(0, 12);
  const left = 62;
  const right = 730;
  const top = 24;
  const bottom = 226;
  const width = right - left;
  const height = bottom - top;
  const totalDays = 30;
  const sampleDays = Array.from({ length: 61 }, (_, index) => index * 0.5);

  const points = sampleDays.map(day => {
    const timestamp = now + day * MS_PER_DAY;
    const retention = selectedItem
      ? getRetentionPercentAt(selectedItem, timestamp)
      : averageSmartRetention(chartItems, timestamp);
    const x = left + (day / totalDays) * width;
    const y = bottom - (retention / 100) * height;
    return { day, retention, x, y };
  });

  const path = points.map((point, index) => {
    const command = index === 0 ? "M" : "L";
    return `${command} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
  }).join(" ");
  const areaPath = `${path} L ${right} ${bottom} L ${left} ${bottom} Z`;
  const dayTicks = [0, 1, 3, 7, 14, 30];
  const yTicks = [100, 70, 50, 25, 0];
  const currentRetention = selectedItem
    ? getRetentionPercentAt(selectedItem, now)
    : averageSmartRetention(chartItems, now);
  const currentY = bottom - (currentRetention / 100) * height;

  let dueMarker = "";
  if (selectedItem?.nextReviewAt) {
    const dueDay = clampUiNumber((selectedItem.nextReviewAt - now) / MS_PER_DAY, 0, totalDays);
    const dueX = left + (dueDay / totalDays) * width;
    const dueRetention = getRetentionPercentAt(selectedItem, Math.max(now, selectedItem.nextReviewAt));
    const dueY = bottom - (dueRetention / 100) * height;
    dueMarker = `
      <line x1="${dueX.toFixed(1)}" y1="${top}" x2="${dueX.toFixed(1)}" y2="${bottom}" class="smart-curve-due-line" />
      <circle cx="${dueX.toFixed(1)}" cy="${dueY.toFixed(1)}" r="5.5" class="smart-curve-due-dot" />
      <text x="${Math.min(dueX + 8, right - 86).toFixed(1)}" y="${Math.max(dueY - 10, top + 14).toFixed(1)}" class="smart-curve-label">Lịch ôn</text>
    `;
  }

  const sampleDots = dayTicks.map(day => {
    const timestamp = now + day * MS_PER_DAY;
    const retention = selectedItem
      ? getRetentionPercentAt(selectedItem, timestamp)
      : averageSmartRetention(chartItems, timestamp);
    const x = left + (day / totalDays) * width;
    const y = bottom - (retention / 100) * height;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" class="smart-curve-sample-dot" />`;
  }).join("");

  return `
    <svg class="smart-curve-svg" viewBox="0 0 760 260" role="img" aria-label="Biểu đồ đường cong lãng quên">
      <defs>
        <linearGradient id="smartCurveFill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.22" />
          <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.02" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="760" height="260" rx="8" class="smart-curve-bg" />
      ${yTicks.map(tick => {
        const y = bottom - (tick / 100) * height;
        const isThreshold = tick === 70;
        return `
          <line x1="${left}" y1="${y.toFixed(1)}" x2="${right}" y2="${y.toFixed(1)}" class="${isThreshold ? "smart-curve-threshold" : "smart-curve-grid"}" />
          <text x="18" y="${(y + 4).toFixed(1)}" class="smart-curve-axis">${tick}%</text>
        `;
      }).join("")}
      ${dayTicks.map(day => {
        const x = left + (day / totalDays) * width;
        return `
          <line x1="${x.toFixed(1)}" y1="${top}" x2="${x.toFixed(1)}" y2="${bottom}" class="smart-curve-grid vertical" />
          <text x="${x.toFixed(1)}" y="248" text-anchor="middle" class="smart-curve-axis">${day === 0 ? "nay" : `${day}d`}</text>
        `;
      }).join("")}
      <path d="${areaPath}" fill="url(#smartCurveFill)" />
      <path d="${path}" class="smart-curve-line" />
      ${sampleDots}
      <circle cx="${left}" cy="${currentY.toFixed(1)}" r="6" class="smart-curve-now-dot" />
      <text x="${left + 12}" y="${Math.max(currentY - 10, top + 14).toFixed(1)}" class="smart-curve-label">Hiện tại ${currentRetention}%</text>
      ${dueMarker}
    </svg>
  `;
}

function getSmartReviewEmptyHtml(filterId) {
  const message = filterId === "due"
    ? "Hiện chưa có từ nào cần ôn ngay. Sau khi kiểm tra thêm, hệ thống sẽ tự xếp lịch ở đây."
    : `Không có ${getSmartFilterLabel(filterId)} trong nhóm này.`;

  return `
    <div class="smart-review-empty">
      <div class="smart-review-empty-title">Lịch đang sạch</div>
      <p>${escapeHtml(message)}</p>
    </div>
  `;
}

function getSmartReviewRowsHtml(items, selectedId) {
  if (!items.length) {
    return getSmartReviewEmptyHtml(currentSmartReviewFilter);
  }

  return `
    <div class="smart-review-timeline">
      ${items.slice(0, 80).map((item, index) => {
        const retention = getRetentionPercentAt(item, Date.now());
        const isSelected = item.id === selectedId;
        const lastTestedText = item.lastTested
          ? `${formatSmartDateTime(item.lastTested)} · ${formatSmartRelativeTime(item.lastTested, Date.now(), "since")}`
          : "Chưa kiểm tra";
        const nextReviewText = item.nextReviewAt
          ? `${formatSmartDateTime(item.nextReviewAt)} · ${formatSmartRelativeTime(item.nextReviewAt)}`
          : "Chưa có lịch";

        return `
          <div class="smart-review-row ${isSelected ? "selected" : ""}" data-smart-select="${escapeHtml(item.id)}">
            <div class="smart-review-rank">${index + 1}</div>
            <div class="smart-review-word-block">
              <div class="smart-review-jp">${escapeHtml(cleanToKanaOnly(item.japanese))}</div>
              <div class="smart-review-meaning">${escapeHtml(item.romaji)} · ${escapeHtml(item.meaning)}</div>
              <div class="smart-review-project">${escapeHtml(item.projectName || "Không rõ dự án")}</div>
            </div>
            <div class="smart-review-time-block">
              <span>Lần cuối</span>
              <strong>${escapeHtml(lastTestedText)}</strong>
            </div>
            <div class="smart-review-time-block">
              <span>Lịch tiếp</span>
              <strong>${escapeHtml(nextReviewText)}</strong>
              <small>${escapeHtml(MEMORY_MODE_LABELS[item.modeReviewSchedule?.[0]?.mode] || "")}</small>
            </div>
            <div class="smart-review-memory-block">
              <span>${retention}% nhớ</span>
              <div class="smart-review-meter" aria-hidden="true">
                <i style="width: ${retention}%;"></i>
              </div>
              <small>Mastery ${item.masteryScore || 0}% · Khó ${item.difficultyScore || 0}</small>
            </div>
            <div class="smart-review-status-block">
              ${getReviewBadgeHtml(item)}
              <small>${escapeHtml(item.reason || "Theo lịch lặp lại ngắt quãng")}</small>
            </div>
            <div class="smart-review-actions">
              <button class="btn btn-secondary smart-review-speak-btn" data-smart-speak="${escapeHtml(cleanToKanaOnly(item.japanese))}" title="Nghe phát âm">🔊</button>
              <button class="btn btn-primary smart-review-one-btn" data-smart-quiz-one="${escapeHtml(item.id)}">Kiểm tra</button>
            </div>
          </div>
        `;
      }).join("")}
    </div>
  `;
}

function getSmartDetailHtml(selectedItem) {
  if (!selectedItem) {
    return `
      <aside class="smart-review-detail-panel">
        <div class="smart-review-empty compact">
          <div class="smart-review-empty-title">Chưa có từ để phân tích</div>
          <p>Làm một bài kiểm tra bất kỳ để hệ thống có dữ liệu phản xạ và lịch ôn.</p>
        </div>
      </aside>
    `;
  }

  const retention = getRetentionPercentAt(selectedItem, Date.now());
  const nextRetention = selectedItem.nextReviewAt
    ? getRetentionPercentAt(selectedItem, Math.max(Date.now(), selectedItem.nextReviewAt))
    : 0;
  const threeDayRetention = getRetentionPercentAt(selectedItem, Date.now() + 3 * MS_PER_DAY);
  const historyTimes = Array.isArray(selectedItem.historyTimes) ? selectedItem.historyTimes.slice(-10) : [];
  const maxTime = Math.max(3, ...historyTimes, selectedItem.lastTimeSpent || 0);
  const avgTime = historyTimes.length
    ? historyTimes.reduce((sum, value) => sum + value, 0) / historyTimes.length
    : selectedItem.lastTimeSpent || 0;
  const totalTests = (selectedItem.correctCount || 0) + (selectedItem.wrongCount || 0);
  const accuracy = totalTests > 0 ? Math.round(((selectedItem.correctCount || 0) / totalTests) * 100) : 0;

  return `
    <aside class="smart-review-detail-panel">
      <div class="smart-review-detail-head">
        <span>Đang phân tích</span>
        ${getReviewBadgeHtml(selectedItem)}
      </div>
      <div class="smart-review-focus-word">
        <div class="smart-review-focus-jp">${escapeHtml(cleanToKanaOnly(selectedItem.japanese))}</div>
        <div>${escapeHtml(selectedItem.romaji)} · ${escapeHtml(selectedItem.meaning)}</div>
      </div>

      <div class="smart-review-big-meter">
        <div>
          <strong>${retention}%</strong>
          <span>khả năng còn nhớ hiện tại</span>
        </div>
        <div class="smart-review-ring" style="--memory: ${retention};"></div>
      </div>

      <div class="smart-review-detail-grid">
        <div>
          <span>Lần cuối</span>
          <strong>${escapeHtml(formatSmartDateTime(selectedItem.lastTested))}</strong>
          <small>${escapeHtml(formatSmartRelativeTime(selectedItem.lastTested, Date.now(), "since"))}</small>
        </div>
        <div>
          <span>Lịch tiếp</span>
          <strong>${escapeHtml(formatSmartDateTime(selectedItem.nextReviewAt))}</strong>
          <small>${escapeHtml(formatSmartRelativeTime(selectedItem.nextReviewAt))}</small>
        </div>
        <div>
          <span>Khoảng ôn</span>
          <strong>${escapeHtml(formatReviewInterval(selectedItem.reviewIntervalHours))}</strong>
          <small>stage ${selectedItem.reviewStage || 0}, lapse ${selectedItem.lapseCount || 0}</small>
        </div>
        <div>
          <span>Dự báo 3 ngày</span>
          <strong>${threeDayRetention}%</strong>
          <small>tại lịch ôn: ${nextRetention}%</small>
        </div>
        <div>
          <span>Độ chính xác</span>
          <strong>${accuracy}%</strong>
          <small>${selectedItem.correctCount || 0} đúng / ${selectedItem.wrongCount || 0} sai</small>
        </div>
        <div>
          <span>Phản xạ TB</span>
          <strong>${avgTime ? `${avgTime.toFixed(1)}s` : "Chưa có"}</strong>
          <small>lần gần nhất ${selectedItem.lastTimeSpent ? `${Number(selectedItem.lastTimeSpent).toFixed(1)}s` : "chưa có"}</small>
        </div>
      </div>

      <div class="smart-review-response-panel">
        <div class="smart-review-response-title">Lịch theo từng dạng kiểm tra</div>
        <p>Mỗi dạng có lịch riêng. Lịch tiếp là mốc sớm nhất còn chờ ôn.</p>
        ${getModeReviewSchedule(selectedItem).map(state => `
          <div class="smart-review-time-block">
            <span>${escapeHtml(MEMORY_MODE_LABELS[state.mode])}</span>
            <strong>${escapeHtml(formatSmartDateTime(state.dueAt))}</strong>
            <small>${escapeHtml(formatSmartRelativeTime(state.dueAt))} · Đã ôn ${state.reps} lần</small>
          </div>
        `).join("") || "<p>Chưa có lịch riêng theo dạng.</p>"}
      </div>

      <div class="smart-review-response-panel">
        <div class="smart-review-response-title">Lịch sử phản xạ</div>
        ${historyTimes.length ? `
          <div class="smart-review-response-bars">
            ${historyTimes.map(time => `
              <i style="height: ${clampUiNumber((time / maxTime) * 100, 12, 100)}%;" title="${Number(time).toFixed(1)} giây"></i>
            `).join("")}
          </div>
        ` : `<p>Chưa đủ dữ liệu thời gian phản xạ.</p>`}
      </div>
    </aside>
  `;
}

function renderSmartReviewView() {
  const container = document.getElementById("smart-review-root");
  if (!container) return;

  const allItems = getAllSmartReviewItems();
  const counts = getSmartReviewCounts(allItems);
  const filteredItems = filterSmartReviewItems(allItems, currentSmartReviewFilter);
  const selectedStillVisible = allItems.some(item => item.id === currentSmartReviewSelectedId);
  if (!selectedStillVisible) {
    currentSmartReviewSelectedId = filteredItems[0]?.id || allItems[0]?.id || null;
  }
  const selectedItem = allItems.find(item => item.id === currentSmartReviewSelectedId) || filteredItems[0] || allItems[0] || null;
  const chartItems = filteredItems.length ? filteredItems : allItems;
  const dueBtn = document.getElementById("smart-review-start-due-btn");
  const overdueBtn = document.getElementById("smart-review-start-overdue-btn");
  const overview = getReviewOverview();

  if (dueBtn) {
    dueBtn.disabled = counts.due === 0;
    dueBtn.onclick = () => {
      const vocab = getReviewDueVocab(50, "due");
      startQuizWithVocabIds(vocab.map(item => item.id), `Đã chọn ${vocab.length} từ cần ôn.`, false, true);
    };
  }

  if (overdueBtn) {
    overdueBtn.disabled = counts.overdue === 0;
    overdueBtn.onclick = () => {
      const vocab = getReviewDueVocab(50, "overdue");
      startQuizWithVocabIds(vocab.map(item => item.id), `Đã chọn ${vocab.length} từ quá hạn.`, false, true);
    };
  }

  const filterHtml = getSmartFilterDefs(counts).map(filter => `
    <button class="smart-filter-btn ${currentSmartReviewFilter === filter.id ? "active" : ""}" data-smart-filter="${filter.id}">
      <span>${escapeHtml(filter.label)}</span>
      <strong>${filter.count}</strong>
    </button>
  `).join("");

  const currentRetention = selectedItem ? getRetentionPercentAt(selectedItem, Date.now()) : 0;
  const selectedDueText = selectedItem?.nextReviewAt
    ? `${formatSmartDateTime(selectedItem.nextReviewAt)} · ${formatSmartRelativeTime(selectedItem.nextReviewAt)}`
    : "Chưa có lịch tiếp theo";
  const filteredLabel = getSmartFilterLabel(currentSmartReviewFilter);

  container.innerHTML = `
    <div class="smart-review-shell">
      <section class="smart-review-overview">
        <div class="smart-review-overview-main">
          <span class="smart-review-kicker">Trung tâm ôn tập</span>
          <h2>${counts.due} từ đang cần kiểm tra</h2>
          <p>Ưu tiên hiện tại: ${counts.overdue} quá hạn, ${counts.soon} trong 12 giờ tới, ${counts.stale} lâu chưa học, ${counts.hard_correct} từ khó vừa đúng.</p>
        </div>
        <div class="smart-review-stat-grid">
          <div class="smart-review-stat urgent">
            <span>Cần ôn</span>
            <strong>${overview.due}</strong>
          </div>
          <div class="smart-review-stat">
            <span>Đã có lịch</span>
            <strong>${overview.scheduled}</strong>
          </div>
          <div class="smart-review-stat">
            <span>Từ mới</span>
            <strong>${overview.newWords}</strong>
          </div>
          <div class="smart-review-stat">
            <span>Đang xem</span>
            <strong>${currentRetention}%</strong>
          </div>
        </div>
      </section>

      <div class="smart-review-filter-bar">
        ${filterHtml}
      </div>

      <section class="smart-review-curve-panel">
        <div class="smart-review-curve-head">
          <div>
            <span class="smart-review-kicker">Đường cong lãng quên</span>
            <h2>${selectedItem ? escapeHtml(cleanToKanaOnly(selectedItem.japanese)) : "Đường cong ghi nhớ"}</h2>
            <p>${escapeHtml(selectedItem ? `Lịch tiếp: ${selectedDueText}` : "Chưa có dữ liệu kiểm tra để vẽ đường cong.")}</p>
          </div>
          <div class="smart-review-legend">
            <span><i class="line"></i>Khả năng còn nhớ</span>
            <span><i class="threshold"></i>Ngưỡng 70%</span>
          </div>
        </div>
        ${buildForgettingCurveSvg(chartItems, selectedItem)}
      </section>

      <div class="smart-review-workspace">
        <section class="smart-review-list-panel">
          <div class="smart-review-list-head">
            <div>
              <span class="smart-review-kicker">Hàng đợi ưu tiên</span>
              <h2>${filteredItems.length} ${escapeHtml(filteredLabel)}</h2>
            </div>
            <button class="btn btn-primary" id="smart-review-start-filter-btn" ${filteredItems.length ? "" : "disabled"}>
              Kiểm tra nhóm này
            </button>
          </div>
          ${getSmartReviewRowsHtml(filteredItems, selectedItem?.id)}
        </section>
        ${getSmartDetailHtml(selectedItem)}
      </div>
    </div>
  `;

  container.querySelectorAll("[data-smart-filter]").forEach(button => {
    button.onclick = () => {
      currentSmartReviewFilter = button.getAttribute("data-smart-filter") || "due";
      const nextFilteredItems = filterSmartReviewItems(getAllSmartReviewItems(), currentSmartReviewFilter);
      currentSmartReviewSelectedId = nextFilteredItems[0]?.id || currentSmartReviewSelectedId;
      renderSmartReviewView();
    };
  });

  container.querySelectorAll("[data-smart-select]").forEach(row => {
    row.onclick = () => {
      currentSmartReviewSelectedId = row.getAttribute("data-smart-select");
      renderSmartReviewView();
    };
  });

  container.querySelectorAll("[data-smart-speak]").forEach(button => {
    button.onclick = (e) => {
      e.stopPropagation();
      speakJapanese(button.getAttribute("data-smart-speak") || "");
    };
  });

  container.querySelectorAll("[data-smart-quiz-one]").forEach(button => {
    button.onclick = (e) => {
      e.stopPropagation();
      const vocabId = button.getAttribute("data-smart-quiz-one");
      if (vocabId) startQuizWithVocabIds([vocabId], "Đã chọn 1 từ để ôn theo lịch.", false, true);
    };
  });

  const startFilterBtn = document.getElementById("smart-review-start-filter-btn");
  if (startFilterBtn) {
    startFilterBtn.onclick = () => {
      const vocabIds = filterSmartReviewItems(getAllSmartReviewItems(), currentSmartReviewFilter)
        .slice(0, 50)
        .map(item => item.id);
      startQuizWithVocabIds(vocabIds, `Đã chọn ${vocabIds.length} ${getSmartFilterLabel(currentSmartReviewFilter)}.`, false, true);
    };
  }
}

// 3. Quản lý Dự án (Projects List)
function setupProjectActions() {
  const createModal = document.getElementById("project-modal");
  const openModalBtn = document.getElementById("open-create-project-modal-btn");
  const closeModalBtn = document.getElementById("close-project-modal-btn");
  const projectForm = document.getElementById("project-form");

  openModalBtn.addEventListener("click", () => {
    document.getElementById("project-modal-title").textContent = "➕ Tạo Dự Án Mới";
    document.getElementById("project-modal-id").value = "";
    projectForm.reset();
    createModal.classList.add("active");
  });

  closeModalBtn.addEventListener("click", () => {
    createModal.classList.remove("active");
  });

  projectForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const id = document.getElementById("project-modal-id").value;
    const name = document.getElementById("project-modal-name").value;
    const desc = document.getElementById("project-modal-desc").value;

    if (id) {
      updateProjectInfo(id, name, desc);
    } else {
      const newProj = addProject(name, desc);
      if (newProj && newProj.id) {
        localStorage.setItem("last_selected_project_id", newProj.id);
      }
    }

    createModal.classList.remove("active");
    renderProjectList();
  });
}

function renderProjectList() {
  const projects = getProjects();
  const container = document.getElementById("project-list-container");
  container.innerHTML = "";

  if (projects.length === 0) {
    container.innerHTML = `
      <div class="glass-panel" style="grid-column: 1/-1; text-align: center; padding: 3rem;">
        <p style="font-size: 1.2rem; color: var(--ink-soft); margin-bottom: 1.5rem; font-family: var(--font-serif);">Bạn chưa có dự án học tập nào.</p>
        <button class="btn btn-primary" onclick="document.getElementById('open-create-project-modal-btn').click()">Tạo dự án đầu tiên</button>
      </div>
    `;
    return;
  }

  projects.forEach(p => {
    const card = document.createElement("div");
    card.className = "glass-panel project-card";
    
    card.innerHTML = `
      <div class="project-card-header">
        <div>
          <h3 class="project-card-title">${escapeHtml(p.name)}</h3>
          <p class="project-card-desc">${escapeHtml(p.description || "Không có mô tả.")}</p>
        </div>
        <span class="project-card-badge">${p.vocab.length} từ</span>
      </div>
      <div class="project-card-footer">
        <span>Nhấp để quản lý chi tiết</span>
        <div class="project-actions" onclick="event.stopPropagation();">
          <button class="btn btn-secondary btn-icon edit-proj-btn" data-id="${escapeHtml(p.id)}" title="Sửa tên/mô tả" style="width:30px; height:30px;">✏️</button>
          <button class="btn btn-danger btn-icon delete-proj-btn" data-id="${escapeHtml(p.id)}" title="Xóa dự án" style="width:30px; height:30px;">🗑️</button>
        </div>
      </div>
    `;

    card.addEventListener("click", () => {
      showProjectDetail(p.id);
    });

    container.appendChild(card);
  });

  // Đăng ký sự kiện Sửa/Xóa dự án trên card
  document.querySelectorAll(".edit-proj-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const projId = btn.getAttribute("data-id");
      const proj = getProjectById(projId);
      if (proj) {
        document.getElementById("project-modal-title").textContent = "✏️ Sửa Thông Tin Dự Án";
        document.getElementById("project-modal-id").value = proj.id;
        document.getElementById("project-modal-name").value = proj.name;
        document.getElementById("project-modal-desc").value = proj.description;
        document.getElementById("project-modal").classList.add("active");
      }
    });
  });

  document.querySelectorAll(".delete-proj-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const projId = btn.getAttribute("data-id");
      const proj = getProjectById(projId);
      if (proj) {
        if (confirm(`Bạn có chắc chắn muốn xóa dự án "${proj.name}"? Toàn bộ từ vựng bên trong sẽ bị mất.`)) {
          deleteProject(projId);
          renderProjectList();
        }
      }
    });
  });
}

// 4. Chi tiết dự án (Project Detail)
function showProjectDetail(projectId, options = {}) {
  currentProjectId = projectId;
  // Đồng bộ dự án đang xem vào last_selected_project_id để mặc định khi tra từ điển
  localStorage.setItem("last_selected_project_id", projectId);
  switchView("project-detail-view", options);
  renderProjectDetail();
}

function setupProjectVocabDragSort(project) {
  if (cleanupProjectVocabDragSort) {
    cleanupProjectVocabDragSort();
    cleanupProjectVocabDragSort = null;
  }

  const rows = Array.from(document.querySelectorAll(".project-vocab-row"));
  if (!project || rows.length < 2) return;

  let pressState = null;
  let dragState = null;
  const dragStartPx = 3;
  const rowsById = new Map(rows.map(row => [row.getAttribute("data-vocab-id"), row]));
  const originalOrderNumbers = new Map(rows.map(row => [
    row.getAttribute("data-vocab-id"),
    row.querySelector(".vocab-order-number")?.textContent || ""
  ]));

  const clearDropState = () => {
    document.querySelectorAll(".project-vocab-row").forEach(row => {
      row.classList.remove("drag-over-before", "drag-over-after");
    });
  };

  const getPoint = (event) => {
    const touch = event.touches?.[0] || event.changedTouches?.[0];
    return {
      x: touch ? touch.clientX : event.clientX,
      y: touch ? touch.clientY : event.clientY
    };
  };

  const isInteractiveTarget = (target) => {
    return !!target.closest("button, a, input, textarea, select, label, [contenteditable='true']");
  };

  const getInsertAfter = (row, point) => {
    const rect = row.getBoundingClientRect();
    return point.y > rect.top + rect.height / 2;
  };

  const getTargetPlacement = (point) => {
    const availableRows = rows.filter(row => row !== dragState?.draggedRow);
    if (!availableRows.length) return null;

    for (const row of availableRows) {
      const rect = row.getBoundingClientRect();
      if (point.y < rect.top) {
        return { row, insertAfter: false };
      }
      if (point.y <= rect.bottom) {
        return { row, insertAfter: getInsertAfter(row, point) };
      }
    }

    return {
      row: availableRows[availableRows.length - 1],
      insertAfter: true
    };
  };

  const createDragPreview = (row, rect) => {
    const preview = document.createElement("div");
    preview.className = "project-vocab-drag-preview";
    preview.style.width = `${rect.width}px`;
    preview.style.gridTemplateColumns = Array.from(row.children)
      .map(cell => `${Math.max(52, cell.getBoundingClientRect().width)}px`)
      .join(" ");

    Array.from(row.children).forEach(cell => {
      const previewCell = document.createElement("div");
      previewCell.className = "project-vocab-drag-preview-cell";
      previewCell.innerHTML = cell.innerHTML;
      preview.appendChild(previewCell);
    });

    document.body.appendChild(preview);
    return preview;
  };

  const createDropPlaceholder = (row, rect) => {
    const placeholder = document.createElement("tr");
    placeholder.className = "project-vocab-drop-placeholder";

    const cell = document.createElement("td");
    cell.colSpan = row.children.length || 7;

    const gap = document.createElement("div");
    gap.className = "project-vocab-drop-gap";
    gap.style.height = `${Math.max(52, rect.height)}px`;

    const label = document.createElement("span");
    label.className = "project-vocab-drop-label";
    gap.appendChild(label);

    cell.appendChild(gap);
    placeholder.appendChild(cell);
    return placeholder;
  };

  const setOrderNumber = (row, number, isLive = false) => {
    const el = row?.querySelector(".vocab-order-number");
    if (!el) return;
    el.textContent = String(number);
    el.classList.toggle("is-live-order", isLive);
  };

  const setPreviewOrderNumber = (number) => {
    const el = dragState?.preview?.querySelector(".vocab-order-number");
    if (!el) return;
    el.textContent = String(number);
    el.classList.add("is-live-order");
  };

  const setPlaceholderOrderNumber = (number) => {
    const label = dragState?.placeholder?.querySelector(".project-vocab-drop-label");
    if (label) {
      label.textContent = `Vị trí #${number}`;
    }
  };

  const restoreOrderNumbers = () => {
    rows.forEach(row => {
      const id = row.getAttribute("data-vocab-id");
      const number = originalOrderNumbers.get(id);
      const el = row.querySelector(".vocab-order-number");
      if (el && number) {
        el.textContent = number;
        el.classList.remove("is-live-order");
      }
    });
  };

  const updateLiveOrderNumbers = () => {
    if (!dragState?.placeholder) return;

    const parent = dragState.placeholder.parentElement;
    if (!parent) return;

    const tentativeIds = [];
    Array.from(parent.children).forEach(child => {
      if (child === dragState.placeholder) {
        tentativeIds.push(dragState.draggedId);
        return;
      }

      if (!child.classList?.contains("project-vocab-row")) return;
      const id = child.getAttribute("data-vocab-id");
      if (id && id !== dragState.draggedId) {
        tentativeIds.push(id);
      }
    });

    tentativeIds.forEach((id, index) => {
      const number = index + 1;
      if (id === dragState.draggedId) {
        setPreviewOrderNumber(number);
        setPlaceholderOrderNumber(number);
        return;
      }

      setOrderNumber(rowsById.get(id), number, true);
    });
  };

  const updateDragPreview = (point) => {
    if (!dragState?.preview) return;

    const maxX = Math.max(8, window.innerWidth - dragState.width - 8);
    const maxY = Math.max(8, window.innerHeight - dragState.height - 8);
    const x = Math.min(maxX, Math.max(8, point.x - dragState.offsetX));
    const y = Math.min(maxY, Math.max(8, point.y - dragState.offsetY));

    dragState.preview.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(-0.35deg)`;
  };

  const updateDropTarget = (point) => {
    if (!dragState) return;

    clearDropState();
    const placement = getTargetPlacement(point);

    if (!placement) {
      dragState.targetId = null;
      dragState.insertAfter = false;
      updateLiveOrderNumbers();
      return;
    }

    const { row, insertAfter } = placement;
    const parent = row.parentElement;
    if (parent && dragState.placeholder) {
      parent.insertBefore(dragState.placeholder, insertAfter ? row.nextSibling : row);
    }

    row.classList.toggle("drag-over-before", !insertAfter);
    row.classList.toggle("drag-over-after", insertAfter);
    dragState.targetId = row.getAttribute("data-vocab-id");
    dragState.insertAfter = insertAfter;
    updateLiveOrderNumbers();
  };

  const startDrag = (row, point) => {
    const draggedId = row.getAttribute("data-vocab-id");
    if (!draggedId) return;
    const rect = row.getBoundingClientRect();
    const startPoint = point || { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const offsetX = startPoint.x - rect.left;
    const offsetY = startPoint.y - rect.top;
    const preview = createDragPreview(row, rect);
    const placeholder = createDropPlaceholder(row, rect);

    dragState = {
      draggedId,
      draggedRow: row,
      preview,
      placeholder,
      offsetX,
      offsetY,
      width: rect.width,
      height: rect.height,
      targetId: null,
      insertAfter: false
    };
    row.classList.add("is-dragging");
    document.body.classList.add("vocab-row-dragging");
    row.parentElement?.insertBefore(placeholder, row.nextSibling);
    updateDragPreview(startPoint);
    updateDropTarget(startPoint);
  };

  const finishDrag = (shouldCommit) => {
    if (!dragState) {
      pressState = null;
      return;
    }

    const { draggedId, draggedRow, targetId, insertAfter, preview, placeholder } = dragState;
    dragState = null;
    pressState = null;
    preview?.classList.add("is-dropping");
    setTimeout(() => preview?.remove(), 120);
    placeholder?.remove();
    draggedRow?.classList.remove("is-dragging");
    clearDropState();
    document.body.classList.remove("vocab-row-dragging");

    if (!shouldCommit || !targetId || draggedId === targetId) {
      restoreOrderNumbers();
      return;
    }

    const orderedIds = (project.vocab || []).map(vocab => vocab.id);
    const draggedIndex = orderedIds.indexOf(draggedId);
    if (draggedIndex === -1) {
      restoreOrderNumbers();
      return;
    }

    orderedIds.splice(draggedIndex, 1);
    const targetIndex = orderedIds.indexOf(targetId);
    if (targetIndex === -1) {
      restoreOrderNumbers();
      return;
    }

    orderedIds.splice(insertAfter ? targetIndex + 1 : targetIndex, 0, draggedId);
    if (orderedIds.every((id, index) => id === (project.vocab || [])[index]?.id)) {
      restoreOrderNumbers();
      return;
    }

    const didReorder = reorderVocabInProject(project.id, orderedIds);
    if (didReorder) {
      renderProjectDetail();
    } else {
      restoreOrderNumbers();
    }
  };

  rows.forEach(row => {
    row.addEventListener("mousedown", (event) => {
      if (event.button !== 0 || isInteractiveTarget(event.target)) return;
      const point = getPoint(event);
      pressState = { row, startX: point.x, startY: point.y };
    });

    row.addEventListener("touchstart", (event) => {
      if (event.touches.length !== 1 || isInteractiveTarget(event.target)) return;
      const point = getPoint(event);
      pressState = { row, startX: point.x, startY: point.y };
    }, { passive: true });

    row.addEventListener("contextmenu", (event) => {
      if (!isInteractiveTarget(event.target)) {
        event.preventDefault();
      }
    });
  });

  const handleMove = (event) => {
    if (!pressState && !dragState) return;

    const point = getPoint(event);
    if (!dragState && pressState) {
      const distance = Math.hypot(point.x - pressState.startX, point.y - pressState.startY);
      if (distance < dragStartPx) {
        return;
      }

      event.preventDefault();
      startDrag(pressState.row, point);
      if (!dragState) {
        pressState = null;
        return;
      }
    }

    event.preventDefault();
    updateDragPreview(point);
    updateDropTarget(point);
  };

  const handleEnd = (event) => {
    if (dragState) {
      event.preventDefault();
      finishDrag(true);
      return;
    }

    pressState = null;
  };

  const handleCancel = () => finishDrag(false);

  document.addEventListener("mousemove", handleMove);
  document.addEventListener("mouseup", handleEnd);
  document.addEventListener("touchmove", handleMove, { passive: false });
  document.addEventListener("touchend", handleEnd, { passive: false });
  document.addEventListener("touchcancel", handleCancel, { passive: true });

  cleanupProjectVocabDragSort = () => {
    dragState?.placeholder?.remove();
    dragState?.preview?.remove();
    dragState?.draggedRow?.classList.remove("is-dragging");
    pressState = null;
    dragState = null;
    clearDropState();
    restoreOrderNumbers();
    document.body.classList.remove("vocab-row-dragging");
    document.removeEventListener("mousemove", handleMove);
    document.removeEventListener("mouseup", handleEnd);
    document.removeEventListener("touchmove", handleMove);
    document.removeEventListener("touchend", handleEnd);
    document.removeEventListener("touchcancel", handleCancel);
  };
}

function renderProjectDetail() {
  const proj = getProjectById(currentProjectId);
  if (!proj) {
    switchView("projects-view");
    return;
  }

  if (cleanupProjectVocabDragSort) {
    cleanupProjectVocabDragSort();
    cleanupProjectVocabDragSort = null;
  }

  document.getElementById("detail-project-title").textContent = proj.name;
  document.getElementById("detail-project-desc").textContent = proj.description || "Không có mô tả.";
  document.getElementById("detail-vocab-count").textContent = proj.vocab.length;

  const tableContainer = document.getElementById("vocab-table-container-placeholder");
  
  if (proj.vocab.length === 0) {
    tableContainer.innerHTML = `
      <div style="text-align: center; padding: 3rem; color: var(--ink-faint); font-family: var(--font-serif); font-size: 16px;">
        📭 Dự án này chưa có từ vựng nào. Hãy thêm từ vựng mới hoặc nhập hàng loạt từ file text!
      </div>
    `;
    document.getElementById("detail-start-quiz-btn").style.display = "none";
  } else {
    document.getElementById("detail-start-quiz-btn").style.display = "inline-flex";

    let tableHtml = `
      <div class="vocab-table-container">
        <table class="vocab-table">
          <thead>
            <tr>
              <th style="width: 64px; text-align: center;">STT</th>
              <th>Tiếng Nhật</th>
              <th>Romaji</th>
              <th>Nghĩa Tiếng Việt</th>
              <th style="text-align: center;">Đúng / Sai</th>
              <th style="text-align: center;">Độ Khó</th>
              <th style="text-align: right;">Hành động</th>
            </tr>
          </thead>
          <tbody>
    `;

    proj.vocab.forEach((v, index) => {
      let difficultyBadge = `<span class="vocab-badge badge-easy">${v.difficultyScore} (Dễ)</span>`;
      if (v.difficultyScore > 70) {
        difficultyBadge = `<span class="vocab-badge badge-hard">${v.difficultyScore} (Khó)</span>`;
      } else if (v.difficultyScore > 40) {
        difficultyBadge = `<span class="vocab-badge badge-medium">${v.difficultyScore} (Vừa)</span>`;
      }

      tableHtml += `
        <tr class="project-vocab-row" data-vocab-id="${escapeHtml(v.id)}" title="Ấn giữ dòng để kéo đổi vị trí">
          <td data-label="STT" class="vocab-order-cell">
            <span class="vocab-order-number">${(v.orderIndex ?? index) + 1}</span>
          </td>
          <td data-label="Tiếng Nhật" class="vocab-jp-cell">
            ${escapeHtml(cleanToKanaOnly(v.japanese))}
            <button class="btn btn-secondary speak-row-btn" data-text="${escapeHtml(cleanToKanaOnly(v.japanese))}" style="width:24px; height:24px; font-size:0.7rem; vertical-align:middle; padding:0; border:none; background:transparent; box-shadow:none; cursor:pointer;" title="Nghe phát âm">🔊</button>
          </td>
          <td data-label="Romaji" style="font-family: var(--font-mono); font-size: 0.95rem; color: var(--ink-soft);">${escapeHtml(v.romaji)}</td>
          <td data-label="Ý nghĩa">${escapeHtml(v.meaning)}</td>
          <td data-label="Đúng / Sai" style="text-align: center; font-size: 0.85rem; font-family: var(--font-mono);">
            <span style="color: var(--good); font-weight: bold;">✔️ ${v.correctCount}</span> / 
            <span style="color: var(--error); font-weight: bold;">❌ ${v.wrongCount}</span>
          </td>
          <td data-label="Độ khó" style="text-align: center;">${difficultyBadge}</td>
          <td data-label="Hành động" style="text-align: right;">
            <div style="display: flex; gap: 0.3rem; justify-content: flex-end;">
              <button class="btn btn-secondary btn-icon edit-vocab-btn" data-id="${escapeHtml(v.id)}" style="width:30px; height:30px;">✏️</button>
              <button class="btn btn-danger btn-icon delete-vocab-btn" data-id="${escapeHtml(v.id)}" style="width:30px; height:30px;">🗑️</button>
            </div>
          </td>
        </tr>
      `;
    });

    tableHtml += `
          </tbody>
        </table>
      </div>
    `;
    tableContainer.innerHTML = tableHtml;

    setupProjectVocabDragSort(proj);

    // Đăng ký sự kiện Sửa/Xóa từ vựng
    document.querySelectorAll(".edit-vocab-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const vocabId = btn.getAttribute("data-id");
        const vocab = proj.vocab.find(v => v.id === vocabId);
        if (vocab) {
          document.getElementById("vocab-modal-title").textContent = "✏️ Sửa Từ Vựng";
          document.getElementById("vocab-modal-id").value = vocab.id;
          document.getElementById("vocab-modal-japanese").value = vocab.japanese;
          document.getElementById("vocab-modal-romaji").value = vocab.romaji;
          document.getElementById("vocab-modal-meaning").value = vocab.meaning;
          document.getElementById("vocab-modal").classList.add("active");
        }
      });
    });

    document.querySelectorAll(".delete-vocab-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const vocabId = btn.getAttribute("data-id");
        const vocab = proj.vocab.find(v => v.id === vocabId);
        if (vocab) {
          if (confirm(`Bạn có chắc muốn xóa từ "${vocab.japanese}" khỏi dự án này?`)) {
            deleteVocabFromProject(currentProjectId, vocabId);
            renderProjectDetail();
          }
        }
      });
    });

    // Đăng ký phát âm cho dòng
    document.querySelectorAll(".speak-row-btn").forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        speakJapanese(btn.getAttribute("data-text"));
      };
    });
  }
}

function setupVocabActions() {
  const vocabModal = document.getElementById("vocab-modal");
  const openVocabModalBtn = document.getElementById("open-add-vocab-modal-btn");
  const closeVocabModalBtn = document.getElementById("close-vocab-modal-btn");
  const vocabForm = document.getElementById("vocab-form");
  const vocabJapaneseInput = document.getElementById("vocab-modal-japanese");
  if (vocabJapaneseInput) {
    bindKanaInput(vocabJapaneseInput, { mode: "kana" });
  }

  openVocabModalBtn.addEventListener("click", () => {
    document.getElementById("vocab-modal-title").textContent = "➕ Thêm Từ Vựng Mới";
    document.getElementById("vocab-modal-id").value = "";
    vocabForm.reset();
    vocabModal.classList.add("active");
    setTimeout(() => document.getElementById("vocab-modal-japanese").focus(), 100);
  });

  closeVocabModalBtn.addEventListener("click", () => {
    vocabModal.classList.remove("active");
  });

  vocabForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const id = document.getElementById("vocab-modal-id").value;
    const japanese = document.getElementById("vocab-modal-japanese").value;
    const romaji = document.getElementById("vocab-modal-romaji").value;
    const meaning = document.getElementById("vocab-modal-meaning").value;

    const vocabData = { japanese, romaji, meaning };

    if (id) {
      updateVocabInProject(currentProjectId, id, vocabData);
    } else {
      addVocabToProject(currentProjectId, vocabData);
    }

    vocabModal.classList.remove("active");
    renderProjectDetail();
  });

  document.getElementById("back-to-projects-btn").onclick = () => {
    switchView("projects-view");
  };

  document.getElementById("detail-start-quiz-btn").onclick = () => {
    switchView("quiz-setup-view");
    setupQuizConfig(currentProjectId);
  };

  document.getElementById("detail-edit-project-btn").onclick = () => {
    const proj = getProjectById(currentProjectId);
    if (proj) {
      document.getElementById("project-modal-title").textContent = "✏️ Sửa Thông Tin Dự Án";
      document.getElementById("project-modal-id").value = proj.id;
      document.getElementById("project-modal-name").value = proj.name;
      document.getElementById("project-modal-desc").value = proj.description;
      document.getElementById("project-modal").classList.add("active");
    }
  };

  document.getElementById("detail-delete-project-btn").onclick = () => {
    const proj = getProjectById(currentProjectId);
    if (proj) {
      if (confirm(`Bạn có chắc chắn muốn xóa dự án "${proj.name}"? Toàn bộ từ vựng bên trong sẽ bị mất.`)) {
        deleteProject(currentProjectId);
        switchView("projects-view");
      }
    }
  };

  const importModal = document.getElementById("bulk-import-modal");
  const openImportBtn = document.getElementById("open-import-modal-btn");
  const closeImportBtn = document.getElementById("close-import-modal-btn");
  const importForm = document.getElementById("bulk-import-form");

  openImportBtn.onclick = () => {
    importForm.reset();
    importModal.classList.add("active");
  };

  closeImportBtn.onclick = () => {
    importModal.classList.remove("active");
  };

  importForm.onsubmit = (e) => {
    e.preventDefault();
    const data = document.getElementById("bulk-import-textarea").value;
    const lines = data.split("\n");
    let count = 0;

    lines.forEach(line => {
      if (!line.trim()) return;
      const parts = line.split("|");
      if (parts.length >= 3) {
        const japanese = parts[0].trim();
        const romaji = parts[1].trim();
        const meaning = parts[2].trim();

        if (japanese && romaji && meaning) {
          addVocabToProject(currentProjectId, { japanese, romaji, meaning });
          count++;
        }
      }
    });

    alert(`Đã nhập thành công ${count} từ vựng mới.`);
    importModal.classList.remove("active");
    renderProjectDetail();
  };
}

// 5. Ôn tập từ yếu (Weak Vocab Review View)
function renderWeakVocabView() {
  const weakVocab = getWeakVocab(null, 30);
  const tableContainer = document.getElementById("weak-vocab-table-container");
  const startBtn = document.getElementById("weak-start-quiz-btn");

  if (weakVocab.length === 0) {
    tableContainer.innerHTML = `
      <div style="text-align: center; padding: 4rem; color: var(--ink-faint); font-family: var(--font-serif); font-size: 16px;">
        🎉 Bạn không có từ vựng nào yếu hoặc chưa nhớ! Hãy vào phần kiểm tra để khám phá thêm.
      </div>
    `;
    startBtn.style.display = "none";
    return;
  }

  startBtn.style.display = "inline-flex";

  let tableHtml = `
    <div class="vocab-table-container">
      <table class="vocab-table">
        <thead>
          <tr>
            <th style="width: 60px; text-align: center;">STT</th>
            <th>Tiếng Nhật</th>
            <th>Romaji</th>
            <th>Nghĩa Tiếng Việt</th>
            <th>Dự án nguồn</th>
            <th style="text-align: center;">Tỉ lệ Đúng / Sai</th>
            <th style="text-align: center;">Mức yếu</th>
            <th style="text-align: center;">Lý do</th>
          </tr>
        </thead>
        <tbody>
  `;

  weakVocab.forEach((v, index) => {
    const analysis = v.weakAnalysis || getWeakAnalysis(v);

    tableHtml += `
      <tr class="weak-vocab-row" data-weak-vocab-id="${escapeHtml(v.id)}" title="Bấm để xem phân tích chi tiết">
        <td data-label="STT" style="text-align: center; font-family: var(--font-mono); font-size: 0.95rem; color: var(--ink-soft);">${index + 1}</td>
        <td data-label="Tiếng Nhật" class="vocab-jp-cell">
          ${escapeHtml(cleanToKanaOnly(v.japanese))}
          <button class="btn btn-secondary speak-row-btn" data-text="${escapeHtml(cleanToKanaOnly(v.japanese))}" style="width:24px; height:24px; font-size:0.7rem; vertical-align:middle; padding:0; border:none; background:transparent; box-shadow:none; cursor:pointer;" title="Nghe phát âm">🔊</button>
        </td>
        <td data-label="Romaji" style="font-family: var(--font-mono); font-size: 0.95rem; color: var(--ink-soft);">${escapeHtml(v.romaji)}</td>
        <td data-label="Ý nghĩa">${escapeHtml(v.meaning)}</td>
        <td data-label="Dự án" style="color: var(--ink-faint); font-size: 13px;">${escapeHtml(v.projectName)}</td>
        <td data-label="Đúng / Sai" style="text-align: center; font-size: 0.85rem; font-family: var(--font-mono);">
          <span style="color: var(--good); font-weight: bold;">✔️ ${v.correctCount}</span> / 
          <span style="color: var(--error); font-weight: bold;">❌ ${v.wrongCount}</span>
        </td>
        <td data-label="Mức yếu" style="text-align: center;">${getWeakLevelBadgeHtml(analysis)}</td>
        <td data-label="Lý do" style="text-align: center;">
          <button type="button" class="weak-reason-view-btn" data-weak-detail-id="${escapeHtml(v.id)}" title="${escapeHtml(getWeakReasonSummary(analysis, 3))}">Xem</button>
        </td>
      </tr>
    `;
  });

  tableHtml += `
        </tbody>
      </table>
    </div>
  `;
  tableContainer.innerHTML = tableHtml;

  document.querySelectorAll(".speak-row-btn").forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      speakJapanese(btn.getAttribute("data-text"));
    };
  });

  document.querySelectorAll(".weak-vocab-row").forEach(row => {
    row.onclick = () => {
      openWeakVocabDetailModal(row.getAttribute("data-weak-vocab-id"));
    };
  });

  document.querySelectorAll(".weak-reason-view-btn").forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      openWeakVocabDetailModal(btn.getAttribute("data-weak-detail-id"));
    };
  });

  startBtn.onclick = () => {
    const vocabIds = weakVocab.map(v => v.id);
    startQuizWithVocabIds(vocabIds, `Đã chọn ${vocabIds.length} từ yếu/cần theo dõi để kiểm tra.`);
  };
}

function getVocabWithProjectById(vocabId) {
  const projects = getProjects();
  for (const project of projects) {
    const vocab = (project.vocab || []).find(v => v.id === vocabId);
    if (vocab) {
      return {
        ...vocab,
        projectId: project.id,
        projectName: project.name
      };
    }
  }
  return null;
}

function getAnswerStateLabel(state) {
  const labels = {
    correct: "Đúng",
    correct_retry: "Đúng sau gợi ý",
    wrong: "Sai",
    revealed: "Xem đáp án",
    unanswered: "Chưa trả lời"
  };
  return labels[state] || state || "Không rõ";
}

function getWeakHistoryForDisplay(vocab) {
  const answerHistory = Array.isArray(vocab.answerHistory) ? vocab.answerHistory : [];
  if (answerHistory.length > 0) {
    return answerHistory.slice(-20);
  }

  const times = Array.isArray(vocab.historyTimes) ? vocab.historyTimes : [];
  return times.slice(-20).map((timeSpentSec, index) => ({
    at: vocab.lastTested || 0,
    state: index === times.length - 1 ? vocab.lastAnswerState : "unanswered",
    timeSpentSec
  }));
}

function buildWeakTimeTrendSvg(history) {
  if (!history.length) {
    return `
      <div class="weak-detail-empty-chart">
        Chưa có đủ lịch sử từng lần trả lời để vẽ biểu đồ.
      </div>
    `;
  }

  const width = 640;
  const height = 210;
  const left = 42;
  const right = 610;
  const top = 24;
  const bottom = 176;
  const chartWidth = right - left;
  const chartHeight = bottom - top;
  const maxTime = Math.max(3, ...history.map(item => item.timeSpentSec || 0));
  const points = history.map((item, index) => {
    const x = history.length === 1 ? left + chartWidth / 2 : left + (index / (history.length - 1)) * chartWidth;
    const y = bottom - ((item.timeSpentSec || 0) / maxTime) * chartHeight;
    return { x, y, item, index };
  });
  const path = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
  const colorByState = {
    correct: "var(--good)",
    correct_retry: "var(--warning)",
    wrong: "var(--error)",
    revealed: "var(--error)",
    unanswered: "var(--ink-faint)"
  };

  return `
    <svg class="weak-detail-line-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Biểu đồ thời gian phản xạ">
      <rect x="0" y="0" width="${width}" height="${height}" rx="8" class="weak-chart-bg" />
      ${[0, 0.5, 1].map(tick => {
        const y = bottom - tick * chartHeight;
        const label = `${Math.round(maxTime * tick)}s`;
        return `
          <line x1="${left}" y1="${y.toFixed(1)}" x2="${right}" y2="${y.toFixed(1)}" class="weak-chart-grid" />
          <text x="12" y="${(y + 4).toFixed(1)}" class="weak-chart-axis">${label}</text>
        `;
      }).join("")}
      <path d="${path}" class="weak-chart-line" />
      ${points.map(point => `
        <circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="5" fill="${colorByState[point.item.state] || "var(--ink-faint)"}" />
        <text x="${point.x.toFixed(1)}" y="198" text-anchor="middle" class="weak-chart-axis">${point.index + 1}</text>
      `).join("")}
    </svg>
  `;
}

function buildWeakResponseBars(history) {
  if (!history.length) {
    return `<div class="weak-detail-empty-chart">Chưa có dữ liệu phản xạ.</div>`;
  }

  const maxTime = Math.max(3, ...history.map(item => item.timeSpentSec || 0));
  return `
    <div class="weak-detail-bars">
      ${history.map(item => {
        const height = clampUiNumber(((item.timeSpentSec || 0) / maxTime) * 100, 8, 100);
        const stateClass = item.state === "correct" ? "correct" : item.state === "correct_retry" ? "retry" : "wrong";
        return `<i class="${stateClass}" style="height: ${height}%;" title="${getAnswerStateLabel(item.state)} · ${(item.timeSpentSec || 0).toFixed(1)}s"></i>`;
      }).join("")}
    </div>
  `;
}

function openWeakVocabDetailModal(vocabId) {
  const modal = document.getElementById("weak-vocab-detail-modal");
  const body = document.getElementById("weak-vocab-detail-body");
  if (!modal || !body) return;

  const vocab = getVocabWithProjectById(vocabId);
  if (!vocab) return;

  const analysis = getWeakAnalysis(vocab);
  const history = getWeakHistoryForDisplay(vocab);
  const correctEvents = history.length ? history.filter(item => item.state === "correct").length : (vocab.correctCount || 0);
  const retryCount = history.filter(item => item.state === "correct_retry").length;
  const wrongEvents = history.length
    ? history.filter(item => item.state === "wrong" || item.state === "revealed").length
    : (vocab.wrongCount || 0);
  const eventTotal = Math.max(1, correctEvents + retryCount + wrongEvents);
  const correctPercent = Math.round((correctEvents / eventTotal) * 100);
  const retryPercent = Math.round((retryCount / eventTotal) * 100);
  const wrongPercent = Math.max(0, 100 - correctPercent - retryPercent);
  const positiveReasons = analysis.reasons.filter(reason => reason.points > 0);
  const discountReasons = analysis.reasons.filter(reason => reason.points < 0);

  body.innerHTML = `
    <div class="weak-detail-header">
      <div>
        <span class="smart-review-kicker">${escapeHtml(vocab.projectName || "Không rõ dự án")}</span>
        <h2>${escapeHtml(cleanToKanaOnly(vocab.japanese))}</h2>
        <p>${escapeHtml(vocab.romaji)} · ${escapeHtml(vocab.meaning)}</p>
      </div>
      <div class="weak-detail-score">
        ${getWeakLevelBadgeHtml(analysis)}
        <strong>${analysis.weaknessScore}</strong>
        <span>điểm yếu</span>
      </div>
    </div>

    <div class="weak-detail-grid">
      <div class="weak-detail-metric">
        <span>Mastery</span>
        <strong>${Math.round(analysis.metrics.masteryScore || 0)}%</strong>
        <small>Điểm thuộc hiện tại</small>
      </div>
      <div class="weak-detail-metric">
        <span>Độ khó</span>
        <strong>${vocab.difficultyScore || 0}</strong>
        <small>Difficulty score</small>
      </div>
      <div class="weak-detail-metric">
        <span>Tỷ lệ sai 60/40</span>
        <strong>${Math.round((analysis.metrics.weightedErrorRate || 0) * 100)}%</strong>
        <small>60% gần đây, 40% tổng thể</small>
      </div>
      <div class="weak-detail-metric">
        <span>Phản xạ 60/40</span>
        <strong>${analysis.metrics.weightedAvgTime ? analysis.metrics.weightedAvgTime.toFixed(1) + "s" : "0s"}</strong>
        <small>Thời gian có trọng số</small>
      </div>
    </div>

    <div class="weak-detail-layout">
      <section class="weak-detail-panel weak-reasons-panel">
        <div class="weak-detail-panel-head">
          <h3>Lý do xếp nhóm</h3>
        </div>
        <div class="weak-reason-list">
          ${positiveReasons.length ? positiveReasons.map(reason => `
            <div class="weak-reason-item">
              <strong>+${reason.points} · ${escapeHtml(reason.label)}</strong>
              <span>${escapeHtml(reason.detail)}</span>
            </div>
          `).join("") : `<div class="weak-reason-item muted"><span>Không có lý do rủi ro lớn.</span></div>`}
          ${discountReasons.map(reason => `
            <div class="weak-reason-item discount">
              <strong>${reason.points} · ${escapeHtml(reason.label)}</strong>
              <span>${escapeHtml(reason.detail)}</span>
            </div>
          `).join("")}
        </div>
      </section>

      <section class="weak-detail-panel weak-ratio-panel">
        <div class="weak-detail-panel-head">
          <h3>Tỷ lệ trả lời</h3>
        </div>
        <div class="weak-donut-row">
          <div class="weak-donut" style="--correct: ${correctPercent}; --retry: ${retryPercent};"></div>
          <div class="weak-donut-legend">
            <span><i class="correct"></i>Đúng: ${vocab.correctCount || 0}</span>
            <span><i class="retry"></i>Đúng sau gợi ý: ${retryCount}</span>
            <span><i class="wrong"></i>Sai/xem đáp án: ${wrongEvents}</span>
            <small>Sai còn lại: ${wrongPercent}%</small>
          </div>
        </div>
      </section>
    </div>

    <section class="weak-detail-panel">
      <div class="weak-detail-panel-head">
        <h3>Đường phản xạ</h3>
        <span>Lần gần đây nhất nằm bên phải</span>
      </div>
      ${buildWeakTimeTrendSvg(history)}
    </section>

    <section class="weak-detail-panel">
      <div class="weak-detail-panel-head">
        <h3>Cột thời gian</h3>
      </div>
      ${buildWeakResponseBars(history)}
    </section>

    <section class="weak-detail-panel">
      <div class="weak-detail-panel-head">
        <h3>Lịch sử trả lời</h3>
      </div>
      <div class="weak-history-list">
        ${history.length ? history.slice().reverse().map((item, index) => `
          <div class="weak-history-item ${item.state}">
            <span>#${history.length - index}</span>
            <strong>${escapeHtml(getAnswerStateLabel(item.state))}</strong>
            <small>${item.at ? escapeHtml(formatSmartDateTime(item.at)) : "Chưa có thời gian"} · ${(item.timeSpentSec || 0).toFixed(1)}s</small>
          </div>
        `).join("") : `<div class="weak-detail-empty-chart">Chưa có lịch sử trả lời chi tiết.</div>`}
      </div>
    </section>
  `;

  const closeWeakDetailModal = () => {
    modal.classList.remove("active");
  };

  document.getElementById("close-weak-detail-modal-btn").onclick = closeWeakDetailModal;
  modal.onclick = (e) => {
    if (e.target === modal) {
      closeWeakDetailModal();
    }
  };
  modal.classList.add("active");
}

// 6. Cấu hình bài kiểm tra (Quiz Setup View)
let currentPickerProjectId = "all";

function updateQuizSelectedSummaryText({ persist = true } = {}) {
  const projects = getProjects();
  const allVocabs = [];
  projects.forEach(p => {
    if (p.vocab) {
      p.vocab.forEach(v => allVocabs.push(v));
    }
  });

  const selectedCount = quizSelectedVocabIds.length;
  const totalCount = allVocabs.length;

  const summarySpan = document.getElementById("quiz-selected-summary");
  const infoSpan = document.getElementById("quiz-selected-info");

  if (summarySpan) {
    if (selectedCount === 0) {
      summarySpan.textContent = "Không chọn từ nào";
    } else if (selectedCount === totalCount) {
      summarySpan.textContent = `Tất cả từ vựng (${selectedCount} từ)`;
    } else {
      summarySpan.textContent = `Đã chọn ${selectedCount}/${totalCount} từ`;
    }
  }

  if (infoSpan) {
    infoSpan.textContent = `(Hiện tại đang chọn: ${selectedCount} từ)`;
  }

  // Nếu có multiplier khác custom, tự động cập nhật số câu hỏi
  if (typeof quizMultiplier !== "undefined" && quizMultiplier !== "custom") {
    const countInput = document.getElementById("quiz-setup-count");
    if (countInput) {
      countInput.value = selectedCount * quizMultiplier;
      if (persist) saveCurrentQuizConfig();
    }
  }
}

function updateMultiplierButtonsUI() {
  const buttons = document.querySelectorAll(".quiz-multiplier-buttons .multiplier-btn");
  buttons.forEach(btn => {
    const isCustomBtn = btn.id === "multiplier-custom-btn";
    const mulVal = btn.getAttribute("data-mul");
    
    let isActive = false;
    if (quizMultiplier === "custom" && isCustomBtn) {
      isActive = true;
    } else if (quizMultiplier !== "custom" && !isCustomBtn && parseInt(mulVal) === quizMultiplier) {
      isActive = true;
    }
    
    if (isActive) {
      btn.style.background = "var(--accent)";
      btn.style.color = "white";
      btn.style.borderColor = "var(--accent)";
      btn.style.fontWeight = "bold";
    } else {
      btn.style.background = "var(--field)";
      btn.style.color = "var(--ink)";
      btn.style.borderColor = "var(--line-strong)";
      btn.style.fontWeight = "";
    }
  });
}

function renderPickerProjects() {
  const projects = getProjects();
  const listContainer = document.getElementById("picker-projects-list");
  if (!listContainer) return;

  listContainer.innerHTML = "";

  // 1. "Tất cả dự án" item
  const totalVocabCount = projects.reduce((acc, p) => acc + (p.vocab ? p.vocab.length : 0), 0);
  const totalSelectedCount = projects.reduce((acc, p) => acc + ((p.vocab || []).filter(v => tempSelectedVocabIds.includes(v.id)).length), 0);
  const allItem = document.createElement("button");
  allItem.className = `picker-project-item ${currentPickerProjectId === "all" ? "active" : ""} ${totalSelectedCount > 0 ? "has-selection" : ""}`;
  allItem.type = "button";
  allItem.innerHTML = `<span>🌐 Tất cả dự án</span> <span style="font-size: 11px; opacity: 0.7;">(${totalSelectedCount > 0 ? `${totalSelectedCount}/` : ""}${totalVocabCount})</span>`;
  allItem.addEventListener("click", () => {
    selectPickerProject("all");
  });
  listContainer.appendChild(allItem);

  // 2. Individual projects
  projects.forEach(p => {
    const vocabCount = p.vocab ? p.vocab.length : 0;
    const selectedCount = (p.vocab || []).filter(v => tempSelectedVocabIds.includes(v.id)).length;
    const item = document.createElement("button");
    item.className = `picker-project-item ${currentPickerProjectId === p.id ? "active" : ""} ${selectedCount > 0 ? "has-selection" : ""}`;
    item.type = "button";
    item.innerHTML = `<span>📁 ${escapeHtml(p.name)}</span> <span style="font-size: 11px; opacity: 0.7;">(${selectedCount > 0 ? `${selectedCount}/` : ""}${vocabCount})</span>`;
    item.addEventListener("click", () => {
      selectPickerProject(p.id);
    });
    listContainer.appendChild(item);
  });
}

function selectPickerProject(projectId) {
  currentPickerProjectId = projectId;
  
  const titleEl = document.getElementById("picker-current-project-title");
  const projects = getProjects();
  if (titleEl) {
    if (projectId === "all") {
      titleEl.textContent = "Tất cả dự án";
    } else {
      const p = projects.find(proj => proj.id === projectId);
      titleEl.textContent = p ? p.name : "";
    }
  }

  renderPickerProjects();
  renderPickerWords();
  updatePickerActionsState();
}

let collapsedPickerProjects = {};

function getCurrentPickerWords() {
  const projects = getProjects();
  const words = [];

  if (currentPickerProjectId === "all") {
    projects.forEach(p => {
      if (p.vocab) {
        p.vocab.forEach(v => words.push(v));
      }
    });
  } else {
    const p = projects.find(proj => proj.id === currentPickerProjectId);
    if (p && p.vocab) {
      p.vocab.forEach(v => words.push(v));
    }
  }

  return words;
}

function createWordCard(v, displayIndex, projectName) {
  const isChecked = tempSelectedVocabIds.includes(v.id);
  
  const itemDiv = document.createElement("div");
  itemDiv.className = "picker-word-card";
  itemDiv.style.display = "flex";
  itemDiv.style.alignItems = "center";
  itemDiv.style.justifyContent = "space-between";
  itemDiv.style.padding = "4px 8px";
  itemDiv.style.border = isChecked ? "1px solid var(--accent)" : "1px solid var(--line-strong)";
  itemDiv.style.borderRadius = "var(--radius-sm, 4px)";
  itemDiv.style.background = isChecked ? "var(--accent-soft)" : "rgba(255, 255, 255, 0.25)";
  itemDiv.style.cursor = "pointer";
  itemDiv.style.transition = "all 0.2s ease";
  itemDiv.style.userSelect = "none";

  itemDiv.addEventListener("click", () => {
    const checked = tempSelectedVocabIds.includes(v.id);
    if (!checked) {
      tempSelectedVocabIds.push(v.id);
    } else {
      tempSelectedVocabIds = tempSelectedVocabIds.filter(id => id !== v.id);
    }
    updateTempSelectedCount();
    renderPickerProjects();
    renderPickerWords();
  });

  const wordInfo = document.createElement("div");
  wordInfo.style.display = "flex";
  wordInfo.style.flexDirection = "column";

  const fixedDisplayIndex = (v.orderIndex ?? (displayIndex - 1)) + 1;
  const stt = `<span style="color: var(--ink-faint); font-size: 11px; margin-right: 4px;">#${fixedDisplayIndex}</span>`;
  
  const textSpan = document.createElement("span");
  textSpan.style.fontWeight = isChecked ? "600" : "500";
  textSpan.style.color = "var(--ink)";
  textSpan.innerHTML = `${stt} <span style="font-size: 14px; color: var(--accent);">${escapeHtml(v.japanese)}</span> <span style="color: var(--ink-soft); font-size: 11px; font-weight: normal; margin-left: 6px;">[${escapeHtml(v.romaji)}]</span>`;

  const meaningSpan = document.createElement("span");
  meaningSpan.style.fontSize = "11px";
  meaningSpan.style.color = "var(--ink-soft)";
  meaningSpan.textContent = v.meaning;

  wordInfo.appendChild(textSpan);
  wordInfo.appendChild(meaningSpan);

  const reviewStatus = getReviewStatus(v);
  if (reviewStatus.needsReview || reviewStatus.nextReviewAt > 0) {
    const reviewSpan = document.createElement("span");
    reviewSpan.style.marginTop = "3px";
    reviewSpan.innerHTML = getReviewBadgeHtml(v);
    wordInfo.appendChild(reviewSpan);
  }

  itemDiv.appendChild(wordInfo);

  if (currentPickerProjectId === "all") {
    const projTag = document.createElement("span");
    projTag.style.fontSize = "9px";
    projTag.style.padding = "2px 5px";
    projTag.style.background = "var(--field)";
    projTag.style.border = "1px solid var(--line)";
    projTag.style.borderRadius = "8px";
    projTag.style.color = "var(--ink-soft)";
    projTag.style.maxWidth = "80px";
    projTag.style.overflow = "hidden";
    projTag.style.textOverflow = "ellipsis";
    projTag.style.whiteSpace = "nowrap";
    projTag.textContent = projectName;
    itemDiv.appendChild(projTag);
  }

  return itemDiv;
}

function renderPickerWords() {
  const projects = getProjects();
  const listContainer = document.getElementById("picker-words-list");
  if (!listContainer) return;

  const scrollPos = listContainer.scrollTop;

  listContainer.innerHTML = "";

  if (currentPickerProjectId === "all") {
    let globalIndex = 0;
    
    projects.forEach(p => {
      if (!p.vocab || p.vocab.length === 0) return;

      const isCollapsed = collapsedPickerProjects[p.id] === true;

      // 1. Header cho từng dự án
      const headerDiv = document.createElement("div");
      headerDiv.className = "picker-project-group-header";
      headerDiv.style.gridColumn = "1 / -1";
      headerDiv.style.display = "flex";
      headerDiv.style.justifyContent = "space-between";
      headerDiv.style.alignItems = "center";
      headerDiv.style.padding = "5px 8px";
      headerDiv.style.marginTop = "6px";
      headerDiv.style.background = "var(--field)";
      headerDiv.style.border = "1px solid var(--line)";
      headerDiv.style.borderRadius = "var(--radius-sm, 4px)";
      headerDiv.style.fontWeight = "bold";
      headerDiv.style.fontSize = "12px";
      headerDiv.style.color = "var(--accent)";
      headerDiv.style.cursor = "pointer";
      headerDiv.style.userSelect = "none";
      headerDiv.style.transition = "background 0.2s";

      const projectSelectedCount = p.vocab.filter(v => tempSelectedVocabIds.includes(v.id)).length;
      if (projectSelectedCount > 0) {
        headerDiv.style.background = "var(--accent-soft)";
        headerDiv.style.borderColor = "rgba(188, 74, 50, 0.28)";
        headerDiv.style.opacity = "0.86";
      }

      headerDiv.innerHTML = `
        <span style="display: flex; align-items: center; gap: 6px;">
          📁 ${escapeHtml(p.name)} <span style="font-size: 11px; color: var(--ink-soft); font-weight: normal;">(Đã chọn ${projectSelectedCount}/${p.vocab.length} từ)</span>
        </span>
        <span style="font-size: 10px;">${isCollapsed ? "▶" : "▼"}</span>
      `;

      headerDiv.addEventListener("click", () => {
        collapsedPickerProjects[p.id] = !isCollapsed;
        renderPickerWords();
      });

      listContainer.appendChild(headerDiv);

      // 2. Render từ thuộc dự án này nếu không bị collapse
      if (!isCollapsed) {
        p.vocab.forEach(v => {
          globalIndex++;
          const wordCard = createWordCard(v, globalIndex, p.name);
          listContainer.appendChild(wordCard);
        });
      }
    });
  } else {
    // Chỉ xem 1 dự án cụ thể
    const p = projects.find(proj => proj.id === currentPickerProjectId);
    if (!p || !p.vocab || p.vocab.length === 0) {
      listContainer.innerHTML = `<div style="text-align: center; color: var(--ink-faint); padding: 2rem; font-size: 14px;">Không có từ vựng nào trong danh mục này</div>`;
      updatePickerActionsState();
      return;
    }

    p.vocab.forEach((v, index) => {
      const wordCard = createWordCard(v, index + 1, p.name);
      listContainer.appendChild(wordCard);
    });
  }

  listContainer.scrollTop = scrollPos;
  updatePickerActionsState();
}

function getPickerSmartFilterMatches(words = [], filter = "due") {
  return words.filter(v => {
    if (filter === "weak") return isVocabWeak(v);
    const status = getReviewStatus(v);
    if (filter === "overdue") return status.isOverdue;
    if (filter === "stale") return status.isStale;
    if (filter === "hard_correct") return status.isHardRecentCorrect;
    return status.needsReview;
  });
}

function updatePickerActionsState() {
  const projects = getProjects();
  const currentProject = currentPickerProjectId === "all"
    ? null
    : projects.find(proj => proj.id === currentPickerProjectId);
  const words = getCurrentPickerWords();
  const selectedIdSet = new Set(tempSelectedVocabIds);
  const selectedInScope = words.filter(v => selectedIdSet.has(v.id)).length;
  const learnedCount = words.filter(isVocabLearned).length;

  let weakCount = 0;
  let dueCount = 0;
  let overdueCount = 0;
  let staleCount = 0;
  let hardCorrectCount = 0;

  words.forEach(v => {
    if (isVocabWeak(v)) weakCount++;
    const status = getReviewStatus(v);
    if (status.needsReview) dueCount++;
    if (status.isOverdue) overdueCount++;
    if (status.isStale) staleCount++;
    if (status.isHardRecentCorrect) hardCorrectCount++;
  });

  const scopeNameEl = document.getElementById("picker-action-scope-name");
  if (scopeNameEl) {
    scopeNameEl.textContent = currentProject ? `📁 ${currentProject.name}` : "🌐 Tất cả dự án";
  }

  const scopeStatsEl = document.getElementById("picker-action-scope-stats");
  if (scopeStatsEl) {
    scopeStatsEl.textContent = `Chọn ${selectedInScope}/${words.length} · Đã học ${learnedCount}`;
  }

  const folderTitleEl = document.getElementById("picker-folder-actions-title");
  if (folderTitleEl) {
    folderTitleEl.textContent = currentProject ? "Trong thư mục này" : "Phạm vi đang xem";
  }

  const centerSummaryEl = document.getElementById("picker-center-summary");
  if (centerSummaryEl) {
    centerSummaryEl.textContent = `${selectedInScope}/${words.length} đang chọn · ${learnedCount} đã học`;
  }

  const countMap = {
    "picker-count-all": words.length,
    "picker-count-learned": learnedCount,
    "picker-count-selected-folder": selectedInScope,
    "picker-count-global-selected": tempSelectedVocabIds.length,
    "picker-count-weak": weakCount,
    "picker-count-due": dueCount,
    "picker-count-overdue": overdueCount,
    "picker-count-stale": staleCount,
    "picker-count-hard-correct": hardCorrectCount
  };

  Object.entries(countMap).forEach(([id, value]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(value);
  });
}

function updateTempSelectedCount() {
  const el = document.getElementById("picker-total-selected-count");
  if (el) {
    el.textContent = tempSelectedVocabIds.length;
  }
  const globalChip = document.getElementById("picker-count-global-selected");
  if (globalChip) {
    globalChip.textContent = String(tempSelectedVocabIds.length);
  }
}

function selectAllInCurrentPickerProject() {
  const words = getCurrentPickerWords();

  words.forEach(v => {
    if (!tempSelectedVocabIds.includes(v.id)) {
      tempSelectedVocabIds.push(v.id);
    }
  });

  renderPickerProjects();
  renderPickerWords();
  updateTempSelectedCount();
}

function deselectAllInCurrentPickerProject() {
  const words = getCurrentPickerWords();

  const wordIdSet = new Set(words.map(v => v.id));
  tempSelectedVocabIds = tempSelectedVocabIds.filter(id => !wordIdSet.has(id));

  renderPickerProjects();
  renderPickerWords();
  updateTempSelectedCount();
}

function deselectAllGloballyInPicker() {
  tempSelectedVocabIds = [];
  renderPickerProjects();
  renderPickerWords();
  updateTempSelectedCount();
}

function applyScopedPickerFilterSelection(allWords, matchedWords, emptyMessage) {
  if (matchedWords.length === 0) {
    if (typeof alert === "function" && emptyMessage) {
      alert(emptyMessage);
    }
    return false;
  }

  const allWordIdSet = new Set(allWords.map(v => v.id));
  const matchedWordIdSet = new Set(matchedWords.map(v => v.id));

  // Giữ nguyên lựa chọn ở thư mục khác; trong thư mục hiện tại chỉ giữ các từ khớp bộ lọc
  tempSelectedVocabIds = tempSelectedVocabIds.filter(
    id => !allWordIdSet.has(id) || matchedWordIdSet.has(id)
  );

  matchedWords.forEach(v => {
    if (!tempSelectedVocabIds.includes(v.id)) {
      tempSelectedVocabIds.push(v.id);
    }
  });

  renderPickerProjects();
  renderPickerWords();
  updateTempSelectedCount();
  return true;
}

function selectLearnedInCurrentPickerProject() {
  const allWords = getCurrentPickerWords();
  const learnedWords = allWords.filter(isVocabLearned);
  applyScopedPickerFilterSelection(
    allWords,
    learnedWords,
    "Chưa có từ vựng nào đã học trong thư mục đang chọn!"
  );
}

function selectRangeInCurrentPickerProject() {
  const words = getCurrentPickerWords();
  if (words.length === 0) {
    alert("Không có từ nào trong phạm vi hiện tại.");
    return;
  }

  const startInput = document.getElementById("picker-range-start");
  const endInput = document.getElementById("picker-range-end");
  const rawStart = startInput ? startInput.value.trim() : "";
  const rawEnd = endInput ? endInput.value.trim() : "";

  let startIndex = rawStart === "" ? 0 : Math.max(0, parseInt(rawStart, 10) - 1);
  let endIndex = rawEnd === "" ? words.length - 1 : Math.max(0, parseInt(rawEnd, 10) - 1);

  if (!Number.isFinite(startIndex)) startIndex = 0;
  if (!Number.isFinite(endIndex)) endIndex = words.length - 1;

  startIndex = Math.min(startIndex, words.length - 1);
  endIndex = Math.min(endIndex, words.length - 1);

  if (startIndex > endIndex) {
    [startIndex, endIndex] = [endIndex, startIndex];
  }

  words.slice(startIndex, endIndex + 1).forEach(v => {
    if (!tempSelectedVocabIds.includes(v.id)) {
      tempSelectedVocabIds.push(v.id);
    }
  });

  renderPickerProjects();
  renderPickerWords();
  updateTempSelectedCount();
}

function selectWeakInCurrentPickerProject() {
  const allWords = getCurrentPickerWords();
  const weakWords = allWords.filter(isVocabWeak);
  applyScopedPickerFilterSelection(
    allWords,
    weakWords,
    "Không tìm thấy từ vựng yếu nào cần ôn luyện trong dự án này!"
  );
}

function selectReviewInCurrentPickerProject(filter, label) {
  const allWords = getCurrentPickerWords();
  const reviewWords = getPickerSmartFilterMatches(allWords, filter);
  applyScopedPickerFilterSelection(
    allWords,
    reviewWords,
    `Không tìm thấy từ nào thuộc nhóm "${label}" trong phạm vi đang chọn.`
  );
}

function setupQuizConfig(preselectedProjectId = null) {
  const projects = getProjects();
  const allVocabs = [];
  projects.forEach(p => {
    if (p.vocab) {
      p.vocab.forEach(v => {
        allVocabs.push({
          ...v,
          projectId: p.id,
          projectName: p.name
        });
      });
    }
  });

  let restoredVocabIds = null;
  let restoredQuestionCount = null;
  let restoredQuizMode = "meaning_to_romaji";
  let restoredOrder = "random";
  let restoredAllowRetry = true;
  let restoredRepeatWrongPractice = false;
  let restoredFocusMode = false;
  let restoredSheetsStealth = false;
  let restoredMultiplier = "custom";
  let restoredAnswerSource = "all";

  const savedConfigStr = localStorage.getItem("nihongo_quiz_config");
  if (savedConfigStr) {
    try {
      const savedConfig = JSON.parse(savedConfigStr);
      if (Array.isArray(savedConfig.vocabIds)) {
        restoredVocabIds = savedConfig.vocabIds.filter(id => allVocabs.some(v => v.id === id));
      } else if (savedConfig.projectIds && savedConfig.projectIds.length > 0) {
        const pIds = savedConfig.projectIds;
        if (pIds.includes("all")) {
          restoredVocabIds = allVocabs.map(v => v.id);
        } else {
          restoredVocabIds = allVocabs.filter(v => pIds.includes(v.projectId)).map(v => v.id);
        }
      }
      if (savedConfig.questionCount) {
        restoredQuestionCount = parseInt(savedConfig.questionCount);
      }
      if (savedConfig.quizMode) {
        restoredQuizMode = savedConfig.quizMode;
      }
      if (savedConfig.order) {
        restoredOrder = savedConfig.order;
      }
      if (savedConfig.allowRetry !== undefined) {
        restoredAllowRetry = savedConfig.allowRetry;
      }
      if (savedConfig.repeatWrongPractice !== undefined) {
        restoredRepeatWrongPractice = savedConfig.repeatWrongPractice;
      }
      restoredFocusMode = savedConfig.focusMode === true;
      restoredSheetsStealth = savedConfig.sheetsStealth === true;
      if (savedConfig.multiplier !== undefined) {
        restoredMultiplier = savedConfig.multiplier;
      }
      if (savedConfig.answerSource) {
        restoredAnswerSource = savedConfig.answerSource;
      }
    } catch (e) {
      console.error("Lỗi khi khôi phục cấu hình kiểm tra", e);
    }
  }

  if (preselectedProjectId) {
    const proj = projects.find(p => p.id === preselectedProjectId);
    if (proj && proj.vocab && proj.vocab.length > 0) {
      quizSelectedVocabIds = proj.vocab.map(v => v.id);
      restoredQuestionCount = quizSelectedVocabIds.length;
    } else {
      quizSelectedVocabIds = [];
      restoredQuestionCount = 0;
    }
  } else {
    if (restoredVocabIds === null) {
      quizSelectedVocabIds = allVocabs.map(v => v.id);
    } else {
      quizSelectedVocabIds = restoredVocabIds;
    }
  }

  quizMultiplier = restoredMultiplier;
  updateQuizSelectedSummaryText({ persist: false });
  updateMultiplierButtonsUI();

  const countInput = document.getElementById("quiz-setup-count");
  if (countInput) {
    if (restoredQuestionCount !== null) {
      countInput.value = restoredQuestionCount;
    } else {
      countInput.value = quizSelectedVocabIds.length;
    }
  }

  const retryCb = document.getElementById("quiz-setup-retry");
  if (retryCb) {
    retryCb.checked = restoredAllowRetry;
  }
  const repeatWrongPracticeCb = document.getElementById("quiz-setup-repeat-wrong");
  if (repeatWrongPracticeCb) {
    repeatWrongPracticeCb.checked = restoredRepeatWrongPractice;
  }
  const answerSourceSelect = document.getElementById("quiz-setup-answer-source");
  const focusModeCb = document.getElementById("quiz-setup-focus-mode");
  if (focusModeCb) focusModeCb.checked = restoredFocusMode;
  const sheetsStealthCb = document.getElementById("quiz-setup-sheets-stealth");
  if (sheetsStealthCb) sheetsStealthCb.checked = restoredSheetsStealth;
  if (answerSourceSelect) {
    answerSourceSelect.value = restoredAnswerSource;
  }

  const stealthReminderCb = document.getElementById("stealth-reminder-enabled");
  const stealthReminderInterval = document.getElementById("stealth-reminder-interval");
  try {
    const savedReminder = JSON.parse(localStorage.getItem("nihongo_stealth_reminder_config") || "null");
    if (savedReminder) {
      if (stealthReminderCb && savedReminder.enabled !== undefined) {
        stealthReminderCb.checked = savedReminder.enabled;
      }
      if (stealthReminderInterval && savedReminder.intervalMinutes) {
        stealthReminderInterval.value = String(savedReminder.intervalMinutes);
      }
    } else {
      if (stealthReminderCb) stealthReminderCb.checked = true;
      if (stealthReminderInterval) stealthReminderInterval.value = "10";
    }
  } catch (e) {}

  syncWrongVocabPoolToElectron();

  const modeCard = document.querySelector(`.radio-card input[name="quiz-mode"][value="${restoredQuizMode}"]`);
  if (modeCard) {
    modeCard.closest(".radio-card").click();
  }
  
  const orderCard = document.querySelector(`.radio-card input[name="quiz-order"][value="${restoredOrder}"]`);
  if (orderCard) {
    orderCard.closest(".radio-card").click();
  }
}

function saveCurrentQuizConfig() {
  const selectedModeEl = document.querySelector('input[name="quiz-mode"]:checked');
  const selectedOrderEl = document.querySelector('input[name="quiz-order"]:checked');
  const selectedMode = selectedModeEl ? selectedModeEl.value : "meaning_to_romaji";
  const selectedOrder = selectedOrderEl ? selectedOrderEl.value : "random";
  const count = parseInt(document.getElementById("quiz-setup-count").value) || 10;
  const allowRetry = document.getElementById("quiz-setup-retry").checked;
  const repeatWrongPractice = document.getElementById("quiz-setup-repeat-wrong")?.checked || false;
  const answerSource = document.getElementById("quiz-setup-answer-source")?.value || "all";

  const config = {
    vocabIds: quizSelectedVocabIds,
    questionCount: count,
    quizMode: selectedMode,
    order: selectedOrder,
    allowRetry: allowRetry,
    repeatWrongPractice: repeatWrongPractice,
    focusMode: document.getElementById("quiz-setup-focus-mode")?.checked === true,
    sheetsStealth: document.getElementById("quiz-setup-sheets-stealth")?.checked === true,
    multiplier: quizMultiplier,
    answerSource: answerSource
  };

  localStorage.setItem("nihongo_quiz_config", JSON.stringify(config));
}

function loadQuizActiveSettings() {
  try {
    const saved = localStorage.getItem("nihongo_quiz_active_settings");
    if (saved) {
      quizActiveSettings = { ...quizActiveSettings, ...JSON.parse(saved) };
    }
  } catch (e) {
    console.error("Error loading quiz active settings:", e);
  }
}

function saveQuizActiveSettings() {
  try {
    localStorage.setItem("nihongo_quiz_active_settings", JSON.stringify(quizActiveSettings));
  } catch (e) {
    console.error("Error saving quiz active settings:", e);
  }
}

function applyQuizActiveSettingsUI() {
  const timerEl = document.querySelector(".quiz-timer");
  if (timerEl) {
    timerEl.style.display = quizActiveSettings.hideTimer ? "none" : "block";
  }
}

function syncActiveSettingsToCheckboxes() {
  const hideTimerCb = document.getElementById("quiz-setting-hide-timer");
  const muteSoundsCb = document.getElementById("quiz-setting-mute-sounds");
  const disableTtsCb = document.getElementById("quiz-setting-disable-tts");
  const disableConfettiCb = document.getElementById("quiz-setting-disable-confetti");
  const autoNextCb = document.getElementById("quiz-setting-auto-next");
  const autoNextDelayInput = document.getElementById("quiz-setting-auto-next-delay");
  const autoNextDelayGroup = document.getElementById("quiz-setting-auto-next-delay-group");

  if (hideTimerCb) hideTimerCb.checked = !!quizActiveSettings.hideTimer;
  if (muteSoundsCb) muteSoundsCb.checked = !!quizActiveSettings.muteSounds;
  if (disableTtsCb) disableTtsCb.checked = !!quizActiveSettings.disableTts;
  if (disableConfettiCb) disableConfettiCb.checked = !!quizActiveSettings.disableConfetti;
  if (autoNextCb) autoNextCb.checked = !!quizActiveSettings.autoNext;
  if (autoNextDelayInput) autoNextDelayInput.value = quizActiveSettings.autoNextDelay !== undefined ? quizActiveSettings.autoNextDelay : 1.0;
  if (autoNextDelayGroup) autoNextDelayGroup.style.display = quizActiveSettings.autoNext ? "flex" : "none";
}

function setupQuizActiveSettingsEvents() {
  loadQuizActiveSettings();
  syncActiveSettingsToCheckboxes();
  applyQuizActiveSettingsUI();

  const modal = document.getElementById("quiz-active-settings-modal");
  const openBtn = document.getElementById("quiz-active-settings-btn");
  const closeBtn = document.getElementById("close-active-settings-modal-btn");

  if (openBtn && modal) {
    openBtn.onclick = (e) => {
      e.stopPropagation();
      syncActiveSettingsToCheckboxes();
      modal.classList.add("active");
    };
  }

  if (closeBtn && modal) {
    closeBtn.onclick = () => {
      modal.classList.remove("active");
    };
  }

  if (modal) {
    modal.onclick = (e) => {
      if (e.target === modal) {
        modal.classList.remove("active");
      }
    };
  }

  const hideTimerCb = document.getElementById("quiz-setting-hide-timer");
  const muteSoundsCb = document.getElementById("quiz-setting-mute-sounds");
  const disableTtsCb = document.getElementById("quiz-setting-disable-tts");
  const disableConfettiCb = document.getElementById("quiz-setting-disable-confetti");
  const autoNextCb = document.getElementById("quiz-setting-auto-next");
  const autoNextDelayInput = document.getElementById("quiz-setting-auto-next-delay");
  const autoNextDelayGroup = document.getElementById("quiz-setting-auto-next-delay-group");

  const updateSettings = () => {
    if (hideTimerCb) quizActiveSettings.hideTimer = hideTimerCb.checked;
    if (muteSoundsCb) quizActiveSettings.muteSounds = muteSoundsCb.checked;
    if (disableTtsCb) quizActiveSettings.disableTts = disableTtsCb.checked;
    if (disableConfettiCb) quizActiveSettings.disableConfetti = disableConfettiCb.checked;
    if (autoNextCb) quizActiveSettings.autoNext = autoNextCb.checked;
    if (!quizActiveSettings.autoNext) clearQuizAutoNext();
    if (autoNextDelayInput) {
      let val = parseFloat(autoNextDelayInput.value);
      if (isNaN(val) || val < 0) val = 0;
      quizActiveSettings.autoNextDelay = val;
    }

    if (autoNextDelayGroup) {
      autoNextDelayGroup.style.display = quizActiveSettings.autoNext ? "flex" : "none";
    }
    
    saveQuizActiveSettings();
    applyQuizActiveSettingsUI();
  };

  if (hideTimerCb) hideTimerCb.onchange = updateSettings;
  if (muteSoundsCb) muteSoundsCb.onchange = updateSettings;
  if (disableTtsCb) disableTtsCb.onchange = updateSettings;
  if (disableConfettiCb) disableConfettiCb.onchange = updateSettings;
  if (autoNextCb) autoNextCb.onchange = updateSettings;
  if (autoNextDelayInput) autoNextDelayInput.oninput = updateSettings;
}

function setupQuizConfigEvents() {
  const radioCards = document.querySelectorAll(".radio-card");
  radioCards.forEach(card => {
    card.addEventListener("click", () => {
      const radioInput = card.querySelector('input[type="radio"]');
      const radioName = radioInput.name;
      
      document.querySelectorAll(`.radio-card input[name="${radioName}"]`).forEach(input => {
        input.closest(".radio-card").classList.remove("selected");
      });

      card.classList.add("selected");
      radioInput.checked = true;
      saveCurrentQuizConfig();
    });
  });

  // Sự kiện thay đổi số câu hỏi hoặc tick retry
  const countInput = document.getElementById("quiz-setup-count");
  if (countInput) {
    countInput.addEventListener("input", () => {
      quizMultiplier = "custom";
      updateMultiplierButtonsUI();
      saveCurrentQuizConfig();
    });
  }

  const retryCb = document.getElementById("quiz-setup-retry");
  if (retryCb) {
    retryCb.addEventListener("change", () => {
      saveCurrentQuizConfig();
    });
  }

  const repeatWrongCb = document.getElementById("quiz-setup-repeat-wrong");
  if (repeatWrongCb) {
    repeatWrongCb.addEventListener("change", () => {
      saveCurrentQuizConfig();
    });
  }

  document.getElementById("quiz-setup-focus-mode")?.addEventListener("change", saveCurrentQuizConfig);
  document.getElementById("quiz-setup-sheets-stealth")?.addEventListener("change", saveCurrentQuizConfig);

  // Sự kiện mở modal chọn từ vựng
  const selectVocabBtn = document.getElementById("quiz-setup-select-vocab-btn");
  if (selectVocabBtn) {
    selectVocabBtn.addEventListener("click", () => {
      tempSelectedVocabIds = [...quizSelectedVocabIds];
      currentPickerProjectId = "all";
      const rangeStartInput = document.getElementById("picker-range-start");
      const rangeEndInput = document.getElementById("picker-range-end");
      if (rangeStartInput) rangeStartInput.value = "";
      if (rangeEndInput) rangeEndInput.value = "";
      
      applyPickerSmartFiltersState(localStorage.getItem(STORAGE_KEY_PICKER_FILTERS_COLLAPSED) === "true");

      document.getElementById("quiz-vocab-picker-modal").classList.add("active");
      selectPickerProject("all");
      updateTempSelectedCount();
    });
  }

  // Nút Hủy bỏ trong picker modal
  const closePickerBtn = document.getElementById("close-picker-modal-btn");
  if (closePickerBtn) {
    closePickerBtn.addEventListener("click", () => {
      document.getElementById("quiz-vocab-picker-modal").classList.remove("active");
    });
  }

  // Nút Đồng ý trong picker modal
  const confirmPickerBtn = document.getElementById("confirm-picker-modal-btn");
  if (confirmPickerBtn) {
    confirmPickerBtn.addEventListener("click", () => {
      quizSelectedVocabIds = [...tempSelectedVocabIds];
      updateQuizSelectedSummaryText();
      
      // Chọn bao nhiêu thì số lượng câu hỏi phải phản ánh lại bấy nhiêu
      if (typeof quizMultiplier === "undefined" || quizMultiplier === "custom") {
        document.getElementById("quiz-setup-count").value = quizSelectedVocabIds.length;
      }
      
      saveCurrentQuizConfig();
      
      document.getElementById("quiz-vocab-picker-modal").classList.remove("active");
    });
  }

  // Nút Chọn tất cả trong thư mục đang xem
  const selectAllBtn = document.getElementById("picker-select-all-btn");
  if (selectAllBtn) {
    selectAllBtn.addEventListener("click", () => {
      selectAllInCurrentPickerProject();
    });
  }

  // Nút Chọn toàn bộ từ đã học trong thư mục đang xem
  const selectLearnedBtn = document.getElementById("picker-select-learned-btn");
  if (selectLearnedBtn) {
    selectLearnedBtn.addEventListener("click", () => {
      selectLearnedInCurrentPickerProject();
    });
  }

  // Nút Bỏ chọn hết trong thư mục đang xem
  const selectNoneBtn = document.getElementById("picker-select-none-btn");
  if (selectNoneBtn) {
    selectNoneBtn.addEventListener("click", () => {
      deselectAllInCurrentPickerProject();
    });
  }

  // Nút Bỏ chọn hết toàn bộ (mọi thư mục)
  const clearAllGlobalBtn = document.getElementById("picker-clear-all-global-btn");
  if (clearAllGlobalBtn) {
    clearAllGlobalBtn.addEventListener("click", () => {
      deselectAllGloballyInPicker();
    });
  }

  const selectRangeBtn = document.getElementById("picker-select-range-btn");
  if (selectRangeBtn) {
    selectRangeBtn.addEventListener("click", () => {
      selectRangeInCurrentPickerProject();
    });
  }

  ["picker-range-start", "picker-range-end"].forEach(inputId => {
    const input = document.getElementById(inputId);
    if (input) {
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          selectRangeInCurrentPickerProject();
        }
      });
    }
  });

  // Nút Chọn từ yếu trong picker modal
  const selectWeakBtn = document.getElementById("picker-select-weak-btn");
  if (selectWeakBtn) {
    selectWeakBtn.addEventListener("click", () => {
      selectWeakInCurrentPickerProject();
    });
  }

  const selectDueBtn = document.getElementById("picker-select-due-btn");
  if (selectDueBtn) {
    selectDueBtn.addEventListener("click", () => {
      selectReviewInCurrentPickerProject("due", "Đến hạn ôn");
    });
  }

  const selectOverdueBtn = document.getElementById("picker-select-overdue-btn");
  if (selectOverdueBtn) {
    selectOverdueBtn.addEventListener("click", () => {
      selectReviewInCurrentPickerProject("overdue", "Quá hạn");
    });
  }

  const selectStaleBtn = document.getElementById("picker-select-stale-btn");
  if (selectStaleBtn) {
    selectStaleBtn.addEventListener("click", () => {
      selectReviewInCurrentPickerProject("stale", "Lâu chưa học");
    });
  }

  const selectHardCorrectBtn = document.getElementById("picker-select-hard-correct-btn");
  if (selectHardCorrectBtn) {
    selectHardCorrectBtn.addEventListener("click", () => {
      selectReviewInCurrentPickerProject("hard_correct", "Từ khó vừa đúng");
    });
  }

  // Quản lý ẩn / hiện nhóm bộ lọc thông minh trong modal (nhớ theo lựa chọn người dùng)
  const STORAGE_KEY_PICKER_FILTERS_COLLAPSED = "nihongo_picker_filters_collapsed";

  function applyPickerSmartFiltersState(collapsed) {
    const filterContainer = document.getElementById("picker-smart-filters-container");
    const toggleBtn = document.getElementById("picker-toggle-filters-btn");
    const toggleIcon = document.getElementById("picker-toggle-filters-icon");
    if (!filterContainer) return;

    if (collapsed) {
      filterContainer.classList.add("is-collapsed");
      if (toggleBtn) {
        toggleBtn.classList.remove("active");
        toggleBtn.setAttribute("aria-expanded", "false");
        toggleBtn.title = "Hiện bộ lọc thông minh (từ yếu, đến hạn ôn...)";
      }
      if (toggleIcon) toggleIcon.textContent = "▾";
    } else {
      filterContainer.classList.remove("is-collapsed");
      if (toggleBtn) {
        toggleBtn.classList.add("active");
        toggleBtn.setAttribute("aria-expanded", "true");
        toggleBtn.title = "Thu gọn bộ lọc thông minh";
      }
      if (toggleIcon) toggleIcon.textContent = "▴";
    }
  }

  function setPickerSmartFiltersCollapsed(collapsed) {
    applyPickerSmartFiltersState(collapsed);
    try {
      localStorage.setItem(STORAGE_KEY_PICKER_FILTERS_COLLAPSED, collapsed ? "true" : "false");
    } catch (e) {
      console.warn("Không thể lưu trạng thái bộ lọc vào localStorage:", e);
    }
  }

  const toggleFiltersBtn = document.getElementById("picker-toggle-filters-btn");
  if (toggleFiltersBtn) {
    const isSavedCollapsed = localStorage.getItem(STORAGE_KEY_PICKER_FILTERS_COLLAPSED) === "true";
    applyPickerSmartFiltersState(isSavedCollapsed);

    toggleFiltersBtn.addEventListener("click", () => {
      const filterContainer = document.getElementById("picker-smart-filters-container");
      const isCurrentCollapsed = filterContainer ? filterContainer.classList.contains("is-collapsed") : false;
      setPickerSmartFiltersCollapsed(!isCurrentCollapsed);
    });
  }

  // Các nút nhân số lượng câu hỏi
  const multiplierBtns = document.querySelectorAll(".quiz-multiplier-buttons .multiplier-btn");
  multiplierBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      const mulVal = btn.getAttribute("data-mul");
      if (mulVal) {
        quizMultiplier = parseInt(mulVal);
        const countInput = document.getElementById("quiz-setup-count");
        if (countInput) {
          countInput.value = quizSelectedVocabIds.length * quizMultiplier;
        }
      } else {
        quizMultiplier = "custom";
      }
      updateMultiplierButtonsUI();
      saveCurrentQuizConfig();
    });
  });

  const vocabAnswerSourceSelect = document.getElementById("quiz-setup-answer-source");
  if (vocabAnswerSourceSelect) {
    vocabAnswerSourceSelect.addEventListener("change", () => {
      saveCurrentQuizConfig();
    });
  }

  // Nút bắt đầu kiểm tra
  const startQuizBtn = document.getElementById("start-quiz-session-btn");
  if (startQuizBtn) {
    startQuizBtn.addEventListener("click", () => {
      const selectedMode = document.querySelector('input[name="quiz-mode"]:checked').value;
      const selectedOrder = document.querySelector('input[name="quiz-order"]:checked').value;
      const countInput = document.getElementById("quiz-setup-count");
      if (!countInput.reportValidity()) return;
      const count = Number(countInput.value);
      const allowRetry = document.getElementById("quiz-setup-retry").checked;
      const repeatWrongPractice = document.getElementById("quiz-setup-repeat-wrong")?.checked || false;
      const answerSource = document.getElementById("quiz-setup-answer-source")?.value || "all";

      if (quizSelectedVocabIds.length === 0) {
        alert("Vui lòng chọn ít nhất 1 từ vựng để kiểm tra!");
        return;
      }

      if (!Number.isInteger(count) || count < 1 || count > 1000) {
        alert("Số lượng câu hỏi phải là số nguyên từ 1 đến 1000!");
        return;
      }

      const config = {
        vocabIds: quizSelectedVocabIds,
        questionCount: count,
        quizMode: selectedMode,
        order: selectedOrder,
        allowRetry: allowRetry,
        repeatWrongPractice: repeatWrongPractice,
        focusMode: document.getElementById("quiz-setup-focus-mode")?.checked === true,
        sheetsStealth: document.getElementById("quiz-setup-sheets-stealth")?.checked === true,
        answerSource: answerSource
      };

      // Lưu cấu hình vào localStorage
      localStorage.setItem("nihongo_quiz_config", JSON.stringify(config));

      quizConfigBackup = config;
      startQuiz(config);
    });
  }

  // Nút bắt đầu kiểm tra chế độ Ghim 2 Ô Mini (Stealth Mode)
  const startStealthQuizBtn = document.getElementById("start-stealth-quiz-btn");
  if (startStealthQuizBtn) {
    startStealthQuizBtn.addEventListener("click", () => {
      const selectedMode = document.querySelector('input[name="quiz-mode"]:checked')?.value || "meaning_to_romaji";
      const selectedOrder = document.querySelector('input[name="quiz-order"]:checked')?.value || "random";
      const countInput = document.getElementById("quiz-setup-count");
      if (!countInput.reportValidity()) return;
      const count = Number(countInput.value);
      const allowRetry = document.getElementById("quiz-setup-retry")?.checked ?? true;
      const repeatWrongPractice = document.getElementById("quiz-setup-repeat-wrong")?.checked || false;
      const answerSource = document.getElementById("quiz-setup-answer-source")?.value || "all";

      if (quizSelectedVocabIds.length === 0) {
        alert("Vui lòng chọn ít nhất 1 từ vựng để kiểm tra!");
        return;
      }

      if (!Number.isInteger(count) || count < 1 || count > 1000) {
        alert("Số lượng câu hỏi phải là số nguyên từ 1 đến 1000!");
        return;
      }

      const config = {
        vocabIds: quizSelectedVocabIds,
        questionCount: count,
        quizMode: selectedMode,
        order: selectedOrder,
        allowRetry: allowRetry,
        repeatWrongPractice: repeatWrongPractice,
        focusMode: document.getElementById("quiz-setup-focus-mode")?.checked === true,
        sheetsStealth: document.getElementById("quiz-setup-sheets-stealth")?.checked === true,
        answerSource: answerSource
      };

      localStorage.setItem("nihongo_quiz_config", JSON.stringify(config));
      startStealthQuizSession(config);
    });
  }

  // Lắng nghe thay đổi cài đặt nhắc từ sai định kỳ
  const stealthReminderCb = document.getElementById("stealth-reminder-enabled");
  const stealthReminderInterval = document.getElementById("stealth-reminder-interval");

  function saveStealthReminderConfig() {
    const enabled = stealthReminderCb ? stealthReminderCb.checked : false;
    const intervalMinutes = stealthReminderInterval ? parseInt(stealthReminderInterval.value) || 10 : 10;
    const config = { enabled, intervalMinutes };
    localStorage.setItem("nihongo_stealth_reminder_config", JSON.stringify(config));
    if (window.electronAPI && window.electronAPI.setWrongReminderConfig) {
      window.electronAPI.setWrongReminderConfig(config);
    }
  }

  if (stealthReminderCb) {
    stealthReminderCb.addEventListener("change", saveStealthReminderConfig);
  }
  if (stealthReminderInterval) {
    stealthReminderInterval.addEventListener("change", saveStealthReminderConfig);
  }
}

// Đồng bộ danh sách các từ đã làm sai / từ yếu sang Electron để phục vụ nhắc nhở định kỳ
export function syncWrongVocabPoolToElectron() {
  if (typeof window === "undefined") return;
  try {
    const projects = getProjects();
    const wrongMap = new Map();

    const weakList = getWeakVocab(null, 100);
    weakList.forEach(v => {
      if (v && v.id) {
        wrongMap.set(v.id, {
          id: v.id,
          projectId: v.projectId,
          japanese: v.japanese,
          romaji: v.romaji,
          meaning: v.meaning,
          wrongCount: v.wrongCount || 1,
          mode: "meaning_to_romaji"
        });
      }
    });

    projects.forEach(p => {
      (p.vocab || []).forEach(v => {
        if (v.wrongCount > 0 || v.lastAnswerState === "wrong") {
          wrongMap.set(v.id, {
            id: v.id,
            projectId: p.id,
            japanese: v.japanese,
            romaji: v.romaji,
            meaning: v.meaning,
            wrongCount: v.wrongCount || 1,
            mode: "meaning_to_romaji"
          });
        }
      });
    });

    const pool = Array.from(wrongMap.values());
    const badge = typeof document !== "undefined" ? document.getElementById("stealth-wrong-pool-badge") : null;
    if (badge) {
      badge.textContent = `${pool.length} từ sai`;
    }

    if (window.electronAPI && window.electronAPI.syncWrongWords) {
      window.electronAPI.syncWrongWords(pool);
    }
  } catch (err) {
    console.error("syncWrongVocabPoolToElectron error:", err);
  }
}

export function launchQuickStealthQuiz(count = 10) {
  const projects = getProjects();
  const allVocabs = [];
  projects.forEach(p => {
    if (p.vocab) {
      p.vocab.forEach(v => {
        allVocabs.push({ ...v, projectId: p.id, projectName: p.name });
      });
    }
  });

  if (allVocabs.length === 0) {
    alert("Chưa có từ vựng nào! Hãy thêm từ vựng hoặc tạo dự án trước nhé.");
    return;
  }

  // Ưu tiên các từ đến hạn ôn tập (SRS), nếu không có thì lấy ngẫu nhiên
  const dueVocabs = getReviewDueVocab(count, "overdue");
  let selectedVocabs = [];
  if (dueVocabs.length > 0) {
    selectedVocabs = dueVocabs.slice(0, count);
  } else {
    const shuffled = [...allVocabs].sort(() => Math.random() - 0.5);
    selectedVocabs = shuffled.slice(0, Math.min(count, allVocabs.length));
  }

  const config = {
    vocabIds: selectedVocabs.map(v => v.id),
    questionCount: selectedVocabs.length,
    quizMode: "meaning_to_romaji",
    order: "random",
    allowRetry: true,
    repeatWrongPractice: false,
    answerSource: "all"
  };

  startStealthQuizSession(config);
}

export function startStealthQuizSession(config) {
  const session = new QuizSession(config);
  if (!session.questions || session.questions.length === 0) {
    alert("Lỗi khi khởi tạo bài kiểm tra! Vui lòng kiểm tra lại danh sách từ vựng đã chọn.");
    return;
  }

  const questions = session.questions.map((q) => {
    const vocab = q.vocab || {};
    const mode = q.mode || q.activeMode || config.quizMode || "meaning_to_romaji";

    let prompt = vocab.japanese || "";
    let subPrompt = vocab.romaji ? `[${vocab.romaji}]` : "";
    let expectedAnswer = vocab.meaning || "";

    if (mode === "meaning_to_romaji") {
      prompt = vocab.meaning || "Từ vựng";
      subPrompt = "Gõ Romaji";
      expectedAnswer = vocab.romaji || "";
    } else if (mode === "meaning_to_japanese") {
      prompt = vocab.meaning || "Từ vựng";
      subPrompt = "Gõ chữ Nhật";
      const hiragana = vocab.romaji ? romajiToHiragana(vocab.romaji, { finalize: true }) : "";
      const candidates = [vocab.japanese, hiragana, vocab.romaji].filter(Boolean);
      expectedAnswer = Array.from(new Set(candidates)).join(", ");
    } else if (mode === "jp_to_meaning") {
      prompt = vocab.japanese || "";
      subPrompt = vocab.romaji ? `[${vocab.romaji}]` : "";
      expectedAnswer = vocab.meaning || "";
    } else if (mode === "romaji_to_meaning") {
      prompt = vocab.romaji || "";
      subPrompt = vocab.japanese ? `[${vocab.japanese}]` : "";
      expectedAnswer = vocab.meaning || "";
    } else if (mode === "audio_to_meaning") {
      prompt = "🔊 Nghe phát âm";
      subPrompt = vocab.romaji ? `[${vocab.romaji}]` : "";
      expectedAnswer = vocab.meaning || "";
    }

    return {
      id: vocab.id,
      projectId: vocab.projectId || q.projectId,
      japanese: vocab.japanese || "",
      romaji: vocab.romaji || "",
      meaning: vocab.meaning || "",
      mode,
      prompt,
      subPrompt,
      expectedAnswer
    };
  });

  if (window.electronAPI && window.electronAPI.startStealthQuiz) {
    window.electronAPI.startStealthQuiz({
      questions,
      mode: config.quizMode,
      allowRetry: config.allowRetry !== false,
      repeatWrongPractice: config.repeatWrongPractice === true,
      total: questions.length
    });
  } else {
    startQuiz(config);
  }
}

// Lắng nghe hoàn thành quiz stealth từ electron
if (typeof window !== "undefined" && window.electronAPI && window.electronAPI.onStealthQuizCompleted) {
  window.electronAPI.onStealthQuizCompleted(({ results, isWrongReminder }) => {
    if (Array.isArray(results) && results.length > 0) {
      const correctCount = results.filter(r => r.isCorrect).length;
      recordStudyActivity(results.length, correctCount);
      results.forEach(r => {
        if (r.projectId && r.vocabId) {
          try {
            const answerState = r.answerState || (r.isCorrect ? "correct" : "wrong");
            updateVocabStats(r.projectId, r.vocabId, r.isCorrect, 3, answerState, 0.9, r.mode || "meaning_to_romaji");
          } catch (e) {}
        }
      });
      syncWrongVocabPoolToElectron();
      if (!isWrongReminder) {
        alert(`🎉 Đã hoàn thành bài kiểm tra 2 ô mini!\nĐúng: ${correctCount}/${results.length} câu.`);
      }
      renderDashboard();
    }
  });
}

// Lắng nghe kết quả khi người dùng trả lời câu hỏi nhắc từ sai định kỳ
if (typeof window !== "undefined" && window.electronAPI && window.electronAPI.onWrongReminderAnswered) {
  window.electronAPI.onWrongReminderAnswered(({ vocabId, projectId, isCorrect, mode, answerState }) => {
    if (vocabId && projectId) {
      try {
        const resolvedState = answerState || (isCorrect ? "correct" : "wrong");
        updateVocabStats(projectId, vocabId, isCorrect, 3, resolvedState, 0.9, mode || "meaning_to_romaji");
        recordStudyActivity(1, isCorrect ? 1 : 0);
        syncWrongVocabPoolToElectron();
        renderDashboard();
      } catch (e) {}
    }
  });
}

// 7. Khu vực kiểm tra đang diễn ra (Quiz Active Arena)
function startQuiz(config) {
  if (!leaveFocusedQuiz()) return;
  let focusMode = config.focusMode;
  let useSheetsStealth = config.sheetsStealth;
  if (focusMode === undefined || useSheetsStealth === undefined) {
    try {
      const saved = JSON.parse(localStorage.getItem("nihongo_quiz_config") || "{}");
      if (focusMode === undefined) focusMode = saved.focusMode === true;
      if (useSheetsStealth === undefined) useSheetsStealth = saved.sheetsStealth === true;
    } catch {
      if (focusMode === undefined) focusMode = false;
      if (useSheetsStealth === undefined) useSheetsStealth = false;
    }
  }
  clearQuizAutoNext();
  isQuizTransitioning = false;
  activeGoalQuizContext = config.goalContext || null;
  activeQuizSession = new QuizSession(config);
  
  if (activeQuizSession.questions.length === 0) {
    alert("Lỗi khi khởi tạo bài kiểm tra!");
    return;
  }

  switchView("quiz-active-view");
  applyQuizActiveSettingsUI();
  activeQuizSession.startQuestionTimer();

  if (useSheetsStealth && sheetsStealth) {
    if (quizTimerInterval) clearInterval(quizTimerInterval);
    sheetsStealth.activate(activeQuizSession);
    return;
  }

  sheetsStealth?.deactivate();
  renderCurrentQuestion();
  if (focusMode) quizFocusMode?.start();
}

function isQuizMeaningAnswerMode(mode) {
  return mode === "jp_to_meaning" || mode === "romaji_to_meaning" || mode === "audio_to_meaning";
}

function getQuizModeLabel(mode) {
  const labels = {
    meaning_to_romaji: "Nghĩa ➔ Romaji",
    romaji_to_meaning: "Romaji ➔ Nghĩa",
    jp_to_meaning: "Nhật ➔ Nghĩa",
    meaning_to_japanese: "Nghĩa ➔ Tiếng Nhật",
    audio_to_meaning: "Âm thanh ➔ Nghĩa",
    scheduled: "Theo lịch ôn",
    mixed: "Xáo trộn"
  };
  return labels[mode] || mode || "Không rõ";
}

function getQuizCorrectAnswerForDisplay(question) {
  if (!question) return "";
  if (isQuizMeaningAnswerMode(question.mode)) {
    return question.vocab.meaning;
  }
  if (question.mode === "meaning_to_japanese") {
    return cleanToKanaOnly(question.vocab.japanese);
  }
  return question.vocab.romaji;
}

function getMultiMeaningProgress(question) {
  const answers = Array.isArray(question?.requiredMeaningAnswers)
    ? question.requiredMeaningAnswers
    : [];
  const completed = Array.isArray(question?.completedMeaningAnswerIndexes)
    ? question.completedMeaningAnswerIndexes.length
    : 0;

  return {
    total: answers.length,
    completed,
    remaining: Math.max(0, answers.length - completed)
  };
}

function updateMultiMeaningNote(question, message = "", tone = "") {
  const note = document.getElementById("quiz-answer-count-hint");
  if (!note) return;

  const progress = getMultiMeaningProgress(question);
  note.className = "quiz-answer-count-hint";

  if (!isQuizMeaningAnswerMode(question?.mode) || progress.total <= 1) {
    note.textContent = "";
    note.hidden = true;
    return;
  }

  note.hidden = false;
  note.textContent = message || `Nhập đủ ${progress.total} nghĩa · Đã đúng ${progress.completed}/${progress.total}`;
  if (tone) note.classList.add(`is-${tone}`);
}

function showWrongAnswerSheet(correctAnswer, allowPracticeRepeat = false, userAnswer = "") {
  const bottomSheet = document.getElementById("quiz-bottom-sheet");
  const bottomSheetText = document.getElementById("quiz-bottom-sheet-correct-text");
  const bottomSheetUserAnswer = document.getElementById("quiz-bottom-sheet-user-answer");
  const sheetNextBtn = document.getElementById("quiz-bottom-sheet-next-btn");
  const practiceRepeatBtn = document.getElementById("quiz-practice-repeat-btn");

  if (bottomSheetText) bottomSheetText.textContent = correctAnswer;

  if (bottomSheetUserAnswer) {
    const trimmed = String(userAnswer || "").trim();
    if (trimmed) {
      bottomSheetUserAnswer.innerHTML = `<span class="user-answer-label">Đáp án của bạn: </span><span class="user-answer-val">${escapeHtml(trimmed)}</span>`;
      bottomSheetUserAnswer.style.display = "inline-block";
    } else {
      bottomSheetUserAnswer.textContent = "";
      bottomSheetUserAnswer.style.display = "none";
    }
  }

  if (practiceRepeatBtn) {
    practiceRepeatBtn.style.display = allowPracticeRepeat ? "inline-flex" : "none";
    practiceRepeatBtn.onclick = allowPracticeRepeat ? startPracticeRepeatCurrentQuestion : null;
  }

  if (sheetNextBtn) {
    sheetNextBtn.style.width = allowPracticeRepeat ? "auto" : "100%";
    sheetNextBtn.style.flex = allowPracticeRepeat ? "1" : "";
  }

  if (bottomSheet) bottomSheet.classList.add("active");

  setTimeout(() => {
    const focusTarget = allowPracticeRepeat ? practiceRepeatBtn : sheetNextBtn;
    if (focusTarget) {
      focusTarget.focus({ preventScroll: true });
    }
    const quizBox = document.getElementById("quiz-box");
    if (quizBox) quizBox.scrollTop = 0;
  }, 100);
}

function hideQuizRescueCard() {
  const card = document.getElementById("quiz-rescue-card");
  if (card) card.hidden = true;
}

function showQuizRescueCard(question) {
  const card = document.getElementById("quiz-rescue-card");
  if (!card || !question?.vocab) return;
  const model = buildRescueCardModel(question.vocab);
  const allWords = getProjects().flatMap(project => project.vocab);
  const confusionNames = model.confusionPairIds
    .map(id => allWords.find(word => word.id === id))
    .filter(Boolean)
    .map(word => `${word.japanese} (${word.romaji})`);
  card.hidden = false;
  document.getElementById("quiz-rescue-example").value = model.example;
  document.getElementById("quiz-rescue-translation").value = model.translation;
  document.getElementById("quiz-rescue-mnemonic").value = model.mnemonic;
  const confusions = document.getElementById("quiz-rescue-confusions");
  confusions.hidden = confusionNames.length === 0;
  confusions.textContent = confusionNames.length ? `Dễ nhầm với: ${confusionNames.join(" · ")}` : "";
  document.getElementById("quiz-rescue-speak-btn").onclick = () => speakJapanese(cleanToKanaOnly(question.vocab.japanese), true);
  document.getElementById("quiz-rescue-save-btn").onclick = () => {
    const updated = updateVocabRescueCard(question.vocab.projectId, question.vocab.id, {
      example: document.getElementById("quiz-rescue-example").value.trim(),
      translation: document.getElementById("quiz-rescue-translation").value.trim(),
      mnemonic: document.getElementById("quiz-rescue-mnemonic").value.trim(),
      rescueCount: Number(question.vocab.rescueCard?.rescueCount || 0) + 1,
      lastShownAt: Date.now()
    });
    if (updated) question.vocab.rescueCard = updated.rescueCard;
    document.getElementById("quiz-rescue-save-btn").textContent = "Đã lưu";
  };
}

function startPracticeRepeatCurrentQuestion() {
  const question = activeQuizSession?.getCurrentQuestion();
  if (!question || !activeQuizSession.startPracticeRepeat()) {
    return;
  }

  const bottomSheet = document.getElementById("quiz-bottom-sheet");
  if (bottomSheet) {
    bottomSheet.classList.remove("active");
  }
  const bottomSheetUserAnswer = document.getElementById("quiz-bottom-sheet-user-answer");
  if (bottomSheetUserAnswer) {
    bottomSheetUserAnswer.textContent = "";
    bottomSheetUserAnswer.style.display = "none";
  }
  const practiceRepeatBtn = document.getElementById("quiz-practice-repeat-btn");
  if (practiceRepeatBtn) {
    practiceRepeatBtn.style.display = "none";
    practiceRepeatBtn.onclick = null;
  }

  renderCurrentQuestion();

  const inputEl = document.getElementById("quiz-answer-input");
  if (inputEl) {
    inputEl.placeholder = "Làm lại để nhớ, lượt này không tính điểm...";
    focusQuizAnswerInput(inputEl);
  }

  const promptEl = document.getElementById("quiz-question-prompt");
  if (promptEl) {
    promptEl.textContent = `${promptEl.textContent} · Làm lại để nhớ`;
  }
}

function showAudioQuestionWord(question, shouldPenalize = true) {
  if (!question || question.mode !== "audio_to_meaning") return;

  const wordDisplay = document.getElementById("quiz-question-word-display");
  const revealWordBtn = document.getElementById("quiz-reveal-word-btn");
  if (!wordDisplay) return;

  if (shouldPenalize && question.answerState === "unanswered") {
    question.promptRevealed = true;

    const hintContainer = document.getElementById("quiz-hint-container");
    const hintLabel = document.getElementById("quiz-hint-label-text");
    const hintText = document.getElementById("quiz-hint-text");
    if (hintLabel) hintLabel.textContent = "Đã xem từ: ";
    if (hintText) {
      hintText.textContent = cleanToKanaOnly(question.vocab.japanese);
      hintText.style.fontWeight = "700";
      hintText.style.fontFamily = "var(--font-jp)";
      hintText.style.color = "var(--warning)";
    }
    if (hintContainer) {
      hintContainer.style.background = "var(--warning-soft)";
      hintContainer.style.borderColor = "var(--warning)";
      hintContainer.style.color = "var(--warning)";
      hintContainer.style.display = "flex";
    }
  }

  wordDisplay.textContent = cleanToKanaOnly(question.vocab.japanese);
  wordDisplay.className = "quiz-question-word audio-revealed-word";
  wordDisplay.removeAttribute("title");
  wordDisplay.removeAttribute("role");
  wordDisplay.removeAttribute("tabindex");
  wordDisplay.onclick = null;
  wordDisplay.onkeydown = null;

  if (revealWordBtn) {
    revealWordBtn.style.display = "none";
    revealWordBtn.onclick = null;
  }
}

function keepQuizAnswerInputVisible(inputEl, behavior = "smooth") {
  const quizActiveView = document.getElementById("quiz-active-view");
  if (!inputEl || !quizActiveView?.classList.contains("active") || inputEl.disabled) {
    return;
  }

  const visualViewport = window.visualViewport;
  const viewportTop = visualViewport ? visualViewport.offsetTop : 0;
  const viewportBottom = visualViewport ? visualViewport.offsetTop + visualViewport.height : window.innerHeight;
  const viewportHeight = visualViewport ? visualViewport.height : window.innerHeight;
  const rect = inputEl.getBoundingClientRect();
  const bottomPadding = 10;
  const topPadding = Math.max(48, Math.round(viewportHeight * 0.1));

  if (rect.bottom > viewportBottom - bottomPadding) {
    window.scrollBy({
      top: rect.bottom - (viewportBottom - bottomPadding),
      behavior
    });
  } else if (rect.top < viewportTop + topPadding) {
    window.scrollBy({
      top: rect.top - (viewportTop + topPadding),
      behavior
    });
  }
}

function focusQuizAnswerInput(inputEl, { delayed = true } = {}) {
  if (!inputEl || inputEl.disabled) return;

  try {
    inputEl.focus({ preventScroll: true });
  } catch {
    inputEl.focus();
  }

  const schedule = delayed ? [0, 90, 220, 420] : [0];
  schedule.forEach((delay, index) => {
    setTimeout(() => {
      keepQuizAnswerInputVisible(inputEl, index === 0 ? "auto" : "smooth");
    }, delay);
  });
}

function prefersKatakanaInput(vocab) {
  const display = cleanToKanaOnly(vocab?.japanese || "").trim();
  if (!display) return false;
  const hasKatakana = /[\u30A1-\u30F6ー]/.test(display);
  const hasHiragana = /[\u3041-\u3096]/.test(display);
  return hasKatakana && !hasHiragana;
}

function updateQuizImeBadge(mode, imeState) {
  const badge = document.getElementById("quiz-ime-badge");
  const icon = document.getElementById("quiz-ime-badge-icon");
  const text = document.getElementById("quiz-ime-badge-text");
  if (!badge || !icon || !text) return;

  badge.className = "quiz-ime-badge";

  if (mode === "meaning_to_japanese") {
    const resolvedState = imeState === true ? "kana" : (imeState === false ? "raw" : imeState);
    if (resolvedState === "katakana") {
      badge.classList.add("mode-kana", "mode-katakana");
      icon.textContent = "ア";
      text.textContent = "Kata";
      badge.title = "Bộ gõ tự động Katakana (gõ no-to → ノート). Nhấp để đổi Hiragana / Trực tiếp, hoặc F2/F6/F7";
    } else if (resolvedState === "kana") {
      badge.classList.add("mode-kana");
      icon.textContent = "あ";
      text.textContent = "Kana";
      badge.title = "Bộ gõ tự động Hiragana (Romaji → Hiragana). Nhấp để đổi Katakana / Trực tiếp, hoặc F2/F6/F7";
    } else {
      badge.classList.add("mode-raw");
      icon.textContent = "A";
      text.textContent = "Trực tiếp";
      badge.title = "Bộ gõ trực tiếp (dùng bàn phím hệ điều hành). Nhấp hoặc ấn F2 để bật lại gõ Kana";
    }
  } else if (mode === "meaning_to_romaji" || mode === "japanese_to_romaji") {
    badge.classList.add("mode-romaji");
    icon.textContent = "🔤";
    text.textContent = "Romaji";
    badge.title = "Chế độ gõ Romaji (chữ Latin không dấu)";
  } else {
    badge.classList.add("mode-vietnamese");
    icon.textContent = "🇻🇳";
    text.textContent = "Tiếng Việt";
    badge.title = "Chế độ gõ nghĩa Tiếng Việt (hỗ trợ cả có dấu và không dấu)";
  }
}

function renderCurrentQuestion() {
  clearQuizAutoNext();
  const question = activeQuizSession.getCurrentQuestion();
  if (!question) {
    finishQuiz();
    return;
  }
  hideQuizRescueCard();

  const total = activeQuizSession.questions.length;
  const current = activeQuizSession.currentIndex + 1;
  document.getElementById("quiz-question-counter").textContent = `Câu hỏi ${current} / ${total}`;
  
  const percentage = Math.round(((current - 1) / total) * 100);
  document.getElementById("quiz-progress-fill").style.width = `${percentage}%`;

  const hintContainer = document.getElementById("quiz-hint-container");
  const hintLabel = document.getElementById("quiz-hint-label-text");
  const hintText = document.getElementById("quiz-hint-text");
  const revealBtn = document.getElementById("quiz-reveal-correct-btn");

  const bottomSheet = document.getElementById("quiz-bottom-sheet");
  if (bottomSheet) {
    bottomSheet.classList.remove("active");
  }
  const bottomSheetUserAnswer = document.getElementById("quiz-bottom-sheet-user-answer");
  if (bottomSheetUserAnswer) {
    bottomSheetUserAnswer.textContent = "";
    bottomSheetUserAnswer.style.display = "none";
  }

  if (hintLabel) hintLabel.textContent = "Gợi ý: ";
  if (hintText) {
    hintText.textContent = "";
    hintText.style.fontWeight = "";
    hintText.style.fontFamily = "";
    hintText.style.color = "";
  }
  if (revealBtn) revealBtn.style.display = "none";

  hintContainer.style.background = "var(--warning-soft)";
  hintContainer.style.borderColor = "var(--warning)";
  hintContainer.style.color = "var(--warning)";
  hintContainer.style.display = "none";
  
  const inputEl = document.getElementById("quiz-answer-input");
  inputEl.value = "";
  inputEl.className = "quiz-input";
  inputEl.disabled = false;
  const isMeaning = isQuizMeaningAnswerMode(question.mode);
  const isKana = question.mode === "meaning_to_japanese";
  const isKatakana = isKana && prefersKatakanaInput(question.vocab);
  inputEl.lang = isKana ? "ja" : (isMeaning ? "vi" : "en");
  inputEl.placeholder = isKana
    ? (isKatakana
        ? "Nhập Katakana (gõ no-to tự ra ノート, - cho trường âm ー)..."
        : "Nhập chữ Nhật (gõ kasa tự ra かさ)...")
    : (isMeaning ? "Nhập nghĩa tiếng Việt (có dấu hoặc không dấu)..." : "Nhập cách đọc bằng Romaji (không dấu)...");

  const targetImeMode = isKana ? (isKatakana ? "katakana" : "kana") : (isMeaning ? "raw" : "romaji");

  if (!quizKanaImeController && inputEl) {
    quizKanaImeController = bindKanaInput(inputEl, {
      mode: targetImeMode,
      onStateChange: ({ isEnabled, mode }) => {
        const q = activeQuizSession?.getCurrentQuestion();
        updateQuizImeBadge(q?.mode, isEnabled ? mode : "raw");
      }
    });
  }

  if (quizKanaImeController) {
    quizKanaImeController.setMode(targetImeMode);
    updateQuizImeBadge(question.mode, targetImeMode);
  }
  
  setTimeout(() => {
    focusQuizAnswerInput(inputEl);
    const quizBox = document.getElementById("quiz-box");
    if (quizBox) quizBox.scrollTop = 0;
  }, 150);

  const wordDisplay = document.getElementById("quiz-question-word-display");
  const promptEl = document.getElementById("quiz-question-prompt");
  const revealWordBtn = document.getElementById("quiz-reveal-word-btn");

  updateMultiMeaningNote(question);

  wordDisplay.onclick = null;
  wordDisplay.onkeydown = null;
  wordDisplay.removeAttribute("title");
  wordDisplay.removeAttribute("role");
  wordDisplay.removeAttribute("tabindex");
  if (revealWordBtn) {
    revealWordBtn.style.display = "none";
    revealWordBtn.onclick = null;
  }

  if (question.mode === "meaning_to_romaji") {
    wordDisplay.textContent = question.vocab.meaning;
    wordDisplay.className = "quiz-question-word meaning-word";
    promptEl.textContent = "Từ này có Romaji là gì?";
  } else if (question.mode === "meaning_to_japanese") {
    wordDisplay.textContent = question.vocab.meaning;
    wordDisplay.className = "quiz-question-word meaning-word";
    promptEl.textContent = "Từ này viết bằng Tiếng Nhật là gì?";
  } else if (question.mode === "romaji_to_meaning") {
    wordDisplay.textContent = question.vocab.romaji;
    wordDisplay.className = "quiz-question-word romaji-word";
    promptEl.textContent = "Từ này có nghĩa Tiếng Việt là gì?";
  } else if (question.mode === "jp_to_meaning") {
    wordDisplay.textContent = cleanToKanaOnly(question.vocab.japanese);
    wordDisplay.className = "quiz-question-word";
    promptEl.textContent = "Từ này có nghĩa Tiếng Việt là gì?";
  } else if (question.mode === "audio_to_meaning") {
    wordDisplay.textContent = cleanToKanaOnly(question.vocab.japanese);
    wordDisplay.className = question.promptRevealed ? "quiz-question-word audio-revealed-word" : "quiz-question-word audio-hidden-word";
    promptEl.textContent = "Âm thanh này có nghĩa Tiếng Việt là gì?";

    if (!question.promptRevealed) {
      wordDisplay.title = "Xem chữ Nhật";
      wordDisplay.setAttribute("role", "button");
      wordDisplay.setAttribute("tabindex", "0");
      wordDisplay.onclick = () => showAudioQuestionWord(question, true);
      wordDisplay.onkeydown = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          showAudioQuestionWord(question, true);
        }
      };
      if (revealWordBtn) {
        revealWordBtn.style.display = "inline-flex";
        revealWordBtn.onclick = () => showAudioQuestionWord(question, true);
      }
    }
  }

  // Quản lý hiển thị nút phát âm dựa trên chế độ câu hỏi
  const speakBtn = document.getElementById("quiz-speak-btn");
  if (question.mode === "jp_to_meaning" || question.mode === "romaji_to_meaning" || question.mode === "audio_to_meaning") {
    speakJapanese(cleanToKanaOnly(question.vocab.japanese));
    speakBtn.style.display = "inline-flex";
  } else {
    // Ẩn nút loa nếu hiển thị nghĩa Tiếng Việt để không lộ đáp án
    speakBtn.style.display = "none";
  }

  // Gắn sự kiện cho nút loa trong Quiz
  speakBtn.onclick = () => {
    speakJapanese(cleanToKanaOnly(question.vocab.japanese), true);
  };

  document.getElementById("quiz-submit-btn").style.display = "inline-flex";
  document.getElementById("quiz-next-btn").style.display = "none";

  currentQuestionTime = 0;
  document.getElementById("quiz-question-timer-text").textContent = "0.0s";
  
  if (quizTimerInterval) clearInterval(quizTimerInterval);
  
  const timerStart = Date.now();
  quizTimerInterval = setInterval(() => {
    currentQuestionTime = (Date.now() - timerStart) / 1000;
    document.getElementById("quiz-question-timer-text").textContent = `${currentQuestionTime.toFixed(1)}s`;
  }, 100);
}

function handleQuizAnswerSubmit() {
  answerJustSubmitted = true;
  setTimeout(() => { answerJustSubmitted = false; }, 150);

  if (quizKanaImeController) {
    quizKanaImeController.finalize();
  }

  const inputEl = document.getElementById("quiz-answer-input");
  const answer = inputEl.value.trim();

  if (!answer) {
    alert("Vui lòng nhập câu trả lời!");
    return;
  }

  const question = activeQuizSession.getCurrentQuestion();
  const speakBtn = document.getElementById("quiz-speak-btn");

  if (question?.practiceRepeatActive) {
    handlePracticeRepeatSubmit(answer, inputEl, question, speakBtn);
    return;
  }

  const result = activeQuizSession.submitAnswer(answer);

  if (result.status === "meaning_near" || result.status === "near_match") {
    inputEl.classList.remove("input-correct", "input-wrong", "pulse-success");
    inputEl.classList.add("input-duplicate", "shake");
    inputEl.value = "";
    inputEl.placeholder = "Gần đúng, kiểm tra chính tả và nhập lại...";

    if (result.status === "meaning_near") {
      updateMultiMeaningNote(
        question,
        `Gần đúng · Đã đúng ${result.completed}/${result.total} · Nhập lại cho chính xác`,
        "warning"
      );
    } else {
      const hintContainer = document.getElementById("quiz-hint-container");
      const hintLabel = document.getElementById("quiz-hint-label-text");
      const hintText = document.getElementById("quiz-hint-text");
      const revealBtn = document.getElementById("quiz-reveal-correct-btn");
      if (hintLabel) hintLabel.textContent = "Gần đúng: ";
      if (hintText) hintText.textContent = "Kiểm tra chính tả rồi nhập lại, lượt này không bị trừ.";
      if (revealBtn) revealBtn.style.display = "none";
      if (hintContainer) {
        hintContainer.style.background = "var(--warning-soft)";
        hintContainer.style.borderColor = "var(--warning)";
        hintContainer.style.color = "var(--warning)";
        hintContainer.style.display = "flex";
      }
    }

    setTimeout(() => {
      inputEl.classList.remove("input-duplicate", "shake");
      focusQuizAnswerInput(inputEl, { delayed: false });
    }, 420);
    return;
  } else if (result.status === "meaning_progress") {
    playFeedbackSound(true);
    inputEl.classList.remove("input-wrong", "shake");
    inputEl.classList.add("input-correct", "pulse-success");
    inputEl.value = "";
    inputEl.placeholder = `Nhập một nghĩa khác · còn ${result.remaining}...`;
    updateMultiMeaningNote(
      question,
      `Đã đúng ${result.completed}/${result.total} · Còn ${result.remaining} nghĩa`,
      "success"
    );

    setTimeout(() => {
      inputEl.classList.remove("input-correct", "pulse-success");
      focusQuizAnswerInput(inputEl, { delayed: false });
    }, 260);
    return;
  } else if (result.status === "meaning_revealed") {
    playFeedbackSound(false);
    inputEl.classList.remove("input-correct", "input-duplicate", "pulse-success");
    inputEl.classList.add("input-wrong", "shake");
    inputEl.value = "";
    inputEl.placeholder = `Nhập nghĩa tiếp theo · còn ${result.remaining}...`;
    updateMultiMeaningNote(
      question,
      `Đáp án: ${result.revealedAnswer} · Còn ${result.remaining} nghĩa`,
      "error"
    );

    setTimeout(() => {
      inputEl.classList.remove("input-wrong", "shake");
      focusQuizAnswerInput(inputEl, { delayed: false });
    }, 650);
    return;
  } else if (result.status === "meaning_retry" || result.status === "meaning_duplicate") {
    const isDuplicate = result.status === "meaning_duplicate";
    if (!isDuplicate) playFeedbackSound(false);

    inputEl.classList.remove("input-correct", "pulse-success");
    inputEl.classList.add(isDuplicate ? "input-duplicate" : "input-wrong", "shake");
    inputEl.value = "";
    inputEl.placeholder = isDuplicate
      ? (result.wasAlreadyRevealed
        ? "Nghĩa này đã mở đáp án trước đó, hãy nhập nghĩa còn lại..."
        : "Nghĩa này đã nhập rồi, hãy nhập nghĩa khác...")
      : "Chưa đúng, thử một nghĩa còn lại...";
    updateMultiMeaningNote(
      question,
      isDuplicate
        ? (result.wasAlreadyRevealed
          ? `Nghĩa này đã mở đáp án rồi · Còn ${result.remaining} nghĩa`
          : `Nghĩa này đã nhập rồi · Còn ${result.remaining} nghĩa`)
        : `Chưa đúng ${result.attempt}/${result.maxAttempts} · Gợi ý: ${result.hint}`,
      isDuplicate ? "warning" : "error"
    );

    setTimeout(() => {
      inputEl.classList.remove("input-wrong", "input-duplicate", "shake");
      focusQuizAnswerInput(inputEl, { delayed: false });
    }, 420);
    return;
  } else if (result.status === "correct") {
    playFeedbackSound(true);
    inputEl.classList.add("input-correct");
    inputEl.classList.add("pulse-success");
    inputEl.disabled = true;

    if (result.total > 1) {
      updateMultiMeaningNote(question, `Hoàn thành ${result.total}/${result.total} nghĩa`, "success");
    }

    const activeHintContainer = document.getElementById("quiz-hint-container");
    const activeHintLabel = document.getElementById("quiz-hint-label-text");
    const activeHintText = document.getElementById("quiz-hint-text");
    if (result.fullAnswerNote && activeHintContainer) {
      if (activeHintLabel) activeHintLabel.textContent = "Đáp án đúng đầy đủ: ";
      if (activeHintText) {
        activeHintText.textContent = result.fullAnswerNote;
        activeHintText.style.fontWeight = "700";
        activeHintText.style.color = "var(--good)";
      }
      activeHintContainer.style.background = "var(--good-soft)";
      activeHintContainer.style.borderColor = "var(--good)";
      activeHintContainer.style.color = "var(--good)";
      activeHintContainer.style.display = "flex";
    } else if (activeHintContainer) {
      activeHintContainer.style.display = "none";
    }

    if (quizTimerInterval) clearInterval(quizTimerInterval);

    // Phát âm từ tiếng Nhật khi trả lời đúng
    speakJapanese(cleanToKanaOnly(question.vocab.japanese));
    speakBtn.style.display = "inline-flex"; // luôn hiện loa sau khi trả lời xong
    showAudioQuestionWord(question, false);

    const revealBtn = document.getElementById("quiz-reveal-correct-btn");
    if (revealBtn) revealBtn.style.display = "none";

    document.getElementById("quiz-submit-btn").style.display = "none";
    
    const nextBtn = document.getElementById("quiz-next-btn");
    nextBtn.style.display = "inline-flex";
    nextBtn.textContent = "Đúng rồi! Câu tiếp theo (Enter)";
    nextBtn.focus();

    if (quizActiveSettings.autoNext) {
      const baseDelayMs = (quizActiveSettings.autoNextDelay !== undefined ? quizActiveSettings.autoNextDelay : 1.0) * 1000;
      const delayMs = result.fullAnswerNote ? Math.max(baseDelayMs, 2200) : baseDelayMs;
      const currentQ = question;
      clearQuizAutoNext();
      quizAutoNextTimeout = setTimeout(() => {
        quizAutoNextTimeout = null;
        if (quizActiveSettings.autoNext
          && document.getElementById("quiz-active-view").classList.contains("active")
          && !activeQuizSession?.completed
          && activeQuizSession?.getCurrentQuestion() === currentQ && currentQ.answerState !== "unanswered") {
          goToNextQuestion();
        }
      }, delayMs);
    }

  } else if (result.status === "retry_allowed") {
    playFeedbackSound(false);
    inputEl.classList.add("input-wrong");
    inputEl.classList.add("shake");
    
    setTimeout(() => inputEl.classList.remove("shake"), 500);

    const hintContainer = document.getElementById("quiz-hint-container");
    const hintLabel = document.getElementById("quiz-hint-label-text");
    const hintText = document.getElementById("quiz-hint-text");
    const revealBtn = document.getElementById("quiz-reveal-correct-btn");

    if (hintLabel) hintLabel.textContent = "Gợi ý: ";
    if (hintText) {
      hintText.textContent = result.hint;
      hintText.style.fontWeight = "";
      hintText.style.fontFamily = "";
      hintText.style.color = "";
    }
    
    if (revealBtn) {
      revealBtn.style.display = "inline-flex";
      revealBtn.onclick = () => {
        const correctAnswer = getQuizCorrectAnswerForDisplay(question);
        const userAnswer = question.userAnswers.at(-1) || "";

        // Điền đáp án, khóa input
        inputEl.value = correctAnswer;
        inputEl.classList.remove("input-correct");
        inputEl.classList.add("input-wrong");
        inputEl.disabled = true;

        // Đánh dấu từ này là độ khó tối đa (100) và tăng wrongCount thêm 2
        const updatedVocab = markVocabAsMaxDifficulty(
          question.vocab.projectId,
          question.vocab.id,
          question.timeSpent,
          question.mode,
          { deferredModes: activeQuizSession?.getPendingModesForQuestion?.(question) || [] }
        );
        if (updatedVocab) Object.assign(question.vocab, updatedVocab);

        // Thiết lập trạng thái sai trong QuizSession
        question.answerState = "wrong";
        question.answerSignal = "revealed";
        question.attempts = 2;

        if (quizTimerInterval) clearInterval(quizTimerInterval);

        // Tự động phát âm đáp án tiếng Nhật (TTS) và hiện loa
        speakJapanese(cleanToKanaOnly(question.vocab.japanese));
        speakBtn.style.display = "inline-flex";
        showAudioQuestionWord(question, false);

        // Ẩn dòng gợi ý thông thường
        hintContainer.style.display = "none";
        revealBtn.style.display = "none";

        // Trượt bottom sheet lên hiển thị đáp án đúng
        showWrongAnswerSheet(correctAnswer, activeQuizSession.canPracticeRepeatCurrentQuestion(), userAnswer);
        showQuizRescueCard(question);

        // Ẩn các nút hành động cũ để bắt buộc tương tác qua bottom sheet
        document.getElementById("quiz-submit-btn").style.display = "none";
        document.getElementById("quiz-next-btn").style.display = "none";
      };
    }

    hintContainer.style.background = "var(--warning-soft)";
    hintContainer.style.borderColor = "var(--warning)";
    hintContainer.style.color = "var(--warning)";
    hintContainer.style.display = "flex";

    inputEl.value = "";
    focusQuizAnswerInput(inputEl);
    inputEl.placeholder = "Gợi ý đã hiển thị, hãy gõ lại...";

  } else if (result.status === "wrong") {
    playFeedbackSound(false);
    inputEl.classList.add("input-wrong");
    inputEl.classList.add("shake");
    inputEl.disabled = true;

    if (quizTimerInterval) clearInterval(quizTimerInterval);

    // Phát âm đáp án đúng và hiện nút loa
    speakJapanese(cleanToKanaOnly(question.vocab.japanese));
    speakBtn.style.display = "inline-flex";
    showAudioQuestionWord(question, false);

    const hintContainer = document.getElementById("quiz-hint-container");
    if (hintContainer) hintContainer.style.display = "none";

    if (result.total > 1 && result.wasRevealed) {
      const noteText = result.wasLastMeaningCorrect && result.lastMatchedAnswer
        ? `Đúng "${result.lastMatchedAnswer}", nhưng câu tính chưa thuộc vì trước đó đã mở: ${(result.revealedAnswers || []).join(", ")}`
        : "Chưa thuộc đủ các nghĩa · Đã hiển thị đáp án";
      updateMultiMeaningNote(question, noteText, "error");
    }

    // Trượt bottom sheet lên hiển thị đáp án đúng
    showWrongAnswerSheet(result.correctAnswer, activeQuizSession.canPracticeRepeatCurrentQuestion(), answer);
    if (shouldShowRescueCard(question.vocab, activeGoalQuizContext ? (lastGoalQuizResult?.goal?.reviewLogs || []) : [])) {
      showQuizRescueCard(question);
    }

    // Ẩn các nút hành động cũ
    document.getElementById("quiz-submit-btn").style.display = "none";
    document.getElementById("quiz-next-btn").style.display = "none";
  }
}

function handlePracticeRepeatSubmit(answer, inputEl, question, speakBtn) {
  const result = activeQuizSession.submitPracticeAnswer(answer);

  if (result.status === "practice_correct") {
    playFeedbackSound(true);
    inputEl.classList.add("input-correct");
    inputEl.classList.add("pulse-success");
    inputEl.disabled = true;

    if (quizTimerInterval) clearInterval(quizTimerInterval);

    speakJapanese(cleanToKanaOnly(question.vocab.japanese));
    speakBtn.style.display = "inline-flex";
    showAudioQuestionWord(question, false);

    document.getElementById("quiz-submit-btn").style.display = "none";

    const nextBtn = document.getElementById("quiz-next-btn");
    nextBtn.style.display = "inline-flex";
    nextBtn.textContent = "Đã nhớ lại! Câu tiếp theo (Enter)";
    nextBtn.focus();
    return;
  }

  if (result.status === "practice_wrong") {
    playFeedbackSound(false);
    inputEl.classList.add("input-wrong");
    inputEl.classList.add("shake");
    inputEl.disabled = true;

    if (quizTimerInterval) clearInterval(quizTimerInterval);

    speakJapanese(cleanToKanaOnly(question.vocab.japanese));
    speakBtn.style.display = "inline-flex";
    showAudioQuestionWord(question, false);

    const hintContainer = document.getElementById("quiz-hint-container");
    if (hintContainer) hintContainer.style.display = "none";

    showWrongAnswerSheet(result.correctAnswer, false, answer);
    document.getElementById("quiz-submit-btn").style.display = "none";
    document.getElementById("quiz-next-btn").style.display = "none";
  }
}

function goToNextQuestion() {
  if (!activeQuizSession || activeQuizSession.completed || isQuizTransitioning) return;
  clearQuizAutoNext();
  isQuizTransitioning = true;
  setTimeout(() => { isQuizTransitioning = false; }, 300);

  const hasNext = activeQuizSession.nextQuestion();
  if (hasNext) {
    renderCurrentQuestion();
  } else {
    finishQuiz();
  }
}

function finishQuiz() {
  const report = activeQuizSession?.complete();
  if (!report) return;
  quizFocusMode?.stop();
  clearQuizAutoNext();
  if (quizTimerInterval) clearInterval(quizTimerInterval);
  
  document.getElementById("quiz-progress-fill").style.width = `100%`;

  lastGoalQuizResult = activeGoalQuizContext
    ? recordGoalQuizReport(activeGoalQuizContext, report)
    : null;
  lastCompletedGoalContext = activeGoalQuizContext;
  renderQuizReport(report, lastGoalQuizResult);
  switchView("quiz-report-view");

  if (!quizActiveSettings.disableConfetti) {
    triggerConfetti();
  }

  // Thưởng Xu Bể cá Thủy sinh khi hoàn thành bài kiểm tra
  try {
    addAquariumCoins(20);
  } catch (e) {}
}

function setupQuizActiveEvents() {
  quizFocusMode = new QuizFocusMode({
    onChange: ({ active, canRequestFullscreen, message }) => {
      document.getElementById("quiz-focus-bar").hidden = !active;
      document.getElementById("quiz-focus-status").textContent = message;
      document.getElementById("quiz-focus-fullscreen-btn").hidden = !canRequestFullscreen;
    }
  });
  document.getElementById("quiz-focus-fullscreen-btn").onclick = () => quizFocusMode.requestFullscreen();

  sheetsStealth = new SheetsStealthController({
    cleanToKanaOnly,
    prefersKatakanaInput,
    getCorrectAnswerForDisplay: getQuizCorrectAnswerForDisplay,
    speakJapanese,
    onRevealAnswer: (question) => {
      const updatedVocab = markVocabAsMaxDifficulty(
        question.vocab.projectId,
        question.vocab.id,
        question.timeSpent,
        question.mode,
        { deferredModes: activeQuizSession?.getPendingModesForQuestion?.(question) || [] }
      );
      if (updatedVocab) Object.assign(question.vocab, updatedVocab);
    },
    onCompleteSession: (report) => {
      quizFocusMode?.stop();
      clearQuizAutoNext();
      if (quizTimerInterval) clearInterval(quizTimerInterval);
      lastGoalQuizResult = activeGoalQuizContext
        ? recordGoalQuizReport(activeGoalQuizContext, report)
        : null;
      lastCompletedGoalContext = activeGoalQuizContext;
      try {
        addAquariumCoins(20);
      } catch (e) {}
    },
    onRestartSession: () => {
      if (quizConfigBackup) {
        startQuiz({ ...quizConfigBackup, sheetsStealth: true });
      } else {
        switchView("quiz-setup-view");
      }
    },
    onOpenFullReport: (report) => {
      if (report) {
        renderQuizReport(report, lastGoalQuizResult);
        switchView("quiz-report-view");
      } else {
        switchView("quiz-setup-view");
      }
    },
    onExitToApp: () => {
      stopQuizSession();
      switchView("quiz-setup-view");
    }
  });

  const switchSheetsBtn = document.getElementById("quiz-switch-sheets-btn");
  if (switchSheetsBtn) {
    switchSheetsBtn.onclick = () => {
      if (!activeQuizSession || activeQuizSession.completed) return;
      clearQuizAutoNext();
      if (quizTimerInterval) clearInterval(quizTimerInterval);
      quizFocusMode?.stop();
      sheetsStealth?.activate(activeQuizSession);
    };
  }
  const submitBtn = document.getElementById("quiz-submit-btn");
  const nextBtn = document.getElementById("quiz-next-btn");
  const inputEl = document.getElementById("quiz-answer-input");
  const sheetNextBtn = document.getElementById("quiz-bottom-sheet-next-btn");
  const imeBadge = document.getElementById("quiz-ime-badge");

  submitBtn.onclick = handleQuizAnswerSubmit;
  nextBtn.onclick = goToNextQuestion;
  if (sheetNextBtn) {
    sheetNextBtn.onclick = goToNextQuestion;
  }

  if (imeBadge) {
    imeBadge.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const question = activeQuizSession?.getCurrentQuestion();
      if (question?.mode === "meaning_to_japanese" && quizKanaImeController) {
        if (typeof quizKanaImeController.cycleKanaMode === "function") {
          quizKanaImeController.cycleKanaMode();
        } else {
          quizKanaImeController.toggleMode();
        }
      }
      if (inputEl) inputEl.focus();
    };
  }

  inputEl.addEventListener("keydown", (e) => {
    // Enter confirms the IME candidate before it can submit an answer.
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter") {
      const question = activeQuizSession?.getCurrentQuestion();
      const canSubmit = question?.answerState === "unanswered" || question?.practiceRepeatActive;
      if (canSubmit) {
        e.preventDefault();
        e.stopPropagation();
        handleQuizAnswerSubmit();
      }
    }
    // Phím Tab để đọc từ tiếng Nhật
    if (e.key === "Tab") {
      e.preventDefault();
      const question = activeQuizSession?.getCurrentQuestion();
      if (question) {
        speakJapanese(cleanToKanaOnly(question.vocab.japanese), true);
      }
    }
  });

  window.addEventListener("keydown", (e) => {
    if (sheetsStealth?.isActive()) return;
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter" && document.getElementById("quiz-active-view").classList.contains("active")) {
      if (answerJustSubmitted) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      const bottomSheet = document.getElementById("quiz-bottom-sheet");
      if (bottomSheet && bottomSheet.classList.contains("active")) {
        e.preventDefault();
        e.stopPropagation();
        const practiceRepeatBtn = document.getElementById("quiz-practice-repeat-btn");
        const practiceRepeatVisible = practiceRepeatBtn && practiceRepeatBtn.style.display !== "none";
        if (practiceRepeatVisible && document.activeElement === practiceRepeatBtn) {
          startPracticeRepeatCurrentQuestion();
          return;
        }
        goToNextQuestion();
        return;
      }

      const nextBtnVisible = nextBtn.style.display !== "none";
      if (nextBtnVisible && document.activeElement !== inputEl) {
        e.preventDefault();
        e.stopPropagation();
        goToNextQuestion();
      }
    }
  });

  // Tự động focus vào ô nhập liệu khi gõ phím bất kỳ trong trang kiểm tra
  window.addEventListener("keydown", (e) => {
    if (sheetsStealth?.isActive()) return;
    const quizActiveView = document.getElementById("quiz-active-view");
    if (!quizActiveView || !quizActiveView.classList.contains("active")) {
      return;
    }

    // Nếu đang focus ở một ô nhập liệu hoặc phần tử chỉnh sửa khác, không được cướp focus
    const activeEl = document.activeElement;
    if (activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA" || activeEl.isContentEditable)) {
      return;
    }

    if (inputEl && !inputEl.disabled) {
      const isCharacterKey = e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey;
      if (isCharacterKey) {
        focusQuizAnswerInput(inputEl, { delayed: false });
      }
    }
  });

  const keepFocusedInputVisible = () => {
    const quizActiveView = document.getElementById("quiz-active-view");
    if (quizActiveView?.classList.contains("active") && document.activeElement === inputEl && !inputEl.disabled) {
      keepQuizAnswerInputVisible(inputEl, "auto");
    }
  };

  window.addEventListener("resize", keepFocusedInputVisible);
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", keepFocusedInputVisible);
    window.visualViewport.addEventListener("scroll", keepFocusedInputVisible);
  }

  document.getElementById("quiz-abort-btn").onclick = () => {
    const canLeave = quizFocusMode?.active
      ? quizFocusMode.confirmLeave()
      : confirm("Dừng bài kiểm tra? Kết quả các câu đã trả lời vẫn được lưu; bài đang dở sẽ không có báo cáo hoàn thành.");
    if (canLeave) {
      stopQuizSession();
      switchView("quiz-setup-view");
    }
  };
}

// 8. Render Báo cáo kết quả kiểm tra (Quiz Report View)
function renderQuizReport(report, goalResult = null) {
  const backButton = document.getElementById("report-back-home-btn");
  const restartButton = document.getElementById("report-restart-quiz-btn");
  if (backButton) backButton.textContent = goalResult?.goal ? "Về mục tiêu" : "Về Trang Chủ";
  if (restartButton) restartButton.textContent = goalResult?.goal ? "Xem kế hoạch tiếp theo" : "Làm Lại Bài Này";
  document.getElementById("report-score-text").textContent = `${report.correctCount} / ${report.totalQuestions}`;
  document.getElementById("report-accuracy-text").textContent = `${report.accuracy}% CHÍNH XÁC`;

  // Gán giá trị thống kê Đúng/Không tính/Sai
  const statCorrect = document.getElementById("report-stat-correct");
  const statNeutral = document.getElementById("report-stat-neutral");
  const statWrong = document.getElementById("report-stat-wrong");
  if (statCorrect) statCorrect.textContent = report.correctCount;
  if (statNeutral) statNeutral.textContent = report.correctRetryCount;
  if (statWrong) statWrong.textContent = report.wrongCount;

  const retryWrongBtn = document.getElementById("report-retry-wrong-btn");
  lastReportWrongVocabIds = Array.from(new Set(
    (report.wrongWordsToReview || [])
      .map(vocab => vocab?.id)
      .filter(Boolean)
  ));
  if (retryWrongBtn) {
    retryWrongBtn.disabled = lastReportWrongVocabIds.length === 0;
    retryWrongBtn.textContent = lastReportWrongVocabIds.length > 0
      ? `Kiểm Tra Lại ${lastReportWrongVocabIds.length} Từ Sai`
      : "Không Có Từ Sai";
    retryWrongBtn.title = lastReportWrongVocabIds.length > 0
      ? "Tạo bài kiểm tra mới chỉ gồm các từ bạn đã trả lời sai."
      : "Bài này không có từ sai hoàn toàn.";
  }

  const evalEl = document.getElementById("report-evaluation-text");
  if (report.accuracy >= 90) {
    evalEl.textContent = "🥇 Tuyệt vời! Bạn ghi nhớ từ vựng cực kỳ tốt.";
    evalEl.style.color = "var(--good)";
  } else if (report.accuracy >= 70) {
    evalEl.textContent = "🥈 Khá tốt! Hãy luyện tập thêm để tăng tốc độ phản xạ nhé.";
    evalEl.style.color = "var(--accent)";
  } else if (report.accuracy >= 50) {
    evalEl.textContent = "🥉 Khá ổn! Bạn nên ôn tập lại các từ đã trả lời sai.";
    evalEl.style.color = "var(--warning)";
  } else {
    evalEl.textContent = "⚠️ Cần cố gắng nhiều hơn! Hãy ôn tập lại các từ chưa nhớ.";
    evalEl.style.color = "var(--error)";
  }

  if (goalResult?.goal) {
    const recoveryText = goalResult.recoveryCount > 0
      ? ` Hệ thống đã chèn một lượt học bù cho ${goalResult.recoveryCount} từ cần củng cố.`
      : " Không cần thêm lượt học bù.";
    evalEl.textContent = `Buổi mục tiêu đã hoàn tất: ${goalResult.goal.progress.verified}/${goalResult.goal.progress.total} từ đã được xác nhận.${recoveryText}`;
    evalEl.style.color = goalResult.recoveryCount > 0 ? "var(--warning)" : "var(--good)";
  }

  document.getElementById("report-total-time").textContent = `${Math.round(report.totalTimeSpent)} giây`;
  document.getElementById("report-avg-time").textContent = `${report.averageTime.toFixed(1)}s / câu`;
  
  const slowQuestions = report.details.filter(d => d.isSlow).length;
  document.getElementById("report-slow-count").textContent = `${slowQuestions} câu (>8s)`;

  const listContainer = document.getElementById("report-details-list");
  listContainer.innerHTML = "";

  report.details.forEach((q, index) => {
    const item = document.createElement("div");
    item.className = "report-detail-item";

    let statusText = "SAI";
    let statusClass = "status-wrong";
    if (q.answerState === "correct") {
      statusText = "ĐÚNG";
      statusClass = "status-correct";
    } else if (q.answerState === "correct_retry") {
      statusText = "KHÔNG TÍNH";
      statusClass = "status-retry";
    }

    const slowWarning = q.isSlow ? ' <span style="color:var(--warning); font-size:0.75rem;">⚠️ Chậm</span>' : '';

    item.innerHTML = `
      <div class="report-detail-left">
        <div class="report-detail-words">
          <span>${escapeHtml(cleanToKanaOnly(q.japanese))}</span> (${escapeHtml(q.romaji)})
          <button class="btn btn-secondary speak-row-btn" data-text="${escapeHtml(cleanToKanaOnly(q.japanese))}" style="width:22px; height:22px; font-size:0.65rem; vertical-align:middle; padding:0; border:none; background:transparent; box-shadow:none; cursor:pointer;" title="Nghe phát âm">🔊</button>
        </div>
        <div class="report-detail-meaning">
          Nghĩa: ${escapeHtml(q.meaning)} | Chế độ: ${escapeHtml(getQuizModeLabel(q.mode))}${q.promptRevealed ? " · đã xem chữ Nhật" : ""}
        </div>
        <div style="font-size: 0.8rem; color: var(--ink-faint); margin-top:0.2rem; font-family: var(--font-mono);">
          Lịch sử gõ: "${q.userAnswers.map(escapeHtml).join('" ➔ "')}"
        </div>
      </div>
      <div class="report-detail-right">
        <span class="report-detail-time" style="font-family: var(--font-mono);">⏱️ ${q.timeSpent.toFixed(1)}s${slowWarning}</span>
        <span class="report-badge-status ${statusClass}">${statusText}</span>
      </div>
    `;

    listContainer.appendChild(item);
  });

  // Gán sự kiện cho các loa trong report
  document.querySelectorAll(".report-detail-item .speak-row-btn").forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      speakJapanese(btn.getAttribute("data-text"));
    };
  });
}

function setupReportEvents() {
  document.getElementById("report-back-home-btn").onclick = () => {
    if (lastCompletedGoalContext?.goalId) {
      switchView("learning-goals-view");
      renderLearningGoalsView(lastCompletedGoalContext.goalId);
      return;
    }
    switchView("dashboard-view");
  };

  document.getElementById("report-restart-quiz-btn").onclick = () => {
    if (lastCompletedGoalContext?.goalId) {
      switchView("learning-goals-view");
      renderLearningGoalsView(lastCompletedGoalContext.goalId);
      return;
    }
    if (quizConfigBackup) {
      startQuiz(quizConfigBackup);
    } else {
      switchView("quiz-setup-view");
    }
  };

  const retryWrongBtn = document.getElementById("report-retry-wrong-btn");
  if (retryWrongBtn) {
    retryWrongBtn.onclick = () => {
      if (!lastReportWrongVocabIds.length) {
        alert("Bài này không có từ sai hoàn toàn để kiểm tra lại.");
        return;
      }

      startQuizWithVocabIds(lastReportWrongVocabIds, "", true);
    };
  }
}

// 9. Tích hợp tính năng Xuất/Nhập dữ liệu dự án dạng JSON
function setupJsonImportExport() {
  const importBtn = document.getElementById("import-json-btn");
  const fileInput = document.getElementById("json-file-input");

  // Xử lý nút Nhập JSON
  if (importBtn && fileInput) {
    importBtn.onclick = () => {
      fileInput.click();
    };

    fileInput.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = function(evt) {
        try {
          const importedProj = JSON.parse(evt.target.result);
          
          if (!importedProj.name || !Array.isArray(importedProj.vocab)) {
            alert("File JSON không đúng định dạng của một dự án MIW Nihongo.");
            return;
          }
          
          const projects = getProjects();
          
          // Chuẩn hóa và làm sạch từ vựng khi nhập
          const cleanedVocab = importedProj.vocab.map((v, index) => ({
            id: "v-" + Date.now() + "-" + Math.random().toString(36).substr(2, 5),
            japanese: v.japanese || "",
            romaji: (v.romaji || "").toLowerCase().trim(),
            meaning: v.meaning || "",
            orderIndex: index,
            correctCount: 0,
            wrongCount: 0,
            historyTimes: [],
            answerHistory: [],
            difficultyScore: 0,
            lastTested: 0,
            lastTimeSpent: 0,
            lastAnswerState: "unanswered",
            timesSeen: 0,
            streakCorrect: 0,
            masteryScore: 0,
            nextReviewAt: 0,
            reviewIntervalHours: 0,
            reviewStage: 0,
            lapseCount: 0,
            reviewReason: "",
            easeFactor: 2.5,
            memoryStability: 0,
            memoryDifficulty: 5
          }));

          const newProject = {
            id: "proj-" + Date.now(),
            name: importedProj.name + " (Nhập)",
            description: importedProj.description || "Dự án được nhập từ tệp tin JSON.",
            vocab: cleanedVocab
          };

          projects.push(newProject);
          saveProjects(projects);
          
          alert(`Đã nhập thành công dự án "${newProject.name}" với ${newProject.vocab.length} từ.`);
          renderProjectList();
        } catch (err) {
          alert("Không thể đọc tệp JSON: " + err.message);
        }
      };
      reader.readAsText(file);
      fileInput.value = ""; // reset
    };
  }

  // Xử lý nút Xuất JSON trong trang chi tiết dự án
  const exportBtn = document.getElementById("detail-export-project-btn");
  if (exportBtn) {
    exportBtn.onclick = () => {
      const proj = getProjectById(currentProjectId);
      if (!proj) return;

      // Chuẩn bị dữ liệu chỉ xuất các trường quan trọng (name, description, vocab)
      const exportData = {
        name: proj.name,
        description: proj.description,
        vocab: proj.vocab.map(v => ({
          japanese: v.japanese,
          romaji: v.romaji,
          meaning: v.meaning,
          orderIndex: v.orderIndex || 0
        }))
      };

      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportData, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `duan_${proj.name.replace(/\s+/g, '_').toLowerCase()}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    };
  }

  // Đăng ký sự kiện nút Kiểm tra nghĩa
  const checkMeaningBtn = document.getElementById("check-meaning-btn");
  if (checkMeaningBtn) {
    checkMeaningBtn.onclick = () => {
      checkVocabMeanings();
    };
  }

  // Nút Hủy bỏ quét
  const cancelScanBtn = document.getElementById("check-meaning-cancel-btn");
  if (cancelScanBtn) {
    cancelScanBtn.onclick = () => {
      isScanningMeanings = false;
      const progressText = document.getElementById("check-meaning-progress-text");
      if (progressText) progressText.textContent = "Đang hủy quét...";
    };
  }

  // Nút Đóng kết quả
  const closeResultBtn = document.getElementById("check-meaning-close-btn");
  if (closeResultBtn) {
    closeResultBtn.onclick = () => {
      document.getElementById("quiz-check-meaning-modal").classList.remove("active");
    };
  }
}

function isMeaningSimilar(meaning1, meaning2) {
  if (!meaning1 || !meaning2) return false;
  
  const cleanStr = (str) => {
    return str
      .toLowerCase()
      .trim()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/\s+/g, " ");
  };

  const norm1 = cleanStr(meaning1);
  const norm2 = cleanStr(meaning2);
  
  if (norm1 === norm2) return true;

  const stopwords = [
    "cai", "con", "qua", "trai", "chiec", "doa", "ngoi", "buc", "tam",
    "cay", "la", "soi", "hat", "quyen", "cuon", "bai", "su", "cuoc",
    "viec", "niem", "noi", "ve", "nguoi", "dua", "mau", "sac", "mot",
    "nhung", "cac", "la", "bi", "duoc", "va", "hoac", "cua", "trong", "ngoai"
  ];

  const getKeywords = (str) => {
    return str.split(/[\s,./()\-+?]+/g)
      .filter(Boolean)
      .filter(w => !stopwords.includes(w));
  };

  const keys1 = getKeywords(norm1);
  const keys2 = getKeywords(norm2);

  if (keys1.length === 0 || keys2.length === 0) {
    return norm1.includes(norm2) || norm2.includes(norm1);
  }

  const hasIntersection = keys1.some(k => keys2.includes(k));
  if (hasIntersection) return true;

  const str1 = keys1.join(" ");
  const str2 = keys2.join(" ");
  if (str1.includes(str2) || str2.includes(str1)) return true;

  return false;
}

async function checkVocabMeanings() {
  const projects = getProjects();
  const allVocab = [];
  
  projects.forEach(p => {
    if (p.vocab) {
      p.vocab.forEach(v => {
        allVocab.push({
          ...v,
          projectId: p.id,
          projectName: p.name
        });
      });
    }
  });

  const modal = document.getElementById("quiz-check-meaning-modal");
  const scanState = document.getElementById("check-meaning-scanning-state");
  const resultState = document.getElementById("check-meaning-result-state");
  
  if (!modal || !scanState || !resultState) return;

  if (allVocab.length === 0) {
    alert("Không có từ vựng nào trong tất cả dự án để kiểm tra!");
    return;
  }

  // Reset UI
  modal.classList.add("active");
  scanState.style.display = "block";
  resultState.style.display = "none";
  
  const progressFill = document.getElementById("check-meaning-progress-fill");
  const progressText = document.getElementById("check-meaning-progress-text");
  const currentWordText = document.getElementById("check-meaning-current-word");
  
  progressFill.style.width = "0%";
  progressText.textContent = `Đang quét: 0 / ${allVocab.length} từ`;
  currentWordText.textContent = "Từ: ...";

  isScanningMeanings = true;
  const wrongMeanings = [];

  for (let i = 0; i < allVocab.length; i++) {
    if (!isScanningMeanings) {
      break;
    }

    const v = allVocab[i];
    currentWordText.textContent = `Từ: "${cleanToKanaOnly(v.japanese)}"`;
    
    try {
      const translated = await translateText(cleanToKanaOnly(v.japanese), "ja", "vi");
      const isSimilar = isMeaningSimilar(v.meaning, translated);
      
      if (!isSimilar) {
        wrongMeanings.push({
          vocab: v,
          translated: translated
        });
      }
    } catch (e) {
      console.error("Lỗi khi kiểm tra từ:", v.japanese, e);
    }

    const percent = Math.round(((i + 1) / allVocab.length) * 100);
    progressFill.style.width = `${percent}%`;
    progressText.textContent = `Đang quét: ${i + 1} / ${allVocab.length} từ`;

    await new Promise(r => setTimeout(r, 150));
  }

  isScanningMeanings = false;
  scanState.style.display = "none";
  resultState.style.display = "block";

  const summaryEl = document.getElementById("check-meaning-result-summary");
  const listContainer = document.getElementById("check-meaning-wrong-list-container");

  if (wrongMeanings.length === 0) {
    summaryEl.innerHTML = `<span style="color: var(--good);">✔️ Quét hoàn tất! Tất cả ${allVocab.length} từ vựng đều đúng nghĩa.</span>`;
    listContainer.innerHTML = `<div style="text-align: center; padding: 2rem; color: var(--ink-faint); font-size: 14px;">Không phát hiện từ nào sai nghĩa! 🎉</div>`;
  } else {
    summaryEl.innerHTML = `<span style="color: var(--error);">⚠️ Phát hiện ${wrongMeanings.length} / ${allVocab.length} từ nghi ngờ sai nghĩa:</span>`;
    
    let listHtml = `
      <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
        <thead>
          <tr style="border-bottom: 1px solid var(--line); color: var(--ink-faint); text-align: left;">
            <th style="padding: 6px 4px;">Từ (Kana)</th>
            <th style="padding: 6px 4px;">Dự án</th>
            <th style="padding: 6px 4px;">Nghĩa hiện tại</th>
            <th style="padding: 6px 4px;">Nghĩa online</th>
            <th style="padding: 6px 4px; text-align: right;">Sửa</th>
          </tr>
        </thead>
        <tbody>
    `;

    wrongMeanings.forEach((item) => {
      listHtml += `
        <tr style="border-bottom: 1px solid var(--line-light);" id="check-meaning-row-${item.vocab.id}">
          <td style="padding: 8px 4px; font-weight: bold; color: var(--accent);">${cleanToKanaOnly(item.vocab.japanese)}</td>
          <td style="padding: 8px 4px; color: var(--ink-faint); max-width: 100px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${item.vocab.projectName}</td>
          <td style="padding: 8px 4px;" id="check-meaning-current-text-${item.vocab.id}">${item.vocab.meaning}</td>
          <td style="padding: 8px 4px; color: var(--good); font-style: italic;">${item.translated}</td>
          <td style="padding: 8px 4px; text-align: right;">
            <button class="btn btn-secondary edit-scanned-vocab-btn" 
                    data-proj-id="${item.vocab.projectId}" 
                    data-vocab-id="${item.vocab.id}" 
                    data-vocab-jp="${cleanToKanaOnly(item.vocab.japanese)}" 
                    style="padding: 2px 6px; font-size: 11px; min-height: 20px;">
              ✏️ Sửa
            </button>
          </td>
        </tr>
      `;
    });

    listHtml += `
        </tbody>
      </table>
    `;
    listContainer.innerHTML = listHtml;

    document.querySelectorAll(".edit-scanned-vocab-btn").forEach(btn => {
      btn.onclick = () => {
        const projId = btn.getAttribute("data-proj-id");
        const vocabId = btn.getAttribute("data-vocab-id");
        const vocabJp = btn.getAttribute("data-vocab-jp");
        const currentTextEl = document.getElementById(`check-meaning-current-text-${vocabId}`);
        const oldVal = currentTextEl ? currentTextEl.textContent : "";
        
        const newVal = prompt(`Nhập nghĩa mới cho từ "${vocabJp}":`, oldVal);
        if (newVal !== null) {
          const trimmed = newVal.trim();
          if (trimmed) {
            updateVocabInProject(projId, vocabId, { meaning: trimmed });
            
            if (currentTextEl) {
              currentTextEl.textContent = trimmed;
              currentTextEl.style.fontWeight = "bold";
              currentTextEl.style.color = "var(--good)";
            }
            
            btn.style.display = "none";
            
            if (typeof renderProjects === "function") renderProjects();
            if (typeof renderProjectDetail === "function" && currentProjectId === projId) renderProjectDetail();
            if (typeof renderWeakVocabView === "function") renderWeakVocabView();
          }
        }
      };
    });
  }
}

// 10. Lập trình tính năng Tìm từ (Tra từ điển & Thêm nhanh)
// 10. Lập trình tính năng Tìm từ (Tra từ điển & Thêm nhanh)
function guessVocabFields(query) {
  const trimmed = query.trim();
  const fields = { japanese: "", romaji: "", meaning: "" };

  // Kiểm tra xem có chứa ký tự tiếng Nhật (Hiragana, Katakana, Kanji) hay không
  const hasJapanese = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/.test(trimmed);

  // Kiểm tra xem có dấu tiếng Việt hay không
  const hasVietnameseTones = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/.test(trimmed);
  const hasSpaces = trimmed.includes(" ");

  if (hasJapanese) {
    fields.japanese = trimmed;
  } else if (hasVietnameseTones || hasSpaces) {
    fields.meaning = trimmed;
  } else {
    fields.romaji = trimmed;
  }

  return fields;
}

// Chuyển đổi chữ Kana sang Romaji dựa trên danh sách ký tự cơ bản
function convertKanaToRomaji(kanaStr) {
  if (!kanaStr) return "";
  let result = "";
  let i = 0;
  
  const combinedList = [...HIRAGANA_LIST, ...KATAKANA_LIST];
  
  while (i < kanaStr.length) {
    const char = kanaStr[i];
    const nextChar = kanaStr[i + 1];
    
    // Xử lý súc âm っ / ッ (nhân đôi phụ âm tiếp theo)
    if (char === "っ" || char === "ッ") {
      if (nextChar) {
        const nextFound = combinedList.find(item => item.kana === nextChar);
        if (nextFound && nextFound.romaji) {
          result += nextFound.romaji[0];
        }
      }
      i++;
      continue;
    }

    // Xử lý âm ghép (youn)
    let isYoun = false;
    if (nextChar && (nextChar === "ゃ" || nextChar === "ゅ" || nextChar === "ょ" || nextChar === "ャ" || nextChar === "ュ" || nextChar === "ョ")) {
      const baseFound = combinedList.find(item => item.kana === char);
      if (baseFound) {
        const baseRomaji = baseFound.romaji;
        let consonant = baseRomaji.slice(0, -1);
        
        if (baseRomaji === "shi") consonant = "sh";
        else if (baseRomaji === "chi") consonant = "ch";
        else if (baseRomaji === "ji") consonant = "j";
        
        const younChar = nextChar === "ゃ" || nextChar === "ャ" ? "a" : (nextChar === "ゅ" || nextChar === "ュ" ? "u" : "o");
        result += consonant + "y" + younChar;
        isYoun = true;
      }
    }

    if (isYoun) {
      i += 2;
      continue;
    }

    // Tra âm đơn
    const found = combinedList.find(item => item.kana === char);
    if (found) {
      result += found.romaji;
    } else {
      if (char !== "ー") {
        result += char;
      }
    }
    i++;
  }
  
  return result
    .replace(/ou/g, "oo")
    .replace(/uu/g, "u")
    .replace(/aa/g, "a")
    .replace(/ee/g, "e")
    .replace(/ii/g, "i")
    .replace(/si/g, "shi")
    .replace(/ti/g, "chi")
    .replace(/tu/g, "tsu");
}

const ONLINE_DICTIONARY_CACHE = new Map();
const ONLINE_LOOKUP_TIMEOUT_MS = 4500;

async function fetchWithTimeout(url, options = {}, timeoutMs = ONLINE_LOOKUP_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

// Dịch thuật thông qua Google Translate API (có dự phòng MyMemory)
async function translateText(text, fromLang, toLang) {
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${fromLang}&tl=${toLang}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetchWithTimeout(url, {}, 5000);
    if (!res.ok) throw new Error("Google translation failed");
    const data = await res.json();
    if (data && data[0] && data[0][0]) {
      return data[0][0][0] || text;
    }
    return text;
  } catch (e) {
    console.warn("Lỗi dịch thuật Google, thử MyMemory...", e);
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${fromLang}|${toLang}`;
      const res = await fetchWithTimeout(url, {}, 5000);
      if (!res.ok) throw new Error("MyMemory translation failed");
      const data = await res.json();
      return data.responseData?.translatedText || text;
    } catch (err) {
      console.error("Tất cả các dịch vụ dịch thuật đều lỗi:", err);
      return text;
    }
  }
}

// Dịch thuật lấy cả kết quả dịch và phiên âm Romaji
async function translateTextAndRomaji(text, fromLang, toLang) {
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${fromLang}&tl=${toLang}&dt=t&dt=rm&q=${encodeURIComponent(text)}`;
    const res = await fetchWithTimeout(url, {}, 5000);
    if (!res.ok) throw new Error("Google translation failed");
    const data = await res.json();
    
    let translation = text;
    let romaji = "";
    
    if (data && data[0]) {
      if (data[0][0]) {
        translation = data[0][0][0] || text;
      }
      if (data[0][1]) {
        romaji = data[0][1][2] || data[0][1][3] || "";
      }
    }
    return { translation, romaji };
  } catch (e) {
    console.warn("Lỗi dịch thuật Google Romaji, thử MyMemory...", e);
    const translation = await translateText(text, fromLang, toLang);
    return { translation, romaji: "" };
  }
}

// Chuyển đổi Romaji sang Hiragana sử dụng hMap tự tạo
function convertRomajiToHiragana(romajiStr) {
  if (!romajiStr) return "";
  let text = romajiStr.toLowerCase().trim()
    .replace(/ō/g, "o")
    .replace(/ā/g, "a")
    .replace(/ū/g, "u")
    .replace(/ē/g, "e")
    .replace(/ī/g, "i")
    .replace(/'/g, "")
    .replace(/-/g, " ");

  const hMap = {};
  
  // Nạp danh sách cơ bản từ HIRAGANA_LIST của ứng dụng
  if (typeof HIRAGANA_LIST !== "undefined") {
    HIRAGANA_LIST.forEach(item => {
      hMap[item.romaji] = item.kana;
    });
  }

  // Nạp thêm các âm đục, bán đục và âm ghép bổ sung
  const dakuon = {
    "ga":"が", "gi":"gi",
    "ga":"が", "gi":"gi", // wait
    "ga":"が", "gi":"ぎ", "gu":"ぐ", "ge":"げ", "go":"ご",
    "za":"ざ", "zi":"じ", "zu":"ず", "ze":"ぜ", "zo":"ぞ",
    "da":"だ", "di":"ぢ", "du":"づ", "de":"で", "do":"ど",
    "ba":"ば", "bi":"び", "bu":"ぶ", "be":"べ", "bo":"ぼ",
    "pa":"ぱ", "pi":"ぴ", "pu":"ぷ", "pe":"ぺ", "po":"ぽ"
  };
  
  const digraphs = {
    "tsu": "つ", "chi": "ち", "shi": "し",
    "sha": "しゃ", "shu": "しゅ", "sho": "しょ",
    "cha": "ちゃ", "chu": "ちゅ", "cho": "cho",
    "cho": "ちょ",
    "kya": "きゃ", "kyu": "きゅ", "kyo": "きょ",
    "gya": "ぎゃ", "gyu":"ぎゅ", "gyo":"ぎょ",
    "nya": "にゃ", "nyu":"にゅ", "nyo":"にょ",
    "hya": "ひゃ", "hyu":"ひゅ", "hyo":"ひょ",
    "bya": "びゃ", "byu":"びゅ", "byo":"びょ",
    "pya": "ぴゃ", "pyu":"ぴゅ", "pyo":"ぴょ",
    "mya": "みゃ", "myu":"みゅ", "myo":"みょ",
    "rya": "りゃ", "ryu":"りゅ", "ryo":"りょ",
    "dya": "ぢゃ", "dyu":"ぢゅ", "dyo":"ぢょ",
    "ja": "ja",
    "ja": "じゃ", "ju":"じゅ", "jo":"じょ", "ji":"じ",
    "fu": "fu",
    "fu": "ふ"
  };

  Object.assign(hMap, dakuon, digraphs);

  let result = "";
  let i = 0;
  
  while (i < text.length) {
    const char = text[i];
    const nextChar = text[i + 1];
    
    if (char === nextChar && !"aeioun".includes(char)) {
      result += "っ";
      i++;
      continue;
    }

    let matched = false;
    for (const len of [3, 2, 1]) {
      if (i + len <= text.length) {
        const sub = text.substring(i, i + len);
        if (hMap[sub]) {
          result += hMap[sub];
          i += len;
          matched = true;
          break;
        }
      }
    }
    
    if (!matched) {
      result += char;
      i++;
    }
  }
  
  return result;
}

// Tra cứu Jisho API thông qua CORS Proxy (có cơ chế dự phòng tự động)
async function fetchJishoData(keyword) {
  const proxies = [
    { name: "corsproxy.io", url: url => `https://corsproxy.io/?${encodeURIComponent(url)}` },
    { name: "allorigins", url: url => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}` },
    { name: "azm-workers", url: url => `https://cors-anywhere.azm.workers.dev/${url}` }
  ];

  const targetUrl = `https://jisho.org/api/v1/search/words?keyword=${encodeURIComponent(keyword)}`;
  const attempts = proxies.map(async proxy => {
    const proxyUrl = proxy.url(targetUrl);
    const res = await fetchWithTimeout(proxyUrl, {}, ONLINE_LOOKUP_TIMEOUT_MS);
    if (!res.ok) {
      throw new Error(`${proxy.name} returned ${res.status}`);
    }

    const data = await res.json();
    if (!data || !Array.isArray(data.data)) {
      throw new Error(`${proxy.name} returned invalid Jisho payload`);
    }
    return data.data;
  });

  try {
    return await Promise.any(attempts);
  } catch (e) {
    console.warn("Tất cả proxy Jisho đều thất bại cho keyword:", keyword, e);
    return [];
  }
}

// Hàm điều phối tìm kiếm online (tích hợp dịch Việt-Nhật trực tiếp, đã tối ưu song song hóa API)
async function searchOnlineDictionary(query) {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const cacheKey = trimmed.toLowerCase();
  if (ONLINE_DICTIONARY_CACHE.has(cacheKey)) {
    return ONLINE_DICTIONARY_CACHE.get(cacheKey);
  }

  const hasJapanese = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/.test(trimmed);
  const hasVietnamese = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/.test(trimmed);
  const hasSpaces = trimmed.includes(" ");

  let searchKeywords = [];
  let directTranslation = null;
  let translatedEn = "";
  let translatedJaRomaji = "";

  if (hasJapanese) {
    searchKeywords.push(trimmed);
  } else if (hasVietnamese) {
    // Chỉ kích hoạt dịch khi có chữ tiếng Việt thực sự
    const [jaResult, enResult] = await Promise.all([
      translateTextAndRomaji(trimmed, "vi", "ja"),
      translateTextAndRomaji(trimmed, "vi", "en")
    ]);
    
    const translatedJa = jaResult.translation;
    translatedJaRomaji = jaResult.romaji;
    translatedEn = enResult.translation;

    if (translatedJa && translatedJa !== trimmed) {
      // Chuyển đổi Romaji của Google sang Hiragana để hiển thị Kana-only cho từ trực tiếp
      const kanaReading = convertRomajiToHiragana(translatedJaRomaji);
      
      directTranslation = {
        japanese: kanaReading ? `${translatedJa} (${kanaReading})` : translatedJa,
        meaning: trimmed.toLowerCase(),
        romaji: translatedJaRomaji ? translatedJaRomaji.toLowerCase() : ""
      };
      searchKeywords.push(translatedJa);
    }
    
    if (translatedEn && translatedEn !== trimmed) {
      searchKeywords.push(translatedEn);
    }
  } else {
    // Tiếng Anh / Romaji (không có kí tự tiếng Việt)
    searchKeywords.push(trimmed);
    if (hasSpaces) {
      // Nếu có khoảng trắng (ví dụ: se kai), thêm phiên bản bỏ khoảng trắng (sekai) để tìm trên Jisho
      const stripped = trimmed.replace(/\s+/g, "");
      searchKeywords.push(stripped);
    }
  }

  searchKeywords = [...new Set(searchKeywords)];
  const processedResults = [];
  
  // Tra cứu Jisho song song cho tất cả từ khóa
  const jishoDataList = await Promise.all(searchKeywords.map(keyword => fetchJishoData(keyword)));

  // Gom các mục cần dịch ngược nghĩa từ tiếng Anh sang tiếng Việt
  const itemsToTranslate = [];

  for (let i = 0; i < searchKeywords.length; i++) {
    const jishoResults = jishoDataList[i];
    if (jishoResults && jishoResults.length > 0) {
      const limitResults = jishoResults.slice(0, 3);
      for (const item of limitResults) {
        const jpObj = item.japanese?.[0] || {};
        const reading = jpObj.reading || "";
        const japanese = jpObj.word ? `${jpObj.word} (${jpObj.reading})` : jpObj.reading;
        const romaji = convertKanaToRomaji(reading);
        const englishDef = item.senses?.[0]?.english_definitions?.join(", ") || "";

        itemsToTranslate.push({
          japanese,
          romaji,
          englishDef,
          fallbackMeaning: trimmed.toLowerCase()
        });
      }
    }
  }

  // Dịch ngược song song toàn bộ định nghĩa từ tiếng Anh sang tiếng Việt để tăng tốc
  const translatedMeanings = await Promise.all(
    itemsToTranslate.map(async (item) => {
      if (item.englishDef) {
        try {
          return await translateText(item.englishDef, "en", "vi");
        } catch (e) {
          return item.fallbackMeaning;
        }
      }
      return item.fallbackMeaning;
    })
  );

  // Lưu các kết quả đã qua xử lý Jisho
  for (let i = 0; i < itemsToTranslate.length; i++) {
    processedResults.push({
      japanese: itemsToTranslate[i].japanese,
      romaji: itemsToTranslate[i].romaji,
      meaning: translatedMeanings[i].toLowerCase()
    });
  }

  // 4. Nếu có bản dịch trực tiếp, ưu tiên đưa lên vị trí đầu tiên
  if (directTranslation) {
    // So khớp xem Jisho có trả về từ nào trùng với bản dịch trực tiếp hay không để lấy Romaji chuẩn
    const matchInJisho = processedResults.find(r => {
      const cleanR = cleanToKanaOnly(r.japanese);
      return cleanR === directTranslation.japanese || r.japanese.includes(directTranslation.japanese);
    });

    if (matchInJisho) {
      directTranslation.romaji = matchInJisho.romaji;
      // Đưa lên đầu danh sách
      const filtered = processedResults.filter(r => r !== matchInJisho);
      processedResults.unshift(matchInJisho);
    } else {
      // Nếu Jisho rỗng hoặc không khớp, ta tự chuyển đổi Kana sang Romaji
      directTranslation.romaji = convertKanaToRomaji(cleanToKanaOnly(directTranslation.japanese));
      
      // Nếu là chữ Kanji hoàn toàn, Romaji có thể bị rỗng hoặc chứa ký tự Nhật -> tái sử dụng translatedEn hoặc translatedJaRomaji
      const hasJpChars = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/.test(directTranslation.romaji);
      if (hasJpChars || !directTranslation.romaji) {
        if (translatedJaRomaji) {
          directTranslation.romaji = translatedJaRomaji.toLowerCase();
        } else {
          if (!translatedEn) {
            translatedEn = await translateText(trimmed, "vi", "en");
          }
          directTranslation.romaji = translatedEn.toLowerCase().replace(/[^a-z\s]/g, "");
        }
      }
      processedResults.unshift(directTranslation);
    }
  }

  // Loại bỏ trùng lặp và giữ lại tối đa 5 kết quả
  const finalResults = [];
  const seen = new Set();
  for (const item of processedResults) {
    const key = cleanToKanaOnly(item.japanese) + "|" + item.romaji;
    if (!seen.has(key)) {
      seen.add(key);
      finalResults.push(item);
    }
  }

  const limitedResults = finalResults.slice(0, 5);
  ONLINE_DICTIONARY_CACHE.set(cacheKey, limitedResults);
  return limitedResults;
}

function convertKatakanaToHiragana(text) {
  if (!text) return "";
  return text.replace(/[\u30A1-\u30F6]/g, function(match) {
    var chr = match.charCodeAt(0) - 0x60;
    return String.fromCharCode(chr);
  });
}

function normalizeDictionaryText(text) {
  return removeVietnameseTones(String(text || "").toLowerCase().trim()).replace(/\s+/g, "");
}

function hasExactOfflineDictionaryMatch(results, query) {
  const normalizedQuery = normalizeDictionaryText(query);
  if (!normalizedQuery) return false;

  return results.some(item => {
    const variants = [
      item.japanese,
      cleanToKanaOnly(item.japanese),
      item.romaji,
      item.meaning
    ];

    return variants.some(value => normalizeDictionaryText(value) === normalizedQuery);
  });
}

function findExistingVocabMatch(japanese, romaji, projects = getProjects()) {
  const cleanJp = normalizeDictionaryText(cleanToKanaOnly(japanese));
  const cleanRomaji = normalizeDictionaryText(romaji);

  for (const project of projects) {
    for (const vocab of project.vocab || []) {
      const vocabJp = normalizeDictionaryText(cleanToKanaOnly(vocab.japanese));
      const vocabRomaji = normalizeDictionaryText(vocab.romaji);
      if ((cleanRomaji && cleanRomaji === vocabRomaji) || (cleanJp && cleanJp === vocabJp)) {
        return {
          ...vocab,
          projectId: project.id,
          projectName: project.name
        };
      }
    }
  }

  return null;
}

function setupDictionaryEvents() {
  const searchInput = document.getElementById("dict-search-input");
  const searchBtn = document.getElementById("dict-search-btn");
  const welcomePanel = document.getElementById("dict-welcome-panel");
  const resultsPanel = document.getElementById("dict-results-panel");
  const resultsContainer = document.getElementById("dict-results-container");
  const hiraganaOnlyCb = document.getElementById("dict-hiragana-only-cb");

  if (!searchInput) return;

  const performSearch = async () => {
    const query = searchInput.value;
    if (!query.trim()) {
      welcomePanel.style.display = "block";
      resultsPanel.style.display = "none";
      resultsContainer.innerHTML = "";
      return;
    }

    welcomePanel.style.display = "none";
    resultsPanel.style.display = "block";

    // 1. Tìm kiếm offline và hiển thị lập tức (đã gộp các kết quả tìm thấy trước đó)
    const offlineResults = searchDictionary(query);
    const hasExactOfflineMatch = hasExactOfflineDictionaryMatch(offlineResults, query);
    
    // Hiển thị trạng thái loading online
    renderDictionaryResultsCombined(offlineResults, [], !hasExactOfflineMatch, query);

    if (hasExactOfflineMatch) {
      return;
    }

    // 2. Tra cứu online bất đồng bộ
    try {
      const onlineResults = await searchOnlineDictionary(query);
      // Tự động lưu toàn bộ từ online tìm thấy vào cache từ điển của app
      if (onlineResults && onlineResults.length > 0) {
        onlineResults.forEach(item => saveToDictionaryCache(item));
      }
      renderDictionaryResultsCombined(offlineResults, onlineResults, false, query);
    } catch (err) {
      console.error("Tìm kiếm trực tuyến thất bại:", err);
      renderDictionaryResultsCombined(offlineResults, [], false, query);
    }
  };

  // Khôi phục tùy chọn lưu chỉ hiển thị Hiragana từ localStorage
  if (hiraganaOnlyCb) {
    const saved = localStorage.getItem("dict_hiragana_only") === "true";
    hiraganaOnlyCb.checked = saved;
    hiraganaOnlyCb.addEventListener("change", () => {
      localStorage.setItem("dict_hiragana_only", hiraganaOnlyCb.checked);
      // Thực hiện tìm kiếm lại lập tức để cập nhật hiển thị
      performSearch();
    });
  }

  // Nhấn nút Tìm kiếm
  if (searchBtn) {
    searchBtn.addEventListener("click", performSearch);
  }

  // Nhấn phím Enter trong ô nhập liệu
  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      performSearch();
    }
  });

  // Tự động xóa kết quả khi người dùng xóa trống ô tìm kiếm (trải nghiệm mượt mà)
  searchInput.addEventListener("input", (e) => {
    if (!e.target.value.trim()) {
      welcomePanel.style.display = "block";
      resultsPanel.style.display = "none";
      resultsContainer.innerHTML = "";
    }
  });
}

function renderDictionaryResultsCombined(offlineResults, onlineResults, isOnlineLoading, query) {
  const resultsContainer = document.getElementById("dict-results-container");
  const searchInput = document.getElementById("dict-search-input");
  const welcomePanel = document.getElementById("dict-welcome-panel");
  const resultsPanel = document.getElementById("dict-results-panel");
  
  const projects = getProjects();
  const hiraganaOnlyCb = document.getElementById("dict-hiragana-only-cb");
  const isHiraganaOnly = hiraganaOnlyCb ? hiraganaOnlyCb.checked : false;

  // Lấy dự án đã chọn lần trước để chọn mặc định
  let lastProjId = localStorage.getItem("last_selected_project_id") || "";
  
  // Nếu chưa có dự án được lưu hoặc dự án đó đã bị xóa, chọn dự án đầu tiên nếu có danh sách
  if (projects.length > 0) {
    const projectExists = projects.some(p => p.id === lastProjId);
    if (!projectExists) {
      lastProjId = projects[0].id;
      localStorage.setItem("last_selected_project_id", lastProjId);
    }
  }

  let optionsHtml = projects.map(p => {
    const isSelected = p.id === lastProjId ? "selected" : "";
    return `<option value="${escapeHtml(p.id)}" ${isSelected}>${escapeHtml(p.name)}</option>`;
  }).join("");

  if (projects.length === 0) {
    optionsHtml = `<option value="">(Chưa có dự án nào)</option>`;
  }

  // Nếu cả offline và online đều rỗng và đã tải xong, hiển thị Form tự tạo nhanh
  if (offlineResults.length === 0 && onlineResults.length === 0 && !isOnlineLoading) {
    const guessed = guessVocabFields(query);
    let displayGuessedJp = guessed.japanese;
    if (isHiraganaOnly) {
      displayGuessedJp = convertKatakanaToHiragana(displayGuessedJp);
    }

    resultsContainer.innerHTML = `
      <div class="glass-panel" style="max-width: 500px; margin: 20px auto; padding: 1.5rem; text-align: left; border: 2px solid var(--ink); box-shadow: var(--shadow); background: var(--paper);">
        <p style="text-align: center; color: var(--ink-soft); font-family: var(--font-serif); margin-bottom: 1rem;">
          🔍 Không tìm thấy từ khóa "${query}" trong từ điển. Bạn có muốn tự tạo nhanh từ này?
        </p>
        <div style="border-top: 1px dashed var(--line); margin: 1rem 0;"></div>
        <h3 style="font-size: 1.1rem; color: var(--accent); margin-bottom: 1rem; text-align: center; font-family: var(--font-display);">Tự Tạo Nhanh Từ Vựng</h3>
        
        <div class="form-group">
          <label style="font-size: 0.85rem;">Chọn dự án thêm vào *</label>
          <select class="form-control" id="quick-add-project" style="font-size: 0.9rem; height: 36px; padding: 5px 10px;">
            ${optionsHtml}
          </select>
        </div>
        <div class="form-group">
          <label style="font-size: 0.85rem;">Tiếng Nhật (Kanji/Kana) *</label>
          <input type="text" class="form-control" id="quick-add-japanese" value="${displayGuessedJp}" placeholder="Ví dụ: ねこ hoặc いぬ" style="font-size: 0.9rem; padding: 6px 12px;">
        </div>
        <div class="form-group">
          <label style="font-size: 0.85rem;">Romaji *</label>
          <input type="text" class="form-control" id="quick-add-romaji" value="${guessed.romaji}" placeholder="Ví dụ: neko" style="font-size: 0.9rem; padding: 6px 12px;">
        </div>
        <div class="form-group">
          <label style="font-size: 0.85rem;">Nghĩa Tiếng Việt *</label>
          <input type="text" class="form-control" id="quick-add-meaning" value="${guessed.meaning}" placeholder="Ví dụ: con mèo" style="font-size: 0.9rem; padding: 6px 12px;">
        </div>
        <button class="btn btn-primary" id="btn-quick-add-save" style="width: 100%; margin-top: 1rem; padding: 10px; font-size: 0.95rem;">➕ Lưu và thêm vào dự án</button>
      </div>
    `;

    const btnSave = document.getElementById("btn-quick-add-save");
    if (btnSave) {
      btnSave.onclick = () => {
        const projectId = document.getElementById("quick-add-project").value;
        if (!projectId) {
          alert("Vui lòng tạo một dự án mới trước khi thêm từ vựng!");
          return;
        }

        const japanese = document.getElementById("quick-add-japanese").value.trim();
        const romaji = document.getElementById("quick-add-romaji").value.trim().toLowerCase();
        const meaning = document.getElementById("quick-add-meaning").value.trim();

        if (!japanese || !romaji || !meaning) {
          alert("Vui lòng điền đầy đủ tất cả các trường!");
          return;
        }

        const added = addVocabToProject(projectId, { japanese, romaji, meaning });
        if (added) {
          // Lưu dự án đã chọn
          localStorage.setItem("last_selected_project_id", projectId);
          alert(`Đã thêm thành công từ "${japanese}" vào dự án.`);
          searchInput.value = "";
          welcomePanel.style.display = "block";
          resultsPanel.style.display = "none";
          resultsContainer.innerHTML = "";
        }
      };
    }

    const quickAddSelect = document.getElementById("quick-add-project");
    if (quickAddSelect) {
      quickAddSelect.onchange = (e) => {
        localStorage.setItem("last_selected_project_id", e.target.value);
      };
    }
    return;
  }

  // Khởi tạo bảng kết quả
  let html = `
    <div class="vocab-table-container">
      <table class="vocab-table">
        <thead>
          <tr>
            <th>Tiếng Nhật</th>
            <th>Romaji</th>
            <th>Nghĩa Tiếng Việt</th>
            <th style="width: 100px;">Nguồn</th>
            <th style="width: 250px; text-align: center;">Chọn dự án để thêm</th>
          </tr>
        </thead>
        <tbody>
  `;

  let itemIndex = 0;

  // 1. Render các dòng kết quả offline
  offlineResults.forEach(item => {
    let displayJp = cleanToKanaOnly(item.japanese);
    if (isHiraganaOnly) {
      displayJp = convertKatakanaToHiragana(displayJp);
    }
    const existingVocab = findExistingVocabMatch(displayJp, item.romaji, projects);
    const learningBadge = existingVocab
      ? `<div style="margin-top: 4px;">${getReviewBadgeHtml(existingVocab)} <span style="font-size: 11px; color: var(--ink-faint);">trong ${existingVocab.projectName}</span></div>`
      : "";

    html += `
      <tr style="background: rgba(79, 122, 74, 0.04);">
        <td data-label="Tiếng Nhật" class="vocab-jp-cell">
          ${displayJp}
          <button class="btn btn-secondary speak-row-btn" data-text="${displayJp}" style="width:24px; height:24px; font-size:0.7rem; vertical-align:middle; padding:0; border:none; background:transparent; box-shadow:none; cursor:pointer;" title="Nghe phát âm">🔊</button>
        </td>
        <td data-label="Romaji" style="font-family: var(--font-mono); font-size: 0.95rem; color: var(--ink-soft);">${item.romaji}</td>
        <td data-label="Ý nghĩa">${item.meaning}${learningBadge}</td>
        <td data-label="Nguồn"><span class="vocab-badge" style="background: var(--good-soft); color: var(--good); font-weight: bold;">Offline</span></td>
        <td data-label="Thao tác" style="text-align: center;">
          <div style="display: flex; gap: 0.4rem; justify-content: center; align-items: center;">
            <select class="form-control select-dict-project" data-index="${itemIndex}" style="padding: 4px 8px; font-size: 0.85rem; height: 30px; width: 140px; margin-bottom: 0;">
              ${optionsHtml}
            </select>
            <button class="btn btn-primary btn-add-dict-to-project" data-index="${itemIndex}" data-japanese="${displayJp}" data-romaji="${item.romaji}" data-meaning="${item.meaning}" style="height: 30px; padding: 0 10px; font-size: 10px;">➕ Thêm</button>
          </div>
        </td>
      </tr>
    `;
    itemIndex++;
  });

  // 2. Render các dòng kết quả online
  onlineResults.forEach(item => {
    // Tránh trùng lặp từ với kết quả offline
    const isDuplicate = offlineResults.some(off => {
      const cleanOffJp = cleanToKanaOnly(off.japanese).split(" ")[0].trim();
      const cleanItemJp = cleanToKanaOnly(item.japanese).split(" ")[0].trim();
      return cleanOffJp === cleanItemJp || off.romaji === item.romaji;
    });

    if (isDuplicate) return;

    let displayJp = cleanToKanaOnly(item.japanese);
    if (isHiraganaOnly) {
      displayJp = convertKatakanaToHiragana(displayJp);
    }
    const existingVocab = findExistingVocabMatch(displayJp, item.romaji, projects);
    const learningBadge = existingVocab
      ? `<div style="margin-top: 4px;">${getReviewBadgeHtml(existingVocab)} <span style="font-size: 11px; color: var(--ink-faint);">trong ${existingVocab.projectName}</span></div>`
      : "";

    html += `
      <tr>
        <td data-label="Tiếng Nhật" class="vocab-jp-cell">
          ${displayJp}
          <button class="btn btn-secondary speak-row-btn" data-text="${displayJp}" style="width:24px; height:24px; font-size:0.7rem; vertical-align:middle; padding:0; border:none; background:transparent; box-shadow:none; cursor:pointer;" title="Nghe phát âm">🔊</button>
        </td>
        <td data-label="Romaji" style="font-family: var(--font-mono); font-size: 0.95rem; color: var(--ink-soft);">${item.romaji}</td>
        <td data-label="Ý nghĩa">${item.meaning}${learningBadge}</td>
        <td data-label="Nguồn"><span class="vocab-badge" style="background: var(--accent-soft); color: var(--accent); font-weight: bold;">Online</span></td>
        <td data-label="Thao tác" style="text-align: center;">
          <div style="display: flex; gap: 0.4rem; justify-content: center; align-items: center;">
            <select class="form-control select-dict-project" data-index="${itemIndex}" style="padding: 4px 8px; font-size: 0.85rem; height: 30px; width: 140px; margin-bottom: 0;">
              ${optionsHtml}
            </select>
            <button class="btn btn-primary btn-add-dict-to-project" data-index="${itemIndex}" data-japanese="${displayJp}" data-romaji="${item.romaji}" data-meaning="${item.meaning}" style="height: 30px; padding: 0 10px; font-size: 10px;">➕ Thêm</button>
          </div>
        </td>
      </tr>
    `;
    itemIndex++;
  });

  html += `
        </tbody>
      </table>
    </div>
  `;

  // Thêm loading bar ở dưới cùng nếu đang tra cứu online
  if (isOnlineLoading) {
    html += `
      <div id="dict-online-loading" style="display: flex; align-items: center; justify-content: center; gap: 8px; padding: 12px; color: var(--ink-soft); font-family: var(--font-serif); font-size: 13px; border: 1px solid var(--line-strong); border-top: none; border-radius: 0 0 var(--radius) var(--radius); background: var(--field);">
        <span class="spinner" style="width: 14px; height: 14px; border: 2px solid var(--line); border-top-color: var(--accent); border-radius: 50%; display: inline-block; animation: spin 0.8s linear infinite;"></span>
        <span>Đang tìm kiếm thêm trên từ điển trực tuyến...</span>
      </div>
    `;
  }

  resultsContainer.innerHTML = html;

  // Lắng nghe phát âm
  resultsContainer.querySelectorAll(".speak-row-btn").forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      speakJapanese(btn.getAttribute("data-text"));
    };
  });

  // Lắng nghe nút Thêm vào dự án
  resultsContainer.querySelectorAll(".btn-add-dict-to-project").forEach(btn => {
    btn.onclick = (e) => {
      const index = btn.getAttribute("data-index");
      const selectEl = resultsContainer.querySelector(`.select-dict-project[data-index="${index}"]`);
      const projectId = selectEl.value;

      if (!projectId) {
        alert("Vui lòng tạo một dự án mới trước khi thêm từ vựng!");
        return;
      }

      const japanese = btn.getAttribute("data-japanese");
      const romaji = btn.getAttribute("data-romaji");
      const meaning = btn.getAttribute("data-meaning");

      const added = addVocabToProject(projectId, { japanese, romaji, meaning });
      if (added) {
        // Lưu dự án vừa thêm vào làm mặc định cho lần sau
        localStorage.setItem("last_selected_project_id", projectId);
        
        btn.textContent = "✔️ Đã thêm";
        btn.classList.remove("btn-primary");
        btn.classList.add("btn-success");
        btn.disabled = true;
        selectEl.disabled = true;
      }
    };
  });

  // Lắng nghe sự thay đổi của các dropdown để lưu lại và đồng bộ tất cả các dòng khác trong bảng
  resultsContainer.querySelectorAll(".select-dict-project").forEach(select => {
    select.onchange = (e) => {
      const selectedValue = e.target.value;
      localStorage.setItem("last_selected_project_id", selectedValue);
      // Đồng bộ tất cả các select khác chưa bị vô hiệu hóa (chưa thêm thành công)
      resultsContainer.querySelectorAll(".select-dict-project").forEach(s => {
        if (!s.disabled) {
          s.value = selectedValue;
        }
      });
    };
  });
}

const KANA_SETTINGS_KEY = "nihongo_kana_settings";

function getKanaSettings() {
  const defaults = {
    delay: 1.2,
    pauseOnWrong: true,
    soundEnabled: true,
    confettiEnabled: true,
    confettiThreshold: 80,
    practiceMode: "quiz_kana_to_romaji",
    answerSource: "all"
  };
  
  try {
    const saved = localStorage.getItem(KANA_SETTINGS_KEY);
    if (saved) {
      return { ...defaults, ...JSON.parse(saved) };
    }
  } catch (e) {
    console.error("Lỗi khi đọc cài đặt Kana:", e);
  }
  return defaults;
}

function saveKanaSettings(settings) {
  try {
    localStorage.setItem(KANA_SETTINGS_KEY, JSON.stringify(settings));
  } catch (e) {
    console.error("Lỗi khi lưu cài đặt Kana:", e);
  }
}

// Hàm phát âm thanh phản hồi bằng Web Audio API
function playFeedbackSound(isCorrect) {
  if (sheetsStealth?.isActive()) return;
  const isQuizActive = document.getElementById("quiz-active-view")?.classList.contains("active");
  if (isQuizActive) {
    if (quizActiveSettings.muteSounds) return;
  } else {
    const settings = getKanaSettings();
    if (!settings.soundEnabled) return;
  }

  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    
    if (isCorrect) {
      // Âm thanh báo ĐÚNG: âm thanh tinh tinh vui tươi (2 nốt tăng dần)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.1); // E5
      
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.15, ctx.currentTime + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } else {
      // Âm thanh báo SAI: âm thanh trầm rè buồn (1 nốt thấp kéo dài giảm dần tần số)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(150, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.25);
      
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.15, ctx.currentTime + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    }
  } catch (e) {
    console.warn("Lỗi khi phát âm thanh Web Audio API:", e);
  }
}

// Hiệu ứng tung hoa bằng canvas động
export function triggerConfetti() {
  const canvas = document.createElement("canvas");
  canvas.style.position = "fixed";
  canvas.style.top = "0";
  canvas.style.left = "0";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "9999";
  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  let width = (canvas.width = window.innerWidth);
  let height = (canvas.height = window.innerHeight);

  const resizeHandler = () => {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  };
  window.addEventListener("resize", resizeHandler);

  const colors = ["#e07a5f", "#3d405b", "#81b29a", "#f2cc8f", "#9b5de5", "#f15bb5", "#00bbf9", "#00f5d4"];
  const particles = [];
  
  for (let i = 0; i < 120; i++) {
    particles.push({
      x: Math.random() * width,
      y: Math.random() * -height - 20,
      r: Math.random() * 6 + 4,
      d: Math.random() * width,
      color: colors[Math.floor(Math.random() * colors.length)],
      tilt: Math.random() * 10 - 5,
      tiltAngleIncremental: Math.random() * 0.07 + 0.02,
      tiltAngle: 0,
      speed: Math.random() * 3 + 2
    });
  }

  let animationFrameId;
  const startTime = Date.now();

  function draw() {
    ctx.clearRect(0, 0, width, height);
    
    let active = false;
    particles.forEach(p => {
      p.tiltAngle += p.tiltAngleIncremental;
      p.y += p.speed;
      p.x += Math.sin(p.tiltAngle) * 0.5;
      p.tilt = Math.sin(p.tiltAngle - p.r / 2) * 5;

      if (p.y < height) {
        active = true;
      }

      ctx.beginPath();
      ctx.lineWidth = p.r;
      ctx.strokeStyle = p.color;
      ctx.moveTo(p.x + p.tilt + p.r / 2, p.y);
      ctx.lineTo(p.x + p.tilt, p.y + p.tilt + p.r / 2);
      ctx.stroke();
    });

    const elapsed = Date.now() - startTime;
    if (active && elapsed < 4000) {
      animationFrameId = requestAnimationFrame(draw);
    } else {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", resizeHandler);
      canvas.remove();
    }
  }

  draw();
}


// ================= KANA PRACTICE LOGIC =================

// Trạng thái luyện tập bảng chữ cái
let selectedKanaList = [];
let activeKanaQuizList = [];
let currentKanaQuizIndex = 0;
let correctKanaQuizCount = 0;

let currentKanaCardIndex = 0;
let isCardFlipped = false;

let currentKanaDrawIndex = 0;
let isDrawingOnCanvas = false;
let canvasLastX = 0;
let canvasLastY = 0;
let userStrokeCount = 0; // Đếm số nét vẽ thực tế của người dùng
let userStrokes = []; // Lưu trữ tọa độ chi tiết các nét vẽ
let isCanvasEventsBound = false; // Tránh bind trùng sự kiện canvas

// Hàm helper lưu danh sách chữ cái Kana đã chọn vào localStorage
function findKanaBySelectionKey(list, key) {
  return list.find(item => getKanaKey(item) === key || item.romaji === key || item.kana === key);
}

function isKanaSavedSelectionMatch(savedSelection, item) {
  if (!savedSelection) return true;
  return savedSelection.includes(getKanaKey(item)) || savedSelection.includes(item.romaji);
}

function formatKanaRomajiLabel(item) {
  return getKanaAnswerLabels(item).join("/");
}

function saveKanaSelection(kanaType) {
  const checkedBoxes = document.querySelectorAll(".kana-checkbox:checked");
  const checkedRomajis = Array.from(checkedBoxes).map(cb => cb.value);
  localStorage.setItem(`web_fcard_selected_${kanaType}`, JSON.stringify(checkedRomajis));
}

function getKanaExtendedOpen(kanaType) {
  return localStorage.getItem(`web_fcard_kana_extended_open_${kanaType}`) === "true";
}

function setKanaExtendedOpen(kanaType, isOpen) {
  localStorage.setItem(`web_fcard_kana_extended_open_${kanaType}`, isOpen ? "true" : "false");
}

// Khởi tạo các sự kiện cho bảng chữ cái
function setupKanaEvents() {
  const selectAllBtn = document.getElementById("kana-select-all");
  const selectNoneBtn = document.getElementById("kana-select-none");
  const startBtn = document.getElementById("start-kana-practice-btn");

  const settings = getKanaSettings();

  // Khởi tạo và thiết lập sự kiện cho group Cách Luyện Tập
  const practiceModeGroup = document.getElementById("kana-practice-mode-group");
  if (practiceModeGroup) {
    const practiceCards = practiceModeGroup.querySelectorAll(".option-card");
    practiceCards.forEach(card => card.classList.remove("selected"));
    
    const currentMode = settings.practiceMode || "quiz_kana_to_romaji";
    const activeCard = practiceModeGroup.querySelector(`[data-value="${currentMode}"]`);
    if (activeCard) activeCard.classList.add("selected");
    
    practiceCards.forEach(card => {
      card.onclick = () => {
        practiceCards.forEach(c => c.classList.remove("selected"));
        card.classList.add("selected");
        
        const currentSettings = getKanaSettings();
        currentSettings.practiceMode = card.getAttribute("data-value");
        saveKanaSettings(currentSettings);
        
        const quizModeSelect = document.getElementById("kana-quiz-mode-select");
        if (quizModeSelect) {
          quizModeSelect.value = currentSettings.practiceMode;
        }
        
        const practiceView = document.getElementById("kana-practice-view");
        const subTabQuiz = document.getElementById("sub-tab-quiz");
        if (practiceView && practiceView.classList.contains("active") && subTabQuiz && subTabQuiz.classList.contains("active-sub-tab")) {
          startKanaQuiz();
        }
      };
    });
  }

  // Khởi tạo và thiết lập sự kiện cho group Nguồn Đáp Án Trắc Nghiệm
  const answerSourceGroup = document.getElementById("kana-answer-source-group");
  if (answerSourceGroup) {
    const answerCards = answerSourceGroup.querySelectorAll(".option-card");
    answerCards.forEach(card => card.classList.remove("selected"));
    
    const currentSource = settings.answerSource || "all";
    const activeCard = answerSourceGroup.querySelector(`[data-value="${currentSource}"]`);
    if (activeCard) activeCard.classList.add("selected");
    
    answerCards.forEach(card => {
      card.onclick = () => {
        answerCards.forEach(c => c.classList.remove("selected"));
        card.classList.add("selected");
        
        const currentSettings = getKanaSettings();
        currentSettings.answerSource = card.getAttribute("data-value");
        saveKanaSettings(currentSettings);
        
        const practiceView = document.getElementById("kana-practice-view");
        const subTabQuiz = document.getElementById("sub-tab-quiz");
        if (practiceView && practiceView.classList.contains("active") && subTabQuiz && subTabQuiz.classList.contains("active-sub-tab")) {
          startKanaQuiz();
        }
      };
    });
  }
  
  // Đăng ký thay đổi bảng chữ cái (Hiragana / Katakana)
  document.getElementById("kana-type-hira").onclick = () => renderKanaSetup();
  document.getElementById("kana-type-kata").onclick = () => renderKanaSetup();

  // Chọn tất cả
  if (selectAllBtn) {
    selectAllBtn.onclick = () => {
      document.querySelectorAll(".kana-checkbox").forEach(cb => cb.checked = true);
      document.querySelectorAll(".kana-row-select-all").forEach(cb => cb.checked = true);
      const kanaType = document.querySelector('input[name="kana-type"]:checked').value;
      saveKanaSelection(kanaType);
      updateCountToSelection();
    };
  }

  // Bỏ chọn hết
  if (selectNoneBtn) {
    selectNoneBtn.onclick = () => {
      document.querySelectorAll(".kana-checkbox").forEach(cb => cb.checked = false);
      document.querySelectorAll(".kana-row-select-all").forEach(cb => cb.checked = false);
      const kanaType = document.querySelector('input[name="kana-type"]:checked').value;
      saveKanaSelection(kanaType);
      updateCountToSelection();
    };
  }

  // Lắng nghe các nút nhân nhanh số lượng câu hỏi
  document.querySelectorAll(".kana-mul-btn").forEach(btn => {
    btn.onclick = () => {
      const mul = parseInt(btn.getAttribute("data-mul"), 10) || 1;
      const checkedBoxes = document.querySelectorAll(".kana-checkbox:checked");
      const countInput = document.getElementById("kana-setup-count");
      if (countInput) {
        const newVal = checkedBoxes.length * mul;
        countInput.value = newVal;
        localStorage.setItem("web_fcard_kana_practice_count", newVal);
      }
    };
  });

  // Lắng nghe thay đổi trực tiếp trên ô nhập số lượng câu hỏi
  const countInput = document.getElementById("kana-setup-count");
  if (countInput) {
    // Đọc giá trị đã lưu trước đó nếu có
    const savedCount = localStorage.getItem("web_fcard_kana_practice_count");
    if (savedCount !== null) {
      countInput.value = savedCount;
    }

    countInput.addEventListener("input", (e) => {
      const val = parseInt(e.target.value, 10);
      if (!isNaN(val) && val > 0) {
        localStorage.setItem("web_fcard_kana_practice_count", val);
      }
    });
  }

  // Bấm bắt đầu luyện tập
  if (startBtn) {
    startBtn.onclick = () => {
      const checkedBoxes = document.querySelectorAll(".kana-checkbox:checked");
      if (checkedBoxes.length === 0) {
        alert("Vui lòng chọn ít nhất 1 kí tự để luyện tập!");
        return;
      }

      // Thu thập danh sách chữ cái đã chọn
      selectedKanaList = [];
      const kanaType = document.querySelector('input[name="kana-type"]:checked').value;
      const listSource = kanaType === "hiragana" ? HIRAGANA_LIST : KATAKANA_LIST;

      checkedBoxes.forEach(cb => {
        const selectionKey = cb.value;
        const found = findKanaBySelectionKey(listSource, selectionKey);
        if (found) {
          selectedKanaList.push(found);
        }
      });

      // Trộn ngẫu nhiên danh sách luyện tập
      selectedKanaList.sort(() => Math.random() - 0.5);

      // Chuyển sang màn hình luyện tập
      switchView("kana-practice-view");
      
      // Đặt tiêu đề
      document.getElementById("kana-practice-title").textContent = `Luyện ${kanaType === "hiragana" ? "Hiragana" : "Katakana"}`;

      // Bật mặc định sub-tab trắc nghiệm
      switchKanaSubTab("quiz");
    };
  }

  // Đăng ký chuyển đổi sub-tab trong đấu trường luyện chữ cái
  document.getElementById("sub-tab-quiz").onclick = () => switchKanaSubTab("quiz");
  document.getElementById("sub-tab-card").onclick = () => switchKanaSubTab("card");
  document.getElementById("sub-tab-draw").onclick = () => switchKanaSubTab("draw");

  // Nút quay lại trang setup chữ cái
  document.getElementById("back-to-kana-setup-btn").onclick = () => {
    switchView("kana-setup-view");
  };

  // Đăng ký Cài đặt Luyện chữ cái
  const settingsBtn = document.getElementById("kana-settings-btn");
  const settingsModal = document.getElementById("kana-settings-modal");
  const closeSettingsBtn = document.getElementById("close-kana-settings-modal-btn");
  const settingsForm = document.getElementById("kana-settings-form");
  const confettiCb = document.getElementById("kana-settings-confetti");

  if (settingsBtn && settingsModal) {
    settingsBtn.onclick = () => {
      const settings = getKanaSettings();
      document.getElementById("kana-settings-delay").value = settings.delay;
      document.getElementById("kana-settings-pause-on-wrong").checked = settings.pauseOnWrong;
      document.getElementById("kana-settings-sound").checked = settings.soundEnabled;
      confettiCb.checked = settings.confettiEnabled;
      
      const thresholdInput = document.getElementById("kana-settings-confetti-threshold");
      const thresholdGroup = document.getElementById("kana-settings-confetti-threshold-group");
      thresholdInput.value = settings.confettiThreshold;
      thresholdGroup.style.display = settings.confettiEnabled ? "block" : "none";
      
      settingsModal.classList.add("active");
    };
  }

  if (confettiCb) {
    confettiCb.onchange = () => {
      const thresholdGroup = document.getElementById("kana-settings-confetti-threshold-group");
      thresholdGroup.style.display = confettiCb.checked ? "block" : "none";
    };
  }

  if (closeSettingsBtn && settingsModal) {
    closeSettingsBtn.onclick = () => {
      settingsModal.classList.remove("active");
    };
  }

  if (settingsForm && settingsModal) {
    settingsForm.onsubmit = (e) => {
      e.preventDefault();
      const delay = parseFloat(document.getElementById("kana-settings-delay").value) || 0;
      const pauseOnWrong = document.getElementById("kana-settings-pause-on-wrong").checked;
      const soundEnabled = document.getElementById("kana-settings-sound").checked;
      const confettiEnabled = confettiCb.checked;
      const confettiThreshold = parseInt(document.getElementById("kana-settings-confetti-threshold").value) || 0;
      
      const currentSettings = getKanaSettings();
      saveKanaSettings({
        ...currentSettings,
        delay,
        pauseOnWrong,
        soundEnabled,
        confettiEnabled,
        confettiThreshold
      });
      
      settingsModal.classList.remove("active");
    };
  }

  // Thiết lập sự kiện cho trắc nghiệm và flashcard
  setupKanaQuizEvents();
  setupKanaCardEvents();
  setupKanaDrawEvents();
}

// Vẽ danh sách chữ cái có checkbox phân theo hàng
function renderKanaSetup() {
  const kanaType = document.querySelector('input[name="kana-type"]:checked').value;
  const grid = document.getElementById("kana-selection-grid");
  if (!grid) return;

  const list = kanaType === "hiragana" ? HIRAGANA_LIST : KATAKANA_LIST;
  grid.innerHTML = "";

  // Tùy chỉnh style của grid để phục vụ layout flex phân hàng ngang
  grid.style.display = "flex";
  grid.style.flexDirection = "column";
  grid.style.gap = "12px";
  grid.style.padding = "12px";

  // Đọc danh sách đã lưu từ localStorage
  let savedSelection = null;
  try {
    const savedStr = localStorage.getItem(`web_fcard_selected_${kanaType}`);
    if (savedStr) {
      savedSelection = JSON.parse(savedStr);
    }
  } catch (e) {
    console.error("Lỗi khi đọc danh sách chữ cái đã chọn:", e);
  }

  const KANA_ROWS = [
    { rowName: "Hàng A", keys: ["a", "i", "u", "e", "o"] },
    { rowName: "Hàng KA", keys: ["ka", "ki", "ku", "ke", "ko"] },
    { rowName: "Hàng SA", keys: ["sa", "shi", "su", "se", "so"] },
    { rowName: "Hàng TA", keys: ["ta", "chi", "tsu", "te", "to"] },
    { rowName: "Hàng NA", keys: ["na", "ni", "nu", "ne", "no"] },
    { rowName: "Hàng HA", keys: ["ha", "hi", "fu", "he", "ho"] },
    { rowName: "Hàng MA", keys: ["ma", "mi", "mu", "me", "mo"] },
    { rowName: "Hàng YA", keys: ["ya", "yu", "yo"] },
    { rowName: "Hàng RA", keys: ["ra", "ri", "ru", "re", "ro"] },
    { rowName: "Hàng WA", keys: ["wa", "wo", "n"] }
  ];

  const KANA_EXTENDED_ROWS = [
    { rowName: "Hàng G", keys: ["ga", "gi", "gu", "ge", "go"] },
    { rowName: "Hàng Z", keys: ["za", "ji", "zu", "ze", "zo"] },
    { rowName: "Hàng D", keys: ["da", "di", "du", "de", "do"] },
    { rowName: "Hàng B", keys: ["ba", "bi", "bu", "be", "bo"] },
    { rowName: "Hàng P", keys: ["pa", "pi", "pu", "pe", "po"] }
  ];

  const renderKanaRow = (row, parent) => {
    // Lọc danh sách chữ mẫu thuộc hàng này
    const rowItems = row.keys.map(key => findKanaBySelectionKey(list, key)).filter(Boolean);
    if (rowItems.length === 0) return;

    const rowContainer = document.createElement("div");
    rowContainer.className = "kana-row";
    
    // Header của hàng chứa checkbox Chọn cả hàng
    const rowHeader = document.createElement("div");
    rowHeader.className = "kana-row-header";

    const rowCheckboxId = `row-select-${row.rowName.replace(/\s+/g, '-').toLowerCase()}`;
    
    // Xác định trạng thái check của hàng
    const totalRowItems = rowItems.length;
    const checkedRowItems = rowItems.filter(item => isKanaSavedSelectionMatch(savedSelection, item)).length;
    const isRowAllChecked = totalRowItems === checkedRowItems;

    rowHeader.innerHTML = `
      <input type="checkbox" id="${rowCheckboxId}" class="kana-row-select-all" ${isRowAllChecked ? "checked" : ""} style="accent-color: var(--accent); cursor: pointer; width: 15px; height: 15px;">
      <label for="${rowCheckboxId}" style="font-weight: bold; cursor: pointer; font-size: 13px; color: var(--accent); font-family: var(--font-serif); user-select: none; margin-bottom: 0; text-transform: none; letter-spacing: normal;">${row.rowName}</label>
    `;

    // Nhóm chứa các ô checkbox của từng chữ cái
    const rowItemsContainer = document.createElement("div");
    rowItemsContainer.style.display = "flex";
    rowItemsContainer.style.flexWrap = "wrap";
    rowItemsContainer.style.gap = "8px";
    rowItemsContainer.style.flex = "1";

    rowItems.forEach(item => {
      const isChecked = isKanaSavedSelectionMatch(savedSelection, item);
      const itemEl = document.createElement("label");
      itemEl.style.display = "flex";
      itemEl.style.alignItems = "center";
      itemEl.style.gap = "6px";
      itemEl.style.cursor = "pointer";
      itemEl.style.padding = "4px 8px";
      itemEl.style.borderRadius = "4px";
      itemEl.style.border = "1px solid var(--line)";
      itemEl.style.background = "var(--paper)";
      itemEl.style.fontFamily = "var(--font-mono)";
      itemEl.style.fontSize = "13px";
      itemEl.style.margin = "0";

      itemEl.innerHTML = `
        <input type="checkbox" class="kana-checkbox" value="${getKanaKey(item)}" ${isChecked ? "checked" : ""} style="accent-color: var(--accent); margin: 0; width: 14px; height: 14px;">
        <span style="font-family: var(--font-jp); font-size: 16px; font-weight: bold; color: var(--accent); margin-right: 2px;">${item.kana}</span>
        <span>${formatKanaRomajiLabel(item)}</span>
      `;

      rowItemsContainer.appendChild(itemEl);
    });

    rowContainer.appendChild(rowHeader);
    rowContainer.appendChild(rowItemsContainer);
    parent.appendChild(rowContainer);

    // Lắng nghe sự kiện tick/untick của checkbox Chọn cả hàng
    const rowSelectAllCb = rowHeader.querySelector(".kana-row-select-all");
    rowSelectAllCb.addEventListener("change", (e) => {
      const isChecked = e.target.checked;
      rowItemsContainer.querySelectorAll(".kana-checkbox").forEach(cb => {
        cb.checked = isChecked;
      });
      saveKanaSelection(kanaType);
      updateCountToSelection();
    });

    // Cập nhật trạng thái checkbox Chọn cả hàng dựa trên các checkbox con
    rowItemsContainer.querySelectorAll(".kana-checkbox").forEach(cb => {
      cb.addEventListener("change", () => {
        const totalCbs = rowItemsContainer.querySelectorAll(".kana-checkbox").length;
        const checkedCbs = rowItemsContainer.querySelectorAll(".kana-checkbox:checked").length;
        rowSelectAllCb.checked = totalCbs === checkedCbs;
        saveKanaSelection(kanaType);
        updateCountToSelection();
      });
    });
  };

  KANA_ROWS.forEach(row => renderKanaRow(row, grid));

  const extendedRowsOpen = getKanaExtendedOpen(kanaType);
  const extendedItemsCount = KANA_EXTENDED_ROWS.reduce((sum, row) => {
    return sum + row.keys.map(key => findKanaBySelectionKey(list, key)).filter(Boolean).length;
  }, 0);

  const extendedToggle = document.createElement("button");
  extendedToggle.type = "button";
  extendedToggle.className = `kana-extended-toggle ${extendedRowsOpen ? "open" : ""}`;
  extendedToggle.setAttribute("aria-expanded", extendedRowsOpen ? "true" : "false");
  extendedToggle.innerHTML = `
    <span class="kana-extended-toggle-main">
      <span class="kana-extended-toggle-arrow">${extendedRowsOpen ? "▾" : "▸"}</span>
      <span>Âm đục / bán đục</span>
    </span>
    <span class="kana-extended-toggle-meta">G, Z, D, B, P · ${extendedItemsCount} chữ</span>
  `;

  const extendedPanel = document.createElement("div");
  extendedPanel.className = "kana-extended-panel";
  extendedPanel.style.display = extendedRowsOpen ? "flex" : "none";

  KANA_EXTENDED_ROWS.forEach(row => renderKanaRow(row, extendedPanel));

  extendedToggle.onclick = () => {
    setKanaExtendedOpen(kanaType, !getKanaExtendedOpen(kanaType));
    renderKanaSetup();
  };

  grid.appendChild(extendedToggle);
  grid.appendChild(extendedPanel);

  // Cập nhật số lượng mặc định sau khi render toàn bộ lưới (đọc từ localStorage)
  updateKanaSetupCountDefault();
}

function updateKanaSetupCountDefault() {
  const countInput = document.getElementById("kana-setup-count");
  if (!countInput) return;

  const savedCount = localStorage.getItem("web_fcard_kana_practice_count");
  if (savedCount !== null) {
    countInput.value = savedCount;
  } else {
    const checkedBoxes = document.querySelectorAll(".kana-checkbox:checked");
    countInput.value = checkedBoxes.length;
  }
}

function updateCountToSelection() {
  const countInput = document.getElementById("kana-setup-count");
  if (!countInput) return;

  const checkedBoxes = document.querySelectorAll(".kana-checkbox:checked");
  countInput.value = checkedBoxes.length;
  localStorage.setItem("web_fcard_kana_practice_count", checkedBoxes.length);
}

// Chuyển đổi các tab con trong Luyện tập
function switchKanaSubTab(subTabId) {
  // Active tab button
  document.getElementById("sub-tab-quiz").classList.remove("active-sub-tab");
  document.getElementById("sub-tab-card").classList.remove("active-sub-tab");
  document.getElementById("sub-tab-draw").classList.remove("active-sub-tab");
  document.getElementById(`sub-tab-${subTabId}`).classList.add("active-sub-tab");

  // Show/Hide các sub view tương ứng
  document.getElementById("kana-sub-view-quiz").style.display = "none";
  document.getElementById("kana-sub-view-card").style.display = "none";
  document.getElementById("kana-sub-view-draw").style.display = "none";
  document.getElementById(`kana-sub-view-${subTabId}`).style.display = "block";

  // Khởi chạy logic tương ứng cho sub tab
  if (subTabId === "quiz") {
    startKanaQuiz();
  } else if (subTabId === "card") {
    startKanaCard();
  } else if (subTabId === "draw") {
    startKanaDraw();
  }
}

// --- SUB-VIEW 1: TRẮC NGHIỆM ---
function setupKanaQuizEvents() {
  const quizModeSelect = document.getElementById("kana-quiz-mode-select");
  const settings = getKanaSettings();
  if (quizModeSelect) {
    quizModeSelect.value = settings.practiceMode || "quiz_kana_to_romaji";
  }

  const handleModeChange = (val) => {
    // Lưu cài đặt mới
    const settings = getKanaSettings();
    settings.practiceMode = val;
    saveKanaSettings(settings);

    // Đồng bộ UI
    if (quizModeSelect) quizModeSelect.value = val;

    // Đồng bộ ngược lại các option-cards ở Setup View
    const practiceModeGroup = document.getElementById("kana-practice-mode-group");
    if (practiceModeGroup) {
      practiceModeGroup.querySelectorAll(".option-card").forEach(card => {
        if (card.getAttribute("data-value") === val) {
          card.classList.add("selected");
        } else {
          card.classList.remove("selected");
        }
      });
    }

    // Reset quiz nếu đang chạy và ở tab trắc nghiệm
    const practiceView = document.getElementById("kana-practice-view");
    const subTabQuiz = document.getElementById("sub-tab-quiz");
    if (practiceView && practiceView.classList.contains("active") && subTabQuiz && subTabQuiz.classList.contains("active-sub-tab")) {
      startKanaQuiz();
    }
  };

  if (quizModeSelect) {
    quizModeSelect.onchange = (e) => handleModeChange(e.target.value);
  }
}

function startKanaQuiz() {
  if (selectedKanaList.length === 0) {
    return;
  }

  // Đọc số lượng câu hỏi từ ô nhập
  const countInput = document.getElementById("kana-setup-count");
  let practiceCount = selectedKanaList.length;
  if (countInput) {
    const val = parseInt(countInput.value, 10);
    if (!isNaN(val) && val > 0) {
      practiceCount = val;
    }
  }

  // Clone danh sách được chọn
  let list = [...selectedKanaList];
  let rawQuizList = [];

  if (practiceCount <= list.length) {
    // Trộn ngẫu nhiên và cắt lấy đúng số lượng yêu cầu
    list.sort(() => Math.random() - 0.5);
    rawQuizList = list.slice(0, practiceCount);
  } else {
    // Lặp lại ngẫu nhiên các kí tự được chọn
    let combinedList = [];
    const fullCycles = Math.floor(practiceCount / list.length);
    for (let i = 0; i < fullCycles; i++) {
      combinedList = combinedList.concat(list.map(item => ({ ...item })));
    }
    
    const remainder = practiceCount % list.length;
    if (remainder > 0) {
      const shuffledList = [...list].sort(() => Math.random() - 0.5);
      for (let i = 0; i < remainder; i++) {
        combinedList.push({ ...shuffledList[i] });
      }
    }
    rawQuizList = combinedList;
  }

  // Sắp xếp lại danh sách câu hỏi sử dụng thuật toán greedy để tránh trùng lặp liên tiếp
  activeKanaQuizList = generateWithoutConsecutiveDuplicates(rawQuizList);

  currentKanaQuizIndex = 0;
  correctKanaQuizCount = 0;

  renderKanaQuizQuestion();
}

function generateWithoutConsecutiveDuplicates(items) {
  if (items.length <= 1) return [...items];
  
  // Đếm số lượng của từng kí tự (theo romaji)
  const frequencyMap = {};
  const itemMap = {}; // Lưu trữ mẫu đại diện cho từng romaji
  items.forEach(item => {
    frequencyMap[item.romaji] = (frequencyMap[item.romaji] || 0) + 1;
    if (!itemMap[item.romaji]) {
      itemMap[item.romaji] = [];
    }
    itemMap[item.romaji].push(item);
  });

  const uniqueKeys = Object.keys(frequencyMap);
  if (uniqueKeys.length <= 1) {
    // Nếu chỉ có 1 kí tự duy nhất, không thể tránh lặp liên tiếp
    return [...items].sort(() => Math.random() - 0.5);
  }

  const result = [];
  let lastRomaji = null;

  for (let step = 0; step < items.length; step++) {
    // Tìm các ứng viên có tần suất còn lại lớn nhất và không trùng với lastRomaji
    let maxFreq = 0;
    let candidates = [];

    uniqueKeys.forEach(key => {
      if (key !== lastRomaji && frequencyMap[key] > 0) {
        if (frequencyMap[key] > maxFreq) {
          maxFreq = frequencyMap[key];
          candidates = [key];
        } else if (frequencyMap[key] === maxFreq) {
          candidates.push(key);
        }
      }
    });

    // Nếu không tìm thấy ứng viên nào hợp lệ (các kí tự còn lại đều trùng với lastRomaji)
    if (candidates.length === 0) {
      // Đành phải bốc đại diện của bất kỳ kí tự nào còn số dư
      uniqueKeys.forEach(key => {
        if (frequencyMap[key] > 0) {
          candidates.push(key);
        }
      });
    }

    // Chọn ngẫu nhiên một trong các ứng viên tốt nhất
    const chosenKey = candidates[Math.floor(Math.random() * candidates.length)];
    
    // Giảm tần suất và thêm vào kết quả
    frequencyMap[chosenKey]--;
    const chosenItem = itemMap[chosenKey].pop();
    result.push(chosenItem);
    lastRomaji = chosenKey;
  }

  return result;
}

function renderKanaQuizQuestion() {
  const optionsContainer = document.getElementById("kana-quiz-options-container");
  const inputContainer = document.getElementById("kana-quiz-input-container");

  if (currentKanaQuizIndex >= activeKanaQuizList.length) {
    // Kết thúc lượt trắc nghiệm, hiển thị thông báo điểm
    if (inputContainer) inputContainer.style.display = "none";
    if (optionsContainer) {
      optionsContainer.style.display = "block";
      optionsContainer.innerHTML = "";
    }
    
    document.getElementById("kana-quiz-question-word").textContent = "Xong!";
    document.getElementById("kana-quiz-question-word").className = "quiz-question-word meaning-word";
    document.getElementById("kana-quiz-counter").textContent = "Hoàn thành!";
    
    const accuracy = Math.round((correctKanaQuizCount / activeKanaQuizList.length) * 100);
    if (optionsContainer) {
      optionsContainer.innerHTML = `
        <div style="padding: 1.5rem; text-align:center;">
          <p style="font-size: 1.25rem; font-weight: bold; margin-bottom: 1rem;">Lượt luyện tập hoàn tất!</p>
          <p style="font-size: 1.1rem; color: var(--ink-soft); margin-bottom: 1.5rem;">Kết quả: <strong style="color: var(--accent); font-size:1.5rem;">${correctKanaQuizCount} / ${activeKanaQuizList.length}</strong> (${accuracy}% chính xác)</p>
          <button class="btn btn-primary" id="restart-kana-quiz-btn" style="width:200px; margin: 0 auto;">Luyện tập lại</button>
        </div>
      `;
    }
    
    // Kiểm tra và tung hoa chúc mừng nếu đạt điều kiện
    const settings = getKanaSettings();
    if (settings.confettiEnabled && accuracy >= settings.confettiThreshold) {
      triggerConfetti();
    }

    const restartBtn = document.getElementById("restart-kana-quiz-btn");
    if (restartBtn) {
      restartBtn.onclick = () => {
        startKanaQuiz();
      };
    }
    return;
  }

  // Ẩn nút "Tiếp theo" của câu hỏi trước (nếu có) và ẩn bottom sheet
  const nextContainer = document.getElementById("kana-quiz-next-container");
  if (nextContainer) {
    nextContainer.style.display = "none";
  }
  const bottomSheet = document.getElementById("kana-quiz-bottom-sheet");
  if (bottomSheet) {
    bottomSheet.classList.remove("active");
  }

  const currentItem = activeKanaQuizList[currentKanaQuizIndex];
  const total = activeKanaQuizList.length;
  
  document.getElementById("kana-quiz-counter").textContent = `Câu hỏi ${currentKanaQuizIndex + 1} / ${total}`;
  document.getElementById("kana-quiz-score").textContent = `Đúng: ${correctKanaQuizCount}`;

  // Xác định chế độ
  let mode = document.getElementById("kana-quiz-mode-select")?.value || "quiz_kana_to_romaji";

  // Render câu hỏi
  const wordDisplay = document.getElementById("kana-quiz-question-word");
  if (wordDisplay) {
    wordDisplay.className = "quiz-question-word";
    if (mode === "quiz_kana_to_romaji" || mode === "typed_kana_to_romaji") {
      wordDisplay.textContent = currentItem.kana;
    } else {
      wordDisplay.textContent = formatKanaRomajiLabel(currentItem);
      wordDisplay.className = "quiz-question-word meaning-word";
    }
  }

  // Khai báo hàm chuyển tiếp câu hỏi
  const handleNext = (isCorrect, userAnswer = "") => {
    const settings = getKanaSettings();
    const delayMs = settings.delay * 1000;

    if (!isCorrect && settings.pauseOnWrong) {
      const bottomSheet = document.getElementById("kana-quiz-bottom-sheet");
      const bottomSheetText = document.getElementById("kana-quiz-bottom-sheet-correct-text");
      const bottomSheetUserAnswer = document.getElementById("kana-quiz-bottom-sheet-user-answer");
      if (bottomSheetText) {
        bottomSheetText.textContent = formatKanaRomajiLabel(currentItem);
      }
      if (bottomSheetUserAnswer) {
        const trimmed = String(userAnswer || "").trim();
        if (trimmed) {
          bottomSheetUserAnswer.innerHTML = `<span class="user-answer-label">Đáp án của bạn: </span><span class="user-answer-val">${escapeHtml(trimmed)}</span>`;
          bottomSheetUserAnswer.style.display = "inline-block";
        } else {
          bottomSheetUserAnswer.textContent = "";
          bottomSheetUserAnswer.style.display = "none";
        }
      }
      if (bottomSheet) {
        bottomSheet.classList.add("active");
      }

      const sheetNextBtn = document.getElementById("kana-quiz-bottom-sheet-next-btn");
      if (sheetNextBtn) {
        const goNext = () => {
          if (bottomSheet) bottomSheet.classList.remove("active");
          currentKanaQuizIndex++;
          renderKanaQuizQuestion();
        };
        sheetNextBtn.onclick = goNext;

        // Trì hoãn focus một chút để tránh nhận nhầm sự kiện Enter trước đó
        setTimeout(() => {
          sheetNextBtn.focus({ preventScroll: true });
        }, 100);
      }
    } else {
      if (delayMs <= 0) {
        currentKanaQuizIndex++;
        renderKanaQuizQuestion();
      } else {
        setTimeout(() => {
          currentKanaQuizIndex++;
          renderKanaQuizQuestion();
        }, delayMs);
      }
    }
  };

  // Logic hiển thị theo chế độ
  if (mode === "quiz_kana_to_romaji" || mode === "quiz_romaji_to_kana") {
    // Chế độ trắc nghiệm
    if (inputContainer) inputContainer.style.display = "none";
    if (optionsContainer) {
      optionsContainer.style.display = "grid";
      optionsContainer.innerHTML = "";
    }

    const isKanaToRomaji = mode === "quiz_kana_to_romaji";
    const kanaType = document.querySelector('input[name="kana-type"]:checked').value;
    const fullList = kanaType === "hiragana" ? HIRAGANA_LIST : KATAKANA_LIST;
    
    // Đọc cấu hình nguồn đáp án trắc nghiệm
    const settings = getKanaSettings();
    const isSelectedOnly = settings.answerSource === "selected";
    
    let distractors = [];
    if (isSelectedOnly && selectedKanaList.length > 1) {
      distractors = generateKanaDistractors(currentItem, selectedKanaList, 3);
      if (distractors.length < 3) {
        const needed = 3 - distractors.length;
        const alreadyPicked = [currentItem, ...distractors];
        const fallbackPool = fullList.filter(item => !alreadyPicked.some(p => p.romaji === item.romaji));
        const extraDistractors = generateKanaDistractors(currentItem, fallbackPool, needed);
        distractors = [...distractors, ...extraDistractors];
      }
    } else {
      distractors = generateKanaDistractors(currentItem, fullList, 3);
    }
    
    const options = [currentItem, ...distractors].sort(() => Math.random() - 0.5);

    options.forEach((opt, idx) => {
      const btn = document.createElement("button");
      btn.className = "btn btn-secondary";
      btn.style.padding = "18px 14px 10px 14px";
      btn.style.fontSize = isKanaToRomaji ? "1.2rem" : "1.5rem";
      btn.style.fontFamily = isKanaToRomaji ? "var(--font-mono)" : "var(--font-jp)";
      btn.style.position = "relative";

      const optVal = isKanaToRomaji ? formatKanaRomajiLabel(opt) : opt.kana;
      btn.dataset.value = isKanaToRomaji ? opt.romaji : opt.kana;

      const shortcutLabels = ["Q", "W", "A", "S"];
      btn.innerHTML = `
        <span class="quiz-btn-number" style="position: absolute; top: 4px; left: 6px; font-size: 0.7rem; color: var(--ink-soft); font-family: var(--font-sans); font-weight: normal; line-height: 1; opacity: 0.6;">${shortcutLabels[idx]}</span>
        <span class="quiz-btn-text">${optVal}</span>
      `;

      btn.onclick = () => {
        // Khóa tất cả các nút
        optionsContainer.querySelectorAll("button").forEach(b => b.disabled = true);

        const isCorrect = isKanaToRomaji ? (opt.romaji === currentItem.romaji) : (opt.kana === currentItem.kana);
        
        if (isCorrect) {
          correctKanaQuizCount++;
          btn.style.background = "var(--good-soft)";
          btn.style.color = "var(--good)";
          btn.style.borderColor = "var(--good)";
        } else {
          btn.style.background = "var(--error-soft)";
          btn.style.color = "var(--error)";
          btn.style.borderColor = "var(--error)";
          
          // Tìm và highlight đáp án đúng
          optionsContainer.querySelectorAll("button").forEach(b => {
            const val = b.dataset.value;
            if (isKanaToRomaji && val === currentItem.romaji) {
              b.style.background = "var(--good-soft)";
              b.style.color = "var(--good)";
              b.style.borderColor = "var(--good)";
            } else if (!isKanaToRomaji && val === currentItem.kana) {
              b.style.background = "var(--good-soft)";
              b.style.color = "var(--good)";
              b.style.borderColor = "var(--good)";
            }
          });
        }

        playFeedbackSound(isCorrect);
        handleNext(isCorrect, isKanaToRomaji ? val : (btn.textContent || val));
      };

      if (optionsContainer) optionsContainer.appendChild(btn);
    });
  } else if (mode === "typed_kana_to_romaji") {
    // Chế độ tự luận gõ Romaji
    if (optionsContainer) optionsContainer.style.display = "none";
    if (inputContainer) inputContainer.style.display = "block";

    const typedInput = document.getElementById("kana-quiz-typed-input");
    const feedbackEl = document.getElementById("kana-quiz-typed-feedback");

    if (typedInput && feedbackEl) {
      typedInput.value = "";
      typedInput.disabled = false;
      typedInput.style.background = "var(--field)";
      typedInput.style.color = "var(--ink)";
      typedInput.style.borderColor = "var(--line-strong)";
      
      feedbackEl.style.display = "none";
      feedbackEl.textContent = "";

      // Focus
      setTimeout(() => typedInput.focus(), 50);

      // Xử lý sự kiện nhấn phím
      typedInput.onkeydown = (e) => {
        if (e.key === "Enter") {
          const userVal = typedInput.value.trim().toLowerCase();
          if (!userVal) return;

          e.preventDefault();
          e.stopPropagation();

          typedInput.disabled = true;
          const isCorrect = isKanaRomajiMatch(currentItem, userVal);

          if (isCorrect) {
            correctKanaQuizCount++;
            typedInput.style.background = "var(--good-soft)";
            typedInput.style.color = "var(--good)";
            typedInput.style.borderColor = "var(--good)";
            
            feedbackEl.textContent = "Chính xác!";
            feedbackEl.style.color = "var(--good)";
          } else {
            typedInput.style.background = "var(--error-soft)";
            typedInput.style.color = "var(--error)";
            typedInput.style.borderColor = "var(--error)";
            
            feedbackEl.textContent = `Sai rồi! Đáp án đúng là: ${formatKanaRomajiLabel(currentItem)}`;
            feedbackEl.style.color = "var(--error)";
          }
          feedbackEl.style.display = "block";

          playFeedbackSound(isCorrect);
          handleNext(isCorrect, userVal);
        }
      };
    }
  }
}

// --- SUB-VIEW 2: FLASHCARD ---
function setupKanaCardEvents() {
  const cardBox = document.getElementById("kana-flashcard-box");
  const prevBtn = document.getElementById("kana-card-prev");
  const nextBtn = document.getElementById("kana-card-next");

  // Click để lật thẻ
  cardBox.onclick = flipKanaCard;

  // Nút lùi/tiến thẻ
  prevBtn.onclick = prevKanaCard;
  nextBtn.onclick = nextKanaCard;

  // Bàn phím: Enter để lật, Trái/Phải để chuyển thẻ, 1-4 để chọn đáp án trắc nghiệm
  window.onkeydown = (e) => {
    if (!document.getElementById("kana-practice-view").classList.contains("active")) return;
    
    const isCardTab = document.getElementById("sub-tab-card").classList.contains("active-sub-tab");
    const isQuizTab = document.getElementById("sub-tab-quiz").classList.contains("active-sub-tab");

    if (isCardTab) {
      if (e.key === "Enter") {
        e.preventDefault();
        flipKanaCard();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prevKanaCard();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        nextKanaCard();
      }
    } else if (isQuizTab) {
      const mode = document.getElementById("kana-quiz-mode-select")?.value || "quiz_kana_to_romaji";
      const isMultipleChoice = mode === "quiz_kana_to_romaji" || mode === "quiz_romaji_to_kana";
      
      const keyMap = {
        "q": 0, "Q": 0,
        "w": 1, "W": 1,
        "a": 2, "A": 2,
        "s": 3, "S": 3
      };
      if (isMultipleChoice && e.key in keyMap) {
        const optionsContainer = document.getElementById("kana-quiz-options-container");
        if (optionsContainer && optionsContainer.style.display !== "none") {
          const buttons = optionsContainer.querySelectorAll("button");
          const btnIndex = keyMap[e.key];
          if (buttons[btnIndex] && !buttons[btnIndex].disabled) {
            e.preventDefault();
            buttons[btnIndex].click();
          }
        }
      }

      // Enter để qua câu khi bị tạm dừng do trả lời sai (hiển thị bottom sheet)
      if (e.key === "Enter") {
        const bottomSheet = document.getElementById("kana-quiz-bottom-sheet");
        if (bottomSheet && bottomSheet.classList.contains("active")) {
          const sheetNextBtn = document.getElementById("kana-quiz-bottom-sheet-next-btn");
          if (sheetNextBtn && !sheetNextBtn.disabled) {
            e.preventDefault();
            sheetNextBtn.click();
          }
        }
      }
    }
  };
}

function startKanaCard() {
  currentKanaCardIndex = 0;
  renderKanaCard();
}

function renderKanaCard() {
  const total = selectedKanaList.length;
  document.getElementById("kana-card-counter").textContent = `Thẻ ${currentKanaCardIndex + 1} / ${total}`;

  const currentItem = selectedKanaList[currentKanaCardIndex];
  
  const frontEl = document.getElementById("kana-card-front");
  const backEl = document.getElementById("kana-card-back");

  frontEl.textContent = currentItem.kana;
  backEl.textContent = formatKanaRomajiLabel(currentItem);

  // Reset về mặt trước
  frontEl.style.display = "block";
  backEl.style.display = "none";
  isCardFlipped = false;
}

function flipKanaCard() {
  const frontEl = document.getElementById("kana-card-front");
  const backEl = document.getElementById("kana-card-back");
  const currentItem = selectedKanaList[currentKanaCardIndex];

  if (isCardFlipped) {
    // Lật lại mặt trước
    frontEl.style.display = "block";
    backEl.style.display = "none";
    isCardFlipped = false;
  } else {
    // Lật mặt sau và phát âm chữ Nhật
    frontEl.style.display = "none";
    backEl.style.display = "block";
    isCardFlipped = true;
    speakJapanese(currentItem.kana);
  }
}

function nextKanaCard() {
  if (currentKanaCardIndex < selectedKanaList.length - 1) {
    currentKanaCardIndex++;
    renderKanaCard();
  }
}

function prevKanaCard() {
  if (currentKanaCardIndex > 0) {
    currentKanaCardIndex--;
    renderKanaCard();
  }
}

// --- SUB-VIEW 3: TẬP VIẾT (DRAWING CANVAS) ---
function setupKanaDrawEvents() {
  document.getElementById("kana-draw-clear").onclick = clearKanaCanvas;
  document.getElementById("kana-draw-check").onclick = checkKanaDrawing;

  document.getElementById("kana-draw-prev-char").onclick = () => {
    if (currentKanaDrawIndex > 0) {
      currentKanaDrawIndex--;
      renderKanaDrawChar();
    }
  };

  document.getElementById("kana-draw-next-char").onclick = () => {
    if (currentKanaDrawIndex < selectedKanaList.length - 1) {
      currentKanaDrawIndex++;
      renderKanaDrawChar();
    }
  };

  // Lắng nghe sự kiện checkbox ẩn chữ mẫu mờ
  const hideTemplateCb = document.getElementById("kana-draw-hide-template-cb");
  const templateEl = document.getElementById("kana-draw-template");
  if (hideTemplateCb && templateEl) {
    hideTemplateCb.onchange = () => {
      if (hideTemplateCb.checked) {
        templateEl.style.display = "none";
      } else {
        templateEl.style.display = "flex";
      }
    };
  }
}

function startKanaDraw() {
  currentKanaDrawIndex = 0;
  
  // Khởi tạo Canvas và bind sự kiện vẽ tay nếu chưa làm
  initKanaCanvas();
  
  renderKanaDrawChar();
}

function initKanaCanvas() {
  const canvas = document.getElementById("kana-draw-canvas");
  if (!canvas || isCanvasEventsBound) return;

  const ctx = canvas.getContext("2d");

  // Thiết lập nét vẽ
  ctx.strokeStyle = "#1c1a17"; // màu mực sẫm Noto
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const getCoordinates = (e) => {
    const rect = canvas.getBoundingClientRect();
    let clientX, clientY;
    if (e.touches && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  };

  const startDrawing = (e) => {
    e.preventDefault();
    isDrawingOnCanvas = true;
    userStrokeCount++; // Tăng đếm số nét vẽ thực tế
    const coords = getCoordinates(e);
    canvasLastX = coords.x;
    canvasLastY = coords.y;
    userStrokes.push([{ x: coords.x, y: coords.y }]); // Khởi tạo nét vẽ mới
  };

  const draw = (e) => {
    if (!isDrawingOnCanvas) return;
    e.preventDefault();
    const coords = getCoordinates(e);
    
    ctx.beginPath();
    ctx.moveTo(canvasLastX, canvasLastY);
    ctx.lineTo(coords.x, coords.y);
    ctx.stroke();

    canvasLastX = coords.x;
    canvasLastY = coords.y;
    
    if (userStrokes.length > 0) {
      userStrokes[userStrokes.length - 1].push({ x: coords.x, y: coords.y }); // Thêm tọa độ vào nét hiện tại
    }
  };

  const stopDrawing = () => {
    isDrawingOnCanvas = false;
  };

  // Chuột
  canvas.addEventListener("mousedown", startDrawing);
  canvas.addEventListener("mousemove", draw);
  canvas.addEventListener("mouseup", stopDrawing);
  canvas.addEventListener("mouseleave", stopDrawing);

  // Cảm ứng điện thoại
  canvas.addEventListener("touchstart", startDrawing, { passive: false });
  canvas.addEventListener("touchmove", draw, { passive: false });
  canvas.addEventListener("touchend", stopDrawing);

  isCanvasEventsBound = true;
}

function renderKanaDrawChar() {
  const currentItem = selectedKanaList[currentKanaDrawIndex];
  
  // Hiển thị chữ mờ và tên kí tự (chỉ hiển thị Romaji ở nhãn để làm bài test viết thực tế)
  document.getElementById("kana-draw-template").textContent = currentItem.kana;
  document.getElementById("kana-draw-char-name").textContent = `Hãy viết kí tự: ${formatKanaRomajiLabel(currentItem)}`;

  // Đồng bộ trạng thái ẩn/hiện chữ mẫu theo checkbox hiện tại
  const hideTemplateCb = document.getElementById("kana-draw-hide-template-cb");
  const templateEl = document.getElementById("kana-draw-template");
  if (hideTemplateCb && templateEl) {
    if (hideTemplateCb.checked) {
      templateEl.style.display = "none";
    } else {
      templateEl.style.display = "flex";
    }
  }

  // Ẩn bảng đánh giá cũ
  document.getElementById("kana-draw-result-box").style.display = "none";

  // Reset nút bấm chuyển tiếp
  document.getElementById("kana-draw-prev-char").disabled = currentKanaDrawIndex === 0;
  document.getElementById("kana-draw-next-char").disabled = currentKanaDrawIndex === selectedKanaList.length - 1;

  // Xóa canvas cũ
  clearKanaCanvas();

  // Phát âm kí tự gốc để học
  speakJapanese(currentItem.kana);
}

function clearKanaCanvas() {
  const canvas = document.getElementById("kana-draw-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  document.getElementById("kana-draw-result-box").style.display = "none";
  userStrokeCount = 0; // Reset số lượng nét vẽ thực tế
  userStrokes = []; // Reset các nét vẽ
}

function checkKanaDrawing() {
  const canvas = document.getElementById("kana-draw-canvas");
  const currentItem = selectedKanaList[currentKanaDrawIndex];
  if (!canvas || !currentItem) return;

  const result = evaluateDrawing(canvas, currentItem.kana, userStrokeCount, userStrokes);

  // Hiển thị bảng kết quả
  const box = document.getElementById("kana-draw-result-box");
  const scoreEl = document.getElementById("kana-draw-score-text");
  const remarkEl = document.getElementById("kana-draw-remark-text");
  const statusEl = document.getElementById("kana-draw-status-text");

  scoreEl.textContent = `${result.score}%`;
  remarkEl.textContent = result.text;
  
  // Xác định ĐÚNG hoặc CHƯA ĐÚNG (ngưỡng >= 60%)
  const isCorrect = result.score >= 60;
  if (isCorrect) {
    statusEl.textContent = "ĐÚNG ✔️";
    statusEl.style.color = "var(--good)";
  } else {
    statusEl.textContent = "CHƯA ĐÚNG ❌";
    statusEl.style.color = "var(--error)";
  }

  // Đổi màu điểm số dựa trên chất lượng vẽ
  if (result.score >= 75) {
    scoreEl.style.color = "var(--good)";
  } else if (result.score >= 50) {
    scoreEl.style.color = "var(--warning)";
  } else {
    scoreEl.style.color = "var(--accent)";
  }

  box.style.display = "block";
}
