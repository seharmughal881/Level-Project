// Dependency-free PDF writer that places one JPEG per page. Used to turn scanned paper pages
// (JPEG files hosted by the source site) into a single downloadable PDF on the server.

interface Jpeg { data: Uint8Array; width: number; height: number; components: number }

/** Read width/height/components from the JPEG SOF marker. Throws when the data is not a baseline/progressive JPEG. */
export function jpegInfo(data: Uint8Array): Jpeg {
  if (data[0] !== 0xff || data[1] !== 0xd8) throw new Error("not a JPEG");
  let i = 2;
  while (i < data.length) {
    if (data[i] !== 0xff) { i++; continue; }
    const marker = data[i + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
    const len = (data[i + 2] << 8) | data[i + 3];
    if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
      const height = (data[i + 5] << 8) | data[i + 6];
      const width = (data[i + 7] << 8) | data[i + 8];
      const components = data[i + 9];
      return { data, width, height, components };
    }
    i += 2 + len;
  }
  throw new Error("JPEG has no frame header");
}

const enc = new TextEncoder();

/** Build a PDF where every JPEG becomes an A4 portrait page with the image fitted inside a small margin. */
export function jpegsToPdf(images: Jpeg[], meta: { title: string; author?: string }): Uint8Array {
  const objects: Uint8Array[] = []; // index+1 = object number
  const add = (parts: (string | Uint8Array)[]) => {
    const chunks = parts.map((p) => (typeof p === "string" ? enc.encode(p) : p));
    const total = chunks.reduce((n, c) => n + c.length, 0);
    const out = new Uint8Array(total);
    let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    objects.push(out);
    return objects.length;
  };

  const PAGE_W = 595.28, PAGE_H = 841.89, MARGIN = 18;
  const pageIds: number[] = [];
  const pagesId = images.length + images.length * 2 + 2; // computed after loop; placeholder fixed below
  const pageObjs: { img: number; content: number }[] = [];

  for (const im of images) {
    const img = add([
      `<< /Type /XObject /Subtype /Image /Width ${im.width} /Height ${im.height} /ColorSpace ${im.components === 1 ? "/DeviceGray" : im.components === 4 ? "/DeviceCMYK" : "/DeviceRGB"} /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.data.length} >>\nstream\n`,
      im.data,
      `\nendstream`,
    ]);
    const maxW = PAGE_W - 2 * MARGIN, maxH = PAGE_H - 2 * MARGIN;
    const scale = Math.min(maxW / im.width, maxH / im.height);
    const w = im.width * scale, h = im.height * scale;
    const x = (PAGE_W - w) / 2, y = (PAGE_H - h) / 2;
    const stream = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im0 Do Q`;
    const content = add([`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`]);
    pageObjs.push({ img, content });
  }
  // Pages tree then page objects (so page objects can reference the parent id)
  const pagesIdReal = objects.length + 1 + pageObjs.length; // pages object comes after all page objects
  for (const po of pageObjs) {
    pageIds.push(add([`<< /Type /Page /Parent ${pagesIdReal} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /XObject << /Im0 ${po.img} 0 R >> >> /Contents ${po.content} 0 R >>`]));
  }
  const pagesIdCheck = add([`<< /Type /Pages /Kids [${pageIds.map((n) => `${n} 0 R`).join(" ")}] /Count ${pageIds.length} >>`]);
  if (pagesIdCheck !== pagesIdReal || pagesId < 0) throw new Error("internal: object numbering");
  const catalog = add([`<< /Type /Catalog /Pages ${pagesIdReal} 0 R >>`]);
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => "\\" + c).replace(/[^\x20-\x7e]/g, "");
  const info = add([`<< /Title (${esc(meta.title)}) /Producer (PakTestPro) ${meta.author ? `/Author (${esc(meta.author)})` : ""} >>`]);

  // serialise
  const header = enc.encode("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
  const parts: Uint8Array[] = [header];
  const offsets: number[] = [];
  let pos = header.length;
  objects.forEach((obj, i) => {
    offsets.push(pos);
    const head = enc.encode(`${i + 1} 0 obj\n`);
    const tail = enc.encode(`\nendobj\n`);
    parts.push(head, obj, tail);
    pos += head.length + obj.length + tail.length;
  });
  const xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
  parts.push(enc.encode(xref));
  const total = parts.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of parts) { out.set(c, o); o += c.length; }
  return out;
}
