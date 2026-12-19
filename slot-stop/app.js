// app.js — 画面の切り替えとボタンの動き
import {
  RESULTS, TRIGGERS, toDateStr, countSafeDays, currentStreak,
  timerRemaining, formatMMSS, normalizeRecord,
} from './logic.js';
import * as db from './db.js';

const $ = (sel) => document.querySelector(sel);

const DEFAULT_ALTS = [
  '水を1杯ゆっくり飲む',
  '店と反対の方向へ10分歩く',
  '信頼できる人にメッセージを送る',
  'シャワーを浴びる',
];

let timerTick = null;
let lastDate = toDateStr();

// ---------- 画面の切り替え ----------
function show(view) {
  document.querySelectorAll('.view').forEach((v) => { v.hidden = v.id !== `view-${view}`; });
  document.querySelectorAll('.tabbar button').forEach((b) => {
    if (b.dataset.view === view) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (view !== 'timer') stopTick();
  window.scrollTo(0, 0);
}

async function openView(view) {
  if (view === 'home') await renderHome();
  if (view === 'records') await renderRecords();
  if (view === 'settings') await renderSettings();
  show(view);
}

// ---------- 設定 ----------
async function getSettings() {
  let startDate = await db.getKV('startDate');
  if (!startDate) {
    startDate = toDateStr();
    await db.setKV('startDate', startDate); // 初めて開いた日を数え始めの日にする
  }
  const reasons = await db.getKV('reasons', []);
  const alts = await db.getKV('alts', DEFAULT_ALTS);
  return { startDate, reasons, alts };
}

const toLines = (text) => text.split('\n').map((s) => s.trim()).filter(Boolean);

async function renderSettings() {
  const s = await getSettings();
  const f = $('#settings-form');
  f.reasons.value = s.reasons.join('\n');
  f.alts.value = s.alts.join('\n');
  f.startDate.value = s.startDate;
  f.startDate.max = toDateStr();
  $('#settings-saved').hidden = true;
}

$('#settings-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  await db.setKV('reasons', toLines(f.reasons.value));
  await db.setKV('alts', toLines(f.alts.value));
  if (f.startDate.value) await db.setKV('startDate', f.startDate.value);
  $('#settings-saved').hidden = false;
});

// ---------- ホーム ----------
async function renderHome() {
  const { startDate } = await getSettings();
  const records = await db.listRecords();
  const today = toDateStr();
  lastDate = today;
  $('#safe-days').textContent = countSafeDays(startDate, today, records);
  const streak = currentStreak(startDate, today, records);
  $('#streak-text').textContent = streak > 0
    ? `今回は ${streak} 日目です（今日を含む）`
    : '今日からまた数えられます。開いてくれてよかったです。';
  $('#timer-resume').hidden = !(await db.getKV('timer'));
}

$('#btn-urge').addEventListener('click', async () => {
  // すでにタイマーが動いていれば、それを続ける（開始し直さない）
  if (!(await db.getKV('timer'))) await db.setKV('timer', { startedAt: Date.now() });
  await openTimer();
});
$('#btn-resume').addEventListener('click', openTimer);

// ---------- 15分タイマー ----------
function fillList(ul, items, emptyText) {
  ul.replaceChildren();
  const list = items.length ? items : [emptyText];
  for (const t of list) {
    const li = document.createElement('li');
    li.textContent = t; // textContent を使うので、入力した文字がそのまま表示される（安全）
    ul.append(li);
  }
}

async function openTimer() {
  const timer = await db.getKV('timer');
  if (!timer) return openView('home');
  const s = await getSettings();
  fillList($('#timer-reasons'), s.reasons, '「設定」で、あなたのやめたい理由を書いておけます。');
  fillList($('#timer-alts'), s.alts, '「設定」で、代わりにやることを書いておけます。');
  show('timer');
  updateTimer(timer);
  stopTick();
  timerTick = setInterval(async () => {
    const t = await db.getKV('timer');
    if (t) updateTimer(t);
  }, 1000);
}

function updateTimer(timer) {
  const left = timerRemaining(timer.startedAt, Date.now());
  $('#timer-clock').textContent = formatMMSS(left);
  const done = left <= 0;
  $('#timer-running').hidden = done;
  $('#timer-done').hidden = !done;
  if (done) stopTick();
}

function stopTick() {
  if (timerTick) clearInterval(timerTick);
  timerTick = null;
}

$('#btn-timer-cancel').addEventListener('click', async () => {
  await db.deleteKV('timer');
  openView('home');
});

$('#btn-timer-extend').addEventListener('click', async () => {
  await db.setKV('timer', { startedAt: Date.now() });
  openTimer();
});

const AFTER_MESSAGES = {
  resisted: 'やり過ごせました。開いて15分待てたこと自体が、大きな一歩です。よければ、きっかけも残しておきましょう。',
  played: '記録してくれてありがとうございます。打たなかった日の合計はそのまま残っています。きっかけを残しておくと、次の対策に役立ちます。',
  otherbet: '記録してくれてありがとうございます。打たなかった日の合計はそのまま残っています。きっかけを残しておくと、次の対策に役立ちます。',
};

document.querySelectorAll('.btn-choice').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const timer = await db.getKV('timer');
    const date = toDateStr(new Date(timer ? timer.startedAt : Date.now()));
    const rec = normalizeRecord({ date, result: btn.dataset.result });
    const id = await db.addRecord(rec);
    await db.deleteKV('timer');
    await openForm(id, AFTER_MESSAGES[btn.dataset.result]);
  });
});

// ---------- 記録の一覧 ----------
async function renderRecords() {
  const records = await db.listRecords();
  const ul = $('#record-list');
  ul.replaceChildren();
  $('#record-empty').hidden = records.length > 0;
  for (const r of records) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    const top = document.createElement('div');
    top.className = 'rec-top';
    const d = document.createElement('span');
    d.className = 'rec-date';
    d.textContent = r.date.replaceAll('-', '/');
    const res = document.createElement('span');
    res.textContent = RESULTS[r.result] || '';
    top.append(d, res);
    const sub = document.createElement('div');
    sub.className = 'rec-sub';
    const parts = [];
    if (r.trigger) parts.push(`きっかけ：${r.trigger}`);
    if (r.amount) parts.push(`${r.amount.toLocaleString('ja-JP')}円`);
    if (r.memo) parts.push(r.memo.length > 30 ? r.memo.slice(0, 30) + '…' : r.memo);
    sub.textContent = parts.join('　');
    b.append(top, sub);
    b.addEventListener('click', () => openForm(r.id));
    li.append(b);
    ul.append(li);
  }
}

$('#btn-new-record').addEventListener('click', () => openForm(null));

// ---------- 記録の入力・編集 ----------
const triggerSelect = $('#trigger-select');
for (const t of TRIGGERS) {
  const o = document.createElement('option');
  o.value = t;
  o.textContent = t;
  triggerSelect.append(o);
}

let editingId = null;
let editingCreatedAt = null;

async function openForm(id, message) {
  const f = $('#record-form');
  f.reset();
  $('#form-error').hidden = true;
  const msg = $('#form-message');
  msg.hidden = !message;
  msg.textContent = message || '';
  f.date.max = toDateStr();
  editingId = id;
  editingCreatedAt = null;
  if (id != null) {
    const r = await db.getRecord(id);
    if (!r) return openView('records');
    editingCreatedAt = r.createdAt;
    f.date.value = r.date;
    f.result.value = r.result;
    f.trigger.value = r.trigger || '';
    f.amount.value = r.amount ? r.amount : '';
    f.memo.value = r.memo || '';
    $('#form-title').textContent = message ? 'きっかけを残す' : '記録を編集';
    $('#btn-delete').hidden = false;
  } else {
    f.date.value = toDateStr();
    $('#form-title').textContent = '記録を追加';
    $('#btn-delete').hidden = true;
  }
  show('form');
}

$('#record-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    const rec = normalizeRecord({
      id: editingId ?? undefined,
      createdAt: editingCreatedAt ?? undefined,
      date: f.date.value,
      result: f.result.value,
      trigger: f.trigger.value,
      amount: f.amount.value,
      memo: f.memo.value,
    });
    if (editingId != null) await db.updateRecord(rec);
    else await db.addRecord(rec);
    openView('records');
  } catch (err) {
    const el = $('#form-error');
    el.textContent = err.message;
    el.hidden = false;
  }
});

$('#btn-form-cancel').addEventListener('click', () => openView('records'));

$('#btn-delete').addEventListener('click', async () => {
  if (editingId == null) return;
  if (!confirm('この記録を削除しますか？（元に戻せません）')) return;
  await db.deleteRecord(editingId);
  openView('records');
});

// ---------- 下のタブ ----------
document.querySelectorAll('.tabbar button').forEach((b) => {
  b.addEventListener('click', () => openView(b.dataset.view));
});

// アプリに戻ってきたとき：タイマーの残りと日付を計算し直す
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible') return;
  if (!$('#view-timer').hidden) return openTimer();
  if (!$('#view-home').hidden) return renderHome();
});

// 開いたまま日付が変わったときも、ホームの数字を更新する
setInterval(() => {
  if (toDateStr() !== lastDate && !$('#view-home').hidden) renderHome();
}, 30 * 1000);

// ---------- 起動 ----------
(async () => {
  // 閉じる前にタイマーが動いていたら、そのまま再開する
  if (await db.getKV('timer')) await openTimer();
  else await openView('home');
})();
