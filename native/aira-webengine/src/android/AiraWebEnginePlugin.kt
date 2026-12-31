package com.aira.webengine

import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import org.apache.cordova.CallbackContext
import org.apache.cordova.CordovaPlugin
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.URI
import java.net.URL
import java.nio.charset.Charset
import java.util.concurrent.Executors

/**
 * AIRA Web Engine v3.
 * fetchPage, fetchImage  : public HTTPS only, private networks blocked
 * openUrl                : link phone ke browser mein
 * saveFile               : Downloads/AIRA mein file
 * openFile, shareFile    : bani hui file kholo / bhejo
 */
class AiraWebEnginePlugin : CordovaPlugin() {

    companion object {
        private const val MAX_PAGE_BYTES = 3 * 1024 * 1024
        private const val MAX_IMAGE_BYTES = 3 * 1024 * 1024
        private const val MAX_REDIRECTS = 5
        private const val TIMEOUT = 12000
        private const val APP_AGENT = "AiraApp/1.2 (https://github.com/thunderdimensn356/Aira--Collapse)"
        private const val USER_AGENT =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
    }

    private val executor = Executors.newFixedThreadPool(4)

    override fun execute(action: String, args: JSONArray, callbackContext: CallbackContext): Boolean {
        if (action !in setOf("fetchPage", "fetchImage", "openUrl", "saveFile", "openFile", "shareFile", "fetchBrave")) return false
        executor.execute {
            try {
                when (action) {
                    "fetchPage" -> callbackContext.success(fetchPage(args.getString(0)))
                    "fetchBrave" -> {
                        val address = args.getString(0)
                        // Key sirf Brave ke apne server ko jaye
                        if (!address.startsWith("https://api.search.brave.com/")) throw Exception("Galat Brave address.")
                        callbackContext.success(fetchPage(address, args.getString(1)))
                    }
                    "fetchImage" -> callbackContext.success(fetchImage(args.getString(0)))
                    "openUrl" -> { openUrl(args.getString(0)); callbackContext.success() }
                    "saveFile" -> callbackContext.success(saveFile(args.getString(0), args.getString(1), args.getString(2)))
                    else -> { useFile(action == "shareFile", args.getString(0), args.getString(1)); callbackContext.success() }
                }
            } catch (e: Exception) {
                callbackContext.error(e.message ?: e.javaClass.simpleName)
            }
        }
        return true
    }

    private fun validateUrl(value: String): URL {
        val url = URL(value)
        if (!url.protocol.equals("https", true)) throw Exception("Only HTTPS URLs are supported.")
        if (url.userInfo != null) throw Exception("URLs containing credentials are blocked.")
        if (url.port != -1 && url.port != 443) throw Exception("Non-standard ports are blocked.")
        for (a in InetAddress.getAllByName(url.host)) {
            val b = a.address
            val uniqueLocal = b.size == 16 && (b[0].toInt() and 0xfe) == 0xfc
            if (a.isAnyLocalAddress || a.isLoopbackAddress || a.isLinkLocalAddress ||
                a.isSiteLocalAddress || a.isMulticastAddress || uniqueLocal) {
                throw Exception("Private network destinations are blocked.")
            }
        }
        // Spaces jaisi cheezein encode karo
        return URL(URI(value.replace(" ", "%20").replace("|", "%7C")).toASCIIString())
    }

    private class Reply(val url: String, val status: Int, val type: String, val bytes: ByteArray, val cut: Boolean)

    private fun request(start: String, accept: String, limit: Int, token: String? = null): Reply {
        var current = start
        for (hop in 0..MAX_REDIRECTS) {
            val url = validateUrl(current)
            val c = url.openConnection() as HttpURLConnection
            try {
                c.connectTimeout = TIMEOUT
                c.readTimeout = TIMEOUT
                c.instanceFollowRedirects = false
                // Wikimedia fake browser naam ko 429 deta hai, app ka asli naam chahiye
                val wiki = url.host.endsWith("wikipedia.org") || url.host.endsWith("wikimedia.org")
                c.setRequestProperty("User-Agent", if (wiki) APP_AGENT else USER_AGENT)
                c.setRequestProperty("Accept", accept)
                c.setRequestProperty("Accept-Language", "en-US,en;q=0.9,hi;q=0.8")
                if (token != null && url.host == "api.search.brave.com") c.setRequestProperty("X-Subscription-Token", token)
                val status = c.responseCode
                if (status in listOf(301, 302, 303, 307, 308)) {
                    val next = c.getHeaderField("Location") ?: throw Exception("Redirect location missing.")
                    current = URL(url, next).toString().replaceFirst("http://", "https://")
                    continue
                }
                val out = ByteArrayOutputStream()
                var cut = false
                (if (status >= 400) c.errorStream else c.inputStream)?.use { input ->
                    val buffer = ByteArray(8192)
                    while (true) {
                        val n = input.read(buffer)
                        if (n == -1) break
                        if (out.size() + n > limit) { cut = true; break }
                        out.write(buffer, 0, n)
                    }
                }
                return Reply(url.toString(), status, c.contentType ?: "", out.toByteArray(), cut)
            } finally {
                c.disconnect()
            }
        }
        throw Exception("Too many redirects.")
    }

    private fun fetchPage(address: String, token: String? = null): JSONObject {
        val r = request(address, "text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.9,*/*;q=0.8", MAX_PAGE_BYTES, token)
        val name = Regex("charset=\"?([\\w-]+)", RegexOption.IGNORE_CASE).find(r.type)?.groupValues?.get(1)
        val charset = try { Charset.forName(name ?: "UTF-8") } catch (_: Exception) { Charsets.UTF_8 }
        return JSONObject()
            .put("finalUrl", r.url).put("status", r.status).put("contentType", r.type)
            .put("body", String(r.bytes, charset)).put("truncated", r.cut)
    }

    private fun fetchImage(address: String): JSONObject {
        val r = request(address, "image/avif,image/webp,image/*;q=0.8", MAX_IMAGE_BYTES)
        val type = r.type.lowercase().substringBefore(";").trim()
        if (r.status !in 200..299) throw Exception("Image HTTP ${r.status}")
        if (!type.startsWith("image/")) throw Exception("Not an image.")
        if (r.cut) throw Exception("Image is too large.")
        return JSONObject().put("url", r.url).put("contentType", type)
            .put("base64", Base64.encodeToString(r.bytes, Base64.NO_WRAP))
    }

    private fun openUrl(address: String) {
        val uri = Uri.parse(address)
        if (uri.scheme != "https" && uri.scheme != "http") throw Exception("Only web links can be opened.")
        cordova.activity.startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    private fun saveFile(rawName: String, base64: String, mime: String): JSONObject {
        val name = rawName.replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "_").takeLast(80).trim('.', ' ').ifEmpty { "aira-file" }
        val data = Base64.decode(base64, Base64.DEFAULT)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val resolver = cordova.activity.contentResolver
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, name)
                put(MediaStore.Downloads.MIME_TYPE, mime)
                put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/AIRA")
            }
            val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                ?: throw Exception("File nahi ban payi.")
            resolver.openOutputStream(uri)?.use { it.write(data) } ?: throw Exception("File likh nahi payi.")
            return JSONObject().put("name", name).put("location", "Downloads/AIRA/$name").put("uri", uri.toString())
        }
        // Android 9 aur purane: app ka apna folder (permission nahi chahiye)
        val dir = File(cordova.activity.getExternalFilesDir(null), "AIRA").apply { mkdirs() }
        val file = File(dir, name)
        file.writeBytes(data)
        return JSONObject().put("name", name).put("location", file.absolutePath).put("uri", "")
    }

    private fun useFile(share: Boolean, address: String, mime: String) {
        val uri = Uri.parse(address)
        if (uri.scheme != "content") throw Exception("File Files app se kholo.")
        val intent = if (share) {
            Intent.createChooser(
                Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), "Share")
        } else {
            Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        cordova.activity.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}
