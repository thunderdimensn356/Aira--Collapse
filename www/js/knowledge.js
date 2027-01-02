(function () {
  "use strict";
  // Jaankari wale sawal: pehle web (Wikipedia + search), phir jawab

  const ASK = /\b(who is|who was|what is|what are|what was|when (is|was|did)|where (is|was)|why (is|are|do|does|did)|how (does|do|is|are|did)|tell me about|explain|kaun (hai|tha|thi|the)|kya (hai|hota|hoti|tha)|kab (hua|hui|tha)|kahan (hai|tha)|kyu+n|kaise (hota|hoti|kaam)|ke (baare|bare) (mein|me)|(ko )?jaa?nt[ie] ho|batao)\b/i;
  // Apne baare mein, phone, ya banane wale kaam yahan nahi
  const SKIP = /\b(tum|tumhar\w*|aap|aira|you|your|mera|meri|mere|mujhe|my|me kya|battery|time|date|torch|volume|wifi|bluetooth|screen|app|write|likh\w*|story|kahani|poem|code|script|translate|joke|idea|memory|yaad|image|photo|video|file|zip|error|install)\b/i;
  const DIRECT = /\b(who is|who was|what is|what are|tell me about|kaun (hai|tha|thi|the)|kya (hai|hota|hoti)|ke (baare|bare) (mein|me)|jaa?nt[ie] ho)\b/i;
  const FILLER = /\b(who|what|when|where|why|how|is|are|was|were|does|do|did|tell|me|about|explain|the|a|an|please|kaun|kya|kab|kahan|kyu+n|kaise|hai|hain|ho|tha|thi|the|hota|hoti|hua|hui|kaam|karta|karti|ke|ki|ka|ko|baare|bare|mein|batao|bataiye|jaanti|janti|jante|jaante|tum|wali|wale|wala|vali|vale|vala|ye|yeh|wo|woh|do|plz)\b/gi;

  function wants(text) {
    // "tum stark ko janti ho" mein "tum" apne baare mein sawal nahi hai
    const t = String(text).replace(/\b(tum|aap|kya)\b(?=.*jaa?nt[ie] ho)/gi, " ").replace(/\bkya tum\b/gi, " ");
    return ASK.test(t) && !SKIP.test(t) && t.length < 160 && !/\d\s*[-+*\/x]\s*\d/.test(t) && subject(text).length > 1;
  }

  function subject(text) {
    return String(text).replace(/\btum\b|\baap\b/gi, " ").replace(FILLER, " ").replace(/[?!.,]+/g, " ").replace(/\s+/g, " ").trim();
  }

  async function json(params) {
    const url = "https://en.wikipedia.org/w/api.php?format=json&action=query&redirects=1&" + params;
    const r = await window.AiraResearch.native("fetchPage", [url]);
    if (r.status !== 200) throw new Error("HTTP " + r.status);
    return JSON.parse(r.body);
  }

  const pages = function (data) {
    return Object.values((data.query && data.query.pages) || {}).sort(function (a, b) { return (a.index || 0) - (b.index || 0); });
  };
  const link = function (title) { return "https://en.wikipedia.org/wiki/" + encodeURIComponent(title.replace(/ /g, "_")); };

  // { pages, others } = jaankari aur doosre matlab; null = kuch nahi mila
  function picks() {
    try { return JSON.parse(localStorage.getItem("airaPicks")) || {}; } catch (e) { return {}; }
  }
  function picked(name) { return picks()[name.toLowerCase()] || ""; }
  function choose(name, title) {
    const all = picks();
    all[name.toLowerCase()] = title;
    try { localStorage.setItem("airaPicks", JSON.stringify(all)); } catch (e) { /* jaruri nahi */ }
  }

  async function lookup(text, exactOnly) {
    const name = subject(text);
    const words = name.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(function (w) { return w.length > 2; });
    const search = "generator=search&gsrlimit=10&gsrsearch=" + encodeURIComponent(name);

    // Pehle kabhi chuna tha to wahi
    const saved = picked(name);
    if (saved && saved.toLowerCase() !== name.toLowerCase()) {
      const again = await lookup(saved + " ke baare mein batao", true);
      // Purani pasand na mile to normal search
      if (again) return again;
    }

    let others = [];
    if (!exactOnly && name.split(" ").length === 1) {
      const exact = pages(await json("prop=pageprops&titles=" + encodeURIComponent(name.charAt(0).toUpperCase() + name.slice(1))))[0];
      if (exact && exact.pageprops && "disambiguation" in exact.pageprops) {
        others = pages(await json(search + "&prop=description|pageprops")).filter(function (p) {
          return !(p.pageprops && "disambiguation" in p.pageprops) && p.title.toLowerCase().indexOf(name.toLowerCase()) !== -1;
        }).slice(0, 5).map(function (p) { return p.title; });
      }
    }

    const found = pages(await json(search.replace("gsrlimit=10", "gsrlimit=4") + "&prop=extracts|pageprops&exintro=1&explaintext=1&exlimit=max"))
      .filter(function (p) {
        const hay = (p.title + " " + (p.extract || "")).toLowerCase();
        // Galat article se achha hai kuch na dikhana
        return p.extract && !(p.pageprops && "disambiguation" in p.pageprops) &&
          words.filter(function (w) { return hay.indexOf(w) !== -1; }).length >= Math.ceil(words.length / 2);
      });
    if (!found.length) return null;
    // Kai matlab hon to pehla wala do, baaki button mein
    if (others.length) {
      found.sort(function (a, b) {
        const x = others.indexOf(a.title), y = others.indexOf(b.title);
        return (x < 0 ? 99 : x) - (y < 0 ? 99 : y);
      });
    }
    return { name: name, others: others.filter(function (t) { return t !== found[0].title; }).slice(0, 4),
      pages: found.slice(0, 3).map(function (p) { return { title: p.title, text: p.extract.trim(), url: link(p.title) }; }) };
  }

  // Poore vaakya tak kaato
  function short(text, limit) {
    if (text.length <= limit) return text;
    const cut = text.slice(0, limit);
    return cut.slice(0, cut.lastIndexOf(". ") + 1) || cut;
  }

  window.AiraKnow = { choose: choose, wants: wants, subject: subject, lookup: lookup, short: short, direct: function (t) { return DIRECT.test(t); } };
})();
