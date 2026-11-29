// Syntax-checks every script so a broken edit is caught before deploying.
const { readdirSync } = require('fs');
const { execFileSync } = require('child_process');
let failed = false;
for (const f of readdirSync('js').filter((n) => n.endsWith('.js'))) {
  try { execFileSync(process.execPath, ['--check', 'js/' + f]); console.log('ok  js/' + f); }
  catch (e) { failed = true; console.error('FAIL js/' + f + '\n' + e.stderr); }
}
process.exit(failed ? 1 : 0);
