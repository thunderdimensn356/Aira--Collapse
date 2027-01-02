(function (global) {
  "use strict";

  const VERSION = "1.0.0";

  function safeURL(value) {
    try {
      const url = new URL(value);
      if (url.protocol !== "https:" && url.protocol !== "http:") {
        return null;
      }
      return url;
    } catch (_) {
      return null;
    }
  }

  function appendInline(parent, text) {
    const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\))/g;
    let last = 0;
    let match;

    while ((match = pattern.exec(text)) !== null) {
      if (match.index > last) {
        parent.appendChild(
          document.createTextNode(text.slice(last, match.index))
        );
      }

      const token = match[0];
      let element;

      if (token.startsWith("**")) {
        element = document.createElement("strong");
        element.textContent = token.slice(2, -2);
      } else if (token.startsWith("*")) {
        element = document.createElement("em");
        element.textContent = token.slice(1, -1);
      } else if (token.startsWith("`")) {
        element = document.createElement("code");
        element.textContent = token.slice(1, -1);
      } else {
        const url = safeURL(match[3]);

        if (url) {
          element = document.createElement("a");
          element.textContent = match[2];
          element.href = url.href;
          element.target = "_blank";
          element.rel = "noopener noreferrer";
        } else {
          element = document.createTextNode(token);
        }
      }

      parent.appendChild(element);
      last = pattern.lastIndex;
    }

    if (last < text.length) {
      parent.appendChild(
        document.createTextNode(text.slice(last))
      );
    }
  }

  function node(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) appendInline(n, text);
    return n;
  }

  const cells = function (line) {
    return line.trim().replace(/^\||\|$/g, "").split("|").map(function (c) { return c.trim(); });
  };

  // Process: ek ke neeche ek jude hue dabbe. "Naam: kaam" do line ban jata hai
  function flow(steps) {
    const box = node("div", "sig-flow");
    steps.forEach(function (step) {
      const parts = step.match(/^([^:|]{2,40})\s*[:|]\s*(.+)$/);
      const item = node("div", "sig-step");
      item.appendChild(node("b", "", parts ? parts[1] : step));
      if (parts) item.appendChild(node("span", "", parts[2]));
      box.appendChild(item);
    });
    return box;
  }

  function codeCard(language, code) {
    const card = node("div", "sig-code");
    const bar = node("div", "sig-code-bar");
    const label = document.createElement("span");
    label.textContent = language || "code";
    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = "Copy";
    copy.onclick = function () {
      const done = function () { copy.textContent = "Copied ✓"; setTimeout(function () { copy.textContent = "Copy"; }, 1500); };
      const old = function () {
        const area = document.createElement("textarea");
        area.value = code;
        document.body.appendChild(area);
        area.select();
        if (document.execCommand("copy")) done();
        area.remove();
      };
      if (navigator.clipboard) navigator.clipboard.writeText(code).then(done, old);
      else old();
    };
    bar.append(label, copy);
    const pre = document.createElement("pre");
    const inner = document.createElement("code");
    inner.textContent = code;
    pre.appendChild(inner);
    card.append(bar, pre);
    return card;
  }

  // AIRA Signal: har jawab ek green signal line par chalta hai
  function renderMarkdown(target, source) {
    source = String(source || "").replace(/^\s*(assistant|aira)\s*:\s*/i, "");
    // Line ke beech wala ``` alag line par lao, warna box ulta ban jata hai
    const lines = source.replace(/\r/g, "").replace(/([^\n` \t])[ \t]*```/g, "$1\n```").split("\n");
    target.replaceChildren();
    target.airaSource = String(source || "");
    const root = node("div", "sig");
    let i = 0, section = 0;

    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim() || /^\s*([-*_])\1{2,}\s*$|^\s*[-*•]\s*$/.test(line)) { i++; continue; }

      const fence = line.trim().match(/^```[ \t]*([\w+-]*)[ \t]*(.*)$/);
      if (fence) {
        // ``` wali line par likhi command bhi box mein aaye
        const code = fence[2] ? [fence[2].replace(/`+$/, "")] : [];
        i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i++]);
        i++;
        root.appendChild(fence[1] === "flow"
          ? flow(code.map(function (c) { return c.replace(/^[\s↓→>-]+/, "").trim(); }).filter(Boolean))
          : codeCard(fence[1], code.join("\n")));
        continue;
      }

      // Table
      if (line.indexOf("|") !== -1 && /^\s*\|?[\s:|-]*-{2,}[\s:|-]*$/.test(lines[i + 1] || "")) {
        const head = cells(line);
        const wrap = node("div", "sig-table");
        const table = document.createElement("table");
        const row = function (values, tag) {
          const tr = document.createElement("tr");
          head.forEach(function (_, n) { tr.appendChild(node(tag, "", values[n] || "")); });
          table.appendChild(tr);
        };
        row(head, "th");
        i += 2;
        while (i < lines.length && lines[i].indexOf("|") !== -1) row(cells(lines[i++]), "td");
        wrap.appendChild(table);
        root.appendChild(wrap);
        continue;
      }

      const single = line.trim().match(/^`([^`]+)`$/) || line.trim().match(/^\$\s+(.+)$/);
      if (single) {
        root.appendChild(codeCard("command", single[1]));
        i++;
        continue;
      }

      const heading = line.match(/^(#{1,4})\s+(.+)$/);
      if (heading) {
        const h = node("h3", "sig-head", heading[2].replace(/^\d+[.)]\s*/, "").replace(/\*\*/g, ""));
        h.dataset.n = ++section;
        root.appendChild(h);
        i++;
        continue;
      }

      if (/^>\s?/.test(line)) {
        root.appendChild(node("blockquote", "sig-note", line.replace(/^>\s?/, "")));
        i++;
        continue;
      }

      const bullet = /^\s*[-*•]\s+/, numbered = /^\s*(\d+)[.)]\s+/;
      const kind = bullet.test(line) ? bullet : numbered.test(line) ? numbered : null;
      if (kind) {
        const list = node(kind === bullet ? "ul" : "ol", kind === bullet ? "sig-dots" : "sig-steps");
        let n = kind === numbered ? Number(line.match(numbered)[1]) : 0;
        while (i < lines.length && kind.test(lines[i])) {
          const item = node("li", "", lines[i++].replace(kind, ""));
          if (kind === numbered) item.dataset.n = n++;
          list.appendChild(item);
        }
        root.appendChild(list);
        continue;
      }

      root.appendChild(node("p", "", line));
      i++;
    }

    // Lambe jawab ki pehli baat "core" card mein
    const first = root.firstElementChild;
    if (first && first.tagName === "P" && root.children.length > 2) first.className = "sig-core";
    target.appendChild(root);
  }

  function createStream(target) {
    let finished = false;
    let raw = "";
    let timer = null;
    const draw = function () {
      clearTimeout(timer);
      timer = null;
      renderMarkdown(target, raw);
    };

    return {
      append(chunk) {
        if (finished) return;
        raw += String(chunk);
        // Har shabd par nahi, thodi-thodi der mein (phone garam na ho)
        if (!timer) timer = setTimeout(draw, 120);
      },

      finish() {
        if (finished) return;
        finished = true;
        draw();
      },

      cancel() {
        finished = true;
        clearTimeout(timer);
      }
    };
  }

  function createActivity(typingRow) {
    const log = document.createElement("div");

    log.className = "aira-activity-log";
    log.style.fontSize = "11px";
    log.style.lineHeight = "1.7";
    log.style.color = "#777";
    log.style.whiteSpace = "pre-wrap";

    typingRow.appendChild(log);

    const stages = {
      searching: "searching",
      received: "results received",
      analyzing: "analyzing sources",
      generating: "generating response",
      completed: "completed"
    };

    return {
      setStage(stage, detail) {
        const name = stages[stage];
        if (!name) return;

        const line = document.createElement("div");
        line.textContent = "aira> " + name +
          (detail ? ": " + String(detail) : "");

        log.appendChild(line);

        typingRow.scrollIntoView({
          block: "nearest",
          behavior: "smooth"
        });
      }
    };
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  function host(url) {
    try { return new URL(url).hostname.replace(/^www\./, ""); } catch (_) { return ""; }
  }

  function openLink(url) {
    if (window.AiraWeb && window.AiraWeb.openUrl) window.AiraWeb.openUrl(url, function () {}, function (e) { alert(String(e)); });
    else window.open(url, "_blank");
  }

  // Har web link phone ke browser mein khule, warna app ka page hi badal jata hai
  document.addEventListener("click", function (event) {
    const a = event.target.closest && event.target.closest("a[href^='http']");
    if (!a) return;
    event.preventDefault();
    openLink(a.getAttribute("href"));
  });

  function linkTo(url, text, cls) {
    const a = el("a", cls, text);
    a.href = url;
    return a;
  }

  function viewer(img, src) {
    const box = el("div", "aira-viewer");
    const big = el("img");
    big.src = src;
    big.onload = function () {
      // Asli badi image aa jaye to use dikhao
      const full = new Image();
      full.referrerPolicy = "no-referrer";
      full.onload = function () { big.src = full.src; };
      full.src = img.url;
      big.onload = null;
    };
    const bar = el("div", "aira-viewer-bar");
    const close = el("button", "", "Band karo");
    close.type = "button";
    close.onclick = function () { box.remove(); };
    bar.append(linkTo(img.page, "Source: " + host(img.page)), linkTo(img.url, "Original image"), close);
    box.append(big, el("p", "", img.title), bar);
    document.body.appendChild(box);
  }

  // Thumbnail na khule to native se lao; wo bhi fail ho to card hata do
  function renderImages(responseTarget, images, spare) {
    const row = responseTarget.closest(".ai-message");
    if (!row || !images || !images.length) return;
    row.airaData = Object.assign(row.airaData || {}, { images: images });
    const grid = el("div", "aira-images" + (images.length === 1 ? " one" : ""));
    const extra = (spare || []).slice();

    images.forEach(function add(img, at, list, old) {
      const src = safeURL(img.thumbnail || img.url);
      if (!src) return;
      const card = el("figure");
      const thumb = el("img");
      let step = 0;
      thumb.alt = img.title;
      thumb.referrerPolicy = "no-referrer";
      const failed = function (why) {
        const next = extra.shift();
        if (next) {
          // History mein bhi wahi photo rahe jo dikhi
          row.airaData.images = row.airaData.images.map(function (i) { return i === img ? next : i; });
          return add(next, at, list, card);
        }
        const note = el("div", "aira-noimg", "Photo load nahi hui" + (why ? " (" + why + ")" : ""));
        thumb.replaceWith(note);
        note.onclick = function () { openLink(img.url); };
      };
      thumb.onerror = function () {
        step++;
        if (step === 1 && window.AiraWeb && window.AiraWeb.fetchImage) {
          return window.AiraWeb.fetchImage(src.href.replace(/^http:/, "https:"),
            function (r) { thumb.src = "data:" + r.contentType + ";base64," + r.base64; },
            function (e) { if (img.url !== src.href) { step = 2; thumb.src = img.url; } else failed(String(e)); });
        }
        if (step === 2 && img.url !== src.href) { thumb.src = img.url; return; }
        failed("");
      };
      thumb.src = src.href;
      thumb.onclick = function () { viewer(img, thumb.src); };
      const caption = el("figcaption");
      caption.append(el("span", "", img.title), linkTo(img.page, host(img.page)));
      card.append(thumb, caption);
      if (old) old.replaceWith(card);
      else grid.appendChild(card);
    });
    row.appendChild(grid);
  }

  function renderLinks(responseTarget, results, limit) {
    const row = responseTarget.closest(".ai-message");
    if (!row || !results || !results.length) return;
    row.airaData = Object.assign(row.airaData || {}, {
      results: results.slice(0, limit || 4).map(function (r) { return { title: r.title, url: r.url }; })
    });
    const section = el("section", "aira-sources");
    results.slice(0, limit || 4).forEach(function (r, i) {
      const item = el("div");
      item.append(linkTo(r.url, (i + 1) + ". " + (r.title || host(r.url))), el("small", "", host(r.url)));
      const read = el("button", "", "Padho");
      read.type = "button";
      read.onclick = function () {
        const input = document.getElementById("chat-input");
        input.value = "padho " + r.url;
        document.getElementById("send-btn").click();
      };
      item.appendChild(read);
      section.appendChild(item);
    });
    row.appendChild(section);
  }

  function renderActions(responseTarget, actions) {
    const row = responseTarget.closest(".ai-message");
    if (!row) return;
    const bar = el("div", "aira-actions");
    actions.forEach(function (a) {
      const button = el("button", "", a[0]);
      button.type = "button";
      button.onclick = a[1];
      bar.appendChild(button);
    });
    row.appendChild(bar);
  }

  const api = {
    version: "2.0.0",
    createStream,
    createActivity,
    renderMarkdown,
    renderSources: renderLinks,
    renderImages,
    renderActions,
    openLink
  };

  global.AiraFormatter = api;

})(window);
