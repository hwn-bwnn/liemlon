import fastify from "fastify";
import cors from "@fastify/cors";
import fetch from "node-fetch";

// ==================== CẤU HÌNH ====================
const PORT = 3000;
const ADMIN_ID = "@cskhgiabao";
const MIN_SESSIONS = 5;

const API_URL_HU  = "https://wtx.tele68.com/v1/tx/lite-sessions?cp=R&cl=R&pf=web&at=83991213bfd4c554dc94bcd98979bdc5";
const API_URL_MD5 = "https://wtxmd52.tele68.com/v1/txmd5/sessions";

/* ================================================================
 *  BẢNG MẪU CẦU — ĐÃ CHỈNH TRỌNG SỐ
 *  Quy tắc chỉnh:
 *   - Mẫu có trong_so cao (>3)   → tin mạnh
 *   - Mẫu có trong_so thấp (<0.5)→ tin yếu
 *   - Mẫu 0.0                    → bỏ qua hoàn toàn
 *   - Mẫu THEO = giữ hướng, DAO = đảo hướng
 * ================================================================ */
const PATTERN_TABLE = {
  // ---- BỆT ĐƠN (block dài liên tiếp) ----
  "3":         [ 0.60, "THEO"],   // bệt 3 → theo (xác suất còn dài)
  "4":         [ 1.76, "THEO"],   // bệt 4 → theo mạnh
  "5":         [ 3.87, "THEO"],   // bệt 5 → theo rất mạnh
  "6":         [ 4.08, "DAO" ],   // bệt 6 → đảo (đỉnh)
  "7":         [ 1.87, "THEO"],   // bệt 7 → theo lại

  // ---- NHỊP 2 BLOCK ----
  "1-1":       [ 0.83, "DAO" ],   // 1-1 → đảo (nhịp đều)
  "1-2":       [ 0.07, "THEO"],   // 1-2 → theo (yếu)
  "2-1":       [ 0.06, "DAO" ],   // 2-1 → đảo (yếu)
  "2-2":       [ 4.90, "DAO" ],   // 2-2 → đảo mạnh
  "1-3":       [ 0.12, "THEO"],   // 1-3 → theo (yếu)
  "3-1":       [ 0.00, "THEO"],   // bỏ (0.0)
  "3-2":       [ 4.05, "THEO"],   // 3-2 → theo mạnh
  "2-3":       [ 1.42, "THEO"],   // 2-3 → theo
  "4-1":       [ 1.17, "THEO"],   // 4-1 → theo
  "1-4":       [ 1.32, "DAO" ],   // 1-4 → đảo
  "4-2":       [ 3.04, "DAO" ],   // 4-2 → đảo mạnh
  "3-3":       [ 0.00, "THEO"],   // bỏ (0.0)

  // ---- NHỊP 3 BLOCK ----
  "1-1-1":     [ 1.15, "THEO"],   // 1-1-1 → theo
  "2-1-1":     [ 2.38, "DAO" ],   // 2-1-1 → đảo
  "1-1-2":     [ 0.22, "THEO"],   // 1-1-2 → theo (yếu)
  "1-2-1":     [ 0.82, "THEO"],   // 1-2-1 → theo
  "2-2-1":     [ 1.03, "DAO" ],   // 2-2-1 → đảo
  "1-1-3":     [ 0.18, "DAO" ],   // 1-1-3 → đảo (yếu)
  "1-2-2":     [ 5.06, "DAO" ],   // 1-2-2 → đảo RẤT mạnh
  "1-3-1":     [ 3.79, "THEO"],   // 1-3-1 → theo mạnh
  "2-1-2":     [ 1.92, "DAO" ],   // 2-1-2 → đảo
  "3-1-1":     [ 3.67, "DAO" ],   // 3-1-1 → đảo mạnh
  "2-2-2":     [ 2.36, "DAO" ],   // 2-2-2 → đảo
  "1-3-2":     [ 7.81, "THEO"],   // 1-3-2 → theo CỰC MẠNH
  "1-1-4":     [ 1.87, "THEO"],   // 1-1-4 → theo
  "1-4-1":     [ 2.69, "THEO"],   // 1-4-1 → theo
  "1-1-2-2":   [ 2.15, "DAO" ],   // 1-1-2-2 → đảo
  "1-1-1-3":   [ 1.89, "THEO"],   // 1-1-1-3 → theo

  // ---- NHỊP 4 BLOCK ----
  "1-1-1-1":   [ 2.66, "THEO"],   // 1-1-1-1 → theo
  "2-1-1-1":   [ 2.31, "DAO" ],   // 2-1-1-1 → đảo
  "1-1-1-2":   [ 1.44, "DAO" ],   // 1-1-1-2 → đảo
  "1-1-2-1":   [ 0.36, "DAO" ],   // 1-1-2-1 → đảo (yếu)
  "1-2-1-1":   [ 3.85, "DAO" ],   // 1-2-1-1 → đảo mạnh
  "2-2-1-1":   [ 4.04, "DAO" ],   // 2-2-1-1 → đảo mạnh
  "2-1-1-1-1": [ 2.28, "THEO"],   // 2-1-1-1-1 → theo
  "1-2-2-1":   [ 1.02, "THEO"],   // 1-2-2-1 → theo
  "3-1-1-1":   [ 1.60, "DAO" ],   // 3-1-1-1 → đảo
  "2-1-2-1":   [ 0.81, "THEO"],   // 2-1-2-1 → theo
  "2-1-1-2":   [ 1.63, "THEO"],   // 2-1-1-2 → theo

  // ---- NHỊP 5 BLOCK ----
  "1-1-1-1-1": [ 2.16, "THEO"],   // 1-1-1-1-1 → theo
  "1-1-1-2-1": [ 0.78, "THEO"],   // 1-1-1-2-1 → theo
  "1-2-1-1-1": [ 2.11, "DAO" ],   // 1-2-1-1-1 → đảo
  "1-1-2-1-1": [ 2.94, "DAO" ],   // 1-1-2-1-1 → đảo
  "1-1-1-1-2": [ 0.27, "DAO" ],   // 1-1-1-1-2 → đảo (yếu)
};
/* ================================================================
 *  UTILS — CHUẨN HÓA
 * ================================================================ */
function normSide(r) {
  if (r == null) return null;
  const s = String(r).toUpperCase();
  if (s === 'TAI' || s === 'TÀI' || s === 'T') return 'TAI';
  if (s === 'XIU' || s === 'XỈU' || s === 'X') return 'XIU';
  return null;
}
const labelSide = s => s === 'TAI' ? 'TÀI' : 'XỈU';
const opposite  = s => s === 'TAI' ? 'XIU' : 'TAI';

/* So sánh đúng/sai — CHUẨN HÓA CHẶT */
function judge(predict, actual) {
  const p = normSide(predict);
  const a = normSide(actual);
  if (!p || !a) return null;
  return p === a;
}

/* Tách block */
function splitBlocks(seq) {
  const blocks = [];
  let cur = 1;
  for (let i = 1; i < seq.length; i++) {
    if (seq[i] === seq[i - 1]) cur++;
    else { blocks.push(cur); cur = 1; }
  }
  blocks.push(cur);
  return { blocks, lastSide: seq[seq.length - 1] };
}

/* Khớp pattern */
function matchPattern(blocks, pattern) {
  const k = pattern.length;
  if (blocks.length < k) return null;
  const r = blocks[blocks.length - 1];
  const ak = pattern[k - 1];
  if (r > ak) return null;
  for (let i = 0; i < k - 1; i++) {
    if (blocks[blocks.length - 1 - (k - 1 - i)] !== pattern[i]) return null;
  }
  return { prediction: r < ak ? "keep" : "flip" };
}

/* ================================================================
 *  EXPERT 1 — PATTERN MATCHING (mẫu cầu CSV)
 *  Trả: { scoreT, scoreX, matched[] }
 * ================================================================ */
function expertPattern(sessions) {
  const seq = sessions.map(x => (normSide(x.result) === "TAI" ? "B" : "T"));
  const { blocks, lastSide } = splitBlocks(seq);
  const lastResult = lastSide === "B" ? "TAI" : "XIU";
  const opp        = opposite(lastResult);
  const streak     = blocks[blocks.length - 1];

  let scoreT = 0, scoreX = 0;
  const matched = [];
  const addVote = (side, w) => { if (side === "TAI") scoreT += w; else scoreX += w; };

  for (const [key, [weight, duDoan]] of Object.entries(PATTERN_TABLE)) {
    if (weight <= 0) continue;
    const pattern = key.split("-").map(Number);

    if (pattern.length === 1) {
      const n = pattern[0];
      if (n >= 3 && n <= 6 && streak === n) {
        const vote  = duDoan === "THEO" ? "keep" : "flip";
        const decay = streak >= 5 ? 0.7 : 1.0;
        const w     = weight * decay;
        if (vote === "keep") { addVote(lastResult, w); matched.push({ name: `bệt-${n}`, weight: w, vote: "keep" }); }
        else                 { addVote(opp,        w); matched.push({ name: `bệt-${n}`, weight: w, vote: "flip" }); }
      }
      continue;
    }

    const m = matchPattern(blocks, pattern);
    if (!m) continue;

    const vote = duDoan === "THEO" ? "keep" : "flip";
    const lengthBoost = 1 + (pattern.length - 2) * 0.1;
    const w = weight * lengthBoost;

    if (vote === "keep") { addVote(lastResult, w); matched.push({ name: key, weight: w, vote: "keep" }); }
    else                 { addVote(opp,        w); matched.push({ name: key, weight: w, vote: "flip" }); }
  }

  return { scoreT, scoreX, matched };
}

/* ================================================================
 *  EXPERT 2 — MARKOV CHAIN (xác suất chuyển trạng thái)
 *  Đếm số lần T→X, X→T, T→T, X→X trong N phiên gần nhất.
 * ================================================================ */
function expertMarkov(sessions, window = 50) {
  const seq = sessions.slice(-window).map(x => normSide(x.result));
  if (seq.length < 2) return { scoreT: 0, scoreX: 0, matched: [] };

  let tt = 0, tx = 0, xt = 0, xx = 0;
  for (let i = 1; i < seq.length; i++) {
    const a = seq[i - 1], b = seq[i];
    if (a === 'TAI' && b === 'TAI') tt++;
    else if (a === 'TAI' && b === 'XIU') tx++;
    else if (a === 'XIU' && b === 'TAI') xt++;
    else if (a === 'XIU' && b === 'XIU') xx++;
  }

  const last = seq[seq.length - 1];
  const totalFromLast = last === 'TAI' ? (tt + tx) : (xt + xx);
  if (totalFromLast < 5) return { scoreT: 0, scoreX: 0, matched: [] };

  let pTai, pXiu;
  if (last === 'TAI') { pTai = tt / totalFromLast; pXiu = tx / totalFromLast; }
  else                { pTai = xt / totalFromLast; pXiu = xx / totalFromLast; }

  // Trọng số markov ~1.2 (khá tin cậy nhưng không bằng pattern mạnh)
  const W = 1.2;
  return {
    scoreT: pTai * W,
    scoreX: pXiu * W,
    matched: [{ name: `markov(${last}→)`, weight: W, pTai, pXiu }]
  };
}

/* ================================================================
 *  EXPERT 3 — STREAK PROBABILITY (mô hình bệt)
 *  Bệt dài → xác suất đảo tăng theo hàm logistic.
 * ================================================================ */
function expertStreak(sessions) {
  const seq = sessions.map(x => normSide(x.result));
  if (seq.length < 5) return { scoreT: 0, scoreX: 0, matched: [] };

  let streak = 1;
  for (let i = seq.length - 1; i > 0; i--) {
    if (seq[i] === seq[i - 1]) streak++;
    else break;
  }

  if (streak < 3) return { scoreT: 0, scoreX: 0, matched: [] };

  const last = seq[seq.length - 1];
  // Logistic: bệt càng dài → đảo càng mạnh (trừ khi quá đỉnh)
  const flipProb = 1 / (1 + Math.exp(-(streak - 4.5) * 0.8));
  // streak=3 → ~0.18, streak=5 → ~0.60, streak=7 → ~0.88
  const W = 1.5;

  const side = flipProb > 0.5 ? opposite(last) : last;
  const conf = Math.abs(flipProb - 0.5) * 2; // 0..1

  return {
    scoreT: side === 'TAI' ? conf * W : 0,
    scoreX: side === 'XIU' ? conf * W : 0,
    matched: [{ name: `streak-${streak}`, weight: conf * W, flipProb, side }]
  };
}

/* ================================================================
 *  EXPERT 4 — MOMENTUM (đà 10 phiên gần nhất)
 *  Đếm số Tài/Xỉu trong cửa sổ ngắn → phát hiện xu hướng.
 * ================================================================ */
function expertMomentum(sessions, window = 10) {
  const seq = sessions.slice(-window).map(x => normSide(x.result));
  if (seq.length < window) return { scoreT: 0, scoreX: 0, matched: [] };

  const t = seq.filter(x => x === 'TAI').length;
  const x = seq.filter(x => x === 'XIU').length;
  const bias = (t - x) / window; // -1..1

  // Nếu bias > 0.2 → đang Tài; < -0.2 → đang Xỉu; cân bằng → không vote
  if (Math.abs(bias) < 0.2) return { scoreT: 0, scoreX: 0, matched: [] };

  const W = 0.8; // trọng số momentum vừa phải
  const conf = Math.abs(bias);
  return {
    scoreT: bias > 0 ? conf * W : 0,
    scoreX: bias < 0 ? conf * W : 0,
    matched: [{ name: `momentum-${window}`, weight: conf * W, bias }]
  };
}
/* ================================================================
 *  ENSEMBLE — KẾT HỢP CÁC EXPERT
 * ================================================================ */
function predict(sessions) {
  if (sessions.length < MIN_SESSIONS) {
    return {
      prediction: "TAI",
      confidence: 0.5,
      matchedPatterns: [],
      reason: "Không đủ dữ liệu"
    };
  }

  /* ---- RULE 0: BỆT CỰC DÀI (>= 7) → theo, tin 100% ---- */
  const seq = sessions.map(x => normSide(x.result));
  let streak = 1;
  for (let i = seq.length - 1; i > 0; i--) {
    if (seq[i] === seq[i - 1]) streak++;
    else break;
  }
  const lastSide = seq[seq.length - 1];

  if (streak >= 7) {
    return {
      prediction: lastSide,
      confidence: 1.0,
      matchedPatterns: [{ name: `bệt-${streak}`, weight: null, vote: "keep" }],
      reason: `bệt cực dài (${streak}) — theo kết quả cũ`
    };
  }

  /* ---- GỌI 4 EXPERT ---- */
  const e1 = expertPattern(sessions);
  const e2 = expertMarkov(sessions, 50);
  const e3 = expertStreak(sessions);
  const e4 = expertMomentum(sessions, 10);

  let scoreT = e1.scoreT + e2.scoreT + e3.scoreT + e4.scoreT;
  let scoreX = e1.scoreX + e2.scoreX + e3.scoreX + e4.scoreX;
  const matched = [...e1.matched, ...e2.matched, ...e3.matched, ...e4.matched];

  const total = scoreT + scoreX;

  /* ---- RULE 1: KHÔNG CÓ TÍN HIỆU → theo last 50/50 ---- */
  if (total < 1e-9) {
    return {
      prediction: lastSide,
      confidence: 0.5,
      matchedPatterns: matched,
      reason: "Không có tín hiệu rõ — theo kết quả cũ"
    };
  }

  /* ---- RULE 2: GẦN HÒA → tie-break theo streak ---- */
  const diff = scoreT - scoreX;
  if (Math.abs(diff) < 0.08 * total) {
    const pred = streak >= 3 ? lastSide : opposite(lastSide);
    return {
      prediction: pred,
      confidence: 0.52,
      matchedPatterns: matched,
      reason: `Gần hòa (T=${scoreT.toFixed(2)}, X=${scoreX.toFixed(2)}) — tie-break streak`
    };
  }

  /* ---- RULE 3: QUYẾT ĐỊNH ---- */
  const prediction = diff > 0 ? "TAI" : "XIU";
  const confidence = calibrate(Math.abs(diff), total, streak);

  return {
    prediction,
    confidence,
    matchedPatterns: matched,
    reason: `T=${scoreT.toFixed(2)} | X=${scoreX.toFixed(2)} | ${matched.length} tín hiệu`
  };
}

/* ================================================================
 *  CONFIDENCE CALIBRATION
 * ================================================================ */
function calibrate(diff, total, streak) {
  if (total < 1e-9) return 0.5;
  const raw = diff / total; // 0..1
  let conf = 0.5 + raw * 0.45;  // 0.5..0.95
  if (streak >= 6) conf = Math.max(conf, 0.92);
  return Math.min(conf, 1.0);
}

/* ================================================================
 *  PARSE DỮ LIỆU TỪ API
 * ================================================================ */
function parseLinesHu(data) {
  if (!data || !Array.isArray(data.list)) return [];
  return data.list.map(item => ({
    session: item.id,
    dice: item.dices,
    score: item.point,
    result: item.point >= 11 ? 'TAI' : 'XIU'
  })).sort((a, b) => a.session - b.session);
}

function parseLinesMd5(data) {
  if (!data || !Array.isArray(data.list)) return [];
  return data.list.map(item => ({
    session: item.id,
    dice: item.dices,
    score: item.point,
    result: normSide(item.resultTruyenThong) || 'XIU'
  })).sort((a, b) => a.session - b.session);
}

/* ================================================================
 *  GLOBAL STATE
 * ================================================================ */
let huHistory  = [];
let md5History = [];
let currentSessionIdHu  = null;
let currentSessionIdMd5 = null;

let huPredictionLog  = [];
let md5PredictionLog = [];

/* ================================================================
 *  RECORD PREDICTION — FIX LỖI TREO
 *  Chỉ ghi khi phiên dự đoán CHƯA có trong log.
 * ================================================================ */
function recordPrediction(log, session, prediction) {
  if (log.find(p => p.session === session)) return;
  log.push({
    session,
    predict:    normSide(prediction.predict),
    confidence: prediction.confidence,
    reason:     prediction.reason,
    actual:     null,
    correct:    null
  });
  // Giữ tối đa 500
  if (log.length > 500) log.splice(0, log.length - 500);
}

/* ================================================================
 *  VERIFY PREDICTIONS — FIX LỖI NHẬN XÉT SAI
 *  Chạy IDEMPOTENT: mỗi lần gọi đều tính lại correct từ actual.
 *  Không tin vào correct cũ → tránh sai sót.
 * ================================================================ */
function verifyPredictions(log, history) {
  if (!history.length) return;
  const map = new Map(history.map(h => [h.session, normSide(h.result)]));

  for (const p of log) {
    if (!map.has(p.session)) continue;
    const actual = map.get(p.session);
    if (!actual) continue;

    // Luôn tính lại từ (predict, actual) — không phụ thuộc correct cũ
    p.actual  = actual;
    p.correct = judge(p.predict, actual);
  }
}

/* ================================================================
 *  DỌN LOG MỒ CÔI — tránh treo khi phiên bị bỏ qua
 * ================================================================ */
function cleanupOrphanLogs(log, history) {
  if (!history.length) return;
  const maxSession = history[0].session;
  // Xóa các dự đoán có session < maxSession - 300 mà chưa có actual
  // (coi như phiên đó đã bị bỏ qua, không bao giờ có kết quả)
  const cutoff = maxSession - 300;
  for (let i = log.length - 1; i >= 0; i--) {
    if (log[i].actual === null && log[i].session < cutoff) {
      log.splice(i, 1);
    }
  }
}
/* ================================================================
 *  FETCH DATA — HŨ
 * ================================================================ */
async function fetchHuData() {
  try {
    const res = await fetch(API_URL_HU);
    const data = await res.json();
    const newHistory = parseLinesHu(data);
    if (newHistory.length === 0) return;

    const lastSession = newHistory.at(-1);

    if (!currentSessionIdHu) {
      huHistory = newHistory.slice().reverse();
      currentSessionIdHu = lastSession.session;
      console.log(`✅ [HŨ] Đã tải ${newHistory.length} phiên`);
    } else if (lastSession.session > currentSessionIdHu) {
      const newRecords = newHistory.filter(r => r.session > currentSessionIdHu);
      for (const r of newRecords) huHistory.unshift(r);
      if (huHistory.length > 1000) huHistory = huHistory.slice(0, 800);
      currentSessionIdHu = lastSession.session;
      if (newRecords.length > 0) console.log(`🆕 [HŨ] +${newRecords.length} phiên mới`);
    }

    verifyPredictions(huPredictionLog, huHistory);
    cleanupOrphanLogs(huPredictionLog, huHistory);
  } catch (e) {
    console.error(`❌ [HŨ] Lỗi:`, e.message);
  }
}

/* ================================================================
 *  FETCH DATA — MD5
 * ================================================================ */
async function fetchMd5Data() {
  try {
    const res = await fetch(API_URL_MD5);
    const data = await res.json();
    const newHistory = parseLinesMd5(data);
    if (newHistory.length === 0) return;

    const lastSession = newHistory.at(-1);

    if (!currentSessionIdMd5) {
      md5History = newHistory.slice().reverse();
      currentSessionIdMd5 = lastSession.session;
      console.log(`✅ [MD5] Đã tải ${newHistory.length} phiên`);
    } else if (lastSession.session > currentSessionIdMd5) {
      const newRecords = newHistory.filter(r => r.session > currentSessionIdMd5);
      for (const r of newRecords) md5History.unshift(r);
      if (md5History.length > 1000) md5History = md5History.slice(0, 800);
      currentSessionIdMd5 = lastSession.session;
      if (newRecords.length > 0) console.log(`🆕 [MD5] +${newRecords.length} phiên mới`);
    }

    verifyPredictions(md5PredictionLog, md5History);
    cleanupOrphanLogs(md5PredictionLog, md5History);
  } catch (e) {
    console.error(`❌ [MD5] Lỗi:`, e.message);
  }
}

/* ================================================================
 *  BUILD RESPONSE DỰ ĐOÁN — JSON PHẲNG
 * ================================================================ */
function buildResponse(history, gameName, log) {
  const chronological = [...history].reverse();
  const last = history[0];

  const result = predict(chronological);

  // Chỉ ghi log nếu phiên dự đoán CHƯA có trong history
  const targetSession = last.session + 1;
  const alreadyExists = history.some(h => h.session === targetSession);
  if (!alreadyExists) {
    recordPrediction(log, targetSession, {
      predict:    result.prediction,
      confidence: Math.round(result.confidence * 100),
      reason:     result.reason
    });
  }

  return {
    "game":           gameName,
    "Phien Truoc":    last.session,
    "Xuc Xac":        `${last.dice[0]}; ${last.dice[1]}; ${last.dice[2]}`,
    "Ket Qua":        labelSide(normSide(last.result)),
    "Phien Hien Tai": targetSession,
    "Du Doan":        labelSide(result.prediction),
    "Ti Le":          `${Math.round(result.confidence * 100)}%`
  };
}

/* ================================================================
 *  BUILD HISTORY REPORT — { history, thong_ke }
 * ================================================================ */
function buildHistoryReport(log, limit = 30) {
  // Lọc phiên đã có kết quả thật
  const finished = log
    .filter(p => p.actual !== null && p.correct !== null)
    .sort((a, b) => b.session - a.session)
    .slice(0, limit);

  const total = finished.length;
  const dung  = finished.filter(p => p.correct === true).length;
  const sai   = finished.filter(p => p.correct === false).length;

  const history = finished.map(p => ({
    "Phien Du Doan": p.session,
    "Ket Qua":       labelSide(normSide(p.actual)),
    "Nhan Xet":      p.correct === true ? 'Đúng✅' : 'Sai❌'
  }));

  return {
    history,
    thong_ke: {
      tong:  total,
      dung,
      sai,
      ti_le: total > 0 ? `${(dung / total * 100).toFixed(1)}%` : '0%'
    }
  };
}
/* ================================================================
 *  FASTIFY SERVER
 * ================================================================ */
const app = fastify({ logger: false });
await app.register(cors, { origin: "*" });

/* ---------- ROUTE GỐC ---------- */
app.get("/", async () => ({
  status: "active",
  message: "api hỗ trợ 2 bàn hũ + md5 — thuật toán ensemble 4 expert",
  algorithm: "🎲 Pattern + Markov + Streak + Momentum 🎲",
  endpoints: {
    hu:          `/api/taixiu/lc79`,
    md5:         `/api/md5/lc79`,
    hu_history:  `/api/taixiu/lc79/prediction-history`,
    md5_history: `/api/md5/lc79/prediction-history`
  }
}));

/* ================================================================
 *  HŨ — DỰ ĐOÁN
 * ================================================================ */
app.get("/api/taixiu/lc79", async (request, reply) => {
  if (huHistory.length < MIN_SESSIONS) {
    return reply.status(503).send({
      error: "Đang phân tích dữ liệu HŨ, vui lòng chờ...",
      need: `Cần ít nhất ${MIN_SESSIONS} phiên`,
      current: huHistory.length
    });
  }
  return buildResponse(huHistory, "HŨ", huPredictionLog);
});

/* ================================================================
 *  MD5 — DỰ ĐOÁN
 * ================================================================ */
app.get("/api/md5/lc79", async (request, reply) => {
  if (md5History.length < MIN_SESSIONS) {
    return reply.status(503).send({
      error: "Đang phân tích dữ liệu MD5, vui lòng chờ...",
      need: `Cần ít nhất ${MIN_SESSIONS} phiên`,
      current: md5History.length
    });
  }
  return buildResponse(md5History, "MD5", md5PredictionLog);
});

/* ================================================================
 *  HISTORY DỰ ĐOÁN
 * ================================================================ */
app.get("/api/taixiu/lc79/prediction-history", async (request) => {
  const limit = Math.min(parseInt(request.query.limit) || 30, 200);
  return buildHistoryReport(huPredictionLog, limit);
});

app.get("/api/md5/lc79/prediction-history", async (request) => {
  const limit = Math.min(parseInt(request.query.limit) || 30, 200);
  return buildHistoryReport(md5PredictionLog, limit);
});

/* ================================================================
 *  START SERVER
 * ================================================================ */
const start = async () => {
  await Promise.all([fetchHuData(), fetchMd5Data()]);

  setInterval(fetchHuData, 5000);
  setInterval(fetchMd5Data, 5000);

  // Verify định kỳ — không phụ thuộc fetch thành công
  setInterval(() => {
    verifyPredictions(huPredictionLog, huHistory);
    verifyPredictions(md5PredictionLog, md5History);
  }, 3000);

  try {
    await app.listen({ port: PORT, host: "0.0.0.0" });
  } catch (err) {
    console.error("❌ Lỗi khởi động server:", err.message);
    process.exit(1);
  }

  console.log("\n╔══════════════════════════════════════════════════════════════╗");
  console.log("║  TÀI XỈU HŨ & MD5 — ENSEMBLE 4 EXPERT                       ║");
  console.log("╠══════════════════════════════════════════════════════════════╣");
  console.log(`║  🚀 Server port: ${PORT}`);
  console.log("║  🎯 ENDPOINTS:                                              ║");
  console.log("║     HŨ:          /api/taixiu/lc79                           ║");
  console.log("║     MD5:         /api/md5/lc79                              ║");
  console.log("║     HŨ History:  /api/taixiu/lc79/prediction-history        ║");
  console.log("║     MD5 History: /api/md5/lc79/prediction-history           ║");
  console.log("║                                                              ║");
  console.log("║  🧠 EXPERTS: Pattern + Markov + Streak + Momentum            ║");
  console.log("║  🔧 FIX: treo dự đoán + nhận xét sai                        ║");
  console.log("╚══════════════════════════════════════════════════════════════╝\n");
};

start();