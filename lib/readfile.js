// Turns a resume file into lines of text (a tab marks a wide gap, such as before a right-aligned date) plus its links.
export async function readResume(file) {
  const buf = await file.arrayBuffer();
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) return readPdf(buf);
  if (name.endsWith(".docx")) return readDocx(buf);
  throw new Error("Please choose a PDF or a Word .docx file.");
}

export async function readPdf(buf, pdfjs) {
  if (!pdfjs) {
    pdfjs = await import("../vendor/pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdf.worker.min.mjs", import.meta.url).href;
  }
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
  const lines = [], links = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const { items } = await page.getTextContent();
    const rows = [];
    for (const it of items) {
      if (!it.str) continue;
      const size = Math.hypot(it.transform[2], it.transform[3]) || 10, x = it.transform[4], y = it.transform[5];
      let row = rows.find((r) => Math.abs(r.y - y) < Math.max(2, size * 0.35));
      if (!row) rows.push((row = { y, parts: [] }));
      if (it.str.trim()) row.parts.push({ x, end: x + it.width, size, s: it.str });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) {
      r.parts.sort((a, b) => a.x - b.x);
      let s = "", end = null;
      for (const p of r.parts) {
        const gap = end === null ? 0 : p.x - end;
        if (end !== null) s += gap > p.size * 2.2 ? "\t" : gap > p.size * 0.12 && !/\s$/.test(s) && !/^\s/.test(p.s) ? " " : "";
        s += p.s;
        end = p.end;
      }
      if (s.trim()) lines.push(clean(s));
    }
    for (const a of await page.getAnnotations()) if (a.url) links.push(a.url);
  }
  return { lines, links };
}

const clean = (s) => s.normalize("NFKC").replace(/[^\S\t]+/g, " ").trim();

// A .docx is a zip file: find the parts we need and unpack them with the browser's own decompressor.
async function unzip(buf, wanted) {
  const v = new DataView(buf), u8 = new Uint8Array(buf), out = {};
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("This Word file could not be read.");
  let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)), at = v.getUint32(p + 42, true);
    if (wanted.includes(name)) {
      const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
      const raw = new Blob([u8.subarray(start, start + size)]);
      out[name] = method ? await new Response(raw.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text() : await raw.text();
    }
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}

const unescapeXml = (s) => s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi, (m, c) =>
  ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" })[c] ?? String.fromCodePoint(c[1].toLowerCase() === "x" ? parseInt(c.slice(2), 16) : +c.slice(1)));

export async function readDocx(buf) {
  const z = await unzip(buf, ["word/document.xml", "word/_rels/document.xml.rels"]);
  const xml = z["word/document.xml"];
  if (!xml) throw new Error("This Word file could not be read.");
  const lines = [];
  for (const [para] of xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)) {
    let s = "";
    for (const m of para.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:(?:br|cr)\b[^>]*\/>/g)) s += m[1] !== undefined ? unescapeXml(m[1]) : m[0].startsWith("<w:tab") ? "\t" : "\n";
    for (const l of s.split("\n")) if (l.trim()) lines.push(clean(l));
  }
  const links = [...(z["word/_rels/document.xml.rels"] || "").matchAll(/Target="((?:https?|mailto):[^"]+)"/g)].map((m) => unescapeXml(m[1]));
  return { lines, links };
}
