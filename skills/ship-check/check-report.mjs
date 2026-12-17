import { readFileSync } from 'node:fs';

const [mode, file] = process.argv.slice(2);
const fields = (item, keys, path) => {
  for (const key of keys) {
    if (typeof item?.[key] !== 'string' || !item[key].trim())
      throw new Error(path + '.' + key + ' needs nonempty text');
  }
};
const count = (n, key) => {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(key + ' needs a nonnegative integer');
};

function evidence(item, path) {
  if (!['已验证', '绕过验证', '未验证'].includes(item?.evidence))
    throw new Error(path + '.evidence must be 已验证, 绕过验证 or 未验证');
}

function check(report) {
  if (!Array.isArray(report.items)) throw new Error('supply an items array');
  count(report.discarded, 'discarded');
  if (report.confirmed !== report.items.length) throw new Error('set confirmed to ' + report.items.length);
  if (mode === 'ux') {
    fields(report, ['entry', 'audience', 'regression'], 'report');
    if (!Array.isArray(report.tasks) || report.tasks.length < 1 || report.tasks.length > 3 ||
        !report.tasks.every(task => typeof task === 'string' && task.trim()))
      throw new Error('supply 1–3 core tasks');
    if (!Array.isArray(report.walkthrough) || !report.walkthrough.length)
      throw new Error('supply walkthrough steps');
    for (const [i, step] of report.walkthrough.entries()) {
      fields(step, ['action'], 'walkthrough[' + i + ']');
      evidence(step, 'walkthrough[' + i + ']');
    }
    count(report.cumulative, 'cumulative');
    if (report.cumulative < report.confirmed) throw new Error('cumulative must include this round');
    const fixed = report.items.filter(item => item?.fix !== '仅建议').length;
    if (report.fixed !== fixed) throw new Error('set fixed to ' + fixed);
  }
  const verdicts = ['✅', '🟡', '❌'];
  let previous = 0;
  for (const [i, item] of report.items.entries()) {
    const path = 'items[' + i + ']';
    if (mode === 'ux') {
      fields(item, ['location', 'steps', 'expected', 'actual', 'impact', 'priority', 'fix'], path);
      evidence(item, path);
      continue;
    }
    if (mode === 'code') {
      fields(item, ['input', 'effect', 'fix'], path);
    } else {
      const rank = verdicts.indexOf(item?.verdict);
      if (rank < previous) throw new Error(path + ' use verdicts in order ✅ 🟡 ❌');
      previous = rank;
      if (item.id !== 'S' + (i + 1)) throw new Error(path + ' expected S' + (i + 1));
      if (rank === 2) {
        fields(item, ['problem', 'reason'], path);
        continue;
      }
      fields(item, ['priority', 'type', 'expected', 'actual', 'impact', 'change', 'unchanged', 'verify', 'size', 'confidence'], path);
      if (rank === 1) fields(item, ['tradeoff', 'recommendation'], path);
    }
    fields(item, ['location'], path);
    if (!/^.+:[1-9]\d*$/.test(item.location)) throw new Error(path + '.location needs file:line');
  }
  if (mode === 'product') {
    const totals = verdicts.map(v => report.items.filter(item => item.verdict === v).length);
    if (JSON.stringify(report.counts) !== JSON.stringify(totals))
      throw new Error('set counts (✅ 🟡 ❌) to ' + JSON.stringify(totals));
  }
}

if (!['code', 'ux', 'product'].includes(mode) || process.argv.length !== 4) {
  console.error('Usage: node check-report.mjs code|ux|product report.json');
  process.exitCode = 2;
} else {
  try {
    check(JSON.parse(readFileSync(file, 'utf8')));
  } catch (error) {
    console.error(file, error.message);
    process.exitCode = 1;
  }
}
