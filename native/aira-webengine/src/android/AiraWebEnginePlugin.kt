package com.aira.webengine

import org.apache.cordova.CallbackContext
import org.apache.cordova.CordovaPlugin

import org.json.JSONArray
import org.json.JSONObject

import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.URI
import java.net.URL
import java.nio.charset.Charset
import java.util.concurrent.Executors

class AiraWebEnginePlugin : CordovaPlugin() {

    companion object {
        private const val MAX_RESPONSE_BYTES = 2 * 1024 * 1024
        private const val MAX_REDIRECTS = 5
        private const val CONNECT_TIMEOUT = 15000
        private const val READ_TIMEOUT = 20000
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

                if (url.isEmpty()) {
                    callbackContext.error("URL cannot be empty.")
                    return true
                }

                executor.execute {
                    try {
                        val result = fetchPage(url)
                        callbackContext.success(result)
                    } catch (e: Exception) {
                        callbackContext.error(
                            e.message ?: "Web request failed."
                        )
                    }
                }

                return true
            }
        }

        return false
    }

    private fun validateUrl(value: String): URL {

        val uri = URI(value).normalize()

        if (!uri.isAbsolute ||
            !uri.scheme.equals("https", ignoreCase = true)) {
            throw Exception("Only absolute HTTPS URLs are supported.")
        }

        if (uri.userInfo != null) {
            throw Exception("URLs containing credentials are blocked.")
        }

        val host = uri.host
            ?: throw Exception("Invalid URL hostname.")

        if (!host.equals("www.bing.com", ignoreCase = true)) {
            throw Exception("This Web Engine currently allows only the configured search provider.")
        }

        if (uri.port != -1 && uri.port != 443) {
            throw Exception("Non-standard HTTPS ports are blocked.")
        }

        if (uri.rawQuery == null || uri.rawFragment != null) {
            throw Exception("Invalid search URL.")
        }

        val addresses = InetAddress.getAllByName(host)

        if (addresses.isEmpty()) {
            throw Exception("Search provider hostname could not be resolved.")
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

    private fun fetchPage(originalUrl: String): JSONObject {

        var currentUrl = originalUrl
        var redirectCount = 0

        while (true) {

            val url = validateUrl(currentUrl)

            val connection =
                url.openConnection() as HttpURLConnection

            try {
                connection.requestMethod = "GET"
                connection.connectTimeout = CONNECT_TIMEOUT
                connection.readTimeout = READ_TIMEOUT
                connection.instanceFollowRedirects = false
                connection.useCaches = false

                connection.setRequestProperty(
                    "User-Agent",
                    "AIRA-WebEngine/1.0"
                )

                connection.setRequestProperty(
                    "Accept",
                    "text/html,application/xhtml+xml,application/rss+xml,application/xml,text/xml"
                )

                val status = connection.responseCode

                if (status in listOf(301, 302, 303, 307, 308)) {

                    val location =
                        connection.getHeaderField("Location")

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

                val contentType =
                    connection.contentType ?: "unknown"

                val isHtml =
                    contentType.contains("text/html", true) ||
                    contentType.contains("application/xhtml+xml", true)

                val stream = if (status >= 400) {
                    connection.errorStream
                } else {
                    connection.inputStream
                }

                val bytes = ByteArrayOutputStream()

                if (stream != null) {
                    stream.use { input ->
                        val buffer = ByteArray(8192)
                        var total = 0

                        while (true) {
                            val count = input.read(buffer)

                            if (count == -1) break

                            total += count

                            if (total > MAX_RESPONSE_BYTES) {
                                throw Exception(
                                    "Webpage exceeds the 2 MB limit."
                                )
                            }

                            bytes.write(buffer, 0, count)
                        }
                    }
                }

                val charset = Regex(
                    "charset=([^;]+)",
                    RegexOption.IGNORE_CASE
                ).find(contentType)
                    ?.groupValues
                    ?.get(1)
                    ?.trim()
                    ?.trim('"')
                    ?.let {
                        try {
                            Charset.forName(it)
                        } catch (_: Exception) {
                            Charsets.UTF_8
                        }
                    } ?: Charsets.UTF_8

                val body = String(bytes.toByteArray(), charset)
                val html = if (isHtml) body else ""

                return JSONObject().apply {
                    put("requestedUrl", originalUrl)
                    put("finalUrl", url.toString())
                    put("status", status)
                    put("contentType", contentType)
                    put("isHtml", isHtml)
                    put("html", html)
                    put("body", body)
                    put("responseBytes", bytes.size())
                    put("redirects", redirectCount)
                }

            } finally {
                connection.disconnect()
            }
        }
    }
}
