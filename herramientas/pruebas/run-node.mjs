import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const directory = dirname(fileURLToPath(import.meta.url));
const tests = readdirSync(directory).filter(name => name.endsWith('.mjs') && name !== 'run-node.mjs').sort();
let failed = 0;
for (const test of tests) {
  console.log(`\n== ${test} ==`);
  const result = spawnSync(process.execPath, ['--no-warnings', join(directory, test)], { stdio: 'inherit' });
  if (result.error) {
    console.error(`Could not start ${test}: ${result.error.message}`);
    failed++;
  } else if (result.status !== 0) {
    console.error(`${test} exited with status ${result.status ?? result.signal}`);
    failed++;
  }
}
console.log(`\n${tests.length - failed}/${tests.length} Node test files passed.`);
if (failed) process.exitCode = 1;
