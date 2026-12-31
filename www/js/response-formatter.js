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

  function renderMarkdown(target, source) {
    const lines = String(source || "").replace(/\r/g, "").split("\n");
    target.replaceChildren();

    let index = 0;

    while (index < lines.length) {
      const line = lines[index];

      if (!line.trim()) {
        index++;
        continue;
      }

      if (line.trim().startsWith("```")) {
        index++;
        const code = [];

        while (index < lines.length && !lines[index].trim().startsWith("```")) {
          code.push(lines[index++]);
        }

        if (index < lines.length) index++;

        const pre = document.createElement("pre");
        const codeElement = document.createElement("code");

        codeElement.textContent = code.join("\n");
        pre.appendChild(codeElement);

        pre.style.whiteSpace = "pre-wrap";
        pre.style.overflowWrap = "anywhere";
        pre.style.padding = "10px";
        pre.style.background = "#f1f1f1";
        pre.style.borderRadius = "6px";

        target.appendChild(pre);
        continue;
      }

      const heading = line.match(/^(#{1,3})\s+(.+)$/);

      if (heading) {
        const element = document.createElement(
          "h" + heading[1].length
        );

        appendInline(element, heading[2]);
        element.style.margin = "10px 0 4px";
        target.appendChild(element);
        index++;
        continue;
      }

      if (/^>\s?/.test(line)) {
        const quote = document.createElement("blockquote");
        appendInline(quote, line.replace(/^>\s?/, ""));
        quote.style.borderLeft = "3px solid #aaa";
        quote.style.paddingLeft = "10px";
        quote.style.margin = "6px 0";
        target.appendChild(quote);
        index++;
        continue;
      }

      if (/^\s*[-*]\s+/.test(line)) {
        const list = document.createElement("ul");

        while (index < lines.length && /^\s*[-*]\s+/.test(lines[index])) {
          const item = document.createElement("li");
          appendInline(item, lines[index].replace(/^\s*[-*]\s+/, ""));
          list.appendChild(item);
          index++;
        }

        target.appendChild(list);
        continue;
      }

      if (/^\s*\d+\.\s+/.test(line)) {
        const list = document.createElement("ol");

        while (index < lines.length && /^\s*\d+\.\s+/.test(lines[index])) {
          const item = document.createElement("li");
          appendInline(item, lines[index].replace(/^\s*\d+\.\s+/, ""));
          list.appendChild(item);
          index++;
        }

        target.appendChild(list);
        continue;
      }

      const paragraph = document.createElement("p");
      appendInline(paragraph, line);
      paragraph.style.margin = "4px 0";
      target.appendChild(paragraph);
      index++;
    }
  }

  function createStream(target) {
    let finished = false;

    return {
      append(chunk) {
        if (finished) return;

        target.appendChild(
          document.createTextNode(String(chunk))
        );
      },

      finish() {
        if (finished) return;
        finished = true;

        renderMarkdown(target, target.textContent);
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
