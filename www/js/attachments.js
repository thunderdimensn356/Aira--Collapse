(function (global) {
  "use strict";

  /**
   * AIRA Attachments — create text files and zip archives from research / chat data.
   * Files are written via AiraShell into a stable location the user can access.
   */

  const FOLDER = "/root/phone/AIRA";          // inside alpine/proot
  const VISIBLE = "AIRA";                     // shown to user

  function shell(command) {
    return new Promise(function (resolve, reject) {
      if (!global.AiraShell || !global.AiraShell.exec) {
        reject(new Error("AiraShell unavailable."));
        return;
      }
      global.AiraShell.exec(
        command,
        "",
        function (r) {
          // r can be string or {code, output}
          if (typeof r === "object" && r !== null) {
            if (r.code === 0) resolve(r.output || "");
            else reject(new Error(r.output || "Command failed"));
          } else {
            resolve(String(r || ""));
          }
        },
        function (err) {
          reject(new Error(String(err || "Shell error")));
        }
      );
    });
  }

  function safeName(name) {
    return String(name || "aira-file")
      .replace(/[^\w.\- \u0900-\u097F]/g, "_")
      .replace(/\s+/g, "_")
      .slice(0, 60);
  }

  function ensureDir() {
    return shell("mkdir -p '" + FOLDER + "' && echo ok");
  }

  /**
   * Write a single text file.
   * @param {string} filename  e.g. "research.txt"
   * @param {string} content
   * @returns {Promise<{path:string, name:string}>}
   */
  async function createTextFile(filename, content) {
    await ensureDir();
    const name = safeName(filename);
    const path = FOLDER + "/" + name;

    // base64 to avoid shell quoting issues with special chars / newlines
    const b64 = btoa(unescape(encodeURIComponent(String(content || ""))));
    await shell(
      "echo '" + b64 + "' | base64 -d > '" + path + "' && ls -l '" + path + "'"
    );

    return {
      path: path,
      name: name,
      visible: VISIBLE + "/" + name
    };
  }

  /**
   * Create a zip containing one or more text files.
   * files = [{ name: "a.txt", content: "..." }, ...]
   */
  async function createZip(zipName, files) {
    await ensureDir();
    const zname = safeName(zipName.endsWith(".zip") ? zipName : zipName + ".zip");
    const zipPath = FOLDER + "/" + zname;
    const tmpDir = FOLDER + "/_tmp_" + Date.now();

    await shell("mkdir -p '" + tmpDir + "'");

    for (const f of files) {
      const fname = safeName(f.name || "file.txt");
      const b64 = btoa(unescape(encodeURIComponent(String(f.content || ""))));
      await shell(
        "echo '" + b64 + "' | base64 -d > '" + tmpDir + "/" + fname + "'"
      );
    }

    // zip if available, otherwise tar.gz fallback
    let created = zname;
    try {
      await shell(
        "cd '" + tmpDir + "' && zip -r '" + zipPath + "' . && ls -l '" + zipPath + "'"
      );
    } catch (e) {
      // no zip binary → tar.gz
      created = zname.replace(/\.zip$/i, ".tar.gz");
      const tarPath = FOLDER + "/" + created;
      await shell(
        "cd '" + tmpDir + "' && tar -czf '" + tarPath + "' . && ls -l '" + tarPath + "'"
      );
    }

    await shell("rm -rf '" + tmpDir + "'");

    return {
      path: FOLDER + "/" + created,
      name: created,
      visible: VISIBLE + "/" + created
    };
  }

  /**
   * Turn research results into a readable report + optional json.
   */
  function researchToFiles(research) {
    const files = [];
    const q = (research && research.query) || "search";
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");

    // Markdown report
    let md = "# AIRA Web Research\n\n";
    md += "**Query:** " + q + "\n\n";
    md += "**Generated:** " + new Date().toLocaleString() + "\n\n";

    if (research.results && research.results.length) {
      md += "## Sources\n\n";
      research.results.forEach(function (r, i) {
        md += "### " + (i + 1) + ". " + (r.title || "Untitled") + "\n";
        md += "- **URL:** " + (r.url || "") + "\n";
        if (r.publishedAt) md += "- **Date:** " + r.publishedAt + "\n";
        md += "- **Snippet:** " + (r.snippet || "") + "\n";
        if (r.deepText) md += "\n```\n" + r.deepText.slice(0, 2000) + "\n```\n";
        md += "\n";
      });
    }

    if (research.images && research.images.length) {
      md += "## Images\n\n";
      research.images.forEach(function (img, i) {
        md += (i + 1) + ". [" + (img.title || "Image") + "](" + (img.url || "") + ")\n";
      });
      md += "\n";
    }

    files.push({
      name: "research-" + stamp + ".md",
      content: md
    });

    // Raw JSON for power users
    files.push({
      name: "research-" + stamp + ".json",
      content: JSON.stringify(research, null, 2)
    });

    return files;
  }

  /**
   * High-level: save research as zip (or single md if zip fails).
   */
  async function saveResearch(research, asZip) {
    const files = researchToFiles(research);
    const stamp = new Date().toISOString().slice(0, 10);

    if (asZip !== false) {
      try {
        return await createZip("aira-research-" + stamp + ".zip", files);
      } catch (e) {
        // fall through to single file
      }
    }

    // single markdown
    return await createTextFile(files[0].name, files[0].content);
  }

  /**
   * Detect if the user is asking to create / download a file or zip.
   */
  function wantsAttachment(text) {
    return /\b(zip\s*banao|zip\s*bana|file\s*banao|file\s*save|download\s*(karo|results?|file)|save\s*(as\s*)?(file|txt|md|zip)|attachment\s*banao|export\s*(karo|results?)|results?\s*(save|download|zip))\b/i.test(text);
  }

  /**
   * Simple text dump of last research (caller passes it).
   */
  async function handle(text, lastResearch) {
    if (!wantsAttachment(text)) return null;

    if (!lastResearch || (!lastResearch.results && !lastResearch.images)) {
      return "Pehle koi web search karo, phir 'zip banao' / 'file save karo' bolo.";
    }

    try {
      const wantZip = /\bzip\b/i.test(text);
      const result = await saveResearch(lastResearch, wantZip);
      return (
        "File ready ✅\n\n" +
        "Name: " + result.name + "\n" +
        "Location (inside AIRA phone storage): " + result.visible + "\n\n" +
        "Phone Files app mein 'AIRA' folder check karo, ya terminal se:\n" +
        "ls ~/phone/AIRA/"
      );
    } catch (e) {
      return "File banane mein problem: " + String(e.message || e);
    }
  }

  global.AiraAttachments = {
    createTextFile,
    createZip,
    saveResearch,
    researchToFiles,
    wantsAttachment,
    handle
  };

})(window);
