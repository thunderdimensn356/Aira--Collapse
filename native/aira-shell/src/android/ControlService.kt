package com.aira.shell

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Path
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.util.Base64
import android.view.Display
import java.io.ByteArrayOutputStream
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

// Phone control: sirf tay actions, user ke command par
class ControlService : AccessibilityService() {

    companion object {
        @Volatile var instance: ControlService? = null
        private val RISKY = Regex("\\b(send|pay|delete|buy|order|confirm|remove|uninstall|transfer|bhejo|post)\\b",
            RegexOption.IGNORE_CASE)
    }

    override fun onServiceConnected() { instance = this }
    override fun onUnbind(intent: Intent?): Boolean {
        instance = null
        return super.onUnbind(intent)
    }
    override fun onAccessibilityEvent(event: AccessibilityEvent?) {}
    override fun onInterrupt() {}

    fun perform(action: String, arg: String, confirmed: Boolean): String = when (action) {
        "open" -> open(arg)
        "back" -> done(performGlobalAction(GLOBAL_ACTION_BACK), "Back.")
        "home" -> done(performGlobalAction(GLOBAL_ACTION_HOME), "Home.")
        "recents" -> done(performGlobalAction(GLOBAL_ACTION_RECENTS), "Recent apps.")
        "notifications" -> done(performGlobalAction(GLOBAL_ACTION_NOTIFICATIONS), "Notifications.")
        "down" -> swipe(0.7f, 0.3f)
        "up" -> swipe(0.3f, 0.7f)
        "tap" -> tap(arg, confirmed)
        "type" -> type(arg)
        "screen" -> nodes().filterNot { it.isPassword }.map { label(it) }.filter { it.isNotBlank() }
            .distinct().take(30).joinToString("\n").ifEmpty { "Screen par padhne layak kuch nahi mila." }
        "elements" -> elements()
        "tapn" -> tapNumber(arg.toIntOrNull() ?: -1)
        "enter" -> enter()
        else -> "Ye command nahi aati."
    }

    // Screen ka chhota JPEG (base64); sirf user ke "dekho" bolne par
    fun textIn(box: Rect): String = nodes().filterNot { it.isPassword }.filter {
        val bounds = Rect()
        it.getBoundsInScreen(bounds)
        box.contains(bounds.centerX(), bounds.centerY())
    }.map { label(it) }.filter { it.isNotBlank() }.distinct().take(20).joinToString("\n")

    fun look(ok: (String) -> Unit, fail: (String) -> Unit, crop: Rect? = null, maxSide: Int = 1024) {
        if (Build.VERSION.SDK_INT < 30) return fail("Screenshot ke liye Android 11+ chahiye.")
        if (nodes().any { it.isPassword }) return fail("Screen par password box hai, isliye screenshot nahi liya.")
        takeScreenshot(Display.DEFAULT_DISPLAY, mainExecutor, object : AccessibilityService.TakeScreenshotCallback {
            override fun onSuccess(shot: AccessibilityService.ScreenshotResult) {
                val buffer = shot.hardwareBuffer
                val full = Bitmap.wrapHardwareBuffer(buffer, shot.colorSpace)?.copy(Bitmap.Config.ARGB_8888, false)
                buffer.close()
                if (full == null) return fail("Screenshot nahi ban paaya.")
                val part = if (crop == null) full else {
                    val left = crop.left.coerceIn(0, full.width - 1)
                    val top = crop.top.coerceIn(0, full.height - 1)
                    Bitmap.createBitmap(full, left, top, crop.width().coerceIn(1, full.width - left),
                        crop.height().coerceIn(1, full.height - top))
                }
                val scale = minOf(1f, maxSide.toFloat() / maxOf(part.width, part.height))
                val small = Bitmap.createScaledBitmap(part, maxOf(1, (part.width * scale).toInt()), maxOf(1, (part.height * scale).toInt()), true)
                val out = ByteArrayOutputStream()
                small.compress(Bitmap.CompressFormat.JPEG, 60, out)
                ok(Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP))
            }
            override fun onFailure(errorCode: Int) = fail("Screenshot nahi mila (error $errorCode).")
        })
    }

    private var shown = listOf<AccessibilityNodeInfo>()

    // Agent ke liye numbered list; password screen par kuch nahi
    private fun elements(): String {
        val all = nodes()
        if (all.any { it.isPassword }) return "PASSWORD"
        shown = all.filter { label(it).isNotEmpty() || it.isEditable }.take(60)
        return shown.mapIndexed { i, node ->
            "$i. ${label(node).take(70)}${if (node.isEditable) " [likhne ka box]" else ""}"
        }.joinToString("\n").ifEmpty { "(koi element nahi)" }
    }

    private fun tapNumber(index: Int): String {
        val node = shown.getOrNull(index) ?: return "Ye number nahi hai."
        node.refresh()
        if (RISKY.containsMatchIn(label(node))) return "CONFIRM"
        return click(node, label(node))
    }

    private fun enter(): String {
        val app = rootInActiveWindow?.packageName?.toString() ?: ""
        // Chat apps mein enter se message chala ja sakta hai
        if (Regex("whatsapp|telegram|messag|instagram|android\\.gm").containsMatchIn(app)) return "CONFIRM"
        val field = rootInActiveWindow?.findFocus(AccessibilityNodeInfo.FOCUS_INPUT) ?: return "Likhne ka box nahi mila."
        if (Build.VERSION.SDK_INT < 30) return "Enter ke liye Android 11+ chahiye."
        return done(field.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.id), "Enter dabaya.")
    }

    private fun done(ok: Boolean, text: String) = if (ok) text else "Nahi ho paaya."

    private fun open(name: String): String {
        val wanted = name.lowercase().replace(" ", "")
        val apps = packageManager.queryIntentActivities(
            Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
        val list = apps.map { it to it.loadLabel(packageManager).toString().lowercase().replace(" ", "") }
        val app = list.firstOrNull { it.second == wanted } ?: list.firstOrNull { it.second.startsWith(wanted) }
            ?: return "'$name' naam ki app nahi mili."
        val launch = packageManager.getLaunchIntentForPackage(app.first.activityInfo.packageName)
            ?: return "Ye app khul nahi sakti."
        startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        return "$name khol rahi hoon."
    }

    private fun nodes(): List<AccessibilityNodeInfo> {
        val found = mutableListOf<AccessibilityNodeInfo>()
        fun walk(node: AccessibilityNodeInfo?) {
            if (node == null || found.size > 600) return
            if (node.isVisibleToUser) found.add(node)
            for (i in 0 until node.childCount) walk(node.getChild(i))
        }
        walk(rootInActiveWindow)
        return found
    }

    private fun label(node: AccessibilityNodeInfo) =
        (node.text ?: node.contentDescription ?: "").toString().trim()

    private fun tap(name: String, confirmed: Boolean): String {
        val all = nodes()
        val node = all.firstOrNull { label(it).equals(name, true) }
            ?: all.firstOrNull { label(it).contains(name, true) }
            ?: closest(all, name)
            ?: return "Screen par '$name' nahi mila."
        if (!confirmed && RISKY.containsMatchIn("$name ${label(node)}")) return "CONFIRM"
        return click(node, name)
    }

    // Typo wala naam (plat -> Play): sabse milta-julta label
    private fun closest(all: List<AccessibilityNodeInfo>, name: String): AccessibilityNodeInfo? {
        val wanted = name.lowercase()
        val allowed = if (wanted.length < 4) 0 else if (wanted.length < 8) 1 else 2
        return all.filter { label(it).length in 1..40 }
            .map { it to distance(label(it).lowercase(), wanted) }
            .filter { it.second <= allowed }
            .minByOrNull { it.second }?.first
    }

    private fun distance(a: String, b: String): Int {
        var row = IntArray(b.length + 1) { it }
        for (i in 1..a.length) {
            val next = IntArray(b.length + 1)
            next[0] = i
            for (j in 1..b.length) {
                next[j] = minOf(next[j - 1] + 1, row[j] + 1, row[j - 1] + if (a[i - 1] == b[j - 1]) 0 else 1)
            }
            row = next
        }
        return row[b.length]
    }

    // Pehle theek button ke beech mein tap; na ho to click action
    private fun click(node: AccessibilityNodeInfo, name: String): String {
        val box = Rect()
        node.getBoundsInScreen(box)
        if (!box.isEmpty) {
            val path = Path().apply { moveTo(box.exactCenterX(), box.exactCenterY()) }
            if (gesture(path, 60)) return "'$name' par tap kiya."
        }
        var target: AccessibilityNodeInfo? = node
        while (target != null && !target.isClickable) target = target.parent
        return done(target?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true, "'$name' daba diya.")
    }

    private fun type(text: String): String {
        val field = rootInActiveWindow?.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)
            ?: nodes().firstOrNull { it.isEditable }
            ?: return "Likhne ki jagah nahi mili. Pehle box par tap karo."
        if (field.isPassword) return "Password box mein main nahi likhti."
        val data = Bundle().apply {
            putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text)
        }
        return done(field.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, data), "Likh diya.")
    }

    private fun swipe(from: Float, to: Float): String {
        val size = resources.displayMetrics
        val x = size.widthPixels / 2f
        val path = Path().apply {
            moveTo(x, size.heightPixels * from)
            lineTo(x, size.heightPixels * to)
        }
        return done(gesture(path, 300), "Scroll kiya.")
    }

    private fun gesture(path: Path, millis: Long) = dispatchGesture(
        GestureDescription.Builder()
            .addStroke(GestureDescription.StrokeDescription(path, 0, millis)).build(), null, null)
}
