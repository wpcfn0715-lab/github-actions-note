// logic-tests.js — 計算のテスト。ブラウザ（test.html）でも Node でも動きます。
import {
  toDateStr, isValidDateStr, daysBetween, countSafeDays, currentStreak,
  timerRemaining, formatMMSS, normalizeRecord, TIMER_MS,
} from '../logic.js';

const rec = (date, result) => ({ date, result });

export const logicTests = [
  // ---- 日数計算 ----
  ['同じ日は0日差', (eq) => eq(daysBetween('2026-12-19', '2026-12-19'), 0)],
  ['月末→月初', (eq) => eq(daysBetween('2026-01-31', '2026-02-01'), 1)],
  ['年末→年始', (eq) => eq(daysBetween('2026-12-31', '2027-01-01'), 1)],
  ['うるう年の2月', (eq) => eq(daysBetween('2028-02-28', '2028-03-01'), 2)],
  ['うるう年でない2月', (eq) => eq(daysBetween('2027-02-28', '2027-03-01'), 1)],
  ['1年', (eq) => eq(daysBetween('2026-01-01', '2027-01-01'), 365)],
  ['記録なし：開始日から今日まで全部数える', (eq) => eq(countSafeDays('2026-12-01', '2026-12-19', []), 19)],
  ['開始日当日は1日', (eq) => eq(countSafeDays('2026-12-19', '2026-12-19', []), 1)],
  ['打ってしまっても0に戻らない', (eq) =>
    eq(countSafeDays('2026-12-01', '2026-12-19', [rec('2026-12-19', 'played')]), 18)],
  ['同じ日に2回打っても引くのは1日だけ', (eq) =>
    eq(countSafeDays('2026-12-01', '2026-12-10', [rec('2026-12-05', 'played'), rec('2026-12-05', 'otherbet')]), 9)],
  ['「打たずにすんだ」は引かない', (eq) =>
    eq(countSafeDays('2026-12-01', '2026-12-10', [rec('2026-12-05', 'resisted')]), 10)],
  ['ほかの賭けも打った日に数える', (eq) =>
    eq(countSafeDays('2026-12-01', '2026-12-10', [rec('2026-12-03', 'otherbet')]), 9)],
  ['開始日より前の記録があれば、そこから数える', (eq) =>
    eq(countSafeDays('2026-12-10', '2026-12-10', [rec('2026-12-01', 'played')]), 9)],
  ['未来の日付の記録は数えない', (eq) =>
    eq(countSafeDays('2026-12-01', '2026-12-10', [rec('2026-12-15', 'played')]), 10)],
  ['続いている日数：打っていない', (eq) => eq(currentStreak('2026-12-01', '2026-12-10', []), 10)],
  ['続いている日数：昨日打った→今日で1日目', (eq) =>
    eq(currentStreak('2026-12-01', '2026-12-10', [rec('2026-12-09', 'played')]), 1)],
  ['続いている日数：今日打った→0', (eq) =>
    eq(currentStreak('2026-12-01', '2026-12-10', [rec('2026-12-10', 'played')]), 0)],
  ['続いている日数は0でも、合計は残る', (eq) => {
    const rs = [rec('2026-12-10', 'played')];
    eq(currentStreak('2026-12-01', '2026-12-10', rs), 0);
    eq(countSafeDays('2026-12-01', '2026-12-10', rs), 9);
  }],

  // ---- 日付またぎ（端末の現地時刻） ----
  ['23:59:59 は前の日', (eq) => eq(toDateStr(new Date(2026, 11, 19, 23, 59, 59)), '2026-12-19')],
  ['0:00:00 は次の日', (eq) => eq(toDateStr(new Date(2026, 11, 20, 0, 0, 0)), '2026-12-20')],
  ['大みそか→元日', (eq) => eq(toDateStr(new Date(2027, 0, 1, 0, 0, 1)), '2027-01-01')],
  ['日付が変わると合計が1増える', (eq) => {
    const before = toDateStr(new Date(2026, 11, 19, 23, 59, 59));
    const after = toDateStr(new Date(2026, 11, 20, 0, 0, 1));
    eq(countSafeDays('2026-12-01', after, []) - countSafeDays('2026-12-01', before, []), 1);
  }],
  ['夏時間の切り替え日も1日として数える', (eq) => {
    // 日本に夏時間はないが、海外の設定の端末でもずれないことを確認
    eq(daysBetween('2026-03-07', '2026-03-09'), 2);
    eq(daysBetween('2026-10-31', '2026-11-02'), 2);
    eq(toDateStr(new Date(2026, 2, 8, 12, 0, 0)), '2026-03-08');
  }],
  ['日付の形式チェック', (eq) => {
    eq(isValidDateStr('2026-02-29'), false);
    eq(isValidDateStr('2028-02-29'), true);
    eq(isValidDateStr('2026/12/19'), false);
  }],

  // ---- タイマー ----
  ['開始直後は15分', (eq) => eq(timerRemaining(1000, 1000), TIMER_MS)],
  ['5分後は残り10分', (eq) => eq(timerRemaining(0, 5 * 60000), 10 * 60000)],
  ['閉じて20分後に開き直したら0（終了）', (eq) => eq(timerRemaining(0, 20 * 60000), 0)],
  ['時計が戻ってもマイナスや15分超えにならない', (eq) => eq(timerRemaining(10000, 0), TIMER_MS)],
  ['表示：15:00 / 00:01 / 00:00', (eq) => {
    eq(formatMMSS(TIMER_MS), '15:00');
    eq(formatMMSS(500), '00:01');
    eq(formatMMSS(0), '00:00');
  }],

  // ---- 記録の入力チェック ----
  ['金額が空なら0', (eq) => eq(normalizeRecord({ date: '2026-12-19', result: 'resisted', amount: '' }).amount, 0)],
  ['マイナスの金額はエラー', (eq) => {
    let threw = false;
    try { normalizeRecord({ date: '2026-12-19', result: 'played', amount: '-5' }); } catch { threw = true; }
    eq(threw, true);
  }],
  ['知らない結果はエラー', (eq) => {
    let threw = false;
    try { normalizeRecord({ date: '2026-12-19', result: 'jackpot' }); } catch { threw = true; }
    eq(threw, true);
  }],
];

// ---- ヒントの段階・衝動の強さ ----
import { stageIndex, normalizeUrge } from '../logic.js';
import { STAGES } from '../hints.js';
logicTests.push(
  ['ヒント：開始直後は1段階目', (eq) => eq(stageIndex(0, STAGES), 0)],
  ['ヒント：2分59秒は1段階目、3分で2段階目', (eq) => {
    eq(stageIndex(179000, STAGES), 0);
    eq(stageIndex(180000, STAGES), 1);
  }],
  ['ヒント：7分で3段階目、11分で4段階目', (eq) => {
    eq(stageIndex(7 * 60000, STAGES), 2);
    eq(stageIndex(11 * 60000, STAGES), 3);
  }],
  ['ヒント：15分以降も最後の段階のまま', (eq) => eq(stageIndex(99 * 60000, STAGES), 3)],
  ['ヒント：段階は0分から15分まですき間なくつながる', (eq) => {
    eq(STAGES[0].from, 0);
    for (let i = 1; i < STAGES.length; i++) eq(STAGES[i].from, STAGES[i - 1].to);
    eq(STAGES[STAGES.length - 1].to, 15);
  }],
  ['衝動の強さ：空はnull、0と10はOK', (eq) => {
    eq(normalizeUrge(''), null);
    eq(normalizeUrge('0'), 0);
    eq(normalizeUrge(10), 10);
  }],
  ['衝動の強さ：11や小数はエラー', (eq) => {
    let n = 0;
    for (const v of [11, -1, 2.5, 'abc']) { try { normalizeUrge(v); } catch { n++; } }
    eq(n, 4);
  }],
  ['古い記録（衝動なし）も読み込める', (eq) => {
    const r = normalizeRecord({ date: '2026-12-19', result: 'resisted' });
    eq(r.urgeStart, null); eq(r.urgeEnd, null);
  }],
);
