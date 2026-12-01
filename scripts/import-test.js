const assert = require('assert'), fs = require('fs'), vm = require('vm');
const ctx = { console, Date, Math, JSON, TextDecoder, Response, DecompressionStream, Uint8Array, DataView, String, Object, Array, Set, Map, parseFloat, isNaN, RegExp, Promise };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('js/txparse.js', 'utf8') + fs.readFileSync('js/xlsx.js', 'utf8') + '\nthis.parseTable=parseTable;this.readXlsx=readXlsx;', ctx);
const ok = (m) => console.log('ok  ' + m);
(async () => {
  const rd = (f) => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  for (const f of ['/tmp/groww_mf.xlsx', '/tmp/groww_stk.xlsx']) {
    if (!fs.existsSync(f)) { console.log('skip ' + f); continue; }
    const t = await ctx.readXlsx(rd(f)), r = ctx.parseTable(t);
    console.log(f, 'rows', r.rows.length, 'errors', JSON.stringify(r.errors), 'warn', JSON.stringify(r.warnings));
    assert(r.rows.length > 5);
  }
})().catch((e) => { console.error(e); process.exit(1); });
