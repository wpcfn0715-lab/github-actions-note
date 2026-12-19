// Node で計算のテストだけを動かす： node tests/run-node.mjs
import { logicTests } from './logic-tests.js';

let fail = 0;
for (const [name, fn] of logicTests) {
  try {
    fn((a, b) => { if (a !== b) throw new Error(`期待 ${JSON.stringify(b)} / 実際 ${JSON.stringify(a)}`); });
    console.log('OK  ', name);
  } catch (e) {
    fail++;
    console.log('NG  ', name, '-', e.message);
  }
}
console.log(`\n${logicTests.length - fail} / ${logicTests.length} 件成功`);
process.exit(fail ? 1 : 0);
