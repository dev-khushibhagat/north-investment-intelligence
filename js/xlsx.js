/*
 * A small reader for .xlsx files, so an order-history download can be uploaded as it is. An .xlsx is a zip of XML files.
 * It runs in the browser using its built-in decompression. Returns the biggest sheet as rows of text.
 */
async function inflateRaw(bytes) {
  const ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter();
  w.write(bytes);
  w.close();
  return new Uint8Array(await new Response(ds.readable).arrayBuffer());
}
async function unzip(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf), files = {};
  let e = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) == 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('This does not look like an Excel (.xlsx) file.');
  const n = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  const td = new TextDecoder();
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) != 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true),
      name = td.decode(u8.subarray(p + 46, p + 46 + nl));
    files[name] = { method, csize, off };
    p += 46 + nl + xl + cl;
  }
  const get = async (name) => {
    const f = files[name];
    if (!f) return null;
    const ln = dv.getUint16(f.off + 26, true), lx = dv.getUint16(f.off + 28, true), start = f.off + 30 + ln + lx, data = u8.subarray(start, start + f.csize);
    return td.decode(f.method == 0 ? data : await inflateRaw(data));
  };
  return { names: Object.keys(files), get };
}
const xmlText = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d)).replace(/&amp;/g, '&');
const colNum = (ref) => { let n = 0; for (const ch of ref.replace(/[0-9]/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
function sheetRows(xml, shared) {
  const rows = [];
  (xml.match(/<row\b[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g) || []).forEach((rx) => {
    const row = [];
    (rx.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []).forEach((cx) => {
      const attrs = /^<c\b([^>]*?)\/?>/.exec(cx)[1], ref = /\br="([A-Z]+\d+)"/.exec(attrs), t = /\bt="(\w+)"/.exec(attrs);
      const v = /<v>([\s\S]*?)<\/v>/.exec(cx), inl = /<is>([\s\S]*?)<\/is>/.exec(cx);
      let val = '';
      if (t && t[1] == 's' && v) val = shared[+v[1]] || '';
      else if (inl) val = xmlText((inl[1].match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map((x) => x.replace(/<[^>]+>/g, '')).join(''));
      else if (v) val = xmlText(v[1]);
      if (ref) row[colNum(ref[1])] = val;
    });
    rows.push(Array.from(row, (x) => (x == null ? '' : x)));
  });
  return rows;
}
async function readXlsx(buf) {
  const z = await unzip(buf), ss = await z.get('xl/sharedStrings.xml'),
    shared = ss ? (ss.match(/<si\b[\s\S]*?<\/si>/g) || []).map((si) => xmlText((si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map((x) => x.replace(/<[^>]+>/g, '')).join(''))) : [];
  let best = [];
  for (const name of z.names.filter((x) => /^xl\/worksheets\/sheet\d+\.xml$/.test(x))) {
    const rows = sheetRows(await z.get(name), shared);
    if (rows.length > best.length) best = rows;
  }
  if (!best.length) throw new Error('I could not find any rows in this Excel file.');
  return best;
}
