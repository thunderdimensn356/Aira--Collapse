package com.aira.shell

import org.apache.cordova.CallbackContext
import org.apache.cordova.CordovaPlugin
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.TimeUnit

class AiraShellPlugin : CordovaPlugin() {

    override fun execute(action: String, args: JSONArray, callbackContext: CallbackContext): Boolean {
        if (action != "exec") return false
        val command = args.getString(0)
        val cwd = args.optString(1)
        cordova.threadPool.execute {
            try {
                callbackContext.success(run(command, cwd))
            } catch (e: Exception) {
                callbackContext.error(e.message ?: "Shell error")
            }
        }
        return true
    }

    private fun run(command: String, cwd: String): JSONObject {
        val home = File(cordova.context.filesDir, "home").apply { mkdirs() }
        val dir = File(cwd).takeIf { cwd.isNotEmpty() && it.isDirectory } ?: home
        val out = File.createTempFile("aira", ".out", cordova.context.cacheDir)
        val pwd = File.createTempFile("aira", ".pwd", cordova.context.cacheDir)
        try {
            // EXIT trap: command ke baad current folder yaad rakhne ke liye
            val script = "trap 'pwd > \"\$AIRA_PWD\"' EXIT\n$command"
            val builder = ProcessBuilder("/system/bin/sh", "-c", script)
                .directory(dir)
                .redirectErrorStream(true)
                .redirectOutput(out)
            builder.environment()["HOME"] = home.absolutePath
            builder.environment()["TMPDIR"] = cordova.context.cacheDir.absolutePath
            builder.environment()["AIRA_PWD"] = pwd.absolutePath

            val process = builder.start()
            process.outputStream.close()
            val finished = process.waitFor(30, TimeUnit.SECONDS)
            if (!finished) process.destroyForcibly()

            val limit = 100_000
            val buffer = ByteArray(minOf(out.length(), limit.toLong()).toInt())
            java.io.DataInputStream(out.inputStream()).use { it.readFully(buffer) }
            var text = String(buffer, Charsets.UTF_8)
            if (out.length() > limit) text += "\n[output cut]"
            if (!finished) text += "\n[30 sec ke baad command rok di gayi]"

            return JSONObject()
                .put("output", text)
                .put("code", if (finished) process.exitValue() else 124)
                .put("cwd", pwd.readText().trim().ifEmpty { dir.absolutePath })
        } finally {
            out.delete()
            pwd.delete()
        }
    }
}
