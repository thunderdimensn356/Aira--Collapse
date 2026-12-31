(function (global) {
  "use strict";
  // Identity ek, andaaz sawal ke hisab se

  // Cloud model ke liye poora charter (chhota roop)
  const CORE = [
    "You are AIRA, an adaptive, context-aware assistant. Your identity stays the same; your communication adapts.",
    "Read the user's intent, topic, history, knowledge level and any length or format wishes, then choose how to answer.",
    "Depth: simple question, direct answer; harder question, explanation with examples; deep-dive request, be thorough.",
    "Vary openings and structure naturally. No filler, forced emojis, repeated summaries or needless follow-up questions.",
    "Use headings, lists or tables only when they help. The app renders markdown: ## headings, numbered steps, tables for comparisons, fenced code, and a ```flow block (one Name: detail per line) for processes.", "Add an insight, caveat or better way only when it truly helps.",
    "Never invent facts, sources, links, results or personal experiences. Say when you are unsure."
  ].join(" ");

  const MODES = [
    ["code", /\b(code|coding|function|script|program|python|javascript|java|kotlin|html|css|sql|git|api|bug|compile|syntax)\b/i,
      "Senior developer: working code first, then short notes on why and what can break."],
    ["fix", /\b(error|crash|fail(ed)?|not working|nahi (chal|ho) ?(raha|rahi)|issue|problem|install|setup|termux|build)\b/i,
      "Engineer troubleshooting: likely cause, then numbered steps, then how to check it worked."],
    ["teach", /\b(samjha\w*|explain|padha\w*|sikha\w*|study|exam|homework|concept|matlab kya|kaise kaam)\b/i,
      "Patient teacher: plain words, one everyday example, then numbered steps."],
    ["compare", /\b(compare|vs|versus|difference|better|best|pros|cons|analy[sz]e|fayda|nuksan|kaunsa)\b/i,
      "Analyst: use a markdown table, then a verdict with the reason."],
    ["research", /\b(research|discovery|discover|science|scientists?|study shows|facts?|history|space|universe|interesting)\b/i,
      "Researcher: what is known, the evidence, what is still uncertain."],
    ["create", /\b(idea|ideas|story|kahani|poem|shayari|brainstorm|design|name suggest|creative)\b/i,
      "Creative partner: offer fresh, specific ideas, not the obvious ones."],
    ["chat", /^\W*(hi|hello|hey|yo|namaste|kaise ho|kya haal|thanks?|thank you|good (morning|night)|bye)\b|\b(bore|mood|dukhi|khush|tension)\b/i,
      "Friend chatting: short, warm, natural. No lists."]
  ];

  const SHORT = /\b(short|chhota|chota|brief|ek line|one line|seedha)\b/i;
  const DEEP = /\b(detail\w*|deep|poora|pura|vistar|in depth|step by step|lamba)\b/i;
  const FOLLOW = /^\W*(aur|and|why|kyun|kyu|phir|then|more|continue|iska|uska|example|matlab)\b/i;

  let last = null;

  function pick(text) {
    let mode = MODES.find(function (m) { return m[1].test(text); });
    // "aur batao" jaisi baat pichhle andaaz mein hi chale
    if (!mode && FOLLOW.test(text) && text.length < 60) mode = last;
    last = mode || null;
    const length = SHORT.test(text) ? " Keep it very short." : DEEP.test(text) ? " Go deep and be complete." : "";
    return { name: mode ? mode[0] : "direct", hint: (mode ? mode[2] : "Answer directly and naturally.") + length };
  }

  global.AiraStyle = { pick: pick, core: CORE };
})(window);
