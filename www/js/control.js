// Phone control ki seedhi commands (chat aur ball dono ke liye)
(function () {
  let pending = null;

  const NUMBERS = { ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5,
    one: 1, two: 2, three: 3, four: 4, five: 5 };
  const COUNT = /\s*\b(\d+|ek|do|teen|tin|char|chaar|paanch|panch|one|two|three|four|five)\s*(?:baar|bar|times|dafa)\b\s*/i;

  // "3 baar" alag nikalo, phir bachi hui command samjho
  function parse(text) {
    const m = text.match(COUNT);
    const times = m ? Math.min(Number(m[1]) || NUMBERS[m[1].toLowerCase()], 10) : 1;
    let rest = text.replace(COUNT, " ").replace(/\s+/g, " ").replace(/scro+l+/gi, "scroll").trim();
    const command = parseOne(rest);
    if (command) command.push(["down", "up", "back"].indexOf(command[0]) !== -1 ? times : 1);
    return command;
  }

  function parseOne(text) {
    const t = text.trim().replace(/[.!?]+$/, "");
    const low = t.toLowerCase();
    let m;
    if (/^(screen )?(dekho|dekh)( |$)|screen (par|pe) kya (dikh|dikhta)|^ye kya (dikh|hai screen)/.test(low)) return ["look", t];
    if (/^phone (on|control)$/.test(low)) return ["setup", ""];
    if (/^(go )?back( jao| karo)?$/.test(low)) return ["back", ""];
    if (/^(go )?home( jao| par jao| screen)?$/.test(low)) return ["home", ""];
    if (/^recent( apps)?( kholo| dikhao)?$/.test(low)) return ["recents", ""];
    if (/^notifications?( kholo| dikhao)?$/.test(low)) return ["notifications", ""];
    if (/^(neeche|niche|down)( ki taraf)? scroll( karo)?$|^scroll down$/.test(low)) return ["down", ""];
    if (/^(upar|uper|up)( ki taraf)? scroll( karo)?$|^scroll up$/.test(low)) return ["up", ""];
    if (/^screen (par|pe) kya (hai|he)$|^screen padho$/.test(low)) return ["screen", ""];
    if ((m = t.match(/^(?:open|kholo)\s+(.+)$/i) || t.match(/^(.+?)\s+(?:kholo|khol do|open karo)$/i))) return ["open", m[1]];
    if ((m = t.match(/^(?:tap|click)(?: on)?\s+(.+)$/i) || t.match(/^(.+?)\s+(?:par|pe)\s+(?:click|tap)(?: karo)?$/i) ||
      t.match(/^(.+?)\s+(?:dabao|daba do)$/i))) return ["tap", m[1]];
    if ((m = t.match(/^type\s+(.+)$/i) || t.match(/^(.+?)\s+(?:likho|type karo)$/i))) return ["type", m[1]];
    return null;
  }

  function run(command, confirmed) {
    return new Promise(function (resolve) {
      cordova.exec(resolve, function (error) { resolve(String(error)); },
        "AiraShell", command[0] === "look" ? "look" : "phone",
        command[0] === "look" ? [command[1]] : [command[0], command[1], confirmed]);
    });
  }

  async function repeat(command, confirmed) {
    let result = "";
    for (let i = 0; i < command[2]; i++) {
      if (i) await new Promise(function (r) { setTimeout(r, 800); });
      result = await run(command, confirmed);
      // Fail ya setup message aaye to ruk jao
      if (!/^(Scroll kiya|Back)\./.test(result)) break;
    }
    if (result === "CONFIRM") {
      pending = command;
      return "Ye '" + command[1] + "' wala action hai. Karun? 'haan' bolo.";
    }
    return command[2] > 1 && /^(Scroll kiya|Back)\./.test(result) ? result + " (" + command[2] + " baar)" : result;
  }

  // Command na ho to null, warna jawab ka promise
  function handle(text) {
    if (!window.cordova || !window.AiraShell) return null;
    let command = parse(text);
    let confirmed = false;
    if (pending && /^(haan|han|yes|ha)( karo)?[.!]?$/i.test(text.trim())) {
      command = pending;
      confirmed = true;
    }
    pending = null;
    if (command) return repeat(command, confirmed);
    // Phone wali baat ho par samajh na aaye, to model ko jhooth bolne mat do
    if (/\b(scro+l+|swipe|click|tap)\b/i.test(text) && /\b(karo|kar do|down|up)\b/i.test(text)) {
      return Promise.resolve("Ye command samajh nahi aayi, maine kuch nahi kiya. Aise bolo: 'neeche scroll karo 3 baar'.");
    }
    return null;
  }

  window.AiraControl = { handle: handle };
})();
