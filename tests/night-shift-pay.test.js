// 夜勤手当計算のテスト（Node.js 標準の test ランナーを使用）
// 実行：npm test
// 期待値はすべて手計算で求めたものです（式をコメントに記載）。
const test = require('node:test');
const assert = require('node:assert/strict');
const calc = require('../docs/tools/night-shift-pay/calc.js');

function ok(input) {
  const out = calc.calculate(input);
  assert.equal(out.ok, true, 'エラーになった: ' + JSON.stringify(out.errors));
  return out.result;
}

test('ページの計算例：時給1200円 22:00〜7:00 2:00から60分休憩', () => {
  const r = ok({ hourlyWage: 1200, start: '22:00', end: '07:00', breaks: [{ start: '02:00', minutes: 60 }] });
  assert.equal(r.shiftMinutes, 540);
  assert.equal(r.workedMinutes, 480);   // 9h - 1h
  assert.equal(r.nightMinutes, 360);    // 22-5時の7h - 休憩1h
  assert.equal(r.dayMinutes, 120);      // 5-7時
  assert.equal(r.basePay, 9600);        // 1200 × 8
  assert.equal(r.nightPremium, 1800);   // 1200 × 6 × 0.25
  assert.equal(r.overtimePremium, 0);
  assert.equal(r.total, 11400);
});

test('日中だけの勤務は深夜割増ゼロ', () => {
  const r = ok({ hourlyWage: 1000, start: '09:00', end: '18:00', breaks: [{ start: '12:00', minutes: 60 }] });
  assert.equal(r.workedMinutes, 480);
  assert.equal(r.nightMinutes, 0);
  assert.equal(r.nightPremium, 0);
  assert.equal(r.total, 8000);
});

test('深夜帯にまるごと収まる勤務（休憩なし）', () => {
  const r = ok({ hourlyWage: 1000, start: '22:00', end: '05:00' });
  assert.equal(r.workedMinutes, 420);
  assert.equal(r.nightMinutes, 420);
  assert.equal(r.basePay, 7000);
  assert.equal(r.nightPremium, 1750);   // 1000 × 7 × 0.25
  assert.equal(r.total, 8750);
});

test('境界：21:59〜22:01 は1分だけ深夜、4:59〜5:01 も1分だけ深夜', () => {
  assert.equal(ok({ hourlyWage: 1200, start: '21:59', end: '22:01' }).nightMinutes, 1);
  assert.equal(ok({ hourlyWage: 1200, start: '04:59', end: '05:01' }).nightMinutes, 1);
  assert.equal(ok({ hourlyWage: 1200, start: '05:00', end: '22:00' }).nightMinutes, 0);
});

test('日中に休憩を取っても深夜時間は減らない', () => {
  // 17:00〜翌2:00（9h）、19:00から60分休憩 → 実働8h、深夜は22-2時の4h
  const r = ok({ hourlyWage: 1100, start: '17:00', end: '02:00', breaks: [{ start: '19:00', minutes: 60 }] });
  assert.equal(r.workedMinutes, 480);
  assert.equal(r.nightMinutes, 240);
  assert.equal(r.nightPremium, 1100);   // 1100 × 4 × 0.25
  assert.equal(r.total, 9900);          // 1100 × 8 + 1100
});

test('2交代16時間夜勤（時間外なし）：16:30〜翌9:30、休憩2回', () => {
  // 拘束17h。休憩 0:00〜1:00 と 3:00〜4:00（どちらも深夜帯）→ 実働15h
  // 深夜帯 22:00〜5:00 = 7h − 休憩2h = 5h
  const r = ok({
    hourlyWage: 1300, start: '16:30', end: '09:30',
    breaks: [{ start: '00:00', minutes: 60 }, { start: '03:00', minutes: 60 }]
  });
  assert.equal(r.shiftMinutes, 1020);
  assert.equal(r.breakMinutes, 120);
  assert.equal(r.workedMinutes, 900);
  assert.equal(r.nightMinutes, 300);
  assert.equal(r.basePay, 19500);       // 1300 × 15
  assert.equal(r.nightPremium, 1625);   // 1300 × 5 × 0.25
  assert.equal(r.total, 21125);
  assert.ok(r.warnings.some((w) => w.includes('8時間を超えています')));
});

test('時間外割増あり：深夜と重なる部分は合計50%', () => {
  // 18:00〜翌5:00（11h）、休憩 23:00〜24:00 → 実働10h
  // 実働8hに達するのは 18:00〜23:00(5h) + 0:00〜3:00(3h) → 3:00以降の2hが時間外
  // 深夜：22-23時(1h) + 0-5時(5h) = 6h、うち時間外と重なる 3-5時 = 2h
  const r = ok({
    hourlyWage: 1000, start: '18:00', end: '05:00',
    breaks: [{ start: '23:00', minutes: 60 }], includeOvertime: true
  });
  assert.equal(r.workedMinutes, 600);
  assert.equal(r.nightMinutes, 360);
  assert.equal(r.overtimeMinutes, 120);
  assert.equal(r.nightOvertimeMinutes, 120);
  assert.equal(r.basePay, 10000);
  assert.equal(r.nightPremium, 1500);    // 1000 × 6 × 0.25
  assert.equal(r.overtimePremium, 500);  // 1000 × 2 × 0.25
  assert.equal(r.total, 12000);
  // 3-5時の1時間あたり：1000 + 250(深夜) + 250(時間外) = 1500円 = 50%増し
});

test('割増率を変更できる（深夜30%）', () => {
  const r = ok({ hourlyWage: 1000, start: '22:00', end: '05:00', nightRate: 30 });
  assert.equal(r.nightPremium, 2100);   // 1000 × 7 × 0.30
});

test('端数は四捨五入：時給1001円で深夜1分', () => {
  // 基本分 1001/60 = 16.683 → 17円、深夜 1001/60×0.25 = 4.17 → 4円、合計 20.85 → 21円
  const r = ok({ hourlyWage: 1001, start: '04:59', end: '05:00' });
  assert.equal(r.basePay, 17);
  assert.equal(r.nightPremium, 4);
  assert.equal(r.total, 21);
});

test('端数がちょうど0.5円なら切り上げ', () => {
  // 時給1020円 × 深夜6分 × 25% = 1020 × 6 × 25 / 6000 = 25.5円 → 26円
  const r = ok({ hourlyWage: 1020, start: '22:00', end: '22:06' });
  assert.equal(r.nightPremium, 26);
});

test('月の回数を入れると月額の目安が出る', () => {
  const r = ok({ hourlyWage: 1200, start: '22:00', end: '07:00', breaks: [{ start: '02:00', minutes: 60 }], shiftsPerMonth: 8 });
  assert.deepEqual(r.monthly, { shifts: 8, nightPremium: 14400, total: 91200 });
  const r2 = ok({ hourlyWage: 1200, start: '22:00', end: '07:00', shiftsPerMonth: '' });
  assert.equal(r2.monthly, null);
});

test('空欄の休憩行は無視される', () => {
  const r = ok({ hourlyWage: 1000, start: '22:00', end: '05:00', breaks: [{ start: '', minutes: 0 }] });
  assert.equal(r.breakMinutes, 0);
});

test('休憩が少ないと警告が出る', () => {
  const r = ok({ hourlyWage: 1000, start: '22:00', end: '07:00' }); // 実働9h、休憩なし
  assert.ok(r.warnings.some((w) => w.includes('60分以上')));
});

test('入力エラー', () => {
  const cases = [
    [{ hourlyWage: 0, start: '22:00', end: '05:00' }, '時給'],
    [{ hourlyWage: 1000, start: '', end: '05:00' }, '開始時刻'],
    [{ hourlyWage: 1000, start: '22:00', end: '22:00' }, '同じ'],
    [{ hourlyWage: 1000, start: '22:00', end: '05:00', nightRate: 20 }, '深夜割増率'],
    [{ hourlyWage: 1000, start: '22:00', end: '05:00', breaks: [{ start: '06:00', minutes: 30 }] }, 'はみ出し'],
    [{ hourlyWage: 1000, start: '22:00', end: '05:00', breaks: [{ start: '04:30', minutes: 60 }] }, 'はみ出し'],
    [{ hourlyWage: 1000, start: '22:00', end: '05:00', breaks: [{ start: '01:00', minutes: 60 }, { start: '01:30', minutes: 30 }] }, '重なって'],
    [{ hourlyWage: 1000, start: '22:00', end: '05:00', breaks: [{ start: '01:00', minutes: 0 }] }, '長さ'],
    [{ hourlyWage: 1000, start: '22:00', end: '05:00', breaks: [{ start: '', minutes: 30 }] }, '開始時刻']
  ];
  for (const [input, keyword] of cases) {
    const out = calc.calculate(input);
    assert.equal(out.ok, false, JSON.stringify(input));
    assert.ok(out.errors.some((e) => e.includes(keyword)), keyword + ' / ' + out.errors.join(','));
  }
});

test('表示用の補助関数', () => {
  assert.equal(calc.parseTime('7:05'), 425);
  assert.ok(Number.isNaN(calc.parseTime('24:00')));
  assert.equal(calc.formatMinutes(450), '7時間30分');
  assert.equal(calc.formatMinutes(480), '8時間');
  assert.equal(calc.formatMinutes(45), '45分');
  assert.equal(calc.formatYen(1234567), '1,234,567');
});
