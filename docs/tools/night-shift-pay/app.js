/* 夜勤手当計算ツール：画面の操作（計算そのものは calc.js） */
(function () {
  'use strict';

  var calc = window.NightShiftPay;
  var MAX_BREAKS = 3;

  var form = document.getElementById('calc-form');
  var breaksBox = document.getElementById('breaks');
  var addBreakBtn = document.getElementById('add-break');
  var overtimeCheck = document.getElementById('include-overtime');
  var overtimeRateField = document.getElementById('overtime-rate-field');
  var resultBox = document.getElementById('result');
  var resultBody = document.getElementById('result-body');
  var hasCalculated = false;
  var breakSeq = 0;

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function addBreakRow(start, minutes) {
    if (breaksBox.children.length >= MAX_BREAKS) return;
    breakSeq++;
    var id = 'break-' + breakSeq;
    var row = document.createElement('div');
    row.className = 'break-row';
    row.innerHTML =
      '<div><label for="' + id + '-start">開始</label>' +
      '<input id="' + id + '-start" class="break-start" type="time" value="' + escapeHtml(start || '') + '"></div>' +
      '<div><label for="' + id + '-min">長さ（分）</label>' +
      '<input id="' + id + '-min" class="break-min" type="number" inputmode="numeric" min="1" step="1" value="' + escapeHtml(minutes || '') + '"></div>' +
      '<button type="button" class="btn btn-icon remove-break" aria-label="この休憩を削除">×</button>';
    breaksBox.appendChild(row);
    updateAddButton();
  }

  function updateAddButton() {
    addBreakBtn.hidden = breaksBox.children.length >= MAX_BREAKS;
  }

  function readInput() {
    var breaks = Array.prototype.map.call(breaksBox.querySelectorAll('.break-row'), function (row) {
      var minText = row.querySelector('.break-min').value;
      return {
        start: row.querySelector('.break-start').value,
        minutes: minText === '' ? 0 : Number(minText)
      };
    });
    return {
      hourlyWage: form.wage.value,
      start: form.start.value,
      end: form.end.value,
      breaks: breaks,
      nightRate: form.nightRate.value,
      includeOvertime: overtimeCheck.checked,
      overtimeRate: form.overtimeRate.value,
      shiftsPerMonth: form.shiftsPerMonth.value
    };
  }

  function row(label, value, formula, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><th>' + label +
      (formula ? '<span class="formula">' + formula + '</span>' : '') +
      '</th><td>' + value + '</td></tr>';
  }

  function yen(n) { return calc.formatYen(n) + '円'; }
  function hm(n) { return calc.formatMinutes(n); }

  function render(out) {
    resultBox.hidden = false;
    if (!out.ok) {
      resultBody.innerHTML = '<div class="alert alert-error" role="alert"><ul>' +
        out.errors.map(function (e) { return '<li>' + escapeHtml(e) + '</li>'; }).join('') + '</ul></div>';
      return;
    }
    var r = out.result;
    var wage = calc.formatYen(Number(form.wage.value));
    var html = '';

    html += '<div class="result-total"><div class="label">夜勤1回あたりの合計（額面）</div>' +
      '<div class="amount">' + yen(r.total) + '</div>' +
      '<div class="sub">うち深夜割増（夜勤手当） <strong>' + yen(r.nightPremium) + '</strong></div>';
    if (r.monthly) {
      html += '<div class="sub">月' + r.monthly.shifts + '回なら 合計 約' + yen(r.monthly.total) +
        '（うち深夜割増 約' + yen(r.monthly.nightPremium) + '）</div>';
    }
    html += '</div>';

    html += '<table class="breakdown"><tbody>';
    html += row('勤務時間（休憩含む）', hm(r.shiftMinutes));
    html += row('休憩', hm(r.breakMinutes));
    html += row('実働時間', hm(r.workedMinutes));
    html += row('└ うち深夜帯（22〜5時）', hm(r.nightMinutes));
    if (r.overtimeIncluded) {
      html += row('└ うち8時間超', hm(r.overtimeMinutes));
      if (r.nightOvertimeMinutes > 0) html += row('　（深夜と重なる分）', hm(r.nightOvertimeMinutes));
    }
    html += row('基本分', yen(r.basePay), wage + '円 × ' + hm(r.workedMinutes));
    html += row('深夜割増', yen(r.nightPremium), wage + '円 × ' + hm(r.nightMinutes) + ' × ' + r.nightRate + '%');
    if (r.overtimeIncluded) {
      html += row('時間外割増', yen(r.overtimePremium), wage + '円 × ' + hm(r.overtimeMinutes) + ' × ' + r.overtimeRate + '%');
    }
    html += row('合計', yen(r.total), null, 'total-row');
    html += '</tbody></table>';

    if (r.warnings.length) {
      html += '<div class="alert alert-warn"><ul>' +
        r.warnings.map(function (w) { return '<li>' + escapeHtml(w) + '</li>'; }).join('') + '</ul></div>';
    }
    html += '<p class="hint">※概算です。控除前の金額で、各種手当・交通費は含みません。<a href="#caution">注意事項</a></p>';
    resultBody.innerHTML = html;
  }

  function run(scroll) {
    render(calc.calculate(readInput()));
    if (scroll) resultBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // --- イベント ---
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    hasCalculated = true;
    run(true);
  });

  // 一度計算した後は、入力を変えるたびに結果を更新
  form.addEventListener('input', function () { if (hasCalculated) run(false); });

  addBreakBtn.addEventListener('click', function () {
    addBreakRow('', '');
    var inputs = breaksBox.querySelectorAll('.break-start');
    inputs[inputs.length - 1].focus();
  });

  breaksBox.addEventListener('click', function (e) {
    var btn = e.target.closest('.remove-break');
    if (!btn) return;
    btn.closest('.break-row').remove();
    updateAddButton();
    if (hasCalculated) run(false);
  });

  overtimeCheck.addEventListener('change', function () {
    overtimeRateField.hidden = !overtimeCheck.checked;
  });

  // 初期表示：休憩1行（例：2:00から60分）
  addBreakRow('02:00', '60');
})();
