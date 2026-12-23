// Floating ball: suna hua sawal app wale Gemma ko do, jawab wapas ball par
document.addEventListener("deviceready", function () {
  if (!window.AiraShell || !window.AiraLiteRTLM) return;

  window.AiraShell.ballListen(function (said) {
    let text = "";
    let cut = false;
    const show = function (value, done) {
      window.AiraShell.ballAnswer(value, done);
    };
    const fail = function (error) {
      if (cut) return show(text + "…", true);
      show("Jawab nahi ban paaya: " + String(error), true);
    };

    window.AiraLiteRTLM.initialize(function () {
      window.AiraLiteRTLM.sendMessage("Chhota jawab do (2-3 line). " + said, function (chunk) {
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
  });
}, false);
