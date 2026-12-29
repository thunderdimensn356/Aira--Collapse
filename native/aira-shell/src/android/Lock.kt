package com.aira.shell

import android.content.Context
import android.util.Base64
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

// App lock: PIN kabhi save nahi hota, sirf salt ke saath uska hash
class Lock(context: Context) {

    private val prefs = context.getSharedPreferences("aira_lock", Context.MODE_PRIVATE)

    private fun hash(pin: String, salt: ByteArray): ByteArray =
        SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
            .generateSecret(PBEKeySpec(pin.toCharArray(), salt, 200000, 256)).encoded

    private fun isSet() = prefs.contains("hash")
    private fun waitSeconds() = maxOf(0L, (prefs.getLong("until", 0) - System.currentTimeMillis() + 999) / 1000)

    fun status(): JSONObject = JSONObject().put("set", isSet()).put("wait", waitSeconds())

    // "ok", "wrong" ya "wait:<seconds>"
    fun check(pin: String): String {
        if (waitSeconds() > 0) return "wait:${waitSeconds()}"
        val salt = Base64.decode(prefs.getString("salt", "") ?: "", Base64.NO_WRAP)
        val saved = Base64.decode(prefs.getString("hash", "") ?: "", Base64.NO_WRAP)
        if (salt.isEmpty() || !MessageDigest.isEqual(hash(pin, salt), saved)) {
            val fails = prefs.getInt("fails", 0) + 1
            // 5 galti ke baad 30 sec, phir har baar dugna (max 1 ghanta)
            val pause = if (fails < 5) 0L else minOf(3600L, 30L shl minOf(fails - 5, 7))
            prefs.edit().putInt("fails", fails)
                .putLong("until", System.currentTimeMillis() + pause * 1000).commit()
            return if (pause > 0) "wait:$pause" else "wrong"
        }
        unlocked()
        return "ok"
    }

    fun unlocked() {
        prefs.edit().remove("fails").remove("until").commit()
    }

    // PIN pehle se ho to badalne ke liye purana zaroori
    fun set(old: String, new: String): String {
        if (!new.matches(Regex("\\d{6}"))) return "PIN 6 digit ka hona chahiye."
        if (isSet()) {
            val result = check(old)
            if (result != "ok") return result
        }
        val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
        prefs.edit().putString("salt", Base64.encodeToString(salt, Base64.NO_WRAP))
            .putString("hash", Base64.encodeToString(hash(new, salt), Base64.NO_WRAP)).commit()
        return "ok"
    }
}
