// Measure prepared samples with the app's own quality code and report how many each limit rejects.
//   bun scripts/quality/stats.ts OUT [--csv file.csv]
// OUT is the folder written by prepare.py (one subfolder per set).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { decodePng } from '../../src/lib/png';
import { judge, measure, type QualityMeasures } from '../../src/lib/quality';
import { QUALITY } from '../../src/lib/quality-config';

const [root, flag, csvPath] = process.argv.slice(2);
if (!root) throw new Error('usage: bun scripts/quality/stats.ts OUT [--csv file.csv]');

const pct = (xs: number[], p: number) => xs[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))];
const csv = ['set,file,brightness,sharpness,issue'];

console.log(`limits: ${JSON.stringify(QUALITY)}`);
console.log('set'.padEnd(26), 'n'.padStart(5), '  brightness p1/p50/p99', '  sharpness p1/p5/p50', '  dark  bright  blurry');
for (const set of readdirSync(root).sort()) {
  const dir = join(root, set);
  const rows: (QualityMeasures & { file: string })[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.png'))) {
    rows.push({ file, ...measure(decodePng(new Uint8Array(readFileSync(join(dir, file))))) });
  }
  if (!rows.length) continue;
  const counts = { too_dark: 0, too_bright: 0, blurry: 0 };
  for (const r of rows) {
    const issue = judge(r);
    if (issue) counts[issue]++;
    csv.push(`${set},${r.file},${r.brightness.toFixed(1)},${r.sharpness.toFixed(1)},${issue ?? ''}`);
  }
  const b = rows.map((r) => r.brightness).sort((x, y) => x - y);
  const s = rows.map((r) => r.sharpness).sort((x, y) => x - y);
  const share = (k: number) => `${((100 * k) / rows.length).toFixed(1)}%`.padStart(6);
  console.log(
    set.padEnd(26),
    String(rows.length).padStart(5),
    `  ${[1, 50, 99].map((p) => pct(b, p).toFixed(0)).join('/')}`.padEnd(24),
    `  ${[1, 5, 50].map((p) => pct(s, p).toFixed(0)).join('/')}`.padEnd(22),
    share(counts.too_dark),
    share(counts.too_bright),
    share(counts.blurry),
  );
}
if (flag === '--csv' && csvPath) writeFileSync(csvPath, csv.join('\n') + '\n');
