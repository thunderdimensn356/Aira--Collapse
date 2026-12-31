(function (global) {
  "use strict";
  // Files aur ZIP: bina kisi shell / zip tool ke, seedha Downloads/AIRA mein

  const TYPES = { txt: "text/plain", md: "text/markdown", html: "text/html", css: "text/css", js: "text/javascript",
    json: "application/json", csv: "text/csv", py: "text/x-python", sh: "text/x-sh", xml: "text/xml", zip: "application/zip",
    jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
  const utf8 = function (s) { return new TextEncoder().encode(String(s)); };

  function toBase64(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    return btoa(s);
  }
  const fromBase64 = function (b) { return Uint8Array.from(atob(b), function (c) { return c.charCodeAt(0); }); };

  const CRC = Array.from({ length: 256 }, function (_, n) {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  // Standard ZIP (store mode), UTF-8 naam
  function makeZip(files) {
    const parts = [], central = [];
    let offset = 0;
    const record = function (fields, tail) {
      const size = fields.reduce(function (n, f) { return n + f[0]; }, 0);
      const view = new DataView(new ArrayBuffer(size));
      let at = 0;
      fields.forEach(function (f) { f[0] === 2 ? view.setUint16(at, f[1], true) : view.setUint32(at, f[1], true); at += f[0]; });
      const out = new Uint8Array(size + tail.length);
      out.set(new Uint8Array(view.buffer));
      out.set(tail, size);
      return out;
    };
    const d = new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    files.forEach(function (f) {
      const name = utf8(f.name), data = f.bytes || utf8(f.content || ""), crc = crc32(data);
      const common = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, date], [4, crc], [4, data.length], [4, data.length], [2, name.length], [2, 0]];
      const local = record([[4, 0x04034b50]].concat(common), name);
      central.push(record([[4, 0x02014b50], [2, 20]].concat(common, [[2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), name));
      parts.push(local, data);
      offset += local.length + data.length;
    });
    const size = central.reduce(function (n, c) { return n + c.length; }, 0);
    const end = record([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, offset], [2, 0]], new Uint8Array(0));
    const all = parts.concat(central, [end]);
    const out = new Uint8Array(all.reduce(function (n, p) { return n + p.length; }, 0));
    let at = 0;
    all.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }

  async function save(name, bytes) {
    const mime = TYPES[name.split(".").pop().toLowerCase()] || "application/octet-stream";
    const file = await global.AiraResearch.native("saveFile", [name, toBase64(bytes), mime]);
    file.mime = mime;
    return file;
  }

  function report(data) {
    let md = "# AIRA Web Research\n\nQuery: " + data.query + "\nDate: " + new Date().toLocaleString() + "\n";
    if (data.answer) md += "\n## Jawab\n\n" + data.answer + "\n";
    if (data.results.length) {
      md += "\n## Sources\n\n" + data.results.map(function (r, i) {
        return (i + 1) + ". " + r.title + "\n   " + r.url + "\n   " + (r.snippet || "");
      }).join("\n\n") + "\n";
    }
    if (data.images.length) {
      md += "\n## Images\n\n" + data.images.map(function (p, i) {
        return (i + 1) + ". " + p.title + "\n   Image: " + p.url + "\n   Page: " + p.page;
      }).join("\n\n") + "\n";
    }
    return md;
  }

  async function researchZip(data) {
    const files = [{ name: "report.md", content: report(data) }, { name: "data.json", content: JSON.stringify(data, null, 2) }];
    let failed = 0;
    const got = await Promise.all(data.images.map(async function (p, i) {
      for (const url of [p.url, p.thumbnail]) {
        try {
          const r = await global.AiraResearch.native("fetchImage", [url.replace(/^http:/i, "https:")]);
          const ext = { "image/png": "png", "image/webp": "webp", "image/gif": "gif" }[r.contentType] || "jpg";
          return { name: "images/" + (i + 1) + "." + ext, bytes: fromBase64(r.base64) };
        } catch (e) { /* thumbnail try karo */ }
      }
      failed++;
      return null;
    }));
    const file = await save("aira-" + Date.now() + ".zip", makeZip(files.concat(got.filter(Boolean))));
    file.note = (data.images.length - failed) + " images" + (failed ? ", " + failed + " download nahi hui" : "");
    return file;
  }

  // Sirf saaf command par; "zip file kaise banate hain" jaise sawal par nahi
  const MAKE = /\b(bana\s?(o|do|kar|ke)?\w*|save|download|export|de\s?do|do|create|make)\b/i;
  const KIND = /\b(zip|file|attachment|txt|md|html|csv|json|py|js|css|sh|xml)\b/i;
  const NAMED = /[\w\-\u0900-\u097F]+\.(txt|md|html|css|js|json|csv|py|sh|xml|zip)\b/i;
  const QUESTION = /\b(how|kaise|kya|why|kyun)\b|\?\s*$/i;

  function parse(text) {
    // "file banao notes.txt: andar ka text"
    const direct = text.match(/^[^:\n]*?([\w\-\u0900-\u097F]+\.(?:txt|md|html|css|js|json|csv|py|sh|xml))[^:\n]*:[ \t]*\n?([\s\S]+)$/i);
    if (direct && MAKE.test(text.slice(0, direct.index + direct[0].indexOf(":")))) return { name: direct[1], content: direct[2] };
    if (text.length > 100 || QUESTION.test(text) || !MAKE.test(text) || !(KIND.test(text) || NAMED.test(text))) return null;
    const named = text.match(NAMED);
    const kind = (text.match(KIND) || [""])[0].toLowerCase();
    return { name: named ? named[0] : "", kind: kind === "file" || kind === "attachment" ? "" : kind };
  }

  function wantsAttachment(text) { return parse(text) !== null; }

  async function handle(text, context) {
    const ask = parse(text);
    if (!ask) return null;
    const research = context.research, answer = context.answer || "";
    if (ask.content !== undefined) return save(ask.name, utf8(ask.content));
    if (ask.kind === "zip" || /\.zip$/i.test(ask.name)) {
      if (research) return researchZip(research);
      if (!answer) throw new Error("Pehle kuch search karo ya sawal poochho, phir 'zip banao' bolo.");
      return save(ask.name || "aira-" + Date.now() + ".zip", makeZip([{ name: "answer.md", content: answer }]));
    }
    const code = answer.match(/```[\w+-]*\n([\s\S]*?)```/);
    const ext = (ask.name ? ask.name.split(".").pop() : ask.kind || "md").toLowerCase();
    let content = code && ext !== "md" && ext !== "txt" ? code[1] : answer;
    if (!content && research) content = report(research);
    if (!content) throw new Error("Save karne ke liye abhi kuch nahi hai. Pehle sawal poochho ya likho: file banao notes.txt: aapka text");
    return save(ask.name || "aira-" + Date.now() + "." + ext, utf8(content));
  }

  global.AiraAttachments = { wantsAttachment: wantsAttachment, handle: handle, makeZip: makeZip };
})(window);
