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

  function renderSources(responseTarget, results) {
    if (!Array.isArray(results) || !results.length) return;

    const row = responseTarget.closest(".ai-message");
    if (!row) return;

    const section = document.createElement("section");
    section.className = "aira-sources";
    section.style.marginTop = "12px";
    section.style.fontSize = "12px";

    const heading = document.createElement("strong");
    heading.textContent = "SOURCES";
    heading.style.display = "block";
    heading.style.marginBottom = "6px";

    section.appendChild(heading);

    results.slice(0, 3).forEach((result, index) => {
      const url = safeURL(result.url);
      if (!url) return;

      const item = document.createElement("div");
      item.style.marginBottom = "7px";

      const link = document.createElement("a");
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = (index + 1) + ". " +
        String(result.title || url.hostname);

      link.style.color = "#333";
      link.style.textDecoration = "underline";
      link.style.overflowWrap = "anywhere";

      const domain = document.createElement("div");
      domain.textContent = url.hostname;
      domain.style.color = "#999";
      domain.style.fontSize = "10px";

      item.append(link, domain);
      section.appendChild(item);
    });

    if (section.children.length > 1) {
      row.appendChild(section);
    }
  }

  /**
   * Render image results in the chat (with real links).
   * Tries to load a small thumbnail; falls back to link if image fails.
   */
  function renderImages(responseTarget, images) {
    if (!Array.isArray(images) || !images.length) return;

    const row = responseTarget.closest(".ai-message");
    if (!row) return;

    const section = document.createElement("section");
    section.className = "aira-images";
    section.style.marginTop = "12px";
    section.style.fontSize = "12px";

    const heading = document.createElement("strong");
    heading.textContent = "IMAGES";
    heading.style.display = "block";
    heading.style.marginBottom = "8px";
    section.appendChild(heading);

    const grid = document.createElement("div");
    grid.style.display = "flex";
    grid.style.flexWrap = "wrap";
    grid.style.gap = "8px";

    images.slice(0, 4).forEach((img, index) => {
      const url = safeURL(img.url || img.thumbnail);
      if (!url) return;

      const card = document.createElement("div");
      card.style.width = "120px";
      card.style.flex = "0 0 120px";
      card.style.border = "1px solid #ddd";
      card.style.borderRadius = "6px";
      card.style.overflow = "hidden";
      card.style.background = "#fafafa";

      const link = document.createElement("a");
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.style.display = "block";
      link.style.textDecoration = "none";
      link.style.color = "#333";

      const thumb = document.createElement("img");
      thumb.alt = String(img.title || "Image " + (index + 1));
      thumb.style.width = "100%";
      thumb.style.height = "90px";
      thumb.style.objectFit = "cover";
      thumb.style.display = "block";
      thumb.style.background = "#eee";
      // Prefer thumbnail if present, otherwise full URL
      thumb.src = (img.thumbnail && safeURL(img.thumbnail)) ? img.thumbnail : url.href;
      thumb.onerror = function () {
        this.style.display = "none";
        const fallback = document.createElement("div");
        fallback.textContent = "🔗 Open";
        fallback.style.padding = "30px 8px";
        fallback.style.textAlign = "center";
        fallback.style.color = "#666";
        fallback.style.fontSize = "11px";
        this.parentNode.insertBefore(fallback, this);
      };

      const caption = document.createElement("div");
      caption.textContent = String(img.title || url.hostname).slice(0, 40);
      caption.style.padding = "4px 6px";
      caption.style.fontSize = "10px";
      caption.style.lineHeight = "1.3";
      caption.style.overflow = "hidden";
      caption.style.textOverflow = "ellipsis";
      caption.style.whiteSpace = "nowrap";

      link.append(thumb, caption);
      card.appendChild(link);
      grid.appendChild(card);
    });

    if (grid.children.length) {
      section.appendChild(grid);
      row.appendChild(section);
    }
  }

  const api = {
    version: "2.0.0",
    createStream,
    createActivity,
    renderMarkdown,
    renderSources,
    renderImages
  };

  global.AiraFormatter = api;

})(window);
