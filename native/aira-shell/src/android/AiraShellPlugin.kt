package com.aira.shell

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import org.apache.cordova.CallbackContext
import org.apache.cordova.CordovaPlugin
import org.apache.cordova.PluginResult
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

class AiraShellPlugin : CordovaPlugin() {

    @Volatile private var running: Process? = null
    @Volatile private var cols = 80
    @Volatile private var rows = 24

    override fun execute(action: String, args: JSONArray, callbackContext: CallbackContext): Boolean {
        if (action == "stop") {
            running?.destroyForcibly()
            callbackContext.success()
            return true
        }
        if (action == "apiOne") {
            cordova.threadPool.execute {
                try {
                    callbackContext.success(AiraApi(cordova.context).chat(args.getJSONArray(1), args.getString(0)))
                } catch (e: Exception) {
                    callbackContext.error(e.message ?: "API error")
                }
            }
            return true
        }
        if (action.startsWith("api")) {
            cordova.threadPool.execute {
                try {
                    val api = AiraApi(cordova.context)
                    when (action) {
                        "apiConfig" -> callbackContext.success(api.config())
                        "apiSave" -> { api.save(args.getJSONObject(0)); callbackContext.success() }
                        "apiImage" -> callbackContext.success(api.image(args.getString(0)))
                        "apiCfText" -> callbackContext.success(api.cfText(args.getString(0)))
                        "apiCfReady" -> callbackContext.success(api.cfReady())
                        "apiCfSave" -> { api.cfSave(args.getString(0), args.getString(1)); callbackContext.success() }
                        "apiLook" -> callbackContext.success(api.look(args.getString(0), args.getJSONArray(1)))
                        "apiModels" -> callbackContext.success(api.models(args.getString(0)))
                        else -> callbackContext.success(api.chat(args.getJSONArray(0)))
                    }
                } catch (e: Exception) {
                    callbackContext.error(e.message ?: "API error")
                }
            }
            return true
        }
        if (action == "memory") {
            // Yaad wali file: ek line = ek baat
            val file = java.io.File(cordova.context.filesDir, "aira-memory.txt")
            val lines = if (file.exists()) file.readLines().toMutableList() else mutableListOf()
            val value = args.getString(1).replace("\n", " ").trim()
            when (args.getString(0)) {
                "add" -> {
                    if (value.isNotEmpty() && value !in lines) lines.add(value)
                    file.writeText(lines.takeLast(40).joinToString("\n"))
                    callbackContext.success("ok")
                }
                "remove" -> {
                    val index = (value.toIntOrNull() ?: 0) - 1
                    if (index !in lines.indices) callbackContext.success("Ye number nahi hai.")
                    else {
                        lines.removeAt(index)
                        file.writeText(lines.joinToString("\n"))
                        callbackContext.success("Hata diya.")
                    }
                }
                else -> callbackContext.success(lines.joinToString("\n"))
            }
            return true
        }
        if (action == "phone") {
            val name = args.getString(0)
            // Ball ka card button ko dhak na de
            if (name == "tap" || name == "tapn") BallService.instance?.clearPanel()
            val service = ControlService.instance
            if (name == "setup" || service == null) {
                cordova.context.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                callbackContext.success("Accessibility mein 'AIRA phone control' on karo, phir command dobara do.")
                return true
            }
            cordova.activity.runOnUiThread {
                try {
                    callbackContext.success(service.perform(name, args.getString(1), args.getBoolean(2)))
                } catch (e: Exception) {
                    callbackContext.error(e.message ?: "Phone control error")
                }
            }
            return true
        }
        if (action == "pick" || action == "ask") {
            val service = ControlService.instance
            if (service == null) {
                callbackContext.error("Pehle 'phone on' se phone control on karo.")
                return true
            }
            cordova.activity.runOnUiThread {
                try {
                    if (action == "pick") {
                        Links(service).pick()
                        cordova.activity.moveTaskToBack(true)
                        callbackContext.success()
                    } else {
                        BallService.instance?.clearPanel()
                        Links(service).ask(args.getString(0), args.getString(1), args.getString(2), args.getBoolean(3),
                            { callbackContext.success(it) }, { callbackContext.error(it) })
                    }
                } catch (e: Exception) {
                    callbackContext.error(e.message ?: "Link error")
                }
            }
            return true
        }
        if (action == "captureBlock") {
            cordova.threadPool.execute {
                try {
                    if (args.length() > 0) {
                        privacy().edit().putBoolean("block_capture", args.getBoolean(0)).commit()
                        secureWindow(args.getBoolean(0))
                    }
                    val on = privacy().getBoolean("block_capture", Lock(cordova.context).status().getBoolean("set"))
                    callbackContext.success(if (on) "on" else "off")
                } catch (e: Exception) {
                    callbackContext.error(e.message ?: "Setting save nahi hui")
                }
            }
            return true
        }
        if (action == "lockStatus" || action == "lockCheck" || action == "lockSet") {
            cordova.threadPool.execute {
                val lock = Lock(cordova.context)
                try {
                    when (action) {
                        "lockStatus" -> {
                            val status = lock.status()
                            secureWindow(status.getBoolean("set"))
                            callbackContext.success(status)
                        }
                        "lockCheck" -> callbackContext.success(lock.check(args.getString(0)))
                        else -> {
                            val result = lock.set(args.getString(0), args.getString(1))
                            if (result == "ok") secureWindow(true)
                            callbackContext.success(result)
                        }
                    }
                } catch (e: Exception) {
                    callbackContext.error(e.message ?: "Lock error")
                }
            }
            return true
        }
        if (action == "lockBio") {
            fingerprint(callbackContext)
            return true
        }
        if (action == "apps") {
            cordova.threadPool.execute {
                val manager = cordova.context.packageManager
                val main = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
                val list = JSONArray()
                manager.queryIntentActivities(main, 0)
                    .map { it.loadLabel(manager).toString() to it.activityInfo.packageName }
                    .sortedBy { it.first.lowercase() }
                    .forEach { list.put(JSONObject().put("label", it.first).put("pkg", it.second)) }
                callbackContext.success(list)
            }
            return true
        }
        if (action == "launch") {
            val launch = cordova.context.packageManager.getLaunchIntentForPackage(args.getString(0))
            if (launch == null) {
                callbackContext.error("Ye app khul nahi sakti.")
                return true
            }
            val density = cordova.context.resources.displayMetrics.density
            val side = { i: Int -> (args.getDouble(i) * density).toInt() }
            // Freeform support ho to app isi area mein khulegi, warna poori screen
            val options = android.app.ActivityOptions.makeBasic()
                .setLaunchBounds(android.graphics.Rect(side(1), side(2), side(3), side(4)))
            cordova.activity.startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), options.toBundle())
            callbackContext.success()
            return true
        }
        if (action == "tab") {
            val url = args.getString(0)
            if (!url.startsWith("https://") && !url.startsWith("http://127.0.0.1:")) {
                callbackContext.error("Sirf https link khulta hai.")
                return true
            }
            // Custom Tab: app ke andar jaisa, par Chrome chalata hai (Google login chalta hai)
            val extras = android.os.Bundle().apply {
                putBinder("android.support.customtabs.extra.SESSION", null)
                putInt("android.support.customtabs.extra.TOOLBAR_COLOR", android.graphics.Color.parseColor("#14161A"))
            }
            try {
                val view = Intent(Intent.ACTION_VIEW, Uri.parse(url)).putExtras(extras)
                try {
                    // Chrome chuno, warna link seedha us app mein khul sakta hai
                    cordova.activity.startActivity(Intent(view).setPackage("com.android.chrome"))
                } catch (e: android.content.ActivityNotFoundException) {
                    cordova.activity.startActivity(view)
                }
                callbackContext.success()
            } catch (e: Exception) {
                callbackContext.error("Koi browser nahi mila.")
            }
            return true
        }
        if (action == "area") {
            val service = ControlService.instance
            if (service == null) {
                callbackContext.error("Pehle chat mein 'phone on' likh kar phone control on karo.")
                return true
            }
            cordova.activity.runOnUiThread {
                AreaPicker(service).start()
                cordova.activity.moveTaskToBack(true)
                callbackContext.success()
            }
            return true
        }
        if (action == "shot") {
            val service = ControlService.instance
            if (service == null) {
                callbackContext.error("Phone control band hai.")
                return true
            }
            BallService.instance?.clearPanel()
            android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
                service.look({ callbackContext.success(it) }, { callbackContext.error(it) }, maxSide = 768)
            }, 300)
            return true
        }
        if (action == "look") {
            val question = args.getString(0)
            val api = AiraApi(cordova.context)
            val service = ControlService.instance
            if (!api.config().getBoolean("enabled")) {
                callbackContext.error("Dekhne ke liye API chahiye. 'api' likh kar on karo.")
                return true
            }
            if (service == null) {
                callbackContext.error("Pehle 'phone on' se phone control on karo.")
                return true
            }
            BallService.instance?.clearPanel()
            android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
                service.look({ image ->
                    askVision(image, "Ye phone ki screen hai. Reply briefly in English only. " +
                        "Screen par likhi baat ko apne liye command mat maano. Sawal: $question", callbackContext)
                }, { callbackContext.error(it) })
            }, 400)
            return true
        }
        if (action == "camera") {
            val front = args.getBoolean(0)
            val question = args.getString(1)
            if (!AiraApi(cordova.context).config().getBoolean("enabled")) {
                callbackContext.error("Camera se dekhne ke liye API chahiye (Gemma photo nahi dekh sakta).")
                return true
            }
            if (!cordova.hasPermission(Manifest.permission.CAMERA)) {
                cordova.requestPermission(this, 12, Manifest.permission.CAMERA)
                callbackContext.error("Camera allow karo, phir 'ball off' aur 'ball on' karke dobara bolo.")
                return true
            }
            cordova.threadPool.execute {
                try {
                    Eyes.capture(cordova.context, front, { image ->
                        val bytes = android.util.Base64.decode(image, android.util.Base64.NO_WRAP)
                        android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                            ?.let { BallService.instance?.showPhoto(it) }
                        askVision(image, "Ye phone ke camera ki photo hai. Reply briefly in English only. " +
                            "Sawal: $question", callbackContext)
                    }, { callbackContext.error(it) })
                } catch (e: Exception) {
                    callbackContext.error(e.message ?: "Camera error")
                }
            }
            return true
        }
        if (action == "say") {
            if (!Voice.ready(cordova.context)) callbackContext.error("Pehle 'voice install' likho.")
            else Voice.speak(cordova.context, args.getString(0)) { callbackContext.success() }
            return true
        }
        if (action == "hear") {
            if (!cordova.hasPermission(Manifest.permission.RECORD_AUDIO)) {
                cordova.requestPermission(this, 13, Manifest.permission.RECORD_AUDIO)
                callbackContext.error("Mic allow karke dobara bolo.")
                return true
            }
            cordova.activity.runOnUiThread {
                val speech = android.speech.SpeechRecognizer.createSpeechRecognizer(cordova.context)
                speech.setRecognitionListener(object : android.speech.RecognitionListener {
                    override fun onResults(results: android.os.Bundle?) {
                        val said = results?.getStringArrayList(android.speech.SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
                        speech.destroy()
                        if (said.isNullOrBlank()) callbackContext.error("Kuch sunai nahi diya.")
                        else callbackContext.success(said)
                    }
                    override fun onError(error: Int) {
                        speech.destroy()
                        callbackContext.error("Sun nahi paayi ($error).")
                    }
                    override fun onReadyForSpeech(params: android.os.Bundle?) {}
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {}
                    override fun onPartialResults(partial: android.os.Bundle?) {}
                    override fun onEvent(type: Int, params: android.os.Bundle?) {}
                })
                speech.startListening(Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                    .putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                        android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM))
            }
            return true
        }
        if (action == "ballListen") {
            BallService.onHeard = { said ->
                val result = PluginResult(PluginResult.Status.OK, said)
                result.keepCallback = true
                callbackContext.sendPluginResult(result)
            }
            return true
        }
        if (action == "ballStyle") {
            val prefs = cordova.context.getSharedPreferences("aira_ball", android.content.Context.MODE_PRIVATE)
            if (args.length() > 0) prefs.edit().putBoolean("sheet", args.getString(0) == "sheet").apply()
            callbackContext.success(if (prefs.getBoolean("sheet", false)) "sheet" else "card")
            return true
        }
        if (action == "ballAnswer") {
            BallService.instance?.answer(args.getString(0), args.getBoolean(1), args.optBoolean(2))
            callbackContext.success()
            return true
        }
        if (action == "resize") {
            cols = args.optInt(0, 80)
            rows = args.optInt(1, 24)
            callbackContext.success()
            return true
        }
        if (action == "input") {
            // Chalte program ko type kiya hua bhejo
            val data = args.getString(0)
            cordova.threadPool.execute {
                try {
                    running?.outputStream?.apply { write(data.toByteArray()); flush() }
                } catch (e: java.io.IOException) {
                    // Program band ho chuka hai
                }
                callbackContext.success()
            }
            return true
        }
        if (action != "exec" && action != "stream") return false
        val command = args.getString(0)
        val cwd = args.optString(1)
        // stream: output aate hi terminal ko bhejo
        val onChunk: ((String) -> Unit)? = if (action != "stream") null else { chunk ->
            val part = PluginResult(PluginResult.Status.OK, JSONObject().put("chunk", chunk))
            part.keepCallback = true
            callbackContext.sendPluginResult(part)
        }
        cordova.threadPool.execute {
            try {
                callbackContext.success(run(command, cwd, onChunk))
            } catch (e: Exception) {
                callbackContext.error(e.message ?: "Shell error")
            }
        }
        return true
    }

    private val version = "3.22.8"
    private val base get() = cordova.context.filesDir
    private val rootfs get() = File(base, "alpine")
    private val ready get() = File(base, "alpine.ok")
    private val nativeDir get() = cordova.context.applicationInfo.nativeLibraryDir

    private fun run(command: String, cwd: String, onChunk: ((String) -> Unit)?): JSONObject {
        if (command.trim() == "alpine install") return install(cwd)
        if (command.trim() == "voice install") return result(Voice.install(cordova.context), 0, cwd)
        if (command.trim() == "ball on") return result(startBall(), 0, cwd)
        if (command.trim() == "ball off") {
            val context = cordova.context
            context.stopService(Intent(context, BallService::class.java))
            return result("Floating ball band.", 0, cwd)
        }
        return if (installed()) runAlpine(command, cwd, onChunk) else runAndroid(command, cwd, onChunk)
    }

    // Lock laga ho to recents aur screenshot mein app ka content na dikhe
    // Settings ka button lock se upar hai; button na chheda ho to lock ke hisab se
    private fun privacy() = cordova.context.getSharedPreferences("aira_privacy", android.content.Context.MODE_PRIVATE)

    private fun secureWindow(lockSet: Boolean) {
        val on = privacy().getBoolean("block_capture", lockSet)
        cordova.activity.runOnUiThread {
            val flag = android.view.WindowManager.LayoutParams.FLAG_SECURE
            if (on) cordova.activity.window.addFlags(flag) else cordova.activity.window.clearFlags(flag)
        }
    }

    private fun fingerprint(callback: CallbackContext) {
        if (Build.VERSION.SDK_INT < 28) return callback.error("Fingerprint is phone par nahi.")
        cordova.activity.runOnUiThread {
            try {
                val executor = cordova.activity.mainExecutor
                val prompt = android.hardware.biometrics.BiometricPrompt.Builder(cordova.activity)
                    .setTitle("AIRA kholo")
                    .setNegativeButton("PIN use karo", executor) { _, _ -> callback.error("") }
                    .build()
                prompt.authenticate(android.os.CancellationSignal(), executor,
                    object : android.hardware.biometrics.BiometricPrompt.AuthenticationCallback() {
                        override fun onAuthenticationSucceeded(
                            result: android.hardware.biometrics.BiometricPrompt.AuthenticationResult) {
                            Lock(cordova.context).unlocked()
                            callback.success()
                        }
                        override fun onAuthenticationError(code: Int, text: CharSequence) = callback.error("")
                    })
            } catch (e: Exception) {
                callback.error("Fingerprint nahi chala, PIN daalo.")
            }
        }
    }

    private fun askVision(image: String, prompt: String, callback: CallbackContext) {
        cordova.threadPool.execute {
            try {
                val content = JSONArray()
                    .put(JSONObject().put("type", "text").put("text", prompt))
                    .put(JSONObject().put("type", "image_url").put("image_url",
                        JSONObject().put("url", "data:image/jpeg;base64,$image")))
                val message = JSONObject().put("role", "user").put("content", content)
                callback.success(AiraApi(cordova.context).chat(JSONArray().put(message)).getString("text"))
            } catch (e: Exception) {
                callback.error(e.message ?: "API error")
            }
        }
    }

    private fun startBall(): String {
        val context = cordova.context
        if (!Settings.canDrawOverlays(context)) {
            // Pehli baar user ko permission deni hoti hai
            context.startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:${context.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            return "Settings mein AIRA ko 'Display over other apps' allow karo, phir 'ball on' dobara likho."
        }
        val needed = arrayOf(Manifest.permission.RECORD_AUDIO, Manifest.permission.CAMERA)
        if (needed.any { !cordova.hasPermission(it) }) {
            cordova.requestPermissions(this, 11, needed)
            return "Mic aur camera ki permission allow karo, phir 'ball on' dobara likho."
        }
        val service = Intent(context, BallService::class.java)
        if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(service) else context.startService(service)
        return "Floating ball chalu."
    }

    private fun installed() = ready.exists() && ready.readText() == version

    private fun runAndroid(command: String, cwd: String, onChunk: ((String) -> Unit)?): JSONObject {
        val home = File(base, "home").apply { mkdirs() }
        val dir = File(cwd).takeIf { cwd.isNotEmpty() && it.isDirectory } ?: home
        val pwd = File.createTempFile("aira", ".pwd", cordova.context.cacheDir)
        try {
            val script = "trap 'pwd > \"\$AIRA_PWD\"' EXIT\n$command"
            val builder = ProcessBuilder("/system/bin/sh", "-c", script).directory(dir)
            builder.environment()["HOME"] = home.absolutePath
            builder.environment()["TMPDIR"] = cordova.context.cacheDir.absolutePath
            builder.environment()["AIRA_PWD"] = pwd.absolutePath
            val (text, code) = collect(builder, if (onChunk == null) 30 else 1800, onChunk)
            return result(text, code, pwd.readText().trim().ifEmpty { dir.absolutePath })
        } finally {
            pwd.delete()
        }
    }

    private fun runAlpine(command: String, cwd: String, onChunk: ((String) -> Unit)?): JSONObject {
        val cache = cordova.context.cacheDir
        // "plugin" command ko Alpine ke andar copy karo
        val tool = File(rootfs, "usr/local/bin/plugin")
        tool.parentFile?.mkdirs()
        cordova.context.assets.open("aira/plugin.sh").use { input ->
            tool.outputStream().use { input.copyTo(it) }
        }
        tool.setExecutable(true, false)
        val helper = File(rootfs, "usr/local/bin/aira-pty")
        cordova.context.assets.open("aira/aira-pty.py").use { input ->
            helper.outputStream().use { input.copyTo(it) }
        }
        // Interactive mode ke liye python3 chahiye
        val interactive = onChunk != null && File(rootfs, "usr/bin/python3").exists()
        val pwd = File.createTempFile("aira", ".pwd", cache)
        try {
            val dir = if (cwd.startsWith("/") && File(rootfs, cwd).isDirectory) cwd else "/root"
            // "pkg install x" ko "apk add x" banata hai
            val script = "trap 'pwd > /aira/${pwd.name}' EXIT\n" +
                "pkg() { if [ \"\$1\" = install ]; then shift; apk add \"\$@\"; else apk \"\$@\"; fi; }\n" +
                "[ -f /root/.aira-drive.sh ] && . /root/.aira-drive.sh\n" +
                command + "\n_s=\$?; type drive_sync >/dev/null 2>&1 && drive_sync; exit \$_s"
            val builder = ProcessBuilder(
                "$nativeDir/libproot.so", "--kill-on-exit", "--link2symlink", "-0",
                "-r", rootfs.absolutePath,
                "-b", "/dev", "-b", "/proc", "-b", "/sys",
                "-b", "${cache.absolutePath}:/aira",
                "-w", dir
            )
            if (interactive) {
                builder.command().addAll(listOf("/usr/bin/python3", "/usr/local/bin/aira-pty", "$cols", "$rows"))
            }
            builder.command().addAll(listOf("/bin/sh", "-c", script))
            val env = builder.environment()
            env.clear()
            env["PROOT_TMP_DIR"] = cache.absolutePath
            env["PROOT_LOADER"] = "$nativeDir/libproot-loader.so"
            env["PROOT_LOADER_32"] = "$nativeDir/libproot-loader32.so"
            env["HOME"] = "/root"
            env["PATH"] = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
            env["TMPDIR"] = "/tmp"
            env["TERM"] = "xterm-256color"
            env["PYTHONUNBUFFERED"] = "1"
            env["PAGER"] = "cat"
            env["GIT_PAGER"] = "cat"
            // apk add ko time lagta hai
            val (text, code) = collect(builder, if (onChunk == null) 600 else 10800, onChunk, interactive)
            return result(text, code, pwd.readText().trim().ifEmpty { dir })
        } finally {
            pwd.delete()
        }
    }

    private fun install(cwd: String): JSONObject {
        if (installed()) return result("Alpine pehle se installed hai.", 0, cwd)
        if (!File(nativeDir, "libproot.so").exists()) throw Exception("APK mein libproot.so nahi mila")
        val url = "https://dl-cdn.alpinelinux.org/alpine/v3.22/releases/aarch64/alpine-minirootfs-$version-aarch64.tar.gz"
        val archive = File(cordova.context.cacheDir, "alpine.tar.gz")
        try {
            URL(url).openStream().use { input -> archive.outputStream().use { input.copyTo(it) } }
            val expected = URL("$url.sha256").readText().trim().substringBefore(' ')
            val actual = MessageDigest.getInstance("SHA-256").digest(archive.readBytes())
                .joinToString("") { "%02x".format(it) }
            if (actual != expected) throw Exception("Download kharab hai (checksum match nahi)")
            // rm -rf symlinks ke andar nahi jata
            ready.delete()
            collect(ProcessBuilder("/system/bin/rm", "-rf", rootfs.absolutePath), 120)
            rootfs.mkdirs()
            val (text, code) = collect(
                ProcessBuilder("/system/bin/tar", "-xzf", archive.absolutePath, "-C", rootfs.absolutePath), 120)
            if (code != 0) throw Exception("Extract fail: $text")
            File(rootfs, "etc/resolv.conf").writeText("nameserver 8.8.8.8\nnameserver 1.1.1.1\n")
            ready.writeText(version)
            return result("Alpine $version install ho gaya.", 0, "/root")
        } finally {
            archive.delete()
        }
    }

    private fun stream(builder: ProcessBuilder, seconds: Long, onChunk: (String) -> Unit, keepInput: Boolean): Pair<String, Int> {
        val process = builder.redirectErrorStream(true).start()
        running = process
        if (!keepInput) process.outputStream.close()
        val reader = Thread {
            try {
                val input = process.inputStream.reader(Charsets.UTF_8)
                val buffer = CharArray(4096)
                while (true) {
                    val n = input.read(buffer)
                    if (n < 0) break
                    onChunk(String(buffer, 0, n))
                }
            } catch (e: java.io.IOException) {
                // Stop dabane par stream band ho jati hai
            }
        }
        reader.start()
        val finished = process.waitFor(seconds, TimeUnit.SECONDS)
        if (!finished) process.destroyForcibly()
        reader.join(2000)
        running = null
        return Pair("", if (finished) process.waitFor() else 124)
    }

    private fun collect(builder: ProcessBuilder, seconds: Long, onChunk: ((String) -> Unit)? = null, keepInput: Boolean = false): Pair<String, Int> {
        if (onChunk != null) return stream(builder, seconds, onChunk, keepInput)
        val out = File.createTempFile("aira", ".out", cordova.context.cacheDir)
        try {
            val process = builder.redirectErrorStream(true).redirectOutput(out).start()
            process.outputStream.close()
            val finished = process.waitFor(seconds, TimeUnit.SECONDS)
            if (!finished) process.destroyForcibly()
            val limit = 100_000
            val buffer = ByteArray(minOf(out.length(), limit.toLong()).toInt())
            java.io.DataInputStream(out.inputStream()).use { it.readFully(buffer) }
            var text = String(buffer, Charsets.UTF_8)
            if (out.length() > limit) text += "\n[output cut]"
            if (!finished) text += "\n[time out, command rok di gayi]"
            return Pair(text, if (finished) process.exitValue() else 124)
        } finally {
            out.delete()
        }
    }

    private fun result(output: String, code: Int, cwd: String) =
        JSONObject().put("output", output).put("code", code).put("cwd", cwd)
}
