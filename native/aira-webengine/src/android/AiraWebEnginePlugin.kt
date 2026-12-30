package com.aira.webengine

import org.apache.cordova.CallbackContext
import org.apache.cordova.CordovaPlugin

import org.json.JSONArray
import org.json.JSONObject

import android.util.Base64

import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.URI
import java.net.URL
import java.nio.charset.Charset
import java.util.concurrent.Executors

/**
 * AIRA Web Engine v2 — advanced but still locked-down.
 *
 * Actions:
 *   fetchPage   — search / page HTML or RSS (text). mode = "search" | "page"
 *   fetchImage  — small public image as base64 (for chat display)
 *
 * Safety:
 *   - HTTPS only
 *   - No private / loopback / link-local IPs (SSRF protection)
 *   - No credentials in URL
 *   - Size limits
 *   - Search hosts whitelisted
 *   - General pages allowed only with tighter limits
 */
class AiraWebEnginePlugin : CordovaPlugin() {

    companion object {
        private const val MAX_SEARCH_BYTES = 2 * 1024 * 1024   // 2 MB
        private const val MAX_PAGE_BYTES   = 512 * 1024         // 512 KB general page
        private const val MAX_IMAGE_BYTES  = 400 * 1024         // 400 KB image
        private const val MAX_REDIRECTS    = 5
        private const val CONNECT_TIMEOUT = 15000
        private const val READ_TIMEOUT    = 20000

        // Hosts that may be used freely for search / image search
        private val SEARCH_HOSTS = setOf(
            "www.bing.com",
            "bing.com",
            "duckduckgo.com",
            "html.duckduckgo.com",
            "lite.duckduckgo.com",
            "api.duckduckgo.com",
            "search.brave.com",
            "www.google.com",
            "google.com"
        )

        private val IMAGE_MIME = setOf(
            "image/jpeg", "image/jpg", "image/png",
            "image/gif", "image/webp", "image/svg+xml"
        )
    }

    private val executor = Executors.newSingleThreadExecutor()

    override fun execute(
        action: String,
        args: JSONArray,
        callbackContext: CallbackContext
    ): Boolean {

        when (action) {

            "fetchPage" -> {
                val url = args.optString(0, "").trim()
                val mode = args.optString(1, "search").trim().lowercase() // "search" | "page"

                if (url.isEmpty()) {
                    callbackContext.error("URL cannot be empty.")
                    return true
                }

                executor.execute {
                    try {
                        val result = fetchPage(url, mode)
                        callbackContext.success(result)
                    } catch (e: Exception) {
                        callbackContext.error(e.message ?: "Web request failed.")
                    }
                }
                return true
            }

            "fetchImage" -> {
                val url = args.optString(0, "").trim()
                if (url.isEmpty()) {
                    callbackContext.error("Image URL cannot be empty.")
                    return true
                }

                executor.execute {
                    try {
                        val result = fetchImage(url)
                        callbackContext.success(result)
                    } catch (e: Exception) {
                        callbackContext.error(e.message ?: "Image fetch failed.")
                    }
                }
                return true
            }
        }

        return false
    }

    // ------------------------------------------------------------------
    // URL validation
    // ------------------------------------------------------------------

    private fun validateUrl(value: String, mode: String): URL {
        val uri = URI(value).normalize()

        if (!uri.isAbsolute || !uri.scheme.equals("https", ignoreCase = true)) {
            throw Exception("Only absolute HTTPS URLs are supported.")
        }

        if (uri.userInfo != null) {
            throw Exception("URLs containing credentials are blocked.")
        }

        val host = uri.host?.lowercase()
            ?: throw Exception("Invalid URL hostname.")

        if (uri.port != -1 && uri.port != 443) {
            throw Exception("Non-standard HTTPS ports are blocked.")
        }

        // Search mode is restricted to known search engines
        if (mode == "search") {
            val allowed = SEARCH_HOSTS.any { host == it || host.endsWith(".$it") }
            if (!allowed) {
                throw Exception("Search is limited to Bing, DuckDuckGo, Brave and Google.")
            }
        }

        // Resolve and block private networks (SSRF protection)
        val addresses = try {
            InetAddress.getAllByName(host)
        } catch (e: Exception) {
            throw Exception("Hostname could not be resolved.")
        }

        if (addresses.isEmpty()) {
            throw Exception("Hostname could not be resolved.")
        }

        for (address in addresses) {
            if (
                address.isAnyLocalAddress ||
                address.isLoopbackAddress ||
                address.isLinkLocalAddress ||
                address.isSiteLocalAddress ||
                address.isMulticastAddress
            ) {
                throw Exception("Private network destinations are blocked.")
            }
        }

        return uri.toURL()
    }

    // ------------------------------------------------------------------
    // fetchPage (search or general page)
    // ------------------------------------------------------------------

    private fun fetchPage(originalUrl: String, mode: String): JSONObject {
        var currentUrl = originalUrl
        var redirectCount = 0
        val maxBytes = if (mode == "page") MAX_PAGE_BYTES else MAX_SEARCH_BYTES

        while (true) {
            val url = validateUrl(currentUrl, mode)
            val connection = url.openConnection() as HttpURLConnection

            try {
                connection.requestMethod = "GET"
                connection.connectTimeout = CONNECT_TIMEOUT
                connection.readTimeout = READ_TIMEOUT
                connection.instanceFollowRedirects = false
                connection.useCaches = false

                connection.setRequestProperty(
                    "User-Agent",
                    "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 AIRA-WebEngine/2.0"
                )
                connection.setRequestProperty(
                    "Accept",
                    "text/html,application/xhtml+xml,application/rss+xml,application/xml,text/xml,application/json;q=0.9,*/*;q=0.8"
                )
                connection.setRequestProperty("Accept-Language", "en-US,en;q=0.9")

                val status = connection.responseCode

                if (status in listOf(301, 302, 303, 307, 308)) {
                    val location = connection.getHeaderField("Location")
                    if (location.isNullOrBlank()) {
                        throw Exception("Redirect location is missing.")
                    }
                    if (redirectCount >= MAX_REDIRECTS) {
                        throw Exception("Too many redirects.")
                    }
                    currentUrl = URL(url, location).toString()
                    redirectCount++
                    continue
                }

                val contentType = connection.contentType ?: "unknown"
                val isHtml = contentType.contains("text/html", true) ||
                        contentType.contains("application/xhtml+xml", true)
                val isXml = contentType.contains("xml", true) ||
                        contentType.contains("rss", true) ||
                        contentType.contains("atom", true)

                val stream = if (status >= 400) connection.errorStream else connection.inputStream
                val bytes = ByteArrayOutputStream()

                if (stream != null) {
                    stream.use { input ->
                        val buffer = ByteArray(8192)
                        var total = 0
                        while (true) {
                            val count = input.read(buffer)
                            if (count == -1) break
                            total += count
                            if (total > maxBytes) {
                                throw Exception("Response exceeds size limit (${maxBytes / 1024} KB).")
                            }
                            bytes.write(buffer, 0, count)
                        }
                    }
                }

                val charset = Regex("charset=([^;]+)", RegexOption.IGNORE_CASE)
                    .find(contentType)
                    ?.groupValues
                    ?.get(1)
                    ?.trim()
                    ?.trim('"')
                    ?.let {
                        try { Charset.forName(it) } catch (_: Exception) { Charsets.UTF_8 }
                    } ?: Charsets.UTF_8

                val body = String(bytes.toByteArray(), charset)
                val html = if (isHtml) body else ""

                return JSONObject().apply {
                    put("requestedUrl", originalUrl)
                    put("finalUrl", url.toString())
                    put("status", status)
                    put("contentType", contentType)
                    put("isHtml", isHtml)
                    put("isXml", isXml)
                    put("html", html)
                    put("body", body)
                    put("responseBytes", bytes.size())
                    put("redirects", redirectCount)
                    put("mode", mode)
                }

            } finally {
                connection.disconnect()
            }
        }
    }

    // ------------------------------------------------------------------
    // fetchImage — returns base64 for safe display in chat
    // ------------------------------------------------------------------

    private fun fetchImage(originalUrl: String): JSONObject {
        var currentUrl = originalUrl
        var redirectCount = 0

        while (true) {
            // Images can come from any public HTTPS host (still SSRF-protected)
            val url = validateUrl(currentUrl, "page")
            val connection = url.openConnection() as HttpURLConnection

            try {
                connection.requestMethod = "GET"
                connection.connectTimeout = CONNECT_TIMEOUT
                connection.readTimeout = READ_TIMEOUT
                connection.instanceFollowRedirects = false
                connection.useCaches = false

                connection.setRequestProperty(
                    "User-Agent",
                    "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 AIRA-WebEngine/2.0"
                )
                connection.setRequestProperty("Accept", "image/*,*/*;q=0.8")

                val status = connection.responseCode

                if (status in listOf(301, 302, 303, 307, 308)) {
                    val location = connection.getHeaderField("Location")
                    if (location.isNullOrBlank()) throw Exception("Redirect location missing.")
                    if (redirectCount >= MAX_REDIRECTS) throw Exception("Too many redirects.")
                    currentUrl = URL(url, location).toString()
                    redirectCount++
                    continue
                }

                if (status !in 200..299) {
                    throw Exception("Image request failed. HTTP $status")
                }

                val contentType = (connection.contentType ?: "").lowercase().split(";")[0].trim()
                if (!IMAGE_MIME.any { contentType.startsWith(it) }) {
                    throw Exception("URL is not a supported image type ($contentType).")
                }

                val stream = connection.inputStream
                val bytes = ByteArrayOutputStream()

                stream.use { input ->
                    val buffer = ByteArray(8192)
                    var total = 0
                    while (true) {
                        val count = input.read(buffer)
                        if (count == -1) break
                        total += count
                        if (total > MAX_IMAGE_BYTES) {
                            throw Exception("Image exceeds ${MAX_IMAGE_BYTES / 1024} KB limit.")
                        }
                        bytes.write(buffer, 0, count)
                    }
                }

                val raw = bytes.toByteArray()
                val b64 = Base64.encodeToString(raw, Base64.NO_WRAP)

                return JSONObject().apply {
                    put("url", url.toString())
                    put("contentType", contentType)
                    put("size", raw.size)
                    put("base64", b64)
                    put("dataUrl", "data:$contentType;base64,$b64")
                }

            } finally {
                connection.disconnect()
            }
        }
    }
}
