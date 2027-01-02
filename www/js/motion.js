(function () {
  "use strict";
  // AIRA Motion: FLUX ki photos + phone par zoom, pan aur transition = video
  const SHOTS = ["wide establishing shot", "medium shot, slightly different angle", "close up shot with rich detail", "dramatic final shot, golden light"];
  const SIZES = { square: [720, 720], tall: [720, 1280], wide: [1280, 720] };
  const HOLD = 3000, FADE = 700;
  const TYPES = [["video/mp4;codecs=avc1", "mp4"], ["video/webm;codecs=vp9", "webm"], ["video/webm;codecs=vp8", "webm"], ["video/webm", "webm"]];
  let busy = false;

  const el = function (tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };
  const button = function (text, tap) {
    const b = el("button", "", text);
    b.type = "button";
    b.onclick = tap;
    return b;
  };
  const call = function (action, args) {
    return new Promise(function (resolve, reject) {
      if (!window.cordova) return reject("Sirf APK mein chalta hai.");
      cordova.exec(resolve, reject, "AiraShell", action, args);
    });
  };

  // "billi ka video banao vertical" -> { idea, style, size }
  function parse(text) {
    if (!/\b(video|motion|animation|reel|short)\b|वीडियो/i.test(text) || !/\b(bana\s?(o|do|de|kar do)?|banado|banaiye|generate|create)\b|बनाओ/i.test(text)) return null;
    if (/\?|\b(kaise|how|zip|file|youtube|download|edit)\b/i.test(text)) return null;
    const size = /\b(vertical|reel|short|9:16|lamb[ai])\b/i.test(text) ? "tall" : /\b(wide|horizontal|16:9|landscape)\b/i.test(text) ? "wide" : "square";
    const styles = [["anime", /\banime\b/i], ["toon", /\b(toon|cartoon(istic)?)\b/i], ["render", /\b3 ?d\b/i],
      ["sketch", /\bsketch\b/i], ["fusion", /\b(fusion|mix)\b/i], ["real", /\b(real(istic)?|asli)\b/i]];
    const found = styles.find(function (s) { return s[1].test(text); });
    const idea = text.replace(/\b(video|motion|animation|reel|short|banao|banado|banaiye|bana do|bana|generate|create|vertical|horizontal|wide|landscape|ek|an?|ki|ka|ke|mujhe|please|aira|style|wala|wali|toon|cartoon(istic)?|anime|real(istic)?|fusion|mix|sketch)\b|9:16|16:9|वीडियो|बनाओ|:/gi, " ")
      .replace(/\s+/g, " ").trim();
    return { idea: idea, style: found ? found[0] : "fusion", size: size, asked: !!found };
  }

  async function scenes(idea) {
    const reply = await window.AiraStudio.ask(window.AiraStudio.RULE +
      "Write 4 English image prompts for 4 consecutive scenes of one short video about this idea: " + idea +
      "\nStart every prompt with the same detailed description of the main subject and place. " +
      "Only the action and camera angle change. One prompt per line, nothing else.");
    const lines = reply.split("\n").map(function (l) { return l.replace(/^[\s\d.)*-]+/, "").trim(); })
      .filter(function (l) { return l.length > 25; });
    if (!lines.length) throw "Scenes nahi ban paye. Dobara try karo.";
    // Poore 4 na mile to pehle wale scene ke alag camera angle
    return SHOTS.map(function (shot, i) { return lines[i] || lines[0] + ", " + shot; });
  }

  const load = function (base64) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject("Photo khul nahi payi."); };
      img.src = "data:image/jpeg;base64," + base64;
    });
  };

  // Ek photo: dheere zoom aur pan
  function frame(pen, img, index, progress, alpha, width, height) {
    const zoom = index % 2 ? 1.18 - 0.14 * progress : 1.04 + 0.14 * progress;
    const scale = Math.max(width / img.width, height / img.height) * zoom;
    const w = img.width * scale, h = img.height * scale;
    const side = [[0.2, 0.5], [0.8, 0.4], [0.5, 0.2], [0.4, 0.8]][index % 4];
    const x = -(w - width) * (side[0] + (0.5 - side[0]) * progress);
    const y = -(h - height) * (side[1] + (0.5 - side[1]) * progress);
    pen.globalAlpha = alpha;
    pen.drawImage(img, x, y, w, h);
    pen.globalAlpha = 1;
  }

  function record(images, size, onProgress) {
    return new Promise(function (resolve, reject) {
      const dims = SIZES[size];
      const canvas = document.createElement("canvas");
      canvas.width = dims[0];
      canvas.height = dims[1];
      const type = window.MediaRecorder && canvas.captureStream && TYPES.find(function (t) { return MediaRecorder.isTypeSupported(t[0]); });
      if (!type) return reject("Is phone ka WebView video record nahi kar sakta.");
      const pen = canvas.getContext("2d");
      frame(pen, images[0], 0, 0, 1, dims[0], dims[1]);
      const stream = canvas.captureStream(30);
      const recorder = new MediaRecorder(stream, { mimeType: type[0], videoBitsPerSecond: 4000000 });
      const parts = [];
      let failed = "", start = null, stopped = false;
      const total = images.length * HOLD;

      const stop = function (why) {
        if (stopped) return;
        stopped = true;
        failed = why || "";
        document.removeEventListener("visibilitychange", hidden);
        recorder.stop();
      };
      // Screen se hate to recording ruk jati hai
      const hidden = function () { if (document.hidden) stop("Video bante waqt app se bahar mat jao. Dobara try karo."); };

      recorder.ondataavailable = function (e) { if (e.data.size) parts.push(e.data); };
      recorder.onerror = function () { stop("Recording fail ho gayi."); };
      recorder.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); });
        if (failed || !parts.length) return reject(failed || "Video khaali bani.");
        resolve({ blob: new Blob(parts, { type: type[0].split(";")[0] }), ext: type[1] });
      };

      const tick = function (now) {
        if (stopped) return;
        if (start === null) start = now;
        const t = now - start;
        if (t >= total) return stop();
        const i = Math.floor(t / HOLD), local = t - i * HOLD;
        pen.fillStyle = "#000";
        pen.fillRect(0, 0, dims[0], dims[1]);
        frame(pen, images[i], i, local / HOLD, 1, dims[0], dims[1]);
        // Aakhir mein agli photo dheere se upar aati hai
        if (i + 1 < images.length && local > HOLD - FADE) {
          frame(pen, images[i + 1], i + 1, 0, (local - (HOLD - FADE)) / FADE, dims[0], dims[1]);
        }
        onProgress(Math.round(t / total * 100));
        requestAnimationFrame(tick);
      };
      document.addEventListener("visibilitychange", hidden);
      recorder.start(500);
      requestAnimationFrame(tick);
    });
  }

  const toBase64 = function (blob) {
    return new Promise(function (resolve, reject) {
      const r = new FileReader();
      r.onload = function () { resolve(r.result.slice(r.result.indexOf(",") + 1)); };
      r.onerror = function () { reject("Video padhi nahi gayi."); };
      r.readAsDataURL(blob);
    });
  };

  // photos pehle se hon to dobara nahi banti (quota bachta hai)
  function generate(row, job, photos) {
    const box = el("div", "studio-result");
    const status = el("p", "", "");
    box.appendChild(status);
    row.appendChild(box);
    const fail = function (error) {
      const bar = el("div", "aira-actions");
      bar.appendChild(button("Dobara try karo", function () { box.remove(); generate(row, job, photos); }));
      box.replaceChildren(el("p", "", "Video nahi bani: " + error), bar);
    };
    if (busy) return fail("Ek video pehle se ban rahi hai.");
    busy = true;

    (async function () {
      try {
        if (!photos) {
          if (await call("apiCfReady", []) !== "yes") throw "Pehle AIRA Studio mein Cloudflare keys daalo.";
          status.textContent = "Scenes soch rahi hoon...";
          const prompts = await scenes(job.idea);
          const look = window.AiraStudio.look(job.style);
          // Kya ban raha hai, wo pehle hi dikhao
          const plan = el("p", "studio-plan", "Scene: " + prompts[0].slice(0, 140));
          box.insertBefore(plan, status);
          const made = [];
          for (let i = 0; i < prompts.length; i++) {
            status.textContent = "Photo " + (i + 1) + " / " + prompts.length + " ban rahi hai...";
            made.push((await call("apiImage", [prompts[i].slice(0, 1600) + ", " + look])).image);
          }
          photos = made;
        }
        const images = await Promise.all(photos.map(load));
        const out = await record(images, job.size, function (p) { status.textContent = "Video ban rahi hai " + p + "%  (app khula rakho)"; });
        const video = el("video");
        video.controls = true;
        video.loop = true;
        video.playsInline = true;
        video.src = URL.createObjectURL(out.blob);
        const bar = el("div", "aira-actions");
        const save = button("Save", async function () {
          try {
            const data = await toBase64(out.blob);
            window.AiraWeb.saveFile("aira-motion-" + Date.now() + "." + out.ext, data, "video/" + out.ext,
              function (f) { save.textContent = "Saved: " + f.location; }, function (e) { alert(String(e)); });
          } catch (e) { alert(String(e)); }
        });
        bar.append(save,
          button("Motion dobara", function () { generate(row, job, photos); }),
          button("Nayi photos", function () { generate(row, job); }));
        box.replaceChildren(video, bar);
      } catch (error) {
        fail(error && error.message || error);
      } finally {
        busy = false;
      }
    })();
  }

  window.AiraMotion = { parse: parse, generate: generate };
})();
