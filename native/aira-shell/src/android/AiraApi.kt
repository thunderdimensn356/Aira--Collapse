package com.aira.shell

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

// Cloud API: keys encrypted, model aur provider rotation
class AiraApi(context: Context) {

    private val prefs = context.getSharedPreferences("aira_api", Context.MODE_PRIVATE)
    private val urls = mapOf(
        "openai" to "https://api.openai.com/v1",
        "gemini" to "https://generativelanguage.googleapis.com/v1beta/openai",
        "xai" to "https://api.x.ai/v1"
    )

    companion object {
        private val cooling = java.util.concurrent.ConcurrentHashMap<String, Long>()
    }

    private fun secret(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey("aira_api", null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(KeyGenParameterSpec.Builder("aira_api",
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .build())
        return generator.generateKey()
    }

    private fun encrypt(text: String): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, secret())
        return Base64.encodeToString(cipher.iv + cipher.doFinal(text.toByteArray()), Base64.NO_WRAP)
    }

    private fun key(provider: String): String = try {
        val data = Base64.decode(prefs.getString("$provider.key", "") ?: "", Base64.NO_WRAP)
        if (data.isEmpty()) "" else {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, secret(), GCMParameterSpec(128, data, 0, 12))
            String(cipher.doFinal(data, 12, data.size - 12))
        }
    } catch (e: Exception) {
        ""
    }

    // Key kabhi wapas JavaScript ko nahi bheji jati
    // Ball switch: "gemma" ya chuna hua provider
    fun active(): String = if (!prefs.getBoolean("enabled", false)) "gemma" else prefs.getString("only", "") ?: ""

    fun saved(): List<String> = urls.keys.filter {
        key(it).isNotEmpty() && !prefs.getString("$it.models", "").isNullOrBlank()
    }

    fun use(choice: String) {
        val editor = prefs.edit().putBoolean("enabled", choice != "gemma")
        if (choice != "gemma") editor.putString("only", choice)
        editor.apply()
    }

    fun config(): JSONObject {
        val providers = JSONObject()
        for (name in urls.keys) {
            providers.put(name, JSONObject()
                .put("hasKey", key(name).isNotEmpty())
                .put("models", prefs.getString("$name.models", "")))
        }
        return JSONObject().put("enabled", prefs.getBoolean("enabled", false))
            .put("first", prefs.getString("first", "gemini"))
            .put("providers", providers)
    }

    fun save(data: JSONObject) {
        val editor = prefs.edit()
        editor.putBoolean("enabled", data.optBoolean("enabled"))
        editor.putString("first", data.optString("first", "gemini"))
        val providers = data.getJSONObject("providers")
        for (name in urls.keys) {
            val item = providers.getJSONObject(name)
            editor.putString("$name.models", item.optString("models").trim())
            val newKey = item.optString("key").trim()
            if (item.optBoolean("remove")) editor.remove("$name.key")
            else if (newKey.isNotEmpty()) editor.putString("$name.key", encrypt(newKey))
        }
        editor.remove("only") // settings se save kiya to sab providers wapas
        editor.apply()
        cooling.clear()
    }

    private fun request(url: String, key: String, body: JSONObject?, gemini: Boolean = false): Pair<Int, String> {
        val connection = URL(url).openConnection() as HttpURLConnection
        try {
            connection.connectTimeout = 15000
            connection.readTimeout = if (gemini) 150000 else 60000
            if (gemini) connection.setRequestProperty("x-goog-api-key", key)
            else connection.setRequestProperty("Authorization", "Bearer $key")
            if (body != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.outputStream.use { it.write(body.toString().toByteArray()) }
            }
            val code = connection.responseCode
            val stream = if (code < 400) connection.inputStream else connection.errorStream
            return Pair(code, stream?.bufferedReader()?.use { it.readText() } ?: "")
        } finally {
            connection.disconnect()
        }
    }

    fun models(provider: String): String {
        val key = key(provider)
        if (key.isEmpty()) throw Exception("Pehle key save karo")
        val (code, text) = request("${urls[provider]}/models", key, null)
        if (code != 200) throw Exception("HTTP $code")
        val list = JSONObject(text).getJSONArray("data")
        return (0 until list.length())
            .joinToString("\n") { list.getJSONObject(it).getString("id").removePrefix("models/") }
    }

    // AIRA Studio: Cloudflare Workers AI. Token phone mein encrypted rehta hai
    fun cfSave(account: String, token: String) {
        if (!account.matches(Regex("[0-9a-fA-F]{32}"))) throw Exception("Account ID 32 akshar ka hota hai.")
        if (token.length < 20) throw Exception("Token adhoora hai.")
        prefs.edit().putString("cf.account", account).putString("cf.key", encrypt(token)).apply()
    }

    fun cfReady(): String =
        if (key("cf").isNotEmpty() && !prefs.getString("cf.account", "").isNullOrEmpty()) "yes" else "no"

    fun image(prompt: String): JSONObject {
        if (cfReady() != "yes") throw Exception("Pehle AIRA Studio mein Cloudflare keys daalo.")
        val url = "https://api.cloudflare.com/client/v4/accounts/" + prefs.getString("cf.account", "") +
            "/ai/run/@cf/black-forest-labs/flux-1-schnell"
        val body = JSONObject().put("prompt", prompt.take(2048)).put("steps", 4)
        val (code, text) = request(url, key("cf"), body)
        if (code == 429) throw Exception("Aaj ki free limit khatam ya server busy. Thodi der ya kal try karo.")
        if (code == 401 || code == 403) throw Exception("Cloudflare token ya Account ID galat hai.")
        val image = if (code == 200) JSONObject(text).optJSONObject("result")?.optString("image") else null
        if (image.isNullOrEmpty()) {
            val why = try { JSONObject(text).getJSONArray("errors").getJSONObject(0).getString("message") } catch (e: Exception) { text }
            throw Exception("Cloudflare HTTP $code: " + why.take(160))
        }
        return JSONObject().put("image", image)
    }

    // Hinglish idea ko English prompt banane ke liye (FLUX Hindi nahi samajhta)
    fun cfText(prompt: String): JSONObject {
        if (cfReady() != "yes") throw Exception("Pehle AIRA Studio mein Cloudflare keys daalo.")
        val base = "https://api.cloudflare.com/client/v4/accounts/" + prefs.getString("cf.account", "") + "/ai/run/"
        var why = ""
        for (model in listOf("@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-4-scout-17b-16e-instruct")) {
            val body = JSONObject().put("max_tokens", 500).put("messages",
                JSONArray().put(JSONObject().put("role", "user").put("content", prompt)))
            val (code, text) = request(base + model, key("cf"), body)
            if (code == 200) {
                val result = JSONObject(text).optJSONObject("result")
                var out = result?.optString("response") ?: ""
                if (out.isBlank()) {
                    out = result?.optJSONArray("choices")?.optJSONObject(0)?.optJSONObject("message")?.optString("content") ?: ""
                }
                if (out.isNotBlank()) return JSONObject().put("text", out)
            }
            why = "HTTP $code"
            if (code == 401 || code == 403 || code == 429) break
        }
        throw Exception("Cloudflare text model se jawab nahi mila ($why)")
    }

    // Photo / video sirf Gemini ke apne endpoint par
    fun look(question: String, files: JSONArray): JSONObject {
        val key = key("gemini")
        if (key.isEmpty()) throw Exception("Gemini key save nahi hai. 'api' likh kar daalo.")
        val parts = JSONArray()
        for (i in 0 until files.length()) {
            val f = files.getJSONObject(i)
            parts.put(JSONObject().put("inline_data",
                JSONObject().put("mime_type", f.getString("mime")).put("data", f.getString("data"))))
        }
        parts.put(JSONObject().put("text", question))
        val body = JSONObject().put("contents", JSONArray().put(JSONObject().put("role", "user").put("parts", parts)))
        val models = (prefs.getString("gemini.models", "") ?: "")
            .split(",", "\n").map { it.trim().removePrefix("models/") }.filter { it.isNotEmpty() }
        if (models.isEmpty()) throw Exception("Gemini ka model set nahi hai. 'api' likh kar chuno.")
        val failures = mutableListOf<String>()
        for (model in models) {
            try {
                val (code, text) = request(
                    "https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent", key, body, true)
                if (code == 200) {
                    val content = JSONObject(text).optJSONArray("candidates")?.optJSONObject(0)?.optJSONObject("content")
                    val out = content?.optJSONArray("parts")
                    val answer = StringBuilder()
                    for (i in 0 until (out?.length() ?: 0)) answer.append(out!!.getJSONObject(i).optString("text"))
                    if (answer.isNotBlank()) return JSONObject().put("text", answer.toString()).put("model", "gemini/$model")
                    failures.add("$model: khaali jawab")
                    continue
                }
                failures.add("$model: HTTP $code")
                if (code == 401 || code == 403) break
            } catch (e: Exception) {
                failures.add("$model: network error")
            }
        }
        throw Exception(failures.joinToString("\n"))
    }

    fun chat(messages: JSONArray, forced: String? = null): JSONObject {
        val first = prefs.getString("first", "gemini") ?: "gemini"
        // Ball se ek API chuni ho to sirf wahi chalegi
        val only = prefs.getString("only", "") ?: ""
        val order = if (forced != null) listOf(forced) else if (only.isNotEmpty()) listOf(only) else listOf(first) + urls.keys.filter { it != first }
        val failures = mutableListOf<String>()
        for (provider in order) {
            val key = key(provider)
            if (key.isEmpty()) continue
            val models = (prefs.getString("$provider.models", "") ?: "")
                .split(",", "\n").map { it.trim() }.filter { it.isNotEmpty() }
            for (model in models) {
                val id = "$provider/$model"
                if ((cooling[id] ?: 0) > System.currentTimeMillis()) {
                    failures.add("$id: thodi der ke liye ruka hai")
                    continue
                }
                try {
                    val body = JSONObject().put("model", model).put("messages", messages)
                    val (code, text) = request("${urls[provider]}/chat/completions", key, body)
                    if (code == 200) {
                        val answer = JSONObject(text).getJSONArray("choices").getJSONObject(0)
                            .getJSONObject("message").optString("content")
                        if (answer.isNotBlank()) return JSONObject().put("text", answer).put("model", id)
                        failures.add("$id: khaali jawab")
                        continue
                    }
                    failures.add("$id: HTTP $code")
                    if (code == 401 || code == 403) break // key galat: agla provider
                    if (code == 429 || code >= 500) cooling[id] = System.currentTimeMillis() + 60000
                } catch (e: Exception) {
                    failures.add("$id: network error")
                    cooling[id] = System.currentTimeMillis() + 15000
                }
            }
        }
        throw Exception(if (failures.isEmpty()) "Koi API key ya model set nahi hai. 'api' likho."
            else failures.joinToString("\n"))
    }
}
