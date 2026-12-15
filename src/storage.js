import { supabase } from "./supabase.js";
import {
  MEMORY_MODES,
  Rating,
  getModeReviewSchedule,
  normalizeModeMemoryStates,
  repairStaleOverdueModeStates,
  scheduleVocabWithFsrs
} from "./fsrs-scheduler.js";

// Khởi tạo dữ liệu mẫu nếu chưa có dữ liệu trong localStorage
const DEFAULT_PROJECTS = [
  {
    id: "proj-intro",
    name: "Chào hỏi cơ bản (Greeting)",
    description: "Các câu chào hỏi giao tiếp thông thường trong tiếng Nhật.",
    vocab: [
      { id: "v1", japanese: "こんにちは", romaji: "konnichiwa", meaning: "Xin chào (ban ngày)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2", japanese: "ありがとう", romaji: "arigatou", meaning: "Cảm ơn", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3", japanese: "すみません", romaji: "sumimasen", meaning: "Xin lỗi / Xin hỏi", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4", japanese: "さようなら", romaji: "sayounara", meaning: "Tạm biệt", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v5", japanese: "おやすみなさい", romaji: "oyasuminasai", meaning: "Chúc ngủ ngon", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v6", japanese: "はじめまして", romaji: "hajimemashite", meaning: "Rất vui được gặp bạn (lần đầu)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 }
    ]
  },
  {
    id: "proj-numbers",
    name: "Số đếm 1-10 (Numbers 1-10)",
    description: "Học cách đếm các số cơ bản từ 1 đến 10.",
    vocab: [
      { id: "n1", japanese: "いち (一)", romaji: "ichi", meaning: "Số 1", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "n2", japanese: "に (二)", romaji: "ni", meaning: "Số 2", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "n3", japanese: "さん (三)", romaji: "san", meaning: "Số 3", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "n4", japanese: "よん / し (四)", romaji: "yon", meaning: "Số 4", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "n5", japanese: "ご (五)", romaji: "go", meaning: "Số 5", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "n6", japanese: "ろく (六)", romaji: "roku", meaning: "Số 6", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "n7", japanese: "なな / しち (七)", romaji: "nana", meaning: "Số 7", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "n8", japanese: "はち (八)", romaji: "hachi", meaning: "Số 8", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "n9", japanese: "きゅう / く (九)", romaji: "kyuu", meaning: "Số 9", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "n10", japanese: "じゅう (十)", romaji: "juu", meaning: "Số 10", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 }
    ]
  },
  {
    id: "proj-lesson-2",
    name: "Từ vựng bài 2",
    description: "Từ vựng Minna no Nihongo Bài 2: Sắp xếp theo cặp liên quan (Ko-So-A-Do, đồ dùng học tập, đồ Ka-, điện tử, hội thoại).",
    vocab: [
      // 1. Bộ chỉ thị Ko-So-A-Do & Từ để hỏi (ghép cặp để học 1 thể)
      { id: "v2-1", japanese: "これ", romaji: "kore", meaning: "Cái này, đây (vật ở gần người nói)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-4", japanese: "この～", romaji: "kono", meaning: "~ này", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-2", japanese: "それ", romaji: "sore", meaning: "Cái đó, đó (vật ở gần người nghe)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-5", japanese: "その～", romaji: "sono", meaning: "~ đó", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-3", japanese: "あれ", romaji: "are", meaning: "Cái kia, kia (vật ở xa cả người nói lẫn người nghe)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-6", japanese: "あの～", romaji: "ano", meaning: "~ kia", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-37", japanese: "なに", romaji: "nani", meaning: "Cái gì, gì", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 2. Sách báo, Vở, Giấy tờ & Thẻ
      { id: "v2-7", japanese: "ほん", romaji: "hon", meaning: "Sách", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-8", japanese: "じしょ", romaji: "jisho", meaning: "Từ điển", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-9", japanese: "ざっし", romaji: "zasshi", meaning: "Tạp chí", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-10", japanese: "しんぶん", romaji: "shinbun", meaning: "Báo", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-11", japanese: "ノート", romaji: "nooto", meaning: "Vở", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-12", japanese: "てちょう", romaji: "techou", meaning: "Sổ tay", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-13", japanese: "めいし", romaji: "meishi", meaning: "Danh thiếp", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-14", japanese: "カード", romaji: "kaado", meaning: "Thẻ, card", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-15", japanese: "テレホンカード", romaji: "terehonkaado", meaning: "Thẻ điện thoại", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 3. Các loại Bút
      { id: "v2-16", japanese: "えんぴつ", romaji: "enpitsu", meaning: "Bút chì", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-18", japanese: "シャープペンシル", romaji: "shaapupenshiru", meaning: "Bút chì kim", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-17", japanese: "ボールペン", romaji: "boorupen", meaning: "Bút bi", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 4. Đồ cá nhân mang theo (nhóm đầu âm Ka-: kagi, kasa, kaban, kamera + tokei)
      { id: "v2-19", japanese: "かぎ", romaji: "kagi", meaning: "Chìa khóa", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-21", japanese: "かさ", romaji: "kasa", meaning: "Ô, dù", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-22", japanese: "かばん", romaji: "kaban", meaning: "Cặp sách, túi", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-27", japanese: "カメラ", romaji: "kamera", meaning: "Máy ảnh", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-20", japanese: "とけい", romaji: "tokei", meaning: "Đồng hồ", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 5. Thiết bị điện tử & Băng đài (cụm te- liên quan + đài, máy tính)
      { id: "v2-23", japanese: "[カセット] テープ", romaji: "[kasetto] teepu", meaning: "Băng (cat-xet)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-24", japanese: "テープレコーダー", romaji: "teepurekoodaa", meaning: "Máy ghi âm", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-25", japanese: "テレビ", romaji: "terebi", meaning: "Tivi", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-26", japanese: "ラジオ", romaji: "rajio", meaning: "Radio", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-28", japanese: "コンピューター", romaji: "konpyuutaa", meaning: "Máy tính", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 6. Bàn ghế & Xe cộ
      { id: "v2-30", japanese: "つくえ", romaji: "tsukue", meaning: "Bàn", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-31", japanese: "いす", romaji: "isu", meaning: "Ghế", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-29", japanese: "じどうしゃ", romaji: "jidousha", meaning: "Xe oto", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 7. Đồ ăn & Thức uống
      { id: "v2-33", japanese: "コーヒー", romaji: "koohii", meaning: "Cafe", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-32", japanese: "チョコレート", romaji: "chokoreeto", meaning: "Socola", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 8. Ngôn ngữ (nhóm ～ご)
      { id: "v2-36", japanese: "～ご", romaji: "go", meaning: "Tiếng ~", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-35", japanese: "にほんご", romaji: "nihongo", meaning: "Tiếng Nhật", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-34", japanese: "えいご", romaji: "eigo", meaning: "Tiếng Anh", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 9. Phản hồi hội thoại (Đúng / Vậy à / Sai rồi / Ngập ngừng)
      { id: "v2-38", japanese: "そう", romaji: "sou", meaning: "Đúng, phải, đúng vậy", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-40", japanese: "そうですか", romaji: "sou desu ka", meaning: "Vậy à", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-39", japanese: "ちがいます", romaji: "chigaimasu", meaning: "Không phải, không đúng, sai rồi", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-41", japanese: "あのう", romaji: "anou", meaning: "À, ờ... (dùng để biểu thị sự ngập ngừng, do dự)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 10. Mẫu câu giao tiếp tặng quà & chào hỏi nhờ giúp đỡ
      { id: "v2-42", japanese: "ほんのきもちです", romaji: "hon no kimochi desu", meaning: "Đây là một chút lòng thành", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-43", japanese: "どうぞ", romaji: "douzo", meaning: "Xin mời (dùng khi mời ai đó cái gì)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-44", japanese: "どうも", romaji: "doumo", meaning: "Cảm ơn", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-45", japanese: "[どうも] ありがとうございます", romaji: "[doumo] arigatou gozaimasu", meaning: "[Xin] [chân thành] cảm ơn", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-46", japanese: "これからおせわになります", romaji: "kore kara osewa ni narimasu", meaning: "Từ nay tôi rất mong được sự giúp đỡ của anh", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v2-47", japanese: "こちらこそよろしく", romaji: "kochira koso yoroshiku", meaning: "Chính tôi cũng mong nhận được sự giúp đỡ của anh chị (đáp lại câu [どうぞよろしく])", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 }
    ]
  },
  {
    id: "proj-lesson-3",
    name: "Từ vựng bài 3",
    description: "Từ vựng Minna no Nihongo Bài 3: Sắp xếp theo nhóm liên quan (Ko-So-A-Do vị trí & hướng, phòng ốc trường học, WC, thang máy, bách hóa, công ty & nhà, đồ dùng mua sắm, tiền tệ & số đếm lớn, giao tiếp mua bán).",
    vocab: [
      // 1. Bộ chỉ thị vị trí Ko-So-A-Do & Phương hướng (ghép cặp vị trí + hướng lịch sự tương ứng)
      { id: "v3-1", japanese: "ここ", romaji: "koko", meaning: "Chỗ này, đây (gần người nói)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-2", japanese: "こちら", romaji: "kochira", meaning: "Phía này, đằng này, chỗ này, đây (cách nói lịch sự của ここ)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-3", japanese: "そこ", romaji: "soko", meaning: "Chỗ đó, đó (gần người nghe)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-4", japanese: "そちら", romaji: "sochira", meaning: "Phía đó, đằng đó, chỗ đó, đó (cách nói lịch sự của そこ)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-5", japanese: "あそこ", romaji: "asoko", meaning: "Chỗ kia, kia (xa cả người nói và người nghe)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-6", japanese: "あちら", romaji: "achira", meaning: "Phía kia, đằng kia, chỗ kia, kia (cách nói lịch sự của あそこ)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-7", japanese: "どこ", romaji: "doko", meaning: "Chỗ nào, đâu", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-8", japanese: "どちら", romaji: "dochira", meaning: "Phía nào, đằng nào, chỗ nào, đâu (cách nói lịch sự của どこ)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 2. Các phòng chức năng trong trường học & tòa nhà (phòng học, họp, ăn, làm việc...)
      { id: "v3-9", japanese: "きょうしつ", romaji: "kyoushitsu", meaning: "Lớp học, phòng học", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-10", japanese: "かいぎしつ", romaji: "kaigishitsu", meaning: "Phòng họp", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-11", japanese: "じむしょ", romaji: "jimusho", meaning: "Văn phòng", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-12", japanese: "しょくどう", romaji: "shokudou", meaning: "Nhà ăn", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-13", japanese: "へや", romaji: "heya", meaning: "Căn phòng, phòng", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-14", japanese: "うけつけ", romaji: "uketsuke", meaning: "Bộ phận tiếp tân, phòng thường trực", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-15", japanese: "ロビー", romaji: "robii", meaning: "Sảnh chờ, tiền sảnh", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 3. Nhà vệ sinh (cặp từ thông dụng & lịch sự)
      { id: "v3-16", japanese: "トイレ", romaji: "toire", meaning: "Nhà vệ sinh, phòng vệ sinh, toa-lét", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-17", japanese: "おてあらい", romaji: "otearai", meaning: "Nhà vệ sinh, phòng vệ sinh (cách nói lịch sự)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 4. Cầu thang & Phương tiện di chuyển lên xuống
      { id: "v3-18", japanese: "かいだん", romaji: "kaidan", meaning: "Cầu thang (bộ)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-19", japanese: "エレベーター", romaji: "erebeetaa", meaning: "Thang máy", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 5. Tầng lầu, Tầng hầm & Quầy mua sắm
      { id: "v3-20", japanese: "うりば", romaji: "uriba", meaning: "Quầy bán, quầy hàng (trong bách hóa)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-21", japanese: "ちか", romaji: "chika", meaning: "Tầng hầm, dưới mặt đất", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-22", japanese: "～かい（～がい）", romaji: "~kai (~gai)", meaning: "Tầng thứ -, tầng -", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-23", japanese: "なんがい", romaji: "nangai", meaning: "Tầng mấy", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 6. Nơi chốn lớn: Đất nước, Công ty & Nhà
      { id: "v3-24", japanese: "[お]くに", romaji: "[o]kuni", meaning: "Đất nước (của anh/chị)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-25", japanese: "かいしゃ", romaji: "kaisha", meaning: "Công ty", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-26", japanese: "うち", romaji: "uchi", meaning: "Nhà (ngôi nhà)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 7. Đồ dùng cá nhân & Hàng hóa mua sắm
      { id: "v3-27", japanese: "でんわ", romaji: "denwa", meaning: "Máy điện thoại, điện thoại", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-28", japanese: "くつ", romaji: "kutsu", meaning: "Giày", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-29", japanese: "ネクタイ", romaji: "nekutai", meaning: "Cà vạt", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-30", japanese: "ワイン", romaji: "wain", meaning: "Rượu vang", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-31", japanese: "たばこ", romaji: "tabako", meaning: "Thuốc lá", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 8. Tiền tệ, Giá cả & Số đếm lớn (Trăm, Nghìn, Vạn)
      { id: "v3-32", japanese: "いくら", romaji: "ikura", meaning: "Bao nhiêu tiền", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-33", japanese: "～えん", romaji: "~en", meaning: "- yên (đơn vị tiền Nhật)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-34", japanese: "ひゃく", romaji: "hyaku", meaning: "Trăm (100)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-35", japanese: "せん", romaji: "sen", meaning: "Nghìn (1.000)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-36", japanese: "まん", romaji: "man", meaning: "Mười nghìn, vạn (10.000)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 9. Địa danh & Quốc gia trong bài
      { id: "v3-37", japanese: "しんおおさか", romaji: "shin-oosaka", meaning: "Shin-Osaka (tên một nhà ga ở Osaka)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-38", japanese: "イタリア", romaji: "itaria", meaning: "Nước Ý (Italy)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-39", japanese: "スイス", romaji: "suisu", meaning: "Thụy Sĩ (Switzerland)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 10. Mẫu câu giao tiếp mua sắm & Hội thoại lịch sự
      { id: "v3-40", japanese: "すみません", romaji: "sumimasen", meaning: "Xin lỗi / Xin hỏi", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-41", japanese: "～でございます", romaji: "~de gozaimasu", meaning: "Cách nói lịch sự của 「です」", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-42", japanese: "[～を]みせてください", romaji: "[~o] misete kudasai", meaning: "Cho tôi xem [~]", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-43", japanese: "じゃ", romaji: "ja", meaning: "Thế thì, vậy thì", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v3-44", japanese: "[～を]ください", romaji: "[~o] kudasai", meaning: "Cho tôi [~], lấy cho tôi [~]", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 }
    ]
  },
  {
    id: "proj-lesson-4",
    name: "Từ vựng bài 4",
    description: "Từ vựng Minna no Nihongo Bài 4: Sắp xếp khoa học theo nhóm liên quan (Động từ sinh hoạt hàng ngày, Địa điểm thành phố, Giờ & Phút, Các buổi & Mốc thời gian, Tần suất 毎～, Thứ trong tuần, Trợ từ khoảng thời gian, Hội thoại lịch sự, Thành phố thế giới).",
    vocab: [
      // 1. Động từ sinh hoạt & học tập hàng ngày (trình tự từ sáng đến tối)
      { id: "v4-1", japanese: "おきます", romaji: "okimasu", meaning: "Dậy, thức dậy", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-2", japanese: "はたらきます", romaji: "hatarakimasu", meaning: "Làm việc", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-3", japanese: "べんきょうします", romaji: "benkyoushimasu", meaning: "Học", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-4", japanese: "やすみます", romaji: "yasumimasu", meaning: "Nghỉ, nghỉ ngơi", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-5", japanese: "おわります", romaji: "owarimasu", meaning: "Hết, kết thúc, xong", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-6", japanese: "ねます", romaji: "nemasu", meaning: "Ngủ, đi ngủ", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 2. Địa điểm trong thành phố
      { id: "v4-7", japanese: "デパート", romaji: "depaato", meaning: "Trung tâm mua sắm", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-8", japanese: "ぎんこう", romaji: "ginkou", meaning: "Ngân hàng", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-9", japanese: "ゆうびんきょく", romaji: "yuubinkyoku", meaning: "Bưu điện", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-10", japanese: "としょかん", romaji: "toshokan", meaning: "Thư viện", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-11", japanese: "びじゅつかん", romaji: "bijutsukan", meaning: "Bảo tàng mỹ thuật", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 3. Thời gian: Hiện tại, Giờ, Phút & Sáng/Chiều
      { id: "v4-12", japanese: "いま", romaji: "ima", meaning: "Bây giờ", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-13", japanese: "～じ", romaji: "~ji", meaning: "- giờ", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-14", japanese: "なんじ", romaji: "nanji", meaning: "Mấy giờ", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-15", japanese: "～ふん（～ぷん）", romaji: "~fun (~pun)", meaning: "- phút", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-16", japanese: "なんぷん", romaji: "nanpun", meaning: "Mấy phút", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-17", japanese: "はん", romaji: "han", meaning: "Rưỡi, nửa", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-18", japanese: "ごぜん", romaji: "gozen", meaning: "Sáng, trước 12 giờ trưa", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-19", japanese: "ごご", romaji: "gogo", meaning: "Chiều, sau 12 giờ trưa", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 4. Các buổi trong ngày & Ngày nghỉ
      { id: "v4-20", japanese: "あさ", romaji: "asa", meaning: "Buổi sáng, sáng", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-21", japanese: "ひる", romaji: "hiru", meaning: "Buổi trưa, trưa", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-22", japanese: "ばん（よる）", romaji: "ban (yoru)", meaning: "Buổi tối, tối", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-23", japanese: "やすみ", romaji: "yasumi", meaning: "Nghỉ, nghỉ phép, ngày nghỉ", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-24", japanese: "ひるやすみ", romaji: "hiruyasumi", meaning: "Nghỉ trưa", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 5. Mốc thời gian theo ngày (trục quá khứ -> hiện tại -> tương lai)
      { id: "v4-25", japanese: "おととい", romaji: "ototoi", meaning: "Hôm kia", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-26", japanese: "きのう", romaji: "kinou", meaning: "Hôm qua", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-27", japanese: "きょう", romaji: "kyou", meaning: "Hôm nay", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-28", japanese: "あした", romaji: "ashita", meaning: "Ngày mai", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-29", japanese: "あさって", romaji: "asatte", meaning: "Ngày kia", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-30", japanese: "けさ", romaji: "kesa", meaning: "Sáng nay", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-31", japanese: "こんばん", romaji: "konban", meaning: "Tối nay", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 6. Tần suất hàng ngày (毎～)
      { id: "v4-32", japanese: "まいあさ", romaji: "maiasa", meaning: "Hàng sáng, mỗi sáng", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-33", japanese: "まいばん", romaji: "maiban", meaning: "Hàng tối, mỗi tối", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-34", japanese: "まいにち", romaji: "mainichi", meaning: "Hàng ngày, mỗi ngày", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 7. Các thứ trong tuần & Từ hỏi thứ
      { id: "v4-35", japanese: "げつようび", romaji: "getsuyoubi", meaning: "Thứ hai", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-36", japanese: "かようび", romaji: "kayoubi", meaning: "Thứ ba", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-37", japanese: "すいようび", romaji: "suiyoubi", meaning: "Thứ tư", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-38", japanese: "もくようび", romaji: "mokuyoubi", meaning: "Thứ năm", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-39", japanese: "きんようび", romaji: "kin'youbi", meaning: "Thứ sáu", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-40", japanese: "どようび", romaji: "doyoubi", meaning: "Thứ bảy", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-41", japanese: "にちようび", romaji: "nichiyoubi", meaning: "Chủ Nhật", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-42", japanese: "なんようび", romaji: "nan'youbi", meaning: "Thứ mấy", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 8. Trợ từ chỉ khoảng thời gian & Số điện thoại
      { id: "v4-43", japanese: "～から", romaji: "~kara", meaning: "~ từ", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-44", japanese: "～まで", romaji: "~made", meaning: "~ đến", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-45", japanese: "～と～", romaji: "~to~", meaning: "~ và (dùng để nối hai danh từ)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-46", japanese: "ばんごう", romaji: "bangou", meaning: "Số (số điện thoại, số phòng)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-47", japanese: "なんばん", romaji: "nanban", meaning: "Số bao nhiêu, số mấy", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 9. Mẫu câu giao tiếp & Hỏi số điện thoại
      { id: "v4-48", japanese: "そちら", romaji: "sochira", meaning: "Phía ông bà, ông bà", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-49", japanese: "たいへんですね", romaji: "taihen desu ne", meaning: "Anh chị vất vả quá (dùng để bày tỏ sự thông cảm)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-50", japanese: "えーと", romaji: "eeto", meaning: "Ừ, à (từ đệm trong hội thoại khi đang nghĩ điều muốn nói)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-51", japanese: "おねがいします", romaji: "onegaishimasu", meaning: "Nhờ anh chị, phiền anh chị, xin vui lòng giúp đỡ", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-52", japanese: "かしこまりました", romaji: "kashikomarimashita", meaning: "Tôi hiểu rồi ạ, vâng, được rồi ạ", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-53", japanese: "おといあわせのばんごう", romaji: "otoiawase no bangou", meaning: "Số điện thoại mà ông bà muốn hỏi", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-54", japanese: "[どうも] ありがとうございました", romaji: "[doumo] arigatou gozaimashita", meaning: "[Xin] cảm ơn [ông bà]", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },

      // 10. Các thành phố lớn trên thế giới
      { id: "v4-55", japanese: "ニューヨーク", romaji: "nyuuyooku", meaning: "New York", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-56", japanese: "ペキン", romaji: "pekin", meaning: "Bắc Kinh", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-57", japanese: "ロンドン", romaji: "rondon", meaning: "Luân Đôn (London)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-58", japanese: "バンコク", romaji: "bankoku", meaning: "Băng Cốc (Bangkok)", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 },
      { id: "v4-59", japanese: "ロサンゼルス", romaji: "rosanzerusu", meaning: "Los Angeles", correctCount: 0, wrongCount: 0, historyTimes: [], difficultyScore: 0 }
    ]
  }
];

const STORAGE_KEY = "nihongo_flashcard_projects";
const ATTENDANCE_STORAGE_PREFIX = "nihongo_attendance_v1";
export const LEGACY_OWNER_EMAIL = "qminh203.fw@gmail.com";
export const ATTENDANCE_FREEZE_COST = 120;
export const ATTENDANCE_FREEZE_MAX = 2;

let attendanceUser = null;
let cloudUser = null;

const BASE_PROJECT_COLUMNS = new Set([
  "id",
  "name",
  "description",
  "user_id"
]);

const BASE_VOCAB_COLUMNS = new Set([
  "id",
  "project_id",
  "user_id",
  "japanese",
  "romaji",
  "meaning",
  "correct_count",
  "wrong_count",
  "difficulty_score"
]);

const LEARNING_VOCAB_COLUMNS = [
  "order_index",
  "history_times",
  "answer_history",
  "last_tested_at",
  "last_time_spent_sec",
  "last_answer_state",
  "times_seen",
  "streak_correct",
  "mastery_score",
  "next_review_at",
  "review_interval_hours",
  "review_stage",
  "lapse_count",
  "review_reason",
  "ease_factor",
  "memory_stability",
  "memory_difficulty",
  "fsrs_state",
  "fsrs_due_at",
  "fsrs_last_review_at",
  "fsrs_reps",
  "fsrs_lapses",
  "fsrs_scheduled_days",
  "fsrs_elapsed_days",
  "fsrs_learning_steps",
  "fsrs_stability",
  "fsrs_difficulty",
  "mode_memory_states",
  "rescue_card",
  "updated_at"
];

const REVIEW_PROGRESS_FIELDS = [
  "correctCount", "wrongCount", "difficultyScore", "historyTimes", "answerHistory",
  "lastTested", "lastTimeSpent", "lastAnswerState", "timesSeen", "streakCorrect", "masteryScore",
  "nextReviewAt", "reviewIntervalHours", "reviewStage", "lapseCount", "reviewReason", "easeFactor",
  "memoryStability", "memoryDifficulty", "fsrsState", "fsrsDueAt", "fsrsLastReviewAt",
  "fsrsReps", "fsrsLapses", "fsrsScheduledDays", "fsrsElapsedDays", "fsrsLearningSteps",
  "fsrsStability", "fsrsDifficulty", "modeMemoryStates"
];

let supportedProjectColumns = new Set(BASE_PROJECT_COLUMNS);
let supportedVocabColumns = new Set(BASE_VOCAB_COLUMNS);

// Trạng thái đồng bộ cơ sở dữ liệu
let onSyncStateChangeCallback = null;

export function setOnSyncStateChange(callback) {
  onSyncStateChangeCallback = callback;
}

function updateSyncState(state, options = {}) {
  if (onSyncStateChangeCallback) {
    onSyncStateChangeCallback(state, options);
  }
}

function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function toFiniteNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function toNonNegativeInt(value, fallback = 0) {
  return Math.max(0, Math.trunc(toFiniteNumber(value, fallback)));
}

function normalizeHistoryTimes(value) {
  if (Array.isArray(value)) {
    return value
      .map(item => toFiniteNumber(item, NaN))
      .filter(Number.isFinite)
      .slice(-20);
  }

  if (typeof value === "string" && value.trim()) {
    try {
      return normalizeHistoryTimes(JSON.parse(value));
    } catch (e) {
      return [];
    }
  }

  return [];
}

function normalizeTimestampToMs(value) {
  if (!value) return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeAnswerState(value, fallback = "unanswered") {
  const allowed = new Set(["unanswered", "correct", "correct_retry", "wrong", "revealed"]);
  return allowed.has(value) ? value : fallback;
}

function normalizeAnswerSignal(value, answerState = "unanswered") {
  const allowed = new Set([
    "exact",
    "accepted_variant",
    "typo",
    "wrong_knowledge",
    "revealed",
    "slow"
  ]);
  if (allowed.has(value)) return value;
  if (answerState === "revealed") return "revealed";
  if (answerState === "wrong") return "wrong_knowledge";
  return answerState === "correct" || answerState === "correct_retry" ? "exact" : "";
}

function normalizeRescueCard(value) {
  let parsed = value;
  if (typeof value === "string" && value.trim()) {
    try {
      parsed = JSON.parse(value);
    } catch {
      parsed = {};
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) parsed = {};
  return {
    example: typeof parsed.example === "string" ? parsed.example.slice(0, 300) : "",
    translation: typeof parsed.translation === "string" ? parsed.translation.slice(0, 300) : "",
    mnemonic: typeof parsed.mnemonic === "string" ? parsed.mnemonic.slice(0, 500) : "",
    confusionPairIds: Array.isArray(parsed.confusionPairIds)
      ? [...new Set(parsed.confusionPairIds.filter(id => typeof id === "string"))].slice(0, 12)
      : [],
    rescueCount: toNonNegativeInt(parsed.rescueCount, 0),
    lastShownAt: normalizeTimestampToMs(parsed.lastShownAt)
  };
}

function normalizeAnswerHistory(value) {
  let parsed = value;
  if (typeof value === "string" && value.trim()) {
    try {
      parsed = JSON.parse(value);
    } catch (e) {
      parsed = [];
    }
  }

  if (!Array.isArray(parsed)) return [];

  return parsed
    .map(item => ({
      at: normalizeTimestampToMs(item.at ?? item.timestamp ?? item.time),
      state: normalizeAnswerState(item.state ?? item.answerState, "unanswered"),
      timeSpentSec: Math.max(0, toFiniteNumber(item.timeSpentSec ?? item.time_spent_sec ?? item.timeSpent, 0)),
      mode: typeof item.mode === "string" ? item.mode : "",
      signal: normalizeAnswerSignal(item.signal ?? item.answerSignal, item.state ?? item.answerState),
      userAnswer: typeof item.userAnswer === "string" ? item.userAnswer : ""
    }))
    .filter(item => item.at > 0 && item.state !== "unanswered")
    .sort((a, b) => a.at - b.at)
    .slice(-50);
}

function appendAnswerHistory(vocab, answerState, timeSpentSec, at = Date.now(), mode = "", signal = "") {
  const history = normalizeAnswerHistory(vocab.answerHistory ?? vocab.answer_history);
  history.push({
    at,
    state: normalizeAnswerState(answerState),
    timeSpentSec: Math.max(0, toFiniteNumber(timeSpentSec, 0)),
    mode: MEMORY_MODES.includes(mode) ? mode : "",
    signal: normalizeAnswerSignal(signal, answerState)
  });
  return history.slice(-50);
}

function average(values) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function weightedRecentAverage(values, recentCount = 5, recentWeight = 0.6) {
  const cleanValues = values.map(value => toFiniteNumber(value, NaN)).filter(Number.isFinite);
  if (!cleanValues.length) return 0;
  const recent = cleanValues.slice(-recentCount);
  const older = cleanValues.slice(0, -recentCount);
  const recentAvg = average(recent);
  if (!older.length) return recentAvg;
  return recentAvg * recentWeight + average(older) * (1 - recentWeight);
}

function hoursToMs(hours) {
  return hours * 60 * 60 * 1000;
}

function formatHoursHuman(hours) {
  if (!Number.isFinite(hours) || hours <= 0) return "ngay bây giờ";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} phút`;
  if (hours < 24) return `${Math.round(hours)} giờ`;
  const days = hours / 24;
  if (days < 7) return `${Math.round(days)} ngày`;
  const weeks = days / 7;
  if (weeks < 8) return `${Math.round(weeks)} tuần`;
  return `${Math.round(days / 30)} tháng`;
}

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDateKey(dateKey) {
  const [year, month, day] = String(dateKey || "").split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

function diffDays(fromDateKey, toDateKey) {
  const from = parseDateKey(fromDateKey);
  const to = parseDateKey(toDateKey);
  if (!from || !to) return 0;
  return Math.round((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000));
}

function createDefaultAttendance() {
  return {
    xp: 0,
    streak: 0,
    longestStreak: 0,
    freezeCount: 0,
    freezesUsed: 0,
    lastStudyDate: "",
    totalStudyDays: 0,
    totalWords: 0,
    days: {},
    recentEvents: []
  };
}

function getAttendanceStorageKey() {
  return `${ATTENDANCE_STORAGE_PREFIX}_${attendanceUser?.id || "guest"}`;
}

function normalizeAttendance(raw) {
  const base = createDefaultAttendance();
  const data = raw && typeof raw === "object" ? raw : {};
  const days = data.days && typeof data.days === "object" ? data.days : {};

  return {
    ...base,
    ...data,
    xp: toNonNegativeInt(data.xp),
    streak: toNonNegativeInt(data.streak),
    longestStreak: toNonNegativeInt(data.longestStreak),
    freezeCount: Math.min(ATTENDANCE_FREEZE_MAX, toNonNegativeInt(data.freezeCount)),
    freezesUsed: toNonNegativeInt(data.freezesUsed),
    totalStudyDays: toNonNegativeInt(data.totalStudyDays),
    totalWords: toNonNegativeInt(data.totalWords),
    lastStudyDate: typeof data.lastStudyDate === "string" ? data.lastStudyDate : "",
    days,
    recentEvents: Array.isArray(data.recentEvents) ? data.recentEvents.slice(-20) : []
  };
}

function loadAttendance() {
  try {
    return normalizeAttendance(JSON.parse(localStorage.getItem(getAttendanceStorageKey())));
  } catch (e) {
    console.error("Lỗi khi đọc dữ liệu điểm danh", e);
    return createDefaultAttendance();
  }
}

function saveAttendance(attendance) {
  localStorage.setItem(getAttendanceStorageKey(), JSON.stringify(normalizeAttendance(attendance)));
}

function emitAttendanceUpdate(attendance) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("attendance:updated", { detail: attendance }));
  }
}

function getAttendanceXpForAnswer(answerState) {
  if (answerState === "correct") return 10;
  if (answerState === "correct_retry") return 7;
  if (answerState === "revealed") return 3;
  return 5;
}

function classifyReviewGrade(vocab, answerState, timeSpentSec) {
  const normalizedAnswerState = normalizeAnswerState(answerState);
  const timeSpent = toFiniteNumber(timeSpentSec, 0);
  const difficultyScore = clampNumber(toFiniteNumber(vocab.difficultyScore, 0), 0, 100);

  if (normalizedAnswerState === "wrong" || normalizedAnswerState === "revealed") return "again";
  if (normalizedAnswerState === "correct_retry") return "hard";
  if (timeSpent >= 10 || difficultyScore >= 75) return "hard";
  if (timeSpent > 0 && timeSpent <= 3.5 && difficultyScore <= 40 && (vocab.streakCorrect || 0) >= 2) return "easy";
  return "good";
}

function calculateReviewSchedule(
  vocab,
  answerState,
  timeSpentSec,
  now = Date.now(),
  retention = 0.9,
  mode = "",
  answerSignal = "",
  fsrsParameters = null,
  scheduleOptions = {}
) {
  const grade = classifyReviewGrade(vocab, answerState, timeSpentSec);
  const currentEase = clampNumber(toFiniteNumber(vocab.easeFactor, 2.5), 1.3, 3.2);
  let easeFactor = currentEase;
  let reason = "";

  if (grade === "again") {
    easeFactor = clampNumber(easeFactor - 0.2, 1.3, 3.2);
    reason = "Sai hoặc phải xem đáp án";
  } else if (grade === "hard") {
    easeFactor = clampNumber(easeFactor - 0.12, 1.3, 3.2);
    reason = answerState === "correct_retry" ? "Đúng sau gợi ý" : "Đúng nhưng phản xạ còn chậm/khó";
  } else if (grade === "easy") {
    easeFactor = clampNumber(easeFactor + 0.08, 1.3, 3.2);
    reason = "Đúng nhanh, tăng khoảng cách ôn";
  } else {
    reason = "Đúng, cần kiểm tra lại theo đường cong lãng quên";
  }

  const fsrsSchedule = scheduleVocabWithFsrs(vocab, answerState, timeSpentSec, now, retention, {
    mode,
    answerSignal,
    parameters: fsrsParameters,
    deferredModes: scheduleOptions?.deferredModes,
    deferOverdueSync: scheduleOptions?.deferOverdueSync
  });
  if (fsrsSchedule.rating === null) {
    return {
      grade: "typo",
      reviewReason: "Gõ gần đúng, chưa thay đổi trí nhớ",
      easeFactor: Number(easeFactor.toFixed(2)),
      modeMemoryStates: fsrsSchedule.modeMemoryStates
    };
  }
  const fsrsGrade = {
    [Rating.Again]: "again",
    [Rating.Hard]: "hard",
    [Rating.Good]: "good",
    [Rating.Easy]: "easy"
  }[fsrsSchedule.rating] || grade;

  return {
    ...fsrsSchedule,
    grade: fsrsGrade,
    reviewReason: reason,
    easeFactor: Number(easeFactor.toFixed(2))
  };
}

function calculateMasteryScore(vocab) {
  const correctCount = toNonNegativeInt(vocab.correctCount ?? vocab.correct_count);
  const wrongCount = toNonNegativeInt(vocab.wrongCount ?? vocab.wrong_count);
  const totalAnswers = correctCount + wrongCount;
  if (totalAnswers === 0) return 0;

  const historyTimes = normalizeHistoryTimes(vocab.historyTimes ?? vocab.history_times);
  const avgTime = historyTimes.length
    ? average(historyTimes)
    : toFiniteNumber(vocab.lastTimeSpent ?? vocab.last_time_spent_sec, 0);
  const difficultyScore = clampNumber(toFiniteNumber(vocab.difficultyScore ?? vocab.difficulty_score, 0), 0, 100);
  const streakCorrect = toNonNegativeInt(vocab.streakCorrect ?? vocab.streak_correct);
  const lastAnswerState = normalizeAnswerState(vocab.lastAnswerState ?? vocab.last_answer_state);

  const accuracyScore = (correctCount / totalAnswers) * 45;
  const exposureScore = Math.min(totalAnswers, 5) * 2;
  const streakScore = Math.min(streakCorrect, 5) * 5;
  const speedScore = avgTime <= 0 ? 0 : avgTime <= 3.5 ? 20 : avgTime <= 7 ? 14 : avgTime <= 10 ? 7 : 0;
  const difficultyPenalty = difficultyScore * 0.3;
  const lastPenalty = lastAnswerState === "wrong" ? 10 : lastAnswerState === "revealed" ? 18 : lastAnswerState === "correct_retry" ? 6 : 0;

  let score = accuracyScore + exposureScore + streakScore + speedScore - difficultyPenalty - lastPenalty;

  if (totalAnswers < 2) score = Math.min(score, 55);
  if (streakCorrect < 2) score = Math.min(score, 72);

  return Math.round(clampNumber(score, 0, 100));
}

function normalizeVocab(vocab, fallbackOrderIndex = 0) {
  const correctCount = toNonNegativeInt(vocab.correctCount ?? vocab.correct_count);
  const wrongCount = toNonNegativeInt(vocab.wrongCount ?? vocab.wrong_count);
  const legacyReviewCount = correctCount + wrongCount;
  const storedFsrsReps = toNonNegativeInt(vocab.fsrsReps ?? vocab.fsrs_reps);
  const storedFsrsStability = toFiniteNumber(vocab.fsrsStability ?? vocab.fsrs_stability, 0);
  const storedFsrsLastReviewAt = normalizeTimestampToMs(vocab.fsrsLastReviewAt ?? vocab.fsrs_last_review_at);
  const hasFsrsHistory = storedFsrsReps > 0 || storedFsrsStability > 0 || storedFsrsLastReviewAt > 0;
  const historyTimes = normalizeHistoryTimes(vocab.historyTimes ?? vocab.history_times);
  const answerHistory = normalizeAnswerHistory(vocab.answerHistory ?? vocab.answer_history);
  const lastTimeSpent = toFiniteNumber(vocab.lastTimeSpent ?? vocab.last_time_spent_sec, 0);
  const lastAnswerState = normalizeAnswerState(vocab.lastAnswerState ?? vocab.last_answer_state);
  const normalized = {
    ...vocab,
    correctCount,
    wrongCount,
    orderIndex: toNonNegativeInt(vocab.orderIndex ?? vocab.order_index, fallbackOrderIndex),
    historyTimes,
    answerHistory,
    difficultyScore: Math.round(clampNumber(toFiniteNumber(vocab.difficultyScore ?? vocab.difficulty_score, 0), 0, 100)),
    lastTested: normalizeTimestampToMs(vocab.lastTested ?? vocab.last_tested_at),
    lastTimeSpent,
    lastAnswerState,
    timesSeen: toNonNegativeInt(vocab.timesSeen ?? vocab.times_seen, correctCount + wrongCount),
    streakCorrect: toNonNegativeInt(vocab.streakCorrect ?? vocab.streak_correct),
    nextReviewAt: normalizeTimestampToMs(vocab.nextReviewAt ?? vocab.next_review_at),
    reviewIntervalHours: toFiniteNumber(vocab.reviewIntervalHours ?? vocab.review_interval_hours, 0),
    reviewStage: toNonNegativeInt(vocab.reviewStage ?? vocab.review_stage, 0),
    lapseCount: toNonNegativeInt(vocab.lapseCount ?? vocab.lapse_count, 0),
    reviewReason: typeof (vocab.reviewReason ?? vocab.review_reason) === "string" ? (vocab.reviewReason ?? vocab.review_reason) : "",
    easeFactor: clampNumber(toFiniteNumber(vocab.easeFactor ?? vocab.ease_factor, 2.5), 1.3, 3.2),
    memoryStability: toFiniteNumber(vocab.memoryStability ?? vocab.memory_stability, 0),
    memoryDifficulty: clampNumber(toFiniteNumber(vocab.memoryDifficulty ?? vocab.memory_difficulty, 5), 1, 10),
    fsrsState: hasFsrsHistory
      ? toNonNegativeInt(vocab.fsrsState ?? vocab.fsrs_state, 2)
      : (legacyReviewCount > 0 ? 2 : 0),
    fsrsDueAt: normalizeTimestampToMs(vocab.fsrsDueAt ?? vocab.fsrs_due_at ?? vocab.nextReviewAt ?? vocab.next_review_at),
    fsrsLastReviewAt: normalizeTimestampToMs(vocab.fsrsLastReviewAt ?? vocab.fsrs_last_review_at ?? vocab.lastTested ?? vocab.last_tested_at),
    fsrsReps: hasFsrsHistory ? storedFsrsReps : legacyReviewCount,
    fsrsLapses: toNonNegativeInt(vocab.fsrsLapses ?? vocab.fsrs_lapses, vocab.lapseCount ?? vocab.lapse_count),
    fsrsScheduledDays: toNonNegativeInt(vocab.fsrsScheduledDays ?? vocab.fsrs_scheduled_days),
    fsrsElapsedDays: toNonNegativeInt(vocab.fsrsElapsedDays ?? vocab.fsrs_elapsed_days),
    fsrsLearningSteps: toNonNegativeInt(vocab.fsrsLearningSteps ?? vocab.fsrs_learning_steps),
    fsrsStability: hasFsrsHistory
      ? storedFsrsStability
      : toFiniteNumber(vocab.memoryStability ?? vocab.memory_stability, 0),
    fsrsDifficulty: clampNumber(toFiniteNumber(vocab.fsrsDifficulty ?? vocab.fsrs_difficulty ?? vocab.memoryDifficulty ?? vocab.memory_difficulty, 5), 1, 10),
    modeMemoryStates: normalizeModeMemoryStates(vocab.modeMemoryStates ?? vocab.mode_memory_states),
    rescueCard: normalizeRescueCard(vocab.rescueCard ?? vocab.rescue_card)
  };

  normalized.masteryScore = Math.round(clampNumber(
    toFiniteNumber(vocab.masteryScore ?? vocab.mastery_score, calculateMasteryScore(normalized)),
    0,
    100
  ));

  return normalized;
}

function normalizeVocabList(vocabList = []) {
  const normalized = (vocabList || []).map((vocab, index) => ({
    ...normalizeVocab(vocab, index),
    __originalIndex: index
  }));

  normalized.sort((a, b) => {
    const orderDiff = (a.orderIndex || 0) - (b.orderIndex || 0);
    if (orderDiff !== 0) return orderDiff;
    return a.__originalIndex - b.__originalIndex;
  });

  return normalized.map((vocab, index) => {
    const { __originalIndex, ...cleanVocab } = vocab;
    return {
      ...cleanVocab,
      orderIndex: index
    };
  });
}

function rememberVocabColumns(rows = []) {
  if (!rows.length) return;
  supportedVocabColumns = new Set([...BASE_VOCAB_COLUMNS, ...Object.keys(rows[0])]);
}

function rememberProjectColumns(rows = []) {
  if (!rows.length) return;
  supportedProjectColumns = new Set([...BASE_PROJECT_COLUMNS, ...Object.keys(rows[0])]);
}

function supportsVocabColumn(column) {
  return supportedVocabColumns.has(column);
}

function supportsProjectColumn(column) {
  return supportedProjectColumns.has(column);
}

function toDbTimestamp(ms) {
  return ms ? new Date(ms).toISOString() : null;
}

function getCloudUserId() {
  return cloudUser?.id || null;
}

function isLegacyOwnerUser(user = cloudUser) {
  return (user?.email || "").toLowerCase() === LEGACY_OWNER_EMAIL.toLowerCase();
}

function getProjectsStorageKey() {
  return getCloudUserId() ? `${STORAGE_KEY}_${getCloudUserId()}` : STORAGE_KEY;
}

function buildProjectUpsertPayload(project) {
  const payload = {
    id: project.id,
    name: project.name,
    description: project.description || ""
  };

  if (getCloudUserId() && supportsProjectColumn("user_id")) {
    payload.user_id = getCloudUserId();
  }

  return payload;
}

function buildVocabUpsertPayload(vocab, projectId) {
  const normalized = normalizeVocab(vocab);
  const payload = {
    id: normalized.id,
    project_id: projectId,
    japanese: normalized.japanese,
    romaji: normalized.romaji,
    meaning: normalized.meaning,
    correct_count: normalized.correctCount,
    wrong_count: normalized.wrongCount,
    difficulty_score: normalized.difficultyScore
  };

  if (getCloudUserId() && supportsVocabColumn("user_id")) {
    payload.user_id = getCloudUserId();
  }

  const learningPayload = {
    order_index: normalized.orderIndex,
    history_times: normalized.historyTimes,
    answer_history: normalized.answerHistory,
    last_tested_at: toDbTimestamp(normalized.lastTested),
    last_time_spent_sec: normalized.lastTimeSpent,
    last_answer_state: normalized.lastAnswerState,
    times_seen: normalized.timesSeen,
    streak_correct: normalized.streakCorrect,
    mastery_score: normalized.masteryScore,
    next_review_at: toDbTimestamp(normalized.nextReviewAt),
    review_interval_hours: normalized.reviewIntervalHours,
    review_stage: normalized.reviewStage,
    lapse_count: normalized.lapseCount,
    review_reason: normalized.reviewReason,
    ease_factor: normalized.easeFactor,
    memory_stability: normalized.memoryStability,
    memory_difficulty: normalized.memoryDifficulty,
    fsrs_state: normalized.fsrsState,
    fsrs_due_at: toDbTimestamp(normalized.fsrsDueAt),
    fsrs_last_review_at: toDbTimestamp(normalized.fsrsLastReviewAt),
    fsrs_reps: normalized.fsrsReps,
    fsrs_lapses: normalized.fsrsLapses,
    fsrs_scheduled_days: normalized.fsrsScheduledDays,
    fsrs_elapsed_days: normalized.fsrsElapsedDays,
    fsrs_learning_steps: normalized.fsrsLearningSteps,
    fsrs_stability: normalized.fsrsStability,
    fsrs_difficulty: normalized.fsrsDifficulty,
    mode_memory_states: normalized.modeMemoryStates,
    rescue_card: normalized.rescueCard,
    updated_at: new Date().toISOString()
  };

  LEARNING_VOCAB_COLUMNS.forEach(column => {
    if (supportsVocabColumn(column)) {
      payload[column] = learningPayload[column];
    }
  });

  return payload;
}

// Bọc tác vụ đồng bộ để lưu ngầm lên Supabase và xử lý ngoại lệ
async function safeSync(actionFn) {
  if (!getCloudUserId()) return;
  updateSyncState("syncing", { notify: false });
  try {
    await actionFn();
    updateSyncState("synced", { notify: false });
  } catch (e) {
    console.error("Lỗi đồng bộ Supabase:", e);
    updateSyncState("error", { notify: true });
  }
}

function getManualReorderStorageKey(projectId) {
  return `nihongo_manual_reorder_${getCloudUserId() || "local"}_${projectId}`;
}

function isProjectManuallyReordered(projectId) {
  try {
    return localStorage.getItem(getManualReorderStorageKey(projectId)) === "1";
  } catch {
    return false;
  }
}

function markProjectManuallyReordered(projectId) {
  try {
    localStorage.setItem(getManualReorderStorageKey(projectId), "1");
  } catch {}
}

function extractVocabIdSortKey(vocabId) {
  const id = String(vocabId || "");
  const lessonMatch = id.match(/^(?:v2-|v3-|v4-|v|n)(\d+)$/);
  if (lessonMatch) return Number(lessonMatch[1]);
  const tsMatch = id.match(/^v-(\d{10,})-/);
  if (tsMatch) return Number(tsMatch[1]);
  return Number.POSITIVE_INFINITY;
}

export function resolveCloudProjectVocabOrder(
  projectId,
  rawCloudVocab = [],
  { localVocab = [], manualReordered = false } = {}
) {
  const defaultProj = DEFAULT_PROJECTS.find(p => p.id === projectId);
  const defaultOrderMap = new Map(
    (defaultProj?.vocab || []).map((v, idx) => [v.id, idx])
  );
  const localOrderMap = new Map(
    (localVocab || []).map((v, idx) => [v.id, idx])
  );

  const explicitOrders = rawCloudVocab
    .map(v => v.order_index)
    .filter(val => val !== undefined && val !== null && Number.isFinite(Number(val)))
    .map(Number);
  const hasCompleteDistinctCloudOrder = rawCloudVocab.length <= 1
    || (explicitOrders.length === rawCloudVocab.length && new Set(explicitOrders).size === rawCloudVocab.length);

  const defaultMatchingRows = defaultOrderMap.size > 0
    ? rawCloudVocab.filter(v => defaultOrderMap.has(v.id))
    : [];
  const isDefaultProjectOrderBroken = defaultMatchingRows.length >= 2 && !manualReordered && (
    !hasCompleteDistinctCloudOrder
    || defaultMatchingRows.some(v => Number(v.order_index) !== defaultOrderMap.get(v.id))
  );

  if (!hasCompleteDistinctCloudOrder || isDefaultProjectOrderBroken) {
    const sorted = [...rawCloudVocab].sort((a, b) => {
      if (defaultOrderMap.size > 0 && !manualReordered) {
        const aDef = defaultOrderMap.has(a.id) ? defaultOrderMap.get(a.id) : Number.POSITIVE_INFINITY;
        const bDef = defaultOrderMap.has(b.id) ? defaultOrderMap.get(b.id) : Number.POSITIVE_INFINITY;
        if (aDef !== bDef) return aDef - bDef;
      }

      const aLocal = localOrderMap.has(a.id) ? localOrderMap.get(a.id) : Number.POSITIVE_INFINITY;
      const bLocal = localOrderMap.has(b.id) ? localOrderMap.get(b.id) : Number.POSITIVE_INFINITY;
      if (aLocal !== bLocal) return aLocal - bLocal;

      const aCreated = a.created_at ? Date.parse(a.created_at) : Number.NaN;
      const bCreated = b.created_at ? Date.parse(b.created_at) : Number.NaN;
      if (Number.isFinite(aCreated) && Number.isFinite(bCreated) && aCreated !== bCreated) {
        return aCreated - bCreated;
      }

      const aKey = extractVocabIdSortKey(a.id);
      const bKey = extractVocabIdSortKey(b.id);
      if (aKey !== bKey) return aKey - bKey;

      return 0;
    });

    return { orderedVocab: sorted, needsOrderRepair: true };
  }

  const sorted = [...rawCloudVocab].sort((a, b) => Number(a.order_index) - Number(b.order_index));
  return { orderedVocab: sorted, needsOrderRepair: false };
}

export function initializeStorage() {
  const storageKey = getProjectsStorageKey();
  if (!localStorage.getItem(storageKey)) {
    localStorage.setItem(storageKey, JSON.stringify(DEFAULT_PROJECTS));
  } else {
    try {
      const existing = JSON.parse(localStorage.getItem(storageKey)) || [];
      let changed = false;

      const lessonSeeds = [
        { projectId: "proj-lesson-2", seedPrefix: "nihongo_seeded_proj_lesson_2", repairPrefix: "nihongo_repaired_lesson_2_order_v2" },
        { projectId: "proj-lesson-3", seedPrefix: "nihongo_seeded_proj_lesson_3", repairPrefix: "nihongo_repaired_lesson_3_order" },
        { projectId: "proj-lesson-4", seedPrefix: "nihongo_seeded_proj_lesson_4", repairPrefix: "nihongo_repaired_lesson_4_order" }
      ];

      lessonSeeds.forEach(({ projectId, seedPrefix, repairPrefix }) => {
        const defaultProj = DEFAULT_PROJECTS.find(p => p.id === projectId);
        if (!defaultProj) return;

        const seedKey = `${seedPrefix}_${storageKey}`;
        if (!localStorage.getItem(seedKey)) {
          if (!existing.some(p => p.id === projectId || p.name === defaultProj.name)) {
            existing.push(defaultProj);
            changed = true;
          }
          localStorage.setItem(seedKey, "1");
        }

        const repairKey = `${repairPrefix}_${storageKey}`;
        if (!localStorage.getItem(repairKey) && !isProjectManuallyReordered(projectId)) {
          const projIndex = existing.findIndex(p => p.id === projectId);
          if (projIndex !== -1 && Array.isArray(existing[projIndex].vocab)) {
            const defaultOrderMap = new Map((defaultProj.vocab || []).map((v, idx) => [v.id, idx]));
            const repairedVocab = [...existing[projIndex].vocab].sort((a, b) => {
              const aIdx = defaultOrderMap.has(a.id) ? defaultOrderMap.get(a.id) : Number.POSITIVE_INFINITY;
              const bIdx = defaultOrderMap.has(b.id) ? defaultOrderMap.get(b.id) : Number.POSITIVE_INFINITY;
              if (aIdx !== bIdx) return aIdx - bIdx;
              return (a.orderIndex ?? 0) - (b.orderIndex ?? 0);
            }).map((v, idx) => ({ ...v, orderIndex: idx }));
            existing[projIndex] = { ...existing[projIndex], vocab: repairedVocab };
            changed = true;
          }
          localStorage.setItem(repairKey, "1");
        }
      });

      const repairStaleModeKey = `nihongo_repaired_stale_mode_due_v1_${storageKey}`;
      if (!localStorage.getItem(repairStaleModeKey)) {
        existing.forEach((project, pIdx) => {
          if (!Array.isArray(project?.vocab)) return;
          let projChanged = false;
          const nextVocab = project.vocab.map(vocab => {
            const repaired = repairStaleOverdueModeStates(vocab);
            if (!repaired.changed) return vocab;
            projChanged = true;
            const { changed: _ignored, ...patch } = repaired;
            return { ...vocab, ...patch };
          });
          if (projChanged) {
            existing[pIdx] = { ...project, vocab: nextVocab };
            changed = true;
          }
        });
        localStorage.setItem(repairStaleModeKey, "1");
      }

      if (changed) {
        localStorage.setItem(storageKey, JSON.stringify(existing));
      }
    } catch (e) {
      console.error("Lỗi khi kiểm tra dự án mẫu:", e);
    }
  }
}

export function setCloudUser(user) {
  cloudUser = user ? {
    id: user.id || "",
    email: user.email || ""
  } : null;
  setAttendanceUser(user);
}

export function getCloudUser() {
  return cloudUser;
}

export function clearCurrentUserLocalData(userId = getCloudUserId()) {
  if (!userId) return;
  localStorage.removeItem(`${STORAGE_KEY}_${userId}`);
  localStorage.removeItem(`${ATTENDANCE_STORAGE_PREFIX}_${userId}`);
}

export function setAttendanceUser(user) {
  attendanceUser = user ? {
    id: user.id || user.email || "local-user",
    email: user.email || ""
  } : null;
}

export function getAttendanceUser() {
  return attendanceUser;
}

export function getAttendanceStats() {
  const attendance = loadAttendance();
  return {
    ...attendance,
    user: attendanceUser,
    todayKey: getLocalDateKey(),
    isLocked: !attendanceUser
  };
}

export function recordStudyActivity({ projectId = "", vocabId = "", answerState = "correct" } = {}) {
  if (!attendanceUser) return null;

  const todayKey = getLocalDateKey();
  const attendance = loadAttendance();
  const day = attendance.days[todayKey] || {
    words: 0,
    xp: 0,
    projects: [],
    firstAt: Date.now(),
    lastAt: Date.now()
  };

  const isFirstWordToday = day.words === 0;
  const previousLastStudyDate = attendance.lastStudyDate;
  const baseXp = getAttendanceXpForAnswer(answerState);
  let bonusXp = 0;

  if (isFirstWordToday) {
    bonusXp += 20;

    if (!previousLastStudyDate) {
      attendance.streak = 1;
    } else {
      const gap = diffDays(previousLastStudyDate, todayKey);

      if (gap === 0) {
        attendance.streak = Math.max(1, attendance.streak);
      } else if (gap === 1) {
        attendance.streak += 1;
      } else {
        const missedDays = Math.max(0, gap - 1);
        if (missedDays > 0 && missedDays <= attendance.freezeCount) {
          attendance.freezeCount -= missedDays;
          attendance.freezesUsed += missedDays;
          attendance.streak += 1;
          bonusXp += 10;
        } else {
          attendance.streak = 1;
        }
      }
    }

    if (attendance.streak > 0 && attendance.streak % 7 === 0) {
      bonusXp += 30;
    }

    attendance.lastStudyDate = todayKey;
    attendance.totalStudyDays += 1;
    attendance.longestStreak = Math.max(attendance.longestStreak, attendance.streak);
  }

  const xpGain = baseXp + bonusXp;
  day.words += 1;
  day.xp += xpGain;
  day.lastAt = Date.now();
  if (projectId && !day.projects.includes(projectId)) {
    day.projects.push(projectId);
  }

  attendance.days[todayKey] = day;
  attendance.xp += xpGain;
  attendance.totalWords += 1;
  attendance.recentEvents.push({
    at: Date.now(),
    date: todayKey,
    projectId,
    vocabId,
    answerState,
    xp: xpGain,
    firstWordToday: isFirstWordToday
  });
  attendance.recentEvents = attendance.recentEvents.slice(-20);

  saveAttendance(attendance);
  emitAttendanceUpdate(attendance);
  return attendance;
}

export function buyStreakFreeze() {
  if (!attendanceUser) {
    return { ok: false, reason: "locked" };
  }

  const attendance = loadAttendance();
  if (attendance.freezeCount >= ATTENDANCE_FREEZE_MAX) {
    return { ok: false, reason: "max", attendance };
  }

  if (attendance.xp < ATTENDANCE_FREEZE_COST) {
    return { ok: false, reason: "not_enough_xp", attendance };
  }

  attendance.xp -= ATTENDANCE_FREEZE_COST;
  attendance.freezeCount += 1;
  attendance.recentEvents.push({
    at: Date.now(),
    date: getLocalDateKey(),
    type: "buy_freeze",
    xp: -ATTENDANCE_FREEZE_COST
  });
  attendance.recentEvents = attendance.recentEvents.slice(-20);

  saveAttendance(attendance);
  emitAttendanceUpdate(attendance);
  return { ok: true, attendance };
}

export function getProjects() {
  initializeStorage();
  try {
    const projects = JSON.parse(localStorage.getItem(getProjectsStorageKey())) || [];
    return projects.map(project => ({
      ...project,
      vocab: normalizeVocabList(project.vocab || [])
    }));
  } catch (e) {
    console.error("Lỗi khi đọc localStorage", e);
    return DEFAULT_PROJECTS;
  }
}

export function saveProjects(projects) {
  const normalizedProjects = (projects || []).map(project => ({
    ...project,
    vocab: normalizeVocabList(project.vocab || [])
  }));
  localStorage.setItem(getProjectsStorageKey(), JSON.stringify(normalizedProjects));
}

export function getProjectById(projectId) {
  const projects = getProjects();
  return projects.find(p => p.id === projectId) || null;
}

export function addProject(name, description = "") {
  const projects = getProjects();
  const newProject = {
    id: "proj-" + Date.now(),
    name: name,
    description: description,
    vocab: []
  };
  projects.push(newProject);
  saveProjects(projects);
  
  // Đồng bộ đám mây ngầm
  safeSync(async () => {
    const { error } = await supabase
      .from("projects")
      .upsert(buildProjectUpsertPayload(newProject));
    if (error) throw error;
  });

  return newProject;
}

export function deleteProject(projectId) {
  let projects = getProjects();
  projects = projects.filter(p => p.id !== projectId);
  saveProjects(projects);
  
  // Đồng bộ đám mây ngầm
  safeSync(async () => {
    let query = supabase
      .from("projects")
      .delete()
      .eq("id", projectId);
    if (getCloudUserId() && supportsProjectColumn("user_id")) {
      query = query.eq("user_id", getCloudUserId());
    }
    const { error } = await query;
    if (error) throw error;
  });
}

export function updateProjectInfo(projectId, name, description) {
  const projects = getProjects();
  const index = projects.findIndex(p => p.id === projectId);
  if (index !== -1) {
    projects[index].name = name;
    projects[index].description = description;
    saveProjects(projects);
    
    // Đồng bộ đám mây ngầm
    const updated = projects[index];
    safeSync(async () => {
      const { error } = await supabase
        .from("projects")
        .upsert(buildProjectUpsertPayload(updated));
      if (error) throw error;
    });

    return projects[index];
  }
  return null;
}

export function addVocabToProject(projectId, vocabData) {
  const projects = getProjects();
  const projectIndex = projects.findIndex(p => p.id === projectId);
  if (projectIndex === -1) return null;

  const newVocab = {
    id: "v-" + Date.now() + "-" + Math.random().toString(36).substr(2, 5),
    japanese: vocabData.japanese.trim(),
    romaji: vocabData.romaji.trim().toLowerCase(),
    meaning: vocabData.meaning.trim(),
    orderIndex: projects[projectIndex].vocab.length,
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
    memoryDifficulty: 5,
    fsrsState: 0,
    fsrsDueAt: 0,
    fsrsLastReviewAt: 0,
    fsrsReps: 0,
    fsrsLapses: 0,
    fsrsScheduledDays: 0,
    fsrsElapsedDays: 0,
    fsrsLearningSteps: 0,
    fsrsStability: 0,
    fsrsDifficulty: 5
    ,modeMemoryStates: {}
    ,rescueCard: normalizeRescueCard({})
  };

  projects[projectIndex].vocab.push(newVocab);
  saveProjects(projects);
  
  // Đồng bộ đám mây ngầm
  safeSync(async () => {
    const { error } = await supabase
      .from("vocab")
      .upsert(buildVocabUpsertPayload(newVocab, projectId));
    if (error) throw error;
  });

  return newVocab;
}

export function updateVocabInProject(projectId, vocabId, updatedData) {
  const projects = getProjects();
  const projectIndex = projects.findIndex(p => p.id === projectId);
  if (projectIndex === -1) return false;

  const vocabIndex = projects[projectIndex].vocab.findIndex(v => v.id === vocabId);
  if (vocabIndex === -1) return false;

  const currentVocab = projects[projectIndex].vocab[vocabIndex];
  const nextTextValue = (key, transform = value => value) => {
    const value = updatedData[key];
    if (typeof value !== "string") return currentVocab[key];
    return transform(value.trim());
  };

  const updated = {
    ...currentVocab,
    japanese: nextTextValue("japanese"),
    romaji: nextTextValue("romaji", value => value.toLowerCase()),
    meaning: nextTextValue("meaning")
  };
  projects[projectIndex].vocab[vocabIndex] = updated;

  saveProjects(projects);
  
  // Đồng bộ đám mây ngầm
  safeSync(async () => {
    const { error } = await supabase
      .from("vocab")
      .upsert(buildVocabUpsertPayload(updated, projectId));
    if (error) throw error;
  });

  return true;
}

export function reorderVocabInProject(projectId, orderedVocabIds) {
  if (!Array.isArray(orderedVocabIds) || orderedVocabIds.length === 0) {
    return false;
  }

  const projects = getProjects();
  const projectIndex = projects.findIndex(p => p.id === projectId);
  if (projectIndex === -1) return false;

  const currentVocab = projects[projectIndex].vocab || [];
  const vocabById = new Map(currentVocab.map(v => [v.id, v]));
  const seenIds = new Set();
  const reordered = [];

  orderedVocabIds.forEach(id => {
    const vocab = vocabById.get(id);
    if (vocab && !seenIds.has(id)) {
      seenIds.add(id);
      reordered.push(vocab);
    }
  });

  currentVocab.forEach(vocab => {
    if (!seenIds.has(vocab.id)) {
      reordered.push(vocab);
    }
  });

  projects[projectIndex].vocab = reordered.map((vocab, index) => ({
    ...vocab,
    orderIndex: index
  }));

  markProjectManuallyReordered(projectId);
  saveProjects(projects);

  safeSync(async () => {
    const payload = projects[projectIndex].vocab.map(vocab => buildVocabUpsertPayload(vocab, projectId));
    if (payload.length > 0) {
      const { error } = await supabase
        .from("vocab")
        .upsert(payload);
      if (error) throw error;
    }
  });

  return true;
}

export function deleteVocabFromProject(projectId, vocabId) {
  const projects = getProjects();
  const projectIndex = projects.findIndex(p => p.id === projectId);
  if (projectIndex === -1) return false;

  projects[projectIndex].vocab = projects[projectIndex].vocab.filter(v => v.id !== vocabId);
  saveProjects(projects);
  
  // Đồng bộ đám mây ngầm
  safeSync(async () => {
    let query = supabase
      .from("vocab")
      .delete()
      .eq("id", vocabId);
    if (getCloudUserId() && supportsVocabColumn("user_id")) {
      query = query.eq("user_id", getCloudUserId());
    }
    const { error } = await query;
    if (error) throw error;
  });

  return true;
}

export function updateVocabStats(
  projectId,
  vocabId,
  isCorrect,
  timeSpentSec,
  answerState = null,
  desiredRetention = 0.9,
  mode = "meaning_to_romaji",
  answerSignal = "",
  fsrsParameters = null,
  scheduleOptions = {}
) {
  const projects = getProjects();
  const projectIndex = projects.findIndex(p => p.id === projectId);
  if (projectIndex === -1) return null;

  const vocabIndex = projects[projectIndex].vocab.findIndex(v => v.id === vocabId);
  if (vocabIndex === -1) return null;

  const vocab = normalizeVocab(projects[projectIndex].vocab[vocabIndex]);
  const normalizedTimeSpent = Math.max(0, toFiniteNumber(timeSpentSec, 0));
  const normalizedAnswerState = normalizeAnswerState(
    answerState || (isCorrect ? "correct" : "wrong"),
    isCorrect ? "correct" : "wrong"
  );
  const normalizedSignal = normalizeAnswerSignal(answerSignal, normalizedAnswerState);

  vocab.timesSeen = (vocab.timesSeen || 0) + 1;
  vocab.lastTested = Date.now();
  vocab.lastTimeSpent = normalizedTimeSpent;
  vocab.lastAnswerState = normalizedAnswerState;

  if (normalizedTimeSpent > 0) {
    vocab.historyTimes.push(normalizedTimeSpent);
    if (vocab.historyTimes.length > 20) {
      vocab.historyTimes = vocab.historyTimes.slice(-20);
    }
  }
  vocab.answerHistory = appendAnswerHistory(
    vocab,
    normalizedAnswerState,
    normalizedTimeSpent,
    vocab.lastTested,
    mode,
    normalizedSignal
  );

  if (normalizedAnswerState === "correct") {
    vocab.correctCount += 1;
    vocab.streakCorrect = (vocab.streakCorrect || 0) + 1;
  } else {
    vocab.wrongCount += 1;
    vocab.streakCorrect = 0;
  }

  let currentDifficulty = vocab.difficultyScore || 0;
  if (normalizedAnswerState === "correct") {
    if (normalizedTimeSpent <= 3.5) {
      currentDifficulty = Math.max(0, currentDifficulty - 18);
    } else if (normalizedTimeSpent <= 7.0) {
      currentDifficulty = Math.max(0, currentDifficulty - 10);
    } else if (normalizedTimeSpent <= 10.0) {
      currentDifficulty = Math.max(0, currentDifficulty - 2);
    } else {
      currentDifficulty = Math.min(100, currentDifficulty + 8);
    }
    currentDifficulty = Math.max(0, currentDifficulty - Math.min(10, vocab.streakCorrect * 2));
  } else if (normalizedAnswerState === "correct_retry") {
    currentDifficulty = Math.min(100, currentDifficulty + 15);
  } else if (normalizedAnswerState === "revealed") {
    currentDifficulty = Math.min(100, currentDifficulty + 40);
  } else {
    currentDifficulty = Math.min(100, currentDifficulty + 28);
  }

  vocab.difficultyScore = Math.round(clampNumber(currentDifficulty, 0, 100));
  vocab.masteryScore = calculateMasteryScore(vocab);
  const schedule = calculateReviewSchedule(
    vocab,
    normalizedAnswerState,
    normalizedTimeSpent,
    vocab.lastTested,
    Number.isFinite(Number(desiredRetention)) ? Number(desiredRetention) : 0.9,
    mode,
    normalizedSignal,
    fsrsParameters,
    scheduleOptions
  );
  Object.assign(vocab, schedule);
  projects[projectIndex].vocab[vocabIndex] = vocab;

  saveProjects(projects);
  recordStudyActivity({
    projectId,
    vocabId,
    answerState: normalizedAnswerState
  });
  
  // Đồng bộ đám mây ngầm
  safeSync(async () => {
    const { error } = await supabase
      .from("vocab")
      .upsert(buildVocabUpsertPayload(vocab, projectId));
    if (error) throw error;
  });

  return vocab;
}

export function markVocabAsMaxDifficulty(projectId, vocabId, timeSpentSec = 0, mode = "", scheduleOptions = {}) {
  const projects = getProjects();
  const projectIndex = projects.findIndex(p => p.id === projectId);
  if (projectIndex === -1) return null;

  const vocabIndex = projects[projectIndex].vocab.findIndex(v => v.id === vocabId);
  if (vocabIndex === -1) return null;

  const vocab = normalizeVocab(projects[projectIndex].vocab[vocabIndex]);
  vocab.wrongCount = (vocab.wrongCount || 0) + 2;
  vocab.timesSeen = (vocab.timesSeen || 0) + 1;
  vocab.difficultyScore = 100;
  vocab.lastTested = Date.now();
  vocab.lastTimeSpent = Math.max(0, toFiniteNumber(timeSpentSec, 0));
  vocab.lastAnswerState = "revealed";
  vocab.streakCorrect = 0;
  if (vocab.lastTimeSpent > 0) {
    vocab.historyTimes.push(vocab.lastTimeSpent);
    if (vocab.historyTimes.length > 20) {
      vocab.historyTimes = vocab.historyTimes.slice(-20);
    }
  }
  vocab.answerHistory = appendAnswerHistory(vocab, "revealed", vocab.lastTimeSpent, vocab.lastTested, mode, "revealed");
  vocab.masteryScore = calculateMasteryScore(vocab);
  Object.assign(vocab, calculateReviewSchedule(vocab, "revealed", vocab.lastTimeSpent, vocab.lastTested, 0.9, mode, "revealed", null, scheduleOptions));
  projects[projectIndex].vocab[vocabIndex] = vocab;

  saveProjects(projects);
  recordStudyActivity({
    projectId,
    vocabId,
    answerState: "revealed"
  });
  
  // Đồng bộ đám mây ngầm
  safeSync(async () => {
    const { error } = await supabase
      .from("vocab")
      .upsert(buildVocabUpsertPayload(vocab, projectId));
    if (error) throw error;
  });

  return vocab;
}

export function updateVocabRescueCard(projectId, vocabId, rescuePatch = {}) {
  const projects = getProjects();
  const projectIndex = projects.findIndex(project => project.id === projectId);
  if (projectIndex === -1) return null;
  const vocabIndex = projects[projectIndex].vocab.findIndex(vocab => vocab.id === vocabId);
  if (vocabIndex === -1) return null;
  const vocab = normalizeVocab(projects[projectIndex].vocab[vocabIndex]);
  vocab.rescueCard = normalizeRescueCard({ ...vocab.rescueCard, ...rescuePatch });
  projects[projectIndex].vocab[vocabIndex] = vocab;
  saveProjects(projects);
  safeSync(async () => {
    const { error } = await supabase.from("vocab").upsert(buildVocabUpsertPayload(vocab, projectId));
    if (error) throw error;
  });
  return vocab;
}

// Kéo dữ liệu cloud, giữ tiến độ local nếu có lần học mới hơn.
export async function fetchAndSyncFromSupabase(options = {}) {
  const manual = options?.manual === true;
  if (!getCloudUserId()) {
    updateSyncState("auth", { notify: manual });
    return { changed: false };
  }

  updateSyncState("syncing", { notify: manual });
  try {
    const { data: dbProjects, error: projError } = await supabase
      .from("projects")
      .select("*");
    if (projError) throw projError;
    rememberProjectColumns(dbProjects || []);

    const { data: dbVocab, error: vocabError } = await supabase
      .from("vocab")
      .select("*");
    if (vocabError) throw vocabError;
    rememberVocabColumns(dbVocab || []);

    const userId = getCloudUserId();
    const canClaimLegacyRows = isLegacyOwnerUser();
    const cloudProjects = (dbProjects || []).filter(project => {
      if (!supportsProjectColumn("user_id")) return true;
      return project.user_id === userId || (!project.user_id && canClaimLegacyRows);
    });
    const cloudProjectIds = new Set(cloudProjects.map(project => project.id));
    const cloudVocab = (dbVocab || []).filter(vocab => {
      if (!cloudProjectIds.has(vocab.project_id)) return false;
      if (!supportsVocabColumn("user_id")) return true;
      return vocab.user_id === userId || (!vocab.user_id && canClaimLegacyRows);
    });

    // Nếu cơ sở dữ liệu trên mây trống trơn, tự động đẩy toàn bộ LocalStorage lên làm bản sao lưu gốc (Backup)
    if (cloudProjects.length === 0 && cloudVocab.length === 0) {
      const localProjects = getProjects();
      if (localProjects.length > 0) {
        console.log("Supabase trống cho user hiện tại. Tiến hành sao lưu dữ liệu local lên cloud...");
        
        const projectsToUpload = localProjects.map(buildProjectUpsertPayload);
        const { error: uploadProjError } = await supabase.from("projects").upsert(projectsToUpload);
        if (uploadProjError) throw uploadProjError;

        const vocabToUpload = [];
        localProjects.forEach(p => {
          p.vocab.forEach(v => {
            vocabToUpload.push(buildVocabUpsertPayload(v, p.id));
          });
        });

        if (vocabToUpload.length > 0) {
          const { error: uploadVocabError } = await supabase.from("vocab").upsert(vocabToUpload);
          if (uploadVocabError) throw uploadVocabError;
        }
      }
      updateSyncState("synced", { notify: manual });
      return { changed: false };
    }

    // Nếu có dữ liệu trên mây, khôi phục thứ tự từ vựng ổn định rồi đồng bộ vào LocalStorage
    const currentLocalProjects = getProjects();
    const localProjectsById = new Map(currentLocalProjects.map(p => [p.id, p]));
    const repairedCloudVocabPayloads = [];

    const mergedProjects = cloudProjects.map(p => {
      const rawProjectVocab = cloudVocab.filter(v => v.project_id === p.id);
      const localProject = localProjectsById.get(p.id);
      const localVocabById = new Map((localProject?.vocab || []).map(vocab => [vocab.id, vocab]));
      const { orderedVocab, needsOrderRepair } = resolveCloudProjectVocabOrder(p.id, rawProjectVocab, {
        localVocab: localProject?.vocab || [],
        manualReordered: isProjectManuallyReordered(p.id)
      });

      const projectVocab = orderedVocab.map((v, index) => normalizeVocab({
        id: v.id,
        japanese: v.japanese,
        romaji: v.romaji,
        meaning: v.meaning,
        order_index: index,
        correct_count: v.correct_count,
        wrong_count: v.wrong_count,
        difficulty_score: v.difficulty_score,
        history_times: v.history_times,
        answer_history: v.answer_history,
        last_tested_at: v.last_tested_at,
        last_time_spent_sec: v.last_time_spent_sec,
        last_answer_state: v.last_answer_state,
        times_seen: v.times_seen,
        streak_correct: v.streak_correct,
        mastery_score: v.mastery_score,
        next_review_at: v.next_review_at,
        review_interval_hours: v.review_interval_hours,
        review_stage: v.review_stage,
        lapse_count: v.lapse_count,
        review_reason: v.review_reason,
        ease_factor: v.ease_factor,
        memory_stability: v.memory_stability,
        memory_difficulty: v.memory_difficulty,
        fsrs_state: v.fsrs_state,
        fsrs_due_at: v.fsrs_due_at,
        fsrs_last_review_at: v.fsrs_last_review_at,
        fsrs_reps: v.fsrs_reps,
        fsrs_lapses: v.fsrs_lapses,
        fsrs_scheduled_days: v.fsrs_scheduled_days,
        fsrs_elapsed_days: v.fsrs_elapsed_days,
        fsrs_learning_steps: v.fsrs_learning_steps,
        fsrs_stability: v.fsrs_stability,
        fsrs_difficulty: v.fsrs_difficulty,
        mode_memory_states: v.mode_memory_states,
        rescue_card: v.rescue_card
      }, index)).map(cloudVocab => {
        const localVocab = localVocabById.get(cloudVocab.id);
        let resolvedVocab = cloudVocab;
        let changedFromCloud = false;

        if (localVocab && localVocab.lastTested > cloudVocab.lastTested) {
          // A delayed fetch must not undo an answer just saved by the quiz.
          // Keep cloud text/order edits while restoring the newer learning snapshot.
          const merged = { ...cloudVocab };
          REVIEW_PROGRESS_FIELDS.forEach(field => { merged[field] = localVocab[field]; });
          resolvedVocab = merged;
          changedFromCloud = true;
        } else if (
          localVocab
          && localVocab.lastTested === cloudVocab.lastTested
          && !supportsVocabColumn("mode_memory_states")
          && Object.keys(localVocab.modeMemoryStates || {}).length > 0
        ) {
          resolvedVocab = { ...cloudVocab, modeMemoryStates: localVocab.modeMemoryStates };
        }

        const repaired = repairStaleOverdueModeStates(resolvedVocab);
        if (repaired.changed) {
          const { changed: _ignored, ...patch } = repaired;
          resolvedVocab = { ...resolvedVocab, ...patch };
          changedFromCloud = true;
        }

        if (changedFromCloud && (!needsOrderRepair || !supportsVocabColumn("order_index"))) {
          repairedCloudVocabPayloads.push(buildVocabUpsertPayload(resolvedVocab, p.id));
        }
        return resolvedVocab;
      });

      if (needsOrderRepair && supportsVocabColumn("order_index")) {
        projectVocab.forEach(vocab => {
          repairedCloudVocabPayloads.push(buildVocabUpsertPayload(vocab, p.id));
        });
      }

      return {
        id: p.id,
        name: p.name,
        description: p.description || "",
        userId: p.user_id || userId,
        vocab: projectVocab
      };
    });

    if (repairedCloudVocabPayloads.length > 0) {
      safeSync(async () => {
        const { error } = await supabase.from("vocab").upsert(repairedCloudVocabPayloads);
        if (error) throw error;
      });
    }

    const hasLesson2 = mergedProjects.some(p => p.id === "proj-lesson-2" || p.name === "Từ vựng bài 2");
    const cloudSeedKey = `nihongo_cloud_seed_proj_lesson_2_${userId || "user"}`;
    if (!hasLesson2 && !localStorage.getItem(cloudSeedKey)) {
      const lesson2Proj = DEFAULT_PROJECTS.find(p => p.id === "proj-lesson-2");
      if (lesson2Proj) {
        const normalizedLesson2 = {
          ...lesson2Proj,
          vocab: normalizeVocabList(lesson2Proj.vocab || [])
        };
        mergedProjects.push(normalizedLesson2);
        localStorage.setItem(cloudSeedKey, "1");
        safeSync(async () => {
          await supabase.from("projects").upsert(buildProjectUpsertPayload(normalizedLesson2));
          const vocabToUpload = normalizedLesson2.vocab.map(v => buildVocabUpsertPayload(v, normalizedLesson2.id));
          if (vocabToUpload.length > 0) {
            await supabase.from("vocab").upsert(vocabToUpload);
          }
        });
      }
    }

    const hasLesson3 = mergedProjects.some(p => p.id === "proj-lesson-3" || p.name === "Từ vựng bài 3");
    const cloudSeedKeyLesson3 = `nihongo_cloud_seed_proj_lesson_3_${userId || "user"}`;
    if (!hasLesson3 && !localStorage.getItem(cloudSeedKeyLesson3)) {
      const lesson3Proj = DEFAULT_PROJECTS.find(p => p.id === "proj-lesson-3");
      if (lesson3Proj) {
        const normalizedLesson3 = {
          ...lesson3Proj,
          vocab: normalizeVocabList(lesson3Proj.vocab || [])
        };
        mergedProjects.push(normalizedLesson3);
        localStorage.setItem(cloudSeedKeyLesson3, "1");
        safeSync(async () => {
          await supabase.from("projects").upsert(buildProjectUpsertPayload(normalizedLesson3));
          const vocabToUpload = normalizedLesson3.vocab.map(v => buildVocabUpsertPayload(v, normalizedLesson3.id));
          if (vocabToUpload.length > 0) {
            await supabase.from("vocab").upsert(vocabToUpload);
          }
        });
      }
    }

    const hasDataChanged = JSON.stringify(currentLocalProjects) !== JSON.stringify(mergedProjects);

    if (hasDataChanged) {
      saveProjects(mergedProjects);
      updateSyncState("synced", { notify: true, message: "Đã đồng bộ" });
      return { changed: true };
    } else {
      // Dữ liệu giống hệt nhau, không có thay đổi -> chạy ngầm, không làm phiền người dùng
      updateSyncState("synced", { notify: manual });
      return { changed: false };
    }
  } catch (e) {
    console.error("Lỗi khi kéo dữ liệu từ Supabase:", e);
    updateSyncState("error", { notify: manual });
    return { changed: false, error: e };
  }
}

function isWeakWrongState(state) {
  return state === "wrong" || state === "revealed" || state === "correct_retry";
}

function getRapidRelapseSignal(answerHistory) {
  if (!answerHistory.length) return null;
  const buckets = [
    { maxMinutes: 5, points: 45, label: "quên lại trong 5 phút" },
    { maxMinutes: 10, points: 40, label: "quên lại trong 10 phút" },
    { maxMinutes: 30, points: 34, label: "quên lại trong 30 phút" },
    { maxMinutes: 60, points: 28, label: "quên lại trong 1 giờ" },
    { maxMinutes: 300, points: 20, label: "quên lại trong 5 giờ" }
  ];

  for (let i = answerHistory.length - 1; i > 0; i--) {
    const previous = answerHistory[i - 1];
    const current = answerHistory[i];
    if (previous.state !== "correct" || !isWeakWrongState(current.state)) continue;

    const deltaMinutes = (current.at - previous.at) / (60 * 1000);
    const bucket = buckets.find(item => deltaMinutes > 0 && deltaMinutes <= item.maxMinutes);
    if (bucket) {
      return {
        ...bucket,
        deltaMinutes,
        at: current.at
      };
    }
  }

  return null;
}

function getFastCorrectStreak(answerHistory, fallbackStreak = 0, fallbackTime = 0) {
  if (!answerHistory.length) {
    return fallbackStreak > 0 && fallbackTime > 0 && fallbackTime <= 3.5 ? fallbackStreak : 0;
  }

  let streak = 0;
  for (let i = answerHistory.length - 1; i >= 0; i--) {
    const item = answerHistory[i];
    if (item.state === "correct" && item.timeSpentSec > 0 && item.timeSpentSec <= 3.5) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

function getWeakLevel(score) {
  if (score >= 80) return { id: "very_weak", label: "Rất yếu" };
  if (score >= 60) return { id: "weak", label: "Yếu" };
  if (score >= 30) return { id: "watch", label: "Cần theo dõi" };
  return { id: "stable", label: "Ổn" };
}

export function getWeakAnalysis(vocab, now = Date.now()) {
  const v = normalizeVocab(vocab);
  const totalTests = v.correctCount + v.wrongCount;
  const reasons = [];
  const addReason = (code, label, detail, points) => {
    if (!Number.isFinite(points) || Math.abs(points) < 1) return;
    reasons.push({
      code,
      label,
      detail,
      points: Math.round(points)
    });
  };

  if (totalTests === 0) {
    return {
      weaknessScore: 0,
      weakLevel: { id: "new", label: "Từ mới" },
      isWeak: false,
      reasons: [],
      primaryReason: "Chưa kiểm tra",
      metrics: {
        totalTests: 0,
        errorRate: 0,
        weightedErrorRate: 0,
        weightedAvgTime: 0,
        masteryScore: 0,
        overdueHours: 0,
        fastCorrectStreak: 0
      }
    };
  }

  const errorRate = v.wrongCount / totalTests;
  const answerHistory = normalizeAnswerHistory(v.answerHistory);
  const recentHistory = answerHistory.slice(-5);
  const recentWrongRate = recentHistory.length
    ? recentHistory.filter(item => isWeakWrongState(item.state)).length / recentHistory.length
    : errorRate;
  const weightedErrorRate = recentHistory.length ? recentWrongRate * 0.6 + errorRate * 0.4 : errorRate;
  const timeSamples = answerHistory.length
    ? answerHistory.map(item => item.timeSpentSec).filter(value => value > 0)
    : v.historyTimes;
  const avgTime = v.historyTimes.length ? average(v.historyTimes) : v.lastTimeSpent;
  const weightedAvgTime = timeSamples.length
    ? weightedRecentAverage(timeSamples, 5, 0.6)
    : avgTime;
  const masteryScore = typeof v.masteryScore === "number" ? v.masteryScore : calculateMasteryScore(v);
  const overdueHours = v.nextReviewAt > 0 && now > v.nextReviewAt ? (now - v.nextReviewAt) / (60 * 60 * 1000) : 0;
  const relapseSignal = getRapidRelapseSignal(answerHistory);
  const fastCorrectStreak = getFastCorrectStreak(answerHistory, v.streakCorrect, v.lastTimeSpent);

  let score = 0;

  if (v.lastAnswerState === "wrong") {
    score += 50;
    addReason("last_wrong", "Sai gần nhất", "Lần kiểm tra gần nhất trả lời sai.", 50);
  } else if (v.lastAnswerState === "revealed") {
    score += 50;
    addReason("revealed", "Đã xem đáp án", "Bạn phải mở đáp án nên từ này được coi là rủi ro cao.", 50);
  } else if (v.lastAnswerState === "correct_retry") {
    score += 35;
    addReason("correct_retry", "Đúng sau gợi ý", "Sai lần đầu rồi mới đúng, nghĩa là chưa nhớ chắc.", 35);
  }

  if (relapseSignal) {
    score += relapseSignal.points;
    addReason(
      "rapid_relapse",
      "Vừa nhớ đã quên",
      `Lần trước đúng nhưng lần sau lại sai sau khoảng ${Math.max(1, Math.round(relapseSignal.deltaMinutes))} phút (${relapseSignal.label}).`,
      relapseSignal.points
    );
  }

  const errorRatePoints = clampNumber(((weightedErrorRate - 0.15) / 0.45) * 25, 0, 25);
  score += errorRatePoints;
  addReason(
    "high_error_rate",
    "Tỷ lệ sai cao",
    `Tỷ lệ sai có trọng số gần đây là ${Math.round(weightedErrorRate * 100)}%.`,
    errorRatePoints
  );

  const slowTimePoints = clampNumber(((weightedAvgTime - 4) / 8) * 20, 0, 20);
  score += slowTimePoints;
  addReason(
    "slow_response",
    "Phản xạ chậm",
    `Thời gian phản xạ có trọng số gần đây khoảng ${weightedAvgTime.toFixed(1)} giây.`,
    slowTimePoints
  );

  const masteryPoints = clampNumber(((70 - masteryScore) / 70) * 25, 0, 25);
  score += masteryPoints;
  addReason(
    "low_mastery",
    "Mastery thấp",
    `Điểm thuộc hiện tại là ${Math.round(masteryScore)}%.`,
    masteryPoints
  );

  const overduePoints = clampNumber((overdueHours / 48) * 20, 0, 20);
  score += overduePoints;
  addReason(
    "overdue_review",
    "Quá hạn ôn",
    `Lịch ôn đã quá hạn khoảng ${Math.round(overdueHours)} giờ.`,
    overduePoints
  );

  let fastCorrectDiscount = 0;
  if (fastCorrectStreak >= 3) {
    fastCorrectDiscount = 40;
  } else if (fastCorrectStreak >= 2) {
    fastCorrectDiscount = 25;
  }
  if (fastCorrectDiscount > 0) {
    score -= fastCorrectDiscount;
    addReason(
      "fast_correct_streak",
      "Đúng nhanh liên tiếp",
      `Có ${fastCorrectStreak} lần đúng nhanh liên tiếp gần nhất, giảm điểm yếu.`,
      -fastCorrectDiscount
    );
  }

  const weaknessScore = Math.round(clampNumber(score, 0, 100));
  const weakLevel = getWeakLevel(weaknessScore);
  const sortedReasons = reasons.sort((a, b) => b.points - a.points);

  return {
    weaknessScore,
    weakLevel,
    isWeak: weaknessScore >= 30,
    reasons: sortedReasons,
    primaryReason: sortedReasons.find(reason => reason.points > 0)?.label || weakLevel.label,
    metrics: {
      totalTests,
      errorRate,
      weightedErrorRate,
      avgTime,
      weightedAvgTime,
      masteryScore,
      overdueHours,
      fastCorrectStreak
    }
  };
}

export function isVocabWeak(vocab) {
  return getWeakAnalysis(vocab).isWeak;
}

export function isVocabLearned(vocab) {
  if (!vocab) return false;
  const v = normalizeVocab(vocab);
  return (v.correctCount + v.wrongCount) > 0
    || v.timesSeen > 0
    || v.fsrsReps > 0
    || v.lastTested > 0
    || v.nextReviewAt > 0
    || v.answerHistory.length > 0;
}

export function getReviewStatus(vocab, now = Date.now()) {
  const v = normalizeVocab(vocab);
  const totalTests = v.correctCount + v.wrongCount;
  const nextReviewAt = v.nextReviewAt || 0;
  const lastTested = v.lastTested || 0;
  const msUntilDue = nextReviewAt ? nextReviewAt - now : 0;
  const hoursUntilDue = msUntilDue / (60 * 60 * 1000);
  const daysSinceLast = lastTested ? (now - lastTested) / (24 * 60 * 60 * 1000) : null;
  const isOverdue = nextReviewAt > 0 && msUntilDue <= 0;
  const isDueSoon = nextReviewAt > 0 && msUntilDue > 0 && msUntilDue <= hoursToMs(12);
  const isStale = totalTests > 0 && daysSinceLast !== null && daysSinceLast >= 7 && v.masteryScore < 85;
  const isHardRecentCorrect = v.lastAnswerState === "correct" && v.difficultyScore >= 55 && nextReviewAt > 0 && msUntilDue <= hoursToMs(72);
  const needsReview = isOverdue || isDueSoon || isStale || isHardRecentCorrect;

  let label = "Chưa có lịch ôn";
  let reason = v.reviewReason || "";
  let urgency = "none";

  if (isOverdue) {
    label = `Quá hạn ${formatHoursHuman(Math.abs(hoursUntilDue))}`;
    urgency = "overdue";
  } else if (isDueSoon) {
    label = `Sắp đến hạn trong ${formatHoursHuman(hoursUntilDue)}`;
    urgency = "soon";
  } else if (isStale) {
    label = `Lâu chưa học ${Math.round(daysSinceLast)} ngày`;
    reason = reason || "Lâu chưa kiểm tra lại";
    urgency = "stale";
  } else if (isHardRecentCorrect) {
    label = "Từ khó vừa đúng";
    reason = reason || "Cần xác nhận lại để chắc đã thuộc";
    urgency = "hard_correct";
  } else if (nextReviewAt > 0) {
    label = `Ôn lại sau ${formatHoursHuman(hoursUntilDue)}`;
    urgency = "scheduled";
  } else if (totalTests === 0) {
    label = "Từ mới";
    urgency = "new";
  }

  return {
    ...v,
    modeReviewSchedule: getModeReviewSchedule(v),
    needsReview,
    isOverdue,
    isDueSoon,
    isStale,
    isHardRecentCorrect,
    daysSinceLast,
    hoursUntilDue,
    label,
    reason,
    urgency
  };
}

function collectAllVocabWithProject() {
  const projects = getProjects();
  const allVocab = [];

  projects.forEach(p => {
    p.vocab.forEach(v => {
      allVocab.push({
        ...v,
        projectId: p.id,
        projectName: p.name
      });
    });
  });

  return allVocab;
}

export function getReviewDueVocab(limit = 30, filter = "due") {
  const now = Date.now();
  const enriched = collectAllVocabWithProject().map(v => getReviewStatus(v, now));
  const filtered = enriched.filter(v => {
    if (filter === "overdue") return v.isOverdue;
    if (filter === "soon") return v.isDueSoon;
    if (filter === "stale") return v.isStale;
    if (filter === "hard_correct") return v.isHardRecentCorrect;
    return v.needsReview;
  });

  const urgencyRank = {
    overdue: 0,
    hard_correct: 1,
    stale: 2,
    soon: 3,
    scheduled: 4,
    new: 5,
    none: 6
  };

  filtered.sort((a, b) => {
    const rankDiff = (urgencyRank[a.urgency] ?? 9) - (urgencyRank[b.urgency] ?? 9);
    if (rankDiff !== 0) return rankDiff;
    const aDue = a.nextReviewAt || Number.MAX_SAFE_INTEGER;
    const bDue = b.nextReviewAt || Number.MAX_SAFE_INTEGER;
    if (aDue !== bDue) return aDue - bDue;
    return (a.masteryScore || 0) - (b.masteryScore || 0);
  });

  return filtered.slice(0, limit);
}

export function getReviewOverview() {
  const now = Date.now();
  const all = collectAllVocabWithProject().map(v => getReviewStatus(v, now));
  return {
    total: all.length,
    due: all.filter(v => v.needsReview).length,
    overdue: all.filter(v => v.isOverdue).length,
    soon: all.filter(v => v.isDueSoon).length,
    stale: all.filter(v => v.isStale).length,
    hardCorrect: all.filter(v => v.isHardRecentCorrect).length,
    scheduled: all.filter(v => v.nextReviewAt > 0).length,
    newWords: all.filter(v => (v.correctCount + v.wrongCount) === 0).length
  };
}

// Lấy danh sách các từ vựng yếu / chưa nhớ trên toàn hệ thống hoặc theo dự án
export function getWeakVocab(projectId = null, limit = 20) {
  const projects = getProjects();
  let allVocab = [];

  projects.forEach(p => {
    if (projectId === null || p.id === projectId) {
      p.vocab.forEach(v => {
        // Thêm projectId và projectName vào đối tượng từ vựng để hiển thị dễ dàng
        allVocab.push({
          ...v,
          projectId: p.id,
          projectName: p.name
        });
      });
    }
  });

  const weakList = allVocab
    .map(v => ({
      ...v,
      weakAnalysis: getWeakAnalysis(v)
    }))
    .filter(v => v.weakAnalysis.isWeak);

  weakList.sort((a, b) => {
    const scoreDiff = (b.weakAnalysis?.weaknessScore || 0) - (a.weakAnalysis?.weaknessScore || 0);
    if (scoreDiff !== 0) return scoreDiff;
    const masteryDiff = (a.masteryScore || 0) - (b.masteryScore || 0);
    if (masteryDiff !== 0) return masteryDiff;
    if (b.difficultyScore !== a.difficultyScore) {
      return b.difficultyScore - a.difficultyScore;
    }
    const aTotal = a.correctCount + a.wrongCount;
    const bTotal = b.correctCount + b.wrongCount;
    const aRate = aTotal > 0 ? a.wrongCount / aTotal : 0;
    const bRate = bTotal > 0 ? b.wrongCount / bTotal : 0;
    return bRate - aRate;
  });

  return weakList.slice(0, limit);
}

// Hàm chuẩn hóa chuỗi tiếng Việt không dấu để so sánh tìm kiếm
export function removeVietnameseTones(str) {
  if (!str) return "";
  str = str.replace(/à|á|ạ|ả|ã|â|ầ|ấ|ậ|ẩ|ẫ|ă|ằ|ắ|ặ|ẳ|ẵ/g, "a");
  str = str.replace(/è|é|ẹ|ẻ|ẽ|ê|ề|ế|ệ|ể|ễ/g, "e");
  str = str.replace(/ì|í|ị|ỉ|ĩ/g, "i");
  str = str.replace(/ò|ó|ọ|ỏ|õ|ô|ồ|ố|ộ|ổ|ỗ|ơ|ờ|ớ|ợ|ở|ỡ/g, "o");
  str = str.replace(/ù|ú|ụ|ủ|ũ|ư|ừ|ứ|ự|ử|ữ/g, "u");
  str = str.replace(/ỳ|ý|ỵ|ỷ|ỹ/g, "y");
  str = str.replace(/đ/g, "d");
  str = str.replace(/À|Á|Ạ|Ả|Ã|Â|Ầ|Ấ|Ậ|Ẩ|Ẫ|Ă|Ằ|Ắ|Ặ|Ẳ|Ẵ/g, "A");
  str = str.replace(/È|É|Ẹ|Ẻ|Ẽ|Ê|Ề|Ế|Ệ|Ể|Ễ/g, "E");
  str = str.replace(/Ì|Í|Ị|Ỉ|Ĩ/g, "I");
  str = str.replace(/Ò|Ó|Ọ|Ỏ|Õ|Ô|Ồ|Ố|Ộ|Ổ|Ỗ|Ơ|Ờ|Ớ|Ợ|Ở|Ỡ/g, "O");
  str = str.replace(/Ù|Ú|Ụ|Ủ|Ũ|Ư|Ừ|Ứ|Ự|Ử|Ữ/g, "U");
  str = str.replace(/Ỳ|Ý|Ỵ|Ỷ|Ỹ/g, "Y");
  str = str.replace(/Đ/g, "D");
  str = str.replace(/\u0300|\u0301|\u0303|\u0309|\u0323/g, ""); // Huyền sắc hỏi ngã nặng
  str = str.replace(/\u02C6|\u0306|\u031B/g, ""); // Â, Ă, Ơ, Ư
  return str;
}

// Cơ sở dữ liệu từ điển nhúng sẵn
const DICTIONARY_DB = [
  { japanese: "こんにちは", romaji: "konnichiwa", meaning: "xin chào (ban ngày)" },
  { japanese: "おはよう", romaji: "ohayou", meaning: "chào buổi sáng" },
  { japanese: "こんばんは", romaji: "konbanwa", meaning: "chào buổi tối" },
  { japanese: "おやすみ", romaji: "oyasumi", meaning: "chúc ngủ ngon" },
  { japanese: "ありがとう", romaji: "arigatou", meaning: "cảm ơn" },
  { japanese: "すみません", romaji: "sumimasen", meaning: "xin lỗi, xin hỏi" },
  { japanese: "ごめんなさい", romaji: "gomenasai", meaning: "xin lỗi" },
  { japanese: "はじめまして", romaji: "hajimemashite", meaning: "rất vui được gặp bạn (lần đầu)" },
  { japanese: "さようなら", romaji: "sayounara", meaning: "tạm biệt" },
  { japanese: "ただいま", romaji: "tadaima", meaning: "tôi đã về đây" },
  { japanese: "おかえり", romaji: "okaeri", meaning: "chào mừng bạn đã về" },
  { japanese: "いってきます", romaji: "ittekimasu", meaning: "tôi đi đây (hẹn gặp lại)" },
  { japanese: "いetteらっしゃい", romaji: "itterasshai", meaning: "bạn đi nhé" },
  { japanese: "どうも", romaji: "doumo", meaning: "cảm ơn, xin chào (ngắn gọn)" },
  { japanese: "どうぞ", romaji: "douzo", meaning: "xin mời" },
  { japanese: "いち (一)", romaji: "ichi", meaning: "số 1" },
  { japanese: "に (二)", romaji: "ni", meaning: "số 2" },
  { japanese: "san (三)", romaji: "san", meaning: "số 3" },
  { japanese: "よん / し (四)", romaji: "yon", meaning: "số 4" },
  { japanese: "ご (五)", romaji: "go", meaning: "số 5" },
  { japanese: "ろく (六)", romaji: "roku", meaning: "số 6" },
  { japanese: "なな / しち (七)", romaji: "nana", meaning: "số 7" },
  { japanese: "はち (八)", romaji: "hachi", meaning: "số 8" },
  { japanese: "きゅう / く (九)", romaji: "kyuu", meaning: "số 9" },
  { japanese: "じゅう (十)", romaji: "juu", meaning: "số 10" },
  { japanese: "ひゃく (百)", romaji: "hyaku", meaning: "số 100" },
  { japanese: "せん (千)", romaji: "sen", meaning: "số 1000" },
  { japanese: "まん (万)", romaji: "man", meaning: "số 1 vạn, 10000" },
  { japanese: "私 (わたし)", romaji: "watashi", meaning: "tôi" },
  { japanese: "あなた", romaji: "anata", meaning: "bạn" },
  { japanese: "彼 (かれ)", romaji: "kare", meaning: "anh ấy, bạn trai" },
  { japanese: "彼女 (かのじょ)", romaji: "kanojo", meaning: "cô ấy, bạn gái" },
  { japanese: "人 (ひと)", romaji: "hito", meaning: "người" },
  { japanese: "友達 (ともだch)", romaji: "tomodachi", meaning: "bạn bè" },
  { japanese: "家族 (かぞく)", romaji: "kazoku", meaning: "gia đình" },
  { japanese: "父 (ちち)", romaji: "chichi", meaning: "bố (của mình)" },
  { japanese: "母 (haha)", romaji: "haha", meaning: "mẹ (của mình)" },
  { japanese: "兄 (あに)", romaji: "ani", meaning: "anh trai (của mình)" },
  { japanese: "姉 (あね)", romaji: "ane", meaning: "chị gái (của mình)" },
  { japanese: "弟 (おとうto)", romaji: "otouto", meaning: "em trai" },
  { japanese: "妹 (いもうと)", romaji: "imou-to", meaning: "em gái" },
  { japanese: "お父さん (おとうさん)", romaji: "otousan", meaning: "bố (của người khác / xưng hô)" },
  { japanese: "お母さん (おかあさん)", romaji: "okaasan", meaning: "mẹ (của người khác / xưng hô)" },
  { japanese: "子供 (こども)", romaji: "kodomo", meaning: "trẻ con, con cái" },
  { japanese: "先生 (せんせい)", romaji: "sensei", meaning: "thầy cô giáo, bác sĩ" },
  { japanese: "学生 (がくせい)", romaji: "gucsei", meaning: "học sinh, sinh viên" },
  { japanese: "家 (いえ / うち)", romaji: "ie", meaning: "ngôi nhà" },
  { japanese: "部屋 (へや)", romaji: "heya", meaning: "căn phòng" },
  { japanese: "gắccou (がっこう)", romaji: "gakkou", meaning: "trường học" },
  { japanese: "教室 (きょうしつ)", romaji: "kyoushitsu", meaning: "lớp học" },
  { japanese: "駅 (えき)", romaji: "eki", meaning: "nhà ga" },
  { japanese: "公園 (kouen)", romaji: "kouen", meaning: "công viên" },
  { japanese: "銀行 (ぎんこう)", romaji: "ginkou", meaning: "ngân hàng" },
  { japanese: "病院 (びょういん)", romaji: "byouin", meaning: "bệnh viện" },
  { japanese: "本屋 (ほんや)", romaji: "honya", meaning: "hiệu sách" },
  { japanese: "食堂 (しょくどう)", romaji: "shokudou", meaning: "nhà ăn, canteen" },
  { japanese: "レストラン", romaji: "resutoran", meaning: "nhà hàng" },
  { japanese: "海 (うみ)", romaji: "umi", meaning: "biển" },
  { japanese: "山 (やま)", romaji: "yama", meaning: "núi" },
  { japanese: "川 (かわ)", romaji: "kawa", meaning: "sông" },
  { japanese: "上 (うえ)", romaji: "ue", meaning: "phía trên" },
  { japanese: "下 (した)", romaji: "shita", meaning: "phía dưới" },
  { japanese: "前 (まえ)", romaji: "mae", meaning: "phía trước" },
  { japanese: "後ろ (うしろ)", romaji: "ushiro", meaning: "phía sau" },
  { japanese: "右 (みぎ)", romaji: "migi", meaning: "bên phải" },
  { japanese: "左 (ひだり)", romaji: "hidari", meaning: "bên trái" },
  { japanese: "中 (なか)", romaji: "naka", meaning: "bên trong" },
  { japanese: "外 (そと)", romaji: "soto", meaning: "bên ngoài" },
  { japanese: "隣 (となり)", romaji: "tonari", meaning: "bên cạnh, hàng xóm" },
  { japanese: "本 (ほん)", romaji: "hon", meaning: "sách" },
  { japanese: "辞書 (じしょ)", romaji: "jisho", meaning: "từ điển" },
  { japanese: "雑誌 (ざっし)", romaji: "zasshi", meaning: "tạp chí" },
  { japanese: "新聞 (しんぶん)", romaji: "shinbun", meaning: "báo chí" },
  { japanese: "ノート", romaji: "no-to", meaning: "vở ghi chép" },
  { japanese: "鉛筆 (えんぴつ)", romaji: "enpitsu", meaning: "bút chì" },
  { japanese: "ペン", romaji: "pen", meaning: "bút bi, bút mực" },
  { japanese: "鞄 (かばん)", romaji: "kaban", meaning: "cặp sách, túi xách" },
  { japanese: "傘 (かasa)", romaji: "kasa", meaning: "cái ô, cây dù" },
  { japanese: "靴 (くつ)", romaji: "kutsu", meaning: "giày, dép" },
  { japanese: "洋服 (ようふく)", romaji: "youfuku", meaning: "quần áo nói chung" },
  { japanese: "時計 (とけい)", romaji: "tokei", meaning: "đồng hồ" },
  { japanese: "鍵 (かぎ)", romaji: "kagi", meaning: "chìa khóa" },
  { japanese: "携帯電話 (けいたいでんわ)", romaji: "keitai", meaning: "điện thoại di động" },
  { japanese: "車 (くるま)", romaji: "kuruma", meaning: "xe hơi, ô tô" },
  { japanese: "自転車 (じてんしゃ)", romaji: "jitensha", meaning: "xe đạp" },
  { japanese: "机 (つくえ)", romaji: "tsukue", meaning: "cái bàn" },
  { japanese: "椅子 (いす)", romaji: "isu", meaning: "cái ghế" },
  { japanese: "水 (みず)", romaji: "mizu", meaning: "nước" },
  { japanese: "お茶 (おちゃ)", romaji: "ocha", meaning: "trà, chè" },
  { japanese: "牛乳 (ぎゅうにゅう)", romaji: "gyuunyuu", meaning: "sữa bò" },
  { japanese: "コーヒー", romaji: "koohii", meaning: "cà phê" },
  { japanese: "お酒 (おさけ)", romaji: "osake", meaning: "rượu, rượu sake" },
  { japanese: "ビール", romaji: "biiru", meaning: "bia" },
  { japanese: "ご飯 (ごはん)", romaji: "gohan", meaning: "cơm, bữa ăn" },
  { japanese: "朝御飯 (あさごはん)", romaji: "asagohan", meaning: "bữa ăn sáng" },
  { japanese: "昼御飯 (ひるごはん)", romaji: "hirugohan", meaning: "bữa ăn trưa" },
  { japanese: "晩御飯 (ばんごはん)", romaji: "bangohan", meaning: "bữa ăn tối" },
  { japanese: "肉 (にく)", romaji: "niku", meaning: "thịt" },
  { japanese: "魚 (sakana)", romaji: "sakana", meaning: "con cá" },
  { japanese: "野菜 (やさい)", romaji: "yasai", meaning: "rau củ" },
  { japanese: "果物 (くだもの)", romaji: "kudamono", meaning: "hoa quả, trái cây" },
  { japanese: "りんご", romaji: "ringo", meaning: "quả táo" },
  { japanese: "卵 (たまご)", romaji: "tamago", meaning: "quả trứng" },
  { japanese: "パン", romaji: "pan", meaning: "bánh mì" },
  { japanese: "食べる (たべる)", romaji: "taberu", meaning: "ăn" },
  { japanese: "飲む (のむ)", romaji: "nomu", meaning: "uống" },
  { japanese: "行く (いく)", romaji: "iku", meaning: "đi" },
  { japanese: "来る (くる)", romaji: "kuru", meaning: "đến" },
  { japanese: "帰る (かえる)", romaji: "kaeru", meaning: "trở về nhà" },
  { japanese: "起きる (おきる)", romaji: "okiru", meaning: "thức dậy" },
  { japanese: "寝る (ねる)", romaji: "neru", meaning: "đi ngủ" },
  { japanese: "見る (みる)", romaji: "miru", meaning: "nhìn, xem, quan sát" },
  { japanese: "聞く (きく)", romaji: "kiku", meaning: "nghe, hỏi" },
  { japanese: "話す (はなす)", romaji: "hanasu", meaning: "nói chuyện" },
  { japanese: "読む (よむ)", romaji: "yomu", meaning: "đọc" },
  { japanese: "書く (かく)", romaji: "kaku", meaning: "viết, vẽ" },
  { japanese: "買う (かう)", romaji: "kau", meaning: "mua" },
  { japanese: "売る (うる)", romaji: "uru", meaning: "bán" },
  { japanese: "勉強する (べんきょうする)", romaji: "benkyousuru", meaning: "học tập" },
  { japanese: "する", romaji: "suru", meaning: "làm (hành động)" },
  { japanese: "働く (はたらく)", romaji: "hataraku", meaning: "làm việc, lao động" },
  { japanese: "会う (あう)", romaji: "au", meaning: "gặp gỡ" },
  { japanese: "遊ぶ (あそぶ)", romaji: "asobu", meaning: "chơi đùa" },
  { japanese: "待つ (まつ)", romaji: "matsu", meaning: "chờ đợi" },
  { japanese: "呼ぶ (よぶ)", romaji: "yobu", meaning: "gọi, réo" },
  { japanese: "歌う (うたう)", romaji: "utau", meaning: "hát" },
  { japanese: "作る (つくる)", romaji: "tsukuru", meaning: "chế tạo, nấu ăn" },
  { japanese: "使う (つかう)", romaji: "tsukau", meaning: "sử dụng" },
  { japanese: "早い (はやい)", romaji: "hayai", meaning: "nhanh, sớm" },
  { japanese: "遅い (おそい)", romaji: "osoi", meaning: "chậm, muộn" },
  { japanese: "暑い (あつい)", romaji: "atsui", meaning: "nóng (thời tiết)" },
  { japanese: "熱い (あつい)", romaji: "atsui", meaning: "nóng (nhiệt độ đồ vật)" },
  { japanese: "寒い (さむい)", romaji: "samui", meaning: "lạnh (thời tiết)" },
  { japanese: "冷たい (つめたい)", romaji: "tsumetai", meaning: "lạnh, mát (đồ vật/cảm giác)" },
  { japanese: "美味しい (おいしい)", romaji: "oishii", meaning: "ngon miệng" },
  { japanese: "安い (やすい)", romaji: "yasui", meaning: "rẻ tiền" },
  { japanese: "高い (たかい)", romaji: "takai", meaning: "đắt, cao" },
  { japanese: "新しい (あたらしい)", romaji: "atarashii", meaning: "mới" },
  { japanese: "古い (ふるい)", romaji: "furui", meaning: "cũ" },
  { japanese: "元気 (げんき)", romaji: "genki", meaning: "khỏe mạnh" },
  { japanese: "可愛い (かわいい)", romaji: "kawaii", meaning: "đáng yêu, dễ thương" },
  { japanese: "かっこいい", romaji: "kakkoii", meaning: "ngầu, đẹp trai" },
  { japanese: "ありがとう", romaji: "arigatou", meaning: "cảm ơn" },
  { japanese: "さようなら", romaji: "sayounara", meaning: "tạm biệt" },
  { japanese: "親切 (しんせつ)", romaji: "shinsetsu", meaning: "tốt bụng, thân thiện" },
  { japanese: "面白い (おもしろい)", romaji: "omoshiroi", meaning: "thú vị, buồn cười, hài hước" },
  { japanese: "青い (あおい)", romaji: "aoi", meaning: "màu xanh dương" },
  { japanese: "蚊 (か)", romaji: "ka", meaning: "con muỗi" },
  { japanese: "木 (き)", romaji: "ki", meaning: "cây" },
  { japanese: "柿 (かき)", romaji: "kaki", meaning: "quả hồng" },
  { japanese: "赤い (あかい)", romaji: "akai", meaning: "màu đỏ" },
  { japanese: "行く (いく)", romaji: "iku", meaning: "đi" },
  { japanese: "書く (かく)", romaji: "kaku", meaning: "viết" },
  { japanese: "池 (いけ)", romaji: "ike", meaning: "cái ao" },
  { japanese: "ここ", romaji: "koko", meaning: "ở đây" },
  { japanese: "声 (こえ)", romaji: "koe", meaning: "giọng" },
  { japanese: "傘 (かさ)", romaji: "kasa", meaning: "cái ô" },
  { japanese: "坂 (さか)", romaji: "saka", meaning: "con dốc" },
  { japanese: "塩 (しお)", romaji: "sio", meaning: "muối ăn" },
  { japanese: "酢 (す)", romaji: "su", meaning: "giấm" },
  { japanese: "寿司 (すし)", romaji: "susi", meaning: "cơm cuộn" },
  { japanese: "世界 (せかい)", romaji: "sekai", meaning: "thế giới" },
  { japanese: "そこ", romaji: "soko", meaning: "ở đó" },
  { japanese: "嘘 (うそ)", romaji: "uso", meaning: "nói dối" }
];

export function searchDictionary(query) {
  if (!query || !query.trim()) return [];
  const normalizedQuery = query.trim().toLowerCase();
  const queryNoTone = removeVietnameseTones(normalizedQuery);
  const queryNoSpace = normalizedQuery.replace(/\s+/g, "");
  const queryNoToneNoSpace = queryNoTone.replace(/\s+/g, "");

  const cachedDict = getCachedDictionary();
  const mergedDb = [...DICTIONARY_DB, ...cachedDict];

  const uniqueDb = [];
  const seen = new Set();
  for (const item of mergedDb) {
    const key = item.japanese.toLowerCase() + "|" + (item.romaji || "").toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      uniqueDb.push(item);
    }
  }

  return uniqueDb.filter(item => {
    const jpClean = item.japanese.toLowerCase().replace(/\s+/g, "");
    const jpMatch = jpClean.includes(normalizedQuery) || jpClean.includes(queryNoSpace);
    
    const rmClean = item.romaji.toLowerCase().replace(/\s+/g, "");
    const rmMatch = rmClean.includes(normalizedQuery) || rmClean.includes(queryNoSpace);
    
    const meaningLower = item.meaning.toLowerCase();
    const meaningNoTone = removeVietnameseTones(meaningLower);
    
    const mnClean = meaningLower.replace(/\s+/g, "");
    const mnCleanNoTone = meaningNoTone.replace(/\s+/g, "");
    
    const mnMatch = meaningLower.includes(normalizedQuery) || 
                    meaningNoTone.includes(queryNoTone) ||
                    mnClean.includes(queryNoSpace) ||
                    mnCleanNoTone.includes(queryNoToneNoSpace);
    
    return jpMatch || rmMatch || mnMatch;
  });
}

function getCachedDictionary() {
  try {
    const cached = localStorage.getItem("nihongo_dictionary_cache");
    return cached ? JSON.parse(cached) : [];
  } catch (e) {
    console.error("Lỗi đọc cache từ điển:", e);
    return [];
  }
}

export function saveToDictionaryCache(item) {
  if (!item || !item.japanese || !item.meaning) return;
  try {
    const cache = getCachedDictionary();
    const cleanJp = item.japanese.trim();
    const exists = cache.some(c => c.japanese.toLowerCase() === cleanJp.toLowerCase());
    if (!exists) {
      cache.push({
        japanese: cleanJp,
        romaji: item.romaji || "",
        meaning: item.meaning.trim()
      });
      localStorage.setItem("nihongo_dictionary_cache", JSON.stringify(cache));
    }
  } catch (e) {
    console.error("Lỗi lưu cache từ điển:", e);
  }
}
