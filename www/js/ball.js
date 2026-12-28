// Floating ball: suna hua sawal app wale Gemma ko do, jawab wapas ball par
document.addEventListener("deviceready", function () {
  if (!window.AiraShell || !window.AiraLiteRTLM) return;

  window.AiraShell.ballListen(function (said) {
    if (said === "__stop__") return window.AiraAgent.stop();
    let text = "";
    let cut = false;
    const show = function (value, done) {
      const agent = window.AiraAgent;
      // Plan ya bhejne ki haan chahiye to bolne ke baad mic khud khulega
      window.AiraShell.ballAnswer(value, done, done && ((!!agent && (agent.planning() || agent.waiting())) || !!(window.AiraLinks && window.AiraLinks.asking())));
    };
    const fail = function (error) {
      if (cut) return show(text + "…", true);
      show("Jawab nahi ban paaya: " + String(error), true);
    };

    const action = window.AiraControl && window.AiraControl.handle(said);
    if (action) return action.then(function (reply) { show(reply, true); });

    // Plugin wale sawal ka jawab files se, model naam bana deta hai
    if (/plug.?in/i.test(said)) {
      window.AiraShell.exec("plugin list", "", function (list) {
        const words = said.toLowerCase().split(/[^a-z0-9._-]+/);
        const name = list.output.split("\n").find(function (n) {
          return /^[\w.-]+$/.test(n) && words.indexOf(n.toLowerCase()) !== -1;
        });
        if (!name) return show(list.output.trim(), true);
        window.AiraShell.exec("plugin info " + name, "", function (info) {
          show(info.output.trim(), true);
        }, fail);
      }, fail);
      return;
    }

    window.AiraApi.enabled().then(function (on) {
      if (!on) return local();
      window.AiraApi.chat([{ role: "user", content: "Reply in short English only (2-3 lines), never Hindi. Agar ye phone par kaam karne ko kehta hai to sirf [[KAAM]] likho. " + said }])
        .then(function (result) {
          if (result.text.indexOf("[[KAAM]]") === -1) return show(result.text, true);
          window.AiraAgent.run(said).then(function (reply) { show(reply, true); }, fail);
        }, fail);
    });

    function local() {
    window.AiraLiteRTLM.initialize(function () {
      window.AiraLiteRTLM.sendMessage("Reply in short English only (2-3 lines). " + said, function (chunk) {
        if (!chunk) return show(text.trim() || "Koi jawab nahi mila.", true);
        text += chunk;
        show(text, false);
        // Chhota model kabhi baat dohrata rehta hai, isliye limit
        if (!cut && text.length > 500) {
          cut = true;
          window.AiraLiteRTLM.cancelGeneration();
        }
      }, fail);
    }, fail);
    }
  });
}, false);
