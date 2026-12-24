// Phone control ki seedhi commands (chat aur ball dono ke liye)
(function () {
  let pending = null;

  function parse(text) {
    const t = text.trim().replace(/[.!?]+$/, "");
    const low = t.toLowerCase();
    let m;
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
    if (!command) return null;
    return new Promise(function (resolve) {
      cordova.exec(function (result) {
        if (result === "CONFIRM") {
          pending = command;
          return resolve("Ye '" + command[1] + "' wala action hai. Karun? 'haan' bolo.");
        }
        resolve(result);
      }, function (error) { resolve(String(error)); }, "AiraShell", "phone", [command[0], command[1], confirmed]);
    });
  }

  window.AiraControl = { handle: handle };
})();
