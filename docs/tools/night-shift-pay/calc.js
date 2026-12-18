/**
 * 夜勤手当（深夜割増）計算ロジック
 *
 * 画面（DOM）に依存しない純粋な関数だけを置いています。
 * ブラウザでは window.NightShiftPay として、Node.js（テスト）では
 * require() で読み込めます。
 *
 * 計算の考え方
 *  - 勤務時間を1分単位で並べ、休憩中の分を除いた「実働の分」を数える
 *  - 22:00〜翌5:00 の実働分 → 深夜割増（既定 25%）の対象
 *  - 実働が 8時間（480分）を超えた分 → 時間外割増（既定 25%）の対象（任意）
 *  - 金額は最後に 1円未満を四捨五入
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.NightShiftPay = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MINUTES_PER_DAY = 24 * 60;
  var NIGHT_START = 22 * 60; // 22:00
  var NIGHT_END = 5 * 60; // 05:00
  var LEGAL_DAILY_MINUTES = 8 * 60; // 法定労働時間 1日8時間
  var LEGAL_MIN_RATE = 25; // 深夜・時間外割増の法定下限（%）

  /** "HH:MM" → 0時からの分数。不正なら NaN */
  function parseTime(text) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(text || '').trim());
    if (!m) return NaN;
    var h = Number(m[1]);
    var min = Number(m[2]);
    if (h > 23 || min > 59) return NaN;
    return h * 60 + min;
  }

  /** 時刻（0時からの分数、0〜1439）が深夜帯（22:00〜5:00）か */
  function isNightMinute(clockMinute) {
    return clockMinute >= NIGHT_START || clockMinute < NIGHT_END;
  }

  /** 1円未満を四捨五入（正の数のみ扱う） */
  function roundYen(value) {
    return Math.floor(value + 0.5);
  }

  /** 「1/6000円」単位の値 → 円（四捨五入）。浮動小数の微小誤差を先に丸める */
  function unitsToYen(units) {
    var cleaned = Math.round(units * 1e6) / 1e6;
    return Math.floor((cleaned + 3000) / 6000);
  }

  /**
   * 計算本体
   * @param {object} input
   * @param {number} input.hourlyWage   時給（円）
   * @param {string} input.start        開始時刻 "HH:MM"
   * @param {string} input.end          終了時刻 "HH:MM"（開始以前なら翌日扱い）
   * @param {Array<{start:string, minutes:number}>} [input.breaks] 休憩（開始時刻と長さ）
   * @param {number} [input.nightRate=25]     深夜割増率（%）
   * @param {boolean} [input.includeOvertime=false] 1日8時間超の時間外割増を含めるか
   * @param {number} [input.overtimeRate=25]  時間外割増率（%）
   * @param {number} [input.shiftsPerMonth]   月の勤務回数（任意。月額の目安に使う）
   * @returns {{ok:true, result:object} | {ok:false, errors:string[]}}
   */
  function calculate(input) {
    var errors = [];
    var wage = Number(input.hourlyWage);
    var nightRate = input.nightRate === undefined || input.nightRate === '' ? LEGAL_MIN_RATE : Number(input.nightRate);
    var includeOvertime = Boolean(input.includeOvertime);
    var overtimeRate = input.overtimeRate === undefined || input.overtimeRate === '' ? LEGAL_MIN_RATE : Number(input.overtimeRate);
    var start = parseTime(input.start);
    var end = parseTime(input.end);
    var breaks = Array.isArray(input.breaks) ? input.breaks : [];

    if (!(wage > 0) || wage > 100000) errors.push('時給は 1〜100,000 円の範囲で入力してください。');
    if (isNaN(start)) errors.push('開始時刻を正しく入力してください。');
    if (isNaN(end)) errors.push('終了時刻を正しく入力してください。');
    if (!(nightRate >= LEGAL_MIN_RATE && nightRate <= 200)) errors.push('深夜割増率は 25〜200% で入力してください（法律上の下限は25%です）。');
    if (includeOvertime && !(overtimeRate >= LEGAL_MIN_RATE && overtimeRate <= 200)) errors.push('時間外割増率は 25〜200% で入力してください（法律上の下限は25%です）。');
    if (!isNaN(start) && !isNaN(end) && start === end) errors.push('開始時刻と終了時刻が同じです。24時間勤務には対応していません。');
    if (errors.length) return { ok: false, errors: errors };

    // 勤務の長さ（終了が開始以前なら日をまたぐ）
    var shiftLength = (end - start + MINUTES_PER_DAY) % MINUTES_PER_DAY;

    // 各分が休憩かどうか（勤務開始からの経過分でインデックス）
    var isBreak = new Array(shiftLength).fill(false);
    var totalBreak = 0;
    breaks.forEach(function (b, i) {
      var label = '休憩' + (i + 1);
      var len = Number(b.minutes);
      if (!b || (String(b.start || '').trim() === '' && !len)) return; // 空欄の行は無視
      var bStart = parseTime(b.start);
      if (isNaN(bStart)) { errors.push(label + 'の開始時刻を正しく入力してください。'); return; }
      if (!(len > 0) || Math.floor(len) !== len) { errors.push(label + 'の長さは 1 以上の整数（分）で入力してください。'); return; }
      var offset = (bStart - start + MINUTES_PER_DAY) % MINUTES_PER_DAY;
      if (offset + len > shiftLength) { errors.push(label + 'が勤務時間の外にはみ出しています。'); return; }
      for (var k = offset; k < offset + len; k++) {
        if (isBreak[k]) { errors.push(label + 'がほかの休憩と重なっています。'); return; }
      }
      for (var j = offset; j < offset + len; j++) isBreak[j] = true;
      totalBreak += len;
    });
    if (errors.length) return { ok: false, errors: errors };

    // 1分ずつ数える
    var worked = 0;
    var night = 0;
    var overtime = 0;
    var nightOvertime = 0;
    for (var t = 0; t < shiftLength; t++) {
      if (isBreak[t]) continue;
      worked++;
      var clock = (start + t) % MINUTES_PER_DAY;
      var isNight = isNightMinute(clock);
      var isOver = includeOvertime && worked > LEGAL_DAILY_MINUTES;
      if (isNight) night++;
      if (isOver) overtime++;
      if (isNight && isOver) nightOvertime++;
    }

    // 金額。小数の誤差を避けるため「1/6000円」単位の整数で計算し、最後に四捨五入
    //   時給 × 分/60 × 率%/100 = 時給 × 分 × 率 / 6000
    var baseUnits = wage * worked * 100;
    var nightUnits = wage * night * nightRate;
    var overtimeUnits = wage * overtime * overtimeRate;
    var totalUnits = baseUnits + nightUnits + overtimeUnits;

    var result = {
      shiftMinutes: shiftLength,
      breakMinutes: totalBreak,
      workedMinutes: worked,
      nightMinutes: night,
      dayMinutes: worked - night,
      overtimeMinutes: overtime,
      nightOvertimeMinutes: nightOvertime,
      overtimeIncluded: includeOvertime,
      nightRate: nightRate,
      overtimeRate: overtimeRate,
      basePay: unitsToYen(baseUnits),
      nightPremium: unitsToYen(nightUnits),
      overtimePremium: unitsToYen(overtimeUnits),
      total: unitsToYen(totalUnits),
      monthly: null,
      warnings: []
    };

    var shifts = Number(input.shiftsPerMonth);
    if (input.shiftsPerMonth !== undefined && input.shiftsPerMonth !== '' && shifts > 0) {
      result.monthly = {
        shifts: shifts,
        nightPremium: unitsToYen(nightUnits * shifts),
        total: unitsToYen(totalUnits * shifts)
      };
    }

    // 労働基準法34条：6時間超は45分以上、8時間超は60分以上の休憩
    if (worked > 8 * 60 && totalBreak < 60) {
      result.warnings.push('実働8時間を超える場合、法律上は60分以上の休憩が必要です。');
    } else if (worked > 6 * 60 && totalBreak < 45) {
      result.warnings.push('実働6時間を超える場合、法律上は45分以上の休憩が必要です。');
    }
    if (!includeOvertime && worked > LEGAL_DAILY_MINUTES) {
      result.warnings.push('実働が8時間を超えています。変形労働時間制でなければ時間外割増（25%以上）が付く場合があります。「時間外割増を含める」で試算できます。');
    }

    return { ok: true, result: result };
  }

  /** 分 → "7時間30分" */
  function formatMinutes(min) {
    var h = Math.floor(min / 60);
    var m = min % 60;
    if (h === 0) return m + '分';
    if (m === 0) return h + '時間';
    return h + '時間' + m + '分';
  }

  /** 1234567 → "1,234,567" */
  function formatYen(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  return {
    calculate: calculate,
    parseTime: parseTime,
    isNightMinute: isNightMinute,
    formatMinutes: formatMinutes,
    formatYen: formatYen,
    roundYen: roundYen
  };
});
