// npm test: runs the fast suites (or the ones named: node tests/run.mjs puzzles).
// Builds first so it always tests the current code.
import { execSync } from 'node:child_process';

const FAST = ['progress', 'callouts', 'levels', 'hitbox', 'steel', 'longrange', 'kid', 'extras'];
const names = process.argv.slice(2).length ? process.argv.slice(2) : FAST;
if (!process.env.SKIP_BUILD) execSync('npx vite build --logLevel error', { stdio: 'inherit' });
let ok = true;
for (const name of names) {
  console.log(`\n== ${name}`);
  const t0 = Date.now();
  const { default: run } = await import(`./${name}.mjs`);
  try {
    ok = (await run()) && ok;
  } catch (e) {
    console.log(`  FAIL ${name} crashed: ${e.stack ?? e}`);
    ok = false;
  }
  console.log(`  (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
}
process.exit(ok ? 0 : 1);
