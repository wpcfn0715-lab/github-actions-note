/* 【ツール名】：画面の操作 */
(function () {
  'use strict';
  var tool = window.MyTool; // calc.js で付けた名前
  var form = document.getElementById('calc-form');
  var resultBox = document.getElementById('result');
  var resultBody = document.getElementById('result-body');

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var out = tool.calculate({ value1: form.value1.value });
    resultBox.hidden = false;
    resultBody.textContent = out.ok ? '結果：' + out.result.value : out.errors.join(' ');
  });
})();
