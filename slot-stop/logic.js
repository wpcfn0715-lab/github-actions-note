// logic.js — 画面に関係しない「計算」だけを集めたファイル。
// ここを分けておくと、テストで計算が正しいかを確かめやすくなります。

export const TIMER_MS = 15 * 60 * 1000; // 15分（ミリ秒＝1000分の1秒 単位）

export const RESULTS = {
  resisted: '打たずにすんだ',
  played: '打ってしまった',
  otherbet: 'ほかの賭けをした（競艇・競馬など）',
};

export const TRIGGERS = [
  '暇',
  '負けを取り返したい',
  '給料が入った',
  '仕事の疲れ',
  '店の近くを通った',
  '動画や広告を見た',
  '誘われた',
  'その他',
];

// 端末の現地時刻で "YYYY-MM-DD" の文字にする
export function toDateStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isValidDateStr(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// "YYYY-MM-DD" を「通し番号の日」にする。
// UTC（世界共通の時刻）で数えるので、夏時間などで1日が23時間・25時間になっても狂わない。
export function dayNumber(s) {
  const [y, m, d] = s.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

// a から b まで何日あるか（同じ日なら0）
export function daysBetween(a, b) {
  return dayNumber(b) - dayNumber(a);
}

// 打ってしまった／ほかの賭けをした記録か
export function isGambled(r) {
  return r.result === 'played' || r.result === 'otherbet';
}

// 数え始めの日：設定の開始日と、いちばん古い記録の日のうち早いほう
export function effectiveStart(startDate, records) {
  let s = startDate;
  for (const r of records) if (!s || r.date < s) s = r.date;
  return s;
}

// 打たなかった日の合計（今日を含む）。
// 打ってしまった日だけを引くので、0に戻ることはありません。
export function countSafeDays(startDate, today, records) {
  const start = effectiveStart(startDate, records);
  if (!start || today < start) return 0;
  const total = daysBetween(start, today) + 1;
  const gambled = new Set(
    records.filter((r) => isGambled(r) && r.date >= start && r.date <= today).map((r) => r.date)
  );
  return total - gambled.size;
}

// 今回、続いている日数（今日を含む）。最後に打った日の翌日から数える。
export function currentStreak(startDate, today, records) {
  const start = effectiveStart(startDate, records);
  if (!start || today < start) return 0;
  let last = null;
  for (const r of records) {
    if (isGambled(r) && r.date <= today && (!last || r.date > last)) last = r.date;
  }
  if (!last) return daysBetween(start, today) + 1;
  return daysBetween(last, today);
}

// タイマーの残り時間（ミリ秒）。開始時刻から計算するので、閉じて開き直しても正しい。
export function timerRemaining(startedAt, now, duration = TIMER_MS) {
  const elapsed = Math.max(0, now - startedAt); // 時計が戻った場合でもマイナスにしない
  return Math.max(0, duration - elapsed);
}

export function formatMMSS(ms) {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// タイマーの経過時間から、今どの段階のヒントを出すかを決める（ランダムではない）
export function stageIndex(elapsedMs, stages) {
  const min = Math.max(0, elapsedMs) / 60000;
  for (let i = 0; i < stages.length; i++) if (min < stages[i].to) return i;
  return stages.length - 1;
}

// 衝動の強さ 0〜10。空なら null（入れなくてよい）
export function normalizeUrge(v) {
  if (v === '' || v == null) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > 10) throw new Error('衝動の強さは0〜10で選んでください');
  return n;
}

// 記録の中身が正しいか確かめ、整えたものを返す（だめならエラー）
export function normalizeRecord(input) {
  if (!isValidDateStr(input.date)) throw new Error('日付を正しく入れてください');
  if (!(input.result in RESULTS)) throw new Error('結果を選んでください');
  const trigger = input.trigger || '';
  if (trigger && !TRIGGERS.includes(trigger)) throw new Error('きっかけを選び直してください');
  let amount = input.amount === '' || input.amount == null ? 0 : Number(input.amount);
  if (!Number.isFinite(amount) || amount < 0) throw new Error('金額は0以上の数字で入れてください');
  amount = Math.round(amount);
  const out = {
    date: input.date,
    result: input.result,
    trigger,
    amount,
    memo: String(input.memo || '').slice(0, 2000),
    urgeStart: normalizeUrge(input.urgeStart),
    urgeEnd: normalizeUrge(input.urgeEnd),
  };
  if (input.id != null) out.id = input.id;
  if (input.createdAt) out.createdAt = input.createdAt;
  return out;
}
