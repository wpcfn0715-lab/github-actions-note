/** 【ツール名】の計算ロジック（画面に依存しない関数だけを置く。テストから require できる） */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MyTool = api; // ← ツールごとに名前を変える
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function calculate(input) {
    var v = Number(input.value1);
    if (!(v >= 0)) return { ok: false, errors: ['値を正しく入力してください。'] };
    return { ok: true, result: { value: v } };
  }
  return { calculate: calculate };
});
